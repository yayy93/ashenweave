import { Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, Vector3, type AbstractMesh, type Scene } from "@babylonjs/core";
import { isOpenExit } from "../../../../shared/maps/exits";
import type { MapExit } from "../../../../shared/maps/WorldMap";
import { mapDisplayName, sceneMap } from "../../../../shared/regions";
import type { SceneLayout } from "../../../../shared/scenes/sceneMap";
import type { Coords } from "../coords";
import { timber } from "./buildings";
import { polyHavenMaterial } from "./materials";

// Where each open exit leads, how to show it, and how to orient a player
// arriving near it. Destination names come from the shared world registry
// (shared/regions.ts), so signs can't disagree with where travel goes.
export type ExitInfo = {
  exit: MapExit;
  destination: string;
  centre: { x: number; y: number };
  // Ground-plane direction from the map's interior out through the exit.
  outward: number;
};

export function exitInfo(layout: SceneLayout, spawns: Record<string, { x: number; y: number }>): ExitInfo[] {
  const middle = spawns.default ?? { x: layout.width / 2, y: layout.height / 2 };
  return (layout.exits ?? []).filter(isOpenExit).map((exit) => {
    const centre = { x: exit.x + exit.width / 2, y: exit.y + exit.height / 2 };
    // Out = from the nearest walkable approach (toward the map's middle).
    const outward = Math.atan2(centre.y - middle.y, centre.x - middle.x);
    return { exit, destination: mapDisplayName(exit.toMap!), centre, outward };
  });
}

// A carved signboard: the destination's name and an arrow.
function signTexture(scene: Scene, text: string, arrow = true): DynamicTexture {
  const t = new DynamicTexture(`sign-${text}`, { width: 512, height: 160 }, scene, true);
  const ctx = t.getContext() as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = "#6b4a2c";
  ctx.fillRect(0, 0, 512, 160);
  for (let y = 0; y < 160; y += 7) {
    ctx.fillStyle = `rgba(0,0,0,${0.06 + ((y * 37) % 11) / 100})`;
    ctx.fillRect(0, y, 512, 2);
  }
  ctx.strokeStyle = "#3a2615";
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 148);
  ctx.fillStyle = "#f1dfb4";
  ctx.font = "bold 46px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const words = text.split(" ");
  const lines = ctx.measureText(text).width > 420 && words.length > 1
    ? [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")]
    : [text];
  lines.forEach((line, i) => ctx.fillText(line, arrow ? 236 : 256, 80 + (i - (lines.length - 1) / 2) * 50));
  if (!arrow) {
    t.update();
    return t;
  }
  // Arrow pointing on (the board faces players walking toward the exit).
  ctx.beginPath();
  ctx.moveTo(468, 80); ctx.lineTo(438, 56); ctx.lineTo(438, 70); ctx.lineTo(414, 70); ctx.lineTo(414, 90); ctx.lineTo(438, 90); ctx.lineTo(438, 104);
  ctx.closePath();
  ctx.fill();
  t.update();
  return t;
}

// At each exit: a waymarker gate over the road (two posts, a crossbeam and
// pennants) so the way out reads from afar, and a signpost before it
// naming the destination.
export function buildExits(scene: Scene, layout: SceneLayout, coords: Coords, exits: ExitInfo[]): AbstractMesh[] {
  const wood = polyHavenMaterial(scene, "rough_wood", { tint: new Color3(0.8, 0.62, 0.45) });
  const cloth = new PBRMaterial("waymarker-cloth", scene);
  cloth.albedoColor = new Color3(0.62, 0.12, 0.1);
  cloth.roughness = 0.9;
  cloth.metallic = 0;
  cloth.backFaceCulling = false;
  const meshes: AbstractMesh[] = [];
  exits.forEach(({ exit, centre, outward, destination }, i) => {
    // Stairs into and out of private instances have their own look.
    if (sceneMap(exit.toMap!)?.instanced || layout.lighting === "sanctum") return;
    const out = { x: Math.cos(outward), y: Math.sin(outward) };
    const side = { x: -out.y, y: out.x };
    const half = Math.max(layout.exits![i].width, layout.exits![i].height) / 2 + 0.6;
    // The gate stands just inside the exit, across the way out.
    const gate = { x: centre.x - out.x * 2.2, y: centre.y - out.y * 2.2 };
    const foot = (s: number) => ({ x: gate.x + side.x * half * s, y: gate.y + side.y * half * s });
    const tops: Vector3[] = [];
    for (const s of [-1, 1]) {
      const g = foot(s);
      const base = coords.world(g, -0.2);
      const top = base.add(new Vector3(0, 3.6, 0));
      tops.push(top);
      meshes.push(timber(scene, `waymarker-${i}-post-${s}`, base, top, 0.13, wood));
      // A pennant hanging from each post.
      const flag = MeshBuilder.CreatePlane(`waymarker-${i}-flag-${s}`, { width: 0.45, height: 1.1, sideOrientation: Mesh.DOUBLESIDE }, scene);
      flag.position = top.add(new Vector3(0, -0.85, 0)).add(new Vector3(out.x * 0.2, 0, -out.y * 0.2));
      flag.rotation.y = Math.atan2(out.x, -out.y);
      flag.material = cloth;
      meshes.push(flag);
    }
    meshes.push(timber(scene, `waymarker-${i}-beam`, tops[0].add(new Vector3(0, -0.25, 0)), tops[1].add(new Vector3(0, -0.25, 0)), 0.1, wood));

    // The signpost: before the gate, to the right of the way out.
    const post = { x: gate.x - out.x * 3 + side.x * (half + 0.6), y: gate.y - out.y * 3 + side.y * (half + 0.6) };
    const base = coords.world(post, -0.15);
    meshes.push(timber(scene, `signpost-${i}`, base, base.add(new Vector3(0, 2.3, 0)), 0.07, wood));
    // Front, read walking out: where the road leads. Back, read arriving:
    // the name of the place you have come to.
    const face = (suffix: string, text: string, arrow: boolean, turn: number) => {
      const board = MeshBuilder.CreatePlane(`signpost-${i}-${suffix}`, { width: 1.5, height: 0.47 }, scene);
      board.position = base.add(new Vector3(0, 1.95, 0));
      // (A plane's front faces -Z; this turns it to face against `out`.)
      board.rotation.y = Math.atan2(out.x, -out.y) + turn;
      const material = new PBRMaterial(`signpost-${i}-${suffix}`, scene);
      material.albedoTexture = signTexture(scene, text, arrow);
      material.roughness = 0.9;
      material.metallic = 0;
      board.material = material;
      meshes.push(board);
    };
    face("to", destination, true, 0);
    face("here", layout.displayName, false, Math.PI);
  });
  for (const m of meshes) m.isPickable = false;
  return meshes;
}
