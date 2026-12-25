import {untrainedArmor} from "@shared/combatStats";
import {hexDistance} from "@shared/combatAI";
import {key,type Battle,type Command} from "@shared/rulesEngine/battle";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {nextCast,spellBudget} from "@shared/rulesEngine/casting";
import {active} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {consumeSpellSlot} from "@shared/spellcasting";
import {reveal} from "./opportunity";
import {hasMetamagic} from "./battleSpells";
import {observer,sees} from "./battleVision";

export function stepSources(hero:Character,b:Battle){
  if(!b.wild&&untrainedArmor(hero,b.rules.edition))return [];
  const {stepItems}=resolveCharacter(hero);
  // The command can have spent or created a slot after sheet projection.
  const {book,max,used}=spellBudget(hero);
  const ready=book.prepared?.length?book.prepared:book.known??[];
  const learned=ready.some(entry=>String(typeof entry==="string"?entry:(entry as {name?:string})?.name).toLowerCase().replace(/[-_]/g," ")==="misty step");
  const sources:NonNullable<Battle["stepSources"]>=[];
  if(learned)for(let tier=2;tier<=9;tier++){
    if((max[tier]??0)>(used[tier]??0))sources.push({tier,label:"Slot "+tier});
  }
  for(const item of stepItems)if(!b.resources?.spentItems?.includes(item.id))
    sources.push({item:item.id,tier:0,label:item.name});
  return sources;
}

export function mistyStep(hero:Character,b:Battle,map:Record<string,number>,c:Extract<Command,{kind:"step"}>){
  const source=stepSources(hero,b).find(x=>x.item===c.item&&x.tier===c.tier);
  if(!source)throw new RangeError("Misty Step is unavailable or exhausted");
  const f=b.frame,ids=active(f.conditions);
  const history=nextCast(b.rules.edition,f.casts,true,c.tier);
  const meta=b.effects?.["arcane:metamagic"];
  const spent=b.resources?.features?.["arcane:spent"]??0;
  if(meta&&(meta!==4||b.rules.edition!=="2014"||!hasMetamagic(hero,"Subtle Spell")||
    spent>=resolveCharacter(hero).levels.sorcerer))throw new RangeError("Cancel incompatible Metamagic before casting Misty Step");
  if(!history||f.bonus||f.raging||(!meta&&!c.item&&ids.has("silenced")))throw new RangeError("Cannot cast Misty Step now");
  const distance=hexDistance(b.position,c.to);
  if(!distance||distance>6||!map[key(c.to)]||[...f.enemies,...f.party].some(t=>key(t.position)===key(c.to))||
    !sees(b,observer(b),{id:"destination",position:c.to,conditions:[]}))
    throw new RangeError("Choose a visible, open space within 30 feet");
  if(c.item){
    b.resources??={wind:false,rages:0,lay:0};
    (b.resources.spentItems??=[]).push(c.item);
  }else{
    const {book,used}=spellBudget(hero);
    hero.spells={...book,slotsUsed:consumeSpellSlot(used,c.tier)};
  }
  b.position=c.to;
  f.casts=history;f.bonus=true;
  if(meta){
    const resources=b.resources??={wind:false,rages:0,lay:0};
    resources.features={...resources.features,"arcane:spent":spent+1};
    delete b.effects!["arcane:metamagic"];
  }
  reveal(b,f,hero.id,false);
  return "Misty Step · "+source.label+" · "+distance*5+" ft to "+key(c.to);
}
