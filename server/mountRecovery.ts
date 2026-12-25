import {hourMs,type InnVitals} from "@shared/expedition";
import type {Battle} from "@shared/rulesEngine/battle";
import type {Trace} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {mountedOptions} from "./mounted";
import {activeVenom} from "./venomLedger";

type Ledger=NonNullable<InnVitals["mountRecovery"]>;
type Resources=NonNullable<Battle["resources"]>;
const roundMs=6000;
const injury=(id:string)=>"mount:damage:"+id;
const drain=(id:string)=>"mount:drain:"+id;
const fallen=(id:string)=>"mount:fallen:"+id;
function until(now:number,rounds:number|undefined,elapsed=0){
  if(!rounds||!Number.isInteger(rounds)||!Number.isInteger(elapsed)||elapsed<0||elapsed>=roundMs)return;
  return now+rounds*roundMs-elapsed;
}
function clock(ms:number){
  const rounds=Math.ceil(ms/roundMs);
  return {rounds,elapsed:rounds*roundMs-ms};
}
// An overdue wake-up still needs to be applied once. Venom simply expires.
function read(value:Ledger[string]|undefined,now:number){
  const timers:Ledger[string]={};
  if(!Number.isSafeInteger(now))return timers;
  if(activeVenom(value?.venomUntil,now))timers.venomUntil=value.venomUntil;
  const wake=value?.wakeAt;
  if(wake!==undefined&&Number.isSafeInteger(wake)&&wake>0&&wake-now<=4*hourMs)timers.wakeAt=wake;
  return timers;
}

export function recordMountRecovery(b:Battle,prior:InnVitals|null|undefined,now:number):InnVitals["mountRecovery"]{
  if(b.rules.edition!=="2014")return prior?.mountRecovery;
  const m=b.mount,kept:Ledger=Object.create(null);
  for(const [id,entry] of Object.entries(prior?.mountRecovery??{})){
    if(m?.id===id||b.resources?.features?.[fallen(id)])continue;
    const timers=read(entry,now);
    if(timers.venomUntil||timers.wakeAt)kept[id]=timers;
  }
  if(m&&m.maxHp>0&&(m.hp>0||m.stable)&&!b.resources?.features?.[fallen(m.id)]){
    const timers=read({
      venomUntil:until(now,m.venom,m.venomElapsedMs),
      wakeAt:!m.hp&&m.stable?until(now,m.wakeRounds,m.wakeElapsedMs):undefined
    },now);
    if(timers.venomUntil||timers.wakeAt)kept[m.id]=timers;
  }
  return Object.keys(kept).length?{...kept}:undefined;
}

// Rebuild from the actual sheet, including barding and Life Drain. Ignore
// injury only for this lookup, since the ordinary picker excludes 0 HP.
function recovering(hero:Character,resources:Resources|undefined,ledger:Ledger,now:number){
  const features={...resources?.features};
  for(const id of Object.keys(ledger))delete features[injury(id)];
  const options=mountedOptions(hero,{rules:{edition:"2014"},resources:{wind:false,lay:0,rages:0,...resources,features}});
  return options.flatMap(m=>{
    if(!Object.hasOwn(ledger,m.id))return [];
    const damage=resources?.features?.[injury(m.id)]??0;
    if(!Number.isInteger(damage)||damage<0||damage>m.maxHp)return [];
    const hp=m.maxHp-damage,{venomUntil,wakeAt}=read(ledger[m.id],now);
    // A wake-up belongs to an unconscious animal, never a healed one.
    if(hp?!venomUntil:!wakeAt)return [];
    return [{m:{...m,hp},venomUntil,wakeAt:hp?undefined:wakeAt}];
  });
}

export function enterMountRecovery(b:Battle,hero:Character,ledger:InnVitals["mountRecovery"],now:number,events:Trace){
  if(b.rules.edition!=="2014"||!ledger||b.mount)return;
  // The Inn allows only one parked or ridden mount per encounter.
  for(const {m,venomUntil,wakeAt} of recovering(hero,b.resources,ledger,now)){
    const mount:NonNullable<Battle["mount"]>={...m,position:{...b.position},riding:false,movement:0,personal:0};
    if(wakeAt&&wakeAt<=now){
      mount.hp=1;
      b.resources!.features![injury(m.id)]=m.maxHp-1;
      events.push({kind:"effect",message:m.name+" wakes with 1 HP"});
    }else if(wakeAt){
      const {rounds,elapsed}=clock(wakeAt-now);
      Object.assign(mount,{stable:true,prone:true,wakeRounds:rounds,wakeElapsedMs:elapsed});
      events.push({kind:"effect",message:m.name+" · stable at 0 HP · "+rounds+" rounds until waking"});
    }
    if(venomUntil){
      // The Bite knocked the beast prone. Healing alone cannot let a
      // still-paralyzed mount stand up.
      mount.prone=true;
      const {rounds,elapsed}=clock(venomUntil-now);
      mount.venom=rounds;
      mount.venomElapsedMs=elapsed;
      events.push({kind:"effect",message:m.name+" · Giant Spider venom · "+rounds+" rounds remaining"});
    }
    b.mount=mount;
    return;
  }
}

// Called after the clock advances but before spending mount Hit Dice. A
// long rest already removed ordinary injuries and drain from resources.
// Restore both for an animal that began this rest unconscious.
export function carryMountRecovery(v:InnVitals,prior:InnVitals|null|undefined,hero:Character,
  resources:Resources,now:number,edition:"2014"|"2024",priorResources?:Battle["resources"],startMs?:number){
  const skip=new Set<string>(),ledger=prior?.mountRecovery;
  if(!ledger||edition!=="2014"){
    if(ledger){
      v.mountRecovery=ledger;
      // Preview has no mounts. Its long-rest resource reset must not
      // silently heal an unconscious 2014 animal on switching back.
      for(const id of Object.keys(ledger)){
        const amount=priorResources?.features?.[injury(id)];
        if(amount!==undefined)(resources.features??={})[injury(id)]=amount;
      }
    }
    return skip;
  }
  const kept:Ledger=Object.create(null);
  for(const {m,venomUntil,wakeAt} of recovering(hero,priorResources??resources,ledger,now)){
    if(resources.features?.[fallen(m.id)])continue;
    if(wakeAt){
      const journal=resources.features??={};
      const eligible=startMs!==undefined&&wakeAt<=startMs;
      if(!eligible){
        skip.add(m.id);
        const loss=priorResources?.features?.[drain(m.id)];
        if(loss)journal[drain(m.id)]=loss;
      }
      // If awake before a long rest, retain its normal full recovery.
      if(!eligible||journal[injury(m.id)]!==undefined)
        journal[injury(m.id)]=m.maxHp-Number(wakeAt<=now);
    }
    if(venomUntil||wakeAt&&wakeAt>now)
      kept[m.id]={...(venomUntil?{venomUntil}:{}),...(wakeAt&&wakeAt>now?{wakeAt}:{})};
  }
  if(Object.keys(kept).length)v.mountRecovery={...kept};
  else delete v.mountRecovery;
  return skip;
}
