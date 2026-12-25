import {z} from "zod";
import type {Character} from "@shared/schema";
import type {InnVitals} from "@shared/expedition";
import {hitDie,restMember} from "@shared/expedition";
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
    z.object({kind:z.literal("rescue")}),
    z.object({kind:z.literal("die"),rest:z.string().uuid(),expected:z.number().int().min(0).max(20)}),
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
  if(!long)return {hp:prior.hp,spent:prior.spent,rest:requestId,song:songDie(sheet.levels.bard??0,edition)};
  const next=restMember({...sheet.hero,spent:prior.spent,currentHp:prior.hp,maxHp:calculateMaxHP(sheet.hero)},true,Math.random,edition);
  return {hp:next.currentHp,spent:next.spent};
}

export function care(hero:Character,v:InnVitals,input:z.infer<typeof careRequest>,die:Die):{vitals:InnVitals;events:Trace}{
  const {action,edition}=input;
  if(action.kind==="rescue")return {vitals:{...v,hp:v.hp||1},events:[]};
  const sheet=resolveCharacter(hero),maxHp=calculateMaxHP(sheet.hero);
  if(!v.hp||v.hp>=maxHp)throw new RangeError(v.hp?"Already at full health":"Seek aid at the Inn.");
  if(action.kind==="die"){
    if(v.rest!==action.rest||v.spent!==action.expected||v.spent>=hero.level)throw new RangeError("Hit Die unavailable for this rest");
    const r=createResolver(die),sides=hitDie(hero.class);
    const roll=r.roll("Hit Die",sides,1,getAbilityMod(sheet.hero.con));
    const next=sing(v.spent,{spent:v.spent+1,currentHp:Math.min(maxHp,v.hp+Math.max(0,roll.total)),maxHp},
      v.song??0,n=>r.roll("Song of Rest",n).kept);
    return {vitals:{...v,hp:next.currentHp,spent:next.spent,song:0},events:r.events};
  }
  if(action.kind==="cast"&&getSpellEffect(action.spell)?.type!=="healing")throw new RangeError("Choose a healing spell");
  // A self-only frame lets field healing use the combat spell and potion checks.
  const position={q:0,r:0};
  const b:Battle={id:"field",salt:"",levels:[hero.level],quest:"",zone:"",encounter:"",origin:position,mapRevision:"",
    rules:{edition,flanking:false,autoDodge:false},phase:"player",revision:0,round:1,monsters:[],movement:0,slots:0,sneak:false,
    position,maxHp,partyResources:{},frame:{hp:v.hp,temp:0,raging:false,conditions:[],party:[],enemies:[],action:false,bonus:false},
    initiative:{currentIndex:0,roundNumber:1,isPlayerTurn:true,turnPhase:"movement",combatants:[
      {id:"player",name:hero.name,type:"player",maxHp,currentHp:v.hp,position,initiative:0,dexMod:0,isActive:true,hasActed:false,hasMoved:false}]}};
  const caster=action.kind==="drink"?hero:sheet.hero;
  const events=resolvePlayerAction(b,caster,action.kind==="drink"?action:{...action,target:"player"},die);
  if(action.kind==="cast")hero.spells=caster.spells;
  return {vitals:{hp:b.frame.hp,spent:v.spent},events};
}
