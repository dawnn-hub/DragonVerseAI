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
