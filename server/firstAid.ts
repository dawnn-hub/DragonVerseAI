import {innHalflingLucky} from "./innHalflingLucky";
import {guidedTotal} from "./guidance";
import {observer,visibleFear} from "./battleVision";
import {createInitialDeathSaveState} from "@shared/combat";
import {hexDistance} from "@shared/combatAI";
import {getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import type {Character} from "@shared/schema";
import type {Battle,Frame} from "@shared/rulesEngine/battle";
import {crossesForce} from "@shared/rulesEngine/cover";
import {active,revivalPenalty,type createResolver} from "@shared/rulesEngine/resolution";

type Engine=ReturnType<typeof createResolver>;
type Actor=Frame["party"][number];

export function dead(b:Battle,id:string){
  const state=b.deathSaves?.[id];
  return !!state?.dead||(state?.failures??0)>=3;
}

export function dying(b:Battle,id:string){
  const state=b.deathSaves?.[id];
  const hp=id==="player"?b.frame.hp:b.frame.party.find(a=>a.id===id)?.currentHp;
  return hp===0&&!dead(b,id)&&!state?.stable&&(state?.successes??0)<3;
}

// No conscious targets does not imply defeat. A natural 20 can return a
// combatant to initiative. Stop only when nobody can still get back up.
export function defeated(b:Battle){
  return dead(b,"player")||(!b.frame.hp&&!dying(b,"player")&&
    b.frame.party.every(a=>b.summons?.ids.includes(a.id)||!a.currentHp&&!dying(b,a.id)));
}

export function stabilize(b:Battle,r:Engine,actor:string,target:Actor,bonus:number,from:ReturnType<typeof observer>,hero:Character){
  const name=b.initiative.combatants.find(a=>a.id===target.id)!.name;
  const disadvantage=active(from.conditions).has("poisoned")||visibleFear(b,from,hero.id);
  const penalty=b.rules.edition==="2014"?revivalPenalty(from.conditions):0;
  const result=r.roll(actor+" · Medicine → "+name+(penalty?" · Raise Dead −"+penalty:""),20,
    disadvantage?2:1,bonus-penalty,disadvantage?"low":"sum",innHalflingLucky(b,from.id,hero));
  const total=guidedTotal(b,r,hero.id,from.id,"Medicine",result.total,10);
  const success=total>=10;
  r.events.push({kind:"effect",message:total+" vs DC 10 · "+name+(success?" is stable at 0 HP":" is still dying")});
  if(success)(b.deathSaves??={})[target.id]={...createInitialDeathSaveState(),stable:true};
}

export function tendCompanion(b:Battle,hero:Character,id:string,r:Engine){
  const target=b.frame.party.find(x=>x.id===id);
  if(!target||target.currentHp||!dying(b,id)||hexDistance(b.position,target.position)>1||
    crossesForce(b,b.position,target.position))
    throw new RangeError("Choose a dying companion within 5 feet");
  if(b.frame.action||b.slots)throw new RangeError("Action already spent");
  const skills=(hero.skills??{}) as Record<string,{proficient?:boolean;expertise?:boolean}>;
  const medicine=skills.medicine??skills.Medicine;
  const bonus=getAbilityMod(hero.wis)+(medicine?.expertise?2:medicine?.proficient?1:0)*getProficiencyBonus(hero.level);
  stabilize(b,r,hero.name,target,bonus,observer(b),hero);
  b.frame.action=true;
}

// Help applies only to the designated ally's first attack roll, hit or miss.
export function consumeHelp(b:Battle,ally:string,target:string){
  if(b.help?.ally!==ally||b.help.target!==target)return [];
  delete b.help;
  return ["Help"];
}
