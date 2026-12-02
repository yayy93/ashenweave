import { Matrix, Vector3, type Camera, type Scene } from "@babylonjs/core";

type Label = { element: HTMLDivElement; anchor: () => Vector3 | undefined };

// HTML overlay: title and status, name labels over characters, the
// interaction prompt and the dialogue panel.
export type InventoryView = {
  level: number;
  coins: number;
  items: { id: string; name: string; description: string; kind: string; count: number; worn: boolean }[];
};

// A reply the player can choose in a conversation (already translated).
export type DialogueChoiceView = { id: string; text: string; ends?: boolean };

export class Hud {
  private readonly status: HTMLDivElement;
  private readonly prompt: HTMLDivElement;
  private readonly dialogue: HTMLDivElement;
  private readonly labels = new Map<string, Label>();
  private readonly toasts: HTMLDivElement;
  private readonly menu: HTMLDivElement;
  private dialogueLines: string[] = [];
  private dialogueIndex = 0;
  private dialogueOffer?: { questId: string; title: string };
  private dialogueChoices: DialogueChoiceView[] = [];
  // Called with a choice's ID when the player picks it.
  onChoice?: (choice: DialogueChoiceView) => void;
  private readonly tracker: HTMLDivElement;
  private floatCounter = 0;

  constructor(private readonly root: HTMLElement) {
    root.innerHTML = `
      <div class="hud-title"><div class="hud-name">ASHENWEAVE</div><div class="hud-sub">The Highland Kingdoms</div><div class="hud-status"></div><div class="hud-unsaved hidden">Unsaved preset character: progress lasts only this session. Create a character from the main menu to keep it.</div></div>
      <div class="hud-help">WASD move · Drag to turn · Space attack · Shift dodge · Q guard · E interact · I pack · M map · P party · Esc menu</div>
      <div class="hud-prompt hidden"></div>
      <div class="hud-dialogue hidden"><div class="hud-dialogue-title"></div><div class="hud-dialogue-text"></div><div class="hud-dialogue-choices hidden"></div><div class="hud-dialogue-hint">E — continue · Esc — close</div></div>
      <div class="hud-labels"></div>
      <div class="hud-toasts"></div>
      <div class="hud-tracker hidden"></div>
      <div class="hud-boss hidden"><div class="hud-boss-name"></div><div class="hud-boss-bar"><div></div></div></div>
      <div class="hud-party hidden"></div>
      <div class="hud-health"><div class="hud-health-fill"></div><div class="hud-health-text"></div></div>
      <div class="hud-stamina" title="Stamina"><div class="hud-stamina-fill"></div></div>
      <div class="hud-fallen hidden"><div class="hud-fallen-title">You have fallen</div><div class="hud-fallen-sub">You will rise again in a moment…</div></div>
      <div class="hud-menu hidden" role="dialog" aria-label="Menu">
        <div class="hud-menu-title">Paused</div>
        <button class="menu-button" data-menu="resume">Resume</button>
        <button class="menu-button" data-menu="characters">Character selection</button>
      </div>`;
    this.status = root.querySelector(".hud-status")!;
    this.prompt = root.querySelector(".hud-prompt")!;
    this.dialogue = root.querySelector(".hud-dialogue")!;
    this.toasts = root.querySelector(".hud-toasts")!;
    this.tracker = root.querySelector(".hud-tracker")!;
    this.menu = root.querySelector(".hud-menu")!;
    this.menu.addEventListener("click", (event) => {
      const choice = (event.target as HTMLElement).closest("button")?.dataset.menu;
      if (choice === "resume") this.toggleMenu(false);
      // Leaving the world: reloading returns to the menus (and the server
      // saves the character as the connection closes).
      if (choice === "characters") window.location.href = window.location.pathname;
    });
  }

  // Shows whose story this is and where, under the game title.
  setIdentity(name: string | undefined, place: string): void {
    this.root.querySelector(".hud-sub")!.textContent = name ? `${name} · ${place}` : place;
  }

  // A notice with a button (e.g. a party invitation); the button acts once.
  offer(text: string, label: string, act: () => void): void {
    const element = document.createElement("div");
    element.className = "hud-toast hud-offer";
    const words = document.createElement("span");
    words.textContent = text;
    const button = document.createElement("button");
    button.className = "menu-button";
    button.textContent = label;
    button.addEventListener("click", () => {
      act();
      element.remove();
    });
    element.append(words, button);
    this.toasts.appendChild(element);
    setTimeout(() => element.remove(), 30_000);
  }

  // A boss's health across the top of the screen (undefined hides it).
  setBoss(boss: { name: string; fraction: number } | undefined): void {
    const el = this.root.querySelector(".hud-boss") as HTMLDivElement;
    el.classList.toggle("hidden", !boss);
    if (!boss) return;
    const name = el.querySelector(".hud-boss-name")!;
    if (name.textContent !== boss.name) name.textContent = boss.name;
    (el.querySelector(".hud-boss-bar > div") as HTMLDivElement).style.width = `${Math.max(0, boss.fraction) * 100}%`;
  }

  // The party: its members, and (when the panel is open) players nearby to
  // invite. Names are text only.
  setParty(
    party: { leader: string; members: { identity: string; name: string; mapId: string }[] } | undefined,
    nearby: { id: string; name: string }[] | undefined,
    act: { invite(sessionId: string): void; leave(): void; close(): void },
  ): void {
    const el = this.root.querySelector(".hud-party") as HTMLDivElement;
    el.replaceChildren();
    el.classList.toggle("hidden", !party && !nearby);
    const heading = (text: string) => {
      const h = document.createElement("div");
      h.className = "hud-party-title";
      h.textContent = text;
      el.append(h);
    };
    const button = (text: string, onClick: () => void) => {
      const b = document.createElement("button");
      b.className = "chip";
      b.textContent = text;
      b.addEventListener("click", onClick);
      return b;
    };
    if (party) {
      heading("Party");
      for (const m of party.members) {
        const row = document.createElement("div");
        row.className = "hud-party-member";
        row.textContent = `${m.identity === party.leader ? "◆ " : ""}${m.name}`;
        el.append(row);
      }
      el.append(button("Leave party", act.leave));
    }
    if (nearby) {
      heading("Players nearby");
      if (nearby.length === 0) {
        const none = document.createElement("div");
        none.className = "muted small";
        none.textContent = "No one else is here.";
        el.append(none);
      }
      for (const p of nearby) {
        const row = document.createElement("div");
        row.className = "hud-party-member";
        row.append(document.createTextNode(p.name + " "), button("Invite", () => act.invite(p.id)));
        el.append(row);
      }
      el.append(button("Close (P)", act.close));
    }
  }

  // Marks a session whose progress won't be saved (preset or offline play).
  setUnsaved(unsaved: boolean): void {
    this.root.querySelector(".hud-unsaved")!.classList.toggle("hidden", !unsaved);
  }

  // A brief notice, e.g. a discovery.
  toast(text: string, kind: "discovery" | "problem" = "discovery"): void {
    const element = document.createElement("div");
    element.className = `hud-toast hud-toast-${kind}`;
    element.textContent = text;
    this.toasts.appendChild(element);
    setTimeout(() => element.classList.add("leaving"), 4200);
    setTimeout(() => element.remove(), 5000);
  }

  toggleMenu(open = this.menu.classList.contains("hidden")): void {
    this.menu.classList.toggle("hidden", !open);
  }

  get menuOpen(): boolean {
    return !this.menu.classList.contains("hidden");
  }

  setStatus(text: string): void {
    this.status.textContent = text;
  }

  // `road`: a travel prompt (walk on), not something to press E for.
  showPrompt(text: string | undefined, kind: "key" | "road" = "key"): void {
    this.prompt.classList.toggle("hidden", !text || this.dialogueOpen);
    if (!text) return;
    const html = kind === "road" ? `<span class="road">➜</span> ${text}` : `<span class="key">E</span> ${text}`;
    if (this.prompt.innerHTML !== html) this.prompt.innerHTML = html;
  }

  get dialogueOpen(): boolean {
    return !this.dialogue.classList.contains("hidden");
  }

  // A conversation, line by line. With an offer, the last line asks the
  // player to accept a quest.
  // With choices, they're offered after the last line (click, or 1-9).
  openDialogue(title: string, lines: string[], offer?: { questId: string; title: string }, choices: DialogueChoiceView[] = []): void {
    this.dialogueLines = lines;
    this.dialogueIndex = 0;
    this.dialogueOffer = offer;
    this.dialogueChoices = choices;
    this.dialogue.querySelector(".hud-dialogue-title")!.textContent = title;
    this.dialogue.classList.remove("hidden");
    this.prompt.classList.add("hidden");
    this.renderLine();
  }

  // E pressed: the next line, or at the end, close (returning the offered
  // quest's ID if there was one: the player accepted it).
  advanceDialogue(): { open: boolean; accepted?: string } {
    // At the choices, E takes the first.
    if (this.dialogueIndex >= this.dialogueLines.length - 1 && this.dialogueChoices.length) {
      this.choose(0);
      return { open: this.dialogueOpen };
    }
    if (this.dialogueIndex >= this.dialogueLines.length - 1) {
      const accepted = this.dialogueOffer?.questId;
      this.closeDialogue();
      return { open: false, accepted };
    }
    this.dialogueIndex++;
    this.renderLine();
    return { open: true };
  }

  closeDialogue(): void {
    this.dialogue.classList.add("hidden");
    this.dialogueOffer = undefined;
    this.dialogueChoices = [];
  }

  // Picks the n-th choice on show (number keys, clicks). False if there's
  // no such choice right now.
  choose(n: number): boolean {
    if (this.dialogueIndex < this.dialogueLines.length - 1) return false;
    const choice = this.dialogueChoices[n];
    if (!choice) return false;
    this.dialogueChoices = [];
    this.onChoice?.(choice);
    if (choice.ends) this.closeDialogue();
    else this.renderLine(); // (waiting for the reply: choices cleared)
    return true;
  }

  // The quest tracker: each quest in progress with its current objective,
  // and the character's coins.
  setQuestLog(log: { quests: { title: string; status: string; objective: string }[]; coins: number; xp: number; level?: number }): void {
    const active = log.quests.filter((q) => q.status === "active");
    this.tracker.classList.toggle("hidden", active.length === 0 && log.coins === 0);
    this.tracker.replaceChildren();
    for (const quest of active) {
      const entry = document.createElement("div");
      entry.className = "hud-quest";
      const title = document.createElement("div");
      title.className = "hud-quest-title";
      title.textContent = quest.title;
      const objective = document.createElement("div");
      objective.className = "hud-quest-objective";
      objective.textContent = quest.objective;
      entry.append(title, objective);
      this.tracker.append(entry);
    }
    const purse = document.createElement("div");
    purse.className = "hud-purse";
    purse.textContent = `Level ${log.level ?? 1} · ${log.coins} coins · ${log.xp} xp`;
    this.tracker.append(purse);
  }

  // The inventory panel (I): what the character carries and wears, with
  // Use / Wear / Remove buttons.
  setInventory(view: InventoryView, actions: { use(id: string): void; wear(id: string | null): void }): void {
    let panel = this.root.querySelector<HTMLDivElement>(".hud-inventory");
    if (!panel) {
      panel = document.createElement("div");
      panel.className = "hud-inventory hidden";
      this.root.append(panel);
    }
    const title = document.createElement("div");
    title.className = "hud-inventory-title";
    title.textContent = `Pack · Level ${view.level} · ${view.coins} coins`;
    const rows = view.items.map((item) => {
      const row = document.createElement("div");
      row.className = "hud-inventory-row";
      const text = document.createElement("div");
      text.innerHTML = `<div class="hud-inventory-name"></div><div class="hud-inventory-desc"></div>`;
      text.querySelector(".hud-inventory-name")!.textContent = `${item.name}${item.count > 1 ? ` ×${item.count}` : ""}${item.worn ? " (worn)" : ""}`;
      text.querySelector(".hud-inventory-desc")!.textContent = item.description;
      row.append(text);
      const button = (label: string, act: () => void) => {
        const b = document.createElement("button");
        b.className = "hud-inventory-button";
        b.textContent = label;
        b.addEventListener("click", act);
        row.append(b);
      };
      if (item.kind === "consumable") button("Use", () => actions.use(item.id));
      if (item.kind === "charm") button(item.worn ? "Remove" : "Wear", () => actions.wear(item.worn ? null : item.id));
      return row;
    });
    const empty = document.createElement("div");
    empty.className = "hud-inventory-desc";
    empty.textContent = "Nothing yet. Hyenas drop hides; Biftu sells salves.";
    const hint = document.createElement("div");
    hint.className = "hud-dialogue-hint";
    hint.textContent = "I — close · H — use a salve";
    panel.replaceChildren(title, ...(rows.length ? rows : [empty]), hint);
  }

  toggleInventory(open?: boolean): void {
    this.root.querySelector(".hud-inventory")?.classList.toggle("hidden", open === undefined ? undefined : !open);
  }

  get inventoryOpen(): boolean {
    const panel = this.root.querySelector(".hud-inventory");
    return !!panel && !panel.classList.contains("hidden");
  }

  // The local player's health, and the "fallen" notice while defeated.
  setHealth(hp: number, maxHp: number, dead: boolean): void {
    const fraction = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 1;
    (this.root.querySelector(".hud-health-fill") as HTMLDivElement).style.width = `${fraction * 100}%`;
    this.root.querySelector(".hud-health-text")!.textContent = `${Math.ceil(hp)} / ${maxHp}`;
    this.root.querySelector(".hud-health")!.classList.toggle("low", fraction < 0.3);
    this.root.querySelector(".hud-fallen")!.classList.toggle("hidden", !dead);
  }

  // The stamina bar under the health bar (dodging and blocking spend it).
  setStamina(fraction: number): void {
    const f = Math.max(0, Math.min(1, fraction));
    (this.root.querySelector(".hud-stamina-fill") as HTMLDivElement).style.width = `${f * 100}%`;
    this.root.querySelector(".hud-stamina")!.classList.toggle("full", f >= 0.999);
  }

  // A health bar under a label (enemies).
  setLabelHealth(id: string, fraction: number): void {
    const label = this.labels.get(id);
    if (!label) return;
    let bar = label.element.querySelector(".hud-label-bar") as HTMLDivElement | null;
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "hud-label-bar";
      bar.append(document.createElement("div"));
      label.element.append(bar);
    }
    (bar.firstChild as HTMLDivElement).style.width = `${Math.max(0, Math.min(1, fraction)) * 100}%`;
    bar.classList.toggle("hidden", fraction >= 1 || fraction <= 0);
  }

  // A number that rises and fades over a point in the world (damage).
  floatText(at: Vector3, text: string, kind: "damage" | "hurt"): void {
    const id = `float-${this.floatCounter++}`;
    const start = performance.now();
    const origin = at.clone();
    this.addLabel(id, text, () => origin.add(new Vector3(0, (performance.now() - start) / 900, 0)), kind);
    setTimeout(() => this.removeLabel(id), 900);
  }

  addLabel(id: string, text: string, anchor: () => Vector3 | undefined, kind: "player" | "self" | "npc" | "quest" | "enemy" | "damage" | "hurt" = "player"): void {
    this.removeLabel(id);
    const element = document.createElement("div");
    element.className = `hud-label hud-label-${kind}`;
    // Names come from other players: text only, never markup.
    if (kind === "quest") element.innerHTML = `<span class="quest-mark">!</span>`;
    element.append(document.createTextNode(text));
    this.root.querySelector(".hud-labels")!.appendChild(element);
    this.labels.set(id, { element, anchor });
  }

  removeLabel(id: string): void {
    this.labels.get(id)?.element.remove();
    this.labels.delete(id);
  }

  // Keeps labels over their characters. Call once per frame.
  updateLabels(scene: Scene, camera: Camera): void {
    const engine = scene.getEngine();
    const width = engine.getRenderWidth();
    const height = engine.getRenderHeight();
    const scaleX = this.root.clientWidth / width;
    const scaleY = this.root.clientHeight / height;
    const transform = scene.getTransformMatrix();
    const viewport = camera.viewport.toGlobal(width, height);
    for (const { element, anchor } of this.labels.values()) {
      const p = anchor();
      if (!p) { element.style.display = "none"; continue; }
      const screen = Vector3.Project(p, Matrix.IdentityReadOnly, transform, viewport);
      const visible = screen.z > 0 && screen.z < 1;
      element.style.display = visible ? "block" : "none";
      if (visible) element.style.transform = `translate(${screen.x * scaleX}px, ${screen.y * scaleY}px) translate(-50%, -100%)`;
    }
  }

  private renderLine(): void {
    this.dialogue.querySelector(".hud-dialogue-text")!.textContent = this.dialogueLines[this.dialogueIndex];
    const last = this.dialogueIndex >= this.dialogueLines.length - 1;
    const list = this.dialogue.querySelector<HTMLDivElement>(".hud-dialogue-choices")!;
    const choosing = last && this.dialogueChoices.length > 0;
    list.classList.toggle("hidden", !choosing);
    list.replaceChildren(...(choosing ? this.dialogueChoices.map((c, i) => {
      const b = document.createElement("button");
      b.className = "hud-dialogue-choice";
      b.textContent = `${i + 1}. ${c.text}`;
      b.addEventListener("click", () => this.choose(i));
      return b;
    }) : []));
    if (choosing) {
      this.dialogue.querySelector(".hud-dialogue-hint")!.textContent = "1–9 or click — reply · Esc — close";
      return;
    }
    this.dialogue.querySelector(".hud-dialogue-hint")!.textContent = last && this.dialogueOffer
      ? `E — accept “${this.dialogueOffer.title}” · Esc — not now`
      : last ? "E — close" : "E — continue · Esc — close";
  }
}
