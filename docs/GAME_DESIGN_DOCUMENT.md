# ASHENWEAVE
## Game Design Document & Technical Development Roadmap

**Version:** 0.1  
**Status:** Initial design direction established  
**Genre:** Persistent multiplayer fantasy action RPG  
**Platform:** Browser-first  
**Perspective:** Top-down 2D  
**Art Direction:** Detailed Illustrated Realism  
**Engine:** Phaser 4  
**Language:** TypeScript  

---

# PART I — GAME VISION

## 1. High-Level Concept

Ashenweave is a persistent multiplayer fantasy action RPG set in an expansive world containing interconnected kingdoms, ancient civilizations, forgotten territories, and powerful supernatural forces.

Players create adventurers, explore different civilizations, develop their combat abilities, acquire equipment, discover hidden histories, complete quests, and cooperate with other players.

The game combines:

- The exploration and environmental storytelling of The Elder Scrolls.
- The multiplayer community, regional identity, and cooperative encounters of World of Warcraft.
- The discovery, puzzles, and adventure of Zelda.
- An original fantasy universe with distinctive civilizations, characters, mythology, and history.

Ashenweave should establish its own identity rather than directly reproduce any existing game.

### Core Vision

Create a world players want to explore, characters they want to develop, and a multiplayer community they want to return to.

## 2. Five Creative Pillars

### Exploration
Every region should contain meaningful discoveries, hidden locations, environmental storytelling, secrets, and optional adventures.

### Identity
Characters should have distinct origins, appearances, cultural backgrounds, fighting styles, and personal stories.

### Progression
Players should develop their characters through experience, abilities, equipment, exploration, and achievements.

### Community
Players should be able to cooperate, form parties, establish guilds, trade, and participate in challenging group encounters.

### Living World
NPCs, creatures, settlements, kingdoms, and world events should make the environment feel inhabited.

---

# PART II — WORLD DESIGN

## 3. World Structure

**Official decision: Hybrid world structure.**

Ashenweave will use interconnected regions with seamless travel within individual regions.

The world will be organized into large geographical territories. Each territory can contain towns, villages, wilderness, dungeons, caves, landmarks, and smaller settlements.

Travel between major territories may use roads, ships, mountain passes, gates, or other appropriate transitions.

### World organization

World
- Kingdoms and territories
  - Major cities
  - Villages and settlements
  - Wilderness areas
  - Dungeons and caves
  - Landmarks and ruins
  - Regional encounters

This approach allows the world to feel connected without requiring one enormous continuously loaded map.

## 4. Initial Civilization Concepts

These are working creative concepts, not finalized lore or geographical names.

### The Highland Kingdoms
Inspired by historic Ethiopian and broader African civilizations.

Potential characteristics:
- Ancient highland cities.
- Royal guards and warrior traditions.
- Mountain fortresses and monasteries.
- Historic dynasties and royal rivalries.
- Ancient manuscripts and forgotten civilizations.

### The Eastern Shogunates
Inspired by historical Japanese cultures.

Potential characteristics:
- Samurai houses and rival clans.
- Mountain temples.
- Forest settlements.
- Traditional warrior disciplines.
- Political alliances and territorial conflicts.

### The Jade Empire
Inspired by historical Chinese dynasties.

Potential characteristics:
- Imperial cities and palaces.
- Martial arts traditions.
- Scholars and imperial officials.
- Ancient dragons and mythology.
- Complex political structures.

### The Western Realms
Inspired by European medieval civilizations.

Potential characteristics:
- Feudal kingdoms.
- Knights and fortified castles.
- Merchant guilds.
- Religious and political institutions.
- Competing royal houses.

### The Shattered Territories
An original fantasy frontier.

Potential characteristics:
- Forgotten civilizations.
- Corrupted landscapes.
- Dangerous creatures.
- Ancient ruins.
- Legendary bosses.
- Unexplored territories.

Each civilization should have original architecture, political systems, characters, histories, equipment, and traditions.

Cultural inspiration should be researched and treated respectfully rather than reduced to stereotypes.

## 5. Environmental Design

Each region should communicate its identity through:

- Terrain and vegetation.
- Architecture and building materials.
- Lighting and atmospheric effects.
- Music and ambient sounds.
- NPC appearances and clothing.
- Regional creatures and enemies.
- Local stories and quests.

The world should reward players for looking beyond the main roads.

---

# PART III — CHARACTER DESIGN

## 6. Character Identity

Characters will be defined through several independent systems.

### Character identity
Determines appearance, origin, background, and narrative identity.

### Combat specialization
Determines weapons, combat abilities, and fighting techniques.

### Progression
Determines experience, attributes, skill development, and unlocks.

### Equipment
Determines weapons, armor, accessories, and visual customization.

Characters should not be permanently restricted to a single weapon or fighting style simply because of their appearance.

## 7. Character Progression

**Official decision: Hybrid progression.**

Character origins and classes establish an initial identity, while players retain meaningful control over their skills, equipment, and development.

Potential starting archetypes:

- Warrior
- Guardian
- Ranger
- Spellcaster
- Assassin

These are preliminary gameplay archetypes, not finalized classes.

Players should be able to customize their builds within reasonable gameplay boundaries.

Examples:

- A Guardian specializing in spear-and-shield defense.
- A Warrior specializing in heavy weapons.
- A Ranger specializing in ranged attacks.
- A Spellcaster specializing in elemental magic.
- An Assassin specializing in mobility and precision.

## 8. Character Roster

The initial playable character is the Female Royal Guard.

Future character concepts include:

- Ethiopian-inspired warriors.
- Samurai.
- Chinese dynasty-inspired warriors.
- European knights.
- Original fantasy characters.

A reusable character system should support different artwork, directional presentations, animations, equipment, and combat styles without requiring separate networking implementations.

---

# PART IV — COMBAT DESIGN

## 9. Combat Philosophy

**Official decision: Action-RPG combat.**

Combat should be responsive and real-time, while retaining tactical decisions through abilities, positioning, cooldowns, and equipment.

### Core mechanics

- Directional movement.
- Basic attacks.
- Weapon-specific attacks.
- Dodging and defensive movement.
- Special abilities.
- Cooldowns.
- Health and damage.
- Enemy attack patterns.
- Boss encounters.

### Combat progression

Stage 1:
- Basic attack.
- Attack cooldown.
- Hit detection.
- Health and damage.

Stage 2:
- Weapon-specific abilities.
- Defensive actions.
- Enemy AI.
- Combat feedback and effects.

Stage 3:
- Character builds.
- Ability combinations.
- Group combat.
- Boss mechanics.

### Multiplayer combat

The server must validate combat actions.

The client may display immediate visual feedback, but the server determines whether an attack is valid, whether it hits, and what consequences follow.

Damage, cooldowns, enemy health, and important combat outcomes must not depend on untrusted client calculations.

---

# PART V — GAMEPLAY SYSTEMS

## 10. Exploration

Players should be encouraged to explore through:

- Hidden treasures.
- Secret locations.
- Environmental puzzles.
- Ancient ruins.
- Regional discoveries.
- Collectible materials.
- Lore and historical artifacts.

Exploration should be rewarding without requiring every player to complete every optional activity.

## 11. Quests and Storytelling

Potential quest categories:

- Main storyline quests.
- Regional storylines.
- NPC quests.
- Exploration quests.
- Hunting and collection quests.
- Dungeon quests.
- Cooperative challenges.

Quests should have meaningful objectives and rewards.

Eventually, quest progression should persist between play sessions.

## 12. NPCs and Enemies

NPC categories:
- Merchants.
- Blacksmiths.
- Quest givers.
- Guards.
- Trainers.
- Civilians.
- Faction representatives.

Enemy categories:
- Wildlife and hostile creatures.
- Bandits and soldiers.
- Supernatural creatures.
- Elite enemies.
- Dungeon guardians.
- World bosses.

NPC and enemy behavior should be introduced incrementally.

## 13. Inventory and Equipment

The initial inventory system should support:

- Weapons.
- Armor.
- Accessories.
- Consumables.
- Materials.
- Quest items.

Equipment should influence gameplay and appearance.

Future systems may include:
- Item rarity.
- Crafting.
- Gathering.
- Trading.
- Equipment upgrades.
- Character cosmetics.

## 14. Multiplayer and Social Features

Long-term multiplayer features:

- Player parties.
- Guilds.
- Friends.
- Trading.
- Cooperative dungeons.
- Boss encounters.
- Regional events.
- Player communication.
- Persistent player progression.

These systems should be introduced after the core multiplayer foundation is stable.

---

# PART VI — ART AND AUDIO DIRECTION

## 15. Visual Identity

**Official decision: Detailed Illustrated Realism.**

Ashenweave should use detailed illustrated characters and richly designed environments: painterly but believable, with natural materials, consistent lighting and readable top-down gameplay. `docs/ART_BIBLE.md` defines the visual direction in detail and takes precedence on visual matters.

### Character artwork
- Readable silhouettes.
- Distinctive armor and equipment.
- Directional presentation.
- Consistent proportions.
- Idle, walking, attacking, and other animations.

### Environment artwork
- Detailed terrain.
- Distinctive regional architecture.
- Trees, rocks, buildings, and decorative objects.
- Layered environmental elements.
- Consistent lighting and perspective.

### Visual consistency
Characters, environments, effects, and interface elements must feel like parts of the same artistic universe.

The art bible (`docs/ART_BIBLE.md`) must be followed for every asset; `docs/ART_PIPELINE.md` defines how assets are produced.

## 16. Audio

Future audio systems should include:

- Regional music.
- Ambient environmental sounds.
- Weapon sounds.
- Combat effects.
- Creature sounds.
- NPC dialogue.
- UI feedback.

Different kingdoms should have recognizable musical and environmental identities.

---

# PART VII — TECHNICAL ARCHITECTURE

## 17. Current Technology

| Component | Technology |
|---|---|
| Game client | Phaser 4 |
| Programming language | TypeScript |
| Development environment | VS Code |
| AI coding assistance | Claude |
| Multiplayer server | Node.js |
| Multiplayer framework | Colyseus 0.18.x |
| Map editor | Tiled |
| Build tooling | Vite |
| Future persistent database | PostgreSQL |

## 18. Architecture Principles

### Server authority
The server controls player movement, collision, combat validation, important world interactions, and persistent gameplay outcomes.

### Separation of concerns
Character rendering, networking, game rules, map rendering, and persistence should remain separate systems.

### Shared definitions
Common world data and protocol definitions should be shared between client and server where appropriate.

### Data-driven content
Characters, maps, items, enemies, and abilities should use reusable definitions rather than duplicated hardcoded logic.

### Incremental development
Each major feature should be introduced in small, testable stages.

### Scalability
The architecture should eventually support regional loading, multiple multiplayer rooms, entity interest management, and persistent player data.

## 19. Proposed Architecture

### Client
- World rendering.
- Character rendering and animation.
- Camera and controls.
- HUD and interface.
- Inventory and character screens.
- Network communication.
- Audio and visual effects.

### Server
- Player sessions.
- Movement validation.
- Collision validation.
- Combat validation.
- Enemy and NPC state.
- Multiplayer room management.
- World interactions.

### Shared
- World dimensions.
- Collision definitions.
- Character definitions.
- Item definitions.
- Facing directions.
- Network message types.
- Gameplay constants.

### Persistence — Future
- User accounts.
- Character records.
- Inventory.
- Equipment.
- Experience and progression.
- Quest completion.
- Economy and trading records.

PostgreSQL should be introduced when account-based persistence becomes an active development requirement.

---

# PART VIII — DEVELOPMENT ROADMAP

## 20. Milestone 1: Multiplayer Foundation

**Status: Initial implementation completed; stabilization in progress.**

Existing functionality:
- Top-down rendering.
- Multiplayer movement.
- Server-authoritative coordinates.
- Character rendering.
- Royal Guard artwork.
- Four-direction presentation.
- Basic idle and walking animation.
- Visual spear attack.
- Player names.
- Multiplayer synchronization.

Remaining stabilization work:
- Remote interpolation.
- Server-authoritative facing.
- Disconnect cleanup.
- Unique player identities.
- Shared world definitions.
- Server-controlled character selection.

Completion criteria:
- Two players can move reliably.
- Characters face correctly.
- Remote movement is smooth.
- Disconnects clean up correctly.
- Character selection is validated by the server.
- Existing functionality remains intact.

## 21. Milestone 2: First Playable RPG

Features:
- Character selection interface.
- Health system.
- Server-validated attacks.
- Hit detection and damage.
- Basic enemy AI.
- Player death and respawning.
- Weapon definitions.
- Basic equipment.
- Inventory foundation.

Completion criteria:
A player can enter the world, fight enemies, take damage, collect rewards, and develop their character.

## 22. Milestone 3: First Kingdom

Features:
- Tiled-to-Phaser map pipeline.
- First village.
- Surrounding wilderness.
- Buildings and environmental props.
- NPCs.
- Merchant.
- Quest giver.
- Basic quest system.
- One dungeon.
- One regional boss.

Completion criteria:
A player can explore a complete small region, interact with NPCs, complete a quest, and defeat a boss.

## 23. Milestone 4: Persistent Multiplayer

Features:
- User accounts.
- Saved characters.
- Persistent inventory.
- Character progression.
- Parties.
- Basic trading.
- Persistent quests.
- Multiplayer social infrastructure.

Completion criteria:
Players can leave the game and return to their saved characters and progress.

## 24. Milestone 5: Expanding the World

Features:
- Additional kingdoms.
- Regional transitions.
- More character archetypes.
- More enemies and bosses.
- Additional quests.
- Regional music and environments.
- More equipment and abilities.
- Guilds and cooperative encounters.

Completion criteria:
Ashenweave becomes an expanding multiplayer world with distinct regions and meaningful player progression.

## 25. Milestone 6: Long-Term Live World

Potential features:
- Large-scale regional events.
- Advanced guild systems.
- World bosses.
- Crafting and gathering.
- Player economy.
- Seasonal content.
- Advanced dungeons.
- Additional storylines.
- New civilizations and territories.

This milestone is a long-term ambition, not a requirement for the first playable release.

---

# PART IX — FIRST PLAYABLE EXPERIENCE

## 26. The Forgotten Watchtower

The first complete gameplay experience should be a small adventure in the Highland Kingdoms.

### Beginning
The player enters a small village and meets its inhabitants.

### Discovery
A villager requests an investigation of an abandoned watchtower.

### Exploration
The player travels through nearby wilderness, encounters hostile creatures, and discovers traces of an ancient civilization.

### Combat
The player fights enemies and collects materials.

### Cooperation
Other players can join the adventure and help defeat the watchtower guardian.

### Resolution
The player returns to the village, receives rewards, and improves their equipment.

### Systems demonstrated

- Character selection.
- Movement.
- Maps.
- NPC interaction.
- Quests.
- Combat.
- Enemies.
- Loot.
- Equipment.
- Multiplayer cooperation.
- Boss encounters.

The Forgotten Watchtower is the first vertical slice: a small but complete demonstration of the intended Ashenweave experience.

---

# PART X — DEVELOPMENT RULES

## 27. Project Guardrails

1. Do not introduce large features before their underlying systems are stable.
2. Do not replace working multiplayer systems without a clear technical reason.
3. Keep the server authoritative.
4. Keep character rendering independent of networking.
5. Preserve original artwork and reference assets.
6. Avoid unnecessary dependencies.
7. Use Tiled for visual world construction.
8. Build one complete region before expanding the map.
9. Test every major change.
10. Do not commit or push without explicit approval.

## 28. Definition of Success

Ashenweave should eventually allow players to:

- Create and develop unique characters.
- Explore multiple interconnected civilizations.
- Discover hidden locations and forgotten histories.
- Fight enemies using responsive action-RPG combat.
- Complete meaningful quests.
- Acquire and customize equipment.
- Cooperate with other players.
- Participate in challenging encounters.
- Return to a persistent world with saved progress.

The ultimate goal is not simply to create a large game.

It is to create a coherent fantasy universe with a recognizable identity, memorable characters, meaningful exploration, and a multiplayer experience worth returning to.

**ASHENWEAVE — A WORLD OF KINGDOMS, LEGENDS, AND FORGOTTEN POWERS.**