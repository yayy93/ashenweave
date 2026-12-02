// Items, loot, trading, crafting, equipment and levels (shared/items.ts),
// carried out by the server's quest system and saved for saved characters.

import assert from "node:assert/strict";
import { test } from "node:test";
import { SqliteStorage } from "../../apps/server/src/persistence/sqliteStorage.ts";
import { QuestSystem, type CharacterStats } from "../../apps/server/src/systems/quests.ts";
import { DEFAULT_APPEARANCE } from "../../shared/appearance.ts";
import { levelForXp, maxHpForLevel, xpForLevel } from "../../shared/items.ts";
import type { MapMarker } from "../../shared/maps/WorldMap.ts";
import type { DialogueMessage, QuestLogMessage, QuestNotice } from "../../shared/quests.ts";
import { SCENES } from "../../shared/scenes/index.ts";

test("levels follow experience, and health follows level", () => {
  assert.equal(levelForXp(0), 1);
  assert.equal(levelForXp(xpForLevel(2) - 1), 1);
  assert.equal(levelForXp(xpForLevel(2)), 2);
  assert.equal(levelForXp(1250), levelForXp(xpForLevel(levelForXp(1250))), "consistent");
  assert.ok(levelForXp(1_000_000) === 10, "capped");
  assert.equal(maxHpForLevel(1), 100);
  assert.ok(maxHpForLevel(5) > maxHpForLevel(4));
});

test("storage changes items and coins together, or not at all", async () => {
  const storage = new SqliteStorage(":memory:");
  const account = await storage.createGuestAccount("t");
  const c = await storage.createCharacter({ accountId: account.id, name: "Hirut", appearance: DEFAULT_APPEARANCE, position: { mapId: "highland-village-3d", x: 40, y: 50, facing: "down" } });
  await storage.addRewards(c.id, 10, 0);
  assert.equal(await storage.changeItems(c.id, { "hyena-hide": 2 }), true);
  assert.equal(await storage.changeItems(c.id, { "hyena-hide": -3 }, 5), false, "not enough hides");
  assert.equal(await storage.changeItems(c.id, { "healing-salve": 1 }, -11), false, "not enough coins");
  assert.deepEqual(await storage.listItems(c.id), { "hyena-hide": 2 }, "nothing changed by the failures");
  assert.equal(await storage.changeItems(c.id, { "hyena-hide": -2, "healing-salve": 1 }, -10), true);
  assert.deepEqual(await storage.listItems(c.id), { "healing-salve": 1 });
  assert.equal((await storage.getCharacter(c.id))?.coins, 0);
  await storage.setEquipment(c.id, "charm", "hide-guard");
  assert.deepEqual(await storage.listEquipment(c.id), { charm: "hide-guard" });
  await storage.setEquipment(c.id, "charm", null);
  assert.deepEqual(await storage.listEquipment(c.id), {});
  await storage.close();
});

test("loot, trade, craft and wear: the whole loop, saved", async () => {
  const storage = new SqliteStorage(":memory:");
  const account = await storage.createGuestAccount("t2");
  const c = await storage.createCharacter({ accountId: account.id, name: "Kebede", appearance: DEFAULT_APPEARANCE, position: { mapId: "highland-village-3d", x: 40, y: 50, facing: "down" } });
  await storage.addRewards(c.id, 20, 0);
  // Far enough into the story for Tsedey to offer crafting.
  await storage.saveQuest(c.id, { questId: "the-lost-herders", status: "completed", stepId: "report-to-amare", count: 0 });
  const layout = SCENES["highland-village"];
  const npcs = layout.markers.filter((m) => m.type === "npc") as MapMarker[];
  const logs: QuestLogMessage[] = [];
  const notices: QuestNotice[] = [];
  const stats: CharacterStats[] = [];
  const quests = new QuestSystem("highland-village-3d", npcs, storage, { sendLog: (_, l) => logs.push(l), sendNotice: (_, n) => notices.push(n), stats: (_, s) => stats.push(s) }, () => undefined, [], layout.id);
  await quests.addPlayer("s", c.id, { coins: 20, xp: 0 });
  assert.equal(stats.at(-1)?.guardCost, 1);

  // Loot: two hyenas (always dropping, for the test) and a frayed hyena.
  await quests.loot("s", "hyena", () => 0);
  await quests.loot("s", "hyena", () => 0);
  await quests.loot("s", "frayed-hyena", () => 0.99);
  assert.deepEqual(await storage.listItems(c.id), { "frayed-thread": 1, "hyena-hide": 2 });
  assert.ok(notices.some((n) => n.text === "Found: Hyena hide"));

  const at = (name: string) => { const m = npcs.find((n) => n.name === name)!; return { x: m.x, y: m.y + 1 }; };
  // Buy a salve from Biftu.
  const stall = (await quests.talk("s", "merchant-biftu", at("merchant-biftu"))) as DialogueMessage;
  assert.equal(stall.node, "stall");
  const bought = (await quests.choose("s", "merchant-biftu", "stall", "salve", at("merchant-biftu"))) as DialogueMessage;
  assert.equal(bought.node, "bought");
  assert.equal(logs.at(-1)?.coins, 10);
  // Craft the hide guard with Tsedey (2 hides, 1 thread, 5 coins).
  await quests.talk("s", "weaver-tsedey", at("weaver-tsedey"));
  await quests.choose("s", "weaver-tsedey", "greet", "craft", at("weaver-tsedey"));
  const made = (await quests.choose("s", "weaver-tsedey", "craft", "make", at("weaver-tsedey"))) as DialogueMessage;
  assert.equal(made.node, "crafted");
  assert.deepEqual(await storage.listItems(c.id), { "healing-salve": 1, "hide-guard": 1 });
  assert.equal((await storage.getCharacter(c.id))?.coins, 5);
  // Again: no materials, so Tsedey says what's missing and nothing changes.
  await quests.choose("s", "weaver-tsedey", "crafted", "back", at("weaver-tsedey"));
  await quests.choose("s", "weaver-tsedey", "greet", "craft", at("weaver-tsedey"));
  const missing = (await quests.choose("s", "weaver-tsedey", "craft", "make", at("weaver-tsedey"))) as DialogueMessage;
  assert.equal(missing.node, "missing");
  assert.equal((await storage.getCharacter(c.id))?.coins, 5);
  // Biftu won't take a hide you don't have.
  await quests.talk("s", "merchant-biftu", at("merchant-biftu"));
  assert.equal(((await quests.choose("s", "merchant-biftu", "stall", "hide", at("merchant-biftu"))) as DialogueMessage).node, "no-hide");

  // Wear the guard: blocking gets cheaper. A charm not carried can't be worn.
  assert.equal(await quests.equip("s", "charm", "healing-salve"), false, "not a charm");
  assert.equal(await quests.equip("s", "charm", "hide-guard"), true);
  assert.equal(stats.at(-1)?.guardCost, 0.6);
  // Use the salve: it's gone, and says how much it heals.
  assert.equal(await quests.useItem("s", "healing-salve"), 40);
  assert.equal(await quests.useItem("s", "healing-salve"), undefined, "none left");

  // All of it is still there next session.
  const again = new QuestSystem("highland-village-3d", npcs, storage, { sendLog: (_, l) => logs.push(l), sendNotice: () => undefined, stats: (_, s) => stats.push(s) }, () => undefined, [], layout.id);
  await again.addPlayer("s2", c.id, { coins: 5, xp: 0 });
  assert.deepEqual(logs.at(-1)?.items, [{ id: "hide-guard", count: 1 }]);
  assert.deepEqual(logs.at(-1)?.equipment, { charm: "hide-guard" });
  assert.equal(stats.at(-1)?.guardCost, 0.6);
  await storage.close();
});

test("unsaved (preset) characters carry their pack between maps", async () => {
  const quests = new QuestSystem("highland-wilderness-3d", [], undefined, { sendLog: () => undefined, sendNotice: () => undefined }, () => undefined);
  await quests.addPlayer("p");
  await quests.loot("p", "hyena", () => 0);
  const carried = quests.unsavedProgress("p")!;
  assert.deepEqual(carried.items, { "hyena-hide": 1 });
  const next = new QuestSystem("highland-village-3d", [], undefined, { sendLog: () => undefined, sendNotice: () => undefined }, () => undefined);
  await next.addPlayer("p", undefined, undefined, carried);
  assert.deepEqual(next.logFor("p")?.items, [{ id: "hyena-hide", count: 1 }]);
});
