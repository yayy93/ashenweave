  ` # Ashenweave Art Bible

**Version:** 0.2. The direction and the decisions in §10 are approved. The proof-of-concept assets are not yet approved.
**Visual direction:** Detailed Illustrated Realism
**Applies to:** every asset that appears in the game — terrain, props, buildings,
characters, creatures, effects, portraits and interface.

This document defines what Ashenweave looks like. The companion document
`docs/ART_PIPELINE.md` defines how assets are produced and integrated.

`docs/GAME_DESIGN_DOCUMENT.md` §15 points here. On visual matters, this
Bible takes precedence.

---

## 1. Visual identity

### 1.1 One sentence

> A painted, believable fantasy world seen from above: natural materials, real
> light, and lived-in places, with gameplay that always reads at a glance.

### 1.2 Pillars

| Pillar | What it means in practice |
|---|---|
| **Illustrated realism** | Real-world proportions, materials and light, rendered with visible painterly brushwork. The finish is painted, not photographic and not a 3D render. |
| **Believable places** | Every building could be built from the materials around it. Every path exists because people walk it. Ruins show how they fell. |
| **Atmosphere** | One clear light source, coloured shadows, air between near and far, and weather and time of day as moods. |
| **Readable play** | Detail never competes with gameplay. Characters, enemies, interactables and danger are always the clearest things on screen. |
| **One universe** | Every kingdom differs in culture and climate, but all of them share the same camera, light, finish, proportions and interface. |

### 1.3 What Ashenweave is not

- **Not pixel art.** No visible pixel grid, no limited palettes, no nearest-neighbour scaling.
- **Not cartoon or chibi.** No oversized heads, bobble proportions, thick black outlines or flat cel colours. The "IN GAME" mock-ups in `art/reference/RoyalGuard.png` use chibi proportions; they are *not* the target.
- **Not a 3D render.** No glossy plastic shading, no default CGI lighting and no depth-of-field blur on gameplay elements.
- **Not a photo collage.** No photographic textures pasted onto shapes, and no mixed rendering styles.
- **Not a tile grid.** The 64 px grid is a construction tool. The player should never see repeating squares.

### 1.4 Using the existing reference artwork

`art/reference/Warriors.png` and `RoyalGuard.png` stay as supplied and are
never edited.

| Aspect | Canon? | Notes |
|---|---|---|
| Costume design, materials and patterns | **Yes** | White cotton with patterned borders, crimson and indigo capes, gold and bronze jewellery, round shields, spears. |
| Colour palette and warm golden light | **Yes** | The basis of the Highland palette (§3.5). |
| Character identities (Royal Guard, Meskerem, Bekele…) | **Yes** | Names are still to be corrected (see `art/reference/README.md`). |
| Front, side and back turnarounds | **Yes, as design reference** | In-game sprites are drawn from the game camera angle (§2), not as flat side elevations. |
| Rendering finish (glossy, 3D-render look) | **No** | In-game art is painted (§1.2). |
| Chibi "IN GAME" mock-ups | **No** | See §1.3. |
| Portrait style | **Partly** | Close-ups are a good basis for dialogue and UI portraits once repainted in the house finish. |

---

## 2. Camera, projection and scale

This is the most important consistency rule. Every asset is drawn for the same camera.

### 2.1 Projection

- **Top-down three-quarter view** with parallel projection: no perspective and no vanishing points.
- **Vertical surfaces** (walls, trunks, people) show their south-facing front at **full height**, using the sizes in §2.2.
- **Horizontal surfaces** (roof tops, canopy tops, plinths, the top of a stone) are seen from above, **foreshortened to 0.6 of their depth**. A circle lying on the ground or a roof becomes an ellipse 0.6 times as tall as it is wide.
- **Side walls are not visible.** A box shows its front face and its top, never its east or west face. Shading carries the volume instead: the left side is lighter and the right side darker.
- **Verticals stay vertical** on screen. Nothing leans in perspective.
- These rules are drawn into every asset's guide image (`art/source/`). If a painting disagrees with its guide, the guide wins.
- **Characters and creatures use the same camera.** They are seen slightly from above, so a little of the top of the head and the shoulders is visible and the feet sit on the ground plane. They are never drawn as a pure side elevation.

### 2.2 World scale

1 tile = 64 world pixels. These sizes are measured at 1× world scale.

| Element | Typical on-screen height | Relative to a person |
|---|---|---|
| Adult character (feet to crown) | 88 px | 1× |
| Door opening | 92–110 px | 1.05–1.25× |
| Single-storey wall top | 100–130 px | 1.15–1.5× |
| Round house to roof tip | 200 px | 2.3× |
| Juniper / acacia | 160–260 px | 2–3× |
| Landmark tower | 400+ px | 4.5×+ |
| Small creature | 30–60 px | 0.3–0.7× |
| Large creature | 130–180 px | 1.5–2× |
| Boss | 260–500 px | 3–6× |

Buildings are deliberately compressed to roughly 70% of real scale so that
villages fit on screen. Apply this compression consistently.

An object placed in Tiled has a fixed display size. A repainted asset must
fit inside its existing canvas: 256×208 for the hall, for example. Design
within that canvas rather than changing the maps.

### 2.3 Footprints and anchors

- Every object stands on the ground at the **bottom edge** of its image. The draw order is decided by that edge, so the base must be drawn there and not floating above it.
- An object's collision footprint, drawn in Tiled, must sit under the visible base. If the art is repainted, the base must still sit on the same footprint.
- Characters are anchored at the **feet, bottom centre**.

---

## 3. Light and colour

### 3.1 Canonical light

All assets are painted under **one canonical light**:

| Property | Value |
|---|---|
| Key light direction | From the **upper left** (north-west of the screen), about 45° above the horizon |
| Key light colour | Warm late-morning sun, about `#FFF1D6` |
| Fill light | Cool sky light from above, about `#9CC3DD`, weak |
| Shadow colour | Never black. Cool and desaturated: `#2B3150` at 35–55% strength |
| Cast shadows | Fall to the **lower right** (south-east), with length about 0.6× the object's height |
| Rim light | Allowed as a thin warm edge on the lit side only, to separate characters from the ground |

Lit planes face up and left; shadowed planes face down and right. Any asset
that breaks this rule is rejected in review, however good it looks alone.

### 3.2 Shadows

- **Cast shadows are separate images**, never painted into the object's image. The game draws them on the ground beneath every character, so a person who walks into a tree's shadow is shaded consistently, and shadows can change with time of day.
- **Contact shadows** (the dark, tight shadow where an object meets the ground) *are* painted into the object.
- **Ambient occlusion** belongs in creases, under eaves and between stones, painted into the asset.

### 3.3 Time of day

Assets are painted for the canonical light only. Dawn, dusk and night are
applied at runtime with a colour grade over the whole scene, adjusted shadow
strength, and light sources.

| Time | Grade | Shadows | Light sources |
|---|---|---|---|
| Dawn | Cool pink-gold, low contrast, valley mist | Long, soft | Fires fading |
| Day (canonical) | Neutral warm | As painted | None |
| Dusk | Deep amber-orange, warm highlights, violet shadows | Long, strong | Fires and windows begin to glow |
| Night | Blue-grey, desaturated, darker | Faint moon shadows | Fires, torches and windows are the main light |

Any asset with a light source (fires, torches, lit windows, glowing runes)
supplies a separate **emissive** image that the game adds at night.

### 3.4 Atmosphere

- **Atmospheric perspective** applies to distant background elements, such as mountains beyond the map edge or valleys below a cliff. These get lighter, bluer and softer with distance.
- **Fog and mist** are separate translucent layers that can drift, never painted into the ground.
- **Weather** (rain, dust, snow, falling ash) is an effect layer above everything except the interface.

### 3.5 Colour principles

- **Value first.** Each asset must read in greyscale. The gameplay value hierarchy, from brightest contrast to quietest:
  1. Characters, enemies and danger
  2. Interactables (doors, chests, gathering nodes, NPCs)
  3. Props and buildings
  4. Ground
- **The ground is the quietest layer.** It is low-contrast and mid-value, so that everything on it pops.
- **Saturation is earned.** Environments use natural, slightly muted colour. The strongest saturation belongs to character accents, magic and interface highlights.
- **Each kingdom has its own palette** (§7). All palettes share this value structure and the canonical light.

---

## 4. Environment design

### 4.1 Materials

Paint each material so it can be recognised without its colour:

| Material | How it reads |
|---|---|
| Grass | Directional clumps, not noise. Tips catch the light; a darker base. Varies with season and wear. |
| Soil and roads | Compacted centre, loose edges, ruts, footprints and pebbles. Paths are lighter where they are worn. |
| Stone | Clear plane changes (lit top, front, shadowed side), chips at edges, lichen on shaded faces. |
| Timber | Grain direction, darker end grain, weathered grey on exposed faces. |
| Thatch | Layered bundles, tidy at the eaves, sun-bleached on top, darker and mossy underneath. |
| Plaster and whitewash | Soft, slightly uneven, stained at the base by splashback. |
| Cloth | Clear folds that follow gravity and wind; patterned borders follow the fold. |
| Metal | Small, sharp highlights; bronze and gold warm, iron cool. Used sparingly. |
| Water | Darker in the middle, reflects the sky at the edges, shore foam and wet margins. |

### 4.2 Terrain

- Ground is built in Tiled from **terrain textures** (grass, earth, cobble, rock and so on) with irregular, natural transitions. There are no straight tile edges.
- Large-scale variation (worn patches, flower drifts, scattered stones, puddles) comes from **ground decals** placed over the terrain, so repetition never shows.
- Elevation (cliffs, terraces, escarpments) uses dedicated cliff pieces that obey the canonical light: lit tops, shadowed south-east faces.

### 4.3 Vegetation

- Every tree and plant has a recognisable **silhouette**, readable at gameplay size.
- Canopies that a player can walk under have their trunk footprint at the base. Large canopies may draw above characters on a dedicated layer.
- Each region has a small, recognisable **flora set**; do not mix climates.
- Plants show their environment: wind direction, grazing, seasons and drought.

### 4.4 Architecture

- Buildings follow the logic of their culture and materials: how they are built, roofed, entered and maintained.
- Every inhabited building shows life: tools by the door, pots, washing, smoke or worn steps.
- Build from **modular kits** where possible (walls, roofs, doors, stairs, fences, decorations), so many variants can be made from one approved set.
- Landmarks are the exception: unique, hand-designed pieces with silhouettes recognisable from far away.

### 4.5 Layering

From back to front:

1. **Background**: distant scenery beyond the playable area, such as mountains or valleys. It never collides.
2. **Ground**: terrain tiles.
3. **Ground decals**: wear, stones, flowers and stains. Flat on the ground.
4. **Cast shadows**: the separate shadow images.
5. **World objects and characters**: sorted by their base, so you walk in front of and behind things.
6. **Above-character elements**: canopies, overhanging roofs, arches.
7. **Atmosphere**: fog, weather, the time-of-day grade and light glows.
8. **Interface**

### 4.6 Environmental storytelling

Every area should answer three questions through its art alone:

- **Who lives here?**
- **What happened here?**
- **What lies beyond?**

For example, the Forgotten Watchtower answers them through its broken crown, old stelae, unused paths and the mountains beyond.

---

## 5. Characters

### 5.1 Proportions

- **Realistic, slightly heroic proportions:** about 7–7.5 heads tall, with all adults in the same proportion family. There are no chibi or super-deformed variants.
- **Body types vary within that system:** broad, slim, tall and short are all welcome.
- **Faces belong to portraits.** At 88 px, a face is about 10 px tall, so in-game sprites carry identity through silhouette, costume and colour. Expressive faces live in dialogue and interface portraits.

### 5.2 Silhouette and identity

- Each archetype must be recognisable as a **solid black silhouette** at gameplay size: a spear and round shield, a curved blade, a heavy cloak, a staff and so on.
- Give each character one **dominant colour** and one **accent colour** that still read at 88 px. The Royal Guard reads as ivory white with gold; Bekele as indigo with white.
- **Weapons and shields are oversized by about 10–15%** for readability. This is the only exaggeration allowed.

### 5.3 Four directions

- Each character is drawn in **four directions**: front (down), back (up), left and right.
- **Left and right are drawn separately** whenever the character is asymmetric. Mirroring moves a spear to the wrong hand and a shield to the wrong arm. Mirroring is allowed only for symmetric designs and creatures.
- All four views use the canonical light from the upper left. This means the right view is *not* a mirror of the left view's lighting.

### 5.4 Animation-ready artwork

- **Fixed frame size** per character class. The feet sit at the bottom centre in every frame and every direction.
- **Layered source files:** body, clothing, cloak, weapon, shield and hair are kept separate. This allows animation and, later, visible equipment.
- **Minimum animation set** per playable character and direction:

  | Animation | Frames |
  |---|---|
  | Idle | 4–6 |
  | Walk | 8 |
  | Attack | 6–8 |
  | Hit | 2–3 |
  | Death | 6 |

  Frame counts are set in `docs/ART_PIPELINE.md` and may be adjusted after the first animated character.
- **Cloth and capes** carry motion: they trail behind on the walk and swing through the attack.

---

## 6. Creatures and bosses

- **Same finish, same light and same camera** as characters. A creature must never look like it came from a different game.
- **Anatomy is believable:** real animals as the base, with fantasy changes that follow their own logic (where they live, what they eat, how they move).
- **Size classes** follow §2.2. Bosses get their own frame budget and may use more frames.
- **Attacks are readable:**
  - every attack has a clear **wind-up pose**, held long enough to react to;
  - dangerous areas get **ground telegraphs**;
  - the silhouette changes clearly between idle, wind-up and strike.
- **Effects colour language**, shared by every kingdom:

  | Source | Colours |
  |---|---|
  | Player attacks | Warm ivory and gold |
  | Enemy danger | Red-orange |
  | Healing and protection | Soft green-gold |
  | Magic | Each kingdom has its own hue, always with a bright core and a soft edge |

---

## 7. Kingdoms

### 7.1 What binds every kingdom

All kingdoms share:

- the same camera, scale and canonical light;
- the same painted finish and character proportions;
- the same value hierarchy, interface and effects language.

**The ash ruins (approved).** Every kingdom contains remnants of an older,
shared civilisation:

- pale ash-grey stone;
- carvings of continuous woven-thread lines;
- structures older than anything the living kingdoms have built.

Rules for the motif:

- **Subtle.** It appears as worn bands, fragments and foundations under newer building. It is never a theme park and never the main colour of a scene.
- **Adapted, not pasted.** Each kingdom's ruins are built in that kingdom's architectural language, with the ash stone and thread-carvings woven in. Highland ruins are banded basalt with ash-stone courses; Shogunate ruins might be ash-stone footings under a timber hall.
- **Kingdoms stay distinct.** If a ruin could belong to any kingdom, it is wrong.
- The Forgotten Watchtower is the first ash ruin.

### 7.2 Kingdom identities

| Kingdom | Landscape | Architecture and materials | Light and atmosphere | Dress and arms |
|---|---|---|---|---|
| **Highland Kingdoms** | Flat-topped *amba* mountains, escarpments, gorges, high meadows, afroalpine heath | Banded stone and timber masonry, round houses with conical thatch, rock-cut structures, carved stelae | Thin, crisp high-altitude light; cool shadows; morning valley mist | White cotton with woven borders, capes, bronze and gold; spears, round shields, curved swords |
| **Eastern Shogunates** | Cedar mountains, terraced slopes, rocky coasts | Timber post-and-beam halls, deep eaves, tile and bark roofs, stone bases | Soft and humid; rain and mist; lantern light | Layered lacquered armour, long blades, bows |
| **Jade Empire** | River plains, karst peaks, bamboo, rice terraces | Rammed earth, glazed roof tile, painted timber, imperial scale | Golden haze; river reflections | Silks, scale armour, polearms, jade ornaments |
| **Western Realms** | Oak forests, moors, rivers, stone uplands | Dressed stone castles, half-timbered towns, slate roofs | Cool overcast; low, raking sun | Mail and plate, heraldry, swords, longbows |
| **Shattered Territories** | Broken land after a cataclysm: ash plains, split earth, strange growth | Scavenged mixtures of every kingdom's ruins | Unstable: ash haze, harsh contrasts, unnatural light | Patchwork gear from every culture |

The descriptions of every kingdom except the Highland Kingdoms are starting
points for discussion, not approved designs.

### 7.3 Highland Kingdoms: detailed guide

Inspired by Ethiopian highland landscapes, history and material culture, and
interpreted as original fantasy.

- **Land:**
  - green-gold high meadows; red-brown soil; dark basalt outcrops;
  - flat-topped mountains with sheer sides;
  - afroalpine plants: giant lobelia, heather, juniper, hagenia;
  - acacia at lower elevations; fields of teff.
- **Settlements:**
  - round houses with stone or wattle walls and conical thatch;
  - rectangular stone halls for the important;
  - granaries, hearths, markets, low stone field walls.
- **Monumental architecture:**
  - stone walls banded with timber beams, their round beam ends showing;
  - carved stelae;
  - rock-cut stairs and chambers.

  These follow the *construction logic* of historical highland architecture. Do not reproduce specific real buildings or monuments.
- **Textiles and ornament:**
  - white cotton with woven pattern borders, in original designs;
  - crimson, indigo and gold accents;
  - bronze and gold filigree jewellery.
- **Arms:** long spears, round shields of hide or bronze, curved swords.

**Palette**

| Role | Colours |
|---|---|
| Ground | Meadow `#5F7D3A` (wet season) / `#8A8F4A` (dry season), shadowed grass `#3F5530`, red earth `#9A5A3A`, lit earth `#B9825A`, road dust `#C2A27A` |
| Stone | Basalt `#3B3836`, basalt (lit) `#6B6460`, sandstone `#B89A72` |
| Plants and crops | Juniper `#2F4A35`, afroalpine `#8FA08C`, teff `#D4B064` |
| Built materials | Thatch `#B8955A`, old thatch `#7D6748`, whitewash `#E6DCCB` |
| Sky and haze | Highland sky `#9CC3DD`, distant haze `#B7C6CF` |
| Cultural accents | Royal crimson `#8E1F24`, gold `#C9A046`, ivory cloth `#EFE4CF`, indigo `#2C3A6B`, bronze `#8A5A2B` |

### 7.4 Cultural respect

- Draw on the real cultures, history and material traditions, then **transform** them into an original fantasy culture. Do not create a costume party.
- **Avoid stereotypes:**
  - no "primitive" framing;
  - no single-note depictions;
  - every kingdom has craftspeople, scholars, nobility, farmers and warriors.
- **Do not copy** specific real buildings, artefacts, flags, people or sacred objects.
- **No real-world religious iconography.** This rules out crosses of any form (including forehead marks and pendants), crescents, stars of David, real sacred texts and real saints' imagery. Faith in Ashenweave uses original symbols (§7.5). The cross motifs in the reference sheets are not carried into game art.
- Where possible, have work for a kingdom reviewed by someone from the culture that inspires it.

### 7.5 Symbol language

The symbols are original to Ashenweave. The guide drawing is
`art/bible/symbols-guide.png`. All names below are working names until the
lore names them.

| Symbol | Form | Used for |
|---|---|---|
| **Ember Loom** (Highland faith) | A tall diamond outline, crossed by three horizontal weft bars that each extend slightly past its sides, with a single dot (the ember) on the middle bar at the centre. There is never a vertical bar, so it can never read as a cross. | Shrines, door lintels, guard jewellery, banners, the forehead marks of the faithful |
| **Thread-script** (ash ruins) | One continuous carved line alternating between square steps and soft waves. Small concentric "knot-eyes" sit where the line turns back. It is always worn and broken. | Bands on ash-stone courses and fragments, in every kingdom |
| **Highland weave borders** | Rows of diamonds, chevrons and stepped lozenges in crimson, indigo and gold on ivory. No cross-shaped repeat units. | Textiles, painted timber, shield rims |

Each future kingdom gets its own faith symbol, built from the same rule:
simple geometry, readable at 16 px, and no resemblance to real religious
symbols.

---

## 8. User interface

The reference sheets already set the tone: deep slate-navy panels, gold
serif titles, and circular gold-framed ability icons. The interface extends
that style.

| Element | Standard |
|---|---|
| Panels | Deep slate `#141B2A` to `#1E2638`, 85–95% opaque, thin gold borders `#C9A046`; filigree corners only on major windows |
| Display type | One classical serif for titles (licensed for games, e.g. an OFL font), used only for headings |
| Body type | A clean humanist sans for anything players read at length or under pressure, at least 13 px |
| Icons | Painted in the same finish as the world, inside circular or rounded frames; lit from the upper left; readable at 32 px |
| Health and resources | Health is crimson-red, mana or energy is kingdom-neutral blue, stamina is gold. Bars must show damage taken (a delayed trailing segment). |
| Inventory | Item art on dark slots; item rarity shown by the frame colour, never only by colour (also by shape or label). |
| Readability | Interface text and bars never sit directly on busy art without a backing panel. |

The current HUD is a functional placeholder and will be restyled after the
proof of concept.

---

## 9. Review checklist

Every asset is checked against this list before it can be marked
**approved**.

1. **Camera:** drawn in the top-down three-quarter view, with no perspective and vertical lines vertical.
2. **Light:** lit from the upper left; no cast shadow painted in; shadows coloured, not black.
3. **Scale:** matches the size chart in §2.2 next to the reference character.
4. **Base:** the base is on the bottom edge and covers its collision footprint.
5. **Finish:** painterly, matching the approved examples, with no plastic, photo or pixel look.
6. **Palette:** within its kingdom's palette.
7. **Value:** reads in greyscale; the ground is quieter than the objects on it.
8. **Silhouette:** recognisable as a solid shape at gameplay size.
9. **Edges:** clean transparency, with no halo or background fringe.
10. **Context:** looks right in the game, next to approved assets, at 100% and at the game's actual display scale.
11. **Originality:** no copied real-world landmarks, sacred objects or other games' designs.
12. **Records:** source, generator or tool, author and licence recorded in the asset catalog.

---

## 10. Decisions

| # | Decision | Status |
|---|---|---|
| 1 | The reference artwork is canon for designs, costumes, equipment and palette, not for its glossy rendering. The chibi mock-ups are excluded (§1.4). | Approved |
| 2 | Top-down three-quarter camera, with characters drawn from the same angle (§2.1). | Approved |
| 3 | Canonical light from the upper left, with separate cast shadows (§3.1–3.2). | Approved |
| 4 | The ash ruins as a subtle recurring motif, adapted to each kingdom (§7.1). | Approved |
| 5 | Original faith symbols; no real-world religious iconography (§7.4–7.5). | Approved |
| 6 | The GDD's art direction updated to Detailed Illustrated Realism. | Done |
| 7 | Paintings are generated with ChatGPT image generation from the specifications, guide images and prompts in `art/source/`. | Approved |
