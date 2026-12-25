import {isAttackTrigger} from "@shared/rulesEngine/readyAttack";
import {innHalflingLucky} from "./innHalflingLucky";
import {endHeroismPools,startHeroism} from "./innHeroism";
import {freeCompanionMovement} from "./innFreedom";
import {sunlightSensitivity} from "./innSunlight";
import {movementOccupancy, occupiedMovementCost, returnFromSharedHex} from "./innMovement";
import {protectAlly} from "./protection";
import {goblinShot} from "./goblinHide";
import {webHit,webbed} from "./spiderWeb";
import {spiderVenom} from "./spiderBite";
import {lifeDrain} from "./lifeDrain";
import {stampRevival} from "./revivalClock";
import {escapeSpider} from "./webEscape";
import {companionDouse} from "./douse";
import {burnStart,fireFormContact,fireFormStep,hasFireForm,ignite,pruneBurning} from "./fireForm";
import {wardLoss} from "./innDeathWardHit";
import {dualDefense} from "./twoWeapon";
import {wearsPeriapt} from "./innWoundClosure";
import {mobileDash,charmedBy,freedomMoving,playerMoveActor} from "@shared/rulesEngine/battle";
import {deflectMissile,missileOptions,returnCaughtMissile} from "./deflect";
import {summonProfile,summonTurn,cleanupSummons,tickSummons,summonSave} from "./summons";
import {partySave,aura,inspiration} from "./divineFeatures";
import {wildAC,wildDamage,wildSave,primalEndTurn} from "./primalFeatures";
import {afterScoutMovement,breakHiding,detectHidden} from "./scoutFeatures";
import {dangerSense} from "@shared/rulesEngine/abilities";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {bossTurn,currentPhase,expireBossEffects,legendaryHit} from "./innBossTurns";
import {stopFocus,wearsMetal} from "./battleSpells";
import {claws,endClaws} from "./ghoul";
import {approachesFear,attackVision,sees,threatens} from "./battleVision";
import {monsterDamage,regenerate,pruneEnemyFocus} from "./monsterDamage";
import {release,tryEscape,grabProneHero} from "./grapple";
import {offerRebuke,rebuke} from "./rebuke";
import {independentMountTurn} from "./independentMount";
import {mountedStep,mountedCheck,mountedStart,mountActor,mountId,mountedEnd,mountedHeal,mountedHit,mountedAC,mountedRedirect,mountedSave,mountedPush,mountedVenom} from "./mounted";
import {crossesForce,coverBetween,openWater,solidBarrier,waterHexes} from "@shared/rulesEngine/cover";
import {walkSpeed} from "./enemySpeed";
import {warCaster,cancelReadiedSpell,releaseSpell,healOnEntry} from "./readiedSpell";
import {finishSlowedCast,mageShield,expireMageShield,enemyCast,enemyCounter,counterAttackShield,escapeMage,resolveCounter} from "./counterspell";
import {companionDefense,expireCompanionShield} from "./companionReactions";
import {webSense} from "./zoneRestraints";
import {cleanupZone,escapeZone,spikeTerrain,spikeCost,zonePath,zoneStart,zoneEnd,zoneEnter} from "./spellZones";
import {componentFailure} from "@shared/rulesEngine/components";
import {duelistBonus,playerCanReact,expireFocus,reveal,onEntry,afterAttack,afterCast,offerSentinel,sentinelEligible,monsterReaction,companionReactions,offerStrike,strikeLeavingEnemy} from "./opportunity";
import {dead,defeated,dying,stabilize,consumeHelp} from "./firstAid";
import {rollDeathSave,createInitialDeathSaveState} from "@shared/combat";
import {calculateAC,calculateACWithBreakdown,untrainedArmor,calculateSavingThrow,getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {checkFlanking,getHexNeighbors,hexDistance} from "@shared/combatAI";
import {SPELL_TO_BUFF_MAP} from "@shared/data/buffRegistry";
import {innParty} from "@shared/innParty";
import {MONSTER_REGISTRY,type MonsterAttack} from "@shared/innMonsters";
import {getAttackCount,getScaledAbilityScores,NPC_CLASS_TEMPLATES} from "@shared/npcCompanions";
import {getRacialTraits,type Character} from "@shared/schema";
import {consumeSpellSlot,findLowestAvailableSlot,getSpellSlots} from "@shared/spellcasting";
import {consumeBudget,spellBudget,nextCast} from "@shared/rulesEngine/casting";
import {stillFighting,currentSpeed,dragCost,approach,reachable,route,key,type Battle,type Command,type Frame,type PendingHit} from "@shared/rulesEngine/battle";
import {active,cannotAct,createResolver,damageType,defaults,poisonSaveAdvantage,tick,type Die,type Part} from "@shared/rulesEngine/resolution";

type Actor=Frame["enemies"][number];
type Engine=ReturnType<typeof createResolver>;
type Terrain=Record<string,number>;
const distance=(a:Actor,b:Actor)=>hexDistance(a.position,b.position)*5;
const effect=(r:Engine,message:string)=>r.events.push({kind:"effect",message});
const tag=(id:string)=>({id,name:id,duration:1,source:"action"});
export function profile(b:Battle,a:Actor){
  const spirit=summonProfile(b,a);
  if(spirit)return spirit;
  const npc=innParty(b.levels[0]).find(p=>"companion-"+p.id===a.id)!;
  const lost=b.rules.edition==="2014"&&b.drain?.[a.id];
  return lost?{...npc,maxHp:Math.max(0,npc.maxHp-lost)}:npc;
}
const nameOf=(b:Battle,a:Actor)=>a.id===mountId?b.mount!.name:b.initiative.combatants.find(t=>t.id===a.id)!.name;
export function heroActor(b:Battle):Actor{
  return {id:"player",position:b.position,currentHp:b.frame.hp,temporaryHp:b.frame.temp,conditions:b.frame.conditions};
}
function partyTargets(b:Battle){
  const mount=mountActor(b);
  return [heroActor(b),...b.frame.party,...(mount?[mount]:[])];
}
// 2014 Unseen Attackers and Targets. A located invisible opponent
// still allows an attack with the normal vision modifiers. The Inn AI
// never guesses the exact hex of a hidden creature. Web Sense locates
// the adventurer, but does not give a spider sight for its Web attack.
function knownFoe(b:Battle,a:Actor,t:Actor,heroId:string){
  const player=t.id==="player";
  if(charmedBy(b,a,t.id)||player&&charmedBy(b,a,heroId))return false;
  const hidden=player&&!!b.effects?.hidden||b.rules.edition==="2014"&&active(t.conditions).has("hidden");
  return !hidden||player&&webSense(b,a.id);
}
export function deathSave(b:Battle,id:string,r:Engine,hero:Character){
  const saves=b.deathSaves??={};
  const entry=saves[id]??createInitialDeathSaveState();
  if(!dying(b,id))return false;
  if(id==="player"&&b.rules.edition==="2014"&&!b.wild&&wearsPeriapt(hero)){
    saves[id]={...createInitialDeathSaveState(),stable:true};
    effect(r,"Periapt of Wound Closure · "+hero.name+" is stable at 0 HP");
    return false;
  }
  const name=b.initiative.combatants.find(t=>t.id===id)!.name;
  const conditions=id==="player"?b.frame.conditions:b.frame.party.find(a=>a.id===id)!.conditions;
  const roll=r.deathRoll(name,conditions,innHalflingLucky(b,id,hero));
  let bonus=roll.bonus+aura(b,hero,id,r);
  if(id==="player"){
    const universal=resolveCharacter(hero).stats.savingThrowBonus;
    if(universal){
      bonus+=universal;
      effect(r,"Equipment · death save "+(universal>0?"+":"")+universal);
    }
  }
  const ally=b.frame.party.find(a=>a.id===id);
  // Natural 1 and 20 on death saves have their own outcomes regardless
  // of the adjusted total. Preserve optional dice for another save.
  if(roll.kept>1&&roll.kept<20){
    if(b.rules.edition==="2014")bonus+=r.resistance(conditions,10-roll.kept-bonus);
    if(ally)bonus+=inspiration(b,ally,r)(10-roll.kept-bonus);
  }
  const {newState,result}=rollDeathSave(entry,roll.kept,bonus);
  if(result==="revived"){
    delete saves[id];
    effect(r,name+" regains 1 HP and wakes up");
    return true;
  }
  if(newState.stable){newState.successes=0;newState.failures=0}
  saves[id]=newState;
  if(newState.dead)stampRevival(b,id);
  effect(r,name+(newState.dead?" died":newState.stable?" stabilized":
    " · "+newState.successes+" successes · "+newState.failures+" failures"));
  return false;
}
export function fall(b:Battle,id:string,excess:number,max:number,r:Engine,alreadyDown=false,critical=false){
  if(b.summons?.ids.includes(id))return;
  if(dead(b,id)||alreadyDown&&excess<=0)return;
  const saves=b.deathSaves??={};
  const conditions=id==="player"?b.frame.conditions:b.frame.party.find(a=>a.id===id)!.conditions;
  if(!active(conditions).has("prone"))conditions.push({id:"prone",name:"Prone",duration:-1,source:"fall"});
  if(alreadyDown){
    // A stabilized target starts a fresh series of death saves on damage.
    const prior=dying(b,id)&&saves[id]||createInitialDeathSaveState();
    const failures=prior.failures+(critical?2:1);
    saves[id]={...prior,stable:false,failures,dead:failures>=3||excess>=max};
    if(saves[id].dead)stampRevival(b,id);
    effect(r,b.initiative.combatants.find(t=>t.id===id)!.name+(saves[id].dead?" dies":" · "+failures+" failed death saves"));
    return;
  }
  saves[id]={...createInitialDeathSaveState(),dead:excess>=max};
  if(saves[id].dead)stampRevival(b,id);
  const name=b.initiative.combatants.find(t=>t.id===id)!.name;
  effect(r,name+(saves[id].dead?" died from massive damage":" falls unconscious"));
}
// A creature knocked out falls prone. Healing restores consciousness
// immediately but standing still costs half of its speed on its turn.
function stand(conditions:Actor["conditions"],name:string,r:Engine){
  const ids=active(conditions);
  if(!ids.has("prone")||ids.has("grappled")||ids.has("restrained")||cannotAct(ids))return false;
  for(let i=conditions.length-1;i>=0;i--)if(conditions[i].id==="prone")conditions.splice(i,1);
  effect(r,name+" stands · half movement spent");
  return true;
}
// Surprise in legacy encounters lasts through the affected combatant's
// first turn, independently of the player's duration clock.
function tickRound(b:Battle,list:Actor["conditions"]){
  return tick(list.filter(s=>s.id!=="surprised")).concat(
    b.rules.edition==="2014"?list.filter(s=>s.id==="surprised"&&s.duration!==0):[]);
}
// Losing the restriction on actions and reactions at the end of a turn
// does not erase who was surprised at the start of this first round.
// Capture before Feral Instinct or an earlier initiative entry clears it.
export function rememberAmbush(b:Battle,hero:Character){
  if(b.rules.edition!=="2014"||b.round!==1||b.ambushed||!b.monsters.some(m=>m.template==="bugbear"))return;
  b.ambushed=[heroActor(b),...b.frame.party].filter(t=>active(t.conditions).has("surprised")&&
    (t.id!=="player"||!resolveCharacter(hero).feats.has("alert"))).map(t=>t.id);
}
function endSurprise(a:Actor|Frame){
  a.conditions=a.conditions.filter(c=>c.id!=="surprised");
}

function loseDefenses(b:Battle,hero:Character,r:Engine){
  const f=b.frame,ids=active(f.conditions),disabled=!f.hp||cannotAct(ids);
  if(disabled||ids.has("restrained")||ids.has("grappled")||currentSpeed(b)===0)f.dodge=false;
  if(!disabled)return;
  if(f.focus){
    effect(r,"Concentration ended · incapacitated");
    stopFocus(b,hero.id);
  }
  if(f.raging&&(!f.hp||ids.has("unconscious")||
    b.rules.edition==="2024"&&!(resolveCharacter(hero).levels.barbarian>=15))){
    f.raging=false;f.rageTurns=0;
    effect(r,"Rage ended");
  }
}
function finishRageTurn(b:Battle,hero:Character,r:Engine){
  const f=b.frame,e=b.effects;
  if(f.raging&&!(resolveCharacter(hero).levels.barbarian>=15)){
    // In 2014 damage and attacks on another creature's turn also count.
    // The revised rule instead looks for an extension on this turn only.
    const maintain=b.rules.edition==="2014"?b.attacked||e?.rageAttack||e?.rageDamage:
      f.rageTurns===100||b.attacked||e?.rageExtend;
    if(!maintain){
      f.raging=false;f.rageTurns=0;
      effect(r,b.rules.edition==="2014"?"Rage ended · no hostile attack or damage":"Rage ended · not extended");
    }
  }
  if(e){delete e.rageAttack;delete e.rageDamage;delete e.rageExtend;}
}

export function defenses(b:Battle,hero:Character){
  const f=b.frame;
  const sheet=resolveCharacter(hero);
  const alert=b.rules.edition==="2024"||f.hp>0&&sheet.feats.has("alert");
  const conditions=alert?f.conditions.filter(c=>c.id!=="surprised"):f.conditions;
  return [...conditions,...(b.rules.edition==="2014"&&sheet.feats.has("alert")?[tag("alert")]:[]),
    ...(dualDefense(hero,b)?[tag("dual_wielder")]:[]),...(!b.wild&&untrainedArmor(hero,b.rules.edition)?[tag("armor_penalty")]:[]),
    ...(f.dodge&&currentSpeed(b)>0?[tag("dodge")]:[]),...(f.raging?[tag("rage")]:[])];
}
function pursuit(b:Battle,map:Terrain,a:Actor,t:Actor,speed:number,heroId:string){
  const ids=active(a.conditions);
  if(ids.has("grappled")||ids.has("restrained"))return [];
  const occupied=incorporeal(b,a)?[]:enemyObstacles(b,a);
  // approach plans through the target's own hex, then drops that last
  // step. A fear source may bar entry, but not a legal adjacent attack.
  return approach(a.position,t.position,map,occupied,ids.has("slow")&&!freedomMoving(b,a.id)?speed/2:speed,
    (from,to)=>crossesForce(b,from,to)||b.rules.edition==="2014"&&key(to)!==key(t.position)&&
      approachesFear(b,a,from,to,heroId)).steps;
}

// Seek the cheapest firing position before falling back to pursuit. Check
// actual movement one step at a time so moving to fire can still provoke.
function firingPath(b:Battle,map:Terrain,a:Actor,t:Actor,speed:number,range:number,heroId:string){
  const ids=active(a.conditions);
  if(ids.has("grappled")||ids.has("restrained"))return [];
  const occupied=enemyObstacles(b,a),phase=incorporeal(b,a);
  let exit:Actor["position"][]|undefined;
  if(range>5||phase){
    const transit=phase?new Set(occupied.map(key)):undefined;
    const enclosed=phase&&solidBarrier(b.sight,a.position);
    for(const cell of reachable(a.position,map,phase?[]:occupied,ids.has("slow")&&!freedomMoving(b,a.id)?speed/2:speed,
      (from,to)=>crossesForce(b,from,to)||b.rules.edition==="2014"&&approachesFear(b,a,from,to,heroId),transit)){
      if(phase&&solidBarrier(b.sight,cell.pos))continue;
      if(enclosed&&!exit)exit=cell.path;
      if(hexDistance(cell.pos,t.position)*5<=range&&coverBetween(b,cell.pos,t.position)!=="total")return cell.path;
    }
  }
  const advance=pursuit(b,map,a,t,speed,heroId);
  return advance.length?advance:exit??[];
}
function blocked(b:Battle,a:Actor,t:Actor){
  return coverBetween(b,a.position,t.position)==="total";
}

// Recheck the same edge after each interruption. The reacting monster has
// already spent its reaction, so no hit or movement cost is replayed.
function stepPastMonsters(b:Battle,hero:Character,mover:Actor,next:Actor["position"],r:Engine){
  if(mover.id==="player"&&(b.mount?.riding?b.mount.action==="disengage":b.disengaged))return true;
  const independent=mover.id===mountId;
  const crawling=active(mover.conditions).has("prone");
  for(const actor of b.initiative.combatants){
    const enemy=b.frame.enemies.find(x=>x.id===actor.id);
    if(!enemy||mover.id==="player"&&b.grip?.target===enemy.id)continue;
    // The mount provokes, even when the rider is invisible. The attacker
    // may choose either target, preferring the easier visible victim.
    const mount=independent||mover.id==="player"&&b.mount?.riding?mountActor(b):undefined;
    if(!mount&&mover.id==="player"&&(b.mobileTargets?.includes(enemy.id)||charmedBy(b,enemy,hero.id)))continue;
    const weapon=monsterReaction(b,enemy,mount??mover,next);
    if(!weapon)continue;
    (b.spentReactions??=[]).push(enemy.id);
    effect(r,nameOf(b,enemy)+" · Opportunity attack");
    const rider=mount&&b.mount?.riding?heroActor(b):undefined;
    const victim=mount&&rider&&rider.currentHp&&mount.currentHp>=rider.currentHp&&
      !charmedBy(b,enemy,"player")&&!charmedBy(b,enemy,hero.id)&&sees(b,enemy,rider)?rider:mount??mover;
    monsterAttack(b,hero,enemy,victim,weapon,r,true);
    if(independent){
      if(!b.pending)mountedCheck(b,hero,r);
      const current=mountActor(b);
      if(b.pending||!current||cannotAct(active(current.conditions))||
        active(current.conditions).has("prone"))return false;
      continue;
    }
    if(mount&&(!b.mount?.riding||b.mount.paralysis))return false;
    if(cannotAct(active(mover.id==="player"?b.frame.conditions:mover.conditions)))return false;
    if(!crawling&&active(mover.id==="player"?b.frame.conditions:mover.conditions).has("prone"))return false;
    if(b.pending||!(mover.id==="player"?b.frame.hp:mover.currentHp))return false;
  }
  return true;
}

function fearsApproach(b:Battle,a:Actor,next:Actor["position"]){
  return approachesFear(b,a,a.position,next);
}
function walkEdge(b:Battle,map:Terrain,hero:Character,next:Actor["position"]){
  const landing=b.rules.edition==="2014"&&b.effects?.dismountLanding;
  const square=key(next),ground=map[square];
  const {transit,blocked}=movementOccupancy(b,hero);
  const mover=playerMoveActor(b);
  const transiting=transit.has(square),mobile=mobileDash(b)||freedomMoving(b,mover);
  const surcharge=(active(b.frame.conditions).has("prone")?5:0)+dragCost(b);
  const price=(cost:number)=>mobile?5:occupiedMovementCost(cost,transiting);
  const step=price(spikeCost(b,next,ground,mover));
  if(b.rules.edition==="2014"&&!landing){
    if(b.mount?.riding&&(!b.mount.hp||b.mount.stable||b.mount.prone||currentSpeed(b)<=0))return;
    // A saved reaction can change speed, size or occupancy. Check the
    // remaining distance without revealing undiscovered Spike Growth.
    const unnoticed=b.spellZone?.name==="spike growth"&&b.spellZone.unaware?.includes("player");
    const planned=unnoticed?price(spikeTerrain(b,map,mover)[square]):step;
    if(!ground||blocked.has(square)||transiting&&b.walk?.length===1||
      planned+surcharge>currentSpeed(b)-b.movement)return;
  }
  return {transiting,landing,cost:landing?Math.max(0,step-5):step+surcharge};
}
export function walkHero(b:Battle,map:Terrain,hero:Character,die:Die){
  const r=createResolver(die,{...defaults,...b.rules});
  while(b.walk?.length&&b.frame.hp&&!active(b.frame.conditions).has("restrained")&&!cannotAct(active(b.frame.conditions))){
    const next=b.walk[0];
    if(b.rules.edition==="2014"&&active(b.frame.conditions).has("grappled"))break;
    if(crossesForce(b,b.position,next))break;
    if(fearsApproach(b,heroActor(b),next)){
      effect(r,"Frightened · cannot approach the source of fear");break;
    }
    if(!walkEdge(b,map,hero,next))break;
    if(!stepPastMonsters(b,hero,heroActor(b),next,r))break;
    // Immediate damage can end Wild Shape or a spell without a prompt.
    const edge=walkEdge(b,map,hero,next);
    if(!edge)break;
    const {transiting,landing,cost}=edge;
    // Move the captive only after every reaction on this edge has resolved.
    // Its displacement is forced and cannot provoke another attack.
    if(b.grip){
      const captive=b.frame.enemies.find(x=>x.id===b.grip!.target)!;
      const old=captive.position;
      captive.position=b.position;
      zoneEnter(b,hero,r,captive.id,old);
      effect(r,nameOf(b,captive)+" dragged to "+key(b.position));
    }
    b.movement+=cost;
    const prior=b.position;
    if(transiting){
      b.walkEntry??={...prior};
      if(b.mount?.riding)b.walkMountId=b.mount.id;
    }else{
      delete b.walkEntry;
      delete b.walkMountId;
    }
    b.position=next;
    mountedStep(b);
    zoneEnter(b,hero,r,"player",prior);
    // Exposure along an edge matters before another step can provoke.
    if(b.effects?.hidden){
      afterScoutMovement(b);
      if(!b.effects.hidden)effect(r,"Left hiding · exposed during movement");
    }
    b.walk.shift();
    if(landing){
      delete b.effects?.dismountLanding;
      effect(r,"Landed at "+key(next)+(cost?" · difficult terrain +"+cost+" ft":""));
    }else effect(r,"Moved "+cost+" ft · "+key(next));
  }
  if(!b.pending){
    // When a reaction or hazard stops the move while sharing a creature's
    // hex, return to the last open hex. The rolls and distance already
    // spent still count. This forced placement doesn't trigger entry.
    const returned=returnFromSharedHex(b,map);
    if(returned){
      afterScoutMovement(b);
      effect(r,"Movement stopped in an occupied space · placed at "+key(returned));
    }
    delete b.walk;
    delete b.effects?.dismountLanding;
    b.phase=defeated(b)?"lost":"player";
    if(!b.frame.hp)effect(r,"Movement stopped · unconscious");
  }
  return r.events;
}

function incorporeal(b:Battle,a:Actor){
  return b.rules.edition==="2014"&&b.monsters.some(m=>m.id===a.id&&m.template==="wraith");
}

function enemyObstacles(b:Battle,a:Actor){
  return [...partyTargets(b),...b.frame.enemies].filter(x=>x.id!==a.id&&stillFighting(b,x)).map(x=>x.position);
}

function elementalObstacles(b:Battle,a:Actor){
  return b.frame.enemies.filter(x=>x.id!==a.id&&stillFighting(b,x)).map(x=>x.position);
}

function fireFormPath(b:Battle,map:Terrain,a:Actor,t:Actor,speed:number,heroId:string){
  const ids=active(a.conditions);
  if(!hasFireForm(b,a.id)||!distance(a,t)||ids.has("grappled")||ids.has("restrained")||!sees(b,a,t))return;
  const budget=ids.has("slow")?speed/2:speed;
  const path=route(a.position,t.position,map,elementalObstacles(b,a),budget,
    (from,to)=>crossesForce(b,from,to)||approachesFear(b,a,from,to,heroId));
  if(path&&zonePath(b,a.id,path.path,map,budget).length===path.path.length)return path.path;
}

function enemyTerrain(b:Battle,map:Terrain,a:Actor){
  if(incorporeal(b,a)){
    map={...map};
    const sight=b.sight;
    // The server's sight rows identify solid objects. An absent ground
    // cost by itself may be water, a map boundary, or another obstruction.
    sight?.rows.forEach((row,r)=>{
      for(let q=row.indexOf("#");q>=0;q=row.indexOf("#",q+1)){
        const id=key({q:sight.q+q,r:sight.r+r});
        map[id]=Math.max(10,map[id]??0);
      }
    });
    for(const p of enemyObstacles(b,a)){
      const id=key(p);
      if(map[id])map[id]=Math.max(10,map[id]);
    }
  }
  if(hasFireForm(b,a.id)){
    map={...map};
    const wet=waterHexes(b.sight).map(key);
    for(const cell of wet)map[cell]??=5;
    for(const target of partyTargets(b)){
      const cell=key(target.position);
      if(!dead(b,target.id)&&map[cell])map[cell]=occupiedMovementCost(map[cell],true);
    }
    // Swimming costs another foot per foot on top of difficult terrain.
    // Overlay obstacles first so this cannot restore cells sealed by a wall.
    const routes=spikeTerrain(b,map,a.id);
    for(const cell of wet){
      if(routes[cell])routes[cell]+=5;
    }
    return routes;
  }
  return spikeTerrain(b,map,a.id);
}

// Wraiths have no walking speed. Their existing 60-foot flight allowance
// also pays for movement through creatures and solid objects.
function enemySpeed(b:Battle,a:Actor,m:typeof MONSTER_REGISTRY[string]){
  return walkSpeed(b,a,b.rules.edition==="2014"&&m.id==="wraith"?m.speed.fly??0:m.speed.walk);
}

// Carry distance already paid (including standing and difficult ground)
// across an interrupt. A speed reduction affects any Dash as well.
function moveEnemy(b:Battle,hero:Character,a:Actor,t:Actor,path:Actor["position"][],r:Engine,map:Terrain,spent:number,passed=false,knownCost=true,transitEntry?:Actor["position"]){
  const ids=active(a.conditions);
  const legacy=b.rules.edition==="2014";
  const phase=incorporeal(b,a);
  const fireForm=hasFireForm(b,a.id);
  function finishTransit(){
    if(!phase||!transitEntry||!a.currentHp)return;
    const occupied=new Set(enemyObstacles(b,a).map(key));
    if(!occupied.has(key(a.position)))return;
    // A reaction ended movement inside a creature. Return to the last
    // free hex without replaying any steps, effects or movement costs.
    const spot=[transitEntry,...getHexNeighbors(a.position.q,a.position.r)]
      .find(pos=>map[key(pos)]&&!occupied.has(key(pos))&&!crossesForce(b,a.position,pos));
    if(!spot)return;
    a.position=spot;
    effect(r,"Wraith · movement stopped in an occupied hex · placed at "+key(spot));
  }
  function saveProgress(){
    if(legacy&&b.opportunity){
      b.opportunity.movementSpent=spent;
      if(phase&&transitEntry)b.opportunity.transitEntry=transitEntry;
    }
  }
  if(!a.currentHp||cannotAct(ids))return finishTransit();
  const m=MONSTER_REGISTRY[b.monsters.find(x=>x.id===a.id)!.template];
  const speed=enemySpeed(b,a,m)/(ids.has("slow")?2:1);
  // The bonus choice is recorded once before departure. Recompute the
  // available distance after an interrupt without spending the bonus twice.
  const aggressive=legacy&&m.id==="orc"&&b.effects?.aggressive;
  const escaped=legacy&&m.id==="goblin"&&b.effects?.nimbleEscape;
  const mayProvoke=!escaped||resolveCharacter(hero).feats.has("sentinel");
  const budget=speed*(b.effects?.fleeing||aggressive?2:1);
  if(phase){
    // Going through a creature is legal. Choose an unoccupied endpoint
    // even when the saved path finishes early after a speed reduction.
    const occupied=new Set(enemyObstacles(b,a).map(key));
    let lastClear=0,remaining=budget-spent,from=a.position;
    for(let i=0;i<path.length;i++){
      const id=key(path[i]),cost=map[id];
      if(!cost||remaining<cost||crossesForce(b,from,path[i])||
        !b.effects?.fleeing&&approachesFear(b,a,from,path[i],hero.id))break;
      remaining-=cost;
      from=path[i];
      if(!occupied.has(id))lastClear=i+1;
    }
    path=path.slice(0,lastClear);
  }
  // An opportunity bite interrupts the departure, not the attack action.
  // A saved Wild Shape reaction has already resolved before we get here.
  // Old saves lack distance paid. Don't invent a movement allowance for
  // standing, or assume a constant speed inside Spirit Guardians.
  function upright(){
    if(!legacy||!active(a.conditions).has("prone"))return true;
    const cost=Math.floor(speed/2);
    if(!knownCost||!speed||spent+cost>budget||b.spellZone?.name==="spirit guardians"||
       !stand(a.conditions,m.name,r))return false;
    spent+=cost;
    return true;
  }
  for(let i=0;i<path.length;i++){
    // Revalidate saved paths before provoking, even after a readied spell.
    const cost=map[key(path[i])];
    if(legacy&&(!cost||!upright()||spent+cost>budget||ids.has("grappled")))break;
    if(active(a.conditions).has("restrained")||crossesForce(b,a.position,path[i])||
      b.rules.edition==="2014"&&!b.effects?.fleeing&&approachesFear(b,a,a.position,path[i],hero.id))break;
    if(fireForm&&(hexDistance(a.position,path[i])!==1||elementalObstacles(b,a).some(p=>!hexDistance(p,path[i]))))break;
    const swimming=fireForm&&openWater(b.sight,path[i]);
    if(swimming&&a.currentHp+a.temporaryHp<=1)break;
    if(b.effects?.fleeing&&!active(a.conditions).has("turned"))return finishTransit();
    if(aggressive&&spent+cost>speed&&(!sees(b,a,t)||
      hexDistance(path[i],t.position)>=hexDistance(a.position,t.position)))break;
    if(mayProvoke&&!(passed&&i===0)&&offerStrike(b,hero,heroActor(b),a,path.slice(i),t.id,r)){
      saveProgress();
      return;
    }
    if(!escaped)companionReactions(b,a,path[i],heroActor(b),r,hero);
    if(!a.currentHp||cannotAct(active(a.conditions))||b.effects?.fleeing&&!active(a.conditions).has("turned"))return finishTransit();
    if(swimming&&a.currentHp+a.temporaryHp<=1)break;
    // A mount or summoned wolf may have knocked this creature down again.
    if(legacy&&(!upright()||spent+cost>budget))break;
    const prior=a.position;
    spent+=cost??5;
    if(phase){
      const shared=enemyObstacles(b,a).some(p=>key(p)===key(path[i]));
      transitEntry=shared?(transitEntry??prior):undefined;
    }
    a.position=path[i];
    zoneEnter(b,hero,r,a.id,prior);
    if(!a.currentHp||cannotAct(active(a.conditions)))return finishTransit();
    if(b.effects?.hidden&&coverBetween(b,a.position,b.position)!==5&&
      sees(b,a,{...heroActor(b),conditions:b.frame.conditions.filter(c=>c.id!=="hidden")})){
      breakHiding(b);
      effect(r,nameOf(b,a)+" spotted you from a new angle");
    }
    effect(r,nameOf(b,a)+" moves to "+key(a.position));
    if(fireForm){
      fireFormStep(b,hero,a,prior,r);
      cleanupSummons(b,r.events,false,true);
      if(!a.currentHp||defeated(b))return;
    }
    if(onEntry(b,hero,heroActor(b),a,prior,path.slice(i+1),t.id,r)){
      saveProgress();
      return;
    }
  }
  finishTransit();
  if(!b.effects?.fleeing){
    if(!path.length)upright();
    // A shortened route can leave a melee-only attacker stranded beside
    // a different threat. A sensed location also permits an unseen attack.
    if(legacy&&!m.attacks.some(w=>w.damage!=="0"&&distance(a,t)<=(w.reach??w.range.long??w.range.normal))){
      t=partyTargets(b).find(x=>x.currentHp&&distance(a,x)<=5&&
        knownFoe(b,a,x,hero.id)&&!blocked(b,a,x)&&(sees(b,a,x)||x.id==="player"&&webSense(b,a.id)))??t;
    }
    finishEnemyAttack(b,hero,a,t,r);
  }
}
function flank(b:Battle,a:Actor,t:Actor,allies:Actor[]){
  return b.rules.flanking&&checkFlanking(a.position,t.position,allies.filter(x=>
    x.id!==a.id&&x.currentHp&&!cannotAct(active(x.conditions))).map(x=>({position:x.position,isActive:true})))?["flanking"]:[];
}

function knockdown(b:Battle,hero:Character,target:Actor,dc:number,r:Engine,attackerId?:string){
  if(active(target.conditions).has("prone"))return;
  const player=target.id==="player";
  let bonus=wildSave(b,"str")??calculateSavingThrow(hero,"str");
  if(b.summons?.ids.includes(target.id))bonus=summonSave(b,target,"str")!;
  else if(!player){
    const npc=profile(b,target),t=NPC_CLASS_TEMPLATES[npc.class.toLowerCase()];
    const stats=getScaledAbilityScores(t.baseStats,t.primaryAbility,npc.level);
    bonus=getAbilityMod(stats.str)+(t.savingThrows.includes("str")?getProficiencyBonus(npc.level):0);
  }
  if(partySave(b,hero,r,target.id,nameOf(b,target),"str",bonus,dc,player?defenses(b,hero):target.conditions))return;
  // The rider's subsequent Dexterity save needs the actual source, even
  // if an intervening reaction postponed resolution of this hit.
  const source=b.rules.edition==="2014"&&player&&attackerId?attackerId:"Bite";
  target.conditions.push({id:"prone",name:"Prone",duration:-1,source});
  effect(r,nameOf(b,target)+" is knocked prone");
  // Resolve this before the next turn's automatic stand can erase prone.
  if(b.rules.edition==="2014"&&player&&b.mount?.riding)mountedCheck(b,hero,r);
}

function agathys(b:Battle,hero:Character){
  if(b.rules.edition!=="2014"||b.frame.temp<=0)return;
  return b.frame.conditions.find(c=>c.id==="armor_of_agathys"&&c.duration>0&&c.source===hero.id&&
    Number.isInteger(c.spellLevel)&&c.spellLevel!>=1&&c.spellLevel!<=9);
}

// A hit applies the denial even if no lightning damage gets through.
// It expires on that creature's turn, independently of the hero's clock.
const shockStatus=(c:Actor["conditions"][number])=>c.id==="no_reactions"&&c.name==="Shocking Grasp";
function shockHit(holder:Pick<Actor,"conditions">,source:string,label:string,r:Engine){
  holder.conditions=holder.conditions.filter(c=>!shockStatus(c)||c.source!==source);
  holder.conditions.push({id:"no_reactions",name:"Shocking Grasp",source,duration:-1});
  effect(r,"Shocking Grasp · "+label+" cannot react until its next turn");
}

export function hurtHero(b:Battle,hero:Character,p:PendingHit,dodge:boolean,r:Engine,half=false,
  missile?:{choice:"deflect"|"return";target?:string}){
  // Shield, Defensive Duelist and redirected duplicates never reach this
  // point. Uncanny Dodge reduces damage but the Touch still connects.
  if(p.attack==="Touch"&&p.attackerId&&b.monsters.some(m=>m.id===p.attackerId&&m.template==="fire_elemental"))
    ignite(b,"player",r);
  // Snapshot before absorption. The melee hit that removes the last
  // temporary HP still triggers the spell, even for a critical hit.
  const ward=agathys(b,hero);
  const block=missile&&deflectMissile(b,hero,p,r,missile.choice==="return",missile.target);
  const f=b.frame;
  if(b.rules.edition==="2014"&&p.melee&&p.attack==="Shocking Grasp"&&p.attackerId)
    shockHit(f,p.attackerId,hero.name,r);
  const traits=resolveCharacter(hero);
  const conditions=defenses(b,hero);
  const hit=r.damage(p.parts??[{name:p.attack,dice:p.dice,type:p.damageType}],{
    conditions,temporaryHp:f.temp,resistances:traits?.resistances,immunities:traits?.immunities
  },{critical:p.critical,uncanny:dodge,half,reduce:block?.reduce});
  if(hit.total>0&&b.rules.edition==="2014"&&traits.levels.barbarian)(b.effects??={}).rageDamage=1;
  // Replacing the drop to zero also prevents Wild Shape reversion and
  // avoids charging Relentless Endurance or triggering Relentless Rage.
  const hpLoss=wildDamage(b,wardLoss(b,heroActor(b),r,hit.hpLoss),r);
  const prior=f.hp;
  f.hp=Math.max(0,f.hp-hpLoss);
  if(prior&&!f.hp&&hpLoss-prior<b.maxHp&&traits.halfOrc&&!b.resources?.endurance&&b.rules.edition==="2014"){
    f.hp=1;
    b.resources={wind:false,rages:0,lay:0,...b.resources,endurance:true};
    effect(r,"Relentless Endurance · 1 HP remaining");
  }
  if(prior&&!f.hp&&hpLoss-prior<b.maxHp&&f.raging&&traits.levels.barbarian>=11){
    const used=b.resources?.relentless??0;
    b.resources={wind:false,rages:0,lay:0,...b.resources,relentless:used+1};
    if(partySave(b,hero,r,"player",hero.name+" · Relentless Rage","con",wildSave(b,"con")??calculateSavingThrow(hero,"con"),10+5*used,conditions)){
      f.hp=b.rules.edition==="2024"?Math.min(b.maxHp,2*traits.levels.barbarian):1;
      effect(r,"Relentless Rage · "+f.hp+" HP remaining");
    }
  }
  f.temp=hit.temporaryHp;
  if(!f.temp&&b.rules.edition==="2014")
    f.conditions=f.conditions.filter(c=>c.id!=="false_life"||c.source!==hero.id);
  // A later reduction cannot retroactively turn this into massive damage.
  const impactMax=b.maxHp;
  if(p.attack==="Life Drain"&&p.attackerId&&hpLoss-prior<impactMax)
    lifeDrain(b,hero,"player",p.attackerId,hit.total,r);
  if(ward){
    if(!f.temp)f.conditions=f.conditions.filter(c=>c!==ward);
    // Only a confirmed hit has reached here. Shield or a redirected
    // duplicate never calls hurtHero, nor does the later Rebuke prompt.
    const attacker=p.melee&&f.enemies.find(a=>a.id===p.attackerId&&a.currentHp>0);
    if(attacker){
      const name="Armor of Agathys → "+nameOf(b,attacker);
      monsterDamage(b,attacker)(r,[{name,type:"cold",magic:true,dice:String(5*ward.spellLevel!)}],{});
    }
  }
  if(!f.hp){
    breakHiding(b);
    f.conditions=f.conditions.filter(c=>c.id!=="countercharm");
  }
  legendaryHit(b,heroActor(b),p.attack,prior-f.hp,r);
  const dc=Math.max(10,Math.floor(hit.total/2));
  // A save against this same effect may have already consumed Resistance.
  // Check before the damage save, never inside a nested partySave roll.
  if(b.rules.edition==="2014"&&f.focus?.spellName.toLowerCase()==="resistance")expireFocus(b,hero.id);
  if(f.focus&&(!f.hp||cannotAct(active(conditions))||hit.total>0&&!partySave(b,hero,r,"player",f.focus.spellName+" concentration","con",
    wildSave(b,"con")??calculateSavingThrow(hero,"con"),b.rules.edition==="2024"?Math.min(30,dc):dc,conditions,0,
    b.rules.edition==="2014"&&traits.feats.has("war caster")?"War Caster":undefined))){
    const key=SPELL_TO_BUFF_MAP[f.focus.spellName.toLowerCase()];
    effect(r,"Concentration broken · "+f.focus.spellName);
    if(key==="heroism")endHeroismPools(b,hero.id);
    f.conditions=f.conditions.filter(s=>s.source!==hero.id||s.id!==key);
    for(const enemy of [...f.enemies,...f.party,...b.mountWards??[]]) enemy.conditions=enemy.conditions.filter(s=>s.source!==hero.id||s.id!==key);
    delete f.focus;
    cleanupZone(b);
  }
  if(p.ghoulClaws&&hpLoss-prior<b.maxHp)claws(b,hero,"player",r);
  loseDefenses(b,hero,r);
  if(cannotAct(active(f.conditions)))f.conditions=f.conditions.filter(c=>c.id!=="countercharm");
  if(f.hp&&p.proneDC)knockdown(b,hero,heroActor(b),p.proneDC,r,p.attackerId);
  if(!f.hp){
    f.raging=false;
    fall(b,"player",hpLoss-prior,impactMax,r,!prior,p.critical);
    release(b,r.events,"grappler incapacitated");
  }
  block?.finish();
  if(p.attack==="Bite"&&p.attackerId&&b.monsters.some(m=>m.id===p.attackerId&&m.template==="spider"))
    spiderVenom(b,hero,"player",r);
  if(hit.total>0&&p.attackerId)offerRebuke(b,hero,p);
}

// Giant Spider Web is a ranged weapon, independent of the Web spell.
// Prefer Bite in melee and conserve a loaded shot against bound prey.
function spiderShot(b:Battle,a:Actor,t:Actor,m:typeof MONSTER_REGISTRY[string]){
  if(m.id!=="spider"||b.rules.edition!=="2014"||b.webSpent?.includes(a.id)||!t.currentHp)return;
  const web=m.attacks.find(w=>w.name==="Web");
  const feet=distance(a,t);
  if(web&&feet>5&&feet<=(web.range.long??web.range.normal)&&!webbed(b,t.id)&&
    !active(t.conditions).has("restrained")&&!blocked(b,a,t)&&sees(b,a,t))return web;
}

function rechargeWeb(b:Battle,a:Actor,r:Engine){
  if(b.rules.edition!=="2014"||!a.currentHp||!b.webSpent?.includes(a.id)||
    !b.monsters.some(m=>m.id===a.id&&m.template==="spider"))return;
  if(r.roll(nameOf(b,a)+" · Web recharge (5–6)",6).kept<5)return;
  b.webSpent=b.webSpent.filter(id=>id!==a.id);
  if(!b.webSpent.length)delete b.webSpent;
  effect(r,nameOf(b,a)+" · Web recharged");
}

function enemyTurn(b:Battle,map:Terrain,hero:Character,a:Actor,r:Engine){
  map=enemyTerrain(b,map,a);
  const f=b.frame;
  const m=MONSTER_REGISTRY[b.monsters.find(x=>x.id===a.id)!.template];
  if(cannotAct(active(a.conditions))){
    effect(r,m.name+" cannot act");
    return;
  }
  if(tryEscape(b,hero,a,r)){
    if(!b.grip)stand(a.conditions,m.name,r);
    return;
  }
  const walk=enemySpeed(b,a,m),standing=walk>0&&stand(a.conditions,m.name,r);
  const speed=standing?Math.ceil(walk/2):walk;
  const spent=(walk-speed)/(active(a.conditions).has("slow")?2:1);
  if(active(a.conditions).has("turned")){
    const phase=incorporeal(b,a);
    const occupied=phase?enemyObstacles(b,a):
      [...partyTargets(b),...f.enemies].filter(x=>x.id!==a.id&&x.currentHp).map(x=>x.position);
    const away=(p:Actor["position"])=>hexDistance(p,b.position);
    const ids=active(a.conditions);
    const budget=ids.has("restrained")||ids.has("grappled")?0:(speed+walk)/(ids.has("slow")?2:1);
    let best=away(a.position),path:Actor["position"][]=[];
    for(const cell of reachable(a.position,map,phase?[]:occupied,budget,(from,to)=>crossesForce(b,from,to))){
      if(away(cell.pos)<=best||phase&&occupied.some(p=>key(p)===key(cell.pos))||
        cell.path.some((p,i)=>away(p)<away(i?cell.path[i-1]:a.position)))continue;
      best=away(cell.pos);path=cell.path;
    }
    if(!path.length){
      a.conditions.push({...tag("dodge"),duration:-1,source:"cornered-undead"});
      effect(r,m.name+" · turned and cornered, Dodge");
    }else{
      effect(r,m.name+" · turned, flees");
      (b.effects??={}).fleeing=1;
      moveEnemy(b,hero,a,heroActor(b),zonePath(b,a.id,path,map,budget),r,map,spent);
    }
    return;
  }
  if(enemyCast(b,hero,a,r))return;
  const sensed=!!b.effects?.hidden&&webSense(b,a.id);
  if(sensed)effect(r,m.name+" · Web Sense locates the hidden adventurer");
  const targets=partyTargets(b).filter(x=>x.currentHp&&knownFoe(b,a,x,hero.id));
  if(f.hp&&!targets.length&&b.effects?.hidden){detectHidden(b,a.id,r);return;}
  const healer=(x:Actor)=>x.id!=="player"&&x.id!==mountId&&profile(b,x).class==="Cleric";
  const cost=(x:Actor)=>distance(a,x)-(m.abilityScores.int>=10&&
    (x.id==="player"?!!f.focus:healer(x))?10:0);
  const priority=currentPhase(b,a.id)?.behaviorModifiers.targetPriority;
  const rank=(x:Actor)=>priority==="lowest_hp"?x.currentHp:
    priority==="healers"&&healer(x)?-100:cost(x);
  const ranked=targets.sort((x,y)=>rank(x)-rank(y)||x.currentHp-y.currentHp);
  const holding=!b.effects?.hidden&&targets.some(t=>t.id==="player")&&f.conditions.some(c=>c.id==="grappled"&&c.source===a.id);
  // Preserve encounter-specific targeting. Ordinary attackers prefer a
  // clear shot already in range to swinging blindly at a nearer opponent.
  const best=ranked.find(t=>!blocked(b,a,t));
  // Web Sense keeps the spider focused on its located prey without granting sight.
  const clear=b.rules.edition==="2014"&&!priority&&best&&!(sensed&&best.id==="player")&&!sees(b,a,best)&&ranked.find(t=>
    !blocked(b,a,t)&&sees(b,a,t)&&m.attacks.some(w=>w.damage!=="0"&&distance(a,t)<=(w.reach??w.range.normal)));
  const target=holding?heroActor(b):clear||best||ranked[0];
  if(!target)return;
  if(m.id==="spider"&&distance(a,target)>5){
    const prey=ranked.find(t=>spiderShot(b,a,t,m));
    if(prey)return finishEnemyAttack(b,hero,a,prey,r);
  }
  const inRange=m.attacks.some(w=>w.damage!=="0"&&distance(a,target)<=(w.reach??w.range.normal));
  const threatened=targets.some(x=>threatens(b,x,a));
  const conditions=active(a.conditions);
  const bonus=b.rules.edition==="2014"&&!holding&&speed>0&&!conditions.has("slow")&&
    !conditions.has("restrained")&&!conditions.has("grappled");
  if(bonus&&m.id==="orc"&&distance(a,target)>5&&sees(b,a,target)){
    // Prefer a greataxe strike to throwing a javelin. The Inn spends
    // regular movement first, then Aggressive only on closing steps.
    const route=pursuit(b,map,a,target,speed+walk,hero.id);
    const path=zonePath(b,a.id,route,map,speed+walk);
    let cost=0;
    const closing=path.every((p,i)=>{
      cost+=map[key(p)];
      return cost<=speed||hexDistance(p,target.position)<hexDistance(i?path[i-1]:a.position,target.position);
    });
    if(path.length&&closing&&hexDistance(path[path.length-1],target.position)<hexDistance(a.position,target.position)){
      if(cost>speed){
        (b.effects??={}).aggressive=1;
        effect(r,m.name+" · Aggressive · bonus action");
      }
      moveEnemy(b,hero,a,target,path,r,map,spent);
      return;
    }
  }
  // Wounded archers leave melee with Disengage. If already clear,
  // use ordinary movement to find cover, saving the bonus for Hide.
  if(bonus&&m.id==="goblin"&&a.currentHp*2<=m.hitPoints&&sees(b,a,target)&&
    (threatened||b.sight?.rows.some(row=>row.includes("5"))&&coverBetween(b,a.position,target.position)!==5)){
    const occupied=[...partyTargets(b),...f.enemies].filter(x=>stillFighting(b,x)&&x.id!==a.id).map(x=>x.position);
    const known=targets.filter(x=>sees(b,a,x));
    const nearFoe=(p:Actor["position"])=>known.some(x=>hexDistance(x.position,p)<=1);
    const range=m.attacks.find(w=>w.range.type==="ranged")!.range.normal;
    for(const cell of reachable(a.position,map,occupied,speed,(from,to)=>
      crossesForce(b,from,to)||approachesFear(b,a,from,to,hero.id)||!threatened&&nearFoe(to))){
      const pos=cell.pos;
      if(nearFoe(pos)||hexDistance(pos,target.position)*5>range||!sees(b,{...a,position:pos},target))continue;
      const cover=coverBetween(b,pos,target.position);
      if(cover==="total"||!threatened&&cover!==5)continue;
      const path=zonePath(b,a.id,cell.path,map,speed);
      if(path.length!==cell.path.length)continue;
      if(threatened){
        (b.effects??={}).nimbleEscape=1;
        effect(r,m.name+" · Nimble Escape · bonus action Disengage");
      }
      moveEnemy(b,hero,a,target,path,r,map,spent);
      return;
    }
  }
  const closeIn=threatened&&distance(a,target)>5&&m.attacks.some(w=>w.range.type==="melee");
  const range=Math.max(5,...m.attacks.filter(w=>w.damage!=="0").map(w=>w.range.normal));
  const path=(terrain:Terrain)=>fireFormPath(b,terrain,a,target,speed,hero.id)??(closeIn?
    pursuit(b,terrain,a,target,speed,hero.id):inRange&&!blocked(b,a,target)?[]:
    firingPath(b,terrain,a,target,speed,range,hero.id));
  let steps=path(map);
  if(hasFireForm(b,a.id)){
    const water=new Set(waterHexes(b.sight).map(key));
    const wetSteps=steps.filter(step=>water.has(key(step))).length;
    if(wetSteps){
      // Attack from dry ground when an alternative reaches melee. The
      // movement budget and the saved path still use normal swim costs.
      const dry=Object.fromEntries(Object.entries(map).filter(([k])=>!water.has(k)));
      const drySteps=path(dry);
      const end=drySteps.at(-1)??a.position;
      if(wetSteps>=a.currentHp+a.temporaryHp||hexDistance(end,target.position)<=1&&
        coverBetween(b,end,target.position)!=="total")steps=drySteps;
    }
  }
  moveEnemy(b,hero,a,target,zonePath(b,a.id,steps,map,active(a.conditions).has("slow")?speed/2:speed),r,map,spent);
}

function finishEnemyAttack(b:Battle,hero:Character,a:Actor,target:Actor,r:Engine){
  const m=MONSTER_REGISTRY[b.monsters.find(x=>x.id===a.id)!.template];
  if(!knownFoe(b,a,target,hero.id))return;
  if(target.id==="player"&&grabProneHero(b,hero,a,r))return;
  const phase=currentPhase(b,a.id);
  const weapons=m.attacks.filter(w=>w.damage!=="0");
  if(phase)weapons.sort((x,y)=>Number(phase.abilities.includes(y.name))-Number(phase.abilities.includes(x.name)));
  if(m.id==="ghoul"&&!active(target.conditions).has("paralyzed"))weapons.reverse();
  const weapon=spiderShot(b,a,target,m)??weapons.find(w=>distance(a,target)<=(w.reach??w.range.normal))??
    weapons.find(w=>w.range.long&&distance(a,target)<=w.range.long);
  if(!weapon){effect(r,m.name+" cannot reach "+nameOf(b,target));return;}
  // Keep only unrolled attacks. A reaction receipt records the triggering
  // hit separately, so resuming never replays it or grants another action.
  // A wight replaces one sword attack with Life Drain, never a bow shot.
  const double=b.rules.edition==="2014"&&(m.id==="fire_elemental"||m.id==="wight"&&weapon.name==="Longbow");
  const sequence=b.rules.edition==="2014"&&m.id==="wight"&&weapon.name==="Longsword"?["Life Drain","Longsword"]:
    double?[weapon.name,weapon.name]:m.id==="bandit_captain"?(distance(a,target)<=5?
    ["Scimitar","Scimitar","Dagger"]:["Dagger","Dagger"]):
    m.id==="owlbear"?["Beak","Claws"]:m.id==="troll"?["Bite","Claw","Claw"]:[weapon.name];
  const slow=b.rules.edition==="2014"&&active(a.conditions).has("slow");
  b.sequence={actor:a.id,target:target.id,weapons:slow?sequence.slice(0,1):sequence};
  continueAttacks(b,hero,r);
}

function continueAttacks(b:Battle,hero:Character,r:Engine){
  const seq=b.sequence;
  if(!seq)return;
  const a=b.frame.enemies.find(e=>e.id===seq.actor)!;
  const m=MONSTER_REGISTRY[b.monsters.find(x=>x.id===a.id)!.template];
  while(!defeated(b)&&seq.weapons.length&&a.currentHp&&!cannotAct(active(a.conditions))){
    const name=seq.weapons.shift();
    const weapon=m.attacks.find(w=>w.name===name);
    if(!weapon)continue;
    const reach=weapon.reach??weapon.range.long??weapon.range.normal;
    const choices=partyTargets(b).filter(t=>knownFoe(b,a,t,hero.id)&&!dead(b,t.id)&&
      distance(a,t)<=reach&&!blocked(b,a,t));
    const original=choices.find(t=>t.id===seq.target);
    // Prefer a standing threat. Only continue on a fallen target when
    // no conscious alternative is in reach of this attack.
    const target=original?.currentHp?original:choices.find(t=>t.currentHp)??original;
    if(!target)continue;
    seq.target=target.id;
    const priorHp=target.currentHp;
    delete seq.outcome;
    monsterAttack(b,hero,a,target,weapon,r);
    // Resolve defenses, damage and concentration before a readied response.
    if(b.pending||afterAttack(b,hero,heroActor(b),r,priorHp))return;
    if(b.deathSaves?.player?.dead)break;
  }
  delete b.sequence;
}

// Mirror Image redirects before the attack roll. A duplicate shares the
// caster's space and current Dexterity, not their armor or conditions.
function mirrorTarget(b:Battle,hero:Character,r:Engine,vision:ReturnType<typeof attackVision>){
  if(b.rules.edition!=="2014"||!vision.attackerSees||vision.ignoresBlur)return;
  const mirror=b.frame.conditions.find(c=>c.id==="mirror_image"&&c.duration!==0&&c.source===hero.id);
  if(!mirror?.images)return;
  const threshold=mirror.images===3?6:mirror.images===2?8:11;
  if(r.roll("Mirror Image · redirect on "+threshold+"+",20).kept<threshold)return;
  const dex=b.wild?MONSTER_REGISTRY[b.wild.form].abilityScores.dex:resolveCharacter(hero).hero.dex;
  return {
    ac:10+getAbilityMod(dex),
    finish(hit:boolean){
      if(!hit){effect(r,"Mirror Image · duplicate missed");return;}
      const remaining=(mirror.images??1)-1;
      if(remaining)mirror.images=remaining;
      else b.frame.conditions=b.frame.conditions.filter(c=>c!==mirror);
      effect(r,"Mirror Image · duplicate destroyed · "+remaining+" remaining");
    }
  };
}

export function monsterAttack(b:Battle,hero:Character,a:Actor,target:Actor,weapon:MonsterAttack,r:Engine,opportunity=false){
  if(target.id===mountId&&mountedRedirect(b,hero)){
    target=heroActor(b);
    effect(r,"Mounted Combatant · attack redirected to rider");
  }
  const cover=coverBetween(b,a.position,target.position);
  if(cover==="total"){effect(r,nameOf(b,target)+" has total cover");return;}
  resolveMonsterAttack(b,hero,a,target,weapon,r,opportunity,cover);
  // Spell attacks are outside the normal weapon sequence. Preserve the
  // distinction for readied weapon triggers and never revive a spent action.
  if(!opportunity&&!b.sequence&&(weapon.name==="Fire Bolt"||weapon.name==="Shocking Grasp"))
    offerSentinel(b,hero,a,target.id,r);
}

function resolveMonsterAttack(b:Battle,hero:Character,a:Actor,target:Actor,weapon:MonsterAttack,r:Engine,
  opportunity:boolean,cover:0|2|5){
  const f=b.frame,m=MONSTER_REGISTRY[b.monsters.find(x=>x.id===a.id)!.template];
  const web=m.id==="spider"&&weapon.name==="Web";
  if(web){
    if(opportunity||b.rules.edition!=="2014"||b.webSpent?.includes(a.id)||
      distance(a,target)>(weapon.range.long??weapon.range.normal))return;
    // Commit before the roll. A miss, duplicate or Shield still uses Web.
    (b.webSpent??=[]).push(a.id);
  }
  const targets=partyTargets(b).filter(x=>x.currentHp);
  const player=target.id==="player",close=distance(a,target)<=5;
  const ranged=!opportunity&&(weapon.range.type==="ranged"||(weapon.range.type==="thrown"&&!close));
  const vision=attackVision(b,a,target,hero.id);
  // Hide is a bonus action on this goblin's own turn. The shot reveals
  // it before any delayed damage or reaction, even when the shot misses.
  let guardUnaware=false;
  if(!opportunity&&m.id==="goblin"&&b.sequence?.actor===a.id&&weapon.name==="Shortbow"&&
    cover===5&&vision.attackerSees&&vision.defenderSees){
    const watching=!player&&(b.protect==="any"||b.protect===target.id)&&
      coverBetween(b,a.position,b.position)===5;
    const shot=goblinShot(b,hero,a,target,r,watching?heroActor(b):undefined);
    if(shot?.hidden)vision.defenderSees=false;
    guardUnaware=!!shot?.evadesGuard;
  }
  const image=player?mirrorTarget(b,hero,r,vision):undefined;
  const advantages=ranged?[]:flank(b,a,target,f.enemies);
  const shock=b.rules.edition==="2014"&&weapon.name==="Shocking Grasp";
  // Only the equipped armor on the sheet can grant this advantage.
  // Recruit AC alone cannot identify the material of a suit of armor.
  if(shock&&player&&!image&&!b.wild){
    const armor=calculateACWithBreakdown(hero,"2014").armorName?.replace(/^\+\d+\s+|\s+\+\d+$/g,"");
    if(wearsMetal(armor))advantages.push("Metal armor");
  }
  if(player&&!image&&b.reckless==="active")advantages.push("Reckless Attack");
  if(m.specialAbilities?.some(t=>t.name==="Pack Tactics")&&f.enemies.some(x=>
    x.id!==a.id&&x.currentHp&&distance(x,target)<=5&&!cannotAct(active(x.conditions))))advantages.push("Pack Tactics");
  const ghoulClaws=m.id==="ghoul"&&weapon.name==="Claws";
  const proneDC=weapon.name==="Bite"?(m.id==="wolf"?11:m.id==="dire_wolf"?13:undefined):undefined;
  const disadvantages:string[]=[];
  if(sunlightSensitivity(b,m,a.position))disadvantages.push("Sunlight Sensitivity");
  if(b.rules.edition==="2024"&&b.grip?.target===a.id&&!player)disadvantages.push("grappled");
  if(player&&!image&&b.rules.edition==="2014"&&a.conditions.some(s=>
    s.id==="chill_undead"&&s.duration!==0&&s.source===hero.id))disadvantages.push("Chill Touch");
  if(ranged&&targets.some(x=>threatens(b,x,a)))disadvantages.push("close range");
  if(ranged&&distance(a,target)>weapon.range.normal)disadvantages.push("long range");
  const recipient=image?"Mirror Image":nameOf(b,target);
  if(!guardUnaware&&protectAlly(b,hero,a,target,recipient,r))disadvantages.push("Protection");
  const hit=r.attack({...(image?{fearVisible:vision.fearVisible,attackerSees:true,defenderSees:true}:vision),
    actor:m.name,target:recipient,weapon:weapon.name,close,cover,
    ac:image?image.ac:player?(wildAC(b)??calculateAC(hero,b.rules.edition)):target.id===mountId?mountedAC(b):profile(b,target).ac,
    mageBase:player&&!image&&(!b.wild||b.rules.edition!=="2014")?13+getAbilityMod(hero.dex):undefined,
    attacker:a.conditions,defender:image?[]:[...(player?defenses(b,hero):target.conditions),...(!target.currentHp?[tag("unconscious")]:[])],
    mods:[{name:"Attack",value:weapon.toHit},...(b.boss?.warCry?[{name:"War Cry",value:2}]:[])],advantages,
    disadvantages});
  // Carry the actual roll through a saved defense or Rebuke prompt.
  // A redirected attack can target a different creature or a duplicate.
  const seq=!opportunity&&b.sequence?.actor===a.id?b.sequence:undefined;
  if(seq&&isAttackTrigger(b.ready?.trigger)&&b.ready.trigger!=="afterAttack")
    seq.outcome={recipient:image?"image":player?"hero":"ally",hit:hit.hit};
  a.conditions=a.conditions.filter(s=>s.id!=="invisibility"&&s.id!=="true_strike");
  if(image)return image.finish(hit.hit);
  if(!hit.hit)return;
  const parts:Part[]=[{name:weapon.name,dice:weapon.damage,type:weapon.damageType}];
  if(b.rules.edition==="2014"&&m.id==="bugbear"){
    // Brute is already in the Morningstar entry. A javelin's listed die
    // is for throwing. Only melee javelin hits gain the extra weapon die.
    if(!ranged&&weapon.name==="Javelin")parts.push({name:"Brute",dice:"1d6",type:weapon.damageType});
    if(b.round===1&&b.ambushed?.includes(target.id))
      parts.push({name:"Surprise Attack",dice:"2d6",type:weapon.damageType});
  }
  const touch=m.id==="fire_elemental"&&weapon.name==="Touch";
  const spiderBite=b.rules.edition==="2014"&&m.id==="spider"&&weapon.name==="Bite";
  if(target.id===mountId){
    if(web)return webHit(b,target.id,a.id,r);
    if(touch)ignite(b,target.id,r);
    const damage=r.damage(parts,target,{critical:hit.critical});
    mountedHit(b,hero,r,damage.hpLoss,proneDC,ghoulClaws);
    if(spiderBite)mountedVenom(b,hero,r);
    if(weapon.name==="Life Drain")lifeDrain(b,hero,target.id,a.id,damage.total,r);
    return;
  }
  if(!player){
    const defense=companionDefense(b,hero,r,target,web?{...hit,canDodge:false}:hit);
    if(defense==="shield"){
      if(seq?.outcome)seq.outcome.hit=false;
      return;
    }
    if(web)return webHit(b,target.id,a.id,r);
    if(touch)ignite(b,target.id,r);
    if(shock)shockHit(target,a.id,nameOf(b,target),r);
    const damage=r.damage(parts,target,{critical:hit.critical,uncanny:defense==="dodge"});
    const prior=target.currentHp;
    target.currentHp=Math.max(0,prior-wardLoss(b,target,r,damage.hpLoss));
    target.temporaryHp=damage.temporaryHp;
    legendaryHit(b,target,weapon.name,prior-target.currentHp,r);
    if(ghoulClaws&&(target.currentHp||damage.hpLoss-prior<profile(b,target).maxHp))claws(b,hero,target.id,r);
    if(target.currentHp&&proneDC)knockdown(b,hero,target,proneDC,r);
    if(!target.currentHp)fall(b,target.id,damage.hpLoss-prior,profile(b,target).maxHp,r,!prior,hit.critical);
    if(spiderBite)spiderVenom(b,hero,target.id,r);
    if(weapon.name==="Life Drain")lifeDrain(b,hero,target.id,a.id,damage.total,r);
    return;
  }
  const duelist=!ranged?duelistBonus(b,hero,hit):undefined;
  const canDodge=!web&&!b.reacted&&hit.canDodge&&resolveCharacter(hero).uncanny;
  const shield=!b.wild&&!componentFailure(hero,b,"shield")&&!untrainedArmor(hero,b.rules.edition)&&(!b.walk||nextCast(b.rules.edition,f.casts,false,1))&&!b.reacted&&hit.canShield&&!f.raging&&!active(f.conditions).has("silenced")?spellBudget(hero,b.rules.edition).shieldTier:null;
  const pending:PendingHit={attackerId:a.id,attacker:m.name,attack:weapon.name,ac:hit.ac,total:hit.total,critical:hit.critical,
    dice:weapon.damage,damageType:weapon.damageType,shield,duelist,dodge:canDodge,proneDC,ghoulClaws,
    ...(parts.length>1?{parts}:{}),
    ...(b.rules.edition==="2014"?{melee:!ranged}:{})};
  if(ranged&&!web)Object.assign(pending,missileOptions(b,hero,pending));
  // A deliberately readied action reserves the player's choice of reaction.
  if(canDodge&&b.rules.autoDodge&&!duelist&&!pending.deflect&&!(b.rules.edition==="2014"&&b.ready)){
    b.reacted=true;hurtHero(b,hero,pending,true,r);
  }else if(canDodge||shield||duelist||pending.deflect){
    b.pending=pending;b.phase="reaction";
  }else if(web)webHit(b,"player",a.id,r);
  else hurtHero(b,hero,pending,false,r);
}

type CompanionCast=NonNullable<Battle["companionCasts"]>[string];

// As with a delayed Mage spell, retain the chosen target and the slot
// committed at the first action. Never retarget, retry the d20 or spend twice.
function finishCompanionCast(b:Battle,map:Terrain,hero:Character,a:Actor,r:Engine){
  const plan=b.companionCasts?.[a.id];
  if(!plan||b.rules.edition!=="2014")return false;
  delete b.companionCasts![a.id];
  if(!Object.keys(b.companionCasts!).length)delete b.companionCasts;
  const ids=active(a.conditions),t=b.frame.enemies.find(x=>x.id===plan.target);
  const range=plan.spell==="Sacred Flame"?60:120;
  if(plan.round+1!==b.round||!a.currentHp||cannotAct(ids)||ids.has("surprised")||ids.has("silenced")||
    !t?.currentHp||!knownFoe(b,a,t,hero.id)||a.conditions.some(c=>c.source==="inn-boss:Charm Gaze")||
    distance(a,t)>range||blocked(b,a,t)||plan.spell!=="Fire Bolt"&&!sees(b,a,t)){
    effect(r,"Slow · "+nameOf(b,a)+" cannot complete "+plan.spell+" · spell wasted");
    return true;
  }
  effect(r,"Slow · "+nameOf(b,a)+" completes "+plan.spell);
  companionTurn(b,map,hero,a,r,plan);
  return true;
}

// Fire Form is passive damage, not another attack. It cannot trigger
// attack defenses or inherit a critical hit from the triggering strike.
export function fireFormAlly(b:Battle,hero:Character,a:Actor,t:Actor,r:Engine){
  if(!a.currentHp||!fireFormContact(b,a.position,t))return;
  fireDamageAlly(b,hero,a,"Fire Form",r);
}

export function fireDamageAlly(b:Battle,hero:Character,a:Actor,name:string,r:Engine){
  const hit=r.damage([{name,type:"fire",dice:"1d10"}],a);
  if(a.id===mountId){
    mountedHit(b,hero,r,hit.hpLoss);
    return;
  }
  const prior=a.currentHp;
  a.currentHp=Math.max(0,prior-wardLoss(b,a,r,hit.hpLoss));
  a.temporaryHp=hit.temporaryHp;
  effect(r,nameOf(b,a)+" · "+name+" · "+a.currentHp+" HP remaining");
  if(!a.currentHp)fall(b,a.id,hit.hpLoss-prior,profile(b,a).maxHp,r,!prior);
}

function companionTurn(b:Battle,map:Terrain,hero:Character,a:Actor,r:Engine,completing?:CompanionCast,
  resume?:Pick<NonNullable<Battle["opportunity"]>,"target"|"path">){
  map=spikeTerrain(b,map,a.id);
  if(cannotAct(active(a.conditions)))return;
  if(a.conditions.some(c=>c.source==="inn-boss:Charm Gaze")){
    effect(r,nameOf(b,a)+" loses their action to Charm Gaze");return;
  }
  const f=b.frame,npc=profile(b,a),cls=npc.class.toLowerCase(),resource=b.partyResources[a.id];
  const allies=[heroActor(b),...f.party];
  const tier=completing?.tier??findLowestAvailableSlot(resource.used,getSpellSlots(cls,npc.level),1);
  const spend=(level:number)=>{resource.used=consumeSpellSlot(resource.used,level)};
  const slowed=b.rules.edition==="2014"&&active(a.conditions).has("slow");
  if(!resume&&cls==="fighter"&&!resource.wind&&a.currentHp*2<=npc.maxHp){
    const heal=r.healing(npc.name+" · Second Wind",10,1,npc.level,a.conditions);
    a.currentHp=Math.min(npc.maxHp,a.currentHp+heal);resource.wind=true;
    if(slowed)return;
  }
  if(!resume&&cls==="cleric"&&tier&&!(b.rules.edition==="2014"&&active(a.conditions).has("silenced"))){
    // Prioritize party members. Rescue a stable venom victim even after
    // the fall dismounted its rider. Leave healthy parked mounts alone.
    const mount=b.mount?.riding||b.mount?.stable?mountActor(b,true):undefined;
    const max=(x:Actor)=>x.id==="player"?b.maxHp:x.id===mountId?b.mount!.maxHp:profile(b,x).maxHp;
    const canHeal=(x:Actor)=>!dead(b,x.id)&&x.currentHp*2<=max(x)&&distance(a,x)<=60&&
      !blocked(b,a,x)&&sees(b,a,x);
    const ally=allies.filter(canHeal).sort((x,y)=>x.currentHp/max(x)-y.currentHp/max(y))[0]??
      (mount&&canHeal(mount)?mount:undefined);
    if(ally){
      spend(tier);
      const stopped=enemyCounter(b,hero,"Healing Word",tier,r,undefined,a);
      reveal(b,a,hero.id,false);
      if(!stopped){
        const healing=r.healing(npc.name+" · Healing Word → "+nameOf(b,ally),4,tier*(b.rules.edition==="2024"?2:1),
          Math.min(5,3+Math.floor(npc.level/4)),ally.conditions);
        ally.currentHp=Math.min(max(ally),ally.currentHp+healing);
        if(b.deathSaves)delete b.deathSaves[ally.id];
        if(ally.id===mountId)mountedHeal(b,hero,ally.currentHp);
        if(ally.id==="player") f.hp=ally.currentHp;
        if(ally.id===a.id)a.currentHp=ally.currentHp;
        effect(r,nameOf(b,ally)+" recovers to "+ally.currentHp+" HP");
      }
      if(slowed)return;
    }
  }
  // Offer first aid when healing did not reach a downed ally. Prefer the
  // creature with the fewest failures left before death.
  const rescue=!resume&&!completing&&allies.filter(x=>!x.currentHp&&dying(b,x.id)&&distance(a,x)<=5&&!blocked(b,a,x))
    .sort((x,y)=>(b.deathSaves?.[y.id]?.failures??0)-(b.deathSaves?.[x.id]?.failures??0))[0];
  // A movement interrupt or a committed delayed spell cannot grant
  // another action. Slow also ends this turn after a bonus action above.
  if(!resume&&!completing&&companionDouse(b,a,r,rescue?rescue.id:undefined))return;
  if(rescue){
    const template=NPC_CLASS_TEMPLATES[cls];
    const wis=template?getScaledAbilityScores(template.baseStats,template.primaryAbility,npc.level).wis:10;
    stabilize(b,r,npc.name,rescue,getAbilityMod(wis),a,hero);
    return;
  }
  let speed=resume?0:freeCompanionMovement(b,a.id,30,r.events);
  if(!resume&&stand(a.conditions,npc.name,r))speed-=15;
  let sneak=false;
  const attacks=slowed?1:getAttackCount(cls,npc.level);
  for(let i=0;i<attacks;i++){
    const threats=f.enemies.filter(t=>t.currentHp&&knownFoe(b,a,t,hero.id)).sort((x,y)=>distance(a,x)-distance(a,y)||x.currentHp-y.currentHp);
    // The cleric can pursue a located enemy with her equipped mace when
    // she cannot cast. She cannot infer the hex of a hidden creature.
    const cleric=cls==="cleric"&&!completing&&b.rules.edition==="2014";
    const silenced=cleric&&active(a.conditions).has("silenced");
    const reach=cls==="ranger"?150:cls==="wizard"?120:cleric&&!silenced?60:5;
    const visible=b.rules.edition==="2014"&&threats.find(x=>distance(a,x)<=reach&&!blocked(b,a,x)&&sees(b,a,x));
    const t=resume&&!i?threats.find(x=>x.id===resume.target):completing?threats.find(x=>x.id===completing.target):visible||threats.find(x=>!blocked(b,a,x))||threats[0];
    if(!t)return;
    const def=b.monsters.find(m=>m.id===t.id)!;
    const monster=MONSTER_REGISTRY[def.template];
    const useMace=cleric&&(silenced||!sees(b,a,t)||monster.damageImmunities.includes("radiant"));
    const range=cls==="ranger"?150:cls==="wizard"?120:cls==="cleric"&&!useMace?60:5;
    if(!i&&(resume||distance(a,t)>range||blocked(b,a,t))){
      const path=resume?.path??zonePath(b,a.id,firingPath(b,map,a,t,speed,range,hero.id),map,slowed&&!freedomMoving(b,a.id)?speed/2:speed);
      for(const [index,next] of path.entries()){
        if(resume&&active(a.conditions).has("restrained"))break;
        if(approachesFear(b,a,a.position,next,hero.id))break;
        if(!stepPastMonsters(b,hero,a,next,r)){
          const now=active(a.conditions);
          if(b.rules.edition==="2014"&&a.currentHp&&!cannotAct(now)&&now.has("prone"))break;
          return;
        }
        const prior=a.position;
        a.position=next;
        zoneEnter(b,hero,r,a.id,prior);
        const paused=b.ready?.spell==="cure wounds"&&healOnEntry(hero,b,a.id,prior,r,{path:path.slice(index+1),target:t.id});
        if(paused||!a.currentHp||cannotAct(active(a.conditions)))return;
        effect(r,npc.name+" moves to "+key(next));
        if(active(a.conditions).has("restrained"))break;
      }
    }
    const cover=coverBetween(b,a.position,t.position);
    if(cover==="total"){effect(r,def.name+" has total cover");return;}
    const seen=sees(b,a,t);
    const feet=distance(a,t),close=feet<=5;
    const thrown=!close&&["fighter","rogue"].includes(cls);
    if(feet>(thrown?20:range)){effect(r,npc.name+" cannot reach "+def.name);return;}
    const mace=cleric&&close&&(useMace||!seen);
    const weapon=npc.attacks[thrown||mace||(close&&cls==="ranger")?1:0];
    const ranged=!close||cls==="wizard";
    const magic=cls==="wizard"||cls==="cleric"&&!mace;
    // Existing Shield prevents every dart. Never change a spell already
    // committed under Slow, even if the target gained Shield meanwhile.
    const missile=cls==="wizard"&&tier&&seen&&(completing?completing.spell==="Magic Missile":
      (b.rules.edition!=="2014"||!active(t.conditions).has("shield"))&&
      (monster.damageImmunities.includes("fire")||t.currentHp<=9));
    if(magic&&b.rules.edition==="2014"&&active(a.conditions).has("silenced")){
      effect(r,npc.name+" cannot cast while silenced");return;
    }
    if(!completing){
      if(missile&&tier)spend(tier);
      if(slowed&&magic&&(cls!=="cleric"||seen)){
        const spell=missile?"Magic Missile":weapon.name;
        if(r.roll("Slow · "+spell+" delayed on 11+",20).total>=11){
          (b.companionCasts??={})[a.id]={spell,tier:missile&&tier?tier:0,target:t.id,round:b.round};
          reveal(b,a,hero.id,false);
          effect(r,"Slow · "+npc.name+" must spend the next action to complete "+spell);
          return;
        }
      }
    }
    if(magic&&b.rules.edition==="2014"&&(cls!=="cleric"||seen)){
      // A delayed spell opens this window only at completion. Conserve
      // counters for leveled spells or a cantrip threatening a finishing blow.
      const [dice,sides]=weapon.damage.split("d").map(Number);
      const threatened=t.currentHp+(t.temporaryHp??0)<=dice*(sides+1)/2;
      const priority=missile?!active(t.conditions).has("shield"):threatened&&
        !monster.damageImmunities.includes(cls==="wizard"?"fire":"radiant");
      if(priority&&enemyCounter(b,hero,missile?"Magic Missile":weapon.name,missile&&tier?tier:0,r,undefined,a)){
        reveal(b,a,hero.id,false);
        return;
      }
    }
    const parts:Part[]=[{name:weapon.name,dice:weapon.damage,magic,type:magic?(cls==="wizard"?"fire":"radiant"):damageType(weapon.name)}];
    let critical=false;
    if(cls==="cleric"&&!mace){
      if(!seen){effect(r,npc.name+" cannot see "+def.name);return;}
      reveal(b,a,hero.id,false);
      // Sacred Flame ignores partial cover.
      if(r.save(def.name,"dex",monster.savingThrows?.dex??getAbilityMod(monster.abilityScores.dex),8+weapon.toHit,t.conditions))continue;
    }else if(missile&&tier){
      reveal(b,a,hero.id,false);
      if(active(t.conditions).has("shield")||mageShield(b,hero,t,r))continue;
      if(b.rules.edition==="2014"){
        const dart=r.roll(npc.name+" · Magic Missile · force per dart",4,1,1).total;
        for(let i=1;i<=tier+2;i++)
          monsterDamage(b,t)(r,[{name:"Magic Missile · dart "+i,type:"force",magic:true,dice:String(dart)}],{});
        continue;
      }
      parts[0]={name:npc.name+" · Magic Missile",type:"force",magic:true,dice:(tier+2)+"d4+"+(tier+2)};
    }else{
      const vision=attackVision(b,a,t,hero.id);
      const attack=r.attack({...vision,castShield:()=>mageShield(b,hero,t,r),parry:ranged?undefined:vision.parry,actor:npc.name,target:def.name,weapon:weapon.name,ac:def.ac,close,cover,
        mods:[{name:"Attack",value:weapon.toHit}],inspire:inspiration(b,a,r),attacker:a.conditions,defender:t.conditions,
        advantages:[...consumeHelp(b,a.id,t.id),...(ranged?[]:flank(b,a,t,allies))],disadvantages:ranged&&f.enemies.some(e=>threatens(b,e,a))?["close range"]:[]});
      reveal(b,a,hero.id);
      if(!attack.hit)continue;
      critical=attack.critical;
      if(cls==="rogue"&&!sneak&&attack.mode!=="low"&&(attack.mode==="high"||allies.some(x=>
        x.id!==a.id&&x.currentHp&&distance(x,t)<=5&&!cannotAct(active(x.conditions))))){
        parts.push({name:"Sneak Attack",dice:Math.ceil(npc.level/2)+"d6",type:parts[0].type});sneak=true;
      }
    }
    monsterDamage(b,t)(r,parts,{critical});
    if(!magic&&!ranged)fireFormAlly(b,hero,a,t,r);
    if(!a.currentHp)return;
  }
}

export function encounterBoss(b:Battle,map:Terrain,hero:Character,r:Engine){
  return bossTurn(b,map,r,{
    heroId:hero.id,
    targets:()=>[heroActor(b),...b.frame.party],
    gustMount:path=>{
      if(!mountedSave(b,hero,r,"str",15,0))mountedPush(b,hero,r,path,(id,prior)=>zoneEnter(b,hero,r,id,prior));
    },
    movementTerrain:id=>spikeTerrain(b,map,id),
    entered:(id,prior,teleported)=>zoneEnter(b,hero,r,id,prior,teleported),
    attack:(a,t,w)=>monsterAttack(b,hero,a,t,w,r),
    save:(t,stat,dc,cover,condition)=>{
      const traits=t.id==="player"?(getRacialTraits(hero.subrace||hero.race)??getRacialTraits(hero.race)):null;
      if(condition&&t.id==="player"&&resolveCharacter(hero).conditionImmunities.includes(condition)){
        effect(r,hero.name+" · immune to "+condition);
        return true;
      }
      const boss=b.frame.enemies.find(a=>a.id===b.boss?.id);
      const danger=t.id==="player"&&stat==="dex"?dangerSense(hero,b,!!boss&&sees(b,t,boss)):undefined;
      const advantage=poisonSaveAdvantage(b.rules,t.conditions,condition)??
        (condition&&traits?.savingThrowAdvantage?.includes(condition)?hero.race+" · "+condition:danger);
      let bonus=wildSave(b,stat)??calculateSavingThrow(hero,stat);
      if(b.summons?.ids.includes(t.id))bonus=summonSave(b,t,stat)!;
      else if(t.id!=="player"){
        const npc=profile(b,t),cls=NPC_CLASS_TEMPLATES[npc.class.toLowerCase()];
        const stats=getScaledAbilityScores(cls.baseStats,cls.primaryAbility,npc.level);
        const key=stat as keyof typeof stats;
        bonus=getAbilityMod(stats[key])+(cls.savingThrows.includes(key)?getProficiencyBonus(npc.level):0);
      }
      const conditions=t.id==="player"?defenses(b,hero):t.conditions;
      return partySave(b,hero,r,t.id,nameOf(b,t),stat,bonus,dc,
        t.currentHp?conditions:[...conditions,tag("unconscious")],cover,advantage,condition);
    },
    damage:(t,name,dice,type,half)=>{
      if(dead(b,t.id))return;
      const pc=t.id==="player"?hero:profile(b,t);
      const levels=t.id==="player"?resolveCharacter(hero).levels:{[pc.class.toLowerCase()]:pc.level};
      if(name==="Chain Lightning"&&(levels.rogue>=7||levels.monk>=7)&&
        (b.rules.edition==="2014"||t.currentHp>0&&!cannotAct(active(t.conditions)))){
        effect(r,pc.name+" · Evasion");
        if(half)return;
        half=true;
      }
      if(t.id==="player"){
        hurtHero(b,hero,{attacker:"Lair",attack:name,dice,damageType:type,critical:false,ac:0,total:0,
          shield:null,dodge:false},false,r,half);
      }else{
        const hit=r.damage([{name,dice,type}],t,{half}),prior=t.currentHp;
        t.currentHp=Math.max(0,prior-wardLoss(b,t,r,hit.hpLoss));
        t.temporaryHp=hit.temporaryHp;
        if(!t.currentHp)fall(b,t.id,hit.hpLoss-prior,profile(b,t).maxHp,r,!prior);
      }
    }
  });
}

// The initial and end-of-turn saves use exactly the same character,
// Wild Shape, NPC or summoned beast modifiers.
export function partySlowSave(b:Battle,hero:Character,r:Engine,a:Actor,dc:number){
  const id=a.id;
  let bonus=wildSave(b,"wis")??calculateSavingThrow(hero,"wis");
  if(id!=="player"){
    const summoned=summonSave(b,a,"wis");
    if(summoned!==undefined)bonus=summoned;
    else{
      const npc=profile(b,a),template=NPC_CLASS_TEMPLATES[npc.class.toLowerCase()];
      const scores=getScaledAbilityScores(template.baseStats,template.primaryAbility,npc.level);
      bonus=getAbilityMod(scores.wis)+(template.savingThrows.includes("wis")?getProficiencyBonus(npc.level):0);
    }
  }
  const cunning=id==="player"&&(getRacialTraits(hero.race)?.gnomeCunning||
    hero.subrace&&getRacialTraits(hero.subrace)?.gnomeCunning);
  return partySave(b,hero,r,id,nameOf(b,a)+" · Slow","wis",bonus,dc,a.conditions,0,cunning?"Gnome Cunning":undefined);
}

// Repeat Slow's Wisdom save on the affected creature's own turn, before
// legendary actions. This can reopen reactions but never refunds one.
function endPartySlow(b:Battle,hero:Character,r:Engine,id:string){
  if(b.rules.edition!=="2014"||dead(b,id))return;
  const a=id==="player"?heroActor(b):b.frame.party.find(x=>x.id===id);
  if(!a||(!a.currentHp&&b.summons?.ids.includes(id)))return;
  const actor=id==="player"?b.frame:a;
  for(const slow of a.conditions){
    if(slow.id!=="slow"||slow.duration===0||!slow.saveDC||!partySlowSave(b,hero,r,a,slow.saveDC))continue;
    actor.conditions=actor.conditions.filter(c=>c!==slow);
    effect(r,"Slow ends for "+nameOf(b,a));
  }
}

// One command resolves one initiative entry. A pending hit retains the cursor
// on the attacker until the owner chooses a reaction. No second attack roll.
export function runActor(b:Battle,map:Terrain,hero:Character,c:Extract<Command,{kind:"counter"|"advance"|"react"|"opportunity"|"end"}>,die:Die){
  const order=b.initiative,f=b.frame,r=createResolver(die,{...defaults,...b.rules});
  const actor=order.combatants[order.currentIndex];
  const boss=encounterBoss(b,map,hero,r);
  const resumed=!!b.boss?.interrupt;
  if(c.kind==="end"){
    if(actor.type!=="player"||b.phase!=="player")throw new RangeError("Wait for your turn");
    loseDefenses(b,hero,r);
    if(b.rules.edition==="2014"&&b.delayedCast&&b.delayedCast.round<b.round){
      effect(r,"Slow · "+b.delayedCast.command.spell+" left unfinished · spell wasted");
      delete b.delayedCast;
    }
    finishRageTurn(b,hero,r);
    endClaws(b,hero,"player",r);
    endSurprise(f);
    primalEndTurn(b);
    if(b.effects)delete b.effects["arcane:metamagic"];
    if(b.effects?.countercharm&&b.effects.countercharm!==b.round){
      f.conditions=f.conditions.filter(c=>c.id!=="countercharm");
      delete b.effects.countercharm;
    }
    delete b.mobileTargets;
    delete b.disengaged;
    b.phase="others";effect(r,"Player ended turn");
  }else if(c.kind==="counter"){
    if(!b.counter||b.phase!=="reaction"||actor.id!==b.counter.caster)throw new RangeError("No spell pending");
    resolveCounter(b,hero,c.tier,r,c.shield);
    if(b.pending||b.counter||b.opportunity)return r.events;
  }else if(c.kind==="opportunity"){
    let choice=b.opportunity;
    if(!choice||b.phase!=="reaction"||actor.id!==choice.mover||b.reacted)
      throw new RangeError("No opportunity attack pending");
    const a=f.enemies.find(x=>x.id===actor.id)!;
    if(c.choice!=="cast"&&(c.spell!==undefined||c.tier!==undefined))throw new RangeError("Unexpected opportunity spell");
    let stopped=false;
    if(c.useSentinel){
      if(c.recipient!==undefined||c.choice!=="strike"||!choice.readied||!choice.afterAttack||!choice.sentinelAlternative||
        !a||!sentinelEligible(b,hero,a,choice.target))
        throw new RangeError("Sentinel alternative unavailable");
      choice=b.opportunity={sentinel:true,afterAttack:true,mover:a.id,name:choice.name,
        path:[],target:choice.target,weapon:choice.sentinelAlternative};
    }
    if(choice.sentinel&&(c.choice==="cast"||choice.readied||!choice.afterAttack||choice.target==="player"))
      throw new RangeError("Sentinel allows only a melee attack or pass");
    // A submitted recipient can only select a victim of this exact cast.
    // Older single-target prompts retain their original locked target.
    if(c.recipient!==undefined&&(c.choice!=="strike"||!choice.afterCast||
      choice.healing!=="allySpell"&&choice.healing!=="allySpellDown"||
      !choice.recipients?.some(t=>t.id===c.recipient)))
      throw new RangeError("Invalid readied healing recipient");
    if(choice.healing){
      if(c.choice==="cast"||b.rules.edition!=="2014")throw new RangeError("Invalid healing reaction");
      if(c.choice==="strike"){
        if(!choice.readied||b.ready?.spell!=="cure wounds"||b.ready.trigger!==choice.healing)
          throw new RangeError("Readied healing expired");
        const recipient=c.recipient??(choice.healing==="allyEntry"?choice.mover:choice.target);
        if(choice.healing==="allySpellDown"&&f.party.find(a=>a.id===recipient)?.currentHp!==0)
          throw new RangeError("Companion is no longer at 0 HP");
        releaseSpell(hero,b,recipient,r);
      }else effect(r,"Passed · reaction available");
    }else if(c.choice==="cast")warCaster(hero,b,c.spell,c.tier,r);
    else if(c.choice==="strike"){
      const expectedTrigger=choice.afterMove?"afterMove":choice.afterCast?"afterCast":choice.afterAttack?(choice.attackTrigger??"afterAttack"):undefined;
      if(choice.readied&&(!b.ready||b.ready.trigger!==expectedTrigger))
        throw new RangeError("Readied action expired");
      if(choice.readied&&b.ready?.spell)releaseSpell(hero,b,a.id,r);
      else{
        const hit=strikeLeavingEnemy(b,hero,a,r,die);
        if(hit&&!choice.readied&&!choice.sentinel&&b.rules.edition==="2014"&&resolveCharacter(hero).feats.has("sentinel")){
          stopped=true;
          effect(r,"Sentinel · "+choice.name+" has zero speed for the rest of this turn");
        }
        if(b.rules.edition==="2014"&&resolveCharacter(hero).levels.barbarian)(b.effects??={}).rageAttack=1;
      }
    }
    else effect(r,"Passed · reaction available");
    delete b.opportunity;
    b.phase="others";
    // Contact damage during the interrupt may have broken concentration.
    // Remove vanished allies before checking further reactions or targets.
    if(b.summons&&b.rules.edition==="2014"&&!f.focus)cleanupSummons(b,r.events,false,true);
    if(choice.healing==="allyEntry"){
      const ally=f.party.find(x=>x.id===actor.id);
      if(ally?.currentHp)companionTurn(b,map,hero,ally,r,undefined,choice);
    }else if(choice.afterAttack){
      // A prepared response has priority. Declining it still allows
      // Sentinel on the same attack before Multiattack resumes.
      if(c.choice==="pass"&&choice.readied&&offerSentinel(b,hero,a,choice.target,r))return r.events;
      continueAttacks(b,hero,r);
    }
    else if(!choice.afterCast&&a.currentHp){
      const terrain=enemyTerrain(b,map,a),spent=choice.movementSpent??0;
      // A Sentinel hit cancels this departure and prevents standing, but
      // leaves an action for any legal attack from the interrupted hex.
      const targetId=choice.target;const t=partyTargets(b).find(x=>x.id===targetId)??heroActor(b);
      moveEnemy(b,hero,a,t,stopped?[]:choice.path,r,terrain,spent,!choice.readied,!stopped&&choice.movementSpent!==undefined,choice.transitEntry);
    }
    if(b.pending||b.opportunity||b.counter)return r.events;
  }else if(c.kind==="react"){
    const p=b.pending,wasProne=active(f.conditions).has("prone");
    if(!p||b.phase!=="reaction"||!!b.reacted!==!!p.caughtMissile)throw new RangeError("No reaction pending");
    if(!p.caughtMissile&&c.choice!=="pass"&&!playerCanReact(b))throw new RangeError("Cannot react while incapacitated or unconscious");
    if(c.choice!=="rebuke"&&(c.tier!==undefined||c.innate!==undefined))throw new RangeError("Unexpected reaction tier");
    if(c.choice!=="return"&&c.target!==undefined)throw new RangeError("Unexpected reaction target");
    delete b.pending;
    if(p.caughtMissile){
      if(c.choice==="return")returnCaughtMissile(b,hero,p,r,c.target);
      else if(c.choice==="pass")effect(r,"Caught missile not returned");
      else throw new RangeError("Choose a return target or pass");
    }else if(p.rebuke){
      if(c.choice==="rebuke")rebuke(b,hero,p,c.tier,r,c.innate);
      else if(c.choice!=="pass")throw new RangeError("Damage already resolved");
    }else if(c.choice==="rebuke")throw new RangeError("No Hellish Rebuke pending");
    else if(c.choice==="deflect"||c.choice==="return")hurtHero(b,hero,p,false,r,false,{choice:c.choice,target:c.target});
    else if(c.choice==="duelist"){
      if(!p.duelist||duelistBonus(b,hero,p)!==p.duelist)throw new RangeError("Defensive Duelist unavailable");
      b.reacted=true;
      r.events.push({kind:"reaction",message:"Defensive Duelist · AC "+p.ac+" → "+(p.ac+p.duelist)+" for one attack · MISS"});
    }else if(c.choice==="shield"){
      const {shieldTier}=spellBudget(hero,b.rules.edition);
      if(b.wild||componentFailure(hero,b,"shield")||untrainedArmor(hero,b.rules.edition)||f.raging||active(f.conditions).has("silenced")||!p.shield||shieldTier!==p.shield)throw new RangeError("Shield slot unavailable. Choose another reaction or pass.");
      if(b.walk){
        const history=nextCast(b.rules.edition,f.casts,false,p.shield);
        if(!history)throw new RangeError("Casting limit reached");
        f.casts=history;
      }
      hero.spells=consumeBudget(hero,p.shield,b.rules.edition);
      // The triggering roll is already final. Commit the reaction before
      // the Mage can answer it and resolve damage only if Shield fails.
      b.reacted=true;
      const stopped=counterAttackShield(b,hero,r,p.shield,p.attackerId);
      reveal(b,f,hero.id,false);breakHiding(b);
      if(stopped){
        if(p.attack==="Web"&&p.attackerId&&b.monsters.some(m=>m.id===p.attackerId&&m.template==="spider"))
          webHit(b,"player",p.attackerId,r);
        else hurtHero(b,hero,p,false,r);
      }else{
        f.conditions.push({...tag("shield"),spellLevel:p.shield});
        r.events.push({kind:"reaction",message:"Shield · level "+p.shield+" slot · AC "+p.ac+" → "+(p.ac+5)+" · MISS"});
      }
    }else{
      if(c.choice==="dodge"&&!p.dodge)throw new RangeError("Uncanny Dodge unavailable");
      b.reacted=c.choice==="dodge";
      if(p.attack==="Web"&&p.attackerId&&b.monsters.some(m=>m.id===p.attackerId&&m.template==="spider"))
        webHit(b,"player",p.attackerId,r);
      else hurtHero(b,hero,p,!!b.reacted,r);
    }
    if(b.pending){
      if(b.walk&&!wasProne&&active(f.conditions).has("prone"))b.walk=[];
      return r.events;
    }
    if(b.walk){
      if(!wasProne&&active(f.conditions).has("prone"))b.walk=[];
      r.events.push(...walkHero(b,map,hero,die));
      return r.events;
    }
    b.phase="others";
    if(b.mountWalk&&actor.id===mountId&&b.mount?.independent){
      mountedCheck(b,hero,r);
      independentMountTurn(b,map,hero,r,(mount,next)=>stepPastMonsters(b,hero,mount,next,r));
    }else{
      if(afterAttack(b,hero,heroActor(b),r))return r.events;
      continueAttacks(b,hero,r);
    }
    if(b.pending||b.opportunity)return r.events;
  }else{
    if(!["opening","others"].includes(b.phase)||actor.type==="player")throw new RangeError("Not an automatic turn");
    effect(r,actor.name+"’s turn");
    if(f.hp&&(b.rules.edition==="2024"||resolveCharacter(hero).feats.has("alert")))endSurprise(f);
    b.spentReactions=b.spentReactions?.filter(id=>id!==actor.id);
    const a=[...f.enemies,...f.party].find(x=>x.id===actor.id);
    if(a&&actor.type==="companion"){
      expireCompanionShield(a);
      if(b.rules.edition==="2014")a.conditions=a.conditions.filter(c=>!shockStatus(c));
    }
    if(a&&actor.type==="enemy"){
      expireMageShield(a);
      rechargeWeb(b,a,r);
      if(b.rules.edition==="2014")a.conditions=a.conditions.filter(c=>
        !(c.id==="no_reactions"&&c.name==="Shocking Grasp"&&c.source===hero.id));
      // A cornered undead creature's Dodge expires on its own turn, even
      // when damage broke Turn Undead between initiative entries.
      a.conditions=a.conditions.filter(c=>c.source!=="cornered-undead");
      // Slow durations count caster turns. Remove its links before tick discards the marker.
      if(b.rules.edition==="2014"&&a.conditions.some(c=>c.id==="mage_slow"&&c.duration===1&&c.source===a.id))
        pruneEnemyFocus(a,r.events,true,b);
      const selfSpell=(s:Actor["conditions"][number])=>s.source===a.id&&s.spellLevel!==undefined;
      a.conditions=[...a.conditions.filter(c=>!selfSpell(c)),...tick(a.conditions.filter(selfSpell))];
      regenerate(b,a,r);
    }
    if(a&&actor.type==="companion"){
      startHeroism(b,actor.id,r.events);
      burnStart(b,hero,actor.id,r);
    }
    if(actor.id===mountId&&b.mount?.independent){
      mountedStart(b,hero,r,true);
      burnStart(b,hero,mountId,r);
      zoneStart(b,hero,r,mountId);
      independentMountTurn(b,map,hero,r,(mount,next)=>stepPastMonsters(b,hero,mount,next,r));
    }
    if(a)zoneStart(b,hero,r,actor.id);
    if(a&&!a.currentHp&&actor.type==="companion"&&!b.summons?.ids.includes(a.id)&&deathSave(b,a.id,r,hero)) a.currentHp=1;
    if(a){
      const surprised=b.rules.edition==="2014"&&active(a.conditions).has("surprised");
      const completing=actor.type==="enemy"?finishSlowedCast(b,hero,a,r):finishCompanionCast(b,map,hero,a,r);
      if(surprised)effect(r,actor.name+" is surprised · no movement or actions");
      else if(!completing&&a.currentHp&&!(actor.type==="enemy"&&escapeMage(b,hero,a,map,r))&&
        (cannotAct(active(a.conditions))||!escapeZone(b,hero,r,a.id)&&
          (actor.type!=="companion"||freedomMoving(b,a.id)||!escapeSpider(b,hero,r,a.id)))){
        if(actor.type==="enemy")enemyTurn(b,map,hero,a,r);
        else if(b.summons?.ids.includes(a.id))summonTurn(b,map,hero,a,r,next=>stepPastMonsters(b,hero,a,next,r));
        else companionTurn(b,map,hero,a,r);
      }
      endSurprise(a);
    }
    if(b.pending||b.opportunity||b.counter)return r.events;
  }
  if(b.ready?.completedCast&&afterCast(b,hero,heroActor(b),r))return r.events;
  loseDefenses(b,hero,r);
  if(!resumed){
    zoneEnd(b,hero,r,actor.id);
    if(b.mount?.independent?actor.id===mountId:actor.type==="player")mountedEnd(b,hero,r);
    if(b.effects?.fleeing)delete b.effects.fleeing;
    delete b.effects?.aggressive;
    delete b.effects?.nimbleEscape;
    if(actor.type==="enemy"){
      const a=f.enemies.find(x=>x.id===actor.id);
      if(a?.currentHp&&incorporeal(b,a)&&solidBarrier(b.sight,a.position)){
        monsterDamage(b,a)(r,[{name:"Incorporeal Movement · inside an object",type:"force",dice:"1d10"}],{});
      }
      const slow=a?.conditions.find(c=>c.id==="slow"&&c.source===hero.id&&c.duration!==0&&c.saveDC);
      if(b.rules.edition==="2014"&&slow&&a?.currentHp){
        const m=MONSTER_REGISTRY[b.monsters.find(x=>x.id===a.id)!.template];
        if(r.save(m.name+" · Slow","wis",m.savingThrows?.wis??getAbilityMod(m.abilityScores.wis),slow.saveDC!,a.conditions)){
          a.conditions=a.conditions.filter(c=>c!==slow);
          expireFocus(b,hero.id);
        }
      }
      const held=a?.conditions.find(c=>c.id==="hold_person");
      if(a?.currentHp&&held){
        const m=MONSTER_REGISTRY[b.monsters.find(x=>x.id===a.id)!.template];
        if(r.save(m.name,"wis",m.savingThrows?.wis??getAbilityMod(m.abilityScores.wis),held.saveDC??10,a.conditions)){
          a.conditions=a.conditions.filter(c=>c!==held);
          expireFocus(b,hero.id);
        }
      }
      const stun=a?.conditions.find(c=>c.id==="stunned"&&c.name.toLowerCase()==="power word stun");
      if(a?.currentHp&&stun){
        const m=MONSTER_REGISTRY[b.monsters.find(x=>x.id===a.id)!.template];
        if(r.save(m.name+" · Power Word Stun","con",m.savingThrows?.con??getAbilityMod(m.abilityScores.con),stun.saveDC??10,a.conditions))
          a.conditions=a.conditions.filter(c=>c!==stun);
      }
    }
    if(actor.type!=="enemy")endPartySlow(b,hero,r,actor.id);
    // The attack riders survive the caster's next start, but expire before
    // the legendary action taken immediately after that turn.
    if(actor.type==="player"&&b.rules.edition==="2014"){
      for(const foe of f.enemies)foe.conditions=foe.conditions.filter(s=>
        !((s.id==="chill_undead"||s.id==="guiding_bolt")&&s.source===hero.id&&s.duration===1));
    }
    // A reaction during this creature's own turn must survive this turn
    // end. A subsequent attack can still consume the penalty early.
    if(actor.type==="enemy"&&b.rules.edition==="2014"){
      const foe=f.enemies.find(e=>e.id===actor.id);
      if(foe)foe.conditions=foe.conditions.filter(s=>s.id!=="vicious_mockery"||s.duration!==-1)
        .map(s=>s.id==="vicious_mockery"&&s.duration===-2?{...s,duration:-1}:s);
    }
    if(actor.type==="companion"&&!dead(b,actor.id))endClaws(b,hero,actor.id,r);
    const ending=actor.type==="player"?heroActor(b):f.party.find(x=>x.id===actor.id);
    if(ending)expireBossEffects(ending);
    boss?.phases();
    if(actor.id!==b.boss?.id&&actor.isActive&&!defeated(b)&&!f.enemies.some(e=>e.id===b.boss?.id&&active(e.conditions).has("turned")))boss?.legendary();
    if(b.pending)return r.events;
  }else if(b.boss)delete b.boss.interrupt;
  cleanupSummons(b,r.events,false,true);
  // Hail lasts through the caster's following turn even if incapacitated.
  if(b.iceStorms){
    const left=b.iceStorms.filter(s=>s.round>=b.round||
      s.caster!==actor.id&&order.combatants.some(t=>t.id===s.caster));
    if(left.length<b.iceStorms.length)effect(r,"Ice Storm · hail melts");
    if(left.length)b.iceStorms=left;
    else delete b.iceStorms;
  }
  actor.hasActed=true;
  if(defeated(b)){
    b.phase="lost";effect(r,"The party has fallen.");return r.events;
  }
  // A dead elemental can still leave the party in initiative. Keep
  // advancing through start-of-turn damage and legal rescue actions.
  pruneBurning(b);
  if(!b.burning&&!f.enemies.some(a=>stillFighting(b,a))){b.phase="won";return r.events;}
  if(order.currentIndex===order.combatants.length-1){
    boss?.schedule();
    if(defeated(b)){b.phase="lost";return r.events;}
  }
  order.currentIndex=(order.currentIndex+1)%order.combatants.length;
  if(!order.currentIndex){
    b.round++;
    delete b.ambushed;
    for(const t of order.combatants)t.hasActed=false;
  }
  if(b.boss&&order.combatants[order.currentIndex].id===b.boss.id)delete b.boss.warCry;
  boss?.beforeTurn();
  if(defeated(b)){b.phase="lost";return r.events;}
  if(order.combatants[order.currentIndex].type==="player"){
    delete b.mobileTargets;b.phase="player";b.movement=0;b.dashes=0;b.slots=0;delete b.loadingShot;delete b.surged;delete b.attacked;delete b.reckless;b.sneak=false;b.reacted=false;
    f.action=f.conditions.some(c=>c.source==="inn-boss:Charm Gaze");
    if(f.action)effect(r,"Charm Gaze · action lost, movement and bonus action available");
    f.bonus=false;f.dodge=false;delete f.casts;
    if(b.ready?.spell)cancelReadiedSpell(b);
    delete b.help;delete b.ready;
    tickSummons(b,r);
    if(b.rules.edition==="2014"&&b.guardians){
      b.guardians=b.guardians.filter(g=>{
        if(--g.rounds>0)return true;
        effect(r,"Guardian of Faith expires at "+key(g.cells[0]));
        return false;
      });
      if(!b.guardians.length)delete b.guardians;
    }
    if(b.rules.edition==="2014"&&b.spiritualWeapon&&--b.spiritualWeapon.rounds<=0){
      delete b.spiritualWeapon;
      effect(r,"Spiritual Weapon expires");
    }
    const ward=agathys(b,hero)??(b.rules.edition==="2014"&&f.temp>0?
      f.conditions.find(c=>c.id==="false_life"&&c.source===hero.id&&c.duration>0):undefined);
    if(b.rules.edition==="2014")f.conditions=f.conditions.filter(c=>!shockStatus(c));
    endHeroismPools(b,hero.id,true);
    f.conditions=tickRound(b,f.conditions);
    for(const a of b.mountWards??[])a.conditions=tickRound(b,a.conditions);
    if(ward?.duration===1){
      f.temp=0;
      effect(r,(ward.id==="false_life"?"False Life":"Armor of Agathys")+" expires · remaining temporary HP lost");
    }
    startHeroism(b,"player",r.events);
    mountedStart(b,hero,r);
    if(!b.mount?.independent)burnStart(b,hero,mountId,r);
    burnStart(b,hero,"player",r);
    zoneStart(b,hero,r,"player");
    if(f.hp&&resolveCharacter(hero).feats.has("alert"))endSurprise(f);
    for(const e of [...f.enemies,...f.party]){
      const own=(s:Actor["conditions"][number])=>s.source===e.id&&s.spellLevel!==undefined;
      e.conditions=[...tickRound(b,e.conditions.filter(c=>!own(c))),...e.conditions.filter(own)];
    }
    if(f.raging){f.rageTurns=Math.max(0,(f.rageTurns??1)-1);f.raging=!!f.rageTurns&&!!f.hp;}
    expireFocus(b,hero.id);
    // Hex and the legacy Hunter's Mark can move only on a subsequent turn.
    delete b.effects?.markRecast;
    if(f.enemies.some(e=>e.currentHp===0&&e.conditions.some(s=>
      (s.id==="hunters_mark"||s.id==="hex")&&s.source===hero.id&&s.duration!==0)))
      (b.effects??={}).markRecast=1;
    if(b.rules.edition==="2014"&&f.hp>0&&2*f.hp<=b.maxHp){
      const sheet=resolveCharacter(hero);
      if(sheet.champion&&sheet.levels.fighter>=18){
        const gain=Math.min(b.maxHp-f.hp,5+getAbilityMod(hero.con));
        f.hp+=gain;
        effect(r,"Survivor · recovered "+gain+" HP");
      }
    }
    if(!f.hp&&deathSave(b,"player",r,hero))f.hp=1;
    if(b.rules.edition!=="2014"&&f.hp&&!active(f.conditions).has("surprised")&&stand(f.conditions,hero.name,r))b.movement=Math.floor(currentSpeed(b)/2);
    if(defeated(b))b.phase="lost";
    else effect(r,"Round "+b.round+(f.hp?" · Your turn":" · Unconscious · End turn to continue"));
  }else b.phase="others";
  return r.events;
}
