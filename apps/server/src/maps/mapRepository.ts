import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { collisionFingerprint } from "../../../../shared/maps/collision.js";
import { loadWorldMap, resolveTiledMap, tilesetSources } from "../../../../shared/maps/loadTiledMap.js";
import { SCENES } from "../../../../shared/scenes/index.js";
import { buildSceneWorldMap } from "../../../../shared/scenes/sceneMap.js";
import type { TiledMap, TiledTileset } from "../../../../shared/maps/tiled.js";
import type { WorldMap } from "../../../../shared/maps/WorldMap.js";
import { isSceneMapId, MAPS, SCENE_MAPS, type MapId, type SceneMapId } from "../../../../shared/regions.js";

// The client's public/ folder, where the Tiled files live. The server reads
// the very same files the browser downloads.
// (From __filename: under tsx, __dirname is wrong when this module is
// imported from an ES module, as the tests do.)
const PUBLIC_DIR = resolve(dirname(__filename), "../../../../public");

export type LoadedMap = {
  id: MapId | SceneMapId;
  world: WorldMap;
  // Lets clients check their copy of the map matches.
  fingerprint: string;
};

const cache = new Map<MapId | SceneMapId, LoadedMap>();

const readJson = <T>(path: string): T => JSON.parse(readFileSync(join(PUBLIC_DIR, path), "utf8")) as T;

// Loads (once) and returns a map: a Tiled map, or a 3D scene map built from
// its layout. Throws a MapLoadError naming the file and problem if a Tiled
// map breaks the conventions in docs/MAPS.md.
export function loadMap(id: MapId | SceneMapId): LoadedMap {
  const cached = cache.get(id);
  if (cached) return cached;

  if (isSceneMapId(id)) {
    const scene = SCENES[SCENE_MAPS[id].scene];
    if (!scene) throw new Error(`${id}: unknown scene ${SCENE_MAPS[id].scene}`);
    const world = buildSceneWorldMap(scene);
    const loaded: LoadedMap = { id, world, fingerprint: collisionFingerprint(world.collision) };
    cache.set(id, loaded);
    return loaded;
  }

  const file = MAPS[id].file;
  const tiled = readJson<TiledMap>(file);
  const external: Record<string, TiledTileset> = {};
  for (const path of tilesetSources(file, tiled)) external[path] = readJson<TiledTileset>(path);

  const world = loadWorldMap(file, resolveTiledMap(file, tiled, external));
  const loaded: LoadedMap = { id, world, fingerprint: collisionFingerprint(world.collision) };
  cache.set(id, loaded);
  return loaded;
}
