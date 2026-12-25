import {enterEffects} from "./innOngoing";
import {wearsPeriapt} from "./innWoundClosure";
import {waitForRecovery} from "./partyRecovery";
import {z} from "zod";
import type {Character} from "@shared/schema";
import type {InnVitals} from "@shared/expedition";
import {hitDice,dieLedger} from "@shared/rulesEngine/hitDice";
import {restMember} from "@shared/expedition";
import {calculateMaxHP,getAbilityMod} from "@shared/combatStats";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {songDie,sing} from "@shared/rulesEngine/songOfRest";
import {createResolver,type Die,type Trace} from "@shared/rulesEngine/resolution";
import type {Battle} from "@shared/rulesEngine/battle";
import {getSpellEffect} from "@shared/spellcasting";
import {resolvePlayerAction} from "./playerActions";

export const baseline=z.object({hp:z.number().int().min(0).max(100000).optional(),spent:z.number().int().min(0).max(20).optional()});
export const careRequest=baseline.extend({
  requestId:z.string().uuid(),edition:z.enum(["2014","2024"]),
  action:z.discriminatedUnion("kind",[
    z.object({kind:z.literal("wait")}),
    z.object({kind:z.literal("rescue")}),
    z.object({kind:z.literal("die"),sides:z.number().int().min(6).max(12).optional(),rest:z.string().uuid(),expected:z.number().int().min(0).max(20)}),
    z.object({kind:z.literal("drink"),name:z.string().min(1).max(160)}),
    z.object({kind:z.literal("cast"),spell:z.string().min(1).max(160),tier:z.number().int().min(1).max(9)})
  ])
});

export function currentVitals(hero:Character,old:InnVitals|null|undefined,input:z.infer<typeof baseline>):InnVitals{
  const max=calculateMaxHP(resolveCharacter(hero).hero);
  return {...old,hp:Math.min(old?.hp??input.hp??max,max),spent:Math.min(hero.level,old?.spent??input.spent??0)};
}

export function restVitals(hero:Character,prior:InnVitals,long:boolean,edition:"2014"|"2024",requestId:string):InnVitals{
  if(!prior.hp)throw new RangeError("Seek aid at the Inn before resting.");
  const sheet=resolveCharacter(hero);
  if(!long)return {...prior,rest:requestId,song:songDie(sheet.levels.bard??0,edition)};
  const next=restMember({...sheet.hero,spent:prior.spent,currentHp:prior.hp,maxHp:calculateMaxHP(sheet.hero)},true,Math.random,edition);
  const pools=hitDice(hero,prior);
  // When the 2014 recovery budget is limited, replenish larger dice first.
  let recover=prior.spent-next.spent;
  for(const pool of pools.sort((a,b)=>b.sides-a.sides)){
    const n=Math.min(recover,pool.spent);
    pool.spent-=n;
    recover-=n;
  }
  return {hp:next.currentHp,spent:next.spent,...dieLedger(pools),...(prior.allies?{allies:prior.allies}:{})};
}

export function care(hero:Character,v:InnVitals,input:z.infer<typeof careRequest>,die:Die,now?:number):{vitals:InnVitals;events:Trace}{
  const {action,edition}=input;
  if(action.kind==="wait")return {vitals:waitForRecovery(v),events:[]};
  if(action.kind==="rescue"){
    for(const member of Object.values(v.allies??{}))if(!member.hp){
      member.hp=1;delete member.fallen;delete member.wakeHours;
    }
    return {vitals:{...v,hp:v.hp||1,wakeHours:undefined},events:[]};
  }
  const sheet=resolveCharacter(hero),maxHp=calculateMaxHP(sheet.hero);
  if(!v.hp||v.hp>=maxHp)throw new RangeError(v.hp?"Already at full health":"Seek aid at the Inn.");
  if(action.kind==="die"){
    if(v.rest!==action.rest||v.spent!==action.expected||v.spent>=hero.level)throw new RangeError("Hit Die unavailable for this rest");
    const pools=hitDice(hero,v);
    const pool=pools.find(p=>p.spent<p.total&&(action.sides===undefined||action.sides===p.sides));
    if(!pool)throw new RangeError("Hit Die unavailable for this class");
    pool.spent++;
    const r=createResolver(die),sides=pool.sides;
    const con=getAbilityMod(sheet.hero.con);
    const roll=r.roll("Hit Die",sides,1,con);
    // Durable sets a minimum on the recovery total. The Inn doubles
    // that adjusted amount, not the separate Song of Rest die.
    let amount=Math.max(0,roll.total);
    if(edition==="2014"){
      const minimum=Math.max(2,2*con);
      if(sheet.feats.has("durable")&&amount<minimum){
        amount=minimum;
        r.events.push({kind:"effect",message:"Durable · minimum recovery "+amount+" HP"});
      }
      if(amount&&wearsPeriapt(sheet.hero)){
        amount*=2;
        r.events.push({kind:"effect",message:"Periapt of Wound Closure · doubled Hit Die recovery to "+amount+" HP"});
      }
    }
    const next=sing(v.spent,{spent:v.spent+1,currentHp:Math.min(maxHp,v.hp+amount),maxHp},
      v.song??0,n=>r.roll("Song of Rest",n).kept,v.hp);
    // A zero-healing die is still spent. Keep the song for the first
    // successful recovery during this same rest, even across a reload.
    return {vitals:{...v,...dieLedger(pools),hp:next.currentHp,spent:next.spent,song:next.currentHp>v.hp?0:v.song??0},events:r.events};
  }
  if(action.kind==="cast"&&getSpellEffect(action.spell)?.type!=="healing")throw new RangeError("Choose a healing spell");
  // A self-only frame lets field healing use the combat spell and potion checks.
  const beacon=edition==="2014"&&now!==undefined?enterEffects(hero,v,now).find(c=>
    c.id==="beacon_of_hope"&&(!c.targets||c.targets.includes("player"))):undefined;
  const position={q:0,r:0};
  const b:Battle={id:"field",salt:"",levels:[hero.level],quest:"",zone:"",encounter:"",origin:position,mapRevision:"",
    rules:{edition,flanking:false,autoDodge:false},phase:"player",revision:0,round:1,monsters:[],movement:0,slots:0,sneak:false,
    position,maxHp,partyResources:{},frame:{hp:v.hp,temp:0,raging:false,conditions:beacon?[beacon]:[],party:[],enemies:[],action:false,bonus:false},
    initiative:{currentIndex:0,roundNumber:1,isPlayerTurn:true,turnPhase:"movement",combatants:[
      {id:"player",name:hero.name,type:"player",maxHp,currentHp:v.hp,position,initiative:0,dexMod:0,isActive:true,hasActed:false,hasMoved:false}]}};
  const caster=action.kind==="drink"?hero:sheet.hero;
  const events=resolvePlayerAction(b,caster,action.kind==="drink"?action:{...action,target:"player"},die);
  if(action.kind==="cast")hero.spells=caster.spells;
  return {vitals:{...(v.allies?{allies:v.allies}:{}),hp:b.frame.hp,spent:v.spent,...dieLedger(hitDice(hero,v))},events};
}
