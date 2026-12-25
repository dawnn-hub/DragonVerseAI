// node --import tsx tests/innInterrupts.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
import {INN_BOSSES} from "../shared/innBosses.ts";
import {innParty} from "../shared/innParty.ts";
const map={"0,0":5,"1,0":5,"2,0":5,"3,0":5,"0,1":5,"1,1":5};
const hero={id:"pc",name:"Hero",race:"human",level:8,class:"fighter",str:14,dex:12,con:12,int:10,wis:10,cha:10};
const status=(id,source="pc")=>({id,name:id,source,duration:5});
const focus=spellName=>({spellName,spellLevel:2,roundsCast:0});
const act=(b,kind,face=1,pc=hero)=>advanceBattle(b,map,pc,typeof kind==="string"?{kind}:kind,n=>Math.min(n,face)).events;
function fixture(template="goblin"){
  const def=INN_BOSSES[template]??{name:"Goblin",ac:12,maxHp:50,resistances:[],immunities:[],vulnerabilities:[]};
  const enemy={id:"e",position:{q:1,r:0},conditions:[],currentHp:def.maxHp,temporaryHp:0};
  return {id:"battle",revision:0,round:1,phase:"player",rules:{edition:"2014",autoDodge:false,flanking:false},
    levels:[8],position:{q:0,r:0},movement:0,slots:0,maxHp:150,monsters:[{id:"e",template,...def}],
    frame:{hp:150,temp:0,action:false,bonus:false,conditions:[],party:[],enemies:[enemy]},partyResources:{},
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player",name:hero.name,initiative:22,isActive:true},
      {id:"e",type:"enemy",name:def.name,initiative:10,isActive:true}]}};
}
function companion(b){
  const npc=innParty(8).find(c=>c.class.toLowerCase()==="fighter"),id="companion-"+npc.id;
  const actor={id,position:{q:0,r:1},conditions:[],temporaryHp:0,currentHp:npc.maxHp};
  b.frame.party.push(actor);
  b.partyResources[id]={used:{}};
  b.initiative.combatants.splice(1,0,{id,type:"companion",initiative:21,isActive:true,name:npc.name});
  return actor;
}
test("War Cry never buffs the player's companions, and expires before the Warlord acts",()=>{
  const b=fixture("ironclad-warlord");
  companion(b);
  act(b,"end");
  assert.ok(b.boss.warCry);
  const attacks=act(b,"advance").filter(e=>e.name?.includes("Warhammer"));
  assert.ok(attacks.length);
  assert.ok(attacks.every(e=>!e.name.includes("War Cry")));
  assert.ok(!b.boss.warCry);
});
test("ordinary invisibility reveals an attacking companion after the first attack, even on a miss",()=>{
  const b=fixture(),ally=companion(b);
  ally.conditions.push(status("invisibility"));
  b.frame.focus=focus("invisibility");
  act(b,"end");
  const attacks=act(b,"advance").filter(e=>e.sides===20);
  assert.deepEqual(attacks.map(e=>e.faces.length),[2,1]);
  assert.equal(b.frame.focus,undefined);
});
test("readied attack consumes invisibility before the enemy can force concentration checks",()=>{
  const b=fixture("zombie");
  b.frame.enemies[0].position.q=3;
  b.frame.focus=focus("invisibility");b.frame.conditions.push(status("invisibility"));
  act(b,"ready");act(b,"end");act(b,"advance");
  assert.ok(b.opportunity.readied);
  const resumed=JSON.parse(JSON.stringify(b));
  const events=act(resumed,{kind:"opportunity",choice:"strike"},15);
  assert.equal(resumed.frame.focus,undefined);
  assert.ok(!events.some(e=>e.name?.includes("concentration")));
  assert.equal(resumed.round,2);
});
test("a successful Hold Person repeat save ends focus before the next actor acts",()=>{
  const b=fixture();
  b.frame.focus=focus("hold person");
  b.frame.enemies[0].conditions.push({...status("hold_person"),saveDC:10});
  const extra=structuredClone(b.initiative.combatants[1]);
  b.initiative.combatants.push({...extra,id:"second"});
  act(b,"end");act(b,"advance",20);
  assert.equal(b.frame.focus,undefined);
});
test("Chain Lightning Evasion checks the actual monk or rogue class level",()=>{
  for(const [cls,classLevels,expected] of [["rogue",{rogue:1,fighter:7},false],["fighter",{fighter:1,monk:7},true]]){
    const b=fixture("storm-myrmidon");b.round=2;
    const events=act(b,"end",17,{...hero,class:cls,classFeatures:{classLevels}});
    assert.ok(events.some(e=>e.message?.includes("Lair · Chain Lightning")));
    assert.equal(events.some(e=>e.message?.includes("Evasion")),expected);
  }
});
test("Greater Invisibility stays in effect after companion multiattack",()=>{
  const b=fixture(),ally=companion(b);
  ally.conditions.push(status("greater_invisibility"));
  b.frame.focus=focus("greater invisibility");
  act(b,"end");
  const attacks=act(b,"advance").filter(e=>e.sides===20);
  assert.deepEqual(attacks.map(e=>e.faces.length),[2,2]);
  assert.ok(b.frame.focus);
});
test("casting Shield reveals the caster but keeps other affected targets invisible",()=>{
  for(const shared of [false,true]){
    const b=fixture(),pc={...hero,class:"wizard",spells:{prepared:["Shield"],slotsMax:{1:1},slotsUsed:{}}};
    const f=b.frame;
    f.focus=focus("invisibility");f.conditions.push(status("invisibility"));
    if(shared)companion(b).conditions.push(status("invisibility"));
    b.walk=[{q:2,r:0}];b.phase="reaction";b.spentReactions=["e"];
    b.pending={attacker:"Goblin",attack:"Scimitar",ac:11,total:13,critical:false,dice:"1d6",damageType:"slashing",shield:1,dodge:false};
    const events=act(b,{kind:"react",choice:"shield"},1,pc);
    assert.ok(!events.some(e=>e.kind==="roll"));
    assert.equal(f.conditions.some(c=>c.id==="invisibility"),false);
    assert.equal(!!f.focus,shared);
    assert.equal(pc.spells.slotsUsed[1],1);
    assert.equal(b.reacted,true);
    assert.throws(()=>act(b,{kind:"react",choice:"shield"},1,pc),/No reaction/);
  }
});
test("striking from Invisibility preserves concentration for other affected targets",()=>{
  for(const shared of [true,false]){
    const b=fixture(),pc={...hero,inventory:[{name:"Longsword",equipped:true,type:"weapon",damage:"1d8 slashing"}]};
    b.frame.focus=focus("invisibility");
    b.frame.conditions.push(status("invisibility"));
    if(shared)companion(b).conditions.push(status("invisibility"));
    const events=act(b,{kind:"strike",target:"e"},2,pc);
    assert.equal(events.find(e=>e.sides===20).faces.length,2);
    assert.equal(b.frame.conditions.some(c=>c.id==="invisibility"),false);
    assert.equal(!!b.frame.focus,shared);
  }
});

import {missileOptions,deflectMissile} from "../server/deflect.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
test("a monk may deflect a charmer's missile but cannot return the attack, and Slow stops both",()=>{
  const b=fixture(),pc={...hero,class:"monk"};
  const p={attackerId:"e",attack:"Shortbow",deflect:true,returnMissile:true};
  b.frame.enemies[0].position.q=3;
  assert.deepEqual(missileOptions(b,pc,p),{deflect:true,returnMissile:true});
  for(const id of ["charmed","slow"]){
    const copy=structuredClone(b);
    copy.frame.conditions.push(status(id,"e"));
    assert.deepEqual(missileOptions(copy,pc,p),id==="slow"?{}:{deflect:true,returnMissile:false});
    const before=structuredClone(copy);
    assert.throws(()=>deflectMissile(copy,pc,p,createResolver(()=>1),true),/unavailable/);
    assert.deepEqual(copy,before);
  }
});

test("a pending Magic Missile cannot spend a slowed player's reaction after reload but a pass still resolves damage",()=>{
  const b=fixture("mage"),pc={...hero,class:"wizard",spells:{prepared:["Shield","Counterspell"],slotsMax:{1:1,3:1},slotsUsed:{}}};
  act(b,"end",1,pc);
  act(b,"advance",1,pc);
  assert.equal(b.counter.spell,"Magic Missile");
  const saved=JSON.parse(JSON.stringify(b));
  saved.frame.conditions.push(status("slow","e"));
  const before=structuredClone(saved);
  for(const cmd of [{kind:"counter",tier:null,shield:true},{kind:"counter",tier:3}]){
    assert.throws(()=>act(saved,cmd,1,pc),/unavailable/);
    assert.deepEqual(saved,before);
    assert.deepEqual(pc.spells.slotsUsed,{});
  }
  act(saved,{kind:"counter",tier:null},1,pc);
  assert.equal(saved.frame.hp,144);
  assert.equal(saved.effects["mage:e:1"],1);
  assert.equal(saved.counter,undefined);
});
