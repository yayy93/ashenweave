#!/usr/bin/env python3
"""Generates the PLACEHOLDER Highland Kingdoms tilesets used by the first maps.

Writes (never touching anything else):
  public/assets/tilesets/highlands-terrain.png / .tsj   ground tiles + terrain brush
  public/assets/tilesets/highlands-props/*.png          one image per prop
  public/assets/tilesets/highlands-props.tsj            props with collision shapes
  tools/art/placeholder-tile-ids.json                   tile IDs for tools/maps/build_starter_maps.py

Replacing placeholders: draw final art at the same pixel size and overwrite
the PNGs (maps refer to tile IDs, not pixels). If a prop's size changes, update
its imagewidth/imageheight and collision shape in Tiled's tileset editor.
Re-running this script overwrites the placeholder PNGs and .tsj files, so once
real art or hand-edited tilesets exist, don't run it (it refuses unless --force).

Usage: python3 tools/art/build_placeholder_tilesets.py [--force]
"""

import json
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/assets/tilesets"
T = 64  # tile size, px
SS = 3  # supersampling for props

TILED = {"tiledversion": "1.11.2", "version": "1.10", "type": "tileset"}

# ---------------------------------------------------------------- terrain

TERRAINS = ["grass", "earth", "cobble", "rock"]
TERRAIN_COLORS = ["#5b8a3c", "#9a7448", "#8f8a80", "#8c7d68"]


def periodic_noise(seed, cells, size=T):
    """Tileable value noise in [0, 1], period `size`."""
    rnd = random.Random(seed)
    lattice = [[rnd.random() for _ in range(cells)] for _ in range(cells)]
    out = [[0.0] * size for _ in range(size)]
    for y in range(size):
        for x in range(size):
            gx, gy = x / size * cells, y / size * cells
            x0, y0 = int(gx), int(gy)
            fx, fy = gx - x0, gy - y0
            fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
            a = lattice[y0 % cells][x0 % cells]
            b = lattice[y0 % cells][(x0 + 1) % cells]
            c = lattice[(y0 + 1) % cells][x0 % cells]
            d = lattice[(y0 + 1) % cells][(x0 + 1) % cells]
            out[y][x] = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
    return out


def fbm(seed, size=T):
    layers = [(periodic_noise(seed + i, 2 ** (i + 2), size), 0.5 ** i) for i in range(4)]
    total = sum(w for _, w in layers)
    return [[sum(n[y][x] * w for n, w in layers) / total for x in range(size)] for y in range(size)]


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def shade(rgb, f):
    return tuple(max(0, min(255, int(c * f))) for c in rgb)


def mix(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def terrain_texture(kind):
    """A tileable 64x64 texture for one terrain."""
    rnd = random.Random(TERRAINS.index(kind) + 1)
    img = Image.new("RGB", (T, T))
    px = img.load()
    n = fbm({"grass": 11, "earth": 23, "cobble": 37, "rock": 51}[kind])
    if kind == "grass":
        lo, hi = hex_rgb("#4a7a33"), hex_rgb("#7a9a45")
        for y in range(T):
            for x in range(T):
                px[x, y] = mix(lo, hi, n[y][x])
        d = ImageDraw.Draw(img)
        for _ in range(70):  # blades
            x, y = rnd.randrange(T), rnd.randrange(T)
            c = shade(px[x, y], rnd.choice([0.8, 1.18]))
            for dx in (0, T, -T):
                for dy in (0, T, -T):
                    d.line([(x + dx, y + dy), (x + dx + rnd.choice([-1, 0, 1]), y + dy - 3)], fill=c)
    elif kind == "earth":
        lo, hi = hex_rgb("#7d5c3a"), hex_rgb("#a8845a")
        for y in range(T):
            for x in range(T):
                px[x, y] = mix(lo, hi, n[y][x])
        d = ImageDraw.Draw(img)
        for _ in range(26):  # pebbles
            x, y, r = rnd.randrange(T), rnd.randrange(T), rnd.choice([1, 1, 2])
            for dx in (0, T, -T):
                for dy in (0, T, -T):
                    d.ellipse([x + dx - r, y + dy - r, x + dx + r, y + dy + r], fill=shade(hi, rnd.choice([0.75, 1.1])))
    elif kind == "cobble":
        base = hex_rgb("#8f8a80")
        pts = [(rnd.randrange(T), rnd.randrange(T)) for _ in range(18)]
        tones = [shade(base, rnd.uniform(0.82, 1.12)) for _ in pts]
        for y in range(T):
            for x in range(T):
                dists = sorted(
                    (min(abs(x - p[0]), T - abs(x - p[0])) ** 2 + min(abs(y - p[1]), T - abs(y - p[1])) ** 2, i)
                    for i, p in enumerate(pts)
                )
                (d1, i1), (d2, _) = dists[0], dists[1]
                edge = math.sqrt(d2) - math.sqrt(d1)
                c = tones[i1] if edge > 1.6 else shade(base, 0.55)
                px[x, y] = shade(c, 0.9 + 0.2 * n[y][x])
    elif kind == "rock":
        lo, hi = hex_rgb("#6e6352"), hex_rgb("#a39478")
        for y in range(T):
            for x in range(T):
                px[x, y] = mix(lo, hi, n[y][x])
        d = ImageDraw.Draw(img)
        for _ in range(16):  # scree stones
            x, y, r = rnd.randrange(T), rnd.randrange(T), rnd.randrange(2, 5)
            for dx in (0, T, -T):
                for dy in (0, T, -T):
                    d.polygon([(x + dx - r, y + dy), (x + dx, y + dy - r), (x + dx + r, y + dy + 1), (x + dx, y + dy + r)],
                              fill=shade(hi, rnd.uniform(0.8, 1.15)), outline=shade(lo, 0.8))
    return img


def corner_tile(corners, textures, noises):
    """corners: terrain index at (tl, tr, br, bl)."""
    tl, tr, br, bl = corners
    img = Image.new("RGB", (T, T))
    px = img.load()
    tex = [t.load() for t in textures]
    for y in range(T):
        for x in range(T):
            u, v = x / T, y / T
            w = [0.0] * 4
            w[tl] += (1 - u) * (1 - v)
            w[tr] += u * (1 - v)
            w[br] += u * v
            w[bl] += (1 - u) * v
            score = [w[i] + (noises[i][y][x] - 0.5) * 0.45 if w[i] > 0 else -1 for i in range(4)]
            order = sorted(range(4), key=lambda i: (score[i], i), reverse=True)
            first, second = order[0], order[1]
            c = tex[first][x, y]
            gap = score[first] - score[second]
            if score[second] > -1 and gap < 0.07:
                c = shade(mix(c, tex[second][x, y], 0.5 - gap / 0.14), 0.82)
            px[x, y] = c
    return img


def extra_tiles(grass):
    """Single tiles outside the terrain brush."""
    rnd = random.Random(7)
    tiles = {}

    def flowers(colors, count):
        img = grass.copy()
        d = ImageDraw.Draw(img)
        for _ in range(count):
            x, y = rnd.randrange(6, T - 6), rnd.randrange(6, T - 6)
            c = rnd.choice(colors)
            d.ellipse([x - 2, y - 2, x + 2, y + 2], fill=c)
            d.point((x, y), fill=(250, 235, 160))
        return img

    # Yellow highland daisies and red clover patches.
    tiles["grass-flowers-yellow"] = flowers([(236, 196, 48), (250, 214, 70)], 14)
    tiles["grass-flowers-red"] = flowers([(196, 60, 52), (220, 90, 70)], 10)
    img = grass.copy()
    d = ImageDraw.Draw(img)
    for _ in range(90):
        x, y = rnd.randrange(4, T - 4), rnd.randrange(10, T - 2)
        d.line([(x, y), (x + rnd.choice([-2, -1, 1, 2]), y - rnd.randrange(6, 11))], fill=(116, 150, 64))
    tiles["grass-tall"] = img
    # Teff fields: fine golden furrows, mature and young.
    for name, tone in (("farmland-golden", (196, 164, 88)), ("farmland-young", (128, 150, 72))):
        img = Image.new("RGB", (T, T), shade(tone, 0.9))
        d = ImageDraw.Draw(img)
        for y in range(0, T, 8):
            d.rectangle([0, y, T, y + 2], fill=shade(tone, 0.68))
            for x in range(0, T, 3):
                d.line([(x, y + 3), (x + 1, y + 6)], fill=shade(tone, rnd.uniform(1.0, 1.2)))
        tiles[name] = img
    # Impassable dark crag (marked collides).
    rock = terrain_texture("rock")
    img = rock.point(lambda c: int(c * 0.55))
    d = ImageDraw.Draw(img)
    for _ in range(6):
        x, y = rnd.randrange(T), rnd.randrange(T)
        d.line([(x, y), (x + rnd.randrange(-14, 14), y + rnd.randrange(6, 18))], fill=(40, 34, 28), width=2)
    tiles["crag"] = img
    # Marker painted on the hidden "collision" tile layer.
    img = Image.new("RGB", (T, T), (200, 40, 40))
    d = ImageDraw.Draw(img)
    d.rectangle([2, 2, T - 3, T - 3], outline=(255, 210, 210), width=2)
    d.line([(4, 4), (T - 5, T - 5)], fill=(255, 210, 210), width=2)
    d.line([(T - 5, 4), (4, T - 5)], fill=(255, 210, 210), width=2)
    tiles["collision-marker"] = img
    return tiles


EXTRA_PROPERTIES = {
    "crag": [{"name": "collides", "type": "bool", "value": True}],
    "collision-marker": [{"name": "collides", "type": "bool", "value": True}],
}


def build_terrain():
    textures = [terrain_texture(k) for k in TERRAINS]
    noises = [fbm(101 + i) for i in range(4)]
    columns = 16
    tiles = []
    for index in range(256):
        tl, tr, br, bl = index % 4, (index // 4) % 4, (index // 16) % 4, index // 64
        tiles.append(corner_tile((tl, tr, br, bl), textures, noises))
    extras = extra_tiles(textures[0])
    extra_ids = {}
    for name, img in extras.items():
        extra_ids[name] = len(tiles)
        tiles.append(img)

    rows = math.ceil(len(tiles) / columns)
    sheet = Image.new("RGB", (columns * T, rows * T), (0, 0, 0))
    for i, tile in enumerate(tiles):
        sheet.paste(tile, ((i % columns) * T, (i // columns) * T))
    sheet.save(OUT / "highlands-terrain.png", optimize=True)

    wangtiles = []
    for index in range(256):
        tl, tr, br, bl = index % 4, (index // 4) % 4, (index // 16) % 4, index // 64
        # Corner wang IDs: [top, top-right, right, bottom-right, bottom, bottom-left, left, top-left], 1-based colors.
        wangtiles.append({"tileid": index, "wangid": [0, tr + 1, 0, br + 1, 0, bl + 1, 0, tl + 1]})
    tile_entries = [
        {"id": tid, "type": name, **({"properties": EXTRA_PROPERTIES[name]} if name in EXTRA_PROPERTIES else {})}
        for name, tid in extra_ids.items()
    ]
    tileset = {
        **TILED,
        "name": "highlands-terrain",
        "class": "",
        "columns": columns,
        "image": "highlands-terrain.png",
        "imagewidth": columns * T,
        "imageheight": rows * T,
        "margin": 0,
        "spacing": 0,
        "tilecount": len(tiles),
        "tilewidth": T,
        "tileheight": T,
        "properties": [{"name": "placeholder", "type": "bool", "value": True}],
        "tiles": tile_entries,
        "wangsets": [{
            "name": "Highland ground",
            "class": "",
            "tile": 0,
            "type": "corner",
            "colors": [
                {"name": name.capitalize(), "color": TERRAIN_COLORS[i], "tile": i * 85, "probability": 1}
                for i, name in enumerate(TERRAINS)
            ],
            "wangtiles": wangtiles,
        }],
    }
    (OUT / "highlands-terrain.tsj").write_text(json.dumps(tileset, indent=1) + "\n")
    return extra_ids


# ---------------------------------------------------------------- props

OUTLINE = (38, 30, 24, 255)


class Canvas:
    """Draws at SS x scale, saved downsampled for smooth edges."""

    def __init__(self, w, h):
        self.w, self.h = w, h
        self.img = Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.img)

    def s(self, *v):
        return [c * SS for c in v]

    def ellipse(self, cx, cy, rx, ry, fill, outline=None, width=1):
        self.d.ellipse(self.s(cx - rx, cy - ry, cx + rx, cy + ry), fill=fill, outline=outline, width=width * SS)

    def rect(self, x0, y0, x1, y1, fill, outline=None, width=1):
        self.d.rectangle(self.s(x0, y0, x1, y1), fill=fill, outline=outline, width=width * SS)

    def poly(self, pts, fill, outline=None, width=1):
        self.d.polygon([(x * SS, y * SS) for x, y in pts], fill=fill, outline=outline, width=width * SS)

    def line(self, pts, fill, width=1):
        self.d.line([(x * SS, y * SS) for x, y in pts], fill=fill, width=max(1, int(width * SS)))

    def shadow(self, cx, cy, rx, ry, alpha=70):
        layer = Image.new("RGBA", self.img.size, (0, 0, 0, 0))
        ImageDraw.Draw(layer).ellipse(self.s(cx - rx, cy - ry, cx + rx, cy + ry), fill=(20, 26, 16, alpha))
        layer = layer.filter(ImageFilter.GaussianBlur(3 * SS))
        self.img.alpha_composite(layer)

    def save(self, path):
        self.img.resize((self.w, self.h), Image.LANCZOS).save(path, optimize=True)


def rgba(h, a=255):
    return (*hex_rgb(h), a)


def foliage_blob(c, cx, cy, r, base, rnd, lumps=9):
    dark, mid, light = rgba(base), (*shade(hex_rgb(base), 1.25), 255), (*shade(hex_rgb(base), 1.55), 255)
    c.ellipse(cx, cy, r, r * 0.92, dark, OUTLINE, 1)
    for _ in range(lumps):
        a = rnd.uniform(0, math.tau)
        d = rnd.uniform(0, r * 0.55)
        c.ellipse(cx + math.cos(a) * d, cy + math.sin(a) * d - r * 0.1, r * 0.42, r * 0.36, mid)
    for _ in range(lumps // 2):
        c.ellipse(cx - r * 0.3 + rnd.uniform(-4, 4), cy - r * 0.38 + rnd.uniform(-4, 4), r * 0.22, r * 0.18, light)


def thatch_cone(c, cx, top, base_y, rx, ry, color):
    dark = (*shade(hex_rgb(color), 0.7), 255)
    c.poly([(cx, top), (cx + rx, base_y), (cx - rx, base_y)], rgba(color), OUTLINE, 1)
    c.ellipse(cx, base_y, rx, ry, rgba(color), OUTLINE, 1)
    c.poly([(cx, top), (cx + rx, base_y), (cx + rx * 0.2, base_y + ry * 0.9)], dark)
    for i in range(1, 6):  # straw bands
        t = i / 6
        c.line([(cx - rx * t, top + (base_y - top) * t), (cx + rx * t, top + (base_y - top) * t)], (*shade(hex_rgb(color), 0.8), 255), 1)
    c.rect(cx - 2, top - 12, cx + 2, top + 2, rgba("#4a3a2a"))  # finial
    c.ellipse(cx, top - 13, 4, 3, rgba("#c9a24a"))


PROPS = []


def prop(name, w, h, kind, shapes, properties=None):
    def register(fn):
        PROPS.append({"name": name, "w": w, "h": h, "kind": kind, "shapes": shapes, "draw": fn, "properties": properties or []})
        return fn
    return register


def circle(cx, cy, r, group=None):
    return {"ellipse": True, "x": cx - r, "y": cy - r, "width": 2 * r, "height": 2 * r, **({"type": group} if group else {})}


def ellipse(cx, cy, rx, ry, group=None):
    return {"ellipse": True, "x": cx - rx, "y": cy - ry, "width": 2 * rx, "height": 2 * ry, **({"type": group} if group else {})}


def rect(x, y, w, h, group=None):
    return {"x": x, "y": y, "width": w, "height": h, **({"type": group} if group else {})}


def polygon(pts, group=None):
    x0, y0 = pts[0]
    return {"x": x0, "y": y0, "polygon": [{"x": x - x0, "y": y - y0} for x, y in pts], **({"type": group} if group else {})}


# Collision sizes include room for a character's body (players are points).

@prop("tree-juniper", 128, 176, "tree", [circle(64, 162, 22)])
def _(c):
    rnd = random.Random(1)
    c.shadow(64, 164, 40, 12)
    c.rect(58, 128, 70, 166, rgba("#5a3d28"), OUTLINE)
    for i, (y, r) in enumerate([(122, 46), (92, 40), (64, 32), (40, 22)]):
        foliage_blob(c, 64, y, r, "#2f5a34", rnd, 7)


@prop("tree-acacia", 192, 160, "tree", [circle(96, 148, 18)])
def _(c):
    rnd = random.Random(2)
    c.shadow(96, 150, 70, 14)
    c.poly([(90, 150), (102, 150), (100, 96), (120, 64), (114, 62), (96, 88), (80, 60), (74, 64), (92, 98)], rgba("#6a4a30"), OUTLINE)
    for x in range(30, 170, 22):
        foliage_blob(c, x, 52 + rnd.uniform(-6, 6), 26, "#4d7034", rnd, 5)
    c.ellipse(96, 44, 70, 16, (*shade(hex_rgb("#4d7034"), 1.3), 120))


@prop("tree-dead", 128, 160, "tree", [circle(64, 148, 16)])
def _(c):
    c.shadow(64, 150, 34, 10)
    wood = rgba("#5b4a3c")
    c.poly([(58, 152), (70, 152), (68, 90), (64, 60), (60, 90)], wood, OUTLINE)
    for (x0, y0, x1, y1) in [(66, 100, 100, 60), (62, 110, 26, 74), (65, 78, 84, 36), (63, 84, 40, 44), (98, 62, 112, 52), (28, 76, 16, 66)]:
        c.line([(x0, y0), (x1, y1)], OUTLINE, 6)
        c.line([(x0, y0), (x1, y1)], wood, 4)


@prop("giant-lobelia", 64, 128, "plant", [circle(32, 118, 12)])
def _(c):
    c.shadow(32, 120, 20, 7)
    c.rect(29, 80, 35, 120, rgba("#6a5a3a"), OUTLINE)
    for i in range(10):  # spike of tiny flowers
        y = 18 + i * 6
        c.ellipse(32, y, 9 - i * 0.3, 5, rgba("#4f6e4a"), OUTLINE)
        c.ellipse(30, y - 1, 3, 2, rgba("#7d9c6e"))
    for a in range(0, 360, 40):  # rosette
        r = math.radians(a)
        c.poly([(32, 104), (32 + math.cos(r) * 22, 104 + math.sin(r) * 9), (32 + math.cos(r + 0.4) * 10, 104 + math.sin(r + 0.4) * 4)], rgba("#5f8a4a"), OUTLINE)


@prop("bush", 64, 56, "plant", [])
def _(c):
    rnd = random.Random(4)
    c.shadow(32, 48, 26, 7)
    foliage_blob(c, 32, 32, 22, "#3f6a35", rnd, 6)


@prop("heather-clump", 64, 40, "plant", [])
def _(c):
    rnd = random.Random(5)
    for _ in range(14):
        x, y = rnd.uniform(10, 54), rnd.uniform(14, 34)
        c.ellipse(x, y, 6, 5, rgba(rnd.choice(["#8a5a8a", "#a0709a", "#6e4a72"])))
        c.ellipse(x - 1, y - 2, 2, 2, rgba("#c49ac0"))


@prop("rock-large", 128, 96, "rock", [ellipse(64, 72, 50, 22)])
def _(c):
    c.shadow(66, 78, 56, 14)
    c.poly([(16, 76), (24, 44), (52, 24), (88, 26), (114, 50), (112, 78), (70, 88)], rgba("#7a7466"), OUTLINE, 1)
    c.poly([(24, 44), (52, 24), (88, 26), (70, 50), (36, 56)], rgba("#9d968a"))
    c.poly([(88, 26), (114, 50), (112, 78), (84, 60)], rgba("#625c50"))


@prop("rock-small", 64, 48, "rock", [circle(32, 34, 18)])
def _(c):
    c.shadow(33, 38, 26, 8)
    c.poly([(10, 36), (16, 18), (34, 10), (54, 20), (54, 38), (30, 44)], rgba("#7a7466"), OUTLINE, 1)
    c.poly([(16, 18), (34, 10), (44, 22), (22, 28)], rgba("#a39c90"))


@prop("rock-outcrop", 192, 128, "rock", [polygon([(18, 108), (40, 66), (100, 54), (164, 70), (180, 108), (96, 122)])])
def _(c):
    c.shadow(98, 108, 90, 18)
    c.poly([(14, 110), (30, 60), (70, 24), (120, 18), (168, 46), (182, 108), (100, 124)], rgba("#7d705c"), OUTLINE, 1)
    c.poly([(30, 60), (70, 24), (120, 18), (110, 52), (60, 70)], rgba("#a2937a"))
    c.poly([(120, 18), (168, 46), (182, 108), (130, 80)], rgba("#5e5444"))
    c.line([(70, 70), (84, 110)], OUTLINE, 2)


@prop("house-round", 192, 208, "building", [ellipse(96, 170, 74, 30)])
def _(c):
    c.shadow(96, 178, 86, 22)
    wall = rgba("#a8875e")
    c.ellipse(96, 172, 72, 26, wall, OUTLINE)
    c.rect(24, 120, 168, 172, wall)
    c.line([(24, 120), (24, 172)], OUTLINE, 1)
    c.line([(168, 120), (168, 172)], OUTLINE, 1)
    rnd = random.Random(8)
    for _ in range(30):  # stones in the wall
        x, y = rnd.uniform(30, 162), rnd.uniform(126, 178)
        c.ellipse(x, y, 5, 3, rgba("#8f7250"))
    c.rect(84, 140, 108, 182, rgba("#3e2c1e"), OUTLINE)  # doorway
    thatch_cone(c, 96, 22, 126, 92, 30, "#c8a35a")


@prop("house-long", 256, 208, "building", [rect(16, 128, 224, 64)])
def _(c):
    c.shadow(128, 186, 124, 18)
    c.rect(18, 112, 238, 190, rgba("#9e8a6c"), OUTLINE)
    rnd = random.Random(9)
    for row in range(6):
        for col in range(14):
            x = 22 + col * 16 + (8 if row % 2 else 0)
            if x < 234:
                c.rect(x, 116 + row * 12, x + 13, 125 + row * 12, rgba(rnd.choice(["#b09a78", "#8f7a5e", "#a38e6e"])))
    c.rect(116, 146, 140, 190, rgba("#3e2c1e"), OUTLINE)
    for x in (48, 196):
        c.rect(x, 140, x + 18, 158, rgba("#2a2018"), OUTLINE)
    roof = "#c09a52"
    c.poly([(4, 120), (40, 30), (216, 30), (252, 120)], rgba(roof), OUTLINE, 1)
    c.poly([(40, 30), (216, 30), (200, 60), (56, 60)], (*shade(hex_rgb(roof), 1.15), 255))
    for i in range(1, 7):
        y = 30 + i * 13
        c.line([(40 - i * 5, y), (216 + i * 5, y)], (*shade(hex_rgb(roof), 0.78), 255), 1)
    c.rect(60, 20, 196, 32, rgba("#7a5a32"), OUTLINE)


@prop("granary", 96, 128, "building", [circle(48, 112, 26)])
def _(c):
    c.shadow(48, 116, 36, 10)
    for x in (28, 46, 64):
        c.rect(x, 96, x + 5, 118, rgba("#5a3d28"), OUTLINE)
    c.ellipse(48, 96, 34, 12, rgba("#8f6a44"), OUTLINE)
    c.rect(14, 62, 82, 96, rgba("#9a7650"))
    c.line([(14, 62), (14, 96)], OUTLINE)
    c.line([(82, 62), (82, 96)], OUTLINE)
    thatch_cone(c, 48, 14, 64, 44, 14, "#c8a35a")


@prop("well", 96, 96, "structure", [circle(48, 68, 26)])
def _(c):
    c.shadow(48, 74, 40, 12)
    c.ellipse(48, 70, 34, 16, rgba("#8a8478"), OUTLINE)
    c.ellipse(48, 64, 34, 16, rgba("#a39d90"), OUTLINE)
    c.ellipse(48, 64, 24, 10, rgba("#2a3438"))
    c.ellipse(46, 62, 10, 4, rgba("#4a6670"))
    for x in (16, 76):
        c.rect(x, 18, x + 5, 66, rgba("#5a3d28"), OUTLINE)
    c.rect(14, 14, 82, 20, rgba("#6a4a30"), OUTLINE)
    c.line([(48, 20), (48, 54)], rgba("#3a2a1a"))
    c.rect(42, 50, 54, 58, rgba("#7a5a3a"), OUTLINE)


@prop("market-stall", 128, 120, "structure", [rect(10, 82, 108, 30)])
def _(c):
    c.shadow(64, 108, 60, 10)
    c.rect(12, 80, 116, 108, rgba("#7a5a3a"), OUTLINE)
    for i, color in enumerate(["#c9a24a", "#b0442e", "#6a8a3a", "#d8c8a0", "#8a5a2a"]):
        c.ellipse(26 + i * 19, 78, 8, 5, rgba(color), OUTLINE)
    for x in (14, 110):
        c.rect(x, 28, x + 5, 106, rgba("#5a3d28"), OUTLINE)
    for i in range(6):  # striped awning
        x0 = 6 + i * 20
        c.poly([(x0, 20), (x0 + 20, 20), (x0 + 22, 46), (x0 + 2, 46)], rgba("#b0442e" if i % 2 else "#e6d6a8"), OUTLINE)


@prop("fence-horizontal", 64, 40, "fence", [rect(0, 26, 64, 10, "low")])
def _(c):
    for x in (6, 54):
        c.rect(x, 6, x + 5, 34, rgba("#6a4a30"), OUTLINE)
    for y in (12, 24):
        c.rect(0, y, 64, y + 4, rgba("#8a6440"), OUTLINE)


@prop("fence-vertical", 24, 80, "fence", [rect(6, 4, 12, 74, "low")])
def _(c):
    c.rect(9, 0, 15, 78, rgba("#8a6440"), OUTLINE)
    for y in (2, 38, 70):
        c.rect(7, y, 17, y + 8, rgba("#6a4a30"), OUTLINE)


@prop("signpost", 48, 88, "structure", [circle(24, 80, 8)])
def _(c):
    c.shadow(24, 82, 14, 5)
    c.rect(21, 18, 27, 84, rgba("#5a3d28"), OUTLINE)
    c.poly([(4, 20), (38, 20), (46, 28), (38, 36), (4, 36)], rgba("#a07a4a"), OUTLINE)
    c.poly([(44, 44), (10, 44), (2, 52), (10, 60), (44, 60)], rgba("#a07a4a"), OUTLINE)


@prop("log-bench", 96, 40, "furniture", [rect(6, 18, 84, 16, "low")])
def _(c):
    c.shadow(48, 32, 42, 6)
    c.ellipse(48, 24, 42, 9, rgba("#7a5a3a"), OUTLINE)
    c.ellipse(86, 24, 6, 8, rgba("#b08a5a"), OUTLINE)


@prop("gathering-fire", 80, 64, "structure", [circle(40, 40, 20, "low")])
def _(c):
    rnd = random.Random(13)
    c.ellipse(40, 42, 26, 13, rgba("#3a2e26"))
    for a in range(0, 360, 30):
        r = math.radians(a)
        c.ellipse(40 + math.cos(r) * 26, 42 + math.sin(r) * 13, 6, 4, rgba("#8a8478"), OUTLINE)
    c.line([(28, 46), (52, 36)], rgba("#5a3d28"), 4)
    c.line([(28, 36), (52, 46)], rgba("#5a3d28"), 4)
    for color, s in (("#d8562a", 1.0), ("#f0a030", 0.65), ("#ffe08a", 0.35)):
        c.poly([(40 - 12 * s, 44), (40 - 4 * s, 10 + (1 - s) * 22), (40 + 2 * s, 26 + (1 - s) * 12), (40 + 8 * s, 14 + (1 - s) * 20), (40 + 12 * s, 44)], rgba(color))


@prop("clay-pots", 64, 56, "furniture", [circle(32, 44, 14, "low")])
def _(c):
    c.shadow(32, 48, 26, 6)
    for x, y, r in ((22, 38, 12), (42, 40, 10), (32, 30, 9)):
        c.ellipse(x, y, r, r * 1.1, rgba("#a0583a"), OUTLINE)
        c.ellipse(x, y - r * 0.9, r * 0.45, r * 0.2, rgba("#5a2a1a"))
        c.line([(x - r * 0.7, y), (x + r * 0.7, y)], rgba("#d8a070"), 1)


@prop("teff-stack", 80, 80, "furniture", [circle(40, 64, 18)])
def _(c):
    c.shadow(40, 68, 30, 8)
    c.poly([(12, 68), (40, 8), (68, 68)], rgba("#c9a85a"), OUTLINE)
    c.ellipse(40, 68, 28, 8, rgba("#b0904a"), OUTLINE)
    for y in (28, 44, 58):
        c.line([(40 - (y - 8) * 0.45, y), (40 + (y - 8) * 0.45, y)], rgba("#a07a3a"), 1)


@prop("banner-pole", 48, 160, "structure", [circle(24, 152, 8)])
def _(c):
    c.shadow(24, 154, 12, 4)
    c.rect(21, 8, 27, 156, rgba("#5a3d28"), OUTLINE)
    c.ellipse(24, 8, 5, 5, rgba("#c9a24a"), OUTLINE)
    c.poly([(27, 16), (46, 18), (44, 70), (36, 62), (27, 72)], rgba("#9a2a26"), OUTLINE)
    c.poly([(30, 30), (42, 30), (40, 40), (32, 40)], rgba("#d8b04a"))


@prop("cart", 128, 80, "furniture", [rect(14, 44, 100, 28)])
def _(c):
    c.shadow(64, 70, 58, 9)
    c.rect(18, 30, 112, 58, rgba("#8a6440"), OUTLINE)
    for x in range(22, 110, 14):
        c.line([(x, 32), (x, 56)], rgba("#6a4a30"), 1)
    for x in (32, 98):
        c.ellipse(x, 62, 13, 13, rgba("#5a3d28"), OUTLINE, 2)
        c.ellipse(x, 62, 3, 3, rgba("#3a2a1a"))
    c.line([(112, 44), (126, 50)], rgba("#6a4a30"), 3)


@prop("stele", 64, 256, "ruin", [rect(14, 232, 36, 18)])
def _(c):
    c.shadow(34, 246, 26, 8)
    stone, side = rgba("#a39a88"), rgba("#7a7262")
    c.rect(10, 232, 54, 250, rgba("#8a8272"), OUTLINE)  # base plinth
    c.poly([(18, 236), (18, 34), (32, 10), (46, 34), (46, 236)], stone, OUTLINE)
    c.poly([(40, 236), (40, 30), (46, 34), (46, 236)], side)
    for y in range(52, 220, 28):  # carved storeys and false windows
        c.line([(18, y), (46, y)], OUTLINE, 1)
        c.rect(25, y + 8, 33, y + 18, rgba("#5e584c"))
    c.ellipse(32, 24, 5, 5, rgba("#6e6858"))


@prop("stele-fallen", 192, 64, "ruin", [rect(10, 26, 172, 30)])
def _(c):
    c.shadow(96, 50, 90, 10)
    c.poly([(10, 26), (150, 22), (182, 36), (152, 54), (10, 56)], rgba("#9a9180"), OUTLINE)
    c.poly([(10, 46), (152, 46), (152, 54), (10, 56)], rgba("#746c5c"))
    for x in range(30, 150, 24):
        c.line([(x, 24), (x, 54)], OUTLINE, 1)
        c.rect(x + 8, 32, x + 16, 40, rgba("#5e584c"))
    c.poly([(150, 22), (160, 18), (166, 30)], rgba("#b0a896"), OUTLINE)


@prop("ruin-wall", 192, 128, "ruin", [rect(8, 92, 176, 28)])
def _(c):
    rnd = random.Random(21)
    c.shadow(96, 112, 90, 12)
    heights = [70, 82, 58, 40, 64, 30, 50, 74]
    for i, h in enumerate(heights):
        x = 8 + i * 22
        top = 116 - h
        c.rect(x, top, x + 22, 116, rgba("#8f8676"), OUTLINE)
        for y in range(int(top) + 4, 112, 12):
            c.line([(x, y), (x + 22, y)], rgba("#6e665a"), 1)
        c.rect(x, top, x + 22, top + 5, rgba("#b2a994"))
    for _ in range(8):
        c.ellipse(rnd.uniform(10, 180), rnd.uniform(114, 124), 7, 4, rgba("#8f8676"), OUTLINE)


@prop("ruin-pillar", 64, 144, "ruin", [circle(32, 130, 14)])
def _(c):
    c.shadow(32, 134, 22, 7)
    c.rect(14, 124, 50, 138, rgba("#8a8272"), OUTLINE)
    c.rect(20, 36, 44, 126, rgba("#a39a88"), OUTLINE)
    c.rect(38, 36, 44, 126, rgba("#7a7262"))
    c.poly([(16, 36), (22, 22), (36, 30), (48, 24), (48, 36)], rgba("#b2a994"), OUTLINE)


@prop("watchtower", 224, 416, "landmark", [ellipse(112, 376, 86, 30)])
def _(c):
    rnd = random.Random(30)
    c.shadow(116, 384, 104, 26)
    stone, dark = rgba("#958b78"), rgba("#6c6354")
    c.ellipse(112, 378, 90, 30, rgba("#7e7564"), OUTLINE)  # stepped base
    c.rect(22, 330, 202, 378, rgba("#7e7564"))
    c.ellipse(112, 330, 90, 30, rgba("#9a907c"), OUTLINE)
    c.poly([(40, 336), (54, 60), (170, 60), (184, 336)], stone, OUTLINE)  # tapering tower
    c.poly([(140, 336), (150, 60), (170, 60), (184, 336)], dark)
    for y in range(80, 330, 18):
        off = 0 if (y // 18) % 2 else 14
        for x in range(46 + off, 180, 28):
            c.line([(x, y), (x, y + 18)], rgba("#7a7062"), 1)
        c.line([(48 - (y - 60) * 0.05, y), (176 + (y - 60) * 0.05, y)], rgba("#7a7062"), 1)
    c.rect(98, 280, 126, 336, rgba("#2e2620"), OUTLINE)  # doorway
    for y in (150, 210):
        c.rect(104, y, 120, y + 30, rgba("#2e2620"), OUTLINE)
    # Broken crown: jagged top, missing chunks.
    c.poly([(50, 64), (50, 40), (66, 40), (66, 28), (82, 28), (84, 52), (104, 46), (110, 22), (124, 22), (128, 50), (146, 56), (150, 30), (166, 30), (174, 64)], rgba("#a89e88"), OUTLINE)
    for _ in range(12):  # rubble
        c.ellipse(rnd.uniform(20, 204), rnd.uniform(372, 404), rnd.uniform(5, 10), rnd.uniform(3, 6), rgba("#8a8170"), OUTLINE)
    for _ in range(6):  # creeping vines
        x = rnd.uniform(60, 160)
        c.line([(x, rnd.uniform(200, 260)), (x + rnd.uniform(-10, 10), 330)], rgba("#4f6a3a"), 3)


def span_at(pts, y):
    """Leftmost and rightmost x where the polygon crosses height y."""
    xs = []
    for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]):
        if (y0 <= y < y1) or (y1 <= y < y0):
            xs.append(x0 + (y - y0) * (x1 - x0) / (y1 - y0))
    return min(xs), max(xs)


def mountain(c, pts, seed, snow=False):
    rnd = random.Random(seed)
    c.poly(pts, rgba("#7a6e5c"), OUTLINE, 1)
    # Lit left faces, shadowed right faces, horizontal strata.
    xs = [p[0] for p in pts]
    mid = (min(xs) + max(xs)) / 2
    c.poly([p for p in pts if p[0] <= mid + 20] + [(mid, pts[-1][1])], rgba("#958870"))
    for _ in range(9):
        y = rnd.uniform(min(p[1] for p in pts) + 30, max(p[1] for p in pts) - 10)
        left, right = span_at(pts, y)
        x = rnd.uniform(left, right)
        c.line([(max(left + 6, x - 50), y), (min(right - 6, x + 50), y)], rgba("#655a4a"), 2)
    if snow:
        top = min(pts, key=lambda p: p[1])
        c.poly([(top[0] - 40, top[1] + 50), top, (top[0] + 44, top[1] + 54), (top[0] + 10, top[1] + 40), (top[0] - 12, top[1] + 58)], rgba("#e8e6dc"))


# Amba: a flat-topped highland mesa with sheer cliffs.
@prop("mountain-amba", 640, 384, "mountain", [polygon([(20, 372), (60, 300), (580, 300), (624, 372)])])
def _(c):
    c.shadow(320, 366, 310, 24, 60)
    mountain(c, [(14, 376), (70, 300), (110, 120), (150, 90), (500, 86), (540, 120), (570, 300), (628, 376)], 41)
    c.poly([(150, 90), (500, 86), (480, 110), (170, 112)], rgba("#6e8a4a"))  # green plateau top
    for x in range(170, 480, 40):
        c.line([(x, 112), (x - 6, 296)], rgba("#5e5444"), 2)


@prop("mountain-peak", 512, 384, "mountain", [polygon([(20, 372), (120, 290), (400, 290), (496, 372)])])
def _(c):
    c.shadow(256, 366, 246, 22, 60)
    mountain(c, [(10, 378), (120, 250), (200, 120), (250, 30), (300, 110), (380, 200), (502, 378)], 42, snow=True)


def build_props():
    folder = OUT / "highlands-props"
    folder.mkdir(exist_ok=True)
    tiles = []
    for i, p in enumerate(PROPS):
        c = Canvas(p["w"], p["h"])
        p["draw"](c)
        c.save(folder / f"{p['name']}.png")
        objects = [{"id": j + 1, "name": "", "rotation": 0, "visible": True, "type": s.get("type", ""), **{k: v for k, v in s.items() if k != "type"}}
                   for j, s in enumerate(p["shapes"])]
        tiles.append({
            "id": i,
            "image": f"highlands-props/{p['name']}.png",
            "imagewidth": p["w"],
            "imageheight": p["h"],
            "type": p["kind"],
            "properties": [{"name": "name", "type": "string", "value": p["name"]}, *p["properties"]],
            **({"objectgroup": {"draworder": "index", "name": "", "objects": objects, "opacity": 1, "type": "objectgroup", "visible": True, "x": 0, "y": 0}} if objects else {}),
        })
    tileset = {
        **TILED,
        "name": "highlands-props",
        "class": "",
        "columns": 0,
        "grid": {"height": 1, "orientation": "orthogonal", "width": 1},
        "margin": 0,
        "spacing": 0,
        "tilecount": len(tiles),
        "tilewidth": max(p["w"] for p in PROPS),
        "tileheight": max(p["h"] for p in PROPS),
        "objectalignment": "bottomleft",
        "properties": [{"name": "placeholder", "type": "bool", "value": True}],
        "tiles": tiles,
    }
    (OUT / "highlands-props.tsj").write_text(json.dumps(tileset, indent=1) + "\n")
    return {p["name"]: i for i, p in enumerate(PROPS)}


def main():
    targets = [OUT / "highlands-terrain.tsj", OUT / "highlands-props.tsj"]
    if any(t.exists() for t in targets) and "--force" not in sys.argv:
        sys.exit("Placeholder tilesets already exist; re-run with --force to overwrite them.")
    OUT.mkdir(parents=True, exist_ok=True)
    extra = build_terrain()
    props = build_props()
    (ROOT / "tools/art/placeholder-tile-ids.json").write_text(json.dumps({"terrainExtras": extra, "props": props}, indent=1) + "\n")
    print(f"terrain: 256 brush tiles + {len(extra)} extras; props: {len(props)}")


if __name__ == "__main__":
    main()
