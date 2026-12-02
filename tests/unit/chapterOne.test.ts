// The first-release story from the first word with Elder Akilu to the
// herders' homecoming, through the server's quest system on each map it
// happens on, with a saved character. A regression guard for the whole loop:
// every quest can be accepted where it's offered and finished where it
// ends, and the totals come out right.

import assert from "node:assert/strict";
import { test } from "node:test";
import { SqliteStorage } from "../../apps/server/src/persistence/sqliteStorage.ts";
import { QuestSystem } from "../../apps/server/src/systems/quests.ts";
import { DEFAULT_APPEARANCE } from "../../shared/appearance.ts";
import { levelForXp } from "../../shared/items.ts";
import type { MapMarker } from "../../shared/maps/WorldMap.ts";
import { QUESTS, type DialogueMessage } from "../../shared/quests.ts";
import { SCENE_MAPS } from "../../shared/regions.ts";
import { SCENES } from "../../shared/scenes/index.ts";

test("Chapter 1, start to finish: six quests, four maps and the past, rewards once", async () => {
  const storage = new SqliteStorage(":memory:");
  const account = await storage.createGuestAccount("story");
  const c = await storage.createCharacter({ accountId: account.id, name: "Yohannes", appearance: DEFAULT_APPEARANCE, position: { mapId: "highland-village-3d", x: 40, y: 51, facing: "down" } });
  const output = { sendLog: () => undefined, sendNotice: () => undefined };
  // A fresh quest system per visit to a map, as the rooms do (progress comes back from storage).
  let session = 0;
  const visit = async (mapId: keyof typeof SCENE_MAPS) => {
    const layout = SCENES[SCENE_MAPS[mapId].scene];
    const npcs = layout.markers.filter((m) => m.type === "npc") as MapMarker[];
    const places = layout.interactions.filter((i) => !npcs.some((n) => n.name === i.id));
    const quests = new QuestSystem(mapId, npcs, storage, output, () => undefined, places, layout.id);
    const id = `s${++session}`;
    const saved = (await storage.getCharacter(c.id))!;
    await quests.addPlayer(id, c.id, { coins: saved.coins, xp: saved.xp });
    const by = (name: string) => { const m = npcs.find((n) => n.name === name)!; return { x: m.x, y: m.y + 1 }; };
    const place = (target: string) => places.find((p) => p.id === target)!;
    return {
      talk: (npc: string) => quests.talk(id, npc, by(npc)) as Promise<DialogueMessage>,
      accept: (questId: string, npc: string) => quests.accept(id, questId, by(npc)),
      inspect: (target: string) => quests.inspect(id, target, place(target)),
      go: (x: number, y: number) => quests.checkVisits(id, { x, y }),
      kill: (enemy: string, n = 1) => (async () => { for (let i = 0; i < n; i++) await quests.defeated(id, enemy); })(),
      objective: (questId: string) => quests.logFor(id)?.quests.find((q) => q.id === questId)?.objective,
    };
  };

  // Prologue: The Road Beyond.
  let v = await visit("highland-village-3d");
  assert.equal((await v.talk("elder-akilu")).offer?.questId, "the-road-beyond");
  assert.equal(await v.accept("the-road-beyond", "elder-akilu"), true);
  await v.talk("merchant-biftu");
  await v.talk("storyteller-wosen");
  let w = await visit("highland-wilderness-3d");
  await w.go(37, 52);
  await w.kill("hyena", 2);
  v = await visit("highland-village-3d");
  await v.talk("elder-akilu");
  assert.equal(v.objective("the-road-beyond"), "Completed");

  // Chapter 1, part 1: The Herders' Trail.
  assert.equal((await v.talk("elder-akilu")).offer?.questId, "the-herders-trail");
  await v.accept("the-herders-trail", "elder-akilu");
  w = await visit("highland-wilderness-3d");
  for (const clue of QUESTS["the-herders-trail"].steps[0].kind === "inspect" ? QUESTS["the-herders-trail"].steps[0].targets : []) await w.inspect(clue);
  let tower = await visit("forgotten-watchtower-3d");
  await tower.go(35, 44);
  for (const clue of ["still-dust", "frozen-bird", "herders-song"]) await tower.inspect(clue);
  let sanctum = await visit("watchtower-sanctum");
  await sanctum.kill("watchtower-guardian");
  await sanctum.inspect("broken-hour");
  v = await visit("highland-village-3d");
  await v.talk("elder-akilu");
  assert.equal(v.objective("the-herders-trail"), "Completed");

  // Part 2: The First Crossing, from the Elder, into the past.
  assert.equal((await v.talk("elder-akilu")).offer?.questId, "the-first-crossing");
  await v.accept("the-first-crossing", "elder-akilu");
  let past = await visit("watchtower-loom-wardens");
  await past.go(36, 31.5);
  await past.talk("warden-amare");
  assert.equal(past.objective("the-first-crossing"), "Completed");
  assert.deepEqual((await storage.listUnlocks(c.id)).map((u) => `${u.kind}:${u.id}`).sort(), ["era:loom-wardens", "ring:time-ring-cracked"]);

  // The Lost Herders.
  past = await visit("watchtower-loom-wardens");
  assert.equal((await past.talk("warden-amare")).offer?.questId, "the-lost-herders");
  await past.accept("the-lost-herders", "warden-amare");
  await past.talk("herder-gemechu");
  await past.talk("herder-ayantu");
  await past.go(47, 35);
  await past.kill("frayed-hyena", 3);
  await past.talk("herder-dawit");
  await past.talk("warden-amare");
  assert.equal(past.objective("the-lost-herders"), "Completed");

  // The Warden's Warning.
  assert.equal((await past.talk("warden-amare")).offer?.questId, "the-wardens-warning");
  await past.accept("the-wardens-warning", "warden-amare");
  await past.talk("loom-keeper-makeda");
  await past.inspect("warning-loom");
  await past.talk("warden-amare");
  assert.equal(past.objective("the-wardens-warning"), "Completed");

  // Home Through Time: back through the seam, and home to the Elder.
  assert.equal((await past.talk("warden-amare")).offer?.questId, "home-through-time");
  await past.accept("home-through-time", "warden-amare");
  tower = await visit("forgotten-watchtower-3d");
  await tower.go(36, 31.5);
  v = await visit("highland-village-3d");
  const homecoming = await v.talk("elder-akilu");
  assert.match(homecoming.lines[0], /Gemechu\. Ayantu\. Dawit\./);
  assert.equal(v.objective("home-through-time"), "Completed");

  // Totals: every reward once.
  const all = ["the-road-beyond", "the-herders-trail", "the-first-crossing", "the-lost-herders", "the-wardens-warning", "home-through-time"];
  const expected = all.reduce((t, id) => ({ coins: t.coins + QUESTS[id].reward.coins, xp: t.xp + QUESTS[id].reward.xp }), { coins: 0, xp: 0 });
  let saved = (await storage.getCharacter(c.id))!;
  assert.deepEqual({ coins: saved.coins, xp: saved.xp }, expected);
  assert.equal(levelForXp(saved.xp), 5);
  // Talking to everyone again pays nothing more.
  v = await visit("highland-village-3d");
  for (let i = 0; i < 3; i++) await v.talk("elder-akilu");
  past = await visit("watchtower-loom-wardens");
  for (let i = 0; i < 3; i++) await past.talk("warden-amare");
  saved = (await storage.getCharacter(c.id))!;
  assert.deepEqual({ coins: saved.coins, xp: saved.xp }, expected);
  assert.ok((await storage.listQuests(c.id)).every((q) => q.status === "completed"));
  await storage.close();
});
