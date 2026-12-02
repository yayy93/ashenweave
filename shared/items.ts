// Items, loot, crafting and levels, as data. The server owns every change
// to a character's inventory, coins and equipment (apps/server/src/systems/
// quests.ts); clients only display them.
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

export type ItemKind = "material" | "consumable" | "charm";

export type ItemDefinition = {
  id: string;
  name: string;
  description: string;
  kind: ItemKind;
  // What a merchant pays for one (0: they won't buy it).
  sellPrice: number;
  // Consumables: health restored.
  heals?: number;
  // Charms (worn in the charm slot): a raised shield costs this fraction of
  // its usual stamina per blow.
  guardCost?: number;
};

export const ITEMS = {
  "hyena-hide": {
    id: "hyena-hide", name: "Hyena hide", kind: "material", sellPrice: 4,
    description: "A rough, spotted hide. Tanners and weavers both have uses for it.",
  },
  "frayed-thread": {
    id: "frayed-thread", name: "Frayed thread", kind: "material", sellPrice: 0,
    description: "Pale thread pulled from a frayed hyena as it came apart. It hums faintly against your fingers.",
  },
  "healing-salve": {
    id: "healing-salve", name: "Healing salve", kind: "consumable", sellPrice: 3, heals: 40,
    description: "Honey, ash and bitter herbs in a clay pot. Restores 40 health.",
  },
  "hide-guard": {
    id: "hide-guard", name: "Hide guard", kind: "charm", sellPrice: 12, guardCost: 0.6,
    description: "Hyena hide bound over the shield arm with frayed thread. Blocking costs 40% less stamina.",
  },
} as const satisfies Record<string, ItemDefinition>;

export type ItemId = keyof typeof ITEMS;

export function isItemId(value: unknown): value is ItemId {
  return typeof value === "string" && Object.hasOwn(ITEMS, value);
}

export function itemDef(id: string): ItemDefinition | undefined {
  return isItemId(id) ? ITEMS[id] : undefined;
}

// What each kind of enemy may drop, rolled per player credited with the
// kill. `chance` 0..1.
export const LOOT: Record<string, { item: ItemId; chance: number; count: number }[]> = {
  hyena: [{ item: "hyena-hide", chance: 0.6, count: 1 }],
  "frayed-hyena": [{ item: "frayed-thread", chance: 1, count: 1 }, { item: "hyena-hide", chance: 0.5, count: 1 }],
};

// Things an NPC sells, at what price.
export const WARES: Record<string, { item: ItemId; price: number }[]> = {
  "merchant-biftu": [{ item: "healing-salve", price: 10 }],
};

// Things a craftsperson makes from materials (and a fee).
export type Recipe = { id: string; npc: string; output: ItemId; inputs: { item: ItemId; count: number }[]; fee: number };

export const RECIPES: Record<string, Recipe> = {
  "hide-guard": { id: "hide-guard", npc: "weaver-tsedey", output: "hide-guard", inputs: [{ item: "hyena-hide", count: 2 }, { item: "frayed-thread", count: 1 }], fee: 5 },
};

// Equipment slots: one, for now.
export const EQUIPMENT_SLOTS = ["charm"] as const;
export type EquipmentSlot = (typeof EQUIPMENT_SLOTS)[number];

// Levels from experience: level n needs 100 * (n - 1)^1.6 xp.
export const MAX_LEVEL = 10;
export const xpForLevel = (level: number) => Math.round(100 * Math.pow(Math.max(0, level - 1), 1.6));

export function levelForXp(xp: number): number {
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpForLevel(level + 1)) level++;
  return level;
}

// Health grows with level.
export const maxHpForLevel = (level: number) => 100 + 8 * (level - 1);
