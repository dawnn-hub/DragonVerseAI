import type {Battle} from "@shared/rulesEngine/battle";
import type {createResolver} from "@shared/rulesEngine/resolution";

// Inn policy for the optional 2014 d4: after the roll, use it only if
// success is within reach. Contests include the defender's tie advantage.
// Initiative has no DC so the caller can request a straight bonus instead.
export function guidedTotal(b:Battle,r:ReturnType<typeof createResolver>,heroId:string,
  recipient:string,label:string,total:number,dc?:number){
  if(b.rules.edition!=="2014"||dc!==undefined&&(total>=dc||dc-total>4))return total;
  const actor=recipient==="player"?b.frame:b.frame.party.find(a=>a.id===recipient);
  const effect=actor?.conditions.find(c=>c.id==="guidance"&&c.duration!==0);
  if(!actor||!effect)return total;
  const bonus=r.roll("Guidance · "+label,4).kept;
  actor.conditions=actor.conditions.filter(c=>c!==effect);
  if(effect.source===heroId&&b.frame.focus?.spellName.toLowerCase()==="guidance")delete b.frame.focus;
  return total+bonus;
}
