#!/usr/bin/env python3
"""Downloads the third-party CC0 assets used by the Babylon.js prototype.

Writes (only) under apps/client-babylon/public/assets/third-party/:
  polyhaven/models/<id>/...      glTF models (1k textures) from Poly Haven
  polyhaven/textures/<id>/...    PBR textures (diffuse, normal, AO/roughness/metal)
  polyhaven/hdris/<id>.hdr       sky and image-based lighting
  quaternius/mannequin.glb       rigged humanoid with animations
  CREDITS.json                   source, author and licence of every asset

Every asset here is CC0 (public domain). Re-running skips files that exist.
Usage: python3 tools/assets/fetch_babylon_prototype_assets.py
"""

import io
import json
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "apps/client-babylon/public/assets/third-party"

# (jacaranda_tree was tried and dropped: its 1k glTF is 205 MB, far too heavy
# for the browser.)
POLYHAVEN_MODELS = [
    "shrub_02", "shrub_04", "wild_rooibos_bush", "flower_gazania", "flower_ursinia",
    "namaqualand_boulder_03", "rock_07", "rock_09", "stone_fire_pit", "planter_pot_clay",
    "wicker_basket_01", "wooden_bucket_01", "wooden_crate_01", "wooden_stool_01", "tree_stump_01",
    "dry_branches_medium_01", "wooden_bowl_02", "wooden_barrels_01", "wooden_lantern_01", "wicker_basket_02",
]
POLYHAVEN_TEXTURES = {  # id -> resolution
    "reed_roof_04": "2k", "stone_wall": "2k", "rustic_stone_wall": "2k", "cobblestone_floor_04": "2k",
    "leafy_grass": "2k", "dirt_floor": "2k", "rough_wood": "1k", "patterned_clay_plaster": "1k", "bark_brown_02": "1k",
    "withered_grass": "1k", "rocky_trail": "1k", "grass_path_2": "1k",
}
POLYHAVEN_HDRIS = {"rustig_koppie_puresky": "2k"}
QUATERNIUS_UAL = "https://opengameart.org/sites/default/files/universal_animation_librarystandard.zip"


def get(url):
    # curl uses the system certificate store (some Python installs have none).
    return subprocess.run(["curl", "-sSfL", "--max-time", "300", "-A", "ashenweave-asset-fetch/1.0", url],
                          check=True, capture_output=True).stdout


def save(path, url):
    if path.exists():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(get(url))
    print("  ", path.relative_to(ROOT))


def polyhaven_credit(asset_id, kind):
    info = json.loads(get(f"https://api.polyhaven.com/info/{asset_id}"))
    return {
        "id": asset_id, "kind": kind, "name": info.get("name", asset_id),
        "authors": sorted(info.get("authors", {}).keys()),
        "source": f"https://polyhaven.com/a/{asset_id}", "license": "CC0 1.0",
    }


def main():
    credits = []
    for asset_id in POLYHAVEN_MODELS:
        print("model", asset_id)
        files = json.loads(get(f"https://api.polyhaven.com/files/{asset_id}"))
        gltf = files["gltf"]["1k"]["gltf"]
        base = OUT / "polyhaven/models" / asset_id
        save(base / f"{asset_id}.gltf", gltf["url"])
        for rel, entry in gltf.get("include", {}).items():
            save(base / rel, entry["url"])
        credits.append(polyhaven_credit(asset_id, "model"))

    for asset_id, res in POLYHAVEN_TEXTURES.items():
        print("texture", asset_id)
        files = json.loads(get(f"https://api.polyhaven.com/files/{asset_id}"))
        base = OUT / "polyhaven/textures" / asset_id
        for key, name in (("Diffuse", "diffuse"), ("nor_gl", "normal"), ("arm", "arm")):
            if key in files:
                save(base / f"{name}.jpg", files[key][res]["jpg"]["url"])
        credits.append(polyhaven_credit(asset_id, "texture"))

    for asset_id, res in POLYHAVEN_HDRIS.items():
        print("hdri", asset_id)
        files = json.loads(get(f"https://api.polyhaven.com/files/{asset_id}"))
        save(OUT / f"polyhaven/hdris/{asset_id}.hdr", files["hdri"][res]["hdr"]["url"])
        credits.append(polyhaven_credit(asset_id, "hdri"))

    mannequin = OUT / "quaternius/mannequin.glb"
    if not mannequin.exists():
        print("quaternius universal animation library")
        with zipfile.ZipFile(io.BytesIO(get(QUATERNIUS_UAL))) as z:
            name = next(n for n in z.namelist() if n.endswith("AnimationLibrary_Godot_Standard.glb"))
            mannequin.parent.mkdir(parents=True, exist_ok=True)
            mannequin.write_bytes(z.read(name))
            license_name = next(n for n in z.namelist() if n.endswith("License.txt"))
            (mannequin.parent / "License.txt").write_bytes(z.read(license_name))
    credits.append({
        "id": "quaternius-universal-animation-library", "kind": "character",
        "name": "Universal Animation Library (Standard): mannequin and 46 animations",
        "authors": ["Quaternius"], "source": "https://quaternius.com/packs/universalanimationlibrary.html",
        "download": QUATERNIUS_UAL, "license": "CC0 1.0",
    })

    (OUT / "CREDITS.json").write_text(json.dumps(credits, indent=2) + "\n")
    print(f"{len(credits)} assets credited in {(OUT / 'CREDITS.json').relative_to(ROOT)}")


if __name__ == "__main__":
    sys.exit(main())
