import {hexDistance} from "@shared/combatAI";
import type {Battle,Frame} from "@shared/rulesEngine/battle";
import {hasProtection} from "@shared/rulesEngine/character";
import {coverBetween} from "@shared/rulesEngine/cover";
import type {createResolver} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {observer,sees} from "./battleVision";
import {playerCanReact} from "./opportunity";

type Actor=Frame["enemies"][number];

// 2014 Fighter and Paladin, Protection. The policy selects the first
// matching attack, before either d20 is known. It grants no extra reaction.
export function protectAlly(b:Battle,hero:Character,attacker:Actor,target:Actor,name:string,r:ReturnType<typeof createResolver>){
  if(!b.protect||b.rules.edition!=="2014"||target.id==="player"||
    b.protect!=="any"&&b.protect!==target.id||b.wild||!playerCanReact(b)||b.spentReactions?.includes("player"))return false;
  // The protector must see the attacker. The ally only needs to be
  // within reach, including on a shared hex with a controlled mount.
  if(hexDistance(b.position,target.position)>1||coverBetween(b,b.position,target.position)==="total"||
    !sees(b,observer(b),attacker)||!hasProtection(hero))return false;
  b.reacted=true;
  r.events.push({kind:"reaction",message:hero.name+" · Protection → "+name+" · disadvantage"});
  return true;
}
