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
