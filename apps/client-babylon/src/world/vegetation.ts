import { Color3, Matrix, Mesh, MeshBuilder, PBRMaterial, Quaternion, Vector3, VertexData, type AbstractMesh, type Scene } from "@babylonjs/core";
import { fbm } from "../../../../shared/scenes/noise";
import type { SceneLayout } from "../../../../shared/scenes/sceneMap";
import type { Coords } from "../coords";
import { daisyTexture, grassBladeTexture, leafClusterTexture, polyHavenMaterial } from "./materials";
import { placeModel, polyHavenModel, type Placement } from "./models";

function seeded(seed: number) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const distToSegment = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};

// Whether open ground at (x, y) is free for scattered plants.
export function makeClearTest(layout: SceneLayout) {
  return (x: number, y: number, margin = 0.4) => {
    for (const plaza of layout.plazas) if (Math.hypot(x - plaza.x, y - plaza.y) < plaza.radius + 0.8 + margin) return false;
    for (const path of layout.paths) {
      for (let i = 0; i < path.points.length - 1; i++) {
        const a = path.points[i], b = path.points[i + 1];
        if (distToSegment(x, y, a.x, a.y, b.x, b.y) < path.width / 2 + 0.3 + margin) return false;
      }
    }
    for (const b of layout.buildings) if (Math.hypot(x - b.x, y - b.y) < b.radius + 1.2 + margin) return false;
    for (const p of layout.props) {
      const r = p.kind === "acacia" ? 0.8 : p.kind === "fence" ? 0 : p.kind === "boulder" ? 2.2 * (p.scale ?? 1) : 1.0;
      if (r && Math.hypot(x - p.x, y - p.y) < r + margin) return false;
    }
    return true;
  };
}

// A horizontal card with upward normals: canopies and drifts light like
// surfaces seen from above, whichever side faces the camera.
function flatCard(scene: Scene, name: string, size: number): Mesh {
  const mesh = new Mesh(name, scene);
  const data = new VertexData();
  const h = size / 2;
  data.positions = [-h, 0, -h, h, 0, -h, h, 0, h, -h, 0, h];
  data.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
  data.uvs = [0, 0, 1, 0, 1, 1, 0, 1];
  data.indices = [0, 2, 1, 0, 3, 2];
  data.applyToMesh(mesh);
  return mesh;
}

function cutoutMaterial(scene: Scene, name: string, texture: PBRMaterial["albedoTexture"], cutoff: number): PBRMaterial {
  const m = new PBRMaterial(name, scene);
  m.albedoTexture = texture;
  m.useAlphaFromAlbedoTexture = true;
  m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
  m.alphaCutOff = cutoff;
  m.backFaceCulling = false;
  m.metallic = 0;
  m.roughness = 0.85;
  return m;
}

// --- Acacias ------------------------------------------------------------------

type Tree = { x: number; y: number; scale: number; seed: number };

export type TreeMeshes = { trunk: Mesh; crown: Mesh; crownLow: Mesh; centre: Vector3; radius: number };

function acacia(scene: Scene, coords: Coords, t: Tree, bark: PBRMaterial, leaves: PBRMaterial): TreeMeshes {
  const rnd = seeded(t.seed);
  const s = t.scale;
  const base = coords.world(t, -0.3);
  const forkH = (2.1 + rnd() * 0.9) * s;
  const lean = new Vector3((rnd() - 0.5) * 1.1, 0, (rnd() - 0.5) * 1.1).scale(s);
  const fork = base.add(new Vector3(0, forkH, 0)).add(lean);
  const parts: Mesh[] = [MeshBuilder.CreateTube("trunk", {
    path: [base, base.add(new Vector3(0, forkH * 0.4, 0)).add(lean.scale(0.25)), base.add(new Vector3(0, forkH * 0.75, 0)).add(lean.scale(0.7)), fork],
    radiusFunction: (i) => (0.3 - i * 0.045) * s, tessellation: 10, cap: Mesh.CAP_START,
  }, scene)];
  // Limbs spread up and out; each forks again into the crown clusters.
  const clusters: { centre: Vector3; radius: number }[] = [];
  const limbs = 3 + Math.floor(rnd() * 3);
  for (let i = 0; i < limbs; i++) {
    const a = (i / limbs) * Math.PI * 2 + rnd() * 0.8;
    const reach = (1.5 + rnd() * 1.5) * s;
    const elbow = fork.add(new Vector3(Math.cos(a) * reach * 0.55, (0.9 + rnd() * 0.5) * s, Math.sin(a) * reach * 0.55));
    parts.push(MeshBuilder.CreateTube("limb", { path: [fork, Vector3.Lerp(fork, elbow, 0.5).add(new Vector3(0, -0.15 * s, 0)), elbow], radiusFunction: (k) => (0.17 - k * 0.04) * s, tessellation: 8 }, scene));
    for (let k = 0; k < 2; k++) {
      const b = a + (k - 0.5) * (0.6 + rnd() * 0.5);
      const tip = elbow.add(new Vector3(Math.cos(b) * reach * 0.6, (0.7 + rnd() * 0.6) * s, Math.sin(b) * reach * 0.6));
      parts.push(MeshBuilder.CreateTube("twig", { path: [elbow, tip], radiusFunction: (q) => (0.09 - q * 0.05) * s, tessellation: 6 }, scene));
      clusters.push({ centre: tip, radius: (1.5 + rnd() * 0.9) * s });
    }
  }
  const trunk = Mesh.MergeMeshes(parts, true, true) ?? parts[0];
  trunk.material = bark;
  trunk.name = `acacia-trunk-${t.seed}`;

  // Leaf cards: flattened, layered clusters at each branch tip, denser and
  // brighter on top, darker underneath.
  const matrices: number[] = [];
  const colors: number[] = [];
  const top = Math.max(...clusters.map((c) => c.centre.y));
  for (const c of clusters) {
    const count = Math.round(70 * (c.radius / s) * s * s);
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * c.radius;
      const edge = r / c.radius;
      const y = c.centre.y + (rnd() - 0.35) * 0.55 * s - edge * edge * 0.35 * s;
      const pos = new Vector3(c.centre.x + Math.cos(a) * r, y, c.centre.z + Math.sin(a) * r * 0.9);
      const q = Quaternion.RotationYawPitchRoll(rnd() * Math.PI * 2, (rnd() - 0.5) * 0.8, (rnd() - 0.5) * 0.8);
      const size = (0.85 + rnd() * 0.65) * s;
      Matrix.Compose(new Vector3(size, size, size), q, pos).copyToArray(matrices, matrices.length);
      const depth = Math.min(1, Math.max(0, (top - y) / (1.4 * s)));
      const shade = (1.0 + rnd() * 0.35 + (1 - edge) * 0.1) * (1 - depth * 0.55);
      colors.push(shade * 0.92, shade, shade * 0.58, 1);
    }
  }
  const makeCrown = (name: string, every: number) => {
    const crown = flatCard(scene, name, 1.6);
    crown.material = leaves;
    const m: number[] = [];
    const col: number[] = [];
    for (let i = 0; i < matrices.length / 16; i += every) {
      // Fewer, larger cards at a distance keep the silhouette.
      const mat = Matrix.FromArray(matrices, i * 16);
      if (every > 1) Matrix.Scaling(1.5, 1.5, 1.5).multiplyToRef(mat, mat);
      mat.copyToArray(m, m.length);
      col.push(...colors.slice(i * 4, i * 4 + 4));
    }
    crown.thinInstanceSetBuffer("matrix", new Float32Array(m), 16, true);
    crown.thinInstanceSetBuffer("color", new Float32Array(col), 4, true);
    crown.isPickable = false;
    return crown;
  };
  const crown = makeCrown(`acacia-crown-${t.seed}`, 1);
  const crownLow = makeCrown(`acacia-crown-low-${t.seed}`, 3);
  crown.addLODLevel(70, crownLow);
  const centre = clusters.reduce((acc, c) => acc.add(c.centre), Vector3.Zero()).scale(1 / clusters.length);
  return { trunk, crown, crownLow, centre, radius: 3.6 * s };
}

// --- Grass and flowers as thin-instance cards ---------------------------------

function crossedClump(scene: Scene, name: string, width: number, height: number): Mesh {
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    const dx = (Math.cos(a) * width) / 2, dz = (Math.sin(a) * width) / 2;
    const b = positions.length / 3;
    positions.push(-dx, 0, -dz, dx, 0, dz, dx, height, dz, -dx, height, -dz);
    for (let k = 0; k < 4; k++) normals.push(0, 1, 0);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const data = new VertexData();
  Object.assign(data, { positions, normals, uvs, indices });
  const mesh = new Mesh(name, scene);
  data.applyToMesh(mesh);
  return mesh;
}

type Clump = { x: number; y: number; size: number; tint: [number, number, number] };

// Instances grouped into square chunks, so off-screen chunks are culled and
// distant ones dropped (LOD).
function chunkedField(scene: Scene, name: string, coords: Coords, template: Mesh, clumps: Clump[], chunk: number, hideBeyond: number): Mesh[] {
  const groups = new Map<string, Clump[]>();
  for (const c of clumps) {
    const key = `${Math.floor(c.x / chunk)},${Math.floor(c.y / chunk)}`;
    const list = groups.get(key) ?? [];
    list.push(c);
    groups.set(key, list);
  }
  const meshes: Mesh[] = [];
  for (const [key, list] of groups) {
    const mesh = template.clone(`${name}-${key}`)!;
    // Thin-instance buffers live on the geometry, which clones share.
    mesh.makeGeometryUnique();
    const matrices = new Float32Array(list.length * 16);
    const colors = new Float32Array(list.length * 4);
    list.forEach((p, i) => {
      const q = Quaternion.RotationYawPitchRoll(fbm(p.x * 3, p.y * 3) * 12, 0, 0);
      Matrix.Compose(new Vector3(p.size, p.size * (0.8 + fbm(p.x, p.y) * 0.5), p.size), q, coords.world(p, -0.03)).copyToArray(matrices, i * 16);
      colors.set([...p.tint, 1], i * 4);
    });
    mesh.thinInstanceSetBuffer("matrix", matrices, 16, true);
    mesh.thinInstanceSetBuffer("color", colors, 4, true);
    mesh.thinInstanceRefreshBoundingInfo(false);
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    mesh.addLODLevel(hideBeyond, null);
    meshes.push(mesh);
  }
  template.setEnabled(false);
  void scene;
  return meshes;
}

// --- Highland plants made here: aloe rosettes and red-hot pokers ---------------

function aloeMesh(scene: Scene): Mesh {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const leafCount = 14;
  for (let i = 0; i < leafCount; i++) {
    const a = (i / leafCount) * Math.PI * 2 + (i % 2) * 0.2;
    const tilt = 0.35 + (i % 3) * 0.22;
    const len = 0.75 + (i % 4) * 0.12;
    const dir = new Vector3(Math.cos(a), 0, Math.sin(a));
    const side = new Vector3(-dir.z, 0, dir.x);
    const segs = 4;
    const base = positions.length / 3;
    for (let k = 0; k <= segs; k++) {
      const t = k / segs;
      const out = dir.scale(len * t * Math.cos(tilt * (1 - t * 0.4)));
      const up = len * t * Math.sin(tilt + t * 0.3) - t * t * 0.18;
      const w = 0.09 * (1 - t);
      for (const s of [-1, 1]) {
        const p = out.add(side.scale(w * s)).add(new Vector3(0, up + 0.02, 0));
        positions.push(p.x, p.y, p.z);
        const g = 0.7 + t * 0.25;
        colors.push(0.26 * g, 0.4 * g, 0.22 * g, 1);
      }
    }
    for (let k = 0; k < segs; k++) {
      const q = base + k * 2;
      indices.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
    }
  }
  const data = new VertexData();
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  Object.assign(data, { positions, colors, indices, normals });
  const mesh = new Mesh("aloe", scene);
  data.applyToMesh(mesh);
  const m = new PBRMaterial("aloe", scene);
  m.albedoColor = Color3.White();
  m.metallic = 0;
  m.roughness = 0.8;
  m.backFaceCulling = false;
  mesh.material = m;
  mesh.useVertexColors = true;
  return mesh;
}

function pokerMesh(scene: Scene): Mesh {
  const stem = MeshBuilder.CreateCylinder("poker-stem", { height: 0.8, diameter: 0.025, tessellation: 5 }, scene);
  stem.position.y = 0.4;
  const spike = MeshBuilder.CreateCylinder("poker-spike", { height: 0.32, diameterTop: 0.03, diameterBottom: 0.1, tessellation: 8 }, scene);
  spike.position.y = 0.92;
  const colorsFor = (mesh: Mesh, f: (y: number) => [number, number, number]) => {
    const p = mesh.getVerticesData("position")!;
    const c: number[] = [];
    for (let i = 0; i < p.length; i += 3) c.push(...f(p[i + 1]), 1);
    mesh.setVerticesData("color", c);
  };
  colorsFor(stem, () => [0.32, 0.45, 0.2]);
  colorsFor(spike, (y) => (y > 0 ? [1.0, 0.28, 0.06] : [1.0, 0.72, 0.15]));
  const merged = Mesh.MergeMeshes([stem, spike], true)!;
  merged.name = "red-hot-poker";
  const m = new PBRMaterial("poker", scene);
  m.albedoColor = Color3.White();
  m.metallic = 0;
  m.roughness = 0.6;
  merged.material = m;
  merged.useVertexColors = true;
  return merged;
}

// --- Everything ---------------------------------------------------------------

export type Vegetation = { casters: AbstractMesh[]; receivers: AbstractMesh[]; trees: TreeMeshes[] };

export async function buildVegetation(scene: Scene, layout: SceneLayout, coords: Coords): Promise<Vegetation> {
  const rnd = seeded(2026);
  const clear = makeClearTest(layout);
  const cx = layout.width / 2, cy = layout.height / 2 + 2;
  const bark = polyHavenMaterial(scene, "bark_brown_02", { tint: new Color3(0.68, 0.6, 0.52) });
  const leaves = cutoutMaterial(scene, "acacia-leaves", leafClusterTexture(scene), 0.42);

  // Village acacias from the layout, plus more on the hills around.
  const treeSpots: Tree[] = layout.props.filter((p) => p.kind === "acacia").map((p, i) => ({ x: p.x, y: p.y, scale: p.scale ?? 1, seed: i + 1 }));
  for (let i = 0; treeSpots.length < 70 && i < 5000; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 37 + rnd() * 52;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (y > cy + 48 && Math.abs(x - cx) < 22) continue; // keep the southern view open
    if (treeSpots.every((t) => Math.hypot(t.x - x, t.y - y) > 5.5)) treeSpots.push({ x, y, scale: 0.85 + rnd() * 0.55, seed: 100 + i });
  }
  const trees = treeSpots.map((t) => acacia(scene, coords, t, bark, leaves));

  // Grass: dense in the open, in drifts rather than an even carpet, thinning
  // on the hills; the terrain's own colour shows between clumps.
  const grassTemplate = crossedClump(scene, "grass", 0.8, 0.5);
  grassTemplate.material = cutoutMaterial(scene, "grass", grassBladeTexture(scene), 0.4);
  const grass: Clump[] = [];
  for (let i = 0; i < 200000 && grass.length < 70000; i++) {
    const x = cx - 62 + rnd() * 124, y = cy - 62 + rnd() * 124;
    const d = Math.hypot(x - cx, y - cy);
    const meadow = fbm(x * 0.07 + 9, y * 0.07 + 2);
    if (d > 64 || rnd() > (d < 34 ? 0.35 + meadow * 0.9 : 0.4) || !clear(x, y, 0.05)) continue;
    const dry = fbm(x * 0.05 + 4, y * 0.05 + 1);
    grass.push({ x, y, size: 0.35 + rnd() * 0.45, tint: [0.95 + dry * 0.45, 1.0 + dry * 0.15, 0.6 + dry * 0.08] });
  }
  const grassChunks = chunkedField(scene, "grass", coords, grassTemplate, grass, 12, 55);

  // Teff in the layout's fenced plots.
  const teffTemplate = crossedClump(scene, "teff", 0.8, 0.95);
  teffTemplate.material = cutoutMaterial(scene, "teff", grassBladeTexture(scene), 0.4);
  const teff: Clump[] = [];
  for (const field of layout.fields ?? []) {
    for (let x = field.x; x < field.x + field.width; x += 0.38) {
      for (let y = field.y; y < field.y + field.height; y += 0.38) {
        teff.push({ x: x + (rnd() - 0.5) * 0.3, y: y + (rnd() - 0.5) * 0.3, size: 0.85 + rnd() * 0.4, tint: [1.45, 1.12, 0.55] });
      }
    }
  }
  const teffChunks = chunkedField(scene, "teff", coords, teffTemplate, teff, 8, 80);

  // Daisy drifts: the small yellow highland flowers of the reference.
  const daisyTemplate = flatCard(scene, "daisies", 1.0);
  daisyTemplate.material = cutoutMaterial(scene, "daisies", daisyTexture(scene), 0.45);
  const daisies: Clump[] = [];
  for (let i = 0; i < 9000 && daisies.length < 1600; i++) {
    const x = cx - 40 + rnd() * 80, y = cy - 40 + rnd() * 80;
    if (fbm(x * 0.12 + 20, y * 0.12) < 0.58 || !clear(x, y, 0.1)) continue;
    daisies.push({ x, y, size: 0.6 + rnd() * 0.7, tint: [1, 1, 1] });
  }
  const daisyChunks = chunkedField(scene, "daisies", coords, daisyTemplate, daisies, 12, 45);

  // Aloes and red-hot pokers around houses, fences and the plaza edge.
  const aloe = aloeMesh(scene);
  const poker = pokerMesh(scene);
  const decor: AbstractMesh[] = [];
  const nearFeature = (x: number, y: number) =>
    layout.buildings.some((b) => Math.abs(Math.hypot(x - b.x, y - b.y) - b.radius - 1.8) < 1.3) ||
    layout.props.some((p) => p.kind === "fence" && Math.hypot(x - p.x, y - p.y) < 2.2) ||
    layout.plazas.some((p) => Math.abs(Math.hypot(x - p.x, y - p.y) - p.radius - 1.8) < 1.0);
  let aloes = 0, pokers = 0;
  for (let i = 0; i < 20000 && (aloes < 46 || pokers < 70); i++) {
    const x = cx - 30 + rnd() * 60, y = cy - 30 + rnd() * 60;
    if (!nearFeature(x, y) || !clear(x, y, 0.25)) continue;
    if (aloes < 46 && rnd() < 0.45) {
      const inst = aloe.createInstance(`aloe-${aloes++}`);
      inst.position = coords.world({ x, y });
      inst.rotation.y = rnd() * 6.28;
      inst.scaling.setAll(0.8 + rnd() * 0.7);
      decor.push(inst);
    } else if (pokers < 70) {
      const clump = 3 + Math.floor(rnd() * 4);
      for (let k = 0; k < clump && pokers < 70; k++) {
        const inst = poker.createInstance(`poker-${pokers++}`);
        inst.position = coords.world({ x: x + (rnd() - 0.5) * 0.7, y: y + (rnd() - 0.5) * 0.7 });
        inst.rotation.set((rnd() - 0.5) * 0.25, rnd() * 6.28, (rnd() - 0.5) * 0.25);
        inst.scaling.setAll(0.8 + rnd() * 0.5);
        decor.push(inst);
      }
    }
  }

  // CC0 shrubs and flowers (dense meshes: modest counts, no shadows).
  // Keep fighting ground open: no bushes where enemies roam.
  const roams = layout.markers.filter((m) => m.type === "enemy-spawn");
  const nearEnemies = (x: number, y: number) => roams.some((m) => Math.hypot(x - m.x, y - m.y) < 9);
  const scatter = (count: number, minR: number, maxR: number, margin: number, size = 1) => {
    const out: Placement[] = [];
    for (let i = 0; i < count * 40 && out.length < count; i++) {
      const a = rnd() * Math.PI * 2;
      const r = minR + rnd() * (maxR - minR);
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (clear(x, y, margin) && !nearEnemies(x, y)) out.push({ position: coords.world({ x, y }, -0.05), yaw: rnd() * Math.PI * 2, scale: (0.8 + rnd() * 0.5) * size });
    }
    return out;
  };
  const models: [string, Placement[]][] = [
    // (The shrub models are large: halved to read as highland scrub.)
    ["shrub_02", scatter(16, 9, 40, 0.8, 0.5)],
    ["shrub_04", scatter(14, 12, 45, 0.8, 0.5)],
    ["wild_rooibos_bush", scatter(14, 8, 38, 0.6, 0.8)],
    ["flower_gazania", scatter(34, 8, 28, 0.3)],
    ["flower_ursinia", scatter(28, 8, 28, 0.3)],
  ];
  const placed: AbstractMesh[] = [];
  for (const [id, placements] of models) {
    const meshes = await placeModel(scene, polyHavenModel(id), placements);
    // Dry the lush green shrubs toward the highland's olive and straw.
    if (id.startsWith("shrub")) {
      for (const material of new Set(meshes.map((m) => m.material))) {
        if (material instanceof PBRMaterial) material.albedoColor = new Color3(0.82, 0.78, 0.52);
      }
    }
    placed.push(...meshes);
  }

  const crowns = trees.flatMap((t) => [t.crown, t.crownLow]);
  // Trees cast shadows (leaf shadows are the canopy's character); small
  // plants and grass don't: too many triangles for three shadow cascades.
  return {
    casters: [...trees.map((t) => t.trunk), ...crowns],
    receivers: [...grassChunks, ...teffChunks, ...daisyChunks, ...decor, ...placed, ...trees.map((t) => t.trunk)],
    trees,
  };
}
