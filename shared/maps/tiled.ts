// The subset of the Tiled JSON format (https://doc.mapeditor.org/en/stable/reference/json-map-format/)
// that Ashenweave reads. Plain TypeScript only: no Phaser or Colyseus imports.

export type TiledProperty = {
  name: string;
  type?: string;
  value: unknown;
};

export type TiledObject = {
  id: number;
  name?: string;
  // Called "class" in the Tiled editor; still "type" in the JSON.
  type?: string;
  class?: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  rotation?: number;
  visible?: boolean;
  ellipse?: boolean;
  point?: boolean;
  polygon?: { x: number; y: number }[];
  polyline?: { x: number; y: number }[];
  // Set on tile objects (images placed from a tileset).
  gid?: number;
  properties?: TiledProperty[];
};

export type TiledObjectGroup = {
  type: "objectgroup";
  id?: number;
  name: string;
  objects: TiledObject[];
  visible?: boolean;
  properties?: TiledProperty[];
};

export type TiledTileLayer = {
  type: "tilelayer";
  id?: number;
  name: string;
  width: number;
  height: number;
  data: number[] | string;
  encoding?: string;
  visible?: boolean;
  properties?: TiledProperty[];
};

export type TiledGroupLayer = {
  type: "group";
  name: string;
  layers: TiledLayer[];
  properties?: TiledProperty[];
};

export type TiledLayer = TiledTileLayer | TiledObjectGroup | TiledGroupLayer | { type: "imagelayer"; name: string };

export type TiledTile = {
  id: number;
  // Only for image-collection tilesets: one image per tile.
  image?: string;
  imagewidth?: number;
  imageheight?: number;
  type?: string;
  properties?: TiledProperty[];
  // Collision shapes drawn in Tiled's tile collision editor, relative to the
  // tile image's top-left corner.
  objectgroup?: { objects: TiledObject[] };
};

export type TiledTileset = {
  name: string;
  tilewidth: number;
  tileheight: number;
  tilecount: number;
  columns: number;
  image?: string;
  tiles?: TiledTile[];
  properties?: TiledProperty[];
};

// A tileset as referenced from a map: either embedded or an external file.
export type TiledMapTileset =
  | ({ firstgid: number } & TiledTileset)
  | { firstgid: number; source: string };

export type TiledMap = {
  type?: "map";
  orientation: string;
  infinite: boolean;
  // Shown where no tile is drawn, e.g. the solid rock around dungeon halls.
  backgroundcolor?: string;
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  layers: TiledLayer[];
  tilesets: TiledMapTileset[];
  properties?: TiledProperty[];
};

export function property<T>(properties: TiledProperty[] | undefined, name: string): T | undefined {
  return properties?.find((p) => p.name === name)?.value as T | undefined;
}

// Tiled stores flip flags in the top bits of a tile id.
export const FLIPPED_HORIZONTALLY = 0x80000000;
export const FLIPPED_VERTICALLY = 0x40000000;
const FLAG_MASK = 0xf0000000;

export function gidWithoutFlags(gid: number): number {
  return (gid & ~FLAG_MASK) >>> 0;
}

export function isFlippedHorizontally(gid: number): boolean {
  return ((gid & FLIPPED_HORIZONTALLY) >>> 0) !== 0;
}
