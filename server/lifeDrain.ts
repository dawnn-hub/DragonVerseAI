import {calculateSavingThrow,getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {createInitialDeathSaveState} from "@shared/combat";
import {getScaledAbilityScores,NPC_CLASS_TEMPLATES} from "@shared/npcCompanions";
import type {Battle,Frame} from "@shared/rulesEngine/battle";
import type {createResolver} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {heroActor,profile} from "./actorTurns";
import {partySave} from "./divineFeatures";
import {dead} from "./firstAid";
import {wardDeath} from "./innDeathWardHit";
import {drainMount,mountedSave,mountId} from "./mounted";
import {wildSave} from "./primalFeatures";
import {stampRevival} from "./revivalClock";
import {summonSave} from "./summons";
import {validDrainApplications} from "./drainLedger";

type Engine=ReturnType<typeof createResolver>;
type Actor=Frame["party"][number];

function constitution(b:Battle,hero:Character,a:Actor){
  if(a.id==="player")return wildSave(b,"con")??calculateSavingThrow(hero,"con");
  const bonus=summonSave(b,a,"con");
  if(bonus!==undefined)return bonus;
  const npc=profile(b,a),t=NPC_CLASS_TEMPLATES[npc.class.toLowerCase()];
  const stats=getScaledAbilityScores(t.baseStats,t.primaryAbility,npc.level);
  return getAbilityMod(stats.con)+(t.savingThrows.includes("con")?getProficiencyBonus(npc.level):0);
}

// 2014 Basic Rules, Wight and Wraith. Use the final damage packet once,
// including damage absorbed by temporary HP. The HP cap is not another hit.
export function lifeDrain(b:Battle,hero:Character,id:string,attacker:string,amount:number,r:Engine){
  if(b.rules.edition!=="2014"||!amount||dead(b,id))return;
  const source=b.monsters.find(m=>m.id===attacker)?.template;
  const dc=source==="wight"?13:source==="wraith"?14:0;
  if(!dc)return;
  if(id===mountId){
    if(b.mount?.hp&&!mountedSave(b,hero,r,"con",dc,0))drainMount(b,hero,amount,r);
    return;
  }
  const player=id==="player",spirit=b.summons?.ids.includes(id);
  const a=player?heroActor(b):b.frame.party.find(t=>t.id===id);
  if(!a||spirit&&!a.currentHp)return;
  const entry=b.initiative.combatants.find(t=>t.id===id);
  const name=entry?.name??(player?hero.name:id);
  if(partySave(b,hero,r,id,name+" · Life Drain","con",constitution(b,hero,a),dc,a.conditions))return;
  const cap=player?b.maxHp:entry?.maxHp??profile(b,a).maxHp;
  const next=Math.max(0,cap-amount);
  // Wild Shape replaces the active pool, not the victim. If damage broke
  // the form already, only the restored pool is present at this point.
  const original=player&&b.wild?Math.max(0,b.wild.maxHp-amount):next;
  const fatal=!next||!original;
  if(fatal&&wardDeath(b,a,r,"Life Drain"))return;
  const ledger=b.drain??={};
  const applied=Math.min(amount,player&&b.wild?b.wild.maxHp:cap);
  const prior=ledger[id]??0;
  ledger[id]=prior+applied;
  if(!spirit&&applied>0){
    const applications=validDrainApplications(b.drainApplications?.[id],prior)??[];
    const prefix=b.id+":"+b.revision+":";
    let index=applications.length;
    while(applications.some(entry=>entry.id===prefix+index))index++;
    applications.push({id:prefix+index,amount:applied});
    (b.drainApplications??={})[id]=applications;
  }
  if(entry)entry.maxHp=original;
  if(player){
    b.maxHp=next;
    b.frame.hp=fatal?0:Math.min(b.frame.hp,next);
    if(b.wild){
      b.wild.maxHp=original;
      b.wild.hp=fatal?0:Math.min(b.wild.hp,original);
    }
  }else a.currentHp=Math.min(a.currentHp,next);
  if(fatal&&!spirit){
    (b.deathSaves??={})[id]={...createInitialDeathSaveState(),dead:true};
    stampRevival(b,id);
  }
  r.events.push({kind:"effect",message:name+" · Life Drain · maximum HP "+cap+" → "+next+
    (fatal?" · "+(spirit?"spirit vanishes":"dies"):" until long rest")});
}
