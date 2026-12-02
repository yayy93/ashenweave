import { ArcRotateCamera, Vector3, type Scene } from "@babylonjs/core";

// An elevated third-person camera following the player. Dragging with the
// mouse (left or right button, on the game view only) turns it round the
// player; the wheel zooms between close and overview. Its orientation is
// local to this client: movement keys are read relative to it (see
// groundForward), and the server only ever receives world directions.
export class FollowCamera {
  readonly camera: ArcRotateCamera;
  private readonly target = new Vector3();
  private distance = 11;
  // Orbit angle round the player (Babylon alpha). -PI/2 looks north.
  private yaw = -Math.PI / 2;
  private yawTarget = -Math.PI / 2;
  private dragging?: { x: number; moved: number };
  private readonly detach: () => void;

  // `legacy` reproduces the first prototype's framing (for like-for-like
  // screenshot comparisons) and disables rotation.
  constructor(scene: Scene, canvas: HTMLCanvasElement, private readonly legacy = false) {
    this.camera = new ArcRotateCamera("camera", this.yaw, 0.98, this.distance, Vector3.Zero(), scene);
    this.camera.fov = legacy ? 0.8 : 0.86;
    if (legacy) this.distance = 15;
    this.camera.minZ = 0.3;
    this.camera.maxZ = 2600;
    this.camera.inputs.clear();

    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      this.distance = Math.min(26, Math.max(6.5, this.distance * (1 + Math.sign(e.deltaY) * 0.1)));
    };
    // Only drags that start on the game view itself turn the camera, so
    // menus, dialogue and the map keep their own mouse handling.
    const down = (e: PointerEvent) => {
      if (legacy || e.target !== canvas || (e.button !== 0 && e.button !== 2)) return;
      this.dragging = { x: e.clientX, moved: 0 };
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // (Synthetic or already-released pointers can't be captured.)
      }
    };
    const move = (e: PointerEvent) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.dragging.x;
      this.dragging.x = e.clientX;
      this.dragging.moved += Math.abs(dx);
      this.yawTarget -= dx * 0.006;
    };
    const up = (e: PointerEvent) => {
      if (!this.dragging) return;
      this.dragging = undefined;
      if (canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    };
    const menu = (e: Event) => e.preventDefault();
    canvas.addEventListener("wheel", wheel, { passive: false });
    canvas.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    canvas.addEventListener("contextmenu", menu);
    this.detach = () => {
      canvas.removeEventListener("wheel", wheel);
      canvas.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      canvas.removeEventListener("contextmenu", menu);
    };
  }

  // The camera's facing on the ground plane, in server coordinates (x east,
  // y south), unit length: "forward" for the movement keys.
  get groundForward(): { x: number; y: number } {
    return { x: -Math.cos(this.yaw), y: Math.sin(this.yaw) };
  }

  // Ground-plane angle the camera looks along (0 = east, PI/2 = south).
  get heading(): number {
    const f = this.groundForward;
    return Math.atan2(f.y, f.x);
  }

  snap(focus: Vector3): void {
    this.target.copyFrom(focus);
    this.camera.target.copyFrom(focus);
    this.camera.radius = this.distance;
    this.yaw = this.yawTarget;
    this.camera.alpha = this.yaw;
  }

  // Turns the camera to look along a ground-plane heading (e.g. the way the
  // player arrives on a new map).
  face(heading: number, immediate = false): void {
    // heading -> alpha: forward = (-cos a, sin a) = (cos h, sin h).
    this.yawTarget = Math.atan2(Math.sin(heading), -Math.cos(heading));
    if (immediate) {
      this.yaw = this.yawTarget;
      this.camera.alpha = this.yaw;
    }
  }

  update(dt: number, focus: Vector3): void {
    // Smooth rotation toward the dragged angle.
    const k = 1 - Math.exp(-dt * 6);
    this.yaw += (this.yawTarget - this.yaw) * (1 - Math.exp(-dt * 14));
    this.camera.alpha = this.yaw;
    // Look a little ahead of the player (along the camera's view) when close,
    // so buildings and the horizon stay in frame rather than the ground at
    // their feet.
    const ahead = this.legacy ? 0 : 3.2 * (1 - Math.min(1, Math.max(0, (this.distance - 6.5) / 19.5)));
    const f = this.groundForward;
    this.target.copyFrom(focus).addInPlace(new Vector3(f.x * ahead, 1.1, -f.y * ahead));
    this.camera.target = Vector3.Lerp(this.camera.target, this.target, k);
    this.camera.radius += (this.distance - this.camera.radius) * k;
    // Close in: a lower, more cinematic angle that shows the horizon; zoomed
    // out: steeper, for overview.
    if (this.legacy) {
      this.camera.beta = 0.92 + ((this.camera.radius - 8) / 22) * 0.2;
      return;
    }
    const t = Math.min(1, Math.max(0, (this.camera.radius - 6.5) / 19.5));
    this.camera.beta = 1.16 - t * 0.16;
  }

  dispose(): void {
    this.detach();
  }
}
