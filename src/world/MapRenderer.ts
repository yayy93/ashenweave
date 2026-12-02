import Phaser from "phaser";
import { LayerNames } from "../../shared/maps/loadTiledMap";
import { gidWithoutFlags, isFlippedHorizontally, type TiledLayer, type TiledMapTileset, type TiledObjectGroup, type TiledTileset } from "../../shared/maps/tiled";
import type { CollisionMap } from "../../shared/maps/WorldMap";
import { textureKeyFor, type LoadedMap } from "./MapAssets";
import { TILE_SIZE } from "./projection";

// Tile layers draw beneath everything that moves; layers with the
// "aboveCharacters" property (e.g. canopies) draw over them.
const GROUND_DEPTH = -100_000;
const ABOVE_CHARACTERS_DEPTH = 900_000;
const DEBUG_DEPTH = 950_000;

// Layers that carry data, never pixels.
const DATA_LAYERS = new Set<string>([LayerNames.collision, LayerNames.spawns, LayerNames.markers, LayerNames.exits, LayerNames.locations]);

type EmbeddedTileset = TiledTileset & { firstgid: number };

// Draws a Tiled map: tile layers through Phaser's tilemap renderer, placed
// objects (trees, buildings...) as images depth-sorted with characters by
// their base, so you can walk behind a house and in front of it.
// Visual only: collision comes from the shared map data the server uses.
export class MapRenderer {
  private readonly scene: Phaser.Scene;
  private readonly map: LoadedMap;

  constructor(scene: Phaser.Scene, map: LoadedMap) {
    this.scene = scene;
    this.map = map;
  }

  draw(): void {
    // Tiled's map background colour fills everything no tile covers (set on
    // every map, so a dungeon's darkness doesn't follow the player out).
    const gameBackground = this.scene.game.config.backgroundColor;
    this.scene.cameras.main.setBackgroundColor(this.map.tiled.backgroundcolor
      ?? (typeof gameBackground === "string" ? gameBackground : gameBackground.color));
    this.drawTileLayers();
    this.drawObjects();
  }

  private drawTileLayers(): void {
    const key = `tilemap:${this.map.id}`;
    if (!this.scene.cache.tilemap.exists(key)) {
      this.scene.cache.tilemap.add(key, { format: Phaser.Tilemaps.Formats.TILED_JSON, data: this.map.tiled });
    }
    const tilemap = this.scene.make.tilemap({ key });

    // Only tilesets drawn from one sheet image can back tile layers;
    // image-collection tilesets are for placed objects.
    const tilesets = this.embeddedTilesets()
      .filter((set) => set.image)
      .map((set) => tilemap.addTilesetImage(set.name, textureKeyFor(set.image!)))
      .filter((set): set is Phaser.Tilemaps.Tileset => set !== null);

    tilemap.layers.forEach((layerData, index) => {
      const name = layerData.name.split("/").pop()!;
      if (DATA_LAYERS.has(name) || !layerData.visible) return;
      const layer = tilemap.createLayer(layerData.name, tilesets, 0, 0);
      const above = layerData.properties && (layerData.properties as { name: string; value: unknown }[])
        .some((p) => p.name === "aboveCharacters" && p.value === true);
      layer?.setDepth((above ? ABOVE_CHARACTERS_DEPTH : GROUND_DEPTH) + index);
    });
  }

  private drawObjects(): void {
    const tilesets = this.embeddedTilesets();
    const findTile = (gid: number) => {
      const id = gidWithoutFlags(gid);
      const set = [...tilesets].reverse().find((s) => s.firstgid <= id);
      const tile = set?.tiles?.find((t) => t.id === id - set.firstgid);
      return tile?.image ? tile : undefined;
    };

    for (const layer of objectLayers(this.map.tiled.layers)) {
      if (DATA_LAYERS.has(layer.name) || layer.visible === false) continue;

      for (const object of layer.objects) {
        if (!object.gid || object.visible === false) continue;
        const tile = findTile(object.gid);
        if (!tile) {
          console.warn(`${this.map.id}: object ${object.id} uses a tile without its own image; only image-collection tilesets can be placed as objects`);
          continue;
        }
        // Tile objects are anchored at their bottom-left corner; the bottom
        // edge is where the object meets the ground, so it sets the depth.
        this.scene.add.image(object.x, object.y, textureKeyFor(tile.image!))
          .setOrigin(0, 1)
          .setDisplaySize(object.width || tile.imagewidth!, object.height || tile.imageheight!)
          .setFlipX(isFlippedHorizontally(object.gid))
          .setDepth(object.y);
      }
    }
  }

  // Outlines everything that blocks movement (dev: ?debugCollision=1).
  drawCollisionDebug(collision: CollisionMap): void {
    const g = this.scene.add.graphics().setDepth(DEBUG_DEPTH);
    g.fillStyle(0xff3030, 0.28);
    for (let i = 0; i < collision.blockedTiles.length; i++) {
      if (!collision.blockedTiles[i]) continue;
      g.fillRect((i % collision.width) * TILE_SIZE, Math.floor(i / collision.width) * TILE_SIZE, TILE_SIZE, TILE_SIZE);
    }
    g.lineStyle(2, 0xffe040, 0.9);
    g.fillStyle(0xffe040, 0.22);
    for (const shape of collision.shapes) {
      switch (shape.kind) {
        case "circle":
          g.fillCircle(shape.cx * TILE_SIZE, shape.cy * TILE_SIZE, shape.r * TILE_SIZE);
          g.strokeCircle(shape.cx * TILE_SIZE, shape.cy * TILE_SIZE, shape.r * TILE_SIZE);
          break;
        case "ellipse":
          g.fillEllipse(shape.cx * TILE_SIZE, shape.cy * TILE_SIZE, shape.rx * 2 * TILE_SIZE, shape.ry * 2 * TILE_SIZE);
          g.strokeEllipse(shape.cx * TILE_SIZE, shape.cy * TILE_SIZE, shape.rx * 2 * TILE_SIZE, shape.ry * 2 * TILE_SIZE);
          break;
        case "rect":
          g.fillRect(shape.x * TILE_SIZE, shape.y * TILE_SIZE, shape.width * TILE_SIZE, shape.height * TILE_SIZE);
          g.strokeRect(shape.x * TILE_SIZE, shape.y * TILE_SIZE, shape.width * TILE_SIZE, shape.height * TILE_SIZE);
          break;
        case "polygon": {
          const points = shape.points.map((p) => new Phaser.Math.Vector2(p.x * TILE_SIZE, p.y * TILE_SIZE));
          g.fillPoints(points, true);
          g.strokePoints(points, true);
          break;
        }
      }
    }
  }

  private embeddedTilesets(): EmbeddedTileset[] {
    return this.map.tiled.tilesets.filter((set: TiledMapTileset): set is EmbeddedTileset => !("source" in set));
  }
}

function objectLayers(layers: TiledLayer[]): TiledObjectGroup[] {
  return layers.flatMap((layer) =>
    layer.type === "group" ? objectLayers(layer.layers) : layer.type === "objectgroup" ? [layer] : []);
}
