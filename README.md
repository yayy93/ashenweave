# Ashenweave

A browser-first, persistent multiplayer fantasy action RPG set in the Highland Kingdoms, a world of ancient civilizations and forgotten territories.

![The village square in the Babylon.js 3D prototype](docs/screenshots/babylon-visual-fidelity/10-new-default-view.png)

## Highlights

- **Server-authoritative multiplayer.** A Colyseus server runs each map as a room with a fixed 20 Hz simulation loop and sends one state patch per step.
- **Responsive under lag.** The client predicts its own movement, interpolates other players from a state timeline and smooths jitter. The integration tests run with simulated latency (`npm run test:latency`).
- **One simulation, two sides.** Movement and collision live in `shared/`, so the client and server run the same step against the same Tiled maps.
- **Two clients.** The original 2D client uses Phaser 4. The 3D prototype in `apps/client-babylon/` uses Babylon.js (WebGPU) and reuses the networking code unchanged.
- **Asset pipeline.** Python tools generate maps, tilesets and character sheets (`tools/`). Models go through a Blender and glTF optimization pipeline. Third-party assets are CC0 and credited in `CREDITS.json`.

## Stack

TypeScript, Node.js 24, Colyseus, Phaser 4, Babylon.js, Vite, Tiled, Python, Blender

## Running it

Requires **Node.js 24+**.

```bash
npm install
(cd apps/server && npm install && npm run dev)            # game server
npm run dev                                                # 2D client
(cd apps/client-babylon && npm install && npm run dev)    # 3D prototype
```

## Tests

```bash
npm test               # type checks, unit and integration tests
npm run test:latency   # integration tests with 150 ms of simulated latency
```

## Documentation

- [Game design document](docs/GAME_DESIGN_DOCUMENT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Networking](docs/NETWORKING.md)
- [3D engine evaluation](docs/ENGINE_EVALUATION_3D.md)
- [Babylon.js prototype](docs/BABYLON_PROTOTYPE.md)
- [Art bible](docs/ART_BIBLE.md)
