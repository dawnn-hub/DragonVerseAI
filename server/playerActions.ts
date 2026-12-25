import {calculateACWithBreakdown} from "@shared/combatStats";
import {getRageUses} from "@shared/data/classAbilityRegistry";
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
  const bonus=c.kind==="drink"?b.rules.edition==="2024":c.name==="Rage"||c.name==="Second Wind"||
    (c.name==="Lay on Hands"&&b.rules.edition==="2024");
  if(bonus?f.bonus:f.action||b.slots)throw new RangeError(bonus?"Bonus action spent":"Action spent");
  const resources=b.resources??{wind:false,rages:0,lay:0};
  const cls=hero.class.toLowerCase();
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
    if(cls!=="barbarian"||f.raging||resources.rages>=getRageUses(hero.level)||
       calculateACWithBreakdown(hero).armorType==="heavy")throw new RangeError("Rage unavailable");
    stopFocus(b,hero.id);
    f.raging=true;f.rageTurns=10;resources.rages++;
    log("Rage · physical resistance and Strength attack damage bonus");
  }else if(c.name==="Second Wind"){
    if(cls!=="fighter"||resources.wind||!missing)throw new RangeError("Second Wind unavailable");
    healing=r.roll(c.name,10,1,hero.level).total;
    resources.wind=true;
  }else{
    healing=Math.min(missing,5,hero.level*5-resources.lay);
    if(cls!=="paladin"||healing<=0)throw new RangeError("Lay on Hands unavailable");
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
