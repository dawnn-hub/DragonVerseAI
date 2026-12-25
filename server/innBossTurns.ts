import {walkSpeed} from "./enemySpeed";
import {healingBlocked,projectMonsterDefenses} from "./monsterDamage";
import {INN_BOSSES} from "@shared/innBosses";
import {BOSS_SPECS} from "@shared/innBossSpecs";
import {MONSTER_REGISTRY,type MonsterAttack} from "@shared/innMonsters";
import {getHexNeighbors,hexDistance} from "@shared/combatAI";
import {approach,key,type Battle,type Frame} from "@shared/rulesEngine/battle";
import {active,cannotAct,type createResolver} from "@shared/rulesEngine/resolution";
import {crossesForce,coverBetween} from "@shared/rulesEngine/cover";
import {approachesFear,sees} from "./battleVision";

type Actor=Frame["enemies"][number];
type Engine=ReturnType<typeof createResolver>;
type Hooks={
  heroId?:string;
  targets:()=>Actor[];
  gustMount?:(path:Actor["position"][])=>void;
  movementTerrain?:(id:string)=>Record<string,number>;
  entered?:(id:string,prior:Actor["position"],teleported:boolean)=>void;
  attack:(boss:Actor,target:Actor,weapon:MonsterAttack)=>void;
  save:(target:Actor,stat:string,dc:number,cover:number,condition?:string)=>boolean;
  damage:(target:Actor,name:string,dice:string,type:string,half:boolean)=>void;
};
const distance=(a:Actor,t:Actor)=>5*hexDistance(a.position,t.position);
const source="inn-boss:";
export function expireBossEffects(a:Actor){
  for(let i=a.conditions.length-1;i>=0;i--)
    if(a.conditions[i].source.startsWith(source))a.conditions.splice(i,1);
}
function status(t:Actor,id:string,name:string,r:Engine){
  if(active(t.conditions).has(id))return;
  t.conditions.push({id,name,source:source+name,duration:-1});
  r.events.push({kind:"effect",message:name+" · "+id+" until end of affected turn"});
}

// Called only after a hit is resolved, including a resumed Dodge or pass.
export function legendaryHit(b:Battle,target:Actor,name:string,lost:number,r:Engine){
  if(!b.boss||lost<=0)return;
  if(name==="Web Trap"&&target.currentHp)status(target,"restrained",name,r);
  if(name!=="Life Drain"&&name!=="Consume Essence")return;
  const a=b.frame.enemies.find(x=>x.id===b.boss!.id)!;
  const heal=Math.min(lost,INN_BOSSES[b.boss.template].maxHp-a.currentHp);
  if(a.currentHp&&heal>0&&!healingBlocked(b,a,r,name)){
    a.currentHp+=heal;
    r.events.push({kind:"effect",message:name+" · recovered "+heal+" HP"});
  }
}

export function currentPhase(b:Battle,id:string){
  return b.boss?.id===id?BOSS_SPECS[b.boss.template].phases[b.boss.phase-1]:undefined;
}

export function bossTurn(b:Battle,map:Record<string,number>,r:Engine,h:Hooks){
  const meta=b.monsters.find(m=>INN_BOSSES[m.template]);
  if(!meta)return;
  const {id,template}=meta,def=INN_BOSSES[template],spec=BOSS_SPECS[template];
  b.boss??={id,template,phase:1,points:def.legendaryActions,lastLair:{}};
  const state=b.boss,a=b.frame.enemies.find(x=>x.id===id)!;
  const log=(message:string)=>r.events.push({kind:"effect",message});
  const canAct=()=>{
    const ids=active(a.conditions);
    return a.currentHp>0&&!cannotAct(ids)&&!ids.has("turned")&&!(b.rules.edition==="2014"&&ids.has("surprised"));
  };
  const group=(fallen=false)=>h.targets().filter(t=>(t.currentHp>0||fallen&&!b.deathSaves?.[t.id]?.dead)&&coverBetween(b,a.position,t.position)!=="total");
  const occupied=()=>[...h.targets(),...b.frame.enemies].map(x=>x.position);
  function free(t:Actor){
    const taken=new Set(occupied().map(key));
    return getHexNeighbors(t.position.q,t.position.r).filter(p=>map[key(p)]&&!taken.has(key(p))&&!crossesForce(b,t.position,p));
  }
  function shift(t:Actor,p:Actor["position"],teleported=false){
    const prior=t.position;
    t.position=p;
    if(t.id==="player")b.position=p;
    h.entered?.(t.id,prior,teleported);
  }
  function warp(t:Actor){
    const cells=free(t);
    if(!cells.length)return;
    const pos=cells.length===1?cells[0]:cells[r.roll("Rift destination",cells.length).total-1];
    shift(t,pos,true);
    log("Rift · "+b.initiative.combatants.find(x=>x.id===t.id)!.name+" moved to "+key(pos));
  }
  function save(t:Actor,stat:string,dc:number,condition?:string){
    const cover=coverBetween(b,a.position,t.position);
    return h.save(t,stat,dc,stat==="dex"&&cover!=="total"?cover:0,condition);
  }
  function lair(action:typeof spec.lairActions[number]){
    const {name,effect:e}=action;
    if(!canAct()||b.round-(state.lastLair[name]??-Infinity)<action.cooldown)return;
    state.lastLair[name]=b.round;
    log("Lair · "+name+" · "+e.saveType+" DC "+e.saveDC);
    let targets=group(!!e.damageDice).filter(t=>distance(a,t)<=e.areaSize);
    if(e.areaShape==="line"&&targets.length){
      // Aim through the nearest creature. A hex-wide ray uses axial coordinates.
      const p=a.position,q=targets.sort((x,y)=>distance(a,x)-distance(a,y))[0].position;
      const u=q.q-p.q,v=q.r-p.r;
      targets=targets.filter(t=>{
        const x=t.position.q-p.q,y=t.position.r-p.r;
        return (2*u+v)*x+(2*v+u)*y>0&&3*(x*v-y*u)**2<=u*u+u*v+v*v;
      });
    }
    for(const t of targets){
      const condition=name==="Web Eruption"?"restrained":name==="War Drums"?"frightened":name==="Darkness Falls"?"blinded":undefined;
      const ok=save(t,e.saveType!.toLowerCase(),e.saveDC!,condition);
      if(e.damageDice)h.damage(t,name,e.damageDice,e.damageType!,ok);
      else if(!ok){
        if(name==="Reality Warp")warp(t);
        else if(condition)status(t,condition,name,r);
      }
    }
  }
  function phases(){
    if(!a.currentHp){
      for(const summon of b.monsters.filter(m=>m.summoned))b.frame.enemies.find(e=>e.id===summon.id)!.currentHp=0;
      delete state.warning;
      return;
    }
    while(state.phase<spec.phases.length&&100*a.currentHp<=meta!.maxHp*spec.phases[state.phase].hpThreshold){
      const phase=spec.phases[state.phase++];
      log(def.name+" · Phase "+state.phase+" · "+phase.name);
      for(const action of spec.lairActions){
        if(action.triggerCondition==="phase_change"||action.triggerCondition==="hp_threshold"&&
          Array.isArray(action.triggerValue)&&action.triggerValue.includes(phase.hpThreshold))lair(action);
      }
    }
    const next=spec.phases[state.phase];
    state.warning=next?"Next at "+next.hpThreshold+"% · "+next.name:undefined;
    const periodic=spec.lairActions.find(x=>["turn_count","initiative_20"].includes(x.triggerCondition));
    if(periodic){
      const first=Number(periodic.triggerValue??1);
      const due=Math.max(first,(state.lastLair[periodic.name]??-Infinity)+periodic.cooldown,b.round+(state.scheduledRound===b.round?1:0));
      state.warning=periodic.name+" · round "+due+" · initiative 20";
    }
  }
  function beforeTurn(){
    const next=b.initiative.combatants[b.initiative.currentIndex];
    if(next.id===id){
      state.points=def.legendaryActions;
    }
    // Initiative 20 loses ties. The final turn handles rounds entirely at 20+.
    if(next.initiative<20)schedule();
  }
  function schedule(){
    if(state.scheduledRound===b.round)return;
    state.scheduledRound=b.round;
    for(const action of spec.lairActions){
      if(action.triggerCondition==="initiative_20"||action.triggerCondition==="turn_count"&&b.round>=Number(action.triggerValue))lair(action);
    }
  }
  function summon(template:string,pos:Actor["position"]){
    const m=MONSTER_REGISTRY[template],sid=id+"-summon",hp=m.hitPoints;
    b.monsters.push({id:sid,name:m.name,template,maxHp:hp,ac:m.armorClass,summoned:true,xp:0,
      immunities:m.damageImmunities,resistances:m.damageResistances,vulnerabilities:m.damageVulnerabilities});
    projectMonsterDefenses(b.monsters[b.monsters.length-1],b.rules.edition);
    b.frame.enemies.push({id:sid,position:pos,currentHp:hp,temporaryHp:0,conditions:[]});
    b.initiative.combatants.push({id:sid,name:m.name,type:"enemy",position:pos,initiative:0,dexMod:0,
      currentHp:hp,maxHp:hp,isActive:true,hasMoved:false,hasActed:false});
  }
  function legendary(){
    if(!canAct()||!state.points)return;
    const targets=group().filter(t=>(t.id!=="player"||!b.effects?.hidden)&&sees(b,a,t)).sort((x,y)=>distance(a,x)-distance(a,y)||x.currentHp-y.currentHp);
    const t=targets[0];
    if(!t)return;
    const range=distance(a,t),near=targets.filter(x=>distance(a,x)<=5);
    const options:{name:string;run:()=>void}[]=[];
    function add(name:string,ok:boolean,run:()=>void){
      if(ok&&def.legendaryAttacks.some(w=>w.name===name&&w.cost<=state.points))options.push({name,run});
    }
    function attack(name:string,type:MonsterAttack["damageType"],feet:number,melee=false,list=[t]){
      const w=def.legendaryAttacks.find(x=>x.name===name);
      if(!w||range>feet)return;
      // Resolve the hero last so a saved reaction never loses another target.
      add(name,true,()=>{
        for(const target of [...list].sort((x,y)=>Number(x.id==="player")-Number(y.id==="player")))
          h.attack(a,target,{name,damage:w.damage,damageType:type,toHit:w.toHit,range:{type:melee?"melee":"ranged",normal:feet}});
      });
    }
    const phase=state.phase;
    const cell=free(a)[0],canSummon=!!cell&&!b.monsters.some(m=>m.summoned);
    switch(template){
      case "echo-spider-queen":
        add("Spawn Spiderling",phase>=2&&canSummon,()=>summon("spider",cell));
        attack("Web Trap","bludgeoning",30);
        attack("Poisonous Spit","poison",30);
        break;
      case "ironclad-warlord":
        if(phase>=2&&near.length>1)attack("Whirlwind Attack","slashing",5,true,near);
        add("War Cry",phase===1&&!state.warCry,()=>{state.warCry=true;});
        attack("Brutal Strike","slashing",5,true);
        break;
      case "vampire-spawn":{
        add("Charm Gaze",phase>=3&&range<=30&&sees(b,t,a),()=>{
          if(!save(t,"wis",14,"charmed"))status(t,"charmed","Charm Gaze",r);
        });
        if(phase>=2)attack("Life Drain","necrotic",5,true);
        if(range>5&&!active(a.conditions).has("restrained")&&!active(a.conditions).has("grappled")){
          const half=walkSpeed(b,a,INN_BOSSES[template].speed)/2;
          const budget=b.rules.edition==="2014"&&active(a.conditions).has("slow")?half/2:half;
          const path=approach(a.position,t.position,h.movementTerrain?.(id)??map,occupied(),budget,
            (from,to)=>crossesForce(b,from,to)||b.rules.edition==="2014"&&key(to)!==key(t.position)&&approachesFear(b,a,from,to,h.heroId));
          add("Move",!!path.cost,()=>{
            for(const cell of path.steps){
              if(!canAct()||active(a.conditions).has("restrained")||crossesForce(b,a.position,cell)||
                b.rules.edition==="2014"&&approachesFear(b,a,a.position,cell,h.heroId))break;
              shift(a,cell);
            }
          });
        }
        break;
      }
      case "storm-myrmidon":
        add("Thunderclap",phase>=3&&range<=15,()=>{
          for(const x of group(true).filter(x=>distance(a,x)<=15))
            h.damage(x,"Thunderclap","3d6+4","thunder",save(x,"con",15));
        });
        add("Gust of Wind",range<=30&&free(t).some(p=>5*hexDistance(a.position,p)>range),()=>{
          // Try to unseat the rider when the mount is the more vulnerable
          // target. This saving throw does not trigger attack redirection.
          if(t.id==="player"&&b.mount?.riding&&b.mount.hp<t.currentHp&&h.gustMount){
            const path:Actor["position"][]=[];
            const cursor={...t};
            for(let i=0;i<2;i++){
              const cell=free(cursor).find(p=>5*hexDistance(a.position,p)>distance(a,cursor));
              if(!cell)break;
              path.push(cell);
              cursor.position=cell;
            }
            h.gustMount(path);
            return;
          }
          if(save(t,"str",15))return;
          for(let i=0;i<2;i++){
            const cell=free(t).find(p=>5*hexDistance(a.position,p)>distance(a,t));
            if(!cell)break;
            shift(t,cell);log("Gust of Wind · pushed to "+key(cell));
          }
        });
        if(phase>=2)attack("Static Shock","lightning",30,false,targets.filter(x=>distance(x,t)<=10&&distance(a,x)<=30));
        break;
      case "threshold-overlord":
        if(phase>=4)attack("Consume Essence","necrotic",30);
        add("Summon Echo",phase>=3&&canSummon,()=>summon("shadow",cell));
        add("Warp Reality",phase>=3&&range<=30,()=>{
          warp(a);
          for(const x of group().filter(x=>distance(a,x)<=30))
            if(!save(x,"wis",17))status(x,"disoriented","Warp Reality",r);
        });
        attack("Eldritch Blast","force",120);
    }
    const choice=options.find(o=>o.name!==state.lastAction)??options[0];
    if(!choice)return;
    state.points-=def.legendaryAttacks.find(w=>w.name===choice.name)!.cost;
    state.lastAction=choice.name;
    log("Legendary · "+choice.name+" · "+state.points+" remaining");
    choice.run();
    if(b.pending)state.interrupt=true;
  }
  return {phases,beforeTurn,legendary,schedule};
}
