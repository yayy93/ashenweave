// A 3D map described as data: terrain height, buildings, props, NPCs and
// interactions. buildSceneWorldMap() turns it into the same WorldMap the
// server simulates and clients predict with, so 3D maps use the existing
// rooms, movement, collision and travel unchanged.
//
// Units are metres on the ground plane: x east, y south (the server's grid
// units). Height comes from the layout's terrain function and is visual only
// (see docs/BABYLON_PROTOTYPE.md for what that model can't express).
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

import { buildShapeIndex } from "../maps/collision.js";
import { DEFAULT_COLLISION_GROUP, type CollisionShape, type GridPoint, type GridRect, type MapExit, type MapMarker, type WorldMap } from "../maps/WorldMap.js";
import { FURNISHING_FOOTPRINTS, type Furnishing } from "./eldersHall.js";

// A round building (house or hall): stone wall, doorway, conical roof. A
// "ruin" is the broken, roofless wall of one.
export type RoundBuilding = {
  id: string;
  // "chamber": a full-height round wall with a doorway and no roof (an
  // underground hall open to a dark sky). "tower": an intact wall of banded
  // stone with a crenellated top (a ruin, before it fell; or a curtain wall
  // when low).
  style: "hall" | "house" | "ruin" | "chamber" | "tower";
  x: number;
  y: number;
  // Outer wall radius and wall thickness.
  radius: number;
  wall: number;
  // Which way the doorway faces (radians; 0 = east, PI/2 = south).
  doorAngle: number;
  doorWidth: number;
  wallHeight: number;
  roofHeight: number;
  // Floor level inside (the terrain is flattened to it).
  floor: number;
  // What stands inside, in building-local metres (see eldersHall.ts).
  furnishings?: Furnishing[];
};

// A building-local point (x east, y toward the door when the door faces
// south) to map coordinates.
export function buildingPoint(b: RoundBuilding, local: GridPoint): GridPoint {
  const turn = b.doorAngle - Math.PI / 2;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  return { x: b.x + local.x * cos - local.y * sin, y: b.y + local.x * sin + local.y * cos };
}

function furnishingShape(b: RoundBuilding, f: Furnishing): CollisionShape | undefined {
  const footprint = FURNISHING_FOOTPRINTS[f.kind];
  if (!footprint) return undefined;
  const scale = f.scale ?? 1;
  const centre = buildingPoint(b, f);
  if ("r" in footprint) return { kind: "circle", group: DEFAULT_COLLISION_GROUP, cx: centre.x, cy: centre.y, r: footprint.r * scale };
  const w = ((f.w ?? footprint.w) * scale) / 2;
  const d = (footprint.d * scale) / 2;
  const a = (f.rotation ?? 0) + b.doorAngle - Math.PI / 2;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const corner = (dx: number, dy: number) => ({ x: centre.x + dx * cos - dy * sin, y: centre.y + dx * sin + dy * cos });
  return { kind: "polygon", group: footprint.low ? "low" : DEFAULT_COLLISION_GROUP, points: [corner(-w, -d), corner(w, -d), corner(w, d), corner(-w, d)] };
}

export type PropKind =
  | "acacia" | "boulder" | "rock" | "well" | "stall" | "firepit" | "bench" | "stele"
  | "pot" | "basket" | "crate" | "bucket" | "stool" | "stump" | "fence" | "banner"
  | "barrel" | "firewood" | "bowl" | "lantern" | "bones";

export type PropPlacement = {
  kind: PropKind;
  x: number;
  y: number;
  // Radians around the vertical axis; 0 = facing south (toward the camera).
  rotation?: number;
  // Uniform scale; for fences, the length in metres.
  scale?: number;
  // A fire pit gone cold (no flames or light).
  unlit?: boolean;
};

// Ground footprint per kind at scale 1 (circle radius, or rectangle size
// before rotation). Kinds without one are walk-through decoration.
const FOOTPRINTS: Record<PropKind, { r: number } | { w: number; d: number } | null> = {
  acacia: { r: 0.45 },
  boulder: { r: 1.5 },
  rock: { r: 0.55 },
  well: { r: 1.45 },
  stall: { w: 3.2, d: 2.2 },
  firepit: { r: 1.0 },
  bench: { w: 2.0, d: 0.5 },
  stele: { w: 0.9, d: 0.45 },
  pot: { r: 0.3 },
  basket: { r: 0.3 },
  crate: { w: 0.6, d: 0.6 },
  bucket: { r: 0.25 },
  stool: { r: 0.25 },
  stump: { r: 0.45 },
  fence: { w: 1, d: 0.15 },
  banner: { r: 0.1 },
  barrel: { r: 0.6 },
  firewood: { w: 1.4, d: 0.7 },
  bowl: null,
  lantern: null,
  bones: null,
};

// A soft-edged path drawn over the terrain (visual only).
export type ScenePath = {
  surface: "cobble" | "earth";
  points: GridPoint[];
  width: number;
};

export type ScenePlaza = { surface: "cobble" | "earth"; x: number; y: number; radius: number };

// Somewhere the player can press the interact key.
export type SceneInteraction = {
  id: string;
  x: number;
  y: number;
  radius: number;
  prompt: string;
  title: string;
  lines: string[];
  // Shown (and usable) only for characters who meet this: personal story
  // phasing (shared/requirements.ts).
  requires?: import("../requirements.js").Requirement;
};

export type SceneLayout = {
  id: string;
  displayName: string;
  // Walkable area, in metres (the map's bounds).
  width: number;
  height: number;
  terrainHeight(x: number, y: number): number;
  // Cells of 1 m that block movement (e.g. the foot of the hills).
  isBoundary(x: number, y: number): boolean;
  buildings: RoundBuilding[];
  props: PropPlacement[];
  plazas: ScenePlaza[];
  paths: ScenePath[];
  spawns: Record<string, GridPoint>;
  // NPCs are markers of type "npc" with a displayName property; they block
  // like a person.
  markers: MapMarker[];
  interactions: SceneInteraction[];
  // Ways to other maps: walking into one sends the player on (see
  // shared/maps/exits.ts). Exits should sit inside the walkable area.
  exits?: MapExit[];
  // Fenced crop plots (teff), drawn as dense planting.
  fields?: GridRect[];
  // Distant landmarks drawn beyond the walkable area (visual only).
  landmarks?: { kind: "watchtower-ruin"; x: number; y: number }[];
  // The light: open daylight, the dark thread-lit sanctum, or the warm
  // golden light of the past.
  lighting?: "day" | "sanctum" | "past";
  // Story set-dressing, visual only (no collision); optionally shown only
  // to characters at a point in their story (phasing).
  features?: SceneFeature[];
};

export type SceneFeature = {
  kind: "tower-light" | "frozen-dust" | "frozen-bird" | "footprints" | "gateway-shimmer" | "fracture" | "thread-lines" | "time-ring" | "light-motes" | "brazier";
  x: number;
  y: number;
  // Height above the ground (m), size, direction: as each kind needs.
  height?: number;
  size?: number;
  rotation?: number;
  // For footprints: where the trail starts.
  from?: GridPoint;
  requires?: import("../requirements.js").Requirement;
};

const NPC_RADIUS = 0.35;
const PORCH_POST_RADIUS = 0.2;
// The roof pole at the centre of a hall.
export const HALL_POLE_RADIUS = 0.22;

// The wall of a round building as a ring of short straight segments, with a
// gap for the doorway.
function wallSegments(b: RoundBuilding): CollisionShape[] {
  const gap = Math.asin(Math.min(1, b.doorWidth / 2 / b.radius));
  const start = b.doorAngle + gap;
  const span = Math.PI * 2 - gap * 2;
  const count = Math.max(8, Math.ceil(span / (Math.PI / 16)));
  const inner = b.radius - b.wall;
  const shapes: CollisionShape[] = [];
  for (let i = 0; i < count; i++) {
    const a0 = start + (span * i) / count;
    const a1 = start + (span * (i + 1)) / count;
    const at = (r: number, a: number) => ({ x: b.x + Math.cos(a) * r, y: b.y + Math.sin(a) * r });
    shapes.push({
      kind: "polygon",
      group: "wall",
      points: [at(inner, a0), at(b.radius, a0), at(b.radius, a1), at(inner, a1)],
    });
  }
  return shapes;
}

// Where the porch posts of a hall stand (shared with the renderer).
export function porchPosts(b: RoundBuilding): GridPoint[] {
  if (b.style !== "hall") return [];
  const out = { x: Math.cos(b.doorAngle), y: Math.sin(b.doorAngle) };
  const side = { x: -out.y, y: out.x };
  const front = b.radius + 1.5;
  return [-1, 1].map((s) => ({
    x: b.x + out.x * front + side.x * s * (b.doorWidth / 2 + 0.9),
    y: b.y + out.y * front + side.y * s * (b.doorWidth / 2 + 0.9),
  }));
}

function propShape(p: PropPlacement): CollisionShape | undefined {
  const footprint = FOOTPRINTS[p.kind];
  if (!footprint) return undefined;
  const scale = p.scale ?? 1;
  if ("r" in footprint) {
    return { kind: "circle", group: DEFAULT_COLLISION_GROUP, cx: p.x, cy: p.y, r: footprint.r * scale };
  }
  const w = (p.kind === "fence" ? scale : footprint.w * scale) / 2;
  const d = (footprint.d * (p.kind === "fence" ? 1 : scale)) / 2;
  const a = p.rotation ?? 0;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const corner = (dx: number, dy: number) => ({ x: p.x + dx * cos - dy * sin, y: p.y + dx * sin + dy * cos });
  return { kind: "polygon", group: p.kind === "fence" || p.kind === "bench" || p.kind === "firewood" ? "low" : DEFAULT_COLLISION_GROUP, points: [corner(-w, -d), corner(w, -d), corner(w, d), corner(-w, d)] };
}

export function buildSceneWorldMap(layout: SceneLayout): WorldMap {
  const { width, height } = layout;
  const blockedTiles = new Uint8Array(width * height);
  for (let ty = 0; ty < height; ty++) {
    for (let tx = 0; tx < width; tx++) {
      if (layout.isBoundary(tx + 0.5, ty + 0.5)) blockedTiles[ty * width + tx] = 1;
    }
  }

  const shapes: CollisionShape[] = [];
  for (const building of layout.buildings) {
    shapes.push(...wallSegments(building));
    for (const post of porchPosts(building)) {
      shapes.push({ kind: "circle", group: "wall", cx: post.x, cy: post.y, r: PORCH_POST_RADIUS });
    }
    if (building.style === "hall") shapes.push({ kind: "circle", group: "wall", cx: building.x, cy: building.y, r: HALL_POLE_RADIUS });
    for (const furnishing of building.furnishings ?? []) {
      const shape = furnishingShape(building, furnishing);
      if (shape) shapes.push(shape);
    }
  }
  for (const prop of layout.props) {
    const shape = propShape(prop);
    if (shape) shapes.push(shape);
  }
  for (const marker of layout.markers) {
    // (Phased NPCs, seen only by some characters, don't block anyone.)
    if (marker.type === "npc" && !marker.properties.requires) shapes.push({ kind: "circle", group: "npc", cx: marker.x, cy: marker.y, r: NPC_RADIUS });
  }

  // Rounded to 0.1 mm: shapes come from trigonometry, and different
  // JavaScript engines (the server's Node, the player's browser) may differ
  // in the last digit of Math.sin/cos. Rounding makes both build identical
  // collision (and so the same map fingerprint and the same predictions).
  const round = (v: number) => Math.round(v * 1e4) / 1e4;
  for (const shape of shapes) {
    if (shape.kind === "circle") {
      shape.cx = round(shape.cx);
      shape.cy = round(shape.cy);
      shape.r = round(shape.r);
    } else if (shape.kind === "polygon") {
      for (const p of shape.points) {
        p.x = round(p.x);
        p.y = round(p.y);
      }
    }
  }

  return {
    displayName: layout.displayName,
    width,
    height,
    collision: { width, height, blockedTiles, shapes, shapeIndex: buildShapeIndex(width, height, shapes) },
    spawns: layout.spawns,
    markers: layout.markers,
    exits: layout.exits ?? [],
    areas: [],
  };
}
