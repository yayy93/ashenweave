import { randomUUID } from "node:crypto";
import type { Facing } from "../../../../shared/facing.js";
import { TRAVEL_TICKET_TTL_MS } from "../../../../shared/protocol.js";
import type { QuestState } from "../../../../shared/quests.js";

// Everything the destination room needs to carry a player over.
export type Arrival = {
  toMap: string;
  toSpawn: string;
  name: string;
  characterId: string;
  appearance: string;
  facing: Facing;
  // The saved character travelling, if any; the destination keeps saving it.
  characterRecordId?: string;
  // An unsaved (preset) player's progress, carried to the next map but
  // never stored. Saved characters' progress comes from storage instead.
  unsavedProgress?: { quests: QuestState[]; coins: number; xp: number; unlocks?: string[]; items?: Record<string, number>; equipment?: Record<string, string> };
  // For an instanced destination: which private copy (set by the server).
  instanceKey?: string;
};

type Entry = Arrival & { expiresAt: number };

// Single-use passes from one map's room to another's. The room a player
// leaves issues one when they walk into an open exit; the destination room
// redeems it when they join, so a client can never pick its own arrival
// point or identity.
export class TravelTickets {
  private readonly tickets = new Map<string, Entry>();
  private readonly ttlMs: number;

  constructor(ttlMs = TRAVEL_TICKET_TTL_MS) {
    this.ttlMs = ttlMs;
  }

  issue(arrival: Arrival, now: number): string {
    this.prune(now);
    const ticket = randomUUID();
    this.tickets.set(ticket, { ...arrival, expiresAt: now + this.ttlMs });
    return ticket;
  }

  // The arrival a ticket grants on `mapId`, or undefined. A ticket is spent
  // by the first attempt to use it, whether or not that attempt succeeds.
  redeem(ticket: unknown, mapId: string, now: number): Arrival | undefined {
    if (typeof ticket !== "string") return undefined;
    const entry = this.tickets.get(ticket);
    if (!entry) return undefined;
    this.tickets.delete(ticket);
    if (now > entry.expiresAt || entry.toMap !== mapId) return undefined;
    const { expiresAt: _expiresAt, ...arrival } = entry;
    return arrival;
  }

  get size(): number {
    return this.tickets.size;
  }

  private prune(now: number): void {
    for (const [ticket, entry] of this.tickets) {
      if (now > entry.expiresAt) this.tickets.delete(ticket);
    }
  }
}

// One per server process, shared by every map's rooms. (Several server
// processes would need a shared store instead, e.g. Redis.)
export const travelTickets = new TravelTickets();
