import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
import {INN_BOSSES} from "../shared/innBosses.ts";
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
import {determineSurprise} from "../server/ambush.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {initiativeRules} from "../shared/combatStats.ts";
import {command} from "../shared/rulesEngine/battle.ts";
test("ambush compares individual passive Perception to every threat",()=>{
  const input={party:[{class:"fighter",id:"ally",name:"Fighter",level:1,currentHp:10}],rules:{edition:"2014"}};
  const foes=[{monsterId:"goblin"},{monsterId:"goblin"}];
  const alert={...hero,classFeatures:{feats:["Alert"]}};
  const ambush=(h,roll)=>[...determineSurprise(h,input,foes,createResolver(roll))];
  assert.deepEqual(ambush(hero,()=>18),["player","ally"]);
  assert.deepEqual(ambush(alert,()=>18),["ally"]);
  assert.deepEqual(ambush({...hero,wis:20,skills:{perception:{expertise:true}}},()=>13),["ally"]);
  const faces=[18,1];
  assert.deepEqual(ambush(hero,()=>faces.shift()),[]);
  input.rules.edition="2024";
  assert.deepEqual(ambush(alert,()=>18),["player","ally"]);
  assert.equal(initiativeRules(alert,"2024",true).mode,"low");
  assert.equal(initiativeRules({...hero,class:"barbarian"},"2024",true).mode,"sum");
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
      const {battle}=createBattle(pc,input,()=>20);
      assert.equal(battle.frame.conditions.some(c=>c.id==="surprised"),pattern==="ambush");
      input.rules.edition="2024";
      const modern=createBattle(pc,input,()=>20);
      assert.equal(modern.battle.frame.conditions.length,0);
      assert.equal(modern.events.find(e=>e.name?.startsWith("Hero · Initiative")).faces.length,pattern==="ambush"?2:1);
    }
  }
  assert.deepEqual(patterns,new Set(["pack","ambush"]));
});

const road=Object.fromEntries(Array.from({length:23},(_,i)=>[i+",0",5]));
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
  const {b,run}=protect();
  run({kind:"ready",trigger:"afterAttack"});run("end");run("advance");
  assert.ok(b.opportunity.readied&&!b.opportunity.sentinel);
  assert.equal(attacksIn(run(passAttack)).length,0);
  assert.ok(b.opportunity.sentinel&&!b.opportunity.readied&&b.ready);
  run(retaliate);
  assert.ok(!b.ready&&!b.opportunity&&b.reacted);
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
