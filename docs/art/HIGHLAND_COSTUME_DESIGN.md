# Highland Kingdoms costume design (original Ashenweave)

**Status:** design specification and a first Blender feasibility test. Read
it alongside `docs/ART_BIBLE.md` (§7.3 Highland Kingdoms, §7.5 the Ember
Loom) and `art/reference/ash_village_visual_target.png`.

## 1. Intent and sources

The Highland Kingdoms are an original culture. Their dress takes its
**construction logic and materials** from real highland traditions:

- the Horn of Africa's highland cultures, from the Aksumite period through later centuries, documented in museum collections and published textile studies;
- the wider East African plateau.

It does not copy specific garments, regalia, religious vestments or sacred
symbols. The rules:

1. **Materials and climate first.** Undyed handwoven cotton, leather, bronze and iron, horn and wood. Layers suited to a cool, sunny plateau: wraps and shawls over tunics, plus sandals or soft boots.
2. **Colour comes from the weave.** Garments are mostly undyed ivory, with colour concentrated in **woven border bands** at hems, cuffs and shawl edges. Ashenweave's borders use its own motif vocabulary: stepped lozenges, chevrons, diamond chains and the Ember Loom. Never cross-shaped units, and no reproduction of real church or royal patterns.
3. **No real religious items.** No crosses, processional crosses, liturgical umbrellas, real clergy dress or crowns modelled on real regalia. Rank shows in border width, metalwork and cloak colour.
4. **Not recoloured European fantasy.** No doublets, hose, plate harness, kite shields, tabards with heraldry or Western-style hoods.
5. **Silhouette tells function.** Herders and travellers wear practical wraps and leggings; guards wear quilted cotton and hide; elders wear long garments and heavy shawls.

## 2. Garment vocabulary (modular slots)

Every part is skinned to the existing 65-joint skeleton (see §5) and
named `<part>_<body>.glb`.

| Code | Slot | Part | Description |
|---|---|---|---|
| T1 | Torso | Long cotton tunic | Knee-length, loose, long sleeves; a woven border at hem and cuffs; side slits for walking |
| T2 | Torso | Short work tunic | Hip-length, sleeves rolled to the elbow; plain or with a narrow hem band |
| T3 | Torso | Quilted guard's coat | Padded cotton in vertical channels, hide edging at collar and hem, bronze toggles |
| W1 | Shoulders | **Highland shoulder wrap** | A cotton shawl over both shoulders, with a broad border at the hem and a narrow one at the neckline. **Built and tested (§6).** |
| W2 | Shoulders | Elder's heavy shawl | A full-length wrap from one shoulder, wound round the body, with a wide multi-band border |
| W3 | Shoulders | Traveller's hide cape | Short, fur-side in, tied at the throat with a bone toggle |
| L1 | Legs | Close trousers | Ankle-length, gathered at the calf, cotton |
| L2 | Legs | Herder's wrap-skirt | Knee-length, with leather leggings beneath |
| F1 | Feet | Sandals | Leather soles, ankle straps |
| F2 | Feet | Soft boots | Hide, calf-high, laced |
| B1 | Waist | Sash | A long woven sash wound twice, ends hanging (crimson, ochre or indigo) |
| B2 | Waist | Belt and pouches | Leather, bronze buckle, horn-handled knife |
| H1 | Head | Headwrap | Cotton, wound, one end loose (travellers) |
| H2 | Head | Braided crown | A hairstyle with a carved wooden comb (see §3) |
| A1 | Accessory | Collar necklace | Beaten bronze plates on cord |
| A2 | Accessory | Arm cuffs | Bronze, plain or incised with chevrons |

### Factions and roles

| Look | Parts | Palette |
|---|---|---|
| Villager | T2 + L1 + F1 + B1 | Ivory with a single crimson band |
| Herder | T2 + L2 + F2 + H1 + W3 | Undyed, hide brown, indigo headwrap |
| Royal guard | T3 + L1 + F2 + B2 + A2, spear and shield | Ivory quilting, crimson sash, bronze |
| Elder | T1 + W2 + F1 + A1 | Ivory with wide borders, a white shawl |
| Storyteller | T1 + W1 + B1 | Ochre borders, indigo sash |

## 3. Hairstyles (new parts)

Braids and sculpted styles that suit the existing heads. All are original
interpretations, not copies of any specific traditional style.

| Code | Style | Notes |
|---|---|---|
| HR1 | Cornrows into a rear bun | Lines of braids front to back; a bun at the crown |
| HR2 | Shoulder-length braids | Many fine braids with bead ends (alpha cards) |
| HR3 | Sculpted crown | Hair shaped high, a wooden comb set in it (H2) |
| HR4 | Close crop with a part line | For guards; a shaved line on one side |
| HR5 | Elder's short grey | With a full short beard (male) |

Hair colours (already in the game): raven, dark brown, chestnut, henna, ash grey and white. Swatches now match the rendered colour (§7).

## 4. Equipment

| Code | Item | Description |
|---|---|---|
| E1 | Leaf-bladed spear | Long ash-wood shaft, bronze leaf blade, iron butt-spike, a leather grip wrap at the balance point |
| E2 | Round hide shield | Stiff hide over a wicker frame, a raised boss, painted with radiating chevrons (never a cross) |
| E3 | Curved knife | Short, single-edged, horn handle (belt, B2) |
| E4 | Herder's staff | Crook-topped, carved bands |
| E5 | Bow | Recurve of horn and wood, with a hide quiver |

Equipment carries a **grip socket** (an empty named `grip`) so it aligns with
the hand joints exactly.

## 5. Technical specification

- **Skeleton:** the Quaternius Universal Base Characters' 65 joints (`root`, `pelvis`, `spine_01`…). Parts may list joints in any order: the game remaps them by name (`remapJoints` in `CharacterRig.ts`). Missing joint names are an error.
- **Bodies:** one version per body type (`male`, `female`), fitted in T-pose.
- **Budgets:**
  - Torso up to 6k triangles; shoulders up to 4k; legs and feet up to 3k each; hair up to 5k.
  - The whole character (body and all parts) should stay under about 25k.
- **Skin weights:** at most 4 influences per vertex, because of WebGPU's 8-vertex-buffer limit.
- **Textures:**
  - One 1024 atlas per part, baked to WebP by the optimiser.
  - Borders sit in their own UV band, so a palette change can be a tint.
- **Materials:** PBR; cotton roughness 0.9–0.95; bronze metallic 0.85 with roughness 0.4.

## 6. Feasibility test: the Highland shoulder wrap (W1)

- **Built by:** `tools/blender/highland_wrap.py`, run headless (male and female).
- **Method:**
  1. Import the CC0 base body for its armature and surface.
  2. Cast rays from the torso's axis to fit a shell 2.8 cm off the skin, from the neckline over the shoulders to the waist, open at the sides.
  3. Give it 8 mm of thickness.
  4. Copy the body's skin weights (nearest surface, interpolated), limit them to 4 influences, and normalise.
  5. Generate the woven border texture procedurally.
- **Output:**
  - `public/assets/ashenweave/characters/highland_wrap_{male,female}.glb`
  - 3,808 triangles and about 160 KB each, including the texture.
- **Result in the game (character lab, `character.html`):**
  - It binds to the existing skeleton and follows idle, walk and run, and the arms, on both body types. No tearing or explosions.
  - The Blender export lists joints in a different order from the base file. That is now handled by name-based remapping, which future parts will need too.
- **Limits found:**
  - **Shape:** fitting by ray-cast makes the wrap cling like a fitted vest rather than drape.
  - **Border:** the hem border sits under the outfit's belt and barely shows.
  - **Next:** model the drape by hand (cloth simulation baked in T-pose), lift the border band, and add a simple jiggle or cloth bone for the hanging corners.
- **Conclusion:** modular parts made in Blender work with the existing skeleton. Original Highland costumes can be produced in-house; the remaining work is modelling craft rather than a technical obstacle.

## 7. Production order (recommended)

1. **First:** T1 tunic and B1 sash for both bodies. They replace the most "European" silhouette, the peasant outfit.
2. **Next:** HR1 and HR3 hairstyles.
3. **Then:** W1 v2 with a proper drape.
4. **Then:** T3 and the guard set (with E1 and E2 remodelled with grip sockets).
5. **Only then:** expose the new options in character creation. `OUTFITS` and the option tabs are data, so each new part means a value and a label.

## 8. T1 tunic and B1 sash: built (2026-11-14)

- **Script:** `tools/blender/highland_tunic.py`, run headless once per body type.
- **Output:**
  - tunic: 5,312 triangles and about 280 KB per body (with texture);
  - sash: 776 triangles and about 54 KB per body.
- **In the game:** the `highland` outfit is the tunic and sash over the CC0
  peasant arms, trousers and footwear.
  - It is offered first in character creation, with the label "Highland tunic".
  - Dyes are crimson sash (`highland`) or indigo sash (`original`).
  - The village people and the Age of the Loom-Wardens NPCs wear it.
- **Revision 2:**
  - sleeves sit at 11 mm clearance, down from 22 mm, and barely widen;
  - the skirt flares 7%, down from 16%;
  - the side slits are removed;
  - the hem sits just above the knee;
  - the skirt is weighted mostly to the pelvis (thighs at most 50%).

  Revision 1 looked puffy and split between the legs at a run. Revision 2 swings
  as one piece.
- **Still open** (not yet passed for final visual review, so the CC0 outfits
  stay as options and fallback):
  - **Running:** the skirt moves as a stiff shell. There is no cloth simulation
    or jiggle bones yet.
  - **Female body:** the skirt reads slightly bell-shaped, from the wide hip ring.
  - **Thrust:** the shield can pass through the sleeve.
  - **Material:** the cotton is flat. It needs a fabric normal map and slight
    colour variation.
