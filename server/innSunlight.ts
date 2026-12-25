import type {Battle} from "@shared/rulesEngine/battle";
import {crossesVoid,obscuredArea,solidBarrier} from "@shared/rulesEngine/cover";
import type {MonsterRegistryEntry} from "@shared/innMonsters";

const HOUR_MS=3600000;
const DAY_MS=24*HOUR_MS;
const ROUND_MS=6000;

// The Inn is a flat map. Its authored outdoor zones use the same 6 AM to
// 8 PM daylight window as the expedition clock. Missing clock or map data
// provides no evidence of direct sunlight. No decorative, carried or spell
// illumination can create sunlight through this path.
export function directSunlight(battle:Battle,position:Battle["position"]){
  const {dayClockAtStart,sight,round,spellZone}=battle;
  if(battle.rules.edition!=="2014"||!Number.isSafeInteger(dayClockAtStart)||!sight||
     !sight.rows[position.r-sight.r]?.[position.q-sight.q]||solidBarrier(sight,position))return false;
  const elapsed=dayClockAtStart!+(round-1)*ROUND_MS;
  const time=(elapsed%DAY_MS+DAY_MS)%DAY_MS;
  if(time<6*HOUR_MS||time>=20*HOUR_MS)return false;
  if(spellZone&&spellZone.rounds>0&&battle.frame.focus?.spellName===spellZone.name){
    if(spellZone.name==="darkness"&&obscuredArea(sight,spellZone.center,spellZone.name,spellZone.tier)(position))
      return false;
    if(spellZone.name==="hunger of hadar"&&crossesVoid(spellZone.center,position,position))
      return false;
  }
  return true;
}

export function sunlightSensitivity(battle:Battle,monster:MonsterRegistryEntry|undefined,position:Battle["position"]){
  return !!monster?.specialAbilities?.some(trait=>trait.name==="Sunlight Sensitivity")&&directSunlight(battle,position);
}
