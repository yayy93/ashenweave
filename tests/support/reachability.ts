// Where a player can walk on a map, for tests that guard level design (no
// spawn trapped, every exit reachable).

import { isBlocked } from "../../shared/maps/collision.ts";
import type { GridPoint, GridRect, WorldMap } from "../../shared/maps/WorldMap.ts";

const STEP = 0.25;
const key = (x: number, y: number) => `${Math.round(x / STEP)},${Math.round(y / STEP)}`;

export type Reachable = {
  // Whether a point is on (or right next to) a walkable cell.
  point(p: GridPoint): boolean;
  // Whether any walkable cell lies inside the rectangle.
  rect(r: GridRect): boolean;
};

// Cells reachable on foot from `start`, on a quarter-tile grid.
export function reachableFrom(world: WorldMap, start: GridPoint): Reachable {
  const seen = new Set([key(start.x, start.y)]);
  const queue: GridPoint[] = [start];
  while (queue.length) {
    const p = queue.pop()!;
    for (const [dx, dy] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]]) {
      const x = p.x + dx;
      const y = p.y + dy;
      if (isBlocked(world.collision, x, y) || seen.has(key(x, y))) continue;
      seen.add(key(x, y));
      queue.push({ x, y });
    }
  }
  return {
    point: (p) => [[0, 0], [STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]].some(([dx, dy]) => seen.has(key(p.x + dx, p.y + dy))),
    rect: (r) => {
      for (let x = r.x; x <= r.x + r.width; x += STEP) {
        for (let y = r.y; y <= r.y + r.height; y += STEP) {
          if (seen.has(key(x, y))) return true;
        }
      }
      return false;
    },
  };
}
