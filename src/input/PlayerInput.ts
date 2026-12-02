import Phaser from "phaser";

// Keyboard controls for the local player.
export class PlayerInput {
  private readonly keys: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    w: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    attack: Phaser.Input.Keyboard.Key;
  };
  private attackRequested = false;

  constructor(scene: Phaser.Scene) {
    if (!scene.input.keyboard) {
      throw new Error("Keyboard input is unavailable.");
    }

    this.keys = scene.input.keyboard.addKeys({
      up: "UP",
      down: "DOWN",
      left: "LEFT",
      right: "RIGHT",
      w: "W",
      a: "A",
      s: "S",
      d: "D",
      attack: "SPACE",
    }) as typeof this.keys;

    // Use the key's down event rather than JustDown(): a tap that is pressed
    // and released within one frame would otherwise be missed.
    const requestAttack = () => {
      this.attackRequested = true;
    };
    this.keys.attack.on("down", requestAttack);
    // Phaser keeps Key objects across scene restarts (e.g. travelling to
    // another map), so drop this listener with the scene.
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.keys.attack.off("down", requestAttack));
  }

  // Held direction, each axis -1, 0 or 1.
  direction(): { dx: number; dy: number } {
    let dx = 0;
    let dy = 0;

    if (this.keys.left.isDown || this.keys.a.isDown) dx -= 1;
    if (this.keys.right.isDown || this.keys.d.isDown) dx += 1;
    if (this.keys.up.isDown || this.keys.w.isDown) dy -= 1;
    if (this.keys.down.isDown || this.keys.s.isDown) dy += 1;

    return { dx, dy };
  }

  // Whether attack was pressed since the last call.
  consumeAttack(): boolean {
    const requested = this.attackRequested;
    this.attackRequested = false;
    return requested;
  }
}
