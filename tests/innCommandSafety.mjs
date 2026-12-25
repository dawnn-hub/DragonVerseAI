// node --import tsx tests/innCommandSafety.mjs
import assert from "node:assert/strict";
import {advanceBattle,entryComponent} from "../server/battleEngine.ts";
import {route} from "../shared/rulesEngine/battle.ts";

const costs={"0,0":5,"1,0":10,"2,0":5,"-1,1":5,"0,3":5,"1,3":5};
const connected=entryComponent(costs);
assert.deepEqual(Object.keys(connected).sort(),["-1,1","0,0","1,0","2,0"]);
assert.equal(route({q:0,r:0},{q:2,r:0},connected,[],15).cost,15);
assert.throws(()=>entryComponent({"1,0":5}),/entry hex/);
const hero={id:"pc",name:"Ada",race:"human",class:"fighter",level:5,str:18,con:14,dex:12,wis:10,cha:10,int:10,
  inventory:[{name:"Potion of Healing",quantity:2}],spells:{slotsUsed:{}}};
const b={id:"test",round:1,revision:2,phase:"player",position:{q:0,r:0},movement:0,slots:0,maxHp:50,
  rules:{edition:"2014",flanking:false,autoDodge:false},levels:[5],partyResources:{},
  monsters:[{id:"e",template:"goblin",name:"Goblin",ac:10,maxHp:18,resistances:[],immunities:[],vulnerabilities:[]}],
  frame:{hp:12,temp:0,conditions:[],action:false,bonus:false,party:[],
    enemies:[{id:"e",position:{q:1,r:0},currentHp:18,temporaryHp:0,conditions:[]}]},
  initiative:{currentIndex:0,combatants:[{id:"player",type:"player"},{id:"e",type:"enemy"}]}};
const drink={kind:"drink",name:"Potion of Healing"};
const frame=b.frame;
const snapshot=structuredClone({b,hero});
// Simulate a failure after consuming the potion but before the receipt completes.
const receiptOrder=b.initiative.combatants;
b.initiative.combatants=null;
assert.throws(()=>advanceBattle(b,connected,hero,drink,()=>2),TypeError);
b.initiative.combatants=receiptOrder;
assert.equal(b.frame,frame);
assert.deepEqual({b,hero},snapshot);
const replay=structuredClone({b,hero});
const result=advanceBattle(b,connected,hero,drink,()=>2);
assert.deepEqual(result,advanceBattle(replay.b,connected,replay.hero,drink,()=>2));
assert.equal(frame.hp,18);
assert.equal(hero.inventory[0].quantity,1);
assert.equal(b.revision,3);
assert.throws(()=>advanceBattle(b,connected,hero,drink,()=>2),/Action spent/);
assert.equal(hero.inventory[0].quantity,1);
assert.equal(b.revision,3);
b.smite={target:"e",choices:[],parts:[],options:{}};
assert.equal(advanceBattle(b,connected,hero,{kind:"leave"},()=>1).phase,"left");
assert.equal(b.smite,undefined);
console.log("Connected terrain, late failure rollback, deterministic retry and withdrawal passed");
