import {ageClock,canTrance,restWindow,type RestClock,type InnVitals} from "@shared/expedition";
import type {Character} from "@shared/schema";
import type {Setup,Battle} from "@shared/rulesEngine/battle";
import type {Trace} from "@shared/rulesEngine/resolution";
import {classLevels} from "@shared/rulesEngine/classLevels";

// Only the server chooses elapsed time. Stage it inside the encounter's
// transaction, before importing spell durations, initiative or hit points.
export function interruptCamp(hero:Character,input:Setup,clock:RestClock,vitals:InnVitals|undefined,world:number){
  const kind=input.camp,plan=clock.expedition;
  if(!kind||input.rules.edition!=="2014"||!plan||plan.salt!==input.salt||plan.quest!==input.quest||
    plan.rosterRevision!==clock.roster?.revision||!vitals?.hp)throw new RangeError("Camp requires a conscious hero on the current expedition");
  if(kind==="trance"&&!canTrance(hero,"2014"))throw new RangeError("Trance unavailable");
  if(restWindow(clock,kind!=="short",world,kind==="trance").waitMinutes)throw new RangeError("Long rest unavailable");
  const hours=kind==="short"?0.5:kind==="trance"?2:4;
  const eligible=Object.entries(vitals.allies??{}).filter(([,a])=>a.hp>0).map(([id])=>id);
  return {...clock,...ageClock(clock,classLevels(hero).druid??0,world,hours),
    elapsedHours:(clock.elapsedHours??0)+hours,
    camp:{battle:"",kind,zone:input.zone,origin:input.origin,salt:input.salt,hours,eligible}};
}

export function closeCamp(clock:RestClock,battle:Battle,events:Trace):RestClock{
  const camp=clock.camp;
  if(!camp||camp.battle!==battle.id)return clock;
  // No credit on retreat, defeat, interrupted short rest or one hour
  // of fighting. Deliberation at a reaction prompt costs no extra rounds.
  if(battle.phase!=="won"||camp.kind==="short"||battle.round*6>=3600||!battle.frame.hp){
    events.push({kind:"effect",message:"Camp interrupted · start a new rest to recover."});
    return {...clock,camp:undefined};
  }
  events.push({kind:"effect",message:"Camp secured · "+camp.hours+" hours of rest remain."});
  return {...clock,camp:{...camp,resume:true}};
}
