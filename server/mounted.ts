import {getHexNeighbors,hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {calculateSavingThrow} from "@shared/combatStats";
import {freedomMoving,key,riderSpeed,stillFighting,type Battle,type Command,type FeatureOption,type Frame,type MountOption} from "@shared/rulesEngine/battle";
import {freedomProtected} from "@shared/rulesEngine/innFreedom";
import {crossesForce} from "@shared/rulesEngine/cover";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {sing,songDie} from "@shared/rulesEngine/songOfRest";
import {active,cannotAct,poisonSaveAdvantage,type Part,type Trace,createResolver,type Die} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import type {SpellEffect} from "@shared/spellcasting";
import {aura,partySave} from "./divineFeatures";
import {smallHero} from "./grapple";
import {wardLoss} from "./innDeathWardHit";
import {expireFocus,monsterReaction,playerCanReact} from "./opportunity";
import {defenses as riderDefenses} from "./actorTurns";
import {spikeCost} from "./spellZones";
import {approachesFear,observer,sees} from "./battleVision";
import {webbed} from "./spiderWeb";
import {dangerSense} from "@shared/rulesEngine/abilities";

type Engine=ReturnType<typeof createResolver>;
type Beast={dice:number;name:string;speed:number;hp:number;large:boolean;mods:number[]};
const beasts:Beast[]=[
  {dice:2,name:"Riding Horse",speed:60,hp:13,large:true,mods:[3,0,1,-4,0,-2]},
  {dice:3,name:"Warhorse",speed:60,hp:19,large:true,mods:[4,1,1,-4,1,-2]},
  {dice:3,name:"Draft Horse",speed:40,hp:19,large:true,mods:[4,0,1,-4,0,-2]},
  {dice:2,name:"Camel",speed:50,hp:15,large:true,mods:[3,-1,2,-4,-1,-3]},
  {dice:2,name:"Pony",speed:40,hp:11,large:false,mods:[2,0,1,-4,0,-2]},
  {dice:1,name:"Mastiff",speed:40,hp:5,large:false,mods:[1,2,1,-4,1,-2]},
  {dice:2,name:"Mule",speed:40,hp:11,large:false,mods:[2,0,1,-4,0,-3]}
];
const label=(s:string)=>s.trim().toLowerCase().replace(/[-_, ]+/g," ");
const alias:Record<string,string>={"horse riding":"riding horse","horse draft":"draft horse","war horse":"warhorse",donkey:"mule","donkey or mule":"mule"};
const injury=(id:string)=>"mount:damage:"+id;
const drain=(id:string)=>"mount:drain:"+id;
// 2014 equipment table, [base AC, max Dexterity contribution, minimum Strength].
// All seven trained mounts have Dex +2 or less.
const barding:Record<string,[number,number,number]>={
  padded:[11,2,0],leather:[11,2,0],"studded leather":[12,2,0],
  hide:[12,2,0],"chain shirt":[13,2,0],"scale mail":[14,2,0],breastplate:[14,2,0],"half plate":[15,2,0],
  "ring mail":[14,0,0],"chain mail":[16,0,13],splint:[17,0,15],plate:[18,0,15]
};
function defenses(beast:Beast,id:string,trained:unknown,inventory:Record<string,any>[]){
  const dex=beast.mods[1];
  for(const item of inventory){
    if(!item||item.equipped===false||(!item.equipped&&!item.equippedSlot)||(item.quantity??1)<=0||
      item.mountId!=null&&String(item.mountId)!==id)continue;
    const match=label(String(item.name)).match(/^(.+?)(?: armor)? barding$/);
    if(!match||!Object.hasOwn(barding,match[1]))continue;
    const [base,cap,min]=barding[match[1]];
    // The mastiff's STR 13 and pony's STR 15 round down in their modifiers.
    const str=10+beast.mods[0]*2+Number(beast.name==="Mastiff"||beast.name==="Pony");
    return {ac:base+(cap?Math.min(cap,dex):0),speed:beast.speed-(str<min?10:0),
      barding:String(item.name),untrainedBarding:!(trained??(beast.name==="Warhorse"))};
  }
  return {ac:10+dex,speed:beast.speed};
}
export function mountedOptions(hero:Character,b:{rules:Pick<Battle["rules"],"edition">;resources?:Battle["resources"];mount?:Battle["mount"]}):MountOption[]{
  if(b.rules.edition!=="2014")return [];
  const options:MountOption[]=[];
  const sheet=resolveCharacter(hero),carried=sheet.carried;
  const guard=sheet.feats.has("mounted combatant")?true:undefined;
  if(!Array.isArray(carried))return options;
  for(const item of carried){
    if(typeof item?.name!=="string"||(item.quantity??1)<=0)continue;
    const name=label(item.name);
    const beast=beasts.find(t=>label(t.name)===(alias[name]??name));
    if(!beast||(!beast.large&&!smallHero(hero)))continue;
    const id=String(item.visibleId??item.id??label(beast.name)).replace(/[^A-Za-z0-9:_ -]/g,"_").slice(0,80);
    if(!id||options.some(m=>m.id===id))continue;
    if(b.mount?.id===id&&(b.mount.stable||b.mount.venom))continue;
    const lost=b.resources?.features?.[drain(id)]??0;
    if(!Number.isInteger(lost)||lost<0)continue;
    const maxHp=beast.hp-lost;
    const hp=maxHp-(b.resources?.features?.[injury(id)]??0);
    if(hp>0&&!b.resources?.features?.["mount:fallen:"+id])
      options.push({id,name:beast.name,hp,maxHp,large:beast.large,guard,
        ...defenses(beast,id,(item as any).bardingProficient,carried)});
  }
  return options;
}
// Living mounts spend one Hit Die per short rest, just like Inn companions.
// Use the 2014 stat block's own Hit Dice, never the rider's level or pool.
// The enclosing rest transaction owns replay protection and commits both
// ledgers together. recoverAbilities has already cleared long-rest injury.
export function restMounts(hero:Character,resources:NonNullable<Battle["resources"]>,
  long:boolean,edition:Battle["rules"]["edition"],die:Die,skip?:Set<string>):Trace{
  const journal=resources.features;
  if(edition!=="2014"||!journal||!Object.keys(journal).some(k=>k.startsWith("mount:")))return [];
  const r=createResolver(die);
  const song=songDie(resolveCharacter(hero).levels.bard??0,edition);
  for(const m of mountedOptions(hero,{rules:{edition},resources})){
    if(skip?.has(m.id))continue;
    const beast=beasts.find(t=>t.name===m.name)!;
    const key="mount:dice:"+m.id,spent=journal[key]??0;
    if(long){
      const remaining=spent-Math.max(1,Math.floor(beast.dice/2));
      if(remaining>0)journal[key]=remaining;
      else delete journal[key];
      continue;
    }
    if(m.hp>=m.maxHp||spent>=beast.dice)continue;
    const hit=r.roll(m.name+" · Hit Die",m.large?10:8,1,beast.mods[2]);
    const next=sing(spent,{spent:spent+1,currentHp:Math.min(m.maxHp,m.hp+Math.max(0,hit.total)),maxHp:m.maxHp},
      song,n=>r.roll(m.name+" · Song of Rest",n).kept,m.hp);
    journal[key]=next.spent;
    if(next.currentHp===m.maxHp)delete journal[injury(m.id)];
    else journal[injury(m.id)]=m.maxHp-next.currentHp;
    r.events.push({kind:"effect",message:m.name+" regained "+(next.currentHp-m.hp)+" HP ("+next.currentHp+"/"+m.maxHp+")."});
  }
  return r.events;
}

export const mountBound=(b:Battle)=>webbed(b,mountId)||b.spellZone?.boundMount&&!freedomMoving(b,mountId);
export function mountedAllowed(b:Battle,c:Command){
  if(!b.mount?.riding)return;
  if(b.mount.independent&&(c.kind==="move"||c.kind==="mountAction"))
    throw new RangeError("The independent mount moves and acts on its own turn");
  if((b.mount.paralysis||b.mount.venom||b.mount.stable)&&(c.kind==="move"||c.kind==="mountAction"))throw new RangeError("Mount paralyzed");
  if(mountBound(b)&&(c.kind==="move"||c.kind==="mountAction"&&c.action==="dash"))
    throw new RangeError(webbed(b,mountId)?"Mount restrained · break the spider webbing":"Mount restrained · dismount or end concentration");
  // Rider movement bonuses never increase the distance a controlled
  // mount can travel. The mount must spend its own movement action.
  if(c.kind==="dash"||c.kind==="disengage"||c.kind==="ability"&&
    (c.name==="Step of the Wind"||c.name==="Step of the Wind (Disengage)"))
    throw new RangeError("Use your mount's action for movement");
  if(c.kind==="grapple"||c.kind==="feature"&&["primal:wolf","primal:dire_wolf"].includes(c.id))
    throw new RangeError("Dismount first");
}
function clearWake(m:NonNullable<Battle["mount"]>){
  delete m.stable;
  delete m.wakeRounds;
  delete m.wakeElapsedMs;
}
function clearVenom(m:NonNullable<Battle["mount"]>){
  delete m.venom;
  delete m.venomElapsedMs;
}

// Poison expires after an hour, even if the victim is still unconscious.
// A round advances both clocks by 6 s without losing carried fractions.
export function mountedStart(b:Battle,hero?:Character,r?:Engine,independent=false){
  const m=b.mount;
  if(!m)return;
  if(!independent){
    m.personal=0;
    delete m.changed;
  }
  if(!!m.independent!==independent)return;
  if(b.rules.edition==="2014"&&b.spentReactions?.includes(mountId))
    b.spentReactions=b.spentReactions.filter(id=>id!==mountId);
  if(b.rules.edition==="2014"){
    if(m.venom&&--m.venom<=0){
      clearVenom(m);
      r?.events.push({kind:"effect",message:m.name+" · Giant Spider venom ends"});
      if(hero)b.mounts=mountedOptions(hero,b);
    }
    if(m.stable&&m.wakeRounds&&--m.wakeRounds<=0){
      clearWake(m);
      m.hp=1;
      syncMountHP(b,hero);
      r?.events.push({kind:"effect",message:m.name+" · wakes at 1 HP"});
    }
  }
  m.movement=0;
  if(m.prone&&m.hp&&!m.paralysis&&!m.venom&&!mountBound(b)){
    m.movement=m.speed/2;
    delete m.prone;
  }
  delete m.action;
  delete m.dodgeLost;
}
// 2014 Dodge ends on incapacitation or zero speed. Keep the action spent
// even if the condition ends before the start of the mount's next turn.
export function loseMountDodge(b:Battle,events:Trace){
  const m=b.mount;
  if(b.rules.edition!=="2014"||m?.action!=="dodge"||m.dodgeLost)return;
  m.dodgeLost=true;
  events.push({kind:"effect",message:m.name+" · Dodge ends"});
}
export function mountedStep(b:Battle){
  const m=b.mount;
  if(m?.riding){
    m.position={...b.position};
    if(!m.independent)m.movement=b.movement;
  }
}
// The Inn uses a single hex for a mounted pair. A voluntary dismount can
// place the rider one hex away, paying half the rider's speed instead of
// also charging a 5 ft walk. Difficult ground still adds its surcharge.
// Require the server's current terrain. Never use a destination from a
// previously rendered menu without regenerating the legal choices.
export function dismountLandings(b:Battle,hero:Character,terrain?:Record<string,number>):FeatureOption[]{
  const m=b.mount;
  if(!terrain||b.rules.edition!=="2014"||!m?.riding||!m.hp||m.changed||b.wild||b.grip||
    !b.frame.hp||hexDistance(m.position,b.position)!==0)return [];
  const ids=active(b.frame.conditions),speed=riderSpeed(b),half=Math.floor(speed/2);
  if(!speed||cannotAct(ids)||ids.has("grappled")||ids.has("restrained")||ids.has("prone"))return [];
  const occupied=new Set([...b.frame.party.filter(a=>a.currentHp>0||!b.deathSaves?.[a.id]?.dead),
    ...b.frame.enemies.filter(a=>stillFighting(b,a))].map(a=>key(a.position)));
  const options:FeatureOption[]=[];
  for(const to of getHexNeighbors(m.position.q,m.position.r)){
    const hex=key(to),base=terrain[hex];
    if(!base||occupied.has(hex)||crossesForce(b,m.position,to)||
      approachesFear(b,observer(b),m.position,to,hero.id))continue;
    // Once off the mount, an existing Mobile Dash again benefits the rider.
    const extra=b.mobileTargets&&b.dashes||freedomProtected(b.frame.conditions)?0:Math.max(0,spikeCost(b,to,base)-5);
    const total=half+extra;
    if(m.personal+total>speed)continue;
    options.push({id:"mount:land:"+hex,cost:"Free",label:"Dismount at "+hex+" · "+total+" ft of movement"});
  }
  return options;
}
function leave(b:Battle){
  const m=b.mount!;
  m.riding=false;
  m.changed=true;
  if(!m.independent)m.movement=b.movement;
  b.movement=m.personal;
}
function addMountTurn(b:Battle,r:Engine){
  const m=b.mount!,order=b.initiative;
  const dexMod=beasts.find(beast=>beast.name===m.name)!.mods[1];
  const initiative=r.roll(m.name+" · Initiative",20,1,dexMod).total;
  const current=order.combatants[order.currentIndex];
  const turn={id:mountId,type:"companion" as const,name:m.name,initiative,dexMod,
    position:m.position,isActive:true,hasActed:false,hasMoved:false,currentHp:m.hp,maxHp:m.maxHp};
  order.combatants.push(turn);
  order.combatants.sort((a,b)=>b.initiative-a.initiative||b.dexMod-a.dexMod);
  order.currentIndex=order.combatants.indexOf(current);
  turn.hasActed=order.combatants.indexOf(turn)<order.currentIndex;
}

export function mountedCommand(hero:Character,b:Battle,c:Extract<Command,{kind:"mount"|"dismount"|"mountAction"|"mountGuard"}>,r:Engine){
  const events=r.events;
  const m=b.mount,ids=active(b.frame.conditions);
  if(b.rules.edition!=="2014"||b.wild||!b.frame.hp||cannotAct(ids))throw new RangeError("Mount unavailable");
  const log=(message:string)=>events.push({kind:"effect",message});
  if(c.kind==="mountGuard"){
    if(!m?.riding||!resolveCharacter(hero).feats.has("mounted combatant"))
      throw new RangeError("Mounted Combatant required");
    m.guard=c.enabled;
    log("Mounted Combatant · "+(c.enabled?"redirect attacks to rider":"allow attacks on mount"));
    return;
  }
  if(c.kind==="mountAction"){
    if(!m?.riding||m.independent||!m.hp||m.action||m.venom||m.paralysis||m.stable)throw new RangeError("Mount action unavailable");
    m.action=c.action;
    if(c.action==="dash"){b.movement-=m.speed;m.movement=b.movement}
    log(m.name+" · "+c.action);
    if(mountBound(b))loseMountDodge(b,events);
    return;
  }
  if(m?.changed)throw new RangeError("Mount or dismount only once on your turn");
  const speed=riderSpeed(b),cost=Math.floor(speed/2);
  if(!speed||ids.has("grappled")||ids.has("restrained")||b.grip||ids.has("prone"))
    throw new RangeError("Cannot mount or dismount right now");
  if(c.kind==="mount"){
    const option=mountedOptions(hero,b).find(x=>x.id===c.id);
    if(!option||m&&(m.riding||m.prone||m.paralysis||m.venom||m.stable||m.id!==c.id||!m.hp||hexDistance(m.position,b.position)>1||crossesForce(b,m.position,b.position)||mountBound(b)&&hexDistance(m.position,b.position)>0))
      throw new RangeError("Select a trained mount within 5 feet");
    if(c.independent&&m&&!m.independent)throw new RangeError("Mount mode is set on first deployment");
    if(b.movement+cost>speed)throw new RangeError("Insufficient movement to mount");
    if(m?.independent&&hexDistance(m.position,b.position)>0){
      const rider={...observer(b),currentHp:b.frame.hp,temporaryHp:b.frame.temp};
      if(b.frame.enemies.some(enemy=>monsterReaction(b,enemy,rider,m.position)))
        throw new RangeError("Choose a mounting position that avoids opportunity attacks");
      b.position={...m.position};
    }
    const independent=m?.independent||c.independent;
    b.mount={...(independent?m:undefined),...option,guard:option.guard&&(m?.guard??true),
      ...(independent?{independent:true}:{}),riding:true,position:{...b.position},
      personal:b.movement+cost,movement:m?.movement??0,changed:true};
    b.movement=independent?b.mount.personal:b.mount.movement;
    log("Mounted "+option.name+(independent?" independently":"")+" · "+cost+" ft of rider movement spent");
    if(independent&&!m)addMountTurn(b,r);
  }else{
    if(!m?.riding||m.personal+cost>speed)throw new RangeError("Cannot dismount");
    m.personal+=cost;
    leave(b);
    log("Dismounted · "+cost+" ft of rider movement spent");
  }
}
// Keep the rider's DC 10 Dexterity save separate from the beast's save
// against the original effect. The rider's Dodge and armor apply only here.
function stayMounted(b:Battle,hero:Character,r:Engine,source?:string){
  const actor=b.frame.enemies.find(a=>a.id===source);
  const advantage=dangerSense(hero,b,!!actor&&sees(b,observer(b),actor));
  return partySave(b,hero,r,"player","Stay mounted","dex",calculateSavingThrow(hero,"dex"),10,
    riderDefenses(b,hero),0,advantage);
}
// PHB 2014, Mounted Combat. The reaction when the mount falls is optional.
// Set the choice in advance so a fall mid-attack doesn't need another prompt.
// Keep it on this battle only, including if the rider mounts again.
export function mountFallChoice(b:Battle):FeatureOption|undefined{
  if(b.rules.edition!=="2014"||!b.mount?.riding||!b.mount.hp||b.wild)return;
  return b.effects?.reserveOnFall
    ?{id:"mount:auto-land",cost:"Free",label:"Mount falls · use reaction to land on feet if able"}
    :{id:"mount:reserve",cost:"Free",label:"Mount falls · keep reaction and land prone"};
}
export function chooseMountFall(b:Battle,id:string,events:Trace){
  if(id==="mount:reserve")(b.effects??={}).reserveOnFall=1;
  else delete b.effects?.reserveOnFall;
  events.push({kind:"effect",message:b.effects?.reserveOnFall
    ?"If your mount falls, land prone and keep your reaction"
    :"If your mount falls, use your reaction to land on your feet if able"});
}
export function mountedCheck(b:Battle,hero:Character,r:Engine){
  const m=b.mount;
  if(!m?.riding)return;
  const f=b.frame,ids=active(f.conditions);
  if(hexDistance(m.position,b.position)>0){leave(b);return}
  if(m.hp&&!m.prone&&f.hp&&!ids.has("prone"))return;
  if(m.hp&&!m.prone&&f.hp&&stayMounted(b,hero,r,f.conditions.find(c=>c.id==="prone"&&c.duration!==0)?.source)){
    f.conditions=f.conditions.filter(c=>c.id!=="prone");
    return;
  }
  leave(b);
  const safe=(!m.hp||m.prone)&&!b.effects?.reserveOnFall&&playerCanReact(b)&&!ids.has("prone");
  if(safe)b.reacted=true;
  else if(!ids.has("prone"))f.conditions.push({id:"prone",name:"Prone",source:"fall",duration:-1});
  r.events.push({kind:safe?"reaction":"effect",message:safe?"Dismounted safely":"Fell from "+m.name+" · prone"});
}

// A controlled mount rolls its own saves even when it shares the rider’s
// square. It cannot Dodge out of a restraint when its speed is zero.
export function mountedSave(b:Battle,hero:Character,r:Engine,stat:string,dc:number,cover:number,knockdown=false,condition?:string){
  const m=b.mount!;
  const beast=beasts.find(t=>t.name===m.name)!;
  const mod=beast.mods[["str","dex","con","int","wis","cha"].indexOf(stat)];
  const sureFooted=m.name==="Mule"&&(stat==="str"||stat==="dex")&&knockdown;
  const conditions=mountConditions(b);
  return r.save(m.name,stat,mod+aura(b,hero,m,r),dc,conditions,cover,
    sureFooted?"Sure-Footed":poisonSaveAdvantage(b.rules,conditions,condition));
}

export function mountedArea(b:Battle,hero:Character,r:Engine,spell:SpellEffect,amount:number,dc:number,cover:number,parts?:Part[]){
  const m=b.mount;
  if(!m||!m.hp&&!m.stable||!spell.damage)return;
  const stat=spell.save;
  const saved=stat&&mountedSave(b,hero,r,stat,dc,cover,false,spell.condition);
  const evasion=m.riding&&b.frame.hp>0&&!cannotAct(active(b.frame.conditions))&&stat==="dex"&&spell.saveHalf&&resolveCharacter(hero).feats.has("mounted combatant");
  if(saved&&(evasion||!spell.saveHalf))return true;
  const hit=r.damage(parts??[{name:m.name,dice:String(amount),type:String(spell.damage.type),magic:true}],
    {conditions:mountConditions(b)},{half:!!(saved||evasion)});
  mountedDamage(b,hero,r,hit.hpLoss);
  return saved;
}
function syncMountHP(b:Battle,hero:Character|undefined){
  const m=b.mount!;
  const resources=b.resources??={wind:false,rages:0,lay:0};
  const ledger=resources.features??={};
  ledger[injury(m.id)]=m.maxHp-m.hp;
  if(!m.hp&&!m.stable){
    clearVenom(m);
    clearWake(m);
    ledger["mount:fallen:"+m.id]=1;
    const wards=mountWardEntry(b);
    if(wards){
      wards.conditions=[];
      if(hero)expireFocus(b,hero.id);
    }
  }
  if(hero)b.mounts=mountedOptions(hero,b);
}

export const mountWardKey=(id:string)=>"mount:"+id;
export function mountWardEntry(b:Battle){
  const m=b.mount;
  return m&&b.mountWards?.find(a=>a.id===mountWardKey(m.id));
}
export function applyMountWard(b:Battle,id:string,condition:Frame["conditions"][number]){
  const entries=b.mountWards??=[];
  let a=entries.find(a=>a.id===id);
  if(!a)entries.push(a={id,conditions:[]});
  if(condition.id!=="darkvision"&&condition.id!=="freedom_of_movement")a.conditions=a.conditions.filter(c=>c.id!==condition.id);
  a.conditions.push(condition);
}
export function mountedHeal(b:Battle,hero:Character,hp:number){
  const m=b.mount!;
  if(!m.hp&&!m.stable)return;
  m.hp=Math.min(m.maxHp,hp);
  if(m.hp>0)clearWake(m);
  syncMountHP(b,hero);
}
function mountedDamage(b:Battle,hero:Character,r:Engine,amount:number,venom=false){
  const m=b.mount!,wards=mountWardEntry(b);
  // Defensive projections also include Dodge, barding, etc. Consume only
  // the actual ward on the stable inventory animal, never a temporary copy.
  if(wards&&m.hp)amount=wardLoss(b,{...mountActor(b)!,conditions:wards.conditions},r,amount);
  const before=m.hp;
  m.hp=Math.max(0,before-amount);
  if(m.stable&&amount>0)clearWake(m);
  // Only poison that actually drops the mount grants stability. The
  // piercing packet, a spent ward and instant death are distinct cases.
  if(venom&&before&&!m.hp&&amount-before<m.maxHp){
    const hours=r.roll(m.name+" · stable recovery in hours",4).kept;
    m.stable=m.prone=true;
    m.venom=600;
    m.wakeRounds=hours*600;
    delete m.venomElapsedMs;
    delete m.wakeElapsedMs;
    loseMountDodge(b,r.events);
    r.events.push({kind:"effect",message:m.name+" · stable at 0 HP · poisoned and paralyzed for 1 hour"});
  }
  syncMountHP(b,hero);
  r.events.push({kind:"effect",message:m.name+" · "+m.hp+" HP remaining"});
}

// The attack has already applied its damage. Reduce the healing ceiling
// separately, then rebase recoverable injury on that ceiling. The same
// stable inventory ID follows the animal through remounts and short rests.
export function drainMount(b:Battle,hero:Character,amount:number,r:Engine){
  const m=b.mount;
  if(b.rules.edition!=="2014"||!m?.hp||!Number.isInteger(amount)||amount<=0)return;
  const lost=Math.min(amount,m.maxHp);
  const resources=b.resources??={wind:false,rages:0,lay:0};
  const ledger=resources.features??={};
  ledger[drain(m.id)]=(ledger[drain(m.id)]??0)+lost;
  m.maxHp-=lost;
  m.hp=Math.min(m.hp,m.maxHp);
  syncMountHP(b,hero);
  r.events.push({kind:"effect",message:m.name+" · Life Drain · maximum HP reduced by "+lost+
    (m.maxHp?" to "+m.maxHp+" until a long rest":" to 0 · dies")});
  if(!m.hp)mountedCheck(b,hero,r);
}

export const mountId="inn-mount";
// 2014 Basic Rules, individual stat blocks. The mule's printed attack
// bonus, camel's bludgeoning bite and mastiff's save are intentional.
const hooves=(toHit:number,dice:string)=>({name:"Hooves",type:"bludgeoning",toHit,dice});
const attacks:Record<string,{name:string;type:string;toHit:number;dice:string;proneDC?:number}>={
  "Riding Horse":hooves(5,"2d4+3"),
  "Draft Horse":hooves(6,"2d4+4"),
  Warhorse:hooves(6,"2d6+4"),
  Pony:hooves(4,"2d4+2"),
  Mule:hooves(2,"1d4+2"),
  Mastiff:{name:"Bite",type:"piercing",toHit:3,dice:"1d6+1",proneDC:11},
  Camel:{name:"Bite",type:"bludgeoning",toHit:5,dice:"1d4"}
};
export function mountWeapon(b:Battle){
  const m=b.mount;
  if(m&&(m.riding||m.independent)&&Object.hasOwn(attacks,m.name))return attacks[m.name];
}
function mountConditions(b:Battle){
  const m=b.mount!,conditions:Frame["conditions"]=[...mountWardEntry(b)?.conditions??[]];
  const add=(id:string)=>conditions.push({id,name:id,source:mountId,duration:-1});
  if(mountBound(b))add("restrained");
  if(m.action==="dodge"&&!m.dodgeLost)add("dodge");
  if(m.untrainedBarding)add("armor_penalty");
  if(m.paralysis)add("paralyzed");
  if(m.stable&&!m.hp)add("unconscious");
  if(m.venom)for(const id of ["poisoned","paralyzed"])
    conditions.push({id,name:id==="poisoned"?"Poisoned":"Paralyzed",source:"inn-spider-venom",duration:m.venom});
  if(m.prone)add("prone");
  return conditions;
}
// A dismounted beast stays at its own position and remains a target.
// It never occupies a companion slot or counts toward party survival.
export function mountActor(b:Battle,allowStable=false):Frame["party"][number]|undefined{
  const m=b.mount;
  if(!m||b.rules.edition!=="2014"||!m.hp&&!(allowStable&&m.stable))return;
  return {id:mountId,position:m.position,currentHp:m.hp,temporaryHp:0,conditions:mountConditions(b)};
}
export function mountedAC(b:Battle){
  const m=b.mount!;
  return m.ac??10+(beasts.find(t=>t.name===m.name)?.mods[1]??0);
}
export function mountedRedirect(b:Battle,hero:Character){
  return b.mount?.riding&&b.mount.guard!==false&&b.frame.hp>0&&!cannotAct(active(b.frame.conditions))&&
    resolveCharacter(hero).feats.has("mounted combatant");
}
export function mountedHit(b:Battle,hero:Character,r:Engine,loss:number,proneDC?:number,claws=false){
  const m=b.mount!;
  mountedDamage(b,hero,r,loss);
  if(m.hp&&proneDC&&!mountedSave(b,hero,r,"str",proneDC,0,true)){
    m.prone=true;
    r.events.push({kind:"effect",message:m.name+" knocked prone"});
  }
  if(m.hp&&claws&&!mountedSave(b,hero,r,"con",10,0)){
    m.paralysis=10;
    r.events.push({kind:"effect",message:m.name+" paralyzed by ghoul claws"});
    loseMountDodge(b,r.events);
  }
  mountedCheck(b,hero,r);
}
// Bite's poison has a separate Constitution save, so a critical piercing
// hit never doubles its dice. A mount already fallen from the bite cannot
// take the follow-up packet or prompt a second dismount.
export function mountedVenom(b:Battle,hero:Character,r:Engine){
  const a=mountActor(b);
  if(!a)return;
  const half=mountedSave(b,hero,r,"con",11,0,false,"poisoned");
  const hit=r.damage([{name:"Giant Spider venom",type:"poison",dice:"2d8"}],a,{half});
  mountedDamage(b,hero,r,hit.hpLoss,true);
  mountedCheck(b,hero,r);
}

export function mountedEnd(b:Battle,hero:Character,r:Engine){
  const m=b.mount;
  if(!m||!m.hp&&!m.stable||!m.paralysis)return;
  // Includes saved turns from before the Dodge marker was recorded.
  loseMountDodge(b,r.events);
  if(--m.paralysis>0&&!mountedSave(b,hero,r,"con",10,0))return;
  delete m.paralysis;
  r.events.push({kind:"effect",message:m.name+" · paralysis ends"});
}

// Resolve one involuntary displacement, even if the route spans several
// hexes. The mount moves first. A rider who falls stays in the vacated
// adjacent space. No movement budget or reaction is spent on either step.
export function mountedPush(b:Battle,hero:Character,r:Engine,path:Hex[],
  entered:(id:string,prior:Hex)=>void){
  const m=b.mount;
  if(!m?.riding||!path.length)return;
  for(const [i,p] of path.entries()){
    if(!m.hp)break;
    const prior=m.position;
    m.position={...p};
    if(!i&&!stayMounted(b,hero,r,b.boss?.id)){
      leave(b);
      if(!active(b.frame.conditions).has("prone"))
        b.frame.conditions.push({id:"prone",name:"Prone",source:"fall",duration:-1});
      r.events.push({kind:"effect",message:"Forced movement · fell from "+m.name+" · prone"});
    }
    if(m.riding)b.position={...p};
    entered(m.riding?"player":mountId,prior);
    r.events.push({kind:"effect",message:m.name+" pushed to "+p.q+","+p.r});
    mountedCheck(b,hero,r);
  }
}
