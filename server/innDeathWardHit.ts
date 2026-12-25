import type {Battle,Frame} from "@shared/rulesEngine/battle";
import type {createResolver} from "@shared/rulesEngine/resolution";

type Actor=Frame["enemies"][number];
type Engine=ReturnType<typeof createResolver>;

// Damage and non-damaging death are separate triggers. A change of HP to
// zero without damage, an already dying creature taking damage and ordinary
// failed death saves do not satisfy the first trigger.
function spendWard(b:Battle,a:Actor,r:Engine,outcome:string){
  if(b.rules.edition!=="2014")return false;
  const i=a.conditions.findIndex(c=>c.id==="death_ward"&&!!c.source&&Number.isInteger(c.duration)&&c.duration>0&&
    Number.isInteger(c.spellLevel)&&c.spellLevel!>=4&&c.spellLevel!<=9);
  if(i<0)return false;
  // Actor projections share the live condition array, including the hero.
  a.conditions.splice(i,1);
  const name=b.initiative.combatants.find(t=>t.id===a.id)?.name??a.id;
  r.events.push({kind:"effect",message:name+" · Death Ward ends · "+outcome});
  return true;
}

export function wardDeath(b:Battle,a:Actor,r:Engine,spell:string){
  return spendWard(b,a,r,spell+" negated");
}

// Inputs are post-mitigation HP losses after temporary HP. Preserve actual
// damage for concentration and damage triggers, changing only the HP debit.
export function wardLoss(b:Battle,a:Actor,r:Engine,loss:number){
  return a.currentHp>0&&loss>=a.currentHp&&spendWard(b,a,r,"1 HP remaining")?a.currentHp-1:loss;
}
