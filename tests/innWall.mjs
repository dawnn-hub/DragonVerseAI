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
