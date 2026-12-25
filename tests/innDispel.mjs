// node --import tsx tests/innDispel.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
const map={"0,0":5,"1,0":5,"2,0":5,"3,0":5,"0,1":5,"1,1":5};
const hero={id:"pc",name:"Hero",race:"human",level:8,class:"fighter",str:14,dex:12,con:12,int:10,wis:10,cha:10};
const status=(id,source="pc")=>({id,name:id,source,duration:5});
const act=(b,kind,face=1,pc=hero)=>advanceBattle(b,map,pc,typeof kind==="string"?{kind}:kind,n=>Math.min(n,face)).events;
function fixture(template="mage"){
  const def={name:"Mage",ac:12,maxHp:40,resistances:[],immunities:[],vulnerabilities:[]};
  const enemy={id:"e",position:{q:1,r:0},conditions:[],currentHp:def.maxHp,temporaryHp:0};
  return {id:"battle",revision:0,round:1,phase:"player",rules:{edition:"2014",autoDodge:false,flanking:false},
    levels:[8],position:{q:0,r:0},movement:0,slots:0,maxHp:150,monsters:[{id:"e",template,...def}],
    frame:{hp:150,temp:0,action:false,bonus:false,conditions:[],party:[],enemies:[enemy]},partyResources:{},
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player",name:hero.name,initiative:22,isActive:true},
      {id:"e",type:"enemy",name:def.name,initiative:10,isActive:true}]}};
}
const mage=()=>({...hero,class:"wizard",int:18,inventory:[],spells:{
  prepared:["Dispel Magic"],slotsMax:{3:2,4:1},slotsUsed:{}}});
const cast=(target="e",tier=3)=>({kind:"cast",spell:"Dispel Magic",target,tier});
const spell=(id,spellLevel,source="e")=>({...status(id,source),name:id.replaceAll("_"," "),spellLevel});

test("one target, automatic dispel then independent checks for higher cast levels",()=>{
  const b=fixture("goblin"),pc=mage(),a=b.frame.enemies[0];
  a.conditions=[spell("mage_armor",1),spell("greater_invisibility",4),spell("shield",5),
    status("grappled"),spell("stunned",9)];
  a.conditions.at(-1).name="Power Word Stun";
  const rolls=[10,10];
  advanceBattle(b,map,pc,cast(),()=>rolls.shift());
  assert.equal(rolls.length,0);
  assert.deepEqual(a.conditions.map(c=>c.id),["shield","grappled","stunned"]);
  assert.deepEqual(b.dispelTargets[0].spells,["shield (level 5)"]);
  assert.equal(pc.spells.slotsUsed[3],1);
  assert.equal(b.frame.action,true);
});
test("upcast removes matching level without rolling, another Bless recipient retains focus",()=>{
  const b=fixture("goblin"),pc=mage(),f=b.frame;
  f.focus={spellName:"Bless",spellLevel:4,roundsCast:1};
  f.conditions=[spell("bless",4,"pc")];
  f.enemies[0].conditions=[spell("bless",4,"pc")];
  advanceBattle(b,map,pc,cast("e",4),()=>assert.fail("unneeded check"));
  assert.equal(f.focus.spellName,"Bless");
  assert.equal(f.conditions.length,1);
  assert.equal(f.enemies[0].conditions.length,0);
  f.action=false;delete f.casts;
  act(b,cast("player"),20,pc);
  assert.equal(f.focus,undefined);
});
test("a spell area is individually dispellable and ends its concentration",()=>{
  const b=fixture("goblin"),pc=mage();
  b.frame.focus={spellName:"moonbeam",spellLevel:2,roundsCast:1};
  b.spellZone={name:"moonbeam",tier:2,rounds:8,entered:[],center:{q:1,r:0},dc:15};
  act(b,cast("active-spell-zone"),1,pc);
  assert.equal(b.frame.focus,undefined);
  assert.equal(b.spellZone,undefined);
});
test("invalid or distant dispel spends nothing",()=>{
  const b=fixture("goblin"),pc=mage();
  assert.throws(()=>act(b,cast(),1,pc),/ongoing/);
  b.frame.enemies[0].conditions=[spell("mage_armor",1)];
  b.frame.enemies[0].position.q=25;
  assert.throws(()=>act(b,cast(),1,pc),/range/);
  assert.deepEqual(pc.spells.slotsUsed,{});
  assert.equal(b.frame.action,false);
});
test("countered Dispel Magic spends the slot and leaves Mage Armor active",()=>{
  const b=fixture(),pc=mage();
  b.frame.enemies[0].conditions=[spell("mage_armor",1)];
  act(b,cast(),1,pc);
  assert.equal(pc.spells.slotsUsed[3],1);
  assert.equal(b.frame.enemies[0].conditions[0].id,"mage_armor");
});
