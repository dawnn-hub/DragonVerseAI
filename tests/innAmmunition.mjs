// node --import tsx tests/innAmmunition.mjs
import assert from "node:assert/strict";
import {spendAmmunition} from "../server/ammunition.ts";
import {advanceBattle} from "../server/battleEngine.ts";

const weapon=(name,quantity=1)=>({name,quantity,equipped:true,type:"weapon"});
const hero=(name,...items)=>({name:"Ada",id:"pc",class:"fighter",level:5,race:"human",str:16,dex:16,con:14,
  int:10,wis:10,cha:10,inventory:[weapon(name),...items]});
const ammo=(name,quantity)=>({type:"ammo",name,quantity});
const battle=(q=2)=>({id:"test",phase:"player",revision:0,round:1,position:{q:0,r:0},movement:0,
  rules:{edition:"2014",flanking:false,autoDodge:false},slots:0,levels:[5],maxHp:30,
  frame:{action:false,bonus:false,conditions:[],hp:30,temp:0,party:[],enemies:[{
    id:"g",position:{q,r:0},currentHp:50,temporaryHp:0,conditions:[]}]},
  monsters:[{id:"g",name:"Goblin",template:"goblin",ac:13,maxHp:50}],
  initiative:{currentIndex:0,combatants:[{id:"player",type:"player",isActive:true},{id:"g",type:"enemy",isActive:true}]}});
const spend=(h,b=battle())=>spendAmmunition(h,b,"g",[]);
for(const [arm,supply] of [["Longbow","Arrows (20)"],["Sling","Sling Bullets"],["Blowgun","Blowgun Needles"],["Hand Crossbow","Crossbow Bolts"]]){
  const h=hero(arm,ammo(supply,1),{...ammo(supply,1),equipped:true});
  spend(h);
  assert.equal(h.inventory[2].quantity,0);
  spend(h);
  assert.equal(h.inventory[1].quantity,0);
  assert.throws(()=>spend(h),/Out of/);
}
assert.throws(()=>spend(hero("Light Crossbow",ammo("Arrows",20))),/Out of bolts/);
spend(hero("Shortbow",{name:"Quiver",description:"Holds 20 arrows",quantity:1}));
{
  const b=battle(),h=hero("Javelin");
  h.inventory[0].quantity=2;
  spend(h,battle(1));
  assert.equal(h.inventory[0].quantity,2);
  spend(h,b);
  assert.equal(h.inventory[0].quantity,1);
  spend(h,b);
  assert.throws(()=>spend(h,structuredClone(b)),/already thrown/);
  spend(h,battle());
  const dart=hero("Dart"),close=battle(1);
  spend(dart,close);
  assert.throws(()=>spend(dart,close),/already thrown/);
  const returning=hero("Dagger");
  returning.inventory[0].properties="Thrown, returning";
  spend(returning,b);spend(returning,b);
}
{
  const b=battle(),h=hero("Longbow",ammo("Arrows",1));
  const attack=face=>advanceBattle(b,{"0,0":5,"1,0":5,"2,0":5},h,{kind:"strike",target:"g"},s=>Math.min(s,face));
  const miss=attack(1);
  assert.equal(miss.strike.hit,false);
  assert.equal(h.inventory[1].quantity,0);
  assert.ok(miss.events.some(e=>e.message?.includes("spent 1 arrow")));
  const before=structuredClone(b);
  assert.throws(()=>attack(20),/Out of arrows/);
  assert.deepEqual(b,before);
}
console.log("Ammunition, thrown stacks, returns, missed strikes and empty-stack rollback passed");
