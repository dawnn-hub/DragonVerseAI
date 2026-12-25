import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
import {INN_BOSSES} from "../shared/innBosses.ts";
import {coverBetween} from "../shared/rulesEngine/cover.ts";
const map={"0,0":5,"1,0":5,"2,0":5,"3,0":5,"0,1":5,"1,1":5};
const hero={id:"pc",name:"Hero",race:"human",level:8,class:"fighter",str:14,dex:12,con:12,int:10,wis:10,cha:10};
const act=(b,kind,face=1,pc=hero)=>advanceBattle(b,map,pc,typeof kind==="string"?{kind}:kind,n=>Math.min(n,face)).events;
function fixture(template="goblin"){
  const def=INN_BOSSES[template]??{name:"Goblin",ac:12,maxHp:50,resistances:[],immunities:[],vulnerabilities:[]};
  const enemy={id:"e",position:{q:1,r:0},conditions:[],currentHp:def.maxHp,temporaryHp:0};
  return {id:"battle",revision:0,round:1,phase:"player",rules:{edition:"2014",autoDodge:false,flanking:false},
    levels:[8],position:{q:0,r:0},movement:0,slots:0,maxHp:150,monsters:[{id:"e",template,...def}],
    frame:{hp:150,temp:0,action:false,bonus:false,conditions:[],party:[],enemies:[enemy]},partyResources:{},
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player",name:hero.name,initiative:22,isActive:true},
      {id:"e",type:"enemy",name:def.name,initiative:10,isActive:true}]}};
}
import {markOpeningSurprise,previewSurprise,rollAmbush} from "../server/ambush.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {initiativeRules} from "../shared/combatStats.ts";
import {command} from "../shared/rulesEngine/battle.ts";
test("ambush compares individual passive Perception to every threat",()=>{
  const party=[{class:"fighter",id:"ally",name:"Fighter",level:1,currentHp:10}];
  const foes=[{monsterId:"goblin"},{monsterId:"goblin"}];
  const alert={...hero,classFeatures:{feats:["Alert"]}};
  const ambush=(h,roll)=>{
    const b=fixture(),enemy=b.frame.enemies[0];
    b.frame.party=[{id:"ally",position:{q:0,r:1},conditions:[],currentHp:10}];
    b.frame.enemies.push({...enemy,id:"second",position:{q:2,r:0}});
    markOpeningSurprise(b,h,party,rollAmbush(foes,createResolver(roll)),[],()=>0);
    return [b.frame.conditions.some(c=>c.id==="surprised")?"player":undefined,
      b.frame.party[0].conditions.some(c=>c.id==="surprised")?"ally":undefined].filter(Boolean);
  };
  assert.deepEqual(ambush(hero,()=>18),["player","ally"]);
  assert.deepEqual(ambush(alert,()=>18),["ally"]);
  assert.deepEqual(ambush({...hero,wis:20,skills:{perception:{expertise:true}}},()=>13),["ally"]);
  const faces=[18,1];
  assert.deepEqual(ambush(hero,()=>faces.shift()),[]);
  assert.deepEqual([...previewSurprise(alert,party,rollAmbush(foes,createResolver(()=>18)),[])],["player","ally"]);
  assert.equal(initiativeRules(alert,"2024",true).mode,"low");
  assert.equal(initiativeRules({...hero,class:"barbarian"},"2024",true).mode,"sum");
});

const hasSurprise=actor=>actor.conditions.some(c=>c.id==="surprised");
test("opening ambush evaluates each threat and recruit against its own sight or hearing",()=>{
  const b=fixture(),target=b.frame.enemies[0];
  target.position.q=4;
  b.sight={q:0,r:0,rows:["..#....","......."]};
  const recruit={id:"companion-thrain-ironforge",position:{q:4,r:1},conditions:[],currentHp:12,temporaryHp:0};
  b.frame.party=[recruit];
  const second={...target,id:"other",position:{q:5,r:1}};
  b.frame.enemies.push(second);
  const inputs=[{id:recruit.id,name:"Thrain",class:"fighter",level:1,currentHp:12}];
  const events=[];
  const run=()=>markOpeningSurprise(b,hero,inputs,[3,20],events,()=>0);
  run();
  assert.equal(hasSurprise({conditions:b.frame.conditions}),true);
  assert.equal(hasSurprise(recruit),false);
  assert.match(events[0].message,/no sensory cue · surprised|passive Perception 10 \(sight\) · surprised/);
  assert.match(events[1].message,/hearing.*spotted the ambush/);
});

test("opening sunlight lowers visual passive only, and darkness and deafness can remove the last cue",()=>{
  const drow={...hero,race:"elf",subrace:"dark-elf"};
  for(const [label,q,light,deafened,expected] of [
    ["sunlight at a distance",4,"day",false,true],
    ["nearby hearing in sunlight",2,"day",false,false],
    ["nearby without hearing in sunlight",2,"day",true,true],
    ["clear sight without direct sun",4,"night",false,false],
    ["darkvision uses dim sight",4,"darkvision",false,true],
    ["sound without vision",2,"dark",false,false],
    ["neither sound nor sight",2,"dark",true,true]
  ]){
    const b=fixture();
    b.sight={q:0,r:0,rows:["........."]};
    if(light==="darkvision"||light==="dark")
      b.sight.dark={playerRange:light==="darkvision"?120:0,lights:[]};
    b.dayClockAtStart=(light==="day"?12:23)*3600000;
    b.frame.enemies[0].position.q=q;
    if(deafened)b.frame.conditions.push({id:"deafened",duration:1,source:"test"});
    markOpeningSurprise(b,drow,[],[8],[],()=>0);
    assert.equal(hasSurprise({conditions:b.frame.conditions}),expected,label);
  }
});

test("opening Blindsight detects a foe without sight or sound, and poison only reduces passive once",()=>{
  for(const poisoned of [false,true]){
    const b=fixture();
    b.sight={q:0,r:0,rows:["....."],dark:{playerRange:0,lights:[]},playerBlindsight:15};
    b.frame.enemies[0].position.q=3;
    b.frame.conditions=[{id:"blinded",duration:1,source:"test"},{id:"deafened",duration:1,source:"test"}];
    if(poisoned)b.frame.conditions.push({id:"poisoned",duration:1,source:"test"});
    markOpeningSurprise(b,hero,[],[8],[],()=>0);
    assert.equal(hasSurprise({conditions:b.frame.conditions}),poisoned);
  }
});

test("an attuned Robe of Eyes can cancel both glare and poison on an opening visual check",()=>{
  const pc={...hero,race:"drow"};
  for(const robe of [false,true]){
    const b=fixture();
    b.dayClockAtStart=12*3600000;
    b.sight={q:0,r:0,rows:["....."],...(robe?{playerSeeInvisible:120}:{})};
    b.frame.conditions=[{id:"poisoned",duration:1,source:"test"}];
    b.frame.enemies[0].position.q=4;
    markOpeningSurprise(b,pc,[],[8],[],()=>0);
    assert.equal(hasSurprise({conditions:b.frame.conditions}),!robe);
  }
});
const archer=()=>({...hero,inventory:[{name:"Longbow",type:"weapon",equipped:true},{name:"Arrows",type:"ammo",quantity:2}]});
function ready(pc){
  const b=fixture("zombie");
  b.frame.enemies[0].position.q=3;
  const play=c=>act(b,c,5,pc);
  play(command.parse({kind:"ready",range:10}));play("end");play("advance");
  assert.ok(b.opportunity?.ranged);
  assert.equal(b.frame.enemies[0].position.q,2);
  assert.equal(pc.inventory[1].quantity,2);
  return JSON.parse(JSON.stringify(b));
}
test("readied shot pauses on entry, survives reload, spends one arrow even on a miss",()=>{
  const pc=archer(),b=ready(pc);
  act(b,{kind:"opportunity",choice:"strike"},1,pc);
  assert.equal(pc.inventory[1].quantity,1);
  assert.equal(b.frame.enemies[0].currentHp,50);
  assert.equal(b.round,2);
  assert.throws(()=>act(b,{kind:"opportunity",choice:"strike"},1,pc));
  assert.equal(pc.inventory[1].quantity,1);
});
test("readied shots validate range and equipment and allow declining",()=>{
  const pc=archer(),b=ready(pc);
  assert.throws(()=>act(b,{kind:"opportunity",choice:"strike"},10,hero));
  act(b,{kind:"opportunity",choice:"pass"},1,pc);
  assert.equal(pc.inventory[1].quantity,2);
  assert.throws(()=>act(fixture(),{kind:"ready",range:10},1,hero));
  assert.throws(()=>command.parse({kind:"ready",range:7}));
});

import {createBattle} from "../server/battleEngine.ts";
import {QUEST_TEMPLATES} from "../shared/innQuests.ts";
import {QuestOrchestrator} from "../client/src/lib/QuestOrchestrator.ts";
import {convertQuestTemplateToQuestBlock} from "../client/src/lib/questAdapter.ts";
test("the generated socket determines surprise before initiative, with no player-supplied flags",()=>{
  const template=QUEST_TEMPLATES[0],salt="ambush-check";
  const quest=convertQuestTemplateToQuestBlock(template);
  const game=new QuestOrchestrator(quest,1,salt,[1]);
  const pc={...hero,level:1,activeQuests:[{questId:template.id}]};
  const patterns=new Set();
  for(const [zone,cache] of game.getState().encounterCache){
    for(const enc of cache.encounters){
      const pattern=enc.socket.spawnPattern;
      if(patterns.has(pattern)||!["ambush","pack"].includes(pattern))continue;
      patterns.add(pattern);
      const input={quest:template.id,zone,salt,levels:[1],hp:10,encounter:enc.id,
        origin:enc.hexPosition,rules:{edition:"2014",flanking:false,autoDodge:false},party:[]};
      const {battle,events}=createBattle(pc,input,()=>20);
      assert.equal(battle.frame.conditions.some(c=>c.id==="surprised"),pattern==="ambush");
      const initiative=events.findIndex(e=>e.name?.startsWith("Hero · Initiative"));
      if(pattern==="ambush"){
        const mark=events.findIndex(e=>e.message?.endsWith(" · surprised"));
        assert.ok(mark>0&&mark<initiative);
        assert.ok(events.slice(0,mark).every(e=>e.name?.endsWith("Ambush Stealth")));
      }else assert.equal(initiative,0);
      input.rules.edition="2024";
      const modern=createBattle(pc,input,()=>20);
      assert.equal(modern.battle.frame.conditions.length,0);
      assert.equal(modern.events.find(e=>e.name?.startsWith("Hero · Initiative")).faces.length,pattern==="ambush"?2:1);
    }
  }
  assert.deepEqual(patterns,new Set(["pack","ambush"]));
});

const road=Object.fromEntries(Array.from({length:23},(_,i)=>[i+",0",5]));
function wraithLane({row="....#..",enemyQ=6,blocker=false,pc=hero}={}){
  const b=fixture("wraith"),a=b.frame.enemies[0];
  b.monsters[0].name="Wraith";
  b.initiative.combatants[1].name="Wraith";
  a.position.q=enemyQ;
  b.sight={q:0,r:0,rows:[row]};
  const terrain=Object.fromEntries([...row].flatMap((cell,q)=>cell==="."?[[q+",0",5]]:[]));
  if(blocker){
    b.frame.enemies.push({id:"screen",position:{q:3,r:0},conditions:[],currentHp:20,temporaryHp:0});
    b.monsters.push({id:"screen",template:"goblin",name:"Goblin",maxHp:20,ac:15,resistances:[],immunities:[],vulnerabilities:[]});
    b.initiative.combatants.push({id:"screen",type:"enemy",name:"Goblin",initiative:9,isActive:true});
  }
  const run=(kind,die=()=>1)=>advanceBattle(b,terrain,pc,typeof kind==="string"?{kind}:kind,die).events;
  return {b,a,terrain,run};
}
import {directSunlight} from "../server/innSunlight.ts";
const hour=3600000;
test("Only authored open Inn zones capture the server clock for 2014 sunlight",()=>{
  const template=QUEST_TEMPLATES[0],salt="sunlight-check";
  const game=new QuestOrchestrator(convertQuestTemplateToQuestBlock(template),1,salt,[1]);
  const pc={...hero,level:1,activeQuests:[{questId:template.id}]};
  for(const [zone,cache] of game.getState().encounterCache){
    const enc=cache.encounters[0];
    const input={quest:template.id,zone,salt,levels:[1],hp:10,encounter:enc.id,
      origin:enc.hexPosition,rules:{edition:"2014",flanking:false,autoDodge:false},party:[]};
    const {battle}=createBattle(pc,input,()=>20,[],{now:8*hour});
    assert.equal(battle.dayClockAtStart,zone.endsWith("_0")?8*hour:undefined);
    assert.equal(directSunlight(battle,battle.position),zone.endsWith("_0"));
    const old=createBattle(pc,input,()=>20).battle;
    assert.equal(directSunlight(old,old.position),false);
    const preview=createBattle(pc,{...input,rules:{...input.rules,edition:"2024"}},()=>20,[],{now:8*hour}).battle;
    assert.equal(preview.dayClockAtStart,undefined);
  }
});
test("Sunlight penalizes Wraith and Wight attacks from the exposed hex across reloads",()=>{
  for(const template of ["wraith","wight"]){
    for(const [clock,round,penalty] of [[6*hour,1,true],[20*hour-5000,1,true],
      [20*hour-5000,2,false],[3*hour,1,false],[undefined,1,false]]){
      const {b,terrain}=wraithLane({row:"...",enemyQ:1});
      b.dayClockAtStart=clock;
      b.round=round;
      b.monsters[0].template=template;
      advanceBattle(b,terrain,hero,{kind:"end"},()=>1);
      const saved=JSON.parse(JSON.stringify(b));
      const c={kind:"advance"};
      const events=advanceBattle(b,terrain,hero,c,()=>1).events;
      assert.deepEqual(advanceBattle(saved,terrain,hero,c,()=>1).events,events);
      const attacks=events.filter(e=>e.kind==="roll"&&e.sides===20);
      assert.ok(attacks.length);
      for(const roll of attacks){
        assert.equal(roll.faces.length,penalty?2:1);
        assert.equal(roll.name.includes("Sunlight Sensitivity"),penalty);
      }
    }
  }
});
test("Artificial light never adds sunlight, and magical Darkness blocks daylight on its footprint",()=>{
  const {b,a}=wraithLane({row:"..#.......",enemyQ:1});
  b.dayClockAtStart=3*hour;
  b.sight.dark={playerRange:60,lights:[{q:1,r:0,radius:15,bright:15}]};
  assert.equal(directSunlight(b,a.position),false);
  b.dayClockAtStart=8*hour;
  delete b.sight.dark;
  assert.equal(directSunlight(b,a.position),true);
  assert.equal(directSunlight(b,{q:2,r:0}),false);
  assert.equal(directSunlight(b,{q:30,r:0}),false);
  b.spellZone={name:"darkness",center:a.position,tier:2,rounds:1};
  b.frame.focus={spellName:"darkness"};
  assert.equal(directSunlight(b,a.position),false);
  assert.equal(directSunlight(b,{q:6,r:0}),true);
  b.spellZone.rounds=0;
  assert.equal(directSunlight(b,a.position),true);
});

test("A Wraith phases through a solid object and occupied hex, paying difficult terrain across a saved Ready prompt",()=>{
  const pc=archer(),{b,a,terrain,run}=wraithLane({blocker:true,pc});
  run({kind:"ready",range:10});
  run("end");
  const events=run("advance");
  assert.deepEqual(events.filter(e=>e.message?.includes("Wraith moves")).map(e=>e.message.split(" ").at(-1)),
    ["5,0","4,0","3,0","2,0"]);
  assert.equal(b.opportunity?.movementSpent,30);
  const saved=structuredClone(b),pass={kind:"opportunity",choice:"pass"};
  const resumed=run(pass);
  assert.deepEqual(advanceBattle(saved,terrain,pc,pass,()=>1).events,resumed);
  assert.deepEqual(saved,b);
  assert.equal(a.position.q,1);
  assert.ok(resumed.some(e=>e.name?.includes("Life Drain")));
  assert.ok(![...events,...resumed].some(e=>e.name?.includes("inside an object")));
});
test("A Wraith cannot phase through Wall of Force or use the legacy trait in the 2024 preview",()=>{
  for(const mode of ["force","preview"]){
    const {b,a,run}=wraithLane({row:"..#...."});
    run("end");
    if(mode==="force"){
      b.frame.focus={spellName:"wall of force",spellLevel:5,roundsCast:1};
      b.spellZone={name:"wall of force",center:b.position,tier:5,rounds:20,dc:15,entered:[],wall:{shape:"sphere",radius:5}};
    }else b.rules.edition="2024";
    const events=run("advance");
    assert.equal(a.position.q,6,mode);
    assert.ok(!events.some(e=>e.name?.includes("Life Drain")),mode);
  }
});
test("A slowed Wraith stops before a creature if it cannot afford to leave that creature's hex",()=>{
  const {a,run}=wraithLane({row:".........",enemyQ:8,blocker:true});
  a.conditions.push({id:"slow",name:"Slow",source:hero.id,duration:3});
  run("end");
  const events=run("advance");
  assert.equal(a.position.q,4);
  assert.ok(!events.some(e=>e.message==="Wraith moves to 3,0"));
  assert.ok(!events.some(e=>e.name?.includes("Life Drain")));
});
test("A Wraith ending inside a solid object is under total cover and takes one d10 force at turn end",()=>{
  const {b,a,run}=wraithLane({row:".#.",enemyQ:1});
  assert.equal(coverBetween(b,b.position,a.position),"total");
  assert.equal(coverBetween(b,a.position,b.position),"total");
  assert.throws(()=>run({kind:"strike",target:a.id}),/cover/i);
  a.conditions.push({id:"stunned",name:"Stunned",source:hero.id,duration:3});
  run("end");
  const dice=[];
  const events=run("advance",sides=>{dice.push(sides);return 7;});
  assert.deepEqual(dice,[10]);
  assert.equal(a.currentHp,43);
  assert.ok(events.some(e=>e.name?.includes("inside an object")));
  assert.ok(!events.some(e=>e.name?.includes("Life Drain")));
});
test("A Wraith starts within a wall and emerges into a clear melee hex",()=>{
  const {b,a,terrain}=wraithLane({row:".#.",enemyQ:1});
  terrain["0,1"]=5;
  b.sight.rows.push(".  ");
  advanceBattle(b,terrain,hero,{kind:"end"},()=>1);
  const events=advanceBattle(b,terrain,hero,{kind:"advance"},()=>1).events;
  assert.deepEqual(a.position,{q:0,r:1});
  assert.ok(events.some(e=>e.name?.includes("Life Drain")));
  assert.ok(!events.some(e=>e.name?.includes("inside an object")));
});
test("Sentinel stops a Wraith leaving a shared hex after reload without replaying movement",()=>{
  const pc={...hero,classFeatures:{feats:["Sentinel"]}};
  for(const strike of [true,false]){
    const {b,a,terrain,run}=wraithLane({row:"....",blocker:true,pc});
    a.position={q:0,r:1};
    terrain["0,1"]=5;
    b.frame.enemies[1].position={q:1,r:0};
    a.conditions.push({id:"turned",name:"Turned",source:"turn-undead",duration:6});
    run("end");
    const opening=run("advance");
    assert.equal(opening.filter(e=>e.message?.startsWith("Wraith moves")).length,1);
    assert.deepEqual(a.position,{q:1,r:0});
    assert.equal(b.opportunity?.movementSpent,10);
    assert.deepEqual(b.opportunity?.transitEntry,{q:0,r:1});
    const saved=structuredClone(b),command={kind:"opportunity",choice:strike?"strike":"pass"};
    const face=sides=>Math.min(13,sides);
    const events=run(command,face);
    assert.deepEqual(advanceBattle(saved,terrain,pc,command,face).events,events);
    assert.deepEqual(saved,b);
    assert.deepEqual(a.position,strike?{q:0,r:1}:{q:3,r:0});
    assert.equal(events.some(e=>e.message?.includes("placed at 0,1")),strike);
    assert.ok(!events.some(e=>e.message==="Wraith moves to 1,0"));
    assert.equal(b.opportunity,undefined);
  }
});
function skirmish(type,q,hp,pc=hero){
  const b=fixture(type),a=b.frame.enemies[0];
  Object.assign(b.monsters[0],{name:type==="orc"?"Orc":"Goblin",maxHp:type==="orc"?15:7});
  a.position.q=q;
  a.currentHp=hp;
  const run=(c,face=1)=>advanceBattle(b,road,pc,typeof c==="string"?{kind:c}:c,s=>Math.min(s,face)).events;
  return {b,a,run};
}
test("Orc Aggressive permits another speed of closing movement, preserving its attack after a readied shot",()=>{
  const pc={...archer(),classFeatures:{feats:["Sentinel"]}};
  const {b,a,run}=skirmish("orc",13,15,pc);
  run({kind:"ready",range:10});
  run("end");
  const events=run("advance");
  assert.equal(events.filter(e=>e.message?.includes("Aggressive")).length,1);
  assert.equal(a.position.q,2);
  assert.equal(b.opportunity.movementSpent,55);
  const saved=JSON.parse(JSON.stringify({b,pc}));
  const c={kind:"opportunity",choice:"strike"};
  const resumed=run(c,11);
  assert.ok(a.currentHp>0&&a.currentHp<15);
  assert.deepEqual(advanceBattle(saved.b,road,saved.pc,c,s=>Math.min(11,s)).events,resumed);
  assert.ok(resumed.some(e=>e.message?.includes("Greataxe")));
  assert.ok(!resumed.some(e=>e.message?.match(/Aggressive|Sentinel/)));
  assert.equal(a.position.q,1);
  assert.ok(!b.effects?.aggressive);
  assert.equal(pc.inventory[1].quantity,1);
});
test("Aggressive uses current walking speed, visible enemies and only a free bonus action",()=>{
  for(const [mode,expected,bonus] of [["normal",2,true],["prone",5,true],["ray_of_frost",6,true],
    ["invisible",8,false],["slow",11,false],["restrained",14,false],["preview",8,false]]){
    const {b,a,run}=skirmish("orc",14,15);
    run("end");
    if(mode==="preview")b.rules.edition="2024";
    else if(mode==="invisible")b.frame.conditions.push({id:"invisibility",name:"Invisible",source:"pc",duration:10});
    else if(mode!=="normal")a.conditions.push({id:mode,name:mode,source:"pc",duration:3});
    const events=run("advance");
    assert.equal(a.position.q,expected,mode);
    assert.equal(events.some(e=>e.message?.includes("Aggressive")),bonus,mode);
    assert.ok(events.some(e=>e.message?.includes("Javelin")),mode);
  }
});
test("an injured goblin disengages and shoots unless movement, sight or its bonus action is lost",()=>{
  for(const mode of ["normal","slow","blind","healthy","preview","wall","companion"]){
    const {b,a,run}=skirmish("goblin",1,mode==="healthy"?7:3);
    if(mode==="preview")b.rules.edition="2024";
    if(mode==="companion"){
      b.initiative.combatants.push({id:"companion-thrain-ironforge",type:"companion",name:"Thrain",initiative:4,isActive:true});
      b.frame.party.push({id:"companion-thrain-ironforge",position:{q:0,r:1},currentHp:30,conditions:[],temporaryHp:0});
    }
    if(mode==="wall"){
      b.frame.focus={spellName:"wall of force",spellLevel:5,roundsCast:0};
      b.spellZone={name:"wall of force",tier:5,center:{q:4,r:0},rounds:10,dc:14,entered:[]};
    }
    if(mode==="slow"||mode==="blind")a.conditions.push({id:mode==="blind"?"blinded":"slow",name:mode,source:"pc",duration:3});
    run("end");
    const events=run("advance");
    const withdraw=mode==="normal"||mode==="companion";
    assert.equal(a.position.q,withdraw?2:1,mode);
    assert.equal(events.some(e=>e.message?.includes("Nimble Escape")),withdraw,mode);
    assert.ok(events.some(e=>e.message?.includes(withdraw?"Shortbow":"Scimitar")),mode);
    assert.ok(!b.opportunity&&!b.spentReactions?.length&&!b.effects?.nimbleEscape);
  }
});
test("Sentinel ignores Nimble Escape and only a hit stops departure, even when damage is immune",()=>{
  for(const mode of ["hit","pass","miss","wolf"]){
    const pc={...hero,classFeatures:{feats:["Sentinel"]}};
    const {b,a,run}=skirmish("goblin",1,3,pc);
    b.monsters[0].immunities=["nonmagical","piercing","bludgeoning"];
    if(mode==="wolf")b.wild={form:"wolf",hp:11,maxHp:11,saves:{}};
    run("end");run("advance");
    assert.ok(b.opportunity&&!b.opportunity.readied&&b.effects.nimbleEscape);
    const saved=JSON.parse(JSON.stringify(b));
    const c={kind:"opportunity",choice:mode==="pass"?"pass":"strike"};
    const events=advanceBattle(saved,road,pc,c,s=>Math.min(mode==="miss"?1:14,s)).events;
    const stopped=mode==="hit"||mode==="wolf";
    assert.equal(saved.frame.enemies[0].currentHp,3);
    assert.equal(saved.frame.enemies[0].position.q,stopped?1:2,mode);
    assert.equal(events.some(e=>e.message?.includes("Sentinel")),stopped,mode);
    assert.ok(events.some(e=>e.message?.includes(stopped?"Scimitar":"Shortbow")),mode);
    assert.ok(!saved.effects?.nimbleEscape);
  }
});

function protect(template="bandit_captain"){
  const pc={...hero,classFeatures:{feats:["Sentinel","War Caster"]},spells:{cantripsKnown:["Fire Bolt"]}};
  const {b,a,run}=skirmish(template,1,30,pc);
  b.monsters[0].name=template;
  const id="companion-thrain-ironforge";
  const ally={id,currentHp:50,position:{q:2,r:0},temporaryHp:0,conditions:[]};
  b.frame.party.push(ally);
  b.initiative.combatants.push({id,type:"companion",name:"Thrain",initiative:4,isActive:true});
  b.partyResources[id]={used:{}};
  return {pc,b,a,ally,run};
}
const retaliate={kind:"opportunity",choice:"strike"},passAttack={kind:"opportunity",choice:"pass"};
const attacksIn=events=>events.filter(e=>e.kind==="attack");
test("Sentinel follows each resolved attack even on a miss, permits pass, and resumes only unrolled swings after reload",()=>{
  const {pc,b,run,ally}=protect();
  run("end");
  const first=run("advance",1);
  assert.equal(attacksIn(first).length,1);
  assert.equal(ally.currentHp,50);
  assert.ok(b.opportunity.sentinel&&b.opportunity.afterAttack&&!b.opportunity.readied);
  assert.equal(b.opportunity.target,ally.id);
  assert.match(b.opportunity.weapon,/Sentinel/);
  assert.ok(!b.opportunity.spells);
  assert.throws(()=>run({kind:"opportunity",choice:"cast",spell:"Fire Bolt",tier:0}),/Sentinel/);
  const second=run(passAttack,15);
  assert.equal(attacksIn(second).length,1);
  assert.ok(ally.currentHp<50&&b.opportunity.sentinel&&!b.reacted);
  assert.deepEqual(b.sequence.weapons,["Dagger"]);
  const saved=JSON.parse(JSON.stringify(b));
  const last=run(retaliate,13);
  assert.deepEqual(advanceBattle(saved,road,pc,retaliate,s=>Math.min(s,13)).events,last);
  assert.equal(attacksIn(last).length,2);
  assert.match(attacksIn(last)[1].message,/Dagger/);
  assert.ok(last.some(e=>e.message?.includes("Sentinel retaliation")));
  assert.ok(!last.some(e=>e.message?.includes("zero speed")));
  assert.ok(!b.sequence&&!b.opportunity&&b.reacted);
  assert.throws(()=>run(retaliate));
});
test("Sentinel can kill a multiattacker after the first hit without rolling back ally damage",()=>{
  const {b,a,run,ally}=protect();
  a.currentHp=1;
  run("end");run("advance",16);
  const hp=ally.currentHp;
  assert.ok(hp<50);
  assert.equal(attacksIn(run(retaliate,16)).length,1);
  assert.equal(a.currentHp,0);
  assert.equal(ally.currentHp,hp);
  assert.ok(!b.sequence&&!b.opportunity);
  assert.equal(b.phase,"won");
});
test("a passed readied attack can yield to Sentinel on the same trigger without rerolling that attack",()=>{
  const {b,pc,run}=protect();
  run({kind:"ready",trigger:"afterAttack"});run("end");run("advance");
  assert.ok(b.opportunity.readied&&!b.opportunity.sentinel);
  assert.equal(attacksIn(run(passAttack)).length,0);
  assert.ok(b.opportunity.sentinel&&!b.opportunity.readied&&b.ready);
  const saved=JSON.parse(JSON.stringify(b));
  const remaining=b.sequence.weapons.length;
  const resumed=run(retaliate);
  assert.deepEqual(advanceBattle(saved,road,pc,retaliate,()=>1).events,resumed);
  assert.equal(attacksIn(resumed).length,1+remaining);
  assert.ok(b.ready&&!b.opportunity&&b.reacted);
  assert.throws(()=>run(retaliate));
  run("advance");
  assert.equal(b.phase,"player");
  assert.ok(!b.ready&&!b.opportunity&&!b.reacted);
});
test("Sentinel rechecks the sheet and adjacency, blocks denial conditions, and only watches attacks against others",()=>{
  for(const mode of ["absent","spent","no_reactions","slow","charmed","distance","self","preview","stale","staleRange"]){
    const {b,pc,a,run,ally}=protect("goblin");
    if(mode==="absent")pc.classFeatures.feats=[];
    if(mode==="self")ally.currentHp=200;
    if(mode==="distance"){a.position.q=2;ally.position.q=3}
    if(mode==="preview")b.rules.edition="2024";
    run("end");
    if(mode==="spent")b.reacted=true;
    if(["no_reactions","slow","charmed"].includes(mode))b.frame.conditions.push({id:mode,name:mode,source:"e",duration:1});
    run("advance",1);
    if(mode.startsWith("stale")){
      assert.ok(b.opportunity.sentinel);
      if(mode==="stale")pc.classFeatures.feats=[];
      else b.position.q=-1;
      assert.throws(()=>run(retaliate),/unavailable/);
      run(passAttack);
    }
    assert.ok(!b.opportunity,mode);
  }
});
test("Sentinel can retaliate for a mount, but not after redirecting the attack to the rider",()=>{
  for(const guard of [true,false]){
    const pc={...hero,classFeatures:{feats:["Sentinel","Mounted Combatant"]},inventory:[{id:"horse",name:"Riding Horse",quantity:1}]};
    const {b,run}=skirmish("goblin",1,7,pc);
    run({kind:"mount",id:"horse"});
    if(!guard)run({kind:"mountGuard",enabled:false});
    run("end");run("advance");
    assert.equal(!!b.opportunity?.sentinel,!guard);
  }
});
test("adjacent Mage spell attack permits Sentinel after a passed Counterspell, but missiles do not",()=>{
  for(const missile of [false,true]){
    const {b,pc,run}=protect("mage");
    b.effects=Object.fromEntries([missile?0:4,3,3,3,1].map((n,i)=>["mage:e:"+(i+1),n]));
    pc.class="wizard";
    pc.spells={prepared:["Counterspell"],slotsMax:{3:1},slotsUsed:{}};
    b.frame.conditions.push({id:"invisibility",name:"Invisibility",source:"other",duration:10});
    run("end");run("advance",1);
    assert.equal(b.counter?.spell,missile?"Magic Missile":"Fire Bolt");
    run({kind:"counter",tier:null},1);
    assert.equal(!!b.opportunity?.sentinel,!missile);
    if(!missile){
      assert.equal(b.initiative.currentIndex,1);
      run(retaliate,1);
      assert.ok(!b.opportunity&&b.reacted);
    }
    assert.equal(b.initiative.currentIndex,2);
  }
});

function coveredArcher({pc=hero,condition,cover="5",edition="2014",face=10,dark=false,disengaged=false}={}){
  const {b,a,run}=skirmish("goblin",3,7,pc);
  b.rules.edition=edition;
  b.sight={q:0,r:0,rows:["."+cover+".."],...(dark?{dark:{playerRange:0,lights:[]}}:{})};
  if(condition)a.conditions.push({id:condition,name:condition,source:hero.id,duration:3});
  run("end");
  if(disengaged)b.effects={...b.effects,nimbleEscape:1};
  const log=run("advance",face);
  const stealth=log.find(e=>e.name?.includes("Stealth"));
  const shot=log.find(e=>e.name?.includes("Shortbow"));
  return {b,a,run,stealth,shot,log};
}
test("a covered goblin uses Nimble Escape against the actual hero's passive Perception before shooting",()=>{
  const trained={...hero,wis:18,skills:{perception:{expertise:true}}};
  const observant={...hero,classFeatures:{feats:["Observant"]}};
  for(const [pc,face,success] of [[hero,3,false],[hero,4,false],[hero,5,true],[trained,14,false],
    [trained,15,true],[observant,9,false],[observant,10,true]]){
    const {stealth,shot,log,a}=coveredArcher({pc,face});
    assert.equal(stealth.bonus,6);
    assert.ok(log.indexOf(stealth)<log.indexOf(shot));
    assert.equal(shot.faces.length,success?2:1);
    assert.equal(shot.name.includes("unseen attacker"),success);
    assert.match(attacksIn(log)[0].message,/cover \+5/);
    assert.ok(!a.conditions.some(c=>c.id==="hidden"));
  }
});
test("clear sight, half cover, blindsight, Slow, outline, a previous Disengage and preview suppress the Hide attempt",()=>{
  for(const args of [{cover:"."},{cover:"2"},{condition:"slow"},{condition:"faerie_fire"},
    {pc:{...hero,inventory:[{name:"Mask",equipped:true,modifiers:{blindsight:15}}]}},
    {edition:"2024"},{disengaged:true}]){
    const {stealth,shot}=coveredArcher(args);
    assert.equal(stealth,undefined,JSON.stringify(args));
    assert.ok(shot&&!shot.name.includes("unseen attacker"));
  }
});
test("Goblin Stealth rolls once at disadvantage from poison, dim sight reduces passive Perception, and an attuned robe helps",()=>{
  const poisoned=coveredArcher({condition:"poisoned"});
  assert.equal(poisoned.stealth.faces.length,2);
  assert.match(poisoned.shot.name,/cancelled/);
  const dim=coveredArcher({pc:{...hero,race:"elf"},dark:true,face:1});
  assert.match(dim.shot.name,/unseen attacker/);
  assert.ok(dim.log.some(e=>e.message?.includes("passive Perception 5 ")));
  const robe={name:"Robe of Eyes",equipped:true,requiresAttunement:true};
  for(const attuned of [false,true]){
    const {shot}=coveredArcher({pc:{...hero,inventory:[{...robe,attuned}]},face:7});
    assert.equal(shot.faces.length,attuned?1:2);
  }
});
test("2014 Alert removes unseen advantage without granting sight, Uncanny Dodge or immunity to other advantages",()=>{
  const pc={...hero,class:"rogue",classFeatures:{feats:["Alert"]}};
  const {shot,b}=coveredArcher({pc,face:16});
  assert.equal(shot.faces.length,1);
  assert.ok(!b.pending?.dodge);
  const invisible=coveredArcher({pc,condition:"invisibility"});
  assert.equal(invisible.shot.faces.length,1);
  const {b:restrained,run}=skirmish("goblin",3,7,pc);
  restrained.frame.conditions.push({id:"restrained",name:"Restrained",duration:3,source:"rope"});
  restrained.frame.enemies[0].conditions.push({id:"invisibility",name:"Invisible",duration:3,source:"ring"});
  run("end");
  const hit=run("advance",16).find(e=>e.name?.includes("Shortbow"));
  assert.match(hit.name,/advantage \(restrained\)/);
  assert.doesNotMatch(hit.name,/unseen attacker/);
  assert.ok(!restrained.pending?.dodge);
});
test("a wounded archer can move behind a tree for Hide, without borrowing movement or stepping through a force barrier",()=>{
  const terrain={"0,0":5,"2,2":5,"2,1":5};
  for(const mode of ["normal","hurt","wall","expensive","grappled"]){
    const {b,a}=skirmish("goblin",2,mode==="normal"?7:3);
    a.position.r=2;
    b.sight={q:0,r:0,rows:[".5..","....","...."]};
    if(mode==="grappled")a.conditions.push({id:"grappled",name:"Grappled",source:"other",duration:3});
    if(mode==="wall"){
      b.frame.focus={spellName:"wall of force",spellLevel:5,roundsCast:0};
      b.spellZone={name:"wall of force",tier:5,center:{q:3,r:0},wall:{shape:"sphere",radius:5},rounds:10,dc:14,entered:[]};
    }
    const ground=mode==="expensive"?{...terrain,"2,1":35}:terrain;
    const run=kind=>advanceBattle(b,ground,hero,{kind},()=>5).events;
    run("end");
    const log=run("advance");
    assert.equal(a.position.r,mode==="hurt"?1:2,mode);
    assert.equal(log.some(e=>e.name?.includes("Stealth")),mode==="hurt",mode);
    assert.equal(log.filter(e=>e.name?.includes("Shortbow")).length,1,mode);
  }
});
test("a pending Shield response sees the exposed shooter and never replays Hide, shot or action",()=>{
  const pc={...hero,class:"wizard",spells:{prepared:["Shield"],slotsMax:{1:1},slotsUsed:{}}};
  const {b,a,log}=coveredArcher({pc,face:13});
  assert.ok(log.some(e=>e.name?.includes("unseen attacker")));
  assert.equal(b.phase,"reaction");
  assert.ok(!a.conditions.some(c=>c.id==="hidden"));
  const copy=JSON.parse(JSON.stringify(b));
  const events=advanceBattle(copy,road,pc,{kind:"react",choice:"shield"},()=>assert.fail("should not reroll")).events;
  assert.equal(copy.frame.hp,150);
  assert.deepEqual(pc.spells.slotsUsed,{1:1});
  assert.equal(attacksIn(events).length,0);
  assert.equal(copy.round,2);
});

const ambushMarker=()=>({id:"surprised",name:"Surprised",source:"Ambush",duration:1});
function bugbear(q=1){
  const b=fixture("bugbear");
  b.monsters[0].name=b.initiative.combatants[1].name="Bugbear";
  b.frame.enemies[0].position.q=q;
  b.frame.conditions.push(ambushMarker());
  return b;
}
const extraDice=log=>log.filter(e=>e.name==="Surprise Attack").map(e=>e.faces.length);
test("Bugbear Surprise Attack applies once per opening hit on either side of the victim's turn, with Brute already in Morningstar",()=>{
  for(const first of [false,true])for(const [distance,face] of [[1,10],[1,20],[3,10],[3,20]]){
    let b=bugbear(distance);
    if(first){
      b.initiative.combatants.reverse();
      b.phase="opening";
    }else{
      act(b,"end");
      assert.ok(!b.frame.conditions.some(c=>c.id==="surprised"));
      b=JSON.parse(JSON.stringify(b));
    }
    const log=act(b,"advance",face);
    const factor=face===20?2:1;
    assert.deepEqual(extraDice(log),[2*factor]);
    const attack=log.find(e=>e.name===(distance===1?"Morningstar":"Javelin"));
    assert.equal(attack.faces.length,(distance===1?2:1)*factor);
    assert.equal(b.frame.hp,150-2-factor*(12+(distance===1?16:6)));
    if(first)act(b,"end");
    assert.ok(!b.ambushed);
    if(!first)act(b,"end");
    assert.deepEqual(extraDice(act(b,"advance",10)),[]);
  }
});
test("a bugbear cannot gain extra damage from hiding, an Alert victim, a miss, later rounds or the preview",()=>{
  for(const mode of ["invisible","alert","miss","late","preview"]){
    const b=bugbear(),pc=mode==="alert"?{...hero,classFeatures:{feats:["Alert"]}}:hero;
    if(mode==="invisible"){
      b.frame.conditions=[];
      b.frame.enemies[0].conditions.push({id:"invisibility",name:"Invisible",source:"ally",duration:5});
    }
    if(mode==="late")b.round=2;
    if(mode==="preview")b.rules.edition="2024";
    act(b,"end",1,pc);
    const log=act(b,"advance",mode==="miss"?1:10,pc);
    assert.deepEqual(extraDice(log),[]);
    assert.equal(b.frame.hp,mode==="miss"?150:132);
  }
});
test("Bugbear bonus dice stay pending across a reload, Shield negates both and Uncanny Dodge halves the combined hit",()=>{
  for(const choice of ["shield","pass","dodge"]){
    const b=bugbear(),pc={...hero,class:"rogue",spells:{prepared:["Shield"],slotsMax:{1:1},slotsUsed:{}}};
    act(b,"end",1,pc);
    const attack=act(b,"advance",9,pc);
    assert.deepEqual(extraDice(attack),[]);
    assert.equal(b.pending.parts.length,2);
    assert.ok(b.pending.shield&&b.pending.dodge);
    const copy=JSON.parse(JSON.stringify({b,pc}));
    const cmd={kind:"react",choice};
    const log=act(b,cmd,3,pc);
    assert.deepEqual(act(copy.b,cmd,3,copy.pc),log);
    assert.deepEqual(extraDice(log),choice==="shield"?[]:[2]);
    assert.equal(b.frame.hp,150-(choice==="shield"?0:choice==="dodge"?7:14));
    assert.ok(!b.pending&&!b.ambushed);
  }
});
test("Bugbear Surprise Attack checks the actual recruit after its skipped turn, independently of the hero",()=>{
  for(const marked of [false,true]){
    const b=bugbear(2),id="companion-thrain-ironforge";
    const ally={id,position:{q:1,r:0},conditions:marked?[ambushMarker()]:[],currentHp:80,temporaryHp:0};
    b.frame.party=[ally];
    b.partyResources[id]={used:{}};
    b.initiative.combatants.splice(1,0,{id,type:"companion",name:"Thrain",initiative:18,isActive:true});
    if(marked)b.frame.conditions=[];
    act(b,"end");
    act(b,"advance",1);
    const log=act(b,"advance",20);
    assert.deepEqual(extraDice(log),marked?[4]:[]);
    assert.equal(ally.currentHp,80-34-(marked?24:0));
    assert.equal(b.frame.hp,150);
  }
});

import {heroActor,monsterAttack} from "../server/actorTurns.ts";
import {MONSTER_REGISTRY} from "../shared/innMonsters.ts";
test("Feral Instinct allows movement but does not erase the initial ambush or prevent a qualifying opportunity hit",()=>{
  const b=bugbear(),pc={...hero,class:"barbarian"};
  act(b,{kind:"ability",name:"Rage"},1,pc);
  assert.ok(!b.frame.conditions.some(c=>c.id==="surprised"));
  const {events}=advanceBattle(b,{...map,"-1,0":5},pc,{kind:"move",to:{q:-1,r:0}},n=>Math.min(n,17));
  assert.deepEqual(extraDice(events),[2]);
  assert.equal(b.frame.hp,135); // Rage halves all 30 piercing damage once.
  act(b,"end",1,pc);
  assert.deepEqual(extraDice(act(b,"advance",17,pc)),[2]);
});
test("the 2014 bugbear's melee javelin gains Brute separately from Surprise Attack",()=>{
  for(const melee of [true,false]){
    const b=bugbear(melee?1:3),r=createResolver(n=>Math.min(n,14));
    act(b,"end");
    const javelin=MONSTER_REGISTRY.bugbear.attacks.find(w=>w.name==="Javelin");
    monsterAttack(b,hero,b.frame.enemies[0],heroActor(b),javelin,r);
    assert.equal(r.events.filter(e=>e.name==="Brute").length,Number(melee));
    assert.deepEqual(extraDice(r.events),[2]);
    assert.equal(b.frame.hp,150-(melee?26:20));
  }
});

test("2014 Wight and Fire Elemental Multiattack respect Slow and leave the preview unchanged",()=>{
  for(const [template,q,weapon] of [["wight",1,"Longsword"],["wight",3,"Longbow"],["fire_elemental",1,"Touch"]]){
    for(const mode of ["normal","slow","preview"]){
      const b=fixture(template);
      b.frame.enemies[0].position.q=q;
      if(mode==="slow")b.frame.enemies[0].conditions=[{id:"slow",duration:3,name:"Slow",source:"pc"}];
      if(mode==="preview")b.rules.edition="2024";
      act(b,"end");
      const events=act(b,"advance",14);
      assert.equal(attacksIn(events).length,mode==="normal"?2:1,template+" "+mode);
      const expected=weapon==="Longsword"&&mode!=="preview"?["Life Drain","Longsword"]:[weapon,weapon];
      assert.deepEqual(events.filter(e=>e.name===weapon||e.name==="Life Drain").map(e=>e.name),
        expected.slice(0,mode==="normal"?2:1));
    }
  }
});
test("an interrupted Fire Elemental attack only rolls its remaining Touch on resume",()=>{
  const b=fixture("fire_elemental"),pc={...hero,class:"rogue"};
  act(b,"end",1,pc);
  const first=act(b,"advance",12,pc);
  assert.equal(attacksIn(first).length,1);
  assert.equal(first.filter(e=>e.name==="Fire Form · entry").length,1);
  assert.deepEqual(b.sequence.weapons,["Touch"]);
  const saved=JSON.parse(JSON.stringify(b));
  const next=act(saved,{kind:"react",choice:"dodge"},12,pc);
  assert.equal(attacksIn(next).length,1);
  assert.ok(!next.some(e=>e.name==="Fire Form · entry"));
  assert.equal(saved.frame.hp,108); // 10 entry, 7 + 15 Touch and 10 burning
  assert.ok(!saved.pending&&!saved.sequence);
});

import {fireFormEntry} from "../server/fireForm.ts";
test("Fire Form enters and stops in a hostile hex after a reloaded readied reaction, only in 2014",()=>{
  for(const edition of ["2014","2024"]){
    const b=fixture("fire_elemental");
    b.rules.edition=edition;
    b.frame.enemies[0].position.q=2;
    act(b,{kind:"ready"});
    act(b,"end");
    const first=act(b,"advance");
    assert.ok(b.opportunity?.readied);
    assert.deepEqual(b.frame.enemies[0].position,{q:1,r:0});
    assert.ok(!first.some(e=>e.name==="Fire Form · entry"));
    const copy=JSON.parse(JSON.stringify(b));
    const command={kind:"opportunity",choice:"pass"};
    const trace=act(copy,command);
    assert.deepEqual(act(b,command),trace);
    assert.deepEqual(JSON.parse(JSON.stringify(copy)),JSON.parse(JSON.stringify(b)));
    const legacy=edition==="2014";
    assert.equal(trace.filter(e=>e.name==="Fire Form · entry").length,Number(legacy));
    assert.equal(trace.filter(e=>e.name==="Burning").length,Number(legacy));
    assert.deepEqual(b.frame.enemies[0].position,{q:legacy?0:1,r:0});
    assert.equal(b.frame.hp,legacy?148:150);
  }
});

test("Fire Form entry damages the rider and mount once each per turn, across re-entry and reload",()=>{
  const b=fixture("fire_elemental"),pc={...hero,classFeatures:{feats:["Mounted Combatant"]}};
  b.mount={id:"horse",name:"Riding Horse",hp:30,maxHp:30,speed:60,large:true,
    position:{...b.position},riding:true,personal:0,movement:0};
  const hit=b=>{
    const a=b.frame.enemies[0],prior={q:1,r:0};
    a.position={...b.position};
    const r=createResolver(()=>4,b.rules);
    fireFormEntry(b,pc,a,prior,r);
    return r.events;
  };
  assert.equal(hit(b).filter(e=>e.name==="Fire Form · entry").length,2);
  assert.equal(b.frame.hp,146);
  assert.equal(b.mount.hp,26);
  assert.deepEqual(b.burning,["player","inn-mount"]);
  const saved=JSON.parse(JSON.stringify(b));
  assert.deepEqual(hit(saved),[]);
  saved.initiative.currentIndex=1;
  assert.equal(hit(saved).filter(e=>e.name==="Fire Form · entry").length,2);
  assert.equal(saved.frame.hp,142);
  assert.equal(saved.mount.hp,22);
  assert.deepEqual(saved.burning,["player","inn-mount"]);
});

test("a slowed Fire Elemental still pays difficult terrain to enter a hostile hex",()=>{
  const lane={...map,"4,0":5,"5,0":5};
  for(const [start,final,entries] of [[4,0,1],[5,1,0]]){
    const b=fixture("fire_elemental");
    const a=b.frame.enemies[0];
    a.position.q=start;
    a.conditions=[{id:"slow",source:hero.id,duration:3,name:"Slow"}];
    const turn=kind=>advanceBattle(b,lane,hero,{kind},()=>1).events;
    turn("end");
    const trace=turn("advance");
    assert.equal(a.position.q,final);
    assert.equal(trace.filter(e=>e.name==="Fire Form · entry").length,entries);
    assert.equal(attacksIn(trace).length,1);
  }
});

import {webbed} from "../server/spiderWeb.ts";
function spinner(q=6,pc=hero){
  const {a,b,run}=skirmish("spider",q,26,pc);
  Object.assign(b.monsters[0],{name:"Giant Spider",ac:14,maxHp:26});
  b.initiative.combatants[1].name="Giant Spider";
  return {a,b,run,turn:(face=12)=>{run("end");return run("advance",face);}};
}
test("Giant Spider uses a non-damaging ranged Web at 30/60 feet, including while slowed",()=>{
  for(const q of [2,6,7,12]){
    const {a,b,turn}=spinner(q);
    a.conditions.push({id:"slow",name:"Slow",duration:3,source:"pc"});
    b.frame.temp=8;
    b.frame.focus={spellName:"Fog Cloud",spellLevel:1,roundsCast:0};
    const log=turn(20);
    assert.equal(a.position.q,q);
    assert.equal(attacksIn(log).length,1);
    const [roll]=log.filter(e=>e.kind==="roll");
    assert.match(roll.name,/Web.*Attack \+5/);
    assert.equal(roll.faces.length,q>6?2:1);
    assert.equal(log.filter(e=>e.kind==="roll").length,1);
    assert.deepEqual(b.webSpent,["e"]);
    assert.deepEqual(b.webbing.player,{source:"e",hp:5});
    assert.equal(b.frame.hp,150);
    assert.equal(b.frame.temp,8);
    assert.equal(b.frame.focus.spellName,"Fog Cloud");
    assert.equal(b.frame.conditions.filter(c=>c.id==="restrained").length,1);
  }
});
test("Web respects cover, range and sight. Adjacent spiders bite and hatchlings and preview keep their melee routine",()=>{
  for(const mode of ["half","wall","invisible","far","adjacent","preview","hatchling"]){
    const {a,b,turn}=spinner(mode==="far"?20:mode==="adjacent"?1:4);
    if(mode==="half")b.sight={q:0,r:0,rows:["..2.."]};
    if(mode==="wall")b.sight={q:0,r:0,rows:["..#.."]};
    if(mode==="invisible")b.frame.conditions.push({id:"invisibility",source:"pc",duration:4});
    if(mode==="wall"||mode==="invisible")a.conditions.push({id:"restrained",source:"pc",duration:4});
    if(mode==="preview")b.rules.edition="2024";
    if(mode==="hatchling")b.monsters[0].template="spiderling";
    const log=turn(7);
    if(mode==="half"){
      assert.match(attacksIn(log)[0].message,/Web.*cover \+2.*MISS/);
      assert.deepEqual(b.webSpent,["e"]);
    }else assert.equal(b.webSpent,undefined,mode);
    assert.equal(webbed(b,"player"),false,mode);
    if(["preview","hatchling","adjacent"].includes(mode))assert.match(attacksIn(log)[0].message,/Bite/);
  }
});
test("a missed Web recharges only on 5 or 6 at the next spider turn and never spends a second action",()=>{
  for(const face of [4,5,6]){
    const {a,b,turn}=spinner(12);
    turn(1);
    assert.deepEqual(b.webSpent,["e"]);
    const log=turn(face);
    const dice=log.filter(e=>e.kind==="roll");
    assert.match(dice[0].name,/Web recharge/);
    assert.equal(dice[0].sides,6);
    assert.equal(dice.filter(e=>e.sides===6).length,1);
    assert.equal(attacksIn(log).length,face===4?0:1);
    assert.equal(a.position.q,face===4?6:12);
    assert.deepEqual(b.webSpent,["e"]);
  }
  const {a,b,turn}=spinner(5);
  turn();
  const log=turn(6);
  assert.equal(b.webSpent,undefined);
  assert.equal(a.position.q,1);
  assert.match(attacksIn(log)[0].message,/Bite/);
  assert.ok(webbed(b,"player"));
});
test("Web spends its recharge before a Shield prompt, with no Deflect or Dodge and no reroll on reload",()=>{
  for(const choice of ["pass","shield"]){
    const pc={...hero,class:"rogue",spells:{prepared:["Shield"],slotsMax:{1:1},slotsUsed:{}}};
    const {b,turn,run}=spinner(4,pc);
    turn(8);
    assert.equal(b.pending.attack,"Web");
    assert.ok(b.pending.shield&&!b.pending.dodge&&!b.pending.deflect);
    assert.deepEqual(b.webSpent,["e"]);
    assert.equal(webbed(b,"player"),false);
    assert.throws(()=>run({kind:"react",choice:"dodge"}));
    assert.throws(()=>run({kind:"react",choice:"deflect"}));
    const saved=JSON.parse(JSON.stringify({b,pc}));
    const cmd={kind:"react",choice};
    const log=run(cmd);
    assert.deepEqual(advanceBattle(saved.b,road,saved.pc,cmd,()=>assert.fail("No rerolls")).events,log);
    assert.deepEqual(b.webSpent,["e"]);
    assert.equal(b.phase,"player");
    assert.equal(webbed(b,"player"),choice==="pass");
    assert.equal(b.frame.hp,150);
    assert.equal(pc.spells.slotsUsed[1]??0,choice==="shield"?1:0);
  }
  const monk=spinner(4,{...hero,class:"monk"});
  monk.turn(14);
  assert.ok(!monk.b.pending&&webbed(monk.b,"player"));
});
test("a Web shot triggers readied weapon responses after resolution, including a miss",()=>{
  const {b,run}=spinner(5,archer());
  run({kind:"ready",range:30,trigger:"afterAttack"});
  run("end");
  run("advance",1);
  assert.ok(b.opportunity?.readied);
  assert.deepEqual(b.sequence.weapons,[]);
  const log=run({kind:"opportunity",choice:"pass"});
  assert.equal(log.filter(e=>e.kind==="roll").length,0);
  assert.deepEqual(b.webSpent,["e"]);
  assert.ok(!b.sequence&&b.phase==="player");
});
import {innParty} from "../shared/innParty.ts";
test("recruit Shield can stop Web but a rogue preserves Uncanny Dodge on this harmless hit",()=>{
  for(const cls of ["Wizard","Rogue"]){
    const {b,turn}=spinner(6);
    const npc=innParty(8).find(n=>n.class===cls);
    const id="companion-"+npc.id;
    const ally={id,position:{q:2,r:0},conditions:[],currentHp:npc.maxHp,temporaryHp:2};
    b.frame.party.push(ally);
    b.initiative.combatants.push({id,name:npc.name,type:"companion",initiative:1,isActive:true,maxHp:npc.maxHp});
    b.partyResources[id]={wind:false,used:{}};
    turn(npc.ac-5);
    assert.deepEqual(b.webSpent,["e"]);
    assert.equal(!!b.spentReactions?.includes(id),cls==="Wizard");
    assert.equal(webbed(b,id),cls==="Rogue");
    assert.equal(ally.currentHp,npc.maxHp);
    assert.equal(ally.temporaryHp,2);
  }
});
test("a spent, stunned spider rolls recharge once on its own turn without restoring its neighbor's Web",()=>{
  const {b,a,turn}=spinner();
  a.conditions.push({id:"stunned",name:"Stunned",source:"pc",duration:3});
  b.frame.enemies.push({...a,id:"other",position:{q:8,r:0},conditions:[]});
  b.monsters.push({...b.monsters[0],id:"other"});
  b.initiative.combatants.push({...b.initiative.combatants[1],id:"other"});
  b.webSpent=["e","other"];
  const log=turn(5);
  assert.equal(log.filter(e=>e.kind==="roll"&&e.sides===6).length,1);
  assert.equal(attacksIn(log).length,0);
  assert.deepEqual(b.webSpent,["other"]);
});

const venomSource="inn-spider-venom";
function bite(pc=hero,hp=50){
  const {b,a}=spinner(1,pc);
  b.frame.hp=hp;
  function hit(save=1,face=14,target=heroActor(b)){
    let first=true;
    const r=createResolver(n=>{
      if(n===8)return 4;
      if(first){first=false;return face;}
      return save;
    },b.rules);
    monsterAttack(b,pc,a,target,MONSTER_REGISTRY.spider.attacks[0],r,true);
    return r.events;
  }
  return {b,a,hit};
}
test("Giant Spider Bite rolls DC 11 CON after damage, halves venom on a save and only doubles the weapon on a crit",()=>{
  for(const [save,face,loss] of [[1,14,15],[20,14,11],[1,20,19],[1,1,0]]){
    const {b,hit}=bite();
    const log=hit(save,face);
    assert.equal(b.frame.hp,50-loss);
    assert.equal(log.filter(e=>e.kind==="save"&&e.message.includes("DC 11")).length,loss?1:0);
    assert.equal(b.frame.conditions.some(c=>c.source===venomSource),false);
    if(loss)assert.equal(log.find(e=>e.name==="Giant Spider venom").faces.length,2);
  }
  const preview=bite();
  preview.b.rules.edition="2024";
  preview.hit();
  assert.equal(preview.b.frame.hp,43);
});
test("Spider venom respects racial advantage, resistance, Purity of Body and temporary HP",()=>{
  const dwarf=bite({...hero,race:"dwarf"});
  const log=dwarf.hit();
  assert.equal(dwarf.b.frame.hp,39);
  assert.equal(log.find(e=>e.name?.includes("Poison resilience")).faces.length,2);
  for(const pc of [{...hero,race:"yuan-ti pureblood"},{...hero,class:"monk",level:10}]){
    const {b,hit}=bite(pc);
    hit();
    assert.equal(b.frame.hp,43);
  }
  const buff=bite();
  buff.b.frame.conditions.push({id:"protection_from_poison",name:"Protection from Poison",duration:10,source:"pc"});
  buff.b.frame.temp=10;
  buff.hit(20);
  assert.equal(buff.b.frame.hp,50);
  assert.equal(buff.b.frame.temp,1);
});
test("only a venom drop stabilizes, even when saved for half. Healing does not end paralysis",()=>{
  for(const hp of [5,10,16]){
    const {b,hit}=bite(hero,hp);
    hit(20);
    if(hp===10){
      assert.ok(b.deathSaves.player.stable);
      b.frame.hp=3;
      const effects=b.frame.conditions.filter(c=>c.source===venomSource);
      assert.deepEqual(effects.map(c=>c.id),["poisoned","paralyzed"]);
      assert.ok(effects.every(c=>c.duration===600));
    }else{
      assert.equal(b.frame.conditions.some(c=>c.source===venomSource),false);
      if(hp===5)assert.equal(b.deathSaves.player.failures,1);
    }
  }
  const ward=bite(hero,10);
  ward.b.frame.conditions.push({id:"death_ward",name:"Death Ward",source:"pc",duration:5,spellLevel:4});
  ward.hit();
  assert.equal(ward.b.frame.hp,1);
  assert.equal(ward.b.deathSaves?.player,undefined);
});
test("a pending spider bite rolls venom once after pass or Dodge and never after Shield, including replay",()=>{
  for(const choice of ["shield","pass","dodge"]){
    const pc={...hero,class:"rogue",spells:{prepared:["Shield"],slotsMax:{1:1},slotsUsed:{}}};
    const {b,turn,run}=spinner(1,pc);
    const first=turn(8);
    assert.equal(b.pending.attack,"Bite");
    assert.equal(first.some(e=>e.sides===8),false);
    const copy=JSON.parse(JSON.stringify({b,pc}));
    const cmd={kind:"react",choice};
    const log=run(cmd,4);
    assert.deepEqual(advanceBattle(copy.b,road,copy.pc,cmd,n=>Math.min(n,4)).events,log);
    assert.equal(log.filter(e=>e.name==="Giant Spider venom").length,choice==="shield"?0:1);
    assert.equal(b.frame.hp,choice==="shield"?150:choice==="dodge"?139:135);
  }
});
test("dwarven recruit and summoned beast use their own venom defenses and casualty rules",()=>{
  for(const spirit of [false,true]){
    const {b,hit}=bite();
    const id=spirit?"summon-1-0":"companion-thrain-ironforge";
    const ally={id,position:{q:2,r:0},conditions:[],currentHp:10,temporaryHp:0};
    b.frame.party.push(ally);
    b.initiative.combatants.push({id,type:"companion",name:"Ally",initiative:1,isActive:true});
    if(spirit)b.summons={ids:[id],beast:"dire_wolf",rounds:10};
    const log=hit(1,19,ally);
    assert.equal(ally.currentHp,0);
    assert.equal(log.find(e=>e.name?.includes("venom save")).faces.length,spirit?1:2);
    assert.equal(!!b.deathSaves?.[id]?.stable,!spirit);
    assert.equal(ally.conditions.some(c=>c.id==="paralyzed"),!spirit);
  }
});

test("Halfling Lucky uses the hero's and Pip's initiative die once and leaves other actors alone",()=>{
  const template=QUEST_TEMPLATES[0],salt="ambush-check",levels=[1,1,1];
  const state=new QuestOrchestrator(convertQuestTemplateToQuestBlock(template),1,salt,levels).getState();
  const pack=[...state.encounterCache].flatMap(([zone,cache])=>cache.encounters
    .filter(enc=>enc.socket.spawnPattern==="pack").map(enc=>({zone,enc})))[0];
  assert.ok(pack);
  const pc={...hero,race:"Lightfoot Halfling",level:1,activeQuests:[{questId:template.id}]};
  const party=innParty(1).filter(npc=>["Rogue","Fighter"].includes(npc.class))
    .map(npc=>({...npc,id:"companion-"+npc.id,currentHp:npc.maxHp}));
  const setup={quest:template.id,zone:pack.zone,salt,levels,hp:10,encounter:pack.enc.id,origin:pack.enc.hexPosition,party};
  for(const edition of ["2014","2024"]){
    const legacy=edition==="2014";
    const dice=[1,...(legacy?[12]:[]),...Array(pack.enc.enemies.length+2).fill(1),...(legacy?[19]:[])];
    const input={...setup,rules:{edition,flanking:false,autoDodge:false}};
    const {battle,events}=createBattle(pc,input,()=>dice.shift());
    assert.deepEqual(dice,[]);
    const rolls=events.filter(event=>event.kind==="roll"&&event.name.includes("Initiative"));
    for(const [prefix,id,reroll] of [["Hero","player",12],["Pip","companion-pip-nimblefingers",19]]){
      const roll=rolls.find(e=>e.name.startsWith(prefix));
      assert.deepEqual(roll.faces,legacy?[reroll]:[1]);
      assert.equal(roll.reroll?.to,legacy?reroll:undefined);
      assert.equal(battle.initiative.combatants.find(actor=>actor.id===id).initiative,roll.total);
    }
    for(const other of rolls.filter(event=>!event.name.startsWith("Hero")&&!event.name.startsWith("Pip"))){
      assert.deepEqual(other.faces,[1]);
      assert.equal(other.reroll,undefined);
    }
  }
});

test("choose Sentinel directly over Ready on the same attack, once, after reload",()=>{
  const {pc,b,run}=protect();
  run({kind:"ready",trigger:"afterAttack"});run("end");run("advance");
  assert.match(b.opportunity.sentinelAlternative,/Sentinel/);
  const direct=command.parse({...retaliate,useSentinel:true});
  const saved=JSON.parse(JSON.stringify(b));
  const strikes=b.sequence.weapons.length;
  assert.throws(()=>run({...passAttack,useSentinel:true}),/Sentinel/);
  const events=run(direct);
  assert.deepEqual(advanceBattle(saved,road,pc,direct,()=>1).events,events);
  assert.equal(attacksIn(events).length,strikes+1);
  assert.ok(events.some(e=>e.message?.includes("Sentinel retaliation")));
  assert.ok(b.ready&&b.reacted&&!b.opportunity&&!b.sequence);
  assert.throws(()=>run(direct));
});
test("forged or stale Sentinel alternatives cannot bypass the declaration or sheet",()=>{
  const {pc,b,run}=protect();
  run({kind:"ready",trigger:"afterAttack"});run("end");run("advance");
  pc.classFeatures.feats=[];
  assert.throws(()=>run({...retaliate,useSentinel:true}),/Sentinel/);
  assert.ok(b.opportunity.readied&&!b.reacted);
  const bow=archer(),entry=ready(bow);
  assert.throws(()=>act(entry,{...retaliate,useSentinel:true},1,bow),/Sentinel/);
  assert.equal(bow.inventory[1].quantity,2);
});
