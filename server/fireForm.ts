import {hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import type {Character} from "@shared/schema";
import type {Battle,Frame} from "@shared/rulesEngine/battle";
import type {createResolver} from "@shared/rulesEngine/resolution";
import {hurtHero} from "./actorTurns";

type Enemy=Frame["enemies"][number];

// Check after a confirmed melee hit, even a killing blow. The attacker,
// not the weapon tip or the spell's origin, must be within five feet.
export function fireFormContact(b:Battle,from:Hex,target:Enemy){
  return b.rules.edition==="2014"&&b.monsters?.some(m=>m.id===target.id&&m.template==="fire_elemental")&&
    hexDistance(from,target.position)<=1;
}

export function fireFormHero(b:Battle,hero:Character,target:Enemy,r:ReturnType<typeof createResolver>){
  if(!fireFormContact(b,b.position,target))return;
  // Passive contact isn't a second attack. No Shield, critical damage or
  // Armor of Agathys. Use the usual fire defenses, concentration and falls.
  hurtHero(b,hero,{attacker:"Fire Elemental",attack:"Fire Form",dice:"1d10",damageType:"fire",
    ac:0,total:0,shield:null,dodge:false,critical:false},false,r);
}
