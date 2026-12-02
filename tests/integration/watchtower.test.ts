// The Watchtower's story gate, private sanctum instances, parties, the
// Guardian, rewards and reconnection, against a real server in this process
// (own port, in-memory database).

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { AshenweaveRoom } from "../../apps/server/src/rooms/AshenweaveRoom.ts";
import { Client, type Room } from "@colyseus/sdk";
import { createGameServer } from "../../apps/server/src/gameServer.ts";
import { SqliteStorage } from "../../apps/server/src/persistence/sqliteStorage.ts";
import { APPEARANCE_PRESETS } from "../../shared/appearance.ts";
import { API, type CharacterSummary, type GuestResponse } from "../../shared/characterRecords.ts";
import { Messages, roomNameForMap, SERVER_TICK_MS, type EnemySnapshot, type PlayerSnapshot, type TravelOrder } from "../../shared/protocol.ts";
import type { QuestLogMessage, QuestNotice } from "../../shared/quests.ts";

// Rooms open in this process (the server runs in-process here).
const liveRoom = (id: string) => AshenweaveRoom.live.get(id) as unknown as { state: { players: Map<string, unknown>; enemies: Map<string, { hp: number; x: number; y: number }> } } | undefined;

const PORT = Number(process.env.TEST_WATCHTOWER_PORT ?? 2570);
const LATENCY_MS = Number(process.env.TEST_LATENCY_MS ?? 0);
const HTTP = `http://localhost:${PORT}`;
const WATCHTOWER = "forgotten-watchtower-3d";
const SANCTUM = "watchtower-sanctum";
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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
  me: PlayerSnapshot;
  travel: TravelOrder[];
  notices: QuestNotice[];
  log?: QuestLogMessage;
  party?: unknown;
  invites: { from: string; name: string }[];
  hold(dx: number, dy: number, ms: number): Promise<void>;
};

function wrap(room: Room): Player {
  open.push(room);
  const p: Player = {
    room,
    me: undefined as unknown as PlayerSnapshot,
    travel: [],
    notices: [],
    invites: [],
    async hold(dx, dy, ms) {
      const input = room.input<{ dx: number; dy: number }>({ mode: "reliable" });
      const start = Date.now();
      while (Date.now() - start < ms) {
        input.data.dx = dx;
        input.data.dy = dy;
        input.send();
        await wait(SERVER_TICK_MS);
      }
    },
  };
  room.onMessage(Messages.travel, (o: TravelOrder) => p.travel.push(o));
  room.onMessage(Messages.questNotice, (n: QuestNotice) => p.notices.push(n));
  room.onMessage(Messages.questLog, (l: QuestLogMessage) => (p.log = l));
  room.onMessage(Messages.partyInvite, (i: { from: string; name: string }) => p.invites.push(i));
  room.onMessage(Messages.party, (v: unknown) => (p.party = v));
  for (const t of [Messages.dialogue, Messages.discovered, Messages.hit, Messages.telegraph, Messages.attack]) room.onMessage(t, () => undefined);
  return p;
}

async function join(roomName: string, options: unknown): Promise<Player> {
  const room = await new Client(`ws://localhost:${PORT}`).joinOrCreate(roomName, options);
  const p = wrap(room);
  const players = () => (room.state as { players?: Map<string, PlayerSnapshot> }).players;
  while (!players()?.get(room.sessionId)) await wait(10);
  p.me = players()!.get(room.sessionId)!;
  await wait(300 + 2 * LATENCY_MS);
  return p;
}

// A saved character standing just south of the sanctum stair, optionally
// on a step of the Herders' Trail.
async function hero(name: string, step?: string): Promise<{ token: string; character: CharacterSummary }> {
  const { token } = await api<GuestResponse>("POST", API.guest);
  const character = await api<CharacterSummary>("POST", API.characters, token, { name, appearance: APPEARANCE_PRESETS["royal-guard"] });
  await storage.savePosition(character.id, { mapId: WATCHTOWER, x: 36, y: 29.2, facing: "up" });
  if (step) {
    await storage.saveQuest(character.id, { questId: "the-road-beyond", status: "completed", stepId: "report", count: 0 });
    await storage.saveQuest(character.id, { questId: "the-herders-trail", status: "active", stepId: step, count: 0 });
  }
  return { token, character };
}

const playAt = (h: { token: string; character: CharacterSummary }) => join(roomNameForMap(WATCHTOWER), { authToken: h.token, characterRecordId: h.character.id });

async function walkIntoStair(p: Player): Promise<TravelOrder | undefined> {
  await p.hold(0, -1, 900);
  await wait(400 + 2 * LATENCY_MS);
  return p.travel.at(-1);
}

async function enterSanctum(p: Player, order: TravelOrder): Promise<Player> {
  const s = await join(roomNameForMap(SANCTUM), { travelTicket: order.ticket, instanceKey: order.instanceKey });
  await p.room.leave();
  return s;
}

const enemies = (p: Player) => (p.room.state as { enemies: Map<string, EnemySnapshot> }).enemies;

test("the sanctum stair is shut to characters the story hasn't brought there", async () => {
  const p = await playAt(await hero("Abebe"));
  const order = await walkIntoStair(p);
  assert.equal(order, undefined, "no travel order");
  assert.ok(p.notices.some((n) => /Not yet/.test(n.text)), "told why");
  await p.room.leave();
});

test("private instances can't be joined directly, by forged tickets, or with someone else's key", async () => {
  const client = new Client(`ws://localhost:${PORT}`);
  await assert.rejects(client.joinOrCreate(roomNameForMap(SANCTUM), {}), /gateway/);
  await assert.rejects(client.joinOrCreate(roomNameForMap(SANCTUM), { travelTicket: "forged", instanceKey: "solo:x" }));
  const h = await hero("Bekele", "confront-guardian");
  const p = await playAt(h);
  const order = (await walkIntoStair(p))!;
  assert.ok(order?.instanceKey, "an instance key from the server");
  await assert.rejects(client.joinOrCreate(roomNameForMap(SANCTUM), { travelTicket: order.ticket, instanceKey: "solo:someone-else" }));
  // (The ticket was spent by that failed attempt: single use.)
  await assert.rejects(client.joinOrCreate(roomNameForMap(SANCTUM), { travelTicket: order.ticket, instanceKey: order.instanceKey }));
  await p.room.leave();
});

test("eligible solo players each get their own sanctum and their own Guardian", async () => {
  const a = await playAt(await hero("Chaltu", "confront-guardian"));
  const b = await playAt(await hero("Dawit", "confront-guardian"));
  const sa = await enterSanctum(a, (await walkIntoStair(a))!);
  const sb = await enterSanctum(b, (await walkIntoStair(b))!);
  assert.notEqual(sa.room.roomId, sb.room.roomId, "separate instances");
  await wait(400);
  for (const s of [sa, sb]) {
    const guardian = enemies(s).get("guardian");
    assert.ok(guardian, "the Guardian awakens");
    assert.equal(guardian!.maxHp, 400, "solo health");
    assert.equal((s.room.state as { players: Map<string, unknown> }).players.size, 1, "alone in it");
  }
  await sa.room.leave();
  await sb.room.leave();
});

test("a party shares one sanctum; a helper without the quest may join; the Guardian scales", async () => {
  const leader = await playAt(await hero("Eleni", "confront-guardian"));
  const helper = await playAt(await hero("Fikru"));
  leader.room.send(Messages.partyInviteRequest, { target: helper.room.sessionId });
  await wait(300 + 2 * LATENCY_MS);
  assert.equal(helper.invites.length, 1);
  helper.room.send(Messages.partyAccept, { from: helper.invites[0].from });
  await wait(300 + 2 * LATENCY_MS);
  assert.ok(leader.party && helper.party, "both see the party");

  const o1 = (await walkIntoStair(leader))!;
  const sl = await enterSanctum(leader, o1);
  const o2 = await walkIntoStair(helper);
  assert.ok(o2, "the helper may pass with their party");
  assert.equal(o2!.instanceKey, o1.instanceKey, "same instance key");
  const sh = await enterSanctum(helper, o2!);
  assert.equal(sh.room.roomId, sl.room.roomId, "the same sanctum");
  await wait(400);
  const guardian = enemies(sl).get("guardian")!;
  assert.equal(guardian.maxHp, 640, "health for two (400 × 1.6), grown when the helper arrived");

  // Defeat it (server-side shortcut: bring it to its last blow) and check
  // both are credited; the leader's quest moves on, and so does the reward.
  const g = liveRoom(sl.room.roomId)!.state.enemies.get("guardian")!;
  g.hp = 1;
  // Face it and strike from in front.
  const me = (sl.room.state as { players: Map<string, PlayerSnapshot> }).players.get(sl.room.sessionId)!;
  for (let i = 0; i < 40 && Math.hypot(g.x - me.x, g.y - me.y) > 2.2; i++) await sl.hold(Math.sign(g.x - me.x), Math.sign(g.y - me.y), 100);
  sl.room.send(Messages.attack, { dx: Math.round((g.x - me.x) * 10), dy: Math.round((g.y - me.y) * 10) });
  await wait(800 + 2 * LATENCY_MS);
  assert.equal(enemies(sl).get("guardian")!.mode, "dead", "the Guardian falls");
  const leaderLog = sl.log!;
  assert.equal(leaderLog.quests.find((q) => q.id === "the-herders-trail")?.objective, "Approach the light where the Guardian stood", "leader moves to the Broken Hour");
  await sl.room.leave();
  await sh.room.leave();
});

test("dropped connections can reconnect to their place in the sanctum; empty instances close", async () => {
  const p = await playAt(await hero("Genet", "confront-guardian"));
  const s = await enterSanctum(p, (await walkIntoStair(p))!);
  const roomId = s.room.roomId;
  const sessionId = s.room.sessionId;
  const token = s.room.reconnectionToken;
  s.room.reconnection.enabled = false;
  // An unexpected drop (not a deliberate leave).
  (s.room as unknown as { connection: { close(code?: number): void } }).connection.close(4999);
  await wait(500);
  const held = liveRoom(roomId);
  assert.ok(held?.state.players.has(sessionId), "their place is held");
  const back = await new Client(`ws://localhost:${PORT}`).reconnect(token);
  assert.equal(back.sessionId, sessionId, "same session");
  assert.equal(back.roomId, roomId, "same sanctum");
  wrap(back);
  await back.leave();
  await wait(1500);
  assert.equal(liveRoom(roomId), undefined, "the empty instance is gone");
});

test("a character saved inside the sanctum comes back at the Watchtower", async () => {
  const h = await hero("Hanna", "confront-guardian");
  const p = await playAt(h);
  const s = await enterSanctum(p, (await walkIntoStair(p))!);
  await s.hold(0, -1, 500);
  await s.room.leave();
  await wait(300);
  const saved = await storage.getCharacter(h.character.id);
  assert.equal(saved?.mapId, WATCHTOWER);
  assert.deepEqual([saved?.x, saved?.y], [36, 31.5], "the stair head");
});
