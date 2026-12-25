import {hexDistance} from "@shared/combatAI";
import {getAbilityMod,getProficiencyBonus,martialArtsDie,untrainedArmor} from "@shared/combatStats";
import {charmedBy,type Battle,type PendingHit} from "@shared/rulesEngine/battle";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {coverBetween} from "@shared/rulesEngine/cover";
import {active,cannotAct,type createResolver,type Part} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {heroAttackVision,observer,sees,threatens} from "./battleVision";
import {mageShield} from "./counterspell";
import {blockedReaction,playerCanReact,reveal} from "./opportunity";
import {monsterDamage} from "./monsterDamage";
import {breakHiding} from "./scoutFeatures";

type Engine=ReturnType<typeof createResolver>;

// Only physical missiles from the Inn's ranged weapon attacks. A ranged
// spell or a boss's psychic blast never qualifies just because it has range.
const missiles:Record<string,number>={"Shortbow":6,"Longbow":8,"Light Crossbow":8,"Javelin":6,"Dagger":4};

function returnTarget(b:Battle,id:string|undefined,shooter:string|undefined){
  const actor=b.frame.enemies.find(e=>e.id===id&&e.currentHp>0);
  const monster=b.monsters.find(e=>e.id===id);
  if(!actor||!monster||charmedBy(b,b.frame,actor.id))return;
  const feet=hexDistance(b.position,actor.position)*5;
  const cover=coverBetween(b,b.position,actor.position);
  // The attacker is already known from the hit. Do not expose hidden
  // or unseen alternate targets by adding them to the player menu.
  if(feet>60||cover==="total"||id!==shooter&&!sees(b,observer(b),actor))return;
  return {actor,monster,feet,cover};
}

function availableReturns(b:Battle,hero:Character,p:PendingHit):NonNullable<PendingHit["returnTargets"]>{
  const sheet=resolveCharacter(hero),monk=sheet.levels.monk??0;
  if(b.rules.edition!=="2014"||monk<3||b.wild||!b.frame.hp||
    blockedReaction(b,active(b.frame.conditions))||!Object.hasOwn(missiles,p.attack)||
    monk<=(b.resources?.ki??0))return [];
  const def=b.monsters.find(e=>e.id===p.attackerId);
  if(!def||def.template==="ogre"&&p.attack==="Javelin")return [];
  const hands=Number(!!b.grip)+sheet.hero.inventory.filter(i=>
    /main.?hand|off.?hand/i.test(i.equippedSlot??i.slot??"")||i.category==="weapon"||i.category==="shield"||
    i.type==="weapon"||i.type==="shield"||!!i.damage||/\bshield\b/i.test(i.name)).length;
  if(hands>=2)return [];
  return b.frame.enemies.flatMap(enemy=>{
    const option=returnTarget(b,enemy.id,p.attackerId);
    return option?[{id:enemy.id,name:option.monster.name,feet:option.feet,position:{...enemy.position}}]:[];
  });
}

export function missileOptions(b:Battle,hero:Character,p:PendingHit):Pick<PendingHit,"deflect"|"returnMissile"|"returnTargets">{
  const monk=resolveCharacter(hero).levels.monk??0;
  if(b.rules.edition!=="2014"||monk<3||b.wild||!playerCanReact(b)||!Object.hasOwn(missiles,p.attack))return {};
  const returnTargets=availableReturns(b,hero,p);
  const alternate=returnTargets.some(candidate=>candidate.id!==p.attackerId);
  return {deflect:true,returnMissile:returnTargets.length>0,...(alternate?{returnTargets}:{})};
}

export function returnCaughtMissile(b:Battle,hero:Character,p:PendingHit,r:Engine,target?:string){
  const recipient=target??p.attackerId;
  // Older pending hits carry only a boolean and default to the attacker.
  const offered=p.returnTargets?.some(candidate=>candidate.id===recipient)??(recipient===p.attackerId);
  if(!b.reacted||!p.returnMissile||!offered||!availableReturns(b,hero,p).some(candidate=>candidate.id===recipient))
    throw new RangeError("Deflect Missiles choice unavailable");
  const selected=returnTarget(b,recipient,p.attackerId);
  if(!selected)throw new RangeError("Deflect Missiles choice unavailable");
  const {actor:t,monster:def,feet:distance,cover}=selected,pc=observer(b);
  const sheet=resolveCharacter(hero),dex=getAbilityMod(sheet.hero.dex);
  const res=b.resources??={wind:false,lay:0,rages:0};
  res.ki=(res.ki??0)+1;
  r.events.push({kind:"reaction",message:"Caught and returned "+p.attack+" missile → "+def.name+" · 1 ki"});
  // Sage Advice (2014), Deflect Missiles. Use the better legal die,
  // with the monk's own modifier instead of the shooter's bonuses.
  const art=martialArtsDie(hero,null),sides=Math.max(art,missiles[p.attack]);
  const str=getAbilityMod(sheet.hero.str);
  const strength=p.attack==="Javelin"&&(!art||str>dex)||p.attack==="Dagger"&&str>dex;
  const ability={name:strength?"STR":"DEX",value:strength?str:dex};
  const penalties:string[]=[];
  const sharp=sheet.feats.has("sharpshooter");
  if(distance>20&&!sharp)penalties.push("long range");
  if(!sheet.feats.has("crossbow expert")&&b.frame.enemies.some(e=>threatens(b,e,pc)))
    penalties.push("hostile within 5 ft");
  if(untrainedArmor(hero,"2014"))penalties.push("untrained armor");
  const name="Returned "+p.attack+" missile";
  const hit=r.attack({...heroAttackVision(b,hero,pc,t),parry:undefined,castShield:()=>mageShield(b,hero,t,r),
    actor:hero.name,target:def.name,weapon:name,ac:def.ac,cover:sharp?0:cover,close:distance<=5,
    attacker:b.frame.conditions,defender:t.conditions,disadvantages:penalties,criticalAt:sheet.criticalAt,
    mods:[ability,{name:"Proficiency",value:getProficiencyBonus(hero.level)},{name:"Equipment",value:sheet.stats.rangedAttackBonus}]});
  reveal(b,b.frame,hero.id);breakHiding(b);
  if(!hit.hit)return;
  const parts:Part[]=[{name,dice:"1d"+sides,type:p.damageType}];
  if(p.attack==="Dagger"&&sheet.sneakDice&&hit.mode!=="low"&&(hit.mode==="high"||
    b.frame.party.some(a=>a.currentHp&&!cannotAct(active(a.conditions))&&hexDistance(a.position,t.position)<=1)))
    parts.push({name:"Sneak Attack",dice:sheet.sneakDice+"d6",type:p.damageType});
  monsterDamage(b,t)(r,parts,{critical:hit.critical,flat:[ability,{name:"Equipment",value:sheet.stats.rangedDamageBonus}]});
}

// Settle the confirmed hit first. A caught missile may open another
// decision inside the same spent reaction, before the attacker continues.
export function deflectMissile(b:Battle,hero:Character,p:PendingHit,r:Engine,returning:boolean,target?:string){
  const options=missileOptions(b,hero,p);
  const recipient=target??p.attackerId;
  const offered=p.returnTargets?.some(candidate=>candidate.id===recipient)??(recipient===p.attackerId);
  if(!p.deflect||!options.deflect||returning&&(!p.returnMissile||!offered||
    !options.returnMissile||!returnTarget(b,recipient,p.attackerId)))
    throw new RangeError("Deflect Missiles choice unavailable");
  const sheet=resolveCharacter(hero),monk=sheet.levels.monk??0;
  const dex=getAbilityMod(sheet.hero.dex);
  let reductionLeft:number|undefined;
  let incoming=0,remaining=0;
  b.reacted=true;
  return {
    reduce(amount:number){
      // The damage resolver visits each type separately. All types share
      // the one reduction rolled for this hit, in the attack's packet order.
      reductionLeft??=Math.max(0,r.roll("Deflect Missiles · DEX "+dex+" · monk "+monk,10,1,dex+monk).total);
      const used=Math.min(amount,reductionLeft);
      reductionLeft-=used;
      incoming+=amount;
      remaining+=amount-used;
      return amount-used;
    },
    finish(){
      if(reductionLeft===undefined)return;
      r.events.push({kind:"reaction",message:"Deflect Missiles · "+incoming+" → "+remaining+" damage"});
      if(remaining)return;
      if(returning){
        returnCaughtMissile(b,hero,p,r,target);
        return;
      }
      const returnTargets=availableReturns(b,hero,p);
      if(!returnTargets.length)return;
      b.pending={...p,shield:null,dodge:false,duelist:undefined,deflect:undefined,
        returnMissile:true,returnTargets,caughtMissile:true};
      b.phase="reaction";
      r.events.push({kind:"reaction",message:"Missile caught · choose whether to return it"});
    }
  };
}
