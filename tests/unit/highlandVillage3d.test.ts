// The 3D Highland Village map: the server builds it from the shared layout,
// it is fully walkable where it should be, and the Elder's Hall can be
// entered through its doorway (and nowhere else).

import assert from "node:assert/strict";
import { test } from "node:test";
import { loadMap } from "../../apps/server/src/maps/mapRepository.ts";
import { collisionFingerprint, isBlocked } from "../../shared/maps/collision.ts";
import { HALL_FLOOR, HIGHLAND_VILLAGE, PLAZA_LEVEL, terrainHeight } from "../../shared/scenes/highlandVillage.ts";
import { buildSceneWorldMap } from "../../shared/scenes/sceneMap.ts";
import { reachableFrom } from "../support/reachability.ts";

const { world, fingerprint } = loadMap("highland-village-3d");
const hall = HIGHLAND_VILLAGE.buildings.find((b) => b.id === "elders-hall")!;
const fromSpawn = reachableFrom(world, world.spawns.default);

test("the client builds exactly the collision the server uses", () => {
  assert.equal(collisionFingerprint(buildSceneWorldMap(HIGHLAND_VILLAGE).collision), fingerprint);
});

test("the spawn is walkable", () => {
  assert.equal(isBlocked(world.collision, world.spawns.default.x, world.spawns.default.y), false);
});

test("the Elder's Hall walls block, its doorway doesn't, and its interior is reachable from the spawn", () => {
  const atAngle = (a: number, r: number) => ({ x: hall.x + Math.cos(a) * r, y: hall.y + Math.sin(a) * r });
  const midWall = hall.radius - hall.wall / 2;
  for (const a of [0, Math.PI / 4, Math.PI, -Math.PI / 2, Math.PI / 2 + 0.6]) {
    const p = atAngle(a, midWall);
    assert.equal(isBlocked(world.collision, p.x, p.y), true, `wall at angle ${a.toFixed(2)}`);
  }
  const door = atAngle(hall.doorAngle, midWall);
  assert.equal(isBlocked(world.collision, door.x, door.y), false, "doorway");
  assert.ok(fromSpawn.point({ x: hall.x + 2, y: hall.y }), "interior can be reached");
});

test("every NPC and interaction point can be reached", () => {
  for (const interaction of HIGHLAND_VILLAGE.interactions) assert.ok(fromSpawn.point(interaction), interaction.id);
  for (const marker of world.markers.filter((m) => m.type === "npc")) {
    // Phased NPCs (seen only by some characters) block nobody.
    assert.equal(isBlocked(world.collision, marker.x, marker.y), !marker.properties.requires, `${marker.name} blocks like a person (unless phased)`);
    assert.ok(fromSpawn.point({ x: marker.x, y: marker.y + 0.8 }), `${marker.name} can be approached`);
  }
});

test("players can't leave the village bowl", () => {
  assert.equal(fromSpawn.point({ x: 2, y: 2 }), false);
  assert.equal(fromSpawn.point({ x: 40, y: 79 }), false);
});

test("the plaza and the hall floor are flat; the hills rise beyond", () => {
  assert.ok(Math.abs(terrainHeight(40, 44) - PLAZA_LEVEL) < 1e-9);
  assert.ok(Math.abs(terrainHeight(41, 46) - PLAZA_LEVEL) < 1e-9);
  assert.ok(Math.abs(terrainHeight(hall.x + 2, hall.y - 1) - HALL_FLOOR) < 1e-9);
  assert.ok(terrainHeight(40, 120) > 15, "hills beyond the village");
});
