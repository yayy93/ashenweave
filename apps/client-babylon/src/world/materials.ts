import { Color3, DynamicTexture, PBRMaterial, Texture, type Scene } from "@babylonjs/core";
import { asset } from "../assets";

const TEXTURES = "/assets/third-party/polyhaven/textures";

export type SurfaceOptions = {
  // Texture repeats per metre of UV (meshes here use metres as UVs).
  tile?: number;
  tint?: Color3;
  backFaceCulling?: boolean;
};

// A physically based material from a Poly Haven texture set: colour, normal
// (OpenGL convention) and packed AO / roughness / metalness.
export function polyHavenMaterial(scene: Scene, id: string, options: SurfaceOptions = {}): PBRMaterial {
  const material = new PBRMaterial(`${id}-${options.tile ?? 1}`, scene);
  const tile = options.tile ?? 1;
  const texture = (file: string, srgb = true) => {
    const t = new Texture(asset(`${TEXTURES}/${id}/${file}`), scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
    t.uScale = tile;
    t.vScale = tile;
    t.anisotropicFilteringLevel = 8;
    t.gammaSpace = srgb;
    return t;
  };
  material.albedoTexture = texture("diffuse.jpg");
  material.bumpTexture = texture("normal.jpg", false);
  material.invertNormalMapY = true;
  const arm = texture("arm.jpg", false);
  material.metallicTexture = arm;
  material.useAmbientOcclusionFromMetallicTextureRed = true;
  material.useRoughnessFromMetallicTextureGreen = true;
  material.useMetallnessFromMetallicTextureBlue = true;
  material.metallic = 1;
  material.roughness = 1;
  if (options.tint) material.albedoColor = options.tint;
  material.backFaceCulling = options.backFaceCulling ?? true;
  return material;
}

// --- Textures drawn here (original, no third-party art) ----------------------

export function canvasTexture(scene: Scene, name: string, size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void, alpha = false): DynamicTexture {
  const texture = new DynamicTexture(name, { width: size, height: size }, scene, true);
  const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, size, size);
  draw(ctx, size);
  texture.hasAlpha = alpha;
  texture.update(false);
  return texture;
}

export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// A cluster of small acacia leaflets on transparent ground (for leaf cards).
export function leafClusterTexture(scene: Scene): DynamicTexture {
  return canvasTexture(scene, "leaf-cluster", 512, (ctx, size) => {
    const rnd = seeded(7);
    for (let i = 0; i < 900; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * size * 0.46;
      const x = size / 2 + Math.cos(a) * r;
      const y = size / 2 + Math.sin(a) * r * 0.9;
      const g = 0.55 + rnd() * 0.45;
      ctx.fillStyle = `rgb(${Math.round(78 * g + rnd() * 30)}, ${Math.round(118 * g + rnd() * 30)}, ${Math.round(34 * g)})`;
      ctx.beginPath();
      ctx.ellipse(x, y, 5 + rnd() * 6, 2.5 + rnd() * 2.5, rnd() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }, true);
}

// Grass blades for crossed-card grass clumps; colour comes from instances.
export function grassBladeTexture(scene: Scene): DynamicTexture {
  return canvasTexture(scene, "grass-blades", 256, (ctx, size) => {
    const rnd = seeded(11);
    for (let i = 0; i < 70; i++) {
      const x = size * (0.08 + rnd() * 0.84);
      const h = size * (0.45 + rnd() * 0.53);
      const bend = (rnd() - 0.5) * size * 0.25;
      const w = 2 + rnd() * 3;
      const light = 0.75 + rnd() * 0.35;
      const grad = ctx.createLinearGradient(0, size, 0, size - h);
      grad.addColorStop(0, `rgba(${Math.round(90 * light)}, ${Math.round(100 * light)}, ${Math.round(45 * light)}, 1)`);
      grad.addColorStop(1, `rgba(${Math.round(215 * light)}, ${Math.round(195 * light)}, ${Math.round(120 * light)}, 1)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x - w, size);
      ctx.quadraticCurveTo(x + bend * 0.5, size - h * 0.6, x + bend, size - h);
      ctx.quadraticCurveTo(x + bend * 0.5 + w * 0.5, size - h * 0.6, x + w, size);
      ctx.closePath();
      ctx.fill();
    }
  }, true);
}

// A Highland banner: crimson cloth, gold woven border, the Ember Loom
// (ART_BIBLE §7.5: a diamond crossed by three horizontal bars, no vertical).
export function bannerTexture(scene: Scene): DynamicTexture {
  return canvasTexture(scene, "banner-ember-loom", 512, (ctx, s) => {
    ctx.fillStyle = "#7d1a1f";
    ctx.fillRect(0, 0, s, s);
    const gold = "#c9a046";
    ctx.fillStyle = gold;
    for (const x of [s * 0.06, s * 0.9]) ctx.fillRect(x, 0, s * 0.04, s);
    for (let y = 20; y < s; y += 46) {
      for (const x of [s * 0.08, s * 0.92]) {
        ctx.beginPath();
        ctx.moveTo(x, y - 12); ctx.lineTo(x + 9, y); ctx.lineTo(x, y + 12); ctx.lineTo(x - 9, y);
        ctx.closePath();
        ctx.fill();
      }
    }
    const cx = s / 2, cy = s * 0.42, hw = s * 0.15, hh = s * 0.27;
    ctx.strokeStyle = gold;
    ctx.lineWidth = s * 0.03;
    ctx.beginPath();
    ctx.moveTo(cx, cy - hh); ctx.lineTo(cx + hw, cy); ctx.lineTo(cx, cy + hh); ctx.lineTo(cx - hw, cy);
    ctx.closePath();
    ctx.stroke();
    for (const dy of [-hh * 0.35, 0, hh * 0.35]) {
      const half = hw * (1 - Math.abs(dy) / hh) + s * 0.04;
      ctx.beginPath();
      ctx.moveTo(cx - half, cy + dy); ctx.lineTo(cx + half, cy + dy);
      ctx.stroke();
    }
    ctx.fillStyle = "#e8c46a";
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.025, 0, Math.PI * 2);
    ctx.fill();
    // Fringe.
    ctx.fillStyle = "#5c1216";
    for (let x = 0; x < s; x += 16) ctx.fillRect(x, s * 0.94, 8, s * 0.06);
  });
}

// Market awning cloth: ivory and crimson stripes with a woven border.
export function awningTexture(scene: Scene): DynamicTexture {
  return canvasTexture(scene, "awning", 512, (ctx, s) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? "#a3262b" : "#e9dfc8";
      ctx.fillRect((i * s) / 8, 0, s / 8, s);
    }
    ctx.fillStyle = "#c9a046";
    ctx.fillRect(0, s * 0.88, s, s * 0.05);
    ctx.fillStyle = "rgba(60,40,20,0.12)";
    for (let y = 0; y < s; y += 6) ctx.fillRect(0, y, s, 2);
  });
}

// A drift of small yellow highland daisies with a few white ones, on
// transparent ground (flat cards over the grass).
export function daisyTexture(scene: Scene): DynamicTexture {
  return canvasTexture(scene, "daisies", 256, (ctx, size) => {
    const rnd = seeded(23);
    for (let i = 0; i < 26; i++) {
      const x = size * (0.1 + rnd() * 0.8), y = size * (0.1 + rnd() * 0.8);
      const r = 6 + rnd() * 6;
      const white = rnd() < 0.18;
      ctx.fillStyle = white ? "rgb(240,236,220)" : `rgb(${235 + Math.round(rnd() * 20)}, ${180 + Math.round(rnd() * 40)}, 30)`;
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.5, r * 0.22, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "rgb(150,90,20)";
      ctx.beginPath();
      ctx.arc(x, y, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }, true);
}
