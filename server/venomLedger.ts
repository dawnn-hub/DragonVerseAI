import {hourMs,type InnVitals} from "@shared/expedition";
import {innParty} from "@shared/innParty";
import type {Battle} from "@shared/rulesEngine/battle";
import {resolveCharacter} from "@shared/rulesEngine/character";
import type {Trace} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";

const source="inn-spider-venom",roundMs=6000;
const permanent=new Set(["player",...innParty(1).map(n=>"companion-"+n.id)]);
type Ledger=NonNullable<InnVitals["venom"]>;

// The damage has already happened. Only immunity to the condition or to
// poison itself (Purity of Body) prevents the ongoing effect.
export function venomPoisons(hero:Character){
  const sheet=resolveCharacter(hero);
  return !(sheet.levels.monk>=10||sheet.conditionImmunities.includes("poisoned"));
}

export function venomParalyzes(hero:Character){
  const sheet=resolveCharacter(hero);
  return venomPoisons(sheet.hero)&&!sheet.conditionImmunities.includes("paralyzed");
}

export function activeVenom(until:number|undefined,now:number):until is number{
  return until!==undefined&&Number.isSafeInteger(now)&&Number.isSafeInteger(until)&&until>now&&until-now<=hourMs;
}

function remaining(venom:InnVitals["venom"],now:number){
  const kept:Ledger={};
  if(venom)for(const id of permanent)if(activeVenom(venom[id],now))kept[id]=venom[id];
  return kept;
}

export function carryVenom(v:InnVitals,prior:InnVitals|null|undefined,now:number){
  const kept=remaining(prior?.venom,now);
  if(Object.keys(kept).length)v.venom=kept;
  else delete v.venom;
}

// A spirit vanishes at zero HP. Its pack-local ID must never pass the
// condition to a different summon. Mounted creatures have their own ledger.
function actors(b:Battle){
  return [{id:"player",conditions:b.frame.conditions},
    ...b.frame.party.filter(a=>permanent.has(a.id)&&!b.summons?.ids.includes(a.id))];
}

// A present actor's conditions are authoritative, even when a cure has
// removed both markers. An absent recruit keeps the original expiry.
export function recordVenom(b:Battle,prior:InnVitals|null|undefined,now:number):InnVitals["venom"]{
  if(b.rules.edition!=="2014")return prior?.venom;
  const kept=remaining(prior?.venom,now);
  for(const {id,conditions} of actors(b)){
    delete kept[id];
    const poison=conditions.find(c=>c.source===source&&c.id==="poisoned");
    if(!poison||!Number.isInteger(poison.duration))continue;
    const elapsed=poison.elapsedMs??0;
    if(!Number.isInteger(elapsed)||elapsed<0||elapsed>=roundMs)continue;
    const until=now+poison.duration*roundMs-elapsed;
    if(activeVenom(until,now))kept[id]=until;
  }
  return Object.keys(kept).length?kept:undefined;
}

export function enterVenom(b:Battle,venom:InnVitals["venom"],now:number,events:Trace,hero?:Character){
  if(b.rules.edition!=="2014"||!venom)return;
  for(const {id,conditions} of actors(b)){
    const until=venom[id];
    if(!activeVenom(until,now)||conditions.some(c=>c.source===source))continue;
    const pc=id==="player"?hero:undefined;
    if(pc&&!venomPoisons(pc))continue;
    const paralyzed=!pc||venomParalyzes(pc);
    // Carry the partial round too. Withdrawing and re-entering immediately
    // must not restore even the last fraction of a round.
    const duration=Math.ceil((until-now)/roundMs),elapsedMs=duration*roundMs-(until-now);
    const clock={source,duration,...(elapsedMs?{elapsedMs}:{})};
    conditions.push({id:"poisoned",name:"Poisoned",...clock});
    if(paralyzed)conditions.push({id:"paralyzed",name:"Paralyzed",...clock});
    const name=pc?.name??b.initiative.combatants.find(t=>t.id===id)?.name??id;
    events.push({kind:"effect",message:name+" · Giant Spider venom · poisoned"+
      (paralyzed?" and paralyzed":"")+" · "+duration+" rounds remaining"});
  }
}
