import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
import {INN_BOSSES} from "../shared/innBosses.ts";
import {innParty} from "../shared/innParty.ts";
const map={"0,0":5,"1,0":5,"2,0":5,"3,0":5,"0,1":5,"1,1":5};
const hero={id:"pc",name:"Hero",race:"human",level:8,class:"fighter",str:14,dex:12,con:12,int:10,wis:10,cha:10};
const status=(id,source="pc")=>({id,name:id,source,duration:5});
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
  b.initiative.combatants.splice(1,0,{id,type:"companion",initiative:21,maxHp:npc.maxHp,isActive:true,name:npc.name});
  return actor;
}
import {care,restVitals} from "../server/innVitals.ts";
import {command} from "../shared/rulesEngine/battle.ts";
const paladin={...hero,class:"paladin"};
const lay=(target,amount,remedies=[])=>command.parse({kind:"lay",target,amount,remedies});
test("2014 touch restores a dying ally, spends the exact pool and uses an action",()=>{
  const b=fixture(),a=companion(b);
  a.currentHp=0;b.deathSaves={[a.id]:{successes:1,failures:2,stable:false}};
  act(b,lay(a.id,17),1,paladin);
  assert.equal(a.currentHp,17);
  assert.equal(b.deathSaves[a.id],undefined);
  assert.equal(b.resources.lay,17);
  assert.equal(b.frame.action,true);
  assert.equal(b.frame.bonus,false);
  assert.equal(b.initiative.combatants[1].isActive,true);
});
test("touch rejects dead, distant, unowned, duplicate and over-budget requests without spending",()=>{
  const b=fixture(),a=companion(b);
  a.currentHp=0;b.frame.hp=50;b.frame.conditions=[status("poisoned")];
  for(const c of [lay("player",41),lay("player",2,[0]),lay("player",0,[0,0]),lay("player",0,[1]),lay("e",1)]){
    const prior=structuredClone(b);
    assert.throws(()=>act(b,c,1,paladin));assert.deepEqual(b,prior);
  }
  b.frame.party[0].position={q:2,r:0};
  assert.throws(()=>act(b,lay(a.id,1),1,paladin));
  b.frame.party[0].position={q:0,r:1};b.deathSaves={[a.id]:{dead:true}};
  assert.throws(()=>act(b,lay(a.id,1),1,paladin));
  act(b,lay("player",0,[0]),1,paladin);
  assert.equal(b.resources.lay,5);assert.equal(b.frame.conditions.length,0);
});
test("2024 Restoring Touch uses paladin level and spends healing separately",()=>{
  const b=fixture(),a=companion(b);b.rules.edition="2024";
  a.currentHp=2;a.conditions=[status("paralyzed","Ghoul claws"),status("poisoned"),status("prone")];
  b.clawTurns={[a.id]:9};
  assert.throws(()=>act(b,lay(a.id,1,[0]),1,paladin));
  act(b,lay(a.id,3,[0,1]),1,{...paladin,level:14});
  assert.equal(b.clawTurns[a.id],undefined);
  assert.deepEqual(b.frame.party[0].conditions.map(s=>s.id),["prone"]);
  assert.equal(b.resources.lay,13);assert.equal(b.frame.bonus,true);assert.equal(b.frame.action,false);
});
test("2014 surprise allows Feral Instinct only when Rage comes first",()=>{
  const b=fixture();b.frame.conditions=[status("surprised")];
  const pc={...hero,class:"barbarian"};
  assert.throws(()=>act(b,{kind:"ability",name:"Dodge"},1,pc),/Surprised/);
  act(b,{kind:"ability",name:"Rage"},1,pc);
  act(b,{kind:"ability",name:"Dodge"},1,pc);
  assert.equal(b.frame.dodge,true);
});
test("short rests spend only owned dice and long rests recover the edition budget",()=>{
  const pc={...hero,level:3,classFeatures:{classLevels:{wizard:2,fighter:1}}};
  const spend=(v,sides)=>care(pc,v,{edition:"2014",action:{kind:"die",sides,rest:"rest",expected:v.spent}},n=>n).vitals;
  const v=restVitals(pc,{hp:1,spent:0},false,"2014","rest");
  assert.throws(()=>spend(v,12));
  const next=spend(v,10);
  assert.equal(next.hp,12);assert.throws(()=>spend(next,10));
  const last=spend(next,6);
  assert.deepEqual(last.spentByDie,{6:1,10:1});
  assert.deepEqual(restVitals(pc,last,true,"2014","long").spentByDie,{6:1,10:0});
  assert.equal(restVitals(pc,last,true,"2024","long").spent,0);
});
import {initiativeRules} from "../shared/combatStats.ts";
test("initiative applies only one proficiency fraction and keeps Champion editions separate",()=>{
  const champion={...hero,subclass:"champion"};
  assert.deepEqual(initiativeRules(champion),{bonus:2,mode:"sum"});
  assert.deepEqual(initiativeRules(champion,"2024"),{bonus:0,mode:"high"});
  assert.equal(initiativeRules({...hero,class:"bard"}).bonus,1);
  assert.equal(initiativeRules({...hero,class:"bard"},"2024").bonus,0);
  assert.equal(initiativeRules({...champion,level:9,classFeatures:{classLevels:{fighter:7,bard:2}}}).bonus,2);
});
