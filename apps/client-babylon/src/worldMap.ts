import { ATLAS, atlasLabel, atlasRoads, type AtlasPoint, type KingdomSheet } from "../../../shared/atlas";
import { KINGDOMS, LOCATIONS, type LocationDefinition, type SceneMapId } from "../../../shared/regions";

// The world map (M): the kingdom's sheet on parchment, with the places of
// the world registry, roads from the maps' exits, which places this
// character has discovered, and where they are. Places not yet discovered
// show as unexplored; landmarks only seen from afar show without roads.
export class WorldMapView {
  private readonly root: HTMLDivElement;
  private open = false;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.className = "world-map hidden";
    this.root.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest("[data-close]")) this.toggle(false);
    });
    parent.appendChild(this.root);
  }

  get isOpen(): boolean {
    return this.open;
  }

  toggle(open = !this.open): void {
    this.open = open;
    this.root.classList.toggle("hidden", !open);
  }

  // Redraws for the current state. `discovered` holds location IDs.
  render(current: SceneMapId, discovered: ReadonlySet<string>): void {
    const sheet = ATLAS.sheets.find((s) => s.places.some((p) => p.mapId === current)) ?? ATLAS.sheets[0];
    const known = (mapId: SceneMapId) => mapId === current || discovered.has(locationOf(mapId));
    this.root.innerHTML = `
      <div class="world-map-sheet" role="dialog" aria-label="World map">
        <div class="world-map-head">
          <div class="world-map-world">${ATLAS.worldName}</div>
          <h2>${KINGDOMS[sheet.kingdomId].displayName}</h2>
        </div>
        ${this.svg(sheet, current, known)}
        <div class="world-map-legend">
          <span><i class="dot here"></i>You are here</span>
          <span><i class="dot known"></i>Discovered</span>
          <span><i class="dot unknown"></i>Unexplored</span>
          <span><i class="dot landmark"></i>Seen from afar</span>
        </div>
        <button class="menu-link world-map-close" data-close>Close (M)</button>
      </div>`;
  }

  private svg(sheet: KingdomSheet, current: SceneMapId, known: (id: SceneMapId) => boolean): string {
    const P = (p: AtlasPoint) => `${p.x * 8},${p.y * 6}`;
    const at = new Map(sheet.places.map((p) => [p.mapId, p.at]));
    const outline = sheet.outline.map(P).join(" ");
    const roads = atlasRoads().filter((r) => at.has(r.from) && at.has(r.to)).map((r) => {
      const a = at.get(r.from)!, b = at.get(r.to)!;
      const mid = { x: (a.x + b.x) / 2 + (b.y - a.y) * 0.12, y: (a.y + b.y) / 2 - (b.x - a.x) * 0.12 };
      const visible = known(r.from) || known(r.to);
      return `<path class="road ${known(r.from) && known(r.to) ? "" : "faint"}" d="M${P(a)} Q${P(mid)} ${P(b)}" ${visible ? "" : 'style="display:none"'}/>`;
    }).join("");
    const places = sheet.places.map((p) => {
      const label = atlasLabel(p.mapId);
      const isKnown = known(p.mapId);
      const here = p.mapId === current;
      const [x, y] = P(p.at).split(",").map(Number);
      return `<g class="place ${here ? "here" : isKnown ? "known" : "unknown"}">
        ${here ? `<circle class="pulse" cx="${x}" cy="${y}" r="16"/>` : ""}
        <circle cx="${x}" cy="${y}" r="8"/>
        <text x="${x}" y="${y - 16}">${isKnown ? escape(label.name) : "Unexplored"}</text>
        ${isKnown ? `<text class="sub" x="${x}" y="${y + 26}">${escape(label.region)}</text>` : ""}
      </g>`;
    }).join("");
    const landmarks = sheet.landmarks.map((l) => {
      const [x, y] = P(l.at).split(",").map(Number);
      return `<g class="landmark"><title>${escape(l.note)}</title>
        <path d="M${x - 9},${y + 9} L${x - 6},${y - 12} L${x + 6},${y - 12} L${x + 9},${y + 9} Z"/>
        <text x="${x}" y="${y - 20}">${escape(l.name)}</text>
        <text class="sub" x="${x}" y="${y + 24}">${escape(l.note.split(".")[0])}</text></g>`;
    }).join("");
    return `<svg class="world-map-art" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid meet">
      <defs>
        <filter id="rough"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="6"/></filter>
      </defs>
      <polygon class="land" points="${outline}" filter="url(#rough)"/>
      ${hills(sheet)}
      ${roads}${landmarks}${places}
      <g class="compass" transform="translate(720,520)"><path d="M0,-34 L7,0 L0,34 L-7,0 Z"/><text y="-40">N</text></g>
    </svg>`;
  }
}

// Hill marks scattered inside the outline, for the parchment look.
function hills(sheet: KingdomSheet): string {
  const marks: string[] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 38; i++) {
    const x = 18 + rnd() * 66, y = 16 + rnd() * 66;
    if (sheet.places.some((p) => Math.hypot(p.at.x - x, p.at.y - y) < 9)) continue;
    marks.push(`<path class="hill" d="M${x * 8 - 10},${y * 6 + 4} Q${x * 8},${y * 6 - 10} ${x * 8 + 10},${y * 6 + 4}"/>`);
  }
  return marks.join("");
}

function locationOf(mapId: string): string {
  return (Object.values(LOCATIONS) as LocationDefinition[]).find((l) => l.mapId === mapId && !l.area)?.id ?? mapId;
}

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
