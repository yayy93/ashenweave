// Saved characters end to end: the character API over HTTP and playing a
// saved character through a real game server, started in this process on
// its own port with an in-memory database.

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Client, type Room } from "@colyseus/sdk";
import { createGameServer, START_MAP } from "../../apps/server/src/gameServer.ts";
import { loadMap } from "../../apps/server/src/maps/mapRepository.ts";
import { SqliteStorage } from "../../apps/server/src/persistence/sqliteStorage.ts";
import { APPEARANCE_PRESETS, DEFAULT_APPEARANCE, isAppearance } from "../../shared/appearance.ts";
import { API, type CharacterSummary, type GuestResponse } from "../../shared/characterRecords.ts";
import { Messages, roomNameForMap, SERVER_TICK_MS, type Discovered, type PlayerSnapshot, type TravelOrder } from "../../shared/protocol.ts";

const PORT = Number(process.env.TEST_PERSISTENCE_PORT ?? 2569);
const LATENCY_MS = Number(process.env.TEST_LATENCY_MS ?? 0);
const HTTP = `http://localhost:${PORT}`;
// Positions reach clients as 32-bit floats; the server keeps 64-bit ones.
const near = (a: number | undefined, b: number) => a !== undefined && Math.abs(a - b) < 1e-4;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let server: ReturnType<typeof createGameServer>;
let storage: SqliteStorage;

before(async () => {
  storage = new SqliteStorage(":memory:");
  server = createGameServer({ simulatedLatencyMs: LATENCY_MS, handleShutdownSignals: false, storage });
  await server.listen(PORT);
});

after(async () => {
  await server.gracefullyShutdown(false);
  await storage.close();
});

async function api<T>(method: string, path: string, token?: string, body?: unknown): Promise<{ status: number; body: T }> {
  const response = await fetch(HTTP + path, {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { "content-type": "application/json" } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : undefined) as T };
}

const guest = async () => (await api<GuestResponse>("POST", API.guest)).body.token;

type Joined = { room: Room; me: PlayerSnapshot; discovered: Discovered[]; travel: TravelOrder[] };

async function join(roomName: string, options: unknown): Promise<Joined> {
  const room = await new Client(`ws://localhost:${PORT}`).joinOrCreate(roomName, options);
  const discovered: Discovered[] = [];
  const travel: TravelOrder[] = [];
  room.onMessage(Messages.discovered, (message: Discovered) => discovered.push(message));
  room.onMessage(Messages.travel, (order: TravelOrder) => travel.push(order));
  const players = () => (room.state as { players?: Map<string, PlayerSnapshot> }).players;
  while (!players()?.get(room.sessionId)) await wait(10);
  return { room, me: players()!.get(room.sessionId)!, discovered, travel };
}

async function hold(player: Joined, dx: number, dy: number, ms: number): Promise<void> {
  const input = player.room.input<{ dx: number; dy: number }>({ mode: "reliable" });
  const start = Date.now();
  while (Date.now() - start < ms) {
    input.data.dx = dx;
    input.data.dy = dy;
    input.send();
    await wait(SERVER_TICK_MS);
  }
}

test("character API: guests, validation, ownership", async (t) => {
  const token = await guest();
  const other = await guest();

  await t.test("a new guest has no characters; requests without sign-in are refused", async () => {
    assert.deepEqual((await api("GET", API.characters, token)).body, []);
    assert.equal((await api("GET", API.characters)).status, 401);
    assert.equal((await api("GET", API.characters, "made-up-token-made-up-token")).status, 401);
  });

  await t.test("bad names, appearances and bodies are refused with a reason", async () => {
    for (const body of [{ name: "Al", appearance: DEFAULT_APPEARANCE }, { name: "Akilu", appearance: DEFAULT_APPEARANCE },
      { name: "Liya", appearance: { ...DEFAULT_APPEARANCE, hair: "mohawk" } }, { name: "Liya" }]) {
      const response = await api<{ error: string }>("POST", API.characters, token, body);
      assert.equal(response.status, 400, JSON.stringify(body));
      assert.equal(typeof response.body.error, "string");
    }
    const raw = await fetch(HTTP + API.characters, { method: "POST", headers: { authorization: `Bearer ${token}` }, body: "{not json" });
    assert.equal(raw.status, 400);
  });

  await t.test("a character is created at the start, and listed only for its account", async () => {
    const created = await api<CharacterSummary>("POST", API.characters, token, { name: "Liya", appearance: APPEARANCE_PRESETS["highland-scout"] });
    assert.equal(created.status, 201);
    assert.equal(created.body.mapId, START_MAP);
    assert.deepEqual(created.body.appearance, APPEARANCE_PRESETS["highland-scout"]);
    assert.equal((await api<CharacterSummary[]>("GET", API.characters, token)).body.length, 1);
    assert.equal((await api<CharacterSummary[]>("GET", API.characters, other)).body.length, 0);

    assert.equal((await api("POST", API.characters, other, { name: "LIYA", appearance: DEFAULT_APPEARANCE })).status, 409, "names are unique");
    assert.equal((await api("DELETE", `${API.characters}/${created.body.id}`, other)).status, 404, "only the owner may delete");
    assert.equal((await api("DELETE", `${API.characters}/${created.body.id}`, token)).status, 204);
    assert.equal((await api<CharacterSummary[]>("GET", API.characters, token)).body.length, 0);
  });

  await t.test("browsers on another origin may call it (CORS preflight)", async () => {
    const preflight = await fetch(HTTP + API.characters, { method: "OPTIONS" });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), "*");
  });
});

test("playing a saved character: identity, appearance, saved position and discoveries", async (t) => {
  const village = loadMap(START_MAP);
  const roomName = roomNameForMap(START_MAP);
  const token = await guest();
  const appearance = { ...APPEARANCE_PRESETS.trader, hairColor: "#6b3f22" };
  const makeda = (await api<CharacterSummary>("POST", API.characters, token, { name: "Makeda", appearance })).body;
  let first!: Joined;

  await t.test("joins under its own name and appearance, which other players see", async () => {
    first = await join(roomName, { authToken: token, characterRecordId: makeda.id });
    const watcher = await join(roomName, { characterId: "royal-guard" });
    assert.equal(first.me.name, "Makeda");
    assert.deepEqual(JSON.parse(first.me.appearance), appearance);
    await wait(300 + 2 * LATENCY_MS);
    const seen = (watcher.room.state as { players: Map<string, PlayerSnapshot> }).players.get(first.room.sessionId)!;
    assert.equal(seen.name, "Makeda");
    assert.deepEqual(JSON.parse(seen.appearance), appearance);
    // Unsaved players get their preset's appearance, which is valid too.
    assert.ok(isAppearance(JSON.parse(watcher.me.appearance)));
    await watcher.room.leave();
  });

  await t.test("the region and location are discovered once, and the client is told", async () => {
    await wait(1500 + 2 * LATENCY_MS);
    assert.deepEqual(first.discovered.map((d) => d.id).sort(), ["highland-village-3d", "watchtower-highlands"]);
    const listed = (await api<CharacterSummary[]>("GET", API.characters, token)).body[0];
    assert.deepEqual(listed.discoveries.map((d) => d.name).sort(), ["Highland Village", "The Watchtower Highlands"]);
  });

  await t.test("it can't be played twice at once, or by someone else", async () => {
    const client = new Client(`ws://localhost:${PORT}`);
    await assert.rejects(client.joinOrCreate(roomName, { authToken: token, characterRecordId: makeda.id }), /already in the world/);
    await assert.rejects(client.joinOrCreate(roomName, { authToken: await guest(), characterRecordId: makeda.id }), /isn't yours/);
    await assert.rejects(client.joinOrCreate(roomName, { characterRecordId: makeda.id }), /Sign in/);
  });

  await t.test("leaving saves where they stood; rejoining puts them back there", async () => {
    await hold(first, 1, 0, 1200);
    await hold(first, 0, 0, 400 + 2 * LATENCY_MS);
    const { x, y } = first.me;
    assert.ok(x > village.world.spawns.default.x + 1, `moved to ${x}`);
    await first.room.leave();
    await wait(200);

    const saved = await storage.getCharacter(makeda.id);
    assert.deepEqual([saved?.mapId, saved?.facing], [START_MAP, "right"]);
    assert.ok(near(saved?.x, x) && near(saved?.y, y), `saved ${saved?.x}, ${saved?.y}; was at ${x}, ${y}`);
    assert.ok(saved?.lastPlayedAt);

    const again = await join(roomName, { authToken: token, characterRecordId: makeda.id });
    assert.ok(near(again.me.x, x) && near(again.me.y, y), `back at ${again.me.x}, ${again.me.y}`);
    assert.equal(again.me.facing, "right");
    assert.equal(again.discovered.length, 0, "nothing new to discover");
    await again.room.leave();
  });

  await t.test("a saved spot that is now blocked falls back to the spawn", async () => {
    await storage.savePosition(makeda.id, { mapId: START_MAP, x: 40, y: 44, facing: "up" }); // inside the well
    const again = await join(roomName, { authToken: token, characterRecordId: makeda.id });
    assert.deepEqual([again.me.x, again.me.y], [village.world.spawns.default.x, village.world.spawns.default.y]);
    await again.room.leave();
  });
});

test("a saved character keeps its identity and is saved across map travel", async () => {
  const west = loadMap("travel-test-west");
  const east = loadMap("travel-test-east");
  const token = await guest();
  const tsion = (await api<CharacterSummary>("POST", API.characters, token, { name: "Tsion", appearance: DEFAULT_APPEARANCE })).body;
  await storage.savePosition(tsion.id, { mapId: west.id, ...west.world.spawns.default, facing: "down" });

  const a = await join(roomNameForMap(west.id), { authToken: token, characterRecordId: tsion.id });
  const start = Date.now();
  while (a.travel.length === 0 && Date.now() - start < 15_000) await hold(a, 1, 0, 200);
  const order = a.travel[0];
  assert.ok(order, "reached the exit");

  // Saved at the destination as soon as the journey starts.
  const midway = await storage.getCharacter(tsion.id);
  assert.deepEqual([midway?.mapId, midway?.x, midway?.y], [east.id, east.world.spawns[order.toSpawn].x, east.world.spawns[order.toSpawn].y]);

  const b = await join(roomNameForMap(east.id), { travelTicket: order.ticket });
  await a.room.leave();
  assert.equal(b.me.name, "Tsion");
  assert.deepEqual(JSON.parse(b.me.appearance), DEFAULT_APPEARANCE);

  await hold(b, 0, 1, 600);
  await hold(b, 0, 0, 400 + 2 * LATENCY_MS);
  const { x, y } = b.me;
  await b.room.leave();
  await wait(200);
  const saved = await storage.getCharacter(tsion.id);
  assert.equal(saved?.mapId, east.id);
  assert.ok(near(saved?.x, x) && near(saved?.y, y), `saved ${saved?.x}, ${saved?.y}; was at ${x}, ${y}`);
});
