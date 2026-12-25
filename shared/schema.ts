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
  // Ability score breakdown tracking (nullable for legacy characters)
  abilityBreakdown: jsonb("ability_breakdown").default(null),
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
  bank: jsonb("bank").default([]),
  bankCoins: jsonb("bank_coins").default({ cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }),
  racialSpells: jsonb("racial_spells").default([]),
  backgroundDetails: jsonb("background_details").default({}),
  classFeatures: jsonb("class_features").default({}),
  encounteredMonsters: text("encountered_monsters").array().default([]),
  activeQuests: jsonb("active_quests").default([]),
  completedQuests: text("completed_quests").array().default([]),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertCharacterSchema = createInsertSchema(characters).omit({
  id: true,
  createdAt: true,
});

export const inventoryItemSchema = z.object({
  id: z.string().optional(),
  name: z.string(),
  quantity: z.number().int().min(0),
  type: z.string(),
  weight: z.number().optional(),
  value: z.union([z.string(), z.number()]).optional(),
  description: z.string().optional(),
  equipped: z.boolean().optional(),
  isConsumable: z.boolean().optional(),
  isStackable: z.boolean().optional(),
  stackLimit: z.number().int().min(1).max(100).optional(),
  category: z.enum(['weapon', 'armor', 'potion', 'consumable', 'crafting', 'tool', 'treasure', 'misc', 'shield', 'ring', 'wondrousItem', 'scroll', 'wand', 'rod', 'staff', 'gear', 'trinket', 'component', 'magic-item']).optional(),
  rarity: z.enum(['common', 'uncommon', 'rare', 'very-rare', 'legendary', 'epic', 'artifact']).optional(),
  source: z.string().optional(),
  magical: z.boolean().optional(),
}).passthrough();

export const bankItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  quantity: z.number().int().min(0),
  type: z.string(),
  weight: z.number().optional(),
  value: z.string().optional(),
  description: z.string().optional(),
  isStackable: z.boolean().optional(),
  stackLimit: z.number().int().min(1).max(100).optional(),
  category: z.enum(['weapon', 'armor', 'potion', 'consumable', 'crafting', 'tool', 'treasure', 'misc', 'shield', 'ring', 'wondrousItem', 'scroll', 'wand', 'rod', 'staff', 'gear', 'trinket', 'component', 'magic-item']).optional(),
  rarity: z.enum(['common', 'uncommon', 'rare', 'very-rare', 'legendary', 'epic', 'artifact']).optional(),
});

export const coinsSchema = z.object({
  cp: z.number().int().min(0),
  sp: z.number().int().min(0),
  ep: z.number().int().min(0),
  gp: z.number().int().min(0),
  pp: z.number().int().min(0),
});

// Ability score breakdown - tracks all sources of each ability score
export const abilityScoreSourceSchema = z.object({
  base: z.number().int().min(1).max(20),
  racial: z.number().int().default(0),
  asi: z.number().int().default(0),
  magic: z.number().int().default(0),
  other: z.number().int().default(0),
  setTo: z.number().int().optional(), // For items like Amulet of Health that set score to a fixed value
  setToSource: z.string().optional(), // Name of item providing set-to effect
});

export const abilityBreakdownSchema = z.object({
  str: abilityScoreSourceSchema.optional(),
  dex: abilityScoreSourceSchema.optional(),
  con: abilityScoreSourceSchema.optional(),
  int: abilityScoreSourceSchema.optional(),
  wis: abilityScoreSourceSchema.optional(),
  cha: abilityScoreSourceSchema.optional(),
  legacyImport: z.boolean().optional(), // True if this was backfilled from legacy data
  lastUpdated: z.string().optional(), // ISO timestamp of last update
});

export type AbilityScoreSource = z.infer<typeof abilityScoreSourceSchema>;
export type AbilityBreakdown = z.infer<typeof abilityBreakdownSchema>;

export const racialSpellSchema = z.object({
  spellId: z.string(),
  spellName: z.string(),
  level: z.number().int().min(0),
  levelGranted: z.number().int().min(1),
  usesPerDay: z.number().int().min(1).optional(),
  usesRemaining: z.number().int().min(0).optional(),
  spellcastingAbility: z.enum(['int', 'wis', 'cha']).optional(),
  source: z.string(),
});

export const backgroundDetailsSchema = z.object({
  gender: z.string().optional(),
  alignment: z.string().optional(),
  backstory: z.string().optional(),
  customLineage: z.string().optional(),
  customSubclass: z.string().optional(),
  hpRolls: z.array(z.number().int().min(1).max(12)).max(19).optional(),
  name: z.string().optional(),
  feature: z.string().optional(),
  featureDescription: z.string().optional(),
  personalityTraits: z.array(z.string()).optional(),
  ideals: z.array(z.string()).optional(),
  bonds: z.array(z.string()).optional(),
  flaws: z.array(z.string()).optional(),
  skillProficiencies: z.array(z.string()).optional(),
  toolProficiencies: z.array(z.string()).optional(),
  languages: z.array(z.string()).optional(),
  equipment: z.array(z.string()).optional(),
});

export const classFeaturesSchema = z.object({
  selectedOptions: z.record(z.string(), z.string()).optional(),
  fightingStyle: z.string().optional(),
  classLevels: z.record(z.string(),z.number().int().min(1).max(20)).optional(),
  subclasses: z.record(z.string(),z.string()).optional(),
  feats: z.array(z.string()).optional(),
  metamagic: z.array(z.string()).optional(),
  invocations: z.array(z.string()).optional(),
  maneuvers: z.array(z.string()).optional(),
  infusions: z.array(z.string()).optional(),
  totemSpirit: z.string().optional(),
  dragonAncestor: z.string().optional(),
  arcaneTradition: z.string().optional(),
  divineDomain: z.string().optional(),
  patrons: z.string().optional(),
  pactBoon: z.string().optional(),
  monkTradition: z.string().optional(),
  bardCollege: z.string().optional(),
  sorcerousOrigin: z.string().optional(),
  roguishArchetype: z.string().optional(),
  druidCircle: z.string().optional(),
  rangerArchetype: z.string().optional(),
  paladinOath: z.string().optional(),
});

export const spellsSchema = z.object({
  prepared: z.array(z.string()).optional(),
  known: z.array(z.string()).optional(),
  cantripsKnown: z.array(z.string()).optional(),
  slotsMax: z.record(z.string(), z.number()).optional(),
  slotsUsed: z.record(z.string(), z.number()).optional(),
  racialSpells: z.array(racialSpellSchema).optional(),
});

// Quest objective schema for tracking progress
export const questObjectiveSchema = z.object({
  type: z.enum(['kill', 'collect', 'boss', 'explore', 'escort']),
  target: z.string(),
  count: z.number().int().min(1),
  current: z.number().int().min(0).default(0),
});

// Active quest schema stored on character
export const activeQuestSchema = z.object({
  questId: z.string(),
  name: z.string(),
  description: z.string().optional(),
  objectives: z.array(questObjectiveSchema),
  acceptedAt: z.number(),
  rewards: z.object({
    xp: z.number().optional(),
    gold: z.number().optional(),
  }).optional(),
});

export const updateCharacterSchema = z.object({
  inventory: z.array(inventoryItemSchema).optional(),
  coins: coinsSchema.optional(),
  spells: spellsSchema.optional(),
  equipment: z.record(z.any()).optional(),
  level: z.number().int().min(1).max(20).optional(),
  experience: z.number().int().min(0).optional(),
  features: z.array(z.any()).optional(),
  bank: z.array(bankItemSchema).optional(),
  bankCoins: coinsSchema.optional(),
  racialSpells: z.array(racialSpellSchema).optional(),
  backgroundDetails: backgroundDetailsSchema.optional(),
  classFeatures: classFeaturesSchema.optional(),
  background: z.string().optional(),
  subclass: z.string().optional(),
  encounteredMonsters: z.array(z.string()).optional(),
  activeQuests: z.array(activeQuestSchema).optional(),
  completedQuests: z.array(z.string()).optional(),
});

export type InsertCharacter = z.infer<typeof insertCharacterSchema>;
export type UpdateCharacter = z.infer<typeof updateCharacterSchema>;
export type Character = typeof characters.$inferSelect;
export type InventoryItem = z.infer<typeof inventoryItemSchema>;
export type BankItem = z.infer<typeof bankItemSchema>;
export type RacialSpell = z.infer<typeof racialSpellSchema>;
export type BackgroundDetails = z.infer<typeof backgroundDetailsSchema>;
export type ClassFeatures = z.infer<typeof classFeaturesSchema>;
export type Coins = z.infer<typeof coinsSchema>;
export type QuestObjective = z.infer<typeof questObjectiveSchema>;
export type ActiveQuest = z.infer<typeof activeQuestSchema>;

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
  objective: jsonb("objective").default(null), // { type, description, targetMapId, targetHex, discovered, completed }
  objectivesCompleted: integer("objectives_completed").default(0), // Track total objectives completed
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
  objectiveHex: jsonb("objective_hex").default(null), // { q, r } - Location of campaign objective on this map (if any)
  hasObjective: boolean("has_objective").default(false), // Whether this map contains the campaign objective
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

// NPC Party Members Table - AI-controlled companions for solo play
export const soloPartyMembers = pgTable("solo_party_members", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").notNull().references(() => soloSessions.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  npcClass: text("npc_class").notNull(), // Fighter, Cleric, Wizard, Rogue, etc.
  level: integer("level").notNull().default(1),
  role: text("role").notNull().default("striker"), // 'healer', 'tank', 'striker', 'controller', 'support'
  // Ability Scores
  str: integer("str").notNull().default(10),
  dex: integer("dex").notNull().default(10),
  con: integer("con").notNull().default(10),
  int: integer("int").notNull().default(10),
  wis: integer("wis").notNull().default(10),
  cha: integer("cha").notNull().default(10),
  // Combat Stats
  currentHp: integer("current_hp").notNull(),
  maxHp: integer("max_hp").notNull(),
  tempHp: integer("temp_hp").default(0),
  ac: integer("ac").notNull().default(10),
  speed: integer("speed").notNull().default(30),
  // Resources
  hitDiceRemaining: integer("hit_dice_remaining"),
  hitDiceMax: integer("hit_dice_max"),
  spellSlots: jsonb("spell_slots").default({}), // { "1": { used: 0, max: 2 }, ... }
  classResources: jsonb("class_resources").default({}), // Ki, Rage, Channel Divinity, etc.
  // Equipment & Spells
  equipment: jsonb("equipment").notNull().default([]), // Array of equipped items
  preparedSpells: text("prepared_spells").array().default([]), // Array of spell names
  knownCantrips: text("known_cantrips").array().default([]),
  // State
  conditions: text("conditions").array().default([]),
  isActive: boolean("is_active").notNull().default(true),
  portraitUrl: text("portrait_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertSoloPartyMemberSchema = createInsertSchema(soloPartyMembers).omit({
  id: true,
  createdAt: true,
});

export type InsertSoloPartyMember = z.infer<typeof insertSoloPartyMemberSchema>;
export type SoloPartyMember = typeof soloPartyMembers.$inferSelect;

// NPC Role type for AI decision making
export type NPCRole = 'healer' | 'tank' | 'striker' | 'controller' | 'support';

// NPC Combat Instance - runtime state during encounters
export interface NPCCombatInstance {
  id: string; // References soloPartyMembers.id
  name: string;
  npcClass: string;
  role: NPCRole;
  currentHp: number;
  maxHp: number;
  tempHp: number;
  ac: number;
  speed: number;
  position: { q: number; r: number };
  conditions: string[];
  // Ability scores for combat calculations
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
  // Combat tracking
  movementRemaining: number;
  actionUsed: boolean;
  bonusActionUsed: boolean;
  reactionUsed: boolean;
  // Spellcasting
  spellSlots: Record<string, { used: number; max: number }>;
  preparedSpells: string[];
  knownCantrips: string[];
  concentrationSpell?: { spellName: string; duration: number };
  // Class resources
  classResources: ClassResources;
  // Equipment for attack calculations
  equipment: NPCEquipmentItem[];
}

// Simplified equipment for NPCs
export interface NPCEquipmentItem {
  id: string;
  name: string;
  type: 'weapon' | 'armor' | 'shield' | 'focus' | 'gear';
  equipped: boolean;
  // Weapon properties
  damage?: string; // "1d8+3"
  damageType?: string;
  attackBonus?: number;
  range?: string; // "5 ft" or "60/120 ft"
  properties?: string[]; // finesse, light, two-handed, etc.
  // Armor properties
  acBonus?: number;
  armorType?: 'light' | 'medium' | 'heavy' | 'shield';
  // Magic properties
  isMagic?: boolean;
  magicBonus?: number;
}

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

// =====================================================
// BUNNY BERRY HILLS TRADE SKILL ZONE TABLES
// =====================================================

// Trade Zones - Main zone definitions (e.g., Bunny Berry Hills)
export const tradeZones = pgTable("trade_zones", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull().unique(),
  description: text("description"),
  gridSize: integer("grid_size").notNull().default(10), // 10x10 hex grid
  campHexQ: integer("camp_hex_q").notNull().default(5), // Central camp position
  campHexR: integer("camp_hex_r").notNull().default(5),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertTradeZoneSchema = createInsertSchema(tradeZones).omit({
  id: true,
  createdAt: true,
});

export type InsertTradeZone = z.infer<typeof insertTradeZoneSchema>;
export type TradeZone = typeof tradeZones.$inferSelect;

// Trade Regions - Themed areas within a zone (Berry Meadows, Crystal Caves, etc.)
export const tradeRegions = pgTable("trade_regions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  zoneId: varchar("zone_id").notNull().references(() => tradeZones.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  description: text("description"),
  biome: text("biome").notNull(), // meadow, cave, forest, foothills, etc.
  color: text("color").notNull().default("#4a7c4e"), // For map visualization
  levelRange: text("level_range").default("1-5"), // Difficulty range
  primaryMaterials: jsonb("primary_materials").default([]), // Material types found here
}, (table) => [
  index("idx_trade_regions_zone").on(table.zoneId),
]);

export const insertTradeRegionSchema = createInsertSchema(tradeRegions).omit({
  id: true,
});

export type InsertTradeRegion = z.infer<typeof insertTradeRegionSchema>;
export type TradeRegion = typeof tradeRegions.$inferSelect;

// Trade Hexes - Individual hex tiles in the zone grid
export const tradeHexes = pgTable("trade_hexes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  zoneId: varchar("zone_id").notNull().references(() => tradeZones.id, { onDelete: "cascade" }),
  regionId: varchar("region_id").references(() => tradeRegions.id, { onDelete: "set null" }),
  q: integer("q").notNull(), // Hex coordinates
  r: integer("r").notNull(),
  terrain: text("terrain").notNull().default("grass"), // grass, cave, forest, water, etc.
  isPassable: boolean("is_passable").notNull().default(true),
  isCamp: boolean("is_camp").notNull().default(false), // Central camp location
  baseDifficulty: integer("base_difficulty").notNull().default(10), // Base DC for gathering
  nodeSpawnChance: integer("node_spawn_chance").notNull().default(50), // % chance of nodes
  specialFeature: text("special_feature"), // boss_lair, secret_cache, etc.
}, (table) => [
  index("idx_trade_hexes_zone").on(table.zoneId),
  index("idx_trade_hexes_region").on(table.regionId),
  index("idx_trade_hexes_coords").on(table.q, table.r),
]);

export const insertTradeHexSchema = createInsertSchema(tradeHexes).omit({
  id: true,
});

export type InsertTradeHex = z.infer<typeof insertTradeHexSchema>;
export type TradeHex = typeof tradeHexes.$inferSelect;

// Crafting Professions - The 19 artisan tools/kits
export const craftingProfessions = pgTable("crafting_professions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  slug: text("slug").notNull().unique(), // alchemist, brewer, etc.
  name: text("name").notNull(),
  stationName: text("station_name").notNull(), // "Alchemist's Lab", "Forge", etc.
  governingAbility: text("governing_ability").notNull(), // int, wis, str, dex
  description: text("description"),
  stationDescription: text("station_description"),
  toolRequired: text("tool_required"), // "Alchemist's Supplies", etc.
  recipes: jsonb("recipes").default([]), // Available recipes for this profession
});

export const insertCraftingProfessionSchema = createInsertSchema(craftingProfessions).omit({
  id: true,
});

export type InsertCraftingProfession = z.infer<typeof insertCraftingProfessionSchema>;
export type CraftingProfession = typeof craftingProfessions.$inferSelect;

// Crafting Materials - Resources gathered from regions
export const craftingMaterials = pgTable("crafting_materials", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  rarity: text("rarity").notNull().default("common"), // common, uncommon, rare, epic
  professionId: varchar("profession_id").references(() => craftingProfessions.id),
  baseValueGp: integer("base_value_gp").notNull().default(1),
  gatherDC: integer("gather_dc").notNull().default(10),
  unitWeight: integer("unit_weight").default(0), // Weight per unit in pounds x10
  sourceRegions: jsonb("source_regions").default([]), // Region slugs where found
  dropWeight: integer("drop_weight").notNull().default(100), // For random selection
}, (table) => [
  index("idx_crafting_materials_profession").on(table.professionId),
  index("idx_crafting_materials_rarity").on(table.rarity),
]);

export const insertCraftingMaterialSchema = createInsertSchema(craftingMaterials).omit({
  id: true,
});

export type InsertCraftingMaterial = z.infer<typeof insertCraftingMaterialSchema>;
export type CraftingMaterial = typeof craftingMaterials.$inferSelect;

// Character Zone State - Player's progress in a zone
export const characterZoneState = pgTable("character_zone_state", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  characterId: varchar("character_id").notNull().references(() => characters.id, { onDelete: "cascade" }),
  zoneId: varchar("zone_id").notNull().references(() => tradeZones.id, { onDelete: "cascade" }),
  campUnlocked: boolean("camp_unlocked").notNull().default(true),
  campReputation: integer("camp_reputation").notNull().default(0),
  exploredHexes: jsonb("explored_hexes").default([]), // Array of {q, r} coords
  currentHexQ: integer("current_hex_q").default(5),
  currentHexR: integer("current_hex_r").default(5),
  lastVisit: timestamp("last_visit").defaultNow(),
  totalGatherAttempts: integer("total_gather_attempts").default(0),
  totalCraftAttempts: integer("total_craft_attempts").default(0),
}, (table) => [
  index("idx_character_zone_state_character").on(table.characterId),
  index("idx_character_zone_state_zone").on(table.zoneId),
]);

export const insertCharacterZoneStateSchema = createInsertSchema(characterZoneState).omit({
  id: true,
  lastVisit: true,
});

export type InsertCharacterZoneState = z.infer<typeof insertCharacterZoneStateSchema>;
export type CharacterZoneState = typeof characterZoneState.$inferSelect;

// Character Profession Progress - Skill progression per profession
export const characterProfessionProgress = pgTable("character_profession_progress", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  characterId: varchar("character_id").notNull().references(() => characters.id, { onDelete: "cascade" }),
  professionId: varchar("profession_id").notNull().references(() => craftingProfessions.id, { onDelete: "cascade" }),
  rank: text("rank").notNull().default("novice"), // novice, apprentice, journeyman, expert, master, legendary
  currentXp: integer("current_xp").notNull().default(0),
  totalCrafted: integer("total_crafted").notNull().default(0),
  criticalSuccesses: integer("critical_successes").notNull().default(0),
  failures: integer("failures").notNull().default(0),
  lastCraftAt: timestamp("last_craft_at"),
  purchasedRecipes: jsonb("purchased_recipes").default([]), // Array of recipe slugs purchased from vendor
}, (table) => [
  index("idx_character_profession_progress_character").on(table.characterId),
  index("idx_character_profession_progress_profession").on(table.professionId),
]);

export const insertCharacterProfessionProgressSchema = createInsertSchema(characterProfessionProgress).omit({
  id: true,
  lastCraftAt: true,
});

export type InsertCharacterProfessionProgress = z.infer<typeof insertCharacterProfessionProgressSchema>;
export type CharacterProfessionProgress = typeof characterProfessionProgress.$inferSelect;

// Character Material Inventory - Crafting materials storage (separate from main inventory)
// NOTE: material_id stores the material slug from shared/craftingMaterials.ts, NOT a foreign key
export const characterMaterialInventory = pgTable("character_material_inventory", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  characterId: varchar("character_id").notNull().references(() => characters.id, { onDelete: "cascade" }),
  materialId: varchar("material_id").notNull(), // Material slug from CRAFTING_MATERIALS constant
  quantity: integer("quantity").notNull().default(0),
  lastGatheredAt: timestamp("last_gathered_at"),
}, (table) => [
  index("idx_character_material_inventory_character").on(table.characterId),
  index("idx_character_material_inventory_material").on(table.materialId),
]);

export const insertCharacterMaterialInventorySchema = createInsertSchema(characterMaterialInventory).omit({
  id: true,
  lastGatheredAt: true,
});

export type InsertCharacterMaterialInventory = z.infer<typeof insertCharacterMaterialInventorySchema>;
export type CharacterMaterialInventory = typeof characterMaterialInventory.$inferSelect;

// Crafting Projects - Active crafting jobs
export const craftingProjects = pgTable("crafting_projects", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  characterId: varchar("character_id").notNull().references(() => characters.id, { onDelete: "cascade" }),
  professionId: varchar("profession_id").notNull().references(() => craftingProfessions.id, { onDelete: "cascade" }),
  recipeSlug: text("recipe_slug").notNull(),
  recipeName: text("recipe_name").notNull(),
  status: text("status").notNull().default("in_progress"), // in_progress, completed, failed, cancelled
  progressPercent: integer("progress_percent").notNull().default(0),
  targetGpValue: integer("target_gp_value").notNull(), // Total GP value to complete
  currentProgress: integer("current_progress").notNull().default(0), // GP worth of progress made
  craftingDays: integer("crafting_days").notNull().default(1), // Game days to complete (1 game day = 1 real hour)
  baseDC: integer("base_dc").notNull().default(10), // DC for crafting check
  requiredMaterials: jsonb("required_materials").notNull().default([]), // Snapshot of materials needed
  outputItem: jsonb("output_item"), // Resulting item on completion
  criticalBonus: text("critical_bonus"), // Any bonuses from critical successes
  craftingRolls: jsonb("crafting_rolls").default([]), // Array of all rolls made during crafting
  startedAt: timestamp("started_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
}, (table) => [
  index("idx_crafting_projects_character").on(table.characterId),
  index("idx_crafting_projects_status").on(table.status),
]);

export const insertCraftingProjectSchema = createInsertSchema(craftingProjects).omit({
  id: true,
  startedAt: true,
  completedAt: true,
});

export type InsertCraftingProject = z.infer<typeof insertCraftingProjectSchema>;
export type CraftingProject = typeof craftingProjects.$inferSelect;

// Crafting Project Events - Daily roll logs
export const craftingProjectEvents = pgTable("crafting_project_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  projectId: varchar("project_id").notNull().references(() => craftingProjects.id, { onDelete: "cascade" }),
  rollValue: integer("roll_value").notNull(), // d20 result
  modifiers: jsonb("modifiers").default({}), // Proficiency, ability mod, tool bonus
  totalRoll: integer("total_roll").notNull(),
  dc: integer("dc").notNull(),
  outcome: text("outcome").notNull(), // success, failure, critical_success, critical_failure
  progressDelta: integer("progress_delta").notNull().default(0), // GP worth of progress
  materialLoss: jsonb("material_loss"), // Materials lost on failure
  narrativeText: text("narrative_text"), // Flavor text
  timestamp: timestamp("timestamp").defaultNow().notNull(),
}, (table) => [
  index("idx_crafting_project_events_project").on(table.projectId),
]);

export const insertCraftingProjectEventSchema = createInsertSchema(craftingProjectEvents).omit({
  id: true,
  timestamp: true,
});

export type InsertCraftingProjectEvent = z.infer<typeof insertCraftingProjectEventSchema>;
export type CraftingProjectEvent = typeof craftingProjectEvents.$inferSelect;

// Crafted Items - Player-made items with unique names and attribution
export const craftedItems = pgTable("crafted_items", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  characterId: varchar("character_id").notNull().references(() => characters.id, { onDelete: "cascade" }),
  crafterName: text("crafter_name").notNull(), // Character name at time of creation
  professionSlug: text("profession_slug").notNull(),
  recipeSlug: text("recipe_slug").notNull(),
  generatedName: text("generated_name").notNull(), // AI/procedurally generated unique name
  baseName: text("base_name").notNull(), // Original recipe item name
  rarity: text("rarity").notNull().default("common"), // common, uncommon, rare, epic, legendary
  itemType: text("item_type").notNull(), // weapon, armor, potion, gear, trinket, etc.
  description: text("description").notNull(), // Includes "Crafted by: [Name]"
  properties: jsonb("properties").default({}), // Item stats, effects, bonuses
  gpValue: integer("gp_value").notNull().default(0),
  isCriticalSuccess: boolean("is_critical_success").notNull().default(false),
  criticalBonus: text("critical_bonus"), // Enhanced quality, extra effect, etc.
  regionCrafted: text("region_crafted"), // Where it was crafted
  materialsUsed: jsonb("materials_used").default([]), // Snapshot of materials
  craftedAt: timestamp("crafted_at").defaultNow().notNull(),
  isEquipped: boolean("is_equipped").notNull().default(false),
  isSold: boolean("is_sold").notNull().default(false),
  soldAt: timestamp("sold_at"),
  soldPrice: integer("sold_price"),
}, (table) => [
  index("idx_crafted_items_character").on(table.characterId),
  index("idx_crafted_items_profession").on(table.professionSlug),
  index("idx_crafted_items_rarity").on(table.rarity),
  index("idx_crafted_items_crafter").on(table.crafterName),
]);

export const insertCraftedItemSchema = createInsertSchema(craftedItems).omit({
  id: true,
  craftedAt: true,
  soldAt: true,
});

export type InsertCraftedItem = z.infer<typeof insertCraftedItemSchema>;
export type CraftedItem = typeof craftedItems.$inferSelect;

// Vendor Profiles - NPC merchants (Grink the Haggler)
export const vendorProfiles = pgTable("vendor_profiles", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  zoneId: varchar("zone_id").references(() => tradeZones.id, { onDelete: "cascade" }),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  title: text("title"),
  description: text("description"),
  buyMultiplier: integer("buy_multiplier").notNull().default(50), // % of base value when buying from players
  sellMultiplier: integer("sell_multiplier").notNull().default(100), // % of base value when selling to players
  haggleModifier: integer("haggle_modifier").notNull().default(6), // Vendor's Persuasion/Insight bonus
  inventorySlots: integer("inventory_slots").notNull().default(8),
  refreshIntervalMinutes: integer("refresh_interval_minutes").notNull().default(60), // How often stock refreshes
  specialAbilities: jsonb("special_abilities").default([]), // "identify", "quest_giver", etc.
});

export const insertVendorProfileSchema = createInsertSchema(vendorProfiles).omit({
  id: true,
});

export type InsertVendorProfile = z.infer<typeof insertVendorProfileSchema>;
export type VendorProfile = typeof vendorProfiles.$inferSelect;

// Vendor Inventory Snapshots - Current stock for a vendor
export const vendorInventorySnapshots = pgTable("vendor_inventory_snapshots", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  vendorId: varchar("vendor_id").notNull().references(() => vendorProfiles.id, { onDelete: "cascade" }),
  items: jsonb("items").notNull().default([]), // Array of items with prices
  generatedAt: timestamp("generated_at").defaultNow().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
}, (table) => [
  index("idx_vendor_inventory_snapshots_vendor").on(table.vendorId),
  index("idx_vendor_inventory_snapshots_expires").on(table.expiresAt),
]);

export const insertVendorInventorySnapshotSchema = createInsertSchema(vendorInventorySnapshots).omit({
  id: true,
  generatedAt: true,
});

export type InsertVendorInventorySnapshot = z.infer<typeof insertVendorInventorySnapshotSchema>;
export type VendorInventorySnapshot = typeof vendorInventorySnapshots.$inferSelect;

// Vendor Transactions - Buy/sell history
export const vendorTransactions = pgTable("vendor_transactions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  vendorId: varchar("vendor_id").notNull().references(() => vendorProfiles.id, { onDelete: "cascade" }),
  characterId: varchar("character_id").notNull().references(() => characters.id, { onDelete: "cascade" }),
  transactionType: text("transaction_type").notNull(), // buy, sell, haggle
  items: jsonb("items").notNull(), // Items involved
  basePrice: integer("base_price").notNull(),
  finalPrice: integer("final_price").notNull(),
  haggleRoll: integer("haggle_roll"),
  haggleSuccess: boolean("haggle_success"),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
}, (table) => [
  index("idx_vendor_transactions_vendor").on(table.vendorId),
  index("idx_vendor_transactions_character").on(table.characterId),
]);

export const insertVendorTransactionSchema = createInsertSchema(vendorTransactions).omit({
  id: true,
  timestamp: true,
});

export type InsertVendorTransaction = z.infer<typeof insertVendorTransactionSchema>;
export type VendorTransaction = typeof vendorTransactions.$inferSelect;

// Quest Catalog - Quest templates
export const questCatalog = pgTable("quest_catalog", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  zoneId: varchar("zone_id").references(() => tradeZones.id, { onDelete: "cascade" }),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  questType: text("quest_type").notNull(), // gather, hunt, explore, craft, trade, defend, deliver, secret, boss
  giverName: text("giver_name").notNull(),
  synopsis: text("synopsis"),
  regionSlug: text("region_slug"), // Optional region restriction
  objectives: jsonb("objectives").notNull().default([]), // Array of objective templates
  rewards: jsonb("rewards").notNull().default({}), // Reward template
  levelMin: integer("level_min").default(1),
  levelMax: integer("level_max").default(20),
  repeatable: boolean("repeatable").default(true),
  cooldownMinutes: integer("cooldown_minutes").default(1440), // 24 hours default
});

export const insertQuestCatalogSchema = createInsertSchema(questCatalog).omit({
  id: true,
});

export type InsertQuestCatalog = z.infer<typeof insertQuestCatalogSchema>;
export type QuestCatalog = typeof questCatalog.$inferSelect;

// Quest Instances - Active/completed quests for characters
export const questInstances = pgTable("quest_instances", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  characterId: varchar("character_id").notNull().references(() => characters.id, { onDelete: "cascade" }),
  catalogId: varchar("catalog_id").notNull().references(() => questCatalog.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("active"), // active, completed, failed, abandoned
  objectives: jsonb("objectives").notNull().default([]), // Current objective progress
  startedAt: timestamp("started_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
  expiresAt: timestamp("expires_at"),
  rewardsCollected: boolean("rewards_collected").default(false),
}, (table) => [
  index("idx_quest_instances_character").on(table.characterId),
  index("idx_quest_instances_status").on(table.status),
]);

export const insertQuestInstanceSchema = createInsertSchema(questInstances).omit({
  id: true,
  startedAt: true,
  completedAt: true,
});

export type InsertQuestInstance = z.infer<typeof insertQuestInstanceSchema>;
export type QuestInstance = typeof questInstances.$inferSelect;

// Quest Board - Hourly quest offers for characters (resets with biome/vendor)
export const questBoard = pgTable("quest_board", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  characterId: varchar("character_id").notNull().references(() => characters.id, { onDelete: "cascade" }),
  hourEpoch: integer("hour_epoch").notNull(), // Unix timestamp / 3600 to track which hour
  offeredQuests: jsonb("offered_quests").notNull().default([]), // Array of quest slugs available this hour
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_quest_board_character").on(table.characterId),
  index("idx_quest_board_epoch").on(table.hourEpoch),
]);

export const insertQuestBoardSchema = createInsertSchema(questBoard).omit({
  id: true,
  createdAt: true,
});

export type InsertQuestBoard = z.infer<typeof insertQuestBoardSchema>;
export type QuestBoard = typeof questBoard.$inferSelect;

// Gather Attempts - Log of material gathering attempts
export const gatherAttempts = pgTable("gather_attempts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  characterId: varchar("character_id").notNull().references(() => characters.id, { onDelete: "cascade" }),
  zoneId: varchar("zone_id").notNull().references(() => tradeZones.id, { onDelete: "cascade" }),
  hexQ: integer("hex_q").notNull(),
  hexR: integer("hex_r").notNull(),
  materialId: varchar("material_id").references(() => craftingMaterials.id),
  rollValue: integer("roll_value").notNull(),
  modifiers: jsonb("modifiers").default({}),
  totalRoll: integer("total_roll").notNull(),
  dc: integer("dc").notNull(),
  success: boolean("success").notNull(),
  yield: integer("yield").default(0), // Amount gathered
  timestamp: timestamp("timestamp").defaultNow().notNull(),
}, (table) => [
  index("idx_gather_attempts_character").on(table.characterId),
  index("idx_gather_attempts_zone").on(table.zoneId),
]);

export const insertGatherAttemptSchema = createInsertSchema(gatherAttempts).omit({
  id: true,
  timestamp: true,
});

export type InsertGatherAttempt = z.infer<typeof insertGatherAttemptSchema>;
export type GatherAttempt = typeof gatherAttempts.$inferSelect;

// Trade Zone Time State - In-game time tracking for zones
export const tradeZoneTimeState = pgTable("trade_zone_time_state", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  zoneId: varchar("zone_id").notNull().references(() => tradeZones.id, { onDelete: "cascade" }),
  characterId: varchar("character_id").notNull().references(() => characters.id, { onDelete: "cascade" }),
  currentHour: integer("current_hour").notNull().default(8),
  currentDay: integer("current_day").notNull().default(1),
  weather: text("weather").notNull().default("clear"),
  moonPhase: text("moon_phase").notNull().default("new"),
  activeEvents: jsonb("active_events").default([]),
  lastEventRoll: integer("last_event_roll").default(0),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("idx_trade_zone_time_state_zone").on(table.zoneId),
  index("idx_trade_zone_time_state_character").on(table.characterId),
]);

export const insertTradeZoneTimeStateSchema = createInsertSchema(tradeZoneTimeState).omit({
  id: true,
  updatedAt: true,
});

export type InsertTradeZoneTimeState = z.infer<typeof insertTradeZoneTimeStateSchema>;
export type TradeZoneTimeState = typeof tradeZoneTimeState.$inferSelect;

// Material Nodes - Spawned material nodes in hexes
export const materialNodes = pgTable("material_nodes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  zoneId: varchar("zone_id").notNull().references(() => tradeZones.id, { onDelete: "cascade" }),
  hexQ: integer("hex_q").notNull(),
  hexR: integer("hex_r").notNull(),
  regionSlug: text("region_slug").notNull(),
  materialSlug: text("material_slug").notNull(),
  materialName: text("material_name").notNull(),
  rarity: text("rarity").notNull().default("common"),
  depleted: boolean("depleted").notNull().default(false),
  depletedAt: timestamp("depleted_at"),
  respawnDay: integer("respawn_day"),
  guardedBy: text("guarded_by"),
  isDiscovered: boolean("is_discovered").notNull().default(false),
  discoveredBy: varchar("discovered_by").references(() => characters.id),
  dcBase: integer("dc_base").notNull().default(10),
  currentDc: integer("current_dc").notNull().default(10),
  attempts: integer("attempts").notNull().default(0),
  quantityRemaining: integer("quantity_remaining").notNull().default(5),
  isDestroyed: boolean("is_destroyed").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_material_nodes_zone").on(table.zoneId),
  index("idx_material_nodes_hex").on(table.hexQ, table.hexR),
  index("idx_material_nodes_region").on(table.regionSlug),
]);

export const insertMaterialNodeSchema = createInsertSchema(materialNodes).omit({
  id: true,
  createdAt: true,
  depletedAt: true,
});

export type InsertMaterialNode = z.infer<typeof insertMaterialNodeSchema>;
export type MaterialNode = typeof materialNodes.$inferSelect;

// Vendor Loyalty - Character loyalty with vendors
export const vendorLoyalty = pgTable("vendor_loyalty", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  vendorId: varchar("vendor_id").notNull().references(() => vendorProfiles.id, { onDelete: "cascade" }),
  characterId: varchar("character_id").notNull().references(() => characters.id, { onDelete: "cascade" }),
  loyaltyPoints: integer("loyalty_points").notNull().default(0),
  totalTransactions: integer("total_transactions").notNull().default(0),
  totalGoldSpent: integer("total_gold_spent").notNull().default(0),
  totalGoldEarned: integer("total_gold_earned").notNull().default(0),
  successfulHaggles: integer("successful_haggles").notNull().default(0),
  failedHaggles: integer("failed_haggles").notNull().default(0),
  kickedOutCount: integer("kicked_out_count").notNull().default(0),
  lastInteraction: timestamp("last_interaction"),
  unlockedRewards: jsonb("unlocked_rewards").default([]),
}, (table) => [
  index("idx_vendor_loyalty_vendor").on(table.vendorId),
  index("idx_vendor_loyalty_character").on(table.characterId),
]);

export const insertVendorLoyaltySchema = createInsertSchema(vendorLoyalty).omit({
  id: true,
  lastInteraction: true,
});

export type InsertVendorLoyalty = z.infer<typeof insertVendorLoyaltySchema>;
export type VendorLoyalty = typeof vendorLoyalty.$inferSelect;

// Daily Events - Active zone events
export const tradeDailyEvents = pgTable("trade_daily_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  zoneId: varchar("zone_id").notNull().references(() => tradeZones.id, { onDelete: "cascade" }),
  eventType: text("event_type").notNull(),
  eventName: text("event_name").notNull(),
  description: text("description"),
  effects: jsonb("effects").default([]),
  affectedRegions: jsonb("affected_regions").default([]),
  startDay: integer("start_day").notNull(),
  endDay: integer("end_day").notNull(),
  questTriggered: text("quest_triggered"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_trade_daily_events_zone").on(table.zoneId),
  index("idx_trade_daily_events_active").on(table.isActive),
]);

export const insertTradeDailyEventSchema = createInsertSchema(tradeDailyEvents).omit({
  id: true,
  createdAt: true,
});

export type InsertTradeDailyEvent = z.infer<typeof insertTradeDailyEventSchema>;
export type TradeDailyEvent = typeof tradeDailyEvents.$inferSelect;

// Blighted Hexes - Hexes affected by overharvesting or events
export const blightedHexes = pgTable("blighted_hexes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  zoneId: varchar("zone_id").notNull().references(() => tradeZones.id, { onDelete: "cascade" }),
  hexQ: integer("hex_q").notNull(),
  hexR: integer("hex_r").notNull(),
  reason: text("reason").notNull(),
  startDay: integer("start_day").notNull(),
  endDay: integer("end_day").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_blighted_hexes_zone").on(table.zoneId),
  index("idx_blighted_hexes_hex").on(table.hexQ, table.hexR),
  index("idx_blighted_hexes_active").on(table.isActive),
]);

export const insertBlightedHexSchema = createInsertSchema(blightedHexes).omit({
  id: true,
  createdAt: true,
});

export type InsertBlightedHex = z.infer<typeof insertBlightedHexSchema>;
export type BlightedHex = typeof blightedHexes.$inferSelect;

// Haggle Sessions - Active haggling contests
export const haggleSessions = pgTable("haggle_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  vendorId: varchar("vendor_id").notNull().references(() => vendorProfiles.id, { onDelete: "cascade" }),
  characterId: varchar("character_id").notNull().references(() => characters.id, { onDelete: "cascade" }),
  itemName: text("item_name").notNull(),
  basePrice: integer("base_price").notNull(),
  currentPrice: integer("current_price").notNull(),
  pricePercent: integer("price_percent").notNull().default(100),
  isBuying: boolean("is_buying").notNull(),
  currentRound: integer("current_round").notNull().default(0),
  maxRounds: integer("max_rounds").notNull().default(3),
  rounds: jsonb("rounds").default([]),
  loyaltyBefore: integer("loyalty_before").notNull().default(0),
  loyaltyAfter: integer("loyalty_after").notNull().default(0),
  grinkSuggestionUsed: boolean("grink_suggestion_used").notNull().default(false),
  status: text("status").notNull().default("in_progress"),
  startedAt: timestamp("started_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
}, (table) => [
  index("idx_haggle_sessions_vendor").on(table.vendorId),
  index("idx_haggle_sessions_character").on(table.characterId),
  index("idx_haggle_sessions_status").on(table.status),
]);

export const insertHaggleSessionSchema = createInsertSchema(haggleSessions).omit({
  id: true,
  startedAt: true,
  completedAt: true,
});

export type InsertHaggleSession = z.infer<typeof insertHaggleSessionSchema>;
export type HaggleSession = typeof haggleSessions.$inferSelect;

// Crafting Complications - Active complications from crafting failures
export const craftingComplications = pgTable("crafting_complications", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  characterId: varchar("character_id").notNull().references(() => characters.id, { onDelete: "cascade" }),
  projectId: varchar("project_id").references(() => craftingProjects.id, { onDelete: "cascade" }),
  complicationType: text("complication_type").notNull(),
  complicationName: text("complication_name").notNull(),
  description: text("description"),
  effect: text("effect").notNull(),
  durationDays: integer("duration_days"),
  isResolved: boolean("is_resolved").notNull().default(false),
  resolvedAt: timestamp("resolved_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_crafting_complications_character").on(table.characterId),
  index("idx_crafting_complications_resolved").on(table.isResolved),
]);

export const insertCraftingComplicationSchema = createInsertSchema(craftingComplications).omit({
  id: true,
  createdAt: true,
  resolvedAt: true,
});

export type InsertCraftingComplication = z.infer<typeof insertCraftingComplicationSchema>;
export type CraftingComplication = typeof craftingComplications.$inferSelect;

// =====================================================
// END BUNNY BERRY HILLS TRADE SKILL ZONE TABLES
// =====================================================

// =====================================================
// THE ECHOING THRESHOLD - SOLO PLAY ADVENTURE SYSTEM
// =====================================================

// Threshold Sessions - Persistent player progress in the Echoing Threshold
export const thresholdSessions = pgTable("threshold_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  characterId: varchar("character_id").notNull().references(() => characters.id, { onDelete: "cascade" }),
  bossesSlain: jsonb("bosses_slain").default([]),
  activeQuestId: text("active_quest_id"),
  questProgress: jsonb("quest_progress").default({}),
  gold: integer("gold").notNull().default(100),
  innBuffs: jsonb("inn_buffs").default([]),
  purchasedItems: jsonb("purchased_items").default([]),
  currentZoneIndex: integer("current_zone_index").default(0),
  currentMapData: jsonb("current_map_data"),
  playerPosition: jsonb("player_position"),
  completedQuests: jsonb("completed_quests").default([]),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("idx_threshold_sessions_character").on(table.characterId),
]);

export const insertThresholdSessionSchema = createInsertSchema(thresholdSessions).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertThresholdSession = z.infer<typeof insertThresholdSessionSchema>;
export type ThresholdSession = typeof thresholdSessions.$inferSelect;

// Quest Progress type for tracking objectives
export const thresholdQuestProgressSchema = z.record(z.array(z.object({
  id: z.string(),
  type: z.enum(["kill", "collect", "explore", "escort", "boss"]),
  target: z.string(),
  count: z.number(),
  current: z.number(),
})));

export type ThresholdQuestProgress = z.infer<typeof thresholdQuestProgressSchema>;

// =====================================================
// END ECHOING THRESHOLD TABLES
// =====================================================

// PHB Cover types (p. 196) - defined early for use in HexCell
export type CoverType = 'none' | 'half' | 'threeQuarters' | 'full';

// Terrain feature types - visual and mechanical modifiers for hex tiles
export type TerrainFeature = 
  | "bones" | "crystal" | "bush"
  | 'none'           // Basic terrain
  | 'rocks'          // Rocky outcrop - half cover, doesn't block vision
  | 'boulder'        // Large boulder - three-quarters cover, blocks vision
  | 'tree'           // Single tree - half cover, doesn't block vision
  | 'dense_trees'    // Dense tree cluster - three-quarters cover, blocks vision
  | 'pillar'         // Stone pillar - half cover, blocks vision
  | 'statue'         // Decorative statue - half cover, doesn't block vision
  | 'rubble'         // Rubble pile - half cover, difficult terrain
  | 'mushrooms'      // Giant mushrooms - half cover (cave/swamp)
  | 'stalagmite'     // Cave formation - three-quarters cover, blocks vision
  | 'altar'          // Temple altar - half cover
  | 'tombstone'      // Graveyard marker - half cover
  | 'crates'         // Wooden crates - half cover
  | 'barrel'         // Storage barrel - half cover
  | 'tent'           // Campsite tent - half cover
  | 'campfire'       // Campfire - light source, difficult terrain
  | 'ice_formation'  // Frozen ice - half cover, difficult terrain
  | 'sand_dune'      // Desert dune - half cover, difficult terrain
  | 'coral'          // Underwater/coast coral - half cover
  | 'cliff_edge';    // Cliff/height boundary - blocks vision, impassable

// Terrain feature registry with visual and mechanical properties
export interface TerrainFeatureProperties {
  name: string;
  blocksVision: boolean;
  cover: CoverType;
  walkable: boolean;
  difficultTerrain: boolean;
  emoji: string; // For quick visual reference
  color: string; // Base color for rendering
}

export const TERRAIN_FEATURE_REGISTRY: Record<TerrainFeature, TerrainFeatureProperties> = {
  bones: { name: "Bones", blocksVision: false, cover: "none", walkable: true, difficultTerrain: false, emoji: "🦴", color: "#b9af98" },
  crystal: { name: "Crystal", blocksVision: false, cover: "half", walkable: false, difficultTerrain: false, emoji: "💎", color: "#739cd3" },
  bush: { name: "Bush", blocksVision: false, cover: "half", walkable: true, difficultTerrain: true, emoji: "🌿", color: "#426c38" },
  none: { name: 'Open Ground', blocksVision: false, cover: 'none', walkable: true, difficultTerrain: false, emoji: '', color: 'transparent' },
  rocks: { name: 'Rocky Outcrop', blocksVision: false, cover: 'half', walkable: true, difficultTerrain: false, emoji: '🪨', color: '#5a5a5a' },
  boulder: { name: 'Large Boulder', blocksVision: true, cover: 'threeQuarters', walkable: false, difficultTerrain: false, emoji: '⛰️', color: '#4a4a4a' },
  tree: { name: 'Tree', blocksVision: false, cover: 'half', walkable: true, difficultTerrain: false, emoji: '🌲', color: '#2d5a2d' },
  dense_trees: { name: 'Dense Trees', blocksVision: true, cover: 'threeQuarters', walkable: false, difficultTerrain: false, emoji: '🌳', color: '#1a4a1a' },
  pillar: { name: 'Stone Pillar', blocksVision: true, cover: 'half', walkable: false, difficultTerrain: false, emoji: '🏛️', color: '#6a6a6a' },
  statue: { name: 'Statue', blocksVision: false, cover: 'half', walkable: false, difficultTerrain: false, emoji: '🗿', color: '#7a7a7a' },
  rubble: { name: 'Rubble', blocksVision: false, cover: 'half', walkable: true, difficultTerrain: true, emoji: '🧱', color: '#5a4a4a' },
  mushrooms: { name: 'Giant Mushrooms', blocksVision: false, cover: 'half', walkable: true, difficultTerrain: false, emoji: '🍄', color: '#8a5a6a' },
  stalagmite: { name: 'Stalagmite', blocksVision: true, cover: 'threeQuarters', walkable: false, difficultTerrain: false, emoji: '🗻', color: '#5a5040' },
  altar: { name: 'Altar', blocksVision: false, cover: 'half', walkable: false, difficultTerrain: false, emoji: '⛩️', color: '#6a5a4a' },
  tombstone: { name: 'Tombstone', blocksVision: false, cover: 'half', walkable: false, difficultTerrain: false, emoji: '🪦', color: '#5a5a5a' },
  crates: { name: 'Crates', blocksVision: false, cover: 'half', walkable: false, difficultTerrain: false, emoji: '📦', color: '#6a5030' },
  barrel: { name: 'Barrel', blocksVision: false, cover: 'half', walkable: false, difficultTerrain: false, emoji: '🛢️', color: '#5a4020' },
  tent: { name: 'Tent', blocksVision: false, cover: 'half', walkable: false, difficultTerrain: false, emoji: '⛺', color: '#7a6a5a' },
  campfire: { name: 'Campfire', blocksVision: false, cover: 'none', walkable: false, difficultTerrain: true, emoji: '🔥', color: '#ff6a30' },
  ice_formation: { name: 'Ice Formation', blocksVision: false, cover: 'half', walkable: true, difficultTerrain: true, emoji: '🧊', color: '#a0d0e0' },
  sand_dune: { name: 'Sand Dune', blocksVision: false, cover: 'half', walkable: true, difficultTerrain: true, emoji: '🏜️', color: '#c9a86c' },
  coral: { name: 'Coral', blocksVision: false, cover: 'half', walkable: true, difficultTerrain: false, emoji: '🪸', color: '#e07060' },
  cliff_edge: { name: 'Cliff Edge', blocksVision: true, cover: 'full', walkable: false, difficultTerrain: false, emoji: '🏔️', color: '#4a4050' },
};

// Environment-specific feature pools for map generation
export const ENVIRONMENT_FEATURES: Record<string, { feature: TerrainFeature; weight: number }[]> = {
  dungeon: [
    { feature: 'pillar', weight: 20 },
    { feature: 'rubble', weight: 15 },
    { feature: 'crates', weight: 10 },
    { feature: 'barrel', weight: 10 },
    { feature: 'statue', weight: 5 },
  ],
  cave: [
    { feature: 'stalagmite', weight: 25 },
    { feature: 'rocks', weight: 20 },
    { feature: 'boulder', weight: 15 },
    { feature: 'mushrooms', weight: 15 },
  ],
  forest: [
    { feature: 'tree', weight: 30 },
    { feature: 'dense_trees', weight: 20 },
    { feature: 'rocks', weight: 10 },
    { feature: 'campfire', weight: 5 },
  ],
  swamp: [
    { feature: 'tree', weight: 15 },
    { feature: 'mushrooms', weight: 20 },
    { feature: 'rocks', weight: 10 },
  ],
  ruins: [
    { feature: 'pillar', weight: 25 },
    { feature: 'rubble', weight: 25 },
    { feature: 'statue', weight: 15 },
    { feature: 'crates', weight: 5 },
  ],
  crypt: [
    { feature: 'tombstone', weight: 30 },
    { feature: 'pillar', weight: 20 },
    { feature: 'altar', weight: 10 },
    { feature: 'rubble', weight: 10 },
  ],
  temple: [
    { feature: 'pillar', weight: 30 },
    { feature: 'altar', weight: 20 },
    { feature: 'statue', weight: 20 },
  ],
  desert: [
    { feature: 'sand_dune', weight: 25 },
    { feature: 'rocks', weight: 20 },
    { feature: 'boulder', weight: 10 },
    { feature: 'tent', weight: 5 },
  ],
  city: [
    { feature: 'crates', weight: 20 },
    { feature: 'barrel', weight: 20 },
    { feature: 'statue', weight: 10 },
  ],
  village: [
    { feature: 'barrel', weight: 15 },
    { feature: 'crates', weight: 15 },
    { feature: 'campfire', weight: 10 },
    { feature: 'tent', weight: 10 },
  ],
  mountain: [
    { feature: 'boulder', weight: 30 },
    { feature: 'rocks', weight: 25 },
    { feature: 'cliff_edge', weight: 15 },
    { feature: 'ice_formation', weight: 10 },
  ],
  coast: [
    { feature: 'rocks', weight: 20 },
    { feature: 'coral', weight: 15 },
    { feature: 'sand_dune', weight: 10 },
    { feature: 'barrel', weight: 5 },
  ],
};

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
  // Terrain features (rocks, trees, pillars, etc.)
  feature?: TerrainFeature;
  blocksVision?: boolean; // Whether this hex blocks line of sight
  textureVariant?: number; // For visual variation (0-3)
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
  cantApproachSource?: boolean;
  condition?: string; // Legacy monster condition key
  disadvantageOn?: string[];
  attackBonus?: number;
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
  monsterConditions?: Record<string, ActiveCondition[]>; // Conditions on monsters keyed by monster ID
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
  isNpc?: boolean;
  npcId?: string;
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
  type: 'attack' | 'damage' | 'save' | 'check' | "initiative" | "healing" | "modifier";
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
  'yuan-ti-pureblood': 60,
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

// ============= RACIAL TRAITS =============
// D&D 5e Racial Traits (PHB Chapter 2)
// Passive traits that apply automatically to characters

export type DamageType = 
  | 'acid' | 'bludgeoning' | 'cold' | 'fire' | 'force' 
  | 'lightning' | 'necrotic' | 'piercing' | 'poison' 
  | 'psychic' | 'radiant' | 'slashing' | 'thunder';

export type ConditionType = 
  | 'blinded' | 'charmed' | 'deafened' | 'exhaustion' | 'frightened' 
  | 'grappled' | 'incapacitated' | 'invisible' | 'paralyzed' 
  | 'petrified' | 'poisoned' | 'prone' | 'restrained' | 'stunned' | 'unconscious'
  | 'sleep'; // Magical sleep effect

export interface RacialTrait {
  speedBonus?: number;
  name: string;
  description: string;
  // Ability Score Increases (PHB racial bonuses)
  abilityScores?: {
    str?: number;
    dex?: number;
    con?: number;
    int?: number;
    wis?: number;
    cha?: number;
    any?: number; // Number of points to assign to any ability (for flexible races like Half-Elf, Human Variant)
    anyCount?: number; // How many different abilities can receive the "any" bonus
  };
  // Combat-relevant traits
  resistances?: DamageType[];
  immunities?: DamageType[];
  conditionImmunities?: ConditionType[];
  // Ability modifiers
  savingThrowAdvantage?: string[]; // e.g., ['charmed', 'frightened']
  savingThrowBonus?: { type: string; bonus: number }[];
  // Combat abilities
  rerollOnes?: boolean; // Halfling Lucky
  extraCritDamage?: string; // e.g., "1 weapon die" for Half-Orc Savage Attacks
  relentlessEndurance?: boolean; // Half-Orc: drop to 1 HP instead of 0
  // Skill/ability bonuses
  skillProficiencies?: string[];
  weaponProficiencies?: string[];
  armorProficiencies?: string[];
  toolProficiencies?: string[];
  // Special abilities
  breathWeapon?: {
    damageType: DamageType;
    shape: 'line' | 'cone';
    size: string; // e.g., "5x30 ft" or "15 ft"
    savingThrow: 'DEX' | 'CON';
    damage: string; // e.g., "2d6" scales with level
  };
  naturalArmor?: number; // Base AC when unarmored (e.g., Tortle = 17)
  naturalWeapons?: { name: string; damage: string; damageType: DamageType }[];
  swimSpeed?: number;
  flySpeed?: number;
  climbSpeed?: number;
  // Spellcasting
  innateSpellcasting?: {
    ability: 'INT' | 'WIS' | 'CHA' | 'CON';
    spells: { name: string; level: number; atLevel: number; usesPerDay: number }[];
  };
  // Miscellaneous
  sunlightSensitivity?: boolean; // Disadvantage on attacks and Perception in sunlight
  maskOfTheWild?: boolean; // Can hide when lightly obscured by nature
  stoneCunning?: boolean; // Double proficiency on History checks related to stonework
  gnomeCunning?: boolean; // Advantage on INT/WIS/CHA saves vs magic
  braveHalfling?: boolean; // Advantage on saves vs frightened
  feyAncestry?: boolean; // Advantage on saves vs charmed, immune to magical sleep
  tranceElf?: boolean; // 4 hours of trance instead of 8 hours sleep
  nimbleHalfling?: boolean; // Can move through larger creatures
  powerfulBuild?: boolean; // Count as one size larger for carrying/pushing
  darkvision?: number; // Distance in feet for darkvision (60, 120, etc.)
  
  // ===== CONSTRUCT/MECHANICAL TRAITS (Autognome, Warforged) =====
  armoredCasing?: number; // Base AC when unarmored (uses DEX, like 13 + DEX for Autognome)
  builtForSuccess?: { uses: 'proficiency'; recharge: 'longRest'; bonus: string }; // Add d4 to rolls
  healingMachine?: boolean; // Cure wounds/healing word/spare the dying work; mending restores HP
  mechanicalNature?: boolean; // Immune to disease, no need to eat/drink/breathe
  sentrysRest?: boolean; // Don't need sleep, remain conscious during long rest
  specializedDesign?: { toolChoices: number }; // Choose additional tool proficiencies
  integratedProtection?: { modes: string[] }; // Warforged armor integration
  
  // ===== OTHER SPECIAL TRAITS =====
  amphibious?: boolean; // Can breathe air and water
  holdBreath?: number; // Minutes can hold breath
  naturallyStealthy?: boolean; // Can hide behind larger creatures
  speakWithBeasts?: boolean; // Can communicate simple ideas with beasts
  unarmedStrike?: { damage: string; damageType: DamageType }; // For races with natural weapons
  telepathy?: number; // Range in feet for telepathy
  shapeChanger?: boolean; // Can change appearance (Changeling)
  ragingStorm?: boolean; // Genasi storm features
  mingleWithTheWind?: boolean; // Air Genasi levitate
  callToTheWave?: boolean; // Water Genasi water control
  fireResistance?: boolean; // Innate fire resistance
  earthWalk?: boolean; // Move through difficult terrain of earth/stone
  mergeWithStone?: boolean; // Earth Genasi stone meld
  
  // ===== LANGUAGE TRAITS =====
  languages?: string[]; // Additional languages known
  
  // ===== SPECIAL FEATURES (descriptive, for display) =====
  specialFeatures?: Array<{
    name: string;
    description: string;
    usesPerRest?: 'shortRest' | 'longRest' | 'atWill';
    usesCount?: number | 'proficiency';
  }>;
}

export const RACIAL_TRAITS: Record<string, RacialTrait> = {
  // ===== CORE RACES (PHB) =====
  
  // DWARF
  'dwarf': {
    name: 'Dwarf',
    description: 'Bold and hardy, dwarves are known as skilled warriors and craftsmen.',
    abilityScores: { con: 2 },
    resistances: ['poison'],
    savingThrowAdvantage: ['poisoned'],
    weaponProficiencies: ['battleaxe', 'handaxe', 'light hammer', 'warhammer'],
    toolProficiencies: ['smith\'s tools', 'brewer\'s supplies', 'mason\'s tools'],
    stoneCunning: true,
  },
  'hill-dwarf': {
    name: 'Hill Dwarf',
    description: 'Hill dwarves have keen senses and remarkable resilience.',
    abilityScores: { con: 2, wis: 1 },
    resistances: ['poison'],
    savingThrowAdvantage: ['poisoned'],
    weaponProficiencies: ['battleaxe', 'handaxe', 'light hammer', 'warhammer'],
    toolProficiencies: ['smith\'s tools', 'brewer\'s supplies', 'mason\'s tools'],
    stoneCunning: true,
    // Dwarven Toughness: +1 HP per level (handled in HP calculation)
  },
  'mountain-dwarf': {
    name: 'Mountain Dwarf',
    description: 'Mountain dwarves are strong and hardy, accustomed to difficult terrain.',
    abilityScores: { con: 2, str: 2 },
    resistances: ['poison'],
    savingThrowAdvantage: ['poisoned'],
    weaponProficiencies: ['battleaxe', 'handaxe', 'light hammer', 'warhammer'],
    armorProficiencies: ['light armor', 'medium armor'],
    toolProficiencies: ['smith\'s tools', 'brewer\'s supplies', 'mason\'s tools'],
    stoneCunning: true,
  },
  
  // ELF
  'elf': {
    name: 'Elf',
    description: 'Elves are a magical people of otherworldly grace.',
    abilityScores: { dex: 2 },
    feyAncestry: true,
    conditionImmunities: ['sleep'],
    skillProficiencies: ['perception'],
    tranceElf: true,
  },
  'high-elf': {
    name: 'High Elf',
    description: 'High elves have a keen mind and mastery of basic magic.',
    abilityScores: { dex: 2, int: 1 },
    feyAncestry: true,
    conditionImmunities: ['sleep'],
    skillProficiencies: ['perception'],
    weaponProficiencies: ['longsword', 'shortsword', 'shortbow', 'longbow'],
    tranceElf: true,
    innateSpellcasting: {
      ability: 'INT',
      spells: [{ name: 'prestidigitation', level: 0, atLevel: 1, usesPerDay: -1 }],
    },
  },
  'wood-elf': {
    name: 'Wood Elf',
    description: 'Wood elves have keen senses and can move stealthily through their native forests.',
    abilityScores: { dex: 2, wis: 1 },
    feyAncestry: true,
    conditionImmunities: ['sleep'],
    skillProficiencies: ['perception'],
    weaponProficiencies: ['longsword', 'shortsword', 'shortbow', 'longbow'],
    tranceElf: true,
    maskOfTheWild: true,
  },
  'dark-elf': {
    name: 'Drow',
    description: 'Dark elves live in the Underdark and are known for their cruelty.',
    abilityScores: { dex: 2, cha: 1 },
    feyAncestry: true,
    conditionImmunities: ['sleep'],
    skillProficiencies: ['perception'],
    weaponProficiencies: ['rapier', 'shortsword', 'hand crossbow'],
    tranceElf: true,
    sunlightSensitivity: true,
    innateSpellcasting: {
      ability: 'CHA',
      spells: [
        { name: 'dancing-lights', level: 0, atLevel: 1, usesPerDay: -1 },
        { name: 'faerie-fire', level: 1, atLevel: 3, usesPerDay: 1 },
        { name: 'darkness', level: 2, atLevel: 5, usesPerDay: 1 },
      ],
    },
  },
  'drow': {
    name: 'Drow',
    description: 'Dark elves live in the Underdark and are known for their cruelty.',
    abilityScores: { dex: 2, cha: 1 },
    feyAncestry: true,
    conditionImmunities: ['sleep'],
    skillProficiencies: ['perception'],
    weaponProficiencies: ['rapier', 'shortsword', 'hand crossbow'],
    tranceElf: true,
    sunlightSensitivity: true,
    innateSpellcasting: {
      ability: 'CHA',
      spells: [
        { name: 'dancing-lights', level: 0, atLevel: 1, usesPerDay: -1 },
        { name: 'faerie-fire', level: 1, atLevel: 3, usesPerDay: 1 },
        { name: 'darkness', level: 2, atLevel: 5, usesPerDay: 1 },
      ],
    },
  },
  
  // HALFLING
  'halfling': {
    name: 'Halfling',
    description: 'Halflings are small folk who enjoy peace and comfort.',
    abilityScores: { dex: 2 },
    rerollOnes: true, // Lucky: reroll 1s on attack, ability, save
    braveHalfling: true, // Advantage on saves vs frightened
    nimbleHalfling: true, // Move through larger creatures
  },
  'lightfoot-halfling': {
    name: 'Lightfoot Halfling',
    description: 'Lightfoot halflings can easily hide, even behind larger creatures.',
    abilityScores: { dex: 2, cha: 1 },
    rerollOnes: true,
    braveHalfling: true,
    nimbleHalfling: true,
    // Naturally Stealthy: can hide behind Medium+ creatures
  },
  'stout-halfling': {
    name: 'Stout Halfling',
    description: 'Stout halflings are hardier than average and have some resistance to poison.',
    abilityScores: { dex: 2, con: 1 },
    rerollOnes: true,
    braveHalfling: true,
    nimbleHalfling: true,
    resistances: ['poison'],
    savingThrowAdvantage: ['poisoned'],
  },
  
  // HUMAN
  'human': {
    name: 'Human',
    description: 'Humans are the most adaptable and ambitious people.',
    abilityScores: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 },
  },
  'variant-human': {
    name: 'Variant Human',
    description: 'Variant humans gain a feat and additional skills.',
    abilityScores: { any: 1, anyCount: 2 }, // +1 to two different abilities of choice
    // Also gains: one skill proficiency, one feat
  },
  
  // DRAGONBORN
  'dragonborn': {
    name: 'Dragonborn',
    description: 'Dragonborn look very much like dragons standing erect in humanoid form.',
    abilityScores: { str: 2, cha: 1 },
    resistances: ['fire'], // Default, varies by ancestry
    breathWeapon: {
      damageType: 'fire',
      shape: 'line',
      size: '5x30 ft',
      savingThrow: 'DEX',
      damage: '2d6', // Scales: 3d6 at 6th, 4d6 at 11th, 5d6 at 16th
    },
  },
  'dragonborn-black': {
    name: 'Black Dragonborn',
    description: 'Descended from black dragons, with acid breath.',
    abilityScores: { str: 2, cha: 1 },
    resistances: ['acid'],
    breathWeapon: { damageType: 'acid', shape: 'line', size: '5x30 ft', savingThrow: 'DEX', damage: '2d6' },
  },
  'dragonborn-blue': {
    name: 'Blue Dragonborn',
    description: 'Descended from blue dragons, with lightning breath.',
    abilityScores: { str: 2, cha: 1 },
    resistances: ['lightning'],
    breathWeapon: { damageType: 'lightning', shape: 'line', size: '5x30 ft', savingThrow: 'DEX', damage: '2d6' },
  },
  'dragonborn-brass': {
    name: 'Brass Dragonborn',
    description: 'Descended from brass dragons, with fire breath.',
    abilityScores: { str: 2, cha: 1 },
    resistances: ['fire'],
    breathWeapon: { damageType: 'fire', shape: 'line', size: '5x30 ft', savingThrow: 'DEX', damage: '2d6' },
  },
  'dragonborn-bronze': {
    name: 'Bronze Dragonborn',
    description: 'Descended from bronze dragons, with lightning breath.',
    abilityScores: { str: 2, cha: 1 },
    resistances: ['lightning'],
    breathWeapon: { damageType: 'lightning', shape: 'line', size: '5x30 ft', savingThrow: 'DEX', damage: '2d6' },
  },
  'dragonborn-copper': {
    name: 'Copper Dragonborn',
    description: 'Descended from copper dragons, with acid breath.',
    abilityScores: { str: 2, cha: 1 },
    resistances: ['acid'],
    breathWeapon: { damageType: 'acid', shape: 'line', size: '5x30 ft', savingThrow: 'DEX', damage: '2d6' },
  },
  'dragonborn-gold': {
    name: 'Gold Dragonborn',
    description: 'Descended from gold dragons, with fire breath.',
    abilityScores: { str: 2, cha: 1 },
    resistances: ['fire'],
    breathWeapon: { damageType: 'fire', shape: 'cone', size: '15 ft', savingThrow: 'DEX', damage: '2d6' },
  },
  'dragonborn-green': {
    name: 'Green Dragonborn',
    description: 'Descended from green dragons, with poison breath.',
    abilityScores: { str: 2, cha: 1 },
    resistances: ['poison'],
    breathWeapon: { damageType: 'poison', shape: 'cone', size: '15 ft', savingThrow: 'CON', damage: '2d6' },
  },
  'dragonborn-red': {
    name: 'Red Dragonborn',
    description: 'Descended from red dragons, with fire breath.',
    abilityScores: { str: 2, cha: 1 },
    resistances: ['fire'],
    breathWeapon: { damageType: 'fire', shape: 'cone', size: '15 ft', savingThrow: 'DEX', damage: '2d6' },
  },
  'dragonborn-silver': {
    name: 'Silver Dragonborn',
    description: 'Descended from silver dragons, with cold breath.',
    abilityScores: { str: 2, cha: 1 },
    resistances: ['cold'],
    breathWeapon: { damageType: 'cold', shape: 'cone', size: '15 ft', savingThrow: 'CON', damage: '2d6' },
  },
  'dragonborn-white': {
    name: 'White Dragonborn',
    description: 'Descended from white dragons, with cold breath.',
    abilityScores: { str: 2, cha: 1 },
    resistances: ['cold'],
    breathWeapon: { damageType: 'cold', shape: 'cone', size: '15 ft', savingThrow: 'CON', damage: '2d6' },
  },
  
  // GNOME
  'gnome': {
    name: 'Gnome',
    description: 'A gnome\'s energy and enthusiasm for living shines through every inch.',
    abilityScores: { int: 2 },
    gnomeCunning: true, // Advantage on INT/WIS/CHA saves vs magic
  },
  'forest-gnome': {
    name: 'Forest Gnome',
    description: 'Forest gnomes have a knack for illusion and connection with small beasts.',
    abilityScores: { int: 2, dex: 1 },
    gnomeCunning: true,
    innateSpellcasting: {
      ability: 'INT',
      spells: [{ name: 'minor-illusion', level: 0, atLevel: 1, usesPerDay: -1 }],
    },
  },
  'rock-gnome': {
    name: 'Rock Gnome',
    description: 'Rock gnomes are natural inventors and have a special history bonus.',
    abilityScores: { int: 2, con: 1 },
    gnomeCunning: true,
    toolProficiencies: ['tinker\'s tools'],
  },
  'deep-gnome': {
    name: 'Deep Gnome (Svirfneblin)',
    description: 'Deep gnomes live in the Underdark and have adapted to the darkness.',
    abilityScores: { int: 2, dex: 1 },
    gnomeCunning: true,
    stoneCunning: true,
    innateSpellcasting: {
      ability: 'INT',
      spells: [{ name: 'nondetection', level: 3, atLevel: 1, usesPerDay: 1 }],
    },
  },
  
  // HALF-ELF
  'half-elf': {
    name: 'Half-Elf',
    description: 'Half-elves combine the best qualities of their elf and human parents.',
    abilityScores: { cha: 2, any: 1, anyCount: 2 }, // +2 CHA, +1 to two other abilities of choice
    feyAncestry: true,
    conditionImmunities: ['sleep'],
    // Two skill proficiencies of choice (handled in character creation)
  },
  
  // HALF-ORC
  'half-orc': {
    name: 'Half-Orc',
    description: 'Half-orcs inherit their orc parent\'s strength and intimidating presence.',
    abilityScores: { str: 2, con: 1 },
    skillProficiencies: ['intimidation'],
    relentlessEndurance: true, // Drop to 1 HP instead of 0, once per long rest
    extraCritDamage: '1 weapon die', // Savage Attacks
  },
  
  // TIEFLING
  'tiefling': {
    name: 'Tiefling',
    description: 'Tieflings are derived from human bloodlines tainted by infernal heritage.',
    abilityScores: { cha: 2, int: 1 },
    resistances: ['fire'],
    innateSpellcasting: {
      ability: 'CHA',
      spells: [
        { name: 'thaumaturgy', level: 0, atLevel: 1, usesPerDay: -1 },
        { name: 'hellish-rebuke', level: 1, atLevel: 3, usesPerDay: 1 },
        { name: 'darkness', level: 2, atLevel: 5, usesPerDay: 1 },
      ],
    },
  },
  
  // ===== ADDITIONAL RACES =====
  
  // GOLIATH
  'goliath': {
    name: 'Goliath',
    description: 'Goliaths are mountain-dwellers at the peak of physical prowess.',
    abilityScores: { str: 2, con: 1 },
    skillProficiencies: ['athletics'],
    powerfulBuild: true,
    // Stone\'s Endurance: reduce damage once per short rest (handled in combat)
  },
  
  // TABAXI
  'tabaxi': {
    name: 'Tabaxi',
    description: 'Tabaxi are cat-like humanoids driven by curiosity.',
    abilityScores: { dex: 2, cha: 1 },
    skillProficiencies: ['perception', 'stealth'],
    climbSpeed: 20,
    naturalWeapons: [{ name: 'Claws', damage: '1d4', damageType: 'slashing' }],
    // Feline Agility: double speed for one turn (handled in combat)
  },
  
  // FIRBOLG
  'firbolg': {
    name: 'Firbolg',
    description: 'Firbolgs are reclusive giant kin who prefer the forests.',
    abilityScores: { wis: 2, str: 1 },
    powerfulBuild: true,
    innateSpellcasting: {
      ability: 'WIS',
      spells: [
        { name: 'detect-magic', level: 1, atLevel: 1, usesPerDay: 1 },
        { name: 'disguise-self', level: 1, atLevel: 1, usesPerDay: 1 },
      ],
    },
  },
  
  // KENKU
  'kenku': {
    name: 'Kenku',
    description: 'Kenku are flightless bird-folk who can perfectly mimic sounds.',
    abilityScores: { dex: 2, wis: 1 },
    skillProficiencies: ['deception', 'stealth'],
  },
  
  // LIZARDFOLK
  'lizardfolk': {
    name: 'Lizardfolk',
    description: 'Lizardfolk are cold-blooded humanoids with alien mindsets.',
    abilityScores: { con: 2, wis: 1 },
    naturalArmor: 13, // Natural Armor: 13 + DEX
    naturalWeapons: [{ name: 'Bite', damage: '1d6', damageType: 'piercing' }],
    swimSpeed: 30,
    holdBreath: 15,
    skillProficiencies: ['survival'],
    specialFeatures: [
      {
        name: 'Natural Armor',
        description: 'When you aren\'t wearing armor, your AC is 13 + your Dexterity modifier. You can use a shield and still gain this benefit.',
        usesPerRest: 'atWill',
      },
      {
        name: 'Bite',
        description: 'Your fanged maw is a natural weapon, which you can use to make unarmed strikes. If you hit with it, you deal piercing damage equal to 1d6 + your Strength modifier, instead of the bludgeoning damage normal for an unarmed strike.',
        usesPerRest: 'atWill',
      },
      {
        name: 'Hungry Jaws',
        description: 'In battle, you can throw yourself into a vicious feeding frenzy. As a bonus action, you can make a special attack with your Bite. If the attack hits, it deals its normal damage, and you gain temporary hit points equal to your Constitution modifier (minimum of 1), and you can\'t use this trait again until you finish a short or long rest.',
        usesPerRest: 'shortRest',
        usesCount: 1,
      },
      {
        name: 'Hold Breath',
        description: 'You can hold your breath for up to 15 minutes at a time.',
        usesPerRest: 'atWill',
      },
      {
        name: 'Cunning Artisan',
        description: 'As part of a short rest, you can harvest bone and hide from a slain beast, construct, dragon, monstrosity, or plant creature of size Small or larger to create one of the following items: a shield, a club, a javelin, or 1d4 darts or blowgun needles. To use this trait, you need a blade, such as a dagger, or appropriate artisan\'s tools, such as leatherworker\'s tools.',
        usesPerRest: 'shortRest',
      },
    ],
  },
  
  // TORTLE
  'tortle': {
    name: 'Tortle',
    description: 'Tortles are turtle-like humanoids with protective shells.',
    abilityScores: { str: 2, wis: 1 },
    naturalArmor: 17, // Fixed AC 17, cannot wear armor
    naturalWeapons: [{ name: 'Claws', damage: '1d4', damageType: 'slashing' }],
    // Shell Defense: withdraw into shell for +4 AC (handled in combat)
  },
  
  // YUAN-TI
  'yuan-ti': {
    name: 'Yuan-Ti Pureblood',
    description: 'Yuan-Ti purebloods are serpentine humanoids with magical abilities.',
    abilityScores: { cha: 2, int: 1 },
    resistances: ['poison'],
    immunities: ['poison'],
    conditionImmunities: ['poisoned'],
    savingThrowAdvantage: ['charmed'], // Magic Resistance for spells
    innateSpellcasting: {
      ability: 'CHA',
      spells: [
        { name: 'poison-spray', level: 0, atLevel: 1, usesPerDay: -1 },
        { name: 'animal-friendship', level: 1, atLevel: 1, usesPerDay: -1 }, // Snakes only
        { name: 'suggestion', level: 2, atLevel: 3, usesPerDay: 1 },
      ],
    },
  },
  
  // BUGBEAR
  'bugbear': {
    name: 'Bugbear',
    description: 'Bugbears are hairy goblinoids born for battle.',
    abilityScores: { str: 2, dex: 1 },
    skillProficiencies: ['stealth'],
    powerfulBuild: true,
    // Surprise Attack: extra 2d6 damage on surprised enemies
  },
  
  // GOBLIN
  'goblin': {
    name: 'Goblin',
    description: 'Goblins are small, wiry creatures that occupy an uneasy place.',
    abilityScores: { dex: 2, con: 1 },
    // Nimble Escape: Disengage or Hide as bonus action
    nimbleHalfling: true, // Similar to halfling for moving through spaces
  },
  
  // HOBGOBLIN
  'hobgoblin': {
    name: 'Hobgoblin',
    description: 'Hobgoblins are disciplined warriors with a strict honor code.',
    abilityScores: { con: 2, int: 1 },
    armorProficiencies: ['light armor'],
    weaponProficiencies: ['longsword', 'longbow'],
    // Saving Face: bonus to failed roll based on allies nearby
  },
  
  // KOBOLD
  'kobold': {
    name: 'Kobold',
    description: 'Kobolds are small reptilian humanoids who work well together.',
    abilityScores: { dex: 2 },
    sunlightSensitivity: true,
    // Pack Tactics: advantage when ally is within 5 ft of target
  },
  
  // ORC
  'orc': {
    name: 'Orc',
    description: 'Orcs are savage raiders and pillagers with stooped postures.',
    abilityScores: { str: 2, con: 1 },
    skillProficiencies: ['intimidation'],
    powerfulBuild: true,
    // Aggressive: bonus action to move toward enemy
  },
  
  // TRITON
  'triton': {
    name: 'Triton',
    description: 'Tritons are aquatic humanoids who guard the depths.',
    abilityScores: { str: 1, con: 1, cha: 1 },
    resistances: ['cold'],
    swimSpeed: 30,
    innateSpellcasting: {
      ability: 'CHA',
      spells: [
        { name: 'fog-cloud', level: 1, atLevel: 1, usesPerDay: 1 },
        { name: 'gust-of-wind', level: 2, atLevel: 3, usesPerDay: 1 },
        { name: 'wall-of-water', level: 3, atLevel: 5, usesPerDay: 1 },
      ],
    },
  },
  
  // GENASI
  'genasi': {
    name: 'Genasi',
    description: 'Genasi are beings infused with elemental power.',
    abilityScores: { con: 2 },
  },
  'air-genasi': {
    name: 'Air Genasi',
    description: 'Air genasi are touched by primordial air.',
    abilityScores: { con: 2, dex: 1 },
    innateSpellcasting: {
      ability: 'CON',
      spells: [{ name: 'levitate', level: 2, atLevel: 1, usesPerDay: 1 }],
    },
  },
  'earth-genasi': {
    name: 'Earth Genasi',
    description: 'Earth genasi are touched by primordial earth.',
    abilityScores: { con: 2, str: 1 },
    innateSpellcasting: {
      ability: 'CON',
      spells: [{ name: 'pass-without-trace', level: 2, atLevel: 1, usesPerDay: 1 }],
    },
  },
  'fire-genasi': {
    name: 'Fire Genasi',
    description: 'Fire genasi are touched by primordial fire.',
    abilityScores: { con: 2, int: 1 },
    resistances: ['fire'],
    innateSpellcasting: {
      ability: 'CON',
      spells: [
        { name: 'produce-flame', level: 0, atLevel: 1, usesPerDay: -1 },
        { name: 'burning-hands', level: 1, atLevel: 3, usesPerDay: 1 },
      ],
    },
  },
  'water-genasi': {
    name: 'Water Genasi',
    description: 'Water genasi are touched by primordial water.',
    abilityScores: { con: 2, wis: 1 },
    resistances: ['acid'],
    swimSpeed: 30,
    innateSpellcasting: {
      ability: 'CON',
      spells: [
        { name: 'shape-water', level: 0, atLevel: 1, usesPerDay: -1 },
        { name: 'create-or-destroy-water', level: 1, atLevel: 3, usesPerDay: 1 },
      ],
    },
  },
  
  // DUERGAR
  'duergar': {
    name: 'Duergar (Gray Dwarf)',
    description: 'Duergar are evil dwarves who dwell in the Underdark.',
    abilityScores: { con: 2, str: 1 },
    resistances: ['poison'],
    savingThrowAdvantage: ['poisoned', 'charmed', 'paralyzed'],
    sunlightSensitivity: true,
    innateSpellcasting: {
      ability: 'INT',
      spells: [
        { name: 'enlarge-reduce', level: 2, atLevel: 3, usesPerDay: 1 },
        { name: 'invisibility', level: 2, atLevel: 5, usesPerDay: 1 },
      ],
    },
  },
  'gray-dwarf': {
    name: 'Duergar (Gray Dwarf)',
    description: 'Duergar are evil dwarves who dwell in the Underdark.',
    abilityScores: { con: 2, str: 1 },
    resistances: ['poison'],
    savingThrowAdvantage: ['poisoned', 'charmed', 'paralyzed'],
    sunlightSensitivity: true,
    innateSpellcasting: {
      ability: 'INT',
      spells: [
        { name: 'enlarge-reduce', level: 2, atLevel: 3, usesPerDay: 1 },
        { name: 'invisibility', level: 2, atLevel: 5, usesPerDay: 1 },
      ],
    },
  },
  
  // WARFORGED (Eberron)
  'warforged': {
    name: 'Warforged',
    description: 'Warforged are living constructs created for war, now seeking purpose.',
    abilityScores: { con: 2, any: 1, anyCount: 1 },
    naturalArmor: 11, // Integrated Protection: 11 + DEX (no armor), or +1 AC when wearing armor
    resistances: ['poison'],
    conditionImmunities: ['poisoned'],
    sentrysRest: true,
    mechanicalNature: true,
    specializedDesign: { toolChoices: 1 },
    integratedProtection: { modes: ['Darkwood Core (11+DEX)', 'Composite Plating (13+DEX, max 2)', 'Heavy Plating (16, STR 13 req)'] },
    specialFeatures: [
      {
        name: 'Constructed Resilience',
        description: 'You have advantage on saving throws against being poisoned, and you have resistance to poison damage. You don\'t need to eat, drink, or breathe. You are immune to disease. You don\'t need to sleep, and magic can\'t put you to sleep.',
        usesPerRest: 'atWill',
      },
      {
        name: 'Integrated Protection',
        description: 'Your body has built-in defensive layers, which can be enhanced with armor. You gain a +1 bonus to Armor Class. You can don only armor with which you have proficiency. To don armor other than a shield, you must incorporate it into your body over the course of 1 hour, during which you remain in contact with the armor. To doff armor, you must spend 1 hour removing it. You can rest while donning or doffing armor in this way. While you live, the armor incorporated into your body can\'t be removed against your will.',
        usesPerRest: 'atWill',
      },
      {
        name: 'Sentry\'s Rest',
        description: 'When you take a long rest, you must spend at least six hours in an inactive, motionless state, rather than sleeping. In this state, you appear inert, but it doesn\'t render you unconscious, and you can see and hear as normal.',
        usesPerRest: 'atWill',
      },
      {
        name: 'Specialized Design',
        description: 'You gain one skill proficiency and one tool proficiency of your choice.',
        usesPerRest: 'atWill',
      },
    ],
  },
  
  // LOXODON (Ravnica)
  'loxodon': {
    name: 'Loxodon',
    description: 'Loxodons are elephant-like humanoids known for their serenity and loyalty.',
    abilityScores: { con: 2, wis: 1 },
    naturalArmor: 12, // Natural Armor: 12 + CON
    skillProficiencies: ['perception'],
    powerfulBuild: true,
  },
  
  // SIMIC HYBRID (Ravnica)
  'simic-hybrid': {
    name: 'Simic Hybrid',
    description: 'Simic hybrids are beings enhanced by the Simic Combine\'s biomancy.',
    abilityScores: { con: 2, any: 1, anyCount: 1 },
    naturalArmor: 13, // Carapace adaptation: 13 + DEX when not wearing armor
  },
  
  // LOCATHAH (Locathah Rising)
  'locathah': {
    name: 'Locathah',
    description: 'Locathah are fish-like humanoids who dwell in shallow coastal waters.',
    abilityScores: { str: 2, dex: 1 },
    naturalArmor: 12, // Leathery Skin: 12 + DEX when unarmored
    swimSpeed: 30,
  },
  
  // AARAKOCRA
  'aarakocra': {
    name: 'Aarakocra',
    description: 'Aarakocra are bird-like humanoids with powerful wings.',
    abilityScores: { dex: 2, wis: 1 },
    flySpeed: 50,
    naturalWeapons: [{ name: 'Talons', damage: '1d4', damageType: 'slashing' }],
  },
  
  // AASIMAR
  'aasimar': {
    name: 'Aasimar',
    description: 'Aasimar bear within their souls the light of the heavens.',
    abilityScores: { cha: 2 },
    resistances: ['necrotic', 'radiant'],
    innateSpellcasting: {
      ability: 'CHA',
      spells: [
        { name: 'light', level: 0, atLevel: 1, usesPerDay: -1 },
      ],
    },
  },
  'protector-aasimar': {
    name: 'Protector Aasimar',
    description: 'Protector aasimar are charged with guarding the weak.',
    abilityScores: { cha: 2, wis: 1 },
    resistances: ['necrotic', 'radiant'],
    innateSpellcasting: {
      ability: 'CHA',
      spells: [
        { name: 'light', level: 0, atLevel: 1, usesPerDay: -1 },
      ],
    },
  },
  'scourge-aasimar': {
    name: 'Scourge Aasimar',
    description: 'Scourge aasimar are imbued with a divine energy that blazes intensely.',
    abilityScores: { cha: 2, con: 1 },
    resistances: ['necrotic', 'radiant'],
    innateSpellcasting: {
      ability: 'CHA',
      spells: [
        { name: 'light', level: 0, atLevel: 1, usesPerDay: -1 },
      ],
    },
  },
  'fallen-aasimar': {
    name: 'Fallen Aasimar',
    description: 'Fallen aasimar have turned from the light to embrace shadow.',
    abilityScores: { cha: 2, str: 1 },
    resistances: ['necrotic', 'radiant'],
    innateSpellcasting: {
      ability: 'CHA',
      spells: [
        { name: 'light', level: 0, atLevel: 1, usesPerDay: -1 },
      ],
    },
  },
  
  // CHANGELING (Eberron)
  'changeling': {
    name: 'Changeling',
    description: 'Changelings can shift their appearance at will.',
    abilityScores: { cha: 2, any: 1, anyCount: 1 },
    skillProficiencies: ['deception', 'insight'],
  },
  
  // KALASHTAR (Eberron)
  'kalashtar': {
    name: 'Kalashtar',
    description: 'Kalashtar are bound to spirits from the plane of dreams.',
    abilityScores: { wis: 2, cha: 1 },
    resistances: ['psychic'],
  },
  
  // SHIFTER (Eberron)
  'shifter': {
    name: 'Shifter',
    description: 'Shifters are descended from humans and lycanthropes.',
    abilityScores: { dex: 1 },
    skillProficiencies: ['perception'],
  },
  'beasthide-shifter': {
    name: 'Beasthide Shifter',
    description: 'Beasthide shifters are tough and resilient.',
    abilityScores: { con: 2, str: 1 },
    skillProficiencies: ['athletics'],
  },
  'longtooth-shifter': {
    name: 'Longtooth Shifter',
    description: 'Longtooth shifters are fierce and aggressive.',
    abilityScores: { str: 2, dex: 1 },
    skillProficiencies: ['intimidation'],
    naturalWeapons: [{ name: 'Fangs', damage: '1d6', damageType: 'piercing' }],
  },
  'swiftstride-shifter': {
    name: 'Swiftstride Shifter',
    description: 'Swiftstride shifters are graceful and swift.',
    abilityScores: { dex: 2, cha: 1 },
    skillProficiencies: ['acrobatics'],
  },
  'wildhunt-shifter': {
    name: 'Wildhunt Shifter',
    description: 'Wildhunt shifters have keen senses and tracking abilities.',
    abilityScores: { wis: 2, dex: 1 },
    skillProficiencies: ['survival'],
  },
  
  hadozee: {
    name:"Hadozee",description:"Gliding climbers with dexterous feet.",climbSpeed:30,
    specialFeatures:[
      {name:"Dexterous Feet",description:"Handle objects with your feet as a bonus action."},
      {name:"Glide",description:"Move horizontally while falling."},
      {name:"Hadozee Resilience",description:"Spend a reaction to reduce damage by 1d6 plus proficiency.",
        usesPerRest:"longRest",usesCount:"proficiency"}
    ]
  },
  gith: {name:"Gith",description:"Select Githyanki or Githzerai for specific psionic traits.",abilityScores:{int:1}},
  // GITH
  'githyanki': {
    name: 'Githyanki',
    description: 'Githyanki are psionic warriors from the Astral Plane.',
    abilityScores: { str: 2, int: 1 },
    armorProficiencies: ['light armor', 'medium armor'],
    weaponProficiencies: ['shortsword', 'longsword', 'greatsword'],
    innateSpellcasting: {
      ability: 'INT',
      spells: [
        { name: 'mage-hand', level: 0, atLevel: 1, usesPerDay: -1 },
        { name: 'jump', level: 1, atLevel: 3, usesPerDay: 1 },
        { name: 'misty-step', level: 2, atLevel: 5, usesPerDay: 1 },
      ],
    },
  },
  'githzerai': {
    name: 'Githzerai',
    description: 'Githzerai are monastic psions from the plane of Limbo.',
    abilityScores: { wis: 2, int: 1 },
    savingThrowAdvantage: ['charmed', 'frightened'],
    innateSpellcasting: {
      ability: 'WIS',
      spells: [
        { name: 'mage-hand', level: 0, atLevel: 1, usesPerDay: -1 },
        { name: 'shield', level: 1, atLevel: 3, usesPerDay: 1 },
        { name: 'detect-thoughts', level: 2, atLevel: 5, usesPerDay: 1 },
      ],
    },
  },
  
  // CENTAUR (Ravnica/Theros)
  'centaur': {
    name: 'Centaur',
    description: 'Centaurs have equine lower bodies and humanoid upper bodies.',
    abilityScores: { str: 2, wis: 1 },
    skillProficiencies: ['survival'],
    naturalWeapons: [{ name: 'Hooves', damage: '1d4', damageType: 'bludgeoning' }],
  },
  
  // MINOTAUR (Ravnica/Theros)
  'minotaur': {
    name: 'Minotaur',
    description: 'Minotaurs are fierce bull-headed humanoids.',
    abilityScores: { str: 2, con: 1 },
    skillProficiencies: ['intimidation'],
    naturalWeapons: [{ name: 'Horns', damage: '1d6', damageType: 'piercing' }],
  },
  
  // SATYR (Theros)
  'satyr': {
    name: 'Satyr',
    description: 'Satyrs are fey creatures known for revelry and music.',
    abilityScores: { cha: 2, dex: 1 },
    savingThrowAdvantage: ['charmed'],
    skillProficiencies: ['performance', 'persuasion'],
    naturalWeapons: [{ name: 'Ram', damage: '1d4', damageType: 'bludgeoning' }],
  },
  
  // LEONIN (Theros)
  'leonin': {
    name: 'Leonin',
    description: 'Leonin are proud lion-like humanoids.',
    abilityScores: { con: 2, str: 1 },
    skillProficiencies: ['intimidation'],
    naturalWeapons: [{ name: 'Claws', damage: '1d4', damageType: 'slashing' }],
  },
  
  // VEDALKEN (Ravnica)
  'vedalken': {
    name: 'Vedalken',
    description: 'Vedalken are tall, blue-skinned beings driven by a quest for knowledge.',
    abilityScores: { int: 2, wis: 1 },
    savingThrowAdvantage: ['charmed'],
  },
  
  // VERDAN (Acquisitions Incorporated)
  'verdan': {
    name: 'Verdan',
    description: 'Verdan are a newly emerged race with goblinoid origins.',
    abilityScores: { con: 1, cha: 2 },
    skillProficiencies: ['persuasion'],
  },
  
  // GRUNG (One Grung Above)
  'grung': {
    name: 'Grung',
    description: 'Grungs are small, poisonous frog-like humanoids.',
    abilityScores: { dex: 2, con: 1 },
    resistances: ['poison'],
    climbSpeed: 25,
    swimSpeed: 25,
    // Poisonous Skin: creatures grappling you take 2d4 poison damage
    // Standing Leap: long jump 25ft, high jump 15ft
  },
  
  // FAIRY (Wild Beyond the Witchlight)
  'fairy': {
    name: 'Fairy',
    description: 'Fairies are tiny fey creatures with magical abilities.',
    abilityScores: { any: 2, anyCount: 1 }, // TCoE flexible: +2 and +1 to any
    flySpeed: 30,
    innateSpellcasting: {
      ability: 'CHA',
      spells: [
        { name: 'druidcraft', level: 0, atLevel: 1, usesPerDay: -1 },
        { name: 'faerie-fire', level: 1, atLevel: 3, usesPerDay: 1 },
        { name: 'enlarge-reduce', level: 2, atLevel: 5, usesPerDay: 1 },
      ],
    },
  },
  
  // HARENGON (Wild Beyond the Witchlight)
  'harengon': {
    name: 'Harengon',
    description: 'Harengons are rabbit-like humanoids from the Feywild.',
    abilityScores: { any: 2, anyCount: 1 }, // TCoE flexible
    skillProficiencies: ['perception'],
  },
  
  // OWLIN (Strixhaven)
  'owlin': {
    name: 'Owlin',
    description: 'Owlins are owl-like humanoids with keen senses.',
    abilityScores: { any: 2, anyCount: 1 }, // TCoE flexible
    flySpeed: 30,
    skillProficiencies: ['stealth'],
    darkvision: 120,
  },
  
  // AUTOGNOME (Spelljammer)
  'autognome': {
    name: 'Autognome',
    description: 'Autognomes are mechanical gnomes created by rock gnome inventors.',
    abilityScores: { any: 2, anyCount: 1 }, // TCoE flexible
    resistances: ['poison'],
    conditionImmunities: ['poisoned'],
    armoredCasing: 13, // Armored Casing: AC = 13 + DEX modifier when not wearing armor
    mechanicalNature: true, // Immune to disease, no need to eat/drink/breathe
    sentrysRest: true, // Don't need to sleep, remain conscious during long rest
    builtForSuccess: { uses: 'proficiency', recharge: 'longRest', bonus: '1d4' },
    healingMachine: true, // Cure wounds, healing word, spare the dying work; mending restores HP
    specializedDesign: { toolChoices: 2 }, // Gain two tool proficiencies of choice
    darkvision: 60,
    specialFeatures: [
      {
        name: 'Armored Casing',
        description: 'You are encased in thin metal or some other durable material. While you are not wearing armor, your base Armor Class is 13 + your Dexterity modifier.',
        usesPerRest: 'atWill',
      },
      {
        name: 'Built for Success',
        description: 'You can add a d4 to one attack roll, ability check, or saving throw you make, and you can do so after seeing the d20 roll but before the effects of the roll are resolved. You can use this trait a number of times equal to your proficiency bonus, and you regain all expended uses when you finish a long rest.',
        usesPerRest: 'longRest',
        usesCount: 'proficiency',
      },
      {
        name: 'Healing Machine',
        description: 'If the mending spell is cast on you, you can spend a Hit Die, roll it, and regain a number of hit points equal to the roll plus your Constitution modifier (minimum of 1 hit point). In addition, your creator designed you to benefit from several spells that preserve life but that normally don\'t affect Constructs: cure wounds, healing word, mass cure wounds, mass healing word, and spare the dying.',
        usesPerRest: 'atWill',
      },
      {
        name: 'Mechanical Nature',
        description: 'You have resistance to poison damage and immunity to disease, and you have advantage on saving throws against being paralyzed or poisoned. You don\'t need to eat, drink, or breathe.',
        usesPerRest: 'atWill',
      },
      {
        name: 'Sentry\'s Rest',
        description: 'When you take a long rest, you spend at least 6 hours in an inactive, motionless state, instead of sleeping. In this state, you appear inert, but you remain conscious.',
        usesPerRest: 'atWill',
      },
      {
        name: 'Specialized Design',
        description: 'You gain two tool proficiencies of your choice, selected when you gain this race.',
        usesPerRest: 'atWill',
      },
    ],
  },
  
  // PLASMOID (Spelljammer)
  'plasmoid': {
    name: 'Plasmoid',
    description: 'Plasmoids are amorphous beings that can reshape their bodies.',
    abilityScores: { any: 2, anyCount: 1 }, // TCoE flexible
    resistances: ['acid', 'poison'],
    conditionImmunities: ['grappled'],
  },
  
  // THRI-KREEN (Spelljammer)
  'thri-kreen': {
    name: 'Thri-Kreen',
    description: 'Thri-kreen are insectoid humanoids with four arms.',
    abilityScores: { any: 2, anyCount: 1 }, // TCoE flexible
    naturalArmor: 13, // Chameleon Carapace: 13 + DEX when unarmored
  },
  
  // ===== THIRD-PARTY / HOMEBREW RACES =====
  
  // ALSEID (Kobold Press - Tome of Heroes)
  'alseid': {
    name: 'Alseid',
    description: 'Alseid are graceful fey with the lower bodies of deer. They are protectors of sacred groves and woodlands.',
    abilityScores: { dex: 2, wis: 1 },
    darkvision: 60,
    skillProficiencies: ['nature'],
    speedBonus: 5, // 35 ft base speed
    feyAncestry: true,
    conditionImmunities: ['sleep'],
    specialFeatures: [
      {
        name: 'Fey Ancestry',
        description: 'You have advantage on saving throws against being charmed, and magic can\'t put you to sleep.',
        usesPerRest: 'atWill',
      },
      {
        name: 'Quadruped',
        description: 'You have four legs instead of two. You can\'t use armor designed for humanoids. When you make a long jump, you can cover a number of feet up to twice your Strength score (high jump is half). Being prone costs you 15 feet of movement to stand.',
        usesPerRest: 'atWill',
      },
      {
        name: 'Woodfriend',
        description: 'You can move through nonmagical difficult terrain made of roots, underbrush, or similar forest growth without expending extra movement.',
        usesPerRest: 'atWill',
      },
    ],
  },
  
  // DROW SUBRACES (Custom/Homebrew)
  'delver': {
    name: 'Drow (Delver)',
    description: 'Delver drow have adapted to exploring the deepest reaches of the Underdark, developing enhanced senses and survival instincts.',
    abilityScores: { dex: 2, wis: 1 },
    feyAncestry: true,
    conditionImmunities: ['sleep'],
    skillProficiencies: ['perception', 'survival'],
    weaponProficiencies: ['rapier', 'shortsword', 'hand crossbow'],
    tranceElf: true,
    sunlightSensitivity: true,
    darkvision: 120, // Enhanced darkvision for deep exploration
    innateSpellcasting: {
      ability: 'CHA',
      spells: [
        { name: 'dancing-lights', level: 0, atLevel: 1, usesPerDay: -1 },
        { name: 'detect-magic', level: 1, atLevel: 3, usesPerDay: 1 },
        { name: 'darkness', level: 2, atLevel: 5, usesPerDay: 1 },
      ],
    },
    specialFeatures: [
      {
        name: 'Deep Delver',
        description: 'You have advantage on Wisdom (Survival) checks to navigate underground environments and find food/water in the Underdark.',
        usesPerRest: 'atWill',
      },
      {
        name: 'Enhanced Darkvision',
        description: 'Your darkvision extends to 120 feet, adapted for the lightless depths of the deep Underdark.',
        usesPerRest: 'atWill',
      },
    ],
  },
  'purified': {
    name: 'Drow (Purified)',
    description: 'Purified drow have freed themselves from Lolth\'s corruption, often through divine intervention or powerful magic, and no longer suffer sunlight sensitivity.',
    abilityScores: { dex: 2, cha: 1 },
    feyAncestry: true,
    conditionImmunities: ['sleep'],
    skillProficiencies: ['perception'],
    weaponProficiencies: ['rapier', 'shortsword', 'hand crossbow'],
    tranceElf: true,
    darkvision: 60, // Reduced from 120 but no sunlight sensitivity
    innateSpellcasting: {
      ability: 'CHA',
      spells: [
        { name: 'light', level: 0, atLevel: 1, usesPerDay: -1 },
        { name: 'faerie-fire', level: 1, atLevel: 3, usesPerDay: 1 },
        { name: 'moonbeam', level: 2, atLevel: 5, usesPerDay: 1 },
      ],
    },
    specialFeatures: [
      {
        name: 'Purified Soul',
        description: 'You have been cleansed of Lolth\'s corruption and no longer suffer from Sunlight Sensitivity. Your innate magic reflects your purified nature.',
        usesPerRest: 'atWill',
      },
      {
        name: 'Blessed Resilience',
        description: 'You have advantage on saving throws against being charmed or frightened by fiends and undead.',
        usesPerRest: 'atWill',
      },
    ],
  },
};

// Helper function to get racial traits for a character
export function getRacialTraits(raceName: string): RacialTrait | null {
  const normalizedRace = raceName.toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '');
  
  return RACIAL_TRAITS[normalizedRace==="yuan-ti-pureblood"?"yuan-ti":normalizedRace] || null;
}

// Ability score bonuses from racial traits
export interface RacialAbilityScoreBonuses {
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
  flexibleBonuses: { amount: number; count: number }[]; // For "choose any" bonuses
}

// Get racial ability score bonuses for a race
export function getRacialAbilityScoreBonuses(raceName: string): RacialAbilityScoreBonuses {
  const traits = getRacialTraits(raceName);
  const bonuses: RacialAbilityScoreBonuses = {
    str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0,
    flexibleBonuses: [],
  };
  
  if (!traits?.abilityScores) return bonuses;
  
  const { str, dex, con, int, wis, cha, any, anyCount } = traits.abilityScores;
  
  if (str) bonuses.str = str;
  if (dex) bonuses.dex = dex;
  if (con) bonuses.con = con;
  if (int) bonuses.int = int;
  if (wis) bonuses.wis = wis;
  if (cha) bonuses.cha = cha;
  
  // Handle flexible "any" bonuses
  if (any && anyCount) {
    bonuses.flexibleBonuses.push({ amount: any, count: anyCount });
  }
  
  return bonuses;
}

// Get formatted racial ability score description for display
export function getRacialAbilityScoreDescription(raceName: string): string {
  const traits = getRacialTraits(raceName);
  if (!traits?.abilityScores) return 'None';
  
  const parts: string[] = [];
  const abilityNames = { str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA' };
  
  const { str, dex, con, int, wis, cha, any, anyCount } = traits.abilityScores;
  
  if (str) parts.push(`+${str} STR`);
  if (dex) parts.push(`+${dex} DEX`);
  if (con) parts.push(`+${con} CON`);
  if (int) parts.push(`+${int} INT`);
  if (wis) parts.push(`+${wis} WIS`);
  if (cha) parts.push(`+${cha} CHA`);
  
  // Handle flexible "any" bonuses
  if (any && anyCount) {
    if (anyCount === 1) {
      parts.push(`+${any} to one ability of choice`);
    } else if (anyCount === 2) {
      parts.push(`+${any} to two abilities of choice`);
    } else {
      parts.push(`+${any} to ${anyCount} abilities of choice`);
    }
  }
  
  return parts.length > 0 ? parts.join(', ') : 'None';
}

// Helper function to check if character has resistance to a damage type
export function hasRacialResistance(raceName: string, damageType: DamageType): boolean {
  const traits = getRacialTraits(raceName);
  return traits?.resistances?.includes(damageType) ?? false;
}

// Helper function to check if character has immunity to a damage type
export function hasRacialImmunity(raceName: string, damageType: DamageType): boolean {
  const traits = getRacialTraits(raceName);
  return traits?.immunities?.includes(damageType) ?? false;
}

// Helper function to check if character has condition immunity
export function hasRacialConditionImmunity(raceName: string, condition: ConditionType): boolean {
  const traits = getRacialTraits(raceName);
  return traits?.conditionImmunities?.includes(condition) ?? false;
}

// Helper function to check if character has saving throw advantage
export function hasRacialSaveAdvantage(raceName: string, saveType: string): boolean {
  const traits = getRacialTraits(raceName);
  return traits?.savingThrowAdvantage?.includes(saveType) ?? false;
}

// Innate spell from racial traits
export interface InnateSpell {
  name: string;
  slug: string;
  level: number;
  usesPerDay: number; // -1 = at will
  usesRemaining: number;
  spellcastingAbility: 'INT' | 'WIS' | 'CHA' | 'CON';
  source: string; // e.g., "Drow Magic", "Infernal Legacy"
}

// Get racial innate spells available at the character's level
export function getRacialInnateSpells(raceName: string, characterLevel: number): InnateSpell[] {
  const traits = getRacialTraits(raceName);
  if (!traits?.innateSpellcasting) return [];
  
  const { ability, spells } = traits.innateSpellcasting;
  const sourceName = `${traits.name} Magic`;
  
  return spells
    .filter(spell => characterLevel >= spell.atLevel)
    .map(spell => ({
      name: spell.name.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
      slug: spell.name.toLowerCase().replace(/\s+/g, '-'),
      level: spell.level,
      usesPerDay: spell.usesPerDay,
      usesRemaining: spell.usesPerDay === -1 ? -1 : spell.usesPerDay,
      spellcastingAbility: ability,
      source: sourceName,
    }));
}

// Get all damage resistances for a character (from race, class, etc.)
export function getAllDamageResistances(raceName: string, className?: string, classLevel?: number): { type: DamageType; source: string }[] {
  const resistances: { type: DamageType; source: string }[] = [];
  
  // Add racial resistances
  const traits = getRacialTraits(raceName);
  if (traits?.resistances) {
    traits.resistances.forEach(type => {
      resistances.push({ type, source: traits.name });
    });
  }
  
  // Add class resistances (e.g., Barbarian Rage at level 1+)
  if (className && classLevel) {
    const classLower = className.toLowerCase();
    if (classLower === 'barbarian' && classLevel >= 1) {
      // Rage provides resistance to bludgeoning, piercing, slashing (while raging)
      resistances.push({ type: 'bludgeoning', source: 'Rage (while raging)' });
      resistances.push({ type: 'piercing', source: 'Rage (while raging)' });
      resistances.push({ type: 'slashing', source: 'Rage (while raging)' });
    }
    if (classLower === 'barbarian' && classLevel >= 3) {
      // Bear Totem provides resistance to all damage except psychic (handled by subclass)
    }
  }
  
  return resistances;
}

// Get all damage immunities for a character
export function getAllDamageImmunities(raceName: string): { type: DamageType; source: string }[] {
  const immunities: { type: DamageType; source: string }[] = [];
  
  const traits = getRacialTraits(raceName);
  if (traits?.immunities) {
    traits.immunities.forEach(type => {
      immunities.push({ type, source: traits.name });
    });
  }
  
  return immunities;
}

// Get all condition immunities for a character
export function getAllConditionImmunities(raceName: string): { condition: ConditionType; source: string }[] {
  const immunities: { condition: ConditionType; source: string }[] = [];
  
  const traits = getRacialTraits(raceName);
  if (traits?.conditionImmunities) {
    traits.conditionImmunities.forEach(condition => {
      immunities.push({ condition, source: traits.name });
    });
  }
  
  // Check for fey ancestry (immune to magical sleep)
  if (traits?.feyAncestry) {
    if (!immunities.find(i => i.condition === 'sleep')) {
      immunities.push({ condition: 'sleep', source: `${traits.name} (Fey Ancestry)` });
    }
  }
  
  return immunities;
}

// Get all passive racial abilities (non-spell, non-button abilities)
export function getPassiveRacialAbilities(raceName: string): { name: string; description: string }[] {
  const traits = getRacialTraits(raceName);
  if (!traits) return [];
  
  const abilities: { name: string; description: string }[] = [];
  
  if (traits.feyAncestry) {
    abilities.push({ name: 'Fey Ancestry', description: 'Advantage on saving throws against being charmed, and magic can\'t put you to sleep.' });
  }
  if (traits.tranceElf) {
    abilities.push({ name: 'Trance', description: 'Elves don\'t need to sleep. Instead, they meditate deeply for 4 hours a day.' });
  }
  if (traits.sunlightSensitivity) {
    abilities.push({ name: 'Sunlight Sensitivity', description: 'Disadvantage on attack rolls and Wisdom (Perception) checks in direct sunlight.' });
  }
  if (traits.maskOfTheWild) {
    abilities.push({ name: 'Mask of the Wild', description: 'You can attempt to hide even when only lightly obscured by foliage, rain, snow, mist, and other natural phenomena.' });
  }
  if (traits.stoneCunning) {
    abilities.push({ name: 'Stonecunning', description: 'Double proficiency bonus on History checks related to the origin of stonework.' });
  }
  if (traits.gnomeCunning) {
    abilities.push({ name: 'Gnome Cunning', description: 'Advantage on INT, WIS, and CHA saving throws against magic.' });
  }
  if (traits.braveHalfling) {
    abilities.push({ name: 'Brave', description: 'Advantage on saving throws against being frightened.' });
  }
  if (traits.nimbleHalfling) {
    abilities.push({ name: 'Halfling Nimbleness', description: 'You can move through the space of any creature that is of a size larger than yours.' });
  }
  if (traits.rerollOnes) {
    abilities.push({ name: 'Lucky', description: 'When you roll a 1 on an attack roll, ability check, or saving throw, you can reroll the die.' });
  }
  if (traits.relentlessEndurance) {
    abilities.push({ name: 'Relentless Endurance', description: 'When reduced to 0 HP but not killed, you can drop to 1 HP instead (once per long rest).' });
  }
  if (traits.extraCritDamage) {
    abilities.push({ name: 'Savage Attacks', description: 'When you score a critical hit with a melee weapon, roll one additional weapon damage die.' });
  }
  if (traits.powerfulBuild) {
    abilities.push({ name: 'Powerful Build', description: 'You count as one size larger when determining carrying capacity and weight you can push, drag, or lift.' });
  }
  if (traits.naturalArmor) {
    abilities.push({ name: 'Natural Armor', description: `Your shell provides a base AC of ${traits.naturalArmor}. You can't wear armor.` });
  }
  
  return abilities;
}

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

// Calculate hex distance
export function hexDistance(q1: number, r1: number, q2: number, r2: number): number {
  const dq = q2 - q1;
  const dr = r2 - r1;
  const ds = -dq - dr;
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
}

// Get hexes along a line from start to end using hex line-drawing algorithm
export function getHexLine(q1: number, r1: number, q2: number, r2: number): Array<{ q: number; r: number }> {
  const N = hexDistance(q1, r1, q2, r2);
  if (N === 0) return [{ q: q1, r: r1 }];
  
  const results: Array<{ q: number; r: number }> = [];
  
  for (let i = 0; i <= N; i++) {
    const t = N === 0 ? 0 : i / N;
    const q = q1 + (q2 - q1) * t;
    const r = r1 + (r2 - r1) * t;
    
    // Round to nearest hex
    let rq = Math.round(q);
    let rr = Math.round(r);
    const rs = Math.round(-q - r);
    
    const q_diff = Math.abs(rq - q);
    const r_diff = Math.abs(rr - r);
    const s_diff = Math.abs(rs - (-q - r));
    
    if (q_diff > r_diff && q_diff > s_diff) {
      rq = -rr - rs;
    } else if (r_diff > s_diff) {
      rr = -rq - rs;
    }
    
    results.push({ q: rq, r: rr });
  }
  
  return results;
}

// Check if a line of sight from start to end is blocked by any vision-blocking hexes
export function isLineOfSightBlocked(
  startQ: number,
  startR: number,
  endQ: number,
  endR: number,
  blockingHexes: Set<string>
): boolean {
  const line = getHexLine(startQ, startR, endQ, endR);
  
  // Check all hexes along the line except start and end
  for (let i = 1; i < line.length - 1; i++) {
    const hex = line[i];
    const key = `${hex.q},${hex.r}`;
    if (blockingHexes.has(key)) {
      return true;
    }
  }
  
  return false;
}

// Helper to get cover value for a hex, checking both hex.cover and feature registry
function getHexCoverValue(cell: HexCell): CoverType {
  // First check explicit cover property on the hex
  if (cell.cover && cell.cover !== 'none') {
    return cell.cover as CoverType;
  }
  
  // If no explicit cover, check if there's a feature with cover properties
  if (cell.feature && TERRAIN_FEATURE_REGISTRY[cell.feature as TerrainFeature]) {
    const featureProps = TERRAIN_FEATURE_REGISTRY[cell.feature as TerrainFeature];
    if (featureProps.cover && featureProps.cover !== 'none') {
      return featureProps.cover;
    }
  }
  
  return 'none';
}

// Calculate cover from line-of-fire obstructions between attacker and target (PHB p.196)
// Returns the highest cover granted by any intervening terrain
// Note: Only intervening hexes between attacker and defender contribute cover
// The attacker's position does not grant cover to the defender
export function getCoverFromLineOfFire(
  attackerQ: number,
  attackerR: number,
  targetQ: number,
  targetR: number,
  layout: HexCell[]
): CoverType {
  // Build map of hex coordinates to their cover properties (from hex.cover or feature registry)
  const hexCoverMap = new Map<string, CoverType>();
  for (const cell of layout) {
    const coverValue = getHexCoverValue(cell);
    if (coverValue !== 'none') {
      hexCoverMap.set(`${cell.q},${cell.r}`, coverValue);
    }
  }
  
  // Get the line of hexes between attacker and target
  const line = getHexLine(attackerQ, attackerR, targetQ, targetR);
  
  // Track highest cover found along the line (excluding attacker and target positions)
  let highestCover: CoverType = 'none';
  const coverPriority: Record<CoverType, number> = {
    'none': 0,
    'half': 1,
    'threeQuarters': 2,
    'full': 3
  };
  
  // Check all hexes along the line except start (attacker) and end (target)
  // The attacker's position doesn't contribute cover to the defender
  for (let i = 1; i < line.length - 1; i++) {
    const hex = line[i];
    const key = `${hex.q},${hex.r}`;
    const hexCover = hexCoverMap.get(key);
    
    if (hexCover && coverPriority[hexCover] > coverPriority[highestCover]) {
      highestCover = hexCover;
      // If we found full cover, no need to check further
      if (highestCover === 'full') {
        return 'full';
      }
    }
  }
  
  // Also check the target's own hex for its inherent cover
  const targetHex = layout.find(h => h.q === targetQ && h.r === targetR);
  if (targetHex) {
    const targetCover = getHexCoverValue(targetHex);
    if (coverPriority[targetCover] > coverPriority[highestCover]) {
      highestCover = targetCover;
    }
  }
  
  return highestCover;
}

// Get hexes within vision range with line-of-sight blocking
export function getHexesInVisionRangeWithBlocking(
  centerQ: number,
  centerR: number,
  rangeHexes: number,
  layout: HexCell[]
): Array<{ q: number; r: number }> {
  // Build set of blocking hex coordinates
  const blockingHexes = new Set<string>();
  for (const cell of layout) {
    if (cell.blocksVision || cell.terrain === 'wall') {
      blockingHexes.add(`${cell.q},${cell.r}`);
    }
  }
  
  const visibleHexes: Array<{ q: number; r: number }> = [];
  const allHexesInRange = getHexesInVisionRange(centerQ, centerR, rangeHexes);
  
  for (const hex of allHexesInRange) {
    // Always can see own position
    if (hex.q === centerQ && hex.r === centerR) {
      visibleHexes.push(hex);
      continue;
    }
    
    // Check line of sight
    if (!isLineOfSightBlocked(centerQ, centerR, hex.q, hex.r, blockingHexes)) {
      visibleHexes.push(hex);
      
      // Also reveal the blocking hex itself if we can see up to it
      // (you can see a wall but not past it)
      const key = `${hex.q},${hex.r}`;
      if (blockingHexes.has(key)) {
        // The blocking hex is visible
      }
    } else {
      // Check if the target hex itself is the blocker (we can see the wall)
      const line = getHexLine(centerQ, centerR, hex.q, hex.r);
      if (line.length >= 2) {
        // Check if the blocking is the target hex itself
        const targetKey = `${hex.q},${hex.r}`;
        if (blockingHexes.has(targetKey)) {
          // Check if we can see up to this hex (only blocked by this hex, not others)
          let isOnlyBlockedBySelf = true;
          for (let i = 1; i < line.length - 1; i++) {
            const checkHex = line[i];
            const checkKey = `${checkHex.q},${checkHex.r}`;
            if (blockingHexes.has(checkKey)) {
              isOnlyBlockedBySelf = false;
              break;
            }
          }
          if (isOnlyBlockedBySelf) {
            visibleHexes.push(hex);
          }
        }
      }
    }
  }
  
  return visibleHexes;
}

// A strike occupies exactly one attack slot, including misses.
export const weaponStrikes = pgTable("weapon_strikes", {
  key:text("key").primaryKey(),
  characterId:varchar("character_id").notNull().references(()=>characters.id,{onDelete:"cascade"}),
  fingerprint:text("fingerprint").notNull(),
  result:jsonb("result").$type<import("./rulesEngine/strike").StrikeResult>().notNull(),
  created:timestamp("created",{withTimezone:true}).notNull().default(sql`clock_timestamp()`),
},table=>[index("strike_history").on(table.characterId,table.created)]);

export const rollInvites = pgTable("roll_invites",{
  characterId:varchar("character_id").primaryKey().references(()=>characters.id,{onDelete:"cascade"}),
  code:text("code").notNull().unique(),
  created:timestamp("created",{withTimezone:true}).notNull().default(sql`clock_timestamp()`),
});

export const questBattles=pgTable("quest_battles",{
  id:varchar("id").primaryKey(),
  characterId:varchar("character_id").notNull().references(()=>characters.id,{onDelete:"cascade"}),
  state:jsonb("state").$type<import("./rulesEngine/battle").Battle>().notNull(),
  terrain:jsonb("terrain").$type<Record<string,number>>().notNull(),
  created:timestamp("created",{withTimezone:true}).notNull().defaultNow(),
},t=>[index("battle_owner").on(t.characterId,t.created)]);

export const battleCommands=pgTable("battle_commands",{
  key:text("key").primaryKey(),
  battleId:varchar("battle_id").notNull().references(()=>questBattles.id,{onDelete:"cascade"}),
  revision:integer("revision").notNull(),
  fingerprint:text("fingerprint").notNull(),
  action:text("action").notNull(),
  result:jsonb("result").notNull(),
  created:timestamp("created",{withTimezone:true}).notNull().defaultNow(),
},t=>[index("battle_history").on(t.battleId,t.revision)]);

// Inn-only resource ledger. A character row lock serializes rests with battle commands.
export const innRecovery=pgTable("inn_recovery",{
  characterId:varchar("character_id").primaryKey().references(()=>characters.id,{onDelete:"cascade"}),
  resources:jsonb("resources").$type<NonNullable<import("./rulesEngine/battle").Battle["resources"]>>().notNull(),
  clock:jsonb("clock").$type<import("./expedition").RestClock>().notNull().default({}),
  vitals:jsonb("vitals").$type<import("./expedition").InnVitals>(),
  lastRequest:varchar("last_request"),
  lastLong:boolean("last_long"),
  activeBattle:varchar("active_battle"),
});

// Keep only the request fingerprint here. A late retry must never reapply
// elapsed time or restore a hero's old pool after a later rest or encounter.
export const innRestRequests=pgTable("inn_rest_requests",{
  key:text("key").primaryKey(),
  characterId:varchar("character_id").notNull().references(()=>characters.id,{onDelete:"cascade"}),
  fingerprint:text("fingerprint").notNull(),
});
