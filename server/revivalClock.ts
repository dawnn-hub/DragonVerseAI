import type {Battle} from "@shared/rulesEngine/battle";
import {corpseDeadline,corpseLifetimeMs,type AllyVitals,type InnVitals} from "@shared/expedition";
import {innParty} from "@shared/innParty";

const minute=60000, roundMs=6000;
const recruits=new Set(innParty(1).map(n=>"companion-"+n.id));
function eligible(b:Battle,id:string){
  return b.rules.edition==="2014"&&recruits.has(id)&&!b.summons?.ids.includes(id)&&
    b.deathSaves?.[id]?.dead===true&&b.frame.party.some(a=>a.id===id&&a.currentHp===0);
}

// A round completes when the initiative slot that witnessed the death
// comes around again. Never measure player decision or retry time.
function start(b:Battle,id:string,remainingMs:number,bodyMs:number){
  if(!eligible(b,id)||!Number.isSafeInteger(remainingMs)||remainingMs<0||remainingMs>minute||
    !Number.isSafeInteger(bodyMs)||bodyMs<remainingMs||bodyMs>corpseLifetimeMs||bodyMs<=0)return;
  const turn=b.initiative.combatants[b.initiative.currentIndex]?.id;
  (b.revivals??={})[id]={round:b.round,turn,remainingMs,bodyMs};
}
export function stampRevival(b:Battle,id:string){
  if(!b.revivals?.[id])start(b,id,minute,corpseLifetimeMs);
}
export function clearRevival(b:Battle,id:string){
  if(!b.revivals)return;
  delete b.revivals[id];
  if(!Object.keys(b.revivals).length)delete b.revivals;
}

function deathTimeLeft(b:Battle,id:string){
  const clock=b.revivals?.[id];
  if(!clock||!eligible(b,id)||!Number.isSafeInteger(clock.remainingMs)||clock.remainingMs<0||
    clock.remainingMs>minute||!Number.isSafeInteger(clock.round)||clock.round<1||
    !Number.isSafeInteger(b.round)||b.round<clock.round)return {revivify:0,body:0};
  const body=clock.bodyMs??(clock.remainingMs>0?clock.remainingMs+corpseLifetimeMs-minute:0);
  if(!Number.isSafeInteger(body)||body<clock.remainingMs||body>corpseLifetimeMs)return {revivify:0,body:0};
  const anchor=b.initiative.combatants.findIndex(t=>t.id===clock.turn);
  // If a summoned actor has disappeared, use the earlier round boundary.
  const elapsed=Math.max(0,b.round-clock.round-Number(b.initiative.currentIndex<anchor))*roundMs;
  return {revivify:Math.max(0,clock.remainingMs-elapsed),body:Math.max(0,body-elapsed)};
}

export function remainingRevivalMs(b:Battle,id:string){
  return deathTimeLeft(b,id).revivify;
}
export function remainingCorpseMs(b:Battle,id:string){
  return deathTimeLeft(b,id).body;
}

// At settlement death saves continue in initiative order. Transfer both
// deadlines back to the closed battle's original turn.
export function finishRevivalClock(b:Battle,settled:Battle){
  for(const id of Object.keys(settled.revivals??{})){
    const {revivify,body}=deathTimeLeft(settled,id);
    if(body)start(b,id,revivify,body);
    else clearRevival(b,id);
  }
}

// Only the server ledger crosses the boundary between initiative and
// game time. A pre-clock death or a future/oversized timestamp fails closed.
export function enterRevivals(b:Battle,allies:InnVitals["allies"],now:number){
  if(b.rules.edition!=="2014"||!allies||!Number.isSafeInteger(now))return;
  for(const {id} of b.frame.party){
    const record=allies[id],timer=record?.revival;
    const body=(corpseDeadline(record,now)??0)-now;
    if(body<=0)continue;
    const revive=timer&&Number.isSafeInteger(timer.savedAt)&&Number.isSafeInteger(timer.until)&&
      timer.savedAt<=now&&timer.until>timer.savedAt&&timer.until-timer.savedAt<=minute?
      Math.max(0,timer.until-now):0;
    start(b,id,revive,body);
  }
}
export function leaveRevival(b:Battle,id:string,now?:number):AllyVitals["revival"]{
  if(now===undefined||!Number.isSafeInteger(now))return;
  const left=remainingRevivalMs(b,id);
  if(left)return {savedAt:now,until:now+left};
}
export function leaveCorpse(b:Battle,id:string,now?:number):AllyVitals["corpse"]{
  if(now===undefined||!Number.isSafeInteger(now))return;
  const left=remainingCorpseMs(b,id);
  if(left)return {savedAt:now,until:now+left};
}
