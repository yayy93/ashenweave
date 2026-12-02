import { Mesh, Vector3, VertexData, type Material, type Scene } from "@babylonjs/core";

// Accumulates quads with explicit normals and UVs, then builds one mesh.
// Materials using these meshes disable back-face culling, so winding never
// hides a face; lighting comes from the explicit normals.
export class GeometryBuilder {
  private positions: number[] = [];
  private normals: number[] = [];
  private uvs: number[] = [];
  private indices: number[] = [];

  // Corners in order around the quad; `normal` faces the viewer side.
  quad(p: Vector3[], normal: Vector3 | Vector3[], uv: [number, number][]): void {
    const base = this.positions.length / 3;
    p.forEach((v, i) => {
      this.positions.push(v.x, v.y, v.z);
      const n = Array.isArray(normal) ? normal[i] : normal;
      this.normals.push(n.x, n.y, n.z);
      this.uvs.push(uv[i][0], uv[i][1]);
    });
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  get empty(): boolean {
    return this.indices.length === 0;
  }

  build(scene: Scene, name: string, material: Material): Mesh {
    const data = new VertexData();
    data.positions = this.positions;
    data.normals = this.normals;
    data.uvs = this.uvs;
    data.indices = this.indices;
    const mesh = new Mesh(name, scene);
    data.applyToMesh(mesh);
    mesh.material = material;
    return mesh;
  }
}

// Ground meshes face up: flips computed normals if they came out pointing
// down (their sign depends on triangle winding).
export function upwardNormals(normals: number[]): number[] {
  let sum = 0;
  for (let i = 1; i < normals.length; i += 3) sum += normals[i];
  if (sum < 0) for (let i = 0; i < normals.length; i++) normals[i] = -normals[i];
  return normals;
}
