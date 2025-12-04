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
  insertChatMessageSchema,
  insertSoloSessionSchema,
  insertSoloMapSchema,
  insertSoloEncounterSchema,
  insertSoloLogSchema,
  type HexCell,
  type MonsterInstance,
  type InitiativeEntry,
  type DiceRoll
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

// Helper function to roll dice
function rollDice(count: number, sides: number): number {
  let total = 0;
  for (let i = 0; i < count; i++) {
    total += Math.floor(Math.random() * sides) + 1;
  }
  return total;
}

// Helper function to generate a hex map procedurally
function generateHexMap(width: number, height: number, theme: string): HexCell[] {
  const cells: HexCell[] = [];
  
  const terrainWeights: Record<string, Record<string, number>> = {
    dungeon: { floor: 70, wall: 25, door: 3, chest: 2 },
    cave: { floor: 65, wall: 30, water: 3, chest: 2 },
    forest: { floor: 80, wall: 15, water: 3, chest: 2 },
    ruins: { floor: 60, wall: 30, door: 5, chest: 3, stairs: 2 },
    castle: { floor: 65, wall: 25, door: 7, chest: 2, stairs: 1 },
    crypt: { floor: 55, wall: 35, door: 5, chest: 3, stairs: 2 }
  };
  
  const weights = terrainWeights[theme] || terrainWeights.dungeon;
  
  for (let r = 0; r < height; r++) {
    for (let q = 0; q < width; q++) {
      // Create border walls
      const isBorder = q === 0 || q === width - 1 || r === 0 || r === height - 1;
      
      if (isBorder) {
        cells.push({
          q, r,
          terrain: 'wall',
          walkable: false
        });
        continue;
      }
      
      // Weighted random terrain selection
      const roll = Math.random() * 100;
      let cumulative = 0;
      let selectedTerrain: HexCell['terrain'] = 'floor';
      
      for (const [terrain, weight] of Object.entries(weights)) {
        cumulative += weight;
        if (roll < cumulative) {
          selectedTerrain = terrain as HexCell['terrain'];
          break;
        }
      }
      
      // Determine walkability
      const walkable = !['wall', 'water', 'lava', 'pit'].includes(selectedTerrain);
      
      // Add contents for special tiles
      let contents: string | undefined;
      if (selectedTerrain === 'chest') {
        contents = 'treasure';
        selectedTerrain = 'floor'; // Chest is on a floor tile
      } else if (Math.random() < 0.05 && walkable) {
        contents = 'monster_spawn';
      }
      
      cells.push({
        q, r,
        terrain: selectedTerrain,
        walkable,
        contents
      });
    }
  }
  
  // Ensure starting area is walkable
  const startCells = cells.filter(c => c.q >= 1 && c.q <= 3 && c.r >= 1 && c.r <= 3);
  startCells.forEach(c => {
    c.terrain = 'floor';
    c.walkable = true;
    c.contents = undefined;
  });
  
  return cells;
}

// Helper function to check for encounters when moving to a tile
async function checkForEncounter(
  sessionId: string, 
  mapId: string, 
  hex: HexCell, 
  userId: string
): Promise<any> {
  if (hex.contents === 'monster_spawn') {
    // Create an encounter
    const encounter = await storage.createSoloEncounter({
      sessionId,
      mapId,
      status: 'pending',
      name: 'Random Encounter',
      description: 'Enemies appear!',
      monsters: [],
      initiativeOrder: [],
      currentTurnIndex: 0,
      round: 1,
      loot: [],
      experienceReward: 50
    });
    
    await storage.createSoloLog({
      sessionId,
      type: 'encounter',
      actor: 'system',
      payload: { encounterId: encounter.id, message: 'Combat begins!' }
    });
    
    return encounter;
  }
  
  if (hex.contents === 'treasure') {
    await storage.createSoloLog({
      sessionId,
      type: 'discovery',
      actor: 'player',
      payload: { type: 'treasure', message: 'You found a treasure chest!' }
    });
    
    return { type: 'treasure', gold: rollDice(4, 10) * 10 };
  }
  
  return null;
}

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

  // ========================================
  // SOLO PLAY ROUTES
  // ========================================

  // Create new solo session with AI-generated campaign
  app.post("/api/solo-sessions", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { characterId } = req.body;

      if (!characterId) {
        res.status(400).json({ error: "Character ID is required" });
        return;
      }

      // Verify character ownership
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        res.status(403).json({ error: "Character not found or access denied" });
        return;
      }

      // Generate campaign using AI
      const raceInfo = character.subrace ? `${character.subrace} ${character.race}` : character.race;
      const classInfo = character.subclass ? `${character.class} (${character.subclass})` : character.class;

      const campaignPrompt = `Generate a one-shot D&D 5e adventure for a level ${character.level} ${raceInfo} ${classInfo} named ${character.name}.

Return a JSON object with:
{
  "campaignName": "Adventure title (evocative fantasy name)",
  "campaignDescription": "2-3 sentence hook that sets up the adventure",
  "startingLocation": "Name and brief description of starting area",
  "mainObjective": "Clear goal for the adventure",
  "mapTheme": "dungeon/cave/forest/ruins/castle/crypt"
}

Make it appropriate for the character's level and class. Be creative and atmospheric.`;

      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: "You are a creative D&D adventure designer. Always respond with valid JSON only, no markdown." },
          { role: "user", content: campaignPrompt }
        ],
        temperature: 0.9,
        max_tokens: 500,
      });

      let campaignData;
      try {
        const responseText = completion.choices[0]?.message?.content || "{}";
        campaignData = JSON.parse(responseText.replace(/```json\n?|\n?```/g, ''));
      } catch {
        campaignData = {
          campaignName: "The Forgotten Depths",
          campaignDescription: "Ancient evil stirs beneath the ruins. A call for help reaches your ears.",
          startingLocation: "The village tavern, where rumors of treasure and danger await",
          mainObjective: "Explore the ruins and defeat the darkness within",
          mapTheme: "dungeon"
        };
      }

      // Calculate character HP
      const conMod = Math.floor((character.con - 10) / 2);
      const hitDice: Record<string, number> = {
        barbarian: 12, fighter: 10, paladin: 10, ranger: 10,
        bard: 8, cleric: 8, druid: 8, monk: 8, rogue: 8, warlock: 8,
        sorcerer: 6, wizard: 6
      };
      const hitDie = hitDice[character.class.toLowerCase()] || 8;
      const maxHp = hitDie + conMod + ((character.level - 1) * (Math.ceil(hitDie / 2) + 1 + conMod));

      // Create the solo session
      const session = await storage.createSoloSession({
        userId,
        characterId,
        status: "active",
        campaignName: campaignData.campaignName,
        campaignDescription: campaignData.campaignDescription,
        currentHp: maxHp,
        maxHp: maxHp,
        tempHp: 0,
        spellSlots: {},
        conditions: [],
        narrativeState: {
          mainObjective: campaignData.mainObjective,
          startingLocation: campaignData.startingLocation,
          mapTheme: campaignData.mapTheme,
          storyProgress: []
        }
      });

      // Generate the starting map
      const mapLayout = generateHexMap(15, 12, campaignData.mapTheme || 'dungeon');
      
      const map = await storage.createSoloMap({
        sessionId: session.id,
        name: campaignData.startingLocation || "Starting Area",
        description: campaignData.campaignDescription,
        width: 15,
        height: 12,
        layout: mapLayout,
        fogState: [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 0, r: 1 }, { q: 1, r: 1 }], // Reveal starting area
        playerPosition: { q: 1, r: 1 },
        exits: []
      });

      // Update session with map ID
      await storage.updateSoloSession(session.id, userId, { currentMapId: map.id });

      // Create initial log entry
      await storage.createSoloLog({
        sessionId: session.id,
        type: "narrative",
        actor: "DM",
        payload: {
          message: `Welcome to "${campaignData.campaignName}". ${campaignData.campaignDescription}`
        }
      });

      res.json({ session: { ...session, currentMapId: map.id }, map, character });
    } catch (error) {
      console.error("Solo session creation error:", error);
      res.status(500).json({ error: "Failed to create solo session" });
    }
  });

  // Get user's solo sessions
  app.get("/api/solo-sessions", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const sessions = await storage.getSoloSessionsByUserId(userId);
      res.json(sessions);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch solo sessions" });
    }
  });

  // Get specific solo session with full state
  app.get("/api/solo-sessions/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const session = await storage.getSoloSession(req.params.id);
      
      if (!session) {
        res.status(404).json({ error: "Session not found" });
        return;
      }
      
      if (session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      // Get associated data
      const character = await storage.getCharacter(session.characterId);
      const maps = await storage.getSoloMapsBySessionId(session.id);
      const currentMap = session.currentMapId ? await storage.getSoloMap(session.currentMapId) : maps[0];
      const activeEncounter = await storage.getActiveEncounterBySessionId(session.id);
      const recentLogs = await storage.getSoloLogs(session.id, 20);
      const loadout = await storage.getOrCreateAbilityLoadout(session.characterId);

      res.json({
        session,
        character,
        currentMap,
        activeEncounter,
        recentLogs,
        loadout
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch solo session" });
    }
  });

  // Update solo session (HP, conditions, etc.)
  app.patch("/api/solo-sessions/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const updated = await storage.updateSoloSession(req.params.id, userId, req.body);
      
      if (!updated) {
        res.status(404).json({ error: "Session not found or access denied" });
        return;
      }

      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: "Failed to update session" });
    }
  });

  // Delete solo session
  app.delete("/api/solo-sessions/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const deleted = await storage.deleteSoloSession(req.params.id, userId);
      
      if (!deleted) {
        res.status(404).json({ error: "Session not found or access denied" });
        return;
      }

      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete session" });
    }
  });

  // Move player on map and update fog of war
  app.post("/api/solo-sessions/:id/move", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { q, r } = req.body;
      
      const session = await storage.getSoloSession(req.params.id);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      if (!session.currentMapId) {
        res.status(400).json({ error: "No active map" });
        return;
      }

      const map = await storage.getSoloMap(session.currentMapId);
      if (!map) {
        res.status(404).json({ error: "Map not found" });
        return;
      }

      // Check if hex is walkable
      const layout = map.layout as HexCell[];
      const targetHex = layout.find((h: HexCell) => h.q === q && h.r === r);
      if (!targetHex || !targetHex.walkable) {
        res.status(400).json({ error: "Cannot move to that location" });
        return;
      }

      // Update player position
      const newFogState = [...(map.fogState as Array<{q: number, r: number}>)];
      
      // Reveal adjacent hexes (vision radius of 2)
      for (let dq = -2; dq <= 2; dq++) {
        for (let dr = -2; dr <= 2; dr++) {
          if (Math.abs(dq) + Math.abs(dr) <= 3) {
            const newQ = q + dq;
            const newR = r + dr;
            if (!newFogState.find(f => f.q === newQ && f.r === newR)) {
              newFogState.push({ q: newQ, r: newR });
            }
          }
        }
      }

      await storage.updateSoloMap(map.id, {
        playerPosition: { q, r },
        fogState: newFogState
      });

      // Log movement
      await storage.createSoloLog({
        sessionId: session.id,
        type: "movement",
        actor: "player",
        payload: { from: map.playerPosition, to: { q, r } }
      });

      // Check for encounters or special tiles
      let encounterTriggered = null;
      if (targetHex.contents) {
        // Handle special contents (chest, trap, monster spawn)
        encounterTriggered = await checkForEncounter(session.id, map.id, targetHex, userId);
      }

      const updatedMap = await storage.getSoloMap(map.id);
      res.json({ map: updatedMap, encounterTriggered });
    } catch (error) {
      console.error("Movement error:", error);
      res.status(500).json({ error: "Failed to process movement" });
    }
  });

  // Use ability (triggers combat actions, dice rolls)
  app.post("/api/solo-sessions/:id/ability", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { abilityId, abilityType, targetId, targetPosition } = req.body;

      const session = await storage.getSoloSession(req.params.id);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      // Roll dice based on ability type
      const rolls: DiceRoll[] = [];
      let resultMessage = "";

      // Attack roll
      const attackRoll = rollDice(1, 20);
      const strMod = Math.floor((character.str - 10) / 2);
      const dexMod = Math.floor((character.dex - 10) / 2);
      const profBonus = Math.ceil(character.level / 4) + 1;
      
      const attackMod = abilityType === 'ranged' ? dexMod + profBonus : strMod + profBonus;
      const attackTotal = attackRoll + attackMod;
      
      const isCrit = attackRoll === 20;
      const isCritMiss = attackRoll === 1;

      rolls.push({
        dice: "1d20",
        rolls: [attackRoll],
        modifier: attackMod,
        total: attackTotal,
        type: "attack",
        criticalHit: isCrit,
        criticalMiss: isCritMiss
      });

      // If hit (assume AC 13 for now), roll damage
      if (attackTotal >= 13 && !isCritMiss) {
        const damageDice = isCrit ? 2 : 1;
        const damageRolls = Array.from({ length: damageDice }, () => rollDice(1, 8));
        const damageTotal = damageRolls.reduce((a, b) => a + b, 0) + strMod;

        rolls.push({
          dice: isCrit ? "2d8" : "1d8",
          rolls: damageRolls,
          modifier: strMod,
          total: damageTotal,
          type: "damage",
          criticalHit: isCrit
        });

        resultMessage = isCrit 
          ? `Critical Hit! ${character.name} deals ${damageTotal} damage!`
          : `Hit! ${character.name} deals ${damageTotal} damage.`;
      } else {
        resultMessage = isCritMiss 
          ? "Critical Miss! The attack goes wildly astray."
          : `Miss. The attack fails to connect.`;
      }

      // Log the action
      await storage.createSoloLog({
        sessionId: session.id,
        type: "attack",
        actor: character.name,
        target: targetId || "enemy",
        payload: { abilityId, abilityType, rolls },
        result: resultMessage
      });

      res.json({ rolls, result: resultMessage });
    } catch (error) {
      console.error("Ability error:", error);
      res.status(500).json({ error: "Failed to process ability" });
    }
  });

  // Get/Update ability loadout
  app.get("/api/ability-loadouts/:characterId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const character = await storage.getCharacter(req.params.characterId);
      
      if (!character || character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const loadout = await storage.getOrCreateAbilityLoadout(req.params.characterId);
      res.json(loadout);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch loadout" });
    }
  });

  app.put("/api/ability-loadouts/:characterId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const character = await storage.getCharacter(req.params.characterId);
      
      if (!character || character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const updated = await storage.updateAbilityLoadout(req.params.characterId, req.body.slots);
      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: "Failed to update loadout" });
    }
  });

  // Get solo session logs
  app.get("/api/solo-sessions/:id/logs", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const session = await storage.getSoloSession(req.params.id);
      
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const limit = parseInt(req.query.limit as string) || 50;
      const logs = await storage.getSoloLogs(session.id, limit);
      res.json(logs);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch logs" });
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
