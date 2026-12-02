import Phaser from "phaser";
import { ATTACK_DURATION_MS, CharacterView } from "../characters/CharacterView";
import { CHARACTERS, getCharacter } from "../characters/roster";
import { readDevOptions } from "../devOptions";
import { PlayerInput } from "../input/PlayerInput";
import { GameConnection, type ConnectionListener } from "../net/GameConnection";
import { Hud } from "../ui/Hud";
import { buildLoadedMap, preloadMap, type LoadedMap } from "../world/MapAssets";
import { TILE_SIZE, toScreen } from "../world/projection";
import { MapRenderer } from "../world/MapRenderer";
import { facingFromVector } from "../../shared/facing";
import type { GridPoint } from "../../shared/maps/WorldMap";
import { ATTACK_COOLDOWN_MS, type PlayerSnapshot, type TravelOrder } from "../../shared/protocol";
import { isMapId, locationAt, MAPS, REGIONS, resolveMapId, type LocationDefinition, type MapId } from "../../shared/regions";

const DEV_OPTIONS = readDevOptions();

// Unknown ?map= values fall back to the default map, as on the server.
const INITIAL_MAP_ID = resolveMapId(DEV_OPTIONS.mapId);
if (DEV_OPTIONS.mapId !== undefined && !isMapId(DEV_OPTIONS.mapId)) {
  console.warn(`Unknown map ${JSON.stringify(DEV_OPTIONS.mapId)}; using ${INITIAL_MAP_ID}`);
}

const LOCAL_RING_COLOR = 0x5aa9e6;
const REMOTE_RING_COLOR = 0xc77dde;
// Fade to black when leaving a map, and back in on arrival.
const TRAVEL_FADE_MS = 250;

// What the scene is started with. Travelling restarts the scene on the
// destination map.
type SceneData = {
  mapId?: MapId;
  // Set when arriving through an exit.
  travel?: TravelOrder;
  // The previous map's connection, left once the new map is joined.
  previous?: GameConnection;
};

// Coordinates the game: connects the network, input, world, HUD and
// character views, and runs the per-frame update. One run of the scene is
// one visit to one map.
export class WorldScene extends Phaser.Scene implements ConnectionListener {
  private mapId: MapId = INITIAL_MAP_ID;
  private travel?: TravelOrder;
  private previous?: GameConnection;
  // Set once the server has sent the player on; no more input is sent.
  private leaving = false;
  private player?: CharacterView;
  // Roster ID of the character currently drawn for the local player.
  private localCharacterId = "";
  private map!: LoadedMap;
  private playerGrid: GridPoint = { x: 0, y: 0 };
  private location?: LocationDefinition;
  private connectionStatus = "Connecting…";
  private attackCooldown = 0;
  private playerInput!: PlayerInput;
  private hud!: Hud;
  private connection?: GameConnection;
  private remoteViews = new Map<string, CharacterView>();

  constructor() {
    super("WorldScene");
  }

  init(data: SceneData = {}): void {
    // The scene object is reused across visits: reset everything per map.
    this.mapId = data.mapId ?? INITIAL_MAP_ID;
    this.travel = data.travel;
    this.previous = data.previous;
    this.leaving = false;
    this.player = undefined;
    this.localCharacterId = "";
    this.location = undefined;
    this.connectionStatus = "Connecting…";
    this.attackCooldown = 0;
    this.connection = undefined;
    this.remoteViews = new Map();
  }

  preload(): void {
    CharacterView.preload(this, Object.values(CHARACTERS));
    preloadMap(this, this.mapId);
  }

  create(): void {
    this.map = buildLoadedMap(this, this.mapId);
    const arrival = this.travel ? this.map.world.spawns[this.travel.toSpawn] : undefined;
    this.playerGrid = { ...(arrival ?? this.map.world.spawns.default) };
    const renderer = new MapRenderer(this, this.map);
    renderer.draw();
    if (DEV_OPTIONS.debugCollision) renderer.drawCollisionDebug(this.map.world.collision);
    this.cameras.main.setBounds(0, 0, this.map.world.width * TILE_SIZE, this.map.world.height * TILE_SIZE);
    // Show the requested character straight away (also used when offline);
    // the server confirms or replaces it after joining.
    this.setLocalCharacter(DEV_OPTIONS.characterId);
    this.hud = new Hud(this);
    this.playerInput = new PlayerInput(this);
    if (this.travel) this.cameras.main.fadeOut(0);
    this.updateLocation(false);

    void this.connectMultiplayer();
  }

  private async connectMultiplayer(): Promise<void> {
    const options = {
      characterId: DEV_OPTIONS.characterId,
      interpolationDelayMs: DEV_OPTIONS.interpolationDelayMs,
      map: { id: this.map.id, collision: this.map.world.collision, fingerprint: this.map.fingerprint },
    };
    try {
      this.connection = await GameConnection.connect({ ...options, travelTicket: this.travel?.ticket }, this);
      this.connectionStatus = "Connected";
    } catch (error) {
      console.error(this.travel ? "Travel ticket refused:" : "Could not connect to Ashenweave:", error);
      if (this.travel) {
        // The ticket expired or was refused: join the map at its default
        // spawn rather than leaving the player nowhere.
        try {
          this.connection = await GameConnection.connect(options, this);
          this.connectionStatus = "Connected (arrived at the map's entrance)";
        } catch (retryError) {
          console.error("Could not connect to Ashenweave:", retryError);
        }
      }
      if (!this.connection) this.connectionStatus = "Offline — multiplayer unavailable";
    }

    // Only now leave the previous map, so a failed join never strands the
    // player between rooms.
    this.previous?.leave();
    this.previous = undefined;
    this.updateLocation(true);
    if (this.travel) this.cameras.main.fadeIn(TRAVEL_FADE_MS);
  }

  // --- ConnectionListener

  localCharacterChanged(characterId: string): void {
    this.setLocalCharacter(characterId);
  }

  remotePlayerJoined(sessionId: string, player: PlayerSnapshot): void {
    this.remoteViews.set(sessionId, new CharacterView(this, getCharacter(player.characterId), {
      name: player.name,
      ringColor: REMOTE_RING_COLOR,
    }));
  }

  remotePlayerLeft(sessionId: string): void {
    this.remoteViews.get(sessionId)?.destroy();
    this.remoteViews.delete(sessionId);
  }

  remotePlayerAttacked(sessionId: string): void {
    this.remoteViews.get(sessionId)?.attack();
  }

  mapMismatch(): void {
    console.error(`Map ${this.map.id} differs from the server's copy`);
    this.connectionStatus = "Map out of date — reload the page";
    this.refreshStatus();
  }

  travelOrdered(order: TravelOrder): void {
    if (this.leaving || !this.connection) return;
    if (!isMapId(order.toMap)) {
      console.error(`Server sent us to unknown map ${JSON.stringify(order.toMap)}`);
      return;
    }
    // Stop sending input and stop listening to this map; the connection is
    // left only after the destination has been joined (connectMultiplayer).
    this.leaving = true;
    const previous = this.connection;
    previous.detach();
    this.connection = undefined;
    this.connectionStatus = "Travelling…";
    this.refreshStatus();

    this.cameras.main.fadeOut(TRAVEL_FADE_MS);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      const data: SceneData = { mapId: order.toMap as MapId, travel: order, previous };
      this.scene.restart(data);
    });
  }

  disconnected(): void {
    this.connection = undefined;
    this.connectionStatus = "Disconnected — reload to rejoin";
    this.refreshStatus();
  }

  // ---

  private setLocalCharacter(characterId: string | undefined): void {
    const definition = getCharacter(characterId);
    if (this.player && definition.id === this.localCharacterId) return;

    const facing = this.player?.currentFacing;
    this.player?.destroy();

    this.player = new CharacterView(this, definition, {
      ringColor: LOCAL_RING_COLOR,
    });
    this.localCharacterId = definition.id;
    if (facing) this.player.setFacing(facing);

    this.updatePlayerScreenPosition();
    this.cameras.main.startFollow(this.player.container, true, 0.08, 0.08);
    // Start on the player rather than gliding over from wherever the camera was.
    this.cameras.main.centerOn(this.player.container.x, this.player.container.y);
  }

  private updatePlayerScreenPosition(): void {
    const screen = toScreen(this.playerGrid.x, this.playerGrid.y);
    this.player?.setPosition(screen.x, screen.y);
  }

  // Tracks which named place the player is in; announces it on arrival.
  private updateLocation(announce: boolean): void {
    const location = locationAt(this.mapId, this.map.world, this.playerGrid);
    if (location?.id === this.location?.id && !announce) return;
    const entered = location !== undefined && location.id !== this.location?.id;
    this.location = location;
    this.refreshStatus();
    if (location && (announce || entered) && this.connection) {
      this.hud.announce(location.displayName, REGIONS[MAPS[this.mapId].regionId].displayName);
    }
  }

  private refreshStatus(): void {
    this.hud.setStatus(`${this.location?.displayName ?? this.map.world.displayName}  •  ${this.connectionStatus}`);
  }

  update(time: number, delta: number): void {
    const player = this.player;
    if (!player) return;
    const { dx, dy } = this.leaving ? { dx: 0, dy: 0 } : this.playerInput.direction();

    // Local animation follows input immediately so it feels responsive.
    player.setMoving(dx !== 0 || dy !== 0);
    player.setFacing(facingFromVector(dx, dy, player.currentFacing));

    this.attackCooldown = Math.max(0, this.attackCooldown - delta);
    if (this.playerInput.consumeAttack() && this.attackCooldown === 0 && !this.leaving) {
      this.attackCooldown = Math.max(ATTACK_COOLDOWN_MS, ATTACK_DURATION_MS);
      player.attack();
      this.connection?.sendAttack();
    }

    // Local movement: predicted immediately and corrected by the server.
    const predicted = this.connection?.update(time, dx, dy);
    if (predicted) {
      this.playerGrid = predicted;
      this.updatePlayerScreenPosition();
      this.updateLocation(false);
    }

    player.update(delta);

    for (const [sessionId, view] of this.remoteViews) {
      const sample = this.connection?.remoteSample(sessionId);
      if (sample) {
        const screen = toScreen(sample.x, sample.y);
        view.setPosition(screen.x, screen.y);
        view.setFacing(sample.facing);
        view.setMoving(sample.isMoving);
      }
      view.update(delta);
    }
  }
}
