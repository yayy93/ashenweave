"""The hyena: a rigged, animated enemy model built procedurally in Blender.

Run headless:
    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
        --python tools/blender/hyena.py

Writes apps/client-babylon/public/assets/ashenweave/creatures/hyena.glb.

- Body: a skin-modifier mesh grown from an anatomical skeleton (sloping back,
  high shoulders, heavy neck and head, short tail), subdivided once; round
  ears and a crest mane added as separate pieces.
- Coat: painted as vertex colours (tawny ground, dark spots, dark muzzle
  and lower legs, paler belly), then baked to a small texture.
- Rig: one armature following the same skeleton, weights from Blender's
  automatic (heat) weighting.
- Animations (glTF animations by name): Idle, Walk, Run, Bite, Hurt, Death.
  Walk is authored for about 1.1 m/s and Run for about 3 m/s, matching the
  server's wander and chase speeds (shared/combat.ts).

Axes: X right, Y forward (head toward +Y), Z up; feet on Z = 0. Metres.
Everything here is original: no third-party meshes or textures.
"""

import bmesh
import bpy
import math
import os
import random
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "apps/client-babylon/public/assets/ashenweave/creatures/hyena.glb")
FPS = 30
rng = random.Random(4242)

# Skeleton joints: name -> (position, skin radius x, skin radius z).
J = {
    "tail_tip": ((0, -0.82, 0.4), 0.035, 0.035),
    "tail_base": ((0, -0.58, 0.6), 0.055, 0.055),
    "hip": ((0, -0.44, 0.6), 0.16, 0.15),
    "mid": ((0, -0.1, 0.66), 0.17, 0.18),
    "chest": ((0, 0.22, 0.76), 0.19, 0.25),
    "withers": ((0, 0.3, 0.9), 0.13, 0.1),
    "neck": ((0, 0.42, 0.83), 0.12, 0.13),
    "head": ((0, 0.57, 0.85), 0.145, 0.135),
    "jaw": ((0, 0.6, 0.74), 0.09, 0.07),
    "snout": ((0, 0.71, 0.79), 0.08, 0.075),
    "nose": ((0, 0.78, 0.77), 0.052, 0.048),
}
for side, x in (("L", 0.12), ("R", -0.12)):
    J.update({
        f"fshoulder_{side}": ((x, 0.26, 0.6), 0.09, 0.1),
        f"felbow_{side}": ((x * 1.05, 0.25, 0.36), 0.06, 0.06),
        f"fwrist_{side}": ((x * 1.05, 0.28, 0.1), 0.04, 0.04),
        f"fpaw_{side}": ((x * 1.05, 0.33, 0.025), 0.045, 0.028),
        f"hhip_{side}": ((x * 0.95, -0.44, 0.48), 0.1, 0.11),
        f"hknee_{side}": ((x, -0.34, 0.31), 0.065, 0.065),
        f"hhock_{side}": ((x, -0.47, 0.14), 0.04, 0.04),
        f"hpaw_{side}": ((x, -0.42, 0.025), 0.045, 0.028),
    })

EDGES = [("tail_tip", "tail_base"), ("tail_base", "hip"), ("hip", "mid"), ("mid", "chest"), ("chest", "withers"), ("chest", "neck"), ("neck", "head"), ("head", "jaw"), ("head", "snout"), ("snout", "nose")]
for s in ("L", "R"):
    EDGES += [("chest", f"fshoulder_{s}"), (f"fshoulder_{s}", f"felbow_{s}"), (f"felbow_{s}", f"fwrist_{s}"), (f"fwrist_{s}", f"fpaw_{s}"),
              ("hip", f"hhip_{s}"), (f"hhip_{s}", f"hknee_{s}"), (f"hknee_{s}", f"hhock_{s}"), (f"hhock_{s}", f"hpaw_{s}")]

# Bones: name -> (head joint, tail joint, parent).
BONES = {
    "root": ("hip", "mid", None),
    "spine": ("mid", "chest", "root"),
    "neck": ("chest", "neck", "spine"),
    "head": ("neck", "head", "neck"),
    "muzzle": ("head", "snout", "head"),
    "tail1": ("hip", "tail_base", "root"),
    "tail2": ("tail_base", "tail_tip", "tail1"),
}
for s in ("L", "R"):
    BONES.update({
        f"fupper_{s}": (f"fshoulder_{s}", f"felbow_{s}", "spine"),
        f"flower_{s}": (f"felbow_{s}", f"fwrist_{s}", f"fupper_{s}"),
        f"ffoot_{s}": (f"fwrist_{s}", f"fpaw_{s}", f"flower_{s}"),
        f"hupper_{s}": (f"hhip_{s}", f"hknee_{s}", "root"),
        f"hlower_{s}": (f"hknee_{s}", f"hhock_{s}", f"hupper_{s}"),
        f"hfoot_{s}": (f"hhock_{s}", f"hpaw_{s}", f"hlower_{s}"),
    })


# The body's masses: (centre, radii x/y/z, pitch in radians), fused by a
# voxel remesh into one surface. Hyena anatomy: a heavy skull and short
# muzzle, thick neck, high shoulders sloping to low haunches.
MASSES = [
    ((0, 0.56, 0.865), (0.115, 0.14, 0.1), -0.1),     # skull
    ((0.065, 0.58, 0.83), (0.065, 0.07, 0.07), 0.0),  # cheeks
    ((-0.065, 0.58, 0.83), (0.065, 0.07, 0.07), 0.0),
    ((0, 0.7, 0.805), (0.065, 0.125, 0.06), -0.28),   # muzzle
    ((0, 0.78, 0.78), (0.046, 0.045, 0.043), 0.0),    # nose
    ((0, 0.63, 0.755), (0.07, 0.1, 0.045), 0.15),     # jaw
    ((0, 0.43, 0.84), (0.115, 0.13, 0.14), 0.55),     # neck
    ((0, 0.27, 0.85), (0.14, 0.17, 0.14), 0.0),       # withers
    ((0, 0.23, 0.72), (0.165, 0.18, 0.2), 0.0),       # chest
    ((0, 0.0, 0.69), (0.155, 0.24, 0.165), -0.1),     # ribs
    ((0, -0.24, 0.65), (0.13, 0.19, 0.12), -0.1),     # loins
    ((0, -0.41, 0.61), (0.145, 0.13, 0.13), 0.0),     # haunches
    ((0.105, -0.42, 0.49), (0.065, 0.1, 0.13), 0.3),  # thighs
    ((-0.105, -0.42, 0.49), (0.065, 0.1, 0.13), 0.3),
    ((0.12, 0.27, 0.5), (0.065, 0.08, 0.14), -0.15),  # upper forelegs
    ((-0.12, 0.27, 0.5), (0.065, 0.08, 0.14), -0.15),
]
# Limb segments: (joint, joint, radius at first, radius at second).
LIMBS = [("tail_base", "tail_tip", 0.045, 0.06)]
for side in ("L", "R"):
    LIMBS += [(f"fshoulder_{side}", f"felbow_{side}", 0.06, 0.05), (f"felbow_{side}", f"fwrist_{side}", 0.045, 0.032), (f"fwrist_{side}", f"fpaw_{side}", 0.032, 0.04),
              (f"hhip_{side}", f"hknee_{side}", 0.075, 0.055), (f"hknee_{side}", f"hhock_{side}", 0.045, 0.032), (f"hhock_{side}", f"hpaw_{side}", 0.032, 0.04)]


def ellipsoid(bm, centre, radii, pitch):
    sphere = bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=14, radius=1.0)
    c, s = math.cos(pitch), math.sin(pitch)
    for v in sphere["verts"]:
        x, y, z = v.co.x * radii[0], v.co.y * radii[1], v.co.z * radii[2]
        y, z = y * c - z * s, y * s + z * c
        v.co = Vector((x, y, z)) + Vector(centre)


def capsule(bm, a, b, ra, rb):
    a, b = Vector(a), Vector(b)
    axis = b - a
    steps = 6
    for i in range(steps + 1):
        t = i / steps
        r = ra + (rb - ra) * t
        sphere = bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=r)
        for v in sphere["verts"]:
            v.co += a + axis * t


def body_mesh():
    bm = bmesh.new()
    for centre, radii, pitch in MASSES:
        ellipsoid(bm, centre, radii, pitch)
    for a, b, ra, rb in LIMBS:
        capsule(bm, J[a][0], J[b][0], ra, rb)
    # Paws.
    for side in ("L", "R"):
        for paw in (f"fpaw_{side}", f"hpaw_{side}"):
            x, y, z = J[paw][0]
            ellipsoid(bm, (x, y + 0.02, 0.03), (0.045, 0.065, 0.03), 0.0)
    mesh = bpy.data.meshes.new("hyena_body")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("hyena", mesh)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    # Fuse into one closed surface, soften, then reduce to the budget.
    remesh = obj.modifiers.new("remesh", "REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = 0.012
    smooth = obj.modifiers.new("smooth", "SMOOTH")
    smooth.factor = 0.8
    smooth.iterations = 14
    decimate = obj.modifiers.new("decimate", "DECIMATE")
    decimate.ratio = 0.1
    for m in ("remesh", "smooth", "decimate"):
        bpy.ops.object.modifier_apply(modifier=m)
    # Aim for about 6,000 triangles.
    mesh.calc_loop_triangles()
    tris = len(mesh.loop_triangles)
    if tris > 6500:
        d = obj.modifiers.new("decimate2", "DECIMATE")
        d.ratio = 6000 / tris
        bpy.ops.object.modifier_apply(modifier="decimate2")
    for poly in mesh.polygons:
        poly.use_smooth = True
    return obj


def add_piece(target, verts, faces):
    """Joins extra geometry (ears, mane) into the body mesh."""
    bm = bmesh.new()
    bm.from_mesh(target.data)
    new = [bm.verts.new(v) for v in verts]
    for f in faces:
        bm.faces.new([new[i] for i in f])
    bm.to_mesh(target.data)
    bm.free()


def ears(obj):
    """Round, upright ears (a hyena's are rounded, not pointed): thin
    half-discs on top of the skull, tilted slightly outward."""
    for side in (1, -1):
        base = Vector((side * 0.068, 0.545, 0.955))
        front, back = [], []
        n = 9
        for i in range(n):
            a = math.pi * i / (n - 1)
            x = math.cos(a) * 0.05
            z = math.sin(a) * 0.085
            p = base + Vector((x + side * z * 0.35, 0, z))
            front.append(tuple(p + Vector((0, 0.012, 0))))
            back.append(tuple(p - Vector((0, 0.012, 0))))
        verts = front + back + [tuple(base + Vector((0, 0.012, 0))), tuple(base - Vector((0, 0.012, 0)))]
        cf, cb = 2 * n, 2 * n + 1
        faces = [(cf, i + 1, i) for i in range(n - 1)] + [(cb, n + i, n + i + 1) for i in range(n - 1)]
        faces += [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)]
        add_piece(obj, verts, faces)


def coat_colours(obj):
    mesh = obj.data
    layer = mesh.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    # Spot centres on the coat's surface (flanks, haunches, upper legs).
    body = [v.co.copy() for v in mesh.vertices if -0.62 < v.co.y < 0.38 and 0.3 < v.co.z < 0.9 and abs(v.co.x) > 0.06]
    spots = [rng.choice(body) for _ in range(70)]
    ground = Vector((0.68, 0.53, 0.31))
    belly = Vector((0.78, 0.66, 0.48))
    dark = Vector((0.13, 0.09, 0.06))
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            p = mesh.vertices[mesh.loops[li].vertex_index].co
            c = ground.copy()
            # Paler belly and throat.
            if p.z < 0.62 and abs(p.y) < 0.4 and abs(p.x) < 0.12:
                c = c.lerp(belly, 0.6)
            # Spots on the flanks, haunches and upper legs.
            if -0.65 < p.y < 0.5 and p.z > 0.25:
                d = min((p - s).length for s in spots)
                if d < 0.05:
                    c = c.lerp(dark, 0.88)
                elif d < 0.066:
                    c = c.lerp(dark, 0.45)
            # Dark muzzle, ears, crest, lower legs and tail tip.
            if p.y > 0.7 or (p.z > 0.95 and p.y > 0.5) or p.z < 0.14 or p.y < -0.72:
                c = c.lerp(dark, 0.8)
            # The dark crest of a short mane along the neck and back.
            if abs(p.x) < 0.035 and p.z > 0.78 and -0.2 < p.y < 0.5:
                c = c.lerp(dark, 0.75)
            # (Colours above are display/sRGB values; the attribute API wants linear.)
            layer.data[li].color = (c.x ** 2.2, c.y ** 2.2, c.z ** 2.2, 1.0)
    mat = bpy.data.materials.new("hyena_coat")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    attr = nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Col"
    mat.node_tree.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.9
    mesh.materials.append(mat)


def bake_coat(obj, size=512):
    """Bakes the vertex-colour coat into a texture (UVs from a smart
    projection), so the exported material is an ordinary textured one."""
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")
    image = bpy.data.images.new("hyena_coat", size, size)
    mat = obj.data.materials[0]
    nodes = mat.node_tree.nodes
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = image
    nodes.active = tex
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 1
    scene.cycles.device = "CPU"
    scene.render.bake.use_pass_direct = False
    scene.render.bake.use_pass_indirect = False
    scene.render.bake.use_pass_color = True
    scene.render.bake.margin = 4
    bpy.ops.object.bake(type="DIFFUSE")
    # Swap the vertex colours for the baked texture.
    bsdf = nodes.get("Principled BSDF")
    for link in list(bsdf.inputs["Base Color"].links):
        mat.node_tree.links.remove(link)
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    image.pack()
    obj.data.color_attributes.remove(obj.data.color_attributes["Col"])


def armature():
    data = bpy.data.armatures.new("hyena_rig")
    rig = bpy.data.objects.new("hyena_rig", data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (a, b, parent) in BONES.items():
        bone = data.edit_bones.new(name)
        bone.head = J[a][0]
        bone.tail = J[b][0]
        if parent:
            bone.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    return rig


def bind(body, rig):
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")


def keys(rig, action_name, length, pose):
    """Keys `pose(bone_name, t) -> (x, y, z) Euler radians` for t in [0, 1)
    over `length` seconds, as an action."""
    action = bpy.data.actions.new(action_name)
    rig.animation_data_create()
    rig.animation_data.action = action
    frames = max(2, round(length * FPS))
    for pb in rig.pose.bones:
        pb.rotation_mode = "XYZ"
    for f in range(frames + 1):
        t = f / frames
        for pb in rig.pose.bones:
            rot = pose(pb.name, t)
            pb.rotation_euler = rot
            pb.keyframe_insert("rotation_euler", frame=f + 1)
            if pb.name == "root":
                pb.location = pose_location(action_name, t)
                pb.keyframe_insert("location", frame=f + 1)
    track = rig.animation_data.nla_tracks.new()
    track.name = action_name
    track.strips.new(action_name, 1, action)
    rig.animation_data.action = None
    return action


LOCATIONS = {}


def pose_location(name, t):
    fn = LOCATIONS.get(name)
    return fn(t) if fn else (0, 0, 0)


def leg_phase(name):
    # Diagonal pairs move together at a walk; at a run, front and hind pairs.
    return {"fupper_L": 0.0, "hupper_R": 0.0, "fupper_R": 0.5, "hupper_L": 0.5}.get(name.replace("lower", "upper").replace("foot", "upper"))


def gait(swing, lift, spine_flex, bob, run=False):
    def pose(name, t):
        s = lambda ph: math.sin(2 * math.pi * (t + ph))
        if name.startswith(("fupper", "hupper", "flower", "hlower", "ffoot", "hfoot")):
            ph = leg_phase(name)
            if run:
                ph = 0.0 if name.startswith("f") else 0.35
                ph += 0.06 if name.endswith("_R") else 0.0
            if name.startswith(("fupper", "hupper")):
                return (s(ph) * swing, 0, 0)
            if name.startswith("flower"):
                return (-max(0.0, s(ph + 0.25)) * lift, 0, 0)
            if name.startswith("hlower"):
                return (max(0.0, s(ph + 0.25)) * lift, 0, 0)
            return (s(ph + 0.1) * swing * 0.4, 0, 0)
        if name == "spine":
            return (s(0.25) * spine_flex, 0, 0)
        if name == "neck":
            return (s(0.5) * 0.06 + 0.05, 0, 0)
        if name == "head":
            return (-s(0.5) * 0.05, 0, 0)
        if name in ("tail1", "tail2"):
            return (0.25 + s(0.0) * 0.12, s(0.3) * 0.2, 0)
        return (0, 0, 0)
    return pose


def idle(name, t):
    s = math.sin(2 * math.pi * t)
    if name == "spine":
        return (s * 0.02, 0, 0)
    if name == "neck":
        return (0.1 + s * 0.04, math.sin(2 * math.pi * t * 2) * 0.06, 0)
    if name == "head":
        return (math.sin(2 * math.pi * (t + 0.3)) * 0.05, 0, 0)
    if name in ("tail1", "tail2"):
        return (0.35, math.sin(2 * math.pi * t * 2) * 0.15, 0)
    return (0, 0, 0)


def bite(name, t):
    # Crouch, lunge forward with the head low, snap, recover.
    lunge = math.sin(math.pi * min(1.0, t / 0.55)) if t < 0.55 else 0.0
    if name == "neck":
        return (-0.5 * lunge + 0.05, 0, 0)
    if name == "head":
        return (0.35 * lunge, 0, 0)
    if name == "muzzle":
        return (0.15 * lunge, 0, 0)
    if name.startswith("hupper"):
        return (-0.25 * lunge, 0, 0)
    if name.startswith("fupper"):
        return (0.3 * lunge, 0, 0)
    if name in ("tail1", "tail2"):
        return (0.6 * lunge, 0, 0)
    return (0, 0, 0)


def hurt(name, t):
    k = math.sin(math.pi * t)
    if name == "spine":
        return (-0.15 * k, 0, 0.1 * k)
    if name == "neck":
        return (0.35 * k, 0.2 * k, 0)
    return (0, 0, 0)


def death(name, t):
    k = min(1.0, t / 0.7)
    e = 1 - (1 - k) ** 3
    if name == "root":
        return (0, e * 1.45, 0)  # falls onto its side
    if name.startswith(("fupper", "hupper")):
        return (e * (0.4 if name.startswith("f") else -0.3), 0, 0)
    if name.startswith(("flower", "hlower")):
        return (e * (-0.5 if name.startswith("f") else 0.5), 0, 0)
    if name == "neck":
        return (e * 0.3, 0, 0)
    if name in ("tail1", "tail2"):
        return (-0.2 * e, 0, 0)
    return (0, 0, 0)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    body = body_mesh()
    ears(body)
    coat_colours(body)
    bake_coat(body)
    rig = armature()
    bind(body, rig)

    LOCATIONS["Walk"] = lambda t: (0, 0, 0.012 * math.sin(4 * math.pi * t))
    LOCATIONS["Run"] = lambda t: (0, 0, 0.05 * math.sin(2 * math.pi * t))
    LOCATIONS["Death"] = lambda t: (0, 0, -0.38 * (1 - (1 - min(1.0, t / 0.7)) ** 3))
    LOCATIONS["Bite"] = lambda t: (0, 0.12 * math.sin(math.pi * min(1.0, t / 0.55)) if t < 0.55 else 0, 0)
    keys(rig, "Idle", 2.4, idle)
    keys(rig, "Walk", 1.0, gait(swing=0.38, lift=0.6, spine_flex=0.03, bob=0.012))
    keys(rig, "Run", 0.55, gait(swing=0.75, lift=1.0, spine_flex=0.12, bob=0.05, run=True))
    keys(rig, "Bite", 0.8, bite)
    keys(rig, "Hurt", 0.35, hurt)
    keys(rig, "Death", 1.2, death)

    body.data.calc_loop_triangles()
    print("Triangles:", len(body.data.loop_triangles), "vertices:", len(body.data.vertices))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT, export_format="GLB", export_yup=True, export_apply=False,
        export_animations=True, export_animation_mode="NLA_TRACKS", export_force_sampling=True,
        export_skins=True, export_def_bones=True, export_image_format="JPEG", export_jpeg_quality=88,
    )
    print("Wrote", OUT, os.path.getsize(OUT), "bytes")


main()
