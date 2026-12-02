// The Highland Village, first 3D map (art/reference/ash_village_visual_target.png
// is its visual target). Composition, as in the reference: the Elder's Hall
// on a low rise north of a cobbled plaza with the well at its centre, market
// stalls to the east, the storyteller's fire to the west, teff fields fenced
// to the south-east, and a road climbing north-east toward the hills.
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

import { fbm, lerp, smoothstep } from "./noise.js";
import { beforeSeat, HALL_FURNISHINGS } from "./eldersHall.js";
import type { Requirement } from "../requirements.js";
import type { SceneLayout } from "./sceneMap.js";

const SIZE = 80;
const PLAZA = { x: 40, y: 44, radius: 9 };
const HALL = { x: 40, y: 30, radius: 5.6 };
const CENTRE = { x: 40, y: 42 };
// Players stay within this distance of the centre: beyond it the ground
// rises into hills.
const BOUNDARY = 36;
// The herders are home (Home Through Time done).
const HOME: Requirement = { quest: "home-through-time", completed: true };

export const PLAZA_LEVEL = 0;
export const HALL_FLOOR = 0.9;

const dist = (x: number, y: number, p: { x: number; y: number }) => Math.hypot(x - p.x, y - p.y);

function rolling(x: number, y: number): number {
  return 1.3 * (fbm(x * 0.035 + 11, y * 0.035 + 5) - 0.5) + 0.3 * (fbm(x * 0.13 + 7, y * 0.13 + 3) - 0.5);
}

// Ground height in metres anywhere, including far outside the walkable area
// (the client draws hills and mountains from it).
export function terrainHeight(x: number, y: number): number {
  let h = rolling(x, y);
  // A gentle rise northward, toward the hall and the hills behind it.
  h += Math.max(0, 44 - y) * 0.035;
  h = lerp(PLAZA_LEVEL, h, smoothstep(8, 13, dist(x, y, PLAZA)));
  h = lerp(HALL_FLOOR, h, smoothstep(6.4, 10.5, dist(x, y, HALL)));
  // Hills ringing the village, then mountains in the distance.
  const out = Math.max(0, dist(x, y, CENTRE) - BOUNDARY + 2);
  h += 22 * smoothstep(0, 40, out) * (0.6 + fbm(x * 0.03, y * 0.03)) + out * 0.12;
  const far = Math.max(0, dist(x, y, CENTRE) - 110);
  h += far * 0.55 * (0.4 + fbm(x * 0.01 + 3, y * 0.01 + 9));
  return h;
}

export const HIGHLAND_VILLAGE: SceneLayout = {
  id: "highland-village",
  displayName: "Highland Village",
  width: SIZE,
  height: SIZE,
  terrainHeight,
  isBoundary: (x, y) => dist(x, y, CENTRE) > BOUNDARY,
  buildings: [
    { id: "elders-hall", style: "hall", x: HALL.x, y: HALL.y, radius: HALL.radius, wall: 0.6, doorAngle: Math.PI / 2, doorWidth: 1.9, wallHeight: 3.0, roofHeight: 4.6, floor: HALL_FLOOR, furnishings: HALL_FURNISHINGS },
    { id: "house-west", style: "house", x: 26, y: 36, radius: 3.6, wall: 0.5, doorAngle: Math.atan2(8, 14), doorWidth: 1.2, wallHeight: 2.4, roofHeight: 3.2, floor: 0 },
    { id: "house-east", style: "house", x: 55, y: 30, radius: 3.3, wall: 0.5, doorAngle: Math.atan2(14, -15), doorWidth: 1.2, wallHeight: 2.3, roofHeight: 3.0, floor: 0 },
    { id: "house-south-west", style: "house", x: 21, y: 49, radius: 3.2, wall: 0.5, doorAngle: Math.atan2(-3, 19), doorWidth: 1.2, wallHeight: 2.3, roofHeight: 3.0, floor: 0 },
  ],
  props: [
    { kind: "well", x: 40, y: 44 },
    { kind: "bucket", x: 41.9, y: 45.4 },
    { kind: "stall", x: 50.5, y: 41, rotation: -0.35 },
    { kind: "stall", x: 52.2, y: 46.6, rotation: -0.6 },
    { kind: "crate", x: 49.2, y: 43.9, rotation: 0.3 },
    { kind: "basket", x: 53.4, y: 43.6 },
    { kind: "basket", x: 48.6, y: 39.2 },
    { kind: "pot", x: 35.2, y: 35.9 },
    { kind: "pot", x: 36.0, y: 36.6, scale: 0.8 },
    { kind: "pot", x: 44.9, y: 35.9 },
    { kind: "banner", x: 37.0, y: 37.4 },
    { kind: "banner", x: 43.0, y: 37.4 },
    { kind: "firepit", x: 30, y: 49.5 },
    { kind: "bench", x: 27.4, y: 50.4, rotation: 1.25 },
    { kind: "bench", x: 30.3, y: 52.4, rotation: 0.05 },
    { kind: "stool", x: 32.6, y: 48.4 },
    { kind: "stele", x: 47.2, y: 52.2, rotation: 0.25 },
    { kind: "acacia", x: 31, y: 23, scale: 1.1 },
    { kind: "acacia", x: 50.5, y: 21.5, scale: 1.25 },
    { kind: "acacia", x: 19.5, y: 40.5, scale: 1.0 },
    { kind: "acacia", x: 59.5, y: 37.5, scale: 1.15 },
    { kind: "acacia", x: 26, y: 63, scale: 1.3 },
    { kind: "acacia", x: 63, y: 54, scale: 1.05 },
    { kind: "acacia", x: 15.5, y: 28, scale: 1.2 },
    { kind: "boulder", x: 46, y: 59, scale: 0.9, rotation: 0.6 },
    { kind: "boulder", x: 17.5, y: 58, scale: 0.75, rotation: 2.1 },
    { kind: "boulder", x: 60, y: 22, scale: 1.1, rotation: 4 },
    { kind: "rock", x: 44.5, y: 52.5, scale: 0.8 },
    { kind: "rock", x: 34.8, y: 56.2, scale: 1.1 },
    { kind: "rock", x: 24.5, y: 31.2, scale: 0.9 },
    { kind: "rock", x: 57.6, y: 44.2, scale: 0.7 },
    { kind: "stump", x: 22.5, y: 43.8 },
    // Teff field in the right foreground (as in the reference): fenced on its
    // north and west sides, with a gate gap.
    ...[0, 1, 2, 3, 4, 5].filter((i) => i !== 1).map((i) => ({ kind: "fence" as const, x: 51 + i * 2.5 + 1.25, y: 50, scale: 2.5 })),
    ...[0, 1, 2, 3].map((i) => ({ kind: "fence" as const, x: 51, y: 50 + i * 2.5 + 1.25, rotation: Math.PI / 2, scale: 2.5 })),
    // Small fenced gardens behind the houses.
    ...[0, 1, 2].map((i) => ({ kind: "fence" as const, x: 18.5 + i * 2.2 + 1.1, y: 31.2, scale: 2.2 })),
    ...[0, 1].map((i) => ({ kind: "fence" as const, x: 18.5, y: 31.2 + i * 2.2 + 1.1, rotation: Math.PI / 2, scale: 2.2 })),
    ...[0, 1, 2].map((i) => ({ kind: "fence" as const, x: 57.5 + i * 2.2 + 1.1, y: 25.2, scale: 2.2 })),
    // Village life: pottery, baskets, firewood, barrels, bowls of produce.
    { kind: "pot", x: 44.1, y: 36.4, scale: 1.1 }, { kind: "pot", x: 44.8, y: 37.2, scale: 0.75 }, { kind: "pot", x: 35.4, y: 37.2, scale: 1.2 },
    { kind: "basket", x: 34.6, y: 36.4 }, { kind: "lantern", x: 38.2, y: 37.1 }, { kind: "lantern", x: 41.8, y: 37.1 },
    { kind: "firewood", x: 31.2, y: 37.4, rotation: 0.5 }, { kind: "pot", x: 29.2, y: 39.1 }, { kind: "pot", x: 29.8, y: 39.7, scale: 0.8 },
    { kind: "barrel", x: 50.6, y: 33.6 }, { kind: "pot", x: 52.2, y: 33.9 }, { kind: "basket", x: 49.2, y: 34.4 },
    { kind: "firewood", x: 24.8, y: 45.4, rotation: 1.2 }, { kind: "pot", x: 25.3, y: 47.6 }, { kind: "basket", x: 24.4, y: 47.1 },
    { kind: "bowl", x: 49.8, y: 40.2 }, { kind: "bowl", x: 51.2, y: 40.7 }, { kind: "bowl", x: 51.6, y: 45.6 },
    { kind: "crate", x: 54.2, y: 45.2, rotation: -0.4 }, { kind: "crate", x: 54.6, y: 44.4, rotation: 0.2, scale: 0.8 }, { kind: "barrel", x: 54.6, y: 39.6 },
    { kind: "stool", x: 30.6, y: 41.4 }, { kind: "basket", x: 30.4, y: 40.2, scale: 0.8 }, { kind: "bowl", x: 32.6, y: 40.0 },
        { kind: "basket", x: 47.9, y: 47.4 }, { kind: "pot", x: 27.6, y: 52.8 }, { kind: "bucket", x: 33.0, y: 50.6 },
  ],
  plazas: [{ surface: "cobble", ...PLAZA }],
  fields: [{ x: 51.6, y: 50.6, width: 14.4, height: 9.4 }],
  landmarks: [{ kind: "watchtower-ruin", x: 104, y: -26 }],
  // The north-east road leaves for the Highland Wilderness.
  exits: [{ name: "road-to-wilderness", x: 62.5, y: 18.5, width: 5, height: 3.5, toMap: "highland-wilderness-3d", toSpawn: "from-village" }],
  paths: [
    { surface: "earth", width: 3.2, points: [{ x: 47, y: 40 }, { x: 55, y: 34.5 }, { x: 62, y: 27 }, { x: 70, y: 17 }, { x: 82, y: 4 }] },
    { surface: "earth", width: 3.0, points: [{ x: 40, y: 52 }, { x: 39, y: 62 }, { x: 38, y: 72 }, { x: 37, y: 84 }] },
    { surface: "earth", width: 1.8, points: [{ x: 32.5, y: 46.5 }, { x: 29.5, y: 48.2 }] },
    { surface: "earth", width: 1.6, points: [{ x: 32, y: 41 }, { x: 28.6, y: 38 }] },
    { surface: "earth", width: 1.6, points: [{ x: 47.5, y: 37.5 }, { x: 52.8, y: 32.5 }] },
    { surface: "earth", width: 1.5, points: [{ x: 31.6, y: 45.5 }, { x: 24, y: 48.6 }] },
  ],
  spawns: {
    default: { x: 40, y: 51 },
    // Arriving back from the wilderness, a little down the road.
    "from-wilderness": { x: 60.6, y: 28.5 },
  },
  markers: [
    { name: "elder-akilu", type: "npc", x: HALL.x + beforeSeat(0.75).x, y: HALL.y + beforeSeat(0.75).y, properties: { displayName: "Elder Akilu", role: "quest-giver" } },
    { name: "merchant-biftu", type: "npc", x: 51.6, y: 43.4, properties: { displayName: "Merchant Biftu", role: "trader" } },
    { name: "storyteller-wosen", type: "npc", x: 28.3, y: 48.3, properties: { displayName: "Storyteller Wosen", role: "lore" } },
    { name: "weaver-tsedey", type: "npc", x: 31.6, y: 40.6, properties: { displayName: "Tsedey the Weaver", role: "weaver" } },
    { name: "captain-dagmawi", type: "npc", x: 59.0, y: 33.6, properties: { displayName: "Captain Dagmawi", role: "guard-captain" } },
    { name: "scholar-saba", type: "npc", x: 46.0, y: 51.0, properties: { displayName: "Scholar Saba", role: "scholar" } },
    { name: "village-square", type: "gathering", x: 40, y: 44, properties: {} },
    // The herders, home (for whoever brought them home: phasing).
    { name: "herder-gemechu", type: "npc", x: 26.2, y: 47.4, properties: { displayName: "Gemechu the Herder", role: "herder", requires: HOME } },
    { name: "herder-ayantu", type: "npc", x: 28.6, y: 53.8, properties: { displayName: "Ayantu the Herder", role: "herder-woman", requires: HOME } },
    { name: "herder-dawit", type: "npc", x: 33.4, y: 50.8, properties: { displayName: "Dawit the Herder", role: "herder", requires: HOME } },
  ],
  interactions: [
    {
      id: "elder-akilu",
      // Standing before him, on the rug.
      x: HALL.x + beforeSeat(1.7).x,
      y: HALL.y + beforeSeat(1.7).y,
      radius: 2.2,
      prompt: "Speak with Elder Akilu",
      title: "Elder Akilu",
      lines: [
        "Welcome to the village, traveller. Few come up the old road these days.",
        "Light has been seen in the Forgotten Watchtower again — and the herders say the hyenas have grown bold.",
        "Rest here first. When you are ready, come back to me.",
      ],
    },
    {
      id: "merchant-biftu",
      x: 50.3,
      y: 44.3,
      radius: 2.2,
      prompt: "Speak with Merchant Biftu",
      title: "Merchant Biftu",
      lines: [
        "Spices from the lowlands, cloth from the river towns, honey from the hills.",
        "Look all you like, traveller. Trade will open when the caravans return.",
      ],
    },
    {
      id: "storyteller-wosen",
      x: 29.6,
      y: 47.5,
      radius: 2.2,
      prompt: "Sit with Storyteller Wosen",
      title: "Storyteller Wosen",
      lines: [
        "Sit, sit. The fire is warm and the stories are old.",
        "They say the ash-builders wove their towns from fire and stone, and the Loom remembers every thread.",
      ],
    },
    { id: "weaver-tsedey", x: 32.4, y: 41.8, radius: 2.0, prompt: "Speak with Tsedey", title: "Tsedey the Weaver", lines: ["\"Mind the threads.\""] },
    { id: "captain-dagmawi", x: 58.0, y: 34.6, radius: 2.0, prompt: "Speak with Captain Dagmawi", title: "Captain Dagmawi", lines: ["\"Keep your spear point up, traveller.\""] },
    { id: "scholar-saba", x: 45.4, y: 49.8, radius: 2.0, prompt: "Speak with Scholar Saba", title: "Scholar Saba", lines: ["\"You're standing in my light.\""] },
    { id: "herder-gemechu", x: 27.2, y: 48.0, radius: 1.8, prompt: "Speak with Gemechu", title: "Gemechu the Herder", lines: ["\"Biftu says our cheese spoiled. Three days! I'll hear about that cheese till I die.\"", "\"Thank you, traveller. We'd still be up there, singing to goats, if not for you.\""], requires: HOME },
    { id: "herder-ayantu", x: 28.9, y: 52.6, radius: 1.8, prompt: "Speak with Ayantu", title: "Ayantu the Herder", lines: ["\"Wosen wants the whole story for the fire. I've told it four times. It gets stranger every time, and it's all true.\""], requires: HOME },
    { id: "herder-dawit", x: 32.4, y: 50.6, radius: 1.8, prompt: "Speak with Dawit", title: "Dawit the Herder", lines: ["\"The black goat came home on her own, yesterday. Nobody knows how. I don't ask.\""], requires: HOME },
    {
      id: "elders-hall-door",
      x: 40,
      y: 35.9,
      radius: 1.4,
      prompt: "Enter the Elder's Hall",
      title: "The Elder's Hall",
      lines: ["The doorway is open. Walk inside."],
    },
  ],
};
