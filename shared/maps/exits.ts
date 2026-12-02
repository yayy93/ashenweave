// Travel between maps. An exit with a `toMap` is open: a player whose
// position is inside its rectangle is sent to the destination map's
// `toSpawn` point. The server decides (apps/server/src/systems/travel.ts);
// these are the shared rules and the checks that keep links valid.
// Plain TypeScript only: no Phaser or Colyseus imports.

import { DEFAULT_SPAWN } from "./loadTiledMap.js";
import type { GridPoint, GridRect, MapExit, WorldMap } from "./WorldMap.js";

export type OpenExit = MapExit & { toMap: string; toSpawn: string };

export function isOpenExit(exit: MapExit): exit is OpenExit {
  return Boolean(exit.toMap);
}

// The arrival point for an open exit ("default" when none is named).
export function arrivalSpawn(exit: OpenExit): string {
  return exit.toSpawn || DEFAULT_SPAWN;
}

export function rectContains(rect: GridRect, point: GridPoint): boolean {
  return point.x >= rect.x && point.x <= rect.x + rect.width && point.y >= rect.y && point.y <= rect.y + rect.height;
}

// The open exit the point is standing in, if any.
export function openExitAt(world: WorldMap, point: GridPoint): OpenExit | undefined {
  return world.exits.find((exit): exit is OpenExit => isOpenExit(exit) && rectContains(exit, point));
}

// Everything wrong with the links between `maps` (keyed by map ID). Empty
// when every open exit leads to a known map and an existing spawn point, and
// no arrival point sits inside an exit (which would send players straight
// back out).
export function linkProblems(maps: Record<string, WorldMap>): string[] {
  const problems: string[] = [];
  for (const [id, world] of Object.entries(maps)) {
    for (const exit of world.exits.filter(isOpenExit)) {
      const where = `${id}: exit "${exit.name}"`;
      const destination = maps[exit.toMap];
      if (!destination) {
        problems.push(`${where} leads to unknown map "${exit.toMap}"`);
        continue;
      }
      const spawn = destination.spawns[arrivalSpawn(exit)];
      if (!spawn) {
        problems.push(`${where} leads to missing spawn "${arrivalSpawn(exit)}" on ${exit.toMap}`);
        continue;
      }
      const trap = openExitAt(destination, spawn);
      if (trap) problems.push(`${where} arrives inside exit "${trap.name}" on ${exit.toMap}`);
    }
  }
  return problems;
}
