import { ArcRotateCamera, Color3, DirectionalLight, MeshBuilder, PBRMaterial, Scene, Vector3, type AbstractEngine, type AbstractMesh } from "@babylonjs/core";
import type { Appearance } from "../../../../shared/appearance";
import { CharacterFactory, type CharacterRig } from "../characters/CharacterRig";
import { buildAtmosphere, type Atmosphere } from "../world/atmosphere";
import { polyHavenMaterial } from "../world/materials";
import { placeModel, polyHavenModel, type Placement } from "../world/models";

export type PreviewPose = "idle" | "walk" | "attack" | "talk";

// Dressing around the dais (x to the camera's left, z toward the camera:
// the camera looks from +z so the afternoon sun lights the character's face).
const at = (x: number, z: number, yaw: number, scale: number): Placement => ({ position: new Vector3(-x, 0, -z), yaw, scale });
// Camera framings: distance, height looked at, and sideways shift of the
// character on screen (to stand clear of the menus' panels).
export type Framing = "title" | "select" | "create";
const FRAMINGS: Record<Framing, { radius: number; height: number; shift: number }> = {
  title: { radius: 6.4, height: 1.55, shift: 0 },
  select: { radius: 5.2, height: 1.12, shift: 0.05 },
  create: { radius: 4.8, height: 1.05, shift: 0.07 },
};
const PORTRAIT = { radius: 1.3, height: 1.6 };
// Facing the camera, turned a little toward the light.
const FRONT_YAW = 0.38;

// The scene behind the menus: a character on a stone dais at the edge of the
// highlands, lit like the village. The player turns them by dragging and
// zooms between full figure and face with the wheel.
export class PreviewStage {
  readonly scene: Scene;
  private readonly camera: ArcRotateCamera;
  private atmosphere!: Atmosphere;
  private factory!: CharacterFactory;
  private rig?: CharacterRig;
  private shown?: string;
  private yaw = FRONT_YAW;
  private framing = FRAMINGS.title;
  private spin = 0;
  private zoom = 0;
  private zoomTarget = 0;
  private pose: PreviewPose = "idle";
  private dragging?: number;
  private idleTime = 0;
  private counter = 0;
  private readonly detach: () => void;

  private constructor(private readonly engine: AbstractEngine, canvas: HTMLCanvasElement) {
    this.scene = new Scene(engine);
    this.scene.onNewMaterialAddedObservable.add((m) => {
      if (m instanceof PBRMaterial) m.forceIrradianceInFragment = true;
    });
    this.camera = new ArcRotateCamera("preview-camera", Math.PI / 2, 1.42, FRAMINGS.title.radius, new Vector3(0, FRAMINGS.title.height, 0), this.scene);
    this.camera.minZ = 0.05;
    this.camera.fov = 0.62;

    // Drag turns the character (not the camera); the wheel zooms.
    const down = (e: PointerEvent) => {
      if (e.button === 0) this.dragging = e.clientX;
    };
    const move = (e: PointerEvent) => {
      if (this.dragging === undefined) return;
      this.yaw += (e.clientX - this.dragging) * 0.012;
      this.dragging = e.clientX;
    };
    const up = () => (this.dragging = undefined);
    const wheel = (e: WheelEvent) => {
      this.zoomTarget = Math.min(1, Math.max(0, this.zoomTarget - e.deltaY * 0.0015));
      e.preventDefault();
    };
    canvas.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    canvas.addEventListener("wheel", wheel, { passive: false });
    this.detach = () => {
      canvas.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      canvas.removeEventListener("wheel", wheel);
    };
  }

  static async create(engine: AbstractEngine, canvas: HTMLCanvasElement): Promise<PreviewStage> {
    const stage = new PreviewStage(engine, canvas);
    const scene = stage.scene;
    stage.atmosphere = buildAtmosphere(scene, stage.camera, { ssao: false });
    // A soft fill from the camera's side, as portrait lighting: keeps faces
    // readable whichever way the character is turned. (No shadows.)
    const fill = new DirectionalLight("preview-fill", new Vector3(0.35, -0.35, -1).normalize(), scene);
    fill.intensity = 0.55;
    fill.diffuse = new Color3(1, 0.93, 0.85);
    fill.specular = new Color3(0.2, 0.2, 0.2);
    // The sun lights the character from the front here (in the village it
    // is mostly behind them), so it is dimmed to keep colours true.
    stage.atmosphere.sun.intensity = 3.2;
    // Thick haze: the ground fades into the sky well before its edge.
    scene.fogDensity = 0.035;
    stage.atmosphere.shadows.shadowMaxZ = 20;

    // Ground, and a low round dais of fitted stone.
    const ground = MeshBuilder.CreateGround("preview-ground", { width: 120, height: 120, subdivisions: 4 }, scene);
    // (Ground UVs span 0-1 across its 120 m: one repeat per 3 m.)
    ground.material = polyHavenMaterial(scene, "withered_grass", { tile: 40 });
    ground.receiveShadows = true;
    const dais = MeshBuilder.CreateCylinder("preview-dais", { diameter: 2.6, height: 0.24, tessellation: 64 }, scene);
    dais.position.y = 0.12;
    dais.material = polyHavenMaterial(scene, "cobblestone_floor_04", { tile: 0.7 });
    dais.receiveShadows = true;
    const rim = MeshBuilder.CreateTorus("preview-rim", { diameter: 2.62, thickness: 0.16, tessellation: 64 }, scene);
    rim.position.y = 0.2;
    rim.material = polyHavenMaterial(scene, "rustic_stone_wall", { tile: 1.2, tint: new Color3(0.92, 0.86, 0.78) });
    rim.receiveShadows = true;

    const [factory, dressing] = await Promise.all([
      CharacterFactory.load(scene),
      Promise.all([
        placeModel(scene, polyHavenModel("namaqualand_boulder_03"), [at(-6.5, 7.5, 1.1, 1.6)]),
        placeModel(scene, polyHavenModel("rock_07"), [at(2.6, 1.9, 0.4, 1.2), at(-2.2, -1.2, 2.2, 0.8)]),
        placeModel(scene, polyHavenModel("shrub_04"), [at(3.4, 3.2, 0.3, 1.3), at(-4.6, 4.4, 1.8, 1.6)]),
        placeModel(scene, polyHavenModel("dry_branches_medium_01"), [at(1.9, -1.6, 0.9, 1)]),
      ]).catch(() => [] as AbstractMesh[][]),
    ]);
    stage.factory = factory;
    for (const mesh of [dais, rim, ...dressing.flat()]) {
      stage.atmosphere.shadows.addShadowCaster(mesh, false);
      mesh.receiveShadows = true;
    }

    scene.onBeforeRenderObservable.add(() => stage.update(Math.min(0.1, engine.getDeltaTime() / 1000)));
    (window as unknown as { __stage: unknown }).__stage = stage;
    await scene.whenReadyAsync();
    return stage;
  }

  // Shows this appearance (rebuilding the character only when it changed).
  show(appearance: Appearance | undefined): void {
    const key = appearance ? JSON.stringify(appearance) : "";
    if (key === this.shown) return;
    this.shown = key;
    this.rig?.dispose();
    this.rig = undefined;
    if (!appearance) return;
    this.rig = this.factory.create(`preview-${this.counter++}`, appearance);
    this.rig.setPosition(new Vector3(0, 0.24, 0));
    for (const mesh of this.rig.meshes) {
      this.atmosphere.shadows.addShadowCaster(mesh, false);
      mesh.receiveShadows = true;
    }
    this.applyPose();
  }

  setPose(pose: PreviewPose): void {
    this.pose = pose;
    this.applyPose();
  }

  // Slowly turns the character on its own (the title screen).
  setTurntable(on: boolean): void {
    this.spin = on ? 0.25 : 0;
  }

  frame(framing: Framing): void {
    this.framing = FRAMINGS[framing];
  }

  // Turns the character back to face the camera.
  faceFront(): void {
    this.yaw = FRONT_YAW;
  }

  // Zooms between full figure (0) and portrait (1).
  zoomTo(amount: number): void {
    this.zoomTarget = amount;
  }

  render(): void {
    this.scene.render();
  }

  dispose(): void {
    this.detach();
    this.scene.dispose();
  }

  private applyPose(): void {
    if (!this.rig) return;
    this.rig.stopAction();
    if (this.pose === "attack") this.rig.attack();
    if (this.pose === "talk") this.rig.talk();
    this.idleTime = 0;
  }

  private update(dt: number): void {
    this.yaw += this.spin * dt;
    this.zoom += (this.zoomTarget - this.zoom) * Math.min(1, dt * 6);
    const k = Math.min(1, dt * 5);
    const radius = this.framing.radius + (PORTRAIT.radius - this.framing.radius) * this.zoom;
    const height = this.framing.height + (PORTRAIT.height - this.framing.height) * this.zoom;
    const shift = this.framing.shift * (1 - this.zoom * 0.6);
    this.camera.radius += (radius - this.camera.radius) * k;
    this.camera.target.y += (height - this.camera.target.y) * k;
    this.camera.targetScreenOffset.x += (shift * this.camera.radius - this.camera.targetScreenOffset.x) * k;
    if (!this.rig) return;
    // The character stays on the dais; "walk" plays the walk cycle in place.
    this.rig.root.rotation.y = this.yaw;
    this.rig.update(dt, this.pose === "walk" ? 1.5 : 0, this.yaw);
    // One-shot poses settle back to idle.
    this.idleTime += dt;
    if (this.pose === "attack" && this.idleTime > 1.6) this.setPose("idle");
  }
}
