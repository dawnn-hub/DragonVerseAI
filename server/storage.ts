import { 
  type User, 
  type InsertUser, 
  type Character,
  type InsertCharacter,
  type GameSession,
  type InsertGameSession,
  type GameState,
  type InsertGameState,
  type ChatMessage,
  type InsertChatMessage,
  type SoloSession,
  type InsertSoloSession,
  type SoloMap,
  type InsertSoloMap,
  type SoloEncounter,
  type InsertSoloEncounter,
  type AbilityLoadout,
  type InsertAbilityLoadout,
  type SoloLog,
  type InsertSoloLog,
  type Spell,
  type SoloPartyMember,
  type InsertSoloPartyMember,
  type QuestBoard,
  type ThresholdSession,
  type InsertThresholdSession,
  users,
  characters,
  gameSessions,
  gameStates,
  chatMessages,
  soloSessions,
  soloMaps,
  soloEncounters,
  abilityLoadouts,
  soloLogs,
  spells,
  spellClasses,
  soloPartyMembers,
  questBoard,
  thresholdSessions
} from "@shared/schema";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { eq, desc, and, gte, or, ne } from "drizzle-orm";

const sql = neon(process.env.DATABASE_URL!);
const db = drizzle(sql);

export interface IStorage {
  // Users
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUserActivity(id: string): Promise<void>;
  getOnlineUsers(minutesThreshold?: number): Promise<Pick<User, 'id' | 'firstName' | 'email' | 'lastActiveAt'>[]>;
  
  // Characters
  createCharacter(character: InsertCharacter): Promise<Character>;
  getCharacter(id: string): Promise<Character | undefined>;
  getCharactersByUserId(userId: string): Promise<Character[]>;
  countCharactersByUserId(userId: string): Promise<number>;
  updateCharacter(id: string, userId: string, data: Partial<InsertCharacter>): Promise<Character | undefined>;
  addExperience(characterId: string, xpAmount: number): Promise<Character | undefined>;
  deleteCharacter(id: string, userId: string): Promise<boolean>;
  
  // Game Sessions
  createGameSession(session: InsertGameSession): Promise<GameSession>;
  getGameSession(id: string): Promise<GameSession | undefined>;
  getAllGameSessions(): Promise<GameSession[]>;
  updateGameSession(id: string, data: Partial<InsertGameSession>): Promise<GameSession | undefined>;
  
  // Game State
  createOrUpdateGameState(state: InsertGameState): Promise<GameState>;
  getGameState(sessionId: string): Promise<GameState | undefined>;
  
  // Chat Messages
  createChatMessage(message: InsertChatMessage): Promise<ChatMessage>;
  getChatMessages(sessionId: string): Promise<ChatMessage[]>;
  
  // Solo Sessions
  createSoloSession(session: InsertSoloSession): Promise<SoloSession>;
  getSoloSession(id: string): Promise<SoloSession | undefined>;
  getSoloSessionsByUserId(userId: string): Promise<SoloSession[]>;
  updateSoloSession(id: string, userId: string, data: Partial<InsertSoloSession>): Promise<SoloSession | undefined>;
  deleteSoloSession(id: string, userId: string): Promise<boolean>;
  
  // Solo Maps
  createSoloMap(map: InsertSoloMap): Promise<SoloMap>;
  getSoloMap(id: string): Promise<SoloMap | undefined>;
  getSoloMapsBySessionId(sessionId: string): Promise<SoloMap[]>;
  updateSoloMap(id: string, data: Partial<InsertSoloMap>): Promise<SoloMap | undefined>;
  
  // Solo Encounters
  createSoloEncounter(encounter: InsertSoloEncounter): Promise<SoloEncounter>;
  getSoloEncounter(id: string): Promise<SoloEncounter | undefined>;
  getSoloEncounters(sessionId: string): Promise<SoloEncounter[]>;
  getEncounterAtPosition(sessionId: string, mapId: string, q: number, r: number): Promise<SoloEncounter | undefined>;
  getActiveEncounterBySessionId(sessionId: string): Promise<SoloEncounter | undefined>;
  updateSoloEncounter(id: string, data: Partial<InsertSoloEncounter>): Promise<SoloEncounter | undefined>;
  
  // Ability Loadouts
  getOrCreateAbilityLoadout(characterId: string): Promise<AbilityLoadout>;
  updateAbilityLoadout(characterId: string, slots: Record<string, any>): Promise<AbilityLoadout | undefined>;
  
  // Solo Logs
  createSoloLog(log: InsertSoloLog): Promise<SoloLog>;
  getSoloLogs(sessionId: string, limit?: number): Promise<SoloLog[]>;
  
  // Spells
  getSpells(options?: { className?: string; level?: number }): Promise<(Spell & { classes: string[] })[]>;
  getSpellBySlug(slug: string): Promise<(Spell & { classes: string[] }) | undefined>;
  
  // Solo Party Members
  createPartyMember(member: InsertSoloPartyMember): Promise<SoloPartyMember>;
  getPartyMember(id: string): Promise<SoloPartyMember | undefined>;
  getPartyMembersBySessionId(sessionId: string): Promise<SoloPartyMember[]>;
  updatePartyMember(id: string, data: Partial<InsertSoloPartyMember>): Promise<SoloPartyMember | undefined>;
  deletePartyMember(id: string): Promise<boolean>;
  countPartyMembersBySessionId(sessionId: string): Promise<number>;
  
  // Quest Board
  getQuestBoard(characterId: string, hourEpoch: number): Promise<QuestBoard | undefined>;
  createQuestBoard(characterId: string, hourEpoch: number, offeredQuests: unknown[]): Promise<QuestBoard>;
  deleteOldQuestBoards(characterId: string, currentHourEpoch: number): Promise<void>;
  
  // Threshold Sessions (Echoing Threshold)
  getOrCreateThresholdSession(characterId: string, characterGold?: number): Promise<ThresholdSession>;
  getThresholdSession(id: string): Promise<ThresholdSession | undefined>;
  getThresholdSessionByCharacterId(characterId: string): Promise<ThresholdSession | undefined>;
  updateThresholdSession(id: string, data: Partial<InsertThresholdSession>): Promise<ThresholdSession | undefined>;
}

export class DatabaseStorage implements IStorage {
  // Users
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }

  async createUser(userData: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(userData).returning();
    return user;
  }

  async updateUserActivity(id: string): Promise<void> {
    await db.update(users).set({ lastActiveAt: new Date() }).where(eq(users.id, id));
  }

  async getOnlineUsers(minutesThreshold: number = 5): Promise<Pick<User, 'id' | 'firstName' | 'email' | 'lastActiveAt'>[]> {
    const threshold = new Date(Date.now() - minutesThreshold * 60 * 1000);
    return db
      .select({
        id: users.id,
        firstName: users.firstName,
        email: users.email,
        lastActiveAt: users.lastActiveAt
      })
      .from(users)
      .where(gte(users.lastActiveAt, threshold));
  }

  // Characters
  async createCharacter(character: InsertCharacter): Promise<Character> {
    const [newCharacter] = await db.insert(characters).values(character).returning();
    return newCharacter;
  }

  async getCharacter(id: string): Promise<Character | undefined> {
    const [character] = await db.select().from(characters).where(eq(characters.id, id));
    return character;
  }

  async getCharactersByUserId(userId: string): Promise<Character[]> {
    return db.select().from(characters).where(eq(characters.userId, userId));
  }

  async countCharactersByUserId(userId: string): Promise<number> {
    const chars = await db.select().from(characters).where(eq(characters.userId, userId));
    return chars.length;
  }

  async updateCharacter(id: string, userId: string, data: Partial<InsertCharacter>): Promise<Character | undefined> {
    const [updated] = await db
      .update(characters)
      .set(data)
      .where(and(eq(characters.id, id), eq(characters.userId, userId)))
      .returning();
    return updated;
  }

  async addExperience(characterId: string, xpAmount: number): Promise<Character | undefined> {
    const character = await this.getCharacter(characterId);
    if (!character) return undefined;
    
    const currentXP = character.experience || 0;
    const newXP = currentXP + xpAmount;
    
    const [updated] = await db
      .update(characters)
      .set({ experience: newXP })
      .where(eq(characters.id, characterId))
      .returning();
    return updated;
  }

  async deleteCharacter(id: string, userId: string): Promise<boolean> {
    const result = await db
      .delete(characters)
      .where(and(eq(characters.id, id), eq(characters.userId, userId)))
      .returning();
    return result.length > 0;
  }

  // Game Sessions
  async createGameSession(session: InsertGameSession): Promise<GameSession> {
    const [newSession] = await db.insert(gameSessions).values(session).returning();
    return newSession;
  }

  async getGameSession(id: string): Promise<GameSession | undefined> {
    const [session] = await db.select().from(gameSessions).where(eq(gameSessions.id, id));
    return session;
  }

  async getAllGameSessions(): Promise<GameSession[]> {
    return db.select().from(gameSessions).orderBy(desc(gameSessions.createdAt));
  }

  async updateGameSession(id: string, data: Partial<InsertGameSession>): Promise<GameSession | undefined> {
    const [updated] = await db
      .update(gameSessions)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(gameSessions.id, id))
      .returning();
    return updated;
  }

  // Game State
  async createOrUpdateGameState(state: InsertGameState): Promise<GameState> {
    const existing = await this.getGameState(state.sessionId);
    
    if (existing) {
      const [updated] = await db
        .update(gameStates)
        .set({ ...state, updatedAt: new Date() })
        .where(eq(gameStates.sessionId, state.sessionId))
        .returning();
      return updated;
    } else {
      const [newState] = await db.insert(gameStates).values(state).returning();
      return newState;
    }
  }

  async getGameState(sessionId: string): Promise<GameState | undefined> {
    const [state] = await db.select().from(gameStates).where(eq(gameStates.sessionId, sessionId));
    return state;
  }

  // Chat Messages
  async createChatMessage(message: InsertChatMessage): Promise<ChatMessage> {
    const [newMessage] = await db.insert(chatMessages).values(message).returning();
    return newMessage;
  }

  async getChatMessages(sessionId: string): Promise<ChatMessage[]> {
    return db.select().from(chatMessages)
      .where(eq(chatMessages.sessionId, sessionId))
      .orderBy(chatMessages.timestamp);
  }

  // Solo Sessions
  async createSoloSession(session: InsertSoloSession): Promise<SoloSession> {
    const [newSession] = await db.insert(soloSessions).values(session).returning();
    return newSession;
  }

  async getSoloSession(id: string): Promise<SoloSession | undefined> {
    const [session] = await db.select().from(soloSessions).where(eq(soloSessions.id, id));
    return session;
  }

  async getSoloSessionsByUserId(userId: string): Promise<SoloSession[]> {
    return db.select().from(soloSessions)
      .where(eq(soloSessions.userId, userId))
      .orderBy(desc(soloSessions.createdAt));
  }

  async updateSoloSession(id: string, userId: string, data: Partial<InsertSoloSession>): Promise<SoloSession | undefined> {
    const [updated] = await db
      .update(soloSessions)
      .set({ ...data, updatedAt: new Date() })
      .where(and(eq(soloSessions.id, id), eq(soloSessions.userId, userId)))
      .returning();
    return updated;
  }

  async deleteSoloSession(id: string, userId: string): Promise<boolean> {
    const result = await db
      .delete(soloSessions)
      .where(and(eq(soloSessions.id, id), eq(soloSessions.userId, userId)))
      .returning();
    return result.length > 0;
  }

  // Solo Maps
  async createSoloMap(map: InsertSoloMap): Promise<SoloMap> {
    const [newMap] = await db.insert(soloMaps).values(map).returning();
    return newMap;
  }

  async getSoloMap(id: string): Promise<SoloMap | undefined> {
    const [map] = await db.select().from(soloMaps).where(eq(soloMaps.id, id));
    return map;
  }

  async getSoloMapsBySessionId(sessionId: string): Promise<SoloMap[]> {
    return db.select().from(soloMaps).where(eq(soloMaps.sessionId, sessionId));
  }

  async updateSoloMap(id: string, data: Partial<InsertSoloMap>): Promise<SoloMap | undefined> {
    const [updated] = await db
      .update(soloMaps)
      .set(data)
      .where(eq(soloMaps.id, id))
      .returning();
    return updated;
  }

  // Solo Encounters
  async createSoloEncounter(encounter: InsertSoloEncounter): Promise<SoloEncounter> {
    const [newEncounter] = await db.insert(soloEncounters).values(encounter).returning();
    return newEncounter;
  }

  async getSoloEncounter(id: string): Promise<SoloEncounter | undefined> {
    const [encounter] = await db.select().from(soloEncounters).where(eq(soloEncounters.id, id));
    return encounter;
  }

  async getSoloEncounters(sessionId: string): Promise<SoloEncounter[]> {
    return db.select().from(soloEncounters)
      .where(eq(soloEncounters.sessionId, sessionId))
      .orderBy(desc(soloEncounters.createdAt));
  }

  async getEncounterAtPosition(sessionId: string, mapId: string, q: number, r: number): Promise<SoloEncounter | undefined> {
    // Find any completed or active encounter at this exact spawn position
    // This uses a direct database query for efficiency and avoids pagination issues
    const allEncounters = await db.select().from(soloEncounters)
      .where(and(
        eq(soloEncounters.sessionId, sessionId),
        eq(soloEncounters.mapId, mapId)
      ));
    
    // Filter by spawn position (stored as JSONB, need to check in JS)
    // Prioritize completed/victory_pending status, then active/pending
    const matchingEncounters = allEncounters.filter(e => {
      const spawnPos = e.spawnPosition as { q: number; r: number } | null;
      return spawnPos && spawnPos.q === q && spawnPos.r === r;
    });
    
    // Return completed encounter if any exists (prevents respawn)
    const completedEncounter = matchingEncounters.find(e => 
      e.status === 'completed' || e.status === 'victory_pending'
    );
    if (completedEncounter) return completedEncounter;
    
    // Return active/pending encounter if any (allows resume)
    const activeEncounter = matchingEncounters.find(e => 
      e.status === 'active' || e.status === 'pending'
    );
    if (activeEncounter) return activeEncounter;
    
    // No encounter at this position (or only fled ones)
    return undefined;
  }

  async getActiveEncounterBySessionId(sessionId: string): Promise<SoloEncounter | undefined> {
    const [encounter] = await db.select().from(soloEncounters)
      .where(and(
        eq(soloEncounters.sessionId, sessionId), 
        or(
          eq(soloEncounters.status, 'active'), 
          eq(soloEncounters.status, 'pending'),
          eq(soloEncounters.status, 'victory_pending')
        )
      ))
      .orderBy(desc(soloEncounters.createdAt))
      .limit(1);
    return encounter;
  }

  async updateSoloEncounter(id: string, data: Partial<InsertSoloEncounter>): Promise<SoloEncounter | undefined> {
    const [updated] = await db
      .update(soloEncounters)
      .set(data)
      .where(eq(soloEncounters.id, id))
      .returning();
    return updated;
  }

  // Ability Loadouts
  async getOrCreateAbilityLoadout(characterId: string): Promise<AbilityLoadout> {
    const [existing] = await db.select().from(abilityLoadouts)
      .where(eq(abilityLoadouts.characterId, characterId));
    
    if (existing) return existing;
    
    const [newLoadout] = await db.insert(abilityLoadouts)
      .values({ characterId, slots: {} })
      .returning();
    return newLoadout;
  }

  async updateAbilityLoadout(characterId: string, slots: Record<string, any>): Promise<AbilityLoadout | undefined> {
    const [updated] = await db
      .update(abilityLoadouts)
      .set({ slots, updatedAt: new Date() })
      .where(eq(abilityLoadouts.characterId, characterId))
      .returning();
    return updated;
  }

  // Solo Logs
  async createSoloLog(log: InsertSoloLog): Promise<SoloLog> {
    const [newLog] = await db.insert(soloLogs).values(log).returning();
    return newLog;
  }

  async getSoloLogs(sessionId: string, limit: number = 50): Promise<SoloLog[]> {
    return db.select().from(soloLogs)
      .where(eq(soloLogs.sessionId, sessionId))
      .orderBy(desc(soloLogs.timestamp))
      .limit(limit);
  }

  // Spells
  async getSpells(options?: { className?: string; level?: number }): Promise<(Spell & { classes: string[] })[]> {
    let spellList: Spell[];
    
    if (options?.className) {
      const spellIdsForClass = await db
        .select({ spellId: spellClasses.spellId })
        .from(spellClasses)
        .where(eq(spellClasses.className, options.className.toLowerCase()));
      
      const ids = spellIdsForClass.map(s => s.spellId);
      if (ids.length === 0) return [];
      
      if (options.level !== undefined) {
        spellList = await db.select().from(spells)
          .where(and(
            eq(spells.level, options.level),
            or(...ids.map(id => eq(spells.id, id)))
          ))
          .orderBy(spells.level, spells.name);
      } else {
        spellList = await db.select().from(spells)
          .where(or(...ids.map(id => eq(spells.id, id))))
          .orderBy(spells.level, spells.name);
      }
    } else if (options?.level !== undefined) {
      spellList = await db.select().from(spells)
        .where(eq(spells.level, options.level))
        .orderBy(spells.name);
    } else {
      spellList = await db.select().from(spells)
        .orderBy(spells.level, spells.name);
    }
    
    const allClasses = await db.select().from(spellClasses);
    const classMap = new Map<string, string[]>();
    for (const sc of allClasses) {
      if (!classMap.has(sc.spellId)) {
        classMap.set(sc.spellId, []);
      }
      classMap.get(sc.spellId)!.push(sc.className);
    }
    
    return spellList.map(spell => ({
      ...spell,
      classes: classMap.get(spell.id) || []
    }));
  }

  async getSpellBySlug(slug: string): Promise<(Spell & { classes: string[] }) | undefined> {
    const [spell] = await db.select().from(spells).where(eq(spells.slug, slug));
    if (!spell) return undefined;
    
    const classes = await db.select({ className: spellClasses.className })
      .from(spellClasses)
      .where(eq(spellClasses.spellId, spell.id));
    
    return {
      ...spell,
      classes: classes.map(c => c.className)
    };
  }

  async getSpellsByNames(names: string[]): Promise<Spell[]> {
    if (!names || names.length === 0) return [];
    
    const spellList = await db.select().from(spells)
      .where(or(...names.map(name => eq(spells.name, name))));
    
    return spellList;
  }

  async getSpellsByNamesWithClasses(names: string[]): Promise<(Spell & { classes: string[] })[]> {
    if (!names || names.length === 0) return [];
    
    const spellList = await db.select().from(spells)
      .where(or(...names.map(name => eq(spells.name, name))));
    
    if (spellList.length === 0) return [];
    
    // Get all class associations for these spells
    const spellIds = spellList.map(s => s.id);
    const classAssociations = await db.select()
      .from(spellClasses)
      .where(or(...spellIds.map(id => eq(spellClasses.spellId, id))));
    
    // Build class map
    const classMap = new Map<string, string[]>();
    for (const sc of classAssociations) {
      if (!classMap.has(sc.spellId)) {
        classMap.set(sc.spellId, []);
      }
      classMap.get(sc.spellId)!.push(sc.className);
    }
    
    return spellList.map(spell => ({
      ...spell,
      classes: classMap.get(spell.id) || []
    }));
  }

  // Solo Party Members
  async createPartyMember(member: InsertSoloPartyMember): Promise<SoloPartyMember> {
    const [newMember] = await db.insert(soloPartyMembers).values(member).returning();
    return newMember;
  }

  async getPartyMember(id: string): Promise<SoloPartyMember | undefined> {
    const [member] = await db.select().from(soloPartyMembers).where(eq(soloPartyMembers.id, id));
    return member;
  }

  async getPartyMembersBySessionId(sessionId: string): Promise<SoloPartyMember[]> {
    return db.select().from(soloPartyMembers)
      .where(eq(soloPartyMembers.sessionId, sessionId))
      .orderBy(soloPartyMembers.createdAt);
  }

  async updatePartyMember(id: string, data: Partial<InsertSoloPartyMember>): Promise<SoloPartyMember | undefined> {
    const [updated] = await db
      .update(soloPartyMembers)
      .set(data)
      .where(eq(soloPartyMembers.id, id))
      .returning();
    return updated;
  }

  async deletePartyMember(id: string): Promise<boolean> {
    const result = await db
      .delete(soloPartyMembers)
      .where(eq(soloPartyMembers.id, id))
      .returning();
    return result.length > 0;
  }

  async countPartyMembersBySessionId(sessionId: string): Promise<number> {
    const members = await db.select().from(soloPartyMembers)
      .where(eq(soloPartyMembers.sessionId, sessionId));
    return members.length;
  }

  // Quest Board
  async getQuestBoard(characterId: string, hourEpoch: number): Promise<QuestBoard | undefined> {
    const [board] = await db.select().from(questBoard)
      .where(and(
        eq(questBoard.characterId, characterId),
        eq(questBoard.hourEpoch, hourEpoch)
      ));
    return board;
  }

  async createQuestBoard(characterId: string, hourEpoch: number, offeredQuests: unknown[]): Promise<QuestBoard> {
    const [newBoard] = await db.insert(questBoard).values({
      characterId,
      hourEpoch,
      offeredQuests
    }).returning();
    return newBoard;
  }

  async deleteOldQuestBoards(characterId: string, currentHourEpoch: number): Promise<void> {
    await db.delete(questBoard).where(
      and(
        eq(questBoard.characterId, characterId),
        ne(questBoard.hourEpoch, currentHourEpoch)
      )
    );
  }
  
  // Threshold Sessions (Echoing Threshold)
  async getOrCreateThresholdSession(characterId: string, characterGold?: number): Promise<ThresholdSession> {
    const existing = await this.getThresholdSessionByCharacterId(characterId);
    if (existing) {
      // Sync gold with character's current inventory gold if provided and higher
      if (characterGold !== undefined && characterGold > existing.gold) {
        const [updated] = await db.update(thresholdSessions)
          .set({ gold: characterGold })
          .where(eq(thresholdSessions.id, existing.id))
          .returning();
        return updated;
      }
      return existing;
    }
    
    const [newSession] = await db.insert(thresholdSessions).values({
      characterId,
      bossesSlain: [],
      questProgress: {},
      gold: characterGold ?? 100,
      innBuffs: [],
      purchasedItems: [],
      completedQuests: [],
    }).returning();
    return newSession;
  }
  
  async getThresholdSession(id: string): Promise<ThresholdSession | undefined> {
    const [session] = await db.select().from(thresholdSessions)
      .where(eq(thresholdSessions.id, id));
    return session;
  }
  
  async getThresholdSessionByCharacterId(characterId: string): Promise<ThresholdSession | undefined> {
    const [session] = await db.select().from(thresholdSessions)
      .where(eq(thresholdSessions.characterId, characterId));
    return session;
  }
  
  async updateThresholdSession(id: string, data: Partial<InsertThresholdSession>): Promise<ThresholdSession | undefined> {
    const [updated] = await db
      .update(thresholdSessions)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(thresholdSessions.id, id))
      .returning();
    return updated;
  }
}

export const storage = new DatabaseStorage();
export { db };
