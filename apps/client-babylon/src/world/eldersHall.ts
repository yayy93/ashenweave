import { Color3, Mesh, PBRMaterial, TransformNode, Vector3, type AbstractMesh, type DynamicTexture, type Material, type Scene } from "@babylonjs/core";
import { ELDER_SEAT, HALL_FURNISHINGS } from "../../../../shared/scenes/eldersHall";
import { buildingPoint, type RoundBuilding } from "../../../../shared/scenes/sceneMap";
import { fireAt } from "./atmosphere";
import { canvasTexture, polyHavenMaterial, seeded } from "./materials";
import { loadContainer } from "./models";

// The Elder's Hall model made in Blender (tools/blender/elders_hall.py):
// geometry and UVs only, with named materials that are given textures here.
// Mesh parts: walls, roof (with rafters and porch roof), porch, interior,
// plus lower-detail walls/roof for distance.
const MODEL = "/assets/ashenweave/buildings/elders_hall.glb";

// Distances (m) at which detail drops.
const LOD = { walls: 38, roof: 45, roofFar: 110, interior: 42, porch: 90 };

export type EldersHall = {
  // The wall's front (door-side) half, which fades while the player is
  // inside or hidden; the back half stays solid. Named like any building's
  // fading parts (`${id}-walls`, `${id}-roof`).
  walls: Mesh;
  backWalls: Mesh;
  roof: Mesh;
  meshes: Mesh[];
  // Where the elder sits (map coordinates).
  seat: { x: number; y: number };
};

// --- Woven textures (original patterns; no cross-shaped motifs) -------------

const PALETTE = { crimson: "#8e1f1d", deep: "#5a1412", ochre: "#c8902f", ivory: "#e9dcc0", indigo: "#2b2d55", black: "#1c1512", green: "#3f5a2c" };

function diamondRow(ctx: CanvasRenderingContext2D, y: number, width: number, h: number, colour: string, step: number): void {
  ctx.fillStyle = colour;
  for (let x = step / 2; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, y - h / 2); ctx.lineTo(x + h / 2, y); ctx.lineTo(x, y + h / 2); ctx.lineTo(x - h / 2, y);
    ctx.closePath();
    ctx.fill();
  }
}

function chevronBand(ctx: CanvasRenderingContext2D, y: number, width: number, h: number, colour: string, step: number): void {
  ctx.strokeStyle = colour;
  ctx.lineWidth = h * 0.35;
  ctx.beginPath();
  for (let x = 0; x <= width; x += step) {
    ctx.lineTo(x, y + (Math.round(x / step) % 2 ? -h / 2 : h / 2));
  }
  ctx.stroke();
}

function emberLoom(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, colour: string): void {
  const hw = size * 0.55, hh = size;
  ctx.strokeStyle = colour;
  ctx.lineWidth = size * 0.12;
  ctx.beginPath();
  ctx.moveTo(cx, cy - hh); ctx.lineTo(cx + hw, cy); ctx.lineTo(cx, cy + hh); ctx.lineTo(cx - hw, cy);
  ctx.closePath();
  ctx.stroke();
  for (const dy of [-hh * 0.35, 0, hh * 0.35]) {
    const half = hw * (1 - Math.abs(dy) / hh) * 0.75;
    ctx.beginPath();
    ctx.moveTo(cx - half, cy + dy); ctx.lineTo(cx + half, cy + dy);
    ctx.stroke();
  }
}

function weaveNoise(ctx: CanvasRenderingContext2D, s: number, seed: number): void {
  const rnd = seeded(seed);
  for (let y = 0; y < s; y += 3) {
    ctx.fillStyle = `rgba(0,0,0,${0.04 + rnd() * 0.05})`;
    ctx.fillRect(0, y, s, 1);
  }
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = rnd() > 0.5 ? "rgba(255,240,210,0.06)" : "rgba(0,0,0,0.07)";
    ctx.fillRect(rnd() * s, rnd() * s, 2 + rnd() * 5, 1);
  }
}

function rugTexture(scene: Scene, variant: number) {
  return canvasTexture(scene, `hall-rug-${variant}`, 512, (ctx, s) => {
    const [ground, border, motif, accent] = [
      [PALETTE.crimson, PALETTE.black, PALETTE.ochre, PALETTE.ivory],
      [PALETTE.ivory, PALETTE.crimson, PALETTE.indigo, PALETTE.ochre],
      [PALETTE.indigo, PALETTE.ochre, PALETTE.ivory, PALETTE.crimson],
    ][variant % 3];
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, s, s);
    // Borders: a dark band with a row of small diamonds.
    ctx.fillStyle = border;
    ctx.fillRect(0, 0, s, s * 0.1); ctx.fillRect(0, s * 0.9, s, s * 0.1);
    ctx.fillRect(0, 0, s * 0.1, s); ctx.fillRect(s * 0.9, 0, s * 0.1, s);
    diamondRow(ctx, s * 0.05, s, s * 0.05, accent, s * 0.07);
    diamondRow(ctx, s * 0.95, s, s * 0.05, accent, s * 0.07);
    chevronBand(ctx, s * 0.2, s, s * 0.05, motif, s * 0.06);
    chevronBand(ctx, s * 0.8, s, s * 0.05, motif, s * 0.06);
    // Centre: stepped lozenges, or the Ember Loom on the long runner.
    if (variant === 1) {
      for (const y of [0.35, 0.5, 0.65]) emberLoom(ctx, s / 2, s * y, s * 0.06, motif);
    } else {
      for (let i = 0; i < 3; i++) {
        const cx = s * (0.3 + i * 0.2);
        for (const [k, c] of [[0.13, motif], [0.08, accent], [0.03, border]] as const) {
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.moveTo(cx, s / 2 - s * k * 1.6); ctx.lineTo(cx + s * k * 0.7, s / 2); ctx.lineTo(cx, s / 2 + s * k * 1.6); ctx.lineTo(cx - s * k * 0.7, s / 2);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
    weaveNoise(ctx, s, 31 + variant);
  });
}

function tapestryTexture(scene: Scene, variant: number) {
  return canvasTexture(scene, `hall-tapestry-${variant}`, 512, (ctx, s) => {
    const ground = variant === 0 ? PALETTE.ivory : PALETTE.deep;
    const ink = variant === 0 ? PALETTE.crimson : PALETTE.ochre;
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, s, s);
    for (const y of [0.06, 0.94]) {
      ctx.fillStyle = ink;
      ctx.fillRect(0, s * y - s * 0.03, s, s * 0.06);
      diamondRow(ctx, s * y, s, s * 0.035, variant === 0 ? PALETTE.ivory : PALETTE.deep, s * 0.06);
    }
    for (const y of [0.18, 0.82]) chevronBand(ctx, s * y, s, s * 0.06, variant === 0 ? PALETTE.indigo : PALETTE.ivory, s * 0.08);
    emberLoom(ctx, s / 2, s / 2, s * 0.2, ink);
    weaveNoise(ctx, s, 51 + variant);
    // Fringe at the bottom edge (v = 0 is the bottom).
    ctx.fillStyle = ink;
    for (let x = 0; x < s; x += 10) ctx.fillRect(x, s * 0.985, 5, s * 0.015);
  });
}

function textileTexture(scene: Scene) {
  return canvasTexture(scene, "hall-cushion", 256, (ctx, s) => {
    ctx.fillStyle = PALETTE.crimson;
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 32) diamondRow(ctx, y + 16, s, 14, PALETTE.ochre, 28);
    weaveNoise(ctx, s, 7);
  });
}

function basketTexture(scene: Scene) {
  return canvasTexture(scene, "hall-basket", 256, (ctx, s) => {
    ctx.fillStyle = "#b88d4e";
    ctx.fillRect(0, 0, s, s);
    // Coiled grass, with dyed bands.
    for (let y = 0; y < s; y += 8) {
      ctx.fillStyle = y % 64 < 16 ? (y % 128 < 64 ? PALETTE.crimson : PALETTE.green) : "#c99d5c";
      ctx.fillRect(0, y, s, 6);
      ctx.fillStyle = "rgba(60,35,10,0.35)";
      for (let x = (y / 8) % 2 ? 0 : 6; x < s; x += 12) ctx.fillRect(x, y, 2, 6);
    }
  });
}

// --- Materials --------------------------------------------------------------

function plain(scene: Scene, name: string, colour: Color3, roughness = 0.85, metallic = 0): PBRMaterial {
  const m = new PBRMaterial(`hall-${name}`, scene);
  m.albedoColor = colour;
  m.roughness = roughness;
  m.metallic = metallic;
  return m;
}

function cloth(scene: Scene, name: string, texture: DynamicTexture): PBRMaterial {
  const m = new PBRMaterial(`hall-${name}`, scene);
  m.albedoTexture = texture;
  m.roughness = 0.95;
  m.metallic = 0;
  m.backFaceCulling = false;
  return m;
}

function hallMaterials(scene: Scene): Record<string, Material> {
  const wood = polyHavenMaterial(scene, "rough_wood", { tint: new Color3(0.85, 0.68, 0.52) });
  const carved = polyHavenMaterial(scene, "rough_wood", { tint: new Color3(0.55, 0.4, 0.3) });
  carved.name = "hall-carved";
  const thatchUnder = polyHavenMaterial(scene, "reed_roof_04", { tint: new Color3(0.42, 0.32, 0.22), backFaceCulling: false });
  thatchUnder.name = "hall-thatch-under";
  const glow = plain(scene, "lantern-glow", new Color3(1, 0.75, 0.4), 0.4);
  glow.albedoColor = new Color3(0.9, 0.55, 0.25);
  glow.emissiveColor = new Color3(1, 0.5, 0.18);
  glow.emissiveIntensity = 1.1;
  const clay = polyHavenMaterial(scene, "patterned_clay_plaster", { tile: 1.4, tint: new Color3(1.05, 0.62, 0.42) });
  clay.name = "hall-clay";
  return {
    stone: polyHavenMaterial(scene, "stone_wall", { tint: new Color3(1.2, 1.1, 0.96) }),
    stone_dark: polyHavenMaterial(scene, "rustic_stone_wall", { tint: new Color3(0.95, 0.88, 0.78) }),
    // Lime-washed walls warmed by the fire; a polished earthen floor.
    plaster: polyHavenMaterial(scene, "patterned_clay_plaster", { tint: new Color3(1.18, 0.98, 0.76) }),
    earth: polyHavenMaterial(scene, "patterned_clay_plaster", { tint: new Color3(0.72, 0.5, 0.34) }),
    thatch: polyHavenMaterial(scene, "reed_roof_04", { tint: new Color3(1.55, 1.22, 0.72), backFaceCulling: false }),
    thatch_under: thatchUnder,
    wood,
    carved_wood: carved,
    rope: plain(scene, "rope", new Color3(0.55, 0.43, 0.27)),
    clay,
    basket: cloth(scene, "basket", basketTexture(scene)),
    textile: cloth(scene, "textile", textileTexture(scene)),
    rug_0: cloth(scene, "rug-0", rugTexture(scene, 0)),
    rug_1: cloth(scene, "rug-1", rugTexture(scene, 1)),
    rug_2: cloth(scene, "rug-2", rugTexture(scene, 2)),
    tapestry_0: cloth(scene, "tapestry-0", tapestryTexture(scene, 0)),
    tapestry_1: cloth(scene, "tapestry-1", tapestryTexture(scene, 1)),
    iron: plain(scene, "iron", new Color3(0.12, 0.11, 0.1), 0.55, 0.8),
    lantern_glow: glow,
    ash: plain(scene, "ash", new Color3(0.32, 0.3, 0.28), 1),
    charred: plain(scene, "charred", new Color3(0.06, 0.045, 0.035), 1),
    hide: plain(scene, "hide", new Color3(0.55, 0.4, 0.26), 0.8),
  };
}

// --- Loading -----------------------------------------------------------------

// Merges a glTF node's primitives into one mesh (one material per part),
// so the whole part fades and casts as a unit.
function mergePart(nodes: AbstractMesh[], name: string): Mesh | undefined {
  const meshes = nodes.filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0);
  if (meshes.length === 0) return undefined;
  for (const m of meshes) m.computeWorldMatrix(true);
  const merged = Mesh.MergeMeshes(meshes, true, true, undefined, false, true);
  if (!merged) return undefined;
  merged.name = name;
  return merged;
}

export async function buildEldersHall(scene: Scene, hall: RoundBuilding): Promise<EldersHall> {
  const container = await loadContainer(scene, MODEL);
  const entries = container.instantiateModelsToScene((n) => `hall-src-${n}`, false, { doNotInstantiate: true });
  const holder = new TransformNode(`${hall.id}-holder`, scene);
  for (const node of entries.rootNodes) node.parent = holder;
  // Model: X east, door toward glTF +Z (Blender -Y). The glTF loader mirrors
  // into Babylon's left-handed space; half a turn puts the door on the
  // map's south (-Z here) side.
  holder.position.set(hall.x, 0, -hall.y);
  holder.rotation.y = Math.PI + (hall.doorAngle - Math.PI / 2);
  holder.computeWorldMatrix(true);

  const materials = hallMaterials(scene);
  const byPart = new Map<string, AbstractMesh[]>();
  for (const mesh of holder.getChildMeshes(false)) {
    const part = mesh.name.replace("hall-src-", "").replace(/_primitive\d+$/, "");
    const source = mesh.material?.name ?? "";
    const replacement = materials[source];
    if (replacement) mesh.material = replacement;
    else if (mesh.getTotalVertices() > 0) console.warn(`Elder's Hall: no material for "${source}" (${mesh.name})`);
    if (!byPart.has(part)) byPart.set(part, []);
    byPart.get(part)!.push(mesh);
  }
  const part = (name: string, as: string) => mergePart(byPart.get(name) ?? [], as);
  const walls = part("walls_front", `${hall.id}-walls`)!;
  const backWalls = part("walls", `${hall.id}-walls-back`)!;
  const roof = part("roof", `${hall.id}-roof`)!;
  const porch = part("porch", `${hall.id}-porch`)!;
  const interior = part("interior", `${hall.id}-interior`)!;
  const wallsFar = part("walls_lod1", `${hall.id}-walls-far`);
  const roofFar = part("roof_lod1", `${hall.id}-roof-far`);
  const roofFarthest = part("roof_lod2", `${hall.id}-roof-farthest`);
  holder.dispose(false, false);

  // The far walls stand in for both halves.
  if (wallsFar) backWalls.addLODLevel(LOD.walls, wallsFar);
  walls.addLODLevel(LOD.walls, null);
  if (roofFar) roof.addLODLevel(LOD.roof, roofFar);
  if (roofFarthest) roof.addLODLevel(LOD.roofFar, roofFarthest);
  interior.addLODLevel(LOD.interior, null);
  porch.addLODLevel(LOD.porch, null);
  for (const m of [walls, backWalls, roof, porch, interior, wallsFar, roofFar, roofFarthest]) {
    if (!m) continue;
    m.isPickable = false;
    m.receiveShadows = true;
  }

  // Light: the hearth fire. (The lanterns glow but cast no light: every
  // point light costs every material in the scene.)
  const hearth = HALL_FURNISHINGS.find((f) => f.kind === "hearth");
  if (hearth) {
    const p = buildingPoint(hall, hearth);
    fireAt(scene, new Vector3(p.x, hall.floor + 0.05, -p.y), { size: 0.55, light: 7, range: 6.5 });
  }

  return { walls, backWalls, roof, meshes: [walls, backWalls, roof, porch, interior], seat: { x: hall.x + ELDER_SEAT.x, y: hall.y + ELDER_SEAT.y } };
}
