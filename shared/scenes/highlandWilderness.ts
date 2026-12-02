// The Highland Wilderness, second 3D map: open highland beyond the village,
// reached by the north-east road. A herders' camp abandoned in a hurry, the
// ash-grey ruins of an older settlement, rocky outcrops where hyenas den,
// and a ridge with the Forgotten Watchtower on the skyline.
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

import { fbm, lerp, smoothstep } from "./noise.js";
import type { PropPlacement, SceneLayout } from "./sceneMap.js";

const SIZE = 100;
const CENTRE = { x: 50, y: 52 };
const BOUNDARY = 44;
const CAMP = { x: 36, y: 50 };
const RUINS = { x: 66, y: 63 };
const DEN = { x: 79, y: 33 };
// The Old Acacia: a great tree on a low rise, seen from the road (a
// landmark to steer by, and where the storyteller's tale begins).
const OLD_ACACIA = { x: 42, y: 70 };
// A dry streambed winding from the ridge past the ruins.
const STREAM = [{ x: 92, y: 40 }, { x: 82, y: 50 }, { x: 74, y: 56 }, { x: 70, y: 66 }, { x: 60, y: 76 }, { x: 46, y: 84 }, { x: 30, y: 92 }];

function distToStream(x: number, y: number): number {
  let best = Infinity;
  for (let i = 0; i < STREAM.length - 1; i++) {
    const a = STREAM[i], b = STREAM[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, y - a.y - dy * t));
  }
  return best;
}

const dist = (x: number, y: number, p: { x: number; y: number }) => Math.hypot(x - p.x, y - p.y);

export function terrainHeight(x: number, y: number): number {
  // A plateau of long, low swells, rising gently north-east toward the ridge.
  let h = 2.2 * (fbm(x * 0.028 + 31, y * 0.028 + 17) - 0.5) + 0.5 * (fbm(x * 0.11 + 5, y * 0.11 + 8) - 0.5);
  h += Math.max(0, (x - y) * 0.025);
  // The streambed: a shallow channel about 4 m across.
  h -= 0.9 * (1 - smoothstep(0.8, 3.2, distToStream(x, y)));
  // The Old Acacia's rise.
  h += 1.3 * (1 - smoothstep(2, 9, dist(x, y, OLD_ACACIA)));
  // Level ground where people built: the camp and the ruins.
  h = lerp(terrainBase(CAMP), h, smoothstep(5, 10, dist(x, y, CAMP)));
  h = lerp(terrainBase(RUINS), h, smoothstep(6, 11, dist(x, y, RUINS)));
  // Hills round the edge, mountains beyond.
  const out = Math.max(0, dist(x, y, CENTRE) - BOUNDARY + 2);
  h += 20 * smoothstep(0, 38, out) * (0.6 + fbm(x * 0.03 + 2, y * 0.03 + 4)) + out * 0.12;
  const far = Math.max(0, dist(x, y, CENTRE) - 115);
  h += far * 0.5 * (0.4 + fbm(x * 0.01 + 7, y * 0.01 + 1));
  return h;
}

// The unflattened swell at a point (where a level area is set).
function terrainBase(p: { x: number; y: number }): number {
  return 2.2 * (fbm(p.x * 0.028 + 31, p.y * 0.028 + 17) - 0.5) + 0.5 * (fbm(p.x * 0.11 + 5, p.y * 0.11 + 8) - 0.5) + Math.max(0, (p.x - p.y) * 0.025);
}

const acacias: PropPlacement[] = [
  [28, 66, 1.1], [57, 78, 1.2], [70, 74, 1.0], [80, 58, 1.15], [86, 46, 0.9], [60, 36, 1.05], [48, 38, 0.95],
  [33, 36, 1.2], [24, 52, 1.0], [54, 60, 0.85], [74, 50, 1.1], [42, 60, 0.8], [66, 28, 1.0], [90, 34, 0.9], [37, 82, 1.0],
].map(([x, y, scale]) => ({ kind: "acacia" as const, x, y, scale }));
acacias.push({ kind: "acacia", x: OLD_ACACIA.x, y: OLD_ACACIA.y, scale: 1.6 });

// Stones in the dry streambed, and two flat stepping stones where the road
// crosses it.
const streambed: PropPlacement[] = [
  [88, 44, 0.8], [80, 51.5, 1.0], [76, 54.5, 0.7], [72, 60, 0.9], [69, 68.5, 0.8], [64, 73, 1.1], [57, 78.5, 0.7], [50, 82, 0.9], [40, 87, 0.8],
].map(([x, y, scale]) => ({ kind: "rock" as const, x, y, scale }));

const rocks: PropPlacement[] = [
  // Outcrops.
  { kind: "boulder", x: 41, y: 31, scale: 1.3 }, { kind: "boulder", x: 58, y: 31, scale: 1.0 }, { kind: "boulder", x: 27, y: 60, scale: 1.1 },
  { kind: "boulder", x: 83, y: 52, scale: 1.2 }, { kind: "boulder", x: 50, y: 84, scale: 0.9 },
  // The den: a ring of broken rock.
  { kind: "boulder", x: DEN.x + 4, y: DEN.y - 2, scale: 1.4 }, { kind: "boulder", x: DEN.x - 3, y: DEN.y - 4, scale: 1.1 },
  { kind: "boulder", x: DEN.x + 2, y: DEN.y + 4.5, scale: 0.9 }, { kind: "rock", x: DEN.x - 4, y: DEN.y + 2 }, { kind: "rock", x: DEN.x + 5.5, y: DEN.y + 2 },
  // Gnawed bones scattered about the den.
  { kind: "bones", x: DEN.x - 1.5, y: DEN.y + 1 }, { kind: "bones", x: DEN.x + 2.4, y: DEN.y - 0.6, rotation: 1.1, scale: 0.8 },
  { kind: "bones", x: DEN.x - 3.4, y: DEN.y - 2, rotation: 2.3 }, { kind: "bones", x: DEN.x - 5, y: DEN.y + 3.6, rotation: 0.4, scale: 0.7 },
  { kind: "rock", x: 46, y: 46 }, { kind: "rock", x: 63, y: 51 }, { kind: "rock", x: 31, y: 72 }, { kind: "rock", x: 72, y: 44 },
  { kind: "stump", x: 52, y: 66 }, { kind: "stump", x: 39, y: 42 },
];

const camp: PropPlacement[] = [
  { kind: "firepit", x: CAMP.x, y: CAMP.y, unlit: true },
  { kind: "stool", x: CAMP.x + 1.8, y: CAMP.y + 0.6 }, { kind: "stool", x: CAMP.x - 1.6, y: CAMP.y + 1.2 },
  { kind: "firewood", x: CAMP.x + 1.2, y: CAMP.y - 2.0, rotation: 0.4 },
  { kind: "pot", x: CAMP.x - 2.2, y: CAMP.y - 0.8 }, { kind: "pot", x: CAMP.x - 2.6, y: CAMP.y - 0.2, scale: 0.8 },
  { kind: "basket", x: CAMP.x + 2.6, y: CAMP.y - 1.0 }, { kind: "bucket", x: CAMP.x - 0.4, y: CAMP.y + 2.4 },
  // A goat pen of rough fencing.
  { kind: "fence", x: CAMP.x - 7, y: CAMP.y + 3, scale: 4, rotation: 0.1 },
  { kind: "fence", x: CAMP.x - 9, y: CAMP.y + 5.2, scale: 4, rotation: 1.6 },
  { kind: "fence", x: CAMP.x - 7.2, y: CAMP.y + 7.4, scale: 4, rotation: 0.05 },
  // The herders left in a hurry: a basket kicked over, firewood spilled.
  { kind: "basket", x: CAMP.x + 3.4, y: CAMP.y + 1.4, rotation: 1.4, scale: 0.9 },
  { kind: "firewood", x: CAMP.x - 3.2, y: CAMP.y + 2.6, rotation: 2.2 },
  // By the ruins: a carved stele still standing, and its broken twin.
  { kind: "stele", x: RUINS.x - 6.5, y: RUINS.y - 3 },
  { kind: "rock", x: RUINS.x - 8.2, y: RUINS.y - 0.6, scale: 1.2 },
  { kind: "pot", x: RUINS.x + 1.5, y: RUINS.y + 0.5, scale: 0.9 },
  // Fallen stones from the ruined walls.
  { kind: "rock", x: RUINS.x + 5.2, y: RUINS.y + 2.2, scale: 0.8 }, { kind: "rock", x: RUINS.x - 2.5, y: RUINS.y + 5.6, scale: 0.7 },
  { kind: "rock", x: RUINS.x + 8.6, y: RUINS.y - 4.4, scale: 0.9 },
  // A cairn on the overlook toward the Watchtower.
  { kind: "rock", x: 82, y: 23.5, scale: 1.1 }, { kind: "rock", x: 82.6, y: 24.1, scale: 0.7 },
];

export const HIGHLAND_WILDERNESS: SceneLayout = {
  id: "highland-wilderness",
  displayName: "Highland Wilderness",
  width: SIZE,
  height: SIZE,
  terrainHeight,
  isBoundary: (x, y) => dist(x, y, CENTRE) > BOUNDARY,
  buildings: [
    // The herders' hut, its roof long gone, and the round base of something
    // older at the ruins.
    { id: "herders-hut", style: "ruin", x: CAMP.x - 5.5, y: CAMP.y - 4.5, radius: 3.0, wall: 0.45, doorAngle: Math.atan2(4.5, 5.5), doorWidth: 1.2, wallHeight: 1.6, roofHeight: 0, floor: 0 },
    { id: "ash-ruins", style: "ruin", x: RUINS.x, y: RUINS.y, radius: 4.6, wall: 0.7, doorAngle: Math.PI * 0.8, doorWidth: 2.2, wallHeight: 2.6, roofHeight: 0, floor: 0 },
    // Lesser buildings of the old settlement, reduced to footings.
    { id: "ash-ruins-east", style: "ruin", x: RUINS.x + 9, y: RUINS.y - 6, radius: 2.6, wall: 0.5, doorAngle: Math.PI, doorWidth: 1.3, wallHeight: 1.1, roofHeight: 0, floor: 0 },
    { id: "ash-ruins-south", style: "ruin", x: RUINS.x + 2, y: RUINS.y + 9.5, radius: 2.3, wall: 0.45, doorAngle: -Math.PI / 2, doorWidth: 1.2, wallHeight: 0.9, roofHeight: 0, floor: 0 },
  ],
  props: [...acacias, ...rocks, ...camp, ...streambed],
  plazas: [
    { surface: "earth", x: CAMP.x, y: CAMP.y, radius: 4.5 },
    // Trampled, bare ground about the den.
    { surface: "earth", x: DEN.x + 0.5, y: DEN.y, radius: 5.5 },
    // The old settlement's beaten floor.
    { surface: "earth", x: RUINS.x + 2, y: RUINS.y, radius: 7 },
  ],
  paths: [
    // The road from the village toward the watchtower ridge.
    { surface: "earth", width: 3.0, points: [{ x: 15, y: 86 }, { x: 25, y: 75 }, { x: 37, y: 64 }, { x: 48, y: 56 }, { x: 60, y: 46 }, { x: 72, y: 34 }, { x: 84, y: 22 }, { x: 98, y: 8 }] },
    // A track to the camp, and one to the ruins.
    { surface: "earth", width: 1.6, points: [{ x: 41, y: 60 }, { x: CAMP.x + 2, y: CAMP.y + 3 }] },
    { surface: "earth", width: 1.6, points: [{ x: 55, y: 51 }, { x: 61, y: 58 }, { x: RUINS.x - 3, y: RUINS.y - 3 }] },
  ],
  spawns: {
    default: { x: 24, y: 76 },
    "from-village": { x: 24, y: 76 },
    "from-watchtower": { x: 76.5, y: 26.5 },
  },
  markers: [
    // Where hyenas roam (the server spawns enemies at these).
    { name: "hyena-1", type: "enemy-spawn", x: DEN.x, y: DEN.y, properties: { enemy: "hyena" } },
    { name: "hyena-2", type: "enemy-spawn", x: DEN.x + 1.5, y: DEN.y + 1.5, properties: { enemy: "hyena" } },
    { name: "hyena-3", type: "enemy-spawn", x: 70, y: 40, properties: { enemy: "hyena" } },
  ],
  interactions: [
    {
      id: "herders-camp",
      x: CAMP.x + 1.2,
      y: CAMP.y + 2.2,
      radius: 2.6,
      prompt: "Look over the camp",
      title: "The Herders' Camp",
      lines: [
        "The ashes are cold, but the pots are still full. Whoever camped here left in a hurry.",
        "Tracks lead north-east toward the rocks: paw prints, a great many of them.",
      ],
    },
    {
      id: "ash-ruins-stele",
      x: RUINS.x - 6.5,
      y: RUINS.y - 1.6,
      radius: 2.2,
      prompt: "Read the stele",
      title: "Weathered Stele",
      lines: [
        "Lines of old script, worn almost smooth. Beneath them, a diamond crossed by three bars: the Ember Loom.",
        "Someone has laid a fresh sprig of grass at its foot.",
      ],
    },
    {
      id: "hyena-den",
      x: DEN.x - 6,
      y: DEN.y + 3,
      radius: 2.6,
      prompt: "Examine the trampled ground",
      title: "The Den",
      lines: [
        "Bones lie among the rocks: goat, mostly, and gnawed clean. A herder's sandal, its strap bitten through.",
        "There are no human tracks leading away. Whatever happened here, the herders did not come this way.",
      ],
    },
    {
      id: "old-acacia",
      x: OLD_ACACIA.x,
      y: OLD_ACACIA.y + 3,
      radius: 2.8,
      prompt: "Rest beneath the Old Acacia",
      title: "The Old Acacia",
      lines: [
        "Strips of coloured cloth are tied to its lowest branches, faded by many seasons: prayers for rain, and for safe roads.",
        "One strip is new, still bright crimson. The knot is a herder's knot.",
      ],
    },
    {
      id: "ridge-cairn",
      x: 81.5,
      y: 25.5,
      radius: 2.4,
      prompt: "Look out from the cairn",
      title: "The Herders' Cairn",
      lines: [
        "A herders' cairn, stones piled to mark the way over the ridge.",
        "Far off along the ridge stands the Forgotten Watchtower. For a moment, a light flickers in its upper window.",
      ],
    },
  ],
  exits: [
    { name: "road-to-village", x: 16.5, y: 80, width: 4, height: 3.5, toMap: "highland-village-3d", toSpawn: "from-wilderness" },
    // The goat track up the ridge to the Watchtower.
    { name: "ridge-track", x: 77, y: 20, width: 4, height: 3, toMap: "forgotten-watchtower-3d", toSpawn: "from-wilderness" },
  ],
  landmarks: [{ kind: "watchtower-ruin", x: 128, y: -24 }],
};
