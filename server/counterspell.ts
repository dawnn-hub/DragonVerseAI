import {pruneEnemyFocus} from "./monsterDamage";
import {mountId} from "./mounted";
import {crossesForce} from "@shared/rulesEngine/cover";
import type {Character,ClassFeatures} from "@shared/schema";
import type {Battle,Frame} from "@shared/rulesEngine/battle";
import {active,cannotAct,type createResolver} from "@shared/rulesEngine/resolution";
import {classLevels} from "@shared/rulesEngine/classLevels";
import {spellSource,spellBudget,consumeBudget} from "@shared/rulesEngine/casting";
import {componentFailure} from "@shared/rulesEngine/components";
import {getSpellcastingInfo} from "@shared/spellcasting";
import {getAbilityMod,getProficiencyBonus,untrainedArmor} from "@shared/combatStats";
import {hexDistance} from "@shared/combatAI";
import {observer,sees,visibleFear} from "./battleVision";
import {blockedReaction,playerCanReact,reveal} from "./opportunity";
import {breakHiding} from "./scoutFeatures";
import {companionCounter,preferMissileShield} from "./companionReactions";
import {applyEnemySpell,escapeDestination,planEnemySpell,stillLegal} from "./enemySpells";

type Actor=Frame["enemies"][number];
type Engine=ReturnType<typeof createResolver>;
const mage=(b:Battle,a:Actor)=>b.monsters.some(m=>m.id===a.id&&m.template==="mage");
// The bonus-action casting restriction also applies to reaction spells
// during the Mage's own turn. It ends before the next creature acts.
const stepped=(b:Battle,a:Actor)=>b.effects?.["mage:"+a.id+":step"]===b.round&&
  b.initiative.combatants[b.initiative.currentIndex]?.id===a.id;
const within=(b:Battle,a:Actor,feet:number,origin=b.position)=>hexDistance(a.position,origin)*5<=feet&&!crossesForce(b,a.position,origin);
// Per-actor expenditure is part of the persisted battle. Counterspell and
// Fireball draw from the same three third-level slots.
const slot=(a:Actor,tier:number)=>"mage:"+a.id+":"+tier;
const remaining=(b:Battle,a:Actor,tier:number)=>[0,4,3,3,3,1][tier]-(b.effects?.[slot(a,tier)]??0);
// Inn policy: counter from the lowest legal slot first. Save higher
// slots for incoming spells of level 3 or greater when level 3 runs out.
function counterSlot(b:Battle,a:Actor,incoming:number){
  if(remaining(b,a,3)>0)return 3;
  if(incoming>=3)return [4,5].find(tier=>remaining(b,a,tier)>0);
}
function spend(b:Battle,a:Actor,tier:number){
  const key=slot(a,tier),effects=b.effects??={};
  effects[key]=(effects[key]??0)+1;
}

// Shield has verbal and somatic components and no sight requirement. The
// caller supplies the trigger: a blockable hit or a Magic Missile target.
export function mageShield(b:Battle,hero:Character,a:Actor,r:Engine,counterTier?:number){
  if(b.rules.edition!=="2014"||!mage(b,a)||!a.currentHp||stepped(b,a)||b.spentReactions?.includes(a.id))return false;
  const ids=active(a.conditions);
  if(blockedReaction(b,ids)||ids.has("silenced")||ids.has("shield"))return false;
  const tier=[1,2,3,4,5].find(t=>remaining(b,a,t)>0);
  if(!tier)return false;
  spend(b,a,tier);
  (b.spentReactions??=[]).push(a.id);
  const interrupted=guardReaction(b,hero,r,a,"Shield",tier,counterTier);
  reveal(b,a,hero.id,false);
  if(interrupted)return false;
  a.conditions.push({id:"shield",name:"Shield",duration:-1,source:a.id,spellLevel:tier});
  r.events.push({kind:"reaction",message:"Mage · Shield (level "+tier+") · until the Mage’s next turn"});
  return true;
}

export function expireMageShield(a:Actor){
  a.conditions=a.conditions.filter(c=>c.id!=="shield"||c.source!==a.id);
}

function interrupt(r:Engine,caster:string,tier:number,target:string,level:number,mod:number,low:boolean){
  let success=true;
  if(level>tier){
    success=r.roll(caster+" · Counterspell check DC "+(10+level),20,low?2:1,mod,low?"low":"sum").total>=10+level;
  }
  r.events.push({kind:"reaction",message:caster+" · Counterspell (level "+tier+") · "+target+(success?" interrupted":" continues")});
  return success;
}

// The player opts in for one cast. A bonus-action spell precludes this
// reaction on that same turn in the 2014 rules.
export function guardTiers(b:Battle,hero:Character){
  if(b.phase!=="player"||b.rules.edition!=="2014"||b.frame.casts?.bonusSpell||b.effects?.["arcane:metamagic"]===1)return [];
  for(const a of b.frame.enemies){
    if(!mage(b,a)||!a.currentHp||b.spentReactions?.includes(a.id))continue;
    const ids=active(a.conditions);
    if(blockedReaction(b,ids))continue;
    const counter=counterSlot(b,a,3)&&within(b,a,60)&&sees(b,a,observer(b));
    const shield=!ids.has("silenced")&&!ids.has("shield")&&[1,2,3,4,5].some(t=>remaining(b,a,t)>0);
    if(counter||shield){
      const tiers=choices(b,hero,a).tiers;
      if(tiers.length)return tiers;
    }
  }
  return [];
}

function counterModifier(hero:Character){
  const source=spellSource(hero,"counterspell",3,"2014")!;
  const ability=getSpellcastingInfo(source)?.spellcastingAbility??"INT";
  const levels=classLevels(hero),prof=getProficiencyBonus(hero.level);
  const sub=(hero.classFeatures as ClassFeatures|null)?.subclasses?.wizard??(hero.class.toLowerCase()==="wizard"?hero.subclass:"");
  const abjurer=levels.wizard>=10&&/^(school of )?abjuration$/i.test(sub??"");
  return getAbilityMod(hero[ability.toLowerCase() as "int"|"wis"|"cha"]??10)+
    (abjurer?prof:levels.bard>=2?Math.floor(prof/2):0);
}

// Guarding a player cast is an opt-in reaction, not a reserved slot. A
// companion may still respond if the player declined or failed the check.
function guardReaction(b:Battle,hero:Character,r:Engine,a:Actor,spell:string,tier:number,counterTier?:number){
  if(counterTier&&b.phase==="player"&&!b.frame.casts?.bonusSpell&&choices(b,hero,a).tiers.includes(counterTier)){
    hero.spells=consumeBudget(hero,counterTier,"2014");
    b.reacted=true;
    b.frame.casts={slotSpell:true,bonusSpell:false};
    reveal(b,b.frame,hero.id,false);
    breakHiding(b);
    if(counterTier>=tier){
      r.events.push({kind:"reaction",message:hero.name+" · Counterspell level "+counterTier+" stops the Mage’s "+spell});
      return true;
    }
    if(interrupt(r,hero.name,counterTier,spell,tier,counterModifier(hero),active(b.frame.conditions).has("poisoned")||visibleFear(b,observer(b),hero.id)))return true;
  }
  return companionCounter(b,hero,r,a,spell,tier);
}

// An Inn Mage carries one dagger, leaving a hand for Counterspell's
// somatic component. No verbal component is required, even in Silence.
function mageCounter(b:Battle,hero:Character,r:Engine,a:Actor,caster:ReturnType<typeof observer>,
  name:string,tier:number,counterTier?:number){
  if(b.rules.edition!=="2014"||!mage(b,a)||!a.currentHp||stepped(b,a)||b.spentReactions?.includes(a.id))return false;
  const counter=counterSlot(b,a,tier);
  if(!counter)return false;
  const ids=active(a.conditions);
  if(blockedReaction(b,ids)||!within(b,a,60,caster.position)||!sees(b,a,caster))return false;
  spend(b,a,counter);
  (b.spentReactions??=[]).push(a.id);
  const interrupted=guardReaction(b,hero,r,a,"Counterspell",counter,counterTier);
  reveal(b,a,hero.id,false);
  return !interrupted&&interrupt(r,"Mage",counter,name,tier,3,ids.has("poisoned")||visibleFear(b,a,hero.id));
}

export function enemyCounter(b:Battle,hero:Character,name:string,tier:number,r:Engine,counterTier?:number,caster=observer(b)){
  return b.frame.enemies.some(a=>mageCounter(b,hero,r,a,caster,name,tier,counterTier));
}

function choices(b:Battle,hero:Character,a:Actor){
  const tiers:number[]=[];
  if(!playerCanReact(b)||b.wild||b.frame.raging||untrainedArmor(hero,b.rules.edition))return {tiers};
  const {book,max,used,shieldTier}=spellBudget(hero,b.rules.edition);
  const shield=shieldTier&&!active(b.frame.conditions).has("silenced")&&!componentFailure(hero,b,"shield")?shieldTier:undefined;
  const ready=book.prepared?.length?book.prepared:book.known??[];
  const prepared=ready.some(s=>(typeof s==="string"?s:(s as {name?:string})?.name)?.trim().toLowerCase()==="counterspell");
  if(b.rules.edition==="2014"&&prepared&&within(b,a,60)&&sees(b,observer(b),a)&&
      !componentFailure(hero,b,"counterspell")&&spellSource(hero,"counterspell",3,"2014")){
    for(let i=3;i<=9;i++)if(max[i]>(used[i]??0))tiers.push(i);
  }
  return {tiers,shield};
}

function finishCast(b:Battle,hero:Character,a:Actor,p:NonNullable<Battle["counter"]>,r:Engine){
  const ally=p.target?b.frame.party.find(c=>c.id===p.target):undefined;
  const blocked=p.spell==="Magic Missile"&&p.target!==mountId&&(ally?preferMissileShield(b,ally):active(b.frame.conditions).has("shield"));
  // Eldric conserves slots against a cantrip unless a low-HP ally is at
  // risk. Shield and Uncanny Dodge remain available after a successful hit.
  const targetHP=p.target===mountId?b.mount?.hp:ally?.currentHp??b.frame.hp;
  const stopped=!blocked&&(p.tier>0||(targetHP??0)<=20)&&companionCounter(b,hero,r,a,p.spell,p.tier);
  if(stopped||p.spell!=="Fire Bolt")reveal(b,a,hero.id,false);
  if(!stopped)applyEnemySpell(b,hero,a,p.cube?{...p,center:p.cube}:p,r);
  if(p.spell==="Misty Step")afterStep(b,hero,a,r);
}

// One bonus-action attempt per encounter, only for an actual bind. The
// second-level slot and attempt are spent even when the step is countered.
export function escapeMage(b:Battle,hero:Character,a:Actor,map:Record<string,number>,r:Engine){
  if(b.rules.edition!=="2014"||!mage(b,a)||!a.currentHp||remaining(b,a,2)<=0)return false;
  const key="mage:"+a.id+":step",ids=active(a.conditions);
  if(b.effects?.[key]!==undefined||cannotAct(ids)||ids.has("slow")||ids.has("silenced")||
    ids.has("charmed")||ids.has("turned")||ids.has("surprised"))return false;
  const center=escapeDestination(b,a,map,hero.id);
  if(!center)return false;
  (b.effects??={})[key]=b.round;
  return declareCast(b,hero,a,{spell:"Misty Step",tier:2,center},r);
}

function afterStep(b:Battle,hero:Character,a:Actor,r:Engine){
  if(!a.currentHp||cannotAct(active(a.conditions)))return;
  // Only a one-action cantrip is legal here. Visibility and counter range
  // are evaluated anew at the final position, including a failed escape.
  const bolt=planEnemySpell(b,a,()=>false);
  if(bolt?.spell==="Fire Bolt")declareCast(b,hero,a,bolt,r);
}

export function enemyCast(b:Battle,hero:Character,a:Actor,r:Engine){
  if(!mage(b,a)||!a.currentHp)return false;
  const ids=active(a.conditions);
  if(cannotAct(ids)||ids.has("silenced")||ids.has("charmed"))return false;
  const plan=planEnemySpell(b,a,t=>remaining(b,a,t)>0);
  if(!plan)return false;
  return declareCast(b,hero,a,plan,r);
}

type Plan=NonNullable<ReturnType<typeof planEnemySpell>>;
const blast=(plan:Plan)=>["Fireball","Ice Storm","Cone of Cold"].includes(plan.spell);
function declareCast(b:Battle,hero:Character,a:Actor,plan:Plan,r:Engine){
  if(plan.spell==="Slow"||plan.spell==="Greater Invisibility")pruneEnemyFocus(a,r.events,true,b);
  if(plan.tier)spend(b,a,plan.tier);
  if(plan.spell==="Fireball")(b.effects??={})["mage:"+a.id+":fireball"]=1;
  if(plan.spell==="Ice Storm")(b.effects??={})["mage:"+a.id+":iceStorm"]=1;
  if(b.rules.edition==="2014"&&plan.spell!=="Misty Step"&&active(a.conditions).has("slow")&&
    r.roll("Slow · "+plan.spell+" delayed on 11+",20).total>=11){
    (b.slowCasts??={})[a.id]={...plan,round:b.round};
    reveal(b,a,hero.id,false);
    r.events.push({kind:"effect",message:"Slow · Mage must spend its next action to complete "+plan.spell});
    return true;
  }
  return promptCast(b,hero,a,plan,r);
}

// The slot was paid at the first action. Slow ending early doesn't
// retroactively remove the need to spend the next action. The Inn offers
// one interrupt window at completion using current visibility and range.
export function finishSlowedCast(b:Battle,hero:Character,a:Actor,r:Engine){
  const delayed=b.slowCasts?.[a.id];
  if(!delayed)return false;
  const {round,...plan}=delayed;
  delete b.slowCasts![a.id];
  if(!Object.keys(b.slowCasts!).length)delete b.slowCasts;
  const ids=active(a.conditions);
  if(round+1!==b.round||!mage(b,a)||!a.currentHp||cannotAct(ids)||ids.has("silenced")||
    ids.has("charmed")||ids.has("turned")||ids.has("surprised")||!stillLegal(b,a,plan)){
    r.events.push({kind:"effect",message:"Slow · Mage cannot complete "+plan.spell+" · spell wasted"});
    return true;
  }
  return promptCast(b,hero,a,plan,r);
}

function promptCast(b:Battle,hero:Character,a:Actor,plan:Plan,r:Engine){
  if(blast(plan))(b.effects??={})["mage:"+a.id+":lastBlast"]=b.round;
  const {tiers,shield}=choices(b,hero,a);
  const missile=plan.spell==="Magic Missile"&&!plan.target;
  const pending:NonNullable<Battle["counter"]>={caster:a.id,name:"Mage",...plan,tiers,shield:missile?shield:undefined};
  // The generic counter prompt describes centers as bursts. Slow instead
  // names its selected creatures and keeps its locked cube in a separate field.
  if(plan.spell==="Slow"&&plan.center&&plan.targets){
    pending.cube=plan.center;
    delete pending.center;
    const names=plan.targets.map(id=>b.initiative.combatants.find(t=>t.id===id)?.name??id);
    pending.targetName=names.join(", ")+" · 40 ft cube at "+plan.center.q+", "+plan.center.r;
  }
  r.events.push({kind:"effect",message:"Mage casts "+plan.spell+(plan.targetName?" at "+plan.targetName:"")+(plan.tier?" · level "+plan.tier:" · cantrip")});
  if((tiers.length||pending.shield)&&!(missile&&active(b.frame.conditions).has("shield"))){
    b.counter=pending;
    b.phase="reaction";
  }else finishCast(b,hero,a,pending,r);
  return true;
}

export function resolveCounter(b:Battle,hero:Character,tier:number|null,r:Engine,shield=false){
  const p=b.counter,a=b.frame.enemies.find(x=>x.id===p?.caster);
  if(!p||!a||b.phase!=="reaction"||!mage(b,a)||b.initiative.combatants[b.initiative.currentIndex]?.id!==a.id)
    throw new RangeError("No spell pending");
  const now=choices(b,hero,a);
  if(shield?(tier!==null||p.target||p.spell!=="Magic Missile"||!p.shield||p.shield!==now.shield):tier!==null&&(!p.tiers.includes(tier)||!now.tiers.includes(tier)))
    throw new RangeError("Spell reaction unavailable");
  delete b.counter;
  b.phase="others";
  if(shield||tier!==null){
    hero.spells=consumeBudget(hero,shield?p.shield!:tier!,b.rules.edition);
    b.reacted=true;
    // 2014 permits a reaction while casting on one's own turn. Inn AI
    // conserves this defense for protective spells at half health or less.
    // Check sight before the player's reaction ends ordinary Invisibility.
    const protect=tier!==null&&(p.spell==="Mage Armor"||p.spell==="Greater Invisibility")&&
      2*a.currentHp<=b.monsters.find(m=>m.id===a.id)!.maxHp&&
      mageCounter(b,hero,r,a,observer(b),"Counterspell",tier);
    reveal(b,b.frame,hero.id,false);
    breakHiding(b);
    if(protect){
      finishCast(b,hero,a,p,r);
      return;
    }
    if(shield){
      b.frame.conditions.push({id:"shield",name:"Shield",source:hero.id,duration:1,spellLevel:p.shield});
      reveal(b,a,hero.id,false);
      r.events.push({kind:"reaction",message:"Shield · level "+p.shield+" slot · all darts blocked"});
      return;
    }
    if(interrupt(r,hero.name,tier!,p.spell,p.tier,counterModifier(hero),active(b.frame.conditions).has("poisoned")||visibleFear(b,observer(b),hero.id))){
      reveal(b,a,hero.id,false);
      if(p.spell==="Misty Step")afterStep(b,hero,a,r);
      return;
    }
  }
  finishCast(b,hero,a,p,r);
}
