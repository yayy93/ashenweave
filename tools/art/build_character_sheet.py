"""Builds a Phaser spritesheet from views on a character turnaround sheet.

usage: python3 tools/art/build_character_sheet.py art/characters/<id>/sheet.json

For each view in the config:
  1. Crops it from the source image and removes the background with
     tools/art/cutout.swift (Apple Vision, runs on-device, macOS 14+).
  2. Saves the full-resolution cut-out to art/characters/<id>/cutouts/ as a
     master copy.
  3. Places it in a fixed-size frame with the feet at the bottom centre
     (anchorX = horizontal centre of the body in source pixels; the feet are
     the lowest opaque row).

All frames are packed left to right in config order. The script prints the
frame size to use in the character definition.

Requires Pillow. The source reference image is only read, never modified.
"""

import json
import math
import subprocess
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
CUTOUT_TOOL = ROOT / "tools/art/cutout.swift"


def main(config_path: str) -> None:
    config_file = ROOT / config_path
    config = json.loads(config_file.read_text())
    source = ROOT / config["source"]
    cutout_dir = config_file.parent / "cutouts"
    cutout_dir.mkdir(exist_ok=True)

    views = []
    for view in config["views"]:
        x, y, w, h = view["crop"]
        out = cutout_dir / f"{view['name']}.png"
        subprocess.run(
            ["swift", str(CUTOUT_TOOL), str(source), str(x), str(y), str(w), str(h), str(out)],
            check=True,
        )
        image = Image.open(out).convert("RGBA")
        left, top, right, bottom = image.getchannel("A").getbbox()
        anchor = view["anchorX"] - x
        views.append({
            "image": image.crop((left, top, right, bottom)),
            "anchor": anchor - left,
            # Space needed either side of the anchor, and above the feet.
            "extentLeft": anchor - left,
            "extentRight": right - anchor,
            "height": bottom - top,
        })

    half_width = max(max(v["extentLeft"], v["extentRight"]) for v in views)
    frame_w = 2 * half_width
    frame_h = max(v["height"] for v in views)

    sheet = Image.new("RGBA", (frame_w * len(views), frame_h), (0, 0, 0, 0))
    for i, v in enumerate(views):
        sheet.alpha_composite(
            v["image"],
            (i * frame_w + half_width - v["anchor"], frame_h - v["height"]),
        )

    scale = config["exportScale"]
    out_w = math.ceil(frame_w * scale)
    out_h = math.ceil(frame_h * scale)
    sheet = sheet.resize((out_w * len(views), out_h), Image.LANCZOS)

    output = ROOT / config["output"]
    output.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(output, optimize=True)
    print(f"wrote {config['output']}: {len(views)} frames, frameWidth={out_w} frameHeight={out_h}")
    print("frame order:", ", ".join(v["name"] for v in config["views"]))


if __name__ == "__main__":
    main(sys.argv[1])
