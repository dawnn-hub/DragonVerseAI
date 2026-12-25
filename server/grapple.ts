import {innHalflingLucky} from "./innHalflingLucky";
import {guidedTotal} from "./guidance";
import {crossesForce} from "@shared/rulesEngine/cover";
import {observer,visibleFear} from "./battleVision";
import {partySave} from "./divineFeatures";
import {wildSave} from "./primalFeatures";
import {dangerSense} from "@shared/rulesEngine/abilities";
import {hexDistance} from "@shared/combatAI";
import {getAbilityMod,getProficiencyBonus,calculateSavingThrow,untrainedArmor} from "@shared/combatStats";
import {equippedWeapon} from "@shared/expedition";
import {MONSTER_REGISTRY,type MonsterRegistryEntry} from "@shared/innMonsters";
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

function abilityCheck(r:Engine,label:string,bonus:number,conditions:Set<string>,advantage=false,halflingLucky=false){
  const penalty=conditions.has("armor_penalty");
  const bad=penalty||conditions.has("poisoned")||conditions.has("frightened");
  if(penalty)label+=" · untrained armor"+(advantage?" (advantage cancelled)":"");
  const mode=bad===advantage?"sum":bad?"low":"high";
  return r.roll(label,20,mode==="sum"?1:2,bonus,mode,halflingLucky).total;
}

// Both the 2014 Shove/Grapple contests and attempts to escape use
// physical checks. The monster's opposing roll never borrows hero armor.
function physicalChecks(b:Battle,hero:Character,actor?:Actor){
  const from=actor??observer(b);
  const ids=active(from.conditions);
  if(ids.has("frightened")&&!visibleFear(b,from,hero.id))ids.delete("frightened");
  if(!actor&&!b.wild&&untrainedArmor(hero,b.rules.edition))ids.add("armor_penalty");
  return ids;
}

function athletics(b:Battle,hero:Character,r:Engine){
  const skills=(hero.skills??{}) as Record<string,{proficient?:boolean;expertise?:boolean}>;
  const skill=skills.athletics??skills.Athletics;
  const bonus=getAbilityMod(hero.str)+getProficiencyBonus(hero.level)*(skill?.expertise?2:skill?.proficient?1:0);
  return abilityCheck(r,hero.name+" · Athletics",bonus,physicalChecks(b,hero),b.frame.raging,innHalflingLucky(b,"player",hero));
}

function resist(m:MonsterRegistryEntry,ids:Set<string>,r:Engine){
  const strength=m.skills?.athletics??getAbilityMod(m.abilityScores.str);
  const agility=m.skills?.acrobatics??getAbilityMod(m.abilityScores.dex);
  return abilityCheck(r,m.name+(strength>=agility?" · Athletics":" · Acrobatics"),Math.max(strength,agility),ids);
}

export function contest(b:Battle,hero:Character,m:MonsterRegistryEntry,a:Actor,r:Engine,label:string){
  const dc=8+getAbilityMod(hero.str)+getProficiencyBonus(hero.level);
  const ids=physicalChecks(b,hero,a);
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
    const roll=athletics(b,hero,r),defense=resist(m,ids,r);
    const attack=guidedTotal(b,r,hero.id,"player",label,roll,defense+1);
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
  b.frame.conditions=b.frame.conditions.filter(c=>{
    if(c.id!=="grappled")return true;
    const source=b.frame.enemies.find(a=>a.id===c.source);
    if(!source)return true;
    if(source.currentHp&&!cannotAct(active(source.conditions))&&hexDistance(b.position,source.position)<=1&&!crossesForce(b,b.position,source.position)&&
      !["won","left","lost"].includes(b.phase))return true;
    events.push({kind:"effect",message:"The enemy releases you"});
    return false;
  });
  if(!b.grip)return;
  const a=b.frame.enemies.find(x=>x.id===b.grip!.target);
  if(!b.frame.hp||cannotAct(active(b.frame.conditions)))release(b,events,"grappler incapacitated");
  else if(!a?.currentHp||!active(a.conditions).has("grappled"))release(b,events,"target no longer held");
  else if(hexDistance(a.position,b.position)>1||crossesForce(b,a.position,b.position))release(b,events,"out of reach");
  else if(["won","left","lost"].includes(b.phase))release(b,events,"encounter ended");
}

export function tryEscape(b:Battle,hero:Character,a:Actor,r:Engine){
  if(b.grip?.target!==a.id)return false;
  const def=b.monsters.find(x=>x.id===a.id)!;
  const m=MONSTER_REGISTRY[def.template],ids=physicalChecks(b,hero,a);
  // A healthy melee creature can fight the grappler in place. Ranged
  // creatures, prone creatures and wounded enemies prioritize escape.
  if(!ids.has("prone")&&a.currentHp*2>def.maxHp&&!m.attacks.some(w=>w.range.type==="ranged"))return false;
  const roll=resist(m,ids,r);
  const preview=b.rules.edition==="2024";
  const target=preview?b.grip.dc:guidedTotal(b,r,hero.id,"player","Maintain grapple",athletics(b,hero,r),roll);
  const escaped=preview?roll>=target:roll>target;
  r.events.push({kind:"effect",message:def.name+" spends its action trying to escape · "+roll+" vs "+(preview?"DC ":"")+target});
  if(escaped)release(b,r.events,def.name+" escaped");
  else r.events.push({kind:"effect",message:def.name+" remains grappled"});
  return true;
}

function defendGrip(b:Battle,hero:Character,r:Engine){
  const skills=(hero.skills??{}) as Record<string,{proficient?:boolean;expertise?:boolean}>;
  const score=(name:string,stat:number)=>{
    const skill=skills[name.toLowerCase()]??skills[name];
    return getAbilityMod(stat)+getProficiencyBonus(hero.level)*(skill?.expertise?2:skill?.proficient?1:0);
  };
  const str=score("Athletics",hero.str),dex=score("Acrobatics",hero.dex);
  if(str>=dex||b.frame.raging&&str+3>=dex)return athletics(b,hero,r);
  return abilityCheck(r,hero.name+" · Acrobatics",dex,physicalChecks(b,hero),false,innHalflingLucky(b,"player",hero));
}

// A zombie can use its free hand to pin a prone adventurer for nearby
// allies. It spends the whole action and cannot grab as an opportunity attack.
export function grabProneHero(b:Battle,hero:Character,a:Actor,r:Engine){
  const f=b.frame,ids=active(f.conditions);
  if(!f.hp||!ids.has("prone")||ids.has("grappled")||hexDistance(b.position,a.position)!==1||
    crossesForce(b,b.position,a.position))return false;
  const m=MONSTER_REGISTRY[b.monsters.find(x=>x.id===a.id)!.template];
  if(m.id!=="zombie"||!f.enemies.some(x=>x.id!==a.id&&x.currentHp&&hexDistance(x.position,b.position)<=2))return false;
  const str=getAbilityMod(m.abilityScores.str),dc=8+2+str;
  let success:boolean;
  if(b.rules.edition==="2024"){
    const s=wildSave(b,"str")??calculateSavingThrow(hero,"str"),d=wildSave(b,"dex")??calculateSavingThrow(hero,"dex");
    const strength=s>=d||ids.has("restrained")||f.raging;
    const conditions=[...f.conditions];
    if(f.raging)conditions.push({id:"rage",name:"Rage",duration:1,source:hero.id});
    if(physicalChecks(b,hero).has("armor_penalty"))
      conditions.push({id:"armor_penalty",name:"Untrained armor",duration:1,source:hero.id});
    success=!partySave(b,hero,r,"player",hero.name,strength?"str":"dex",strength?s:d,dc,
      conditions,0,strength?undefined:dangerSense(hero,b,true));
  }else if(cannotAct(ids))success=true;
  else{
    const attack=abilityCheck(r,m.name+" · Athletics",m.skills?.athletics??str,physicalChecks(b,hero,a));
    success=attack>guidedTotal(b,r,hero.id,"player","Resist grapple",defendGrip(b,hero,r),attack);
  }
  if(success)f.conditions.push({id:"grappled",name:"Grappled",source:a.id,duration:-1,saveDC:dc});
  r.events.push({kind:"effect",message:success?m.name+" grapples "+hero.name:hero.name+" avoids the grapple"});
  return true;
}

export function escapeGrip(b:Battle,hero:Character,r:Engine){
  const f=b.frame,hold=f.conditions.find(c=>c.id==="grappled");
  const a=f.enemies.find(x=>x.id===hold?.source&&x.currentHp);
  if(!hold||!a)throw new RangeError("No enemy hold to escape");
  if(f.action||b.slots)throw new RangeError("Action already spent");
  const m=MONSTER_REGISTRY[b.monsters.find(x=>x.id===a.id)!.template];
  const roll=defendGrip(b,hero,r);
  const preview=b.rules.edition==="2024";
  const target=preview?hold.saveDC!:abilityCheck(r,m.name+" · Athletics",m.skills?.athletics??getAbilityMod(m.abilityScores.str),physicalChecks(b,hero,a));
  const result=guidedTotal(b,r,hero.id,"player","Escape grapple",roll,target+1);
  const free=preview?result>=target:result>target;
  if(free)f.conditions=f.conditions.filter(c=>c!==hold);
  f.action=true;
  r.events.push({kind:"effect",message:"Escape · "+result+" vs "+target+(free?" · free":" · still grappled")});
}
