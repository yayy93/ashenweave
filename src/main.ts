import Phaser from "phaser";
import "./style.css";
import { Client, Room } from "@colyseus/sdk";

const TILE_WIDTH = 64;
const TILE_HEIGHT = 32;
const MAP_SIZE = 20;
const ORIGIN_X = 640;
const ORIGIN_Y = 100;

type GridPoint = {
  x: number;
  y: number;
};

const BLOCKED_TILES: GridPoint[] = [
  { x: 3, y: 4 },
  { x: 4, y: 4 },
  { x: 11, y: 3 },
  { x: 12, y: 3 },
  { x: 12, y: 10 },
  { x: 3, y: 12 },
  { x: 4, y: 12 },
  { x: 10, y: 13 },
];

function toScreen(x: number, y: number): GridPoint {
  return {
    x: ORIGIN_X + (x - y) * (TILE_WIDTH / 2),
    y: ORIGIN_Y + (x + y) * (TILE_HEIGHT / 2),
  };
}

class WorldScene extends Phaser.Scene {
  private player!: Phaser.GameObjects.Container;
  private playerGrid: GridPoint = { x: 8, y: 8 };
  private networkElapsed = 0;
  private connected = false;
  private room?: Room;
  private remotePlayers = new Map<
  string,
  Phaser.GameObjects.Container
>();

private createRemotePlayer(): Phaser.GameObjects.Container {
  const container = this.add.container(0, 0);
  const art = this.add.graphics();

  art.fillStyle(0x14241b, 0.35);
  art.fillEllipse(0, 0, 30, 14);

  art.fillStyle(0xb66bd1, 1);
  art.fillPoints(
    [
      { x: -10, y: -23 },
      { x: 10, y: -23 },
      { x: 13, y: -5 },
      { x: 0, y: 2 },
      { x: -13, y: -5 },
    ],
    true,
  );

  art.fillStyle(0xe6bd91, 1);
  art.fillCircle(0, -28, 8);

  art.fillStyle(0x493052, 1);
  art.fillPoints(
    [
      { x: -9, y: -29 },
      { x: -5, y: -39 },
      { x: 6, y: -39 },
      { x: 10, y: -29 },
      { x: 5, y: -32 },
      { x: -5, y: -32 },
    ],
    true,
  );

  container.add(art);
  return container;
}

private async connectMultiplayer(): Promise<void> {
  try {
    const client = new Client("ws://localhost:2567");
    const room = await client.joinOrCreate("ashenweave");

    this.room = room;

    room.onMessage("players", (players: Record<
      string,
      { x: number; y: number }
    >) => {
      for (const [sessionId, position] of Object.entries(players)) {
        // Your own character is already drawn locally.
if (sessionId === room.sessionId) {
  this.playerGrid.x = position.x;
  this.playerGrid.y = position.y;
  this.updatePlayerScreenPosition();
  continue;
}
        let remote = this.remotePlayers.get(sessionId);

        if (!remote) {
          remote = this.createRemotePlayer();
          this.remotePlayers.set(sessionId, remote);
        }

        const screen = toScreen(position.x, position.y);
        remote.setPosition(screen.x, screen.y);
        remote.setDepth((position.x + position.y) * 10 + 10);
      }

      // Remove characters that are no longer in the server's player list.
      for (const [sessionId, remote] of this.remotePlayers) {
        if (!(sessionId in players)) {
          remote.destroy();
          this.remotePlayers.delete(sessionId);
        }
      }
    });

    room.onLeave(() => {
      this.connected = false;
      this.statusText.setText("Disconnected from the frontier");
    });

    this.connected = true;
    this.statusText.setText("Connected — entering the frontier...");
    room.send("sync", {});
  } catch (error) {
    console.error("Could not connect to Ashenweave:", error);
    this.statusText.setText("Offline — multiplayer unavailable");
  }
}

  private keys!: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    w: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
  };
  private statusText!: Phaser.GameObjects.Text;

  constructor() {
    super("WorldScene");
  }

  create(): void {
    this.drawWorld();
    this.createObstacles();
    this.createPlayer();
    this.createHud();
    this.setupInput();

    this.cameras.main.setBounds(0, 0, 1280, 800);
    this.cameras.main.startFollow(this.player, true, 0.08, 0.08);

    void this.connectMultiplayer();

  }

  private drawWorld(): void {
    const ground = this.add.graphics();

    for (let x = 0; x < MAP_SIZE; x++) {
      for (let y = 0; y < MAP_SIZE; y++) {
        const screen = toScreen(x, y);
        const isPath = Math.abs(x - y) <= 1;

        const color = isPath
          ? (x + y) % 2 === 0 ? 0x947650 : 0x876b49
          : (x + y) % 2 === 0 ? 0x497c54 : 0x42754e;

        ground.fillStyle(color, 1);
        ground.fillPoints(
          [
            { x: screen.x, y: screen.y },
            { x: screen.x + TILE_WIDTH / 2, y: screen.y + TILE_HEIGHT / 2 },
            { x: screen.x, y: screen.y + TILE_HEIGHT },
            { x: screen.x - TILE_WIDTH / 2, y: screen.y + TILE_HEIGHT / 2 },
          ],
          true,
        );

        ground.lineStyle(1, 0x203e31, 0.28);
        ground.strokePoints(
          [
            { x: screen.x, y: screen.y },
            { x: screen.x + TILE_WIDTH / 2, y: screen.y + TILE_HEIGHT / 2 },
            { x: screen.x, y: screen.y + TILE_HEIGHT },
            { x: screen.x - TILE_WIDTH / 2, y: screen.y + TILE_HEIGHT / 2 },
          ],
          true,
        );
      }
    }
  }

  private createObstacles(): void {
    for (const tile of BLOCKED_TILES) {
      const screen = toScreen(tile.x, tile.y);
      const object = this.add.container(screen.x, screen.y);

      const art = this.add.graphics();

      if ((tile.x + tile.y) % 2 === 0) {
        // A simple tree: trunk, shadow, and leafy canopy.
        art.fillStyle(0x263b2b, 0.3);
        art.fillEllipse(0, 7, 42, 18);

        art.fillStyle(0x765238, 1);
        art.fillRect(-5, -24, 10, 30);

        art.fillStyle(0x2d593c, 1);
        art.fillCircle(0, -34, 23);

        art.fillStyle(0x4c8451, 1);
        art.fillCircle(-8, -41, 15);
        art.fillCircle(9, -38, 14);
      } else {
        // A simple boulder.
        art.fillStyle(0x263b2b, 0.3);
        art.fillEllipse(0, 6, 42, 18);

        art.fillStyle(0x777f7a, 1);
        art.fillPoints(
          [
            { x: -19, y: -5 },
            { x: -12, y: -24 },
            { x: 4, y: -31 },
            { x: 20, y: -14 },
            { x: 16, y: 2 },
            { x: -8, y: 5 },
          ],
          true,
        );

        art.fillStyle(0xa4aaa0, 0.65);
        art.fillTriangle(-11, -19, 3, -27, 2, -11);
      }

      object.add(art);
      object.setDepth((tile.x + tile.y) * 10 + 5);
    }
  }

  private createPlayer(): void {
    this.player = this.add.container(0, 0);

    const art = this.add.graphics();

    // Shadow
    art.fillStyle(0x14241b, 0.35);
    art.fillEllipse(0, 0, 30, 14);

    // Body and cloak
    art.fillStyle(0x3479a8, 1);
    art.fillPoints(
      [
        { x: -10, y: -23 },
        { x: 10, y: -23 },
        { x: 13, y: -5 },
        { x: 0, y: 2 },
        { x: -13, y: -5 },
      ],
      true,
    );

    // Head
    art.fillStyle(0xe6bd91, 1);
    art.fillCircle(0, -28, 8);

    // Hair / hood
    art.fillStyle(0x263b4b, 1);
    art.fillPoints(
      [
        { x: -9, y: -29 },
        { x: -5, y: -39 },
        { x: 6, y: -39 },
        { x: 10, y: -29 },
        { x: 5, y: -32 },
        { x: -5, y: -32 },
      ],
      true,
    );

    this.player.add(art);
    this.updatePlayerScreenPosition();
  }

  private createHud(): void {
    const panel = this.add.rectangle(16, 16, 320, 76, 0x14241f, 0.88);
    panel.setOrigin(0, 0);
    panel.setScrollFactor(0);
    panel.setDepth(1000);
    panel.setStrokeStyle(1, 0x9bb79b, 0.8);

    const title = this.add.text(30, 25, "ASHENWEAVE", {
      fontFamily: "Arial, Helvetica, sans-serif",
      fontSize: "18px",
      color: "#f2f4ed",
      fontStyle: "bold",
    });
    title.setScrollFactor(0).setDepth(1001);

    this.statusText = this.add.text(
      30,
      51,
      "The Fractured Frontier  •  Explore",
      {
        fontFamily: "Arial, Helvetica, sans-serif",
        fontSize: "12px",
        color: "#c6d7c4",
      },
    );
    this.statusText.setScrollFactor(0).setDepth(1001);

    const controls = this.add.text(
      16,
      104,
      "MOVE: WASD / ARROWS",
      {
        fontFamily: "Arial, Helvetica, sans-serif",
        fontSize: "11px",
        color: "#f2f4ed",
        backgroundColor: "#14241f",
        padding: { x: 8, y: 6 },
      },
    );
    controls.setScrollFactor(0).setDepth(1000);
  }

  private setupInput(): void {
    if (!this.input.keyboard) {
      throw new Error("Keyboard input is unavailable.");
    }

    this.keys = this.input.keyboard.addKeys({
      up: "UP",
      down: "DOWN",
      left: "LEFT",
      right: "RIGHT",
      w: "W",
      a: "A",
      s: "S",
      d: "D",
    }) as typeof this.keys;
  }

  private updatePlayerScreenPosition(): void {
    const screen = toScreen(this.playerGrid.x, this.playerGrid.y);
    this.player.setPosition(screen.x, screen.y);
    this.player.setDepth((this.playerGrid.x + this.playerGrid.y) * 10 + 10);
  }

  private isBlocked(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) {
      return true;
    }

    return BLOCKED_TILES.some(
      (tile) => Math.hypot(tile.x - x, tile.y - y) < 0.65,
    );
  }




update(_time: number, delta: number): void {
  const speed = 3.5;
  const dt = Math.min(delta / 1000, 0.05);

  let dx = 0;
  let dy = 0;

  if (this.keys.left.isDown || this.keys.a.isDown) dx -= 1;
  if (this.keys.right.isDown || this.keys.d.isDown) dx += 1;
  if (this.keys.up.isDown || this.keys.w.isDown) dy -= 1;
  if (this.keys.down.isDown || this.keys.s.isDown) dy += 1;

  if (dx !== 0 && dy !== 0) {
    dx *= Math.SQRT1_2;
    dy *= Math.SQRT1_2;
  }

  const nextX = this.playerGrid.x + dx * speed * dt;
  const nextY = this.playerGrid.y + dy * speed * dt;

  if (!this.isBlocked(nextX, this.playerGrid.y)) {
    this.playerGrid.x = nextX;
  }

  if (!this.isBlocked(this.playerGrid.x, nextY)) {
    this.playerGrid.y = nextY;
  }

  this.updatePlayerScreenPosition();

  // Relay the locally calculated position to the multiplayer server.
  if (this.connected && this.room) {
    this.networkElapsed += delta;

    if (this.networkElapsed >= 50) {
      this.networkElapsed = 0;
      this.room.send("move", {
        x: this.playerGrid.x,
        y: this.playerGrid.y,
      });
    }
  }
}



}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: 1024,
  height: 640,
  backgroundColor: "#182b31",
  scene: [WorldScene],
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
});
