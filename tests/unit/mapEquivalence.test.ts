// Proves the Tiled migration of the original 20x20 map changed nothing:
// the Tiled file must block exactly the same points, and movement over it
// must produce bit-for-bit the same positions, as the hardcoded world did.

import assert from "node:assert/strict";
import { test } from "node:test";
import { loadMap } from "../../apps/server/src/maps/mapRepository.ts";
import { isBlocked } from "../../shared/maps/collision.ts";
import { applyMoveInput, PLAYER_SPEED, type MoveInput } from "../../shared/movement.ts";

// --- Frozen copy of the pre-Tiled world (shared/world.ts before the migration).
const LEGACY_MAP_SIZE = 20;
const LEGACY_OBSTACLE_RADIUS = 0.65;
const LEGACY_BLOCKED_TILES = [
  { x: 3, y: 4 }, { x: 4, y: 4 }, { x: 11, y: 3 }, { x: 12, y: 3 },
  { x: 12, y: 10 }, { x: 3, y: 12 }, { x: 4, y: 12 }, { x: 10, y: 13 },
];
function legacyIsBlocked(x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= LEGACY_MAP_SIZE || y >= LEGACY_MAP_SIZE) return true;
  return LEGACY_BLOCKED_TILES.some((tile) => Math.hypot(tile.x - x, tile.y - y) < LEGACY_OBSTACLE_RADIUS);
}
function legacyApplyMoveInput(position: { x: number; y: number }, input: MoveInput, dt: number): boolean {
  let dx = input.dx;
  let dy = input.dy;
  if (dx !== 0 && dy !== 0) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; }
  const startX = position.x;
  const startY = position.y;
  const nextX = position.x + dx * PLAYER_SPEED * dt;
  const nextY = position.y + dy * PLAYER_SPEED * dt;
  if (!legacyIsBlocked(nextX, position.y)) position.x = nextX;
  if (!legacyIsBlocked(position.x, nextY)) position.y = nextY;
  return position.x !== startX || position.y !== startY;
}
// ---

const legacy = loadMap("legacy-frontier").world;
const map = legacy.collision;

test("legacy map has the original size and spawn point", () => {
  assert.equal(legacy.width, LEGACY_MAP_SIZE);
  assert.equal(legacy.height, LEGACY_MAP_SIZE);
  assert.deepEqual(legacy.spawns.default, { x: 8, y: 8 });
});

test("legacy map's obstacles are the original circles, exactly", () => {
  const circles = map.shapes.map((s) => (s.kind === "circle" ? { x: s.cx, y: s.cy, r: s.r } : s));
  assert.deepEqual(circles, LEGACY_BLOCKED_TILES.map((t) => ({ ...t, r: LEGACY_OBSTACLE_RADIUS })));
  assert.equal(map.blockedTiles.some((b) => b === 1), false);
});

test("blocks exactly the same points on a fine grid (including outside the map)", () => {
  let checked = 0;
  for (let i = -50; i <= 2050; i++) {
    for (let j = -50; j <= 2050; j++) {
      const x = i / 100;
      const y = j / 100;
      if (isBlocked(map, x, y) !== legacyIsBlocked(x, y)) assert.fail(`differs at (${x}, ${y})`);
      checked++;
    }
  }
  assert.ok(checked > 4_000_000);
});

test("blocks exactly the same points right at every obstacle's edge", () => {
  for (const tile of LEGACY_BLOCKED_TILES) {
    for (let k = 0; k < 3600; k++) {
      const angle = (k / 3600) * Math.PI * 2;
      for (const r of [LEGACY_OBSTACLE_RADIUS - 1e-12, LEGACY_OBSTACLE_RADIUS, LEGACY_OBSTACLE_RADIUS + 1e-12]) {
        const x = tile.x + Math.cos(angle) * r;
        const y = tile.y + Math.sin(angle) * r;
        if (isBlocked(map, x, y) !== legacyIsBlocked(x, y)) assert.fail(`differs at (${x}, ${y})`);
      }
    }
  }
});

test("movement produces bit-identical positions over random walks", () => {
  // Deterministic pseudo-random walks covering the whole map.
  let seed = 12345;
  const random = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32);
  const axes = [-1, 0, 1];
  for (let walk = 0; walk < 300; walk++) {
    const a = { x: 8, y: 8 };
    const b = { x: 8, y: 8 };
    let input: MoveInput = { dx: 0, dy: 0 };
    for (let step = 0; step < 2000; step++) {
      if (random() < 0.1) input = { dx: axes[Math.floor(random() * 3)], dy: axes[Math.floor(random() * 3)] };
      const movedA = legacyApplyMoveInput(a, input, 0.05);
      const movedB = applyMoveInput(b, input, 0.05, map);
      if (a.x !== b.x || a.y !== b.y || movedA !== movedB) {
        assert.fail(`walk ${walk} step ${step}: legacy (${a.x}, ${a.y}) vs Tiled (${b.x}, ${b.y})`);
      }
    }
  }
});
