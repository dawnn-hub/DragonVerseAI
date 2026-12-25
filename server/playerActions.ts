import {abilityChoices} from "@shared/rulesEngine/abilities";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {createResolver,defaults,type Die} from "@shared/rulesEngine/resolution";
import type {Battle,Command} from "@shared/rulesEngine/battle";
import type {Character} from "@shared/schema";
import {castSpell,stopFocus} from "./battleSpells";

type Action=Extract<Command,{kind:"cast"|"drink"|"ability"}>;
const potions=new Map([
  ["potion of healing",[2,2]],["healing potion",[2,2]],
  ["greater healing potion",[4,4]],["potion of greater healing",[4,4]],
  ["superior healing potion",[8,8]],["potion of superior healing",[8,8]],
  ["supreme healing potion",[10,20]],["potion of supreme healing",[10,20]]
]);

export function resolvePlayerAction(b:Battle,hero:Character,c:Action,die:Die){
  const r=createResolver(die,{...defaults,...b.rules}),f=b.frame;
  if(c.kind==="cast")return castSpell(b,hero,c,r);
  const log=(message:string)=>r.events.push({kind:"effect",message});
  const choice=c.kind==="ability"?abilityChoices(hero,b).find(a=>a.name===c.name):undefined;
  if(c.kind==="ability"&&(!choice||choice.reason))throw new RangeError(c.name+" unavailable"+(choice?.reason?" · "+choice.reason:""));
  const bonus=c.kind==="drink"?b.rules.edition==="2024":choice?.cost==="Bonus";
  const resources=b.resources??{wind:false,rages:0,lay:0};
  if(c.kind==="ability"&&c.name==="Action Surge"){
    b.resources={...resources,surges:(resources.surges??0)+1};
    b.surged=true;f.action=false;b.slots=0;
    log("Action Surge · additional action"+(b.rules.edition==="2024"?" except Magic":""));
    return r.events;
  }
  if(bonus?f.bonus:f.action||b.slots)throw new RangeError(bonus?"Bonus action spent":"Action spent");
  const {levels}=resolveCharacter(hero);
  const missing=b.maxHp-f.hp;
  let healing=0;
  if(c.kind==="drink"){
    const name=c.name.toLowerCase(),formula=potions.get(name);
    const items=hero.inventory as Array<{name:string;quantity?:number;isConsumable?:boolean}>;
    const item=Array.isArray(items)&&items.find(i=>i.name?.toLowerCase()===name&&i.isConsumable!==false&&(i.quantity??1)>0);
    if(!item||!formula||!missing)throw new RangeError("No matching healing potion or already at full HP");
    healing=r.roll(c.name,4,formula[0],formula[1]).total;
    if((item.quantity??1)>1)item.quantity=item.quantity!-1;
    else items.splice(items.indexOf(item),1);
  }else if(c.name==="Dodge"){
    f.dodge=true;
    log("Dodge until the start of your next turn");
  }else if(c.name==="Rage"){
    stopFocus(b,hero.id);
    f.raging=true;f.rageTurns=10;resources.rages++;
    log("Rage · physical resistance and Strength attack damage bonus");
  }else if(c.name==="Second Wind"){
    healing=r.roll(c.name,10,1,levels.fighter).total;
    if(b.rules.edition==="2024")resources.winds=(resources.winds??Number(!!resources.wind))+1;
    resources.wind=true;
  }else{
    healing=Math.min(missing,5,levels.paladin*5-resources.lay);
    resources.lay+=healing;
  }
  if(healing){
    f.hp+=Math.min(missing,healing);
    log(c.name+" restores "+Math.min(missing,healing)+" HP");
  }
  b.resources=resources;
  if(bonus)f.bonus=true;else f.action=true;
  return r.events;
}
