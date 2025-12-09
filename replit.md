# D&D AI Tabletop

## Overview

This project is an AI-powered Dungeons & Dragons tabletop application designed to enhance the D&D 5e gaming experience. It integrates traditional gameplay with AI assistance, offering features such as character creation, game session management, and an AI Dungeon Master. The application provides access to comprehensive D&D 5e API resources (Open5e, dnd5eapi) for spells, monsters, classes, races, equipment, and magic items. Players can create characters, join AI-driven game sessions, interact with an AI DM via chat, and visualize gameplay on a hex-based grid map. Key ambitions include providing a robust solo play experience with procedural map generation, turn-based combat, and a fully functional character and inventory system adhering to D&D 5e rules.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Framework**: React 18 with TypeScript and Vite.
**UI**: Shadcn/ui (Radix UI) with a fantasy-themed design (parchment, medieval fonts, dark wood/gold palette) and Tailwind CSS v4.
**State Management**: TanStack Query for server state, local React state for UI, session storage for persistence.
**Routing**: Wouter.
**Key Pages**: Home, Character Creator (multi-step wizard), Game Table (hex grid, chat, initiative, compendium), Solo Play, Trade Skills (Bunny Berry Hills crafting zone).
**Major Components**: HexGrid (Canvas-based), ChatInterface (AI DM integration), Compendium (searchable D&D reference), InitiativeTracker, TradeSkillsMap.

### Backend Architecture

**Framework**: Express.js with TypeScript on Node.js.
**API Design**: RESTful API for characters, sessions, chat, game state, and D&D 5e API proxies.
**Development**: Custom Vite middleware for HMR, Replit-specific plugins.
**Build Process**: ESBuild for server, Vite for client, combined production output to `dist/`.

### Data Storage

**Database**: PostgreSQL (Neon serverless driver).
**ORM**: Drizzle ORM with TypeScript schema definitions.
**Schema**: `users`, `characters`, `gameSessions`, `gameStates` (JSONB), `chatMessages`, `solo_sessions`, `solo_maps`, `solo_encounters`, `ability_loadouts`, `solo_logs`, plus 15 trade skill tables (`trade_zones`, `trade_regions`, `trade_hexes`, `crafting_professions`, `crafting_recipes`, `crafting_materials`, `character_trade_progress`, `character_material_inventory`, `character_profession_progress`, `crafting_projects`, `crafting_project_events`, `trade_vendor_state`, `trade_vendor_inventory`, `character_quests`, `character_quest_log`).
**Migrations**: Drizzle Kit.
**Session Management**: PostgreSQL-backed session storage using `connect-pg-simple`.

### UI/UX Decisions

- **Theming**: Custom fantasy theme with parchment textures, medieval fonts (Cinzel, MedievalSharp), and a dark wood/gold color palette.
- **Character Sheet**: PHB-accurate, including encumbrance (with visual progress bar), detailed AC breakdown, and full visibility for racial traits/features via expandable elements.
- **Equipment & Inventory**: Dedicated slots for armor, shield, weapons, and attuned magic items (3-item limit enforced). Includes armor proficiency warnings, unarmored defense rules, and heavy armor strength requirements.
- **Solo Play (Baldur's Gate 2 Infinity Engine Style HUD)**: 
  - **Layout**: CSS grid with left column (220px), center viewport, right column (260px), bottom bar (128px)
  - **Left Sidebar**: 2-column grid of quick action buttons (weapon, armor, inventory, spellbook, journal, map, character, target, rest, options) with stone texture backgrounds and hotkey labels
  - **Right Portrait Column**: Stacked party/enemy portraits with HP bars overlaid directly on portraits (BG2-style), selection highlighting, and turn indicators
  - **Bottom Command Bar**: Character portrait with HP overlay (left), 8-slot horizontal action bar (center), combat log pane (right)
  - **Artwork Assets**: Generated stone textures, brass corner filigrees, portrait frames, and quick action button backgrounds stored in `attached_assets/generated_images/`
  - **Components**: `BG2GameHUD`, `LeftQuickColumn`, `PortraitColumn`, `BottomCommandBar` in `client/src/components/BG2HUD/`
- **Combat System**: Dedicated turn-based combat screen with initiative tracker, movement range highlighting, monster info panel, and combat-specific action bar.
- **Spell Targeting System**: Visual spell range and area of effect indicators on hex grid. Shows purple range ring for valid target hexes, orange/red AoE overlay for cone/sphere/line/cube spells. Supports self-centered AoE (Thunderwave, Burning Hands) and targeted AoE (Fireball, Spirit Guardians).

### Technical Implementations & Feature Specifications

- **AI Dungeon Master**: Powered by OpenAI API, context-aware responses using D&D rules and game state.
- **Character Creation**: Multi-step wizard with detailed race/class selection and PHB-accurate stat calculations.
- **Solo Play Mode**: Procedural hex map generation, fog of war, automated encounters, treasure discovery, and D&D 5e combat mechanics.
- **Combat System**: PHB-compliant turn-based combat with action economy validation (action, bonus action, reaction, movement), AI-powered monster tactics, and combat resolution (victory/defeat/flee).
- **Combat Director System** (`client/src/lib/CombatDirector.ts`): Orchestrates all combat encounters with:
  - Initiative tracking and turn management
  - Movement highlighting with threat zone calculation
  - Flanking aura detection for advantage bonuses
  - AoE spell template system (cone, line, sphere, cube)
  - Attack resolution with advantage/disadvantage calculation
  - Opportunity attack triggers
  - Boss encounter integration with BossPhaseController
- **Boss Combat System** (`client/src/lib/BossPhaseController.ts`): Manages boss-specific mechanics:
  - **Phase Transitions**: Multi-phase bosses with HP thresholds (e.g., 66%, 33%)
  - **Legendary Actions**: Tracked per round, reset at round start
  - **Lair Actions**: Triggered by four conditions:
    - `initiative_20`: Fires at start of each combat round
    - `turn_count`: Fires at boss's turn with configurable interval
    - `phase_change`: Fires when boss transitions between phases
    - `hp_threshold`: Fires when HP crosses configured breakpoints
  - **Arena Modifications**: Dynamic terrain changes during boss phases
  - **Active Effects**: Auras, shields, and timed effects with duration tracking
- **VFX Manager** (`client/src/lib/VFXManager.ts`): Combat visual effects including damage numbers, blood arcs, screen shake, spell effects, and condition icons.
- **Ability Resolution System**: Class-specific ability effects properly resolved (Second Wind heals 1d10+level, Rage adds +2 damage and resistance, Lay on Hands heals from pool, Divine Smite adds 2d8+ radiant, Flurry of Blows makes 2 unarmed strikes, etc.).
- **Rest Mechanics (PHB p. 186-187)**:
  - **Short Rest**: Spend hit dice (class-specific die size + CON mod) to heal, recharge short rest abilities (Second Wind, Action Surge, Ki, etc.). 25% random encounter chance. NPC party members also heal using their hit dice and regain short rest abilities.
  - **Long Rest**: Full HP recovery, regain half hit dice (min 1), reset all class resources and spell slots, clear non-permanent conditions. 15% random encounter chance. 5-minute cooldown between long rests (gameplay-friendly). NPC party members fully heal and recover all resources/spell slots.
- **Consumable Items**: Use potions and items in combat/exploration. Healing potions (2d4+2 basic, 4d4+4 greater, 8d4+8 superior, 10d4+20 supreme), antidotes, buff potions. Items consumed from inventory.
- **Inventory Drop/Pickup**: Drop items onto current map tile, pick up items from ground. Dropped items persist on map tiles until collected.
- **Resource Tracking**: Class resources (rage uses, ki points, spell slots, channel divinity, etc.) tracked across encounters, reset only on appropriate rest types.
- **Level Up System (PHB-compliant)**:
  - **XP Thresholds**: Standard PHB XP requirements per level (Level 2: 300, Level 3: 900, ... Level 20: 355,000).
  - **HP Gain**: Roll hit die twice and take higher + CON modifier (house rule for more heroic progression).
  - **Proficiency Bonus**: Auto-scales at levels 5, 9, 13, 17 (from +2 to +6).
  - **Ability Score Improvements**: Available at levels 4, 8, 12, 16, 19 (extra for Fighter at 6, 14; Rogue at 10). Distribute 2 points, max 20 per ability.
  - **Spell Slot Progression**: Full casters, half casters (Paladin/Ranger), and Warlock pact magic all properly tracked.
  - **Class Features**: New features displayed on level up with descriptions.
  - **UI**: Level Up modal with ASI distribution controls, HP roll breakdown, new features list, and spell slot updates.
- **Loot Drop System (DMG-inspired, two-roll system)**:
  - **Monster Types**: Normal (CR 0-2), Elite (CR 3-9 or elite keywords), Boss (CR 10+ or boss keywords like dragon, lich, beholder)
  - **Rarity Tiers**: Mundane → Common → Uncommon → Rare → Very Rare → Legendary → Artifact
  - **Drop Restrictions**: Normal mobs max at Rare. Elite mobs max at Very Rare. Only Boss mobs can drop Legendary (10%) and Artifact (5%)
  - **Two-Roll System**: First roll determines IF an item drops (25-98% based on monster type and CR). Second roll determines rarity tier. Third roll selects specific item from that rarity pool
  - **Boss Bonus**: 30% chance to drop a second item
  - **Item Pools**: Mundane (basic gear), Common (minor magic), Uncommon (useful magic), Rare (powerful), Very Rare (very powerful), Legendary (boss-only), Artifact (boss-only, 5%)
- **AI Monster Tactics**: Powered by OpenAI, monsters make intelligent combat decisions based on their INT/WIS scores:
  - **Intelligence-based behavior**: INT 1-7 (instinctive, fight until dead), INT 8-11 (basic tactics, can retreat), INT 12-13 (use terrain, coordinate), INT 14+ (target spellcasters, exploit weaknesses)
  - **Wisdom-based survival**: Higher WIS monsters flee at higher HP thresholds (WIS 7- flee at 10%, WIS 16+ flee at 50%)
  - **Ranged positioning**: Ranged attackers maintain optimal distance, reposition away from melee
  - **Action types**: attack, move_attack, ranged_attack, retreat, hold_position, flee
  - **Fallback logic**: Graceful degradation to default tactics if AI unavailable
- **User Authentication**: Custom email/password system with `bcryptjs` hashing, PostgreSQL-backed sessions, user profiles, and character ownership verification for protected routes.
- **Magic Item System**: Inventory management, attunement tracking, AC/save/stat bonuses, and armor normalization.
- **Spellcasting Focus**: Selection and visual indication of equipped class-appropriate focus or component pouch.
- **Spell Damage Modifiers**: Racial and class feature bonuses to spell damage, implemented in `shared/combatStats.ts`:
  - **Draconic Sorcerer Elemental Affinity** (Level 6+): Add CHA modifier to spells matching ancestry damage type (e.g., Bronze = lightning).
  - **Evocation Wizard Empowered Evocation** (Level 10+): Add INT modifier to evocation spell damage.
  - **Light/Arcana Cleric Potent Spellcasting** (Level 8+): Add WIS modifier to cleric cantrip damage.
  - **Celestial Warlock Radiant Soul** (Level 6+): Add CHA modifier to radiant/fire damage.
  - Damage bonuses display in combat messages with source attribution.
- **Trade Skills System (Bunny Berry Hills)**:
  - **Zone Structure**: 10x10 hex-based map with 8 biome regions (Berry Meadows, Bunny Warrens, Timber Thickets, Crystal Caves, Pottery Pits, Forge Foothills, Weaver's Glade, Enchanted Springs) plus central Berry Burrows camp.
  - **Crafting Professions**: 19 crafting professions (Alchemist, Brewer, Calligrapher, Carpenter, Cartographer, Cobbler, Cook, Glassblower, Jeweler, Leatherworker, Mason, Painter, Potter, Smith, Tailor, Tinker, Weaver, Woodcarver, Herbalist) each with governing ability, station, and progression ranks.
  - **Material Gathering**: Hex exploration reveals material nodes with rarity tiers (common/uncommon/rare/legendary). Gathering uses WIS-based DC checks with proficiency bonuses.
  - **Crafting Projects**: Multi-day crafting with daily progress rolls using governing ability + proficiency + rank bonus vs DC. Critical success/failure outcomes. Completed items added to character inventory.
  - **Vendor System (Grink the Haggler)**: Goblin merchant with 8-slot rotating inventory, CHA-based haggling for discounts, buy/sell transactions with gold management.
  - **Quest System**: Template-based quests (gather, hunt, explore, craft, trade) with objective tracking, rewards (gold, items, materials, discounts), and repeatable cooldowns.
  - **Routes**: `/trade/:id` - Trade Skills zone page. Entry via "Trade Skills" button on Character Sheet header.

## External Dependencies

-   **AI Integration**: OpenAI API (via `AI_INTEGRATIONS_OPENAI_API_KEY` and `AI_INTEGRATIONS_OPENAI_BASE_URL`).
-   **D&D Content APIs**: Open5e API (api.open5e.com), D&D 5e API (dnd5eapi.co) as a fallback/supplement.
-   **Database Provider**: Neon (serverless PostgreSQL) via `DATABASE_URL`.
-   **Development Tools (Replit-specific)**: `@replit/vite-plugin-runtime-error-modal`, `@replit/vite-plugin-cartographer`, `@replit/vite-plugin-dev-banner`.
-   **Form Validation**: Zod schemas.
-   **Authentication**: `bcryptjs` for password hashing, `connect-pg-simple` for session storage.