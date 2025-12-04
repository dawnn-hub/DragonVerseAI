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
  users,
  characters,
  gameSessions,
  gameStates,
  chatMessages
} from "@shared/schema";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { eq, desc, and, gte } from "drizzle-orm";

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
}

export const storage = new DatabaseStorage();
