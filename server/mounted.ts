import {hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {calculateSavingThrow} from "@shared/combatStats";
import type {Battle,Command,MountOption} from "@shared/rulesEngine/battle";
import {crossesForce} from "@shared/rulesEngine/cover";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {active,cannotAct,type Trace,type createResolver} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import type {SpellEffect} from "@shared/spellcasting";
import {partySave} from "./divineFeatures";
import {smallHero} from "./grapple";
import {playerCanReact} from "./opportunity";

type Engine=ReturnType<typeof createResolver>;
type Beast={name:string;speed:number;hp:number;large:boolean;mods:number[]};
const beasts:Beast[]=[
  {name:"Riding Horse",speed:60,hp:13,large:true,mods:[3,0,1,-4,0,-2]},
  {name:"Warhorse",speed:60,hp:19,large:true,mods:[4,1,1,-4,1,-2]},
  {name:"Draft Horse",speed:40,hp:19,large:true,mods:[4,0,1,-4,0,-2]},
  {name:"Camel",speed:50,hp:15,large:true,mods:[3,-1,2,-4,-1,-3]},
  {name:"Pony",speed:40,hp:11,large:false,mods:[2,0,1,-4,0,-2]},
  {name:"Mastiff",speed:40,hp:5,large:false,mods:[1,2,1,-4,1,-2]},
  {name:"Mule",speed:40,hp:11,large:false,mods:[2,0,1,-4,0,-3]}
];
const label=(s:string)=>s.trim().toLowerCase().replace(/[-_, ]+/g," ");
const alias:Record<string,string>={"horse riding":"riding horse","horse draft":"draft horse","war horse":"warhorse",donkey:"mule","donkey or mule":"mule"};
const injury=(id:string)=>"mount:damage:"+id;
export function mountedOptions(hero:Character,b:Battle):MountOption[]{
  if(b.rules.edition!=="2014")return [];
  const options:MountOption[]=[];
  const carried=resolveCharacter(hero).carried;
  if(!Array.isArray(carried))return options;
  for(const item of carried){
    if(typeof item?.name!=="string"||(item.quantity??1)<=0)continue;
    const name=label(item.name);
    const beast=beasts.find(t=>label(t.name)===(alias[name]??name));
    if(!beast||(!beast.large&&!smallHero(hero)))continue;
    const id=String(item.visibleId??item.id??label(beast.name)).replace(/[^A-Za-z0-9:_ -]/g,"_").slice(0,80);
    if(!id||options.some(m=>m.id===id))continue;
    const hp=beast.hp-(b.resources?.features?.[injury(id)]??0);
    if(hp>0&&!b.resources?.features?.["mount:fallen:"+id])
      options.push({id,name:beast.name,hp,maxHp:beast.hp,large:beast.large,speed:beast.speed});
  }
  return options;
}
export function mountedAllowed(b:Battle,c:Command){
  if(!b.mount?.riding)return;
  if(b.spellZone?.boundMount&&(c.kind==="move"||c.kind==="mountAction"&&c.action==="dash"))
    throw new RangeError("Mount restrained · dismount or end concentration");
  // Rider movement bonuses never increase the distance a controlled
  // mount can travel. The mount must spend its own movement action.
  if(c.kind==="dash"||c.kind==="disengage"||c.kind==="ability"&&
    (c.name==="Step of the Wind"||c.name==="Step of the Wind (Disengage)"))
    throw new RangeError("Use your mount's action for movement");
  if(c.kind==="grapple"||c.kind==="feature"&&["primal:wolf","primal:dire_wolf"].includes(c.id))
    throw new RangeError("Dismount first");
}
export function mountedStart(b:Battle){
  const m=b.mount;
  if(!m)return;
  m.movement=m.personal=0;
  delete m.action;
  delete m.changed;
}
export function mountedStep(b:Battle){
  const m=b.mount;
  if(m?.riding){m.position={...b.position};m.movement=b.movement}
}
function leave(b:Battle){
  const m=b.mount!;
  m.riding=false;
  m.changed=true;
  m.movement=b.movement;
  b.movement=m.personal;
}
export function mountedCommand(hero:Character,b:Battle,c:Extract<Command,{kind:"mount"|"dismount"|"mountAction"}>,events:Trace){
  const m=b.mount,ids=active(b.frame.conditions);
  if(b.rules.edition!=="2014"||b.wild||!b.frame.hp||cannotAct(ids))throw new RangeError("Mount unavailable");
  const log=(message:string)=>events.push({kind:"effect",message});
  if(c.kind==="mountAction"){
    if(!m?.riding||!m.hp||m.action)throw new RangeError("Mount action unavailable");
    m.action=c.action;
    if(c.action==="dash"){b.movement-=m.speed;m.movement=b.movement}
    log(m.name+" · "+c.action);
    return;
  }
  if(m?.changed)throw new RangeError("Mount or dismount only once on your turn");
  const speed=b.speed??30,cost=Math.floor(speed/2);
  if(!speed||ids.has("grappled")||ids.has("restrained")||b.grip||ids.has("prone"))
    throw new RangeError("Cannot mount or dismount right now");
  if(c.kind==="mount"){
    const option=mountedOptions(hero,b).find(x=>x.id===c.id);
    if(!option||m&&(m.riding||m.id!==c.id||!m.hp||hexDistance(m.position,b.position)>1||crossesForce(b,m.position,b.position)||b.spellZone?.boundMount&&hexDistance(m.position,b.position)>0))
      throw new RangeError("Select a trained mount within 5 feet");
    if(b.movement+cost>speed)throw new RangeError("Insufficient movement to mount");
    b.mount={...option,riding:true,position:{...b.position},personal:b.movement+cost,movement:m?.movement??0,changed:true};
    b.movement=b.mount.movement;
    log("Mounted "+option.name+" · "+cost+" ft of rider movement spent");
  }else{
    if(!m?.riding||m.personal+cost>speed)throw new RangeError("Cannot dismount");
    m.personal+=cost;
    leave(b);
    log("Dismounted · "+cost+" ft of rider movement spent");
  }
}
export function mountedCheck(b:Battle,hero:Character,r:Engine){
  const m=b.mount;
  if(!m?.riding)return;
  const f=b.frame,ids=active(f.conditions);
  if(hexDistance(m.position,b.position)>0){leave(b);return}
  if(m.hp&&f.hp&&!ids.has("prone"))return;
  if(m.hp&&f.hp&&partySave(b,hero,r,"player","Stay mounted","dex",calculateSavingThrow(hero,"dex"),10,f.conditions)){
    f.conditions=f.conditions.filter(c=>c.id!=="prone");
    return;
  }
  leave(b);
  const safe=!m.hp&&playerCanReact(b)&&!ids.has("prone");
  if(safe)b.reacted=true;
  else if(!ids.has("prone"))f.conditions.push({id:"prone",name:"Prone",source:"fall",duration:-1});
  r.events.push({kind:safe?"reaction":"effect",message:safe?"Dismounted safely":"Fell from "+m.name+" · prone"});
}

// A controlled mount rolls its own saves even when it shares the rider’s
// square. It cannot Dodge out of a restraint when its speed is zero.
export function mountedSave(b:Battle,r:Engine,stat:string,dc:number,cover:number){
  const m=b.mount!;
  const beast=beasts.find(t=>t.name===m.name)!;
  const mod=beast.mods[["str","dex","con","int","wis","cha"].indexOf(stat)];
  const restrained=b.spellZone?.boundMount;
  const conditions=restrained?[{id:"restrained",source:"inn-zone",duration:-1,name:"Restrained"}]:[];
  return r.save(m.name,stat,mod,dc,conditions,cover,
    stat==="dex"&&!restrained&&m.action==="dodge"?"Dodge":undefined);
}

export function mountedArea(b:Battle,hero:Character,r:Engine,spell:SpellEffect,amount:number,dc:number,cover:number){
  const m=b.mount;
  if(!m?.hp||!spell.damage)return;
  const stat=spell.save;
  const saved=stat&&mountedSave(b,r,stat,dc,cover);
  const evasion=m.riding&&stat==="dex"&&spell.saveHalf&&resolveCharacter(hero).feats.has("mounted combatant");
  if(saved&&(evasion||!spell.saveHalf))return;
  const hit=r.damage([{name:m.name,dice:String(amount),type:String(spell.damage.type),magic:true}],{},{half:!!(saved||evasion)});
  m.hp=Math.max(0,m.hp-hit.hpLoss);
  const resources=b.resources??={wind:false,rages:0,lay:0};
  const ledger=resources.features??={};
  ledger[injury(m.id)]=m.maxHp-m.hp;
  if(!m.hp)ledger["mount:fallen:"+m.id]=1;
  b.mounts=mountedOptions(hero,b);
  r.events.push({kind:"effect",message:m.name+" · "+m.hp+" HP remaining"});
}
