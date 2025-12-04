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
  str: integer("str").notNull().default(10),
  dex: integer("dex").notNull().default(10),
  con: integer("con").notNull().default(10),
  int: integer("int").notNull().default(10),
  wis: integer("wis").notNull().default(10),
  cha: integer("cha").notNull().default(10),
  portraitUrl: text("portrait_url"),
  userId: varchar("user_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertCharacterSchema = createInsertSchema(characters).omit({
  id: true,
  createdAt: true,
});

export type InsertCharacter = z.infer<typeof insertCharacterSchema>;
export type Character = typeof characters.$inferSelect;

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
  spellSlots: jsonb("spell_slots").default({}), // { "1": { used: 0, max: 2 }, "2": { used: 0, max: 1 }, ... }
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

// Solo Maps Table - AI-generated map layouts with fog of war
export const soloMaps = pgTable("solo_maps", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").notNull().references(() => soloSessions.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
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

// Type definitions for JSONB fields
export interface HexCell {
  q: number;
  r: number;
  terrain: 'floor' | 'wall' | 'water' | 'lava' | 'pit' | 'door' | 'chest' | 'stairs';
  walkable: boolean;
  contents?: string; // Item, trap, or interactable ID
  elevation?: number;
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
}

export interface CombatState {
  turnStates: Record<string, CombatantTurnState>; // Keyed by combatant ID
  round: number;
  currentTurnId: string; // ID of current combatant
  combatLog: string[]; // Recent combat messages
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
