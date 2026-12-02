// How a character looks, as data: the foundation for character creation and
// for synchronising appearance between players. Every option corresponds to
// artwork that exists (apps/client-babylon/src/characters/CharacterRig.ts);
// don't add options without the parts to render them.
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

export const BODY_TYPES = ["male", "female"] as const;
// "highland": the original Highland tunic and sash (tools/blender/
// highland_tunic.py), worn over the CC0 trousers and footwear.
export const OUTFITS = ["highland", "peasant", "ranger"] as const;
export const PALETTES = ["highland", "original"] as const;
export const HAIRSTYLES = ["simple-parted", "buns", "long", "buzzed", "none"] as const;
export const MAIN_HAND = ["spear", "none"] as const;
export const OFF_HAND = ["round-shield", "none"] as const;

export type Appearance = {
  body: (typeof BODY_TYPES)[number];
  outfit: (typeof OUTFITS)[number];
  palette: (typeof PALETTES)[number];
  hair: (typeof HAIRSTYLES)[number];
  beard: boolean;
  // #rrggbb
  hairColor: string;
  // 0 = lightest skin, 1 = darkest (the base textures are dark; lighter
  // tones are a tint on them).
  skinTone: number;
  mainHand: (typeof MAIN_HAND)[number];
  offHand: (typeof OFF_HAND)[number];
};

const oneOf = <T extends readonly string[]>(list: T, value: unknown): value is T[number] =>
  typeof value === "string" && (list as readonly string[]).includes(value);

// Checks untrusted input (e.g. a character-creation request) field by field.
export function isAppearance(value: unknown): value is Appearance {
  if (typeof value !== "object" || value === null) return false;
  const a = value as Record<string, unknown>;
  return oneOf(BODY_TYPES, a.body) && oneOf(OUTFITS, a.outfit) && oneOf(PALETTES, a.palette) && oneOf(HAIRSTYLES, a.hair)
    && typeof a.beard === "boolean" && typeof a.hairColor === "string" && /^#[0-9a-f]{6}$/i.test(a.hairColor)
    && typeof a.skinTone === "number" && a.skinTone >= 0 && a.skinTone <= 1
    && oneOf(MAIN_HAND, a.mainHand) && oneOf(OFF_HAND, a.offHand);
}

// Until character creation exists: an appearance per character ID, and for
// the village NPCs by role.
export const APPEARANCE_PRESETS: Record<string, Appearance> = {
  "royal-guard": { body: "female", outfit: "peasant", palette: "highland", hair: "buns", beard: false, hairColor: "#1b1410", skinTone: 0.85, mainHand: "spear", offHand: "round-shield" },
  "highland-scout": { body: "male", outfit: "ranger", palette: "highland", hair: "simple-parted", beard: true, hairColor: "#16110d", skinTone: 0.95, mainHand: "spear", offHand: "none" },
  // Village people (Highland dress).
  "quest-giver": { body: "male", outfit: "highland", palette: "highland", hair: "buzzed", beard: true, hairColor: "#d8d4cc", skinTone: 0.9, mainHand: "none", offHand: "none" },
  trader: { body: "female", outfit: "highland", palette: "original", hair: "long", beard: false, hairColor: "#21170f", skinTone: 0.75, mainHand: "none", offHand: "none" },
  lore: { body: "male", outfit: "highland", palette: "original", hair: "simple-parted", beard: true, hairColor: "#9a948a", skinTone: 1, mainHand: "none", offHand: "none" },
  weaver: { body: "female", outfit: "highland", palette: "highland", hair: "buns", beard: false, hairColor: "#16110d", skinTone: 0.92, mainHand: "none", offHand: "none" },
  scholar: { body: "female", outfit: "highland", palette: "original", hair: "long", beard: false, hairColor: "#2a1c12", skinTone: 0.7, mainHand: "none", offHand: "none" },
  "guard-captain": { body: "male", outfit: "ranger", palette: "highland", hair: "buzzed", beard: true, hairColor: "#16110d", skinTone: 0.95, mainHand: "spear", offHand: "round-shield" },
  // The Age of the Loom-Wardens.
  "loom-warden": { body: "male", outfit: "highland", palette: "highland", hair: "none", beard: true, hairColor: "#8a7f72", skinTone: 0.85, mainHand: "none", offHand: "none" },
  "warden-guard": { body: "female", outfit: "highland", palette: "highland", hair: "buns", beard: false, hairColor: "#16110d", skinTone: 0.88, mainHand: "spear", offHand: "round-shield" },
  herder: { body: "male", outfit: "peasant", palette: "highland", hair: "simple-parted", beard: false, hairColor: "#2a1c12", skinTone: 0.9, mainHand: "none", offHand: "none" },
  "herder-woman": { body: "female", outfit: "peasant", palette: "original", hair: "buns", beard: false, hairColor: "#16110d", skinTone: 0.95, mainHand: "none", offHand: "none" },
};

export const DEFAULT_APPEARANCE = APPEARANCE_PRESETS["royal-guard"];
