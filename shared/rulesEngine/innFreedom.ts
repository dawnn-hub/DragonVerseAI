import type {SpellEffect} from "../spellcasting";
import type {Status} from "./resolution";

export const isFreedomOfMovement=(spell:string)=>spell.trim().toLowerCase().replace(/[-_]+/g," ")==="freedom of movement";

export const innFreedom:SpellEffect={
  type:"buff",level:4,school:"abjuration",range:"Touch",targetType:"creature",
  condition:"freedom_of_movement",duration:600
};

export function freedomProtected(conditions:readonly Status[]=[]){
  return conditions.some(c=>c.id==="freedom_of_movement"&&c.duration>0&&
    Number.isInteger(c.spellLevel)&&c.spellLevel!>=4&&c.spellLevel!<=9);
}

export function magicalBinding(c:Status){
  return c.id==="hold_person"||c.id==="hold_monster"||
    (c.id==="paralyzed"||c.id==="restrained")&&c.spellLevel!==undefined||
    c.id==="restrained"&&c.source==="inn-zone"&&["web","entangle"].includes(c.name.toLowerCase());
}
