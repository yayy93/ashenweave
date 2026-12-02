// Quests as data, and the rules for progressing them. The server applies
// these (apps/server/src/systems/quests.ts) and saves the results; clients
// only display what the server reports.
// Plain TypeScript only: no Phaser, Babylon or Colyseus imports.

export type QuestStep =
  // Speak with an NPC (by map marker name).
  | { id: string; kind: "talk"; npc: string; objective: string; lines: string[] }
  // Walk within `radius` of a point on a map.
  | { id: string; kind: "visit"; mapId: string; x: number; y: number; radius: number; objective: string }
  // Defeat enemies of a kind.
  | { id: string; kind: "defeat"; enemy: string; count: number; objective: string }
  // Examine `count` of these places (interaction IDs), in any order. `lines`
  // are what each says while this step is active (else its usual lines).
  | { id: string; kind: "inspect"; targets: string[]; count: number; objective: string; lines?: Record<string, string[]> };

export type QuestReward = {
  coins: number;
  xp: number;
  // Persistent unlocks granted on completion (shared/requirements.ts).
  unlocks?: { kind: "era" | "gateway" | "ring" | "ability"; id: string }[];
};

export type Quest = {
  id: string;
  title: string;
  // Who offers it, and what they say when they do.
  giver: string;
  offer: string[];
  // What the giver says while the quest is under way, and once it is done.
  reminder: string[];
  afterwards: string[];
  steps: QuestStep[];
  reward: QuestReward;
  // Offered only once this quest is complete.
  after?: string;
};

export type QuestStatus = "active" | "completed";

// One character's progress on one quest.
export type QuestState = {
  questId: string;
  status: QuestStatus;
  // The current step (the last one, once completed).
  stepId: string;
  // Progress within a counting step (e.g. enemies defeated so far).
  count: number;
  // Targets already examined in an inspect step.
  found?: string[];
};

export type QuestEvent =
  | { kind: "talk"; npc: string }
  | { kind: "visit"; mapId: string; x: number; y: number }
  | { kind: "defeat"; enemy: string }
  | { kind: "inspect"; target: string };

export const QUESTS: Record<string, Quest> = {
  "the-road-beyond": {
    id: "the-road-beyond",
    title: "The Road Beyond",
    giver: "elder-akilu",
    offer: [
      "Welcome to the village, traveller. Few come up the old road these days.",
      "The herders who graze the high pastures were due at market three days ago. They have not come, and no word has come with them.",
      "Before you go looking: Biftu at the market will see you supplied, and Wosen by the fire knows the land better than anyone. Speak with them, then find the herders' camp beyond the north-east road.",
    ],
    reminder: ["Biftu, Wosen, then the herders' camp beyond the north-east road. Go carefully."],
    afterwards: ["The village owes you, traveller. When the Watchtower stirs again, I will send for you."],
    steps: [
      {
        id: "meet-biftu",
        kind: "talk",
        npc: "merchant-biftu",
        objective: "Speak with Merchant Biftu at the market",
        lines: [
          "Akilu sent you up to the pastures? Then you'll want water and something to eat on the way.",
          "Here, on the village's account. And if you see the herders, tell them their cheese is spoiling in my stall.",
        ],
      },
      {
        id: "meet-wosen",
        kind: "talk",
        npc: "storyteller-wosen",
        objective: "Ask Storyteller Wosen about the wilderness",
        lines: [
          "The high pastures... Past the ridge stand the ruins of the old ash-builders, and beyond them the Watchtower.",
          "The herders camp by the ruins in the dry months. If they've gone quiet, look there first, and watch the rocks. Hyenas den where the stones are broken.",
        ],
      },
      { id: "find-camp", kind: "visit", mapId: "highland-wilderness-3d", x: 37, y: 52, radius: 4.5, objective: "Find the herders' camp in the Highland Wilderness" },
      { id: "drive-off-hyenas", kind: "defeat", enemy: "hyena", count: 2, objective: "Drive off the hyenas near the camp" },
      {
        id: "report",
        kind: "talk",
        npc: "elder-akilu",
        objective: "Return to Elder Akilu",
        lines: [
          "Hyenas, so close to the camp, and the herders gone... That is ill news, but better known than not.",
          "You have done the village a service. Take this, with our thanks.",
        ],
      },
    ],
    reward: { coins: 30, xp: 100 },
  },
  // Chapter 1, part 1 (docs/LORE_FRACTURED_AGES.md).
  "the-herders-trail": {
    id: "the-herders-trail",
    title: "The Herders' Trail",
    giver: "elder-akilu",
    after: "the-road-beyond",
    offer: [
      "Hyenas at the camp, and no herders... I have not slept for thinking of it.",
      "Go back to the high pastures, traveller. Look at everything. The herders left signs for each other: cloth, knots, cairns. If they are anywhere, the signs will say where.",
      "And if the trail leads where I fear it does, to the Watchtower, then for all our sakes, be careful. Something keeps that light burning.",
    ],
    reminder: ["Follow the herders' signs in the wilderness. If they lead to the Watchtower, go carefully."],
    afterwards: [
      "Alive... but somewhere we cannot walk to. I do not understand it, and I am too old to pretend I do.",
      "Keep that ring close. If anyone can bring them home, it will be whoever holds it.",
    ],
    steps: [
      {
        id: "follow-the-trail",
        kind: "inspect",
        targets: ["hyena-den", "old-acacia", "ridge-cairn"],
        count: 3,
        objective: "Follow the herders' trail through the wilderness",
        lines: {
          "hyena-den": [
            "Among the bones, a herder's sandal, its strap bitten through. But the tracks leading away are not dragged. They are walking, steady and unhurried, toward the ridge.",
          ],
          "old-acacia": [
            "A strip of crimson cloth, freshly tied, in a herder's knot that means \"we went on\". Someone stopped here to leave a sign, calm enough to tie it properly.",
          ],
          "ridge-cairn": [
            "The herders' cairn on the overlook has a new stone on top, pointing north-east, toward the Watchtower. Beyond it, a goat track climbs the ridge.",
          ],
        },
      },
      { id: "reach-the-tower", kind: "visit", mapId: "forgotten-watchtower-3d", x: 35, y: 44, radius: 6, objective: "Follow the track to the Forgotten Watchtower" },
      {
        id: "investigate",
        kind: "inspect",
        targets: ["still-dust", "frozen-bird", "herders-song", "ending-footprints"],
        count: 3,
        objective: "Investigate the strangeness at the Watchtower",
        lines: {
          "still-dust": ["Dust hangs in the doorway, perfectly still. You pass your hand through it and it does not stir, as if the air here has forgotten how to move."],
          "frozen-bird": ["A swift, wings spread, hangs a hand's breadth above the broken wall. It does not fall. Its eye is bright and alive."],
          "herders-song": ["A herding song, faint and close, as if sung in the next room. There is no next room. It stops mid-line, and starts again from the beginning."],
          "ending-footprints": ["Footprints, several people walking together, cross the courtyard toward the tower... and stop, mid-stride, at the threshold of the stair down."],
        },
      },
      { id: "confront-guardian", kind: "defeat", enemy: "watchtower-guardian", count: 1, objective: "Descend beneath the tower and confront the Guardian" },
      {
        id: "the-broken-hour",
        kind: "inspect",
        targets: ["broken-hour"],
        count: 1,
        objective: "Approach the light where the Guardian stood",
        lines: {
          "broken-hour": [
            "The light the Guardian stood in is not a light. It is a seam in the world, and through it you see this same chamber, whole and torch-lit, with wardens in pale robes passing to and fro.",
            "Among them walk three herders, calm, with their goats, as if this were any ordinary morning. One looks up, almost at you, then away.",
            "The Guardian never took them. It stood here holding the seam closed, for longer than anyone remembers. Now that it has fallen, the seam is widening.",
            "Where it stood lies a ring of pale metal, cracked across its face. When you lift it, the seam steadies, a little.",
          ],
        },
      },
      {
        id: "tell-the-elder",
        kind: "talk",
        npc: "elder-akilu",
        objective: "Tell Elder Akilu what you saw",
        lines: [
          "You saw them? Walking, with their goats, among people long dead...",
          "Then the old stories are true, and the Watchtower guards more than stone. The Guardian was not our enemy. It was the last thing holding the door.",
        ],
      },
    ],
    reward: { coins: 60, xp: 250, unlocks: [{ kind: "ring", id: "time-ring-cracked" }] },
  },
  // Chapter 1, part 2: The First Crossing (docs/WATCHTOWER_PART2.md).
  "the-first-crossing": {
    id: "the-first-crossing",
    title: "The First Crossing",
    giver: "elder-akilu",
    after: "the-herders-trail",
    offer: [
      "I have been thinking about that ring since you showed it to me. My grandmother said the old wardens could walk in yesterday as we walk in a field.",
      "If the herders went through that seam, then the seam is the way to them. Take the ring down to the light beneath the tower, and see if it lets you follow.",
      "Come back, traveller. Whatever you find, come back.",
    ],
    reminder: ["The seam beneath the tower. Hold the ring to it, and follow the herders. And come back."],
    afterwards: ["You walked into another age and came back to tell me. I will not pretend I am not afraid of that ring. But I am glad it chose you."],
    steps: [
      { id: "cross", kind: "visit", mapId: "watchtower-loom-wardens", x: 36, y: 31.5, radius: 5, objective: "Carry the cracked ring through the seam beneath the Watchtower" },
      {
        id: "meet-the-wardens",
        kind: "talk",
        npc: "warden-amare",
        objective: "Find whoever keeps this tower",
        lines: [
          "Stand where you are. You came up out of the loom-hall, and nobody comes up out of the loom-hall who did not go down into it.",
          "...That ring. Let me see it. It is the Time-shuttle, but cracked through, and old. Older than this morning. How can it be older than this morning?",
          "You came from after. From a day when this tower has fallen. No, don't tell me how. I would rather not know.",
          "I am Amare, warden of this tower. If you have come for the three herders who walked out of the loom-hall three days ago, they are here, and safe. Talk with me when you are ready.",
        ],
      },
    ],
    reward: { coins: 0, xp: 120, unlocks: [{ kind: "era", id: "loom-wardens" }] },
  },
  "the-lost-herders": {
    id: "the-lost-herders",
    title: "The Lost Herders",
    giver: "warden-amare",
    after: "the-first-crossing",
    offer: [
      "Your herders came up out of the loom-hall dazed, with three goats and a song they would not stop singing. We gave them a fire by the west wall.",
      "They say they followed a light. They say they have been here an afternoon. They have been here three days.",
      "Go to them. They will trust a voice from their own time sooner than they trust mine.",
    ],
    reminder: ["The herders are by the west wall, at the fire. Gemechu speaks for them."],
    afterwards: ["All three together again. Good. Some things, at least, the cloth gives back."],
    steps: [
      {
        id: "talk-gemechu",
        kind: "talk",
        npc: "herder-gemechu",
        objective: "Find the herders at the fire by the west wall",
        lines: [
          "You're from the village? You've got the look. Akilu sent you? Then it's been longer than an afternoon, hasn't it.",
          "We saw a light in the tower, at dusk, and heard singing. Our own song, the one we sing to bring the goats in. We thought it was the others, calling us.",
          "We went down the stair and through the light, and came up here. The tower was whole. These people were kind. And the stair back down only leads to their hall now.",
          "But Dawit isn't here. He went after the black goat this morning. Ayantu saw where.",
        ],
      },
      {
        id: "talk-ayantu",
        kind: "talk",
        npc: "herder-ayantu",
        objective: "Ask Ayantu where Dawit went",
        lines: [
          "The east wall. The goat went over the barricade and Dawit went after it, and the guards shouted, and the air there went strange, like heat over stones.",
          "The wardens say things come through there now. Thin things. Please, find him.",
        ],
      },
      { id: "search-the-east-wall", kind: "visit", mapId: "watchtower-loom-wardens", x: 47, y: 35, radius: 4, objective: "Search the east yard for Dawit" },
      { id: "drive-off-frayed", kind: "defeat", enemy: "frayed-hyena", count: 3, objective: "Drive off the frayed hyenas at the east wall" },
      {
        id: "find-dawit",
        kind: "talk",
        npc: "herder-dawit",
        objective: "Speak with Dawit",
        lines: [
          "They came out of the wall. Out of it. Like they were stitched into it and pulled loose.",
          "I'm all right. The goat isn't, I think. Is Gemechu angry? He's angry. Let's go back.",
        ],
      },
      {
        id: "report-to-amare",
        kind: "talk",
        npc: "warden-amare",
        objective: "Tell Warden Amare the herders are together",
        lines: [
          "Frayed hyenas. Inside my wall. Every day the thin places come closer to this tower.",
          "Your herders cannot stay. And there is something you must hear before you take them home.",
        ],
      },
    ],
    reward: { coins: 40, xp: 220 },
  },
  "the-wardens-warning": {
    id: "the-wardens-warning",
    title: "The Warden's Warning",
    giver: "warden-amare",
    after: "the-lost-herders",
    offer: [
      "You come from a day when this tower has fallen. I said I didn't want to know how. I've changed my mind: I think I already know.",
      "Makeda keeps the pattern loom under the tower's lee. Look at it with her. Then come back to me, and I will tell you what I think is coming.",
    ],
    reminder: ["See the pattern loom with Makeda, by the tower. Then come back to me."],
    afterwards: [
      "Remember what I told you. If the cloth tears, someone must stand in the gap.",
      "And if you ever find the hand that pulled the thread... don't hate it too quickly. Grief pulls hard.",
    ],
    steps: [
      {
        id: "talk-makeda",
        kind: "talk",
        npc: "loom-keeper-makeda",
        objective: "Speak with Loom-Keeper Makeda",
        lines: [
          "Amare sent you to see the loom? Come, look. I weave what the warp tells me: each day's thread, as the ring reads it.",
          "Until this season the cloth has always come easily. Now look at the top of the pattern. Someone, somewhere, is pulling the warp. Pulling it back.",
        ],
      },
      {
        id: "read-the-loom",
        kind: "inspect",
        targets: ["warning-loom"],
        count: 1,
        objective: "Look closely at the pattern loom",
        lines: {
          "warning-loom": [
            "The weave is fine and even until near the top. There the warp threads are drawn so tight they have begun to part, and the weft between them has slipped, crossing back over rows already woven.",
            "Thread-script runs along the frame. Makeda traces it for you: \"What is woven stays woven.\" Someone has scratched a line through the words.",
          ],
        },
      },
      {
        id: "hear-the-warning",
        kind: "talk",
        npc: "warden-amare",
        objective: "Hear Warden Amare's warning",
        lines: [
          "Someone is trying to pull the warp back to an earlier pattern. To undo a thing that has already been woven. The loom shows it, the thin places show it, and the frayed things in my wall show it.",
          "If they do it, the cloth will tear. I think that is the day your ruin begins.",
          "The ring you carry is this tower's own, from after. So someone must take it down into the gap and stand there, holding it shut, for as long as it takes.",
          "Take your herders home now, traveller. The seam will carry those who belong in your time. And do not use that ring to undo what is done. Not for any grief.",
        ],
      },
    ],
    reward: { coins: 20, xp: 160 },
  },
  "home-through-time": {
    id: "home-through-time",
    title: "Home Through Time",
    giver: "warden-amare",
    after: "the-wardens-warning",
    offer: [
      "The herders are waiting at the stair. Go down with them, and through the seam, and up into your own time.",
      "Whatever happens to this tower, I am glad it kept them safe for three days. Go well.",
    ],
    reminder: ["Down the stair, through the seam, with the herders. Then home to your elder."],
    afterwards: ["Go well, traveller from after."],
    steps: [
      { id: "lead-them-home", kind: "visit", mapId: "forgotten-watchtower-3d", x: 36, y: 31.5, radius: 4, objective: "Lead the herders back through the seam to the present" },
      {
        id: "the-elder",
        kind: "talk",
        npc: "elder-akilu",
        objective: "Bring the herders home to Elder Akilu",
        lines: [
          "Gemechu. Ayantu. Dawit. You are thinner, and you smell of goat and woodsmoke and something I don't have a name for, and you are home.",
          "Traveller, the whole village is in your debt. And the Watchtower... the wardens were real, and the Guardian was one of them, standing in the gap all this time.",
          "The seam stays open to you, they tell me. Go back when you need to. But that ring is cracked, and something is still pulling at the cloth. We will need you again.",
        ],
      },
    ],
    reward: { coins: 100, xp: 400 },
  },
};

export function isQuestId(value: unknown): value is keyof typeof QUESTS {
  return typeof value === "string" && Object.hasOwn(QUESTS, value);
}

export function currentStep(quest: Quest, state: QuestState): QuestStep | undefined {
  return quest.steps.find((s) => s.id === state.stepId);
}

export function startQuest(quest: Quest): QuestState {
  return { questId: quest.id, status: "active", stepId: quest.steps[0].id, count: 0 };
}

export type QuestAdvance = {
  state: QuestState;
  // The step that was just finished, if any.
  completedStep?: QuestStep;
  // The quest was just completed (grant the reward).
  completedQuest: boolean;
  // A counting step moved on without finishing.
  progressed: boolean;
};

// How an event changes a quest. Only the current step can advance; events
// for other steps are ignored. A step saved under an ID that no longer
// exists (the quest was edited) restarts the quest's current position at
// its first step.
export function applyQuestEvent(quest: Quest, state: QuestState, event: QuestEvent): QuestAdvance {
  const unchanged: QuestAdvance = { state, completedQuest: false, progressed: false };
  if (state.status !== "active") return unchanged;
  const index = quest.steps.findIndex((s) => s.id === state.stepId);
  if (index < 0) return { state: startQuest(quest), completedQuest: false, progressed: true };
  const step = quest.steps[index];

  let done = false;
  let count = state.count;
  if (step.kind === "talk" && event.kind === "talk") done = event.npc === step.npc;
  if (step.kind === "visit" && event.kind === "visit") done = event.mapId === step.mapId && Math.hypot(event.x - step.x, event.y - step.y) <= step.radius;
  if (step.kind === "defeat" && event.kind === "defeat" && event.enemy === step.enemy) {
    count += 1;
    done = count >= step.count;
    if (!done) return { state: { ...state, count }, completedQuest: false, progressed: true };
  }
  if (step.kind === "inspect" && event.kind === "inspect" && step.targets.includes(event.target)) {
    const found = state.found ?? [];
    if (found.includes(event.target)) return unchanged;
    const now = [...found, event.target];
    done = now.length >= step.count;
    if (!done) return { state: { ...state, count: now.length, found: now }, completedQuest: false, progressed: true };
  }
  if (!done) return unchanged;

  const next = quest.steps[index + 1];
  if (!next) return { state: { ...state, status: "completed", count: 0, found: [] }, completedStep: step, completedQuest: true, progressed: true };
  return { state: { ...state, stepId: next.id, count: 0, found: [] }, completedStep: step, completedQuest: false, progressed: true };
}

// The text shown in the quest tracker for a quest in progress.
export function objectiveText(quest: Quest, state: QuestState): string {
  if (state.status === "completed") return "Completed";
  const step = currentStep(quest, state);
  if (!step) return "";
  if (step.kind === "defeat" || (step.kind === "inspect" && step.count > 1)) return `${step.objective} (${state.count}/${step.count})`;
  return step.objective;
}

// What a player's quest log looks like on the wire (server -> client).
export type QuestLogEntry = { id: string; title: string; status: QuestStatus; objective: string };
export type QuestLogMessage = {
  quests: QuestLogEntry[];
  coins: number;
  xp: number;
  // Full quest states (for client-side phasing of what this character
  // sees) and held unlocks ("kind:id").
  states: QuestState[];
  unlocks: string[];
  // Experience level (shared/items.ts), items carried and equipment worn.
  level?: number;
  items?: { id: string; count: number }[];
  equipment?: Record<string, string>;
};

// A conversation the server sends after the player interacts with an NPC.
// `offer` asks the player to accept a quest after the last line.
// `keys`: each line's translation key (shared/i18n.ts). `node` and
// `choices`: a dialogue tree's node (shared/dialogue.ts), whose choices are
// offered after the last line; the client answers with a DialogueChoiceRequest.
export type DialogueMessage = {
  npc: string;
  title: string;
  lines: string[];
  keys?: string[];
  offer?: { questId: string; title: string };
  node?: string;
  // `ends`: choosing it closes the conversation (no reply follows).
  choices?: { id: string; text: string; key: string; ends?: boolean }[];
};
export type DialogueChoiceRequest = { npc: string; node: string; choice: string };

// A short notice for the player (objective done, quest complete, reward).
export type QuestNotice = { text: string; kind: "objective" | "complete" | "reward" };
