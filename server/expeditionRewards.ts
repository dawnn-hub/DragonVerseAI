import type {RequestHandler} from "express";
import {z} from "zod";
import {randomUUID} from "node:crypto";
import {pool} from "./database";
import {inventoryItemSchema, type ActiveQuest, type InventoryItem} from "@shared/schema";

const reward = z.object({
  claimId:z.string().uuid(),
  xp:z.number().int().min(0).max(100000),
  gold:z.number().int().min(0).max(100000),
  items:z.array(inventoryItemSchema.extend({quantity:z.literal(1)})).max(100),
  questId:z.string().optional(),
  combat:z.boolean(),
});

// Local solo play resolves combat in the browser. Commit its reward and
// collection progress together. Row locks serialize retries and concurrent tabs.
export const claimExpeditionReward:RequestHandler = async (req,res,next) => {
  const input=reward.safeParse(req.body);
  if (!input.success) { res.status(400).json({error:"Invalid expedition reward"}); return; }
  const {claimId,items,xp,gold,questId,combat}=input.data;
  const id=req.params.characterId;
  const client=await pool.connect().catch(next);
  if (!client) return;
  try {
    await client.query("BEGIN");
    const {rows:[row]}=await client.query(`
      SELECT c.inventory,c.active_quests,t.id AS session_id,t.quest_progress
      FROM characters c JOIN threshold_sessions t ON t.character_id=c.id
      WHERE c.id=$1 AND c.user_id=$2 FOR UPDATE OF c,t`, [id,req.session.userId]);
    if (!row) {
      await client.query("ROLLBACK");
      res.status(404).json({error:"Expedition not found"});
      return;
    }
    const progress=row.quest_progress ?? {};
    const claims: string[]=progress.expeditionClaims ?? [];
    if (claims.includes(claimId)) {
      await client.query("ROLLBACK");
      res.json({alreadyClaimed:true});
      return;
    }
    // Only items deliberately sold to Grink circulate. The find is a copy,
    // never a transfer from the maker's bag or a purchase from vendor stock.
    let discovery:InventoryItem|undefined;
    if (combat && Math.random()<0.1) {
      const {rows:[craft]}=await client.query(`
        SELECT i.* FROM crafted_items i JOIN characters maker ON maker.id=i.character_id
        WHERE i.is_sold AND maker.user_id <> $1 AND i.rarity IN ('common','uncommon')
        ORDER BY random() LIMIT 1`,[req.session.userId]);
      if (craft) {
        discovery={id:randomUUID(),name:craft.generated_name,type:craft.item_type,
          description:craft.description+" · Crafted by "+craft.crafter_name,
          craftedBy:craft.crafter_name,source:"crafted:"+craft.profession_slug,
          properties:craft.properties, damage:craft.properties?.damage, damageType:craft.properties?.damageType,
          rarity:craft.rarity,quantity:1,value:craft.gp_value};
        items.push(discovery as typeof items[number]);
      }
    }
    const quests:ActiveQuest[]=row.active_quests ?? [];
    const quest=quests.find(q=>q.questId===questId);
    for(const objective of quest?.objectives ?? []) {
      if(objective.type!=="collect") continue;
      const found=items.filter(i=>i.name.trim().toLowerCase()===objective.target.trim().toLowerCase()).length;
      objective.current=Math.min(objective.count,(objective.current??0)+found);
    }
    await client.query(`UPDATE characters SET inventory=$2::jsonb, experience=experience+$3,
      active_quests=$4::jsonb WHERE id=$1`,[id,JSON.stringify([...(row.inventory??[]),...items]),xp,JSON.stringify(quests)]);
    progress.expeditionClaims=[...claims,claimId];
    await client.query(`UPDATE threshold_sessions SET gold=gold+$2,quest_progress=$3::jsonb,updated_at=now()
      WHERE id=$1`,[row.session_id,gold,JSON.stringify(progress)]);
    await client.query("COMMIT");
    res.json({alreadyClaimed:false,discovery});
  } catch(err) {
    await client.query("ROLLBACK").catch(()=>{});
    next(err);
  } finally {client.release();}
};
