import {calculateSavingThrow,getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {getScaledAbilityScores,NPC_CLASS_TEMPLATES} from "@shared/npcCompanions";
import {createInitialDeathSaveState} from "@shared/combat";
import {getRacialTraits,type Character} from "@shared/schema";
import type {Battle,Frame} from "@shared/rulesEngine/battle";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {active,type createResolver} from "@shared/rulesEngine/resolution";
import {defenses,fall,heroActor,hurtHero,profile} from "./actorTurns";
import {partySave} from "./divineFeatures";
import {dead} from "./firstAid";
import {wardLoss} from "./innDeathWardHit";
import {wildSave} from "./primalFeatures";
import {summonSave} from "./summons";

type Actor=Frame["party"][number];
type Engine=ReturnType<typeof createResolver>;
const source="inn-spider-venom";
const label="Giant Spider venom";

function conSave(b:Battle,hero:Character,a:Actor){
  if(a.id==="player")return wildSave(b,"con")??calculateSavingThrow(hero,"con");
  const beast=summonSave(b,a,"con");
  if(beast!==undefined)return beast;
  const npc=profile(b,a),t=NPC_CLASS_TEMPLATES[npc.class.toLowerCase()];
  const stats=getScaledAbilityScores(t.baseStats,t.primaryAbility,npc.level);
  return getAbilityMod(stats.con)+(t.savingThrows.includes("con")?getProficiencyBonus(npc.level):0);
}

// 2014 Giant Spider, Bite. Resolve the saving throw after the weapon
// hit. Its damage is separate from the critical dice and Uncanny Dodge.
export function spiderVenom(b:Battle,hero:Character,id:string,r:Engine){
  if(b.rules.edition!=="2014"||dead(b,id))return;
  const player=id==="player",spirit=b.summons?.ids.includes(id);
  const a=player?heroActor(b):b.frame.party.find(t=>t.id===id);
  if(!a||spirit&&!a.currentHp)return;
  const traits=player?resolveCharacter(hero):undefined;
  const name=b.initiative.combatants.find(t=>t.id===id)?.name??id;
  const log=(message:string)=>r.events.push({kind:"effect",message:name+" · "+message});
  if(traits&&(traits.levels.monk>=10||traits.immunities.includes("poison"))){
    log("immune to "+label);
    return;
  }
  const conditions=player?defenses(b,hero):a.conditions;
  const dwarf=id==="companion-thrain-ironforge";
  const resilient=dwarf||player&&[hero.race,hero.subrace].some(race=>
    race&&getRacialTraits(race)?.savingThrowAdvantage?.includes("poisoned"));
  const advantage=active(conditions).has("protection_from_poison")?"Protection from Poison":
    resilient?"Poison resilience":undefined;
  const saved=partySave(b,hero,r,id,name+" · "+label,"con",conSave(b,hero,a),11,conditions,0,advantage);
  const prior=a.currentHp;
  if(player){
    // No second attack or reaction window. The normal damage path still
    // handles concentration, temporary HP, Wild Shape, wards and falls.
    hurtHero(b,hero,{attacker:"Giant Spider",attack:label,dice:"2d8",damageType:"poison",
      ac:0,total:0,critical:false,shield:null,dodge:false},false,r,saved);
  }else{
    const hit=r.damage([{name:label,dice:"2d8",type:"poison"}],
      {...a,resistances:dwarf?["poison"]:[]},{half:saved});
    a.temporaryHp=hit.temporaryHp;
    a.currentHp=Math.max(0,prior-wardLoss(b,a,r,hit.hpLoss));
    if(!a.currentHp)fall(b,id,hit.hpLoss-prior,profile(b,a).maxHp,r,!prior);
  }
  // The poison itself must drop the target. A creature already down from
  // the piercing damage takes ordinary damage at zero instead.
  if(!prior||spirit||(player?b.frame.hp:a.currentHp)||dead(b,id))return;
  (b.deathSaves??={})[id]={...createInitialDeathSaveState(),stable:true};
  log("stable at 0 HP from "+label);
  if(traits?.conditionImmunities.includes("poisoned"))return;
  const victim=player?b.frame:a;
  victim.conditions=victim.conditions.filter(c=>c.source!==source);
  victim.conditions.push({id:"poisoned",name:"Poisoned",source,duration:600});
  const paralyzed=!traits?.conditionImmunities.includes("paralyzed");
  if(paralyzed)victim.conditions.push({id:"paralyzed",name:"Paralyzed",source,duration:600});
  log((paralyzed?"poisoned and paralyzed":"poisoned")+" for 1 hour, even after healing");
}
