#!/usr/bin/env python3
"""One-time bootstrap for the first Tiled maps. After this, edit them in Tiled.

Writes:
  public/assets/maps/test-grounds/legacy-frontier.tmj        (fixed test map)
  public/assets/maps/highland-kingdoms/watchtower-outskirts.tmj

Refuses to overwrite existing maps (hand edits would be lost) unless --force.
Needs the placeholder tilesets (tools/art/build_placeholder_tilesets.py).
The rest of the first region is in tools/maps/build_region_maps.py, which
reuses MapBuilder from here.
"""

import json
import math
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TILESETS = ROOT / "public/assets/tilesets"
T = 64

GRASS, EARTH, COBBLE, ROCK = range(4)

ids = json.loads((ROOT / "tools/art/placeholder-tile-ids.json").read_text())
props_tsj = json.loads((TILESETS / "highlands-props.tsj").read_text())
terrain_tsj = json.loads((TILESETS / "highlands-terrain.tsj").read_text())
TERRAIN_FIRSTGID = 1
PROPS_FIRSTGID = TERRAIN_FIRSTGID + terrain_tsj["tilecount"]
PROP_SIZE = {t["properties"][0]["value"]: (t["imagewidth"], t["imageheight"]) for t in props_tsj["tiles"]}


def terrain_gid(tl, tr, br, bl):
    return TERRAIN_FIRSTGID + tl + 4 * tr + 16 * br + 64 * bl


def extra_gid(name):
    return TERRAIN_FIRSTGID + ids["terrainExtras"][name]


class MapBuilder:
    def __init__(self, name, width, height, display_name, properties=()):
        self.name, self.width, self.height = name, width, height
        self.display_name = display_name
        self.properties = list(properties)
        self.background_color = None  # Tiled map background, shown where no tile is drawn
        self.next_id = 1
        self.corners = [[GRASS] * (width + 1) for _ in range(height + 1)]
        self.overrides = {}  # (x, y) -> gid for whole-tile extras
        self.collision_tiles = set()
        self.layers = {"objects": [], "collision": [], "spawns": [], "markers": [], "exits": [], "locations": []}

    def oid(self):
        self.next_id += 1
        return self.next_id - 1

    def paint_corners(self, terrain, inside):
        for y in range(self.height + 1):
            for x in range(self.width + 1):
                if inside(x, y):
                    self.corners[y][x] = terrain

    def prop(self, name, fx, fy, flip=False, collides=True, **extra):
        """Places a prop with the bottom-centre of its image at (fx, fy) tiles."""
        w, h = PROP_SIZE[name]
        gid = PROPS_FIRSTGID + ids["props"][name]
        if flip:
            gid |= 0x80000000
        obj = {"id": self.oid(), "gid": gid, "name": "", "type": "", "x": round(fx * T - w / 2, 2), "y": round(fy * T, 2),
               "width": w, "height": h, "rotation": 0, "visible": True}
        props = [{"name": k, "type": "string", "value": v} for k, v in extra.items()]
        if not collides:
            props.append({"name": "collides", "type": "bool", "value": False})
        if props:
            obj["properties"] = props
        self.layers["objects"].append(obj)

    def circle(self, cx, cy, r, kind=""):
        self.layers["collision"].append({"id": self.oid(), "name": "", "type": kind, "x": cx * T - r * T, "y": cy * T - r * T,
                                         "width": 2 * r * T, "height": 2 * r * T, "ellipse": True, "rotation": 0, "visible": True})

    def point(self, layer, name, x, y, kind="", **properties):
        obj = {"id": self.oid(), "name": name, "type": kind, "x": x * T, "y": y * T, "width": 0, "height": 0,
               "point": True, "rotation": 0, "visible": True}
        if properties:
            obj["properties"] = [{"name": k, "type": "string", "value": v} for k, v in properties.items()]
        self.layers[layer].append(obj)

    def exit(self, name, x, y, w, h, **properties):
        self.layers["exits"].append({"id": self.oid(), "name": name, "type": "exit", "x": x * T, "y": y * T, "width": w * T,
                                     "height": h * T, "rotation": 0, "visible": True,
                                     "properties": [{"name": k, "type": "string", "value": v} for k, v in properties.items()]})

    def area(self, name, x, y, w, h):
        """A named rectangle on the locations layer (see shared/regions.ts)."""
        self.layers["locations"].append({"id": self.oid(), "name": name, "type": "location", "x": x * T, "y": y * T,
                                         "width": w * T, "height": h * T, "rotation": 0, "visible": True})

    def ground_data(self, detail=None):
        data = []
        for y in range(self.height):
            for x in range(self.width):
                c = self.corners
                gid = terrain_gid(c[y][x], c[y][x + 1], c[y + 1][x + 1], c[y + 1][x])
                if (x, y) in self.overrides:
                    gid = self.overrides[(x, y)]
                elif detail and gid == terrain_gid(GRASS, GRASS, GRASS, GRASS):
                    gid = detail(x, y) or gid
                data.append(gid)
        return data

    def write(self, path, detail=None):
        layer_id = iter(range(1, 100))
        objectgroup = lambda name, objects, visible=True: {
            "id": next(layer_id), "name": name, "type": "objectgroup", "draworder": "topdown",
            "objects": sorted(objects, key=lambda o: o["y"]) if name == "objects" else objects,
            "opacity": 1, "visible": visible, "x": 0, "y": 0}
        tilelayer = lambda name, data, visible=True: {
            "id": next(layer_id), "name": name, "type": "tilelayer", "width": self.width, "height": self.height,
            "data": data, "opacity": 1, "visible": visible, "x": 0, "y": 0}

        collision_data = [extra_gid("collision-marker") if (x, y) in self.collision_tiles else 0
                          for y in range(self.height) for x in range(self.width)]
        layers = [
            tilelayer("ground", self.ground_data(detail)),
            tilelayer("collision", collision_data, visible=False),
            objectgroup("objects", self.layers["objects"]),
            objectgroup("collision", self.layers["collision"], visible=False),
            objectgroup("spawns", self.layers["spawns"]),
            objectgroup("markers", self.layers["markers"]),
            objectgroup("exits", self.layers["exits"]),
        ]
        if self.layers["locations"]:
            layers.append(objectgroup("locations", self.layers["locations"]))
        tmj = {
            "compressionlevel": -1, "type": "map", "version": "1.10", "tiledversion": "1.11.2",
            "orientation": "orthogonal", "renderorder": "right-down", "infinite": False,
            "width": self.width, "height": self.height, "tilewidth": T, "tileheight": T,
            "nextlayerid": next(layer_id), "nextobjectid": self.next_id,
            "properties": [{"name": "displayName", "type": "string", "value": self.display_name}, *self.properties],
            "tilesets": [
                {"firstgid": TERRAIN_FIRSTGID, "source": "../../tilesets/highlands-terrain.tsj"},
                {"firstgid": PROPS_FIRSTGID, "source": "../../tilesets/highlands-props.tsj"},
            ],
            "layers": layers,
        }
        if self.background_color:
            tmj["backgroundcolor"] = self.background_color
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(tmj, indent=1) + "\n")
        print("wrote", path.relative_to(ROOT))


# ------------------------------------------------------------ legacy frontier

def build_legacy(path):
    """The original 20x20 prototype area. Its collision layer must stay
    exactly the 8 circles of radius 0.65 (tests/unit/mapEquivalence.test.ts);
    the props on it are decoration only (collides=false)."""
    m = MapBuilder("legacy-frontier", 20, 20, "Legacy Frontier")
    m.paint_corners(EARTH, lambda x, y: abs(x - y) <= 1)
    for x, y in [(3, 4), (4, 4), (11, 3), (12, 3), (12, 10), (3, 12), (4, 12), (10, 13)]:
        m.circle(x, y, 0.65, "tree" if (x + y) % 2 == 0 else "rock")
        if (x + y) % 2 == 0:
            m.prop("tree-juniper", x, y + 14 / T, collides=False)
        else:
            m.prop("rock-small", x, y + 14 / T, collides=False)
    m.point("spawns", "default", 8, 8)
    m.write(path)


# ------------------------------------------------------- watchtower outskirts

def dist_to_segment(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - ax - t * dx, py - ay - t * dy)


def dist_to_path(px, py, pts):
    return min(dist_to_segment(px, py, *pts[i], *pts[i + 1]) for i in range(len(pts) - 1))


def build_outskirts(path):
    rnd = random.Random(2026)
    W, H = 64, 48
    m = MapBuilder("watchtower-outskirts", W, H, "Watchtower Outskirts",
                   [{"name": "region", "type": "string", "value": "highland-kingdoms"}])

    wobble = lambda x, y, f=0.35: math.sin(x * f) * 1.2 + math.cos(y * f * 1.3 + x * 0.2) * 0.8

    # Roads: village east gate to the watchtower, a branch to the closed
    # eastern road, the southern road and the old track to the mountain pass.
    tower_road = [(21, 30.5), (25, 30), (29, 28), (32, 25), (35, 22), (39, 20.5), (43, 19.5), (46.5, 17.5), (49.5, 15.5), (52, 14.2)]
    east_road = [(39, 20.5), (44, 22.5), (50, 24.5), (56, 25.5), (64, 26)]
    south_road = [(16, 34), (15.5, 38), (14.5, 42), (14, 48)]
    pass_track = [(32, 25), (31, 19), (29.5, 13), (30, 8), (30, 4)]
    village_paths = [[(10, 27.5), (13, 30)], [(16, 25.5), (16, 28)], [(23.5, 25.8), (20.5, 29)], [(9, 37), (13, 33)], [(22, 37), (19, 34)], [(4.5, 32), (12, 31)]]
    roads = [tower_road, east_road, south_road] + village_paths

    # Terrain corners.
    m.paint_corners(ROCK, lambda x, y: y < 8 + wobble(x, y) or x > 59 + wobble(y, x) or math.hypot(x - 52, y - 12.5) < 7 + wobble(x, y, 0.8))
    m.paint_corners(GRASS, lambda x, y: x < 26 and y > 20)  # village meadow stays green
    m.paint_corners(EARTH, lambda x, y: dist_to_path(x, y, tower_road) < 1.15 or dist_to_path(x, y, east_road) < 1.0
                    or dist_to_path(x, y, south_road) < 1.0 or dist_to_path(x, y, pass_track) < 0.75)
    m.paint_corners(EARTH, lambda x, y: any(dist_to_path(x, y, p) < 0.7 for p in village_paths))
    m.paint_corners(COBBLE, lambda x, y: 12 <= x <= 20 and 28 <= y <= 34)

    # Teff fields (whole tiles).
    fields = [((2, 39), (7, 45), "farmland-golden"), ((23, 39), (29, 44), "farmland-young"), ((2, 27), (5, 31), "farmland-golden")]
    for (x0, y0), (x1, y1), tile in fields:
        for y in range(y0, y1):
            for x in range(x0, x1):
                m.overrides[(x, y)] = extra_gid(tile)

    # Edges of the world: impassable beyond the mountains and the east crags.
    for x in range(W):
        for y in range(0, 4):
            m.collision_tiles.add((x, y))
    for y in range(H):
        for x in (62, 63):
            m.collision_tiles.add((x, y))
    for x in range(27, 34):  # behind the rockfall in the mountain pass
        for y in (4, 5):
            m.collision_tiles.add((x, y))

    # --- The settlement
    m.prop("well", 16, 31)
    m.prop("house-long", 16, 25)
    for (x, y, flip) in [(8.5, 27.5, False), (24, 26, True), (6.5, 34.5, False), (9.5, 38.5, True), (22.5, 37.5, False)]:
        m.prop("house-round", x, y, flip)
    m.prop("granary", 11.5, 25.8)
    m.prop("granary", 20.5, 25.6)
    m.prop("market-stall", 13, 34.6)
    m.prop("market-stall", 19.5, 34.6)
    m.prop("cart", 21.6, 33.2)
    m.prop("gathering-fire", 16, 37)
    m.prop("log-bench", 14.2, 37.4)
    m.prop("log-bench", 17.8, 37.4)
    m.prop("log-bench", 16, 38.5)
    for (x, y) in [(10.6, 28.2), (25.6, 26.7), (5.0, 35.2), (21.0, 38.2)]:
        m.prop("clay-pots", x, y)
    for (x, y) in [(1.2, 38.4), (8.2, 41), (30.2, 41.5), (6.3, 27.5)]:
        m.prop("teff-stack", x, y)
    m.prop("banner-pole", 21.2, 29.2)
    m.prop("banner-pole", 21.2, 32.4)
    # Field fences, gaps left as gateways.
    for x in range(2, 7):
        if x != 4:
            m.prop("fence-horizontal", x + 0.5, 39)
    for x in range(23, 29):
        if x != 26:
            m.prop("fence-horizontal", x + 0.5, 39)
    m.prop("signpost", 37.2, 22.2, destination="Forgotten Watchtower / Eastern Road")
    m.prop("signpost", 16.2, 44.6, destination="Southern Road / Highland Wilderness")

    # --- The Forgotten Watchtower and the older civilisation around it
    m.prop("watchtower", 52, 12.5)
    m.prop("ruin-wall", 46.6, 16.4)
    m.prop("ruin-wall", 57.4, 15.2, flip=True)
    for (x, y) in [(48.5, 10.6), (55.8, 10.2), (56.2, 17.6), (47.6, 13.4)]:
        m.prop("ruin-pillar", x, y)
    m.prop("stele", 44.6, 11.6)
    m.prop("stele", 42.8, 12.4)
    m.prop("stele-fallen", 58.4, 19.6)
    m.prop("tree-dead", 48.2, 19.4)
    m.prop("tree-dead", 59.0, 10.8, flip=True)

    # --- A world beyond: mountains, the blocked pass, the closed east road
    for (name, x, y, flip) in [("mountain-amba", 6, 6.2, False), ("mountain-peak", 15.5, 5.6, False), ("mountain-amba", 23, 6.4, True),
                               ("mountain-peak", 38, 5.8, True), ("mountain-amba", 46.5, 5.4, False), ("mountain-peak", 57.5, 6.0, False)]:
        m.prop(name, x, y, flip)
    for (x, y) in [(29.0, 5.6), (31.2, 5.2), (30.2, 6.3)]:
        m.prop("rock-large", x, y)  # rockfall closing the mountain pass
    m.prop("stele-fallen", 30.4, 7.6)
    for (x, y) in [(61.0, 25.0), (60.6, 27.0), (61.4, 26.1)]:
        m.prop("rock-large", x, y)  # rockfall closing the eastern road
    m.prop("signpost", 58.4, 24.4, destination="Eastern Road (closed)")
    for y in range(9, 46, 5):
        if not 22 <= y <= 29:
            m.prop("rock-outcrop", 61.2, y + rnd.uniform(-0.5, 0.5), flip=rnd.random() < 0.5)

    # --- Wilderness
    avoid = []  # (x, y, radius) kept clear of scattered vegetation

    def clear(x, y):
        if x < 1 or x > 59 or y < 8.5 or y > 47.2:
            return False
        if 2.5 < x < 26.5 and 22 < y < 46:  # village
            return False
        if any(dist_to_path(x, y, p) < 1.9 for p in [tower_road, east_road, south_road]) or dist_to_path(x, y, pass_track) < 1.3:
            return False
        if math.hypot(x - 52, y - 13) < 6.5:
            return False
        return all(math.hypot(x - ax, y - ay) > r for ax, ay, r in avoid)

    placed = 0
    for _ in range(9000):
        x, y = rnd.uniform(0.5, 60), rnd.uniform(8, 47.5)
        rocky = m.corners[int(y)][int(x)] == ROCK
        forest = (x < 14 and y < 22) or x < 2.5 or (y > 44 and x > 30)
        density = 0.9 if forest else 0.22 if not rocky else 0.3
        if rnd.random() > density or not clear(x, y):
            continue
        if rocky:
            name = rnd.choice(["giant-lobelia", "giant-lobelia", "rock-small", "rock-large", "heather-clump", "tree-juniper"])
        elif forest:
            name = rnd.choice(["tree-juniper", "tree-juniper", "tree-juniper", "bush", "rock-small"])
        else:
            name = rnd.choice(["tree-acacia", "tree-juniper", "bush", "bush", "heather-clump", "heather-clump", "rock-small", "giant-lobelia"])
        spacing = {"tree-acacia": 2.6, "tree-juniper": 1.7, "rock-large": 1.8}.get(name, 1.1)
        if not all(math.hypot(x - ax, y - ay) > max(r, spacing) for ax, ay, r in avoid):
            continue
        m.prop(name, round(x, 2), round(y, 2), flip=rnd.random() < 0.5)
        avoid.append((x, y, spacing))
        placed += 1

    # --- Data for later systems
    m.point("spawns", "default", 17, 32.6)
    m.point("spawns", "east-road", 57.5, 25.6)
    m.point("spawns", "south-road", 14.2, 46.2)
    for name, kind, x, y, role in [
        ("village-elder", "npc", 16, 25.8, "quest-giver"),
        ("merchant", "npc", 19.5, 35.2, "trader"),
        ("farmer", "npc", 5, 38.4, "villager"),
        ("gate-guard", "npc", 22.4, 30.8, "guard"),
        ("storyteller", "npc", 16, 39.4, "lore"),
    ]:
        m.point("markers", name, x, y, kind, role=role)
    m.point("markers", "village-square", 16, 32, "gathering")
    m.point("markers", "hearth", 16, 37.8, "gathering")
    m.point("markers", "forgotten-watchtower", 52, 14.4, "landmark")
    m.point("markers", "watchtower-guardian", 52, 16.2, "boss-arena")
    m.point("markers", "ancient-stelae", 43.6, 13.2, "point-of-interest")
    m.point("markers", "mountain-pass", 30.2, 8.6, "point-of-interest")
    m.exit("mountain-pass", 28.5, 4, 3.5, 1.75, toMap="", toSpawn="", note="Blocked by rockfall")
    m.exit("eastern-road", 62, 24, 2, 4, toMap="", toSpawn="", note="Closed")
    m.exit("southern-road", 12.5, 46.5, 3.5, 1.5, toMap="highland-wilderness", toSpawn="north-road")
    # The tower's doorway leads down into the Watchtower Dungeon. The strip
    # covers the front of the tower's curved base (its collision ellipse
    # reaches y 12.34 at the centre and about 12.15 at x 50.9 and 53.1), so a
    # player who walks up to the tower, straight or at an angle, enters it.
    # They return to a point just south of it.
    m.exit("watchtower-door", 50.9, 12.1, 2.2, 0.75, toMap="watchtower-dungeon", toSpawn="entrance")
    m.point("spawns", "watchtower-door", 52, 13.6)
    # Locations (shared/regions.ts): the village, and the ruins around the tower.
    m.area("highland-village", 0, 20, 27, 28)
    m.area("forgotten-watchtower", 40, 4, 22, 17)

    flowers_near_village = lambda x, y: math.hypot(x - 15, y - 33) < 16
    def detail(x, y):
        r = rnd.random()
        if r < (0.07 if flowers_near_village(x, y) else 0.03):
            return extra_gid("grass-flowers-yellow")
        if r < 0.09:
            return extra_gid("grass-tall")
        if r < 0.1:
            return extra_gid("grass-flowers-red")
        return None

    m.write(path, detail)
    print(f"  {placed} wilderness props, {len(m.layers['objects'])} objects total")


def main():
    targets = {
        "legacy": ROOT / "public/assets/maps/test-grounds/legacy-frontier.tmj",
        "outskirts": ROOT / "public/assets/maps/highland-kingdoms/watchtower-outskirts.tmj",
    }
    if "--force" not in sys.argv and any(p.exists() for p in targets.values()):
        existing = [str(p.relative_to(ROOT)) for p in targets.values() if p.exists()]
        sys.exit(f"Refusing to overwrite {', '.join(existing)} (edit them in Tiled); use --force to regenerate.")
    build_legacy(targets["legacy"])
    build_outskirts(targets["outskirts"])


if __name__ == "__main__":
    main()
