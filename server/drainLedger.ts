import type {Battle} from "@shared/rulesEngine/battle";
import type {InnVitals} from "@shared/expedition";
import {innParty} from "@shared/innParty";

const permanentActors=new Set(["player",...innParty(1).map(p=>"companion-"+p.id)]);

// A damaged application list does not turn an old aggregate into free
// restoration. Keep the aggregate cap and offer only sound tracked sets.
export function validDrainApplications(entries:unknown,aggregate:number|undefined){
  if(!Array.isArray(entries)||!entries.length||!aggregate||!Number.isSafeInteger(aggregate)||aggregate<=0)return;
  const seen=new Set<string>(),valid:{id:string;amount:number}[]=[];
  let room=aggregate;
  for(const entry of entries){
    if(!entry||typeof entry!=="object")return;
    const {id,amount}=entry;
    if(typeof id!=="string"||!id.length||id.length>200||id.trim()!==id||seen.has(id)||
      !Number.isSafeInteger(amount)||amount<=0||amount>room)return;
    seen.add(id);
    valid.push({id,amount});
    room-=amount;
  }
  return valid;
}

// Only the locked expedition may supply a previous reduction. The sheet
// still determines the base maximum if a character levels between fights.
export function reducedMaximum(base:number,amount?:number){
  return amount&&Number.isSafeInteger(amount)&&amount>0?Math.max(0,base-amount):base;
}

// Retain absent recruits, including a dismissed party member. Spirit
// identifiers are local to the pack. Mounts use the item's injury ledger.
export function recordDrain(b:Battle,prior:InnVitals|null|undefined):InnVitals["drain"]{
  if(b.rules.edition!=="2014")return prior?.drain;
  const ledger:Record<string,number>={};
  for(const id of permanentActors){
    const amount=b.drain?.[id]??prior?.drain?.[id];
    if(amount&&Number.isSafeInteger(amount)&&amount>0)ledger[id]=amount;
  }
  return Object.keys(ledger).length?ledger:undefined;
}

export function enterDrainApplications(b:Battle,saved:InnVitals["drainApplications"]){
  if(b.rules.edition!=="2014"||!saved)return;
  for(const id of permanentActors){
    const tracked=validDrainApplications(saved[id],b.drain?.[id]);
    if(tracked)(b.drainApplications??={})[id]=tracked;
  }
}

export function recordDrainVitals(b:Battle,prior:InnVitals|null|undefined):Pick<InnVitals,"drain"|"drainApplications">{
  const drain=recordDrain(b,prior);
  if(b.rules.edition!=="2014")return {drain,drainApplications:prior?.drainApplications};
  const applications:NonNullable<InnVitals["drainApplications"]>={};
  for(const [id,amount] of Object.entries(drain??{})){
    // An active battle's list is authoritative even after its final
    // tracked application has been removed. Absent recruits keep theirs.
    const entries=b.drain?.[id]!==undefined?b.drainApplications?.[id]:prior?.drainApplications?.[id];
    const tracked=validDrainApplications(entries,amount);
    if(tracked)applications[id]=tracked;
  }
  return {drain,drainApplications:Object.keys(applications).length?applications:undefined};
}

// applySnapshot merges actor fields into the Inn's party cards. Keep
// the cap there in sync with the turn order, including a fresh encounter.
export function syncMaximums(b:Battle){
  if(b.rules.edition!=="2014")return;
  for(const turn of b.initiative.combatants){
    if(turn.type==="player")turn.maxHp=b.maxHp;
    else if(turn.type==="companion"&&turn.maxHp!==undefined){
      const a=b.frame.party.find(a=>a.id===turn.id);
      if(a)a.maxHp=turn.maxHp;
    }
  }
}
