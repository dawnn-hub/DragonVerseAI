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
