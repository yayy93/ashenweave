"""The Elder's Hall, built procedurally in Blender (docs/art/3D_PRODUCTION_SPECS.md).

Run headless:
    apps/server/node_modules/.bin/tsx tools/blender/export_hall_layout.ts
    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
        --python tools/blender/elders_hall.py

Reads tools/blender/build/elders_hall_layout.json (dimensions and furnishings
from shared/scenes/, the same numbers the server's collision uses) and writes
apps/client-babylon/public/assets/ashenweave/buildings/elders_hall.glb.

The model carries geometry, UVs (in metres, or 0-1 for woven cloth) and
named materials only. The game applies textures by material name
(apps/client-babylon/src/world/eldersHall.ts), reusing the texture sets it
already downloads, so the hall adds little to the download.

Blender axes: X east, Y north, Z up; the door faces south (-Y). Origin at
the hall's centre at plaza level (world height 0), so the floor is at
layout["floor"].

Everything here is original: geometry from code, no third-party meshes.
"""

import bmesh
import bpy
import json
import math
import os
import random
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
LAYOUT = json.load(open(os.path.join(ROOT, "tools/blender/build/elders_hall_layout.json")))
OUT = os.path.join(ROOT, "apps/client-babylon/public/assets/ashenweave/buildings/elders_hall.glb")

R = LAYOUT["radius"]                       # wall outer radius
R_IN = R - LAYOUT["wall"]                  # wall inner radius
FLOOR = LAYOUT["floor"]
WALL_TOP = FLOOR + LAYOUT["wallHeight"]
WALL_BASE = min(FLOOR, LAYOUT["lowestWallGround"]) - 0.45
DOOR_W = LAYOUT["doorWidth"]
DOOR_H = LAYOUT["doorHeight"]
APEX = WALL_TOP + LAYOUT["roofHeight"]
EAVE_R = R + 1.15                          # thatch overhang
EAVE_Z = WALL_TOP - 0.35
DOOR_GAP = math.asin(DOOR_W / 2 / R)       # half-angle of the doorway
SOUTH = -math.pi / 2                       # door direction (Blender angle)

rng = random.Random(1987)


def jitter(a):
    return rng.uniform(-a, a)


# --- Mesh assembly ------------------------------------------------------------

class Part:
    """One output object: a bmesh with material slots and a UV layer."""

    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        self.materials = []

    def slot(self, material):
        if material not in self.materials:
            self.materials.append(material)
        return self.materials.index(material)

    def add(self, verts, faces, material, uvs=None, uv_scale=1.0):
        """verts: [(x,y,z)], faces: [indices]. uvs: per face list of (u,v),
        or None for box projection in metres."""
        bv = [self.bm.verts.new(v) for v in verts]
        index = self.slot(material)
        for fi, face in enumerate(faces):
            try:
                f = self.bm.faces.new([bv[i] for i in face])
            except ValueError:
                continue
            f.material_index = index
            f.smooth = False
            if uvs is not None:
                for loop, uv in zip(f.loops, uvs[fi]):
                    loop[self.uv].uv = uv
            else:
                f.normal_update()
                n = f.normal
                ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
                for loop in f.loops:
                    p = loop.vert.co
                    if az >= ax and az >= ay:
                        loop[self.uv].uv = (p.x * uv_scale, p.y * uv_scale)
                    elif ax >= ay:
                        loop[self.uv].uv = (p.y * uv_scale, p.z * uv_scale)
                    else:
                        loop[self.uv].uv = (p.x * uv_scale, p.z * uv_scale)

    def split_off(self, name, keep):
        """Moves faces whose centre satisfies keep(centre) into a new Part."""
        other = Part(name)
        other.bm.free()
        other.bm = self.bm.copy()
        other.uv = other.bm.loops.layers.uv["UVMap"]
        other.materials = list(self.materials)
        bmesh.ops.delete(other.bm, geom=[f for f in other.bm.faces if not keep(f.calc_center_median())], context="FACES")
        bmesh.ops.delete(self.bm, geom=[f for f in self.bm.faces if keep(f.calc_center_median())], context="FACES")
        return other

    def to_object(self, smooth_angle=None):
        mesh = bpy.data.meshes.new(self.name)
        self.bm.normal_update()
        self.bm.to_mesh(mesh)
        self.bm.free()
        for m in self.materials:
            mesh.materials.append(material(m))
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        if smooth_angle is not None:
            for poly in mesh.polygons:
                poly.use_smooth = True
            try:
                mesh.set_sharp_from_angle(angle=math.radians(smooth_angle))
            except AttributeError:
                pass
        return obj


PREVIEW_COLOURS = {
    "stone": (0.55, 0.5, 0.44), "stone_dark": (0.38, 0.35, 0.31), "plaster": (0.72, 0.6, 0.45),
    "thatch": (0.75, 0.6, 0.32), "thatch_under": (0.32, 0.24, 0.15), "wood": (0.42, 0.3, 0.2),
    "carved_wood": (0.3, 0.2, 0.13), "rope": (0.6, 0.5, 0.33), "clay": (0.6, 0.33, 0.2),
    "basket": (0.7, 0.55, 0.3), "textile": (0.7, 0.15, 0.1), "rug_0": (0.6, 0.2, 0.1), "rug_1": (0.7, 0.6, 0.4),
    "rug_2": (0.3, 0.25, 0.4), "tapestry_0": (0.75, 0.6, 0.35), "tapestry_1": (0.5, 0.15, 0.1),
    "iron": (0.15, 0.14, 0.13), "lantern_glow": (1.0, 0.7, 0.35), "ash": (0.35, 0.33, 0.3),
    "charred": (0.08, 0.06, 0.05), "hide": (0.62, 0.48, 0.32), "earth": (0.45, 0.33, 0.22),
}


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    c = PREVIEW_COLOURS.get(name, (0.5, 0.5, 0.5))
    bsdf.inputs["Base Color"].default_value = (*c, 1)
    bsdf.inputs["Roughness"].default_value = 0.85
    return m


# --- Primitive shapes (returned as verts, faces) ------------------------------

def transform(verts, rot_z=0.0, offset=(0, 0, 0), scale=1.0):
    c, s = math.cos(rot_z), math.sin(rot_z)
    ox, oy, oz = offset
    return [(ox + (x * c - y * s) * scale, oy + (x * s + y * c) * scale, oz + z * scale) for x, y, z in verts]


def box(sx, sy, sz, jit=0.0):
    hx, hy = sx / 2, sy / 2
    v = [(-hx, -hy, 0), (hx, -hy, 0), (hx, hy, 0), (-hx, hy, 0), (-hx, -hy, sz), (hx, -hy, sz), (hx, hy, sz), (-hx, hy, sz)]
    if jit:
        v = [(x + jitter(jit), y + jitter(jit), z + jitter(jit) * 0.6) for x, y, z in v]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return v, f


def cylinder_between(p0, p1, r0, r1=None, segments=8, caps=True):
    r1 = r0 if r1 is None else r1
    a, b = Vector(p0), Vector(p1)
    axis = (b - a)
    length = axis.length
    axis.normalize()
    rot = axis.to_track_quat("Z", "Y").to_matrix()
    v = []
    for ring, (r, z) in enumerate(((r0, 0.0), (r1, length))):
        for i in range(segments):
            t = 2 * math.pi * i / segments
            v.append(tuple(a + rot @ Vector((math.cos(t) * r, math.sin(t) * r, z))))
    f = []
    for i in range(segments):
        j = (i + 1) % segments
        f.append((i, j, segments + j, segments + i))
    if caps:
        f.append(tuple(reversed(range(segments))))
        f.append(tuple(range(segments, 2 * segments)))
    return v, f


def lathe(profile, segments=20):
    """profile: [(radius, z)] from bottom to top; radius 0 closes the end."""
    v, f = [], []
    rings = []
    for r, z in profile:
        if r <= 1e-6:
            rings.append([len(v)])
            v.append((0, 0, z))
        else:
            ring = []
            for i in range(segments):
                t = 2 * math.pi * i / segments
                ring.append(len(v))
                v.append((math.cos(t) * r, math.sin(t) * r, z))
            rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        if len(a) == 1 and len(b) == 1:
            continue
        if len(a) == 1:
            for i in range(segments):
                f.append((a[0], b[i], b[(i + 1) % segments]))
        elif len(b) == 1:
            for i in range(segments):
                f.append((a[i], b[0], a[(i + 1) % segments]))
        else:
            for i in range(segments):
                j = (i + 1) % segments
                f.append((a[i], a[j], b[j], b[i]))
    return v, f


def lathe_uvs(profile, segments, faces_count):
    return None  # box projection is adequate for small turned objects


def flat_quad_uv(verts, faces, x0, x1, y0, y1):
    """0-1 UVs from X/Y extents (for rugs and cloth)."""
    uvs = []
    for face in faces:
        uvs.append([((verts[i][0] - x0) / (x1 - x0), (verts[i][1] - y0) / (y1 - y0)) for i in face])
    return uvs


# --- Walls ---------------------------------------------------------------------

def wall_radius(z):
    """Outer face of the wall: a slight batter (narrower toward the top)."""
    return R - 0.13 * (z - WALL_BASE) / (WALL_TOP - WALL_BASE)


def in_doorway(angle, z, margin=0.0):
    d = math.atan2(math.sin(angle - SOUTH), math.cos(angle - SOUTH))
    return abs(d) < DOOR_GAP + margin and z < FLOOR + DOOR_H + 0.05


def build_wall_core(part, segments, stones_outside):
    """The wall's body: plastered inside, stone (or mortar behind the
    stones) outside, with the doorway cut through."""
    span_start = SOUTH + DOOR_GAP
    span = 2 * math.pi - 2 * DOOR_GAP
    outer_mat = "stone_dark" if stones_outside else "stone"
    inset = 0.06 if stones_outside else 0.0
    rings_z = [WALL_BASE, FLOOR - 0.02, FLOOR + DOOR_H, WALL_TOP]
    verts, faces_in, faces_out, faces_top = [], [], [], []
    for i in range(segments + 1):
        a = span_start + span * i / segments
        for z in rings_z:
            ro = wall_radius(z) - inset
            verts.append((math.cos(a) * ro, math.sin(a) * ro, z))
            verts.append((math.cos(a) * R_IN, math.sin(a) * R_IN, z))
    per = len(rings_z) * 2
    for i in range(segments):
        for k in range(len(rings_z) - 1):
            o0, o1 = i * per + k * 2, (i + 1) * per + k * 2
            faces_out.append((o0, o1, o1 + 2, o0 + 2))
            faces_in.append((o0 + 1, o0 + 3, o1 + 3, o1 + 1))
        top0, top1 = i * per + (len(rings_z) - 1) * 2, (i + 1) * per + (len(rings_z) - 1) * 2
        faces_top.append((top0, top1, top1 + 1, top0 + 1))
    # Doorway reveals (the cut faces either side).
    reveals = []
    for i in (0, segments):
        base = i * per
        for k in range(len(rings_z) - 1):
            q = (base + k * 2, base + k * 2 + 1, base + k * 2 + 3, base + k * 2 + 2)
            reveals.append(q if i == 0 else tuple(reversed(q)))
    part.add(verts, faces_out, outer_mat, uv_scale=1 / 2.2)
    part.add(verts, faces_in + reveals, "plaster", uv_scale=1 / 2.0)
    part.add(verts, faces_top, "stone", uv_scale=1 / 2.2)

    # Over the doorway.
    lintel_z = FLOOR + DOOR_H + 0.25
    v, ftop, fo, fi = [], [], [], []
    steps = 6
    for i in range(steps + 1):
        a = SOUTH - DOOR_GAP + 2 * DOOR_GAP * i / steps
        for z in (lintel_z, WALL_TOP):
            ro = wall_radius(z) - inset
            v.append((math.cos(a) * ro, math.sin(a) * ro, z))
            v.append((math.cos(a) * R_IN, math.sin(a) * R_IN, z))
    for i in range(steps):
        o0, o1 = i * 4, (i + 1) * 4
        fo.append((o0, o1, o1 + 2, o0 + 2))
        fi.append((o0 + 1, o0 + 3, o1 + 3, o1 + 1))
        ftop.append((o0 + 2, o1 + 2, o1 + 3, o0 + 3))
        ftop.append((o0, o0 + 1, o1 + 1, o1))  # underside (soffit)
    part.add(v, fo, outer_mat, uv_scale=1 / 2.2)
    part.add(v, fi, "plaster", uv_scale=1 / 2.0)
    part.add(v, ftop, "stone", uv_scale=1 / 2.2)


def build_stones(part):
    """Dry-laid rubble courses on the outer face: irregular stones of varied
    size, larger near the ground."""
    z = WALL_BASE
    course = 0
    count = 0
    while z < WALL_TOP - 0.05:
        height = rng.uniform(0.2, 0.3) + max(0.0, 0.12 - course * 0.03)
        height = min(height, WALL_TOP - z)
        r_mid = wall_radius(z + height / 2)
        circumference = 2 * math.pi * r_mid
        a = rng.uniform(0, 0.4)
        while a < 2 * math.pi:
            length = rng.uniform(0.32, 0.72) + max(0.0, 0.25 - course * 0.05)
            da = length / r_mid
            centre = a + da / 2
            if not in_doorway(centre, z + height / 2, margin=(length / 2 + 0.12) / r_mid):
                depth = rng.uniform(0.24, 0.34)
                protrude = rng.uniform(0.0, 0.035)
                v, f = box(length - 0.035, depth, height - 0.03, jit=0.018)
                # Round the stone's outer face a little to follow the wall.
                rot = centre + math.pi / 2
                r_place = r_mid - depth / 2 + protrude
                v = transform(v, rot_z=rot, offset=(math.cos(centre) * r_place, math.sin(centre) * r_place, z + 0.015))
                tone = "stone" if rng.random() > 0.18 else "stone_dark"
                part.add(v, f, tone, uv_scale=1 / 1.6)
                count += 1
            a += da
        z += height
        course += 1
    return count


def build_wall_plate(part):
    """A timber ring on the wall top where the rafters rest."""
    n = 28
    r = R_IN + 0.22
    for i in range(n):
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        p0 = (math.cos(a0) * r, math.sin(a0) * r, WALL_TOP + 0.08)
        p1 = (math.cos(a1) * r, math.sin(a1) * r, WALL_TOP + 0.08)
        v, f = cylinder_between(p0, p1, 0.1, segments=6)
        part.add(v, f, "wood", uv_scale=1 / 1.5)


def build_threshold_and_plinth(part):
    # A worn threshold stone across the doorway.
    v, f = box(DOOR_W + 0.3, 0.75, 0.12, jit=0.01)
    v = transform(v, offset=(0, -(R_IN + R) / 2, FLOOR - 0.1))
    part.add(v, f, "stone_dark", uv_scale=1 / 1.2)
    # A low stone plinth round the inside foot of the wall.
    n = 64
    v, f = [], []
    span_start = SOUTH + DOOR_GAP
    span = 2 * math.pi - 2 * DOOR_GAP
    for i in range(n + 1):
        a = span_start + span * i / n
        for r, z in ((R_IN + 0.01, FLOOR), (R_IN - 0.16, FLOOR), (R_IN - 0.16, FLOOR + 0.16), (R_IN + 0.01, FLOOR + 0.16)):
            v.append((math.cos(a) * r, math.sin(a) * r, z))
    for i in range(n):
        for k in (1, 2):
            a0, a1 = i * 4 + k, (i + 1) * 4 + k
            f.append((a0, a1, a1 + 1, a0 + 1))
    part.add(v, f, "stone_dark", uv_scale=1 / 1.2)


# --- Roof ----------------------------------------------------------------------

def cone_z(r):
    """Height of the main thatch surface at radius r."""
    return EAVE_Z + (EAVE_R - r) * (APEX - EAVE_Z) / EAVE_R


def thatch_layer(part, r_bottom, r_top, lift, thickness, segments, rings, ragged, underside=False):
    """A conical skirt of thatch from r_bottom up to r_top, lifted `lift`
    above the main surface, with a thick, ragged bottom edge of tied
    bundles."""
    slope = math.atan2(APEX - EAVE_Z, EAVE_R)
    nrm = Vector((math.sin(slope), 0, math.cos(slope)))  # outward normal in the r-z plane
    verts, faces, uvs = [], [], []
    grid = []
    for k in range(rings + 1):
        t = k / rings
        r = r_bottom + (r_top - r_bottom) * t
        row = []
        for i in range(segments):
            a = 2 * math.pi * i / segments
            lump = 0.04 * math.sin(a * 23 + k * 1.7) + 0.03 * math.sin(a * 57 + k * 3.1) + jitter(0.015)
            edge_drop = 0.0
            if k == 0 and ragged:
                # Bundles: alternating longer and shorter tips.
                edge_drop = (0.1 if i % 2 == 0 else 0.0) + rng.uniform(0.0, 0.08)
            rr = r + (lump + lift) * nrm.x + edge_drop * 0.35
            zz = cone_z(r) + (lump + lift) * nrm.z - edge_drop
            row.append(len(verts))
            verts.append((math.cos(a) * rr, math.sin(a) * rr, zz))
        grid.append(row)
    slant = math.hypot(EAVE_R, APEX - EAVE_Z) / EAVE_R
    for k in range(rings):
        for i in range(segments):
            j = (i + 1) % segments
            q = (grid[k][i], grid[k][j], grid[k + 1][j], grid[k + 1][i])
            faces.append(q)
            uv = []
            for idx, (kk, ii) in zip(q, ((k, i), (k, i + 1), (k + 1, i + 1), (k + 1, i))):
                r = r_bottom + (r_top - r_bottom) * kk / rings
                uv.append((ii / segments * 2 * math.pi * r_bottom / 1.8, (EAVE_R - r) * slant / 1.8))
            uvs.append(uv)
    part.add(verts, faces, "thatch", uvs=uvs)

    # The visible thickness at the bottom edge, and the underside.
    base = len(verts)
    under = []
    for i in range(segments):
        x, y, z = verts[grid[0][i]]
        a = math.atan2(y, x)
        r = math.hypot(x, y) - thickness * 0.55
        under.append((math.cos(a) * r, math.sin(a) * r, z - thickness * 0.25))
    edge_faces, edge_uvs = [], []
    allv = verts + under
    for i in range(segments):
        j = (i + 1) % segments
        edge_faces.append((base + i, base + j, grid[0][j], grid[0][i]))
        edge_uvs.append([(i / 6, 0), ((i + 1) / 6, 0), ((i + 1) / 6, 0.25), (i / 6, 0.25)])
    part.add(allv, edge_faces, "thatch", uvs=edge_uvs)
    if underside:
        # The inside of the roof, seen from within the hall: smoke-darkened.
        inner = []
        rows = []
        for k in range(rings + 1):
            t = k / rings
            r = r_bottom - thickness * 0.55 + (r_top - r_bottom) * t
            row = []
            for i in range(segments):
                a = 2 * math.pi * i / segments
                row.append(len(inner))
                inner.append((math.cos(a) * max(r, 0.05), math.sin(a) * max(r, 0.05), cone_z(r_bottom + (r_top - r_bottom) * t) - thickness * 0.7))
            rows.append(row)
        f2, uv2 = [], []
        for k in range(rings):
            for i in range(segments):
                j = (i + 1) % segments
                f2.append((rows[k][i], rows[k + 1][i], rows[k + 1][j], rows[k][j]))
                uv2.append([(i / 8, k / 3), (i / 8, (k + 1) / 3), ((i + 1) / 8, (k + 1) / 3), ((i + 1) / 8, k / 3)])
        part.add(inner, f2, "thatch_under", uvs=uv2)


def build_roof(part, lod):
    segs = {0: 96, 1: 40, 2: 16}[lod]
    rings = {0: 10, 1: 4, 2: 2}[lod]
    thatch_layer(part, EAVE_R, 0.25, 0.0, 0.34, segs, rings, ragged=lod < 2, underside=lod < 2)
    if lod < 2:
        thatch_layer(part, EAVE_R * 0.66, 0.3, 0.17, 0.24, segs, max(2, rings // 2), ragged=True)
        thatch_layer(part, EAVE_R * 0.34, 0.2, 0.32, 0.2, segs, max(2, rings // 3), ragged=True)
    # Crown: a bound bundle at the apex, topped with a clay pot finial.
    crown = [(0.62, APEX - 0.45), (0.5, APEX - 0.1), (0.36, APEX + 0.3), (0.3, APEX + 0.42), (0, APEX + 0.44)]
    v, f = lathe(crown, segments=18 if lod == 0 else 10)
    part.add(v, f, "thatch", uv_scale=1 / 1.2)
    if lod == 0:
        for z, r in ((APEX - 0.25, 0.57), (APEX + 0.05, 0.47), (APEX + 0.3, 0.37)):
            v, f = lathe([(r + 0.04, z - 0.04), (r + 0.06, z), (r + 0.04, z + 0.04)], segments=18)
            part.add(v, f, "rope", uv_scale=1 / 0.5)
    pot = [(0.0, 0), (0.1, 0), (0.17, 0.08), (0.19, 0.18), (0.14, 0.3), (0.07, 0.36), (0.09, 0.42), (0.0, 0.42)]
    v, f = lathe(pot, segments=14 if lod == 0 else 8)
    part.add(transform(v, offset=(0, 0, APEX + 0.4)), f, "clay", uv_scale=1 / 0.6)


def build_rafters(part):
    n = 20
    inner_offset = 0.48
    for i in range(n):
        a = 2 * math.pi * (i + 0.5) / n
        r0, r1 = R_IN + 0.15, 0.3
        p0 = (math.cos(a) * r0, math.sin(a) * r0, cone_z(r0) - inner_offset)
        p1 = (math.cos(a) * r1, math.sin(a) * r1, cone_z(r1) - inner_offset)
        v, f = cylinder_between(p0, p1, 0.075, 0.055, segments=7)
        part.add(v, f, "wood", uv_scale=1 / 1.5)
    for rr in (3.7, 2.1):
        for i in range(n):
            a0, a1 = 2 * math.pi * (i + 0.5) / n, 2 * math.pi * (i + 1.5) / n
            z = cone_z(rr) - inner_offset - 0.09
            v, f = cylinder_between((math.cos(a0) * rr, math.sin(a0) * rr, z), (math.cos(a1) * rr, math.sin(a1) * rr, z), 0.045, segments=6)
            part.add(v, f, "rope" if rr < 3 else "wood", uv_scale=1 / 1.5)


def build_porch_roof(part):
    """A lean-to of thatch over the porch, running out from under the main
    eave to the carved front beam."""
    beam_z = FLOOR + 2.75
    half = DOOR_W / 2 + 1.55
    back_y, front_y = -(R - 0.2), -(R + 2.05)
    back_z, front_z = beam_z + 0.85, beam_z + 0.28
    cols, rows = 14, 4
    v, f, uvs = [], [], []
    for k in range(rows + 1):
        t = k / rows
        y = back_y + (front_y - back_y) * t
        for i in range(cols + 1):
            x = -half + 2 * half * i / cols
            drop = (0.09 if i % 2 == 0 else 0.0) + rng.uniform(0, 0.05) if k == rows else 0.0
            z = back_z + (front_z - back_z) * t + 0.03 * math.sin(i * 2.3 + k) - drop
            v.append((x, y - (drop * 0.3), z))
    for k in range(rows):
        for i in range(cols):
            a = k * (cols + 1) + i
            q = (a, a + 1, a + cols + 2, a + cols + 1)
            f.append(q)
            uvs.append([(v[j][0] / 1.8, v[j][1] / 1.8) for j in q])
    part.add(v, f, "thatch", uvs=uvs)
    # Thickness: a second, lower sheet and the front edge.
    thick = 0.22
    base = len(v)
    lower = [(x, y, z - thick) for x, y, z in v]
    allv = v + lower
    f2 = [tuple(base + i for i in reversed(q)) for q in f]
    part.add(allv, f2, "thatch_under", uvs=[[(allv[j][0] / 1.8, allv[j][1] / 1.8) for j in q] for q in f2])
    front_row = [rows * (cols + 1) + i for i in range(cols + 1)]
    edge = [(front_row[i], front_row[i + 1], base + front_row[i + 1], base + front_row[i]) for i in range(cols)]
    part.add(allv, edge, "thatch", uvs=[[(i / 4, 0), ((i + 1) / 4, 0), ((i + 1) / 4, 0.2), (i / 4, 0.2)] for i in range(cols)])
    sides = []
    for i in (0, cols):
        col = [k * (cols + 1) + i for k in range(rows + 1)]
        for k in range(rows):
            q = (col[k], col[k + 1], base + col[k + 1], base + col[k])
            sides.append(q if i == cols else tuple(reversed(q)))
    part.add(allv, sides, "thatch", uv_scale=1 / 1.8)


# --- Carved timber ------------------------------------------------------------

def ember_loom(part, centre, size, facing_rot, depth=0.03, material="carved_wood"):
    """The Ember Loom (ART_BIBLE 7.5): a diamond crossed by three horizontal
    bars, raised from a surface facing -Y in local space."""
    cx, cy, cz = centre
    bar = size * 0.12
    pieces = []
    # Diamond outline: four bars at 45 degrees.
    half = size / 2
    for sx, sz in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
        length = half * math.sqrt(2)
        v, f = box(length, depth, bar)
        # Rotate in the X-Z plane: build along X, then tilt.
        ang = math.atan2(sz, -sx) if sx * sz < 0 else math.atan2(-sz, -sx)
        tilt = math.radians(45) * (1 if sx * sz > 0 else -1)
        rv = []
        for x, y, z in v:
            z -= bar / 2
            xr = x * math.cos(tilt) - z * math.sin(tilt)
            zr = x * math.sin(tilt) + z * math.cos(tilt)
            rv.append((xr + sx * half / 2, y, zr + sz * half / 2))
        pieces.append((rv, f))
    # Three horizontal bars inside (no vertical bar: never a cross).
    for zz, w in ((-size * 0.22, size * 0.45), (0.0, size * 0.66), (size * 0.22, size * 0.45)):
        v, f = box(w, depth, bar * 0.9)
        pieces.append(([(x, y, z + zz - bar * 0.45) for x, y, z in v], f))
    for v, f in pieces:
        part.add(transform(v, rot_z=facing_rot, offset=(cx, cy, cz)), f, material, uv_scale=1 / 0.6)


def carved_post(part, x, y, z0, z1, radius):
    """An octagonal post with carved bands and a block capital."""
    v, f = cylinder_between((x, y, z0), (x, y, z1), radius, segments=8)
    part.add(v, f, "carved_wood", uv_scale=1 / 1.2)
    for t in (0.18, 0.24, 0.62, 0.68, 0.86):
        z = z0 + (z1 - z0) * t
        v, f = cylinder_between((x, y, z - 0.03), (x, y, z + 0.03), radius + 0.03, segments=8)
        part.add(v, f, "wood", uv_scale=1 / 0.6)
    # Chip-carved diamonds between the upper bands.
    zc = z0 + (z1 - z0) * 0.43
    for i in range(8):
        a = 2 * math.pi * i / 8 + math.pi / 8
        v, f = box(0.09, 0.03, 0.09)
        v = [(px, py, pz - 0.045) for px, py, pz in v]
        rv = []
        for px, py, pz in v:  # turn 45 degrees in its own plane
            xr = px * 0.7071 - pz * 0.7071
            zr = px * 0.7071 + pz * 0.7071
            rv.append((xr, py, zr))
        part.add(transform(rv, rot_z=a + math.pi / 2, offset=(x + math.cos(a) * (radius + 0.005), y + math.sin(a) * (radius + 0.005), zc)), f, "wood", uv_scale=1 / 0.6)
    v, f = box(radius * 2.6, radius * 2.6, 0.16)
    part.add(transform(v, offset=(x, y, z1 - 0.02)), f, "carved_wood", uv_scale=1 / 0.8)
    v, f = box(radius * 2.4, radius * 2.4, 0.14, jit=0.01)
    part.add(transform(v, offset=(x, y, z0 - 0.08)), f, "stone_dark", uv_scale=1 / 0.8)


def build_porch(part):
    beam_z = FLOOR + 2.75
    posts = []
    for p in LAYOUT["porchPosts"]:
        x, y = p["x"], -p["y"]
        carved_post(part, x, y, FLOOR - 0.02, beam_z, 0.17)
        posts.append((x, y))
    # Carved front beam across the posts, with a row of chip-carved diamonds
    # and the Ember Loom at its centre.
    xs = sorted(px for px, _ in posts)
    fy = posts[0][1]
    v, f = box(xs[1] - xs[0] + 1.0, 0.24, 0.3)
    part.add(transform(v, offset=(0, fy, beam_z)), f, "carved_wood", uv_scale=1 / 1.2)
    ember_loom(part, (0, fy - 0.12, beam_z + 0.15), 0.26, 0.0)
    for i in range(-5, 6):
        if abs(i) < 1:
            continue
        v, f = box(0.07, 0.02, 0.07)
        rv = [((px * 0.7071 - (pz - 0.035) * 0.7071), py, (px * 0.7071 + (pz - 0.035) * 0.7071)) for px, py, pz in v]
        part.add(transform(rv, offset=(i * 0.32, fy - 0.125, beam_z + 0.15)), f, "wood", uv_scale=1 / 0.5)
    # Beams back to the wall.
    for px, py in posts:
        v, f = cylinder_between((px, py, beam_z + 0.15), (px * 0.85, -(R - 0.1), beam_z + 0.5), 0.09, segments=7)
        part.add(v, f, "wood", uv_scale=1 / 1.5)
    # A raised porch floor of fitted stone at floor level, edged with kerbs.
    half = DOOR_W / 2 + 1.9
    y0, y1 = -(R - 0.05), -(R + 2.0)
    v, f = box(2 * half, y0 - y1, FLOOR - LAYOUT["stepsGround"] + 0.05)
    part.add(transform(v, offset=(0, (y0 + y1) / 2, LAYOUT["stepsGround"] - 0.05)), f, "stone", uv_scale=1 / 1.4)
    for i in range(9):
        x = -half + (i + 0.5) * (2 * half / 9)
        v, f = box(2 * half / 9 - 0.03, 0.32, 0.1, jit=0.012)
        part.add(transform(v, offset=(x, y1 + 0.16, FLOOR - 0.06)), f, "stone_dark", uv_scale=1 / 1.0)
    # Steps down to the plaza, worn in the middle.
    rise = FLOOR - LAYOUT["stepsGround"]
    count = max(1, round(rise / 0.18))
    for s in range(count):
        top = FLOOR - rise * (s + 1) / count
        depth = 0.42
        width = DOOR_W + 1.4 - s * 0.2
        y = y1 - depth * (s + 0.5)
        for side in (-1, 1):
            v, f = box(width / 2 - 0.02, depth - 0.02, 0.24, jit=0.015)
            part.add(transform(v, offset=(side * width / 4, y, top - 0.24 + 0.02 * (1 if side < 0 else 0))), f, "stone_dark", uv_scale=1 / 1.0)


def build_door(part):
    """Carved door frame through the wall. (The open door leaf is a
    furnishing: see furnish_door_leaf.)"""
    jamb_x = DOOR_W / 2 + 0.08
    y_mid = -(R_IN + R) / 2
    depth = R - R_IN + 0.12
    for sx in (-1, 1):
        v, f = box(0.2, depth, DOOR_H + 0.2)
        part.add(transform(v, offset=(sx * jamb_x, y_mid, FLOOR - 0.05)), f, "carved_wood", uv_scale=1 / 1.2)
        for t in (0.25, 0.5, 0.75):
            v, f = box(0.24, 0.05, 0.05)
            part.add(transform(v, offset=(sx * jamb_x, y_mid - depth / 2, FLOOR + DOOR_H * t)), f, "wood", uv_scale=1 / 0.5)
    v, f = box(DOOR_W + 0.9, depth + 0.04, 0.26)
    part.add(transform(v, offset=(0, y_mid, FLOOR + DOOR_H)), f, "carved_wood", uv_scale=1 / 1.2)
    ember_loom(part, (0, y_mid - depth / 2 - 0.01, FLOOR + DOOR_H + 0.13), 0.2, 0.0)


def build_pole(part):
    z0, z1 = FLOOR, cone_z(0.3) - 0.35
    r = LAYOUT["poleRadius"] - 0.02
    v, f = cylinder_between((0, 0, z0), (0, 0, z1), r, r * 0.85, segments=12)
    part.add(v, f, "carved_wood", uv_scale=1 / 1.2)
    v, f = cylinder_between((0, 0, z0 - 0.05), (0, 0, z0 + 0.16), r + 0.14, r + 0.1, segments=12)
    part.add(v, f, "stone_dark", uv_scale=1 / 0.8)
    for zz in (1.3, 1.42, 2.2, 2.32):
        v, f = cylinder_between((0, 0, z0 + zz - 0.03), (0, 0, z0 + zz + 0.03), r + 0.03, segments=12)
        part.add(v, f, "wood", uv_scale=1 / 0.5)
    for i in range(6):
        a = 2 * math.pi * i / 6
        ember_loom(part, (math.cos(a) * (r + 0.01), math.sin(a) * (r + 0.01), z0 + 1.82), 0.16, a + math.pi / 2, depth=0.02, material="wood")


def build_floor(part):
    # A few centimetres above the terrain (flattened to FLOOR) so the two
    # never flicker through each other.
    n = 64
    z = FLOOR + 0.03
    v = [(0, 0, z)] + [(math.cos(2 * math.pi * i / n) * (R_IN + 0.02), math.sin(2 * math.pi * i / n) * (R_IN + 0.02), z) for i in range(n)]
    f = [(0, i, i % n + 1) for i in range(1, n + 1)]
    part.add(v, f, "earth", uv_scale=1 / 2.5)


# --- Furnishings ----------------------------------------------------------------

def place(item):
    """Hall-local game coords (x east, y south) -> Blender offset and
    rotation for an item built facing -Y (south)."""
    return (item["x"], -item["y"], FLOOR), -item.get("rotation", 0.0)


def furnish_bench(part, it):
    w = it.get("w", 1.8)
    pieces = []
    v, f = box(w, 0.44, 0.07, jit=0.004)
    pieces.append(([(x, y, z + 0.38) for x, y, z in v], f, "wood"))
    for sx in (-1, 1):
        v, f = box(0.09, 0.38, 0.38)
        pieces.append(([(x + sx * (w / 2 - 0.2), y, z) for x, y, z in v], f, "carved_wood"))
    v, f = box(w - 0.3, 0.035, 0.09)
    pieces.append(([(x, y - 0.2, z + 0.29) for x, y, z in v], f, "carved_wood"))
    offset, rot = place(it)
    for v, f, m in pieces:
        part.add(transform(v, rot, offset), f, m, uv_scale=1 / 1.2)
    # A woven cushion on part of the bench.
    v, f = box(w * 0.4, 0.38, 0.06)
    part.add(transform([(x - w * 0.18, y, z + 0.45) for x, y, z in v], rot, offset), f, "textile", uv_scale=1 / 0.5)


def furnish_table(part, it):
    offset, rot = place(it)
    v, f = box(1.1, 0.62, 0.06, jit=0.004)
    part.add(transform([(x, y, z + 0.4) for x, y, z in v], rot, offset), f, "wood", uv_scale=1 / 1.2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            v, f = box(0.07, 0.07, 0.4)
            part.add(transform([(x + sx * 0.46, y + sy * 0.23, z) for x, y, z in v], rot, offset), f, "carved_wood", uv_scale=1 / 1.2)


def furnish_seat(part, it):
    offset, rot = place(it)
    pieces = []
    v, f = box(0.78, 0.62, 0.09)
    pieces.append(([(x, y, z + 0.44) for x, y, z in v], f, "carved_wood"))
    for sx in (-1, 1):
        for sy in (-1, 1):
            v, f = box(0.09, 0.09, 0.44)
            pieces.append(([(x + sx * 0.32, y + sy * 0.24, z) for x, y, z in v], f, "carved_wood"))
        v, f = box(0.08, 0.56, 0.06)
        pieces.append(([(x + sx * 0.36, y, z + 0.72) for x, y, z in v], f, "carved_wood"))
        v, f = box(0.06, 0.06, 0.26)
        pieces.append(([(x + sx * 0.36, y - 0.22, z + 0.48) for x, y, z in v], f, "carved_wood"))
    # High back: a carved panel with a pierced crest.
    v, f = box(0.78, 0.08, 1.05)
    pieces.append(([(x, y + 0.28, z + 0.5) for x, y, z in v], f, "carved_wood"))
    v, f = box(0.9, 0.1, 0.12)
    pieces.append(([(x, y + 0.28, z + 1.55) for x, y, z in v], f, "wood"))
    for v, f, m in pieces:
        part.add(transform(v, rot, offset), f, m, uv_scale=1 / 1.2)
    # The Ember Loom carved on the back, facing the hall.
    ox, oy, oz = offset
    c, s = math.cos(rot), math.sin(rot)
    lx, ly = 0, 0.235
    ember_loom(part, (ox + lx * c - ly * s, oy + lx * s + ly * c, oz + 1.12), 0.36, rot, depth=0.025, material="wood")
    v, f = box(0.66, 0.52, 0.07)
    part.add(transform([(x, y - 0.02, z + 0.53) for x, y, z in v], rot, offset), f, "textile", uv_scale=1 / 0.5)


def furnish_hearth(part, it):
    offset, rot = place(it)
    n = 13
    for i in range(n):
        a = 2 * math.pi * i / n
        v, f = box(0.3, 0.2, 0.16, jit=0.025)
        part.add(transform(v, a + math.pi / 2, (offset[0] + math.cos(a) * 0.62, offset[1] + math.sin(a) * 0.62, offset[2] - 0.02)), f, "stone_dark", uv_scale=1 / 0.8)
    v, f = cylinder_between((offset[0], offset[1], offset[2] - 0.01), (offset[0], offset[1], offset[2] + 0.03), 0.52, segments=16)
    part.add(v, f, "ash", uv_scale=1 / 0.8)
    for i in range(4):
        a = i * math.pi / 4 + 0.3
        p0 = (offset[0] + math.cos(a) * 0.36, offset[1] + math.sin(a) * 0.36, offset[2] + 0.05)
        p1 = (offset[0] - math.cos(a) * 0.36, offset[1] - math.sin(a) * 0.36, offset[2] + 0.12 + 0.03 * i)
        v, f = cylinder_between(p0, p1, 0.045, segments=6)
        part.add(v, f, "charred", uv_scale=1 / 0.6)


JAR_PROFILES = [
    [(0.0, 0), (0.12, 0), (0.22, 0.1), (0.27, 0.28), (0.24, 0.46), (0.12, 0.6), (0.08, 0.66), (0.11, 0.71), (0.09, 0.72), (0.0, 0.72)],
    [(0.0, 0), (0.15, 0), (0.27, 0.12), (0.29, 0.26), (0.22, 0.38), (0.14, 0.42), (0.16, 0.46), (0.0, 0.46)],
]
POT_PROFILES = [
    [(0.0, 0), (0.08, 0), (0.17, 0.08), (0.19, 0.17), (0.15, 0.26), (0.13, 0.28), (0.0, 0.28)],
    [(0.0, 0), (0.1, 0), (0.2, 0.06), (0.22, 0.12), (0.18, 0.18), (0.2, 0.2), (0.0, 0.2)],
]


def furnish_vessel(part, it, profiles, material_name="clay", lift=0.0):
    offset, rot = place(it)
    profile = profiles[it.get("variant", 0) % len(profiles)]
    v, f = lathe(profile, segments=18)
    part.add(transform(v, rot, (offset[0], offset[1], offset[2] + lift), it.get("scale", 1.0)), f, material_name, uv_scale=1 / 0.5)


def furnish_basket(part, it):
    # A tall woven table-basket with a domed lid.
    profile = [(0.0, 0), (0.17, 0), (0.12, 0.1), (0.09, 0.18), (0.24, 0.28), (0.28, 0.35), (0.26, 0.4), (0.18, 0.52), (0.07, 0.6), (0.03, 0.66), (0.0, 0.67)]
    furnish_vessel(part, it, [profile], "basket", lift=0.46)


def furnish_shelf(part, it):
    offset, rot = place(it)
    w = it.get("w", 1.5)
    pieces = []
    for z in (0.08, 0.62, 1.16):
        v, f = box(w, 0.4, 0.05)
        pieces.append(([(x, y, z + zz) for x, y, zz in v], f, "wood"))
    for sx in (-1, 1):
        v, f = box(0.07, 0.4, 1.3)
        pieces.append(([(x + sx * (w / 2 - 0.035), y, z) for x, y, z in v], f, "carved_wood"))
    for v, f, m in pieces:
        part.add(transform(v, rot, offset), f, m, uv_scale=1 / 1.2)
    # Pots and bowls on the shelves.
    for k, z in enumerate((0.13, 0.67, 1.21)):
        for i in range(3):
            x = -w / 2 + (i + 0.5) * (w / 3) + jitter(0.05)
            prof = POT_PROFILES[(i + k) % 2]
            v, f = lathe(prof, segments=14)
            v = [(px * 0.75 + x, py * 0.75, pz * 0.75 + z) for px, py, pz in v]
            part.add(transform(v, rot, offset), f, "clay" if (i + k) % 3 else "basket", uv_scale=1 / 0.5)


def furnish_cloth(part, it, kind):
    """Rugs lie on the floor; tapestries hang on the wall. 0-1 UVs for the
    woven pattern."""
    offset, rot = place(it)
    w, d = it.get("w", 1.6), it.get("d", 1.0)
    material_name = f"{'rug' if kind != 'tapestry' else 'tapestry'}_{it.get('variant', 0)}"
    if kind == "tapestry":
        # Hung from a rod, curving with the wall (local -Y faces the hall).
        cols = 8
        v, f, uvs = [], [], []
        bottom, top = 0.8, 0.8 + d
        for i in range(cols + 1):
            t = i / cols
            x = -w / 2 + w * t
            bulge = 0.03 + (x * x) / (2 * 4.95) * -1  # follow the wall's curve
            for z in (bottom, top):
                v.append((x, -0.04 + bulge * -1 + (x * x) / (2 * 4.95), z))
        for i in range(cols):
            a = i * 2
            q = (a, a + 2, a + 3, a + 1)
            f.append(q)
            uvs.append([(i / cols, 0), ((i + 1) / cols, 0), ((i + 1) / cols, 1), (i / cols, 1)])
        part.add(transform(v, rot, offset), f, material_name, uvs=uvs)
        rv, rf = cylinder_between((-w / 2 - 0.1, (w * w / 4) / (2 * 4.95) - 0.05, top + 0.04), (w / 2 + 0.1, (w * w / 4) / (2 * 4.95) - 0.05, top + 0.04), 0.025, segments=6)
        part.add(transform(rv, rot, offset), rf, "wood", uv_scale=1 / 0.6)
        return
    v, f = box(w, d, 0.014)
    v = [(x, y, z + 0.036 + 0.003 * it.get("variant", 0)) for x, y, z in v]  # just above the floor (FLOOR + 0.03)
    uvs = flat_quad_uv(v, f, -w / 2, w / 2, -d / 2, d / 2)
    part.add(transform(v, rot, offset), f, material_name, uvs=uvs)


def lantern_body(part, base, scale=1.0):
    bx, by, bz = base
    s = scale
    v, f = box(0.2 * s, 0.2 * s, 0.28 * s)
    part.add(transform(v, offset=(bx, by, bz + 0.04 * s)), f, "lantern_glow", uv_scale=1 / 0.3)
    for sx in (-1, 1):
        for sy in (-1, 1):
            v, f = box(0.025 * s, 0.025 * s, 0.34 * s)
            part.add(transform(v, offset=(bx + sx * 0.11 * s, by + sy * 0.11 * s, bz)), f, "iron", uv_scale=1 / 0.3)
    v, f = box(0.28 * s, 0.28 * s, 0.04 * s)
    part.add(transform(v, offset=(bx, by, bz - 0.01 * s)), f, "iron", uv_scale=1 / 0.3)
    v, f = lathe([(0.17 * s, 0), (0.05 * s, 0.13 * s), (0.0, 0.15 * s)], segments=4)
    part.add(transform(v, rot_z=math.pi / 4, offset=(bx, by, bz + 0.33 * s)), f, "iron", uv_scale=1 / 0.3)


def furnish_hanging_lantern(part, it):
    offset, _ = place(it)
    r = math.hypot(it["x"], it["y"])
    top = cone_z(r) - 0.5
    bottom = FLOOR + 2.35
    v, f = cylinder_between((offset[0], offset[1], bottom + 0.45), (offset[0], offset[1], top), 0.012, segments=4)
    part.add(v, f, "iron", uv_scale=1 / 0.3)
    lantern_body(part, (offset[0], offset[1], bottom))


def furnish_standing_lantern(part, it):
    offset, _ = place(it)
    v, f = cylinder_between((offset[0], offset[1], offset[2]), (offset[0], offset[1], offset[2] + 1.35), 0.03, segments=6)
    part.add(v, f, "carved_wood", uv_scale=1 / 1.0)
    for i in range(3):
        a = 2 * math.pi * i / 3
        v, f = cylinder_between((offset[0], offset[1], offset[2] + 0.35), (offset[0] + math.cos(a) * 0.3, offset[1] + math.sin(a) * 0.3, offset[2]), 0.022, segments=5)
        part.add(v, f, "carved_wood", uv_scale=1 / 1.0)
    lantern_body(part, (offset[0], offset[1], offset[2] + 1.36))


def furnish_drum(part, it):
    offset, rot = place(it)
    body = [(0.0, 0), (0.2, 0), (0.29, 0.22), (0.27, 0.42), (0.3, 0.5), (0.0, 0.5)]
    v, f = lathe(body, segments=18)
    part.add(transform(v, rot, offset), f, "carved_wood", uv_scale=1 / 0.6)
    v, f = cylinder_between((offset[0], offset[1], offset[2] + 0.5), (offset[0], offset[1], offset[2] + 0.52), 0.31, segments=18)
    part.add(v, f, "hide", uv_scale=1 / 0.6)


def furnish_spear_rack(part, it):
    offset, rot = place(it)
    w = it.get("w", 1.1)
    pieces = []
    for sx in (-1, 1):
        v, f = box(0.07, 0.07, 1.5)
        pieces.append(([(x + sx * w / 2, y + 0.08, z) for x, y, z in v], f, "carved_wood"))
    v, f = box(w + 0.1, 0.06, 0.07)
    pieces.append(([(x, y + 0.08, z + 1.3) for x, y, z in v], f, "carved_wood"))
    for v, f, m in pieces:
        part.add(transform(v, rot, offset), f, m, uv_scale=1 / 1.2)
    # Three spears leaning in the rack, a hide shield against it.
    for i, x in enumerate((-0.3, 0.0, 0.3)):
        foot = (x + 0.05 * i, -0.12, 0.0)
        head = (x, 0.1, 2.0)
        v, f = cylinder_between(foot, head, 0.018, segments=6)
        part.add(transform(v, rot, offset), f, "wood", uv_scale=1 / 1.0)
        v, f = cylinder_between(head, (head[0], head[1] + 0.012, head[2] + 0.3), 0.04, 0.0, segments=4)
        part.add(transform([(px, (py - head[1]) * 0.3 + head[1], pz) for px, py, pz in v], rot, offset), f, "iron", uv_scale=1 / 0.3)
    v, f = cylinder_between((0, -0.22, 0.36), (0, -0.18, 0.36 + 0.02), 0.34, segments=20)
    part.add(transform([(x, y + (z - 0.36) * 0.0, z) for x, y, z in v], rot, offset), f, "hide", uv_scale=1 / 0.6)


def furnish_firewood(part, it):
    offset, rot = place(it)
    for i in range(7):
        row = 0 if i < 4 else 1
        x = -0.27 + (i if row == 0 else i - 4 + 0.5) * 0.18
        z = 0.06 + row * 0.12
        v, f = cylinder_between((x, -0.35, z), (x + jitter(0.03), 0.35, z + jitter(0.02)), 0.06, segments=6)
        part.add(transform(v, rot, offset), f, "wood", uv_scale=1 / 0.6)


def furnish_door_leaf(part, it):
    """The door leaf standing open: planks and battens, placed and turned by
    the shared layout (which also gives it collision)."""
    offset, rot = place(it)
    w = it.get("w", DOOR_W)
    planks = 4
    width = w / planks
    for i in range(planks):
        v, f = box(width - 0.012, 0.06, DOOR_H - 0.06, jit=0.004)
        v = [(x - w / 2 + width * (i + 0.5), y, z + 0.02) for x, y, z in v]
        part.add(transform(v, rot, offset), f, "wood", uv_scale=1 / 1.2)
    for z in (0.35, DOOR_H - 0.45):
        v, f = box(w - 0.1, 0.04, 0.12)
        v = [(x, y + 0.05, zz + z) for x, y, zz in v]
        part.add(transform(v, rot, offset), f, "wood", uv_scale=1 / 1.2)


def build_furnishings(part):
    builders = {
        "bench": furnish_bench, "low-table": furnish_table, "elder-seat": furnish_seat, "hearth": furnish_hearth,
        "shelf": furnish_shelf, "jar": lambda p, it: furnish_vessel(p, it, JAR_PROFILES),
        "pot": lambda p, it: furnish_vessel(p, it, POT_PROFILES), "basket": furnish_basket,
        "rug": lambda p, it: furnish_cloth(p, it, "rug"), "runner": lambda p, it: furnish_cloth(p, it, "runner"),
        "tapestry": lambda p, it: furnish_cloth(p, it, "tapestry"),
        "hanging-lantern": furnish_hanging_lantern, "standing-lantern": furnish_standing_lantern,
        "drum": furnish_drum, "spear-rack": furnish_spear_rack, "firewood": furnish_firewood,
        "door-leaf": furnish_door_leaf,
    }
    for item in LAYOUT["furnishings"]:
        builders[item["kind"]](part, item)


# --- Build and export ----------------------------------------------------------

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)

    walls = Part("walls")
    build_wall_core(walls, 72, stones_outside=True)
    stones = build_stones(walls)
    build_wall_plate(walls)
    # The half facing the camera (south, the door side) fades on its own
    # while the player is inside, keeping the back wall solid.
    walls.split_off("walls_front", lambda c: c.y < 0).to_object()
    walls.to_object()

    roof = Part("roof")
    build_roof(roof, 0)
    build_rafters(roof)
    build_porch_roof(roof)
    roof.to_object(smooth_angle=50)

    porch = Part("porch")
    build_porch(porch)
    build_door(porch)
    build_threshold_and_plinth(porch)
    porch.to_object()

    interior = Part("interior")
    build_floor(interior)
    build_pole(interior)
    build_furnishings(interior)
    interior.to_object()

    # Lower detail for distance: plain stone walls, coarser thatch.
    walls1 = Part("walls_lod1")
    build_wall_core(walls1, 40, stones_outside=False)
    walls1.to_object()
    roof1 = Part("roof_lod1")
    build_roof(roof1, 1)
    build_porch_roof(roof1)
    roof1.to_object(smooth_angle=50)
    roof2 = Part("roof_lod2")
    build_roof(roof2, 2)
    roof2.to_object(smooth_angle=50)

    report = {}
    for obj in bpy.context.scene.objects:
        obj.data.calc_loop_triangles()
        report[obj.name] = len(obj.data.loop_triangles)
    print("Stones:", stones)
    print("Triangles:", json.dumps(report))
    lod0 = sum(v for k, v in report.items() if not k.endswith(("lod1", "lod2")))
    print("LOD0 total:", lod0)

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT, export_format="GLB", export_yup=True, export_apply=True,
        export_materials="EXPORT", export_image_format="NONE", export_texcoords=True, export_normals=True,
    )
    print("Wrote", OUT, os.path.getsize(OUT), "bytes")


main()
