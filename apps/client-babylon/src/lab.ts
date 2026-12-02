import "@babylonjs/loaders/glTF";
import { ArcRotateCamera, MeshBuilder, PBRMaterial, Scene, Vector3, type AbstractMesh } from "@babylonjs/core";
import { APPEARANCE_PRESETS, BODY_TYPES, HAIRSTYLES, OUTFITS, PALETTES, type Appearance } from "../../../shared/appearance";
import { CharacterFactory, type Accessory, type CharacterRig, type ClipName } from "./characters/CharacterRig";
import { readDevOptions } from "./devOptions";
import { createEngine } from "./engine";
import { buildAtmosphere } from "./world/atmosphere";
import { polyHavenMaterial } from "./world/materials";

// Character lab: validates the modular character foundation (parts,
// palette, animations, eight directions, equipment) before any character
// creation interface is built.
const DIRECTIONS: Record<string, [number, number]> = { N: [0, -1], NE: [1, -1], E: [1, 0], SE: [1, 1], S: [0, 1], SW: [-1, 1], W: [-1, 0], NW: [-1, -1] };
const SPEEDS: Record<string, number> = { idle: 0, walk: 1.5, jog: 3.6, run: 6 };

async function start() {
  const options = readDevOptions();
  const canvas = document.getElementById("game") as HTMLCanvasElement;
  const { engine } = await createEngine(canvas, options.engine, options.renderScale);
  const scene = new Scene(engine);
  scene.onNewMaterialAddedObservable.add((m) => { if (m instanceof PBRMaterial) m.forceIrradianceInFragment = true; });
  const camera = new ArcRotateCamera("lab-camera", -Math.PI / 2, 1.2, 3.6, new Vector3(0, 0.95, 0), scene);
  camera.attachControl(canvas, true);
  camera.lowerRadiusLimit = 1.5;
  camera.upperRadiusLimit = 10;
  camera.minZ = 0.05;
  const atmosphere = buildAtmosphere(scene, camera, { ssao: false });
  scene.fogEnabled = false;
  const ground = MeshBuilder.CreateDisc("lab-ground", { radius: 6, tessellation: 64 }, scene);
  ground.rotation.x = Math.PI / 2;
  ground.material = polyHavenMaterial(scene, "leafy_grass", { tile: 2.5 });
  ground.receiveShadows = true;

  const factory = await CharacterFactory.load(scene);
  let appearance: Appearance = { ...APPEARANCE_PRESETS["royal-guard"] };
  let rig: CharacterRig | undefined;
  let speed = 0;
  let yaw = 0;
  let spin = false;
  let accessories: Accessory[] = [];
  const rebuild = () => {
    const facing = rig?.root.rotation.y ?? 0;
    rig?.dispose();
    rig = factory.create(`lab-${Date.now()}`, appearance, accessories);
    rig.root.rotation.y = facing;
    for (const m of rig.meshes as AbstractMesh[]) atmosphere.shadows.addShadowCaster(m, false);
  };
  rebuild();

  const panel = document.getElementById("lab")!;
  const render = () => {
    const select = (key: keyof Appearance, values: readonly string[]) =>
      `<label>${key} <select data-key="${key}">${values.map((v) => `<option ${appearance[key] === v ? "selected" : ""}>${v}</option>`).join("")}</select></label>`;
    panel.innerHTML = `
      <h3>Preset</h3>${Object.keys(APPEARANCE_PRESETS).map((p) => `<button data-preset="${p}">${p}</button>`).join("")}
      <h3>Appearance</h3>
      ${select("body", BODY_TYPES)}${select("outfit", OUTFITS)}${select("palette", PALETTES)}${select("hair", HAIRSTYLES)}
      <label><input type="checkbox" data-key="beard" ${appearance.beard ? "checked" : ""}/> beard</label>
      <label><input type="checkbox" data-key="mainHand" ${appearance.mainHand === "spear" ? "checked" : ""}/> spear</label>
      <label><input type="checkbox" data-key="offHand" ${appearance.offHand === "round-shield" ? "checked" : ""}/> shield</label>
      <label><input type="checkbox" data-key="wrap" ${accessories.includes("highland_wrap") ? "checked" : ""}/> Highland wrap (Ashenweave part, in development)</label>
      <label>skin <input type="range" min="0" max="1" step="0.05" value="${appearance.skinTone}" data-key="skinTone"/></label>
      <h3>Movement</h3>${Object.keys(SPEEDS).map((s) => `<button data-speed="${s}" class="${SPEEDS[s] === speed ? "on" : ""}">${s}</button>`).join("")}
      <div>${Object.keys(DIRECTIONS).map((d) => `<button data-dir="${d}">${d}</button>`).join("")}</div>
      <h3>Actions</h3>${["thrust", "punch", "swing", "hit", "death", "interact", "talk"].map((a) => `<button data-clip="${a}">${a}</button>`).join("")}
      <button data-spin="1" class="${spin ? "on" : ""}">turntable</button>`;
  };
  render();
  panel.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (t.dataset.preset) { appearance = { ...APPEARANCE_PRESETS[t.dataset.preset] }; rebuild(); render(); }
    if (t.dataset.speed) { speed = SPEEDS[t.dataset.speed]; rig?.stopAction(); render(); }
    if (t.dataset.dir) { const [dx, dy] = DIRECTIONS[t.dataset.dir]; yaw = Math.atan2(dx, -dy); }
    if (t.dataset.clip && ["thrust", "punch", "swing"].includes(t.dataset.clip)) rig?.attack(t.dataset.clip as "thrust", 1.2);
    else if (t.dataset.clip) rig?.play(t.dataset.clip as ClipName, t.dataset.clip === "talk");
    if (t.dataset.spin) { spin = !spin; render(); }
  });
  panel.addEventListener("change", (e) => {
    const t = e.target as HTMLInputElement;
    const key = t.dataset.key as keyof Appearance;
    if ((key as string) === "wrap") accessories = t.checked ? ["highland_wrap"] : [];
    else if (key === "beard") appearance.beard = t.checked;
    else if (key === "mainHand") appearance.mainHand = t.checked ? "spear" : "none";
    else if (key === "offHand") appearance.offHand = t.checked ? "round-shield" : "none";
    else if (key === "skinTone") appearance.skinTone = Number(t.value);
    else (appearance as Record<string, unknown>)[key] = t.value;
    rebuild();
  });

  scene.onBeforeRenderObservable.add(() => {
    const dt = engine.getDeltaTime() / 1000;
    if (spin) yaw += dt * 0.6;
    rig?.update(dt, speed, yaw);
  });
  await scene.whenReadyAsync();
  document.getElementById("loading")!.classList.add("done");
  engine.runRenderLoop(() => scene.render());
  (window as unknown as { __lab: unknown }).__lab = {
    scene, camera,
    set: (a: Partial<Appearance>) => { appearance = { ...appearance, ...a }; rebuild(); render(); },
    preset: (p: string) => { appearance = { ...APPEARANCE_PRESETS[p] }; rebuild(); render(); },
    speed: (s: keyof typeof SPEEDS) => { speed = SPEEDS[s]; rig?.stopAction(); },
    face: (d: string) => { const [dx, dy] = DIRECTIONS[d]; yaw = Math.atan2(dx, -dy); },
    play: (c: ClipName) => rig?.play(c),
    attack: (clip: "thrust" | "punch" | "swing" = "thrust") => rig?.attack(clip, 1.2),
    wrap: (on: boolean) => { accessories = on ? ["highland_wrap"] : []; rebuild(); render(); },
  };
}

start().catch((error) => {
  console.error(error);
  document.querySelector(".loading-text")!.textContent = `Could not start: ${error instanceof Error ? error.message : error}`;
});
