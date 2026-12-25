import {reducedMaximum} from "./drainLedger";
import {finishRevivalClock,leaveCorpse,leaveRevival} from "./revivalClock";
import {getSpellSlots} from "@shared/spellcasting";
import {innParty} from "@shared/innParty";
import {getScaledAbilityScores,NPC_CLASS_TEMPLATES} from "@shared/npcCompanions";
import {getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {corpseDeadline,hitDie,hourMs,restMember,type AllyVitals,type InnRoster,type InnVitals} from "@shared/expedition";
import {active,cannotAct,createResolver,revivalPenalty,validRevivalPenalty,type Die,type Trace} from "@shared/rulesEngine/resolution";
import {sing} from "@shared/rulesEngine/songOfRest";
import type {Battle,Setup} from "@shared/rulesEngine/battle";
import type {Character} from "@shared/schema";
import {deathSave} from "./actorTurns";
import {dead,dying,stabilize} from "./firstAid";

type Allies=NonNullable<InnVitals["allies"]>;

// Imported pre-ledger saves can still have the three successes that stabilized
// someone. Death takes precedence if a contradictory stable flag was stored.
function normalizeFall(fall:Setup["party"][number]["fallen"]){
  if(!fall)return;
  if(fall.dead||fall.failures>=3)return {...fall,stable:false,dead:true};
  if(fall.stable||fall.successes>=3)return {successes:0,failures:0,stable:true,dead:false};
  return {...fall,dead:false};
}

export function drainedMaximum(max:number,id:string,drain:InnVitals["drain"]){
  return reducedMaximum(max,drain?.[id]);
}

export function clearDrain(v:InnVitals,id:string){
  if(v.drain){
    delete v.drain[id];
    if(!Object.keys(v.drain).length)delete v.drain;
  }
  if(v.drainApplications){
    delete v.drainApplications[id];
    if(!Object.keys(v.drainApplications).length)delete v.drainApplications;
  }
}

export function recruitVitals(heroLevel:number,vitals:InnVitals,ids:string[]):InnVitals{
  const roster=innParty(heroLevel);
  const allies={...vitals.allies};
  for(const id of ids){
    const npc=roster.find(candidate=>candidate.id===id);
    if(!npc)throw new RangeError("Unknown Inn recruit");
    const key="companion-"+id;
    allies[key]??={hp:npc.maxHp,spent:0,used:{},wind:false};
  }
  return {...vitals,allies};
}

// A roster recorded by the Inn supplies membership, names, maximums and
// initial resources. The encounter's original level list still drives its map.
function recordedParty(input:Setup,roster:InnRoster,heroLevel:number){
  if(input.party.length!==roster.ids.length||roster.ids.some((id,i)=>input.party[i]?.id!=="companion-"+id))
    throw new RangeError("Refresh the Inn roster before starting another fight");
  const available=innParty(heroLevel);
  return roster.ids.map(id=>{
    const npc=available.find(n=>n.id===id);
    if(!npc)throw new RangeError("Unknown Inn recruit");
    return {id:"companion-"+id,name:npc.name,class:npc.class,level:npc.level,
      maxHp:npc.maxHp,currentHp:npc.maxHp,used:{},wind:false};
  });
}

export function restoreParty(input:Setup,prior:InnVitals|null|undefined,heroLevel:number,recorded?:InnRoster){
  const classic=input.rules?.edition==="2014";
  if(classic&&recorded)input.party=recordedParty(input,recorded,heroLevel);
  const roster=classic?innParty(heroLevel):[];
  // The expedition's original level count can include recruits who have
  // fallen since departure. All Inn recruits scale with the locked sheet.
  if(classic&&(!input.levels.length||input.levels.length>input.party.length+1||
    input.levels.some(level=>level!==heroLevel)))throw new RangeError("Invalid party level");
  const seen=new Set<string>();
  for(const p of input.party){
    const record=prior?.allies?.[p.id];
    if(record){
      p.currentHp=Math.min(p.maxHp,record.hp);
      p.fallen=record.hp?undefined:record.fallen;
      p.used={...record.used};
      p.wind=record.wind;
    }
    if(!classic)continue;
    const npc=roster.find(n=>"companion-"+n.id===p.id);
    if(!npc||seen.has(p.id)||npc.class!==p.class||npc.level!==p.level)
      throw new RangeError("Invalid companion");
    // A resumed UI may show either maximum. Only the saved ledger can
    // validate a reduced one. Encounter setup applies the drain once.
    const cap=drainedMaximum(npc.maxHp,p.id,prior?.drain);
    if(p.maxHp!==npc.maxHp&&p.maxHp!==cap)throw new RangeError("Invalid companion");
    seen.add(p.id);
    p.name=npc.name;
    p.maxHp=npc.maxHp;
    p.currentHp=Math.min(p.currentHp,cap);
    p.fallen=p.currentHp?undefined:normalizeFall(p.fallen);
    Object.assign(p,partyBudget(npc,p,"2014"));
  }
}

// Older expeditions may report costs before the first server checkpoint.
// Keep valid expenditures, never import a new tier or a different class's power.
// restoreParty replaces stale client costs before this normalization.
export function partyBudget(npc:{class:string;level:number},p:Pick<Setup["party"][number],"used"|"wind">,edition:Setup["rules"]["edition"]){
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
  // Run post-combat saves against a private initiative cursor. Ordinary
  // HP and saves still belong to the encounter. No other turn effects run.
  const settled={...b,deathSaves:b.deathSaves??={},initiative:{...b.initiative}};
  // Five saves suffice to reach three successes or failures.
  for(let step=0;step<order.length*5&&needsAid();step++){
    settled.round=b.round+Math.floor((index+step)/order.length);
    settled.initiative.currentIndex=(index+step)%order.length;
    const turn=order[settled.initiative.currentIndex],a=actors.find(x=>x.id===turn.id);
    if(!a)continue;
    if(!a.currentHp){
      if(deathSave(settled,a.id,r,hero)){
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
    stabilize(b,r,turn.name,needsAid()!,bonus,a,hero);
  }
  finishRevivalClock(b,settled);
  if(dead(b,"player")&&b.phase==="won")b.phase="lost";
  events.push(...r.events);
}

// Persist only real recruits. The same rows survive dismissal and rehiring,
// while summons and temporary forms never enter the rest ledger.
export function recordParty(b:Battle,prior:InnVitals|null|undefined,die:Die,events:Trace,priorFalls?:Set<object>,
  initialParty?:Setup["party"],now?:number){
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
  const roster=b.rules.edition==="2014"?innParty(b.levels[0]):undefined;
  for(const a of b.frame.party){
    const resource=b.partyResources[a.id];
    if(!resource||b.summons?.ids.includes(a.id))continue;
    const npc=roster?.find(n=>"companion-"+n.id===a.id);
    if(roster&&!npc)continue;
    const old=allies[a.id];
    const hp=npc?Math.min(a.currentHp,drainedMaximum(npc.maxHp,a.id,b.drain)):a.currentHp;
    const budget=npc?partyBudget(npc,resource,"2014"):{used:{...resource.used},wind:resource.wind};
    // A first import can account for spent Hit Dice, but can never
    // refresh a ledger entry, even one whose recorded cost is zero.
    const imported=npc&&!old?initialParty?.find(p=>p.id===a.id)?.spentDice:undefined;
    const spent=old?.spent??(npc&&imported!==undefined&&Number.isInteger(imported)&&imported>0?
      Math.min(npc.level,imported):0);
    const classic=b.rules.edition==="2014";
    const revival=closed&&classic?leaveRevival(b,a.id,now):!classic&&!hp?old?.revival:undefined;
    const corpse=closed&&classic?leaveCorpse(b,a.id,now):!classic&&!hp?old?.corpse:undefined;
    const penalty=classic?revivalPenalty(a.conditions):validRevivalPenalty(old?.revivalPenalty);
    const fall=b.deathSaves?.[a.id];
    const wakeHours=timer(a.id,hp,old?.wakeHours);
    const stableDeadline=old?.wakeAt&&(!priorFalls||fall&&priorFalls.has(fall))?old.wakeAt:undefined;
    const wakeAt=wakeHours?(stableDeadline??(classic&&now!==undefined?now+wakeHours*hourMs:undefined)):undefined;
    allies[a.id]={hp,spent,...budget,...(old?.arcaneRecoveryUsed?{arcaneRecoveryUsed:true}:{}),...(revival?{revival}:{}),...(corpse?{corpse}:{}),
      ...(penalty?{revivalPenalty:penalty}:{}),
      fallen:hp?undefined:fall,wakeHours,...(wakeAt?{wakeAt}:{})};
  }
  const wakeHours=timer("player",b.frame.hp);
  const wakeAt=wakeHours&&now!==undefined?now+wakeHours*hourMs:undefined;
  events.push(...r.events);
  return {allies,wakeHours,...(wakeAt?{wakeAt}:{})};
}

function wake(member:AllyVitals,hours:number,now?:number){
  if(hours>=1){
    // Upgrade a trusted legacy minute before resting clears it. An old
    // death without a clock never gets a fresh ten-day window.
    if(!member.corpse&&member.revival){
      const {savedAt}=member.revival;
      const until=corpseDeadline(member,savedAt);
      if(until!==undefined)member.corpse={savedAt,until};
    }
    delete member.revival;
  }
  if(member.hp||member.fallen?.dead||!member.fallen?.stable||!member.wakeHours)return;
  if(member.wakeAt!==undefined&&now!==undefined){
    if(member.wakeAt>now)return;
  }else{
    member.wakeHours-=hours;
    if(member.wakeHours>0){
      if(now!==undefined)member.wakeAt=now+member.wakeHours*hourMs;
      return;
    }
  }
  member.hp=1;
  delete member.wakeHours;
  delete member.wakeAt;
  delete member.fallen;
}

// Advancing the clock is separate from completing a rest. A stabilized
// recruit who wakes during a rest still lacks that rest's eligibility.
export function advanceRecruitTime(heroLevel:number,v:InnVitals,hours:number,now?:number){
  const events:Trace=[];
  if(!v.allies)return events;
  v.allies={...v.allies};
  for(const npc of innParty(heroLevel)){
    const id="companion-"+npc.id;
    const old=v.allies[id];
    if(!old||!drainedMaximum(npc.maxHp,id,v.drain))continue;
    // Only absolute wake deadlines can age through unscheduled game time.
    if(!hours&&(!old.wakeAt||now===undefined||old.wakeAt>now))continue;
    const member={...old};
    wake(member,hours,now);
    v.allies[id]=member;
    if(!old.hp&&member.hp)events.push({kind:"effect",message:npc.name+" wakes with 1 HP."});
  }
  return events;
}

// Trance advances time for the expedition. Only the hero takes this rest.
export function waitThroughTrance(hero:Character,v:InnVitals,now?:number,hours=4){
  return advanceRecruitTime(hero.level,v,hours,now);
}

export function remainingHeroWakeHours(v:InnVitals,now?:number){
  if(v.hp||!v.wakeHours)throw new RangeError("No stable hero awaiting recovery");
  return now!==undefined&&v.wakeAt!==undefined&&Number.isSafeInteger(v.wakeAt)?
    Math.min(v.wakeHours,Math.max(0,(v.wakeAt-now)/hourMs)):v.wakeHours;
}

export function wakeStableHero(v:InnVitals,now:number){
  if(v.hp||!v.wakeHours||v.wakeAt===undefined||!Number.isSafeInteger(v.wakeAt)||v.wakeAt>now)return false;
  v.hp=1;
  delete v.wakeHours;
  delete v.wakeAt;
  return true;
}

export function waitForRecovery(v:InnVitals,now?:number){
  const hours=remainingHeroWakeHours(v,now);
  for(const ally of Object.values(v.allies??{}))wake(ally,hours,now!==undefined?now+hours*hourMs:undefined);
  return {...v,hp:1,wakeHours:undefined,wakeAt:undefined};
}

// Pick the largest legal total, preferring higher tiers for ties. Taking
// the highest slot greedily can waste a point (e.g. 3 vs 2+2 at level 8).
function recoverWizardSlots(level:number,member:AllyVitals){
  if(member.arcaneRecoveryUsed)return [];
  const limit=Math.ceil(level/2),slots=getSpellSlots("wizard",level);
  const plans=new Map<number,number[]>([[0,[]]]);
  for(let tier=5;tier>=1;tier--){
    const count=member.used[tier]??0;
    if(!Number.isSafeInteger(count)||count>(slots[tier]??0))continue;
    for(let i=0;i<count;i++){
      for(let total=limit;tier<=total;total--){
        const previous=plans.get(total-tier);
        if(previous&&!plans.has(total))plans.set(total,[...previous,tier]);
      }
    }
  }
  const choice=plans.get(Math.max(...plans.keys()))!;
  if(choice.length){
    member.arcaneRecoveryUsed=true;
    member.used={...member.used};
    for(const tier of choice){
      member.used[tier]--;
      if(!member.used[tier])delete member.used[tier];
    }
  }
  return choice;
}

export function restAllies(hero:Character,v:InnVitals,long:boolean,edition:"2014"|"2024",die:Die,now?:number,camp?:import("@shared/innCamp").InterruptedCamp){
  const r=createResolver(die);
  for(const npc of innParty(hero.level)){
    const id="companion-"+npc.id,member=v.allies?.[id];
    if(!member)continue;
    const cap=edition==="2014"?drainedMaximum(npc.maxHp,id,v.drain):npc.maxHp;
    member.hp=Math.min(member.hp,cap);
    if(!cap)continue;
    if(!member.hp){
      wake(member,long?8-(camp?.hours??0):1,edition==="2014"?now:undefined);
      if(member.hp)r.events.push({kind:"effect",message:npc.name+" wakes with 1 HP."});
      continue;
    }
    if(camp&&!camp.eligible.includes(id))continue;
    const con=stats(npc.class,npc.level).con,sides=hitDie(npc.class);
    // Waking at 1 HP during the rest does not qualify for its benefits.
    if(long&&edition==="2014"){
      clearDrain(v,id);
      delete member.arcaneRecoveryUsed;
      const penalty=validRevivalPenalty(member.revivalPenalty);
      if(penalty>1)member.revivalPenalty=penalty-1;
      else delete member.revivalPenalty;
      if(penalty)r.events.push({kind:"effect",message:npc.name+" · Raise Dead · "+
        (penalty>1?"penalty reduced to −"+(penalty-1):"penalty cleared")});
    }
    const before=member.hp,spent=Math.min(member.spent,npc.level);
    const roll=()=>(r.roll(npc.name+" · Hit Die",sides).kept-1)/sides;
    // Reassess after each roll. Conserve remaining dice once out of
    // immediate danger. A failed roll does not consume Song of Rest.
    let song=v.song??0;
    let state={...npc,maxHp:long?npc.maxHp:cap,currentHp:before,spent,con};
    do{
      const next=restMember(state,long,roll,edition);
      const result=sing(state.spent,next,song,d=>r.roll(npc.name+" · Song of Rest",d).kept,state.currentHp);
      if(result.currentHp>state.currentHp)song=0;
      state={...state,...result};
    }while(!long&&edition==="2014"&&state.spent<npc.level&&state.currentHp*2<cap);
    member.hp=state.currentHp;
    member.spent=state.spent;
    if(!long&&edition==="2014"&&npc.class==="Wizard"){
      const tiers=recoverWizardSlots(npc.level,member);
      if(tiers.length)r.events.push({kind:"effect",message:npc.name+" · Arcane Recovery · restored slot levels "+tiers.join(", ")});
    }
    member.wind=false;
    if(long||npc.class.toLowerCase()==="warlock")member.used={};
    if(member.hp>before)r.events.push({kind:"effect",message:npc.name+" regains "+(member.hp-before)+" HP."});
  }
  return r.events;
}
