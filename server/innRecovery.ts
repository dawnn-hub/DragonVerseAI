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
import {ageClock,canTrance,restWindow,type InnExpedition,type InnVitals,type RestClock} from "@shared/expedition";
import {GAME_TIME_SCALE} from "@shared/gameTime";
import {QUEST_TEMPLATES} from "@shared/innQuests";
import {advanceRecruitTime,recruitVitals,restAllies,wakeStableHero,waitThroughTrance} from "./partyRecovery";
import {restMounts} from "./mounted";
import {arcaneRest} from "./arcaneFeatures";
import {classLevels} from "@shared/rulesEngine/character";
import {baseline,care,careRequest,currentVitals,restVitals} from "./innVitals";
import {createHash,randomInt,randomUUID} from "node:crypto";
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
  resumeCamp:z.string().uuid().optional(),
  trance:z.literal(true).optional(),
  arcaneRecovery:z.array(z.number().int().min(1).max(5)).max(10).optional(),
  resources:setup.shape.resources
});

const rosterRequest=z.object({
  expected:z.number().int().nonnegative(),
  ids:z.array(z.string().min(1).max(100)).max(3)
    .refine(ids=>new Set(ids).size===ids.length)
}).strict();

const expeditionRequest=z.object({
  requestId:z.string().uuid(),quest:z.string().min(1).max(100),
  rosterRevision:z.number().int().positive()
}).strict();

export function registerInnRecovery(app:Express,auth:RequestHandler){
  app.post("/api/threshold/:characterId/expeditions",auth,async(req,res,next)=>{
    const parsed=expeditionRequest.safeParse(req.body);
    if(!parsed.success)return void res.status(400).json({message:"Invalid Inn expedition"});
    const characterId=String(req.params.characterId);
    const {requestId,quest,rosterRevision}=parsed.data;
    try{
      const result=await db.transaction(async tx=>{
        const [hero]=await tx.select().from(characters).where(and(eq(characters.id,characterId),
          eq(characters.userId,req.session.userId!))).for("update");
        if(!hero)return {status:404,message:"Character unavailable"};
        const [saved]=await tx.select().from(innRecovery).where(eq(innRecovery.characterId,characterId));
        const key=JSON.stringify([characterId,"expedition",requestId]);
        const fingerprint=createHash("sha256").update(JSON.stringify(parsed.data)).digest("hex");
        const [prior]=await tx.select().from(innRestRequests).where(eq(innRestRequests.key,key));
        if(prior){
          if(prior.fingerprint!==fingerprint)return {status:409,message:"Expedition request changed"};
          if(saved?.clock.expedition?.requestId!==requestId)return {status:409,message:"Expedition already superseded"};
          return {status:200,expedition:saved.clock.expedition};
        }
        if(!saved?.vitals||saved.clock.roster?.revision!==rosterRevision)
          return {status:409,message:"The Inn roster changed. Review the current recruits."};
        if(saved.activeBattle)return {status:409,message:"Resume the current encounter first."};
        const vitals=saved.vitals,now=gameMs(saved.clock,Date.now()*GAME_TIME_SCALE);
        wakeStableHero(vitals,now);
        if(!vitals.hp)return {status:422,message:"Seek aid at the Inn before embarking."};
        if(!QUEST_TEMPLATES.some(template=>template.id===quest)||!Array.isArray(hero.activeQuests)||!hero.activeQuests.some(entry=>entry.questId===quest))
          return {status:422,message:"Quest is not active"};
        advanceRecruitTime(hero.level,vitals,0,now);
        const levels=[hero.level,...saved.clock.roster.ids.flatMap(id=>vitals.allies?.["companion-"+id]?.hp?
          [hero.level]:[])];
        const expedition:InnExpedition={requestId,quest,salt:randomUUID(),levels,rosterRevision};
        const clock={...saved.clock,camp:undefined,expedition};
        await tx.insert(innRestRequests).values({key,characterId,fingerprint});
        await tx.update(innRecovery).set({clock,vitals,lastRequest:null,lastLong:null}).where(eq(innRecovery.characterId,characterId));
        return {status:200,expedition};
      });
      res.status(result.status).json(result);
    }catch(error){next(error)}
  });
  app.post("/api/threshold/:characterId/recruits",auth,async(req,res,next)=>{
    const parsed=rosterRequest.safeParse(req.body);
    if(!parsed.success)return void res.status(400).json({message:"Invalid Inn roster"});
    const characterId=String(req.params.characterId);
    const {expected,ids}=parsed.data;
    try{
      const result=await db.transaction(async tx=>{
        const [hero]=await tx.select().from(characters).where(and(eq(characters.id,characterId),
          eq(characters.userId,req.session.userId!))).for("update");
        if(!hero)return {status:404,message:"Character unavailable"};
        const [saved]=await tx.select().from(innRecovery).where(eq(innRecovery.characterId,characterId));
        if(saved?.activeBattle)return {status:409,message:"Finish the encounter before changing recruits."};
        const roster=saved?.clock.roster;
        // A repeated choice may return the current snapshot, without an
        // extra revision or resetting anyone's HP, dice or spell slots.
        if(roster&&roster.ids.length===ids.length&&ids.every((id,i)=>id===roster.ids[i])){
          if(saved.vitals){
            const now=gameMs(saved.clock,Date.now()*GAME_TIME_SCALE);
            wakeStableHero(saved.vitals,now);
            advanceRecruitTime(hero.level,saved.vitals,0,now);
          }
          return {status:200,resources:saved.resources,vitals:saved.vitals,clock:saved.clock,active:null};
        }
        if((roster?.revision??0)!==expected)return {status:409,message:"The Inn roster changed. Review the current recruits."};
        const vitals=recruitVitals(hero.level,currentVitals(hero,saved?.vitals,{edition:"2014"}),ids);
        const now=gameMs(saved?.clock,Date.now()*GAME_TIME_SCALE);
        wakeStableHero(vitals,now);
        advanceRecruitTime(hero.level,vitals,0,now);
        const resources=saved?.resources??{wind:false,lay:0,rages:0};
        const clock={...saved?.clock,camp:undefined,roster:{revision:expected+1,ids}};
        const update={resources,vitals,clock,lastRequest:null,lastLong:null};
        await tx.insert(innRecovery).values({characterId,...update})
          .onConflictDoUpdate({target:innRecovery.characterId,set:update});
        return {status:200,resources,vitals,clock,active:null};
      });
      res.status(result.status).json(result);
    }catch(error){
      if(error instanceof RangeError)return void res.status(422).json({message:error.message});
      next(error);
    }
  });
  app.get("/api/threshold/:characterId/recovery",auth,async(req,res,next)=>{
    try{
      const [row]=await db.select({
        resources:innRecovery.resources,clock:innRecovery.clock,vitals:innRecovery.vitals,active:innRecovery.activeBattle,
        level:characters.level
      })
        .from(characters).leftJoin(innRecovery,eq(innRecovery.characterId,characters.id))
        .where(and(eq(characters.id,String(req.params.characterId)),eq(characters.userId,req.session.userId!)));
      if(!row)return void res.sendStatus(404);
      const {level,...recovery}=row;
      if(req.query.edition!=="2024"&&!recovery.active&&recovery.vitals){
        const now=gameMs(recovery.clock,Date.now()*GAME_TIME_SCALE);
        wakeStableHero(recovery.vitals,now);
        advanceRecruitTime(level,recovery.vitals,0,now);
      }
      res.set("Cache-Control","no-store").json(recovery);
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
        const current=currentVitals(hero,saved?.vitals,input),at=gameMs(saved?.clock,actionWorldMs);
        const awakened=input.edition==="2014"?advanceRecruitTime(hero.level,current,0,at):[];
        if(input.edition==="2014"&&input.action.kind!=="wait"&&wakeStableHero(current,at))
          awakened.unshift({kind:"effect",message:hero.name+" wakes with 1 HP."});
        const receipt=care(hero,current,input,sides=>randomInt(1,sides+1),at,saved?.clock.roster?.ids);
        receipt.events.unshift(...awakened);
        let clock=saved?.clock??{};
        if(receipt.elapsedHours){
          clock={...clock,elapsedHours:(clock.elapsedHours??0)+receipt.elapsedHours,
            ...ageClock(clock,classLevels(hero).druid??0,worldMs,receipt.elapsedHours)};
        }
        if(input.edition==="2014"&&receipt.elapsedHours&&input.action.kind!=="wait")
          receipt.events.push(...advanceRecruitTime(hero.level,receipt.vitals,receipt.elapsedHours,gameMs(clock,worldMs)));
        // Long casting and timed item use can replace travel effects.
        // Age the updated effects rather than copying the previous ones.
        carryTravel(receipt.vitals,receipt.elapsedHours||receipt.updatedTravel?receipt.vitals:saved?.vitals,hero,gameMs(clock,worldMs));
        // A successful field spell ends ordinary Invisibility, even outside initiative.
        if(input.action.kind==="cast"&&revealInField(receipt.vitals)){
          receipt.events.push({kind:"effect",message:"Invisibility ends · spell cast"});
        }
        // Store the latest trace only. A lost response can replay the dice,
        // including Song of Rest, without charging a second die or slot.
        clock={...clock,camp:undefined,careRolls:receipt.events};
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
  // A player must settle the saved camp before walking away. A delayed
  // dismissal must never erase a newer camp or supersede its receipt.
  app.post("/api/threshold/:characterId/camp/leave",auth,async(req,res,next)=>{
    const battle=z.string().uuid().safeParse(req.body?.battle);
    if(!battle.success)return void res.status(400).json({message:"Invalid camp"});
    const characterId=String(req.params.characterId);
    try{
      const status=await db.transaction(async tx=>{
        const [hero]=await tx.select({id:characters.id}).from(characters).where(and(
          eq(characters.id,characterId),eq(characters.userId,req.session.userId!))).for("update");
        if(!hero)return 404;
        const [saved]=await tx.select().from(innRecovery).where(eq(innRecovery.characterId,characterId));
        if(!saved?.clock.camp)return 204;
        if(saved.activeBattle||!saved.clock.camp.resume||saved.clock.camp.battle!==battle.data)return 409;
        await tx.update(innRecovery).set({clock:{...saved.clock,camp:undefined}}).where(eq(innRecovery.characterId,characterId));
        return 204;
      });
      res.sendStatus(status);
    }catch(error){next(error)}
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
        const camp=parsed.data.resumeCamp?previousClock.camp:undefined;
        if(parsed.data.resumeCamp&&(!camp?.resume||camp.battle!==parsed.data.resumeCamp||
          edition!=="2014"||!long||camp.kind!==(trance?"trance":"long")||
          camp.salt!==previousClock.expedition?.salt||camp.hours!==(trance?2:4)))
          return {status:409,message:"This camp can no longer be resumed. Start a new rest."};
        const {waitMinutes,...window}=restWindow(previousClock,long,worldMs,trance,camp?.hours);
        const clock:RestClock={...window,roster:previousClock.roster,expedition:previousClock.expedition};
        Object.assign(clock,ageClock(previousClock,classLevels(hero).druid??0,worldMs,window.elapsedHours-(previousClock.elapsedHours??0)));
        if(waitMinutes)return {status:409,message:"Wait "+waitMinutes+" more game minutes before a long rest."};
        const recovered=recoverAbilities(saved?.resources??resources??{},long,edition,classLevels(hero).bard,trance);
        const current=currentVitals(hero,saved?.vitals,parsed.data);
        const starts=gameMs(previousClock,worldMs);
        const heroAwake=edition==="2014"&&wakeStableHero(current,starts);
        if(!current.hp)return {status:422,message:"Seek aid at the Inn before resting."};
        const awakened=edition==="2014"?advanceRecruitTime(hero.level,current,0,starts):[];
        if(heroAwake)awakened.unshift({kind:"effect",message:hero.name+" wakes with 1 HP."});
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
        const ends=gameMs(clock,worldMs);
        const events=[...awakened,...(trance?
          [{kind:"effect" as const,message:camp?"Trance · final 2 hours complete":"Trance · 4 hours · hero completes a long rest"},...waitThroughTrance(hero,vitals,ends,4-(camp?.hours??0))]:
          [...restMounts(hero,recovered,long,edition,die,skip),...restAllies(hero,vitals,long,edition,die,ends,camp)])];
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
