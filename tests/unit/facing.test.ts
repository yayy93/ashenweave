import assert from "node:assert/strict";
import { test } from "node:test";
import { facingFromVector } from "../../shared/facing.ts";

test("no movement keeps the current facing", () => {
  assert.equal(facingFromVector(0, 0, "left"), "left");
});

test("straight movement faces that way", () => {
  assert.equal(facingFromVector(1, 0, "down"), "right");
  assert.equal(facingFromVector(-1, 0, "down"), "left");
  assert.equal(facingFromVector(0, -1, "down"), "up");
  assert.equal(facingFromVector(0, 1, "up"), "down");
});

test("a diagonal keeps the current facing when it is one of the two directions", () => {
  assert.equal(facingFromVector(1, 1, "down"), "down");
  assert.equal(facingFromVector(1, 1, "right"), "right");
  assert.equal(facingFromVector(-1, -1, "up"), "up");
});

test("otherwise a diagonal faces the larger axis, horizontal on a tie", () => {
  assert.equal(facingFromVector(1, 1, "up"), "right");
  assert.equal(facingFromVector(-0.5, 1, "up"), "down");
});
