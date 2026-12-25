import {hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {getAbilityMod} from "@shared/combatStats";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import type {Companion} from "@shared/innParty";
import type {Character} from "@shared/schema";
import {key,reachable,type Battle,type Command,type Frame} from "@shared/rulesEngine/battle";
import {coverBetween,requirePath} from "@shared/rulesEngine/cover";
import {active,cannotAct,type createResolver,type Trace} from "@shared/rulesEngine/resolution";
import {attackVision,observer,sees} from "./battleVision";
import {mageShield} from "./counterspell";
import {monsterDamage} from "./monsterDamage";
import {spikeTerrain,zoneEnter} from "./spellZones";
import {consumeHelp} from "./firstAid";
import {inspiration} from "./divineFeatures";
import {breakHiding} from "./scoutFeatures";

type Actor=Frame["party"][number];
type Engine=ReturnType<typeof createResolver>;
const spell="conjure animals";
type Beast="wolf"|"dire_wolf";
const wolf=(b:Battle)=>MONSTER_REGISTRY[b.summons?.beast==="wolf"?"wolf":"dire_wolf"];
const packName=(beast:string)=>beast==="wolf"?"Wolves":"Dire Wolves";
const log=(events:Trace,message:string)=>events.push({kind:"effect",message});
const name=(b:Battle,id:string)=>b.initiative.combatants.find(t=>t.id===id)?.name??wolf(b).name;

export function summonProfile(b:Battle,a:Actor):Companion|undefined{
  if(!b.summons?.ids.includes(a.id))return;
  const m=wolf(b);
  return {id:a.id,name:name(b,a.id),class:"Beast",level:1,portrait:undefined,description:"Conjured fey",
    maxHp:m.hitPoints,ac:m.armorClass,attacks:m.attacks,abilities:["Pack Tactics"],preparedSpells:[],knownCantrips:[]};
}
export function summonSave(b:Battle,a:Actor,stat:string){
  if(!b.summons?.ids.includes(a.id))return;
  const scores=wolf(b).abilityScores;
  return getAbilityMod(scores[stat as keyof typeof scores]??10);
}

// The Inn DM supplies CR 1 dire wolves or CR 1/4 wolves. Pick the nearest legal
// spaces to the selected hex before charging any resources.
export function summonSpaces(b:Battle,terrain:Record<string,number>|undefined,center:Hex,tier:number,range:number,beast:Beast="dire_wolf"){
  if(beast!=="wolf"&&beast!=="dire_wolf")throw new RangeError("Unknown summon option");
  if(!terrain)throw new RangeError("A battle map is required to conjure animals");
  const occupied=new Set([key(b.position),...[...b.frame.enemies,...b.frame.party].map(a=>key(a.position))]);
  const open=(p:Hex)=>terrain[key(p)]>0&&!occupied.has(key(p))&&5*hexDistance(b.position,p)<=range&&
    coverBetween(b,b.position,p)!=="total"&&sees(b,observer(b),{id:"space",position:p,conditions:[]});
  if(!open(center))throw new RangeError("Choose a visible unoccupied hex in range");
  const count=(beast==="wolf"?8:2)*Math.floor((tier-1)/2);
  const cells:Hex[]=[];
  const n=Math.floor(range/5);
  for(let q=b.position.q-n;q<=b.position.q+n;q++)for(let r=b.position.r-n;r<=b.position.r+n;r++)
    if(open({q,r}))cells.push({q,r});
  cells.sort((x,y)=>hexDistance(center,x)-hexDistance(center,y));
  if(cells.length<count)throw new RangeError("Need "+count+" visible open spaces for "+packName(beast));
  const selected=cells.slice(0,count);
  for(const p of selected)requirePath(b,b.position,p);
  return selected;
}

export function conjure(b:Battle,r:Engine,spaces:Hex[],tier:number,rounds:number,beast:Beast="dire_wolf"){
  cleanupSummons(b,r.events);
  const m=MONSTER_REGISTRY[beast],dexMod=getAbilityMod(m.abilityScores.dex);
  const initiative=r.roll(packName(beast)+" · group initiative",20,1,dexMod).total;
  const order=b.initiative,acting=order.combatants[order.currentIndex];
  const ids=spaces.map((_,i)=>"summon-"+b.revision+"-"+i);
  const entries=spaces.map((position,i)=>{
    const id=ids[i];
    b.frame.party.push({id,position,currentHp:m.hitPoints,temporaryHp:0,conditions:[]});
    return {id,name:m.name+" "+(i+1),type:"companion" as const,initiative,dexMod,position,
      currentHp:m.hitPoints,maxHp:m.hitPoints,isActive:true,hasActed:false,hasMoved:false};
  });
  const next=order.combatants.findIndex(c=>c.initiative<initiative);
  order.combatants.splice(next<0?order.combatants.length:next,0,...entries);
  order.currentIndex=order.combatants.indexOf(acting);
  // Choosing the Inn's pack also issues its initial attack order, unless
  // the caster cannot speak. A spirit without an order defends itself.
  const orderGiven=!b.wild&&!active(b.frame.conditions).has("silenced");
  b.summons={ids,rounds,beast,order:orderGiven?"auto":"defend"};
  b.frame.focus={spellName:spell,spellLevel:tier,roundsCast:0};
  log(r.events,"Conjure Animals · "+ids.length+" fey "+packName(beast)+" · "+(orderGiven?"attack the nearest foe":"defend"));
}

type Directive={order:"auto"|"focus"|"defend";target?:string};
export function summonOrder(b:Battle,c:Extract<Command,{kind:"summonOrder"}>,events:Trace){
  const pack=b.summons;
  if(!pack||b.rules.edition!=="2014"||pack.rounds<=0||b.frame.focus?.spellName.toLowerCase()!==spell)
    throw new RangeError("No summoned pack to command");
  if(b.wild||active(b.frame.conditions).has("silenced"))throw new RangeError("You cannot give a verbal order");
  let label=c.order==="defend"?"hold position and Dodge":"attack the nearest foe";
  if(c.order==="focus"){
    const target=b.frame.enemies.find(e=>e.id===c.target&&e.currentHp>0);
    if(!target||!sees(b,observer(b),target))throw new RangeError("Choose a visible living enemy");
    label="attack "+b.monsters.find(m=>m.id===target.id)!.name;
  }else if(c.target!==undefined)throw new RangeError("Only a focus order takes a target");
  const orders:Record<string,Directive>={};
  let heard=0;
  for(const a of b.frame.party){
    if(!pack.ids.includes(a.id)||!a.currentHp)continue;
    const ids=active(a.conditions);
    if(ids.has("deafened")||ids.has("silenced")){
      orders[a.id]=pack.orders?.[a.id]??{order:pack.order??"auto",target:pack.target};
    }else heard++;
  }
  if(!heard)throw new RangeError("The pack cannot hear you");
  pack.order=c.order;pack.target=c.target;
  pack.orders=Object.keys(orders).length?orders:undefined;
  breakHiding(b);
  log(events,packName(pack.beast)+" · "+label+" · "+heard+"/"+pack.ids.length+" heard the order");
}

export function cleanupSummons(b:Battle,events:Trace,closed=false,keepActing=false){
  const pack=b.summons;
  if(!pack)return;
  const order=b.initiative,acting=order.combatants[order.currentIndex];
  // Retire a dead target even if a hidden or revived enemy later reuses
  // its id. Missing order fields on pre-command saves mean automatic AI.
  for(const directive of [pack,...Object.values(pack.orders??{})]){
    if(directive.order==="focus"&&!b.frame.enemies.some(e=>e.id===directive.target&&e.currentHp)){
      directive.order="auto";delete directive.target;
    }
  }
  const expired=closed||pack.rounds<=0||b.frame.focus?.spellName.toLowerCase()!==spell||!b.frame.hp||cannotAct(active(b.frame.conditions));
  const retainActive=keepActing||(!closed&&b.phase==="reaction"&&!!b.boss?.interrupt);
  const gone=new Set(pack.ids.filter(id=>(!retainActive||acting?.id!==id)&&
    (expired||!b.frame.party.some(p=>p.id===id&&p.currentHp))));
  if(!gone.size)return;
  pack.ids=pack.ids.filter(id=>!gone.has(id));
  b.frame.party=b.frame.party.filter(p=>!gone.has(p.id));
  b.spentReactions=b.spentReactions?.filter(id=>!gone.has(id));
  for(const id of gone){
    delete b.deathSaves?.[id];
    delete pack.orders?.[id];
  }
  const next=order.combatants.slice(order.currentIndex).find(t=>!gone.has(t.id));
  order.combatants=order.combatants.filter(t=>!gone.has(t.id));
  order.currentIndex=next?order.combatants.indexOf(next):0;
  log(events,"Conjure Animals · "+gone.size+" spirits vanish");
  if(!pack.ids.length){
    delete b.summons;
    if(b.frame.focus?.spellName.toLowerCase()===spell)delete b.frame.focus;
  }
}

export function tickSummons(b:Battle,r:Engine){
  if(!b.summons)return;
  b.summons.rounds--;
  cleanupSummons(b,r.events);
}

export function summonBite(b:Battle,hero:Character,a:Actor,t:Actor,r:Engine){
  const m=wolf(b),bite=m.attacks[0],def=b.monsters.find(x=>x.id===t.id)!;
  const pack=[...b.frame.party,{...observer(b),currentHp:b.frame.hp}].some(x=>x.id!==a.id&&x.currentHp>0&&
    !cannotAct(active(x.conditions))&&hexDistance(x.position,t.position)===1);
  const hit=r.attack({...attackVision(b,a,t),castShield:()=>mageShield(b,hero,t,r),
    actor:name(b,a.id),weapon:bite.name,target:def.name,ac:def.ac,close:true,
    mods:[{name:"Attack",value:bite.toHit}],attacker:a.conditions,defender:t.conditions,
    advantages:[...(pack?["Pack Tactics"]:[]),...consumeHelp(b,a.id,t.id)],inspire:inspiration(b,a,r)});
  a.conditions=a.conditions.filter(c=>c.id!=="invisibility");
  if(!hit.hit)return;
  monsterDamage(b,t)(r,[{name:bite.name,dice:bite.damage,type:bite.damageType}],{critical:hit.critical});
  const foe=MONSTER_REGISTRY[def.template];
  if(t.currentHp&&!foe.conditionImmunities.includes("prone")&&!active(t.conditions).has("prone")&&
    !r.save(def.name+" · Bite","str",foe.savingThrows?.str??getAbilityMod(foe.abilityScores.str),m.id==="wolf"?11:13,t.conditions)){
    t.conditions.push({id:"prone",name:"Prone",source:a.id,duration:-1});
    log(r.events,def.name+" knocked prone");
  }
}

export function summonTurn(b:Battle,map:Record<string,number>,hero:Character,a:Actor,r:Engine,canMove:(p:Hex)=>boolean){
  // The caster's turn ticks ordinary timed effects. A wolf's Dodge lasts
  // until the start of that wolf's own turn, even across a changed order.
  a.conditions=a.conditions.filter(c=>c.id!=="dodge"||c.source!=="pack-order");
  const ids=active(a.conditions);
  if(cannotAct(ids)||!a.currentHp)return;
  const immobile=ids.has("restrained")||ids.has("grappled");
  let speed=immobile?0:wolf(b).speed.walk;
  if(ids.has("slow"))speed/=2;
  if(speed&&ids.has("prone")){
    a.conditions=a.conditions.filter(c=>c.id!=="prone");
    speed/=2;
  }
  const order=b.summons?.orders?.[a.id]??b.summons;
  const focus=order?.order==="focus"&&b.frame.enemies.find(e=>e.id===order.target&&e.currentHp);
  const targets=b.frame.enemies.filter(e=>e.currentHp>0&&(!focus||e===focus)&&sees(b,a,e));
  if(order?.order==="defend"||!targets.length){
    if(!immobile){
      a.conditions.push({id:"dodge",name:"Dodge",source:"pack-order",duration:-1});
      log(r.events,name(b,a.id)+" holds position and Dodges");
    }
    return;
  }
  const occupied=[b.position,...[...b.frame.party,...b.frame.enemies].filter(t=>t.id!==a.id).map(t=>t.position)];
  const distance=(p:Hex)=>Math.min(...targets.map(e=>hexDistance(e.position,p)));
  let best=distance(a.position),steps:Hex[]=[];
  if(best>1&&!ids.has("frightened"))for(const cell of reachable(a.position,spikeTerrain(b,map,a.id),occupied,speed)){
    const d=distance(cell.pos);
    if(d>=best)continue;
    best=d;steps=cell.path;
    if(best===1)break;
  }
  for(const step of steps){
    if(!canMove(step))return;
    const prior=a.position;
    a.position=step;
    zoneEnter(b,hero,r,a.id,prior);
    if(!a.currentHp||cannotAct(active(a.conditions)))return;
    if(active(a.conditions).has("restrained"))break;
  }
  if(steps.length)log(r.events,name(b,a.id)+" moves to "+key(a.position));
  const t=targets.find(e=>hexDistance(e.position,a.position)===1&&sees(b,a,e)&&coverBetween(b,a.position,e.position)!=="total");
  if(t)summonBite(b,hero,a,t,r);
}
