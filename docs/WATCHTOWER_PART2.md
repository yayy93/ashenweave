# The Light in the Watchtower, Part 2: The First Crossing

Chapter 1, part 2 (docs/LORE_FRACTURED_AGES.md §5). The cracked Time Ring opens
the seam in the sanctum onto the Watchtower's own past, the Age of the
Loom-Wardens. The player finds the three missing herders there, hears a
warden's warning about the coming Fracturing, and brings the herders home.

The Ashenweave lore here is fiction. The Loom-Wardens, their thread-script and
the Fracturing are invented, and nothing in this chapter makes claims about
real history or real religious objects.

## How to play it

1. Finish **The Herders' Trail**. Elder Akilu then offers **The First Crossing**.
2. Go to the Forgotten Watchtower, down the stair to the sanctum, and walk into
   the light where the Guardian stood. This is the seam.
3. The crossing plays: a flood of light, the age's name, and the camera drawing
   back. Any key or click skips it. You arrive at the top of the tower stair, in
   the past.
4. **The First Crossing:** speak with Warden Amare in the court. Doing so grants
   the `era:loom-wardens` unlock.
5. **The Lost Herders** (from Amare):
   - talk to Gemechu, then Ayantu, at the fire by the west wall;
   - search the east yard;
   - drive off three **frayed hyenas** (this chapter's challenge; they spawn when
     someone reaches that step);
   - talk to Dawit, who appears once the hyenas are gone;
   - report to Amare.
6. **The Warden's Warning** (from Amare):
   - talk to Loom-Keeper Makeda;
   - examine the pattern loom;
   - hear Amare's warning. Someone is pulling the warp back, the cloth will
     tear, and someone must stand in the gap. This foreshadows the Last Warden
     without confirming it.
7. **Home Through Time** (from Amare):
   - go back down the stair, through the seam, into the present (the herders
     wait in the ruined court);
   - return to Elder Akilu.

   The herders now live by Wosen's fire in the village, for you.

**Rewards:**

| Quest | Coins | XP | Unlock |
|---|---|---|---|
| The First Crossing | 0 | 120 | `era:loom-wardens` |
| The Lost Herders | 40 | 220 | |
| The Warden's Warning | 20 | 160 | |
| Home Through Time | 100 | 400 | |

## The map

`watchtower-loom-wardens` (scene `loom-wardens-watchtower`,
`shared/scenes/loomWardensWatchtower.ts`):

- **Era and place:** `era: "loom-wardens"`, `place: "forgotten-watchtower"`.
- **Same terrain** function as the present ruin.
- **Landmarks in the same places:** the tower and curtain wall stand where the
  ruins stand, the gate stones mark the old gate, and the herders' resting place
  is where their belongings lie in the present.
- **Buildings:** the tower stands whole, as the new `tower` building style (banded
  ash-stone, merlons). The curtain wall is the same style, 3.4 m high.
- **Dressing:** banners, braziers (with fire light), a well, stores, and drifting
  thread-light motes.
- **Lighting:** a new `past` mode, a lower, warmer, golden light with gilded haze.
- **Compact on purpose:**
  - the playable area is inside the curtain wall;
  - the gate is barred ("the cloth is thin past the walls"), so no unfinished
    land is exposed;
  - the only way out is the seam at the foot of the stair, back to the present
    ruin's doorway.
- **Private copy:** each party or solo player gets their own
  (`instanced: true`, `returnTo` the present ruin's `from-sanctum` spawn).
- **People:**
  - Warden Amare;
  - Loom-Keeper Makeda;
  - Gate-Guard Selam;
  - Gemechu, Ayantu and Dawit (the herders).

## Rules (server-enforced)

- **The seam** (`the-seam` exit in the sanctum) requires
  `anyOf [the-first-crossing at/after "cross", unlock era:loom-wardens]`. It has
  no party `helpers`: each traveller needs their own story to pass.
- **The era map can't be joined directly.**
  - It is instanced, so a fresh join is refused ("only through its gateway").
  - Tickets carry an instance key checked in `onAuth`.
  - Even with the era unlocked, the only way in is the seam.
- **Party members can assist.** A party shares one copy of the past. A member
  who has the era unlock may follow the leader in. A member without it is turned
  back at the seam, party or not.
- **Shared credit.** Frayed hyenas have `sharedCredit`, so each kill counts for
  everyone present, as a boss does. Each player must still reach the step
  themselves (searching the east yard). The hyenas wake once per copy.
- **Rewards come once.** Quest state is per character. A completed quest never
  pays again, however often its NPC is asked.
- **Disconnects.**
  - A traveller who drops while ordered through the seam (but not yet there) is
    saved in the present, still on the crossing step.
  - One who drops inside the past is saved at the present ruin's doorway, with
    progress kept.
  - Reconnecting within 20 s returns them to their copy. After that, the seam
    lets them back in.
- **Revisits.** Once the First Crossing is done, the seam opens through the era
  unlock. Amare's later lines replace the meeting. After Home Through Time the
  herders are gone from the past (phasing).

## Phasing

NPC markers and interactions can carry a `requires` condition.
`shared/requirements.ts` gained `anyOf`, `allOf` and `not`.

- **The client** hides the NPC and its name label when the condition isn't met.
- **The server** refuses to let anyone talk to an NPC they can't see.
- **Collision:** phased NPCs don't block movement, since they would be invisible
  walls for everyone else.
- **Where the herders appear:**
  - in the past, until Home Through Time is accepted (Dawit only after the
    hyenas);
  - in the present ruined court, on the "return to the Elder" step;
  - in the village, after the quest is done.

## The crossing (`apps/client-babylon/src/crossing.ts`)

- **When it plays:** on travel between maps of different eras.
- **The loading screen** turns to thread-light ("The thread draws taut, and
  pulls…" on the way in, "The seam lets you go…" on the way back).
- **First crossing into an age:** a veil of light drains over 2–3 s, the camera
  starts close and draws back to its usual distance, and the age's name and a
  subtitle appear. It lasts about 5 s.
- **Repeat crossings, and the way home:** a short flash, about 0.7 s.
- **Skipping:** any key or click, after a 0.4 s grace period. The skipping key
  is swallowed, so it doesn't also move or attack.
- **Cost:** CSS only. No new meshes, lights or shaders.
- **Sound hooks:** `window` events `ashenweave:cue` with `crossing-depart`,
  `crossing-arrive`, `crossing-title` and `crossing-end`, for a future audio
  layer. The game has no audio yet.

## Tests

- **`tests/unit/loomWardens.test.ts`:**
  - the same place in another era;
  - the same landmarks;
  - identical client and server collision;
  - everything reachable on foot;
  - every NPC has a prompt;
  - seam gating;
  - every NPC, target and place named by a quest exists;
  - the quest chain;
  - phasing per story state.
- **`tests/integration/crossing.test.ts`** (real server, in-memory database):
  - the seam is shut before the First Crossing;
  - the crossing into a private copy, meeting Amare, and the era unlock being
    saved;
  - direct joins refused;
  - party travel can't bypass the seam, and a veteran may follow;
  - frayed hyenas spawn on the step, credit both players, and the reward isn't
    repeated;
  - drops on both sides of the seam;
  - revisits don't repeat the introduction.
- **Browser** (`scratchpad/m13/crossing.cjs`, against an isolated test server):
  - stair, sanctum, seam;
  - the cinematic with its title;
  - arrival in the past, with the objective advancing;
  - correct NPC phasing (Dawit hidden);
  - Amare's meeting, the era unlock and the next offer.

## Known limits

- The herders don't walk with you. They are placed by story state in the past,
  the present court and the village. There is no follower AI.
- There are no goats. The text mentions them, but there is no goat model yet.
- Warden Amare and the wardens wear the Highland tunic over CC0 bodies. There is
  no era-specific costume yet.
- The pattern loom is described, not modelled. Its interaction stands by
  Makeda's stools and baskets.
- Banners are single-sided cloth and look pink from behind.
