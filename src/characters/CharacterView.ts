import Phaser from "phaser";
import type { Facing } from "../../shared/facing";
import type { CharacterDefinition } from "./types";

const WALK_CYCLE_SPEED = 0.012;
const WALK_BOB_HEIGHT = 3;
const WALK_SWAY = 0.025;
const IDLE_BREATH_SPEED = 0.002;
const IDLE_BREATH_SCALE = 0.012;

export const ATTACK_DURATION_MS = 320;
const ATTACK_LUNGE = 12;

const FACING_VECTORS: Record<Facing, { x: number; y: number }> = {
  down: { x: 0, y: 1 },
  up: { x: 0, y: -1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

type CharacterViewOptions = {
  name?: string;
  // Ground ring colour, used to tell your own character apart from others.
  ringColor: number;
};

// Draws and animates one character. It knows nothing about networking:
// callers tell it where the character is, which way it faces, whether it is
// moving, and when it attacks.
export class CharacterView {
  // Outer container: world position. Only setPosition() moves it.
  readonly container: Phaser.GameObjects.Container;
  // Inner container: the artwork. Animation only ever touches this.
  private readonly body: Phaser.GameObjects.Container;
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly attackTrail: Phaser.GameObjects.Graphics;
  private readonly definition: CharacterDefinition;

  private facing: Facing = "down";
  private moving = false;
  private animTime = 0;
  // Negative when not attacking.
  private attackElapsed = -1;

  static preload(scene: Phaser.Scene, definitions: CharacterDefinition[]): void {
    for (const definition of definitions) {
      scene.load.spritesheet(definition.sheet.key, definition.sheet.url, {
        frameWidth: definition.sheet.frameWidth,
        frameHeight: definition.sheet.frameHeight,
      });
    }
  }

  constructor(
    scene: Phaser.Scene,
    definition: CharacterDefinition,
    options: CharacterViewOptions,
  ) {
    this.definition = definition;
    this.container = scene.add.container(0, 0);
    this.body = scene.add.container(0, 0);

    // Shadow and ring stay on the ground while the body bobs.
    const ground = scene.add.graphics();
    const { width, height } = definition.shadow;
    ground.fillStyle(0x14241b, 0.35);
    ground.fillEllipse(0, 0, width, height);
    ground.lineStyle(2, options.ringColor, 0.85);
    ground.strokeEllipse(0, 0, width + 6, height + 4);

    this.sprite = scene.add.image(0, 0, definition.sheet.key, 0);
    this.sprite.setOrigin(0.5, 1);
    this.sprite.setScale(definition.scale);
    this.body.add(this.sprite);

    this.attackTrail = scene.add.graphics();

    this.container.add([ground, this.body, this.attackTrail]);

    if (options.name) {
      const labelY = -definition.sheet.frameHeight * definition.scale - 8;
      const label = scene.add.text(0, labelY, options.name, {
        fontFamily: "Arial",
        fontSize: "12px",
        color: "#ffffff",
        stroke: "#241b2f",
        strokeThickness: 3,
      });
      label.setOrigin(0.5, 0.5);
      this.container.add(label);
    }

    this.applyFacing();
  }

  get currentFacing(): Facing {
    return this.facing;
  }

  setPosition(x: number, y: number): void {
    this.container.setPosition(x, y);
    // Feet position decides draw order in the top-down world.
    this.container.setDepth(y);
  }

  setFacing(facing: Facing): void {
    if (facing === this.facing) return;
    this.facing = facing;
    this.applyFacing();
  }

  setMoving(moving: boolean): void {
    this.moving = moving;
  }

  // Starts the attack animation. Returns false if one is already playing.
  attack(): boolean {
    if (this.attackElapsed >= 0) return false;
    this.attackElapsed = 0;
    return true;
  }

  update(delta: number): void {
    this.animTime += delta;

    let offsetX = 0;
    let offsetY = 0;
    let rotation = 0;
    let scaleY = 1;

    if (this.moving) {
      const cycle = this.animTime * WALK_CYCLE_SPEED;
      offsetY = -Math.abs(Math.sin(cycle)) * WALK_BOB_HEIGHT;
      rotation = Math.sin(cycle) * WALK_SWAY;
    } else {
      scaleY = 1 + Math.sin(this.animTime * IDLE_BREATH_SPEED) * IDLE_BREATH_SCALE;
    }

    this.attackTrail.clear();

    if (this.attackElapsed >= 0) {
      this.attackElapsed += delta;
      const progress = this.attackElapsed / ATTACK_DURATION_MS;

      if (progress >= 1) {
        this.attackElapsed = -1;
      } else {
        const lunge = this.attackLunge(progress);
        const direction = FACING_VECTORS[this.facing];
        offsetX += direction.x * lunge * ATTACK_LUNGE;
        offsetY += direction.y * lunge * ATTACK_LUNGE;
        this.drawThrust(progress, offsetX, offsetY);
      }
    }

    this.body.setPosition(offsetX, offsetY);
    this.body.setRotation(rotation);
    this.body.setScale(1, scaleY);
  }

  destroy(): void {
    // Destroys the body, sprite, ground, trail and label with it.
    this.container.destroy();
  }

  private applyFacing(): void {
    const view = this.definition.facings[this.facing];
    this.sprite.setFrame(view.frame);
    this.sprite.setFlipX(view.flipX ?? false);
  }

  // Wind back, thrust forward, then recover. Returns -0.3..1.
  private attackLunge(progress: number): number {
    if (progress < 0.25) return -0.3 * (progress / 0.25);
    if (progress < 0.5) return -0.3 + 1.3 * ((progress - 0.25) / 0.25);
    return 1 - (progress - 0.5) / 0.5;
  }

  // A short spear-thrust streak in front of the character at chest height.
  private drawThrust(progress: number, offsetX: number, offsetY: number): void {
    if (progress < 0.3 || progress > 0.7) return;

    const alpha = 1 - Math.abs(progress - 0.5) / 0.2;
    const direction = FACING_VECTORS[this.facing];
    const chestY = -this.definition.sheet.frameHeight * this.definition.scale * 0.55;
    const startX = offsetX + direction.x * 14;
    const startY = chestY + offsetY + direction.y * 14;

    this.attackTrail.lineStyle(3, 0xfff1c9, alpha);
    this.attackTrail.lineBetween(
      startX,
      startY,
      startX + direction.x * 30,
      startY + direction.y * 30,
    );
  }
}
