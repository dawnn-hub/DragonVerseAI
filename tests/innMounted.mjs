import assert from "node:assert/strict";
import {advanceBattle} from "../server/battleEngine.ts";
import {mountedCheck,mountedOptions,mountedStart} from "../server/mounted.ts";
import {friendlyArea} from "../server/areaDamage.ts";
import {getSpellEffect} from "../shared/spellcasting.ts";
import {recoverAbilities} from "../shared/rulesEngine/abilities.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {command,currentSpeed} from "../shared/rulesEngine/battle.ts";

const at=q=>({q,r:0});
const terrain=Object.fromEntries(Array.from({length:29},(_,i)=>[i+",0",5]));
const mount={kind:"mount",id:"horse"};
const order=action=>({kind:"mountAction",action});
function setup(){
  const pc={id:"pc",name:"Ada",class:"fighter",race:"human",str:16,con:14,dex:12,level:5,
    inventory:[{id:"horse",name:"Riding Horse",quantity:1},{id:"pony",name:"Pony",quantity:1},
      {id:"no",name:"Warhorse",quantity:0},{id:"bag",name:"Riding Horse Saddle",quantity:1}]};
  const b={id:"battle",phase:"player",revision:0,round:1,position:at(0),speed:30,slots:0,movement:0,levels:[5],
    rules:{edition:"2014",flanking:false},maxHp:50,partyResources:{},
    monsters:[{id:"e",name:"Goblin",template:"goblin",ac:12,maxHp:60,resistances:[],immunities:[],vulnerabilities:[]}],
    frame:{hp:50,temp:0,action:false,bonus:false,conditions:[],party:[],
      enemies:[{id:"e",position:at(27),conditions:[],currentHp:60,temporaryHp:0}]},
    initiative:{currentIndex:0,combatants:[{id:"player",name:"Ada",type:"player",isActive:true},{id:"e",name:"Goblin",type:"enemy",isActive:true}]}};
  const run=(c,n=1)=>advanceBattle(b,terrain,pc,command.parse(c),s=>Math.min(s,n));
  return {pc,b,run};
}
{
  const {pc,b,run}=setup();
  assert.deepEqual(mountedOptions(pc,b).map(m=>m.id),["horse"]);
  for(const id of ["bag","no","pony","bad"])assert.throws(()=>run({...mount,id}));
  pc.race="gnome";
  assert.equal(mountedOptions(pc,b).length,2);
  b.rules.edition="2024";assert.throws(()=>run(mount));b.rules.edition="2014";
  b.movement=16;assert.throws(()=>run(mount),/Insufficient/);
  b.movement=15;run(mount);
  assert.equal(currentSpeed(b),60);
  assert.equal(b.mount.personal,30);
  assert.throws(()=>run({kind:"dismount"}),/once/);
  assert.throws(()=>run({kind:"dash"}));
  run(order("dash"));
  assert.equal(b.frame.action,false);
  assert.throws(()=>run(order("disengage")));
  run({kind:"move",to:at(24)});
  assert.equal(b.movement,60);
  assert.deepEqual(b.mount.position,at(24));
  assert.throws(()=>run({kind:"move",to:at(25)}));
  b.movement=0;mountedStart(b);
  run({kind:"dismount"});
  assert.equal(b.movement,15);
  assert.equal(currentSpeed(b),30);
  run({kind:"move",to:at(22)});
  mountedStart(b);b.movement=0;
  assert.throws(()=>run(mount),/within/);
}
{
  const {pc,b,run}=setup();
  b.frame.enemies[0].position=at(2);
  pc.inventory.push({name:"Lance",type:"weapon",damage:"1d12 piercing",equipped:true,slot:"mainHand"},
    {name:"Shield",type:"shield",equipped:true,slot:"offHand"});
  pc.classFeatures={feats:["Mounted Combatant"]};
  const attack={kind:"strike",target:"e"};
  assert.throws(()=>run(attack),/other hand/);
  run(mount);
  const hit=run(attack,12);
  assert.equal(hit.strike.hit,true);
  assert.equal(hit.events.find(e=>e.kind==="roll"&&e.sides===20).faces.length,2);
}
{
  const {b,run}=setup();
  b.position=at(1);b.frame.enemies[0].position=at(0);
  run(mount);run(order("disengage"));
  run({kind:"move",to:at(4)});assert.equal(b.spentReactions?.length??0,0);
}
{
  const {pc,b,run}=setup();
  run(mount);run(order("dodge"));
  const blast=()=>{const r=createResolver(()=>1);
    friendlyArea(b,pc,r,getSpellEffect("Fireball"),8,15,"fireball",at(1),()=>true);
    mountedCheck(b,pc,r);
    return r.events};
  const events=blast();
  assert.equal(b.mount.hp,5);
  assert.ok(events.some(e=>e.kind==="roll"&&e.faces.length===2));
  assert.equal(mountedOptions(pc,{...b,resources:recoverAbilities(b.resources,false,"2014")})[0].hp,5);
  assert.equal(mountedOptions(pc,{...b,resources:recoverAbilities(b.resources,true,"2014")})[0].hp,13);
  blast();
  assert.equal(b.mount.riding,false);
  assert.equal(b.reacted,true);
  assert.equal(mountedOptions(pc,b).length,0);
}
for(const face of [1,20]){
  const {pc,b,run}=setup();
  run(mount);
  b.frame.conditions.push({id:"prone",name:"Prone",duration:-1,source:"attack"});
  mountedCheck(b,pc,createResolver(()=>face));
  assert.equal(b.mount.riding,face===20);
  assert.equal(b.frame.conditions.length,face===20?0:1);
}
console.log("2014 mounts, personal movement, lance, controlled actions, falling and area saves passed");

import {castZone,zoneStart,zoneEnd,zoneEnter,validateZoneTarget} from "../server/spellZones.ts";
import {stopFocus} from "../server/battleSpells.ts";
import {igniteWeb} from "../server/zoneRestraints.ts";
function hazard(name,center,die=()=>1){
  const {pc,b,run}=setup();
  run(mount);
  const r=createResolver(die);
  b.frame.focus={spellName:name,spellLevel:2,roundsCast:0};
  castZone(b,pc,r,name,2,13,at(center),10);
  return {pc,b,run,r};
}
{
  const {b,pc,run}=hazard("spike growth",5);
  // With 8 damage per step a 13 HP mount falls on the second hex.
  run({kind:"move",to:at(4)},20);
  assert.equal(b.mount.hp,0);
  assert.equal(b.position.q,2);
  assert.equal(b.mount.riding,false);
  assert.equal(b.reacted,true);
  assert.deepEqual(mountedOptions(pc,b),[]);
}
{
  const {b,pc,r}=hazard("cloud of daggers",1);
  b.position=at(1); b.mount.position=at(1);
  zoneEnter(b,pc,r,"player",at(0));
  assert.equal(b.mount.hp,9);
  zoneEnter(b,pc,r,"player",at(0));
  assert.equal(b.mount.hp,9);
}
{
  const {b,pc,r,run}=hazard("moonbeam",0);
  assert.equal(b.mount.hp,13);
  mountedStart(b);run({kind:"dismount"});b.position=at(6);
  b.round++;
  zoneStart(b,pc,r,"player");zoneStart(b,pc,r,"player");
  assert.equal(b.mount.hp,11);
  assert.equal(b.frame.hp,50);
  assert.throws(()=>validateZoneTarget(b,"flaming sphere",at(0)),/unoccupied/);
}
{
  const {b,pc,r,run}=hazard("flaming sphere",1);
  run(order("dodge"));
  zoneEnd(b,pc,r,"player");zoneEnd(b,pc,r,"player");
  assert.equal(b.mount.hp,11);
  assert.ok(r.events.some(e=>e.kind==="roll"&&e.sides===20&&e.faces.length===2));
}
{
  const {b,pc,r}=hazard("spirit guardians",0);
  b.round++;
  zoneStart(b,pc,r,"player");
  assert.equal(b.mount.hp,13);
}
{
  const {b,pc,r,run}=hazard("web",3);
  run({kind:"move",to:at(4)},1);
  assert.equal(b.position.q,1);
  assert.equal(b.spellZone.boundMount,true);
  assert.throws(()=>run(order("dash")),/restrained/);
  igniteWeb(b,p=>p.q===1,r);
  b.initiative.currentIndex=1;
  b.round++;
  b.initiative.currentIndex=0;
  zoneStart(b,pc,r,"player");
  assert.equal(b.spellZone?.boundMount,undefined);
}
{
  const faces=[1,20];
  const {b,pc,run}=hazard("entangle",0,()=>faces.shift());
  assert.ok(b.spellZone.boundMount);
  assert.equal(b.frame.conditions.length,0);
  assert.throws(()=>run({kind:"move",to:at(1)}),/restrained/);
  stopFocus(b,pc.id);
  run({kind:"move",to:at(1)});
  assert.equal(b.mount.position.q,1);
}
console.log("Mount exposure, movement interruption, zone restraints and per-turn saves passed");
{
  // The mount is trapped but its rider can still spend personal movement
  // to get off, leave the hazard, and preserve the rider's action.
  const {pc,b,run}=hazard("entangle",0,(()=>{const faces=[1,20];return ()=>faces.shift()})());
  assert.equal(currentSpeed(b),0);
  mountedStart(b);
  run({kind:"dismount"});
  assert.equal(currentSpeed(b),30);
  assert.equal(b.movement,15);
  assert.equal(b.frame.action,false);
  run({kind:"move",to:at(1)});
  assert.equal(b.mount.position.q,0);
  mountedStart(b);b.movement=0;
  assert.throws(()=>run(mount),/within/);
  stopFocus(b,pc.id);
  run(mount);
  assert.equal(currentSpeed(b),60);
}
{
  const {b,pc,r}=hazard("web",0);
  igniteWeb(b,()=>true,r);
  // Fire ignited later in the round persists through the next rider turn.
  b.spellZone.burning["0,0"].index=1;
  b.round++;
  zoneStart(b,pc,r,"player");
  assert.equal(b.mount.hp,11);
}
{
  const {pc,b,run,r}=hazard("hunger of hadar",0,s=>s===20?20:1);
  mountedStart(b);run({kind:"dismount"});b.position=at(8);
  b.round++;
  zoneStart(b,pc,r,"player");
  assert.equal(b.mount.hp,11);
  zoneEnd(b,pc,r,"player");
  assert.equal(b.mount.hp,11);
}
console.log("Immobilized mounts, dismount, remount and ongoing fire/cold saves passed");
{
  const {pc,b,run}=setup();
  pc.class="monk";
  run(mount);
  run(order("dash"));
  assert.equal(b.movement,-60);
  for(const name of ["Step of the Wind","Step of the Wind (Disengage)"]){
    assert.throws(()=>run({kind:"ability",name}),/mount/i);
    assert.equal(b.movement,-60);
    assert.equal(b.frame.bonus,false);
    assert.equal(b.resources?.ki??0,0);
  }
  run({kind:"ability",name:"Patient Defense"});
  assert.equal(b.frame.dodge,true);
  assert.equal(b.resources.ki,1);
  assert.equal(b.mount.action,"dash");
}
console.log("Rider ki cannot pay for an extra mount action");

import {mountedSave,mountedArea,mountedEnd,mountedHit} from "../server/mounted.ts";
import {calculateAC} from "../shared/combatStats.ts";

const redirect=enabled=>({kind:"mountGuard",enabled});
function ridden(template="goblin",feat=false){
  const state=setup(),{b,pc,run}=state;
  b.position=at(1);
  b.monsters[0].template=template;
  b.frame.enemies[0].position=at(0);
  if(feat)pc.classFeatures={feats:["Mounted Combatant"]};
  run(mount);
  return state;
}
for(const feat of [false,true]){
  const {b,run}=ridden("goblin",feat);
  if(!feat)assert.throws(()=>run(redirect(true)),/Mounted Combatant/);
  run({kind:"end"});
  const {events}=run({kind:"advance"},10);
  assert.equal(b.mount.hp,feat?13:5);
  assert.equal(b.frame.hp,feat?42:50);
  assert.equal(b.reacted,false);
  assert.equal(events.some(e=>e.message?.includes("redirected")),feat);
  assert.equal(b.frame.party.length,0);
  if(!feat)assert.equal(b.resources.features["mount:damage:horse"],8);
}
{
  const {b,run}=ridden("goblin",true);
  run(redirect(false));
  run(order("dodge"));
  const {events}=run({kind:"move",to:at(3)},10);
  assert.equal(b.mount.hp,5);
  assert.equal(b.frame.hp,50);
  assert.deepEqual(b.spentReactions,["e"]);
  assert.equal(events.find(e=>e.kind==="roll"&&e.sides===20).faces.length,2);
  assert.equal(b.mount.action,"dodge");
  assert.equal(b.frame.action,false);
  assert.equal(b.reacted,undefined);
}
{
  const {b,run}=ridden("goblin");
  b.frame.conditions.push({id:"invisibility",name:"Invisible",source:"spell",duration:3});
  run({kind:"move",to:at(4)},20);
  assert.equal(b.mount.hp,0);
  assert.equal(b.mount.riding,false);
  assert.equal(b.reacted,true);
  assert.equal(b.position.q,1);
  assert.equal(b.movement,15);
  assert.equal(b.frame.hp,50);
  assert.equal(b.resources.features["mount:fallen:horse"],1);
}
{
  const {b,pc,run}=setup();
  pc.inventory.push({id:"plate",type:"armor",name:"Plate Barding",equipped:true,mountId:"horse",baseAC:18});
  assert.equal(calculateAC(pc),11);
  run(mount);
  assert.equal(b.mount.ac,18);
  assert.equal(b.mount.untrainedBarding,true);
  const r=createResolver(()=>6);
  mountedSave(b,pc,r,"dex",10,0);
  assert.equal(r.events.find(e=>e.kind==="roll").faces.length,2);
  b.frame.enemies[0].position=at(1);
  run({kind:"end"});run({kind:"advance"},12);
  assert.equal(b.mount.hp,13);
  pc.race="gnome";pc.inventory.push({id:"hound",name:"Mastiff"});
  pc.inventory.at(-2).mountId="hound";
  assert.equal(mountedOptions(pc,b).find(m=>m.id==="hound").speed,30);
  assert.equal(mountedOptions(pc,b).find(m=>m.id==="horse").ac,10);
}
console.log("Mount attacks, visible triggers, interrupted travel, rider redirection and barding passed");
for(const template of ["wolf","ghoul"]){
  const {b,pc,run}=ridden(template);
  run({kind:"end"});
  const faces=[10,1,1,1];
  advanceBattle(b,terrain,pc,{kind:"advance"},()=>faces.shift()??1);
  assert.equal(b.mount.hp,9);
  assert.equal(b.frame.hp,50);
  if(template==="wolf"){
    assert.equal(b.mount.riding,false);
    assert.equal(b.frame.conditions.some(c=>c.id==="prone"),false);
    assert.equal(b.mount.movement,30);
    run(mount);
    assert.equal(b.movement,30);
  }else{
    assert.equal(b.mount.paralysis,10);
    assert.equal(currentSpeed(b),0);
    assert.throws(()=>run(order("dash")),/paralyzed/);
    run({kind:"end"},20);
    assert.equal(b.mount.paralysis,undefined);
  }
}
{
  // A downed mount cannot absorb the remaining attacks in Multiattack.
  const {b,run}=ridden("bandit_captain");
  run({kind:"end"});
  run({kind:"advance"},10);
  assert.equal(b.mount.hp,0);
  assert.equal(b.mount.riding,false);
  assert.equal(b.frame.hp,43);
  assert.equal(b.sequence,undefined);
}
console.log("Wolf knockdown, ghoul paralysis, and Multiattack after losing a mount passed");
import {INN_BOSSES} from "../shared/innBosses.ts";
for(const [strength,dexterity] of [[20,1],[1,1],[1,20]]){
  const {b,pc,run}=setup();
  const template="storm-myrmidon",def=INN_BOSSES[template];
  b.position=at(1);
  b.frame.enemies[0].position=at(0);
  b.frame.enemies[0].currentHp=def.maxHp;
  b.monsters=[{id:"e",template,...def}];
  pc.classFeatures={feats:["Mounted Combatant"]};
  run(mount);
  const faces=[strength,dexterity];
  const events=advanceBattle(b,terrain,pc,{kind:"end"},()=>faces.shift()??1).events;
  assert.equal(b.boss.lastAction,"Gust of Wind");
  assert.equal(b.mount.position.q,strength===20?1:3);
  assert.equal(b.mount.riding,strength===20||dexterity===20);
  assert.equal(b.position.q,dexterity===20?3:1);
  assert.equal(b.frame.conditions.some(c=>c.id==="prone"),!b.mount.riding);
  assert.equal(events.filter(e=>e.name?.includes("Stay mounted")).length,strength===20?0:1);
  assert.equal(b.spentReactions?.length??0,0);
  assert.equal(b.mount.movement,0);
}
console.log("Forced mount movement, single rider save and prone fall without opportunity attacks passed");
import {setup as setupSchema} from "../shared/rulesEngine/battle.ts";
{
  const {b,pc,run}=ridden("goblin",true);
  pc.class="wizard";
  pc.spells={prepared:["Shield"],slotsMax:{1:1},slotsUsed:{}};
  run({kind:"move",to:at(4)},10);
  assert.equal(b.phase,"reaction");
  assert.equal(b.pending.shield,1);
  assert.equal(b.position.q,1);
  const loaded=JSON.parse(JSON.stringify(b));
  const choice={kind:"react",choice:"shield"};
  advanceBattle(loaded,terrain,pc,choice,()=>assert.fail("Spent opportunity must not be rolled twice"));
  assert.equal(loaded.mount.hp,13);
  assert.equal(loaded.frame.hp,50);
  assert.equal(loaded.mount.position.q,4);
  assert.equal(loaded.mount.guard,true);
  assert.equal(pc.spells.slotsUsed[1],1);
  assert.throws(()=>advanceBattle(loaded,terrain,pc,choice,()=>1));
}
{
  const {b,pc,run}=setup(),id="a".repeat(80);
  pc.inventory[0].id=id;
  run({kind:"mount",id});
  b.frame.enemies[0].position=at(1);
  run({kind:"end"});run({kind:"advance"},10);
  const resources=setupSchema.shape.resources.parse(JSON.parse(JSON.stringify(b.resources)));
  assert.equal(mountedOptions(pc,{...b,resources})[0].hp,5);
  assert.throws(()=>setupSchema.shape.resources.parse({...resources,features:{[id+"x"]:1}}));
}
console.log("Redirected Shield pause/resume and full-length mount injury persistence passed");
{
  // Mounted Combatant stops protecting the mount upon dismounting. A
  // rider leaving melee provokes alone, while the parked mount remains
  // a target for the goblin's own turn after a reload.
  const {pc,b,run}=ridden("goblin",true);
  mountedStart(b);
  run({kind:"dismount"});
  run({kind:"move",to:at(4)},10);
  assert.deepEqual(b.spentReactions,["e"]);
  assert.equal(b.frame.hp,42);
  assert.equal(b.mount.hp,13);
  assert.deepEqual(b.mount.position,at(1));
  run({kind:"end"});
  const loaded=JSON.parse(JSON.stringify(b));
  const {events}=advanceBattle(loaded,terrain,pc,{kind:"advance"},s=>Math.min(10,s));
  assert.equal(loaded.mount.hp,5);
  assert.equal(loaded.frame.hp,42);
  assert.equal(loaded.resources.features["mount:damage:horse"],8);
  assert.equal(events.some(e=>e.message?.includes("redirected")),false);
}
{
  const {pc,b,run}=setup();
  pc.race="gnome";
  pc.inventory.push({id:"donkey",name:"Donkey or Mule"});
  run({kind:"mount",id:"donkey"});
  for(const [stat,knockdown,count] of [["dex",true,2],["str",true,2],["con",true,1],["dex",false,1]]){
    const r=createResolver(()=>10);
    mountedSave(b,pc,r,stat,12,0,knockdown);
    assert.equal(r.events.find(e=>e.kind==="roll").faces.length,count);
  }
}
console.log("Dismounted movement and targeting, and Mule Sure-Footed saves passed");
// Losing Dodge is permanent for that action, even if the rider releases
// concentration or the mount shakes off paralysis before the next attack.
function mountDexDice(b,pc){
  const r=createResolver(()=>10);
  mountedSave(b,pc,r,"dex",10,0);
  return r.events.find(e=>e.kind==="roll").faces.length;
}
for(const dodgeFirst of [true,false]){
  const {pc,b,run}=setup();
  Object.assign(pc,{class:"druid",wis:16,spells:{prepared:["Entangle"],slotsMax:{1:4},slotsUsed:{}}});
  run(mount);
  if(dodgeFirst){
    run(order("dodge"));
    assert.equal(mountDexDice(b,pc),2);
  }
  run({kind:"cast",spell:"Entangle",tier:1,target:"ground",center:at(1)});
  assert.equal(b.spellZone.boundMount,true);
  if(!dodgeFirst)run(order("dodge"));
  const loaded=JSON.parse(JSON.stringify(b));
  advanceBattle(loaded,terrain,pc,{kind:"dropFocus"},()=>1);
  assert.equal(currentSpeed(loaded),60);
  assert.equal(mountDexDice(loaded,pc),1);
  assert.equal(loaded.mount.action,"dodge");
  assert.throws(()=>advanceBattle(loaded,terrain,pc,order("dash"),()=>1),/Mount action unavailable/);
  mountedStart(loaded);
  advanceBattle(loaded,terrain,pc,order("dodge"),()=>1);
  assert.equal(mountDexDice(loaded,pc),2);
}
{
  const {b,run}=hazard("web",3);
  run(order("dodge"));
  const entry=run({kind:"move",to:at(4)},1);
  assert.deepEqual(b.position,at(1));
  assert.equal(b.spellZone.boundMount,true);
  assert.equal(entry.events.filter(e=>e.message==="Riding Horse · Dodge ends").length,1);
  run({kind:"dropFocus"});
  b.frame.enemies[0].position=at(0);
  run({kind:"end"});
  const attack=run({kind:"advance"},10);
  assert.equal(attack.events.find(e=>e.kind==="roll"&&e.sides===20).faces.length,1);
  assert.equal(b.mount.hp,5);
}
{
  const {b,pc,run}=ridden("ghoul");
  run(order("dodge"));
  mountedHit(b,pc,createResolver(()=>1),4,undefined,true);
  assert.equal(b.mount.paralysis,10);
  assert.throws(()=>run({kind:"move",to:at(4)}),/paralyzed/);
  const loaded=JSON.parse(JSON.stringify(b));
  advanceBattle(loaded,terrain,pc,{kind:"end"},s=>s);
  assert.equal(loaded.mount.paralysis,undefined);
  assert.equal(loaded.mount.action,"dodge");
  assert.equal(mountDexDice(loaded,pc),1);
  assert.equal(loaded.reacted??false,false);
}
console.log("Lost mount Dodge stays spent through recovery, reload and the next enemy turn");
import {planEnemySpell,applyEnemySpell} from "../server/enemySpells.ts";
{
  const {pc,b,run}=ridden("mage",true);
  mountedStart(b);
  run({kind:"dismount"});
  b.frame.conditions.push({id:"invisibility",name:"Invisible",source:"spell",duration:3});
  run({kind:"move",to:at(4)},10);
  assert.equal(b.spentReactions?.length??0,0);
  const mage=b.frame.enemies[0];
  const plan=planEnemySpell(b,mage,tier=>tier===1);
  assert.equal(plan.spell,"Magic Missile");
  assert.equal(plan.targetName,"Riding Horse");
  applyEnemySpell(b,pc,mage,plan,createResolver(()=>2));
  assert.equal(b.mount.hp,4);
  assert.equal(b.frame.hp,50);
  const fire=planEnemySpell(b,mage,()=>false);
  assert.equal(fire.spell,"Fire Bolt");
  applyEnemySpell(b,pc,mage,fire,createResolver(s=>Math.min(s,10)));
  assert.equal(b.mount.hp,0);
  assert.equal(b.reacted??false,false);
  assert.equal(planEnemySpell(b,mage,()=>true),undefined);
}
console.log("Mages can target a dismounted beast even when its former rider is invisible");

{
  const {b,run}=setup();
  run(mount);
  delete b.mount.changed;
  b.mount.personal=0;
  run({kind:"dismount"});
  run({kind:"move",to:at(1)});
  assert.throws(()=>run({kind:"move",to:at(0)}),/Blocked route/);
  b.mount.hp=0;
  run({kind:"move",to:at(0)});
  assert.deepEqual(b.position,at(0));
}
console.log("A parked living mount occupies its hex after the rider walks away");

// A mount's save must use the paladin's current sheet and the beast's own
// position. Dismounting alone does not remove Aura of Protection.
{
  const {pc,b,run}=setup();
  Object.assign(pc,{class:"paladin",level:6,cha:16});
  run(mount);
  const save=(sheet=pc,face=7)=>{
    const r=createResolver(()=>face);
    return mountedSave(b,sheet,r,"dex",10,0);
  };
  assert.equal(save(),true);
  assert.equal(save({...pc,cha:8},9),true);
  assert.equal(save({...pc,level:5}),false);
  assert.equal(save({...pc,classFeatures:{classLevels:{paladin:5,fighter:1}}}),false);
  b.frame.conditions=[{id:"unconscious",name:"Unconscious",source:"test",duration:1}];
  assert.equal(save(),false);
  b.frame.conditions=[];
  b.frame.hp=0;
  assert.equal(save(),false);
  b.frame.hp=50;
  mountedStart(b);
  run({kind:"dismount"});
  run({kind:"move",to:at(2)});
  assert.equal(save(),true);
  b.sight={q:0,r:0,rows:[".#."]};
  assert.equal(save(),false);
  delete b.sight;
  run({kind:"move",to:at(3)});
  assert.equal(save(),false);
  assert.equal(save({...pc,level:18}),true);
  b.position=at(6);
  assert.equal(save({...pc,level:18}),true);
  b.position=at(7);
  assert.equal(save({...pc,level:18}),false);
}
{
  const {pc,b,run}=setup();
  Object.assign(pc,{class:"paladin",level:6,cha:16});
  run(mount);
  // A 7 becomes 13 on the horse's Strength save and avoids Entangle.
  const r=createResolver(()=>7);
  b.frame.focus={spellName:"entangle",spellLevel:1,roundsCast:0};
  castZone(b,pc,r,"entangle",1,13,at(0),10);
  assert.ok(!b.spellZone.boundMount);
  assert.ok(r.events.some(e=>e.message==="Aura of Protection · Riding Horse +3"));
  mountedHit(b,pc,r,1,13,true);
  assert.ok(!b.mount.prone&&!b.mount.paralysis);
  mountedHit(b,pc,createResolver(()=>1),1,undefined,true);
  assert.equal(b.mount.paralysis,10);
  const loaded=JSON.parse(JSON.stringify(b));
  mountedEnd(loaded,pc,createResolver(()=>6));
  assert.equal(loaded.mount.paralysis,undefined);
  assert.equal(loaded.mount.hp,11);
}
{
  const {pc,b,run}=setup();
  Object.assign(pc,{class:"paladin",level:6,cha:16});
  run(mount);
  const r=createResolver(()=>7);
  const parts=[{name:"Hail",type:"bludgeoning",dice:"4",magic:true},{name:"Ice",type:"cold",dice:"6",magic:true}];
  mountedArea(b,pc,r,getSpellEffect("Fireball"),10,10,0,parts);
  assert.equal(b.mount.hp,8);
  assert.equal(b.resources.features["mount:damage:horse"],5);
  assert.equal(r.events.filter(e=>e.kind==="roll").length,1);
  assert.deepEqual(r.events.filter(e=>e.kind==="damage").map(e=>e.message.split(" ")[0]),["bludgeoning","cold"]);
}
console.log("Mount aura range, consciousness, zone saves, repeat paralysis saves and mixed damage passed");

// The parked horse and the goblin behind it share one Thunderwave roll,
// but save independently. Resolve the horse first, regardless of initiative.
function parkedBlast(){
  const {b,pc,run}=setup();
  Object.assign(pc,{class:"wizard",int:18,wis:10,cha:10,
    spells:{prepared:["Thunderwave"],slotsMax:{1:4},slotsUsed:{}}});
  b.position=at(2);
  run(mount);
  mountedStart(b);
  run({kind:"dismount"});
  run({kind:"move",to:at(0)});
  b.frame.enemies[0].position=at(1);
  const cast=(enemy,horse,map=terrain)=>{
    const saves=[enemy,horse];
    return advanceBattle(b,map,pc,{kind:"cast",spell:"Thunderwave",tier:1,target:"e"},
      s=>s===20?saves.shift()??1:2).events;
  };
  return {b,pc,cast};
}
for(const [enemy,horse,far,near] of [[1,1,4,3],[1,20,2,1],[20,1,4,1]]){
  const {b,pc,cast}=parkedBlast();
  const movement=b.movement;
  const events=cast(enemy,horse);
  assert.deepEqual(b.mount.position,at(far));
  assert.deepEqual(b.frame.enemies[0].position,at(near));
  assert.equal(b.resources.features["mount:damage:horse"],horse===20?2:4);
  assert.equal(b.movement,movement);
  assert.equal(b.spentReactions?.length??0,0);
  assert.equal(pc.spells.slotsUsed[1],1);
  assert.equal(events.filter(e=>e.kind==="roll"&&e.sides===20).length,2);
  assert.equal(events.filter(e=>e.kind==="roll"&&e.sides===8).length,1);
  assert.equal(events.some(e=>e.message?.includes("Riding Horse · Thunderwave · pushed 10 ft")),horse===1);
}
{
  const {b,cast}=parkedBlast();
  cast(1,1,{"1,0":5,"2,0":5,"3,0":5});
  assert.deepEqual(b.mount.position,at(3));
  assert.deepEqual(b.frame.enemies[0].position,at(2));
}
{
  const {b,pc,cast}=parkedBlast();
  b.frame.focus={spellName:"wall of force",spellLevel:5,roundsCast:0};
  castZone(b,pc,createResolver(()=>1),"wall of force",5,13,at(5),10);
  cast(1,1);
  assert.deepEqual(b.mount.position,at(2));
  assert.deepEqual(b.frame.enemies[0].position,at(1));
}
for(const hp of [13,8]){
  const {b,pc,cast}=parkedBlast();
  b.mount.hp=hp;
  b.frame.focus={spellName:"spike growth",spellLevel:2,roundsCast:0};
  castZone(b,pc,createResolver(()=>1),"spike growth",2,13,at(7),10);
  const events=cast(20,1);
  assert.equal(events.filter(e=>e.kind==="roll"&&e.sides===4).length,hp===13?2:1);
  assert.deepEqual(b.mount.position,at(hp===13?4:3));
  assert.equal(b.mount.hp,hp===13?1:0);
  assert.equal(b.resources.features["mount:damage:horse"],13-b.mount.hp);
}
console.log("Thunderwave moves parked mounts on failed saves, respects walls and resolves hazards per step");
{
  const {b,pc,cast}=parkedBlast();
  b.frame.focus={spellName:"web",spellLevel:2,roundsCast:0};
  castZone(b,pc,createResolver(()=>1),"web",2,13,at(1),10);
  b.spellZone.boundMount=true;
  cast(20,1);
  assert.deepEqual(b.mount.position,at(4));
  assert.equal(b.spellZone.boundMount,undefined);
}

import test from "node:test";
import {companionReactions} from "../server/opportunity.ts";

function mountReaction(name="Riding Horse"){
  const {b,pc,run}=setup();
  pc.race="gnome";
  pc.inventory=[{id:"horse",name,quantity:1}];
  const foe=b.frame.enemies[0];
  foe.position=at(1);
  run(mount);
  run(order("dodge"));
  return {b,pc,foe};
}
function depart(b,pc,die,next=at(2)){
  const r=createResolver(die);
  companionReactions(b,b.frame.enemies[0],next,{id:"player",position:b.position,currentHp:b.frame.hp},r,pc);
  return r.events;
}
test("each controlled mount reacts with its own single natural attack, without spending the rider's reaction",()=>{
  for(const [name,bonus,damage,sides] of [
    ["Riding Horse",5,5,[4,4]],["Warhorse",6,6,[6,6]],["Draft Horse",6,6,[4,4]],
    ["Pony",4,4,[4,4]],["Mule",2,3,[4]],["Camel",5,1,[4]],["Mastiff",3,2,[6]]
  ]){
    const {b,pc,foe}=mountReaction(name);
    const events=depart(b,pc,s=>s===20?15:1);
    assert.equal(foe.currentHp,60-damage,name);
    assert.equal(events.find(e=>e.sides===20).bonus,bonus);
    assert.deepEqual(events.filter(e=>e.sides&&e.sides!==20).flatMap(e=>e.faces.map(()=>e.sides)),sides);
    assert.equal(events.filter(e=>e.kind==="attack").length,1);
    assert.equal(b.mount.action,"dodge");
    assert.ok(!b.reacted);
    assert.deepEqual(b.spentReactions,["inn-mount"]);
    const saved=JSON.parse(JSON.stringify(b));
    depart(saved,pc,()=>assert.fail("a second opportunity attack before refresh"));
    saved.spentReactions.push("other");
    mountedStart(saved);
    assert.deepEqual(saved.spentReactions,["other"]);
    saved.reacted=true;
    depart(saved,pc,()=>1);
    assert.deepEqual(saved.spentReactions,["other","inn-mount"]);
  }
});
test("only a living, ridden, sighted and capable mount can react to leaving reach",()=>{
  for(const block of ["dead","dismount","paralyzed","hidden","wall","dark","preview","adjacent"]){
    const {b,pc,foe}=mountReaction();
    if(block==="dead")b.mount.hp=0;
    if(block==="dismount")b.mount.riding=false;
    if(block==="paralyzed")b.mount.paralysis=1;
    if(block==="hidden")foe.conditions.push({id:"invisible",duration:2});
    if(block==="wall"){
      b.frame.focus={spellName:"wall of force"};
      castZone(b,pc,createResolver(()=>1),"wall of force",5,13,at(3),10);
    }
    if(block==="dark")b.sight={q:0,r:0,rows:["..."],dark:{playerRange:60,lights:[]}};
    if(block==="preview")b.rules.edition="2024";
    depart(b,pc,()=>assert.fail(block),block==="adjacent"?{q:0,r:1}:at(2));
    assert.ok(!b.spentReactions?.length);
  }
  const {b,pc}=mountReaction();
  b.mount.untrainedBarding=true;
  const events=depart(b,pc,()=>1);
  assert.equal(events.find(e=>e.sides===20).faces.length,2);
});
test("passing a reloaded rider prompt permits the mastiff's bite and a failed save interrupts departure",()=>{
  for(const save of [1,20]){
    const {b,pc,foe}=mountReaction("Mastiff");
    b.phase="reaction";b.initiative.currentIndex=1;
    b.opportunity={mover:"e",name:"Goblin",path:[at(2)],target:"player",weapon:"Unarmed strike"};
    const saved=JSON.parse(JSON.stringify(b));
    const resolve=state=>{
      const faces=[15,save];
      return advanceBattle(state,terrain,pc,{kind:"opportunity",choice:"pass"},s=>s===20?faces.shift()??1:1);
    };
    const events=resolve(b).events;
    assert.deepEqual(events,resolve(saved).events);
    assert.deepEqual(foe.position,at(save===1?1:2));
    assert.equal(foe.conditions.some(c=>c.id==="prone"),save===1);
    assert.equal(events.filter(e=>e.message?.includes("Mastiff · Opportunity attack")).length,1);
  }
});

test("Storm Myrmidon forces a mount Strength save then one independent rider Dexterity save with visible Danger Sense",()=>{
  for(const block of ["none","hidden","deafened","blinded","level"]){
    const {b,pc,run}=setup();
    const template="storm-myrmidon",def=INN_BOSSES[template];
    pc.class="barbarian";
    if(block==="level")pc.level=1;
    b.position=at(1);
    const boss=b.frame.enemies[0];
    boss.position=at(0);boss.currentHp=def.maxHp;
    b.monsters=[{id:"e",template,...def}];
    run(mount);
    if(block==="hidden")boss.conditions.push({id:"hidden",source:"e",duration:-1});
    if(block==="deafened"||block==="blinded")b.frame.conditions.push({id:block,source:"e",duration:-1});
    const saved=JSON.parse(JSON.stringify(b));
    const push=state=>{
      const faces=[1,1,20];
      return advanceBattle(state,terrain,pc,{kind:"end"},()=>faces.shift()??1).events;
    };
    const events=push(b);
    assert.deepEqual(events,push(saved));
    const strength=events.find(e=>e.name?.includes("Riding Horse save"));
    assert.deepEqual(strength.faces,[1]);
    assert.match(strength.name,/STR/);
    const saves=events.filter(e=>e.name?.includes("Stay mounted"));
    assert.equal(saves.length,1);
    assert.match(saves[0].name,/DEX/);
    assert.equal(saves[0].name.includes("Danger Sense"),block==="none",block);
    assert.deepEqual(saves[0].faces,block==="none"?[1,20]:[1]);
    assert.equal(b.mount.riding,block==="none");
  }
});

test("Dodge and untrained armor modify the rider's unseating save, independent of mount Dodge",()=>{
  for(const mode of ["rider","mount","armor","both"]){
    const {b,pc,run}=setup();
    pc.class="wizard";
    if(mode==="armor"||mode==="both")pc.inventory.push({name:"Plate",type:"armor",armorType:"heavy",equipped:true});
    run(mount);
    if(mode==="rider"||mode==="both")run({kind:"ability",name:"Dodge"});
    if(mode==="mount")run(order("dodge"));
    b.frame.conditions.push({id:"prone",name:"Prone",duration:-1,source:"e"});
    const faces=mode==="armor"?[20,1]:[1,20];
    const r=createResolver(()=>faces.shift());
    mountedCheck(b,pc,r);
    const save=r.events.find(e=>e.name?.includes("Stay mounted"));
    assert.equal(save.faces.length,mode==="mount"||mode==="both"?1:2);
    assert.equal(save.name.includes("dodge"),mode==="rider"||mode==="both");
    assert.equal(save.name.includes("untrained armor"),mode==="armor"||mode==="both");
    assert.equal(b.mount.riding,mode==="rider");
    assert.equal(b.frame.conditions.some(c=>c.id==="prone"),!b.mount.riding);
  }
});
const reserveFall={kind:"feature",id:"mount:reserve"};
const autoLand={kind:"feature",id:"mount:auto-land"};
test("declining a falling mount's dismount reaction preserves Ready through a wolf attack and reload",()=>{
  const {b,pc,run}=ridden("wolf");
  assert.equal(b.features.find(o=>o.id===reserveFall.id).cost,"Free");
  run({kind:"ready",trigger:"afterAttack"});
  run(reserveFall);
  assert.ok(b.frame.action&&!b.frame.bonus&&!b.reacted&&b.ready);
  assert.ok(b.features.some(o=>o.id===autoLand.id));
  assert.throws(()=>run(reserveFall),/unavailable/);
  run({kind:"end"});
  const replay=JSON.parse(JSON.stringify(b));
  function attack(state){
    const faces=[10,1,1,1];
    const {events}=advanceBattle(state,terrain,pc,{kind:"advance"},()=>faces.shift()??1);
    assert.equal(state.mount.riding,false);
    assert.ok(state.frame.conditions.some(c=>c.id==="prone"));
    assert.ok(!state.reacted&&state.ready&&state.opportunity?.afterAttack);
    assert.ok(!events.some(e=>e.message==="Dismounted safely"));
    return events;
  }
  assert.deepEqual(attack(b),attack(replay));
  const loaded=JSON.parse(JSON.stringify(b));
  const answer={kind:"opportunity",choice:"strike"};
  const {events}=run(answer,14);
  assert.ok(events.some(e=>e.message?.startsWith("Readied attack")));
  assert.deepEqual(advanceBattle(loaded,terrain,pc,answer,s=>Math.min(s,14)).events,events);
  assert.ok(!b.ready&&!b.opportunity);
  assert.deepEqual(JSON.parse(JSON.stringify(b)),JSON.parse(JSON.stringify(loaded)));
});
test("restoring automatic dismount only spends an available reaction once",()=>{
  for(const blocker of ["none","spent","slow","no_reactions","incapacitated","surprised"]){
    const {b,pc,run}=ridden("wolf");
    run(reserveFall);
    run(autoLand);
    assert.ok(!b.effects?.reserveOnFall&&!b.reacted&&!b.frame.action&&!b.frame.bonus);
    if(blocker==="spent")b.reacted=true;
    else if(blocker!=="none")b.frame.conditions.push({id:blocker,name:blocker,source:"e",duration:1});
    const r=createResolver(()=>1);
    mountedHit(b,pc,r,1,12);
    mountedCheck(b,pc,r);
    assert.equal(b.mount.riding,false);
    assert.equal(!!b.reacted,blocker==="none"||blocker==="spent");
    assert.equal(r.events.filter(e=>e.message==="Dismounted safely").length,blocker==="none"?1:0);
    assert.equal(b.frame.conditions.filter(c=>c.id==="prone").length,blocker==="none"?0:1);
  }
});
test("only a mounted 2014 rider can set a falling mount preference",()=>{
  const {b,run}=setup();
  assert.throws(()=>run(reserveFall),/unavailable/);
  run(mount);
  b.rules.edition="2024";
  assert.throws(()=>run(reserveFall),/unavailable/);
  b.rules.edition="2014";
  run(reserveFall);
  mountedStart(b);
  run({kind:"dismount"});
  assert.ok(!b.features.some(o=>o.id.startsWith("mount:")));
  assert.throws(()=>run(autoLand),/unavailable/);
});
test("a reserved reaction can release a held spell after the mount falls, with one slot paid either way",()=>{
  for(const reserved of [false,true]){
    const {b,pc,run}=ridden("wolf");
    Object.assign(pc,{class:"wizard",int:16,spells:{known:["Magic Missile"],slotsMax:{1:1},slotsUsed:{}}});
    if(reserved)run(reserveFall);
    run({kind:"readySpell",spell:"Magic Missile",tier:1,range:5,trigger:"afterAttack"});
    run({kind:"end"});
    const faces=[10,1,1,1];
    const {events}=advanceBattle(b,terrain,pc,{kind:"advance"},()=>faces.shift()??1);
    assert.equal(events.some(e=>e.message==="Dismounted safely"),!reserved);
    assert.equal(!!b.opportunity?.afterAttack,reserved);
    if(reserved){
      assert.equal(b.frame.focus.spellName,"Readied spell");
      run({kind:"opportunity",choice:"strike"});
    }
    assert.equal(b.frame.enemies[0].currentHp,reserved?54:60);
    assert.equal(pc.spells.slotsUsed[1],1);
    assert.ok(!b.ready&&!b.frame.focus&&!b.opportunity);
  }
});

const land=(q,r=0)=>({kind:"feature",id:"mount:land:"+q+","+r});
const landingChoices=b=>b.features.filter(o=>o.id.startsWith("mount:land:"));
test("voluntary dismount options pay rider movement, leave the horse in place and survive reload",()=>{
  const {b,pc,run}=setup();
  run(mount);
  assert.deepEqual(landingChoices(b),[]);
  assert.throws(()=>run(land(1)),/unavailable/);
  mountedStart(b);
  run({kind:"move",to:at(4)});
  assert.deepEqual(landingChoices(b).map(o=>o.id),[land(5).id,land(3).id]);
  const loaded=JSON.parse(JSON.stringify(b));
  const dismount=land(3);
  const {events}=run(dismount);
  assert.deepEqual(advanceBattle(loaded,terrain,pc,dismount,()=>assert.fail()).events,events);
  assert.deepEqual(b.position,at(3));
  assert.deepEqual(b.initiative.combatants[0].position,at(3));
  assert.deepEqual(b.mount.position,at(4));
  assert.equal(b.mount.movement,20);
  assert.equal(b.mount.riding,false);
  assert.equal(b.movement,15);
  assert.ok(!b.frame.action&&!b.frame.bonus&&!b.reacted&&!b.walk);
  assert.deepEqual(landingChoices(b),[]);
  assert.throws(()=>run(mount),/once/);
  assert.throws(()=>run(land(2)),/unavailable/);
  assert.throws(()=>run({kind:"move",to:at(4)}),/Blocked/);
  run({kind:"move",to:at(0)});
  assert.equal(b.movement,30);
});
test("dismount checks current terrain, occupants, force barriers, fear and available movement before charging",()=>{
  for(const block of ["range","terrain","cost","ally","dying","enemy","regeneration","wall","fear","restrained","preview"]){
    const {b,pc,run}=setup();
    run(mount);
    mountedStart(b);
    run(order("dash"));
    assert.ok(landingChoices(b).some(o=>o.id===land(1).id));
    const map={...terrain};
    if(block==="terrain")delete map["1,0"];
    if(block==="cost"){map["1,0"]=10;b.mount.personal=11}
    if(block==="ally"||block==="dying")b.frame.party.push({id:"ally",position:at(1),conditions:[],currentHp:block==="ally"?5:0});
    if(block==="enemy"||block==="regeneration")b.frame.enemies[0].position=at(1);
    if(block==="regeneration"){b.frame.enemies[0].currentHp=0;b.regeneration={e:"pending"}}
    if(block==="wall"){
      b.frame.focus={spellName:"wall of force",spellLevel:5,roundsCast:0};
      b.spellZone={center:at(3),name:"wall of force",rounds:3,tier:5,entered:[]};
    }
    if(block==="restrained"||block==="fear")b.frame.conditions.push({id:block==="fear"?"frightened":"restrained",name:block,source:"e",duration:1});
    if(block==="preview")b.rules.edition="2024";
    const before=structuredClone(b);
    assert.throws(()=>advanceBattle(b,map,pc,land(block==="range"?2:1),()=>assert.fail()),/unavailable/,block);
    assert.deepEqual(b,before,block);
  }
});
test("dismounting into Spike Growth pays difficult terrain once and exposes the rider alone",()=>{
  const {b,run}=hazard("spike growth",5);
  mountedStart(b);
  run(order("dodge"));
  assert.match(landingChoices(b)[0].label,/20 ft/);
  run(land(1),1);
  assert.deepEqual(b.position,at(1));
  assert.equal(b.frame.hp,48);
  assert.equal(b.mount.hp,13);
  assert.equal(b.movement,20);
});
test("a dismount leaving enemy reach can pause for Shield and resume on the same edge without double movement",()=>{
  const {pc,b,run}=ridden();
  mountedStart(b);
  pc.class="wizard";
  pc.spells={prepared:["Shield"],slotsMax:{1:1},slotsUsed:{}};
  run(order("disengage")); // Protection for the horse does not extend to a rider stepping away.
  run(land(2),10);
  assert.equal(b.phase,"reaction");
  assert.deepEqual(b.spentReactions,["e"]);
  assert.deepEqual(b.position,at(1));
  assert.equal(b.mount.riding,false);
  assert.equal(b.movement,15);
  const loaded=JSON.parse(JSON.stringify(b));
  advanceBattle(loaded,terrain,pc,{kind:"react",choice:"shield"},()=>assert.fail("opportunity rerolled"));
  assert.equal(loaded.phase,"player");
  assert.deepEqual(loaded.position,at(2));
  assert.deepEqual(loaded.mount.position,at(1));
  assert.equal(loaded.frame.hp,50);
  assert.equal(loaded.movement,15);
  assert.equal(pc.spells.slotsUsed[1],1);
  assert.ok(!loaded.walk&&!loaded.effects?.dismountLanding);
  advanceBattle(loaded,terrain,pc,{kind:"move",to:at(3)},()=>assert.fail());
  assert.equal(loaded.movement,20);
});

import {mountActor,mountId} from "../server/mounted.ts";
import {enterEffects,enterFocus,leaveEffects} from "../server/innOngoing.ts";
import {recipientOptions} from "../client/src/lib/innRecipients.ts";
import {dispelTargets} from "../server/dispel.ts";
function mountedCleric(){
  const {pc,b,run}=setup();
  Object.assign(pc,{class:"cleric",wis:16,level:8,
    spells:{prepared:["Beacon of Hope","Death Ward","Healing Word","Cure Wounds","Dispel Magic"],slotsUsed:{}}});
  b.levels=[8];
  run(mount);
  return {pc,b,run};
}
const onHorse=(spell,tier)=>({kind:"cast",spell,tier,target:mountId});
const beaconHorse=onHorse("Beacon of Hope",3),wardHorse=onHorse("Death Ward",4);
const nextCastTurn=b=>{b.frame.action=b.frame.bonus=false;delete b.frame.casts};
test("mount-only Beacon grants Wisdom advantage and maximizes real healing in the injury ledger",()=>{
  const {pc,b,run}=mountedCleric();
  assert.equal(recipientOptions(b,beaconHorse).max,2);
  assert.equal(recipientOptions(b,wardHorse).recipients.at(-1).label,"Riding Horse · 0 ft");
  mountedHit(b,pc,createResolver(()=>1),12);
  run(beaconHorse);
  assert.equal(b.frame.focus.spellName,"beacon of hope");
  assert.deepEqual(b.frame.conditions,[]);
  const r=createResolver(()=>1);
  mountedSave(b,pc,r,"wis",14,0);
  assert.equal(r.events.find(x=>x.kind==="roll").faces.length,2);
  nextCastTurn(b);
  const cure=onHorse("Cure Wounds",1);
  assert.ok(recipientOptions(b,cure).single);
  run(cure,1);
  assert.equal(b.mount.hp,12);
  assert.equal(b.resources.features["mount:damage:horse"],1);
  assert.equal(b.mounts[0].hp,12);
  assert.deepEqual(pc.spells.slotsUsed,{1:1,3:1});
  assert.equal(b.frame.focus.spellName,"beacon of hope");
  run({kind:"dropFocus"});
  assert.ok(!mountActor(b).conditions.some(c=>c.id==="beacon_of_hope"));
});
test("a mounted ward survives remount and travel, prevents one lethal area hit and never protects the rider",()=>{
  const {pc,b,run}=mountedCleric();
  run(wardHorse);
  nextCastTurn(b);
  run({...beaconHorse,target:"player",targets:["player",mountId]});
  assert.equal(b.frame.conditions.length,1);
  assert.equal(b.frame.conditions[0].id,"beacon_of_hope");
  mountedStart(b);
  run({kind:"dismount"});
  mountedStart(b);
  run(mount);
  assert.equal(mountActor(b).conditions.length,2);
  const ledger=leaveEffects(b,pc,100);
  assert.deepEqual(ledger.map(c=>c.targets),[["player","mount:horse"],["mount:horse"]]);
  const restored=mountedCleric().b;
  const ongoing=enterEffects(pc,{hp:50,spent:0,ongoing:structuredClone(ledger)},101);
  restored.frame.conditions.push(...ongoing);
  enterFocus(restored,pc,ongoing);
  assert.equal(mountActor(restored).conditions.length,2);
  assert.equal(restored.frame.conditions.length,1);
  assert.deepEqual(leaveEffects(restored,pc,101),ledger);
  const loaded=structuredClone(restored);
  mountedArea(loaded,pc,createResolver(()=>1),getSpellEffect("Fireball"),40,18,0);
  assert.equal(loaded.mount.hp,1);
  assert.equal(loaded.resources.features["mount:damage:horse"],12);
  assert.equal(loaded.frame.hp,50);
  assert.ok(!leaveEffects(loaded,pc,101).some(c=>c.id==="death_ward"));
  mountedHit(loaded,pc,createResolver(()=>1),1);
  assert.equal(loaded.mount.hp,0);
  assert.equal(loaded.frame.focus.spellName,"beacon of hope");
  assert.deepEqual(leaveEffects(loaded,pc,101)[0].targets,undefined);
  assert.ok(!recipientOptions(loaded,beaconHorse));
});
test("mount spells check distance, current edition, survival, and the exact inventory ID before attaching",()=>{
  const {pc,b,run}=mountedCleric();
  mountedStart(b);
  run({kind:"dismount"});
  b.position=at(2);
  assert.equal(recipientOptions(b,wardHorse).recipients.at(-1).reason,"Out of range");
  assert.throws(()=>run(wardHorse),/range/);
  assert.deepEqual(pc.spells.slotsUsed,{});
  run(beaconHorse);
  const saved=leaveEffects(b,pc,0);
  const next=mountedCleric();
  const ongoing=enterEffects(pc,{hp:50,spent:0,ongoing:saved},100);
  next.pc.inventory[0].id="another";
  next.b.frame.conditions.push(...ongoing);
  enterFocus(next.b,next.pc,ongoing);
  assert.ok(!next.b.frame.focus);
  assert.deepEqual(next.b.frame.conditions,[]);
  mountedHit(b,pc,createResolver(()=>1),13);
  assert.ok(!b.frame.focus);
  assert.equal(leaveEffects(b,pc,0).length,0);
  const preview=mountedCleric();
  preview.b.rules.edition="2024";
  assert.ok(!recipientOptions(preview.b,wardHorse));
  assert.throws(()=>preview.run(wardHorse));
});
test("Dispel Magic on the rider leaves the horse's Beacon active until it too is dispelled",()=>{
  const {pc,b,run}=mountedCleric();
  run({...beaconHorse,target:"player",targets:["player",mountId]});
  assert.ok(dispelTargets(b,pc).some(t=>t.id===mountId&&t.name==="Riding Horse"));
  nextCastTurn(b);
  run({...onHorse("Dispel Magic",3),target:"player"});
  assert.equal(b.frame.conditions.length,0);
  assert.equal(b.frame.focus.spellName,"beacon of hope");
  nextCastTurn(b);
  run(onHorse("Dispel Magic",3));
  assert.ok(!b.frame.focus);
  assert.equal(dispelTargets(b,pc).length,0);
});
import {hurtHero} from "../server/actorTurns.ts";
test("mount-only Beacon expires on the caster's turn and cannot survive a failed concentration save",()=>{
  for(const damage of [false,true]){
    const {pc,b,run}=mountedCleric();
    run(wardHorse);
    nextCastTurn(b);
    run(beaconHorse);
    if(damage){
      hurtHero(b,pc,{attack:"Claw",damageType:"slashing",dice:"1",critical:false},false,createResolver(()=>1));
    }else{
      b.mountWards[0].conditions.find(c=>c.id==="beacon_of_hope").duration=1;
      run({kind:"end"});
      run({kind:"advance"});
      assert.equal(b.phase,"player");
    }
    assert.ok(!b.frame.focus);
    assert.deepEqual(b.mountWards[0].conditions.map(c=>[c.id,c.duration]),[["death_ward",damage?4800:4799]]);
  }
});

import {readyOptions as mountedReadyOptions} from "../server/readiedSpell.ts";
test("a solo rider may ready Cure Wounds for mount HP loss and resume the paused attack exactly once",()=>{
  for(const choice of ["pass","strike"]){
    const {pc,b,run}=mountedCleric();
    b.frame.enemies[0].position=at(1);
    b.monsters[0].template="zombie";
    const ready={kind:"readySpell",spell:"Cure Wounds",tier:1,range:5};
    assert.ok(mountedReadyOptions(pc,b).some(s=>s.spell==="cure wounds"&&s.hitOnly));
    assert.throws(()=>run({...ready,trigger:"allyEntry"}),/mount/);
    assert.deepEqual(pc.spells.slotsUsed,{});
    run({...ready,trigger:"allyHit"});
    run({kind:"end"});
    run({kind:"advance"},10);
    assert.equal(b.mount.hp,6);
    assert.equal(b.opportunity?.healing,"allyHit");
    assert.equal(b.opportunity.target,mountId);
    const loaded=structuredClone(b),sheet=structuredClone(pc);
    const answer={kind:"opportunity",choice};
    assert.deepEqual(run(answer),advanceBattle(loaded,terrain,sheet,answer,()=>1));
    assert.equal(b.mount.hp,choice==="pass"?6:10);
    assert.equal(b.resources.features["mount:damage:horse"],13-b.mount.hp);
    assert.equal(b.frame.hp,50);
    assert.deepEqual(pc.spells.slotsUsed,{1:1});
    assert.ok(!b.opportunity);
    assert.throws(()=>run(answer));
  }
});

import {innParty} from "../shared/innParty.ts";
import {getSpellSlots} from "../shared/spellcasting.ts";
import {recordParty} from "../server/partyRecovery.ts";
function ridingWithSolara(){
  const {pc,b,run}=setup();
  run(mount);
  mountedHit(b,pc,createResolver(()=>1),12);
  const npc=innParty(pc.level).find(n=>n.class==="Cleric");
  const id="companion-"+npc.id;
  const healer={id,currentHp:npc.maxHp,temporaryHp:0,position:at(1),conditions:[]};
  b.frame.party.push(healer);
  const budget=b.partyResources[id]={wind:false,used:{}};
  b.initiative.combatants.splice(1,0,{...healer,name:npc.name,type:"companion",isActive:true,maxHp:npc.maxHp});
  b.frame.enemies[0].position=at(3);
  run({kind:"end"});
  return {b,pc,run,healer,budget};
}
const healingEvents=events=>events.filter(e=>e.kind==="roll"&&e.name.includes("Healing Word"));
test("Solara heals a ridden mount, spends her own lowest slot, then casts her action cantrip",()=>{
  const {b,pc,run,healer,budget}=ridingWithSolara();
  const replay=structuredClone(b);
  const result=run({kind:"advance"});
  assert.deepEqual(result,advanceBattle(replay,terrain,structuredClone(pc),{kind:"advance"},()=>1));
  assert.equal(healingEvents(result.events).length,1);
  assert.match(healingEvents(result.events)[0].name,/Riding Horse/);
  assert.ok(result.events.some(e=>e.name?.includes("Sacred Flame")));
  assert.deepEqual(budget.used,{1:1});
  assert.equal(b.mount.hp,6);
  assert.equal(b.mounts[0].hp,6);
  assert.equal(b.resources.features["mount:damage:horse"],7);
  assert.equal(b.frame.hp,50);
  const ledger=recordParty(b,null,()=>assert.fail("unexpected roll"),[]);
  assert.deepEqual(Object.keys(ledger.allies),[healer.id]);
  assert.deepEqual(ledger.allies[healer.id].used,{1:1});
});
test("a slowed cleric maximizes the mount's Beacon healing with an upcast and spends no action cantrip",()=>{
  const {b,pc,run,healer,budget}=ridingWithSolara();
  b.mountWards=[{id:"mount:horse",conditions:[{id:"beacon_of_hope",name:"Beacon of Hope",duration:8,source:pc.id,spellLevel:3}]}];
  b.frame.focus={spellName:"beacon of hope",spellLevel:3,roundsCast:0};
  healer.conditions.push({id:"slow",duration:-1,source:"e",name:"Slow",saveDC:20});
  budget.used={1:4};
  const {events}=run({kind:"advance"});
  assert.equal(healingEvents(events).length,0);
  assert.ok(events.some(e=>e.message?.includes("Beacon of Hope")));
  assert.ok(!events.some(e=>e.name?.includes("Sacred Flame")));
  assert.deepEqual(budget.used,{1:4,2:1});
  assert.equal(b.mount.hp,13);
  assert.equal(b.resources.features["mount:damage:horse"],0);
});
test("wounded party members take priority over a more badly injured mount",()=>{
  for(const hp of [0,20]){
    const {b,run,budget}=ridingWithSolara();
    b.frame.hp=hp;
    if(!hp)b.deathSaves={player:{stable:false,successes:0,failures:2}};
    run({kind:"advance"});
    assert.equal(b.frame.hp,hp+5);
    assert.ok(!b.deathSaves?.player);
    assert.equal(b.mount.hp,1);
    assert.equal(b.resources.features["mount:damage:horse"],12);
    assert.deepEqual(budget.used,{1:1});
  }
});
test("a mount cannot draw a companion heal while parked, fallen, healthy, unseen or beyond the spell's reach",()=>{
  for(const reason of ["parked","fallen","healthy","blind","far","silenced","spent","preview"]){
    const {b,pc,run,healer,budget}=ridingWithSolara();
    if(reason==="parked")b.mount.riding=false;
    if(reason==="fallen")mountedHit(b,pc,createResolver(()=>1),1);
    if(reason==="healthy")b.mount.hp=7;
    if(reason==="blind"||reason==="silenced")healer.conditions.push({id:reason==="blind"?"blinded":"silenced",duration:-1,name:reason,source:"e"});
    if(reason==="far")healer.position=at(13);
    if(reason==="spent")budget.used=getSpellSlots("cleric",pc.level);
    if(reason==="preview")b.rules.edition="2024";
    const prior=structuredClone(budget.used),hp=b.mount.hp;
    const {events}=run({kind:"advance"});
    assert.equal(healingEvents(events).length,0,reason);
    assert.deepEqual(budget.used,prior,reason);
    assert.equal(b.mount.hp,hp,reason);
  }
});
test("a Mage can interrupt the companion's mount heal without changing its injury or refunding the caster",()=>{
  const {b,run,budget}=ridingWithSolara();
  b.monsters[0].template="mage";
  const {events}=run({kind:"advance"});
  assert.ok(events.some(e=>e.message?.includes("Healing Word interrupted")));
  assert.equal(healingEvents(events).length,0);
  assert.equal(b.mount.hp,1);
  assert.equal(b.resources.features["mount:damage:horse"],12);
  assert.deepEqual(budget.used,{1:1});
  assert.ok(b.spentReactions.includes("e"));
});

test("Fire Form hits a reacting mount once, recording its injuries without burning the rider",()=>{
  for(const face of [1,20]){
    const {b,pc}=mountReaction();
    b.monsters[0].template="fire_elemental";
    depart(b,pc,s=>Math.min(s,face));
    assert.equal(b.mount.hp,face===1?13:3);
    assert.equal(b.resources?.features["mount:damage:horse"]??0,face===1?0:10);
    assert.equal(b.frame.hp,50);
  }
});

test("Fire Form interrupts companion Extra Attack on a fall and applies temporary HP and Death Ward",()=>{
  for(const ward of [false,true]){
    const {pc,b,run}=setup();
    const npc=innParty(pc.level).find(n=>n.class==="Fighter");
    const id="companion-"+npc.id;
    const ally={id,currentHp:4,temporaryHp:2,position:at(1),conditions:[]};
    if(ward)ally.conditions.push({id:"death_ward",name:"Death Ward",source:"player",duration:20,spellLevel:4});
    b.frame.party.push(ally);
    b.partyResources[id]={wind:true,used:{}};
    b.initiative.combatants.splice(1,0,{...ally,name:npc.name,type:"companion",isActive:true,maxHp:npc.maxHp});
    b.monsters[0].template="fire_elemental";
    b.frame.enemies[0].position=at(2);
    run({kind:"end"});
    const {events}=run({kind:"advance"},10);
    assert.equal(events.filter(e=>e.kind==="attack").length,ward?2:1);
    assert.equal(ally.temporaryHp,0);
    assert.equal(ally.currentHp,0);
    assert.ok(b.deathSaves[id]);
    assert.ok(!ally.conditions.some(c=>c.id==="death_ward"));
  }
});

import {innMenu} from "../server/innFeatures.ts";
const douse=id=>({kind:"feature",id:"douse:"+id});
const flames=(pc,b)=>innMenu(pc,b,terrain).filter(o=>o.id.startsWith("douse:"));
test("Douse in Combat features spends just an action, extinguishes one target and replays after reload",()=>{
  for(const target of ["player",mountId]){
    const {pc,b,run}=setup();
    run(mount);
    b.burning=["player",mountId];
    run(order("dodge"));
    const options=b.features.filter(o=>o.id.startsWith("douse:"));
    assert.deepEqual(options.map(o=>o.label),["Douse flames · Self","Douse flames · Riding Horse"]);
    assert.ok(options.every(o=>o.cost==="Action"&&!o.reason));
    const loaded=JSON.parse(JSON.stringify(b));
    const {events}=run(douse(target));
    assert.deepEqual(advanceBattle(loaded,terrain,pc,douse(target),()=>assert.fail()).events,events);
    assert.ok(events.some(e=>e.message?.includes("Douse flames")));
    assert.equal(b.frame.action,true);
    assert.ok(!b.reacted&&!b.frame.bonus);
    assert.equal(b.mount.action,"dodge");
    assert.deepEqual(b.burning,[target==="player"?mountId:"player"]);
    assert.throws(()=>run(douse(b.burning[0])),/Action spent/);
    assert.equal(b.burning.length,1);
  }
});
test("Douse refuses stale, distant, blocked, absent, preview, incapacitated and spent commands",()=>{
  for(const block of ["stale","distant","wall","absent","preview","stunned","attack","slow"]){
    const {b,pc,run}=setup();
    run(mount);
    b.burning=[mountId];
    assert.ok(flames(pc,b).some(o=>!o.reason));
    if(block==="stale")delete b.burning;
    if(block==="distant"||block==="wall"){
      b.mount.riding=false;
      b.mount.position=at(block==="wall"?1:2);
      if(block==="wall"){
        b.frame.focus={spellName:"wall of force",spellLevel:5,roundsCast:0};
        b.spellZone={name:"wall of force",center:at(3),rounds:3,tier:5,entered:[]};
      }
    }
    if(block==="absent")delete b.mount;
    if(block==="preview")b.rules.edition="2024";
    if(block==="stunned")b.frame.conditions.push({id:"stunned",source:"x",duration:2});
    if(block==="attack")b.slots=1;
    if(block==="slow"){
      b.frame.bonus=true;
      b.frame.conditions.push({id:"slow",source:"x",duration:2});
    }
    assert.ok(!flames(pc,b).some(o=>!o.reason),block);
    const before=structuredClone(b);
    assert.throws(()=>run(douse(mountId)),undefined,block);
    assert.deepEqual(b,before);
  }
});
test("Douse reaches a parked mount and a fallen adjacent recruit without healing or stabilizing them",()=>{
  const {pc,b,run}=setup();
  run(mount);
  b.mount.riding=false;b.mount.position=at(1);
  b.burning=[mountId];
  run(douse(mountId));
  assert.ok(!b.burning);
  const state=setup();
  const npc=innParty(5)[0],id="companion-"+npc.id;
  state.b.frame.party.push({id,currentHp:0,position:at(1),temporaryHp:0,conditions:[]});
  state.b.deathSaves={[id]:{failures:2,successes:0,dead:false}};
  state.b.burning=[id];
  state.run(douse(id));
  assert.ok(!state.b.burning);
  assert.equal(state.b.deathSaves[id].failures,2);
  assert.equal(state.b.frame.party[0].currentHp,0);
});
test("Solara can heal and douse an adjacent mount but Slow limits her to one action or bonus action",()=>{
  for(const slow of [false,true]){
    const {b,run,healer}=ridingWithSolara();
    b.burning=[mountId];
    if(slow)healer.conditions.push({id:"slow",duration:2,source:"x"});
    const {events}=run({kind:"advance"});
    assert.equal(healingEvents(events).length,1);
    assert.equal(events.some(e=>e.message?.includes("Douse flames")),!slow);
    assert.equal(!!b.burning,slow);
    assert.ok(!events.some(e=>e.name?.includes("Sacred Flame")));
  }
});
test("a companion douses a burning casualty before stabilization but puts first aid ahead of its own flames",()=>{
  for(const burning of [true,false]){
    const {b,pc,run}=setup();
    const npc=innParty(pc.level).find(n=>n.class==="Fighter"),id="companion-"+npc.id;
    const ally={id,currentHp:npc.maxHp,temporaryHp:0,position:at(1),conditions:[]};
    b.frame.party.push(ally);
    b.partyResources[id]={wind:true,used:{}};
    b.initiative.combatants.splice(1,0,{...ally,name:npc.name,type:"companion",isActive:true,maxHp:npc.maxHp});
    run({kind:"end"});
    b.frame.hp=0;
    b.deathSaves={player:{failures:2,successes:0,stable:false}};
    b.burning=burning?["player",id]:[id];
    const {events}=run({kind:"advance"},10);
    assert.equal(events.some(e=>e.message?.includes("Douse flames")),burning);
    assert.deepEqual(b.burning,[id]);
    assert.equal(ally.currentHp,npc.maxHp-10);
    assert.equal(!!b.deathSaves.player.stable,!burning);
  }
});
test("Douse can aid a living conjured creature without spending its turn or ending concentration",()=>{
  const {pc,b,run}=setup();
  Object.assign(pc,{class:"druid",wis:18,spells:{prepared:["Conjure Animals"],slotsMax:{3:2},slotsUsed:{}}});
  run({kind:"cast",spell:"Conjure Animals",tier:3,beast:"polar_bear",center:at(1),target:"ground"},10);
  const id=b.summons.ids[0];
  b.burning=[id];
  b.frame.action=false;
  const focus=structuredClone(b.frame.focus),pack=structuredClone(b.summons);
  run(douse(id));
  assert.ok(!b.burning);
  assert.deepEqual(b.frame.focus,focus);
  assert.deepEqual(b.summons,pack);
});

import {MONSTER_REGISTRY} from "../shared/innMonsters.ts";
import {monsterAttack} from "../server/actorTurns.ts";
import {drainMount,mountedHeal,restMounts} from "../server/mounted.ts";
test("a Wight's Life Drain uses the mount's Constitution save rather than the rider's",()=>{
  for(const save of [11,12]){
    const {pc,b,run}=setup();
    run(mount);
    const foe=b.frame.enemies[0];
    b.monsters[0].template="wight";
    foe.position=at(1);
    const faces=[12,save],r=createResolver(n=>n===20?faces.shift():1);
    monsterAttack(b,pc,foe,mountActor(b),MONSTER_REGISTRY.wight.attacks.find(w=>w.name==="Life Drain"),r);
    assert.equal(faces.length,0);
    assert.equal(b.mount.hp,10);
    assert.equal(b.mount.maxHp,save===11?10:13);
    assert.equal(b.resources.features["mount:damage:horse"],save===11?0:3);
    assert.equal(b.frame.hp,50);
  }
});
test("Life Drain on a mount persists by inventory ID across remounting and short rests without double charging injury",()=>{
  const {pc,b,run}=setup();
  pc.inventory.push({id:"other",name:"Riding Horse",quantity:1});
  run(mount);
  const r=createResolver(()=>1);
  mountedHit(b,pc,r,2);
  for(const loss of [3,2]){
    mountedHit(b,pc,r,loss);
    drainMount(b,pc,loss,r);
  }
  assert.deepEqual([b.mount.hp,b.mount.maxHp],[6,8]);
  assert.equal(b.resources.features["mount:damage:horse"],2);
  assert.equal(b.resources.features["mount:drain:horse"],5);
  assert.deepEqual(b.mounts.map(m=>[m.id,m.hp,m.maxHp]),[["horse",6,8],["other",13,13]]);
  mountedStart(b);
  run({kind:"dismount"});
  mountedStart(b);
  run(mount);
  assert.deepEqual([b.mount.hp,b.mount.maxHp],[6,8]);
  const short=recoverAbilities(b.resources,false,"2014");
  restMounts(pc,short,false,"2014",()=>10);
  const rested=mountedOptions(pc,{...b,resources:short})[0];
  assert.deepEqual([rested.hp,rested.maxHp],[8,8]);
  assert.equal(short.features["mount:dice:horse"],1);
  assert.equal(short.features["mount:drain:horse"],5);
  const long=recoverAbilities(short,true,"2014");
  assert.equal(long.features["mount:drain:horse"],undefined);
  assert.equal(mountedOptions(pc,{...b,resources:long})[0].hp,13);
  mountedHeal(b,pc,13);
  assert.equal(b.mount.hp,8);
  b.rules.edition="2024";
  const before=structuredClone(b);
  drainMount(b,pc,1,r);
  assert.deepEqual(b,before);
});
test("Death Ward saves a mount from the hit but a subsequent zero maximum still causes a single dismount",()=>{
  const {pc,b,run}=mountedCleric();
  run(wardHorse);
  const r=createResolver(()=>1);
  mountedHit(b,pc,r,15);
  assert.equal(b.mount.hp,1);
  drainMount(b,pc,15,r);
  assert.deepEqual([b.mount.hp,b.mount.maxHp,b.mount.riding],[0,0,false]);
  assert.equal(b.resources.features["mount:fallen:horse"],1);
  assert.equal(b.resources.features["mount:drain:horse"],13);
  assert.equal(r.events.filter(e=>e.kind==="reaction").length,1);
  assert.equal(mountedOptions(pc,{...b,resources:recoverAbilities(b.resources,true,"2014")}).length,0);
});

import {webHit,webbed,clearWeb} from "../server/spiderWeb.ts";
const burst={kind:"feature",id:"escape-spider-web"};
const webActor=(b,id)=>webHit(b,id,"e",createResolver(()=>assert.fail()));
test("Giant Spider webbing uses DC 12 Strength, spends the action even on failure and preserves spell restraint",()=>{
  for(const face of [8,9]){
    const {pc,b,run}=setup();
    pc.skills={athletics:{expertise:true,proficient:true}};
    webActor(b,"player");
    b.frame.conditions.push({id:"restrained",name:"Other restraint",duration:-1,source:"another"});
    assert.ok(innMenu(pc,b,terrain).some(o=>o.id===burst.id&&o.cost==="Action"&&!o.reason));
    const replay=JSON.parse(JSON.stringify(b));
    const result=run(burst,face);
    assert.deepEqual(result,advanceBattle(replay,terrain,pc,burst,()=>face));
    assert.equal(result.events.filter(e=>e.kind==="roll").length,1);
    assert.equal(webbed(b,"player"),face===8);
    assert.equal(b.frame.action,true);
    assert.ok(!b.frame.bonus&&!b.reacted);
    assert.ok(b.frame.conditions.some(c=>c.source==="another"));
    assert.throws(()=>run(burst));
  }
});
test("Burst spider webbing honors Slow, spent attacks, surprise and incapacitation, without affecting preview",()=>{
  for(const block of ["slow","attack","surprised","paralyzed","preview","stale"]){
    const {pc,b,run}=setup();
    webActor(b,"player");
    if(block==="preview")b.rules.edition="2024";
    else if(block==="stale")clearWeb(b,"player");
    else if(block==="attack")b.slots=1;
    else{
      b.frame.conditions.push({id:block,duration:2,source:"e",name:block});
      if(block==="slow")b.frame.bonus=true;
    }
    const before=structuredClone(b);
    assert.throws(()=>run(burst,20),undefined,block);
    assert.deepEqual(b,before);
  }
});
test("web escape uses Guidance on a near miss, Rage cancels poison and an expert athlete gets no skill bonus",()=>{
  const {pc,b,run}=setup();
  webActor(b,"player");
  b.frame.conditions.push({id:"poisoned",name:"Poisoned",source:"e",duration:1},
    {id:"guidance",name:"Guidance",source:"ally",duration:2});
  b.frame.raging=true;
  const rolls=run(burst,8).events.filter(e=>e.kind==="roll");
  assert.deepEqual(rolls.map(e=>e.faces),[[8],[4]]);
  assert.ok(!b.frame.conditions.some(c=>c.id==="guidance"));
  assert.ok(!webbed(b,"player"));
});
test("a webbed controlled mount loses Dodge, speed and Dash until all restraints end, while its rider can dismount",()=>{
  const {pc,b,run}=setup();
  run(mount);
  run(order("dodge"));
  webActor(b,mountId);
  assert.equal(currentSpeed(b),0);
  assert.ok(b.mount.dodgeLost);
  assert.ok(mountActor(b).conditions.some(c=>c.id==="restrained"));
  assert.ok(!innMenu(pc,b,terrain).some(o=>o.id===burst.id));
  assert.throws(()=>run(burst));
  mountedStart(b);
  assert.throws(()=>run(order("dash")),/restrained/);
  assert.throws(()=>run({kind:"move",to:at(1)}),/restrained/);
  run(order("dodge"));
  assert.ok(b.mount.dodgeLost);
  run({kind:"dismount"});
  assert.equal(currentSpeed(b),30);
  assert.ok(webbed(b,mountId));
  mountedStart(b);
  run(mount);
  assert.equal(currentSpeed(b),0);
  b.spellZone={name:"entangle",center:at(0),boundMount:true,rounds:3,tier:1,entered:[]};
  clearWeb(b,mountId);
  assert.equal(currentSpeed(b),0);
  delete b.spellZone;
  assert.equal(currentSpeed(b),60);
});
test("a companion spends its action bursting spider webbing and cannot also attack",()=>{
  const {b,healer,run}=ridingWithSolara();
  webActor(b,healer.id);
  const {events}=run({kind:"advance"},20);
  assert.ok(!webbed(b,healer.id));
  assert.ok(events.some(e=>e.name?.includes("Strength to escape spider webbing")));
  assert.ok(!events.some(e=>e.kind==="attack"||e.name?.includes("Sacred Flame")));
});
test("a conjured polar bear uses its own Strength to break webbing without attacking",()=>{
  const {pc,b,run}=setup();
  b.initiative.combatants[0].initiative=18;
  b.initiative.combatants[1].initiative=5;
  Object.assign(pc,{class:"druid",str:8,wis:18,spells:{prepared:["Conjure Animals"],slotsMax:{3:2},slotsUsed:{}}});
  run({kind:"cast",spell:"Conjure Animals",tier:3,beast:"polar_bear",center:at(1),target:"ground"},10);
  const id=b.summons.ids[0];
  webActor(b,id);
  run({kind:"end"});
  const {events}=run({kind:"advance"},7);
  assert.ok(!webbed(b,id));
  assert.ok(events.some(e=>e.name?.includes("Strength to escape spider webbing")));
  assert.ok(!events.some(e=>e.kind==="attack"));
});

import {mountedVenom} from "../server/mounted.ts";
import {prepareRestoration,restorationCast} from "../server/innRestoration.ts";
import {spiderVenom} from "../server/spiderBite.ts";
test("a critical spider Bite rolls 2d8 poison only once and the horse makes its own DC 11 Constitution save",()=>{
  for(const save of [9,10]){
    const {pc,b,run}=setup();
    run(mount);
    b.monsters[0].template="spider";
    b.frame.enemies[0].position=at(1);
    const faces=[20,1,1,save,2,3];
    const r=createResolver(()=>faces.shift());
    monsterAttack(b,pc,b.frame.enemies[0],mountActor(b),MONSTER_REGISTRY.spider.attacks[0],r);
    assert.equal(faces.length,0);
    assert.deepEqual(r.events.filter(e=>e.kind==="roll").map(e=>e.faces),[[20],[1,1],[save],[2,3]]);
    assert.ok(r.events.some(e=>e.kind==="save"&&e.message.includes("vs DC 11")));
    assert.equal(b.mount.hp,save===9?3:6);
    assert.equal(b.resources.features["mount:damage:horse"],save===9?10:7);
    assert.equal(b.frame.hp,50);
    assert.equal(b.mount.paralysis,undefined);
  }
});
test("mount venom respects Death Ward, dismounts once on a fall and skips already fallen mounts and preview",()=>{
  const {pc,b,run}=mountedCleric();
  run(wardHorse);
  const r=createResolver(n=>n===20?1:8);
  mountedVenom(b,pc,r);
  assert.equal(b.mount.hp,1);
  assert.equal(b.mount.riding,true);
  assert.ok(!mountActor(b).conditions.some(c=>c.id==="death_ward"));
  mountedVenom(b,pc,r);
  assert.equal(b.mount.hp,0);
  assert.equal(b.mount.riding,false);
  assert.equal(r.events.filter(e=>e.kind==="reaction").length,1);
  assert.equal(b.resources.features["mount:fallen:horse"],1);
  mountedVenom(b,pc,createResolver(()=>assert.fail()));
  const other=mountedCleric();
  other.b.rules.edition="2024";
  mountedVenom(other.b,other.pc,createResolver(()=>assert.fail()));
});
test("Lesser Restoration cures a fallen companion's spider poison and linked paralysis only, without waking them",()=>{
  const {b,pc,run,healer}=ridingWithSolara();
  b.phase="player";
  b.initiative.currentIndex=0;
  Object.assign(pc,{class:"cleric",wis:17,spells:{prepared:["Lesser Restoration"],slotsMax:{2:1},slotsUsed:{}}});
  healer.currentHp=1;
  spiderVenom(b,pc,healer.id,createResolver(()=>1));
  assert.deepEqual(healer.conditions.filter(c=>c.source==="inn-spider-venom").map(c=>c.id),["poisoned","paralyzed"]);
  healer.conditions.push({id:"poisoned",source:"other",duration:3,name:"Poisoned"},
    {id:"paralyzed",source:"Ghoul claws",duration:-1,name:"Paralyzed"});
  b.clawTurns={[healer.id]:4};
  const position=healer.conditions.findIndex(c=>c.id==="poisoned");
  const menu=innMenu(pc,b,terrain).filter(o=>o.id.startsWith("restore:2:"));
  assert.equal(menu.length,3);
  assert.ok(menu.some(o=>o.label.includes("Spider venom and paralysis")));
  const choose=(i)=>({kind:"feature",id:"restore:2:"+i+":"+healer.id});
  assert.throws(()=>run(choose(position+1)),/active affliction/);
  assert.throws(()=>run({kind:"cast",spell:"Lesser Restoration",tier:2,target:healer.id,
    restore:{id:"paralyzed",name:"Paralyzed",source:"inn-spider-venom"}}),/eligible affliction/);
  assert.deepEqual(pc.spells.slotsUsed,{});
  run(choose(position));
  const ally=b.frame.party.find(a=>a.id===healer.id);
  assert.equal(ally.currentHp,0);
  assert.ok(b.deathSaves[ally.id].stable);
  assert.deepEqual(ally.conditions.filter(c=>["poisoned","paralyzed"].includes(c.id)).map(c=>c.source),["other","Ghoul claws"]);
  assert.equal(b.clawTurns[ally.id],4);
  assert.deepEqual(pc.spells.slotsUsed,{2:1});
});
test("restoration links both spider conditions on the hero and a summoned beast, without allowing a paralyzed hero to cast",()=>{
  const {pc,b,run}=setup();
  Object.assign(pc,{class:"druid",wis:18,spells:{prepared:["Conjure Animals","Lesser Restoration"],slotsMax:{2:2,3:2},slotsUsed:{}}});
  run({kind:"cast",spell:"Conjure Animals",tier:3,beast:"polar_bear",center:at(1),target:"ground"},10);
  nextCastTurn(b);
  const spider=[{id:"poisoned",name:"Poisoned",duration:600,source:"inn-spider-venom"},
    {id:"paralyzed",name:"Paralyzed",duration:600,source:"inn-spider-venom"}];
  const spirit=b.frame.party[0];
  spirit.conditions.push(...structuredClone(spider));
  run({kind:"cast",spell:"Lesser Restoration",tier:2,target:spirit.id});
  assert.deepEqual(spirit.conditions,[]);
  nextCastTurn(b);
  b.frame.conditions.push(...spider);
  const cast=restorationCast("restore:2:0:player",b);
  assert.throws(()=>run(cast),/Cannot act/);
  assert.deepEqual(pc.spells.slotsUsed,{2:1,3:1});
  prepareRestoration(b,cast,5).apply();
  assert.deepEqual(b.frame.conditions,[]);
});

function spiderKO(b,pc,hours=3){
  const faces=[1,6,7,hours],r=createResolver(()=>faces.shift());
  mountedVenom(b,pc,r);
  assert.deepEqual(faces,[]);
  return r.events;
}
test("poison-only mount knockouts are stable, leave wards intact, roll recovery once and dismount once",()=>{
  const {pc,b,run}=mountedCleric();
  run(beaconHorse);
  const replay=JSON.parse(JSON.stringify(b));
  const events=spiderKO(b,pc);
  assert.deepEqual(spiderKO(replay,pc),events);
  assert.deepEqual(replay.mount,JSON.parse(JSON.stringify(b.mount)));
  assert.deepEqual(events.filter(e=>e.kind==="roll").map(e=>e.faces),[[1],[6,7],[3]]);
  assert.equal(events.filter(e=>e.kind==="reaction").length,1);
  assert.equal(b.mount.riding,false);
  assert.equal(b.mount.stable,true);
  assert.equal(b.mount.hp,0);
  assert.equal(b.mount.venom,600);
  assert.equal(b.mount.wakeRounds,1800);
  assert.equal(b.resources.features["mount:damage:horse"],13);
  assert.equal(b.resources.features["mount:fallen:horse"],undefined);
  assert.equal(mountActor(b),undefined);
  assert.equal(mountedOptions(pc,b).length,0);
  const a=mountActor(b,true);
  assert.equal(a.currentHp,0);
  assert.deepEqual(a.conditions.map(c=>c.id).sort(),["beacon_of_hope","paralyzed","poisoned","prone","unconscious"]);
  assert.equal(b.frame.focus.spellName,"beacon of hope");
  assert.equal(b.frame.hp,50);
  assert.throws(()=>run(order("dash")));
  mountedStart(b,pc);
  assert.throws(()=>run(mount));
});
test("healing a stable mount clears only the wake clock, then venom expires and standing costs half speed",()=>{
  const {pc,b,run}=mountedCleric();
  spiderKO(b,pc);
  b.mount.venomElapsedMs=1200;
  b.mount.wakeElapsedMs=2300;
  mountedHeal(b,pc,5);
  assert.equal(b.mount.hp,5);
  assert.equal(b.resources.features["mount:damage:horse"],8);
  assert.ok(!b.mount.stable&&!b.mount.wakeRounds&&!b.mount.wakeElapsedMs);
  assert.ok(!mountActor(b).conditions.some(c=>c.id==="unconscious"));
  assert.deepEqual(mountActor(b).conditions.filter(c=>c.source==="inn-spider-venom").map(c=>c.id),["poisoned","paralyzed"]);
  for(let i=1;i<600;i++)mountedStart(b,pc);
  assert.equal(b.mount.venom,1);
  assert.equal(b.mount.venomElapsedMs,1200);
  assert.equal(b.mount.prone,true);
  assert.equal(mountedOptions(pc,b).length,0);
  assert.throws(()=>run(mount));
  const r=createResolver(()=>assert.fail());
  mountedStart(b,pc,r);
  assert.ok(!b.mount.venom&&!b.mount.venomElapsedMs&&!b.mount.prone);
  assert.equal(b.mount.movement,b.mount.speed/2);
  assert.ok(r.events.some(e=>e.message?.includes("venom ends")));
  run(mount);
  assert.equal(b.mount.hp,5);
  assert.equal(b.mount.riding,true);
});
test("a stable mount wakes after the original d4 hours, independently of venom expiry",()=>{
  for(const hours of [1,4]){
    const {pc,b}=mountedCleric();
    spiderKO(b,pc,hours);
    b.mount.wakeElapsedMs=300;
    const r=createResolver(()=>assert.fail());
    for(let i=1;i<600*hours;i++)mountedStart(b,pc,r);
    assert.equal(b.mount.hp,0);
    assert.equal(b.mount.wakeRounds,1);
    assert.equal(b.mount.wakeElapsedMs,300);
    assert.equal(!!b.mount.venom,hours===1);
    mountedStart(b,pc,r);
    assert.equal(b.mount.hp,1);
    assert.equal(b.resources.features["mount:damage:horse"],12);
    assert.equal(b.mounts[0].hp,1);
    assert.ok(!b.mount.stable&&!b.mount.wakeElapsedMs&&!b.mount.wakeRounds&&!b.mount.venom);
    mountedStart(b,pc,r);
    assert.equal(r.events.filter(e=>e.message?.includes("wakes")).length,1);
  }
});
test("further damage ends stable mount recovery, but zero damage leaves it and its wards intact",()=>{
  const {pc,b,run}=mountedCleric();
  run(beaconHorse);
  spiderKO(b,pc);
  const r=createResolver(()=>assert.fail());
  mountedHit(b,pc,r,0);
  assert.equal(b.mount.stable,true);
  assert.equal(b.frame.focus.spellName,"beacon of hope");
  mountedArea(b,pc,r,getSpellEffect("Fireball"),1,14,0);
  assert.equal(b.resources.features["mount:fallen:horse"],1);
  assert.ok(!b.mount.stable&&!b.mount.wakeRounds&&!b.mount.venom);
  assert.ok(!mountActor(b,true)&&!b.frame.focus);
  mountedHeal(b,pc,8);
  assert.equal(b.mount.hp,0);
});
test("massive venom damage kills at the exact maximum and a lethal piercing hit rolls no venom",()=>{
  for(const damage of [13,14]){
    const {pc,b}=mountedCleric();
    mountedHit(b,pc,createResolver(()=>assert.fail()),12);
    const faces=damage===13?[1,6,7,1]:[1,7,7];
    mountedVenom(b,pc,createResolver(()=>faces.shift()));
    assert.equal(!!b.mount.stable,damage===13);
    assert.equal(!!b.resources.features["mount:fallen:horse"],damage===14);
  }
  const {pc,b}=mountedCleric();
  mountedHit(b,pc,createResolver(()=>assert.fail()),13);
  mountedVenom(b,pc,createResolver(()=>assert.fail()));
  assert.ok(!b.mount.stable&&!b.mount.venom);
});
test("a zero-HP mount excluded at rest start spends and reclaims no Hit Dice on waking",()=>{
  const {pc,b}=mountedCleric();
  spiderKO(b,pc,1);
  mountedHeal(b,pc,1);
  b.resources.features["mount:dice:horse"]=1;
  for(const long of [false,true]){
    restMounts(pc,b.resources,long,"2014",()=>assert.fail(),new Set(["horse"]));
    assert.equal(b.resources.features["mount:dice:horse"],1);
    assert.equal(b.resources.features["mount:damage:horse"],12);
  }
});

import {applyMountWard,mountWardKey} from "../server/mounted.ts";
const poisonWard=()=>({id:"protection_from_poison",source:"pc",name:"Protection from Poison",duration:600,spellLevel:2});
test("Protection from Poison gives only the protected mount advantage against venom and resists after the save",()=>{
  const {b,pc,run}=mountedCleric();
  pc.spells.prepared.push("Protection from Poison");
  run(onHorse("Protection from Poison",2));
  assert.deepEqual(pc.spells.slotsUsed,{2:1});
  assert.ok(mountActor(b).conditions.some(c=>c.id==="protection_from_poison"&&c.duration===600));
  const replay=JSON.parse(JSON.stringify(b));
  function check(state){
    const faces=[1,10,8,7,8];
    const r=createResolver(()=>faces.shift(),state.rules);
    mountedVenom(state,pc,r);
    // A DC 11 Constitution save unrelated to poison still rolls one d20.
    mountedSave(state,pc,r,"con",11,0);
    const tests=r.events.filter(e=>e.sides===20);
    assert.deepEqual(tests.map(e=>e.faces),[[1,10],[8]]);
    assert.match(tests[0].name,/Protection from Poison/);
    assert.doesNotMatch(tests[1].name,/Protection from Poison/);
    assert.equal(state.mount.hp,10); // 15 -> 7 from save -> 3 from resistance
    assert.equal(state.resources.features["mount:damage:horse"],3);
    assert.equal(state.frame.hp,50);
    return r.events;
  }
  assert.deepEqual(check(b),check(replay));
});
test("poison resistance alone never gives advantage against a poison damage area, and a save against poisoning does",()=>{
  for(const condition of [undefined,"poisoned"]){
    const {b,pc,run}=setup();
    run(mount);
    b.frame.conditions.push(poisonWard());
    applyMountWard(b,mountWardKey(b.mount.id),poisonWard());
    const spell={...getSpellEffect("Fireball"),save:"con",damage:{type:"poison",dice:2,sides:8},condition};
    const r=createResolver(()=>1,b.rules);
    friendlyArea(b,pc,r,spell,9,11,"test poison",at(1),()=>true);
    assert.deepEqual(r.events.filter(e=>e.sides===20).map(e=>e.faces.length),condition?[2,2]:[1,1]);
    assert.equal(b.frame.hp,46);
    assert.equal(b.mount.hp,9);
  }
});
test("Protection from Poison follows hero, recruit and summoned beast saves, never doubling resistance or advantage",()=>{
  const {b,pc,run}=setup();
  Object.assign(pc,{class:"druid",race:"dwarf",wis:18,spells:{prepared:["Conjure Animals"],slotsMax:{3:2},slotsUsed:{}}});
  run({kind:"cast",spell:"Conjure Animals",tier:3,beast:"polar_bear",center:at(1),target:"ground"},10);
  const npc=innParty(pc.level).find(n=>n.class==="Cleric"),id="companion-"+npc.id;
  const recruit={id,currentHp:npc.maxHp,temporaryHp:0,position:at(2),conditions:[]};
  b.frame.party.push(recruit);
  b.initiative.combatants.push({...recruit,name:npc.name,type:"companion",maxHp:npc.maxHp,isActive:true});
  for(const a of [...b.frame.party,b.frame]){
    a.conditions.push(poisonWard());
    const before=a.currentHp??a.hp;
    const r=createResolver(n=>n===20?1:8,b.rules);
    spiderVenom(b,pc,a.id??"player",r);
    assert.equal((a.currentHp??a.hp),before-8);
    assert.equal(r.events.find(e=>e.sides===20).faces.length,2);
    assert.match(r.events.find(e=>e.sides===20).name,/Protection from Poison/);
    assert.equal(r.events.filter(e=>e.name?.includes("concentration")).every(e=>e.faces.length===1),true);
  }
});
test("poisonous attacks use the recipient's own live ward without adding any saves",()=>{
  for(const duration of [0,600]){
    const {b,pc,run}=setup();
    run(mount);
    applyMountWard(b,mountWardKey(b.mount.id),{...poisonWard(),duration});
    b.monsters[0].template="echo-spider-queen";
    b.frame.enemies[0].position=at(3);
    const r=createResolver(n=>n===20?12:4,b.rules);
    monsterAttack(b,pc,b.frame.enemies[0],mountActor(b),{name:"Poisonous Spit",toHit:6,damage:"2d6+3",
      damageType:"poison",range:{type:"ranged",normal:30}},r);
    assert.equal(b.mount.hp,duration?8:2);
    assert.ok(!r.events.some(e=>e.kind==="save"));
    assert.equal(r.events.find(e=>e.sides===20).faces.length,1);
  }
});

const protectMount=id=>({kind:"feature",id:"protect:"+id});
function shieldRider(feat=false){
  const state=setup(),{b,pc,run}=state;
  b.position=at(1);
  b.frame.enemies[0].position=at(0);
  pc.inventory.push({id:"guard",name:"Shield",type:"shield",slot:"offHand",equipped:true});
  pc.classFeatures={fightingStyle:"Protection",feats:feat?["Mounted Combatant"]:[]};
  run(mount);
  return state;
}
test("Protection on a mount spends the rider's reaction before an opportunity roll, even on a miss, and replays",()=>{
  const {pc,b,run}=shieldRider();
  assert.ok(b.features.some(o=>o.id==="protect:"+mountId&&o.cost==="Free"&&!o.reason));
  run(protectMount(mountId));
  assert.equal(b.protect,mountId);
  assert.ok(!b.reacted&&!b.frame.action&&!b.frame.bonus);
  const replay=JSON.parse(JSON.stringify(b));
  function ride(state){
    const faces=[20,1];
    const {events}=advanceBattle(state,terrain,pc,{kind:"move",to:at(3)},n=>{
      assert.equal(state.reacted,true);
      assert.equal(n,20);
      return faces.shift();
    });
    assert.deepEqual(faces,[]);
    assert.ok(events.some(e=>e.kind==="reaction"&&e.message.includes("Protection")));
    assert.ok(events.some(e=>e.kind==="attack"&&e.message.includes("MISS")));
    assert.equal(state.mount.hp,13);
    assert.deepEqual(state.mount.position,at(3));
    assert.deepEqual(state.spentReactions,["e"]);
    return events;
  }
  assert.deepEqual(ride(b),ride(replay));
  run({kind:"end"});
  const {events}=run({kind:"advance"},1);
  assert.ok(!events.some(e=>e.kind==="reaction"&&e.message.includes("Protection")));
  assert.equal(b.phase,"player");
  assert.equal(b.reacted,false);
  assert.equal(b.protect,mountId);
  run(protectMount("off"));
  assert.equal(b.protect,undefined);
});
test("Mounted Combatant redirects before Protection. A rider cannot protect their own redirected attack",()=>{
  const {pc,b,run}=shieldRider(true);
  run(protectMount("any"));
  const r=createResolver(()=>1,b.rules);
  const attack=()=>monsterAttack(b,pc,b.frame.enemies[0],mountActor(b),MONSTER_REGISTRY.goblin.attacks[0],r);
  attack();
  assert.ok(r.events.some(e=>e.message?.includes("redirected")));
  assert.ok(!b.reacted);
  run(redirect(false));
  attack();
  attack();
  assert.deepEqual(r.events.filter(e=>e.sides===20).map(e=>e.faces.length),[1,2,1]);
  assert.equal(r.events.filter(e=>e.kind==="reaction"&&e.message.includes("Protection")).length,1);
});
test("a spent Protection reaction leaves no safe dismount and the policy expires when the mount falls",()=>{
  const {b,run}=shieldRider();
  run(protectMount(mountId));
  const {events}=run({kind:"move",to:at(3)},20);
  assert.ok(b.reacted&&!b.mount.riding&&!b.mount.hp);
  assert.ok(b.frame.conditions.some(c=>c.id==="prone"));
  assert.ok(!events.some(e=>e.message==="Dismounted safely"));
  assert.equal(b.protect,undefined);
  assert.throws(()=>run(protectMount(mountId)));
});
test("Protection does not affect saving throws and checks a parked mount's distance on each attack",()=>{
  const {pc,b,run}=shieldRider();
  run(protectMount(mountId));
  mountedStart(b);
  run({kind:"dismount"});
  const r=createResolver(()=>1,b.rules);
  mountedArea(b,pc,r,getSpellEffect("Fireball"),1,15,0);
  assert.equal(r.events[0].faces.length,1);
  assert.ok(!b.reacted);
  const attack=()=>monsterAttack(b,pc,b.frame.enemies[0],mountActor(b),MONSTER_REGISTRY.goblin.attacks[0],r);
  b.position=at(3);
  attack();
  assert.ok(!b.reacted);
  b.position=at(2);
  attack();
  assert.equal(b.reacted,true);
  assert.deepEqual(r.events.filter(e=>e.sides===20).map(e=>e.faces.length),[1,1,2]);
});

test("controlled mounted transit uses the mount's size and charges its budget",()=>{
  const {pc,b,run}=setup();
  b.frame.enemies[0].position=at(1);
  b.frame.enemies[0].conditions=[{id:"stunned",name:"Stunned",duration:-1,source:"test"}];
  b.frame.party.push({id:"companion-thrain-ironforge",position:at(2),currentHp:20,conditions:[],temporaryHp:0});
  run(mount);
  assert.equal(b.moveOptions["1,0"],undefined);
  assert.equal(b.moveOptions["2,0"],undefined);
  assert.equal(b.moveOptions["3,0"],25);
  assert.throws(()=>run({kind:"move",to:at(2)}),/Blocked route/);
  run({kind:"move",to:at(3)});
  assert.deepEqual(b.position,at(3));
  assert.deepEqual(b.mount.position,at(3));
  assert.equal(b.mount.movement,25);
  assert.equal(b.mount.personal,15);
  assert.ok(!b.frame.action&&!b.mount.action);

  // A Medium pony cannot cross the similarly sized goblin even if the
  // rider is a Halfling who would have a different rule on foot.
  const pony=setup();
  pony.pc.race="Halfling";
  pony.b.frame.enemies[0].position=at(1);
  pony.run({kind:"mount",id:"pony"});
  assert.throws(()=>pony.run({kind:"move",to:at(2)}),/Blocked route/);
});

test("a falling controlled mount and rider leave an occupied transit hex without repeating damage or cost",()=>{
  const {pc,b,run}=setup();
  b.frame.party.push({id:"companion-thrain-ironforge",position:at(1),currentHp:20,conditions:[],temporaryHp:0});
  b.frame.enemies[0].position={q:1,r:-1};
  b.monsters[0].template="wolf";
  run(mount);
  const saved=JSON.parse(JSON.stringify(b));
  const cross=state=>{
    const faces=[12,1,1,1];
    const result=advanceBattle(state,terrain,pc,{kind:"move",to:at(2)},()=>faces.shift()??1);
    assert.ok(!state.mount.riding);
    assert.deepEqual(state.position,at(0));
    assert.deepEqual(state.mount.position,at(0));
    assert.deepEqual(state.frame.party[0].position,at(1));
    assert.equal(state.mount.movement,10);
    assert.equal(state.movement,15);
    assert.equal(state.walkMountId,undefined);
    assert.equal(result.events.filter(e=>e.message?.includes("Opportunity attack")).length,1);
    assert.equal(result.events.filter(e=>e.message?.includes("Movement stopped in an occupied space")).length,1);
    return result;
  };
  assert.deepEqual(JSON.parse(JSON.stringify(cross(saved))),JSON.parse(JSON.stringify(cross(b))));
});

test("2014 Mounted Combatant gives melee spell attacks advantage against smaller creatures only",()=>{
  for(const [spell,feat,monster,mounted,expected] of [
    ["Shocking Grasp",true,"goblin",true,2],
    ["Shocking Grasp",false,"goblin",true,1],
    ["Shocking Grasp",true,"ogre",true,1],
    ["Shocking Grasp",true,"goblin",false,1],
    ["Fire Bolt",true,"goblin",true,1]
  ]){
    const {b,pc,run}=setup();
    pc.class="wizard";
    pc.int=16;
    pc.spells={cantripsKnown:[spell]};
    if(feat)pc.classFeatures={feats:["Mounted Combatant"]};
    b.monsters[0].template=monster;
    b.frame.enemies[0].position=at(spell==="Fire Bolt"?2:1);
    if(mounted)run(mount);
    const receipt=run({kind:"cast",spell,tier:0,target:"e"},12);
    const attack=receipt.events.find(event=>event.kind==="roll"&&event.sides===20);
    assert.equal(attack.faces.length,expected,JSON.stringify({spell,feat,monster,mounted}));
    assert.equal(attack.name.includes("Mounted Combatant"),expected===2);
  }
});

test("the rider's Spiritual Weapon and Flurry of Blows get the melee benefit",()=>{
  const cleric=setup();
  cleric.pc.class="cleric";
  cleric.pc.wis=18;
  cleric.pc.spells={prepared:["Spiritual Weapon"],slotsUsed:{}};
  cleric.pc.classFeatures={feats:["Mounted Combatant"]};
  cleric.b.frame.enemies[0].position=at(4);
  cleric.run(mount);
  const weapon=cleric.run({kind:"cast",spell:"Spiritual Weapon",tier:2,center:at(3),target:"e"},12);
  assert.equal(weapon.events.find(event=>event.kind==="roll"&&event.sides===20)?.faces.length,2);

  const monk=setup();
  monk.pc.class="monk";
  monk.pc.classFeatures={feats:["Mounted Combatant"]};
  monk.b.frame.enemies[0].position=at(1);
  monk.run(mount);
  monk.run({kind:"strike",target:"e"},12);
  monk.run({kind:"strike",target:"e"},12);
  const unarmed=monk.run({kind:"feature",id:"primal:flurry:e"},12);
  assert.equal(unarmed.events.find(event=>event.kind==="roll"&&event.sides===20)?.faces.length,2);
});

test("2014 independent mount keeps its own initiative, position and attacks through reload",()=>{
  const {pc,b,run}=setup();
  b.initiative.combatants[0].initiative=22;
  b.initiative.combatants[1].initiative=8;
  b.frame.enemies[0].position=at(5);
  const added=run({...mount,independent:true},12);
  assert.equal(b.mount.independent,true);
  assert.deepEqual(b.moveOptions,{});
  assert.equal(b.movement,15);
  assert.equal(b.mount.movement,0);
  assert.equal(added.events.filter(e=>e.name==="Riding Horse · Initiative").length,1);
  assert.deepEqual(b.initiative.combatants.map(a=>a.id),["player","inn-mount","e"]);
  assert.throws(()=>run({kind:"move",to:at(1)}),/independent mount/i);
  assert.throws(()=>run(order("dodge")),/independent mount/i);
  b.spentReactions=["inn-mount"];
  run({kind:"end"});
  assert.equal(b.initiative.combatants[b.initiative.currentIndex].id,"inn-mount");
  assert.deepEqual(b.spentReactions,["inn-mount"]);
  const restored=JSON.parse(JSON.stringify(b));
  const advance=state=>advanceBattle(state,terrain,pc,{kind:"advance"},s=>s===20?12:2);
  assert.deepEqual(JSON.parse(JSON.stringify(advance(restored))),JSON.parse(JSON.stringify(advance(b))));
  assert.equal(restored.mount.movement,20);
  assert.equal(restored.movement,15);
  assert.deepEqual(restored.position,at(4));
  assert.deepEqual(restored.mount.position,at(4));
  assert.equal(restored.mount.action,"attack");
  assert.equal(restored.frame.enemies[0].currentHp,53);
  assert.deepEqual(restored.spentReactions,[]);
  assert.equal(restored.initiative.combatants[restored.initiative.currentIndex].id,"e");
});

test("a faster independent creature waits until next round and keeps its place upon dismount",()=>{
  const {b,run}=setup();
  b.initiative.combatants[0].initiative=15;
  b.initiative.combatants[1].initiative=8;
  b.frame.enemies[0].conditions=[{id:"stunned",duration:-1,name:"Stunned"}];
  run({...mount,independent:true},20);
  assert.deepEqual(b.initiative.combatants.map(a=>a.id),["inn-mount","player","e"]);
  assert.equal(b.initiative.currentIndex,1);
  assert.equal(b.initiative.combatants[0].hasActed,true);
  run({kind:"end"});
  assert.equal(b.initiative.combatants[b.initiative.currentIndex].id,"e");
  run({kind:"advance"},10);
  assert.equal(b.round,2);
  assert.equal(b.initiative.combatants[b.initiative.currentIndex].id,"inn-mount");
  run({kind:"advance"},10);
  assert.equal(b.initiative.combatants[b.initiative.currentIndex].id,"player");
  run({kind:"dismount"});
  assert.equal(b.mount.riding,false);
  assert.equal(b.movement,15);
  const parked={...b.mount.position};
  assert.equal(b.initiative.combatants[0].position.q,parked.q);
  run({kind:"end"});
  run({kind:"advance"},10);
  run({kind:"advance"},10);
  assert.equal(b.mount.riding,false);
  assert.notDeepEqual(b.mount.position,parked);
  assert.equal(b.initiative.combatants.filter(a=>a.id==="inn-mount").length,1);
});

test("independent mount turn owns exposure to persistent damage while carrying its rider",()=>{
  const {b,run}=setup();
  b.initiative.combatants[0].initiative=22;
  b.initiative.combatants[1].initiative=8;
  b.frame.enemies[0].position=at(4);
  b.frame.enemies[0].conditions=[{id:"stunned",duration:-1,name:"Stunned"}];
  run({...mount,independent:true},18);
  b.frame.focus={spellName:"cloud of daggers",spellLevel:2,roundsCast:0};
  b.spellZone={name:"cloud of daggers",center:at(0),tier:2,dc:12,rounds:10,entered:[],turn:"1:player"};
  run({kind:"end"});
  const turn=run({kind:"advance"},1);
  assert.equal(turn.events.filter(e=>e.name==="cloud of daggers").length,1);
  assert.equal(b.mount.hp,9);
  assert.equal(b.frame.hp,50);
  assert.deepEqual(b.position,at(3));
});

test("an independent warhorse charges on a straight 20-foot approach and spends its own bonus action",()=>{
  for(const [distance,charge] of [[4,false],[5,true]]){
    const {pc,b,run}=setup();
    pc.inventory.push({id:"warhorse",name:"Warhorse"});
    b.initiative.combatants[0].initiative=22;
    b.initiative.combatants[1].initiative=8;
    b.frame.enemies[0].position=at(distance);
    run({kind:"mount",id:"warhorse",independent:true},12);
    run({kind:"end"});
    const faces=charge?[13,2,2,1,13,13,2,2]:[13,2,2];
    const events=advanceBattle(b,terrain,pc,{kind:"advance"},()=>faces.shift()??1).events;
    assert.equal(faces.length,0);
    assert.equal(b.mount.movement,(distance-1)*5);
    assert.equal(b.frame.enemies[0].currentHp,charge?44:52);
    assert.equal(b.frame.enemies[0].conditions.some(c=>c.id==="prone"),charge);
    assert.equal(events.some(e=>e.message?.includes("bonus Hooves")),charge);
    assert.equal(b.frame.bonus,false);
  }
});

test("remounting an established independent mount spends rider movement and keeps its action",()=>{
  const {b,run}=setup();
  run({...mount,independent:true},12);
  b.mount.riding=false;
  b.mount.changed=false;
  b.mount.position=at(1);
  b.mount.movement=25;
  b.mount.action="dodge";
  b.movement=5;
  const receipt=run(mount,12);
  assert.equal(receipt.events.some(e=>e.name?.endsWith("Initiative")),false);
  assert.equal(b.mount.independent,true);
  assert.equal(b.mount.riding,true);
  assert.equal(b.mount.action,"dodge");
  assert.equal(b.mount.movement,25);
  assert.equal(b.movement,20);
  assert.deepEqual(b.position,at(1));
  assert.equal(b.initiative.combatants.filter(a=>a.id==="inn-mount").length,1);
});

function independentDeparture({mountHp=13,shield=false,mountedCombatant=false}={}){
  const {pc,b,run}=setup();
  if(mountedCombatant)pc.classFeatures={feats:["Mounted Combatant"]};
  if(shield){
    pc.class="wizard";
    pc.spells={prepared:["Shield"],slotsMax:{1:1},slotsUsed:{}};
  }
  b.position=at(1);
  const [watcher]=b.frame.enemies;
  watcher.position=at(0);
  watcher.conditions=[{id:"invisibility",name:"Invisibility",duration:-1}];
  b.frame.enemies.push({id:"prey",position:at(5),conditions:[],currentHp:60,temporaryHp:0});
  b.monsters.push({...b.monsters[0],id:"prey",name:"Distant Goblin"});
  b.initiative.combatants[0].initiative=22;
  b.initiative.combatants[1].initiative=8;
  b.initiative.combatants.push({id:"prey",name:"Distant Goblin",type:"enemy",initiative:6,isActive:true});
  run({...mount,independent:true},12);
  b.mount.hp=mountHp;
  run({kind:"end"});
  return {pc,b};
}

test("an independent mount can provoke and take the opportunity hit before its edge",()=>{
  for(const falls of [false,true]){
    const {pc,b}=independentDeparture({mountHp:falls?4:13});
    const {events}=advanceBattle(b,terrain,pc,{kind:"advance"},s=>s===20?10:Math.min(s,6));
    assert.equal(events.filter(e=>e.message?.includes("Opportunity attack")).length,1);
    assert.equal(b.mount.hp,falls?0:5);
    assert.equal(b.frame.hp,50);
    assert.equal(b.mount.riding,!falls);
    assert.deepEqual(b.spentReactions,["e"]);
    assert.deepEqual(b.position,at(falls?1:4));
    assert.deepEqual(b.mount.position,b.position);
    assert.equal(b.mount.movement,falls?0:15);
    assert.equal(events.some(e=>e.name?.includes("Hooves")),!falls);
    assert.equal(b.resources.features["mount:damage:horse"],falls?13:8);
    assert.equal(b.resources.features["mount:fallen:horse"],falls?1:undefined);
    assert.ok(!b.mountWalk);
  }
});

test("an enemy can choose a weaker visible rider but cannot provoke from the rider alone",()=>{
  for(const invisibleMount of [false,true]){
    const {pc,b}=independentDeparture();
    b.frame.hp=10;
    if(invisibleMount)b.mountWards=[{id:"mount:horse",conditions:[
      {id:"invisibility",name:"Invisibility",duration:-1,source:pc.id},
    ]}];
    const {events}=advanceBattle(b,terrain,pc,{kind:"advance"},s=>s===20?10:2);
    assert.equal(events.filter(e=>e.message?.includes("Opportunity attack")).length,invisibleMount?0:1);
    assert.equal(b.frame.hp,invisibleMount?10:6);
    assert.equal(b.mount.hp,13);
    assert.deepEqual(b.mount.position,at(4));
    assert.deepEqual(b.spentReactions??[],invisibleMount?[]:["e"]);
  }
});

test("Mounted Combatant redirects an independent departure hit, then Shield resumes exactly once after reload",()=>{
  const {pc,b}=independentDeparture({shield:true,mountedCombatant:true});
  const {events}=advanceBattle(b,terrain,pc,{kind:"advance"},s=>s===20?10:1);
  assert.equal(b.phase,"reaction");
  assert.equal(b.pending.shield,1);
  assert.equal(b.pending.attackerId,"e");
  assert.equal(b.initiative.combatants[b.initiative.currentIndex].id,"inn-mount");
  assert.equal(b.mount.movement,0);
  assert.equal(b.frame.hp,50);
  assert.equal(b.mount.hp,13);
  assert.deepEqual(b.mountWalk.path,[at(2),at(3),at(4)]);
  assert.deepEqual(b.position,at(1));
  assert.deepEqual(b.spentReactions,["e"]);
  assert.ok(events.some(e=>e.message?.includes("redirected to rider")));
  const restored=JSON.parse(JSON.stringify(b)),restoredPc=structuredClone(pc);
  const resolve=(state,character)=>advanceBattle(state,terrain,character,{kind:"react",choice:"shield"},()=>{
    assert.equal(state.mount.position.q,4,"the opportunity attack rerolled before the mount moved");
    return 1;
  });
  assert.deepEqual(JSON.parse(JSON.stringify(resolve(restored,restoredPc))),JSON.parse(JSON.stringify(resolve(b,pc))));
  assert.equal(restored.phase,"others");
  assert.deepEqual(restored.position,at(4));
  assert.deepEqual(restored.mount.position,at(4));
  assert.equal(restored.mount.movement,15);
  assert.equal(restored.movement,15);
  assert.equal(restored.frame.hp,50);
  assert.equal(restoredPc.spells.slotsUsed[1],1);
  assert.equal(restored.initiative.combatants[restored.initiative.currentIndex].id,"e");
  assert.ok(!restored.mountWalk);
});
