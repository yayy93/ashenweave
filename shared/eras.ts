// Ages of the world (docs/LORE_FRACTURED_AGES.md). Maps belong to an era
// (SCENE_MAPS[...].era, "present" by default); a place can exist in several
// eras (SCENE_MAPS[...].place).
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

export type EraDefinition = { id: string; name: string; kingdomId?: string };

export const ERAS = {
  present: { id: "present", name: "The Present" },
  // The Watchtower on the eve of the Fracturing (Chapter 1, part 2).
  "loom-wardens": { id: "loom-wardens", name: "The Age of the Loom-Wardens", kingdomId: "highland-kingdoms" },
} as const satisfies Record<string, EraDefinition>;

export type EraId = keyof typeof ERAS;

export const PRESENT: EraId = "present";

export function isEraId(value: unknown): value is EraId {
  return typeof value === "string" && Object.hasOwn(ERAS, value);
}
