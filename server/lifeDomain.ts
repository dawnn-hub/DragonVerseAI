import type {Character} from "@shared/schema";
import {lifeClericLevel} from "@shared/rulesEngine/lifeSpells";
import {hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {coverBetween} from "@shared/rulesEngine/cover";
import type {Battle,Command,FeatureOption} from "@shared/rulesEngine/battle";
import type {createResolver,Status} from "@shared/rulesEngine/resolution";
import {mountedHeal} from "./mounted";
import {dead} from "./firstAid";

type Engine=ReturnType<typeof createResolver>;
type Choice=NonNullable<FeatureOption["preserveLife"]>;
type Allocation=Extract<Command,{kind:"feature"}>["allocation"];

export function lifeLevel(hero:Character,b:Battle){
  return lifeClericLevel(hero,b.rules.edition);
}

// Disciple uses the expended slot's level even for a multiclass spell.
// Supreme replaces the dice themselves, so there is no RNG call to replay.
export function restorativeRoll(r:Engine,name:string,heal:{dice:number;sides:number;bonus:number},tier:number,life:number){
  const disciple=life&&tier?2+tier:0;
  const bonus=heal.bonus+disciple;
  if(disciple)r.events.push({kind:"effect",message:"Disciple of Life · +"+disciple+" HP per recipient"});
  if(life>=17){
    const total=Math.max(0,heal.dice*heal.sides+bonus);
    r.events.push({kind:"effect",message:"Supreme Healing · "+name+" · "+total+" HP"});
    return (_conditions:Status[])=>total;
  }
  // Mass healing keeps one shared roll for ordinary recipients. Those
  // under Beacon get the maximum even if the caster isn't protected.
  let shared:number|undefined;
  return (conditions:Status[])=>{
    if(r.hasBeacon(conditions))return r.healing(name,heal.sides,heal.dice,bonus,conditions);
    return shared??=Math.max(0,r.roll(name,heal.sides,heal.dice,bonus).total);
  };
}

// Use the active loadout for an emblem or worn symbol. A carried symbol
// needs a hand free. A component pouch cannot substitute for a holy symbol.
function canPresent(hero:Character,b:Battle){
  const sheet=resolveCharacter(hero);
  const isSymbol=(item:{name?:string;quantity?:number;subtype?:string;holySymbol?:boolean})=>
    item&&(item.quantity??1)>0&&(item.holySymbol===true||/\bholy[-_ ]symbol\b/i.test(item.name+" "+item.subtype));
  if(sheet.hero.inventory.some(isSymbol))return true;
  const held=sheet.hero.inventory.filter(i=>i.damage||/weapon|shield|main.?hand|off.?hand/i.test([i.equippedSlot,i.type,i.category].join(" ")));
  return held.length+Number(!!b.grip)<2&&Array.isArray(sheet.carried)&&sheet.carried.some(isSymbol);
}

export function preserveOption(hero:Character,b:Battle,level:number,uses:number):FeatureOption{
  const recipients:Choice["recipients"]=[];
  function add(id:string,name:string,hp:number,max:number,p:Hex){
    const cap=Math.floor(max/2)-hp;
    if(cap>0&&hexDistance(b.position,p)<=6&&coverBetween(b,b.position,p)!=="total")
      recipients.push({id,name,hp,cap});
  }
  add("player",hero.name,b.frame.hp,b.maxHp,b.position);
  for(const a of b.frame.party){
    const info=b.initiative.combatants.find(t=>t.id===a.id);
    if(!info||dead(b,a.id)||!a.currentHp&&b.summons?.ids.includes(a.id))continue;
    add(a.id,info.name,a.currentHp,info.maxHp,a.position);
  }
  if(b.mount?.hp||b.mount?.stable)add("inn-mount",b.mount.name,b.mount.hp,b.mount.maxHp,b.mount.position);
  const pool=5*level;
  return {id:"divine:preserveLife",label:"Preserve Life · "+pool+" HP ("+Math.max(0,uses)+")",cost:"Action",
    reason:uses<1?"Rest required":b.wild?"Revert Wild Shape":!canPresent(hero,b)?"Present a holy symbol":
      !recipients.length?"No eligible allies within 30 ft":undefined,
    preserveLife:{pool,recipients}};
}

// Rebuilt by divineOptions under the character lock. Validate the entire
// split before updating HP or the shared Channel Divinity counter.
export function restoreLife(hero:Character,b:Battle,r:Engine,choice:Choice,allocation:Allocation){
  if(!allocation?.length)throw new RangeError("Choose how to divide Preserve Life");
  const ids=new Set<string>();
  let remaining=choice.pool;
  for(const {target,amount} of allocation){
    const entry=choice.recipients.find(a=>a.id===target);
    if(!entry||ids.has(target)||!Number.isInteger(amount)||amount<1||amount>entry.cap||amount>remaining)
      throw new RangeError("Invalid Preserve Life allocation");
    ids.add(target);
    remaining-=amount;
  }
  for(const {target,amount} of allocation){
    const entry=choice.recipients.find(a=>a.id===target)!;
    if(target==="player")b.frame.hp+=amount;
    else if(target==="inn-mount"&&b.mount){
      mountedHeal(b,hero,b.mount.hp+amount);
    }else b.frame.party.find(a=>a.id===target)!.currentHp+=amount;
    if(b.deathSaves)delete b.deathSaves[target];
    r.events.push({kind:"effect",message:"Preserve Life · "+entry.name+" regains "+amount+" HP"});
  }
}
