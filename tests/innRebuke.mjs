// node --import tsx tests/innRebuke.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
const map={"0,0":5,"1,0":5,"2,0":5,"3,0":5,"0,1":5,"1,1":5};
const hero={id:"pc",name:"Hero",race:"human",level:8,class:"fighter",str:14,dex:12,con:12,int:10,wis:10,cha:10};
const status=(id,source="pc")=>({id,name:id,source,duration:5});
const act=(b,kind,face=1,pc=hero)=>advanceBattle(b,map,pc,typeof kind==="string"?{kind}:kind,n=>Math.min(n,face)).events;
function fixture(template="mage"){
  const def={name:"Goblin",ac:12,maxHp:40,resistances:[],immunities:[],vulnerabilities:[]};
  const enemy={id:"e",position:{q:1,r:0},conditions:[],currentHp:def.maxHp,temporaryHp:0};
  return {id:"battle",revision:0,round:1,phase:"player",rules:{edition:"2014",autoDodge:false,flanking:false},
    levels:[8],position:{q:0,r:0},movement:0,slots:0,maxHp:150,monsters:[{id:"e",template,...def}],
    frame:{hp:150,temp:0,action:false,bonus:false,conditions:[],party:[],enemies:[enemy]},partyResources:{},
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player",name:hero.name,initiative:22,isActive:true},
      {id:"e",type:"enemy",name:def.name,initiative:10,isActive:true}]}};
}
function setup(){
  const b=fixture("goblin"),pc={...hero,class:"warlock",level:3,cha:18,inventory:[],
    spells:{known:["Hellish Rebuke"],slotsMax:{2:2},slotsUsed:{}}};
  b.phase="others";b.initiative.currentIndex=1;
  return {b,pc};
}
test("Hellish Rebuke is offered after damage, survives reload and consumes only its slot",()=>{
  const {b,pc}=setup();
  act(b,"advance",14,pc);
  const hp=b.frame.hp;
  assert.ok(hp<150);
  assert.deepEqual(b.pending?.rebuke,[2]);
  const saved=JSON.parse(JSON.stringify(b));
  assert.throws(()=>act(saved,{kind:"react",choice:"rebuke",tier:3},2,pc));
  act(saved,{kind:"react",choice:"rebuke",tier:2},2,pc);
  assert.equal(saved.frame.hp,hp);
  assert.equal(saved.frame.enemies[0].currentHp,34);
  assert.equal(pc.spells.slotsUsed[2],1);
  assert.throws(()=>act(saved,{kind:"react",choice:"rebuke",tier:2},2,pc));
});
test("passing after damage never repeats it or debits a slot",()=>{
  const {b,pc}=setup();
  act(b,"advance",14,pc);
  assert.ok(b.pending?.rebuke);
  const hp=b.frame.hp;
  act(b,{kind:"react",choice:"pass"},1,pc);
  assert.equal(b.frame.hp,hp);
  assert.deepEqual(pc.spells.slotsUsed,{});
});
test("a blinded or silenced caster cannot retaliate",()=>{
  for(const id of ["blinded","silenced"]){
    const {b,pc}=setup();b.frame.conditions=[status(id)];
    act(b,"advance",14,pc);
    assert.ok(b.frame.hp<150);
    assert.equal(b.pending,undefined);
  }
});
test("declining a pre-damage defense can open one post-damage response",()=>{
  const {b,pc}=setup();
  b.phase="reaction";
  b.pending={attackerId:"e",attacker:"Goblin",attack:"Scimitar",ac:10,total:12,critical:false,
    shield:2,dodge:false,dice:"1d6+2",damageType:"slashing"};
  act(b,{kind:"react",choice:"pass"},3,pc);
  assert.equal(b.frame.hp,145);
  assert.equal(b.phase,"reaction");
  assert.deepEqual(b.pending.rebuke,[2]);
  assert.throws(()=>act(b,{kind:"react",choice:"shield"},3,pc),/already resolved/);
  act(b,{kind:"react",choice:"rebuke",tier:2},3,pc);
  assert.equal(b.frame.hp,145);
  assert.equal(b.frame.enemies[0].currentHp,31);
});

import {recoverAbilities} from "../shared/rulesEngine/abilities.ts";
import {command} from "../shared/rulesEngine/battle.ts";
test("Infernal Legacy starts at character level three and returns only on a long rest",()=>{
  const pc={...hero,race:"Tiefling",level:3,inventory:[],cha:16};
  const b=setup().b;
  act(b,"advance",14,pc);
  assert.equal(b.pending?.innateRebuke,true);
  assert.deepEqual(b.pending.rebuke,[]);
  const choice=command.parse({kind:"react",choice:"rebuke",tier:2,innate:true});
  assert.throws(()=>act(b,{...choice,innate:false},2,pc),/unavailable/);
  assert.throws(()=>act(b,{...choice,tier:3},2,pc),/unavailable/);
  act(b,choice,2,pc);
  assert.equal(b.frame.enemies[0].currentHp,34);
  assert.equal(b.resources.features.infernalLegacy,1);
  assert.equal(pc.spells,undefined);
  for(const [level,long,expected] of [[3,false,false],[2,true,false],[3,true,true]]){
    const next=setup().b;
    next.resources=recoverAbilities(b.resources,long,"2014");
    act(next,"advance",14,{...pc,level});
    assert.equal(!!next.pending?.innateRebuke,expected);
  }
});
test("a tiefling with class slots may choose which resource powers the reaction",()=>{
  const {b,pc}=setup();
  pc.race="tiefling";
  act(b,"advance",14,pc);
  assert.equal(b.pending.innateRebuke,true);
  assert.deepEqual(b.pending.rebuke,[2]);
  act(b,{kind:"react",choice:"rebuke",tier:2},2,pc);
  assert.equal(pc.spells.slotsUsed[2],1);
  assert.ok(!b.resources?.features?.infernalLegacy);
});
test("passing Shield against Magic Missile gives one prompt after the complete volley",()=>{
  const {b,pc}=setup();
  b.monsters[0].template="mage";
  pc.spells.known.push("Shield");
  act(b,"advance",2,pc);
  assert.equal(b.counter?.spell,"Magic Missile");
  act(b,{kind:"counter",tier:null},2,pc);
  assert.equal(b.frame.hp,141);
  assert.equal(b.phase,"reaction");
  assert.equal(b.initiative.currentIndex,1);
  assert.deepEqual(b.pending?.rebuke,[2]);
  const save=structuredClone(b);
  act(save,{kind:"react",choice:"pass"},2,pc);
  assert.equal(save.frame.hp,141);
  assert.equal(save.phase,"player");
  assert.equal(save.pending,undefined);
  const events=act(b,{kind:"react",choice:"rebuke",tier:2},2,pc);
  assert.ok(events.some(e=>e.message?.includes("interrupted")));
  assert.equal(pc.spells.slotsUsed[2],1);
  assert.equal(b.frame.hp,141);
  assert.equal(b.frame.enemies[0].currentHp,40);
});
