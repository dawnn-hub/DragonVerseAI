import {summonSave} from "./summons";
import {calculateSavingThrow,getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {innParty} from "@shared/innParty";
import {getScaledAbilityScores,NPC_CLASS_TEMPLATES} from "@shared/npcCompanions";
import type {Battle} from "@shared/rulesEngine/battle";
import type {createResolver} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {partySave} from "./divineFeatures";
import {wildSave} from "./primalFeatures";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {stopFocus} from "./battleSpells";

type Engine=ReturnType<typeof createResolver>;
const source="Ghoul claws";

function check(b:Battle,hero:Character,id:string,r:Engine){
  if(id==="player")return partySave(b,hero,r,id,hero.name,"con",wildSave(b,"con")??calculateSavingThrow(hero,"con"),10,b.frame.conditions);
  if(b.summons?.ids.includes(id)){
    const wolf=b.frame.party.find(p=>p.id===id)!;
    return partySave(b,hero,r,id,b.summons?.beast==="wolf"?"Wolf":"Dire Wolf","con",summonSave(b,wolf,"con")!,10,wolf.conditions);
  }
  const npc=innParty(b.levels[0]).find(p=>"companion-"+p.id===id)!;
  const t=NPC_CLASS_TEMPLATES[npc.class.toLowerCase()];
  const stats=getScaledAbilityScores(t.baseStats,t.primaryAbility,npc.level);
  const bonus=getAbilityMod(stats.con)+(t.savingThrows.includes("con")?getProficiencyBonus(npc.level):0);
  return partySave(b,hero,r,id,npc.name,"con",bonus,10,b.frame.party.find(p=>p.id===id)!.conditions);
}

function victim(b:Battle,id:string){
  return id==="player"?b.frame:b.frame.party.find(p=>p.id===id)!;
}

export function claws(b:Battle,hero:Character,id:string,r:Engine){
  const race=hero.race.toLowerCase().replace(/[-_]+/g," ");
  const traits=resolveCharacter(hero);
  const immune=traits.conditionImmunities.includes("paralyzed")||
    (!race.includes("half")&&/\b(elf|drow|eladrin|shadar kai|undead)\b/.test(race));
  // Lirael is the Inn's elven ranger. Companion profiles lack a race field.
  if(id==="companion-lirael-whisper"||id==="player"&&immune){
    const name=b.initiative.combatants.find(a=>a.id===id)?.name??hero.name;
    r.events.push({kind:"effect",message:name+" is immune to ghoul paralysis"});
    return;
  }
  if(check(b,hero,id,r))return;
  if(id==="player"){
    stopFocus(b,hero.id);
    b.frame.dodge=false;
    if(b.rules.edition==="2024"&&!(traits.levels.barbarian>=15)){
      b.frame.raging=false;b.frame.rageTurns=0;
    }
  }
  const a=victim(b,id);
  (b.clawTurns??={})[id]=10;
  if(!a.conditions.some(c=>c.id==="paralyzed"&&c.source===source)){
    a.conditions.push({id:"paralyzed",source,name:"Paralyzed",duration:-1,saveDC:10,saveType:"con"});
  }
  r.events.push({kind:"effect",message:source+" · "+b.initiative.combatants.find(t=>t.id===id)!.name+" paralyzed · repeat save at turn end"});
}

export function endClaws(b:Battle,hero:Character,id:string,r:Engine){
  if(!b.clawTurns?.[id])return;
  const a=victim(b,id);
  if(--b.clawTurns[id]>0&&!check(b,hero,id,r))return;
  delete b.clawTurns[id];
  a.conditions=a.conditions.filter(c=>c.source!==source||c.id!=="paralyzed");
  r.events.push({kind:"effect",message:source+" · paralysis ends"});
}
