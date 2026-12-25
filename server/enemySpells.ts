import {wardLoss} from "./innDeathWardHit";
import type {Character} from "@shared/schema";
import {hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {getSpellEffect} from "@shared/spellcasting";
import {inArea} from "@shared/rulesEngine/area";
import {coverBetween,spread} from "@shared/rulesEngine/cover";
import {checkGrip} from "./grapple";
import {zoneEnter} from "./spellZones";
import {footprint} from "./zoneRestraints";
import {key,type Battle,type Frame} from "@shared/rulesEngine/battle";
import {active,type createResolver} from "@shared/rulesEngine/resolution";
import {observer,sees,approachesFear} from "./battleVision";
import {friendlyArea,iceStormDamage} from "./areaDamage";
import {mountActor,mountId,mountedHit} from "./mounted";
import {fall,heroActor,hurtHero,monsterAttack,partySlowSave,profile} from "./actorTurns";
import {companionMissileShield} from "./companionReactions";
import {legendaryHit} from "./innBossTurns";

type Actor=Frame["enemies"][number];
type Engine=ReturnType<typeof createResolver>;
type Plan={targets?:string[];spell:string;tier:number;center?:Hex;target?:string;targetName?:string};

// Inn AI policy, not a damage cap. Avoid an opening volley, friendly fire,
// aiming at downed adventurers or repeating a blast after a counter.
function blastSafe(b:Battle,a:Actor,spell:"fireball"|"iceStorm"){
  if(b.round<=1||b.effects?.["mage:"+a.id+":"+spell]||
    hexDistance(a.position,b.position)>(spell==="fireball"?30:60))return false;
  const around=spell==="fireball"?spread(b.sight,b.position,20,b):undefined;
  const exposed=(p:Hex)=>hexDistance(p,b.position)<=4&&
    (coverBetween(b,b.position,p)!=="total"||!!around?.(p));
  if(b.frame.enemies.some(e=>e.currentHp&&exposed(e.position)))return false;
  const allies=b.frame.party.filter(p=>exposed(p.position));
  if(b.frame.hp<=28||allies.some(p=>p.currentHp<=28))return false;
  return allies.some(p=>sees(b,a,p));
}

// Aim down the caster-to-hero axis. Use exactly the same cone for target
// selection and resolution. Unlike Fireball it cannot spread around a wall.
function coneFootprint(a:Actor,aim:Hex){
  const cone=getSpellEffect("Cone of Cold")!.areaOfEffect!;
  return (p:Hex)=>inArea(a.position,aim,p,cone);
}

function coldSafe(b:Battle,a:Actor){
  if(b.round<5||b.frame.hp<=36||hexDistance(a.position,b.position)>12)return false;
  const contains=coneFootprint(a,b.position);
  const exposed=(p:Hex)=>contains(p)&&coverBetween(b,a.position,p)!=="total";
  if(!exposed(b.position)||b.frame.enemies.some(e=>e.currentHp&&exposed(e.position)))return false;
  const allies=b.frame.party.filter(p=>exposed(p.position));
  return allies.every(p=>p.currentHp>36)&&allies.some(p=>sees(b,a,p));
}

// Only flee a live grapple or Web. In the Inn Entangle's vines remain
// attached until broken, so teleportation is no substitute for its check.
// Search in fixed axial order, never by object-key or insertion order.
export function escapeDestination(b:Battle,a:Actor,map:Record<string,number>,heroId?:string):Hex|undefined{
  const z=b.spellZone;
  const caught=b.grip?.target===a.id&&active(a.conditions).has("grappled");
  const webbed=z?.name==="web"&&a.conditions.some(c=>c.id==="restrained"&&c.source==="inn-zone"&&c.duration!==0);
  if(!caught&&!webbed)return;
  const taken=[b.position,...b.frame.enemies.map(t=>t.position),...b.frame.party.map(t=>t.position)];
  if(b.mount?.hp)taken.push(b.mount.position);
  // Escape toward a square with a viable follow-up before optimizing
  // distance. Don't let the Mage locate a hidden player by scoring hexes.
  const threats=[...(!b.effects?.hidden&&b.frame.hp?[heroActor(b)]:[]),...b.frame.party.filter(t=>t.currentHp)];
  let best=1,hasShot=false,dest:Hex|undefined;
  for(let dq=-6;dq<=6;dq++)for(let dr=-6;dr<=6;dr++){
    const p={q:a.position.q+dq,r:a.position.r+dr};
    if(hexDistance(p,a.position)>6||!map[key(p)]||taken.some(t=>key(t)===key(p)))continue;
    if(b.rules.edition==="2014"&&approachesFear(b,a,a.position,p,heroId))continue;
    const distance=threats.length?Math.min(...threats.map(t=>hexDistance(t.position,p))):hexDistance(a.position,p);
    if(distance<=1||!sees(b,a,{id:"destination",conditions:[],position:p}))continue;
    if(z&&(["web","entangle"].includes(z.name)&&footprint(z,p)||
      ["moonbeam","flaming sphere"].includes(z.name)&&hexDistance(z.center,p)<=1||
      ["cloud of daggers","create bonfire"].includes(z.name)&&key(z.center)===key(p)||
      z.name==="spirit guardians"&&hexDistance(b.position,p)<=3))continue;
    const shot=threats.some(t=>hexDistance(t.position,p)<=24&&coverBetween(b,p,t.position)!=="total"&&
      sees(b,{...a,position:p},t));
    if(hasShot&&!shot||hasShot===shot&&distance<=best)continue;
    hasShot=shot;best=distance;dest=p;
  }
  return dest;
}

// Pick visible creatures in stable party order. A delayed cast may lose
// targets as they leave the original cube, but never picks replacements.
function slowTargets(b:Battle,a:Actor,center:Hex,chosen?:string[]){
  if(hexDistance(a.position,center)>24||coverBetween(b,a.position,center)==="total")return [];
  const cube=getSpellEffect("Slow")!.areaOfEffect!;
  return [heroActor(b),...b.frame.party].filter(t=>t.currentHp>0&&
    (!chosen||chosen.includes(t.id))&&!active(t.conditions).has("slow")&&
    !(t.id==="player"&&b.effects?.hidden)&&sees(b,a,t)&&
    inArea(a.position,center,t.position,cube)&&coverBetween(b,center,t.position)!=="total")
    .slice(0,6).map(t=>t.id);
}

// The target and center are locked when a slowed cast starts. A Mage
// abandons an unsafe blast rather than redirecting it onto a new target.
export function stillLegal(b:Battle,a:Actor,plan:Plan){
  const {spell,center}=plan;
  if(spell==="Mage Armor"||spell==="Greater Invisibility")return true;
  const shock=spell==="Shocking Grasp";
  if(shock&&(b.rules.edition!=="2014"||!b.effects?.["mage:"+a.id+":shockPrepared"]||plan.tier!==0))return false;
  if(spell==="Magic Missile"||spell==="Fire Bolt"||shock){
    const t=plan.target===mountId?mountActor(b):plan.target?b.frame.party.find(p=>p.id===plan.target):heroActor(b);
    return !!t?.currentHp&&!(t.id==="player"&&b.effects?.hidden)&&hexDistance(a.position,t.position)<=(shock?1:24)&&
      coverBetween(b,a.position,t.position)!=="total"&&sees(b,a,t);
  }
  if(!center)return false;
  if(spell==="Slow")return !!plan.targets?.length&&slowTargets(b,a,center,plan.targets).length>0;
  const cone=spell==="Cone of Cold",fire=spell==="Fireball";
  if(!cone&&(hexDistance(a.position,center)>(fire?30:60)||coverBetween(b,a.position,center)==="total"))return false;
  const around=fire?spread(b.sight,center,20,b):undefined;
  const contains=cone?coneFootprint(a,center):(p:Hex)=>hexDistance(p,center)<=4;
  return !b.frame.enemies.some(t=>t.currentHp&&contains(t.position)&&
    (coverBetween(b,cone?a.position:center,t.position)!=="total"||around?.(t.position)));
}

export function planEnemySpell(b:Battle,a:Actor,available:(tier:number)=>boolean):Plan|undefined{
  const ids=active(a.conditions);
  if(b.rules.edition==="2014"){
    if(b.round===3&&available(1)&&!ids.has("mage_armor"))return {spell:"Mage Armor",tier:1};
    if(b.round===4&&available(4)&&!ids.has("mage_slow")&&!ids.has("greater_invisibility")&&!ids.has("faerie_fire"))
      return {spell:"Greater Invisibility",tier:4};
  }
  const seesHero=!b.effects?.hidden&&b.frame.hp>0&&coverBetween(b,a.position,b.position)!=="total"&&sees(b,a,observer(b));
  // Prefer one control attempt to an unsafe Fireball. Never open with
  // control, never target an unseen hero, and keep one shared tier-3 pool.
  if(seesHero&&b.rules.edition==="2014"&&b.round===2&&available(3)&&
    b.effects?.["mage:"+a.id+":slowPrepared"]&&!ids.has("greater_invisibility")&&!ids.has("mage_slow")&&
    !blastSafe(b,a,"fireball")){
    const targets=slowTargets(b,a,b.position);
    if(targets.length)return {spell:"Slow",tier:3,center:{...b.position},targets};
  }
  const lastBlast=b.effects?.["mage:"+a.id+":lastBlast"]??0;
  if(seesHero&&b.rules.edition==="2014"&&b.round>lastBlast+1){
    if(available(5)&&coldSafe(b,a))return {spell:"Cone of Cold",tier:5,center:{...b.position}};
    if(available(3)&&blastSafe(b,a,"fireball"))return {spell:"Fireball",tier:3,center:{...b.position}};
    if(available(4)&&blastSafe(b,a,"iceStorm"))return {spell:"Ice Storm",tier:4,center:{...b.position}};
  }

  const tier=(b.round===2?[4,1,2]:[1,2,4]).find(available);
  const player=seesHero&&hexDistance(a.position,b.position)<=24;
  if(b.rules.edition!=="2014")return player&&tier?{spell:"Magic Missile",tier}:undefined;
  // Prefer missiles against an unprotected creature. Save fourth-level
  // slots after the second round and never waste a volley into Shield.
  const mount=mountActor(b);
  const distance=(p:Actor)=>hexDistance(p.position,a.position);
  const allies=[...b.frame.party,...(mount?[mount]:[])].filter(p=>p.currentHp>0&&distance(p)<=24&&
    coverBetween(b,a.position,p.position)!=="total"&&sees(b,a,p)).sort((x,y)=>distance(x)-distance(y));
  const candidates=player?[heroActor(b),...allies]:allies;
  const exposed=candidates.find(t=>!active(t.conditions).has("shield"));
  // Inn tactic: disrupt a nearby opponent before using ranged attacks.
  // Shield still raises AC against a touch attack, but cannot negate it
  // automatically the way it negates Magic Missile.
  const touch=b.effects?.["mage:"+a.id+":shockPrepared"]&&
    candidates.find(t=>t.id!==mountId&&distance(t)<=1&&!active(t.conditions).has("no_reactions"));
  const target=touch||exposed||candidates[0];
  if(!target)return;
  const missile=tier!==undefined&&!!exposed&&(tier<4||b.round===2);
  const attack=touch?{spell:"Shocking Grasp",tier:0}:missile?{spell:"Magic Missile",tier}:{spell:"Fire Bolt",tier:0};
  if(target.id==="player")return attack;
  const targetName=target.id===mountId?b.mount!.name:b.initiative.combatants.find(t=>t.id===target.id)?.name;
  return {...attack,target:target.id,targetName:targetName??target.id};
}

// Resolve only after reactions. This function never consumes another slot
// and never selects a new target when a saved encounter is resumed.
export function applyEnemySpell(b:Battle,hero:Character,a:Actor,plan:Plan,r:Engine){
  const {tier,spell,center}=plan;
  if(spell==="Slow"&&center&&plan.targets&&b.rules.edition==="2014"){
    const targets=slowTargets(b,a,center,plan.targets);
    applyMageSlow(b,hero,a,r,tier,targets);
    if([b.frame,...b.frame.party].some(t=>t.conditions.some(c=>c.id==="slow"&&c.source===a.id&&c.duration===-1))){
      a.conditions.push({id:"mage_slow",name:"Slow",source:a.id,spellLevel:tier,duration:10});
      r.events.push({kind:"effect",message:"Mage · concentrating on Slow"});
    }
    return;
  }
  if(spell==="Misty Step"&&center&&b.rules.edition==="2014"){
    const prior=a.position;
    a.position={...center};
    checkGrip(b,r.events);
    zoneEnter(b,hero,r,a.id,prior,true);
    r.events.push({kind:"effect",message:"Mage · Misty Step to "+key(center)});
    return;
  }
  if(spell==="Mage Armor"||spell==="Greater Invisibility"){
    const armor=spell==="Mage Armor",id=armor?"mage_armor":"greater_invisibility";
    a.conditions=a.conditions.filter(c=>c.id!==id);
    a.conditions.push({id,name:spell,source:a.id,duration:armor?4800:10,spellLevel:tier,...(armor?{mageArmorAC:15}:{})});
    r.events.push({kind:"effect",message:"Mage · "+spell+(armor?" · AC 15":" · concentrating")});
    return;
  }
  if(spell==="Ice Storm"&&center&&b.rules.edition==="2014"){
    const {total,parts}=iceStormDamage(r,tier);
    (b.iceStorms??=[]).push({caster:a.id,center:{...center},round:b.round});
    r.events.push({kind:"effect",message:"Ice Storm · difficult terrain within 20 ft of "+key(center)+" until the end of the Mage’s next turn"});
    friendlyArea(b,hero,r,getSpellEffect(spell)!,total,14,spell,center,p=>hexDistance(p,center)<=4,
      undefined,undefined,undefined,"Mage",a.id,parts);
    return;
  }
  if((spell==="Fireball"||spell==="Cone of Cold")&&center){
    const area=getSpellEffect(spell)!,fireball=spell==="Fireball";
    const damage=r.roll("Mage · "+spell,area.damage!.sides,area.damage!.dice).total;
    const origin=fireball?center:a.position;
    const contains=fireball?(p:Hex)=>hexDistance(p,center)<=4:coneFootprint(a,center);
    friendlyArea(b,hero,r,area,damage,14,spell,origin,contains,
      fireball?spread(b.sight,center,20,b):undefined,undefined,undefined,"Mage",a.id);
    return;
  }
  const target=plan.target===mountId?mountActor(b):plan.target?b.frame.party.find(p=>p.id===plan.target):undefined;
  if(plan.target&&!target)throw new RangeError("Missing enemy spell target");
  if(spell==="Shocking Grasp"&&tier===0&&b.rules.edition==="2014"){
    monsterAttack(b,hero,a,target??heroActor(b),{
      name:spell,toHit:6,range:{type:"melee",normal:5},reach:5,damage:"2d8",damageType:"lightning"
    },r);
    return;
  }
  if(spell==="Fire Bolt"&&tier===0&&b.rules.edition==="2014"){
    // The 2014 Mage is a ninth-level caster. Reuse the attack pipeline
    // for cover, adjacent threats, natural 20s and post-hit reactions.
    monsterAttack(b,hero,a,target??heroActor(b),{
      name:spell,toHit:6,range:{type:"ranged",normal:120},damage:"2d10",damageType:"fire"
    },r);
    return;
  }
  if(spell!=="Magic Missile")throw new RangeError("Invalid pending enemy spell");
  if(target?companionMissileShield(b,hero,r,target):active(b.frame.conditions).has("shield")){
    r.events.push({kind:"effect",message:"Shield blocks all Magic Missiles"});
    return;
  }
  const damage=r.roll("Magic Missile · force per dart",4,1,1).total;
  if(target?.id===mountId){
    // Magic Missile has no attack roll. Redirection applies only to attacks.
    // A single target takes the entire simultaneous volley before falling.
    const hit=r.damage([{name:spell,dice:String(damage*(tier+2)),type:"force",magic:true}],target);
    mountedHit(b,hero,r,hit.hpLoss);
    return;
  }
  for(let i=1;i<=tier+2;i++){
    const attack="Magic Missile · dart "+i;
    if(target){
      const prior=target.currentHp;
      const hit=r.damage([{name:attack,dice:String(damage),type:"force",magic:true}],target);
      target.currentHp=Math.max(0,prior-wardLoss(b,target,r,hit.hpLoss));
      target.temporaryHp=hit.temporaryHp;
      legendaryHit(b,target,attack,prior-target.currentHp,r);
      if(!target.currentHp)fall(b,target.id,hit.hpLoss-prior,profile(b,target).maxHp,r,!prior);
      continue;
    }
    // All darts land simultaneously. Offer a single response after the volley.
    hurtHero(b,hero,{attackerId:i===tier+2?a.id:undefined,attacker:"Mage",attack,ac:0,total:0,critical:false,
      shield:null,dodge:false,dice:String(damage),damageType:"force"},false,r);
  }
}

// Plan selection already fixed the cube and creatures. Each party member
// saves separately. Same-name penalties use one active id, but the sources
// stay distinct so a dispel or concentration loss removes only its own Slow.
export function applyMageSlow(b:Battle,hero:Character,a:Actor,r:Engine,tier:number,targets:string[]){
  if(b.rules.edition!=="2014")return;
  for(const id of new Set(targets.slice(0,6))){
    const target=id==="player"?heroActor(b):b.frame.party.find(x=>x.id===id);
    if(!target?.currentHp||partySlowSave(b,hero,r,target,14))continue;
    const holder=id==="player"?b.frame:target;
    holder.conditions=holder.conditions.filter(c=>c.id!=="slow"||c.source!==a.id);
    holder.conditions.push({id:"slow",name:"Slow",spellLevel:tier,source:a.id,duration:-1,saveDC:14,saveType:"wis"});
    const label=b.initiative.combatants.find(x=>x.id===id)?.name??id;
    r.events.push({kind:"effect",message:"Mage · Slow affects "+label});
  }
}
