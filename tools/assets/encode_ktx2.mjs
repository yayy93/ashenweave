// KTX2 / Basis Universal versions of the loose ground and building
// textures, beside their WebP versions (docs/ASSET_OPTIMIZATION.md). KTX2
// stays compressed on the GPU (WebP is decoded to full RGBA), so it mainly
// saves GPU memory. The client uses them with ?textures=ktx2 (or by default,
// if measurements favour it).
//
//   node tools/assets/encode_ktx2.mjs          (needs `basisu`: brew install basis_universal)
//
// Colour maps: ETC1S (small, lossy); normal and data maps: UASTC with RDO
// (higher quality), all with mipmaps, Zstandard-supercompressed.
// Also copies Babylon's KTX2 decoder WebAssembly files next to the game, so
// nothing is fetched from a CDN.

import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CLIENT = join(ROOT, "apps/client-babylon");
const PUBLIC = join(CLIENT, "public");
const SRC = join(PUBLIC, "assets/third-party/polyhaven/textures");
const OUT = join(PUBLIC, "assets/optimized/ktx2/polyhaven/textures");
const MANIFEST = join(CLIENT, "src/assetManifest.ktx2.json");
const SIZE = 1024;

const url = (path) => "/" + relative(PUBLIC, path).split("\\").join("/");
const work = await mkdtemp(join(tmpdir(), "ashen-ktx2-"));
const manifest = {};
let before = 0, after = 0;

for (const set of await readdir(SRC)) {
  for (const file of await readdir(join(SRC, set))) {
    if (!/\.(jpe?g|png)$/i.test(file)) continue;
    const source = join(SRC, set, file);
    const png = join(work, `${set}-${basename(file).replace(/\.\w+$/, "")}.png`);
    await sharp(source).resize({ width: SIZE, height: SIZE, fit: "inside" }).png().toFile(png);
    const target = join(OUT, set, basename(file).replace(/\.\w+$/, ".ktx2"));
    await mkdir(dirname(target), { recursive: true });
    const normal = /normal|nor_gl/i.test(file);
    const data = /arm|rough|ao/i.test(file);
    const args = ["-ktx2", "-mipmap", "-file", png, "-output_file", target];
    if (normal) args.push("-uastc", "-uastc_rdo_l", "1.5", "-normal_map", "-linear");
    else if (data) args.push("-uastc", "-uastc_rdo_l", "2.0", "-linear");
    else args.push("-q", "190");
    execFileSync("basisu", args, { stdio: "ignore" });
    manifest[url(source)] = url(target);
    before += (await stat(join(PUBLIC, "assets/optimized/third-party/polyhaven/textures", set, basename(file).replace(/\.\w+$/, ".webp")))).size;
    after += (await stat(target)).size;
  }
}
await writeFile(MANIFEST, JSON.stringify(Object.fromEntries(Object.entries(manifest).sort()), null, 1) + "\n");
await rm(work, { recursive: true, force: true });

// The decoder's WebAssembly, self-hosted.
const wasm = join(CLIENT, "node_modules/@babylonjs/ktx2decoder/wasm");
const decoders = join(PUBLIC, "assets/optimized/decoders/ktx2");
await mkdir(decoders, { recursive: true });
for (const f of await readdir(wasm)) if (/\.(wasm|js)$/.test(f)) await copyFile(join(wasm, f), join(decoders, f));

const mb = (n) => (n / 1048576).toFixed(1);
console.log(`${Object.keys(manifest).length} textures: WebP ${mb(before)} MB -> KTX2 ${mb(after)} MB`);

