import type {Battle} from "@shared/rulesEngine/battle";
import {active,heroismProtected,type Status,type Trace} from "@shared/rulesEngine/resolution";
import type {HeroismPoolChoice} from "@shared/rulesEngine/innHeroism";
import {dead} from "./firstAid";

type Recipient={id:string;conditions:Status[]};
const temp=(b:Battle,id:string)=>id==="player"?b.frame.temp:b.frame.party.find(a=>a.id===id)?.temporaryHp??0;

function setTemp(b:Battle,id:string,points:number){
  if(id==="player")b.frame.temp=points;
  else{
    const ally=b.frame.party.find(a=>a.id===id);
    if(ally)ally.temporaryHp=points;
  }
}

function recipient(b:Battle,id:string){
  return id==="player"?b.frame:b.frame.party.find(a=>a.id===id);
}

export function heroismEffect(b:Battle,id:string){
  if(b.rules.edition!=="2014"||b.frame.focus?.spellName.toLowerCase()!=="heroism"||dead(b,id))return;
  return recipient(b,id)?.conditions.find(c=>heroismProtected([c])&&c.spellLevel===b.frame.focus!.spellLevel);
}

export function heroismChoice(b:Battle,choice:HeroismPoolChoice|undefined){
  const spell=heroismEffect(b,"player");
  if(!spell)throw new RangeError("Heroism is not active on the player");
  if(choice)spell.heroismChoice=choice;
  else delete spell.heroismChoice;
}

// Heroism never adds to a different temporary HP pool. The default
// takes a larger pool and keeps Armor of Agathys for its retaliation.
// A player can set their choice before their next turn starts.
export function startHeroism(b:Battle,id:string,events:Trace){
  const effect=heroismEffect(b,id),a=recipient(b,id);
  if(!effect||!a||!effect.heroismPoints)return;
  const current=temp(b,id),points=effect.heroismPoints;
  if(current&&!effect.heroismTemp&&effect.heroismChoice!=="replace"&&
    (effect.heroismChoice==="keep"||current>=points||active(a.conditions).has("armor_of_agathys")))return;
  if(effect.heroismTemp&&current===points)return;
  setTemp(b,id,points);
  effect.heroismTemp=true;
  a.conditions=a.conditions.filter(c=>c.id!=="armor_of_agathys"&&c.id!=="false_life");
  const name=b.initiative.combatants.find(t=>t.id===id)?.name??id;
  events.push({kind:"effect",message:"Heroism · "+name+" gains "+points+" temporary HP"});
}

// Used by effects which remove the spell from just one recipient.
export function loseHeroismPool(b:Battle,id:string,effect:Status){
  if(b.rules.edition!=="2014"||effect.id!=="heroism"||!effect.heroismTemp)return;
  setTemp(b,id,0);
  delete effect.heroismTemp;
}

export function endHeroismPools(b:Battle,source:string,expires=false){
  const recipients:Recipient[]=[{id:"player",conditions:b.frame.conditions},...b.frame.party];
  for(const {id,conditions} of recipients)
    for(const spell of conditions)
      if(spell.source===source&&(!expires||spell.duration===1))loseHeroismPool(b,id,spell);
}
