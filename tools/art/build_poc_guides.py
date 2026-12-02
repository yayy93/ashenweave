#!/usr/bin/env python3
"""Draws the GUIDE images for the visual proof of concept (docs/ART_PIPELINE.md §11).

Guides are flat colour blockouts, not artwork. They fix what the ChatGPT
paintings must follow: camera, scale, footprint, light direction and palette
(docs/ART_BIBLE.md §2-3). Each asset gets:
  guide.png             clean, attached to the generation (no text or markings)
  guide-annotated.png   for review: canvas, collision footprint, scale figure, notes

Writes only under art/source/ and art/bible/. Never touches game assets.
Footprints and canvas sizes are read from public/assets/tilesets/highlands-props.tsj,
so the guides always match what the maps expect. Refuses to overwrite unless --force.

Usage: python3 tools/art/build_poc_guides.py [--force]
"""

import json
import math
import random
import sys
import textwrap
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
PROPS_TSJ = ROOT / "public/assets/tilesets/highlands-props.tsj"

# Horizontal surfaces are drawn at 0.6 of their depth (ART_BIBLE §2.1).
K = 0.6
# Cast shadow offset per pixel of height: 0.6x height toward the lower right,
# with the ground-plane part foreshortened (ART_BIBLE §3.1).
SHADOW = (0.48, 0.22)
GENERATION_BG = (128, 128, 128, 255)


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


# Highland palette (ART_BIBLE §7.3) plus a few guide-only mixes.
C = {k: hex_rgb(v) for k, v in {
    "grass": "#8A8F4A", "grass_wet": "#5F7D3A", "grass_shade": "#3F5530",
    "red_earth": "#9A5A3A", "earth": "#B9825A", "dust": "#C2A27A",
    "basalt": "#3B3836", "basalt_lit": "#6B6460", "sandstone": "#B89A72",
    "juniper": "#2F4A35", "afroalpine": "#8FA08C", "teff": "#D4B064",
    "thatch": "#B8955A", "thatch_old": "#7D6748", "whitewash": "#E6DCCB",
    "crimson": "#8E1F24", "gold": "#C9A046", "ivory": "#EFE4CF", "indigo": "#2C3A6B",
    "bronze": "#8A5A2B", "shadow": "#2B3150",
    "ash": "#A9A6A0", "wall": "#A88C6A", "roof_earth": "#8E7052", "timber": "#4A3322",
    "end_grain": "#7A5A3A", "opening": "#21180F", "canopy": "#6E803E", "canopy_under": "#3A4A2A",
    "bark": "#55463A", "skin": "#6B452E", "hair": "#1E1612", "boot": "#5A3E28", "clay": "#9A5E3C",
    "heather": "#6E5A72",
}.items()}


def shade(rgb, f):
    return tuple(max(0, min(255, round(c * f))) for c in rgb)


def arc(cx, cy, rx, ry, a0, a1, n=32):
    return [(cx + rx * math.cos(a0 + (a1 - a0) * i / n), cy + ry * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]


def hull(points):
    pts = sorted(set(points))
    if len(pts) < 3:
        return pts

    def half(seq):
        out = []
        for p in seq:
            while len(out) >= 2 and (out[-1][0] - out[-2][0]) * (p[1] - out[-2][1]) - (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0]) <= 0:
                out.pop()
            out.append(p)
        return out[:-1]

    return half(pts) + half(reversed(pts))


def cast(points, height):
    """Ground shadow of a footprint raised to `height`."""
    dx, dy = SHADOW[0] * height, SHADOW[1] * height
    return hull(list(points) + [(x + dx, y + dy) for x, y in points])


class Ctx:
    """RGBA drawing surface in world pixels; every fill is lit from the left."""

    def __init__(self, w, h, scale, bg=(0, 0, 0, 0)):
        self.s = scale
        self.img = Image.new("RGBA", (round(w * scale), round(h * scale)), bg)

    def pt(self, x, y):
        return (x * self.s, y * self.s)

    def _mask(self, draw):
        m = Image.new("L", self.img.size, 0)
        draw(ImageDraw.Draw(m))
        return m

    def fill(self, mask, color, lit=1.12, dark=0.8, alpha=255):
        box = mask.getbbox()
        if not box:
            return
        w, h = box[2] - box[0], box[3] - box[1]
        # Left = lit, right = dark: the canonical light comes from the upper left.
        grad = Image.linear_gradient("L").rotate(90).resize((w, h))
        layer = Image.composite(Image.new("RGBA", (w, h), (*shade(color, dark), alpha)),
                                Image.new("RGBA", (w, h), (*shade(color, lit), alpha)), grad)
        out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        out.paste(layer, (0, 0), mask.crop(box))
        self.img.alpha_composite(out, box[:2])

    def poly(self, pts, color, lit=1.12, dark=0.8, alpha=255):
        self.fill(self._mask(lambda d: d.polygon([self.pt(*p) for p in pts], fill=255)), color, lit, dark, alpha)

    def ellipse(self, cx, cy, rx, ry, color, lit=1.12, dark=0.8, alpha=255):
        box = [*self.pt(cx - rx, cy - ry), *self.pt(cx + rx, cy + ry)]
        self.fill(self._mask(lambda d: d.ellipse(box, fill=255)), color, lit, dark, alpha)

    def rect(self, x0, y0, x1, y1, color, lit=1.12, dark=0.8, alpha=255):
        self.poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], color, lit, dark, alpha)

    def line(self, pts, color, width, alpha=255):
        layer = Image.new("RGBA", self.img.size, (0, 0, 0, 0))
        ImageDraw.Draw(layer).line([self.pt(*p) for p in pts], fill=(*color, alpha),
                                   width=max(1, round(width * self.s)), joint="curve")
        self.img.alpha_composite(layer)

    def erase(self, pts):
        m = self._mask(lambda d: d.polygon([self.pt(*p) for p in pts], fill=255))
        self.img.paste((0, 0, 0, 0), (0, 0, *self.img.size), m)


def box3(c, x0, x1, y_back, y_front, z, h, front, top, lit=1.12, dark=0.78):
    """A block standing on ground band y_back..y_front: front face, then top."""
    c.rect(x0, y_front - z - h, x1, y_front - z, front, lit, dark)
    c.rect(x0, y_back - z - h, x1, y_front - z - h, top, lit + 0.12, dark + 0.12)


def cylinder(c, cx, cy, rx_bottom, h, color, rx_top=None, top=None, lit=1.22, dark=0.6):
    rx_top = rx_bottom if rx_top is None else rx_top
    c.poly([(cx - rx_top, cy - h), (cx + rx_top, cy - h)] + arc(cx, cy, rx_bottom, rx_bottom * K, 0, math.pi), color, lit, dark)
    if top:
        c.ellipse(cx, cy - h, rx_top, rx_top * K, top, 1.25, 0.95)


def cone(c, cx, cy, rx, h, color):
    c.poly([(cx, cy - h)] + arc(cx, cy, rx, rx * K, 0, math.pi), color, 1.25, 0.62)


def band(c, cx, cy, rxb, rxt, h, z0, z1, color):
    """A horizontal course around a (tapered) cylinder, between heights z0 and z1."""
    r0 = rxb + (rxt - rxb) * z0 / h
    r1 = rxb + (rxt - rxb) * z1 / h
    c.poly(arc(cx, cy - z0, r0, r0 * K, 0, math.pi) + arc(cx, cy - z1, r1, r1 * K, math.pi, 0), color, 1.2, 0.6)
    # Worn thread-script line carved along the course.
    mid, r = (z0 + z1) / 2, (r0 + r1) / 2
    pts = [(cx + r * math.cos(a), cy - mid + r * K * math.sin(a) + 1.2 * math.sin(a * 22))
           for a in [0.15 + (math.pi - 0.3) * i / 120 for i in range(121)]]
    c.line(pts, shade(color, 0.55), 0.8)


# --- Assets ----------------------------------------------------------------
# Coordinates are world pixels inside each asset's canvas (bottom-left anchored
# in Tiled). Sizes match the placeholder each asset replaces.

def draw_elder_hall(c):
    # Main block: front wall 106 px tall (1.2x a person), flat earthen roof.
    box3(c, 24, 232, 128, 190, 0, 106, C["wall"], C["roof_earth"])
    # Parapet around the roof, so it reads as a flat roof seen from above.
    c.rect(24, 22, 232, 26, C["roof_earth"], 1.4, 1.1)
    c.rect(24, 22, 28, 84, C["roof_earth"], 1.4, 1.2)
    c.rect(228, 22, 232, 84, C["roof_earth"], 1.0, 0.9)
    c.rect(22, 80, 234, 86, C["roof_earth"], 1.3, 1.0)
    # Raised thatched lantern on the roof.
    box3(c, 100, 156, 150, 172, 106, 20, C["timber"], C["thatch"])
    for x in (108, 124, 140):
        c.rect(x, 52, x + 8, 62, C["opening"])
    # Base course of reused ash stone (the old civilisation under the new).
    c.rect(24, 176, 232, 190, C["ash"], 1.15, 0.8)
    c.line([(40, 183), (52, 183), (52, 179), (64, 179), (64, 184), (76, 181), (88, 184)], shade(C["ash"], 0.55), 0.8)
    # Timber bands with protruding round beam ends.
    for y in (88, 118, 152):
        c.rect(24, y, 232, y + 4, C["timber"])
        for x in range(30, 232, 16):
            c.ellipse(x, y + 2, 2.4, 2.4, C["end_grain"], 1.3, 0.9)
    # Carved door frame, arched opening (93 px at the apex: a person fits),
    # Ember Loom on the lintel.
    c.rect(108, 92, 148, 190, C["timber"], 1.25, 0.8)
    c.rect(115, 104, 141, 190, C["opening"])
    c.ellipse(128, 104, 13, 7, C["opening"])
    c.poly([(128, 84.5), (131.5, 88.5), (128, 92.5), (124.5, 88.5)], C["gold"], 1.3, 1.0)
    # Windows.
    for x0 in (48, 188):
        c.rect(x0, 122, x0 + 20, 144, C["timber"], 1.25, 0.8)
        c.rect(x0 + 3, 125, x0 + 17, 141, C["opening"])
    # Hanging woven cloth: ivory with a crimson and gold border.
    c.rect(158, 92, 172, 134, C["ivory"], 1.1, 0.85)
    c.rect(158, 126, 172, 128, C["gold"])
    c.rect(158, 128, 172, 134, C["crimson"])
    # Stone step, bench and pots in front.
    box3(c, 108, 148, 190, 204, 0, 5, C["sandstone"], C["sandstone"])
    box3(c, 36, 72, 186, 196, 0, 8, C["timber"], C["end_grain"])
    cylinder(c, 212, 196, 6, 12, C["clay"], top=shade(C["clay"], 0.6))
    cylinder(c, 225, 200, 5, 9, C["clay"], top=shade(C["clay"], 0.6))


def draw_acacia(c):
    c.ellipse(96, 151, 14, 3, C["grass"], 1.1, 0.9)
    c.poly([(88, 151), (104, 151), (100, 112), (99, 96), (94, 96), (92, 112)], C["bark"], 1.3, 0.7)
    c.line([(95, 100), (68, 66)], C["bark"], 5)
    c.line([(98, 98), (128, 62)], C["bark"], 5)
    c.line([(96, 100), (99, 60)], C["bark"], 4)
    # Flat umbrella crown: cool shaded underside, warm lit top.
    c.ellipse(98, 58, 86, 20, C["canopy_under"], 1.0, 0.7)
    for i in range(16):
        a = 2 * math.pi * i / 16
        c.ellipse(98 + 82 * math.cos(a), 46 + 22 * math.sin(a), 13, 8, C["canopy"], 1.2, 0.75)
    c.ellipse(98, 44, 84, 25, C["canopy"], 1.25, 0.8)
    c.ellipse(78, 37, 46, 12, C["canopy"], 1.4, 1.15, alpha=140)


TOWER = dict(cx=112, plinth_cy=350, plinth_rx=92, plinth_h=20, cy=322, rxb=62, rxt=52, h=282)


def draw_watchtower(c):
    t = TOWER
    cx = t["cx"]
    # Ash-stone plinth (its front edge meets the bottom of the collision footprint).
    cylinder(c, cx, t["plinth_cy"], t["plinth_rx"], t["plinth_h"], C["ash"], top=C["ash"], lit=1.15, dark=0.65)
    # Tapered basalt tower.
    cylinder(c, cx, t["cy"], t["rxb"], t["h"], C["basalt_lit"], rx_top=t["rxt"])
    for z0 in (40, 120, 200):
        band(c, cx, t["cy"], t["rxb"], t["rxt"], t["h"], z0, z0 + 9, C["ash"])
    # Open, broken top: rim, dark interior, surviving merlons on the left.
    top_y = t["cy"] - t["h"]
    c.ellipse(cx, top_y, t["rxt"], t["rxt"] * K, C["basalt_lit"], 1.35, 1.0)
    c.ellipse(cx, top_y + 2, t["rxt"] - 8, (t["rxt"] - 8) * K, C["opening"], 1.0, 0.9)
    for x0, y0 in ((62, 22), (80, 14), (99, 10)):
        c.rect(x0, y0, x0 + 14, y0 + 22, C["basalt_lit"], 1.3, 0.9)
        c.rect(x0, y0 - 3, x0 + 14, y0 + 1, C["basalt_lit"], 1.45, 1.2)
    # Collapse on the right side of the crown.
    c.erase([(124, -5), (230, -5), (230, 120), (196, 100), (176, 74), (160, 64), (146, 40), (136, 22)])
    # Doorway, arrow slits.
    c.rect(94, 262, 130, 359, C["ash"], 1.2, 0.85)
    c.rect(100, 276, 124, 359, C["opening"])
    c.ellipse(112, 276, 12, 8, C["opening"])
    for y in (110, 190):
        c.rect(109, y, 115, y + 20, C["opening"])
    # Remains of an external stair on the left, ending in air.
    for i in range(5):
        x0, yf = 26 + i * 9, 352 - i * 18
        c.rect(x0, yf - 12, x0 + 20, yf, C["ash"], 1.1, 0.75)
        c.rect(x0, yf - 17, x0 + 20, yf - 12, C["ash"], 1.35, 1.1)
    # Fallen blocks, heather and lichen.
    for x, y, r in ((178, 392, 7), (194, 384, 6), (166, 401, 6), (186, 402, 5)):
        c.ellipse(x, y, r, r * 0.7, C["basalt_lit"], 1.3, 0.7)
    for x, y in ((40, 396), (58, 403), (146, 404), (30, 388)):
        c.ellipse(x, y, 7, 3.5, C["heather"], 1.2, 0.8)
    for x, y in ((82, 240), (138, 170), (92, 150)):
        c.ellipse(x, y, 6, 4, C["afroalpine"], 1.1, 0.9, alpha=150)


# The Royal Guard: frame 96x128, feet at the bottom centre (48, 127).
GUARD_VIEWS = ("front", "back", "left", "right")


def draw_guard(c, ox, oy, view):
    T = lambda pts: [(ox + x, oy + y) for x, y in pts]
    E = lambda x, y, rx, ry, col, lit=1.15, dark=0.8: c.ellipse(ox + x, oy + y, rx, ry, col, lit, dark)
    R = lambda x0, y0, x1, y1, col, lit=1.15, dark=0.8: c.rect(ox + x0, oy + y0, ox + x1, oy + y1, col, lit, dark)
    P = lambda pts, col, lit=1.15, dark=0.8: c.poly(T(pts), col, lit, dark)

    def spear(x):
        c.line(T([(x, -2), (x, -100)]), C["timber"], 1.6)
        P([(x, -112), (x - 2.6, -101), (x, -95), (x + 2.6, -101)], C["bronze"], 1.5, 0.9)
        R(x - 1.3, -96, x + 1.3, -94, C["gold"])

    def shield(x, y, rx, ry):
        E(x, y, rx, ry, C["gold"], 1.3, 0.75)
        E(x, y, rx * 0.84, ry * 0.88, C["bronze"], 1.3, 0.65)
        E(x, y, rx * 0.25, ry * 0.2, C["gold"], 1.4, 0.9)

    def legs(spread=1.0):
        for x0 in (-6 * spread, 1 * spread):
            R(x0, -24, x0 + 5, -14, C["ivory"], 1.0, 0.8)
            R(x0, -14, x0 + 5, 0, C["boot"])

    def tunic(half_top, half_hem):
        P([(-half_top, -73), (half_top, -73), (half_hem, -22), (-half_hem, -22)], C["ivory"])
        R(-half_hem, -28.5, half_hem, -27, C["gold"])
        R(-half_hem, -27, half_hem, -22, C["crimson"])
        R(-half_top - 0.5, -54, half_top + 0.5, -50, C["crimson"])
        E(0, -71, half_top + 1, 3, C["ivory"], 1.35, 1.05)  # shoulders, seen from above
        E(0, -72.5, half_top * 0.5, 2.2, C["gold"], 1.35, 0.95)

    if view == "front":
        P([(-13, -72), (13, -72), (15, -18), (-15, -18)], C["ivory"], 1.0, 0.7)
        spear(-15)
        legs()
        P([(8, -71), (12, -71), (13, -50), (9, -50)], C["ivory"])
        tunic(10, 13)
        P([(-12, -71), (-8, -71), (-11, -49), (-15, -49)], C["ivory"])
        E(-14.5, -48, 2, 2, C["skin"])
        shield(13, -47, 6, 12)
        R(-2, -77, 2, -72, C["skin"])
        E(0, -82, 5, 6.2, C["skin"])
        E(0, -86.5, 5.6, 4, C["hair"])
        R(-5.4, -86, 5.4, -84.6, C["gold"])
    elif view == "back":
        shield(-13, -47, 5, 11.5)
        legs()
        tunic(10, 13)
        P([(-13, -73), (13, -73), (16, -17), (-16, -17)], C["ivory"], 1.1, 0.75)
        R(-16, -23.5, 16, -22, C["gold"])
        R(-16, -22, 16, -17, C["crimson"])
        spear(15)
        P([(9, -71), (13, -71), (16, -49), (12, -49)], C["ivory"])
        E(15, -48, 2, 2, C["skin"])
        E(0, -71, 11, 3, C["ivory"], 1.35, 1.05)
        E(0, -82, 5.2, 6.3, C["hair"])
        R(-5.4, -86, 5.4, -84.6, C["gold"])
    elif view == "right":
        P([(-5, -72), (0, -72), (-9, -18), (-14, -20)], C["ivory"], 1.0, 0.7)
        shield(9, -48, 4, 12)
        legs(0.55)
        E(4, -1, 3.5, 1.5, C["boot"])
        tunic(6, 8)
        R(-1, -77, 2, -72, C["skin"])
        E(1.5, -82, 4.6, 6.2, C["skin"])
        E(-0.5, -85.5, 4.6, 4.5, C["hair"])
        R(-4, -86, 6, -84.6, C["gold"])
        P([(1, -71), (5, -71), (7, -49), (3, -49)], C["ivory"])
        spear(6)
        E(6, -48, 2, 2, C["skin"])
    elif view == "left":
        spear(-3)  # far hand: hidden behind her body between shoulder and hem
        P([(0, -72), (5, -72), (14, -20), (9, -18)], C["ivory"], 1.0, 0.7)
        legs(0.55)
        E(-4, -1, 3.5, 1.5, C["boot"])
        tunic(6, 8)
        R(-2, -77, 1, -72, C["skin"])
        E(-1.5, -82, 4.6, 6.2, C["skin"])
        E(0.5, -85.5, 4.6, 4.5, C["hair"])
        R(-6, -86, 4, -84.6, C["gold"])
        P([(-1, -71), (-5, -71), (-6, -50), (-2, -50)], C["ivory"])
        shield(-8, -48, 5.5, 12)


def draw_round_house(c, cx, cy):
    """Context massing only (not part of the proof of concept)."""
    cylinder(c, cx, cy, 58, 58, C["whitewash"], lit=1.05, dark=0.62)
    c.rect(cx - 9, cy + 34 - 50, cx + 9, cy + 34, C["opening"])
    cone(c, cx, cy - 58, 70, 72, C["thatch"])


# --- Prop metadata ----------------------------------------------------------

def prop_info(name):
    tileset = json.loads(PROPS_TSJ.read_text())
    for tile in tileset["tiles"]:
        if tile["image"].endswith(f"/{name}.png"):
            return {
                "size": (tile["imagewidth"], tile["imageheight"]),
                "shapes": tile.get("objectgroup", {}).get("objects", []),
            }
    raise SystemExit(f"{name} not found in {PROPS_TSJ}")


def render_asset(draw, size, scale):
    c = Ctx(*size, scale)
    draw(c)
    return c.img


def generation_guide(img, frame):
    """Centres a clean guide on the flat grey background requested in the prompts."""
    out = Image.new("RGBA", frame, GENERATION_BG)
    out.alpha_composite(img, ((frame[0] - img.width) // 2, (frame[1] - img.height) // 2))
    return out.convert("RGB")


def font(size):
    return ImageFont.load_default(size=size)


def light_arrow(d, x, y, s=1.0):
    d.line([(x, y), (x + 70 * s, y + 50 * s)], fill=(200, 140, 0), width=max(2, round(5 * s)))
    d.polygon([(x + 78 * s, y + 56 * s), (x + 56 * s, y + 52 * s), (x + 68 * s, y + 38 * s)], fill=(200, 140, 0))
    d.text((x, y - 26 * s), "LIGHT", fill=(160, 110, 0), font=font(round(20 * s)))


def annotated_sheet(asset, size, shapes, title, notes, scale=2):
    """Review sheet: asset at 2x on its canvas, footprint, a person for scale, notes."""
    w, h = size[0] * scale, size[1] * scale
    left, top, notes_w = 260, 110, 600
    sheet = Image.new("RGB", (left + w + 60 + notes_w, max(top + h + 80, 760)), (255, 255, 255))
    d = ImageDraw.Draw(sheet)
    d.rectangle([left, top, left + w, top + h], fill=(222, 222, 222))
    sheet.paste(asset, (left, top), asset)
    d.rectangle([left, top, left + w, top + h], outline=(30, 90, 210), width=2)
    base = None
    for s in shapes:
        x0, y0 = left + s["x"] * scale, top + s["y"] * scale
        x1, y1 = x0 + s["width"] * scale, y0 + s["height"] * scale
        (d.ellipse if s.get("ellipse") else d.rectangle)([x0, y0, x1, y1], outline=(220, 30, 30), width=3)
        base = max(base or 0, y1)
    # A Royal Guard for scale, standing on the footprint's bottom line.
    person = Ctx(96, 128, scale)
    draw_guard(person, 48, 127, "front")
    feet_y = base if base else top + h
    sheet.paste(person.img, (left - 96 * scale - 20, round(feet_y - 127 * scale)), person.img)
    d.text((left - 96 * scale - 20, feet_y + 8), "person, 88 px", fill=(90, 90, 90), font=font(16))
    light_arrow(d, 40, 60)
    d.text((left, 24), title, fill=(20, 20, 20), font=font(30))
    d.text((left, 62), f"Canvas {size[0]}x{size[1]} world px (blue) - shown at {scale}x.  Red: collision footprint.",
           fill=(70, 70, 70), font=font(17))
    y = top
    for note in notes:
        for i, line in enumerate(textwrap.wrap(note, 52)):
            d.text((left + w + 60, y), ("- " if i == 0 else "  ") + line, fill=(30, 30, 30), font=font(18))
            y += 24
        y += 8
    return sheet


# --- Visual target ------------------------------------------------------------

def visual_target(annotate=False):
    """One painted scene with all five assets, in game scale, as the style anchor."""
    W, H, S = 1024, 1024 / 1.5, 1.5
    c = Ctx(W, H, S)
    rnd = random.Random(7)
    c.rect(0, 0, W, H, C["grass"], 1.06, 0.94)
    for _ in range(40):
        c.ellipse(rnd.uniform(0, W), rnd.uniform(0, H), rnd.uniform(20, 70), rnd.uniform(8, 25),
                  rnd.choice([C["grass_shade"], C["grass_wet"], C["teff"]]), 1.0, 1.0, alpha=55)
    # Ends under the tower's plinth, at its doorway.
    road = [(-40, 650), (150, 612), (330, 560), (480, 520), (620, 512), (760, 540), (892, 548)]
    c.line(road, C["earth"], 104)
    for x, y in road[1:-1]:
        for _ in range(3):
            c.ellipse(x + rnd.uniform(-60, 60), y + rnd.choice([-1, 1]) * rnd.uniform(44, 58),
                      rnd.uniform(14, 30), rnd.uniform(6, 12), C["earth"], 1.0, 1.0)
    c.line(road, C["dust"], 44, alpha=150)
    c.ellipse(260, 470, 70, 24, C["red_earth"], 1.0, 1.0, alpha=110)
    for x, y in ((360, 620), (372, 628), (690, 470), (310, 400), (980, 650)):
        c.ellipse(x, y, 7, 4, C["basalt_lit"], 1.3, 0.7)

    hall_info, acacia_info, tower_info = prop_info("house-long"), prop_info("tree-acacia"), prop_info("watchtower")
    # Each object: (draw, canvas size, bottom-left on screen).
    hall_at, acacia_at, tower_at = (40, 330), (400, 330), (780, 600)
    guards = [((520, 560), "front"), ((604, 548), "right")]
    house_at = (150, 640)

    # Cast shadows, all in one layer so overlaps don't darken twice.
    shadow = Ctx(W, H, S)
    top_left = lambda at, size: (at[0], at[1] - size[1])
    hx, hy = top_left(hall_at, hall_info["size"])
    shadow.poly(cast([(hx + 24, hy + 128), (hx + 232, hy + 128), (hx + 232, hy + 190), (hx + 24, hy + 190)], 106), (0, 0, 0))
    ax, ay = top_left(acacia_at, acacia_info["size"])
    shadow.ellipse(ax + 96 + SHADOW[0] * 100, ay + 148 + SHADOW[1] * 100, 86, 26, (0, 0, 0))
    shadow.line([(ax + 96, ay + 148), (ax + 96 + SHADOW[0] * 90, ay + 148 + SHADOW[1] * 90)], (0, 0, 0), 7)
    tx, ty = top_left(tower_at, tower_info["size"])
    t = TOWER
    shadow.poly(cast([(tx + x, ty + y) for x, y in arc(t["cx"], t["plinth_cy"], t["plinth_rx"], t["plinth_rx"] * K, 0, 2 * math.pi)], 300), (0, 0, 0))
    shadow.poly(cast([(house_at[0] + x, house_at[1] + y) for x, y in arc(0, 0, 58, 58 * K, 0, 2 * math.pi)], 130), (0, 0, 0))
    for (gx, gy), _ in guards:
        shadow.ellipse(gx + 4, gy + 2, 13, 4.5, (0, 0, 0))
    alpha = shadow.img.getchannel("A").filter(ImageFilter.GaussianBlur(3 * S)).point(lambda v: v * 0.45)
    tint = Image.new("RGBA", c.img.size, (*C["shadow"], 255))
    tint.putalpha(alpha)
    c.img.alpha_composite(tint)

    # Objects in base order: further up the screen first.
    objects = [
        (hall_at[1], lambda: c.img.alpha_composite(render_asset(draw_elder_hall, hall_info["size"], S), tuple(round(v * S) for v in (hx, hy)))),
        (acacia_at[1], lambda: c.img.alpha_composite(render_asset(draw_acacia, acacia_info["size"], S), tuple(round(v * S) for v in (ax, ay)))),
        (tower_at[1], lambda: c.img.alpha_composite(render_asset(draw_watchtower, tower_info["size"], S), tuple(round(v * S) for v in (tx, ty)))),
        (house_at[1], lambda: draw_round_house(c, *house_at)),
    ] + [(gy, (lambda gx=gx, gy=gy, view=view: draw_guard(c, gx, gy, view))) for (gx, gy), view in guards]
    for _, draw in sorted(objects, key=lambda o: o[0]):
        draw()

    img = c.img.convert("RGB")
    if annotate:
        d = ImageDraw.Draw(img)
        labels = [
            ((hx + 70) * S, (hy - 4) * S, "2  Elder's Hall"),
            ((ax + 40) * S, (ay - 4) * S, "3  Highland acacia"),
            ((tx - 30) * S, (ty + 0) * S, "5  Forgotten Watchtower"),
            (470 * S, 420 * S, "4  Royal Guards (front, facing right)"),
            (20 * S, 470 * S, "1  Highland ground: grass, red-earth road, decals"),
            ((house_at[0] + 75) * S, (house_at[1] - 40) * S, "round house (context only)"),
        ]
        for x, y, text in labels:
            bb = d.textbbox((x, y), text, font=font(24))
            d.rectangle([bb[0] - 6, bb[1] - 4, bb[2] + 6, bb[3] + 4], fill=(255, 255, 255))
            d.text((x, y), text, fill=(20, 20, 20), font=font(24))
        light_arrow(d, 30 * S, 40 * S, 1.4)
    return img


# --- Ground decals ----------------------------------------------------------------

DECALS = [
    ("worn road centre, large", (256, 128)),
    ("worn road centre, small", (128, 64)),
    ("basalt stones, half sunk", (96, 48)),
    ("tall dry grass clump", (64, 48)),
    ("yellow highland daisy drift", (160, 80)),
    ("bare red-earth patch", (192, 96)),
]


def decal_sheet(annotate=False):
    """Six cells of 512x512 px; each decal drawn at 1.75x world size in its cell."""
    s = 1.75
    img = Image.new("RGBA", (1536, 1024), GENERATION_BG)
    rnd = random.Random(3)
    for i, (label, (w, h)) in enumerate(DECALS):
        cx, cy = (i % 3) * 512 + 256, (i // 3) * 512 + 256
        c = Ctx(512 / s, 512 / s, s)
        mx, my = 256 / s, 256 / s
        if i in (0, 1):
            for _ in range(10):
                c.ellipse(mx + rnd.uniform(-w / 3, w / 3), my + rnd.uniform(-h / 5, h / 5), w / 4, h / 3, C["dust"], 1.1, 0.9, alpha=120)
        elif i == 2:
            for dx, dy, r in ((-24, -4, 12), (0, 6, 15), (22, -6, 10), (34, 10, 7), (-38, 10, 8)):
                c.ellipse(mx + dx, my + dy + r * 0.3, r, r * 0.45, C["earth"], 1.0, 1.0, alpha=180)
                c.ellipse(mx + dx, my + dy, r, r * 0.65, C["basalt_lit"], 1.35, 0.6)
        elif i == 3:
            for k in range(14):
                x = mx + rnd.uniform(-24, 24)
                c.line([(x, my + 16), (x + rnd.uniform(-10, 10), my - rnd.uniform(14, 30))], rnd.choice([C["teff"], C["grass"]]), 1.6)
        elif i == 4:
            for _ in range(60):
                c.ellipse(mx + rnd.gauss(0, w / 5), my + rnd.gauss(0, h / 6), 2.6, 2.0, (232, 196, 40), 1.2, 0.9)
        else:
            c.ellipse(mx, my, w / 2, h / 2, C["red_earth"], 1.1, 0.9, alpha=200)
            for _ in range(8):
                c.ellipse(mx + rnd.uniform(-w / 2.3, w / 2.3), my + rnd.uniform(-h / 2.5, h / 2.5), w / 6, h / 6, C["red_earth"], 1.0, 1.0, alpha=140)
        img.alpha_composite(c.img, (cx - 256, cy - 256))
        if annotate:
            d = ImageDraw.Draw(img)
            d.rectangle([cx - 256, cy - 256, cx + 255, cy + 255], outline=(255, 255, 255), width=2)
            d.rectangle([cx - w * s / 2, cy - h * s / 2, cx + w * s / 2, cy + h * s / 2], outline=(220, 30, 30), width=2)
            d.text((cx - 240, cy - 246), f"{i + 1}. {label}", fill=(255, 255, 255), font=font(24))
            d.text((cx - 240, cy + 214), f"{w}x{h} world px (red box)", fill=(255, 255, 255), font=font(20))
    return img.convert("RGB")


# --- Symbols --------------------------------------------------------------------

def symbols_guide():
    img = Image.new("RGB", (1536, 1024), (250, 246, 238))
    d = ImageDraw.Draw(img)
    ink, gold = (60, 44, 30), C["gold"]
    # Ember Loom: diamond, three horizontal weft bars, the ember on the middle thread.
    cx, cy = 256, 300
    d.polygon([(cx, cy - 180), (cx + 100, cy), (cx, cy + 180), (cx - 100, cy)], outline=ink, width=16)
    for y in (cy - 60, cy, cy + 60):
        half = 100 * (1 - abs(y - cy) / 180) + 22
        d.line([(cx - half, y), (cx + half, y)], fill=ink, width=14)
    d.ellipse([cx - 18, cy - 18, cx + 18, cy + 18], fill=gold, outline=ink, width=5)
    d.text((70, 520), "Ember Loom - Highland faith (working name)", fill=ink, font=font(24))
    d.text((70, 552), "No vertical bar: it must never read as a cross.", fill=(110, 90, 70), font=font(20))
    # Highland weave borders.
    x0, x1 = 560, 1480
    rows = [(110, "diamonds"), (230, "chevrons"), (350, "stepped lozenges")]
    for y, kind in rows:
        d.rectangle([x0, y - 50, x1, y + 50], fill=C["ivory"])
        d.line([(x0, y - 50), (x1, y - 50)], fill=gold, width=6)
        d.line([(x0, y + 50), (x1, y + 50)], fill=gold, width=6)
        for i, x in enumerate(range(x0 + 40, x1 - 20, 80)):
            col = C["crimson"] if i % 2 == 0 else C["indigo"]
            if kind == "diamonds":
                d.polygon([(x, y - 34), (x + 30, y), (x, y + 34), (x - 30, y)], fill=col, outline=gold, width=3)
            elif kind == "chevrons":
                d.line([(x - 34, y + 20), (x, y - 20), (x + 34, y + 20)], fill=col, width=12)
            else:
                # Stepped diamond: four fine steps per side, hollow centre. Coarse
                # steps line the four points up into a plus sign - exactly what
                # the rule forbids.
                quarter = [(4, 36), (4, 27), (13, 27), (13, 18), (22, 18), (22, 9), (31, 9), (31, 0)]
                outline = [(x + dx, y - dy) for dx, dy in quarter] + [(x + dx, y + dy) for dx, dy in reversed(quarter)]
                outline += [(x - dx, y + dy) for dx, dy in quarter] + [(x - dx, y - dy) for dx, dy in reversed(quarter)]
                d.polygon(outline, fill=col)
                d.polygon([(x, y - 14), (x + 12, y), (x, y + 14), (x - 12, y)], fill=C["ivory"])
    d.text((x0, 420), "Highland weave borders - no cross-shaped repeat units", fill=ink, font=font(24))
    # Thread-script: one continuous line, square steps alternating with waves, knot-eyes at turn-backs.
    d.rectangle([60, 650, 1476, 900], fill=C["ash"])
    pts, x, y = [], 100, 800
    for unit in range(6):
        pts += [(x, y), (x, y - 70), (x + 50, y - 70), (x + 50, y)]
        x += 50
        pts += [(x + i * 2, y - 40 * math.sin(i * math.pi / 50)) for i in range(51)]
        x += 100
        pts += [(x, y), (x + 40, y)]
        x += 40
        if unit % 2 == 1:
            ex, ey = x - 20, y - 60
            for r in (16, 8):
                d.ellipse([ex - r, ey - r, ex + r, ey + r], outline=(70, 68, 64), width=5)
    for i in range(len(pts) - 1):
        if i % 37 in (11, 12):  # worn and broken
            continue
        d.line([pts[i], pts[i + 1]], fill=(70, 68, 64), width=8)
    d.text((70, 920), "Thread-script - carved on ash-ruin stone in every kingdom; always worn and broken", fill=ink, font=font(24))
    d.text((70, 960), "Guide drawing for shape language only - final symbols are painted in the house style.",
           fill=(110, 90, 70), font=font(20))
    return img


# --- Main -------------------------------------------------------------------------

def main():
    force = "--force" in sys.argv[1:]
    src = ROOT / "art/source"
    outputs = {}

    hall, acacia, tower = prop_info("house-long"), prop_info("tree-acacia"), prop_info("watchtower")
    expected = {"house-long": ((256, 208), hall), "tree-acacia": ((192, 160), acacia), "watchtower": ((224, 416), tower)}
    for name, (size, info) in expected.items():
        if tuple(info["size"]) != size:
            raise SystemExit(f"{name} is now {info['size']}, guides were designed for {size}; update this script")

    assets = [
        ("buildings/elder-hall", draw_elder_hall, hall, 4, (1536, 1024), "Elder's Hall (replaces house-long)", [
            "Front wall base sits on the bottom edge of the red footprint (y 190 of 208).",
            "Flat earthen roof with a low thatched lantern: a pitched roof does not fit the 208 px canvas at a believable wall height.",
            "Walls 106 px tall (1.2x a person); arched door opening 93 px at its apex, inside a carved frame.",
            "Timber bands with round beam ends; base course of reused ash stone.",
            "Light from the upper left: left side lit, right side shaded. No cast shadow in the painting.",
        ]),
        ("vegetation/highland-acacia", draw_acacia, acacia, 4, (1536, 1024), "Highland acacia (replaces tree-acacia)", [
            "Trunk base centred on the red collision circle (96, 148).",
            "Flat umbrella crown, top seen from above (0.6 foreshortening), underside in cool shade.",
            "160 px tall, 1.8x a person. The canopy may overhang characters.",
            "The canopy's cast shadow is generated separately - do not paint it.",
        ]),
        ("landmarks/forgotten-watchtower", draw_watchtower, tower, 3.5, (1024, 1536), "The Forgotten Watchtower (replaces watchtower)", [
            "The plinth's front edge meets the bottom of the red footprint (y 406 of 416).",
            "Ash-stone plinth, basalt tower with three ash-stone courses carved with worn thread-script.",
            "Broken crown: merlons survive on the left, collapse on the right.",
            "About 4.5x a person. The doorway faces the viewer (south, toward the boss arena).",
            "Weathered and quiet; no glowing magic.",
        ]),
    ]
    for folder, draw, info, gen_scale, frame, title, notes in assets:
        outputs[src / folder / "guide.png"] = generation_guide(render_asset(draw, info["size"], gen_scale), frame)
        outputs[src / folder / "guide-annotated.png"] = annotated_sheet(render_asset(draw, info["size"], 2), info["size"], info["shapes"], title, notes)

    # Royal Guard: four frames of 96x128 world px in one row, at 4x for generation.
    row = Ctx(96 * 4, 128, 4)
    for i, view in enumerate(GUARD_VIEWS):
        draw_guard(row, 96 * i + 48, 127, view)
    outputs[src / "characters/royal-guard/guide.png"] = generation_guide(row.img, (1536, 1024))
    sheet = Image.new("RGB", (96 * 4 * 2 + 120, 128 * 2 + 200), (255, 255, 255))
    d = ImageDraw.Draw(sheet)
    preview = Ctx(96 * 4, 128, 2)
    for i, view in enumerate(GUARD_VIEWS):
        d.rectangle([60 + i * 192, 110, 60 + i * 192 + 191, 110 + 255], fill=(222, 222, 222), outline=(30, 90, 210), width=2)
        draw_guard(preview, 96 * i + 48, 127, view)
        d.text((60 + i * 192 + 8, 372), view.upper(), fill=(20, 20, 20), font=font(20))
    sheet.paste(preview.img, (60, 110), preview.img)
    d.text((60, 20), "Royal Guard - four views (frame 96x128 world px, shown at 2x)", fill=(20, 20, 20), font=font(26))
    d.text((60, 56), "Spear always in her RIGHT hand, round shield on her LEFT arm. Feet at the bottom centre.",
           fill=(70, 70, 70), font=font(17))
    d.text((60, 80), "Left and right are separate drawings (not mirrors).", fill=(70, 70, 70), font=font(17))
    light_arrow(d, 860, 60, 0.8)
    outputs[src / "characters/royal-guard/guide-annotated.png"] = sheet

    outputs[src / "terrain/highland-ground/decals-guide.png"] = decal_sheet()
    outputs[src / "terrain/highland-ground/decals-guide-annotated.png"] = decal_sheet(annotate=True)
    outputs[src / "visual-target/guide.png"] = visual_target()
    outputs[src / "visual-target/guide-annotated.png"] = visual_target(annotate=True)
    outputs[ROOT / "art/bible/symbols-guide.png"] = symbols_guide()

    existing = [p for p in outputs if p.exists()]
    if existing and not force:
        raise SystemExit("refusing to overwrite (use --force):\n  " + "\n  ".join(str(p.relative_to(ROOT)) for p in existing))
    for path, img in outputs.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        img.save(path)
        print(f"wrote {path.relative_to(ROOT)} {img.width}x{img.height}")


if __name__ == "__main__":
    main()
