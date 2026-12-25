import type {SpellEffect} from "../spellcasting";
import {active,type Status} from "./resolution";

export type HeroismPoolChoice="keep"|"replace";
export const isHeroism=(name:string)=>name.trim().toLowerCase()==="heroism";

// 2014 Heroism, PHB p. 250. Keep this entry in the Inn rules so legacy
// combats and the 2024 preview continue to use their existing catalogs.
export const innHeroism:SpellEffect={
  type:"buff",level:1,school:"enchantment",range:"Touch",targetType:"creature",
  concentration:true,duration:10,condition:"heroism"
};

// The Inn's self and recruited allies accept a beneficial spell while
// conscious and aware of their surroundings. Conjured spirits are
// handled separately because replacing concentration dismisses them.
export function willingHeroism(a:{currentHp:number;conditions:Status[]}){
  const conditions=active(a.conditions);
  return a.currentHp>0&&!conditions.has("unconscious")&&!conditions.has("petrified");
}
