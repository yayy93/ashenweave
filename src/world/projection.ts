import { TILE_SIZE_PX } from "../../shared/maps/loadTiledMap";
import type { GridPoint } from "../../shared/maps/WorldMap";

export const TILE_SIZE = TILE_SIZE_PX;

// Top-down projection: server grid units map directly to pixels.
// Grid point (x, y) is the top-left corner of map tile (x, y), so tile
// layers line up exactly with the server's collision.
export function toScreen(x: number, y: number): GridPoint {
  return {
    x: x * TILE_SIZE,
    y: y * TILE_SIZE,
  };
}
