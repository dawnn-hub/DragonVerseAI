import type {Character,ClassFeatures} from "@shared/schema";
import type {Battle,Frame} from "@shared/rulesEngine/battle";
import {active,cannotAct,type createResolver} from "@shared/rulesEngine/resolution";
import {classLevels} from "@shared/rulesEngine/classLevels";
import {spellSource,spellBudget,consumeBudget} from "@shared/rulesEngine/casting";
import {componentFailure} from "@shared/rulesEngine/components";
import {getSpellcastingInfo} from "@shared/spellcasting";
import {getAbilityMod,getProficiencyBonus,untrainedArmor} from "@shared/combatStats";
import {hexDistance} from "@shared/combatAI";
import {observer,sees} from "./battleVision";
import {playerCanReact,reveal} from "./opportunity";
import {breakHiding} from "./scoutFeatures";
import {hurtHero} from "./actorTurns";

type Actor=Frame["enemies"][number];
type Engine=ReturnType<typeof createResolver>;
const mage=(b:Battle,a:Actor)=>b.monsters.some(m=>m.id===a.id&&m.template==="mage");
const within=(b:Battle,a:Actor,feet:number)=>hexDistance(a.position,b.position)*5<=feet;
// Per-actor expenditure is part of the persisted battle. The Mage reserves
// third-level slots for Counterspell and never spends them on missiles.
const slot=(a:Actor,tier:number)=>"mage:"+a.id+":"+tier;
const remaining=(b:Battle,a:Actor,tier:number)=>[0,4,3,3,3,1][tier]-(b.effects?.[slot(a,tier)]??0);
function spend(b:Battle,a:Actor,tier:number){
  const key=slot(a,tier),effects=b.effects??={};
  effects[key]=(effects[key]??0)+1;
}

function interrupt(r:Engine,caster:string,tier:number,target:string,level:number,mod:number,ids:Set<string>){
  let success=true;
  if(level>tier){
    const low=ids.has("poisoned")||ids.has("frightened");
    success=r.roll(caster+" · Counterspell check DC "+(10+level),20,low?2:1,mod,low?"low":"sum").total>=10+level;
  }
  r.events.push({kind:"reaction",message:caster+" · Counterspell (level "+tier+") · "+target+(success?" interrupted":" continues")});
  return success;
}

// The player opts in for one cast. A bonus-action spell precludes this
// reaction on that same turn in the 2014 rules.
export function guardTiers(b:Battle,hero:Character){
  if(b.phase!=="player"||b.rules.edition!=="2014"||b.frame.casts?.bonusSpell)return [];
  const a=b.frame.enemies.find(a=>mage(b,a)&&a.currentHp&&!b.spentReactions?.includes(a.id)&&
    remaining(b,a,3)>0&&within(b,a,60)&&sees(b,a,observer(b)));
  return a?choices(b,hero,a).tiers:[];
}

export function enemyCounter(b:Battle,hero:Character,name:string,tier:number,r:Engine,counterTier?:number){
  if(b.rules.edition!=="2014")return false;
  for(const a of b.frame.enemies){
    if(!mage(b,a)||!a.currentHp||b.spentReactions?.includes(a.id)||remaining(b,a,3)<=0)continue;
    const ids=active(a.conditions);
    if(cannotAct(ids)||ids.has("no_reactions")||ids.has("slow")||ids.has("surprised")||
      !within(b,a,60)||!sees(b,a,observer(b)))continue;
    spend(b,a,3);
    (b.spentReactions??=[]).push(a.id);
    reveal(b,a,hero.id,false);
    if(counterTier&&!b.frame.casts?.bonusSpell&&choices(b,hero,a).tiers.includes(counterTier)){
      hero.spells=consumeBudget(hero,counterTier,"2014");
      b.reacted=true;
      b.frame.casts={slotSpell:true,bonusSpell:false};
      reveal(b,b.frame,hero.id,false);
      breakHiding(b);
      r.events.push({kind:"reaction",message:hero.name+" · Counterspell level "+counterTier+" stops the Mage’s Counterspell"});
      continue;
    }
    if(interrupt(r,"Mage",3,name,tier,3,ids))return true;
  }
  return false;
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

function missiles(b:Battle,hero:Character,tier:number,r:Engine){
  if(active(b.frame.conditions).has("shield")){
    r.events.push({kind:"effect",message:"Shield blocks all Magic Missiles"});
    return;
  }
  const damage=r.roll("Magic Missile · force per dart",4,1,1).total;
  for(let i=1;i<=tier+2;i++){
    hurtHero(b,hero,{attacker:"Mage",attack:"Magic Missile · dart "+i,ac:0,total:0,critical:false,
      shield:null,dodge:false,dice:String(damage),damageType:"force"},false,r);
  }
}

export function enemyCast(b:Battle,hero:Character,a:Actor,r:Engine){
  if(b.effects?.hidden||!mage(b,a)||!a.currentHp||!b.frame.hp||!within(b,a,120)||!sees(b,a,observer(b)))return false;
  const ids=active(a.conditions);
  if(cannotAct(ids)||ids.has("silenced")||ids.has("charmed"))return false;
  const tier=(b.round===2?[4,1,2]:[1,2,4]).find(t=>remaining(b,a,t)>0);
  if(!tier)return false;
  spend(b,a,tier);
  const options=choices(b,hero,a);
  reveal(b,a,hero.id,false);
  r.events.push({kind:"effect",message:"Mage casts Magic Missile · level "+tier});
  if((options.tiers.length||options.shield)&&!active(b.frame.conditions).has("shield")){
    b.counter={caster:a.id,name:"Mage",spell:"Magic Missile",tier,...options};
    b.phase="reaction";
  }else missiles(b,hero,tier,r);
  return true;
}

export function resolveCounter(b:Battle,hero:Character,tier:number|null,r:Engine,shield=false){
  const p=b.counter,a=b.frame.enemies.find(x=>x.id===p?.caster);
  if(!p||!a||b.phase!=="reaction"||!mage(b,a)||b.initiative.combatants[b.initiative.currentIndex]?.id!==a.id)
    throw new RangeError("No spell pending");
  const now=choices(b,hero,a);
  if(shield?(tier!==null||!p.shield||p.shield!==now.shield):tier!==null&&(!p.tiers.includes(tier)||!now.tiers.includes(tier)))
    throw new RangeError("Spell reaction unavailable");
  delete b.counter;
  b.phase="others";
  if(shield||tier!==null){
    hero.spells=consumeBudget(hero,shield?p.shield!:tier!,b.rules.edition);
    b.reacted=true;
    reveal(b,b.frame,hero.id,false);
    breakHiding(b);
    if(shield){
      b.frame.conditions.push({id:"shield",name:"Shield",source:hero.id,duration:1});
      r.events.push({kind:"reaction",message:"Shield · level "+p.shield+" slot · all darts blocked"});
      return;
    }
    const source=spellSource(hero,"counterspell",3,"2014")!;
    const ability=getSpellcastingInfo(source)?.spellcastingAbility??"INT";
    const levels=classLevels(hero),prof=getProficiencyBonus(hero.level);
    const sub=(hero.classFeatures as ClassFeatures|null)?.subclasses?.wizard??hero.subclass;
    const abjurer=levels.wizard>=10&&/^(school of )?abjuration$/i.test(sub??"");
    const mod=getAbilityMod(hero[ability.toLowerCase() as "int"|"wis"|"cha"]??10)+
      (abjurer?prof:levels.bard>=2?Math.floor(prof/2):0);
    if(interrupt(r,hero.name,tier!,p.spell,p.tier,mod,active(b.frame.conditions)))return;
  }
  missiles(b,hero,p.tier,r);
}
