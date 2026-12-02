#!/usr/bin/env python3
"""Prepares the CC0 Quaternius modular characters for the Babylon.js client.

Sources (both CC0 1.0, by Quaternius, free "Standard" versions on itch.io):
  Universal Base Characters        https://quaternius.com/packs/universalbasecharacters.html
  Modular Character Outfits Fantasy https://quaternius.com/packs/modularcharacteroutfitsfantasy.html

Writes (only) apps/client-babylon/public/assets/third-party/quaternius/characters/:
  *.gltf, *.bin            glTF parts: base bodies, hair, outfit parts (all share
                           one 65-joint skeleton). One flat folder: Babylon's
                           loader refuses "../" in glTF URIs.
  *.jpg, *.png             textures reduced from 4096 to 2048 px, plus Highland
                           palette variants of the outfit colour maps
  CHARACTERS.json          what was prepared, sources and licence

Usage:
  python3 tools/assets/prepare_quaternius_characters.py [--zips DIR]
    --zips DIR  use already-downloaded "...[Standard].zip" files from DIR
                instead of downloading them through itch.io's free download.
"""

import colorsys
import json
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "apps/client-babylon/public/assets/third-party/quaternius/characters"
PACKS = {
    "universal-base-characters": "Universal Base Characters[Standard]",
    "modular-character-outfits-fantasy": "Modular Character Outfits - Fantasy[Standard]",
}
TEXTURE_SIZE = 2048

BASES = ["Superhero_Male_FullBody", "Superhero_Female_FullBody"]
HAIR = ["Hair_SimpleParted", "Hair_Buns", "Hair_Long", "Hair_Buzzed", "Hair_BuzzedFemale", "Hair_Beard", "Eyebrows_Regular", "Eyebrows_Female"]
OUTFIT_PARTS = [
    f"{body}_{outfit}_{part}"
    for body in ("Male", "Female")
    for outfit, parts in (("Peasant", ("Arms", "Body", "Legs", "Feet")), ("Ranger", ("Arms", "Body", "Legs", "Feet", "Feet_Boots", "Head_Hood", "Acc_Pauldron", "Acc_Pauldrons")))
    for part in parts
]


def curl(args, **kw):
    return subprocess.run(["curl", "-sSfL", *args], check=True, capture_output=True, **kw).stdout


def download_pack(game: str, dest: Path, jar: Path) -> Path:
    """itch.io's free download: purchase page -> download page -> signed file URL."""
    import re
    page = curl(["-c", str(jar), "-b", str(jar), f"https://quaternius.itch.io/{game}/purchase"]).decode()
    csrf = re.search(r'name="csrf_token" value="([^"]+)"', page).group(1)
    url = json.loads(curl(["-c", str(jar), "-b", str(jar), "-X", "POST", f"https://quaternius.itch.io/{game}/download_url", "--data-urlencode", f"csrf_token={csrf}"]))["url"]
    page = curl(["-c", str(jar), "-b", str(jar), url]).decode()
    csrf = re.search(r'name="csrf_token" value="([^"]+)"', page).group(1)
    upload = re.search(r'data-upload_id="(\d+)"', page).group(1)
    key = url.rsplit("/download/", 1)[1]
    signed = json.loads(curl(["-c", str(jar), "-b", str(jar), "-X", "POST", f"https://quaternius.itch.io/{game}/file/{upload}?source=game_download&key={key}", "--data-urlencode", f"csrf_token={csrf}"]))["url"]
    out = dest / f"{PACKS[game]}.zip"
    out.write_bytes(curl([signed]))
    return out


def recolour(src: Path, dst: Path, rules):
    """Palette remap by hue band: each rule maps (hue range, min saturation)
    to a target colour, keeping the painted shading (value)."""
    im = Image.open(src).convert("RGB").resize((TEXTURE_SIZE, TEXTURE_SIZE), Image.LANCZOS)
    px = im.load()
    for y in range(TEXTURE_SIZE):
        for x in range(TEXTURE_SIZE):
            r, g, b = (c / 255 for c in px[x, y])
            h, s, v = colorsys.rgb_to_hsv(r, g, b)
            for (h0, h1), smin, vmin, target, keep in rules:
                if h0 <= h * 360 <= h1 and s >= smin and v >= vmin:
                    th, ts, tv = colorsys.rgb_to_hsv(*target)
                    nv = min(1, tv * (keep + (1 - keep) * (v / 0.6)))
                    r, g, b = colorsys.hsv_to_rgb(th, ts, nv)
                    break
            px[x, y] = (int(r * 255), int(g * 255), int(b * 255))
    im.save(dst, quality=90)


def main():
    args = sys.argv[1:]
    work = Path(tempfile.mkdtemp(prefix="quaternius-"))
    zips = Path(args[args.index("--zips") + 1]) if "--zips" in args else None
    extracted = work / "x"
    for game, folder in PACKS.items():
        z = zips / f"{folder}.zip" if zips else None
        if not z or not z.exists():
            print("downloading", game)
            z = download_pack(game, work, work / "cookies.txt")
        with zipfile.ZipFile(z) as f:
            f.extractall(extracted)

    base_dir = extracted / PACKS["universal-base-characters"] / "Base Characters/Godot - UE"
    hair_dir = extracted / PACKS["universal-base-characters"] / "Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)"
    parts_dir = extracted / PACKS["modular-character-outfits-fantasy"] / "Exports/glTF (Godot-Unreal)/Modular Parts"
    textures = OUT
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)

    def copy_gltf(src_dir: Path, name: str, dest: str):
        gltf = json.loads((src_dir / f"{name}.gltf").read_text())
        for buf in gltf.get("buffers", []):
            shutil.copy(src_dir / buf["uri"], OUT / buf["uri"])
        for img in gltf.get("images", []):
            src = src_dir / img["uri"]
            if not src.exists():  # a few files reference "<name>_png.png" for "<name>.png"
                src = src.with_name(src.name.replace("_png.png", ".png"))
            normal = "Normal" in img["uri"]
            out_name = Path(img["uri"]).stem + (".png" if normal else ".jpg")
            if not (textures / out_name).exists():
                im = Image.open(src)
                im = im.convert("RGB").resize((TEXTURE_SIZE, TEXTURE_SIZE), Image.LANCZOS)
                im.save(textures / out_name, **({} if normal else {"quality": 90}))
            img["uri"] = out_name
            img["mimeType"] = "image/png" if normal else "image/jpeg"
        (OUT / f"{name}.gltf").write_text(json.dumps(gltf))

    for name in BASES:
        copy_gltf(base_dir, name, "base")
    for name in HAIR:
        copy_gltf(hair_dir, name, "hair")
    available = {p.stem for p in parts_dir.glob("*.gltf")}
    outfit_parts = [p for p in OUTFIT_PARTS if p in available]
    for name in outfit_parts:
        copy_gltf(parts_dir, name, "outfits")

    # Highland palette variants (ART_BIBLE §7.3): ivory cloth with crimson
    # accents from the Peasant outfit; indigo from the Ranger's greens.
    ivory, crimson, indigo, leather = (0.93, 0.89, 0.8), (0.55, 0.12, 0.13), (0.17, 0.22, 0.42), (0.36, 0.24, 0.15)
    recolour(parts_dir / "T_Peasant_BaseColor.png", textures / "T_Peasant_Highland_BaseColor.jpg", [
        ((180, 260), 0.15, 0.1, crimson, 0.55),   # blue tunic -> crimson
        ((20, 60), 0.0, 0.42, ivory, 0.6),        # light tan cloth -> ivory
    ])
    recolour(parts_dir / "T_Ranger_BaseColor.png", textures / "T_Ranger_Highland_BaseColor.jpg", [
        ((70, 170), 0.2, 0.05, indigo, 0.5),      # greens -> indigo
        ((15, 45), 0.3, 0.05, leather, 0.55),     # warm browns -> darker leather
    ])

    (OUT / "CHARACTERS.json").write_text(json.dumps({
        "license": "CC0 1.0", "author": "Quaternius",
        "sources": ["https://quaternius.com/packs/universalbasecharacters.html", "https://quaternius.com/packs/modularcharacteroutfitsfantasy.html"],
        "bases": BASES, "hair": HAIR, "outfitParts": outfit_parts,
        "highlandVariants": ["T_Peasant_Highland_BaseColor.jpg (derived)", "T_Ranger_Highland_BaseColor.jpg (derived)"],
    }, indent=2) + "\n")
    shutil.rmtree(work)
    print(f"prepared {len(BASES)} bases, {len(HAIR)} hair, {len(outfit_parts)} outfit parts in {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
