// node --import tsx tests/innRestraints.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
import {stopFocus} from "../server/battleSpells.ts";
import {zoneStart,zoneEnter,zoneEnd,escapeZone,cleanupZone,spikeTerrain} from "../server/spellZones.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";

const at=q=>({q,r:0});
const engine=(face=1)=>createResolver(n=>Math.min(n,face));
const bound=a=>a.conditions.some(s=>s.id==="restrained"&&s.source==="inn-zone");
function setup(spell="Entangle"){
  const hero={id:"pc",name:"Ava",class:spell==="Web"?"wizard":"druid",race:"human",level:5,
    str:12,dex:10,con:10,int:16,wis:16,cha:10,inventory:[],
    skills:{athletics:{proficient:true,expertise:true}},spells:{prepared:[spell],slotsMax:{3:2},slotsUsed:{}}};
  const actor=(id,q)=>({id,position:at(q),conditions:[],currentHp:50,temporaryHp:0});
  const ally=actor("companion-thrain-ironforge",2),enemy=actor("enemy",3);
  const f={party:[ally],enemies:[enemy],conditions:[],hp:50,temp:0,bonus:false,action:false};
  const b={id:"b",phase:"player",revision:0,rules:{edition:"2014"},position:at(0),levels:[5],maxHp:50,
    slots:0,movement:0,frame:f,round:1,partyResources:{[ally.id]:{used:{}}},
    monsters:[{id:"enemy",name:"Goblin",template:"goblin",ac:12,maxHp:50}],
    initiative:{currentIndex:0,combatants:["player","enemy",ally.id].map((id,i)=>({id,name:id,maxHp:50,
      type:["player","enemy","companion"][i],isActive:true,initiative:20-5*i}))}};
  const terrain=Object.fromEntries(Array.from({length:21},(_,q)=>[q+",0",5]));
  const act=(c,face=1)=>advanceBattle(b,terrain,hero,typeof c==="string"?{kind:c}:c,n=>Math.min(face,n)).events;
  const cast=(q=1)=>act({kind:"cast",spell,tier:3,target:"ground",center:at(q)});
  return {b,hero,f,ally,enemy,cast,terrain,act};
}
test("Entangle binds at cast only, including caster and companions, and preserves unrelated restraints",()=>{
  const {b,hero,f,ally,enemy,cast,terrain}=setup();
  cast();
  assert.ok([f,ally,enemy].every(bound));
  assert.equal(enemy.conditions[0].spellLevel,3);
  assert.equal(spikeTerrain(b,terrain)["3,0"],10);
  assert.equal(spikeTerrain(b,terrain)["4,0"],5);
  enemy.position=at(6);
  zoneEnter(b,hero,engine(),enemy.id,at(3));
  assert.ok(bound(enemy));
  assert.ok(escapeZone(b,hero,engine(20),enemy.id));
  enemy.position=at(3);
  zoneEnter(b,hero,engine(),enemy.id,at(6));
  zoneStart(b,hero,engine(),enemy.id);
  assert.ok(!bound(enemy));
  ally.conditions.push({id:"restrained",source:"trap",duration:1,name:"Net"});
  stopFocus(b,hero.id);
  assert.ok(![f,ally,enemy].some(bound));
  assert.equal(ally.conditions[0].source,"trap");
});

test("escape spends a full action and rolls Strength without Athletics or save proficiency",()=>{
  const {b,cast,act}=setup();
  cast();
  assert.throws(()=>act("escapeZone"));
  b.frame.action=false;
  const events=act("escapeZone",10);
  assert.equal(events.find(e=>e.sides===20).bonus,1);
  assert.ok(bound(b.frame)&&b.frame.action);
  b.frame.action=false;
  act("escapeZone",20);
  assert.ok(!bound(b.frame)&&b.frame.action);
  assert.ok(b.spellZone);
});

test("Web restrains on turn start, successful later saves do not free, displacement outside does",()=>{
  const {b,hero,f,ally,enemy,cast}=setup("Web");
  cast();
  assert.ok(![f,ally,enemy].some(bound));
  zoneStart(b,hero,engine(),enemy.id);
  assert.ok(bound(enemy));
  zoneEnd(b,hero,engine(),enemy.id);
  b.round++;
  zoneStart(b,hero,engine(20),enemy.id);
  assert.ok(bound(enemy));
  enemy.position=at(4);
  zoneEnter(b,hero,engine(),enemy.id,at(3));
  assert.ok(!bound(enemy));
  enemy.position=at(3);
  zoneEnter(b,hero,engine(),enemy.id,at(4));
  assert.ok(bound(enemy));
});

test("forced Web entry on another creature's turn waits for that creature's turn",()=>{
  const {b,hero,enemy,cast}=setup("Web");
  enemy.position=at(4);cast();
  enemy.position=at(3);
  zoneEnter(b,hero,engine(),enemy.id,at(4));
  assert.ok(!bound(enemy));
  zoneStart(b,hero,engine(),enemy.id);
  assert.ok(bound(enemy));
  delete b.frame.focus;
  cleanupZone(b);
  assert.ok(!bound(enemy));
});

test("NPCs spend their action escaping and Web expires without leaving restraints",()=>{
  const {b,hero,enemy,cast,act}=setup("Web");
  cast();
  act("end");
  const events=act("advance");
  assert.ok(events.some(e=>e.name?.includes("Strength to escape")));
  assert.ok(!events.some(e=>e.kind==="attack")&&bound(enemy));
  b.spellZone.rounds=1;
  b.round++;
  zoneStart(b,hero,engine(),"player");
  assert.ok(!b.spellZone&&!b.frame.focus&&!bound(enemy));
});

import {friendlyArea} from "../server/areaDamage.ts";
import {getSpellEffect} from "../shared/spellcasting.ts";
test("fire burns only exposed Web cells for one initiative cycle and releases their occupants",()=>{
  const {b,hero,enemy,cast,terrain}=setup("Web");
  cast();
  friendlyArea(b,hero,engine(),getSpellEffect("Fireball"),12,14,"Fireball",at(7),p=>p.q>=3);
  assert.ok(b.spellZone.burning["3,0"]);
  assert.equal(b.spellZone.burning["2,0"],undefined);
  b.initiative.currentIndex=1;
  zoneStart(b,hero,engine(),enemy.id);
  zoneStart(b,hero,engine(),enemy.id);
  assert.equal(enemy.currentHp,48);
  assert.ok(bound(enemy));
  b.round++;
  b.initiative.currentIndex=0;
  zoneStart(b,hero,engine(20),"player");
  assert.equal(bound(enemy),false);
  assert.equal(spikeTerrain(b,terrain)["3,0"],5);
  assert.equal(spikeTerrain(b,terrain)["2,0"],10);
  zoneStart(b,hero,engine(),enemy.id);
  assert.equal(enemy.currentHp,48);
  assert.equal(bound(enemy),false);
});

test("2014 Entangle escape checks fear from the trapped creature's perspective",()=>{
  for(const id of ["player","companion","enemy"]){
    for(const blinded of [false,true]){
      const {b,hero,f,enemy,ally,cast}=setup();
      cast();
      f.action=false;
      const actor=id==="player"?f:id==="companion"?ally:enemy;
      const source=actor===enemy?hero.id:enemy.id;
      actor.conditions.push({id:"frightened",name:"Frightened",duration:2,source});
      if(blinded)actor.conditions.push({id:"blinded",name:"Blinded",duration:2,source:"spell"});
      const r=engine();
      assert.ok(escapeZone(b,hero,r,actor.id??"player"));
      assert.equal(r.events.find(e=>e.kind==="roll").faces.length,blinded?1:2);
      assert.ok(bound(actor));
    }
  }
});
