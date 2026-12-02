# Babylon.js prototype: assets and licences

Every third-party file is **CC0 1.0 (public domain)**. That means no
attribution is required, but it's given here anyway, and the files can be
replaced freely.

The files are downloaded by `tools/assets/fetch_babylon_prototype_assets.py`
into `public/assets/third-party/`. Machine-readable credits are in
`public/assets/third-party/CREDITS.json`.

## Third-party (CC0)

| Asset | Kind | Authors | Licence | Source |
|---|---|---|---|---|
| `shrub_02` | model | Rico Cilliers | CC0 1.0 | https://polyhaven.com/a/shrub_02 |
| `shrub_04` | model | Rico Cilliers | CC0 1.0 | https://polyhaven.com/a/shrub_04 |
| `wild_rooibos_bush` | model | James Ray Cock, Jenelle van Heerden | CC0 1.0 | https://polyhaven.com/a/wild_rooibos_bush |
| `flower_gazania` | model | James Ray Cock, Jenelle van Heerden | CC0 1.0 | https://polyhaven.com/a/flower_gazania |
| `flower_ursinia` | model | Jenelle van Heerden, Rico Cilliers | CC0 1.0 | https://polyhaven.com/a/flower_ursinia |
| `namaqualand_boulder_03` | model | Dario Barresi, Jenelle van Heerden | CC0 1.0 | https://polyhaven.com/a/namaqualand_boulder_03 |
| `rock_07` | model | Jenelle van Heerden | CC0 1.0 | https://polyhaven.com/a/rock_07 |
| `rock_09` | model | Jenelle van Heerden | CC0 1.0 | https://polyhaven.com/a/rock_09 |
| `stone_fire_pit` | model | Sebastian Platen | CC0 1.0 | https://polyhaven.com/a/stone_fire_pit |
| `planter_pot_clay` | model | Amal Kumar | CC0 1.0 | https://polyhaven.com/a/planter_pot_clay |
| `wicker_basket_01` | model | Kuutti Siitonen | CC0 1.0 | https://polyhaven.com/a/wicker_basket_01 |
| `wooden_bucket_01` | model | James Ray Cock | CC0 1.0 | https://polyhaven.com/a/wooden_bucket_01 |
| `wooden_crate_01` | model | James Ray Cock | CC0 1.0 | https://polyhaven.com/a/wooden_crate_01 |
| `wooden_stool_01` | model | Kuutti Siitonen | CC0 1.0 | https://polyhaven.com/a/wooden_stool_01 |
| `tree_stump_01` | model | Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/tree_stump_01 |
| `dry_branches_medium_01` | model | Rico Cilliers | CC0 1.0 | https://polyhaven.com/a/dry_branches_medium_01 |
| `wooden_bowl_02` | model | Kuutti Siitonen | CC0 1.0 | https://polyhaven.com/a/wooden_bowl_02 |
| `wooden_barrels_01` | model | James Ray Cock | CC0 1.0 | https://polyhaven.com/a/wooden_barrels_01 |
| `wooden_lantern_01` | model | James Ray Cock | CC0 1.0 | https://polyhaven.com/a/wooden_lantern_01 |
| `wicker_basket_02` | model | Kuutti Siitonen | CC0 1.0 | https://polyhaven.com/a/wicker_basket_02 |
| `reed_roof_04` | texture | Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/reed_roof_04 |
| `stone_wall` | texture | Charlotte Baglioni, Dario Barresi | CC0 1.0 | https://polyhaven.com/a/stone_wall |
| `rustic_stone_wall` | texture | Dimitrios Savva | CC0 1.0 | https://polyhaven.com/a/rustic_stone_wall |
| `cobblestone_floor_04` | texture | Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/cobblestone_floor_04 |
| `leafy_grass` | texture | Charlotte Baglioni | CC0 1.0 | https://polyhaven.com/a/leafy_grass |
| `dirt_floor` | texture | eye-candy.xyz | CC0 1.0 | https://polyhaven.com/a/dirt_floor |
| `rough_wood` | texture | Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/rough_wood |
| `patterned_clay_plaster` | texture | Amal Kumar | CC0 1.0 | https://polyhaven.com/a/patterned_clay_plaster |
| `bark_brown_02` | texture | Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/bark_brown_02 |
| `withered_grass` | texture | Charlotte Baglioni | CC0 1.0 | https://polyhaven.com/a/withered_grass |
| `rocky_trail` | texture | Amal Kumar | CC0 1.0 | https://polyhaven.com/a/rocky_trail |
| `grass_path_2` | texture | Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/grass_path_2 |
| `rustig_koppie_puresky` | hdri | Greg Zaal, Jarod Guest | CC0 1.0 | https://polyhaven.com/a/rustig_koppie_puresky |
| `quaternius-universal-animation-library` | character | Quaternius | CC0 1.0 | https://quaternius.com/packs/universalanimationlibrary.html |
| Universal Base Characters (Standard): base bodies, hairstyles | character | Quaternius | CC0 1.0 | https://quaternius.com/packs/universalbasecharacters.html |
| Modular Character Outfits – Fantasy (Standard): Peasant and Ranger parts | character | Quaternius | CC0 1.0 | https://quaternius.com/packs/modularcharacteroutfitsfantasy.html |

The two Quaternius character packs are prepared by
`tools/assets/prepare_quaternius_characters.py` into
`public/assets/third-party/quaternius/characters/`:

- textures reduced to 2048 px;
- `T_Peasant_Highland_BaseColor.jpg` and `T_Ranger_Highland_BaseColor.jpg`: palette variants derived from the CC0 originals;
- details in `CHARACTERS.json`.

`rustig_koppie_puresky.env` is derived from the Poly Haven sky map above, so
it is also CC0. It is baked by `tools/bake-env.html`.

## Tried and rejected

| Asset | Reason |
|---|---|
| `jacaranda_tree` | A 205 MB glTF; too heavy for the browser |
| `ceramic_vase_01` | A blue glaze that didn't fit the village |

## Original to this project, made in code

| Asset | Where |
|---|---|
| Elder's Hall and round houses: stone ring walls with doorway gaps, lintels, layered conical thatch roofs, the timber porch, steps, interior floor and pole | `src/world/buildings.ts` |
| Acacia trees: tube trunk and limbs, crowns of leaf cards. The leaf texture is drawn in code. | `src/world/vegetation.ts`, `src/world/materials.ts` |
| Grass and teff clumps, with blade textures drawn in code | `src/world/vegetation.ts`, `src/world/materials.ts` |
| Well, market stalls, benches, stele, fences, banner poles | `src/world/props.ts` |
| Banner cloth with the Ember Loom (Art Bible §7.5) and woven border; the striped awning cloth | `src/world/materials.ts` |
| Terrain, plaza and path meshes; fire and smoke particles; the distant ruined tower | `src/world/terrain.ts`, `src/world/surfaces.ts`, `src/world/atmosphere.ts` |
| Ground-variation patches, fieldstones | `src/world/surfaces.ts` |
| Aloe rosettes, red-hot pokers, daisy drifts (daisy texture drawn in code) | `src/world/vegetation.ts`, `src/world/materials.ts` |
| Spear and round shield (placeholder equipment) | `src/characters/CharacterRig.ts` |
| **The Elder's Hall** (`public/assets/ashenweave/buildings/elders_hall.glb`): modelled procedurally in Blender by `tools/blender/elders_hall.py` (geometry and UVs only; textured in the game with the Poly Haven sets above) | `tools/blender/elders_hall.py`, `src/world/eldersHall.ts` |
| Hall rugs, hangings, cushion and basket weave (original diamond, chevron and Ember Loom patterns) | `src/world/eldersHall.ts` |
| Hyena (`public/assets/ashenweave/creatures/hyena.glb`): modelled, rigged, coat-baked and animated procedurally in Blender | `tools/blender/hyena.py`, `src/characters/HyenaRig.ts` |
| Highland shoulder wrap (`public/assets/ashenweave/characters/highland_wrap_*.glb`): costume part made in Blender, skinned to the CC0 base skeleton; original woven border | `tools/blender/highland_wrap.py` |
| Gnawed-bones scatter | `src/world/props.ts` |
| **Optimised copies** of the third-party assets (`public/assets/optimized/`): WebP / meshopt versions generated by `tools/assets/optimize_assets.mjs`; same sources and licences as the originals. The meshopt decoder (MIT, meshoptimizer by Arseny Kapoulkine) is copied to `optimized/decoders/`. | `tools/assets/optimize_assets.mjs` |
| Ruined round walls (herders' hut, ash ruins) | `src/world/buildings.ts` |

The textures on the procedural geometry are the CC0 Poly Haven sets listed
above. The concept painting (`art/reference/ash_village_visual_target.png`)
is a visual reference only; nothing in the scene is traced or derived from
it.
