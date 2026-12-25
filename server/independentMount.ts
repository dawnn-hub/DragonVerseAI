import {hexDistance} from "@shared/combatAI";
import {getAbilityMod} from "@shared/combatStats";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {charmedBy,key,reachable,stillFighting,type Battle} from "@shared/rulesEngine/battle";
import {coverBetween,crossesForce} from "@shared/rulesEngine/cover";
import {active,cannotAct,type createResolver} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {approachesFear,sees} from "./battleVision";
import {dead} from "./firstAid";
import {mountActor,mountId,mountedCheck,loseMountDodge} from "./mounted";
import {monsterReaction,mountStrike} from "./opportunity";
import {spikeCost,spikeTerrain,zoneEnter,zonePath} from "./spellZones";

type Engine=ReturnType<typeof createResolver>;
type Hex=Battle["position"];
type Terrain=Record<string,number>;

function chargedToward(track:Hex[],target:Hex){
  const steps=track.slice(-5);
  if(steps.length!==5)return false;
  const [start,next]=steps,q=next.q-start.q,r=next.r-start.r;
  return steps.every((p,i)=>p.q===start.q+q*i&&p.r===start.r+r*i&&
    hexDistance(p,target)===hexDistance(start,target)-i);
}

// The Inn's ordinary riding beasts use a cautious independent AI. They may
// approach and attack with their listed melee weapon. They avoid provoking
// departures rather than asking the player to choose how the beast moves.
export function independentMountTurn(b:Battle,terrain:Terrain,hero:Character,r:Engine){
  const m=b.mount,a=mountActor(b);
  if(!m?.independent||!a||cannotAct(active(a.conditions)))return;
  const foes=b.frame.enemies.filter(e=>stillFighting(b,e));
  const visible=foes.filter(e=>e.currentHp&&!charmedBy(b,a,e.id)&&sees(b,a,e))
    .sort((l,h)=>hexDistance(l.position,a.position)-hexDistance(h.position,a.position));
  const inReach=(position:Hex)=>visible.find(e=>e.currentHp&&hexDistance(position,e.position)<=1&&
    coverBetween(b,position,e.position)!=="total");
  const ground=spikeTerrain(b,terrain,mountId);
  const blocked=(from:Hex,to:Hex)=>crossesForce(b,from,to)||approachesFear(b,a,from,to,hero.id)||foes.some(foe=>
    monsterReaction(b,foe,{...a,position:from},to));
  const ids=active(a.conditions),track=[a.position];
  if(visible.length&&!inReach(a.position)&&!ids.has("restrained")&&!ids.has("prone")){
    const occupied=[...foes,...b.frame.party.filter(ally=>!dead(b,ally.id))].map(e=>e.position);
    if(!m.riding)occupied.push(b.position);
    const target=visible[0].position;
    let route:Hex[]=[];
    let best=hexDistance(a.position,target);
    for(const cell of reachable(a.position,ground,occupied,m.speed-m.movement,blocked)){
      if(inReach(cell.pos)){
        route=cell.path;
        break;
      }
      const distance=hexDistance(cell.pos,target);
      if(distance>=best)continue;
      best=distance;
      route=cell.path;
    }
    for(const to of zonePath(b,mountId,route,ground,m.speed-m.movement)){
      const prior=m.position;
      if(blocked(prior,to))break;
      const step=spikeCost(b,to,terrain[key(to)],mountId);
      if(!step||m.movement+step>m.speed)break;
      const riding=m.riding;
      m.movement+=step;
      m.position={...to};
      track.push(m.position);
      if(riding)b.position={...to};
      r.events.push({kind:"effect",message:m.name+" · moves to "+key(to)+(riding?" with rider":"")});
      zoneEnter(b,hero,r,riding?"player":mountId,prior);
      mountedCheck(b,hero,r);
      const moved=mountActor(b);
      if(!moved||m.prone||active(moved.conditions).has("restrained")||riding&&!m.riding)break;
    }
  }
  const current=mountActor(b);
  if(!current||cannotAct(active(current.conditions)))return;
  const target=inReach(current.position);
  if(target){
    const cover=coverBetween(b,current.position,target.position);
    if(cover!=="total"){
      m.action="attack";
      const hit=mountStrike(b,hero,current,target,r,cover);
      if(m.name==="Warhorse"&&hit&&target.currentHp&&chargedToward(track,target.position)){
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
