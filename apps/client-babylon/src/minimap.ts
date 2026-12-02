import type { GridPoint } from "../../../shared/maps/WorldMap";
import type { SceneLayout } from "../../../shared/scenes/sceneMap";

export type MinimapMarks = {
  player: GridPoint;
  // Ground-plane radians the player faces (0 = east, PI/2 = south).
  playerHeading: number;
  cameraHeading: number;
  others: GridPoint[];
  npcs: GridPoint[];
  enemies: GridPoint[];
  exits: { at: GridPoint; label: string }[];
};

const SIZE = 180;
// Metres from the centre to the edge of the minimap.
const RANGE = 32;

// The round minimap in the HUD: the current map drawn once from its layout
// (ground, fields, paths, plazas, buildings, trees), turned so the camera's view
// is up, with the player, others, NPCs, enemies and exits marked.
export class Minimap {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly base: HTMLCanvasElement;
  private readonly scale: number;

  constructor(parent: HTMLElement, layout: SceneLayout) {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "minimap";
    this.canvas.width = SIZE * 2;
    this.canvas.height = SIZE * 2;
    parent.appendChild(this.canvas);
    this.ctx = this.canvas.getContext("2d")!;
    // The whole map, drawn once at 4 px per metre.
    this.scale = 4;
    this.base = document.createElement("canvas");
    this.base.width = layout.width * this.scale;
    this.base.height = layout.height * this.scale;
    drawLayout(this.base.getContext("2d")!, layout, this.scale);
  }

  update(m: MinimapMarks): void {
    const ctx = this.ctx;
    const c = SIZE;
    // Canvas pixels per metre (the canvas is drawn at twice its CSS size).
    const px = SIZE / RANGE;
    ctx.clearRect(0, 0, SIZE * 2, SIZE * 2);
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, SIZE - 6, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = "#3c3a24";
    ctx.fillRect(0, 0, SIZE * 2, SIZE * 2);
    // Rotate so the camera's view points up.
    ctx.translate(c, c);
    ctx.rotate(-Math.PI / 2 - m.cameraHeading);
    const toMap = (p: GridPoint) => ({ x: (p.x - m.player.x) * px, y: (p.y - m.player.y) * px });
    ctx.drawImage(this.base, -m.player.x * px, -m.player.y * px, this.base.width * (px / this.scale), this.base.height * (px / this.scale));
    const dot = (p: GridPoint, r: number, fill: string, stroke = "rgba(0,0,0,0.6)") => {
      const q = toMap(p);
      ctx.beginPath();
      ctx.arc(q.x, q.y, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    };
    for (const p of m.npcs) dot(p, 6, "#f0cd7a");
    for (const p of m.others) dot(p, 6, "#7fc4ff");
    for (const p of m.enemies) dot(p, 6, "#e0503a");
    ctx.restore();

    // Exits: a gold arrow at the edge (or in place, if near) toward each.
    ctx.save();
    ctx.translate(c, c);
    for (const e of m.exits) {
      const d = { x: e.at.x - m.player.x, y: e.at.y - m.player.y };
      const angle = Math.atan2(d.y, d.x) - m.cameraHeading - Math.PI / 2;
      const dist = Math.min(SIZE - 22, Math.hypot(d.x, d.y) * px);
      const x = Math.cos(angle) * dist, y = Math.sin(angle) * dist;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle + Math.PI / 2);
      ctx.fillStyle = "#f0cd7a";
      ctx.strokeStyle = "#2a1a08";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -14); ctx.lineTo(10, 6); ctx.lineTo(0, 1); ctx.lineTo(-10, 6);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    }
    // The player: an arrow at the centre, turned by facing relative to view.
    ctx.rotate(m.playerHeading - m.cameraHeading - Math.PI / 2);
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#16324a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(18, 0); ctx.lineTo(-10, 11); ctx.lineTo(-5, 0); ctx.lineTo(-10, -11);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
    // Rim and north mark.
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(201,160,70,0.85)";
    ctx.beginPath();
    ctx.arc(c, c, SIZE - 6, 0, Math.PI * 2);
    ctx.stroke();
    const north = -Math.PI / 2 - m.cameraHeading - Math.PI / 2;
    ctx.fillStyle = "#f6e3b4";
    ctx.font = "bold 22px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("N", c + Math.cos(north) * (SIZE - 20), c + Math.sin(north) * (SIZE - 20));
  }

  dispose(): void {
    this.canvas.remove();
  }
}

function drawLayout(ctx: CanvasRenderingContext2D, layout: SceneLayout, s: number): void {
  // Ground shaded by height.
  const step = 2;
  for (let y = 0; y < layout.height; y += step) {
    for (let x = 0; x < layout.width; x += step) {
      const h = layout.terrainHeight(x + 1, y + 1);
      const blocked = layout.isBoundary(x + 1, y + 1);
      const v = Math.max(0, Math.min(1, (h + 2) / 12));
      ctx.fillStyle = blocked ? `rgb(${70 + v * 40},${66 + v * 34},${46 + v * 20})` : `rgb(${110 + v * 50},${112 + v * 40},${62 + v * 20})`;
      ctx.fillRect(x * s, y * s, step * s + 1, step * s + 1);
    }
  }
  for (const f of layout.fields ?? []) {
    ctx.fillStyle = "#b99a4a";
    ctx.fillRect(f.x * s, f.y * s, f.width * s, f.height * s);
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const path of layout.paths) {
    ctx.strokeStyle = "#c9a874";
    ctx.lineWidth = path.width * s;
    ctx.beginPath();
    path.points.forEach((p, i) => (i ? ctx.lineTo(p.x * s, p.y * s) : ctx.moveTo(p.x * s, p.y * s)));
    ctx.stroke();
  }
  for (const plaza of layout.plazas) {
    ctx.fillStyle = plaza.surface === "cobble" ? "#a89878" : "#bfa57a";
    ctx.beginPath();
    ctx.arc(plaza.x * s, plaza.y * s, plaza.radius * s, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const b of layout.buildings) {
    ctx.fillStyle = b.style === "ruin" ? "#6e6250" : b.style === "hall" ? "#8a5a2a" : "#7a5630";
    ctx.strokeStyle = "#2a1c10";
    ctx.lineWidth = s * 0.4;
    ctx.beginPath();
    ctx.arc(b.x * s, b.y * s, b.radius * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  for (const p of layout.props) {
    if (p.kind !== "acacia" && p.kind !== "boulder") continue;
    ctx.fillStyle = p.kind === "acacia" ? "rgba(48,82,34,0.85)" : "#5c5546";
    ctx.beginPath();
    ctx.arc(p.x * s, p.y * s, (p.kind === "acacia" ? 2.6 : 1.4) * (p.scale ?? 1) * s, 0, Math.PI * 2);
    ctx.fill();
  }
}
