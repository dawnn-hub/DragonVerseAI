# DragonVerseAI development plan

The first playable target is a two-hour single-player adventure from the Inn, alone or with recruited NPCs. Defer multiplayer until the solo game works end to end. One character record supplies creation, equipment, combat, rest, trade and campaign progress. Keep Bunny Berry Hills available independently. Start with the 2014 rules. Keep the 2024 preview and optional variants explicit and store the selected rules with each encounter.

## Current handoff

The 2014 audit now exercises armor training across attacks, casting, initiative, saves and contests, plus Rage upkeep, surprise timing, Dodge, spell targeting, mark transfers and boss interrupts. Check tests/innAttackRules.mjs, tests/innCastingRules.mjs, tests/innTurnRules.mjs and tests/innClassRules.mjs for exact cases. Lay on Hands allocates points to a reachable party member and can cure supported condition records. The 2024 preview uses a bonus action and includes Restoring Touch.

Multiclass Hit Dice are stored by size in the existing vitals JSON. Older saves allocate recorded spending to the primary class first. A 2014 long rest recovers larger spent dice first within its budget. The preview restores all dice.

Generated ambush encounters roll each enemy’s Stealth against each observer’s passive Perception. Ordinary packs skip the check. The 2014 profile blocks actions and reactions until the first turn ends, with the Alert and Feral Instinct exceptions. The 2024 preview applies initiative disadvantage. Companion passive scores currently use their scaled Wisdom.

Shared multiclass slots follow class contributions and the active edition. A higher shared slot allows upcasting without raising a class’s spell access. Pact Magic uses a separate recovery counter and spends first when a tier overlaps. Legacy untagged spells use the available class catalog and then class hints. Test the database lookup with a disposable DATABASE_URL and `node --import tsx tests/innSpellCatalog.mjs` after db:push.

The 2014 profile checks hands, grapples, known focuses and supported material costs. Old inventory records with no casting supplies assume a starter pouch for ordinary components only. Priced materials still require explicit items. See tests/innComponents.mjs for examples.

In the 2014 Inn, an eligible Mage can interrupt a visible cast before it resolves. Players may preselect a separate Counterspell slot to protect an action spell. This spends their reaction only if the Mage counters. A Mage casting Magic Missile can pause its initiative entry for Counterspell, Shield or a pass. Counterspell checks use the chosen slot level and the character’s casting ability. The Mage uses a limited spell selection and reuses the bandit illustration. Its encounter budget includes the party level and size.

Ready spends the action, components and slot at preparation. Supported single-target attacks and Hold Person prompt on entry into the chosen radius. In 2014, readied weapons and eligible spells can instead trigger immediately after a visible enemy makes a weapon attack on its turn. Release or pass before its next swing. This excludes spell attacks and legendary actions. Choosing Cure Wounds authorizes automatic release on the first visible wounded companion entering touch range. A readied spell expires on the next turn or when concentration ends. Other triggers, area spells and Metamagic remain outside this Ready implementation.

The server tracks Moonbeam, Cloud of Daggers, Create Bonfire and Flaming Sphere in the battle snapshot. Their timing differs on placement, entry and turn boundaries. Moonbeam moves on later turns with an action. Flaming Sphere can move and ram by bonus action. Both illuminate targets in dark encounters. The map treats blocked terrain as solid and has no loose-object ignition or shapechanger reversion. Run `npm run test:combat` for these paths. With a disposable PostgreSQL server, matching DATABASE_URL and TEST_ORIGIN, run `node --import tsx tests/innSpellReplay.mjs` to verify concurrent replies, reload and slot expenditure.

### 2014 Inn spell combat

Dispel Magic lists registered ongoing spells on creatures and the current area. It uses each recorded cast level, makes a separate check above the selected slot and preserves unrelated effects. Removing one recipient preserves the caster’s concentration for the others. Instantaneous spell consequences and ordinary conditions stay in place. There is no object targeting yet.

Spirit Guardians follows its caster and protects visible companions automatically. Call Lightning uses the initial caster location as the storm center and allows new bolts on subsequent turns. The game estimates overhead clearance by biome and has no storm damage bonus. Witch Bolt tracks one enemy until the link breaks. Spike Growth affects ground movement, including forced travel. Hold Monster shares the paralysis and end-of-turn saves used by Hold Person.

Mages can use Mage Armor, Greater Invisibility, Shield, Counterspell, Magic Missile, Fireball and Cone of Cold. In 2014 they can also fire a ranged Fire Bolt or attempt one tactical Misty Step to escape a hold or web. Only Fire Bolt may follow the bonus spell on that turn. The single-player AI limits Fireball to one attempt after the opening round against a healthy group. The Mage can switch missiles to a companion when the hero is unavailable or protected. Eldric can automatically use Shield or Counterspell and Pip can use Uncanny Dodge. These reactions compete for the same reaction budget as opportunity attacks.

Hunger of Hadar uses a 20-foot radius on the ground grid, difficult terrain, automatic cold damage at turn start and a Dexterity save against acid at turn end. The Inn treats the void as opaque to ordinary vision and darkvision, including sight across the area. Blindsight works within its range. The void does not provide physical cover. The map uses one hex per creature and does not model partial immersion of large bodies.

The player can protect an action spell against Mage Shield as well as Counterspell using the preselected guard slot. The first eligible interruption uses the reaction. Lightning Lure and Infestation now share the same component data for hand checks and spell perception.

Web and Entangle use a centered 20-foot ground footprint on the Inn hex grid. Entangle checks Strength saves on casting. Web checks Dexterity saves at turn start and on entry during the moving creature’s turn. Escape uses an action and a Strength check. The AI tries to break free when able. Visual searches and passive detection account for a hidden hero in webbing. Area fire burns exposed cells over one initiative cycle. Web is modeled on the ground only. Direct ignition from carried torches and intentional single-cell targeting are still missing.

Mages may use Cone of Cold from round five against a healthy group, avoiding allies and consecutive area blasts. These targeting limits are AI choices. Lethal freezing has no persistent thaw state.

Short rests now reconcile secondary Pact Magic expenditure. Song of Rest requires actual healing from a spent Hit Die. Long rests reconcile Flexible Casting grants when a migrated spellbook and its resource journal disagree.

Verification for this batch includes tests/innRestraints.mjs, tests/innRest.mjs, tests/innEnemyCasting.mjs and tests/innScouting.mjs. The disposable PostgreSQL replay in tests/innSpellReplay.mjs verified a concurrent escape retry and a persisted action on reload. This is a partial combat audit. The full campaign playthrough, complete spell and feature coverage, and art gate remain open.

### Force barriers, allies and reactive damage

Wall of Force supports 5- and 10-foot spheres and domes, plus straight vertical runs of 1–10 panels in six directions. The Inn uses whole hexes and places a panel along the clockwise edge of the highlighted row. Movement, targeting, touch, stabilization and Disintegrate use that same boundary. Normal vision and Misty Step can cross it. Dispel Magic cannot remove it. The vampire’s legendary Move now visits each step, pays terrain costs and triggers hazards. Warp Reality skips Spike Growth travel damage. Slanted and horizontal walls, height, intersected-creature placement, Ethereal travel and Disintegrate against objects or carried gear remain open.

Conjure Animals offers one polar bear, two dire wolves, four black bears or eight wolves at level 3. Slots 5, 7 and 9 multiply these groups by two, three and four. Bears can use Multiattack, with only one strike on a reaction. The server checks visible available space, runs group initiative and records free verbal orders. Creatures can route around obstacles or Dash. Dispel Magic removes a targeted spirit without dismissing siblings. A qualifying Circle of the Shepherd sheet grants Mighty Summoner at cast time. The builder’s Shepherd selection still needs verification. Larger bodies occupy one hex. Cross-encounter duration and other summoning spells remain open.

Controlled mounts use the rider’s hex and initiative. Enemies can attack a ridden mount, including on departure. A rider with Mounted Combatant can toggle automatic attack redirection. Equipped items named for an armor type followed by “Barding” affect mount AC and speed. Warhorses default to trained, and an explicit training flag can override that Inn ruling. Web, Entangle, wolf knockdown, ghoul paralysis and the Storm Myrmidon’s forced movement can affect the mount separately. Living injured mounts automatically spend one available Hit Die on a short rest. A long rest recovers HP and the 2014 Hit Die allowance. Fallen mounts stay fallen. Independent turns, dismounted targeting, wider boss and spell targeting, additional forced movement and barding management remain open.

War Caster gives concentration advantage on damage and offers supported single-target action spells on a departing enemy. Projectiles all target the mover. This does not turn a readied trigger into an opportunity attack. Defensive Duelist uses the equipped finesse weapon and proficiency to stop a narrow melee hit. Deflect Missiles covers the Inn’s physical bow, light crossbow, javelin and dagger attacks. The player may preselect a return to the shooter. Only an eligible catch spends ki. Retaining ammunition, choosing another target and additional missile types remain open.

Hellish Rebuke can follow damage from visible weapon attackers and the Mage’s Fire Bolt, Magic Missile, Fireball or Cone of Cold. A simultaneous volley has a single post-damage prompt. The 2014 Tiefling’s Infernal Legacy provides a level 2 cast from character level 3, with its own long-rest use. A character who knows the spell can choose a slot instead. Other creature-sourced damage triggers and longer interrupt chains remain open.

### Ammunition and reaction follow-up from ec811edb, December 25

The 2014 Inn checks [silvered ammunition](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/equipment) and [magic ammunition](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/magic-items) on the stack selected from the sheet. An equipped stack takes priority. Silver bypasses the appropriate undead defense without ignoring Stoneskin. A magicBonus of 1–3 modifies the attack and damage in addition to the launcher. Ammo is spent even on a miss. Empty stacks block Ready and a stale shot cannot stall enemy initiative. Manual recovery of expended ammunition, richer projectile riders and the legacy unlimited-ammo fallback still need work.

- The full combat suite passed 273 tests with zero skips. TypeScript passed. The prior disposable server run also covered all five boss arenas, concurrent boss rewards and weapon strike transactions with `tests/innBosses.mjs` and `tests/weaponStrikes.mjs`.
- A fresh disposable server passed battle, spell catalog and spell replay tests. Reloading a pending after-attack shot and submitting two concurrent answers spent exactly one silvered arrow and preserved all four ordinary arrows.

### Inn combat audit from PR #2 at e6d61f82, December 25

Combat is incomplete and the art gate remains closed. This pass used the [2014 combat rules](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/combat), [rest rules](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/adventuring), [spell entries](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spells), [monster entries](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/monsters) and [Sage Advice on reaction timing](https://www.dndbeyond.com/sources/dnd/sac/sage-advice-compendium).

- Fog Cloud and Darkness use fixed ground centers, concentration and sight checks. The aiming dialog scales the fog radius by slot level. Devil’s Sight works through darkness but cannot pierce fog. Wind dispersal, object anchors, more magical light interactions and elevation remain open.
- Slow limits monster and companion attacks. Fire Elemental and Shadow distinguish magical damage from ordinary physical attacks. Silver bypasses applicable Wight and Wraith defenses. Fire Elemental water exposure remains open.
- After a 2014 fight, finish death saves in initiative order. On victory, available helpers attempt DC 10 Medicine automatically, prioritizing failures and assuming free access. Stable survivors roll 1d4 hours to recover 1 HP. A stable hero can wait without taking a rest. Inn rescue remains a separate house rule. The roster and initial resources still originate in the browser. Rehired allies retain recorded spending, and recorded allies currently share rest time even when dismissed.
- `npm run test:combat` passed 272 tests with zero skips. `npm run check` passed. Disposable PostgreSQL runs of `tests/battle.mjs`, `tests/innSpellCatalog.mjs` and `tests/innSpellReplay.mjs` covered three generated encounter starts with stale party data, concurrent rest and wait retries, a persisted wake roll, summon commands, mount redirection, wall panels and slot debits. Chromium exercised the isolated Ready and ground-aim controls, including Cure Wounds restrictions, upcast fog and Darkness. Full campaign play remains unverified.

Before art, verify the complete playable loop on the published branch. Include sheet and inventory edits, recruitment, combat on generated terrain, reaction reloads, settlement, recovery and re-entry. Outstanding work includes nested reactions, more spells and creature stat blocks, additional summon choices, independent mounts, incomplete class projections, enemy targeting and rest interruptions. Preserve the separate 2024 preview.

### Earlier partial combat audit, December 25

This pass started from PR #2 at `509b8fcc`. The [2014 combat rules](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/combat), [spells](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spells), [monk features](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes), [rest rules](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/adventuring) and [Sage Advice](https://www.dndbeyond.com/sources/dnd/sac/sage-advice-compendium) informed this pass. Automatic ally decisions, the one-hex projection and the fixed beast menu are Inn choices.

- `npm run test:combat` passed 234 checks with zero skips. `npm run check` passed. The roster probe covers 598 projections and flags 53 class entries as partially automated. This is a wiring check, not a count of finished features.
- On a disposable PostgreSQL server, `tests/battle.mjs` verified start replay, concurrent strikes, stale revisions and journal reads. `tests/innSpellCatalog.mjs` verified multiclass lookup. `tests/innSpellReplay.mjs` checked Mage interruption, Web escape, innate Rebuke, summon orders, War Caster, guard settings, panel persistence, short-rest dice and stale retries after a long rest.
- An isolated Chromium run of the Inn aiming dialog checked occupied spaces, all four groups at level 5, a 5-foot dome and a ten-panel westward wall including the far-end preview and submitted parameters.

The art gate remains closed. Component checks do not establish a complete browser campaign. Verify character creation and feat access, equipped items, targeting with a full party, every spell and feature interaction, encounter settlement, reconnection, subsequent fights, rests and return to the Inn on the published branch. Check the open items and exit checks below before considering combat complete.

Open combat work includes manual decisions during reactive spell chains, broader enemy spellbooks, generalized Ready triggers, other ongoing spells, source-specific visibility, additional component data and remaining subclass and monster mechanics. The revised rules remain a preview. No catalog count certifies full rules coverage.

Combat remains the priority. Run `npm run test:combat` for deterministic command, damage, spell, reaction, class, recovery and boss checks. Run `npm run check` separately. On a disposable PostgreSQL server, point TEST_ORIGIN at the test application and run `node --import tsx tests/weaponStrikes.mjs` and `node --import tsx tests/innBosses.mjs` to exercise the HTTP transactions. These tests create accounts and characters.

A completed fight is protected against repeat starts for the same hero, quest, expedition seed, zone and encounter. The client still supplies the expedition seed. Rest request fingerprints prevent repeat recovery after intervening rests or new battles. Reconnect reads the original checkpoint and the recent combat log. New encounters restrict placement to walkable cells connected to the entry point.

Inn combat features use the saved class levels and sheet selections. Configure ranger specialties, Tome cantrips, invocations, arcanum and metamagic at the Inn. The server rebuilds the menu before executing each feature. Standard weapon attacks spend explicit ammunition stacks, including on misses. Legacy loadouts without ammunition entries retain unlimited shots. A final thrown weapon returns when the fight ends. Nets and manual ground retrieval remain open.

The initial 2014 scope is deliberately bounded. Wild Shape includes wolf and dire wolf until combat closes. Timeless Body records biological hours. Primeval Awareness scans generated encounters in the current zone. Natural Explorer and Favored Enemy apply to creature recall. Divine Intervention resolves Mass Heal, Indomitable is armed in advance, and companions apply Inspiration automatically. Pact of the Tome, four invocations, four metamagic choices and one arcanum per tier are supported. Finger of Death does not create a zombie. Full Counterspell chains, complete spell effects, other subclasses, additional forms, full multiclass spell progression and 2024 parity remain open.

The Inn reads a fresh character projection per command. See shared/rulesEngine/character.ts for equipment normalization, class levels and ancestry. Saved ability scores remain unchanged when an item sets a higher score. The server and the Inn action buttons use shared/rulesEngine/abilities.ts. Combat saves store action usage, HP and conditions separately from permanent traits. Inn battles and rests now share a per-character server record. Run `npm run db:push` to add the inn_recovery and inn_rest_requests tables and the inn_recovery.vitals column before deploying. The first request can import existing session counters. Later encounters use saved hero ability usage. The server stores hero HP and Hit Dice, including potion use, healing casts and the Inn rescue rule. Companion recovery between battles still depends on the browser session.

The creator and character sheet share combat calculations with the Inn. The creator exposes four fighting styles where eligible and five optional feat selections with their implemented effects. A Paladin can choose Divine Smite after a qualifying Attack action hit. The pending hit survives reload and the eventual damage packet resolves once, including critical dice. Opportunity attacks do not yet offer Smite.

Run `node --import tsx tests/innCoverage.mjs` for the local catalog audit. It tests 598 level-one class and race combinations and samples 29 subclasses across six levels. All 53 current registry entries have a mapped behavior. The audit checks declared mappings only. Use the executable tests and scope notes to judge actual support. A passing projection proves that basic stats resolve. It does not certify feature completeness.
The Inn includes Reckless Attack, Danger Sense, Relentless Rage, Patient Defense, Step of the Wind and 2014 Stillness of Mind. Step of the Wind covers movement on the current map. Jumping and carrying remain open.


 The character sheet previews attacks, saves and critical range. The optional homebrew Wayfarer's Boots demonstrate how an equipped, attuned item grants speed, initiative advantage and a once-per-long-rest Misty Step. The same teleport supports prepared Misty Step with a spell slot.

Run `node --import tsx tests/characterRules.mjs` for character-to-combat checks. Class level splits can be read from classFeatures.classLevels when positive levels include the primary class and sum to character level. The creator still builds single-class characters. Multiclass casting and complete class, ancestry, feat and magic-item coverage remain in progress. Do not treat a description in the character builder as proof of combat automation.


The active Inn quest map now uses the same server commands and saved initiative for ordinary encounters and all five named bosses. The final zone places the actual boss outside the random encounter budget. Approach lair follows a walkable route using the current travel allowance. The final step is labeled Enter combat. The boss retains its original HP, AC, CR, attacks and resistances. Supplemental ability scores, sizes, senses and damage types live in shared/innMonsters.ts. The five boss profiles now share phase definitions in shared/innBossSpecs.ts. The server saves phase, remaining legendary points, cooldowns and pending reactions with the encounter. The Inn HUD shows phase, points and upcoming triggers.

Boss design decisions for solo balance

- A boss can use one affordable legendary option after another active creature finishes its turn. Points refresh at the start of its own turn. Bosses alternate legal choices and unlock abilities at HP thresholds. Healing never reverses a phase.
- War Drums, Web Eruption and Chain Lightning resolve at initiative 20 after ties, starting in rounds 1, 3 and 2 respectively. Darkness Falls, Reality Warp and Void Pulse use HP or phase triggers. Each effect respects its own cooldown even when a single hit crosses multiple thresholds.
- Each summoner can call one registry creature during the fight. It acts last, vanishes on boss death and awards no XP or loot. The Queen calls a Giant Spider and the Overlord calls a Shadow. Darkness applies temporary blindness on a failed save. Rifts move creatures to free adjacent hexes. These are encounter effects, without persistent terrain edits.
- Run `node --import tsx tests/innBossTurns.mjs` for timing, action selection and save/resume tests. Still needed are visual playtesting and balance passes with leveled solo heroes and recruited parties.

A winning command now rolls and credits Inn loot, XP, gold, collection and combat objectives and boss unlocks in the command transaction. Repeated requests with the same ID return the original result. The victory dialog acknowledges an already saved reward. Quest turn-in and chest claims are separate. Bunny Berry Hills keeps its own combat and crafting. The Inn continues to copy eligible sold crafts with maker attribution.

Run `node --import tsx tests/innBosses.mjs` to check placement and combat for every boss. Set TEST_ORIGIN to a disposable server to also verify a concurrent victory and a single award.

The development branch is fix/dragonverse-solo-recovery. Apply the schema with `npm run db:push` on a development database. The new quest_battles and battle_commands tables are required. Regular quest encounters reconstruct the seeded zone on the server, pin monster defenses, generate one initiative order and save turn checkpoints. The server resolves movement, Dash and weapon attacks. The owner can retrieve a snapshot and up to 100 ordered receipts with GET /api/threshold/:characterId/battles/:battleId?after=-1. Continue from the last returned revision.

New regular quest battles resolve enemy and inn companion turns on the server. The browser requests one initiative entry at a time. The server decides whose turn it is and handles pathing, attacks, damage, concentration, defensive reactions and death saves. The old ready command is rejected. If a hit prompts a reaction, the attack roll and pending damage expression are saved before the player chooses. Shield spends a spell slot in the same database transaction as the reaction. The latest unfinished encounter for the active quest can be resumed from the inn. Older saves without the expedition seed cannot use this feature.

Regular encounters now accept cast, ability and drink commands. The server rejects client frame updates. Spell slots and potion quantities commit with the battle receipt. The server checks the saved spellbook and applies supported effects. Magic Missile, Scorching Ray and Eldritch Blast accept one assignment per projectile. The server validates the full list before spending resources. In 2014, supported damaging areas also affect allies and the caster where applicable. The Inn warns before ordinary casts when party members are inside the footprint. Thunderwave projects forward and pushes creatures that fail their saves up to two clear hexes. Loose objects are outside the combat model. The selected enemy sets the center or direction. Bless and Bane fill extra targets in roster order. Secondary effects of damage spells still need individual rules.

**Combat first.** Ordinary solo encounters now keep initiative running at zero HP for death saves. Enemies currently prioritize conscious targets. A natural 20 returns a combatant to play, with half movement spent standing if possible. Players can spend an action to stabilize an adjacent companion. Nearby NPCs can attempt the same check. Hero death or a party with only dead or stable members ends the encounter. The inn offers an explicit rescue house rule, separate from rests.

The expedition clock advances one hour for short rests and eight for long rests. Players spend Hit Dice individually, while injured companions spend one automatically if available. The server stores the rest clock, hero ability counters and recorded recruits’ HP, Hit Dice, spell spending, Second Wind and fallen status. Summons are excluded. The hero’s HP and Hit Dice remain in the server ledger between fights. Spell slots use the character record.

Regular quest movement checks reach before crossing each hex edge. The player can strike or pass when an enemy leaves reach. Enemies and companions react automatically. A defensive prompt during player movement saves the untraveled path. The server resumes that path after Shield, Uncanny Dodge or pass. Movement stops on knockdown or loss of consciousness. Reaction availability resets on each actor’s turn. Normal Disengage and Dash use an action. Rogues of level 2 or higher can also spend their bonus action on either.

New regular battles save the zone's obstruction map with initiative. The server and target preview trace between hex centers, excluding the endpoints. Intervening creatures and low objects grant half cover. Large trunks and pillars grant three-quarters. Solid walls and boulders block direct targeting. Rays along one solid edge grant half cover when the other side is open. Older snapshots lack terrain cover. NPCs can reposition for a shot. Spell areas measure cover from their origin. The 2014 Fireball uses a bounded flood around corners.

Shove spends one attack and offers a push to an open hex or a knockdown. The 2014 rules use contested checks. The 2024 preview uses a saving throw. Shove size limits currently infer Small or Medium from ancestry. Forced displacement never triggers opportunity attacks.

Regular quest combat supports one player-initiated grapple at 5 ft. It uses a free hand and one attack. Release is free, including between other initiative entries. Dragging moves the captive into the last vacated hex after reactions resolve. The 2014 profile halves speed while dragging and uses contested checks. The 2024 preview charges extra movement and uses a save to resist and a check to escape. The server tracks the hold across reloads and ends it on separation, incapacitation of the grappler or defeat of the target. Prone, wounded or ranged enemies prioritize escape.

Regular battles now support Help for a chosen companion's first attack roll and Ready for one melee attack on entry into reach or a ranged shot when a visible enemy enters a chosen distance. Only taking the shot spends ammunition. The entry step resolves before the prompt. Pass keeps the reaction. A zombie with nearby support can grapple a prone player. Escape uses the player's action.

Bandit captains, trolls and owlbears use attack sequences that survive interruptions. A captain can spend its reaction on Parry if it can see the melee attacker and the AC bonus would prevent the hit. Ghouls prefer claws against mobile targets. Paralysis interrupts concentration and prompts a Constitution save at the end of each affected turn. The player ancestry check covers elves and explicit undead. Companions lack ancestry metadata. Follow-up attacks favor conscious targets in reach, then continue against the original target. Hits at zero HP cause death save failures, with critical hits counting twice. Zombie Undead Fortitude and troll Regeneration apply through weapon, reaction, companion and spell damage. Fire or acid suppresses the next regeneration. A downed troll awaiting regeneration keeps the encounter open. Targeting an already downed troll with a new attack remains outstanding.

Dungeon and cave encounters use torch and camp light, racial darkvision and monster senses. Equipment blindsight now works in range, including against Blur. Wolf forms lose melded equipment senses. Hunger of Hadar occludes light. Companions currently have ordinary vision. Darkness affects sight-dependent targeting, attack rolls and reactions. Locations are still known on the board. Equipment light, moving Darkness, stealth and individual companion senses remain open.

**Next combat work** — extend monster grapples, multiple holds, Ready triggers, special senses, elevation and additional reactions. Add per-character size choices and movement traits. Extend sight requirements across spell metadata and revisit conditions, invisibility and corner effects by edition. Add player-directed triage and account for distance and hazards after victory. Track duration and interruptions during rests. Keep the 2024 preview separate from 2014.

**Persistence dependency** — persist an expedition on the server. The browser still supplies the expedition seed, entry location, initial party resources and quest progress. The inn reload restores the encounter and its original quest checkpoint, not all exploration state. Save looted hexes, exploration visibility, and class resource history with the expedition. Persist quest turn-in and exploration rewards against authoritative expedition progress. Non-quest travel and legacy encounters still use the older paths. Watch codes show player weapon results only.

Use `node --import tsx tests/battle.mjs` for a focused reducer check. Set TEST_ORIGIN only for a disposable server with the schema applied to include the concurrent command and journal checks.

## Development order

1. **Core combat and authority** — in progress
   - [x] Resolve equipped weapon strikes on the server. Deduplicate retries and publish read-only results.
   - [x] Pause standard monster hits for Shield or Uncanny Dodge and check spell-slot spending on the server. For regular quest encounters, persist the attack before damage and apply the choice exactly once on the server.
   - [x] Resolve opportunity attacks, Disengage, rogue Cunning Action movement, wolf Pack Tactics and bite knockdown. Resume interrupted moves from recorded state.
   - [ ] Expand the Mage reaction flow to other casters and triggers. Enforce each effect’s expiry on the correct turn.
   - [x] Persist regular quest encounter snapshots, server initiative, map revision, rules, monster defenses, actor HP and ordered receipts. Validate character ownership and active quest.
   - [x] Lock and deduplicate versioned movement, Dash, player weapon strikes and player turn ending. Use occupied hexes and weighted terrain for player movement and monster pursuit.
   - [x] Drive regular initiative on the server. Resolve enemy and companion turns, spending companion resources, concentration checks, death saves and stabilization. End the encounter on party defeat.
   - [x] Resume the latest unfinished regular encounter from the inn, including pending Shield and Uncanny Dodge choices.
   - [x] Replace regular encounter frame submissions with server commands for spells, Dodge, Rage, Second Wind, touch Lay on Hands and healing potions.
   - [ ] Move expedition seed, recruitment and initial resources to the server. Reconcile older saves without recorded class resources.
   - [x] Share weighted pathfinding between move highlights and server movement. Apply basic ancestry speeds, monk and barbarian speed increases, crawling and standing costs.
   - [x] Resolve terrain and intervening creature cover for standard attacks and spells. Share previews with players. Resolve Shove and monster standing costs.
   - [x] Add targeted Help, readied melee entry reactions, zombie grapples, escape and interrupted monster multiattacks. Apply death save failures for follow-up attacks at zero HP.
   - [x] Resolve monster darkvision and blindsight, cave and dungeon light and attacks against unseen targets.
   - [ ] Extend movement to other modes, equipment and speed effects, multiple reach options, further forced movement, additional Ready triggers and other monster grapples. Resolve interrupts in order with pass, timeout and disconnect policies.
   - [x] Resolve all five Inn boss fights on the server and settle each recorded victory once.
   - [ ] Migrate non-quest travel and legacy solo paths. Expand special attacks, concentration, stacking, durations, environmental hazards and support for legendary monsters beyond the five Inn bosses.
   - **Exit check** — two clients agree after a move, interrupt, attack, defeat, retry and reconnect. No client can choose a die, overwrite HP or manufacture an extra turn.
2. **Spells and recovery**
   - [x] Check prepared or known spells, slot availability, tier, target distance and turn limits in regular encounters. Resolve direct damage, healing, selected buffs and debuffs, upcasting, separate rays, shared area rolls and individual saves.
   - [ ] Validate components, class-specific spell access and pact progression against the character build. Add secondary effects, ongoing effects, summons, counterspells and dispels. Expand 2024 rules.
   - [x] Add optional player Hit Dice, long-rest HP eligibility and timing, edition-specific Hit Die restoration and companion short-rest resource resets in regular exploration.
   - [ ] Preview and enforce the same hex templates for lines, cones, bursts, walls, elevation, allies and obstructions. Move first recruitment and pre-ledger companion resources to the server.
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
