# 0. Visual target (style anchor)

**Purpose.** One painted scene that shows all five proof-of-concept assets
together, in game scale, under the canonical light.

- It is **not shipped** in the game.
- Once approved, it becomes `art/bible/visual-target.png`.
- From then on it is attached to every asset generation, so all assets are painted as one set.
- It is the image that says "this is what Ashenweave looks like".

**Guide.** `guide.png` is a 1536×1024 blockout of a 1024×683 game view at
1.5× scale. `guide-annotated.png` labels each item.

| Item | Where in the guide | Size in the game world |
|---|---|---|
| Elder's Hall | Upper left | 256×208 px |
| Highland acacia | Centre | 192×160 px |
| The Forgotten Watchtower | Right | 224×416 px |
| Royal Guards | On the road; one facing the viewer, one facing right | 88 px tall each |
| Round house (context only) | Bottom left | — |
| Ground | Grass, the red-earth road, decals | — |

**Attach:**

1. `art/source/visual-target/guide.png`
2. `art/characters/royal-guard/cutouts/front.png` (costume reference)
3. `art/bible/symbols-guide.png`

**Size:** 1536×1024, landscape.

## Prompt

```
Using the house style, paint the attached guide as a finished view from the game Ashenweave: a top-down painted RPG scene at the edge of a Highland village, late morning. Keep every object exactly where the guide puts it and at the same size. The guide is a flat blockout: replace its flat shapes with fully painted detail, but do not change the layout or the geometry. This is a full scene, so the ground fills the whole image.

GROUND: dry-season highland meadow with gold-green grass in directional clumps and a few darker green patches. A compacted red-earth road runs from the bottom left to the doorway of the tower; it is lighter and dusty in its worn centre, with soft ragged edges where grass meets it. A few half-sunk dark basalt stones, a scattering of small yellow highland daisies, one patch of bare red earth.

UPPER LEFT, THE ELDER'S HALL: a rectangular hall of rough-dressed warm sandstone, banded by dark timber beams with rows of round protruding beam ends. A flat earthen roof behind a low parapet, with a small thatched lantern in its middle. The base course is pale ash-grey ancient stone with a faint, worn carved line. A carved timber door frame with an arched doorway and a small gold Ember Loom symbol on the lintel. Two small timber-framed windows, an ivory woven cloth with a crimson and gold border hanging beside the door, a stone step, a low bench, and two clay pots.

CENTRE, A HIGHLAND ACACIA: a flat, wide umbrella crown, warm and lit on top and in cool shade underneath, on a dark twisted trunk that splits into three limbs.

RIGHT, THE FORGOTTEN WATCHTOWER: an ancient, tapering round tower of dark basalt on a pale ash-grey stone plinth. It is banded by three pale ash-stone courses carved with worn, continuous thread-like line patterns. The crown is broken: merlons survive on the left and it has collapsed on the right. An arched doorway faces us, with narrow arrow slits above, and the remains of a stone stair on the left that ends in mid-air. Heather and lichen grow in the cracks, and fallen blocks lie at its base. It is clearly far older than the village: weathered, quiet, with no glowing magic.

ON THE ROAD, TWO ROYAL GUARDS: women with realistic adult proportions, about 7.5 heads tall, never chibi. They wear an ivory-white cotton dress-tunic to mid-shin with crimson, gold and indigo woven borders, a white cloak, a crimson belt, a gold collar and headband, and brown boots. Each has a round bronze shield with a gold rim on her left arm and a long bronze-tipped spear in her right hand. One faces us; one faces right. They are small in the scene, exactly the size in the guide.

BOTTOM LEFT: part of a round house with whitewashed walls and a conical golden thatched roof.

Every object casts a soft, cool blue-violet shadow toward the lower right, as in the guide. No interface, no text.
```

## Review

The hard requirements:

- **Layout and sizes** match the guide. The guards must stay small: 88 px in a 1024 px-wide view.
- **Light:** comes from the upper left on every object, and shadows fall to the lower right.
- **Camera:** parallel projection, with verticals vertical, roofs and the canopy seen from above, and no side walls.
- **Finish:** painted, not a 3D render and not cartoon.
- **Symbols:** no crosses, and no text.

What we are judging is the **finish, palette and mood**. Once this is approved,
it is the standard every asset is measured against.
