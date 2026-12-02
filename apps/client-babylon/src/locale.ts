import { isLocale, translate, type Locale, type Strings } from "../../../shared/i18n";

// The player's language: ?lang=am, else what they chose before, else
// English. Text arrives in English with a key per line (shared/i18n.ts);
// this looks each key up in the locale's table (public/locales/<lang>.json),
// falling back to the English for anything not yet translated.
const KEY = "ashenweave.locale";
let strings: Strings | undefined;

export function currentLocale(): Locale {
  const asked = new URLSearchParams(window.location.search).get("lang");
  if (isLocale(asked)) {
    try { localStorage.setItem(KEY, asked); } catch { /* storage blocked */ }
    return asked;
  }
  try {
    const saved = localStorage.getItem(KEY);
    if (isLocale(saved)) return saved;
  } catch { /* storage blocked */ }
  return "en";
}

// Loads the table once (English needs none). A missing or broken table
// leaves everything in English.
export async function loadStrings(): Promise<void> {
  const locale = currentLocale();
  if (locale === "en" || strings) return;
  try {
    const response = await fetch(`/locales/${locale}.json`);
    if (response.ok) strings = (await response.json()) as Strings;
  } catch {
    strings = undefined;
  }
}

export const t = (key: string | undefined, english: string): string => translate(strings, key, english);
