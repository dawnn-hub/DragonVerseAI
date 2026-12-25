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
import {attackVision,observer,searchSense,sees,seesInvisible,syncSight} from "../server/battleVision.ts";
import {companionReactions} from "../server/opportunity.ts";
import {illumination,playerSeesTarget,spellLight} from "../shared/rulesEngine/cover.ts";

test("an Inn hide check applies 2014 Halfling Lucky before Guidance",()=>{
  for(const edition of ["2014","2024"]){
    const {b,hero}=scenario("rogue",2);
    b.rules.edition=edition;
    b.frame.conditions.push({id:"guidance",name:"Guidance",source:"ally",duration:3});
    hero.race="Halfling";
    hero.dex=10;
    const dice=edition==="2014"?[1,14]:[1];
    const {events}=advanceBattle(b,{"0,0":5,"0,1":5},hero,{kind:"feature",id:"scout:hide"},()=>dice.shift());
    assert.equal(events.find(e=>e.sides===20).reroll?.to,edition==="2014"?14:undefined);
    assert.equal(b.effects.hidden,edition==="2014"?16:undefined);
    assert.ok(b.frame.conditions.some(c=>c.id==="guidance"));
    assert.deepEqual(dice,[]);
  }
});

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
    b.frame.conditions=b.frame.conditions.filter(c=>c.id!=="hidden");
    b.frame.conditions.push({id:"hidden",source:"mira",duration:-1,name:"Hidden"});
    const r=createResolver(()=>faces.shift());
    const found=detectHidden(b,foe.id,r);
    return {found,roll:r.events.find(e=>e.kind==="roll")};
  }
  return {b,hero,act,foe,search};
}
function nightPack(beast="giant_badger",edition="2014"){
  const {b,foe}=searchScenario("bandit",[],edition);
  b.sight.rows=["............"];
  foe.position.q=7;
  const ally={id:"summon-1",position:{q:1,r:0},currentHp:10,temporaryHp:0,conditions:[]};
  b.frame.party=[ally];
  b.summons={ids:[ally.id],rounds:10,beast};
  b.frame.focus={spellName:"conjure animals",spellLevel:3,roundsCast:1};
  return b;
}
test("2014 Giant Badger darkvision reaches exactly 30 ft and treats unlit hexes as dim after reload",()=>{
  const b=JSON.parse(JSON.stringify(nightPack()));
  const ally=b.frame.party[0],foe=b.frame.enemies[0];
  assert.equal(searchSense(b,ally,foe),"dim");
  const attack=attackVision(b,ally,foe);
  assert.ok(attack.attackerSees&&!attack.defenderSees);
  assert.ok(!sees(b,observer(b),foe));
  assert.ok(!sees(b,{...ally,id:"unrelated"},foe));
  foe.position.q=8;
  assert.equal(searchSense(b,ally,foe),"unseen");
  b.sight.dark.lights=[{q:9,r:0,radius:2,bright:0}];
  assert.equal(searchSense(b,ally,foe),"dim");
  foe.position.q=7;
  assert.equal(searchSense(b,ally,foe),"clear");
});
test("summon vision respects cover, hiding, invisibility and blindness",()=>{
  const b=nightPack(),ally=b.frame.party[0],foe=b.frame.enemies[0];
  b.sight.rows=["...#........"];
  assert.ok(!sees(b,ally,foe));
  b.sight.rows=["............"];
  for(const [actor,id] of [[foe,"invisible"],[foe,"hidden"],[ally,"blinded"]]){
    actor.conditions=[{id,duration:1}];
    assert.ok(!sees(b,ally,foe));
    actor.conditions=[];
  }
  assert.ok(sees(b,ally,foe));
});
test("a Giant Badger sees a departing foe in darkness, while a wolf's keen senses cannot grant a reaction",()=>{
  for(const beast of ["giant_badger","wolf"]){
    const b=nightPack(beast),foe=b.frame.enemies[0],r=createResolver(()=>1);
    foe.position.q=2;
    companionReactions(b,foe,{q:3,r:0},observer(b),r,{id:"mira"});
    assert.deepEqual(b.spentReactions??[],beast==="giant_badger"?b.summons.ids:[]);
    assert.equal(r.events.some(e=>e.kind==="reaction"),beast==="giant_badger");
  }
});
test("2014 bears and wolves do not see in darkness or inherit player senses, and preview is unchanged",()=>{
  for(const beast of ["brown_bear","polar_bear","black_bear","dire_wolf","wolf","giant_badger"]){
    const b=nightPack(beast,beast==="giant_badger"?"2024":"2014");
    b.sight.dark.playerRange=120;
    b.sight.playerBlindsight=60;
    const ally=b.frame.party[0],foe=b.frame.enemies[0];
    foe.position.q=2;
    assert.ok(sees(b,observer(b),foe));
    assert.equal(sees(b,ally,foe),false,beast);
  }
});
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
test("Sunlight Sensitivity lowers sight-based passive Perception and Search only",()=>{
  for(const template of ["wraith","wight"]){
    const {b,act,foe,search}=searchScenario(template);
    delete b.sight.dark;
    b.dayClockAtStart=8*3600000;
    act("hide",3); // Dexterity and proficiency make this enough only in sunlight.
    assert.ok(b.effects.hidden);
    const visual=search();
    assert.equal(visual.roll.faces.length,2);
    assert.match(visual.roll.name,/Sunlight Sensitivity/);
    foe.conditions.push({id:"blinded",duration:1});
    const auditory=search([18]);
    assert.equal(auditory.roll.faces.length,1);
    assert.doesNotMatch(auditory.roll.name,/Sunlight Sensitivity/);
    assert.ok(auditory.found);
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
  assert.equal(search().roll,undefined); // Too far to smell the adventurer.
  foe.position.q=1;
  assert.ok(search([1,14]).found); // Keen Smell, even while deafened.
});
test("Close Troll and Owlbear scent raises passive Perception without granting vision",()=>{
  for(const [monster,base] of [["troll",12],["owlbear",13]]){
    const {b,foe,act,search}=searchScenario(monster);
    b.frame.conditions.push({id:"invisibility",duration:4});
    foe.position.q=1;
    // Dexterity +4 and proficiency +2 make a 16 Stealth. The monster
    // detects it with +5 from smell. The target is still invisible.
    act("hide",10);
    assert.equal(b.effects?.hidden,undefined);
    const result=search([1,14],base+1);
    assert.deepEqual(result.roll.faces,[1,14]);
    assert.match(result.roll.name,/Keen Smell/);
    assert.equal(sees(b,foe,observer(b)),false);
    foe.conditions.push({id:"poisoned",duration:3});
    assert.deepEqual(search([14]).roll.faces,[14]);
  }
});
test("Keen hearing needs sound within 10 ft, and scent cannot follow through total cover",()=>{
  for(const beast of ["wolf","dire_wolf"]){
    const {b,foe,search}=searchScenario(beast);
    foe.position.q=2;
    assert.match(search([3,18]).roll.name,/Keen Hearing/);
    assert.equal(search([3,18]).roll.faces.length,2);
    foe.position.q=3;
    assert.doesNotMatch(search([18]).roll.name,/Keen/);
    foe.position.q=2;
    b.sight.rows=[".#.........."];
    b.spellZone=undefined;
    foe.conditions.push({id:"deafened",duration:2});
    assert.equal(search().roll,undefined);
  }
});
test("Owlbear keen sight cancels dim-light disadvantage outside its scent range",()=>{
  const {b,foe,search}=searchScenario("owlbear");
  b.sight.rows=["................"];
  foe.position.q=13; // 65 ft, beyond its 60 ft darkvision.
  b.sight.dark.lights=[{q:0,r:0,radius:2,bright:0}];
  const visual=search([17]);
  assert.match(visual.roll.name,/dim light.*Keen Sight/);
  assert.deepEqual(visual.roll.faces,[17]);
  b.rules.edition="2024";
  assert.doesNotMatch(search([17]).roll.name,/Keen|dim light/);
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

function checkPlayerSight(b,feet,expected){
  const foe=b.frame.enemies[0];
  foe.position={q:feet/5,r:0};
  assert.equal(sees(b,observer(b),foe),expected,"server sight at "+feet+" feet");
  assert.equal(playerSeesTarget(spellLight(b),b.position,foe.position,b.frame.conditions,foe.conditions),
    expected,"2014 targeting preview at "+feet+" feet");
}

test("Goggles of Night extend existing darkvision once and unequipping recomputes a resumed battle",()=>{
  const {b,hero}=searchScenario("bandit");
  b.sight.rows=[".".repeat(30)];
  const pair={name:"Goggles of Night",equipped:true,modifiers:{darkvision:60}};
  hero.inventory.push(pair,{...pair});
  syncSight(b,hero);
  checkPlayerSight(b,60,true);
  checkPlayerSight(b,65,false);
  hero.race="elf";
  syncSight(b,hero);
  checkPlayerSight(b,120,true);
  checkPlayerSight(b,125,false);
  const saved=JSON.parse(JSON.stringify(b));
  for(const item of hero.inventory)item.equipped=false;
  syncSight(saved,hero);
  checkPlayerSight(saved,60,true);
  checkPlayerSight(saved,65,false);
});

test("Robe of Eyes must be attuned and worn, reveals invisibility but not hiding, barriers or magical darkness",()=>{
  const {b,hero,foe}=searchScenario("bandit");
  b.sight.rows=[".".repeat(30)];
  delete b.sight.dark;
  foe.conditions=[{id:"invisibility",duration:2}];
  const robe={name:"Robe of Eyes",equipped:true};
  hero.inventory.push(robe);
  syncSight(b,hero);
  checkPlayerSight(b,15,false);
  robe.attuned=true;
  syncSight(b,hero);
  checkPlayerSight(b,120,true);
  assert.equal(seesInvisible(b,foe.position),true);
  checkPlayerSight(b,125,false);
  assert.equal(seesInvisible(b,foe.position),false);
  foe.conditions.push({id:"hidden",duration:-1});
  checkPlayerSight(b,15,false);
  foe.conditions.pop();
  b.sight.rows=[".#...."];
  checkPlayerSight(b,15,false);
  b.sight.rows=["......"];
  b.wild={form:"wolf"};
  checkPlayerSight(b,15,false);
  delete b.wild;
  b.spellZone={name:"darkness",tier:2,center:{q:2,r:0},rounds:3};
  b.frame.focus={spellName:"darkness"};
  checkPlayerSight(b,15,false);
  delete b.spellZone;
  robe.attuned=false;
  syncSight(b,hero);
  checkPlayerSight(b,15,false);
});

test("Truesight equipment bypasses invisibility, Blur and Darkness in range but not Fog Cloud or blindness",()=>{
  const {b,hero,foe}=searchScenario("bandit");
  hero.inventory.push({name:"Lens",equipped:true,modifiers:{truesight:30}});
  foe.conditions=[{id:"invisible",duration:1},{id:"blur",duration:3}];
  b.spellZone={name:"darkness",tier:2,center:{q:3,r:0},rounds:3};
  b.frame.focus={spellName:"darkness"};
  syncSight(b,hero);
  checkPlayerSight(b,30,true);
  assert.equal(attackVision(b,observer(b),foe).ignoresBlur,true);
  checkPlayerSight(b,35,false);
  assert.equal(attackVision(b,observer(b),foe).ignoresBlur,false);
  b.frame.conditions.push({id:"blinded",duration:1});
  checkPlayerSight(b,30,false);
  b.frame.conditions=[];
  b.frame.focus.spellName=b.spellZone.name="fog cloud";
  checkPlayerSight(b,30,false);
});

test("Sheet updates remove stale blindsight and Devil's Sight independently without changing the preview edition",()=>{
  const {b,hero,foe}=searchScenario("bandit");
  hero.class="warlock";
  hero.classFeatures.invocations=["Devil's Sight"];
  const mask={name:"Mask",equipped:true,requiresAttunement:true,attuned:true,modifiers:{blindsight:15}};
  hero.inventory.push(mask);
  syncSight(b,hero);
  foe.conditions=[{id:"invisible",duration:3}];
  checkPlayerSight(b,15,true);
  checkPlayerSight(b,20,false);
  mask.attuned=false;
  syncSight(b,hero);
  checkPlayerSight(b,15,false);
  foe.conditions=[];
  checkPlayerSight(b,20,true);
  hero.classFeatures.invocations=[];
  syncSight(b,hero);
  checkPlayerSight(b,20,false);
  b.rules.edition="2024";
  hero.inventory.push({name:"Robe of Eyes",equipped:true,attuned:true});
  syncSight(b,hero);
  assert.equal(sees(b,observer(b),foe),false);
});

test("An Inn attack rebuilds worn senses before resolving disadvantage against an invisible target",()=>{
  for(const attuned of [true,false]){
    const {b,hero,act}=scenario();
    hero.inventory.push({name:"Robe of Eyes",equipped:true,attuned});
    b.frame.enemies[0].conditions=[{id:"invisible",source:"g",duration:2}];
    const {events}=act({kind:"strike",target:"g"},4);
    assert.equal(events.find(e=>e.sides===20).faces.length,attuned?1:2);
    assert.equal(!!featureOptions(hero,b).find(o=>o.id==="scout:study:g"),attuned);
  }
});

import {goblinHide} from "../server/goblinHide.ts";
import {mountId} from "../server/mounted.ts";

function noticeArcher(kind,q,{condition,silent,wall,dim}={}){
  const {b,hero}=scenario("druid",8);
  const a=b.frame.enemies[0];
  b.sight.rows=[wall?".#..":"...."];
  if(dim)b.sight.dark={playerRange:0,lights:[{q:0,r:0,radius:4,bright:0}]};
  a.position={q,r:0};
  if(silent)a.conditions.push({id:"silenced",duration:1});
  const target={id:"ally",conditions:[],currentHp:20,position:{...b.position}};
  if(condition)target.conditions.push({id:condition,duration:1});
  if(kind==="mastiff"){
    b.mount={name:"Mastiff",position:target.position,hp:20};
    target.id=mountId;
  }else if(kind==="wild"){
    target.id="player";
    b.frame.conditions=target.conditions;
    b.wild={form:"dire_wolf"};
  }else{
    b.frame.party=[target];
    b.summons={ids:[target.id],beast:kind};
  }
  const r=createResolver(()=>10); // 16 Stealth, between normal and keen Perception.
  const hidden=goblinHide(b,hero,a,target,r);
  return {hidden,passive:r.events.at(-1)?.message?.match(/passive Perception (\d+)/)?.[1]};
}
test("Nimble Escape uses the same nearby senses for a summoned wolf, Wild Shape and a mastiff",()=>{
  for(const kind of ["wolf","wild","mastiff"]){
    assert.deepEqual(noticeArcher(kind,2),{hidden:false,passive:"18"});
    assert.deepEqual(noticeArcher(kind,3),{hidden:true,passive:"13"});
    assert.equal(noticeArcher(kind,2,{silent:true}).passive,"13");
    assert.equal(noticeArcher(kind,2,{condition:"deafened"}).passive,"13");
    assert.equal(noticeArcher(kind,2,{condition:"poisoned"}).passive,"13");
    assert.equal(noticeArcher(kind,2,{dim:true}).passive,"18");
    assert.equal(noticeArcher(kind,2,{wall:true}).passive,undefined);
  }
});
test("a silent adjacent archer can be smelled but a bear cannot use keen hearing",()=>{
  for(const kind of ["wolf","wild","mastiff","brown_bear"])
    assert.equal(noticeArcher(kind,1,{silent:true,condition:"deafened"}).passive,"18");
  assert.equal(noticeArcher("brown_bear",2).passive,"13");
});

function elementalScene(){
  const {b}=searchScenario("bandit");
  b.sight.rows=[".".repeat(32)];
  b.monsters.push({id:"flame",template:"fire_elemental",name:"Fire Elemental"});
  b.frame.enemies.push({id:"flame",currentHp:20,position:{q:2,r:0},conditions:[]});
  return b;
}
test("Fire Elemental illumination follows the source across reloads without changing the terrain",()=>{
  const b=elementalScene();
  const map=spellLight(b);
  for(const [q,sense] of [[8,"clear"],[9,"dim"],[14,"dim"],[15,"unseen"]]){
    checkPlayerSight(b,q*5,sense!=="unseen");
    assert.equal(searchSense(b,observer(b),b.frame.enemies[0]),sense);
  }
  const moved=JSON.parse(JSON.stringify(b));
  moved.frame.enemies[1].position.q=28;
  checkPlayerSight(moved,40,false);
  checkPlayerSight(moved,80,true);
  assert.equal(illumination(map,{q:8,r:0}),"bright");
  assert.deepEqual(moved.sight.dark.lights,[]);
  moved.frame.enemies[1].currentHp=0;
  checkPlayerSight(JSON.parse(JSON.stringify(moved)),80,false);
  b.rules.edition="2024";
  assert.equal(sees(b,observer(b),b.frame.enemies[1]),false);
});
test("light can reveal a second target without revealing its hidden source or passing through cover",()=>{
  const b=elementalScene(),source=b.frame.enemies[1];
  source.position.q=12;
  source.conditions=[{id:"hidden",duration:-1}];
  assert.equal(sees(b,observer(b),source),false);
  assert.equal(playerSeesTarget(spellLight(b),b.position,source.position,[],source.conditions),false);
  checkPlayerSight(b,20,true);
  b.frame.conditions=[{id:"blinded",duration:1}];
  checkPlayerSight(b,20,false);
  b.frame.conditions=[];
  b.sight.rows=["........#......."];
  checkPlayerSight(b,20,false);
  b.sight.rows=["................"];
  b.frame.focus={spellName:"darkness"};
  b.spellZone={name:"darkness",tier:2,center:source.position,rounds:4};
  checkPlayerSight(b,20,false);
});
test("shared hexes in 2014 still need light or a sense for both sight and Perception",()=>{
  const b=elementalScene(),other=b.frame.enemies[0];
  b.frame.enemies[1].position.q=12;
  checkPlayerSight(b,0,true);
  assert.equal(searchSense(b,observer(b),other),"dim");
  b.frame.enemies[1].currentHp=0;
  checkPlayerSight(b,0,false);
  assert.equal(sees(b,other,observer(b)),false);
  assert.equal(sees(b,observer(b),observer(b)),true);
  b.sight.dark.playerRange=60;
  checkPlayerSight(b,0,true);
  assert.equal(searchSense(b,observer(b),other),"dim");
  assert.equal(sees(b,other,observer(b)),false);
  b.rules.edition="2024";
  b.sight.dark.playerRange=0;
  assert.equal(sees(b,observer(b),other),true);
});

import {heroSunlightSensitivity} from "../server/innSunlight.ts";

function sunlitHero(cls="fighter"){
  const scene=scenario(cls,5);
  const {b,hero}=scene;
  hero.race="elf";
  hero.subrace="dark-elf";
  hero.inventory=[{type:"weapon",name:"Longsword",damage:"1d8 slashing",equipped:true}];
  b.dayClockAtStart=12*3600000;
  b.sight={q:-6,r:0,rows:[".".repeat(16)]};
  b.frame.enemies[0].position.q=1;
  return scene;
}

test("2014 character sheets apply Sunlight Sensitivity only when the attacker or target is sunlit",()=>{
  const {b,hero}=sunlitHero(),target=b.frame.enemies[0].position;
  assert.equal(heroSunlightSensitivity(b,hero,target),true);
  b.frame.focus={spellName:"darkness"};
  for(const [center,expected] of [[-3,true],[4,true],[0,false]]){
    b.spellZone={name:"darkness",center:{q:center,r:0},tier:2,rounds:2};
    assert.equal(heroSunlightSensitivity(b,hero,target),expected);
  }
  delete b.spellZone;
  b.dayClockAtStart=23*3600000;
  assert.equal(heroSunlightSensitivity(b,hero,target),false);
  b.dayClockAtStart=12*3600000;
  hero.race="drow";
  hero.subrace="purified";
  assert.equal(heroSunlightSensitivity(b,hero,target),false);
  hero.race="kobold";
  delete hero.subrace;
  assert.equal(heroSunlightSensitivity(b,hero,target),true);
  b.wild={form:"wolf"};
  assert.equal(heroSunlightSensitivity(b,hero,target),false);
  delete b.wild;
  b.rules.edition="2024";
  assert.equal(heroSunlightSensitivity(b,hero,target),false);
  delete b.dayClockAtStart;
  b.rules.edition="2014";
  assert.equal(heroSunlightSensitivity(b,hero,target),false);
});

test("Sunlight Sensitivity reaches weapon, readied weapon, opportunity, and spell-attack rolls",()=>{
  for(const mode of ["weapon","ready","opportunity","spell","cancelled"]){
    const {b,hero,act}=sunlitHero(mode==="spell"?"wizard":"fighter");
    let receipt;
    if(mode==="spell"){
      hero.spells={cantripsKnown:["Fire Bolt"]};
      b.frame.enemies[0].position.q=3;
      receipt=act({kind:"cast",spell:"Fire Bolt",tier:0,target:"g"});
    }else if(mode==="ready"||mode==="opportunity"){
      b.phase="reaction"; b.initiative.currentIndex=1;
      b.opportunity={mover:"g",target:"player",path:[],name:"Goblin",weapon:"Longsword",movementSpent:0};
      if(mode==="ready"){
        b.opportunity.readied=true;
        b.ready={weapon:"Longsword",reach:5};
      }
      receipt=act({kind:"opportunity",choice:"strike"});
    }else{
      if(mode==="cancelled")b.frame.enemies[0].conditions.push({id:"faerie_fire",duration:2});
      receipt=act({kind:"strike",target:"g"});
    }
    const roll=receipt.events.find(e=>e.kind==="roll"&&e.sides===20&&e.name?.startsWith("Mira"));
    assert.equal(roll.faces.length,mode==="cancelled"?1:2,mode);
    assert.ok(roll.name.includes("Sunlight Sensitivity"),mode);
  }
});

test("goblin Hide uses the hero's sight-based passive Perception in direct sunlight",()=>{
  const {b,hero}=sunlitHero(),archer=b.frame.enemies[0];
  archer.position.q=2;
  const target={...observer(b),currentHp:b.frame.hp};
  assert.equal(goblinHide(b,hero,archer,target,createResolver(()=>4)),true);
  b.dayClockAtStart=23*3600000;
  assert.equal(goblinHide(b,hero,archer,target,createResolver(()=>4)),false);
});
