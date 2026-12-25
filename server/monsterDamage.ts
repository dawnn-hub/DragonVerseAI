import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {getAbilityMod} from "@shared/combatStats";
import type {Battle,Frame} from "@shared/rulesEngine/battle";
import {active,cannotAct,type createResolver,type DamageOptions,type Part,type Trace} from "@shared/rulesEngine/resolution";

type Engine=ReturnType<typeof createResolver>;
type Actor=Frame["enemies"][number];

// The Mage currently concentrates only on its own Greater Invisibility.
const mageFocus=(a:Actor)=>a.conditions.find(c=>c.source===a.id&&c.id==="greater_invisibility"&&c.duration!==0);
export function pruneEnemyFocus(a:Actor,events:Trace,failed=false){
  const focus=mageFocus(a);
  if(!focus||!failed&&a.currentHp&&!cannotAct(active(a.conditions)))return;
  a.conditions=a.conditions.filter(s=>s!==focus);
  events.push({kind:"effect",message:"Mage · concentration broken · "+focus.name});
}

// The attack, spell or reaction owns its dice stream. Resolve survival
// before the caller can declare a kill, end combat or issue a receipt.
export function monsterDamage(b:Battle,a:Actor,disintegrates=false){
  const def=b.monsters.find(x=>x.id===a.id)!;
  const m=MONSTER_REGISTRY[def.template];
  return (r:Engine,parts:Part[],options:DamageOptions)=>{
    const types=new Set<string>();
    const hit=r.damage(parts,{...def,...a},{...options,onDamage:type=>types.add(type)});
    if(hit.total>0&&a.conditions.some(s=>s.source==="turn-undead")){
      a.conditions=a.conditions.filter(s=>s.source!=="turn-undead");
      r.events.push({kind:"effect",message:def.name+" · damage ends Turn Undead"});
    }
    const log=(message:string)=>r.events.push({kind:"effect",message:def.name+" · "+message});
    let hp=Math.max(0,a.currentHp-hit.hpLoss);
    if(m.id==="zombie"&&a.currentHp&&!hp&&!options.critical&&!types.has("radiant")){
      const con=m.savingThrows?.con??getAbilityMod(m.abilityScores.con);
      if(r.save(def.name+" · Undead Fortitude","con",con,5+hit.total,a.conditions)){
        hp=1;
        log("Undead Fortitude · survives at 1 HP");
      }
    }
    if(m.id==="troll"&&!(disintegrates&&!hp)){
      const state=b.regeneration??={};
      if(types.has("fire")||types.has("acid")){
        state[a.id]="blocked";
        log("Regeneration suppressed until next turn");
      }else if(!hp&&state[a.id]!=="blocked"){
        state[a.id]="pending";
        log("Down · regeneration pending");
      }
    }
    if(!hp&&a.currentHp&&b.regeneration?.[a.id]!=="pending")log("defeated!");
    a.currentHp=hp;
    a.temporaryHp=hit.temporaryHp;
    if(mageFocus(a)){
      const dc=Math.max(10,Math.floor(hit.total/2));
      const failed=!!hp&&!cannotAct(active(a.conditions))&&hit.total>0&&
        !r.save(def.name+" · concentration","con",m.savingThrows?.con??getAbilityMod(m.abilityScores.con),
          b.rules.edition==="2024"?Math.min(30,dc):dc,a.conditions);
      pruneEnemyFocus(a,r.events,failed);
    }
    return {hp,temporaryHp:a.temporaryHp};
  };
}

export function regenerate(b:Battle,a:Actor,r:Engine){
  const def=b.monsters.find(x=>x.id===a.id);
  if(def?.template!=="troll")return;
  const state=b.regeneration?.[a.id];
  if(b.regeneration)delete b.regeneration[a.id];
  if(state==="blocked"||!a.currentHp&&state!=="pending")return;
  const gain=Math.max(0,Math.min(10,def.maxHp-a.currentHp));
  if(!gain)return;
  a.currentHp+=gain;
  r.events.push({kind:"effect",message:def.name+" · Regeneration +"+gain+" HP"});
}
