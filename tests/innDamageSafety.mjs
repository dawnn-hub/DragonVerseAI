// Run with node --import tsx tests/innDamageSafety.mjs
import assert from "node:assert/strict";
import {resolveStrike,meleeProfile} from "../shared/rulesEngine/strike.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {getCharacterCombatStats} from "../shared/combatStats.ts";

const hero=(name,props={})=>({id:"ada",name:"Ada",class:"fighter",race:"human",level:5,
  str:18,dex:10,con:14,int:10,cha:10,wis:10,inventory:[{type:"weapon",name,equipped:true,...props}]});
const input=(q=1,enemy={})=>({
  battle:"battle",round:1,slot:0,edition:"2014",flanking:false,allies:[],hostiles:[],
  playerCombatPosition:{q:0,r:0},playerConditions:[],playerIsRaging:false,
  enemy:{id:"orc",name:"Orc",position:{q,r:0},ac:14,currentHp:100,temporaryHp:0,conditions:[],...enemy}
});
function strike(h,i,faces){
  const r=resolveStrike(h,i,sides=>{
    assert.ok(faces.length,"Unexpected extra die d"+sides);
    return faces.shift();
  },false);
  assert.deepEqual(faces,[]);
  return r;
}

for(const [weapon,slot] of [["Longsword",2],["Heavy Crossbow",1],["Blowgun",1]]){
  let rolls=0,applied=0;
  assert.throws(()=>resolveStrike(hero(weapon),{...input(),slot},()=>{rolls++;return 20},false,false,0,
    ()=>{applied++;return {hp:0,temporaryHp:0}}),/Action spent/);
  assert.deepEqual({rolls,applied},{rolls:0,applied:0});
}
assert.equal(strike(hero("Light Hammer"),input(4),[8,3]).hp,93);
assert.equal(strike(hero("Trident"),input(12),[10,8,5]).hp,91);
assert.throws(()=>strike(hero("Trident"),input(13),[]),/out of range/);
assert.equal(strike(hero("Dart"),input(4),[8,3]).hp,93);
assert.equal(getCharacterCombatStats(hero("Dart")).attackBonus,7);
assert.equal(meleeProfile(hero("Dart",{properties:"finesse, thrown"})).unarmed,true);
assert.equal(strike(hero("Blowgun"),input(5),[11]).spent,true);
assert.throws(()=>strike(hero("Blowgun"),input(21),[]),/out of range/);
assert.equal(strike(hero("Longsword",{properties:"ammunition",range:"10/30"}),input(6),[11,12,3]).hp,97);

// Mixed hit. Critical multiplies the weapon and fire dice. STR, +2 and
// the attuned weapon bonus apply once. Only the fire rider is resisted.
const blade=hero("Longsword",{damage:"1d8+STR+2 slashing + 1d6 fire",isMagic:true,
  requiresAttunement:true,attuned:true,modifiers:{damageBonus:1}});
assert.equal(getCharacterCombatStats(blade).damageBonus,5);
const critical=strike(blade,input(1,{resistances:["nonmagical","fire"],temporaryHp:3}),[20,4,5,2,5]);
assert.equal(critical.hp,84);
assert.equal(critical.temporaryHp,0);
blade.inventory[0].attuned=false;
assert.equal(getCharacterCombatStats(blade).damageBonus,4);
assert.equal(strike(blade,input(1,{resistances:["nonmagical"]}),[10,4,3]).hp,92);

const mark={id:"hex",name:"Hex",duration:2,source:"ada"};
assert.equal(strike(hero("Longsword"),input(1,{conditions:[mark,mark,{...mark,source:"ally"}]}),[9,3,4]).hp,89);
assert.equal(strike(hero("Longsword"),input(1,{conditions:[{...mark,duration:0}]}),[9,3]).hp,93);

const p={dice:"3",name:"Blade",type:"piercing"};
const mixed=[p,{...p,magic:true}];
const resolve=createResolver(()=>assert.fail("No random roll expected"));
assert.equal(resolve.damage(mixed,{resistances:["piercing"]}).total,3);
assert.equal(resolve.damage(mixed,{resistances:["piercing","nonmagical"]}).total,3);
assert.equal(resolve.damage(mixed,{resistances:["nonmagical"]}).total,4);
assert.equal(resolve.damage(mixed,{immunities:["nonmagical piercing"]}).total,3);
assert.equal(resolve.damage(mixed,{resistances:["nonmagical slashing","piercing"]}).total,3);
assert.throws(()=>resolve.damage([{...p,dice:"9999999999999999999999"}],{}),/Invalid damage/);
console.log("Inn damage passed: action rejection, ranges, finesse, typed riders, marks, critical dice, attunement and resistance rounding");

import {MONSTER_REGISTRY} from "../shared/innMonsters.ts";
import {monsterDamage,projectMonsterDefenses} from "../server/monsterDamage.ts";
function creature(template,edition="2014"){
  const m=MONSTER_REGISTRY[template];
  const def={id:"orc",template,name:m.name,ac:m.armorClass,maxHp:100,resistances:m.damageResistances,
    vulnerabilities:m.damageVulnerabilities,immunities:m.damageImmunities};
  const battle={rules:{edition},monsters:[def]};
  const state=input(1,def);
  state.edition=edition;
  const actor={...state.enemy};
  return {def,battle,state,actor,damage:monsterDamage(battle,actor)};
}
for(const template of ["fire_elemental","shadow"]){
  const base=structuredClone(MONSTER_REGISTRY[template]);
  const {def,damage}=creature(template);
  assert.equal(damage(resolve,mixed,{}).hp,96);
  assert.ok(def.resistances.includes("nonmagical"));
  const next=creature(template);
  projectMonsterDefenses(next.def,"2014");
  projectMonsterDefenses(next.def,"2014");
  assert.deepEqual(next.def,def);
  assert.equal(next.damage(resolve,[{...p,type:"cold",dice:"6",magic:true}],{}).hp,template==="shadow"?97:94);
  assert.equal(creature(template,"2024").damage(resolve,mixed,{}).hp,97);
  assert.deepEqual(MONSTER_REGISTRY[template],base);
}
for(const template of ["wraith","wight","shadow"]){
  const sword=(properties,condition=false,edition="2014")=>{
    const {damage,state,actor}=creature(template,edition);
    if(condition)actor.conditions.push({id:"stoneskin",name:"Stoneskin",source:"pc",duration:10});
    return resolveStrike(hero("Longsword",{properties}),state,s=>s===20?15:4,false,false,0,damage).hp;
  };
  assert.equal(sword(""),96);
  assert.equal(sword("Silvered"),template==="shadow"?96:92);
  assert.equal(sword("Silvered",true),96);
  assert.equal(sword("Silvered",false,"2024"),96);
  assert.equal(sword("Magical"),92);
}
console.log("Elemental and Shadow physical damage, silvered attacks, Stoneskin and snapshot upgrades passed");

import {advanceBattle} from "../server/battleEngine.ts";
import {strikeLeavingEnemy} from "../server/opportunity.ts";

function flameScene(name="Longsword",distance=1,edition="2014"){
  const pc=hero(name),{actor,def}=creature("fire_elemental",edition);
  actor.position={q:distance,r:0};
  const b={id:"contact",revision:0,round:1,phase:"player",levels:[5],position:{q:0,r:0},movement:0,slots:0,
    maxHp:50,rules:{edition,autoDodge:false,flanking:false},monsters:[def],partyResources:{},
    frame:{hp:50,temp:0,bonus:false,action:false,enemies:[actor],party:[],conditions:[]},
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player",name:"Ada",maxHp:50},
      {id:actor.id,type:"enemy",name:def.name,maxHp:100}]}};
  return {b,pc,actor};
}
const swing={kind:"strike",target:"orc"};
const inFlames=({b,pc},cmd=swing,d20=15)=>advanceBattle(b,{"0,0":5,"1,0":5,"2,0":5},pc,cmd,
  s=>s===20?d20:s===10?7:2).events;
{
  for(const [name,distance,d20,edition,loss] of [
    ["Longsword",1,15,"2014",7],["Longsword",1,20,"2014",7],["Longsword",1,1,"2014",0],
    ["Glaive",2,15,"2014",0],["Shortbow",1,15,"2014",0],["Longsword",1,15,"2024",0]]){
    const scene=flameScene(name,distance,edition);
    const events=inFlames(scene,swing,d20);
    assert.equal(scene.b.frame.hp,50-loss,name);
    assert.equal(events.filter(e=>e.kind==="roll"&&e.name?.includes("Fire Form")).length,loss?1:0);
  }
  const scene=flameScene();
  scene.actor.currentHp=1;
  scene.b.frame.temp=4;
  inFlames(scene);
  assert.equal(scene.b.phase,"won");
  assert.equal(scene.b.frame.hp,47);
  assert.equal(scene.b.frame.temp,0);
}
{
  const scene=flameScene();
  scene.pc.class="paladin";
  scene.pc.spells={slotsMax:{1:2},slotsUsed:{}};
  inFlames(scene);
  assert.ok(scene.b.smite);
  assert.throws(()=>inFlames(scene,{kind:"leave"}),/Resolve Divine Smite/);
  assert.ok(scene.b.smite);
  assert.equal(scene.b.frame.hp,50);
  const again=structuredClone(scene);
  for(const [copy,tier] of [[scene,1],[again,null]]){
    inFlames(copy,{kind:"smite",tier});
    assert.equal(copy.b.frame.hp,43);
    assert.throws(()=>inFlames(copy,{kind:"smite",tier}));
    assert.equal(copy.b.frame.hp,43);
  }
}
{
  const scene=flameScene();
  scene.pc.class="wizard";
  scene.pc.int=18;
  scene.pc.inventory=[];
  scene.pc.spells={cantripsKnown:["Shocking Grasp"],slotsUsed:{}};
  inFlames(scene,{kind:"cast",spell:"Shocking Grasp",tier:0,target:"orc"});
  assert.equal(scene.b.frame.hp,43);
  assert.ok(scene.actor.conditions.some(c=>c.id==="no_reactions"));
  const fragile=flameScene();
  fragile.b.frame.hp=5;
  fragile.pc=structuredClone(scene.pc);
  inFlames(fragile,{kind:"cast",spell:"Shocking Grasp",tier:0,target:"orc"});
  assert.equal(fragile.b.frame.hp,0);
  const reaction=flameScene();
  reaction.b.opportunity={weapon:"Longsword",mover:"orc",path:[],target:"player"};
  const die=s=>s===20?15:s===10?7:2;
  strikeLeavingEnemy(reaction.b,reaction.pc,reaction.actor,createResolver(die),die);
  assert.ok(reaction.b.reacted);
  assert.equal(reaction.b.frame.hp,43);
}
console.log("Fire Form melee contact, killing blows, resumed smites, spells, attack reach and reactions passed");
