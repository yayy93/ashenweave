// Builds browser-optimised copies of the 3D client's assets, leaving the
// originals untouched:
//   apps/client-babylon/public/assets/<path>  ->  public/assets/optimized/<path>
// and writes apps/client-babylon/src/assetManifest.json (original URL ->
// optimised URL), which the client uses to pick the optimised file.
//
//   node tools/assets/optimize_assets.mjs            (everything)
//   node tools/assets/optimize_assets.mjs textures   (one group: textures, models, characters, hall)
//
// What it does (docs/ASSET_OPTIMIZATION.md has the measurements):
// - Loose Poly Haven texture sets: 2048 JPEG -> 1024 WebP.
// - Poly Haven models: deduplicated, pruned, meshopt-compressed .glb with
//   WebP textures (512 px for small props, 1024 otherwise).
// - Characters: WebP textures at 1024, kept as separate files shared by
//   every outfit part (each downloads once); parts not mesh-compressed (see
//   characters()); the animation library resampled and meshopt-compressed.
// - The Elder's Hall: meshopt-compressed, keeping its named materials and
//   texture coordinates (the game textures it).
// The meshopt decoder is copied in so nothing is fetched from a CDN.

import { NodeIO, PropertyType } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, resample, textureCompress } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";
import { copyFile, mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CLIENT = join(ROOT, "apps/client-babylon");
const PUBLIC = join(CLIENT, "public");
const SRC = join(PUBLIC, "assets");
const OUT = join(PUBLIC, "assets/optimized");
const MANIFEST = join(CLIENT, "src/assetManifest.json");

// Small props are seen at a few metres at most: half-size textures.
const SMALL_PROPS = /wooden_bowl|wooden_bucket|wooden_stool|planter_pot|wicker_basket|wooden_crate|wooden_lantern|tree_stump|dry_branches|flower_/;
const TEXTURE_SIZE = 1024;
const WEBP = { colour: 82, normal: 90, data: 86 };

const url = (path) => "/" + relative(PUBLIC, path).split("\\").join("/");
const manifest = existsSync(MANIFEST) ? JSON.parse(await readFile(MANIFEST, "utf8")) : {};
const report = [];

async function size(path) {
  return (await stat(path)).size;
}

async function filesUnder(dir, test) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await filesUnder(p, test)));
    else if (test(p)) out.push(p);
  }
  return out;
}

const quality = (name) => (/normal|nor_gl|_Normal/i.test(name) ? WEBP.normal : /arm|ORM|Roughness|rough/i.test(name) ? WEBP.data : WEBP.colour);

async function image(source, target, maxSize) {
  await mkdir(dirname(target), { recursive: true });
  await sharp(source).resize({ width: maxSize, height: maxSize, fit: "inside", withoutEnlargement: true }).webp({ quality: quality(basename(source)), effort: 5 }).toFile(target);
  return size(target);
}

function io() {
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
}

async function optimiseGltf(source, target, { textureSize, compressMesh = true, animations = false, keepMaterials = false }) {
  const doc = await io().read(source);
  // keepMaterials: for models textured by the game, by material name (the
  // Elder's Hall): don't merge materials that differ only by name, and keep
  // texture coordinates that no texture in the file uses yet.
  const steps = keepMaterials
    ? [dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH, PropertyType.TEXTURE] }), prune({ keepAttributes: true })]
    : [dedup(), prune()];
  if (animations) steps.push(resample());
  steps.push(textureCompress({ encoder: sharp, targetFormat: "webp", resize: [textureSize, textureSize], quality: WEBP.colour }));
  if (compressMesh) steps.push(meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  await doc.transform(...steps);
  await mkdir(dirname(target), { recursive: true });
  await io().write(target, doc);
}

async function sizeOfGltf(path) {
  // A .gltf and the files it references.
  if (extname(path) === ".glb") return size(path);
  const json = JSON.parse(await readFile(path, "utf8"));
  let total = await size(path);
  for (const b of json.buffers ?? []) if (b.uri && !b.uri.startsWith("data:")) total += await size(join(dirname(path), b.uri));
  for (const i of json.images ?? []) if (i.uri && !i.uri.startsWith("data:")) total += await size(join(dirname(path), decodeURIComponent(i.uri)));
  return total;
}

async function textures() {
  const files = await filesUnder(join(SRC, "third-party/polyhaven/textures"), (p) => /\.(jpe?g|png)$/i.test(p));
  for (const file of files) {
    const target = join(OUT, relative(SRC, file)).replace(/\.(jpe?g|png)$/i, ".webp");
    const after = await image(file, target, TEXTURE_SIZE);
    manifest[url(file)] = url(target);
    report.push({ group: "textures", file: relative(SRC, file), before: await size(file), after });
  }
}

async function models() {
  const files = await filesUnder(join(SRC, "third-party/polyhaven/models"), (p) => p.endsWith(".gltf"));
  for (const file of files) {
    const target = join(OUT, relative(SRC, file)).replace(/\.gltf$/, ".glb");
    await optimiseGltf(file, target, { textureSize: SMALL_PROPS.test(file) ? 512 : TEXTURE_SIZE });
    manifest[url(file)] = url(target);
    report.push({ group: "models", file: relative(SRC, file), before: await sizeOfGltf(file), after: await size(target) });
  }
}

async function characters() {
  const dir = join(SRC, "third-party/quaternius/characters");
  const outDir = join(OUT, "third-party/quaternius/characters");
  // Parts stay separate .gltf files whose textures are shared files, so a
  // texture used by many parts is downloaded once.
  for (const file of await filesUnder(dir, (p) => p.endsWith(".gltf"))) {
    const target = join(outDir, basename(file));
    // No mesh compression: quantisation puts a dequantising transform on each
    // part's node, which the game drops when it binds the part to the base
    // body's skeleton (the parts then explode). Textures were the bulk anyway.
    await optimiseGltf(file, target, { textureSize: TEXTURE_SIZE, compressMesh: false });
    manifest[url(file)] = url(target);
  }
  // Textures loaded directly by the game (the Highland palette variants).
  for (const file of await filesUnder(dir, (p) => /_Highland_BaseColor\.(jpe?g|png)$/.test(p))) {
    const target = join(outDir, basename(file).replace(/\.(jpe?g|png)$/, ".webp"));
    await image(file, target, TEXTURE_SIZE);
    manifest[url(file)] = url(target);
  }
  const before = (await Promise.all((await filesUnder(dir, () => true)).map(size))).reduce((a, b) => a + b, 0);
  const after = (await Promise.all((await filesUnder(outDir, () => true)).map(size))).reduce((a, b) => a + b, 0);
  report.push({ group: "characters", file: "characters/ (all parts and textures)", before, after });

  const library = join(SRC, "third-party/quaternius/mannequin.glb");
  const libraryOut = join(OUT, "third-party/quaternius/mannequin.glb");
  await optimiseGltf(library, libraryOut, { textureSize: 512, animations: true });
  manifest[url(library)] = url(libraryOut);
  report.push({ group: "characters", file: "mannequin.glb (animation library)", before: await size(library), after: await size(libraryOut) });
}

async function hall() {
  const file = join(SRC, "ashenweave/buildings/elders_hall.glb");
  const target = join(OUT, "ashenweave/buildings/elders_hall.glb");
  await optimiseGltf(file, target, { textureSize: TEXTURE_SIZE, keepMaterials: true });
  manifest[url(file)] = url(target);
  report.push({ group: "hall", file: relative(SRC, file), before: await size(file), after: await size(target) });
}

const groups = { textures, models, characters, hall };
const wanted = process.argv.slice(2);
for (const [name, run] of Object.entries(groups)) {
  if (wanted.length && !wanted.includes(name)) continue;
  const started = Date.now();
  await run();
  console.log(`${name}: done in ${((Date.now() - started) / 1000).toFixed(0)} s`);
}

await mkdir(join(OUT, "decoders"), { recursive: true });
await copyFile(join(ROOT, "node_modules/meshoptimizer/meshopt_decoder.cjs"), join(OUT, "decoders/meshopt_decoder.js"));
await writeFile(MANIFEST, JSON.stringify(Object.fromEntries(Object.entries(manifest).sort()), null, 1) + "\n");

const mb = (n) => (n / 1048576).toFixed(1);
const totals = {};
for (const r of report) {
  totals[r.group] ??= { before: 0, after: 0 };
  totals[r.group].before += r.before;
  totals[r.group].after += r.after;
}
for (const [group, t] of Object.entries(totals)) console.log(`${group.padEnd(11)} ${mb(t.before).padStart(7)} MB -> ${mb(t.after).padStart(6)} MB`);
await writeFile(join(OUT, "report.json"), JSON.stringify(report, null, 1));
