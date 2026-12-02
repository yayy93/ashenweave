// Delay (ms) at which remote entities are drawn behind the server, so there
// are always two updates to smooth between. Also used by lag compensation.
const DEFAULT_INTERPOLATION_DELAY_MS = 100;

export type DevOptions = {
  // Only a request; the server decides.
  characterId?: string;
  // Which map to join; unknown IDs fall back to the default map.
  mapId?: string;
  interpolationDelayMs: number;
  // Outline everything that blocks movement.
  debugCollision: boolean;
};

// Developer-only settings from the page URL, e.g.
// ?character=royal-guard&map=legacy-frontier&interpolationDelay=0&debugCollision=1
export function readDevOptions(): DevOptions {
  const params = new URLSearchParams(window.location.search);
  const delay = Number(params.get("interpolationDelay"));
  const hasDelay = params.has("interpolationDelay") && Number.isFinite(delay) && delay >= 0;

  return {
    characterId: params.get("character") ?? undefined,
    mapId: params.get("map") ?? undefined,
    interpolationDelayMs: hasDelay ? delay : DEFAULT_INTERPOLATION_DELAY_MS,
    debugCollision: params.get("debugCollision") === "1",
  };
}
