// node --import tsx tests/innDispel.mjs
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
const mage=()=>({...hero,class:"wizard",int:18,inventory:[],spells:{
  prepared:["Dispel Magic"],slotsMax:{3:2,4:1},slotsUsed:{}}});
const cast=(target="e",tier=3)=>({kind:"cast",spell:"Dispel Magic",target,tier});
const spell=(id,spellLevel,source="e")=>({...status(id,source),name:id.replaceAll("_"," "),spellLevel});

test("one target, automatic dispel then independent checks for higher cast levels",()=>{
  const b=fixture("goblin"),pc=mage(),a=b.frame.enemies[0];
  a.conditions=[spell("mage_armor",1),spell("greater_invisibility",4),spell("shield",5),
    status("grappled"),spell("stunned",9)];
  a.conditions.at(-1).name="Power Word Stun";
  const rolls=[10,10];
  advanceBattle(b,map,pc,cast(),()=>rolls.shift());
  assert.equal(rolls.length,0);
  assert.deepEqual(a.conditions.map(c=>c.id),["shield","grappled","stunned"]);
  assert.deepEqual(b.dispelTargets[0].spells,["shield (level 5)"]);
  assert.equal(pc.spells.slotsUsed[3],1);
  assert.equal(b.frame.action,true);
});
test("upcast removes matching level without rolling, another Bless recipient retains focus",()=>{
  const b=fixture("goblin"),pc=mage(),f=b.frame;
  f.focus={spellName:"Bless",spellLevel:4,roundsCast:1};
  f.conditions=[spell("bless",4,"pc")];
  f.enemies[0].conditions=[spell("bless",4,"pc")];
  advanceBattle(b,map,pc,cast("e",4),()=>assert.fail("unneeded check"));
  assert.equal(f.focus.spellName,"Bless");
  assert.equal(f.conditions.length,1);
  assert.equal(f.enemies[0].conditions.length,0);
  f.action=false;delete f.casts;
  act(b,cast("player"),20,pc);
  assert.equal(f.focus,undefined);
});
test("a spell area is individually dispellable and ends its concentration",()=>{
  const b=fixture("goblin"),pc=mage();
  b.frame.focus={spellName:"moonbeam",spellLevel:2,roundsCast:1};
  b.spellZone={name:"moonbeam",tier:2,rounds:8,entered:[],center:{q:1,r:0},dc:15};
  act(b,cast("active-spell-zone"),1,pc);
  assert.equal(b.frame.focus,undefined);
  assert.equal(b.spellZone,undefined);
});
test("invalid or distant dispel spends nothing",()=>{
  const b=fixture("goblin"),pc=mage();
  assert.throws(()=>act(b,cast(),1,pc),/ongoing/);
  b.frame.enemies[0].conditions=[spell("mage_armor",1)];
  b.frame.enemies[0].position.q=25;
  assert.throws(()=>act(b,cast(),1,pc),/range/);
  assert.deepEqual(pc.spells.slotsUsed,{});
  assert.equal(b.frame.action,false);
});
test("countered Dispel Magic spends the slot and leaves Mage Armor active",()=>{
  const b=fixture(),pc=mage();
  b.frame.enemies[0].conditions=[spell("mage_armor",1)];
  act(b,cast(),1,pc);
  assert.equal(pc.spells.slotsUsed[3],1);
  assert.equal(b.frame.enemies[0].conditions[0].id,"mage_armor");
});

import {monsterDamage,pruneEnemyFocus} from "../server/monsterDamage.ts";
import {dispel,dispelTargets} from "../server/dispel.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";

function slowGroup(){
  const b=fixture(),caster=b.frame.enemies[0];
  const effect={...spell("slow",3),name:"Slow",duration:-1,saveDC:14};
  caster.conditions=[{...spell("mage_slow",3),name:"Slow",duration:10}];
  b.frame.conditions.push({...effect});
  b.frame.party.push({id:"ally",position:{q:0,r:1},currentHp:25,temporaryHp:0,conditions:[{...effect}]});
  return b;
}
test("Mage Slow is dispellable per recipient, not via its concentration marker",()=>{
  const b=slowGroup(),pc=mage(),r=createResolver(()=>assert.fail("unneeded roll"));
  const list=()=>dispelTargets(b,pc).map(t=>t.id);
  assert.deepEqual(list(),["player","ally"]);
  dispel(b,pc,"e",3,"wizard",r);
  dispel(b,pc,"ally",3,"wizard",r);
  assert.deepEqual(list(),["player"]);
  assert.equal(b.frame.enemies[0].conditions[0].id,"mage_slow");
  const resumed=JSON.parse(JSON.stringify(b));
  dispel(resumed,pc,"player",3,"wizard",r);
  assert.deepEqual(resumed.frame.enemies[0].conditions,[]);
  assert.deepEqual(dispelTargets(resumed,pc),[]);
});
test("Mage Slow concentration uses actual damage, includes temporary HP, and preserves unrelated effects",()=>{
  for(const [damage,face,broken] of [[0,1,false],[4,20,false],[4,1,true],[30,11,true],[50,20,true]]){
    const b=slowGroup(),caster=b.frame.enemies[0];
    caster.temporaryHp=5;
    const other={...spell("slow",3,"other"),duration:-1},legacy=spell("slow",3,"e"),hostile=spell("slow",3,"pc");
    b.frame.conditions.push(other,legacy);
    caster.conditions.push(hostile);
    const r=createResolver(()=>face);
    monsterDamage(b,caster)(r,[{name:"Impact",dice:String(damage),type:"force"}],{});
    assert.equal(r.events.filter(e=>e.sides===20).length,damage>0&&damage<45?1:0);
    assert.equal(caster.conditions.some(c=>c.id==="mage_slow"),!broken);
    assert.equal(b.frame.party[0].conditions.length,broken?0:1);
    assert.equal(b.frame.conditions.length,broken?2:3);
    assert.deepEqual(b.frame.conditions.slice(-2),[other,legacy]);
    assert.ok(caster.conditions.includes(hostile));
  }
});
test("incapacity immediately releases everyone, but one successful Slow save leaves the others affected",()=>{
  const b=slowGroup(),caster=b.frame.enemies[0],events=[];
  b.frame.conditions=[];
  pruneEnemyFocus(caster,events,false,b);
  assert.equal(events.length,0);
  assert.equal(b.frame.party[0].conditions.length,1);
  caster.conditions.push(status("incapacitated"));
  pruneEnemyFocus(caster,events,false,b);
  assert.deepEqual(b.frame.party[0].conditions,[]);
  assert.equal(events.length,1);
  pruneEnemyFocus(caster,events,false,b);
  assert.equal(events.length,1);
});

import {illumination,spellLight} from "../shared/rulesEngine/cover.ts";
test("Guiding Bolt lights just its target and Dispel uses the slot. Both Chill Touch timers form one spell",()=>{
  const pc=mage(),b=fixture("goblin"),a=b.frame.enemies[0];
  b.sight={q:0,r:0,rows:["...."],dark:{playerRange:0,lights:[]}};
  a.conditions=[spell("guiding_bolt",4,"pc"),spell("chill_touch",0,"pc"),spell("chill_undead",0,"pc"),
    spell("vicious_mockery",0,"pc"),spell("ray_of_frost",0,"pc")];
  assert.deepEqual(dispelTargets(b,pc)[0].spells,["Guiding Bolt (level 4)","Chill Touch (level 0)"]);
  const light=()=>illumination(spellLight(b),a.position);
  assert.equal(light(),"dim");
  assert.equal(illumination(spellLight(b),b.position),"dark");
  act(b,cast(),1,pc);
  assert.deepEqual(a.conditions.map(c=>c.id),["guiding_bolt","vicious_mockery","ray_of_frost"]);
  assert.equal(light(),"dim");
  b.frame.action=false;delete b.frame.casts;
  act(b,cast("e",4),1,pc);
  assert.equal(light(),"dark");
  assert.deepEqual(dispelTargets(b,pc),[]);
  a.conditions.push(spell("chill_undead",0,"pc"),{...spell("guiding_bolt",1,"pc"),duration:0});
  assert.deepEqual(dispelTargets(b,pc)[0].spells,["Chill Touch (level 0)"]);
  assert.equal(light(),"dark");
});

const ice=(tier=3)=>({kind:"cast",spell:"Armor of Agathys",target:"player",tier});
function iceCaster(){
  const pc=mage();
  pc.spells.prepared.push("Armor of Agathys");
  return pc;
}
test("2014 Armor of Agathys preserves concentration, replaces temporary HP and clears on Dispel Magic",()=>{
  const b=fixture("goblin"),pc=iceCaster(),f=b.frame;
  f.focus={spellName:"blur",spellLevel:2,roundsCast:0};
  f.conditions=[spell("blur",2,"pc")];
  act(b,ice(),12,pc);
  assert.equal(f.hp,150);
  assert.equal(f.temp,15);
  assert.equal(f.focus.spellName,"blur");
  assert.equal(f.conditions.find(c=>c.id==="armor_of_agathys").duration,600);
  assert.match(b.features.find(x=>x.id==="agathys-info").reason,/15 temporary HP · 15 cold/);
  f.action=false;delete f.casts;
  f.temp=4;
  act(b,ice(4),12,pc);
  assert.equal(f.temp,20);
  assert.equal(f.conditions.filter(c=>c.id==="armor_of_agathys").length,1);
  f.action=false;delete f.casts;
  act(b,cast("player"),1,pc);
  assert.equal(f.temp,20);
  assert.equal(f.focus,undefined);
  assert.ok(f.conditions.some(c=>c.id==="armor_of_agathys"));
  const r=createResolver(()=>20);
  dispel(b,pc,"player",4,"wizard",r);
  assert.equal(f.temp,0);
  assert.equal(f.conditions.length,0);
});
test("an invalid or countered Armor of Agathys cannot grant temporary HP or refresh the old pool",()=>{
  for(const edition of ["2014","2024"]){
    const b=fixture(),pc=iceCaster();
    b.rules.edition=edition;
    assert.throws(()=>act(b,edition==="2014"?{...ice(),target:"e"}:ice(),10,pc),RangeError);
    assert.deepEqual(pc.spells.slotsUsed,{});
    assert.equal(b.frame.temp,0);
  }
  const b=fixture(),pc=iceCaster();
  b.frame.temp=3;
  b.frame.conditions=[spell("armor_of_agathys",2,"pc")];
  act(b,ice(),10,pc);
  assert.equal(b.frame.temp,3);
  assert.equal(b.frame.conditions[0].duration,5);
  assert.equal(pc.spells.slotsUsed[3],1);
});
test("keeping existing temporary HP spends the cast without attaching a new retaliation effect",()=>{
  const b=fixture("goblin"),pc=iceCaster();
  b.frame.temp=9;
  act(b,{...ice(),keepTemp:true},10,pc);
  assert.equal(b.frame.temp,9);
  assert.equal(b.frame.action,true);
  assert.equal(pc.spells.slotsUsed[3],1);
  assert.ok(!b.frame.conditions.some(c=>c.id==="armor_of_agathys"));
  b.frame.action=false;delete b.frame.casts;
  act(b,{...ice(4),keepTemp:false},10,pc);
  assert.equal(b.frame.temp,20);
  assert.equal(b.frame.conditions.find(c=>c.id==="armor_of_agathys").spellLevel,4);
});

test("Lucky replaces one die per 2014 Dispel check and keeps both raw rolls on the trace",()=>{
  for(const [conditions,faces,success] of [
    [[],[1,10],true],[[],[1,1],false],[["poisoned"],[1,9,20],false],
    [["poisoned"],[1,10,18],true],[["poisoned"],[1,1,20],false],
    [["foresight"],[9,1,10],true],[["foresight"],[15,1],true],
    [["poisoned","foresight"],[1,10],true]
  ]){
    const b=fixture("goblin"),pc={...mage(),race:"Lightfoot Halfling"},target=b.frame.enemies[0];
    b.frame.conditions=conditions.map(id=>status(id,"ally"));
    target.conditions=[spell("shield",4)];
    const queue=[...faces],r=createResolver(()=>queue.shift());
    dispel(b,pc,"e",3,"wizard",r);
    assert.equal(!target.conditions.length,success);
    assert.deepEqual(r.events.filter(e=>e.kind==="roll").flatMap(e=>e.faces),faces);
    assert.equal(r.events.filter(e=>e.name?.includes("Lucky")).length<=1,true);
  }
});

test("dispelling invisibility exposes a fear source before the next ability check",()=>{
  const b=fixture("goblin"),pc=mage(),a=b.frame.enemies[0];
  a.conditions=[spell("greater_invisibility",4),spell("shield",5)];
  b.frame.conditions=[status("frightened","e")];
  const faces=[10,20,1],r=createResolver(()=>faces.shift());
  dispel(b,pc,"e",3,"wizard",r);
  assert.deepEqual(r.events.filter(e=>e.kind==="roll").map(e=>e.faces),[[10],[20,1]]);
  assert.deepEqual(a.conditions.map(c=>c.id),["shield"]);
});

test("Dispel uses the spell's class ability and Improved Abjuration replaces Jack of All Trades",()=>{
  for(const [wizard,bonus] of [[9,3],[10,6]]){
    const b=fixture("goblin"),pc={...mage(),cha:12,level:wizard+5,
      classFeatures:{subclasses:{wizard:"abjuration"},classLevels:{wizard,bard:5}}};
    b.frame.enemies[0].conditions=[spell("shield",5)];
    const r=createResolver(()=>10);
    dispel(b,pc,"e",3,"bard",r);
    assert.equal(r.events[0].bonus,bonus);
    assert.equal(b.frame.enemies[0].conditions.length,wizard===9?1:0);
  }
});

test("Dispel Magic checks the guardian's original tier from the nearest reachable edge and leaves other effects alone",()=>{
  for(const [tier,face,removed] of [[3,1,false],[3,19,true],[4,1,true]]){
    const b=fixture("goblin"),pc=mage();
    b.frame.focus={spellName:"bless",spellLevel:1,roundsCast:1};
    b.frame.conditions=[spell("bless",1,"pc")];
    b.guardians=[25,5].map((q,i)=>({id:"guardian-battle-"+i,tier:4,rounds:100,dc:15,dealt:20,
      cells:[{q,r:0},{q:q-1,r:0},{q:q-1,r:1}]}));
    const events=act(b,cast("guardian-battle-0",tier),face,pc);
    assert.equal(b.guardians.length,removed?1:2);
    assert.equal(b.guardians.at(-1).id,"guardian-battle-1");
    assert.equal(b.guardians.at(-1).dealt,20);
    assert.equal(b.frame.focus.spellName,"bless");
    assert.equal(events.some(e=>e.kind==="roll"&&e.sides===20),tier<4);
  }
});

test("Guardian of Faith and Spiritual Weapon expire separately on their caster's initiative",()=>{
  const b=fixture("goblin");
  b.guardians=[{id:"guardian-battle-0",tier:4,rounds:1,dc:15,dealt:0,cells:[{q:7,r:0},{q:8,r:0},{q:8,r:-1}]}];
  b.spiritualWeapon={position:{q:1,r:0},source:"cleric",tier:2,rounds:3};
  act(b,"end");
  for(let i=0;i<6&&b.phase!=="player";i++)act(b,b.phase==="reaction"?{kind:"react",choice:"pass"}:"advance");
  assert.equal(b.phase,"player");
  assert.ok(!b.guardians?.length);
  assert.equal(b.spiritualWeapon.rounds,2);
});
