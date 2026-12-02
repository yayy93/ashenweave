// Chapter 1, part 2: the Watchtower in the Age of the Loom-Wardens, the seam
// that leads there, and the four quests of the herders' rescue. Guards the
// level design (everything reachable, landmarks where the present has them)
// and the story data (every NPC, target and place a quest names exists).

import assert from "node:assert/strict";
import { test } from "node:test";
import { loadMap } from "../../apps/server/src/maps/mapRepository.ts";
import { collisionFingerprint } from "../../shared/maps/collision.ts";
import { openExitAt } from "../../shared/maps/exits.ts";
import { applyQuestEvent, QUESTS, startQuest, type QuestState } from "../../shared/quests.ts";
import { meets, type StoryState } from "../../shared/requirements.ts";
import { SCENE_MAPS } from "../../shared/regions.ts";
import { SCENES } from "../../shared/scenes/index.ts";
import { FORGOTTEN_WATCHTOWER } from "../../shared/scenes/forgottenWatchtower.ts";
import { LOOM_WARDENS_WATCHTOWER } from "../../shared/scenes/loomWardensWatchtower.ts";
import { buildSceneWorldMap } from "../../shared/scenes/sceneMap.ts";
import { reachableFrom } from "../support/reachability.ts";

const past = loadMap("watchtower-loom-wardens");
const sanctum = loadMap("watchtower-sanctum");

const story = (quests: QuestState[], unlocks: string[] = []): StoryState => ({ quests: new Map(quests.map((q) => [q.questId, q])), unlocks: new Set(unlocks) });
const at = (questId: string, stepId: string): QuestState => ({ questId, status: "active", stepId, count: 0 });
const done = (questId: string): QuestState => ({ questId, status: "completed", stepId: QUESTS[questId].steps.at(-1)!.id, count: 0 });

test("the era map is the same place, in another age, as a private copy", () => {
  const def = SCENE_MAPS["watchtower-loom-wardens"];
  assert.equal(def.era, "loom-wardens");
  assert.equal(def.place, SCENE_MAPS["forgotten-watchtower-3d"].place);
  assert.equal(def.instanced, true);
  assert.deepEqual(def.returnTo, { mapId: "forgotten-watchtower-3d", spawn: "from-sanctum" });
  // Landmarks where the present has them.
  for (const id of ["watchtower", "bailey"]) {
    const now = FORGOTTEN_WATCHTOWER.buildings.find((b) => b.id === id)!;
    const then = LOOM_WARDENS_WATCHTOWER.buildings.find((b) => b.id === id)!;
    assert.deepEqual([then.x, then.y, then.radius, then.doorAngle], [now.x, now.y, now.radius, now.doorAngle], id);
  }
  assert.equal(LOOM_WARDENS_WATCHTOWER.terrainHeight(40, 40), FORGOTTEN_WATCHTOWER.terrainHeight(40, 40));
});

test("the client builds exactly the collision the server uses", () => {
  assert.equal(collisionFingerprint(buildSceneWorldMap(LOOM_WARDENS_WATCHTOWER).collision), past.fingerprint);
});

test("every exit, spawn, person, place and enemy in the past can be reached on foot", () => {
  const world = past.world;
  const reach = reachableFrom(world, world.spawns.default);
  for (const exit of world.exits) assert.ok(reach.point({ x: exit.x + exit.width / 2, y: exit.y + exit.height / 2 }), exit.name);
  for (const [name, spawn] of Object.entries(world.spawns)) {
    assert.ok(reach.point(spawn), `spawn ${name}`);
    assert.equal(openExitAt(world, spawn), undefined, `spawn ${name} isn't inside an exit`);
  }
  for (const i of LOOM_WARDENS_WATCHTOWER.interactions) assert.ok(reach.point(i), i.id);
  // (An NPC who isn't phased stands in their own collision; their prompt is checked instead.)
  for (const m of LOOM_WARDENS_WATCHTOWER.markers.filter((m) => m.type !== "npc" || m.properties.requires)) assert.ok(reach.point(m), m.name);
  // Every NPC has a talk prompt beside them.
  for (const m of LOOM_WARDENS_WATCHTOWER.markers.filter((m) => m.type === "npc")) {
    const prompt = LOOM_WARDENS_WATCHTOWER.interactions.find((i) => i.id === m.name);
    assert.ok(prompt && Math.hypot(prompt.x - m.x, prompt.y - m.y) < 2, `${m.name} has a prompt`);
  }
});

test("the seam in the sanctum is reachable and gated by each traveller's own story", () => {
  const seam = sanctum.world.exits.find((e) => e.name === "the-seam")!;
  assert.equal(seam.toMap, "watchtower-loom-wardens");
  assert.ok(!seam.helpers, "no passing on a party member's story");
  const reach = reachableFrom(sanctum.world, sanctum.world.spawns.default);
  assert.ok(reach.point({ x: seam.x + seam.width / 2, y: seam.y + seam.height / 2 }));
  // Shut before the First Crossing; open on its crossing step; open for good after.
  assert.equal(meets(seam.requires, story([done("the-herders-trail")], ["ring:time-ring-cracked"])), false);
  assert.equal(meets(seam.requires, story([done("the-herders-trail"), at("the-first-crossing", "cross")])), true);
  assert.equal(meets(seam.requires, story([], ["era:loom-wardens"])), true);
});

test("every NPC, target and place the quests name exists", () => {
  const npcs = new Set<string>();
  const targets = new Set<string>();
  for (const layout of Object.values(SCENES)) {
    for (const m of layout.markers) if (m.type === "npc") npcs.add(m.name);
    for (const i of layout.interactions) targets.add(i.id);
  }
  for (const quest of Object.values(QUESTS)) {
    assert.ok(npcs.has(quest.giver), `${quest.id}: giver ${quest.giver}`);
    if (quest.after) assert.ok(QUESTS[quest.after], `${quest.id}: after ${quest.after}`);
    for (const step of quest.steps) {
      if (step.kind === "talk") assert.ok(npcs.has(step.npc), `${quest.id}/${step.id}: ${step.npc}`);
      if (step.kind === "inspect") for (const t of step.targets) assert.ok(targets.has(t), `${quest.id}/${step.id}: ${t}`);
      if (step.kind === "visit") {
        const world = loadMap(step.mapId as keyof typeof SCENE_MAPS).world;
        assert.ok(reachableFrom(world, world.spawns.default).point(step), `${quest.id}/${step.id} reachable`);
      }
    }
  }
});

test("the rescue runs from the Elder, through the past, and home to the Elder", () => {
  const chain = ["the-first-crossing", "the-lost-herders", "the-wardens-warning", "home-through-time"];
  assert.deepEqual(chain.map((id) => QUESTS[id].after), ["the-herders-trail", ...chain.slice(0, -1)]);
  assert.equal(QUESTS["the-first-crossing"].giver, "elder-akilu");
  const last = QUESTS["home-through-time"].steps.at(-1)!;
  assert.equal(last.kind === "talk" && last.npc, "elder-akilu");
  assert.deepEqual(QUESTS["the-first-crossing"].reward.unlocks, [{ kind: "era", id: "loom-wardens" }]);
  // The meaningful challenge: the frayed hyenas at the east wall, spawned for that step.
  const frayed = LOOM_WARDENS_WATCHTOWER.markers.filter((m) => m.properties.enemy === "frayed-hyena");
  assert.equal(frayed.length, 3);
  assert.ok(frayed.every((m) => m.properties.spawnForQuest === "the-lost-herders" && m.properties.spawnForStep === "drive-off-frayed"));

  // Walk the whole of The Lost Herders.
  let state = startQuest(QUESTS["the-lost-herders"]);
  const events = [
    { kind: "talk", npc: "herder-gemechu" }, { kind: "talk", npc: "herder-ayantu" },
    { kind: "visit", mapId: "watchtower-loom-wardens", x: 47, y: 35 },
    { kind: "defeat", enemy: "frayed-hyena" }, { kind: "defeat", enemy: "frayed-hyena" }, { kind: "defeat", enemy: "frayed-hyena" },
    { kind: "talk", npc: "herder-dawit" }, { kind: "talk", npc: "warden-amare" },
  ] as const;
  for (const e of events) state = applyQuestEvent(QUESTS["the-lost-herders"], state, e).state;
  assert.equal(state.status, "completed");
});

test("the herders are where the story has left them, for each character", () => {
  const presentNpc = (name: string) => FORGOTTEN_WATCHTOWER.markers.find((m) => m.name === name)!;
  const pastNpc = (name: string) => LOOM_WARDENS_WATCHTOWER.markers.find((m) => m.name === name)!;
  const village = SCENES["highland-village"].markers.find((m) => m.name === "herder-gemechu")!;
  const sees = (m: { properties: Record<string, unknown> }, s: StoryState) => meets(m.properties.requires as never, s);
  const before = story([done("the-first-crossing"), at("the-lost-herders", "talk-gemechu")]);
  const homeward = story([done("the-wardens-warning"), at("home-through-time", "the-elder")]);
  const home = story([done("home-through-time")]);
  // In the past until they set off home.
  assert.equal(sees(pastNpc("herder-gemechu"), before), true);
  assert.equal(sees(pastNpc("herder-gemechu"), homeward), false);
  // Dawit appears once the frayed hyenas are driven off.
  assert.equal(sees(pastNpc("herder-dawit"), before), false);
  assert.equal(sees(pastNpc("herder-dawit"), story([at("the-lost-herders", "find-dawit")])), true);
  // In the present court on the way home, then in the village.
  assert.equal(sees(presentNpc("herder-gemechu"), before), false);
  assert.equal(sees(presentNpc("herder-gemechu"), homeward), true);
  assert.equal(sees(presentNpc("herder-gemechu"), home), false);
  assert.equal(sees(village, homeward), false);
  assert.equal(sees(village, home), true);
  // Phased NPCs don't block anyone's way.
  assert.ok(!past.world.collision.shapes.some((s) => s.kind === "circle" && Math.hypot(s.cx - pastNpc("herder-gemechu").x, s.cy - pastNpc("herder-gemechu").y) < 0.01));
});
