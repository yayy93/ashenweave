import assert from "node:assert/strict";
import { test } from "node:test";
import type { Room } from "@colyseus/sdk";
import { changeTime, renderTime, StateTimeline } from "../../src/net/StateTimeline.ts";

test("returns the value in effect at a time", () => {
  const timeline = new StateTimeline("idle");
  timeline.record(100, "walk");
  timeline.record(200, "idle");
  assert.equal(timeline.valueAt(50), "idle");
  assert.equal(timeline.valueAt(100), "walk");
  assert.equal(timeline.valueAt(199), "walk");
  assert.equal(timeline.valueAt(250), "idle");
});

test("changes at the same time combine into one entry", () => {
  const timeline = new StateTimeline({ facing: "down", moving: false });
  timeline.record(100, { facing: "right", moving: false });
  timeline.record(100, { facing: "right", moving: true });
  assert.deepEqual(timeline.valueAt(100), { facing: "right", moving: true });
});

test("keeps only a bounded history", () => {
  const timeline = new StateTimeline(-1);
  for (let i = 0; i < 100; i++) timeline.record(i * 10, i);
  // Oldest entries were dropped; the earliest kept one is still returned.
  assert.equal(timeline.valueAt(0), 100 - 32);
  assert.equal(timeline.valueAt(10_000), 99);
});

const fakeRoom = (clock: object) => ({ clock }) as unknown as Room;

test("changeTime is one patch interval before the update's server time", () => {
  const room = fakeRoom({ lastServerTime: () => 5000, patchInterval: () => 50 });
  assert.equal(changeTime(room), 4950);
});

test("renderTime is serverNow - delay - rtt/2", () => {
  const room = fakeRoom({ lastServerTime: () => 5000, serverNow: () => 5040, smoothedRtt: () => 60 });
  assert.equal(renderTime(room, 100), 5040 - 100 - 30);
});
