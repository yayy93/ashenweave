// Stamina, dodging and blocking (shared/combat.ts STAMINA): the dash step
// both sides run, the server's dodge and guard rules, and what they do to
// incoming blows.

import assert from "node:assert/strict";
import { test } from "node:test";
import { CombatSystem } from "../../apps/server/src/systems/combat.ts";
import { MovementSystem } from "../../apps/server/src/systems/movement.ts";
import { loadMap } from "../../apps/server/src/maps/mapRepository.ts";
import { Enemy, Player } from "../../apps/server/src/schema.ts";
import { ENEMIES, STAMINA, type HitEvent } from "../../shared/combat.ts";
import { DASH_SPEED_MULTIPLIER, PLAYER_SPEED, applyMoveInput, type MoveInput } from "../../shared/movement.ts";
import { isBlocked } from "../../shared/maps/collision.ts";
import type { MapMarker } from "../../shared/maps/WorldMap.ts";

const { world } = loadMap("highland-wilderness-3d");
// Somewhere with 8 m of open ground to the east.
const open = (() => {
  for (let y = 20; y < 80; y += 1) for (let x = 20; x < 70; x += 1) {
    let clear = true;
    for (let d = -1; d <= 8 && clear; d += 0.1) clear = !isBlocked(world.collision, x + d, y) && !isBlocked(world.collision, x + d, y + 0.3) && !isBlocked(world.collision, x + d, y - 0.3);
    if (clear) return { x, y };
  }
  throw new Error("no open ground");
})();

test("a dash step moves faster, the same way every time, and not through thin obstacles", () => {
  const a = { ...open }, b = { ...open }, walk = { ...open };
  applyMoveInput(a, { dx: 64, dy: 0, dash: 1 }, 0.05, world.collision);
  applyMoveInput(b, { dx: 64, dy: 0, dash: 1 }, 0.05, world.collision);
  applyMoveInput(walk, { dx: 64, dy: 0 }, 0.05, world.collision);
  assert.deepEqual(a, b, "deterministic");
  assert.ok(Math.abs(a.x - open.x - PLAYER_SPEED * DASH_SPEED_MULTIPLIER * 0.05) < 1e-9, "dash speed");
  assert.ok(Math.abs(walk.x - open.x - PLAYER_SPEED * 0.05) < 1e-9, "walking unchanged");
  // Dashing into the village fence line (the wilderness has none: use a wall of the village map).
  const village = loadMap("highland-village-3d").world;
  const fenceY = 50; // the teff field's north fence (shared/scenes/highlandVillage.ts)
  const p = { x: 58, y: fenceY - 0.5 };
  for (let i = 0; i < 10; i++) applyMoveInput(p, { dx: 0, dy: 64, dash: 1 }, 0.05, village.collision);
  assert.ok(p.y < fenceY, `stopped at the fence (y ${p.y.toFixed(2)})`);
  assert.equal(isBlocked(village.collision, p.x, p.y), false);
});

test("the server honours dash steps only after it grants a dodge", () => {
  const movement = new MovementSystem(world.collision);
  const player = new Player({ ...open, name: "p", isMoving: false, facing: "right", characterId: "c", appearance: "{}", heading: 0, hp: 100, maxHp: 100, dead: false, stamina: 100, guarding: false });
  const players = new Map([["p", player]]);
  movement.addPlayer("p");
  const queue: MoveInput[] = [];
  const source = { get size() { return queue.length; }, take: (n: number) => queue.splice(0, n) };
  const tick = (input: MoveInput, n: number) => { for (let i = 0; i < n; i++) { queue.push({ ...input }); movement.step(players, () => source, 0.05); } };
  tick({ dx: 64, dy: 0 }, 4); // fill the jitter buffer
  const before = player.x;
  tick({ dx: 64, dy: 0, dash: 1 }, 5);
  const ungranted = player.x - before;
  assert.ok(Math.abs(ungranted - 5 * PLAYER_SPEED * 0.05) < 0.01, `forged dash flags move at walking speed (${ungranted.toFixed(3)})`);
  movement.grantDash("p", STAMINA.dashTicks);
  const start = player.x;
  tick({ dx: 64, dy: 0, dash: 1 }, STAMINA.dashTicks + 3);
  const moved = player.x - start;
  const expected = (STAMINA.dashTicks * DASH_SPEED_MULTIPLIER + 3) * PLAYER_SPEED * 0.05;
  assert.ok(Math.abs(moved - expected) < 0.01, `exactly the granted steps are fast (${moved.toFixed(3)} vs ${expected.toFixed(3)})`);
});

function arena() {
  const enemies = new Map<string, Enemy>();
  const hits: HitEvent[] = [];
  const combat = new CombatSystem(world, enemies, { hit: (e) => hits.push(e), enemyDefeated: () => undefined, playerDefeated: () => undefined, playerRespawned: () => undefined, telegraph: () => undefined });
  const marker: MapMarker = { name: "h", type: "enemy-spawn", x: open.x + 1.2, y: open.y, properties: { enemy: "hyena" } };
  combat.spawnEnemies([marker], 0);
  const player = new Player({ ...open, name: "p", isMoving: false, facing: "right", characterId: "c", appearance: "{}", heading: 0, hp: 0, maxHp: 0, dead: false, stamina: 0, guarding: false });
  combat.addPlayer(player);
  const players = new Map([["p", player]]);
  const run = (from: number, ms: number) => { let now = from; for (; now < from + ms; now += 50) combat.step(0.05, now, players); return now; };
  return { combat, hits, player, players, run };
}

test("a dodge costs stamina, has a cooldown, and makes blows miss for a moment", () => {
  const { combat, hits, player, run } = arena();
  assert.equal(player.stamina, STAMINA.max);
  run(0, 2000); // the hyena closes in and gets ready
  hits.length = 0;
  player.hp = 100;
  assert.equal(combat.dodge("p", player, 2000), true);
  assert.equal(player.stamina, STAMINA.max - STAMINA.dodgeCost);
  assert.equal(combat.dodge("p", player, 2100), false, "cooldown");
  // A bite during the dodge misses.
  run(2000, STAMINA.dodgeInvulnerableMs - 50);
  if (hits.length === 0) {
    // (No bite fell in that window: force one now, still inside it.)
    (combat as unknown as { hurtPlayer(s: string, p: Player, a: number, b: string, n: number, f: { x: number; y: number }): void }).hurtPlayer("p", player, 8, "h", 2000 + STAMINA.dodgeInvulnerableMs - 20, { x: player.x + 1, y: player.y });
  }
  assert.ok(hits.length > 0 && hits.every((h) => h.outcome === "dodged" && h.amount === 0), "missed");
  assert.equal(player.hp, 100);
  // Out of stamina: no dodge.
  player.stamina = STAMINA.dodgeCost - 1;
  assert.equal(combat.dodge("p", player, 5000), false);
});

test("a raised shield takes a quarter of a frontal blow for stamina; with too little, the guard breaks", () => {
  const { combat, hits, player, run } = arena();
  combat.setGuard("p", player, true, false, 0);
  assert.equal(player.guarding, false, "no shield, no guard");
  combat.setGuard("p", player, true, true, 0);
  assert.equal(player.guarding, true);
  player.heading = 0; // facing the hyena (east)
  run(0, 1500);
  const blocked = hits.find((h) => h.outcome === "blocked")!;
  assert.ok(blocked, "blocked");
  assert.equal(blocked.amount, Math.round(ENEMIES.hyena.attackDamage * STAMINA.guardDamageTaken));
  assert.ok(player.stamina < STAMINA.max, "stamina spent");
  // Exhausted: the next blow breaks the guard and lands in full.
  player.stamina = 1;
  hits.length = 0;
  const now = run(1500, 1500);
  const broken = hits.find((h) => h.outcome === "guard-broken")!;
  assert.ok(broken, "guard broken");
  assert.equal(broken.amount, ENEMIES.hyena.attackDamage);
  assert.equal(player.guarding, false);
  combat.setGuard("p", player, true, true, now);
  assert.equal(player.guarding, false, "can't raise it again at once");
  // From behind, a guard doesn't help.
  const back = arena();
  back.combat.setGuard("p", back.player, true, true, 0);
  back.player.heading = Math.PI; // facing away
  back.run(0, 1500);
  assert.ok(back.hits.some((h) => h.amount === ENEMIES.hyena.attackDamage && !h.outcome), "full damage from behind");
});

test("stamina comes back after a pause, but not while guarding", () => {
  const { combat, player, run } = arena();
  player.x += 30; // away from the hyena
  combat.dodge("p", player, 0);
  run(0, STAMINA.regenDelayMs - 100);
  assert.equal(player.stamina, STAMINA.max - STAMINA.dodgeCost, "not yet");
  const now = run(STAMINA.regenDelayMs, 400);
  assert.ok(player.stamina > STAMINA.max - STAMINA.dodgeCost, "recovering");
  combat.setGuard("p", player, true, true, now);
  const held = player.stamina;
  run(now, 1000);
  assert.equal(player.stamina, held, "paused while guarding");
});
