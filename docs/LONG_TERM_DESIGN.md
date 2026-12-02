# Ashenweave: long-term design (six acts)

**Status: proposal (2026-11-14).** This document plans the campaign beyond
Chapter 1. Only what `docs/WATCHTOWER_PART1.md` and `docs/WATCHTOWER_PART2.md`
describe is built. Everything else here is planned or proposed, and nothing
is canon until the user approves it.

**Sources:**

- `docs/LORE_FRACTURED_AGES.md`: approved lore (the Weavers, the Fracturing,
  seven rings, the Severed Warden, the hybrid time-travel system). It takes
  precedence over this document.
- `docs/GAME_DESIGN_DOCUMENT.md`: the five civilisations and five pillars.
- `docs/ARCHITECTURE_ERAS.md`: eras, unlocks, instances and phasing.
- `shared/dialogue.ts` and `docs/DIALOGUE_AND_LOCALISATION.md`: NPC voices.

**Labels used below:**

- **Built:** described in the WATCHTOWER docs and present in the code.
- **Planned:** follows directly from approved lore or the GDD.
- **Proposal / working name:** new in this document; needs the user's approval.

---

## 1. Fiction and history

Ashenweave is fiction. Its kingdoms, eras, rings, faiths, crafts, calendars
and scripts are invented. The five kingdoms are *inspired by* real cultures
(the Ethiopian Highlands and wider Africa, Japan, China, medieval Western
Europe), but no era, event, ruler or custom in the game is presented as real
history. When an era is "the founding of the highland cities" or "an age of
plague and masks", it is the fictional past of a fictional kingdom.

In-game text and design docs follow the house rule already used in the
WATCHTOWER docs and `shared/dialogue.ts`: invented material is stated as
fiction, and real history is never cited as if the game's lore were part of
it.

### 1.1 Cultural sensitivity

- **Reviewers.** Each kingdom gets at least one cultural reviewer from, or
  with deep knowledge of, the culture that inspires it, before its content is
  locked. Act I's Highland content should be reviewed now, retroactively
  (names, clothing, crafts, the Seven Lamps calendar).
- **No sacred objects or symbols.** No real religious objects, symbols,
  scriptures, liturgy or sacred architecture are copied. Invented faiths
  (the Ember Loom faith) use invented symbols.
- **The Ember Ring stays separate from any real faith,** and (per the lore
  decision) separate from the in-game Ember Loom faith as well. Ember
  powers are presented as craft and fire, not worship.
- **Avoid stereotypes.** No kingdom is "the honourable warriors", "the
  mystics" or "the schemers". Each has farmers, scholars, merchants, rivals,
  humour and internal disagreement. The GDD's warning against reducing
  cultures to stereotypes applies to every quest and costume.
- **Language.** Translations into languages tied to an inspiring culture
  (Amharic is registered, empty) are done by human translators, never by
  machine, as already decided.
- **Real place names and dynasties** are not used for fictional places and
  dynasties.

---

## 2. The campaign at a glance

| Act | Title | Kingdom(s) | Ring(s) recovered | Time Ring facet restored | Status |
|---|---|---|---|---|---|
| I | The Light in the Watchtower | Highland Kingdoms | Time (cracked) | **Gateway**: the Watchtower's own past only | Built in part |
| II | The Kingdom Before the Ruins | Highland Kingdoms | Earth *(proposal; see §4)* | **Wider Gateway**: other Highland ash ruins *(proposal)* | Planned |
| III | The Divided Sky | Eastern Shogunates, Jade Empire | Storm, Life | **Far Gateway** (other kingdoms) and **Glimpse** | Planned |
| IV | The Forgotten Oaths | Western Realms | Veil (the truth-revealing ring) | **Bring Companions** | Planned |
| V | The Unthreaded World | Shattered Territories | Ember *(proposal; see §4)* | **Slow** and **Anchor** *(Anchor is a proposal)* | Planned |
| VI | The Last Weaving | Shattered Territories, every kingdom | Aether | **Aether resonance**: the Time Ring whole | Planned |

The lore doc (§7) plans seven chapters and a finale. The six acts compress
that: Act III covers two kingdoms, and Act VI merges the lore's Chapter 7
(the Shattered Territories and the Severed Warden's age) with the finale's
climax. Act V adds the Shattered Territories' own history before that.

The Time Ring facet order follows lore §5 (another gateway, then Glimpse,
then group travel, then the Aether resonance). *Slow* comes from the lore's
mastery list (§8). *Wider Gateway* and *Anchor* are new and marked as
proposals.

---

## 3. Characters

| Character | Role | Status in the game | Long-term arc *(proposal unless marked)* |
|---|---|---|---|
| **Elder Akilu** | Village elder; main quest-giver | **Built.** Gives The Road Beyond, The Herders' Trail and the Part 2 quests in the Elder's Hall | The anchor of home. Each act begins or ends with Akilu. Akilu gradually becomes the voice of the village in a wider council when the kingdom crowns take an interest in the rings (Act II onwards) |
| **Biftu** | Merchant at the market | **Built** as a quest step in The Road Beyond. No dialogue tree or shop yet | Becomes the player's trade link: the first shop (Act I remainder), then caravan routes to other kingdoms (Act III) and the player economy. A natural contact with the Tinkers of Ash |
| **Wosen** | Storyteller by the fire; connects the player to the herders | **Built** as a quest step in The Road Beyond. The rescued herders live by Wosen's fire after Home Through Time. No dialogue tree yet | Keeper of the Highland oral account of the Fracturing (the famine). Guides the player into the Highland past in Act II. Later collects "accounts" from each kingdom, so the conflicting versions of the catastrophe reach the player through one familiar voice |
| **Tsedey** | Weaver; textile crafting and cultural history | **Built:** a dialogue tree (border patterns, sash colours, Makeda after the pattern loom) | Trainer for textile crafting (Act II). Tsedey's idea that patterns are records parallels the Weavers' thread-script; in later acts Tsedey reads Weaver pattern-cloths that the scholars cannot |
| **Captain Dagmawi** | Village watch; combat trainer; security | **Built:** a dialogue tree (spear use, hyenas, reading telegraphed attacks; a veteran's greeting after the Herders' Trail) | Combat skills trainer when that track exists (Act II). Leads village defence when the Unthreaded reach the present (Act V). A pragmatic counterweight to the scholars |
| **Scholar Saba** | Inscriptions, temporal anomalies, astronomy and seasons | **Built:** a dialogue tree (thread-script, the stars running late, the tower light; the ring after Part 1; the loom after the First Crossing) | Lead NPC of Act III: the "stars running late" become the Divided Sky. Saba researches Glimpse and opens contact with the Jade Empire's archives |
| **The Last Warden** | First boss: the Watchtower Guardian, last protector of the Time Ring | **Built** as the Watchtower Guardian (in-game name "The Last Warden") | Defeated in Act I. Returns only as memory: Glimpse (Act III) lets the player see its stand in the gap. Whether it was once Warden Amare stays unconfirmed (Amare's warning foreshadows it) |
| **The Severed Warden** | Antagonist | **Not built.** No appearance in the WATCHTOWER docs | Appears across acts as a silhouette, then through contradictory accounts. Identity and motive stay open until Act VI (see §6) |

Act I also has era NPCs (built): Warden Amare, Loom-Keeper Makeda,
Gate-Guard Selam, and the herders Gemechu, Ayantu and Dawit.

---

## 4. The seven rings

From lore §3. Powers are **proposed** there and remain proposed here. Kingdom
placements marked *proposal* are new in this document.

| Ring | Thread | Exploration (proposed) | Combat (proposed) | Placement | Act |
|---|---|---|---|---|---|
| Time | The warp | Gateways; later Glimpse | Brief slow | Highland Kingdoms, the Watchtower, Age of the Loom-Wardens (**decided**) | I, restored across all acts |
| Earth | Stone, roots, weight | Raise and lower stone | Stone shield, tremor | Highland Kingdoms *(proposal; lore suggested possibly the Shattered Territories)* | II |
| Storm | Wind, weather, motion | Wind-leaps; clear mist | Knock-back, lightning | Eastern Shogunates, a coastal war-age (lore proposal) | III |
| Life | Growth, healing | Wake plants; read the last moments of the dead | Heals, wards | Jade Empire, an age of drought (lore proposal) | III |
| Veil | Hiding, dream, secrets | See hidden paths and spirits; pass unseen | Stealth, confusion | Western Realms, an age of plague and masks (lore proposal) | IV |
| Ember | Fire, warmth | Light the dark; rekindle ash-stone mechanisms; burn away blight | Burning strikes | Shattered Territories *(proposal; lore leaves it unplaced)* | V |
| Aether | The space between threads | Short teleports; phase through thin places | Resonance with the other rings | Hidden; assembled when the other six are held (lore) | VI |

**Why Earth in the Highlands, and Ember in the Territories (proposal).** The
lore doc's chapter table puts the Ember Ring in Chapter 2 in the Highlands,
but its later decisions leave Ember unplaced and keep it separate from the
Highland Ember Loom faith. Putting Ember in the faith's own kingdom invites
players to read the ring as the faith's relic. Earth fits "The Kingdom
Before the Ruins" (foundations, sunken stairs) and the lore's own revisit
example (the Earth Ring raises the Loom-Wardens' sunken stair). Ember's
"burn away blight" fits the Shattered Territories' corrupted land. The user
should choose; either works mechanically.

**The truth-revealing ring.** The user's brief places a truth-revealing ring
in the Western Realms. This document treats it as the **Veil Ring** (secrets,
hidden paths), extended with a proposed mastery use, *Unmask*: revealing
illusions and false appearances. This is an interpretation for approval, not
a new eighth ring.

---

## 5. The acts

### Act I: The Light in the Watchtower

**Premise.** Herders vanish. The trail leads to the Forgotten Watchtower and
its strange light. The Guardian beneath it, blamed for the disappearance,
falls; the Broken Hour reveals it was holding a tear in time shut. The
cracked Time Ring opens the Watchtower's own past, where the player finds
the herders and hears a warden's warning about the coming Fracturing.

- **Kingdom:** Highland Kingdoms.
- **Eras:** the present; the Age of the Loom-Wardens.
- **Ring:** the Time Ring, cracked. **Facet:** Gateway, limited to the
  Watchtower's past.
- **Key NPCs:** Akilu, Biftu, Wosen, Tsedey, Dagmawi, Saba; Amare, Makeda,
  Selam; Gemechu, Ayantu, Dawit.
- **Signature boss:** the Last Warden (the Watchtower Guardian).

**What exists (built):**

| Area | Built content |
|---|---|
| Maps (6 scenes) | Highland village, Elder's Hall, Highland wilderness, the Forgotten Watchtower (present ruin), the sanctum (private instance), the Watchtower in the Age of the Loom-Wardens (private instance) |
| Quests (6) | The Road Beyond; The Herders' Trail; The First Crossing; The Lost Herders; The Warden's Warning; Home Through Time |
| Instanced encounters (2) | The Guardian in the sanctum (400 health solo, +60% per extra player; cone sweeps, ground slams, faster below half health, resets on wipe); three frayed hyenas in the era copy (shared credit) |
| Systems | Era registry; story requirements (`anyOf`, `allOf`, `not`); per-character unlocks (`ring:time-cracked`, `era:loom-wardens`); story-gated exits; direct-join refusal; private instances keyed by party or player; parties of up to 4; helpers without story credit; reconnection (20 s server hold); per-character phasing of NPCs and features; dialogue trees with server-checked choices; localisation keys; the crossing cinematic (CSS only) |
| Tests | Unit and integration suites for the Watchtower and the crossing, plus real-browser runs (see the WATCHTOWER docs) |

**What remains for Act I (planned):**

- **Loot, inventory and equipment.** The GDD's first vertical slice ends with
  the player improving their equipment. The WATCHTOWER docs list coins and
  experience as rewards, but no inventory or equipment system.
- **Known limits from Part 2:** herders don't follow the player; no goats;
  wardens wear the Highland tunic (no era costume); the pattern loom is not
  modelled; banners are single-sided.
- **Audio.** The crossing fires sound hooks, but the game has no audio.
- **Dialogue trees for Akilu, Biftu and Wosen,** who currently speak only
  through quests.
- **A Biftu shop,** once inventory exists.
- **Severed Warden silhouette** in the Broken Hour or the seam, as lore §6
  allows *(proposal; optional)*.
- **Cultural review** of the Highland content, and the human Amharic
  translation.

**Scope note:** complete as a story. The remaining work is systems (items)
and polish, not new maps.

### Act II: The Kingdom Before the Ruins

**Premise.** The Watchtower was one loom-hall among several. Wosen's oldest
story says the Highland cities were built on stone that was "already old".
With the Time Ring steadier, the player reaches the eras of other Highland
ash ruins: the founding of the highland cities, and the great famine that
the Highland account blames for the Fracturing. The Earth Ring lies in the
foundations of a city that does not exist in the present. The kingdom crowns
learn that rings exist, and politics begins.

- **Kingdom:** Highland Kingdoms (a second region beyond the village).
- **Eras:** the founding of the highland cities; the great famine (both
  named as examples in lore §4; final names are *working names*).
- **Ring:** Earth *(proposal)*. **Facet:** Wider Gateway, to other Highland
  ash ruins *(proposal)*.
- **Key NPCs:** Wosen (guide), Tsedey (crafting), Dagmawi (training),
  Akilu; a crown envoy *(proposal)*; the Keepers of the Loom as first
  allies (lore).
- **Signature encounter *(working name: "The Mason of the Hungry Years")*:**
  an Unthreaded builder fused with a city's foundation in the famine era.
  The arena is a half-sunk plaza; the player uses the Earth Ring to raise
  platforms out of the boss's slam zones. The first Unthreaded the player
  fights, and the first glimpse of the Severed Warden's influence.
- **Systems introduced:**
  - ring abilities as a framework (exploration first, then combat), and the
    **ring mastery** track (lore §8);
  - **echo quests** in eras and hidden Weaver shrines;
  - **gathering and textile crafting v1** with Tsedey (dyes, sashes, cloth;
    cosmetics and minor stats);
  - the **combat skills** track with Dagmawi;
  - first **revisit** payoff: the Earth Ring raises the sunken stair in the
    Age of the Loom-Wardens.
- **Scope note:** 1 new present-day region (a highland town and its
  wilderness), 2 era maps, about 10 main and 8 optional quests, 2–3
  instanced encounters.

### Act III: The Divided Sky

**Premise.** Saba's "stars running late" was not an error: the sky is
running at different times over different kingdoms, as the tear widens. The
player travels east and finds the Eastern Shogunates and the Jade Empire
keeping calendars that no longer agree. The Storm Ring lies in a coastal
war-age; the Life Ring in an age of drought. In the Jade Empire's archives
the player learns that **the Fracturing was not the first attempt to alter
time**: an earlier, smaller attempt left a scar that the archives recorded
and later hid. Who made it stays unclear (*proposal*: the records describe
it, but not its makers).

- **Kingdoms:** Eastern Shogunates; Jade Empire.
- **Eras:** a coastal war-age (Shogunates) and an age of drought (Jade
  Empire), both from lore §4; an archive era *(working name: "The First
  Unweaving")*, reached only through the restored Glimpse.
- **Rings:** Storm and Life. **Facets:** Far Gateway (gateways in other
  kingdoms) from Storm; Glimpse (seeing a place's past from the present)
  from Life *(pairing is a proposal)*.
- **Key NPCs:** Saba (lead), Biftu (caravans east); a Shogunate clan heir
  and a Jade archivist *(working roles; names need cultural review)*; the
  Tinkers of Ash as rivals.
- **Signature encounter *(working name: "The Eye of the Divided Sky")*:**
  on a temple roof over the burning coast, the sky splits into two times.
  Each half has its own weather and enemies; the Storm Ring clears the mist
  between them and wind-leaps the gap.
- **Systems introduced:**
  - **travel between kingdoms** (roads, a sea route);
  - **mounts** *(proposal: one regional mount per kingdom; travel speed
    only, no combat)*;
  - **faction reputation** (Keepers, Tinkers, crowns);
  - **crafting tier 2**: a second craft *(proposal: smithing or ink and
    paper, with Biftu's trade goods)*;
  - **Glimpse** as a rendering feature (ghost overlays of the same place in
    another era, using the `place` field).
- **Scope note:** the largest act. 2 present-day regions (one per kingdom),
  3 era maps, about 18 main and 14 optional quests, 4–5 instanced
  encounters. **Risk:** two new kingdoms at once. It can be split into
  III-a (Shogunates) and III-b (Jade Empire) and shipped separately.

### Act IV: The Forgotten Oaths

**Premise.** The Western Realms are bound by oaths: royal houses, knightly
orders and merchant guilds sworn to one another for centuries. The Veil Ring
lies in an age of plague and masks, where everyone hid their face. It
reveals what is true, and in the Western Realms that means revealing which
oaths were broken and which were never sworn. The Western account says the
Fracturing came from a war. The Veil Ring shows the player a fragment of the
Severed Warden that contradicts what the Keepers have claimed.

- **Kingdom:** Western Realms.
- **Eras:** an age of plague and masks (lore §4; *working name: "The Masked
  Years"*).
- **Ring:** Veil (the truth-revealing ring). **Facet:** Bring Companions.
- **Key NPCs:** Dagmawi (a sworn guard who takes oaths seriously); Akilu (the
  Highland council's response); a Western royal house and a merchant guild
  *(working)*.
- **Signature encounter *(working name: "The Masked Court")*:** a trial in a
  plague-era hall. Masked nobles attack; only some are real. The Veil Ring's
  *Unmask* shows which are illusions and which are lying. A party encounter
  that rewards communication.
- **Systems introduced:**
  - **guilds** (rosters, a guild hall, guild quests);
  - **group travel** through gateways (guests without the unlock, as lore §9
    describes);
  - **player trading** and the first player market (Biftu as broker);
  - **divergent crown questlines** (lore §6), each personal to the
    character, never rewriting the shared world;
  - a first **dungeon** for a full party.
- **Scope note:** 1 present-day region, 1–2 era maps, about 12 main and 10
  optional quests, 3–4 instanced encounters including one dungeon.

### Act V: The Unthreaded World

**Premise.** The tear widens enough that the Unthreaded reach the present.
The Shattered Territories are where it is worst, but they are not only a
wound: they have their own peoples, older wars and migrations. The player
learns that history and finds the Ember Ring in the age before the land
broke, where the Territories' past and present are different landscapes.

- **Kingdom:** Shattered Territories; Unthreaded incursions in every
  kingdom's present.
- **Eras:** before the land broke (lore §4; *working name: "The Unbroken
  Land"*); an older Territories age of their own *(working name: "The Long
  Migration")*.
- **Ring:** Ember *(proposal)*. **Facets:** Slow (the Time Ring's combat
  use), and Anchor *(proposal: hold a thin place steady, so Territories
  gateways reaching several ages stay open for a group)*.
- **Key NPCs:** Dagmawi (village defence), Wosen (the Territories' own
  storytellers as peers), Tsedey; Territories leaders *(working)*.
- **Signature encounter *(working name: "The Many-Aged")*:** an Unthreaded
  who exists in several ages at once. Each phase shifts the arena into
  another era. Run as an open-world regional event in the Territories, and
  as an instanced story fight.
- **Systems introduced:**
  - **regional events** and **world bosses**;
  - **multi-age gateways** at the Territories crossroads (lore §4);
  - **crafting tier 3** *(proposal: Ember-worked masterwork items)*;
  - **defence events** in present-day villages (shared world events,
    append-only, per lore §10).
- **Scope note:** 1–2 present-day regions, 2 era maps, about 14 main and 12
  optional quests, 4 instanced encounters plus 1–2 open-world events.

### Act VI: The Last Weaving

**Premise.** With six rings held, the Aether resonance forms and the Time
Ring is made whole. The player reaches the Severed Warden's age: the last
hour of the Weavers, when the warp was pulled back. The conflicting accounts
(famine, war, a single death) are finally weighed. The player chooses to
mend, cut or reweave, a choice expressed through each character's story, not
by rewriting the shared world (lore §7, §10).

- **Kingdoms:** Shattered Territories, with final gateways from every
  kingdom.
- **Eras:** the Severed Warden's age *(working name: "The Last Hour of the
  Weavers")*.
- **Ring:** Aether. **Facet:** Aether resonance; the Time Ring whole.
- **Key NPCs:** all of the village cast; the faction leaders; the Severed
  Warden.
- **Signature encounter:** the Severed Warden. *(Proposal:)* a solo or party
  story version, and a larger group version for guilds. The fight uses every
  ring once, as a culmination rather than a test of all mechanics at once.
- **Systems introduced:**
  - **endgame**: era revisits with all rings, mastery completion, harder
    revisit variants of earlier encounters;
  - **larger group content** (raid-size, if the party cap grows beyond 4);
  - **seasonal content** hooks (GDD Milestone 6).
- **Scope note:** 1 new region, 1–2 era maps, about 10 main quests,
  2–3 instanced encounters.

---

## 6. Progression arc

The lore's four tracks (§8) grow across acts:

| Act | Character level | Combat skills | Equipment and crafting | Ring mastery | Social |
|---|---|---|---|---|---|
| I | Built: experience and coins | Built: spear attacks | Planned: first loot and equipment | Cracked Time Ring (gateway only) | Built: parties of 4 |
| II | Highland gear tier | Track opens with Dagmawi | Gathering; textile crafting v1 | Mastery opens; Earth | Keepers allies |
| III | Two kingdoms' tiers | Regional techniques | Crafting tier 2; trade | Storm, Life; Glimpse | Faction reputation |
| IV | Western tier | Group roles matter | Player trading | Veil; Bring Companions | Guilds; dungeons |
| V | Territories tier | Advanced techniques | Crafting tier 3 | Ember; Slow, Anchor | Regional events, world bosses |
| VI | Cap | Mastery of builds | Endgame sets | Aether; Time Ring whole | Large-group finale |

**Severed Warden reveal pacing (proposal):**

| Act | What the player learns |
|---|---|
| I | At most a silhouette (not built) |
| II | Unthreaded serve someone; a silhouette in the famine era |
| III | The Keepers' and Tinkers' accounts disagree; the archives hint at an older attempt |
| IV | The Veil Ring shows a true fragment, which contradicts both factions |
| V | The Warden speaks, without saying who they were |
| VI | Identity and motive revealed |

---

## 7. Eras and revisits

- **Each era is a place-and-time pair.** Maps carry `era` and `place`, so
  the same place can exist in several eras (built for the Watchtower).
- **Eras are echoes** (lore §10). What a player does in an era changes their
  story state, never the shared present.
- **Revisiting with new rings** is the main long-term loop. Each act adds
  rings that open earlier eras further:

| Era | Revisit with | Opens *(examples; proposals except where lore names them)* |
|---|---|---|
| Age of the Loom-Wardens | Earth | The sunken stair (lore example) |
| Age of the Loom-Wardens | Veil | A hidden door (lore example) |
| Age of the Loom-Wardens | Life | The last moments of a warden in the court |
| Founding of the highland cities | Storm | Wind-leaps to the unfinished upper walls |
| Coastal war-age | Veil | The spy's route through the clan house |
| Any era | Glimpse (Time) | Seeing it from the present without crossing |

- **Design rule:** every era map is built with sealed areas for later rings
  from the start. Gating uses the existing `requires` on exits, features and
  interactions, so revisit content is data, not new code.
- **Instancing.** Story encounters stay private instances (built). Era maps
  for shared exploration may become shared rooms once they are larger than a
  single story set piece (lore §9). The Age of the Loom-Wardens is currently
  instanced on purpose.
- **Group travel.** Today, each traveller needs their own unlock at the seam.
  Bring Companions (Act IV) is the planned relaxation.

---

## 8. Production order and risks

### 8.1 What to build next (recommended)

1. **Finish Act I systems:** inventory, loot and equipment; a Biftu shop;
   dialogue trees for Akilu, Biftu and Wosen; basic audio on the existing
   hooks.
2. **Cultural review of Act I** before more Highland content.
3. **Ring ability framework and mastery track,** using the Time Ring
   (Glimpse could be prototyped early on the Watchtower, since both eras
   exist).
4. **Gathering and textile crafting v1** with Tsedey.
5. **Act II, one Highland region deep,** before any second kingdom (GDD
   guardrail: build one complete region before expanding).
6. **Only then** Act III, possibly split by kingdom.

### 8.2 What to avoid

- **Empty kingdoms.** Do not build five present-day kingdoms as shells
  awaiting content. A kingdom appears on the atlas only when it has a
  finished region, quests and people. The atlas already hides locked eras;
  keep doing the same for kingdoms.
- **Era sprawl.** Two or three eras per kingdom at most. Each era costs a
  map, costumes and lighting.
- **MMO systems before players.** Guilds, markets and world bosses need a
  population. Build them when the player count justifies them (Acts IV–V).
- **Ring powers that break maps.** Wind-leaps, phasing and teleports must be
  designed in from the first map that allows them, with server-validated
  movement, not retrofitted.
- **Rewriting the shared world.** Every story change stays per character
  (phasing) or append-only (world events).
- **Revealing the Severed Warden early.**
- **Stereotyped kingdoms or borrowed sacred material** (§1.1).

### 8.3 Risks

| Risk | Effect | Mitigation |
|---|---|---|
| Art cost per kingdom and era | Each needs architecture, costumes, NPC bodies | Reuse one place across eras (as the Watchtower does); period costume sets per kingdom, not per era |
| Party cap of 4 | Limits guild and finale content | Decide before Act IV whether larger groups are needed |
| Act III doubling | Two kingdoms in one act | Split into III-a and III-b |
| Lore drift | Later acts contradict approved lore | Each act's outline is reviewed against `LORE_FRACTURED_AGES.md` before building |
| Cultural missteps | Harm and loss of trust | Reviewers per kingdom (§1.1) |
| No inventory yet | Crafting, trading and loot all wait on it | Build it next |

---

## 9. Open questions for the user

1. **Act II ring:** Earth (this document's proposal) or Ember (the lore
   doc's chapter table)? Where should the other go?
2. **The truth-revealing ring:** is it the Veil Ring, with a proposed
   *Unmask* use, as assumed here?
3. **Act III:** keep both eastern kingdoms in one act, or split it?
4. **The first attempt to alter time** (Jade archives): who made it, and
   should the player ever learn?
5. **Time Ring facets:** approve *Wider Gateway* (Act II) and *Anchor*
   (Act V), and the Storm–Far Gateway and Life–Glimpse pairing.
6. **Era and boss working names:** The Mason of the Hungry Years, The Eye of
   the Divided Sky, The Masked Court, The Many-Aged, The First Unweaving,
   The Masked Years, The Unbroken Land, The Long Migration, The Last Hour of
   the Weavers.
7. **The Last Warden and Amare:** may the story ever confirm the link, or
   leave it to players?
8. **Mounts:** wanted, and if so, travel-only?
9. **Group size:** raise the party cap for guild and finale content?
10. **The Weavers' catastrophe:** the private truth (lore §11 asks for it
    before Chapter 2 writing; Act II needs it).
