import assert from "node:assert/strict";
import { test } from "node:test";
import { ATTACK_COOLDOWN_MS } from "../../shared/protocol.ts";
import { AttackSystem } from "../../apps/server/src/systems/attack.ts";

test("allows an attack, blocks during the cooldown, then allows again", () => {
  const attacks = new AttackSystem();
  assert.equal(attacks.tryAttack("a", 1000), true);
  assert.equal(attacks.tryAttack("a", 1000 + ATTACK_COOLDOWN_MS - 1), false);
  assert.equal(attacks.tryAttack("a", 1000 + ATTACK_COOLDOWN_MS), true);
});

test("cooldowns are per player", () => {
  const attacks = new AttackSystem();
  assert.equal(attacks.tryAttack("a", 0), true);
  assert.equal(attacks.tryAttack("b", 1), true);
});

test("a blocked attack doesn't extend the cooldown", () => {
  const attacks = new AttackSystem();
  attacks.tryAttack("a", 0);
  attacks.tryAttack("a", 300);
  assert.equal(attacks.tryAttack("a", ATTACK_COOLDOWN_MS), true);
});
