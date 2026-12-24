import {hexDistance} from "@shared/combatAI";
import {getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {MONSTER_REGISTRY} from "@shared/monsterRegistry";
import {key,type Battle,type Command} from "@shared/rulesEngine/battle";
import {active,cannotAct,createResolver,defaults,type Die} from "@shared/rulesEngine/resolution";
import {attacksPerAction} from "@shared/rulesEngine/strike";
import type {Character} from "@shared/schema";

function abilityCheck(r:ReturnType<typeof createResolver>,label:string,bonus:number,conditions:Set<string>,advantage=false){
  const bad=conditions.has("poisoned")||conditions.has("frightened");
  const mode=bad===advantage?"sum":bad?"low":"high";
  return r.roll(label,20,mode==="sum"?1:2,bonus,mode).total;
}

export function shove(b:Battle,map:Record<string,number>,hero:Character,c:Extract<Command,{kind:"shove"}>,die:Die){
  const f=b.frame,limit=attacksPerAction(hero);
  if(f.action||b.slots>=limit)throw new RangeError("No attacks left");
  const a=f.enemies.find(e=>e.id===c.target&&e.currentHp>0);
  const def=b.monsters.find(e=>e.id===c.target);
  if(!a||!def||hexDistance(a.position,b.position)!==1)throw new RangeError("Select an enemy within 5 ft");
  const m=MONSTER_REGISTRY[def.template],ids=active(a.conditions);
  const small=/halfling|gnome|goblin\b|kobold/i.test(hero.race)&&!/hobgoblin/i.test(hero.race);
  if(["Huge","Gargantuan"].includes(m.size)||small&&m.size==="Large")throw new RangeError("Target is too large to shove");
  const dest={q:2*a.position.q-b.position.q,r:2*a.position.r-b.position.r};
  if(c.mode==="push"){
    if(!map[key(dest)]||[...f.party,...f.enemies].some(x=>x.currentHp&&key(x.position)===key(dest)))
      throw new RangeError("No open hex directly behind the target");
  }else if(ids.has("prone")||m.conditionImmunities.includes("prone")){
    throw new RangeError("Target is already prone or immune");
  }
  const r=createResolver(die,{...defaults,...b.rules});
  const str=getAbilityMod(hero.str),prof=getProficiencyBonus(hero.level);
  const power=getAbilityMod(m.abilityScores.str),agility=getAbilityMod(m.abilityScores.dex);
  const log=(message:string)=>r.events.push({kind:"effect",message});
  let success=false;
  if(b.rules.edition==="2024"){
    const strength=m.savingThrows?.str??power,dexterity=m.savingThrows?.dex??agility;
    const useStr=strength>=dexterity||ids.has("restrained");
    success=!r.save(def.name,useStr?"str":"dex",useStr?strength:dexterity,8+str+prof,a.conditions);
  }else if(cannotAct(ids)){
    log(def.name+" cannot contest the shove");
    success=true;
  }else{
    const skills=(hero.skills??{}) as Record<string,{proficient?:boolean;expertise?:boolean}>;
    const skill=skills.athletics??skills.Athletics;
    const bonus=str+prof*(skill?.expertise?2:skill?.proficient?1:0);
    const attack=abilityCheck(r,hero.name+" · Athletics",bonus,active(f.conditions),f.raging);
    const athletics=m.skills?.athletics??power,acrobatics=m.skills?.acrobatics??agility;
    const defense=abilityCheck(r,def.name+(athletics>=acrobatics?" · Athletics":" · Acrobatics"),
      Math.max(athletics,acrobatics),ids);
    success=attack>defense;
    log("Shove · "+attack+" vs "+defense);
  }
  if(!success)log(def.name+" resists the shove");
  else if(c.mode==="push"){
    // Forced displacement bypasses voluntary movement and reaction triggers.
    a.position=dest;
    log(def.name+" pushed 5 ft to "+key(dest));
  }else{
    a.conditions.push({id:"prone",duration:-1,name:"Prone",source:hero.id});
    log(def.name+" falls prone");
  }
  f.conditions=f.conditions.filter(x=>x.id!=="invisibility");
  if(f.focus?.spellName.toLowerCase()==="invisibility")delete f.focus;
  f.action=++b.slots>=limit;
  if(!f.action)log("Extra Attack · "+(limit-b.slots)+" remaining");
  return r.events;
}
