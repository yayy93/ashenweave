// The 3D Highland Wilderness, and the road between it and the village: both
// maps link to each other, every exit and arrival point can be reached, and
// the Elder's Hall furnishings block movement as the model shows.

import assert from "node:assert/strict";
import { test } from "node:test";
import { loadMap } from "../../apps/server/src/maps/mapRepository.ts";
import { collisionFingerprint, isBlocked } from "../../shared/maps/collision.ts";
import { linkProblems, openExitAt } from "../../shared/maps/exits.ts";
import { beforeSeat, HALL_FURNISHINGS } from "../../shared/scenes/eldersHall.ts";
import { HIGHLAND_VILLAGE } from "../../shared/scenes/highlandVillage.ts";
import { HIGHLAND_WILDERNESS } from "../../shared/scenes/highlandWilderness.ts";
import { buildingPoint, buildSceneWorldMap } from "../../shared/scenes/sceneMap.ts";
import { reachableFrom } from "../support/reachability.ts";

const village = loadMap("highland-village-3d");
const wilderness = loadMap("highland-wilderness-3d");

test("the client builds exactly the collision the server uses", () => {
  assert.equal(collisionFingerprint(buildSceneWorldMap(HIGHLAND_WILDERNESS).collision), wilderness.fingerprint);
});

test("the village and the wilderness are linked both ways, with valid arrival points", () => {
  const all = { "highland-village-3d": village.world, "highland-wilderness-3d": wilderness.world, "forgotten-watchtower-3d": loadMap("forgotten-watchtower-3d").world, "watchtower-sanctum": loadMap("watchtower-sanctum").world, "watchtower-loom-wardens": loadMap("watchtower-loom-wardens").world };
  assert.deepEqual(linkProblems(all), []);
  assert.equal(village.world.exits.find((e) => e.toMap === "highland-wilderness-3d")?.toSpawn, "from-village");
  assert.equal(wilderness.world.exits.find((e) => e.toMap === "highland-village-3d")?.toSpawn, "from-wilderness");
});

test("every exit, spawn and interaction can be reached on foot", () => {
  for (const { world } of [village, wilderness]) {
    const reach = reachableFrom(world, world.spawns.default);
    for (const exit of world.exits) assert.ok(reach.point({ x: exit.x + exit.width / 2, y: exit.y + exit.height / 2 }), exit.name);
    for (const [name, spawn] of Object.entries(world.spawns)) {
      assert.ok(reach.point(spawn), `spawn ${name}`);
      assert.equal(openExitAt(world, spawn), undefined, `spawn ${name} isn't inside an exit`);
    }
  }
  const reach = reachableFrom(wilderness.world, wilderness.world.spawns.default);
  for (const interaction of HIGHLAND_WILDERNESS.interactions) assert.ok(reach.point(interaction), interaction.id);
});

test("hyena spawn points are open ground the player can reach", () => {
  const reach = reachableFrom(wilderness.world, wilderness.world.spawns.default);
  const spawns = HIGHLAND_WILDERNESS.markers.filter((m) => m.type === "enemy-spawn");
  assert.ok(spawns.length >= 1);
  for (const marker of spawns) assert.ok(reach.point(marker), marker.name);
});

test("the Elder's Hall furnishings block movement; rugs don't; the elder can be approached", () => {
  const hall = HIGHLAND_VILLAGE.buildings.find((b) => b.id === "elders-hall")!;
  const at = (kind: string) => buildingPoint(hall, HALL_FURNISHINGS.find((f) => f.kind === kind)!);
  for (const kind of ["hearth", "bench", "low-table", "elder-seat", "shelf", "door-leaf"]) {
    const p = at(kind);
    assert.equal(isBlocked(village.world.collision, p.x, p.y), true, kind);
  }
  const rug = at("runner");
  assert.equal(isBlocked(village.world.collision, rug.x, rug.y + 1.2), false, "the runner is walkable");
  const reach = reachableFrom(village.world, village.world.spawns.default);
  assert.ok(reach.point({ x: hall.x + beforeSeat(1.7).x, y: hall.y + beforeSeat(1.7).y }), "standing before the elder");
});

test("the world map shows only real places, with roads that match the exits", async () => {
  const { ATLAS, atlasRoads } = await import("../../shared/atlas.ts");
  const { SCENE_MAPS } = await import("../../shared/regions.ts");
  const places = ATLAS.sheets.flatMap((s) => s.places.map((p) => p.mapId));
  for (const id of places) assert.ok(id in SCENE_MAPS, `${id} is a playable map`);
  const { sceneMap } = await import("../../shared/regions.ts");
  assert.deepEqual(new Set(places), new Set(Object.keys(SCENE_MAPS).filter((id) => !sceneMap(id)?.instanced)), "every shared 3D map is on the atlas (private instances aren't)");
  assert.deepEqual(atlasRoads().map((r) => [r.from, r.to].sort().join(" - ")).sort(), ["forgotten-watchtower-3d - highland-wilderness-3d", "highland-village-3d - highland-wilderness-3d"]);
});

test("3D collision coordinates are rounded, so browsers and the server build identical maps", async () => {
  const { SCENES } = await import("../../shared/scenes/index.ts");
  const rounded = (v: number) => Math.abs(v * 1e4 - Math.round(v * 1e4)) < 1e-6;
  for (const layout of Object.values(SCENES)) {
    for (const shape of buildSceneWorldMap(layout).collision.shapes) {
      const values = shape.kind === "circle" ? [shape.cx, shape.cy, shape.r] : shape.kind === "polygon" ? shape.points.flatMap((p) => [p.x, p.y]) : [];
      assert.ok(values.every(rounded), `${layout.id}: ${JSON.stringify(shape).slice(0, 80)}`);
    }
  }
});
