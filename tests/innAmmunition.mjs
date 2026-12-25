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

import test from "node:test";
import {webHit,webbed} from "../server/spiderWeb.ts";
import {innMenu} from "../server/innFeatures.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";

function trapped(arm,id="player"){
  const b=battle(5),h=hero(arm,ammo("Arrows",2));
  if(id==="inn-mount")b.mount={id:"horse",name:"Warhorse",hp:19,maxHp:19,position:{q:3,r:0},riding:false,speed:60};
  webHit(b,id,"spider",createResolver(()=>assert.fail()));
  const cmd={kind:"feature",id:"cut-web:"+id};
  const cut=(face=14,damage=3)=>advanceBattle(b,{},h,cmd,n=>n===20?face:Math.min(n,damage));
  return {b,h,cut};
}

test("a restrained fighter cuts webbing with Extra Attack, not a free hit or a new action",()=>{
  const {b,h,cut}=trapped("Longsword");
  assert.ok(innMenu(h,b,{}).some(x=>x.id==="cut-web:player"&&!x.reason));
  assert.equal(cut(1).events.find(e=>e.sides===20).faces.length,2);
  assert.equal(b.slots,1);
  assert.ok(webbed(b,"player")&&!b.frame.action);
  b.frame.conditions.push({name:"Entangle",id:"restrained",duration:-1,source:"other"});
  cut();
  assert.equal(b.slots,2);
  assert.ok(!webbed(b,"player")&&b.frame.action);
  assert.deepEqual(b.frame.conditions.map(c=>c.source),["other"]);
  assert.equal(b.frame.hp,30);
  assert.throws(()=>cut(),/No webbing/);
});
test("misses spend ammunition and thrown weapons against parked mount webbing, never mount HP",()=>{
  const {b,h,cut}=trapped("Longbow","inn-mount");
  cut(1);
  assert.equal(h.inventory[1].quantity,1);
  assert.equal(b.webbing["inn-mount"].hp,5);
  const saved=JSON.parse(JSON.stringify({b,h}));
  const shot=cut();
  assert.equal(h.inventory[1].quantity,0);
  assert.equal(b.mount.hp,19);
  assert.ok(!b.webbing);
  const replay=advanceBattle(saved.b,{},saved.h,{kind:"feature",id:"cut-web:inn-mount"},n=>n===20?14:Math.min(n,3));
  assert.deepEqual(replay.events,shot.events);
  const thrown=trapped("Javelin","inn-mount");
  thrown.cut(1);
  assert.equal(thrown.b.effects["thrown:Javelin"],1);
  assert.throws(()=>thrown.cut(),/already thrown/);
  assert.equal(thrown.b.slots,1);
});
test("webbing uses object immunities, fire vulnerability, persistent HP and cannot award Sneak Attack",()=>{
  const {b,h,cut}=trapped("Club");
  cut();
  assert.equal(b.webbing.player.hp,5);
  h.inventory[0]={...weapon("Dagger"),damage:"1d4 piercing + 1d4 fire"};
  cut(15,1);
  assert.equal(b.webbing,undefined);
  const partial=trapped("Dagger");
  partial.h.str=partial.h.dex=10;
  partial.cut(15,1);
  assert.equal(partial.b.webbing.player.hp,4);
  const rogue=trapped("Longbow","inn-mount");
  rogue.h.class="rogue";
  rogue.b.frame.conditions.push({id:"true_strike",source:"pc",duration:1});
  const result=rogue.cut();
  assert.ok(!rogue.b.sneak&&!result.events.some(e=>e.name==="Sneak Attack"));
});
test("web attack validation precedes damage, consumes Slow allowance and rejects blocked targets",()=>{
  const {b,h,cut}=trapped("Longbow","inn-mount");
  b.sight={q:0,r:0,rows:[".#...."]};
  assert.throws(()=>cut(),/Total cover/);
  assert.equal(h.inventory[1].quantity,2);
  b.sight.rows=["......"];
  b.frame.conditions.push({id:"slow",duration:2,source:"Mage"});
  b.frame.bonus=true;
  assert.throws(()=>cut(),/Slow/);
  b.frame.bonus=false;
  cut(1);
  assert.ok(b.frame.action&&b.attacked);
  assert.throws(()=>cut(),/spent|Slow/);
  assert.equal(h.inventory[1].quantity,1);
});
