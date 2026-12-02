// Turns a map saved by the Tiled editor into the game's WorldMap.
// Used by the server (authoritative collision) and the client (prediction
// and rendering), so both always work from identical data.
// Plain TypeScript only: no Phaser or Colyseus imports. See docs/MAPS.md for
// the layer and property conventions this reads.

import { buildShapeIndex } from "./collision.js";
import { dirname, joinPath } from "./paths.js";
import {
  gidWithoutFlags,
  isFlippedHorizontally,
  property,
  type TiledLayer,
  type TiledMap,
  type TiledObject,
  type TiledTile,
  type TiledTileLayer,
  type TiledTileset,
} from "./tiled.js";
import {
  DEFAULT_COLLISION_GROUP,
  type CollisionShape,
  type GridPoint,
  type MapArea,
  type MapExit,
  type MapMarker,
  type WorldMap,
} from "./WorldMap.js";

// Pixels per grid unit. Every map and tileset uses this tile size.
export const TILE_SIZE_PX = 64;

// Layer names with a special meaning (see docs/MAPS.md).
export const LayerNames = {
  collision: "collision",
  objects: "objects",
  spawns: "spawns",
  markers: "markers",
  exits: "exits",
  locations: "locations",
} as const;

export const DEFAULT_SPAWN = "default";

export class MapLoadError extends Error {
  constructor(source: string, message: string) {
    super(`${source}: ${message}`);
    this.name = "MapLoadError";
  }
}

// --- Step 1: external tilesets

// Paths (relative to public/) of the external tileset files a map uses.
export function tilesetSources(mapPath: string, map: TiledMap): string[] {
  const base = dirname(mapPath);
  return map.tilesets.flatMap((set) => ("source" in set ? [joinPath(base, set.source)] : []));
}

// A copy of the map with every tileset embedded and every image path made
// relative to public/, ready for loadWorldMap() and for Phaser.
// `external` maps each path from tilesetSources() to that file's contents.
export function resolveTiledMap(
  mapPath: string,
  map: TiledMap,
  external: Record<string, TiledTileset>,
): TiledMap {
  const base = dirname(mapPath);

  const tilesets = map.tilesets.map((set) => {
    let tileset: TiledTileset;
    let tilesetDir: string;
    if ("source" in set) {
      const path = joinPath(base, set.source);
      const loaded = external[path];
      if (!loaded) throw new MapLoadError(mapPath, `tileset ${path} was not loaded`);
      tileset = loaded;
      tilesetDir = dirname(path);
    } else {
      const { firstgid: _firstgid, ...embedded } = set;
      tileset = embedded;
      tilesetDir = base;
    }

    return {
      ...tileset,
      firstgid: set.firstgid,
      image: tileset.image === undefined ? undefined : joinPath(tilesetDir, tileset.image),
      tiles: tileset.tiles?.map((tile) => ({
        ...tile,
        image: tile.image === undefined ? undefined : joinPath(tilesetDir, tile.image),
      })),
    };
  });

  return { ...map, tilesets };
}

// --- Step 2: map data

type TileInfo = { tileset: TiledTileset; tile?: TiledTile; width: number; height: number };

// Pixel shapes before conversion to grid units.
type PxShape =
  | { kind: "ellipse" | "rect"; x: number; y: number; w: number; h: number }
  | { kind: "polygon"; points: { x: number; y: number }[] };

// Grid coordinates are rounded to a millionth of a tile so that values
// typed in pixels (e.g. a 0.65-tile radius = 41.6 px) come out exact.
const quantize = (px: number) => Math.round((px / TILE_SIZE_PX) * 1e6) / 1e6;

export function loadWorldMap(source: string, map: TiledMap): WorldMap {
  const fail = (message: string): never => {
    throw new MapLoadError(source, message);
  };

  if (map.orientation !== "orthogonal") fail(`orientation must be orthogonal, not ${map.orientation}`);
  if (map.infinite) fail("infinite maps are not supported; untick Infinite in Map Properties");
  if (map.tilewidth !== TILE_SIZE_PX || map.tileheight !== TILE_SIZE_PX) {
    fail(`tiles must be ${TILE_SIZE_PX}x${TILE_SIZE_PX} px`);
  }

  const { width, height } = map;
  const tileInfo = buildTileLookup(source, map);
  const lookup = (gid: number): TileInfo | undefined => tileInfo.get(gidWithoutFlags(gid));

  const blockedTiles = new Uint8Array(width * height);
  const shapes: CollisionShape[] = [];
  const spawns: Record<string, GridPoint> = {};
  const markers: MapMarker[] = [];
  const exits: MapExit[] = [];
  const areas: MapArea[] = [];

  for (const layer of flattenLayers(map.layers)) {
    const where = `layer "${layer.name}"`;

    if (layer.type === "tilelayer") {
      const data = tileData(layer, where, fail);
      if (layer.width !== width || layer.height !== height) fail(`${where} must be the size of the map`);
      const isCollisionLayer = layer.name === LayerNames.collision;
      data.forEach((gid, i) => {
        if (gid === 0) return;
        const info = lookup(gid) ?? fail(`${where} uses unknown tile ${gidWithoutFlags(gid)}`);
        if (isCollisionLayer || property<boolean>(info.tile?.properties, "collides") === true) {
          blockedTiles[i] = 1;
        }
      });
      continue;
    }

    if (layer.type !== "objectgroup") continue;

    for (const object of layer.objects) {
      const what = `${where}, object ${object.id}${object.name ? ` "${object.name}"` : ""}`;
      if (object.rotation) fail(`${what} is rotated; rotation is not supported`);

      switch (layer.name) {
        case LayerNames.collision: {
          if (object.gid) fail(`${what}: only shapes belong on the collision layer`);
          const group = objectGroup(object) ?? DEFAULT_COLLISION_GROUP;
          shapes.push(toGridShape(toPxShape(object, what, fail), group));
          break;
        }
        case LayerNames.spawns: {
          if (!object.point) fail(`${what}: spawns must be points`);
          spawns[object.name || DEFAULT_SPAWN] = { x: quantize(object.x), y: quantize(object.y) };
          break;
        }
        case LayerNames.markers: {
          if (!object.point) fail(`${what}: markers must be points`);
          markers.push({
            name: object.name ?? "",
            type: objectClass(object) ?? "",
            x: quantize(object.x),
            y: quantize(object.y),
            properties: propertyRecord(object),
          });
          break;
        }
        case LayerNames.exits: {
          if (object.gid || object.point || object.ellipse || object.polygon) fail(`${what}: exits must be rectangles`);
          exits.push({
            name: object.name ?? "",
            x: quantize(object.x),
            y: quantize(object.y),
            width: quantize(object.width ?? 0),
            height: quantize(object.height ?? 0),
            toMap: property<string>(object.properties, "toMap") || undefined,
            toSpawn: property<string>(object.properties, "toSpawn") || undefined,
          });
          break;
        }
        case LayerNames.locations: {
          if (object.gid || object.point || object.ellipse || object.polygon) fail(`${what}: locations must be rectangles`);
          if (!object.name) fail(`${what}: locations need a name`);
          areas.push({
            name: object.name!,
            x: quantize(object.x),
            y: quantize(object.y),
            width: quantize(object.width ?? 0),
            height: quantize(object.height ?? 0),
          });
          break;
        }
        default: {
          // Placed tiles (trees, buildings...) bring the collision shapes
          // drawn for them in the tileset, unless switched off per object.
          if (!object.gid) break;
          if (property<boolean>(object.properties, "collides") === false) break;
          const info = lookup(object.gid) ?? fail(`${what} uses unknown tile ${gidWithoutFlags(object.gid)}`);
          shapes.push(...tileObjectShapes(object, info, what, fail));
        }
      }
    }
  }

  if (!spawns[DEFAULT_SPAWN]) fail(`needs a point named "${DEFAULT_SPAWN}" on the "${LayerNames.spawns}" layer`);

  return {
    displayName: property<string>(map.properties, "displayName") ?? source,
    width,
    height,
    collision: {
      width,
      height,
      blockedTiles,
      shapes,
      shapeIndex: buildShapeIndex(width, height, shapes),
    },
    spawns,
    markers,
    exits,
    areas,
  };
}

function flattenLayers(layers: TiledLayer[]): TiledLayer[] {
  return layers.flatMap((layer) => (layer.type === "group" ? flattenLayers(layer.layers) : [layer]));
}

function tileData(layer: TiledTileLayer, where: string, fail: (message: string) => never): number[] {
  if (!Array.isArray(layer.data)) {
    fail(`${where} is compressed; set Tile Layer Format to CSV in Map Properties`);
  }
  return layer.data as number[];
}

function buildTileLookup(source: string, map: TiledMap): Map<number, TileInfo> {
  const lookup = new Map<number, TileInfo>();
  for (const set of map.tilesets) {
    if ("source" in set) {
      throw new MapLoadError(source, `tileset ${set.source} is external; resolve it with resolveTiledMap() first`);
    }
    const tilesById = new Map((set.tiles ?? []).map((tile) => [tile.id, tile]));
    for (let id = 0; id < set.tilecount; id++) {
      const tile = tilesById.get(id);
      lookup.set(set.firstgid + id, {
        tileset: set,
        tile,
        width: tile?.imagewidth ?? set.tilewidth,
        height: tile?.imageheight ?? set.tileheight,
      });
    }
  }
  return lookup;
}

function objectClass(object: TiledObject): string | undefined {
  return object.type || object.class || undefined;
}

// A shape's collision group: its "group" property, else its class.
function objectGroup(object: TiledObject): string | undefined {
  return property<string>(object.properties, "group") ?? objectClass(object);
}

function propertyRecord(object: TiledObject): Record<string, unknown> {
  return Object.fromEntries((object.properties ?? []).map((p) => [p.name, p.value]));
}

function toPxShape(object: TiledObject, what: string, fail: (message: string) => never): PxShape {
  if (object.point) fail(`${what}: a point can't be a collision shape`);
  if (object.polyline) fail(`${what}: polylines aren't closed; use a polygon`);
  if (object.polygon) {
    if (object.polygon.length < 3) fail(`${what}: a polygon needs at least 3 points`);
    return { kind: "polygon", points: object.polygon.map((p) => ({ x: object.x + p.x, y: object.y + p.y })) };
  }
  const w = object.width ?? 0;
  const h = object.height ?? 0;
  if (w <= 0 || h <= 0) fail(`${what}: shape has no size`);
  return { kind: object.ellipse ? "ellipse" : "rect", x: object.x, y: object.y, w, h };
}

function toGridShape(shape: PxShape, group: string): CollisionShape {
  if (shape.kind === "polygon") {
    return { kind: "polygon", group, points: shape.points.map((p) => ({ x: quantize(p.x), y: quantize(p.y) })) };
  }
  if (shape.kind === "rect") {
    return { kind: "rect", group, x: quantize(shape.x), y: quantize(shape.y), width: quantize(shape.w), height: quantize(shape.h) };
  }
  const cx = quantize(shape.x + shape.w / 2);
  const cy = quantize(shape.y + shape.h / 2);
  if (shape.w === shape.h) return { kind: "circle", group, cx, cy, r: quantize(shape.w / 2) };
  return { kind: "ellipse", group, cx, cy, rx: quantize(shape.w / 2), ry: quantize(shape.h / 2) };
}

// Collision shapes a placed tile brings from its tileset definition, moved
// to where the tile object stands. Tile objects are anchored at their
// bottom-left corner and may be resized or flipped horizontally.
function tileObjectShapes(object: TiledObject, info: TileInfo, what: string, fail: (message: string) => never): CollisionShape[] {
  const local = info.tile?.objectgroup?.objects ?? [];
  if (local.length === 0) return [];

  const objectWidth = object.width || info.width;
  const objectHeight = object.height || info.height;
  const scaleX = objectWidth / info.width;
  const scaleY = objectHeight / info.height;
  const flip = isFlippedHorizontally(object.gid!);
  const left = object.x;
  const top = object.y - objectHeight;

  const place = (x: number, y: number) => ({
    x: left + (flip ? info.width - x : x) * scaleX,
    y: top + y * scaleY,
  });

  return local.map((shapeObject) => {
    if (shapeObject.rotation) fail(`${what}: its tile's collision shape is rotated; rotation is not supported`);
    const shape = toPxShape(shapeObject, `${what} (tile collision shape)`, fail);
    const group = objectGroup(shapeObject) ?? info.tile?.type ?? DEFAULT_COLLISION_GROUP;

    if (shape.kind === "polygon") {
      return toGridShape({ kind: "polygon", points: shape.points.map((p) => place(p.x, p.y)) }, group);
    }
    const a = place(shape.x, shape.y);
    const b = place(shape.x + shape.w, shape.y + shape.h);
    return toGridShape(
      { kind: shape.kind, x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) },
      group,
    );
  });
}

