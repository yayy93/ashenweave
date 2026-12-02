#!/usr/bin/env python3
"""Bootstrap for the rest of the first region and the travel test maps.
After this, edit the maps in Tiled.

Writes (never touching any other map):
  public/assets/maps/highland-kingdoms/highland-wilderness.tmj   south of the village
  public/assets/maps/highland-kingdoms/watchtower-dungeon.tmj    beneath the watchtower
  public/assets/maps/test-grounds/travel-test-west.tmj           travel tests
  public/assets/maps/test-grounds/travel-test-east.tmj

Placeholder layouts with the placeholder tilesets, like the starter maps.
Refuses to overwrite existing maps (hand edits would be lost) unless --force.

Usage: python3 tools/maps/build_region_maps.py [--force]
"""

import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_starter_maps import COBBLE, EARTH, ROCK, ROOT, MapBuilder, dist_to_path, extra_gid  # noqa: E402


# ---------------------------------------------------------- highland wilderness

def build_wilderness(path):
    rnd = random.Random(4100)
    W, H = 48, 40
    m = MapBuilder("highland-wilderness", W, H, "Highland Wilderness",
                   [{"name": "region", "type": "string", "value": "highland-kingdoms"}])
    wobble = lambda x, y, f=0.35: math.sin(x * f) * 1.2 + math.cos(y * f * 1.3 + x * 0.2) * 0.8

    # The southern road arrives from the village at the top and winds east
    # to the closed lowland road; side tracks lead to a shepherds' camp and
    # to a ring of ash stones.
    main_road = [(22, 0), (21.5, 5), (19, 10), (18.5, 15), (21, 20), (26, 23.5), (32, 25.5), (39, 26.5), (48, 27.5)]
    camp_track = [(19, 13), (14, 16), (9, 19.5)]
    stones_track = [(26, 23.5), (29, 18), (33, 14.5)]
    hollow_track = [(32, 25.5), (34, 30), (36, 33)]
    roads = [main_road, camp_track, stones_track, hollow_track]

    m.paint_corners(ROCK, lambda x, y: math.hypot(x - 39, y - 34) < 7 + wobble(x, y) or (x > 31 and y < 7 + wobble(x, y, 0.5)))
    m.paint_corners(EARTH, lambda x, y: dist_to_path(x, y, main_road) < 1.1 or dist_to_path(x, y, camp_track) < 0.75
                    or dist_to_path(x, y, stones_track) < 0.7 or dist_to_path(x, y, hollow_track) < 0.6)
    m.paint_corners(EARTH, lambda x, y: math.hypot(x - 8.5, y - 21) < 2.6)  # trodden ground at the camp

    # The lowland road is closed by a rockfall at the east edge.
    for y in range(24, 32):
        for x in (46, 47):
            m.collision_tiles.add((x, y))
    for (x, y) in [(45.6, 26.2), (45.0, 28.4), (46.0, 29.6), (44.8, 27.2)]:
        m.prop("rock-large", x, y)
    m.prop("signpost", 42.6, 25.4, destination="Lowland Road (closed)")
    m.prop("signpost", 23.4, 3.6, destination="Highland Village")

    # Shepherds' camp (future NPCs).
    m.prop("gathering-fire", 8.5, 21)
    m.prop("log-bench", 7, 22.4)
    m.prop("log-bench", 10, 22.4)
    m.prop("cart", 5.6, 19.6)
    m.prop("clay-pots", 11.2, 19.8)
    m.prop("teff-stack", 6.2, 23.8)
    for x in range(3, 8):
        m.prop("fence-horizontal", x + 0.5, 25.6)

    # A ring of ash stones: the older civilisation, out in the wild.
    for (x, y) in [(32, 13), (35.2, 13.4), (36, 16), (31.4, 16.2)]:
        m.prop("stele", x, y)
    m.prop("stele-fallen", 33.8, 17.6)
    m.prop("ruin-pillar", 30.2, 14.6)

    # Hyena hollow (future enemies): rocks around a bowl of bare ground.
    for (x, y) in [(39.5, 31.2), (41.8, 33.6), (37.0, 36.8), (41.2, 37.4)]:
        m.prop("rock-outcrop", x, y, flip=rnd.random() < 0.5)
    m.prop("tree-dead", 38.4, 33.2)
    m.prop("rock-large", 34.6, 37.6)

    # Scattered wilderness, kept off roads and the places above.
    avoid = [(8.5, 21, 4.2), (33.6, 15, 4.0), (39, 34, 4.5), (45.5, 28, 3.0), (23, 3, 2.0)]

    def clear(x, y):
        if x < 0.6 or x > 47.4 or y < 1.2 or y > 39.6:
            return False
        if any(dist_to_path(x, y, p) < 1.9 for p in roads):
            return False
        return all(math.hypot(x - ax, y - ay) > r for ax, ay, r in avoid)

    for _ in range(7000):
        x, y = rnd.uniform(0.5, 47.5), rnd.uniform(1, 39.8)
        rocky = m.corners[int(y)][int(x)] == ROCK
        forest = x < 4 or y > 36 or (x < 14 and y < 9) or (x > 42 and y > 8 and not 22 < y < 33)
        density = 0.85 if forest else 0.3 if rocky else 0.16
        if rnd.random() > density or not clear(x, y):
            continue
        if rocky:
            name = rnd.choice(["giant-lobelia", "rock-small", "rock-large", "heather-clump", "heather-clump"])
        elif forest:
            name = rnd.choice(["tree-juniper", "tree-juniper", "tree-juniper", "bush", "rock-small"])
        else:
            name = rnd.choice(["tree-acacia", "tree-acacia", "tree-juniper", "bush", "bush", "heather-clump", "rock-small", "giant-lobelia"])
        spacing = {"tree-acacia": 2.8, "tree-juniper": 1.7, "rock-large": 1.8}.get(name, 1.1)
        if not all(math.hypot(x - ax, y - ay) > max(r, spacing) for ax, ay, r in avoid):
            continue
        m.prop(name, round(x, 2), round(y, 2), flip=rnd.random() < 0.5)
        avoid.append((x, y, spacing))

    m.point("spawns", "default", 22, 3.4)
    m.point("spawns", "north-road", 22, 2.2)
    m.point("markers", "shepherd", 9.6, 21.6, "npc", role="villager")
    m.point("markers", "shepherds-camp", 8.5, 22, "gathering")
    m.point("markers", "ash-stones", 33.6, 15.2, "point-of-interest")
    m.point("markers", "hyena-hollow", 39, 34.4, "encounter")
    m.exit("north-road", 20, 0, 4, 0.9, toMap="watchtower-outskirts", toSpawn="south-road")
    m.exit("lowland-road", 46.5, 25, 1.5, 5, toMap="", toSpawn="", note="Closed by rockfall")

    def detail(x, y):
        r = rnd.random()
        if r < 0.03:
            return extra_gid("grass-flowers-yellow")
        if r < 0.09:
            return extra_gid("grass-tall")
        if r < 0.1:
            return extra_gid("grass-flowers-red")
        return None

    m.write(path, detail)


# ------------------------------------------------------------- watchtower dungeon

def build_dungeon(path):
    W, H = 24, 20
    m = MapBuilder("watchtower-dungeon", W, H, "Watchtower Dungeon",
                   [{"name": "region", "type": "string", "value": "highland-kingdoms"}])

    # Carved halls (inclusive tile ranges); everything else is solid rock.
    halls = [
        ((9, 14), (13, 18)),   # entrance hall, stairs up at the bottom
        ((11, 12), (9, 12)),   # corridor north
        ((6, 17), (2, 8)),     # pillared hall with the guardian's dais
        ((5, 5), (5, 6)), ((1, 4), (4, 7)),     # doorway, collapsed store room
        ((18, 18), (5, 6)), ((19, 22), (4, 7)),  # doorway, inscription chamber
    ]
    floor = {(x, y) for (x0, x1), (y0, y1) in halls for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)}
    # Solid rock is left undrawn: the halls are lit floor in darkness, and
    # the edge of the floor is exactly where the walls stop a player.
    m.background_color = "#0d0c0b"
    m.paint_corners(COBBLE, lambda x, y: True)
    for x in range(W):
        for y in range(H):
            if (x, y) not in floor:
                m.overrides[(x, y)] = 0
                m.collision_tiles.add((x, y))

    for (x, y) in [(8, 4.2), (8, 7.4), (16, 4.2), (16, 7.4)]:
        m.prop("ruin-pillar", x, y)
    m.prop("stele", 12, 2.9)
    m.prop("gathering-fire", 9.6, 3.6)
    m.prop("gathering-fire", 14.4, 3.6)
    m.prop("clay-pots", 1.8, 5.2)
    m.prop("clay-pots", 3.9, 7.6)
    m.prop("rock-small", 2.4, 7.7)
    m.prop("rock-small", 3.6, 4.8)
    m.prop("stele", 20.4, 5.0)
    m.prop("stele", 21.8, 5.4)
    m.prop("rock-small", 22.2, 7.6)
    m.prop("rock-small", 9.6, 13.9)
    m.prop("clay-pots", 14.3, 14.3)

    m.point("spawns", "default", 12, 16.4)
    m.point("spawns", "entrance", 12, 16.4)
    m.point("markers", "guardian-dais", 12, 4.2, "boss-arena")
    m.point("markers", "collapsed-store", 2.6, 6, "point-of-interest")
    m.point("markers", "ash-inscription", 21, 6.2, "point-of-interest")
    m.exit("stairs-up", 10.5, 18.3, 3, 0.7, toMap="watchtower-outskirts", toSpawn="watchtower-door")
    m.write(path)


# ------------------------------------------------------------------ travel tests

def build_travel_tests(west_path, east_path):
    """Two 12x6 meadows joined at their facing edges."""
    west = MapBuilder("travel-test-west", 12, 6, "Travel Test West")
    west.point("spawns", "default", 2, 3)
    west.point("spawns", "east", 9, 3)
    west.exit("to-east", 11, 0, 1, 6, toMap="travel-test-east", toSpawn="west")
    west.write(west_path)

    east = MapBuilder("travel-test-east", 12, 6, "Travel Test East")
    east.point("spawns", "default", 6, 3)
    east.point("spawns", "west", 3, 3)
    east.exit("to-west", 0, 0, 1, 6, toMap="travel-test-west", toSpawn="east")
    east.write(east_path)


def main():
    maps = ROOT / "public/assets/maps"
    targets = {
        "wilderness": maps / "highland-kingdoms/highland-wilderness.tmj",
        "dungeon": maps / "highland-kingdoms/watchtower-dungeon.tmj",
        "west": maps / "test-grounds/travel-test-west.tmj",
        "east": maps / "test-grounds/travel-test-east.tmj",
    }
    existing = [str(p.relative_to(ROOT)) for p in targets.values() if p.exists()]
    if existing and "--force" not in sys.argv:
        sys.exit(f"Refusing to overwrite {', '.join(existing)} (edit them in Tiled); use --force to regenerate.")
    build_wilderness(targets["wilderness"])
    build_dungeon(targets["dungeon"])
    build_travel_tests(targets["west"], targets["east"])


if __name__ == "__main__":
    main()
