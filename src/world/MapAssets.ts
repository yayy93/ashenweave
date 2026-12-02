import Phaser from "phaser";
import { collisionFingerprint } from "../../shared/maps/collision";
import { loadWorldMap, resolveTiledMap, tilesetSources } from "../../shared/maps/loadTiledMap";
import type { TiledMap, TiledTileset } from "../../shared/maps/tiled";
import type { WorldMap } from "../../shared/maps/WorldMap";
import { MAPS, type MapId } from "../../shared/regions";

// A map ready to play: the Tiled data (tilesets embedded, image paths
// relative to public/) for rendering, and the WorldMap the shared loader
// builds from it, exactly as the server does.
export type LoadedMap = {
  id: MapId;
  tiled: TiledMap;
  world: WorldMap;
  fingerprint: string;
};

const mapKey = (id: MapId) => `map:${id}`;
const tilesetKey = (path: string) => `tileset:${path}`;

// Phaser texture key for an image used by a map's tilesets.
export const textureKeyFor = (imagePath: string) => `image:${imagePath}`;

// Queues a map, its external tilesets and all their images on the scene's
// loader. Call from preload(); each file queues the files it refers to.
// Files already loaded (e.g. on returning to a map) are taken from the cache;
// Phaser skips them and never fires their completion events.
export function preloadMap(scene: Phaser.Scene, id: MapId): void {
  const file = MAPS[id].file;

  const withMap = (map: TiledMap) => {
    const external: Record<string, TiledTileset> = {};
    const pending = new Set<string>();

    const queueImages = () => {
      const resolved = resolveTiledMap(file, map, external);
      for (const set of resolved.tilesets) {
        if ("source" in set) continue;
        const images = [set.image, ...(set.tiles ?? []).map((tile) => tile.image)];
        for (const image of images) {
          if (image && !scene.textures.exists(textureKeyFor(image))) scene.load.image(textureKeyFor(image), image);
        }
      }
    };

    for (const path of tilesetSources(file, map)) {
      const cached = scene.cache.json.get(tilesetKey(path)) as TiledTileset | undefined;
      if (cached) {
        external[path] = cached;
        continue;
      }
      pending.add(path);
      scene.load.once(`filecomplete-json-${tilesetKey(path)}`, (_k: string, _t: string, tileset: TiledTileset) => {
        external[path] = tileset;
        pending.delete(path);
        if (pending.size === 0) queueImages();
      });
      scene.load.json(tilesetKey(path), path);
    }
    if (pending.size === 0) queueImages();
  };

  const cachedMap = scene.cache.json.get(mapKey(id)) as TiledMap | undefined;
  if (cachedMap) {
    withMap(cachedMap);
    return;
  }
  scene.load.once(`filecomplete-json-${mapKey(id)}`, (_key: string, _type: string, map: TiledMap) => withMap(map));
  scene.load.json(mapKey(id), file);
}

// After preload: builds the map from the loaded files. Throws a
// MapLoadError if the map breaks the conventions in docs/MAPS.md.
export function buildLoadedMap(scene: Phaser.Scene, id: MapId): LoadedMap {
  const file = MAPS[id].file;
  const map = scene.cache.json.get(mapKey(id)) as TiledMap;
  const external: Record<string, TiledTileset> = {};
  for (const path of tilesetSources(file, map)) {
    external[path] = scene.cache.json.get(tilesetKey(path)) as TiledTileset;
  }

  const tiled = resolveTiledMap(file, map, external);
  const world = loadWorldMap(file, tiled);
  return { id, tiled, world, fingerprint: collisionFingerprint(world.collision) };
}
