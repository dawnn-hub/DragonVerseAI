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

import {stabilize,tendCompanion} from "../server/firstAid.ts";
import {contest,escapeGrip,hold,tryEscape,grabProneHero} from "../server/grapple.ts";
import {MONSTER_REGISTRY} from "../shared/innMonsters.ts";
import {scoutFeature} from "../server/scoutFeatures.ts";

function guided(){
  const state=setup();
  state.hero.spells.cantripsKnown=["Guidance"];
  state.ally.position=at(1);
  const cast=(target="player")=>{
    state.act({kind:"cast",target,spell:"Guidance",tier:0});
    assert.equal(state.f.focus.spellName,"guidance");
    state.f.action=false;
    delete state.f.casts;
  };
  return {...state,cast};
}
const guidedRolls=r=>r.events.filter(e=>e.sides===4&&e.name.startsWith("Guidance · "));

test("Guidance on Medicine belongs to the healer and is spent once on a recoverable miss",()=>{
  for(const [face,spent,stable] of [[10,false,true],[9,true,true],[7,true,false],[5,false,false]]){
    const {b,f,hero,ally,cast}=guided();
    cast();
    ally.currentHp=0;
    hero.wis=10;
    const r=createResolver(n=>n===4?1:face);
    tendCompanion(b,hero,ally.id,r);
    assert.equal(!!b.deathSaves?.[ally.id]?.stable,stable);
    assert.equal(!!f.focus,!spent);
    assert.equal(guidedRolls(r).length,spent?1:0);
    assert.equal(f.conditions.some(c=>c.id==="guidance"),!spent);
  }
  const {b,f,hero,ally,cast}=guided();
  cast(ally.id);
  const r=engine(9);
  const victim={...ally,id:"player",currentHp:0,conditions:[]};
  stabilize(b,r,"Thrain",victim,0,ally,hero);
  assert.ok(b.deathSaves.player.stable);
  assert.ok(!f.focus);
  assert.ok(!ally.conditions.some(c=>c.id==="guidance"));
});

test("2014 Halfling Lucky belongs to the hero's grapple contest die",()=>{
  const {b,hero,enemy}=setup();
  const dice=[1,14,1],r=createResolver(()=>dice.shift());
  assert.ok(contest(b,{...hero,race:"Stout Halfling"},MONSTER_REGISTRY.goblin,enemy,r,"Shove").success);
  assert.deepEqual(dice,[]);
  const [athletics,defense]=r.events.filter(e=>e.kind==="roll");
  assert.equal(athletics.reroll.to,14);
  assert.equal(defense.reroll,undefined);
});

test("Guidance on opposed Athletics must break an attacking tie but can preserve a hold by tying",()=>{
  const goblin=MONSTER_REGISTRY.goblin;
  for(const [attack,defense,spent,success] of [[10,10,true,true],[11,10,false,true],[6,10,false,false]]){
    const {b,f,hero,enemy,cast}=guided();
    cast();
    const rolls=[attack-5,defense,1]; // hero +7, goblin +2
    const r=createResolver(()=>rolls.shift());
    assert.equal(contest(b,hero,goblin,enemy,r,"Shove").success,success);
    assert.equal(!!f.focus,!spent);
    assert.equal(guidedRolls(r).length,spent?1:0);
  }
  for(const bonus of [1,2]){
    const {b,f,hero,enemy,cast}=guided();
    cast();
    hold(b,hero,goblin,enemy,12);
    enemy.currentHp=10;
    const rolls=[10,3,bonus]; // Goblin 12 vs hero 10, who needs only a tie
    const r=createResolver(()=>rolls.shift());
    assert.ok(tryEscape(b,hero,enemy,r));
    assert.equal(!!b.grip,bonus===2);
    assert.equal(f.focus,undefined);
    assert.equal(guidedRolls(r).length,1);
  }
});

test("Guidance applies to resisting and escaping a grapple with different tie outcomes",()=>{
  for(const escaping of [false,true]){
    const {b,f,hero,enemy,cast}=guided();
    enemy.position=at(-1);
    b.monsters[0].template="zombie";
    f.enemies.push({...enemy,id:"other",position:at(1)});
    cast();
    const rolls=escaping?[4,11,1]:[11,4,1]; // zombie 12, hero 11 + 1
    const r=createResolver(()=>rolls.shift());
    if(escaping){
      f.conditions.push({id:"grappled",duration:-1,source:enemy.id});
      escapeGrip(b,hero,r);
    }else{
      f.conditions.push({id:"prone",duration:-1,source:"fall"});
      assert.ok(grabProneHero(b,hero,enemy,r));
    }
    assert.equal(f.conditions.some(c=>c.id==="grappled"),escaping);
    assert.equal(f.focus,undefined);
  }
});

test("Guidance only affects a zone escape check, never its saving throw or another caster's focus",()=>{
  for(const edition of ["2014","2024"]){
    const {b,hero,f,cast}=setup("Web");
    f.conditions.push({id:"guidance",name:"Guidance",duration:10,spellLevel:0,source:"ally"});
    cast();
    b.round++;
    zoneStart(b,hero,engine(),"player");
    b.rules.edition=edition;
    assert.ok(bound(f));
    assert.ok(f.conditions.some(c=>c.id==="guidance"));
    f.action=false;
    const r=createResolver(n=>n===4?1:b.spellZone.dc-2);
    assert.ok(escapeZone(b,hero,r,"player"));
    assert.equal(bound(f),edition==="2024");
    assert.equal(guidedRolls(r).length,edition==="2014"?1:0);
    assert.equal(f.focus.spellName,"web");
  }
});

test("Guidance adjusts Stealth and Recall without printing hidden thresholds",()=>{
  for(const hide of [true,false]){
    const {hero,b,f,cast}=guided();
    cast();
    const r=createResolver(n=>n===4?1:hide?8:7);
    scoutFeature(hero,b,hide?"scout:hide":"scout:study:enemy",r);
    if(hide)assert.equal(b.effects.hidden,9);
    else assert.ok(r.events.some(e=>e.message?.includes("Goblin · AC")));
    assert.ok(!f.focus);
    assert.equal(guidedRolls(r).length,1);
    assert.ok(r.events.every(e=>!/(?:vs|DC) \d/.test(e.message??e.name)));
  }
});

test("2014 support cantrips need a known spell and a reachable recipient, replace focus and leave slots intact",()=>{
  const {act,f,hero,ally,b}=setup();
  const give={kind:"cast",spell:"Guidance",tier:0,target:ally.id};
  ally.position=at(1);
  assert.throws(()=>act(give));
  hero.spells.cantripsKnown=["Guidance","Resistance"];
  ally.position=at(2);
  assert.throws(()=>act(give),/out of range/i);
  assert.equal(f.action,false);
  ally.position=at(1);
  act(give);
  assert.ok(ally.conditions.some(c=>c.id==="guidance"&&c.spellLevel===0));
  assert.equal(f.action,true);
  assert.equal(f.focus.spellLevel,0);
  const ward={...give,spell:"Resistance",target:"player"};
  assert.throws(()=>act(ward),/limit/i);
  f.action=false;
  act(ward);
  assert.equal(f.focus.spellName,"resistance");
  assert.ok(!ally.conditions.some(c=>c.id==="guidance"));
  assert.ok(f.conditions.some(c=>c.id==="resistance_cantrip"));
  assert.deepEqual(hero.spells.slotsUsed,{});
  assert.equal(b.slots,0);
});
test("support cantrips do not opt the preview into legacy rules",()=>{
  for(const spell of ["Guidance","Resistance"]){
    const {act,b,f,hero}=setup();
    b.rules.edition="2024";
    hero.spells.cantripsKnown=[spell];
    assert.throws(()=>act({kind:"cast",spell,tier:0,target:"player"}));
    assert.equal(f.action,false);
    assert.equal(f.focus,undefined);
  }
});

import {featureOptions} from "../server/innFeatures.ts";
import {endClaws} from "../server/ghoul.ts";
import {command} from "../shared/rulesEngine/battle.ts";
const affliction=(id,source="enemy")=>({id,name:id,source,duration:-1});
function restoration(){
  const s=setup("Lesser Restoration");
  const {b,hero,ally}=s;
  hero.spells.slotsMax={2:1,3:2};
  ally.position=at(1);
  ally.conditions.push(affliction("paralyzed","Ghoul claws"));
  b.clawTurns={[ally.id]:4};
  const cast={kind:"cast",spell:"Lesser Restoration",tier:2,target:ally.id};
  const menu=()=>featureOptions(hero,b).filter(o=>o.id.startsWith("restore:"));
  return {...s,cast,menu};
}
test("Lesser Restoration menu picks one affliction and tier and removes the matching ghoul save timer",()=>{
  const {act,b,f,ally,menu,hero,cast}=restoration();
  ally.conditions.push(affliction("poisoned"),affliction("stunned"));
  f.conditions.push(affliction("blinded"));
  const choice=menu().find(o=>o.label.includes("paralyzed")&&o.label.endsWith("Level 3"));
  assert.equal(choice.cost,"Action");
  assert.ok(!choice.reason);
  assert.throws(()=>act(cast),/Choose one eligible/);
  const events=act({kind:"feature",id:choice.id});
  assert.equal(events.some(e=>e.kind==="roll"),false);
  assert.deepEqual(ally.conditions.map(c=>c.id),["poisoned","stunned"]);
  assert.deepEqual(f.conditions.map(c=>c.id),["blinded"]);
  assert.equal(b.clawTurns[ally.id],undefined);
  endClaws(b,hero,ally.id,createResolver(()=>assert.fail("stale ghoul save")));
  assert.equal(f.action,true);
  assert.deepEqual(hero.spells.slotsUsed,{3:1});
  assert.equal(ally.currentHp,50);
});
test("A Life cleric always prepares Lesser Restoration and does not get healing bonuses from ending a condition",()=>{
  for(const id of ["diseased","blindness","blinded","deafened","paralyzed","poisoned","hold_person"]){
    const {act,hero,f,ally,menu,cast}=restoration();
    Object.assign(hero,{class:"cleric",subclass:"life",level:6});
    hero.spells.prepared=[];
    f.hp=22;
    ally.currentHp=13;
    ally.conditions=[affliction(id)];
    assert.equal(menu().length,2);
    act(cast);
    assert.equal(ally.conditions.length,0);
    assert.equal(ally.currentHp,13);
    assert.equal(f.hp,22);
    assert.deepEqual(hero.spells.prepared,[]);
    assert.deepEqual(hero.spells.slotsUsed,{2:1});
  }
});
test("The caster may cure blindness by touch on self or cure a paralyzed dismounted beast",()=>{
  const {act,b,f,cast,menu}=restoration();
  f.conditions.push(affliction("blindness"));
  act({...cast,target:"player"});
  assert.equal(f.conditions.length,0);
  f.action=false;
  b.mount={name:"Riding Horse",id:"horse",riding:false,position:at(1),hp:5,maxHp:13,paralysis:8};
  const choice=menu().find(o=>o.label.includes("Riding Horse"));
  assert.ok(choice&&!choice.reason);
  act({kind:"feature",id:choice.id});
  assert.equal(b.mount.hp,5);
  assert.equal(b.mount.paralysis,undefined);
});
test("Lesser Restoration can be countered and leaves the condition and save timer intact",()=>{
  const {act,b,f,hero,ally,cast}=restoration();
  b.monsters[0].template="mage";
  const events=act(cast);
  assert.ok(events.some(e=>e.message?.includes("lesser restoration interrupted")));
  assert.equal(ally.conditions[0].id,"paralyzed");
  assert.equal(b.clawTurns[ally.id],4);
  assert.deepEqual(hero.spells.slotsUsed,{2:1});
  assert.equal(f.action,true);
});
test("Slow saves the affliction rather than its index and cannot substitute a new source on completion",()=>{
  for(const change of [false,true]){
    const {act,b,f,hero,ally,cast,terrain}=restoration();
    f.conditions.push(affliction("slow"));
    act(cast,11);
    const saved=JSON.parse(JSON.stringify(b));
    assert.ok(command.safeParse(saved.delayedCast.command).success);
    assert.equal(saved.delayedCast.command.restore.source,"Ghoul claws");
    saved.round++;
    saved.frame.action=false;
    delete saved.frame.casts;
    saved.frame.conditions=[];
    const a=saved.frame.party[0];
    if(change)a.conditions[0].source="Other ghoul";
    a.conditions.unshift(affliction("poisoned"));
    advanceBattle(saved,terrain,hero,{kind:"completeCast"},()=>assert.fail("no second save or roll"));
    assert.equal(a.conditions.length,change?2:1);
    assert.equal(a.conditions[0].id,"poisoned");
    assert.equal(!!saved.clawTurns[ally.id],change);
    assert.deepEqual(hero.spells.slotsUsed,{2:1});
    assert.equal(saved.frame.action,true);
  }
});
test("Invalid restoration targets, components and preview fail before payment",()=>{
  for(const change of [
    ({b})=>b.rules.edition="2024",({f})=>f.conditions.push(affliction("silenced")),
    ({b,ally})=>b.deathSaves={[ally.id]:{dead:true}},({ally})=>ally.position=at(2),
    ({ally})=>ally.conditions=[affliction("stunned")],({ally})=>ally.conditions[0].duration=0,
    ({hero})=>hero.spells.prepared=[],({cast})=>cast.targets=[cast.target],
    ({cast})=>cast.restore={id:"paralyzed",source:"other",name:"paralyzed"},
    ({f})=>f.action=true
  ]){
    const s=restoration();
    change(s);
    const prior=structuredClone(s.b);
    assert.throws(()=>s.act(s.cast),RangeError);
    assert.deepEqual(s.b,prior);
    assert.deepEqual(s.hero.spells.slotsUsed,{});
  }
});

import {webWalker,webSense} from "../server/zoneRestraints.ts";
import {zonePath,spikeCost} from "../server/spellZones.ts";
import {attackVision,observer} from "../server/battleVision.ts";

function spiderSpell(spell="Web"){
  const s=setup(spell);
  Object.assign(s.b.monsters[0],{template:"spider",name:"Giant Spider"});
  s.cast();
  return s;
}
test("Web Walker skips saves and releases only stale spell webbing on reload, entry and turn start",()=>{
  const {b,hero}=spiderSpell(),loaded=JSON.parse(JSON.stringify(b));
  const a=loaded.frame.enemies[0],net={id:"restrained",name:"Net",source:"trap",duration:3};
  a.conditions=[net,{id:"restrained",source:"inn-zone",name:"web",duration:-1}];
  const r=createResolver(()=>assert.fail("No Web save or escape check"));
  zoneStart(loaded,hero,r,a.id);
  assert.ok(r.events.some(e=>e.message?.includes("Web Walker")));
  assert.deepEqual(a.conditions,[net]);
  assert.equal(escapeZone(loaded,hero,r,a.id),false);
  zoneEnter(loaded,hero,r,a.id,at(4));
  assert.deepEqual(a.conditions,[net]);
  assert.equal(webWalker(loaded,"player"),false);
  loaded.rules.edition="2024";
  assert.equal(webWalker(loaded,a.id),false);
});
test("Web Walker preserves ordinary movement cost for route planning and final budget but respects hail and Entangle",()=>{
  const {b,terrain,enemy}=spiderSpell(),path=[at(2),at(1)];
  assert.equal(spikeTerrain(b,terrain,enemy.id)["2,0"],5);
  assert.equal(spikeTerrain(b,terrain,"player")["2,0"],10);
  assert.equal(spikeCost(b,at(2),15,enemy.id),15);
  assert.deepEqual(zonePath(b,enemy.id,path,terrain,10),path);
  assert.deepEqual(zonePath(b,"player",path,terrain,10),path.slice(0,1));
  b.iceStorms=[{center:at(2),rounds:1}];
  assert.equal(spikeTerrain(b,terrain,enemy.id)["2,0"],10);
  assert.deepEqual(zonePath(b,enemy.id,path,terrain,10),path.slice(0,1));
  assert.equal(terrain["2,0"],5);
  const vines=spiderSpell("Entangle");
  assert.ok(bound(vines.enemy));
  assert.equal(spikeTerrain(vines.b,terrain,vines.enemy.id)["2,0"],10);
  assert.equal(webSense(vines.b,vines.enemy.id),false);
});
test("burning Web still damages the spider, with no Dexterity save or restraint",()=>{
  const {b,hero,enemy}=spiderSpell(),r=engine(2);
  b.spellZone.burning={"3,0":{round:b.round,index:0}};
  zoneStart(b,hero,r,enemy.id);
  assert.equal(enemy.currentHp,46);
  assert.ok(!bound(enemy));
  assert.deepEqual(r.events.filter(e=>e.kind==="roll").map(e=>e.sides),[4]);
});
test("Web Sense needs continuous webbing, not a burned gap, obstruction or an expired effect",()=>{
  const {b,enemy}=spiderSpell();
  b.sight={q:0,r:0,rows:["...."]};
  assert.ok(webSense(b,enemy.id));
  b.spellZone.burned=["1,0"];
  assert.equal(webSense(b,enemy.id),false);
  b.sight.rows.push("...."); // The web still connects around the hole.
  assert.ok(webSense(b,enemy.id));
  b.spellZone.burned.push("3,0");
  assert.equal(webSense(b,enemy.id),false);
  b.spellZone.burned=[];
  b.sight.rows=["..#."];
  assert.equal(webSense(b,enemy.id),false);
  b.sight.rows=["...."];
  b.rules.edition="2024";
  assert.equal(webSense(b,enemy.id),false);
  b.rules.edition="2014";
  b.monsters[0].template="goblin";
  assert.equal(webSense(b,enemy.id),false);
  b.monsters[0].template="spider";
  delete b.frame.focus;
  assert.equal(webSense(b,enemy.id),false);
});
test("a spider can attack a hidden target located through Web without granting sight or revealing the hero to others",()=>{
  const {b,enemy,act}=spiderSpell();
  enemy.position=at(1);
  b.frame.conditions.push({id:"hidden",name:"Hidden",duration:-1,source:"pc"});
  b.effects={hidden:30};
  assert.equal(attackVision(b,enemy,observer(b)).attackerSees,false);
  act("end");
  const events=act("advance");
  assert.ok(events.some(e=>e.message?.includes("Web Sense")));
  assert.ok(events.some(e=>e.kind==="roll"&&e.sides===20&&e.faces.length===2&&e.name.includes("Bite")));
  assert.equal(b.effects.hidden,30);
});

import {mountActor,mountId} from "../server/mounted.ts";
import {innParty} from "../shared/innParty.ts";
import {readyOptions} from "../server/readiedSpell.ts";
function venomMount(){
  const s=setup("Cure Wounds");
  const {b,hero}=s;
  Object.assign(hero,{class:"cleric",level:8,inventory:[{id:"horse",name:"Riding Horse",quantity:1}],
    spells:{prepared:["Healing Word","Mass Healing Word","Cure Wounds","Lesser Restoration","Death Ward","Beacon of Hope"],
      slotsMax:{1:4,2:3,3:3,4:2},slotsUsed:{}}});
  b.levels=[8];
  b.frame.party=[];
  b.initiative.combatants.pop();
  b.partyResources={};
  b.mount={id:"horse",name:"Riding Horse",maxHp:13,hp:0,speed:60,large:true,position:at(1),
    riding:false,movement:0,personal:0,prone:true,stable:true,wakeRounds:900,wakeElapsedMs:3000,venom:300,venomElapsedMs:500};
  b.resources={wind:false,rages:0,lay:0,features:{"mount:damage:horse":13}};
  const heal=(spell="Cure Wounds",tier=1)=>({kind:"cast",spell,tier,target:mountId});
  const cures=()=>featureOptions(hero,b).filter(o=>o.id.startsWith("restore:2:")&&o.id.endsWith(":"+mountId));
  return {...s,heal,cures};
}
test("stable mounts receive direct and mass healing without waking on their old timer or losing venom",()=>{
  for(const [spell,tier,target] of [["Cure Wounds",1,mountId],["Healing Word",1,mountId],["Mass Healing Word",3,"player"]]){
    const {b,hero,act,heal,cures,terrain}=venomMount();
    const c=command.parse({...heal(spell,tier),target});
    const saved=JSON.parse(JSON.stringify({b,hero}));
    assert.deepEqual(act(c),advanceBattle(saved.b,terrain,saved.hero,c,()=>1).events);
    assert.ok(b.mount.hp>0);
    assert.equal(b.resources.features["mount:damage:horse"],13-b.mount.hp);
    assert.equal(b.mount.stable,undefined);
    assert.equal(b.mount.wakeRounds,undefined);
    assert.equal(b.mount.wakeElapsedMs,undefined);
    assert.equal(b.mount.venom,300);
    assert.equal(b.mount.venomElapsedMs,500);
    assert.ok(mountActor(b).conditions.some(c=>c.id==="paralyzed"));
    assert.equal(b.mounts.length,0);
    assert.equal(cures().length,1);
    assert.deepEqual(hero.spells.slotsUsed,{[tier]:1});
  }
});
test("Lesser Restoration on a stable mount can cure either spider venom or Ghoul Claws, preserving the other and its wake timer",()=>{
  for(const poison of [true,false]){
    const {b,hero,act,cures,terrain}=venomMount();
    b.mount.paralysis=7;
    const menu=cures();
    assert.equal(menu.length,2);
    const selected=menu.find(o=>o.label.includes("Spider venom")===poison);
    assert.ok(selected&&!selected.reason);
    const c=command.parse({kind:"feature",id:selected.id});
    const saved=JSON.parse(JSON.stringify({b,hero}));
    assert.deepEqual(act(c),advanceBattle(saved.b,terrain,saved.hero,c,()=>assert.fail()).events);
    assert.equal(b.mount.hp,0);
    assert.equal(b.mount.stable,true);
    assert.equal(b.mount.wakeRounds,900);
    assert.equal(b.mount.wakeElapsedMs,3000);
    assert.equal(b.mount.venom,poison?undefined:300);
    assert.equal(b.mount.venomElapsedMs,poison?undefined:500);
    assert.equal(b.mount.paralysis,poison?7:undefined);
    assert.equal(cures().length,1);
    assert.equal(b.frame.action,true);
    assert.deepEqual(hero.spells.slotsUsed,{2:1});
  }
});
test("stable mounts can receive Death Ward or Beacon before healing",()=>{
  for(const [spell,tier,key] of [["Death Ward",4,"death_ward"],["Beacon of Hope",3,"beacon_of_hope"]]){
    const {b,act,heal}=venomMount();
    act(heal(spell,tier));
    assert.ok(mountActor(b,true).conditions.some(c=>c.id===key));
    assert.equal(b.mount.hp,0);
    assert.equal(b.mount.venom,300);
    assert.equal(b.mount.stable,true);
  }
});
test("zero HP is not enough to authorize mount healing. Require stability, 2014, range and clear path",()=>{
  for(const block of ["fallen","preview","range","cover"]){
    const {b,hero,act,heal,cures}=venomMount();
    if(block==="fallen")delete b.mount.stable;
    if(block==="preview")b.rules.edition="2024";
    if(block==="range")b.mount.position=at(2);
    if(block==="cover"){
      b.mount.position=at(2);
      b.sight={q:0,r:0,rows:[".#.."]};
    }
    assert.ok(cures().every(o=>o.reason));
    assert.throws(()=>act(heal(block==="cover"?"Healing Word":"Cure Wounds")));
    assert.throws(()=>act(heal("Lesser Restoration",2)));
    assert.deepEqual(hero.spells.slotsUsed,{});
    assert.equal(b.mount.hp,0);
    assert.equal(b.mount.venom,300);
  }
});
test("a readied Cure Wounds releases after Spider Bite drops a mount to stable zero, exactly once",()=>{
  const {b,hero,act,terrain}=venomMount();
  const ready=command.parse({kind:"readySpell",range:5,spell:"Cure Wounds",tier:1,trigger:"allyHit"});
  assert.ok(!readyOptions(hero,b).some(o=>o.spell==="cure wounds"));
  assert.throws(()=>act(ready));
  for(const key of ["stable","prone","wakeRounds","wakeElapsedMs","venom","venomElapsedMs"])delete b.mount[key];
  b.mount.hp=13;
  b.resources.features["mount:damage:horse"]=0;
  b.frame.enemies[0].position=at(2);
  b.monsters[0].template="spider";
  act(ready);
  act("end");
  act("advance",14);
  assert.equal(b.mount.hp,0);
  assert.equal(b.mount.stable,true);
  assert.equal(b.opportunity?.target,mountId);
  const saved=JSON.parse(JSON.stringify({b,hero}));
  const release={kind:"opportunity",choice:"strike"};
  assert.deepEqual(act(release),advanceBattle(saved.b,terrain,saved.hero,release,()=>1).events);
  assert.equal(b.mount.hp,4);
  assert.equal(b.mount.stable,undefined);
  assert.equal(b.mount.venom,599);
  assert.deepEqual(hero.spells.slotsUsed,{1:1});
  assert.throws(()=>act(release));
});
test("Solara can rescue a stable venom victim after the rider falls, with party members still taking priority",()=>{
  for(const wounded of [true,false]){
    const {b,act,hero}=venomMount();
    const npc=innParty(hero.level).find(n=>n.class==="Cleric");
    const id="companion-"+npc.id;
    b.frame.party.push({id,currentHp:npc.maxHp,temporaryHp:0,conditions:[],position:at(2)});
    b.partyResources[id]={wind:false,used:{}};
    b.initiative.combatants.splice(1,0,{id,name:npc.name,type:"companion",isActive:true,maxHp:npc.maxHp});
    if(wounded)b.frame.hp=10;
    act("end");
    const events=act("advance");
    assert.equal(events.filter(e=>e.name?.includes("Healing Word")).length,1);
    assert.equal(b.mount.hp>0,!wounded);
    assert.equal(b.mount.venom,300);
    assert.equal(!!b.mount.stable,wounded);
    assert.deepEqual(b.partyResources[id].used,{1:1});
    assert.deepEqual(hero.spells.slotsUsed,{});
  }
});

import {dispelTargets} from "../server/dispel.ts";
test("Dispel Magic removes a stable mount's ward without curing venom, waking it or resetting its recovery",()=>{
  const {b,hero,enemy,act,heal}=venomMount();
  hero.spells.prepared.push("Dispel Magic");
  enemy.conditions.push(affliction("stunned"));
  const dispel=heal("Dispel Magic",3);
  assert.throws(()=>act(dispel),/ongoing spell/);
  assert.deepEqual(hero.spells.slotsUsed,{});
  act(heal("Beacon of Hope",3));
  act("end");
  act("advance");
  const entry=dispelTargets(b,hero).find(t=>t.id===mountId);
  assert.equal(entry.spells.length,1);
  assert.match(entry.spells[0],/beacon of hope/i);
  const before=structuredClone(b.mount);
  act(dispel);
  assert.deepEqual(b.mount,before);
  assert.equal(b.mount.stable,true);
  assert.equal(b.mount.venom,299);
  assert.equal(b.mount.wakeRounds,899);
  assert.equal(b.frame.focus,undefined);
  assert.equal(dispelTargets(b,hero).some(t=>t.id===mountId),false);
  assert.deepEqual(hero.spells.slotsUsed,{3:2});
});
