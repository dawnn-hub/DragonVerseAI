import {hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import type {Battle,FeatureOption,Frame} from "@shared/rulesEngine/battle";
import {coverBetween} from "@shared/rulesEngine/cover";
import {active,cannotAct,type createResolver} from "@shared/rulesEngine/resolution";
import {dead} from "./firstAid";
import {mountActor,mountId} from "./mounted";

type Actor=Frame["party"][number];
type Engine=ReturnType<typeof createResolver>;
const name=(b:Battle,id:string)=>id===mountId?b.mount!.name:b.initiative.combatants.find(t=>t.id===id)?.name??id;

// Fire Elemental Touch and Fire Form allow someone else to put out the
// flames. Use ordinary physical reach, without a spell or a sight check.
function targets(b:Battle){
  if(b.rules.edition!=="2014"||!b.burning?.length)return [];
  const mount=mountActor(b);
  const party=[{id:"player",position:b.position,currentHp:b.frame.hp},...b.frame.party];
  if(mount)party.push(mount);
  return party.filter(a=>b.burning!.includes(a.id)&&!dead(b,a.id)&&
    (a.currentHp>0||!b.summons?.ids.includes(a.id)));
}

function obstacle(b:Battle,from:Hex,to:Hex){
  if(hexDistance(from,to)>1)return "Move within 5 ft";
  if(coverBetween(b,from,to)==="total")return "Total cover";
}

export function douseOptions(b:Battle):FeatureOption[]{
  return targets(b).map(a=>({id:"douse:"+a.id,cost:"Action",
    label:"Douse flames · "+(a.id==="player"?"Self":name(b,a.id)),
    reason:cannotAct(active(b.frame.conditions))?"Incapacitated":obstacle(b,b.position,a.position)}));
}

function extinguish(b:Battle,actor:string,target:string,r:Engine){
  b.burning=b.burning!.filter(id=>id!==target);
  if(!b.burning.length)delete b.burning;
  r.events.push({kind:"effect",message:name(b,actor)+" · Douse flames · "+name(b,target)});
}

// runFeature has revalidated the exact menu item and action cost.
export function douseAction(b:Battle,id:string,r:Engine){
  extinguish(b,"player",id.slice("douse:".length),r);
  b.frame.action=true;
}

export function companionDouse(b:Battle,a:Actor,r:Engine,rescue?:string){
  // Stabilization would immediately be lost to the next tick. Extinguish
  // that casualty first, otherwise keep first aid ahead of routine burns.
  const target=targets(b).filter(t=>(!rescue||rescue===t.id)&&!obstacle(b,a.position,t.position))
    .sort((x,y)=>x.currentHp-y.currentHp)[0];
  if(!target)return false;
  extinguish(b,a.id,target.id,r);
  return true;
}
