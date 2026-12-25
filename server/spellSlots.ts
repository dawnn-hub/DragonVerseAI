import type {RequestHandler} from "express";
import {and,eq,sql} from "drizzle-orm";
import {z} from "zod";
import {characters,spells as catalog,spellClasses,type Character} from "@shared/schema";
import {classLevels} from "@shared/rulesEngine/classLevels";
import {attachSpellClasses,consumeBudget,spellBudget,spellSource} from "@shared/rulesEngine/casting";
import {getSpellEffect} from "@shared/spellcasting";
import {untrainedArmor} from "@shared/combatStats";
import {checkComponents} from "@shared/rulesEngine/components";
import {db} from "./storage";

// Use the same locked transaction as the cast. Do not persist catalog rows
// in an editable spellbook, or use the selected slot tier as a spell level.
type Tx=Parameters<Parameters<typeof db.transaction>[0]>[0];
export async function lookupSpellClasses(tx:Tx,hero:Character,spell:string){
  if(Object.keys(classLevels(hero)).length<2)return;
  const slug=spell.trim().toLowerCase().replace(/[’']/g,"").replace(/[^a-z0-9]+/g,"-");
  const rows=await tx.select({cls:spellClasses.className}).from(catalog)
    .innerJoin(spellClasses,eq(spellClasses.spellId,catalog.id))
    .where(sql`${catalog.slug} = ${slug} OR lower(${catalog.name}) = ${spell.trim().toLowerCase()}`);
  attachSpellClasses(hero,spell,rows.map(row=>row.cls));
}

const request=z.object({
  edition:z.enum(["2014","2024"]).default("2014"),spell:z.string().trim().min(1).max(120),tier:z.number().int().min(1).max(9),
  expectedUsed:z.number().int().nonnegative(),reaction:z.boolean()
}).strict();

// Compare-and-spend under a row lock so a stale tab cannot overwrite a newer spell book.
export const spendSlot:RequestHandler=async(req,res,next)=>{
  const parsed=request.safeParse(req.body);
  if(!parsed.success) return void res.status(400).json({message:"Invalid cast"});
  const {spell,tier,expectedUsed,reaction,edition}=parsed.data;
  // A slot-only request has no casualty or time of death to validate.
  const revival=spell.toLowerCase().replace(/[-_ ]+/g," ");
  if(edition==="2014"&&revival==="revivify")
    return void res.status(422).json({message:"Choose a recently deceased recruit in Combat features"});
  if(edition==="2014"&&revival==="raise dead")
    return void res.status(422).json({message:"Choose a deceased recruit in field care"});
  const effect=getSpellEffect(spell);
  const shield=spell.toLowerCase()==="shield";
  if(!effect||effect.level<1||effect.level>tier||reaction!==shield)
    return void res.status(422).json({message:"Invalid spell level or casting time"});
  try{
    const result=await db.transaction(async tx=>{
      const owned=and(eq(characters.id,String(req.params.characterId)),eq(characters.userId,req.session.userId!));
      const [hero]=await tx.select().from(characters).where(owned).for("update");
      if(!hero) return null;
      await lookupSpellClasses(tx,hero,spell);
      const {used,max,book,shieldTier}=spellBudget(hero,edition);
      const source=spellSource(hero,spell,effect.level,edition);
      const normalize=(name:unknown)=>String(name??"").toLowerCase().trim().replace(/[-_]+/g," ");
      const known=book.prepared?.length?book.prepared:book.known;
      if(!source||untrainedArmor(hero,edition)||!known?.some(entry=>
        normalize(typeof entry==="string"?entry:(entry as {name?:string})?.name)===normalize(spell)))return null;
      const supplies=checkComponents(hero,{rules:{edition},frame:{conditions:[]}},spell,{source});
      if(supplies.reason)return null;
      if((used[tier]??0)!==expectedUsed||expectedUsed>=(max[tier]??0)||(shield&&shieldTier!==tier))
        return null;
      const spells=consumeBudget(hero,tier,edition);
      if(supplies.consume)supplies.consume.quantity=(supplies.consume.quantity??1)-1;
      await tx.update(characters).set({spells,...(supplies.consume?{inventory:hero.inventory}:{})}).where(owned);
      return {remaining:max[tier]-spells.slotsUsed[tier]};
    });
    if(!result) return void res.status(409).json({message:"Spell or slot no longer available"});
    res.json(result);
  }catch(error){next(error)}
};
