import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, jsonb, timestamp, boolean, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Session storage table for express-session
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table with password authentication
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").notNull().unique(),
  passwordHash: varchar("password_hash").notNull(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  lastActiveAt: timestamp("last_active_at").defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;

// Characters Table
export const characters = pgTable("characters", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  race: text("race").notNull(),
  subrace: text("subrace"),
  draconicAncestry: text("draconic_ancestry"),
  class: text("class").notNull(),
  subclass: text("subclass"),
  background: text("background"),
  level: integer("level").notNull().default(1),
  experience: integer("experience").notNull().default(0),
  str: integer("str").notNull().default(10),
  dex: integer("dex").notNull().default(10),
  con: integer("con").notNull().default(10),
  int: integer("int").notNull().default(10),
  wis: integer("wis").notNull().default(10),
  cha: integer("cha").notNull().default(10),
  portraitUrl: text("portrait_url"),
  portrait: text("portrait"),
  userId: varchar("user_id"),
  equipment: jsonb("equipment").default({}),
  inventory: jsonb("inventory").default([]),
  spells: jsonb("spells").default({}),
  skills: jsonb("skills").default({}),
  features: jsonb("features").default([]),
  proficiencies: jsonb("proficiencies").default({}),
  coins: jsonb("coins").default({ cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertCharacterSchema = createInsertSchema(characters).omit({
  id: true,
  createdAt: true,
});

export const inventoryItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  quantity: z.number().int().min(0),
  type: z.string(),
  weight: z.number().optional(),
  value: z.string().optional(),
  description: z.string().optional(),
  equipped: z.boolean().optional(),
  isConsumable: z.boolean().optional(),
});

export const coinsSchema = z.object({
  cp: z.number().int().min(0),
  sp: z.number().int().min(0),
  ep: z.number().int().min(0),
  gp: z.number().int().min(0),
  pp: z.number().int().min(0),
});

export const spellsSchema = z.object({
  prepared: z.array(z.string()).optional(),
  known: z.array(z.string()).optional(),
});

export const updateCharacterSchema = z.object({
  inventory: z.array(inventoryItemSchema).optional(),
  coins: coinsSchema.optional(),
  spells: spellsSchema.optional(),
  equipment: z.record(z.any()).optional(),
  level: z.number().int().min(1).max(20).optional(),
  experience: z.number().int().min(0).optional(),
  features: z.array(z.any()).optional(),
});

export type InsertCharacter = z.infer<typeof insertCharacterSchema>;
export type UpdateCharacter = z.infer<typeof updateCharacterSchema>;
export type Character = typeof characters.$inferSelect;

// Spells Table - Comprehensive SRD spell database
export const spells = pgTable("spells", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull().unique(),
  slug: text("slug").notNull().unique(),
  level: integer("level").notNull().default(0), // 0 = cantrip, 1-9 = spell levels
  school: text("school").notNull(), // evocation, abjuration, etc.
  castingTime: text("casting_time").notNull(),
  range: text("range").notNull(),
  components: text("components").notNull(), // "V, S, M (a bit of fur)"
  duration: text("duration").notNull(),
  description: text("description").notNull(),
  higherLevel: text("higher_level"), // Upcast effects
  ritual: boolean("ritual").default(false),
  concentration: boolean("concentration").default(false),
  damageType: text("damage_type"), // fire, cold, etc.
  savingThrow: text("saving_throw"), // DEX, CON, etc.
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_spells_level").on(table.level),
  index("idx_spells_school").on(table.school),
]);

export const insertSpellSchema = createInsertSchema(spells).omit({
  id: true,
  createdAt: true,
});

export type InsertSpell = z.infer<typeof insertSpellSchema>;
export type Spell = typeof spells.$inferSelect;

// Spell-Class junction table for many-to-many relationship
export const spellClasses = pgTable("spell_classes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  spellId: varchar("spell_id").notNull().references(() => spells.id, { onDelete: "cascade" }),
  className: text("class_name").notNull(), // wizard, cleric, etc.
}, (table) => [
  index("idx_spell_classes_spell").on(table.spellId),
  index("idx_spell_classes_class").on(table.className),
]);

export const insertSpellClassSchema = createInsertSchema(spellClasses).omit({
  id: true,
});

export type InsertSpellClass = z.infer<typeof insertSpellClassSchema>;
export type SpellClass = typeof spellClasses.$inferSelect;

// Game Sessions Table
export const gameSessions = pgTable("game_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  dmUserId: varchar("dm_user_id"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertGameSessionSchema = createInsertSchema(gameSessions).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertGameSession = z.infer<typeof insertGameSessionSchema>;
export type GameSession = typeof gameSessions.$inferSelect;

// Game State Table (stores current game state)
export const gameStates = pgTable("game_states", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").notNull().references(() => gameSessions.id, { onDelete: "cascade" }),
  tokens: jsonb("tokens").notNull().default([]),
  round: integer("round").notNull().default(1),
  currentTurn: integer("current_turn").notNull().default(0),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertGameStateSchema = createInsertSchema(gameStates).omit({
  id: true,
  updatedAt: true,
});

export type InsertGameState = z.infer<typeof insertGameStateSchema>;
export type GameState = typeof gameStates.$inferSelect;

// Chat Messages Table
export const chatMessages = pgTable("chat_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").notNull().references(() => gameSessions.id, { onDelete: "cascade" }),
  sender: text("sender").notNull(), // 'user', 'ai', 'system'
  text: text("text").notNull(),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
});

export const insertChatMessageSchema = createInsertSchema(chatMessages).omit({
  id: true,
  timestamp: true,
});

export type InsertChatMessage = z.infer<typeof insertChatMessageSchema>;
export type ChatMessage = typeof chatMessages.$inferSelect;

// Solo Sessions Table - AI-generated one-off campaigns
export const soloSessions = pgTable("solo_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  characterId: varchar("character_id").notNull().references(() => characters.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("active"), // 'active', 'paused', 'completed', 'failed'
  campaignName: text("campaign_name").notNull(),
  campaignDescription: text("campaign_description"),
  currentMapId: varchar("current_map_id"),
  currentHp: integer("current_hp"),
  maxHp: integer("max_hp"),
  tempHp: integer("temp_hp").default(0),
  hitDiceRemaining: integer("hit_dice_remaining"), // PHB p. 186 - Hit dice for short rest healing
  hitDiceMax: integer("hit_dice_max"), // Max hit dice = character level
  lastLongRestAt: timestamp("last_long_rest_at"), // Track 24-hour long rest cooldown
  spellSlots: jsonb("spell_slots").default({}), // { "1": { used: 0, max: 2 }, "2": { used: 0, max: 1 }, ... }
  classResources: jsonb("class_resources").default({}), // ClassResources - Rage uses, Ki points, Channel Divinity, etc.
  conditions: text("conditions").array().default([]), // ['poisoned', 'prone', etc.]
  narrativeState: jsonb("narrative_state").default({}), // AI context, story progress
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertSoloSessionSchema = createInsertSchema(soloSessions).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertSoloSession = z.infer<typeof insertSoloSessionSchema>;
export type SoloSession = typeof soloSessions.$inferSelect;

// Environment types for map theming
export type MapEnvironment = 'dungeon' | 'forest' | 'cave' | 'swamp' | 'ruins' | 'crypt' | 'temple' | 'desert' | 'city' | 'village' | 'mountain' | 'coast';

// Solo Maps Table - AI-generated map layouts with fog of war
export const soloMaps = pgTable("solo_maps", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").notNull().references(() => soloSessions.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  environment: text("environment").default("dungeon"), // MapEnvironment - determines hex textures
  width: integer("width").notNull().default(20),
  height: integer("height").notNull().default(15),
  layout: jsonb("layout").notNull().default([]), // Array of hex data: { q, r, terrain, walkable, contents }
  fogState: jsonb("fog_state").notNull().default([]), // Array of revealed hex coordinates: { q, r }
  playerPosition: jsonb("player_position").default({ q: 0, r: 0 }), // Current player hex position
  exits: jsonb("exits").default([]), // Array of exit points leading to other maps
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertSoloMapSchema = createInsertSchema(soloMaps).omit({
  id: true,
  createdAt: true,
});

export type InsertSoloMap = z.infer<typeof insertSoloMapSchema>;
export type SoloMap = typeof soloMaps.$inferSelect;

// Solo Encounters Table - Combat encounters with initiative tracking
export const soloEncounters = pgTable("solo_encounters", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").notNull().references(() => soloSessions.id, { onDelete: "cascade" }),
  mapId: varchar("map_id").notNull().references(() => soloMaps.id, { onDelete: "cascade" }),
  combatMapId: varchar("combat_map_id"), // Reference to dedicated combat map
  status: text("status").notNull().default("pending"), // 'pending', 'active', 'completed', 'fled'
  name: text("name"),
  description: text("description"),
  monsters: jsonb("monsters").notNull().default([]), // Array of monster instances with HP, position, conditions
  initiativeOrder: jsonb("initiative_order").notNull().default([]), // Ordered array of { id, name, initiative, isPlayer }
  currentTurnIndex: integer("current_turn_index").default(0),
  round: integer("round").default(1),
  combatState: jsonb("combat_state").default({}), // Per-combatant action economy tracking
  playerPosition: jsonb("player_position").default({ q: 0, r: 0 }), // Player position on combat map
  spawnPosition: jsonb("spawn_position").default(null), // Original hex position where encounter was triggered
  loot: jsonb("loot").default([]), // Rewards after combat
  experienceReward: integer("experience_reward").default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertSoloEncounterSchema = createInsertSchema(soloEncounters).omit({
  id: true,
  createdAt: true,
});

export type InsertSoloEncounter = z.infer<typeof insertSoloEncounterSchema>;
export type SoloEncounter = typeof soloEncounters.$inferSelect;

// Ability Loadouts Table - WoW-style action bar configuration per character
export const abilityLoadouts = pgTable("ability_loadouts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  characterId: varchar("character_id").notNull().references(() => characters.id, { onDelete: "cascade" }),
  slots: jsonb("slots").notNull().default({}), // { "1": { type: "spell", id: "fireball" }, "2": { type: "ability", id: "action-surge" }, ... }
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertAbilityLoadoutSchema = createInsertSchema(abilityLoadouts).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertAbilityLoadout = z.infer<typeof insertAbilityLoadoutSchema>;
export type AbilityLoadout = typeof abilityLoadouts.$inferSelect;

// Solo Logs Table - Game event logging (dice rolls, actions, etc.)
export const soloLogs = pgTable("solo_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").notNull().references(() => soloSessions.id, { onDelete: "cascade" }),
  type: text("type").notNull(), // 'dice_roll', 'attack', 'damage', 'save', 'check', 'ability', 'movement', 'narrative'
  actor: text("actor"), // Who performed the action
  target: text("target"), // Who was targeted
  payload: jsonb("payload").notNull().default({}), // Type-specific data
  result: text("result"), // Success, failure, etc.
  timestamp: timestamp("timestamp").defaultNow().notNull(),
});

export const insertSoloLogSchema = createInsertSchema(soloLogs).omit({
  id: true,
  timestamp: true,
});

export type InsertSoloLog = z.infer<typeof insertSoloLogSchema>;
export type SoloLog = typeof soloLogs.$inferSelect;

// PHB Cover types (p. 196) - defined early for use in HexCell
export type CoverType = 'none' | 'half' | 'threeQuarters' | 'full';

// Type definitions for JSONB fields
export interface HexCell {
  q: number;
  r: number;
  terrain: 'floor' | 'wall' | 'water' | 'lava' | 'pit' | 'door' | 'chest' | 'stairs';
  walkable: boolean;
  contents?: string; // Item, trap, or interactable ID
  elevation?: number;
  // PHB Cover (p. 196)
  cover?: CoverType; // Cover provided by this hex
  difficultTerrain?: boolean; // Movement costs double
}

export interface MonsterAction {
  name: string;
  attackBonus?: number;
  damage?: string; // "1d8+3"
  damageType?: string;
  range?: string; // "5 ft" or "60 ft"
  description?: string;
  recharge?: string; // "5-6" for recharge abilities
  isRecharging?: boolean;
  uses?: number; // Limited use abilities
  maxUses?: number;
}

export interface MonsterInstance {
  id: string;
  monsterId: string; // Reference to Open5e monster
  name: string;
  currentHp: number;
  maxHp: number;
  ac: number;
  speed: number; // Movement speed in feet
  position: { q: number; r: number };
  conditions: string[];
  isHostile: boolean;
  // Combat stats
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
  // Actions available
  actions: MonsterAction[];
  multiattack?: string; // Description of multiattack
  // Per-turn tracking (reset each turn)
  movementRemaining: number;
  actionUsed: boolean;
  bonusActionUsed: boolean;
  reactionUsed: boolean;
}

export interface CombatantTurnState {
  id: string;
  isPlayer: boolean;
  movementRemaining: number; // In feet
  actionUsed: boolean;
  bonusActionUsed: boolean;
  reactionUsed: boolean;
  hasHaste?: boolean;
  extraAttacksRemaining?: number;
  // PHB Combat Actions state
  hasDisengaged?: boolean;   // Disengage action used - no opportunity attacks
  hasDodged?: boolean;       // Dodge action - attacks against have disadvantage
  hasReadied?: boolean;      // Ready action - waiting for trigger
  readiedAction?: {
    trigger: string;
    actionType: string;
    targetId?: string;
    spellId?: string;
  };
  isHidden?: boolean;        // Hide action successful
  stealthRoll?: number;      // Result of stealth check for hiding
  deathSaveRolledThisTurn?: boolean; // PHB: One death save per turn
}

// PHB Death Saving Throws (PHB p. 197)
export interface DeathSaveState {
  successes: number; // 0-3
  failures: number;  // 0-3
  stable: boolean;   // Stable but unconscious
  dead: boolean;     // Failed 3 death saves
}

// Condition with duration tracking
export interface ActiveCondition {
  id: string; // blinded, charmed, rage, etc.
  name: string;
  source: string; // What caused this condition (spell name, ability, etc.)
  sourceId?: string; // ID of the source (monster, player, spell)
  duration: number; // -1 for indefinite, or rounds remaining
  endTrigger?: 'start_of_turn' | 'end_of_turn' | 'save_success' | 'concentration_broken';
  saveDC?: number; // If condition can be saved against
  saveAbility?: 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
  // Buff effects (for abilities like Rage, Reckless Attack, etc.)
  damageBonus?: number; // Extra damage on attacks
  resistances?: string[]; // Damage types to resist (half damage)
  advantageOn?: string[]; // Types of rolls to gain advantage on
  grantAdvantageToEnemies?: boolean; // Enemies have advantage against you
}

// Concentration tracking (PHB p. 203)
export interface ConcentrationState {
  spellId: string;
  spellName: string;
  startRound: number;
  duration: number; // -1 for "concentration up to X", or specific rounds
  targetIds?: string[]; // IDs of affected creatures/areas
}

export interface CombatState {
  turnStates: Record<string, CombatantTurnState>; // Keyed by combatant ID
  round: number;
  currentTurnId: string; // ID of current combatant
  combatLog: string[]; // Recent combat messages
  classResources?: ClassResources; // Track class-specific resources
  // PHB Combat enhancements
  surprisedIds?: string[]; // IDs of surprised combatants (skip first turn)
  playerDeathSaves?: DeathSaveState; // Player death save tracking
  playerConditions?: ActiveCondition[]; // Active conditions on player
  playerConcentration?: ConcentrationState; // Player's concentration spell
  monsterConcentrations?: Record<string, ConcentrationState>; // Monster concentrations keyed by monster ID
}

// PHB Class Resource Tracking
export interface ClassResources {
  // Barbarian
  rageUses?: { current: number; max: number };
  // Bard
  bardicInspiration?: { current: number; max: number };
  // Cleric/Paladin
  channelDivinity?: { current: number; max: number };
  layOnHandsPool?: number;
  // Druid
  wildShapeUses?: { current: number; max: number };
  // Fighter
  actionSurge?: { current: number; max: number };
  secondWind?: { current: number; max: number };
  // Monk
  kiPoints?: { current: number; max: number };
  // Paladin
  divineSmite?: boolean; // Just tracks if available (uses spell slots)
  // Sorcerer
  sorceryPoints?: { current: number; max: number };
  // Warlock (Pact Magic handled separately)
  // Wizard
  arcaneRecovery?: { usedThisDay: boolean };
}

export interface InitiativeEntry {
  id: string;
  name: string;
  initiative: number;
  isPlayer: boolean;
  dexMod: number;
}

export interface ActionSlot {
  type: 'spell' | 'ability' | 'item' | 'weapon' | 'empty';
  id?: string;
  name?: string;
  iconUrl?: string;
  cooldownRemaining?: number;
  charges?: number;
  maxCharges?: number;
}

export interface DiceRoll {
  dice: string; // "1d20", "2d6+3", etc.
  rolls: number[];
  modifier: number;
  total: number;
  type: 'attack' | 'damage' | 'save' | 'check' | 'initiative' | 'healing';
  advantage?: boolean;
  disadvantage?: boolean;
  criticalHit?: boolean;
  criticalMiss?: boolean;
}

// Character equipment and inventory types
export interface EquipmentSlots {
  // Body slots
  head?: EquipmentItem;      // Helms, hats, circlets, headbands, crowns
  neck?: EquipmentItem;      // Amulets, necklaces, periapts, medallions
  back?: EquipmentItem;      // Cloaks, capes, mantles
  chest?: EquipmentItem;     // Armor, robes, vests
  wrist?: EquipmentItem;     // Bracers, bracelets, vambraces
  hands?: EquipmentItem;     // Gloves, gauntlets
  waist?: EquipmentItem;     // Belts, girdles, sashes
  ring1?: EquipmentItem;     // Ring (left hand)
  ring2?: EquipmentItem;     // Ring (right hand)
  feet?: EquipmentItem;      // Boots, shoes, slippers
  // Weapon/held slots
  mainHand?: EquipmentItem;  // Primary weapon, rod, staff, wand
  offHand?: EquipmentItem;   // Shield, secondary weapon, or focus
  ranged?: EquipmentItem;    // Bow, crossbow, or ranged weapon
  ammunition?: EquipmentItem; // Arrows, bolts, etc.
  // Calculated values
  armorClass?: number;       // Total AC from equipped items
}

export interface EquipmentItem {
  id: string;
  name: string;
  category: 'weapon' | 'armor' | 'shield' | 'gear' | 'magic' | 'consumable' | 'focus' | 'other';
  weight: number;
  quantity: number;
  equipped: boolean;
  attuned: boolean;
  isFocus: boolean;
  requiresAttunement: boolean;
  attunementRequirement?: string; // e.g., "by a cleric or paladin"
  description?: string;
  properties?: string;
  damage?: string; // "1d8+STR"
  damageType?: string;
  acBonus?: number;
  baseAC?: number; // For armor
  magicBonus?: number;
  statModifiers?: { stat: string; value: number }[];
  saveBonus?: number;
  attackBonus?: number;
  range?: string;
  slot?: 'head' | 'neck' | 'back' | 'chest' | 'wrist' | 'hands' | 'waist' | 'ring1' | 'ring2' | 'feet' | 'mainHand' | 'offHand' | 'ranged' | 'ammunition';
  armorType?: 'light' | 'medium' | 'heavy' | 'shield';
  stealthDisadvantage?: boolean;
  strRequirement?: number;
  rarity?: 'common' | 'uncommon' | 'rare' | 'very rare' | 'legendary' | 'artifact';
  itemType?: string; // Open5e item type
  sourceSlug?: string; // Open5e source slug for reference
  subtype?: string; // e.g., "studded leather", "longsword", etc.
  weaponType?: 'simple' | 'martial'; // PHB weapon category
}

export interface CharacterSpells {
  known: SpellEntry[];
  prepared: string[]; // Spell IDs
  slotsMax: Record<string, number>; // { "1": 4, "2": 3, ... }
  slotsUsed: Record<string, number>;
  cantripsKnown: SpellEntry[];
  spellcastingAbility?: string; // 'int', 'wis', 'cha'
  spellSaveDC?: number;
  spellAttackBonus?: number;
}

export interface SpellEntry {
  id: string;
  name: string;
  level: number;
  school: string;
  castingTime: string;
  range: string;
  components: string;
  duration: string;
  description: string;
  damage?: string;
  damageType?: string;
  savingThrow?: string;
  ritual?: boolean;
  concentration?: boolean;
}

export interface CharacterSkills {
  acrobatics?: { proficient: boolean; expertise: boolean };
  animalHandling?: { proficient: boolean; expertise: boolean };
  arcana?: { proficient: boolean; expertise: boolean };
  athletics?: { proficient: boolean; expertise: boolean };
  deception?: { proficient: boolean; expertise: boolean };
  history?: { proficient: boolean; expertise: boolean };
  insight?: { proficient: boolean; expertise: boolean };
  intimidation?: { proficient: boolean; expertise: boolean };
  investigation?: { proficient: boolean; expertise: boolean };
  medicine?: { proficient: boolean; expertise: boolean };
  nature?: { proficient: boolean; expertise: boolean };
  perception?: { proficient: boolean; expertise: boolean };
  performance?: { proficient: boolean; expertise: boolean };
  persuasion?: { proficient: boolean; expertise: boolean };
  religion?: { proficient: boolean; expertise: boolean };
  sleightOfHand?: { proficient: boolean; expertise: boolean };
  stealth?: { proficient: boolean; expertise: boolean };
  survival?: { proficient: boolean; expertise: boolean };
}

export interface CharacterFeature {
  id: string;
  name: string;
  source: string; // 'race', 'class', 'subclass', 'background', 'feat'
  level?: number;
  description: string;
  usesRemaining?: number;
  usesMax?: number;
  rechargeOn?: 'short' | 'long' | 'dawn';
  isPassive: boolean;
  combatAction?: boolean; // Can be used in combat
  actionType?: 'action' | 'bonus' | 'reaction' | 'free';
  damage?: string;
  damageType?: string;
  savingThrow?: string;
  range?: string;
}

export interface CharacterProficiencies {
  armor: string[];
  weapons: string[];
  tools: string[];
  savingThrows: string[];
  languages: string[];
}

// D&D 5e Encounter and Loot Types
export interface EncounterDifficulty {
  easy: number;
  medium: number;
  hard: number;
  deadly: number;
}

// XP thresholds per character level (from DMG)
export const XP_THRESHOLDS: Record<number, EncounterDifficulty> = {
  1: { easy: 25, medium: 50, hard: 75, deadly: 100 },
  2: { easy: 50, medium: 100, hard: 150, deadly: 200 },
  3: { easy: 75, medium: 150, hard: 225, deadly: 400 },
  4: { easy: 125, medium: 250, hard: 375, deadly: 500 },
  5: { easy: 250, medium: 500, hard: 750, deadly: 1100 },
  6: { easy: 300, medium: 600, hard: 900, deadly: 1400 },
  7: { easy: 350, medium: 750, hard: 1100, deadly: 1700 },
  8: { easy: 450, medium: 900, hard: 1400, deadly: 2100 },
  9: { easy: 550, medium: 1100, hard: 1600, deadly: 2400 },
  10: { easy: 600, medium: 1200, hard: 1900, deadly: 2800 },
  11: { easy: 800, medium: 1600, hard: 2400, deadly: 3600 },
  12: { easy: 1000, medium: 2000, hard: 3000, deadly: 4500 },
  13: { easy: 1100, medium: 2200, hard: 3400, deadly: 5100 },
  14: { easy: 1250, medium: 2500, hard: 3800, deadly: 5700 },
  15: { easy: 1400, medium: 2800, hard: 4300, deadly: 6400 },
  16: { easy: 1600, medium: 3200, hard: 4800, deadly: 7200 },
  17: { easy: 2000, medium: 3900, hard: 5900, deadly: 8800 },
  18: { easy: 2100, medium: 4200, hard: 6300, deadly: 9500 },
  19: { easy: 2400, medium: 4900, hard: 7300, deadly: 10900 },
  20: { easy: 2800, medium: 5700, hard: 8500, deadly: 12700 },
};

// Monster XP by CR
export const CR_XP: Record<string, number> = {
  '0': 10, '1/8': 25, '1/4': 50, '1/2': 100,
  '1': 200, '2': 450, '3': 700, '4': 1100, '5': 1800,
  '6': 2300, '7': 2900, '8': 3900, '9': 5000, '10': 5900,
  '11': 7200, '12': 8400, '13': 10000, '14': 11500, '15': 13000,
  '16': 15000, '17': 18000, '18': 20000, '19': 22000, '20': 25000,
  '21': 33000, '22': 41000, '23': 50000, '24': 62000, '25': 75000,
  '26': 90000, '27': 105000, '28': 120000, '29': 135000, '30': 155000,
};

export interface TreasureRoll {
  coins: { cp: number; sp: number; ep: number; gp: number; pp: number };
  gems: { value: number; count: number; description: string }[];
  art: { value: number; count: number; description: string }[];
  magicItems: { name: string; rarity: string; description: string }[];
}

// ============= VISION & FOG OF WAR =============
// D&D 5e Vision Rules (PHB p. 183-185)
// Standard darkvision is 60 ft, superior darkvision is 120 ft
// Bright light allows full vision, dim light provides disadvantage on Perception
// In darkness without darkvision, characters are effectively blind

// Darkvision by race (in feet) - based on PHB/SRD
export const RACE_DARKVISION: Record<string, number> = {
  // Races with 60 ft darkvision
  'dwarf': 60,
  'hill-dwarf': 60,
  'mountain-dwarf': 60,
  'elf': 60,
  'high-elf': 60,
  'wood-elf': 60,
  'gnome': 60,
  'forest-gnome': 60,
  'rock-gnome': 60,
  'half-elf': 60,
  'half-orc': 60,
  'tiefling': 60,
  'aasimar': 60,
  'genasi': 60,
  'tabaxi': 60,
  'triton': 60,
  'firbolg': 60,
  'goliath': 0, // Goliaths don't have darkvision
  'bugbear': 60,
  'goblin': 60,
  'hobgoblin': 60,
  'kobold': 60,
  'orc': 60,
  'yuan-ti': 60,
  // Races with 120 ft superior darkvision
  'drow': 120,
  'dark-elf': 120,
  'deep-gnome': 120,
  'svirfneblin': 120,
  'duergar': 120,
  'gray-dwarf': 120,
  // Races without darkvision
  'human': 0,
  'halfling': 0,
  'lightfoot-halfling': 0,
  'stout-halfling': 0,
  'dragonborn': 0,
  'aarakocra': 0,
  'kenku': 0,
  'lizardfolk': 0,
  'tortle': 0,
};

// Default vision range in normal/bright light (in feet)
export const DEFAULT_VISION_RANGE = 60;

// Hex size in feet (for movement and vision calculations)
export const HEX_SIZE_FEET = 10; // Each hex represents 10 feet

// Calculate vision range in hexes based on race and equipment
export function getVisionRangeInHexes(
  raceName: string,
  equipmentDarkvision: number = 0,
  inDarkness: boolean = false
): number {
  // Normalize race name for lookup
  const normalizedRace = raceName.toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '');
  
  // Get base darkvision from race
  let darkvisionFeet = RACE_DARKVISION[normalizedRace] ?? 0;
  
  // Add equipment bonuses (e.g., Goggles of Night grant 60 ft darkvision)
  darkvisionFeet = Math.max(darkvisionFeet, equipmentDarkvision);
  
  // In darkness, vision is limited to darkvision range
  // In normal light, everyone can see DEFAULT_VISION_RANGE
  const visionFeet = inDarkness ? darkvisionFeet : Math.max(darkvisionFeet, DEFAULT_VISION_RANGE);
  
  // Convert feet to hex units (round up to ensure good visibility)
  const visionHexes = Math.ceil(visionFeet / HEX_SIZE_FEET);
  
  // Minimum vision of 1 hex (can always see current position)
  return Math.max(1, visionHexes);
}

// Get hexes within vision range using axial distance
export function getHexesInVisionRange(
  centerQ: number,
  centerR: number,
  rangeHexes: number
): Array<{ q: number; r: number }> {
  const hexes: Array<{ q: number; r: number }> = [];
  
  for (let dq = -rangeHexes; dq <= rangeHexes; dq++) {
    for (let dr = -rangeHexes; dr <= rangeHexes; dr++) {
      // Axial distance formula for hex grids
      const ds = -dq - dr;
      const distance = Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
      
      if (distance <= rangeHexes) {
        hexes.push({ q: centerQ + dq, r: centerR + dr });
      }
    }
  }
  
  return hexes;
}
