import { ATTACK_COOLDOWN_MS } from "../../../../shared/protocol.js";

// Decides whether a player may attack now: each weapon has its own
// cooldown (shared/weapons.ts). Hits are decided by the combat system.
export class AttackSystem {
  private readonly lastAttackAt = new Map<string, number>();

  // Returns whether the attack is accepted, and if so starts the cooldown.
  tryAttack(sessionId: string, now: number, cooldownMs = ATTACK_COOLDOWN_MS): boolean {
    const last = this.lastAttackAt.get(sessionId);
    if (last !== undefined && now - last < cooldownMs) return false;

    this.lastAttackAt.set(sessionId, now);
    return true;
  }

  removePlayer(sessionId: string): void {
    this.lastAttackAt.delete(sessionId);
  }
}
