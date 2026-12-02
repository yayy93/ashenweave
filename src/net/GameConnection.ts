import { Callbacks, Client, type Room } from "@colyseus/sdk";
import { Predict } from "@colyseus/sdk/predict";
import type { Facing } from "../../shared/facing";
import type { CollisionMap } from "../../shared/maps/WorldMap";
import {
  Messages,
  roomNameForMap,
  SERVER_PORT,
  type AttackRelay,
  type Discovered,
  type EnemySnapshot,
  type EquipRequest,
  type GuardRequest,
  type InteractRequest,
  type UseItemRequest,
  type JoinOptions,
  type QuestAcceptRequest,
  type PlayerSnapshot,
  type TravelOrder,
} from "../../shared/protocol";
import type { GridPoint } from "../../shared/maps/WorldMap";
import type { DialogueChoiceRequest, DialogueMessage, QuestLogMessage, QuestNotice } from "../../shared/quests";
import type { HitEvent, Telegraph } from "../../shared/combat";
import { LocalPlayerPrediction } from "./LocalPlayerPrediction";
import { changeTime, renderTime, StateTimeline } from "./StateTimeline";

// Development: ?serverPort=2571 connects to another local server (e.g. a
// test server with its own database).
const port = typeof location !== "undefined" ? new URLSearchParams(location.search).get("serverPort") ?? String(SERVER_PORT) : String(SERVER_PORT);
const SERVER_URL = `ws://localhost:${/^\d{2,5}$/.test(port) ? port : SERVER_PORT}`;

type Pose = { facing: Facing; isMoving: boolean };

type RemoteEntry = {
  // The player's synchronised Schema state; Predict smooths its x/y.
  state: PlayerSnapshot;
  // Facing and moving state, kept in step with the smoothed position.
  pose: StateTimeline<Pose>;
};

// How a remote player should be drawn this frame.
export type RemoteSample = GridPoint & Pose & { dead: boolean; guarding: boolean };

// How an enemy should be drawn this frame.
export type EnemySample = GridPoint & { heading: number; mode: EnemySnapshot["mode"]; hp: number; maxHp: number; kind: string };

// What the game hears from the connection. Called from Colyseus callbacks.
export interface ConnectionListener {
  // The server confirmed (or changed) the local player's character.
  localCharacterChanged(characterId: string): void;
  remotePlayerJoined(sessionId: string, player: PlayerSnapshot): void;
  remotePlayerLeft(sessionId: string): void;
  // `relay` says which weapon and in which direction (3D client).
  remotePlayerAttacked(sessionId: string, relay?: AttackRelay): void;
  // The server's collision data for this map differs from ours (e.g. a
  // cached old map file). Prediction will keep being corrected.
  mapMismatch(): void;
  // The local player walked into an exit. The server has stopped them here;
  // the game should connect to `order.toMap` with the ticket, then leave().
  travelOrdered(order: TravelOrder): void;
  // The connection is gone; remote players are no longer known.
  disconnected(): void;
  // Optional (the 3D client): the server set the local player's appearance
  // (JSON, see PlayerSnapshot.appearance).
  localAppearanceChanged?(appearance: string): void;
  // Optional: a saved character found a new region or location.
  discovered?(place: Discovered): void;
  // Optional (quests): an NPC's answer to sendInteract(), the player's quest
  // log whenever it changes, and short progress notices.
  dialogue?(message: DialogueMessage): void;
  questLog?(log: QuestLogMessage): void;
  questNotice?(notice: QuestNotice): void;
  // Optional (combat): enemies appearing and leaving, the local player's
  // health, and every hit in the room.
  enemyAdded?(id: string, enemy: EnemySnapshot): void;
  enemyRemoved?(id: string): void;
  localHealthChanged?(hp: number, maxHp: number, dead: boolean): void;
  // Stamina and guard (3D client).
  localStaminaChanged?(stamina: number, guarding: boolean): void;
  hit?(event: HitEvent): void;
  // Optional: a boss attack about to land; party changes and invitations;
  // the connection dropping and coming back (automatic reconnection).
  telegraph?(event: Telegraph): void;
  partyChanged?(party: unknown): void;
  partyInvited?(invite: { from: string; name: string }): void;
  connectionDropped?(): void;
  reconnected?(): void;
}

// Stands in for the game once a connection has been handed over (detach()).
const IGNORE: ConnectionListener = {
  localCharacterChanged() {},
  remotePlayerJoined() {},
  remotePlayerLeft() {},
  remotePlayerAttacked() {},
  mapMismatch() {},
  travelOrdered() {},
  disconnected() {},
};

export type ConnectionOptions = {
  characterId?: string;
  // Play a saved character (see shared/characterRecords.ts).
  authToken?: string;
  characterRecordId?: string;
  interpolationDelayMs: number;
  // The map to join, already loaded: its collision data drives prediction.
  map: { id: string; collision: CollisionMap; fingerprint: string };
  // From a TravelOrder: arrive at the exit's destination, keeping identity.
  travelTicket?: string;
  instanceKey?: string;
};

// The client's link to the shared world room: state sync, local prediction,
// remote smoothing and messages. Knows nothing about rendering; the game
// draws whatever this reports.
export class GameConnection {
  private readonly room: Room;
  private readonly predict: Predict;
  private readonly interpolationDelayMs: number;
  private listener: ConnectionListener;
  private localPrediction?: LocalPlayerPrediction;
  private readonly remotes = new Map<string, RemoteEntry>();
  private readonly enemies = new Map<string, EnemySnapshot>();
  private open = true;
  // The instant remote players are drawn at this frame.
  private drawnAt = 0;

  static async connect(options: ConnectionOptions, listener: ConnectionListener): Promise<GameConnection> {
    const client = new Client(SERVER_URL);
    const joinOptions: JoinOptions = {
      characterId: options.characterId,
      travelTicket: options.travelTicket,
      authToken: options.authToken,
      characterRecordId: options.characterRecordId,
      instanceKey: options.instanceKey,
    };
    const room = await client.joinOrCreate(roomNameForMap(options.map.id), joinOptions);
    return new GameConnection(room, options, listener);
  }

  private constructor(room: Room, options: ConnectionOptions, listener: ConnectionListener) {
    const { interpolationDelayMs, map } = options;
    this.room = room;
    this.interpolationDelayMs = interpolationDelayMs;
    this.listener = listener;
    this.predict = Predict.get(room, { mode: "lerp", delay: interpolationDelayMs });
    const callbacks = Callbacks.get(room);

    // Smooth every player's position; the local player is handed over to
    // its reconciler below, so this only affects remote players.
    this.predict.attachAll("players", { fields: ["x", "y"] });
    this.predict.attachAll("enemies", { fields: ["x", "y"] });
    callbacks.onAdd("enemies", (value, key) => {
      this.enemies.set(key as string, value as EnemySnapshot);
      this.listener.enemyAdded?.(key as string, value as EnemySnapshot);
    });
    callbacks.onRemove("enemies", (_value, key) => {
      this.enemies.delete(key as string);
      this.listener.enemyRemoved?.(key as string);
    });
    room.onMessage(Messages.hit, (event: HitEvent) => this.listener.hit?.(event));
    room.onMessage(Messages.telegraph, (event: Telegraph) => this.listener.telegraph?.(event));
    room.onMessage(Messages.party, (party: unknown) => this.listener.partyChanged?.(party));
    room.onMessage(Messages.partyInvite, (invite: { from: string; name: string }) => this.listener.partyInvited?.(invite));

    callbacks.onAdd("players", (value, key) => {
      const player = value as PlayerSnapshot;
      const sessionId = key as string;

      if (sessionId === room.sessionId) {
        this.localPrediction = new LocalPlayerPrediction(room, this.predict, player, map.collision);
        // The server's choice of character wins over what was requested.
        this.listener.localCharacterChanged(player.characterId);
        callbacks.listen(player, "characterId", (characterId: string) => {
          this.listener.localCharacterChanged(characterId);
        });
        this.listener.localAppearanceChanged?.(player.appearance);
        const health = () => this.listener.localHealthChanged?.(player.hp, player.maxHp, player.dead);
        health();
        callbacks.listen(player, "hp", health);
        callbacks.listen(player, "dead", health);
        const stamina = () => this.listener.localStaminaChanged?.(player.stamina ?? 0, Boolean(player.guarding));
        stamina();
        callbacks.listen(player, "stamina", stamina);
        callbacks.listen(player, "guarding", stamina);
        callbacks.listen(player, "appearance", (appearance: string) => {
          this.listener.localAppearanceChanged?.(appearance);
        });
        return;
      }

      const remote: RemoteEntry = {
        state: player,
        pose: new StateTimeline<Pose>({ facing: player.facing, isMoving: player.isMoving }),
      };
      this.remotes.set(sessionId, remote);
      this.listener.remotePlayerJoined(sessionId, player);

      const recordPose = () => {
        remote.pose.record(changeTime(room), {
          facing: player.facing,
          isMoving: player.isMoving,
        });
      };
      callbacks.listen(player, "facing", recordPose);
      callbacks.listen(player, "isMoving", recordPose);
    });

    callbacks.listen("mapFingerprint", (fingerprint: string) => {
      if (fingerprint && fingerprint !== map.fingerprint) this.listener.mapMismatch();
    });

    callbacks.onRemove("players", (_value, key) => {
      const sessionId = key as string;
      if (!this.remotes.delete(sessionId)) return;
      this.listener.remotePlayerLeft(sessionId);
    });

    // Another player attacked. Visual only for now; no hits or damage yet.
    room.onMessage(Messages.attack, (message: AttackRelay) => {
      if (this.remotes.has(message.sessionId)) this.listener.remotePlayerAttacked(message.sessionId, message);
    });

    room.onMessage(Messages.travel, (order: TravelOrder) => {
      this.listener.travelOrdered(order);
    });

    room.onMessage(Messages.discovered, (place: Discovered) => {
      this.listener.discovered?.(place);
    });
    room.onMessage(Messages.dialogue, (message: DialogueMessage) => this.listener.dialogue?.(message));
    room.onMessage(Messages.questLog, (log: QuestLogMessage) => this.listener.questLog?.(log));
    room.onMessage(Messages.questNotice, (notice: QuestNotice) => this.listener.questNotice?.(notice));

    // The server holds a dropped player's place for 20 s (onDrop); the SDK
    // retries within that. If it gives up, onLeave below follows.
    // Retries span about 25 s (longer than the server's hold, so if they all
    // fail the seat is free for a fresh join). Reconnect even right after a
    // map change (the SDK's default waits 5 s of uptime first).
    room.reconnection.enabled = true;
    room.reconnection.minUptime = 1000;
    room.reconnection.maxRetries = 12;
    room.reconnection.minDelay = 500;
    room.reconnection.maxDelay = 3000;
    room.onDrop(() => this.listener.connectionDropped?.());
    room.onReconnect(() => this.listener.reconnected?.());

    room.onLeave(() => {
      this.open = false;
      this.localPrediction = undefined;
      // Other players' positions are no longer known, so stop showing them.
      for (const sessionId of [...this.remotes.keys()]) {
        this.remotes.delete(sessionId);
        this.listener.remotePlayerLeft(sessionId);
      }
      this.listener.disconnected();
    });
  }

  // Stops reporting to the game, e.g. while it moves to another map. The
  // room stays joined until leave().
  detach(): void {
    this.listener = IGNORE;
  }

  // Leaves the room on purpose.
  leave(): void {
    this.open = false;
    void this.room.leave(true);
  }

  get isOpen(): boolean {
    return this.open;
  }

  // Once per frame: sends the held direction for every fixed step that is
  // due and returns the predicted local position (grid units), if the
  // server has added the local player yet. `time` is the frame timestamp,
  // which keeps the step accumulator evenly paced.
  update(time: number, dx: number, dy: number): GridPoint | undefined {
    if (!this.open) return undefined;

    const steps = this.predict.tick(time);
    this.drawnAt = renderTime(this.room, this.interpolationDelayMs);

    if (!this.localPrediction) return undefined;
    this.localPrediction.sendInputs(steps, dx, dy);
    return { x: this.localPrediction.x, y: this.localPrediction.y };
  }

  // Attacks; `aim` (a MoveInput-style direction) turns the player that way.
  sendAttack(aim?: { dx: number; dy: number }): void {
    if (this.open) this.room.send(Messages.attack, aim ?? {});
  }

  // A dodge: the server grants the dash steps (and a moment when hits miss)
  // if the player has the stamina.
  // `dashSteps`: how many movement steps the dash lasts (the message goes
  // first, so the server has granted them before they arrive).
  sendDodge(dashSteps: number): void {
    if (!this.open) return;
    this.room.send(Messages.dodge);
    this.localPrediction?.startDash(dashSteps);
  }

  // Mid-dash (the held direction should keep moving the player).
  get dashing(): boolean {
    return this.localPrediction?.dashing ?? false;
  }

  sendUseItem(item: string): void {
    const request: UseItemRequest = { item };
    if (this.open) this.room.send(Messages.useItem, request);
  }

  // Wears a charm (null: takes it off).
  sendEquip(slot: string, item: string | null): void {
    const request: EquipRequest = { slot, item };
    if (this.open) this.room.send(Messages.equip, request);
  }

  sendGuard(on: boolean): void {
    const request: GuardRequest = { on };
    if (this.open) this.room.send(Messages.guard, request);
  }

  // Asks to talk to an NPC; the server answers with dialogue() if the
  // player is close enough.
  sendInteract(npc: string): void {
    const request: InteractRequest = { npc };
    if (this.open) this.room.send(Messages.interact, request);
  }

  sendPartyInvite(target: string): void {
    if (this.open) this.room.send(Messages.partyInviteRequest, { target });
  }

  sendPartyAccept(from: string): void {
    if (this.open) this.room.send(Messages.partyAccept, { from });
  }

  sendPartyLeave(): void {
    if (this.open) this.room.send(Messages.partyLeave);
  }

  // Remote players' names (for the party panel).
  remoteName(sessionId: string): string | undefined {
    return this.remotes.get(sessionId)?.state.name;
  }

  // A reply chosen in a conversation; the server answers with the next
  // part (dialogue()), or nothing if the conversation ends.
  sendDialogueChoice(npc: string, node: string, choice: string): void {
    const request: DialogueChoiceRequest = { npc, node, choice };
    if (this.open) this.room.send(Messages.dialogueChoice, request);
  }

  sendQuestAccept(questId: string): void {
    const request: QuestAcceptRequest = { questId };
    if (this.open) this.room.send(Messages.questAccept, request);
  }

  // A remote player's smoothed position, slightly behind the server, with
  // facing and moving state taken from the same moment. Call after update().
  remoteSample(sessionId: string): RemoteSample | undefined {
    const remote = this.remotes.get(sessionId);
    if (!remote) return undefined;

    const pose = remote.pose.valueAt(this.drawnAt);
    return {
      x: this.predict.value(remote.state, "x"),
      y: this.predict.value(remote.state, "y"),
      facing: pose.facing,
      isMoving: pose.isMoving,
      dead: remote.state.dead,
      guarding: Boolean(remote.state.guarding),
    };
  }

  // An enemy's smoothed position and current state. Call after update().
  enemySample(id: string): EnemySample | undefined {
    const enemy = this.enemies.get(id);
    if (!enemy) return undefined;
    return {
      x: this.predict.value(enemy, "x"),
      y: this.predict.value(enemy, "y"),
      heading: enemy.heading,
      mode: enemy.mode,
      hp: enemy.hp,
      maxHp: enemy.maxHp,
      kind: enemy.kind,
    };
  }
}
