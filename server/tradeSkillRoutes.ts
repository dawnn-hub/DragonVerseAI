import type { Express, Request, Response, NextFunction } from "express";
import { neon } from "@neondatabase/serverless";
import { storage } from "./storage";
import { BUNNY_BERRY_HILLS, BUNNY_BERRY_REGIONS, getRegionForHex, isCampHex } from "@shared/tradeZones";
import { CRAFTING_PROFESSIONS, getProfessionBySlug, getRankForXp, getAbilityModifier } from "@shared/craftingProfessions";
import { CRAFTING_MATERIALS, getMaterialBySlug, getMaterialsForRegion, rollRandomMaterial } from "@shared/craftingMaterials";
import { GRINK_THE_HAGGLER, VENDOR_ITEM_POOL, generateVendorInventory, calculateHaggleResult, getRandomGrinkQuote } from "@shared/tradeVendors";
import { QUEST_TEMPLATES, getQuestBySlug, getQuestsForLevel, rollRandomQuest } from "@shared/tradeQuests";

const sql = neon(process.env.DATABASE_URL!);

interface AuthenticatedRequest extends Request {
  user?: { id: string };
}

function isAuthenticated(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (req.user) {
    return next();
  }
  return res.status(401).json({ error: "Unauthorized" });
}

export function registerTradeSkillRoutes(app: Express, authMiddleware: typeof isAuthenticated) {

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
      
      res.json(result[0]);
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
      
      const currentState = stateResult[0];
      const currentQ = currentState.current_hex_q;
      const currentR = currentState.current_hex_r;
      
      const dq = Math.abs(targetQ - currentQ);
      const dr = Math.abs(targetR - currentR);
      if (dq > 1 || dr > 1) {
        return res.status(400).json({ error: "Can only move to adjacent hexes" });
      }
      
      const exploredHexes = (currentState.explored_hexes || []) as Array<{ q: number; r: number }>;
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
      
      res.json({
        success: true,
        currentHex: { q: targetQ, r: targetR },
        region: region ? { slug: region.slug, name: region.name, biome: region.biome } : null,
        isCamp,
        newlyExplored: !alreadyExplored,
        exploredHexes
      });
    } catch (error) {
      console.error("Failed to move character:", error);
      res.status(500).json({ error: "Failed to move character" });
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
      
      const progress = await sql`
        SELECT * FROM character_profession_progress 
        WHERE character_id = ${characterId}
      `;
      
      const progressWithDetails = progress.map(p => {
        const professionData = getProfessionBySlug(p.profession_id);
        const rankData = getRankForXp(p.current_xp);
        return {
          ...p,
          professionDetails: professionData,
          rankDetails: rankData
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
      const { characterId, itemIndex, haggleRoll } = req.body;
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
      
      const item = inventory[itemIndex];
      const basePrice = item.basePrice;
      
      const charismaMod = Math.floor(((character.cha || 10) - 10) / 2);
      
      const haggleResult = calculateHaggleResult(
        haggleRoll || Math.floor(Math.random() * 20) + 1,
        charismaMod,
        vendor.haggle_modifier,
        basePrice,
        true
      );
      
      const characterCoins = (character.coins as { cp: number; sp: number; ep: number; gp: number; pp: number }) || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
      const totalGold = characterCoins.gp + (characterCoins.pp * 10) + (characterCoins.ep * 0.5) + (characterCoins.sp * 0.1) + (characterCoins.cp * 0.01);
      if (totalGold < haggleResult.finalPrice) {
        return res.status(400).json({ error: "Not enough gold", required: haggleResult.finalPrice, have: totalGold });
      }
      
      const newGp = characterCoins.gp - haggleResult.finalPrice;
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
      
      await sql`
        INSERT INTO vendor_transactions (vendor_id, character_id, transaction_type, items, base_price, final_price, haggle_roll, haggle_success)
        VALUES (
          ${vendor.id},
          ${characterId},
          'buy',
          ${JSON.stringify([item])}::jsonb,
          ${basePrice},
          ${haggleResult.finalPrice},
          ${haggleRoll || null},
          ${haggleResult.success}
        )
      `;
      
      res.json({
        success: true,
        item,
        basePrice,
        finalPrice: haggleResult.finalPrice,
        haggleSuccess: haggleResult.success,
        priceAdjustment: haggleResult.priceAdjustment,
        newBalance: newCoins,
        grinkQuote: haggleResult.success 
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
      const { characterId, materialSlug, quantity, haggleRoll } = req.body;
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
      
      const basePrice = material.baseValueGp * quantity;
      const sellMultiplier = (vendor.sell_multiplier as number) / 100;
      const adjustedBasePrice = Math.floor(basePrice * sellMultiplier);
      
      const charismaMod = Math.floor(((character.cha || 10) - 10) / 2);
      
      const haggleResult = calculateHaggleResult(
        haggleRoll || Math.floor(Math.random() * 20) + 1,
        charismaMod,
        vendor.haggle_modifier as number,
        adjustedBasePrice,
        false
      );
      
      await sql`
        UPDATE character_material_inventory 
        SET quantity = quantity - ${quantity}
        WHERE character_id = ${characterId} AND material_id = ${materialSlug}
      `;
      
      const characterCoins = (character.coins as { cp: number; sp: number; ep: number; gp: number; pp: number }) || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
      const newCoins = { ...characterCoins, gp: characterCoins.gp + haggleResult.finalPrice };
      await storage.updateCharacter(characterId, userId!, { coins: newCoins });
      
      await sql`
        INSERT INTO vendor_transactions (vendor_id, character_id, transaction_type, items, base_price, final_price, haggle_roll, haggle_success)
        VALUES (
          ${vendor.id},
          ${characterId},
          'sell',
          ${JSON.stringify([{ slug: materialSlug, name: material.name, quantity }])}::jsonb,
          ${adjustedBasePrice},
          ${haggleResult.finalPrice},
          ${haggleRoll || null},
          ${haggleResult.success}
        )
      `;
      
      res.json({
        success: true,
        material: { slug: material.slug, name: material.name },
        quantity,
        basePrice: adjustedBasePrice,
        finalPrice: haggleResult.finalPrice,
        haggleSuccess: haggleResult.success,
        priceAdjustment: haggleResult.priceAdjustment,
        newBalance: newCoins,
        grinkQuote: haggleResult.success 
          ? "Grink pay good price for good goods!"
          : "Mmm, tasty materials! Grink happy!"
      });
    } catch (error) {
      console.error("Failed to sell to vendor:", error);
      res.status(500).json({ error: "Failed to complete sale" });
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
      
      const activeQuests = await sql`
        SELECT qi.*, qc.title, qc.quest_type, qc.giver_name, qc.synopsis, qc.rewards
        FROM quest_instances qi
        JOIN quest_catalog qc ON qi.catalog_id = qc.id
        WHERE qi.character_id = ${characterId} AND qi.status = 'active'
        ORDER BY qi.started_at DESC
      `;
      
      res.json(activeQuests);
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
      
      const questTemplate = getQuestBySlug(questSlug);
      if (!questTemplate) {
        return res.status(404).json({ error: "Quest not found" });
      }
      
      if (character.level < questTemplate.levelMin || character.level > questTemplate.levelMax) {
        return res.status(400).json({ error: "Character level not in quest range" });
      }
      
      let catalogResult = await sql`
        SELECT * FROM quest_catalog WHERE slug = ${questSlug} LIMIT 1
      `;
      
      if (catalogResult.length === 0) {
        catalogResult = await sql`
          INSERT INTO quest_catalog (zone_id, slug, title, quest_type, giver_name, synopsis, region_slug, objectives, rewards, level_min, level_max, repeatable, cooldown_minutes)
          VALUES (
            'bunny-berry-hills',
            ${questTemplate.slug},
            ${questTemplate.title},
            ${questTemplate.questType},
            ${questTemplate.giverName},
            ${questTemplate.synopsis},
            ${questTemplate.regionSlug || null},
            ${JSON.stringify(questTemplate.objectives)}::jsonb,
            ${JSON.stringify(questTemplate.rewards)}::jsonb,
            ${questTemplate.levelMin},
            ${questTemplate.levelMax},
            ${questTemplate.repeatable},
            ${questTemplate.cooldownMinutes}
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
      
      const objectives = questTemplate.objectives.map(obj => ({
        ...obj,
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
          title: questTemplate.title,
          questType: questTemplate.questType,
          giverName: questTemplate.giverName,
          synopsis: questTemplate.synopsis
        }
      });
    } catch (error) {
      console.error("Failed to accept quest:", error);
      res.status(500).json({ error: "Failed to accept quest" });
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
        SELECT cp.*, p.name as profession_name, p.governing_ability
        FROM crafting_projects cp
        LEFT JOIN crafting_professions p ON cp.profession_id = p.slug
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
      const { professionSlug, recipeSlug, recipeName, targetGpValue, requiredMaterials, outputItem } = req.body;
      const userId = req.user?.id;
      
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        return res.status(403).json({ error: "Not authorized" });
      }
      
      const profession = getProfessionBySlug(professionSlug);
      if (!profession) {
        return res.status(400).json({ error: "Unknown profession" });
      }
      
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
          target_gp_value, required_materials, output_item
        )
        VALUES (
          ${characterId}, ${professionSlug}, ${recipeSlug}, ${recipeName},
          ${targetGpValue}, ${JSON.stringify(requiredMaterials)}::jsonb, ${JSON.stringify(outputItem)}::jsonb
        )
        RETURNING *
      `;
      
      res.json({
        success: true,
        project: newProject[0],
        message: `Started crafting ${recipeName}. Materials consumed.`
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
      
      const profession = getProfessionBySlug(project.profession_id as string);
      if (!profession) {
        return res.status(400).json({ error: "Unknown profession" });
      }
      
      const abilityMap: Record<string, 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'> = {
        str: 'str', dex: 'dex', con: 'con', int: 'int', wis: 'wis', cha: 'cha'
      };
      const abilityKey = abilityMap[profession.governingAbility] || 'int';
      const abilityScore = character[abilityKey] || 10;
      const abilityMod = Math.floor((abilityScore - 10) / 2);
      const profBonus = Math.ceil(character.level / 4) + 1;
      
      const progressResult = await sql`
        SELECT * FROM character_profession_progress 
        WHERE character_id = ${characterId} AND profession_id = ${project.profession_id}
        LIMIT 1
      `;
      const rankBonus = progressResult.length > 0 ? getRankForXp(progressResult[0].current_xp).bonus : 0;
      
      const d20Roll = Math.floor(Math.random() * 20) + 1;
      const totalRoll = d20Roll + abilityMod + profBonus + rankBonus;
      const dc = 10 + Math.floor((project.target_gp_value as number) / 50);
      
      let outcome: 'critical_success' | 'success' | 'failure' | 'critical_failure';
      let progressDelta = 0;
      let materialLoss = null;
      let narrativeText = '';
      
      if (d20Roll === 20) {
        outcome = 'critical_success';
        progressDelta = Math.floor((project.target_gp_value as number) * 0.3);
        narrativeText = 'Exceptional work! Your craftsmanship exceeds expectations.';
      } else if (d20Roll === 1) {
        outcome = 'critical_failure';
        progressDelta = -Math.floor((project.current_progress as number) * 0.1);
        narrativeText = 'A terrible mishap! Some progress is lost.';
      } else if (totalRoll >= dc) {
        outcome = 'success';
        const margin = totalRoll - dc;
        progressDelta = 5 + Math.floor(margin * 0.5) + Math.floor((project.target_gp_value as number) * 0.05);
        narrativeText = 'Solid progress on your project.';
      } else {
        outcome = 'failure';
        progressDelta = 2;
        narrativeText = 'Slow going, but you make a little headway.';
      }
      
      const currentProgress = (project.current_progress as number) || 0;
      const newProgress = Math.max(0, currentProgress + progressDelta);
      const targetValue = project.target_gp_value as number;
      const progressPercent = Math.min(100, Math.floor((newProgress / targetValue) * 100));
      
      await sql`
        INSERT INTO crafting_project_events (
          project_id, roll_value, modifiers, total_roll, dc, outcome, progress_delta, material_loss, narrative_text
        )
        VALUES (
          ${projectId}, ${d20Roll}, 
          ${JSON.stringify({ ability: abilityMod, proficiency: profBonus, rank: rankBonus })}::jsonb,
          ${totalRoll}, ${dc}, ${outcome}, ${progressDelta}, ${materialLoss}::jsonb, ${narrativeText}
        )
      `;
      
      let status = project.status;
      let completedAt = null;
      let criticalBonus = project.critical_bonus;
      
      if (progressPercent >= 100) {
        status = 'completed';
        completedAt = new Date();
        
        if (outcome === 'critical_success') {
          criticalBonus = 'enhanced_quality';
        }
        
        if (progressResult.length > 0) {
          const xpGain = Math.floor(targetValue * 0.5);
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
            VALUES (${characterId}, ${project.profession_id}, ${Math.floor(targetValue * 0.5)}, 1, NOW())
          `;
        }
        
        const outputItem = project.output_item as any;
        if (outputItem) {
          const currentInventory = (character.inventory || []) as any[];
          currentInventory.push({
            ...outputItem,
            quantity: 1,
            source: `crafted:${project.profession_id}`,
            quality: criticalBonus === 'enhanced_quality' ? 'masterwork' : 'standard'
          });
          await storage.updateCharacter(characterId, userId!, { inventory: currentInventory });
        }
      }
      
      await sql`
        UPDATE crafting_projects 
        SET current_progress = ${newProgress}, 
            progress_percent = ${progressPercent},
            status = ${status},
            completed_at = ${completedAt},
            critical_bonus = ${criticalBonus}
        WHERE id = ${projectId}
      `;
      
      res.json({
        success: true,
        roll: {
          d20: d20Roll,
          abilityMod,
          profBonus,
          rankBonus,
          total: totalRoll,
          dc
        },
        outcome,
        progressDelta,
        newProgress,
        progressPercent,
        completed: status === 'completed',
        criticalBonus,
        narrativeText
      });
    } catch (error) {
      console.error("Failed to roll for crafting progress:", error);
      res.status(500).json({ error: "Failed to process crafting roll" });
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
      
      const existingProgress = await sql`
        SELECT * FROM character_profession_progress 
        WHERE character_id = ${characterId} AND profession_id = ${professionSlug}
        LIMIT 1
      `;
      
      if (existingProgress.length > 0) {
        return res.status(400).json({ error: "Already learning this profession" });
      }
      
      await sql`
        INSERT INTO character_profession_progress (character_id, profession_id, rank, current_xp)
        VALUES (${characterId}, ${professionSlug}, 'novice', 0)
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

}
