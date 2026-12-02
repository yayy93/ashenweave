import { Color3, Mesh, PBRMaterial, VertexData, type Scene } from "@babylonjs/core";
import { fbm } from "../../../../shared/scenes/noise";
import type { SceneLayout } from "../../../../shared/scenes/sceneMap";
import { upwardNormals } from "./geometry";
import { polyHavenMaterial } from "./materials";

// Metres per texture repeat on the near terrain.
const GROUND_TILE_M = 4.5;

type Grid = { x0: number; y0: number; x1: number; y1: number; step: number };

// A height-mapped grid in world space (x east, y south -> Babylon -Z).
function gridMesh(scene: Scene, name: string, layout: SceneLayout, grid: Grid, colour: (x: number, y: number, h: number, slope: number) => [number, number, number],
  sink?: (x: number, y: number) => number): Mesh {
  const nx = Math.round((grid.x1 - grid.x0) / grid.step) + 1;
  const ny = Math.round((grid.y1 - grid.y0) / grid.step) + 1;
  const positions = new Float32Array(nx * ny * 3);
  const colors = new Float32Array(nx * ny * 4);
  const uvs = new Float32Array(nx * ny * 2);
  const e = 0.5;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x = grid.x0 + i * grid.step;
      const y = grid.y0 + j * grid.step;
      const h = layout.terrainHeight(x, y) - (sink?.(x, y) ?? 0);
      const k = j * nx + i;
      positions.set([x, h, -y], k * 3);
      uvs.set([x / GROUND_TILE_M, y / GROUND_TILE_M], k * 2);
      const slope = Math.hypot(layout.terrainHeight(x + e, y) - layout.terrainHeight(x - e, y), layout.terrainHeight(x, y + e) - layout.terrainHeight(x, y - e)) / (2 * e);
      const [r, g, b] = colour(x, y, h, slope);
      colors.set([r, g, b, 1], k * 4);
    }
  }
  const indices: number[] = [];
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      const b = a + 1;
      const c = a + nx;
      const d = c + 1;
      // Wound so the faces point up (seen from above, not culled).
      indices.push(a, c, b, b, c, d);
    }
  }
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.uvs = uvs;
  data.colors = colors;
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  data.normals = upwardNormals(normals);
  const mesh = new Mesh(name, scene);
  data.applyToMesh(mesh);
  return mesh;
}

export type Terrain = { near: Mesh; far: Mesh };

export function buildTerrain(scene: Scene, layout: SceneLayout): Terrain {
  const cx = layout.width / 2;
  const cy = layout.height / 2;
  const nearGrid: Grid = { x0: cx - 95, y0: cy - 95, x1: cx + 95, y1: cy + 95, step: 0.75 };

  // Near ground: grass texture, tinted between dry gold and fresh green, and
  // toward bare earth and rock on slopes.
  const near = gridMesh(scene, "terrain-near", layout, nearGrid, (x, y, _h, slope) => {
    const n = fbm(x * 0.045 + 3, y * 0.045 + 8);
    const m = fbm(x * 0.18, y * 0.18);
    const dry = Math.min(1, Math.max(0, (n - 0.35) * 2.2));
    let r = 1.0 + dry * 0.32 + (m - 0.5) * 0.14;
    let g = 1.08 + dry * 0.06 + (m - 0.5) * 0.14;
    let b = 0.72 - dry * 0.14;
    const rock = Math.min(1, Math.max(0, (slope - 0.45) * 1.6));
    r = r * (1 - rock) + 0.78 * rock;
    g = g * (1 - rock) + 0.72 * rock;
    b = b * (1 - rock) + 0.66 * rock;
    return [r, g, b];
  });
  const grass = polyHavenMaterial(scene, "leafy_grass");
  near.material = grass;
  near.receiveShadows = true;
  near.isPickable = false;

  // Far land: untextured, coloured by slope and height, fading toward haze.
  // Vertices under the near ground are pushed down out of sight.
  const inset = 12;
  const insideNear = (x: number, y: number) => x > nearGrid.x0 + inset && x < nearGrid.x1 - inset && y > nearGrid.y0 + inset && y < nearGrid.y1 - inset;
  const far = gridMesh(scene, "terrain-far", layout, { x0: cx - 700, y0: cy - 700, x1: cx + 700, y1: cy + 700, step: 10 }, (x, y, h, slope) => {
    const n = fbm(x * 0.01, y * 0.01);
    const rock = Math.min(1, Math.max(0, (slope - 0.55) * 1.4 + (h - 60) / 80));
    const g: [number, number, number] = [0.36 + n * 0.12, 0.42 + n * 0.1, 0.2];
    const s: [number, number, number] = [0.5, 0.47, 0.42];
    return [g[0] * (1 - rock) + s[0] * rock, g[1] * (1 - rock) + s[1] * rock, g[2] * (1 - rock) + s[2] * rock];
  }, (x, y) => (insideNear(x, y) ? 3 : 0));
  const farMaterial = new PBRMaterial("terrain-far", scene);
  farMaterial.albedoColor = Color3.White();
  farMaterial.metallic = 0;
  farMaterial.roughness = 1;
  far.material = farMaterial;
  far.isPickable = false;

  near.useVertexColors = true;
  far.useVertexColors = true;
  return { near, far };
}
