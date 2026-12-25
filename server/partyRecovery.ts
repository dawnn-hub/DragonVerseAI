import {getSpellSlots} from "@shared/spellcasting";
import {innParty} from "@shared/innParty";
import {getScaledAbilityScores,NPC_CLASS_TEMPLATES} from "@shared/npcCompanions";
import {getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {hitDie,restMember,type AllyVitals,type InnVitals} from "@shared/expedition";
import {active,cannotAct,createResolver,type Die,type Trace} from "@shared/rulesEngine/resolution";
import {sing} from "@shared/rulesEngine/songOfRest";
import type {Battle,Setup} from "@shared/rulesEngine/battle";
import type {Character} from "@shared/schema";
import {deathSave} from "./actorTurns";
import {dead,dying,stabilize} from "./firstAid";

type Allies=NonNullable<InnVitals["allies"]>;

export function restoreParty(input:Setup,prior?:InnVitals|null){
  for(const p of input.party){
    const record=prior?.allies?.[p.id];
    if(!record)continue;
    p.currentHp=Math.min(p.maxHp,record.hp);
    p.fallen=record.hp?undefined:record.fallen;
    p.used={...record.used};
    p.wind=record.wind;
  }
}

// Older expeditions may report costs before the first server checkpoint.
// Keep valid expenditures, never import a new tier or a different class's power.
// restoreParty replaces stale client costs before this normalization.
export function partyBudget(npc:{class:string;level:number},p:Setup["party"][number],edition:Setup["rules"]["edition"]){
  if(edition!=="2014")return {used:{...p.used},wind:!!p.wind};
  const used:Record<string,number>={};
  for(const [tier,max] of Object.entries(getSpellSlots(npc.class.toLowerCase(),npc.level))){
    const spent=p.used?.[tier]??0;
    if(spent>0)used[tier]=Math.min(max,spent);
  }
  return {used,wind:npc.class==="Fighter"&&!!p.wind};
}

function stats(cls:string,level:number){
  const profile=NPC_CLASS_TEMPLATES[cls.toLowerCase()];
  return getScaledAbilityScores(profile.baseStats,profile.primaryAbility,level);
}

// After the last hostile falls, continue in initiative order. The Inn
// assumes free access to the wounded once the battlefield is safe.
export function finishSaves(b:Battle,hero:Character,die:Die,events:Trace){
  if(b.rules.edition!=="2014")return;
  const pc={id:"player",position:b.position,currentHp:b.frame.hp,temporaryHp:b.frame.temp,conditions:b.frame.conditions};
  const actors=[pc,...b.frame.party.filter(a=>!b.summons?.ids.includes(a.id))];
  const needsAid=()=>actors.filter(a=>dying(b,a.id)).sort((x,y)=>
    (b.deathSaves?.[y.id]?.failures??0)-(b.deathSaves?.[x.id]?.failures??0))[0];
  if(!needsAid())return;
  const r=createResolver(die),order=b.initiative.combatants,index=b.initiative.currentIndex+1;
  const roster=innParty(hero.level);
  // Five saves suffice to reach three successes or failures.
  for(let step=0;step<order.length*5&&needsAid();step++){
    const turn=order[(index+step)%order.length],a=actors.find(x=>x.id===turn.id);
    if(!a)continue;
    if(!a.currentHp){
      if(deathSave(b,a.id,r,hero)){
        a.currentHp=1;
        if(a===pc)b.frame.hp=1;
      }
      if(!a.currentHp||!needsAid())continue;
    }
    if(b.phase!=="won"||cannotAct(active(a.conditions)))continue;
    const npc=roster.find(x=>"companion-"+x.id===a.id);
    const skills=hero.skills as Record<string,{proficient?:boolean;expertise?:boolean}>|null;
    const skill=skills?.medicine??skills?.Medicine;
    const bonus=npc?getAbilityMod(stats(npc.class,npc.level).wis):
      getAbilityMod(hero.wis)+getProficiencyBonus(hero.level)*(skill?.expertise?2:skill?.proficient?1:0);
    stabilize(b,r,turn.name,needsAid()!,bonus,a,hero.id);
  }
  if(dead(b,"player")&&b.phase==="won")b.phase="lost";
  events.push(...r.events);
}

// Persist only real recruits. The same rows survive dismissal and rehiring,
// while summons and temporary forms never enter the rest ledger.
export function recordParty(b:Battle,prior:InnVitals|null|undefined,die:Die,events:Trace,priorFalls?:Set<object>){
  const allies:Allies={...prior?.allies};
  const closed=["won","left","lost"].includes(b.phase);
  const r=createResolver(die);
  function timer(id:string,hp:number,remaining?:number){
    const fall=b.deathSaves?.[id];
    if(hp||!fall?.stable||fall.dead)return;
    // Damage or fresh treatment replaces the death-save record.
    if(remaining&&(!priorFalls||priorFalls.has(fall)))return remaining;
    if(closed&&b.rules.edition==="2014"){
      const name=b.initiative.combatants.find(x=>x.id===id)?.name??id;
      return r.roll(name+" · hours to regain 1 HP",4).total;
    }
  }
  for(const a of b.frame.party){
    const resource=b.partyResources[a.id];
    if(!resource||b.summons?.ids.includes(a.id))continue;
    const old=allies[a.id];
    allies[a.id]={hp:a.currentHp,spent:old?.spent??0,wind:resource.wind,used:{...resource.used},
      fallen:a.currentHp?undefined:b.deathSaves?.[a.id],wakeHours:timer(a.id,a.currentHp,old?.wakeHours)};
  }
  const wakeHours=timer("player",b.frame.hp);
  events.push(...r.events);
  return {allies,wakeHours};
}

function wake(member:AllyVitals,hours:number){
  if(member.hp||member.fallen?.dead||!member.fallen?.stable||!member.wakeHours)return;
  member.wakeHours-=hours;
  if(member.wakeHours>0)return;
  member.hp=1;
  delete member.wakeHours;
  delete member.fallen;
}

export function waitForRecovery(v:InnVitals){
  if(v.hp||!v.wakeHours)throw new RangeError("No stable hero awaiting recovery");
  for(const ally of Object.values(v.allies??{}))wake(ally,v.wakeHours);
  return {...v,hp:1,wakeHours:undefined};
}

export function restAllies(hero:Character,v:InnVitals,long:boolean,edition:"2014"|"2024",die:Die){
  const r=createResolver(die);
  for(const npc of innParty(hero.level)){
    const member=v.allies?.["companion-"+npc.id];
    if(!member)continue;
    if(!member.hp){
      wake(member,long?8:1);
      if(member.hp)r.events.push({kind:"effect",message:npc.name+" wakes with 1 HP."});
      continue;
    }
    const con=stats(npc.class,npc.level).con,sides=hitDie(npc.class);
    const before=Math.min(member.hp,npc.maxHp),spent=Math.min(member.spent,npc.level);
    const next=restMember({...npc,currentHp:before,spent,con},long,
      ()=>(r.roll(npc.name+" · Hit Die",sides).kept-1)/sides,edition);
    const result=sing(spent,next,v.song??0,d=>r.roll(npc.name+" · Song of Rest",d).kept,before);
    member.hp=result.currentHp;
    member.spent=result.spent;
    member.wind=false;
    if(long||npc.class.toLowerCase()==="warlock")member.used={};
    if(member.hp>before)r.events.push({kind:"effect",message:npc.name+" regains "+(member.hp-before)+" HP."});
  }
  return r.events;
}
