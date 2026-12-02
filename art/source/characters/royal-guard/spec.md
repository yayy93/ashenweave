# 4. Royal Guard: four views

**Replaces:** `public/assets/characters/royal-guard.png` behind `?art=poc`. The existing sheet stays the default.

**Purpose:**

- the first character painted in the house style;
- the standard for proportions, finish and four-direction presentation that every later character follows.

## Fixed constraints

| | |
|---|---|
| Frame | 96×128 world px per view. Game-ready file is 192×256 per frame, in four frames: front, back, left, right. |
| Figure | 88 px from feet to crown, the same in-game size as today. Feet at the bottom centre of every frame. |
| Proportions | Realistic adult, about 7.5 heads tall. The chibi "IN GAME" mock-ups are excluded. |
| Camera | Seen slightly from above, like the game camera: a little of the top of the head and shoulders shows. |
| Equipment | Spear in her **right** hand and shield on her **left** forearm, in all four views. Left and right are separate paintings, not mirrors. |

## Design

The design comes from the white-cloaked Royal Guard in
`art/reference/Warriors.png`, using the costume and colours only, not the
rendering style.

| Part | Description |
|---|---|
| Clothing | Ivory-white cotton dress-tunic to mid-shin, with woven borders of crimson, gold and indigo in diamond and chevron patterns. A white cloak, a crimson belt with a gold buckle, brown leather boots. |
| Jewellery | A gold collar necklace and a gold headband |
| Hair | Short, dark and curly |
| Spear | Long, with a leaf-shaped bronze blade. The reference's back view lacks it; it must be present in every view. |
| Shield | Round, bronze, with a gold rim and a central boss |
| Faith mark | No cross, including the forehead mark in the reference portrait. If she has a forehead mark, it is a tiny Ember Loom. |
| Pose | Calm, ready idle stance with her weight on both feet |

**How each view shows the equipment**

| View | Spear (right hand) | Shield (left arm) |
|---|---|---|
| Front | At our left | At our right |
| Back | At our right | Mostly hidden behind the cloak |
| Facing left | In her far hand: shaft hidden behind her body, blade above her head | On her near arm, facing us |
| Facing right | In her near hand, in front of her body | On her far arm, mostly hidden behind her body |

## Attach

1. `art/source/characters/royal-guard/guide.png`
2. `art/characters/royal-guard/cutouts/front.png`, `side.png` and `back.png` (costume reference, from the original sheet)
3. `art/bible/visual-target.png` (once approved)

**Size:** 1536×1024, landscape.

## Prompt

```
Using the house style, paint a character turnaround of the ROYAL GUARD: four full-body views of the same woman in one row, evenly spaced, in this order from left to right: facing us, facing away, facing left, facing right. Match the attached guide exactly for pose, height, spacing and where her equipment is. Match the attached costume references for her clothing and colours, but paint her in the house style, not their glossy 3D look. Match the attached visual target for finish, palette and light.

Isolated character sheet on a flat, uniform mid-grey background (#808080) with no gradient, floor or horizon. All four figures have their feet on the same invisible ground line. No cast shadows, only a tight contact shadow under the feet. No text or labels.

She is seen slightly from above, as a top-down game camera sees her: a little of the top of her head and shoulders is visible. Realistic adult proportions, about 7.5 heads tall, never chibi. A calm, ready idle stance.

COSTUME: an ivory-white cotton dress-tunic to mid-shin with woven borders of crimson, gold and indigo in diamond and chevron patterns; a white cloak; a crimson belt with a gold buckle; a gold collar necklace and gold headband; short dark curly hair; brown leather boots. EQUIPMENT: a long spear with a leaf-shaped bronze blade, always in her RIGHT hand, and a round bronze shield with a gold rim and central boss, always on her LEFT forearm.

Facing us: the spear is on our left, the shield on our right. Facing away: the cloak covers her back, the spear is on our right, and the shield is mostly hidden. Facing left: the spear is in her far hand, its shaft hidden behind her body and its blade showing above her head, while the shield on her near arm faces us. Facing right: the spear in her near hand is in front of her body, and the shield on her far arm is mostly hidden behind her.

Every view is lit from the upper left. Do not mirror one view to make another. No cross or cross-shaped mark anywhere, including on her forehead.
```

## Review

- **Equipment hands:** in all four views, the spear is in her right hand and the shield on her left arm. This is the most common mistake to check for.
- **Consistency:** the same face, costume, colours and height in all four views. The proportions are realistic and the finish painted.
- **Light:** the upper left is lit in every view, including the right-facing one.
- **Readability:** shrunk to 88 px tall, she still reads as ivory and gold, with a spear and a round shield.
- **Symbols:** no crosses anywhere.

**Expected limitation.** Image generators often drift between the views in a
turnaround. If one view is wrong, regenerate only that view, attaching the
good views as reference, rather than redoing the whole sheet.
