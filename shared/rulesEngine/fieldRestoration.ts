import type {Character} from "../schema";
import {hourMs,type InnVitals,type RestClock} from "../expedition";
import {innParty} from "../innParty";
import {classSpellSlots,spellBudget,spellSource} from "./casting";
import {lifeSpellSource} from "./lifeSpells";

export function canRestoreInField(hero:Character,base:2|5){
  const spell=base===5?"Greater Restoration":"Lesser Restoration";
  const source=lifeSpellSource(hero,spell,"2014")??spellSource(hero,spell,base,"2014");
  if(!source||!classSpellSlots(hero,"2014").byClass[source]?.[base])return false;
  return ["artificer","bard","cleric","druid"].includes(source)||
    base===2&&["paladin","ranger"].includes(source);
}

type Remedy={label:string;action:{kind:"cast";spell:string;tier:number;target:string;drainId?:string;venomUntil?:number}};

// Field positions are abstract. Only the current company can be touched.
// Submit the exact application or venom clock the player chose. The locked
// server revision checks the caster, target, cost and current affliction.
export function fieldRestorationOptions(hero:Character,v:InnVitals,clock:RestClock,worldMs:number){
  const options:Remedy[]=[];
  if(!v.hp||!v.drainApplications&&!v.venom)return options;
  const {book,max,used}=spellBudget(hero,"2014");
  const ready=book.prepared?.length?book.prepared:book.known;
  const listed=(spell:string)=>ready?.some(entry=>{
    const name=typeof entry==="string"?entry:(entry as {name?:string})?.name;
    return name?.trim().toLowerCase().replace(/[-_ ]+/g," ")===spell;
  });
  const now=worldMs+(clock.elapsedHours??0)*hourMs;
  const actors=[{id:"player",name:hero.name},...innParty(hero.level).flatMap(n=>{
    const id="companion-"+n.id,member=v.allies?.[id];
    return clock.roster?.ids.includes(n.id)&&member&&!member.fallen?.dead&&(member.fallen?.failures??0)<3?
      [{id,name:n.name}]:[];
  })];
  for(const [spell,base] of [["Greater Restoration",5],["Lesser Restoration",2]] as const){
    const domain=lifeSpellSource(hero,spell,"2014");
    if(!domain&&!listed(spell.toLowerCase()))continue;
    if(!canRestoreInField(hero,base))continue;
    for(const {id:target,name} of actors){
      const venomUntil=v.venom?.[target];
      for(let tier=base;tier<=9;tier++){
        if((max[tier]??0)<=(used[tier]??0))continue;
        const prefix=name+" · "+spell+" "+tier+" · ";
        if(base===5){
          const drains=v.drainApplications?.[target];
          if(!Array.isArray(drains))continue;
          drains.forEach((d,i)=>{
            if(d?.id&&Number.isSafeInteger(d.amount)&&d.amount>0)
              options.push({label:prefix+"#"+(i+1)+" +"+d.amount+" max HP · 100 gp dust",
                action:{kind:"cast",spell,tier,target,drainId:d.id}});
          });
        }else if(venomUntil&&venomUntil>now&&venomUntil-now<=hourMs){
          options.push({label:prefix+"Cure spider venom",action:{kind:"cast",spell,tier,target,venomUntil}});
        }
      }
    }
  }
  return options;
}
