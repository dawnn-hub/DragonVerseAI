import {getHexNeighbors,hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {getAbilityMod} from "@shared/combatStats";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {key,type Battle} from "@shared/rulesEngine/battle";
import type {createResolver} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {getSpellEffect} from "@shared/spellcasting";
import {friendlyArea} from "./areaDamage";
import {dead} from "./firstAid";
import {monsterDamage} from "./monsterDamage";

type Engine=ReturnType<typeof createResolver>;
type Zone=NonNullable<Battle["spellZone"]>;
const bonfire="create bonfire",moon="moonbeam",daggers="cloud of daggers",sphere="flaming sphere";
const log=(r:Engine,message:string)=>r.events.push({kind:"effect",message});
export const isZone=(name:string,edition:string)=>edition==="2014"&&[moon,daggers,bonfire,sphere].includes(name);
const inside=(z:Zone,p:Hex)=>hexDistance(z.center,p)<=(z.name===moon||z.name===sphere?1:0);
function current(b:Battle){
  const z=b.spellZone;
  if(!z)return;
  if(!isZone(z.name,b.rules.edition)||b.frame.focus?.spellName!==z.name||z.rounds<=0){
    delete b.spellZone;
    return;
  }
  return z;
}
function position(b:Battle,id:string){
  return id==="player"?b.position:b.frame.party.find(a=>a.id===id)?.position??
    b.frame.enemies.find(a=>a.id===id)?.position;
}

function damage(b:Battle,hero:Character,r:Engine,z:Zone,id:string){
  const p=position(b,id);
  if(!p||!inside(z,p)||dead(b,id))return;
  const enemy=b.frame.enemies.find(a=>a.id===id);
  if(enemy&&!enemy.currentHp)return;
  const spell=getSpellEffect(z.name);
  if(!spell?.damage)return;
  const count=z.name===moon||z.name===sphere?z.tier:z.name===daggers?2*z.tier:
    1+Number(hero.level>=5)+Number(hero.level>=11)+Number(hero.level>=17);
  const amount=r.roll(z.name,spell.damage.sides,count,0).total;
  if(enemy){
    const def=b.monsters.find(m=>m.id===id)!;
    const m=MONSTER_REGISTRY[def.template],stat=spell.save;
    const saved=!!stat&&r.save(def.name,stat,m.savingThrows?.[stat]??getAbilityMod(m.abilityScores[stat]),z.dc,enemy.conditions);
    if(saved&&!spell.saveHalf)return;
    monsterDamage(b,enemy)(r,[{name:z.name,type:String(spell.damage.type),dice:String(amount),magic:true}],{half:saved});
    log(r,def.name+" · "+z.name+" · "+enemy.currentHp+" HP remaining");
  }else{
    friendlyArea(b,hero,r,{...spell,areaOfEffect:spell.areaOfEffect??{type:"cube",size:5}},
      amount,z.dc,z.name,z.center,()=>true,undefined,undefined,id);
    current(b); // Concentration can break on the caster's own damage.
  }
}

// 2014 Sage Advice: placing or moving an area over a creature isn't entry.
// Create Bonfire has a separate immediate save on creation.
export function castZone(b:Battle,hero:Character,r:Engine,name:string,tier:number,dc:number,center:Hex,rounds:number){
  if(!isZone(name,b.rules.edition))throw new RangeError("Unsupported persistent spell");
  const z:Zone={name,tier,dc,center:{...center},rounds,entered:[],turn:b.round+":player"};
  b.spellZone=z;
  log(r,name+" · "+key(center)+" · "+rounds+" rounds");
  if(name===bonfire){
    for(const id of [...b.frame.enemies,...b.frame.party].map(a=>a.id).concat("player"))
      damage(b,hero,r,z,id);
  }
}

export function zoneStart(b:Battle,hero:Character,r:Engine,id:string){
  const z=current(b),turn=b.round+":"+id;
  if(!z||z.turn===turn)return;
  z.turn=turn;
  z.entered=[];
  if(id==="player"){
    b.frame.focus!.roundsCast++;
    if(--z.rounds<=0){
      log(r,z.name+" · concentration expires");
      delete b.spellZone;
      delete b.frame.focus;
      return;
    }
  }
  if(z.name!==bonfire&&z.name!==sphere)damage(b,hero,r,z,id);
}

export function zoneEnter(b:Battle,hero:Character,r:Engine,id:string,prior:Hex){
  const z=current(b),p=position(b,id);
  if(!z||z.name===sphere||!p||inside(z,prior)||!inside(z,p)||z.entered.includes(id))return;
  z.entered.push(id);
  damage(b,hero,r,z,id);
}

export function zoneEnd(b:Battle,hero:Character,r:Engine,id:string){
  const z=current(b);
  if(!z||(z.name!==bonfire&&z.name!==sphere)||z.entered.includes("end:"+id))return;
  z.entered.push("end:"+id);
  damage(b,hero,r,z,id);
}

function occupants(b:Battle){
  const occupied=new Map<string,string>();
  for(const a of b.frame.enemies)if(a.currentHp>0)occupied.set(key(a.position),a.id);
  for(const a of b.frame.party)if(!dead(b,a.id))occupied.set(key(a.position),a.id);
  if(!dead(b,"player"))occupied.set(key(b.position),"player");
  return occupied;
}

// Validate before the slot, concentration, and potential Counterspell are spent.
export function validateZoneTarget(b:Battle,name:string,to:Hex){
  if(name===sphere&&occupants(b).has(key(to)))throw new RangeError("Flaming Sphere requires an unoccupied space");
}

// Find an open path of at most six hexes. The sphere travels by distance,
// ignoring extra walking costs. The terrain snapshot has no heights or pit
// widths, so blocked tiles are conservatively treated as solid obstacles.
function rollSphere(b:Battle,hero:Character,r:Engine,z:Zone,to:Hex,terrain:Record<string,number>){
  if(b.frame.bonus)throw new RangeError("Moving Flaming Sphere requires a bonus action");
  const dest=key(to),occupied=occupants(b),target=occupied.get(dest);
  if(hexDistance(z.center,to)>6)throw new RangeError("Flaming Sphere can move up to 30 feet");
  const queue=[{at:z.center,steps:0}],seen=new Set([key(z.center)]);
  for(let i=0;i<queue.length;i++){
    const {at,steps}=queue[i];
    if(steps>=6)continue;
    for(const next of getHexNeighbors(at.q,at.r)){
      const k=key(next);
      if(seen.has(k)||!terrain[k])continue;
      if(k===dest){
        // On contact, leave the sphere at the last free hex. Ram damage
        // and the creature's own end-of-turn save are independent.
        z.center=target?at:next;
        b.frame.bonus=true;
        log(r,"Flaming Sphere · "+(target?"ram at ":"moved to ")+dest);
        if(target)damage(b,hero,r,z,target);
        return;
      }
      seen.add(k);
      if(!occupied.has(k))queue.push({at:next,steps:steps+1});
    }
  }
  throw new RangeError("Choose a destination with a clear path within 30 feet");
}

export function moveZone(b:Battle,hero:Character,r:Engine,to:Hex,terrain?:Record<string,number>){
  const z=current(b);
  if(z?.name===sphere){
    if(!terrain)throw new RangeError("Flaming Sphere movement requires terrain");
    return rollSphere(b,hero,r,z,to,terrain);
  }
  if(z?.name!==moon||!b.frame.focus?.roundsCast)throw new RangeError("Moonbeam can move on a later turn");
  if(b.frame.action||b.slots)throw new RangeError("Moving Moonbeam requires an action");
  if(hexDistance(z.center,to)>12)throw new RangeError("Moonbeam can move up to 60 feet");
  z.center={...to};
  b.frame.action=true;
  log(r,"Moonbeam moved to "+key(to));
}
