import {interruptCamp,closeCamp} from "./innCamp";
import {reviveAfterWithdrawal} from "./innVitals";
import type {InnVitals,RestClock} from "@shared/expedition";
import {active,cannotAct} from "@shared/rulesEngine/resolution";
import {playerMoveOptions} from "./innMovement";
import {guardianTerrain} from "./guardianTravel";
import {recordMountRecovery} from "./mountRecovery";
import {recordVenom} from "./venomLedger";
import {recordDrainVitals} from "./drainLedger";
import {gameMs,enterEffects,leaveEffects} from "./innOngoing";
import {GAME_TIME_SCALE} from "@shared/gameTime";
import {lookupSpellClasses} from "./spellSlots";
import {advanceRecruitTime,recordParty,restoreParty,wakeStableHero} from "./partyRecovery";
import {registerInnRecovery} from "./innRecovery";
import {settleVictory} from "./innVictory";
import type {Express,RequestHandler} from "express";
import {randomInt,createHash} from "node:crypto";
import {eq,and,asc,desc,gt,sql} from "drizzle-orm";
import {innRecovery,characters,questBattles as battles,battleCommands as journal,weaponStrikes} from "@shared/schema";
import {setup,envelope} from "@shared/rulesEngine/battle";
import {advanceBattle,createBattle} from "./battleEngine";
import {db} from "./storage";

const fail=(status:number,message:string)=>Object.assign(new Error(message),{status});
const die=(sides:number)=>randomInt(1,sides+1);
const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");

export function registerBattles(app:Express,auth:RequestHandler){
  registerInnRecovery(app,auth);
  const base="/api/threshold/:characterId/battles";
  const handle:RequestHandler=async(req,res,next)=>{
    const characterId=String(req.params.characterId);
    const battleId=req.params.battleId?String(req.params.battleId):null;
    try{
      const init=battleId?null:setup.parse(req.body);
      const cmd=battleId?envelope.parse(req.body):null;
      const key=JSON.stringify([characterId,battleId,init?.requestId??cmd!.commandId]);
      const fingerprint=hash(init??cmd);
      const reply=await db.transaction(async tx=>{
        const [hero]=await tx.select().from(characters).where(and(eq(characters.id,characterId),
          eq(characters.userId,req.session.userId!))).for("update");
        if(!hero) throw fail(404,"Character unavailable");
        const [cached]=await tx.select().from(journal).where(eq(journal.key,key));
        if(cached){
          if(cached.fingerprint!==fingerprint) throw fail(409,"Command ID reused with different data");
          return cached.result;
        }
        const [ledger]=await tx.select().from(innRecovery).where(eq(innRecovery.characterId,characterId));
        if(init){
          if(ledger?.activeBattle)throw fail(409,"Resume the current encounter first.");
          const [cleared]=await tx.select({id:battles.id}).from(battles).where(and(
            eq(battles.characterId,characterId),
            sql`${battles.state} @> ${JSON.stringify({phase:"won",quest:init.quest,zone:init.zone,
              salt:init.salt,encounter:init.encounter})}::jsonb`)).limit(1);
          if(cleared)throw fail(409,"This encounter was already cleared on this expedition.");
          init.resources=ledger?.resources??init.resources??{wind:false,rages:0,lay:0};
          const world=Date.now()*GAME_TIME_SCALE;
          let now=gameMs(ledger?.clock,world);
          const priorVitals=ledger?.vitals;
          const awakened=init.rules.edition==="2014"&&priorVitals?advanceRecruitTime(hero.level,priorVitals,0,now):[];
          if(init.rules.edition==="2014"&&priorVitals&&wakeStableHero(priorVitals,now))
            awakened.unshift({kind:"effect",message:hero.name+" wakes with 1 HP."});
          const clock:RestClock=init.camp?interruptCamp(hero,init,ledger?.clock??{},priorVitals??undefined,world):
            {...ledger?.clock,camp:undefined};
          if(clock.camp&&priorVitals){
            now=gameMs(clock,world);
            awakened.push({kind:"effect",message:"Rest interrupted after "+(clock.camp.hours*60)+" minutes · no rest benefits yet."});
            awakened.push(...advanceRecruitTime(hero.level,priorVitals,clock.camp.hours,now));
          }
          if(priorVitals)init.hp=priorVitals.hp;
          restoreParty(init,ledger?.vitals,hero.level,ledger?.clock.roster);
          if(init.rules.edition==="2014"&&ledger?.clock.roster){
            const planned=ledger.clock.expedition;
            if(!planned||planned.quest!==init.quest||planned.salt!==init.salt||planned.rosterRevision!==ledger.clock.roster.revision||
              planned.levels.length!==init.levels.length||planned.levels.some((level,i)=>level!==init.levels[i]))
              throw fail(409,"The expedition changed. Return to the Inn and embark again.");
          }
          const {battle,terrain,events}=createBattle(hero,init,die,enterEffects(hero,ledger?.vitals,now),{now,mountRecovery:ledger?.vitals?.mountRecovery,venom:ledger?.vitals?.venom,drain:ledger?.vitals?.drain,drainApplications:ledger?.vitals?.drainApplications,allies:ledger?.vitals?.allies,guardianEffects:ledger?.vitals?.guardianEffects,weaponEffect:ledger?.vitals?.weaponEffect,pack:ledger?.vitals?.pack,zoneEffect:ledger?.vitals?.zoneEffect});
          if(clock.camp){
            clock.camp.battle=battle.id;
            if(battle.phase==="lost")delete clock.camp;
          }
          events.unshift(...awakened);
          await tx.insert(battles).values({id:battle.id,characterId,state:battle,terrain});
          const update={clock,resources:battle.resources??init.resources,vitals:{
            mountRecovery:recordMountRecovery(battle,ledger?.vitals,now),venom:recordVenom(battle,ledger?.vitals,now),...recordDrainVitals(battle,ledger?.vitals),ongoing:ledger?.vitals?.ongoing,guardianEffects:init.rules.edition==="2024"?ledger?.vitals?.guardianEffects:undefined,weaponEffect:init.rules.edition==="2024"?ledger?.vitals?.weaponEffect:undefined,zoneEffect:init.rules.edition==="2024"?ledger?.vitals?.zoneEffect:undefined,pack:init.rules.edition==="2024"?ledger?.vitals?.pack:undefined,...recordParty(battle,ledger?.vitals,die,events,undefined,init.party,now),spentByDie:ledger?.vitals?.spentByDie,hp:battle.frame.hp,spent:ledger?.vitals?.spent??Math.min(hero.level,init.spentDice??0)},activeBattle:battle.phase==="lost"?null:battle.id,lastRequest:null,lastLong:null};
          await tx.insert(innRecovery).values({characterId,...update})
            .onConflictDoUpdate({target:innRecovery.characterId,set:update});
          const result={battle,events,checkpoint:init.checkpoint};
          await tx.insert(journal).values({key,battleId:battle.id,revision:0,action:"start",fingerprint,result});
          return result;
        }
        if(!cmd||!battleId) throw fail(400,"Missing command");
        const [row]=await tx.select().from(battles).where(and(eq(battles.id,battleId),
          eq(battles.characterId,characterId))).for("update");
        if(!row) throw fail(404,"Encounter unavailable");
        if(ledger&&ledger.activeBattle!==battleId)throw fail(409,"Encounter superseded");
        if(cmd.revision!==row.state.revision) throw fail(409,"Battle changed in another session");
        const revive=cmd.command.kind==="leave"?cmd.command.revive:undefined;
        if(revive){
          if(row.state.rules.edition!=="2014"||row.state.phase!=="player"||!row.state.frame.hp||
            row.state.wild||cannotAct(active(row.state.frame.conditions)))
            throw new RangeError("Withdraw and cast Revivify on your turn while able to act");
          await lookupSpellClasses(tx,hero,"Revivify");
        }
        if(cmd.command.kind==="cast"||cmd.command.kind==="readySpell")await lookupSpellClasses(tx,hero,cmd.command.spell);
        if(cmd.command.kind==="feature"&&cmd.command.id.startsWith("restore:")&&row.state.rules.edition==="2014")
          await lookupSpellClasses(tx,hero,"Lesser Restoration");
        if(cmd.command.kind==="feature"&&cmd.command.id.startsWith("divine:spare:")&&row.state.rules.edition==="2014")
          await lookupSpellClasses(tx,hero,"Spare the Dying");
        if(cmd.command.kind==="opportunity"&&cmd.command.choice==="cast"&&cmd.command.spell)
          await lookupSpellClasses(tx,hero,cmd.command.spell);
        if(cmd.command.kind==="react"&&cmd.command.choice==="rebuke"&&!cmd.command.innate)
          await lookupSpellClasses(tx,hero,"Hellish Rebuke");
        if(cmd.command.kind==="react"&&cmd.command.choice==="shield")await lookupSpellClasses(tx,hero,"Shield");
        if(cmd.command.kind==="step"&&!cmd.command.item)await lookupSpellClasses(tx,hero,"Misty Step");
        if(cmd.command.kind==="strike"&&cmd.command.counterTier!==undefined)
          await lookupSpellClasses(tx,hero,"Counterspell");
        if(cmd.command.kind==="counter")await lookupSpellClasses(tx,hero,cmd.command.shield?"Shield":"Counterspell");
        const bookBefore=JSON.stringify(hero.spells),itemsBefore=JSON.stringify(hero.inventory);
        const priorFalls=new Set<object>(Object.values(row.state.deathSaves??{}));
        const travel={now:gameMs(ledger?.clock,Date.now()*GAME_TIME_SCALE),guardianEffects:ledger?.vitals?.guardianEffects,weaponEffect:ledger?.vitals?.weaponEffect,pack:ledger?.vitals?.pack,zoneEffect:ledger?.vitals?.zoneEffect};
        const result=advanceBattle(row.state,row.terrain,hero,cmd.command,die,travel);
        const closed=["left","lost","won"].includes(result.phase);
        const ongoing=closed&&row.state.rules.edition==="2014"?
          leaveEffects(row.state,hero,travel.now,ledger?.vitals):ledger?.vitals?.ongoing;
        let vitals:InnVitals={mountRecovery:recordMountRecovery(row.state,ledger?.vitals,travel.now),venom:recordVenom(row.state,ledger?.vitals,travel.now),...recordDrainVitals(row.state,ledger?.vitals),ongoing,guardianEffects:row.state.rules.edition==="2014"?travel.guardianEffects:ledger?.vitals?.guardianEffects,weaponEffect:row.state.rules.edition==="2014"?travel.weaponEffect:ledger?.vitals?.weaponEffect,zoneEffect:row.state.rules.edition==="2014"?travel.zoneEffect:ledger?.vitals?.zoneEffect,pack:row.state.rules.edition==="2014"?travel.pack:ledger?.vitals?.pack,...recordParty(row.state,ledger?.vitals,die,result.events,priorFalls,undefined,travel.now),spentByDie:ledger?.vitals?.spentByDie,hp:row.state.wild?.hp??row.state.frame.hp,spent:ledger?.vitals?.spent??0};
        if(revive)vitals=reviveAfterWithdrawal(row.state,vitals,hero,revive,travel.now,die,result.events);
        if(JSON.stringify(hero.inventory)!==itemsBefore){
          await tx.update(characters).set({inventory:hero.inventory}).where(eq(characters.id,characterId));
        }
        // Persist any change to the spellbook, including reaction and item paths.
        if(JSON.stringify(hero.spells)!==bookBefore){
          await tx.update(characters).set({spells:hero.spells}).where(eq(characters.id,characterId));
        }
        if(result.phase==="won")await settleVictory(tx,hero,row.state);
        const update={...(closed&&ledger?.clock.camp?{clock:closeCamp(ledger.clock,row.state,result.events)}:{}),resources:row.state.resources??{wind:false,rages:0,lay:0},vitals,
          activeBattle:closed?null:battleId};
        await tx.insert(innRecovery).values({characterId,...update})
          .onConflictDoUpdate({target:innRecovery.characterId,set:update});
        await tx.update(battles).set({state:row.state}).where(eq(battles.id,battleId));
        await tx.insert(journal).values({key,battleId,revision:result.revision,
          action:cmd.command.kind,fingerprint,result});
        if(result.strike) await tx.insert(weaponStrikes).values({
          key:JSON.stringify([characterId,battleId,result.round,result.strike.slot+(row.state.surged?4:0)]),characterId,fingerprint,result:result.strike
        });
        return result;
      });
      res.json(reply);
    }catch(error){
      if(error instanceof Error&&error.name==="ZodError") return void res.status(400).json({message:"Invalid battle command"});
      next(error instanceof RangeError?fail(422,error.message):error);
    }
  };
  app.post(base,auth,handle);
  app.post(base+"/:battleId",auth,handle);
  app.get(base,auth,async(req,res,next)=>{
    try{
      const quest=String(req.query.quest??"");
      const [row]=await db.select({id:battles.id,phase:sql<string>`${battles.state}->>'phase'`,
        round:sql<number>`(${battles.state}->>'round')::int`}).from(battles)
        .innerJoin(characters,eq(characters.id,battles.characterId))
        .where(and(eq(battles.characterId,req.params.characterId),eq(characters.userId,req.session.userId!),
          sql`${battles.state}->>'quest' = ${quest}`,sql`${battles.state}->>'salt' IS NOT NULL`))
        .orderBy(desc(battles.created)).limit(1);
      res.set("Cache-Control","no-store").json(row&&!["lost","left","won"].includes(row.phase)?row:null);
    }catch(e){next(e)}
  });
  app.get(base+"/:battleId",auth,async(req,res,next)=>{
    try{
      const [row]=await db.select({state:battles.state,terrain:battles.terrain,race:characters.race}).from(battles)
        .innerJoin(characters,eq(characters.id,battles.characterId))
        .where(and(eq(battles.id,req.params.battleId),eq(battles.characterId,req.params.characterId),
          eq(characters.userId,req.session.userId!)));
      if(!row) throw fail(404,"Encounter unavailable");
      if(row.state.rules.edition==="2014")
        row.state.moveOptions=playerMoveOptions(row.state,guardianTerrain(row.state,row.terrain),
          {id:req.params.characterId,race:row.race});
      const since=Number(req.query.after??-1);
      if(!Number.isSafeInteger(since)) throw fail(400,"Invalid revision");
      if(req.query.resume==="1"){
        // Retrieve the original checkpoint and recent traces, without transferring
        // the first hundred full snapshots or losing the end of long fights.
        const [opening]=await db.select({checkpoint:sql<string|null>`${journal.result}->>'checkpoint'`})
          .from(journal).where(and(eq(journal.battleId,row.state.id),eq(journal.revision,0)));
        const tail=await db.select({events:sql<unknown[]>`${journal.result}->'events'`}).from(journal)
          .where(and(eq(journal.battleId,row.state.id),sql`${journal.revision} <= ${row.state.revision}`))
          .orderBy(desc(journal.revision)).limit(32);
        return void res.set("Cache-Control","no-store").json({battle:row.state,checkpoint:opening?.checkpoint,
          events:tail.reverse().flatMap(item=>item.events??[]).slice(-18)});
      }
      const history=await db.select({revision:journal.revision,action:journal.action,result:journal.result})
        .from(journal).where(and(eq(journal.battleId,row.state.id),gt(journal.revision,since)))
        .orderBy(asc(journal.revision)).limit(100);
      res.set("Cache-Control","no-store").json({battle:row.state,history:history.filter(e=>e.revision<=row.state.revision)});
    }catch(e){next(e)}
  });
}
