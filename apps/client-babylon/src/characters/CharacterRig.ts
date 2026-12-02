import {
  AnimatorAvatar, Color3, Mesh, MeshBuilder, PBRMaterial, Quaternion, Texture, TransformNode, Vector3,
  type AbstractMesh, type AnimationGroup, type AssetContainer, type Scene, type Skeleton,
} from "@babylonjs/core";
import { APPEARANCE_PRESETS, DEFAULT_APPEARANCE, type Appearance } from "../../../../shared/appearance";
import { asset } from "../assets";
import { weaponFor } from "../../../../shared/weapons";
import { loadContainer } from "../world/models";

// Modular CC0 characters (Quaternius Universal Base Characters + Modular
// Outfits, prepared by tools/assets/prepare_quaternius_characters.py): one
// base body per body type, outfit parts and hair bound to its 65-joint
// skeleton, animations retargeted from the Universal Animation Library.
const CHARACTERS = "/assets/third-party/quaternius/characters";
const ANIMATIONS = "/assets/third-party/quaternius/mannequin.glb";
const CHARACTER_HEIGHT_M = 1.76;
const WALK_SPEED = 1.5;
const JOG_SPEED = 3.6;
const SPRINT_SPEED = 6;
const TURN_RATE = 12;
// Mean linear brightness of T_Hair_*_BaseColor (see the hair tint below).
const HAIR_TEXTURE_MEAN = 0.278;

// Original Ashenweave costume parts made in Blender for the same skeleton
// (tools/blender/highland_wrap.py). Not yet offered in character creation:
// shown in the character lab while the costume line is developed.
const ASHENWEAVE_PARTS = "/assets/ashenweave/characters";
export const ACCESSORIES = ["highland_wrap"] as const;
// Every Ashenweave part to load (outfit pieces and accessories).
const ASHENWEAVE_PART_NAMES = ["highland_wrap", "highland_tunic", "highland_sash"] as const;
export type Accessory = (typeof ACCESSORIES)[number];

// A part exported by another tool may list the same joints in a different
// order. Rewrites its joint indices (on the shared geometry, once) to the
// base skeleton's order, matching joints by name.
function remapJoints(container: AssetContainer, base: Skeleton): void {
  const part = container.skeletons[0];
  if (!part) return;
  const order = base.bones.map((b) => b.name);
  const map = part.bones.map((b) => order.indexOf(b.name));
  if (map.every((to, from) => to === from)) return;
  if (map.some((to) => to < 0)) throw new Error(`Part joints don't match the base skeleton: ${part.bones.filter((_, i) => map[i] < 0).map((b) => b.name).join(", ")}`);
  for (const mesh of container.meshes) {
    const indices = mesh.getVerticesData("matricesIndices");
    if (!indices) continue;
    const remapped = Array.from(indices, (i) => map[i] ?? i);
    (mesh as Mesh).setVerticesData("matricesIndices", remapped, false, 4);
  }
}

export const APPEARANCES = APPEARANCE_PRESETS;
export { type Appearance };

const BASE_FILE = { male: "Superhero_Male_FullBody", female: "Superhero_Female_FullBody" } as const;
const HAIR_FILE: Record<Appearance["hair"], string | null> = {
  "simple-parted": "Hair_SimpleParted", buns: "Hair_Buns", long: "Hair_Long", buzzed: "Hair_Buzzed", none: null,
};
function outfitFiles(a: Pick<Appearance, "body" | "outfit">): string[] {
  const body = a.body === "male" ? "Male" : "Female";
  // The original Highland tunic and sash over the CC0 trousers, arms and feet.
  if (a.outfit === "highland") return [`${body}_Peasant_Arms`, `${body}_Peasant_Legs`, `${body}_Peasant_Feet`, `accessory:highland_tunic_${a.body}`, `accessory:highland_sash_${a.body}`];
  if (a.outfit === "peasant") return ["Arms", "Body", "Legs", "Feet"].map((p) => `${body}_Peasant_${p}`);
  return [`${body}_Ranger_Arms`, `${body}_Ranger_Body`, `${body}_Ranger_Legs`, a.body === "male" ? "Male_Ranger_Feet_Boots" : "Female_Ranger_Feet", a.body === "male" ? "Male_Ranger_Acc_Pauldron" : "Female_Ranger_Acc_Pauldrons"];
}

// Universal Animation Library bones -> Universal Base Character bones.
function boneMap(): Map<string, string> {
  const map = new Map<string, string>([
    ["root", "root"], ["DEF-hips", "pelvis"], ["DEF-spine.001", "spine_01"], ["DEF-spine.002", "spine_02"], ["DEF-spine.003", "spine_03"],
    ["DEF-neck", "neck_01"], ["DEF-head", "Head"],
  ]);
  for (const [s, t] of [["L", "l"], ["R", "r"]]) {
    for (const [from, to] of [["shoulder", "clavicle"], ["upper_arm", "upperarm"], ["forearm", "lowerarm"], ["hand", "hand"], ["thigh", "thigh"], ["shin", "calf"], ["foot", "foot"], ["toe", "ball"]]) {
      map.set(`DEF-${from}.${s}`, `${to}_${t}`);
    }
    for (const finger of ["index", "middle", "ring", "pinky"]) {
      for (let i = 1; i <= 3; i++) map.set(`DEF-f_${finger}.0${i}.${s}`, `${finger}_0${i}_${t}`);
    }
    for (let i = 1; i <= 3; i++) map.set(`DEF-thumb.0${i}.${s}`, `thumb_0${i}_${t}`);
  }
  return map;
}

// Attack clips by weapon (shared/weapons.ts "clip"): the library has no
// spear move, so a thrust uses the straight right-hand strike (arm driven
// forward with the body behind it) while the spear is turned to point along
// the attack (see syncHeld); a punch is a jab.
const CLIPS = {
  idle: "Idle_Loop", walk: "Walk_Loop", jog: "Jog_Fwd_Loop", sprint: "Sprint_Loop",
  thrust: "Punch_Cross", swing: "Sword_Attack", punch: "Punch_Jab",
  talk: "Idle_Talking_Loop", hit: "Hit_Chest", death: "Death01", interact: "Interact",
  // A dodge, and raising a guard (the fists-up stance brings the shield arm across).
  roll: "Roll", guard: "Punch_Enter",
} as const;
export type ClipName = keyof typeof CLIPS;

// Keeps only the triangles of a body mesh weighted mostly to the head and
// neck: outfits replace the rest (and a full body underneath would poke
// through the clothes).
function keepHead(mesh: AbstractMesh, skeleton: Skeleton): void {
  const indices = mesh.getIndices();
  const joints = mesh.getVerticesData("matricesIndices");
  const weights = mesh.getVerticesData("matricesWeights");
  if (!indices || !joints || !weights) return;
  const head = new Set(skeleton.bones.map((b, i) => [b.name, i] as const).filter(([n]) => /Head|neck_01/.test(n)).map(([, i]) => i));
  const isHead = (v: number) => {
    let best = 0, bone = -1;
    for (let k = 0; k < 4; k++) if (weights[v * 4 + k] > best) { best = weights[v * 4 + k]; bone = joints[v * 4 + k]; }
    return head.has(bone);
  };
  const kept: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    if (isHead(indices[i]) && isHead(indices[i + 1]) && isHead(indices[i + 2])) kept.push(indices[i], indices[i + 1], indices[i + 2]);
  }
  mesh.setIndices(kept, mesh.getTotalVertices());
}

// Original equipment, made here: a long spear with a leaf blade, and a round
// hide shield with a bronze rim and boss.
function buildEquipment(scene: Scene) {
  const wood = new PBRMaterial("spear-wood", scene);
  wood.albedoTexture = new Texture(asset("/assets/third-party/polyhaven/textures/rough_wood/diffuse.jpg"), scene);
  wood.albedoColor = new Color3(0.75, 0.6, 0.45);
  wood.metallic = 0;
  wood.roughness = 0.8;
  wood.backFaceCulling = false;
  const metal = new PBRMaterial("bronze", scene);
  metal.albedoColor = new Color3(0.72, 0.45, 0.2);
  metal.metallic = 0.9;
  metal.roughness = 0.45;
  metal.backFaceCulling = false;
  // Untextured, so two-sided lighting fits WebGPU's varying limit here.
  metal.twoSidedLighting = true;
  const shaft = MeshBuilder.CreateCylinder("spear-shaft", { height: 2.1, diameter: 0.035, tessellation: 8 }, scene);
  shaft.material = wood;
  const blade = MeshBuilder.CreateCylinder("spear-blade", { height: 0.34, diameterTop: 0, diameterBottom: 0.07, tessellation: 4 }, scene);
  blade.scaling.z = 0.25;
  blade.position.y = 1.22;
  blade.material = metal;
  const collar = MeshBuilder.CreateCylinder("spear-collar", { height: 0.06, diameter: 0.05, tessellation: 8 }, scene);
  collar.position.y = 1.05;
  collar.material = metal;
  const spear = Mesh.MergeMeshes([shaft, blade, collar], true, true, undefined, false, true)!;
  spear.name = "spear";
  spear.setEnabled(false);

  const hide = new PBRMaterial("shield-hide", scene);
  hide.albedoColor = new Color3(0.42, 0.27, 0.16);
  hide.metallic = 0;
  hide.roughness = 0.9;
  hide.backFaceCulling = false;
  hide.twoSidedLighting = true;
  const face = MeshBuilder.CreateCylinder("shield-face", { height: 0.04, diameter: 0.62, tessellation: 32 }, scene);
  face.material = hide;
  const rim = MeshBuilder.CreateTorus("shield-rim", { diameter: 0.62, thickness: 0.035, tessellation: 32 }, scene);
  rim.material = metal;
  const boss = MeshBuilder.CreateSphere("shield-boss", { diameter: 0.14, slice: 0.5, segments: 12 }, scene);
  boss.position.y = 0.01;
  boss.material = metal;
  const shield = Mesh.MergeMeshes([face, rim, boss], true, true, undefined, false, true)!;
  shield.name = "round-shield";
  shield.setEnabled(false);
  return { spear, shield };
}

// How held items sit, relative to the character's facing (not the hand
// joint's own axes, which vary between rigs): offset from the hand along the
// item, and its orientation. Precise grips need sockets authored in the art.
// A held item: where the hand grips it (world point, computed after the
// frame's animation), how far its centre sits from that point along its
// length, and how it is oriented given the character's yaw and how far into
// an attack it is (0 = at rest, 1 = fully extended).
// `guard`: 0 at rest .. 1 with a shield raised.
type Held = { mesh: Mesh; grip: () => Vector3; slide: (attack: number) => number; orient: (yaw: number, attack: number, guard: number) => Quaternion };
// The spear model: a 2.1 m shaft centred on its origin.
const SPEAR_HALF_LENGTH = 1.05;

export class CharacterFactory {
  private readonly containers = new Map<string, AssetContainer>();
  private readonly sourceClips = new Map<string, AnimationGroup>();
  private equipment!: ReturnType<typeof buildEquipment>;
  private readonly bones = boneMap();
  private readonly heightScale = new Map<string, number>();
  private readonly paletteTextures = new Map<string, Texture>();

  private constructor(private readonly scene: Scene) {}

  static async load(scene: Scene): Promise<CharacterFactory> {
    const f = new CharacterFactory(scene);
    const outfits = (["peasant", "ranger"] as const).flatMap((outfit) => (["male", "female"] as const).flatMap((body) => outfitFiles({ outfit, body })));
    // (Highland pieces load with the other Ashenweave parts below.)
    const files = [
      ...Object.values(BASE_FILE).map((n) => `base/${n}`),
      ...Object.values(HAIR_FILE).filter((n): n is string => !!n).map((n) => `hair/${n}`), "hair/Hair_Beard",
      ...outfits.map((n) => `outfits/${n}`),
    ];
    // (Prepared files sit in one flat folder; the keys keep a kind prefix.)
    await Promise.all(files.map(async (file) => f.containers.set(file, await loadContainer(scene, `${CHARACTERS}/${file.split("/")[1]}.gltf`))));

    // WebGPU allows at most 8 vertex buffers per draw. Drop what these meshes
    // don't need: bone influences beyond four, tangents (rebuilt in the
    // shader), second UV sets and vertex colours.
    for (const container of f.containers.values()) {
      for (const mesh of container.meshes) {
        for (const kind of ["matricesIndicesExtra", "matricesWeightsExtra", "tangent", "uv2", "color"]) {
          if (mesh.isVerticesDataPresent(kind)) (mesh as Mesh).removeVerticesData(kind);
        }
      }
    }
    // Base bodies: measure their height, then keep the heads only (once, on
    // the shared geometry).
    for (const [body, file] of Object.entries(BASE_FILE)) {
      const container = f.containers.get(`base/${file}`)!;
      let min = Infinity, max = -Infinity;
      for (const m of container.meshes) {
        if (!m.getTotalVertices()) continue;
        m.computeWorldMatrix(true);
        const box = m.getBoundingInfo().boundingBox;
        min = Math.min(min, box.minimumWorld.y);
        max = Math.max(max, box.maximumWorld.y);
      }
      f.heightScale.set(body, CHARACTER_HEIGHT_M / (max - min || 1.8));
      const bodyMesh = [...container.meshes].sort((a, b) => b.getTotalVertices() - a.getTotalVertices())[0];
      keepHead(bodyMesh, container.skeletons[0]);
    }

    // Ashenweave parts (one per body type), joint order matched to the base.
    for (const accessory of ASHENWEAVE_PART_NAMES) {
      for (const [body, file] of Object.entries(BASE_FILE)) {
        const container = await loadContainer(scene, `${ASHENWEAVE_PARTS}/${accessory}_${body}.glb`).catch(() => undefined);
        if (!container) continue;
        remapJoints(container, f.containers.get(`base/${file}`)!.skeletons[0]);
        f.containers.set(`accessory/${accessory}_${body}`, container);
      }
    }

    // Animation source: the library's mannequin, instantiated once, hidden.
    const library = await loadContainer(scene, ANIMATIONS);
    const source = library.instantiateModelsToScene((n) => `anim-source-${n}`, false, { doNotInstantiate: true });
    for (const root of source.rootNodes) root.setEnabled(false);
    for (const g of source.animationGroups) {
      g.stop();
      f.sourceClips.set(g.name.replace("anim-source-", ""), g);
    }
    f.equipment = buildEquipment(scene);
    void DEFAULT_APPEARANCE;
    return f;
  }

  create(name: string, appearance: Appearance, accessories: readonly Accessory[] = []): CharacterRig {
    const holder = new TransformNode(name, this.scene);
    const scale = this.heightScale.get(appearance.body) ?? 1;
    const base = this.containers.get(`base/${BASE_FILE[appearance.body]}`)!;
    const entries = base.instantiateModelsToScene((n) => `${name}-${n}`, true, { doNotInstantiate: true });
    const root = entries.rootNodes[0] as TransformNode;
    root.parent = holder;
    holder.scaling.setAll(scale);
    const skeleton = entries.skeletons[0];
    const meshes: AbstractMesh[] = root.getChildMeshes(false).filter((m) => m.getTotalVertices() > 0);

    // Outfit and hair parts share the base skeleton's joints: bind them to it.
    const parts = [...outfitFiles(appearance), ...(HAIR_FILE[appearance.hair] ? [HAIR_FILE[appearance.hair]!] : []), ...(appearance.beard ? ["Hair_Beard"] : [])];
    for (const accessory of accessories) parts.push(`accessory:${accessory}_${appearance.body}`);
    for (const part of parts) {
      const container = this.containers.get(part.startsWith("accessory:") ? `accessory/${part.slice(10)}` : part.startsWith("Hair") ? `hair/${part}` : `outfits/${part}`);
      if (!container) continue;
      const p = container.instantiateModelsToScene((n) => `${name}-${part}-${n}`, true, { doNotInstantiate: true });
      for (const mesh of p.rootNodes[0].getChildMeshes(false)) {
        if (!mesh.skeleton) continue;
        mesh.skeleton = skeleton;
        mesh.parent = root;
        meshes.push(mesh);
      }
      p.skeletons.forEach((s) => s.dispose());
      p.animationGroups.forEach((g) => g.dispose());
      p.rootNodes.forEach((n) => n.dispose(false));
    }

    // Palette, skin and hair colour.
    const skinTint = Color3.Lerp(new Color3(1.9, 1.65, 1.45), Color3.White(), appearance.skinTone);
    // The hair textures are a neutral grey (mean linear value about 0.278,
    // measured), so this tint makes the hair's albedo equal the chosen colour.
    const hairTint = Color3.FromHexString(appearance.hairColor).toLinearSpace().scale(1 / HAIR_TEXTURE_MEAN);
    for (const mesh of meshes) {
      const m = mesh.material as PBRMaterial | null;
      if (!m) continue;
      const tex = m.albedoTexture as Texture | null;
      // (glTF-loaded textures record their URL with a "data:" prefix.)
      const url = (tex?.url ?? "").replace(/^data:/, "");
      if (appearance.palette === "highland" && /T_(Peasant|Ranger)_BaseColor/.test(url)) {
        const highland = url.replace("_BaseColor", "_Highland_BaseColor");
        let texture = this.paletteTextures.get(highland);
        if (!texture) {
          texture = new Texture(highland, this.scene, false, tex!.invertY);
          this.paletteTextures.set(highland, texture);
        }
        m.albedoTexture = texture;
      }
      if (/Superhero|Regular/.test(url)) m.albedoColor = skinTint;
      if (/T_Hair/.test(url)) m.albedoColor = hairTint;
      // The sash's dye: crimson (Highland colours) or indigo (natural).
      if (m.name.includes("highland_sash") && appearance.palette === "original") m.albedoColor = new Color3(0.32, 0.38, 0.95);
      mesh.receiveShadows = true;
    }

    // Animations, retargeted onto this skeleton. Instantiated node names
    // carry prefixes ("anim-source-DEF-hips", "<name>-pelvis").
    const avatar = new AnimatorAvatar(`${name}-avatar`, root, false, false);
    avatar.showWarnings = false;
    const map = new Map([...this.bones].map(([from, to]) => [`anim-source-${from}`, `${name}-${to}`]));
    const clips = new Map<ClipName, AnimationGroup>();
    for (const [clip, source] of Object.entries(CLIPS) as [ClipName, string][]) {
      const group = this.sourceClips.get(source);
      if (!group) continue;
      clips.set(clip, avatar.retargetAnimationGroup(group, {
        animationGroupName: `${name}-${source}`, mapNodeNames: map, rootNodeName: "anim-source-DEF-hips", groundReferenceNodeName: "anim-source-DEF-foot.L",
        fixRootPosition: true, retargetAnimationKeys: true,
      }));
    }

    // Equipment sockets on the hands.
    const find = (bone: string) => root.getDescendants(false).find((n) => n.name === `${name}-${bone}`) as TransformNode | undefined;
    const sockets = { mainHand: find("hand_r"), offHand: find("hand_l") };
    // The palm: between the wrist joint and the middle finger's knuckle.
    // Gripping there (not at the wrist joint) keeps a shaft inside the hand.
    const palm = (hand: TransformNode | undefined, knuckle: TransformNode | undefined) => () => {
      hand!.computeWorldMatrix(true);
      const wrist = hand!.getAbsolutePosition();
      if (!knuckle) return wrist.clone();
      knuckle.computeWorldMatrix(true);
      return Vector3.Lerp(wrist, knuckle.getAbsolutePosition(), 0.55);
    };
    const held: Held[] = [];
    const hold = (item: Mesh, grip: (() => Vector3) | undefined, slide: Held["slide"], orient: Held["orient"]) => {
      if (!grip) return;
      const mesh = item.clone(`${name}-${item.name}`)!;
      mesh.setEnabled(true);
      mesh.rotationQuaternion = Quaternion.Identity();
      held.push({ mesh, grip, slide, orient });
    };
    const weapon = weaponFor(appearance.mainHand);
    if (weapon.grip && sockets.mainHand) {
      const { gripFromButt, attackGripFromButt, restLean, attackDip } = weapon.grip;
      // At rest: upright, leaning slightly forward. Attacking: swung down to
      // point along the attack, just below horizontal. Pitch about the
      // character's yaw takes the shaft from vertical (0) to forward (PI/2).
      hold(this.equipment.spear, palm(sockets.mainHand, find("middle_01_r")),
        (attack) => SPEAR_HALF_LENGTH - (gripFromButt + (attackGripFromButt - gripFromButt) * attack),
        (yaw, attack) => Quaternion.RotationYawPitchRoll(yaw, restLean + (Math.PI / 2 + attackDip - restLean) * attack, 0));
    }
    // Shield on the left forearm, facing forward and outward.
    if (appearance.offHand === "round-shield") hold(this.equipment.shield, sockets.offHand && palm(sockets.offHand, undefined), () => 0, (yaw, _attack, guard) => Quaternion.RotationYawPitchRoll(yaw - 0.9 * (1 - guard), Math.PI / 2, 0));
    return new CharacterRig(holder, [...meshes, ...held.map((h) => h.mesh)], clips, sockets, held);
  }
}

export class CharacterRig {
  private heading = 0;
  private speed = 0;
  acting = false;
  // Shield raised (eased toward guarding).
  private guarding = false;
  private guardAmount = 0;
  private readonly loops: ClipName[] = ["idle", "walk", "jog", "sprint"];

  private readonly syncHeld: () => void;
  private attackTiming?: { start: number; duration: number };

  constructor(
    readonly root: TransformNode,
    readonly meshes: AbstractMesh[],
    private readonly clips: Map<ClipName, AnimationGroup>,
    readonly sockets: { mainHand?: TransformNode; offHand?: TransformNode },
    private readonly held: Held[] = [],
  ) {
    // Held items follow the hands once this frame's animation is applied.
    const scene = root.getScene();
    this.syncHeld = () => {
      const attack = this.attackExtension();
      for (const h of this.held) {
        const q = h.orient(this.root.rotation.y, attack, this.guardAmount);
        h.mesh.rotationQuaternion!.copyFrom(q);
        const along = new Vector3(0, h.slide(attack), 0).applyRotationQuaternion(q);
        h.grip().addToRef(along, h.mesh.position);
      }
    };
    scene.onAfterAnimationsObservable.add(this.syncHeld);
    for (const g of clips.values()) g.stop();
    for (const name of this.loops) {
      const g = clips.get(name);
      if (!g) continue;
      g.weight = name === "idle" ? 1 : 0;
      g.start(true);
    }
  }

  setPosition(p: Vector3): void {
    this.root.position.copyFrom(p);
  }

  get position(): Vector3 {
    return this.root.position;
  }

  // Direction of travel (`yaw`) and ground speed (m/s), once per frame. Any
  // direction works: the body turns smoothly toward it, so eight-way input
  // gives proper diagonals.
  update(dt: number, speed: number, yaw?: number): void {
    this.speed += (speed - this.speed) * Math.min(1, dt * 10);
    this.guardAmount += ((this.guarding ? 1 : 0) - this.guardAmount) * Math.min(1, dt * 12);
    if (yaw !== undefined) this.heading = yaw;
    let delta = this.heading - this.root.rotation.y;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    this.root.rotation.y += delta * Math.min(1, dt * TURN_RATE);
    if (this.acting) return;

    // Blend idle -> walk -> jog -> sprint by speed, matching stride to speed.
    const s = this.speed;
    const w: Record<string, number> = { idle: 0, walk: 0, jog: 0, sprint: 0 };
    if (s < 0.3) w.idle = 1;
    else if (s < WALK_SPEED) { w.walk = s / WALK_SPEED; w.idle = 1 - w.walk; }
    else if (s < JOG_SPEED) { w.jog = (s - WALK_SPEED) / (JOG_SPEED - WALK_SPEED); w.walk = 1 - w.jog; }
    else { w.sprint = Math.min(1, (s - JOG_SPEED) / (SPRINT_SPEED - JOG_SPEED)); w.jog = 1 - w.sprint; }
    for (const name of this.loops) {
      const g = this.clips.get(name);
      if (g) g.weight = w[name];
    }
    const walk = this.clips.get("walk"), jog = this.clips.get("jog");
    if (walk) walk.speedRatio = Math.max(0.6, Math.min(1.5, s / WALK_SPEED));
    if (jog) jog.speedRatio = Math.max(0.75, Math.min(1.3, s / JOG_SPEED));
  }

  play(clip: ClipName, loop = false, speed?: number): void {
    const g = this.clips.get(clip);
    if (!g) return;
    this.acting = true;
    for (const name of this.loops) { const l = this.clips.get(name); if (l) l.weight = 0; }
    g.weight = 1;
    g.start(loop, speed ?? 1);
    // A death holds its last frame until stopAction() (respawn); other
    // one-shots hand back to the movement blend when they end.
    if (clip === "death") g.onAnimationGroupEndObservable.addOnce(() => { g.play(); g.goToFrame(g.to); g.pause(); });
    else if (!loop) g.onAnimationGroupEndObservable.addOnce(() => { g.weight = 0; this.acting = false; });
  }

  // Plays a weapon's attack (shared/weapons.ts), optionally turning to
  // face its direction first (a Babylon yaw).
  attack(clip: "thrust" | "swing" | "punch" = "swing", speed = 1, yaw?: number): void {
    if (this.acting) return;
    if (yaw !== undefined) {
      this.heading = yaw;
      this.root.rotation.y = yaw;
    }
    const g = this.clips.get(clip);
    this.play(clip, false, speed);
    const fps = g?.targetedAnimations[0]?.animation.framePerSecond ?? 60;
    if (g) this.attackTiming = { start: performance.now(), duration: ((g.to - g.from) / fps) * 1000 / speed };
  }

  // How far into an attack's reach the character is (0 at rest, 1 fully
  // extended): rises quickly to the strike, holds, then recovers.
  private attackExtension(): number {
    if (!this.attackTiming) return 0;
    const t = (performance.now() - this.attackTiming.start) / this.attackTiming.duration;
    if (t >= 1) {
      this.attackTiming = undefined;
      return 0;
    }
    const smooth = (x: number) => x * x * (3 - 2 * x);
    if (t < 0.22) return smooth(t / 0.22);
    if (t < 0.55) return 1;
    return 1 - smooth((t - 0.55) / 0.4 > 1 ? 1 : (t - 0.55) / 0.4);
  }

  talk(): void {
    this.play("talk", true);
  }

  // A dodge roll toward `yaw` (a Babylon yaw), quick to match the dash.
  roll(yaw: number): void {
    this.setGuard(false);
    this.acting = false;
    this.heading = yaw;
    this.root.rotation.y = yaw;
    this.play("roll", false, 1.9);
  }

  get isGuarding(): boolean {
    return this.guarding;
  }

  // Raises or lowers a shield: the guard stance, held while guarding.
  setGuard(on: boolean): void {
    if (on === this.guarding) return;
    this.guarding = on;
    const g = this.clips.get("guard");
    if (!g) return;
    if (on) {
      if (this.acting) return;
      this.acting = true;
      for (const name of this.loops) { const l = this.clips.get(name); if (l) l.weight = 0; }
      g.weight = 1;
      g.start(false, 1.6);
      g.onAnimationGroupEndObservable.addOnce(() => { if (this.guarding) { g.play(); g.goToFrame(g.to); g.pause(); } });
    } else {
      g.stop();
      g.weight = 0;
      this.acting = false;
    }
  }

  stopTalking(): void {
    const g = this.clips.get("talk");
    g?.stop();
    if (g) g.weight = 0;
    this.acting = false;
  }

  stopAction(): void {
    for (const [name, g] of this.clips) if (!this.loops.includes(name)) { g.stop(); g.weight = 0; }
    this.acting = false;
  }

  faceTowards(target: Vector3): void {
    this.heading = Math.atan2(target.x - this.root.position.x, target.z - this.root.position.z);
  }

  dispose(): void {
    this.root.getScene().onAfterAnimationsObservable.removeCallback(this.syncHeld);
    for (const g of this.clips.values()) g.dispose();
    // Held items are clones sharing the factory's equipment materials: keep
    // those (disposing them would strip every other character's spear and
    // shield).
    const held = new Set(this.held.map((h) => h.mesh as AbstractMesh));
    for (const h of this.held) h.mesh.dispose(false, false);
    // Release this character's own (cloned) materials but never textures:
    // those are shared by every character (and the palette variants are
    // cached by the factory).
    for (const mesh of this.meshes) if (!held.has(mesh)) mesh.material?.dispose(false, false);
    this.root.dispose(false, false);
  }
}
