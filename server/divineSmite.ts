import {fireFormHero} from "./fireForm";
import {divineStrike} from "./divineStrike";
import type {Battle,Frame} from "@shared/rulesEngine/battle";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {untrainedArmor} from "@shared/combatStats";
import {active,cannotAct,type Part,type DamageOptions,type createResolver} from "@shared/rulesEngine/resolution";
import {nextCast,spellBudget,consumeBudget} from "@shared/rulesEngine/casting";

import {MONSTER_REGISTRY} from "@shared/innMonsters";
import type {Character} from "@shared/schema";
import {monsterDamage} from "./monsterDamage";

function smiteOptions(hero:Character,b:Battle,target:string){
  const sheet=resolveCharacter(hero),modern=b.rules.edition==="2024",f=b.frame;
  const choices:{tier:number;dice:string}[]=[];
  if(!(sheet.levels.paladin>=2))return choices;
  // Only the revised Smite is a spell. Recheck the free cast and slotted
  // options against current restrictions again when resolving a saved hit.
  const conditions=active(f.conditions);
  if(modern&&(b.phase!=="player"||b.wild||!f.hp||cannotAct(conditions)||f.bonus||f.raging||
    conditions.has("silenced")||untrainedArmor(hero,"2024")||!nextCast("2024",f.casts,true,0)))return choices;
  const {max,used}=spellBudget(hero,b.rules.edition);
  const type=MONSTER_REGISTRY[b.monsters.find(m=>m.id===target)!.template].type;
  const extra=Number(type==="undead"||type==="fiend");
  if(modern&&!b.resources?.freeSmite)choices.push({tier:0,dice:(2+extra)+"d8"});
  for(let tier=1;tier<=9;tier++){
    if((max[tier]??0)<=(used[tier]??0)||modern&&!nextCast("2024",f.casts,true,tier))continue;
    choices.push({tier,dice:((modern?tier+1:Math.min(5,tier+1))+extra)+"d8"});
  }
  return choices;
}

// Defer the whole damage packet. Temp HP, resistance, concentration, critical
// dice and Undead Fortitude must run once for the completed hit.
export function weaponHit(hero:Character,b:Battle,t:Frame["enemies"][number]){
  const damage=monsterDamage(b,t);
  return (r:ReturnType<typeof createResolver>,parts:Part[],options:DamageOptions,melee?:boolean)=>{
    parts=divineStrike(hero,b,parts);
    if(melee){
      const choices=smiteOptions(hero,b,t.id);
      if(choices.length){
        b.smite={target:t.id,parts,options,choices};
        r.events.push({kind:"effect",message:"Hit · choose Divine Smite or roll weapon damage"});
        return {hp:t.currentHp,temporaryHp:t.temporaryHp};
      }
    }
    return damage(r,parts,options);
  };
}
export function finishHit(hero:Character,b:Battle,tier:number|null,r:ReturnType<typeof createResolver>){
  const hit=b.smite,t=b.frame.enemies.find(x=>x.id===hit?.target);
  if(!hit||!t?.currentHp)throw new RangeError("No hit waiting for Divine Smite");
  if(tier!==null){
    const choice=smiteOptions(hero,b,t.id).find(x=>x.tier===tier);
    if(!choice||!hit.choices.some(x=>x.tier===tier))throw new RangeError("Divine Smite unavailable");
    if(tier){
      hero.spells=consumeBudget(hero,tier,b.rules.edition);
    }else{
      b.resources??={wind:false,lay:0,rages:0};
      b.resources.freeSmite=true;
    }
    if(b.rules.edition==="2024"){
      b.frame.bonus=true;
      b.frame.casts=nextCast("2024",b.frame.casts,true,tier)!;
    }
    hit.parts.push({name:"Divine Smite",dice:choice.dice,type:"radiant",magic:true});
  }
  monsterDamage(b,t)(r,hit.parts,hit.options);
  delete b.smite;
  fireFormHero(b,hero,t,r);
}
