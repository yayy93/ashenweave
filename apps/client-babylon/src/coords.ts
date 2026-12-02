import { Vector3 } from "@babylonjs/core";
import type { GridPoint } from "../../../shared/maps/WorldMap";
import type { SceneLayout } from "../../../shared/scenes/sceneMap";

// The server's ground plane is metres with x east and y south. Babylon is
// left-handed with Y up; north is +Z here, so the camera looks north.
export class Coords {
  constructor(private readonly layout: SceneLayout) {}

  height(x: number, y: number): number {
    return this.layout.terrainHeight(x, y);
  }

  // A ground-plane point, standing on the terrain (plus `lift` metres).
  world(p: GridPoint, lift = 0): Vector3 {
    return new Vector3(p.x, this.height(p.x, p.y) + lift, -p.y);
  }

  at(x: number, y: number, h: number): Vector3 {
    return new Vector3(x, h, -y);
  }

  // Yaw (rotation about Y) that faces a ground-plane direction.
  static yaw(dx: number, dy: number): number {
    return Math.atan2(dx, -dy);
  }
}
