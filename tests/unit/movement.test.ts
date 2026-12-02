import assert from "node:assert/strict";
import { test } from "node:test";
import { loadMap } from "../../apps/server/src/maps/mapRepository.ts";
import { DIRECTION_RANGE, PLAYER_SPEED, applyMoveInput as applyMove, encodeDirection, sanitizeAxis, type MoveInput } from "../../shared/movement.ts";

// The fixed test map (the original 20x20 area; tree at 12, 10).
const MAP = loadMap("legacy-frontier").world.collision;
const applyMoveInput = (p: { x: number; y: number }, input: MoveInput, dt: number) => applyMove(p, input, dt, MAP);

const DT = 0.05;
const STEP = PLAYER_SPEED * DT;

test("moves PLAYER_SPEED grid units per second", () => {
  const p = { x: 8, y: 8 };
  assert.equal(applyMoveInput(p, { dx: 1, dy: 0 }, DT), true);
  assert.deepEqual(p, { x: 8 + STEP, y: 8 });
});

test("diagonals are normalised", () => {
  const p = { x: 8, y: 8 };
  applyMoveInput(p, { dx: -1, dy: 1 }, DT);
  assert.ok(Math.abs(Math.hypot(p.x - 8, p.y - 8) - STEP) < 1e-12);
});

test("any direction moves at the same speed; nothing moves faster", () => {
  for (const [dx, dy] of [[64, 0], [64, 64], [7, -3], [-64, 23], [1, 1]]) {
    const p = { x: 8, y: 8 };
    applyMoveInput(p, { dx, dy }, DT);
    assert.ok(Math.abs(Math.hypot(p.x - 8, p.y - 8) - STEP) < 1e-12, `${dx},${dy}`);
    const a = Math.atan2(p.y - 8, p.x - 8), want = Math.atan2(dy, dx);
    assert.ok(Math.abs(a - want) < 1e-9, "in the requested direction");
  }
});

test("camera-relative directions encode to about a degree", () => {
  for (let deg = 0; deg < 360; deg += 7) {
    const a = (deg * Math.PI) / 180;
    const { dx, dy } = encodeDirection(Math.cos(a), Math.sin(a));
    assert.ok(Math.abs(dx) <= DIRECTION_RANGE && Math.abs(dy) <= DIRECTION_RANGE);
    let err = Math.abs(Math.atan2(dy, dx) - a);
    err = Math.min(err, 2 * Math.PI - err);
    assert.ok(err < 0.02, `${deg}°`);
  }
  assert.deepEqual(encodeDirection(0, 0), { dx: 0, dy: 0 });
});

test("out-of-range or non-integer axis values don't move a player", () => {
  for (const bad of [65, 127, -128, 0.5, "1", null, undefined, NaN, Infinity]) {
    assert.equal(sanitizeAxis(bad), 0, `sanitizeAxis(${String(bad)})`);
    const p = { x: 8, y: 8 };
    assert.equal(applyMoveInput(p, { dx: bad as number, dy: bad as number }, DT), false);
    assert.deepEqual(p, { x: 8, y: 8 });
  }
});

test("stops at the map edge", () => {
  const p = { x: 0.1, y: 5 };
  assert.equal(applyMoveInput(p, { dx: -1, dy: 0 }, DT), false);
  assert.equal(p.x, 0.1);
});

test("slides along an obstacle: blocked axis stays, free axis moves", () => {
  // Just left of the tree at (12, 10), moving right and down.
  const p = { x: 12 - 0.66, y: 10 };
  applyMoveInput(p, { dx: 1, dy: 1 }, DT);
  assert.equal(p.x, 12 - 0.66);
  assert.ok(p.y > 10);
});
