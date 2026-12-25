import assert from "node:assert/strict";
import test from "node:test";
import {recipientOptions} from "../client/src/lib/innRecipients.ts";
import {advanceBattle} from "../server/battleEngine.ts";
import {dispel,dispelTargets} from "../server/dispel.ts";
import {carryEffects,enterEffects,enterFocus,leaveEffects} from "../server/innOngoing.ts";
import {featureOptions} from "../server/innFeatures.ts";
import {playerMoveOptions} from "../server/innMovement.ts";
import {mountActor} from "../server/mounted.ts";
import {spendMountFreedom} from "../server/innFreedom.ts";
import {castZone} from "../server/spellZones.ts";
import {enterSummons,leaveSummons} from "../server/summonTravel.ts";
import {summonTurn} from "../server/summons.ts";
import {restrain} from "../server/zoneRestraints.ts";
import {hourMs} from "../shared/expedition.ts";
import {currentSpeed} from "../shared/rulesEngine/battle.ts";
import {active,cannotAct,createResolver} from "../shared/rulesEngine/resolution.ts";

const noRoll=()=>assert.fail("Unexpected roll");
const at=(q,r=0)=>({q,r});
const terrain={"0,0":5,"1,0":10,"2,0":10,"3,0":10,"4,0":10,"5,0":10,"6,0":10,"7,0":10,"8,0":5};
const recruit="companion-thrain-ironforge";
const cast=(target="player",tier=4)=>({kind:"cast",spell:"Freedom of Movement",target,tier});
const freedom=(duration=600,spellLevel=4)=>({id:"freedom_of_movement",name:"Freedom of Movement",source:"pc",duration,spellLevel});
const status=(id,name,source,spellLevel)=>({id,name,source,spellLevel,duration:-1});
function setup(){
  const hero={id:"pc",name:"Ava",class:"cleric",race:"human",level:8,str:10,dex:10,con:10,int:12,wis:18,cha:10,inventory:[],
    spells:{prepared:["Freedom of Movement"],slotsUsed:{}}};
  const ally={id:recruit,position:at(0,1),currentHp:28,temporaryHp:0,conditions:[]};
  const enemy={id:"g",position:at(8),currentHp:18,temporaryHp:0,conditions:[]};
  const b={id:"battle",phase:"player",revision:0,round:1,rules:{edition:"2014",flanking:false,autoDodge:false},levels:[8],
    position:at(0),speed:30,slots:0,movement:0,maxHp:50,monsters:[{id:"g",name:"Ghoul",template:"ghoul",ac:12,maxHp:18}],
    partyResources:{[recruit]:{used:{},wind:false}},
    frame:{hp:35,temp:7,party:[ally],enemies:[enemy],conditions:[],action:false,bonus:false},
    initiative:{currentIndex:0,combatants:[
      {id:"player",name:hero.name,type:"player",initiative:20,isActive:true,currentHp:35,maxHp:50},
      {id:recruit,name:"Thrain",type:"companion",initiative:14,isActive:true,currentHp:28,maxHp:28},
      {id:"g",name:"Ghoul",type:"enemy",initiative:10,isActive:true,currentHp:18,maxHp:18}
    ]}};
  return {hero,ally,enemy,b,run:(command,die=noRoll)=>advanceBattle(b,terrain,hero,command,die)};
}

test("Freedom of Movement uses one eligible slot, offers a single recruit, and does not dismiss concentration",()=>{
  const {hero,b,ally,run}=setup();
  b.frame.focus={spellName:"bless",spellLevel:1,roundsCast:0};
  b.frame.conditions.push({id:"bless",name:"Bless",source:hero.id,duration:10,spellLevel:1});
  const options=recipientOptions(b,cast());
  assert.equal(options.range,5);
  assert.equal(options.single,true);
  assert.equal(options.recipients.find(a=>a.id===ally.id).reason,"");
  run(cast(ally.id));
  assert.deepEqual(hero.spells.slotsUsed,{4:1});
  assert.equal(b.frame.action,true);
  assert.deepEqual(b.frame.focus,{spellName:"bless",spellLevel:1,roundsCast:0});
  assert.ok(active(ally.conditions).has("freedom_of_movement"));
  assert.ok(!active(b.frame.conditions).has("freedom_of_movement"));
  assert.equal(b.frame.temp,7);
});

test("invalid range, dead recipients, total cover, forged sources and 2024 never spend the cast",()=>{
  for(const kind of ["range","dead","cover","class","preview","extra target"]){
    const {hero,b,ally,run}=setup();
    let command=cast(ally.id);
    if(kind==="range")ally.position=at(2,1);
    if(kind==="dead")b.deathSaves={[ally.id]:{dead:true,failures:3}};
    if(kind==="cover"){
      b.frame.focus={spellName:"wall of force",spellLevel:5,roundsCast:0};
      b.spellZone={name:"wall of force",tier:5,dc:0,rounds:20,center:at(0,2),entered:[],wall:{shape:"sphere",radius:5}};
    }
    if(kind==="class")hero.class="wizard";
    if(kind==="preview")b.rules.edition="2024";
    if(kind==="extra target")command={...command,targets:[ally.id,"player"]};
    assert.throws(()=>run(command),RangeError,kind);
    assert.deepEqual(hero.spells.slotsUsed,{},kind);
    assert.equal(b.frame.action,false,kind);
  }
});

test("Freedom of Movement protects against ongoing magical bindings and the speed part of Slow",()=>{
  const {b}=setup();
  const slow=status("slow","Slow","mage",3);
  const hold=status("hold_person","Hold Person","mage",2);
  const entangle=status("restrained","entangle","inn-zone",1);
  const ghoul=status("paralyzed","Paralyzed","Ghoul claws");
  b.frame.conditions=[slow,hold,entangle];
  assert.equal(currentSpeed(b),15);
  assert.ok(cannotAct(active(b.frame.conditions)));
  b.frame.conditions.push(freedom());
  assert.equal(currentSpeed(b),30);
  assert.ok(!cannotAct(active(b.frame.conditions)));
  assert.ok(!active(b.frame.conditions).has("restrained"));
  assert.ok(active(b.frame.conditions).has("slow"));
  assert.equal(b.frame.conditions.length,4);
  b.frame.conditions.push(ghoul);
  assert.ok(cannotAct(active(b.frame.conditions)));
  b.frame.conditions.pop();
  b.frame.conditions.pop();
  assert.ok(cannotAct(active(b.frame.conditions)));
});

test("area Web skips the save for a protected creature without granting immunity to physical spider webbing",()=>{
  const {b,hero}=setup();
  b.frame.focus={spellName:"web",spellLevel:2,roundsCast:0};
  b.spellZone={name:"web",tier:2,dc:15,rounds:5,center:at(0),entered:[]};
  b.frame.conditions=[freedom(),status("restrained","Spider webbing","inn-spider-web")];
  restrain(b,hero,createResolver(noRoll),"player");
  assert.equal(b.frame.conditions.length,2);
  assert.ok(active(b.frame.conditions).has("restrained"));
});

test("routing and execution ignore difficult ground and shared hex cost, while crawling still costs movement",()=>{
  const {b,hero,ally,run}=setup();
  ally.position=at(1);
  assert.equal(playerMoveOptions(b,terrain,hero)["3,0"],30);
  run(cast());
  assert.equal(playerMoveOptions(b,terrain,hero)["3,0"],15);
  assert.equal(playerMoveOptions(b,terrain,hero)["1,0"],undefined);
  assert.equal(playerMoveOptions(b,terrain,hero)["6,0"],30);
  run({kind:"move",to:at(3)});
  assert.equal(b.movement,15);
  assert.deepEqual(b.position,at(3));
  b.frame.conditions.push(status("prone","Prone","ground"));
  assert.equal(playerMoveOptions(b,terrain,hero)["4,0"],10);
});

test("a physical grapple and spider web require five feet each, never consume the action, and cannot overdraft",()=>{
  const {b,hero,enemy,run}=setup();
  enemy.position=at(0,-1);
  b.frame.conditions=[freedom(),status("grappled","Grappled",enemy.id),status("restrained","Spider webbing","inn-spider-web")];
  b.webbing={player:{source:enemy.id,hp:5}};
  b.frame.action=true;
  b.movement=25;
  assert.ok(featureOptions(hero,b).some(f=>f.id==="freedom:web"&&!f.reason));
  run({kind:"feature",id:"freedom:web"});
  assert.equal(b.webbing,undefined);
  assert.equal(b.movement,30);
  assert.equal(b.frame.action,true);
  assert.ok(active(b.frame.conditions).has("grappled"));
  assert.throws(()=>run({kind:"feature",id:"freedom:grapple"}),/movement|unavailable/i);
  b.movement=20;
  run({kind:"feature",id:"freedom:grapple"});
  assert.equal(b.movement,25);
  assert.ok(!active(b.frame.conditions).has("grappled"));
});

test("overlapping spell receipts preserve exact timers, stable recipients and slot tiers for dispel",()=>{
  const {hero,b,ally}=setup();
  const now=10000;
  b.frame.conditions=[{...freedom(42,5),elapsedMs:1400}];
  ally.conditions=[freedom(2,4),freedom(600,4)];
  const ongoing=leaveEffects(b,hero,now);
  assert.deepEqual(ongoing,[
    {id:"freedom_of_movement",spellLevel:5,until:now+42*6000-1400},
    {id:"freedom_of_movement",spellLevel:4,until:now+12000,targets:[ally.id]},
    {id:"freedom_of_movement",spellLevel:4,until:now+hourMs,targets:[ally.id]}
  ]);
  const entering=enterEffects(hero,{hp:b.frame.hp,spent:0,ongoing},now+12001);
  b.frame.conditions=entering;
  ally.conditions=[];
  enterFocus(b,hero,entering);
  assert.equal(b.frame.conditions.length,1);
  assert.equal(b.frame.conditions[0].elapsedMs,1401);
  assert.equal(ally.conditions.length,1);
  assert.deepEqual(dispelTargets(b,hero).find(a=>a.id===ally.id).spells,["Freedom of Movement (level 4)"]);
  dispel(b,hero,ally.id,4,"cleric",createResolver(noRoll));
  assert.equal(ally.conditions.length,0);
  const vitals={hp:b.frame.hp,spent:0};
  carryEffects(vitals,{...vitals,ongoing},now+hourMs);
  assert.equal(vitals.ongoing,undefined);
});

test("a protected recruit pays movement for physical webbing and still takes its attack action",()=>{
  const {b,ally,enemy,run}=setup();
  b.phase="others";
  b.initiative.currentIndex=1;
  ally.currentHp=85;
  ally.conditions=[freedom(),status("restrained","Spider webbing","inn-spider-web")];
  b.webbing={[ally.id]:{source:enemy.id,hp:5}};
  enemy.position=at(1,0);
  const receipt=run({kind:"advance"},sides=>Math.min(16,sides));
  assert.equal(b.webbing,undefined);
  assert.ok(receipt.events.some(e=>e.message?.includes("escapes spider webbing")));
  assert.ok(receipt.events.some(e=>e.kind==="roll"&&e.name.includes("Warhammer")));
  assert.ok(!receipt.events.some(e=>e.name?.includes("break webbing")));
});

test("Freedom on the mount governs carrying costs and suppresses magical restraint, with independent ward timers",()=>{
  const {b,hero,run}=setup();
  hero.level=9;
  hero.inventory.push({id:"horse",name:"Riding Horse",quantity:1});
  run({kind:"mount",id:"horse"});
  assert.equal(playerMoveOptions(b,terrain,hero)["3,0"],30);
  // Use the real cast after the mount has already failed against Entangle.
  b.frame.focus={spellName:"entangle",spellLevel:1,roundsCast:0};
  b.spellZone={name:"entangle",tier:1,dc:15,rounds:10,center:b.position,entered:[],boundMount:true};
  assert.equal(currentSpeed(b),0);
  assert.equal(recipientOptions(b,cast()).recipients.find(a=>a.id==="inn-mount").reason,"");
  run(cast("inn-mount"));
  assert.deepEqual(hero.spells.slotsUsed,{4:1});
  assert.equal(b.frame.focus.spellName,"entangle");
  assert.equal(currentSpeed(b),60);
  assert.ok(!active(mountActor(b).conditions).has("restrained"));
  assert.equal(playerMoveOptions(b,terrain,hero)["3,0"],15);
  run({kind:"move",to:at(3)});
  assert.equal(b.mount.movement,15);
  assert.deepEqual(b.mount.position,at(3));
  assert.equal(active(b.frame.conditions).has("freedom_of_movement"),false);

  // A later non-concentration copy does not replace the first timer.
  b.frame.action=false;
  b.mountWards[0].conditions[0].duration=12;
  run(cast("inn-mount",5));
  const now=100000;
  const ongoing=leaveEffects(b,hero,now);
  assert.deepEqual(ongoing,[
    {id:"freedom_of_movement",spellLevel:4,until:now+72000,targets:["mount:horse"]},
    {id:"freedom_of_movement",spellLevel:5,until:now+hourMs,targets:["mount:horse"]},
  ]);
  b.mountWards=[];
  const arriving=enterEffects(hero,{hp:b.frame.hp,spent:0,ongoing},now+72001);
  b.frame.conditions=arriving;
  enterFocus(b,hero,arriving);
  assert.deepEqual(dispelTargets(b,hero).find(a=>a.id==="inn-mount").spells,["Freedom of Movement (level 5)"]);
  assert.equal(b.frame.conditions.length,0);
});

test("The mounted spell skips new magical bindings, but freeing physical webbing spends mount movement",()=>{
  const {b,hero,run}=setup();
  hero.inventory.push({id:"horse",name:"Riding Horse",quantity:1});
  run({kind:"mount",id:"horse"});
  run(cast("inn-mount"));
  const r=createResolver(sides=>sides);
  b.frame.focus={spellName:"entangle",spellLevel:1,roundsCast:0};
  castZone(b,hero,r,"entangle",1,15,at(1),10);
  assert.equal(b.spellZone.boundMount,undefined);
  assert.ok(!r.events.some(e=>e.name?.includes("Riding Horse")));
  b.webbing={"inn-mount":{source:"g",hp:5}};
  b.mount.movement=b.movement=56;
  assert.ok(featureOptions(hero,b).find(f=>f.id==="freedom:mount-web").reason);
  assert.throws(()=>run({kind:"feature",id:"freedom:mount-web"}),/movement/i);
  assert.ok(b.webbing["inn-mount"]);
  b.mount.movement=b.movement=55;
  assert.equal(currentSpeed(b),0);
  run({kind:"feature",id:"freedom:mount-web"});
  assert.equal(b.webbing,undefined);
  assert.equal(b.movement,60);
  assert.equal(b.mount.movement,60);
  assert.equal(b.mount.personal,15);
  assert.equal(b.frame.action,true);
});

test("An independent mount can pay its own movement to escape without spending its rider's movement",()=>{
  const {b,hero,run}=setup();
  hero.inventory.push({id:"horse",name:"Riding Horse",quantity:1});
  run({kind:"mount",id:"horse",independent:true},()=>12);
  run(cast("inn-mount"));
  b.webbing={"inn-mount":{source:"g",hp:5}};
  assert.equal(featureOptions(hero,b).find(f=>f.id==="freedom:mount-web"),undefined);
  const events=[];
  assert.equal(spendMountFreedom(b,events),true);
  assert.equal(spendMountFreedom(b,events),false);
  assert.equal(b.movement,15);
  assert.equal(b.mount.movement,5);
  assert.equal(events.length,1);
});

test("A summoned spirit receives atomically recorded Freedom, retains it across travel, and escapes a physical restraint",()=>{
  const {b,hero,ally,enemy,run}=setup();
  const spirit=b.initiative.combatants[1];
  ally.id=spirit.id="summon-0-0";
  ally.currentHp=11;
  b.summons={ids:[ally.id],beast:"wolf",rounds:150,elapsedMs:2000,order:"auto"};
  b.frame.focus={spellName:"conjure animals",spellLevel:3,roundsCast:0};
  assert.equal(recipientOptions(b,cast()).recipients.find(a=>a.id===ally.id).reason,"");
  run(cast(ally.id));
  assert.equal(b.frame.focus.spellName,"conjure animals");
  assert.deepEqual(hero.spells.slotsUsed,{4:1});

  const start=400000;
  const pack=leaveSummons(b,start,hero.id);
  assert.equal(pack.members[0].conditions[0].duration,601);
  b.frame.party=[];
  b.initiative.combatants.splice(1,1);
  delete b.summons;
  delete b.frame.focus;
  const r=createResolver(sides=>Math.min(12,sides));
  enterSummons(b,terrain,pack,start+4000,r,undefined,hero.id);
  const returned=b.frame.party[0];
  assert.equal(returned.id,ally.id);
  assert.deepEqual(returned.conditions,[{...freedom(),elapsedMs:4000}]);
  returned.conditions.push(status("restrained","Spider webbing","inn-spider-web"));
  b.webbing={[returned.id]:{source:enemy.id,hp:5}};
  enemy.position=at(7);
  const before=enemy.currentHp;
  summonTurn(b,terrain,hero,returned,r,()=>true);
  assert.equal(b.webbing,undefined);
  assert.ok(r.events.some(e=>e.message?.includes("escapes spider webbing")));
  assert.ok(enemy.currentHp<before,"the difficult-terrain route leaves room for an attack");
});
