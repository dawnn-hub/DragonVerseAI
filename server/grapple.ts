import {hexDistance} from "@shared/combatAI";
import {getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {equippedWeapon} from "@shared/expedition";
import {MONSTER_REGISTRY,type MonsterRegistryEntry} from "@shared/monsterRegistry";
import {currentSpeed,type Battle,type Frame} from "@shared/rulesEngine/battle";
import {active,cannotAct,type createResolver,type Trace} from "@shared/rulesEngine/resolution";
import type {Character,EquipmentSlots} from "@shared/schema";

type Engine=ReturnType<typeof createResolver>;
type Actor=Frame["enemies"][number];

export function smallHero(hero:Character){
  return /halfling|gnome|\bgoblin\b|kobold/i.test(hero.race);
}

export function freeHand(hero:Character){
  const equipment=hero.equipment as EquipmentSlots|null;
  const items=Array.isArray(hero.inventory)?hero.inventory.filter(i=>i.equipped):[];
  const off=equipment?.offHand||items.some(i=>/off.?hand/i.test(i.slot||i.equippedSlot||"")||
    /shield/i.test([i.type,i.category,i.name].join(" ")));
  const weapon=equippedWeapon(hero);
  const main=equipment?.mainHand||weapon&&!/off.?hand/i.test(weapon.slot??"")&&
    !items.some(i=>i.name===weapon.name&&/off.?hand/i.test(i.slot||i.equippedSlot||""));
  return !(main&&off);
}

// Two-handed weapons can be held in one hand but cannot be swung or fired
// with the other hand committed to a grapple.
export function needsBothHands(hero:Character){
  const w=equippedWeapon(hero);
  return !!w&&/two[-_ ]?handed|ammunition|longbow|shortbow|crossbow|greatsword|greataxe|maul|glaive|halberd|pike|sling/i
    .test([w.name,w.properties].join(" "));
}

function abilityCheck(r:Engine,label:string,bonus:number,conditions:Set<string>,advantage=false){
  const bad=conditions.has("poisoned")||conditions.has("frightened");
  const mode=bad===advantage?"sum":bad?"low":"high";
  return r.roll(label,20,mode==="sum"?1:2,bonus,mode).total;
}

function athletics(b:Battle,hero:Character,r:Engine){
  const skills=(hero.skills??{}) as Record<string,{proficient?:boolean;expertise?:boolean}>;
  const skill=skills.athletics??skills.Athletics;
  const bonus=getAbilityMod(hero.str)+getProficiencyBonus(hero.level)*(skill?.expertise?2:skill?.proficient?1:0);
  return abilityCheck(r,hero.name+" · Athletics",bonus,active(b.frame.conditions),b.frame.raging);
}

function resist(m:MonsterRegistryEntry,ids:Set<string>,r:Engine){
  const strength=m.skills?.athletics??getAbilityMod(m.abilityScores.str);
  const agility=m.skills?.acrobatics??getAbilityMod(m.abilityScores.dex);
  return abilityCheck(r,m.name+(strength>=agility?" · Athletics":" · Acrobatics"),Math.max(strength,agility),ids);
}

export function contest(b:Battle,hero:Character,m:MonsterRegistryEntry,a:Actor,r:Engine,label:string){
  const dc=8+getAbilityMod(hero.str)+getProficiencyBonus(hero.level);
  const ids=active(a.conditions);
  let success:boolean;
  if(b.rules.edition==="2024"){
    const str=m.savingThrows?.str??getAbilityMod(m.abilityScores.str);
    const dex=m.savingThrows?.dex??getAbilityMod(m.abilityScores.dex);
    const useStr=str>=dex||ids.has("restrained");
    success=!r.save(m.name,useStr?"str":"dex",useStr?str:dex,dc,a.conditions);
  }else if(cannotAct(ids)){
    r.events.push({kind:"effect",message:m.name+" cannot contest the "+label.toLowerCase()});
    success=true;
  }else{
    const attack=athletics(b,hero,r),defense=resist(m,ids,r);
    success=attack>defense;
    r.events.push({kind:"effect",message:label+" · "+attack+" vs "+defense});
  }
  return {success,dc};
}

function changeGrip(b:Battle,grip?:Battle["grip"]){
  const old=currentSpeed(b);
  if(grip)b.grip=grip;
  else delete b.grip;
  // Movement is net of Dash credits. Only those credits change with speed.
  b.movement+=(old-currentSpeed(b))*(b.dashes??0);
}

export function hold(b:Battle,hero:Character,m:MonsterRegistryEntry,a:Actor,dc:number){
  const light=m.size==="Tiny"&&(b.rules.edition==="2024"||!smallHero(hero));
  changeGrip(b,{target:a.id,dc,source:hero.id,light});
  a.conditions.push({id:"grappled",name:"Grappled",duration:-1,source:hero.id,saveDC:dc});
}

export function release(b:Battle,events:Trace,reason:string){
  const grip=b.grip;
  if(!grip)return;
  const target=b.frame.enemies.find(a=>a.id===grip.target);
  if(target)target.conditions=target.conditions.filter(s=>s.id!=="grappled"||s.source!==grip.source);
  changeGrip(b);
  events.push({kind:"effect",message:"Grapple ends · "+reason});
}

export function checkGrip(b:Battle,events:Trace){
  if(!b.grip)return;
  const a=b.frame.enemies.find(x=>x.id===b.grip!.target);
  if(!b.frame.hp||cannotAct(active(b.frame.conditions)))release(b,events,"grappler incapacitated");
  else if(!a?.currentHp||!active(a.conditions).has("grappled"))release(b,events,"target no longer held");
  else if(hexDistance(a.position,b.position)>1)release(b,events,"out of reach");
  else if(["won","left","lost"].includes(b.phase))release(b,events,"encounter ended");
}

export function tryEscape(b:Battle,hero:Character,a:Actor,r:Engine){
  if(b.grip?.target!==a.id)return false;
  const def=b.monsters.find(x=>x.id===a.id)!;
  const m=MONSTER_REGISTRY[def.template],ids=active(a.conditions);
  // A healthy melee creature can fight the grappler in place. Ranged
  // creatures, prone creatures and wounded enemies prioritize escape.
  if(!ids.has("prone")&&a.currentHp*2>def.maxHp&&!m.attacks.some(w=>w.range.type==="ranged"))return false;
  const roll=resist(m,ids,r);
  const preview=b.rules.edition==="2024";
  const target=preview?b.grip.dc:athletics(b,hero,r);
  const escaped=preview?roll>=target:roll>target;
  r.events.push({kind:"effect",message:def.name+" spends its action trying to escape · "+roll+" vs "+(preview?"DC ":"")+target});
  if(escaped)release(b,r.events,def.name+" escaped");
  else r.events.push({kind:"effect",message:def.name+" remains grappled"});
  return true;
}
