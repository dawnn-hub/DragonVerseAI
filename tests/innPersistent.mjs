// node --import tsx tests/innPersistent.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {resolvePlayerAction} from "../server/playerActions.ts";
import {spikeTerrain,spikeCost,moveZone,zoneStart,zoneEnd,zoneEnter,zonePath} from "../server/spellZones.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {stopFocus} from "../server/battleSpells.ts";

const at=(q,r=0)=>({q,r});
const die=s=>s===20?1:3;
const spirit={kind:"cast",spell:"Spirit Guardians",tier:4,target:"player"};
const call={kind:"cast",spell:"Call Lightning",tier:4,target:"ground",center:at(3)};
function setup(cls="cleric"){
  const hero={id:"pc",name:"Ava",class:cls,race:"human",level:8,str:16,wis:18,int:18,con:10,dex:10,inventory:[],
    spells:{prepared:["Spirit Guardians","Call Lightning","Hold Person","Spike Growth"],slotsMax:{3:3,4:2},slotsUsed:{}}};
  const actor=(id,q)=>({id,position:at(q),conditions:[],currentHp:50,temporaryHp:0});
  const ally=actor("companion-thrain-ironforge",2),enemy=actor("enemy",3);
  const f={party:[ally],enemies:[enemy],conditions:[],hp:50,temp:0,bonus:false,action:false};
  const b={rules:{edition:"2014"},position:at(0),levels:[8],maxHp:50,slots:0,frame:f,round:1,
    monsters:[{id:"enemy",name:"Goblin",template:"goblin",ac:12,maxHp:50}],
    initiative:{combatants:["player","enemy",ally.id].map(id=>({id,name:id,maxHp:50}))}};
  const terrain=Object.fromEntries(Array.from({length:21},(_,q)=>[q+",0",5]));
  const cast=c=>resolvePlayerAction(b,hero,c,die,terrain);
  return {b,hero,f,ally,enemy,cast,terrain,r:createResolver(die)};
}

test("Spirit Guardians protects seen allies, follows caster without sweep damage and triggers on start and first entry",()=>{
  const {b,hero,f,ally,enemy,cast,r}=setup();
  enemy.position=at(4);
  cast(spirit);
  assert.equal(b.spellZone.damageType,"radiant");
  assert.equal(b.spellZone.rounds,100);
  assert.equal(f.focus.spellLevel,4);
  b.position=at(1);
  zoneEnter(b,hero,r,"player",at(0));
  assert.deepEqual(b.spellZone.center,at(1));
  assert.equal(enemy.currentHp,50);
  zoneStart(b,hero,r,ally.id);
  assert.equal(ally.currentHp,50);
  zoneStart(b,hero,r,enemy.id);
  assert.equal(enemy.currentHp,38);
  zoneEnter(b,hero,r,enemy.id,at(5));
  zoneEnter(b,hero,r,enemy.id,at(5));
  zoneEnd(b,hero,r,enemy.id);
  assert.equal(enemy.currentHp,26);
  stopFocus(b,hero.id);
  assert.ok(!b.spellZone);
});

test("an evil cleric deals necrotic damage and cannot exempt invisible companions",()=>{
  const {b,hero,ally,cast,r}=setup();
  hero.backgroundDetails={alignment:"lawful evil"};
  ally.conditions.push({id:"invisibility",name:"Invisible",duration:1,source:"other"});
  cast(spirit);
  assert.equal(b.spellZone.damageType,"necrotic");
  ally.conditions=[];
  zoneStart(b,hero,r,ally.id);
  assert.equal(ally.currentHp,38);
});

test("Guardian speed cap applies on entry and restores remaining movement on exit",()=>{
  const {b,enemy,cast,terrain}=setup();
  cast(spirit);
  enemy.position=at(8);
  assert.deepEqual(zonePath(b,enemy.id,[7,6,5,4,3,2].map(q=>at(q)),terrain,30),[7,6,5,4,3].map(q=>at(q)));
  enemy.position=at(3);
  assert.equal(zonePath(b,enemy.id,[4,5,6,7,8,9].map(q=>at(q)),terrain,30).length,6);
  assert.equal(zonePath(b,enemy.id,[at(2),at(1),at(0)],terrain,20).length,2);
});

test("Call Lightning strikes a shared footprint once per action and leaves cloud fixed",()=>{
  const {b,hero,f,ally,enemy,cast,r,terrain}=setup("druid");
  const events=cast(call);
  assert.equal(events.filter(e=>e.kind==="roll"&&e.sides===10).length,1);
  assert.equal(enemy.currentHp,38);
  assert.equal(ally.currentHp,38);
  assert.deepEqual(b.spellZone.center,at(0));
  assert.throws(()=>moveZone(b,hero,r,at(3),terrain),/action/);
  zoneStart(b,hero,r,enemy.id);
  zoneEnter(b,hero,r,enemy.id,at(17));
  zoneEnd(b,hero,r,enemy.id);
  assert.equal(enemy.currentHp,38);
  b.position=at(7);f.action=false;b.round++;
  zoneStart(b,hero,r,"player");
  assert.throws(()=>moveZone(b,hero,r,at(13),terrain),/cloud/);
  assert.equal(f.action,false);
  moveZone(b,hero,r,at(4),terrain);
  assert.equal(f.action,true);
  assert.equal(enemy.currentHp,26);
  assert.equal(ally.currentHp,38);
  assert.equal(hero.spells.slotsUsed[4],1);
});

test("invalid targeting and indoor or unseen lightning preserve previous focus and slots",()=>{
  const {b,f,hero,cast}=setup("druid");
  f.focus={spellName:"bless",spellLevel:1,roundsCast:2};
  assert.throws(()=>cast({...spirit,target:"enemy"}));
  assert.throws(()=>cast({...spirit,center:at(0)}));
  assert.throws(()=>cast({...call,center:at(13)}));
  b.biome="cave";
  assert.throws(()=>cast(call),/overhead/);
  b.biome="forest";
  f.conditions.push({id:"blinded",duration:1,name:"Blind",source:"other"});
  assert.throws(()=>cast(call),/see/);
  assert.equal(f.action,false);
  assert.equal(f.focus.spellName,"bless");
  assert.deepEqual(hero.spells.slotsUsed,{});
});

test("upcast conditions retain the actual slot level for dispelling",()=>{
  const {cast,enemy}=setup();
  cast({kind:"cast",spell:"Hold Person",tier:4,target:enemy.id});
  assert.equal(enemy.conditions[0].spellLevel,4);
});

const spikes={kind:"cast",spell:"Spike Growth",tier:4,target:"ground",center:at(5)};
test("Spike Growth charges difficult terrain once and damages each ground step, including forced movement",()=>{
  const {b,hero,cast,enemy,terrain,r}=setup("druid");
  enemy.position=at(0);
  cast(spikes);
  assert.equal(b.spellZone.rounds,100);
  const overlay=spikeTerrain(b,terrain);
  assert.equal(terrain["1,0"],5);
  assert.equal(overlay["1,0"],10);
  assert.equal(overlay["9,0"],10);
  assert.equal(overlay["10,0"],5);
  assert.equal(spikeCost(b,at(4),10),10);
  assert.equal(zonePath(b,enemy.id,[1,2,3,4,5,6].map(q=>at(q)),terrain,30).length,3);
  zoneStart(b,hero,r,enemy.id);
  assert.equal(enemy.currentHp,50);
  for(let i=1;i<=3;i++){
    enemy.position=at(i);
    zoneEnter(b,hero,r,enemy.id,at(i-1));
  }
  assert.equal(enemy.currentHp,32);
  zoneEnd(b,hero,r,enemy.id);
  zoneStart(b,hero,r,"player");
  zoneStart(b,hero,r,enemy.id);
  assert.equal(enemy.currentHp,32);
  assert.equal(r.events.filter(e=>e.kind==="roll"&&e.sides===4).length,3);
});

test("Spike Growth spares teleportation, applies to allies and ceases immediately on concentration failure",()=>{
  const {b,hero,cast,ally,terrain,r}=setup("druid");
  cast(spikes);
  b.position=at(7);
  zoneEnter(b,hero,r,"player",at(0),true);
  assert.equal(b.frame.hp,50);
  ally.position=at(3);
  zoneEnter(b,hero,r,ally.id,at(2));
  assert.equal(ally.currentHp,44);
  b.position=at(8);
  zoneEnter(b,hero,r,"player",at(7));
  assert.equal(b.frame.hp,44);
  assert.ok(!b.spellZone&&!b.frame.focus);
  assert.equal(spikeTerrain(b,terrain),terrain);
});

test("an unseen Spike Growth can elude NPC path planning without allowing free movement",()=>{
  const {b,hero,cast,enemy,terrain,r}=setup("druid");
  enemy.conditions.push({id:"blinded",name:"Blind",duration:1,source:"other"});
  const events=cast(spikes);
  assert.equal(events.filter(e=>e.name?.includes("spot Spike Growth")).length,1);
  assert.equal(spikeTerrain(b,terrain,enemy.id),terrain);
  assert.equal(zonePath(b,enemy.id,[at(4),at(5)],terrain,10).length,1);
  enemy.position=at(4);
  zoneEnter(b,hero,r,enemy.id,at(3));
  assert.equal(spikeTerrain(b,terrain,enemy.id)["5,0"],10);
});

import {advanceBattle} from "../server/battleEngine.ts";
test("Inn movement validates and charges the same spike costs and rolls separately for each step",()=>{
  const {b,hero,f,cast,terrain,ally,enemy}=setup("druid");
  Object.assign(b,{id:"battle",revision:0,phase:"player",movement:0,speed:30,partyResources:{}});
  ally.position=at(10);
  enemy.position=at(12);
  b.initiative.currentIndex=0;
  cast(spikes);
  const move=q=>advanceBattle(b,terrain,hero,{kind:"move",to:at(q)},s=>s===20?20:2);
  assert.throws(()=>move(4),/insufficient/);
  assert.equal(f.hp,50);
  const {events}=move(3);
  assert.equal(b.movement,30);
  assert.equal(b.frame.hp,38);
  assert.ok(b.spellZone);
  assert.equal(events.filter(e=>e.kind==="roll"&&e.sides===4).length,3);
});
