# Combat defence, items and progression

Milestones D and E. Everything here is decided by the server. Clients predict
movement and draw what the server reports.

## Defence (`shared/combat.ts` `STAMINA`)

| | |
|---|---|
| **Stamina** | 100. Spent by dodging and blocking. Comes back at 30/s once nothing has spent it for 0.7 s. Holding a guard up pauses recovery. Shown as the gold bar under the health bar. |
| **Dodge** (Shift) | 30 stamina, 0.65 s cooldown. A dash of 5 movement steps at 2.6× speed, in the held direction (from standing, the last direction moved), with a roll. Blows miss for 0.42 s ("Dodged"). |
| **Guard** (hold Q, with a shield) | Blows from in front, within 65° of facing, do 25% of their damage and cost 1.6 stamina per point of damage ("Blocked −2"). If stamina is short, the guard breaks: full damage, and no guard for 1.5 s ("Guard broken!"). You can't attack while guarding. Others see your shield raised. |

**How the dash stays server-authoritative:**

- A dash step is a normal movement input with a `dash` flag. The shared
  `applyMoveInput` moves it at dash speed, in three substeps so it can't pass
  through thin fences.
- The client sends the dodge message, then flags its next five inputs.
- The server's movement system honours dash flags only for the steps it granted
  when it accepted that dodge. Forged flags move at walking speed, and the
  client's prediction is corrected.
- Normal walking keeps the original arithmetic bit for bit.

## Items (`shared/items.ts`)

| Item | Kind | From | Use |
|---|---|---|---|
| Hyena hide | material | hyenas (60%), frayed hyenas (50%) | sell to Biftu (4 coins); crafting |
| Frayed thread | material | frayed hyenas (always) | crafting |
| Healing salve | consumable | Biftu, 10 coins | restores 40 health (H, or Use in the pack) |
| Hide guard | charm | Tsedey: 2 hides, 1 frayed thread, 5 coins | worn in the charm slot: blocking costs 40% less stamina |

- **Loot** is rolled for each player credited with a kill. Shared-credit kills
  (bosses, the frayed hyenas) roll for everyone present.
- **Trading and crafting** are dialogue choices with an `action`
  (`buy` / `sell` / `craft`, see `shared/dialogue.ts`). The server checks
  coins and materials. A trade or craft is all or nothing (one storage
  transaction). On success the conversation goes to `next`; otherwise to
  `fail` ("Ten coins, traveller…").
- **Equipment:** one slot, `charm`. Wear or remove from the pack (I). Only an
  item you carry can be worn.
- **Persistence:** migration 4 adds the `inventory` and `equipment` tables.
  Unsaved preset characters carry their pack between maps in the travel ticket.

## Levels

- **The curve:** level n needs 100 × (n − 1)^1.6 experience. Level 2 at 100, 3 at
  303, 5 at 920, 10 at about 3,370.
- **The cap:** level 10, for now.
- **Health:** maximum health is 100 + 8 per level after the first. The current
  value keeps its proportion when the level rises.
- **Display:** the quest tracker and the pack show the level. A level-up is
  announced.
- **Sources:** experience still comes only from quests. Chapter 1 gives 1,250,
  enough to reach level 5.

## Tests

- **`tests/unit/defence.test.ts`:**
  - the dash step is deterministic, uses dash speed and stops at fences;
  - only granted dash steps are fast;
  - dodge cost, cooldown and invulnerability;
  - blocking and guard breaks;
  - no protection from behind;
  - stamina recovery and its pause while guarding.
- **`tests/unit/inventory.test.ts`:**
  - the level curve;
  - atomic item and coin changes;
  - the whole loop: loot, buy, craft, failed craft, failed sale, wear, use;
  - everything persisting across sessions;
  - presets carrying their pack.
- **Browser (against the test server):**
  - guarding against a hyena (blocked hits, stamina spent);
  - dodging (moved about 3.5 m);
  - buying a salve from Biftu, the pack panel, level 5 with 132 health;
  - using the salve with H.

## Not done (from the directive's Milestone D/E list)

- **Sword:** the animation library has a `Sword_Attack` clip, but there is no
  sword model or weapon definition yet.
- **Enemy variety:** hyena, frayed hyena and the Last Warden. There are no
  ranged or caster enemies.
- **Boss phases:** the Last Warden has one enrage threshold at 50%, not
  distinct phases.
- **Equipment:** no weapon or armour stats, so appearance and stats are still
  separate.
- **Inventory:** no stacking limits or weight, and no drop or trade between
  players.
- **Crafting:** one recipe.
- **XP from kills:** none.
