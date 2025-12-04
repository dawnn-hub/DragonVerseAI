import type { Express } from "express";
import { createServer, type Server } from "http";
import fs from "fs";
import path from "path";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./auth";
import { 
  insertCharacterSchema, 
  insertGameSessionSchema,
  insertGameStateSchema,
  insertChatMessageSchema 
} from "@shared/schema";
import { ZodError } from "zod";
import OpenAI from "openai";
import {
  getSpells,
  getSpellByName,
  getMonsters,
  getMonsterByName,
  getClasses,
  getClassByName,
  getRaces,
  getRaceByName,
  getEquipment,
  getMagicItems,
  getConditions,
  getRelevantRulesContext,
  formatSpellForAI,
  formatMonsterForAI,
  getAllRacesDetailed,
  getRaceDetailed,
  getAllClassesDetailed,
  getClassDetailed,
  getAllBackgrounds,
  getBackgroundDetailed
} from "./dndApi";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

const MAX_CHARACTERS_PER_USER = 5;

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // Setup custom authentication
  await setupAuth(app);

  // Online Users Route (Public - shows who's currently online)
  app.get("/api/users/online", async (req, res) => {
    try {
      const onlineUsers = await storage.getOnlineUsers(5); // Last 5 minutes
      res.json(onlineUsers);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch online users" });
    }
  });

  // Middleware to update user activity on authenticated requests
  app.use(async (req: any, res, next) => {
    if (req.session?.userId) {
      storage.updateUserActivity(req.session.userId).catch(() => {});
    }
    next();
  });

  // Character Routes (Protected - users can only access their own characters)
  app.post("/api/characters", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      
      // Check character limit
      const currentCount = await storage.countCharactersByUserId(userId);
      if (currentCount >= MAX_CHARACTERS_PER_USER) {
        res.status(400).json({ 
          error: `You can only have ${MAX_CHARACTERS_PER_USER} characters. Please delete one to create a new character.` 
        });
        return;
      }
      
      const validatedData = insertCharacterSchema.parse({
        ...req.body,
        userId
      });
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

  app.get("/api/characters", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const characters = await storage.getCharactersByUserId(userId);
      res.json(characters);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch characters" });
    }
  });

  app.get("/api/characters/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const character = await storage.getCharacter(req.params.id);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      // Verify ownership
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      res.json(character);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch character" });
    }
  });

  app.delete("/api/characters/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const deleted = await storage.deleteCharacter(req.params.id, userId);
      if (!deleted) {
        res.status(404).json({ error: "Character not found or access denied" });
        return;
      }
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete character" });
    }
  });

  app.post("/api/characters/:id/generate-portrait", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const character = await storage.getCharacter(req.params.id);
      
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      // Build detailed prompt from character info
      const raceInfo = character.subrace ? `${character.subrace} ${character.race}` : character.race;
      const classInfo = character.subclass ? `${character.class} (${character.subclass})` : character.class;
      
      const prompt = `Fantasy character portrait for D&D 5e: A heroic ${raceInfo} ${classInfo} named ${character.name}. High fantasy art style, detailed face with expressive features, dramatic cinematic lighting, epic heroic pose, medieval fantasy setting with rich atmosphere. Professional digital illustration suitable for a tabletop RPG character portrait. Portrait orientation, upper body focus, painterly style.`;

      // Using gpt-image-1 model with Replit's AI Integrations
      // the newest OpenAI image model is "gpt-image-1". do not change this unless explicitly requested by the user
      const response = await openai.images.generate({
        model: "gpt-image-1",
        prompt,
        size: "1024x1024",
      });

      const base64Image = response.data?.[0]?.b64_json;
      
      if (!base64Image) {
        res.status(500).json({ error: "Failed to generate portrait" });
        return;
      }

      // Save image to file system
      const portraitsDir = path.join(process.cwd(), "attached_assets", "portraits");
      if (!fs.existsSync(portraitsDir)) {
        fs.mkdirSync(portraitsDir, { recursive: true });
      }

      const filename = `portrait_${character.id}_${Date.now()}.png`;
      const filepath = path.join(portraitsDir, filename);
      
      // Write base64 image to file
      const imageBuffer = Buffer.from(base64Image, "base64");
      fs.writeFileSync(filepath, imageBuffer);

      // Store relative URL for serving
      const imageUrl = `/assets/portraits/${filename}`;

      const updated = await storage.updateCharacter(req.params.id, userId, { portraitUrl: imageUrl });
      res.json({ portraitUrl: imageUrl, character: updated });
    } catch (error) {
      console.error("Portrait generation error:", error);
      res.status(500).json({ error: "Failed to generate portrait" });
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

  // D&D 5e API Routes (Compendium)
  app.get("/api/dnd/spells", async (req, res) => {
    try {
      const search = req.query.search as string | undefined;
      const limit = parseInt(req.query.limit as string) || 50;
      const spells = await getSpells(search, limit);
      res.json(spells);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch spells" });
    }
  });

  app.get("/api/dnd/spells/:name", async (req, res) => {
    try {
      const spell = await getSpellByName(req.params.name);
      if (!spell) {
        res.status(404).json({ error: "Spell not found" });
        return;
      }
      res.json(spell);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch spell" });
    }
  });

  app.get("/api/dnd/monsters", async (req, res) => {
    try {
      const search = req.query.search as string | undefined;
      const limit = parseInt(req.query.limit as string) || 50;
      const monsters = await getMonsters(search, limit);
      res.json(monsters);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch monsters" });
    }
  });

  app.get("/api/dnd/monsters/:name", async (req, res) => {
    try {
      const monster = await getMonsterByName(req.params.name);
      if (!monster) {
        res.status(404).json({ error: "Monster not found" });
        return;
      }
      res.json(monster);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch monster" });
    }
  });

  app.get("/api/dnd/classes", async (req, res) => {
    try {
      const classes = await getAllClassesDetailed();
      res.json(classes);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch classes" });
    }
  });

  app.get("/api/dnd/classes/:name", async (req, res) => {
    try {
      const dndClass = await getClassDetailed(req.params.name);
      if (!dndClass) {
        res.status(404).json({ error: "Class not found" });
        return;
      }
      res.json(dndClass);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch class" });
    }
  });

  app.get("/api/dnd/races", async (req, res) => {
    try {
      const detailed = req.query.detailed === 'true';
      const races = detailed ? await getAllRacesDetailed() : await getRaces();
      res.json(races);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch races" });
    }
  });

  app.get("/api/dnd/races/:name", async (req, res) => {
    try {
      const detailed = req.query.detailed === 'true';
      const race = detailed ? await getRaceDetailed(req.params.name) : await getRaceByName(req.params.name);
      if (!race) {
        res.status(404).json({ error: "Race not found" });
        return;
      }
      res.json(race);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch race" });
    }
  });

  app.get("/api/dnd/backgrounds", async (req, res) => {
    try {
      const backgrounds = await getAllBackgrounds();
      res.json(backgrounds);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch backgrounds" });
    }
  });

  app.get("/api/dnd/backgrounds/:slug", async (req, res) => {
    try {
      const background = await getBackgroundDetailed(req.params.slug);
      if (!background) {
        res.status(404).json({ error: "Background not found" });
        return;
      }
      res.json(background);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch background" });
    }
  });

  app.get("/api/dnd/equipment", async (req, res) => {
    try {
      const search = req.query.search as string | undefined;
      const limit = parseInt(req.query.limit as string) || 50;
      const equipment = await getEquipment(search, limit);
      res.json(equipment);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch equipment" });
    }
  });

  app.get("/api/dnd/magic-items", async (req, res) => {
    try {
      const search = req.query.search as string | undefined;
      const limit = parseInt(req.query.limit as string) || 50;
      const items = await getMagicItems(search, limit);
      res.json(items);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch magic items" });
    }
  });

  app.get("/api/dnd/conditions", async (req, res) => {
    try {
      const conditions = await getConditions();
      res.json(conditions);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch conditions" });
    }
  });

  // AI DM Response Route - Enhanced with D&D 5e Rules
  app.post("/api/ai/dm-response", async (req, res) => {
    try {
      const { message, sessionId, context } = req.body;
      
      const chatHistory = await storage.getChatMessages(sessionId);
      const recentHistory = chatHistory.slice(-10);
      
      const rulesContext = await getRelevantRulesContext(message);
      
      const systemPrompt = `You are a Dungeon Master for a Dungeons & Dragons 5th Edition game. 
You are creative, engaging, and strictly follow the D&D 5e rules from the SRD (System Reference Document).
You narrate the story, control NPCs and monsters, describe environments vividly, and respond to player actions.
Keep responses concise but atmospheric.

IMPORTANT D&D 5e Rules to follow:
- Combat uses the standard action economy: Action, Bonus Action, Reaction, Movement
- Attacks require attack rolls (d20 + modifiers) vs AC
- Spells require proper components, casting times, and spell slots
- Skill checks use ability modifiers + proficiency when applicable
- Death saves at 0 HP: 3 successes = stable, 3 failures = death
- Advantage/Disadvantage: roll 2d20, take higher/lower

When players attempt actions, describe the outcome based on D&D 5e rules.
If a spell or ability is mentioned, apply its actual effects from the rules.

${context ? `Current game context: ${context}` : ''}
${rulesContext ? `\n[RELEVANT D&D 5e RULES]${rulesContext}` : ''}`;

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
        max_tokens: 400,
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
