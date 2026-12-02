// Conversations as data: a tree of nodes per NPC, each a few lines and,
// optionally, choices for the player. Entry points and choices can carry a
// story condition (shared/requirements.ts), so what an NPC says follows the
// character's quests. The server picks the entry and checks every choice
// (apps/server/src/systems/quests.ts); clients only display.
//
// Quests take precedence: an NPC with a quest step, offer or reminder for
// this character says that; their tree is what they say otherwise.
//
// Text is written in English here, as the source. Every line has a stable
// key (dialogueKey) for translation (shared/i18n.ts); don't reorder lines
// of a node once translated, or their keys move.
// The Ashenweave world, its peoples and their crafts here are fiction.
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

import { meets, type Requirement, type StoryState } from "./requirements.js";

// Something a choice does, checked and carried out by the server: buying
// (WARES), selling (an item's sellPrice) or crafting (RECIPES). On success
// the conversation goes to `next`; if it can't be done (not enough coins or
// materials), to `fail`.
export type DialogueAction =
  | { kind: "buy"; item: string }
  | { kind: "sell"; item: string }
  | { kind: "craft"; recipe: string };

export type DialogueChoice = {
  id: string;
  text: string;
  // The node it leads to; without one, the conversation ends.
  next?: string;
  // Offered only when the character meets this.
  requires?: Requirement;
  action?: DialogueAction;
  fail?: string;
};

export type DialogueNode = {
  lines: string[];
  choices?: DialogueChoice[];
};

export type DialogueTree = {
  npc: string;
  // Where a conversation starts: the first entry whose condition the
  // character meets.
  entries: { node: string; requires?: Requirement }[];
  nodes: Record<string, DialogueNode>;
};

const done = (quest: string): Requirement => ({ quest, completed: true });
const reached = (quest: string, step: string): Requirement => ({ quest, atOrAfter: step });

// A choice that ends the conversation.
const farewell = (text = "Farewell."): DialogueChoice => ({ id: "bye", text });

export const DIALOGUES: Record<string, DialogueTree> = {
  // The market trader (once her part in the Road Beyond is done).
  "merchant-biftu": {
    npc: "merchant-biftu",
    entries: [{ node: "stall" }],
    nodes: {
      stall: {
        lines: ["Spices, cloth, honey, and salves for people who go poking at hyenas. What'll it be?"],
        choices: [
          { id: "salve", text: "A healing salve (10 coins).", action: { kind: "buy", item: "healing-salve" }, next: "bought", fail: "short" },
          { id: "hide", text: "Sell a hyena hide (4 coins).", action: { kind: "sell", item: "hyena-hide" }, next: "sold", fail: "no-hide" },
          { id: "thread", text: "What about this pale thread?", next: "thread", requires: { anyOf: [{ quest: "the-lost-herders", atOrAfter: "find-dawit" }] } },
          farewell("Just looking."),
        ],
      },
      bought: { lines: ["One salve. Rub it in, don't eat it. People always ask."], choices: [{ id: "more", text: "Something else.", next: "stall" }, farewell()] },
      sold: { lines: ["Good hide, this. The tanner will be pleased."], choices: [{ id: "more", text: "Something else.", next: "stall" }, farewell()] },
      short: { lines: ["Ten coins, traveller. I like you, but not that much."], choices: [{ id: "more", text: "Something else.", next: "stall" }, farewell()] },
      "no-hide": { lines: ["You haven't got a hide to sell me. Hyenas keep theirs on, mostly."], choices: [{ id: "more", text: "Something else.", next: "stall" }, farewell()] },
      thread: {
        lines: ["I wouldn't sell that if I were you. It hums. Take it to Tsedey: if anyone can do something with strange thread, she can."],
        choices: [{ id: "more", text: "Something else.", next: "stall" }, farewell()],
      },
    },
  },
  // The village weaver: Highland cloth, its patterns and what they mean in
  // the village's own telling.
  "weaver-tsedey": {
    npc: "weaver-tsedey",
    entries: [{ node: "greet" }],
    nodes: {
      greet: {
        lines: ["Mind the threads, traveller. That warp took me two days to set, and I won't set it again for you."],
        choices: [
          { id: "pattern", text: "What do the patterns on the borders mean?", next: "pattern" },
          { id: "sash", text: "Why are the sashes red?", next: "sash" },
          { id: "makeda", text: "I met a weaver at the Watchtower, long ago. Makeda.", next: "makeda", requires: reached("the-wardens-warning", "read-the-loom") },
          { id: "craft", text: "Could you make something from hides and this thread?", next: "craft", requires: reached("the-lost-herders", "find-dawit") },
          farewell(),
        ],
      },
      pattern: {
        lines: [
          "Every border tells you something. Stepped lozenges for the hill paths. Chevrons for running water. A chain of diamonds for a family: each diamond one generation.",
          "My grandmother said the ash-builders wove patterns that told the future. I say she wanted me to sit still and learn.",
        ],
        choices: [{ id: "back", text: "Tell me something else.", next: "greet" }, farewell()],
      },
      sash: {
        lines: [
          "Crimson for the hearth, indigo for the road. A herder going up to the pastures wears indigo, and changes it at the door when they come home.",
          "Gemechu's has been indigo for a long time now.",
        ],
        choices: [{ id: "back", text: "Tell me something else.", next: "greet" }, farewell()],
      },
      craft: {
        lines: ["Hide and... this thread is cold. And it moves when I'm not looking. Two hides and a length of it, and five coins for my trouble, and I'll bind you a guard for your shield arm."],
        choices: [
          { id: "make", text: "Make the hide guard (2 hides, 1 frayed thread, 5 coins).", action: { kind: "craft", recipe: "hide-guard" }, next: "crafted", fail: "missing" },
          { id: "back", text: "Something else.", next: "greet" },
          farewell("Not now."),
        ],
      },
      crafted: { lines: ["There. Wear it on the arm that holds the shield. The thread pulls the blows aside, a little. Don't ask me how."], choices: [{ id: "back", text: "Tell me something else.", next: "greet" }, farewell("Thank you.")] },
      missing: { lines: ["Two hides, one length of that thread, five coins. Come back when you have them."], choices: [{ id: "back", text: "Tell me something else.", next: "greet" }, farewell()] },
      makeda: {
        lines: [
          "A weaver at the Watchtower? There's been nothing at the Watchtower but stone and hyenas since before my grandmother's grandmother.",
          "...You're serious. A loom that weaves what the warp tells it. Each day a thread.",
          "Then the stories about the ash-builders' cloth weren't stories. I'll need to sit down.",
        ],
        choices: [{ id: "back", text: "Tell me something else.", next: "greet" }, farewell("I'll let you sit.")],
      },
    },
  },
  // The guard captain: training, and what the village's fighters have learned.
  "captain-dagmawi": {
    npc: "captain-dagmawi",
    entries: [
      { node: "veteran", requires: done("the-herders-trail") },
      { node: "greet" },
    ],
    nodes: {
      greet: {
        lines: ["Captain Dagmawi, of the village watch, such as it is. If you're going up the north-east road, you'll want to hear this first."],
        choices: [
          { id: "spear", text: "How do I fight with the spear?", next: "spear" },
          { id: "hyenas", text: "What about the hyenas?", next: "hyenas" },
          { id: "warning", text: "How do I see an attack coming?", next: "warning" },
          farewell("I'll manage."),
        ],
      },
      veteran: {
        lines: ["The one who walked into the Watchtower and walked back out. Sit a moment. Even veterans can hear the basics again."],
        choices: [
          { id: "spear", text: "Go over the spear with me.", next: "spear" },
          { id: "warning", text: "Big things that wind up their blows.", next: "warning" },
          { id: "guardian", text: "The Guardian wasn't our enemy.", next: "guardian" },
          farewell(),
        ],
      },
      spear: {
        lines: [
          "The spear keeps death an arm's length further away. Thrust, don't swing: it reaches where a fist can't, but only straight ahead.",
          "Face what you mean to hit. Space to strike. Then wait for the spear to come back before you strike again: rushing it only opens you up.",
        ],
        choices: [{ id: "back", text: "Something else.", next: "greet" }, farewell()],
      },
      hyenas: {
        lines: [
          "They come in twos and threes. Don't let them get round you. Keep your back to a wall or a rock and they can only come at you from the front.",
          "And they give up if you go far enough. They don't like leaving their ground.",
        ],
        choices: [{ id: "back", text: "Something else.", next: "greet" }, farewell()],
      },
      warning: {
        lines: [
          "Anything big tells you before it strikes: a shoulder drops, the ground shows where the blow will land. Red on the ground means move, now.",
          "Get out of the mark, then go in while it's recovering. That's the whole art.",
        ],
        choices: [{ id: "back", text: "Something else.", next: "greet" }, farewell()],
      },
      guardian: {
        lines: [
          "So I hear. Standing in a crack in time for longer than the village has existed, holding it shut. And we called it a monster.",
          "I've been a soldier thirty years. I don't know that I'd have the courage for that.",
        ],
        choices: [{ id: "back", text: "Something else.", next: "veteran" }, farewell()],
      },
    },
  },
  // The scholar: inscriptions, the stars, the seasons, and the strange light.
  "scholar-saba": {
    npc: "scholar-saba",
    entries: [
      { node: "after-crossing", requires: done("the-first-crossing") },
      { node: "after-ring", requires: done("the-herders-trail") },
      { node: "greet" },
    ],
    nodes: {
      greet: {
        lines: ["Ah, careful, you're standing in my light. I'm copying the thread-script on this stone before the rains wear it any further."],
        choices: [
          { id: "script", text: "What is thread-script?", next: "script" },
          { id: "stars", text: "Why do you watch the sky at night?", next: "stars" },
          { id: "light", text: "Do you know about the light in the Watchtower?", next: "light" },
          farewell("I'll leave you to it."),
        ],
      },
      script: {
        lines: [
          "The ash-builders' writing, if it is writing. It never lifts from the stone: one line, running on and on, branching and joining.",
          "I think it's a record. Not of words. Of how things happened, one after another, like rows in a weave.",
        ],
        choices: [{ id: "back", text: "Something else.", next: "greet" }, farewell()],
      },
      stars: {
        lines: [
          "The village plants by the stars: when the Seven Lamps rise before dawn, the short rains come. Every farmer knows it.",
          "But this year the Lamps rose four nights late. Stars don't run late. Something is wrong with the year itself.",
        ],
        choices: [{ id: "back", text: "Something else.", next: "greet" }, farewell()],
      },
      light: {
        lines: [
          "I've watched it from the ridge for a month. It doesn't flicker like a fire. It pulses, slow, like something breathing.",
          "If you go up there, look at the carvings. Tell me what they say. Or what they do.",
        ],
        choices: [{ id: "back", text: "Something else.", next: "greet" }, farewell()],
      },
      "after-ring": {
        lines: ["Akilu says you came back from the Watchtower with a ring. May I... no, I won't touch it. But may I look?"],
        choices: [
          { id: "show", text: "Show her the cracked ring.", next: "ring" },
          { id: "script", text: "What is thread-script?", next: "script" },
          { id: "stars", text: "The stars running late?", next: "stars" },
          farewell("Not now."),
        ],
      },
      ring: {
        lines: [
          "Pale metal, and the script runs round it, inside and out. Look: the line is broken where the crack is. Whatever it says, it can't finish saying it.",
          "If the stones are records, perhaps the ring is a reader. Or a needle. I'll be up all night with this.",
        ],
        choices: [{ id: "back", text: "Something else.", next: "after-ring" }, farewell()],
      },
      "after-crossing": {
        lines: ["You've been there. When it was whole. Tell me everything. No, tell me one thing first: could you read it? The script, when it was new?"],
        choices: [
          { id: "loom", text: "Their loom weaves each day as a thread.", next: "loom-truth" },
          { id: "stars", text: "The stars running late?", next: "stars-late" },
          farewell("Another time."),
        ],
      },
      "loom-truth": {
        lines: [
          "Each day a thread. Then the stones are woven records, and the rows I've been copying are days. Thousands of days.",
          "And if someone pulled the warp back, as the warden told you... the Lamps rising late. The year slipping. It's the same tear.",
        ],
        choices: [{ id: "back", text: "Something else.", next: "after-crossing" }, farewell()],
      },
      "stars-late": {
        lines: ["Five nights late now. It's getting worse. Whatever you're doing up at that tower, I hope it's quickly."],
        choices: [{ id: "back", text: "Something else.", next: "after-crossing" }, farewell()],
      },
    },
  },
};

// The node a conversation with `npc` starts at, for this character.
export function dialogueEntry(npc: string, story: StoryState): string | undefined {
  const tree = DIALOGUES[npc];
  return tree?.entries.find((e) => meets(e.requires, story))?.node;
}

// The choices this character may make at a node.
export function availableChoices(npc: string, node: string, story: StoryState): DialogueChoice[] {
  return (DIALOGUES[npc]?.nodes[node]?.choices ?? []).filter((c) => meets(c.requires, story));
}

// Where a choice leads: the next node, null to end, or undefined if the
// choice isn't valid here (unknown, or not available to this character).
// (A choice with an action leads to `next` only if the action succeeds: the
// server carries it out first, see choiceAt.)
export function followChoice(npc: string, node: string, choiceId: unknown, story: StoryState): string | null | undefined {
  const choice = choiceAt(npc, node, choiceId, story);
  if (!choice) return undefined;
  return choice.next ?? null;
}

export function choiceAt(npc: string, node: string, choiceId: unknown, story: StoryState): DialogueChoice | undefined {
  return availableChoices(npc, node, story).find((c) => c.id === choiceId);
}

// Stable translation keys for a node's lines and choices.
export const dialogueKey = (npc: string, node: string, line: number) => `dialogue.${npc}.${node}.${line}`;
export const choiceKey = (npc: string, node: string, choice: string) => `dialogue.${npc}.${node}.choice.${choice}`;
