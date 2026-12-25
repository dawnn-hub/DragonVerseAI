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

import {heroActor,monsterAttack} from "../server/actorTurns.ts";
import {burnStart,ignite,pruneBurning} from "../server/fireForm.ts";
import {mountActor,mountId} from "../server/mounted.ts";
import {innParty} from "../shared/innParty.ts";

const touch=MONSTER_REGISTRY.fire_elemental.attacks[0];
const burns=events=>events.filter(e=>e.kind==="roll"&&e.name==="Burning");
for(const choice of ["shield","dodge","pass"]){
  // The elemental is already sharing the hex, so this isolates Touch.
  const scene=flameScene("Longsword",0);
  scene.pc.class="rogue";
  scene.pc.spells={prepared:["Shield"],slotsMax:{1:1},slotsUsed:{}};
  scene.actor.conditions=[{id:"slow",source:"ada",duration:3,name:"Slow"}];
  inFlames(scene,{kind:"end"});
  inFlames(scene,{kind:"advance"},6);
  assert.ok(scene.b.pending?.dodge&&scene.b.pending.shield);
  assert.equal(scene.b.burning,undefined);
  const copy=JSON.parse(JSON.stringify(scene));
  const result=inFlames(scene,{kind:"react",choice});
  assert.deepEqual(inFlames(copy,{kind:"react",choice}),result);
  assert.equal(scene.b.frame.hp,choice==="shield"?50:choice==="dodge"?40:36);
  assert.equal(burns(result).length,choice==="shield"?0:1);
  assert.deepEqual(scene.b.burning,choice==="shield"?undefined:["player"]);
}
{
  const scene=flameScene();
  inFlames(scene,{kind:"end"});
  const events=inFlames(scene,{kind:"advance"});
  assert.equal(scene.b.frame.hp,22);
  assert.equal(events.filter(e=>e.name==="Fire Form · entry").length,1);
  assert.deepEqual(scene.actor.position,scene.b.position);
  assert.equal(burns(events).length,1);
  assert.equal(events.filter(e=>e.message?.includes("ignites")).length,1);
  assert.deepEqual(scene.b.burning,["player"]);
  inFlames(scene,{kind:"end"});
  const next=inFlames(scene,{kind:"advance"},1);
  assert.equal(burns(next).length,1);
  assert.ok(!next.some(e=>e.name==="Fire Form · entry"));
  assert.equal(scene.b.frame.hp,15);
}
for(const edition of ["2014","2024"]){
  const {b,pc,actor}=flameScene("Longsword",1,edition);
  const r=createResolver(n=>n===20?14:2,b.rules);
  monsterAttack(b,pc,actor,heroActor(b),touch,r,true);
  assert.equal(b.frame.hp,43);
  assert.deepEqual(b.burning,edition==="2014"?["player"]:undefined);
  b.frame.temp=4;
  b.frame.focus={spellName:"Bless",spellLevel:1,roundsCast:0};
  burnStart(b,pc,"player",createResolver(n=>n===10?7:1,b.rules));
  assert.equal(b.frame.hp,edition==="2014"?40:43);
  assert.equal(!!b.frame.focus,edition==="2024");
}
for(const redirect of [false,true]){
  const scene=flameScene();
  const {b,pc,actor}=scene;
  if(redirect)pc.classFeatures={feats:["Mounted Combatant"]};
  b.mount={id:"horse",name:"Riding Horse",hp:13,maxHp:13,speed:60,large:true,
    position:{...b.position},riding:true,personal:0,movement:0};
  monsterAttack(b,pc,actor,mountActor(b),touch,createResolver(n=>n===20?14:1,b.rules));
  assert.deepEqual(b.burning,[redirect?"player":mountId]);
  actor.conditions=[{id:"stunned",duration:2,name:"Stunned",source:"ada"}];
  inFlames(scene,{kind:"end"});
  const events=inFlames(scene,{kind:"advance"});
  assert.equal(burns(events).length,1);
  assert.equal(b.frame.hp,redirect?38:50);
  assert.equal(b.mount.hp,redirect?13:1);
  if(!redirect){
    assert.equal(b.resources.features["mount:damage:horse"],12);
    burnStart(b,pc,mountId,createResolver(()=>1,b.rules));
    pruneBurning(b);
    assert.equal(b.burning,undefined);
    assert.equal(b.resources.features["mount:fallen:horse"],1);
  }
}
for(const spirit of [false,true]){
  const scene=flameScene();
  const {b,pc,actor}=scene;
  const npc=innParty(5).find(n=>n.class==="Fighter");
  const id=spirit?"summon-1-0":"companion-"+npc.id;
  const ally={id,currentHp:10,temporaryHp:1,position:{q:2,r:0},conditions:[]};
  b.frame.party.push(ally);
  b.initiative.combatants.splice(1,0,{id,name:"Ally",type:"companion",isActive:true,maxHp:30});
  if(spirit){
    b.summons={ids:[id],rounds:10,beast:"dire_wolf",order:"defend"};
    b.frame.focus={spellName:"Conjure Animals",spellLevel:3,roundsCast:0};
  }else b.partyResources[id]={wind:false,used:{}};
  monsterAttack(b,pc,actor,ally,touch,createResolver(n=>n===20?14:1,b.rules));
  assert.deepEqual(b.burning,[id]);
  assert.equal(ally.currentHp,6);
  assert.equal(burns(inFlames(scene,{kind:"end"})).length,0);
  assert.equal(burns(inFlames(scene,{kind:"advance"})).length,1);
  assert.equal(ally.currentHp,0);
  pruneBurning(b);
  if(spirit){
    assert.equal(b.burning,undefined);
    assert.equal(b.summons,undefined);
    assert.equal(b.deathSaves?.[id],undefined);
  }else{
    assert.equal(b.deathSaves[id].successes,1);
    const r=createResolver(()=>1,b.rules);
    ignite(b,id,r);
    burnStart(b,pc,id,r);
    assert.equal(b.deathSaves[id].failures,1);
    b.deathSaves[id].dead=true;
    pruneBurning(b);
    assert.equal(b.burning,undefined);
  }
}
console.log("Touch ignition, interrupted/replayed defenses, persistent burning, mounts, allies and summons passed");

import {profile} from "../server/actorTurns.ts";
import {primalCleanup} from "../server/primalFeatures.ts";
function drainScene(template="wight",edition="2014"){
  const scene=flameScene("Longsword",1,edition);
  const m=MONSTER_REGISTRY[template];
  Object.assign(scene.b.monsters[0],{template,name:m.name});
  scene.b.initiative.combatants[1].name=m.name;
  scene.drain=(save=1,target=heroActor(scene.b),attack=14,damage=2)=>{
    let attacked=false;
    const r=createResolver(n=>{
      if(n!==20)return damage;
      if(attacked)return save;
      attacked=true;
      return attack;
    },scene.b.rules);
    monsterAttack(scene.b,scene.pc,scene.actor,target,m.attacks.find(w=>w.name==="Life Drain"),r,true);
    return r.events;
  };
  return scene;
}
for(const [template,dc,damage] of [["wight",13,4],["wraith",14,11]]){
  const scene=drainScene(template);
  const {b,drain}=scene;
  const saved=drain(20);
  assert.ok(saved.some(e=>e.kind==="save"&&e.message.includes("DC "+dc)&&e.message.includes("saved")));
  assert.equal(b.frame.hp,50-damage);
  assert.equal(b.drain,undefined);
  b.frame.hp=50;
  b.frame.temp=20;
  drain();
  assert.equal(b.maxHp,50-damage);
  assert.equal(b.frame.hp,50-damage);
  assert.equal(b.frame.temp,20-damage);
  drain();
  assert.deepEqual(b.drain,{player:2*damage});
  assert.equal(b.maxHp,50-2*damage);
  const preview=drainScene(template,"2024");
  assert.ok(!preview.drain().some(e=>e.kind==="save"));
  assert.equal(preview.b.drain,undefined);
}
{
  const {b,drain}=drainScene();
  assert.ok(!drain(1,undefined,1).some(e=>e.kind==="save"));
  assert.equal(b.drain,undefined);
  drain(1,undefined,20);
  assert.equal(b.maxHp,44);
  assert.equal(b.frame.hp,44);
}
{
  const {b,pc,drain}=drainScene("wraith");
  pc.race="aasimar";
  drain();
  assert.equal(b.drain.player,5); // 11 necrotic, rounded down once
  assert.equal(b.maxHp,45);
  assert.equal(b.frame.hp,45);
}
for(const choice of ["shield","pass","dodge"]){
  const scene=drainScene();
  const {b,pc}=scene;
  pc.class="rogue";
  pc.spells={prepared:["Shield"],slotsMax:{1:1},slotsUsed:{}};
  inFlames(scene,{kind:"end"});
  inFlames(scene,{kind:"advance"},7);
  assert.equal(b.pending.attack,"Life Drain");
  assert.deepEqual(b.sequence.weapons,["Longsword"]);
  assert.equal(b.drain,undefined);
  const copy=JSON.parse(JSON.stringify({b,pc}));
  const command={kind:"react",choice};
  const log=inFlames(scene,command,1);
  assert.deepEqual(inFlames(copy,command,1),log);
  assert.equal(log.filter(e=>e.kind==="save"&&e.message.includes("Life Drain")).length,choice==="shield"?0:1);
  assert.equal(b.frame.hp,choice==="shield"?50:choice==="pass"?46:48);
  assert.equal(b.maxHp,b.frame.hp);
  assert.equal(b.pending,undefined);
  assert.equal(b.sequence,undefined);
}
{
  const scene=drainScene("wraith");
  scene.actor.position.q=2;
  inFlames(scene,{kind:"end"});
  const events=inFlames(scene,{kind:"advance"});
  assert.equal(scene.actor.position.q,1);
  assert.ok(events.some(e=>e.name==="Life Drain"));
}
for(const temporary of [false,true]){
  const {b,drain}=drainScene();
  b.maxHp=b.frame.hp=4;
  b.frame.temp=temporary?5:0;
  b.frame.conditions.push({id:"death_ward",name:"Death Ward",source:"ada",duration:10,spellLevel:4});
  drain();
  assert.equal(b.frame.conditions.some(c=>c.id==="death_ward"),false);
  // With no buffer the damage consumes the ward first. With temporary HP
  // it remains available for the otherwise lethal maximum reduction.
  assert.equal(b.maxHp,temporary?4:0);
  assert.equal(b.frame.hp,temporary?4:0);
  assert.equal(!!b.deathSaves?.player.dead,!temporary);
}
{
  const {b,drain}=drainScene();
  b.maxHp=6;b.frame.hp=1;
  drain();
  assert.equal(b.maxHp,2);
  assert.equal(b.frame.hp,0);
  assert.equal(b.deathSaves.player.dead,false); // 3 excess, below the original 6
}
for(const hp of [11,2]){
  const {b,pc,drain}=drainScene();
  pc.class="druid";
  b.wild={form:"wolf",hp:50,maxHp:50,saves:{con:1},speed:30};
  b.frame.hp=hp;b.maxHp=11;
  drain();
  assert.equal(b.drain.player,4);
  assert.equal(b.maxHp,hp===11?7:46);
  primalCleanup(b,[]);
  assert.equal(b.maxHp,46);
  assert.equal(b.frame.hp,46);
}
{
  const {b,pc,drain}=drainScene("wraith");
  pc.class="druid";
  b.wild={form:"wolf",hp:50,maxHp:50,saves:{con:1},speed:30};
  b.frame.hp=b.maxHp=11;
  b.frame.temp=2;
  drain();
  assert.equal(b.deathSaves.player.dead,true);
  primalCleanup(b,[]);
  assert.equal(b.frame.hp,0);
  assert.equal(b.maxHp,39);
}
for(const spirit of [true,false]){
  const {b,drain}=drainScene();
  const npc=innParty(5).find(n=>n.class==="Fighter");
  const id=spirit?"summon-0-0":"companion-"+npc.id;
  const ally={id,position:{q:2,r:0},conditions:[],currentHp:15,temporaryHp:0};
  if(spirit)b.summons={ids:[id],beast:"dire_wolf",rounds:8};
  b.frame.party.push(ally);
  const maxHp=profile(b,ally).maxHp;
  b.initiative.combatants.push({id,name:"Ally",type:"companion",maxHp});
  drain(1,ally);
  assert.equal(ally.currentHp,11);
  assert.equal(b.drain[id],4);
  assert.equal(profile(b,ally).maxHp,maxHp-4);
  assert.equal(b.initiative.combatants.at(-1).maxHp,maxHp-4);
}
console.log("Wight and Wraith Life Drain, defenses, saves, caps, Wild Shape, recruits and spirits passed");
