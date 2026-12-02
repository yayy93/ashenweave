import { asset } from "../assets";
import { InstancedMesh, LoadAssetContainerAsync, TransformNode, Vector3, type AbstractMesh, type AssetContainer, type Scene } from "@babylonjs/core";

const MODELS = "/assets/third-party/polyhaven/models";
// Per scene: a container belongs to the scene it was loaded into (the menus'
// preview scene is disposed before the world's is built).
const containersByScene = new WeakMap<Scene, Map<string, Promise<AssetContainer>>>();

// Plant models keep both faces visible; everything else is solid.
const FOLIAGE = /shrub|flower|rooibos|grass/;

export function loadContainer(scene: Scene, original: string): Promise<AssetContainer> {
  const url = asset(original);
  let containers = containersByScene.get(scene);
  if (!containers) {
    containers = new Map();
    containersByScene.set(scene, containers);
  }
  let container = containers.get(url);
  if (!container) {
    container = LoadAssetContainerAsync(url, scene).then((loaded) => {
      // The glTF files mark most materials double-sided, which turns on
      // two-sided lighting. With shadows, fog and normal maps that exceeds
      // WebGPU's limit of 16 shader varyings, and solid objects don't need it.
      for (const material of loaded.materials) {
        (material as { twoSidedLighting?: boolean }).twoSidedLighting = false;
        if (!FOLIAGE.test(url)) material.backFaceCulling = true;
      }
      return loaded;
    });
    containers.set(url, container);
  }
  return container;
}

export const polyHavenModel = (id: string) => `${MODELS}/${id}/${id}.gltf`;

export type Placement = {
  position: Vector3;
  yaw: number;
  scale: number;
  // If set, the model is scaled so its widest horizontal extent is this
  // many metres (times `scale`), e.g. to match a collision footprint.
  fitWidth?: number;
};

// Places copies of a glTF model (as GPU instances where possible). Returns
// every mesh placed, for shadows.
export async function placeModel(scene: Scene, url: string, placements: Placement[]): Promise<AbstractMesh[]> {
  if (placements.length === 0) return [];
  const container = await loadContainer(scene, url);
  const placed: AbstractMesh[] = [];
  placements.forEach((p, i) => {
    const entries = container.instantiateModelsToScene((n) => `${n}-${i}`, false);
    const holder = new TransformNode(`${url}-${i}`, scene);
    for (const node of entries.rootNodes) node.parent = holder;
    let fit = 1;
    if (p.fitWidth) {
      const meshes = holder.getChildMeshes(false);
      let min = new Vector3(Infinity, Infinity, Infinity);
      let max = new Vector3(-Infinity, -Infinity, -Infinity);
      for (const m of meshes) {
        m.computeWorldMatrix(true);
        const b = m.getBoundingInfo().boundingBox;
        min = Vector3.Minimize(min, b.minimumWorld);
        max = Vector3.Maximize(max, b.maximumWorld);
      }
      const width = Math.max(max.x - min.x, max.z - min.z);
      if (width > 0) fit = p.fitWidth / width;
    }
    holder.position = p.position;
    holder.rotation.y = p.yaw;
    holder.scaling.setAll(p.scale * fit);
    for (const m of holder.getChildMeshes(false)) {
      if (!(m instanceof InstancedMesh)) m.receiveShadows = true;
      m.isPickable = false;
      placed.push(m);
    }
  });
  return placed;
}
