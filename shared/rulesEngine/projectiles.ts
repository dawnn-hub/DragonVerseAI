export type Item={id?:string;visibleId?:string;name:string;type?:string;category?:string;subtype?:string;
  equipped?:boolean;equippedSlot?:string;quantity?:number;returning?:boolean;silvered?:boolean;properties?:string;magicBonus?:number;magical?:boolean;isMagic?:boolean;requiresAttunement?:boolean;attuned?:boolean};
function ammoKind(item:Item){
  const typed=[item.category,item.type].some(tag=>/^amm(?:o|unition)$/i.test(tag??""));
  const name=[item.subtype,item.name].join(" ").trim();
  // Avoid interpreting a weapon, quiver description or spell scroll as loose ammunition.
  if(!typed&&!/^(?:silvered )?(?:(?:crossbow|sling|blowgun) )?(?:arrows?|bolts?|bullets?|needles?)(?: \(\d+\))?$/i.test(name))return;
  return name.toLowerCase().match(/\b(arrow|bolt|bullet|needle)s?\b/)?.[1]??"other";
}
export function count(item:Item){
  const n=item.quantity??1;
  if(!Number.isSafeInteger(n)||n<0)throw new RangeError("Invalid ammunition quantity");
  return n;
}

// Damage and the inventory debit must refer to the same projectile,
// including readied strikes and an equipped stack's last shot.
export function projectile(items:Item[],weapon:{name:string}){
  const kind=/crossbow/i.test(weapon.name)?"bolt":/blowgun/i.test(weapon.name)?"needle":
    /sling/i.test(weapon.name)?"bullet":/bow/i.test(weapon.name)?"arrow":undefined;
  if(!kind)return;
  const ammo=items.filter(i=>i&&ammoKind(i));
  if(!ammo.length)return; // Legacy starter gear has no ammunition records.
  const stacks=ammo.filter(i=>ammoKind(i)===kind&&count(i)>0);
  const stack=stacks.find(i=>i.equipped||i.equippedSlot==="ammunition")??stacks[0];
  if(!stack)throw new RangeError("Out of "+kind+"s for "+weapon.name);
  return {kind,stack,stacks};
}
