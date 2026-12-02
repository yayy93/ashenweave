# Dialogue trees and localisation

## Dialogue trees (`shared/dialogue.ts`)

An NPC's conversation is data: **nodes** (a few lines each, plus optional
**choices**) and **entries** (where a conversation starts). Entries and choices
can carry a story condition (`Requirement`: quest steps, completion, unlocks,
`anyOf` / `allOf` / `not`), so an NPC's words follow each character's story.

```ts
"scholar-saba": {
  npc: "scholar-saba",
  entries: [
    { node: "after-crossing", requires: { quest: "the-first-crossing", completed: true } },
    { node: "greet" },                       // the last entry has no condition
  ],
  nodes: {
    greet: { lines: ["…"], choices: [{ id: "script", text: "What is thread-script?", next: "script" }, { id: "bye", text: "Farewell." }] },
    …
  },
}
```

**Precedence.** When the player talks to an NPC, the first match wins:

1. a quest step waiting on this NPC;
2. a quest they give that is under way (the reminder);
3. the next quest they offer;
4. their tree;
5. the closing words of their last quest;
6. the layout's fallback lines.

**Server authority** (`QuestSystem.talk` / `choose`, message `dialogue-choice`):

- The server picks the entry.
- It remembers each player's current node, and accepts a reply only from that
  node. A forged message can't jump into a branch.
- The choice must be one this character may make there.
- The player must still stand by the NPC, and the NPC must be present for them
  (phasing).
- An invalid reply changes nothing. A farewell (a choice without `next`) ends
  the conversation.

**Client** (`hud.ts`): choices appear after the last line, as buttons. Select
with a click, the number keys 1 to 9, or E (the first choice). Esc closes.

**NPCs with trees:**

- Tsedey the Weaver: border patterns, the sash colours; Makeda, after the pattern loom.
- Captain Dagmawi: spear use, hyenas, reading telegraphed attacks; a veteran's
  greeting after the Herders' Trail.
- Scholar Saba: thread-script, the stars running late, the tower light; the ring
  after Chapter 1, part 1; the loom after the First Crossing.

The Highland world, its crafts, its calendar (the "Seven Lamps") and the
thread-script are Ashenweave fiction. They are not presented as real history or
real customs.

**Adding a tree:**

1. Add the NPC marker and its talk prompt (an interaction with the same ID) to a layout.
2. Add the tree to `DIALOGUES`.

`tests/unit/dialogue.test.ts` checks the following.

- Every entry and `next` exists.
- The last entry is unconditional.
- Every node with choices can be left.
- Every speaker is placed on a map.

## Localisation (`shared/i18n.ts`)

Text is written in English where it lives (quests, trees, layouts). Every line
has a stable **key**:

| Text | Key |
|---|---|
| Quest offer, reminder and closing words | `quest.<quest>.offer.<n>` (`.reminder.<n>`, `.afterwards.<n>`) |
| Quest step lines | `quest.<quest>.<step>.<n>` |
| Inspect lines for a target | `quest.<quest>.<step>.<target>.<n>` |
| Place lines | `place.<scene>.<interaction>.<n>` |
| Tree lines | `dialogue.<npc>.<node>.<n>` |
| Tree choices | `dialogue.<npc>.<node>.choice.<id>` |

- **The server** sends the English and the keys (`DialogueMessage.keys`,
  `choices[].key`).
- **The client** (`src/locale.ts`) picks the locale from `?lang=xx`, remembered in
  `localStorage`. It loads `public/locales/<xx>.json` and shows the translation
  for each key, falling back to English for anything missing.
- **Translators** work from `docs/i18n/strings.en.json`, which lists every key
  with its English source (295 strings at the time of writing). It is written by
  `tools/i18n/extract.ts`, run with
  `PATH=/usr/local/bin:$PATH apps/server/node_modules/.bin/tsx tools/i18n/extract.ts`.
  A translation file may cover any subset of the keys.
- **Don't reorder** a translated node's lines: keys are positional.

### Amharic (planned)

`am` is registered, and `public/locales/am.json` exists but is empty, waiting
for a human translator. It was not machine-translated: the story's voice and
the cultural register matter.

Before shipping Amharic:

- self-host a font with Ethiopic (Ge'ez) coverage, such as Noto Sans Ethiopic
  (SIL OFL licence), and add it to the HUD's font stacks;
- translate the HUD's own labels. These are still hard-coded English in
  `hud.ts`, `frontend/*` and `worldMap.ts`. They are the next keys to add;
- check line lengths in the dialogue panel and the quest tracker.
