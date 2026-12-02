# Asset optimisation (measured 2026-11-14)

## Pipeline

```
node tools/assets/optimize_assets.mjs      (about 1 minute; Node 24)
```

- **Output:** optimised copies go to `apps/client-babylon/public/assets/optimized/`, and the lookup table goes to `src/assetManifest.json`. The client loads assets through `asset(url)` (`src/assets.ts`). `?assets=original` loads the originals, for comparison.
- **Production build:** drops the originals that have optimised copies (`vite.config.ts`). `KEEP_ORIGINAL_ASSETS=1` keeps them.
- **New dependencies** (dev-only, root `package.json`): `@gltf-transform/core`, `@gltf-transform/extensions` and `@gltf-transform/functions` 4.5.1; `meshoptimizer` 1.3.0; `sharp` 0.35.5.

| Group | Treatment | On disk |
|---|---|---|
| Ground and building textures (Poly Haven) | 2048 JPEG → 1024 WebP (quality 82 colour, 90 normal, 86 data) | 72.4 → 10.2 MB |
| Prop and plant models (Poly Haven) | dedup + prune + meshopt compression + WebP textures (512 for small props, 1024 otherwise), one `.glb` each | 54.0 → 8.4 MB |
| Characters (Quaternius) | WebP textures at 1024, shared between parts; animation library resampled + meshopt | 51.5 → 9.9 MB |
| Elder's Hall | meshopt, keeping material names and unused UVs (the game textures it by name) | 1.6 → 0.7 MB |
| Production build (whole `dist/`) | | 216 → 47 MB |

## Measured in the browser

**Setup:**

- **Server and browser:** the production build served by `vite preview`, in headless Chrome 1600×900 on the development Mac.
- **First visit:** browser cache cleared before each run.
- **Network:** Chrome's network throttling with 30 ms latency.
- **Measurement:** transfer is the sum of encoded bytes received; "ready" is when the loading screen closes on a playable map.

| Case | Transfer | Ready in | fps | JS heap | GPU textures (est.) |
|---|---|---|---|---|---|
| **Before**, village, WebGPU, 50 Mbps | 182.9 MB | 33.6 s | 61 | 523 MB | 1,649 MB |
| **After**, village, WebGPU, 50 Mbps | **33.8 MB** | **9.0 s** | 61 | 305 MB | 793 MB |
| After, village, WebGPU, 10 Mbps | 33.8 MB | 30.9 s | 61 | 299 MB | 793 MB |
| After, village, WebGL 2, 50 Mbps | 33.8 MB | 8.4 s | 60 | 323 MB | 757 MB |
| After, wilderness, WebGPU, 50 Mbps | 31.6 MB | 7.7 s | 61 | 243 MB | 723 MB |
| After, wilderness, WebGL 2, 50 Mbps | 31.6 MB | 9.6 s | 52 | 322 MB | 687 MB |

**Village transfer after optimisation, by group:**

| Group | Size |
|---|---|
| Textures | 10.2 MB |
| Characters | 9.4 MB |
| Props and plants | 8.4 MB |
| Sky | 2.9 MB |
| Code | 1.9 MB |
| Elder's Hall | 0.7 MB |

**Inside the Elder's Hall** (production): 60 fps on WebGPU, about 55 fps on WebGL 2.

**Before, with the cache disabled entirely** (every repeated request downloaded again): 268 MB and 48 s. With the cache on, a first visit doesn't re-download shared textures, which is the realistic case shown above.

**Region loading:** the village makes **no** wilderness-only requests (the hyena model loads only on maps with enemy spawns). Wilderness-only assets are 0.35 MB today.

## Visual regressions found and fixed

| Problem | Cause | Fix |
|---|---|---|
| Characters' outfit parts exploded into fragments | Meshopt quantisation puts a dequantising transform on each part's node; the game drops it when binding a part to the base body's skeleton | Character parts are not mesh-compressed (textures were 90% of their size) |
| The hall's thatch, stone and rugs lost their textures | `prune` removed texture coordinates that no texture in the file used (the game adds textures later), and `dedup` merged materials that differ only by name | `prune({ keepAttributes: true })`; materials not deduplicated for the hall |

Remaining differences, from side-by-side screenshots: textures are slightly softer close up (1024 instead of 2048) and the cobbles show a little less fine detail. Nothing else is visible at normal camera distance.

## Not done yet

- **KTX2 / Basis GPU textures:** not used. Encoding them needs the KTX-Software `toktx` binary, which isn't available from Homebrew; installing it is a separate tool decision. WebP already meets the download target. KTX2 would mainly cut **GPU memory** (about 790 MB estimated → about 200 MB) and is worth doing before supporting low-memory devices.
- **The sky:** a 2.9 MB HDR. It could be 1 MB as a smaller or RGBE-PNG sky.
- **Characters:** all four outfit sets load up front; only those in use could load. That saves about 4 MB.
- **CDN-level compression** (gzip or brotli for `.bin`, `.gltf` and `.js`) isn't measured here, because `vite preview` doesn't compress.

## KTX2 / Basis Universal (measured 2026-11-14, optional)

- **Encoder:** `tools/assets/encode_ktx2.mjs`, using `basisu` 2.50 from Homebrew's `basis_universal`.
- **Formats:** colour maps in ETC1S; normal and data maps in UASTC with rate–distortion optimisation (RDO). All at 1024 with mipmaps and Zstandard supercompression.
- **Decoding:** Babylon's `@babylonjs/ktx2decoder` 9.36, decoding on the main thread. Its WebAssembly is self-hosted in `optimized/decoders/ktx2/`.
- **Switches:** `?textures=ktx2` turns it on; WebP stays the default and the fallback.

Village, production build, first visit, 50 Mbps, 1600×900:

| Textures | Engine | Transfer | Ready in | GPU texture memory (from loaded formats) |
|---|---|---|---|---|
| WebP | WebGPU | 33.8 MB | 9.4 s | about 794 MB |
| KTX2 | WebGPU | 51.7 MB | 11.8 s | about 602 MB |
| WebP | WebGL 2 | 33.8 MB | 9.6 s | about 758 MB |
| KTX2 | WebGL 2 | 51.7 MB | 11.7 s | about 606 MB; 36 textures block-compressed on the GPU |

- **GPU memory:** calculated from the width, height and GPU format Babylon reports for each texture it loaded, not read from the GPU driver. On WebGL 2 the 36 KTX2 textures were confirmed block-compressed. On WebGPU my format table didn't recognise Babylon's format codes, so that figure is less certain.
- **Download:** 17.9 MB larger. UASTC normal and data maps compress far less than WebP.
- **Frame rate:** not compared. During these runs the Mac was on battery at 3%, and the browser was capped at 30 fps for everything, even an empty render loop.

**Decision: keep WebP as the default.** KTX2 saves roughly 190 MB of GPU texture memory but breaks the download target. Revisit with ETC1S for normal maps (smaller, lower quality), or as an automatic choice for low-memory devices.
