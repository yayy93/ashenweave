"""The Watchtower Guardian: a stone sentinel of ash-stone and thread-light,
built and animated procedurally in Blender (docs/LORE_FRACTURED_AGES.md).

Run headless:
    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
        --python tools/blender/guardian.py

Writes apps/client-babylon/public/assets/ashenweave/creatures/guardian.glb.

A construct of fitted pale ash-stone blocks: massive shoulders and forearms,
a narrow waist, a mask-like head with a single slit of thread-light, and
glowing thread-script lines along its stones. It is built from rigid parts
(as a stone thing should move), each parented to a joint empty; the
animations key the joints: Idle, Walk, Sweep, Slam, Hurt, Death (collapse).
Sweep and Slam strike at the times the server's telegraphs end (0.8 s and
1.5 s; shared/combat.ts).

Axes: X right, Y forward (faces +Y), Z up; feet on Z = 0. About 3.4 m tall.
Everything is original: geometry and patterns from code.
"""

import bmesh
import bpy
import math
import os
import random
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "apps/client-babylon/public/assets/ashenweave/creatures/guardian.glb")
FPS = 30
rng = random.Random(77)


def material(name, colour, emission=None, strength=0.0, rough=0.8):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Roughness"].default_value = rough
    if emission:
        b.inputs["Emission Color"].default_value = (*emission, 1)
        b.inputs["Emission Strength"].default_value = strength
    return m


# Created in main() (after the factory reset clears everything).
ASH = DARK = THREAD = None


def make_materials():
    global ASH, DARK, THREAD
    ASH = material("ash_stone", (0.62, 0.6, 0.56))
    DARK = material("basalt", (0.2, 0.19, 0.18))
    THREAD = material("thread_light", (0.6, 0.85, 1.0), emission=(0.55, 0.85, 1.0), strength=6.0, rough=0.3)


def block(name, size, at, parent, mat=None, bevel=0.04, jit=0.0):
    """A bevelled stone block, centred at `at` (relative to parent joint)."""
    mat = mat or ASH
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0] + rng.uniform(-jit, jit), v.co.y * size[1] + rng.uniform(-jit, jit), v.co.z * size[2] + rng.uniform(-jit, jit)))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect="EDGES")
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    obj.location = at
    for p in mesh.polygons:
        p.use_smooth = False
    return obj


def thread(name, points, parent, width=0.035):
    """A glowing line of thread-script inlaid on a stone (a thin strip)."""
    verts, faces = [], []
    for i, (a, b) in enumerate(zip(points, points[1:])):
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        side = d.cross(Vector((0, 1, 0))).normalized() * width if abs(d.y) < 0.9 else Vector((width, 0, 0))
        base = len(verts)
        verts += [a - side, a + side, b + side, b - side]
        faces.append((base, base + 1, base + 2, base + 3))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    mesh.materials.append(THREAD)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


def joint(name, at, parent=None):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.parent = parent
    e.location = at
    e.rotation_mode = "XYZ"
    return e


def build():
    root = joint("guardian", (0, 0, 0))
    hips = joint("hips", (0, 0, 1.25), root)
    chest = joint("chest", (0, 0, 0.55), hips)
    head = joint("head", (0, 0.05, 1.05), chest)
    # Legs: thick stone pillars.
    for side, x in (("L", 0.38), ("R", -0.38)):
        thigh = joint(f"thigh_{side}", (x, 0, 0), hips)
        block(f"thigh_{side}_stone", (0.36, 0.42, 0.62), (0, 0, -0.3), thigh, jit=0.02)
        shin = joint(f"shin_{side}", (0, 0, -0.62), thigh)
        block(f"shin_{side}_stone", (0.34, 0.4, 0.58), (0, 0, -0.3), shin, jit=0.02)
        block(f"foot_{side}_stone", (0.46, 0.66, 0.16), (0, 0.08, -0.56), shin, DARK)
        thread(f"shin_{side}_thread", [(x * 0, -0.21, -0.1), (0, -0.21, -0.35), (0.08, -0.21, -0.48)], shin)
    # Pelvis and a narrow waist of stacked stones.
    block("pelvis_stone", (0.9, 0.5, 0.3), (0, 0, 0), hips, DARK)
    for i, w in enumerate((0.62, 0.56, 0.6)):
        block(f"waist_{i}", (w, 0.42, 0.18), (rng.uniform(-0.02, 0.02), 0, 0.2 + i * 0.17), hips, jit=0.015)
    # Chest: a massive block with shoulder masses, thread-script across it.
    block("chest_stone", (1.3, 0.7, 0.8), (0, 0, 0.35), chest, jit=0.02)
    block("chest_plate", (0.9, 0.12, 0.5), (0, 0.38, 0.4), chest, DARK)
    thread("chest_thread", [(-0.4, 0.45, 0.5), (-0.2, 0.45, 0.32), (0, 0.45, 0.5), (0.2, 0.45, 0.32), (0.4, 0.45, 0.5)], chest)
    thread("chest_thread_low", [(-0.3, 0.45, 0.24), (0.3, 0.45, 0.24)], chest)
    # Head: a heavy mask with a single slit of light.
    block("head_stone", (0.5, 0.5, 0.48), (0, 0, 0.18), head, jit=0.01)
    block("head_brow", (0.56, 0.2, 0.1), (0, 0.18, 0.34), head, DARK)
    block("eye_slit", (0.34, 0.04, 0.05), (0, 0.27, 0.22), head, THREAD, bevel=0.01)
    # Arms: shoulder, upper arm, a huge forearm-fist block.
    for side, x in (("L", 0.86), ("R", -0.86)):
        shoulder = joint(f"shoulder_{side}", (x, 0, 0.62), chest)
        block(f"shoulder_{side}_stone", (0.56, 0.62, 0.5), (0, 0, 0), shoulder, jit=0.02)
        upper = joint(f"upper_{side}", (x * 0.12, 0, -0.2), shoulder)
        block(f"upper_{side}_stone", (0.34, 0.38, 0.62), (0, 0, -0.32), upper, jit=0.02)
        fore = joint(f"fore_{side}", (0, 0, -0.66), upper)
        block(f"fore_{side}_stone", (0.5, 0.56, 0.78), (0, 0.02, -0.38), fore, jit=0.025)
        block(f"fist_{side}_band", (0.54, 0.6, 0.1), (0, 0.02, -0.15), fore, DARK)
        thread(f"fore_{side}_thread", [(0, 0.3, -0.25), (0.06, 0.3, -0.45), (-0.04, 0.3, -0.62)], fore)
    return root


def key(obj, frame, rot=None, loc=None):
    if rot is not None:
        obj.rotation_euler = rot
        obj.keyframe_insert("rotation_euler", frame=frame)
    if loc is not None:
        obj.location = loc
        obj.keyframe_insert("location", frame=frame)


def J(name):
    return bpy.data.objects[name]


REST = {}


def remember_rest():
    for o in bpy.data.objects:
        if o.type == "EMPTY":
            REST[o.name] = (tuple(o.location), (0.0, 0.0, 0.0))


def clip(name, seconds, poses):
    """poses: list of (t in [0,1], {joint: (rx, ry, rz) or ("loc", (x,y,z))})."""
    # (Each clip keys into a fresh action; earlier clips stay on NLA tracks.)
    for o in bpy.data.objects:
        if o.type == "EMPTY" and o.animation_data:
            o.animation_data.action = None
    frames = round(seconds * FPS)
    for i, (t, pose) in enumerate(poses):
        f = 1 + round(t * frames)
        for jn in REST:
            o = J(jn)
            # (A joint at rest throughout still gets a channel: an invisible
            # 0.002 rad wobble stops the exporter dropping it as static.)
            rot = pose.get(jn, (0.002 * (i % 2), 0, 0))
            loc = pose.get(jn + ".loc")
            key(o, f, rot=rot, loc=loc if loc is not None else REST[jn][0])
    # Push each joint's action to an NLA track named after the clip.
    for jn in REST:
        o = J(jn)
        ad = o.animation_data
        if not ad or not ad.action:
            continue
        action = ad.action
        action.name = f"{name}_{jn}"
        track = ad.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 1, action)
        ad.action = None


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    make_materials()
    build()
    remember_rest()
    hips0 = REST["hips"][0]

    clip("Idle", 3.0, [
        (0.0, {"chest": (0.02, 0, 0), "head": (0, 0, 0.05)}),
        (0.5, {"chest": (-0.02, 0, 0), "head": (0.04, 0, -0.08), "hips.loc": (hips0[0], hips0[1], hips0[2] - 0.03)}),
        (1.0, {"chest": (0.02, 0, 0), "head": (0, 0, 0.05)}),
    ])
    # A heavy, deliberate stride (about 1.6 m/s at 1x).
    step = lambda s: {
        "thigh_L": (0.35 * s, 0, 0), "thigh_R": (-0.35 * s, 0, 0), "shin_L": (-0.25 * max(0, -s), 0, 0), "shin_R": (-0.25 * max(0, s), 0, 0),
        "shoulder_L": (-0.25 * s, 0, 0), "shoulder_R": (0.25 * s, 0, 0), "chest": (0.06, 0, 0.06 * s),
        "hips.loc": (hips0[0], hips0[1], hips0[2] - 0.04 * abs(s)),
    }
    clip("Walk", 1.4, [(0.0, step(1)), (0.25, step(0)), (0.5, step(-1)), (0.75, step(0)), (1.0, step(1))])
    # Sweep: wind up to the right over 0.8 s, sweep through to the left.
    clip("Sweep", 1.6, [
        (0.0, {}),
        (0.45, {"chest": (0, 0, -0.7), "shoulder_R": (-0.4, 0, -1.1), "upper_R": (0, 0, -0.3), "shoulder_L": (0.2, 0, 0.3)}),
        (0.5, {"chest": (0, 0, 0.6), "shoulder_R": (-1.3, 0, 0.6), "upper_R": (0, 0, 0.2), "shoulder_L": (0.3, 0, 0.2)}),
        (0.62, {"chest": (0, 0, 0.75), "shoulder_R": (-1.4, 0, 0.9), "upper_R": (0, 0, 0.3)}),
        (1.0, {}),
    ])
    # Slam: both fists raised high (1.5 s wind-up), brought down.
    raised = {"shoulder_L": (-2.6, 0, -0.2), "shoulder_R": (-2.6, 0, 0.2), "fore_L": (-0.5, 0, 0), "fore_R": (-0.5, 0, 0), "chest": (-0.25, 0, 0), "head": (-0.2, 0, 0)}
    down = {"shoulder_L": (-0.9, 0, -0.1), "shoulder_R": (-0.9, 0, 0.1), "fore_L": (-0.2, 0, 0), "fore_R": (-0.2, 0, 0), "chest": (0.55, 0, 0),
            "hips.loc": (hips0[0], hips0[1], hips0[2] - 0.28), "thigh_L": (0.5, 0, 0), "thigh_R": (0.5, 0, 0), "shin_L": (-0.7, 0, 0), "shin_R": (-0.7, 0, 0)}
    clip("Slam", 2.2, [(0.0, {}), (0.6, raised), (0.66, raised), (0.7, down), (0.8, down), (1.0, {})])
    clip("Hurt", 0.5, [(0.0, {}), (0.35, {"chest": (-0.2, 0, 0.12), "head": (-0.25, 0, 0)}), (1.0, {})])
    # Death: the light goes out of it and it sinks to its knees, then forward.
    kneel = {"hips.loc": (hips0[0], hips0[1], hips0[2] - 0.65), "thigh_L": (1.3, 0, 0), "thigh_R": (1.3, 0, 0), "shin_L": (-1.6, 0, 0), "shin_R": (-1.6, 0, 0),
             "shoulder_L": (0.3, 0, 0.2), "shoulder_R": (0.3, 0, -0.2), "chest": (0.3, 0, 0), "head": (0.4, 0, 0)}
    fallen = dict(kneel, **{"chest": (1.1, 0, 0), "head": (0.5, 0, 0), "hips.loc": (hips0[0], hips0[1] + 0.2, hips0[2] - 0.75)})
    clip("Death", 2.4, [(0.0, {}), (0.45, kneel), (0.55, kneel), (1.0, fallen)])

    tris = 0
    for o in bpy.data.objects:
        if o.type == "MESH":
            o.data.calc_loop_triangles()
            tris += len(o.data.loop_triangles)
    print("Triangles:", tris)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT, export_format="GLB", export_yup=True, export_animations=True, export_animation_mode="NLA_TRACKS",
        export_force_sampling=True, export_image_format="NONE",
        # Keep every joint keyed in every clip, so blending between clips
        # never leaves a limb stuck in the previous pose.
        export_optimize_animation_size=False,
    )
    print("Wrote", OUT, os.path.getsize(OUT), "bytes")


main()
