import { Color3, Mesh, MeshBuilder, VertexData, type AbstractMesh, type PBRMaterial, type Scene } from "@babylonjs/core";
import { fbm } from "../../../../shared/scenes/noise";
import type { SceneLayout, ScenePath, ScenePlaza } from "../../../../shared/scenes/sceneMap";
import { upwardNormals } from "./geometry";
import { polyHavenMaterial } from "./materials";

// Paths and plazas are thin meshes draped on the terrain, a few centimetres
// above it, with vertex alpha fading their edges into the grass.
const LIFT = 0.035;

function finish(scene: Scene, name: string, positions: number[], colors: number[], uvs: number[], indices: number[], material: PBRMaterial): Mesh {
  const data = new VertexData();
  data.positions = positions;
  data.colors = colors;
  data.uvs = uvs;
  data.indices = indices;
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  data.normals = upwardNormals(normals);
  const mesh = new Mesh(name, scene);
  data.applyToMesh(mesh);
  mesh.material = material;
  mesh.useVertexColors = true;
  mesh.hasVertexAlpha = true;
  mesh.receiveShadows = true;
  mesh.isPickable = false;
  return mesh;
}

function plazaMesh(scene: Scene, layout: SceneLayout, plaza: ScenePlaza, material: PBRMaterial, tile: number): Mesh {
  const rings = 26;
  const segments = 120;
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const outer = plaza.radius + 1.6;
  for (let r = 0; r <= rings; r++) {
    for (let s = 0; s <= segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const edgeNoise = (fbm(Math.cos(a) * 3 + 10, Math.sin(a) * 3 + 10) - 0.5) * 2.4;
      const rad = (r / rings) * outer;
      const x = plaza.x + Math.cos(a) * rad;
      const y = plaza.y + Math.sin(a) * rad;
      const edge = plaza.radius + edgeNoise;
      const alpha = Math.min(1, Math.max(0, (edge + 0.6 - rad) / 1.4)) * (0.85 + 0.15 * fbm(x * 0.7, y * 0.7));
      positions.push(x, layout.terrainHeight(x, y) + LIFT, -y);
      colors.push(1, 1, 1, alpha);
      uvs.push(x / tile, y / tile);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segments; s++) {
      const a = r * (segments + 1) + s;
      const c = a + segments + 1;
      indices.push(a, a + 1, c, a + 1, c + 1, c);
    }
  }
  return finish(scene, "plaza", positions, colors, uvs, indices, material);
}

function pathMesh(scene: Scene, layout: SceneLayout, path: ScenePath, index: number, material: PBRMaterial, tile: number): Mesh {
  // Sample the polyline every half metre.
  const samples: { x: number; y: number; nx: number; ny: number; d: number }[] = [];
  let travelled = 0;
  for (let i = 0; i < path.points.length - 1; i++) {
    const p = path.points[i];
    const q = path.points[i + 1];
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    const steps = Math.max(1, Math.ceil(len / 0.5));
    for (let s = 0; s < steps + (i === path.points.length - 2 ? 1 : 0); s++) {
      const t = s / steps;
      samples.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, nx: -(q.y - p.y) / len, ny: (q.x - p.x) / len, d: travelled + len * t });
    }
    travelled += len;
  }
  const across = 7;
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (const sample of samples) {
    const wobble = (fbm(sample.d * 0.15 + index * 9, 3) - 0.5) * 0.9;
    const half = path.width / 2 + 0.5 + (fbm(sample.d * 0.4 + index * 5, 7) - 0.5) * 0.6;
    for (let k = 0; k < across; k++) {
      const u = k / (across - 1) * 2 - 1;
      const x = sample.x + sample.nx * (u * half + wobble);
      const y = sample.y + sample.ny * (u * half + wobble);
      const edge = 1 - Math.abs(u);
      const alpha = Math.min(1, edge * 2.6) * (0.75 + 0.25 * fbm(x * 0.8, y * 0.8));
      positions.push(x, layout.terrainHeight(x, y) + LIFT + 0.004 * index, -y);
      colors.push(1, 1, 1, alpha);
      uvs.push(x / tile, y / tile);
    }
  }
  for (let i = 0; i < samples.length - 1; i++) {
    for (let k = 0; k < across - 1; k++) {
      const a = i * across + k;
      const c = a + across;
      indices.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }
  return finish(scene, `path-${index}`, positions, colors, uvs, indices, material);
}

// Soft-edged patches of another ground (dry grass, bare earth, rocky soil)
// draped over the terrain, merged per material: they break up the grass
// texture's repeat and give the ground natural variation.
function patchMeshes(scene: Scene, layout: SceneLayout, patches: { x: number; y: number; r: number }[], material: PBRMaterial, tile: number, name: string, seed: number): Mesh {
  const positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = [];
  const rings = 8, segments = 36;
  patches.forEach((p, n) => {
    const base = positions.length / 3;
    for (let r = 0; r <= rings; r++) {
      for (let s = 0; s <= segments; s++) {
        const a = (s / segments) * Math.PI * 2;
        const wobble = 0.65 + fbm(Math.cos(a) * 2 + n * 3.1 + seed, Math.sin(a) * 2 + n) * 0.7;
        const rad = (r / rings) * p.r * wobble;
        const x = p.x + Math.cos(a) * rad, y = p.y + Math.sin(a) * rad;
        const t = r / rings;
        const alpha = Math.min(1, (1 - t) * 2.2) * (0.7 + 0.3 * fbm(x * 0.6, y * 0.6));
        positions.push(x, layout.terrainHeight(x, y) + LIFT * 0.6, -y);
        colors.push(1, 1, 1, alpha);
        uvs.push(x / tile, y / tile);
      }
    }
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < segments; s++) {
        const a = base + r * (segments + 1) + s;
        const c = a + segments + 1;
        indices.push(a, a + 1, c, a + 1, c + 1, c);
      }
    }
  });
  return finish(scene, name, positions, colors, uvs, indices, material);
}

// Low-poly fieldstones, one shared mesh drawn as instances.
function stoneMesh(scene: Scene, material: PBRMaterial): Mesh {
  const stone = MeshBuilder.CreateIcoSphere("fieldstone", { radius: 0.5, subdivisions: 1, flat: false }, scene);
  const p = stone.getVerticesData("position")!;
  for (let i = 0; i < p.length; i += 3) {
    const n = 0.75 + fbm(p[i] * 3 + 7, p[i + 2] * 3 + p[i + 1] * 2) * 0.5;
    p[i] *= n; p[i + 1] *= n * 0.55; p[i + 2] *= n;
  }
  stone.setVerticesData("position", p);
  const normals: number[] = [];
  VertexData.ComputeNormals(p, stone.getIndices()!, normals);
  stone.setVerticesData("normal", normals);
  stone.material = material;
  stone.isVisible = false;
  return stone;
}

export function buildSurfaces(scene: Scene, layout: SceneLayout): Mesh[] {
  const cobble = polyHavenMaterial(scene, "cobblestone_floor_04");
  const earth = polyHavenMaterial(scene, "dirt_floor");
  for (const m of [cobble, earth]) {
    m.zOffset = -2;
    m.transparencyMode = 2; // alpha blend
    m.useAlphaFromAlbedoTexture = false;
  }
  const meshes = layout.plazas.map((p) => plazaMesh(scene, layout, p, p.surface === "cobble" ? cobble : earth, 2.6));
  layout.paths.forEach((p, i) => meshes.push(pathMesh(scene, layout, p, i, p.surface === "cobble" ? cobble : earth, 2.4)));

  // Natural variation: patches placed by noise, denser near paths and doors.
  const dry = polyHavenMaterial(scene, "withered_grass");
  const rocky = polyHavenMaterial(scene, "rocky_trail");
  const trodden = polyHavenMaterial(scene, "grass_path_2");
  for (const m of [dry, rocky, trodden]) {
    m.zOffset = -1;
    m.transparencyMode = 2;
  }
  const cx = layout.width / 2, cy = layout.height / 2 + 2;
  const spots = (seed: number, count: number, minR: number, maxR: number, size: [number, number], accept: (x: number, y: number) => boolean) => {
    const out: { x: number; y: number; r: number }[] = [];
    for (let i = 0; i < count * 30 && out.length < count; i++) {
      const a = fbm(i * 1.7 + seed, seed) * Math.PI * 8;
      const r = minR + fbm(seed, i * 2.3 + seed) * (maxR - minR) * 1.6;
      const x = cx + Math.cos(a + i) * r, y = cy + Math.sin(a + i) * r;
      if (accept(x, y)) out.push({ x, y, r: size[0] + fbm(x, y) * (size[1] - size[0]) });
    }
    return out;
  };
  const away = (x: number, y: number) => layout.plazas.every((p) => Math.hypot(x - p.x, y - p.y) > p.radius + 2);
  meshes.push(patchMeshes(scene, layout, spots(3, 34, 6, 46, [3, 7], away), dry, 3, "ground-dry", 1));
  meshes.push(patchMeshes(scene, layout, spots(11, 22, 28, 60, [3, 6], away), rocky, 2.5, "ground-rocky", 2));
  // Trodden ground at house doors and along path edges.
  const doors = layout.buildings.map((b) => ({ x: b.x + Math.cos(b.doorAngle) * (b.radius + 1.6), y: b.y + Math.sin(b.doorAngle) * (b.radius + 1.6), r: 2.4 }));
  meshes.push(patchMeshes(scene, layout, doors, trodden, 2.5, "ground-trodden", 3));
  return meshes;
}

// Fieldstones edging the plaza and the main paths (decoration).
export function buildStones(scene: Scene, layout: SceneLayout): AbstractMesh[] {
  const stoneMat = polyHavenMaterial(scene, "rocky_trail", { tint: new Color3(1.2, 1.15, 1.08) });
  const stone = stoneMesh(scene, stoneMat);
  const out: AbstractMesh[] = [];
  let n = 0;
  const place = (x: number, y: number, s: number) => {
    const inst = stone.createInstance(`fieldstone-${n++}`);
    inst.position.set(x, layout.terrainHeight(x, y) + 0.02, -y);
    inst.rotation.y = fbm(x * 9, y * 9) * 12;
    inst.scaling.setAll(s);
    out.push(inst);
  };
  for (const plaza of layout.plazas) {
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * Math.PI * 2 + fbm(i, 2) * 0.1;
      const r = plaza.radius + 0.7 + (fbm(i * 3, 5) - 0.5) * 1.6;
      if (fbm(i * 1.3, 9) < 0.35) continue;
      place(plaza.x + Math.cos(a) * r, plaza.y + Math.sin(a) * r, 0.25 + fbm(i, 7) * 0.35);
    }
  }
  for (const path of layout.paths.filter((p) => p.width >= 3)) {
    for (let i = 0; i < path.points.length - 1; i++) {
      const a = path.points[i], b = path.points[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
      for (let d = 0; d < len; d += 1.6) {
        if (fbm(d * 0.7 + i * 10, 3) < 0.45) continue;
        const side = fbm(d, i * 7) > 0.5 ? 1 : -1;
        const off = path.width / 2 + 0.5 + fbm(d * 2, i) * 0.6;
        place(a.x + (b.x - a.x) * (d / len) + nx * off * side, a.y + (b.y - a.y) * (d / len) + ny * off * side, 0.2 + fbm(d * 3, i) * 0.3);
      }
    }
  }
  return out;
}
