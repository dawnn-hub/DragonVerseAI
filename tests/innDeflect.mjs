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
  const run=(choice,die=n=>Math.min(15,n))=>advanceBattle(b,map,pc,
    command.parse(typeof choice==="string"?(choice==="advance"?{kind:choice}:{kind:"react",choice}):choice),die).events;
  return {b,pc,map,run};
}

function enemy(b,id,position,currentHp=40,conditions=[]){
  b.monsters.push({id,template:"goblin",name:id,ac:12,maxHp:40,resistances:[],immunities:[],vulnerabilities:[]});
  const actor={id,position,currentHp,temporaryHp:0,conditions};
  b.frame.enemies.push(actor);
  b.initiative.combatants.push({id,type:"enemy",name:id,initiative:1,isActive:currentHp>0});
  return actor;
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
test("an alternate target remains available when the shooter is beyond return range",()=>{
  const {b,run}=setup(13);
  enemy(b,"Alternate",{q:0,r:3});
  run("advance");
  assert.deepEqual(b.pending.returnTargets,[{id:"Alternate",name:"Alternate",feet:15,position:{q:0,r:3}}]);
  assert.equal(b.pending.returnMissile,true);
  Object.assign(b,JSON.parse(JSON.stringify(b)));
  assert.throws(()=>run("return"),/choice unavailable/);
  const faces=[4,1,16,4];
  const trace=run({kind:"react",choice:"return",target:"Alternate"},()=>faces.shift());
  assert.ok(trace.some(event=>event.message?.includes("missile → Alternate")));
  assert.equal(b.frame.enemies[1].currentHp,33);
  assert.equal(b.frame.enemies[0].currentHp,40);
  assert.equal(b.resources.ki,1);
  assert.equal(b.pending,undefined);
});

test("return options exclude dead, hidden, charmed and blocked targets, and stale selections do not roll",()=>{
  const {b,run}=setup();
  b.sight={q:0,r:-4,rows:[".....",".....","#....",".....",".....",".....","....."]};
  enemy(b,"Behind cover",{q:0,r:-4});
  enemy(b,"Hidden",{q:0,r:2},40,[{id:"invisible",name:"Invisible",duration:10}]);
  enemy(b,"Dead",{q:1,r:1},0);
  enemy(b,"Charmer",{q:2,r:-1});
  const alternate=enemy(b,"Alternate",{q:2,r:1});
  b.frame.conditions.push({id:"charmed",name:"Charmed",source:"Charmer",duration:10});
  run("advance");
  assert.deepEqual(b.pending.returnTargets.map(t=>t.id),["e","Alternate"]);
  alternate.position={q:0,r:-4};
  const noDice=()=>assert.fail("Invalid selection cannot roll");
  for(const target of ["Behind cover","Hidden","Dead","Charmer","Alternate","player","missing"])
    assert.throws(()=>run({kind:"react",choice:"return",target},noDice),/choice unavailable/);
  assert.throws(()=>run({kind:"react",choice:"pass",target:"e"},noDice),/Unexpected reaction target/);
  assert.equal(b.resources?.ki??0,0);
  assert.ok(b.pending.returnMissile);
  run("deflect",()=>1);
  assert.equal(b.resources?.ki??0,0);
});

test("a pre-upgrade return receipt can still designate the original shooter",()=>{
  const {b,run}=setup();
  enemy(b,"Alternate",{q:2,r:1});
  run("advance");
  delete b.pending.returnTargets;
  assert.throws(()=>run({kind:"react",choice:"return",target:"Alternate"}),/choice unavailable/);
  const faces=[4,1,16,4];
  run("return",()=>faces.shift());
  assert.equal(b.frame.enemies[0].currentHp,33);
  assert.equal(b.frame.enemies[1].currentHp,40);
  assert.equal(b.resources.ki,1);
});
test("A melee hit, preview edition, spent reaction or insufficient monk levels cannot trigger Deflect Missiles",()=>{
  for(const reason of ["melee","preview","spent","level","non-monk"]){
    const {b,pc,run}=setup(reason==="melee"?1:4);
    if(reason==="preview")b.rules.edition="2024";
    if(reason==="spent")b.reacted=true;
    if(reason==="level")pc.classFeatures={classLevels:{monk:2,fighter:1}};
    if(reason==="non-monk")pc.class="fighter";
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

test("the monk picks a target only after reduction, and a reloaded catch spends ki once",()=>{
  const {b,run}=setup(13);
  const alternate=enemy(b,"Alternate",{q:0,r:3});
  run("advance");
  const turn=b.initiative.currentIndex;
  const damageDice=[],faces=[4,1];
  run("deflect",n=>{damageDice.push(n);return faces.shift()});
  assert.deepEqual(damageDice,[6,10]);
  assert.equal(b.phase,"reaction");
  assert.equal(b.initiative.currentIndex,turn);
  assert.equal(b.frame.hp,40);
  assert.equal(b.reacted,true);
  assert.equal(b.resources?.ki??0,0);
  assert.equal(b.pending.caughtMissile,true);
  assert.deepEqual(b.pending.returnTargets,[{id:"Alternate",name:"Alternate",feet:15,position:{q:0,r:3}}]);

  Object.assign(b,JSON.parse(JSON.stringify(b)));
  const noDice=()=>assert.fail("Invalid choice cannot roll");
  const saved=structuredClone(b);
  assert.throws(()=>run("deflect",noDice),/Choose a return target/);
  assert.throws(()=>run({kind:"react",choice:"return",target:"e"},noDice),/choice unavailable/);
  assert.deepEqual(b,saved);
  const attackDice=[],returned=[16,4];
  run({kind:"react",choice:"return",target:"Alternate"},n=>{attackDice.push(n);return returned.shift()});
  assert.deepEqual(attackDice,[20,6]);
  assert.equal(b.frame.enemies.find(e=>e.id===alternate.id).currentHp,33);
  assert.equal(b.resources.ki,1);
  assert.equal(b.pending,undefined);
  assert.throws(()=>run("return",noDice),/No reaction/);
});

test("declining a catch resumes the remaining ranged attack with the reaction still spent",()=>{
  const {b,run}=setup(3,"bandit_captain");
  run("advance");
  assert.deepEqual(b.sequence.weapons,["Dagger"]);
  run("deflect",()=>1);
  assert.equal(b.pending?.caughtMissile,true);
  assert.deepEqual(b.sequence.weapons,["Dagger"]);
  const trace=run("pass",n=>Math.min(n,18));
  assert.ok(trace.some(e=>e.kind==="effect"&&e.message==="Caught missile not returned"));
  assert.ok(trace.some(e=>e.kind==="roll"&&e.sides===20&&e.name.includes("Dagger")));
  assert.ok(b.frame.hp<40);
  assert.equal(b.pending,undefined);
  assert.equal(b.sequence,undefined);
  assert.equal(b.resources?.ki??0,0);
});

test("receiving damage leaves no return prompt, and an exhausted monk cannot spend stale ki",()=>{
  const first=setup();
  first.run("advance",()=>20);
  const faces=[6,6,1];
  first.run("deflect",()=>faces.shift());
  assert.equal(first.b.pending,undefined);
  assert.ok(first.b.frame.hp<40);
  assert.equal(first.b.resources?.ki??0,0);

  const second=setup();
  second.run("advance");
  second.run("deflect",()=>1);
  assert.equal(second.b.pending?.caughtMissile,true);
  second.b.resources={ki:3,wind:false,lay:0,rages:0};
  const saved=structuredClone(second.b);
  assert.throws(()=>second.run("return",()=>assert.fail("Stale ki cannot roll")),/choice unavailable/);
  assert.deepEqual(second.b,saved);
  second.run("pass",()=>assert.fail("No attacks remain"));
  assert.equal(second.b.pending,undefined);
  assert.equal(second.b.resources.ki,3);
});

test("one Deflect reduction is shared across damage types and a catch requires every packet to reach zero",()=>{
  for(const [reduction,hp,caught] of [[4,35,false],[10,40,true]]){
    const {b,run}=setup();
    run("advance");
    b.pending.parts=[{name:"Arrow",dice:"1d8",type:"piercing"},{name:"Fire",dice:"1d8",type:"fire"}];
    const faces=[8,7,reduction],rolls=[];
    const events=run("deflect",n=>{rolls.push(n);return faces.shift()});
    assert.deepEqual(rolls,[8,8,10]);
    assert.equal(b.frame.hp,hp);
    assert.equal(!!b.pending?.caughtMissile,caught);
    assert.equal(b.resources?.ki??0,0);
    assert.ok(events.some(e=>e.kind==="reaction"&&e.message==="Deflect Missiles · 15 → "+(40-hp)+" damage"));
  }
});
