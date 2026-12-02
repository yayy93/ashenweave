"""A modular costume part for the existing character skeleton: the Highland
shoulder wrap (docs/art/HIGHLAND_COSTUME_DESIGN.md, part W1).

Run headless:
    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
        --python tools/blender/highland_wrap.py -- male|female

Imports the CC0 base body (Quaternius Universal Base Characters) for its
armature and surface, builds the wrap as a shell fitted to the body (rays
from the torso's axis find the skin; the cloth sits a few centimetres out),
transfers the body's skin weights onto it, and exports it skinned to the
same 65-joint skeleton:
    apps/client-babylon/public/assets/ashenweave/characters/highland_wrap_<body>.glb

The game binds it to a character exactly like the CC0 outfit parts.
The woven border is an original pattern (stepped lozenges and chevrons in
crimson, ochre and indigo on undyed cotton; no cross-shaped units).
"""

import bmesh
import bpy
import math
import os
import sys
from mathutils import Vector
from mathutils.bvhtree import BVHTree

BODY = (sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "male").lower()
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SOURCE = os.path.join(ROOT, f"apps/client-babylon/public/assets/third-party/quaternius/characters/Superhero_{BODY.capitalize()}_FullBody.gltf")
OUT = os.path.join(ROOT, f"apps/client-babylon/public/assets/ashenweave/characters/highland_wrap_{BODY}.glb")

OFFSET = 0.028          # cloth thickness away from the skin (m)
RINGS = 18              # rows from hem to neckline
SEGMENTS = 64           # columns round the body


def import_body():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SOURCE)
    armature = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    body = max((o for o in bpy.context.scene.objects if o.type == "MESH"), key=lambda o: len(o.data.vertices))
    for o in list(bpy.context.scene.objects):
        if o not in (armature, body):
            bpy.data.objects.remove(o)
    return armature, body


def bone_head(armature, name):
    return armature.matrix_world @ armature.data.bones[name].head_local


def build_wrap(armature, body):
    """The wrap: from the neckline over the shoulders (covering the top of
    the upper arm) down to just below the waist, front and back, open at
    the sides under the arms."""
    deps = bpy.context.evaluated_depsgraph_get()
    bvh = BVHTree.FromObject(body, deps)
    neck = bone_head(armature, "neck_01")
    pelvis = bone_head(armature, "pelvis")
    shoulder_l = bone_head(armature, "upperarm_l")
    top_z = neck.z - 0.02
    hem_z = pelvis.z + 0.02
    shoulder_x = abs(shoulder_l.x) + 0.1   # just past the shoulder joint

    verts, faces, uvs_by_vert = [], [], []
    for k in range(RINGS + 1):
        t = k / RINGS                       # 0 = hem, 1 = neckline
        z = hem_z + (top_z - hem_z) * t
        row = []
        for i in range(SEGMENTS):
            a = 2 * math.pi * i / SEGMENTS
            d = Vector((math.cos(a), math.sin(a), 0))
            # Near the top the wrap rides up over the shoulders: aim the rays
            # slightly downward so they meet the top of the shoulder.
            origin = Vector((0, neck.y * 0.6, z + (0.12 if t > 0.75 else 0)))
            direction = (d + Vector((0, 0, -0.35 if t > 0.75 else 0))).normalized()
            hit, normal, _, _ = bvh.ray_cast(origin, direction, 1.0)
            # Limit the reach sideways (in T-pose the arms stick out).
            if hit is None or abs(hit.x) > shoulder_x:
                scale = shoulder_x / max(1e-4, abs(d.x)) if abs(d.x) > 1e-3 else 0.2
                hit = origin + direction * min(scale, 0.3)
                normal = d
            # Drape: below the chest the cloth hangs straight, not clinging.
            p = hit + normal.normalized() * OFFSET
            if t < 0.55:
                p.x *= 1.0 + (0.55 - t) * 0.12
                p.y *= 1.0 + (0.55 - t) * 0.12
            row.append(len(verts))
            verts.append(p)
            uvs_by_vert.append((i / SEGMENTS * 4.0, t))
        verts_row = row
        if k > 0:
            prev = [r for r in range(len(verts) - 2 * SEGMENTS, len(verts) - SEGMENTS)]
            for i in range(SEGMENTS):
                j = (i + 1) % SEGMENTS
                # Open sides below the armpits: skip the columns facing ±X in
                # the lower two-thirds.
                side = abs(math.cos(2 * math.pi * (i + 0.5) / SEGMENTS))
                if t <= 0.7 and side > 0.82:
                    continue
                faces.append((prev[i], prev[j], verts_row[j], verts_row[i]))

    mesh = bpy.data.meshes.new("highland_wrap")
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    uv = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            u, v = uvs_by_vert[vi]
            # Close the seam: the last column wraps to u = 4.
            uv.data[li].uv = (u, v)
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj = bpy.data.objects.new("highland_wrap", mesh)
    bpy.context.scene.collection.objects.link(obj)
    # Thickness, so the edges read as cloth.
    solid = obj.modifiers.new("solid", "SOLIDIFY")
    solid.thickness = 0.008
    solid.offset = 1
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier="solid")
    return obj


def skin_to(armature, body, wrap):
    """Copies the body's bone weights onto the wrap (nearest surface,
    interpolated), then parents it to the armature."""
    for g in body.vertex_groups:
        wrap.vertex_groups.new(name=g.name)
    transfer = wrap.modifiers.new("weights", "DATA_TRANSFER")
    transfer.object = body
    transfer.use_vert_data = True
    transfer.data_types_verts = {"VGROUP_WEIGHTS"}
    transfer.vert_mapping = "POLYINTERP_NEAREST"
    transfer.layers_vgroup_select_src = "ALL"
    transfer.layers_vgroup_select_dst = "NAME"
    bpy.context.view_layer.objects.active = wrap
    bpy.ops.object.modifier_apply(modifier="weights")
    # Keep the four strongest influences per vertex (WebGPU budget).
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    wrap.parent = armature
    mod = wrap.modifiers.new("Armature", "ARMATURE")
    mod.object = armature


def woven_material():
    """Undyed cotton with an original woven border at the hem and a narrow
    band at the neckline (v = 0 hem, v = 1 neckline)."""
    w, h = 512, 256
    img = bpy.data.images.new("highland_wrap_weave", w, h)
    ivory = (0.91, 0.86, 0.76)
    crimson = (0.56, 0.12, 0.11)
    ochre = (0.78, 0.56, 0.18)
    indigo = (0.17, 0.18, 0.33)
    px = [0.0] * (w * h * 4)
    for y in range(h):
        v = y / h
        for x in range(w):
            u = x / w
            c = ivory
            # Fine weave texture.
            if (x + y) % 3 == 0:
                c = tuple(ch * 0.96 for ch in c)
            # Hem border (v 0.02-0.2): crimson band with stepped lozenges in
            # ochre, edged with indigo lines.
            if 0.02 < v < 0.2:
                c = crimson
                cx = (u * 16) % 1.0 - 0.5
                cy = (v - 0.11) / 0.07
                if abs(cx) * 2 + abs(cy) < 0.75:
                    c = ochre
                if abs(cx) * 2 + abs(cy) < 0.35:
                    c = indigo
            if 0.2 <= v < 0.225 or 0.0 <= v < 0.02:
                c = indigo
            # A chevron line above the border.
            if 0.25 < v < 0.29:
                ch = abs(((u * 32) % 1.0) - 0.5) * 0.08
                if abs(v - 0.27 - ch + 0.02) < 0.008:
                    c = crimson
            # Narrow neckline band.
            if 0.93 < v < 0.97:
                c = crimson if int(u * 64) % 2 else ochre
            i = (y * w + x) * 4
            px[i:i + 4] = [c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2, 1.0]
    img.pixels = px
    img.pack()
    mat = bpy.data.materials.new("highland_wrap")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = img
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.95
    return mat


def main():
    armature, body = import_body()
    wrap = build_wrap(armature, body)
    skin_to(armature, body, wrap)
    wrap.data.materials.append(woven_material())
    bpy.data.objects.remove(body)
    wrap.data.calc_loop_triangles()
    print("Triangles:", len(wrap.data.loop_triangles))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT, export_format="GLB", export_yup=True, export_skins=True, export_animations=False,
        export_image_format="JPEG", export_jpeg_quality=88, export_def_bones=False,
    )
    print("Wrote", OUT, os.path.getsize(OUT), "bytes")


main()
