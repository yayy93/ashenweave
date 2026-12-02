import Phaser from "phaser";
// Above every world object (world depth is screen y, so this allows maps up
// to about 15,000 tiles tall).
const HUD_DEPTH = 1_000_000;

const BANNER_FADE_MS = 500;
const BANNER_HOLD_MS = 2200;

// Screen-fixed panel: title, connection status and controls; and a banner
// naming each place the player arrives in.
export class Hud {
  private readonly scene: Phaser.Scene;
  private readonly statusText: Phaser.GameObjects.Text;
  private banner?: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const panel = scene.add.rectangle(16, 16, 320, 76, 0x14241f, 0.88);
    panel.setOrigin(0, 0);
    panel.setScrollFactor(0);
    panel.setDepth(HUD_DEPTH);
    panel.setStrokeStyle(1, 0x9bb79b, 0.8);

    const title = scene.add.text(30, 25, "ASHENWEAVE", {
      fontFamily: "Arial, Helvetica, sans-serif",
      fontSize: "18px",
      color: "#f2f4ed",
      fontStyle: "bold",
    });
    title.setScrollFactor(0).setDepth(HUD_DEPTH + 1);

    this.statusText = scene.add.text(
      30,
      51,
      "The Fractured Frontier  •  Explore",
      {
        fontFamily: "Arial, Helvetica, sans-serif",
        fontSize: "12px",
        color: "#c6d7c4",
      },
    );
    this.statusText.setScrollFactor(0).setDepth(HUD_DEPTH + 1);

    const controls = scene.add.text(
      16,
      104,
      "MOVE: WASD / ARROWS   •   ATTACK: SPACE",
      {
        fontFamily: "Arial, Helvetica, sans-serif",
        fontSize: "11px",
        color: "#f2f4ed",
        backgroundColor: "#14241f",
        padding: { x: 8, y: 6 },
      },
    );
    controls.setScrollFactor(0).setDepth(HUD_DEPTH);
  }

  setStatus(text: string): void {
    this.statusText.setText(text);
  }

  // Briefly shows a place's name across the top of the screen.
  announce(title: string, subtitle: string): void {
    this.banner?.destroy();
    const { width } = this.scene.cameras.main;
    const heading = this.scene.add.text(0, 0, title, {
      fontFamily: "Georgia, 'Times New Roman', serif",
      fontSize: "30px",
      color: "#f4ead2",
      stroke: "#1b1610",
      strokeThickness: 5,
    }).setOrigin(0.5, 0.5);
    const sub = this.scene.add.text(0, 30, subtitle.toUpperCase(), {
      fontFamily: "Arial, Helvetica, sans-serif",
      fontSize: "12px",
      color: "#d9c48f",
      stroke: "#1b1610",
      strokeThickness: 3,
      letterSpacing: 3,
    }).setOrigin(0.5, 0.5);

    const banner = this.scene.add.container(width / 2, 92, [heading, sub]);
    banner.setScrollFactor(0).setDepth(HUD_DEPTH + 2).setAlpha(0);
    this.banner = banner;
    this.scene.tweens.chain({
      targets: banner,
      tweens: [
        { alpha: 1, duration: BANNER_FADE_MS },
        { alpha: 0, duration: BANNER_FADE_MS, delay: BANNER_HOLD_MS },
      ],
      onComplete: () => {
        banner.destroy();
        if (this.banner === banner) this.banner = undefined;
      },
    });
  }
}
