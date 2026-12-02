# Art source: proof-of-concept generation kit

This folder holds everything needed to paint the five proof-of-concept assets
in ChatGPT as **one consistent set**. Each asset has:

- `spec.md`: what it is, the rules it must meet, and the exact prompt;
- `guide.png`: a flat blockout fixing the camera, scale, footprint and light. Attach it to the generation.
- `guide-annotated.png`: the same guide with footprint, scale figure and notes, for review only. Never attach it.
- `generations/`: raw ChatGPT downloads, saved untouched (created when the first one arrives).

The guides are produced by `tools/art/build_poc_guides.py`. They are
blockouts, not artwork. The rules come from `docs/ART_BIBLE.md`, and how the
results are integrated is in `docs/ART_PIPELINE.md`.

| Order | Asset | Spec | Output size |
|---|---|---|---|
| 0 | **Visual target**: one scene with all five assets, the style anchor | `visual-target/spec.md` | 1536×1024 |
| 1 | Elder's Hall | `buildings/elder-hall/spec.md` | 1536×1024 |
| 2 | Highland acacia | `vegetation/highland-acacia/spec.md` | 1536×1024 |
| 3 | The Forgotten Watchtower | `landmarks/forgotten-watchtower/spec.md` | 1024×1536 |
| 4 | Royal Guard, four views | `characters/royal-guard/spec.md` | 1536×1024 |
| 5 | Highland ground: 2 textures and a decal sheet | `terrain/highland-ground/spec.md` | 1024×1024 and 1536×1024 |

The original symbol language lives in `art/bible/symbols-guide.png`.

---

## How to keep the set consistent

1. **One ChatGPT conversation for the whole set.** Start it by pasting the **house style** below as the first message, on its own, before any request.
2. **The visual target first, then stop.** Generate it, save it, and review it against the Art Bible. Iterate until it's right.
   - When approved, it is copied to `art/bible/visual-target.png`.
   - From then on it is attached to **every** later generation as the style reference.
3. **One asset per request**, in the order above. Attach exactly the files the spec lists, paste the spec's prompt **verbatim**, and request the stated size.
4. **Don't let it drift.** If a result changes the geometry, the light direction or the palette, don't patch it with more prompts. Regenerate, quoting the relevant line of the spec. Use the correction phrases below.
5. **Save every candidate as downloaded.** Use the original PNG, never a screenshot. Name them `generations/01.png`, `02.png` and so on, and add a line to `generations/log.md` with the date and any changes to the prompt. Don't crop, resize or edit them. I do all preparation from these originals.
6. **Two to four candidates per asset** is enough. Pick on geometry and light first, beauty second.

### House style (paste first, once per conversation)

```
Ashenweave house style. Apply it to every image in this conversation.

FINISH: Detailed illustrated realism: a hand-painted fantasy illustration with visible, controlled brushwork, realistic proportions and believable natural materials. Not pixel art, not cartoon or chibi, not anime, not a glossy 3D render, not a photograph, no thick outlines.

CAMERA: Top-down three-quarter view for a 2D RPG. Parallel projection: no perspective and no vanishing points; vertical edges stay perfectly vertical. South-facing front surfaces are shown at full height. Horizontal surfaces such as roofs, canopy tops and plinths are seen from above, foreshortened to about 60% of their depth. Side walls are not visible.

LIGHT: One warm late-morning sun from the upper left, about 45 degrees high. Surfaces facing up and left are lit; surfaces facing down and right are in cool shade. Shadows are cool, desaturated blue-violet, never black. Soft ambient occlusion in creases; a thin warm rim light on lit edges only.

PALETTE: Highland Kingdoms: dry gold-green grass, red-brown earth, dark basalt, warm sandstone, pale ash-grey ancient stone, juniper green, golden thatch; accents of crimson, gold, ivory and indigo. Natural, slightly muted colour; strong saturation only on cloth accents.

CULTURE: Original fantasy inspired by Ethiopian highland landscapes, architecture and textiles. Never use crosses or any real-world religious symbol. The only faith symbol is the Ember Loom: a tall diamond outline crossed by three horizontal bars, with a small round dot at its centre and no vertical bar.

NEVER add text, letters, labels, UI, frames, borders, signatures or watermarks.
```

### Isolated-asset rules (included in each asset prompt)

These lines are already part of every asset prompt in the specs, so there is
no need to paste them separately:

> Isolated asset: one object only, centred on a flat, uniform mid-grey background (#808080) with no gradient, floor or horizon. The whole object is visible, with an empty margin on every side. No cast shadow on the ground, only a tight dark contact shadow where it touches the ground. Follow the attached guide image exactly for outline, proportions, placement and lighting. The guide is a flat blockout: replace its flat shapes with fully painted detail, but do not change the geometry.

### Correction phrases

- *"Keep everything else identical, but the light must come from the upper left: lit surfaces face up and left, shaded surfaces face down and right."*
- *"Keep everything else identical, but use parallel projection: make every vertical edge perfectly vertical and remove the perspective."*
- *"Keep everything else identical, but match the outline and proportions of the attached guide exactly."*
- *"Remove the cast shadow on the ground; keep only the contact shadow where it touches the ground."*
- *"Keep everything else identical, but make the finish hand-painted illustration, not a 3D render: less gloss, more visible brushwork."*
- *"Remove all text and symbols except the Ember Loom."*

---

## What happens after a candidate is saved

I take it from there:

1. Review it against the Art Bible checklist and the spec, and report back.
2. Cut out the background with `tools/art/cutout.swift` and clean the edges.
3. Fit it to the asset's canvas and footprint, then export the 2× game-ready image.
4. Generate the cast shadow from its silhouette.
5. Grade the colour toward the visual target.
6. Integrate it behind `?art=poc`.
7. Screenshot and measure it in game.

The placeholders in `public/assets/` are never modified. The new files live
alongside them until the proof of concept is approved.
