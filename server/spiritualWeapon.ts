import {fireFormHero} from "./fireForm";
import type {Character} from "@shared/schema";
import {getHexNeighbors,hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {getSpellcastingInfo} from "@shared/spellcasting";
import {charmedBy,key,playerSlowed,slowLimit,type Battle,type Command,type FeatureOption,type Frame} from "@shared/rulesEngine/battle";
import {active,cannotAct,grapplePenalty,type createResolver} from "@shared/rulesEngine/resolution";
import {coverBetween,crossesForce,requirePath} from "@shared/rulesEngine/cover";
import {declareAttack} from "@shared/rulesEngine/abilities";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {heroAttackVision,observer} from "./battleVision";
import {mageShield} from "./counterspell";
import {consumeHelp} from "./firstAid";
import {monsterDamage} from "./monsterDamage";
import {reveal} from "./opportunity";
import {breakHiding} from "./scoutFeatures";

type Cast=Extract<Command,{kind:"cast"}>;
type Engine=ReturnType<typeof createResolver>;
type Actor=Frame["enemies"][number];
type Terrain=Record<string,number>|undefined;
const label="Spiritual Weapon";

// The weapon floats. Bodies, ground hazards and difficult terrain do not
// impede it. Sight maps include non-walkable water and solid wall tiles.
function open(b:Battle,p:Hex,terrain:Terrain){
  // Sightless legacy boards infer open air from movement terrain. A
  // Guardian of Faith occupies the floor without walling off this path.
  if(!b.sight)return !terrain||!!terrain[key(p)]||!!b.guardians?.some(g=>g.cells.some(cell=>key(p)===key(cell)));
  const tile=b.sight.rows[p.r-b.sight.r]?.[p.q-b.sight.q];
  return !!tile&&tile!=="#";
}
function canStrike(b:Battle,from:Hex,a:Actor){
  return a.currentHp>0&&!charmedBy(b,b.frame,a.id)&&!(playerSlowed(b)&&b.attacked)&&
    hexDistance(from,a.position)<=1&&coverBetween(b,from,a.position)!=="total";
}

function strike(hero:Character,b:Battle,a:Actor,r:Engine){
  const {position,tier,source}=b.spiritualWeapon!;
  const def=b.monsters.find(m=>m.id===a.id)!;
  const ability=getSpellcastingInfo(source)?.spellcastingAbility??"INT";
  const mod=getAbilityMod(hero[ability.toLowerCase() as "int"|"wis"|"cha"]??10);
  const vision=heroAttackVision(b,hero,observer(b),a,true);
  declareAttack(b,r.events,a.id);
  // Reach and cover originate at the spectral weapon. The caster makes
  // the roll, so senses, prone and automatic criticals use the attacker.
  const hit=r.attack({...vision,actor:hero.name,weapon:label,target:def.name,ac:def.ac,
    cover:requirePath(b,position,a.position),close:hexDistance(b.position,a.position)<=1,
    castShield:()=>mageShield(b,hero,a,r),attacker:b.frame.conditions,defender:a.conditions,
    advantages:consumeHelp(b,"player",a.id),disadvantages:grapplePenalty(b.rules.edition,b.frame.conditions,a.id),
    mods:[{name:ability,value:mod},{name:"Proficiency",value:getProficiencyBonus(hero.level)},
      {name:"Equipment",value:resolveCharacter(hero).stats.spellAttackBonus}]});
  breakHiding(b);
  reveal(b,b.frame,hero.id);
  if(!hit.hit)return;
  const parts=[{name:label,dice:Math.floor(tier/2)+"d8",type:"force",magic:true}];
  if(a.conditions.some(s=>s.id==="hex"&&s.source===hero.id&&s.duration!==0))
    parts.push({name:"Hex",dice:"1d6",type:"necrotic",magic:true});
  monsterDamage(b,a)(r,parts,{critical:hit.critical,flat:[{name:ability,value:mod}]});
  fireFormHero(b,hero,a,r);
}

// Lock the destination and optional attack before payment. Installation
// is deferred until the spell survives Counterspell.
export function prepareSpiritualWeapon(hero:Character,b:Battle,c:Cast,terrain:Terrain,limit:number,source:string,rounds:number){
  const victim=b.frame.enemies.find(a=>a.id===c.target);
  const position=c.center??victim?.position;
  if(b.rules.edition!=="2014"||c.targets||!position||(!victim&&c.target!=="ground")||
      hexDistance(b.position,position)*5>limit||!open(b,position,terrain))
    throw new RangeError("Choose an open space within Spiritual Weapon range");
  requirePath(b,b.position,position);
  if(victim&&!canStrike(b,position,victim))throw new RangeError("Choose a valid enemy within 5 ft of Spiritual Weapon");
  return (r:Engine)=>{
    b.spiritualWeapon={position:{...position},tier:c.tier,source,rounds};
    r.events.push({kind:"effect",message:label+" appears at "+key(position)+" · "+rounds+" rounds"});
    if(victim)strike(hero,b,victim,r);
  };
}

type Choice={option:FeatureOption;position:Hex;victim?:Actor};
function choices(b:Battle,terrain:Terrain):Choice[]{
  const weapon=b.spiritualWeapon;
  if(!weapon||weapon.rounds<=0||b.rules.edition!=="2014"||b.frame.bonus||slowLimit(b,"Bonus")||
    !b.frame.hp||cannotAct(active(b.frame.conditions)))return [];
  const queue=[{position:weapon.position,steps:0}];
  const seen=new Set([key(weapon.position)]);
  const strikes:Choice[]=[],moves:Choice[]=[];
  // Recompute on each command. Follow the shortest open route, including
  // turns around solid barriers, at five feet per edge up to twenty feet.
  for(const {position,steps} of queue){
    const where=key(position),prefix="spiritual:"+where;
    const text=label+" · "+steps*5+" ft to "+where;
    for(const victim of b.frame.enemies){
      if(!canStrike(b,position,victim))continue;
      const name=b.monsters.find(m=>m.id===victim.id)?.name??victim.id;
      strikes.push({position,victim,option:{id:prefix+":"+victim.id,cost:"Bonus",
        label:text+" → "+name+" ("+key(victim.position)+")"}});
    }
    if(steps)moves.push({position,option:{id:prefix,cost:"Bonus",label:text+" · move only"}});
    if(steps===4)continue;
    for(const to of getHexNeighbors(position.q,position.r)){
      if(seen.has(key(to))||!open(b,to,terrain)||crossesForce(b,position,to))continue;
      seen.add(key(to));
      queue.push({position:to,steps:steps+1});
    }
  }
  return strikes.concat(moves);
}

export function spiritualOptions(_hero:Character,b:Battle,terrain?:Record<string,number>){
  return choices(b,terrain).map(c=>c.option);
}
export function runSpiritual(hero:Character,b:Battle,id:string,r:Engine,terrain?:Record<string,number>){
  const choice=choices(b,terrain).find(c=>c.option.id===id);
  if(!choice)throw new RangeError("Spiritual Weapon option unavailable");
  b.frame.bonus=true;
  b.spiritualWeapon!.position={...choice.position};
  r.events.push({kind:"effect",message:choice.option.label});
  if(choice.victim)strike(hero,b,choice.victim,r);
}
