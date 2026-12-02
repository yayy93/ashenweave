import assert from "node:assert/strict";
import { test } from "node:test";
import { isBlocked } from "../../shared/maps/collision.ts";
import { loadWorldMap, MapLoadError, resolveTiledMap, tilesetSources } from "../../shared/maps/loadTiledMap.ts";
import { joinPath } from "../../shared/maps/paths.ts";
import type { TiledLayer, TiledMap, TiledObject, TiledTileset } from "../../shared/maps/tiled.ts";

const T = 64;
const spawnLayer: TiledLayer = {
  type: "objectgroup", name: "spawns",
  objects: [{ id: 99, name: "default", x: T, y: T, point: true }],
};

function makeMap(layers: TiledLayer[], extra: Partial<TiledMap> = {}): TiledMap {
  return {
    orientation: "orthogonal", infinite: false, width: 10, height: 8, tilewidth: T, tileheight: T,
    tilesets: [], layers: [...layers, spawnLayer], ...extra,
  };
}

const shapes = (objects: TiledObject[]): TiledLayer => ({ type: "objectgroup", name: "collision", objects });
const tiles = (name: string, set: Record<number, number>): TiledLayer => {
  const data = new Array(80).fill(0);
  for (const [i, gid] of Object.entries(set)) data[Number(i)] = gid;
  return { type: "tilelayer", name, width: 10, height: 8, data };
};

const terrain: TiledTileset & { firstgid: number } = {
  firstgid: 1, name: "terrain", tilewidth: T, tileheight: T, tilecount: 4, columns: 4, image: "terrain.png",
  tiles: [{ id: 2, properties: [{ name: "collides", type: "bool", value: true }] }],
};

// An image-collection tileset: a 128x192 tree whose trunk is a 32 px circle
// centred 40 px from the left, 16 px above the bottom.
const props: TiledTileset & { firstgid: number } = {
  firstgid: 10, name: "props", tilewidth: 128, tileheight: 192, tilecount: 1, columns: 0,
  tiles: [{
    id: 0, image: "props/tree.png", imagewidth: 128, imageheight: 192, type: "tree",
    objectgroup: { objects: [{ id: 1, x: 24, y: 160, width: 32, height: 32, ellipse: true }] },
  }],
};

test("tiles on the collision layer block their whole tile", () => {
  const map = loadWorldMap("t", makeMap([tiles("collision", { 13: 1 })], { tilesets: [terrain] }));
  // Tile 13 is column 3, row 1.
  assert.equal(isBlocked(map.collision, 3, 1), true);
  assert.equal(isBlocked(map.collision, 3.99, 1.99), true);
  assert.equal(isBlocked(map.collision, 4, 1), false);
  assert.equal(isBlocked(map.collision, 2.99, 1.5), false);
});

test("tiles marked collides block on any tile layer; others don't", () => {
  const map = loadWorldMap("t", makeMap([tiles("ground", { 0: 1, 1: 3 })], { tilesets: [terrain] }));
  assert.equal(isBlocked(map.collision, 0.5, 0.5), false);
  assert.equal(isBlocked(map.collision, 1.5, 0.5), true);
});

test("rectangle, ellipse and polygon shapes", () => {
  const map = loadWorldMap("t", makeMap([shapes([
    { id: 1, x: 64, y: 64, width: 128, height: 64 },
    { id: 2, x: 320, y: 64, width: 128, height: 64, ellipse: true },
    { id: 3, x: 64, y: 320, polygon: [{ x: 0, y: 0 }, { x: 128, y: 0 }, { x: 0, y: 128 }] },
  ])]));
  const c = map.collision;
  assert.equal(isBlocked(c, 2, 1.5), true);
  assert.equal(isBlocked(c, 3.01, 1.5), false);
  assert.equal(isBlocked(c, 6, 1.5), true);
  assert.equal(isBlocked(c, 5.1, 1.1), false); // ellipse corner
  assert.equal(isBlocked(c, 1.4, 5.4), true);
  assert.equal(isBlocked(c, 2.6, 6.6), false); // other side of the diagonal
});

test("shapes take their collision group from the group property or class", () => {
  const map = loadWorldMap("t", makeMap([shapes([
    { id: 1, x: 0, y: 0, width: 64, height: 64 },
    { id: 2, x: 0, y: 0, width: 64, height: 64, type: "water" },
    { id: 3, x: 0, y: 0, width: 64, height: 64, type: "water", properties: [{ name: "group", value: "low" }] },
  ])]));
  assert.deepEqual(map.collision.shapes.map((s) => s.group), ["solid", "water", "low"]);
});

test("placed tiles bring their tileset collision shapes, moved, flipped and scaled", () => {
  const place = (extra: Partial<TiledObject>): TiledObject => ({ id: 1, gid: 10, x: 128, y: 448, width: 128, height: 192, ...extra });
  const load = (object: TiledObject) =>
    loadWorldMap("t", makeMap([{ type: "objectgroup", name: "objects", objects: [object] }], { tilesets: [props] })).collision.shapes;

  // Bottom-left at (2, 7) tiles: trunk centre (128+40, 448-16) px.
  assert.deepEqual(load(place({})), [{ kind: "circle", group: "tree", cx: 168 / T, cy: 432 / T, r: 0.25 }]);
  // Flipped horizontally: centre mirrored within the image (128-40 = 88).
  assert.deepEqual(load(place({ gid: (10 | 0x80000000) >>> 0 })), [{ kind: "circle", group: "tree", cx: 216 / T, cy: 432 / T, r: 0.25 }]);
  // Drawn at double width: circle becomes an ellipse.
  const [wide] = load(place({ width: 256 }));
  assert.equal(wide.kind, "ellipse");
  // Switched off on this object.
  assert.deepEqual(load(place({ properties: [{ name: "collides", value: false }] })), []);
});

test("spawns, markers and exits are read", () => {
  const map = loadWorldMap("t", makeMap([
    { type: "objectgroup", name: "markers", objects: [{ id: 1, name: "elder", type: "npc", x: 96, y: 160, point: true, properties: [{ name: "role", value: "quest" }] }] },
    { type: "objectgroup", name: "exits", objects: [{ id: 2, name: "north-road", x: 0, y: 0, width: 128, height: 64, properties: [{ name: "toMap", value: "pass" }] }] },
  ]));
  assert.deepEqual(map.spawns.default, { x: 1, y: 1 });
  assert.deepEqual(map.markers, [{ name: "elder", type: "npc", x: 1.5, y: 2.5, properties: { role: "quest" } }]);
  assert.deepEqual(map.exits, [{ name: "north-road", x: 0, y: 0, width: 2, height: 1, toMap: "pass", toSpawn: undefined }]);
});

test("shapes are indexed in every tile they overlap", () => {
  const map = loadWorldMap("t", makeMap([shapes([{ id: 1, x: 32, y: 32, width: 400, height: 300 }])]));
  // A point deep inside the rectangle, far from its top-left tile.
  assert.equal(isBlocked(map.collision, 6.5, 5), true);
});

test("maps that break the conventions are rejected with a clear message", () => {
  const rejects = (map: TiledMap, pattern: RegExp) => assert.throws(() => loadWorldMap("bad.tmj", map), (e: unknown) => e instanceof MapLoadError && pattern.test((e as Error).message));
  rejects(makeMap([], { infinite: true }), /infinite/);
  rejects(makeMap([], { tilewidth: 32 }), /64x64/);
  rejects(makeMap([], { orientation: "isometric" }), /orthogonal/);
  rejects(makeMap([shapes([{ id: 1, x: 0, y: 0, width: 64, height: 64, rotation: 45 }])]), /rotat/);
  rejects(makeMap([shapes([{ id: 1, x: 0, y: 0, point: true }])]), /point/);
  rejects(makeMap([{ type: "tilelayer", name: "ground", width: 10, height: 8, data: "eJw=", encoding: "base64" }]), /CSV/);
  rejects({ ...makeMap([]), layers: [] }, /default/);
  rejects(makeMap([], { tilesets: [{ firstgid: 1, source: "x.tsj" }] }), /external/);
  rejects(makeMap([tiles("ground", { 0: 50 })]), /unknown tile/);
});

test("external tilesets are embedded with image paths relative to public/", () => {
  const map = makeMap([], { tilesets: [{ firstgid: 1, source: "../../tilesets/terrain.tsj" }] });
  const path = "assets/maps/region/a.tmj";
  assert.deepEqual(tilesetSources(path, map), ["assets/tilesets/terrain.tsj"]);
  const { firstgid: _, ...external } = terrain;
  const resolved = resolveTiledMap(path, map, { "assets/tilesets/terrain.tsj": external });
  const set = resolved.tilesets[0] as TiledTileset & { firstgid: number };
  assert.equal(set.firstgid, 1);
  assert.equal(set.image, "assets/tilesets/terrain.png");
  assert.throws(() => resolveTiledMap(path, map, {}), /not loaded/);
});

test("joinPath resolves . and .. and refuses to leave the asset folder", () => {
  assert.equal(joinPath("assets/maps/a", "../../tilesets/./t.tsj"), "assets/tilesets/t.tsj");
  assert.throws(() => joinPath("assets", "../../etc/passwd"));
});
