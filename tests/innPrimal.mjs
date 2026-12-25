// node --import tsx tests/innPrimal.mjs
import assert from "node:assert/strict";
import {runFeature,featureOptions} from "../server/innFeatures.ts";
import {primalAllowed,primalAfterStrike,primalEndTurn,wildAC,wildDamage,wildSave,primalCleanup} from "../server/primalFeatures.ts";
import {createResolver,tick} from "../shared/rulesEngine/resolution.ts";

const hero=(cls,level)=>({name:"Mara",id:"hero",level,class:cls,race:"elf",str:10,dex:18,con:10,int:12,wis:16,cha:10,inventory:[]});
function battle(){
  return {phase:"player",position:{q:0,r:0},round:1,slots:0,rules:{edition:"2014"},maxHp:50,speed:30,
    monsters:["a","b"].map(id=>({id,template:"goblin",name:"Goblin",ac:13,maxHp:40})),
    frame:{action:false,bonus:false,hp:19,temp:4,party:[],conditions:[],enemies:["a","b"].map((id,i)=>({
      id,position:{q:1,r:-i},currentHp:40,temporaryHp:0,conditions:[]}))}};
}
const roller=faces=>createResolver(()=>faces.shift());
function use(h,b,action,...faces){
  const id="primal:"+action;
  const r=roller(faces);
  primalAllowed(b,h,{kind:"feature",id});
  runFeature(h,b,id,r);
  assert.deepEqual(faces,[]);
  return r.events;
}
{
  const h=hero("monk",6),b=battle();
  assert.throws(()=>use(h,b,"flurry:a"),/unavailable/);
  b.frame.action=true;b.slots=2;
  use(h,b,"flurry:a",15,4);
  assert.equal(b.frame.enemies[0].currentHp,32);
  assert.equal(b.frame.bonus,true);
  assert.equal(b.resources.ki,1);
  assert.equal(b.stunTarget,"a");
  const resumed=JSON.parse(JSON.stringify(b));
  use(h,resumed,"stun",1);
  assert.equal(resumed.resources.ki,2);
  assert.throws(()=>use(h,resumed,"stun"),/unavailable/);
  use(h,resumed,"flurry:b",20,5,6);
  assert.equal(resumed.frame.enemies[1].currentHp,25);
  assert.equal(resumed.resources.ki,2);
  assert.throws(()=>use(h,resumed,"flurry:b"),/Bonus action spent/);
  primalEndTurn(resumed);
  const target=resumed.frame.enemies[0];
  assert.equal(target.conditions[0].id,"stunned");
  target.conditions=tick(target.conditions);
  primalEndTurn(resumed);
  assert.equal(target.conditions.length,0);
  primalAfterStrike(resumed,h,"a",false);
  assert.equal(resumed.stunTarget,undefined);
  primalAfterStrike(resumed,h,"a",true);
  assert.equal(resumed.stunTarget,"a");
  primalAllowed(resumed,h,{kind:"move"});
  assert.equal(resumed.stunTarget,undefined);
  h.inventory=[{name:"Shortbow",equipped:true,type:"weapon"}];
  primalAfterStrike(resumed,h,"a",true);
  assert.equal(resumed.stunTarget,undefined);
}
{
  const h=hero("druid",2),b=battle();
  assert.throws(()=>use(h,b,"dire_wolf"),/unavailable/);
  use(h,b,"wolf");
  assert.equal(b.frame.hp,11);
  assert.equal(b.frame.temp,4);
  assert.equal(b.speed,40);
  assert.equal(wildAC(b),13);
  assert.equal(wildSave(b,"con"),1);
  assert.equal(b.resources.features.wildShape,1);
  assert.throws(()=>primalAllowed(b,h,{kind:"strike"}),/Revert/);
  assert.throws(()=>primalAllowed(b,h,{kind:"cast"}),/Revert/);
  b.frame.action=false;
  use(h,b,"bite:a",15,4,3,1);
  assert.equal(b.frame.enemies[0].currentHp,31);
  assert.equal(b.frame.enemies[0].conditions[0].id,"prone");
  const resumed=JSON.parse(JSON.stringify(b));
  const loss=wildDamage(resumed,14,roller([]));
  assert.equal(loss,3);
  assert.equal(resumed.frame.hp,19);
  assert.equal(resumed.maxHp,50);
  assert.equal(resumed.speed,30);
  assert.equal(resumed.wild,undefined);
  use(h,b,"revert");
  assert.equal(b.frame.hp,19);
  b.frame.action=false;
  use(h,b,"wolf");
  primalCleanup(b,[]);
  b.frame.action=false;
  assert.throws(()=>use(h,b,"wolf"),/Rest/);
}
{
  const h={...hero("druid",2),subclass:"moon"},b=battle();
  use(h,b,"dire_wolf");
  assert.equal(b.frame.bonus,true);
  assert.equal(b.frame.action,false);
  assert.equal(b.frame.hp,37);
  assert.equal(wildDamage(b,37,roller([])),0);
  assert.equal(b.frame.hp,19);
  assert.ok(featureOptions(hero("druid",18),b).some(o=>o.id==="primal:timeless"&&o.reason));
}
console.log("Flurry follow-ups, Stunning Strike, Wild Shape, Bite, Moon forms and HP carryover passed");

import {ageClock,hourMs} from "../shared/expedition.ts";
import {advanceBattle} from "../server/battleEngine.ts";
import {command} from "../shared/rulesEngine/battle.ts";
const prior=ageClock({},17,100*hourMs,8);
const timed=ageClock(prior,18,109*hourMs,1);
assert.equal(prior.biologicalHours,8);
assert.equal(timed.biologicalHours,9);
assert.equal(ageClock(timed,18,107*hourMs).biologicalHours,9);
assert.equal(ageClock(timed,18,109*hourMs).biologicalHours,9);

function combat(){
  const b=battle();
  b.frame.enemies.pop();b.monsters.pop();
  return {...b,id:"fight",revision:0,levels:[6],movement:0,partyResources:{},
    initiative:{currentIndex:0,combatants:[
      {id:"player",type:"player",name:"Mara",initiative:20,isActive:true},
      {id:"a",type:"enemy",name:"Goblin",initiative:10,isActive:true}]}};
}
function run(h,b,c,...faces){
  const receipt=advanceBattle(b,{"0,0":5,"1,0":5},h,command.parse(c),()=>faces.shift());
  assert.deepEqual(faces,[]);
  return receipt;
}
{
  const h=hero("monk",6),b=combat();
  run(h,b,{kind:"strike",target:"a"},15,3);
  assert.ok(b.features.some(o=>o.id==="primal:stun"));
  run(h,b,{kind:"feature",id:"primal:stun"},1);
  run(h,b,{kind:"strike",target:"a"},1,2);
  run(h,b,{kind:"feature",id:"primal:flurry:a"},5,14,2);
  run(h,b,{kind:"feature",id:"primal:flurry:a"},1,2);
  assert.equal(b.resources.ki,2);
  run(h,b,{kind:"end"});
  run(h,b,{kind:"advance"});
  assert.equal(b.phase,"player");
  assert.equal(b.frame.enemies[0].conditions[0].id,"stunned");
  run(h,b,{kind:"end"});
  assert.equal(b.frame.enemies[0].conditions.length,0);
}
{
  const h=hero("druid",6),b=combat();
  run(h,b,{kind:"feature",id:"primal:wolf"});
  const snapshot=structuredClone(b);
  assert.throws(()=>run(h,b,{kind:"strike",target:"a"}),/Revert/);
  assert.deepEqual(b,snapshot);
  run(h,b,{kind:"leave"});
  assert.equal(b.frame.hp,19);
  assert.equal(b.wild,undefined);
}
console.log("Inn command validation, stun expiry, transformation rollback and biological clock passed");
{
  const h=hero("druid",6),b=combat();
  b.frame.temp=2;
  run(h,b,{kind:"feature",id:"primal:wolf"});
  run(h,b,{kind:"end"});
  run(h,b,{kind:"advance"},20,6,6);
  assert.equal(b.frame.temp,0);
  assert.equal(b.wild,undefined);
  assert.equal(b.frame.hp,18);
  assert.equal(b.maxHp,50);
  assert.equal(b.resources.features.wildShape,1);
}
console.log("Incoming critical hit consumed temporary HP, wolf HP and original HP in order");
{
  const h={...hero("druid",18),subclass:"moon",inventory:[{name:"Ring of Protection",equipped:true,saveBonus:1}]};
  const b=combat();
  run(h,b,{kind:"ready"});
  run(h,b,{kind:"feature",id:"primal:wolf"});
  assert.equal(b.ready,undefined);
  assert.equal(wildSave(b,"con"),1);
  for(const spell of ["Shield","Fireball","Magic Missile","Stoneskin","Hold Person"]){
    assert.throws(()=>primalAllowed(b,h,{kind:"cast",spell}),/Revert/);
  }
  assert.throws(()=>primalAllowed(b,h,{kind:"react",choice:"shield"}),/Revert/);
  assert.doesNotThrow(()=>primalAllowed(b,h,{kind:"cast",spell:"Cure Wounds"}));
  assert.doesNotThrow(()=>primalAllowed(b,{...h,level:20},{kind:"cast",spell:"Hold Person"}));
  b.frame.action=false;b.frame.bonus=false;
  run(h,b,{kind:"ready"});
  assert.equal(b.ready.weapon,"Bite");
  run(h,b,{kind:"feature",id:"primal:revert"});
  assert.equal(b.ready,undefined);
}
{
  const h=hero("monk",6),b=combat();
  h.inventory=[{name:"Greatsword",type:"weapon",equipped:true,damage:"2d6"}];
  b.frame.action=true;b.slots=2;
  run(h,b,{kind:"feature",id:"primal:flurry:a"},16);
  assert.equal(b.frame.enemies[0].currentHp,39);
  assert.equal(b.stunTarget,"a");
  run(h,b,{kind:"feature",id:"primal:flurry:a"},1);
  assert.equal(b.stunTarget,undefined);
  assert.throws(()=>run(h,b,{kind:"feature",id:"primal:stun"}),/unavailable/);
}
console.log("Wild Shape equipment, readied attacks, Beast Spells and missed Flurry follow-ups passed");
{
  const h=hero("monk",6),b=combat();
  h.inventory=[{name:"Plate",type:"armor",equipped:true}];
  b.frame.action=true;b.slots=2;
  run(h,b,{kind:"feature",id:"primal:flurry:a"},19,1);
  assert.equal(b.frame.enemies[0].currentHp,40);
  h.proficiencies={armor:["Heavy armor"]};
  run(h,b,{kind:"feature",id:"primal:flurry:a"},17);
  assert.equal(b.frame.enemies[0].currentHp,39);
}
console.log("Flurry uses armor training and loses Martial Arts while armored");

{
  const h=hero("druid",8),b=battle();
  b.drain={player:7};
  b.maxHp=43;
  use(h,b,"wolf");
  assert.equal(b.maxHp,4);
  assert.equal(b.frame.hp,4);
  use(h,b,"revert");
  assert.equal(b.maxHp,43);
  assert.equal(b.frame.hp,19);
  const next=battle();
  next.drain={player:11};
  next.maxHp=39;
  assert.throws(()=>use(h,next,"wolf"),/Life Drain/);
  assert.equal(next.resources,undefined);
  use(h,next,"dire_wolf");
  assert.equal(next.frame.hp,26);
  assert.equal(next.maxHp,26);
}
