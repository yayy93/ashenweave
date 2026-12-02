import { rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

// Production builds ship the optimised art only (public/assets/optimized,
// see tools/assets/optimize_assets.mjs); the originals stay in the
// repository for editing and for ?assets=original in development.
// KEEP_ORIGINAL_ASSETS=1 keeps them in the build too.
const REPLACED_BY_OPTIMIZED = [
  "assets/third-party/polyhaven/textures",
  "assets/third-party/polyhaven/models",
  "assets/third-party/quaternius/characters",
  "assets/third-party/quaternius/mannequin.glb",
  "assets/ashenweave/buildings",
];

function dropOriginalAssets(): Plugin {
  let outDir = "dist";
  return {
    name: "drop-original-assets",
    apply: "build",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      if (process.env.KEEP_ORIGINAL_ASSETS === "1") return;
      for (const path of REPLACED_BY_OPTIMIZED) rmSync(join(outDir, path), { recursive: true, force: true });
    },
  };
}

// The 3D client imports shared/ and src/net/ from the repository root.
export default defineConfig({
  server: {
    port: 5180,
    fs: { allow: [fileURLToPath(new URL("../..", import.meta.url))] },
  },
  build: {
    chunkSizeWarningLimit: 6000,
    rollupOptions: { input: { main: "index.html", character: "character.html" } },
  },
  plugins: [dropOriginalAssets()],
});
