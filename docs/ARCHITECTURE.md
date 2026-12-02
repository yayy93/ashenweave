# Ashenweave Architecture

How the code is organised and where new features go. Networking details are
in `NETWORKING.md`.

## Layout

```
shared/                  Plain TypeScript used by client and server (no Phaser, no Colyseus)
  protocol.ts            Port, room names, message names, payload types, step length, cooldowns
  regions.ts             Kingdoms, regions, maps (which Tiled file each map is) and locations
  maps/                  Tiled loader, WorldMap model, collision queries, exits (see docs/MAPS.md)
  movement.ts            The one movement step both sides run (takes the map's collision)
  facing.ts              Facing rules
  characters.ts          Valid character IDs

apps/server/src/
  index.ts               Entry point: starts the game server on SERVER_PORT
  gameServer.ts          createGameServer(): one room type per map, map links checked; also used by the tests
  rooms/AshenweaveRoom.ts  One map's world: wires clients, state and inputs to systems (no game rules)
  maps/mapRepository.ts  Reads the Tiled files from public/ (the same files the browser loads)
  schema.ts              Synchronised state and input shapes
  fixedStepLoop.ts       Evenly spaced 20 Hz simulation steps, one patch per step
  systems/movement.ts    Authoritative movement, jitter buffer, input budget
  systems/attack.ts      Attack cooldown
  systems/travel.ts      Notices players walking into open exits
  travel/travelTickets.ts  Single-use passes from one map's room to another's
  players/names.ts       Server-wide display names

src/                     Browser client (Phaser)
  main.ts                Creates the Phaser game
  scenes/WorldScene.ts   Coordinates everything below and runs the per-frame update; one run per map visit
  net/GameConnection.ts  Room, prediction, smoothing, messages; no rendering
  net/LocalPlayerPrediction.ts, net/StateTimeline.ts  Helpers used by GameConnection
  world/projection.ts    Grid units to pixels (TILE_SIZE, toScreen)
  world/MapAssets.ts     Loads a map, its tilesets and images; builds the shared WorldMap
  world/MapRenderer.ts   Draws tile layers and depth-sorted props; collision debug overlay
  ui/Hud.ts              Screen-fixed panel, status text and location banner
  input/PlayerInput.ts   Keyboard controls
  characters/            CharacterView (rendering and animation) and the roster
  devOptions.ts          ?character=, ?map=, ?interpolationDelay=, ?debugCollision= dev settings

shared/scenes/           3D map layouts for the Babylon.js prototype (terrain height, buildings, props,
                         NPCs, interactions) and the builder that turns them into a WorldMap
apps/client-babylon/     Babylon.js 3D prototype client (see docs/BABYLON_PROTOTYPE.md); reuses
                         shared/ and src/net/GameConnection.ts

public/assets/maps/      Tiled maps (.tmj)
public/assets/tilesets/  Tilesets (.tsj) and their placeholder images
tools/art/, tools/maps/  Generators for the placeholder tilesets and maps; guide images for the art proof of concept

tests/
  unit/                  Shared rules, map loader, collision equivalence, map sanity and links, server systems, StateTimeline
  integration/           Real server in-process + headless clients (including travel between maps)
  support/               Test helpers (walkability)
```

## Rules of thumb

- **Game rules live in `shared/` or server systems**, not in rooms or scenes.
  A rule the client also predicts (movement) goes in `shared/`.
- **Rooms only wire things up**: messages and inputs in, systems called,
  state out.
- **`GameConnection` knows nothing about rendering, and views know nothing
  about networking.** The scene connects them.
- **Message names and payload types come from `shared/protocol.ts`**, never
  string literals.
- **World content is data**: maps, spawns, collision and placed objects come
  from Tiled files; code never hardcodes positions.
- **New server systems get unit tests**; new player-visible server
  behaviour gets an integration check.

## Tests

Run from the repository root (the server's dependencies must be installed,
because the tests use its `tsx` and `tsc`; no extra packages are needed):

| Command | What it does |
|---|---|
| `npm test` | Type-checks the tests, then runs unit and integration tests |
| `npm run test:unit` | Unit tests only (a few seconds) |
| `npm run test:integration` | Multiplayer checks on a test server at port 2568 (about 20 s) |
| `npm run test:latency` | The same checks with 150 ms simulated latency (about 30 s) |

The integration tests start their own server, so they can run while the dev
server is up. Set `TEST_PORT` if 2568 is taken.

Browser checks (two-window smoothing, attack visuals, disconnects) are
still manual or scripted outside the repo; see `NETWORKING.md`.
