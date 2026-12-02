import {
  CascadedShadowGenerator, Color3, Color4, ColorCurves, CubeTexture, DefaultRenderingPipeline, DirectionalLight, DynamicTexture, HDRCubeTexture,
  ImageProcessingConfiguration, Mesh, MeshBuilder, ParticleSystem, PointLight, SSAO2RenderingPipeline, Scene, Vector3,
  type AbstractMesh, type Camera,
} from "@babylonjs/core";
import type { RoundBuilding, SceneLayout } from "../../../../shared/scenes/sceneMap";
import type { Coords } from "../coords";
import { ringWall } from "./buildings";
import { GeometryBuilder } from "./geometry";
import { polyHavenMaterial } from "./materials";

const SKY = "/assets/third-party/polyhaven/hdris/rustig_koppie_puresky";

export type Atmosphere = { sun: DirectionalLight; shadows: CascadedShadowGenerator };

export function buildAtmosphere(scene: Scene, camera: Camera, options: { ssao: boolean; lighting?: "day" | "sanctum" | "past" }): Atmosphere {
  // Image-based lighting from the CC0 sky map, prefiltered offline into
  // Babylon's .env format (tools/bake-env.html). Prefiltering the .hdr in
  // the browser instead leaves WebGPU scenes unlit.
  scene.environmentTexture = CubeTexture.CreateFromPrefilteredData(`${SKY}.env`, scene);
  scene.environmentIntensity = 1.0;
  // The visible sky: the full-resolution .hdr, unfiltered.
  const sky = new HDRCubeTexture(`${SKY}.hdr`, scene, 1024, true, false, false, false);
  const skybox = scene.createDefaultSkybox(sky, true, 2400, 0.0, false);
  if (skybox?.material) (skybox.material as unknown as { fogEnabled?: boolean }).fogEnabled = false;
  if (skybox) skybox.applyFog = false;

  // Warm afternoon sun from the north-west (ART_BIBLE §3.1: upper left).
  const sun = new DirectionalLight("sun", new Vector3(0.55, -0.62, -0.56).normalize(), scene);
  sun.position = new Vector3(-60, 80, 60);
  sun.intensity = 5.2;
  sun.diffuse = new Color3(1.0, 0.87, 0.68);

  const shadows = new CascadedShadowGenerator(2048, sun);
  shadows.numCascades = 3;
  shadows.lambda = 0.82;
  shadows.shadowMaxZ = 140;
  shadows.stabilizeCascades = true;
  shadows.usePercentageCloserFiltering = true;
  shadows.filteringQuality = CascadedShadowGenerator.QUALITY_HIGH;
  shadows.bias = 0.004;
  shadows.normalBias = 0.02;
  shadows.darkness = 0.12;
  // Opaque shadows regardless of mesh visibility: a roof faded out while the
  // player is indoors keeps shading the interior. (Leaf cards still cast
  // cut-out shadows through alpha testing.)
  shadows.transparencyShadow = false;

  // Haze: distant hills fade toward the sky colour.
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.0042;
  scene.fogColor = new Color3(0.78, 0.82, 0.84);
  scene.clearColor = new Color4(0.78, 0.82, 0.84, 1);

  const pipeline = new DefaultRenderingPipeline("post", true, scene, [camera]);
  pipeline.samples = 4;
  pipeline.fxaaEnabled = true;
  pipeline.imageProcessingEnabled = true;
  pipeline.imageProcessing.toneMappingEnabled = true;
  pipeline.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  pipeline.imageProcessing.exposure = 1.42;
  pipeline.imageProcessing.contrast = 1.28;
  // Grade toward the reference: richer colour, warm highlights, cooler shadows.
  const curves = new ColorCurves();
  curves.globalSaturation = 28;
  curves.highlightsHue = 40;
  curves.highlightsDensity = 18;
  curves.highlightsSaturation = 20;
  curves.shadowsHue = 220;
  curves.shadowsDensity = 12;
  curves.shadowsSaturation = 15;
  pipeline.imageProcessing.colorCurvesEnabled = true;
  pipeline.imageProcessing.colorCurves = curves;
  pipeline.imageProcessing.vignetteEnabled = true;
  pipeline.imageProcessing.vignetteWeight = 1.4;
  pipeline.imageProcessing.vignetteColor = new Color4(0.2, 0.12, 0.05, 0);
  pipeline.bloomEnabled = true;
  pipeline.bloomThreshold = 0.92;
  pipeline.bloomWeight = 0.18;
  pipeline.bloomKernel = 48;
  pipeline.sharpenEnabled = true;
  pipeline.sharpen.edgeAmount = 0.2;

  // The sanctum: deep underground, lit by thread-light and a cold glow from
  // above; dark blue haze.
  if (options.lighting === "sanctum") {
    sun.intensity = 0.9;
    sun.diffuse = new Color3(0.55, 0.65, 0.9);
    scene.environmentIntensity = 0.25;
    scene.fogDensity = 0.03;
    scene.fogColor = new Color3(0.04, 0.05, 0.09);
    scene.clearColor = new Color4(0.02, 0.025, 0.05, 1);
    if (skybox) skybox.setEnabled(false);
    pipeline.imageProcessing.exposure = 1.25;
  }

  // The past: the same ridge in a warmer, lower, golden light, the haze
  // gilded (the cloth whole; a little more saturated than the present).
  if (options.lighting === "past") {
    sun.direction = new Vector3(0.62, -0.42, -0.66).normalize();
    sun.intensity = 5.6;
    sun.diffuse = new Color3(1.0, 0.76, 0.5);
    scene.environmentIntensity = 0.85;
    scene.fogDensity = 0.0075;
    scene.fogColor = new Color3(0.86, 0.74, 0.56);
    scene.clearColor = new Color4(0.86, 0.74, 0.56, 1);
    curves.globalSaturation = 36;
    curves.highlightsHue = 35;
    curves.highlightsDensity = 30;
    pipeline.imageProcessing.exposure = 1.38;
    pipeline.bloomWeight = 0.26;
  }

  if (options.ssao) {
    const ssao = new SSAO2RenderingPipeline("ssao", scene, { ssaoRatio: 0.5, blurRatio: 1 }, [camera]);
    ssao.radius = 1.2;
    ssao.totalStrength = 0.9;
    ssao.samples = 16;
    ssao.maxZ = 120;
  }
  return { sun, shadows };
}

function flameTexture(scene: Scene): DynamicTexture {
  const t = new DynamicTexture("flame", { width: 64, height: 64 }, scene, false);
  const ctx = t.getContext() as unknown as CanvasRenderingContext2D;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.6)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  t.hasAlpha = true;
  t.update();
  return t;
}

// The storyteller's fire: flames, sparks of smoke, a flickering light.
export function buildFire(scene: Scene, coords: Coords, layout: SceneLayout): void {
  const pit = layout.props.find((p) => p.kind === "firepit" && !p.unlit);
  if (!pit) return;
  fireAt(scene, coords.world(pit, 0.25));
}

// `light: 0`: flames and smoke only (each extra light costs every lit
// material a little).
export type FireOptions = { size?: number; light?: number; range?: number };

// Flames, smoke and a flickering light at `base`; `size` scales the fire.
export function fireAt(scene: Scene, base: Vector3, options: FireOptions = {}): PointLight | undefined {
  const k = options.size ?? 1;
  const texture = flameTexture(scene);
  const emitter = MeshBuilder.CreateBox("fire-emitter", { size: 0.1 }, scene);
  emitter.position = base;
  emitter.isVisible = false;

  const fire = new ParticleSystem("fire", 900, scene);
  fire.particleTexture = texture;
  fire.emitter = emitter;
  fire.minEmitBox = new Vector3(-0.35 * k, 0, -0.35 * k);
  fire.maxEmitBox = new Vector3(0.35 * k, 0.1, 0.35 * k);
  fire.color1 = new Color4(1, 0.62, 0.22, 1);
  fire.color2 = new Color4(1, 0.36, 0.08, 1);
  fire.colorDead = new Color4(0.3, 0.05, 0, 0);
  fire.minSize = 0.25 * k; fire.maxSize = 0.6 * k;
  fire.minLifeTime = 0.25; fire.maxLifeTime = 0.6;
  fire.emitRate = 420 * k;
  fire.blendMode = ParticleSystem.BLENDMODE_ADD;
  fire.gravity = new Vector3(0, 2.2, 0);
  fire.direction1 = new Vector3(-0.2, 1, -0.2);
  fire.direction2 = new Vector3(0.2, 1, 0.2);
  fire.minEmitPower = 0.4; fire.maxEmitPower = 1.0;
  fire.start();

  const smoke = new ParticleSystem("smoke", 300, scene);
  smoke.particleTexture = texture;
  smoke.emitter = emitter;
  smoke.minEmitBox = new Vector3(-0.2, 0.6, -0.2);
  smoke.maxEmitBox = new Vector3(0.2, 0.8, 0.2);
  smoke.color1 = new Color4(0.55, 0.52, 0.5, 0.22);
  smoke.color2 = new Color4(0.42, 0.4, 0.38, 0.16);
  smoke.colorDead = new Color4(0.5, 0.5, 0.5, 0);
  smoke.minSize = 0.6; smoke.maxSize = 1.6;
  smoke.minLifeTime = 2.5; smoke.maxLifeTime = 4.5;
  smoke.emitRate = 26;
  smoke.blendMode = ParticleSystem.BLENDMODE_STANDARD;
  smoke.gravity = new Vector3(0.25, 0.6, 0);
  smoke.direction1 = new Vector3(-0.1, 1, -0.1);
  smoke.direction2 = new Vector3(0.2, 1, 0.1);
  smoke.minEmitPower = 0.3; smoke.maxEmitPower = 0.6;
  smoke.start();

  if (options.light === 0) return undefined;
  const light = new PointLight("fire-light", base.add(new Vector3(0, 0.6, 0)), scene);
  light.diffuse = new Color3(1, 0.55, 0.22);
  light.range = options.range ?? 9;
  const strength = options.light ?? 14;
  scene.onBeforeRenderObservable.add(() => {
    const t = performance.now() / 1000;
    light.intensity = strength * (1 + Math.sin(t * 11) * 0.18 + Math.sin(t * 23.7) * 0.1);
  });
  return light;
}

// The Forgotten Watchtower, seen far off on a hill (map coordinates).
export function buildDistantRuin(scene: Scene, coords: Coords, x: number, y: number): AbstractMesh[] {
  const ground = coords.height(x, y);
  const stone = polyHavenMaterial(scene, "stone_wall", { backFaceCulling: false, tint: new Color3(0.82, 0.8, 0.76) });
  const meshes: Mesh[] = [];
  const tower: RoundBuilding = { id: "ruin", style: "house", x, y, radius: 4.2, wall: 1.0, doorAngle: Math.PI / 2, doorWidth: 1.8, wallHeight: 0, roofHeight: 0, floor: ground };
  const g = new GeometryBuilder();
  // Broken crown: the wall stands at different heights around the ring.
  const pieces = 9;
  for (let i = 0; i < pieces; i++) {
    const a0 = (i / pieces) * Math.PI * 2, a1 = ((i + 1) / pieces) * Math.PI * 2;
    const height = 14 + Math.sin(i * 2.3) * 5 + (i % 3 === 0 ? -6 : 0);
    ringWall(g, tower, a0, a1, ground - 2, ground + height, true);
  }
  meshes.push(g.build(scene, "distant-ruin", stone));
  const wall = MeshBuilder.CreateBox("distant-ruin-wall", { width: 9, height: 5, depth: 1.4 }, scene);
  wall.position = new Vector3(x + 8, ground + 1.5, -(y - 3));
  wall.rotation.y = 0.5;
  wall.material = stone;
  meshes.push(wall);
  return meshes;
}
