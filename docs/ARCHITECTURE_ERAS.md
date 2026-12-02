# Eras, gateways and instances: architecture

**Status (2026-11-14): approved and implemented** for Chapter 1: eras, unlocks, gated exits, instances, parties and phasing. See docs/WATCHTOWER_PART1.md and docs/WATCHTOWER_PART2.md for what is built. The original proposal text follows. It describes the
smallest extension of the existing systems that supports *The Fractured
Ages* (`docs/LORE_FRACTURED_AGES.md`). Implementation waits for approval of
Chapter 1 and its unlock conditions.

## What exists today (inspected)

| System | Where | Relevant behaviour |
|---|---|---|
| World registry | `shared/regions.ts` | World → Kingdom → Region → Map (`MAPS`, `SCENE_MAPS`) → Location |
| Rooms | `apps/server/src/gameServer.ts` | One Colyseus room type per map, `map-<id>`. The map comes from server options; clients can't pick a map's rules |
| Travel | `shared/maps/exits.ts`, `systems/travel.ts`, `travel/travelTickets.ts` | Walking into an exit makes the server issue a single-use, 30-second ticket bound to the destination map. The destination redeems it. Clients can't choose arrival points or identities |
| Joining fresh | `AshenweaveRoom.onAuth` | Saved characters must belong to the signed-in account; anonymous players get presets |
| Persistence | `persistence/` (SQLite, migrations) | Per-character position, discoveries, quest progress, coins and experience |
| Atlas | `shared/atlas.ts` | World-map positions; roads derived from exits |

## Proposed extension

### 1. Eras in the registry (data only)

```ts
// shared/eras.ts
export const ERAS = {
  present: { id: "present", name: "The Present" },
  "loom-wardens": { id: "loom-wardens", name: "The Age of the Loom-Wardens", kingdomId: "highland-kingdoms" },
} as const;

// SCENE_MAPS entries gain two optional fields:
"forgotten-watchtower-3d":            { ..., era: "present",      place: "forgotten-watchtower" },
"forgotten-watchtower-loom-wardens":  { ..., era: "loom-wardens", place: "forgotten-watchtower" },
```

- **`era`** (default `"present"`): which age the map belongs to.
- **`place`:** links the same location across eras. The atlas draws one place with era layers, and *Glimpse* can show one through the other.
- **No change** to existing maps' IDs or rooms.

### 2. Unlocks, stored per character (migration 3)

```sql
CREATE TABLE unlocks (
  character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,          -- 'era' | 'gateway' | 'ring' | 'ability'
  unlock_id TEXT NOT NULL,
  unlocked_at TEXT NOT NULL,
  PRIMARY KEY (character_id, kind, unlock_id)
);
```

- **Storage:** `GameStorage` gains `listUnlocks` and `addUnlock`.
- **Granting:** quests grant unlocks through a new reward field (`reward.unlocks: [{ kind: "era", id: "loom-wardens" }]`), applied by the existing `QuestSystem` when a quest completes.
- **Separate from discoveries:** discoveries record where you have been; unlocks record what you may use.

### 3. Temporal gateways: exits with a requirement

```ts
// MapExit (shared/maps/WorldMap.ts) gains an optional requirement:
requires?: { kind: "era"; id: string };
```

- **Approach:** a gateway is an ordinary open exit, so travel stays the same code path.
- **The one new check:** in `AshenweaveRoom.sendTraveller`, before issuing a ticket, verify the character holds the unlock.
  - If not, the player isn't frozen and gets a message ("The gateway is dark"); the ticket is never issued.
  - Unsaved preset players can't use gateways.
- **Second check at redemption:** the ticket records `requires`, and the destination's `onAuth` checks it again, guarding against an unlock revoked meanwhile.
- **Visible state:** the gateway shows locked or unlocked on the client from the unlocks list, sent with the quest log.

### 4. No bypass by direct join

`AshenweaveRoom.onAuth` refuses a fresh join (no ticket) to any map whose
`era !== "present"`:

- **Saved characters:** refused unless they hold the era unlock, *and* their saved position is in that era (so logging out in an era and back in works).
- **Anonymous players:** always refused.

Forged tickets are already impossible: tickets are random IDs known only to
the server, single-use, bound to a map, and expire.

### 5. Instances for story encounters

- **Default:** maps are shared by everyone (one room per map, as now).
- **Instanced maps:** a map marked `instanced: true` uses Colyseus `filterBy(["instanceKey"])` on its room definition, so each instance key gets its own room.
- **The key is server-made, never chosen by a client:** the party ID (when parties exist) or the character ID (solo). The server puts it in the travel ticket and the room checks that the ticket's key matches.
- **Ending:** instances close when empty (Colyseus `autoDispose`, already the default).

No new networking architecture: still Colyseus rooms, the same travel
tickets and the same server-authoritative movement and combat.

### 6. Per-character phasing (the present reflecting your story)

- **Mechanism:** NPCs and props can carry a visibility condition, for example `{ questCompleted: "light-in-the-watchtower" }`.
- **Evaluation:** the server checks it per client, from that character's quest state, and sends each client only the NPCs its character should see.
- **Effect:** the persistent world isn't rewritten, and no paradox is possible (lore §10).
- **Scale:** this is the only genuinely new mechanism, and it is small.

### 7. Atlas and world map

`AtlasPlace` gains optional `era` and `place` fields. The world map shows
era layers for a place only once that era is unlocked. Undiscovered and
locked eras stay hidden: no unfinished areas shown as accessible.

## Size of the change (estimate)

| Part | Files | New tests |
|---|---|---|
| Era registry and atlas fields | `shared/eras.ts`, `shared/regions.ts`, `shared/atlas.ts` | Registry validation |
| Unlocks storage and migration | `persistence/*` | Storage and migration |
| Gateway requirement and onAuth checks | `rooms/AshenweaveRoom.ts`, `travel/travelTickets.ts`, `shared/maps/*` | Integration: locked gateway, direct-join refusal, forged and expired tickets |
| Quest unlock rewards | `shared/quests.ts`, `systems/quests.ts` | Unit |
| Instances (when the first boss arrives) | `gameServer.ts`, room options | Integration: two parties, separate rooms |
| Phasing (when the herders' return is built) | Room state filtering | Integration |

## Recommended order

1. **Chapter 1 content in the present:** the Forgotten Watchtower map (an ash ruin), the herders' trail quest and the Watchtower Guardian. This needs instances for the boss.
2. **Then the unlock reward, the gateway and the era map** (the Age of the Loom-Wardens), with the bypass checks and their tests.
3. **Then phasing** for the herders' return.
