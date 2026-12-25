// node --import tsx tests/innCastingRules.mjs
import assert from "node:assert/strict";
import {weaponHit,finishHit} from "../server/divineSmite.ts";
import {nextCast} from "../shared/rulesEngine/casting.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {resolveCharacter} from "../shared/rulesEngine/character.ts";
import {castSpell} from "../server/battleSpells.ts";
import {runFeature} from "../server/innFeatures.ts";
import {mistyStep,stepSources} from "../server/mistyStep.ts";

function example(edition="2014"){
  const hero={id:"pc",class:"sorcerer",level:7,cha:18,int:14,race:"human",inventory:[],
    classFeatures:{metamagic:["Subtle Spell","Quickened Spell"]},
    spells:{slotsMax:{1:3,2:1,3:2,4:1},slotsUsed:{},
      cantripsKnown:["Fire Bolt","Primal Savagery","Toll the Dead"],prepared:["Invisibility","Blight","Hunter's Mark","Hex","Misty Step"]}};
  const actor=(id,q)=>({id,position:{q,r:0},conditions:[],currentHp:100,temporaryHp:0});
  const a=actor("a",3),z=actor("z",-3),ally=actor("ally",-1);
  const f={hp:30,action:false,bonus:false,conditions:[],enemies:[a,z],party:[ally]};
  const b={rules:{edition},phase:"player",position:{q:0,r:0},slots:0,frame:f,
    monsters:[a,z].map(t=>({id:t.id,name:t.id,template:"goblin",maxHp:100,ac:12})),
    initiative:{combatants:[a,z,ally,{id:"player"}].map(t=>({id:t.id,name:t.id,maxHp:100}))}};
  const dice=()=>createResolver(n=>n===20?12:1);
  const cast=(spell,tier=0,target="a")=>castSpell(b,hero,{kind:"cast",spell,tier,target},dice());
  const feature=id=>runFeature(hero,b,"arcane:"+id,dice());
  const step=q=>mistyStep(hero,b,{"1,0":5,"2,0":5},{kind:"step",tier:2,to:{q,r:0}});
  const turn=()=>{f.action=f.bonus=false;delete f.casts};
  return {hero,b,a,z,f,ally,cast,feature,step,turn};
}
for(const edition of ["2014","2024"]){
  const first=nextCast(edition,undefined,false,2);
  assert.equal(!!nextCast(edition,first,false,1),edition==="2014");
  assert.equal(!!nextCast(edition,first,true,0),edition==="2024");
  assert.equal(nextCast(edition,nextCast(edition,undefined,true,0),true,0),null);
  assert.equal(nextCast(edition,undefined,false,-1),null);
  const {cast,a}=example(edition);
  cast("Hunter's Mark",3);
  assert.equal(a.conditions[0].duration,4800);
  cast("Fire Bolt");
  assert.equal(a.currentHp,edition==="2014"?98:97);
}
for(const edition of ["2014","2024"])for(const spell of ["Hex","Hunter's Mark"]){
  const {cast,b,f,a,z,hero,feature,turn}=example(edition);
  cast(spell,2);
  const condition={...a.conditions[0]};
  assert.equal(condition.duration,spell==="Hex"&&edition==="2024"?2400:600);
  turn();
  a.currentHp=0;
  if(edition==="2014"||spell==="Hex")assert.throws(()=>feature("transfer:1"));
  b.effects={markRecast:1};
  z.position.q=-19;
  assert.throws(()=>feature("transfer:1"));
  z.position.q=-3;
  z.conditions.push({id:"invisibility",duration:5});
  assert.throws(()=>feature("transfer:1"));
  z.conditions=[];
  f.conditions.push({id:"silenced",duration:1});
  feature("transfer:1");
  assert.deepEqual(z.conditions,[condition]);
  assert.deepEqual(a.conditions,[]);
  assert.equal(f.bonus,true);
  assert.equal(f.casts,undefined);
  assert.deepEqual(hero.spells.slotsUsed,{2:1});
}
{
  const {b,cast,ally,hero,f,turn,step}=example();
  cast("Invisibility",3,"ally");
  turn();
  const projected=resolveCharacter(hero).hero;
  step(1);
  assert.ok(ally.conditions.some(s=>s.id==="invisibility"));
  assert.equal(f.focus.spellName,"invisibility");
  assert.deepEqual(hero.spells.slotsUsed,{2:1,3:1});
  projected.spells=hero.spells;
  assert.ok(!stepSources(projected,b).some(s=>s.tier===2));
}
{
  const {b,f,feature,hero,cast,step,a}=example();
  f.conditions=[{id:"silenced",duration:2}];
  assert.throws(()=>cast("Fire Bolt"));
  assert.throws(()=>step(1));
  feature("meta:4");
  assert.throws(()=>step(3));
  assert.deepEqual(hero.spells.slotsUsed,{});
  step(1);
  assert.equal(b.resources.features["arcane:spent"],1);
  assert.equal(b.effects["arcane:metamagic"],undefined);
  a.position.q=2;
  cast("Primal Savagery");
  assert.equal(a.currentHp,98);
}
for(const edition of ["2014","2024"]){
  const {b,a,cast,turn}=example(edition);
  b.monsters[0].template="zombie";
  cast("Blight",4);
  assert.equal(a.currentHp,edition==="2014"?100:96);
  turn();
  a.currentHp=100;
  const rolls=cast("Toll the Dead");
  assert.ok(rolls.some(e=>e.kind==="roll"&&e.sides===8));
  turn();
  assert.ok(cast("Toll the Dead").some(e=>e.kind==="roll"&&e.sides===12));
}
for(const edition of ["2014","2024"]){
  const {hero,b,cast,step}=example(edition);
  hero.inventory=[{name:"Plate",type:"armor",equipped:true,armorType:"heavy"}];
  assert.throws(()=>cast("Fire Bolt"),/training/);
  assert.throws(()=>step(1));
  assert.deepEqual(hero.spells.slotsUsed,{});
  hero.inventory=[{name:"Shield",type:"shield",category:"shield",equipped:true}];
  if(edition==="2014")assert.throws(()=>cast("Fire Bolt"),/training/);
  else cast("Fire Bolt");
}
// A Sorcerer with a Paladin dip lacks heavy armor training. Legacy
// Smite is a class feature, but both 2024 options require spellcasting.
for(const edition of ["2014","2024"]){
  const {b,hero,a}=example(edition);
  hero.classFeatures.classLevels={sorcerer:5,paladin:2};
  hero.inventory=[{name:"Plate",type:"armor",equipped:true,armorType:"heavy"}];
  weaponHit(hero,b,a)(createResolver(()=>1),[{name:"Sword",dice:"1d8",type:"slashing"}],{},true);
  assert.equal(!!b.smite,edition==="2014");
}
{
  const {b,hero,a,f}=example("2024");
  hero.classFeatures.classLevels={sorcerer:5,paladin:2};
  f.casts={bonusSpell:false,slotSpell:true};
  weaponHit(hero,b,a)(createResolver(()=>1),[{name:"Sword",dice:"1d8",type:"slashing"}],{},true);
  assert.deepEqual(b.smite.choices.map(c=>c.tier),[0]);
  for(const id of ["silenced","incapacitated","stunned"]){
    f.conditions=[{id,duration:1}];
    assert.throws(()=>finishHit(hero,b,0,createResolver(()=>1)),/unavailable/);
    assert.equal(a.currentHp,100);
    assert.equal(f.bonus,false);
  }
  f.conditions=[];
  finishHit(hero,b,0,createResolver(()=>1));
  assert.equal(a.currentHp,97);
  assert.equal(f.bonus,true);
  assert.equal(b.resources.freeSmite,true);
  assert.deepEqual(hero.spells.slotsUsed,{});
}
console.log("Inn casting rules, component checks, concentration, mark transfers and spell dice passed");
