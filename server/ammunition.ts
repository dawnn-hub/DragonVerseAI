import type {Character} from "@shared/schema";
import {hexDistance} from "@shared/combatAI";
import {weaponProfile} from "@shared/combatStats";
import type {Battle} from "@shared/rulesEngine/battle";
import {resolveCharacter} from "@shared/rulesEngine/character";
import type {Trace} from "@shared/rulesEngine/resolution";
import {meleeProfile} from "@shared/rulesEngine/strike";

import {count,projectile,type Item} from "@shared/rulesEngine/projectiles";

// Called on the working copy after attack resolution. A miss also spends a
// projectile. The battle transaction rolls back the roll and inventory together.
export function spendAmmunition(hero:Character,b:Battle,targetId:string,events:Trace,objectPosition?:Battle["position"]):void{
  const sheet=resolveCharacter(hero),weapon=sheet.weapon as (NonNullable<typeof sheet.weapon>&Item)|null;
  if(!weapon)return;
  const profile=weaponProfile(weapon);
  if(!profile.ranged&&!profile.thrown)return;
  const items:Item[]=Array.isArray(hero.inventory)?hero.inventory:[];
  const log=(message:string)=>events.push({kind:"effect",message});
  if(profile.thrown){
    const position=objectPosition??b.frame.enemies.find(a=>a.id===targetId)?.position;
    if(!position)throw new RangeError("Missing thrown weapon target");
    if(!profile.ranged&&hexDistance(b.position,position)*5<=meleeProfile(sheet.hero).reach)return;
    if((!weapon.requiresAttunement||weapon.attuned)&&(weapon.returning||/\breturning\b/i.test(weapon.properties??""))){
      log(weapon.name+" returns to your hand");
      return;
    }
    const ref=weapon.visibleId??weapon.id;
    const stack=ref!=null?items.find(i=>(i.visibleId??i.id)===ref):
      items.find(i=>i.name===weapon.name&&(i.equipped||i.equippedSlot))??items.find(i=>i.name===weapon.name);
    const key="thrown:"+(ref??weapon.name);
    if(b.effects?.[key])throw new RangeError(weapon.name+" already thrown. Recover after this fight.");
    const left=(stack?count(stack):1)-1;
    if(left<0)throw new RangeError("No thrown weapons left");
    // Preserve the last equipped item (including legacy slot-only saves).
    // The last throw is recovered automatically when this encounter closes.
    if(left===0)(b.effects??={})[key]=1;
    else if(stack)stack.quantity=left;
    log(weapon.name+" thrown · "+left+" left"+(!left?" · last copy recovered after combat":""));
    return;
  }
  const shot=projectile(items,weapon);
  if(!shot)return;
  const {kind,stack,stacks}=shot;
  // Leave an empty stack so the next request cannot revert to unlimited shots.
  stack.quantity=count(stack)-1;
  log(weapon.name+" · spent 1 "+kind+" · "+stacks.reduce((n,i)=>n+count(i),0)+" left");
}
