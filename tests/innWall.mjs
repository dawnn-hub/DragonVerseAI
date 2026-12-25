// node --import tsx tests/innWall.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
import {spikeTerrain,zonePath,zoneStart} from "../server/spellZones.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {coverBetween,crossesForce,spread} from "../shared/rulesEngine/cover.ts";
import {sees,observer,threatens} from "../server/battleVision.ts";
import {planEnemySpell} from "../server/enemySpells.ts";
import {dispelTargets} from "../server/dispel.ts";

const at=(q,r=0)=>({q,r});
const wall={kind:"cast",spell:"Wall of Force",tier:5,target:"ground",center:at(3)};
function setup(){
  const hero={id:"pc",name:"Ava",class:"wizard",race:"human",level:10,str:12,dex:10,con:10,int:18,wis:12,cha:10,inventory:[],
    spells:{prepared:["Wall of Force","Dispel Magic","Magic Missile","Fireball"],slotsMax:{1:4,3:3,5:2},slotsUsed:{}}};
  const enemy={id:"e",position:at(1),conditions:[],currentHp:50,temporaryHp:0};
  const f={party:[],enemies:[enemy],conditions:[],hp:50,temp:0,bonus:false,action:false};
  const b={id:"b",phase:"player",revision:0,rules:{edition:"2014"},position:at(0),levels:[10],maxHp:50,
    slots:0,movement:0,frame:f,round:1,partyResources:{},
    monsters:[{id:"e",name:"Goblin",template:"goblin",ac:12,maxHp:50}],
    initiative:{currentIndex:0,combatants:["player","e"].map((id,i)=>({id,name:id,maxHp:50,
      type:i?"enemy":"player",isActive:true,initiative:20-5*i}))}};
  const terrain=Object.fromEntries(Array.from({length:26},(_,q)=>[q+",0",5]));
  const act=c=>advanceBattle(b,terrain,hero,typeof c==="string"?{kind:c}:c,()=>1).events;
  return {b,hero,f,enemy,terrain,act};
}

test("sphere blocks physical targeting but preserves normal sight through the invisible surface",()=>{
  const {b,hero,f,enemy,act}=setup();
  act(wall);
  assert.ok(sees(b,observer(b),enemy)&&sees(b,enemy,observer(b)));
  assert.equal(threatens(b,enemy,observer(b)),false);
  assert.equal(coverBetween(b,at(0),at(1)),"total");
  assert.equal(coverBetween(b,at(0),at(6)),"total");
  assert.notEqual(coverBetween(b,at(1),at(5)),"total");
  assert.ok(!crossesForce(b,at(0,-3),at(8,-3)));
  assert.equal(planEnemySpell(b,enemy,()=>true),undefined);
  f.action=false;
  assert.throws(()=>act({kind:"cast",spell:"Magic Missile",tier:1,target:"e"}),/cover/i);
  assert.equal(hero.spells.slotsUsed[1]??0,0);
  assert.equal(f.focus.spellName,"wall of force");
  assert.equal(spread(undefined,at(0),20,b)(at(1)),false);
  assert.equal(spread(undefined,at(1),20,b)(at(0)),false);
});

test("each side keeps its own walkable cells and dismissing the sphere restores routes",()=>{
  const {b,enemy,act,terrain}=setup();
  act(wall);
  assert.equal(spikeTerrain(b,terrain)["1,0"],undefined);
  assert.equal(spikeTerrain(b,terrain,enemy.id)["1,0"],5);
  assert.equal(spikeTerrain(b,terrain,enemy.id)["6,0"],undefined);
  assert.deepEqual(zonePath(b,enemy.id,[at(0)],terrain,30),[]);
  assert.throws(()=>act({kind:"move",to:at(6)}),/Blocked/);
  assert.equal(terrain["1,0"],5);
  act("dropFocus");
  assert.ok(!b.spellZone&&!crossesForce(b,at(0),at(1)));
  assert.equal(spikeTerrain(b,terrain),terrain);
});

test("Dispel Magic neither lists nor removes a force sphere, duration expires at 100 rounds",()=>{
  const {b,f,hero,act}=setup();
  act(wall);
  f.action=false;
  assert.deepEqual(dispelTargets(b,hero),[]);
  assert.throws(()=>act({kind:"cast",spell:"Dispel Magic",tier:3,target:"active-spell-zone"}),/ongoing/);
  assert.ok(b.spellZone&&b.spellZone.rounds===100);
  const r=createResolver(()=>1);
  for(let i=1;i<=100;i++){
    b.round++;
    zoneStart(b,hero,r,"player");
    assert.equal(crossesForce(b,at(0),at(1)),i<100);
  }
  assert.ok(!b.spellZone&&!f.focus);
});

test("invalid centers or a revised-rules cast never spend a slot",()=>{
  const {b,hero,act}=setup();
  assert.throws(()=>act({...wall,center:at(25)}),/range/);
  b.rules.edition="2024";
  assert.throws(()=>act(wall));
  assert.deepEqual(hero.spells.slotsUsed,{});
});

import {enemyCounter} from "../server/counterspell.ts";
import {thunderwavePush} from "../server/areaDamage.ts";
import {offerStrike} from "../server/opportunity.ts";

test("the wall prevents shoves, grapples, melee reactions, forced transit and counterspells",()=>{
  const {b,f,enemy,act,hero,terrain}=setup();
  act(wall);
  f.action=false;
  assert.throws(()=>act({kind:"shove",mode:"push",target:"e"}),/blocks/);
  assert.throws(()=>act({kind:"grapple",target:"e"}),/blocks/);
  const r=createResolver(()=>1);
  assert.equal(offerStrike(b,hero,{...observer(b),currentHp:f.hp},enemy,[at(2)],"player",r),false);
  b.monsters[0].template="mage";
  assert.equal(enemyCounter(b,hero,"magic missile",1,r),false);
  enemy.position=at(5);
  thunderwavePush(b,terrain,new Set(["e"]),r,hero);
  assert.deepEqual(enemy.position,at(5));
});

test("Misty Step can cross the sphere into a visible open cell",()=>{
  const {b,f,act,hero}=setup();
  act(wall);
  hero.spells.prepared.push("Misty Step");
  delete f.casts;
  act({kind:"step",tier:3,to:at(2)});
  assert.deepEqual(b.position,at(2));
  assert.equal(b.spellZone.name,"wall of force");
});

import {companionCounter} from "../server/companionReactions.ts";
test("companion Counterspell does not spend a reaction or slot through the wall",()=>{
  const {b,hero,enemy,act}=setup();
  act(wall);
  const id="companion-eldric-stormweaver";
  b.frame.party.push({id,position:at(0,1),conditions:[],currentHp:30,temporaryHp:0});
  b.partyResources[id]={used:{}};
  const r=createResolver(()=>1);
  assert.equal(companionCounter(b,hero,r,enemy,"Fireball",3),false);
  assert.deepEqual(b.partyResources[id].used,{});
  assert.ok(!b.spentReactions?.includes(id));
  b.frame.party[0].position=at(2);
  assert.ok(companionCounter(b,hero,r,enemy,"Fireball",3));
});

import {command,route} from "../shared/rulesEngine/battle.ts";
import {crossesWall,forceCells} from "../shared/rulesEngine/cover.ts";

const panels=(direction,count=1)=>({shape:"panels",direction,count});
test("sphere and dome use the chosen radius and preserve the old sphere default",()=>{
  for(const shape of ["dome","sphere"]){
    const {act,b,terrain}=setup();
    act({...wall,wall:{shape,radius:5}});
    assert.equal(forceCells(wall.center,b.spellZone.wall).length,7);
    assert.equal(forceCells(wall.center).length,19);
    assert.ok(!crossesForce(b,at(0),at(1)));
    assert.ok(crossesForce(b,at(1),at(2)));
    assert.equal(spikeTerrain(b,terrain)["1,0"],5);
    assert.equal(spikeTerrain(b,terrain)["2,0"],undefined);
    assert.equal(coverBetween(b,at(1),at(5)),"total");
    assert.notEqual(coverBetween(b,at(0),at(0,2)),"total");
  }
});

test("all six straight panel directions block only crossing rays and preserve vision",()=>{
  const directions=[at(1),at(0,1),at(-1,1),at(-1),at(0,-1),at(1,-1)];
  for(const [i,d] of directions.entries()){
    const {act,b,enemy}=setup(),center=at(0);
    const normal=directions[(i+1)%6];
    const aim=panels(i,10);
    act({...wall,center,wall:aim});
    const replay=JSON.parse(JSON.stringify(b));
    assert.deepEqual(replay.spellZone.wall,aim);
    const cells=forceCells(center,aim);
    assert.equal(cells.length,20);
    for(const [j,p] of cells.entries()){
      assert.deepEqual(p,at(d.q*j+0,d.r*j+0));
      const opposite=at(p.q+normal.q,p.r+normal.r);
      assert.ok(crossesForce(replay,p,opposite));
      assert.ok(crossesWall(replay.spellZone,opposite,p));
      assert.ok(!crossesForce(replay,center,p));
    }
    const beyond=at(20*d.q,20*d.r);
    assert.ok(!crossesForce(replay,beyond,at(beyond.q+normal.q,beyond.r+normal.r)));
    enemy.position=normal;
    assert.ok(sees(b,observer(b),enemy));
    assert.equal(coverBetween(b,center,normal),"total");
    assert.equal(spread(undefined,center,5,b)(normal),false);
    assert.equal(spread(undefined,center,15,b)(normal),true);
    act("dropFocus");
    assert.ok(!crossesForce(b,center,normal));
  }
});

test("routing can go around a panel endpoint but cannot walk through the panel",()=>{
  const {act,b,terrain,enemy}=setup();
  enemy.position=at(7);
  const goal=at(0,1);
  Object.assign(terrain,{"0,1":5,"-1,0":5,"-1,1":5});
  act({...wall,center:at(0),wall:panels(0)});
  const blocked=(p,q)=>crossesForce(b,p,q);
  assert.equal(route(b.position,goal,terrain,[],5,blocked),null);
  assert.equal(route(b.position,goal,terrain,[],15,blocked).cost,15);
  b.movement=25;
  assert.throws(()=>act({kind:"move",to:goal}),/Blocked/);
  b.movement=0;
  act({kind:"move",to:goal});
  assert.deepEqual(b.position,goal);
  assert.equal(b.movement,15);
});

test("invalid panel counts, directions and radii reject before spending a slot",()=>{
  const {act,hero,b}=setup();
  for(const bad of [panels(-1),panels(6),panels(1,0),panels(1,11),panels(1,2.5),{shape:"sphere",radius:15},{shape:"dome",radius:0}]){
    assert.equal(command.safeParse({...wall,wall:bad}).success,false);
    assert.throws(()=>act({...wall,wall:bad}));
    assert.deepEqual(hero.spells.slotsUsed,{});
    assert.equal(b.frame.action,false);
  }
  assert.throws(()=>act({kind:"cast",spell:"Fireball",tier:3,target:"e",wall:panels(0)}));
});

test("Disintegrate can reach the near end of a long panel array",()=>{
  const {b,f,act,hero}=setup();
  hero.level=11;
  hero.spells.prepared.push("Disintegrate");
  hero.spells.slotsMax[6]=1;
  act({...wall,center:at(22),wall:panels(3,8)});
  f.action=false;
  f.conditions.push({id:"see_invisibility",name:"See Invisibility",source:hero.id,duration:10});
  act({kind:"cast",spell:"Disintegrate",tier:6,target:"active-spell-zone"});
  assert.equal(b.spellZone,undefined);
  assert.equal(f.focus,undefined);
  assert.equal(hero.spells.slotsUsed[6],1);
});

test("a melee monster circles the short edge before striking, and cannot attack through a sealed panel",()=>{
  for(const gap of [true,false]){
    const {act,b,terrain,enemy}=setup();
    b.monsters[0].template="zombie";
    enemy.position=at(0,1);
    terrain["0,1"]=5;
    if(gap)Object.assign(terrain,{"-1,0":5,"-1,1":5});
    act({...wall,center:at(0),wall:panels(0)});
    act("end");
    const events=act("advance");
    assert.deepEqual(enemy.position,gap?at(-1,0):at(0,1));
    assert.equal(events.some(e=>e.kind==="attack"),gap);
  }
});

import {grabProneHero} from "../server/grapple.ts";

test("a zombie cannot pin a prone hero through an intervening force panel",()=>{
  const {b,f,hero,act,enemy}=setup();
  b.monsters[0].template="zombie";
  enemy.position=at(0,1);
  f.enemies.push({...enemy,id:"e2",position:at(1)});
  f.conditions.push({id:"prone",name:"Prone",source:"fall",duration:-1});
  act({...wall,center:at(0),wall:panels(0)});
  const r=createResolver(()=>1);
  assert.equal(grabProneHero(b,hero,enemy,r),false);
  assert.deepEqual(r.events,[]);
  act("dropFocus");
  assert.ok(grabProneHero(b,hero,enemy,r));
});

import {innParty} from "../shared/innParty.ts";
import {layTargets} from "../shared/rulesEngine/layOnHands.ts";

test("touch healing and both directions of first aid respect the wall despite clear sight",()=>{
  for(const blocked of [true,false]){
    const {b,f,hero,act}=setup();
    const add=(cls,position,currentHp)=>{
      const ally=innParty(10).find(a=>a.class===cls),id="companion-"+ally.id;
      const state={id,position,currentHp,conditions:[],temporaryHp:0};
      f.party.push(state);
      b.initiative.combatants.push({id,type:"companion",name:ally.name,maxHp:ally.maxHp,isActive:true,initiative:4});
      b.partyResources[id]={used:{}};
      return state;
    };
    const helper=add("Fighter",at(-1,1),30),injured=add("Cleric",at(0,1),0);
    act({...wall,center:at(0),wall:panels(0)});
    if(!blocked)act("dropFocus");
    f.action=false;
    assert.ok(sees(b,observer(b),injured));
    assert.equal(layTargets(hero,b,5).some(a=>a.id===injured.id),!blocked);
    const aid=()=>act({kind:"stabilize",target:injured.id});
    if(blocked)assert.throws(aid,/dying companion/);
    else aid();
    assert.equal(f.action,!blocked);
    helper.position=at(0);
    b.position=at(-1);
    b.phase="others";
    b.initiative.currentIndex=2;
    const actions=act("advance");
    assert.equal(actions.some(e=>e.name?.includes("Medicine")),!blocked);
  }
});
