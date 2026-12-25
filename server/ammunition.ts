import type {Character} from "@shared/schema";
import {hexDistance} from "@shared/combatAI";
import {weaponProfile} from "@shared/combatStats";
import type {Battle} from "@shared/rulesEngine/battle";
import {resolveCharacter} from "@shared/rulesEngine/character";
import type {Trace} from "@shared/rulesEngine/resolution";
import {meleeProfile} from "@shared/rulesEngine/strike";

type Item={id?:string;visibleId?:string;name:string;type?:string;category?:string;subtype?:string;
  equipped?:boolean;equippedSlot?:string;quantity?:number;returning?:boolean};
function ammoKind(item:Item){
  const typed=[item.category,item.type].some(tag=>/^amm(?:o|unition)$/i.test(tag??""));
  const name=[item.subtype,item.name].join(" ").trim();
  // Avoid interpreting a weapon, quiver description or spell scroll as loose ammunition.
  if(!typed&&!/^(?:(?:crossbow|sling|blowgun) )?(?:arrows?|bolts?|bullets?|needles?)(?: \(\d+\))?$/i.test(name))return;
  return name.toLowerCase().match(/\b(arrow|bolt|bullet|needle)s?\b/)?.[1]??"other";
}
function count(item:Item){
  const n=item.quantity??1;
  if(!Number.isSafeInteger(n)||n<0)throw new RangeError("Invalid ammunition quantity");
  return n;
}

// Called on the working copy after attack resolution. A miss also spends a
// projectile. The battle transaction rolls back the roll and inventory together.
export function spendAmmunition(hero:Character,b:Battle,targetId:string,events:Trace):void{
  const sheet=resolveCharacter(hero),weapon=sheet.weapon as (NonNullable<typeof sheet.weapon>&Item)|null;
  if(!weapon)return;
  const profile=weaponProfile(weapon);
  if(!profile.ranged&&!profile.thrown)return;
  const items:Item[]=Array.isArray(hero.inventory)?hero.inventory:[];
  const log=(message:string)=>events.push({kind:"effect",message});
  if(profile.thrown){
    const target=b.frame.enemies.find(a=>a.id===targetId);
    if(!target)throw new RangeError("Missing thrown weapon target");
    if(!profile.ranged&&hexDistance(b.position,target.position)*5<=meleeProfile(sheet.hero).reach)return;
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
  const kind=/crossbow/i.test(weapon.name)?"bolt":/blowgun/i.test(weapon.name)?"needle":
    /sling/i.test(weapon.name)?"bullet":/bow/i.test(weapon.name)?"arrow":undefined;
  if(!kind)return;
  const ammo=items.filter(i=>i&&ammoKind(i));
  if(!ammo.length)return; // Legacy starter gear has no ammunition records.
  const stacks=ammo.filter(i=>ammoKind(i)===kind&&count(i)>0);
  const stack=stacks.find(i=>i.equipped||i.equippedSlot==="ammunition")??stacks[0];
  if(!stack)throw new RangeError("Out of "+kind+"s for "+weapon.name);
  // Leave an empty stack so the next request cannot revert to unlimited shots.
  stack.quantity=count(stack)-1;
  log(weapon.name+" · spent 1 "+kind+" · "+stacks.reduce((n,i)=>n+count(i),0)+" left");
}
