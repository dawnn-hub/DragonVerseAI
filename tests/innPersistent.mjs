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

const ice={kind:"cast",spell:"Ice Storm",tier:4,target:"ground",center:at(3)};
test("Ice Storm splits physical and cold damage once, preserves resistance and spends only one slot",()=>{
  const {b,hero,f,ally,enemy,cast,terrain}=setup("wizard");
  hero.spells.prepared=["Ice Storm"];
  b.monsters[0].immunities=["cold"];
  b.monsters[0].resistances=["nonmagical"];
  const events=cast(ice);
  assert.deepEqual(events.filter(e=>e.kind==="roll"&&e.sides!==20).map(e=>[e.sides,e.faces.length]),[[8,2],[6,4]]);
  assert.equal(f.hp,32);
  assert.equal(ally.currentHp,32);
  assert.equal(enemy.currentHp,44);
  assert.deepEqual(hero.spells.slotsUsed,{4:1});
  assert.equal(f.focus,undefined);
  assert.equal(spikeTerrain(b,terrain)["7,0"],10);
  assert.equal(spikeTerrain(b,terrain)["8,0"],5);
  assert.equal(terrain["7,0"],5);
});

test("empty ground accepts upcast Ice Storm, blocks invalid centers and keeps prior concentration",()=>{
  const {b,hero,cast,f,terrain}=setup("wizard");
  hero.level=9;hero.spells.prepared=["Ice Storm"];hero.spells.slotsMax[5]=1;
  f.focus={spellName:"web",spellLevel:2,roundsCast:0};
  b.spellZone={name:"web",center:at(1),rounds:6,entered:[]};
  assert.throws(()=>cast({...ice,center:at(61)}),/range/);
  assert.throws(()=>cast({...ice,flameBonus:"fire"}),/Flame Strike/);
  b.sight={q:0,r:0,rows:["..........#.........."]};
  assert.throws(()=>cast({...ice,center:at(10)}),/battlefield/);
  assert.deepEqual(hero.spells.slotsUsed,{});
  delete b.sight;
  const events=cast({...ice,tier:5,center:at(12)});
  assert.equal(events.find(e=>e.sides===8).faces.length,3);
  assert.equal(f.focus.spellName,"web");
  assert.equal(spikeTerrain(b,terrain)["12,0"],10);
  assert.equal(spikeTerrain(b,terrain)["1,0"],10);
  stopFocus(b,hero.id);
  assert.equal(spikeTerrain(b,terrain)["12,0"],10);
});

test("Ice Storm survives reload and ends after its caster's next turn, not another caster's",()=>{
  const {b,hero,terrain,enemy}=setup("wizard");
  hero.spells.prepared=["Ice Storm"];
  b.frame.party=[];
  enemy.position=at(9);
  b.initiative={currentIndex:0,combatants:[{id:"player",type:"player",name:"Ava",isActive:true},{id:"enemy",type:"enemy",name:"Goblin",isActive:true}]};
  Object.assign(b,{phase:"player",movement:0,revision:0,partyResources:{}});
  const act=(state,c)=>advanceBattle(state,terrain,hero,typeof c==="string"?{kind:c}:c,()=>1);
  act(b,{...ice,center:at(5)});
  const saved=JSON.parse(JSON.stringify(b));
  act(saved,"end");
  assert.equal(saved.iceStorms.length,1);
  act(saved,"advance");
  assert.equal(saved.phase,"player");
  assert.equal(saved.iceStorms.length,1);
  act(saved,{kind:"move",to:at(1)});
  assert.equal(saved.movement,10);
  saved.iceStorms.push({caster:"enemy",round:1,center:at(12)});
  act(saved,"end");
  assert.equal(saved.iceStorms.length,1);
  assert.equal(saved.iceStorms[0].caster,"enemy");
  act(saved,"advance");
  assert.equal(saved.iceStorms,undefined);
});

for(const bonus of ["fire","radiant"]){
  test("Flame Strike directs upcast dice to "+bonus+" while sharing the result with allies",()=>{
    const {b,hero,cast,enemy,ally}=setup();
    hero.level=11;hero.spells.prepared=["Flame Strike"];hero.spells.slotsMax[6]=1;
    b.monsters[0].immunities=["fire"];
    const events=cast({...ice,spell:"Flame Strike",tier:6,flameBonus:bonus});
    assert.deepEqual(events.filter(e=>e.sides===6).map(e=>e.faces.length),bonus==="fire"?[5,4]:[4,5]);
    assert.equal(ally.currentHp,23);
    assert.equal(enemy.currentHp,bonus==="fire"?38:35);
    assert.equal(b.frame.hp,50);
    assert.equal(b.iceStorms,undefined);
  });
}

test("Slow saves individually, only affects chosen targets, and ends when the last save succeeds",()=>{
  const {b,hero,enemy,terrain}=setup("wizard");
  b.frame.party=[];
  hero.spells.prepared=["Slow"];
  b.initiative={currentIndex:0,combatants:[{id:"player",type:"player",name:"Ava",isActive:true},{id:"enemy",type:"enemy",name:"Goblin",isActive:true}]};
  Object.assign(b,{phase:"player",revision:0,partyResources:{},movement:0});
  for(let i=1;i<=7;i++){
    const id="foe"+i;
    b.frame.enemies.push({...enemy,id,position:at(2,i===7?8:i-3)});
    b.monsters.push({...b.monsters[0],id});
    b.initiative.combatants.push({id,type:"enemy",name:"Goblin",isActive:true});
  }
  const slow={kind:"cast",spell:"Slow",tier:3,target:"ground",center:at(3)};
  const act=(cmd,die=()=>1)=>advanceBattle(b,terrain,hero,cmd,die);
  for(const targets of [[],["foe1","foe1"],["foe7"],["bad"],["enemy","foe1","foe2","foe3","foe4","foe5","foe6"]])
    assert.throws(()=>act({...slow,targets}),RangeError);
  assert.deepEqual(hero.spells.slotsUsed,{});
  let i=0;
  act({...slow,targets:["enemy","foe1","foe2","foe3","foe4","foe5"]},()=>++i===1?1:20);
  assert.equal(i,6);
  assert.equal(b.frame.focus.spellName,"slow");
  assert.deepEqual(b.frame.enemies.filter(e=>e.conditions.some(c=>c.id==="slow")).map(e=>e.id),["enemy"]);
  assert.deepEqual(hero.spells.slotsUsed,{3:1});
  act({kind:"end"});
  act({kind:"advance"},s=>s===20?20:1);
  assert.equal(b.frame.enemies[0].conditions.some(c=>c.id==="slow"),false);
  assert.equal(b.frame.focus,undefined);
});

test("Fireball and Shatter can aim at empty ground without affecting the old target selection",()=>{
  for(const [spell,tier] of [["Fireball",3],["Shatter",2]]){
    const {hero,cast,enemy,ally,f}=setup("wizard");
    hero.spells.prepared=[spell];hero.spells.slotsMax[2]=1;
    cast({kind:"cast",spell,tier,target:"ground",center:at(spell==="Fireball"?7:5)});
    assert.equal(enemy.currentHp,spell==="Fireball"?26:41);
    assert.equal(ally.currentHp,50);
    assert.equal(f.hp,50);
    assert.equal(f.focus,undefined);
  }
});

import {enterEffects,enterFocus,leaveEffects,carryEffects} from "../server/innOngoing.ts";
import {care,restVitals} from "../server/innVitals.ts";
import {hourMs} from "../shared/expedition.ts";
const protection="protection_from_poison";
const poisonWard=(duration=600)=>({id:protection,name:"Protection from Poison",spellLevel:2,source:"pc",duration});
const horse={id:"horse",name:"Riding Horse"};
const mountedWard="mount:horse";
function restoreWard({b,hero},saved,now){
  const effects=enterEffects(hero,JSON.parse(JSON.stringify(saved)),now);
  b.frame.conditions.push(...effects);
  enterFocus(b,hero,effects);
}
test("separate poison wards and Death Ward follow the hero, recruit and inventory mount across a partial round",()=>{
  const {b,hero,f,ally}=setup();
  hero.inventory=[horse];
  f.conditions.push(poisonWard(),{id:"bless",name:"Bless",source:"pc",spellLevel:1,duration:5});
  f.focus={spellName:"bless",spellLevel:1,roundsCast:0};
  ally.conditions=[poisonWard(1200)];
  b.mountWards=[{id:mountedWard,conditions:[poisonWard(41),
    {id:"death_ward",name:"Death Ward",source:"pc",spellLevel:4,duration:550}]}];
  const saved={hp:20,spent:0,ongoing:leaveEffects(b,hero,100)};
  assert.equal(saved.ongoing.length,5);
  const next=setup();
  next.hero.inventory=[horse];
  // Returning to combat must not rerun the immediate cure from the cast.
  next.ally.conditions.push({id:"poisoned",name:"Poisoned",source:"later",duration:4});
  restoreWard(next,saved,6101);
  assert.equal(next.f.focus.spellName,"bless");
  assert.equal(next.f.conditions.find(c=>c.id===protection).duration,599);
  assert.deepEqual(next.ally.conditions.map(c=>c.id),["poisoned",protection]);
  assert.equal(next.ally.conditions[1].duration,1199);
  assert.equal(next.ally.conditions[1].elapsedMs,1);
  assert.deepEqual(next.b.mountWards[0].conditions.map(c=>[c.id,c.duration]),[[protection,40],["death_ward",549]]);
  assert.deepEqual(leaveEffects(next.b,next.hero,6101),saved.ongoing);
});
test("field care and rests age poison protection without renewing the original or extended cast",()=>{
  const {hero,b,f,ally}=setup();
  hero.inventory=[{name:"Healing Potion",quantity:1}];
  f.conditions=[poisonWard()];
  ally.conditions=[poisonWard(1200)];
  const saved={hp:1,spent:0,ongoing:leaveEffects(b,hero,0)};
  const healed=care(hero,saved,{edition:"2014",action:{kind:"drink",name:"Healing Potion"}},()=>1,100).vitals;
  carryEffects(healed,saved,hero,100);
  assert.deepEqual(healed.ongoing,saved.ongoing);
  const short=restVitals(hero,healed,false,"2014","camp");
  carryEffects(short,healed,hero,hourMs);
  assert.deepEqual(short.ongoing,[{id:protection,spellLevel:2,until:2*hourMs,targets:[ally.id]}]);
  const long=restVitals(hero,short,true,"2014","night");
  carryEffects(long,short,hero,9*hourMs);
  assert.equal(long.ongoing,undefined);
});
test("dismissal preserves a living recruit's exact clock without giving it to a replacement or undoing a dispel",()=>{
  const {b,hero,ally}=setup();
  ally.conditions=[poisonWard()];
  const prior={hp:20,spent:0,ongoing:leaveEffects(b,hero,0)};
  const away=setup();
  away.ally.id="companion-lirael-whisper";
  restoreWard(away,prior,5000);
  assert.deepEqual(away.f.conditions,[]);
  assert.deepEqual(away.ally.conditions,[]);
  const saved={...prior,ongoing:leaveEffects(away.b,away.hero,10000,prior)};
  assert.deepEqual(saved.ongoing,prior.ongoing);
  const back=setup();
  restoreWard(back,saved,hourMs-1);
  assert.equal(back.ally.conditions[0].duration,1);
  assert.equal(back.ally.conditions[0].elapsedMs,5999);
  back.ally.conditions=[];
  assert.deepEqual(leaveEffects(back.b,back.hero,hourMs-1,saved),[]);
  assert.deepEqual(leaveEffects(away.b,away.hero,hourMs,prior),[]);
  assert.deepEqual(leaveEffects(away.b,away.hero,10000,{...prior,allies:{[ally.id]:{fallen:{dead:true}}}}),[]);
});
test("poison protection rejects forged durations, duplicates, stale identities, and preview entry",()=>{
  const {hero,b,f,ally}=setup();
  const valid={id:protection,spellLevel:2,until:hourMs};
  const recruit={...valid,targets:[ally.id]};
  const invalid=[{spellLevel:1},{spellLevel:10},{focus:true},{until:2*hourMs+1},{until:0},
    {targets:["player"]},{targets:["summon-1-0"]},{targets:[ally.id,mountedWard]}];
  assert.deepEqual(enterEffects(hero,{ongoing:invalid.map(p=>({...valid,...p}))},0),[]);
  assert.deepEqual(enterEffects(hero,{ongoing:[valid,valid,recruit]},0),[{...poisonWard(),targets:[ally.id]}]);
  const saved={hp:10,spent:0,ongoing:[valid,recruit,{...valid,targets:[mountedWard]}]};
  b.rules.edition="2024";
  restoreWard({b,hero},saved,0);
  assert.deepEqual(f.conditions,[]);
  assert.deepEqual(ally.conditions,[]);
  assert.deepEqual(leaveEffects(b,hero,0,saved),[]);
  b.rules.edition="2014";
  b.deathSaves={[ally.id]:{dead:true}};
  hero.inventory=[{...horse,id:"different"}];
  restoreWard({b,hero},saved,0);
  assert.equal(b.mountWards,undefined);
  assert.deepEqual(ally.conditions,[]);
  f.conditions=[poisonWard(1201),{...poisonWard(),elapsedMs:6000},{...poisonWard(),source:"enemy"}];
  assert.deepEqual(leaveEffects(b,hero,0,saved),[]);
});
