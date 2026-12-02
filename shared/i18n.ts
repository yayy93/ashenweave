// Localisation foundation. Game text is authored in English, in place (quest
// data, dialogue trees, layouts); each line also gets a stable key, and the
// server sends both. Clients show a translation for the key when their
// locale has one, else the English. Translators work from the extracted
// list of every key and its English source (tools/i18n/extract.ts ->
// docs/i18n/strings.en.json).
//
// Amharic is planned. Its table is empty until a human translator fills it:
// machine translation isn't good enough for the story's voice, and
// Ethiopic script needs a font with Ge'ez coverage (to be self-hosted).
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

export const LOCALES = {
  en: { name: "English", dir: "ltr" },
  am: { name: "አማርኛ", dir: "ltr" },
} as const;

export type Locale = keyof typeof LOCALES;

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && Object.hasOwn(LOCALES, value);
}

// A translation table: key -> text.
export type Strings = Record<string, string>;

export function translate(table: Strings | undefined, key: string | undefined, english: string): string {
  return (key && table?.[key]) || english;
}

// Keys for quest and place text (dialogue keys are in dialogue.ts).
export const questKey = (questId: string, part: "offer" | "reminder" | "afterwards", line: number) => `quest.${questId}.${part}.${line}`;
export const stepKey = (questId: string, stepId: string, line: number, target?: string) =>
  target ? `quest.${questId}.${stepId}.${target}.${line}` : `quest.${questId}.${stepId}.${line}`;
export const placeKey = (sceneId: string, interactionId: string, line: number) => `place.${sceneId}.${interactionId}.${line}`;
export const keysFor = (lines: string[], key: (line: number) => string) => lines.map((_, i) => key(i));
