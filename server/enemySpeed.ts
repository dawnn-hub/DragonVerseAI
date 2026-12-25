import type {Battle,Frame} from "@shared/rulesEngine/battle";
import {active} from "@shared/rulesEngine/resolution";

// Apply flat reductions once before halving for Slow, standing or Move.
export function walkSpeed(b:Battle,a:Frame["enemies"][number],base:number){
  return b.rules.edition==="2014"&&active(a.conditions).has("ray_of_frost")?Math.max(0,base-10):base;
}
