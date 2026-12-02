// Conversation trees (shared/dialogue.ts): every path leads somewhere real,
// choices follow the character's story, the server checks every reply, and
// every line the server sends has a translation key in the catalogue.

import assert from "node:assert/strict";
import { test } from "node:test";
import { QuestSystem } from "../../apps/server/src/systems/quests.ts";
import { DIALOGUES, availableChoices, dialogueEntry, followChoice } from "../../shared/dialogue.ts";
import { translate } from "../../shared/i18n.ts";
import { catalogue } from "../../shared/i18nCatalog.ts";
import type { MapMarker } from "../../shared/maps/WorldMap.ts";
import { QUESTS, type DialogueMessage, type QuestState } from "../../shared/quests.ts";
import type { StoryState } from "../../shared/requirements.ts";
import { SCENES } from "../../shared/scenes/index.ts";

const story = (quests: QuestState[] = []): StoryState => ({ quests: new Map(quests.map((q) => [q.questId, q])), unlocks: new Set() });
const done = (questId: string): QuestState => ({ questId, status: "completed", stepId: QUESTS[questId].steps.at(-1)!.id, count: 0 });

test("every tree's entries and choices lead to nodes that exist, and every speaker stands somewhere", () => {
  const npcs = new Set(Object.values(SCENES).flatMap((l) => l.markers.filter((m) => m.type === "npc").map((m) => m.name)));
  for (const tree of Object.values(DIALOGUES)) {
    assert.ok(npcs.has(tree.npc), `${tree.npc} is placed on a map`);
    assert.ok(tree.entries.at(-1)!.requires === undefined, `${tree.npc} always has somewhere to start`);
    for (const e of tree.entries) assert.ok(tree.nodes[e.node], `${tree.npc}: entry ${e.node}`);
    for (const [id, node] of Object.entries(tree.nodes)) {
      assert.ok(node.lines.length > 0, `${tree.npc}/${id} says something`);
      for (const c of node.choices ?? []) if (c.next) assert.ok(tree.nodes[c.next], `${tree.npc}/${id} -> ${c.next}`);
      // Every conversation can be left.
      if (node.choices) assert.ok(node.choices.some((c) => !c.next && !c.requires), `${tree.npc}/${id} has a way out`);
    }
  }
});

test("what an NPC says, and what can be asked, follows the character's story", () => {
  assert.equal(dialogueEntry("scholar-saba", story()), "greet");
  assert.equal(dialogueEntry("scholar-saba", story([done("the-herders-trail")])), "after-ring");
  assert.equal(dialogueEntry("scholar-saba", story([done("the-herders-trail"), done("the-first-crossing")])), "after-crossing");
  // Tsedey only hears about Makeda from someone who has met her loom.
  assert.ok(!availableChoices("weaver-tsedey", "greet", story()).some((c) => c.id === "makeda"));
  const seen = story([{ questId: "the-wardens-warning", status: "active", stepId: "hear-the-warning", count: 0 }]);
  assert.ok(availableChoices("weaver-tsedey", "greet", seen).some((c) => c.id === "makeda"));
  assert.equal(followChoice("weaver-tsedey", "greet", "makeda", story()), undefined, "a gated choice can't be forced");
  assert.equal(followChoice("weaver-tsedey", "greet", "makeda", seen), "makeda");
  assert.equal(followChoice("weaver-tsedey", "greet", "bye", story()), null, "farewell ends it");
  assert.equal(followChoice("weaver-tsedey", "greet", "nonsense", story()), undefined);
});

test("the server walks a conversation, checking distance, the node and the choice", async () => {
  const layout = SCENES["highland-village"];
  const npcs = layout.markers.filter((m) => m.type === "npc") as MapMarker[];
  const output = { sendLog: () => undefined, sendNotice: () => undefined };
  const quests = new QuestSystem("highland-village-3d", npcs, undefined, output, () => undefined, [], layout.id);
  await quests.addPlayer("s1");
  const saba = npcs.find((m) => m.name === "scholar-saba")!;
  const near = { x: saba.x, y: saba.y + 1 };
  const greet = (await quests.talk("s1", "scholar-saba", near)) as DialogueMessage;
  assert.equal(greet.node, "greet");
  assert.deepEqual(greet.choices?.map((c) => c.id), ["script", "stars", "light", "bye"]);
  assert.equal(greet.choices?.find((c) => c.id === "bye")?.ends, true);
  assert.equal(await quests.choose("s1", "scholar-saba", "greet", "script", { x: saba.x + 9, y: saba.y }), undefined, "too far");
  assert.equal(await quests.choose("s1", "scholar-saba", "greet", "show", near), undefined, "not a choice at this node");
  assert.equal(await quests.choose("s1", "scholar-saba", "ring", "back", near), undefined, "can't claim to be at a node never reached");
  await quests.talk("s1", "scholar-saba", near);
  const script = (await quests.choose("s1", "scholar-saba", "greet", "script", near)) as DialogueMessage;
  assert.match(script.lines[0], /ash-builders' writing/);
  assert.equal(await quests.choose("s1", "scholar-saba", "greet", "stars", near), undefined, "the conversation has moved on from greet");
  const back = (await quests.choose("s1", "scholar-saba", "script", "back", near)) as DialogueMessage;
  assert.equal(back.node, "greet");
  assert.equal(await quests.choose("s1", "scholar-saba", "greet", "bye", near), undefined, "farewell: no reply");

  // Every key it sent is in the translators' catalogue, with the same English.
  const strings = catalogue();
  for (const m of [greet, script]) {
    m.lines.forEach((line, i) => assert.equal(strings[m.keys![i]], line));
    for (const c of m.choices ?? []) assert.equal(strings[c.key], c.text);
  }
  // NPCs whose quests are done, and places, are keyed too.
  const wosen = (await quests.talk("s1", "storyteller-wosen", { x: 28.3, y: 49.3 })) as DialogueMessage | undefined;
  for (const m of [wosen].filter(Boolean) as DialogueMessage[]) m.lines.forEach((line, i) => assert.equal(strings[m.keys![i]], line, m.keys![i]));
});

test("a translation replaces English line by line, and anything untranslated stays English", () => {
  const table = { "dialogue.scholar-saba.greet.0": "(translated)" };
  assert.equal(translate(table, "dialogue.scholar-saba.greet.0", "English"), "(translated)");
  assert.equal(translate(table, "dialogue.scholar-saba.script.0", "English"), "English");
  assert.equal(translate(undefined, "x", "English"), "English");
});
