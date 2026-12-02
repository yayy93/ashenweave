// Facing rules shared by the client (local player) and server (everyone).
// Plain TypeScript only: no Phaser or Colyseus imports.

export type Facing = "down" | "up" | "left" | "right";

export const FACINGS: readonly Facing[] = ["down", "up", "left", "right"];

// Picks a facing from a movement direction. No movement keeps the current
// facing, so players keep looking the way they were going when they stop.
// On diagonals it keeps the current facing when that is one of the two
// directions, so characters don't flicker between views.
export function facingFromVector(dx: number, dy: number, current: Facing): Facing {
  if (dx === 0 && dy === 0) return current;

  const horizontal: Facing = dx < 0 ? "left" : "right";
  const vertical: Facing = dy < 0 ? "up" : "down";

  if (dx === 0) return vertical;
  if (dy === 0) return horizontal;
  if (current === horizontal || current === vertical) return current;
  return Math.abs(dx) >= Math.abs(dy) ? horizontal : vertical;
}
