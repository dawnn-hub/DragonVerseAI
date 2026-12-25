// node --import tsx tests/innHadar.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {resolvePlayerAction} from "../server/playerActions.ts";
import {zoneStart,zoneEnd,zoneEnter,zonePath,spikeTerrain} from "../server/spellZones.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {stopFocus} from "../server/battleSpells.ts";

const at=q=>({q,r:0});
const engine=(save=1)=>createResolver(s=>s===20?save:3);
function setup(){
  const hero={id:"pc",name:"Lace",class:"warlock",race:"human",level:9,str:10,wis:12,int:10,cha:18,con:10,dex:10,
    inventory:[],spells:{known:["Hunger of Hadar"],slotsMax:{5:2},slotsUsed:{}}};
  const actor=(id,q)=>({id,position:at(q),conditions:[],currentHp:50,temporaryHp:0});
  const ally=actor("companion-thrain-ironforge",6),enemy=actor("enemy",5);
  const f={party:[ally],enemies:[enemy],conditions:[],hp:50,temp:0,bonus:false,action:false};
  const b={rules:{edition:"2014"},position:at(0),levels:[9],maxHp:50,slots:0,frame:f,round:1,
    monsters:[{id:"enemy",name:"Goblin",template:"goblin",ac:12,maxHp:50}],
    initiative:{combatants:["player","enemy",ally.id].map(id=>({id,name:id,maxHp:50}))}};
  const terrain=Object.fromEntries(Array.from({length:32},(_,q)=>[q+",0",5]));
  const cast=(q=5)=>resolvePlayerAction(b,hero,
    {kind:"cast",spell:"Hunger of Hadar",tier:5,target:"ground",center:at(q)},()=>1,terrain);
  return {b,hero,f,ally,enemy,cast,terrain};
}

test("Hunger of Hadar starts with automatic cold and ends with independently resisted acid",()=>{
  const {b,hero,enemy,cast}=setup(),r=engine();
  cast();
  assert.equal(enemy.currentHp,50);
  assert.equal(hero.spells.slotsUsed[5],1);
  assert.equal(b.spellZone.rounds,10);
  b.monsters[0].resistances=["cold"];
  zoneStart(b,hero,r,enemy.id);zoneStart(b,hero,r,enemy.id);
  assert.equal(enemy.currentHp,47);
  assert.ok(!r.events.some(e=>e.sides===20));
  zoneEnd(b,hero,r,enemy.id);zoneEnd(b,hero,r,enemy.id);
  assert.equal(enemy.currentHp,41);
  assert.equal(r.events.filter(e=>e.sides===20).length,1);
  assert.deepEqual(r.events.filter(e=>e.sides===6).map(e=>e.faces.length),[2,2]);
  b.round++;
  const high=engine(20);
  zoneStart(b,hero,high,enemy.id);zoneEnd(b,hero,high,enemy.id);
  assert.equal(enemy.currentHp,38);
});

test("the void slows movement but entry and transit never inflict damage",()=>{
  const {b,hero,enemy,cast,terrain}=setup(),r=engine();
  enemy.position=at(0);
  cast();
  const overlay=spikeTerrain(b,terrain);
  assert.equal(overlay["1,0"],10);
  assert.equal(overlay["9,0"],10);
  assert.equal(overlay["10,0"],5);
  assert.equal(zonePath(b,enemy.id,[1,2,3,4].map(at),terrain,30).length,3);
  zoneStart(b,hero,r,enemy.id);
  for(let i=1;i<=10;i++){
    enemy.position=at(i);
    zoneEnter(b,hero,r,enemy.id,at(i-1));
  }
  zoneEnd(b,hero,r,enemy.id);
  assert.equal(enemy.currentHp,50);
  stopFocus(b,hero.id);
  assert.equal(spikeTerrain(b,terrain),terrain);
});

test("allies and caster are exposed, failed concentration clears the area immediately",()=>{
  const {b,hero,ally,f,cast}=setup(),r=engine();
  cast(4);
  zoneStart(b,hero,r,ally.id);
  assert.equal(ally.currentHp,44);
  zoneEnd(b,hero,r,ally.id);
  assert.equal(ally.currentHp,38);
  b.round++;
  zoneStart(b,hero,r,"player");
  assert.equal(f.hp,44);
  assert.ok(!f.focus&&!b.spellZone);
  zoneEnd(b,hero,r,"player");
  assert.equal(f.hp,44);
});

test("the 2014 void requires a valid center and never charges a failed cast",()=>{
  const {b,hero,f,cast}=setup();
  assert.throws(()=>cast(31),/range/);
  b.rules.edition="2024";
  assert.throws(()=>cast());
  assert.deepEqual(hero.spells.slotsUsed,{});
  assert.ok(!f.action&&!f.focus&&!b.spellZone);
});

import {sees,observer} from "../server/battleVision.ts";
import {litOrInRange,spellLight,traceCover} from "../shared/rulesEngine/cover.ts";

test("Hadar blocks both directions and the preview without becoming physical cover",()=>{
  const {b,hero,enemy,cast}=setup();
  b.sight={q:0,r:0,rows:["................"],dark:{playerRange:120,lights:[{q:5,r:0,radius:10}]}};
  cast();
  const pc=observer(b);
  for(const q of [5,10]){
    enemy.position=at(q);
    assert.equal(sees(b,pc,enemy),false);
    assert.equal(sees(b,enemy,pc),false);
    assert.equal(litOrInRange(spellLight(b),pc.position,enemy.position),false);
    assert.equal(traceCover(b.sight,pc.position,enemy.position),0);
  }
  assert.equal(b.sight.voidCenter,undefined);
  stopFocus(b,hero.id);
  assert.equal(sees(b,pc,enemy),true);
  assert.equal(litOrInRange(spellLight(b),pc.position,enemy.position),true);
});

import {attackVision} from "../server/battleVision.ts";
import {crossesVoid} from "../shared/rulesEngine/cover.ts";
const effect=id=>({id,name:id,duration:5,source:"test"});

test("darkvision cannot pierce the void and a torch inside cannot light the far shore",()=>{
  const {b,enemy,hero,cast}=setup();
  b.sight={q:0,r:0,rows:["................"],dark:{playerRange:0,lights:[{...at(9),radius:4}]}};
  cast();
  b.position=at(12);
  enemy.position=at(10);
  assert.equal(sees(b,enemy,observer(b)),true);
  assert.equal(sees(b,observer(b),enemy),false);
  assert.equal(litOrInRange(spellLight(b),b.position,enemy.position),false);
  enemy.position=at(9);
  assert.equal(sees(b,enemy,observer(b)),false);
  stopFocus(b,hero.id);
  assert.equal(sees(b,observer(b),enemy),true);
  // An exact corner tangent never enters the affected footprint.
  for(const [a,c] of [[{q:-5,r:4},{q:-4,r:5}],[{q:-4,r:5},{q:-5,r:4}]]){
    assert.equal(crossesVoid(at(0),a,c),false);
    assert.equal(crossesVoid(at(0),a,a.r===4?{q:-3,r:5}:{q:-5,r:3}),true);
  }
});

test("monster blindsight is range-limited, independent of gear and blocked by solid cover",()=>{
  const {b,enemy,f,cast}=setup();
  b.monsters[0].template="spider";
  b.sight={q:0,r:0,rows:["................"],playerBlindsight:20,dark:{playerRange:0,lights:[]}};
  cast();
  enemy.conditions.push(effect("blinded"));
  f.conditions.push(effect("invisibility"));
  const pc=observer(b);
  enemy.position=at(2);
  assert.ok(sees(b,enemy,pc));
  enemy.position=at(3);
  assert.equal(sees(b,enemy,pc),false);
  assert.ok(sees(b,pc,enemy));
  assert.ok(litOrInRange(spellLight(b),pc.position,enemy.position));
  assert.equal(litOrInRange(spellLight(b),enemy.position,pc.position,60),false);
  enemy.position=at(2);
  b.sight.rows=[".#.............."];
  assert.equal(sees(b,enemy,pc),false);
  assert.equal(sees(b,pc,enemy),false);
});

test("Blur exempts attackers using blindsight or truesight within range, not darkvision or See Invisibility",()=>{
  const {b,f,enemy}=setup();
  f.conditions.push(effect("blur"));
  const pc=observer(b);
  const mode=()=>engine().attack({...attackVision(b,enemy,pc),actor:"foe",target:"pc",weapon:"shot",ac:10,
    attacker:enemy.conditions,defender:f.conditions,mods:[],close:false}).mode;
  b.monsters[0].template="spider";
  enemy.position=at(2);
  assert.equal(mode(),"sum");
  enemy.position=at(3);
  assert.equal(mode(),"low");
  enemy.conditions=[effect("see_invisibility")];
  assert.equal(mode(),"low");
  enemy.conditions=[effect("truesight")];
  assert.equal(mode(),"sum");
  b.rules.edition="2024";
  assert.equal(mode(),"low");
});

test("2014 wolf forms temporarily suppress racial and equipment senses in both preview and play",()=>{
  const {b,enemy}=setup();
  b.sight={q:0,r:0,rows:["................"],playerBlindsight:10,dark:{playerRange:60,lights:[]}};
  const pc=observer(b);
  const sight=JSON.stringify(b.sight);
  for(const form of ["wolf","dire_wolf"]){
    b.wild={form};
    for(const q of [2,4]){
      enemy.position=at(q);
      assert.equal(sees(b,pc,enemy),false);
      assert.equal(litOrInRange(spellLight(b),pc.position,enemy.position),false);
    }
    delete b.wild;
    assert.ok(sees(b,pc,enemy));
    assert.ok(litOrInRange(spellLight(b),pc.position,enemy.position));
    assert.equal(JSON.stringify(b.sight),sight);
  }
});
