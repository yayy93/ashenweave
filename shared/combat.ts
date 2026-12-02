// Combat rules both sides agree on: health, weapon reach, enemy kinds. The
// server decides every hit (apps/server/src/systems/combat.ts); clients only
// animate what it reports.
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

import type { Facing } from "./facing.js";

export const PLAYER_MAX_HP = 100;
// Seconds a defeated player waits before rising again at the map's spawn.
export const PLAYER_RESPAWN_MS = 4000;

// The player's basic attack (spear or fists, for now the same).
export const PLAYER_ATTACK = {
  damage: 20,
  // Reach from the player's centre to the target's centre (m).
  range: 2.1,
  // Targets this close are hit whichever way the player faces.
  closeRange: 0.9,
  // Half-width of the arc in front of the player that hits (radians).
  arc: (70 * Math.PI) / 180,
};

// Stamina: spent dodging and blocking, recovered when neither has happened
// for a moment.
export const STAMINA = {
  max: 100,
  regenPerSecond: 30,
  regenDelayMs: 700,
  // A dodge: a short dash (DASH_TICKS movement steps at dash speed), during
  // which hits miss.
  dodgeCost: 30,
  dodgeCooldownMs: 650,
  dodgeInvulnerableMs: 420,
  dashTicks: 5,
  // Guarding with a shield: hits from in front (within this half-angle of
  // the player's heading) do a quarter of their damage and cost stamina
  // instead; with too little stamina the guard breaks.
  guardHalfArc: (65 * Math.PI) / 180,
  guardDamageTaken: 0.25,
  guardStaminaPerDamage: 1.6,
  guardBreakMs: 1500,
};

export type EnemyDefinition = {
  name: string;
  maxHp: number;
  // Metres per second while chasing.
  speed: number;
  // Notices players this close to it...
  aggroRange: number;
  // ...and gives up when they are this far from where it spawned.
  leashRange: number;
  attackRange: number;
  attackDamage: number;
  attackCooldownMs: number;
  respawnMs: number;
  // Collision size against players' attacks and each other.
  radius: number;
  // A story encounter's enemy: a kill counts for everyone present (so a
  // party can share the fight), as a boss's does.
  sharedCredit?: boolean;
};

// A story boss's attacks (all decided server-side; telegraphed to clients).
export type BossDefinition = {
  // Extra health per additional player present when it awakens (fraction).
  hpPerExtraPlayer: number;
  sweep: { damage: number; range: number; arc: number; windupMs: number; cooldownMs: number };
  slam: { damage: number; radius: number; windupMs: number; everyMs: number };
  // Below this fraction of health it fights faster.
  enrageAt: number;
  // Heals and returns home if no living player is near for this long.
  resetAfterMs: number;
};

export const ENEMIES = {
  hyena: {
    name: "Hyena",
    maxHp: 60,
    speed: 3.0,
    aggroRange: 8,
    leashRange: 18,
    attackRange: 1.35,
    attackDamage: 8,
    attackCooldownMs: 1400,
    respawnMs: 25_000,
    radius: 0.45,
  },
  // Hyenas from the thin place at the Watchtower, in the Age of the
  // Loom-Wardens: frayed at the edges, as if half-woven. Quest-spawned
  // (the Lost Herders), so they don't come back.
  "frayed-hyena": {
    name: "Frayed Hyena",
    maxHp: 70,
    speed: 3.2,
    aggroRange: 9,
    leashRange: 14,
    attackRange: 1.35,
    attackDamage: 9,
    attackCooldownMs: 1300,
    respawnMs: Number.POSITIVE_INFINITY,
    radius: 0.45,
    sharedCredit: true,
  },
  // The last protector of the Time Ring (docs/LORE_FRACTURED_AGES.md).
  "watchtower-guardian": {
    name: "The Last Warden",
    maxHp: 400,
    speed: 1.6,
    aggroRange: 12,
    leashRange: 15,
    attackRange: 2.8,
    attackDamage: 12,
    attackCooldownMs: 2600,
    respawnMs: Number.POSITIVE_INFINITY,
    radius: 1.1,
    boss: {
      hpPerExtraPlayer: 0.6,
      sweep: { damage: 12, range: 3.4, arc: (110 * Math.PI) / 360, windupMs: 800, cooldownMs: 2600 },
      slam: { damage: 24, radius: 3.2, windupMs: 1500, everyMs: 8000 },
      enrageAt: 0.5,
      resetAfterMs: 6000,
    },
  },
} as const satisfies Record<string, EnemyDefinition & { boss?: BossDefinition }>;

export type EnemyKind = keyof typeof ENEMIES;

export function isEnemyKind(value: unknown): value is EnemyKind {
  return typeof value === "string" && Object.hasOwn(ENEMIES, value);
}

const FACING_VECTORS: Record<Facing, { x: number; y: number }> = {
  down: { x: 0, y: 1 },
  up: { x: 0, y: -1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

// Whether a player at `from`, facing `facing`, reaches a target at `to`
// whose body has radius `targetRadius`.
export function attackReaches(from: { x: number; y: number }, facing: Facing, to: { x: number; y: number }, targetRadius: number): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (distance <= PLAYER_ATTACK.closeRange + targetRadius) return true;
  if (distance > PLAYER_ATTACK.range + targetRadius) return false;
  const f = FACING_VECTORS[facing];
  const cos = (dx * f.x + dy * f.y) / distance;
  return cos >= Math.cos(PLAYER_ATTACK.arc);
}

// A boss attack about to land: clients show where (a cone or a circle on
// the ground) for `durationMs`, so players can get out of the way.
export type Telegraph = {
  enemy: string;
  kind: "sweep" | "slam";
  x: number;
  y: number;
  radius: number;
  // For a cone: its direction (ground-plane radians) and half-width.
  heading?: number;
  arc?: number;
  durationMs: number;
};

// Sent to everyone in the room when something takes damage.
export type HitEvent = {
  // "player" (a session ID) or "enemy" (an enemy ID).
  target: "player" | "enemy";
  id: string;
  amount: number;
  hp: number;
  // The one who struck (session or enemy ID).
  by: string;
  // A blow at a player that was dodged (no damage), blocked by a shield
  // (reduced), or broke their guard (full damage).
  outcome?: "dodged" | "blocked" | "guard-broken";
};
