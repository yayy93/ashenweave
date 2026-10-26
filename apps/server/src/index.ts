
import { Server, Room, Client } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";

interface PlayerState {
  x: number;
  y: number;
}

class AshenweaveRoom extends Room {
  private players = new Map<string, PlayerState>();

  onCreate() {
    console.log("Ashenweave room created");

    this.onMessage("move", (client, message: PlayerState) => {
      if (
        !message ||
        typeof message.x !== "number" ||
        typeof message.y !== "number" ||
        !Number.isFinite(message.x) ||
        !Number.isFinite(message.y)
      ) {
        return;
      }

      const player = this.players.get(client.sessionId);
      if (!player) return;

      player.x = Math.max(0, Math.min(19, message.x));
      player.y = Math.max(0, Math.min(19, message.y));

      this.broadcast("players", Object.fromEntries(this.players));
    });

    this.onMessage("sync", (client) => {
      client.send("players", Object.fromEntries(this.players));
    });
  }

  onJoin(client: Client) {
    this.players.set(client.sessionId, { x: 8, y: 8 });

    client.send("players", Object.fromEntries(this.players));
    this.broadcast("players", Object.fromEntries(this.players));

    console.log(`${client.sessionId} joined Ashenweave`);
  }

  onLeave(client: Client) {
    this.players.delete(client.sessionId);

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
