// Character IDs the server accepts. The client's roster (src/characters/roster.ts)
// supplies the artwork for each one.
// Plain TypeScript only: no Phaser or Colyseus imports.

// "highland-scout" is an appearance for the Babylon.js prototype; the Phaser
// client draws unknown IDs with its default art.
export const CHARACTER_IDS = ["royal-guard", "highland-scout"] as const;

export type CharacterId = (typeof CHARACTER_IDS)[number];

export const DEFAULT_CHARACTER_ID: CharacterId = "royal-guard";

// Checks untrusted input (e.g. a client's join request) against the list.
export function isCharacterId(value: unknown): value is CharacterId {
  return typeof value === "string" && (CHARACTER_IDS as readonly string[]).includes(value);
}
