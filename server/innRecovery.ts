import {carryGuardians} from "./guardianTravel";
import {carryMountRecovery} from "./mountRecovery";
import {carryVenom} from "./venomLedger";
import {gameMs,carryEffects,revealInField} from "./innOngoing";
import {lookupSpellClasses} from "./spellSlots";
import type {Express,RequestHandler} from "express";
import {and,eq} from "drizzle-orm";
import {z} from "zod";
import {characters,innRecovery,innRestRequests} from "@shared/schema";
import {setup} from "@shared/rulesEngine/battle";
import {recoverAbilities} from "@shared/rulesEngine/abilities";
import {ageClock,canTrance,restWindow,type InnVitals} from "@shared/expedition";
import {GAME_TIME_SCALE} from "@shared/gameTime";
import {restAllies,waitThroughTrance} from "./partyRecovery";
import {restMounts} from "./mounted";
import {arcaneRest} from "./arcaneFeatures";
import {classLevels} from "@shared/rulesEngine/character";
import {baseline,care,careRequest,currentVitals,restVitals} from "./innVitals";
import {createHash,randomInt} from "node:crypto";
import {db} from "./storage";

function carryTravel(v:InnVitals,prior:InnVitals|null|undefined,hero:Parameters<typeof carryEffects>[2],now:number){
  carryVenom(v,prior,now);
  carryEffects(v,prior,hero,now);
  carryGuardians(v,prior,now);
  // Care can replace the whole vitals record. Never restart a spell clock.
  const weapon=prior?.weaponEffect;
  if(weapon&&weapon.until>now)v.weaponEffect=weapon;
  else delete v.weaponEffect;
  const pack=prior?.pack;
  if(pack&&prior.hp>0&&v.hp>0&&pack.until>now&&!v.ongoing?.some(c=>c.focus))v.pack=pack;
  else delete v.pack;
  const area=prior?.zoneEffect;
  if(area&&prior.hp>0&&v.hp>0&&area.until>now&&!v.pack&&!v.ongoing?.some(c=>c.focus))v.zoneEffect=area;
  else delete v.zoneEffect;
}

const request=baseline.extend({
  requestId:z.string().uuid(),long:z.boolean(),edition:z.enum(["2014","2024"]),
  trance:z.literal(true).optional(),
  arcaneRecovery:z.array(z.number().int().min(1).max(5)).max(10).optional(),
  resources:setup.shape.resources
});

export function registerInnRecovery(app:Express,auth:RequestHandler){
  app.get("/api/threshold/:characterId/recovery",auth,async(req,res,next)=>{
    try{
      const [row]=await db.select({resources:innRecovery.resources,clock:innRecovery.clock,vitals:innRecovery.vitals,active:innRecovery.activeBattle})
        .from(characters).leftJoin(innRecovery,eq(innRecovery.characterId,characters.id))
        .where(and(eq(characters.id,String(req.params.characterId)),eq(characters.userId,req.session.userId!)));
      if(!row)return void res.sendStatus(404);
      res.set("Cache-Control","no-store").json(row);
    }catch(e){next(e)}
  });
  app.post("/api/threshold/:characterId/care",auth,async(req,res,next)=>{
    const parsed=careRequest.safeParse(req.body);
    if(!parsed.success)return void res.status(400).json({message:"Invalid recovery action"});
    const characterId=String(req.params.characterId);
    const input=parsed.data;
    const receivedWorldMs=Date.now()*GAME_TIME_SCALE;
    try{
      const result=await db.transaction(async tx=>{
        const [hero]=await tx.select().from(characters).where(and(eq(characters.id,characterId),
          eq(characters.userId,req.session.userId!))).for("update");
        if(!hero)return {status:404,message:"Character unavailable"};
        const [saved]=await tx.select().from(innRecovery).where(eq(innRecovery.characterId,characterId));
        if(saved?.activeBattle)return {status:409,message:"Finish the encounter first."};
        const key=JSON.stringify([characterId,"care",input.requestId]);
        const fingerprint=createHash("sha256").update(JSON.stringify(input)).digest("hex");
        const [prior]=await tx.select().from(innRestRequests).where(eq(innRestRequests.key,key));
        if(prior){
          if(prior.fingerprint!==fingerprint)return {status:409,message:"Recovery request changed"};
          if(saved?.lastRequest!==key)return {status:409,message:"Recovery already superseded"};
          return {status:200,vitals:saved.vitals,clock:saved.clock,events:saved.clock.careRolls??[]};
        }
        if(input.action.kind==="cast")await lookupSpellClasses(tx,hero,input.action.spell);
        const worldMs=Date.now()*GAME_TIME_SCALE;
        // Time-sensitive field casts use the server's receipt time so a
        // character lock or spell catalog lookup cannot consume the window.
        const actionWorldMs=input.action.kind==="cast"&&input.action.target?receivedWorldMs:worldMs;
        const receipt=care(hero,currentVitals(hero,saved?.vitals,input),input,sides=>randomInt(1,sides+1),
          gameMs(saved?.clock,actionWorldMs));
        let clock=saved?.clock??{};
        if(input.action.kind==="wait"){
          const hours=saved!.vitals!.wakeHours!;
          clock={...clock,elapsedHours:(clock.elapsedHours??0)+hours,
            ...ageClock(clock,classLevels(hero).druid??0,worldMs,hours)};
        }
        if(receipt.elapsedHours){
          clock={...clock,elapsedHours:(clock.elapsedHours??0)+receipt.elapsedHours,
            ...ageClock(clock,classLevels(hero).druid??0,worldMs,receipt.elapsedHours)};
        }
        // Long casting and timed item use can replace travel effects.
        // Age the updated effects rather than copying the previous ones.
        carryTravel(receipt.vitals,receipt.elapsedHours||receipt.updatedTravel?receipt.vitals:saved?.vitals,hero,gameMs(clock,worldMs));
        // A successful field spell ends ordinary Invisibility, even outside initiative.
        if(input.action.kind==="cast"&&revealInField(receipt.vitals)){
          receipt.events.push({kind:"effect",message:"Invisibility ends · spell cast"});
        }
        // Store the latest trace only. A lost response can replay the dice,
        // including Song of Rest, without charging a second die or slot.
        clock={...clock,careRolls:receipt.events};
        const resources=saved?.resources??{wind:false,lay:0,rages:0};
        carryMountRecovery(receipt.vitals,saved?.vitals,hero,resources,gameMs(clock,worldMs),input.edition);
        const update={resources,vitals:receipt.vitals,clock,lastRequest:key,lastLong:null};
        await tx.insert(innRestRequests).values({key,characterId,fingerprint});
        await tx.insert(innRecovery).values({characterId,...update})
          .onConflictDoUpdate({target:innRecovery.characterId,set:update});
        if(input.action.kind==="drink"||input.action.kind==="cast")
          await tx.update(characters).set(input.action.kind==="drink"?{inventory:hero.inventory}:{spells:hero.spells,inventory:hero.inventory}).where(eq(characters.id,characterId));
        return {status:200,vitals:receipt.vitals,events:receipt.events,clock};
      });
      res.status(result.status).json(result);
    }catch(error){
      if(error instanceof RangeError)return void res.status(422).json({message:error.message});
      next(error);
    }
  });
  app.post("/api/threshold/:characterId/rest",auth,async(req,res,next)=>{
    const parsed=request.safeParse(req.body);
    if(!parsed.success)return void res.status(400).json({message:"Invalid rest"});
    const {requestId,long,edition,resources,trance}=parsed.data;
    const characterId=String(req.params.characterId);
    try{
      const result=await db.transaction(async tx=>{
        const [hero]=await tx.select().from(characters).where(and(eq(characters.id,characterId),
          eq(characters.userId,req.session.userId!))).for("update");
        if(!hero)return {status:404,message:"Character unavailable"};
        const [saved]=await tx.select().from(innRecovery).where(eq(innRecovery.characterId,characterId));
        if(saved?.activeBattle)return {status:409,message:"Finish the encounter first."};
        const key=JSON.stringify([characterId,requestId]);
        const fingerprint=createHash("sha256").update(JSON.stringify(parsed.data)).digest("hex");
        const [previous]=await tx.select().from(innRestRequests).where(eq(innRestRequests.key,key));
        if(previous&&previous.fingerprint!==fingerprint)return {status:409,message:"Rest request changed"};
        if(previous&&saved?.lastRequest!==requestId)return {status:409,message:"Rest already superseded"};
        if(saved?.lastRequest===requestId){
          if(saved.lastLong!==long)return {status:409,message:"Rest request changed"};
          return {status:200,resources:saved.resources,clock:saved.clock,vitals:saved.vitals,events:saved.clock.restRolls??saved.clock.mountRolls??[]};
        }
        if(trance&&(!long||!canTrance(hero,edition)))return {status:422,message:"Trance requires an eligible 2014 character taking a long rest."};
        const worldMs=Date.now()*GAME_TIME_SCALE;
        const previousClock=saved?.clock??{};
        const {waitMinutes,...clock}=restWindow(previousClock,long,worldMs,trance);
        Object.assign(clock,ageClock(previousClock,classLevels(hero).druid??0,worldMs,clock.elapsedHours-(previousClock.elapsedHours??0)));
        if(waitMinutes)return {status:409,message:"Wait "+waitMinutes+" more game minutes before a long rest."};
        const recovered=recoverAbilities(saved?.resources??resources??{},long,edition,classLevels(hero).bard,trance);
        const current=currentVitals(hero,saved?.vitals,parsed.data);
        if(!current.hp)return {status:422,message:"Seek aid at the Inn before resting."};
        const vitals=restVitals(hero,current,long,edition,requestId);
        carryTravel(vitals,saved?.vitals,hero,gameMs(clock,worldMs));
        const before=JSON.stringify(hero.spells);
        try{arcaneRest(hero,recovered,long,parsed.data.arcaneRecovery,edition)}
        catch(error){
          if(error instanceof RangeError)return {status:422,message:error.message};
          throw error;
        }
        const die=(sides:number)=>randomInt(1,sides+1);
        const skip=carryMountRecovery(vitals,saved?.vitals,hero,recovered,gameMs(clock,worldMs),
          edition,saved?.resources,gameMs(saved?.clock,worldMs));
        const events=trance?
          [{kind:"effect" as const,message:"Trance · 4 hours · hero completes a long rest"},...waitThroughTrance(hero,vitals)]:
          [...restMounts(hero,recovered,long,edition,die,skip),...restAllies(hero,vitals,long,edition,die)];
        // A concurrent retry must display the same dice as the committed
        // request. restWindow creates a fresh clock for the next rest.
        if(events.length)Object.assign(clock,{restRolls:events});
        await tx.insert(innRestRequests).values({key,characterId,fingerprint});
        const update={resources:recovered,vitals,clock,lastRequest:requestId,lastLong:long};
        await tx.insert(innRecovery).values({characterId,...update})
          .onConflictDoUpdate({target:innRecovery.characterId,set:update});
        if(JSON.stringify(hero.spells)!==before)
          await tx.update(characters).set({spells:hero.spells}).where(eq(characters.id,characterId));
        return {status:200,resources:recovered,vitals,clock,events};
      });
      res.status(result.status).json(result);
    }catch(e){next(e)}
  });
}
