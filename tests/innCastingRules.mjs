// node --import tsx tests/innCastingRules.mjs
import assert from "node:assert/strict";
import {weaponHit,finishHit} from "../server/divineSmite.ts";
import {nextCast} from "../shared/rulesEngine/casting.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {resolveCharacter} from "../shared/rulesEngine/character.ts";
import {castSpell} from "../server/battleSpells.ts";
import {runFeature} from "../server/innFeatures.ts";
import {mistyStep,stepSources} from "../server/mistyStep.ts";

function example(edition="2014"){
  const hero={id:"pc",class:"sorcerer",level:7,cha:18,int:14,race:"human",inventory:[],
    classFeatures:{metamagic:["Subtle Spell","Quickened Spell"]},
    spells:{slotsMax:{1:3,2:1,3:2,4:1},slotsUsed:{},
      cantripsKnown:["Fire Bolt","Primal Savagery","Toll the Dead"],prepared:["Invisibility","Blight","Hunter's Mark","Hex","Misty Step"]}};
  const actor=(id,q)=>({id,position:{q,r:0},conditions:[],currentHp:100,temporaryHp:0});
  const a=actor("a",3),z=actor("z",-3),ally=actor("ally",-1);
  const f={hp:30,action:false,bonus:false,conditions:[],enemies:[a,z],party:[ally]};
  const b={rules:{edition},phase:"player",position:{q:0,r:0},slots:0,frame:f,
    monsters:[a,z].map(t=>({id:t.id,name:t.id,template:"goblin",maxHp:100,ac:12})),
    initiative:{combatants:[a,z,ally,{id:"player"}].map(t=>({id:t.id,name:t.id,maxHp:100}))}};
  const dice=()=>createResolver(n=>n===20?12:1);
  const cast=(spell,tier=0,target="a")=>castSpell(b,hero,{kind:"cast",spell,tier,target},dice());
  const feature=id=>runFeature(hero,b,"arcane:"+id,dice());
  const step=q=>mistyStep(hero,b,{"1,0":5,"2,0":5},{kind:"step",tier:2,to:{q,r:0}});
  const turn=()=>{f.action=f.bonus=false;delete f.casts};
  return {hero,b,a,z,f,ally,cast,feature,step,turn};
}
for(const edition of ["2014","2024"]){
  const first=nextCast(edition,undefined,false,2);
  assert.equal(!!nextCast(edition,first,false,1),edition==="2014");
  assert.equal(!!nextCast(edition,first,true,0),edition==="2024");
  assert.equal(nextCast(edition,nextCast(edition,undefined,true,0),true,0),null);
  assert.equal(nextCast(edition,undefined,false,-1),null);
  const {cast,a}=example(edition);
  cast("Hunter's Mark",3);
  assert.equal(a.conditions[0].duration,4800);
  cast("Fire Bolt");
  assert.equal(a.currentHp,edition==="2014"?98:97);
}
for(const edition of ["2014","2024"])for(const spell of ["Hex","Hunter's Mark"]){
  const {cast,b,f,a,z,hero,feature,turn}=example(edition);
  cast(spell,2);
  const condition={...a.conditions[0]};
  assert.equal(condition.duration,spell==="Hex"&&edition==="2024"?2400:600);
  turn();
  a.currentHp=0;
  if(edition==="2014"||spell==="Hex")assert.throws(()=>feature("transfer:1"));
  b.effects={markRecast:1};
  z.position.q=-19;
  assert.throws(()=>feature("transfer:1"));
  z.position.q=-3;
  z.conditions.push({id:"invisibility",duration:5});
  assert.throws(()=>feature("transfer:1"));
  z.conditions=[];
  f.conditions.push({id:"silenced",duration:1});
  feature("transfer:1");
  assert.deepEqual(z.conditions,[condition]);
  assert.deepEqual(a.conditions,[]);
  assert.equal(f.bonus,true);
  assert.equal(f.casts,undefined);
  assert.deepEqual(hero.spells.slotsUsed,{2:1});
}
{
  const {b,cast,ally,hero,f,turn,step}=example();
  cast("Invisibility",3,"ally");
  turn();
  const projected=resolveCharacter(hero).hero;
  step(1);
  assert.ok(ally.conditions.some(s=>s.id==="invisibility"));
  assert.equal(f.focus.spellName,"invisibility");
  assert.deepEqual(hero.spells.slotsUsed,{2:1,3:1});
  projected.spells=hero.spells;
  assert.ok(!stepSources(projected,b).some(s=>s.tier===2));
}
{
  const {b,f,feature,hero,cast,step,a}=example();
  f.conditions=[{id:"silenced",duration:2}];
  assert.throws(()=>cast("Fire Bolt"));
  assert.throws(()=>step(1));
  feature("meta:4");
  assert.throws(()=>step(3));
  assert.deepEqual(hero.spells.slotsUsed,{});
  step(1);
  assert.equal(b.resources.features["arcane:spent"],1);
  assert.equal(b.effects["arcane:metamagic"],undefined);
  a.position.q=2;
  cast("Primal Savagery");
  assert.equal(a.currentHp,98);
}
for(const edition of ["2014","2024"]){
  const {b,a,cast,turn}=example(edition);
  b.monsters[0].template="zombie";
  cast("Blight",4);
  assert.equal(a.currentHp,edition==="2014"?100:96);
  turn();
  a.currentHp=100;
  const rolls=cast("Toll the Dead");
  assert.ok(rolls.some(e=>e.kind==="roll"&&e.sides===8));
  turn();
  assert.ok(cast("Toll the Dead").some(e=>e.kind==="roll"&&e.sides===12));
}
for(const edition of ["2014","2024"]){
  const {hero,b,cast,step}=example(edition);
  hero.inventory=[{name:"Plate",type:"armor",equipped:true,armorType:"heavy"}];
  assert.throws(()=>cast("Fire Bolt"),/training/);
  assert.throws(()=>step(1));
  assert.deepEqual(hero.spells.slotsUsed,{});
  hero.inventory=[{name:"Shield",type:"shield",category:"shield",equipped:true}];
  if(edition==="2014")assert.throws(()=>cast("Fire Bolt"),/training/);
  else cast("Fire Bolt");
}
// A Sorcerer with a Paladin dip lacks heavy armor training. Legacy
// Smite is a class feature, but both 2024 options require spellcasting.
for(const edition of ["2014","2024"]){
  const {b,hero,a}=example(edition);
  hero.classFeatures.classLevels={sorcerer:5,paladin:2};
  hero.inventory=[{name:"Plate",type:"armor",equipped:true,armorType:"heavy"}];
  weaponHit(hero,b,a)(createResolver(()=>1),[{name:"Sword",dice:"1d8",type:"slashing"}],{},true);
  assert.equal(!!b.smite,edition==="2014");
}
{
  const {b,hero,a,f}=example("2024");
  hero.classFeatures.classLevels={sorcerer:5,paladin:2};
  f.casts={bonusSpell:false,slotSpell:true};
  weaponHit(hero,b,a)(createResolver(()=>1),[{name:"Sword",dice:"1d8",type:"slashing"}],{},true);
  assert.deepEqual(b.smite.choices.map(c=>c.tier),[0]);
  for(const id of ["silenced","incapacitated","stunned"]){
    f.conditions=[{id,duration:1}];
    assert.throws(()=>finishHit(hero,b,0,createResolver(()=>1)),/unavailable/);
    assert.equal(a.currentHp,100);
    assert.equal(f.bonus,false);
  }
  f.conditions=[];
  finishHit(hero,b,0,createResolver(()=>1));
  assert.equal(a.currentHp,97);
  assert.equal(f.bonus,true);
  assert.equal(b.resources.freeSmite,true);
  assert.deepEqual(hero.spells.slotsUsed,{});
}
console.log("Inn casting rules, component checks, concentration, mark transfers and spell dice passed");

import test from "node:test";
import {completeCast} from "../server/battleSpells.ts";

function slowedCaster(edition="2014"){
  const fixture=example(edition);
  const {hero,b,f}=fixture;
  b.round=2;
  hero.name="Rin";
  f.conditions.push({id:"slow",name:"Slow",source:"z",duration:6});
  hero.spells.prepared.push("Scorching Ray","Magic Missile","Stoneskin");
  const begin=(spell,tier,target="a",face=11)=>castSpell(b,hero,{kind:"cast",spell,tier,target},createResolver(n=>n===20?face:1));
  const next=()=>{
    fixture.turn();
    b.round++;
    delete b.attacked;
  };
  return {...fixture,begin,next};
}
test("2014 Slow delays a spell on 11, spends the last slot once and survives both reload and the end of Slow",()=>{
  const {hero,b,f,a,begin,next}=slowedCaster();
  begin("Blight",4);
  assert.equal(f.action,true);
  assert.equal(a.currentHp,100);
  assert.equal(b.delayedCast.command.spell,"Blight");
  assert.deepEqual(hero.spells.slotsUsed,{4:1});
  assert.throws(()=>completeCast(b,hero,createResolver(()=>1)),/due/);
  next();
  f.conditions=[];
  const copy=JSON.parse(JSON.stringify({b,hero}));
  const finish=(state,pc)=>completeCast(state,pc,createResolver(()=>1));
  assert.deepEqual(finish(b,hero),finish(copy.b,copy.hero));
  assert.equal(f.action,true);
  assert.equal(a.currentHp,92);
  assert.equal(b.delayedCast,undefined);
  assert.deepEqual(hero.spells.slotsUsed,{4:1});
  assert.throws(()=>finish(b,hero),/due/);
});
test("2014 Slow rolls only for a valid action spell, caps rays, preserves darts and excludes Quickened Spell and preview",()=>{
  for(const [spell,tier,loss] of [["Magic Missile",1,6],["Scorching Ray",2,2]]){
    const {begin,b,a}=slowedCaster();
    const events=begin(spell,tier,"a",10);
    assert.equal(events.filter(e=>e.name?.startsWith("Slow ·")).length,1);
    assert.equal(a.currentHp,100-loss);
    assert.equal(b.delayedCast,undefined);
  }
  const {b,f,hero,begin,feature}=slowedCaster();
  assert.throws(()=>castSpell(b,hero,{kind:"cast",tier:4,target:"missing",spell:"Blight"},
    createResolver(()=>assert.fail("invalid cast rolled a die"))),/valid/);
  assert.deepEqual(hero.spells.slotsUsed,{});
  feature("meta:1");
  begin("Fire Bolt",0);
  assert.equal(f.bonus,true);
  assert.equal(b.delayedCast,undefined);
  assert.throws(()=>begin("Fire Bolt",0),/Slow/);
  const preview=slowedCaster("2024");
  preview.begin("Blight",4);
  assert.ok(preview.a.currentHp<100);
  assert.equal(preview.b.delayedCast,undefined);
});
test("a delayed Stoneskin commits the dust, breaks old concentration and grants no buff until completion",()=>{
  const {hero,b,f,begin,next}=slowedCaster();
  hero.inventory=[{name:"Diamond Dust",type:"component",value:"100 gp",quantity:1}];
  f.focus={spellName:"blur",spellLevel:2,roundsCast:0};
  f.conditions.push({id:"blur",source:"pc",duration:2});
  begin("Stoneskin",4,"player");
  assert.equal(hero.inventory[0].quantity,0);
  assert.equal(f.focus,undefined);
  assert.deepEqual(f.conditions.map(s=>s.id),["slow"]);
  next();
  completeCast(b,hero,createResolver(()=>assert.fail("second delay roll")));
  assert.equal(f.focus.spellName,"stoneskin");
  assert.equal(hero.inventory[0].quantity,0);
  assert.deepEqual(hero.spells.slotsUsed,{4:1});
});
test("only completion offers the Mage a counter and a delayed Subtle Spell keeps its metamagic",()=>{
  for(const subtle of [false,true]){
    const {hero,b,f,a,feature,begin,next}=slowedCaster();
    b.monsters[1].template="mage";
    if(subtle)feature("meta:4");
    begin("Magic Missile",1);
    assert.equal(b.spentReactions,undefined);
    next();
    if(subtle)f.conditions.push({id:"silenced",duration:2});
    completeCast(b,hero,createResolver(()=>1));
    assert.equal(a.currentHp,subtle?94:100);
    assert.equal(b.effects?.["mage:z:3"],subtle?undefined:1);
    if(subtle)assert.equal(b.resources.features["arcane:spent"],1);
    assert.deepEqual(hero.spells.slotsUsed,{1:1});
  }
});
test("a delayed cast rechecks sight and range and cannot be retried after a wasted action",()=>{
  for(const change of ["hidden","moved","silenced"]){
    const {hero,b,f,a,begin,next}=slowedCaster();
    begin("Magic Missile",1);
    next();
    if(change==="moved")a.position.q=80;
    if(change==="hidden")a.conditions.push({id:"invisibility",duration:2});
    if(change==="silenced")f.conditions.push({id:"silenced",duration:2});
    const events=completeCast(b,hero,createResolver(()=>assert.fail("wasted cast rolled a die")));
    assert.ok(events.some(e=>e.message.includes("wasted")));
    assert.equal(a.currentHp,100);
    assert.equal(f.action,true);
    assert.equal(b.delayedCast,undefined);
    assert.deepEqual(hero.spells.slotsUsed,{1:1});
  }
});

import {advanceBattle} from "../server/battleEngine.ts";
function castingLane(edition="2014"){
  const {hero,b,a}=example(edition);
  Object.assign(hero,{name:"Frost",dex:12,str:10,con:12,wis:12});
  hero.spells.cantripsKnown.push("Ray of Frost");
  Object.assign(b,{id:"lane",revision:0,round:1,levels:[7],maxHp:30,movement:0,partyResources:{},
    initiative:{currentIndex:0,combatants:[{id:"player",name:hero.name,type:"player",isActive:true},
      {id:"a",name:"Zombie",type:"enemy",isActive:true}]}});
  a.position.q=6;
  b.frame.enemies=[a];b.frame.party=[];
  b.monsters=[{id:"a",name:"Zombie",template:"zombie",maxHp:100,ac:8}];
  const map=Object.fromEntries(Array.from({length:18},(_,q)=>[q+",0",5]));
  const act=(cmd,n=14,state=b)=>advanceBattle(state,map,hero,typeof cmd==="string"?{kind:cmd}:cmd,s=>Math.min(s,n)).events;
  return {b,a,act,map,hero};
}
const ray={kind:"cast",spell:"Ray of Frost",tier:0,target:"a"};
test("Ray of Frost slows on a 2014 hit even through cold immunity, before Slow and Dash, until caster start",()=>{
  for(const [edition,face,condition,end] of [["2014",14,"",4],["2014",1,"",2],["2024",14,"",2],
      ["2014",14,"slow",5],["2014",14,"turned",10],["2014",14,"prone",5]]){
    const {b,a,act}=castingLane(edition);
    b.monsters[0].immunities=["cold"];
    if(condition)a.conditions.push({id:condition,source:"other",name:condition,duration:2});
    act(ray,face);
    assert.equal(a.currentHp,100);
    assert.equal(a.conditions.some(c=>c.id==="ray_of_frost"),edition==="2014"&&face>1);
    act("end");
    act("advance");
    assert.equal(a.position.q,end,condition||edition);
    assert.ok(!a.conditions.some(c=>c.id==="ray_of_frost"));
  }
});
test("a reloaded readied Ray of Frost checks movement already paid, including difficult ground",()=>{
  for(const [cost,face,end] of [[5,14,4],[10,14,5],[5,1,2]]){
    const {b,act,map}=castingLane();
    map["5,0"]=cost;
    act({kind:"readySpell",spell:"Ray of Frost",tier:0,range:25});
    act("end");
    act("advance");
    assert.equal(b.opportunity.movementSpent,cost);
    const copy=JSON.parse(JSON.stringify(b));
    const release={kind:"opportunity",choice:"strike"};
    assert.deepEqual(act(release,face,copy),act(release,face));
    assert.equal(copy.frame.enemies[0].position.q,end);
    assert.equal(copy.phase,"player");
    assert.ok(!copy.frame.enemies[0].conditions.some(c=>c.id==="ray_of_frost"));
  }
});

// Use the battle command path for mark timing, including turns and reactions.
const bolt={kind:"cast",spell:"Guiding Bolt",tier:1,target:"a"};
const mock={kind:"cast",spell:"Vicious Mockery",tier:0,target:"a"};
const hasRider=(a,id)=>a.conditions.some(c=>c.id===id&&c.duration!==0);
const d20s=events=>events.filter(e=>e.sides===20).map(e=>e.faces.length);
function riderLane(cmd,edition="2014"){
  const lane=castingLane(edition),{hero}=lane;
  Object.assign(hero,{class:cmd===bolt?"cleric":"bard",wis:18});
  hero.spells.prepared=["Guiding Bolt"];
  hero.spells.cantripsKnown=["Vicious Mockery"];
  return lane;
}
test("Guiding Bolt requires a hit and grants advantage only on the next attack, even a miss",()=>{
  for(const [edition,face,marked] of [["2014",1,false],["2014",12,true],["2024",12,false]]){
    const {b,a,hero,act}=riderLane(bolt,edition);
    const rolls=act({...bolt,tier:2},face);
    assert.equal(hasRider(a,"guiding_bolt"),marked);
    assert.equal(a.currentHp,face===1?100:70);
    assert.deepEqual(hero.spells.slotsUsed,{2:1});
    assert.deepEqual(d20s(rolls),[1]);
    if(!marked)continue;
    act("end");act("advance");
    assert.equal(b.phase,"player");
    const saved=JSON.parse(JSON.stringify(b));
    assert.deepEqual(d20s(act(bolt,1,saved)),[2]);
    assert.equal(hasRider(saved.frame.enemies[0],"guiding_bolt"),false);
    assert.deepEqual(hero.spells.slotsUsed,{1:1,2:1});
    act("end",1,saved);act("advance",1,saved);
    assert.equal(hasRider(saved.frame.enemies[0],"guiding_bolt"),false);
  }
});
test("Guiding Bolt expires at the end of the caster's following turn, also after readied release",()=>{
  for(const held of [true,false]){
    const {b,a,hero,act}=riderLane(bolt);
    if(held)act({kind:"readySpell",spell:bolt.spell,tier:1,range:25});
    else act(bolt);
    act("end");act("advance");
    if(held)act({kind:"opportunity",choice:"strike"});
    assert.equal(b.phase,"player");
    assert.equal(hasRider(a,"guiding_bolt"),true);
    assert.deepEqual(hero.spells.slotsUsed,{1:1});
    act("end");
    assert.equal(hasRider(a,"guiding_bolt"),false);
  }
});
test("Vicious Mockery checks hearing separately from sight, and a successful save negates both effects",()=>{
  for(const id of ["deafened","silenced","invisible","save"]){
    const {b,a,act}=riderLane(mock);
    if(id!=="save")a.conditions.push({id,name:id,duration:3,source:"other"});
    if(id==="invisible"){
      assert.throws(()=>act(mock,1),RangeError);
      assert.equal(b.frame.action,false);
    }else{
      assert.deepEqual(d20s(act(mock,id==="save"?20:1)),id==="save"?[1]:[]);
      assert.equal(b.frame.action,true);
    }
    assert.equal(hasRider(a,"vicious_mockery"),false);
    assert.equal(a.currentHp,100);
  }
});
test("Mockery penalizes the first opportunity attack, not the subsequent turn attack",()=>{
  const {b,a,act}=riderLane(mock);
  b.position.q=2;a.position.q=3;
  act(mock,1);
  assert.equal(a.currentHp,98);
  assert.ok(hasRider(a,"vicious_mockery"));
  const saved=JSON.parse(JSON.stringify(b));
  const leave={kind:"move",to:{q:1,r:0}};
  const departure=act(leave,1);
  assert.deepEqual(d20s(departure),[2]);
  assert.deepEqual(act(leave,1,saved),departure);
  assert.equal(hasRider(a,"vicious_mockery"),false);
  act("end");
  assert.deepEqual(d20s(act("advance",1)),[1]);
});
test("unused Mockery expires at target turn end, but a spell released during that turn survives until its next one",()=>{
  for(const held of [true,false]){
    const {b,a,act}=riderLane(mock);
    if(held)act({kind:"readySpell",spell:mock.spell,tier:0,range:25});
    else act(mock,1);
    act("end");act("advance");
    if(held)act({kind:"opportunity",choice:"strike"},1);
    assert.equal(b.phase,"player");
    assert.equal(hasRider(a,"vicious_mockery"),held);
    act("end");
    assert.deepEqual(d20s(act("advance",1)),[held?2:1]);
    assert.equal(hasRider(a,"vicious_mockery"),false);
  }
});


test("a fighter cleric gets only one advantaged roll across Extra Attack after Guiding Bolt",()=>{
  const {b,a,hero,act}=riderLane(bolt);
  hero.classFeatures={classLevels:{cleric:2,fighter:5}};
  a.position.q=5;
  act(bolt);
  act("end");act("advance",1);
  assert.equal(b.phase,"player");
  const strike={kind:"strike",target:"a"};
  assert.deepEqual(d20s(act(strike,1)),[2]);
  assert.deepEqual(d20s(act(strike,1)),[1]);
});

test("Vicious Mockery keeps preview damage dice and leaves the next attack unaffected",()=>{
  const {a,act}=riderLane(mock,"2024");
  const events=act(mock,1);
  assert.deepEqual(events.find(e=>e.sides===6).faces,[1,1]);
  assert.equal(hasRider(a,"vicious_mockery"),false);
});

function friendlySpell(spell,tier,edition="2014"){
  const {hero,b,ally,f}=example(edition);
  if(spell==="Bless")Object.assign(hero,{class:"cleric",wis:18});
  hero.spells.prepared=[spell];
  for(const [id,q,r] of [["second",1,0],["third",0,1]]){
    f.party.push({...ally,id,conditions:[],position:{q,r}});
    b.initiative.combatants.push({id,name:id,maxHp:100});
  }
  const cast=(targets,target=targets?.[0]??"player")=>castSpell(b,hero,
    {kind:"cast",spell,tier,target,targets},createResolver(()=>10));
  const recipients=()=>[{id:"player",conditions:f.conditions},...f.party].filter(a=>
    a.conditions.some(c=>c.id===spell.toLowerCase()&&c.source===hero.id&&c.spellLevel===tier)).map(a=>a.id);
  return {hero,b,f,cast,recipients};
}

test("2014 Bless and Invisibility respect exact recipients, tier limits and one concentration cost",()=>{
  for(const [spell,tier,targets] of [
    ["Bless",1,["third","ally"]],["Bless",1,["player","third","ally"]],
    ["Bless",2,["second","third","ally","player"]],
    ["Invisibility",2,["second"]],["Invisibility",3,["third","player"]],
    ["Invisibility",4,["third","ally","second"]]
  ]){
    const {hero,f,cast,recipients}=friendlySpell(spell,tier);
    cast(targets);
    assert.deepEqual(recipients().sort(),[...targets].sort());
    assert.deepEqual(f.focus,{spellName:spell.toLowerCase(),spellLevel:tier,roundsCast:0});
    assert.deepEqual(hero.spells.slotsUsed,{[tier]:1});
    assert.equal(f.action,true);
  }
});

test("illegal secondary allies leave the prior focus, slot and action intact",()=>{
  function invalid(spell,tier,targets,edit=()=>{},primary="player"){
    const {hero,b,f,cast}=friendlySpell(spell,tier);
    f.focus={spellName:"shield of faith",spellLevel:1,roundsCast:0};
    f.conditions.push({id:"shield_of_faith",name:"Shield of Faith",source:hero.id,duration:60,spellLevel:1});
    edit(b,f.party[1]);
    const before=structuredClone({b,hero});
    assert.throws(()=>cast(targets,primary),RangeError);
    assert.deepEqual({b,hero},before);
  }
  invalid("Invisibility",2,["player","second"]);
  invalid("Bless",1,["player","ally","second","third"]);
  for(const [spell,tier] of [["Bless",1],["Invisibility",3]]){
    for(const targets of [[],["second","player"],["player","player"],["player","a"],["player","absent"]])
      invalid(spell,tier,targets);
    invalid(spell,tier,["player","second"],(b,a)=>{a.currentHp=0;b.deathSaves={second:{dead:true}}});
    invalid(spell,tier,["player","second"],b=>{
      b.frame.focus={spellName:"conjure animals",spellLevel:3,roundsCast:0};
      b.summons={ids:["second"]};
    });
    invalid(spell,tier,["player","second"],(_,a)=>{a.position.q=spell==="Bless"?7:2});
  }
  invalid("Invisibility",3,["player","second"],b=>{
    b.frame.focus={spellName:"wall of force",spellLevel:5,roundsCast:0};
    b.spellZone={name:"wall of force",rounds:10,center:{q:-2,r:0}};
  });
  invalid("Bless",1,["player","second"],(b,a)=>{
    a.position.q=2;
    b.sight={q:-1,r:0,rows:["..#."]};
  });
});

test("legacy targeting remains available and 2024 preview rejects the 2014 recipient list",()=>{
  for(const spell of ["Bless","Invisibility"]){
    for(const edition of ["2014","2024"]){
      const {cast,recipients}=friendlySpell(spell,3,edition);
      if(edition==="2024")assert.throws(()=>cast(["player","second"]),RangeError);
      cast();
      assert.deepEqual(recipients(),spell==="Bless"?["player","ally","second","third"]:["player"]);
    }
  }
});
