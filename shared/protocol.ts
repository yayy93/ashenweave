// Messages and rules both sides of the connection must agree on.
// Plain TypeScript only: no Phaser or Colyseus imports.

import type { Facing } from "./facing.js";

export const SERVER_PORT = 2567;

// Each map has its own room type, so a client can only join maps the server
// defines (see shared/regions.ts).
export function roomNameForMap(mapId: string): string {
  return `map-${mapId}`;
}

// Message names, so client and server can't drift apart.
export const Messages = {
  // client -> server: AttackRequest (or nothing: attack the way the player
  // faces). server -> other clients: AttackRelay.
  attack: "attack",
  // server -> one client: TravelOrder. The player walked into an open exit.
  travel: "travel",
  // server -> one client: Discovered. A saved character found a new place.
  discovered: "discovered",
  // client -> server: InteractRequest. The player pressed interact by an NPC.
  // server -> that client: DialogueMessage (shared/quests.ts).
  interact: "interact",
  dialogue: "dialogue",
  // client -> server: a dodge (no payload; refused without the stamina or
  // during the cooldown), and GuardRequest (raise or lower a shield).
  dodge: "dodge",
  guard: "guard",
  // client -> server: UseItemRequest (a consumable), EquipRequest (a charm
  // worn, or taken off with item null).
  useItem: "use-item",
  equip: "equip",
  // client -> server: DialogueChoiceRequest, a reply chosen in a
  // conversation; answered with the next DialogueMessage (or nothing: it ends).
  dialogueChoice: "dialogue-choice",
  // client -> server: QuestAcceptRequest, after a dialogue's offer.
  questAccept: "quest-accept",
  // server -> one client: QuestLogMessage (whenever it changes) and
  // QuestNotice (objective done, quest complete, reward).
  questLog: "quest-log",
  questNotice: "quest-notice",
  // server -> everyone in the room: HitEvent (shared/combat.ts).
  hit: "hit",
  // server -> everyone: Telegraph (shared/combat.ts), a boss attack about
  // to land where it shows.
  telegraph: "telegraph",
  // Parties. client -> server: PartyInviteRequest, PartyAcceptRequest,
  // "party-leave". server -> client: "party-invite" { from, name } and
  // "party" (PartyView or null).
  partyInviteRequest: "party-invite-request",
  partyAccept: "party-accept",
  partyLeave: "party-leave",
  partyInvite: "party-invite",
  party: "party",
} as const;

export interface InteractRequest {
  // The NPC's marker name (e.g. "elder-akilu").
  npc: string;
}

export interface PartyInviteRequest {
  // The session ID of a player in the same room.
  target: string;
}

export interface PartyAcceptRequest {
  from: string;
}

export interface UseItemRequest {
  item: string;
}

export interface EquipRequest {
  slot: string;
  item: string | null;
}

export interface GuardRequest {
  on: boolean;
}

export interface QuestAcceptRequest {
  questId: string;
}

// Sent to a player with a saved character the first time they reach a
// region or location.
export interface Discovered {
  kind: "region" | "location";
  id: string;
  name: string;
}

// The direction a player attacks in, encoded like a MoveInput
// (shared/movement.ts). Only turns them: reach and damage are the server's.
export interface AttackRequest {
  dx?: unknown;
  dy?: unknown;
}

// Sent to everyone else when a player's attack is accepted.
export interface AttackRelay {
  sessionId: string;
  // Which weapon (shared/weapons.ts), and the direction of the attack
  // (ground-plane radians, 0 = east, PI/2 = south).
  weapon: string;
  heading: number;
}

// Sent to a player who walked into an open exit. The server has frozen them
// in the current room; the client joins `toMap`'s room presenting `ticket`
// (a single-use pass, valid for TRAVEL_TICKET_TTL_MS) and then leaves.
export interface TravelOrder {
  toMap: string;
  toSpawn: string;
  ticket: string;
  // For a private instance: present it with the ticket when joining.
  instanceKey?: string;
}

export const TRAVEL_TICKET_TTL_MS = 30_000;

// What a client may ask for when joining. Only a request; the server
// validates everything.
export interface JoinOptions {
  // Play a saved character: the account's sign-in token (see
  // shared/characterRecords.ts) and the character's ID. The server checks
  // the account owns it and places them where they were saved.
  authToken?: unknown;
  characterRecordId?: unknown;
  // Without a saved character (development, the Phaser client): one of the
  // preset characters, not saved anywhere.
  characterId?: unknown;
  // From a TravelOrder. A valid ticket places the player at the exit's
  // arrival point, keeping their name and character; an invalid one is
  // refused.
  travelTicket?: unknown;
  // A private instance's key, from the TravelOrder (must match the ticket).
  instanceKey?: unknown;
}

// One player's synchronised state (State.players on the server, see
// apps/server/src/schema.ts). Clients read it through Colyseus state sync.
export interface PlayerSnapshot {
  x: number;
  y: number;
  name: string;
  isMoving: boolean;
  // Decided by the server from the player's input. Kept unchanged while the
  // player stands still, so they keep looking the way they were going.
  facing: Facing;
  // Which character to draw. Visual identity only; no effect on movement
  // or collision.
  characterId: string;
  // How the 3D client draws them: a JSON-encoded Appearance
  // (shared/appearance.ts), set by the server from the saved character or
  // the preset. Clients must validate it like any network input.
  appearance: string;
  // Which way the player faces, in any direction (ground-plane radians,
  // 0 = east, PI/2 = south). `facing` is the same, to the nearest of four.
  heading: number;
  hp: number;
  maxHp: number;
  dead: boolean;
  // Spent dodging and blocking (shared/combat.ts STAMINA); holding a shield up.
  stamina: number;
  guarding: boolean;
}

// A hostile creature (State.enemies).
export interface EnemySnapshot {
  kind: string;
  x: number;
  y: number;
  heading: number;
  hp: number;
  maxHp: number;
  mode: "idle" | "chase" | "attack" | "dead";
}

export const ATTACK_COOLDOWN_MS = 400;

// Fixed simulation step: the server applies one input per player and sends
// one state patch per step; clients predict at the same rate.
export const SERVER_TICK_MS = 50;
