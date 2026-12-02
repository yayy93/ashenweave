import { Color3, PBRMaterial, Quaternion, TransformNode, Vector3, type AbstractMesh, type AnimationGroup, type AssetContainer, type Scene } from "@babylonjs/core";
import { loadContainer } from "../world/models";

// The Watchtower Guardian (tools/blender/guardian.py): rigid ash-stone
// parts on joints, animations Idle, Walk, Sweep, Slam, Hurt, Death. The
// server decides what it does; this plays the matching clip: Sweep and Slam
// when it telegraphs them (timed to strike when the telegraph ends), Walk
// while it moves, Death when it falls, after which its thread-light fades.
const MODEL = "/assets/ashenweave/creatures/guardian.glb";
const WALK_SPEED = 1.6;
// When each attack clip strikes, as a fraction of its length.
const STRIKE_AT = { Sweep: 0.5, Slam: 0.7 } as const;

export class GuardianModel {
  private constructor(private readonly container: AssetContainer) {}

  static async load(scene: Scene): Promise<GuardianModel> {
    return new GuardianModel(await loadContainer(scene, MODEL));
  }

  create(name: string): GuardianRig {
    const entries = this.container.instantiateModelsToScene((n) => `${name}-${n}`, true, { doNotInstantiate: true });
    const holder = new TransformNode(name, this.container.scene);
    for (const node of entries.rootNodes) node.parent = holder;
    const clips = new Map<string, AnimationGroup>();
    for (const group of entries.animationGroups) clips.set(group.name.replace(`${name}-`, ""), group);
    return new GuardianRig(holder, holder.getChildMeshes(false), clips);
  }
}

export class GuardianRig {
  private dead = false;
  private speed = 0;
  private action?: AnimationGroup;
  private flash = 0;
  private glow = 1;
  // Joints' rest poses: restored before each clip starts, since a clip
  // only moves the joints it keys.
  private readonly rest = new Map<TransformNode, { position: Vector3; rotation: Quaternion | null }>();

  constructor(readonly root: TransformNode, readonly meshes: AbstractMesh[], private readonly clips: Map<string, AnimationGroup>) {
    for (const node of root.getDescendants(false)) {
      if (node instanceof TransformNode) this.rest.set(node, { position: node.position.clone(), rotation: node.rotationQuaternion?.clone() ?? null });
    }
    for (const g of clips.values()) g.stop();
    this.loop("Idle");
    for (const m of meshes) m.isPickable = false;
  }

  get position(): Vector3 {
    return this.root.position;
  }

  get isDead(): boolean {
    return this.dead;
  }

  setPosition(p: Vector3): void {
    this.root.position.copyFrom(p);
  }

  // A telegraphed attack: starts the clip so its strike lands when the
  // telegraph's `durationMs` runs out.
  strike(kind: "sweep" | "slam", durationMs: number): void {
    if (this.dead) return;
    const name = kind === "sweep" ? "Sweep" : "Slam";
    const g = this.clips.get(name);
    if (!g) return;
    const fps = g.targetedAnimations[0]?.animation.framePerSecond ?? 30;
    const length = (g.to - g.from) / fps;
    const speed = Math.max(0.5, Math.min(2, (length * STRIKE_AT[name]) / (durationMs / 1000)));
    this.play(name, speed);
  }

  bite(): void {
    // (The Guardian's blows are its telegraphed attacks.)
  }

  hurt(): void {
    this.flash = 1;
    if (!this.dead && !this.action) this.play("Hurt", 1);
  }

  update(dt: number, speed: number, heading: number, dead: boolean): void {
    if (dead !== this.dead) {
      this.dead = dead;
      if (dead) this.play("Death", 1, true);
      else {
        this.action?.stop();
        this.action = undefined;
        this.loop("Idle");
      }
    }
    this.speed += (speed - this.speed) * Math.min(1, dt * 6);
    if (!dead) {
      // The model faces glTF +Z -> Babylon -Z; a ground-plane heading maps
      // to a yaw about Y.
      const yaw = Math.atan2(-Math.cos(heading), Math.sin(heading));
      let d = yaw - this.root.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.root.rotation.y += d * Math.min(1, dt * 5);
      if (!this.action) this.loop(this.speed > 0.3 ? "Walk" : "Idle", this.speed > 0.3 ? Math.max(0.7, this.speed / WALK_SPEED) : 1);
    }
    // Hurt flash on the stone; the thread-light dies with it.
    this.flash = Math.max(0, this.flash - dt * 4);
    this.glow += ((dead ? 0 : 1) - this.glow) * Math.min(1, dt * 0.8);
    for (const m of this.meshes) {
      const material = m.material;
      if (!(material instanceof PBRMaterial)) continue;
      if (material.name.includes("thread_light")) material.emissiveIntensity = 1.6 * this.glow;
      else material.emissiveColor = new Color3(0.4 * this.flash, 0.6 * this.flash, 0.8 * this.flash);
    }
  }

  dispose(): void {
    for (const g of this.clips.values()) g.dispose();
    this.root.dispose(false, false);
  }

  private current?: string;

  private loop(name: string, speed = 1): void {
    const g = this.clips.get(name);
    if (!g) return;
    if (this.current !== name) {
      for (const other of this.clips.values()) if (other !== g) other.stop();
      this.resetPose();
      g.start(true, speed);
      this.current = name;
    }
    g.speedRatio = speed;
  }

  private play(name: string, speed: number, hold = false): void {
    const g = this.clips.get(name);
    if (!g) return;
    for (const other of this.clips.values()) other.stop();
    this.resetPose();
    this.current = name;
    this.action = g;
    g.start(false, speed);
    g.onAnimationGroupEndObservable.addOnce(() => {
      if (hold) {
        g.play();
        g.goToFrame(g.to);
        g.pause();
        return;
      }
      if (this.action === g) this.action = undefined;
      this.current = undefined;
    });
  }

  private resetPose(): void {
    for (const [node, pose] of this.rest) {
      node.position.copyFrom(pose.position);
      if (pose.rotation) node.rotationQuaternion = pose.rotation.clone();
    }
  }
}
