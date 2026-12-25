import {hexDistance} from "@shared/combatAI";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {crossesVoid,terrainCover,crossesForce,visible,litOrInRange,spellLight} from "@shared/rulesEngine/cover";
import {active,cannotAct} from "@shared/rulesEngine/resolution";
import type {Battle,Frame} from "@shared/rulesEngine/battle";

type Actor=Pick<Frame["enemies"][number],"id"|"position"|"conditions">;
export function observer(b:Battle){
  return {id:"player",position:b.position,conditions:b.frame.conditions};
}

export function sees(b:Battle,from:Actor,to:Actor){
  if(from.id===to.id)return true;
  if(terrainCover(b,from.position,to.position)==="total")return false;
  const template=b.monsters.find(x=>x.id===from.id)?.template;
  const senses=template?MONSTER_REGISTRY[template].senses:undefined;
  const distance=hexDistance(from.position,to.position)*5;
  const own=active(from.conditions),target=active(to.conditions);
  if(own.has("unconscious"))return false;
  if(senses?.blindsight&&distance<=senses.blindsight)return true;
  if(own.has("blinded")||own.has("blindness"))return false;
  const zone=b.spellZone;
  if(zone?.name==="hunger of hadar"&&zone.rounds>0&&b.frame.focus?.spellName===zone.name&&
    crossesVoid(zone.center,from.position,to.position))return false;
  if(senses?.truesight&&distance<=senses.truesight)return true;
  if(!visible(own,target))return false;
  const dark=b.sight?.dark;
  if(!dark)return true;
  const range=senses?.darkvision??(from.id==="player"?dark.playerRange:0);
  if(distance<=range)return true;
  return litOrInRange(spellLight(b),from.position,to.position,range);
}

export function attackVision(b:Battle,from:Actor,to:Actor){
  const captain=b.monsters.some(m=>m.id===to.id&&m.template==="bandit_captain");
  const parry=captain&&!b.spentReactions?.includes(to.id)?()=>{
    (b.spentReactions??=[]).push(to.id);
  }:undefined;
  const mount=from.id==="player"&&b.mount?.riding?b.mount:undefined;
  const target=b.monsters.find(m=>m.id===to.id);
  const size=target&&MONSTER_REGISTRY[target.template]?.size;
  const smaller=!!mount&&!!size&&(size==="Tiny"||size==="Small"||mount.large&&size==="Medium");
  return {mounted:!!mount,smaller,attackerSees:sees(b,from,to),defenderSees:sees(b,to,from),parry};
}

export function threatens(b:Battle,enemy:Frame["enemies"][number],target:Actor){
  return enemy.currentHp>0&&!cannotAct(active(enemy.conditions))&&
    hexDistance(enemy.position,target.position)<=1&&!crossesForce(b,enemy.position,target.position)&&sees(b,enemy,target);
}
