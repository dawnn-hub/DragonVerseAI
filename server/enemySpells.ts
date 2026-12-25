import type {Character} from "@shared/schema";
import {hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {getSpellEffect} from "@shared/spellcasting";
import {inArea} from "@shared/rulesEngine/area";
import {coverBetween,spread} from "@shared/rulesEngine/cover";
import type {Battle,Frame} from "@shared/rulesEngine/battle";
import {active,type createResolver} from "@shared/rulesEngine/resolution";
import {observer,sees} from "./battleVision";
import {friendlyArea} from "./areaDamage";
import {fall,hurtHero,profile} from "./actorTurns";
import {companionMissileShield} from "./companionReactions";
import {legendaryHit} from "./innBossTurns";

type Actor=Frame["enemies"][number];
type Engine=ReturnType<typeof createResolver>;
type Plan={spell:string;tier:number;center?:Hex;target?:string;targetName?:string};

// Inn AI policy, not a damage cap. Avoid an opening volley, friendly fire,
// aiming at downed adventurers or repeating a blast after a counter.
function fireballSafe(b:Battle,a:Actor){
  if(b.round<=1||b.effects?.["mage:"+a.id+":fireball"]||hexDistance(a.position,b.position)>30)return false;
  const around=spread(b.sight,b.position,20,b);
  const exposed=(p:Hex)=>hexDistance(p,b.position)<=4&&
    (coverBetween(b,b.position,p)!=="total"||around(p));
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

export function planEnemySpell(b:Battle,a:Actor,available:(tier:number)=>boolean):Plan|undefined{
  const ids=active(a.conditions);
  if(b.rules.edition==="2014"){
    if(b.round===3&&available(1)&&!ids.has("mage_armor"))return {spell:"Mage Armor",tier:1};
    if(b.round===4&&available(4)&&!ids.has("greater_invisibility")&&!ids.has("faerie_fire"))
      return {spell:"Greater Invisibility",tier:4};
  }
  const seesHero=!b.effects?.hidden&&b.frame.hp>0&&coverBetween(b,a.position,b.position)!=="total"&&sees(b,a,observer(b));
  const lastBlast=b.effects?.["mage:"+a.id+":lastBlast"]??0;
  if(seesHero&&b.rules.edition==="2014"&&b.round>lastBlast+1){
    if(available(5)&&coldSafe(b,a))return {spell:"Cone of Cold",tier:5,center:{...b.position}};
    if(available(3)&&fireballSafe(b,a))return {spell:"Fireball",tier:3,center:{...b.position}};
  }

  const tier=(b.round===2?[4,1,2]:[1,2,4]).find(available);
  if(!tier)return;
  const missile={spell:"Magic Missile",tier};
  const player=seesHero&&hexDistance(a.position,b.position)<=24;
  if(b.rules.edition!=="2014")return player?missile:undefined;
  if(player&&!active(b.frame.conditions).has("shield"))return missile;
  const distance=(p:Actor)=>hexDistance(p.position,a.position);
  const ally=b.frame.party.filter(p=>p.currentHp>0&&distance(p)<=24&&
    !active(p.conditions).has("shield")&&coverBetween(b,a.position,p.position)!=="total"&&sees(b,a,p)).sort((x,y)=>distance(x)-distance(y))[0];
  if(ally)return {...missile,target:ally.id,targetName:b.initiative.combatants.find(t=>t.id===ally.id)?.name??ally.id};
  if(player)return missile;
}

// Resolve only after reactions. This function never consumes another slot
// and never selects a new target when a saved encounter is resumed.
export function applyEnemySpell(b:Battle,hero:Character,a:Actor,plan:Plan,r:Engine){
  const {tier,spell,center}=plan;
  if(spell==="Mage Armor"||spell==="Greater Invisibility"){
    const armor=spell==="Mage Armor",id=armor?"mage_armor":"greater_invisibility";
    a.conditions=a.conditions.filter(c=>c.id!==id);
    a.conditions.push({id,name:spell,source:a.id,duration:armor?4800:10,spellLevel:tier,...(armor?{mageArmorAC:15}:{})});
    r.events.push({kind:"effect",message:"Mage · "+spell+(armor?" · AC 15":" · concentrating")});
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
  if(spell!=="Magic Missile")throw new RangeError("Invalid pending enemy spell");
  const target=plan.target?b.frame.party.find(p=>p.id===plan.target):undefined;
  if(plan.target&&!target)throw new RangeError("Missing Magic Missile target");
  if(target?companionMissileShield(b,hero,r,target):active(b.frame.conditions).has("shield")){
    r.events.push({kind:"effect",message:"Shield blocks all Magic Missiles"});
    return;
  }
  const damage=r.roll("Magic Missile · force per dart",4,1,1).total;
  for(let i=1;i<=tier+2;i++){
    const attack="Magic Missile · dart "+i;
    if(target){
      const prior=target.currentHp;
      const hit=r.damage([{name:attack,dice:String(damage),type:"force",magic:true}],target);
      target.currentHp=Math.max(0,prior-hit.hpLoss);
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
