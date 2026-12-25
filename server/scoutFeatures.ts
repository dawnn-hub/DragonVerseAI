import {innHalflingLucky} from "./innHalflingLucky";
import {nearbySenses} from "./keenSenses";
import {sunlightSensitivity} from "./innSunlight";
import {guidedTotal} from "./guidance";
import type {Character,ClassFeatures} from "@shared/schema";
import {classLevels} from "@shared/rulesEngine/character";
import type {Battle,FeatureOption} from "@shared/rulesEngine/battle";
import {active,cannotAct,type createResolver} from "@shared/rulesEngine/resolution";
import {coverBetween} from "@shared/rulesEngine/cover";
import {untrainedArmor,calculateACWithBreakdown,getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {footprint} from "./zoneRestraints";
import {getHexNeighbors} from "@shared/combatAI";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {consumeBudget,spellBudget} from "@shared/rulesEngine/casting";
import {observer,sees,searchSense,visibleFear} from "./battleVision";

type Roller=ReturnType<typeof createResolver>;
const monster=(b:Battle,id:string)=>MONSTER_REGISTRY[b.monsters.find(m=>m.id===id)?.template??""];
const foes=(b:Battle)=>b.frame.enemies.filter(a=>a.currentHp>0&&!cannotAct(active(a.conditions)));
const terrain=(b:Battle)=>({dense_forest:"forest",cave:"underdark",dungeon:"underdark",plains:"grassland"} as Record<string,string>)[b.biome??""]??b.biome;
const legacy=(b:Battle)=>b.rules.edition==="2014";
function choices(hero:Character,key:string,count:number){
  const selected=(hero.classFeatures as ClassFeatures|null)?.selectedOptions;
  return Array.from({length:count},(_,i)=>selected?.[key+(i||"")]?.toLowerCase());
}
function familiar(hero:Character,b:Battle){
  const level=classLevels(hero).ranger;
  return !!terrain(b)&&legacy(b)&&level>=1&&choices(hero,"favoredTerrain",1+Number(level>=6)+Number(level>=10)).includes(terrain(b));
}
function skill(hero:Character,name:string,expert=false){
  const entry=(hero.skills as Record<string,{proficient?:boolean;expertise?:boolean}>)?.[name];
  return getProficiencyBonus(hero.level)*(entry?.expertise?2:entry?.proficient?expert?2:1:0);
}
function exposed(b:Battle){
  const player={...observer(b),conditions:b.frame.conditions.filter(c=>c.id!=="hidden")};
  return foes(b).some(a=>sees(b,a,player)&&coverBetween(b,a.position,b.position)!==5);
}
function nearSurface(b:Battle){
  const map=b.sight;
  return !!map&&getHexNeighbors(b.position.q,b.position.r).some(p=>["#","5"].includes(map.rows[p.r-map.r]?.[p.q-map.q]));
}

export function scoutOptions(hero:Character,b:Battle):FeatureOption[]{
  const {ranger=0,rogue=0}=classLevels(hero);
  const reason=b.effects?.hidden?"Already hidden":exposed(b)?"Break sight or find three-quarters cover":undefined;
  const options:FeatureOption[]=[{id:"scout:hide",label:"Hide",cost:"Action",reason}];
  if(rogue>=2||legacy(b)&&ranger>=14)
    options.push({id:"scout:quick",label:rogue>=2?"Cunning Action · Hide":"Vanish · Hide",cost:"Bonus",reason});
  if(!ranger||!legacy(b))return options;
  for(const enemy of b.frame.enemies){
    const m=monster(b,enemy.id);
    if(m&&enemy.currentHp&&sees(b,observer(b),enemy)&&!b.effects?.["studied:"+enemy.id])
      options.push({id:"scout:study:"+enemy.id,label:"Study "+m.name+" · "+m.type,cost:"Action"});
  }
  if(ranger>=3){
    const {max,used}=spellBudget(hero,b.rules.edition);
    for(const [tier,limit] of Object.entries(max))if(limit>(used[tier]??0)&&Number(tier)>0)
      options.push({id:"scout:sense:"+tier,label:"Primeval Awareness · slot "+tier,cost:"Action"});
  }
  if(ranger>=10)options.push({id:"scout:camouflage",cost:"Action",label:"Hide in Plain Sight · "+(b.effects?.camouflage??0)+"/10",
    reason:!nearSurface(b)?"Stand beside a tree or solid surface":(b.effects?.camouflage??0)>=10?"Camouflage ready":undefined});
  return options;
}

export function breakHiding(b:Battle){
  if(b.effects){delete b.effects.hidden;delete b.effects.camouflage;delete b.effects.camouflageRound;}
  b.frame.conditions=b.frame.conditions.filter(c=>c.id!=="hidden");
}

// Use a nearby keen sense when it can perceive the target. It may beat
// poor light or invisibility on a Perception check without granting sight.
function search(b:Battle,a:Battle["frame"]["enemies"][number],heroId?:string){
  const z=b.spellZone,m=monster(b,a.id);
  const web=z?.name==="web"&&z.rounds>0&&b.frame.focus?.spellName===z.name&&
    footprint(z,b.position)&&coverBetween(b,z.center,b.position)!=="total";
  const target={...observer(b),conditions:b.frame.conditions.filter(c=>c.id!=="hidden")};
  const sense=searchSense(b,a,target),ids=active(a.conditions);
  const visual=sense==="dim"||sense==="clear";
  const reasons:string[]=[];
  let keen:string|undefined;
  if(legacy(b)){
    const traits=m?.specialAbilities?.map(t=>t.name)??[];
    const hearing=traits.includes("Keen Hearing and Smell");
    const sight=traits.includes("Keen Sight and Smell");
    const smell=hearing||sight||traits.includes("Keen Smell");
    const nearby=nearbySenses(b,a,target,hearing);
    const nonvisual=smell?nearby.keen:undefined;
    if(sense==="unseen"&&!nearby.audible&&!nonvisual)return;
    keen=nonvisual??(visual&&sight?"Keen Sight":undefined);
    if(visual&&!nonvisual){
      if(web)reasons.push("Web");
      if(sense==="dim")reasons.push("dim light");
      if(sunlightSensitivity(b,m,a.position))reasons.push("Sunlight Sensitivity");
    }
    if(ids.has("poisoned"))reasons.push("poisoned");
    if(visibleFear(b,a,heroId))reasons.push("frightened");
  }else if(visual&&web)reasons.push("Web");
  const disadvantage=reasons.length>0,advantage=!!keen;
  const mode=disadvantage===advantage?"sum":advantage?"high":"low";
  const passive=(m?.senses.passivePerception??10)+(mode==="high"?5:mode==="low"?-5:0);
  if(keen)reasons.push(keen);
  return {mode,passive,label:reasons.map(reason=>" · "+reason).join("")} as const;
}

export function detectHidden(b:Battle,id:string,r:Roller){
  const dc=b.effects?.hidden;
  if(!dc)return true;
  const m=monster(b,id),a=foes(b).find(e=>e.id===id);
  if(!m||!a)return false;
  const attempt=search(b,a);
  if(!attempt){
    r.events.push({kind:"effect",message:m.name+" · Search failed · cannot perceive the adventurer"});
    return false;
  }
  const check=r.roll(m.name+" · Search"+attempt.label,20,attempt.mode==="sum"?1:2,
    m.skills?.perception??getAbilityMod(m.abilityScores.wis),attempt.mode);
  // A tied 2014 contest preserves the existing state of hiding.
  if(legacy(b)?check.total>dc:check.total>=dc){
    breakHiding(b);
    r.events.push({kind:"effect",message:m.name+" located the hidden adventurer"});
    return true;
  }
  return false;
}

export function scoutFeature(hero:Character,b:Battle,id:string,r:Roller){
  const effects=b.effects??={},log=(message:string)=>r.events.push({kind:"effect",message});
  if(id==="scout:camouflage"){
    effects.camouflage=effects.camouflageRound===b.round-1?(effects.camouflage??0)+1:1;
    effects.camouflageRound=b.round;
    log(effects.camouflage===10?"Camouflage ready · +10 to stationary Stealth":"Preparing camouflage · "+effects.camouflage+"/10 rounds");
    return;
  }
  if(id.startsWith("scout:study:")){
    const target=id.slice("scout:study:".length),m=monster(b,target),level=classLevels(hero).ranger;
    const favored=choices(hero,"favoredEnemy",1+Number(level>=6)+Number(level>=14)).includes(m.type);
    const name=["beast","plant","fey","giant","monstrosity"].includes(m.type)?"nature":
      ["undead","fiend","celestial"].includes(m.type)?"religion":"arcana";
    const expert=familiar(hero,b),fear=legacy(b)&&visibleFear(b,observer(b),hero.id);
    const dis=active(b.frame.conditions).has("poisoned")||fear;
    const dc=10+Math.ceil(m.challengeRating/2);
    const roll=r.roll("Recall · "+name+(favored?" · Favored Enemy":"")+(expert?" · Natural Explorer":"")+(fear?" · frightened":""),
      20,favored===dis?1:2,getAbilityMod(hero.int)+skill(hero,name,expert),favored===dis?"sum":favored?"high":"low",
      innHalflingLucky(b,"player",hero));
    effects["studied:"+target]=1;
    const list=(values:string[])=>values.join(", ")||"none";
    const total=guidedTotal(b,r,hero.id,"player","Recall · "+name,roll.total,dc);
    log(total<dc?"Recall failed":m.name+" · AC "+m.armorClass+" · resists "+list(m.damageResistances)+
      " · immune to "+list(m.damageImmunities)+" · vulnerable to "+list(m.damageVulnerabilities));
    return;
  }
  if(id.startsWith("scout:sense:")){
    const tier=Number(id.split(":")[2]);
    hero.spells=consumeBudget(hero,tier,b.rules.edition);
    effects.awareness=b.round+10*tier;
    const types=b.nearbyTypes??b.monsters.map(m=>MONSTER_REGISTRY[m.template].type);
    const sensed=[...new Set(types.filter(t=>["aberration","celestial","dragon","elemental","fey","fiend","undead"].includes(t)))];
    log("Primeval Awareness · mapped zone · "+tier+" min · "+(sensed.join(", ")||"no qualifying creatures"));
    return;
  }
  const ids=active(b.frame.conditions);
  const armor=b.wild?"":calculateACWithBreakdown(hero,b.rules.edition).armorName??"";
  const penalty=!b.wild&&!!untrainedArmor(hero,b.rules.edition);
  const dis=penalty||ids.has("poisoned")||visibleFear(b,observer(b),hero.id)||/padded|scale mail|half plate|ring mail|chain mail|splint|^plate/i.test(armor);
  const bonus=(effects.camouflage??0)>=10?10:0;
  const dc=Math.max(legacy(b)?1:15,...foes(b).map(a=>search(b,a,hero.id)?.passive??0));
  const result=r.roll("Hide · Stealth"+(penalty?" · untrained armor":""),20,dis?2:1,
    getAbilityMod(hero.dex)+skill(hero,"stealth")+bonus,dis?"low":"sum",innHalflingLucky(b,"player",hero));
  const total=guidedTotal(b,r,hero.id,"player","Stealth",result.total,dc);
  const score=" · Stealth "+total+(legacy(b)?"":" vs "+dc);
  if(total<dc){log("Detected"+score);return;}
  effects.hidden=total;
  b.frame.conditions.push({id:"hidden",name:"Hidden",duration:-1,source:hero.id});
  log("Hidden"+score);
}

export function afterScoutMovement(b:Battle){
  if(!b.effects)return;
  delete b.effects.camouflage;
  delete b.effects.camouflageRound;
  if(b.effects.hidden&&exposed(b))breakHiding(b);
}
