import assert from "node:assert/strict";
import { test } from "node:test";
import { APPEARANCE_PRESETS, isAppearance } from "../../shared/appearance.ts";
import { CHARACTER_IDS } from "../../shared/characters.ts";

test("every preset is a valid appearance, and every character ID has one", () => {
  for (const [id, preset] of Object.entries(APPEARANCE_PRESETS)) assert.ok(isAppearance(preset), id);
  for (const id of CHARACTER_IDS) assert.ok(APPEARANCE_PRESETS[id], `no appearance for ${id}`);
});

test("untrusted appearances are rejected field by field", () => {
  const ok = APPEARANCE_PRESETS["royal-guard"];
  for (const bad of [null, 42, "royal-guard", {}, { ...ok, body: "dragon" }, { ...ok, hair: "mohawk" }, { ...ok, skinTone: 2 },
    { ...ok, hairColor: "red" }, { ...ok, beard: "yes" }, { ...ok, mainHand: "axe" }, { ...ok, outfit: "__proto__" }]) {
    assert.equal(isAppearance(bad), false, JSON.stringify(bad));
  }
});
