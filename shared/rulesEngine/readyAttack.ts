// 2014 Ready (PHB p.193). Each completed weapon attack is a separate
// circumstance, even when it costs the target no HP.
export const attackTriggers=["afterAttack","afterHit","afterMiss","attacksHero","attacksAlly"] as const;
export type AttackTrigger=typeof attackTriggers[number];
export const attackTriggerText:Record<AttackTrigger,string>={
  afterAttack:"makes a weapon attack",
  afterHit:"hits with a weapon",
  afterMiss:"misses with a weapon",
  attacksHero:"attacks you with a weapon",
  attacksAlly:"attacks an ally or mount with a weapon",
};
export function isAttackTrigger(value:unknown):value is AttackTrigger{
  return attackTriggers.some(trigger=>value===trigger);
}
export type SwingResult={hit:boolean;recipient:"hero"|"ally"|"image"};
export function matchesAttack(trigger:AttackTrigger,result?:SwingResult){
  switch(trigger){
    case "afterAttack":return true; // Includes older saved sequences with no result.
    case "afterHit":return result?.hit===true;
    case "afterMiss":return result?.hit===false;
    case "attacksHero":return result?.recipient==="hero";
    case "attacksAlly":return result?.recipient==="ally";
  }
}
