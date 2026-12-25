import {wardLoss} from "./innDeathWardHit";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {getAbilityMod} from "@shared/combatStats";
import type {Battle,Frame} from "@shared/rulesEngine/battle";
import {active,cannotAct,type createResolver,type DamageOptions,type Part,type Trace} from "@shared/rulesEngine/resolution";

type Engine=ReturnType<typeof createResolver>;
type Actor=Frame["enemies"][number];

// Only self-owned markers represent the Mage's concentration. A hostile
// Slow on the Mage is another caster's effect, even if it has the same name.
const mageFocus=(a:Actor)=>a.conditions.find(c=>c.source===a.id&&c.duration!==0&&
  (c.id==="greater_invisibility"||c.id==="mage_slow"));

export function pruneEnemyFocus(a:Actor,events:Trace,failed=false,b?:Battle){
  const focus=mageFocus(a);
  if(!focus)return;
  const broken=failed||!a.currentHp||cannotAct(active(a.conditions));
  if(focus.id==="mage_slow"&&b){
    // Recipients keep a non-ticking duration. Only the Mage's own marker
    // counts down. Legacy timed conditions must keep their original clock.
    const linked=(c:Actor["conditions"][number])=>c.id==="slow"&&c.source===a.id&&
      c.duration===-1&&c.spellLevel===focus.spellLevel;
    const targets=[b.frame,...b.frame.party];
    if(!broken&&targets.some(t=>t.conditions.some(linked)))return;
    for(const t of targets)if(t.conditions.some(linked))t.conditions=t.conditions.filter(c=>!linked(c));
  }else if(!broken)return;
  a.conditions=a.conditions.filter(s=>s!==focus);
  events.push({kind:"effect",message:"Mage · "+(broken?"concentration broken":"no remaining targets")+" · "+focus.name});
}

// The legacy templates also serve other modes. Normalize only their
// 2014 Inn snapshots, without changing a custom boss or the source table.
export function projectMonsterDefenses(def:Battle["monsters"][number],edition:Battle["rules"]["edition"]){
  if(edition!=="2014"||!["fire_elemental","shadow"].includes(def.template))return;
  const physical=["bludgeoning","piercing","slashing"];
  if(physical.every(t=>def.resistances?.includes(t))){
    const other=def.resistances.filter(t=>!physical.includes(t));
    def.resistances=other.includes("nonmagical")?other:[...other,"nonmagical"];
  }
  // Water Susceptibility is a specific trigger, not cold vulnerability.
  if(def.template==="fire_elemental"&&def.vulnerabilities?.includes("cold"))
    def.vulnerabilities=def.vulnerabilities.filter(t=>t!=="cold");
}

// The attack, spell or reaction owns its dice stream. Resolve survival
// before the caller can declare a kill, end combat or issue a receipt.
export function monsterDamage(b:Battle,a:Actor,disintegrates=false){
  const def=b.monsters.find(x=>x.id===a.id)!;
  const m=MONSTER_REGISTRY[def.template];
  return (r:Engine,parts:Part[],options:DamageOptions)=>{
    const types=new Set<string>();
    projectMonsterDefenses(def,b.rules.edition); // also upgrade a resumed encounter
    const bypass=options.silvered&&b.rules.edition==="2014"&&(m.id==="wight"||m.id==="wraith");
    // Silver bypasses only the creature's natural resistance. A spell
    // such as Stoneskin can still resist an otherwise mundane weapon.
    const resistances=bypass?def.resistances.filter(t=>t!=="nonmagical"):def.resistances;
    const hit=r.damage(parts,{...a,...def,resistances},{...options,onDamage:type=>types.add(type)});
    if(hit.total>0&&a.conditions.some(s=>s.source==="turn-undead")){
      a.conditions=a.conditions.filter(s=>s.source!=="turn-undead");
      r.events.push({kind:"effect",message:def.name+" · damage ends Turn Undead"});
    }
    const log=(message:string)=>r.events.push({kind:"effect",message:def.name+" · "+message});
    let hp=Math.max(0,a.currentHp-wardLoss(b,a,r,hit.hpLoss));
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
      pruneEnemyFocus(a,r.events,failed,b);
    }
    return {hp,temporaryHp:a.temporaryHp,total:hit.total};
  };
}

export function healingBlocked(b:Battle,a:Actor,r:Engine,ability:string){
  if(b.rules.edition!=="2014"||!active(a.conditions).has("chill_touch"))return false;
  r.events.push({kind:"effect",message:ability+" · Chill Touch prevents healing"});
  return true;
}

export function regenerate(b:Battle,a:Actor,r:Engine){
  const def=b.monsters.find(x=>x.id===a.id);
  if(def?.template!=="troll")return;
  const state=b.regeneration?.[a.id];
  if(b.regeneration)delete b.regeneration[a.id];
  if(state==="blocked"||!a.currentHp&&state!=="pending")return;
  const gain=Math.max(0,Math.min(10,def.maxHp-a.currentHp));
  if(!gain)return;
  if(healingBlocked(b,a,r,def.name+" · Regeneration")){
    // At 0 HP only a failed regeneration on the troll's own turn kills
    // it. The pending marker was cleared above, so victory can now settle.
    if(!a.currentHp)r.events.push({kind:"effect",message:def.name+" · defeated!"});
    return;
  }
  a.currentHp+=gain;
  r.events.push({kind:"effect",message:def.name+" · Regeneration +"+gain+" HP"});
}
