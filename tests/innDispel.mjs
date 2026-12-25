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

test("Lucky replaces one die per 2014 Dispel check and records the original face",()=>{
  for(const [conditions,faces,success] of [
    [[],[1,10],true],[[],[1,1],false],[["poisoned"],[1,9,20],false],
    [["poisoned"],[1,10,18],true],[["poisoned"],[1,1,20],false],
    [["foresight"],[9,1,10],true],[["foresight"],[15,1,3],true],
    [["poisoned","foresight"],[1,10],true]
  ]){
    const b=fixture("goblin"),pc={...mage(),race:"Lightfoot Halfling"},target=b.frame.enemies[0];
    b.frame.conditions=conditions.map(id=>status(id,"ally"));
    target.conditions=[spell("shield",4)];
    const queue=[...faces],r=createResolver(()=>queue.shift());
    dispel(b,pc,"e",3,"wizard",r);
    assert.equal(!target.conditions.length,success);
    const [check]=r.events.filter(e=>e.kind==="roll");
    assert.deepEqual(queue,[]);
    assert.equal(check.reroll.from,1);
    assert.equal(check.reroll.to,faces.at(-1));
    const initial=[...check.faces];
    initial[check.reroll.index]=check.reroll.from;
    assert.deepEqual(initial,faces.slice(0,-1));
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

import {command} from "../shared/rulesEngine/battle.ts";
import {mountActor,mountId} from "../server/mounted.ts";
const protection="Protection from Poison",protectionId="protection_from_poison";
const protect=(target="player",tier=2,restore)=>command.parse({kind:"cast",spell:protection,target,tier,restore});
const venom="inn-spider-venom";
const toxin=source=>({...status("poisoned",source),name:"Poisoned"});
const toxinId=source=>({id:"poisoned",name:"Poisoned",source});
const protector=()=>({...hero,class:"cleric",wis:16,inventory:[],
  spells:{prepared:[protection,"Dispel Magic"],slotsMax:{1:2,2:2,3:2,4:2},slotsUsed:{}}});
function poisonedAlly(b,id="companion-thrain-ironforge"){
  const ally={id,currentHp:22,temporaryHp:0,position:{q:0,r:1},
    conditions:[toxin("food"),toxin(venom),status("paralyzed",venom),status("paralyzed","Ghoul claws")]};
  b.frame.party.push(ally);
  b.initiative.combatants.push({id,name:"Ally",type:"companion",initiative:4,isActive:true,maxHp:34});
  b.partyResources[id]={wind:false,used:{}};
  return ally;
}
test("Protection from Poison chooses one toxin, removes only its linked paralysis, keeps concentration and dispels at the actual tier",()=>{
  const b=fixture("goblin"),pc=protector(),ally=poisonedAlly(b);
  b.frame.focus={spellName:"Bless",spellLevel:1,roundsCast:0};
  b.frame.conditions=[spell("bless",1,"pc")];
  advanceBattle(b,map,pc,protect(ally.id,4,toxinId(venom)),()=>assert.fail("explicit toxin"));
  assert.deepEqual(ally.conditions.map(c=>c.source),["food","Ghoul claws","pc"]);
  assert.deepEqual(ally.conditions.map(c=>c.id),["poisoned","paralyzed",protectionId]);
  assert.equal(ally.conditions.at(-1).duration,600);
  assert.equal(ally.currentHp,22);
  assert.equal(b.frame.focus.spellName,"Bless");
  assert.equal(b.frame.action,true);
  assert.deepEqual(pc.spells.slotsUsed,{4:1});
  assert.deepEqual(dispelTargets(b,pc).find(t=>t.id===ally.id).spells,["protection from poison (level 4)"]);
  b.frame.action=false;delete b.frame.casts;
  act(b,cast(ally.id,3),1,pc);
  assert.ok(ally.conditions.some(c=>c.id===protectionId));
  b.frame.action=false;delete b.frame.casts;
  act(b,cast(ally.id,4),1,pc);
  assert.deepEqual(ally.conditions.map(c=>c.source),["food","Ghoul claws"]);
});
test("unselected toxins use a single replayable roll after counters, with no roll for one or zero",()=>{
  for(const n of [0,1,3]){
    const b=fixture("goblin"),pc=protector();
    b.frame.conditions=["food","needle","mist"].slice(0,n).map(toxin);
    const copy=JSON.parse(JSON.stringify({b,pc}));
    const events=act(b,protect(),2,pc);
    assert.deepEqual(act(copy.b,protect(),2,copy.pc),events);
    assert.deepEqual(events.filter(e=>e.kind==="roll").map(e=>e.sides),n===3?[3]:[]);
    assert.deepEqual(b.frame.conditions.map(c=>c.source),n===3?["food","mist","pc"]:["pc"]);
    assert.equal(b.frame.conditions.at(-1).id,protectionId);
  }
  const b=fixture(),pc=protector(),ally=poisonedAlly(b);
  const events=advanceBattle(b,map,pc,protect(ally.id),()=>assert.fail("countered before choice")).events;
  assert.ok(events.some(e=>e.message?.includes("interrupted")));
  assert.deepEqual(ally.conditions.map(c=>c.source),["food",venom,venom,"Ghoul claws"]);
  assert.deepEqual(pc.spells.slotsUsed,{2:1});
});
test("Protection from Poison checks components, level, recipient and poison identity before spending any resources",()=>{
  for(const mode of ["tier","preview","unprepared","spent","silence","hands","classes","range","stale","wrong","dead"]){
    const b=fixture("goblin"),pc=protector(),ally=poisonedAlly(b);
    const c=protect(ally.id,mode==="tier"?1:2,toxinId(venom));
    if(mode==="preview")b.rules.edition="2024";
    if(mode==="unprepared")pc.spells.prepared=[];
    if(mode==="spent")pc.spells.slotsUsed={2:2};
    if(mode==="silence")b.frame.conditions.push(status("silenced","trap"));
    if(mode==="hands")pc.inventory=["Mace","Shield"].map(name=>({name,type:"weapon",equipped:true}));
    if(mode==="classes")pc.classFeatures={classLevels:{cleric:1,wizard:7}};
    if(mode==="range")ally.position={q:2,r:0};
    if(mode==="stale")ally.conditions[1].duration=0;
    if(mode==="wrong")c.restore={id:"paralyzed",name:"paralyzed",source:venom};
    if(mode==="dead")b.deathSaves={[ally.id]:{dead:true}};
    const prior=structuredClone(pc.spells.slotsUsed);
    assert.throws(()=>act(b,c,1,pc),RangeError,mode);
    assert.equal(b.frame.action,false,mode);
    assert.deepEqual(pc.spells.slotsUsed,prior,mode);
  }
});
test("Protection from Poison respects Distant, Extended, Quickened and Subtle Spell on a multiclass sheet",()=>{
  for(const [index,name] of ["Quickened Spell","Distant Spell","Extended Spell","Subtle Spell"].entries()){
    const b=fixture(index===3?"mage":"goblin"),pc=protector(),ally=poisonedAlly(b);
    pc.classFeatures={classLevels:{cleric:3,sorcerer:5},metamagic:[name]};
    b.effects={"arcane:metamagic":index+1};
    if(index===1)ally.position={q:6,r:0};
    if(index===3)b.frame.conditions.push(status("silenced","foe"));
    act(b,protect(ally.id,2,toxinId("food")),1,pc);
    assert.equal(ally.conditions.at(-1).duration,index===2?1200:600);
    assert.equal(ally.conditions.at(-1).id,protectionId);
    assert.equal(b.frame.bonus,index===0);
    assert.equal(b.frame.action,index!==0);
    assert.equal(b.resources.features["arcane:spent"],index===0?2:1);
  }
});
test("Protection from Poison can ward a surviving spirit without ending its summoning spell",()=>{
  const b=fixture("goblin"),pc=protector(),ally=poisonedAlly(b,"summon-1-0");
  b.frame.focus={spellName:"Conjure Animals",spellLevel:3,roundsCast:0};
  b.summons={ids:[ally.id],rounds:20,beast:"dire_wolf",order:"auto"};
  act(b,protect(ally.id,2,toxinId("food")),1,pc);
  assert.deepEqual(b.summons.ids,[ally.id]);
  assert.equal(b.frame.focus.spellName,"Conjure Animals");
  assert.deepEqual(ally.conditions.map(c=>c.source),[venom,venom,"Ghoul claws","pc"]);
});
test("Protection from Poison on a stable mount keeps Ghoul Claws and wake timing. Dispel cannot restore its venom",()=>{
  const b=fixture("goblin"),pc=protector();
  b.mount={id:"horse",name:"Riding Horse",maxHp:13,hp:0,riding:false,position:{q:0,r:1},venom:10,venomElapsedMs:55,
    stable:true,wakeRounds:600,wakeElapsedMs:700,paralysis:4};
  act(b,protect(mountId,2,toxinId(venom)),1,pc);
  assert.equal(b.mount.venom,undefined);
  assert.equal(b.mount.venomElapsedMs,undefined);
  assert.ok(mountActor(b,true).conditions.some(c=>c.id===protectionId));
  b.frame.action=false;delete b.frame.casts;
  act(b,cast(mountId),1,pc);
  assert.ok(!mountActor(b,true).conditions.some(c=>c.id===protectionId));
  assert.equal(b.mount.venom,undefined);
  assert.equal(b.mount.paralysis,4);
  assert.equal(b.mount.stable,true);
  assert.equal(b.mount.wakeRounds,600);
  assert.equal(b.mount.wakeElapsedMs,700);
});
test("Slow preserves the chosen poison across reload and delays random selection until resolution",()=>{
  for(const option of ["chosen","stale","random"]){
    const b=fixture("goblin"),pc=protector(),ally=poisonedAlly(b);
    b.frame.conditions.push(status("slow","foe"));
    const start=act(b,protect(ally.id,2,option==="random"?undefined:toxinId(venom)),11,pc);
    assert.deepEqual(start.filter(e=>e.kind==="roll").map(e=>e.sides),[20]);
    const saved=JSON.parse(JSON.stringify(b)),a=saved.frame.party[0];
    saved.round++;
    saved.frame.action=false;
    delete saved.frame.casts;
    saved.frame.conditions=[];
    if(option==="stale")a.conditions[1].source="other";
    a.conditions.unshift(toxin("new"));
    const finish=act(saved,"completeCast",1,pc);
    assert.deepEqual(finish.filter(e=>e.kind==="roll").map(e=>e.sides),option==="random"?[3]:[]);
    assert.deepEqual(a.conditions.map(c=>c.source),option==="random"?["food",venom,venom,"Ghoul claws","pc"]:
      option==="chosen"?["new","food","Ghoul claws","pc"]:["new","food","other",venom,"Ghoul claws"]);
    assert.deepEqual(pc.spells.slotsUsed,{2:1});
    assert.equal(saved.frame.action,true);
  }
});

import {hurtHero} from "../server/actorTurns.ts";
import {enterEffects,enterFocus,leaveEffects} from "../server/innOngoing.ts";

const falseLife=(tier=1,keepTemp)=>({kind:"cast",spell:"False Life",target:"player",tier,...(keepTemp===undefined?{}:{keepTemp})});
function necromancer(){
  const pc=mage();
  pc.spells.prepared.push("False Life");
  pc.spells.slotsMax[1]=4;
  return pc;
}
function freeAction(b){
  b.frame.action=false;
  delete b.frame.casts;
}
test("False Life rolls the selected slot's pool, preserves focus and removes the prior ward only when replaced",()=>{
  const b=fixture("goblin"),pc=necromancer(),f=b.frame;
  f.hp=129;
  f.temp=5;
  f.focus={spellName:"blur",spellLevel:2,roundsCast:0};
  f.conditions=[spell("blur",2,"pc"),spell("armor_of_agathys",1,"pc")];
  const keep=act(b,falseLife(1,true),3,pc).find(e=>e.kind==="roll");
  assert.deepEqual(keep.faces,[3]);
  assert.equal(keep.total,7);
  assert.equal(f.temp,5);
  assert.ok(f.conditions.some(c=>c.id==="armor_of_agathys"));
  freeAction(b);
  const replace=act(b,falseLife(4,false),4,pc).find(e=>e.kind==="roll");
  assert.deepEqual(replace.faces,[4]);
  assert.equal(replace.total,23);
  assert.equal(f.temp,23);
  assert.equal(f.hp,129);
  assert.equal(f.focus.spellName,"blur");
  assert.equal(f.action,true);
  assert.deepEqual(pc.spells.slotsUsed,{1:1,4:1});
  assert.deepEqual(f.conditions.map(c=>c.id),["blur","false_life"]);
  assert.equal(f.conditions[1].duration,600);
  assert.ok(b.dispelTargets[0].spells.includes("false life (level 4)"));
  assert.match(b.features.find(o=>o.id==="false-life-info").reason,/23 temporary HP/);
  dispel(b,pc,"player",3,"wizard",createResolver(()=>1));
  assert.equal(f.temp,23);
  dispel(b,pc,"player",4,"wizard",createResolver(()=>{throw new Error("automatic dispel")}));
  assert.equal(f.temp,0);
  assert.deepEqual(f.conditions,[]);
});

test("False Life runs ordinary components, readiness, action, Counterspell and Slow checks before rolling",()=>{
  for(const issue of ["preview","unprepared","occupied hands","empty pouch","out of slots","target","silence","spent action"]){
    const b=fixture("goblin"),pc=necromancer(),c=falseLife();
    if(issue==="preview")b.rules.edition="2024";
    if(issue==="unprepared")pc.spells.prepared=["Dispel Magic"];
    if(issue==="occupied hands")pc.inventory=["mainHand","offHand"].map((equippedSlot,i)=>({
      id:"sword"+i,name:"Longsword",type:"weapon",equipped:true,equippedSlot
    }));
    if(issue==="empty pouch")pc.inventory=[{id:"pouch",name:"Component Pouch",quantity:0}];
    if(issue==="out of slots")pc.spells.slotsUsed={1:4};
    if(issue==="target")c.target="e";
    if(issue==="silence")b.frame.conditions=[status("silenced")];
    if(issue==="spent action")b.frame.action=true;
    const prior=pc.spells.slotsUsed;
    assert.throws(()=>act(b,c,2,pc),RangeError,issue);
    assert.deepEqual(pc.spells.slotsUsed,prior,issue);
    assert.equal(b.frame.temp,0,issue);
  }
  const ward=spell("armor_of_agathys",1,"pc");
  const b=fixture("mage"),pc=necromancer();
  b.frame.temp=3;
  b.frame.conditions=[ward];
  const counter=act(b,falseLife(),4,pc);
  assert.ok(counter.some(e=>e.message?.includes("ounterspell")));
  assert.equal(counter.some(e=>e.kind==="roll"&&e.sides===4),false);
  assert.equal(b.frame.temp,3);
  assert.equal(pc.spells.slotsUsed[1],1);
  const delayed=fixture("goblin"),caster=necromancer();
  delayed.frame.conditions=[status("slow","e")];
  const events=act(delayed,falseLife(1),20,caster);
  assert.equal(events.filter(e=>e.kind==="roll"&&e.sides===4).length,0);
  assert.equal(delayed.frame.temp,0);
  assert.equal(delayed.delayedCast.command.spell,"False Life");
  assert.equal(caster.spells.slotsUsed[1],1);
  delayed.round++;
  freeAction(delayed);
  act(delayed,{kind:"completeCast"},4,caster);
  assert.equal(delayed.frame.temp,8);
  assert.equal(caster.spells.slotsUsed[1],1);
});

test("False Life can use carried distilled spirits as a nonconsumed component",()=>{
  const b=fixture("goblin"),pc=necromancer();
  pc.inventory=[{id:"pouch",name:"Component Pouch",quantity:0},
    {id:"spirits",name:"Distilled Spirits",quantity:1}];
  act(b,falseLife(),2,pc);
  assert.equal(b.frame.temp,6);
  assert.equal(pc.inventory[1].quantity,1);
});

test("Fiendish Vigor requires an eligible sheet and casts at will as an action with no material or slot cost",()=>{
  for(const mode of ["legal","low level","no invocation","preview","silenced"]){
    const b=fixture("goblin"),pc={...hero,class:"warlock",level:mode==="low level"?1:2,
      classFeatures:{invocations:mode==="no invocation"?[]:["Fiendish Vigor"]},
      spells:{known:[],slotsMax:{1:2},slotsUsed:{1:2}},
      inventory:[{id:"pouch",name:"Component Pouch",quantity:0}]};
    if(mode==="preview")b.rules.edition="2024";
    if(mode==="silenced")b.frame.conditions=[status("silenced")];
    const invoke={kind:"feature",id:"arcane:vigor"};
    if(mode!=="legal"){
      assert.throws(()=>act(b,invoke,4,pc),RangeError,mode);
      assert.equal(b.frame.temp,0);
      continue;
    }
    act(b,invoke,4,pc);
    assert.equal(b.frame.temp,8);
    assert.equal(b.frame.action,true);
    assert.equal(b.frame.conditions[0].spellLevel,1);
    freeAction(b);
    act(b,{...invoke,id:"arcane:vigor:keep"},1,pc);
    assert.equal(b.frame.temp,8);
    assert.deepEqual(pc.spells.slotsUsed,{1:2});
  }
});

test("False Life spends down on damage, survives travel at its remaining value and expires without healing",()=>{
  const b=fixture("goblin"),pc=necromancer();
  act(b,falseLife(1),4,pc);
  const hit=dice=>hurtHero(b,pc,{attacker:"Test",attack:"Hit",dice,damageType:"bludgeoning",
    critical:false,ac:0,total:0},false,createResolver(()=>1));
  hit("1d4+3");
  assert.equal(b.frame.temp,4);
  assert.equal(b.frame.hp,150);
  const ledger={hp:150,spent:0,ongoing:leaveEffects(b,pc,0)};
  const entry={id:"false_life",spellLevel:1,temp:4,until:3600000};
  assert.deepEqual(ledger.ongoing,[entry]);
  const reloaded=fixture("goblin");
  const effects=enterEffects(pc,structuredClone(ledger),2450);
  reloaded.frame.conditions.push(...effects);
  enterFocus(reloaded,pc,effects);
  assert.equal(reloaded.frame.temp,4);
  assert.equal(reloaded.frame.conditions[0].elapsedMs,2450);
  assert.deepEqual(leaveEffects(reloaded,pc,2450),[entry]);
  assert.deepEqual(enterEffects(pc,ledger,3600000),[]);
  for(const invalid of [{...entry,temp:9},{...entry,until:7200001}]){
    assert.deepEqual(enterEffects(pc,{...ledger,ongoing:[invalid]},0),[]);
  }
  assert.deepEqual(enterEffects(pc,{...ledger,ongoing:[entry,{...entry,id:"armor_of_agathys"}]},0),[]);
  hit("1d4+4");
  assert.equal(b.frame.temp,0);
  assert.equal(b.frame.hp,149);
  assert.equal(b.frame.conditions.some(c=>c.id==="false_life"),false);
  assert.deepEqual(leaveEffects(b,pc,0),[]);
});

test("False Life expires once on the caster clock while Armor of Agathys replaces it cleanly",()=>{
  const b=fixture("goblin"),pc=iceCaster();
  b.frame.temp=7;
  b.frame.conditions=[{...spell("false_life",1,"pc"),duration:1}];
  const foe=b.frame.enemies[0];
  foe.conditions=[{...status("stunned"),duration:2}];
  act(b,{kind:"end"},1,pc);
  const events=act(b,{kind:"advance"},1,pc);
  assert.equal(b.frame.temp,0);
  assert.equal(b.frame.conditions.some(c=>c.id==="false_life"),false);
  assert.equal(events.filter(e=>e.message?.includes("False Life expires")).length,1);

  b.frame.temp=7;
  b.frame.conditions=[spell("false_life",1,"pc")];
  act(b,ice(),1,pc);
  assert.equal(b.frame.temp,15);
  assert.deepEqual(b.frame.conditions.map(c=>c.id),["armor_of_agathys"]);
});
