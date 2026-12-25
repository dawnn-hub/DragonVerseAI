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

// An equipped silvered stack wins over the first ordinary stack. The
// second swing must resolve with the actual remaining ordinary arrow.
for(const [target,edition,hp] of [["wight","2014",44],["wraith","2014",44],["shadow","2014",47],["wight","2024",47]]){
  const b=battle(),h=hero("Longbow",ammo("Arrows",1),{...ammo("Arrows",1),silvered:true,equippedSlot:"ammunition"});
  b.rules.edition=edition;
  Object.assign(b.monsters[0],{template:target,resistances:["nonmagical"]});
  h.inventory[0].properties="Silvered";
  const attack=()=>advanceBattle(b,{"0,0":5,"1,0":5,"2,0":5},h,{kind:"strike",target:"g"},s=>s===20?15:3);
  assert.equal(attack().strike.hp,hp);
  assert.deepEqual(h.inventory.slice(1).map(i=>i.quantity),[1,0]);
  assert.equal(attack().strike.hp,hp-3);
  assert.deepEqual(h.inventory.slice(1).map(i=>i.quantity),[0,0]);
}
console.log("Silvered projectile selection, launcher isolation, depletion and preview rules passed");

for(const edition of ["2014","2024"]){
  const b=battle(),h=hero("Longbow",{...ammo("Arrows",1),magicBonus:2},ammo("Arrows",1));
  b.rules.edition=edition;
  Object.assign(b.monsters[0],{template:"shadow",resistances:["nonmagical"],ac:17});
  h.inventory[0].magicBonus=1;
  const shoot=()=>advanceBattle(b,{"0,0":5,"1,0":5,"2,0":5},h,{kind:"strike",target:"g"},s=>s===20?8:3);
  const first=shoot();
  assert.equal(first.strike.hp,edition==="2014"?41:50);
  assert.equal(shoot().strike.hit,false);
  assert.deepEqual(h.inventory.slice(1).map(i=>i.quantity),[0,0]);
}
console.log("Enchanted launcher and ammunition bonuses use the same stack for the hit and damage rolls");

const attack={kind:"strike",target:"g"},shove={kind:"shove",mode:"prone",target:"g"};
const action=(b,h,c)=>advanceBattle(b,{"0,0":5,"1,0":5,"2,0":5},h,c,()=>1);
for(const sequence of [[attack,shove],[shove,attack]]){
  let b=battle(1);
  const h=hero("Heavy Crossbow",ammo("Bolts",4));
  action(b,h,sequence[0]);
  assert.equal(b.frame.action,false);
  b=JSON.parse(JSON.stringify(b));
  if(sequence[0]===attack){
    const snapshot=structuredClone(b);
    assert.throws(()=>action(b,h,attack),/Loading/);
    assert.deepEqual(b,snapshot);
  }
  action(b,h,sequence[1]);
  assert.equal(b.frame.action,true);
  assert.equal(h.inventory[1].quantity,3);
  action(b,h,{kind:"ability",name:"Action Surge"});
  assert.equal(action(b,h,attack).strike.remaining,1);
  assert.equal(h.inventory[1].quantity,2);
  assert.throws(()=>action(b,h,attack),/Loading/);
}
{
  const b=battle(),h=hero("Light Crossbow",ammo("Bolts",4));
  action(b,h,attack);
  action(b,h,{kind:"ability",name:"Action Surge"});
  action(b,h,attack);
  assert.equal(h.inventory[1].quantity,2);
  assert.throws(()=>action(b,h,{kind:"ability",name:"Action Surge"}),/Already surged/);
}
{
  const b=battle(),h=hero("Light Crossbow",ammo("Bolts",4));
  h.classFeatures={feats:["Crossbow Expert"]};
  action(b,h,attack);
  action(b,h,attack);
  assert.equal(h.inventory[1].quantity,2);
  assert.equal(b.frame.action,true);
}
console.log("Inn Loading applies per action across shoves, reloads and Action Surge");
