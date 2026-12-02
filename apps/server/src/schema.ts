import { schema, t } from "@colyseus/schema";
import type { Facing } from "../../../shared/facing.js";

// Synchronised state. Colyseus sends clients only the fields that change.
// Field names and meanings match PlayerSnapshot in shared/protocol.ts.
export const Player = schema({
  x: t.number(),
  y: t.number(),
  name: t.string(),
  isMoving: t.boolean(),
  facing: t.string<Facing>(),
  characterId: t.string(),
  appearance: t.string(),
  // Facing in any direction (radians, 0 = east, PI/2 = south).
  heading: t.number(),
  hp: t.number(),
  maxHp: t.number(),
  // Defeated: lies still until respawning.
  dead: t.boolean(),
  // Spent dodging and blocking (shared/combat.ts STAMINA).
  stamina: t.number(),
  // Holding up a shield.
  guarding: t.boolean(),
}, "Player");

export type Player = InstanceType<typeof Player>;

// A hostile creature, simulated by the server (systems/combat.ts).
export const Enemy = schema({
  kind: t.string(),
  x: t.number(),
  y: t.number(),
  // Radians on the ground plane (0 = east, PI/2 = south).
  heading: t.number(),
  hp: t.number(),
  maxHp: t.number(),
  // "idle" | "chase" | "attack" | "dead"
  mode: t.string(),
}, "Enemy");

export type Enemy = InstanceType<typeof Enemy>;

export const State = schema({
  // Which map this room runs (see shared/regions.ts), and the fingerprint of
  // its collision data so clients can check their copy matches.
  mapId: t.string(),
  mapFingerprint: t.string(),
  players: t.map(Player),
  enemies: t.map(Enemy),
}, "State");

export type State = InstanceType<typeof State>;

// What a client may send each simulation step. Never positions: the server
// works those out. Values are sanitised by the shared movement step.
export const MoveInput = schema({
  dx: t.int8(),
  dy: t.int8(),
  // 1 during a dodge's dash steps (validated by the movement system).
  dash: t.uint8(),
}, "MoveInput");

export type MoveInput = InstanceType<typeof MoveInput>;
