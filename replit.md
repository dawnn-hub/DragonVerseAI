# D&D AI Tabletop

## Overview

The D&D AI Tabletop project is an AI-powered application designed to enhance the D&D 5e gaming experience. It integrates traditional gameplay with AI assistance for features like character creation, game session management, and an AI Dungeon Master. The application leverages D&D 5e API resources (Open5e, dnd5eapi) for comprehensive game content. Key capabilities include solo play with procedural map generation, turn-based combat, and a robust character and inventory system adhering to D&D 5e rules. The project aims to provide a rich solo and assisted group play experience.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend

**Framework**: React 18 with TypeScript and Vite.
**UI**: Shadcn/ui (Radix UI) and Tailwind CSS v4, featuring a fantasy theme with parchment, medieval fonts, and a dark wood/gold palette.
**State Management**: TanStack Query for server state, local React state for UI, and session storage for persistence.
**Routing**: Wouter.
**Core Pages**: Home, Character Creator, Game Table (hex grid, chat, initiative, compendium), Solo Play, and Trade Skills.
**Key UI/UX Elements**: PHB-accurate character sheets, dedicated equipment slots, a Baldur's Gate 2-inspired HUD for solo play, and visual spell targeting on a hex grid.

### Backend

**Framework**: Express.js with TypeScript on Node.js.
**API Design**: RESTful API for managing characters, sessions, chat, game state, and proxying D&D 5e API requests.
**Development**: Custom Vite middleware for HMR and Replit-specific plugins.

### Data Storage

**Database**: PostgreSQL (Neon serverless driver).
**ORM**: Drizzle ORM with TypeScript schema definitions.
**Schema**: Comprehensive schema covering users, characters, game sessions, game states, chat messages, solo play elements (maps, encounters, logs), and 15 trade skill-related tables.
**Migrations**: Drizzle Kit.
**Session Management**: PostgreSQL-backed session storage.

### Core Features & Implementations

-   **AI Dungeon Master**: OpenAI API-powered, providing context-aware responses based on D&D rules and game state.
-   **Character Creation**: Multi-step wizard for detailed, PHB-accurate character generation.
-   **Solo Play Mode**: Features procedural hex map generation, fog of war, automated encounters, treasure discovery, and D&D 5e combat mechanics.
    -   **NEW: AAA-Quality Procedural Map System** (December 2025):
        - `shared/mapGeneration/noiseEngine.ts` - Simplex noise with fractal octaves for natural terrain distribution
        - `shared/mapGeneration/biomeClassifier.ts` - Whittaker diagram-inspired biome classification (elevation/moisture/temperature)
        - `shared/mapGeneration/questParser.ts` - Quest text analyzer for automatic biome/feature detection
        - `shared/mapGeneration/pathfinding.ts` - A* pathfinding with hex grid support for natural trail generation
        - `shared/mapGeneration/placementEngine.ts` - Strategic encounter/portal/feature placement based on terrain analysis
        - `shared/mapGeneration/terrainTransitions.ts` - Visual coherence system for BG2/Icewind Dale-style terrain flow
        - `shared/mapGeneration/index.ts` - Main API with `generateProceduralMap()` and MapZone conversion
-   **Combat System**: PHB-compliant turn-based combat with action economy, AI monster tactics, initiative tracking, movement, flanking, AoE spell templates, and attack resolution. Includes a Boss Combat System for multi-phase encounters, legendary actions, lair actions, and arena modifications.
    -   **NEW: Advantage/Disadvantage System** (December 2025):
        - Rolls 2d20 and takes higher/lower when advantage/disadvantage applies
        - Multiple sources tracked and displayed in combat log (hidden, reckless attack, prone, long range, hostile within 5ft)
        - Advantage from: hidden attacker, reckless attack (melee), attacking prone target (melee)
        - Disadvantage from: long range, hostile creature within 5ft (ranged, excludes target), you are prone, attacking prone target (ranged)
        - Advantage and disadvantage cancel per PHB rules
        - Hide action works as standard action (all classes) or bonus action (Rogue Cunning Action)
    -   **NEW: Single Source of Truth Architecture** (December 2025): 
        - `shared/rulesEngine/CombatStateMachine.ts` (1,450 lines) - Pure state machine with unified Combatant type
        - `shared/rulesEngine/CombatAI.ts` (1,121 lines) - Consolidated enemy and companion AI with role-based tactics
        - `shared/data/` - Unified registries for equipment, spells, and monsters
        - `client/src/hooks/useCombatController.ts` - React hook adapter bridging engine to UI
        - Currently running in parallel with legacy system for validation
    -   **NEW: Unified Targeting System** (December 2025):
        - `shared/targetingSystem.ts` - Single source of truth for targeting any entity type (player/companion/enemy)
        - `shared/rulesEngine/ActionResolver.ts` - D&D 5E rules engine for attacks, spells, and abilities with proper save DC/attack bonus distinction
        - `client/src/hooks/useUnifiedTargeting.ts` - React hook for unified targeting across portraits and map sprites
        - Click-to-target works consistently: portraits OR map sprites → select target → execute action
    -   **NEW: Unified Spell Registry Lookup** (December 2025):
        - `getSpellEffect()` now checks both `SPELL_EFFECTS` (legacy) and `SPELL_REGISTRY` (comprehensive)
        - All spells from both registries are accessible throughout the application
        - Automatic conversion from `SpellRegistryEntry` to `SpellEffect` format for backwards compatibility
    -   **NEW: Persistent Buff/Debuff System** (December 2025):
        - `shared/data/buffRegistry.ts` - 30+ D&D 5E buff/debuff definitions with complete ConditionEffects
        - `ActiveCondition` interface with duration tracking, source, concentration, and mechanical effects
        - Effects include: AC modifiers, attack bonuses, damage bonuses, resistances, advantage/disadvantage, DoT, HoT, temporary HP
        - Round-end processing in `advanceTurn()` decrements durations, applies DoT/HoT damage, and removes expired conditions
        - `getConditionModifiers()` helper extracts combat bonuses for attack/damage calculations
        - `getConditionIcon()` with case-insensitive lookup and keyword-based fallbacks for custom conditions
        - Icons displayed on PortraitColumn with duration badges and buff/debuff color coding
        - Spell-to-buff mapping via `SPELL_TO_BUFF_MAP` for automatic condition application
-   **VFX Manager**: Manages combat visual effects including damage numbers, spell effects, and condition icons.
-   **Combat Profile System**: Dynamically builds combat stats from character sheets, including weapon profiles, defense stats, and class features.
-   **Resistance/Vulnerability/Immunity System**: Implements PHB damage modifier mechanics, including creature-type specific modifiers.
-   **Ability Resolution**: Proper resolution of class-specific abilities (e.g., Second Wind, Rage, Divine Smite).
-   **Rest Mechanics**: Implements PHB short and long rest rules with hit dice recovery, resource restoration, and encounter chances.
-   **Consumable Items**: Allows use of potions and items in combat and exploration.
-   **Level Up System**: PHB-compliant XP thresholds, HP gain, proficiency bonus scaling, Ability Score Improvements, spell slot progression, and new class feature display.
-   **Loot Drop System**: DMG-inspired two-roll system based on monster type, CR, and rarity tiers, with specific item pools.
-   **AI Monster Tactics**: OpenAI-powered monster decision-making based on INT/WIS scores for combat actions and retreat behavior.
-   **User Authentication**: Custom email/password system with `bcryptjs` and PostgreSQL-backed sessions.
-   **Magic Item System**: Inventory management, attunement tracking, and stat bonuses.
-   **Spellcasting Focus**: Visual indication of equipped class-appropriate focus or component pouch.
-   **Spell Damage Modifiers**: Implementation of racial and class feature bonuses to spell damage (e.g., Draconic Sorcerer, Evocation Wizard).
-   **Trade Skills System (Bunny Berry Hills)**: A dedicated zone with a hex-based map, 19 crafting professions, material gathering, multi-day crafting projects, a vendor system with haggling, and template-based quests.

## External Dependencies

-   **AI Integration**: OpenAI API.
-   **D&D Content APIs**: Open5e API, D&D 5e API.
-   **Database Provider**: Neon (serverless PostgreSQL).
-   **Development Tools**: `@replit/vite-plugin-runtime-error-modal`, `@replit/vite-plugin-cartographer`, `@replit/vite-plugin-dev-banner`.
-   **Form Validation**: Zod schemas.
-   **Authentication**: `bcryptjs`, `connect-pg-simple`.