import type {Character} from "@shared/schema";
import type {Battle,FeatureOption} from "@shared/rulesEngine/battle";
import {componentFailure} from "@shared/rulesEngine/components";
import {spellBudget,spellSource,nextCast} from "@shared/rulesEngine/casting";
import {lifeSpellSource} from "@shared/rulesEngine/lifeSpells";
import {active,cannotAct} from "@shared/rulesEngine/resolution";
import {untrainedArmor} from "@shared/combatStats";

// BattleLink opens the spell picker and submits a normal cast. The server
// rechecks preparation, class, targets, components and slots on that cast.
export function wardOptions(hero:Character,b:Battle):FeatureOption[]{
  if(b.rules.edition!=="2014")return [];
  const {book,max,used}=spellBudget(hero,"2014");
  const known=book.prepared?.length?book.prepared:book.known;
  const meta=b.effects?.["arcane:metamagic"];
  const options:FeatureOption[]=[];
  for(const [key,spell,base] of [["poison","Protection from Poison",2],["weapon","Spiritual Weapon",2],["beacon","Beacon of Hope",3],["death","Death Ward",4],["guardian","Guardian of Faith",4]] as const){
    const cost=key==="weapon"||meta===1?"Bonus":"Action";
    const domain=lifeSpellSource(hero,spell,"2014");
    const listed=known?.some(entry=>{
      const name=typeof entry==="string"?entry:(entry as {name?:string})?.name;
      return typeof name==="string"&&name.trim().toLowerCase().replace(/[-_ ]+/g," ")===spell.toLowerCase();
    });
    if(!domain&&!listed)continue;
    const source=domain&&!listed?domain:spellSource(hero,spell,base,"2014")??domain;
    const tiers=Array.from({length:10-base},(_,i)=>i+base).filter(t=>(max[t]??0)>(used[t]??0));
    const reason=key==="weapon"&&meta===1?"Already a bonus action":!source?"Class level too low":!tiers.length?"No slot available":
      b.frame.raging?"Raging":cannotAct(active(b.frame.conditions))?"Incapacitated":
      !b.wild&&untrainedArmor(hero,"2014")?"Untrained armor":
      !nextCast("2014",b.frame.casts,cost==="Bonus",base)?"Casting limit reached":
      componentFailure(hero,b,spell,{source,subtle:meta===4});
    for(const tier of tiers.length?tiers:[base])options.push({id:"ward:"+key+":"+tier,cost,reason,
      label:spell+" · Level "+tier+(key==="beacon"?" · Concentration":"")});
  }
  return options;
}
