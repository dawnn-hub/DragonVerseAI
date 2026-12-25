import test from "node:test";
import assert from "node:assert/strict";
import {advanceBattle} from "../server/battleEngine.ts";
import {frame,command} from "../shared/rulesEngine/battle.ts";
import {cleanupSummons} from "../server/summons.ts";

function setup(){
  const pc={id:"pc",name:"Rowan",class:"druid",race:"human",level:17,str:10,dex:12,con:12,int:12,wis:18,cha:10,inventory:[],
    spells:{prepared:["Conjure Animals","Fog Cloud"],slotsMax:{1:2,3:3,4:2,5:2,6:1,7:1,8:1,9:1},slotsUsed:{}}};
  const map={};
  for(let q=-3;q<16;q++)for(let r=-3;r<=3;r++)map[q+","+r]=5;
  const b={id:"battle",revision:0,round:1,phase:"player",rules:{edition:"2014",autoDodge:false,flanking:false},
    levels:[17],position:{q:0,r:0},movement:0,slots:0,maxHp:90,monsters:[{id:"e",template:"ogre",name:"Ogre",
      ac:11,maxHp:90,resistances:[],immunities:[],vulnerabilities:[]}],
    frame:{hp:90,temp:0,action:false,bonus:false,conditions:[],party:[],enemies:[
      {id:"e",position:{q:4,r:0},currentHp:90,temporaryHp:0,conditions:[]}]},partyResources:{},
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player",name:pc.name,initiative:18,isActive:true},
      {id:"e",type:"enemy",name:"Ogre",initiative:5,isActive:true}]}};
  const run=(c,die=n=>Math.min(n,10))=>advanceBattle(b,map,pc,typeof c==="string"?{kind:c}:c,die).events;
  const cast=(tier=3,q=3,face=10)=>run({kind:"cast",spell:"Conjure Animals",tier,center:{q,r:0},target:"ground"},()=>face);
  return {pc,b,map,run,cast};
}
test("CR 1 pack scales by tier, rolls once and preserves the hero's initiative cursor",()=>{
  for(const [tier,n] of [[3,2],[4,2],[5,4],[6,4],[7,6],[8,6],[9,8]]){
    const {pc,b,cast,run}=setup();
    const events=cast(tier,2,20);
    assert.equal(events.filter(e=>e.kind==="roll").length,1);
    assert.equal(b.frame.party.length,n);
    assert.equal(new Set(b.frame.party.map(x=>JSON.stringify(x.position))).size,n);
    assert.equal(b.initiative.currentIndex,n);
    assert.ok(b.initiative.combatants.slice(0,n).every(t=>t.initiative===22));
    assert.deepEqual(pc.spells.slotsUsed,{[tier]:1});
    assert.deepEqual(b.partyResources,{});
    run("dropFocus");
    assert.equal(b.frame.party.length,0);
    assert.equal(b.initiative.currentIndex,0);
    assert.equal(b.summons,undefined);
  }
});
test("No slots spent for an occupied, distant, occluded or undersized summoning area or 2024",()=>{
  for(const prepare of [
    f=>()=>f.cast(3,4),f=>()=>f.cast(3,13),
    f=>{f.b.sight={q:0,r:0,rows:[".#..."]};return ()=>f.cast()},
    f=>{for(const k in f.map)if(!["0,0","3,0"].includes(k))delete f.map[k];return ()=>f.cast()},
    f=>{f.b.rules.edition="2024";return ()=>f.cast()}
  ]){
    const f=setup();assert.throws(prepare(f));
    assert.deepEqual(f.pc.spells.slotsUsed,{});
    assert.equal(f.b.frame.action,false);
    assert.equal(f.b.summons,undefined);
  }
});
test("Wolves act in group order, apply Pack Tactics and knockdown, and expire on the caster turn",()=>{
  const {b,cast,run}=setup();cast();
  Object.assign(b,JSON.parse(JSON.stringify(b)));
  run("end");
  const first=run("advance",n=>n===20?7:1);
  assert.equal(b.frame.enemies[0].currentHp,85);
  assert.equal(b.frame.enemies[0].conditions[0].id,"prone");
  const second=run("advance",n=>n===20?7:1);
  assert.ok([...first,...second].some(e=>e.name?.includes("Pack Tactics")));
  assert.equal(b.frame.enemies[0].currentHp,80);
  b.summons.rounds=1;
  run("advance",()=>1);
  assert.equal(b.phase,"player");
  assert.equal(b.frame.focus,undefined);
  assert.equal(b.summons,undefined);
});
test("A fallen spirit vanishes without death saves and the rest disappear when concentration breaks",()=>{
  const {b,cast,run}=setup();cast();
  const [one,two]=b.frame.party;
  one.currentHp=0;
  run("end");
  assert.deepEqual(b.summons.ids,[two.id]);
  assert.equal(b.initiative.combatants[b.initiative.currentIndex].id,two.id);
  assert.equal(b.deathSaves?.[one.id],undefined);
  delete b.frame.focus;
  cleanupSummons(b,[]);
  assert.equal(b.frame.party.length,0);
  assert.equal(b.initiative.combatants[b.initiative.currentIndex].id,"e");
});
test("A countered summon spends its slot and creates no combatants",()=>{
  const {b,pc,cast}=setup();
  b.monsters[0].template="mage";
  cast();
  assert.equal(b.summons,undefined);
  assert.equal(b.initiative.combatants.length,2);
  assert.deepEqual(pc.spells.slotsUsed,{3:1});
});
test("An enemy hit breaking concentration removes the pack before its next initiative",()=>{
  const {b,cast,run}=setup();
  b.frame.enemies[0].position={q:1,r:0};
  cast(3,7,1);
  run("end");
  const rolls=[16,1];
  run("advance",n=>n===20?rolls.shift():2);
  assert.ok(b.frame.hp<90);
  assert.equal(b.frame.focus,undefined);
  assert.equal(b.summons,undefined);
  assert.equal(b.initiative.combatants.length,2);
  assert.equal(b.phase,"player");
});
test("Conjured beasts do not survive withdrawal or consume regular companion entries",()=>{
  const {b,cast,run}=setup();
  const ally={id:"companion-thrain-ironforge",position:{q:-1,r:0},currentHp:40,temporaryHp:0,conditions:[]};
  b.frame.party.push(ally);
  b.initiative.combatants.push({id:ally.id,type:"companion",name:"Thrain",initiative:1,isActive:true});
  cast();
  run("leave");
  assert.deepEqual(b.frame.party,[ally]);
  assert.equal(b.initiative.combatants.length,3);
  assert.equal(b.summons,undefined);
});

const order=(order,target)=>({kind:"summonOrder",order,...(target?{target}:{})});
function addEnemy(b,q){
  b.frame.enemies.push({...b.frame.enemies[0],id:"second",position:{q,r:0},conditions:[]});
  b.monsters.push({...b.monsters[0],name:"Second ogre",id:"second"});
  b.initiative.combatants.push({...b.initiative.combatants[1],id:"second",name:"Second ogre",initiative:3});
}
test("A free focus command survives reload and takes precedence over a closer enemy",()=>{
  const {b,cast,run,pc}=setup();
  addEnemy(b,7);
  cast();
  const before=structuredClone(pc.spells);
  b.frame.action=false;
  run(order("focus","second"),()=>assert.fail("no roll to issue a verbal command"));
  assert.equal(b.frame.action,false);
  assert.equal(b.frame.bonus,false);
  assert.equal(b.reacted,undefined);
  assert.deepEqual(pc.spells,before);
  Object.assign(b,JSON.parse(JSON.stringify(b)));
  run("end");
  run("advance",n=>n===20?7:1);
  assert.equal(b.frame.enemies[0].currentHp,90);
  assert.equal(b.frame.enemies[1].currentHp,85);
  b.frame.enemies[1].currentHp=0;
  cleanupSummons(b,[]);
  assert.equal(b.summons.order,"auto");
  assert.equal(b.summons.target,undefined);
  run("advance",n=>n===20?7:1);
  assert.equal(b.frame.enemies[0].currentHp,85);
});
test("Dodge orders protect each wolf until its next turn, even if the caster changes orders",()=>{
  const {b,cast,run}=setup();
  cast();
  const before=b.frame.party.map(a=>a.position);
  run(order("defend"));
  run("end");
  const dodge=()=>b.frame.party.map(a=>a.conditions.some(c=>c.id==="dodge"));
  run("advance");
  run("advance");
  assert.deepEqual(b.frame.party.map(a=>a.position),before);
  assert.equal(b.frame.enemies[0].currentHp,90);
  assert.deepEqual(dodge(),[true,true]);
  run("advance",()=>1);
  assert.equal(b.phase,"player");
  run(order("auto"));
  assert.deepEqual(dodge(),[true,true]);
  run("end");
  run("advance");
  assert.deepEqual(dodge(),[false,true]);
});
test("Orders require active summons and speech, need a valid focus, and break hiding",()=>{
  const {b,cast,run}=setup();
  assert.throws(()=>run(order("defend")),/No summoned/);
  cast();
  assert.throws(()=>run(order("focus","ally")),/visible living/);
  assert.throws(()=>run(order("defend","e")),/focus order/);
  b.frame.conditions.push({id:"silenced",name:"Silence",source:"test",duration:2});
  assert.throws(()=>run(order("defend")),/verbal/);
  b.frame.conditions=[{id:"hidden",name:"Hidden",source:"pc",duration:-1}];
  b.effects={hidden:20};
  run(order("defend"));
  assert.equal(b.effects.hidden,undefined);
  assert.equal(b.frame.conditions.some(c=>c.id==="hidden"),false);
  assert.equal(b.frame.action,true);
  run("end");
  assert.throws(()=>run(order("auto")),/Wait for your turn/);
});
test("A deafened wolf keeps its earlier order until it hears a replacement",()=>{
  const {b,cast,run}=setup();
  cast();
  b.frame.party[0].conditions.push({id:"deafened",name:"Deafened",duration:1,source:"test"});
  run(order("defend"));
  assert.equal(b.summons.orders[b.frame.party[0].id].order,"auto");
  run("end");
  run("advance",n=>n===20?7:1);
  assert.equal(b.frame.enemies[0].currentHp,85);
  run("advance");
  assert.equal(b.frame.enemies[0].currentHp,85);
  assert.ok(b.frame.party[1].conditions.some(c=>c.id==="dodge"));
  run("advance",()=>1);
  run(order("defend"));
  assert.equal(b.summons.orders,undefined);
});

const wolves=tier=>command.parse({kind:"cast",spell:"Conjure Animals",beast:"wolf",tier,target:"ground",center:{q:3,r:0}});
test("CR 1/4 option uses the wolf profile and full pack across all slot tiers",()=>{
  for(const [tier,count] of [[3,8],[4,8],[5,16],[6,16],[7,24],[8,24],[9,32]]){
    const {b,run,pc}=setup();
    const events=run(wolves(tier));
    assert.equal(b.summons.beast,"wolf");
    assert.equal(b.summons.ids.length,count);
    assert.equal(b.frame.party.length,count);
    assert.ok(b.frame.party.every(a=>a.currentHp===11));
    assert.equal(b.initiative.combatants[1].name,"Wolf 1");
    assert.equal(events.filter(e=>e.kind==="roll").length,1);
    assert.equal(frame.parse({...b.frame,raging:false}).party.length,count);
    assert.deepEqual(pc.spells.slotsUsed,{[tier]:1});
  }
});
test("Ordinary wolf Bite uses 2d4+2 and DC 11, not the dire wolf stats",()=>{
  const {b,run}=setup();
  run(wolves(3));
  run("end");
  run("advance",n=>n===20?7:1);
  assert.equal(b.frame.enemies[0].currentHp,86);
  assert.deepEqual(b.frame.enemies[0].conditions,[]);
});
test("Unsupported beasts or too little space for all eight wolves leave the cast unspent",()=>{
  const {b,pc,map,run}=setup();
  assert.throws(()=>command.parse({...wolves(3),beast:"ogre"}));
  for(const k of Object.keys(map))if(!["0,0","1,0","2,0","3,0"].includes(k))delete map[k];
  assert.throws(()=>run(wolves(3)),/8 visible open spaces/);
  assert.equal(b.frame.action,false);
  assert.deepEqual(pc.spells.slotsUsed,{});
});
