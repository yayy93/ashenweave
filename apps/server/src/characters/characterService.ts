import { createHash, randomBytes } from "node:crypto";
import { isAppearance, type Appearance } from "../../../../shared/appearance.js";
import {
  characterNameProblem,
  MAX_CHARACTERS_PER_ACCOUNT,
  normaliseCharacterName,
  type CharacterSummary,
} from "../../../../shared/characterRecords.js";
import { placeName } from "../../../../shared/regions.js";
import type { Account, CharacterRecord, GameStorage, SavedPosition } from "../persistence/storage.js";
import { NameTakenError } from "../persistence/storage.js";

// A request the player got wrong, with a message fit to show them.
export class CharacterRequestError extends Error {
  constructor(readonly status: 400 | 401 | 403 | 404 | 409, message: string) {
    super(message);
    this.name = "CharacterRequestError";
  }
}

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

// Game rules for accounts and characters, on top of whichever storage the
// server runs with. Used by the character API (characterApi.ts) and by rooms
// when a player joins with a saved character.
export class CharacterService {
  constructor(
    private readonly storage: GameStorage,
    // Where new characters begin.
    private readonly startPosition: SavedPosition,
  ) {}

  // Development sign-in: a random secret the client keeps. Only its hash is
  // stored, so a copy of the database can't be used to sign in.
  async createGuest(): Promise<{ token: string; account: Account }> {
    const token = randomBytes(32).toString("base64url");
    const account = await this.storage.createGuestAccount(hashToken(token));
    return { token, account };
  }

  async authenticate(token: unknown): Promise<Account> {
    if (typeof token !== "string" || token.length < 20 || token.length > 200) throw new CharacterRequestError(401, "Sign in first.");
    const account = await this.storage.accountForToken(hashToken(token));
    if (!account) throw new CharacterRequestError(401, "Your sign-in is no longer valid.");
    return account;
  }

  async list(account: Account): Promise<CharacterSummary[]> {
    const characters = await this.storage.listCharacters(account.id);
    return Promise.all(characters.map((character) => this.summarise(character)));
  }

  async create(account: Account, name: unknown, appearance: unknown): Promise<CharacterSummary> {
    const problem = characterNameProblem(name);
    if (problem) throw new CharacterRequestError(400, problem);
    if (!isAppearance(appearance)) throw new CharacterRequestError(400, "That appearance isn't available.");
    if (await this.storage.countCharacters(account.id) >= MAX_CHARACTERS_PER_ACCOUNT) {
      throw new CharacterRequestError(409, `You can have at most ${MAX_CHARACTERS_PER_ACCOUNT} characters.`);
    }
    try {
      const record = await this.storage.createCharacter({
        accountId: account.id,
        name: normaliseCharacterName(name as string),
        appearance: pickAppearance(appearance),
        position: this.startPosition,
      });
      return this.summarise(record);
    } catch (error) {
      if (error instanceof NameTakenError) throw new CharacterRequestError(409, "Someone already has that name.");
      throw error;
    }
  }

  async delete(account: Account, characterId: unknown): Promise<void> {
    if (typeof characterId !== "string" || !(await this.storage.deleteCharacter(account.id, characterId))) {
      throw new CharacterRequestError(404, "No such character.");
    }
  }

  // The character a joining player asked to play, if they own it.
  async characterForPlay(token: unknown, characterId: unknown): Promise<CharacterRecord> {
    const account = await this.authenticate(token);
    const character = typeof characterId === "string" ? await this.storage.getCharacter(characterId) : undefined;
    if (!character || character.accountId !== account.id) throw new CharacterRequestError(403, "That character isn't yours.");
    return character;
  }

  private async summarise(character: CharacterRecord): Promise<CharacterSummary> {
    const discoveries = await this.storage.listDiscoveries(character.id);
    return {
      id: character.id,
      name: character.name,
      appearance: character.appearance,
      mapId: character.mapId,
      x: character.x,
      y: character.y,
      facing: character.facing,
      discoveries: discoveries.map((d) => ({ kind: d.kind, id: d.placeId, name: placeName(d.kind, d.placeId) ?? d.placeId })),
      coins: character.coins,
      xp: character.xp,
      createdAt: character.createdAt,
      lastPlayedAt: character.lastPlayedAt,
    };
  }
}

// Copies only the known fields, so nothing extra a client sent is stored.
function pickAppearance(a: Appearance): Appearance {
  return {
    body: a.body,
    outfit: a.outfit,
    palette: a.palette,
    hair: a.hair,
    beard: a.beard,
    hairColor: a.hairColor.toLowerCase(),
    skinTone: Math.round(a.skinTone * 1000) / 1000,
    mainHand: a.mainHand,
    offHand: a.offHand,
  };
}
