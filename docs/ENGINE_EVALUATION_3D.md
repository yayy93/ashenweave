# Ashenweave in 3D: architecture comparison and migration feasibility

**Status:** proposal for decision, 2026-11-13. Nothing has been migrated. The
Phaser game is unchanged and stays the working fallback.

**Note:** the concept image mentioned in the request was not attached or
found in the repository. This report does not depend on it, but it should be
added to `art/reference/` before the prototype's visual targets are set.

---

## 1. Summary

**The decision that matters most is the platform, not the engine.** The GDD
says "browser-first", and that one requirement decides between the two
viable options.

| If… | Choose | Why |
|---|---|---|
| A downloadable desktop client is acceptable, with the browser secondary or later | **Godot 4** with the existing TypeScript and Colyseus server | Best visuals, the Forward+ renderer, and a real editor for building 3D worlds. The server carries over; the client is rewritten. |
| The game must stay browser-first | **Babylon.js** with the existing TypeScript client and server stack | The shared movement and collision code, the Colyseus SDK and prediction all carry over unchanged, and it uses WebGPU in the browser. World-building happens in Blender rather than an engine editor. |

**My recommendation: Godot 4, desktop-first, with the existing server.** Your
goal is a believable, explorable 3D world, and that is limited mostly by how
efficiently it can be built. Godot's editor (terrain, scenes, animation,
lighting) is far better for that than assembling scenes for a browser
renderer. On desktop, Godot's Forward+ renderer gives the lighting quality an
immersive RPG needs.

**This depends on you accepting a downloadable desktop client.** Godot's web
export can only use its lower-quality renderer (§4.2). If browser-first is
non-negotiable, choose Babylon.js instead.

**What the prototype must prove first.** Two things:

- that Godot can talk to our Colyseus 0.18 server reliably;
- how the same village scene looks on desktop and in a web export.

The Colyseus Godot SDK is official and supports web export, but it is in
beta and has no client-side prediction (§3).

---

## 2. What the current repository gives us

| Part | Files | With a Godot client | With Babylon.js |
|---|---|---|---|
| Rooms per map, room definition, startup checks | `apps/server/src/gameServer.ts`, `rooms/` | **Kept** | **Kept** |
| Fixed 20 Hz simulation loop, one patch per step | `fixedStepLoop.ts` | **Kept** | **Kept** |
| Travel between maps: tickets, exits, link checks, freezing | `travel/`, `systems/travel.ts`, `shared/maps/exits.ts` | **Kept.** Exits become 3D trigger volumes projected onto the ground. | **Kept** |
| World hierarchy and locations | `shared/regions.ts` | **Kept** | **Kept** |
| Server movement system: jitter buffer, input budget, freeze | `systems/movement.ts` | **Kept**, with moves on the X/Z ground plane and height read from the terrain | **Kept**, same change |
| Movement rule and collision | `shared/movement.ts`, `shared/maps/collision.ts` | **Server keeps them.** The client needs a GDScript copy for prediction (two copies to keep identical). | **Kept on both sides**, one copy |
| Synchronised state | `schema.ts` | **Kept**, adding height and rotation; positions move to float64 | **Kept**, same change |
| Input pipeline (`defineInput`, `room.input`) and acknowledgements | room and SDK | **Not available.** The Godot SDK has no `room.input`, so moves go as messages with our own sequence numbers. | **Kept** |
| Client prediction and smoothing | `src/net/*` | **Rewritten** in GDScript (§3) | **Kept** |
| Phaser rendering, HUD, input | `src/world`, `src/ui`, `src/characters`, `src/scenes` | Replaced (kept as the fallback) | Replaced (kept as the fallback) |
| Tiled loader and maps | `shared/maps/loadTiledMap.ts`, `public/assets/maps` | Gameplay data converts (§5); terrain and props don't | Same |
| Tests: unit, integration, latency | `tests/` | **Kept.** They test the server with headless TypeScript clients, whatever the client engine. | **Kept** |
| Art Bible, pipeline, PoC kit | `docs/`, `art/` | Universe, kingdoms, symbols and palette carry over. Camera, sprite and asset sections need rewriting for 3D. | Same |

**What's missing either way:** characters and persistence, combat, enemies,
NPCs, quests, inventory, the world map, reconnection, and accounts. These are
mostly server work, written once in TypeScript whichever client is chosen.

---

## 3. Can the TypeScript server talk reliably to a Godot client?

**Yes, with caveats.** Colyseus now ships an official Godot SDK:

- It is a GDExtension in [colyseus/native-sdk](https://github.com/colyseus/native-sdk), MIT licensed, tracking server 0.18.x (latest Godot tag v0.18.10).
- **Platforms:** Windows, macOS, Linux, iOS, Android and **Web**. Web export needs "Extensions Support" enabled.
- **Supported:** joining rooms, schema state sync with `on_add`, `on_remove` and `listen` callbacks, `send_message` and `message_received`. Schema code generation for GDScript is available via `npx schema-codegen --gdscript`.
- **Caveats:**
  - Officially **beta**: "may not be stable… expect some breaking changes".
  - It does not support Godot's C# (.NET) build, so the client would be GDScript.
  - It has **no client-side prediction, reconciliation or input pipeline**. The native prediction design (`PREDICTED_ACTIONS.md`) is marked "Design — not started".

**What that means in practice:**

1. **Moves as messages.** The local player sends `move { seq, dx, dz }` messages. The server applies them through the existing movement system and records the last applied `seq` on the player's state.
2. **Prediction in GDScript.** The Godot client applies the same movement rule immediately and replays unacknowledged moves when the server's position arrives. This is what the TypeScript SDK does for us today. It's about a week of focused work plus tests, and the movement rule then exists in two languages. A shared test file of input sequences and expected positions, run against both, keeps them identical.
3. **Remote players** are smoothed in GDScript with an interpolation buffer, the same approach as `StateTimeline` today.
4. **Fallback if the SDK proves unreliable.** Godot's built-in `WebSocketPeer` with our own JSON protocol is always possible, at the cost of Colyseus' delta-encoded state sync.

The prototype tests this directly: two Godot clients, desktop and web, on the
existing server, at 0 and 150 ms latency.

---

## 4. Engine comparison

### 4.1 Overview

| | **Godot 4** (recommended if desktop-first) | **Babylon.js 8** (recommended if browser-first) | **Three.js** | **Phaser 4** (current) |
|---|---|---|---|---|
| Type | Full engine and editor | Full web engine, TypeScript | Rendering library | 2D engine |
| Best visuals | Desktop: Forward+ (global illumination, volumetric fog, high-quality shadows). Web: Compatibility renderer (WebGL 2) only. | WebGPU and WebGL 2 in the browser, PBR materials, area lights, image-based shadows | WebGPU and WebGL 2 renderers; quality depends on what you build | 2D only |
| World-building tools | **Strong:** scene editor, terrain plugins (e.g. Terrain3D), lighting and animation in-engine | Inspector and node material editor; levels built in Blender and exported as glTF | Blender plus custom tooling | Tiled |
| Character animation and customisation | Animation trees, skeleton retargeting, mesh swapping built in | Skeletons, animation groups; blending code written by us | Animation mixer; more code | Spritesheets |
| Reuse of the existing client code | Low: rewrite in GDScript | **High:** prediction, connection and shared rules carry over | High (same as Babylon) | Full |
| Colyseus support | Official SDK, beta, no prediction | **Mature TypeScript SDK with prediction** (in use today) | Same as Babylon | Same |
| Browser delivery | Yes, but WebGL 2 only, larger downloads, and C# not supported on web | Native: it *is* a web page | Native | Native |
| Desktop delivery | Native | Through a wrapper (Electron or Tauri) | Through a wrapper | Through a wrapper |
| Cost and licence | Free, MIT | Free, Apache 2.0 | Free, MIT | Free, MIT |
| Main risk | SDK beta; two copies of the movement rule; web quality ceiling | No engine editor, so world-building throughput is lower; we build more engine pieces ourselves | Most engine work of the four | Can't deliver the 3D vision |

Three.js is a fine renderer, but for a game it means building what Babylon.js
already provides (scene graph tooling, physics integration, animation
blending, audio, inspector). If we stay in the browser, Babylon.js is the
better choice of the two.

### 4.2 Godot in the browser

From the official Godot 4.5 documentation:

- web exports use only the **Compatibility renderer (WebGL 2)**;
- Forward+ and Mobile are not available on the web until Godot supports WebGPU (an open pull request, with no date);
- C# projects can't be exported to the web.

A Godot web build of Ashenweave would therefore look clearly simpler than the
desktop build: no global illumination, simpler fog and fewer shadow options.
It also needs a larger download than a Babylon.js page. That's why the
platform decision comes first.

### 4.3 What the engine doesn't solve

The look of the concept art comes mainly from **3D art production**:
terrain, buildings, vegetation, characters and their textures and animations.
Any of these engines can render a beautiful scene. None of them makes the
assets.

Free assets are a starting point, not the final look:

- **Poly Haven** (CC0): realistic textures, sky maps (HDRIs), rocks and some vegetation.
- **Quaternius and KayKit** (CC0): mostly stylised assets, useful as stand-ins.
- **Mixamo** (free with an Adobe account): character animations.

Matching the concept art at scale means some combination of:

- purchased asset packs;
- commissioned 3D art;
- AI 3D-model generation followed by cleanup in Blender.

This needs its own art plan and budget decision after the prototype.

---

## 5. Migrating the Tiled map data

Tiled describes flat maps. In a 3D world:

| Tiled data | In 3D |
|---|---|
| Spawns, markers, exits, location areas | **Convert directly.** Tiled x and y become world X and Z; height comes from the terrain. A one-off script converts the current maps' gameplay data. |
| Collision tiles and shapes | Used as reference only. 3D maps get their collision from the scene. |
| Terrain tiles, placed props | Can't convert meaningfully. They are rebuilt as 3D terrain and models; the Tiled layouts can guide placement. |

**The new map pipeline:**

1. Each map is built as a Godot scene.
2. An editor script exports a **map data file** for the server containing:
   - a height grid;
   - collision footprints on the ground plane (as circles, rectangles and polygons, the same kinds the server already understands);
   - spawns, exits, markers and location areas.
3. The server loads that file through the existing `loadMap` and collision code, and the fingerprint check stays.

The server stays authoritative on the ground plane, with height sampled from
the terrain. This "2.5D server" model is common in MMOs: it keeps the
authoritative simulation cheap and reuses everything we've built.

Jumping and climbing would need extra vertical rules later.

---

## 6. Characters, persistence, combat and NPCs

### 6.1 Characters and accounts

The game opens with: **Main Menu → Character Selection → Character Creation → Enter World.**

- **Characters** have:
  - a name, unique and validated by the server;
  - appearance (body, face, skin tone, hair, colours), stored as data;
  - origin (kingdom);
  - class or combat identity;
  - their saved map, position and facing;
  - discovered locations.
- **Appearance** uses modular parts on one shared skeleton: interchangeable meshes for head, hair, torso, legs and gear, plus colour parameters. The creation screen offers only parts that actually exist and render correctly together.
- **Accounts:**
  - Development: guest identity, a random token stored on the device.
  - Public play: proper authentication, either email and password with a slow password hash (scrypt, built into Node) and session tokens, or OAuth sign-in. Colyseus' `@colyseus/auth` module covers both.
  - This must be decided before any public playtest.
- **Travel with persistence:** the travel ticket gains the character ID. The destination room loads the character from storage instead of trusting the ticket alone, and joining a map without a valid ticket or saved location is refused. That closes today's development back door (`?map=`).

### 6.2 Storage: Node 24's built-in SQLite

| Question | Answer |
|---|---|
| Status | `node:sqlite` is **Stability 1.2, release candidate** since Node 24.15. No flag has been needed since 22.13. No npm package and nothing to compile. |
| API | Synchronous (`DatabaseSync`). Fine at development scale. In production, run writes off the 20 Hz game loop: save on events and periodically, never every step. |
| Compatibility | Needs Node 24 on every machine that runs the server, including the test runner; you've approved the upgrade. The repo would pin it with `engines` and `.nvmrc`. |
| Backups | `sqlite.backup(db, path)` copies a live database in batches while the game runs. A daily copy, plus one before each migration, is enough for development. |
| Concurrency | Turn on WAL mode (`PRAGMA journal_mode=WAL`) so reads don't block writes, and set a busy `timeout`. One server process owns the file. |
| Migrations | Numbered SQL files (`001_accounts.sql`, `002_characters.sql`…) applied in order and recorded in a `schema_migrations` table on startup, each inside a transaction. They're tested by building a fresh database in the test suite. |
| Production | SQLite is fine for a private playtest on one server. For public multiplayer with several server processes, move to **PostgreSQL**. Code reaches storage through small repository modules (`CharacterStore`, `AccountStore`), so the switch replaces those modules, not game code. |

### 6.3 Combat, enemies and NPCs

These are server systems, unaffected by the engine choice:

- **Combat:** the client sends an attack *intent*. The server checks cooldown, range and facing, rewinds positions by the attacker's delay to judge hits (Colyseus' state rewind), and applies damage, death and respawn. Clients play immediate effects; health comes only from the server.
- **Enemies:** server entities in the room state with a simple state machine (idle, patrol, chase, attack, return, dead), using the shared collision. Spawn points come from map markers, which already exist (for example `hyena-hollow`).
- **NPCs and quests:** dialogue and quests are data files (JSON) with conditions and rewards, run on the server. NPC positions come from map markers, which already exist (`village-elder` and others). The first questline centres on the Forgotten Watchtower.

---

## 7. Tools and dependencies needed

| Tool | Cost | For | Approval needed |
|---|---|---|---|
| Godot 4.5 or newer (standard build, not .NET), plus export templates | Free | The 3D client | Yes (new engine) |
| Colyseus Godot SDK (GDExtension) | Free, MIT, beta | Networking | Yes |
| Terrain3D (or Godot's built-in heightmap tools) | Free, MIT | Terrain; web support to verify | Part of the prototype |
| Blender | Free | Asset fixes, modular characters, exporting | Recommended |
| Node 24 LTS | Free | Built-in SQLite | Already approved |
| CC0 assets (Poly Haven, Quaternius, KayKit) | Free | Placeholder art | No |
| Purchased or commissioned 3D art | Paid | Final look | Later decision |

With Babylon.js instead, the client adds `@babylonjs/core` and `@babylonjs/loaders` from npm (free, Apache 2.0), and Blender becomes essential for world-building.

---

## 8. Smallest playable prototype

**Goal:** answer three questions with a working scene.

1. Does a Godot client work reliably with our Colyseus server?
2. Can a Highland village look and feel right in real 3D?
3. What does the web export cost in quality and size?

**Location.** A new folder, `apps/client-godot/`. The Phaser client, the maps and all existing rooms stay untouched. The server gets **one new room type**, `village-3d`, which reuses the movement, travel and loop code.

**Scene.** One village edge, about 80 × 80 m:

| Element | What it shows |
|---|---|
| Terrain | Real elevation: a rise toward the hall, a slope down to the road. Painted grass, red earth and rock using CC0 textures. |
| Elder's Hall | One building with an open doorway and a small interior room that players can walk into. Built from simple modelled parts and CC0 materials: stone walls with timber bands and a flat roof, following the Art Bible's Highland design. |
| Nature | Acacia or juniper trees, rocks and grass clumps (CC0), placed on the terrain. |
| Character | One player character (CC0 rig with idle and walk animations) controlled with WASD. |
| Camera | Elevated and angled, following smoothly, with limited zoom and collision so walls don't block the view. |
| Lighting | Sun with shadows, sky lighting, light distance fog; one day setting. |
| Interaction | Approaching the hall door shows "E: Enter the Elder's Hall"; pressing it walks you inside. |
| Multiplayer | Two Godot clients join the same `village-3d` room, see each other move smoothly, with server-authoritative movement and client prediction. |

**Measured and reported:**

| Area | Measurements |
|---|---|
| Desktop build (Forward+) | Frame rate and memory |
| Web export (Compatibility) | Frame rate, download size, visual difference, side-by-side screenshots |
| Networking | Movement prediction at 0 and 150 ms latency; correctness of two-client sync |
| SDK | Stability and any workarounds needed |
| Server tests | All existing tests still pass |

**Not in the prototype:** character creation, persistence, combat, quests,
or map travel in 3D. Those follow once the direction is proven.

**Honesty rules:** the concept painting is a reference, not a model. Every
asset in the prototype is CC0, or original and simple. The report will say
plainly where the free assets fall short of the target.

**What I need to start:**

1. Your architecture decision (desktop-first Godot, or browser-first Babylon.js).
2. Approval to install Godot 4.5+ with its export templates and the Colyseus Godot SDK, or for you to install them.
3. The concept image, saved into `art/reference/`.

Blender is optional for the prototype.

---

## 9. Production roadmap

The sizes are relative effort and the order is the dependency order; each
milestone is shippable and tested before the next starts. In parentheses is
what each milestone reuses from today.

| # | Milestone | Size | Content |
|---|---|---|---|
| 1 | **Engine migration and networking** | M | The prototype in §8, then the Godot client architecture: connection, prediction and interpolation in GDScript; shared movement test vectors; the map data exporter; the server loading 3D map data. (Server, tests) |
| 2 | **3D terrain and environment production** | L, ongoing | A 3D Art Bible revision (camera, scale, materials, level of detail). A modular Highland kit: walls, roofs, doors, props. Terrain materials, vegetation set, lighting presets. Choice of asset source (purchased, commissioned or AI-assisted) and budget. |
| 3 | **Characters and persistence** | M | Node 24 and SQLite with migrations. Guest identity. Menu → selection → creation → world. Modular appearance on one skeleton. Saved location and discoveries. |
| 4 | **Multiplayer world exploration** | M | The four 3D maps (village, wilderness, watchtower, dungeon), travel through gates and doorways (existing travel system), the parchment world map with discovered locations, reconnection. (Travel, regions) |
| 5 | **Combat and enemies** | L | Health, damage, death and respawn; server hit checks with rewind; enemy AI; animations for attack, hit and death; combat effects. |
| 6 | **NPCs and quests** | M | Dialogue and quest data, the first Forgotten Watchtower questline, interaction prompts. (Markers) |
| 7 | **Inventory and progression** | M | Items, equipment shown on the character, experience and levels, loot, saving. |
| 8 | **UI, audio, lighting and polish** | M | Interface in the Art Bible style, music and ambience, day and night, weather, particles. |
| 9 | **Testing, optimisation and deployment** | M | Load tests with many headless clients; performance budgets; real accounts and authentication; PostgreSQL; hosting and a private playtest. |

The Phaser client stays runnable throughout, against the same server, until
the 3D client replaces it.

---

## Sources

- Colyseus Godot SDK documentation: https://docs.colyseus.io/getting-started/godot
- Colyseus native SDK (platforms, status, releases): https://github.com/colyseus/native-sdk and https://github.com/colyseus/native-sdk/releases
- Native prediction design (status "Design — not started"): https://github.com/colyseus/native-sdk/blob/main/PREDICTED_ACTIONS.md
- Colyseus roadmap: https://docs.colyseus.io/roadmap
- Godot 4.5 web export documentation: https://docs.godotengine.org/en/4.5/tutorials/export/exporting_for_web.html
- Godot priorities (WebGPU and .NET web export): https://godotengine.org/priorities/
- Babylon.js 8.0 announcement: https://blogs.windows.com/windowsdeveloper/2025/03/27/announcing-babylon-js-8-0/
- Node.js 24 `node:sqlite` documentation: https://nodejs.org/docs/latest-v24.x/api/sqlite.html
