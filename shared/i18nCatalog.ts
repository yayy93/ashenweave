// Every translatable line of game text, by key, with its English source: what
// translators work from (tools/i18n/extract.ts writes it out) and what tests
// check the server's keys against.
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

import { choiceKey, DIALOGUES, dialogueKey } from "./dialogue.js";
import { placeKey, questKey, stepKey } from "./i18n.js";
import { QUESTS } from "./quests.js";
import { SCENES } from "./scenes/index.js";

export function catalogue(): Record<string, string> {
  const out: Record<string, string> = {};
  const put = (key: string, text: string) => {
    if (out[key] !== undefined && out[key] !== text) throw new Error(`Translation key ${key} has two different texts`);
    out[key] = text;
  };
  for (const quest of Object.values(QUESTS)) {
    put(`quest.${quest.id}.title`, quest.title);
    for (const part of ["offer", "reminder", "afterwards"] as const) quest[part].forEach((line, i) => put(questKey(quest.id, part, i), line));
    for (const step of quest.steps) {
      put(`quest.${quest.id}.${step.id}.objective`, step.objective);
      if (step.kind === "talk") step.lines.forEach((line, i) => put(stepKey(quest.id, step.id, i), line));
      if (step.kind === "inspect") for (const [target, lines] of Object.entries(step.lines ?? {})) lines.forEach((line, i) => put(stepKey(quest.id, step.id, i, target), line));
    }
  }
  for (const tree of Object.values(DIALOGUES)) {
    for (const [node, { lines, choices }] of Object.entries(tree.nodes)) {
      lines.forEach((line, i) => put(dialogueKey(tree.npc, node, i), line));
      for (const c of choices ?? []) put(choiceKey(tree.npc, node, c.id), c.text);
    }
  }
  for (const layout of Object.values(SCENES)) {
    for (const i of layout.interactions) {
      put(`place.${layout.id}.${i.id}.title`, i.title);
      put(`place.${layout.id}.${i.id}.prompt`, i.prompt);
      i.lines.forEach((line, n) => put(placeKey(layout.id, i.id, n), line));
    }
  }
  return out;
}
