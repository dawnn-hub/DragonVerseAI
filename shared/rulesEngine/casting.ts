import {findLowestAvailableSlot,getSpellSlots} from "../spellcasting";
import type {Character} from "../schema";
import type {Rules} from "./resolution";

type Book={cantripsKnown?:unknown[];known?:unknown[];prepared?:unknown[];slotsMax?:Record<string,number>;slotsUsed?:Record<string,number>};
export function spellBudget(hero:Pick<Character,"class"|"level"|"spells">){
  const book=(hero.spells??{}) as Book;
  const max=book.slotsMax&&Object.keys(book.slotsMax).length?book.slotsMax:getSpellSlots(hero.class,hero.level);
  const used=book.slotsUsed??{};
  const ready=book.prepared?.length?book.prepared:book.known??[];
  const shield=ready.some(entry=>{
    const name=typeof entry==="string"?entry:(entry as {name?:string})?.name;
    return typeof name==="string" && name.trim().toLowerCase()==="shield";
  });
  return {book,max,used,shieldTier:shield?findLowestAvailableSlot(used,max,1):null};
}

export type CastHistory={bonusSpell:boolean;slotSpell:boolean};
export function nextCast(edition:Rules["edition"],prior:CastHistory|undefined,bonus:boolean,tier:number):CastHistory|null {
  if(!Number.isInteger(tier)||tier<0||tier>9||bonus&&prior?.bonusSpell)return null;
  const slot=tier>0;
  if(edition==="2014" && ((prior?.bonusSpell&&slot)||(prior?.slotSpell&&bonus))) return null;
  if(edition==="2024" && prior?.slotSpell&&slot) return null;
  return {bonusSpell:bonus||!!prior?.bonusSpell,slotSpell:slot||!!prior?.slotSpell};
}

// Projectile spells take an exact list. Hold Person uses a separate optional list.
export function projectileCount(spell:string,tier:number,level:number){
  switch(spell.trim().toLowerCase().replace(/[-_ ]+/g," ")){
    case "magic missile":return tier+2;
    case "scorching ray":return tier+1;
    case "eldritch blast":return 1+Number(level>=5)+Number(level>=11)+Number(level>=17);
    default:return 0;
  }
}
