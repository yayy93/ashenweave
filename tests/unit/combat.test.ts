import assert from "node:assert/strict";
import { test } from "node:test";
import { CombatSystem } from "../../apps/server/src/systems/combat.ts";
import { loadMap } from "../../apps/server/src/maps/mapRepository.ts";
import { Enemy, Player } from "../../apps/server/src/schema.ts";
import { ENEMIES, PLAYER_MAX_HP, PLAYER_RESPAWN_MS, type HitEvent } from "../../shared/combat.ts";
import { WEAPONS, weaponFor, weaponReaches } from "../../shared/weapons.ts";
import type { MapMarker } from "../../shared/maps/WorldMap.ts";

test("weapon reach: a spear thrusts far in a narrow line; fists hit close", () => {
  const at = { x: 10, y: 10 };
  const east = 0, west = Math.PI;
  const spear = WEAPONS.spear.attack, fists = WEAPONS.fists.attack;
  assert.equal(weaponReaches(spear, at, east, { x: 12.8, y: 10 }, 0.45), true, "spear reaches 2.8 m ahead");
  assert.equal(weaponReaches(fists, at, east, { x: 12.8, y: 10 }, 0.45), false, "fists don't");
  assert.equal(weaponReaches(fists, at, east, { x: 11.3, y: 10 }, 0.45), true);
  assert.equal(weaponReaches(spear, at, west, { x: 12, y: 10 }, 0.45), false, "not behind");
  assert.equal(weaponReaches(spear, at, east, { x: 12, y: 11.6 }, 0.45), false, "outside the spear's narrow cone");
  assert.equal(weaponReaches(spear, at, east, { x: 10.6, y: 10.6 }, 0.45), true, "very close: hit whatever the angle");
  assert.equal(weaponReaches(spear, at, Math.PI / 4, { x: 11.5, y: 11.5 }, 0.45), true, "any heading, not just four");
  assert.equal(weaponFor("spear").id, "spear");
  assert.equal(weaponFor("none").id, "fists");
});

function setup() {
  const { world } = loadMap("highland-wilderness-3d");
  const enemies = new Map<string, Enemy>();
  const hits: HitEvent[] = [];
  const defeated: string[] = [];
  const events: string[] = [];
  const combat = new CombatSystem(world, enemies, {
    hit: (e) => hits.push(e),
    enemyDefeated: (sessionId, kind) => defeated.push(`${sessionId}:${kind}`),
    playerDefeated: (sessionId) => events.push(`down:${sessionId}`),
    playerRespawned: (sessionId) => events.push(`up:${sessionId}`),
    telegraph: () => undefined,
  });
  const marker: MapMarker = { name: "hyena-test", type: "enemy-spawn", x: 50, y: 52, properties: { enemy: "hyena" } };
  combat.spawnEnemies([marker], 0);
  const players = new Map<string, Player>();
  const add = (id: string, x: number, y: number) => {
    const p = new Player({ x, y, name: id, isMoving: false, facing: "right", characterId: "royal-guard", appearance: "{}", heading: 0, hp: 0, maxHp: 0, dead: false, stamina: 0, guarding: false });
    combat.addPlayer(p);
    players.set(id, p);
    return p;
  };
  return { world, combat, enemies, hits, defeated, events, players, add, hyena: enemies.get("hyena-test")! };
}

const run = (combat: CombatSystem, players: Map<string, Player>, from: number, ms: number) => {
  let now = from;
  for (; now < from + ms; now += 50) combat.step(0.05, now, players);
  return now;
};

test("a hyena notices a nearby player, closes in and bites; a far player is ignored", () => {
  const { combat, players, add, hyena, hits } = setup();
  const far = add("far", 50 + ENEMIES.hyena.aggroRange + 4, 52);
  run(combat, players, 0, 500);
  assert.equal(hyena.mode === "chase" || hyena.mode === "attack", false, "nobody in range");
  const near = add("near", 55, 52);
  const now = run(combat, players, 500, 4000);
  assert.ok(Math.hypot(near.x - hyena.x, near.y - hyena.y) <= ENEMIES.hyena.attackRange + 0.05);
  assert.ok(hits.some((h) => h.target === "player" && h.id === "near"));
  assert.ok(near.hp < PLAYER_MAX_HP);
  assert.equal(far.hp, PLAYER_MAX_HP);
  void now;
});

test("players defeat hyenas with validated hits; hyenas come back later", () => {
  const { combat, players, add, hyena, defeated } = setup();
  const p = add("p", 48.8, 52); // facing right, 1.2 m away
  const spear = WEAPONS.spear;
  const hitsNeeded = Math.ceil(ENEMIES.hyena.maxHp / spear.attack.damage);
  combat.playerAttack("p", p, spear, Math.PI, 0);
  assert.equal(hyena.hp, ENEMIES.hyena.maxHp, "aimed away at 1.2 m: the spear misses");
  for (let i = 0; i < hitsNeeded; i++) combat.playerAttack("p", p, spear, 0, i * 900);
  assert.equal(hyena.mode, "dead");
  assert.deepEqual(defeated, ["p:hyena"]);
  combat.playerAttack("p", p, spear, 0, 9000);
  assert.deepEqual(defeated, ["p:hyena"], "no second defeat of a dead hyena");
  run(combat, players, 10_000, ENEMIES.hyena.respawnMs);
  assert.equal(hyena.mode === "dead", false);
  assert.equal(hyena.hp, ENEMIES.hyena.maxHp);
});

test("a defeated player respawns at the map's spawn with full health", () => {
  const { world, combat, players, add, events } = setup();
  const p = add("p", 51, 52);
  p.hp = 5;
  run(combat, players, 0, 3000);
  assert.equal(p.dead, true);
  assert.deepEqual(events, ["down:p"]);
  run(combat, players, 3000, PLAYER_RESPAWN_MS + 200);
  assert.equal(p.dead, false);
  assert.equal(p.hp, PLAYER_MAX_HP);
  assert.deepEqual([p.x, p.y], [world.spawns.default.x, world.spawns.default.y]);
  assert.deepEqual(events, ["down:p", "up:p"]);
});

test("hyenas give up the chase beyond their leash and go home", () => {
  const { combat, players, add, hyena } = setup();
  const p = add("p", 55, 52);
  run(combat, players, 0, 600);
  p.x = 50 + ENEMIES.hyena.leashRange + 3;
  p.y = 52;
  run(combat, players, 600, 12_000);
  assert.ok(Math.hypot(hyena.x - 50, hyena.y - 52) < 5, `back near home: ${hyena.x}, ${hyena.y}`);
});

test("the Guardian telegraphs its attacks, hits only those in the marked area, scales and resets", async () => {
  const { loadMap: load } = await import("../../apps/server/src/maps/mapRepository.ts");
  const { world } = load("watchtower-sanctum");
  const enemies = new Map<string, Enemy>();
  const telegraphs: { kind: string; x: number; y: number; radius: number; durationMs: number }[] = [];
  const combat = new CombatSystem(world, enemies, {
    hit: () => undefined, enemyDefeated: () => undefined, playerDefeated: () => undefined, playerRespawned: () => undefined,
    telegraph: (t) => telegraphs.push(t),
  });
  const marker = world.markers.find((m) => m.name === "guardian")!;
  combat.spawnEnemies([marker], 0, 2);
  const g = enemies.get("guardian")!;
  assert.equal(g.maxHp, Math.round(400 * 1.6), "health for two players");
  const players = new Map<string, Player>();
  const add = (id: string, x: number, y: number) => {
    const p = new Player({ x, y, name: id, isMoving: false, facing: "up", characterId: "royal-guard", appearance: "{}", heading: 0, hp: 0, maxHp: 0, dead: false, stamina: 0, guarding: false });
    combat.addPlayer(p);
    players.set(id, p);
    return p;
  };
  const near = add("near", 20, 16.5);
  const far = add("far", 26, 24);
  run(combat, players, 0, 3500);
  assert.ok(telegraphs.some((t) => t.kind === "sweep"), "a sweep is announced");
  assert.ok(near.hp < PLAYER_MAX_HP, "the sweep hits the one in front of it");
  const slam = telegraphs.find((t) => t.kind === "slam");
  assert.ok(slam && slam.durationMs >= 1000, "slams are announced well ahead");
  // Everyone leaves the arena: it heals and goes home.
  g.hp = 100;
  players.clear();
  run(combat, players, 4000, 7000);
  assert.equal(g.hp, g.maxHp, "healed after the wipe");
  assert.deepEqual([g.x, g.y], [marker.x, marker.y], "back at its post");
  void far;
});
