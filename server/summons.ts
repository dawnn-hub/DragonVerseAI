import {getHexNeighbors,hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {fireFormAlly} from "./actorTurns";
import {getAbilityMod} from "@shared/combatStats";
import {beasts,packSize,summonForm,type Beast} from "@shared/rulesEngine/conjure";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import type {Companion} from "@shared/innParty";
import {classLevels} from "@shared/rulesEngine/classLevels";
import type {Character,ClassFeatures} from "@shared/schema";
import {charmedBy,freedomMoving,key,reachable,stillFighting,type Battle,type Command,type Frame} from "@shared/rulesEngine/battle";
import {coverBetween,crossesForce,requirePath} from "@shared/rulesEngine/cover";
import {active,cannotAct,type createResolver,type Trace} from "@shared/rulesEngine/resolution";
import {approachesFear,attackVision,observer,sees,visibleFear} from "./battleVision";
import {mageShield} from "./counterspell";
import {monsterDamage} from "./monsterDamage";
import {spikeTerrain,zoneEnter} from "./spellZones";
import {consumeHelp} from "./firstAid";
import {inspiration} from "./divineFeatures";
import {breakHiding} from "./scoutFeatures";
import {nearbySenses} from "./keenSenses";
import {mountActor} from "./mounted";
import {freeCompanionMovement} from "./innFreedom";

type Actor=Frame["party"][number];
type Engine=ReturnType<typeof createResolver>;
const spell="conjure animals";
const form=(b:Battle)=>summonForm(b.summons?.beast,b.summons?.mighty);
const packName=(m:ReturnType<typeof summonForm>,count:number)=>count===1?m.name:m.plural;
const log=(events:Trace,message:string)=>events.push({kind:"effect",message});
function allies(b:Battle){
  const mount=mountActor(b);
  return mount?[...b.frame.party,mount]:b.frame.party;
}
export const summonName=(b:Battle,id:string)=>b.initiative.combatants.find(t=>t.id===id)?.name??form(b).name;

function spiritMaximum(b:Battle,id:string,base:number){
  return b.rules.edition==="2014"?Math.max(0,base-(b.drain?.[id]??0)):base;
}

export function summonProfile(b:Battle,a:Actor):Companion|undefined{
  if(!b.summons?.ids.includes(a.id))return;
  const m=form(b);
  return {id:a.id,name:summonName(b,a.id),class:"Beast",level:1,portrait:undefined,description:"Conjured fey",
    maxHp:spiritMaximum(b,a.id,m.hitPoints),ac:m.armorClass,attacks:m.attacks,abilities:[m.pounce?"Pounce":m.knockdown?"Pack Tactics":"Multiattack",m.keen],preparedSpells:[],knownCantrips:[]};
}
export function summonSave(b:Battle,a:Actor,stat:string){
  if(!b.summons?.ids.includes(a.id))return;
  const scores=form(b).abilityScores;
  return getAbilityMod(scores[stat as keyof typeof scores]??10);
}

// Pick the nearest legal spaces to the selected hex before charging any resources.
export function summonSpaces(b:Battle,terrain:Record<string,number>|undefined,center:Hex,tier:number,range:number,beast:Beast="dire_wolf"){
  if(!beasts.includes(beast))throw new RangeError("Unknown summon option");
  if(!terrain)throw new RangeError("A battle map is required to conjure animals");
  const occupied=new Set([key(b.position),...[...b.frame.enemies,...allies(b)].map(a=>key(a.position))]);
  const open=(p:Hex)=>terrain[key(p)]>0&&!occupied.has(key(p))&&5*hexDistance(b.position,p)<=range&&
    coverBetween(b,b.position,p)!=="total"&&sees(b,observer(b),{id:"space",position:p,conditions:[]});
  if(!open(center))throw new RangeError("Choose a visible unoccupied hex in range");
  const count=packSize(beast,tier);
  const cells:Hex[]=[];
  const n=Math.floor(range/5);
  for(let q=b.position.q-n;q<=b.position.q+n;q++)for(let r=b.position.r-n;r<=b.position.r+n;r++)
    if(open({q,r}))cells.push({q,r});
  cells.sort((x,y)=>hexDistance(center,x)-hexDistance(center,y));
  if(cells.length<count)throw new RangeError("Need "+count+" visible open spaces for "+packName(summonForm(beast),count));
  const selected=cells.slice(0,count);
  for(const p of selected)requirePath(b,b.position,p);
  return selected;
}

export function conjure(b:Battle,hero:Character,r:Engine,spaces:Hex[],tier:number,rounds:number,beast:Beast="dire_wolf"){
  cleanupSummons(b,r.events);
  // Circle of the Shepherd (2014). Capture the caster's feature at creation.
  // Ordinary conjured creatures still deal nonmagical natural weapon damage.
  const subclass=(hero.classFeatures as ClassFeatures|null)?.subclasses?.druid??
    (hero.class.toLowerCase()==="druid"?hero.subclass:"");
  const mighty=b.rules.edition==="2014"&&classLevels(hero).druid>=6&&
    /^(circle of the )?shepherd$/i.test((subclass??"").trim().replace(/[-_]+/g," "));
  const m=summonForm(beast,mighty);
  const members=spaces.map((position,i)=>({id:"summon-"+b.revision+"-"+i,position,currentHp:m.hitPoints,temporaryHp:0,conditions:[]}));
  const ids=joinPack(b,r,members,beast,mighty);
  // Choosing the Inn's pack also issues its initial attack order, unless
  // the caster cannot speak. A spirit without an order defends itself.
  const orderGiven=!b.wild&&!active(b.frame.conditions).has("silenced");
  b.summons={ids,rounds,beast,...(mighty?{mighty:true}:{}),order:orderGiven?"auto":"defend"};
  b.frame.focus={spellName:spell,spellLevel:tier,roundsCast:0};
  if(mighty)log(r.events,"Mighty Summoner · "+m.hitPoints+" HP each · magical natural attacks");
  log(r.events,"Conjure Animals · "+ids.length+" fey "+packName(m,spaces.length)+" · "+(orderGiven?"attack the nearest foe":"defend"));
}

// A new fight rerolls the surviving pack as a group. Casting in an existing
// fight must instead preserve the initiative cursor of the current actor.
export function joinPack(b:Battle,r:Engine,members:Actor[],beast:Beast,mighty:boolean,opening=false){
  const m=summonForm(beast,mighty),dexMod=getAbilityMod(m.abilityScores.dex);
  const initiative=r.roll(packName(m,members.length)+" · group initiative",20,1,dexMod).total;
  const order=b.initiative,acting=order.combatants[order.currentIndex];
  const entries=members.map(({id,position,currentHp})=>{
    const number=Number(id.split("-").at(-1))+1;
    return {id,name:m.name+" "+number,type:"companion" as const,initiative,dexMod,position,
      currentHp,maxHp:spiritMaximum(b,id,m.hitPoints),isActive:true,hasActed:false,hasMoved:false};
  });
  b.frame.party.push(...members);
  const next=order.combatants.findIndex(c=>c.initiative<initiative||
    opening&&c.initiative===initiative&&c.dexMod<dexMod);
  order.combatants.splice(next<0?order.combatants.length:next,0,...entries);
  if(opening){
    order.currentIndex=0;
    order.isPlayerTurn=order.combatants[0].type==="player";
    b.phase=order.isPlayerTurn?"player":"opening";
  }else order.currentIndex=order.combatants.indexOf(acting);
  return members.map(a=>a.id);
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
  log(events,packName(form(b),pack.ids.length)+" · "+label+" · "+heard+"/"+pack.ids.length+" heard the order");
}

export function cleanupSummons(b:Battle,events:Trace,closed=false,keepActing=false,dismiss?:string,travelling=false){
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
    (expired||id===dismiss||!b.frame.party.some(p=>p.id===id&&p.currentHp))));
  if(!gone.size)return;
  const moving=travelling?[...gone].filter(id=>b.frame.party.some(a=>a.id===id&&a.currentHp>0)).length:0;
  pack.ids=pack.ids.filter(id=>!gone.has(id));
  b.frame.party=b.frame.party.filter(p=>!gone.has(p.id));
  b.spentReactions=b.spentReactions?.filter(id=>!gone.has(id));
  for(const id of gone){
    if(b.help?.ally===id)delete b.help;
    delete b.effects?.["inspire:"+id];
    delete b.clawTurns?.[id];
    delete b.drain?.[id];
    delete b.deathSaves?.[id];
    delete pack.orders?.[id];
  }
  if(b.drain&&!Object.keys(b.drain).length)delete b.drain;
  const next=order.combatants.slice(order.currentIndex).find(t=>!gone.has(t.id));
  order.combatants=order.combatants.filter(t=>!gone.has(t.id));
  order.currentIndex=next?order.combatants.indexOf(next):0;
  if(moving)log(events,"Conjure Animals · "+moving+" spirits travel with the party");
  if(gone.size>moving)log(events,"Conjure Animals · "+(gone.size-moving)+" spirits vanish");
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

// A reaction allows only a single melee attack. Bears prefer Claws to Bite.
function primary(m:ReturnType<typeof summonForm>){
  return m.pounce?m.attacks.find(w=>w.name===m.pounce!.primary)!:m.attacks.at(-1)!;
}
export function summonStrike(b:Battle,hero:Character,a:Actor,t:Actor,r:Engine,weapon=primary(form(b)),pouncing=false){
  const m=form(b),def=b.monsters.find(x=>x.id===t.id)!;
  const pack=m.knockdown&&[...allies(b),{...observer(b),currentHp:b.frame.hp}].some(x=>x.id!==a.id&&x.currentHp>0&&
    !cannotAct(active(x.conditions))&&hexDistance(x.position,t.position)<=1);
  const hit=r.attack({...attackVision(b,a,t),castShield:()=>mageShield(b,hero,t,r),
    actor:summonName(b,a.id),weapon:weapon.name,target:def.name,ac:def.ac,close:true,
    mods:[{name:"Attack",value:weapon.toHit}],attacker:a.conditions,defender:t.conditions,
    advantages:[...(pack?["Pack Tactics"]:[]),...consumeHelp(b,a.id,t.id)],inspire:inspiration(b,a,r)});
  a.conditions=a.conditions.filter(c=>c.id!=="invisibility");
  if(!hit.hit)return;
  monsterDamage(b,t)(r,[{name:weapon.name,dice:weapon.damage,type:weapon.damageType,magic:b.summons?.mighty}],{critical:hit.critical});
  fireFormAlly(b,hero,a,t,r);
  if(!a.currentHp)return;
  const dc=pouncing?m.pounce?.dc:m.knockdown;
  if(!dc||!t.currentHp)return;
  const foe=MONSTER_REGISTRY[def.template];
  if(!foe.conditionImmunities.includes("prone")&&!active(t.conditions).has("prone")&&
    !r.save(def.name+(pouncing?" · Pounce":" · Bite"),"str",foe.savingThrows?.str??getAbilityMod(foe.abilityScores.str),dc,t.conditions)){
    t.conditions.push({id:"prone",name:"Prone",source:a.id,duration:-1});
    log(r.events,def.name+" knocked prone");
  }
  if(pouncing&&active(t.conditions).has("prone")&&!active(a.conditions).has("slow")){
    log(r.events,summonName(b,a.id)+" · Pounce · bonus action Bite");
    summonStrike(b,hero,a,t,r,m.attacks.find(w=>w.name==="Bite")!);
  }
}

export function summonSenses(b:Battle,a:Actor,t:Actor){
  return nearbySenses(b,a,t,form(b).keen==="Keen Hearing and Smell");
}

export function summonTurn(b:Battle,map:Record<string,number>,hero:Character,a:Actor,r:Engine,canMove:(p:Hex)=>boolean){
  // The caster's turn ticks ordinary timed effects. A spirit's Dodge lasts
  // until the start of its own turn, even across a changed order.
  a.conditions=a.conditions.filter(c=>c.id!=="dodge"||c.source!=="pack-order");
  if(cannotAct(active(a.conditions))||!a.currentHp)return;
  const freedom=freedomMoving(b,a.id);
  const baseSpeed=form(b).speed.walk;
  const remaining=freedom?freeCompanionMovement(b,a.id,baseSpeed,r.events):baseSpeed;
  const ids=active(a.conditions);
  const immobile=ids.has("restrained")||ids.has("grappled");
  const dash=immobile?0:ids.has("slow")&&!freedom?Math.floor(baseSpeed/2):baseSpeed;
  let speed=Math.max(0,dash-(baseSpeed-remaining));
  if(speed&&ids.has("prone")){
    a.conditions=a.conditions.filter(c=>c.id!=="prone");
    speed=Math.max(0,speed-Math.floor(dash/2));
  }
  const order=b.summons?.orders?.[a.id]??b.summons;
  const defend=()=>{
    if(!immobile&&!active(a.conditions).has("restrained")){
      a.conditions.push({id:"dodge",name:"Dodge",source:"pack-order",duration:-1});
      log(r.events,summonName(b,a.id)+" holds position and Dodges");
    }
  };
  if(order?.order==="defend")return defend();

  // Inn adjudication: adjacent sound is obvious. Pinpointing an unseen
  // creature by scent within 5 ft or keen hearing within 10 ft is a medium
  // passive Perception check. No search through walls or hidden markers.
  // These senses never supply sight for attack rolls or reactions.
  const m=form(b);
  const locate=(t:Actor)=>{
    if(active(t.conditions).has("hidden"))return;
    const {audible,keen,adjacent}=summonSenses(b,a,t);
    if(adjacent&&audible)return "sound";
    if(!keen)return;
    const penalty=active(a.conditions).has("poisoned")||visibleFear(b,a,hero.id);
    const passive=m.passivePerception+(penalty?0:5);
    if(passive>=15)return keen+" · passive Perception "+passive;
  };
  const detected=new Set<string>();
  function report(t:Actor,sense:string){
    if(sense==="sound"||detected.has(t.id))return;
    detected.add(t.id);
    log(r.events,summonName(b,a.id)+" · "+sense+" locates an unseen foe");
  }
  const inReach=(targets:Actor[])=>{
    const adjacent=targets.filter(e=>hexDistance(e.position,a.position)<=1&&
      coverBetween(b,a.position,e.position)!=="total");
    const visible=adjacent.find(e=>sees(b,a,e));
    if(visible)return visible;
    for(const t of adjacent){
      const sense=locate(t);
      if(sense){report(t,sense);return t;}
    }
  };
  // Moving Between Attacks (2014). One movement pool for the entire
  // Multiattack. After the first strike there is no action left for Dash.
  const attacks=m.attacks;
  const sequence=m.pounce||ids.has("slow")?[primary(m)]:attacks;
  // Pounce requires four completed consecutive hexes on the same axis
  // toward the target this turn. Never count Dash, difficult-ground cost,
  // a planned path, or the distance from a previous turn.
  let dq=0,dr=0,straight=0;
  for(const [index,weapon] of sequence.entries()){
    if(!a.currentHp)return;
    const focus=order?.order==="focus"&&b.frame.enemies.find(e=>e.id===order.target&&e.currentHp);
    const targets=b.frame.enemies.filter(e=>e.currentHp>0&&(!focus||e===focus)&&!charmedBy(b,a,e.id));
    const nearby=inReach(targets);
    if(nearby){
      summonStrike(b,hero,a,nearby,r,weapon);
      continue;
    }
    if(!speed||active(a.conditions).has("restrained"))return;
    // Seek an actual striking position, not merely a closer hex. The cheapest
    // route can start by moving away from the target or take several turns.
    const terrain=spikeTerrain(b,map,a.id);
    const occupied=[b.position,...[...allies(b),...b.frame.enemies]
      .filter(t=>t.id!==a.id&&stillFighting(b,t)).map(t=>t.position)];
    const blocked=new Set(occupied.map(key));
    const goals=new Set<string>();
    for(const t of targets){
      const visible=sees(b,a,t);
      if(!visible){
        const sense=locate(t);
        if(!sense)continue;
        report(t,sense);
      }
      for(const p of getHexNeighbors(t.position.q,t.position.r)){
        const k=key(p);
        if(terrain[k]&&!blocked.has(k)&&coverBetween(b,p,t.position)!=="total"&&
          (!visible||sees(b,{...a,position:p},t)))goals.add(k);
      }
    }
    if(goals.size){
      // Frightened creatures may still move laterally or away. Evaluate every
      // edge of the detour, even when the source is out of sight.
      const blockedEdge=(from:Hex,to:Hex)=>crossesForce(b,from,to)||approachesFear(b,a,from,to,hero.id);
      for(const cell of reachable(a.position,terrain,occupied,index?speed:Infinity,blockedEdge)){
        if(!goals.has(key(cell.pos)))continue;
        const dashing=cell.cost>speed;
        if(dashing){
          speed+=dash;
          log(r.events,summonName(b,a.id)+" uses Dash");
        }
        for(const step of cell.path){
          if(terrain[key(step)]>speed)break;
          if(!canMove(step)){
            // Knockdown stops the route. Preserve the unused attack if
            // another legal target is already within reach.
            const now=active(a.conditions);
            if(b.rules.edition!=="2014"||!a.currentHp||cannotAct(now)||!now.has("prone"))return;
            speed=0;
            break;
          }
          speed-=terrain[key(step)];
          const prior=a.position;
          if(m.pounce){
            const q=step.q-prior.q,r=step.r-prior.r;
            straight=dq===q&&dr===r?straight+1:1;
            dq=q;dr=r;
          }
          a.position=step;
          zoneEnter(b,hero,r,a.id,prior);
          if(!a.currentHp||cannotAct(active(a.conditions)))return;
          if(active(a.conditions).has("restrained"))break;
        }
        log(r.events,summonName(b,a.id)+" moves to "+key(a.position));
        if(dashing)return;
        break;
      }
    }
    const t=inReach(targets);
    if(!t){
      if(!index)defend();
      return;
    }
    const pouncing=b.rules.edition==="2014"&&!!m.pounce&&straight>=4&&!active(a.conditions).has("prone")&&
      t.position.q===a.position.q+dq&&t.position.r===a.position.r+dr;
    summonStrike(b,hero,a,t,r,pouncing?attacks.find(w=>w.name==="Claw")!:weapon,pouncing);
  }
}
