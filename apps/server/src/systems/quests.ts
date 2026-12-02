import type { GridPoint, MapMarker } from "../../../../shared/maps/WorldMap.js";
import { meets, unlockKey, type Requirement, type StoryState } from "../../../../shared/requirements.js";
import type { SceneInteraction } from "../../../../shared/scenes/sceneMap.js";
import {
  applyQuestEvent,
  isQuestId,
  objectiveText,
  QUESTS,
  startQuest,
  type DialogueMessage,
  type QuestEvent,
  type QuestLogMessage,
  type QuestNotice,
  type QuestState,
} from "../../../../shared/quests.js";
import { availableChoices, choiceAt, choiceKey, DIALOGUES, dialogueEntry, dialogueKey, type DialogueAction } from "../../../../shared/dialogue.js";
import { EQUIPMENT_SLOTS, isItemId, ITEMS, itemDef, levelForXp, LOOT, maxHpForLevel, RECIPES, WARES } from "../../../../shared/items.js";
import { keysFor, placeKey, questKey, stepKey } from "../../../../shared/i18n.js";
import type { GameStorage } from "../persistence/storage.js";

// How close (m) a player must stand to talk to an NPC.
export const TALK_RANGE = 3.2;

type Log = {
  characterId?: string;
  quests: Map<string, QuestState>;
  unlocks: Set<string>;
  coins: number;
  xp: number;
  items: Map<string, number>;
  equipment: Map<string, string>;
};

export type UnsavedProgress = { quests: QuestState[]; coins: number; xp: number; unlocks?: string[]; items?: Record<string, number>; equipment?: Record<string, string> };

// What the rest of the server needs to know about a character's level and
// gear (health, blocking cost).
export type CharacterStats = { level: number; maxHp: number; guardCost: number };

export type QuestOutput = {
  sendLog(sessionId: string, log: QuestLogMessage): void;
  sendNotice(sessionId: string, notice: QuestNotice): void;
  // Level or equipment changed (or the character arrived).
  stats?(sessionId: string, stats: CharacterStats): void;
};

// Quest progress for the players in one room. The server decides every
// step: talking requires standing by the NPC, visits are checked against
// the player's server position, defeats come from the combat system.
// Saved characters' progress and rewards are written to storage as they
// happen; unsaved (preset) players carry theirs between maps in the travel
// ticket, and lose it when they leave the game.
export class QuestSystem {
  private readonly logs = new Map<string, Log>();
  // Where each player is in a conversation tree (replies are only accepted
  // from there).
  private readonly conversations = new Map<string, { npc: string; node: string }>();

  constructor(
    private readonly mapId: string,
    private readonly npcs: MapMarker[],
    private readonly storage: GameStorage | undefined,
    private readonly output: QuestOutput,
    // Lines an NPC says when no quest has anything to say (the layout's).
    private readonly fallbackLines: (npc: string) => { title: string; lines: string[] } | undefined,
    // The map's examinable places (for inspect steps and phasing).
    private readonly interactions: SceneInteraction[] = [],
    // The layout's ID (for place text's translation keys).
    private readonly sceneId = mapId,
  ) {}

  // A saved character's progress is loaded from storage; an unsaved player
  // brings what they carried from their last map (if anything).
  async addPlayer(sessionId: string, characterId?: string, totals: { coins: number; xp: number } = { coins: 0, xp: 0 }, carried?: UnsavedProgress): Promise<void> {
    const saved = Boolean(characterId && this.storage);
    const start = saved ? totals : carried ?? { coins: 0, xp: 0 };
    const log: Log = { characterId: saved ? characterId : undefined, quests: new Map(), unlocks: new Set(), coins: start.coins, xp: start.xp, items: new Map(), equipment: new Map() };
    this.logs.set(sessionId, log);
    const states = saved ? await this.storage!.listQuests(characterId!) : carried?.quests ?? [];
    for (const state of states) {
      if (isQuestId(state.questId)) log.quests.set(state.questId, state);
    }
    const unlocks = saved ? (await this.storage!.listUnlocks(characterId!)).map((u) => `${u.kind}:${u.id}`) : carried?.unlocks ?? [];
    for (const u of unlocks) log.unlocks.add(u);
    const items = saved ? await this.storage!.listItems(characterId!) : carried?.items ?? {};
    for (const [id, count] of Object.entries(items)) if (isItemId(id) && count > 0) log.items.set(id, count);
    const worn = saved ? await this.storage!.listEquipment(characterId!) : carried?.equipment ?? {};
    for (const [slot, id] of Object.entries(worn)) if ((EQUIPMENT_SLOTS as readonly string[]).includes(slot) && isItemId(id)) log.equipment.set(slot, id);
    this.sendStats(sessionId);
    this.sendLog(sessionId);
  }

  stats(sessionId: string): CharacterStats {
    const log = this.logs.get(sessionId);
    const level = levelForXp(log?.xp ?? 0);
    const charm = log?.equipment.get("charm");
    return { level, maxHp: maxHpForLevel(level), guardCost: (charm && itemDef(charm)?.guardCost) || 1 };
  }

  private sendStats(sessionId: string): void {
    this.output.stats?.(sessionId, this.stats(sessionId));
  }

  // Adds and removes items (and coins) together, or not at all. Saved
  // characters' changes go to storage first.
  private async changeItems(log: Log, items: Record<string, number>, coins = 0): Promise<boolean> {
    for (const [id, delta] of Object.entries(items)) if ((log.items.get(id) ?? 0) + delta < 0) return false;
    if (log.coins + coins < 0) return false;
    if (log.characterId && this.storage && !(await this.storage.changeItems(log.characterId, items, coins))) return false;
    for (const [id, delta] of Object.entries(items)) {
      const now = (log.items.get(id) ?? 0) + delta;
      if (now > 0) log.items.set(id, now);
      else log.items.delete(id);
    }
    log.coins += coins;
    return true;
  }

  // An enemy fell and this player is credited: roll what it drops.
  async loot(sessionId: string, enemy: string, roll: () => number = Math.random): Promise<void> {
    const log = this.logs.get(sessionId);
    if (!log) return;
    const won: Record<string, number> = {};
    for (const drop of LOOT[enemy] ?? []) if (roll() < drop.chance) won[drop.item] = (won[drop.item] ?? 0) + drop.count;
    if (!Object.keys(won).length || !(await this.changeItems(log, won))) return;
    for (const [id, count] of Object.entries(won)) this.output.sendNotice(sessionId, { text: `Found: ${ITEMS[id as keyof typeof ITEMS].name}${count > 1 ? ` ×${count}` : ""}`, kind: "reward" });
    this.sendLog(sessionId);
  }

  // Uses a consumable the player carries; returns the health it restores.
  async useItem(sessionId: string, itemId: unknown): Promise<number | undefined> {
    const log = this.logs.get(sessionId);
    const def = typeof itemId === "string" ? itemDef(itemId) : undefined;
    if (!log || !def || def.kind !== "consumable" || !(await this.changeItems(log, { [def.id]: -1 }))) return undefined;
    this.sendLog(sessionId);
    return def.heals ?? 0;
  }

  // Wears a charm the player carries (null: takes it off).
  async equip(sessionId: string, slot: unknown, itemId: unknown): Promise<boolean> {
    const log = this.logs.get(sessionId);
    if (!log || slot !== "charm") return false;
    if (itemId !== null) {
      const def = typeof itemId === "string" ? itemDef(itemId) : undefined;
      if (!def || def.kind !== "charm" || !log.items.get(def.id)) return false;
      log.equipment.set(slot, def.id);
    } else {
      log.equipment.delete(slot);
    }
    if (log.characterId && this.storage) await this.storage.setEquipment(log.characterId, slot, itemId === null ? null : String(itemId));
    this.sendStats(sessionId);
    this.sendLog(sessionId);
    return true;
  }

  // A dialogue choice's trade or craft. False if it can't be done.
  private async act(sessionId: string, npc: string, action: DialogueAction): Promise<boolean> {
    const log = this.logs.get(sessionId);
    if (!log) return false;
    if (action.kind === "buy") {
      const ware = WARES[npc]?.find((w) => w.item === action.item);
      if (!ware || !(await this.changeItems(log, { [ware.item]: 1 }, -ware.price))) return false;
      this.output.sendNotice(sessionId, { text: `Bought: ${ITEMS[ware.item].name} (−${ware.price} coins)`, kind: "reward" });
    } else if (action.kind === "sell") {
      const def = itemDef(action.item);
      if (!def || def.sellPrice <= 0 || !(await this.changeItems(log, { [def.id]: -1 }, def.sellPrice))) return false;
      this.output.sendNotice(sessionId, { text: `Sold: ${def.name} (+${def.sellPrice} coins)`, kind: "reward" });
    } else {
      const recipe = RECIPES[action.recipe];
      if (!recipe || recipe.npc !== npc) return false;
      const change: Record<string, number> = { [recipe.output]: 1 };
      for (const input of recipe.inputs) change[input.item] = (change[input.item] ?? 0) - input.count;
      if (!(await this.changeItems(log, change, -recipe.fee))) return false;
      this.output.sendNotice(sessionId, { text: `Made: ${ITEMS[recipe.output].name}`, kind: "reward" });
    }
    this.sendLog(sessionId);
    return true;
  }

  // What the server checks story gates against.
  story(sessionId: string): StoryState {
    const log = this.logs.get(sessionId);
    return { quests: log?.quests ?? new Map(), unlocks: log?.unlocks ?? new Set() };
  }

  // What an unsaved player takes with them to another map.
  unsavedProgress(sessionId: string): UnsavedProgress | undefined {
    const log = this.logs.get(sessionId);
    if (!log || log.characterId) return undefined;
    return { quests: [...log.quests.values()], coins: log.coins, xp: log.xp, unlocks: [...log.unlocks], items: Object.fromEntries(log.items), equipment: Object.fromEntries(log.equipment) };
  }

  removePlayer(sessionId: string): void {
    this.logs.delete(sessionId);
    this.conversations.delete(sessionId);
  }

  // The player pressed "interact" near an NPC. Returns what the NPC says,
  // or undefined if they're too far away or no such NPC is here.
  async talk(sessionId: string, npcName: unknown, position: GridPoint): Promise<DialogueMessage | undefined> {
    const log = this.logs.get(sessionId);
    const npc = this.npcs.find((m) => m.name === npcName);
    if (!log || !npc || Math.hypot(npc.x - position.x, npc.y - position.y) > TALK_RANGE) return undefined;
    this.conversations.delete(sessionId);
    // Phased: not here for this character.
    if (!meets(npc.properties.requires as Requirement | undefined, this.story(sessionId))) return undefined;
    const title = String(npc.properties.displayName ?? npc.name);

    // A quest step waiting on this conversation.
    for (const state of log.quests.values()) {
      const quest = QUESTS[state.questId];
      const step = quest.steps.find((s) => s.id === state.stepId);
      if (state.status !== "active" || step?.kind !== "talk" || step.npc !== npc.name) continue;
      await this.apply(sessionId, log, { kind: "talk", npc: npc.name }, state.questId);
      return { npc: npc.name, title, lines: step.lines, keys: keysFor(step.lines, (i) => stepKey(quest.id, step.id, i)) };
    }
    // Quests this NPC gives, in order: one under way is mentioned; the next
    // one available is offered; after the last, its closing words.
    let lastCompleted: (typeof QUESTS)[string] | undefined;
    for (const quest of Object.values(QUESTS).filter((q) => q.giver === npc.name)) {
      const state = log.quests.get(quest.id);
      if (state?.status === "active") return { npc: npc.name, title, lines: quest.reminder, keys: keysFor(quest.reminder, (i) => questKey(quest.id, "reminder", i)) };
      if (state?.status === "completed") {
        lastCompleted = quest;
        continue;
      }
      if (!quest.after || log.quests.get(quest.after)?.status === "completed") {
        return { npc: npc.name, title, lines: quest.offer, keys: keysFor(quest.offer, (i) => questKey(quest.id, "offer", i)), offer: { questId: quest.id, title: quest.title } };
      }
    }
    // Otherwise their conversation tree, if they have one.
    const entry = dialogueEntry(npc.name, this.story(sessionId));
    if (entry) return this.dialogueNode(sessionId, npc.name, title, entry);
    if (lastCompleted) {
      const done = lastCompleted;
      return { npc: npc.name, title, lines: done.afterwards, keys: keysFor(done.afterwards, (i) => questKey(done.id, "afterwards", i)) };
    }
    const fallback = this.fallbackLines(npc.name);
    return fallback ? { npc: npc.name, title: fallback.title, lines: fallback.lines, keys: keysFor(fallback.lines, (i) => placeKey(this.sceneId, npc.name, i)) } : undefined;
  }

  // The player chose a reply in a conversation. Checked like talking (they
  // must still be by the NPC, who must be there for them), and the choice
  // must be one this character may make at that node. Returns the next
  // node, or undefined (the conversation ends, or the choice was invalid).
  async choose(sessionId: string, npcName: unknown, node: unknown, choice: unknown, position: GridPoint): Promise<DialogueMessage | undefined> {
    const npc = this.npcs.find((m) => m.name === npcName);
    if (!this.logs.has(sessionId) || !npc || typeof node !== "string" || Math.hypot(npc.x - position.x, npc.y - position.y) > TALK_RANGE) return undefined;
    // Only from where this player's conversation actually is.
    const at = this.conversations.get(sessionId);
    if (at?.npc !== npc.name || at.node !== node) return undefined;
    const story = this.story(sessionId);
    if (!meets(npc.properties.requires as Requirement | undefined, story)) return undefined;
    const picked = choiceAt(npc.name, node, choice, story);
    // (An invalid reply changes nothing; a farewell ends the conversation.)
    if (!picked) return undefined;
    this.conversations.delete(sessionId);
    const done = picked.action ? await this.act(sessionId, npc.name, picked.action) : true;
    const next = done ? picked.next : picked.fail ?? node;
    if (!next) return undefined;
    return this.dialogueNode(sessionId, npc.name, String(npc.properties.displayName ?? npc.name), next);
  }

  private dialogueNode(sessionId: string, npc: string, title: string, node: string): DialogueMessage | undefined {
    const lines = DIALOGUES[npc]?.nodes[node]?.lines;
    if (!lines) return undefined;
    this.conversations.set(sessionId, { npc, node });
    const choices = availableChoices(npc, node, this.story(sessionId)).map((c) => ({ id: c.id, text: c.text, key: choiceKey(npc, node, c.id), ...(c.next ? {} : { ends: true }) }));
    return { npc, title, lines, keys: keysFor(lines, (i) => dialogueKey(npc, node, i)), node, choices };
  }

  // The player examined a place (an interaction without an NPC). Returns
  // what they find, or undefined if they're too far or it isn't there for
  // them (phasing).
  async inspect(sessionId: string, targetId: unknown, position: GridPoint): Promise<DialogueMessage | undefined> {
    const log = this.logs.get(sessionId);
    const place = this.interactions.find((i) => i.id === targetId);
    if (!log || !place || Math.hypot(place.x - position.x, place.y - position.y) > place.radius + 1) return undefined;
    if (!meets(place.requires, this.story(sessionId))) return undefined;
    for (const state of log.quests.values()) {
      const step = QUESTS[state.questId].steps.find((s) => s.id === state.stepId);
      if (state.status !== "active" || step?.kind !== "inspect" || !step.targets.includes(place.id)) continue;
      const special = step.lines?.[place.id];
      const lines = special ?? place.lines;
      const keys = special ? keysFor(special, (i) => stepKey(state.questId, step.id, i, place.id)) : keysFor(place.lines, (i) => placeKey(this.sceneId, place.id, i));
      await this.apply(sessionId, log, { kind: "inspect", target: place.id }, state.questId);
      return { npc: place.id, title: place.title, lines, keys };
    }
    return { npc: place.id, title: place.title, lines: place.lines, keys: keysFor(place.lines, (i) => placeKey(this.sceneId, place.id, i)) };
  }

  // The player accepted a quest offer; they must still be by its giver.
  async accept(sessionId: string, questId: unknown, position: GridPoint): Promise<boolean> {
    const log = this.logs.get(sessionId);
    if (!log || !isQuestId(questId) || log.quests.has(questId)) return false;
    const quest = QUESTS[questId];
    if (quest.after && log.quests.get(quest.after)?.status !== "completed") return false;
    const giver = this.npcs.find((m) => m.name === quest.giver);
    if (!giver || Math.hypot(giver.x - position.x, giver.y - position.y) > TALK_RANGE) return false;
    const state = startQuest(quest);
    log.quests.set(questId, state);
    await this.save(log, state);
    this.output.sendNotice(sessionId, { text: `New quest: ${quest.title}`, kind: "objective" });
    this.sendLog(sessionId);
    return true;
  }

  // Each step of the room's loop (cheap: only active visit steps on this map).
  async checkVisits(sessionId: string, position: GridPoint): Promise<void> {
    const log = this.logs.get(sessionId);
    if (!log) return;
    for (const state of log.quests.values()) {
      const step = QUESTS[state.questId].steps.find((s) => s.id === state.stepId);
      if (state.status === "active" && step?.kind === "visit" && step.mapId === this.mapId) {
        await this.apply(sessionId, log, { kind: "visit", mapId: this.mapId, x: position.x, y: position.y }, state.questId);
      }
    }
  }

  async defeated(sessionId: string, enemy: string): Promise<void> {
    const log = this.logs.get(sessionId);
    if (!log) return;
    for (const questId of [...log.quests.keys()]) await this.apply(sessionId, log, { kind: "defeat", enemy }, questId);
  }

  logFor(sessionId: string): QuestLogMessage | undefined {
    const log = this.logs.get(sessionId);
    if (!log) return undefined;
    return {
      quests: [...log.quests.values()].map((state) => ({
        id: state.questId,
        title: QUESTS[state.questId].title,
        status: state.status,
        objective: objectiveText(QUESTS[state.questId], state),
      })),
      coins: log.coins,
      xp: log.xp,
      states: [...log.quests.values()],
      unlocks: [...log.unlocks],
      level: levelForXp(log.xp),
      items: [...log.items].map(([id, count]) => ({ id, count })),
      equipment: Object.fromEntries(log.equipment),
    };
  }

  private async apply(sessionId: string, log: Log, event: QuestEvent, questId: string): Promise<void> {
    const state = log.quests.get(questId);
    if (!state) return;
    const quest = QUESTS[questId];
    const result = applyQuestEvent(quest, state, event);
    if (!result.progressed) return;
    log.quests.set(questId, result.state);
    await this.save(log, result.state);
    if (result.completedQuest) {
      const levelBefore = levelForXp(log.xp);
      if (log.characterId && this.storage) {
        const totals = await this.storage.addRewards(log.characterId, quest.reward.coins, quest.reward.xp);
        log.coins = totals.coins;
        log.xp = totals.xp;
      } else {
        log.coins += quest.reward.coins;
        log.xp += quest.reward.xp;
      }
      for (const unlock of quest.reward.unlocks ?? []) {
        log.unlocks.add(unlockKey(unlock));
        if (log.characterId && this.storage) await this.storage.addUnlock(log.characterId, unlock.kind, unlock.id);
      }
      this.output.sendNotice(sessionId, { text: `Quest complete: ${quest.title}`, kind: "complete" });
      this.output.sendNotice(sessionId, { text: `+${quest.reward.coins} coins · +${quest.reward.xp} experience`, kind: "reward" });
      const level = levelForXp(log.xp);
      if (level > levelBefore) {
        this.output.sendNotice(sessionId, { text: `Level ${level}! Health +${maxHpForLevel(level) - maxHpForLevel(levelBefore)}`, kind: "complete" });
        this.sendStats(sessionId);
      }
    } else if (result.completedStep) {
      this.output.sendNotice(sessionId, { text: `${objectiveText(quest, result.state)}`, kind: "objective" });
    }
    this.sendLog(sessionId);
  }

  private async save(log: Log, state: QuestState): Promise<void> {
    if (!log.characterId || !this.storage) return;
    try {
      await this.storage.saveQuest(log.characterId, state);
    } catch (error) {
      console.error("Could not save quest progress:", error);
    }
  }

  private sendLog(sessionId: string): void {
    const log = this.logFor(sessionId);
    if (log) this.output.sendLog(sessionId, log);
  }
}
