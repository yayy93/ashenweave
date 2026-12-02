# The Light in the Watchtower, part 1 (built 2026-11-14)

The present-day half of Chapter 1 (`docs/LORE_FRACTURED_AGES.md`). The
historical era and a working Time Ring are next.

## Play

1. **The Herders' Trail:** offered by Elder Akilu after *The Road Beyond*.
2. **The trail clues (any order):**
   - the bitten sandal at the den;
   - the crimson cloth on the Old Acacia;
   - the new stone on the ridge cairn.
3. **The ridge track:** from the wilderness up to **the Forgotten Watchtower**, a ruined banded tower inside its fallen outer wall.
4. **Three of four disturbances:**
   - dust hanging still in the doorway;
   - a swift frozen in flight;
   - a song from nowhere;
   - footprints that stop at the stair.
5. **The stair beneath the tower** opens: a **private sanctum instance** for the player or their party.
6. **The Watchtower Guardian:**
   - health 400 for one player, plus 60% for each additional player;
   - telegraphed cone sweeps and ground slams;
   - faster below half health;
   - if everyone falls or leaves, it resets.
7. **The Broken Hour:** after it falls, the light where it stood reveals the truth (it was holding the fracture shut) and the cracked Time Ring.
8. **Return to the Elder.** The reward is 60 coins, 250 experience and the persistent unlock `ring:time-cracked`. No era is unlocked yet.

## Systems added

**Data and storage**
- Era identifiers: `shared/eras.ts` and the `era`, `place`, `instanced` and `returnTo` fields on 3D maps.
- Story requirements: `shared/requirements.ts`. A requirement is a quest at a step or later, a quest completed or not, or an unlock.
- Per-character unlocks: table `unlocks`, migration 3. The same migration also saves which clues a character has found.

**Gates and instances**
- **Gates:** story-gated exits (`requires`, `helpers`, `lockedText`), checked by the server before it issues a travel ticket.
- **Direct joins:** era maps refuse fresh joins without the unlock, and private instances refuse fresh joins entirely.
- **Private instances:** keyed by party or by player. The key is made by the server, carried in the travel ticket and checked by the room (Colyseus `filterBy`).
- **Saving:** players inside an instance are saved at its return point, never inside it.
- **Cleanup:** empty instances close by themselves.

**Parties and the boss**
- **Parties:** `apps/server/src/parties/parties.ts`. Invite, accept and leave, up to 4 members, kept across map travel. Press P to open the party panel.
- **Helpers:** party members without the quest may join the fight; they get no story credit.
- **Boss spawning:** story bosses wake only when someone on that quest step arrives. They scale while untouched, and the kill counts for everyone present.

**Reconnection**
- **Server:** holds a dropped player's place for 20 s (`onDrop` with `allowReconnection`).
- **Client:** retries for about 25 s and keeps the same session.
- **Fallback:** if reconnection fails, the client returns the player to their saved place. A refusal because the old session is still held is retried.

**Personal story outcomes ("phasing")**
- Features and interactions carry `requires`. Each client shows only what its character's quest log allows, and the server enforces the same rule for interactions.
- Example: the open fracture and the Time Ring in the sanctum appear only to characters who have reached the Broken Hour.

## Tests

- **Unit:** 91 tests.
- **Integration:** 54 tests, including `tests/integration/watchtower.test.ts`. It covers:
  - the stair shut without the story;
  - direct, forged and wrong-key joins refused;
  - separate instances for separate players;
  - a shared instance for a party, including a helper without the quest;
  - Guardian scaling (400, then 640 for two);
  - kill credit and quest progress;
  - reconnection after a drop;
  - cleanup of empty instances;
  - the saved return point.
- **Real browser:** a saved character played the whole quest, from the clues through the solo Guardian fight to the Broken Hour. Reconnection was tested with real network loss: a 4 s offline period recovered the same session with no duplicate player.
