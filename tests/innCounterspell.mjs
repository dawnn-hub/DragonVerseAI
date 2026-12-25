// node --import tsx tests/innCounterspell.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
const map={"0,0":5,"1,0":5,"2,0":5,"3,0":5,"0,1":5,"1,1":5};
const hero={id:"pc",name:"Hero",race:"human",level:8,class:"fighter",str:14,dex:12,con:12,int:10,wis:10,cha:10};
const status=(id,source="pc")=>({id,name:id,source,duration:5});
const act=(b,kind,face=1,pc=hero)=>advanceBattle(b,map,pc,typeof kind==="string"?{kind}:kind,n=>Math.min(n,face)).events;
function fixture(template="mage"){
  const def={name:"Mage",ac:12,maxHp:40,resistances:[],immunities:[],vulnerabilities:[]};
  const enemy={id:"e",position:{q:1,r:0},conditions:[],currentHp:def.maxHp,temporaryHp:0};
  return {id:"battle",revision:0,round:1,phase:"player",rules:{edition:"2014",autoDodge:false,flanking:false},
    levels:[8],position:{q:0,r:0},movement:0,slots:0,maxHp:150,monsters:[{id:"e",template,...def}],
    frame:{hp:150,temp:0,action:false,bonus:false,conditions:[],party:[],enemies:[enemy]},partyResources:{},
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player",name:hero.name,initiative:22,isActive:true},
      {id:"e",type:"enemy",name:def.name,initiative:10,isActive:true}]}};
}
const wizard=()=>({...hero,class:"wizard",int:18,inventory:[],spells:{
  prepared:["Counterspell","Shield","Magic Missile"],slotsMax:{1:2,3:2,4:1},slotsUsed:{}}});
function open(b,pc){
  act(b,"end",1,pc);
  act(b,"advance",1,pc);
  return JSON.parse(JSON.stringify(b));
}
test("Counterspell persists across reload, rejects forged choices and spends exactly once",()=>{
  const pc=wizard(),b=open(fixture(),pc);
  assert.deepEqual(b.counter.tiers,[3,4]);
  assert.equal(b.counter.shield,1);
  for(const choice of [{tier:5},{tier:3,shield:true}]){
    assert.throws(()=>act(b,{kind:"counter",...choice},1,pc),/unavailable/);
    assert.deepEqual(pc.spells.slotsUsed,{});
  }
  const events=act(b,{kind:"counter",tier:3},1,pc);
  assert.equal(events.some(e=>e.kind==="roll"),false);
  assert.equal(b.frame.hp,150);
  assert.equal(b.effects["mage:e:1"],1);
  assert.deepEqual(pc.spells.slotsUsed,{3:1});
  assert.throws(()=>act(b,{kind:"counter",tier:3},1,pc));
});
test("Shield blocks the entire volley, pass takes damage and saves the reaction",()=>{
  for(const shield of [true,false]){
    const pc=wizard(),b=open(fixture(),pc);
    act(b,{kind:"counter",tier:null,shield},1,pc);
    assert.equal(b.frame.hp,shield?150:144);
    assert.deepEqual(pc.spells.slotsUsed,shield?{1:1}:{});
    assert.equal(b.phase,"player");
  }
});
test("A lower tier checks the spellcasting ability against DC 14, same tier automatically counters",()=>{
  for(const [tier,face,hp] of [[3,9,120],[3,10,150],[4,1,150]]){
    const pc=wizard(),b=open({...fixture(),round:2},pc);
    const events=act(b,{kind:"counter",tier},face,pc);
    assert.equal(events.filter(e=>e.sides===20).length,tier===3?1:0);
    assert.equal(b.frame.hp,hp);
    assert.deepEqual(pc.spells.slotsUsed,{[tier]:1});
  }
});
test("Shield remains available beyond 60 ft, while blinded or using 2024 rules",()=>{
  for(const setup of [b=>b.frame.enemies[0].position.q=13,b=>b.frame.conditions.push(status("blinded")),b=>b.rules.edition="2024"]){
    const b=fixture();setup(b);
    const p=open(b,wizard()).counter;
    assert.deepEqual(p.tiers,[]);
    assert.equal(p.shield,1);
  }
});
test("Silence blocks Shield but not the somatic-only Counterspell",()=>{
  const b=fixture();b.frame.conditions.push(status("silenced"));
  const p=open(b,wizard()).counter;
  assert.deepEqual(p.tiers,[3,4]);
  assert.equal(p.shield,undefined);
});
test("A mage interrupting a player spell spends its reaction and leaves the player's costs spent",()=>{
  const pc=wizard(),b=fixture();
  act(b,{kind:"cast",tier:1,spell:"Magic Missile",target:"e"},1,pc);
  assert.equal(b.frame.enemies[0].currentHp,40);
  assert.deepEqual(b.spentReactions,["e"]);
  assert.equal(b.effects["mage:e:3"],1);
  assert.deepEqual(pc.spells.slotsUsed,{1:1});
  assert.equal(b.frame.action,true);
});

import {EncounterPlanner} from "../shared/encounterPlanner.ts";
import {INN_MAGE} from "../shared/innMonsters.ts";
import {convertRegistryToCombatEnemy} from "../shared/monsterRegistry.ts";
test("Mage encounters respect level, XP budget and one caster per encounter",()=>{
  const plan=(levels,seed)=>{
    const p=new EncounterPlanner({},{hexes:new Map()}, {},levels[0],seed,levels);
    return p.planSingleEncounter({enemyPool:["goblin","wolf","skeleton","spider"]},{q:0,r:0});
  };
  for(const levels of [[7,7,7,7],[8],[8,8,8,8]]){
    let found=false;
    for(let seed=1;seed<=30;seed++){
      const encounter=plan(levels,seed);
      const mages=encounter.enemies.filter(e=>e.monsterId==="mage");
      assert.ok(mages.length<=1);
      assert.notEqual(encounter.difficulty,"deadly");
      found ||= !!mages.length;
    }
    assert.equal(found,levels.length===4&&levels[0]===8);
  }
  assert.equal(convertRegistryToCombatEnemy("mage",INN_MAGE).name,"Mage");
});

const step=(tier,item)=>({kind:"step",to:{q:2,r:0},tier,item});
function teleporter(){
  const pc=wizard();
  pc.spells.prepared.push("Misty Step");
  pc.spells.slotsMax[2]=2;
  return pc;
}
test("Countering Misty Step checks the original hex, spends once and prevents arrival",()=>{
  const pc=teleporter(),b=fixture();
  b.frame.enemies[0].position.q=-12;
  act(b,step(2),1,pc);
  assert.deepEqual(b.position,{q:0,r:0});
  assert.equal(b.frame.bonus,true);
  assert.equal(b.frame.casts.bonusSpell,true);
  assert.deepEqual(b.spentReactions,["e"]);
  assert.throws(()=>act(b,step(2),1,pc));
  assert.deepEqual(pc.spells.slotsUsed,{2:1});
  assert.equal(b.effects["mage:e:3"],1);
});
test("Upcast teleport goes through on a failed check, without charging another slot",()=>{
  for(const face of [10,11]){
    const pc=teleporter(),b=fixture();
    const events=act(b,step(4),face,pc);
    assert.equal(b.position.q,face===10?2:0);
    assert.equal(events.filter(e=>e.sides===20).length,1);
    assert.deepEqual(pc.spells.slotsUsed,{4:1});
    assert.equal(b.effects["mage:e:3"],1);
  }
});
test("A silent item or Githyanki teleport spends only its own use",()=>{
  for(const item of ["boots","ancestry:Githyanki"]){
    const pc=teleporter(),b=fixture();
    b.frame.conditions.push(status("silenced"));
    if(item==="boots")pc.inventory.push({name:"Boots",id:item,quantity:1,equipped:true,
      modifiers:{grantedSpell:{name:"Misty Step",recharge:"long"}}});
    else pc.race="Githyanki";
    assert.throws(()=>act(b,step(2),1,pc));
    act(b,step(0,item),1,pc);
    assert.equal(b.position.q,2);
    assert.deepEqual(b.resources.spentItems,[item]);
    assert.deepEqual(pc.spells.slotsUsed,{});
    assert.equal(b.spentReactions,undefined);
  }
});
test("A Subtle Misty Step spends one point, one slot and bypasses countering",()=>{
  const pc=teleporter(),b=fixture();
  pc.class="sorcerer";pc.classFeatures={metamagic:["Subtle Spell"]};
  b.effects={"arcane:metamagic":4};
  b.frame.conditions.push(status("silenced"));
  act(b,step(2),1,pc);
  assert.equal(b.position.q,2);
  assert.equal(b.resources.features["arcane:spent"],1);
  assert.deepEqual(pc.spells.slotsUsed,{2:1});
  assert.equal(b.spentReactions,undefined);
});
test("an explicitly protected cast can counter the Mage's Counterspell on the same turn",()=>{
  const b=fixture(),pc=wizard();
  const events=act(b,{kind:"cast",spell:"Magic Missile",tier:1,target:"e",counterTier:3},1,pc);
  assert.equal(b.frame.enemies[0].currentHp,34);
  assert.equal(b.reacted,true);
  assert.deepEqual(b.spentReactions,["e"]);
  assert.deepEqual(pc.spells.slotsUsed,{1:1,3:1});
  assert.ok(events.some(e=>e.message?.includes("stops the Mage")));
});
test("protecting a spell needs a second slot and spends nothing extra without an interrupt",()=>{
  const b=fixture(),pc=wizard();
  pc.spells.slotsMax[3]=1;
  const request={kind:"cast",spell:"Magic Missile",tier:3,target:"e",counterTier:3};
  assert.throws(()=>act(b,request,1,pc),/separate unused slot/);
  assert.deepEqual(pc.spells.slotsUsed,{});
  assert.equal(b.frame.action,false);
  b.spentReactions=["e"];
  act(b,{...request,tier:1},1,pc);
  assert.deepEqual(pc.spells.slotsUsed,{1:1});
  assert.ok(!b.reacted);
});

import {guardTiers} from "../server/counterspell.ts";
test("Quickened Spell rules out a same-turn Counterspell guard before spending slots",()=>{
  const pc=wizard(),b=fixture();
  assert.deepEqual(guardTiers(b,pc),[3,4]);
  b.effects={"arcane:metamagic":1};
  assert.deepEqual(guardTiers(b,pc),[]);
  assert.deepEqual(pc.spells.slotsUsed,{});
});

test("the same d4 applies to every dart of a split 2014 Magic Missile volley",()=>{
  const pc=wizard(),b=fixture("goblin");
  b.monsters.push({...b.monsters[0],id:"other"});
  b.frame.enemies.push({...b.frame.enemies[0],id:"other",position:{q:2,r:0}});
  b.initiative.combatants.push({...b.initiative.combatants[1],id:"other"});
  const events=act(b,{kind:"cast",spell:"Magic Missile",tier:1,target:"e",targets:["e","other","e"]},3,pc);
  assert.deepEqual(events.filter(e=>e.sides===4).map(e=>e.faces),[[3]]);
  assert.deepEqual(b.frame.enemies.map(a=>a.currentHp),[32,36]);
});

import {enemyCounter} from "../server/counterspell.ts";
import {createResolver as counterResolver} from "../shared/rulesEngine/resolution.ts";
test("player and Mage Counterspell check sight of the fear source independently of the spellcaster",()=>{
  for(const visible of [true,false]){
    const pc=wizard(),b=open({...fixture(),round:2},pc);
    const source={...b.frame.enemies[0],id:"fear",position:{q:0,r:1},conditions:visible?[]:[status("invisibility")]};
    b.frame.enemies.push(source);
    b.monsters.push({...b.monsters[0],id:"fear",template:"goblin"});
    b.frame.conditions.push(status("frightened",source.id));
    const checks=act(b,{kind:"counter",tier:3},12,pc);
    assert.equal(checks.find(e=>e.name?.includes("Counterspell check")).faces.length,visible?2:1);
    assert.deepEqual(pc.spells.slotsUsed,{3:1});
    const m=fixture(),r=counterResolver(()=>13);
    m.frame.party.push({...source,id:"companion"});
    m.frame.enemies[0].conditions.push(status("frightened","companion"));
    assert.equal(enemyCounter(m,wizard(),"Ice Storm",4,r),true);
    assert.equal(r.events[0].faces.length,visible?2:1);
    assert.equal(m.effects["mage:e:3"],1);
  }
});

function woundedMage(round=3){
  const pc=wizard(),initial={...fixture(),round};
  initial.frame.enemies[0].currentHp=20;
  const b=open(initial,pc),mage=b.frame.enemies[0];
  assert.equal(b.counter.spell,round===3?"Mage Armor":"Greater Invisibility");
  return {pc,b,mage};
}

test("a wounded Mage can counter a Counterspell on its own protective spell after reload",()=>{
  for(const round of [3,4]){
    const {pc,b,mage}=woundedMage(round);
    const events=act(b,{kind:"counter",tier:3},1,pc);
    assert.ok(mage.conditions.some(c=>c.id===(round===3?"mage_armor":"greater_invisibility")));
    assert.equal(b.effects["mage:e:"+ (round===3?1:4)],1);
    assert.equal(b.effects["mage:e:3"],1);
    assert.deepEqual(b.spentReactions,["e"]);
    assert.deepEqual(pc.spells.slotsUsed,{3:1});
    assert.equal(events.some(e=>e.kind==="roll"),false);
    assert.ok(events.some(e=>e.message?.includes("Counterspell interrupted")));
    assert.throws(()=>act(b,{kind:"counter",tier:3},1,pc));
    assert.deepEqual(pc.spells.slotsUsed,{3:1});
  }
});

test("the defending Mage rolls against the reaction's tier, never the original spell",()=>{
  for(const face of [10,11]){
    const {pc,b,mage}=woundedMage();
    const events=act(b,{kind:"counter",tier:4},face,pc);
    assert.equal(events.filter(e=>e.name?.includes("Counterspell check DC 14")).length,1);
    assert.equal(mage.conditions.some(c=>c.id==="mage_armor"),face===11);
    assert.equal(b.effects["mage:e:3"],1);
    assert.deepEqual(pc.spells.slotsUsed,{4:1});
    assert.deepEqual(b.spentReactions,["e"]);
  }
});

test("a protective counter respects sight before revealing, reaction denials, and tactical conservation",()=>{
  for(const reason of ["invisibility","blinded","no_reactions","slow","spent","healthy","stepped","empty"]){
    const {pc,b,mage}=woundedMage();
    if(reason==="invisibility")b.frame.conditions.push(status(reason));
    else if(reason==="spent")b.spentReactions=["e"];
    else if(reason==="healthy")mage.currentHp=21;
    else if(reason==="stepped")b.effects["mage:e:step"]=b.round;
    else if(reason==="empty")Object.assign(b.effects,{"mage:e:3":3,"mage:e:4":3,"mage:e:5":1});
    else mage.conditions.push(status(reason));
    act(b,{kind:"counter",tier:3},1,pc);
    assert.ok(!mage.conditions.some(c=>c.id==="mage_armor"),reason);
    assert.ok(!b.frame.conditions.some(c=>c.id==="invisibility"));
    assert.equal(b.effects["mage:e:3"],reason==="empty"?3:undefined,reason);
    assert.deepEqual(pc.spells.slotsUsed,{3:1});
  }
});

test("Counterspell rechecks somatic hands on resume and Eldric can counter the Mage's response",()=>{
  const {pc,b,mage}=woundedMage();
  pc.inventory=["mainHand","offHand"].map((equippedSlot,i)=>({name:"Dagger",id:"knife"+i,
    type:"weapon",quantity:1,equipped:true,equippedSlot}));
  assert.throws(()=>act(b,{kind:"counter",tier:3},1,pc),/unavailable/);
  assert.equal(b.counter.spell,"Mage Armor");
  assert.deepEqual(pc.spells.slotsUsed,{});
  pc.classFeatures={feats:["War Caster"]};
  const id="companion-eldric-stormweaver";
  b.frame.party.push({id,position:{q:0,r:1},currentHp:25,temporaryHp:0,conditions:[]});
  b.partyResources[id]={used:{}};
  b.levels.push(8);
  const events=act(b,{kind:"counter",tier:3},1,pc);
  assert.ok(!mage.conditions.some(c=>c.id==="mage_armor"));
  assert.equal(b.effects["mage:e:3"],1);
  assert.deepEqual(pc.spells.slotsUsed,{3:1});
  assert.deepEqual(b.partyResources[id].used,{3:1});
  assert.deepEqual(b.spentReactions,["e",id]);
  assert.ok(events.some(e=>e.message?.includes("Eldric")&&e.message.includes("Counterspell interrupted")));
});

test("the 2024 preview does not accept a saved 2014 protective counter",()=>{
  const {pc,b}=woundedMage();
  b.rules.edition="2024";
  assert.throws(()=>act(b,{kind:"counter",tier:3},1,pc),/unavailable/);
  assert.deepEqual(pc.spells.slotsUsed,{});
  assert.equal(b.effects["mage:e:3"],undefined);
});

test("2014 Counterspell applies Halfling Lucky then Guidance only to a check the d4 can rescue",()=>{
  for(const [face,guide,interrupted] of [[10,null,true],[9,1,true],[6,1,false],[5,null,false]]){
    const pc={...wizard(),race:"Halfling"},b=open({...fixture(),round:2},pc);
    b.frame.conditions.push(status("guidance"));
    b.frame.focus={spellName:"Guidance",spellLevel:0,roundsCast:0};
    const dice=[1,face],events=advanceBattle(b,map,pc,{kind:"counter",tier:3},
      sides=>sides===20?(dice.shift()??20):guide??1).events;
    const check=events.find(e=>e.sides===20&&e.name.includes("Counterspell check"));
    assert.deepEqual(check.faces,[face]);
    assert.deepEqual(check.reroll,{source:"Halfling Lucky",index:0,from:1,to:face});
    assert.equal(events.some(e=>e.name?.startsWith("Guidance · ")),!!guide);
    assert.equal(b.frame.hp===150,interrupted);
    assert.equal(!!b.frame.focus,!guide);
    assert.deepEqual(pc.spells.slotsUsed,{3:1});
  }
});

test("an automatic Counterspell spends neither Guidance nor a Lucky reroll",()=>{
  const pc={...wizard(),race:"Stout Halfling"},b=open(fixture(),pc);
  b.frame.conditions.push(status("guidance","ally"));
  advanceBattle(b,map,pc,{kind:"counter",tier:3},()=>assert.fail("no check"));
  assert.ok(b.frame.conditions.some(c=>c.id==="guidance"));
});

function woundedVolley(){
  const pc=wizard(),initial=fixture();
  initial.frame.enemies[0].currentHp=20;
  const b=open(initial,pc);
  assert.equal(b.counter.spell,"Magic Missile");
  return {pc,b,mage:b.frame.enemies[0]};
}

test("A wounded Mage can interrupt a new Shield or Counterspell during its own volley after reload",()=>{
  for(const shield of [true,false]){
    const {pc,b}=woundedVolley();
    const cmd={kind:"counter",shield,tier:shield?null:3};
    const events=act(b,cmd,1,pc);
    assert.ok(events.some(e=>e.message?.includes((shield?"Shield":"Counterspell")+" interrupted")));
    assert.equal(b.frame.hp,144);
    assert.equal(b.frame.conditions.some(c=>c.id==="shield"),false);
    assert.deepEqual(b.spentReactions,["e"]);
    assert.equal(b.effects["mage:e:1"],1);
    assert.equal(b.effects["mage:e:3"],1);
    assert.equal(events.filter(e=>e.sides===4).length,1);
    assert.throws(()=>act(b,cmd,1,pc));
    assert.deepEqual(pc.spells.slotsUsed,shield?{1:1}:{3:1});
  }
});

test("Eldric counters a wounded Mage's response before the player's Shield resolves",()=>{
  const {pc,b}=woundedVolley(),id="companion-eldric-stormweaver";
  b.frame.party.push({id,position:{q:0,r:1},currentHp:25,temporaryHp:0,conditions:[]});
  b.partyResources[id]={used:{}};
  b.levels.push(8);
  const events=act(b,{kind:"counter",tier:null,shield:true},1,pc);
  assert.deepEqual(b.spentReactions,["e",id]);
  assert.deepEqual(b.partyResources[id].used,{3:1});
  assert.deepEqual(pc.spells.slotsUsed,{1:1});
  assert.equal(b.effects["mage:e:3"],1);
  assert.equal(b.frame.hp,150);
  assert.ok(events.some(e=>e.message?.includes("all darts blocked")));
  assert.ok(!events.some(e=>e.kind==="roll"));
});

test("Countering Shield requires sight, range, a free reaction and 2014 casting rules",()=>{
  for(const reason of ["blind","distant","spent","preview","no slots"]){
    const {pc,b,mage}=woundedVolley();
    if(reason==="blind")mage.conditions.push(status("blinded"));
    if(reason==="distant")mage.position.q=13;
    if(reason==="spent")b.spentReactions=["e"];
    if(reason==="preview")b.rules.edition="2024";
    if(reason==="no slots")b.effects["mage:e:3"]=3;
    const events=act(b,{kind:"counter",tier:null,shield:true},1,pc);
    assert.equal(b.effects["mage:e:3"],reason==="no slots"?3:undefined,reason);
    assert.equal(b.frame.hp,150,reason);
    assert.ok(events.some(e=>e.message?.includes("all darts blocked")),reason);
    assert.deepEqual(pc.spells.slotsUsed,{1:1});
  }
});

test("An interrupted Shield still consumes the reaction needed for a readied attack",()=>{
  const {pc,b}=woundedVolley();
  b.ready={trigger:"afterCast",weapon:"Unarmed Strike",reach:5};
  act(b,{kind:"counter",tier:null,shield:true},1,pc);
  assert.equal(b.phase,"player");
  assert.equal(b.opportunity,undefined);
  assert.equal(b.ready,undefined);
  assert.equal(b.frame.hp,144);
  assert.deepEqual(pc.spells.slotsUsed,{1:1});
});

test("The Mage tests against Shield's cast level when a lower slot is unavailable",()=>{
  for(const face of [10,11]){
    const initial=fixture(),pc=wizard();
    pc.spells.slotsUsed={1:2,3:2};
    initial.frame.enemies[0].currentHp=20;
    const b=open(initial,pc);
    assert.equal(b.counter.shield,4);
    const events=act(b,{kind:"counter",tier:null,shield:true},face,pc);
    assert.equal(events.filter(e=>e.name?.includes("Counterspell check DC 14")).length,1);
    assert.equal(b.frame.hp,face===11?135:150);
    assert.deepEqual(pc.spells.slotsUsed,{1:2,3:2,4:1});
    assert.equal(b.effects["mage:e:3"],1);
  }
});

test("a guarded main-hand hit can interrupt Shield and closes bonus-action spellcasting",()=>{
  for(const guarded of [false,true]){
    const b=fixture(),pc=wizard();
    pc.inventory=[{name:"Dagger",type:"weapon",equipped:true,quantity:1}];
    const cmd={kind:"strike",target:"e",...(guarded?{counterTier:3}:{})};
    const events=act(b,cmd,9,pc);
    assert.equal(b.effects["mage:e:1"],1);
    assert.deepEqual(b.spentReactions,["e"]);
    assert.equal(b.frame.enemies[0].currentHp<40,guarded);
    assert.deepEqual(pc.spells.slotsUsed,guarded?{3:1}:{});
    assert.equal(!!b.reacted,guarded);
    assert.equal(!!b.frame.casts?.slotSpell,guarded);
    assert.equal(events.some(e=>e.message?.includes("stops the Mage’s Shield")),guarded);
    assert.throws(()=>act(b,cmd,9,pc));
  }
});

test("a selected weapon guard checks the sheet before rolls and costs nothing on a miss or critical",()=>{
  for(const reason of ["empty","bonus","reaction","preview","blind","hands","miss","critical"]){
    const b=fixture(),pc=wizard();
    if(reason==="empty")pc.spells.slotsUsed={3:2};
    if(reason==="bonus")b.frame.casts={slotSpell:true,bonusSpell:true};
    if(reason==="reaction")b.reacted=true;
    if(reason==="preview")b.rules.edition="2024";
    if(reason==="blind")b.frame.conditions.push(status("blinded"));
    if(reason==="hands")pc.inventory=["mainHand","offHand"].map((equippedSlot,i)=>({name:"Dagger",
      id:"weapon"+i,type:"weapon",quantity:1,equipped:true,equippedSlot}));
    const cmd={kind:"strike",target:"e",counterTier:3},prior=structuredClone([b,pc]);
    if(reason==="miss"||reason==="critical"){
      act(b,cmd,reason==="miss"?1:20,pc);
      assert.equal(b.effects?.["mage:e:1"],undefined);
      assert.deepEqual(pc.spells.slotsUsed,{});
      assert.ok(!b.reacted);
    }else{
      assert.throws(()=>advanceBattle(b,map,pc,cmd,()=>assert.fail("premature roll")),/guard unavailable/,reason);
      assert.deepEqual([b,pc],prior);
    }
  }
});

const eldric="companion-eldric-stormweaver";
function addEldric(b,q=0){
  b.frame.party.push({id:eldric,position:{q,r:1},currentHp:25,temporaryHp:0,conditions:[]});
  b.partyResources[eldric]={used:{}};
  b.levels.push(8);
}
function addMage(b,id,q){
  b.frame.enemies.push({...b.frame.enemies[0],id,position:{q,r:0},conditions:[]});
  b.monsters.push({...b.monsters[0],id});
}

test("a wounded Mage can answer Eldric when the hero passes, including after reload",()=>{
  for(const hidden of [false,true]){
    const {pc,b,mage}=woundedMage();
    addEldric(b);
    if(hidden)b.frame.party[0].conditions.push(status("invisibility"));
    const events=act(b,{kind:"counter",tier:null},1,pc);
    assert.equal(mage.conditions.some(c=>c.id==="mage_armor"),!hidden);
    assert.deepEqual(b.spentReactions,hidden?[eldric]:[eldric,"e"]);
    assert.deepEqual(b.partyResources[eldric].used,{3:1});
    assert.deepEqual(pc.spells.slotsUsed,{});
    assert.equal(events.some(e=>e.message?.includes("Counterspell interrupted")),!hidden);
    assert.equal(b.frame.party[0].conditions.some(c=>c.id==="invisibility"),false);
  }
});

test("counter chains resolve inside out with no check on an interrupted spell",()=>{
  for(const third of [false,true]){
    const pc=wizard(),b=fixture();
    addMage(b,"second",2);
    addEldric(b,3);
    // Too far to see the hero within Counterspell range. Only the reply
    // to Eldric is possible. The original cast requires DC 14 if reached.
    if(third)addMage(b,"third",14);
    const events=act(b,{kind:"cast",spell:"Magic Missile",tier:4,target:"e",counterTier:3},11,pc);
    assert.deepEqual(b.spentReactions,["e","second",eldric,...(third?["third"]:[])]);
    assert.deepEqual(pc.spells.slotsUsed,{3:1,4:1});
    assert.deepEqual(b.partyResources[eldric].used,{3:1});
    assert.ok(b.reacted);
    for(const m of b.frame.enemies)assert.equal(b.effects["mage:"+m.id+":3"],1);
    assert.equal(events.filter(e=>e.name?.includes("Counterspell check DC 14")).length,third?1:0);
    const chain=events.filter(e=>e.kind==="reaction").map(e=>e.message);
    if(third){
      assert.match(chain[0],/^Mage 3 .*Eldric.*Counterspell interrupted/);
      assert.match(chain[1],/^Mage 2 .*Hero’s Counterspell interrupted/);
      assert.match(chain[2],/^Mage 1 .*magic missile interrupted/);
    }else{
      assert.match(chain[0],/^Eldric.*Counterspell interrupted/);
      assert.match(chain[1],/^Hero .*stops the Mage/);
    }
    assert.equal(b.frame.enemies[0].currentHp,third?40:10);
  }
});

test("a failed allied Mage check resumes the hero's reaction at the original tier",()=>{
  for(const face of [10,11]){
    const pc=wizard(),b=fixture();
    addMage(b,"second",2);
    const events=act(b,{kind:"cast",spell:"Magic Missile",tier:1,target:"e",counterTier:4},face,pc);
    assert.deepEqual(b.spentReactions,["e","second"]);
    assert.equal(events.filter(e=>e.name?.includes("Counterspell check DC 14")).length,1);
    assert.deepEqual(pc.spells.slotsUsed,{1:1,4:1});
    assert.equal(b.frame.enemies[0].currentHp,face===10?25:40);
  }
});

test("a saved weapon hit survives a countered Shield unless Eldric restores the defense",()=>{
  for(const mode of ["counter","guard","blind","spent","preview"]){
    const b=fixture("goblin"),pc=wizard();
    if(mode==="preview")b.rules.edition="2024";
    act(b,"end",1,pc);act(b,"advance",8,pc);
    assert.equal(b.pending.shield,1);
    addMage(b,"second",2);
    b.monsters[1].template="mage";
    if(mode==="guard")addEldric(b);
    if(mode==="blind")b.frame.enemies[1].conditions=[status("blinded")];
    if(mode==="spent")b.spentReactions=["second"];
    const saved=JSON.parse(JSON.stringify(b)),sheet=structuredClone(pc);
    const shield={kind:"react",choice:"shield"};
    const events=act(b,shield,4,pc);
    assert.deepEqual(events,act(saved,shield,4,sheet));
    assert.equal(events.filter(e=>e.kind==="attack").length,0);
    assert.equal(b.frame.hp<150,mode==="counter",mode);
    assert.equal(b.effects?.["mage:second:3"]??0,["counter","guard"].includes(mode)?1:0,mode);
    assert.equal(pc.spells.slotsUsed[1],1);
    if(mode==="guard")assert.equal(b.partyResources[eldric].used[3],1);
    assert.throws(()=>act(b,shield,4,pc));
  }
});
