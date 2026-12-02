import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import type { MoveInput as ShapeInput } from "../../shared/movement.ts";
import { loadMap } from "../../apps/server/src/maps/mapRepository.ts";
import { Player } from "../../apps/server/src/schema.ts";
import { MovementSystem, type InputSource } from "../../apps/server/src/systems/movement.ts";

const DT = 0.05;

class Queue implements InputSource {
  items: ShapeInput[] = [];
  get size() { return this.items.length; }
  take(count: number) { return this.items.splice(0, count); }
  push(input: ShapeInput, count = 1) { for (let i = 0; i < count; i++) this.items.push({ ...input }); }
}

let system: MovementSystem;
let queue: Queue;
let player: Player;
let players: Map<string, Player>;
const step = () => system.step(players, () => queue, DT);

beforeEach(() => {
  system = new MovementSystem(loadMap("legacy-frontier").world.collision);
  queue = new Queue();
  player = new Player({ x: 8, y: 8, name: "p", isMoving: false, facing: "down", characterId: "royal-guard", appearance: "{}", heading: 0, hp: 100, maxHp: 100, dead: false, stamina: 100, guarding: false });
  players = new Map([["a", player]]);
  system.addPlayer("a");
});

test("jitter buffer: waits for two queued inputs before applying", () => {
  queue.push({ dx: 1, dy: 0 });
  step();
  assert.equal(player.x, 8);
  queue.push({ dx: 1, dy: 0 });
  step();
  assert.ok(player.x > 8);
  assert.equal(queue.size, 1);
  assert.equal(player.isMoving, true);
  assert.equal(player.facing, "right");
});

test("applies one input per step at the normal rate", () => {
  queue.push({ dx: 1, dy: 0 }, 2);
  step();
  const afterOne = player.x;
  queue.push({ dx: 1, dy: 0 });
  step();
  assert.equal(queue.size, 1);
  assert.ok(Math.abs(player.x - afterOne - 0.175) < 1e-12);
});

test("flooding inputs never beats the sustained speed", () => {
  for (let i = 0; i < 40; i++) {
    queue.push({ dx: 1, dy: 0 }, 10);
    step();
  }
  // 40 steps at one input each, plus at most a 2-input catch-up budget.
  assert.ok(player.x - 8 <= (40 + 2) * 0.175 + 1e-9, `moved ${player.x - 8}`);
});

test("works down a backlog two inputs per step when the budget allows", () => {
  // Earn the full budget while idle.
  for (let i = 0; i < 5; i++) step();
  queue.push({ dx: 1, dy: 0 }, 6);
  step();
  assert.equal(queue.size, 4);
});

test("counts as stopped after three steps without input", () => {
  queue.push({ dx: 1, dy: 0 }, 2);
  step();
  step();
  step();
  assert.equal(player.isMoving, true);
  step();
  step();
  assert.equal(player.isMoving, false);
  assert.equal(player.facing, "right");
});

test("pushing into an obstacle turns to face it but isn't moving", () => {
  player.x = 12;
  player.y = 10 - 0.66;
  queue.push({ dx: 0, dy: 1 }, 4);
  step();
  step();
  assert.equal(player.y, 10 - 0.66);
  assert.equal(player.facing, "down");
  assert.equal(player.isMoving, false);
});

test("ignores players that were never added or were removed", () => {
  system.removePlayer("a");
  queue.push({ dx: 1, dy: 0 }, 4);
  step();
  step();
  assert.equal(player.x, 8);
});
