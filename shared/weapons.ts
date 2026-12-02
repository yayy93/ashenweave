// Weapons as data: how each attacks (reach, arc, damage, timing) and how it
// is held. The server uses the attack numbers to decide hits; clients use
// the animation and grip numbers to draw it. New weapons are new entries
// (plus a model and, where needed, an animation).
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

export type WeaponAttack = {
  // Animation clip the client plays (see CharacterRig's clip table).
  clip: "thrust" | "swing" | "punch";
  // How fast to play it (1 = as authored).
  clipSpeed: number;
  damage: number;
  // Reach from the attacker's centre to the target's surface (m).
  range: number;
  // Half-width of the cone in front of the attacker that it hits (radians).
  arc: number;
  // Targets this close are hit whatever the angle (crowded melee).
  closeRange: number;
  // From the start of the attack to the moment it lands (ms): the server
  // applies damage then, against where targets are at that moment.
  windupMs: number;
  // From one attack to the next (ms).
  cooldownMs: number;
  // At most this many targets per attack (a thrust pierces one).
  maxTargets: number;
};

export type WeaponGrip = {
  // Which hand holds it.
  hand: "right" | "left";
  // Where along the shaft the hand grips, from the butt (m), at rest and at
  // full extension (the shaft slides forward through the hand as it
  // thrusts, so the butt stays clear of the body).
  gripFromButt: number;
  attackGripFromButt: number;
  // Resting pose: lean of the shaft forward from vertical (radians).
  restLean: number;
  // During the attack the shaft turns to point along the attack direction,
  // this far below horizontal (radians).
  attackDip: number;
};

export type WeaponDefinition = {
  id: string;
  name: string;
  attack: WeaponAttack;
  grip?: WeaponGrip;
};

export const WEAPONS = {
  // Bare hands: what anyone without a weapon uses.
  fists: {
    id: "fists",
    name: "Fists",
    attack: { clip: "punch", clipSpeed: 1.3, damage: 8, range: 1.1, arc: (60 * Math.PI) / 180, closeRange: 0.6, windupMs: 160, cooldownMs: 550, maxTargets: 1 },
  },
  // The Highland leaf-bladed spear: a long, narrow thrust.
  spear: {
    id: "spear",
    name: "Leaf-bladed spear",
    attack: { clip: "thrust", clipSpeed: 1.2, damage: 22, range: 2.6, arc: (28 * Math.PI) / 180, closeRange: 0.7, windupMs: 220, cooldownMs: 900, maxTargets: 1 },
    grip: { hand: "right", gripFromButt: 0.75, attackGripFromButt: 0.22, restLean: 0.12, attackDip: 0.08 },
  },
} as const satisfies Record<string, WeaponDefinition>;

export type WeaponId = keyof typeof WEAPONS;

// The weapon a character fights with, from its appearance's main hand.
export function weaponFor(mainHand: string | undefined): WeaponDefinition {
  return mainHand === "spear" ? WEAPONS.spear : WEAPONS.fists;
}

// Whether an attack from `from` aimed along `heading` (ground-plane
// radians, 0 = east, PI/2 = south) reaches a target at `to` whose body has
// radius `targetRadius`.
export function weaponReaches(attack: WeaponAttack, from: { x: number; y: number }, heading: number, to: { x: number; y: number }, targetRadius: number): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (distance <= attack.closeRange + targetRadius) return true;
  if (distance > attack.range + targetRadius) return false;
  let angle = Math.atan2(dy, dx) - heading;
  angle = Math.atan2(Math.sin(angle), Math.cos(angle));
  // The cone widens by the target's size at that distance.
  return Math.abs(angle) <= attack.arc + Math.asin(Math.min(1, targetRadius / distance));
}
