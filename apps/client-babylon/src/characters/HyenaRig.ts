import { Color3, Mesh, PBRMaterial, TransformNode, Vector3, type AbstractMesh, type AnimationGroup, type AssetContainer, type Scene } from "@babylonjs/core";
import { loadContainer } from "../world/models";

// The hyena model (tools/blender/hyena.py): a rigged mesh with Idle, Walk,
// Run, Bite, Hurt and Death animations and a baked spotted coat. Loaded
// only on maps that have enemies. The server decides where it is and what
// it does; this blends the animations to match: idle/walk/run by ground
// speed, a bite when it strikes, a flinch when hit, death when defeated.
const MODEL = "/assets/ashenweave/creatures/hyena.glb";
// Speeds (m/s) the walk and run cycles were authored for.
const WALK_SPEED = 1.1;
const RUN_SPEED = 3.0;

export class HyenaModel {
  private constructor(private readonly container: AssetContainer) {}

  static async load(scene: Scene): Promise<HyenaModel> {
    return new HyenaModel(await loadContainer(scene, MODEL));
  }

  // `frayed`: the thin place's hyenas (pale, with a cold glow, as if
  // half-woven).
  create(name: string, frayed = false): HyenaRig {
    const entries = this.container.instantiateModelsToScene((n) => `${name}-${n}`, true, { doNotInstantiate: true });
    const holder = new TransformNode(name, this.container.scene);
    for (const node of entries.rootNodes) node.parent = holder;
    const meshes = holder.getChildMeshes(false).filter((m) => m.getTotalVertices() > 0);
    const clips = new Map<string, AnimationGroup>();
    for (const group of entries.animationGroups) clips.set(group.name.replace(`${name}-`, ""), group);
    return new HyenaRig(holder, meshes, clips, frayed);
  }
}

export class HyenaRig {
  private speed = 0;
  private dead = false;
  private acting?: AnimationGroup;
  private flash = 0;
  private readonly loops: AnimationGroup[];

  private readonly glow: Color3;

  constructor(readonly root: TransformNode, readonly meshes: AbstractMesh[], private readonly clips: Map<string, AnimationGroup>, frayed = false) {
    this.glow = frayed ? new Color3(0.06, 0.16, 0.3) : new Color3(0, 0, 0);
    for (const g of clips.values()) g.stop();
    this.loops = ["Idle", "Walk", "Run"].map((n) => clips.get(n)).filter((g): g is AnimationGroup => !!g);
    for (const g of this.loops) {
      g.weight = g.name.endsWith("Idle") ? 1 : 0;
      g.start(true);
    }
    for (const m of meshes) {
      m.isPickable = false;
      if (m instanceof Mesh && m.material instanceof PBRMaterial) {
        m.material.emissiveColor = this.glow.clone();
        if (frayed) m.material.albedoColor = new Color3(0.62, 0.7, 0.86);
      }
    }
  }

  setPosition(p: Vector3): void {
    this.root.position.copyFrom(p);
  }

  get position(): Vector3 {
    return this.root.position;
  }

  get isDead(): boolean {
    return this.dead;
  }

  bite(): void {
    if (!this.dead) this.playOnce("Bite");
  }

  hurt(): void {
    this.flash = 1;
    if (!this.dead && !this.acting) this.playOnce("Hurt");
  }

  // `heading`: ground-plane radians (0 = east, PI/2 = south); speed in m/s.
  update(dt: number, speed: number, heading: number, dead: boolean): void {
    if (dead !== this.dead) {
      this.dead = dead;
      if (dead) {
        this.playOnce("Death", true);
      } else {
        // Respawned: back on its feet.
        this.acting?.stop();
        this.acting = undefined;
      }
    }
    this.speed += (speed - this.speed) * Math.min(1, dt * 8);
    if (!dead) {
      // The model faces -Z (Blender +Y); a ground-plane heading maps to a
      // yaw about Y.
      const yaw = Math.atan2(-Math.cos(heading), Math.sin(heading));
      let d = yaw - this.root.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.root.rotation.y += d * Math.min(1, dt * 10);
    }

    // Blend idle -> walk -> run by speed, matching the cycles to it.
    const [idle, walk, run] = this.loops;
    const s = this.speed;
    const acting = !!this.acting;
    let wi = 0, ww = 0, wr = 0;
    if (s < 0.15) wi = 1;
    else if (s < WALK_SPEED) { ww = s / WALK_SPEED; wi = 1 - ww; }
    else if (s < RUN_SPEED) { wr = (s - WALK_SPEED) / (RUN_SPEED - WALK_SPEED); ww = 1 - wr; }
    else wr = 1;
    const k = acting ? 0 : 1;
    if (idle) idle.weight = wi * k;
    if (walk) { walk.weight = ww * k; walk.speedRatio = Math.max(0.6, Math.min(1.6, s / WALK_SPEED)); }
    if (run) { run.weight = wr * k; run.speedRatio = Math.max(0.7, Math.min(1.4, s / RUN_SPEED)); }

    this.flash = Math.max(0, this.flash - dt * 4);
    for (const m of this.meshes) {
      const material = m.material;
      if (material instanceof PBRMaterial) material.emissiveColor.set(this.glow.r + 0.6 * this.flash, this.glow.g + 0.08 * this.flash, this.glow.b + 0.04 * this.flash);
    }
  }

  dispose(): void {
    for (const g of this.clips.values()) g.dispose();
    for (const m of this.meshes) m.material?.dispose(false, false);
    this.root.dispose(false, false);
  }

  // Plays a one-shot over the movement loops; a death holds its last frame.
  private playOnce(name: string, hold = false): void {
    const g = this.clips.get(name);
    if (!g) return;
    this.acting?.stop();
    this.acting = g;
    g.weight = 1;
    g.start(false, 1);
    g.onAnimationGroupEndObservable.addOnce(() => {
      if (hold) {
        g.play();
        g.goToFrame(g.to);
        g.pause();
        return;
      }
      if (this.acting === g) this.acting = undefined;
      g.weight = 0;
    });
  }
}
