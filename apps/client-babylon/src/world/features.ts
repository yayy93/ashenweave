import { Color3, Color4, DynamicTexture, Mesh, MeshBuilder, ParticleSystem, PBRMaterial, PointLight, StandardMaterial, TransformNode, Vector3, type Scene } from "@babylonjs/core";
import type { SceneFeature } from "../../../../shared/scenes/sceneMap";
import type { Coords } from "../coords";
import { fireAt } from "./atmosphere";

// Story set-dressing from the layout (SceneFeature): the temporal
// disturbances at the Watchtower and the fracture in the sanctum. Visual
// only. Each built feature can be shown or hidden, for features phased by
// the character's story (`requires`).
export type BuiltFeature = { feature: SceneFeature; root: TransformNode; setVisible(on: boolean): void };

function glow(scene: Scene, name: string, colour: Color3, alpha = 1): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.emissiveColor = colour;
  m.diffuseColor = Color3.Black();
  m.specularColor = Color3.Black();
  m.disableLighting = true;
  m.alpha = alpha;
  m.backFaceCulling = false;
  return m;
}

function dotTexture(scene: Scene): DynamicTexture {
  const t = new DynamicTexture("feature-dot", { width: 64, height: 64 }, scene, false);
  const ctx = t.getContext() as unknown as CanvasRenderingContext2D;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  t.hasAlpha = true;
  t.update();
  return t;
}

export function buildFeatures(scene: Scene, coords: Coords, features: SceneFeature[]): BuiltFeature[] {
  const thread = new Color3(0.55, 0.85, 1.0);
  const dot = dotTexture(scene);
  const out: BuiltFeature[] = [];
  features.forEach((f, i) => {
    const root = new TransformNode(`feature-${f.kind}-${i}`, scene);
    root.position = coords.world(f, f.height ?? 0);
    const lights: PointLight[] = [];
    const particles: ParticleSystem[] = [];
    const animate: ((t: number) => void)[] = [];
    const add = (m: Mesh) => {
      m.parent = root;
      m.isPickable = false;
      return m;
    };
    switch (f.kind) {
      case "tower-light": {
        // The light in the high window: a warm-white glow and halo.
        const core = add(MeshBuilder.CreateSphere(`tower-light-${i}`, { diameter: (f.size ?? 1) * 0.6, segments: 12 }, scene));
        core.material = glow(scene, `tower-light-${i}`, new Color3(1, 0.95, 0.8));
        const halo = add(MeshBuilder.CreatePlane(`tower-halo-${i}`, { size: (f.size ?? 1) * 4 }, scene));
        halo.billboardMode = Mesh.BILLBOARDMODE_ALL;
        const hm = glow(scene, `tower-halo-${i}`, new Color3(0.9, 0.9, 1), 0.5);
        hm.opacityTexture = dot;
        halo.material = hm;
        animate.push((t) => (hm.alpha = 0.35 + 0.15 * Math.sin(t * 1.3) + 0.08 * Math.sin(t * 7.1)));
        break;
      }
      case "frozen-dust": {
        // Motes hanging perfectly still in the doorway, catching the light.
        const m = glow(scene, `dust-${i}`, new Color3(1, 0.93, 0.78), 0.8);
        m.opacityTexture = dot;
        const template = MeshBuilder.CreatePlane(`dust-${i}`, { size: 0.05 }, scene);
        template.billboardMode = Mesh.BILLBOARDMODE_ALL;
        template.material = m;
        add(template);
        let seed = 13 + i;
        const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
        const size = f.size ?? 2;
        for (let k = 0; k < 160; k++) {
          const inst = template.createInstance(`dust-${i}-${k}`);
          inst.parent = root;
          inst.position.set((rnd() - 0.5) * size, (rnd() - 0.5) * 1.8, (rnd() - 0.5) * 0.8);
          inst.scaling.setAll(0.5 + rnd() * 1.4);
        }
        break;
      }
      case "frozen-bird": {
        // A swift, wings spread, hanging in the air (simple shapes; dark).
        const body = add(MeshBuilder.CreateSphere(`bird-body-${i}`, { diameterX: 0.08, diameterY: 0.07, diameterZ: 0.22, segments: 8 }, scene));
        const mat = new PBRMaterial(`bird-${i}`, scene);
        mat.albedoColor = new Color3(0.08, 0.07, 0.07);
        mat.roughness = 0.6;
        mat.metallic = 0;
        mat.backFaceCulling = false;
        body.material = mat;
        for (const s of [-1, 1]) {
          const wing = add(MeshBuilder.CreateDisc(`bird-wing-${i}-${s}`, { radius: 0.2, tessellation: 3 }, scene));
          wing.rotation.set(Math.PI / 2, 0, s > 0 ? -0.3 : Math.PI + 0.3);
          wing.scaling.set(1.4, 0.45, 1);
          wing.position.x = s * 0.15;
          wing.material = mat;
        }
        root.rotation.y = f.rotation ?? 0;
        root.rotation.z = 0.2;
        break;
      }
      case "footprints": {
        // A trail of prints from `from`, ending mid-stride at the feature.
        const mat = new PBRMaterial(`prints-${i}`, scene);
        mat.albedoColor = new Color3(0.2, 0.15, 0.1);
        mat.alpha = 0.55;
        mat.roughness = 1;
        mat.metallic = 0;
        mat.zOffset = -3;
        const template = MeshBuilder.CreateDisc(`print-${i}`, { radius: 0.09, tessellation: 10 }, scene);
        template.scaling.set(0.7, 1.4, 1);
        template.rotation.x = Math.PI / 2;
        template.material = mat;
        template.isPickable = false;
        root.position.set(0, 0, 0);
        const from = f.from ?? { x: f.x, y: f.y + 6 };
        const dx = f.x - from.x, dy = f.y - from.y;
        const length = Math.hypot(dx, dy);
        const steps = Math.floor(length / 0.38);
        const side = { x: -dy / length, y: dx / length };
        for (let walker = 0; walker < 3; walker++) {
          const offset = (walker - 1) * 0.55;
          for (let k = 0; k <= steps; k++) {
            const t = k / steps;
            const foot = k % 2 ? 1 : -1;
            const p = { x: from.x + dx * t + side.x * (offset + foot * 0.12), y: from.y + dy * t + side.y * (offset + foot * 0.12) };
            const inst = template.createInstance(`print-${i}-${walker}-${k}`);
            inst.parent = root;
            inst.position = coords.world(p, 0.03);
            inst.rotation.y = Math.atan2(dx, -dy);
          }
        }
        template.setEnabled(false);
        break;
      }
      case "brazier": {
        // An iron fire-bowl (on a stand, at ground level), burning.
        const k = f.size ?? 1;
        const iron = new PBRMaterial(`brazier-iron-${i}`, scene);
        iron.albedoColor = new Color3(0.08, 0.07, 0.06);
        iron.metallic = 0.7;
        iron.roughness = 0.6;
        const raised = (f.height ?? 0) === 0;
        const bowl = add(MeshBuilder.CreateCylinder(`brazier-${i}`, { diameterTop: 0.9 * k, diameterBottom: 0.45 * k, height: 0.35 * k, tessellation: 16 }, scene));
        bowl.position.y = raised ? 1.0 : 0.15;
        bowl.material = iron;
        if (raised) {
          const stand = add(MeshBuilder.CreateCylinder(`brazier-stand-${i}`, { diameterTop: 0.12, diameterBottom: 0.4, height: 0.9, tessellation: 10 }, scene));
          stand.position.y = 0.45;
          stand.material = iron;
        }
        // (The beacon high on the tower burns without a light of its own:
        // it would light nothing near the players.)
        const light = fireAt(scene, root.position.add(new Vector3(0, bowl.position.y + 0.15, 0)), { size: 0.45 * k, light: raised ? 8 * k : 0, range: 7 + 4 * k });
        if (light) lights.push(light);
        break;
      }
      case "light-motes": {
        // Thread-light drifting in warm air: the cloth whole and bright.
        const motes = new ParticleSystem(`motes-${i}`, 260, scene);
        motes.particleTexture = dot;
        motes.emitter = root.position.add(new Vector3(0, 1.4, 0));
        const r = (f.size ?? 10) / 2;
        motes.minEmitBox = new Vector3(-r, -1, -r);
        motes.maxEmitBox = new Vector3(r, 2.5, r);
        motes.color1 = new Color4(1, 0.86, 0.5, 0.7);
        motes.color2 = new Color4(0.75, 0.9, 1, 0.5);
        motes.colorDead = new Color4(1, 0.9, 0.6, 0);
        motes.minSize = 0.04; motes.maxSize = 0.11;
        motes.minLifeTime = 5; motes.maxLifeTime = 9;
        motes.emitRate = 26;
        motes.blendMode = ParticleSystem.BLENDMODE_ADD;
        motes.gravity = new Vector3(0, 0.03, 0);
        motes.direction1 = new Vector3(-0.15, 0.05, -0.15);
        motes.direction2 = new Vector3(0.15, 0.2, 0.15);
        motes.minEmitPower = 0.1; motes.maxEmitPower = 0.3;
        motes.preWarmCycles = 60;
        (motes as ParticleSystem & { baseRate?: number }).baseRate = motes.emitRate;
        motes.start();
        particles.push(motes);
        break;
      }
      case "gateway-shimmer": {
        // The stair down: a slow ripple of light in the air.
        const ring = add(MeshBuilder.CreateTorus(`shimmer-${i}`, { diameter: (f.size ?? 1.5) * 1.6, thickness: 0.05, tessellation: 48 }, scene));
        const m = glow(scene, `shimmer-${i}`, thread, 0.5);
        ring.material = m;
        ring.position.y = 0.1;
        animate.push((t) => {
          const k = (t * 0.4) % 1;
          ring.scaling.setAll(0.6 + k * 0.8);
          m.alpha = 0.6 * (1 - k);
        });
        break;
      }
      case "fracture": {
        // A vertical seam of thread-light: thin while held shut, wide open
        // after the Broken Hour.
        const size = f.size ?? 1;
        const seam = add(MeshBuilder.CreatePlane(`fracture-${i}`, { width: 0.5 * size, height: 3.2 * size }, scene));
        seam.billboardMode = Mesh.BILLBOARDMODE_Y;
        const m = glow(scene, `fracture-${i}`, new Color3(0.75, 0.92, 1), 0.9);
        m.opacityTexture = dot;
        seam.material = m;
        const light = new PointLight(`fracture-light-${i}`, root.position.clone(), scene);
        light.diffuse = thread;
        light.intensity = 5 * size;
        light.range = 9 + 4 * size;
        lights.push(light);
        const motes = new ParticleSystem(`fracture-motes-${i}`, 200, scene);
        motes.particleTexture = dot;
        motes.emitter = root.position.clone();
        motes.minEmitBox = new Vector3(-0.2 * size, -1.4 * size, -0.2);
        motes.maxEmitBox = new Vector3(0.2 * size, 1.4 * size, 0.2);
        motes.color1 = new Color4(0.7, 0.9, 1, 0.9);
        motes.color2 = new Color4(0.5, 0.75, 1, 0.6);
        motes.colorDead = new Color4(0.4, 0.6, 1, 0);
        motes.minSize = 0.03; motes.maxSize = 0.09;
        motes.minLifeTime = 1; motes.maxLifeTime = 2.5;
        motes.emitRate = 30 * size;
        (motes as ParticleSystem & { baseRate?: number }).baseRate = motes.emitRate;
        motes.blendMode = ParticleSystem.BLENDMODE_ADD;
        motes.direction1 = new Vector3(-0.3, 0.1, -0.3);
        motes.direction2 = new Vector3(0.3, 0.4, 0.3);
        motes.minEmitPower = 0.1; motes.maxEmitPower = 0.3;
        motes.gravity = Vector3.Zero();
        particles.push(motes);
        animate.push((t) => {
          seam.scaling.x = 1 + 0.15 * Math.sin(t * 3.1) + 0.08 * Math.sin(t * 11);
          light.intensity = (light as PointLight & { hidden?: boolean }).hidden ? 0 : 5 * size * (1 + 0.2 * Math.sin(t * 4));
        });
        break;
      }
      case "thread-lines": {
        // Thread-script inlaid in the sanctum floor: a ring and spokes of
        // stepped line, faintly lit.
        const r = f.size ?? 12;
        const m = glow(scene, `threads-${i}`, thread.scale(0.6), 0.7);
        const path = (points: Vector3[]) => {
          const line = MeshBuilder.CreateTube(`threads-${i}`, { path: points, radius: 0.025, tessellation: 4 }, scene);
          line.material = m;
          add(line);
        };
        for (const radius of [r * 0.55, r * 0.95]) {
          const pts: Vector3[] = [];
          for (let k = 0; k <= 96; k++) {
            const a = (k / 96) * Math.PI * 2;
            const step = k % 4 < 2 ? 0 : 0.12;
            pts.push(new Vector3(Math.cos(a) * (radius + step), 0.03, Math.sin(a) * (radius + step)));
          }
          path(pts);
        }
        for (let s = 0; s < 8; s++) {
          const a = (s / 8) * Math.PI * 2;
          const pts: Vector3[] = [];
          for (let k = 0; k <= 8; k++) {
            const rr = r * (0.55 + 0.4 * (k / 8));
            const wob = k % 2 ? 0.1 : -0.1;
            pts.push(new Vector3(Math.cos(a + wob * 0.05) * rr, 0.03, Math.sin(a + wob * 0.05) * rr));
          }
          path(pts);
        }
        animate.push((t) => (m.alpha = 0.55 + 0.15 * Math.sin(t * 0.8)));
        break;
      }
      case "time-ring": {
        // The cracked Time Ring, lying where the Guardian stood.
        const ring = add(MeshBuilder.CreateTorus(`time-ring-${i}`, { diameter: 0.22, thickness: 0.04, tessellation: 32 }, scene));
        const metal = new PBRMaterial(`time-ring-${i}`, scene);
        metal.albedoColor = new Color3(0.86, 0.84, 0.78);
        metal.metallic = 0.9;
        metal.roughness = 0.3;
        metal.emissiveColor = thread.scale(0.35);
        ring.material = metal;
        ring.rotation.x = Math.PI / 2 - 0.3;
        const crack = add(MeshBuilder.CreateBox(`time-ring-crack-${i}`, { width: 0.012, height: 0.06, depth: 0.05 }, scene));
        crack.position.x = 0.11;
        crack.material = glow(scene, `time-ring-crack-${i}`, thread);
        animate.push((t) => (root.position.y = coords.height(f.x, f.y) + (f.height ?? 0.15) + 0.04 * Math.sin(t * 1.5)));
        break;
      }
    }
    // Compile now, so showing it later (phasing) doesn't stall a frame.
    for (const m of root.getChildMeshes(false)) void m.material?.forceCompilationAsync(m).catch(() => undefined);
    if (animate.length) scene.onBeforeRenderObservable.add(() => {
      const t = performance.now() / 1000;
      for (const a of animate) a(t);
    });
    out.push({
      feature: f,
      root,
      setVisible(on: boolean) {
        // Meshes hide; lights stay in the scene at zero brightness (adding
        // or removing a light recompiles every material: a visible stall).
        for (const m of root.getChildMeshes(false)) m.isVisible = on;
        for (const l of lights) (l as PointLight & { hidden?: boolean }).hidden = !on;
        // Particle systems keep running (their shaders compiled at load);
        // hidden ones simply emit nothing.
        for (const p of particles) {
          if (!p.isStarted()) p.start();
          p.emitRate = on ? (p as ParticleSystem & { baseRate?: number }).baseRate ?? p.emitRate : 0;
        }
      },
    });
  });
  return out;
}
