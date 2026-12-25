import {canRestoreInField} from "@shared/rulesEngine/fieldRestoration";
import {isAntitoxin} from "./innAntitoxin";
import {enterDrainApplications,recordDrainVitals} from "./drainLedger";
import {venomParalyzes,activeVenom,enterVenom} from "./venomLedger";
import {enterEffects,leaveEffects,revealInField} from "./innOngoing";
import {isDarkvision} from "@shared/rulesEngine/innDarkvision";
import {isFreedomOfMovement} from "@shared/rulesEngine/innFreedom";
import {wearsPeriapt} from "./innWoundClosure";
import {clearDrain,drainedMaximum,remainingHeroWakeHours,waitForRecovery} from "./partyRecovery";
import {innParty} from "@shared/innParty";
import {z} from "zod";
import type {Character} from "@shared/schema";
import {corpseDeadline,hourMs,type InnVitals} from "@shared/expedition";
import {consumeBudget} from "@shared/rulesEngine/casting";
import {checkComponents} from "@shared/rulesEngine/components";
import {raiseDeadSource} from "@shared/rulesEngine/lifeSpells";
import {hitDice,dieLedger} from "@shared/rulesEngine/hitDice";
import {restMember} from "@shared/expedition";
import {calculateMaxHP,getAbilityMod,untrainedArmor} from "@shared/combatStats";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {songDie,sing} from "@shared/rulesEngine/songOfRest";
import {createResolver,type Die,type Trace} from "@shared/rulesEngine/resolution";
import type {Battle,Command} from "@shared/rulesEngine/battle";
import {getSpellEffect} from "@shared/spellcasting";
import {resolvePlayerAction} from "./playerActions";
import {clearRevival,enterRevivals} from "./revivalClock";

export const baseline=z.object({hp:z.number().int().min(0).max(100000).optional(),spent:z.number().int().min(0).max(20).optional()});
export const careRequest=baseline.extend({
  requestId:z.string().uuid(),edition:z.enum(["2014","2024"]),
  action:z.discriminatedUnion("kind",[
    z.object({kind:z.literal("wait")}),
    z.object({kind:z.literal("rescue")}),
    z.object({kind:z.literal("die"),sides:z.number().int().min(6).max(12).optional(),rest:z.string().uuid(),expected:z.number().int().min(0).max(20)}),
    z.object({kind:z.literal("drink"),name:z.string().min(1).max(160)}),
    z.object({kind:z.literal("cast"),spell:z.string().min(1).max(160),tier:z.number().int().min(1).max(9),
      target:z.string().min(1).max(160).optional(),drainId:z.string().min(1).max(200).optional(),
      venomUntil:z.number().int().positive().safe().optional()})
  ])
});

export function currentVitals(hero:Character,old:InnVitals|null|undefined,input:z.infer<typeof baseline>&{edition?:"2014"|"2024"}):InnVitals{
  const max=drainedMaximum(calculateMaxHP(resolveCharacter(hero).hero),"player",input.edition==="2024"?undefined:old?.drain);
  return {...old,hp:Math.min(old?.hp??input.hp??max,max),spent:Math.min(hero.level,old?.spent??input.spent??0)};
}

export function restVitals(hero:Character,prior:InnVitals,long:boolean,edition:"2014"|"2024",requestId:string):InnVitals{
  const sheet=resolveCharacter(hero),maxHp=calculateMaxHP(sheet.hero);
  const hp=Math.min(prior.hp,drainedMaximum(maxHp,"player",edition==="2014"?prior.drain:undefined));
  if(!hp)throw new RangeError("Seek aid at the Inn before resting.");
  if(!long)return {...prior,hp,rest:requestId,song:songDie(sheet.levels.bard??0,edition)};
  const next=restMember({...sheet.hero,spent:prior.spent,currentHp:hp,maxHp},true,Math.random,edition);
  const pools=hitDice(hero,prior);
  // When the 2014 recovery budget is limited, replenish larger dice first.
  let recover=prior.spent-next.spent;
  for(const pool of pools.sort((a,b)=>b.sides-a.sides)){
    const n=Math.min(recover,pool.spent);
    pool.spent-=n;
    recover-=n;
  }
  const result:InnVitals={hp:next.currentHp,spent:next.spent,...dieLedger(pools),...(prior.allies?{allies:prior.allies}:{})};
  // Companions qualify individually in restAllies, including dismissed recruits.
  if(prior.drain)result.drain={...prior.drain};
  if(prior.drainApplications)result.drainApplications={...prior.drainApplications};
  if(edition==="2014")clearDrain(result,"player");
  return result;
}

type CareReceipt={vitals:InnVitals;events:Trace;elapsedHours?:number;updatedTravel?:true};
type CareCast=Extract<z.infer<typeof careRequest>["action"],{kind:"cast"}>;

function raiseDead(hero:Character,v:InnVitals,action:CareCast,edition:"2014"|"2024",now?:number):CareReceipt{
  const target=action.target,member=target?v.allies?.[target]:undefined;
  const npc=innParty(hero.level).find(n=>"companion-"+n.id===target);
  if(edition!=="2014"||!target||!npc||!member?.fallen?.dead||member.hp!==0)
    throw new RangeError("Choose one deceased recruit for 2014 Raise Dead");
  const ends=(now??NaN)+hourMs,deadline=now!==undefined?corpseDeadline(member,now):undefined;
  if(!Number.isSafeInteger(ends)||deadline===undefined||deadline<ends)
    throw new RangeError("Raise Dead must finish within 10 days of a recorded death");
  if(!drainedMaximum(npc.maxHp,target,v.drain))
    throw new RangeError("Life Drain reduced maximum HP to zero · seek Inn rescue");
  const source=raiseDeadSource(hero,edition);
  if(!source)throw new RangeError("Raise Dead is not known or prepared at these class levels");
  const armor=untrainedArmor(hero,edition);
  if(armor)throw new RangeError("Cannot cast without training in "+armor);
  if(action.tier<5)throw new RangeError("Raise Dead needs a level 5 or higher slot");
  const supplies=checkComponents(hero,{rules:{edition},frame:{conditions:[]}},"Raise Dead",{source});
  if(supplies.reason||!supplies.consume)throw new RangeError(supplies.reason??"Requires one diamond worth at least 500 gp");
  const spells=consumeBudget(hero,action.tier,edition);

  // An hour of uninterrupted casting uses concentration, ends any
  // previous focus and advances expedition time without a rest.
  const raised={...member,hp:1,revivalPenalty:4};
  delete raised.fallen;
  delete raised.wakeHours;
  delete raised.wakeAt;
  delete raised.revival;
  delete raised.corpse;
  const vitals:InnVitals={...v,allies:{...v.allies,[target]:raised}};
  if(vitals.venom){
    vitals.venom={...vitals.venom};
    delete vitals.venom[target];
    if(!Object.keys(vitals.venom).length)delete vitals.venom;
  }
  const endedFocus=!!(v.pack||v.zoneEffect||v.ongoing?.some(effect=>effect.focus));
  if(v.ongoing)vitals.ongoing=v.ongoing.filter(effect=>!effect.focus);
  delete vitals.pack;
  delete vitals.zoneEffect;
  delete vitals.rest;
  delete vitals.song;
  hero.spells=spells;
  supplies.consume.quantity=(supplies.consume.quantity??1)-1;
  const events:Trace=[
    {kind:"effect",message:"Raise Dead · level "+action.tier+" slot · consumed one diamond worth at least 500 gp"},
    {kind:"effect",message:"Raise Dead · "+npc.name+" returns to life at 1 HP · −4 to attacks, saves and ability checks"},
    {kind:"effect",message:"Raise Dead · 1 hour of game time elapsed"}
  ];
  if(endedFocus)events.unshift({kind:"effect",message:"Previous concentration ended during Raise Dead"});
  return {vitals,events,elapsedHours:1};
}

export function care(hero:Character,v:InnVitals,input:z.infer<typeof careRequest>,die:Die,now?:number,roster?:readonly string[]):CareReceipt{
  const {action,edition}=input;
  const antitoxin=action.kind==="drink"&&isAntitoxin(action.name);
  const fieldEffect=action.kind==="cast"?(isDarkvision(action.spell)?"darkvision":
    isFreedomOfMovement(action.spell)?"freedom_of_movement":undefined):undefined;
  if(antitoxin&&(edition!=="2014"||now===undefined))
    throw new RangeError("Antitoxin needs the 2014 expedition clock");
  if(fieldEffect&&action.kind==="cast"&&(edition!=="2014"||now===undefined||action.target!==undefined))
    throw new RangeError("Field "+action.spell+" needs the 2014 expedition clock and targets yourself");
  const remedy=action.kind==="cast"&&/^(lesser|greater)[-_ ]+restoration$/i.test(action.spell.trim());
  if(action.kind==="cast"&&!remedy&&(action.drainId!==undefined||action.venomUntil!==undefined))
    throw new RangeError("Only Restoration can select an affliction");
  const raising=action.kind==="cast"&&/^raise[-_ ]+dead$/i.test(action.spell.trim());
  const reviving=action.kind==="cast"&&/^revivify$/i.test(action.spell.trim());
  const sheet=resolveCharacter(hero),base=calculateMaxHP(sheet.hero);
  const maxHp=drainedMaximum(base,"player",edition==="2014"?v.drain:undefined);
  if(action.kind==="rescue"){
    const events:Trace=[],vitals:InnVitals={...v,hp:v.hp||1,wakeHours:undefined,wakeAt:undefined};
    // Inn service, not ordinary healing. Only lethal reductions must be
    // removed to permit revival. Nonlethal drain still needs a long rest.
    if(v.drain)vitals.drain={...v.drain};
    if(v.drainApplications)vitals.drainApplications={...v.drainApplications};
    function rescue(id:string,name:string,max:number){
      if(edition!=="2014"||!vitals.drain?.[id]||drainedMaximum(max,id,vitals.drain))return;
      clearDrain(vitals,id);
      events.push({kind:"effect",message:"Inn rescue · "+name+" · lethal Life Drain removed · revived at 1 HP"});
    }
    if(!v.hp)rescue("player",hero.name,base);
    const roster=innParty(hero.level);
    for(const [id,member] of Object.entries(vitals.allies??{}))if(!member.hp){
      const npc=roster.find(n=>"companion-"+n.id===id);
      if(npc)rescue(id,npc.name,npc.maxHp);
      member.hp=1;delete member.fallen;delete member.wakeHours;delete member.wakeAt;
      if(edition==="2014"){
        delete member.revival;
        delete member.corpse;
      }
    }
    return {vitals,events};
  }
  if(!maxHp)throw new RangeError("Seek aid at the Inn.");
  if(action.kind==="wait"){
    const at=edition==="2014"?now:undefined;
    return {vitals:waitForRecovery(v,at),events:[],elapsedHours:remainingHeroWakeHours(v,at)};
  }
  if(!v.hp||!reviving&&!remedy&&!raising&&!antitoxin&&!fieldEffect&&v.hp>=maxHp)throw new RangeError(v.hp?"Already at full health":"Seek aid at the Inn.");
  if(edition==="2014"&&(action.kind==="cast"||action.kind==="drink")&&
     activeVenom(v.venom?.player,now??0)&&venomParalyzes(hero))
    throw new RangeError("Paralyzed by spider venom. Rest before taking an action.");
  // Hit Dice and Song of Rest are resolved at the end of the short
  // rest. Casting outside that rest closes its remaining choices.
  if(edition==="2014"&&action.kind==="cast"&&v.rest){
    v={...v};
    delete v.rest;
    delete v.song;
  }
  if(raising&&action.kind==="cast")return raiseDead(hero,v,action,edition,now);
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
  if(action.kind==="cast"&&!reviving&&!remedy&&!fieldEffect&&(action.target!==undefined||getSpellEffect(action.spell)?.type!=="healing"))
    throw new RangeError("Choose a healing spell for yourself");
  // Reuse spell authorization and spending from combat. In field care the
  // hero tends a body already in the expedition ledger at touch distance.
  const beacon=edition==="2014"&&now!==undefined?enterEffects(hero,v,now).find(c=>
    c.id==="beacon_of_hope"&&(!c.targets||c.targets.includes("player"))):undefined;
  const position={q:0,r:0};
  const b:Battle={id:"field",salt:"",levels:[hero.level],quest:"",zone:"",encounter:"",origin:position,mapRevision:"",
    rules:{edition,flanking:false,autoDodge:false},phase:"player",revision:0,round:1,monsters:[],movement:0,slots:0,sneak:false,
    position,maxHp,partyResources:{},frame:{hp:v.hp,temp:0,raging:false,conditions:beacon?[beacon]:[],party:[],enemies:[],action:false,bonus:false},
    initiative:{currentIndex:0,roundNumber:1,isPlayerTurn:true,turnPhase:"movement",combatants:[
      {id:"player",name:hero.name,type:"player",maxHp,currentHp:v.hp,position,initiative:0,dexMod:0,isActive:true,hasActed:false,hasMoved:false}]}};
  if(remedy&&action.kind==="cast"){
    const {target,drainId,venomUntil,tier}=action;
    if(edition!=="2014"||now===undefined||!target)throw new RangeError("Choose a 2014 field restoration target");
    // Only the locked roster can establish touch range outside initiative.
    // Older saves without a recorded roster can still target the caster.
    if(target!=="player"){
      const npc=innParty(hero.level).find(n=>"companion-"+n.id===target);
      const member=v.allies?.[target];
      const cap=npc&&drainedMaximum(npc.maxHp,target,v.drain);
      if(!npc||!member||!cap||!roster?.includes(npc.id)||member.fallen?.dead||(member.fallen?.failures??0)>=3)
        throw new RangeError("Choose a living recruit in the current party");
      b.frame.party.push({id:target,position,currentHp:member.hp,temporaryHp:0,conditions:[]});
      b.initiative.combatants.push({id:target,name:npc.name,type:"companion",maxHp:cap,currentHp:member.hp,
        position,initiative:0,dexMod:0,isActive:!!member.hp,hasActed:false,hasMoved:false});
    }
    // Select a saved application by identity, never by array index or by
    // a client-supplied amount. Combat handles slot, dust and class checks.
    const greater=/^greater/i.test(action.spell.trim());
    if(!canRestoreInField(hero,greater?5:2))throw new RangeError("Restoration unavailable at these class levels");
    if(greater){
      if(!drainId||venomUntil!==undefined)throw new RangeError("Choose one tracked Life Drain");
      b.drain={...v.drain};
      enterDrainApplications(b,v.drainApplications);
      const events=resolvePlayerAction(b,hero,{kind:"cast",spell:"Greater Restoration",target,tier,
        restore:{id:"life_drain",name:"Life Drain",source:drainId}},die);
      return {vitals:{...v,...recordDrainVitals(b,v)},events};
    }
    if(drainId!==undefined||!activeVenom(venomUntil,now)||venomUntil!==v.venom?.[target])
      throw new RangeError("This spider venom is no longer active");
    enterVenom(b,v.venom,now,[],hero);
    const events=resolvePlayerAction(b,hero,{kind:"cast",spell:"Lesser Restoration",target,tier,
      restore:{id:"poisoned",name:"Poisoned",source:"inn-spider-venom"}},die);
    const vitals={...v,venom:{...v.venom}};
    delete vitals.venom[target];
    return {vitals,events,updatedTravel:true};
  }
  if(reviving&&action.kind==="cast"){
    const target=action.target;
    const record=target?v.allies?.[target]:undefined;
    const npc=innParty(hero.level).find(n=>"companion-"+n.id===target);
    if(edition!=="2014"||now===undefined||!target||!npc||record?.hp!==0||!record.fallen?.dead)
      throw new RangeError("Choose one recently deceased recruit");
    const allyMaxHp=drainedMaximum(npc.maxHp,target,v.drain);
    b.frame.party.push({id:target,position,currentHp:0,temporaryHp:0,conditions:[]});
    b.initiative.combatants.push({id:target,name:npc.name,type:"companion",maxHp:allyMaxHp,currentHp:0,
      position,initiative:0,dexMod:0,isActive:false,hasActed:false,hasMoved:false});
    b.deathSaves={[target]:{...record.fallen}};
    b.drain=v.drain;
    enterRevivals(b,v.allies,now);
    const events=resolvePlayerAction(b,sheet.hero,{...action,target,spell:"Revivify"},die);
    const revived={...record,hp:b.frame.party[0].currentHp};
    delete revived.revival;
    delete revived.corpse;
    delete revived.fallen;
    delete revived.wakeHours;
    delete revived.wakeAt;
    hero.spells=sheet.hero.spells;
    return {vitals:{...v,allies:{...v.allies,[target]:revived}},events};
  }
  const caster=action.kind==="drink"?hero:sheet.hero;
  const events=resolvePlayerAction(b,caster,action.kind==="drink"?action:{...action,target:"player"},die);
  if(antitoxin){
    const activeEffects=(v.ongoing??[]).filter(effect=>effect.id!=="antitoxin");
    if(b.frame.conditions.some(status=>status.id==="antitoxin"))
      activeEffects.push({id:"antitoxin",until:now!+hourMs});
    return {vitals:{...v,ongoing:activeEffects},events,updatedTravel:true};
  }
  if(action.kind==="cast")hero.spells=caster.spells;
  if(fieldEffect){
    const activeEffects=[...v.ongoing??[]];
    const effect=leaveEffects(b,hero,now!).find(status=>status.id===fieldEffect);
    if(effect)activeEffects.push(effect);
    return {vitals:{...v,ongoing:activeEffects},events,updatedTravel:true};
  }
  return {vitals:{...(v.allies?{allies:v.allies}:{}),...(v.drain?{drain:v.drain}:{}),
    ...(v.drainApplications?{drainApplications:v.drainApplications}:{}),hp:b.frame.hp,spent:v.spent,...dieLedger(hitDice(hero,v))},events};
}


// The withdrawal and field spell are one battle command. A validation error
// rolls back the withdrawal along with all spending and ledger changes.
export function reviveAfterWithdrawal(b:Battle,vitals:InnVitals,hero:Character,
  choice:NonNullable<Extract<Command,{kind:"leave"}>["revive"]>,now:number,die:Die,events:Trace){
  const {target,tier}=choice;
  const ally=b.frame.party.find(actor=>actor.id===target);
  const turn=b.initiative.combatants.find(actor=>actor.id===target);
  if(b.phase!=="left"||!ally||!turn)throw new RangeError("Choose a fallen recruit from this encounter");
  const result=care(hero,vitals,{requestId:b.id,edition:b.rules.edition,
    action:{kind:"cast",spell:"Revivify",tier,target}},die,now);
  ally.currentHp=turn.currentHp=result.vitals.allies![target].hp;
  turn.isActive=true;
  if(b.deathSaves)delete b.deathSaves[target];
  clearRevival(b,target);
  b.features=b.features?.filter(option=>!/^revive:[0-9]+:/.test(option.id)||!option.id.endsWith(":"+target));
  events.push(...result.events);
  if(revealInField(result.vitals))events.push({kind:"effect",message:"Invisibility ends · spell cast"});
  return result.vitals;
}
