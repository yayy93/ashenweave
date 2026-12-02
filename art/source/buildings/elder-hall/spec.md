# 1. Elder's Hall

**Replaces:** `public/assets/tilesets/highlands-props/house-long.png`. There is 1 on the Watchtower map, north of the spawn point at tile (14, 25).

**Purpose:** the most important building in the village and the home of the
village elder. It is the first example of Highland architecture, and later
village buildings will be built from its style.

## Fixed constraints

These come from the map and the collision data, so they can't change.

| | |
|---|---|
| Canvas | 256×208 world px, anchored bottom-left in Tiled. Game-ready file is 512×416. |
| Collision footprint | Rectangle x 16–240, y 128–192 (red in `guide-annotated.png`) |
| Base line | The front wall meets the ground at **y 190**. Only the step, bench and pots may sit lower, down to y 204. |
| Height | Front wall 106 px tall (1.2× a person). Roof plane and lantern above it; nothing above y 0. |
| Door | Arched opening 93 px at its apex, so a person fits through, with its centre at x 128 |

**Why a flat roof.** A believable pitched roof doesn't fit in a 208 px
canvas once the walls are tall enough for a person. A flat earthen roof with
a parapet suits highland stone building, and it sets the hall apart from the
thatched round houses. If you'd prefer a pitched roof, the walls would have
to drop to about 75 px, shorter than a person. That's why I don't recommend it.

## Design

| Part | Description |
|---|---|
| Walls | Rough-dressed warm sandstone, banded by three dark timber beams. Rows of round beam ends protrude along each band. This follows the construction logic of historic highland masonry, not any specific building. |
| Base course | Pale ash-grey ancient stone, reused from an older ruin, with one faint, worn thread-script line. This is the ash-ruin motif: a quiet, half-hidden detail. |
| Roof | Flat, packed earth, with a low parapet visible on all sides from above. A small thatched lantern with three openings sits in the middle. |
| Doorway | Carved timber frame and arched opening. A small gold **Ember Loom** on the lintel. |
| Life | An ivory woven cloth with a crimson and gold border hanging by the door. A stone step, a low timber bench to the left, two clay pots to the right. |
| Mood | Dignified, lived-in and well kept. The finest building in the village, but not a palace. |

## Attach

1. `art/source/buildings/elder-hall/guide.png`
2. `art/bible/visual-target.png` (once approved)
3. `art/bible/symbols-guide.png`

**Size:** 1536×1024, landscape.

## Prompt

```
Using the house style, paint one isolated game asset: THE ELDER'S HALL, the most important building in a Highland village.

Isolated asset: one object only, centred on a flat, uniform mid-grey background (#808080) with no gradient, floor or horizon. The whole object is visible, with an empty margin on every side. No cast shadow on the ground, only a tight dark contact shadow where it touches the ground. Follow the attached guide image exactly for outline, proportions, placement and lighting. The guide is a flat blockout: replace its flat shapes with fully painted detail, but do not change the geometry. Match the attached visual target for finish, palette and light.

The hall is rectangular and seen from the front, from above. WALLS: rough-dressed warm sandstone, banded by three horizontal dark timber beams; along each beam, a row of round protruding beam ends. The lowest course is reused pale ash-grey ancient stone with one faint, worn carved line running along it. ROOF: flat and made of packed earth, seen from above, with a low parapet on all four sides; in its middle, a small raised lantern with a golden thatched top and three small dark openings on its front. DOORWAY: centred, with a carved dark timber frame and an arched opening. On the lintel, a small gold Ember Loom symbol: a tall diamond crossed by three horizontal bars, with a dot at its centre. Two small timber-framed windows, one on each side. Beside the door hangs an ivory woven cloth with a crimson and gold diamond border. In front: one stone step at the door, a low timber bench on the left, two clay pots on the right.

The base of the front wall is one straight horizontal line, the lowest edge of the building; only the step, bench and pots stand slightly in front of it. The roof shows only its top surface and the front parapet; no side walls are visible. Dignified, lived-in and well kept.
```

## Review

- Geometry matches the guide: wall base line, door position, wall height, roof plane and lantern.
- The left half is lit and the right half shaded. The cast shadow is absent; I generate it separately.
- The beam ends read as round timber, and the parapet makes the roof read as flat from above.
- The Ember Loom is correct (no vertical bar), and there are no other symbols or text.
- The finish matches the visual target.
