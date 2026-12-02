// The sanctum beneath the Forgotten Watchtower: a Weaver loom-hall of pale
// ash-stone, a private instance per party (or player). The Watchtower
// Guardian stands before the fracture it has held closed for ages; after
// it falls, the light where it stood shows the Broken Hour
// (docs/LORE_FRACTURED_AGES.md, Chapter 1).
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

import type { PropPlacement, SceneLayout } from "./sceneMap.js";

const SIZE = 40;
const CENTRE = { x: 20, y: 20 };
const RADIUS = 15;

// Carved pillars (the stele shape) in a ring around the hall.
const pillars: PropPlacement[] = Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * Math.PI * 2 + Math.PI / 10;
  return { kind: "stele" as const, x: CENTRE.x + Math.cos(a) * 11.5, y: CENTRE.y + Math.sin(a) * 11.5, rotation: -a - Math.PI / 2 };
  // Leave the stair (south) and the seam (north) clear.
}).filter((p) => Math.abs(p.x - CENTRE.x) > 3);

export const WATCHTOWER_SANCTUM: SceneLayout = {
  id: "watchtower-sanctum",
  displayName: "The Sanctum Beneath the Tower",
  width: SIZE,
  height: SIZE,
  // Flat: the hall's floor, and a dark void beyond its wall (the camera
  // looks over the wall from above).
  terrainHeight: () => 0,
  isBoundary: (x, y) => Math.hypot(x - CENTRE.x, y - CENTRE.y) > RADIUS - 0.5,
  buildings: [
    { id: "loom-hall", style: "chamber", x: CENTRE.x, y: CENTRE.y, radius: RADIUS + 0.8, wall: 1.0, doorAngle: Math.PI / 2, doorWidth: 3, wallHeight: 3.2, roofHeight: 0, floor: 0 },
  ],
  props: pillars,
  plazas: [],
  paths: [],
  spawns: {
    default: { x: 20, y: 30 },
    "from-tower": { x: 20, y: 30 },
  },
  markers: [
    {
      name: "guardian", type: "enemy-spawn", x: 20, y: 14,
      // Awakens when someone on this quest step arrives (see the room).
      properties: { enemy: "watchtower-guardian", spawnForQuest: "the-herders-trail", spawnForStep: "confront-guardian" },
    },
  ],
  exits: [
    { name: "stair-up", x: 18, y: 32.6, width: 4, height: 1.6, toMap: "forgotten-watchtower-3d", toSpawn: "from-sanctum" },
    // The seam, steadied by the cracked Time Ring: the way into this hall's
    // own past (Chapter 1, part 2). For the First Crossing, and after it for
    // good. Each traveller needs their own story to pass (no party helpers:
    // nobody enters an age on someone else's ring).
    {
      name: "the-seam", x: 18.7, y: 8.2, width: 2.6, height: 2.2, toMap: "watchtower-loom-wardens", toSpawn: "from-present",
      requires: { anyOf: [{ quest: "the-first-crossing", atOrAfter: "cross" }, { unlock: { kind: "era", id: "loom-wardens" } }] },
      lockedText: "The seam hums and pushes you back, gently, like a closed door.",
    },
  ],
  interactions: [
    {
      id: "broken-hour", x: 20, y: 11.5, radius: 3, prompt: "Approach the light", title: "The Light Where It Stood",
      lines: ["The seam of light hangs where the Guardian stood. Through it, faintly, a torch-lit hall, and people walking."],
      requires: { quest: "the-herders-trail", atOrAfter: "the-broken-hour" },
    },
  ],
  lighting: "sanctum",
  features: [
    { kind: "thread-lines", x: CENTRE.x, y: CENTRE.y, size: RADIUS - 1 },
    // The fracture: held shut while the Guardian stands; open after.
    { kind: "fracture", x: 20, y: 9.5, height: 2.6, size: 1, requires: { quest: "the-herders-trail", atOrAfter: "confront-guardian" } },
    { kind: "fracture", x: 20, y: 9.5, height: 3.4, size: 2.4, requires: { quest: "the-herders-trail", atOrAfter: "the-broken-hour" } },
    { kind: "time-ring", x: 20, y: 12.6, height: 0.15, requires: { quest: "the-herders-trail", atOrAfter: "the-broken-hour" } },
  ],
};
