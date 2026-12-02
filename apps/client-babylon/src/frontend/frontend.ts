import type { AbstractEngine } from "@babylonjs/core";
import { DEFAULT_APPEARANCE, type Appearance } from "../../../../shared/appearance";
import { CHARACTER_NAME_MAX, characterNameProblem, MAX_CHARACTERS_PER_ACCOUNT, type CharacterSummary } from "../../../../shared/characterRecords";
import { Account, AccountError, whereabouts } from "../account";
import { normaliseAppearance, OPTION_TABS, randomAppearance, randomName, type OptionGroup } from "./appearanceOptions";
import { PreviewStage, type PreviewPose } from "./previewStage";

// What the player chose: a saved character to play, or (without a server)
// an unsaved wander through the village.
export type Selection = { account: Account; character: CharacterSummary } | { offline: true; appearance: Appearance };

type Screen = "title" | "select" | "create";

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const POSES: { pose: PreviewPose; label: string }[] = [
  { pose: "idle", label: "Stand" },
  { pose: "walk", label: "Walk" },
  { pose: "attack", label: "Strike" },
  { pose: "talk", label: "Speak" },
];

// The menus before entering the world: title, character selection and
// character creation, over a live 3D preview of the character.
export class Frontend {
  private screen: Screen = "title";
  private account?: Account;
  private characters: CharacterSummary[] = [];
  private selected?: string;
  private draft: Appearance = { ...DEFAULT_APPEARANCE };
  private draftName = "";
  private tab = OPTION_TABS[0].id;
  private pose: PreviewPose = "idle";
  private problem = "";
  private busy = false;
  private finish!: (selection: Selection) => void;

  private constructor(private readonly stage: PreviewStage, private readonly root: HTMLElement) {}

  // Runs the menus until the player enters the world.
  static async run(engine: AbstractEngine, canvas: HTMLCanvasElement, root: HTMLElement, onReady: () => void): Promise<Selection> {
    const stage = await PreviewStage.create(engine, canvas);
    const frontend = new Frontend(stage, root);
    engine.runRenderLoop(() => stage.render());
    onReady();
    const selection = await new Promise<Selection>((resolve) => {
      frontend.finish = resolve;
      frontend.bind();
      frontend.go("title");
      void frontend.connect();
    });
    engine.stopRenderLoop();
    stage.dispose();
    root.innerHTML = "";
    root.classList.add("hidden");
    return selection;
  }

  private async connect(): Promise<void> {
    try {
      this.account = await Account.signIn();
      this.characters = await this.account.characters();
      this.selected = [...this.characters].sort((a, b) => (b.lastPlayedAt ?? "").localeCompare(a.lastPlayedAt ?? ""))[0]?.id;
      this.problem = "";
    } catch (error) {
      this.problem = error instanceof Error ? error.message : String(error);
    }
    this.render();
  }

  private go(screen: Screen): void {
    this.screen = screen;
    // The title screen keeps showing a connection problem; others start clean.
    if (screen !== "title") this.problem = "";
    if (screen === "create") {
      this.draft = { ...DEFAULT_APPEARANCE };
      this.draftName = "";
      this.tab = OPTION_TABS[0].id;
    }
    this.pose = "idle";
    this.stage.setPose("idle");
    this.stage.zoomTo(0);
    this.stage.faceFront();
    this.render();
  }

  private get current(): CharacterSummary | undefined {
    return this.characters.find((c) => c.id === this.selected);
  }

  private render(): void {
    const { screen } = this;
    this.stage.setTurntable(screen === "title");
    this.stage.frame(screen);
    if (screen === "title") this.stage.show(this.current?.appearance ?? DEFAULT_APPEARANCE);
    if (screen === "select") this.stage.show(this.current?.appearance);
    if (screen === "create") this.stage.show(this.draft);
    this.root.className = `menu menu-${screen}`;
    this.root.innerHTML = screen === "title" ? this.titleHtml() : screen === "select" ? this.selectHtml() : this.createHtml();
  }

  // --- Screens

  private titleHtml(): string {
    const ready = !!this.account;
    return `
      <div class="menu-title-block">
        <div class="menu-emblem" aria-hidden="true"></div>
        <h1 class="menu-logo">ASHENWEAVE</h1>
        <div class="menu-tagline">The Highland Kingdoms</div>
      </div>
      <nav class="menu-actions">
        <button class="menu-button primary" data-action="enter" ${ready ? "" : "disabled"}>${ready ? "Enter the Realm" : this.problem ? "Realm unreachable" : "Reaching the realm…"}</button>
        ${this.problem ? `<button class="menu-button" data-action="retry">Try again</button><button class="menu-button" data-action="offline">Wander offline</button>` : ""}
      </nav>
      ${this.problem ? `<div class="menu-problem">${escape(this.problem)}</div>` : ""}
      <div class="menu-footer">Development build · guest identity stored in this browser</div>`;
  }

  private selectHtml(): string {
    const current = this.current;
    const cards = this.characters.map((c) => `
      <button class="char-card ${c.id === this.selected ? "selected" : ""}" data-select="${escape(c.id)}">
        <span class="char-card-name">${escape(c.name)}</span>
        <span class="char-card-place">${escape(whereabouts(c))}</span>
        <span class="char-card-meta">${c.discoveries.length} place${c.discoveries.length === 1 ? "" : "s"} discovered</span>
      </button>`).join("");
    const empty = `<div class="char-empty">No one has taken up the journey yet.<br>Create your first character.</div>`;
    const canCreate = this.characters.length < MAX_CHARACTERS_PER_ACCOUNT;
    return `
      <aside class="panel panel-left">
        <h2 class="panel-title">Characters</h2>
        <div class="char-list">${this.characters.length ? cards : empty}</div>
        <button class="menu-button wide" data-action="new" ${canCreate ? "" : "disabled"}>${canCreate ? "Create new character" : `Limit of ${MAX_CHARACTERS_PER_ACCOUNT} reached`}</button>
        <button class="menu-link" data-action="title">Back</button>
      </aside>
      ${current ? `
      <section class="char-hero">
        <div class="char-hero-name">${escape(current.name)}</div>
        <div class="char-hero-place">${escape(whereabouts(current))}</div>
        ${this.posesHtml()}
        <button class="menu-button primary large" data-action="play" ${this.busy ? "disabled" : ""}>Enter World</button>
        <button class="menu-link danger" data-action="delete">Delete character</button>
      </section>
      <aside class="panel panel-right panel-compact">
        <h3 class="panel-subtitle">Discovered</h3>
        ${current.discoveries.length ? `<ul class="discoveries">${current.discoveries.map((d) => `<li><span class="disc-kind">${d.kind}</span>${escape(d.name)}</li>`).join("")}</ul>` : `<div class="muted">Nothing yet.</div>`}
      </aside>` : ""}
      ${this.problem ? `<div class="menu-problem bottom">${escape(this.problem)}</div>` : ""}
      <div class="menu-hint">Drag to turn · Wheel to look closer</div>`;
  }

  private createHtml(): string {
    const tab = OPTION_TABS.find((t) => t.id === this.tab) ?? OPTION_TABS[0];
    const nameProblem = this.draftName ? characterNameProblem(this.draftName) : undefined;
    return `
      <aside class="panel panel-left creator">
        <h2 class="panel-title">Create Character</h2>
        <div class="tabs" role="tablist">${OPTION_TABS.map((t) => `<button class="tab ${t.id === tab.id ? "on" : ""}" data-tab="${t.id}" role="tab">${t.title}</button>`).join("")}</div>
        <div class="groups">${tab.groups.map((g) => this.groupHtml(g)).join("")}</div>
        <div class="creator-tools">
          <button class="menu-link" data-action="randomise">Randomise appearance</button>
        </div>
        <button class="menu-link" data-action="cancel">Cancel</button>
      </aside>
      <section class="char-hero creator-hero">
        ${this.posesHtml()}
        <div class="zoom-buttons"><button class="chip" data-zoom="0">Full figure</button><button class="chip" data-zoom="1">Face</button></div>
      </section>
      <aside class="panel panel-right name-panel">
        <h3 class="panel-subtitle">Name</h3>
        <div class="name-row">
          <input class="name-input" data-field="name" maxlength="${CHARACTER_NAME_MAX + 4}" placeholder="Your name in the Highlands" value="${escape(this.draftName)}" autocomplete="off" spellcheck="false" />
          <button class="dice" data-action="name-idea" title="Suggest a name" aria-label="Suggest a name">⚄</button>
        </div>
        <div class="name-problem ${nameProblem || this.problem ? "" : "hidden"}">${escape(nameProblem ?? this.problem)}</div>
        <div class="muted small">Letters from any script, up to ${CHARACTER_NAME_MAX}. Names are unique across the realm.</div>
        <button class="menu-button primary large" data-action="create" ${!this.draftName || nameProblem || this.busy ? "disabled" : ""}>${this.busy ? "Creating…" : "Begin the Journey"}</button>
      </aside>`;
  }

  private groupHtml(group: OptionGroup): string {
    const a = this.draft;
    if ("when" in group && group.when && !group.when(a)) return "";
    if (group.kind === "choice") {
      return `<div class="group"><div class="group-title">${group.title}</div><div class="choices">${group.choices.map((c) => `
        <button class="choice ${a[group.key] === c.value ? "on" : ""}" data-set="${group.key}" data-value="${c.value}">
          <span>${c.label}</span>${c.note ? `<small>${c.note}</small>` : ""}
        </button>`).join("")}</div></div>`;
    }
    if (group.kind === "swatch") {
      const chosen = group.swatches.find((s) => s.value === a[group.key]);
      return `<div class="group"><div class="group-title">${group.title}<span class="group-value">${chosen?.label ?? ""}</span></div><div class="swatches">${group.swatches.map((s) => `
        <button class="swatch ${a[group.key] === s.value ? "on" : ""}" style="--swatch:${s.colour}" data-set="${group.key}" data-value="${s.value}" title="${s.label}" aria-label="${s.label}"></button>`).join("")}</div></div>`;
    }
    return `<div class="group"><div class="group-title">${group.title}</div>
      <button class="choice toggle ${a.beard ? "on" : ""}" data-toggle="${group.key}"><span>${group.label}</span><small>${a.beard ? "On" : "Off"}</small></button></div>`;
  }

  private posesHtml(): string {
    return `<div class="poses">${POSES.map((p) => `<button class="chip ${this.pose === p.pose ? "on" : ""}" data-pose="${p.pose}">${p.label}</button>`).join("")}</div>`;
  }

  // --- Input

  private bind(): void {
    this.root.addEventListener("click", (event) => {
      const target = (event.target as HTMLElement).closest("button") as HTMLButtonElement | null;
      if (!target || target.disabled) return;
      const d = target.dataset;
      if (d.select) { this.selected = d.select; this.render(); }
      if (d.tab) { this.tab = d.tab; this.render(); }
      if (d.pose) { this.pose = d.pose as PreviewPose; this.stage.setPose(this.pose); this.render(); }
      if (d.zoom) this.stage.zoomTo(Number(d.zoom));
      if (d.set) {
        const key = d.set as keyof Appearance;
        const value = key === "skinTone" ? Number(d.value) : d.value;
        this.draft = normaliseAppearance({ ...this.draft, [key]: value } as Appearance);
        this.render();
      }
      if (d.toggle === "beard") { this.draft = { ...this.draft, beard: !this.draft.beard }; this.render(); }
      if (d.action) void this.action(d.action);
    });
    this.root.addEventListener("input", (event) => {
      const input = event.target as HTMLInputElement;
      if (input.dataset.field !== "name") return;
      this.draftName = input.value;
      this.problem = "";
      // Update only the parts that depend on the name, keeping focus.
      const problem = this.draftName ? characterNameProblem(this.draftName) : undefined;
      const box = this.root.querySelector(".name-problem")!;
      box.textContent = problem ?? "";
      box.classList.toggle("hidden", !problem);
      (this.root.querySelector('[data-action="create"]') as HTMLButtonElement).disabled = !this.draftName || !!problem || this.busy;
    });
    this.root.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && (event.target as HTMLElement).dataset.field === "name") void this.action("create");
    });
  }

  private async action(action: string): Promise<void> {
    switch (action) {
      case "enter":
        this.go(this.characters.length ? "select" : "create");
        break;
      case "retry":
        this.problem = "";
        this.render();
        await this.connect();
        break;
      case "offline":
        this.finish({ offline: true, appearance: this.current?.appearance ?? DEFAULT_APPEARANCE });
        break;
      case "title":
        this.go("title");
        break;
      case "new":
        this.go("create");
        break;
      case "cancel":
        this.go(this.characters.length ? "select" : "title");
        break;
      case "randomise":
        this.draft = randomAppearance();
        this.render();
        break;
      case "name-idea":
        this.draftName = randomName();
        this.render();
        break;
      case "play":
        if (this.account && this.current) this.finish({ account: this.account, character: this.current });
        break;
      case "create":
        await this.create();
        break;
      case "delete":
        await this.confirmDelete();
        break;
    }
  }

  private async create(): Promise<void> {
    if (!this.account || this.busy || characterNameProblem(this.draftName)) return;
    this.busy = true;
    this.render();
    try {
      const created = await this.account.create({ name: this.draftName, appearance: this.draft });
      this.characters.push(created);
      this.selected = created.id;
      this.busy = false;
      this.go("select");
    } catch (error) {
      this.busy = false;
      this.problem = error instanceof AccountError ? error.message : "Could not create the character.";
      this.render();
    }
  }

  private async confirmDelete(): Promise<void> {
    const character = this.current;
    if (!character || !this.account) return;
    const typed = await this.ask(`Delete ${character.name}?`, `This can't be undone. Type <b>${escape(character.name)}</b> to confirm.`, character.name);
    if (!typed) return;
    try {
      await this.account.delete(character.id);
      this.characters = this.characters.filter((c) => c.id !== character.id);
      this.selected = this.characters[0]?.id;
      this.problem = "";
    } catch (error) {
      this.problem = error instanceof AccountError ? error.message : "Could not delete the character.";
    }
    this.render();
  }

  // A modal asking the player to type `expected`; resolves true if they did.
  private ask(title: string, html: string, expected: string): Promise<boolean> {
    return new Promise((resolve) => {
      const modal = document.createElement("div");
      modal.className = "modal-backdrop";
      modal.innerHTML = `
        <div class="modal" role="dialog" aria-modal="true">
          <h3>${escape(title)}</h3><p>${html}</p>
          <input class="name-input" autocomplete="off" spellcheck="false" />
          <div class="modal-actions"><button class="menu-button" data-answer="no">Keep</button><button class="menu-button danger" data-answer="yes" disabled>Delete</button></div>
        </div>`;
      document.body.appendChild(modal);
      const input = modal.querySelector("input")!;
      const yes = modal.querySelector('[data-answer="yes"]') as HTMLButtonElement;
      input.focus();
      input.addEventListener("input", () => (yes.disabled = input.value.trim() !== expected));
      modal.addEventListener("click", (event) => {
        const answer = (event.target as HTMLElement).closest("button")?.dataset.answer;
        if (!answer || (answer === "yes" && yes.disabled)) return;
        modal.remove();
        resolve(answer === "yes");
      });
    });
  }
}
