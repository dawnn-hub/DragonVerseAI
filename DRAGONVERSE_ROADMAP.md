# DragonVerseAI development plan

The first playable target is a two-hour adventure from the inn, solo with companions or with friends. One character record supplies creation, equipment, combat, rest, trade and campaign progress. Keep Bunny Berry Hills available independently. Start with the 2014 rules. Keep the 2024 preview and optional variants explicit and store the selected rules with each encounter.

## Current handoff

The development branch is fix/dragonverse-solo-recovery. Apply the Drizzle schema on a development database before using the strike journal and watch codes. The server rolls inn weapon attacks from saved equipment. The browser still supplies encounter IDs, positioning, target defenses, conditions and round numbers. Watch codes show recent weapon results only. These are the boundaries to remove first.

## Development order

1. **Core combat and authority** — in progress
   - [x] Resolve equipped weapon strikes on the server. Deduplicate retries and publish read-only results.
   - [x] Pause standard monster hits for Shield or Uncanny Dodge and check spell-slot spending on the server. The prompt and damage still resolve in the browser.
   - [ ] Extend reactions to opportunity attacks, counterspells and other triggers. Persist pending choices and enforce each effect’s expiry on the correct turn.
   - [ ] Next, persist a battle snapshot and ordered events. At encounter creation, resolve monster templates and participant ownership on the server. Pin the rules, map revision, initiative, conditions, resources and HP.
   - [ ] Send only battle ID, command ID, expected revision, actor, action, target and choices. Lock the battle, reject illegal or stale commands, append events and commit state together. Return prior results for retries. Restore an interrupted turn after reconnect.
   - [ ] Migrate movement, terrain costs, line of sight, cover, reach, opportunity attacks, forced movement, Dodge, Dash, Disengage, Help, Ready, grapples and shoves. Resolve interrupts in order with pass, timeout and disconnect policies.
   - [ ] Migrate companion, enemy, boss and legacy solo paths to the same turn reducer. Include death saves, stabilization, massive damage, concentration, stacking, durations, environmental hazards, legendary and lair actions. Issue rewards once from recorded victory.
   - **Exit check** — two clients agree after a move, interrupt, attack, defeat, retry and reconnect. No client can choose a die, overwrite HP or manufacture an extra turn.
2. **Spells and recovery**
   - [ ] Validate preparation, known spells, components, spell level, pact slots, casting time and edition-specific limits. Resolve upcasting, multiple projectiles, saves, ongoing effects, summons, counterspells and dispels.
   - [ ] Preview and enforce the same hex templates for lines, cones, bursts, walls, elevation, allies and obstructions. Persist hit dice, class resources and short/long rest recovery.
   - **Exit check** — cast, upcast, interrupt concentration, finish combat, reload and rest. HP and slots change only for recorded reasons.
3. **Character rules and customization**
   - [ ] Track supported mechanics by edition, class, subclass, ancestry, background, feat, level and item. Implement proficiencies, fighting styles, sneak attack, smites, rage, metamagic, wild shape and multiclass progression through shared rule hooks.
   - [ ] Keep the builder readable with filters, compact comparisons, a persistent summary and editable custom choices. Preview derived stats from the same calculations used in play. Mark unsupported mechanics for DM review.
   - **Exit check** — creation, equipment swaps, leveling, respec and reload produce matching sheets and combat modifiers.
4. **Encounters and NPCs**
   - [ ] Use edition-specific encounter budgets, actual party size, action economy, remaining resources and burst damage risk. Require reachable starts, objectives and exits. Give enemies roles, morale and tactics. Give companions priorities for rescue, healing, focus fire and conserving resources.
   - **Exit check** — run seeded parties across level bands and party sizes. Record wipe rate, opening knockouts, turns, resources spent and stalled battles. Save outliers for replay before tuning.
5. **Cooperative parties and human DMs**
   - [ ] Add inn party codes and passwords, invitations, ownership, spectators, host migration, reconnect and private information. Stream ordered dice faces, modifiers, prompts and outcomes. Add DM encounter editing, optional rules, initiative changes and logged overrides.
   - **Exit check** — two players and a DM finish a quest together after a disconnect, with no duplicated loot or leaked secrets.
6. **AI Dungeon Master**
   - [ ] Ground narration and answers in visible facts, character history, rules and quest state. Convert improvised actions into proposed checks with consequences. Validate changes through the same commands as a human DM. Add human takeover, cost limits and offline fallback narration.
   - **Exit check** — an improvised solution advances a quest once, respects hidden information and survives resume without an AI service.
7. **Exploration, crafting and release**
   - [ ] Preserve the hex tabletop. Align sprite feet, shadows and depth. Connect trails, treasure, portals and return paths. Persist collection counts, named loot, quest hand-ins and inn recovery.
   - [ ] Preserve Bunny Berry Hills as a low-risk trade zone. Balance modest XP, uncommon materials and skill growth. Validate equippable recipes, sale prices and maker attribution across accounts. Prevent item duplication and protect private account data.
   - **Exit check** — a second account discovers and equips a signed craft. Complete an inn-to-inn adventure on a large map. Check free account onboarding, asset loading, saves and rollback before release.

## Working discipline

Prioritize implementation. Run type checks and narrow deterministic examples for changed rules. Reserve broad simulations and multiplayer browser runs for phase exits. Keep a fixture for each confirmed regression. Update this checklist and record the next dependency after each change. Maintain a separate list of unsupported interactions and allow DM rulings for open-ended actions.
