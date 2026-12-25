import {getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {NPC_CLASS_TEMPLATES,getScaledAbilityScores} from "@shared/npcCompanions";
import {slowLimit,type Battle,type FeatureOption} from "@shared/rulesEngine/battle";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {summonForm} from "@shared/rulesEngine/conjure";
import {active,cannotAct,revivalPenalty,type createResolver} from "@shared/rulesEngine/resolution";
import {getRacialTraits,type Character,type ClassFeatures} from "@shared/schema";
import {defenses,profile} from "./actorTurns";
import {observer,visibleFear} from "./battleVision";
import {inspiration} from "./divineFeatures";
import {guidedTotal} from "./guidance";
import {webbed,clearWeb} from "./spiderWeb";

type Engine=ReturnType<typeof createResolver>;

export function restraintStats(b:Battle,hero:Character,id:string){
  const def=b.monsters.find(m=>m.id===id);
  const monster=def&&MONSTER_REGISTRY[def.template];
  const ally=b.frame.party.find(a=>a.id===id);
  const npc=ally&&b.levels?profile(b,ally):undefined;
  const cls=npc&&NPC_CLASS_TEMPLATES[npc.class.toLowerCase()];
  const spirit=b.rules.edition==="2014"&&b.summons?.ids.includes(id)?
    summonForm(b.summons.beast,b.summons.mighty):undefined;
  const scores=monster?.abilityScores??spirit?.abilityScores??(npc&&cls?getScaledAbilityScores(cls.baseStats,cls.primaryAbility,npc.level):
    b.wild&&id==="player"?MONSTER_REGISTRY[b.wild.form].abilityScores:hero);
  return {monster,ally,npc,cls,scores,label:def?.name??npc?.name??(id==="player"?hero.name:id)};
}

// Web, Entangle and Giant Spider webbing require a Strength check, not a
// save or an Athletics check. Each restraint has its own DC and release.
export function strengthEscape(b:Battle,hero:Character,r:Engine,id:string,cause:string,dc:number,release:()=>void){
  const pc=id==="player",legacy=b.rules.edition==="2014";
  const a=pc?b.frame:[...b.frame.enemies,...b.frame.party].find(x=>x.id===id);
  if(!a||!("currentHp" in a?a.currentHp:b.frame.hp))return false;
  if(pc&&(b.frame.action||b.slots||slowLimit(b,"Action")))return false;
  const ids=active(pc?defenses(b,hero):a.conditions);
  if(cannotAct(ids)||ids.has("surprised"))return false;
  const {scores,label,ally}=restraintStats(b,hero,id);
  const levels=pc?resolveCharacter(hero).levels:undefined;
  const fighter=legacy?(hero.classFeatures as ClassFeatures|null)?.subclasses?.fighter:undefined;
  const champion=levels&&levels.fighter>=7&&/champion/i.test(fighter??hero.subclass??"");
  const half=levels&&(levels.bard>=2||champion)?(champion?Math.ceil:Math.floor)(getProficiencyBonus(hero.level)/2):0;
  const penalty=legacy?revivalPenalty(a.conditions):0;
  const mod=getAbilityMod(scores.str??10)+half-penalty;
  const from="currentHp" in a?a:observer(b);
  const high=ids.has("rage")||legacy&&ids.has("foresight");
  const low=ids.has("poisoned")||visibleFear(b,from,hero.id)||ids.has("armor_penalty");
  if(pc)b.frame.action=true;
  const check="Strength to escape "+cause;
  const roll=r.roll(label+" · "+check+" DC "+dc+(penalty?" · Raise Dead −"+penalty:""),20,high===low?1:2,mod,high===low?"sum":high?"high":"low");
  let total=roll.total;
  if(levels&&levels.barbarian>=18&&total<(scores.str??10)){
    total=scores.str??10;
    r.events.push({kind:"effect",message:"Indomitable Might · "+total});
  }
  if(legacy&&pc&&total<dc&&roll.faces.includes(1)&&
    (getRacialTraits(hero.race??"")?.rerollOnes||getRacialTraits(hero.subrace??"")?.rerollOnes)){
    const faces=[...roll.faces];
    faces[faces.indexOf(1)]=r.roll("Halfling Lucky · reroll one 1",20).kept;
    total=Math.max(total,mod+(low&&!high?Math.min(...faces):Math.max(...faces)));
    r.events.push({kind:"effect",message:"Lucky · "+check+" · revised total "+total});
  }
  total=guidedTotal(b,r,hero.id,id,check,total,dc);
  if(ally&&total<dc)total+=inspiration(b,ally,r)(dc-total);
  if(total>=dc)release();
  r.events.push({kind:"effect",message:label+(total>=dc?" escapes ":" remains restrained by ")+cause});
  return true;
}

export function webEscapeOption(b:Battle):FeatureOption|undefined{
  if(webbed(b,"player"))return {id:"escape-spider-web",cost:"Action",label:"Burst spider webbing · DC 12 Strength",
    reason:cannotAct(active(b.frame.conditions))?"Incapacitated":undefined};
}

export function escapeSpider(b:Battle,hero:Character,r:Engine,id:string){
  return webbed(b,id)&&strengthEscape(b,hero,r,id,"spider webbing",12,()=>clearWeb(b,id));
}
