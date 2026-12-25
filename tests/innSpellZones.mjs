// node --import tsx tests/innSpellZones.mjs
import assert from "node:assert/strict";
import {runActor} from "../server/actorTurns.ts";
import {resolvePlayerAction} from "../server/playerActions.ts";
import {castZone,moveZone,zoneStart,zoneEnd,zoneEnter} from "../server/spellZones.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {thunderwavePush} from "../server/areaDamage.ts";
import {stopFocus} from "../server/battleSpells.ts";
import {specialAttack} from "../server/shove.ts";

const at=(q,r=0)=>({q,r});
const rolls=(save=1)=>createResolver(s=>s===20?save:3);
function setup(){
  const hero={id:"pc",name:"Ava",class:"druid",race:"human",level:6,str:16,wis:18,int:18,con:10,dex:10,inventory:[],
    spells:{prepared:["Moonbeam","Cloud of Daggers","Flaming Sphere"],cantripsKnown:["Create Bonfire"],
      slotsMax:{1:4,2:3,3:3},slotsUsed:{}}};
  const actor=(id,q)=>({id,position:at(q),conditions:[],currentHp:50,temporaryHp:0});
  const ally=actor("companion-thrain-ironforge",5),enemy=actor("enemy",3);
  const f={party:[ally],enemies:[enemy],conditions:[],hp:50,temp:0,bonus:false,action:false};
  const b={rules:{edition:"2014"},position:at(0),levels:[6],maxHp:50,slots:0,frame:f,round:1,
    monsters:[{id:"enemy",name:"Goblin",template:"goblin",ac:12,maxHp:50}],
    initiative:{combatants:["player","enemy",ally.id].map(id=>({id,name:id,maxHp:50}))}};
  const terrain=Object.fromEntries(Array.from({length:21},(_,q)=>[q+",0",5]));
  const cast=(spell,tier,q=3)=>resolvePlayerAction(b,hero,
    {kind:"cast",spell,tier,target:"ground",center:at(q)},s=>s===20?1:3,terrain);
  const install=(spellName,tier,q=3,rounds=10)=>{
    f.focus={spellName,spellLevel:tier,roundsCast:0};
    castZone(b,hero,rolls(),spellName,tier,15,at(q),rounds);
  };
  return {b,hero,f,ally,enemy,cast,install,terrain};
}
{
  const {b,hero,enemy,f,install}=setup(),r=rolls();
  install("moonbeam",3);
  assert.equal(enemy.currentHp,50);
  assert.throws(()=>moveZone(b,hero,r,at(2)),/later turn/);
  zoneStart(b,hero,r,"enemy");
  zoneStart(b,hero,r,"enemy");
  assert.equal(enemy.currentHp,41);
  enemy.position=at(2);
  zoneEnter(b,hero,r,"enemy",at(3));
  assert.equal(enemy.currentHp,41);
  zoneEnter(b,hero,r,"enemy",at(1));
  assert.equal(enemy.currentHp,32);
  zoneEnter(structuredClone(b),hero,r,"enemy",at(1));
  assert.equal(r.events.filter(e=>e.kind==="roll"&&e.sides===10).length,2);
  b.round++;
  zoneStart(b,hero,r,"player");
  assert.throws(()=>moveZone(b,hero,r,at(16)),/60 feet/);
  assert.equal(f.action,false);
  moveZone(b,hero,r,at(2));
  assert.equal(f.action,true);
  assert.equal(enemy.currentHp,32);
  assert.throws(()=>moveZone(b,hero,r,at(3)),/action/);
  zoneStart(b,hero,rolls(20),"enemy");
  assert.equal(enemy.currentHp,28);
}
{
  const {b,hero,f,enemy,ally,install}=setup(),r=rolls();
  install("create bonfire",0);
  assert.equal(enemy.currentHp,44);
  zoneStart(b,hero,r,"enemy");
  assert.equal(enemy.currentHp,44);
  zoneEnd(b,hero,r,"enemy");
  zoneEnd(b,hero,r,"enemy");
  assert.equal(enemy.currentHp,38);
  zoneStart(b,hero,r,ally.id);
  ally.position=at(3);
  zoneEnter(b,hero,r,ally.id,at(4));
  zoneEnter(b,hero,r,ally.id,at(4));
  zoneEnd(b,hero,r,ally.id);
  assert.equal(ally.currentHp,38);
  b.position=at(3);f.temp=3;
  zoneEnter(b,hero,r,"player",at(2));
  assert.equal(f.hp,47);
  assert.equal(b.spellZone,undefined);
  assert.equal(f.focus,undefined);
}
{
  const {b,f,hero,install}=setup(),r=rolls();
  install("moonbeam",2,3,1);
  b.round++;
  zoneStart(b,hero,r,"player");
  assert.equal(f.focus,undefined);
  assert.equal(b.spellZone,undefined);
}
{
  const {b,hero,enemy,terrain,install}=setup();
  enemy.position=at(1);
  install("moonbeam",2);
  const faces=[20,1,3,3,1];
  specialAttack(b,terrain,hero,{kind:"shove",mode:"push",target:"enemy"},()=>faces.shift());
  assert.deepEqual(enemy.position,at(2));
  assert.equal(enemy.currentHp,44);
}
{
  const {b,hero,enemy,install,terrain}=setup();
  enemy.position=at(1);
  install("moonbeam",2);
  thunderwavePush(b,terrain,new Set(["enemy"]),rolls(),hero);
  assert.deepEqual(enemy.position,at(3));
  assert.equal(enemy.currentHp,44);
}
{
  const {b,hero,enemy,cast,f}=setup();
  cast("Moonbeam",3);
  assert.equal(enemy.currentHp,50);
  assert.equal(f.focus.spellName,"moonbeam");
  assert.equal(hero.spells.slotsUsed[3],1);
  zoneStart(b,hero,rolls(),"enemy");
  assert.equal(enemy.currentHp,41);
  stopFocus(b,hero.id);
  assert.equal(b.spellZone,undefined);
}
{
  const {b,hero,enemy,cast}=setup();
  hero.class="wizard";
  cast("Cloud of Daggers",3,2);
  assert.equal(enemy.currentHp,50);
  enemy.position=at(2);
  const r=rolls();
  zoneEnter(b,hero,r,"enemy",at(3));
  assert.equal(enemy.currentHp,32);
  zoneStart(b,hero,r,"enemy");
  assert.equal(enemy.currentHp,14);
  assert.deepEqual(r.events.filter(e=>e.kind==="roll").map(e=>e.sides),[4,4]);
}
{
  const {b,enemy,cast}=setup();
  cast("Create Bonfire",0);
  assert.equal(enemy.currentHp,44);
  assert.equal(b.spellZone.rounds,10);
}
{
  // Replay a saved battle through actual initiative. A fatal start-of-turn
  // trigger must prevent the goblin from taking any actions.
  const {b,hero,enemy,cast,terrain}=setup();
  enemy.currentHp=1;
  b.phase="others";
  b.initiative.currentIndex=1;
  b.initiative.combatants[1].type="enemy";
  cast("Moonbeam",2);
  const resumed=structuredClone(b);
  runActor(resumed,terrain,hero,{kind:"advance"},()=>1);
  assert.equal(resumed.frame.enemies[0].currentHp,0);
  assert.equal(resumed.phase,"won");
  assert.equal(resumed.frame.hp,50);
}
{
  const {b,hero,enemy,install}=setup();
  install("moonbeam",2);
  delete b.frame.focus;
  zoneStart(b,hero,rolls(),"enemy");
  assert.equal(b.spellZone,undefined);
  assert.equal(enemy.currentHp,50);
}
{
  const {b,hero,cast}=setup();
  b.rules.edition="2024";
  assert.throws(()=>cast("Moonbeam",2));
  assert.equal(b.spellZone,undefined);
  assert.deepEqual(hero.spells.slotsUsed,{});
}
{
  const {b,hero,enemy,cast,f,terrain}=setup();
  f.focus={spellName:"blur",roundsCast:0,spellLevel:2};
  for(const q of [0,3,5])assert.throws(()=>cast("Flaming Sphere",3,q),/unoccupied/);
  assert.equal(f.focus.spellName,"blur");
  assert.deepEqual(hero.spells.slotsUsed,{});
  assert.equal(f.action,false);
  cast("Flaming Sphere",3,1);
  assert.equal(f.action,true);
  assert.equal(f.bonus,false);
  assert.equal(enemy.currentHp,50);
  moveZone(b,hero,rolls(),at(3),terrain);
  assert.equal(f.bonus,true);
  assert.equal(enemy.currentHp,41);
  assert.deepEqual(b.spellZone.center,at(2));
  assert.throws(()=>moveZone(b,hero,rolls(),at(3),terrain),/bonus action/);
  zoneStart(b,hero,rolls(),"enemy");
  zoneEnter(b,hero,rolls(),"enemy",at(4));
  assert.equal(enemy.currentHp,41);
  zoneEnd(b,hero,rolls(20),"enemy");
  zoneEnd(b,hero,rolls(20),"enemy");
  assert.equal(enemy.currentHp,37);
}
{
  const {b,hero,enemy,ally,cast,f,terrain}=setup();
  cast("Flaming Sphere",2,1);
  assert.throws(()=>moveZone(b,hero,rolls(),at(8),terrain),/30 feet/);
  assert.throws(()=>moveZone(b,hero,rolls(),at(4),terrain),/clear path/);
  assert.throws(()=>moveZone(b,hero,rolls(),at(3),{"3,0":5}),/clear path/);
  assert.equal(f.bonus,false);
  assert.deepEqual(b.spellZone.center,at(1));
  Object.assign(terrain,{"2,1":5,"3,1":5});
  moveZone(b,hero,rolls(),at(4),terrain);
  assert.deepEqual(b.spellZone.center,at(4));
  assert.equal(enemy.currentHp,50);
  zoneStart(b,hero,rolls(),ally.id);
  zoneEnd(b,hero,rolls(),ally.id);
  assert.equal(ally.currentHp,44);
}
{
  const {b,hero,cast,f}=setup();
  cast("Flaming Sphere",2,1);
  zoneEnd(b,hero,rolls(),"player");
  assert.equal(f.hp,44);
  assert.equal(f.focus,undefined);
  assert.equal(b.spellZone,undefined);
}
console.log("Inn 2014 concentration hazards, save timing, upcasts, forced entry, expiration and Moonbeam relocation passed");

import {spellLight,litOrInRange} from "../shared/rulesEngine/cover.ts";
import {sees,observer} from "../server/battleVision.ts";
{
  const {b,install,hero}=setup();
  b.sight={q:0,r:0,rows:["....................."],dark:{playerRange:0,lights:[]}};
  const target=b.frame.enemies[0];
  assert.equal(sees(b,observer(b),target),false);
  install("moonbeam",2,4);
  assert.equal(sees(b,observer(b),target),true);
  assert.equal(litOrInRange(spellLight(b),at(0),at(6)),false);
  install("flaming sphere",2,11);
  assert.equal(sees(b,observer(b),target),true);
  assert.equal(litOrInRange(spellLight(b),at(0),at(2)),false);
  b.spellZone.center=at(12);
  assert.equal(sees(b,observer(b),target),false);
  stopFocus(b,hero.id);
  assert.equal(spellLight(b),b.sight);
  assert.deepEqual(b.sight.dark.lights,[]);
}

import test from "node:test";
import {leaveZone,enterZone} from "../server/zoneTravel.ts";
import {crossesForce} from "../shared/rulesEngine/cover.ts";
import {spikeCost} from "../server/spellZones.ts";
function road(){
  const s=setup();
  Object.assign(s.b,{origin:at(11,9),quest:"road",salt:"seed",zone:"woods"});
  return s;
}
test("Wall of Force stays on its world edges when a returning fight has a new origin",()=>{
  const {b,install}=road();
  install("wall of force",5,3,100);
  b.spellZone.wall={shape:"panels",direction:0,count:3};
  const saved=leaveZone(b,1000),next=road().b;
  next.origin=at(12,8);
  enterZone(next,"pc",saved,5500,rolls());
  assert.deepEqual(next.spellZone.center,at(2,1));
  assert.ok(crossesForce(next,at(2,1),at(2,2)));
  assert.equal(next.spellZone.elapsedMs,4500);
  assert.equal(leaveZone(next,5500).until,saved.until);
  const later=road().b;
  enterZone(later,"pc",leaveZone(next,5500),7500,rolls());
  assert.equal(later.spellZone.rounds,99);
  assert.equal(later.spellZone.elapsedMs,500);
  assert.equal(leaveZone(later,7500).until,saved.until);
});
test("Fixed areas never transfer to another map, invalid saves, preview or a second concentration",()=>{
  const {b,install}=road();
  install("fog cloud",3,3,600);
  const saved=leaveZone(b,0);
  for(const change of [x=>x.zone="elsewhere",x=>x.levels=[4],x=>x.quest="other",x=>x.salt="other",
    x=>x.frame.hp=0,x=>x.rules.edition="2024",x=>x.frame.focus={spellName:"bless"}]){
    const next=road().b;
    change(next);
    enterZone(next,"pc",saved,1,rolls());
    assert.equal(next.spellZone,undefined);
  }
  for(const bad of [{tier:0},{until:0},{until:12345},{until:99999*6000},{wall:{shape:"panels",direction:0,count:100}}]){
    const next=road().b;
    enterZone(next,"pc",{...saved,...bad},1,rolls());
    assert.ok(!next.spellZone&&!next.frame.focus);
  }
  delete b.frame.focus;
  assert.equal(leaveZone(b,0),undefined);
});
test("Spirit Guardians travels with its caster and keeps original protection and damage type",()=>{
  const {b,install,ally}=road();
  install("spirit guardians",3,0,100);
  b.spellZone.exempt=[ally.id,"inn-mount"];
  b.spellZone.damageType="necrotic";
  const s=road(),r=rolls();
  s.b.zone="other";
  s.b.position=at(4);
  s.f.party.unshift({...s.ally,id:"companion-new"});
  enterZone(s.b,"pc",leaveZone(b,0),6000,r);
  assert.deepEqual(s.b.spellZone.center,at(4));
  assert.deepEqual(s.b.spellZone.exempt,[ally.id]);
  assert.equal(s.b.spellZone.damageType,"necrotic");
  assert.equal(s.enemy.currentHp,50);
  zoneStart(s.b,s.hero,r,s.enemy.id);
  zoneStart(s.b,s.hero,r,s.enemy.id);
  assert.equal(s.enemy.currentHp,41);
  zoneStart(s.b,s.hero,r,ally.id);
  assert.equal(s.ally.currentHp,50);
});
test("Entering prior terrain never repeats Entangle or Call Lightning's casting effects",()=>{
  for(const [name,tier,rounds] of [["entangle",1,10],["call lightning",3,100],["darkness",2,100],["fog cloud",1,600]]){
    const {b,f}=road(),s=road(),r=rolls();
    f.focus={spellName:name,spellLevel:tier,roundsCast:1};
    b.spellZone={name,tier,center:at(3),dc:15,rounds,entered:["enemy"]};
    enterZone(s.b,"pc",leaveZone(b,0),6000,r);
    assert.equal(s.b.spellZone.rounds,rounds-1);
    assert.deepEqual(s.b.spellZone.entered,[]);
    assert.ok(!r.events.some(e=>e.kind==="roll"));
    assert.equal(s.enemy.currentHp,50);
    if(name==="entangle")assert.equal(spikeCost(s.b,at(3),5),10);
  }
});
test("Spike Growth preserves witnesses but new arrivals must notice already disguised terrain",()=>{
  const {b,install,ally}=road(),s=road(),r=rolls();
  install("spike growth",2,2,100);
  const saved=leaveZone(b,0);
  assert.deepEqual(saved.aware,[ally.id]);
  enterZone(s.b,"pc",saved,6000,r);
  assert.deepEqual(s.b.spellZone.unaware,["enemy"]);
  assert.equal(r.events.filter(e=>e.kind==="roll").length,1);
});

test("A carried area at the hero's feet resolves on the correct boundary once, without recasting or losing a round",()=>{
  for(const [name,tier,start,end] of [
    ["cloud of daggers",2,12,0],["moonbeam",2,3,0],["flaming sphere",2,0,3],
    ["create bonfire",0,0,0],["hunger of hadar",3,6,0]
  ]){
    const {b,f}=road(),s=road(),r=rolls(20);
    f.focus={spellName:name,spellLevel:tier,roundsCast:1};
    b.spellZone={name,tier,dc:15,center:at(0),rounds:10,entered:["player"]};
    enterZone(s.b,s.hero.id,leaveZone(b,0),3000,r);
    assert.equal(s.f.hp,50);
    zoneStart(s.b,s.hero,r,"player",true);
    zoneStart(s.b,s.hero,r,"player",true);
    assert.equal(s.f.hp,50-start,name);
    assert.equal(s.b.spellZone.rounds,10);
    zoneEnd(s.b,s.hero,r,"player");
    zoneEnd(s.b,s.hero,r,"player");
    assert.equal(s.f.hp,50-start-end,name);
    assert.equal(leaveZone(s.b,3000).until,60000);
  }
});
test("Cloud of Daggers can break its own concentration on opening damage",()=>{
  const {b,install}=road(),s=road(),r=rolls();
  install("cloud of daggers",2,0,10);
  enterZone(s.b,"pc",leaveZone(b,0),1,r);
  zoneStart(s.b,s.hero,r,"player",true);
  assert.equal(s.f.hp,38);
  assert.ok(!s.b.spellZone&&!s.f.focus);
});
test("Web holes and a burning cell move with the map, fire ages independently and holes do not restrain",()=>{
  const {b,install}=road(),s=road(),r=rolls(20);
  install("web",2,1,600);
  b.spellZone.burning={"1,0":{round:1,index:0}};
  b.spellZone.burned=["2,0"];
  s.b.origin=at(12,9);
  enterZone(s.b,"pc",leaveZone(b,1000),4300,r);
  assert.deepEqual(s.b.spellZone.burned,["1,0"]);
  assert.equal(s.b.spellZone.burning["0,0"].elapsedMs,3300);
  zoneStart(s.b,s.hero,r,"player",true);
  assert.equal(s.f.hp,44);
  const last=road();
  last.b.origin=at(12,9);
  enterZone(last.b,"pc",leaveZone(s.b,4300),7000,rolls());
  assert.deepEqual(last.b.spellZone.burned.sort(),["0,0","1,0"]);
  assert.ok(!last.b.spellZone.burning);
  zoneStart(last.b,last.hero,rolls(),"player",true);
  assert.equal(last.f.hp,50);
  assert.deepEqual(last.f.conditions,[]);
});

function sacredWatch(){
  const scene=setup();
  scene.b.initiative.currentIndex=0;
  scene.ally.position=at(8);
  const g={id:"watch-1",cells:[at(6),at(5),at(5,1)],dc:15,tier:4,rounds:4800,dealt:0};
  scene.b.guardians=[g];
  return {...scene,g};
}
test("Guardian of Faith triggers from any occupied hex on movement inside its reach, once per creature on each active turn",()=>{
  const {b,hero,enemy,ally,g}=sacredWatch();
  const fail=createResolver(()=>assert.fail("no movement trigger"));
  zoneStart(b,hero,fail,enemy.id);
  zoneEnd(b,hero,fail,enemy.id);
  zoneEnter(b,hero,fail,enemy.id,at(3));
  zoneEnter(b,hero,fail,enemy.id,at(2),true);
  zoneEnter(b,hero,fail,ally.id,at(9));
  assert.equal(g.dealt,0);
  zoneEnter(b,hero,rolls(),enemy.id,at(4));
  assert.equal(enemy.currentHp,30);
  assert.equal(g.dealt,20);
  const copy=JSON.parse(JSON.stringify(b));
  const moved=copy.frame.enemies[0];
  moved.position=at(4);
  zoneEnter(copy,hero,fail,moved.id,at(3));
  const another={...moved,id:"second",position:at(5,-1)};
  copy.frame.enemies.push(another);
  copy.monsters.push({...copy.monsters[0],id:another.id});
  zoneEnter(copy,hero,rolls(20),another.id,at(4,-1));
  assert.equal(another.currentHp,20);
  copy.initiative.currentIndex=1;
  moved.position=at(3);
  zoneEnter(copy,hero,rolls(20),moved.id,at(4));
  assert.equal(moved.currentHp,20);
  assert.equal(copy.guardians[0].dealt,40);
});
test("Guardian of Faith resolves forced movement beside a concentration hazard and never on a preview step",()=>{
  for(const mode of ["shove","thunderwave","preview"]){
    const {b,hero,enemy,g,terrain,install}=sacredWatch();
    enemy.position=at(2);
    if(mode==="shove"){
      b.position=at(1);
      const faces=[20,1,1];
      specialAttack(b,terrain,hero,{kind:"shove",mode:"push",target:enemy.id},()=>faces.shift());
      assert.deepEqual(enemy.position,at(3));
      assert.equal(enemy.currentHp,30);
    }else if(mode==="thunderwave"){
      install("spike growth",2,3);
      thunderwavePush(b,terrain,new Set([enemy.id]),rolls(),hero);
      assert.deepEqual(enemy.position,at(4));
      assert.equal(enemy.currentHp,50-20-12);
      assert.equal(g.dealt,20);
      assert.equal(b.frame.focus.spellName,"spike growth");
    }else{
      b.rules.edition="2024";
      enemy.position=at(3);
      zoneEnter(b,hero,rolls(),enemy.id,at(2));
      assert.equal(g.dealt,0);
      assert.equal(enemy.currentHp,50);
    }
  }
});
test("Guardian of Faith counts post-save and post-mitigation radiant damage before temporary HP, even on its last hit",()=>{
  const {b,hero,enemy,g}=sacredWatch();
  const def=b.monsters[0];
  const step=face=>{
    b.round++;
    const r=rolls(face);
    zoneEnter(b,hero,r,enemy.id,at(2));
    return r.events;
  };
  enemy.temporaryHp=25;
  def.immunities=["radiant"];
  step(1);
  assert.equal(g.dealt,0);
  def.immunities=[];
  def.resistances=["radiant"];
  step(20);
  assert.equal(g.dealt,5);
  assert.equal(enemy.temporaryHp,20);
  step(1);
  assert.equal(g.dealt,15);
  def.resistances=[];
  def.vulnerabilities=["radiant"];
  step(1);
  assert.equal(g.dealt,55);
  assert.equal(enemy.currentHp,20);
  def.vulnerabilities=[];
  const events=step(20);
  assert.equal(g.dealt,65);
  assert.equal(enemy.currentHp,10);
  assert.ok(!b.guardians);
  assert.ok(events.some(e=>e.message?.includes("vanishes")));
  assert.deepEqual(step(1),[]);
});
test("Guardian of Faith respects total cover and uses the actual monster save with the clearest applicable cover",()=>{
  for(const [tile,expected] of [["#",0],["2",10],[".",20]]){
    const {b,hero,g,enemy}=sacredWatch();
    b.monsters[0].template="bandit_captain";
    b.sight={q:0,r:0,rows:["...."+tile+"....."]};
    zoneEnter(b,hero,rolls(8),enemy.id,at(2)); // 8 + 5 Dex + cover against 15
    assert.equal(g.dealt,expected,tile);
  }
  const {b,hero,enemy,g}=sacredWatch();
  b.frame.focus={spellName:"wall of force",spellLevel:5,roundsCast:1};
  b.spellZone={name:"wall of force",center:at(5),wall:{shape:"sphere",radius:5},rounds:90};
  zoneEnter(b,hero,rolls(),enemy.id,at(2));
  assert.equal(g.dealt,0);
});
test("overlapping Guardians of Faith apply only the strongest DC, favor the newest on a tie and preserve spent triggers",()=>{
  for(const newest of [true,false]){
    const {b,hero,g,enemy}=sacredWatch();
    const second={...g,id:"watch-2",dc:newest?15:14,cells:[at(4,1),at(3,1),at(3,2)]};
    b.guardians.push(second);
    const r=rolls(1);
    zoneEnter(b,hero,r,enemy.id,at(2));
    enemy.position=at(4);
    zoneEnter(b,hero,r,enemy.id,at(3));
    assert.equal(enemy.currentHp,30);
    assert.deepEqual([g.dealt,second.dealt],newest?[0,20]:[20,0]);
    assert.equal(r.events.filter(e=>e.kind==="save").length,1);
  }
});
