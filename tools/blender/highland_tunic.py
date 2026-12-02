"""The Highland tunic (T1) and sash (B1): an original Highland Kingdoms outfit
for the existing character skeleton (docs/art/HIGHLAND_COSTUME_DESIGN.md).

Run headless, once per body type:
    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
        --python tools/blender/highland_tunic.py -- male|female

Writes, skinned to the same 65-joint skeleton as the CC0 parts:
    apps/client-babylon/public/assets/ashenweave/characters/highland_tunic_<body>.glb
    apps/client-babylon/public/assets/ashenweave/characters/highland_sash_<body>.glb

The tunic is fitted, not sculpted: rays from the body's axes find the
widest of the skin and the CC0 garments it is worn over (so it never sits
inside them), and the cloth sits a few centimetres out. Long sleeves follow
the arms; the skirt hangs from the hips to just above the knee,
weighted between pelvis and thighs so it swings with the legs instead of
splitting. Woven border bands (stepped lozenges, chevrons and diamond
chains: original patterns, no cross-shaped units) run round the hem, cuffs
and neckline. The sash winds the waist and hangs at the left hip.
"""

import bmesh
import bpy
import math
import os
import sys
from mathutils import Vector
from mathutils.bvhtree import BVHTree

BODY = (sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "male").lower()
B = BODY.capitalize()
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CHARS = os.path.join(ROOT, "apps/client-babylon/public/assets/third-party/quaternius/characters")
OUT = os.path.join(ROOT, "apps/client-babylon/public/assets/ashenweave/characters")

OFFSET = 0.022      # cloth clearance over whatever it covers (m)
SLEEVE_OFFSET = 0.011  # sleeves sit closer (bulk read as puffy at 0.022)
SEG = 48            # columns round the torso
SLEEVE_SEG = 16


def load(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before]


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    body_objs = load(os.path.join(CHARS, f"Superhero_{B}_FullBody.gltf"))
    armature = next(o for o in body_objs if o.type == "ARMATURE")
    body = max((o for o in body_objs if o.type == "MESH"), key=lambda o: len(o.data.vertices))
    # The garments it is worn over: the peasant shirt, sleeves and trousers.
    worn = []
    for part in ("Body", "Arms", "Legs"):
        objs = load(os.path.join(CHARS, f"{B}_Peasant_{part}.gltf"))
        worn += [o for o in objs if o.type == "MESH"]
        for o in objs:
            if o.type == "ARMATURE":
                o.hide_set(True)
    return armature, body, worn


def bvh_of(objects):
    deps = bpy.context.evaluated_depsgraph_get()
    return [BVHTree.FromObject(o, deps) for o in objects]


def outermost(trees, origin, direction, reach=0.6):
    """The farthest hit along a ray among several surfaces (so the cloth
    clears all of them)."""
    best = None
    for t in trees:
        hit = t.ray_cast(origin, direction, reach)
        if hit[0] is not None and (best is None or (hit[0] - origin).length > (best - origin).length):
            best = hit[0]
    return best


def joint(armature, name):
    return armature.matrix_world @ armature.data.bones[name].head_local


def ring_uv(i, segments, v):
    return (i / segments * 4.0, v)


def build_tunic(armature, body, worn):
    trees = bvh_of([body] + worn)
    neck = joint(armature, "neck_01")
    pelvis = joint(armature, "pelvis")
    knee = joint(armature, "calf_l")
    shoulder = joint(armature, "upperarm_l")
    top_z, hip_z = neck.z - 0.03, pelvis.z - 0.02
    # Hem just above the knee: clear of the shins at full stride.
    hem_z = knee.z + 0.12
    shoulder_x = abs(shoulder.x) + 0.03
    cy = neck.y * 0.5

    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    rows = []
    # Torso: hips to neckline, fitted.
    torso_rings = 14
    for k in range(torso_rings + 1):
        t = k / torso_rings
        z = hip_z + (top_z - hip_z) * t
        row = []
        for i in range(SEG):
            a = 2 * math.pi * i / SEG
            d = Vector((math.cos(a), math.sin(a), 0))
            origin = Vector((0, cy, z))
            hit = outermost(trees, origin, d)
            if hit is None or abs(hit.x) > shoulder_x:
                r = shoulder_x / max(0.05, abs(d.x)) if abs(d.x) > 0.05 else 0.18
                hit = origin + d * min(r, 0.32)
            p = hit + d * OFFSET
            row.append((p, t))
        rows.append(("torso", row))
    # Skirt: from the hips to the hem, hanging and widening a little.
    hip_row = [p for p, _ in rows[0][1]]
    skirt_rings = 8
    skirt = []
    for k in range(skirt_rings, 0, -1):
        s = k / skirt_rings  # 1 at the hem
        z = hip_z - (hip_z - hem_z) * s
        row = []
        for i in range(SEG):
            hp = hip_row[i]
            flare = 1.0 + 0.07 * s
            row.append((Vector(((hp.x) * flare, cy + (hp.y - cy) * flare, z)), -s))
        skirt.append(("skirt", row))
    rows = skirt + rows  # bottom to top

    verts = [[bm.verts.new(p) for p, _ in row] for _, row in rows]
    vparam = [[v for _, v in row] for _, row in rows]
    total = len(rows)
    for k in range(total - 1):
        for i in range(SEG):
            j = (i + 1) % SEG
            f = bm.faces.new((verts[k][i], verts[k][j], verts[k + 1][j], verts[k + 1][i]))
            for loop, (kk, ii) in zip(f.loops, ((k, i), (k, i + 1), (k + 1, i + 1), (k + 1, i))):
                # v: 0 at the hem .. 1 at the neckline, for the border bands.
                loop[uv].uv = (ii / SEG * 4.0, kk / (total - 1))
            f.smooth = True

    # Sleeves: tubes along the arms, shoulder to wrist.
    for side in ("l", "r"):
        upper = joint(armature, f"upperarm_{side}")
        lower = joint(armature, f"lowerarm_{side}")
        hand = joint(armature, f"hand_{side}")
        axis_points = [upper.lerp(lower, t) for t in (0.1, 0.4, 0.7, 1.0)] + [lower.lerp(hand, t) for t in (0.35, 0.7, 0.92)]
        sleeve_rows = []
        for n, c in enumerate(axis_points):
            nxt = axis_points[min(n + 1, len(axis_points) - 1)]
            prv = axis_points[max(n - 1, 0)]
            ax = (nxt - prv).normalized()
            u = ax.cross(Vector((0, 0, 1))).normalized()
            w = ax.cross(u).normalized()
            ring = []
            for i in range(SLEEVE_SEG):
                a = 2 * math.pi * i / SLEEVE_SEG
                d = (u * math.cos(a) + w * math.sin(a)).normalized()
                hit = outermost(trees, c, d, 0.25)
                r = (hit - c).length if hit is not None else 0.06
                # Close over the arm, widening only slightly toward the cuff.
                ring.append(bm.verts.new(c + d * (r + SLEEVE_OFFSET + 0.002 * n)))
            sleeve_rows.append(ring)
        for k in range(len(sleeve_rows) - 1):
            for i in range(SLEEVE_SEG):
                j = (i + 1) % SLEEVE_SEG
                a_, b_, c_, d_ = sleeve_rows[k][i], sleeve_rows[k][j], sleeve_rows[k + 1][j], sleeve_rows[k + 1][i]
                f = bm.faces.new((a_, b_, c_, d_) if side == "l" else (d_, c_, b_, a_))
                # The cuff band sits at v near 0 (the last rings).
                for loop, (kk, ii) in zip(f.loops, ((k, i), (k, i + 1), (k + 1, i + 1), (k + 1, i))):
                    loop[uv].uv = (ii / SLEEVE_SEG * 2.0, 0.24 * (1 - kk / (len(sleeve_rows) - 1)) + 0.4)
                f.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    mesh = bpy.data.meshes.new("highland_tunic")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("highland_tunic", mesh)
    bpy.context.scene.collection.objects.link(obj)
    solid = obj.modifiers.new("solid", "SOLIDIFY")
    solid.thickness = 0.006
    solid.offset = 1
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier="solid")
    return obj, hip_z, hem_z


def build_sash(armature, tunic):
    """A wound waist sash over the tunic, ends hanging at the left hip."""
    trees = bvh_of([tunic])
    pelvis = joint(armature, "pelvis")
    neck = joint(armature, "neck_01")
    cy = neck.y * 0.5
    z0, z1 = pelvis.z + 0.06, pelvis.z + 0.17
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    rings = []
    for k, z in enumerate((z0, (z0 + z1) / 2, z1)):
        ring = []
        for i in range(SEG):
            a = 2 * math.pi * i / SEG
            d = Vector((math.cos(a), math.sin(a), 0))
            origin = Vector((0, cy, z))
            hit = outermost(trees, origin, d, 0.5) or origin + d * 0.16
            ring.append(bm.verts.new(hit + d * 0.012))
        rings.append(ring)
    for k in range(2):
        for i in range(SEG):
            j = (i + 1) % SEG
            f = bm.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))
            for loop, (kk, ii) in zip(f.loops, ((k, i), (k, i + 1), (k + 1, i + 1), (k + 1, i))):
                loop[uv].uv = (ii / SEG * 6.0, kk / 2 * 0.5)
            f.smooth = True
    # Two hanging ends at the left hip (front-left), knotted at the top.
    left = max(rings[1], key=lambda v: v.co.x - 0.3 * v.co.y)
    base = left.co.copy()
    for n, (dx, length) in enumerate(((0.0, 0.34), (0.05, 0.28))):
        top_l = base + Vector((dx - 0.03, -0.01, 0.02))
        top_r = base + Vector((dx + 0.03, -0.01, 0.02))
        col = []
        for t in (0, 0.5, 1):
            col.append((bm.verts.new(top_l + Vector((0.01 * t, -0.02 * t, -length * t))), bm.verts.new(top_r + Vector((0.015 * t, -0.02 * t, -length * t)))))
        for k in range(2):
            f = bm.faces.new((col[k][0], col[k][1], col[k + 1][1], col[k + 1][0]))
            for loop, (u_, v_) in zip(f.loops, ((0, 0.5 + k * 0.25), (1, 0.5 + k * 0.25), (1, 0.75 + k * 0.25), (0, 0.75 + k * 0.25))):
                loop[uv].uv = (u_ * 0.5, v_)
    knot = bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=6, radius=0.03)
    for v in knot["verts"]:
        v.co = v.co * Vector((1.2, 0.8, 1.0)) + base + Vector((0.01, -0.012, 0.02))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    mesh = bpy.data.meshes.new("highland_sash")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("highland_sash", mesh)
    bpy.context.scene.collection.objects.link(obj)
    for p in obj.data.polygons:
        p.use_smooth = True
    solid = obj.modifiers.new("solid", "SOLIDIFY")
    solid.thickness = 0.004
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier="solid")
    return obj


def skin(armature, body, obj, hip_z=None, hem_z=None):
    """Weights from the body's skin (nearest surface, interpolated); below
    the hips, a blend of pelvis and the nearer thigh so the skirt swings
    with the legs instead of tearing between them."""
    for g in body.vertex_groups:
        obj.vertex_groups.new(name=g.name)
    t = obj.modifiers.new("weights", "DATA_TRANSFER")
    t.object = body
    t.use_vert_data = True
    t.data_types_verts = {"VGROUP_WEIGHTS"}
    t.vert_mapping = "POLYINTERP_NEAREST"
    t.layers_vgroup_select_src = "ALL"
    t.layers_vgroup_select_dst = "NAME"
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier="weights")
    if hip_z is not None:
        groups = {g.name: g for g in obj.vertex_groups}
        for v in obj.data.vertices:
            if v.co.z >= hip_z:
                continue
            s = min(1.0, (hip_z - v.co.z) / max(0.01, hip_z - hem_z))  # 0 at hips .. 1 at hem
            for g in obj.vertex_groups:
                g.remove([v.index])
            right = 0.5 - 0.5 * max(-1.0, min(1.0, -v.co.x / 0.2))  # 1 on the right side (x < 0)
            # Mostly the pelvis: the skirt swings with the legs without
            # splitting between them at a run.
            thigh = 0.5 * s
            groups["pelvis"].add([v.index], 1.0 - thigh, "REPLACE")
            groups["thigh_l"].add([v.index], thigh * (1 - right), "ADD")
            groups["thigh_r"].add([v.index], thigh * right, "ADD")
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    obj.parent = armature
    m = obj.modifiers.new("Armature", "ARMATURE")
    m.object = armature


def woven(name, w, h, paint):
    img = bpy.data.images.new(name, w, h)
    px = [0.0] * (w * h * 4)
    for y in range(h):
        for x in range(w):
            c = paint(x / w, y / h, x, y)
            i = (y * w + x) * 4
            px[i:i + 4] = [c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2, 1.0]
    img.pixels = px
    img.pack()
    return img


IVORY = (0.93, 0.89, 0.8)
CRIMSON = (0.6, 0.12, 0.11)
OCHRE = (0.8, 0.57, 0.18)
INDIGO = (0.17, 0.18, 0.34)
GREEN = (0.24, 0.38, 0.22)


def tunic_paint(u, v, x, y):
    c = IVORY
    if (x + 2 * y) % 5 == 0:
        c = tuple(ch * 0.965 for ch in c)
    # Hem border (v 0.0-0.12): the widest band, layered stripes with a row
    # of stepped lozenges.
    if v < 0.12:
        c = CRIMSON
        cx = (u * 24) % 1.0 - 0.5
        cy = (v - 0.06) / 0.04
        ring = abs(cx) * 2 + abs(cy)
        if ring < 0.9:
            c = OCHRE
        if ring < 0.55:
            c = GREEN
        if ring < 0.25:
            c = IVORY
        if v < 0.012 or 0.105 < v:
            c = INDIGO
    elif v < 0.135:
        c = OCHRE if int(u * 96) % 2 else CRIMSON
    # Cuff band (sleeves map to v 0.40-0.64; their cuffs at v near 0.40).
    if 0.4 <= v < 0.43:
        c = CRIMSON if int(u * 48) % 3 else OCHRE
    # Neckline: a narrow diamond chain (v near 1).
    if v > 0.955:
        cx = (u * 48) % 1.0 - 0.5
        cy = (v - 0.975) / 0.018
        c = OCHRE if abs(cx) * 2 + abs(cy) < 0.8 else CRIMSON
    return c


def sash_paint(u, v, x, y):
    # Crimson with an ochre diamond chain and indigo edges.
    c = CRIMSON
    vv = (v % 0.5) / 0.5
    if vv < 0.08 or vv > 0.92:
        c = INDIGO
    cx = (u * 10) % 1.0 - 0.5
    cy = (vv - 0.5) / 0.32
    if abs(cx) * 2 + abs(cy) < 0.7:
        c = OCHRE
    if abs(cx) * 2 + abs(cy) < 0.3:
        c = CRIMSON
    if (x + y) % 4 == 0:
        c = tuple(ch * 0.95 for ch in c)
    return c


def material(name, image, rough=0.92):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = image
    m.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = rough
    return m


def export(obj, path):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    obj.parent.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_skins=True,
                              export_animations=False, export_image_format="JPEG", export_jpeg_quality=88, export_def_bones=False)
    print("Wrote", path, os.path.getsize(path), "bytes")


def main():
    armature, body, worn = setup()
    tunic, hip_z, hem_z = build_tunic(armature, body, worn)
    sash = build_sash(armature, tunic)
    skin(armature, body, tunic, hip_z, hem_z)
    skin(armature, body, sash)
    tunic.data.materials.append(material("highland_tunic", woven("highland_tunic_weave", 1024, 512, tunic_paint)))
    sash.data.materials.append(material("highland_sash", woven("highland_sash_weave", 256, 128, sash_paint), 0.85))
    for o in (tunic, sash):
        o.data.calc_loop_triangles()
        print(o.name, "triangles:", len(o.data.loop_triangles))
    for o in list(bpy.context.scene.objects):
        if o.type == "MESH" and o not in (tunic, sash):
            bpy.data.objects.remove(o)
    os.makedirs(OUT, exist_ok=True)
    export(tunic, os.path.join(OUT, f"highland_tunic_{BODY}.glb"))
    export(sash, os.path.join(OUT, f"highland_sash_{BODY}.glb"))


main()
