import { openExitAt, type OpenExit } from "../../../../shared/maps/exits.js";
import type { GridPoint, WorldMap } from "../../../../shared/maps/WorldMap.js";

export type Departure = {
  sessionId: string;
  exit: OpenExit;
};

// Notices players standing in an open exit after movement. Each player
// departs once: after that they wait, frozen, for their client to move them
// to the destination room.
export class TravelSystem {
  private readonly world: WorldMap;
  private readonly departing = new Set<string>();

  constructor(world: WorldMap) {
    this.world = world;
  }

  // `canUse` decides story-gated exits: a player who may not pass isn't
  // stopped, and `refused` is told (the room explains why).
  step(players: Map<string, GridPoint>, canUse: (sessionId: string, exit: OpenExit) => boolean = () => true, refused?: (sessionId: string, exit: OpenExit) => void): Departure[] {
    const departures: Departure[] = [];
    for (const [sessionId, position] of players) {
      if (this.departing.has(sessionId)) continue;
      const exit = openExitAt(this.world, position);
      if (!exit) continue;
      if (!canUse(sessionId, exit)) {
        refused?.(sessionId, exit);
        continue;
      }
      this.departing.add(sessionId);
      departures.push({ sessionId, exit });
    }
    return departures;
  }

  isDeparting(sessionId: string): boolean {
    return this.departing.has(sessionId);
  }

  removePlayer(sessionId: string): void {
    this.departing.delete(sessionId);
  }
}
