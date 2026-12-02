// A map as the game uses it, in grid units (1 unit = 1 tile), built from a
// Tiled file by loadTiledMap(). The same data drives server collision,
// client prediction and (through the Tiled file) rendering.
// Plain TypeScript only: no Phaser or Colyseus imports.

export type GridPoint = {
  x: number;
  y: number;
};

// Collision groups say what kind of obstacle something is. Movement is
// blocked by every group today; later systems (projectiles, swimming) can
// treat some groups differently.
export type CollisionGroup = string;
export const DEFAULT_COLLISION_GROUP: CollisionGroup = "solid";

export type CollisionShape =
  | { kind: "circle"; group: CollisionGroup; cx: number; cy: number; r: number }
  | { kind: "ellipse"; group: CollisionGroup; cx: number; cy: number; rx: number; ry: number }
  | { kind: "rect"; group: CollisionGroup; x: number; y: number; width: number; height: number }
  | { kind: "polygon"; group: CollisionGroup; points: GridPoint[] };

export type CollisionMap = {
  width: number;
  height: number;
  // One entry per tile, row by row: 1 if the whole tile is blocked.
  blockedTiles: Uint8Array;
  shapes: CollisionShape[];
  // For each tile, the indexes of shapes overlapping it (built by the loader).
  shapeIndex: number[][];
};

// A named place on the map (NPC spot, gathering place, point of interest).
export type MapMarker = GridPoint & {
  name: string;
  type: string;
  properties: Record<string, unknown>;
};

// A rectangle on the map, in grid units.
export type GridRect = GridPoint & {
  width: number;
  height: number;
};

// A way out of this map. With `toMap` set it is open: walking into it takes
// the player to that map's `toSpawn` (see shared/maps/exits.ts). Without, it
// is a closed road, kept as data for later.
export type MapExit = GridRect & {
  name: string;
  toMap?: string;
  toSpawn?: string;
  // A story gate (shared/requirements.ts): the server issues a travel
  // ticket only to characters who meet it. With `helpers`, members of a
  // party that includes someone who meets it may come along.
  requires?: import("../requirements.js").Requirement;
  helpers?: boolean;
  // What the player is told when the gate stays shut.
  lockedText?: string;
};

// A named part of the map (e.g. the village), used to tell players where
// they are. Which areas are locations is set in shared/regions.ts.
export type MapArea = GridRect & {
  name: string;
};

export type WorldMap = {
  displayName: string;
  width: number;
  height: number;
  collision: CollisionMap;
  spawns: Record<string, GridPoint>;
  markers: MapMarker[];
  exits: MapExit[];
  areas: MapArea[];
};
