import { Color3, InstancedMesh, Mesh, MeshBuilder, PBRMaterial, Vector3, type AbstractMesh, type Scene } from "@babylonjs/core";
import { fbm } from "../../../../shared/scenes/noise";
import type { PropKind, PropPlacement, RoundBuilding, SceneLayout } from "../../../../shared/scenes/sceneMap";
import { Coords } from "../coords";
import { ringWall, timber } from "./buildings";
import { GeometryBuilder } from "./geometry";
import { awningTexture, bannerTexture, polyHavenMaterial } from "./materials";
import { placeModel, polyHavenModel, type Placement } from "./models";

type Materials = { stone: PBRMaterial; wood: PBRMaterial; banner: PBRMaterial; awning: PBRMaterial; water: PBRMaterial; produce: PBRMaterial[]; bone?: PBRMaterial };

// Props drawn from CC0 models, and the footprint (metres) each is fitted to.
const MODEL_PROPS: Partial<Record<PropKind, { ids: string[]; fit?: number }>> = {
  pot: { ids: ["planter_pot_clay"] },
  basket: { ids: ["wicker_basket_01", "wicker_basket_02"] },
  crate: { ids: ["wooden_crate_01"] },
  bucket: { ids: ["wooden_bucket_01"] },
  stool: { ids: ["wooden_stool_01"] },
  stump: { ids: ["tree_stump_01"], fit: 1.0 },
  rock: { ids: ["rock_07", "rock_09"], fit: 1.25 },
  boulder: { ids: ["namaqualand_boulder_03"], fit: 3.4 },
  firepit: { ids: ["stone_fire_pit"], fit: 2.0 },
  barrel: { ids: ["wooden_barrels_01"], fit: 1.3 },
  firewood: { ids: ["dry_branches_medium_01"], fit: 1.6 },
  bowl: { ids: ["wooden_bowl_02"] },
  lantern: { ids: ["wooden_lantern_01"] },
};

function well(scene: Scene, coords: Coords, p: PropPlacement, m: Materials): Mesh[] {
  const ground = coords.height(p.x, p.y);
  const ring: RoundBuilding = { id: "well", style: "house", x: p.x, y: p.y, radius: 1.35, wall: 0.42, doorAngle: 0, doorWidth: 0, wallHeight: 0, roofHeight: 0, floor: ground };
  const g = new GeometryBuilder();
  ringWall(g, ring, 0, Math.PI * 2, ground - 0.4, ground + 0.75, false);
  const meshes = [g.build(scene, "well-ring", m.stone)];
  const water = MeshBuilder.CreateDisc("well-water", { radius: 0.95, tessellation: 32 }, scene);
  water.rotation.x = Math.PI / 2;
  water.position = new Vector3(p.x, ground + 0.15, -p.y);
  water.material = m.water;
  meshes.push(water);
  for (const s of [-1, 1]) meshes.push(timber(scene, `well-post-${s}`, new Vector3(p.x + s * 1.15, ground + 0.5, -p.y), new Vector3(p.x + s * 1.15, ground + 2.4, -p.y), 0.09, m.wood));
  meshes.push(timber(scene, "well-beam", new Vector3(p.x - 1.35, ground + 2.3, -p.y), new Vector3(p.x + 1.35, ground + 2.3, -p.y), 0.08, m.wood));
  meshes.push(timber(scene, "well-rope", new Vector3(p.x, ground + 2.3, -p.y), new Vector3(p.x, ground + 1.2, -p.y), 0.015, m.wood));
  return meshes;
}

function stall(scene: Scene, coords: Coords, p: PropPlacement, m: Materials, index: number): Mesh[] {
  const ground = coords.height(p.x, p.y);
  const root = new Mesh(`stall-${index}`, scene);
  const parts: Mesh[] = [];
  const w = 3.0, d = 2.0;
  for (const [sx, sz, h] of [[-1, -1, 2.5], [1, -1, 2.5], [-1, 1, 2.0], [1, 1, 2.0]]) {
    parts.push(timber(scene, `stall-${index}-post`, new Vector3(sx * w / 2, -0.2, sz * d / 2), new Vector3(sx * w / 2, h, sz * d / 2), 0.07, m.wood));
  }
  const counter = MeshBuilder.CreateBox(`stall-${index}-counter`, { width: w - 0.2, depth: 0.8, height: 0.9 }, scene);
  counter.position.set(0, 0.45, 0.55);
  counter.material = m.wood;
  parts.push(counter);
  const canopy = new GeometryBuilder();
  const c = [new Vector3(-w / 2 - 0.3, 2.6, -d / 2 - 0.3), new Vector3(w / 2 + 0.3, 2.6, -d / 2 - 0.3), new Vector3(w / 2 + 0.3, 2.05, d / 2 + 0.4), new Vector3(-w / 2 - 0.3, 2.05, d / 2 + 0.4)];
  canopy.quad(c, new Vector3(0, 0.97, 0.22).normalize(), [[0, 0], [1, 0], [1, 1], [0, 1]]);
  parts.push(canopy.build(scene, `stall-${index}-canopy`, m.awning));
  // Produce heaped in bowls along the counter.
  for (let i = 0; i < 5; i++) {
    const heap = MeshBuilder.CreateSphere(`stall-${index}-produce-${i}`, { diameter: 0.42, segments: 8, slice: 0.5 }, scene);
    heap.position.set(-1.1 + i * 0.55, 0.9, 0.55);
    heap.scaling.y = 0.55;
    heap.material = m.produce[(i + index) % m.produce.length];
    parts.push(heap);
  }
  for (const part of parts) part.parent = root;
  root.position = new Vector3(p.x, ground, -p.y);
  root.rotation.y = p.rotation ?? 0;
  return [root, ...parts];
}

function bench(scene: Scene, coords: Coords, p: PropPlacement, m: Materials, index: number): Mesh[] {
  const root = new Mesh(`bench-${index}`, scene);
  const seat = MeshBuilder.CreateBox(`bench-${index}-seat`, { width: 2.0, depth: 0.42, height: 0.12 }, scene);
  seat.position.y = 0.45;
  const legs = [-0.8, 0.8].map((x) => {
    const leg = MeshBuilder.CreateBox(`bench-${index}-leg`, { width: 0.14, depth: 0.36, height: 0.5 }, scene);
    leg.position.set(x, 0.2, 0);
    return leg;
  });
  const parts = [seat, ...legs];
  for (const part of parts) { part.material = m.wood; part.parent = root; }
  root.position = coords.world(p);
  root.rotation.y = p.rotation ?? 0;
  return [root, ...parts];
}

function stele(scene: Scene, coords: Coords, p: PropPlacement, m: Materials): Mesh[] {
  const slab = MeshBuilder.CreateBox("stele", { width: 0.85, depth: 0.38, height: 2.7 }, scene);
  const cap = MeshBuilder.CreateCylinder("stele-cap", { diameter: 0.85, height: 0.38, tessellation: 24, arc: 0.5 }, scene);
  cap.rotation.x = Math.PI / 2;
  cap.rotation.z = Math.PI / 2;
  cap.position.y = 1.35;
  const merged = Mesh.MergeMeshes([slab, cap], true) ?? slab;
  merged.material = m.stone;
  merged.position = coords.world(p, 1.2);
  merged.rotation.y = p.rotation ?? 0;
  merged.rotation.z = 0.04;
  return [merged];
}

function fence(scene: Scene, coords: Coords, p: PropPlacement, m: Materials, index: number): Mesh[] {
  const length = p.scale ?? 2.5;
  const a = p.rotation ?? 0;
  const dx = (Math.cos(a) * length) / 2;
  const dy = (Math.sin(a) * length) / 2;
  const ends = [{ x: p.x - dx, y: p.y - dy }, { x: p.x + dx, y: p.y + dy }];
  const meshes = ends.map((e, i) => timber(scene, `fence-${index}-post-${i}`, coords.world(e, -0.2), coords.world(e, 1.15), 0.07, m.wood));
  for (const h of [0.45, 0.95]) meshes.push(timber(scene, `fence-${index}-rail`, coords.world(ends[0], h), coords.world(ends[1], h), 0.045, m.wood));
  return meshes;
}

function banner(scene: Scene, coords: Coords, p: PropPlacement, m: Materials, index: number): Mesh[] {
  const base = coords.world(p);
  const pole = timber(scene, `banner-${index}-pole`, base.add(new Vector3(0, -0.2, 0)), base.add(new Vector3(0, 3.4, 0)), 0.06, m.wood);
  const bar = timber(scene, `banner-${index}-bar`, base.add(new Vector3(-0.5, 3.15, 0)), base.add(new Vector3(0.5, 3.15, 0)), 0.035, m.wood);
  const cloth = MeshBuilder.CreatePlane(`banner-${index}-cloth`, { width: 0.92, height: 1.75, sideOrientation: Mesh.DOUBLESIDE }, scene);
  cloth.position = base.add(new Vector3(0, 2.25, -0.08));
  cloth.material = m.banner;
  return [pole, bar, cloth];
}

// A small scatter of gnawed bones: long bones and ribs, a jaw (merged).
function bones(scene: Scene, coords: Coords, p: PropPlacement, m: Materials, index: number): Mesh {
  if (!m.bone) {
    m.bone = new PBRMaterial("bone", scene);
    m.bone.albedoColor = new Color3(0.82, 0.77, 0.66);
    m.bone.roughness = 0.85;
    m.bone.metallic = 0;
  }
  const parts: Mesh[] = [];
  const rnd = (k: number) => fbm(index * 3.7 + k, k * 1.3) * 2 - 1;
  for (let k = 0; k < 5; k++) {
    const long = k < 2;
    const bone = MeshBuilder.CreateCapsule(`bone-${index}-${k}`, { radius: long ? 0.022 : 0.012, height: long ? 0.42 : 0.26, tessellation: 6, subdivisions: 1 }, scene);
    bone.rotation.set(Math.PI / 2, rnd(k) * 3, k > 1 ? 0.5 : 0);
    bone.position.set(rnd(k + 10) * 0.25, long ? 0.022 : 0.03, rnd(k + 20) * 0.25);
    parts.push(bone);
  }
  const jaw = MeshBuilder.CreateTorus(`bone-${index}-jaw`, { diameter: 0.16, thickness: 0.025, tessellation: 12, arc: 0.55 } as never, scene);
  jaw.position.set(0.12, 0.02, -0.1);
  parts.push(jaw);
  const merged = Mesh.MergeMeshes(parts, true)!;
  merged.name = `bones-${index}`;
  merged.material = m.bone;
  merged.position = coords.world(p, 0);
  merged.rotation.y = p.rotation ?? 0;
  merged.scaling.setAll(p.scale ?? 1);
  return merged;
}

export async function buildProps(scene: Scene, layout: SceneLayout, coords: Coords): Promise<AbstractMesh[]> {
  const m: Materials = {
    stone: polyHavenMaterial(scene, "stone_wall", { backFaceCulling: false, tint: new Color3(1.25, 1.15, 1.0) }),
    wood: polyHavenMaterial(scene, "rough_wood", { tint: new Color3(0.85, 0.7, 0.55) }),
    banner: new PBRMaterial("banner", scene),
    awning: new PBRMaterial("awning", scene),
    water: new PBRMaterial("water", scene),
    produce: [new Color3(0.85, 0.55, 0.12), new Color3(0.82, 0.68, 0.2), new Color3(0.6, 0.18, 0.12), new Color3(0.42, 0.5, 0.2)].map((c, i) => {
      const mat = new PBRMaterial(`produce-${i}`, scene);
      mat.albedoColor = c;
      mat.metallic = 0;
      mat.roughness = 0.7;
      return mat;
    }),
  };
  for (const [mat, tex] of [[m.banner, bannerTexture(scene)], [m.awning, awningTexture(scene)]] as const) {
    mat.albedoTexture = tex;
    mat.metallic = 0;
    mat.roughness = 0.9;
    mat.backFaceCulling = false;
    // No twoSidedLighting: with shadows and fog it exceeds WebGPU's 16 varyings.
  }
  m.water.albedoColor = new Color3(0.03, 0.05, 0.06);
  m.water.metallic = 0;
  m.water.roughness = 0.05;

  const meshes: AbstractMesh[] = [];
  const byModel = new Map<string, Placement[]>();
  layout.props.forEach((p, i) => {
    switch (p.kind) {
      case "well": meshes.push(...well(scene, coords, p, m)); return;
      case "stall": meshes.push(...stall(scene, coords, p, m, i)); return;
      case "bench": meshes.push(...bench(scene, coords, p, m, i)); return;
      case "stele": meshes.push(...stele(scene, coords, p, m)); return;
      case "fence": meshes.push(...fence(scene, coords, p, m, i)); return;
      case "banner": meshes.push(...banner(scene, coords, p, m, i)); return;
      case "acacia": return; // vegetation.ts
      case "bones": meshes.push(bones(scene, coords, p, m, i)); return;
    }
    const model = MODEL_PROPS[p.kind];
    if (!model) return;
    const id = model.ids[i % model.ids.length];
    const list = byModel.get(id) ?? [];
    const lift = p.kind === "boulder" ? -0.35 : p.kind === "lantern" ? 2.05 : 0;
    list.push({ position: coords.world(p, lift), yaw: -(p.rotation ?? (i * 2.39) % (Math.PI * 2)), scale: p.scale ?? 1, fitWidth: model.fit });
    byModel.set(id, list);
  });
  for (const [id, placements] of byModel) meshes.push(...(await placeModel(scene, polyHavenModel(id), placements)));
  for (const mesh of meshes) if (!(mesh instanceof InstancedMesh)) mesh.receiveShadows = true;
  return meshes;
}
