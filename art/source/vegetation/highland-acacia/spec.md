# 2. Highland acacia

**Replaces:** `public/assets/tilesets/highlands-props/tree-acacia.png`. There are 4 on the Watchtower map, along the road north-east of the village; one is at tile (22.6, 18.1), near the hall.

**Purpose:**

- the first vegetation asset;
- the strongest tree silhouette in the Highlands;
- the showcase for the separate cast-shadow layer, because a flat canopy throws a large, clear shadow.

## Fixed constraints

| | |
|---|---|
| Canvas | 192×160 world px. Game-ready file is 384×320. |
| Collision footprint | Circle r 18, centred at (96, 148). The trunk's base must be centred on it. |
| Crown | Flat umbrella, about 180 px wide, top surface seen from above (60% foreshortening), spanning roughly y 16–75 |
| Height | 160 px, 1.8× a person. Characters walk under the edge of the crown. |

## Design

| Part | Description |
|---|---|
| Crown | Flat-topped and wide, built from layered horizontal tiers of small leaf clusters. Warm gold-green and lit on top; cool, dark shade underneath. A few gaps let light through. |
| Trunk | Dark grey-brown, slightly twisted, splitting into three limbs that rise into the crown. Rough bark with a few pale scars. |
| Base | A small tuft of dry grass where the trunk meets the ground. |
| Mood | Shelter and shade on a dry highland road. Old, but alive. |

## Attach

1. `art/source/vegetation/highland-acacia/guide.png`
2. `art/bible/visual-target.png` (once approved)

**Size:** 1536×1024, landscape.

## Prompt

```
Using the house style, paint one isolated game asset: a HIGHLAND UMBRELLA ACACIA tree.

Isolated asset: one object only, centred on a flat, uniform mid-grey background (#808080) with no gradient, floor or horizon. The whole object is visible, with an empty margin on every side. No cast shadow on the ground, only a tight dark contact shadow where it touches the ground. Follow the attached guide image exactly for outline, proportions, placement and lighting. The guide is a flat blockout: replace its flat shapes with fully painted detail, but do not change the geometry. Match the attached visual target for finish, palette and light.

The crown is a wide, flat umbrella, seen slightly from above, so its top surface shows as a broad flattened oval. It is made of layered horizontal tiers of small leaf clusters, warm gold-green where the sun hits from the upper left, and cool dark green-blue shade on the underside and lower right. A few small gaps let light through. The trunk is dark grey-brown, slightly twisted, with rough bark and a few pale scars, and splits into three limbs that rise into the crown. A small tuft of dry golden grass grows at its base. The trunk stands straight up at the centre bottom of the tree, exactly where the guide places it.
```

## Review

- The trunk base sits at the guide's position (it must cover the collision circle), and the crown has the guide's width and height.
- The crown reads as flat from above, lit on the top-left and shaded underneath.
- There is no ground shadow; the canopy shadow is generated separately.
- At 192×160 in game, the silhouette is still clearly an acacia.
