import {hexDistance} from "@shared/combatAI";
import {getAbilityMod,getProficiencyBonus,untrainedArmor} from "@shared/combatStats";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {getSpellcastingInfo} from "@shared/spellcasting";
import {getRacialInnateSpells,type Character} from "@shared/schema";
import {charmedBy,type Battle,type PendingHit} from "@shared/rulesEngine/battle";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {consumeBudget,nextCast,spellBudget,spellSource} from "@shared/rulesEngine/casting";
import {componentFailure} from "@shared/rulesEngine/components";
import {coverBetween} from "@shared/rulesEngine/cover";
import type {createResolver} from "@shared/rulesEngine/resolution";
import {observer,sees} from "./battleVision";
import {playerCanReact,reveal} from "./opportunity";
import {breakHiding} from "./scoutFeatures";
import {enemyCounter} from "./counterspell";
import {monsterDamage} from "./monsterDamage";

const spell="hellish rebuke";
function options(b:Battle,hero:Character,p:PendingHit){
  if(!p.attackerId||charmedBy(b,b.frame,p.attackerId)||b.rules.edition!=="2014"||!playerCanReact(b)||b.wild||b.frame.raging)return;
  const {book,max,used}=spellBudget(hero,"2014");
  const list=book.prepared?.length?book.prepared:book.known??[];
  const innate=!b.resources?.features?.infernalLegacy&&
    getRacialInnateSpells(hero.race??"",hero.level).some(x=>x.slug==="hellish-rebuke")&&
    (!b.walk||!!nextCast("2014",b.frame.casts,false,2));
  const learned=list.some(x=>(typeof x==="string"?x:(x as {name?:string})?.name)?.trim().toLowerCase().replace(/[-_]/g," ")===spell);
  const source=learned?spellSource(hero,spell,1,"2014"):undefined;
  const a=b.frame.enemies.find(t=>t.id===p.attackerId);
  if((!source&&!innate)||!a?.currentHp||hexDistance(b.position,a.position)>12||!sees(b,observer(b),a)||
    untrainedArmor(hero,"2014")||componentFailure(hero,b,spell))return;
  const cover=coverBetween(b,b.position,a.position);
  if(cover==="total")return;
  const tiers=!source?[]:Array.from({length:9},(_,i)=>i+1).filter(i=>max[i]>(used[i]??0)&&(!b.walk||nextCast("2014",b.frame.casts,false,i)));
  if(tiers.length||innate)return {a,source,cover,tiers,innate};
}
export function offerRebuke(b:Battle,hero:Character,p:PendingHit){
  const o=options(b,hero,p);
  if(!o)return;
  b.pending={...p,shield:null,dodge:false,duelist:undefined,deflect:undefined,returnMissile:undefined,returnTargets:undefined,rebuke:o.tiers,innateRebuke:o.innate};
  b.phase="reaction";
}
export function rebuke(b:Battle,hero:Character,p:PendingHit,tier:number|undefined,r:ReturnType<typeof createResolver>,innate=false){
  const o=options(b,hero,p);
  if(!tier||!o||(innate?(!p.innateRebuke||!o.innate||tier!==2):(!p.rebuke?.includes(tier)||!o.tiers.includes(tier))))throw new RangeError("Hellish Rebuke unavailable");
  const {a,source,cover}=o;
  const m=MONSTER_REGISTRY[b.monsters.find(x=>x.id===a.id)!.template];
  const stat=innate?"CHA":getSpellcastingInfo(source!)?.spellcastingAbility??"CHA";
  const dc=8+getAbilityMod(hero[stat.toLowerCase() as "int"|"wis"|"cha"]??10)+getProficiencyBonus(hero.level)+resolveCharacter(hero).stats.spellSaveDCBonus;
  b.reacted=true;
  if(b.walk)b.frame.casts=nextCast("2014",b.frame.casts,false,tier)!;
  if(innate){
    const resources=b.resources??={wind:false,rages:0,lay:0};
    (resources.features??={}).infernalLegacy=1;
  }else hero.spells=consumeBudget(hero,tier,"2014");
  r.events.push({kind:"reaction",message:"Hellish Rebuke · level "+tier+(innate?" · Infernal Legacy":"")});
  const countered=enemyCounter(b,hero,spell,tier,r);
  reveal(b,b.frame,hero.id,false);
  breakHiding(b);
  if(countered)return;
  const half=r.save(m.name,"dex",m.savingThrows?.dex??getAbilityMod(m.abilityScores.dex),dc,a.conditions,cover);
  monsterDamage(b,a)(r,[{name:spell,type:"fire",dice:(tier+1)+"d10",magic:true}],{half});
}
