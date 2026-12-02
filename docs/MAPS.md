# Maps and the Tiled workflow

Ashenweave's world is built in [Tiled](https://www.mapeditor.org/) (free,
version 1.10 or newer). The game reads Tiled's own files directly: there is
no export step. The server and the browser load **the same files** through
the same loader (`shared/maps/loadTiledMap.ts`), so what blocks you on
screen is exactly what the server enforces.

## World structure

```
Kingdom            highland-kingdoms        (shared/regions.ts: KINGDOMS)
  Region           watchtower-highlands     (REGIONS)
    Map            watchtower-outskirts     (MAPS -> a .tmj file)
      Location     highland-village         (LOCATIONS -> a map, or an area of one)
```

Each map runs in its own multiplayer room (`map-<id>`). Players travel
between maps through **exits** (see "Travel between maps").

The first region:

```
                 Highland Village ── old road ── The Forgotten Watchtower
                 (watchtower-outskirts, west)    (watchtower-outskirts, north-east)
                        │ southern road                │ tower doorway
                 Highland Wilderness              Watchtower Dungeon
                 (highland-wilderness)            (watchtower-dungeon)
```

The outskirts map holds two of the four locations: the village and the
tower were designed as one walkable area, joined by the old road. The
wilderness and the dungeon are maps of their own.

## Files and naming

Everything is lowercase kebab-case.

| What | Where |
|---|---|
| Maps | `public/assets/maps/<kingdom-or-group>/<map-id>.tmj` |
| Tilesets | `public/assets/tilesets/<tileset-name>.tsj` |
| Tileset images | `public/assets/tilesets/<tileset-name>.png` (one sheet) or `public/assets/tilesets/<tileset-name>/<prop-name>.png` (one image per prop) |
| Registration | `shared/regions.ts` |

Current maps:

| Map | Contents |
|---|---|
| `highland-kingdoms/watchtower-outskirts.tmj` | Highland Village and the Forgotten Watchtower (default map) |
| `highland-kingdoms/highland-wilderness.tmj` | South of the village: shepherds' camp, ash stones, hyena hollow, the closed lowland road |
| `highland-kingdoms/watchtower-dungeon.tmj` | Beneath the tower: entrance hall, pillared hall with the guardian's dais, two side chambers |
| `test-grounds/legacy-frontier.tmj` | The original 20x20 area, kept unchanged for the automated tests; don't redesign it |
| `test-grounds/travel-test-west.tmj`, `travel-test-east.tmj` | Two meadows joined by exits, for the travel tests |

The wilderness and dungeon layouts are placeholders built from the same
placeholder tilesets; the dungeon leaves solid rock undrawn (dark).

Current tilesets (placeholder art, see below): `highlands-terrain` (ground
tiles with a terrain brush) and `highlands-props` (trees, rocks, buildings,
ruins, mountains...).

## Map settings

Map → Map Properties:

- Orientation **Orthogonal**, **Infinite unticked**.
- Tile size **64 × 64** (one tile = one movement unit).
- Tile Layer Format **CSV**.
- Custom property `displayName` (string): shown in the HUD where no
  location applies.
- Background colour (optional): shown wherever no tile is drawn, e.g. the
  near-black around the dungeon's halls.

Keep tilesets **external** (`.tsj`, shared between maps); don't embed them.
The loader rejects maps that break these rules with a message naming the
file and problem (see "When a map won't load").

## Layers

Layer names are fixed words with special meaning; other names are free for
drawing. Group layers are fine for organising.

| Layer | Type | Purpose |
|---|---|---|
| `ground` (any other name) | Tile | Drawn under characters, in layer order. Add the bool property `aboveCharacters` to draw a tile layer over characters (canopies, arches). |
| `collision` | Tile, **hidden** | Every painted tile blocks its whole square. Paint with the red `collision-marker` tile. Never drawn in game. |
| `objects` (any other name) | Object | Placed props (trees, buildings...). Drawn in game, sorted with characters by their bottom edge, so players walk behind and in front of them. |
| `collision` | Object, **hidden** | Extra collision shapes: rectangles, ellipses, polygons. |
| `spawns` | Object | Points where players appear. One must be named `default` (joining without travelling); others (e.g. `south-road`) are arrival points for exits. |
| `markers` | Object | Points for things that come later: NPC spots, gathering places, landmarks. Name = which one (`village-elder`); Class = kind (`npc`, `gathering`, `landmark`, `point-of-interest`, `boss-arena`); extra details as custom properties (e.g. `role`). |
| `exits` | Object | Rectangles that take a player to another map. Properties `toMap` (map ID) and `toSpawn` (spawn name on that map). Without `toMap`, a closed road (data only). |
| `locations` | Object | Named rectangles for places within a map (e.g. `highland-village`), listed in `LOCATIONS` in `shared/regions.ts`. Optional: a location without an area is the whole map. |

## Travel between maps

An exit with `toMap` set is **open**. When the server sees a player standing
inside it, it stops them and sends them on; they arrive at `toSpawn` on the
destination map (`default` if empty), keeping their name and character.

Rules, checked when the server starts (it refuses to start otherwise) and by
`npm test`:

- `toMap` must be a registered map and `toSpawn` a spawn on it.
- An arrival spawn must not be inside an open exit, or players would be sent
  straight back.
- Every open exit must be reachable on foot from every spawn of its map.

Make exits generous: a player sliding along a wall or a curved footprint
should still walk into them. The watchtower doorway covers the whole front
of the tower's base for this reason. For a road leaving at the map edge,
draw the exit across the road's full width, touching the edge.

Every exit should have a way back: put a spawn on the destination map next
to its return exit, and link the return exit to a spawn just outside this
one.

## Collision

There are three ways to make something solid; use whichever fits:

1. **Paint the `collision` tile layer** for terrain: cliffs, map borders,
   water, sealing a pass.
2. **Mark a terrain tile as solid**: in the tileset, give the tile the bool
   property `collides = true` (the `crag` tile has it). It then blocks
   wherever it is painted, on any tile layer.
3. **Shapes** for objects:
   - **Per prop, once:** open the `highlands-props` tileset, select a prop,
     and draw its footprint in Tiled's **Tile Collision Editor**. Every copy
     of that prop placed on any map inherits it, moved, scaled and flipped
     with the object. Draw the footprint at ground level (the base of a
     trunk or wall), not the whole picture, so players can walk behind tall
     objects.
   - **One-off:** draw a shape on the hidden `collision` object layer.
   - **Switch off** a prop's collision on one placed copy with the bool
     property `collides = false` (the legacy test map does this).

Players are points; make footprints a little larger than the art so
characters don't overlap it.

**Collision groups** say what kind of obstacle a shape is: the shape's
`group` property, else its Class, else `solid`. Fences, benches and the
fire pit use `low`. Today everything blocks walking; later systems
(projectiles, swimming) can treat groups differently.

**Not supported** (the loader refuses them): rotated shapes or objects,
polylines and points as collision, infinite maps, compressed tile layers.
Collision shapes drawn on *terrain* tiles are ignored; use `collides`.

## Placing props

Use **Insert Tile** (T) with the `highlands-props` tileset. Props are anchored
at their bottom-left corner. Flip horizontally (X) freely for variety; don't
rotate. Resizing a prop scales its collision with it. The prop's name is the
`name` property on its tileset tile.

## Painting ground

The `highlands-terrain` tileset has a corner terrain set, **Highland
ground**, with four terrains: Grass, Earth (roads and paths), Cobble (plazas)
and Rock (highland scree). In the Terrain Sets panel pick a terrain and paint;
Tiled chooses the blending tiles. The single tiles after the terrain block
(flowers, tall grass, teff fields, crag, collision marker) are placed with
the normal stamp brush.

## Adding a new map

1. In Tiled: File → New Map, with the settings above, saved as
   `public/assets/maps/<group>/<map-id>.tmj`.
2. Map → Add External Tileset: `highlands-terrain.tsj` and `highlands-props.tsj`.
3. Create the layers you need, at least `ground` and `spawns` with a
   `default` point.
4. Add the map to `MAPS` in `shared/regions.ts` (and its region and kingdom
   if new).
5. Restart the game server and open `http://localhost:5173/?map=<map-id>`.
6. Run `npm test`: every registered map is loaded and checked.

## Testing your edits

- **The server loads maps when it starts.** After saving a map or tileset in
  Tiled, restart the server (`Ctrl+C` and `npm run dev` in `apps/server`) and
  reload the browser. If the browser and server copies differ, the HUD says
  "Map out of date — reload the page".
- `?debugCollision=1` outlines everything that blocks movement: red for
  blocked tiles, yellow for shapes.
- `?map=<map-id>` opens a specific map.

## When a map won't load

The server refuses to start, and the browser console shows the reason, e.g.

```
assets/maps/highland-kingdoms/watchtower-outskirts.tmj: layer "collision", object 12 is rotated; rotation is not supported
```

Fix it in Tiled and save. Other messages point at the setting to change
(e.g. "set Tile Layer Format to CSV in Map Properties").

## Placeholder art

Every tileset image under `public/assets/tilesets/` is a **placeholder**,
generated by `tools/art/build_placeholder_tilesets.py`. The props draw on the
Highland Kingdoms brief (round thatched houses, carved stelae, flat-topped
ambas, juniper, acacia and giant lobelia) but are not final art direction.

To replace one, draw the final image at the same pixel size and overwrite the
PNG; maps refer to tiles, not pixels, so no map changes are needed. If the
size changes, update the tile's image in Tiled's tileset editor and redraw
its collision footprint.

The generators (`tools/art/build_placeholder_tilesets.py`,
`tools/maps/build_starter_maps.py`, `tools/maps/build_region_maps.py`) are
a bootstrap. They refuse to overwrite existing files without `--force`; once
tilesets or maps have been edited by hand or have real art, don't run them.
(`build_starter_maps.py` was re-run to link the outskirts' exits, after
checking that the maps had not been edited since they were generated.)
