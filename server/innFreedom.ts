import {currentSpeed,freedomMoving,type Battle,type FeatureOption} from "@shared/rulesEngine/battle";
import {active,cannotAct,type Trace} from "@shared/rulesEngine/resolution";
import {clearWeb,webbed} from "./spiderWeb";

const escapeKinds=["web","grapple"] as const;
type EscapeKind=typeof escapeKinds[number];

function physicalHold(b:Battle,id:string,kind:EscapeKind){
  const holder=id==="player"?b.frame:b.frame.party.find(a=>a.id===id);
  if(!holder||!freedomMoving(b,id)||cannotAct(active(holder.conditions)))return;
  if(kind==="web")return webbed(b,id)?holder:undefined;
  const grapple=holder.conditions.find(c=>c.id==="grappled"&&c.duration!==0&&
    c.spellLevel===undefined&&b.frame.enemies.some(enemy=>enemy.id===c.source&&enemy.currentHp>0));
  if(grapple)return {holder,grapple};
}

function escape(b:Battle,id:string,kind:EscapeKind,events:Trace){
  const hold=physicalHold(b,id,kind);
  if(!hold)return false;
  if("grapple" in hold)hold.holder.conditions=hold.holder.conditions.filter(c=>c!==hold.grapple);
  else clearWeb(b,id);
  const actor=b.initiative.combatants.find(a=>a.id===id)?.name??id;
  events.push({kind:"effect",message:"Freedom of Movement · "+actor+" escapes "+
    (kind==="web"?"spider webbing":"a grapple")+" · 5 ft movement"});
  return true;
}

export function freedomOptions(b:Battle):FeatureOption[]{
  return escapeKinds.filter(kind=>physicalHold(b,"player",kind)).map(kind=>({
    id:"freedom:"+kind,cost:"Free",label:"Freedom of Movement · escape "+(kind==="web"?"spider webbing":"grapple")+" · 5 ft",
    reason:currentSpeed(b)-b.movement>=5?undefined:"Not enough movement",
  }));
}

export function spendFreedomMovement(b:Battle,id:string,events:Trace){
  const selected=escapeKinds.find(kind=>id==="freedom:"+kind);
  if(!selected||currentSpeed(b)-b.movement<5||!escape(b,"player",selected,events))
    throw new RangeError("No physical restraint to escape with 5 feet of movement");
  b.movement+=5;
}

export function freeCompanionMovement(b:Battle,id:string,budget:number,events:Trace){
  let remaining=budget;
  for(const kind of escapeKinds)if(remaining>=5&&escape(b,id,kind,events))remaining-=5;
  return remaining;
}
