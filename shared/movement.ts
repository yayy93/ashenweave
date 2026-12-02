// The one movement step both sides run: the server to decide where players
// are, the client to predict its own player before the server confirms.
// Must stay deterministic (same inputs -> same result on both sides).
// Plain TypeScript only: no Phaser or Colyseus imports.

import { isBlocked } from "./maps/collision.js";
import type { CollisionMap } from "./maps/WorldMap.js";

// Grid units per second.
export const PLAYER_SPEED = 3.5;

// A direction to move in: (dx, dy) on the ground plane, x east, y south,
// each a whole number from -DIRECTION_RANGE to DIRECTION_RANGE. Any length
// moves at the same speed (the vector is normalised), so clients can aim in
// any direction (e.g. relative to a rotated camera) but never go faster.
// The original -1 / 0 / 1 inputs are simply short vectors.
export type MoveInput = {
  dx: number;
  dy: number;
  // 1: this step is part of a dodge (faster; the server grants a few such
  // steps when it accepts a dodge, and ignores the flag otherwise).
  dash?: number;
};

// A dodge step moves this much faster than walking, in substeps short
// enough not to pass through thin obstacles (fences).
export const DASH_SPEED_MULTIPLIER = 2.6;
const DASH_SUBSTEPS = 3;

export const DIRECTION_RANGE = 64;

// Anything that isn't a whole number within range counts as no movement on
// that axis, so a tampered input can never move a player faster or oddly.
export function sanitizeAxis(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && Math.abs(value) <= DIRECTION_RANGE ? value : 0;
}

// Encodes a ground-plane direction (any length; zero for none) as a
// MoveInput, to the precision the network carries (about 1 degree).
export function encodeDirection(x: number, y: number): MoveInput {
  const length = Math.hypot(x, y);
  if (length < 1e-6) return { dx: 0, dy: 0 };
  return { dx: Math.round((x / length) * DIRECTION_RANGE), dy: Math.round((y / length) * DIRECTION_RANGE) };
}

// Moves `position` by one step of `dt` seconds on `map`, with per-axis
// collision: x first, then y, each only if the destination isn't blocked
// (so players slide along obstacles).
// Returns whether the position actually changed.
export function applyMoveInput(
  position: { x: number; y: number },
  input: MoveInput,
  dt: number,
  map: CollisionMap,
): boolean {
  let dx = sanitizeAxis(input.dx);
  let dy = sanitizeAxis(input.dy);
  if (dx === 0 && dy === 0) return false;
  if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
    // The original eight directions, with the original arithmetic (so
    // positions stay bit-identical to what they always were).
    if (dx !== 0 && dy !== 0) {
      dx *= Math.SQRT1_2;
      dy *= Math.SQRT1_2;
    }
  } else {
    const length = Math.hypot(dx, dy);
    dx /= length;
    dy /= length;
  }

  const startX = position.x;
  const startY = position.y;
  if (input.dash === 1) {
    const step = (PLAYER_SPEED * DASH_SPEED_MULTIPLIER * dt) / DASH_SUBSTEPS;
    for (let i = 0; i < DASH_SUBSTEPS; i++) {
      if (!isBlocked(map, position.x + dx * step, position.y)) position.x += dx * step;
      if (!isBlocked(map, position.x, position.y + dy * step)) position.y += dy * step;
    }
    return position.x !== startX || position.y !== startY;
  }
  const nextX = position.x + dx * PLAYER_SPEED * dt;
  const nextY = position.y + dy * PLAYER_SPEED * dt;

  if (!isBlocked(map, nextX, position.y)) {
    position.x = nextX;
  }

  if (!isBlocked(map, position.x, nextY)) {
    position.y = nextY;
  }

  return position.x !== startX || position.y !== startY;
}
