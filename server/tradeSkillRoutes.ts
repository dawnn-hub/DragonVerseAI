import type { Express, Request, Response, NextFunction } from "express";
import { sql } from "./database";
import { storage } from "./storage";
import { BUNNY_BERRY_HILLS, BUNNY_BERRY_REGIONS, getRegionForHex, isCampHex } from "@shared/tradeZones";
import { CRAFTING_PROFESSIONS, getProfessionBySlug, getRankForXp, getXpToNextRank, getAbilityModifier, generateCraftedItemName, getRecipeBySlug, checkRankUp, getRecipesForProfession, PROFESSION_RANKS } from "@shared/craftingProfessions";
import { CRAFTING_MATERIALS, getMaterialBySlug, getMaterialsForRegion, rollRandomMaterial } from "@shared/craftingMaterials";
import { GRINK_THE_HAGGLER, VENDOR_ITEM_POOL, generateVendorInventory, calculateHaggleResult, getRandomGrinkQuote, calculateCraftedItemSellPrice, getGrinkCraftedItemReaction, calculateCraftedItemBuyPrice } from "@shared/tradeVendors";
import { QUEST_TEMPLATES, getQuestBySlug, getQuestsForLevel, rollRandomQuest, generateGatherQuest, generateExploreQuest, type GeneratedQuestData, type MaterialRarity } from "@shared/tradeQuests";


interface AuthenticatedRequest extends Request {
  user?: { id: string };
}

function isAuthenticated(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (req.user) {
    return next();
  }
  return res.status(401).json({ error: "Unauthorized" });
}

export function registerTradeSkillRoutes(app: Express, authenticate: typeof isAuthenticated) {
  // Fresh databases have the schema but no parent row for character_zone_state.
  // Seed once after authentication and retry on the next request if it fails.
  let zoneReady: Promise<unknown> | undefined;
  const authMiddleware = (req: AuthenticatedRequest, res: Response, next: NextFunction) =>
    authenticate(req, res, (error?: unknown) => {
      if (error) return next(error);
      const zone = BUNNY_BERRY_HILLS;
      zoneReady ??= sql`
        INSERT INTO trade_zones (id, name, description, grid_size, camp_hex_q, camp_hex_r)
        VALUES ('bunny-berry-hills', ${zone.name}, ${zone.description}, ${zone.gridSize}, ${zone.campHexQ}, ${zone.campHexR})
        ON CONFLICT (id) DO NOTHING
      `;
      zoneReady.then(() => next(), err => {
        zoneReady = undefined;
        next(err);
      });
    });


  app.get("/api/trade/zones/:zoneSlug", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { zoneSlug } = req.params;
      
      if (zoneSlug !== "bunny-berry-hills") {
        return res.status(404).json({ error: "Zone not found" });
      }
      
      const zone = BUNNY_BERRY_HILLS;
      const regions = BUNNY_BERRY_REGIONS;
      
      res.json({ zone, regions });
    } catch (error) {
      console.error("Failed to get trade zone:", error);
      res.status(500).json({ error: "Failed to get trade zone" });
    }
  });

  app.get("/api/trade/zones/:zoneSlug/map", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { zoneSlug } = req.params;
      
      if (zoneSlug !== "bunny-berry-hills") {
        return res.status(404).json({ error: "Zone not found" });
      }
      
      const hexes: Array<{
        q: number;
        r: number;
        terrain: string;
        regionSlug: string | null;
        regionName: string | null;
        regionColor: string | null;
        isCamp: boolean;
        isPassable: boolean;
      }> = [];
      
      for (let q = 1; q <= BUNNY_BERRY_HILLS.gridSize; q++) {
        for (let r = 1; r <= BUNNY_BERRY_HILLS.gridSize; r++) {
          const region = getRegionForHex(q, r);
          const camp = isCampHex(q, r);
          
          hexes.push({
            q,
            r,
            terrain: region?.biome || "grass",
            regionSlug: region?.slug || null,
            regionName: region?.name || null,
            regionColor: region?.color || "#7cb342",
            isCamp: camp,
            isPassable: true
          });
        }
      }
      
      res.json({ 
        hexes,
        gridSize: BUNNY_BERRY_HILLS.gridSize,
        campHex: { q: BUNNY_BERRY_HILLS.campHexQ, r: BUNNY_BERRY_HILLS.campHexR }
      });
    } catch (error) {
      console.error("Failed to get trade zone map:", error);
      res.status(500).json({ error: "Failed to get trade zone map" });
    }
  });

  app.get("/api/trade/characters/:characterId/zone-state", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized to access this character" });
      }
      
      const result = await sql`
        SELECT * FROM character_zone_state 
        WHERE character_id = ${characterId}
        LIMIT 1
      `;
      
      if (result.length === 0) {
        const newStateResult = await sql`
          INSERT INTO character_zone_state (character_id, zone_id, current_hex_q, current_hex_r)
          VALUES (${characterId}, 'bunny-berry-hills', ${BUNNY_BERRY_HILLS.campHexQ}, ${BUNNY_BERRY_HILLS.campHexR})
          RETURNING *
        `;
        return res.json(newStateResult[0]);
      }
      
      let state = result[0];
      
      // Fix any zero-based coordinates (legacy data) to use 1..10 grid
      let needsUpdate = false;
      if (state.current_hex_q < 1 || state.current_hex_r < 1) {
        state = { 
          ...state, 
          current_hex_q: BUNNY_BERRY_HILLS.campHexQ, 
          current_hex_r: BUNNY_BERRY_HILLS.campHexR 
        };
        needsUpdate = true;
      }
      
      // Normalize explored_hexes - filter out invalid coordinates
      let exploredHexes = (state.explored_hexes || []) as Array<{ q: number; r: number }>;
      const originalLength = exploredHexes.length;
      const validHexes = exploredHexes.filter(h => h.q >= 1 && h.q <= BUNNY_BERRY_HILLS.gridSize && h.r >= 1 && h.r <= BUNNY_BERRY_HILLS.gridSize);
      const removedInvalidEntries = validHexes.length < originalLength;
      
      // Add camp hex if not present
      const hasCamp = validHexes.some(h => h.q === BUNNY_BERRY_HILLS.campHexQ && h.r === BUNNY_BERRY_HILLS.campHexR);
      if (!hasCamp) {
        validHexes.push({ q: BUNNY_BERRY_HILLS.campHexQ, r: BUNNY_BERRY_HILLS.campHexR });
      }
      
      // Update if any corrections were needed
      if (needsUpdate || removedInvalidEntries || !hasCamp) {
        await sql`
          UPDATE character_zone_state 
          SET current_hex_q = ${state.current_hex_q}, 
              current_hex_r = ${state.current_hex_r},
              explored_hexes = ${JSON.stringify(validHexes)}::jsonb
          WHERE character_id = ${characterId}
        `;
        state = { ...state, explored_hexes: validHexes };
      }
      
      res.json(state);
    } catch (error) {
      console.error("Failed to get zone state:", error);
      res.status(500).json({ error: "Failed to get zone state" });
    }
  });

  app.post("/api/trade/characters/:characterId/move", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const { targetQ, targetR } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      if (targetQ < 1 || targetQ > BUNNY_BERRY_HILLS.gridSize ||
          targetR < 1 || targetR > BUNNY_BERRY_HILLS.gridSize) {
        return res.status(400).json({ error: "Invalid hex coordinates" });
      }
      
      let stateResult = await sql`
        SELECT * FROM character_zone_state 
        WHERE character_id = ${characterId}
        LIMIT 1
      `;
      
      if (stateResult.length === 0) {
        stateResult = await sql`
          INSERT INTO character_zone_state (character_id, zone_id, current_hex_q, current_hex_r)
          VALUES (${characterId}, 'bunny-berry-hills', ${BUNNY_BERRY_HILLS.campHexQ}, ${BUNNY_BERRY_HILLS.campHexR})
          RETURNING *
        `;
      }
      
      let currentState = stateResult[0];
      
      // Fix any zero-based coordinates (legacy data) to use 1..10 grid
      let needsPositionFix = false;
      if (currentState.current_hex_q < 1 || currentState.current_hex_r < 1) {
        currentState = { 
          ...currentState, 
          current_hex_q: BUNNY_BERRY_HILLS.campHexQ, 
          current_hex_r: BUNNY_BERRY_HILLS.campHexR 
        };
        needsPositionFix = true;
      }
      
      // Normalize explored_hexes - filter out invalid coordinates
      let exploredHexes = (currentState.explored_hexes || []) as Array<{ q: number; r: number }>;
      const originalLength = exploredHexes.length;
      const validHexes = exploredHexes.filter(h => h.q >= 1 && h.q <= BUNNY_BERRY_HILLS.gridSize && h.r >= 1 && h.r <= BUNNY_BERRY_HILLS.gridSize);
      const removedInvalidEntries = validHexes.length < originalLength;
      
      // Add camp hex if not present
      const hasCamp = validHexes.some(h => h.q === BUNNY_BERRY_HILLS.campHexQ && h.r === BUNNY_BERRY_HILLS.campHexR);
      if (!hasCamp) {
        validHexes.push({ q: BUNNY_BERRY_HILLS.campHexQ, r: BUNNY_BERRY_HILLS.campHexR });
      }
      
      // Update with cleaned up data if any corrections were needed
      if (needsPositionFix || removedInvalidEntries || !hasCamp) {
        await sql`
          UPDATE character_zone_state 
          SET current_hex_q = ${currentState.current_hex_q}, 
              current_hex_r = ${currentState.current_hex_r},
              explored_hexes = ${JSON.stringify(validHexes)}::jsonb
          WHERE character_id = ${characterId}
        `;
      }
      
      exploredHexes = validHexes;
      
      const currentQ = currentState.current_hex_q;
      const currentR = currentState.current_hex_r;
      
      const dq = Math.abs(targetQ - currentQ);
      const dr = Math.abs(targetR - currentR);
      if (dq > 1 || dr > 1) {
        return res.status(400).json({ error: "Can only move to adjacent hexes" });
      }
      
      const alreadyExplored = exploredHexes.some(h => h.q === targetQ && h.r === targetR);
      
      if (!alreadyExplored) {
        exploredHexes.push({ q: targetQ, r: targetR });
      }
      
      await sql`
        UPDATE character_zone_state 
        SET current_hex_q = ${targetQ}, 
            current_hex_r = ${targetR},
            explored_hexes = ${JSON.stringify(exploredHexes)}::jsonb,
            last_visit = NOW()
        WHERE character_id = ${characterId}
      `;
      
      const region = getRegionForHex(targetQ, targetR);
      const isCamp = isCampHex(targetQ, targetR);
      
      // Spawn material node on newly explored hex (40% chance)
      let nodeSpawned = false;
      let nodeMaterial = null;
      
      if (!alreadyExplored && region && !isCamp && Math.random() < 0.4) {
        const material = rollRandomMaterial(region.slug);
        if (material) {
          // Calculate DC based on rarity
          const dcByRarity: Record<string, number> = {
            'common': 8,
            'uncommon': 12,
            'rare': 15,
            'epic': 18
          };
          const baseDc = dcByRarity[material.rarity] || 10;
          const baseQuantity = material.rarity === 'epic' ? 2 : material.rarity === 'rare' ? 3 : material.rarity === 'uncommon' ? 4 : 5;
          
          await sql`
            INSERT INTO material_nodes (
              zone_id, hex_q, hex_r, region_slug, material_slug, material_name, 
              rarity, dc_base, current_dc, quantity_remaining, depleted, is_destroyed
            )
            VALUES (
              'bunny-berry-hills', ${targetQ}, ${targetR}, ${region.slug}, 
              ${material.slug}, ${material.name}, ${material.rarity},
              ${baseDc}, ${baseDc}, ${baseQuantity}, false, false
            )
            ON CONFLICT DO NOTHING
          `;
          
          nodeSpawned = true;
          nodeMaterial = material.name;
        }
      }
      
      // Random encounter chance (15% on non-camp hexes)
      let encounter = null;
      if (!isCamp && Math.random() < 0.15) {
        // Simple low-CR encounter for trade skills
        const lowCrMonsters = [
          { name: 'Giant Rat', cr: '1/8' },
          { name: 'Stirge', cr: '1/8' },
          { name: 'Kobold', cr: '1/8' },
          { name: 'Giant Weasel', cr: '1/8' },
          { name: 'Giant Badger', cr: '1/4' },
          { name: 'Wolf', cr: '1/4' },
          { name: 'Boar', cr: '1/4' }
        ];
        const monster = lowCrMonsters[Math.floor(Math.random() * lowCrMonsters.length)];
        encounter = { monsterName: monster.name, cr: monster.cr };
      }
      
      res.json({
        success: true,
        currentHex: { q: targetQ, r: targetR },
        region: region ? { slug: region.slug, name: region.name, biome: region.biome } : null,
        isCamp,
        newlyExplored: !alreadyExplored,
        exploredHexes,
        nodeSpawned,
        nodeMaterial,
        encounter
      });
    } catch (error) {
      console.error("Failed to move character:", error);
      res.status(500).json({ error: "Failed to move character" });
    }
  });

  // Get explored hexes for a character
  app.get("/api/trade/characters/:characterId/hexes", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      let stateResult = await sql`
        SELECT explored_hexes, current_hex_q, current_hex_r FROM character_zone_state 
        WHERE character_id = ${characterId}
        LIMIT 1
      `;
      
      if (stateResult.length === 0) {
        // Create initial state at camp
        stateResult = await sql`
          INSERT INTO character_zone_state (character_id, zone_id, current_hex_q, current_hex_r, explored_hexes)
          VALUES (${characterId}, 'bunny-berry-hills', ${BUNNY_BERRY_HILLS.campHexQ}, ${BUNNY_BERRY_HILLS.campHexR}, '[]'::jsonb)
          RETURNING explored_hexes, current_hex_q, current_hex_r
        `;
      }
      
      let state = stateResult[0];
      
      // Fix any zero-based coordinates (legacy data) to use 1..10 grid
      let needsUpdate = false;
      if (state.current_hex_q < 1 || state.current_hex_r < 1) {
        state = { 
          ...state, 
          current_hex_q: BUNNY_BERRY_HILLS.campHexQ, 
          current_hex_r: BUNNY_BERRY_HILLS.campHexR 
        };
        needsUpdate = true;
      }
      
      // Normalize explored_hexes - filter out invalid coordinates and add camp if needed
      let exploredHexes = (state.explored_hexes || []) as Array<{ q: number; r: number; hasNode?: boolean; nodeMaterial?: string }>;
      const originalLength = exploredHexes.length;
      const validHexes = exploredHexes.filter(h => h.q >= 1 && h.q <= BUNNY_BERRY_HILLS.gridSize && h.r >= 1 && h.r <= BUNNY_BERRY_HILLS.gridSize);
      const removedInvalidEntries = validHexes.length < originalLength;
      
      // Add camp hex if not present (starting position should always be explored)
      const hasCamp = validHexes.some(h => h.q === BUNNY_BERRY_HILLS.campHexQ && h.r === BUNNY_BERRY_HILLS.campHexR);
      if (!hasCamp) {
        validHexes.push({ q: BUNNY_BERRY_HILLS.campHexQ, r: BUNNY_BERRY_HILLS.campHexR });
      }
      
      exploredHexes = validHexes;
      
      // Persist corrections if needed
      if (needsUpdate || removedInvalidEntries || !hasCamp) {
        await sql`
          UPDATE character_zone_state 
          SET current_hex_q = ${state.current_hex_q}, 
              current_hex_r = ${state.current_hex_r},
              explored_hexes = ${JSON.stringify(validHexes)}::jsonb
          WHERE character_id = ${characterId}
        `;
        state = { ...state, explored_hexes: validHexes };
      }
      
      // Get any material nodes in explored hexes
      const nodesResult = await sql`
        SELECT id, hex_q, hex_r, material_slug as material_id, material_name, rarity, 
               dc_base, current_dc, attempts, quantity_remaining, is_destroyed, depleted 
        FROM material_nodes
        WHERE zone_id = 'bunny-berry-hills' AND depleted = false AND is_destroyed = false
      `;
      
      const nodes = nodesResult as Array<{ 
        id: string; hex_q: number; hex_r: number; material_id: string; material_name: string;
        rarity: string; dc_base: number; current_dc: number; attempts: number; 
        quantity_remaining: number; is_destroyed: boolean; depleted: boolean 
      }>;
      
      // Merge node info into explored hexes
      const hexesWithNodes = exploredHexes.map(hex => {
        const node = nodes.find(n => n.hex_q === hex.q && n.hex_r === hex.r);
        return {
          ...hex,
          hasNode: !!node,
          nodeMaterial: node?.material_id
        };
      });
      
      res.json({
        hexes: hexesWithNodes,
        currentPosition: {
          q: state.current_hex_q,
          r: state.current_hex_r
        },
        nodes: nodes
      });
    } catch (error) {
      console.error("Failed to get character hexes:", error);
      res.status(500).json({ error: "Failed to get character hexes" });
    }
  });

  // Reveal/explore a hex
  app.post("/api/trade/characters/:characterId/hexes/reveal", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const { q, r, regionSlug } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      // Get or create zone state
      let stateResult = await sql`
        SELECT * FROM character_zone_state 
        WHERE character_id = ${characterId}
        LIMIT 1
      `;
      
      if (stateResult.length === 0) {
        stateResult = await sql`
          INSERT INTO character_zone_state (character_id, zone_id, current_hex_q, current_hex_r, explored_hexes)
          VALUES (${characterId}, 'bunny-berry-hills', ${BUNNY_BERRY_HILLS.campHexQ}, ${BUNNY_BERRY_HILLS.campHexR}, '[]'::jsonb)
          RETURNING *
        `;
      }
      
      const state = stateResult[0];
      const exploredHexes = (state.explored_hexes || []) as Array<{ q: number; r: number }>;
      
      // Check if already explored
      const alreadyExplored = exploredHexes.some(h => h.q === q && h.r === r);
      
      if (!alreadyExplored) {
        exploredHexes.push({ q, r });
        
        await sql`
          UPDATE character_zone_state 
          SET explored_hexes = ${JSON.stringify(exploredHexes)}::jsonb
          WHERE character_id = ${characterId}
        `;
      }
      
      // Check for material node (random chance based on region)
      let materialNode = null;
      const region = getRegionForHex(q, r);
      
      if (region && !alreadyExplored) {
        // 30% chance to discover a material node
        if (Math.random() < 0.3) {
          const material = rollRandomMaterial(region.slug);
          if (material) {
            // Create node in database
            await sql`
              INSERT INTO material_nodes (zone_id, hex_q, hex_r, material_id, rarity, quantity, depleted)
              VALUES ('bunny-berry-hills', ${q}, ${r}, ${material.slug}, ${material.rarity}, ${Math.floor(Math.random() * 3) + 1}, false)
              ON CONFLICT DO NOTHING
            `;
            materialNode = {
              slug: material.slug,
              name: material.name,
              rarity: material.rarity
            };
          }
        }
      }
      
      res.json({
        success: true,
        q,
        r,
        newlyExplored: !alreadyExplored,
        hasNode: !!materialNode,
        materialNode
      });
    } catch (error) {
      console.error("Failed to reveal hex:", error);
      res.status(500).json({ error: "Failed to reveal hex" });
    }
  });

  app.post("/api/trade/characters/:characterId/gather", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const { hexQ, hexR, materialSlug } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      const region = getRegionForHex(hexQ, hexR);
      if (!region) {
        return res.status(400).json({ error: "No gatherable resources in this hex" });
      }
      
      let material;
      if (materialSlug) {
        material = getMaterialBySlug(materialSlug);
        if (!material || !material.sourceRegions.includes(region.slug)) {
          return res.status(400).json({ error: "This material is not available in this region" });
        }
      } else {
        material = rollRandomMaterial(region.slug);
        if (!material) {
          return res.status(400).json({ error: "No materials to gather here" });
        }
      }
      
      const wisdomMod = Math.floor(((character.wis || 10) - 10) / 2);
      const profBonus = Math.ceil(character.level / 4) + 1;
      
      const d20Roll = Math.floor(Math.random() * 20) + 1;
      const totalRoll = d20Roll + wisdomMod + profBonus;
      const dc = material.gatherDC;
      const success = totalRoll >= dc;
      
      let yieldAmount = 0;
      let criticalSuccess = false;
      let criticalFailure = false;
      
      if (d20Roll === 20) {
        criticalSuccess = true;
        yieldAmount = Math.floor(Math.random() * 3) + 3;
      } else if (d20Roll === 1) {
        criticalFailure = true;
        yieldAmount = 0;
      } else if (success) {
        const margin = totalRoll - dc;
        if (margin >= 10) {
          yieldAmount = 3;
        } else if (margin >= 5) {
          yieldAmount = 2;
        } else {
          yieldAmount = 1;
        }
      }
      
      await sql`
        INSERT INTO gather_attempts (character_id, zone_id, hex_q, hex_r, material_id, roll_value, modifiers, total_roll, dc, success, yield)
        VALUES (
          ${characterId},
          'bunny-berry-hills',
          ${hexQ},
          ${hexR},
          ${material.slug},
          ${d20Roll},
          ${JSON.stringify({ wisdom: wisdomMod, proficiency: profBonus })}::jsonb,
          ${totalRoll},
          ${dc},
          ${success},
          ${yieldAmount}
        )
      `;
      
      if (yieldAmount > 0) {
        const existingInventory = await sql`
          SELECT * FROM character_material_inventory 
          WHERE character_id = ${characterId} AND material_id = ${material.slug}
          LIMIT 1
        `;
        
        if (existingInventory.length > 0) {
          await sql`
            UPDATE character_material_inventory 
            SET quantity = quantity + ${yieldAmount}, last_gathered_at = NOW()
            WHERE character_id = ${characterId} AND material_id = ${material.slug}
          `;
        } else {
          await sql`
            INSERT INTO character_material_inventory (character_id, material_id, quantity, last_gathered_at)
            VALUES (${characterId}, ${material.slug}, ${yieldAmount}, NOW())
          `;
        }
      }
      
      await sql`
        UPDATE character_zone_state 
        SET total_gather_attempts = total_gather_attempts + 1
        WHERE character_id = ${characterId}
      `;
      
      res.json({
        success,
        criticalSuccess,
        criticalFailure,
        material: {
          slug: material.slug,
          name: material.name,
          rarity: material.rarity
        },
        roll: {
          d20: d20Roll,
          modifier: wisdomMod + profBonus,
          total: totalRoll,
          dc
        },
        yield: yieldAmount,
        message: criticalSuccess 
          ? `Critical success! You found ${yieldAmount} ${material.name}!`
          : criticalFailure
          ? `Critical failure! You found nothing and startled some bunnies.`
          : success
          ? `You gathered ${yieldAmount} ${material.name}.`
          : `You failed to gather any ${material.name}. DC was ${dc}, you rolled ${totalRoll}.`
      });
    } catch (error) {
      console.error("Failed to gather:", error);
      res.status(500).json({ error: "Failed to gather materials" });
    }
  });

  // New gathering mini-game with DC rolls and node depletion
  app.post("/api/trade/characters/:characterId/gather-roll", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const { nodeId } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      // Get the material node
      const nodeResult = await sql`
        SELECT * FROM material_nodes WHERE id = ${nodeId} AND depleted = false AND is_destroyed = false
      `;
      
      if (nodeResult.length === 0) {
        return res.status(404).json({ error: "Node not found or already depleted" });
      }
      
      const node = nodeResult[0] as any;
      
      // Calculate modifiers (WIS-based gathering)
      const wisdomMod = Math.floor(((character.wis || 10) - 10) / 2);
      const profBonus = Math.ceil(character.level / 4) + 1;
      
      // Roll d20
      const d20Roll = Math.floor(Math.random() * 20) + 1;
      const totalRoll = d20Roll + wisdomMod + profBonus;
      const currentDc = node.current_dc || node.dc_base || 10;
      
      let success = totalRoll >= currentDc;
      let quantity = 0;
      let message = "";
      let nodeDestroyed = false;
      let nodeDepleted = false;
      let criticalFail = false;
      let criticalSuccess = false;
      
      if (d20Roll === 1) {
        // Critical failure - destroy the node!
        criticalFail = true;
        nodeDestroyed = true;
        message = "Critical Failure! You accidentally destroyed the resource node!";
        
        await sql`
          UPDATE material_nodes 
          SET is_destroyed = true 
          WHERE id = ${nodeId}
        `;
      } else if (d20Roll === 20) {
        // Critical success - gather extra and reduce DC
        criticalSuccess = true;
        success = true;
        quantity = Math.min(3, node.quantity_remaining || 3);
        message = `Critical Success! You expertly gathered ${quantity} ${node.material_name || node.material_slug}!`;
      } else if (success) {
        // Normal success
        quantity = 1;
        message = `Success! You gathered 1 ${node.material_name || node.material_slug}.`;
      } else {
        message = `Failed to gather. Rolled ${totalRoll} vs DC ${currentDc}.`;
      }
      
      // Update node state if gathered
      if (success && !nodeDestroyed) {
        // Note: material_nodes table uses material_id column, but some code references material_slug
        const gatheredMaterialSlug = node.material_slug || node.material_id;
        
        const newQuantity = Math.max(0, (node.quantity_remaining || 5) - quantity);
        const newDc = currentDc + 2; // DC increases by 2 each attempt
        const newAttempts = (node.attempts || 0) + 1;
        
        if (newQuantity <= 0) {
          // Node is depleted
          nodeDepleted = true;
          message += " The resource node is now depleted.";
          
          await sql`
            UPDATE material_nodes 
            SET depleted = true, depleted_at = NOW(), quantity_remaining = 0, 
                current_dc = ${newDc}, attempts = ${newAttempts}
            WHERE id = ${nodeId}
          `;
        } else {
          await sql`
            UPDATE material_nodes 
            SET quantity_remaining = ${newQuantity}, current_dc = ${newDc}, attempts = ${newAttempts}
            WHERE id = ${nodeId}
          `;
        }
        
        // Add materials to inventory
        const existingInventory = await sql`
          SELECT * FROM character_material_inventory 
          WHERE character_id = ${characterId} AND material_id = ${gatheredMaterialSlug}
          LIMIT 1
        `;
        
        if (existingInventory.length > 0) {
          await sql`
            UPDATE character_material_inventory 
            SET quantity = quantity + ${quantity}, last_gathered_at = NOW()
            WHERE character_id = ${characterId} AND material_id = ${gatheredMaterialSlug}
          `;
        } else {
          await sql`
            INSERT INTO character_material_inventory (character_id, material_id, quantity, last_gathered_at)
            VALUES (${characterId}, ${gatheredMaterialSlug}, ${quantity}, NOW())
          `;
        }
        
        // Update gather quest progress
        
        const activeGatherQuests = await sql`
          SELECT qi.id, qi.objectives, qc.slug as catalog_slug
          FROM quest_instances qi
          JOIN quest_catalog qc ON qi.catalog_id = qc.id
          WHERE qi.character_id = ${characterId}
            AND qi.status = 'active'
            AND qc.quest_type = 'gather'
        `;
        
        for (const quest of activeGatherQuests) {
          let objectives = quest.objectives;
          if (typeof objectives === 'string') {
            objectives = JSON.parse(objectives);
          }
          
          let updated = false;
          for (const obj of objectives) {
            if (obj.type === 'gather' && obj.materialSlug === gatheredMaterialSlug && !obj.completed) {
              obj.currentProgress = (obj.currentProgress || 0) + quantity;
              if (obj.currentProgress >= obj.quantity) {
                obj.completed = true;
              }
              updated = true;
            }
          }
          
          if (updated) {
            await sql`
              UPDATE quest_instances
              SET objectives = ${JSON.stringify(objectives)}::jsonb
              WHERE id = ${quest.id}
            `;
          }
        }
      } else if (!nodeDestroyed) {
        // Failed attempt still increases DC slightly
        const newDc = currentDc + 1;
        const newAttempts = (node.attempts || 0) + 1;
        
        await sql`
          UPDATE material_nodes 
          SET current_dc = ${newDc}, attempts = ${newAttempts}
          WHERE id = ${nodeId}
        `;
      }
      
      res.json({
        success,
        roll: totalRoll,
        dc: currentDc,
        quantity,
        message,
        nodeDestroyed,
        nodeDepleted,
        criticalFail,
        criticalSuccess
      });
    } catch (error) {
      console.error("Failed to gather:", error);
      res.status(500).json({ error: "Failed to gather materials" });
    }
  });

  app.get("/api/trade/characters/:characterId/materials", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      const inventory = await sql`
        SELECT * FROM character_material_inventory 
        WHERE character_id = ${characterId} AND quantity > 0
        ORDER BY material_id
      `;
      
      const materialsWithDetails = inventory.map(item => {
        const materialData = getMaterialBySlug(item.material_id);
        return {
          ...item,
          materialId: item.material_id,
          materialDetails: materialData || null
        };
      });
      
      res.json(materialsWithDetails);
    } catch (error) {
      console.error("Failed to get materials:", error);
      res.status(500).json({ error: "Failed to get material inventory" });
    }
  });

  app.get("/api/trade/professions", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      res.json(CRAFTING_PROFESSIONS);
    } catch (error) {
      console.error("Failed to get professions:", error);
      res.status(500).json({ error: "Failed to get professions" });
    }
  });

  app.get("/api/trade/characters/:characterId/professions", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      // Join with crafting_professions to get profession details
      const progress = await sql`
        SELECT cpp.*, cp.slug as profession_slug, cp.name, cp.station_name, 
               cp.governing_ability, cp.description, cp.tool_required
        FROM character_profession_progress cpp
        LEFT JOIN crafting_professions cp ON cpp.profession_id = cp.id
        WHERE cpp.character_id = ${characterId}
      `;
      
      const progressWithDetails = progress.map(p => {
        const professionData = p.profession_slug ? {
          slug: p.profession_slug,
          name: p.name,
          stationName: p.station_name,
          governingAbility: p.governing_ability,
          description: p.description,
          toolRequired: p.tool_required
        } : getProfessionBySlug(p.profession_id); // fallback to static data
        const rankData = getRankForXp(p.current_xp);
        const xpToNextInfo = getXpToNextRank(p.current_xp);
        return {
          ...p,
          professionDetails: professionData,
          rankDetails: rankData,
          nextRankXp: xpToNextInfo.nextRank?.minXp || null,
          progressToNextRank: xpToNextInfo.progress
        };
      });
      
      res.json(progressWithDetails);
    } catch (error) {
      console.error("Failed to get profession progress:", error);
      res.status(500).json({ error: "Failed to get profession progress" });
    }
  });

  app.get("/api/trade/vendor", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      let vendorResult = await sql`
        SELECT * FROM vendor_profiles WHERE slug = 'grink' LIMIT 1
      `;
      
      if (vendorResult.length === 0) {
        vendorResult = await sql`
          INSERT INTO vendor_profiles (slug, name, title, description, buy_multiplier, sell_multiplier, haggle_modifier, inventory_slots, refresh_interval_minutes, special_abilities)
          VALUES (
            ${GRINK_THE_HAGGLER.slug},
            ${GRINK_THE_HAGGLER.name},
            ${GRINK_THE_HAGGLER.title},
            ${GRINK_THE_HAGGLER.description},
            ${GRINK_THE_HAGGLER.buyMultiplier},
            ${GRINK_THE_HAGGLER.sellMultiplier},
            ${GRINK_THE_HAGGLER.haggleModifier},
            ${GRINK_THE_HAGGLER.inventorySlots},
            ${GRINK_THE_HAGGLER.refreshIntervalMinutes},
            ${JSON.stringify(GRINK_THE_HAGGLER.specialAbilities)}::jsonb
          )
          RETURNING *
        `;
      }
      
      const vendor = vendorResult[0];
      
      const inventoryResult = await sql`
        SELECT * FROM vendor_inventory_snapshots 
        WHERE vendor_id = ${vendor.id} AND expires_at > NOW()
        ORDER BY generated_at DESC
        LIMIT 1
      `;
      
      let inventory;
      if (inventoryResult.length === 0) {
        const newInventory = generateVendorInventory(GRINK_THE_HAGGLER.inventorySlots);
        const expiresAt = new Date(Date.now() + GRINK_THE_HAGGLER.refreshIntervalMinutes * 60 * 1000);
        
        await sql`
          INSERT INTO vendor_inventory_snapshots (vendor_id, items, expires_at)
          VALUES (${vendor.id}, ${JSON.stringify(newInventory)}::jsonb, ${expiresAt})
        `;
        
        inventory = newInventory;
      } else {
        inventory = inventoryResult[0].items;
      }
      
      res.json({
        vendor: {
          ...vendor,
          backstory: GRINK_THE_HAGGLER.backstory,
          personality: GRINK_THE_HAGGLER.personality,
          quotes: GRINK_THE_HAGGLER.quotes
        },
        inventory,
        greeting: getRandomGrinkQuote()
      });
    } catch (error) {
      console.error("Failed to get vendor:", error);
      res.status(500).json({ error: "Failed to get vendor" });
    }
  });

  app.post("/api/trade/vendor/buy", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId, itemIndex, finalPrice } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      const vendorResult = await sql`
        SELECT * FROM vendor_profiles WHERE slug = 'grink' LIMIT 1
      `;
      if (vendorResult.length === 0) {
        return res.status(404).json({ error: "Vendor not found" });
      }
      const vendor = vendorResult[0];
      
      const inventoryResult = await sql`
        SELECT * FROM vendor_inventory_snapshots 
        WHERE vendor_id = ${vendor.id} AND expires_at > NOW()
        ORDER BY generated_at DESC
        LIMIT 1
      `;
      if (inventoryResult.length === 0) {
        return res.status(400).json({ error: "Vendor inventory expired, please refresh" });
      }
      
      const inventory = inventoryResult[0].items as typeof VENDOR_ITEM_POOL;
      if (itemIndex < 0 || itemIndex >= inventory.length) {
        return res.status(400).json({ error: "Invalid item index" });
      }
      
      const item = inventory[itemIndex] as any;
      
      // Check if item is already sold
      if (item.sold) {
        return res.status(400).json({ error: "Item already sold" });
      }
      
      const basePrice = item.basePrice;
      // Use the finalPrice from frontend (which includes haggle adjustments)
      const priceToCharge = finalPrice !== undefined ? finalPrice : basePrice;
      
      const characterCoins = (character.coins as { cp: number; sp: number; ep: number; gp: number; pp: number }) || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
      const totalGold = characterCoins.gp + (characterCoins.pp * 10) + (characterCoins.ep * 0.5) + (characterCoins.sp * 0.1) + (characterCoins.cp * 0.01);
      if (totalGold < priceToCharge) {
        return res.status(400).json({ error: "Not enough gold", required: priceToCharge, have: totalGold });
      }
      
      const newGp = characterCoins.gp - priceToCharge;
      const newCoins = { ...characterCoins, gp: newGp };
      const currentInventory = (character.inventory || []) as any[];
      currentInventory.push({
        name: item.name,
        type: item.type,
        description: item.description,
        rarity: item.rarity,
        quantity: 1,
        source: "vendor:grink"
      });
      
      await storage.updateCharacter(characterId, userId!, { coins: newCoins, inventory: currentInventory });
      
      // Mark item as sold in vendor inventory
      const updatedInventory = [...inventory] as any[];
      updatedInventory[itemIndex] = { ...updatedInventory[itemIndex], sold: true };
      await sql`
        UPDATE vendor_inventory_snapshots 
        SET items = ${JSON.stringify(updatedInventory)}::jsonb
        WHERE vendor_id = ${vendor.id} AND expires_at > NOW()
      `;
      
      await sql`
        INSERT INTO vendor_transactions (vendor_id, character_id, transaction_type, items, base_price, final_price, haggle_roll, haggle_success)
        VALUES (
          ${vendor.id},
          ${characterId},
          'buy',
          ${JSON.stringify([item])}::jsonb,
          ${basePrice},
          ${priceToCharge},
          ${null},
          ${priceToCharge < basePrice}
        )
      `;
      
      res.json({
        success: true,
        item,
        itemName: item.name,
        basePrice,
        price: priceToCharge,
        finalPrice: priceToCharge,
        haggleSuccess: priceToCharge < basePrice,
        priceAdjustment: basePrice - priceToCharge,
        newBalance: newCoins,
        grinkQuote: priceToCharge < basePrice 
          ? "Ooh, you drive hard bargain! Grink respect that!"
          : "Heh-heh, good deal for Grink!"
      });
    } catch (error) {
      console.error("Failed to buy from vendor:", error);
      res.status(500).json({ error: "Failed to complete purchase" });
    }
  });

  app.post("/api/trade/vendor/sell", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId, materialSlug, quantity, haggleRoll, overridePrice } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      const material = getMaterialBySlug(materialSlug);
      if (!material) {
        return res.status(400).json({ error: "Unknown material" });
      }
      
      const inventoryResult = await sql`
        SELECT * FROM character_material_inventory 
        WHERE character_id = ${characterId} AND material_id = ${materialSlug}
        LIMIT 1
      `;
      
      if (inventoryResult.length === 0 || inventoryResult[0].quantity < quantity) {
        return res.status(400).json({ error: "Not enough materials to sell" });
      }
      
      const vendorResult = await sql`
        SELECT * FROM vendor_profiles WHERE slug = 'grink' LIMIT 1
      `;
      if (vendorResult.length === 0) {
        return res.status(404).json({ error: "Vendor not found" });
      }
      const vendor = vendorResult[0];
      
      // Apply rarity multiplier to match frontend calculation
      const rarityMultipliers: Record<string, number> = { common: 1, uncommon: 3, rare: 6, epic: 12 };
      const rarityMultiplier = rarityMultipliers[material.rarity] || 1;
      const basePrice = Math.max(1, Math.floor(material.baseValueGp * rarityMultiplier * 0.5)) * quantity;
      
      // Note: sell_multiplier can further adjust price (e.g. 80 = 80% of base)
      const sellMultiplier = (vendor.sell_multiplier as number) || 100;
      const adjustedBasePrice = Math.floor(basePrice * (sellMultiplier / 100));
      
      const charismaMod = Math.floor(((character.cha || 10) - 10) / 2);
      
      // If frontend provides an override price (from haggle calculation), use it
      // Otherwise, use the full displayed price
      let finalPrice = adjustedBasePrice;
      let haggleSuccess = false;
      let priceAdjustment = 0;
      
      if (overridePrice !== undefined && typeof overridePrice === 'number') {
        // Frontend calculated the haggle result, use that price
        finalPrice = Math.max(1, overridePrice);
        haggleSuccess = overridePrice > adjustedBasePrice;
        priceAdjustment = overridePrice - adjustedBasePrice;
      } else if (haggleRoll) {
        // Legacy: backend calculates haggle (not used currently)
        const haggleResult = calculateHaggleResult(
          haggleRoll,
          charismaMod,
          vendor.haggle_modifier as number,
          adjustedBasePrice,
          false
        );
        finalPrice = haggleResult.finalPrice;
        haggleSuccess = haggleResult.success;
        priceAdjustment = haggleResult.priceAdjustment;
      }
      
      await sql`
        UPDATE character_material_inventory 
        SET quantity = quantity - ${quantity}
        WHERE character_id = ${characterId} AND material_id = ${materialSlug}
      `;
      
      const characterCoins = (character.coins as { cp: number; sp: number; ep: number; gp: number; pp: number }) || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
      const newCoins = { ...characterCoins, gp: characterCoins.gp + finalPrice };
      await storage.updateCharacter(characterId, userId!, { coins: newCoins });
      
      await sql`
        INSERT INTO vendor_transactions (vendor_id, character_id, transaction_type, items, base_price, final_price, haggle_roll, haggle_success)
        VALUES (
          ${vendor.id},
          ${characterId},
          'sell',
          ${JSON.stringify([{ slug: materialSlug, name: material.name, quantity }])}::jsonb,
          ${adjustedBasePrice},
          ${finalPrice},
          ${haggleRoll || null},
          ${haggleSuccess}
        )
      `;
      
      res.json({
        success: true,
        material: { slug: material.slug, name: material.name },
        quantity,
        basePrice: adjustedBasePrice,
        finalPrice,
        haggleSuccess,
        priceAdjustment,
        newBalance: newCoins,
        grinkQuote: haggleSuccess 
          ? "Grink pay good price for good goods!"
          : "Mmm, tasty materials! Grink happy!"
      });
    } catch (error) {
      console.error("Failed to sell to vendor:", error);
      res.status(500).json({ error: "Failed to complete sale" });
    }
  });

  app.post("/api/trade/vendor/sell-item", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId, itemIndex } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      const inventory = (character.inventory || []) as any[];
      if (itemIndex < 0 || itemIndex >= inventory.length) {
        return res.status(400).json({ error: "Invalid item index" });
      }
      
      const item = inventory[itemIndex];
      const itemValue = item.price || item.basePrice || item.value || 10;
      const sellPrice = Math.floor(itemValue * 0.5);
      
      inventory.splice(itemIndex, 1);
      
      const characterCoins = (character.coins as { cp: number; sp: number; ep: number; gp: number; pp: number }) || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
      const newCoins = { ...characterCoins, gp: characterCoins.gp + sellPrice };
      
      await storage.updateCharacter(characterId, userId!, { 
        coins: newCoins, 
        inventory: inventory 
      });
      
      res.json({
        success: true,
        itemName: item.name,
        goldReceived: sellPrice,
        newBalance: newCoins,
        grinkQuote: getRandomGrinkQuote()
      });
    } catch (error) {
      console.error("Failed to sell item to vendor:", error);
      res.status(500).json({ error: "Failed to complete sale" });
    }
  });

  // Sell a crafted item to the vendor
  app.post("/api/trade/vendor/sell-crafted", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId, craftedItemId } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      // Get the crafted item
      const craftedResult = await sql`
        SELECT * FROM crafted_items 
        WHERE id = ${craftedItemId} AND character_id = ${characterId} AND is_sold = false
        LIMIT 1
      `;
      
      if (craftedResult.length === 0) {
        return res.status(404).json({ error: "Crafted item not found or already sold" });
      }
      
      const craftedItem = craftedResult[0];
      
      // Calculate sell price using the new pricing function
      const sellPrice = calculateCraftedItemSellPrice(
        craftedItem.gp_value as number,
        craftedItem.rarity as string,
        craftedItem.is_critical_success as boolean
      );
      
      // Mark the item as sold
      await sql`
        UPDATE crafted_items 
        SET is_sold = true, sold_at = NOW(), sold_price = ${sellPrice}
        WHERE id = ${craftedItemId}
      `;
      
      // Remove from character inventory if it exists there
      const inventory = (character.inventory || []) as any[];
      const itemIndex = inventory.findIndex(item => 
        item.name === craftedItem.generated_name || item.craftedItemId === craftedItemId
      );
      
      if (itemIndex >= 0) {
        inventory.splice(itemIndex, 1);
      }
      
      // Add gold to character
      const characterCoins = (character.coins as { cp: number; sp: number; ep: number; gp: number; pp: number }) || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
      const newCoins = { ...characterCoins, gp: characterCoins.gp + sellPrice };
      
      await storage.updateCharacter(characterId, userId!, { 
        coins: newCoins, 
        inventory: inventory 
      });
      
      const reaction = getGrinkCraftedItemReaction(
        craftedItem.rarity as string,
        craftedItem.is_critical_success as boolean
      );
      
      res.json({
        success: true,
        itemName: craftedItem.generated_name,
        goldReceived: sellPrice,
        newBalance: newCoins,
        grinkReaction: reaction
      });
    } catch (error) {
      console.error("Failed to sell crafted item to vendor:", error);
      res.status(500).json({ error: "Failed to complete sale" });
    }
  });

  // Get crafted items available in vendor inventory (items that were sold to Grink)
  app.get("/api/trade/vendor/crafted-inventory", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      // Get recently sold crafted items that Grink has in stock (sold within last 7 days)
      const soldItems = await sql`
        SELECT id, generated_name, base_name, rarity, item_type, description, 
               gp_value, crafter_name, is_critical_success, sold_price
        FROM crafted_items 
        WHERE is_sold = true 
        AND sold_at > NOW() - INTERVAL '7 days'
        ORDER BY sold_at DESC
        LIMIT 20
      `;
      
      // Calculate buy prices for each item
      const itemsWithPrices = soldItems.map(item => ({
        ...item,
        buyPrice: calculateCraftedItemBuyPrice(
          item.gp_value as number,
          item.rarity as string,
          item.is_critical_success as boolean
        ),
        displayName: `${item.generated_name} (Crafted by ${item.crafter_name})`
      }));
      
      res.json(itemsWithPrices);
    } catch (error) {
      console.error("Failed to get crafted vendor inventory:", error);
      res.status(500).json({ error: "Failed to get inventory" });
    }
  });

  // Buy a crafted item from the vendor
  app.post("/api/trade/vendor/buy-crafted", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId, craftedItemId } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      // Get the crafted item
      const craftedResult = await sql`
        SELECT * FROM crafted_items 
        WHERE id = ${craftedItemId} AND is_sold = true
        LIMIT 1
      `;
      
      if (craftedResult.length === 0) {
        return res.status(404).json({ error: "Item not available" });
      }
      
      const craftedItem = craftedResult[0];
      
      // Calculate buy price
      const buyPrice = calculateCraftedItemBuyPrice(
        craftedItem.gp_value as number,
        craftedItem.rarity as string,
        craftedItem.is_critical_success as boolean
      );
      
      // Check if character has enough gold
      const characterCoins = (character.coins as { cp: number; sp: number; ep: number; gp: number; pp: number }) || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
      if (characterCoins.gp < buyPrice) {
        return res.status(400).json({ error: "Not enough gold" });
      }
      
      // Transfer ownership
      await sql`
        UPDATE crafted_items 
        SET character_id = ${characterId}, 
            is_sold = false, 
            sold_at = NULL, 
            sold_price = NULL,
            is_equipped = false
        WHERE id = ${craftedItemId}
      `;
      
      // Add to character inventory
      const inventory = (character.inventory || []) as any[];
      inventory.push({
        name: craftedItem.generated_name,
        type: craftedItem.item_type,
        description: craftedItem.description,
        properties: craftedItem.properties,
        quantity: 1,
        craftedItemId: craftedItem.id,
        craftedBy: craftedItem.crafter_name,
        rarity: craftedItem.rarity,
        isCriticalSuccess: craftedItem.is_critical_success
      });
      
      // Deduct gold
      const newCoins = { ...characterCoins, gp: characterCoins.gp - buyPrice };
      
      await storage.updateCharacter(characterId, userId!, { 
        coins: newCoins, 
        inventory: inventory 
      });
      
      res.json({
        success: true,
        itemName: craftedItem.generated_name,
        goldSpent: buyPrice,
        newBalance: newCoins,
        grinkQuote: "Grink hope you enjoy! That one made by excellent crafter-crafter!"
      });
    } catch (error) {
      console.error("Failed to buy crafted item:", error);
      res.status(500).json({ error: "Failed to complete purchase" });
    }
  });

  // Get available vendor recipes for a profession
  app.get("/api/trade/vendor/recipes/:professionSlug", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { professionSlug } = req.params;
      const { characterId } = req.query;
      const userId = req.user?.id;
      
      if (!characterId) {
        return res.status(400).json({ error: "Character ID required" });
      }
      
      const character = await storage.getCharacter(characterId as string);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      // Get all recipes for this profession that are vendor-only
      const allRecipes = getRecipesForProfession(professionSlug);
      const vendorRecipes = allRecipes.filter(r => r.source === 'vendor');
      
      // Get character's purchased recipes for this profession
      const progressResult = await sql`
        SELECT purchased_recipes FROM character_profession_progress
        WHERE character_id = ${characterId}
        AND profession_id IN (SELECT id FROM crafting_professions WHERE slug = ${professionSlug})
        LIMIT 1
      `;
      
      const purchasedRecipes = (progressResult.length > 0 && progressResult[0].purchased_recipes) 
        ? progressResult[0].purchased_recipes as string[]
        : [];
      
      // Mark which recipes are already purchased
      const recipesWithStatus = vendorRecipes.map(recipe => ({
        ...recipe,
        isPurchased: purchasedRecipes.includes(recipe.slug)
      }));
      
      res.json(recipesWithStatus);
    } catch (error) {
      console.error("Failed to get vendor recipes:", error);
      res.status(500).json({ error: "Failed to get vendor recipes" });
    }
  });

  // Purchase a vendor recipe
  app.post("/api/trade/vendor/buy-recipe", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId, recipeSlug, professionSlug } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      // Get the recipe
      const recipe = getRecipeBySlug(recipeSlug);
      if (!recipe || recipe.source !== 'vendor') {
        return res.status(404).json({ error: "Vendor recipe not found" });
      }
      
      if (!recipe.vendorPrice) {
        return res.status(400).json({ error: "Recipe has no price set" });
      }
      
      // Check if character has enough gold
      const characterCoins = (character.coins as { cp?: number; sp?: number; ep?: number; gp?: number; pp?: number }) || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
      if ((characterCoins.gp || 0) < recipe.vendorPrice) {
        return res.status(400).json({ error: "Not enough gold", required: recipe.vendorPrice, have: characterCoins.gp || 0 });
      }
      
      // Get or create profession progress
      let progressResult = await sql`
        SELECT id, purchased_recipes FROM character_profession_progress
        WHERE character_id = ${characterId}
        AND profession_id IN (SELECT id FROM crafting_professions WHERE slug = ${professionSlug})
        LIMIT 1
      `;
      
      if (progressResult.length === 0) {
        // Create profession progress first
        const professionResult = await sql`
          SELECT id FROM crafting_professions WHERE slug = ${professionSlug} LIMIT 1
        `;
        if (professionResult.length === 0) {
          return res.status(404).json({ error: "Profession not found" });
        }
        
        await sql`
          INSERT INTO character_profession_progress (character_id, profession_id, purchased_recipes)
          VALUES (${characterId}, ${professionResult[0].id}, ${JSON.stringify([recipeSlug])}::jsonb)
        `;
      } else {
        const currentPurchased = (progressResult[0].purchased_recipes as string[]) || [];
        
        // Check if already purchased
        if (currentPurchased.includes(recipeSlug)) {
          return res.status(400).json({ error: "Recipe already purchased" });
        }
        
        // Add recipe to purchased list
        const updatedPurchased = [...currentPurchased, recipeSlug];
        await sql`
          UPDATE character_profession_progress 
          SET purchased_recipes = ${JSON.stringify(updatedPurchased)}::jsonb
          WHERE id = ${progressResult[0].id}
        `;
      }
      
      // Deduct gold
      const newCoins = { ...characterCoins, gp: (characterCoins.gp || 0) - recipe.vendorPrice };
      await storage.updateCharacter(characterId, userId!, { coins: newCoins });
      
      res.json({
        success: true,
        recipeName: recipe.name,
        goldSpent: recipe.vendorPrice,
        newBalance: newCoins,
        grinkQuote: "Ahhh, secret recipe! Grink love teaching new tricks! Use well-well!"
      });
    } catch (error) {
      console.error("Failed to buy recipe:", error);
      res.status(500).json({ error: "Failed to purchase recipe" });
    }
  });

  // Get character's crafted items
  app.get("/api/trade/characters/:characterId/crafted-items", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      const craftedItems = await sql`
        SELECT * FROM crafted_items 
        WHERE character_id = ${characterId} AND is_sold = false
        ORDER BY crafted_at DESC
      `;
      
      res.json(craftedItems);
    } catch (error) {
      console.error("Failed to get crafted items:", error);
      res.status(500).json({ error: "Failed to get crafted items" });
    }
  });

  app.get("/api/trade/quests", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { level } = req.query;
      const characterLevel = level ? parseInt(level as string) : 1;
      
      const availableQuests = getQuestsForLevel(characterLevel);
      res.json(availableQuests);
    } catch (error) {
      console.error("Failed to get quests:", error);
      res.status(500).json({ error: "Failed to get quests" });
    }
  });

  app.get("/api/trade/characters/:characterId/quests", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      // Get both active quests AND quests completed in the current hour
      const currentHourStart = new Date(Math.floor(Date.now() / (1000 * 60 * 60)) * 1000 * 60 * 60);
      
      const activeQuests = await sql`
        SELECT qi.*, qc.title, qc.quest_type, qc.giver_name, qc.synopsis, qc.rewards, qc.region_slug, qc.slug as catalog_slug
        FROM quest_instances qi
        JOIN quest_catalog qc ON qi.catalog_id = qc.id
        WHERE qi.character_id = ${characterId} 
        AND (
          qi.status = 'active' 
          OR (qi.status = 'completed' AND qi.completed_at >= ${currentHourStart.toISOString()})
        )
        ORDER BY qi.started_at DESC
      `;
      
      // Enrich with reward data from objectives
      const enrichedQuests = activeQuests.map((quest: any) => {
        const rewards = quest.rewards as Array<{ type: string; value: number | string }>;
        const rewardGold = rewards?.find(r => r.type === 'gold')?.value as number || 0;
        const rewardXp = rewards?.find(r => r.type === 'professionXp')?.value as number || 0;
        
        // Determine rarity from first gather objective's material
        let rarity: MaterialRarity = 'common';
        const objectives = quest.objectives as Array<{ type: string; materialSlug?: string }>;
        if (objectives) {
          const gatherObj = objectives.find(o => o.type === 'gather' && o.materialSlug);
          if (gatherObj?.materialSlug) {
            const material = getMaterialBySlug(gatherObj.materialSlug);
            if (material) {
              rarity = material.rarity as MaterialRarity;
            }
          }
        }
        
        return {
          ...quest,
          rewardGold,
          rewardXp,
          rarity,
          regionSlug: quest.region_slug,
        };
      });
      
      res.json(enrichedQuests);
    } catch (error) {
      console.error("Failed to get character quests:", error);
      res.status(500).json({ error: "Failed to get character quests" });
    }
  });

  app.post("/api/trade/characters/:characterId/quests/accept", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const { questSlug } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      // First try to get the quest from the current quest board (dynamic quests)
      const currentHourEpoch = Math.floor(Date.now() / (1000 * 60 * 60));
      const currentBoard = await storage.getQuestBoard(characterId, currentHourEpoch);
      
      let questData: GeneratedQuestData | null = null;
      
      if (currentBoard) {
        const offeredQuests = currentBoard.offeredQuests as GeneratedQuestData[];
        questData = offeredQuests.find(q => q.slug === questSlug) || null;
      }
      
      // Fall back to static templates if not found in board
      if (!questData) {
        const staticQuest = getQuestBySlug(questSlug);
        if (staticQuest) {
          questData = {
            ...staticQuest,
            rarity: 'common' as MaterialRarity,
            materialName: '',
            rewardGold: staticQuest.rewards.find(r => r.type === 'gold')?.value as number || 25,
            rewardXp: staticQuest.rewards.find(r => r.type === 'professionXp')?.value as number || 25,
          };
        }
      }
      
      if (!questData) {
        return res.status(404).json({ error: "Quest not found" });
      }
      
      if (character.level < questData.levelMin || character.level > questData.levelMax) {
        return res.status(400).json({ error: "Character level not in quest range" });
      }
      
      // Check if quest already exists in catalog, or insert it
      let catalogResult = await sql`
        SELECT * FROM quest_catalog WHERE slug = ${questSlug} LIMIT 1
      `;
      
      if (catalogResult.length === 0) {
        catalogResult = await sql`
          INSERT INTO quest_catalog (zone_id, slug, title, quest_type, giver_name, synopsis, region_slug, objectives, rewards, level_min, level_max, repeatable, cooldown_minutes)
          VALUES (
            'bunny-berry-hills',
            ${questData.slug},
            ${questData.title},
            ${questData.questType},
            ${questData.giverName},
            ${questData.synopsis},
            ${questData.regionSlug || null},
            ${JSON.stringify(questData.objectives)}::jsonb,
            ${JSON.stringify(questData.rewards)}::jsonb,
            ${questData.levelMin},
            ${questData.levelMax},
            ${questData.repeatable},
            ${questData.cooldownMinutes}
          )
          RETURNING *
        `;
      }
      
      const catalog = catalogResult[0];
      
      const existingQuest = await sql`
        SELECT * FROM quest_instances 
        WHERE character_id = ${characterId} AND catalog_id = ${catalog.id} AND status = 'active'
        LIMIT 1
      `;
      
      if (existingQuest.length > 0) {
        return res.status(400).json({ error: "Quest already active" });
      }
      
      const objectives = questData.objectives.map(obj => ({
        ...obj,
        current: 0,
        currentProgress: 0,
        completed: false
      }));
      
      const newQuest = await sql`
        INSERT INTO quest_instances (character_id, catalog_id, objectives)
        VALUES (${characterId}, ${catalog.id}, ${JSON.stringify(objectives)}::jsonb)
        RETURNING *
      `;
      
      res.json({
        success: true,
        quest: {
          ...newQuest[0],
          title: questData.title,
          questType: questData.questType,
          giverName: questData.giverName,
          synopsis: questData.synopsis,
          rarity: questData.rarity,
          rewardGold: questData.rewardGold,
          rewardXp: questData.rewardXp,
          materialName: questData.materialName
        }
      });
    } catch (error) {
      console.error("Failed to accept quest:", error);
      res.status(500).json({ error: "Failed to accept quest" });
    }
  });

  // Complete a quest and award XP (to profession or adventure)
  app.post("/api/trade/characters/:characterId/quests/:questInstanceId/complete", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId, questInstanceId } = req.params;
      const { professionId, xpDestination } = req.body; // xpDestination: "adventure" or professionId
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      // Get the quest instance with catalog info
      const questResult = await sql`
        SELECT qi.*, qc.title, qc.rewards, qc.slug
        FROM quest_instances qi
        JOIN quest_catalog qc ON qi.catalog_id = qc.id
        WHERE qi.id = ${questInstanceId} AND qi.character_id = ${characterId} AND qi.status = 'active'
        LIMIT 1
      `;
      
      if (questResult.length === 0) {
        return res.status(404).json({ error: "Quest not found or not active" });
      }
      
      const quest = questResult[0];
      const objectives = quest.objectives as Array<{ completed: boolean }>;
      
      // Check if all objectives are completed
      const allCompleted = objectives.every(obj => obj.completed);
      if (!allCompleted) {
        return res.status(400).json({ error: "Not all objectives are completed" });
      }
      
      const rewards = quest.rewards as Array<{ type: string; value: number | string; description: string }>;
      const rewardResults: Array<{ type: string; description: string; applied: boolean }> = [];
      
      // Process each reward
      for (const reward of rewards) {
        switch (reward.type) {
          case 'gold':
            const goldAmount = typeof reward.value === 'number' ? reward.value : parseInt(reward.value);
            const currentCoins = (character.coins as any)?.gp || 0;
            await storage.updateCharacter(characterId, userId!, {
              coins: { ...(character.coins as object), gp: currentCoins + goldAmount }
            });
            rewardResults.push({ type: 'gold', description: `+${goldAmount} gold`, applied: true });
            break;
            
          case 'reputation':
            const repAmount = typeof reward.value === 'number' ? reward.value : parseInt(reward.value);
            await sql`
              UPDATE character_zone_state 
              SET camp_reputation = camp_reputation + ${repAmount}
              WHERE character_id = ${characterId}
            `;
            rewardResults.push({ type: 'reputation', description: `+${repAmount} camp reputation`, applied: true });
            break;
            
          case 'professionXp':
            const xpAmount = typeof reward.value === 'number' ? reward.value : parseInt(reward.value);
            
            // Check if XP should go to adventure (character level) or profession
            if (xpDestination === 'adventure') {
              // Add to character's adventure XP
              const currentXp = character.experience || 0;
              await storage.updateCharacter(characterId, userId!, {
                experience: currentXp + xpAmount
              });
              rewardResults.push({ 
                type: 'adventureXp', 
                description: `+${xpAmount} Adventure XP`, 
                applied: true 
              });
            } else if (professionId || xpDestination) {
              // Use xpDestination as professionId if professionId not provided
              const targetProfessionId = professionId || xpDestination;
              
              // Check if profession progress exists
              const existingProgress = await sql`
                SELECT * FROM character_profession_progress 
                WHERE character_id = ${characterId} AND profession_id = ${targetProfessionId}
                LIMIT 1
              `;
              
              if (existingProgress.length > 0) {
                await sql`
                  UPDATE character_profession_progress 
                  SET current_xp = current_xp + ${xpAmount}
                  WHERE character_id = ${characterId} AND profession_id = ${targetProfessionId}
                `;
              } else {
                await sql`
                  INSERT INTO character_profession_progress (character_id, profession_id, current_xp, rank)
                  VALUES (${characterId}, ${targetProfessionId}, ${xpAmount}, 'novice')
                `;
              }
              
              // Get profession name for feedback
              const professionResult = await sql`
                SELECT name FROM crafting_professions WHERE id = ${targetProfessionId} LIMIT 1
              `;
              const professionName = professionResult.length > 0 ? professionResult[0].name : 'profession';
              
              rewardResults.push({ 
                type: 'professionXp', 
                description: `+${xpAmount} XP to ${professionName}`, 
                applied: true 
              });
            } else {
              // No destination specified - mark as pending
              rewardResults.push({ type: 'professionXp', description: reward.description, applied: false });
              continue;
            }
            break;
            
          case 'discount':
          case 'item':
          case 'material':
          case 'recipe':
          case 'tool':
            // These require more complex handling - mark as pending
            rewardResults.push({ type: reward.type, description: reward.description, applied: false });
            break;
        }
      }
      
      // Mark quest as completed
      await sql`
        UPDATE quest_instances 
        SET status = 'completed', completed_at = NOW()
        WHERE id = ${questInstanceId}
      `;
      
      // Check if there are any professionXp rewards that weren't applied
      const pendingProfessionXp = rewardResults.find(r => r.type === 'professionXp' && !r.applied);
      
      res.json({
        success: true,
        questTitle: quest.title,
        rewards: rewardResults,
        pendingProfessionXpSelection: pendingProfessionXp !== undefined,
        message: `Quest "${quest.title}" completed!`
      });
    } catch (error) {
      console.error("Failed to complete quest:", error);
      res.status(500).json({ error: "Failed to complete quest" });
    }
  });

  // Get hourly quest board - resets every hour like biomes and vendor
  app.get("/api/trade/characters/:characterId/quest-board", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      const currentHourEpoch = Math.floor(Date.now() / (1000 * 60 * 60));
      const resetAt = (currentHourEpoch + 1) * 1000 * 60 * 60;
      
      // Check if we have a quest board for this hour using storage interface
      const existingBoard = await storage.getQuestBoard(characterId, currentHourEpoch);
      
      if (existingBoard) {
        // Return existing board - now stores full quest data as JSON
        const offeredQuests = existingBoard.offeredQuests as GeneratedQuestData[];
        
        return res.json({
          hourEpoch: currentHourEpoch,
          quests: offeredQuests,
          resetAt
        });
      }
      
      // Generate new dynamic quest board for this hour using real materials
      const generatedQuests: GeneratedQuestData[] = [];
      const numQuests = 4 + Math.floor(Math.random() * 2); // 4-5 quests
      
      // Get all regions for variety
      const allRegions = BUNNY_BERRY_REGIONS;
      
      // Generate gather quests with real materials (3-4 gather quests)
      const numGatherQuests = 3 + Math.floor(Math.random() * 2);
      const usedMaterials = new Set<string>();
      
      for (let i = 0; i < numGatherQuests; i++) {
        // Pick a random region
        const region = allRegions[Math.floor(Math.random() * allRegions.length)];
        const regionMaterials = getMaterialsForRegion(region.slug);
        
        if (regionMaterials.length === 0) continue;
        
        // Weighted random by rarity - prefer uncommon/rare for variety
        const rarityWeights: Record<MaterialRarity, number> = {
          common: 40,
          uncommon: 35,
          rare: 20,
          epic: 5,
        };
        
        // Filter out already used materials
        const availableMaterials = regionMaterials.filter(m => !usedMaterials.has(m.slug));
        if (availableMaterials.length === 0) continue;
        
        // Weighted selection
        const totalWeight = availableMaterials.reduce((sum, m) => sum + rarityWeights[m.rarity as MaterialRarity], 0);
        let roll = Math.random() * totalWeight;
        let selectedMaterial = availableMaterials[0];
        
        for (const mat of availableMaterials) {
          roll -= rarityWeights[mat.rarity as MaterialRarity];
          if (roll <= 0) {
            selectedMaterial = mat;
            break;
          }
        }
        
        usedMaterials.add(selectedMaterial.slug);
        
        const gatherQuest = generateGatherQuest(
          { 
            slug: selectedMaterial.slug, 
            name: selectedMaterial.name, 
            rarity: selectedMaterial.rarity as MaterialRarity, 
            sourceRegions: selectedMaterial.sourceRegions 
          },
          region.slug,
          region.name,
          character.level
        );
        
        generatedQuests.push(gatherQuest);
      }
      
      // Generate 1-2 explore quests
      const numExploreQuests = 1 + Math.floor(Math.random() * 2);
      const usedRegions = new Set<string>();
      
      for (let i = 0; i < numExploreQuests; i++) {
        const availableRegions = allRegions.filter(r => !usedRegions.has(r.slug));
        if (availableRegions.length === 0) break;
        
        const region = availableRegions[Math.floor(Math.random() * availableRegions.length)];
        usedRegions.add(region.slug);
        
        const exploreQuest = generateExploreQuest(region.slug, region.name, character.level);
        generatedQuests.push(exploreQuest);
      }
      
      // Shuffle the quests
      const shuffledQuests = generatedQuests.sort(() => Math.random() - 0.5);
      
      // Delete old boards for this character using storage interface
      await storage.deleteOldQuestBoards(characterId, currentHourEpoch);
      
      // Insert new board - now stores full quest data as JSON
      await storage.createQuestBoard(characterId, currentHourEpoch, shuffledQuests);
      
      res.json({
        hourEpoch: currentHourEpoch,
        quests: shuffledQuests,
        resetAt
      });
    } catch (error) {
      console.error("Failed to get quest board:", error);
      res.status(500).json({ error: "Failed to get quest board" });
    }
  });

  // Award profession XP separately (for when professionId wasn't provided during completion)
  app.post("/api/trade/characters/:characterId/profession-xp", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const { professionId, xpAmount, source } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      if (!professionId || !xpAmount) {
        return res.status(400).json({ error: "professionId and xpAmount are required" });
      }
      
      // Validate profession exists
      const professionResult = await sql`
        SELECT id, name FROM crafting_professions WHERE id = ${professionId} LIMIT 1
      `;
      
      if (professionResult.length === 0) {
        return res.status(404).json({ error: "Profession not found" });
      }
      
      const profession = professionResult[0];
      
      // Update or insert profession progress
      const existingProgress = await sql`
        SELECT * FROM character_profession_progress 
        WHERE character_id = ${characterId} AND profession_id = ${professionId}
        LIMIT 1
      `;
      
      let oldXp = 0;
      let newXp = xpAmount;
      
      if (existingProgress.length > 0) {
        oldXp = existingProgress[0].current_xp;
        newXp = oldXp + xpAmount;
        
        // Check for rank up before updating
        const rankUpResult = checkRankUp(oldXp, newXp);
        const newRank = rankUpResult.newRank.rank;
        
        await sql`
          UPDATE character_profession_progress 
          SET current_xp = ${newXp}, rank = ${newRank}
          WHERE character_id = ${characterId} AND profession_id = ${professionId}
        `;
      } else {
        await sql`
          INSERT INTO character_profession_progress (character_id, profession_id, current_xp, rank)
          VALUES (${characterId}, ${professionId}, ${xpAmount}, 'novice')
        `;
      }
      
      // Check if player ranked up
      const rankUpResult = checkRankUp(oldXp, newXp);
      
      // Get profession slug from name (for recipe lookup)
      const professionSlug = CRAFTING_PROFESSIONS.find(p => p.name === profession.name)?.slug || professionId;
      
      // Get newly unlocked recipes if ranked up
      let unlockedRecipes: { name: string; rarity: string; description: string }[] = [];
      if (rankUpResult.didRankUp) {
        // Get recipes that are available at new rank but weren't at old rank
        const newUnlocks = rankUpResult.newRank.recipeUnlocks.filter(
          r => !rankUpResult.oldRank.recipeUnlocks.includes(r)
        );
        
        const allRecipes = getRecipesForProfession(professionSlug);
        unlockedRecipes = allRecipes
          .filter(recipe => newUnlocks.includes(recipe.rarity))
          .map(recipe => ({
            name: recipe.name,
            rarity: recipe.rarity,
            description: recipe.description
          }));
      }
      
      res.json({
        success: true,
        professionName: profession.name,
        professionSlug,
        xpAwarded: xpAmount,
        totalXp: newXp,
        source: source || 'unknown',
        message: `+${xpAmount} XP awarded to ${profession.name}`,
        levelUp: rankUpResult.didRankUp ? {
          oldRank: rankUpResult.oldRank.label,
          newRank: rankUpResult.newRank.label,
          newRankDetails: rankUpResult.newRank,
          unlockedRecipes
        } : null
      });
    } catch (error) {
      console.error("Failed to award profession XP:", error);
      res.status(500).json({ error: "Failed to award profession XP" });
    }
  });

  app.post("/api/trade/characters/:characterId/adventure-xp", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const { xpAmount, source } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      if (!xpAmount || xpAmount <= 0) {
        return res.status(400).json({ error: "Valid xpAmount is required" });
      }
      
      const currentXP = character.experience || 0;
      const newXP = currentXP + xpAmount;
      
      await storage.updateCharacter(characterId, String(userId), {
        experience: newXP
      });
      
      res.json({
        success: true,
        xpAwarded: xpAmount,
        previousXP: currentXP,
        newXP: newXP,
        source: source || 'combat',
        message: `+${xpAmount} adventure XP awarded`
      });
    } catch (error) {
      console.error("Failed to award adventure XP:", error);
      res.status(500).json({ error: "Failed to award adventure XP" });
    }
  });

  app.get("/api/trade/materials", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { region, profession, rarity } = req.query;
      
      let materials = CRAFTING_MATERIALS;
      
      if (region) {
        materials = materials.filter(m => m.sourceRegions.includes(region as string));
      }
      
      if (profession) {
        materials = materials.filter(m => m.professionSlugs.includes(profession as string));
      }
      
      if (rarity) {
        materials = materials.filter(m => m.rarity === rarity);
      }
      
      res.json(materials);
    } catch (error) {
      console.error("Failed to get materials:", error);
      res.status(500).json({ error: "Failed to get materials" });
    }
  });

  app.get("/api/trade/regions/:regionSlug/materials", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { regionSlug } = req.params;
      const materials = getMaterialsForRegion(regionSlug);
      res.json(materials);
    } catch (error) {
      console.error("Failed to get region materials:", error);
      res.status(500).json({ error: "Failed to get region materials" });
    }
  });

  app.get("/api/trade/characters/:characterId/projects", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      const projects = await sql`
        SELECT cp.*, p.name as profession_name, p.slug as profession_slug, p.governing_ability
        FROM crafting_projects cp
        LEFT JOIN crafting_professions p ON cp.profession_id = p.id
        WHERE cp.character_id = ${characterId}
        ORDER BY cp.started_at DESC
      `;
      
      res.json(projects);
    } catch (error) {
      console.error("Failed to get crafting projects:", error);
      res.status(500).json({ error: "Failed to get crafting projects" });
    }
  });

  app.post("/api/trade/characters/:characterId/projects", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const { professionSlug, recipeSlug, recipeName, targetGpValue, requiredMaterials, outputItem, craftingDays, baseDC } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      const profession = getProfessionBySlug(professionSlug);
      if (!profession) {
        return res.status(400).json({ error: "Unknown profession" });
      }
      
      // Look up the recipe to get crafting days and DC if not provided
      const recipe = getRecipeBySlug(recipeSlug);
      const finalCraftingDays = craftingDays || recipe?.craftingDays || 1;
      const finalBaseDC = baseDC || recipe?.baseDC || 10;
      
      // Look up the profession UUID from the database
      const professionDb = await sql`
        SELECT id FROM crafting_professions WHERE slug = ${professionSlug} LIMIT 1
      `;
      
      if (professionDb.length === 0) {
        return res.status(400).json({ error: "Profession not found in database" });
      }
      
      const professionId = professionDb[0].id;
      
      for (const mat of requiredMaterials || []) {
        const inventoryResult = await sql`
          SELECT quantity FROM character_material_inventory 
          WHERE character_id = ${characterId} AND material_id = ${mat.materialSlug}
        `;
        
        if (inventoryResult.length === 0 || inventoryResult[0].quantity < mat.quantity) {
          return res.status(400).json({ 
            error: `Not enough ${mat.materialSlug}. Need ${mat.quantity}, have ${inventoryResult[0]?.quantity || 0}` 
          });
        }
      }
      
      for (const mat of requiredMaterials || []) {
        await sql`
          UPDATE character_material_inventory 
          SET quantity = quantity - ${mat.quantity}
          WHERE character_id = ${characterId} AND material_id = ${mat.materialSlug}
        `;
      }
      
      const newProject = await sql`
        INSERT INTO crafting_projects (
          character_id, profession_id, recipe_slug, recipe_name, 
          target_gp_value, required_materials, output_item, crafting_days, base_dc, crafting_rolls
        )
        VALUES (
          ${characterId}, ${professionId}, ${recipeSlug}, ${recipeName},
          ${targetGpValue}, ${JSON.stringify(requiredMaterials)}::jsonb, ${JSON.stringify(outputItem)}::jsonb,
          ${finalCraftingDays}, ${finalBaseDC}, '[]'::jsonb
        )
        RETURNING *
      `;
      
      res.json({
        success: true,
        project: newProject[0],
        message: `Started crafting ${recipeName}. Materials consumed. Will complete in ${finalCraftingDays} game day(s).`
      });
    } catch (error) {
      console.error("Failed to start crafting project:", error);
      res.status(500).json({ error: "Failed to start crafting project" });
    }
  });

  app.post("/api/trade/characters/:characterId/projects/:projectId/roll", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId, projectId } = req.params;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      const projectResult = await sql`
        SELECT * FROM crafting_projects WHERE id = ${projectId} AND character_id = ${characterId}
      `;
      
      if (projectResult.length === 0) {
        return res.status(404).json({ error: "Project not found" });
      }
      
      const project = projectResult[0];
      
      if (project.status !== 'in_progress') {
        return res.status(400).json({ error: "Project is not in progress" });
      }
      
      // Check if game time has passed for completion
      const startTime = new Date(project.started_at).getTime();
      const craftingDays = project.crafting_days || 1;
      const baseDC = project.base_dc || 10;
      
      // Calculate game time elapsed (1 real hour = 1 game day = 24 game hours)
      const realMillisecondsElapsed = Date.now() - startTime;
      const realHoursElapsed = realMillisecondsElapsed / (1000 * 60 * 60);
      const gameDaysElapsed = realHoursElapsed; // 1 real hour = 1 game day
      
      if (gameDaysElapsed < craftingDays) {
        const remaining = craftingDays - gameDaysElapsed;
        const remainingMinutes = Math.ceil(remaining * 60);
        return res.status(400).json({ 
          error: `Project not ready yet. ${remainingMinutes} real minutes remaining (${Math.ceil(remaining)} game days).`,
          gameDaysElapsed,
          craftingDays,
          percentComplete: Math.min(100, (gameDaysElapsed / craftingDays) * 100)
        });
      }
      
      // Look up the profession from the database by UUID
      const professionDb = await sql`
        SELECT * FROM crafting_professions WHERE id = ${project.profession_id} LIMIT 1
      `;
      
      if (professionDb.length === 0) {
        return res.status(400).json({ error: "Unknown profession" });
      }
      
      const professionData = professionDb[0];
      const governingAbility = professionData.governing_ability as string;
      
      const abilityMap: Record<string, 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'> = {
        str: 'str', dex: 'dex', con: 'con', int: 'int', wis: 'wis', cha: 'cha'
      };
      const abilityKey = abilityMap[governingAbility] || 'int';
      const abilityScore = character[abilityKey] || 10;
      const abilityMod = Math.floor((abilityScore - 10) / 2);
      const profBonus = Math.ceil(character.level / 4) + 1;
      
      const progressResult = await sql`
        SELECT * FROM character_profession_progress 
        WHERE character_id = ${characterId} AND profession_id = ${project.profession_id}
        LIMIT 1
      `;
      const rankInfo = progressResult.length > 0 ? getRankForXp(progressResult[0].current_xp) : getRankForXp(0);
      const rankBonus = rankInfo.bonus;
      
      // Auto-roll all daily crafting checks
      const allRolls: Array<{
        day: number;
        d20: number;
        total: number;
        dc: number;
        outcome: 'critical_success' | 'success' | 'failure' | 'critical_failure';
        narrative: string;
      }> = [];
      
      let successCount = 0;
      let criticalSuccessCount = 0;
      let criticalFailureCount = 0;
      
      for (let day = 1; day <= craftingDays; day++) {
        const d20Roll = Math.floor(Math.random() * 20) + 1;
        const totalRoll = d20Roll + abilityMod + profBonus + rankBonus;
        
        let outcome: 'critical_success' | 'success' | 'failure' | 'critical_failure';
        let narrative = '';
        
        if (d20Roll === 20) {
          outcome = 'critical_success';
          narrative = 'Exceptional work! Your craftsmanship exceeds expectations.';
          successCount++;
          criticalSuccessCount++;
        } else if (d20Roll === 1) {
          outcome = 'critical_failure';
          narrative = 'A terrible mishap! Progress is lost.';
          criticalFailureCount++;
        } else if (totalRoll >= baseDC) {
          outcome = 'success';
          narrative = 'Solid progress on your project.';
          successCount++;
        } else {
          outcome = 'failure';
          narrative = 'Slow going, but you make a little headway.';
        }
        
        allRolls.push({
          day,
          d20: d20Roll,
          total: totalRoll,
          dc: baseDC,
          outcome,
          narrative
        });
        
        // Store each roll as an event
        await sql`
          INSERT INTO crafting_project_events (
            project_id, roll_value, modifiers, total_roll, dc, outcome, progress_delta, material_loss, narrative_text
          )
          VALUES (
            ${projectId}, ${d20Roll}, 
            ${JSON.stringify({ ability: abilityMod, proficiency: profBonus, rank: rankBonus })}::jsonb,
            ${totalRoll}, ${baseDC}, ${outcome}, 0, null, ${narrative}
          )
        `;
      }
      
      // Determine overall success: need at least half the days to be successful
      const requiredSuccesses = Math.ceil(craftingDays / 2);
      const isOverallSuccess = successCount >= requiredSuccesses;
      const hasCriticalSuccess = criticalSuccessCount > 0;
      const hasCriticalFailure = criticalFailureCount > 0 && !isOverallSuccess;
      
      const targetValue = project.target_gp_value as number;
      let status: string;
      let completedAt = null;
      let criticalBonus = project.critical_bonus;
      let finalOutcome: string;
      let xpGain = 0;
      let createdItem: any = null;
      
      if (isOverallSuccess) {
        status = 'completed';
        completedAt = new Date();
        finalOutcome = hasCriticalSuccess ? 'masterwork' : 'success';
        
        if (hasCriticalSuccess) {
          criticalBonus = 'enhanced_quality';
        }
        
        // Award XP
        xpGain = Math.floor(targetValue * 0.5);
        if (progressResult.length > 0) {
          await sql`
            UPDATE character_profession_progress 
            SET current_xp = current_xp + ${xpGain}, 
                total_crafted = total_crafted + 1,
                last_craft_at = NOW()
            WHERE character_id = ${characterId} AND profession_id = ${project.profession_id}
          `;
        } else {
          await sql`
            INSERT INTO character_profession_progress (character_id, profession_id, current_xp, total_crafted, last_craft_at)
            VALUES (${characterId}, ${project.profession_id}, ${xpGain}, 1, NOW())
          `;
        }
        
        // Create the item
        const outputItem = project.output_item as any;
        if (outputItem) {
          const recipe = getRecipeBySlug(project.recipe_slug as string);
          const rarity = recipe?.rarity || 'common';
          const professionSlug = professionData.slug;
          const materialsUsed = project.required_materials as any[];
          const primaryMaterial = materialsUsed.length > 0 ? materialsUsed[0].materialSlug : undefined;
          
          const generatedName = generateCraftedItemName(outputItem.name || project.recipe_name, {
            rarity,
            professionSlug,
            primaryMaterial,
            isCriticalSuccess: hasCriticalSuccess,
            crafterName: character.name,
            rankLabel: rankInfo.label
          });
          
          await sql`
            INSERT INTO crafted_items (
              character_id, crafter_name, profession_slug, recipe_slug, 
              generated_name, base_name, rarity, item_type, description,
              properties, gp_value, is_critical_success, critical_bonus,
              materials_used
            )
            VALUES (
              ${characterId}, ${character.name}, ${professionSlug}, ${project.recipe_slug},
              ${generatedName.fullName}, ${outputItem.name || project.recipe_name}, ${rarity}, 
              ${outputItem.type || 'gear'}, ${generatedName.displayDescription},
              ${JSON.stringify(outputItem.properties || {})}::jsonb, ${targetValue},
              ${hasCriticalSuccess}, ${criticalBonus || null},
              ${JSON.stringify(materialsUsed)}::jsonb
            )
          `;
          
          // For weapons, extract properties from the original recipe description
          // E.g., "1d4 piercing, finesse, light" -> { finesse: true, light: true }
          const originalDesc = outputItem.description || '';
          const weaponProperties: string[] = [];
          const propertyKeywords = ['finesse', 'light', 'heavy', 'two-handed', 'versatile', 'thrown', 'ammunition', 'reach', 'loading', 'special'];
          for (const prop of propertyKeywords) {
            if (originalDesc.toLowerCase().includes(prop)) {
              weaponProperties.push(prop);
            }
          }
          
          // Merge properties: keep existing damage/damageType and add weapon properties
          const mergedProperties = {
            ...(outputItem.properties || {}),
          };
          if (weaponProperties.length > 0) {
            (mergedProperties as any).weaponProperties = weaponProperties;
          }
          
          // Map item type to category for equipment slot detection
          const typeToCategory: Record<string, string> = {
            'weapon': 'weapon',
            'armor': 'armor',
            'shield': 'shield',
            'ring': 'ring',
            'amulet': 'wondrousItem',
            'potion': 'potion',
            'scroll': 'scroll',
            'wand': 'wand',
            'rod': 'rod',
            'staff': 'staff',
          };
          const itemCategory = typeToCategory[outputItem.type] || outputItem.type;
          
          createdItem = {
            ...outputItem,
            name: generatedName.fullName,
            // Preserve original description for weapon properties detection, append crafter info
            description: outputItem.type === 'weapon' 
              ? `${originalDesc}. Crafted by: ${character.name}`
              : generatedName.displayDescription,
            category: itemCategory,
            subtype: outputItem.type,
            properties: mergedProperties,
            quantity: 1,
            source: `crafted:${professionSlug}`,
            quality: hasCriticalSuccess ? 'masterwork' : 'standard',
            craftedBy: character.name,
            rarity
          };
          
          const currentInventory = (character.inventory || []) as any[];
          currentInventory.push(createdItem);
          await storage.updateCharacter(characterId, userId!, { inventory: currentInventory });
        }
      } else {
        status = 'failed';
        completedAt = new Date();
        finalOutcome = hasCriticalFailure ? 'catastrophic_failure' : 'failure';
        
        // On failure, return some materials
        const materialsUsed = project.required_materials as any[];
        const returnPercent = hasCriticalFailure ? 0.25 : 0.5;
        
        for (const mat of materialsUsed) {
          const returnQty = Math.max(1, Math.floor(mat.quantity * returnPercent));
          await sql`
            UPDATE character_material_inventory 
            SET quantity = quantity + ${returnQty}
            WHERE character_id = ${characterId} AND material_id = ${mat.materialSlug}
          `;
        }
      }
      
      // Update project status
      await sql`
        UPDATE crafting_projects 
        SET status = ${status},
            completed_at = ${completedAt},
            progress_percent = 100,
            critical_bonus = ${criticalBonus},
            crafting_rolls = ${JSON.stringify(allRolls)}::jsonb
        WHERE id = ${projectId}
      `;
      
      // Build summary
      const summary = {
        recipeName: project.recipe_name,
        craftingDays,
        rolls: allRolls,
        bonuses: {
          abilityMod,
          abilityName: governingAbility.toUpperCase(),
          profBonus,
          rankBonus,
          rankLabel: rankInfo.label,
          totalBonus: abilityMod + profBonus + rankBonus
        },
        dc: baseDC,
        successCount,
        requiredSuccesses,
        criticalSuccessCount,
        criticalFailureCount,
        isOverallSuccess,
        finalOutcome,
        xpGain,
        createdItem,
        materialsReturned: !isOverallSuccess ? (hasCriticalFailure ? '25%' : '50%') : null
      };
      
      res.json({
        success: true,
        completed: true,
        isOverallSuccess,
        summary,
        narrativeText: isOverallSuccess 
          ? (hasCriticalSuccess 
            ? `Masterwork complete! Your ${project.recipe_name} is of exceptional quality.`
            : `Success! You've completed crafting ${project.recipe_name}.`)
          : (hasCriticalFailure 
            ? `Catastrophic failure! The ${project.recipe_name} is ruined, and most materials are lost.`
            : `Unfortunately, the ${project.recipe_name} could not be completed. Some materials were salvaged.`)
      });
    } catch (error) {
      console.error("Failed to complete crafting project:", error);
      res.status(500).json({ error: "Failed to complete crafting project" });
    }
  });

  // Abandon/cancel a crafting project with failure severity roll for material return
  app.post("/api/trade/characters/:characterId/projects/:projectId/abandon", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId, projectId } = req.params;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      const projectResult = await sql`
        SELECT * FROM crafting_projects WHERE id = ${projectId} AND character_id = ${characterId}
      `;
      
      if (projectResult.length === 0) {
        return res.status(404).json({ error: "Project not found" });
      }
      
      const project = projectResult[0];
      
      if (project.status !== 'in_progress') {
        return res.status(400).json({ error: "Project is not in progress" });
      }
      
      // Roll for failure severity (d20)
      // 1-5: Critical failure - lose all materials
      // 6-10: Major failure - return 25% of materials
      // 11-15: Minor failure - return 50% of materials
      // 16-19: Salvage - return 75% of materials
      // 20: Lucky salvage - return 100% of materials
      const d20Roll = Math.floor(Math.random() * 20) + 1;
      
      let severityLabel: string;
      let returnPercent: number;
      let narrativeText: string;
      
      if (d20Roll === 20) {
        severityLabel = 'lucky_salvage';
        returnPercent = 100;
        narrativeText = 'Incredible luck! You salvage all your materials.';
      } else if (d20Roll >= 16) {
        severityLabel = 'salvage';
        returnPercent = 75;
        narrativeText = 'You carefully disassemble the project and salvage most materials.';
      } else if (d20Roll >= 11) {
        severityLabel = 'minor_failure';
        returnPercent = 50;
        narrativeText = 'A disappointing setback. You recover half of your materials.';
      } else if (d20Roll >= 6) {
        severityLabel = 'major_failure';
        returnPercent = 25;
        narrativeText = 'Significant loss. Only a quarter of materials can be salvaged.';
      } else {
        severityLabel = 'critical_failure';
        returnPercent = 0;
        narrativeText = 'Catastrophic failure! All materials are lost in the attempt.';
      }
      
      // Return materials based on severity
      const requiredMaterials = (project.required_materials || []) as Array<{ materialSlug: string; quantity: number }>;
      const returnedMaterials: Array<{ materialSlug: string; quantity: number }> = [];
      
      for (const mat of requiredMaterials) {
        const returnQuantity = Math.floor(mat.quantity * (returnPercent / 100));
        if (returnQuantity > 0) {
          // Check if material exists in inventory
          const existingResult = await sql`
            SELECT quantity FROM character_material_inventory 
            WHERE character_id = ${characterId} AND material_id = ${mat.materialSlug}
          `;
          
          if (existingResult.length > 0) {
            await sql`
              UPDATE character_material_inventory 
              SET quantity = quantity + ${returnQuantity}
              WHERE character_id = ${characterId} AND material_id = ${mat.materialSlug}
            `;
          } else {
            await sql`
              INSERT INTO character_material_inventory (character_id, material_id, quantity)
              VALUES (${characterId}, ${mat.materialSlug}, ${returnQuantity})
            `;
          }
          
          returnedMaterials.push({ materialSlug: mat.materialSlug, quantity: returnQuantity });
        }
      }
      
      // Update project status
      await sql`
        UPDATE crafting_projects 
        SET status = 'failed', completed_at = NOW()
        WHERE id = ${projectId}
      `;
      
      // Log the abandonment event
      await sql`
        INSERT INTO crafting_project_events (
          project_id, roll_value, modifiers, total_roll, dc, outcome, progress_delta, material_loss, narrative_text
        )
        VALUES (
          ${projectId}, ${d20Roll}, 
          ${JSON.stringify({ type: 'abandon' })}::jsonb,
          ${d20Roll}, 0, ${severityLabel}, 0, 
          ${JSON.stringify({ returned: returnedMaterials, returnPercent })}::jsonb, 
          ${narrativeText}
        )
      `;
      
      res.json({
        success: true,
        roll: d20Roll,
        severity: severityLabel,
        returnPercent,
        returnedMaterials,
        narrativeText
      });
    } catch (error) {
      console.error("Failed to abandon crafting project:", error);
      res.status(500).json({ error: "Failed to abandon project" });
    }
  });

  app.post("/api/trade/characters/:characterId/professions/:professionSlug/learn", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId, professionSlug } = req.params;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      const profession = getProfessionBySlug(professionSlug);
      if (!profession) {
        return res.status(400).json({ error: "Unknown profession" });
      }
      
      // Look up the profession UUID from the database by slug
      const professionDb = await sql`
        SELECT id FROM crafting_professions WHERE slug = ${professionSlug} LIMIT 1
      `;
      
      if (professionDb.length === 0) {
        return res.status(400).json({ error: "Profession not found in database" });
      }
      
      const professionId = professionDb[0].id;
      
      const existingProgress = await sql`
        SELECT * FROM character_profession_progress 
        WHERE character_id = ${characterId} AND profession_id = ${professionId}
        LIMIT 1
      `;
      
      if (existingProgress.length > 0) {
        return res.status(400).json({ error: "Already learning this profession" });
      }
      
      await sql`
        INSERT INTO character_profession_progress (character_id, profession_id, rank, current_xp)
        VALUES (${characterId}, ${professionId}, 'novice', 0)
      `;
      
      res.json({
        success: true,
        message: `You have begun learning ${profession.name}!`,
        profession
      });
    } catch (error) {
      console.error("Failed to learn profession:", error);
      res.status(500).json({ error: "Failed to learn profession" });
    }
  });

  // =====================================================
  // ADVANCED TRADE SKILL FEATURES
  // =====================================================

  // Get time state for a character in a zone
  app.get("/api/trade/characters/:characterId/time-state", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      let timeState = await sql`
        SELECT * FROM trade_zone_time_state 
        WHERE character_id = ${characterId} AND zone_id = 'bunny-berry-hills'
        LIMIT 1
      `;
      
      if (timeState.length === 0) {
        timeState = await sql`
          INSERT INTO trade_zone_time_state (
            zone_id, character_id, current_hour, current_day, weather, moon_phase
          )
          VALUES ('bunny-berry-hills', ${characterId}, 8, 1, 'clear', 'new')
          RETURNING *
        `;
      }
      
      res.json(timeState[0]);
    } catch (error) {
      console.error("Failed to get time state:", error);
      res.status(500).json({ error: "Failed to get time state" });
    }
  });

  // Advance time (for actions like crafting, resting, gathering)
  app.post("/api/trade/characters/:characterId/advance-time", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const { hours } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      const hoursToAdvance = Math.min(Math.max(1, hours || 1), 24);
      
      let timeState = await sql`
        SELECT * FROM trade_zone_time_state 
        WHERE character_id = ${characterId} AND zone_id = 'bunny-berry-hills'
        LIMIT 1
      `;
      
      if (timeState.length === 0) {
        return res.status(400).json({ error: "No time state found" });
      }
      
      const current = timeState[0];
      let newHour = (current.current_hour as number) + hoursToAdvance;
      let newDay = current.current_day as number;
      let dayChanged = false;
      
      while (newHour >= 24) {
        newHour -= 24;
        newDay++;
        dayChanged = true;
      }
      
      // Roll new weather on day change
      const weatherRoll = Math.random() * 100;
      let newWeather = current.weather;
      if (dayChanged) {
        if (weatherRoll < 50) newWeather = 'clear';
        else if (weatherRoll < 70) newWeather = 'rainy';
        else if (weatherRoll < 85) newWeather = 'foggy';
        else if (weatherRoll < 95) newWeather = 'windy';
        else newWeather = 'stormy';
      }
      
      // Calculate moon phase
      const moonPhases = ['new', 'waxing', 'full', 'waning'];
      const moonPhase = moonPhases[Math.floor((newDay % 28) / 7)];
      
      await sql`
        UPDATE trade_zone_time_state 
        SET current_hour = ${newHour}, 
            current_day = ${newDay},
            weather = ${newWeather},
            moon_phase = ${moonPhase},
            updated_at = NOW()
        WHERE character_id = ${characterId} AND zone_id = 'bunny-berry-hills'
      `;
      
      res.json({
        success: true,
        currentHour: newHour,
        currentDay: newDay,
        weather: newWeather,
        moonPhase,
        dayChanged
      });
    } catch (error) {
      console.error("Failed to advance time:", error);
      res.status(500).json({ error: "Failed to advance time" });
    }
  });

  // Get vendor loyalty for a character
  app.get("/api/trade/characters/:characterId/vendor-loyalty/:vendorSlug", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId, vendorSlug } = req.params;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      const vendorResult = await sql`
        SELECT * FROM vendor_profiles WHERE slug = ${vendorSlug} LIMIT 1
      `;
      
      if (vendorResult.length === 0) {
        return res.status(404).json({ error: "Vendor not found" });
      }
      
      const vendor = vendorResult[0];
      
      let loyalty = await sql`
        SELECT * FROM vendor_loyalty 
        WHERE vendor_id = ${vendor.id} AND character_id = ${characterId}
        LIMIT 1
      `;
      
      if (loyalty.length === 0) {
        loyalty = await sql`
          INSERT INTO vendor_loyalty (vendor_id, character_id, loyalty_points)
          VALUES (${vendor.id}, ${characterId}, 0)
          RETURNING *
        `;
      }
      
      // Calculate loyalty tier and bonuses
      const points = loyalty[0].loyalty_points as number;
      let tier = 'stranger';
      let bonuses: any = {};
      
      if (points >= 50) {
        tier = 'honored';
        bonuses = { priceDiscount: 10, freeAppraisal: true, marginBonus: 2 };
      } else if (points >= 25) {
        tier = 'friendly';
        bonuses = { priceDiscount: 5, freeAppraisal: true };
      } else if (points >= 10) {
        tier = 'acquaintance';
        bonuses = { priceDiscount: 2 };
      }
      
      res.json({
        ...loyalty[0],
        tier,
        bonuses
      });
    } catch (error) {
      console.error("Failed to get vendor loyalty:", error);
      res.status(500).json({ error: "Failed to get vendor loyalty" });
    }
  });

  // Start a haggling session
  app.post("/api/trade/characters/:characterId/haggle/start", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const { itemName, basePrice, isBuying } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      const vendorResult = await sql`
        SELECT * FROM vendor_profiles WHERE slug = 'grink' LIMIT 1
      `;
      if (vendorResult.length === 0) {
        return res.status(404).json({ error: "Vendor not found" });
      }
      const vendor = vendorResult[0];
      
      // Get loyalty
      let loyalty = await sql`
        SELECT * FROM vendor_loyalty 
        WHERE vendor_id = ${vendor.id} AND character_id = ${characterId}
        LIMIT 1
      `;
      const loyaltyPoints = loyalty.length > 0 ? loyalty[0].loyalty_points as number : 0;
      
      // Starting price percent
      const startPercent = isBuying ? 100 : 40;
      const currentPrice = Math.round(basePrice * startPercent / 100);
      
      const session = await sql`
        INSERT INTO haggle_sessions (
          vendor_id, character_id, item_name, base_price, current_price, 
          price_percent, is_buying, loyalty_before
        )
        VALUES (
          ${vendor.id}, ${characterId}, ${itemName}, ${basePrice}, ${currentPrice},
          ${startPercent}, ${isBuying}, ${loyaltyPoints}
        )
        RETURNING *
      `;
      
      res.json({
        success: true,
        session: session[0],
        grinkGreeting: loyaltyPoints >= 10 
          ? "Ahh, old friend return! Special price for you!" 
          : "Ooh, shiny-shiny! What ya got for Grink?"
      });
    } catch (error) {
      console.error("Failed to start haggle session:", error);
      res.status(500).json({ error: "Failed to start haggle session" });
    }
  });

  // Make a haggle roll
  app.post("/api/trade/characters/:characterId/haggle/:sessionId/roll", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId, sessionId } = req.params;
      const { skill } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      const sessionResult = await sql`
        SELECT * FROM haggle_sessions WHERE id = ${sessionId} AND character_id = ${characterId}
      `;
      
      if (sessionResult.length === 0) {
        return res.status(404).json({ error: "Haggle session not found" });
      }
      
      const session = sessionResult[0];
      
      if (session.status !== 'in_progress') {
        return res.status(400).json({ error: "Session is not in progress" });
      }
      
      if ((session.current_round as number) >= (session.max_rounds as number)) {
        return res.status(400).json({ error: "Maximum rounds reached" });
      }
      
      // Get skill modifier
      const skillMods: Record<string, 'cha' | 'cha' | 'cha'> = {
        persuasion: 'cha', deception: 'cha', intimidation: 'cha'
      };
      const skillKey = skillMods[skill] || 'cha';
      const abilityScore = character[skillKey] || 10;
      const abilityMod = Math.floor((abilityScore - 10) / 2);
      const profBonus = Math.ceil(character.level / 4) + 1;
      
      // Player roll
      const playerRoll = Math.floor(Math.random() * 20) + 1;
      const playerTotal = playerRoll + abilityMod + profBonus;
      
      // Grink roll (advantage)
      const grinkRoll1 = Math.floor(Math.random() * 20) + 1;
      const grinkRoll2 = Math.floor(Math.random() * 20) + 1;
      const grinkRoll = Math.max(grinkRoll1, grinkRoll2);
      const grinkMod = 6;
      const grinkTotal = grinkRoll + grinkMod;
      
      const margin = playerTotal - grinkTotal;
      
      // Determine price adjustment
      let priceAdjustment = 0;
      let responseType = 'stalemate';
      let loyaltyChange = 0;
      
      if (margin >= 10) {
        priceAdjustment = 25;
        responseType = 'crit_success';
        loyaltyChange = 2;
      } else if (margin >= 5) {
        priceAdjustment = 15;
        responseType = 'success';
        loyaltyChange = 1;
      } else if (margin >= 1) {
        priceAdjustment = 10;
        responseType = 'success';
        loyaltyChange = 1;
      } else if (margin >= -4) {
        priceAdjustment = 0;
        responseType = 'stalemate';
      } else if (margin >= -9) {
        priceAdjustment = -10;
        responseType = 'failure';
      } else {
        priceAdjustment = -25;
        responseType = 'crit_failure';
        loyaltyChange = -1;
      }
      
      const isBuying = session.is_buying as boolean;
      let newPricePercent = session.price_percent as number;
      if (isBuying) {
        newPricePercent = Math.max(50, newPricePercent - priceAdjustment);
      } else {
        newPricePercent = Math.min(100, newPricePercent + priceAdjustment);
      }
      
      const newPrice = Math.round((session.base_price as number) * newPricePercent / 100);
      const newRound = (session.current_round as number) + 1;
      
      // Update session
      const rounds = (session.rounds as any[]) || [];
      rounds.push({
        roundNumber: newRound,
        playerSkill: skill,
        playerRoll,
        playerTotal,
        grinkRoll,
        grinkTotal,
        margin,
        priceAdjustment
      });
      
      await sql`
        UPDATE haggle_sessions 
        SET current_round = ${newRound},
            rounds = ${JSON.stringify(rounds)}::jsonb,
            price_percent = ${newPricePercent},
            current_price = ${newPrice}
        WHERE id = ${sessionId}
      `;
      
      // Grink responses
      const grinkResponses: Record<string, string[]> = {
        crit_success: ["Heh-heh! You twist Grink's ear good—take extra shiny!", "Grink's grandmother weep from her burrow at this deal!"],
        success: ["Ooh, fine-fine! Grink budge little.", "You haggle like medium bunny—not bad!"],
        stalemate: ["Stalemate! Grink no move.", "We both stubborn like old goat. Price stay."],
        failure: ["Ha! You haggle like baby bunny—Grink laugh!", "Grink smell weakness! Price go up!"],
        crit_failure: ["No deal! Grink kick you out!", "You insult Grink's honor! Get out of cart!"]
      };
      
      const responses = grinkResponses[responseType] || grinkResponses.stalemate;
      const grinkResponse = responses[Math.floor(Math.random() * responses.length)];
      
      res.json({
        success: true,
        round: newRound,
        playerRoll,
        playerTotal,
        grinkRoll,
        grinkTotal,
        margin,
        priceAdjustment,
        newPricePercent,
        newPrice,
        responseType,
        grinkResponse,
        loyaltyChange,
        roundsRemaining: (session.max_rounds as number) - newRound
      });
    } catch (error) {
      console.error("Failed to process haggle roll:", error);
      res.status(500).json({ error: "Failed to process haggle roll" });
    }
  });

  // Accept/complete haggle session
  app.post("/api/trade/characters/:characterId/haggle/:sessionId/accept", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId, sessionId } = req.params;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      const sessionResult = await sql`
        SELECT * FROM haggle_sessions WHERE id = ${sessionId} AND character_id = ${characterId}
      `;
      
      if (sessionResult.length === 0) {
        return res.status(404).json({ error: "Haggle session not found" });
      }
      
      const session = sessionResult[0];
      
      // Update loyalty
      const vendorId = session.vendor_id;
      const rounds = (session.rounds as any[]) || [];
      const totalLoyaltyChange = rounds.reduce((sum: number, r: any) => {
        if (r.margin >= 10) return sum + 2;
        if (r.margin >= 1) return sum + 1;
        if (r.margin <= -10) return sum - 1;
        return sum;
      }, 0);
      
      await sql`
        UPDATE vendor_loyalty 
        SET loyalty_points = GREATEST(0, loyalty_points + ${totalLoyaltyChange}),
            total_transactions = total_transactions + 1,
            last_interaction = NOW()
        WHERE vendor_id = ${vendorId} AND character_id = ${characterId}
      `;
      
      await sql`
        UPDATE haggle_sessions 
        SET status = 'accepted',
            loyalty_after = ${(session.loyalty_before as number) + totalLoyaltyChange},
            completed_at = NOW()
        WHERE id = ${sessionId}
      `;
      
      res.json({
        success: true,
        finalPrice: session.current_price,
        loyaltyChange: totalLoyaltyChange,
        grinkQuote: totalLoyaltyChange > 0 
          ? "Good deal! Grink like doing business with you!"
          : "Mmm, deal is deal. Come back soon, friend-friend!"
      });
    } catch (error) {
      console.error("Failed to accept haggle:", error);
      res.status(500).json({ error: "Failed to accept haggle" });
    }
  });

  // Get profession actions
  app.get("/api/trade/professions/:professionSlug/actions", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { professionSlug } = req.params;
      
      const professionActions: Record<string, any[]> = {
        alchemist: [
          { id: 'mix-reagent', name: 'Mix Reagent', description: 'Select a base acid or poison to mix', effect: 'Choose output type' },
          { id: 'distill', name: 'Distill', description: 'Accelerates magical brews', effect: '+2 gp progress on success' },
          { id: 'test-vial', name: 'Test Vial', description: 'Insight DC 12 to preview outcome', effect: 'See next roll result tier' },
        ],
        brewer: [
          { id: 'ferment-batch', name: 'Ferment Batch', description: 'Sets aging timer for quality', effect: '+1d4 days for +1 quality tier' },
          { id: 'taste-test', name: 'Taste Test', description: 'Wis check for flavor adjustment', effect: '+1 to next craft roll' },
          { id: 'bottle', name: 'Bottle', description: 'Package for sale or Grink', effect: 'Ready for vendor' },
        ],
        smith: [
          { id: 'hammer-strike', name: 'Hammer Strike', description: 'Shape metal with force', effect: 'Standard forging progress' },
          { id: 'quench', name: 'Quench', description: 'Temper in water or oil', effect: '+1 durability' },
          { id: 'sharpen', name: 'Sharpen', description: 'Hone edges', effect: '+1 to attack rolls (weapons)' },
        ],
        carpenter: [
          { id: 'cut-lumber', name: 'Cut Lumber', description: 'Size wood into planks or beams', effect: 'Prepare materials' },
          { id: 'assemble-frame', name: 'Assemble Frame', description: 'Build base for combos', effect: 'Enable multi-profession project' },
          { id: 'sand-finish', name: 'Sand Finish', description: 'Polish the work', effect: '+1 quality, +2 gp sell value' },
        ],
        cook: [
          { id: 'prep-ingredients', name: 'Prep Ingredients', description: 'Chop and dice for faster cooking', effect: '-1 day craft time' },
          { id: 'season', name: 'Season', description: 'Add herbs for flavor', effect: 'Wis check for +1 buff tier' },
          { id: 'plate-serve', name: 'Plate & Serve', description: 'Distribute servings', effect: 'Split meal into portions' },
        ],
        jeweler: [
          { id: 'cut-facet', name: 'Cut Facet', description: 'Shape gem for maximum brilliance', effect: '+25% gem value' },
          { id: 'set-stone', name: 'Set Stone', description: 'Attach gem to item', effect: 'Enable enchantment slot' },
          { id: 'polish', name: 'Polish', description: 'Final shine', effect: '+10% sell price' },
        ],
        leatherworker: [
          { id: 'tan-hide', name: 'Tan Hide', description: 'Soften pelts for working', effect: 'Prepare leather material' },
          { id: 'cut-pattern', name: 'Cut Pattern', description: 'Shape armor or pouch', effect: 'Define item type' },
          { id: 'dye-leather', name: 'Dye Leather', description: 'Color for camouflage', effect: '+1 Stealth in matching terrain' },
        ],
        weaver: [
          { id: 'spin-thread', name: 'Spin Thread', description: 'Prepare fibers for weaving', effect: 'Create thread from fiber' },
          { id: 'loom-weave', name: 'Loom Weave', description: 'Create cloth patterns', effect: 'Weave fabric' },
          { id: 'hem-edge', name: 'Hem Edge', description: 'Finish garment edges', effect: '+1 durability' },
        ],
        herbalist: [
          { id: 'identify-plant', name: 'Identify Plant', description: 'Nature check to identify herb', effect: 'Reveal properties' },
          { id: 'dry-bundle', name: 'Dry Bundle', description: 'Preserve herbs for storage', effect: 'Extend shelf life' },
          { id: 'infuse-oil', name: 'Infuse Oil', description: 'Create oil base for salves', effect: 'Prepare for healing items' },
        ],
      };
      
      const actions = professionActions[professionSlug] || [];
      res.json(actions);
    } catch (error) {
      console.error("Failed to get profession actions:", error);
      res.status(500).json({ error: "Failed to get profession actions" });
    }
  });

  // Get material nodes for a hex
  app.get("/api/trade/characters/:characterId/nodes", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const { hexQ, hexR } = req.query;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      let query = sql`
        SELECT * FROM material_nodes 
        WHERE zone_id = 'bunny-berry-hills' AND depleted = false
      `;
      
      if (hexQ && hexR) {
        query = sql`
          SELECT * FROM material_nodes 
          WHERE zone_id = 'bunny-berry-hills' AND hex_q = ${parseInt(hexQ as string)} AND hex_r = ${parseInt(hexR as string)} AND depleted = false
        `;
      }
      
      const nodes = await query;
      res.json(nodes);
    } catch (error) {
      console.error("Failed to get material nodes:", error);
      res.status(500).json({ error: "Failed to get material nodes" });
    }
  });

  // Get active daily events
  app.get("/api/trade/zones/:zoneSlug/events", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { zoneSlug } = req.params;
      
      const events = await sql`
        SELECT * FROM trade_daily_events 
        WHERE zone_id = ${zoneSlug} AND is_active = true
        ORDER BY start_day DESC
      `;
      
      res.json(events);
    } catch (error) {
      console.error("Failed to get daily events:", error);
      res.status(500).json({ error: "Failed to get daily events" });
    }
  });

  // Get all quests including expanded templates
  app.get("/api/trade/quests/all", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { level } = req.query;
      const characterLevel = level ? parseInt(level as string) : 1;
      
      // Combine base and expanded quests
      const allQuests = [...QUEST_TEMPLATES];
      
      // Filter by level
      const eligibleQuests = allQuests.filter(q => 
        characterLevel >= q.levelMin && characterLevel <= q.levelMax
      );
      
      res.json(eligibleQuests);
    } catch (error) {
      console.error("Failed to get all quests:", error);
      res.status(500).json({ error: "Failed to get all quests" });
    }
  });

  // Add material to character's inventory (for region exploration)
  app.post("/api/trade/characters/:characterId/add-material", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const { materialId, quantity } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      if (!materialId || !quantity || quantity <= 0) {
        return res.status(400).json({ error: "Invalid material or quantity" });
      }
      
      // Validate material exists
      const material = getMaterialBySlug(materialId);
      if (!material) {
        return res.status(404).json({ error: "Material not found" });
      }
      
      // Sanitize quantity to prevent exploits
      const sanitizedQuantity = Math.min(Math.max(1, Math.floor(quantity)), 10);
      
      // Check if character already has this material
      const existing = await sql`
        SELECT * FROM character_material_inventory 
        WHERE character_id = ${characterId} AND material_id = ${materialId}
        LIMIT 1
      `;
      
      if (existing.length > 0) {
        await sql`
          UPDATE character_material_inventory 
          SET quantity = quantity + ${sanitizedQuantity}
          WHERE character_id = ${characterId} AND material_id = ${materialId}
        `;
      } else {
        await sql`
          INSERT INTO character_material_inventory (character_id, material_id, quantity)
          VALUES (${characterId}, ${materialId}, ${sanitizedQuantity})
        `;
      }
      
      // Update gather quest progress
      const activeGatherQuests = await sql`
        SELECT qi.id, qi.objectives
        FROM quest_instances qi
        JOIN quest_catalog qc ON qi.catalog_id = qc.id
        WHERE qi.character_id = ${characterId}
          AND qi.status = 'active'
          AND qc.quest_type = 'gather'
      `;
      
      let questUpdated = false;
      const materialIdLower = materialId.toLowerCase();
      
      for (const quest of activeGatherQuests) {
        let objectives = quest.objectives;
        if (typeof objectives === 'string') {
          objectives = JSON.parse(objectives);
        }
        
        let updated = false;
        for (const obj of objectives) {
          if (obj.type === 'gather' && !obj.completed) {
            const questMaterial = (obj.materialSlug || obj.target || '').toLowerCase();
            if (questMaterial === materialIdLower) {
              obj.currentProgress = (obj.currentProgress || 0) + sanitizedQuantity;
              if (obj.currentProgress >= obj.quantity) {
                obj.completed = true;
              }
              updated = true;
            }
          }
        }
        
        if (updated) {
          await sql`
            UPDATE quest_instances
            SET objectives = ${JSON.stringify(objectives)}::jsonb
            WHERE id = ${quest.id}
          `;
          questUpdated = true;
        }
      }
      
      res.json({ success: true, materialId, quantity: sanitizedQuantity, questUpdated });
    } catch (error) {
      console.error("Failed to add material:", error);
      res.status(500).json({ error: "Failed to add material" });
    }
  });

  // ==================== REGION EXPLORATION ENDPOINTS ====================

  // Helper: Check if hex is within radius-24 hexagonal map (centered at 0,0)
  const isValidHexCoord = (q: number, r: number, radius: number = 24): boolean => {
    const s = -q - r;
    return Math.abs(q) <= radius && Math.abs(r) <= radius && Math.abs(s) <= radius;
  };

  // Get exploration state for a specific region (hexagonal map with radius 24)
  app.get("/api/trade/characters/:characterId/explore-hexes", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const { region } = req.query;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      if (!region) {
        return res.status(400).json({ error: "Region slug is required" });
      }
      
      const regionData = BUNNY_BERRY_REGIONS.find(r => r.slug === region);
      if (!regionData) {
        return res.status(404).json({ error: "Region not found" });
      }
      
      // Get or create exploration state for this region
      const stateResult = await sql`
        SELECT * FROM character_region_exploration
        WHERE character_id = ${characterId} AND region_slug = ${region}
        LIMIT 1
      `;
      
      let exploreState;
      if (stateResult.length === 0) {
        // Create new exploration state - start at center (0, 0) for centered hex grid
        const newState = await sql`
          INSERT INTO character_region_exploration (
            character_id, region_slug, current_q, current_r, explored_hexes
          ) VALUES (
            ${characterId}, ${region}, 0, 0, ${JSON.stringify([{q: 0, r: 0}])}
          )
          RETURNING *
        `;
        exploreState = newState[0];
      } else {
        exploreState = stateResult[0];
      }
      
      // Parse explored hexes
      let exploredHexes = [];
      try {
        exploredHexes = typeof exploreState.explored_hexes === 'string' 
          ? JSON.parse(exploreState.explored_hexes)
          : exploreState.explored_hexes || [];
      } catch (e) {
        exploredHexes = [{q: 0, r: 0}];
      }
      
      // Get material nodes for this region exploration
      const nodes = await sql`
        SELECT * FROM region_material_nodes
        WHERE character_id = ${characterId} AND region_slug = ${region}
        AND depleted = false AND is_destroyed = false
      `;
      
      res.json({
        hexes: exploredHexes,
        currentPosition: { q: exploreState.current_q, r: exploreState.current_r },
        nodes: nodes
      });
    } catch (error) {
      console.error("Failed to get explore hexes:", error);
      res.status(500).json({ error: "Failed to get exploration state" });
    }
  });

  // Move in region exploration (hexagonal map with radius 24)
  app.post("/api/trade/characters/:characterId/explore-move", authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { characterId } = req.params;
      const { targetQ, targetR, regionSlug } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      if (!regionSlug) {
        return res.status(400).json({ error: "Region slug is required" });
      }
      
      const regionData = BUNNY_BERRY_REGIONS.find(r => r.slug === regionSlug);
      if (!regionData) {
        return res.status(404).json({ error: "Region not found" });
      }
      
      // Validate coordinates (hexagonal map with radius 24, centered at 0,0)
      if (!isValidHexCoord(targetQ, targetR, 24)) {
        return res.status(400).json({ error: "Invalid coordinates" });
      }
      
      // Get current exploration state
      const stateResult = await sql`
        SELECT * FROM character_region_exploration
        WHERE character_id = ${characterId} AND region_slug = ${regionSlug}
        LIMIT 1
      `;
      
      if (stateResult.length === 0) {
        return res.status(404).json({ error: "Exploration state not found" });
      }
      
      const exploreState = stateResult[0];
      
      // Parse explored hexes
      let exploredHexes = [];
      try {
        exploredHexes = typeof exploreState.explored_hexes === 'string'
          ? JSON.parse(exploreState.explored_hexes)
          : exploreState.explored_hexes || [];
      } catch (e) {
        exploredHexes = [{q: 0, r: 0}];
      }
      
      // Check if the new hex is already explored
      const wasExplored = exploredHexes.some((h: {q: number, r: number}) => h.q === targetQ && h.r === targetR);
      
      // Add to explored hexes if new
      if (!wasExplored) {
        exploredHexes.push({ q: targetQ, r: targetR });
      }
      
      // Reveal adjacent hexes too
      const directions = [
        {dq: 1, dr: 0}, {dq: -1, dr: 0}, {dq: 0, dr: 1}, 
        {dq: 0, dr: -1}, {dq: 1, dr: -1}, {dq: -1, dr: 1}
      ];
      for (const dir of directions) {
        const nq = targetQ + dir.dq;
        const nr = targetR + dir.dr;
        if (isValidHexCoord(nq, nr, 24)) {
          if (!exploredHexes.some((h: {q: number, r: number}) => h.q === nq && h.r === nr)) {
            exploredHexes.push({ q: nq, r: nr });
          }
        }
      }
      
      // Update state
      await sql`
        UPDATE character_region_exploration
        SET current_q = ${targetQ}, current_r = ${targetR}, explored_hexes = ${JSON.stringify(exploredHexes)}
        WHERE character_id = ${characterId} AND region_slug = ${regionSlug}
      `;
      
      // Update explore quest progress if this was a newly explored hex
      let questProgressUpdated = false;
      if (!wasExplored) {
        // Find active explore quests for this region
        const activeExploreQuests = await sql`
          SELECT qi.id, qi.objectives, qc.slug as catalog_slug
          FROM quest_instances qi
          JOIN quest_catalog qc ON qi.catalog_id = qc.id
          WHERE qi.character_id = ${characterId}
            AND qi.status = 'active'
            AND qc.quest_type = 'explore'
            AND qc.region_slug = ${regionSlug}
        `;
        
        for (const quest of activeExploreQuests) {
          let objectives = quest.objectives;
          if (typeof objectives === 'string') {
            objectives = JSON.parse(objectives);
          }
          
          let updated = false;
          for (const obj of objectives) {
            if (obj.type === 'explore' && obj.regionSlug === regionSlug && !obj.completed) {
              obj.currentProgress = (obj.currentProgress || 0) + 1;
              if (obj.currentProgress >= obj.quantity) {
                obj.completed = true;
              }
              updated = true;
            }
          }
          
          if (updated) {
            await sql`
              UPDATE quest_instances
              SET objectives = ${JSON.stringify(objectives)}::jsonb
              WHERE id = ${quest.id}
            `;
            questProgressUpdated = true;
          }
        }
      }
      
      // Random encounter chance (10%)
      let encounter = null;
      if (!wasExplored && Math.random() < 0.10) {
        // Simple low-CR encounter based on region
        const encounters: Record<string, {name: string, cr: string}[]> = {
          "berry-meadows": [{name: "Giant Rabbit", cr: "1/4"}, {name: "Swarm of Bees", cr: "1/2"}],
          "bunny-warrens": [{name: "Giant Badger", cr: "1/4"}, {name: "Giant Weasel", cr: "1/8"}],
          "timber-thickets": [{name: "Wolf", cr: "1/4"}, {name: "Twig Blight", cr: "1/8"}],
          "crystal-caves": [{name: "Darkmantle", cr: "1/2"}, {name: "Piercer", cr: "1/2"}],
          "pottery-pits": [{name: "Giant Frog", cr: "1/4"}, {name: "Mud Mephit", cr: "1/4"}],
          "forge-foothills": [{name: "Magma Mephit", cr: "1/2"}, {name: "Fire Snake", cr: "1"}],
          "weavers-weald": [{name: "Giant Spider", cr: "1"}, {name: "Sprite", cr: "1/4"}],
          "tinkers-tarns": [{name: "Giant Crab", cr: "1/8"}, {name: "Steam Mephit", cr: "1/4"}]
        };
        
        const regionEncounters = encounters[regionSlug] || [{name: "Giant Rat", cr: "1/8"}];
        const selectedEncounter = regionEncounters[Math.floor(Math.random() * regionEncounters.length)];
        encounter = { monsterName: selectedEncounter.name, cr: selectedEncounter.cr };
      }
      
      res.json({
        success: true,
        currentHex: { q: targetQ, r: targetR },
        newlyExplored: !wasExplored,
        encounter,
        questProgressUpdated
      });
    } catch (error) {
      console.error("Failed to move in exploration:", error);
      res.status(500).json({ error: "Failed to move" });
    }
  });

}
