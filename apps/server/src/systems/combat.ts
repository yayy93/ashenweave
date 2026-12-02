import { ENEMIES, isEnemyKind, PLAYER_MAX_HP, PLAYER_RESPAWN_MS, STAMINA, type BossDefinition, type EnemyKind, type HitEvent, type Telegraph } from "../../../../shared/combat.js";
import { weaponReaches, type WeaponDefinition } from "../../../../shared/weapons.js";
import { isBlocked } from "../../../../shared/maps/collision.js";
import type { GridPoint, MapMarker, WorldMap } from "../../../../shared/maps/WorldMap.js";
import { Enemy, type Player } from "../schema.js";

// Out of combat this long, players heal this fast.
const REGEN_DELAY_MS = 6000;
const REGEN_PER_SECOND = 4;
// Idle enemies amble about their den.
const WANDER_RADIUS = 3;
const WANDER_SPEED = 0.35;

type Brain = {
  kind: EnemyKind;
  home: GridPoint;
  target?: string;
  wanderTo?: GridPoint;
  nextWanderAt: number;
  lastAttackAt: number;
  diedAt: number;
  // Bosses: scheduled attacks and timers.
  pending?: { kind: "sweep" | "slam"; landAt: number; x: number; y: number; heading: number }[];
  nextSlamAt?: number;
  lonelySince?: number;
};

export type CombatHooks = {
  hit(event: HitEvent): void;
  // A player's blow finished an enemy (for quests and rewards).
  enemyDefeated(sessionId: string, kind: EnemyKind): void;
  // A player was defeated; they will be respawned at `spawn`.
  playerDefeated(sessionId: string): void;
  playerRespawned(sessionId: string, spawn: GridPoint): void;
  // A boss attack is coming (show it to players).
  telegraph(event: Telegraph): void;
};

// Health, enemies and hits for one room, all decided here: clients send
// only "attack". Players' hits are checked against reach and facing;
// enemies chase, bite and give up beyond their leash; the defeated respawn.
export class CombatSystem {
  private readonly brains = new Map<string, Brain>();
  private readonly lastHurtAt = new Map<string, number>();
  private readonly respawnAt = new Map<string, number>();
  // Stamina and defence, per player.
  private readonly staminaSpentAt = new Map<string, number>();
  private readonly lastDodgeAt = new Map<string, number>();
  private readonly invulnerableUntil = new Map<string, number>();
  private readonly guardBrokenUntil = new Map<string, number>();
  // A worn charm's effect on blocking (fraction of the usual stamina cost).
  private readonly guardCost = new Map<string, number>();

  constructor(
    private readonly world: WorldMap,
    private readonly enemies: Map<string, Enemy>,
    private readonly hooks: CombatHooks,
  ) {}

  // Creates an enemy at each "enemy-spawn" marker of a known kind.
  // `players`: how many are present (a boss's health scales with it).
  spawnEnemies(markers: MapMarker[], now: number, players = 1): void {
    for (const marker of markers.filter((m) => m.type === "enemy-spawn")) {
      const kind = marker.properties.enemy;
      if (!isEnemyKind(kind)) continue;
      const def = ENEMIES[kind];
      const boss = bossOf(kind);
      const maxHp = Math.round(def.maxHp * (boss ? 1 + boss.hpPerExtraPlayer * Math.max(0, players - 1) : 1));
      this.enemies.set(marker.name, new Enemy({ kind, x: marker.x, y: marker.y, heading: Math.PI / 2, hp: maxHp, maxHp, mode: "idle" }));
      this.brains.set(marker.name, { kind, home: { x: marker.x, y: marker.y }, nextWanderAt: now + Math.random() * 3000, lastAttackAt: 0, diedAt: 0 });
    }
  }

  // A boss nobody has struck yet takes its health from how many are here.
  rescaleUntouchedBosses(players: number): void {
    for (const [id, enemy] of this.enemies) {
      const boss = bossOf(this.brains.get(id)!.kind);
      if (!boss || enemy.mode === "dead" || enemy.hp !== enemy.maxHp) continue;
      const maxHp = Math.round(ENEMIES[this.brains.get(id)!.kind].maxHp * (1 + boss.hpPerExtraPlayer * Math.max(0, players - 1)));
      enemy.maxHp = maxHp;
      enemy.hp = maxHp;
    }
  }

  addPlayer(player: Player): void {
    player.maxHp = PLAYER_MAX_HP;
    player.hp = PLAYER_MAX_HP;
    player.dead = false;
    player.stamina = STAMINA.max;
    player.guarding = false;
  }

  // A dodge, if the player can: not defeated, off cooldown, with the
  // stamina. Hits miss them for a moment (the room grants the dash steps).
  dodge(sessionId: string, player: Player, now: number): boolean {
    if (player.dead || player.stamina < STAMINA.dodgeCost || now - (this.lastDodgeAt.get(sessionId) ?? -Infinity) < STAMINA.dodgeCooldownMs) return false;
    this.lastDodgeAt.set(sessionId, now);
    this.spend(sessionId, player, STAMINA.dodgeCost, now);
    this.invulnerableUntil.set(sessionId, now + STAMINA.dodgeInvulnerableMs);
    player.guarding = false;
    return true;
  }

  // Raising or lowering a shield. Only with a shield, and not while the
  // guard is broken.
  setGuard(sessionId: string, player: Player, on: boolean, hasShield: boolean, now: number): void {
    player.guarding = on && hasShield && !player.dead && now >= (this.guardBrokenUntil.get(sessionId) ?? 0);
  }

  setGuardCost(sessionId: string, fraction: number): void {
    this.guardCost.set(sessionId, fraction);
  }

  // Health back (a salve), up to the player's maximum.
  heal(player: Player, amount: number): void {
    if (!player.dead) player.hp = Math.min(player.maxHp, player.hp + amount);
  }

  private spend(sessionId: string, player: Player, amount: number, now: number): void {
    player.stamina = Math.max(0, player.stamina - amount);
    this.staminaSpentAt.set(sessionId, now);
  }

  removePlayer(sessionId: string): void {
    this.lastHurtAt.delete(sessionId);
    this.respawnAt.delete(sessionId);
    for (const m of [this.staminaSpentAt, this.lastDodgeAt, this.invulnerableUntil, this.guardBrokenUntil, this.guardCost]) m.delete(sessionId);
    for (const brain of this.brains.values()) if (brain.target === sessionId) brain.target = undefined;
  }

  // An attack landing (the room calls this at the end of the weapon's
  // wind-up): damages the nearest living enemies the weapon reaches from
  // where the player stands now, along the attack's heading.
  playerAttack(sessionId: string, player: Player, weapon: WeaponDefinition, heading: number, now: number): void {
    if (player.dead) return;
    const { attack } = weapon;
    const struck = [...this.enemies]
      .filter(([id, enemy]) => enemy.mode !== "dead" && weaponReaches(attack, player, heading, enemy, ENEMIES[this.brains.get(id)!.kind].radius))
      .sort(([, a], [, b]) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))
      .slice(0, attack.maxTargets);
    for (const [id, enemy] of struck) {
      const brain = this.brains.get(id)!;
      enemy.hp = Math.max(0, enemy.hp - attack.damage);
      // Struck: it turns on whoever hit it.
      brain.target = sessionId;
      this.hooks.hit({ target: "enemy", id, amount: attack.damage, hp: enemy.hp, by: sessionId });
      if (enemy.hp === 0) {
        enemy.mode = "dead";
        brain.diedAt = now;
        brain.target = undefined;
        this.hooks.enemyDefeated(sessionId, brain.kind);
      }
    }
  }

  // One simulation step.
  step(dt: number, now: number, players: Map<string, Player>): void {
    this.stepPlayers(dt, now, players);
    for (const [id, enemy] of this.enemies) this.stepEnemy(id, enemy, dt, now, players);
  }

  private stepPlayers(dt: number, now: number, players: Map<string, Player>): void {
    for (const [sessionId, player] of players) {
      if (player.dead) {
        const at = this.respawnAt.get(sessionId);
        if (at !== undefined && now >= at) {
          this.respawnAt.delete(sessionId);
          const spawn = this.world.spawns.default;
          player.x = spawn.x;
          player.y = spawn.y;
          player.hp = player.maxHp;
          player.stamina = STAMINA.max;
          player.dead = false;
          this.hooks.playerRespawned(sessionId, spawn);
        }
        continue;
      }
      if (player.hp < player.maxHp && now - (this.lastHurtAt.get(sessionId) ?? 0) > REGEN_DELAY_MS) {
        player.hp = Math.min(player.maxHp, player.hp + REGEN_PER_SECOND * dt);
      }
      // Stamina comes back while not spent (holding a guard up pauses it).
      if (player.stamina < STAMINA.max && !player.guarding && now - (this.staminaSpentAt.get(sessionId) ?? 0) > STAMINA.regenDelayMs) {
        player.stamina = Math.min(STAMINA.max, player.stamina + STAMINA.regenPerSecond * dt);
      }
    }
  }

  private stepEnemy(id: string, enemy: Enemy, dt: number, now: number, players: Map<string, Player>): void {
    const brain = this.brains.get(id)!;
    const def = ENEMIES[brain.kind];
    const boss = bossOf(brain.kind);
    if (boss && enemy.mode !== "dead") {
      this.stepBoss(id, enemy, brain, boss, dt, now, players);
      return;
    }
    if (enemy.mode === "dead") {
      if (now - brain.diedAt >= def.respawnMs) {
        enemy.x = brain.home.x;
        enemy.y = brain.home.y;
        enemy.hp = def.maxHp;
        enemy.mode = "idle";
      }
      return;
    }

    // Keep the current target while it lives and stays within the leash;
    // otherwise pick the nearest living player in sight.
    const fromHome = (p: GridPoint) => Math.hypot(p.x - brain.home.x, p.y - brain.home.y);
    let target = brain.target ? players.get(brain.target) : undefined;
    if (!target || target.dead || fromHome(target) > def.leashRange) {
      brain.target = undefined;
      target = undefined;
      let best: number = def.aggroRange;
      for (const [sessionId, player] of players) {
        if (player.dead || fromHome(player) > def.leashRange) continue;
        const d = Math.hypot(player.x - enemy.x, player.y - enemy.y);
        if (d < best) { best = d; brain.target = sessionId; target = player; }
      }
    }

    if (target && brain.target) {
      const d = Math.hypot(target.x - enemy.x, target.y - enemy.y);
      enemy.heading = Math.atan2(target.y - enemy.y, target.x - enemy.x);
      if (d > def.attackRange) {
        enemy.mode = "chase";
        this.moveToward(id, enemy, target, def.speed * dt, def.radius);
      } else {
        enemy.mode = "attack";
        if (now - brain.lastAttackAt >= def.attackCooldownMs) {
          brain.lastAttackAt = now;
          this.hurtPlayer(brain.target, target, def.attackDamage, id, now, enemy);
        }
      }
      return;
    }

    // Nobody to chase: go home, or wander about it.
    if (fromHome(enemy) > WANDER_RADIUS + 1) {
      enemy.mode = "chase";
      enemy.heading = Math.atan2(brain.home.y - enemy.y, brain.home.x - enemy.x);
      this.moveToward(id, enemy, brain.home, def.speed * 0.7 * dt, def.radius);
      return;
    }
    enemy.mode = "idle";
    if (now >= brain.nextWanderAt) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * WANDER_RADIUS;
      brain.wanderTo = { x: brain.home.x + Math.cos(a) * r, y: brain.home.y + Math.sin(a) * r };
      brain.nextWanderAt = now + 3000 + Math.random() * 4000;
    }
    if (brain.wanderTo && Math.hypot(brain.wanderTo.x - enemy.x, brain.wanderTo.y - enemy.y) > 0.2) {
      enemy.heading = Math.atan2(brain.wanderTo.y - enemy.y, brain.wanderTo.x - enemy.x);
      this.moveToward(id, enemy, brain.wanderTo, WANDER_SPEED * def.speed * dt, def.radius);
    }
  }

  // `from`: where the blow comes from (a shield only stops blows from in front).
  private hurtPlayer(sessionId: string, player: Player, amount: number, by: string, now: number, from: GridPoint): void {
    // Mid-dodge: it misses.
    if (now < (this.invulnerableUntil.get(sessionId) ?? 0)) {
      this.hooks.hit({ target: "player", id: sessionId, amount: 0, hp: player.hp, by, outcome: "dodged" });
      return;
    }
    let outcome: HitEvent["outcome"];
    if (player.guarding) {
      const toward = Math.atan2(from.y - player.y, from.x - player.x);
      const off = Math.abs(Math.atan2(Math.sin(toward - player.heading), Math.cos(toward - player.heading)));
      if (off <= STAMINA.guardHalfArc) {
        const cost = amount * STAMINA.guardStaminaPerDamage * (this.guardCost.get(sessionId) ?? 1);
        if (player.stamina >= cost) {
          this.spend(sessionId, player, cost, now);
          amount = Math.round(amount * STAMINA.guardDamageTaken);
          outcome = "blocked";
        } else {
          // Too tired to hold it: the guard breaks and the blow lands.
          this.spend(sessionId, player, player.stamina, now);
          player.guarding = false;
          this.guardBrokenUntil.set(sessionId, now + STAMINA.guardBreakMs);
          outcome = "guard-broken";
        }
      }
    }
    player.hp = Math.max(0, player.hp - amount);
    this.lastHurtAt.set(sessionId, now);
    this.hooks.hit({ target: "player", id: sessionId, amount, hp: player.hp, by, ...(outcome ? { outcome } : {}) });
    if (player.hp === 0) {
      player.dead = true;
      player.isMoving = false;
      player.guarding = false;
      this.respawnAt.set(sessionId, now + PLAYER_RESPAWN_MS);
      for (const brain of this.brains.values()) if (brain.target === sessionId) brain.target = undefined;
      this.hooks.playerDefeated(sessionId);
    }
  }

  // Steps toward a point, sliding along obstacles, keeping clear of other
  // enemies.
  private moveToward(id: string, enemy: Enemy, to: GridPoint, step: number, radius: number): void {
    const dx = to.x - enemy.x;
    const dy = to.y - enemy.y;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) return;
    let mx = (dx / d) * Math.min(step, d);
    let my = (dy / d) * Math.min(step, d);
    for (const [otherId, other] of this.enemies) {
      if (otherId === id || other.mode === "dead") continue;
      const ox = enemy.x - other.x;
      const oy = enemy.y - other.y;
      const od = Math.hypot(ox, oy);
      if (od > 0 && od < radius * 2.2) {
        mx += (ox / od) * step * 0.5;
        my += (oy / od) * step * 0.5;
      }
    }
    const map = this.world.collision;
    if (!isBlocked(map, enemy.x + mx, enemy.y)) enemy.x += mx;
    if (!isBlocked(map, enemy.x, enemy.y + my)) enemy.y += my;
  }

  // A boss: closes on the nearest player and sweeps in a cone in front of
  // it; every few seconds slams the ground under someone. Each attack is
  // announced (telegraph) and lands after its wind-up against whoever is
  // in the marked area then. Below its enrage threshold it acts faster.
  // With nobody left to fight, it heals and returns to its post.
  private stepBoss(id: string, enemy: Enemy, brain: Brain, boss: BossDefinition, dt: number, now: number, players: Map<string, Player>): void {
    const def = ENEMIES[brain.kind];
    const living = [...players].filter(([, p]) => !p.dead && Math.hypot(p.x - brain.home.x, p.y - brain.home.y) <= def.leashRange);
    brain.pending ??= [];
    if (living.length === 0) {
      brain.lonelySince ??= now;
      if (now - brain.lonelySince >= boss.resetAfterMs) {
        enemy.hp = enemy.maxHp;
        enemy.x = brain.home.x;
        enemy.y = brain.home.y;
        enemy.mode = "idle";
        brain.pending = [];
        brain.nextSlamAt = undefined;
      }
      return;
    }
    brain.lonelySince = undefined;
    const enraged = enemy.hp <= enemy.maxHp * boss.enrageAt;
    const pace = enraged ? 0.7 : 1;

    // Attacks landing now.
    for (const attack of brain.pending.filter((a) => a.landAt <= now)) {
      for (const [sessionId, p] of living) {
        const d = Math.hypot(p.x - attack.x, p.y - attack.y);
        const hit = attack.kind === "slam"
          ? d <= boss.slam.radius
          : d <= boss.sweep.range + 0.4 && Math.abs(Math.atan2(Math.sin(Math.atan2(p.y - attack.y, p.x - attack.x) - attack.heading), Math.cos(Math.atan2(p.y - attack.y, p.x - attack.x) - attack.heading))) <= boss.sweep.arc;
        if (hit) this.hurtPlayer(sessionId, p, attack.kind === "slam" ? boss.slam.damage : boss.sweep.damage, id, now, enemy);
      }
    }
    brain.pending = brain.pending.filter((a) => a.landAt > now);
    const busy = brain.pending.length > 0;

    // The nearest living player.
    const [targetId, target] = living.reduce((a, b) => (Math.hypot(b[1].x - enemy.x, b[1].y - enemy.y) < Math.hypot(a[1].x - enemy.x, a[1].y - enemy.y) ? b : a));
    brain.target = targetId;
    brain.nextSlamAt ??= now + 3000;

    if (!busy && now >= brain.nextSlamAt) {
      // Slam under a random living player.
      const [, victim] = living[Math.floor(Math.random() * living.length)];
      const windup = boss.slam.windupMs * pace;
      brain.pending.push({ kind: "slam", landAt: now + windup, x: victim.x, y: victim.y, heading: 0 });
      brain.nextSlamAt = now + boss.slam.everyMs * pace;
      enemy.mode = "attack";
      this.hooks.telegraph({ enemy: id, kind: "slam", x: victim.x, y: victim.y, radius: boss.slam.radius, durationMs: windup });
      return;
    }

    const d = Math.hypot(target.x - enemy.x, target.y - enemy.y);
    if (!busy) enemy.heading = Math.atan2(target.y - enemy.y, target.x - enemy.x);
    if (d > def.attackRange) {
      if (!busy) {
        enemy.mode = "chase";
        this.moveToward(id, enemy, target, def.speed * (enraged ? 1.25 : 1) * dt, def.radius);
      }
      return;
    }
    if (!busy && now - brain.lastAttackAt >= boss.sweep.cooldownMs * pace) {
      brain.lastAttackAt = now;
      const windup = boss.sweep.windupMs * pace;
      brain.pending.push({ kind: "sweep", landAt: now + windup, x: enemy.x, y: enemy.y, heading: enemy.heading });
      enemy.mode = "attack";
      this.hooks.telegraph({ enemy: id, kind: "sweep", x: enemy.x, y: enemy.y, radius: boss.sweep.range, heading: enemy.heading, arc: boss.sweep.arc, durationMs: windup });
    } else if (!busy) {
      enemy.mode = "idle";
    }
  }
}

function bossOf(kind: EnemyKind): BossDefinition | undefined {
  const def = ENEMIES[kind] as { boss?: BossDefinition };
  return def.boss;
}
