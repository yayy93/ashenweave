// Chapter 1, part 2: the seam in the sanctum, the private copies of the
// Watchtower's past, the co-op rules for crossing, shared credit, rewards
// given once, and what a dropped connection leaves behind. Against a real
// server in this process (own port, in-memory database).

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Client, type Room } from "@colyseus/sdk";
import { AshenweaveRoom } from "../../apps/server/src/rooms/AshenweaveRoom.ts";
import { createGameServer } from "../../apps/server/src/gameServer.ts";
import { SqliteStorage } from "../../apps/server/src/persistence/sqliteStorage.ts";
import { APPEARANCE_PRESETS } from "../../shared/appearance.ts";
import { API, type CharacterSummary, type GuestResponse } from "../../shared/characterRecords.ts";
import { DIRECTION_RANGE } from "../../shared/movement.ts";
import { Messages, roomNameForMap, SERVER_TICK_MS, type EnemySnapshot, type PlayerSnapshot, type TravelOrder } from "../../shared/protocol.ts";
import { QUESTS, type DialogueMessage, type QuestLogMessage, type QuestNotice, type QuestState } from "../../shared/quests.ts";

const PORT = Number(process.env.TEST_CROSSING_PORT ?? 2572);
const LATENCY_MS = Number(process.env.TEST_LATENCY_MS ?? 0);
const HTTP = `http://localhost:${PORT}`;
const WATCHTOWER = "forgotten-watchtower-3d";
const SANCTUM = "watchtower-sanctum";
const PAST = "watchtower-loom-wardens";
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const liveRoom = (id: string) => AshenweaveRoom.live.get(id) as unknown as { state: { enemies: Map<string, { hp: number; x: number; y: number }>; players: Map<string, { hp: number }> } } | undefined;

let server: ReturnType<typeof createGameServer>;
let storage: SqliteStorage;
const open: Room[] = [];

before(async () => {
  storage = new SqliteStorage(":memory:");
  server = createGameServer({ simulatedLatencyMs: LATENCY_MS, handleShutdownSignals: false, storage });
  await server.listen(PORT);
});

after(async () => {
  for (const room of open) await room.leave().catch(() => undefined);
  await server.gracefullyShutdown(false);
  await storage.close();
});

async function api<T>(method: string, path: string, token?: string, body?: unknown): Promise<T> {
  const response = await fetch(HTTP + path, {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { "content-type": "application/json" } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return (await response.json()) as T;
}

type Player = {
  room: Room;
  travel: TravelOrder[];
  notices: QuestNotice[];
  dialogue: DialogueMessage[];
  log?: QuestLogMessage;
  invites: { from: string; name: string }[];
  me(): PlayerSnapshot;
  walkTo(x: number, y: number, ms?: number): Promise<void>;
};

function wrap(room: Room): Player {
  open.push(room);
  const players = () => (room.state as { players: Map<string, PlayerSnapshot> }).players;
  const p: Player = {
    room,
    travel: [],
    notices: [],
    dialogue: [],
    invites: [],
    me: () => players().get(room.sessionId)!,
    // Walks straight toward a point (until there, blocked, or out of time).
    async walkTo(x, y, ms = 8000) {
      const input = room.input<{ dx: number; dy: number }>({ mode: "reliable" });
      const start = Date.now();
      const travelled = p.travel.length;
      while (Date.now() - start < ms && p.travel.length === travelled) {
        const me = p.me();
        const dx = x - me.x, dy = y - me.y, d = Math.hypot(dx, dy);
        if (d < 0.3) break;
        input.data.dx = Math.round((dx / d) * DIRECTION_RANGE);
        input.data.dy = Math.round((dy / d) * DIRECTION_RANGE);
        input.send();
        await wait(SERVER_TICK_MS);
      }
      input.data.dx = 0;
      input.data.dy = 0;
      input.send();
      await wait(250 + 2 * LATENCY_MS);
    },
  };
  room.onMessage(Messages.travel, (o: TravelOrder) => p.travel.push(o));
  room.onMessage(Messages.questNotice, (n: QuestNotice) => p.notices.push(n));
  room.onMessage(Messages.questLog, (l: QuestLogMessage) => (p.log = l));
  room.onMessage(Messages.dialogue, (d: DialogueMessage) => p.dialogue.push(d));
  room.onMessage(Messages.partyInvite, (i: { from: string; name: string }) => p.invites.push(i));
  for (const t of [Messages.party, Messages.discovered, Messages.hit, Messages.telegraph, Messages.attack]) room.onMessage(t, () => undefined);
  return p;
}

async function join(roomName: string, options: unknown): Promise<Player> {
  const room = await new Client(`ws://localhost:${PORT}`).joinOrCreate(roomName, options);
  const p = wrap(room);
  while (!(room.state as { players?: Map<string, PlayerSnapshot> }).players?.get(room.sessionId)) await wait(10);
  await wait(300 + 2 * LATENCY_MS);
  return p;
}

const done = (questId: string): QuestState => ({ questId, status: "completed", stepId: QUESTS[questId].steps.at(-1)!.id, count: 0 });
const at = (questId: string, stepId: string): QuestState => ({ questId, status: "active", stepId, count: 0 });
const CHAPTER_ONE = [done("the-road-beyond"), done("the-herders-trail")];

// A saved character by the sanctum stair, with this much of the story.
async function hero(name: string, quests: QuestState[] = [], unlocks: string[] = []): Promise<{ token: string; character: CharacterSummary }> {
  const { token } = await api<GuestResponse>("POST", API.guest);
  const character = await api<CharacterSummary>("POST", API.characters, token, { name, appearance: APPEARANCE_PRESETS["royal-guard"] });
  await storage.savePosition(character.id, { mapId: WATCHTOWER, x: 36, y: 29.2, facing: "up" });
  for (const q of quests) await storage.saveQuest(character.id, q);
  for (const u of unlocks) {
    const [kind, id] = u.split(":");
    await storage.addUnlock(character.id, kind, id);
  }
  return { token, character };
}

const playAt = (h: { token: string; character: CharacterSummary }) => join(roomNameForMap(WATCHTOWER), { authToken: h.token, characterRecordId: h.character.id });

// Through a travel order into its destination, leaving where they were.
async function follow(p: Player, order: TravelOrder): Promise<Player> {
  const next = await join(roomNameForMap(order.toMap), { travelTicket: order.ticket, instanceKey: order.instanceKey });
  await p.room.leave();
  return next;
}

// Down into the sanctum and up to the seam; returns the order (if allowed)
// and the player (still in the sanctum).
async function toTheSeam(p: Player): Promise<{ sanctum: Player; order?: TravelOrder }> {
  await p.walkTo(36, 26.5, 3000);
  const down = p.travel.at(-1);
  assert.equal(down?.toMap, SANCTUM, "down the stair");
  const sanctum = await follow(p, down!);
  await sanctum.walkTo(19.4, 8.9, 9000);
  const order = sanctum.travel.at(-1);
  return { sanctum, order };
}

// Waits (up to 3 s) for a quest's objective to read `text`.
async function objective(p: Player, questId: string, text: string): Promise<string | undefined> {
  const now = () => p.log?.quests.find((q) => q.id === questId)?.objective;
  for (let i = 0; i < 60 && now() !== text; i++) await wait(50);
  return now();
}

async function talk(p: Player, npc: string, x: number, y: number): Promise<DialogueMessage | undefined> {
  await p.walkTo(x, y);
  const before = p.dialogue.length;
  p.room.send(Messages.interact, { npc });
  for (let i = 0; i < 40 && p.dialogue.length === before; i++) await wait(25);
  await wait(150 + 2 * LATENCY_MS);
  return p.dialogue[before];
}

test("the seam stays shut until the First Crossing, even holding the ring", async () => {
  const p = await playAt(await hero("Abeba", CHAPTER_ONE, ["ring:time-ring-cracked"]));
  const { sanctum, order } = await toTheSeam(p);
  assert.equal(order, undefined, "no way through");
  assert.ok(sanctum.notices.some((n) => /closed door/.test(n.text)), "told why");
  await sanctum.room.leave();
});

test("the First Crossing: through the seam to a private past; Warden Amare; the age open for good", async () => {
  const h = await hero("Birtukan", [...CHAPTER_ONE, at("the-first-crossing", "cross")], ["ring:time-ring-cracked"]);
  const { sanctum, order } = await toTheSeam(await playAt(h));
  assert.equal(order?.toMap, PAST, "the seam opens");
  assert.ok(order!.instanceKey, "into a private copy");
  const past = await follow(sanctum, order!);
  assert.equal(await objective(past, "the-first-crossing", "Find whoever keeps this tower"), "Find whoever keeps this tower", "arriving completes the crossing");
  const meeting = await talk(past, "warden-amare", 37.6, 35.6);
  assert.match(meeting?.lines[0] ?? "", /loom-hall/);
  assert.ok(past.log?.unlocks.includes("era:loom-wardens"), "the age is open");
  assert.deepEqual(await storage.listUnlocks(h.character.id).then((u) => u.map((x) => `${x.kind}:${x.id}`).sort()), ["era:loom-wardens", "ring:time-ring-cracked"]);
  // Next: Amare offers the Lost Herders.
  const offer = await talk(past, "warden-amare", 37.6, 35.6);
  assert.equal(offer?.offer?.questId, "the-lost-herders");
  await past.room.leave();
});

test("the past can't be joined directly, even by someone the age is open to", async () => {
  const h = await hero("Chaltu", [...CHAPTER_ONE, done("the-first-crossing")], ["era:loom-wardens"]);
  const client = new Client(`ws://localhost:${PORT}`);
  await assert.rejects(client.joinOrCreate(roomNameForMap(PAST), { authToken: h.token, characterRecordId: h.character.id }), /gateway/);
  await assert.rejects(client.joinOrCreate(roomNameForMap(PAST), { travelTicket: "forged", instanceKey: "solo:x" }));
});

test("party travel bypasses nothing: no story, no crossing; a member the age is open to may follow", async () => {
  const leader = await playAt(await hero("Dinknesh", [...CHAPTER_ONE, at("the-first-crossing", "cross")]));
  // Has the chapter (so may enter the sanctum) but not the First Crossing.
  const novice = await playAt(await hero("Eyerus", CHAPTER_ONE));
  const veteran = await playAt(await hero("Fasil", [...CHAPTER_ONE, done("the-first-crossing")], ["era:loom-wardens"]));
  for (const member of [novice, veteran]) {
    leader.room.send(Messages.partyInviteRequest, { target: member.room.sessionId });
    await wait(300 + 2 * LATENCY_MS);
    member.room.send(Messages.partyAccept, { from: member.invites.at(-1)!.from });
    await wait(300 + 2 * LATENCY_MS);
  }
  const l = await toTheSeam(leader);
  assert.equal(l.order?.toMap, PAST);
  const past = await follow(l.sanctum, l.order!);
  const n = await toTheSeam(novice);
  assert.equal(n.order, undefined, "the novice is turned back, party or no party");
  const v = await toTheSeam(veteran);
  assert.equal(v.order?.instanceKey, l.order!.instanceKey, "the veteran follows into the same copy");
  const vPast = await follow(v.sanctum, v.order!);
  assert.equal(vPast.room.roomId, past.room.roomId);
  for (const p of [past, vPast, n.sanctum]) await p.room.leave();
});

test("the frayed hyenas wake for the search, count for everyone present, and rewards come once", async () => {
  const story = [...CHAPTER_ONE, done("the-first-crossing"), at("the-lost-herders", "search-the-east-wall")];
  const a = await playAt(await hero("Gelila", story, ["era:loom-wardens"]));
  const b = await playAt(await hero("Hiwot", story, ["era:loom-wardens"]));
  a.room.send(Messages.partyInviteRequest, { target: b.room.sessionId });
  await wait(300 + 2 * LATENCY_MS);
  b.room.send(Messages.partyAccept, { from: b.invites.at(-1)!.from });
  await wait(300 + 2 * LATENCY_MS);
  const ta = await toTheSeam(a);
  const pa = await follow(ta.sanctum, ta.order!);
  const tb = await toTheSeam(b);
  const pb = await follow(tb.sanctum, tb.order!);
  const enemies = () => (pa.room.state as { enemies: Map<string, EnemySnapshot> }).enemies;
  assert.equal(enemies().size, 0, "nothing at the wall until someone searches it");
  // Into the east yard: the search step completes and the hyenas come.
  await Promise.all([pa.walkTo(36, 36.5), pb.walkTo(35, 36.5)]); // out of the tower door
  await Promise.all([pa.walkTo(46, 35), pb.walkTo(45, 36.5)]);
  for (const p of [pa, pb]) assert.equal(await objective(p, "the-lost-herders", "Drive off the frayed hyenas at the east wall (0/3)"), "Drive off the frayed hyenas at the east wall (0/3)");
  assert.equal(enemies().size, 3, "three frayed hyenas, woken once for the party");
  // Bring each to its last blow (server-side shortcut) and strike it.
  const live = liveRoom(pa.room.roomId)!;
  for (const e of live.state.enemies.values()) e.hp = 1;
  for (const [id] of enemies()) {
    const e = live.state.enemies.get(id)!;
    for (let i = 0; i < 30 && enemies().get(id)!.mode !== "dead"; i++) {
      // (The tester stays on their feet: this checks credit, not survival.)
      const self = live.state.players.get(pa.room.sessionId);
      if (self) self.hp = 100;
      const me = pa.me();
      if (Math.hypot(e.x - me.x, e.y - me.y) > 1.6) await pa.walkTo(e.x, e.y, 300);
      pa.room.send(Messages.attack, { dx: Math.round((e.x - pa.me().x) * 10), dy: Math.round((e.y - pa.me().y) * 10) });
      await wait(450);
    }
    assert.equal(enemies().get(id)!.mode, "dead", `${id} falls`);
  }
  await wait(300);
  for (const p of [pa, pb]) assert.equal(p.log?.quests.find((q) => q.id === "the-lost-herders")?.objective, "Speak with Dawit", "credited to both");
  // Dawit, then Amare: the reward once, however often they're asked.
  await talk(pa, "herder-dawit", 48.4, 35.6);
  const before = pa.log!.coins;
  await talk(pa, "warden-amare", 37.6, 35.6);
  assert.equal(pa.log?.quests.find((q) => q.id === "the-lost-herders")?.status, "completed");
  assert.equal(pa.log!.coins, before + 40);
  await talk(pa, "warden-amare", 37.6, 35.6);
  await talk(pa, "warden-amare", 37.6, 35.6);
  assert.equal(pa.log!.coins, before + 40, "no second reward");
  await pa.room.leave();
  await pb.room.leave();
});

test("a drop on either side of the seam loses nothing, and the way back stays open", async () => {
  const h = await hero("Kidist", [...CHAPTER_ONE, at("the-first-crossing", "cross")]);
  // Ordered through the seam, but gone before arriving: still on the crossing step, saved in the present.
  const t = await toTheSeam(await playAt(h));
  assert.equal(t.order?.toMap, PAST);
  await t.sanctum.room.leave();
  await wait(300);
  let saved = await storage.getCharacter(h.character.id);
  assert.equal(saved?.mapId, WATCHTOWER);
  assert.equal((await storage.listQuests(h.character.id)).find((q) => q.questId === "the-first-crossing")?.stepId, "cross");
  // Again, and this time arrive; then drop inside the past.
  const again = await toTheSeam(await playAt(h));
  const past = await follow(again.sanctum, again.order!);
  (past.room as unknown as { connection: { close(code?: number): void } }).connection.close(4999);
  past.room.reconnection.enabled = false;
  await wait(800);
  saved = await storage.getCharacter(h.character.id);
  assert.equal(saved?.mapId, WATCHTOWER, "saved where the seam lets them out");
  assert.equal((await storage.listQuests(h.character.id)).find((q) => q.questId === "the-first-crossing")?.stepId, "meet-the-wardens", "the crossing still counts");
  // The seam still lets them through (they are past the crossing step).
  await wait(21_000); // their held place in the past expires
  const third = await toTheSeam(await playAt(h));
  assert.equal(third.order?.toMap, PAST);
  await third.sanctum.room.leave();
});

test("revisiting the past doesn't repeat the introduction", async () => {
  const h = await hero("Lemlem", [...CHAPTER_ONE, done("the-first-crossing"), done("the-lost-herders"), done("the-wardens-warning"), done("home-through-time")], ["era:loom-wardens"]);
  const t = await toTheSeam(await playAt(h));
  const past = await follow(t.sanctum, t.order!);
  const words = await talk(past, "warden-amare", 37.6, 35.6);
  assert.deepEqual(words?.lines, QUESTS["home-through-time"].afterwards, "Amare's parting words, not the meeting");
  assert.equal(words?.offer, undefined);
  // The herders have gone home: not here for this character.
  assert.equal(await talk(past, "herder-gemechu", 29.4, 41.2), undefined);
  await past.room.leave();
});
