// The connected maps of the first region: every link works, nobody can be
// trapped, and each location exists where shared/regions.ts says it is.

import assert from "node:assert/strict";
import { test } from "node:test";
import { loadMap } from "../../apps/server/src/maps/mapRepository.ts";
import { isBlocked } from "../../shared/maps/collision.ts";
import { arrivalSpawn, isOpenExit, linkProblems, openExitAt } from "../../shared/maps/exits.ts";
import type { WorldMap } from "../../shared/maps/WorldMap.ts";
import { LOCATIONS, locationAt, MAPS, type MapId } from "../../shared/regions.ts";
import { reachableFrom } from "../support/reachability.ts";

const ids = Object.keys(MAPS) as MapId[];
const worlds = Object.fromEntries(ids.map((id) => [id, loadMap(id).world])) as Record<MapId, WorldMap>;

test("every open exit leads to a known map and spawn, outside any exit there", () => {
  assert.deepEqual(linkProblems(worlds), []);
});

test("broken links are reported", () => {
  const base = worlds["travel-test-west"];
  const exit = { name: "gate", x: 0, y: 0, width: 1, height: 1 };
  const world = (exits: WorldMap["exits"], spawns = base.spawns): WorldMap => ({ ...base, exits, spawns });
  assert.deepEqual(linkProblems({ a: world([{ ...exit, toMap: "nowhere" }]) }), ['a: exit "gate" leads to unknown map "nowhere"']);
  assert.deepEqual(linkProblems({ a: world([{ ...exit, toMap: "a", toSpawn: "missing" }]) }), ['a: exit "gate" leads to missing spawn "missing" on a']);
  assert.deepEqual(
    linkProblems({ a: world([{ ...exit, toMap: "a", toSpawn: "default" }], { default: { x: 0.5, y: 0.5 } }) }),
    ['a: exit "gate" arrives inside exit "gate" on a'],
  );
});

test("in the first region, every spawn is walkable and every open exit can be reached from it", () => {
  for (const id of ids.filter((id) => MAPS[id].regionId === "watchtower-highlands")) {
    const world = worlds[id];
    for (const [name, spawn] of Object.entries(world.spawns)) {
      assert.equal(isBlocked(world.collision, spawn.x, spawn.y), false, `${id}: spawn ${name} is blocked`);
      const reachable = reachableFrom(world, spawn);
      for (const exit of world.exits.filter(isOpenExit)) {
        assert.ok(reachable.rect(exit), `${id}: exit ${exit.name} can't be reached from spawn ${name}`);
      }
    }
  }
});

test("the four locations of the first region are connected in both directions", () => {
  const links = ids.flatMap((id) => worlds[id].exits.filter(isOpenExit).map((exit) => `${id} -> ${exit.toMap}`));
  for (const [a, b] of [["watchtower-outskirts", "highland-wilderness"], ["watchtower-outskirts", "watchtower-dungeon"]]) {
    assert.ok(links.includes(`${a} -> ${b}`), `no way from ${a} to ${b}`);
    assert.ok(links.includes(`${b} -> ${a}`), `no way back from ${b} to ${a}`);
  }
});

test("every location's area exists on its map", () => {
  for (const location of Object.values(LOCATIONS)) {
    if (!("area" in location)) continue;
    assert.ok(worlds[location.mapId].areas.some((a) => a.name === location.area), `${location.id}: no area "${location.area}" on ${location.mapId}`);
  }
});

test("locations are found from positions", () => {
  const outskirts = worlds["watchtower-outskirts"];
  assert.equal(locationAt("watchtower-outskirts", outskirts, outskirts.spawns.default)?.id, "highland-village");
  assert.equal(locationAt("watchtower-outskirts", outskirts, outskirts.spawns["watchtower-door"])?.id, "forgotten-watchtower");
  assert.equal(locationAt("watchtower-outskirts", outskirts, { x: 32, y: 26 }), undefined); // the road between them
  assert.equal(locationAt("highland-wilderness", worlds["highland-wilderness"], { x: 20, y: 20 })?.id, "highland-wilderness");
  assert.equal(locationAt("watchtower-dungeon", worlds["watchtower-dungeon"], { x: 12, y: 16 })?.id, "watchtower-dungeon");
  assert.equal(locationAt("legacy-frontier", worlds["legacy-frontier"], { x: 8, y: 8 }), undefined);
});

test("the tower doorway is where a player walking up to the tower stops", () => {
  const outskirts = worlds["watchtower-outskirts"];
  // Walking north up the road, the tower's collision stops a player at
  // about y 12.38 (its edge is at 12.34): that must be inside the doorway.
  const door = openExitAt(outskirts, { x: 52, y: 12.38 });
  assert.equal(door?.name, "watchtower-door");
  assert.equal(arrivalSpawn(door!), "entrance");
  // Approaching at an angle slides a player along the curved base; a browser
  // test once ended up here, just outside a narrower doorway.
  assert.equal(openExitAt(outskirts, { x: 51.235, y: 12.294 })?.name, "watchtower-door");
});
