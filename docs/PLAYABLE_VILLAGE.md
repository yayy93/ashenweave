# The playable Highland Village (milestone 2026-11-14)

**Status:** playable end to end in the browser: create a character, talk to
the villagers, take and finish a quest, travel to the wilderness, fight, and
keep your progress. Much of the art is still placeholder (see the end).

## The loop

1. **Main menu → character selection → creation**, then enter the world (see `docs/PERSISTENCE.md`).
2. **Elder Akilu**, seated in the Elder's Hall, offers **The Road Beyond**:
   1. speak with Merchant Biftu;
   2. speak with Storyteller Wosen;
   3. find the herders' camp in the Highland Wilderness;
   4. drive off two hyenas;
   5. return to the elder.

   The reward is 30 coins and 100 experience.
3. **The north-east road** leads to the Highland Wilderness and back. Players stay in sync across the trip, and their position is saved on each side.

## Systems

| System | Where | Notes |
|---|---|---|
| Quests | `shared/quests.ts` (data, rules), `apps/server/src/systems/quests.ts` | Server-authoritative. Talking needs the player within 3.2 m of the NPC, by server position. Visits are checked against the server position; defeats come from combat. NPC dialogue for quest characters is chosen by the server from the player's progress. Progress is saved on every change (table `quest_progress`, migration 2); rewards are added to the character's `coins` and `xp`. Unsaved preset players keep progress only while in one room. |
| Combat | `shared/combat.ts`, `apps/server/src/systems/combat.ts` | Health 100. The basic attack does 20 damage at 2.1 m reach within a 70° arc of the facing (or within 0.9 m whichever way the player faces). Cooldown 400 ms, checked by the server. Hyenas (60 HP) wander their den, notice players within 8 m, chase, bite for 8 every 1.4 s, give up beyond 18 m from home, and respawn after 25 s. Defeated players get up after 4 s at the map's spawn. Health regenerates out of combat. Every hit is broadcast (`hit`). Enemy definitions are data (`ENEMIES`), so new kinds are new entries plus a renderer. |
| Maps | `shared/scenes/highlandWilderness.ts`, `SCENE_MAPS` | 3D layouts now carry exits, crop fields, distant landmarks and ruined buildings. Travel uses the existing server tickets; the client disposes the scene and joins the next room with the ticket. |
| Elder's Hall | `tools/blender/elders_hall.py`, `shared/scenes/eldersHall.ts`, `src/world/eldersHall.ts` | See below. |

## The Elder's Hall pipeline

```
shared/scenes/eldersHall.ts      furnishing layout (one source of truth)
  ├─ server: collision for benches, tables, hearth, seat, shelves, jars
  └─ tools/blender/export_hall_layout.ts  ->  tools/blender/build/elders_hall_layout.json
        └─ Blender (headless): tools/blender/elders_hall.py  ->  elders_hall.glb
              └─ client: src/world/eldersHall.ts (materials by name, LODs, fire)
```

Rebuilding the hall:

```
apps/server/node_modules/.bin/tsx tools/blender/export_hall_layout.ts
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python tools/blender/elders_hall.py
```

| Part | Triangles | Contents |
|---|---|---|
| walls (back half) | 5.3k | 726 individually placed rubble stones in uneven courses, battered wall core, lime-plaster interior, timber wall plate |
| walls (front half) | 5.0k | The same; fades while the player is inside, so the interior can be seen |
| roof | 8.0k | Three tiers of thatch with ragged bundle edges; bound crown with a clay-pot finial; 20 rafters and two purlin rings; porch lean-to |
| porch | 1.5k | Carved octagonal posts with chip-carved bands, a carved front beam and door lintel with the Ember Loom, a stone porch floor with kerbs, steps, an open plank door |
| interior | 7.3k | Carved centre pole; the elder's carved high-backed seat; benches with cushions; low tables; shelves of pots; jars; woven baskets; a drum; a spear rack with shield; a stone hearth with logs; rugs; hangings; hanging and standing lanterns |
| **Total at full detail** | **27k** | Budget 45k. Lower detail: plain walls at 38 m, coarser roofs at 45 m and 110 m, interior hidden beyond 42 m |

Download: 1.6 MB. It reuses the textures the village already loads; the woven patterns are drawn in code.

## Tests

- **Unit tests** (85 in total):
  - quest rules and the quest system with storage: proximity, order, saving, rewards paid once;
  - combat: reach and arc, hyena behaviour, leash, death and respawn;
  - the wilderness map and links: reachability, spawns, exits;
  - hall collision.
- **Integration:** 46 tests, also passing at 150 ms simulated latency.
- **Real browser** (headless Chrome, WebGPU): a fresh character completed the quest from start to finish, including travel both ways and a fight.
  - The server saved 30 coins, 100 xp and three discoveries.
  - No errors in the console.

## Performance and size (1600×900, WebGPU, this Mac)

**Frame rate:**

| Where | fps |
|---|---|
| Village spawn | 60 |
| In front of the hall | about 56–60 |
| Inside the hall | about 50–60 |
| Wilderness | 60 |

**Download:**

- **First playable area:** about 183 MB of assets, not yet compressed. That is far over the 50 MB target; compression is the next task.

  | Group | Size |
  |---|---|
  | Characters | 51 MB |
  | Textures | 72 MB |
  | Prop and plant models | 53 MB |
  | Sky | 4.5 MB |
  | Elder's Hall | 1.6 MB |

- **Production code:** 1.8 MB gzipped.

## Placeholders and gaps (not production art)

- **Hyena:** built from primitives in code, with procedural animation.
- **Wilderness:** a first pass. Sparse dressing, generic rocks, no water, and the ruins are code-built rings.
- **Elder's Hall:**
  - **Detail:** the stones are boxes and the thatch is a displaced surface; there's no sculpted carving.
  - **Lighting:** the interior is lit by one fire light, without baked lighting.
  - **Door:** the door leaf has no collision.
  - **Close-up:** close to, it reads as procedural rather than handmade.
- **Characters:**
  - **Outfits:** still the CC0 European-style outfits, recoloured.
  - **NPCs:** they stand rather than sit.
  - **Rewards:** coins and experience have no use yet.
- **Combat:** a single attack, no blocking, no abilities and no loot.
