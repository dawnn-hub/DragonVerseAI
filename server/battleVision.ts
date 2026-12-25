import {hexDistance} from "@shared/combatAI";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {summonForm} from "@shared/rulesEngine/conjure";
import {coverBetween,illumination,obscures,crossesVoid,terrainCover,crossesForce,visible,litOrInRange,spellLight} from "@shared/rulesEngine/cover";
import {active,cannotAct} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {resolveCharacter} from "@shared/rulesEngine/character";
import type {Battle,Frame} from "@shared/rulesEngine/battle";

type Actor=Pick<Frame["enemies"][number],"id"|"position"|"conditions">;
export function observer(b:Battle){
  return {id:"player",position:b.position,conditions:b.frame.conditions};
}

// Inn convention for saves without explicit ignition or fuel metadata:
// a light equipped for use is already burning. Never light a backpack.
export function syncSight(b:Battle,hero:Character){
  // Derived anew even in daylight and when resuming pre-feature battles.
  const levels=resolveCharacter(hero).levels;
  if(b.rules.edition==="2014"&&levels.ranger>=18)b.feralSenses=true;
  else delete b.feralSenses;
  if(b.rules.edition==="2014"&&levels.rogue>=18)b.elusive=true;
  else delete b.elusive;
  if(b.rules.edition!=="2014"||!b.sight?.dark)return;
  let radius=0,bright=0;
  // Multiple carried sources can have different winners in each band.
  function add(core:number,outer:number){
    bright=Math.max(core,bright);
    radius=Math.max(outer,radius);
  }
  for(const item of resolveCharacter(hero).hero.inventory){
    if(item.lit===false||item.fuel===0||item.requiresAttunement&&!item.attuned)continue;
    switch(String(item.name).trim().toLowerCase()){
      case "torch":add(4,8);break;
      case "candle":add(1,2);break;
      case "oil lamp":case "lamp":add(3,9);break;
      case "lantern, hooded":case "hooded lantern":
        if(item.hoodLowered)add(0,1);else add(6,12);
        break;
    }
  }
  if(radius){
    b.sight.carriedLight=radius;
    b.sight.carriedBright=bright;
  }else{
    delete b.sight.carriedLight;
    delete b.sight.carriedBright;
  }
}

// These two ancestries are explicit in the saved Inn roster descriptions.
// Summons use their own stat block, never their summoner's senses.
const darkvisionAllies=new Set(["companion-thrain-ironforge","companion-lirael-whisper"]);

function perception(b:Battle,from:Actor,to:Actor){
  const player=from.id==="player";
  const template=player?b.wild?.form:b.monsters.find(x=>x.id===from.id)?.template;
  const senses=template?MONSTER_REGISTRY[template]?.senses:undefined;
  const summonVision=b.rules?.edition==="2014"&&b.summons?.ids.includes(from.id)
    ?summonForm(b.summons.beast).darkvision:undefined;
  const distance=hexDistance(from.position,to.position)*5;
  const blindsight=senses?.blindsight??(player&&!b.wild?b.sight?.playerBlindsight:undefined);
  return {
    devilsSight:player&&b.rules?.edition==="2014"&&!!b.sight?.devilsSight&&distance<=120,
    blindsight:!!blindsight&&distance<=blindsight,
    trueSight:!!senses?.truesight&&distance<=senses.truesight||b.rules?.edition==="2014"&&active(from.conditions).has("truesight"),
    darkvision:senses?.darkvision??summonVision??(player&&!b.wild?b.sight?.dark?.playerRange??0:
      b.rules?.edition==="2014"&&darkvisionAllies.has(from.id)?60:0)
  };
}

export function sees(b:Battle,from:Actor,to:Actor,senses=perception(b,from,to)){
  if(from.id===to.id)return true;
  if(terrainCover(b,from.position,to.position)==="total")return false;
  const own=active(from.conditions),target=active(to.conditions);
  if(own.has("unconscious")||b.rules?.edition==="2014"&&target.has("hidden"))return false;
  if(senses.blindsight)return true;
  if(own.has("blinded")||own.has("blindness"))return false;
  const zone=b.spellZone;
  if(zone?.name==="hunger of hadar"&&zone.rounds>0&&b.frame.focus?.spellName===zone.name&&
    crossesVoid(zone.center,from.position,to.position))return false;
  if(zone&&zone.rounds>0&&b.frame.focus?.spellName===zone.name&&
    !(zone.name==="darkness"&&(senses.trueSight||senses.devilsSight))&&
    obscures(b.sight,zone,from.position,to.position))return false;
  if(senses.trueSight)return true;
  if(!visible(own,target))return false;
  return senses.devilsSight||!b.sight?.dark||litOrInRange(spellLight(b),from.position,to.position,senses.darkvision);
}

// A search tests discovery, so callers strip only the hidden marker.
// Darkness outside a creature's senses never becomes a visual search.
export function searchSense(b:Battle,from:Actor,to:Actor){
  const senses=perception(b,from,to);
  if(!sees(b,from,to,senses))return "unseen";
  if(senses.blindsight)return "blindsight";
  if(senses.trueSight||senses.devilsSight||!b.sight?.dark)return "clear";
  const light=illumination(spellLight(b),to.position);
  const darkvision=senses.darkvision>=hexDistance(from.position,to.position)*5;
  return light==="dark"||light==="dim"&&!darkvision?"dim":"clear";
}

export function syncCourage(b:Battle,hero:Character){
  const level=resolveCharacter(hero).levels.paladin;
  if(b.rules.edition==="2014"&&level>=10)b.courageRange=level>=18?30:10;
  else delete b.courageRange;
}

// Range and consciousness can change during a single command. Suppression
// leaves existing effects intact if a creature later moves out of the aura.
export function courage(b:Battle,a:Actor){
  if(!b.courageRange||b.rules.edition!=="2014"||!b.frame.hp||active(b.frame.conditions).has("unconscious"))return false;
  return a.id==="player"||b.frame.party.some(x=>x.id===a.id)&&
    hexDistance(b.position,a.position)*5<=b.courageRange&&coverBetween(b,b.position,a.position)!=="total";
}

// Keep the condition even when the source falls out of sight. Checks and
// attacks need sight, but voluntary movement still cannot close the gap.
function fearSource(b:Battle,source:string,heroId?:string):Actor|undefined{
  const id=source==="inn-boss:War Drums"?b.boss?.id:source;
  if(!id)return;
  if(id==="player"||id===heroId)return b.frame.hp>0?observer(b):undefined;
  return b.frame.enemies.find(a=>a.id===id&&a.currentHp>0)??b.frame.party.find(a=>a.id===id&&a.currentHp>0);
}

export function visibleFear(b:Battle,from:Actor,heroId?:string){
  return from.conditions.some(c=>{
    if(c.id.toLowerCase()!=="frightened"||c.duration===0)return false;
    if(b.rules?.edition!=="2014")return true;
    const source=fearSource(b,c.source,heroId);
    return !!source&&source.id!==from.id&&!courage(b,from)&&sees(b,from,source);
  });
}

export function approachesFear(b:Battle,actor:Actor,from:Actor["position"],to:Actor["position"],heroId?:string){
  return actor.conditions.some(c=>{
    if(c.id.toLowerCase()!=="frightened"||c.duration===0)return false;
    if(b.rules?.edition!=="2014"&&c.source!=="inn-boss:War Drums")return false;
    const source=fearSource(b,c.source,heroId);
    return !!source&&source.id!==actor.id&&!courage(b,{...actor,position:from})&&hexDistance(to,source.position)<hexDistance(from,source.position);
  });
}

export function attackVision(b:Battle,from:Actor,to:Actor,heroId?:string){
  const captain=b.monsters.some(m=>m.id===to.id&&m.template==="bandit_captain");
  const parry=captain&&!b.spentReactions?.includes(to.id)?()=>{
    (b.spentReactions??=[]).push(to.id);
  }:undefined;
  const mount=from.id==="player"&&b.mount?.riding?b.mount:undefined;
  const target=b.monsters.find(m=>m.id===to.id);
  const size=target&&MONSTER_REGISTRY[target.template]?.size;
  const smaller=!!mount&&!!size&&(size==="Tiny"||size==="Small"||mount.large&&size==="Medium");
  const senses=perception(b,from,to);
  // Neither feature supplies sight for targeting, parrying or reactions.
  const expert=b.rules?.edition==="2014"&&b.levels?.[0]>=18;
  const feralSenses=from.id==="player"?b.feralSenses:expert&&from.id==="companion-lirael-whisper";
  const elusive=to.id==="player"?b.elusive:expert&&to.id==="companion-pip-nimblefingers";
  return {feralSenses,elusive,mounted:!!mount,smaller,fearVisible:visibleFear(b,from,heroId),attackerSees:sees(b,from,to,senses),defenderSees:sees(b,to,from),parry,
    ignoresBlur:b.rules?.edition==="2014"&&(senses.blindsight||senses.trueSight)};
}

export function threatens(b:Battle,enemy:Frame["enemies"][number],target:Actor){
  return enemy.currentHp>0&&!cannotAct(active(enemy.conditions))&&
    hexDistance(enemy.position,target.position)<=1&&!crossesForce(b,enemy.position,target.position)&&sees(b,enemy,target);
}
