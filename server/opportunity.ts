import {isAttackTrigger,matchesAttack,attackTriggerText} from "@shared/rulesEngine/readyAttack";
import {fireFormHero} from "./fireForm";
import {projectile} from "@shared/rulesEngine/projectiles";
import {fireFormAlly} from "./actorTurns";
import {summonName,summonStrike} from "./summons";
import {mountWeapon,mountActor,mountedRedirect,mountId} from "./mounted";
import {mageShield} from "./counterspell";
import {canRelease} from "./readiedSpell";
import {inspiration} from "./divineFeatures";
import {wildBite} from "./primalFeatures";
import {breakHiding} from "./scoutFeatures";
import {SPELL_TO_BUFF_MAP} from "@shared/data/buffRegistry";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {weaponModifiers,weaponProfile} from "@shared/combatStats";
import {attackVision,heroAttackVision,observer,sees,threatens} from "./battleVision";
import {monsterDamage} from "./monsterDamage";
import {consumeHelp} from "./firstAid";
import {needsBothHands} from "./grapple";
import {coverBetween,requirePath} from "@shared/rulesEngine/cover";
import {hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {innParty} from "@shared/innParty";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {getScaledAbilityScores,NPC_CLASS_TEMPLATES} from "@shared/npcCompanions";
import {charmedBy,type Battle,type Frame} from "@shared/rulesEngine/battle";
import {active,cannotAct,damageType,type createResolver,type Part} from "@shared/rulesEngine/resolution";
import {meleeProfile,resolveStrike} from "@shared/rulesEngine/strike";
import type {Character} from "@shared/schema";

type Actor=Frame["party"][number];
type Engine=ReturnType<typeof createResolver>;

// End concentration as soon as its final effect is gone. Waiting until the
// next player turn would force unnecessary saves during the same interrupt.
export function expireFocus(b:Battle,source:string){
  const f=b.frame,id=f.focus&&SPELL_TO_BUFF_MAP[f.focus.spellName.toLowerCase()];
  if(id&&![f,...f.party,...f.enemies,...b.mountWards??[]].some(a=>a.conditions.some(c=>c.id===id&&c.source===source&&c.duration!==0)))
    delete f.focus;
}

// Called after the roll so an unseen attacker still benefits on the first hit.
// Spells without attack rolls reveal the caster without spending True Strike.
export function reveal(b:Battle,actor:Actor|Frame,source:string,attack=true){
  actor.conditions=actor.conditions.filter(c=>c.id!=="invisibility"&&(!attack||c.id!=="true_strike"));
  expireFocus(b,source);
}

// Recheck denials at the point of use, including when a pending prompt
// is resumed. They suppress a reaction without spending that reaction.
export function blockedReaction(b:Battle,ids:Set<string>){
  return cannotAct(ids)||ids.has("no_reactions")||ids.has("slow")||b.rules.edition==="2014"&&ids.has("surprised");
}

export function playerCanReact(b:Battle){
  const ids=active(b.frame.conditions);
  return b.frame.hp>0&&!b.reacted&&!blockedReaction(b,ids);
}

// 2014 Ready spends an action now and a reaction only at the trigger.
// Temporary denials or an exhausted reaction do not remove the action.
// Keep the preview's existing availability rule.
export function playerCanReady(b:Battle){
  if(b.rules.edition!=="2014")return playerCanReact(b);
  const ids=active(b.frame.conditions);
  return b.frame.hp>0&&!cannotAct(ids)&&!ids.has("surprised");
}

function canSeeAndReact(b:Battle,a:Actor,mover:Actor){
  if(!a.currentHp||charmedBy(b,a,mover.id)||b.spentReactions?.includes(a.id)||coverBetween(b,a.position,mover.position)==="total")return false;
  const ids=active(a.conditions);
  if(blockedReaction(b,ids))return false;
  return sees(b,a,mover);
}

function leaving(a:Actor,mover:Actor,next:Hex,reach:number){
  return hexDistance(a.position,mover.position)*5<=reach&&hexDistance(a.position,next)*5>reach;
}

export function monsterReaction(b:Battle,a:Actor,mover:Actor,next:Hex){
  if(!canSeeAndReact(b,a,mover))return;
  const m=MONSTER_REGISTRY[b.monsters.find(x=>x.id===a.id)!.template];
  return m.attacks.find(w=>w.range.type!=="ranged"&&w.damage!=="0"&&
    leaving(a,mover,next,w.reach??(w.range.type==="melee"?w.range.normal:5)));
}

// 2014 PHB p. 165. Offer this single-attack AC increase only if it
// changes the hit, using the same proficiency calculation as a strike.
export function duelistBonus(b:Battle,hero:Character,hit:{total:number;ac:number;critical:boolean}){
  if(b.rules.edition!=="2014"||b.wild||hit.critical||!playerCanReact(b))return;
  const sheet=resolveCharacter(hero),bonus=getProficiencyBonus(hero.level);
  if(!sheet.feats.has("defensive duelist")||sheet.hero.dex<13||hit.total>=hit.ac+bonus)return;
  const gear=sheet.hero.inventory as Character["inventory"];
  const wielded=[sheet.weapon,...(Array.isArray(gear)?gear:[]).filter(i=>
    i.equipped&&/off.?hand/i.test(i.equippedSlot??i.slot??"")&&!b.grip)];
  if(wielded.some(w=>w&&/finesse|rapier|dagger|shortsword|scimitar|whip|dart/.test(weaponProfile(w).tags)&&
    weaponModifiers(sheet.hero,w).attack.some(m=>m.name==="Proficiency"&&m.value===bonus)))return bonus;
}

export function reactionWeapon(b:Battle,hero:Character){
  if(b.wild)return {name:"Bite",reach:5,unarmed:false};
  return meleeProfile(b.grip&&needsBothHands(hero)?{...hero,equipment:{},inventory:[]}:hero);
}

export function rangedTrigger(b:Battle,hero:Character,reach:number){
  const {weapon,carried}=resolveCharacter(hero),profile=weaponProfile(weapon);
  if(!weapon||b.wild||b.grip||!profile.ranged||reach>profile.far||reach<5||reach%5)
    throw new RangeError("Choose a valid trigger distance for an equipped ranged weapon");
  if(b.rules.edition==="2014"&&!profile.thrown)
    projectile(Array.isArray(carried)?carried:[],weapon);
  return {name:weapon.name,reach};
}

export function onEntry(b:Battle,hero:Character,player:Actor,mover:Actor,prior:Hex,path:Hex[],target:string,r:Engine){
  const ready=b.ready;
  if(!ready)return false;
  if(ready.trigger==="afterMove"){
    if(b.rules.edition!=="2014"||!hexDistance(prior,mover.position))return false;
  }else if(ready.trigger||hexDistance(player.position,prior)*5<=ready.reach)return false;
  return offerReady(b,hero,player,mover,path,target,r);
}

// A single weapon attack can be the declared trigger even during Multiattack.
// Keep the remaining attacks on the battle rather than queuing a movement path.
export function afterAttack(b:Battle,hero:Character,player:Actor,r:Engine,priorHp?:number){
  if(readyAfterAttack(b,hero,player,r,priorHp)){
    const choice=b.opportunity;
    const attacker=b.frame.enemies.find(a=>a.id===choice?.mover);
    if(choice&&attacker&&sentinelEligible(b,hero,attacker,choice.target))
      choice.sentinelAlternative="Sentinel · "+reactionWeapon(b,hero).name;
    return true;
  }
  const seq=b.sequence;
  if(!seq||seq.target==="player")return false;
  const attacker=b.frame.enemies.find(a=>a.id===seq.actor);
  return !!attacker&&offerSentinel(b,hero,attacker,seq.target,r);
}

// PHB 2014 p.169 and Sage Advice Compendium p.10. Sentinel's third
// benefit follows the attack, hit or miss. It is never an opportunity
// attack, even though the same reaction dialog handles the choice.
function canRetaliate(b:Battle,hero:Character,a:Actor){
  if(b.rules.edition!=="2014"||!a.currentHp||!playerCanReact(b)||b.spentReactions?.includes("player")||
    b.initiative.combatants[b.initiative.currentIndex]?.id!==a.id||charmedBy(b,b.frame,a.id)||
    hexDistance(b.position,a.position)>1||coverBetween(b,b.position,a.position)==="total"||
    !resolveCharacter(hero).feats.has("sentinel"))return false;
  // Unlike opportunity attacks, Sentinel has no sight requirement.
  // Adjacent audible attacks can be located but still suffer unseen penalties.
  if(sees(b,observer(b),a))return true;
  const ids=active(a.conditions),own=active(b.frame.conditions);
  return !ids.has("hidden")&&!ids.has("silenced")&&!own.has("deafened")&&!own.has("silenced");
}
export function sentinelEligible(b:Battle,hero:Character,a:Actor,target:string){
  if(target==="player"||b.pending||!canRetaliate(b,hero,a))return false;
  if(target===mountId){
    if(!b.mount||mountedRedirect(b,hero))return false;
  }else{
    if(!b.frame.party.some(t=>t.id===target))return false;
    const recruit=innParty(hero.level).find(p=>"companion-"+p.id===target);
    if(recruit?.abilities.some(label=>label.toLowerCase()==="sentinel"))return false;
  }
  return true;
}
export function offerSentinel(b:Battle,hero:Character,a:Actor,target:string,r:Engine){
  if(b.opportunity||!sentinelEligible(b,hero,a,target))return false;
  const name=b.monsters.find(m=>m.id===a.id)!.name;
  const weapon=reactionWeapon(b,hero);
  b.opportunity={sentinel:true,afterAttack:true,mover:a.id,name,path:[],target,weapon:"Sentinel · "+weapon.name};
  b.phase="reaction";
  r.events.push({kind:"reaction",message:"Sentinel · "+name+" attacked another target · retaliate or pass"});
  return true;
}

function readyAfterAttack(b:Battle,hero:Character,player:Actor,r:Engine,priorHp?:number){
  const seq=b.sequence;
  if(b.rules.edition!=="2014"||!b.ready||!seq||b.pending||
    b.initiative.combatants[b.initiative.currentIndex].id!==seq.actor)return false;
  const attacker=b.frame.enemies.find(a=>a.id===seq.actor);
  if(!attacker?.currentHp)return false;
  if(b.ready.trigger==="allyHit"&&b.ready.spell==="cure wounds"){
    // The caster must perceive the triggering attack. Only the recipient
    // needs to be in touch range. A miss or a hit absorbed by temp HP
    // does not satisfy the declared loss-of-HP trigger.
    const ally=seq.target===mountId?mountActor(b,true):b.frame.party.find(a=>a.id===seq.target);
    if(!ally||priorHp===undefined||ally.currentHp>=priorHp||!canRelease(b,ally.id)||!sees(b,player,attacker))return false;
    const info=ally.id===mountId?b.mount!:b.initiative.combatants.find(a=>a.id===ally.id)!;
    const name=b.monsters.find(m=>m.id===attacker.id)!.name;
    b.opportunity={readied:true,healing:"allyHit",afterAttack:true,mover:attacker.id,name,path:[],target:ally.id,
      weapon:"Heal "+info.name+" · "+ally.currentHp+"/"+info.maxHp+" HP"};
    b.phase="reaction";
    r.events.push({kind:"reaction",message:info.name+" lost HP · release Cure Wounds or pass"});
    return true;
  }
  return isAttackTrigger(b.ready.trigger)&&matchesAttack(b.ready.trigger,seq.outcome)&&
    offerReady(b,hero,player,attacker,[],seq.target,r);
}

// Consume the event once, even if concentration broke or the spell made
// its caster invisible. Passing does not end Ready for a later caster.
export function afterCast(b:Battle,hero:Character,player:Actor,r:Engine){
  const ready=b.ready;
  if(!ready?.completedCast)return false;
  const {caster,spell,partyHp}=ready.completedCast;
  delete ready.completedCast;
  if(b.rules.edition!=="2014"||b.initiative.combatants[b.initiative.currentIndex]?.id!==caster)return false;
  const mage=b.frame.enemies.find(a=>a.id===caster);
  if((ready.trigger==="allySpell"||ready.trigger==="allySpellDown")&&ready.spell==="cure wounds"&&partyHp){
    // The player can choose any one affected recipient. Keep the old
    // lowest-HP, stable party order default for clients without a picker.
    const recipients=b.frame.party.filter(t=>partyHp[t.id]>t.currentHp&&
      (ready.trigger!=="allySpellDown"||t.currentHp===0)&&canRelease(b,t.id))
      .sort((a,b)=>a.currentHp-b.currentHp)
      .map(t=>{
        const {name,maxHp}=b.initiative.combatants.find(a=>a.id===t.id)!;
        return {id:t.id,name,hp:t.currentHp,maxHp};
      });
    const first=recipients[0];
    if(!first)return false;
    const name=b.monsters.find(m=>m.id===caster)?.name??"Caster";
    b.opportunity={readied:true,healing:ready.trigger,afterCast:spell,mover:caster,name,path:[],target:first.id,
      recipients,weapon:"Heal "+first.name+" · "+first.hp+"/"+first.maxHp+" HP"};
    b.phase="reaction";
    r.events.push({kind:"reaction",message:recipients.map(t=>t.name).join(", ")+" lost HP to "+spell+" · release Cure Wounds or pass"});
    return true;
  }
  return ready.trigger==="afterCast"&&!!mage?.currentHp&&offerReady(b,hero,player,mage,[],caster,r,spell);
}

function offerReady(b:Battle,hero:Character,player:Actor,mover:Actor,path:Hex[],target:string,r:Engine,afterCast?:string){
  const ready=b.ready;
  if(!ready||b.reacted||hexDistance(player.position,mover.position)*5>ready.reach||!canSeeAndReact(b,player,mover))return false;
  if(ready.spell&&!canRelease(b,mover.id))return false;
  let weapon;
  try{
    weapon=ready.spell?{name:ready.spell,reach:ready.reach}:ready.ranged?rangedTrigger(b,hero,ready.reach):reactionWeapon(b,hero);
  }catch(error){
    // Equipment can change between commands. An invalid readied shot
    // must never block the attacker's turn or refund the spent action.
    if(!ready.ranged||!(error instanceof RangeError))throw error;
    delete b.ready;
    r.events.push({kind:"effect",message:"Readied shot lost · "+error.message});
    return false;
  }
  if(!ready.spell&&(weapon.name!==ready.weapon||weapon.reach!==ready.reach))return false;
  const name=b.monsters.find(x=>x.id===mover.id)!.name;
  const attacked=isAttackTrigger(ready.trigger)?ready.trigger:undefined;
  b.opportunity={readied:true,...(ready.trigger==="afterMove"?{afterMove:true as const}:{}),...(afterCast?{afterCast}:{}),...(attacked?{afterAttack:true}:{}),
    ...(attacked&&attacked!=="afterAttack"?{attackTrigger:attacked}:{}),...(ready.ranged?{ranged:true}:{}),
    mover:mover.id,name,path,target,weapon:weapon.name};
  b.phase="reaction";
  r.events.push({kind:"reaction",message:name+(ready.trigger==="afterMove"?" moved within your chosen range":afterCast?" finished casting "+afterCast:attacked&&attacked!=="afterAttack"?" "+attackTriggerText[attacked]:attacked?" finished a weapon attack":" entered your reach")});
  return true;
}

export function offerStrike(b:Battle,hero:Character,player:Actor,mover:Actor,path:Hex[],target:string,r:Engine){
  if(b.reacted||!canSeeAndReact(b,player,mover))return false;
  const weapon=reactionWeapon(b,hero);
  if(!leaving(player,mover,path[0],weapon.reach))return false;
  const name=b.monsters.find(x=>x.id===mover.id)!.name;
  b.opportunity={mover:mover.id,name,path,target,weapon:weapon.name};
  b.phase="reaction";
  r.events.push({kind:"reaction",message:name+" is leaving your reach"});
  return true;
}

export function strikeLeavingEnemy(b:Battle,hero:Character,a:Actor,r:Engine,die:Parameters<typeof resolveStrike>[2]){
  const f=b.frame,def=b.monsters.find(x=>x.id===a.id)!;
  const player={...observer(b),currentHp:f.hp,temporaryHp:f.temp};
  const ranged=!!(b.opportunity?.readied&&b.opportunity.ranged&&b.ready?.ranged);
  const weapon=ranged?rangedTrigger(b,hero,b.ready!.reach):reactionWeapon(b,hero);
  const sentinel=b.opportunity?.sentinel;
  const expected=sentinel?"Sentinel · "+weapon.name:weapon.name;
  if(!playerCanReact(b)||(sentinel?!canRetaliate(b,hero,a):!canSeeAndReact(b,player,a))||
    hexDistance(player.position,a.position)*5>weapon.reach)
    throw new RangeError("Reaction or target unavailable");
  if(b.wild){
    if(b.reacted||b.opportunity?.weapon!==expected||!f.hp||!a.currentHp)throw new RangeError("Wild Shape reaction unavailable");
    const hit=wildBite(hero,b,a.id,r);
    b.reacted=true;
    if(b.opportunity?.readied)delete b.ready;
    return !!hit;
  }
  const attacker=b.grip&&needsBothHands(hero)?{...hero,equipment:{},inventory:[]}:hero;
  if(b.reacted||!f.hp||!a.currentHp||expected!==b.opportunity?.weapon)
    throw new RangeError("Reaction or weapon unavailable");
  // A different creature's turn has its own Sneak Attack allowance.
  const hit=resolveStrike(attacker,{battle:b.id,round:b.round,slot:0,...b.rules,
    playerCombatPosition:b.position,playerConditions:f.conditions,playerIsRaging:f.raging,
    allies:f.party.filter(x=>x.currentHp&&!cannotAct(active(x.conditions))).map(x=>x.position),
    hostiles:f.enemies.filter(e=>e.currentHp&&threatens(b,e,player)).map(e=>e.position),
    enemy:{...def,...a,specialResistances:[]}},die,false,!ranged,requirePath(b,b.position,a.position),monsterDamage(b,a),{...heroAttackVision(b,hero,observer(b),a),mageShield:resolver=>mageShield(b,hero,a,resolver),reckless:b.reckless==="active"});
  b.reacted=true;
  if(b.opportunity?.readied)delete b.ready;
  reveal(b,f,hero.id);breakHiding(b);
  a.currentHp=hit.hp;a.temporaryHp=hit.temporaryHp;
  r.events.push({kind:"reaction",message:(sentinel?"Sentinel retaliation":b.opportunity?.readied?"Readied attack":"Opportunity attack")+" · "+hero.name},...hit.events);
  if(hit.hit&&hit.melee)fireFormHero(b,hero,a,r);
  return hit.hit;
}

export function companionReactions(b:Battle,mover:Actor,next:Hex,player:Actor,r:Engine,hero:Character){
  const source=hero.id;
  for(const a of b.frame.party){
    if(!mover.currentHp||!canSeeAndReact(b,a,mover)||!leaving(a,mover,next,5))continue;
    if(b.summons?.ids.includes(a.id)){
      (b.spentReactions??=[]).push(a.id);
      r.events.push({kind:"reaction",message:summonName(b,a.id)+" · Opportunity attack"});
      summonStrike(b,hero,a,mover,r);
      continue;
    }
    const npc=innParty(b.levels[0]).find(n=>"companion-"+n.id===a.id)!;
    const cls=npc.class.toLowerCase(),def=b.monsters.find(x=>x.id===mover.id)!;
    let weapon=npc.attacks[cls==="cleric"||cls==="ranger"?1:0];
    if(cls==="wizard"){
      const t=NPC_CLASS_TEMPLATES[cls];
      const str=getAbilityMod(getScaledAbilityScores(t.baseStats,t.primaryAbility,npc.level).str);
      weapon={name:"Unarmed strike",damage:String(Math.max(0,1+str)),toHit:getProficiencyBonus(npc.level)+str};
    }
    (b.spentReactions??=[]).push(a.id);
    r.events.push({kind:"reaction",message:npc.name+" · Opportunity attack"});
    const attack=r.attack({...attackVision(b,a,mover),castShield:()=>mageShield(b,hero,mover,r),actor:npc.name,target:def.name,weapon:weapon.name,ac:def.ac,close:true,
      mods:[{name:"Attack",value:weapon.toHit}],advantages:consumeHelp(b,a.id,mover.id),inspire:inspiration(b,a,r),attacker:a.conditions,defender:mover.conditions});
    reveal(b,a,source);
    if(!attack.hit)continue;
    const type=damageType(weapon.name);
    const parts:Part[]=[{name:weapon.name,type,dice:weapon.damage}];
    if(cls==="rogue"&&attack.mode!=="low"&&(attack.mode==="high"||[player,...b.frame.party].some(x=>
      x.id!==a.id&&x.currentHp&&!cannotAct(active(x.conditions))&&hexDistance(x.position,mover.position)<=1)))
      parts.push({name:"Sneak Attack",type,dice:Math.ceil(npc.level/2)+"d6"});
    monsterDamage(b,mover)(r,parts,{critical:attack.critical});
    fireFormAlly(b,hero,a,mover,r);
  }
  // The mount owns its reaction. Resolve it last, before the
  // departing creature moves.
  if(!mover.currentHp)return;
  const a=mountActor(b);
  if(!a||!mountWeapon(b)||!leaving(a,mover,next,5)||!canSeeAndReact(b,a,mover))return;
  (b.spentReactions??=[]).push(a.id);
  r.events.push({kind:"reaction",message:b.mount!.name+" · Opportunity attack"});
  mountStrike(b,hero,a,mover,r);
}

export function mountStrike(b:Battle,hero:Character,a:Actor,mover:Actor,r:Engine,cover:0|2|5=0){
  const def=b.monsters.find(x=>x.id===mover.id)!,weapon=mountWeapon(b)!;
  const attack=r.attack({...attackVision(b,a,mover),castShield:()=>mageShield(b,hero,mover,r),
    actor:b.mount!.name,target:def.name,weapon:weapon.name,ac:def.ac,close:true,cover,
    mods:[{name:"Attack",value:weapon.toHit}],attacker:a.conditions,defender:mover.conditions,
    disadvantages:b.mount!.untrainedBarding?["untrained barding"]:[]});
  if(!attack.hit)return false;
  monsterDamage(b,mover)(r,[{name:weapon.name,type:weapon.type,dice:weapon.dice}],{critical:attack.critical});
  fireFormAlly(b,hero,a,mover,r);
  if(!weapon.proneDC||!mover.currentHp||active(mover.conditions).has("prone"))return true;
  const foe=MONSTER_REGISTRY[def.template];
  if(!foe.conditionImmunities.includes("prone")&&
    !r.save(def.name+" · Bite","str",foe.savingThrows?.str??getAbilityMod(foe.abilityScores.str),weapon.proneDC,mover.conditions)){
    mover.conditions.push({id:"prone",name:"Prone",source:a.id,duration:-1});
    r.events.push({kind:"effect",message:def.name+" knocked prone"});
  }
  return true;
}
