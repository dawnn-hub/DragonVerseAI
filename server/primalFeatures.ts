import {fireFormHero} from "./fireForm";
import {reducedMaximum} from "./drainLedger";
import {divineStrike} from "./divineStrike";
import type {Character} from "@shared/schema";
import {martialArtsDie,untrainedArmor,calculateSavingThrow,getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {hexDistance} from "@shared/combatAI";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import type {Battle,Command,FeatureOption} from "@shared/rulesEngine/battle";
import {getSpellByName} from "@shared/data/spellRegistry";
import {resolveCharacter,scoreNames} from "@shared/rulesEngine/character";
import {declareAttack} from "@shared/rulesEngine/abilities";
import {coverBetween,requirePath} from "@shared/rulesEngine/cover";
import {active,cannotAct,grapplePenalty,type Trace,type createResolver} from "@shared/rulesEngine/resolution";
import {meleeProfile} from "@shared/rulesEngine/strike";
import {heroAttackVision,observer} from "./battleVision";
import {monsterDamage} from "./monsterDamage";
import {reveal} from "./opportunity";
import {breakHiding} from "./scoutFeatures";

type Engine=ReturnType<typeof createResolver>;
type Form="wolf"|"dire_wolf";
export type WildForm={form:Form;hp:number;maxHp:number;speed:number;saves:Record<string,number>};
const stunSource="monk:stunning-strike";
const effect=(events:Trace,message:string)=>events.push({kind:"effect",message});
function moon(hero:Character){
  const data=hero.classFeatures as {subclasses?:{druid?:string}}|null;
  return /^(circle of the )?moon$/i.test(data?.subclasses?.druid??(hero.class.toLowerCase()==="druid"?hero.subclass??"":""));
}

function transform(hero:Character,b:Battle,form:Form,r:Engine){
  const sheet=resolveCharacter(hero),level=sheet.levels.druid,beast=MONSTER_REGISTRY[form];
  const saves:Record<string,number>={};
  // Retain save proficiency, substituting the beast's physical ability scores.
  for(const key of ["str","dex","con"] as const){
    // Gear melds into this form. Keep class proficiencies but not ring bonuses.
    const gear=sheet.stats.savingThrowBonus+(sheet.stats.savingThrowBonuses[scoreNames[key]]??0);
    saves[key]=calculateSavingThrow(sheet.hero,key)-gear-getAbilityMod(sheet.hero[key])+getAbilityMod(beast.abilityScores[key]);
  }
  delete b.ready; // A readied weapon is no longer available in this body.
  b.wild={form,hp:b.frame.hp,maxHp:b.maxHp,speed:b.speed??30,saves};
  b.frame.hp=b.maxHp=reducedMaximum(beast.hitPoints,b.drain?.player);
  b.speed=beast.speed.walk;
  if(level<20){
    const resources=b.resources??={wind:false,lay:0,rages:0};
    const features=resources.features??={};
    features.wildShape=(features.wildShape??0)+1;
  }
  effect(r.events,"Wild Shape · "+beast.name+" · "+b.maxHp+" HP, AC "+beast.armorClass+", "+b.speed+" ft speed");
}

export function wildAC(b:Battle){return b.wild?MONSTER_REGISTRY[b.wild.form].armorClass:undefined}
export function wildSave(b:Battle,key:string){return b.wild?.saves[key]}
export function primalCleanup(b:Battle,events:Trace){
  if(!b.wild)return;
  b.frame.hp=b.wild.hp;
  b.maxHp=b.wild.maxHp;
  b.speed=b.wild.speed;
  delete b.ready;
  delete b.wild;
  effect(events,"Wild Shape ends · restored original form at "+b.frame.hp+" HP");
}

// Called after temp HP is consumed but before the ordinary zero-HP pipeline.
// Breaking the form restores the original pool first. Only the excess can
// trigger massive damage or spend a survival feature on the original body.
export function wildDamage(b:Battle,hpLoss:number,r:Engine){
  if(!b.wild||hpLoss<b.frame.hp)return hpLoss;
  const excess=hpLoss-b.frame.hp;
  primalCleanup(b,r.events);
  if(excess)effect(r.events,"Wild Shape · "+excess+" damage carries over");
  return excess;
}

// The Inn spell registry describes components but does not contain class lists.
// Only the implemented Druid spell subset can pass Beast Spells. Preparation,
// slot, range, action and target checks still run in the normal spell handler.
const beastSpells=new Set([
  "poison-spray","guidance","resistance","druidcraft","thunderclap","thorn-whip","produce-flame",
  "primal-savagery","shillelagh","thunderwave","cure-wounds","healing-word","faerie-fire","entangle",
  "detect-magic","hold-person","lesser-restoration","heat-metal","spike-growth","pass-without-trace",
  "moonbeam","dispel-magic","call-lightning","conjure-animals","ice-storm","blight","mass-cure-wounds"
]);
function canCastInForm(hero:Character,name:string){
  const druid=resolveCharacter(hero).levels.druid,spell=name&&getSpellByName(name);
  return druid>=18&&!!spell&&beastSpells.has(spell.id)&&(!spell.components?.m||druid>=20);
}

export function primalAllowed(b:Battle,hero:Character,c:Command){
  if(b.wild){
    if(c.kind==="strike"||c.kind==="drink"||c.kind==="grapple"||c.kind==="step"||
      (c.kind==="cast"&&!canCastInForm(hero,c.spell))||(c.kind==="completeCast"&&b.delayedCast&&!canCastInForm(hero,b.delayedCast.command.spell))||(c.kind==="react"&&c.choice==="shield")||
      (c.kind==="feature"&&/^(arcane:(armor|tome|arcanum)|divine:channelDivinity|scout:camouflage)/.test(c.id)))
      throw new RangeError("Revert Wild Shape before using this action");
  }
  // Stunning Strike is an immediate follow-up, not a banked entitlement.
  if(c.kind!=="smite"&&!(c.kind==="feature"&&c.id==="primal:stun"))delete b.stunTarget;
}

export function primalAfterStrike(b:Battle,hero:Character,targetId:string,hit:boolean){
  delete b.stunTarget;
  if(!hit||b.wild||b.phase!=="player"||b.rules.edition!=="2014"||!(resolveCharacter(hero).levels.monk>=5))return;
  const target=b.frame.enemies.find(a=>a.id===targetId&&a.currentHp>0);
  const profile=meleeProfile(hero);
  if(!target||hexDistance(b.position,target.position)*5>profile.reach)return;
  if(profile.unarmed&&resolveCharacter(hero).weapon)return; // Ranged weapon at point blank.
  b.stunTarget=targetId;
}

export function primalEndTurn(b:Battle){
  delete b.stunTarget;
  if(b.effects)delete b.effects.flurry;
  for(const enemy of b.frame.enemies){
    enemy.conditions=enemy.conditions.filter(c=>!(c.source===stunSource&&c.id==="stunned"&&c.duration===1));
  }
}

export function primalOptions(hero:Character,b:Battle):FeatureOption[]{
  const options:FeatureOption[]=[];
  const add=(id:string,label:string,cost:FeatureOption["cost"],reason?:string)=>options.push({id:"primal:"+id,label,cost,reason});
  const {monk,druid}=resolveCharacter(hero).levels,f=b.frame;
  if(druid>=18)add("timeless","Timeless Body · age 1 year per 10 years","Free","Passive · no action required");
  if(b.rules.edition!=="2014")return options;
  const forms=b.resources?.features?.wildShape??0,ki=monk-(b.resources?.ki??0);
  if(b.wild)add("revert","End Wild Shape","Bonus");
  else if(druid>=2){
    const reason=b.grip?"Release your grapple first":druid<20&&forms>=2?"Rest to recover Wild Shape":undefined;
    const cost=moon(hero)&&!f.bonus?"Bonus":"Action";
    const blocked=(form:Form)=>reason??(reducedMaximum(MONSTER_REGISTRY[form].hitPoints,b.drain?.player)===0?
      "Life Drain leaves this form with no HP":undefined);
    add("wolf","Wild Shape · Wolf",cost,blocked("wolf"));
    if(druid>=8||moon(hero))add("dire_wolf","Wild Shape · Dire Wolf",cost,blocked("dire_wolf"));
  }
  const pending=b.effects?.flurry;
  for(const target of f.enemies){
    if(!target.currentHp)continue;
    const name=b.monsters.find(m=>m.id===target.id)?.name;
    if(!name)continue;
    if(b.stunTarget===target.id&&monk>=5)
      add("stun","Stunning Strike · "+name,"Free",ki>0?undefined:"No ki remaining");
    if(hexDistance(b.position,target.position)>1||coverBetween(b,b.position,target.position)==="total")continue;
    const label=name+" ("+target.position.q+", "+target.position.r+")";
    if(b.wild)add("bite:"+target.id,"Bite · "+label,"Action");
    else if(monk>=2&&(pending||f.action&&b.slots>0)){
      add("flurry:"+target.id,(pending?"Second blow":"Flurry of Blows")+" · "+label,
        pending?"Free":"Bonus",pending||ki>0?undefined:"No ki remaining");
    }
  }
  return options;
}

function targetOf(b:Battle,id:string){
  const target=b.frame.enemies.find(a=>a.id===id&&a.currentHp>0);
  const def=b.monsters.find(m=>m.id===id);
  if(!target||!def)throw new RangeError("Target unavailable");
  return {target,def,monster:MONSTER_REGISTRY[def.template]};
}

function strike(hero:Character,b:Battle,id:string,r:Engine,bite:boolean){
  const {def,target,monster}=targetOf(b,id);
  if(hexDistance(b.position,target.position)>1)throw new RangeError("Out of reach");
  const cover=requirePath(b,b.position,target.position);
  const sheet=resolveCharacter(hero),{monk,druid}=sheet.levels;
  hero=sheet.hero;
  const form=b.wild?.form;
  const weapon=bite&&form?MONSTER_REGISTRY[form].attacks[0]:undefined;
  const art=bite?0:martialArtsDie(hero,null);
  const penalties=grapplePenalty(b.rules.edition,b.frame.conditions,id);
  const armor=!bite&&untrainedArmor(hero,b.rules.edition);
  if(armor)penalties.push("untrained armor · "+armor);
  const dex=art&&hero.dex>hero.str;
  const modifier=getAbilityMod(dex?hero.dex:hero.str);
  const pack=b.frame.party.some(a=>a.currentHp&&!cannotAct(active(a.conditions))&&hexDistance(a.position,target.position)<=1);
  const name=weapon?.name??"Flurry of Blows";
  const hit=r.attack({...heroAttackVision(b,hero,observer(b),target,true),actor:hero.name,weapon:name,target:def.name,
    ac:def.ac,cover,close:true,attacker:b.frame.conditions,defender:target.conditions,
    advantages:bite&&pack?["Pack Tactics"]:[],
    disadvantages:penalties,
    mods:weapon?[{name:"Beast",value:weapon.toHit}]:[
      {name:dex?"DEX":"STR",value:modifier},{name:"Proficiency",value:getProficiencyBonus(hero.level)},
      {name:"Equipment",value:sheet.stats.meleeAttackBonus}
    ]});
  declareAttack(b,r.events,id);
  reveal(b,b.frame,hero.id);
  breakHiding(b);
  if(!hit.hit)return;
  const dice=weapon?.damage??(art?"1d"+art:"1");
  const magic=bite?moon(hero)&&druid>=6:monk>=6;
  const flat=weapon?[]:[{name:dex?"DEX":"STR",value:modifier},{name:"Equipment",value:sheet.stats.meleeDamageBonus}];
  monsterDamage(b,target)(r,divineStrike(hero,b,[{name,dice,type:weapon?.damageType??"bludgeoning",magic}]),{critical:hit.critical,flat});
  fireFormHero(b,hero,target,r);
  if(!target.currentHp)return true;
  if(monk>=5&&b.phase==="player")b.stunTarget=id;
  if(bite&&!active(target.conditions).has("prone")&&!monster.conditionImmunities.includes("prone")&&
     !r.save(def.name,"str",monster.savingThrows?.str??getAbilityMod(monster.abilityScores.str),form==="wolf"?11:13,target.conditions)){
    target.conditions.push({id:"prone",name:"Prone",source:"Bite",duration:-1});
    effect(r.events,def.name+" is knocked prone");
  }
  return true;
}

export function wildBite(hero:Character,b:Battle,id:string,r:Engine){
  if(!b.wild)throw new RangeError("Wild Shape required");
  return strike(hero,b,id,r,true);
}

function spendKi(hero:Character,b:Battle){
  const res=b.resources??={wind:false,rages:0,lay:0};
  if(!(resolveCharacter(hero).levels.monk>(res.ki??0)))throw new RangeError("No ki remaining");
  res.ki=(res.ki??0)+1;
}

export function primalFeature(hero:Character,b:Battle,id:string,r:Engine){
  const key=id.slice("primal:".length);
  if(key==="wolf"||key==="dire_wolf")return transform(hero,b,key,r);
  if(key==="revert")return primalCleanup(b,r.events);
  if(key.startsWith("bite:"))return wildBite(hero,b,key.slice(5),r);
  if(key.startsWith("flurry:")){
    const effects=b.effects??={};
    if(effects.flurry)delete effects.flurry;
    else{
      spendKi(hero,b);
      effects.flurry=1;
    }
    strike(hero,b,key.slice(7),r,false);
    return;
  }
  if(key==="stun"&&b.stunTarget){
    const {target,def,monster}=targetOf(b,b.stunTarget);
    delete b.stunTarget;
    spendKi(hero,b);
    if(monster.conditionImmunities.includes("stunned")){
      effect(r.events,def.name+" is immune to Stunning Strike");
      return;
    }
    const dc=8+getProficiencyBonus(hero.level)+getAbilityMod(resolveCharacter(hero).hero.wis);
    if(!r.save(def.name,"con",monster.savingThrows?.con??getAbilityMod(monster.abilityScores.con),dc,target.conditions)){
      // Conditions tick on the player's next turn start. End-turn cleanup
      // removes only our own one-turn remainder, preserving unrelated stuns.
      target.conditions=target.conditions.filter(c=>c.source!==stunSource);
      target.conditions.push({id:"stunned",name:"Stunning Strike",duration:2,source:stunSource});
      effect(r.events,def.name+" stunned until the end of your next turn");
    }
    return;
  }
  throw new RangeError("Unknown primal feature");
}
