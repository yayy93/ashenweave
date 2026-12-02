import { BODY_TYPES, HAIRSTYLES, MAIN_HAND, OFF_HAND, OUTFITS, PALETTES, type Appearance } from "../../../../shared/appearance";

// What character creation offers, as data: each group edits one appearance
// field. Only values with artwork exist in shared/appearance.ts, so only
// those can appear here; adding an outfit, hairstyle, origin or class later
// means adding its value there (with parts) and a label here.

export type Choice<T> = { value: T; label: string; note?: string };

export type OptionGroup =
  | { kind: "choice"; key: keyof Appearance; title: string; choices: Choice<string>[]; when?: (a: Appearance) => boolean }
  | { kind: "swatch"; key: "hairColor" | "skinTone"; title: string; swatches: { value: string | number; colour: string; label: string }[] }
  | { kind: "toggle"; key: "beard"; title: string; label: string; when?: (a: Appearance) => boolean };

export type OptionTab = { id: string; title: string; groups: OptionGroup[] };

const labels = <T extends string>(values: readonly T[], names: Record<T, string>, notes: Partial<Record<T, string>> = {}): Choice<T>[] =>
  values.map((value) => ({ value, label: names[value], note: notes[value] }));

// Skin tones: the base textures are dark, lighter tones are a tint on them
// (CharacterRig), so the swatch colours approximate the rendered result.
const SKIN_TONES = [
  { value: 0.35, colour: "#c89a76", label: "Honey" },
  { value: 0.5, colour: "#b07e5a", label: "Amber" },
  { value: 0.62, colour: "#996a48", label: "Ochre" },
  { value: 0.74, colour: "#83573a", label: "Teak" },
  { value: 0.85, colour: "#6d462d", label: "Umber" },
  { value: 0.93, colour: "#5a3923", label: "Mahogany" },
  { value: 1, colour: "#472c1b", label: "Ebony" },
];

const HAIR_COLOURS = [
  { value: "#16110d", colour: "#16110d", label: "Raven" },
  { value: "#2a1c12", colour: "#2a1c12", label: "Dark brown" },
  { value: "#4a2f1c", colour: "#4a2f1c", label: "Chestnut" },
  { value: "#6b3f22", colour: "#6b3f22", label: "Henna" },
  { value: "#8a7f72", colour: "#8a7f72", label: "Ash grey" },
  { value: "#d8d4cc", colour: "#d8d4cc", label: "White" },
];

export const OPTION_TABS: OptionTab[] = [
  {
    id: "form",
    title: "Form",
    groups: [
      { kind: "choice", key: "body", title: "Body", choices: labels(BODY_TYPES, { male: "Masculine", female: "Feminine" }) },
      { kind: "swatch", key: "skinTone", title: "Skin tone", swatches: SKIN_TONES },
    ],
  },
  {
    id: "hair",
    title: "Hair",
    groups: [
      { kind: "choice", key: "hair", title: "Style", choices: labels(HAIRSTYLES, { "simple-parted": "Parted", buns: "Twin buns", long: "Long", buzzed: "Close-cropped", none: "Shaved" }) },
      { kind: "swatch", key: "hairColor", title: "Colour", swatches: HAIR_COLOURS },
      // The beard part is shaped for the masculine head.
      { kind: "toggle", key: "beard", title: "Beard", label: "Full beard", when: (a) => a.body === "male" },
    ],
  },
  {
    id: "attire",
    title: "Attire",
    groups: [
      { kind: "choice", key: "outfit", title: "Garments", choices: labels(OUTFITS, { highland: "Highland tunic", peasant: "Villager", ranger: "Ranger" }, { highland: "Woven-border cotton tunic and sash", peasant: "Wrapped tunic and trousers", ranger: "Leathers with pauldrons" }) },
      { kind: "choice", key: "palette", title: "Dyes", choices: labels(PALETTES, { highland: "Highland dyes", original: "Undyed" }, { highland: "Highland colours (crimson sash)", original: "Natural colours (indigo sash)" }) },
    ],
  },
  {
    id: "arms",
    title: "Arms",
    groups: [
      { kind: "choice", key: "mainHand", title: "Weapon", choices: labels(MAIN_HAND, { spear: "Leaf-bladed spear", none: "Empty-handed" }) },
      { kind: "choice", key: "offHand", title: "Off hand", choices: labels(OFF_HAND, { "round-shield": "Round hide shield", none: "Nothing" }) },
    ],
  },
];

// Keeps an appearance consistent with what the groups allow (e.g. no beard
// on a body that hides the option).
export function normaliseAppearance(a: Appearance): Appearance {
  return a.body === "male" ? a : { ...a, beard: false };
}

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

export function randomAppearance(): Appearance {
  return normaliseAppearance({
    body: pick(BODY_TYPES),
    outfit: pick(OUTFITS),
    palette: Math.random() < 0.75 ? "highland" : "original",
    hair: pick(HAIRSTYLES),
    beard: Math.random() < 0.5,
    hairColor: pick(HAIR_COLOURS.slice(0, 4)).value,
    skinTone: pick(SKIN_TONES).value,
    mainHand: Math.random() < 0.8 ? "spear" : "none",
    offHand: Math.random() < 0.6 ? "round-shield" : "none",
  });
}

// Name ideas for the dice button: original, drawn from Highland naming
// sounds rather than any real person.
const NAME_STARTS = ["Ama", "Bele", "Dagi", "Eleni", "Fasi", "Genet", "Hiru", "Kebe", "Lema", "Meron", "Nati", "Seble", "Tesfa", "Yared", "Zema"];
const NAME_ENDS = ["", "ye", "nesh", "ru", "wit", "lam", "kal", "dra", "tu", "mar"];
export function randomName(): string {
  return pick(NAME_STARTS) + pick(NAME_ENDS);
}
