import { Engine, WebGPUEngine, type AbstractEngine } from "@babylonjs/core";

export type EngineKind = "WebGPU" | "WebGL 2";

// WebGPU where the browser supports it, else WebGL 2.
export async function createEngine(canvas: HTMLCanvasElement, prefer: "auto" | "webgl", renderScale?: number): Promise<{ engine: AbstractEngine; kind: EngineKind }> {
  let engine: AbstractEngine;
  let kind: EngineKind;
  if (prefer !== "webgl" && (await WebGPUEngine.IsSupportedAsync)) {
    const webgpu = new WebGPUEngine(canvas, { antialias: true, stencil: true });
    await webgpu.initAsync();
    engine = webgpu;
    kind = "WebGPU";
  } else {
    engine = new Engine(canvas, true, { stencil: true, preserveDrawingBuffer: true }, false);
    kind = "WebGL 2";
  }
  const scale = renderScale ?? Math.min(window.devicePixelRatio || 1, 1.5);
  engine.setHardwareScalingLevel(1 / scale);
  window.addEventListener("resize", () => engine.resize());
  return { engine, kind };
}
