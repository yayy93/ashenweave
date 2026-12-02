// The Watchtower in the Age of the Loom-Wardens (Chapter 1, part 2): the
// same ridge-top as the present ruin (forgottenWatchtower.ts), on the eve of
// the Fracturing. The tower stands whole, its curtain wall manned, banners
// up, braziers lit; the loom-hall beneath it is where travellers from the
// present arrive, through the seam the cracked Time Ring steadies.
// Landmarks keep their present positions: the tower, the court, the gate
// stones, the herders' resting place.
// A private copy per party (instanced): the herders' rescue is a story
// encounter. Compact by design: the wardens keep travellers inside the wall.
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

import { COURT, TOWER, terrainHeight } from "./forgottenWatchtower.js";
import type { Requirement } from "../requirements.js";
import type { PropPlacement, SceneLayout } from "./sceneMap.js";

const SIZE = 72;
// Inside the curtain wall only (the present boundary is the wider ridge).
const BAILEY = { x: COURT.x, y: COURT.y - 2 };
const BOUNDARY = 14.5;
// The east yard by the curtain wall, where the cloth is already thin.
export const BREACH = { x: 48.5, y: 35 };

// The herders are in this age until they set off home with you.
const HERDERS_HERE: Requirement = { not: { quest: "home-through-time", atOrAfter: "lead-them-home" } };

const dist = (x: number, y: number, p: { x: number; y: number }) => Math.hypot(x - p.x, y - p.y);

const props: PropPlacement[] = [
  // The gate stones, new-cut, thread-script sharp.
  { kind: "stele", x: 33, y: 50, rotation: 0.1 }, { kind: "stele", x: 39, y: 50, rotation: -0.1 },
  // Banners at the gate and the tower door.
  { kind: "banner", x: 31.6, y: 49 }, { kind: "banner", x: 40.4, y: 49 },
  { kind: "banner", x: 33.4, y: 34.6 }, { kind: "banner", x: 38.6, y: 34.6 },
  // The wardens' yard: a well, water, stores.
  { kind: "well", x: 44, y: 43 },
  { kind: "barrel", x: 46.4, y: 40.2, scale: 0.8 }, { kind: "crate", x: 47.2, y: 41.6 }, { kind: "crate", x: 46.6, y: 42.4, rotation: 0.4 },
  { kind: "firewood", x: 25.5, y: 37.5, rotation: 1.2 },
  // The herders' resting place by the west wall (where, in the present,
  // their things still lie): a fire, their baskets, a pot.
  { kind: "firepit", x: 30, y: 44 },
  { kind: "basket", x: 32.4, y: 45.4 }, { kind: "pot", x: 31.6, y: 46.0, scale: 0.8 }, { kind: "bucket", x: 28.4, y: 46.2 },
  { kind: "bench", x: 27.4, y: 42.8, rotation: 1.3 },
  // The loom-keeper's frame under the tower's lee: stools and baskets of thread.
  { kind: "stool", x: 41.6, y: 33.4 }, { kind: "basket", x: 43.0, y: 33.0 }, { kind: "bowl", x: 42.4, y: 32.4 },
  // The east breach: tumbled stone, the guards' barricade.
  { kind: "rock", x: 49.2, y: 30.6, scale: 1.1 }, { kind: "rock", x: 48.4, y: 40.4 },
  // Lanterns along the court.
  { kind: "lantern", x: 34, y: 40 }, { kind: "lantern", x: 38, y: 40 },
];

export const LOOM_WARDENS_WATCHTOWER: SceneLayout = {
  id: "loom-wardens-watchtower",
  displayName: "The Watchtower, in the Age of the Loom-Wardens",
  width: SIZE,
  height: SIZE,
  terrainHeight,
  isBoundary: (x, y) => dist(x, y, BAILEY) > BOUNDARY,
  buildings: [
    // The tower whole: banded ash-stone, crenellated, its door to the court.
    { id: "watchtower", style: "tower", x: TOWER.x, y: TOWER.y, radius: 6.2, wall: 1.3, doorAngle: Math.PI / 2, doorWidth: 2.2, wallHeight: 11, roofHeight: 0, floor: 0 },
    // The curtain wall, standing, with its gate to the south.
    { id: "bailey", style: "tower", x: COURT.x, y: COURT.y - 2, radius: 15.5, wall: 0.9, doorAngle: Math.PI / 2, doorWidth: 4, wallHeight: 3.4, roofHeight: 0, floor: 0 },
  ],
  props,
  plazas: [{ surface: "cobble", x: COURT.x, y: COURT.y + 2, radius: 8 }],
  paths: [
    { surface: "cobble", width: 2.4, points: [{ x: 36, y: 48 }, { x: 36, y: 40 }, { x: 36, y: 34 }] },
    { surface: "earth", width: 1.6, points: [{ x: 36, y: 41 }, { x: 43, y: 38 }, { x: 48, y: 35 }] },
  ],
  spawns: {
    // Up the stair from the loom-hall, just inside the tower door.
    default: { x: 36, y: 31.5 },
    "from-present": { x: 36, y: 31.5 },
  },
  markers: [
    { name: "warden-amare", type: "npc", x: 37.8, y: 37.2, properties: { displayName: "Warden Amare", role: "loom-warden" } },
    { name: "loom-keeper-makeda", type: "npc", x: 42.2, y: 34.2, properties: { displayName: "Loom-Keeper Makeda", role: "weaver" } },
    { name: "guard-selam", type: "npc", x: 34.3, y: 46.6, properties: { displayName: "Gate-Guard Selam", role: "warden-guard" } },
    // The herders, until they are home (then this age is quieter for you).
    {
      name: "herder-gemechu", type: "npc", x: 29.4, y: 42.2,
      properties: { displayName: "Gemechu the Herder", role: "herder", requires: HERDERS_HERE },
    },
    {
      name: "herder-ayantu", type: "npc", x: 31.8, y: 42.6,
      properties: { displayName: "Ayantu the Herder", role: "herder-woman", requires: HERDERS_HERE },
    },
    // The youngest, gone after a goat to the breach: found there.
    {
      name: "herder-dawit", type: "npc", x: 49.4, y: 35.4,
      properties: {
        displayName: "Dawit the Herder", role: "herder",
        requires: { allOf: [{ quest: "the-lost-herders", atOrAfter: "find-dawit" }, HERDERS_HERE] },
      },
    },
    // What comes through the thin place at the breach: hyenas, frayed at
    // the edges, as if half-woven. They wake for whoever is looking for Dawit.
    { name: "frayed-1", type: "enemy-spawn", x: 47.5, y: 31.2, properties: { enemy: "frayed-hyena", spawnForQuest: "the-lost-herders", spawnForStep: "drive-off-frayed" } },
    { name: "frayed-2", type: "enemy-spawn", x: 49.0, y: 37.6, properties: { enemy: "frayed-hyena", spawnForQuest: "the-lost-herders", spawnForStep: "drive-off-frayed" } },
    { name: "frayed-3", type: "enemy-spawn", x: 46.0, y: 39.0, properties: { enemy: "frayed-hyena", spawnForQuest: "the-lost-herders", spawnForStep: "drive-off-frayed" } },
  ],
  exits: [
    // Back down the stair and through the seam, into the present (the
    // present sanctum is a private copy too, so travellers come up into
    // the ruin's doorway instead).
    { name: "seam-home", x: 35, y: 26, width: 2, height: 2, toMap: "forgotten-watchtower-3d", toSpawn: "from-sanctum" },
  ],
  interactions: [
    // The people (talk prompts; what they say comes from the quests).
    { id: "warden-amare", x: 37.8, y: 38.6, radius: 2.2, prompt: "Speak with Warden Amare", title: "Warden Amare", lines: ["\"Travellers from after are still travellers. Keep inside the wall.\""] },
    { id: "loom-keeper-makeda", x: 41.6, y: 35.4, radius: 2.0, prompt: "Speak with Loom-Keeper Makeda", title: "Loom-Keeper Makeda", lines: ["\"Mind the thread. Every colour is a day, and I've only so many days spun.\""] },
    { id: "guard-selam", x: 35.0, y: 45.6, radius: 2.0, prompt: "Speak with Gate-Guard Selam", title: "Gate-Guard Selam", lines: ["\"Captain's orders: nobody out past the gate. Not since the cloth went thin.\""] },
    {
      id: "herder-gemechu", x: 28.8, y: 42.9, radius: 1.8, prompt: "Speak with Gemechu", title: "Gemechu the Herder",
      lines: ["\"We'll go when you say. Not before. I've had enough of lights.\""], requires: HERDERS_HERE,
    },
    {
      id: "herder-ayantu", x: 32.0, y: 43.8, radius: 1.8, prompt: "Speak with Ayantu", title: "Ayantu the Herder",
      lines: ["\"Three days, they say. It was one afternoon. I counted the songs.\""], requires: HERDERS_HERE,
    },
    {
      id: "herder-dawit", x: 48.6, y: 35.8, radius: 1.8, prompt: "Speak with Dawit", title: "Dawit the Herder",
      lines: ["\"I'm not going near that wall again.\""], requires: { allOf: [{ quest: "the-lost-herders", atOrAfter: "find-dawit" }, HERDERS_HERE] },
    },
    {
      id: "past-gate", x: 36, y: 47.8, radius: 2.2, prompt: "Look out through the gate", title: "The Gate",
      lines: [
        "Beyond the gate the ridge runs down into grey, as if the world past the walls has not been woven yet.",
        "\"Not that way, traveller,\" says the gate-guard. \"Out there the cloth is thin. Even we don't go.\"",
      ],
    },
    {
      id: "warning-loom", x: 41, y: 32.6, radius: 2.2, prompt: "Look at the loom", title: "The Pattern Loom",
      lines: ["A loom taller than a man, strung with pale thread. The pattern on it is unfinished: near the top, the threads are drawn so tight they have begun to fray."],
    },
    {
      id: "breach", x: BREACH.x - 1.2, y: BREACH.y - 2.2, radius: 2.2, prompt: "Look at the east wall", title: "The East Wall",
      lines: ["The wall here has not fallen. It has come undone, stone by stone, like a hem unravelling. Through the gap the air shimmers."],
    },
    {
      id: "warden-stair", x: 36, y: 29.2, radius: 1.8, prompt: "Look down the stair", title: "The Stair",
      lines: ["The stair winds down to the loom-hall, where the seam hangs: the way back to your own time."],
    },
  ],
  lighting: "past",
  features: [
    // The beacon on the tower top, lit.
    { kind: "brazier", x: TOWER.x, y: TOWER.y, height: 11.2, size: 1.4 },
    { kind: "brazier", x: 33.2, y: 36, height: 0, size: 0.6 },
    { kind: "brazier", x: 38.8, y: 36, height: 0, size: 0.6 },
    // Motes of thread-light drifting in the warm air.
    { kind: "light-motes", x: COURT.x, y: COURT.y + 2, size: 14 },
    // The seam at the foot of the stair, faint from up here.
    { kind: "gateway-shimmer", x: 36, y: 27, size: 1.4 },
    // The thin place at the breach.
    { kind: "frozen-dust", x: BREACH.x + 1.6, y: BREACH.y, height: 1.4, size: 2.4 },
  ],
};
