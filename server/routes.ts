import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { 
  insertCharacterSchema, 
  insertGameSessionSchema,
  insertGameStateSchema,
  insertChatMessageSchema 
} from "@shared/schema";
import { ZodError } from "zod";
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // Character Routes
  app.post("/api/characters", async (req, res) => {
    try {
      const validatedData = insertCharacterSchema.parse(req.body);
      const character = await storage.createCharacter(validatedData);
      res.json(character);
    } catch (error) {
      if (error instanceof ZodError) {
        res.status(400).json({ error: error.errors });
      } else {
        res.status(500).json({ error: "Failed to create character" });
      }
    }
  });

  app.get("/api/characters", async (req, res) => {
    try {
      const characters = await storage.getAllCharacters();
      res.json(characters);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch characters" });
    }
  });

  app.get("/api/characters/:id", async (req, res) => {
    try {
      const character = await storage.getCharacter(req.params.id);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      res.json(character);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch character" });
    }
  });

  // Game Session Routes
  app.post("/api/sessions", async (req, res) => {
    try {
      const validatedData = insertGameSessionSchema.parse(req.body);
      const session = await storage.createGameSession(validatedData);
      res.json(session);
    } catch (error) {
      if (error instanceof ZodError) {
        res.status(400).json({ error: error.errors });
      } else {
        res.status(500).json({ error: "Failed to create session" });
      }
    }
  });

  app.get("/api/sessions", async (req, res) => {
    try {
      const sessions = await storage.getAllGameSessions();
      res.json(sessions);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch sessions" });
    }
  });

  app.get("/api/sessions/:id", async (req, res) => {
    try {
      const session = await storage.getGameSession(req.params.id);
      if (!session) {
        res.status(404).json({ error: "Session not found" });
        return;
      }
      res.json(session);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch session" });
    }
  });

  // Game State Routes
  app.post("/api/game-state", async (req, res) => {
    try {
      const validatedData = insertGameStateSchema.parse(req.body);
      const state = await storage.createOrUpdateGameState(validatedData);
      res.json(state);
    } catch (error) {
      if (error instanceof ZodError) {
        res.status(400).json({ error: error.errors });
      } else {
        res.status(500).json({ error: "Failed to update game state" });
      }
    }
  });

  app.get("/api/game-state/:sessionId", async (req, res) => {
    try {
      const state = await storage.getGameState(req.params.sessionId);
      if (!state) {
        res.status(404).json({ error: "Game state not found" });
        return;
      }
      res.json(state);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch game state" });
    }
  });

  // Chat Message Routes
  app.post("/api/chat", async (req, res) => {
    try {
      const validatedData = insertChatMessageSchema.parse(req.body);
      const message = await storage.createChatMessage(validatedData);
      res.json(message);
    } catch (error) {
      if (error instanceof ZodError) {
        res.status(400).json({ error: error.errors });
      } else {
        res.status(500).json({ error: "Failed to save message" });
      }
    }
  });

  app.get("/api/chat/:sessionId", async (req, res) => {
    try {
      const messages = await storage.getChatMessages(req.params.sessionId);
      res.json(messages);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch messages" });
    }
  });

  // AI DM Response Route
  app.post("/api/ai/dm-response", async (req, res) => {
    try {
      const { message, sessionId, context } = req.body;
      
      const chatHistory = await storage.getChatMessages(sessionId);
      const recentHistory = chatHistory.slice(-10);
      
      const systemPrompt = `You are a Dungeon Master for a Dungeons & Dragons 5th Edition game. 
You are creative, engaging, and follow the D&D 5e rules. You narrate the story, control NPCs and monsters, 
describe environments vividly, and respond to player actions. Keep responses concise but atmospheric.
${context ? `Current game context: ${context}` : ''}`;

      const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
        { role: "system", content: systemPrompt },
        ...recentHistory.map(msg => ({
          role: msg.sender === 'ai' ? 'assistant' as const : 'user' as const,
          content: msg.text
        })),
        { role: "user", content: message }
      ];

      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages,
        temperature: 0.8,
        max_tokens: 300,
      });

      const aiResponse = completion.choices[0]?.message?.content || "The DM ponders silently...";
      
      await storage.createChatMessage({
        sessionId,
        sender: "ai",
        text: aiResponse,
      });

      res.json({ response: aiResponse });
    } catch (error) {
      console.error("AI Error:", error);
      res.status(500).json({ error: "Failed to get AI response" });
    }
  });

  return httpServer;
}
