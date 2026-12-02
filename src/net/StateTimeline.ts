import type { Room } from "@colyseus/sdk";
import { SERVER_TICK_MS } from "../../shared/protocol";

// Keeps a non-numeric piece of networked state (facing, moving, later
// animation or combat state) in step with positions smoothed by Colyseus
// Predict in "lerp" mode.
//
// Predict stamps each position sample with the server time of the update
// that carried it, and draws at `serverNow - delay - rtt/2`. These helpers use
// the same timeline, so a change recorded here takes effect on screen at
// the same moment the smoothed position starts moving toward the update that
// caused it.
// (Mirrors @colyseus/sdk 0.18.9 Predictor internals; re-check on SDK upgrades.)

// When a state change should take effect, read inside a Schema change
// callback. The smoothed position starts gliding toward an update one patch
// interval before reaching it, so a change carried by that update (e.g. a
// turn) takes effect at the start of the glide, not the end.
export function changeTime(room: Room): number {
  const clock = room.clock;
  const stamp = clock.lastServerTime();
  if (stamp <= 0) return performance.now();
  return stamp - (clock.patchInterval?.() || SERVER_TICK_MS);
}

// The instant remote entities are currently drawn at.
export function renderTime(room: Room, delayMs: number): number {
  const clock = room.clock;
  return clock.lastServerTime() > 0
    ? clock.serverNow() - delayMs - clock.smoothedRtt() / 2
    : performance.now() - delayMs;
}

const MAX_ENTRIES = 32;

export class StateTimeline<T> {
  private entries: { time: number; value: T }[];

  constructor(initial: T) {
    this.entries = [{ time: -Infinity, value: initial }];
  }

  record(time: number, value: T): void {
    const last = this.entries[this.entries.length - 1];
    if (time <= last.time) {
      // Several fields changed in the same update: keep the combined value.
      last.value = value;
      return;
    }
    this.entries.push({ time, value });
    if (this.entries.length > MAX_ENTRIES) this.entries.shift();
  }

  // The value in effect at `time`.
  valueAt(time: number): T {
    while (this.entries.length >= 2 && this.entries[1].time <= time) {
      this.entries.shift();
    }
    return this.entries[0].value;
  }
}
