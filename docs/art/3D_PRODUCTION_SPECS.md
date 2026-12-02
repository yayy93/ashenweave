# 3D production specifications: the first production assets

**Status:** for review. Covers the Elder's Hall (Stage 2) and the Highland
costume that turns the modular character foundation into a Highland
character (Stage 3).

Visual target: `art/reference/ash_village_visual_target.png`. Rules:
`docs/ART_BIBLE.md`, in particular §7.3 (Highland Kingdoms) and §7.5
(symbols: the Ember Loom, never a cross).

---

## 1. The Elder's Hall (production asset)

The current hall is placeholder geometry built in code. A production hall
needs real modelling: individual stones, carved timber and layered thatch.
More primitives won't get there.

### Fixed by the game (must match)

The collision footprint is generated from `shared/scenes/highlandVillage.ts`.
The model must match these numbers, or the numbers change with it:

| Property | Value |
|---|---|
| Wall outer radius | 5.6 m |
| Wall thickness | 0.6 m |
| Wall height | 3.0 m above the floor |
| Floor | Flat, 0.9 m above the plaza |
| Doorway | 1.9 m wide, 2.15 m clear height, centred on the south side (facing the plaza) |
| Porch posts | Two, 0.2 m radius, at 7.1 m from the centre and ±1.85 m from the door's axis |
| Steps | From the floor down to the plaza, about 0.4 m deep each |
| Interior | Walkable; a central roof pole of 0.22 m radius |
| Pivot | Ground level at the hall's centre, +Z facing the door. Metres. |

### What it must show

| Part | Description |
|---|---|
| Walls | Dry-laid or lightly mortared rubble stone, with irregular stones of varied size and colour (warm grey to ochre), deeper joints near the ground, and a slight batter. |
| Thatch | Layered golden reed or grass thatch: two or three visible tiers, a thick overhanging eave (about 1 m) with ragged, tied bundle ends, and a woven or bound crown at the apex. |
| Porch | Two carved timber posts and a carved lintel. The carving uses Highland geometric bands and the Ember Loom (§7.5). A short thatched porch roof joins the main eave. |
| Entrance | A carved timber door frame; an open doorway with an optional pivoting door leaf. A low threshold stone. |
| Dressing | Banner hooks on the porch posts, places for clay pots beside the steps, and wear on the steps. |
| Interior | A central pole, a hearth ring, low benches against the wall, and smoke staining on the roof's underside. |

### Technical targets

| Item | Target |
|---|---|
| Format | glTF 2.0 (`.glb`), metres, Y up |
| Meshes | Separate named meshes: `walls`, `roof`, `porch`, `door`, `interior`. The game fades `roof` (and `walls`) when they hide the player. |
| Triangles | LOD0 ≤ 45k, LOD1 ≤ 15k, LOD2 ≤ 4k (switching at roughly 25 m and 60 m) |
| Textures | PBR metal–roughness. One 2k stone set, one 2k thatch set, one 1k carved-timber trim sheet. Delivered as PNG; the build converts them to KTX2. |
| Texel density | About 512 px per metre for walls and thatch at LOD0 |
| Collision | Not in the model; the game generates it from the shared layout (see above) |

### Production routes

| Route | Quality | Cost | Notes |
|---|---|---|---|
| **A. Commission a 3D environment artist** | Highest; matches the concept | Paid (quote needed) | Give them this spec, the concept and the Art Bible. Best for this hero building. |
| **B. Script it procedurally in Blender** (Python and Geometry Nodes) | Good: individual stones, layered thatch cards, carved-panel normal maps | Free (Blender is free) | I can write and run the scripts if Blender is installed (it isn't on this Mac). It's reproducible and parametric, so the round houses come from the same generator. Carving detail is limited without sculpting. |
| **C. Image-to-3D** (Meshy, Tripo, Hyper3D Rodin; Hunyuan3D-2 runs locally) from concept crops, cleaned up in Blender | Good for props, weak for architecture | Free to paid, depending on tool | Generated buildings come out as closed, lumpy shells with no usable doorway or interior, and need retopology and new UVs. Check each tool's licence terms for commercial use. |
| **D. Purchased asset packs** with kitbashing | Varies | Paid | Few packs match Highland architecture; check licences. |

**Recommendation.**

- Use **B now and A for the final version**.
- Install Blender (free; your approval needed, as it is a significant tool) so I can build a scripted, much more detailed hall and round house in the repository, with LODs, separate roof meshes and glTF export. That raises quality immediately and sets the technical standard.
- Commission the final hero version of the hall, using the same spec, once the art budget is decided.
- For props (pots, baskets, stools, carved panels), use route C plus cleanup.

---

## 2. Highland character costume (on the modular foundation)

The character foundation is now:

- CC0 Quaternius base bodies;
- modular outfit parts;
- one 65-joint Unreal-style skeleton;
- the Universal Animation Library retargeted at runtime (see `docs/BABYLON_PROTOTYPE.md`).

The outfits are European fantasy: Peasant and Ranger, recoloured into a
Highland palette. A Highland costume consistent with the concept needs new
parts.

### Parts to produce

All parts are skinned to the existing 65-joint skeleton with identical
joint order, named `<Body>_<Outfit>_<Slot>.gltf`.

| Slot | Highland outfit ("Royal Guard") |
|---|---|
| Torso | Ivory cotton dress-tunic with a woven border at the hem and cuffs, cinched at the waist with a crimson sash |
| Cloak | A white cloak worn over the shoulders (separate part, skinned to the spine and clavicles; optional cloth simulation later) |
| Arms | Bare forearms with bronze cuffs |
| Legs | Ivory trousers ending at mid-calf |
| Feet | Leather sandals or soft boots |
| Accessories | Gold collar necklace, headband with a small Ember Loom, earrings |
| Equipment | A long leaf-bladed spear and a round hide-and-bronze shield, modelled with **grip sockets** (a `grip` empty at the hand position) so held items align exactly with the hand joints |

### Textures

- One 2k atlas per outfit, with original woven-border patterns (diamonds, chevrons, stepped lozenges; no cross-shaped units).
- Patterns are kept in a separate mask channel, so palette variants are a tint, not a repaint.

### Customisation the foundation supports

The appearance data in `shared/appearance.ts` covers:

- body type, outfit, palette, hairstyle, beard, hair colour, skin tone;
- main-hand and off-hand equipment.

Character creation should expose only options that have parts. New outfits
add values to `OUTFITS`, plus parts.

### Production route

- **Commissioned character artist, or Blender work on the Quaternius source files.** The paid "Source" versions include the rigged `.blend` files, which makes new outfit parts on the same skeleton straightforward.
- **Animations:** idle, walk, jog, run, hit, death and talk come from the library. A spear thrust and a shield block should be authored, either keyframed or via motion capture.

---

## 3. Tools needed

| Tool | Cost | Purpose | Status |
|---|---|---|---|
| Blender | Free | Scripted environment models, cleanup, outfit parts, glTF export | Not installed; needs your approval |
| glTF-Transform or gltfpack (npm or binary) | Free | Mesh compression (meshopt), KTX2 textures, LOD packing: the download size fix | Not installed; needs your approval as a build dependency |
| Image-to-3D service or local model | Free to paid | Props | Your choice |
| Quaternius Source packs | Optional payment ($15–20 each per their pages) | Rigged `.blend` files for new outfit parts | Optional |
