// Persistent characters as both sides see them: naming rules, limits and the
// shapes the character API sends. The server stores characters
// (apps/server/src/persistence/) and checks every request with these rules;
// clients use them to explain problems before sending.
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

import type { Appearance } from "./appearance.js";
import type { Facing } from "./facing.js";

export const MAX_CHARACTERS_PER_ACCOUNT = 6;
export const CHARACTER_NAME_MIN = 3;
export const CHARACTER_NAME_MAX = 16;

// Names players may not take: the village's NPCs and words that would
// impersonate the game or its staff. Compared case-insensitively.
const RESERVED_NAMES = ["akilu", "biftu", "wosen", "admin", "moderator", "gamemaster", "ashenweave", "wanderer"];

// The form names are stored and compared in: Unicode-normalised, single
// spaces, trimmed. Two names that normalise to the same lower-case text
// count as the same name.
export function normaliseCharacterName(raw: string): string {
  return raw.normalize("NFC").replace(/\s+/g, " ").trim();
}

export function nameKey(name: string): string {
  return normaliseCharacterName(name).toLocaleLowerCase("en");
}

// Why a name is unacceptable, or undefined if it is fine (uniqueness is
// checked by the server). Letters from any script; words joined by single
// spaces, apostrophes or hyphens.
export function characterNameProblem(raw: unknown): string | undefined {
  if (typeof raw !== "string") return "Choose a name.";
  const name = normaliseCharacterName(raw);
  const length = [...name].length;
  if (length < CHARACTER_NAME_MIN) return `Names need at least ${CHARACTER_NAME_MIN} letters.`;
  if (length > CHARACTER_NAME_MAX) return `Names can be at most ${CHARACTER_NAME_MAX} characters.`;
  if (!/^\p{L}[\p{L}\p{M}]*(?:[ '’-]\p{L}[\p{L}\p{M}]*)*$/u.test(name)) {
    return "Use letters only, with single spaces, apostrophes or hyphens between words.";
  }
  const key = nameKey(name);
  if (RESERVED_NAMES.some((reserved) => key === reserved || key.split(/[ '’-]/).includes(reserved))) {
    return "That name is reserved.";
  }
  return undefined;
}

// A character as listed on the selection screen.
export type CharacterSummary = {
  id: string;
  name: string;
  appearance: Appearance;
  // Where they were when last saved.
  mapId: string;
  x: number;
  y: number;
  facing: Facing;
  // Display names of the regions and locations they have found.
  discoveries: { kind: "region" | "location"; id: string; name: string }[];
  coins: number;
  xp: number;
  createdAt: string;
  lastPlayedAt: string | null;
};

// Character API (HTTP, same port as the game server). Every request except
// creating a guest identity carries `Authorization: Bearer <token>`.
export const API = {
  guest: "/api/guest",
  characters: "/api/characters",
} as const;

export type GuestResponse = { token: string; accountId: string };
export type CreateCharacterRequest = { name: string; appearance: Appearance };
export type ApiError = { error: string };
