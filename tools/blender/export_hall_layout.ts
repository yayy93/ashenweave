// Writes what tools/blender/elders_hall.py needs from the shared layout
// (dimensions, porch, steps, furnishings) to tools/blender/build/, so the
// model and the game's collision come from the same numbers.
//   apps/server/node_modules/.bin/tsx tools/blender/export_hall_layout.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { HIGHLAND_VILLAGE } from "../../shared/scenes/highlandVillage.ts";
import { porchPosts } from "../../shared/scenes/sceneMap.ts";

const hall = HIGHLAND_VILLAGE.buildings.find((b) => b.id === "elders-hall")!;
const ground = (x: number, y: number) => HIGHLAND_VILLAGE.terrainHeight(x, y);
const local = (p: { x: number; y: number }) => ({ x: p.x - hall.x, y: p.y - hall.y });
const out = { x: Math.cos(hall.doorAngle), y: Math.sin(hall.doorAngle) };
const front = (r: number) => ({ x: hall.x + out.x * r, y: hall.y + out.y * r });

const layout = {
  radius: hall.radius,
  wall: hall.wall,
  wallHeight: hall.wallHeight,
  roofHeight: hall.roofHeight,
  floor: hall.floor,
  doorWidth: hall.doorWidth,
  doorHeight: 2.15,
  poleRadius: 0.22,
  porchPosts: porchPosts(hall).map((p) => ({ ...local(p), ground: ground(p.x, p.y) })),
  // Ground level in front of the steps, and along the wall's foot (the
  // wall's base must reach below it all round).
  stepsGround: ground(front(hall.radius + 2.6).x, front(hall.radius + 2.6).y),
  lowestWallGround: Math.min(...Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    return ground(hall.x + Math.cos(a) * (hall.radius + 0.2), hall.y + Math.sin(a) * (hall.radius + 0.2));
  })),
  furnishings: hall.furnishings ?? [],
};

const target = join(dirname(fileURLToPath(import.meta.url)), "build", "elders_hall_layout.json");
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, JSON.stringify(layout, null, 2));
console.log(`Wrote ${target}`);
