// node --import tsx tests/innSurvival.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
import {INN_BOSSES} from "../shared/innBosses.ts";
import {innParty} from "../shared/innParty.ts";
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
function companion(b){
  const npc=innParty(8).find(c=>c.class.toLowerCase()==="fighter"),id="companion-"+npc.id;
  const actor={id,position:{q:0,r:1},conditions:[],temporaryHp:0,currentHp:npc.maxHp};
  b.frame.party.push(actor);
  b.partyResources[id]={used:{}};
  b.initiative.combatants.splice(1,0,{id,type:"companion",initiative:21,isActive:true,name:npc.name});
  return actor;
}
import {defeated,dying} from "../server/firstAid.ts";
const fallen=(successes=0,failures=0,stable=false)=>({successes,failures,stable,dead:false});
function interrupted(amount){
  const b=fixture("troll");
  const ally=companion(b);
  b.frame.hp=2;b.maxHp=10;
  b.phase="reaction";b.initiative.currentIndex=2;
  b.pending={attacker:"Troll",attack:"Bite",dice:String(amount),damageType:"piercing",ac:12,total:18,shield:null,dodge:true,critical:false};
  b.sequence={actor:"e",target:"player",weapons:["Claw"]};
  return {b,ally};
}
test("massive damage on a resumed hit stops an unrolled multiattack even with a living companion",()=>{
  const {b,ally}=interrupted(12);
  const hp=ally.currentHp;
  const events=act(b,{kind:"react",choice:"pass"},20);
  assert.ok(b.deathSaves.player.dead);
  assert.equal(b.phase,"lost");
  assert.equal(b.sequence,undefined);
  assert.equal(b.pending,undefined);
  assert.equal(ally.currentHp,hp);
  assert.ok(!events.some(e=>e.kind==="roll"));
});
test("temporary HP changes the massive damage threshold before death is determined",()=>{
  const {b}=interrupted(12);b.frame.temp=1;
  act(b,{kind:"react",choice:"pass"},10);
  assert.equal(b.frame.temp,0);
  assert.equal(b.deathSaves.player.dead,false);
  assert.equal(b.deathSaves.player.successes,1);
});
test("stability ends the encounter only if no companion can still recover",()=>{
  const b=fixture(),a=companion(b);
  assert.equal(dying(b,a.id),false);
  b.frame.hp=0;a.currentHp=0;
  b.partyResources[a.id].wind=true;
  b.deathSaves={player:fallen(0,0,true),[a.id]:fallen(0,2)};
  assert.equal(defeated(b),false);
  act(b,"end");act(b,"advance",20);
  assert.equal(a.currentHp,1);
  assert.equal(b.deathSaves[a.id],undefined);
  a.currentHp=0;
  for(const saved of [fallen(3),fallen(0,3),fallen(0,0,true)]){
    b.deathSaves[a.id]=saved;
    assert.equal(defeated(b),true);
  }
});
test("universal saving throw gear applies to death saves without ability or proficiency",()=>{
  const b=fixture();
  b.frame.hp=0;
  const pc={...hero,inventory:[{name:"Ring of Protection",id:"r",type:"ring",equipped:true,attuned:true,saveBonus:1}]};
  act(b,"end",9,pc);act(b,"advance",9,pc);
  assert.equal(b.deathSaves.player.successes,1);
});
test("lair damage breaks stability, adds failures and gives unconscious targets no Dexterity roll",()=>{
  const b=fixture("storm-myrmidon"),a=companion(b);
  b.frame.hp=0;a.currentHp=0;a.position={q:-1,r:0};
  b.round=2;b.deathSaves={player:fallen(0,1),[a.id]:fallen(0,0,true)};
  b.initiative.combatants[1].initiative=15;
  const events=act(b,"end",2);
  assert.equal(events.filter(e=>e.message?.includes("automatically fails")).length,2);
  assert.equal(b.deathSaves.player.failures,2);
  assert.deepEqual(b.deathSaves[a.id],fallen(0,1));
});

const frightened=source=>({id:"frightened",name:"Frightened",duration:2,source});
const blind={id:"blinded",name:"Blinded",duration:2,source:"spell"};
test("2014 grapple, escape and shove check fear from each participant's own sight",()=>{
  for(const kind of ["grapple","escape","shove"]){
    for(const blindHero of [true,false]){
      const b=fixture(),enemy=b.frame.enemies[0];
      b.frame.conditions.push(frightened(enemy.id));
      enemy.conditions.push(frightened(hero.id));
      (blindHero?b.frame:enemy).conditions.push({...blind});
      if(kind==="escape")b.frame.conditions.push({id:"grappled",name:"Grappled",duration:-1,source:enemy.id});
      const command=kind==="escape"?{kind}:kind==="grapple"?{kind,target:enemy.id}:{kind,mode:"prone",target:enemy.id};
      const rolls=act(b,command).filter(e=>e.kind==="roll"&&/Athletics|Acrobatics/.test(e.name));
      assert.deepEqual(rolls.map(e=>e.faces.length),blindHero?[1,2]:[2,1]);
      assert.ok(b.frame.conditions.some(c=>c.id==="frightened"));
    }
  }
});

test("2014 first aid uses the healer's sight and still respects poison and 2024 preview",()=>{
  for(const [edition,blinded,poisoned,dice] of [
    ["2014",false,false,2],["2014",true,false,1],["2014",true,true,2],["2024",true,false,2]
  ]){
    const b=fixture(),target=companion(b);
    b.rules.edition=edition;
    target.currentHp=0;
    b.frame.conditions.push(frightened("e"));
    if(blinded)b.frame.conditions.push({...blind});
    if(poisoned)b.frame.conditions.push({id:"poisoned",name:"Poisoned",source:"trap",duration:1});
    const faces=[12,2];
    const {events}=advanceBattle(b,map,hero,{kind:"stabilize",target:target.id},()=>faces.shift());
    assert.equal(events.find(e=>e.kind==="roll"&&e.name.includes("Medicine")).faces.length,dice);
    assert.equal(dying(b,target.id),dice===2);
    assert.ok(b.frame.action);
  }
});
