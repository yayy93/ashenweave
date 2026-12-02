// Sanity checks on the first real map, so edits in Tiled can't silently
// trap players or cut off the watchtower.

import assert from "node:assert/strict";
import { test } from "node:test";
import { loadMap } from "../../apps/server/src/maps/mapRepository.ts";
import { isBlocked } from "../../shared/maps/collision.ts";
import { isOpenExit } from "../../shared/maps/exits.ts";
import { MAPS, REGIONS, KINGDOMS, type MapId } from "../../shared/regions.ts";
import { reachableFrom } from "../support/reachability.ts";

const { world } = loadMap("watchtower-outskirts");

const fromSpawn = reachableFrom(world, world.spawns.default);
const canReach = fromSpawn.point;

test("every spawn point is walkable and connected to the village", () => {
  for (const [name, spawn] of Object.entries(world.spawns)) {
    assert.equal(isBlocked(world.collision, spawn.x, spawn.y), false, `spawn ${name} is blocked`);
    assert.ok(canReach(spawn), `spawn ${name} can't be reached from the default spawn`);
  }
});

test("the watchtower, NPC spots and gathering places can be reached on foot", () => {
  for (const marker of world.markers) {
    if (marker.type === "point-of-interest" && marker.name === "mountain-pass") continue; // seen, not reached: the pass is blocked
    assert.ok(canReach(marker), `${marker.type} "${marker.name}" can't be reached`);
  }
});

test("the closed mountain pass and eastern road really are closed", () => {
  const closed = world.exits.filter((e) => !isOpenExit(e)).map((e) => e.name);
  assert.deepEqual(closed.sort(), ["eastern-road", "mountain-pass"]);
  for (const exit of world.exits.filter((e) => !isOpenExit(e))) {
    assert.ok(!fromSpawn.rect(exit), `closed exit ${exit.name} is reachable`);
  }
});

test("the southern road and the watchtower's doorway are open and reachable", () => {
  const open = world.exits.filter(isOpenExit);
  assert.deepEqual(open.map((e) => `${e.name}->${e.toMap}`).sort(), ["southern-road->highland-wilderness", "watchtower-door->watchtower-dungeon"]);
  for (const exit of open) assert.ok(fromSpawn.rect(exit), `open exit ${exit.name} can't be reached`);
});

test("obstacles have collision: you can't walk through the watchtower or the elder's hall", () => {
  assert.equal(isBlocked(world.collision, 52, 11.9), true);
  assert.equal(isBlocked(world.collision, 16, 24.5), true);
  assert.equal(isBlocked(world.collision, 16, 30.6), true); // the well
});

test("every registered map loads and belongs to a known region and kingdom", () => {
  for (const id of Object.keys(MAPS) as MapId[]) {
    const region = REGIONS[MAPS[id].regionId];
    assert.ok(region, `${id}: unknown region`);
    assert.ok(KINGDOMS[region.kingdomId], `${id}: unknown kingdom`);
    assert.ok(loadMap(id).world.width > 0);
  }
});
