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
