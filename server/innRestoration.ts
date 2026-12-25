import type {Battle,Command,FeatureOption,Frame} from "@shared/rulesEngine/battle";
import {componentFailure} from "@shared/rulesEngine/components";
import {spellBudget,spellSource,nextCast} from "@shared/rulesEngine/casting";
import {lifeSpellSource} from "@shared/rulesEngine/lifeSpells";
import {coverBetween,requirePath} from "@shared/rulesEngine/cover";
import {active,cannotAct} from "@shared/rulesEngine/resolution";
import {untrainedArmor} from "@shared/combatStats";
import {hexDistance} from "@shared/combatAI";
import type {Character} from "@shared/schema";
import {mountActor,mountId} from "./mounted";
import {dead} from "./firstAid";

type Cast=Extract<Command,{kind:"cast"}>;
type Status=Frame["conditions"][number];
const spell="Lesser Restoration";
const curable=new Set(["diseased","blinded","blindness","deafened","paralyzed","hold_person","poisoned"]);
const eligible=(c:Status)=>c.duration!==0&&curable.has(c.id);
const identity=({id,name,source}:Status)=>({id,name,source});

function recipients(b:Battle){
  const mount=mountActor(b);
  return [{id:"player",position:b.position,conditions:b.frame.conditions},...b.frame.party,...(mount?[mount]:[])]
    .filter(a=>!dead(b,a.id));
}
function label(b:Battle,id:string){
  return id===mountId?b.mount!.name:b.initiative.combatants.find(t=>t.id===id)?.name??id;
}

export function restorationOptions(hero:Character,b:Battle):FeatureOption[]{
  if(b.rules.edition!=="2014")return [];
  const affected=recipients(b).filter(a=>a.conditions.some(eligible));
  if(!affected.length)return [];
  const {book,max,used}=spellBudget(hero,"2014");
  const domain=lifeSpellSource(hero,spell,"2014");
  const known=book.prepared?.length?book.prepared:book.known;
  if(!domain&&!known?.some(entry=>{
    const name=typeof entry==="string"?entry:(entry as {name?:string})?.name;
    return typeof name==="string"&&/^lesser[-_ ]+restoration$/i.test(name.trim());
  }))return [];
  const meta=b.effects?.["arcane:metamagic"],range=meta===2?30:5;
  const cost=meta===1?"Bonus":"Action";
  const source=domain??spellSource(hero,spell,2,"2014");
  const tiers=Array.from({length:8},(_,i)=>i+2).filter(t=>(max[t]??0)>(used[t]??0));
  const blocked=!source?"Class level too low":!tiers.length?"No slot available":
    b.frame.raging?"Raging":cannotAct(active(b.frame.conditions))?"Incapacitated":
    !b.wild&&untrainedArmor(hero,"2014")?"Untrained armor":meta===3?"Cannot extend an instantaneous spell":
    !nextCast("2014",b.frame.casts,cost==="Bonus",2)?"Casting limit reached":
    componentFailure(hero,b,spell,{source,subtle:meta===4});
  const options:FeatureOption[]=[];
  for(const a of affected){
    const reason=blocked??(hexDistance(b.position,a.position)*5>range?"Move within "+range+" ft":
      coverBetween(b,b.position,a.position)==="total"?"Total cover":undefined);
    for(const [i,c] of a.conditions.entries()){
      if(!eligible(c))continue;
      const nth=a.conditions.slice(0,i).filter(s=>eligible(s)&&s.name===c.name).length+1;
      for(const tier of tiers.length?tiers:[2])options.push({id:"restore:"+tier+":"+i+":"+a.id,cost,reason,
        label:spell+" · "+label(b,a.id)+" · "+c.name+(nth>1?" #"+nth:"")+" · Level "+tier});
    }
  }
  return options;
}

// Read the index only on the command's locked revision. A delayed cast
// retains the original affliction even if other conditions move or expire.
export function restorationCast(id:string,b:Battle):Cast{
  const match=/^restore:([2-9]):(\d{1,2}):(.+)$/.exec(id);
  const effect=match&&recipients(b).find(a=>a.id===match[3])?.conditions[Number(match[2])];
  if(b.rules.edition!=="2014"||!match||!effect||!eligible(effect))throw new RangeError("Choose an active affliction");
  return {kind:"cast",spell,tier:Number(match[1]),target:match[3],restore:identity(effect)};
}

export function prepareRestoration(b:Battle,c:Cast,range:number){
  const a=recipients(b).find(t=>t.id===c.target);
  if(!a||hexDistance(b.position,a.position)*5>range)throw new RangeError("Choose an ally in range");
  requirePath(b,b.position,a.position);
  const choices=a.conditions.filter(eligible),wanted=c.restore;
  const condition=wanted?choices.find(s=>s.id===wanted.id&&s.name===wanted.name&&s.source===wanted.source):
    choices.length===1?choices[0]:undefined;
  if(!condition)throw new RangeError("Choose one eligible affliction under Combat features");
  return {restore:identity(condition),apply(){
    if(a.id===mountId)delete b.mount!.paralysis;
    else{
      const holder=a.id==="player"?b.frame:a;
      holder.conditions=holder.conditions.filter(s=>s!==condition);
      if(condition.id==="paralyzed"&&condition.source==="Ghoul claws"&&b.clawTurns)delete b.clawTurns[a.id];
    }
    return spell+" · "+label(b,a.id)+" · "+condition.name+" ends";
  }};
}
