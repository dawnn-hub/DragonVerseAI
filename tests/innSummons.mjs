import test from "node:test";
import assert from "node:assert/strict";
import {advanceBattle} from "../server/battleEngine.ts";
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
