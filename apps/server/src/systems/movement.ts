import { facingFromVector } from "../../../../shared/facing.js";
import { applyMoveInput, sanitizeAxis, type MoveInput } from "../../../../shared/movement.js";
import type { CollisionMap } from "../../../../shared/maps/WorldMap.js";
import type { Player } from "../schema.js";

// Each tick a player earns one input. Up to this many can be saved, so a
// client catches up after a network hiccup, but can never average more than
// one input per tick (no speed hacks by sending extra inputs).
const MAX_INPUT_BUDGET = 3;

// Ticks without any input before a player counts as stopped. Smooths over
// brief network gaps so remote walk animations don't flicker.
const IDLE_TICKS_BEFORE_STOP = 3;

// Jitter buffer: inputs arrive on the client's clock, not exactly in step
// with server ticks. After a gap, wait until this many inputs are queued
// before applying them, so an input arriving just after a tick doesn't leave
// that tick empty (which makes the player stall, then move two steps at once).
// Costs one tick of server-side delay; the local player is predicted, so it
// isn't felt there.
const JITTER_BUFFER_INPUTS = 2;
// Above this many queued inputs, apply two per tick (budget permitting) to
// work the backlog down.
const BACKLOG_INPUTS = JITTER_BUFFER_INPUTS + 2;

// Where a player's inputs for this tick come from.
export interface InputSource {
  readonly size: number;
  take(count: number): MoveInput[];
}

type Bookkeeping = {
  budget: number;
  idleTicks: number;
  // Whether the jitter buffer has filled since the last gap.
  primed: boolean;
  // Leaving the map: inputs are discarded and the player stays put.
  frozen: boolean;
  // Dash steps granted by an accepted dodge and not yet used.
  dashSteps: number;
};

// Server-authoritative movement: turns queued inputs into positions, facing
// and moving state, using the shared movement step the client predicts with.
export class MovementSystem {
  private readonly bookkeeping = new Map<string, Bookkeeping>();
  private readonly map: CollisionMap;

  constructor(map: CollisionMap) {
    this.map = map;
  }

  addPlayer(sessionId: string): void {
    this.bookkeeping.set(sessionId, { budget: 0, idleTicks: 0, primed: false, frozen: false, dashSteps: 0 });
  }

  // An accepted dodge: the player's next `steps` inputs flagged as dash
  // steps move at dash speed. Flagged inputs beyond that move normally (the
  // client's prediction is then corrected).
  grantDash(sessionId: string, steps: number): void {
    const book = this.bookkeeping.get(sessionId);
    if (book) book.dashSteps = steps;
  }

  // Stops a player (travelling to another map, or defeated) until thawed.
  freeze(sessionId: string, frozen = true): void {
    const book = this.bookkeeping.get(sessionId);
    if (book) book.frozen = frozen;
  }

  removePlayer(sessionId: string): void {
    this.bookkeeping.delete(sessionId);
  }

  // Advances every player by one fixed step of `dt` seconds. Schema state
  // changes are sent to clients automatically.
  step(
    players: Map<string, Player>,
    inputsFor: (sessionId: string) => InputSource,
    dt: number,
  ): void {
    for (const [sessionId, player] of players) {
      const book = this.bookkeeping.get(sessionId);
      if (!book) continue;

      if (book.frozen) {
        const source = inputsFor(sessionId);
        source.take(source.size);
        player.isMoving = false;
        continue;
      }

      book.budget = Math.min(book.budget + 1, MAX_INPUT_BUDGET);

      const source = inputsFor(sessionId);
      if (source.size === 0) book.primed = false;
      if (!book.primed && source.size >= JITTER_BUFFER_INPUTS) book.primed = true;

      const wanted = !book.primed ? 0 : source.size > BACKLOG_INPUTS ? 2 : 1;
      const inputs = source.take(Math.min(wanted, Math.floor(book.budget)));
      book.budget -= inputs.length;

      if (inputs.length === 0) {
        book.idleTicks++;
        if (book.idleTicks >= IDLE_TICKS_BEFORE_STOP) {
          player.isMoving = false;
        }
        continue;
      }

      book.idleTicks = 0;
      let moved = false;

      for (const input of inputs) {
        // From input, not displacement: pushing against a wall still turns
        // the player to face it, matching what their own client shows.
        const dx = sanitizeAxis(input.dx);
        const dy = sanitizeAxis(input.dy);
        player.facing = facingFromVector(dx, dy, player.facing);
        if (dx !== 0 || dy !== 0) player.heading = Math.atan2(dy, dx);

        const dash = input.dash === 1 && book.dashSteps > 0 ? 1 : 0;
        if (dash) book.dashSteps--;
        if (applyMoveInput(player, { dx, dy, dash }, dt, this.map)) {
          moved = true;
        }
      }

      // Based on actual displacement, not input, so a player pushing
      // against an obstacle shows as idle instead of walking in place.
      player.isMoving = moved;
    }
  }
}
