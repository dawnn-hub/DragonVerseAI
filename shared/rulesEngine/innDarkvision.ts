import type {SpellEffect} from "../spellcasting";
import type {Status} from "./resolution";

export const isDarkvision=(name:string)=>name.trim().toLowerCase()==="darkvision";
export const innDarkvision:SpellEffect={
  type:"buff",level:2,school:"transmutation",range:"Touch",targetType:"creature",
  condition:"darkvision",duration:4800
};

export function darkvisionRange(conditions:Pick<Status,"id"|"duration"|"spellLevel">[],base=0,goggles=false){
  const active=conditions.some(s=>s.id==="darkvision"&&s.duration>0&&
    Number.isInteger(s.spellLevel)&&s.spellLevel!>=2&&s.spellLevel!<=9);
  // The spell grants a range, while goggles explicitly extend a range.
  return active?Math.max(base,goggles?120:60):base;
}
