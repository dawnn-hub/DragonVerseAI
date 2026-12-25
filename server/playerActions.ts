import {drinkAntitoxin,isAntitoxin} from "./innAntitoxin";
import {mountedHeal,mountId} from "./mounted";
import {abilityChoices} from "@shared/rulesEngine/abilities";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {createResolver,defaults,type Die} from "@shared/rulesEngine/resolution";
import {currentSpeed,type Battle,type Command} from "@shared/rulesEngine/battle";
import type {Character} from "@shared/schema";
import {castSpell,stopFocus} from "./battleSpells";

type Action=Extract<Command,{kind:"cast"|"drink"|"ability"|"lay"}>;
const potions=new Map([
  ["potion of healing",[2,2]],["healing potion",[2,2]],
  ["greater healing potion",[4,4]],["potion of greater healing",[4,4]],
  ["superior healing potion",[8,8]],["potion of superior healing",[8,8]],
  ["supreme healing potion",[10,20]],["potion of supreme healing",[10,20]]
]);

export function resolvePlayerAction(b:Battle,hero:Character,c:Action,die:Die,terrain?:Record<string,number>){
  const r=createResolver(die,{...defaults,...b.rules}),f=b.frame;
  if(c.kind==="cast")return castSpell(b,hero,c,r,undefined,terrain);
  if(c.kind==="drink"){
    if(isAntitoxin(c.name)){
      drinkAntitoxin(b,hero,!!c.fast,r.events);
      return r.events;
    }
    if(c.fast)throw new RangeError("Fast Hands cannot drink a magic potion");
  }
  const log=(message:string)=>r.events.push({kind:"effect",message});
  const name=c.kind==="lay"?"Lay on Hands":c.name;
  const choice=c.kind!=="drink"?abilityChoices(hero,b).find(a=>a.name===name):undefined;
  if(c.kind!=="drink"&&(!choice||choice.reason))throw new RangeError(name+" unavailable"+(choice?.reason?" · "+choice.reason:""));
  const bonus=c.kind==="drink"?b.rules.edition==="2024":choice?.cost==="Bonus";
  const resources=b.resources??{wind:false,rages:0,lay:0};
  if(c.kind==="ability"&&c.name==="Reckless Attack"){
    b.reckless="armed";
    log("Reckless Attack · begins on your first attack");
    return r.events;
  }
  if(c.kind==="ability"&&c.name==="Action Surge"){
    b.resources={...resources,surges:(resources.surges??0)+1};
    b.surged=true;f.action=false;b.slots=0;delete b.loadingShot;
    log("Action Surge · additional action"+(b.rules.edition==="2024"?" except Magic":""));
    return r.events;
  }
  if(bonus?f.bonus:f.action||b.slots)throw new RangeError(bonus?"Bonus action spent":"Action spent");
  const {levels}=resolveCharacter(hero);
  const missing=b.maxHp-f.hp;
  let healing=0;
  if(c.kind==="drink"){
    const name=c.name.toLowerCase(),formula=potions.get(name);
    const items=hero.inventory as Array<{name:string;quantity?:number;isConsumable?:boolean}>;
    const item=Array.isArray(items)&&items.find(i=>i.name?.toLowerCase()===name&&i.isConsumable!==false&&(i.quantity??1)>0);
    if(!item||!formula||!missing)throw new RangeError("No matching healing potion or already at full HP");
    healing=r.healing(c.name,4,formula[0],formula[1],f.conditions);
    if((item.quantity??1)>1)item.quantity=item.quantity!-1;
    else items.splice(items.indexOf(item),1);
  }else if(c.kind==="lay"||c.name==="Lay on Hands"){
    const plan=choice!.lay!;
    const target=plan.targets.find(a=>a.id===(c.kind==="lay"?c.target:"player"));
    if(!target)throw new RangeError("Target unavailable or out of reach");
    const amount=c.kind==="lay"?c.amount:Math.min(target.missing,choice!.remaining!);
    const indices=new Set(c.kind==="lay"?c.remedies:[]);
    const cures=target.remedies.filter(s=>indices.has(s.index));
    const cost=amount+5*cures.length;
    if(!cost||cost>choice!.remaining!||amount>target.missing||(!plan.modern&&amount&&indices.size)||
       cures.length!==indices.size||c.kind==="lay"&&indices.size!==c.remedies.length)
      throw new RangeError("Invalid Lay on Hands allocation");
    if(target.id===mountId&&b.mount){
      if(cures.length){
        delete b.mount.venom;
        delete b.mount.venomElapsedMs;
        log("Lay on Hands · "+target.name+" recovered from spider venom and paralysis");
      }
      if(amount){
        b.resources=resources;
        mountedHeal(b,hero,b.mount.hp+amount);
      }
    }else{
      const ally=f.party.find(a=>a.id===target.id);
      if(ally)ally.currentHp+=amount;
      else f.hp+=amount;
      if(amount&&b.deathSaves)delete b.deathSaves[target.id];
      const actor=ally??f;
      const venom=!plan.modern&&actor.conditions.some((s,i)=>
        indices.has(i)&&s.id==="poisoned"&&s.source==="inn-spider-venom");
      actor.conditions=actor.conditions.filter((s,i)=>{
        if(venom&&s.id==="paralyzed"&&s.source==="inn-spider-venom")return false;
        if(!indices.has(i))return true;
        if(s.source==="Ghoul claws"&&b.clawTurns)delete b.clawTurns[target.id];
        log("Lay on Hands · "+target.name+" recovered from "+s.name);
        return false;
      });
    }
    resources.lay+=cost;
    if(amount)log("Lay on Hands restores "+amount+" HP to "+target.name);
  }else if(c.name==="Dodge"){
    f.dodge=true;
    log("Dodge until the start of your next turn");
  }else if(c.name==="Stillness of Mind"){
    const i=f.conditions.findIndex(s=>s.duration!==0&&["charmed","frightened"].includes(s.id.toLowerCase()));
    log("Stillness of Mind · ended "+f.conditions.splice(i,1)[0].name);
  }else if(c.name==="Patient Defense"||c.name==="Step of the Wind"||c.name==="Step of the Wind (Disengage)"){
    const modern=b.rules.edition==="2024";
    resources.ki=(resources.ki??0)+1;
    if(modern||c.name==="Step of the Wind (Disengage)")b.disengaged=true;
    if(c.name==="Patient Defense"){
      f.dodge=true;
      if(modern&&levels.monk>=10){
        const sides=levels.monk>=17?12:levels.monk>=11?10:8;
        f.temp=Math.max(f.temp,r.roll("Heightened Focus",sides,2,0).total);
        log("Heightened Focus · "+f.temp+" temporary HP");
      }
      log("Patient Defense · Dodge"+(modern?" and Disengage":""));
    }else if(c.name==="Step of the Wind"){
      const speed=currentSpeed(b);
      b.dashes=(b.dashes??0)+1;
      b.movement-=speed;
      log("Step of the Wind · "+speed+" ft extra movement"+(modern?" and Disengage":""));
    }else log("Step of the Wind · Disengage");
  }else if(c.name==="End Rage"){
    f.raging=false;f.rageTurns=0;
    log("Rage ended voluntarily");
  }else if(c.name==="Extend Rage"){
    (b.effects??={}).rageExtend=1;
    log("Rage extended");
  }else if(c.name==="Rage"){
    stopFocus(b,hero.id);
    f.raging=true;f.rageTurns=b.rules.edition==="2024"?100:10;resources.rages++;
    log("Rage · physical resistance and Strength attack damage bonus");
  }else if(c.name==="Second Wind"){
    healing=r.healing(c.name,10,1,levels.fighter,f.conditions);
    if(b.rules.edition==="2024")resources.winds=(resources.winds??Number(!!resources.wind))+1;
    resources.wind=true;
  }
  if(healing){
    f.hp+=Math.min(missing,healing);
    log(name+" restores "+Math.min(missing,healing)+" HP");
  }
  b.resources=resources;
  if(bonus)f.bonus=true;else f.action=true;
  return r.events;
}
