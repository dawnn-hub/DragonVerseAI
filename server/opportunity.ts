import {needsBothHands} from "./grapple";
import {coverBetween,requirePath,visible} from "@shared/rulesEngine/cover";
import {hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {innParty} from "@shared/innParty";
import {MONSTER_REGISTRY} from "@shared/monsterRegistry";
import {getScaledAbilityScores,NPC_CLASS_TEMPLATES} from "@shared/npcCompanions";
import type {Battle,Frame} from "@shared/rulesEngine/battle";
import {active,cannotAct,damageType,type createResolver,type Part} from "@shared/rulesEngine/resolution";
import {meleeProfile,resolveStrike} from "@shared/rulesEngine/strike";
import type {Character} from "@shared/schema";

type Actor=Frame["party"][number];
type Engine=ReturnType<typeof createResolver>;

function canSeeAndReact(b:Battle,a:Actor,mover:Actor){
  if(!a.currentHp||b.spentReactions?.includes(a.id)||coverBetween(b,a.position,mover.position)==="total")return false;
  const ids=active(a.conditions),target=active(mover.conditions);
  if(cannotAct(ids)||["no_reactions","slow","surprised"].some(id=>ids.has(id)))return false;
  return visible(ids,target);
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

export function offerStrike(b:Battle,hero:Character,player:Actor,mover:Actor,path:Hex[],target:string,r:Engine){
  if(b.reacted||!canSeeAndReact(b,player,mover))return false;
  const weapon=meleeProfile(b.grip&&needsBothHands(hero)?{...hero,equipment:{},inventory:[]}:hero);
  if(!leaving(player,mover,path[0],weapon.reach))return false;
  const name=b.monsters.find(x=>x.id===mover.id)!.name;
  b.opportunity={mover:mover.id,name,path,target,weapon:weapon.name};
  b.phase="reaction";
  r.events.push({kind:"reaction",message:name+" is leaving your reach"});
  return true;
}

export function strikeLeavingEnemy(b:Battle,hero:Character,a:Actor,r:Engine,die:Parameters<typeof resolveStrike>[2]){
  const f=b.frame,def=b.monsters.find(x=>x.id===a.id)!;
  const attacker=b.grip&&needsBothHands(hero)?{...hero,equipment:{},inventory:[]}:hero;
  if(b.reacted||!f.hp||!a.currentHp||meleeProfile(attacker).name!==b.opportunity?.weapon)
    throw new RangeError("Reaction or weapon unavailable");
  // A different creature's turn has its own Sneak Attack allowance.
  const hit=resolveStrike(attacker,{battle:b.id,round:b.round,slot:0,...b.rules,
    playerCombatPosition:b.position,playerConditions:f.conditions,playerIsRaging:f.raging,
    allies:f.party.filter(x=>x.currentHp&&!cannotAct(active(x.conditions))).map(x=>x.position),
    hostiles:[],enemy:{...def,...a,specialResistances:[]}},die,false,true,requirePath(b,b.position,a.position));
  b.reacted=true;
  f.conditions=f.conditions.filter(s=>s.id!=="invisibility"&&s.id!=="true_strike");
  a.currentHp=hit.hp;a.temporaryHp=hit.temporaryHp;
  r.events.push({kind:"reaction",message:"Opportunity attack · "+hero.name},...hit.events);
}

export function companionReactions(b:Battle,mover:Actor,next:Hex,player:Actor,r:Engine){
  for(const a of b.frame.party){
    if(!mover.currentHp||!canSeeAndReact(b,a,mover)||!leaving(a,mover,next,5))continue;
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
    const attack=r.attack({actor:npc.name,target:def.name,weapon:weapon.name,ac:def.ac,close:true,
      mods:[{name:"Attack",value:weapon.toHit}],attacker:a.conditions,defender:mover.conditions});
    a.conditions=a.conditions.filter(s=>s.id!=="invisibility"&&s.id!=="true_strike");
    if(!attack.hit)continue;
    const type=damageType(weapon.name);
    const parts:Part[]=[{name:weapon.name,type,dice:weapon.damage}];
    if(cls==="rogue"&&attack.mode!=="low"&&(attack.mode==="high"||[player,...b.frame.party].some(x=>
      x.id!==a.id&&x.currentHp&&!cannotAct(active(x.conditions))&&hexDistance(x.position,mover.position)<=1)))
      parts.push({name:"Sneak Attack",type,dice:Math.ceil(npc.level/2)+"d6"});
    const result=r.damage(parts,{...def,...mover},{critical:attack.critical});
    mover.currentHp=Math.max(0,mover.currentHp-result.hpLoss);
    mover.temporaryHp=result.temporaryHp;
    if(!mover.currentHp)r.events.push({kind:"effect",message:def.name+" is defeated!"});
  }
}
