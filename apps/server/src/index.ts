
import { Server, Room, Client } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";

interface PlayerState {
  x: number;
  y: number;
}

interface PlayerInput {
  dx: number;
  dy: number;
}

const MAP_SIZE = 20;
const PLAYER_SPEED = 3.5;
const TICK_RATE_MS = 50;

const BLOCKED_TILES = [
  { x: 3, y: 4 },
  { x: 4, y: 4 },
  { x: 11, y: 3 },
  { x: 12, y: 3 },
  { x: 12, y: 10 },
  { x: 3, y: 12 },
  { x: 4, y: 12 },
  { x: 10, y: 13 },
];

function isBlocked(x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) {
    return true;
  }

  return BLOCKED_TILES.some(
    (tile) => Math.hypot(tile.x - x, tile.y - y) < 0.65,
  );
}

class AshenweaveRoom extends Room {
  private players = new Map<string, PlayerState>();
  private playerInputs = new Map<string, PlayerInput>();

  onCreate() {
    console.log("Ashenweave room created");

    this.onMessage("move", (client, message: PlayerInput) => {
      if (!this.players.has(client.sessionId)) return;

      if (
        !message ||
        typeof message.dx !== "number" ||
        typeof message.dy !== "number" ||
        !Number.isFinite(message.dx) ||
        !Number.isFinite(message.dy) ||
        ![-1, 0, 1].includes(message.dx) ||
        ![-1, 0, 1].includes(message.dy)
      ) {
        return;
      }

      this.playerInputs.set(client.sessionId, {
        dx: message.dx,
        dy: message.dy,
      });
    });

    this.setSimulationInterval((deltaTime) => {
      const dt = Math.min(deltaTime / 1000, 0.05);
      let changed = false;

      for (const [sessionId, player] of this.players) {
        const input = this.playerInputs.get(sessionId);
        if (!input) continue;

        let { dx, dy } = input;

        if (dx !== 0 && dy !== 0) {
          dx *= Math.SQRT1_2;
          dy *= Math.SQRT1_2;
        }

        const nextX = player.x + dx * PLAYER_SPEED * dt;
        const nextY = player.y + dy * PLAYER_SPEED * dt;

        if (!isBlocked(nextX, player.y)) {
          if (nextX !== player.x) changed = true;
          player.x = nextX;
        }

        if (!isBlocked(player.x, nextY)) {
          if (nextY !== player.y) changed = true;
          player.y = nextY;
        }
      }

      if (changed) {
        this.broadcast("players", Object.fromEntries(this.players));
      }
    }, TICK_RATE_MS);
  }

  onJoin(client: Client) {
    this.players.set(client.sessionId, { x: 8, y: 8 });
    this.playerInputs.set(client.sessionId, { dx: 0, dy: 0 });

    client.send("players", Object.fromEntries(this.players));
    this.broadcast("players", Object.fromEntries(this.players));

    console.log(`${client.sessionId} joined Ashenweave`);
  }

  onLeave(client: Client) {
    this.players.delete(client.sessionId);
    this.playerInputs.delete(client.sessionId);

    this.broadcast("players", Object.fromEntries(this.players));

    console.log(`${client.sessionId} left Ashenweave`);
  }
}

const gameServer = new Server({
  transport: new WebSocketTransport(),
});

gameServer.define("ashenweave", AshenweaveRoom);

gameServer.listen(2567).then(() => {
  console.log("Ashenweave server listening on http://localhost:2567");
});
