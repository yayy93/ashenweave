# Babylon.js 3D prototype: architecture

**Status:** prototype for review (approved 2026-11-13: Babylon.js,
browser-first). The Phaser client stays the working game; nothing here
replaces it.

## Shape

```
apps/client-babylon/        New browser client (Vite + TypeScript + Babylon.js)
  src/                      Rendering, camera, input, HUD; no game rules
  public/assets/third-party CC0 assets, with CREDITS.json (see ASSETS.md)
shared/scenes/              3D map layouts (plain TypeScript): terrain height,
                            buildings, props, NPC markers, interactions.
                            Builds the same WorldMap the server uses.
apps/server/                Unchanged rooms and systems; one new room type,
                            map-highland-village-3d, built from the layout
src/net/GameConnection.ts   Reused as is by the 3D client (it has no Phaser
                            code): prediction, smoothing, travel orders
```

## What is reused, and what is adapted

| Part | Status |
|---|---|
| Colyseus rooms, the fixed 20 Hz loop, server-authoritative movement, jitter buffer, input budget | **Reused unchanged.** The 3D village is one more map room. |
| `GameConnection`: prediction, reconciliation, remote smoothing | **Reused unchanged** through a relative import. It should move into a shared client package before a full migration. |
| Shared movement rule and collision (`shared/movement.ts`, `shared/maps/collision.ts`) | **Reused, on the ground plane.** Movement stays two-dimensional in metres (map x is east, map y is south); the client places characters at `terrainHeight(x, y)`. |
| Collision data | **Adapted.** 3D maps don't come from Tiled. The layout in `shared/scenes/` generates collision footprints: the round walls as rings of wall segments with a real doorway gap, plus circles and rectangles for trees, rocks, stalls and the well. Server and client build them from the same code, so the collision fingerprint check still holds. |
| Map travel (tickets, exits, link checks) | **Compatible.** Scene maps go through the same `loadMap` and link checks. The prototype has a single 3D map, so there is no 3D-to-3D travel yet. |
| World hierarchy | **Kept.** The 3D map belongs to the Watchtower Highlands region (`SCENE_MAPS` in `shared/regions.ts`). |

## What 2D collision can't do, and what that means

The server model is **2.5D**: positions are on the ground plane and height
comes from the terrain. That covers walking on gentle terrain, through
doorways and around obstacles. It can't express:

- slopes too steep to climb (they need walkability rules or blocked cells);
- bridges or floors above other floors, where two heights share one position;
- jumping, ladders and vertical combat (attacks from above);
- line of sight through 3D geometry (for ranged combat and NPC awareness).

When those features arrive, the plan is:

- a height-aware walkable mesh (navmesh) exported from the scene;
- a vertical coordinate in the synchronised state.

Until then the prototype keeps terrain gentle and blocks the hills with a
boundary.

## Rendering

| Area | Approach |
|---|---|
| Engine | WebGPU where supported, else WebGL 2. `?engine=webgl` forces WebGL 2. |
| Lighting | A CC0 sky map lights the scene (image-based lighting) and draws the sky; a sun casts cascaded shadows; distance fog. ACES tone mapping, light bloom and anti-aliasing. |
| Terrain | A height-mapped mesh with physically based (PBR) grass. Cobbled plaza and earth paths are meshes laid over the terrain with soft edges. |
| Buildings | Original procedural geometry (stone walls, timber porch, golden thatch) with CC0 PBR textures. The Elder's Hall has a real doorway and interior. |
| Vegetation | Procedural flat-crowned acacias; CC0 shrubs, flowers and rocks; procedural grass clumps as thin instances. |
| Characters | CC0 Quaternius mannequin with idle, walk and jog blended by speed; tinted by character ID. |
| Interface | HTML overlay: status, name labels, interaction prompt, dialogue. |

## Running it

```
cd apps/client-babylon && npm install && npm run dev   # http://localhost:5180
cd apps/server && npm run dev                          # the game server (port 2567, needs Node 24)
```

The page opens on the main menu: character selection and creation, then the
world (see `docs/PERSISTENCE.md`). The options below skip the menus and play
an unsaved preset character, as the prototype did.

Useful URL options:

| Option | Effect |
|---|---|
| `?character=royal-guard` | Skip the menus (unsaved preset character) |
| `?character=highland-scout` | Skip the menus, second preset |
| `?engine=webgl` | Force WebGL 2 |
| `?offline=1` | No server |
| `?debugCollision=1` | Draw collision outlines on the ground |
| `?ssao=1` | Ambient occlusion |
| `?renderScale=1` | Render resolution multiplier |

Assets are fetched with `python3 tools/assets/fetch_babylon_prototype_assets.py`.
The sources and licences are in `apps/client-babylon/ASSETS.md`.

## Results (2026-11-13)

All screenshots are from the running game, in `docs/screenshots/babylon-prototype/`.

**Automated tests:**

| Run | Result |
|---|---|
| Unit tests | 62/62 |
| Integration tests | 34/34 at normal latency and 34/34 at 150 ms simulated latency |
| New: shared 3D map | Client and server collision identical, hall doorway open, walls closed, interior reachable, NPCs reachable, bowl boundary, flat plaza and hall floor |
| New: 3D village room | Two clients, server-validated appearances, collision with the well |

The server type-check and both client builds pass.

**Real browser, two 3D clients on the game server:**

- Each client sees the other.
- Movement matches: final positions identical, a difference of 0.
- The walking state, the appearance tint and the attack animation come through.
- No console errors.

**Interaction, with real key presses:**

- The prompt appears near Elder Akilu.
- E opens, advances and closes the dialogue.
- The player walks through the doorway into the hall. Its roof fades out inside, the back wall stops them, and so does the centre pole.

**Performance, measured in headless Chrome on the development Mac:**

| | Load to first frame | Close view (14 m) | Zoomed out (30 m) |
|---|---|---|---|
| WebGPU, 1920×1080 | 2.7–5.1 s (warm cache) | 60 fps | ~~120~~ 60 fps |
| WebGL 2, 1920×1080 | 2.7–4.3 s | 60 fps | ~~120~~ 60 fps |

**Correction (visual fidelity milestone):** the 120 fps zoomed-out figures
were double-counted. The measurement script started a second frame counter
for its second reading. The real figure was about 60 fps.

- 60 fps is the display cap.
- Cascaded shadows were the main cost. Small plants no longer cast them, which took the close view from 29 to 60 fps.
- High-density screens render at up to 1.5× by default, which is not yet measured. Measure on your own machines before drawing conclusions.

**Download size:**

- JavaScript: 6.3 MB (1.4 MB compressed). It imports all of Babylon.js; side-effect-free imports would shrink it a lot.
- Assets: about 110 MB, uncompressed 2k textures and glTF.
- Before any public build: compressed textures (KTX2/Basis), meshopt or Draco geometry, and 1k textures where the camera allows.

## Visual evaluation against the concept

`00-concept-vs-prototype.png` puts the concept painting next to the running game.

| Criterion | Where the prototype stands | What closes the gap |
|---|---|---|
| Architecture and materials | **Credible start.** Real stone and thatch PBR materials, believable round houses with depth and shadow, a walkable doorway and interior. Placeholder-grade: the roofs are smooth cones with no layered thatch fringe; there's no carved timber, wall plaster, door or window detail; the porch awning is one flat plane. | Modelled buildings in Blender, or a commissioned or purchased Highland kit: thatch with real overhang, carved posts and lintels, doors, wall variation, a modular kit for more buildings. |
| Terrain and vegetation | **Partly there.** Gentle elevation, a ring of hills, soft-edged cobbles and paths, warm grass. Placeholder: the grass texture repeats in visible patches; acacia crowns are leaf cards that look flat from above; the CC0 shrubs and flowers are South African species, very dense in triangles, and some read as dark weeds; there's no aloe, red-hot poker or other Highland plant from the concept. | Terrain blending with several layers (grass, dry grass, earth, rock), properly made acacias and Highland plants with levels of detail, and painted texture variation. |
| Density and depth | **Far below the concept.** The concept is packed with pots, baskets, rugs, produce, crops, flowers and people. The prototype has the layout but a fraction of the clutter, and its teff field barely reads. | Many more props (pots, baskets, firewood, rugs, tools, crops), each needing models; an asset-scattering pass. |
| Character proportions | **Correct proportions, no costume.** The CC0 mannequin is a realistic adult figure with good idle, walk, jog, attack and talk animations, but it is a faceless tinted mannequin. | The largest single gap. Costumed, rigged Highland characters (Royal Guard, elders, villagers) with hair, faces and equipment, built for the customisation system. Modelling or commissioning is unavoidable. |
| Lighting and shadows | **Closest to the concept.** Warm sun from the north-west, soft cascaded shadows including leaf shadows, sky lighting, ACES tone mapping, haze, flickering firelight. Missing: the concept's saturated golden-hour grade, contact shadows (SSAO is off by default) and bounce light. The faded roof stops shadowing the interior. | Colour grading with a lookup table, ambient occlusion where affordable, interior light that keeps the roof's shadow. |
| Camera composition | **Matches the concept's angle when zoomed out.** The concept frames closer, with a wider lens and trees framing the edges. Trees right in front of the camera can block the view (they should fade out). | Fading occluders near the camera, tuned zoom levels and framing. |
| Cohesion and performance | **Cohesive palette and lighting; performance is fine on this Mac.** Cohesion is limited by mixing CC0 assets from different sources with simple procedural geometry. | A single art pipeline for every asset: one kit, one texel density, one style guide (Art Bible revision for 3D). |

**Conclusion.** Babylon.js delivers the technical part of the look:

- physically based materials;
- sun and sky lighting, shadows and haze;
- dense instanced vegetation;
- a 3D camera, at 60 fps in a browser on both WebGPU and WebGL;
- the existing multiplayer stack, working unchanged.

What separates this scene from the concept is **art production, not
engine capability**: costumed characters, modelled Highland buildings and
props, Highland plants and far more environmental detail. None of that can
come from free stock assets.

## Known issues and limitations

- No travel between 3D maps yet. There is only one 3D map; the travel system is compatible but untested in 3D.
- The 2.5D server model can't express steep slopes, stacked floors, jumping or 3D line of sight (see above).
- A faded roof stops shadowing the hall's interior.
- Trees near the camera can block the view.
- The interaction prompt and dialogue are client-only placeholders; real quests need server-side interaction.
- Character creation, persistence and accounts are not started; they are the next milestone.
- `GameConnection` is imported from the Phaser client's folder; it should move to a shared client package.
- The large JavaScript bundle and uncompressed assets (see above).


---

# Visual fidelity milestone (2026-11-13)

Screenshots: `docs/screenshots/babylon-visual-fidelity/`.

- `00-before-after-same-camera.png` uses the previous camera (`?camera=legacy`) and the same sun.
- `01-concept-vs-new-default-view.png` compares the concept with the new default camera.

## What changed

**Camera.**

- Closer by default: 11 m instead of 15.
- Zoom range 6.5–26 m.
- A lower, more cinematic angle when close; steeper when zoomed out.
- Looks a few metres ahead of the player, so buildings stay in frame.
- `?camera=legacy` reproduces the old framing for comparisons.

**Light.**

- Brighter, warmer sun.
- More exposure and contrast.
- Colour grading: more saturation, warm highlights, cool shadows.
- Deeper haze.

**Ground.**

- Soft patches of dry grass, rocky soil and trodden earth (at doors) break up the grass texture's repeat.
- Low-poly fieldstones edge the plaza and main roads.
- Grass in drifts rather than an even carpet: 70,000 clumps in culled chunks, hidden beyond 55 m.

**Density.**

- Clay pots, baskets, firewood, barrels, bowls, crates and lanterns (CC0).
- Small fenced gardens.
- A golden teff field fenced in the right foreground, as in the concept.
- Aloe rosettes, red-hot pokers and daisy drifts, made in code as Highland plants.

**Trees.**

- Acacias with forked limbs and layered sub-crowns, darker underneath.
- A low-detail crown version beyond 70 m.

**Occlusion.**

- Roofs, walls and tree crowns between the camera and the player fade out.
- While indoors, the roof fades and keeps shading the interior through a hidden shadow-only copy.

**Performance techniques.**

- Thin instances for grass, leaves and flowers; GPU instances for props.
- Levels of detail for crowns and grass chunks.
- Selective shadows: trees, buildings, characters and large props only.

## Characters (Stage 3 foundation)

| Part | Status |
|---|---|
| Modular characters | CC0 Quaternius base bodies (male and female), hairstyles and outfit parts (Peasant, Ranger), all on one 65-joint skeleton. Each part is bound to the character's skeleton at runtime. Under clothing, only the base body's head is kept, so skin doesn't show through. |
| Animations | Idle, walk, jog, run (sprint), attack, hit, death, interact and talk. Retargeted at runtime from the Universal Animation Library with Babylon 9's `AnimatorAvatar`. Blended by speed; the body turns smoothly to any direction, so the eight directions and diagonals work. |
| Equipment | Hand sockets (`hand_r`, `hand_l`). A placeholder spear and round shield, made in code, follow the hands after each animation update. |
| Appearance data | `shared/appearance.ts`: body, outfit, palette, hair, beard, hair colour, skin tone, main hand, off hand. Validated, with unit tests. Presets per character ID and NPC role, ready for character creation and syncing in Stage 5. |
| Highland palette | Derived recolours of the outfit textures: ivory Peasant, indigo Ranger. |
| Character lab | `character.html`: presets and appearance toggles, all animations, the eight directions, a turntable. Used for the character screenshots `20`–`22`. |

## Comparison with the concept

1. **What improved.** Closer, more cinematic framing; warmer, brighter light and colour grade; varied ground; edged plaza and roads; noticeably more village life (pottery, baskets, firewood, gardens, the teff field, aloes, red-hot pokers, daisies); fuller acacias; dressed, animated characters with spear and shield instead of grey mannequins; no camera obstruction; correct interior shadow.
2. **What still looks noticeably different.**
   - **Buildings:** smooth code-built cones and walls, against the concept's layered thatch, carved posts and detailed stonework.
   - **Density:** the concept is far denser (rugs, produce heaps, many more plants and people).
   - **Characters:** stylised European-fantasy outfits recoloured, not Highland garments; faces are simple.
   - **Ground and plants:** grass clumps still read as patches up close; the CC0 shrubs are South African species.
   - **Colour:** the concept's saturated, painterly golden light is not fully matched.
   - **Sky:** the sky and distant cliffs with waterfalls are absent from the default view.
3. **Still placeholders.** The Elder's Hall and round houses, well, stalls, benches, stele, fences, banners (all built in code); acacias, aloes and red-hot pokers (made in code); the spear and shield; the outfits (CC0, recoloured); the attack animation (a sword swing, not a spear thrust); the CC0 shrubs and flowers.
4. **Tools and modelling needed.** See `docs/art/3D_PRODUCTION_SPECS.md`:
   - a production Elder's Hall: a commissioned artist, or Blender scripting now with a commission later;
   - Highland costume parts and grip-socketed equipment on the existing skeleton;
   - spear and shield animations;
   - image-to-3D for props;
   - glTF-Transform or gltfpack for compression.
5. **Performance and download size.**

   | Engine | Close (7 m) | Default (11 m) | Zoomed out (24 m) | Load to first frame |
   |---|---|---|---|---|
   | WebGPU | 60 fps | 60 fps | 60 fps | 3.2 s |
   | WebGL 2 | 60 fps | 60 fps | about 50 fps | 5.3 s |

   - Measured in headless Chrome on this Mac at 1920×1080, with the display cap at 60. Two clients at once: 54–55 fps each.
   - **Downloads: 182 MB of assets** (Poly Haven textures 72 MB, models 53 MB, characters 45 MB, sky 4.5 MB), plus 6.3 MB of JavaScript (1.4 MB compressed). Far too large for public play.
   - The fix is KTX2/Basis textures, meshopt geometry, 1k textures where the camera allows, and loading by area. It needs glTF-Transform or gltfpack, which require your approval.

**The visual milestone is not complete.** The scene is clearly better, but it
does not match the concept; the remaining gap is art production.
