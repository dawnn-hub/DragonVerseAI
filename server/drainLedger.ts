import type {Battle} from "@shared/rulesEngine/battle";
import type {InnVitals} from "@shared/expedition";
import {innParty} from "@shared/innParty";

const permanentActors=new Set(["player",...innParty(1).map(p=>"companion-"+p.id)]);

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
