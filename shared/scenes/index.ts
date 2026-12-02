// Every 3D map layout, by scene ID (see SCENE_MAPS in shared/regions.ts).
// Plain TypeScript only.

import { HIGHLAND_VILLAGE } from "./highlandVillage.js";
import { HIGHLAND_WILDERNESS } from "./highlandWilderness.js";
import { FORGOTTEN_WATCHTOWER } from "./forgottenWatchtower.js";
import { WATCHTOWER_SANCTUM } from "./watchtowerSanctum.js";
import { LOOM_WARDENS_WATCHTOWER } from "./loomWardensWatchtower.js";
import type { SceneLayout } from "./sceneMap.js";

export const SCENES: Record<string, SceneLayout> = {
  [HIGHLAND_VILLAGE.id]: HIGHLAND_VILLAGE,
  [HIGHLAND_WILDERNESS.id]: HIGHLAND_WILDERNESS,
  [FORGOTTEN_WATCHTOWER.id]: FORGOTTEN_WATCHTOWER,
  [WATCHTOWER_SANCTUM.id]: WATCHTOWER_SANCTUM,
  [LOOM_WARDENS_WATCHTOWER.id]: LOOM_WARDENS_WATCHTOWER,
};
