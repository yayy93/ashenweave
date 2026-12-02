import { Room, ServerError, type Client } from "@colyseus/core";
import { PRESENT } from "../../../../shared/eras.js";
import type { MapMarker } from "../../../../shared/maps/WorldMap.js";
import { sceneMap, type SceneMapDefinition } from "../../../../shared/regions.js";
import { meets } from "../../../../shared/requirements.js";
import { parties, type MemberLink } from "../parties/parties.js";
import { APPEARANCE_PRESETS, DEFAULT_APPEARANCE } from "../../../../shared/appearance.js";
import { DEFAULT_CHARACTER_ID, isCharacterId } from "../../../../shared/characters.js";
import { isBlocked } from "../../../../shared/maps/collision.js";
import { arrivalSpawn, type OpenExit } from "../../../../shared/maps/exits.js";
import {
  Messages,
  SERVER_TICK_MS,
  TRAVEL_TICKET_TTL_MS,
  type AttackRelay,
  type AttackRequest,
  type Discovered,
  type InteractRequest,
  type PartyAcceptRequest,
  type PartyInviteRequest,
  type JoinOptions,
  type EquipRequest,
  type GuardRequest,
  type UseItemRequest,
  type QuestAcceptRequest,
  type TravelOrder,
} from "../../../../shared/protocol.js";
import type { DialogueChoiceRequest, DialogueMessage, QuestLogMessage, QuestNotice } from "../../../../shared/quests.js";
import { isSceneMapId, locationAt, placeName, regionOfMap, SCENE_MAPS, type MapId, type SceneMapId } from "../../../../shared/regions.js";
import { SCENES } from "../../../../shared/scenes/index.js";
import { QuestSystem } from "../systems/quests.js";
import { CombatSystem } from "../systems/combat.js";
import { weaponFor, type WeaponDefinition } from "../../../../shared/weapons.js";
import { sanitizeAxis } from "../../../../shared/movement.js";
import { facingFromVector } from "../../../../shared/facing.js";
import { ENEMIES, PLAYER_MAX_HP, STAMINA, type HitEvent, type Telegraph } from "../../../../shared/combat.js";
import { CharacterRequestError } from "../characters/characterService.js";
import type { Persistence } from "../persistence/persistence.js";
import type { CharacterRecord } from "../persistence/storage.js";
import { loadMap, type LoadedMap } from "../maps/mapRepository.js";
import { nextWandererName } from "../players/names.js";
import { MoveInput, Player, State } from "../schema.js";
import { startFixedStepLoop } from "../fixedStepLoop.js";
import { AttackSystem } from "../systems/attack.js";
import { MovementSystem } from "../systems/movement.js";
import { TravelSystem } from "../systems/travel.js";
import { travelTickets, type Arrival } from "../travel/travelTickets.js";

// Close code for a traveller whose client never moved on to their
// destination (4000-4999 are free for applications).
const TRAVEL_TIMEOUT_CODE = 4001;
// How often saved characters' positions are written while they play, and
// how often their location is checked for discoveries.
const SAVE_INTERVAL_MS = 15_000;
const DISCOVERY_CHECK_MS = 1_000;
// How long a dropped player's place is held for them to reconnect.
const RECONNECT_SECONDS = 20;

// What onAuth hands onJoin: an arrival from another map, a saved character
// joining fresh, or nothing (a preset character, not saved).
type Admission = { arrival: Arrival } | { character: CharacterRecord } | true;

// One map's shared world: wires clients, state and inputs to the gameplay
// systems. Game rules live in the systems, not here. Each map has its own
// room type (see gameServer.ts); the map is set by the server, never by the
// joining client.
export class AshenweaveRoom extends Room<{ state: State; input: MoveInput }> {
  state = new State();
  // Per-client queue of MoveInputs; also enables the clock and reconcile
  // acknowledgements that client-side prediction relies on.
  // stepMs is the rate clients predict at; it must match the simulation loop.
  inputs = this.defineInput(MoveInput, { stepMs: SERVER_TICK_MS });
  private map!: LoadedMap;
  private movement!: MovementSystem;
  private travel!: TravelSystem;
  private attacks = new AttackSystem();
  private persistence?: Persistence;
  private quests!: QuestSystem;
  private combat!: CombatSystem;
  // sessionId -> saved character ID, for players playing one.
  private readonly saved = new Map<string, string>();
  // sessionId -> party identity and the link the party registry uses.
  private readonly identities = new Map<string, string>();
  private readonly links = new Map<string, MemberLink>();
  private readonly gateNotices = new Map<string, number>();
  private definition?: SceneMapDefinition;
  // For an instanced map: which private copy this room is.
  private instanceKey?: string;
  private bossesPending: MapMarker[] = [];
  // Every room open in this process, by room ID (for tests and admin tools).
  static readonly live = new Map<string, AshenweaveRoom>();

  onCreate(options: { mapId: MapId | SceneMapId; persistence?: Persistence; instanceKey?: unknown }) {
    this.map = loadMap(options.mapId);
    this.persistence = options.persistence;
    this.definition = sceneMap(this.map.id);
    AshenweaveRoom.live.set(this.roomId, this);
    if (this.definition?.instanced) {
      // Which copy: set by the server in travel tickets; rooms are matched
      // on it (filterBy), and onAuth admits only tickets issued for it.
      this.instanceKey = typeof options.instanceKey === "string" ? options.instanceKey : undefined;
    }

    this.movement = new MovementSystem(this.map.world.collision);
    this.travel = new TravelSystem(this.map.world);
    this.state.mapId = this.map.id;
    this.state.mapFingerprint = this.map.fingerprint;
    console.log(`Ashenweave room created for map ${this.map.id}`);

    const layout = isSceneMapId(this.map.id) ? SCENES[SCENE_MAPS[this.map.id].scene] : undefined;
    this.quests = new QuestSystem(
      this.map.id,
      this.map.world.markers.filter((m) => m.type === "npc"),
      this.persistence?.storage,
      {
        sendLog: (sessionId, log: QuestLogMessage) => {
          this.clients.getById(sessionId)?.send(Messages.questLog, log);
          // A step reached here may wake a story encounter.
          if (this.bossesPending.length) this.spawnBossesIfNeeded();
        },
        // Level and gear: health (kept in proportion) and blocking cost.
        stats: (sessionId, stats) => {
          const player = this.state.players.get(sessionId);
          if (!player) return;
          if (player.maxHp !== stats.maxHp) {
            player.hp = Math.round((player.hp / (player.maxHp || stats.maxHp)) * stats.maxHp);
            player.maxHp = stats.maxHp;
          }
          this.combat.setGuardCost(sessionId, stats.guardCost);
        },
        sendNotice: (sessionId, notice: QuestNotice) => this.clients.getById(sessionId)?.send(Messages.questNotice, notice),
      },
      (npc) => {
        const interaction = layout?.interactions.find((i) => i.id === npc);
        return interaction && { title: interaction.title, lines: interaction.lines };
      },
      layout?.interactions.filter((i) => !this.map.world.markers.some((m) => m.name === i.id)) ?? [],
      layout?.id,
    );

    this.combat = new CombatSystem(this.map.world, this.state.enemies, {
      hit: (event: HitEvent) => this.broadcast(Messages.hit, event),
      // A boss (or a story encounter's enemy) counts for everyone present;
      // other kills for the killer.
      enemyDefeated: (sessionId, kind) => {
        const def = ENEMIES[kind] as (typeof ENEMIES)[keyof typeof ENEMIES] & { sharedCredit?: boolean } | undefined;
        const everyone = def && ("boss" in def || def.sharedCredit) ? [...this.state.players.keys()] : [sessionId];
        for (const id of everyone) {
          void this.quests.defeated(id, kind);
          void this.quests.loot(id, kind);
        }
      },
      telegraph: (event: Telegraph) => this.broadcast(Messages.telegraph, event),
      playerDefeated: (sessionId) => this.movement.freeze(sessionId, true),
      playerRespawned: (sessionId) => this.movement.freeze(sessionId, false),
    });
    // Story bosses wait for someone who needs them (spawnBossesIfNeeded).
    this.bossesPending = this.map.world.markers.filter((m) => m.type === "enemy-spawn" && m.properties.spawnForQuest);
    this.combat.spawnEnemies(this.map.world.markers.filter((m) => !this.bossesPending.includes(m)), Date.now());

    // Talking: the server checks the player stands by the NPC and answers
    // with what the NPC says, given the player's quests.
    this.onMessage(Messages.interact, async (client, request: InteractRequest) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || this.travel.isDeparting(client.sessionId)) return;
      const dialogue: DialogueMessage | undefined = (await this.quests.talk(client.sessionId, request?.npc, player))
        ?? (await this.quests.inspect(client.sessionId, request?.npc, player));
      if (dialogue) client.send(Messages.dialogue, dialogue);
    });

    // Parties: requests only; the registry decides.
    this.onMessage(Messages.partyInviteRequest, (client, request: PartyInviteRequest) => {
      const from = this.identities.get(client.sessionId);
      const to = typeof request?.target === "string" ? this.identities.get(request.target) : undefined;
      if (!from || !to) return;
      const problem = parties.invite(from, to, Date.now());
      client.send(Messages.questNotice, { text: problem ?? `Invitation sent to ${this.state.players.get(request.target)?.name}`, kind: "objective" } satisfies QuestNotice);
    });
    this.onMessage(Messages.partyAccept, (client, request: PartyAcceptRequest) => {
      const identity = this.identities.get(client.sessionId);
      if (!identity) return;
      const problem = parties.accept(identity, request?.from, Date.now());
      if (problem) client.send(Messages.questNotice, { text: problem, kind: "objective" } satisfies QuestNotice);
    });
    this.onMessage(Messages.partyLeave, (client) => {
      const identity = this.identities.get(client.sessionId);
      if (identity) parties.leave(identity);
    });
    this.onMessage(Messages.dialogueChoice, async (client, request: DialogueChoiceRequest) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || this.travel.isDeparting(client.sessionId)) return;
      const next = await this.quests.choose(client.sessionId, request?.npc, request?.node, request?.choice, player);
      if (next) client.send(Messages.dialogue, next);
    });
    this.onMessage(Messages.questAccept, async (client, request: QuestAcceptRequest) => {
      const player = this.state.players.get(client.sessionId);
      if (player) await this.quests.accept(client.sessionId, request?.questId, player);
    });

    // Relayed to other players so they can animate it.
    // An attack: the client may say which way (it only turns the player);
    // the weapon, cooldown, reach and damage are the server's. Damage lands
    // at the end of the weapon's wind-up, matching the animation.
    this.onMessage(Messages.attack, (client, request?: AttackRequest) => {
      const attacker = this.state.players.get(client.sessionId);
      if (!attacker || attacker.dead || attacker.guarding) return;
      if (this.travel.isDeparting(client.sessionId)) return;
      const weapon = this.weaponOf(attacker);
      if (!this.attacks.tryAttack(client.sessionId, Date.now(), weapon.attack.cooldownMs)) return;
      const dx = sanitizeAxis(request?.dx);
      const dy = sanitizeAxis(request?.dy);
      if (dx !== 0 || dy !== 0) {
        attacker.heading = Math.atan2(dy, dx);
        attacker.facing = facingFromVector(dx, dy, attacker.facing);
      }
      const heading = attacker.heading;
      const relay: AttackRelay = { sessionId: client.sessionId, weapon: weapon.id, heading };
      this.broadcast(Messages.attack, relay, { except: client });
      this.clock.setTimeout(() => {
        const player = this.state.players.get(client.sessionId);
        if (player && !player.dead) this.combat.playerAttack(client.sessionId, player, weapon, heading, Date.now());
      }, weapon.attack.windupMs);
    });

    // Items: a consumable used (health back), a charm worn or taken off.
    this.onMessage(Messages.useItem, async (client, request?: UseItemRequest) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.dead) return;
      const heals = await this.quests.useItem(client.sessionId, request?.item);
      if (heals) this.combat.heal(player, heals);
    });
    this.onMessage(Messages.equip, (client, request?: EquipRequest) => {
      if (this.state.players.has(client.sessionId)) void this.quests.equip(client.sessionId, request?.slot, request?.item ?? null);
    });

    // Dodging: a dash and a moment when hits miss, for stamina.
    this.onMessage(Messages.dodge, (client) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || this.travel.isDeparting(client.sessionId)) return;
      if (this.combat.dodge(client.sessionId, player, Date.now())) this.movement.grantDash(client.sessionId, STAMINA.dashTicks);
    });
    // Raising (or lowering) a shield.
    this.onMessage(Messages.guard, (client, request?: GuardRequest) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      this.combat.setGuard(client.sessionId, player, request?.on === true, this.offHandOf(player) === "round-shield", Date.now());
    });

    startFixedStepLoop(this, SERVER_TICK_MS, (dt) => {
      this.movement.step(this.state.players, (sessionId) => this.inputs.get(sessionId), dt);
      this.combat.step(dt, Date.now(), this.state.players);
      for (const departure of this.travel.step(this.state.players, (id, exit) => this.mayPass(id, exit), (id, exit) => this.refuse(id, exit))) {
        this.sendTraveller(departure.sessionId, departure.exit);
      }
    });

    if (this.persistence) this.clock.setInterval(() => void this.saveEveryone(), SAVE_INTERVAL_MS);
    this.clock.setInterval(() => {
      for (const sessionId of this.saved.keys()) void this.checkDiscoveries(sessionId);
      for (const [sessionId, player] of this.state.players) void this.quests.checkVisits(sessionId, player);
    }, DISCOVERY_CHECK_MS);
  }

  // A travel ticket, if presented, must be valid for this map. A saved
  // character must belong to the signed-in account and not be in the world
  // already. Joining with neither plays an unsaved preset character.
  async onAuth(_client: Client, options?: JoinOptions): Promise<Admission> {
    if (options?.travelTicket !== undefined) {
      const arrival = travelTickets.redeem(options.travelTicket, this.map.id, Date.now());
      if (!arrival) throw new ServerError(403, "Invalid or expired travel ticket");
      // A private copy admits only the ticket it was issued for.
      if (this.definition?.instanced && (!arrival.instanceKey || arrival.instanceKey !== this.instanceKey || options.instanceKey !== this.instanceKey)) {
        throw new ServerError(403, "That place is not open to you");
      }
      return { arrival };
    }
    // No ticket: private copies and other eras can't be joined directly.
    if (this.definition?.instanced) throw new ServerError(403, "That place can only be entered through its gateway");
    const era = this.definition?.era ?? PRESENT;
    if (options?.characterRecordId === undefined) {
      if (era !== PRESENT) throw new ServerError(403, "That age is not open to you");
      return true;
    }

    if (!this.persistence) throw new ServerError(503, "This server doesn't save characters");
    try {
      const character = await this.persistence.characters.characterForPlay(options.authToken, options.characterRecordId);
      if (this.persistence.online.isOnline(character.id)) throw new ServerError(409, `${character.name} is already in the world`);
      if (era !== PRESENT) {
        const unlocks = await this.persistence.storage.listUnlocks(character.id);
        if (!unlocks.some((u) => u.kind === "era" && u.id === era)) throw new ServerError(403, "That age is not open to you");
      }
      return { character };
    } catch (error) {
      if (error instanceof CharacterRequestError) throw new ServerError(error.status, error.message);
      throw error;
    }
  }

  onJoin(client: Client, options?: JoinOptions) {
    const admission = client.auth as Admission | undefined;
    const arrival = typeof admission === "object" && "arrival" in admission ? admission.arrival : undefined;
    const character = typeof admission === "object" && "character" in admission ? admission.character : undefined;

    // The client may ask for a character, but only IDs on the shared list are
    // accepted; anything else gets the default. Travellers keep theirs.
    const requested = options?.characterId;
    let characterId: string = isCharacterId(requested) ? requested : DEFAULT_CHARACTER_ID;
    if (arrival) {
      characterId = arrival.characterId;
    } else if (requested !== undefined && requested !== characterId) {
      console.log(`${client.sessionId} requested unknown character ${JSON.stringify(requested)}; using ${characterId}`);
    }

    const spawn = (arrival && this.map.world.spawns[arrival.toSpawn])
      || (character && this.savedSpot(character))
      || this.map.world.spawns.default;
    this.state.players.set(client.sessionId, new Player({
      x: spawn.x,
      y: spawn.y,
      name: arrival?.name ?? character?.name ?? nextWandererName(),
      isMoving: false,
      facing: arrival?.facing ?? character?.facing ?? "down",
      characterId,
      appearance: arrival?.appearance ?? JSON.stringify(character?.appearance ?? APPEARANCE_PRESETS[characterId] ?? DEFAULT_APPEARANCE),
      heading: Math.PI / 2,
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      dead: false,
      stamina: STAMINA.max,
      guarding: false,
    }));
    this.movement.addPlayer(client.sessionId);

    const savedId = arrival?.characterRecordId ?? character?.id;
    if (savedId && this.persistence) {
      this.saved.set(client.sessionId, savedId);
      this.persistence.online.enter(savedId);
      void this.persistence.storage.markPlayed(savedId);
      void this.savePosition(client.sessionId);
      void this.discover(client, savedId, "region", regionOfMap(this.map.id)?.id);
      void this.checkDiscoveries(client.sessionId);
    }

    // Party membership and its link, under the player's identity.
    const identity = savedId ?? `guest:${arrival?.name ?? this.state.players.get(client.sessionId)!.name}`;
    this.identities.set(client.sessionId, identity);
    this.linkParty(client);

    void this.loadQuests(client.sessionId, savedId, arrival?.unsavedProgress).then(() => this.spawnBossesIfNeeded());

    console.log(`${client.sessionId} joined ${this.map.id}${arrival ? ` at ${arrival.toSpawn}` : ""}${character ? ` as ${character.name}` : ""}`);
  }

  private async loadQuests(sessionId: string, savedId: string | undefined, carried: Arrival["unsavedProgress"]): Promise<void> {
    try {
      const record = savedId && this.persistence ? await this.persistence.storage.getCharacter(savedId) : undefined;
      await this.quests.addPlayer(sessionId, record ? savedId : undefined, record ?? undefined, carried);
    } catch (error) {
      console.error("Could not load quests:", error);
    }
  }

  onDispose() {
    AshenweaveRoom.live.delete(this.roomId);
  }

  // A dropped connection keeps the player's place for a while, so a brief
  // network blip doesn't throw them out of a boss fight.
  onDrop(client: Client) {
    console.log(`${client.sessionId} dropped from ${this.map.id}; holding their place`);
    void this.allowReconnection(client, RECONNECT_SECONDS).catch(() => undefined);
  }

  onReconnect(client: Client) {
    console.log(`${client.sessionId} reconnected to ${this.map.id}`);
    this.linkParty(client);
    const log = this.quests.logFor(client.sessionId);
    if (log) client.send(Messages.questLog, log);
  }

  async onLeave(client: Client) {
    const identity = this.identities.get(client.sessionId);
    const link = this.links.get(client.sessionId);
    if (identity && link) parties.disconnect(identity, link, !this.travel.isDeparting(client.sessionId));
    this.identities.delete(client.sessionId);
    this.links.delete(client.sessionId);
    this.gateNotices.delete(client.sessionId);
    const savedId = this.saved.get(client.sessionId);
    if (savedId && this.persistence) {
      // A traveller's position was already saved at their destination.
      if (!this.travel.isDeparting(client.sessionId)) await this.savePosition(client.sessionId);
      this.saved.delete(client.sessionId);
      this.persistence.online.leave(savedId);
    }
    this.state.players.delete(client.sessionId);
    this.quests.removePlayer(client.sessionId);
    this.combat.removePlayer(client.sessionId);
    this.movement.removePlayer(client.sessionId);
    this.attacks.removePlayer(client.sessionId);
    this.travel.removePlayer(client.sessionId);

    console.log(`${client.sessionId} left ${this.map.id}`);
  }

  // The player walked into an open exit: stop them here and hand their
  // client a ticket for the destination room.
  private sendTraveller(sessionId: string, exit: OpenExit): void {
    const player = this.state.players.get(sessionId);
    const client = this.clients.getById(sessionId);
    if (!player || !client) return;

    this.movement.freeze(sessionId);
    // Into a private copy: the party's (or the player's own), server-chosen.
    const instanceKey = sceneMap(exit.toMap)?.instanced ? parties.instanceKey(this.identities.get(sessionId)!) : undefined;
    const order: TravelOrder = {
      toMap: exit.toMap,
      toSpawn: arrivalSpawn(exit),
      ticket: travelTickets.issue({
        toMap: exit.toMap,
        toSpawn: arrivalSpawn(exit),
        name: player.name,
        characterId: player.characterId,
        appearance: player.appearance,
        facing: player.facing,
        characterRecordId: this.saved.get(sessionId),
        unsavedProgress: this.quests.unsavedProgress(sessionId),
        instanceKey,
      }, Date.now()),
      instanceKey,
    };
    // Saved now as being at the destination, so a crash mid-journey
    // doesn't strand them in the exit.
    const savedId = this.saved.get(sessionId);
    if (savedId && this.persistence) {
      const saveAt = returnPoint(exit.toMap, order.toSpawn);
      if (saveAt) void this.persistence.storage.savePosition(savedId, { ...saveAt, facing: player.facing });
    }
    client.send(Messages.travel, order);
    console.log(`${sessionId} travelling ${this.map.id} -> ${order.toMap} (${exit.name})`);

    // A client that never moves on is removed once its ticket has expired.
    this.clock.setTimeout(() => {
      this.clients.getById(sessionId)?.leave(TRAVEL_TIMEOUT_CODE);
    }, TRAVEL_TICKET_TTL_MS);
  }

  // The weapon a player fights with, from their appearance's main hand.
  private weaponOf(player: Player): WeaponDefinition {
    try {
      return weaponFor((JSON.parse(player.appearance) as { mainHand?: string }).mainHand);
    } catch {
      return weaponFor(undefined);
    }
  }

  private offHandOf(player: Player): string | undefined {
    try {
      return (JSON.parse(player.appearance) as { offHand?: string }).offHand;
    } catch {
      return undefined;
    }
  }

  // Where a saved character left off, if it was on this map and the spot is
  // still open (the map may have changed since).
  private savedSpot(character: CharacterRecord) {
    if (character.mapId !== this.map.id) return undefined;
    if (isBlocked(this.map.world.collision, character.x, character.y)) return undefined;
    return { x: character.x, y: character.y };
  }

  private async savePosition(sessionId: string): Promise<void> {
    const savedId = this.saved.get(sessionId);
    const player = this.state.players.get(sessionId);
    if (!savedId || !player || !this.persistence) return;
    // Inside a private copy, the saved place is where it returns them.
    const back = this.definition?.instanced && this.definition.returnTo ? returnPoint(this.map.id, "") : undefined;
    try {
      await this.persistence.storage.savePosition(savedId, back ? { ...back, facing: player.facing } : { mapId: this.map.id, x: player.x, y: player.y, facing: player.facing });
    } catch (error) {
      console.error(`Could not save ${player.name}:`, error);
    }
  }

  private async saveEveryone(): Promise<void> {
    for (const sessionId of this.saved.keys()) {
      if (!this.travel.isDeparting(sessionId)) await this.savePosition(sessionId);
    }
  }

  private async checkDiscoveries(sessionId: string): Promise<void> {
    const savedId = this.saved.get(sessionId);
    const player = this.state.players.get(sessionId);
    const client = this.clients.getById(sessionId);
    if (!savedId || !player || !client) return;
    await this.discover(client, savedId, "location", locationAt(this.map.id, this.map.world, player)?.id);
  }

  // Records a place the first time a saved character reaches it, and tells
  // their client.
  private async discover(client: Client, characterId: string, kind: Discovered["kind"], placeId: string | undefined): Promise<void> {
    if (!placeId || !this.persistence) return;
    try {
      if (!(await this.persistence.storage.addDiscovery(characterId, kind, placeId))) return;
      const message: Discovered = { kind, id: placeId, name: placeName(kind, placeId) ?? placeId };
      client.send(Messages.discovered, message);
    } catch (error) {
      console.error("Could not record a discovery:", error);
    }
  }

  // Whether a player may pass a story-gated exit: if they meet its
  // requirement, or (where helpers are allowed) a party member online does.
  private mayPass(sessionId: string, exit: OpenExit): boolean {
    if (!exit.requires) return true;
    if (meets(exit.requires, this.quests.story(sessionId))) return true;
    const identity = this.identities.get(sessionId);
    return Boolean(exit.helpers && identity && parties.partyMeets(identity, exit.requires));
  }

  private refuse(sessionId: string, exit: OpenExit): void {
    const now = Date.now();
    if (now - (this.gateNotices.get(sessionId) ?? 0) < 4000) return;
    this.gateNotices.set(sessionId, now);
    this.clients.getById(sessionId)?.send(Messages.questNotice, { text: exit.lockedText ?? "The way is shut.", kind: "objective" } satisfies QuestNotice);
  }

  private linkParty(client: Client): void {
    const identity = this.identities.get(client.sessionId);
    const player = this.state.players.get(client.sessionId);
    if (!identity || !player) return;
    const link: MemberLink = {
      name: player.name,
      mapId: this.map.id,
      send: (type, message) => client.send(type, message),
      story: () => this.quests.story(client.sessionId),
    };
    this.links.set(client.sessionId, link);
    parties.connect(identity, link);
  }

  // Spawns a waiting story boss once a player who needs it is here (on the
  // quest step it belongs to), scaled to how many are in the room.
  private spawnBossesIfNeeded(): void {
    // Bosses not yet engaged grow with each player who arrives.
    this.combat.rescaleUntouchedBosses(this.state.players.size);
    for (const marker of [...this.bossesPending]) {
      const quest = String(marker.properties.spawnForQuest);
      const step = String(marker.properties.spawnForStep);
      const needed = [...this.state.players.keys()].some((id) => {
        const state = this.quests.story(id).quests.get(quest);
        return state?.status === "active" && state.stepId === step;
      });
      if (!needed) continue;
      this.bossesPending = this.bossesPending.filter((m) => m !== marker);
      this.combat.spawnEnemies([marker], Date.now(), this.state.players.size);
      console.log(`${this.map.id}${this.instanceKey ? ` [${this.instanceKey}]` : ""}: ${marker.name} awakens for ${this.state.players.size} player(s)`);
    }
  }
}

// Where to save a character who is (or is about to be) on `mapId` at
// `spawn`: for a private copy, the place it returns them to.
function returnPoint(mapId: string, spawn: string): { mapId: string; x: number; y: number } | undefined {
  const def = sceneMap(mapId);
  const target = def?.instanced && def.returnTo ? def.returnTo : { mapId, spawn };
  const point = loadMap(target.mapId as MapId | SceneMapId).world.spawns[target.spawn] ?? loadMap(target.mapId as MapId | SceneMapId).world.spawns.default;
  return point && { mapId: target.mapId, x: point.x, y: point.y };
}
