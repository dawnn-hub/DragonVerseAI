import {hexDistance} from "@shared/combatAI";
import {key,type Battle,type Command} from "@shared/rulesEngine/battle";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {nextCast} from "@shared/rulesEngine/casting";
import {active} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {consumeSpellSlot} from "@shared/spellcasting";
import {observer,sees} from "./battleVision";

export function stepSources(hero:Character,b:Battle){
  const {spells,stepItems}=resolveCharacter(hero);
  const {book,max,used}=spells;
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
  if(!history||f.bonus||f.raging||(!c.item&&ids.has("silenced")))throw new RangeError("Cannot cast Misty Step now");
  const distance=hexDistance(b.position,c.to);
  if(!distance||distance>6||!map[key(c.to)]||[...f.enemies,...f.party].some(t=>key(t.position)===key(c.to))||
    !sees(b,observer(b),{id:"destination",position:c.to,conditions:[]}))
    throw new RangeError("Choose a visible, open space within 30 feet");
  if(c.item){
    b.resources??={wind:false,rages:0,lay:0};
    (b.resources.spentItems??=[]).push(c.item);
  }else{
    const {book,used}=resolveCharacter(hero).spells;
    hero.spells={...book,slotsUsed:consumeSpellSlot(used,c.tier)};
  }
  b.position=c.to;
  f.casts=history;f.bonus=true;
  f.conditions=f.conditions.filter(x=>x.id!=="invisibility");
  if(f.focus?.spellName.toLowerCase()==="invisibility")delete f.focus;
  return "Misty Step · "+source.label+" · "+distance*5+" ft to "+key(c.to);
}
