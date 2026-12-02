# 3. The Forgotten Watchtower

**Replaces:** `public/assets/tilesets/highlands-props/watchtower.png`. There is 1 on the Watchtower map, the landmark at tile (52, 14.4). The `watchtower-guardian` boss-arena marker is just south of it, at (52, 16.2).

**Purpose:**

- the region's landmark and future boss location;
- the **first ash ruin**, introducing the motif of a lost civilisation older than the kingdoms.

## Fixed constraints

| | |
|---|---|
| Canvas | 224×416 world px. Game-ready file is 448×832. |
| Collision footprint | Ellipse x 26–198, y 346–406. The plinth's front edge meets its bottom (y 406). |
| Plinth | Round, pale ash stone, about 184 px wide, its top seen from above |
| Tower | Tapers from about 124 px wide at the plinth to about 104 px at the top. About 300 px tall above the plinth. Its top is at about y 10. |
| Doorway | Arched, facing the viewer (south, toward the boss arena), at x 100–124 |

## Design

| Part | Description |
|---|---|
| Masonry | Dark basalt blocks, weathered and slightly irregular, with fine cracks |
| Ash courses | Three bands of **pale ash-grey stone** carved with worn **thread-script**: one continuous line, alternating square steps and soft waves, with small concentric "knot-eyes". Broken and eroded. See `art/bible/symbols-guide.png`. |
| Crown | Open top showing a dark interior. Three merlons survive on the left; the right side has collapsed in a jagged line. |
| Stair | The remains of an external stone stair climbing the left side, ending in mid-air |
| Ruin | Fallen blocks at the right of the base. Heather, lichen and small afroalpine plants in the cracks. |
| Mood | Far older than the village: abandoned, patient, a little ominous. No glowing magic, no banners. |

## Attach

1. `art/source/landmarks/forgotten-watchtower/guide.png`
2. `art/bible/visual-target.png` (once approved)
3. `art/bible/symbols-guide.png`

**Size:** 1024×1536, portrait.

## Prompt

```
Using the house style, paint one isolated game asset: THE FORGOTTEN WATCHTOWER, an ancient ruined tower built by a civilisation older than any living kingdom.

Isolated asset: one object only, centred on a flat, uniform mid-grey background (#808080) with no gradient, floor or horizon. The whole object is visible, with an empty margin on every side. No cast shadow on the ground, only a tight dark contact shadow where it touches the ground. Follow the attached guide image exactly for outline, proportions, placement and lighting. The guide is a flat blockout: replace its flat shapes with fully painted detail, but do not change the geometry. Match the attached visual target for finish, palette and light.

A tall round tower that tapers slightly, standing on a low round plinth of pale ash-grey stone whose top surface is seen from above. The tower is built of dark, weathered basalt blocks with fine cracks. It is banded by three courses of pale ash-grey stone, each carved with a worn, broken, continuous line pattern of square steps alternating with soft waves, with small concentric circles where the line turns back, as in the attached symbol sheet. The top is broken open, showing a dark interior: three square merlons survive on the left, and the right side of the crown has collapsed in a jagged line. An arched doorway faces us at the bottom, with narrow arrow slits above. The remains of an external stone stair climb the left side and end in mid-air. Fallen blocks lie at the right of the base. Heather, lichen and small silver-green highland plants grow in the cracks. Quiet, abandoned and very old; no glowing magic, no banners, no people.
```

## Review

- The plinth's front edge is at the bottom of the guide, and the tower outline, taper and height match.
- The left side is lit and the right side shaded; the curved surface is shaded smoothly.
- The thread-script is present but subtle: a motif, not decoration everywhere.
- There are no crosses, letters or recognisable real-world monuments.
- It reads as a landmark when shown at 224×416 in game.
