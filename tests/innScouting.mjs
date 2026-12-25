import assert from "node:assert/strict";
import {advanceBattle} from "../server/battleEngine.ts";
import {featureOptions} from "../server/innFeatures.ts";
import {recoverAbilities} from "../shared/rulesEngine/abilities.ts";
import {sing,songDie} from "../shared/rulesEngine/songOfRest.ts";
import {detectHidden} from "../server/scoutFeatures.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {command} from "../shared/rulesEngine/battle.ts";

function scenario(cls="ranger",level=14){
  const hero={class:cls,level,name:"Mira",id:"mira",str:12,dex:18,int:14,wis:12,con:12,cha:10,race:"human",
    skills:{arcana:{proficient:true},stealth:{proficient:true}},
    inventory:[{type:"weapon",name:"Longbow",damage:"1d8 piercing",equipped:true}],
    classFeatures:{selectedOptions:{favoredEnemy:"humanoid",favoredTerrain:"forest"}},
    spells:{slotsMax:{"1":2},slotsUsed:{}}};
  const b={id:"enc",levels:[level],revision:0,round:1,phase:"player",rules:{edition:"2014"},biome:"forest",
    nearbyTypes:["undead","beast","fiend","undead"],sight:{q:0,r:0,rows:[".5..","...."]},
    frame:{hp:30,action:false,conditions:[],bonus:false,party:[],enemies:[{id:"g",position:{q:3,r:0},currentHp:100,temporaryHp:0,conditions:[]}]},
    position:{q:0,r:0},movement:0,maxHp:35,slots:0,monsters:[{template:"goblin",name:"Goblin",id:"g",maxHp:100,ac:13}],
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player"},{id:"g",type:"enemy"}]}};
  const act=(c,face=12)=>advanceBattle(b,{"0,0":5,"0,1":5},hero,command.parse(typeof c==="string"?{kind:"feature",id:"scout:"+c}:c),n=>Math.min(n,face));
  return {b,hero,act};
}
{
  const {b,act}=scenario("fighter");
  assert.throws(()=>act("quick"),/unavailable/);
  b.sight.rows[0]="....";
  assert.throws(()=>act("hide"),/sight/);
  b.sight.rows[0]=".5..";
  act("hide",7);
  assert.ok(b.effects.hidden&&b.frame.action&&!b.frame.bonus);
  assert.equal(detectHidden(b,"g",createResolver(()=>1)),false);
  assert.equal(detectHidden(b,"g",createResolver(()=>20)),true);
  assert.ok(!b.effects.hidden);
}
for(const cls of ["rogue","ranger"]){
  const {b,act}=scenario(cls);
  act("quick");
  assert.ok(b.effects.hidden&&b.frame.bonus&&!b.frame.action);
  const hit=act({kind:"strike",target:"g"});
  assert.equal(hit.events.find(e=>e.sides===20).faces.length,2);
  assert.ok(!b.effects.hidden);
}
{
  const {b,hero,act}=scenario();
  const result=act("study:g"),roll=result.events.find(e=>e.kind==="roll");
  assert.equal(roll.faces.length,2);
  assert.equal(roll.bonus,12);
  assert.ok(!featureOptions(hero,b).some(x=>x.id==="scout:study:g"));
  assert.ok(b.frame.action);
}
{
  const {act,hero,b}=scenario();
  const events=act("sense:1").events;
  assert.ok(events.some(e=>e.message?.includes("undead, fiend")&&!e.message.includes("beast")));
  assert.equal(hero.spells.slotsUsed[1],1);
  assert.throws(()=>act("sense:1"),/spent/);
  assert.equal(hero.spells.slotsUsed[1],1);
  assert.equal(b.effects.awareness,11);
}
{
  const {b,act}=scenario();
  for(let i=1;i<=10;i++){
    b.round=i;b.frame.action=false;
    act("camouflage");
  }
  assert.equal(b.effects.camouflage,10);
  assert.equal(act("quick").events[0].bonus,19);
  act({kind:"move",to:{q:0,r:1}});
  assert.ok(!b.effects.camouflage);
}
{
  const used={features:{channelDivinity:1,wildShape:2,bardicInspiration:2,divineIntervention:7,indomitable:2,divineSense:1,cleansingTouch:1}};
  const short=recoverAbilities(used,false,"2014",4);
  assert.equal(short.features.bardicInspiration,2);
  assert.equal(short.features.wildShape,undefined);
  assert.equal(short.features.channelDivinity,undefined);
  assert.equal(recoverAbilities(used,false,"2014",5).features.bardicInspiration,undefined);
  assert.deepEqual(recoverAbilities(used,true,"2014",4).features,{divineIntervention:6});
  assert.deepEqual([1,2,9,13,17].map(n=>songDie(n,"2014")),[0,6,8,10,12]);
  const member={spent:2,currentHp:4,maxHp:8};
  assert.equal(sing(1,member,6,n=>n).currentHp,8);
  assert.equal(sing(2,member,6,()=>assert.fail()),member);
}
console.log("Hide, Vanish, stealth, camouflage, awareness, favored checks, rest pools and Song of Rest passed");

{
  const {b}=scenario();
  b.frame.focus={spellName:"web",spellLevel:2,roundsCast:0};
  b.spellZone={name:"web",tier:2,center:{...b.position},entered:[],rounds:10,dc:13};
  b.effects={hidden:10};
  b.frame.conditions=[{id:"hidden",source:"mira",duration:-1,name:"Hidden"}];
  const faces=[18,2];
  assert.equal(detectHidden(b,"g",createResolver(()=>faces.shift())),false);
  assert.equal(faces.length,0);
  b.spellZone.burned=["0,0"];
  assert.equal(detectHidden(b,"g",createResolver(()=>18)),true);
}

import test from "node:test";
import {attackVision,observer,sees,syncSight} from "../server/battleVision.ts";
import {illumination,spellLight} from "../shared/rulesEngine/cover.ts";

const torch={q:5,r:0,radius:8,bright:4};
function searchScenario(template,lights=[],edition="2014"){
  const {b,hero,act}=scenario("rogue",2);
  b.monsters[0].template=template;
  b.sight.dark={playerRange:0,lights};
  b.sight.rows=[".5.........."];
  b.rules.edition=edition;
  const foe=b.frame.enemies[0];
  function search(faces=[18,2],dc=10){
    b.effects={hidden:dc};
    b.frame.conditions=[{id:"hidden",source:"mira",duration:-1,name:"Hidden"}];
    const r=createResolver(()=>faces.shift());
    const found=detectHidden(b,foe.id,r);
    return {found,roll:r.events.find(e=>e.kind==="roll")};
  }
  return {b,hero,act,foe,search};
}
test("dim visual checks reduce passive Perception by five and disadvantage Search, never attacks",()=>{
  for(const [template,lights,penalty] of [
    ["bandit",[torch],true],["bandit",[{...torch,q:4}],false],
    ["goblin",[],true],["goblin",[torch],false]
  ]){
    const {b,act,foe,search}=searchScenario(template,lights);
    assert.ok(attackVision(b,foe,observer(b)).attackerSees);
    act("hide",1); // +6 Dexterity and proficiency, total 7
    assert.equal(!!b.effects.hidden,penalty);
    const {roll,found}=search();
    assert.equal(roll.faces.length,penalty?2:1);
    assert.equal(found,!penalty);
  }
});
test("overlapping light takes the brightest unobstructed source and respects the exact radius",()=>{
  const {b,hero}=searchScenario("bandit",[torch]);
  const at=q=>illumination(spellLight(b),{q,r:0});
  assert.equal(at(0),"dim");
  b.sight.dark.lights.push({q:2,r:0,bright:2,radius:4});
  assert.equal(at(0),"bright");
  b.sight.rows=[".#.........."];
  assert.equal(at(0),"dark");
  hero.inventory=[{name:"Torch",equipped:true},{name:"Lamp",equipped:true}];
  syncSight(b,hero);
  b.sight.rows=["............"];
  b.sight.dark.lights=[];
  assert.deepEqual([at(0),at(4),at(5),at(9),at(10)],["bright","bright","dim","dim","dark"]);
});
test("poison, Web and dim light do not stack, and darkvision never negates Web",()=>{
  const {b,foe,search}=searchScenario("goblin");
  b.frame.focus={spellName:"web"};
  b.spellZone={name:"web",tier:2,center:b.position,entered:[],rounds:10,dc:13};
  foe.conditions.push({id:"poisoned",duration:3});
  const {roll}=search();
  assert.equal(roll.faces.length,2);
  assert.match(roll.name,/Web.*dim light.*poisoned/);
  foe.conditions=[];
  b.sight.dark.lights=[torch];
  assert.equal(search().roll.faces.length,2);
});
test("a blind search can locate by sound without granting sight, or fails when hearing is lost",()=>{
  const {b,foe,search}=searchScenario("bandit");
  assert.ok(search().found);
  assert.equal(sees(b,foe,observer(b)),false);
  foe.conditions.push({id:"deafened",duration:1});
  assert.deepEqual(search([]),{found:false,roll:undefined});
  b.monsters[0].template="wolf";
  assert.ok(search([1,14]).found); // keen smell
});
test("blindsight can locate a hidden creature but does not skip discovery, ties keep hiding",()=>{
  const {b,foe,search}=searchScenario("spider");
  foe.position.q=2;
  const {roll,found}=search([10]);
  assert.equal(roll.faces.length,1);
  assert.equal(found,false);
  assert.equal(sees(b,foe,observer(b)),false);
  assert.ok(search([11]).found);
  assert.ok(sees(b,foe,observer(b)));
  assert.equal(searchScenario("bandit",[torch],"2024").search([10]).found,true);
});

test("Feral Senses removes only unseen attack disadvantage, even on a resumed ranger turn",()=>{
  for(const [level,edition,expert] of [[17,"2014",false],[18,"2014",true],[18,"2024",false]]){
    const {b,hero,act}=scenario("ranger",level);
    b.rules.edition=edition;
    b.sight.rows[0]="....";
    const foe=b.frame.enemies[0];
    foe.conditions=[{id:"invisible",duration:2,source:"g",name:"Invisible"}];
    const result=act({kind:"strike",target:"g"},4);
    const rolled=result.events.find(e=>e.sides===20);
    assert.equal(rolled.faces.length,expert?1:2);
    assert.equal(rolled.name.includes("Feral Senses"),expert);
    assert.equal(sees(b,observer(b),foe),false);
    assert.equal(attackVision(b,observer(b),foe).attackerSees,false);
    assert.ok(!featureOptions(hero,b).some(o=>o.id==="scout:study:g"));
  }
});

test("Elusive checks rogue levels, incapacity and defender identity without granting sight",()=>{
  const {b,hero}=scenario("rogue",18);
  const foe=b.frame.enemies[0];
  foe.conditions=[{id:"invisible",duration:2}];
  const attack=(to,own=[])=>{
    const r=createResolver(()=>4);
    r.attack({...attackVision(b,foe,to),actor:"Foe",weapon:"Dagger",target:"Hero",ac:16,
      close:true,attacker:own,defender:to.conditions,mods:[],advantages:["Pack Tactics"]});
    return r.events.find(e=>e.sides===20);
  };
  syncSight(b,hero);
  assert.equal(attack(observer(b)).faces.length,1);
  assert.match(attack(observer(b)).name,/Elusive/);
  assert.equal(sees(b,observer(b),foe),false);
  assert.match(attack(observer(b),[{id:"poisoned",duration:1}]).name,/disadvantage/);
  b.frame.conditions=[{id:"stunned",duration:1}];
  assert.equal(attack(observer(b)).faces.length,2);
  b.frame.conditions=[];
  syncSight(b,{...hero,classFeatures:{classLevels:{rogue:17,fighter:1}}});
  assert.equal(attack(observer(b)).faces.length,2);
  assert.equal(attack({...observer(b),id:"companion-pip-nimblefingers"}).faces.length,1);
  b.rules.edition="2024";
  syncSight(b,hero);
  assert.equal(attack(observer(b)).faces.length,2);
});
