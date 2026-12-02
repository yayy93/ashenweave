// The Elder's Hall interior as data: what stands where, and what blocks
// movement. One source for the server (collision, via buildSceneWorldMap),
// the Blender model (tools/blender/elders_hall.py reads it as JSON) and the
// client (lights, fire, NPC seat).
//
// Coordinates are hall-local metres: x east, y south (toward the door), from
// the hall's centre. The hall's wall inner radius is 5.0.
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

export type FurnishingKind =
  | "bench" | "low-table" | "elder-seat" | "hearth" | "shelf" | "jar" | "pot" | "basket"
  | "rug" | "runner" | "tapestry" | "hanging-lantern" | "standing-lantern" | "drum" | "spear-rack" | "firewood"
  | "door-leaf";

export type Furnishing = {
  kind: FurnishingKind;
  x: number;
  y: number;
  // Radians around the vertical axis, ground-plane convention as elsewhere
  // (0 = facing south, toward the door).
  rotation?: number;
  // Size where the kind varies (bench length, rug width x depth, ...).
  w?: number;
  d?: number;
  scale?: number;
  // A variant index for kinds with several looks (rug patterns, jar shapes).
  variant?: number;
};

// Footprints that block, by kind (none: walk-through, e.g. rugs). Benches
// and tables are "low": they block walking but not sight.
export const FURNISHING_FOOTPRINTS: Partial<Record<FurnishingKind, { r: number } | { w: number; d: number; low?: boolean }>> = {
  bench: { w: 1.8, d: 0.48, low: true },
  "low-table": { w: 1.1, d: 0.62, low: true },
  "elder-seat": { r: 0.42 },
  hearth: { r: 0.78 },
  shelf: { w: 1.5, d: 0.42 },
  jar: { r: 0.26 },
  drum: { r: 0.3 },
  "spear-rack": { w: 1.1, d: 0.3 },
  firewood: { w: 0.8, d: 0.4, low: true },
  // The open door: a thin slab (its length is the furnishing's w).
  "door-leaf": { w: 1.9, d: 0.14 },
};

// Benches stand along the wall, facing the centre; the door sector (south)
// stays clear.
const along = (angleDeg: number, r: number) => {
  const a = (angleDeg * Math.PI) / 180;
  // Facing the centre, (-cos a, -sin a). Rotation t turns the south-facing
  // (0, 1) to (-sin t, cos t).
  return { x: Math.cos(a) * r, y: Math.sin(a) * r, rotation: Math.atan2(Math.cos(a), -Math.sin(a)) };
};

// The elder's seat stands off the hall's axis (back left), so the centre
// pole doesn't hide him from a player talking to him.
export const ELDER_SEAT = along(250, 3.6);

// A point `distance` metres in front of the seat (where the elder stands,
// and where visitors stand to speak with him).
export function beforeSeat(distance: number): { x: number; y: number } {
  return { x: ELDER_SEAT.x - Math.sin(ELDER_SEAT.rotation) * distance, y: ELDER_SEAT.y + Math.cos(ELDER_SEAT.rotation) * distance };
}

// The door stands open, swung inward from its hinge on the west side of
// the doorway (inner wall face, 4.98 m south of the centre) and folded
// back toward the west wall.
const DOOR_HINGE = { x: -0.95, y: 4.98 };
const DOOR_SWING = (-150 * Math.PI) / 180;
const DOOR_WIDTH = 1.9;

export const HALL_FURNISHINGS: Furnishing[] = [
  {
    kind: "door-leaf",
    x: DOOR_HINGE.x + Math.cos(DOOR_SWING) * DOOR_WIDTH / 2,
    y: DOOR_HINGE.y + Math.sin(DOOR_SWING) * DOOR_WIDTH / 2,
    rotation: DOOR_SWING,
    w: DOOR_WIDTH,
  },
  // The elder's carved seat, with a rug before it.
  { kind: "elder-seat", ...ELDER_SEAT },
  { kind: "rug", ...along(250, 2.45), w: 2.4, d: 1.6, variant: 0 },
  { kind: "runner", x: 0, y: 3.0, w: 1.0, d: 3.4, variant: 1 },
  { kind: "rug", x: -2.6, y: -0.2, w: 1.6, d: 2.2, rotation: 0.35, variant: 2 },
  { kind: "rug", x: 2.6, y: -0.2, w: 1.6, d: 2.2, rotation: -0.35, variant: 2 },
  // The hearth between the pole and the door.
  { kind: "hearth", x: 0, y: 1.75 },
  { kind: "firewood", x: 1.5, y: 2.6, rotation: 0.6 },
  // Benches round the wall (angles: 0 = east, 90 = south).
  { kind: "bench", ...along(165, 4.45), w: 1.8 },
  { kind: "bench", ...along(205, 4.45), w: 1.8 },
  { kind: "bench", ...along(335, 4.45), w: 1.8 },
  { kind: "bench", ...along(15, 4.45), w: 1.8 },
  { kind: "low-table", ...along(185, 3.35) },
  { kind: "low-table", ...along(355, 3.35) },
  // Storage against the back wall.
  { kind: "shelf", ...along(228, 4.55), w: 1.4 },
  { kind: "shelf", ...along(292, 4.55), w: 1.5 },
  { kind: "jar", ...along(314, 4.5), variant: 0 },
  { kind: "jar", ...along(318, 4.05), variant: 1, scale: 0.8 },
  { kind: "jar", ...along(272, 4.6), variant: 1 },
  { kind: "pot", ...along(52, 4.55), variant: 0 },
  { kind: "pot", ...along(128, 4.55), variant: 1 },
  { kind: "basket", ...along(185, 3.35), scale: 0.9 },
  { kind: "basket", ...along(355, 3.35), scale: 0.75 },
  { kind: "drum", ...along(40, 4.35) },
  { kind: "spear-rack", ...along(140, 4.6), w: 1.1 },
  // Woven hangings: the largest behind the elder's seat.
  { kind: "tapestry", ...along(250, 4.97), w: 1.6, d: 1.9, variant: 0 },
  { kind: "tapestry", ...along(205, 4.97), w: 1.0, d: 1.5, variant: 1 },
  { kind: "tapestry", ...along(330, 4.97), w: 1.0, d: 1.5, variant: 1 },
  // Light: lanterns hung from the rafters, two standing by the door.
  { kind: "hanging-lantern", x: -2.4, y: -1.2 },
  { kind: "hanging-lantern", x: 2.4, y: -1.6 },
  { kind: "standing-lantern", ...along(62, 4.4) },
  { kind: "standing-lantern", ...along(118, 4.4) },
];
