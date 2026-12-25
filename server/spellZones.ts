import {innHalflingLucky} from "./innHalflingLucky";
import {expireWebFire,binding,cleanupZone,footprint,restrain,webWalker} from "./zoneRestraints";
export {escapeZone,cleanupZone} from "./zoneRestraints";
import {observer,sees,visibleFear} from "./battleVision";
import {coverBetween,crossesForce,obscureRadius} from "@shared/rulesEngine/cover";
import {getHexNeighbors,hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {getAbilityMod} from "@shared/combatStats";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {key,type Battle,type ForceWall,freedomMoving} from "@shared/rulesEngine/battle";
import {innParty} from "@shared/innParty";
import {NPC_CLASS_TEMPLATES,getScaledAbilityScores} from "@shared/npcCompanions";
import {active,revivalPenalty,type createResolver,type Trace} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {getSpellEffect} from "@shared/spellcasting";
import {friendlyArea} from "./areaDamage";
import {loseMountDodge,mountBound,mountedArea,mountedSave} from "./mounted";
import {dead} from "./firstAid";
import {guardianStep} from "./guardianDamage";
import {monsterDamage} from "./monsterDamage";

type Engine=ReturnType<typeof createResolver>;
type Zone=NonNullable<Battle["spellZone"]>;
const bonfire="create bonfire",moon="moonbeam",daggers="cloud of daggers",sphere="flaming sphere";
const spikes="spike growth",hadar="hunger of hadar";
const difficult=(z:Zone)=>z.name===spikes||z.name===hadar||binding(z.name);
const wall="wall of force";
const witch="witch bolt";
const guardians="spirit guardians",lightning="call lightning";
const log=(r:Engine,message:string)=>r.events.push({kind:"effect",message});
export const isZone=(name:string,edition:string)=>edition==="2014"&&[wall,"fog cloud","darkness",moon,daggers,bonfire,sphere,guardians,lightning,spikes,hadar,"entangle","web"].includes(name);
const inside=(z:Zone,p:Hex)=>binding(z.name)?footprint(z,p):hexDistance(z.center,p)<=(difficult(z)?4:z.name===guardians?3:z.name===moon||z.name===sphere?1:0);
function current(b:Battle){
  const z=b.spellZone;
  if(!z)return;
  if((z.name!==witch&&!isZone(z.name,b.rules.edition))||b.rules.edition!=="2014"||b.frame.focus?.spellName!==z.name||z.rounds<=0){
    delete b.spellZone;
    cleanupZone(b);
    return;
  }
  if(z.name===guardians)z.center={...b.position};
  return z;
}
const mountId="inn-mount";
function position(b:Battle,id:string){
  if(id===mountId)return b.mount?.hp?b.mount.position:undefined;
  return id==="player"?b.position:b.frame.party.find(a=>a.id===id)?.position??
    b.frame.enemies.find(a=>a.id===id)?.position;
}

// Witch Bolt is anchored to one creature. Losing sight alone does not
// end the connection, but total cover and distance do, even mid-move.
export function checkWitchBolt(b:Battle,events:Trace,otherAction=false){
  const z=b.spellZone;
  if(z?.name!==witch)return;
  if(!current(b))return;
  const foe=b.frame.enemies.find(a=>a.id===z.target);
  if(!otherAction&&foe?.currentHp&&hexDistance(b.position,foe.position)*5<=(z.reach??30)&&
    coverBetween(b,b.position,foe.position)!=="total"){
    z.center={...foe.position};
    return foe;
  }
  delete b.spellZone;
  delete b.frame.focus;
  events.push({kind:"effect",message:"Witch Bolt ends · "+(otherAction?"another action used":"connection broken")});
}

// Difficult terrain from multiple sources does not stack. Keep the
// generated encounter map immutable and leave blocked cells unchanged.
export function spikeCost(b:Battle,to:Hex,base:number,id="player"){
  if(freedomMoving(b,id))return base?5:0;
  if(base&&b.iceStorms?.some(s=>hexDistance(s.center,to)<=4&&coverBetween(b,s.center,to)!=="total"))
    return Math.max(base,10);
  const z=current(b);
  if(z?.name==="web"&&webWalker(b,id))return base;
  return base&&z&&difficult(z)&&inside(z,to)&&coverBetween(b,z.center,to)!=="total"?Math.max(base,10):base;
}
export function spikeTerrain(b:Battle,map:Record<string,number>,id="player"){
  const z=current(b),freedom=freedomMoving(b,id);
  if(freedom)map=Object.fromEntries(Object.entries(map).map(([cell,cost])=>[cell,cost?5:0]));
  // Hail is independent of concentration. Overlay it even when the mover
  // hasn't recognized Spike Growth, without exposing the hidden spikes.
  if(!freedom&&b.iceStorms?.length){
    map={...map};
    for(const {center} of b.iceStorms){
      for(let q=center.q-4;q<=center.q+4;q++)for(let r=center.r-4;r<=center.r+4;r++){
        const p={q,r},k=key(p);
        if(map[k]&&hexDistance(p,center)<=4&&coverBetween(b,center,p)!=="total")map[k]=Math.max(10,map[k]);
      }
    }
  }
  if(z?.name===wall){
    const start=position(b,id);
    if(!start||z.wall?.shape==="panels")return map;
    const radius=(z.wall?.radius??10)/5;
    const inside=hexDistance(start,z.center)<=radius;
    const accessible:Record<string,number>={};
    for(const [k,cost] of Object.entries(map)){
      const [q,r]=k.split(",").map(Number);
      if((hexDistance({q,r},z.center)<=radius)===inside)accessible[k]=cost;
    }
    return accessible;
  }
  if(freedom||!z||!difficult(z)||z.unaware?.includes(id)||z.name==="web"&&webWalker(b,id))return map;
  const costs={...map};
  for(let q=z.center.q-4;q<=z.center.q+4;q++)for(let r=z.center.r-4;r<=z.center.r+4;r++){
    const to={q,r},k=key(to);
    if(map[k])costs[k]=spikeCost(b,to,map[k],id);
  }
  return costs;
}

// The aura changes speed while inside, not the movement cost per tile.
// A creature entering after spending half its movement stops there. Leaving
// the aura restores its normal speed minus distance already traveled.
function protectedFromAura(b:Battle,z:Zone,id:string,p:Hex){
  return id==="player"||z.exempt?.includes(id)||coverBetween(b,z.center,p)==="total";
}
export function zonePath(b:Battle,id:string,path:Hex[],map:Record<string,number>,budget:number){
  const z=current(b);
  let prior=position(b,id),spent=0;
  if(z?.name===wall&&prior){
    for(let i=0;i<path.length;i++){
      if(crossesForce(b,prior,path[i]))return path.slice(0,i);
      prior=path[i];
    }
    return path;
  }
  if(z&&difficult(z)){
    for(let i=0;i<path.length;i++){
      spent+=spikeCost(b,path[i],map[key(path[i])]??5,id);
      if(spent>budget)return path.slice(0,i);
    }
    return path;
  }
  if(z?.name!==guardians||!prior||z.exempt?.includes(id)||id==="player")return path;
  for(let i=0;i<path.length;i++){
    const reduced=!freedomMoving(b,id)&&inside(z,prior)&&!protectedFromAura(b,z,id,prior);
    spent+=map[key(path[i])]??5;
    if(spent>(reduced?Math.floor(budget/2):budget))return path.slice(0,i);
    prior=path[i];
  }
  return path;
}

function damage(b:Battle,hero:Character,r:Engine,z:Zone,id:string,end=false){
  const p=position(b,id);
  if(!p||!inside(z,p)||dead(b,id))return;
  if(z.name===guardians&&protectedFromAura(b,z,id,p))return;
  const enemy=b.frame.enemies.find(a=>a.id===id);
  if(enemy&&!enemy.currentHp)return;
  const spell=getSpellEffect(z.name);
  if(!spell?.damage)return;
  // In 2014 Hadar has two independent effects. Neither scales by slot.
  // The cold is automatic and only the end-of-turn acid allows a save.
  const cover=z.name===hadar?coverBetween(b,z.center,p):0;
  if(cover==="total")return;
  const stat=z.name===hadar&&!end?undefined:spell.save;
  const type=z.name===hadar&&end?"acid":z.name===guardians&&z.damageType==="necrotic"?"necrotic":spell.damage.type;
  const count=z.name===spikes||z.name===hadar?2:z.name===moon||z.name===sphere||z.name===guardians?z.tier:z.name===daggers?2*z.tier:
    1+Number(hero.level>=5)+Number(hero.level>=11)+Number(hero.level>=17);
  const label=z.name===hadar?z.name+" · "+type:z.name;
  const amount=r.roll(label,spell.damage.sides,count,0).total;
  if(id===mountId){
    mountedArea(b,hero,r,{...spell,save:stat,damage:{...spell.damage,type}},amount,z.dc,cover);
  }else if(enemy){
    const def=b.monsters.find(m=>m.id===id)!;
    const m=MONSTER_REGISTRY[def.template];
    const saved=!!stat&&r.save(def.name,stat,m.savingThrows?.[stat]??getAbilityMod(m.abilityScores[stat]),z.dc,enemy.conditions,cover);
    if(saved&&!spell.saveHalf)return;
    monsterDamage(b,enemy)(r,[{name:z.name,type,dice:String(amount),magic:true}],{half:saved});
    log(r,def.name+" · "+z.name+" · "+enemy.currentHp+" HP remaining");
  }else{
    friendlyArea(b,hero,r,{...spell,save:stat,damage:{...spell.damage,type},areaOfEffect:spell.areaOfEffect??{type:"cube",size:5}},
      amount,z.dc,z.name,z.center,()=>true,undefined,undefined,id);
    current(b); // Concentration can break on the caster's own damage.
  }
}

// The cloud stays over the original casting location. Unlike an entry
// hazard each bolt is a simultaneous event with one shared damage roll.
function validateBolt(b:Battle,origin:Hex,to:Hex){
  if(hexDistance(origin,to)>12)throw new RangeError("Aim under the cloud within 60 feet of its center");
  if(!sees(b,observer(b),{id:"bolt",position:to,conditions:[]}))throw new RangeError("You must see the strike point");
}
function bolt(b:Battle,hero:Character,r:Engine,z:Zone,to:Hex){
  const spell=getSpellEffect(lightning)!;
  const hit=(p:Hex)=>hexDistance(to,p)<=1;
  const amount=r.roll(lightning,10,z.tier,0).total;
  log(r,"Call Lightning · strike at "+key(to));
  for(const a of b.frame.enemies){
    if(!a.currentHp||!hit(a.position))continue;
    const def=b.monsters.find(m=>m.id===a.id)!,m=MONSTER_REGISTRY[def.template];
    const saved=r.save(def.name,"dex",m.savingThrows?.dex??getAbilityMod(m.abilityScores.dex),z.dc,a.conditions);
    monsterDamage(b,a)(r,[{name:lightning,type:"lightning",dice:String(amount),magic:true}],{half:saved});
    log(r,def.name+" · "+a.currentHp+" HP remaining");
  }
  friendlyArea(b,hero,r,{...spell,areaOfEffect:{type:"sphere",size:5}},amount,z.dc,lightning,to,hit);
  current(b);
}

// NPCs who did not see the transformation get a Perception check before
// planning their route. The caster knows where they created the hazard.
export function hiddenSpikes(b:Battle,r:Engine,z:Zone,heroId:string,witnesses?:string[]){
  const concealed:string[]=[];
  for(const a of [...b.frame.enemies,...b.frame.party]){
    // Seeing the ground later doesn't mean the creature saw the casting.
    if(!a.currentHp||(witnesses?witnesses.includes(a.id):sees(b,a,{id:"ground",position:z.center,conditions:[]})))continue;
    const def=b.monsters.find(m=>m.id===a.id),monster=def&&MONSTER_REGISTRY[def.template];
    const npc=!monster&&b.levels?innParty(b.levels[0]).find(n=>"companion-"+n.id===a.id):undefined;
    const cls=npc&&NPC_CLASS_TEMPLATES[npc.class.toLowerCase()];
    const wis=monster?.abilityScores.wis??(npc&&cls?getScaledAbilityScores(cls.baseStats,cls.primaryAbility,npc.level).wis:10);
    const bonus=monster?.skills?.perception??getAbilityMod(wis);
    const ids=active(a.conditions),label=def?.name??npc?.name??a.id;
    const fear=visibleFear(b,a,heroId),low=ids.has("poisoned")||fear;
    const penalty=b.rules.edition==="2014"?revivalPenalty(a.conditions):0;
    const check=r.roll(label+" · spot Spike Growth DC "+z.dc+(fear?" · frightened":"")+
      (penalty?" · Raise Dead −"+penalty:""),20,low?2:1,bonus-penalty,low?"low":"sum",innHalflingLucky(b,a.id));
    if(check.total<z.dc)concealed.push(a.id);
    log(r,label+(check.total>=z.dc?" spotted the spikes":" did not recognize the hazard"));
  }
  return concealed;
}

// 2014 Sage Advice: placing or moving an area over a creature isn't entry.
// Create Bonfire has a separate immediate save on creation.
export function castZone(b:Battle,hero:Character,r:Engine,name:string,tier:number,dc:number,center:Hex,rounds:number,shape?:ForceWall){
  if(!isZone(name,b.rules.edition))throw new RangeError("Unsupported persistent spell");
  const z:Zone={name,tier,dc,center:{...center},rounds,entered:[],turn:b.round+":player"};
  const radius=obscureRadius(name,tier);
  if(radius)log(r,name+" · "+radius*5+" ft radius · heavily obscured");
  if(name===wall&&shape){
    z.wall={...shape};
    log(r,shape.shape==="panels"?"Wall of Force · "+shape.count*10+" ft wall · "+["E","SE","SW","W","NW","NE"][shape.direction]:
      "Wall of Force · "+shape.shape+" · "+shape.radius+" ft radius");
  }
  if(name===guardians){
    z.center={...b.position};
    z.exempt=b.frame.party.filter(a=>sees(b,observer(b),a)).map(a=>a.id);
    if(b.mount?.hp&&sees(b,observer(b),{id:mountId,position:b.mount.position,conditions:[]}))z.exempt.push(mountId);
    const alignment=(hero.backgroundDetails as {alignment?:string}|null)?.alignment??"";
    z.damageType=/evil|^[lcn]e$/i.test(alignment.trim())?"necrotic":"radiant";
    log(r,"Spirit Guardians · "+z.damageType+" · "+z.exempt.length+" companions protected");
  }
  if(name===spikes)z.unaware=hiddenSpikes(b,r,z,hero.id);
  if(name===lightning)z.center={...b.position};
  b.spellZone=z;
  log(r,name+" · "+key(center)+" · "+rounds+" rounds");
  if(name==="entangle"){
    bindMount(b,hero,r,z);
    for(const a of [...b.frame.enemies,...b.frame.party,observer(b)])restrain(b,hero,r,a.id);
  }
  if(name===lightning)bolt(b,hero,r,z,center);
  if(name===bonfire){
    for(const id of [...b.frame.enemies,...b.frame.party].map(a=>a.id).concat(mountId,"player"))
      damage(b,hero,r,z,id);
  }
}

// Mount restraints belong to the zone. Losing concentration clears them
// without consuming the rider’s action or changing their own conditions.
function bindMount(b:Battle,hero:Character,r:Engine,z:Zone){
  const m=b.mount;
  if(!m?.hp||!footprint(z,m.position)||freedomMoving(b,mountId))return;
  const cover=coverBetween(b,z.center,m.position);
  if(cover==="total")return;
  if(!mountedSave(b,hero,r,z.name==="web"?"dex":"str",z.dc,cover)){
    z.boundMount=true;
    log(r,m.name+" restrained by "+z.name);
    loseMountDodge(b,r.events);
  }
}

export function zoneStart(b:Battle,hero:Character,r:Engine,id:string,opening=false){
  const z=current(b),turn=b.round+":"+id;
  if(!z||z.turn===turn)return;
  z.turn=turn;
  z.entered=[];
  // An opening turn inside a returning hazard has not spent a new round.
  // Travel has already charged elapsed time, including any partial round.
  if(id==="player"&&!opening){
    b.frame.focus!.roundsCast++;
    if(--z.rounds<=0){
      log(r,z.name+" · concentration expires");
      delete b.spellZone;
      delete b.frame.focus;
      cleanupZone(b);
      return;
    }
  }
  if(z.name==="web"){
    expireWebFire(b,z);
    if(id===(b.mount?.independent?mountId:"player")&&b.mount?.hp){
      const p=b.mount.position;
      if(!footprint(z,p))delete z.boundMount;
      if(z.burning?.[key(p)])mountedArea(b,hero,r,{...getSpellEffect("Web")!,save:undefined,
        damage:{dice:2,sides:4,type:"fire"}},r.roll("Burning Web",4,2).total,z.dc,0);
      bindMount(b,hero,r,z);
      if(id===mountId)return;
    }
    const p=position(b,id);
    if(p&&z.burning?.[key(p)]&&!dead(b,id)){
      const amount=r.roll("Burning Web",4,2).total;
      const enemy=b.frame.enemies.find(a=>a.id===id);
      if(enemy)monsterDamage(b,enemy)(r,[{name:"Burning Web",type:"fire",dice:String(amount),magic:true}],{});
      else friendlyArea(b,hero,r,{...getSpellEffect("Web")!,save:undefined,
        damage:{dice:2,sides:4,type:"fire"},areaOfEffect:{type:"cube",size:5}},
        amount,z.dc,"Burning Web",p,()=>true,undefined,undefined,id);
      if(!current(b))return;
    }
    return restrain(b,hero,r,id);
  }
  if(z.name===wall||z.name==="entangle"||z.name===spikes||obscureRadius(z.name,z.tier))return;
  if(z.name===witch){checkWitchBolt(b,r.events);return;}
  if(z.name!==bonfire&&z.name!==sphere&&z.name!==lightning){
    if(id==="player"&&!b.mount?.independent)damage(b,hero,r,z,mountId);
    damage(b,hero,r,z,id);
  }
}

export function zoneEnter(b:Battle,hero:Character,r:Engine,id:string,prior:Hex,teleported=false,includeMount=true){
  const z=current(b),p=position(b,id);
  if(!teleported)guardianStep(b,r,id,prior);
  if(z&&(z.name===wall||obscureRadius(z.name,z.tier)))return;
  // A normal riding step moves both creatures. Teleporting the rider
  // leaves the mount behind. Do not let a queued path cross the remaining
  // hexes after the mount falls or becomes restrained on this edge.
  if(z&&id==="player"&&!teleported&&includeMount&&b.mount?.riding&&b.mount.hp&&key(b.mount.position)===key(b.position)){
    if(z.name==="web"){
      if(z.turn===b.round+":"+(b.mount.independent?mountId:"player")&&!footprint(z,prior))bindMount(b,hero,r,z);
    }else if(!binding(z.name))zoneEnter(b,hero,r,mountId,prior);
    if(z.name==="web"&&!footprint(z,b.mount.position))delete z.boundMount;
    if(!b.mount.hp||mountBound(b))b.walk?.splice(1);
  }
  if(z?.name==="web"&&id===mountId&&b.mount?.independent&&z.turn===b.round+":"+mountId&&!footprint(z,prior))
    return bindMount(b,hero,r,z);
  if(z&&binding(z.name))return restrain(b,hero,r,id,prior);
  if(z?.name===witch){checkWitchBolt(b,r.events);return;}
  if(!z||z.name===sphere||z.name===lightning||z.name===hadar||!p||z.entered.includes(id))return;
  if(z.name===spikes){
    // Every edge of normal or forced travel is resolved separately. A
    // teleport covers no ground and merely standing here is harmless.
    if(teleported||!hexDistance(p,prior)||!inside(z,p)||coverBetween(b,z.center,p)==="total")return;
    if(z.unaware?.includes(id))z.unaware=z.unaware.filter(a=>a!==id);
    damage(b,hero,r,z,id);
    return;
  }
  if(z.name===guardians){
    if(protectedFromAura(b,z,id,p)||inside(z,prior)&&!protectedFromAura(b,z,id,prior))return;
  }else if(inside(z,prior))return;
  if(!inside(z,p))return;
  z.entered.push(id);
  damage(b,hero,r,z,id);
}

export function zoneEnd(b:Battle,hero:Character,r:Engine,id:string){
  const z=current(b);
  if(!z||(z.name!==bonfire&&z.name!==sphere&&z.name!==hadar)||z.entered.includes("end:"+id))return;
  z.entered.push("end:"+id);
  if(id==="player"&&!b.mount?.independent)damage(b,hero,r,z,mountId,true);
  damage(b,hero,r,z,id,true);
}

function occupants(b:Battle){
  const occupied=new Map<string,string>();
  for(const a of b.frame.enemies)if(a.currentHp>0)occupied.set(key(a.position),a.id);
  for(const a of b.frame.party)if(!dead(b,a.id))occupied.set(key(a.position),a.id);
  if(b.mount?.hp)occupied.set(key(b.mount.position),mountId);
  if(!dead(b,"player"))occupied.set(key(b.position),"player");
  return occupied;
}

// Validate before the slot, concentration, and potential Counterspell are spent.
export function validateZoneTarget(b:Battle,name:string,to:Hex){
  if(name===lightning){
    // Encounters have a biome but no roof-height or weather simulation.
    if(b.biome==="dungeon"||b.biome==="cave")throw new RangeError("Call Lightning needs space for an overhead cloud");
    validateBolt(b,b.position,to);
  }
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
  if(z?.name===witch){
    if(b.frame.action||b.slots)throw new RangeError("Sustaining Witch Bolt requires an action");
    const foe=checkWitchBolt(b,r.events);
    if(!foe||key(to)!==key(foe.position))throw new RangeError("Witch Bolt requires the linked target");
    b.frame.action=true;
    // Upcasting and critical hits only improve the initial attack.
    monsterDamage(b,foe)(r,[{name:witch,type:"lightning",dice:"1d12",magic:true}],{});
    log(r,"Witch Bolt · automatic damage · "+foe.currentHp+" HP remaining");
    checkWitchBolt(b,r.events);
    return;
  }
  if(z?.name===lightning){
    if(b.frame.action||b.slots)throw new RangeError("Calling another bolt requires an action");
    validateBolt(b,z.center,to);
    b.frame.action=true;
    bolt(b,hero,r,z,to);
    return;
  }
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
