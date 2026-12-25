import {hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {getAbilityMod} from "@shared/combatStats";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {coverBetween} from "@shared/rulesEngine/cover";
import type {Battle} from "@shared/rulesEngine/battle";
import type {createResolver} from "@shared/rulesEngine/resolution";
import {monsterDamage} from "./monsterDamage";

type Guardian=NonNullable<Battle["guardians"]>[number];

// The guardian occupies all its hexes. Attack along its clearest line
// within reach, including cover from bodies and intervening force walls.
function line(b:Battle,g:Guardian,to:Hex){
  let best:0|2|5|undefined;
  for(const from of g.cells){
    if(hexDistance(from,to)>2)continue;
    const cover=coverBetween(b,from,to);
    if(cover!=="total"&&(best===undefined||cover<best))best=cover;
  }
  return best;
}

// Moving within the radius can trigger, even if the creature started
// inside. Forced movement uses the active turn, not the mover's turn.
export function guardianStep(b:Battle,r:ReturnType<typeof createResolver>,id:string,prior:Hex){
  if(b.rules.edition!=="2014"||!b.guardians?.length)return;
  const a=b.frame.enemies.find(e=>e.id===id);
  if(!a?.currentHp||!hexDistance(prior,a.position))return;
  const turn=b.round+":"+b.initiative.combatants[b.initiative.currentIndex]?.id;
  let trigger:{g:Guardian;cover:0|2|5}|undefined;
  for(const g of b.guardians){
    if(g.rounds<=0||g.dealt>=60)continue;
    const cover=line(b,g,a.position);
    if(cover===undefined)continue;
    if(g.turn!==turn){
      g.turn=turn;
      g.entered=[];
    }
    if(g.entered?.includes(id))continue;
    (g.entered??=[]).push(id);
    // Resolve simultaneous castings once. Prefer the strongest DC,
    // then the newest casting. All have witnessed this first movement.
    if(!trigger||g.dc>=trigger.g.dc)trigger={g,cover};
  }
  if(!trigger)return;
  const {g,cover}=trigger;
  const def=b.monsters.find(m=>m.id===id)!;
  const monster=MONSTER_REGISTRY[def.template];
  const dex=monster.savingThrows?.dex??getAbilityMod(monster.abilityScores.dex);
  const saved=r.save(def.name,"dex",dex,g.dc,a.conditions,cover);
  const hit=monsterDamage(b,a)(r,[{name:"Guardian of Faith",type:"radiant",dice:"20",magic:true}],{half:saved});
  // Count actual damage, including damage taken by temporary HP. The
  // final hit resolves in full before the guardian disappears.
  g.dealt+=hit.total;
  r.events.push({kind:"effect",message:"Guardian of Faith · "+def.name+" · "+hit.total+
    " radiant · "+g.dealt+" dealt"+(g.dealt>=60?" · guardian vanishes":"")});
  if(g.dealt>=60){
    b.guardians=b.guardians.filter(other=>other!==g);
    if(!b.guardians.length)delete b.guardians;
  }
}
