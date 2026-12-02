# Ashenweave Networking

How the client and server stay in sync. Server authority is the rule: clients
send **inputs**, the server decides **outcomes**.

## 1. Previous protocol (replaced)

The hand-built protocol used until the Schema migration, kept for reference.

| Direction | Message | Payload | Notes |
|---|---|---|---|
| client → server | `move` | `{ dx, dy }` each in −1/0/1 | Sent every 50 ms; server kept the latest and applied it every tick |
| client → server | `attack` | none | Rate-limited (400 ms) and relayed |
| server → clients | `players` | `Record<sessionId, PlayerSnapshot>` | The **whole** player list, sent on every change |
| server → others | `attack` | `{ sessionId }` | Remote attack animation |

- Local player: drawn at the last server position (20 steps per second, smoothed only by the camera).
- Remote players: `src/net/RemoteInterpolation.ts` buffered `players` snapshots by **arrival time** and drew them 100 ms in the past.
- Facing and `isMoving` were applied from the same delayed snapshot, so animation matched position.

## 2. Schema and input architecture (current)

Built on Colyseus 0.18's state sync, input pipeline and prediction library.

### Server (authoritative)

- **Rooms**: one room type per map (`map-<mapId>`, see `shared/regions.ts`).
  The map is fixed by the server's room definition; clients choose a map
  only by which room name they join, and only registered maps have rooms.
- **State** (`apps/server/src/schema.ts`): `State.mapId`, `State.mapFingerprint`
  (a hash of the map's collision data) and `State.players: Map<sessionId, Player>`.
  `Player = { x, y, name, isMoving, facing, characterId }`. Colyseus sends only
  changed fields to clients (delta encoding), not the whole list.
- **Input** (`MoveInput = { dx, dy }`, declared with `defineInput`): every client
  input is queued per player with a sequence number. Clients never send positions.
- **Simulation loop** (`apps/server/src/fixedStepLoop.ts`): a fixed **20 Hz /
  50 ms** step (unchanged from before), checked every 5 ms so each step runs on
  time, and **one state patch is sent after each step**. Colyseus'
  `setFixedTimestep()` was not used: its accumulator runs on a timer equal to
  the step length, Node timers fire slightly late, and every few seconds two
  steps landed in one patch and none in the next, which clients drew as a
  stall followed by a jump. The step rate clients predict at is declared with
  `defineInput(MoveInput, { stepMs: SERVER_TICK_MS })`.
- **Movement system** (`apps/server/src/systems/movement.ts`), per player per step:
  - **Jitter buffer**: after a gap, inputs are applied once two are queued, so
    an input arriving just after a step doesn't leave that step empty. Costs
    one step (50 ms) of server-side delay, hidden locally by prediction.
  - **Input budget**: one input earned per step, up to three saved for catch-up.
    Sending extra inputs never raises the sustained speed above 3.5 tiles/s
    (measured: honest 3.50, flooding 10 inputs/step 3.85 for one second, i.e.
    two catch-up steps); surplus inputs just queue (Colyseus keeps at most 32).
  - Each input goes through the shared step (`shared/movement.ts`): values other
    than −1/0/1 count as 0, diagonals are normalised, collision is per axis
    against the room's map (`shared/maps/`). Facing comes from the input; `isMoving` from
    actual displacement (cleared after 3 steps without input).
- **Acknowledgement**: Colyseus reports how many inputs the server has applied
  back to each client (the reconcile ack) automatically.
- **Room** (`apps/server/src/rooms/AshenweaveRoom.ts`): wires clients, state
  and inputs to the systems. Unchanged behaviour: server-validated
  `characterId`, `attack` relay (cooldown in `systems/attack.ts`), no
  reconnection (`onLeave` removes the player). Names ("Wanderer N") are now
  unique across the whole server (`players/names.ts`), so they survive
  travel.

### Travel between maps

Each map is its own room, so moving between maps is a **room transfer**,
decided by the server:

1. After each movement step, `systems/travel.ts` checks whether a player
   stands inside an **open exit** (`shared/maps/exits.ts`). If so, the room
   freezes them (their inputs are discarded), issues a **travel ticket**
   (`travel/travelTickets.ts`) and sends that client
   `travel: { toMap, toSpawn, ticket }`.
2. The client fades out, loads the destination map (cached if visited
   before) and joins `map-<toMap>` with `{ travelTicket }`.
3. The destination room's `onAuth` redeems the ticket: it must exist, be
   for this map, and be unexpired (30 s). It is single-use, spent by the
   first attempt. A bad ticket is refused (403). The player appears at the
   exit's arrival spawn with the same name, character and facing.
4. Only after joining does the client leave the old room, so a failed join
   never strands a player between maps. If the ticket is refused, the
   client joins the destination at its default spawn instead.
5. A client that never moves on is removed from the old room when its
   ticket expires.

Clients never choose where they arrive: the exit, the destination and the
arrival point all come from the server's map data. Joining without a ticket
(a fresh session, or `?map=` in development) starts at the map's `default`
spawn.

Tickets live in the server process's memory. Running several server
processes would need a shared store, e.g. Redis, or Colyseus' own presence
API.

### Client

All networking lives in `src/net/GameConnection.ts`, which has no Phaser code:
it reports joins, leaves, attacks and disconnects to a listener (the scene)
and hands back positions to draw.

- **Local player** – `Reconciler` (`@colyseus/sdk` predict): each fixed step
  the client stages its input and sends it, and the reconciler **immediately**
  applies the same shared movement step locally. When the server's position for
  an acknowledged input arrives, the reconciler rewinds to it and replays the
  inputs the server hasn't processed yet; any difference is blended out over a
  few frames. The server's position is always the restore point, so the client
  never decides its own final position.
- **Remote players** – `Predict.attachAll("players", { fields: ["x", "y"] })`
  in `lerp` mode. Samples are stamped with the **server time** of the update that
  carried them (not arrival time), and drawn at
  `serverNow − delay − rtt/2`. `delay` is the configurable interpolation delay
  (default 100 ms, `?interpolationDelay=` in dev). The same delay is used by
  Colyseus lag compensation, so later combat hit checks can rewind to exactly
  what the attacker saw.
- **Facing and moving state** – not numeric, so the SDK smoother doesn't handle
  them. `src/net/StateTimeline.ts` records each change on the same server-time
  axis and reads the value in effect at the same render instant. A change is
  recorded one patch interval before its update's timestamp, because the
  smoothed position starts gliding toward an update one interval before
  reaching it; measured, walk start, turns and stops now happen on the same
  frame as the position change. These helpers mirror SDK 0.18.9 internals, so
  re-check them when upgrading the SDK.
- **Map check** – the client predicts with its own copy of the map's
  collision, loaded from the same Tiled files by the same loader. It compares
  its fingerprint with `State.mapFingerprint` and warns ("Map out of date")
  if they differ, e.g. after a map edit without a server restart.
- **Add / remove** – Schema `onAdd` / `onRemove` callbacks create and destroy
  `CharacterView`s. `CharacterView` itself has no networking code.
- **Travel** – `GameConnection` reports a travel order; the scene detaches
  the old connection (so it no longer reports anything), restarts itself on
  the destination map with the ticket, joins, then leaves the old room. The
  HUD shows the current location (`locationAt()` in `shared/regions.ts`) and
  announces each one on arrival.

### Reuse for future entities

Enemies, NPCs and projectiles follow the same pattern: a Schema collection on
the server, `attachAll` smoothing for their positions, `StateTimeline` for their
discrete state (facing, animation state), and `onAdd` / `onRemove` for their
views. Server-validated actions (attacks, abilities) use inputs or messages and
Colyseus lag compensation (`allowRewindState`) for hit tests.

## 3. Shared definitions (`shared/`)

Plain TypeScript, imported by both sides, no Phaser or Colyseus imports:

| File | Contents |
|---|---|
| `regions.ts` | Kingdoms, regions, maps (and their Tiled files) and locations |
| `maps/` | Tiled loader, map model, `isBlocked()`, collision fingerprint, exit rules and link checks |
| `movement.ts` | `PLAYER_SPEED`, `applyMoveInput()` — the one movement step both sides run |
| `facing.ts` | `Facing`, `facingFromVector()` |
| `characters.ts` | Valid character IDs, `isCharacterId()` |
| `protocol.ts` | Port, room names per map, message names, join options, travel order and ticket lifetime, player state shape, step length, attack cooldown |

## 4. Testing

Automated (see `docs/ARCHITECTURE.md`): `npm test` runs the unit tests and the
multiplayer checks against an in-process server on port 2568;
`npm run test:latency` repeats the multiplayer checks at 150 ms.

Manual:

- `SIMULATE_LATENCY_MS=150 npm run dev` (in `apps/server`) delays every message
  to test slow connections.
- `?interpolationDelay=<ms>` changes the remote smoothing delay in a browser
  tab (0 shows raw, unsmoothed updates).
