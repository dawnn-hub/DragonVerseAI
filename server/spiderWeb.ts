import type {Battle} from "@shared/rulesEngine/battle";
import type {createResolver} from "@shared/rulesEngine/resolution";
import {dead} from "./firstAid";
import {loseMountDodge,mountId} from "./mounted";

const marker="inn-spider-web";
export function webbed(b:Battle,id:string){
  return b.rules.edition==="2014"&&(b.webbing?.[id]?.hp??0)>0;
}

function victim(b:Battle,id:string){
  return id==="player"?b.frame:b.frame.party.find(a=>a.id===id);
}

export function webHit(b:Battle,id:string,source:string,r:ReturnType<typeof createResolver>){
  if(b.rules.edition!=="2014"||webbed(b,id)||dead(b,id))return;
  const actor=victim(b,id);
  if(id===mountId?!b.mount?.hp:!actor)return;
  (b.webbing??={})[id]={source,hp:5};
  actor?.conditions.push({id:"restrained",source:marker,name:"Spider webbing",duration:-1});
  if(id==="player")b.frame.dodge=false;
  if(id===mountId)loseMountDodge(b,r.events);
  const name=id===mountId?b.mount!.name:b.initiative.combatants.find(t=>t.id===id)?.name;
  r.events.push({kind:"effect",message:(name??id)+" restrained by webbing · DC 12 Strength or attack the web (AC 10, 5 HP)"});
}

export function clearWeb(b:Battle,id:string){
  if(!b.webbing?.[id])return;
  delete b.webbing[id];
  if(!Object.keys(b.webbing).length)delete b.webbing;
  const actor=victim(b,id);
  if(actor)actor.conditions=actor.conditions.filter(s=>s.id!=="restrained"||s.source!==marker);
}

// A web survives its spider. It never travels with a dismissed spirit,
// and the party clears leftover strands outside initiative.
export function pruneWebbing(b:Battle,closed=false){
  for(const id of Object.keys(b.webbing??{})){
    if(closed||!webbed(b,id)||dead(b,id)||(id===mountId?!b.mount?.hp:!victim(b,id)))clearWeb(b,id);
  }
}
