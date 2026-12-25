import type {Battle} from "@shared/rulesEngine/battle";
import type {AllyVitals,InnVitals} from "@shared/expedition";
import {innParty} from "@shared/innParty";

const minute=60000, roundMs=6000;
const recruits=new Set(innParty(1).map(n=>"companion-"+n.id));
function eligible(b:Battle,id:string){
  return b.rules.edition==="2014"&&recruits.has(id)&&!b.summons?.ids.includes(id)&&
    b.deathSaves?.[id]?.dead===true&&b.frame.party.some(a=>a.id===id&&a.currentHp===0);
}

// 2014 Revivify. A round completes when the initiative slot that witnessed
// the death comes around again. Never measure player decision or retry time.
function start(b:Battle,id:string,remainingMs:number){
  if(!Number.isSafeInteger(remainingMs)||remainingMs<=0||remainingMs>minute||!eligible(b,id))return;
  const turn=b.initiative.combatants[b.initiative.currentIndex]?.id;
  (b.revivals??={})[id]={round:b.round,turn,remainingMs};
}
export function stampRevival(b:Battle,id:string){
  if(!b.revivals?.[id])start(b,id,minute);
}
export function clearRevival(b:Battle,id:string){
  if(!b.revivals)return;
  delete b.revivals[id];
  if(!Object.keys(b.revivals).length)delete b.revivals;
}
export function remainingRevivalMs(b:Battle,id:string):number{
  const clock=b.revivals?.[id];
  if(!clock||!eligible(b,id)||!Number.isSafeInteger(clock.remainingMs)||clock.remainingMs<1||
    clock.remainingMs>minute||!Number.isSafeInteger(clock.round)||clock.round<1||
    !Number.isSafeInteger(b.round)||b.round<clock.round)return 0;
  const anchor=b.initiative.combatants.findIndex(t=>t.id===clock.turn);
  // If a summoned actor has disappeared, use the earlier round boundary.
  const elapsed=Math.max(0,b.round-clock.round-Number(b.initiative.currentIndex<anchor));
  return Math.max(0,clock.remainingMs-elapsed*roundMs);
}

// At settlement death saves continue in initiative order. Transfer only
// their resulting timers back to the closed battle's original turn.
export function finishRevivalClock(b:Battle,settled:Battle){
  for(const id of Object.keys(settled.revivals??{})){
    const left=remainingRevivalMs(settled,id);
    if(left)start(b,id,left);
    else clearRevival(b,id);
  }
}

// Only the server ledger crosses the boundary between initiative and
// game time. A pre-clock death or a future/oversized timestamp fails closed.
export function enterRevivals(b:Battle,allies:InnVitals["allies"],now:number){
  if(b.rules.edition!=="2014"||!allies||!Number.isSafeInteger(now))return;
  for(const {id} of b.frame.party){
    const record=allies[id],timer=record?.revival;
    if(!timer||!record.fallen?.dead||record.hp!==0||!Number.isSafeInteger(timer.savedAt)||
      !Number.isSafeInteger(timer.until)||timer.savedAt>now||timer.until-timer.savedAt>minute)continue;
    start(b,id,timer.until-now);
  }
}
export function leaveRevival(b:Battle,id:string,now?:number):AllyVitals["revival"]{
  if(now===undefined||!Number.isSafeInteger(now))return;
  const left=remainingRevivalMs(b,id);
  if(left)return {savedAt:now,until:now+left};
}
