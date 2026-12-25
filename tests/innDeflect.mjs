import test from "node:test";
import assert from "node:assert/strict";
import {advanceBattle} from "../server/battleEngine.ts";
import {command} from "../shared/rulesEngine/battle.ts";

function setup(q=4,template="goblin"){
  const pc={id:"p",name:"Mina",class:"monk",race:"human",level:3,str:10,dex:16,con:10,int:10,wis:10,cha:10,inventory:[]};
  const b={id:"battle",revision:0,round:1,phase:"others",rules:{edition:"2014",autoDodge:true,flanking:false},
    levels:[3],position:{q:0,r:0},movement:0,slots:0,maxHp:40,
    monsters:[{id:"e",template,name:"Enemy",ac:12,maxHp:40,resistances:[],immunities:[],vulnerabilities:[]}],
    frame:{hp:40,temp:0,action:false,bonus:false,conditions:[],party:[],enemies:[
      {id:"e",position:{q,r:0},currentHp:40,temporaryHp:0,conditions:[]}]},partyResources:{},
    initiative:{currentIndex:1,combatants:[{id:"player",type:"player",name:pc.name,initiative:18,isActive:true},
      {id:"e",type:"enemy",name:"Enemy",initiative:5,isActive:true}]}};
  const map=Object.fromEntries(Array.from({length:q+1},(_,i)=>[i+",0",5]));
  const run=(choice,die=n=>Math.min(15,n))=>advanceBattle(b,map,pc,command.parse(choice==="advance"?{kind:choice}:{kind:"react",choice}),die).events;
  return {b,pc,run};
}
test("Deflect Missiles persists a critical, then reduces damage before resistance, temporary HP and concentration",()=>{
  const {b,pc,run}=setup();
  pc.inventory=[{id:"ring",name:"Ring",equipped:true,damageResistances:["piercing"]}];
  b.frame.focus={spellName:"shield of faith",spellLevel:1,roundsCast:0};
  b.frame.conditions.push({id:"shield_of_faith",name:"Shield of Faith",duration:10,source:pc.id});
  b.frame.temp=2;
  run("advance",()=>20);
  assert.equal(b.pending.deflect,true);
  assert.equal(b.pending.critical,true);
  assert.equal(b.frame.hp,40);
  Object.assign(b,JSON.parse(JSON.stringify(b)));
  const rolls=[],faces=[6,6,1,15];
  const events=run("return",n=>{rolls.push(n);return faces.shift()});
  assert.deepEqual(rolls,[6,6,10,20]);
  assert.ok(events.some(e=>e.kind==="reaction"&&e.message.includes("14 → 7")));
  assert.equal(b.frame.temp,0);
  assert.equal(b.frame.hp,39);
  assert.equal(b.resources?.ki??0,0);
  assert.equal(b.frame.enemies[0].currentHp,40);
  assert.equal(b.frame.focus.spellName,"shield of faith");
  assert.throws(()=>run("return"),/No reaction/);
});
test("A caught arrow returns with monk proficiency and Martial Arts die for a single ki",()=>{
  const {b,pc,run}=setup();
  pc.level=11;
  run("advance");
  assert.equal(b.pending.returnMissile,true);
  const rolls=[],faces=[4,1,12,8];
  const events=run("return",n=>{rolls.push(n);return faces.shift()});
  assert.deepEqual(rolls,[6,10,20,8]);
  assert.equal(events.find(e=>e.kind==="roll"&&e.sides===20).bonus,7);
  assert.equal(b.frame.enemies[0].currentHp,29);
  assert.equal(b.frame.hp,40);
  assert.equal(b.resources.ki,1);
  assert.equal(b.pending,undefined);
});
test("Deflecting is free with occupied hands, exhausted ki, an oversized weapon or a distant shooter",()=>{
  for(const reason of ["hands","ki","ogre","distance"]){
    const {b,pc,run}=setup(reason==="distance"?13:4,reason==="ogre"?"ogre":"goblin");
    if(reason==="hands")pc.inventory=[{name:"Dagger",type:"weapon",equipped:true},{name:"Shield",type:"shield",equipped:true}];
    if(reason==="ki")b.resources={ki:3,rages:0,lay:0,wind:false};
    run("advance");
    assert.equal(b.pending.deflect,true,reason);
    assert.equal(b.pending.returnMissile,false,reason);
    assert.throws(()=>run("return"),/choice unavailable/);
    run("deflect",()=>1);
    assert.equal(b.frame.hp,40);
    assert.equal(b.resources?.ki??0,reason==="ki"?3:0);
  }
});
test("A long return has disadvantage and costs ki on a miss",()=>{
  const {b,run}=setup(12);
  run("advance");
  const faces=[5,8,20,1];
  const events=run("return",()=>faces.shift());
  assert.ok(events.some(e=>e.kind==="roll"&&e.name.includes("long range")&&e.kept===1));
  assert.equal(b.resources.ki,1);
  assert.equal(b.frame.enemies[0].currentHp,40);
});
test("A melee hit, preview edition, spent reaction or insufficient monk levels cannot trigger Deflect Missiles",()=>{
  for(const reason of ["melee","preview","spent","level"]){
    const {b,pc,run}=setup(reason==="melee"?1:4);
    if(reason==="preview")b.rules.edition="2024";
    if(reason==="spent")b.reacted=true;
    if(reason==="level")pc.classFeatures={classLevels:{monk:2,fighter:1}};
    run("advance");
    assert.equal(b.pending,undefined,reason);
    assert.ok(b.frame.hp<40);
  }
});
test("A rogue monk chooses between Uncanny Dodge and Deflect Missiles even with auto-dodge enabled",()=>{
  const {b,pc,run}=setup();
  pc.level=8;pc.classFeatures={classLevels:{monk:3,rogue:5}};
  run("advance");
  assert.ok(b.pending.deflect&&b.pending.dodge);
  run("dodge");
  assert.equal(b.frame.hp,36);
  assert.equal(b.resources?.ki??0,0);
});
test("A returned dagger can stop the rest of a bandit captain's volley without another attack roll",()=>{
  const {b,run}=setup(3,"bandit_captain");
  b.frame.enemies[0].currentHp=1;
  run("advance");
  assert.deepEqual(b.sequence.weapons,["Dagger"]);
  const faces=[4,4,10,1];
  run("return",()=>faces.shift());
  assert.equal(b.frame.hp,40);
  assert.equal(b.frame.enemies[0].currentHp,0);
  assert.equal(b.resources.ki,1);
  assert.equal(b.phase,"won");
});
