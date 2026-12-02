import { Color3, Mesh, MeshBuilder, PointLight, Quaternion, Vector3, type PBRMaterial, type Scene } from "@babylonjs/core";
import { fbm } from "../../../../shared/scenes/noise";
import { porchPosts, type RoundBuilding, type SceneLayout } from "../../../../shared/scenes/sceneMap";
import { GeometryBuilder } from "./geometry";
import { polyHavenMaterial } from "./materials";

const WALL_TILE = 2.2;
const ROOF_TILE = 1.8;
const DOOR_HEIGHT = 2.15;

type BuildingMaterials = { stone: PBRMaterial; houseStone: PBRMaterial; thatch: PBRMaterial; wood: PBRMaterial; plaster: PBRMaterial };

// Ground-plane angle (0 = east, PI/2 = south) to a world direction.
const dir = (a: number) => new Vector3(Math.cos(a), 0, -Math.sin(a));

function wallLevels(layout: SceneLayout, b: RoundBuilding): { base: number; top: number } {
  if (b.style === "hall") return { base: b.floor - 0.6, top: b.floor + b.wallHeight };
  let min = Infinity;
  let sum = 0;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const h = layout.terrainHeight(b.x + Math.cos(a) * b.radius, b.y + Math.sin(a) * b.radius);
    min = Math.min(min, h);
    sum += h;
  }
  return { base: min - 0.5, top: sum / 24 + b.wallHeight };
}

// A thick round wall from angle a0 to a1 (ground-plane radians), between
// heights y0 and y1, with end caps.
export function ringWall(g: GeometryBuilder, b: RoundBuilding, a0: number, a1: number, y0: number, y1: number, caps: boolean): void {
  const outer = b.radius;
  const inner = b.radius - b.wall;
  const steps = Math.max(2, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 32)));
  const centre = new Vector3(b.x, 0, -b.y);
  const at = (r: number, a: number, y: number) => centre.add(dir(a).scale(r)).add(new Vector3(0, y, 0));
  for (let i = 0; i < steps; i++) {
    const t0 = a0 + ((a1 - a0) * i) / steps;
    const t1 = a0 + ((a1 - a0) * (i + 1)) / steps;
    const uo0 = (t0 * outer) / WALL_TILE, uo1 = (t1 * outer) / WALL_TILE;
    const ui0 = (t0 * inner) / WALL_TILE, ui1 = (t1 * inner) / WALL_TILE;
    const v0 = y0 / WALL_TILE, v1 = y1 / WALL_TILE;
    g.quad([at(outer, t0, y0), at(outer, t1, y0), at(outer, t1, y1), at(outer, t0, y1)], [dir(t0), dir(t1), dir(t1), dir(t0)], [[uo0, v0], [uo1, v0], [uo1, v1], [uo0, v1]]);
    g.quad([at(inner, t0, y0), at(inner, t1, y0), at(inner, t1, y1), at(inner, t0, y1)], [dir(t0).negate(), dir(t1).negate(), dir(t1).negate(), dir(t0).negate()], [[ui0, v0], [ui1, v0], [ui1, v1], [ui0, v1]]);
    g.quad([at(inner, t0, y1), at(inner, t1, y1), at(outer, t1, y1), at(outer, t0, y1)], Vector3.Up(), [[ui0, 0], [ui1, 0], [uo1, b.wall / WALL_TILE], [uo0, b.wall / WALL_TILE]]);
  }
  if (!caps) return;
  for (const [a, sign] of [[a0, -1], [a1, 1]] as const) {
    const tangent = new Vector3(-Math.sin(a), 0, -Math.cos(a)).scale(sign);
    g.quad([at(inner, a, y0), at(outer, a, y0), at(outer, a, y1), at(inner, a, y1)], tangent, [[0, y0 / WALL_TILE], [b.wall / WALL_TILE, y0 / WALL_TILE], [b.wall / WALL_TILE, y1 / WALL_TILE], [0, y1 / WALL_TILE]]);
  }
}

// A conical thatch roof with a slightly ragged, drooping eave.
function roof(scene: Scene, b: RoundBuilding, top: number, material: PBRMaterial, seed: number): Mesh {
  const g = new GeometryBuilder();
  const overhang = b.style === "hall" ? 1.0 : 0.7;
  const rim = b.radius + overhang;
  const apexY = top + b.roofHeight;
  const rimY = top - 0.35;
  const rings = 8;
  const segments = 72;
  const slant = Math.hypot(rim, apexY - rimY);
  const point = (ring: number, s: number) => {
    const t = ring / rings;
    const a = (s / segments) * Math.PI * 2;
    const ragged = t === 1 ? (fbm(Math.cos(a) * 4 + seed, Math.sin(a) * 4) - 0.5) * 0.45 : 0;
    // Slightly convex profile, like packed thatch.
    const r = rim * t + ragged;
    const y = apexY - (apexY - rimY) * Math.pow(t, 0.92) - (t === 1 ? Math.abs(ragged) * 0.6 : 0);
    return new Vector3(b.x + Math.cos(a) * r, y, -(b.y + Math.sin(a) * r));
  };
  for (let ring = 0; ring < rings; ring++) {
    for (let s = 0; s < segments; s++) {
      const p = [point(ring, s), point(ring, s + 1), point(ring + 1, s + 1), point(ring + 1, s)];
      const n = p.map((v) => new Vector3(v.x - b.x, rim / (apexY - rimY) * 0.9, v.z + b.y).normalize());
      const u = (k: number) => ((k / segments) * Math.PI * 2 * rim) / ROOF_TILE;
      const v = (k: number) => ((k / rings) * slant) / ROOF_TILE;
      g.quad(p, n, [[u(s), v(ring)], [u(s + 1), v(ring)], [u(s + 1), v(ring + 1)], [u(s), v(ring + 1)]]);
    }
  }
  const mesh = g.build(scene, `${b.id}-roof`, material);
  // A small woven cap at the apex.
  const cap = MeshBuilder.CreateCylinder(`${b.id}-finial`, { diameterTop: 0.05, diameterBottom: 0.5, height: 0.7, tessellation: 12 }, scene);
  cap.position.set(b.x, apexY + 0.1, -b.y);
  cap.material = material;
  cap.parent = null;
  const merged = Mesh.MergeMeshes([mesh, cap], true, true, undefined, false, true) ?? mesh;
  merged.name = `${b.id}-roof`; // looked up by name to fade it when the player is inside
  return merged;
}

export function timber(scene: Scene, name: string, from: Vector3, to: Vector3, radius: number, wood: PBRMaterial): Mesh {
  const length = Vector3.Distance(from, to);
  const post = MeshBuilder.CreateCylinder(name, { height: length, diameter: radius * 2, tessellation: 10 }, scene);
  post.position = from.add(to).scale(0.5);
  const axis = to.subtract(from).normalize();
  const up = Vector3.Up();
  const cross = Vector3.Cross(up, axis);
  const angle = Math.acos(Math.min(1, Math.max(-1, Vector3.Dot(up, axis))));
  if (cross.length() > 1e-6) post.rotationQuaternion = Quaternion.RotationAxis(cross.normalize(), angle);
  post.material = wood;
  return post;
}

// A ruin: the wall stands at broken heights round the ring, the doorway a
// wider gap, no roof. Fallen stones lie about its foot (props in the layout).
function ruin(scene: Scene, layout: SceneLayout, b: RoundBuilding, m: BuildingMaterials, index: number): Mesh[] {
  const { base } = wallLevels(layout, b);
  const gap = Math.asin(Math.min(1, b.doorWidth / 2 / b.radius));
  const walls = new GeometryBuilder();
  const pieces = 14;
  const span = Math.PI * 2 - gap * 2;
  for (let i = 0; i < pieces; i++) {
    const a0 = b.doorAngle + gap + (span * i) / pieces;
    const a1 = b.doorAngle + gap + (span * (i + 1)) / pieces;
    const ground = layout.terrainHeight(b.x + Math.cos((a0 + a1) / 2) * b.radius, b.y + Math.sin((a0 + a1) / 2) * b.radius);
    const n = fbm(i * 0.9 + index * 7.3, index * 3.1);
    const height = b.wallHeight * (0.25 + 1.1 * n) * (i % 5 === 2 ? 0.35 : 1);
    ringWall(walls, b, a0, a1, base, ground + Math.max(0.35, height), true);
  }
  return [walls.build(scene, `${b.id}-walls`, m.houseStone)];
}

// A chamber: a full-height round wall of pale ash-stone with a doorway, no
// roof (the sanctum: a deep hall open to a dark sky).
function chamber(scene: Scene, layout: SceneLayout, b: RoundBuilding, m: BuildingMaterials): Mesh[] {
  const gap = Math.asin(Math.min(1, b.doorWidth / 2 / b.radius));
  const walls = new GeometryBuilder();
  ringWall(walls, b, b.doorAngle + gap, b.doorAngle + Math.PI * 2 - gap, b.floor - 0.5, b.floor + b.wallHeight, true);
  ringWall(walls, b, b.doorAngle - gap, b.doorAngle + gap, b.floor + 3, b.floor + b.wallHeight, false);
  const floor = MeshBuilder.CreateDisc(`${b.id}-floor`, { radius: b.radius - b.wall + 0.05, tessellation: 64 }, scene);
  floor.rotation.x = Math.PI / 2;
  floor.position.set(b.x, b.floor + 0.02, -b.y);
  floor.material = m.stone;
  return [walls.build(scene, `${b.id}-walls`, m.stone), floor];
}

// A tower (or curtain wall) whole: the ruin as it stood, a full ring of
// stone to an even top with merlons, a stone lintel over the door, and a
// darker band of stone every few metres.
function tower(scene: Scene, layout: SceneLayout, b: RoundBuilding, m: BuildingMaterials): Mesh[] {
  const { base } = wallLevels(layout, b);
  const top = b.floor + b.wallHeight;
  const gap = Math.asin(Math.min(1, b.doorWidth / 2 / b.radius));
  const doorTop = b.floor + Math.min(b.wallHeight - 0.6, DOOR_HEIGHT + 0.6);
  const walls = new GeometryBuilder();
  ringWall(walls, b, b.doorAngle + gap, b.doorAngle + Math.PI * 2 - gap, base, top, true);
  if (doorTop < top - 0.2) ringWall(walls, b, b.doorAngle - gap, b.doorAngle + gap, doorTop, top, false);
  // Merlons round the top, with gaps between.
  const merlons = Math.max(8, Math.round((Math.PI * 2 * b.radius) / 1.6));
  for (let i = 0; i < merlons; i++) {
    const a0 = (i / merlons) * Math.PI * 2, a1 = a0 + (Math.PI * 2 / merlons) * 0.55;
    ringWall(walls, b, a0, a1, top, top + (b.wallHeight > 6 ? 0.9 : 0.5), true);
  }
  const wall = walls.build(scene, `${b.id}-walls`, m.stone);
  // Bands of darker stone (thin rings standing just proud of the wall).
  const bands = new GeometryBuilder();
  const banded: RoundBuilding = { ...b, radius: b.radius + 0.05, wall: b.wall + 0.1 };
  for (let y = b.floor + 2.6; y < top - 0.8; y += 3.2) {
    ringWall(bands, banded, b.doorAngle + gap + 0.04, b.doorAngle + Math.PI * 2 - gap - 0.04, y, y + 0.32, true);
  }
  ringWall(bands, banded, 0, Math.PI * 2, top - 0.3, top, false);
  // (Faded with the walls: see game.ts.)
  return [wall, bands.build(scene, `${b.id}-bands`, m.houseStone)];
}

function building(scene: Scene, layout: SceneLayout, b: RoundBuilding, m: BuildingMaterials, index: number): Mesh[] {
  if (b.style === "ruin") return ruin(scene, layout, b, m, index);
  if (b.style === "chamber") return chamber(scene, layout, b, m);
  if (b.style === "tower") return tower(scene, layout, b, m);
  const meshes: Mesh[] = [];
  const { base, top } = wallLevels(layout, b);
  const gap = Math.asin(Math.min(1, b.doorWidth / 2 / b.radius));
  const doorBase = b.style === "hall" ? b.floor : layout.terrainHeight(b.x + Math.cos(b.doorAngle) * b.radius, b.y + Math.sin(b.doorAngle) * b.radius);

  const walls = new GeometryBuilder();
  ringWall(walls, b, b.doorAngle + gap, b.doorAngle + Math.PI * 2 - gap, base, top, true);
  // Wall above the doorway.
  ringWall(walls, b, b.doorAngle - gap, b.doorAngle + gap, doorBase + DOOR_HEIGHT, top, false);
  const wallMesh = walls.build(scene, `${b.id}-walls`, b.style === "hall" ? m.stone : m.houseStone);
  meshes.push(wallMesh);
  meshes.push(roof(scene, b, top, m.thatch, index * 13.7));

  // Door frame: two posts and a lintel.
  const out = dir(b.doorAngle);
  const side = new Vector3(-out.z, 0, out.x);
  const jamb = b.doorWidth / 2 + 0.08;
  const frameR = b.radius + 0.06;
  const centre = new Vector3(b.x, 0, -b.y);
  const frameAt = (s: number, y: number) => centre.add(out.scale(frameR)).add(side.scale(s)).add(new Vector3(0, y, 0));
  meshes.push(timber(scene, `${b.id}-jamb-l`, frameAt(-jamb, doorBase - 0.1), frameAt(-jamb, doorBase + DOOR_HEIGHT + 0.1), 0.11, m.wood));
  meshes.push(timber(scene, `${b.id}-jamb-r`, frameAt(jamb, doorBase - 0.1), frameAt(jamb, doorBase + DOOR_HEIGHT + 0.1), 0.11, m.wood));
  meshes.push(timber(scene, `${b.id}-lintel`, frameAt(-jamb - 0.25, doorBase + DOOR_HEIGHT + 0.12), frameAt(jamb + 0.25, doorBase + DOOR_HEIGHT + 0.12), 0.13, m.wood));

  if (b.style === "hall") {
    // Porch: two carved posts, beams back to the wall, a thatched awning.
    const posts = porchPosts(b);
    const beamY = b.floor + 2.75;
    const postTops: Vector3[] = [];
    posts.forEach((p, i) => {
      const ground = layout.terrainHeight(p.x, p.y);
      const bottom = new Vector3(p.x, ground - 0.1, -p.y);
      const topV = new Vector3(p.x, beamY, -p.y);
      postTops.push(topV);
      meshes.push(timber(scene, `${b.id}-porch-post-${i}`, bottom, topV, 0.17, m.wood));
      const wallPoint = centre.add(out.scale(b.radius - 0.1)).add(side.scale(i === 0 ? -(b.doorWidth / 2 + 0.9) : b.doorWidth / 2 + 0.9)).add(new Vector3(0, beamY + 0.25, 0));
      meshes.push(timber(scene, `${b.id}-porch-beam-${i}`, topV, wallPoint, 0.1, m.wood));
    });
    meshes.push(timber(scene, `${b.id}-porch-front`, postTops[0].add(side.scale(-0.4)), postTops[1].add(side.scale(0.4)), 0.13, m.wood));
    const awning = new GeometryBuilder();
    const backY = beamY + 0.75;
    const frontY = beamY + 0.15;
    const halfW = b.doorWidth / 2 + 1.5;
    const front = centre.add(out.scale(b.radius + 2.0));
    const back = centre.add(out.scale(b.radius - 0.6));
    const corners = [back.add(side.scale(-halfW)).add(new Vector3(0, backY, 0)), back.add(side.scale(halfW)).add(new Vector3(0, backY, 0)),
      front.add(side.scale(halfW)).add(new Vector3(0, frontY, 0)), front.add(side.scale(-halfW)).add(new Vector3(0, frontY, 0))];
    const normal = Vector3.Cross(corners[1].subtract(corners[0]), corners[3].subtract(corners[0])).normalize();
    awning.quad(corners, normal.y < 0 ? normal.negate() : normal, [[0, 0], [halfW * 2 / ROOF_TILE, 0], [halfW * 2 / ROOF_TILE, 2.6 / ROOF_TILE], [0, 2.6 / ROOF_TILE]]);
    meshes.push(awning.build(scene, `${b.id}-awning`, m.thatch));

    // Stone steps from the hall floor down to the plaza.
    const frontGround = layout.terrainHeight(b.x + Math.cos(b.doorAngle) * (b.radius + 2.6), b.y + Math.sin(b.doorAngle) * (b.radius + 2.6));
    const rise = b.floor - frontGround;
    const count = Math.max(1, Math.round(rise / 0.18));
    for (let i = 0; i < count; i++) {
      const depth = 0.42;
      const step = MeshBuilder.CreateBox(`${b.id}-step-${i}`, { width: b.doorWidth + 1.6 - i * 0.1, depth, height: rise / count + 0.3 }, scene);
      const dist = b.radius + 0.25 + depth * (i + 0.5);
      step.position = centre.add(out.scale(dist)).add(new Vector3(0, b.floor - (rise / count) * (i + 0.5) - 0.15, 0));
      step.rotation.y = Math.atan2(out.x, out.z);
      step.material = m.stone;
      meshes.push(step);
    }

    // Interior: plastered floor, centre pole, warm hearth light.
    const floor = MeshBuilder.CreateDisc(`${b.id}-floor`, { radius: b.radius - b.wall + 0.02, tessellation: 48 }, scene);
    floor.rotation.x = Math.PI / 2;
    floor.position.set(b.x, b.floor + 0.02, -b.y);
    floor.material = m.plaster;
    meshes.push(floor);
    meshes.push(timber(scene, `${b.id}-pole`, new Vector3(b.x, b.floor, -b.y), new Vector3(b.x, top + b.roofHeight - 0.2, -b.y), 0.18, m.wood));
    const light = new PointLight(`${b.id}-hearth`, new Vector3(b.x + 1.2, b.floor + 1.4, -b.y + 1.0), scene);
    light.diffuse = new Color3(1, 0.62, 0.32);
    light.intensity = 6;
    light.range = 7;
  }
  return meshes;
}

// Builds the layout's buildings in code, except those listed (e.g. the
// Elder's Hall, which has a Blender model; see eldersHall.ts).
export function buildBuildings(scene: Scene, layout: SceneLayout, except: ReadonlySet<string> = new Set()): Mesh[] {
  const materials: BuildingMaterials = {
    stone: polyHavenMaterial(scene, "stone_wall", { backFaceCulling: false, tint: new Color3(1.25, 1.15, 1.0) }),
    houseStone: polyHavenMaterial(scene, "rustic_stone_wall", { backFaceCulling: false, tint: new Color3(1.3, 1.18, 1.02) }),
    thatch: polyHavenMaterial(scene, "reed_roof_04", { backFaceCulling: false, tint: new Color3(1.55, 1.22, 0.72) }),
    wood: polyHavenMaterial(scene, "rough_wood", { tint: new Color3(0.85, 0.7, 0.55) }),
    plaster: polyHavenMaterial(scene, "patterned_clay_plaster", { tile: 0.5 }),
  };
  return layout.buildings.flatMap((b, i) => (except.has(b.id) ? [] : building(scene, layout, b, materials, i)));
}
