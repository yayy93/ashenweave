// Where things sit on the world map: positions for the places in the world
// registry (shared/regions.ts), plus landmarks known only by sight. Names,
// regions and kingdoms come from the registry; roads come from the maps'
// own exits, so the world map can't show a connection travel doesn't have.
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

import { KINGDOMS, mapDisplayName, regionOfMap, SCENE_MAPS, sceneMap, type SceneMapId } from "./regions.js";
import { SCENES } from "./scenes/index.js";

// Atlas coordinates: 0-100 across a kingdom's sheet, x east, y south.
export type AtlasPoint = { x: number; y: number };

export type AtlasPlace = {
  mapId: SceneMapId;
  at: AtlasPoint;
  kind: "village" | "wilds" | "ruin" | "fortress";
};

export type AtlasLandmark = {
  id: string;
  name: string;
  at: AtlasPoint;
  // Shown but not travelable: why (e.g. seen from afar, not yet reached).
  note: string;
};

export type KingdomSheet = {
  kingdomId: keyof typeof KINGDOMS;
  // The kingdom's outline on its sheet (a closed polygon).
  outline: AtlasPoint[];
  places: AtlasPlace[];
  landmarks: AtlasLandmark[];
};

export const ATLAS: { worldName: string; sheets: KingdomSheet[] } = {
  worldName: "Ashenweave",
  sheets: [
    {
      kingdomId: "highland-kingdoms",
      outline: [
        { x: 12, y: 30 }, { x: 24, y: 14 }, { x: 46, y: 8 }, { x: 70, y: 10 }, { x: 88, y: 22 }, { x: 92, y: 46 },
        { x: 84, y: 70 }, { x: 64, y: 88 }, { x: 38, y: 90 }, { x: 18, y: 76 }, { x: 8, y: 54 },
      ],
      places: [
        { mapId: "highland-village-3d", at: { x: 36, y: 64 }, kind: "village" },
        { mapId: "highland-wilderness-3d", at: { x: 56, y: 44 }, kind: "wilds" },
        { mapId: "forgotten-watchtower-3d", at: { x: 72, y: 26 }, kind: "ruin" },
      ],
      landmarks: [],
    },
  ],
};

export type AtlasRoad = { from: SceneMapId; to: SceneMapId };

// Every connection between places on the atlas, from the 3D maps' exits
// (each pair once).
export function atlasRoads(): AtlasRoad[] {
  const roads: AtlasRoad[] = [];
  const seen = new Set<string>();
  for (const [mapId, def] of Object.entries(SCENE_MAPS) as [SceneMapId, (typeof SCENE_MAPS)[SceneMapId]][]) {
    if (sceneMap(mapId)?.instanced) continue;
    for (const exit of SCENES[def.scene]?.exits ?? []) {
      // Private instances are part of their place, not separate stops.
      if (!exit.toMap || !(exit.toMap in SCENE_MAPS) || sceneMap(exit.toMap)?.instanced) continue;
      const key = [mapId, exit.toMap].sort().join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      roads.push({ from: mapId, to: exit.toMap as SceneMapId });
    }
  }
  return roads;
}

// A place's label and region, from the registry.
export function atlasLabel(mapId: SceneMapId): { name: string; region: string } {
  return { name: mapDisplayName(mapId), region: regionOfMap(mapId)?.displayName ?? "" };
}
