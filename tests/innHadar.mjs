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

import {obscuredArea,obscureRadius} from "../shared/rulesEngine/cover.ts";
import {monsterReaction} from "../server/opportunity.ts";
import {hasInvocation} from "../server/battleSpells.ts";
function cloudSetup(spell="Fog Cloud",tier=1){
  const ctx=setup(),{hero,b,terrain}=ctx;
  Object.assign(hero,{class:"wizard",spells:{prepared:[spell,"Dispel Magic","Magic Missile"],slotsMax:{1:3,2:2,3:2,4:2,5:1},slotsUsed:{}}});
  b.sight={q:0,r:0,rows:[".".repeat(32)]};
  const action=(c,face=1)=>resolvePlayerAction(b,hero,{kind:"cast",spell,tier,target:"ground",center:at(5),...c},()=>face,terrain);
  return {...ctx,action};
}

test("2014 fog expands each level, Darkness does not, and both wrap around corners",()=>{
  for(const [spell,tier,radius] of [["Fog Cloud",1,4],["Fog Cloud",2,8],["Fog Cloud",5,20],["Darkness",2,3],["Darkness",4,3]]){
    const {b,hero,f,action,terrain,enemy}=cloudSetup(spell,tier);
    action();
    const z=b.spellZone;
    assert.equal(z.rounds,spell==="Darkness"?100:600);
    assert.equal(hero.spells.slotsUsed[tier],1);
    assert.equal(obscureRadius(z.name,z.tier),radius);
    assert.equal(obscureRadius(z.name,9),spell==="Darkness"?3:36);
    const area=obscuredArea(b.sight,z.center,z.name,z.tier);
    assert.equal(area(at(5+radius)),true);
    assert.equal(area(at(6+radius)),false);
    assert.ok(obscuredArea({q:0,r:0,rows:[".#.","..."]},at(0),z.name,tier)(at(2)));
    assert.ok(!obscuredArea({q:0,r:0,rows:[".#.",".#."]},at(0),z.name,tier)(at(2)));
    const r=engine();
    zoneStart(b,hero,r,enemy.id);
    zoneEnter(b,hero,r,enemy.id,at(4));
    zoneEnd(b,hero,r,enemy.id);
    assert.equal(enemy.currentHp,50);
    assert.equal(f.hp,50);
    assert.equal(spikeTerrain(b,terrain),terrain);
    assert.deepEqual(r.events,[]);
    z.rounds=1;
    b.round++;
    zoneStart(b,hero,r,"player");
    assert.ok(!f.focus&&!b.spellZone);
    assert.ok(sees(b,observer(b),enemy));
  }
});
test("clouds block sight-based casting and reactions both ways but do not provide physical cover",()=>{
  for(const [spell,tier] of [["Fog Cloud",1],["Darkness",2]]){
    const {b,hero,f,action,enemy}=cloudSetup(spell,tier);
    action({center:at(4)});
    const pc=observer(b);
    b.sight.dark={playerRange:120,lights:[{...at(5),radius:10}]};
    for(const q of [1,5,10]){
      enemy.position=at(q);
      assert.equal(sees(b,pc,enemy),false);
      assert.equal(sees(b,enemy,pc),false);
      assert.equal(litOrInRange(spellLight(b),pc.position,enemy.position),false);
      assert.equal(traceCover(b.sight,pc.position,enemy.position),0);
    }
    enemy.position=at(1);
    const mover={...pc,currentHp:50};
    assert.equal(monsterReaction(b,enemy,mover,at(3)),undefined);
    f.action=false;delete f.casts;
    const prior=structuredClone(hero.spells.slotsUsed);
    assert.throws(()=>action({spell:"Magic Missile",tier:1,target:"enemy",center:undefined}),/see/);
    assert.deepEqual(hero.spells.slotsUsed,prior);
    const saved=JSON.parse(JSON.stringify(b));
    assert.equal(sees(saved,observer(saved),saved.frame.enemies[0]),false);
    action({spell:"Dispel Magic",tier:3,target:"active-spell-zone",center:undefined});
    assert.ok(!f.focus&&!b.spellZone);
    assert.ok(monsterReaction(b,enemy,mover,at(3)));
    assert.equal(b.sight.obscurity,undefined);
  }
});
test("Devil's Sight and truesight see through Darkness but not fog, blindsight sees through either",()=>{
  for(const [spell,tier] of [["Fog Cloud",1],["Darkness",2]]){
    const {b,action,enemy,f}=cloudSetup(spell,tier);
    const pc=observer(b);
    action();
    enemy.position=at(24);
    b.sight.devilsSight=true;
    assert.equal(sees(b,pc,enemy),spell==="Darkness");
    assert.equal(sees(b,enemy,pc),false);
    assert.equal(litOrInRange(spellLight(b),pc.position,enemy.position),spell==="Darkness");
    enemy.position=at(25);
    assert.equal(sees(b,pc,enemy),false);
    assert.equal(litOrInRange(spellLight(b),pc.position,enemy.position),false);
    f.conditions.push(effect("truesight"));
    assert.equal(sees(b,observer(b),enemy),spell==="Darkness");
    assert.equal(litOrInRange(spellLight(b),pc.position,enemy.position),spell==="Darkness");
    f.conditions=[];
    b.sight.playerBlindsight=125;
    assert.equal(sees(b,observer(b),enemy),true);
    assert.equal(litOrInRange(spellLight(b),pc.position,enemy.position),true);
  }
  const {hero}=setup();
  hero.classFeatures={invocations:["Devil’s Sight"]};
  assert.ok(hasInvocation(hero,"Devil's Sight"));
  hero.level=1;
  assert.ok(!hasInvocation(hero,"Devil's Sight"));
});
test("2014 obscuring spells validate components, class spell slots, range and edition before payment",()=>{
  for(const [name,tier,max] of [["Fog Cloud",1,24],["Darkness",2,12]]){
    const {b,f,hero,action}=cloudSetup(name,tier);
    assert.throws(()=>action({center:at(max+1)}),/range/);
    b.rules.edition="2024";
    assert.throws(()=>action());
    b.rules.edition="2014";
    f.conditions.push(effect("silenced"));
    assert.throws(()=>action());
    f.conditions=[];
    hero.inventory=name==="Darkness"?[{name:"Component Pouch",quantity:0}]:
      [{name:"Dagger",type:"weapon",equipped:true},{name:"Staff",type:"weapon",equipped:true}];
    assert.throws(()=>action(),/component pouch|hand/);
    assert.deepEqual(hero.spells.slotsUsed,{});
    assert.ok(!f.action&&!f.focus&&!b.spellZone);
    hero.inventory=[];
    action({center:at(max)});
    assert.equal(hero.spells.slotsUsed[tier],1);
  }
});

import {syncSight} from "../server/battleVision.ts";
function unlit(){
  const ctx=setup();
  ctx.b.sight={q:0,r:0,rows:[".".repeat(40)],dark:{playerRange:0,lights:[]}};
  return ctx;
}

test("2014 equipped light reaches the dim edge, moves with the bearer and never alters static lights",()=>{
  for(const [name,radius,bright,hoodLowered] of [["Torch",8,4],["Candle",2,1],["Lamp",9,3],["Lantern, hooded",12,6],["Hooded Lantern",1,0,true]]){
    const {b,hero,enemy}=unlit();
    hero.inventory=[{id:"light",name,quantity:1,hoodLowered}];
    hero.equipment={offHand:"light"};
    syncSight(b,hero);
    enemy.position=at(radius);
    assert.ok(sees(b,observer(b),enemy));
    enemy.position=at(radius+1);
    assert.equal(sees(b,observer(b),enemy),false);
    const moved=JSON.parse(JSON.stringify(b));
    moved.position=at(1);
    assert.ok(sees(moved,observer(moved),enemy));
    assert.ok(litOrInRange(spellLight(moved),moved.position,enemy.position));
    assert.deepEqual(spellLight(moved).dark.lights,[{q:1,r:0,radius,bright}]);
    moved.wild={form:"wolf"};
    assert.equal(sees(moved,observer(moved),enemy),false);
    delete moved.wild;
    assert.ok(sees(moved,observer(moved),enemy));
    assert.deepEqual(moved.sight.dark.lights,[]);
    hero.equipment={};
    syncSight(moved,hero);
    assert.equal(sees(moved,observer(moved),enemy),false);
  }
});

test("unlit, exhausted, unequipped or melded equipment cannot create phantom light",()=>{
  const {b,hero,enemy}=unlit();
  hero.inventory=[{name:"Torch"},{name:"Candle",equipped:true,quantity:0},
    {name:"Lamp",equipped:true,fuel:0},{name:"Torch",equipped:true,lit:false}];
  syncSight(b,hero);
  assert.equal(b.sight.carriedLight,undefined);
  hero.inventory[0].equipped=true;
  b.rules.edition="2024";
  syncSight(b,hero);
  assert.equal(sees(b,observer(b),enemy),false);
});

test("a living Fire Elemental or a creature outlined by Faerie Fire lights nearby targets",()=>{
  const {b,ally,enemy}=unlit();
  enemy.position=at(4);
  ally.position=at(16);
  b.monsters[0].template="fire_elemental";
  assert.ok(sees(b,observer(b),ally));
  ally.position=at(17);
  assert.equal(sees(b,observer(b),ally),false);
  enemy.currentHp=0;
  assert.equal(sees(b,observer(b),enemy),false);
  b.monsters[0].template="goblin";
  enemy.currentHp=20;
  enemy.conditions=[effect("invisibility"),effect("faerie_fire")];
  ally.position=at(6);
  assert.ok(sees(b,observer(b),enemy));
  assert.ok(sees(b,observer(b),ally));
  ally.position=at(7);
  assert.equal(sees(b,observer(b),ally),false);
  enemy.conditions[1].duration=0;
  assert.equal(sees(b,observer(b),enemy),false);
  assert.equal(spellLight(b),b.sight);
});

test("equipped lights respect opaque terrain, magical darkness and invisibility",()=>{
  const {b,hero,enemy}=unlit();
  hero.inventory=[{name:"Torch",equipped:true}];
  syncSight(b,hero);
  b.sight.rows=["..#......"];
  assert.equal(sees(b,observer(b),enemy),false);
  b.sight.rows=["........."];
  enemy.conditions=[effect("invisibility")];
  assert.equal(sees(b,observer(b),enemy),false);
  enemy.conditions=[];
  b.frame.focus={spellName:"darkness"};
  b.spellZone={name:"darkness",center:at(3),rounds:20,tier:2};
  assert.equal(sees(b,observer(b),enemy),false);
  assert.equal(litOrInRange(spellLight(b),b.position,enemy.position),false);
});

test("Thrain and Lirael have their own 60-foot darkvision, without lending it to Pip",()=>{
  const {b,enemy,ally}=unlit();
  for(const id of ["companion-thrain-ironforge","companion-lirael-whisper","companion-pip-nimblefingers"]){
    ally.id=id;
    enemy.position=at(18);
    assert.equal(sees(b,ally,enemy),!id.includes("pip"));
    enemy.position=at(19);
    assert.equal(sees(b,ally,enemy),false);
    b.rules.edition="2024";
    enemy.position=at(18);
    assert.equal(sees(b,ally,enemy),false);
    b.rules.edition="2014";
  }
});

import {advanceBattle} from "../server/battleEngine.ts";
test("a sight-dependent action checks the sheet before charging and never trusts stale carried light",()=>{
  const {b,hero,terrain,enemy}=unlit();
  Object.assign(b,{phase:"player",id:"cave",revision:0,partyResources:{},movement:0});
  b.frame.party=[];
  b.initiative={currentIndex:0,combatants:[{id:"player",type:"player",name:hero.name,isActive:true},
    {id:"enemy",type:"enemy",name:"Goblin",isActive:true}]};
  hero.class="wizard";
  hero.spells={prepared:["Magic Missile"],slotsMax:{1:1},slotsUsed:{}};
  hero.inventory=[{name:"Torch",quantity:1}];
  const cast=()=>advanceBattle(b,terrain,hero,{kind:"cast",spell:"Magic Missile",tier:1,target:enemy.id},()=>1);
  b.sight.carriedLight=8;
  assert.throws(cast,/see/);
  assert.deepEqual(hero.spells.slotsUsed,{});
  assert.equal(b.revision,0);
  hero.inventory[0].equipped=true;
  cast();
  assert.deepEqual(hero.spells.slotsUsed,{1:1});
  assert.equal(b.frame.enemies[0].currentHp,44);
  assert.equal(b.sight.carriedLight,8);
});
