import type {RequestHandler} from "express";
import {and,eq} from "drizzle-orm";
import {z} from "zod";
import {characters} from "@shared/schema";
import {spellBudget} from "@shared/rulesEngine/casting";
import {consumeSpellSlot,getSpellEffect} from "@shared/spellcasting";
import {db} from "./storage";

const request=z.object({
  spell:z.string().trim().min(1).max(120),tier:z.number().int().min(1).max(9),
  expectedUsed:z.number().int().nonnegative(),reaction:z.boolean()
}).strict();

// Compare-and-spend under a row lock so a stale tab cannot overwrite a newer spell book.
export const spendSlot:RequestHandler=async(req,res,next)=>{
  const parsed=request.safeParse(req.body);
  if(!parsed.success) return void res.status(400).json({message:"Invalid cast"});
  const {spell,tier,expectedUsed,reaction}=parsed.data;
  const effect=getSpellEffect(spell);
  const shield=spell.toLowerCase()==="shield";
  if(!effect||effect.level<1||effect.level>tier||reaction!==shield)
    return void res.status(422).json({message:"Invalid spell level or casting time"});
  try{
    const result=await db.transaction(async tx=>{
      const owned=and(eq(characters.id,String(req.params.characterId)),eq(characters.userId,req.session.userId!));
      const [hero]=await tx.select().from(characters).where(owned).for("update");
      if(!hero) return null;
      const {book,used,max,shieldTier}=spellBudget(hero);
      if((used[tier]??0)!==expectedUsed||expectedUsed>=(max[tier]??0)||(shield&&shieldTier!==tier))
        return null;
      const slotsUsed=consumeSpellSlot(used,tier);
      await tx.update(characters).set({spells:{...book,slotsUsed}}).where(owned);
      return {remaining:max[tier]-slotsUsed[tier]};
    });
    if(!result) return void res.status(409).json({message:"Spell or slot no longer available"});
    res.json(result);
  }catch(error){next(error)}
};
