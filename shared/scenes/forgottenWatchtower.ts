// The Forgotten Watchtower in the present: an ash ruin on the ridge north-
// east of the wilderness (Art Bible §7.1: the first ash ruin). A broken
// round tower of banded stone inside the remains of its outer wall; a stair
// beneath the tower leads down to the sanctum (a private instance, see
// watchtowerSanctum.ts). The air here is wrong: dust that won't settle, a
// bird that won't fall, footprints that stop.
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

import { fbm, lerp, smoothstep } from "./noise.js";
import type { Requirement } from "../requirements.js";
import type { PropPlacement, SceneLayout } from "./sceneMap.js";

const SIZE = 72;
export const TOWER = { x: 36, y: 28 };
export const COURT = { x: 36, y: 36 };
const CENTRE = { x: 36, y: 40 };
const BOUNDARY = 30;

// The herders are here on their way home, after the crossing back.
const HOMEWARD: Requirement = { allOf: [{ quest: "home-through-time", atOrAfter: "the-elder" }, { quest: "home-through-time", completed: false }] };

const dist = (x: number, y: number, p: { x: number; y: number }) => Math.hypot(x - p.x, y - p.y);

export function terrainHeight(x: number, y: number): number {
  // The ridge-top: rising to the north, broken by rock.
  let h = 2.0 * (fbm(x * 0.04 + 51, y * 0.04 + 23) - 0.5) + Math.max(0, 46 - y) * 0.09;
  // The courtyard and tower stand on a levelled platform.
  h = lerp(Math.max(0, 46 - COURT.y) * 0.09, h, smoothstep(13, 18, dist(x, y, COURT)));
  const out = Math.max(0, dist(x, y, CENTRE) - BOUNDARY + 2);
  h += 18 * smoothstep(0, 30, out) * (0.6 + fbm(x * 0.03 + 9, y * 0.03 + 2)) + out * 0.15;
  h += Math.max(0, dist(x, y, CENTRE) - 100) * 0.5;
  return h;
}

const props: PropPlacement[] = [
  // Fallen ash-stone blocks from the tower and the outer wall.
  { kind: "boulder", x: 46, y: 22, scale: 0.8 }, { kind: "boulder", x: 25, y: 26, scale: 0.7 },
  { kind: "rock", x: 42, y: 31 }, { kind: "rock", x: 30, y: 33, scale: 1.2 }, { kind: "rock", x: 44, y: 40, scale: 0.9 },
  { kind: "rock", x: 27, y: 41 }, { kind: "rock", x: 49, y: 35, scale: 1.1 }, { kind: "rock", x: 22, y: 34, scale: 0.8 },
  // Two carved stones at the old gate, thread-script worn almost away.
  { kind: "stele", x: 33, y: 50, rotation: 0.1 }, { kind: "stele", x: 39, y: 50, rotation: -0.1 },
  // A few acacias clinging to the ridge.
  { kind: "acacia", x: 18, y: 50, scale: 0.9 }, { kind: "acacia", x: 54, y: 48, scale: 1.0 }, { kind: "acacia", x: 50, y: 60, scale: 0.8 },
  // The herders' things, set down neatly: they meant to come back.
  { kind: "basket", x: 38.5, y: 44.2 }, { kind: "pot", x: 37.6, y: 44.8, scale: 0.8 }, { kind: "bucket", x: 33.6, y: 45 },
];

export const FORGOTTEN_WATCHTOWER: SceneLayout = {
  id: "forgotten-watchtower",
  displayName: "The Forgotten Watchtower",
  width: SIZE,
  height: SIZE,
  terrainHeight,
  isBoundary: (x, y) => dist(x, y, CENTRE) > BOUNDARY,
  buildings: [
    // The tower: a broken crown of banded stone, its doorway facing the court.
    { id: "watchtower", style: "ruin", x: TOWER.x, y: TOWER.y, radius: 6.2, wall: 1.3, doorAngle: Math.PI / 2, doorWidth: 2.2, wallHeight: 13, roofHeight: 0, floor: 0 },
    // The outer wall, mostly fallen, open to the south.
    { id: "bailey", style: "ruin", x: COURT.x, y: COURT.y - 2, radius: 15.5, wall: 0.9, doorAngle: Math.PI / 2, doorWidth: 6, wallHeight: 2.4, roofHeight: 0, floor: 0 },
  ],
  props,
  plazas: [{ surface: "earth", x: COURT.x, y: COURT.y + 2, radius: 9 }],
  paths: [
    { surface: "earth", width: 2.4, points: [{ x: 34, y: 66 }, { x: 35, y: 58 }, { x: 36, y: 50 }, { x: 36, y: 42 }] },
  ],
  spawns: {
    default: { x: 35, y: 58 },
    "from-wilderness": { x: 35, y: 58 },
    // Coming back up the stair from the sanctum: just inside the tower door.
    "from-sanctum": { x: 36, y: 31.5 },
  },
  // The herders, back in their own time, catching their breath in the
  // court before the walk home (seen only by whoever brought them).
  markers: [
    { name: "herder-gemechu", type: "npc", x: 34.6, y: 36.4, properties: { displayName: "Gemechu the Herder", role: "herder", requires: HOMEWARD } },
    { name: "herder-ayantu", type: "npc", x: 37.6, y: 36.8, properties: { displayName: "Ayantu the Herder", role: "herder-woman", requires: HOMEWARD } },
    { name: "herder-dawit", type: "npc", x: 36.2, y: 38.4, properties: { displayName: "Dawit the Herder", role: "herder", requires: HOMEWARD } },
  ],
  exits: [
    { name: "ridge-path-down", x: 32, y: 63.5, width: 5, height: 3.5, toMap: "highland-wilderness-3d", toSpawn: "from-watchtower" },
    // The stair down to the sanctum: a private instance, open to those the
    // story has brought here (and members of their party).
    {
      name: "sanctum-stair", x: 35, y: 26, width: 2, height: 2, toMap: "watchtower-sanctum", toSpawn: "from-tower",
      requires: { quest: "the-herders-trail", atOrAfter: "confront-guardian" }, helpers: true,
      lockedText: "Cold air hums up the stair, and your feet will not take you down. Not yet.",
    },
  ],
  interactions: [
    { id: "herder-gemechu", x: 34.6, y: 37.8, radius: 1.8, prompt: "Speak with Gemechu", title: "Gemechu the Herder", lines: ["\"The tower's a ruin. It was whole this morning. I'll not think about it. Home, first.\""], requires: HOMEWARD },
    { id: "herder-ayantu", x: 37.8, y: 38.2, radius: 1.8, prompt: "Speak with Ayantu", title: "Ayantu the Herder", lines: ["\"Go ahead to the Elder. We'll be right behind you. Slowly.\""], requires: HOMEWARD },
    { id: "herder-dawit", x: 36.2, y: 39.8, radius: 1.8, prompt: "Speak with Dawit", title: "Dawit the Herder", lines: ["\"Everything's so old. Even the stones look tired.\""], requires: HOMEWARD },
    {
      id: "still-dust", x: 36, y: 35, radius: 2.4, prompt: "Look at the doorway", title: "The Doorway",
      lines: ["Dust hangs in the doorway, perfectly still."],
    },
    {
      id: "frozen-bird", x: 28.5, y: 33, radius: 2.4, prompt: "Look up at the wall", title: "The Broken Wall",
      lines: ["A swift hangs in the air above the wall, wings spread. It does not move."],
    },
    {
      id: "herders-song", x: 44, y: 39, radius: 2.6, prompt: "Listen", title: "A Song",
      lines: ["A herding song, faint, from nowhere. It stops mid-line and begins again."],
    },
    {
      id: "ending-footprints", x: 36, y: 30.5, radius: 2.0, prompt: "Follow the footprints", title: "Footprints",
      lines: ["Footprints cross the courtyard and stop, mid-stride, at the head of the stair."],
    },
  ],
  lighting: "day",
  features: [
    { kind: "tower-light", x: TOWER.x, y: TOWER.y - 4, height: 10.5, size: 1.2 },
    { kind: "frozen-dust", x: 36, y: 34.3, height: 1.2, size: 2.2 },
    { kind: "frozen-bird", x: 28.5, y: 32, height: 3.4, rotation: 0.6 },
    { kind: "footprints", x: 36, y: 30.6, from: { x: 35, y: 52 } },
    { kind: "gateway-shimmer", x: 36, y: 27, size: 1.6 },
  ],
};
