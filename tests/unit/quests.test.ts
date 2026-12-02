import assert from "node:assert/strict";
import { test } from "node:test";
import { QuestSystem, TALK_RANGE } from "../../apps/server/src/systems/quests.ts";
import { SqliteStorage } from "../../apps/server/src/persistence/sqliteStorage.ts";
import { DEFAULT_APPEARANCE } from "../../shared/appearance.ts";
import type { MapMarker } from "../../shared/maps/WorldMap.ts";
import { applyQuestEvent, objectiveText, QUESTS, startQuest, type DialogueMessage, type QuestLogMessage, type QuestNotice } from "../../shared/quests.ts";
import { SCENES } from "../../shared/scenes/index.ts";

const quest = QUESTS["the-road-beyond"];

test("quest steps advance only on their own event, in order", () => {
  let state = startQuest(quest);
  assert.equal(state.stepId, "meet-biftu");
  // Out of order: talking to Wosen first does nothing.
  assert.equal(applyQuestEvent(quest, state, { kind: "talk", npc: "storyteller-wosen" }).progressed, false);
  state = applyQuestEvent(quest, state, { kind: "talk", npc: "merchant-biftu" }).state;
  state = applyQuestEvent(quest, state, { kind: "talk", npc: "storyteller-wosen" }).state;
  assert.equal(state.stepId, "find-camp");
  // Visits count only on the right map, within the radius.
  assert.equal(applyQuestEvent(quest, state, { kind: "visit", mapId: "highland-village-3d", x: 37, y: 52 }).progressed, false);
  assert.equal(applyQuestEvent(quest, state, { kind: "visit", mapId: "highland-wilderness-3d", x: 50, y: 52 }).progressed, false);
  state = applyQuestEvent(quest, state, { kind: "visit", mapId: "highland-wilderness-3d", x: 38, y: 53 }).state;
  // Defeats count up.
  const one = applyQuestEvent(quest, state, { kind: "defeat", enemy: "hyena" });
  assert.equal(one.state.count, 1);
  assert.equal(objectiveText(quest, one.state), "Drive off the hyenas near the camp (1/2)");
  state = applyQuestEvent(quest, one.state, { kind: "defeat", enemy: "hyena" }).state;
  assert.equal(state.stepId, "report");
  const done = applyQuestEvent(quest, state, { kind: "talk", npc: "elder-akilu" });
  assert.equal(done.completedQuest, true);
  assert.equal(done.state.status, "completed");
  assert.equal(applyQuestEvent(quest, done.state, { kind: "talk", npc: "elder-akilu" }).progressed, false, "no second reward");
});

test("a saved step that no longer exists restarts the quest", () => {
  const result = applyQuestEvent(quest, { questId: quest.id, status: "active", stepId: "removed-step", count: 0 }, { kind: "talk", npc: "x" });
  assert.equal(result.state.stepId, quest.steps[0].id);
});

test("quest system: talking needs proximity; progress and rewards are saved", async () => {
  const village = SCENES["highland-village"];
  const npcs = village.markers.filter((m) => m.type === "npc") as MapMarker[];
  const by = (name: string) => npcs.find((n) => n.name === name)!;
  const storage = new SqliteStorage(":memory:");
  const account = await storage.createGuestAccount("h");
  const character = await storage.createCharacter({ accountId: account.id, name: "Liya", appearance: DEFAULT_APPEARANCE, position: { mapId: "highland-village-3d", x: 40, y: 51, facing: "down" } });
  const logs: QuestLogMessage[] = [];
  const notices: QuestNotice[] = [];
  const output = { sendLog: (_: string, log: QuestLogMessage) => logs.push(log), sendNotice: (_: string, n: QuestNotice) => notices.push(n) };
  const fallback = (npc: string) => { const i = village.interactions.find((x) => x.id === npc); return i && { title: i.title, lines: i.lines }; };
  const village3d = new QuestSystem("highland-village-3d", npcs, storage, output, fallback);
  await village3d.addPlayer("s1", character.id);

  const elder = by("elder-akilu");
  assert.equal(await village3d.talk("s1", "elder-akilu", { x: elder.x + TALK_RANGE + 1, y: elder.y }), undefined, "too far");
  const offer = await village3d.talk("s1", "elder-akilu", { x: elder.x, y: elder.y + 1 }) as DialogueMessage;
  assert.equal(offer.offer?.questId, "the-road-beyond");
  assert.equal(await village3d.accept("s1", "the-road-beyond", { x: elder.x + 9, y: elder.y }), false, "must accept by the giver");
  assert.equal(await village3d.accept("s1", "the-road-beyond", { x: elder.x, y: elder.y + 1 }), true);
  assert.equal(await village3d.accept("s1", "the-road-beyond", { x: elder.x, y: elder.y + 1 }), false, "only once");
  assert.deepEqual((await village3d.talk("s1", "elder-akilu", { x: elder.x, y: elder.y + 1 }))?.lines, quest.reminder);

  for (const npc of ["merchant-biftu", "storyteller-wosen"]) {
    const m = by(npc);
    await village3d.talk("s1", npc, { x: m.x, y: m.y + 1 });
  }
  assert.equal((await storage.listQuests(character.id))[0].stepId, "find-camp", "saved as it happens");

  // A new room (another map) loads the saved progress.
  const wild = new QuestSystem("highland-wilderness-3d", [], storage, output, () => undefined);
  await wild.addPlayer("s2", character.id);
  await wild.checkVisits("s2", { x: 37, y: 52 });
  await wild.defeated("s2", "hyena");
  await wild.defeated("s2", "hyena");
  assert.equal(wild.logFor("s2")?.quests[0].objective, "Return to Elder Akilu");

  const back = new QuestSystem("highland-village-3d", npcs, storage, output, fallback);
  await back.addPlayer("s3", character.id);
  const report = await back.talk("s3", "elder-akilu", { x: elder.x, y: elder.y + 1 });
  assert.deepEqual(report?.lines, quest.steps.at(-1)!.kind === "talk" ? (quest.steps.at(-1) as { lines: string[] }).lines : []);
  assert.deepEqual([back.logFor("s3")?.coins, back.logFor("s3")?.xp], [30, 100]);
  const saved = await storage.getCharacter(character.id);
  assert.deepEqual([saved?.coins, saved?.xp], [30, 100]);
  assert.ok(notices.some((n) => n.kind === "complete"));
  // Afterwards: no second reward, and the elder offers the next quest.
  const next = await back.talk("s3", "elder-akilu", { x: elder.x, y: elder.y + 1 });
  assert.equal(next?.offer?.questId, "the-herders-trail");
  assert.equal((await storage.getCharacter(character.id))?.coins, 30);
  // NPCs without quest business fall back to their layout lines.
  assert.ok(logs.length > 0);
  await storage.close();
});

test("unsaved players carry progress between maps (never stored); saved characters ignore carried progress", async () => {
  const output = { sendLog() {}, sendNotice() {} };
  const village = SCENES["highland-village"];
  const npcs = village.markers.filter((m) => m.type === "npc") as MapMarker[];
  const elder = npcs.find((n) => n.name === "elder-akilu")!;
  const storage = new SqliteStorage(":memory:");
  const first = new QuestSystem("highland-village-3d", npcs, storage, output, () => undefined);
  await first.addPlayer("guest");
  await first.talk("guest", "elder-akilu", { x: elder.x, y: elder.y + 1 });
  await first.accept("guest", "the-road-beyond", { x: elder.x, y: elder.y + 1 });
  const carried = first.unsavedProgress("guest")!;
  assert.equal(carried.quests[0].stepId, "meet-biftu");

  const next = new QuestSystem("highland-wilderness-3d", [], storage, output, () => undefined);
  await next.addPlayer("guest-2", undefined, undefined, carried);
  assert.equal(next.logFor("guest-2")?.quests[0].objective, "Speak with Merchant Biftu at the market");

  const account = await storage.createGuestAccount("h2");
  const saved = await storage.createCharacter({ accountId: account.id, name: "Hanna", appearance: DEFAULT_APPEARANCE, position: { mapId: "highland-village-3d", x: 40, y: 51, facing: "down" } });
  await next.addPlayer("saved", saved.id, { coins: 0, xp: 0 }, carried);
  assert.deepEqual(next.logFor("saved")?.quests, [], "a saved character's progress comes only from storage");
  assert.equal(next.unsavedProgress("saved"), undefined);
  await storage.close();
});
