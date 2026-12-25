// node --import tsx tests/innArcane.mjs
import assert from "node:assert/strict";
import {advanceBattle} from "../server/battleEngine.ts";
import {runFeature} from "../server/innFeatures.ts";
import {arcaneOptions,arcaneRest} from "../server/arcaneFeatures.ts";
import {castSpell} from "../server/battleSpells.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {getSpellSlots} from "../shared/spellcasting.ts";

function fixture(cls,level,features={}){
  const hero={id:"caster",class:cls,name:"Ivo",race:"human",level,cha:18,int:18,inventory:[],classFeatures:features,
    spells:{slotsMax:{...getSpellSlots(cls,level)},slotsUsed:{},cantripsKnown:["Fire Bolt","Eldritch Blast"],prepared:["Invisibility","Cure Wounds","Healing Word"]}};
  const foe={id:"foe",currentHp:100,temporaryHp:0,conditions:[],position:{q:4,r:0}};
  const b={rules:{edition:"2014"},position:{q:0,r:0},phase:"player",slots:0,resources:{wind:false,lay:0,rages:0,features:{}},
    frame:{hp:20,action:false,bonus:false,conditions:[],party:[],enemies:[foe]},
    monsters:[{id:"foe",name:"Goblin",template:"goblin",ac:10,maxHp:100}],
    initiative:{combatants:[{id:"foe",name:"Goblin",maxHp:100},{id:"player",name:hero.name,maxHp:40}]}};
  const dice=()=>createResolver(s=>s===20?15:1);
  const act=id=>runFeature(hero,b,"arcane:"+id,dice());
  const cast=(spell,tier,target="foe")=>castSpell(b,hero,{kind:"cast",spell,tier,target},dice());
  const rest=(long,tiers)=>arcaneRest(hero,b.resources,long,tiers);
  const turn=()=>{b.frame.action=b.frame.bonus=false;delete b.frame.casts};
  return {hero,b,foe,act,cast,rest,turn};
}
{
  const {hero,b,rest}=fixture("wizard",11);
  hero.spells.slotsUsed={1:2,2:1,3:1,5:1,6:1};
  const before=structuredClone(hero.spells);
  for(const tiers of [[1,1,1],[3,5],[2,2],[6],[1,0],[1,-1]]){
    assert.throws(()=>rest(false,tiers),RangeError);
    assert.deepEqual(hero.spells,before);
    assert.deepEqual(b.resources.features,{});
  }
  rest(false,[1,2,3]);
  assert.deepEqual(hero.spells.slotsUsed,{1:1,2:0,3:0,5:1,6:1});
  assert.throws(()=>rest(false,[1]));
  rest(true);
  assert.deepEqual(hero.spells.slotsUsed,{});
  assert.deepEqual(hero.spells.prepared,before.prepared);
  hero.spells.slotsUsed={2:1};
  rest(false,[2]);
}
{
  const {hero,b,act,rest,turn}=fixture("sorcerer",5);
  assert.throws(()=>act("convert:1"));
  assert.throws(()=>act("create:4"));
  act("create:3");
  assert.equal(hero.spells.slotsMax[3],3);
  assert.equal(b.resources.features["arcane:spent"],5);
  assert.throws(()=>act("create:1"));
  assert.throws(()=>act("convert:3"),/Bonus action spent/);
  turn();
  act("convert:3");
  assert.equal(hero.spells.slotsUsed[3],1);
  assert.equal(b.resources.features["arcane:spent"],2);
  rest(false);
  assert.equal(hero.spells.slotsMax[3],3);
  rest(true);
  assert.deepEqual(hero.spells.slotsMax,getSpellSlots("sorcerer",5));
  assert.deepEqual(b.resources.features,{});
}
{
  const {b,hero,cast,act,turn}=fixture("sorcerer",6,{metamagic:["Quickened Spell","Subtle Spell"]});
  assert.throws(()=>act("meta:2"));
  act("meta:1");
  assert.throws(()=>cast("Cure Wounds",1,"missing"));
  assert.deepEqual(b.resources.features,{});
  assert.equal(b.effects["arcane:metamagic"],1);
  cast("Cure Wounds",1,"player");
  assert.equal(b.frame.bonus,true);
  assert.equal(b.frame.action,false);
  assert.equal(b.resources.features["arcane:spent"],2);
  assert.deepEqual(hero.spells.slotsUsed,{1:1});
  assert.throws(()=>cast("Invisibility",2,"player"));
  cast("Fire Bolt",0);
  turn();
  b.frame.conditions=[{id:"silenced",duration:2}];
  assert.throws(()=>cast("Fire Bolt",0));
  act("meta:4");
  cast("Fire Bolt",0);
  assert.equal(b.resources.features["arcane:spent"],3);
}
{
  const {b,cast,act,turn,foe}=fixture("sorcerer",5,{metamagic:["Distant Spell","Extended Spell"]});
  foe.position.q=28;
  assert.throws(()=>cast("Fire Bolt",0));
  act("meta:2");
  cast("Fire Bolt",0);
  turn();
  act("meta:3");
  cast("Invisibility",2,"player");
  assert.equal(b.frame.conditions[0].duration,1200);
}
{
  const {hero,b,cast,act,foe,turn}=fixture("warlock",5,{
    invocations:["Agonizing Blast","Eldritch Spear","Armor of Shadows"],
    pactBoon:"Pact of the Tome",selectedOptions:{tome1:"Fire Bolt"}});
  foe.position.q=40;
  cast("Eldritch Blast",0);
  assert.throws(()=>act("armor"),/Action spent/);
  assert.equal(foe.currentHp,90); // Two hits, each 1 + Charisma modifier.
  turn();
  act("armor");
  assert.equal(b.frame.conditions[0].id,"mage_armor");
  assert.deepEqual(hero.spells.slotsUsed,{});
  turn();
  foe.position.q=3;
  hero.spells.cantripsKnown=[];
  assert.throws(()=>cast("Fire Bolt",0));
  assert.throws(()=>act("tome:1:0"));
  act("tome:0:0");
  assert.equal(foe.currentHp,88);
  assert.deepEqual(hero.spells.slotsUsed,{});
}
for(const [i,spell] of ["Circle of Death","Finger of Death","Power Word Stun","Power Word Kill"].entries()){
  const tier=i+6,features={selectedOptions:{["mysticArcanum"+tier]:spell}};
  const level=11+i*2,id="arcanum:"+tier+":0";
  assert.throws(()=>fixture("warlock",level-1,features).act(id));
  const {hero,b,act,foe,rest,turn}=fixture("warlock",level,features);
  if(tier===6)hero.inventory=[{name:"Powdered Black Pearl",quantity:1,value:500}];
  foe.position.q=40;
  assert.throws(()=>act(id));
  assert.deepEqual(b.resources.features,{});
  foe.position.q=2;
  act(id);
  assert.equal(b.frame.action,true);
  assert.equal(foe.currentHp,[92,63,100,0][i]);
  if(tier===8)assert.equal(foe.conditions[0].id,"stunned");
  assert.deepEqual(hero.spells.slotsUsed,{});
  turn();
  foe.currentHp=100;
  rest(false);
  assert.throws(()=>act(id));
  rest(true);
  assert.ok(arcaneOptions(hero,b).some(o=>o.id==="arcane:"+id));
}
// The same choices must survive a real battle receipt, reload and rollback.
{
  const {b,hero}=fixture("sorcerer",5,{metamagic:["Quickened Spell","Subtle Spell","Extended Spell"]});
  Object.assign(b,{id:"battle",round:1,revision:0,maxHp:40,speed:30,movement:0,levels:[5],partyResources:{}});
  Object.assign(hero,{str:10,dex:12,wis:14,con:14});
  b.initiative.combatants[0].type="enemy";
  b.initiative.combatants[1].type="player";
  b.initiative.currentIndex=1;
  const use=(battle,id)=>advanceBattle(battle,{"0,0":5},hero,{kind:"feature",id:"arcane:"+id},()=>1);
  assert.throws(()=>use(b,"meta:3")); // Only two options at this level.
  const created=use(b,"create:1");
  assert.equal(hero.spells.slotsMax[1],5);
  assert.equal(created.battle.frame.bonus,true);
  const saved=JSON.parse(JSON.stringify(created.battle));
  const prior=structuredClone({saved,hero});
  assert.throws(()=>use(saved,"create:1"),/Bonus action spent/);
  assert.deepEqual({saved,hero},prior);
  assert.equal(saved.resources.features["arcane:spent"],2);
}
{
  const {b,hero,act}=fixture("warlock",3,{invocations:["Agonizing Blast","Eldritch Spear","Armor of Shadows"]});
  assert.throws(()=>act("armor"));
  hero.classFeatures.invocations=["Armor of Shadows"];
  b.wild={form:"wolf"};
  assert.throws(()=>act("armor"));
  delete b.wild;
  b.rules.edition="2024";
  assert.throws(()=>act("armor"));
}
console.log("Arcane Recovery, Font of Magic, four Metamagic choices, invocations, Tome and 6th–9th Arcanum passed");
