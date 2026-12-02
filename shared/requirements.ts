// Conditions the server checks before letting a character do something
// story-gated: walk through a gateway, enter an era, see a phased NPC.
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

import { QUESTS, type QuestState } from "./quests.js";

export type UnlockKind = "era" | "gateway" | "ring" | "ability";
export type Unlock = { kind: UnlockKind; id: string };

export type Requirement =
  // A quest at a given step or any later one (or completed).
  | { quest: string; atOrAfter: string }
  // A quest completed / not completed.
  | { quest: string; completed: boolean }
  // A persistent unlock.
  | { unlock: Unlock }
  // Any one of these (e.g. "on the crossing step, or the era unlocked").
  | { anyOf: Requirement[] }
  // All of these.
  | { allOf: Requirement[] }
  // Not this.
  | { not: Requirement };

export type StoryState = {
  quests: ReadonlyMap<string, QuestState>;
  unlocks: ReadonlySet<string>;
};

export const unlockKey = (u: Unlock) => `${u.kind}:${u.id}`;

export function meets(requirement: Requirement | undefined, story: StoryState): boolean {
  if (!requirement) return true;
  if ("anyOf" in requirement) return requirement.anyOf.some((r) => meets(r, story));
  if ("not" in requirement) return !meets(requirement.not, story);
  if ("allOf" in requirement) return requirement.allOf.every((r) => meets(r, story));
  if ("unlock" in requirement) return story.unlocks.has(unlockKey(requirement.unlock));
  const state = story.quests.get(requirement.quest);
  if ("completed" in requirement) return (state?.status === "completed") === requirement.completed;
  if (!state) return false;
  if (state.status === "completed") return true;
  const steps = QUESTS[requirement.quest]?.steps ?? [];
  const at = steps.findIndex((s) => s.id === state.stepId);
  const needed = steps.findIndex((s) => s.id === requirement.atOrAfter);
  return needed >= 0 && at >= needed;
}
