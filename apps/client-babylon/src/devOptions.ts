// Developer settings from the page URL, e.g.
// ?engine=webgl&character=highland-scout&offline=1&debugCollision=1
export type DevOptions = {
  // Force WebGL 2 even where WebGPU is available.
  engine: "auto" | "webgl";
  // Only a request; the server decides.
  characterId?: string;
  interpolationDelayMs: number;
  // Run without a server (local movement only), e.g. to profile rendering.
  offline: boolean;
  debugCollision: boolean;
  // Screen-space ambient occlusion (costly).
  ssao: boolean;
  // Render resolution as a multiple of CSS pixels (default: up to 1.5x on
  // high-density screens).
  renderScale?: number;
  // Reproduce the first prototype's camera framing.
  legacyCamera: boolean;
  // Start on this 3D map (with ?character= or ?offline=1).
  map?: string;
};

export function readDevOptions(): DevOptions {
  const params = new URLSearchParams(window.location.search);
  const delay = Number(params.get("interpolationDelay"));
  const scale = Number(params.get("renderScale"));
  return {
    engine: params.get("engine") === "webgl" ? "webgl" : "auto",
    characterId: params.get("character") ?? undefined,
    interpolationDelayMs: params.has("interpolationDelay") && Number.isFinite(delay) && delay >= 0 ? delay : 100,
    offline: params.get("offline") === "1",
    debugCollision: params.get("debugCollision") === "1",
    ssao: params.get("ssao") === "1",
    renderScale: params.has("renderScale") && scale > 0 ? scale : undefined,
    legacyCamera: params.get("camera") === "legacy",
    map: params.get("map") ?? undefined,
  };
}
