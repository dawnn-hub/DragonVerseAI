import {hexDistance} from "@shared/combatAI";
import {getAbilityMod} from "@shared/combatStats";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {charmedBy,key,reachable,stillFighting,type Battle} from "@shared/rulesEngine/battle";
import {coverBetween,crossesForce} from "@shared/rulesEngine/cover";
import {active,cannotAct,type createResolver} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {approachesFear,sees} from "./battleVision";
import {dead} from "./firstAid";
import {spendMountFreedom} from "./innFreedom";
import {mountActor,mountId,mountedCheck,loseMountDodge} from "./mounted";
import {monsterReaction,mountStrike} from "./opportunity";
import {spikeCost,spikeTerrain,zoneEnter,zonePath} from "./spellZones";

type Engine=ReturnType<typeof createResolver>;
type Hex=Battle["position"];
type Terrain=Record<string,number>;
type MountActor=NonNullable<ReturnType<typeof mountActor>>;

function accessibleTargets(b:Battle,a:MountActor){
  return b.frame.enemies.filter(e=>e.currentHp&&stillFighting(b,e)&&!charmedBy(b,a,e.id)&&sees(b,a,e))
    .sort((l,h)=>hexDistance(l.position,a.position)-hexDistance(h.position,a.position));
}

function meleeTarget(b:Battle,position:Hex,foes:ReturnType<typeof accessibleTargets>){
  return foes.find(e=>hexDistance(position,e.position)<=1&&coverBetween(b,position,e.position)!=="total");
}

function canAdvance(a:MountActor){
  const ids=active(a.conditions);
  return !cannotAct(ids)&&!ids.has("restrained")&&!ids.has("grappled")&&!ids.has("prone");
}

function mountPath(b:Battle,m:NonNullable<Battle["mount"]>,a:MountActor,ground:Terrain,
  blocked:(from:Hex,to:Hex)=>boolean){
  const visible=accessibleTargets(b,a);
  if(!visible.length||meleeTarget(b,a.position,visible)||!canAdvance(a))return [];
  const foes=b.frame.enemies.filter(e=>stillFighting(b,e));
  const occupied=[...foes,...b.frame.party.filter(ally=>!dead(b,ally.id))].map(e=>e.position);
  if(!m.riding)occupied.push(b.position);
  const target=visible[0].position,budget=m.speed-m.movement;
  function findRoute(forbid:(from:Hex,to:Hex)=>boolean){
    let path:Hex[]=[];
    let distance=hexDistance(a.position,target);
    for(const cell of reachable(a.position,ground,occupied,budget,forbid)){
      if(meleeTarget(b,cell.pos,visible))return {path:cell.path,distance:0};
      const remaining=hexDistance(cell.pos,target);
      if(remaining>=distance)continue;
      distance=remaining;
      path=cell.path;
    }
    return {path,distance};
  }
  // Prefer a route that avoids attacks when it gets the mount as close.
  // An ordinary riding beast can take a risk to reach a useful target
  // when the safer route stalls or ends farther out.
  let sawProvocation=false;
  const safe=findRoute((from,to)=>{
    if(blocked(from,to))return true;
    const provokes=foes.some(foe=>monsterReaction(b,foe,{...a,position:from},to));
    sawProvocation||=provokes;
    return provokes;
  });
  if(!safe.distance||!sawProvocation)return safe.path;
  const direct=findRoute(blocked);
  return direct.distance<safe.distance?direct.path:safe.path;
}

function chargedToward(track:Hex[],target:Hex){
  const steps=track.slice(-5);
  if(steps.length!==5)return false;
  const [start,next]=steps,q=next.q-start.q,r=next.r-start.r;
  return steps.every((p,i)=>p.q===start.q+q*i&&p.r===start.r+r*i&&
    hexDistance(p,target)===hexDistance(start,target)-i);
}

// The turn may pause before an edge while the rider decides how to react.
// Keep the chosen route and traversed hexes so resuming doesn't replan,
// charge movement twice or shorten a Warhorse's Trampling Charge.
export function independentMountTurn(b:Battle,terrain:Terrain,hero:Character,r:Engine,
  beforeStep:(actor:MountActor,next:Hex)=>boolean){
  if(b.mount?.independent&&!b.mountWalk)spendMountFreedom(b,r.events);
  const m=b.mount,a=mountActor(b);
  if(!m?.independent||!a||cannotAct(active(a.conditions))){
    delete b.mountWalk;
    return;
  }
  const ground=spikeTerrain(b,terrain,mountId);
  const blocked=(from:Hex,to:Hex)=>crossesForce(b,from,to)||approachesFear(b,a,from,to,hero.id);
  const walk=b.mountWalk??={
    path:zonePath(b,mountId,mountPath(b,m,a,ground,blocked),ground,m.speed-m.movement),
    track:[a.position],
  };
  while(walk.path.length){
    const mover=mountActor(b),to=walk.path[0],prior=m.position;
    if(!mover||!canAdvance(mover)||hexDistance(prior,to)!==1||blocked(prior,to))break;
    const step=spikeCost(b,to,terrain[key(to)],mountId);
    if(!step||m.movement+step>m.speed)break;
    if(!beforeStep(mover,to)){
      if(b.pending)return;
      break;
    }
    const riding=m.riding;
    m.movement+=step;
    m.position={...to};
    walk.path.shift();
    walk.track.push(m.position);
    if(riding)b.position={...to};
    r.events.push({kind:"effect",message:m.name+" · moves to "+key(to)+(riding?" with rider":"")});
    zoneEnter(b,hero,r,riding?"player":mountId,prior);
    mountedCheck(b,hero,r);
    if(b.pending)return;
  }
  delete b.mountWalk;
  const current=mountActor(b);
  if(!current||cannotAct(active(current.conditions)))return;
  const target=meleeTarget(b,current.position,accessibleTargets(b,current));
  if(target){
    const cover=coverBetween(b,current.position,target.position);
    if(cover!=="total"){
      m.action="attack";
      const hit=mountStrike(b,hero,current,target,r,cover);
      if(m.name==="Warhorse"&&hit&&target.currentHp&&chargedToward(walk.track,target.position)){
        const def=b.monsters.find(x=>x.id===target.id)!;
        const stat=MONSTER_REGISTRY[def.template];
        if(!active(target.conditions).has("prone")&&!stat.conditionImmunities.includes("prone")&&
          !r.save(def.name+" · Trampling Charge","str",stat.savingThrows?.str??getAbilityMod(stat.abilityScores.str),14,target.conditions)){
          target.conditions.push({id:"prone",name:"Prone",source:mountId,duration:-1});
          r.events.push({kind:"effect",message:def.name+" · knocked prone by Trampling Charge"});
        }
        const charging=mountActor(b);
        if(charging&&!cannotAct(active(charging.conditions))&&active(target.conditions).has("prone")){
          r.events.push({kind:"effect",message:m.name+" · Trampling Charge · bonus Hooves"});
          mountStrike(b,hero,charging,target,r,cover);
        }
      }
      return;
    }
  }
  m.action="dodge";
  r.events.push({kind:"effect",message:m.name+" · Dodge"});
  if(active(current.conditions).has("restrained"))loseMountDodge(b,r.events);
}
