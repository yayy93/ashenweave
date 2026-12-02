import type { Room } from "@colyseus/core";

// How often the loop checks whether a simulation step is due. Much shorter
// than the step itself, so each step runs within a few ms of its proper time.
const CHECK_INTERVAL_MS = 5;

// After a long stall, run at most this many catch-up steps, then drop the rest.
const MAX_CATCHUP_STEPS = 5;

// Runs `step` at a fixed rate and sends one state patch after each step.
//
// Colyseus' own setFixedTimestep() checks for due steps on a timer equal to
// the step length. Node timers fire slightly late, so now and then a check
// finds a step not quite due and the next one runs two at once; clients then
// see a player stall and jump. Checking more often keeps steps evenly spaced,
// and patching right after each step gives clients exactly one step per
// patch, stamped with the time it happened.
//
// The step rate clients predict with must be declared separately, via
// defineInput({ stepMs }), because Colyseus would otherwise advertise this
// loop's check rate.
export function startFixedStepLoop(room: Room<any>, stepMs: number, step: (dt: number) => void): void {
  let accumulated = 0;

  room.setTimestep((deltaMs) => {
    accumulated += deltaMs;

    let ran = 0;
    while (accumulated >= stepMs && ran < MAX_CATCHUP_STEPS) {
      accumulated -= stepMs;
      step(stepMs / 1000);
      ran++;
    }
    if (ran === MAX_CATCHUP_STEPS) accumulated = 0;

    if (ran > 0) room.broadcastPatch();
  }, CHECK_INTERVAL_MS);
}
