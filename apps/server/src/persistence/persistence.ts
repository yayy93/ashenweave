import type { CharacterService } from "../characters/characterService.js";
import type { OnlineCharacters } from "../characters/onlineCharacters.js";
import type { GameStorage } from "./storage.js";

// What rooms and the character API need to save players: handed to every
// room by gameServer.ts. A server created without it (e.g. some tests)
// still runs, with unsaved preset characters only.
export type Persistence = {
  storage: GameStorage;
  characters: CharacterService;
  online: OnlineCharacters;
};
