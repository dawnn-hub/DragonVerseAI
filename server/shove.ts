import {crossesForce} from "@shared/rulesEngine/cover";
import {reveal} from "./opportunity";
import {zoneEnter} from "./spellZones";
import {canEnterWater,fireFormStep,hasFireForm} from "./fireForm";
import {hexDistance} from "@shared/combatAI";
import {contest,freeHand,hold,smallHero} from "./grapple";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {key,stillFighting,type Battle,type Command} from "@shared/rulesEngine/battle";
import {active,createResolver,defaults,type Die} from "@shared/rulesEngine/resolution";
import {attacksPerAction} from "@shared/rulesEngine/strike";
import type {Character} from "@shared/schema";

export function specialAttack(b:Battle,map:Record<string,number>,hero:Character,c:Extract<Command,{kind:"shove"|"grapple"}>,die:Die){
  const f=b.frame,legacy=b.rules.edition==="2014";
  const limit=legacy&&active(f.conditions).has("slow")?1:attacksPerAction(hero);
  if(f.action||b.slots>=limit)throw new RangeError("No attacks left");
  const a=f.enemies.find(e=>e.id===c.target&&e.currentHp>0);
  const def=b.monsters.find(e=>e.id===c.target);
  if(!a||!def||hexDistance(a.position,b.position)!==1)throw new RangeError("Select an enemy within 5 ft");
  if(crossesForce(b,b.position,a.position))throw new RangeError("Wall of Force blocks the target");
  const m=MONSTER_REGISTRY[def.template],ids=active(a.conditions);
  const grapple=c.kind==="grapple";
  if(["Huge","Gargantuan"].includes(m.size)||smallHero(hero)&&m.size==="Large")throw new RangeError("Target is too large");
  const dest={q:2*a.position.q-b.position.q,r:2*a.position.r-b.position.r};
  if(grapple){
    if(b.grip)throw new RangeError("Release your current hold first");
    if(!freeHand(hero))throw new RangeError("Free a hand to grapple");
    if(ids.has("grappled")||m.conditionImmunities.includes("grappled"))throw new RangeError("Target cannot be grappled");
  }else if(c.mode==="push"){
    const fire=hasFireForm(b,a.id),cell=key(dest);
    const blocked=(x:typeof a)=>x.currentHp>0&&key(x.position)===cell;
    const allyThere=f.party.some(blocked)||b.mount?.hp&&!b.mount.riding&&key(b.mount.position)===cell;
    const enemyThere=f.enemies.some(x=>key(x.position)===cell&&(fire?stillFighting(b,x):x.currentHp>0));
    if(!map[cell]&&!canEnterWater(b,a.id,dest)||!fire&&allyThere||enemyThere||crossesForce(b,a.position,dest))
      throw new RangeError("No open hex directly behind the target");
  }else if(ids.has("prone")||m.conditionImmunities.includes("prone")){
    throw new RangeError("Target is already prone or immune");
  }
  const r=createResolver(die,{...defaults,...b.rules});
  const log=(message:string)=>r.events.push({kind:"effect",message});
  const {success,dc}=contest(b,hero,m,a,r,grapple?"Grapple":"Shove");
  // Both are attacks, even on a failed contest. They make no attack roll,
  // and the other targets of an upcast Invisibility keep their benefit.
  if(legacy)reveal(b,f,hero.id,false);
  if(!success)log(def.name+" resists the "+c.kind);
  else if(grapple){
    hold(b,hero,m,a,dc);
    log(hero.name+" grapples "+def.name+" · target speed 0");
  }
  else if(c.mode==="push"){
    // Forced displacement bypasses voluntary movement and reaction triggers.
    const prior=a.position;
    a.position=dest;
    log(def.name+" pushed 5 ft to "+key(dest));
    zoneEnter(b,hero,r,a.id,prior);
    fireFormStep(b,hero,a,prior,r);
  }else{
    a.conditions.push({id:"prone",duration:-1,name:"Prone",source:hero.id});
    log(def.name+" falls prone");
  }
  if(!legacy){
    f.conditions=f.conditions.filter(x=>x.id!=="invisibility");
    if(f.focus?.spellName.toLowerCase()==="invisibility")delete f.focus;
  }
  if(legacy&&!b.slots)b.loadingShot=false;
  f.action=++b.slots>=limit;
  if(!f.action)log("Extra Attack · "+(limit-b.slots)+" remaining");
  return r.events;
}
