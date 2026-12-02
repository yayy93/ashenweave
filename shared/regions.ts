// The world's structure: World -> Kingdom -> Region -> Map -> Location.
// Adding a map means adding its Tiled file and one entry in MAPS (and its
// region); locations name the places players are told they have reached.
// Plain TypeScript only: no Phaser or Colyseus imports.

import { rectContains } from "./maps/exits.js";
import type { GridPoint, WorldMap } from "./maps/WorldMap.js";

export type KingdomDefinition = {
  id: string;
  displayName: string;
};

export type RegionDefinition = {
  id: string;
  kingdomId: string;
  displayName: string;
};

export type MapDefinition = {
  id: string;
  regionId: string;
  // Tiled map file, relative to the client's public/ folder.
  file: string;
};

export const KINGDOMS = {
  "highland-kingdoms": { id: "highland-kingdoms", displayName: "The Highland Kingdoms" },
  development: { id: "development", displayName: "Development" },
} as const satisfies Record<string, KingdomDefinition>;

export const REGIONS = {
  // Highland settlements on the edge of the wilderness, below the
  // Forgotten Watchtower. The first playable region.
  "watchtower-highlands": { id: "watchtower-highlands", kingdomId: "highland-kingdoms", displayName: "The Watchtower Highlands" },
  "test-grounds": { id: "test-grounds", kingdomId: "development", displayName: "Test Grounds" },
} as const satisfies Record<string, RegionDefinition>;

export const MAPS = {
  // Highland Village and the Forgotten Watchtower, joined by the old road.
  "watchtower-outskirts": {
    id: "watchtower-outskirts",
    regionId: "watchtower-highlands",
    file: "assets/maps/highland-kingdoms/watchtower-outskirts.tmj",
  },
  // South of the village, down the southern road.
  "highland-wilderness": {
    id: "highland-wilderness",
    regionId: "watchtower-highlands",
    file: "assets/maps/highland-kingdoms/highland-wilderness.tmj",
  },
  // Beneath the Forgotten Watchtower, through its doorway.
  "watchtower-dungeon": {
    id: "watchtower-dungeon",
    regionId: "watchtower-highlands",
    file: "assets/maps/highland-kingdoms/watchtower-dungeon.tmj",
  },
  // The original 20x20 prototype area, kept as a fixed map for the
  // automated tests.
  "legacy-frontier": { id: "legacy-frontier", regionId: "test-grounds", file: "assets/maps/test-grounds/legacy-frontier.tmj" },
  // Two small maps joined by exits, for the travel tests.
  "travel-test-west": { id: "travel-test-west", regionId: "test-grounds", file: "assets/maps/test-grounds/travel-test-west.tmj" },
  "travel-test-east": { id: "travel-test-east", regionId: "test-grounds", file: "assets/maps/test-grounds/travel-test-east.tmj" },
} as const satisfies Record<string, MapDefinition>;

export type MapId = keyof typeof MAPS;

// 3D maps for the Babylon.js client, built from a layout in shared/scenes/
// instead of a Tiled file. They run in the same kind of room as any map.
export type SceneMapDefinition = {
  id: string;
  regionId: string;
  scene: string;
  // The age it belongs to (shared/eras.ts; default "present") and the place
  // it is, so one place can exist in several eras.
  era?: string;
  place?: string;
  // A private copy per party or player (story encounters). Players can only
  // enter through a gateway, and their position is saved as `returnTo`.
  instanced?: boolean;
  returnTo?: { mapId: string; spawn: string };
};

export const SCENE_MAPS = {
  "highland-village-3d": { id: "highland-village-3d", regionId: "watchtower-highlands", scene: "highland-village" },
  "highland-wilderness-3d": { id: "highland-wilderness-3d", regionId: "watchtower-highlands", scene: "highland-wilderness" },
  "forgotten-watchtower-3d": { id: "forgotten-watchtower-3d", regionId: "watchtower-highlands", scene: "forgotten-watchtower", era: "present", place: "forgotten-watchtower" },
  "watchtower-sanctum": {
    id: "watchtower-sanctum", regionId: "watchtower-highlands", scene: "watchtower-sanctum", era: "present", place: "forgotten-watchtower",
    instanced: true, returnTo: { mapId: "forgotten-watchtower-3d", spawn: "from-sanctum" },
  },
  // The same place in the Age of the Loom-Wardens, through the seam in the
  // sanctum (Chapter 1, part 2). A private copy per party; a dropped
  // traveller wakes in the present ruin.
  "watchtower-loom-wardens": {
    id: "watchtower-loom-wardens", regionId: "watchtower-highlands", scene: "loom-wardens-watchtower", era: "loom-wardens", place: "forgotten-watchtower",
    instanced: true, returnTo: { mapId: "forgotten-watchtower-3d", spawn: "from-sanctum" },
  },
} as const satisfies Record<string, SceneMapDefinition>;

export function sceneMap(id: string): SceneMapDefinition | undefined {
  return (SCENE_MAPS as Record<string, SceneMapDefinition>)[id];
}

export type SceneMapId = keyof typeof SCENE_MAPS;

export function isSceneMapId(value: unknown): value is SceneMapId {
  return typeof value === "string" && Object.hasOwn(SCENE_MAPS, value);
}

export const DEFAULT_MAP_ID: MapId = "watchtower-outskirts";

export function isMapId(value: unknown): value is MapId {
  return typeof value === "string" && Object.hasOwn(MAPS, value);
}

// Any request that isn't a known map gets the default.
export function resolveMapId(requested: unknown): MapId {
  return isMapId(requested) ? requested : DEFAULT_MAP_ID;
}

export type LocationDefinition = {
  id: string;
  displayName: string;
  mapId: MapId | SceneMapId;
  // The rectangle of that name on the map's "locations" layer. Without one,
  // the location is the whole map.
  area?: string;
};

// The places of the first region. A map may hold several locations.
export const LOCATIONS = {
  "highland-village": { id: "highland-village", displayName: "Highland Village", mapId: "watchtower-outskirts", area: "highland-village" },
  "forgotten-watchtower": { id: "forgotten-watchtower", displayName: "The Forgotten Watchtower", mapId: "watchtower-outskirts", area: "forgotten-watchtower" },
  "highland-wilderness": { id: "highland-wilderness", displayName: "Highland Wilderness", mapId: "highland-wilderness" },
  "watchtower-dungeon": { id: "watchtower-dungeon", displayName: "Watchtower Dungeon", mapId: "watchtower-dungeon" },
  // The Highland Village again, as the 3D client's map.
  "highland-village-3d": { id: "highland-village-3d", displayName: "Highland Village", mapId: "highland-village-3d" },
  "highland-wilderness-3d": { id: "highland-wilderness-3d", displayName: "Highland Wilderness", mapId: "highland-wilderness-3d" },
  "forgotten-watchtower-3d": { id: "forgotten-watchtower-3d", displayName: "The Forgotten Watchtower", mapId: "forgotten-watchtower-3d" },
  "watchtower-sanctum": { id: "watchtower-sanctum", displayName: "The Sanctum Beneath the Tower", mapId: "watchtower-sanctum" },
  "watchtower-loom-wardens": { id: "watchtower-loom-wardens", displayName: "The Watchtower, in the Age of the Loom-Wardens", mapId: "watchtower-loom-wardens" },
} as const satisfies Record<string, LocationDefinition>;

export type LocationId = keyof typeof LOCATIONS;

// The location at a point on a map: a named area containing it, else the
// map's whole-map location, else none (e.g. the road between two places).
export function locationAt(mapId: string, world: WorldMap, point: GridPoint): LocationDefinition | undefined {
  const here = Object.values(LOCATIONS).filter((location: LocationDefinition) => location.mapId === mapId) as LocationDefinition[];
  return here.find((location) => {
    if (!location.area) return false;
    const area = world.areas.find((a) => a.name === location.area);
    return area !== undefined && rectContains(area, point);
  }) ?? here.find((location) => !location.area);
}

// The region a map belongs to, for any map the server runs.
export function regionOfMap(mapId: string): RegionDefinition | undefined {
  const map = (MAPS as Record<string, MapDefinition>)[mapId] ?? (SCENE_MAPS as Record<string, SceneMapDefinition>)[mapId];
  return map ? (REGIONS as Record<string, RegionDefinition>)[map.regionId] : undefined;
}

// A place's display name, for discovery lists.
export function placeName(kind: "region" | "location", id: string): string | undefined {
  const places: Record<string, { displayName: string }> = kind === "region" ? REGIONS : LOCATIONS;
  return Object.hasOwn(places, id) ? places[id].displayName : undefined;
}

// What players call a map: its whole-map location if it has one, else its
// region (for signposts, the world map and arrival banners).
export function mapDisplayName(mapId: string): string {
  const whole = (Object.values(LOCATIONS) as LocationDefinition[]).find((l) => l.mapId === mapId && !l.area);
  return whole?.displayName ?? regionOfMap(mapId)?.displayName ?? mapId;
}
