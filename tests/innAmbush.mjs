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
