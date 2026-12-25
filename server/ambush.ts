import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {resolveCharacter} from "@shared/rulesEngine/character";
import type {createResolver} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {getScaledAbilityScores,NPC_CLASS_TEMPLATES} from "@shared/npcCompanions";
import type {Setup} from "@shared/rulesEngine/battle";

// Only the encounter planner can declare an ambush. A single noticed enemy
// warns that observer, without automatically alerting the entire party.
export function determineSurprise(hero:Character,input:Pick<Setup,"party"|"rules">,
  enemies:{monsterId:string}[],r:ReturnType<typeof createResolver>,onStealth?:(checks:readonly number[])=>void){
  const surprised=new Set<string>();
  const modern=input.rules.edition==="2024";
  const rolls=enemies.map(e=>{
    const m=MONSTER_REGISTRY[e.monsterId];
    return r.roll(m.name+" · Ambush Stealth",20,1,m.skills?.stealth??getAbilityMod(m.abilityScores.dex)).total;
  });
  // Preserve encounter order. A returning spirit may smell one foe and
  // only hear another, so the lowest Stealth alone is insufficient.
  if(rolls.length)onStealth?.(rolls);
  function check(id:string,name:string,passive:number,alert=false){
    const missed=!alert&&rolls.length>0&&rolls.every(n=>n>passive&&(!modern||n>=15));
    if(missed)surprised.add(id);
    r.events.push({kind:"effect",message:name+" · passive Perception "+passive+
      (alert?" · Alert":missed?" · surprised":" · spotted the ambush")});
  }
  const sheet=resolveCharacter(hero);
  const skill=(hero.skills as Record<string,{proficient?:boolean;expertise?:boolean}>)?.perception;
  const bonus=getProficiencyBonus(hero.level)*(skill?.expertise?2:skill?.proficient?1:0);
  check("player",hero.name,10+getAbilityMod(sheet.hero.wis)+bonus+
    (!modern&&sheet.feats.has("observant")?5:0),!modern&&sheet.feats.has("alert"));
  for(const p of input.party){
    if(!p.currentHp)continue;
    const npc=NPC_CLASS_TEMPLATES[p.class.toLowerCase()];
    const wis=npc?getScaledAbilityScores(npc.baseStats,npc.primaryAbility,p.level).wis:10;
    check(p.id,p.name,10+getAbilityMod(wis));
  }
  return surprised;
}
