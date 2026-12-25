import {currentSpeed,freedomMoving,type Battle,type FeatureOption} from "@shared/rulesEngine/battle";
import {active,cannotAct,type Trace} from "@shared/rulesEngine/resolution";
import {clearWeb,webbed} from "./spiderWeb";
import {mountActor,mountId} from "./mounted";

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

function mountEscapeAvailable(b:Battle){
  const actor=mountActor(b);
  return !!actor&&webbed(b,mountId)&&freedomMoving(b,mountId)&&!cannotAct(active(actor.conditions));
}

export function spendMountFreedom(b:Battle,events:Trace){
  const mount=b.mount;
  if(!mount||(!mount.independent&&!mount.riding)||!mountEscapeAvailable(b)||
    mount.speed-mount.movement<5)return false;
  mount.movement+=5;
  if(!mount.independent)b.movement=mount.movement;
  clearWeb(b,mountId);
  events.push({kind:"effect",message:"Freedom of Movement · "+mount.name+" escapes spider webbing · 5 ft movement"});
  return true;
}

export function freedomOptions(b:Battle):FeatureOption[]{
  const choices:FeatureOption[]=escapeKinds.filter(kind=>physicalHold(b,"player",kind)).map(kind=>({
    id:"freedom:"+kind,cost:"Free",label:"Freedom of Movement · escape "+(kind==="web"?"spider webbing":"grapple")+" · 5 ft",
    reason:currentSpeed(b)-b.movement>=5?undefined:"Not enough movement",
  }));
  const mount=b.mount;
  if(mount?.riding&&!mount.independent&&mountEscapeAvailable(b))choices.push({
    id:"freedom:mount-web",cost:"Free",label:"Freedom of Movement · free "+mount.name+" from spider webbing · 5 ft",
    reason:mount.speed-mount.movement>=5?undefined:"Not enough mount movement",
  });
  return choices;
}

export function spendFreedomMovement(b:Battle,id:string,events:Trace){
  if(id==="freedom:mount-web"){
    if(b.mount?.independent||!spendMountFreedom(b,events))throw new RangeError("Mount cannot escape with 5 feet of movement");
    return;
  }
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
