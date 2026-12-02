// End-to-end checks against a real game server, started in this process on
// its own port (so a running dev server is unaffected), with headless
// Colyseus clients sending inputs like the game does.
//
// TEST_LATENCY_MS=150 runs the same checks over a simulated slow connection.

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Client, type Room } from "@colyseus/sdk";
import { createGameServer } from "../../apps/server/src/gameServer.ts";
import { CHARACTER_IDS } from "../../shared/characters.ts";
import { PLAYER_SPEED } from "../../shared/movement.ts";
import { loadMap } from "../../apps/server/src/maps/mapRepository.ts";
import { WEAPONS } from "../../shared/weapons.ts";
import { Messages, roomNameForMap, SERVER_TICK_MS, type AttackRelay, type PlayerSnapshot, type TravelOrder } from "../../shared/protocol.ts";

// The checks run on the fixed test map (the original 20x20 area), so level
// design changes elsewhere can't break them.
const TEST_MAP = loadMap("legacy-frontier");
const ROOM_NAME = roomNameForMap(TEST_MAP.id);
const SPAWN_POINT = TEST_MAP.world.spawns.default;
const OBSTACLE_RADIUS = 0.65;

const PORT = Number(process.env.TEST_PORT ?? 2568);
const LATENCY_MS = Number(process.env.TEST_LATENCY_MS ?? 0);
const STEP = PLAYER_SPEED * SERVER_TICK_MS / 1000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type TestPlayer = {
  room: Room;
  sessionId: string;
  me: PlayerSnapshot;
  attacksReceived: AttackRelay[];
  travelOrders: TravelOrder[];
  move(dx: number, dy: number): void;
};

let server: ReturnType<typeof createGameServer>;
const joined: TestPlayer[] = [];

async function join(options?: unknown, roomName = ROOM_NAME): Promise<TestPlayer> {
  const room = await new Client(`ws://localhost:${PORT}`).joinOrCreate(roomName, options);
  const attacksReceived: AttackRelay[] = [];
  const travelOrders: TravelOrder[] = [];
  room.onMessage(Messages.attack, (message: AttackRelay) => attacksReceived.push(message));
  room.onMessage(Messages.travel, (order: TravelOrder) => travelOrders.push(order));
  const players = () => (room.state as { players?: Map<string, PlayerSnapshot> }).players;
  while (!players()?.get(room.sessionId)) await wait(10);

  const input = room.input<{ dx: number; dy: number }>({ mode: "reliable" });
  const player: TestPlayer = {
    room,
    sessionId: room.sessionId,
    me: players()!.get(room.sessionId)!,
    attacksReceived,
    travelOrders,
    move(dx, dy) {
      input.data.dx = dx;
      input.data.dy = dy;
      input.send();
    },
  };
  joined.push(player);
  return player;
}

async function leave(player: TestPlayer): Promise<void> {
  await player.room.leave();
  joined.splice(joined.indexOf(player), 1);
}

const playersOf = (player: TestPlayer) => (player.room.state as { players: Map<string, PlayerSnapshot> }).players;

// One input per step, like the game, for `ms`.
async function hold(player: TestPlayer, dx: number, dy: number, ms: number): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < ms) {
    player.move(dx, dy);
    await wait(SERVER_TICK_MS);
  }
}

// Idle inputs until the server has applied everything and patched back.
const settle = (player: TestPlayer) => hold(player, 0, 0, 600 + 2 * LATENCY_MS);

before(async () => {
  server = createGameServer({ simulatedLatencyMs: LATENCY_MS, handleShutdownSignals: false });
  await server.listen(PORT);
});

after(async () => {
  for (const player of [...joined]) await leave(player);
  await server.gracefullyShutdown(false);
});

test("movement, collision and facing", async (t) => {
  const a = await join();
  const watcher = await join();
  const seenA = () => playersOf(watcher).get(a.sessionId)!;
  await settle(a);

  await t.test("spawns at the spawn point facing down", () => {
    assert.equal(a.me.x, SPAWN_POINT.x);
    assert.equal(a.me.y, SPAWN_POINT.y);
    assert.equal(a.me.facing, "down");
  });

  await t.test("stops at the map edge, idle, facing left", async () => {
    await hold(a, -1, 0, 3000);
    await settle(a);
    assert.ok(Math.abs(a.me.x - 0.125) < 1e-9, `x=${a.me.x}`);
    assert.equal(a.me.isMoving, false);
    assert.equal(a.me.facing, "left");
  });

  await t.test("other clients see the facing kept after stopping", async () => {
    await hold(a, 1, 0, 200);
    await settle(a);
    assert.equal(seenA().facing, "right");
    assert.equal(seenA().isMoving, false);
  });

  await t.test("stops outside an obstacle's collision radius", async () => {
    // Line up with the tree at (12, 10) using an exact input count; the
    // position we see lags by the round trip, so don't steer by it.
    const inputs = Math.round((12 - a.me.x) / STEP);
    for (let i = 0; i < inputs; i++) {
      a.move(1, 0);
      await wait(SERVER_TICK_MS);
    }
    await settle(a);
    await hold(a, 0, 1, 1500);
    await settle(a);
    const distance = Math.hypot(a.me.x - 12, a.me.y - 10);
    assert.ok(distance >= OBSTACLE_RADIUS && distance < OBSTACLE_RADIUS + STEP, `distance ${distance}`);
    assert.equal(a.me.facing, "down");
    assert.equal(a.me.isMoving, false);
  });

  await t.test("a diagonal keeps the current facing", async () => {
    await hold(a, 1, 1, 300);
    await settle(a);
    assert.equal(a.me.facing, "down");
  });

  await t.test("diagonal speed is normalised", async () => {
    const xBefore = a.me.x;
    await hold(a, 1, 1, 1000);
    await settle(a);
    const expected = PLAYER_SPEED * Math.SQRT1_2;
    assert.ok(Math.abs(a.me.x - xBefore - expected) < 0.2, `moved ${a.me.x - xBefore}, expected about ${expected}`);
  });

  await t.test("an attack aimed in any direction turns the player that way", async () => {
    await wait(WEAPONS.spear.attack.cooldownMs + 50);
    a.room.send(Messages.attack, { dx: 0, dy: -64 });
    await wait(400 + 2 * LATENCY_MS);
    assert.ok(Math.abs(a.me.heading - -Math.PI / 2) < 1e-6, `heading ${a.me.heading}`);
    assert.equal(a.me.facing, "up");
    await wait(WEAPONS.spear.attack.cooldownMs + 50);
    watcher.attacksReceived.length = 0;
  });

  await t.test("attack is relayed once to others, rate-limited, never to the attacker", async () => {
    a.room.send(Messages.attack);
    a.room.send(Messages.attack);
    await wait(500 + 2 * LATENCY_MS);
    assert.equal(watcher.attacksReceived.length, 1);
    assert.equal(watcher.attacksReceived[0].sessionId, a.sessionId);
    // The default character carries a spear: its cooldown, and the direction
    // the attack went (the player's heading).
    assert.equal(watcher.attacksReceived[0].weapon, "spear");
    assert.equal(typeof watcher.attacksReceived[0].heading, "number");

    await wait(WEAPONS.spear.attack.cooldownMs + 50);
    a.room.send(Messages.attack);
    await wait(500 + 2 * LATENCY_MS);
    assert.equal(watcher.attacksReceived.length, 2);
    assert.equal(a.attacksReceived.length, 0);
  });
});

test("names are unique and players who leave are removed", async () => {
  const watcher = await join();
  const b = await join();
  const nameB = b.me.name;
  const idB = b.sessionId;
  await leave(b);
  await wait(300 + 2 * LATENCY_MS);
  assert.equal(playersOf(watcher).has(idB), false);

  const c = await join();
  const names = [...playersOf(c).values()].map((p) => p.name);
  assert.equal(new Set(names).size, names.length, names.join(", "));
  assert.ok(!names.includes(nameB), `${nameB} was reused`);
});

test("the server only accepts known character IDs", async (t) => {
  const fallback = CHARACTER_IDS[0];
  const cases: [unknown, string][] = [
    [undefined, "no request"],
    ["royal-guard", "valid"],
    ["bogus", "unknown"],
    [42, "number"],
    [{ id: "royal-guard" }, "object"],
    ["__proto__", "__proto__"],
    ["toString", "toString"],
    ["ROYAL-GUARD", "wrong case"],
  ];
  for (const [requested, label] of cases) {
    await t.test(label, async () => {
      const player = await join(requested === undefined ? undefined : { characterId: requested });
      assert.equal(player.me.characterId, fallback);
      await leave(player);
    });
  }
});

test("tampered or flooded inputs can't speed a player up", async (t) => {
  const p = await join();
  await settle(p);

  await t.test("out-of-range axis values don't move", async () => {
    const start = { x: p.me.x, y: p.me.y };
    for (const value of [65, 127, -128]) await hold(p, value, value, 300);
    await settle(p);
    assert.deepEqual({ x: p.me.x, y: p.me.y }, start);
  });

  await t.test("a long direction vector moves at the normal speed, not faster", async () => {
    const x0 = p.me.x;
    await hold(p, -64, 0, 1000);
    await settle(p);
    const moved = x0 - p.me.x;
    assert.ok(moved > 0 && moved <= PLAYER_SPEED * (1.0 + (600 + 2 * LATENCY_MS) / 1000) * 1.1, `moved ${moved.toFixed(2)}`);
  });

  await t.test("ten inputs per step keep the normal sustained speed", async () => {
    // Flood for two seconds and measure the speed over the second one, once
    // any saved catch-up budget is spent.
    let xAtOneSecond = 0;
    const start = Date.now();
    while (Date.now() - start < 2000) {
      if (!xAtOneSecond && Date.now() - start >= 1000) xAtOneSecond = p.me.x;
      for (let i = 0; i < 10; i++) p.move(1, 0);
      await wait(SERVER_TICK_MS);
    }
    const speed = (p.me.x - xAtOneSecond) / ((Date.now() - start - 1000) / 1000);
    assert.ok(speed > PLAYER_SPEED * 0.8 && speed <= PLAYER_SPEED * 1.1, `speed ${speed.toFixed(2)} tiles/s`);
  });
});

test("each map is its own room, chosen by the server", async (t) => {
  await t.test("the room reports its map and collision fingerprint", async () => {
    const p = await join();
    const state = p.room.state as { mapId: string; mapFingerprint: string };
    assert.equal(state.mapId, TEST_MAP.id);
    assert.equal(state.mapFingerprint, TEST_MAP.fingerprint);
    await leave(p);
  });

  await t.test("a client can't override the map with join options", async () => {
    const p = await join({ mapId: "somewhere-else" });
    assert.equal((p.room.state as { mapId: string }).mapId, TEST_MAP.id);
    await leave(p);
  });

  await t.test("unknown maps have no room", async () => {
    await assert.rejects(new Client(`ws://localhost:${PORT}`).joinOrCreate(roomNameForMap("nowhere")));
  });
});

test("Watchtower Outskirts: two players spawn in the village and its buildings block them", async () => {
  const outskirts = loadMap("watchtower-outskirts");
  const roomName = roomNameForMap(outskirts.id);
  const a = await join(undefined, roomName);
  const b = await join(undefined, roomName);
  assert.equal((a.room.state as { mapId: string }).mapId, outskirts.id);

  const spawn = outskirts.world.spawns.default;
  // Positions reach clients as 32-bit floats, hence the tolerance.
  assert.ok(Math.abs(a.me.x - spawn.x) < 1e-5 && Math.abs(a.me.y - spawn.y) < 1e-5, `spawned at ${a.me.x}, ${a.me.y}`);
  await settle(a);
  assert.ok(playersOf(b).has(a.sessionId) && playersOf(a).has(b.sessionId), "players see each other");

  // The elder's hall stands north of the spawn point (its collision ends at
  // y = 24.75): walking north must stop right below it.
  await hold(a, 0, -1, 3000);
  await settle(a);
  assert.ok(a.me.y >= 24.75 && a.me.y < 24.75 + STEP, `stopped at y=${a.me.y}`);
  assert.equal(a.me.isMoving, false);
  const seenByB = playersOf(b).get(a.sessionId)!;
  assert.equal(seenByB.y, a.me.y);
});

// Holds a direction until the server sends the player on (or gives up).
async function walkUntilTravel(player: TestPlayer, dx: number, dy: number, timeoutMs = 8000): Promise<TravelOrder> {
  const start = Date.now();
  while (player.travelOrders.length === 0) {
    assert.ok(Date.now() - start < timeoutMs, "no travel order");
    player.move(dx, dy);
    await wait(SERVER_TICK_MS);
  }
  return player.travelOrders[0];
}

test("travel: players walk through an exit to the next map and continue together", async (t) => {
  const west = loadMap("travel-test-west");
  const east = loadMap("travel-test-east");
  const near = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.abs(p.x - q.x) < 1e-5 && Math.abs(p.y - q.y) < 1e-5;

  const a = await join(undefined, roomNameForMap(west.id));
  const b = await join(undefined, roomNameForMap(west.id));
  const nameA = a.me.name;
  let order!: TravelOrder;
  let a2!: TestPlayer;

  await t.test("walking into the exit sends a travel order for the linked map and spawn", async () => {
    order = await walkUntilTravel(a, 1, 0);
    assert.equal(order.toMap, east.id);
    assert.equal(order.toSpawn, "west");
    assert.equal(typeof order.ticket, "string");
  });

  await t.test("the departing player is frozen in the old room", async () => {
    await settle(a);
    const x = a.me.x;
    await hold(a, -1, 0, 500);
    await settle(a);
    assert.equal(a.me.x, x);
    assert.equal(a.me.isMoving, false);
  });

  await t.test("the ticket places them at the arrival spawn with the same name", async () => {
    a2 = await join({ travelTicket: order.ticket, characterId: "bogus" }, roomNameForMap(east.id));
    assert.ok(near(a2.me, east.world.spawns.west), `arrived at ${a2.me.x}, ${a2.me.y}`);
    assert.equal(a2.me.name, nameA);
    assert.equal(a2.me.characterId, "royal-guard");
    await leave(a);
    await settle(b);
    assert.equal(playersOf(b).has(a.sessionId), false, "left the old room");
  });

  await t.test("tickets can't be reused, forged or used on another map", async () => {
    const client = new Client(`ws://localhost:${PORT}`);
    await assert.rejects(client.joinOrCreate(roomNameForMap(east.id), { travelTicket: order.ticket }));
    await assert.rejects(client.joinOrCreate(roomNameForMap(east.id), { travelTicket: "forged" }));
    await assert.rejects(client.joinOrCreate(roomNameForMap(east.id), { travelTicket: { toMap: east.id } }));
  });

  await t.test("a second player follows into the same room and they see each other", async () => {
    const orderB = await walkUntilTravel(b, 1, 0);
    const b2 = await join({ travelTicket: orderB.ticket }, roomNameForMap(east.id));
    await leave(b);
    assert.equal(b2.room.roomId, a2.room.roomId);
    await settle(a2);
    assert.ok(playersOf(a2).has(b2.sessionId) && playersOf(b2).has(a2.sessionId), "players see each other");

    a2.room.send(Messages.attack);
    await wait(500 + 2 * LATENCY_MS);
    assert.deepEqual(b2.attacksReceived.map((r) => r.sessionId), [a2.sessionId]);
  });

  await t.test("and the way back leads to the matching spawn on the first map", async () => {
    const back = await walkUntilTravel(a2, -1, 0);
    assert.deepEqual([back.toMap, back.toSpawn], [west.id, "east"]);
    const a3 = await join({ travelTicket: back.ticket }, roomNameForMap(west.id));
    assert.ok(near(a3.me, west.world.spawns.east));
    assert.equal(a3.me.name, nameA);
  });
});

test("3D Highland Village: two players share the room, with their own appearances, and collide with its props", async () => {
  const village = loadMap("highland-village-3d");
  const roomName = roomNameForMap(village.id);
  const a = await join({ characterId: "royal-guard" }, roomName);
  const b = await join({ characterId: "highland-scout" }, roomName);
  const state = a.room.state as { mapId: string; mapFingerprint: string };
  assert.equal(state.mapId, village.id);
  assert.equal(state.mapFingerprint, village.fingerprint);

  await settle(a);
  assert.equal(playersOf(a).get(b.sessionId)?.characterId, "highland-scout");
  assert.equal(playersOf(b).get(a.sessionId)?.characterId, "royal-guard");

  // The well (radius 1.45 at 40, 44) stands north of the spawn (40, 51).
  await hold(a, 0, -1, 2600);
  await settle(a);
  assert.ok(a.me.y >= 45.45 && a.me.y < 45.45 + STEP, `stopped at y=${a.me.y}`);
  assert.equal(playersOf(b).get(a.sessionId)!.y, a.me.y);
});
