import type { Appearance } from "../../../../shared/appearance.js";
import type { Facing } from "../../../../shared/facing.js";
import type { QuestState } from "../../../../shared/quests.js";

// Where the game keeps what must survive a restart. Authentication
// (accounts and their credentials) is kept apart from character identity:
// an account owns characters, but a character's ID, name and progress don't
// depend on how its owner signs in, so guest sign-in can later be replaced
// by real accounts without touching characters.
//
// Every method is async so a networked database (PostgreSQL) can implement
// the same interface; the SQLite version (sqliteStorage.ts) is for local
// development.

export type AccountKind = "guest";

export type Account = {
  id: string;
  kind: AccountKind;
  createdAt: string;
};

export type CharacterRecord = {
  id: string;
  accountId: string;
  name: string;
  appearance: Appearance;
  mapId: string;
  x: number;
  y: number;
  facing: Facing;
  coins: number;
  xp: number;
  createdAt: string;
  lastPlayedAt: string | null;
};

export type SavedPosition = { mapId: string; x: number; y: number; facing: Facing };

export type Discovery = { kind: "region" | "location"; placeId: string; discoveredAt: string };

export type NewCharacter = {
  accountId: string;
  name: string;
  appearance: Appearance;
  position: SavedPosition;
};

// Thrown when a name is already taken (compared case-insensitively).
export class NameTakenError extends Error {
  constructor(name: string) {
    super(`The name ${name} is taken`);
    this.name = "NameTakenError";
  }
}

export interface GameStorage {
  // Creates an account with a sign-in credential. Only a hash of the token
  // is stored; the caller hands the token itself to the player once.
  createGuestAccount(tokenHash: string): Promise<Account>;
  // The account a credential belongs to, if any.
  accountForToken(tokenHash: string): Promise<Account | undefined>;

  listCharacters(accountId: string): Promise<CharacterRecord[]>;
  countCharacters(accountId: string): Promise<number>;
  getCharacter(characterId: string): Promise<CharacterRecord | undefined>;
  // Throws NameTakenError if the name is in use.
  createCharacter(character: NewCharacter): Promise<CharacterRecord>;
  // Removes the character and its progress, if the account owns it.
  deleteCharacter(accountId: string, characterId: string): Promise<boolean>;

  savePosition(characterId: string, position: SavedPosition): Promise<void>;
  markPlayed(characterId: string): Promise<void>;
  // Records a discovery; returns false if it was already known.
  addDiscovery(characterId: string, kind: Discovery["kind"], placeId: string): Promise<boolean>;
  listDiscoveries(characterId: string): Promise<Discovery[]>;

  listQuests(characterId: string): Promise<QuestState[]>;
  saveQuest(characterId: string, state: QuestState): Promise<void>;
  listUnlocks(characterId: string): Promise<{ kind: string; id: string }[]>;
  // Records an unlock; returns false if it was already held.
  addUnlock(characterId: string, kind: string, id: string): Promise<boolean>;
  // Adds to the character's coins and experience; returns the new totals.
  addRewards(characterId: string, coins: number, xp: number): Promise<{ coins: number; xp: number }>;

  // Items carried: item ID -> count.
  listItems(characterId: string): Promise<Record<string, number>>;
  // Applies item and coin changes together, or not at all: returns false
  // (changing nothing) if any count or the coins would go below zero.
  changeItems(characterId: string, items: Record<string, number>, coins?: number): Promise<boolean>;
  listEquipment(characterId: string): Promise<Record<string, string>>;
  // Wears an item in a slot (null: takes it off).
  setEquipment(characterId: string, slot: string, itemId: string | null): Promise<void>;

  // Copies the database to `path` while it stays in use.
  backup(path: string): Promise<void>;
  close(): Promise<void>;
}
