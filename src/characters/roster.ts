import type { CharacterDefinition } from "./types";

// White-cloaked Royal Guard (spear and shield), cut out from the turnaround
// in art/reference/Warriors.png. Rebuild the sheet with:
//   python3 tools/art/build_character_sheet.py art/characters/royal-guard/sheet.json
// Frames: 0 = front, 1 = side (facing left), 2 = back.
export const ROYAL_GUARD: CharacterDefinition = {
  id: "royal-guard",
  displayName: "Royal Guard",
  sheet: {
    key: "character-royal-guard",
    url: "assets/characters/royal-guard.png",
    frameWidth: 76,
    frameHeight: 176,
  },
  facings: {
    down: { frame: 0 },
    left: { frame: 1 },
    right: { frame: 1, flipX: true },
    up: { frame: 2 },
  },
  // The sheet is exported at 2x display size so it stays sharp when the
  // canvas is scaled up.
  scale: 0.5,
  shadow: { width: 34, height: 12 },
};

export const CHARACTERS: Record<string, CharacterDefinition> = {
  [ROYAL_GUARD.id]: ROYAL_GUARD,
};

export const DEFAULT_CHARACTER = ROYAL_GUARD;

export function getCharacter(id: string | undefined): CharacterDefinition {
  // hasOwn so names like "__proto__" or "toString" fall back too.
  return id !== undefined && Object.hasOwn(CHARACTERS, id) ? CHARACTERS[id] : DEFAULT_CHARACTER;
}
