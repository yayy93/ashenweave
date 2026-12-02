import { Color3, InstancedMesh, Mesh, MeshBuilder, PBRMaterial, Scene, StandardMaterial, Vector3, type AbstractEngine, type AbstractMesh } from "@babylonjs/core";
import { GameConnection, type ConnectionListener } from "../../../src/net/GameConnection";
import { collisionFingerprint } from "../../../shared/maps/collision";
import type { GridPoint } from "../../../shared/maps/WorldMap";
import { applyMoveInput, encodeDirection } from "../../../shared/movement";
import { weaponFor, WEAPONS, type WeaponId } from "../../../shared/weapons";
import { isAppearance, type Appearance } from "../../../shared/appearance";
import type { DialogueMessage, QuestLogMessage, QuestNotice } from "../../../shared/quests";
import { ENEMIES, STAMINA, isEnemyKind, type HitEvent, type Telegraph } from "../../../shared/combat";
import { HyenaModel, type HyenaRig } from "./characters/HyenaRig";
import { GuardianModel, type GuardianRig } from "./characters/GuardianRig";
import { buildFeatures, type BuiltFeature } from "./world/features";
import { meets, type Requirement, type StoryState } from "../../../shared/requirements";
import { SERVER_TICK_MS, type AttackRelay, type Discovered, type EnemySnapshot, type PlayerSnapshot, type TravelOrder } from "../../../shared/protocol";
import { isSceneMapId, SCENE_MAPS, sceneMap, type SceneMapId } from "../../../shared/regions";
import { SCENES } from "../../../shared/scenes";
import { buildSceneWorldMap, type SceneInteraction, type SceneLayout } from "../../../shared/scenes/sceneMap";
import type { WorldMap } from "../../../shared/maps/WorldMap";
import { FollowCamera } from "./camera";
import { playCrossing } from "./crossing";
import { itemDef } from "../../../shared/items";
import { loadStrings, t } from "./locale";
import { APPEARANCES, CharacterFactory, type CharacterRig } from "./characters/CharacterRig";
import { Coords } from "./coords";
import { readDevOptions, type DevOptions } from "./devOptions";
import { createEngine, type EngineKind } from "./engine";
import type { Selection } from "./frontend/frontend";
import { Hud } from "./hud";
import { Keyboard } from "./input";
import { buildAtmosphere, buildDistantRuin, buildFire, type Atmosphere } from "./world/atmosphere";
import { buildBuildings } from "./world/buildings";
import { buildEldersHall } from "./world/eldersHall";
import { buildExits, exitInfo, type ExitInfo } from "./world/exits";
import { Minimap } from "./minimap";
import { WorldMapView } from "./worldMap";
import { buildProps } from "./world/props";
import { buildStones, buildSurfaces } from "./world/surfaces";
import { buildTerrain } from "./world/terrain";
import { buildVegetation, type TreeMeshes } from "./world/vegetation";

export const DEFAULT_SCENE_MAP: SceneMapId = "highland-village-3d";
// A layer outside the camera's mask (0x0FFFFFFF): meshes on it only appear
// in shadow maps.
const SHADOW_ONLY_LAYER = 0x10000000;
const LABEL_HEIGHT = 2.15;

type Remote = { rig: CharacterRig; last?: Vector3; name: string; dead?: boolean };
type EnemyView = { rig: HyenaRig | GuardianRig; last?: Vector3 };

export type StartOptions = {
  canvas: HTMLCanvasElement;
  hudRoot: HTMLElement;
  onReady: () => void;
  // Reuse an engine (e.g. the menus'); otherwise one is created.
  engine?: { engine: AbstractEngine; kind: EngineKind };
  // From the menus: the saved character to play. Without one, a preset
  // character (?character=) joins unsaved, as in the prototype.
  selection?: Selection;
  // Which 3D map (default: the village, or where the saved character is).
  mapId?: SceneMapId;
  // Arriving from another map: the server's travel ticket.
  arrival?: { ticket: string; toSpawn: string; instanceKey?: string };
  // The player walked into an exit: the caller moves them to `order.toMap`.
  onTravel?: (order: TravelOrder) => void;
  // The connection is gone for good (reconnection failed): the caller
  // recovers, e.g. by rejoining where the character was saved.
  onLost?: () => void;
  // Arriving in another age: play the crossing (crossing.ts).
  crossing?: { title: string; subtitle?: string; first: boolean };
};

// The 3D map a selection should start on.
export function startingMap(selection: Selection | undefined): SceneMapId {
  const saved = selection && "character" in selection ? selection.character.mapId : undefined;
  return isSceneMapId(saved) ? saved : DEFAULT_SCENE_MAP;
}

// A network appearance, if valid.
function parseAppearance(json: string | undefined): Appearance | undefined {
  try {
    const value = json ? JSON.parse(json) : undefined;
    return isAppearance(value) ? value : undefined;
  } catch {
    return undefined;
  }
}
type Npc = { id: string; rig: CharacterRig; name: string; role: string; requires?: Requirement; visible: boolean };

// One 3D map in play: builds it, connects to its room, and runs the
// per-frame update. Game rules stay on the server and in shared/; this only
// draws and sends input. Travelling to another map replaces the Game.
export class Game implements ConnectionListener {
  private readonly layout: SceneLayout;
  private readonly world: WorldMap;
  private readonly fingerprint: string;
  private readonly keyboard = new Keyboard();
  private connection?: GameConnection;
  private connectionStatus = "Connecting…";
  private local!: CharacterRig;
  private localCharacterId = "royal-guard";
  private localAppearance = "";
  private localWeapon?: string;
  private localShield = false;
  // Stamina and guard as the server last reported; the guard the player is
  // asking for; the way they last moved (a dodge from standing goes that way).
  private localStamina = STAMINA.max;
  private wantsGuard = false;
  private dodgeCooldown = 0;
  private lastMove = { x: 0, y: 1 };
  private lastLog?: QuestLogMessage;
  private localGrid: GridPoint;
  private localRing!: Mesh;
  private lastLocal?: Vector3;
  private yaw = 0;
  private remotes = new Map<string, Remote>();
  private enemies = new Map<string, EnemyView>();
  // Loaded only on maps with enemies.
  private hyenaModel?: HyenaModel;
  private localDead = false;
  private npcs: Npc[] = [];
  private talkingTo?: Npc;
  private attackCooldown = 0;
  // Roofs fade out while the player is inside their building; roofs, walls
  // and tree crowns fade while they hide the player from the camera.
  private roofs: { mesh: AbstractMesh; walls?: AbstractMesh; frontWalls?: boolean; wallsOnly?: boolean; bands?: AbstractMesh; x: number; y: number; r: number; height: number }[] = [];
  private trees: TreeMeshes[] = [];
  private exits: ExitInfo[] = [];
  private features: BuiltFeature[] = [];
  private guardianModel?: GuardianModel;
  // This character's story as the server last reported it (quest states
  // and unlocks): decides what phased features and places they see.
  story: StoryState = { quests: new Map(), unlocks: new Set() };
  private partyPanelOpen = false;
  private onLost?: () => void;
  private leaving = false;
  private party?: { leader: string; members: { identity: string; name: string; mapId: string }[] } | null;
  private minimap!: Minimap;
  private worldMap!: WorldMapView;
  // Location IDs this character has discovered (from the server; preset
  // players: only this session).
  private readonly discoveries = new Set<string>();
  private offlineAccumulator = 0;
  private fpsTimer = 0;

  private constructor(
    private readonly engine: AbstractEngine,
    private readonly engineKind: EngineKind,
    private readonly scene: Scene,
    private readonly coords: Coords,
    private readonly camera: FollowCamera,
    private readonly hud: Hud,
    private readonly factory: CharacterFactory,
    private readonly atmosphere: Atmosphere,
    private readonly options: DevOptions,
    private readonly selection: Selection | undefined,
    readonly mapId: SceneMapId,
    private readonly arrival: StartOptions["arrival"],
    private readonly onTravel: StartOptions["onTravel"],
  ) {
    this.layout = SCENES[SCENE_MAPS[mapId].scene];
    this.world = buildSceneWorldMap(this.layout);
    this.fingerprint = collisionFingerprint(this.world.collision);
    const saved = selection && "character" in selection ? selection.character : undefined;
    const arrivalPoint = arrival && this.world.spawns[arrival.toSpawn];
    this.localGrid = arrivalPoint ? { ...arrivalPoint } : saved?.mapId === mapId ? { x: saved.x, y: saved.y } : { ...this.world.spawns.default };
  }

  static async start({ canvas, hudRoot, onReady, engine: given, selection, mapId = startingMap(selection), arrival, onTravel, onLost, crossing }: StartOptions): Promise<Game> {
    const layout = SCENES[SCENE_MAPS[mapId].scene];
    const options = readDevOptions();
    await loadStrings();
    const { engine, kind } = given ?? await createEngine(canvas, options.engine, options.renderScale);
    const scene = new Scene(engine);
    // Environment lighting computed per pixel rather than per vertex: frees
    // a shader varying, keeping normal-mapped, shadowed, fogged PBR materials
    // within WebGPU's limit of 16 (and it looks slightly better).
    scene.onNewMaterialAddedObservable.add((material) => {
      if (material instanceof PBRMaterial) material.forceIrradianceInFragment = true;
    });
    const coords = new Coords(layout);
    const camera = new FollowCamera(scene, canvas, options.legacyCamera);
    const atmosphere = buildAtmosphere(scene, camera.camera, { ssao: options.ssao, lighting: layout.lighting });
    const hud = new Hud(hudRoot);

    const terrain = buildTerrain(scene, layout);
    buildSurfaces(scene, layout);
    buildStones(scene, layout);
    // The Elder's Hall comes from its Blender model; if that can't load, the
    // code-built version stands in.
    const hallLayout = layout.buildings.find((b) => b.style === "hall");
    const hall = hallLayout && await buildEldersHall(scene, hallLayout).catch((error) => {
      console.error("Elder's Hall model unavailable; using the code-built hall:", error);
      return undefined;
    });
    const buildings = [...buildBuildings(scene, layout, hall && hallLayout ? new Set([hallLayout.id]) : new Set()), ...(hall?.meshes ?? [])];
    const [props, vegetation, factory] = await Promise.all([
      buildProps(scene, layout, coords),
      buildVegetation(scene, layout, coords),
      CharacterFactory.load(scene),
    ]);
    buildFire(scene, coords, layout);
    const exits = exitInfo(layout, layout.spawns);
    const exitMeshes = buildExits(scene, layout, coords, exits);
    const features = buildFeatures(scene, coords, layout.features ?? []);
    for (const landmark of layout.landmarks ?? []) buildDistantRuin(scene, coords, landmark.x, landmark.y);

    const casters: AbstractMesh[] = [...buildings, ...props, ...vegetation.casters, ...exitMeshes];
    for (const mesh of casters) atmosphere.shadows.addShadowCaster(mesh, false);
    for (const mesh of [terrain.near, ...buildings, ...props, ...vegetation.receivers]) {
      // Instances take this from their source mesh.
      if (!(mesh instanceof InstancedMesh)) mesh.receiveShadows = true;
    }

    const game = new Game(engine, kind, scene, coords, camera, hud, factory, atmosphere, options, selection, mapId, arrival, onTravel);
    game.onLost = onLost;
    // Enemy models are fetched only where those enemies roam.
    const kinds = new Set(layout.markers.filter((m) => m.type === "enemy-spawn").map((m) => String(m.properties.enemy)));
    if (kinds.has("hyena") || kinds.has("frayed-hyena")) game.hyenaModel = await HyenaModel.load(scene);
    if (kinds.has("watchtower-guardian")) {
      game.guardianModel = await GuardianModel.load(scene);
      // Compile the boss-fight shaders now, not at the first attack.
      const probe = MeshBuilder.CreateDisc("telegraph-probe", { radius: 0.1 }, scene);
      await game.telegraphMaterial().forceCompilationAsync(probe).catch(() => undefined);
      probe.dispose();
    }
    game.roofs = layout.buildings.flatMap((b): Game["roofs"] => {
      const mesh = scene.getMeshByName(`${b.id}-roof`);
      const walls = scene.getMeshByName(`${b.id}-walls`) ?? undefined;
      const frontWalls = !!scene.getMeshByName(`${b.id}-walls-back`);
      if (mesh) return [{ mesh, walls, frontWalls, x: b.x, y: b.y, r: b.radius - b.wall + 0.2, height: b.wallHeight + b.roofHeight * 0.5 }];
      // Roofless but tall (ruined towers, chambers): the walls fade while
      // they hide the player.
      // (A low curtain wall doesn't hide anyone: the camera sees over it.)
      if (walls && b.wallHeight > (b.style === "tower" ? 4 : 2.6)) return [{ mesh: walls, bands: scene.getMeshByName(`${b.id}-bands`) ?? undefined, wallsOnly: true, x: b.x, y: b.y, r: b.radius - b.wall + 0.2, height: b.wallHeight * 0.5 }];
      return [];
    });
    game.trees = vegetation.trees;
    // Roofs fade while the player is indoors, but their shadow must stay: a
    // faded mesh moves to the transparent pass, which shadow maps skip. Each
    // roof casts through a hidden copy instead (on a layer the camera
    // doesn't draw, so only the shadow map sees it).
    for (const roof of game.roofs) {
      const proxy = (roof.mesh as Mesh).clone(`${roof.mesh.name}-shadow`)!;
      proxy.layerMask = SHADOW_ONLY_LAYER;
      proxy.isPickable = false;
      atmosphere.shadows.removeShadowCaster(roof.mesh, false);
      atmosphere.shadows.addShadowCaster(proxy, false);
    }
    game.createNpcs();
    const saved = selection && "character" in selection ? selection.character : undefined;
    game.localCharacterId = options.characterId ?? "royal-guard";
    game.setLocalAppearance(saved?.appearance ?? (selection && "appearance" in selection ? selection.appearance : undefined) ?? APPEARANCES[game.localCharacterId] ?? APPEARANCES["royal-guard"]);
    hud.setIdentity(saved?.name, layout.displayName);
    hud.setUnsaved(!saved);
    if (options.debugCollision) game.drawCollision();
    game.exits = exits;
    game.features = features;
    game.applyPhasing();
    game.minimap = new Minimap(hudRoot, layout);
    game.worldMap = new WorldMapView(hudRoot);
    for (const d of saved?.discoveries ?? []) game.discoveries.add(d.id);
    // Arriving through an exit: face into the map, away from the way back.
    if (arrival) {
      const near = [...exits].sort((a, b) => Math.hypot(a.centre.x - game.localGrid.x, a.centre.y - game.localGrid.y) - Math.hypot(b.centre.x - game.localGrid.x, b.centre.y - game.localGrid.y))[0];
      if (near) {
        const inward = Math.atan2(game.localGrid.y - near.centre.y, game.localGrid.x - near.centre.x);
        camera.face(inward, true);
        game.yaw = Coords.yaw(Math.cos(inward), Math.sin(inward));
        game.local.root.rotation.y = game.yaw;
      }
    }
    camera.snap(game.local.position);
    hud.toast(layout.displayName, "discovery");

    await scene.whenReadyAsync();
    onReady();
    if (crossing) void playCrossing(hudRoot, { ...crossing, camera });
    engine.runRenderLoop(() => {
      game.update();
      scene.render();
    });
    const offline = options.offline || (selection !== undefined && "offline" in selection);
    if (!offline) void game.connect();
    else game.connectionStatus = "Offline";
    (window as unknown as { __ash: unknown }).__ash = game;
    return game;
  }

  // `attempt`: a saved character still held by the server from a dropped
  // connection is refused as "already in the world" for up to 20 s; retry.
  private async connect(attempt = 0): Promise<void> {
    try {
      // A traveller's ticket carries their identity; otherwise the saved
      // character (or a preset) joins.
      const saved = !this.arrival && this.selection && "character" in this.selection ? this.selection : undefined;
      this.connection = await GameConnection.connect({
        characterId: this.options.characterId,
        authToken: saved?.account.token,
        characterRecordId: saved?.character.id,
        travelTicket: this.arrival?.ticket,
        instanceKey: this.arrival?.instanceKey,
        interpolationDelayMs: this.options.interpolationDelayMs,
        map: { id: this.mapId, collision: this.world.collision, fingerprint: this.fingerprint },
      }, this);
      this.connectionStatus = "Connected";
    } catch (error) {
      console.error("Could not connect to Ashenweave:", error);
      this.connectionStatus = "Offline — multiplayer unavailable";
      // A refusal the player should read (e.g. already playing elsewhere).
      const reason = error instanceof Error ? error.message : "";
      if (/already in the world/.test(reason) && attempt < 6 && !this.leaving) {
        this.connectionStatus = "Waiting for your last session to close…";
        setTimeout(() => void this.connect(attempt + 1), 5000);
        return;
      }
      if (/already in the world|isn't yours|Sign in/.test(reason)) this.hud.toast(reason, "problem");
    }
  }

  // --- ConnectionListener

  localCharacterChanged(characterId: string): void {
    // The appearance (below) decides the look; this is its fallback.
    this.localCharacterId = characterId;
  }

  localAppearanceChanged(appearance: string): void {
    this.setLocalAppearance(parseAppearance(appearance) ?? APPEARANCES[this.localCharacterId] ?? APPEARANCES["royal-guard"]);
  }

  dialogue(message: DialogueMessage): void {
    const lines = message.lines.map((line, i) => t(message.keys?.[i], line));
    const choices = (message.choices ?? []).map((c) => ({ id: c.id, text: t(c.key, c.text), ends: c.ends }));
    this.hud.onChoice = (choice) => {
      if (message.node) this.connection?.sendDialogueChoice(message.npc, message.node, choice.id);
      if (choice.ends) this.endConversation();
    };
    this.hud.openDialogue(message.title, lines, message.offer, choices);
  }

  questLog(log: QuestLogMessage): void {
    this.hud.setQuestLog(log);
    this.lastLog = log;
    this.renderInventory();
    this.story = { quests: new Map((log.states ?? []).map((q) => [q.questId, q])), unlocks: new Set(log.unlocks ?? []) };
    this.applyPhasing();
  }

  // Shows the story features this character has reached, hides the rest.
  private applyPhasing(): void {
    for (const f of this.features) f.setVisible(meets(f.feature.requires, this.story));
    for (const npc of this.npcs) {
      npc.visible = meets(npc.requires, this.story);
      npc.rig.root.setEnabled(npc.visible);
    }
  }

  telegraph(event: Telegraph): void {
    const view = this.enemies.get(event.enemy);
    if (view && "strike" in view.rig) (view.rig as GuardianRig).strike(event.kind, event.durationMs);
    // A red mark on the ground where it will land, filling as it nears.
    const radius = event.radius;
    const mark = event.kind === "slam"
      ? MeshBuilder.CreateDisc("telegraph", { radius, tessellation: 48 }, this.scene)
      : MeshBuilder.CreateDisc("telegraph", { radius, tessellation: 48, arc: ((event.arc ?? 1) * 2) / (Math.PI * 2) }, this.scene);
    mark.rotation.x = Math.PI / 2;
    if (event.kind === "sweep") mark.rotation.y = -(event.heading ?? 0) - (event.arc ?? 1);
    mark.position = this.coords.world(event, 0.08);
    // (One material per mark so each fades on its own; cloned from the
    // shared one compiled at load, so the first mark doesn't stall.)
    const m = this.telegraphMaterial().clone("telegraph-mark");
    mark.material = m;
    mark.isPickable = false;
    const start = performance.now();
    const tick = this.scene.onBeforeRenderObservable.add(() => {
      const t = (performance.now() - start) / event.durationMs;
      m.alpha = 0.15 + 0.4 * Math.min(1, t);
      if (t >= 1.15) {
        this.scene.onBeforeRenderObservable.remove(tick);
        mark.dispose();
        m.dispose();
      }
    });
  }

  private telegraphTemplate?: StandardMaterial;

  // The red warning material for boss attacks, compiled ahead of the fight.
  private telegraphMaterial(): StandardMaterial {
    if (!this.telegraphTemplate) {
      const m = new StandardMaterial("telegraph", this.scene);
      m.emissiveColor = new Color3(1, 0.25, 0.12);
      m.disableLighting = true;
      m.alpha = 0.15;
      m.backFaceCulling = false;
      m.zOffset = -4;
      this.telegraphTemplate = m;
    }
    return this.telegraphTemplate;
  }

  partyChanged(party: unknown): void {
    this.party = party as typeof this.party;
    this.renderParty();
  }

  partyInvited(invite: { from: string; name: string }): void {
    this.hud.offer(`${invite.name} invites you to their party`, "Join", () => this.connection?.sendPartyAccept(invite.from));
  }

  connectionDropped(): void {
    // (Called again for each failed retry: tell the player once.)
    if (this.connectionStatus.startsWith("Connection lost")) return;
    this.connectionStatus = "Connection lost — reconnecting…";
    this.hud.toast("Connection lost — reconnecting…", "problem");
  }

  reconnected(): void {
    this.connectionStatus = "Connected";
    this.hud.toast("Reconnected", "discovery");
  }

  private renderParty(): void {
    const nearby = [...this.remotes.keys()].map((id) => ({ id, name: this.connection?.remoteName(id) ?? "?" }));
    this.hud.setParty(this.party ?? undefined, this.partyPanelOpen ? nearby : undefined, {
      invite: (sessionId) => this.connection?.sendPartyInvite(sessionId),
      leave: () => this.connection?.sendPartyLeave(),
      close: () => { this.partyPanelOpen = false; this.renderParty(); },
    });
  }

  questNotice(notice: QuestNotice): void {
    this.hud.toast(notice.text, "discovery");
  }

  enemyAdded(id: string, enemy: EnemySnapshot): void {
    const model = enemy.kind === "watchtower-guardian" ? this.guardianModel : this.hyenaModel;
    if (!model) return;
    const rig = model === this.hyenaModel ? this.hyenaModel.create(`enemy-${id}`, enemy.kind === "frayed-hyena") : model.create(`enemy-${id}`);
    for (const mesh of rig.meshes) this.atmosphere.shadows.addShadowCaster(mesh, false);
    rig.setPosition(this.coords.world(enemy));
    this.enemies.set(id, { rig });
    const name = isEnemyKind(enemy.kind) ? ENEMIES[enemy.kind].name : enemy.kind;
    this.hud.addLabel(`enemy-${id}`, name, () => {
      const view = this.enemies.get(id);
      return view && !view.rig.isDead ? view.rig.position.add(new Vector3(0, enemy.kind === "watchtower-guardian" ? 3.8 : 1.25, 0)) : undefined;
    }, "enemy");
  }

  enemyRemoved(id: string): void {
    this.enemies.get(id)?.rig.dispose();
    this.enemies.delete(id);
    this.hud.removeLabel(`enemy-${id}`);
  }

  localHealthChanged(hp: number, maxHp: number, dead: boolean): void {
    this.hud.setHealth(hp, maxHp, dead);
    if (dead && !this.localDead) this.local.play("death");
    if (!dead && this.localDead) this.local.stopAction();
    this.localDead = dead;
  }

  private renderInventory(): void {
    const log = this.lastLog;
    if (!log) return;
    const worn = new Set(Object.values(log.equipment ?? {}));
    this.hud.setInventory({
      level: log.level ?? 1,
      coins: log.coins,
      items: (log.items ?? []).flatMap((i) => {
        const def = itemDef(i.id);
        return def ? [{ id: i.id, name: def.name, description: def.description, kind: def.kind, count: i.count, worn: worn.has(i.id) }] : [];
      }),
    }, {
      use: (id) => this.connection?.sendUseItem(id),
      wear: (id) => this.connection?.sendEquip("charm", id),
    });
  }

  localStaminaChanged(stamina: number, guarding: boolean): void {
    this.localStamina = stamina;
    this.hud.setStamina(stamina / STAMINA.max);
    // The server lowered the guard (broken, or not allowed): stop asking.
    if (!guarding && this.wantsGuard && stamina < 1) this.wantsGuard = false;
  }

  hit(event: HitEvent): void {
    if (event.target === "enemy") {
      const view = this.enemies.get(event.id);
      view?.rig.hurt();
      if (view) this.hud.floatText(view.rig.position.add(new Vector3(0, 1.0, 0)), `${event.amount}`, "damage");
      this.hud.setLabelHealth(`enemy-${event.id}`, event.hp / (this.connection?.enemySample(event.id)?.maxHp || 1));
      return;
    }
    // A player was bitten: the biter lunges; the victim flinches.
    this.enemies.get(event.by)?.rig.bite();
    const isLocal = !this.remotes.has(event.id);
    const rig = isLocal ? this.local : this.remotes.get(event.id)?.rig;
    const above = rig?.position.add(new Vector3(0, 2.0, 0));
    if (event.outcome === "dodged") {
      if (above) this.hud.floatText(above, "Dodged", "damage");
      return;
    }
    if (rig && event.hp > 0 && event.outcome !== "blocked") rig.play("hit");
    if (above) this.hud.floatText(above, event.outcome === "blocked" ? `Blocked -${event.amount}` : `-${event.amount}`, isLocal ? "hurt" : "damage");
    if (isLocal && event.outcome === "guard-broken") {
      this.hud.toast("Guard broken!", "discovery");
      this.wantsGuard = false;
      this.local.setGuard(false);
    }
  }

  discovered(place: Discovered): void {
    this.discoveries.add(place.id);
    if (this.worldMap.isOpen) this.worldMap.render(this.mapId, this.discoveries);
    this.hud.toast(`${place.kind === "region" ? "Region discovered" : "Discovered"}: ${place.name}`, "discovery");
  }

  remotePlayerJoined(sessionId: string, player: PlayerSnapshot): void {
    const appearance = parseAppearance(player.appearance) ?? APPEARANCES[player.characterId] ?? APPEARANCES["royal-guard"];
    const rig = this.factory.create(`remote-${sessionId}`, appearance);
    this.addShadowCaster(rig);
    rig.setPosition(this.coords.world(player));
    this.remotes.set(sessionId, { rig, name: player.name });
    this.hud.addLabel(sessionId, player.name, () => this.remotes.get(sessionId)?.rig.position.add(new Vector3(0, LABEL_HEIGHT, 0)));
  }

  remotePlayerLeft(sessionId: string): void {
    this.remotes.get(sessionId)?.rig.dispose();
    this.remotes.delete(sessionId);
    this.hud.removeLabel(sessionId);
  }

  remotePlayerAttacked(sessionId: string, relay?: AttackRelay): void {
    const weapon = WEAPONS[(relay?.weapon ?? "fists") as WeaponId] ?? WEAPONS.fists;
    const yaw = relay ? Coords.yaw(Math.cos(relay.heading), Math.sin(relay.heading)) : undefined;
    this.remotes.get(sessionId)?.rig.attack(weapon.attack.clip, weapon.attack.clipSpeed, yaw);
  }

  // The direction to attack in: toward the nearest living enemy within
  // `reach` and within 70 degrees of where the character faces, else
  // straight ahead (ground-plane radians).
  private aimHeading(reach: number): number {
    const facing = Math.atan2(-Math.cos(this.yaw), Math.sin(this.yaw));
    let best: { d: number; h: number } | undefined;
    for (const id of this.enemies.keys()) {
      const s = this.connection?.enemySample(id);
      if (!s || s.mode === "dead") continue;
      const d = Math.hypot(s.x - this.localGrid.x, s.y - this.localGrid.y);
      const h = Math.atan2(s.y - this.localGrid.y, s.x - this.localGrid.x);
      const off = Math.abs(Math.atan2(Math.sin(h - facing), Math.cos(h - facing)));
      if (d <= reach && off < (70 * Math.PI) / 180 && (!best || d < best.d)) best = { d, h };
    }
    return best?.h ?? facing;
  }

  mapMismatch(): void {
    this.connectionStatus = "Map out of date — reload";
  }

  travelOrdered(order: TravelOrder): void {
    if (!isSceneMapId(order.toMap) || !this.onTravel) {
      console.warn("This client can't travel to", order.toMap);
      return;
    }
    this.leaving = true;
    this.connection?.detach();
    this.onTravel(order);
  }

  // Leaves the map: stops drawing, leaves the room, frees the scene.
  dispose(): void {
    this.leaving = true;
    this.engine.stopRenderLoop();
    this.connection?.leave();
    this.connection = undefined;
    this.camera.dispose();
    this.minimap.dispose();
    this.keyboard.dispose();
    this.scene.dispose();
  }

  disconnected(): void {
    this.connection = undefined;
    this.connectionStatus = "Disconnected";
    if (!this.leaving && this.onLost) {
      this.hud.toast("The connection was lost. Returning you to where you were…", "problem");
      setTimeout(() => this.onLost?.(), 1500);
    } else {
      this.connectionStatus = "Disconnected — reload to rejoin";
    }
  }

  // ---

  private addShadowCaster(rig: CharacterRig): void {
    for (const mesh of rig.meshes) {
      this.atmosphere.shadows.addShadowCaster(mesh, false);
      mesh.receiveShadows = true;
    }
  }

  private setLocalAppearance(appearance: Appearance): void {
    const key = JSON.stringify(appearance);
    if (this.local && key === this.localAppearance) return;
    this.localWeapon = appearance.mainHand;
    this.localShield = appearance.offHand === "round-shield";
    const yaw = this.local?.root.rotation.y ?? 0;
    this.local?.dispose();
    this.local = this.factory.create(`local-${Date.now()}`, appearance);
    this.local.root.rotation.y = yaw;
    this.localAppearance = key;
    this.addShadowCaster(this.local);
    this.local.setPosition(this.coords.world(this.localGrid));
    if (!this.localRing) {
      this.localRing = MeshBuilder.CreateTorus("local-ring", { diameter: 0.95, thickness: 0.035, tessellation: 48 }, this.scene);
      const ring = new StandardMaterial("local-ring", this.scene);
      ring.emissiveColor = new Color3(0.35, 0.75, 1);
      ring.disableLighting = true;
      ring.alpha = 0.85;
      this.localRing.material = ring;
      this.localRing.isPickable = false;
    }
  }

  private createNpcs(): void {
    for (const marker of this.layout.markers.filter((m) => m.type === "npc")) {
      const role = String(marker.properties.role ?? "");
      const name = String(marker.properties.displayName ?? marker.name);
      const rig = this.factory.create(`npc-${marker.name}`, APPEARANCES[role] ?? APPEARANCES.lore);
      rig.setPosition(this.coords.world(marker));
      // Face the plaza.
      const plaza = this.layout.plazas[0] ?? { x: marker.x, y: marker.y + 1 };
      const yaw = Coords.yaw(plaza.x - marker.x, plaza.y - marker.y);
      rig.root.rotation.y = yaw;
      rig.update(0, 0, yaw);
      this.addShadowCaster(rig);
      const npc: Npc = { id: marker.name, rig, name, role, requires: marker.properties.requires as Requirement | undefined, visible: true };
      this.npcs.push(npc);
      this.hud.addLabel(`npc-${marker.name}`, name, () => (npc.visible ? rig.position.add(new Vector3(0, LABEL_HEIGHT, 0)) : undefined), role === "quest-giver" ? "quest" : "npc");
    }
  }

  private drawCollision(): void {
    for (const shape of this.world.collision.shapes) {
      const points: Vector3[] = [];
      if (shape.kind === "circle") {
        for (let i = 0; i <= 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          points.push(this.coords.world({ x: shape.cx + Math.cos(a) * shape.r, y: shape.cy + Math.sin(a) * shape.r }, 0.08));
        }
      } else if (shape.kind === "polygon") {
        for (const p of [...shape.points, shape.points[0]]) points.push(this.coords.world(p, 0.08));
      }
      if (points.length) MeshBuilder.CreateLines("collision", { points, colors: points.map(() => new Color3(1, 0.85, 0.2).toColor4()) }, this.scene);
    }
  }

  private nearestInteraction(): SceneInteraction | undefined {
    let best: SceneInteraction | undefined;
    let bestDist = Infinity;
    for (const i of this.layout.interactions) {
      if (!meets(i.requires, this.story)) continue;
      const d = Math.hypot(i.x - this.localGrid.x, i.y - this.localGrid.y);
      if (d <= i.radius && d < bestDist) { best = i; bestDist = d; }
    }
    return best;
  }

  private update(): void {
    const dt = Math.min(0.1, this.engine.getDeltaTime() / 1000);
    const talking = this.hud.dialogueOpen;
    const keys = talking || this.hud.menuOpen || this.worldMap.isOpen || this.localDead ? { dx: 0, dy: 0 } : this.keyboard.direction();
    // Keys are relative to the camera: W along its view, D to its right.
    // Sent as a world direction (the server never sees the camera).
    const f = this.camera.groundForward;
    const right = { x: -f.y, y: f.x };
    let { dx, dy } = encodeDirection(f.x * -keys.dy + right.x * keys.dx, f.y * -keys.dy + right.y * keys.dx);
    if (dx !== 0 || dy !== 0) this.lastMove = { x: dx, y: dy };

    // Dodge (Shift): a quick dash, for stamina; from standing, the way
    // they last moved. The server decides whether it happens.
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt * 1000);
    if (this.keyboard.consume("ShiftLeft") || this.keyboard.consume("ShiftRight")) {
      if (this.connection && !talking && !this.localDead && this.dodgeCooldown === 0 && this.localStamina >= STAMINA.dodgeCost) {
        this.dodgeCooldown = STAMINA.dodgeCooldownMs;
        this.wantsGuard = false;
        this.connection.sendDodge(STAMINA.dashTicks);
        this.local.roll(Coords.yaw(this.lastMove.x, this.lastMove.y));
      }
    }
    if (this.connection?.dashing && dx === 0 && dy === 0) ({ dx, dy } = { dx: this.lastMove.x, dy: this.lastMove.y });

    // Guard (hold Q, with a shield): blows from in front do less harm.
    const guard = this.localShield && !talking && !this.localDead && this.keyboard.held("KeyQ") && !this.connection?.dashing;
    if (guard !== this.wantsGuard || (guard && !this.local.isGuarding)) {
      if (guard !== this.wantsGuard) this.connection?.sendGuard(guard);
      this.wantsGuard = guard;
      this.local.setGuard(guard);
    }

    // Local movement: predicted by GameConnection and corrected by the
    // server (offline: the same shared movement rule, locally).
    if (this.connection) {
      const predicted = this.connection.update(performance.now(), dx, dy);
      if (predicted) this.localGrid = predicted;
    } else if (this.options.offline) {
      this.offlineAccumulator += dt * 1000;
      while (this.offlineAccumulator >= SERVER_TICK_MS) {
        applyMoveInput(this.localGrid, { dx, dy }, SERVER_TICK_MS / 1000, this.world.collision);
        this.offlineAccumulator -= SERVER_TICK_MS;
      }
    }
    const position = this.coords.world(this.localGrid);
    const moved = this.lastLocal ? Vector3.Distance(position, this.lastLocal) : 0;
    const speed = dt > 0 ? moved / dt : 0;
    if (dx !== 0 || dy !== 0) this.yaw = Coords.yaw(dx, dy);
    this.lastLocal = position.clone();
    this.local.setPosition(position);
    this.local.update(dt, dx !== 0 || dy !== 0 ? Math.max(speed, 0.5) : speed, this.yaw);
    this.localRing.position.set(position.x, position.y + 0.06, position.z);

    this.attackCooldown = Math.max(0, this.attackCooldown - dt * 1000);
    if (this.keyboard.consume("Space") && !talking && !this.localDead && !this.wantsGuard && this.attackCooldown === 0) {
      const weapon = weaponFor(this.localWeapon);
      this.attackCooldown = weapon.attack.cooldownMs;
      // Aim: at the nearest enemy roughly ahead and within reach, else the
      // way the character faces. The server decides whether it hits.
      const heading = this.aimHeading(weapon.attack.range + 1.2);
      this.yaw = Coords.yaw(Math.cos(heading), Math.sin(heading));
      this.local.attack(weapon.attack.clip, weapon.attack.clipSpeed, this.yaw);
      this.connection?.sendAttack(encodeDirection(Math.cos(heading), Math.sin(heading)));
    }

    // Interaction prompt and dialogue.
    const interaction = this.nearestInteraction();
    if (this.keyboard.consume("KeyP") && !talking) {
      this.partyPanelOpen = !this.partyPanelOpen;
      this.renderParty();
    }
    if (this.keyboard.consume("KeyM") && !talking) {
      this.worldMap.render(this.mapId, this.discoveries);
      this.worldMap.toggle();
    }
    if (this.keyboard.consume("Escape")) {
      if (talking) this.endConversation();
      else if (this.worldMap.isOpen) this.worldMap.toggle(false);
      else this.hud.toggleMenu();
    }
    // The pack (I) and a quick salve (H).
    if (this.keyboard.consume("KeyI") && !talking) this.hud.toggleInventory();
    if (this.keyboard.consume("KeyH") && !talking && !this.localDead) {
      const salve = this.lastLog?.items?.find((i) => itemDef(i.id)?.kind === "consumable");
      if (salve) this.connection?.sendUseItem(salve.id);
      else this.hud.toast("No salve in your pack", "discovery");
    }
    // Replies by number.
    if (talking) for (let n = 1; n <= 9; n++) if (this.keyboard.consume(`Digit${n}`)) this.hud.choose(n - 1);
    if (this.keyboard.consume("KeyE")) {
      if (talking) {
        const { open, accepted } = this.hud.advanceDialogue();
        if (accepted) this.connection?.sendQuestAccept(accepted);
        if (!open) this.endConversation();
      } else if (interaction) {
        const npc = this.npcs.find((n) => n.id === interaction.id);
        if (this.connection) {
          // NPCs and places answer from the server, which knows the
          // player's quests (and checks they're close enough).
          this.connection.sendInteract(interaction.id);
        } else {
          this.hud.openDialogue(interaction.title, interaction.lines);
        }
        this.talkingTo = npc;
        this.talkingTo?.rig.faceTowards(position);
        this.talkingTo?.rig.talk();
      }
    }
    // Near a way out: say where it leads.
    // (Stairs into and out of private places: say so, and only close by.)
    const stairOf = (e: ExitInfo) => Boolean(sceneMap(e.exit.toMap!)?.instanced || sceneMap(this.mapId)?.instanced);
    const exit = interaction ? undefined : this.exits.find((e) => Math.hypot(e.centre.x - this.localGrid.x, e.centre.y - this.localGrid.y) < (stairOf(e) ? 4 : 10));
    const exitText = exit && (stairOf(exit) ? `${sceneMap(this.mapId)?.instanced ? "Stair up to" : "Stair down to"} ${exit.destination}` : `Road to ${exit.destination}`);
    this.hud.showPrompt(interaction?.prompt ?? exitText, exit && !interaction ? "road" : "key");
    for (const npc of this.npcs) npc.rig.update(dt, 0);

    // Remote players: smoothed positions; animation from their movement.
    for (const [sessionId, remote] of this.remotes) {
      const sample = this.connection?.remoteSample(sessionId);
      if (!sample) continue;
      const p = this.coords.world(sample);
      const delta = remote.last ? p.subtract(remote.last) : Vector3.Zero();
      const horizontal = Math.hypot(delta.x, delta.z);
      const rspeed = dt > 0 ? horizontal / dt : 0;
      const ryaw = horizontal > 0.002 ? Math.atan2(delta.x, delta.z) : undefined;
      remote.last = p.clone();
      remote.rig.setPosition(p);
      if (sample.dead !== !!remote.dead) {
        if (sample.dead) remote.rig.play("death");
        else remote.rig.stopAction();
        remote.dead = sample.dead;
      }
      remote.rig.setGuard(sample.guarding && !sample.dead);
      remote.rig.update(dt, sample.isMoving ? Math.max(rspeed, 0.5) : rspeed, ryaw);
    }

    // Enemies: smoothed positions; gait from their movement. A boss nearby
    // shows its health across the top of the screen.
    let boss: { name: string; fraction: number } | undefined;
    for (const [id, view] of this.enemies) {
      const sample = this.connection?.enemySample(id);
      if (!sample) continue;
      const p = this.coords.world(sample);
      const moved = view.last ? Math.hypot(p.x - view.last.x, p.z - view.last.z) : 0;
      view.last = p.clone();
      view.rig.setPosition(p);
      view.rig.update(dt, dt > 0 ? moved / dt : 0, sample.heading, sample.mode === "dead");
      this.hud.setLabelHealth(`enemy-${id}`, sample.hp / sample.maxHp);
      if (isEnemyKind(sample.kind) && "boss" in ENEMIES[sample.kind] && sample.mode !== "dead" && Math.hypot(sample.x - this.localGrid.x, sample.y - this.localGrid.y) < 30) {
        boss = { name: ENEMIES[sample.kind].name, fraction: sample.hp / sample.maxHp };
      }
    }
    this.hud.setBoss(boss);

    this.fadeOccluders(dt, position);

    this.camera.update(dt, position);
    this.minimap.update({
      player: this.localGrid,
      playerHeading: Math.atan2(-Math.cos(this.yaw), Math.sin(this.yaw)),
      cameraHeading: this.camera.heading,
      others: [...this.remotes.keys()].flatMap((id) => { const s = this.connection?.remoteSample(id); return s ? [s] : []; }),
      npcs: this.layout.markers.filter((m) => m.type === "npc"),
      enemies: [...this.enemies.keys()].flatMap((id) => { const s = this.connection?.enemySample(id); return s && s.mode !== "dead" ? [s] : []; }),
      exits: this.exits.map((e) => ({ at: e.centre, label: e.destination })),
    });
    this.hud.updateLabels(this.scene, this.camera.camera);
    this.fpsTimer -= dt;
    if (this.fpsTimer <= 0) {
      this.fpsTimer = 0.5;
      this.hud.setStatus(`${this.engineKind} · ${this.engine.getFps().toFixed(0)} fps · ${this.connectionStatus} · ${this.remotes.size + 1} player${this.remotes.size ? "s" : ""}`);
    }
    this.keyboard.endFrame();
  }

  // Fades whatever stands between the camera and the player.
  private fadeOccluders(dt: number, player: Vector3): void {
    const eye = this.camera.camera.position;
    const chest = player.add(new Vector3(0, 1.2, 0));
    const ray = chest.subtract(eye);
    const length = ray.length();
    const blocks = (centre: Vector3, radius: number) => {
      const t = Vector3.Dot(centre.subtract(eye), ray) / (length * length);
      if (t <= 0 || t >= 0.97) return false; // behind the camera, or behind the player
      return Vector3.Distance(eye.add(ray.scale(t)), centre) < radius;
    };
    const k = Math.min(1, dt * 6);
    for (const roof of this.roofs) {
      const inside = Math.hypot(this.localGrid.x - roof.x, this.localGrid.y - roof.y) < roof.r;
      const ground = this.coords.height(roof.x, roof.y);
      const hidden = blocks(new Vector3(roof.x, ground + roof.height, -roof.y), roof.r + 1.2);
      if (roof.wallsOnly) {
        // Walls alone: see-through while they're between camera and player.
        const behind = hidden || (inside && Math.hypot(eye.x - roof.x, -eye.z - roof.y) > roof.r);
        roof.mesh.visibility = ease(roof.mesh.visibility, behind ? 0.28 : 1, k);
        if (roof.bands) roof.bands.visibility = roof.mesh.visibility;
        continue;
      }
      const target = inside ? 0.06 : hidden ? 0.3 : 1;
      roof.mesh.visibility = ease(roof.mesh.visibility, target, k);
      // Nearly invisible: stop drawing it (its shadow proxy still casts).
      roof.mesh.isVisible = roof.mesh.visibility > 0.08;
      // Walls fade while they hide the player; a building whose walls are
      // split (the Elder's Hall) also fades its front half while they're inside.
      const wallTarget = hidden && !inside ? 0.45 : inside && roof.frontWalls ? 0.22 : 1;
      if (roof.walls) roof.walls.visibility = ease(roof.walls.visibility, wallTarget, k);
    }
    for (const tree of this.trees) {
      // Fade a crown between the camera and the player; hide one the camera
      // is inside (its many leaf layers stay opaque even when faded).
      const around = Vector3.Distance(eye, tree.centre) < tree.radius * 1.3;
      const target = around ? 0 : blocks(tree.centre, tree.radius * 0.85) ? 0.22 : 1;
      tree.crown.visibility = ease(tree.crown.visibility, target, k);
      tree.crownLow.visibility = tree.crown.visibility;
      tree.crown.isVisible = tree.crown.visibility > 0.04;
    }
  }

  private endConversation(): void {
    this.hud.closeDialogue();
    this.talkingTo?.rig.stopTalking();
    this.talkingTo = undefined;
  }
}

// Eases a fade toward its target, landing exactly on full opacity: a mesh at
// visibility 0.9999 still draws in the transparent pass, where a round
// wall's far side can show through its near side.
function ease(value: number, target: number, k: number): number {
  const next = value + (target - value) * k;
  return Math.abs(target - next) < 0.01 ? target : next;
}
