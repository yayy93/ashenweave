import type { IncomingMessage, ServerResponse } from "node:http";
import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { linkProblems } from "../../../shared/maps/exits.js";
import { roomNameForMap } from "../../../shared/protocol.js";
import { MAPS, SCENE_MAPS, sceneMap } from "../../../shared/regions.js";
import { handleCharacterApi } from "./characters/characterApi.js";
import { CharacterService } from "./characters/characterService.js";
import { OnlineCharacters } from "./characters/onlineCharacters.js";
import { loadMap } from "./maps/mapRepository.js";
import type { Persistence } from "./persistence/persistence.js";
import type { GameStorage } from "./persistence/storage.js";
import { AshenweaveRoom } from "./rooms/AshenweaveRoom.js";

// Where new characters begin: the 3D Highland Village.
export const START_MAP = "highland-village-3d" as const;

export type GameServerOptions = {
  // Development only: delay every message by this many ms to test how the
  // game behaves on a slow connection.
  simulatedLatencyMs?: number;
  // Exit the process cleanly on SIGINT/SIGTERM. Off for tests, which start
  // and stop servers inside their own process.
  handleShutdownSignals?: boolean;
  // Saves accounts and characters. Without it, only unsaved preset
  // characters can play and the character API is not served.
  storage?: GameStorage;
};

// Builds the game server with every room defined, without listening yet, so
// the dev entry point and the automated tests start the same server.
export function createGameServer(options: GameServerOptions = {}): Server {
  const persistence: Persistence | undefined = options.storage && {
    storage: options.storage,
    characters: new CharacterService(options.storage, { mapId: START_MAP, ...loadMap(START_MAP).world.spawns.default, facing: "down" }),
    online: new OnlineCharacters(),
  };

  const gameServer = new Server({
    transport: new WebSocketTransport(),
    gracefullyShutdown: options.handleShutdownSignals ?? true,
    express: persistence && ((app) => {
      app.use((req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void) => {
        handleCharacterApi(persistence.characters, req, res).then((handled) => handled || next(), next);
      });
    }),
  });

  // One room type per map. The map ID comes from these server-side options,
  // which override anything a client sends. Maps are loaded up front, and
  // the exits between them checked, so a broken map or link stops the
  // server at startup instead of when someone joins or travels.
  const ids = [...Object.keys(MAPS), ...Object.keys(SCENE_MAPS)] as (keyof typeof MAPS | keyof typeof SCENE_MAPS)[];
  const problems = linkProblems(Object.fromEntries(ids.map((id) => [id, loadMap(id).world])));
  if (problems.length > 0) throw new Error(`Broken links between maps:\n  ${problems.join("\n  ")}`);
  for (const id of ids) {
    const handler = gameServer.define(roomNameForMap(id), AshenweaveRoom, { mapId: id, persistence });
    // Private copies: one room per instance key (issued only by the server,
    // in travel tickets).
    if (sceneMap(id)?.instanced) handler.filterBy(["instanceKey"]);
  }

  const latency = options.simulatedLatencyMs ?? 0;
  if (latency > 0) {
    gameServer.simulateLatency(latency);
    console.log(`Simulating ${latency} ms latency`);
  }

  return gameServer;
}
