// node --import tsx tests/innBossTurns.mjs
import assert from "node:assert/strict";
import {advanceBattle} from "../server/battleEngine.ts";
import {INN_BOSSES} from "../shared/innBosses.ts";
import {BOSS_SPECS} from "../shared/innBossSpecs.ts";
const map={};
for(let q=-5;q<=5;q++)for(let r=-5;r<=5;r++)map[q+","+r]=5;
const hero={name:"Sera",id:"pc",race:"human",class:"fighter",level:8,dex:12,str:14,con:12,int:10,wis:10,cha:10};
function fixture(template,hp=INN_BOSSES[template].maxHp){
  const def=INN_BOSSES[template],id="boss";
  const position={q:0,r:0},enemy={id,position:{q:1,r:0},conditions:[],temporaryHp:0,currentHp:hp};
  const b={id:"test",rules:{edition:"2014",flanking:false,autoDodge:false},position,levels:[8],round:1,phase:"player",revision:0,
    maxHp:150,monsters:[{id,template,...def}],movement:0,slots:0,frame:{hp:150,temp:0,conditions:[],enemies:[enemy],party:[]},
    initiative:{currentIndex:0,combatants:[{id:"player",name:"Sera",type:"player",initiative:21,isActive:true},
      {id,name:def.name,type:"enemy",initiative:10,isActive:true}]}};
  return b;
}
const act=(b,kind,face=1,pc=hero)=>advanceBattle(b,map,pc,{kind,choice:"pass"},n=>Math.min(n,face)).events;
const count=(events,prefix)=>events.filter(e=>e.message?.startsWith(prefix)).length;
for(const [template,def] of Object.entries(INN_BOSSES)){
  const spec=BOSS_SPECS[template];
  const b=fixture(template,1);
  const events=act(b,"end");
  assert.equal(b.boss.phase,spec.phases.length);
  assert.equal(count(events,def.name+" · Phase"),spec.phases.length-1);
  assert.equal(count(events,"Legendary"),1);
  assert.equal(b.boss.points,def.legendaryActions);
  b.frame.enemies[0].currentHp=def.maxHp;
  const saved=structuredClone(b);
  assert.equal(count(act(saved,"advance"),def.name+" · Phase"),0);
  assert.equal(saved.boss.phase,b.boss.phase);
  act(b,"advance");assert.deepEqual(b,saved);
}
{
  const b=fixture("echo-spider-queen",42);
  act(b,"end");
  assert.equal(b.monsters[1].template,"spider");
  assert.equal(b.monsters[1].summoned,true);
  assert.equal(b.initiative.combatants.length,3);
  assert.notDeepEqual(b.frame.enemies[1].position,b.position);
  b.frame.enemies[0].currentHp=0;
  act(b,"advance");
  assert.equal(b.phase,"won");
  assert.equal(b.frame.enemies[1].currentHp,0);
}
{
  const b=fixture("vampire-spawn",45),rogue={...hero,class:"rogue"};
  const events=act(b,"end",16,rogue);
  assert.equal(count(events,"Lair · Darkness Falls"),1);
  assert.equal(b.phase,"reaction");
  assert.equal(b.pending.attack,"Life Drain");
  assert.equal(b.boss.points,1);
  const saved=JSON.parse(JSON.stringify(b));
  const resumed=act(saved,"react",2,rogue);
  assert.equal(count(resumed,"Legendary"),0);
  assert.equal(saved.frame.hp,143);
  assert.equal(saved.frame.enemies[0].currentHp,52);
  assert.equal(saved.boss.phase,2);
  assert.equal(saved.boss.points,3);
  assert.equal(saved.initiative.currentIndex,1);
  assert.throws(()=>act(saved,"react"),/No reaction/);
}
{
  const b=fixture("ironclad-warlord");
  b.initiative.combatants[0].initiative=20;
  for(let i=1;i<=4;i++){
    const events=act(b,"end");
    assert.equal(count(events,"Lair · War Drums"),i===1||i===4?1:0);
    assert.equal(count(act(b,"advance"),"Lair"),0);
  }
}
for(const template of ["storm-myrmidon","echo-spider-queen"]){
  const b=fixture(template);
  const first=template==="storm-myrmidon"?2:3;
  for(let i=1;i<=first+2;i++){
    const events=act(b,"end");
    assert.equal(count(events,"Lair"),i===first||i===first+2?1:0);
    act(b,"advance");
  }
}
{
  const b=fixture("threshold-overlord",55);
  const events=act(b,"end");
  assert.equal(count(events,"Lair · Reality Warp"),1);
  assert.equal(count(events,"Lair · Void Pulse"),1);
  assert.equal(b.frame.hp,146);
}
{
  const b=fixture("ironclad-warlord");
  b.frame.enemies[0].conditions.push({id:"stunned",duration:2,source:"test"});
  const events=act(b,"end");
  assert.equal(count(events,"Legendary")+count(events,"Lair"),0);
}
console.log("Boss thresholds, save/resume, reaction costs, summons, initiative ties, lair cooldowns and incapacitation passed");

// Cover each named option, including costly actions that require another
// creature to finish a turn before points refresh.
const exercised=new Set();
function choose(template,hp,lastAction,range=1,ally=false,face=1){
  const b=fixture(template,hp);
  const def=INN_BOSSES[template];
  b.boss={id:"boss",template,phase:1,points:def.legendaryActions,lastLair:{},lastAction};
  b.frame.enemies[0].position.q=range;
  if(ally){
    const id="companion-thrain-ironforge";
    b.frame.party.push({id,currentHp:75,temporaryHp:0,conditions:[],position:{q:0,r:1}});
    b.initiative.combatants.splice(1,0,{id,name:"Thrain",isActive:true,type:"companion",initiative:20});
    b.partyResources={[id]:{used:{},wind:false}};
  }
  if(template==="vampire-spawn"&&hp===20)b.boss.phase=3; // Gaze needs mutual sight after Darkness Falls ends.
  const events=act(b,"end",face);
  assert.equal(count(events,"Legendary"),1);
  exercised.add(b.boss.lastAction);
  return b;
}
const queen="echo-spider-queen",lord="threshold-overlord",storm="storm-myrmidon",vamp="vampire-spawn",orc="ironclad-warlord";
choose(queen,85);
choose(queen,85,"Web Trap");
choose(queen,40);
choose(orc,120);
choose(orc,60);
const whirl=choose(orc,55,undefined,1,true,20);
assert.ok(whirl.frame.hp<150&&whirl.frame.party[0].currentHp<75);
assert.equal(whirl.boss.points,1);
assert.equal(whirl.initiative.currentIndex,1);
assert.equal(count(act(whirl,"advance"),"Legendary"),1);
assert.equal(whirl.boss.points,3);
assert.equal(choose(vamp,90,undefined,4).frame.enemies[0].position.q,1);
choose(vamp,44);
const charmed=choose(vamp,20);
act(charmed,"advance");
assert.equal(charmed.frame.action,true);
assert.equal(charmed.frame.bonus,false);
choose(storm,140);
choose(storm,80,"Gust of Wind");
choose(storm,40);
choose(lord,240);
assert.equal(choose(lord,110).monsters.at(-1).template,"shadow");
assert.ok(choose(lord,110).monsters.at(-1).resistances.includes("nonmagical"));
choose(lord,110,"Summon Echo");
choose(lord,50);
assert.deepEqual(exercised,new Set(Object.values(INN_BOSSES).flatMap(b=>b.legendaryAttacks.map(w=>w.name))));
console.log("All "+exercised.size+" legendary choices, companion attacks and point limits passed");
for(const edition of ["2014","2024"]){
  for(const blind of [false,true]){
    const b=fixture("storm-myrmidon");b.rules.edition=edition;b.round=2;
    if(blind)b.frame.conditions.push({id:"blinded",source:"test",duration:2,name:"Blinded"});
    const events=act(b,"end",10,{...hero,class:"barbarian"});
    const save=events.find(e=>e.name?.includes("Sera save")&&e.name.includes("DEX"));
    assert.ok(save);
    assert.equal(save.faces.length,!blind||edition==="2024"?2:1);
  }
}
console.log("Danger Sense visibility and edition rules passed");

// Crossing difficult ground costs movement. Actual travel triggers spike
// damage per edge, while the Overlord's teleport traverses no ground.
for(const template of [vamp,lord]){
  const b=fixture(template,template===vamp?90:110);
  const boss=b.frame.enemies[0];
  boss.position.q=4;
  b.frame.focus={spellName:"spike growth",spellLevel:2,roundsCast:0};
  b.spellZone={name:"spike growth",center:{q:2,r:0},tier:2,dc:14,rounds:10,entered:[]};
  if(template===lord)b.boss={id:"boss",template,phase:3,points:3,lastLair:{},lastAction:"Summon Echo"};
  const events=act(b,"end");
  if(template===vamp){
    assert.equal(b.boss.lastAction,"Move");
    assert.equal(boss.position.q,3);
    assert.equal(boss.currentHp,89); // Inn boss template resists piercing, including magical spikes.
  }else{
    assert.equal(b.boss.lastAction,"Warp Reality");
    assert.notDeepEqual(boss.position,{q:4,r:0});
    assert.equal(boss.currentHp,110);
  }
}
console.log("Legendary movement pays terrain costs and Warp Reality skips Spike Growth travel damage");
for(const [conditions,q] of [[["ray_of_frost"],2],[["slow"],3],[["slow","ray_of_frost"],3]]){
  const b=fixture("vampire-spawn",90),v=b.frame.enemies[0];
  v.position.q=4;
  v.conditions=conditions.map(id=>({id,name:id,source:"pc",duration:1}));
  act(b,"end");
  assert.equal(v.position.q,q,"Legendary Move uses half current speed");
}
