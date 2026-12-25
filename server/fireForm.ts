import {hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import type {Character} from "@shared/schema";
import type {Battle,Frame} from "@shared/rulesEngine/battle";
import type {createResolver} from "@shared/rulesEngine/resolution";
import {openWater} from "@shared/rulesEngine/cover";
import {fireDamageAlly,heroActor,hurtHero} from "./actorTurns";
import {monsterDamage} from "./monsterDamage";
import {mountActor,mountId} from "./mounted";
import {dead} from "./firstAid";

type Enemy=Frame["enemies"][number];
type Engine=ReturnType<typeof createResolver>;

// Multiple Touch hits share a single ongoing fire. It outlives the
// elemental and is independent of spell zones, spells and concentration.
export function ignite(b:Battle,id:string,r:Engine){
  if(b.rules.edition!=="2014"||b.burning?.includes(id))return;
  (b.burning??=[]).push(id);
  const name=id===mountId?b.mount?.name:b.initiative.combatants.find(t=>t.id===id)?.name;
  r.events.push({kind:"effect",message:(name??id)+" ignites · 1d10 fire at turn start until doused"});
}

// A stable or dying recruit can still be harmed. Only death, removal or
// the disappearance of a spirit takes it out of the dousing order.
export function pruneBurning(b:Battle){
  if(!b.burning)return;
  b.burning=b.burning.filter(id=>{
    if(b.rules.edition!=="2014"||dead(b,id))return false;
    if(id==="player")return true;
    if(id===mountId)return !!b.mount?.hp;
    return b.frame.party.some(a=>a.id===id&&(a.currentHp>0||!b.summons?.ids.includes(id)));
  });
  if(!b.burning.length)delete b.burning;
}

export function burnStart(b:Battle,hero:Character,id:string,r:Engine){
  if(b.rules.edition!=="2014"||!b.burning?.includes(id)||dead(b,id))return;
  const attack="Burning";
  if(id==="player"){
    hurtHero(b,hero,{attacker:"Fire Elemental",attack,dice:"1d10",damageType:"fire",
      ac:0,total:0,shield:null,dodge:false,critical:false},false,r);
    return;
  }
  const ally=id===mountId?mountActor(b):b.frame.party.find(a=>a.id===id);
  if(ally&&(ally.currentHp||!b.summons?.ids.includes(id)))fireDamageAlly(b,hero,ally,attack,r);
}

// Check after a confirmed melee hit, even a killing blow. The attacker,
// not the weapon tip or the spell's origin, must be within five feet.
export function fireFormContact(b:Battle,from:Hex,target:Enemy){
  return hasFireForm(b,target.id)&&hexDistance(from,target.position)<=1;
}

export function hasFireForm(b:Battle,id:string){
  return b.rules.edition==="2014"&&b.monsters.some(m=>m.id===id&&m.template==="fire_elemental");
}

export function canEnterWater(b:Battle,id:string,destination:Hex){
  return hasFireForm(b,id)&&openWater(b.sight,destination);
}

// A paid or forced edge represents five feet of travel into its destination.
// Apply the flat cold packet before checking Fire Form contact. Merely being
// in water, or being placed there without traversing an edge, does no damage.
export function fireFormStep(b:Battle,hero:Character,elemental:Enemy,prior:Hex,r:Engine){
  if(!elemental.currentHp||!hasFireForm(b,elemental.id)||hexDistance(prior,elemental.position)!==1)return;
  if(openWater(b.sight,elemental.position)){
    monsterDamage(b,elemental)(r,[{name:"Water Susceptibility",dice:"1",type:"cold"}],{});
  }
  fireFormEntry(b,hero,elemental,prior,r);
}

export function fireFormEntry(b:Battle,hero:Character,elemental:Enemy,prior:Hex,r:Engine){
  if(!elemental.currentHp||!hasFireForm(b,elemental.id)||!hexDistance(prior,elemental.position))return;
  const mount=mountActor(b);
  const sameHex=[heroActor(b),...b.frame.party,...(mount?[mount]:[])].filter(a=>
    hexDistance(a.position,elemental.position)===0&&!dead(b,a.id)&&(a.currentHp||!b.summons?.ids.includes(a.id)));
  if(!sameHex.length)return;
  const turn=b.round+":"+b.initiative.combatants[b.initiative.currentIndex].id;
  if(b.fireFormEntries?.turn!==turn)b.fireFormEntries={turn,targets:{}};
  const struck=b.fireFormEntries.targets[elemental.id]??=[];
  for(const target of sameHex){
    if(struck.includes(target.id)||b.summons?.ids.includes(target.id)&&!b.frame.focus)continue;
    struck.push(target.id);
    ignite(b,target.id,r);
    if(target.id==="player"){
      hurtHero(b,hero,{attacker:"Fire Elemental",attack:"Fire Form · entry",dice:"1d10",damageType:"fire",
        ac:0,total:0,shield:null,dodge:false,critical:false},false,r);
    }else fireDamageAlly(b,hero,target,"Fire Form · entry",r);
  }
}

export function fireFormHero(b:Battle,hero:Character,target:Enemy,r:ReturnType<typeof createResolver>){
  if(!fireFormContact(b,b.position,target))return;
  // Passive contact isn't a second attack. No Shield, critical damage or
  // Armor of Agathys. Use the usual fire defenses, concentration and falls.
  hurtHero(b,hero,{attacker:"Fire Elemental",attack:"Fire Form",dice:"1d10",damageType:"fire",
    ac:0,total:0,shield:null,dodge:false,critical:false},false,r);
}
