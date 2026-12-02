import { KhronosTextureContainer2, MeshoptCompression } from "@babylonjs/core";
import * as KTX2Decoder from "@babylonjs/ktx2decoder";
import manifest from "./assetManifest.json";
import ktx2Manifest from "./assetManifest.ktx2.json";

// Optimised copies of the art (tools/assets/optimize_assets.mjs): WebP
// textures, meshopt-compressed meshes. The originals stay in place;
// ?assets=original loads them instead, for comparison.
//
// ?textures=ktx2 loads KTX2 / Basis Universal versions of the ground and
// building textures (tools/assets/encode_ktx2.mjs), which stay compressed
// on the GPU; ?textures=webp forces WebP. See docs/ASSET_OPTIMIZATION.md for
// the measured trade-off that sets the default.
const params = new URLSearchParams(window.location.search);
const useOriginals = params.get("assets") === "original";
const textures = params.get("textures") === "ktx2" ? "ktx2" : "webp";
const optimised = manifest as Record<string, string>;
const ktx2 = ktx2Manifest as Record<string, string>;

// The URL to load for an asset given by its original path.
export function asset(url: string): string {
  if (useOriginals) return url;
  if (textures === "ktx2" && ktx2[url]) return ktx2[url];
  return optimised[url] ?? url;
}

export const textureFormat = useOriginals ? "original" : textures;

// Decoders are served with the game (not from a CDN).
MeshoptCompression.Configuration = { decoder: { url: "/assets/optimized/decoders/meshopt_decoder.js" } };

// KTX2: Babylon's decoder as an ES module, decoding on the main thread
// (its worker build is a separate CDN bundle), with its WebAssembly
// self-hosted.
const KTX2 = "/assets/optimized/decoders/ktx2";
const k = KTX2Decoder as unknown as Record<string, { WasmModuleURL?: string; JSModuleURL?: string }>;
k.MSCTranscoder.JSModuleURL = `${KTX2}/msc_basis_transcoder.js`;
k.MSCTranscoder.WasmModuleURL = `${KTX2}/msc_basis_transcoder.wasm`;
k.LiteTranscoder_UASTC_ASTC.WasmModuleURL = `${KTX2}/uastc_astc.wasm`;
k.LiteTranscoder_UASTC_BC7.WasmModuleURL = `${KTX2}/uastc_bc7.wasm`;
k.LiteTranscoder_UASTC_RGBA_UNORM.WasmModuleURL = `${KTX2}/uastc_rgba8_unorm_v2.wasm`;
k.LiteTranscoder_UASTC_RGBA_SRGB.WasmModuleURL = `${KTX2}/uastc_rgba8_srgb_v2.wasm`;
k.LiteTranscoder_UASTC_R8_UNORM.WasmModuleURL = `${KTX2}/uastc_r8_unorm.wasm`;
k.LiteTranscoder_UASTC_RG8_UNORM.WasmModuleURL = `${KTX2}/uastc_rg8_unorm.wasm`;
k.ZSTDDecoder.WasmModuleURL = `${KTX2}/zstddec.wasm`;
(globalThis as unknown as { KTX2DECODER: unknown }).KTX2DECODER = KTX2Decoder;
KhronosTextureContainer2.DefaultNumWorkers = 0;
