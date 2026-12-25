import type {Character} from "@shared/schema";
import {hexDistance} from "@shared/combatAI";
import {untrainedArmor} from "@shared/combatStats";
import type {Battle,Command,FeatureOption,Frame} from "@shared/rulesEngine/battle";
import {nextCast,spellBudget,spellSource} from "@shared/rulesEngine/casting";
import {checkComponents} from "@shared/rulesEngine/components";
import {coverBetween} from "@shared/rulesEngine/cover";
import {lifeSpellSource} from "@shared/rulesEngine/lifeSpells";
import {active,cannotAct} from "@shared/rulesEngine/resolution";
import {dead} from "./firstAid";
import {clearRevival,remainingRevivalMs} from "./revivalClock";

type Cast=Extract<Command,{kind:"cast"}>;
type Actor=Frame["party"][number];
const spell="Revivify";
const label=(b:Battle,id:string)=>b.initiative.combatants.find(a=>a.id===id)?.name??id;
function fallen(b:Battle,a:Actor){
  return !a.currentHp&&dead(b,a.id)&&!b.summons?.ids.includes(a.id);
}
function obstacle(b:Battle,a:Actor,range:number,remaining:number){
  if(b.drain?.[a.id]&&b.initiative.combatants.find(t=>t.id===a.id)?.maxHp===0)
    return "Life Drain reduced maximum HP to zero · seek Inn rescue";
  if(!(remaining>0))return "No recent death within one minute";
  if(hexDistance(b.position,a.position)*5>range)return "Move within "+range+" ft";
  if(coverBetween(b,b.position,a.position)==="total")return "Total cover";
}

// BattleLink submits a normal cast, including the stable recipient ID.
// Do not estimate the age of deaths in a legacy save with no timestamp.
export function revivalOptions(hero:Character,b:Battle):FeatureOption[]{
  if(b.rules.edition!=="2014")return [];
  const allies=b.frame.party.filter(a=>fallen(b,a));
  if(!allies.length)return [];
  const {book,max,used}=spellBudget(hero,"2014");
  const known=book.prepared?.length?book.prepared:book.known;
  const listed=known?.some(entry=>{
    const name=typeof entry==="string"?entry:(entry as {name?:string})?.name;
    return typeof name==="string"&&name.trim().toLowerCase()==="revivify";
  });
  const domain=lifeSpellSource(hero,spell,"2014");
  if(!domain&&!listed)return [];
  const source=domain&&!listed?domain:spellSource(hero,spell,3,"2014")??domain;
  const tiers=Array.from({length:7},(_,i)=>i+3).filter(t=>(max[t]??0)>(used[t]??0));
  const meta=b.effects?.["arcane:metamagic"],range=meta===2?30:5;
  const cost=meta===1?"Bonus":"Action";
  const supplies=checkComponents(hero,b,spell,{source,subtle:meta===4});
  const price=supplies.diamondGp?" · consumes "+supplies.diamondGp+" gp of diamonds":"";
  const blocked=!source?"Class level too low":!tiers.length?"No slot available":
    b.wild?"Revert Wild Shape":b.frame.raging?"Raging":cannotAct(active(b.frame.conditions))?"Incapacitated":
    untrainedArmor(hero,"2014")?"Untrained armor":meta===3?"Cannot extend an instantaneous spell":
    !nextCast("2014",b.frame.casts,cost==="Bonus",3)?"Casting limit reached":
    supplies.reason;
  const options:FeatureOption[]=[];
  for(const a of allies){
    const ms=remainingRevivalMs(b,a.id);
    const reason=obstacle(b,a,range,ms)??blocked;
    for(const tier of tiers.length?tiers:[3])options.push({id:"revive:"+tier+":"+a.id,cost,reason,
      label:spell+" · "+label(b,a.id)+" · Level "+tier+(ms>0?" · "+Math.ceil(ms/1000)+" s left"+price:"")});
  }
  return options;
}

// Validation precedes any debit. A countered cast never calls the closure.
// A revived recruit keeps its location, prone state, spent dice and actions.
export function prepareRevival(b:Battle,c:Cast,range:number){
  const a=b.frame.party.find(actor=>actor.id===c.target);
  if(b.rules.edition!=="2014"||!a||!fallen(b,a)||c.targets||c.center)
    throw new RangeError("Choose one dead companion");
  const reason=obstacle(b,a,range,remainingRevivalMs(b,a.id));
  if(reason)throw new RangeError(reason);
  return ()=>{
    a.currentHp=1;
    if(!active(a.conditions).has("prone"))
      a.conditions.push({id:"prone",name:"Prone",duration:-1,source:"fall"});
    if(b.deathSaves)delete b.deathSaves[a.id];
    clearRevival(b,a.id);
    return spell+" · "+label(b,a.id)+" returns to life at 1 HP";
  };
}
