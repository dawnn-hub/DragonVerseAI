import type {Battle,Command,FeatureOption,Frame} from "@shared/rulesEngine/battle";
import {componentFailure} from "@shared/rulesEngine/components";
import {classSpellSlots,spellBudget,spellSource,nextCast} from "@shared/rulesEngine/casting";
import {lifeSpellSource} from "@shared/rulesEngine/lifeSpells";
import {coverBetween,requirePath} from "@shared/rulesEngine/cover";
import {active,cannotAct} from "@shared/rulesEngine/resolution";
import {untrainedArmor} from "@shared/combatStats";
import {hexDistance} from "@shared/combatAI";
import type {Character} from "@shared/schema";
import {mountActor,mountId} from "./mounted";
import {dead} from "./firstAid";
import {validDrainApplications} from "./drainLedger";

type Cast=Extract<Command,{kind:"cast"}>;
type Status=Frame["conditions"][number];
const spell="Lesser Restoration",greater="Greater Restoration";
const curable=new Set(["diseased","blinded","blindness","deafened","paralyzed","hold_person","poisoned"]);
const venom="inn-spider-venom";
const linked=(c:Status)=>c.id==="paralyzed"&&c.source===venom;
const poisoned=(c:Status)=>c.id==="poisoned"&&c.source===venom&&c.duration!==0;
// Spider paralysis lasts only while the target is poisoned in this way.
// Offer one poison cure. Leave unrelated poisons and paralysis untouched.
const eligible=(c:Status,conditions:Status[])=>c.duration!==0&&curable.has(c.id)&&
  !(linked(c)&&conditions.some(poisoned));
const identity=({id,name,source}:Status)=>({id,name,source});

function recipients(b:Battle){
  const mount=mountActor(b,true);
  return [{id:"player",position:b.position,conditions:b.frame.conditions},...b.frame.party,...(mount?[mount]:[])]
    .filter(a=>!dead(b,a.id));
}
function label(b:Battle,id:string){
  return id===mountId?b.mount!.name:b.initiative.combatants.find(t=>t.id===id)?.name??id;
}

function lesserOptions(hero:Character,b:Battle):FeatureOption[]{
  if(b.rules.edition!=="2014")return [];
  const affected=recipients(b).filter(a=>a.conditions.some(c=>eligible(c,a.conditions)));
  if(!affected.length)return [];
  const {book,max,used}=spellBudget(hero,"2014");
  const domain=lifeSpellSource(hero,spell,"2014");
  const known=book.prepared?.length?book.prepared:book.known;
  if(!domain&&!known?.some(entry=>{
    const name=typeof entry==="string"?entry:(entry as {name?:string})?.name;
    return typeof name==="string"&&/^lesser[-_ ]+restoration$/i.test(name.trim());
  }))return [];
  const meta=b.effects?.["arcane:metamagic"],range=meta===2?30:5;
  const cost=meta===1?"Bonus":"Action";
  const source=domain??spellSource(hero,spell,2,"2014");
  const tiers=Array.from({length:8},(_,i)=>i+2).filter(t=>(max[t]??0)>(used[t]??0));
  const blocked=!source?"Class level too low":!tiers.length?"No slot available":
    b.frame.raging?"Raging":cannotAct(active(b.frame.conditions))?"Incapacitated":
    !b.wild&&untrainedArmor(hero,"2014")?"Untrained armor":meta===3?"Cannot extend an instantaneous spell":
    !nextCast("2014",b.frame.casts,cost==="Bonus",2)?"Casting limit reached":
    componentFailure(hero,b,spell,{source,subtle:meta===4});
  const options:FeatureOption[]=[];
  for(const a of affected){
    const reason=blocked??(hexDistance(b.position,a.position)*5>range?"Move within "+range+" ft":
      coverBetween(b,b.position,a.position)==="total"?"Total cover":undefined);
    for(const [i,c] of a.conditions.entries()){
      if(!eligible(c,a.conditions))continue;
      const nth=a.conditions.slice(0,i).filter(s=>eligible(s,a.conditions)&&s.name===c.name).length+1;
      const name=poisoned(c)?"Spider venom"+(a.conditions.some(linked)?" and paralysis":""):c.name+(nth>1?" #"+nth:"");
      for(const tier of tiers.length?tiers:[2])options.push({id:"restore:"+tier+":"+i+":"+a.id,cost,reason,
        label:spell+" · "+label(b,a.id)+" · "+name+" · Level "+tier});
    }
  }
  return options;
}

// Read the index only on the command's locked revision. A delayed cast
// retains the original affliction even if other conditions move or expire.
export function restorationCast(id:string,b:Battle):Cast{
  const affliction=/^restore:greater:([5-9]):affliction:(\d+):(.+)$/.exec(id);
  if(affliction){
    const holder=greaterHolder(b,affliction[3]);
    const condition=holder?.conditions[Number(affliction[2])];
    if(!condition||!greaterAffliction(condition))throw new RangeError("Choose an active charm or petrification");
    return {kind:"cast",spell:greater,tier:Number(affliction[1]),target:affliction[3],restore:identity(condition)};
  }
  const higher=/^restore:greater:([5-9]):(\d+):(.+)$/.exec(id);
  if(higher){
    const application=drainRecipient(b,higher[3])?.applications[Number(higher[2])];
    if(!application)throw new RangeError("Choose one tracked Life Drain effect");
    return {kind:"cast",spell:greater,tier:Number(higher[1]),target:higher[3],restore:drainIdentity(application.id)};
  }
  const match=/^restore:([2-9]):(\d{1,2}):(.+)$/.exec(id);
  const conditions=match&&recipients(b).find(a=>a.id===match[3])?.conditions;
  const effect=match&&conditions?.[Number(match[2])];
  if(b.rules.edition!=="2014"||!match||!conditions||!effect||!eligible(effect,conditions))throw new RangeError("Choose an active affliction");
  return {kind:"cast",spell,tier:Number(match[1]),target:match[3],restore:identity(effect)};
}

export function prepareRestoration(b:Battle,c:Cast,range:number){
  const a=recipients(b).find(t=>t.id===c.target);
  if(!a||hexDistance(b.position,a.position)*5>range)throw new RangeError("Choose an ally in range");
  requirePath(b,b.position,a.position);
  const choices=a.conditions.filter(s=>eligible(s,a.conditions)),wanted=c.restore;
  const condition=wanted?choices.find(s=>s.id===wanted.id&&s.name===wanted.name&&s.source===wanted.source):
    choices.length===1?choices[0]:undefined;
  if(!condition)throw new RangeError("Choose one eligible affliction under Combat features");
  return {restore:identity(condition),apply(){
    if(a.id===mountId){
      // Curing venom ends its linked paralysis but neither heals the
      // mount nor cancels a separate Ghoul Claws effect or wake timer.
      if(poisoned(condition)){
        delete b.mount!.venom;
        delete b.mount!.venomElapsedMs;
      }else if(condition.id==="paralyzed")delete b.mount!.paralysis;
    }
    else{
      const holder=a.id==="player"?b.frame:a;
      holder.conditions=holder.conditions.filter(s=>s!==condition&&!(poisoned(condition)&&linked(s)));
      if(condition.id==="paralyzed"&&condition.source==="Ghoul claws"&&b.clawTurns)delete b.clawTurns[a.id];
    }
    return spell+" · "+label(b,a.id)+" · "+condition.name+" ends";
  }};
}

function drainIdentity(source:string){
  return {id:"life_drain",name:"Life Drain",source};
}

function greaterHolder(b:Battle,id:string){
  if(b.rules.edition!=="2014"||dead(b,id))return;
  if(id==="player")return b.frame;
  return b.frame.party.find(actor=>actor.id===id&&(!b.summons?.ids.includes(id)||actor.currentHp>0));
}
const greaterAffliction=(c:Status)=>c.duration!==0&&(c.id==="charmed"||c.id==="petrified");

function drainRecipient(b:Battle,id:string){
  if(id==="player"&&b.wild||b.summons?.ids.includes(id)||!greaterHolder(b,id))return;
  const applications=validDrainApplications(b.drainApplications?.[id],b.drain?.[id]);
  if(!applications)return;
  const turn=b.initiative.combatants.find(actor=>actor.id===id);
  if(!turn?.maxHp)return;
  return {turn,applications};
}

export function greaterRestorationSource(hero:Character){
  const source=spellSource(hero,greater,5,"2014");
  if(!source||!["artificer","bard","cleric","druid"].includes(source))return;
  if((classSpellSlots(hero,"2014").byClass[source]?.[5]??0)>0)return source;
}

function greaterOptions(hero:Character,b:Battle):FeatureOption[]{
  const affected=["player",...b.frame.party.map(a=>a.id)].flatMap(id=>{
    const holder=greaterHolder(b,id);
    if(!holder)return [];
    const effects=holder.conditions.flatMap((condition,index)=>greaterAffliction(condition)?
      [{key:"affliction:"+index,text:condition.name}]:[]);
    const drains=drainRecipient(b,id)?.applications.map((application,index)=>({
      key:String(index),text:"restore "+application.amount+" maximum HP"
    }))??[];
    return effects.length||drains.length?[{id,position:"position" in holder?holder.position:b.position,effects:[...drains,...effects]}]:[];
  });
  if(!affected.length)return [];
  const {book,max,used}=spellBudget(hero,"2014");
  const known=book.prepared?.length?book.prepared:book.known;
  if(!known?.some(entry=>{
    const name=typeof entry==="string"?entry:(entry as {name?:string})?.name;
    return typeof name==="string"&&/^greater[-_ ]+restoration$/i.test(name.trim());
  }))return [];
  const source=greaterRestorationSource(hero);
  const tiers=[5,6,7,8,9].filter(t=>(max[t]??0)>(used[t]??0));
  const meta=b.effects?.["arcane:metamagic"],range=meta===2?30:5;
  const cost=meta===1?"Bonus":"Action";
  const blocked=!source?"Class level too low":!tiers.length?"No slot available":
    b.frame.raging?"Raging":cannotAct(active(b.frame.conditions))?"Incapacitated":
    untrainedArmor(hero,"2014")?"Untrained armor":meta===3?"Cannot extend an instantaneous spell":
    !nextCast("2014",b.frame.casts,cost==="Bonus",5)?"Casting limit reached":
    componentFailure(hero,b,greater,{source,subtle:meta===4});
  return affected.flatMap(({id,position,effects})=>{
    const reason=blocked??(hexDistance(b.position,position)*5>range?"Move within "+range+" ft":
      coverBetween(b,b.position,position)==="total"?"Total cover":undefined);
    return effects.flatMap(effect=>(tiers.length?tiers:[5]).map(tier=>({
      id:"restore:greater:"+tier+":"+effect.key+":"+id,cost,reason,
      label:greater+" · "+label(b,id)+" · "+effect.text+" · Level "+tier
    })));
  });
}

export function restorationOptions(hero:Character,b:Battle){
  return [...lesserOptions(hero,b),...greaterOptions(hero,b)];
}

export function prepareGreaterRestoration(b:Battle,c:Cast,range:number){
  const holder=greaterHolder(b,c.target);
  const position=holder&&"position" in holder?holder.position:b.position;
  if(!holder||hexDistance(b.position,position)*5>range)
    throw new RangeError("Choose a living ally in range");
  requirePath(b,b.position,position);
  const target=drainRecipient(b,c.target),conditions=holder.conditions.filter(greaterAffliction);
  const choice=c.restore;
  const singleEffect=conditions.length+(target?.applications.length??0)===1;
  const condition=choice?conditions.find(s=>s.id===choice.id&&s.name===choice.name&&s.source===choice.source):
    singleEffect?conditions[0]:undefined;
  if(condition)return {restore:identity(condition),apply(){
    holder.conditions=holder.conditions.filter(s=>s!==condition);
    return greater+" · "+label(b,c.target)+" · "+condition.name+" ends";
  }};
  if(!target)throw new RangeError("Choose one eligible affliction under Combat features");
  const {applications,turn}=target;
  const application=choice?applications.find(s=>choice.id==="life_drain"&&choice.name==="Life Drain"&&choice.source===s.id):
    singleEffect?applications[0]:undefined;
  if(!application||!Number.isSafeInteger(application.amount)||application.amount<=0||application.amount>(b.drain?.[c.target]??0))
    throw new RangeError("Choose one eligible affliction under Combat features");
  return {restore:drainIdentity(application.id),apply(){
    // Keep zero as a tombstone until settlement, or the expedition will
    // fall back to the older cap. Other Life Drain applications stay active.
    b.drain![c.target]-=application.amount;
    b.drainApplications![c.target]=applications.filter(s=>s.id!==application.id);
    turn.maxHp+=application.amount;
    if(c.target==="player")b.maxHp+=application.amount;
    return greater+" · "+turn.name+" · restored "+application.amount+" maximum HP";
  }};
}
