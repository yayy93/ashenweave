import type { Facing } from "../../shared/facing";

export type { Facing };

// Everything the client needs to draw one playable character.
// Only CharacterView reads this, so the art behind a character can change
// (cut-outs today, animated spritesheets later) without touching movement,
// networking, or combat code.
export interface CharacterDefinition {
  id: string;
  displayName: string;

  // Spritesheet where every frame is the same size, with the character's
  // feet at the bottom centre of the frame.
  sheet: {
    key: string;
    url: string;
    frameWidth: number;
    frameHeight: number;
  };

  // Which frame to show for each facing. flipX mirrors the frame, so one
  // side view can serve both left and right.
  // When real animation frames exist, this becomes per-state frame lists
  // (idle / walk / attack for each facing).
  facings: Record<Facing, { frame: number; flipX?: boolean }>;

  // Sheet pixels -> world pixels.
  scale: number;

  // Ground shadow size in world pixels.
  shadow: { width: number; height: number };
}
