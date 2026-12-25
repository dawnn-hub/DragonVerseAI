// node --import tsx tests/battle.mjs
import assert from "node:assert/strict";
import {createBattle,advanceBattle} from "../server/battleEngine.ts";
import {route,setup,envelope} from "../shared/rulesEngine/battle.ts";
import {innParty} from "../shared/innParty.ts";
import {QUEST_TEMPLATES} from "../shared/innQuests.ts";
import {QuestOrchestrator} from "../client/src/lib/QuestOrchestrator.ts";
import {convertQuestTemplateToQuestBlock} from "../client/src/lib/questAdapter.ts";
const hero={name:"Lark",id:"lark",race:"human",class:"fighter",level:5,dex:18,str:10,con:16,
  activeQuests:[{questId:"spider-den"}],inventory:[{name:"Longbow",type:"weapon",equipped:true,damage:"1d8 piercing"}]};
const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(QUEST_TEMPLATES[0]),5,"road",[5]).getState();
const enc=plan.encounters[0];
const input=setup.parse({requestId:crypto.randomUUID(),quest:"spider-den",zone:plan.currentZoneDef.id,
  encounter:enc.id,salt:"road",origin:enc.hexPosition,levels:[5],hp:21,rules:{edition:"2014",flanking:false},party:[]});
const {battle:b,terrain,events}=createBattle(hero,input,()=>12);
const run=command=>advanceBattle(b,terrain,hero,command,()=>1);
while(b.phase!=="player")run({kind:"advance"});
assert.equal(events.length,b.initiative.combatants.length);
assert.deepEqual(b.monsters.map(m=>m.template),enc.enemies.map(e=>e.monsterId));
assert.equal(b.frame.hp,21);
const strike={kind:"strike",target:b.monsters[0].id};
assert.throws(()=>envelope.parse({commandId:crypto.randomUUID(),revision:b.revision,command:{...strike,ac:1}}));
assert.equal(run(strike).strike.remaining,1);
assert.equal(run(strike).strike.spent,true);
assert.throws(()=>run(strike));
run({kind:"end"});
assert.throws(()=>run(strike));
while(b.phase!=="player")run({kind:"advance"});
assert.equal(b.round,2);
assert.equal(b.slots,0);
run({kind:"dash"});
assert.throws(()=>run(strike));
assert.throws(()=>run({kind:"move",to:{q:800,r:100}}));
run({kind:"leave"});
assert.throws(()=>run({kind:"end"}));
const grid={"1,0":5,"2,0":5,"0,1":5,"1,1":10};
const path=route({q:0,r:0},{q:2,r:0},grid,[{q:1,r:0}],20);
assert.equal(path.cost,20);
assert.equal(route({q:0,r:0},{q:2,r:0},grid,[{q:1,r:0}],15),null);
console.log("Quest initiative, strike limits, turn phases, closed battles and weighted paths passed");

// No actor roll before a reaction is resolved may be repeated after reload.
const wizard={...hero,class:"wizard",spells:{prepared:["Shield"],slotsUsed:{},slotsMax:{"1":2}}};
const fight=createBattle(wizard,input,()=>10);
const state=fight.battle;
const attacker=state.frame.enemies[0];
attacker.position={q:1,r:0};
state.phase="others";
state.initiative.currentIndex=state.initiative.combatants.findIndex(t=>t.id===attacker.id);
const count=state.initiative.currentIndex;
const hit=advanceBattle(state,fight.terrain,wizard,{kind:"advance"},()=>10);
assert.equal(hit.phase,"reaction");
assert.equal(hit.events.filter(e=>e.kind==="roll").length,1);
const restored=JSON.parse(JSON.stringify(state));
assert.throws(()=>advanceBattle(restored,fight.terrain,wizard,{kind:"advance"},()=>1));
assert.throws(()=>advanceBattle(restored,fight.terrain,wizard,{kind:"react",choice:"dodge"},()=>1));
assert.throws(()=>envelope.parse({commandId:crypto.randomUUID(),revision:1,command:{kind:"ready",frame:restored.frame}}));
const shield=advanceBattle(restored,fight.terrain,wizard,{kind:"react",choice:"shield"},()=>assert.fail("rerolled"));
assert.equal(shield.events.filter(e=>e.kind==="roll").length,0);
assert.equal(restored.frame.hp,21);
assert.equal(wizard.spells.slotsUsed["1"],1);
assert.equal(restored.initiative.currentIndex,(count+1)%restored.initiative.combatants.length);
assert.throws(()=>advanceBattle(restored,fight.terrain,wizard,{kind:"react",choice:"shield"},()=>1));
const pass=advanceBattle(state,fight.terrain,wizard,{kind:"react",choice:"pass"},()=>1);
assert.ok(state.frame.hp<21);
// Passing resolves the spider's saving throw, never a second attack roll.
const postHitRolls=pass.events.filter(e=>e.kind==="roll"&&e.sides===20);
assert.equal(postHitRolls.length,1);
assert.match(postHitRolls[0].name,/Giant Spider venom save/);
console.log("Interrupt, reload, Shield, pass and single reaction passed");

// Optional integration check. Use a disposable development database.
if(process.env.TEST_ORIGIN){
  const url=process.env.TEST_ORIGIN+"/api/";
  let cookie="";
  async function call(path,body,status=200){
    const r=await fetch(url+path,{method:body?"POST":"GET",headers:{cookie,"Content-Type":"application/json","X-Forwarded-Proto":"https"},
      body:JSON.stringify(body)});
    cookie=r.headers.get("set-cookie")?.split(";")[0]??cookie;
    const data=await r.json();
    assert.equal(r.status,status,JSON.stringify(data).slice(0,200));
    return data;
  }
  await call("auth/register",{email:crypto.randomUUID()+"@example.org",password:crypto.randomUUID()});
  const {id}=await call("characters",{...hero,id:undefined,activeQuests:undefined});
  await call("characters/"+id+"/quests/accept",{questId:input.quest,name:"Spider Den",objectives:[{type:"kill",target:"Giant Spider",count:8}]});
  const base="threshold/"+id+"/battles";
  const start=await call(base,input);
  assert.deepEqual(start,await call(base,input));
  const path=base+"/"+start.battle.id;
  let revision=0;
  assert.equal((await call(base+"?quest=spider-den")).id,start.battle.id);
  let phase=start.battle.phase;
  while(phase!=="player"){
    const step=await call(path,{commandId:crypto.randomUUID(),revision,command:{kind:"advance"}});
    phase=step.phase;
    revision++;
  }
  const request={commandId:crypto.randomUUID(),revision,command:strike};
  const [a,b]=await Promise.all([call(path,request),call(path,request)]);
  assert.deepEqual(a,b);
  await call(path,{...request,commandId:crypto.randomUUID()},409);
  await call(path,{...request,command:{kind:"end"}},409);
  const read=await call(path);
  assert.equal(read.battle.revision,revision+1);
  assert.equal(read.battle.frame.enemies[0].currentHp,a.strike.hp);
  assert.equal(read.history.filter(h=>h.action==="strike").length,1);
  const rider=await call("characters",{...hero,id:undefined,name:"Ash",activeQuests:undefined});
  await call("characters/"+rider.id+"/quests/accept",{questId:input.quest,name:"Spider Den",objectives:[{type:"kill",target:"Giant Spider",count:8}]});
  const camp="threshold/"+rider.id;
  const npc=innParty(5).find(n=>n.class==="Wizard");
  const ally={...npc,id:"companion-"+npc.id,currentHp:1,used:{1:2}};
  const beginParty=(member)=>call(camp+"/battles",{...input,requestId:crypto.randomUUID(),party:[member]});
  const partyStart=await beginParty(ally);
  const retreat=async battle=>call(camp+"/battles/"+battle.id,{commandId:crypto.randomUUID(),revision:battle.revision,command:{kind:"leave"}});
  await retreat(partyStart.battle);
  const rest={requestId:crypto.randomUUID(),long:false,edition:"2014"};
  const [s1,s2]=await Promise.all([call(camp+"/rest",rest),call(camp+"/rest",rest)]);
  assert.deepEqual(s1,s2);
  const mage=s1.vitals.allies[ally.id];
  assert.equal(mage.spent,1);
  assert.equal(mage.used[1],2);
  assert.ok(mage.hp>1&&mage.hp<npc.maxHp);
  const stale=await beginParty({...ally,currentHp:npc.maxHp,used:{}});
  assert.equal(stale.battle.frame.party[0].currentHp,mage.hp);
  assert.equal(stale.battle.partyResources[ally.id].used[1],2);
  await retreat(stale.battle);
  const full=await call(camp+"/rest",{requestId:crypto.randomUUID(),long:true,edition:"2014"});
  assert.equal(full.vitals.allies[ally.id].hp,npc.maxHp);
  assert.equal(full.vitals.allies[ally.id].spent,0);
  assert.deepEqual(full.vitals.allies[ally.id].used,{});
  const joined=await beginParty(ally);
  assert.equal(joined.battle.frame.party[0].currentHp,npc.maxHp);
  assert.deepEqual(joined.battle.partyResources[ally.id].used,{});
  console.log("Companion HP, Hit Dice and slots survived concurrent rests, stale browser inputs and three generated encounter starts.");
  const bard=await call("characters",{...hero,id:undefined,class:"bard",name:"Rill",activeQuests:undefined,
    spells:{known:["Healing Word"],slotsMax:{1:4,2:3},slotsUsed:{}}});
  await call("characters/"+bard.id+"/quests/accept",{questId:input.quest,name:"Spider Den",objectives:[{type:"kill",target:"Giant Spider",count:8}]});
  const prefix="threshold/"+bard.id;
  const opening=await call(prefix+"/battles",{...input,requestId:crypto.randomUUID(),hp:15});
  const endpoint=prefix+"/battles/"+opening.battle.id;
  let step=opening.battle;
  while(step.phase!=="player"){
    step=(await call(endpoint,{commandId:crypto.randomUUID(),revision:step.revision,command:{kind:"advance"}})).battle;
  }
  const cast={commandId:crypto.randomUUID(),revision:step.revision,command:{kind:"cast",spell:"Healing Word",tier:2,target:"player"}};
  await call(endpoint,{...cast,command:{...cast.command,target:"missing"}},422);
  const [first,duplicate]=await Promise.all([call(endpoint,cast),call(endpoint,cast)]);
  assert.deepEqual(first,duplicate);
  assert.equal(first.battle.frame.bonus,true);
  assert.equal((await call(prefix)).character.spells.slotsUsed[2],1);
  assert.equal((await call(endpoint)).history.filter(h=>h.action==="cast").length,1);
  console.log("Concurrent spell replay with one persisted slot and receipt passed");
  console.log("Database start replay, concurrent strike, stale revision and journal passed");
}

const ally=innParty(5).find(c=>c.class==="Cleric");
const cleric="companion-"+ally.id;
const group=createBattle(hero,{...input,party:[{...ally,id:cleric,currentHp:ally.maxHp}]},()=>8);
const carried=createBattle(hero,{...input,party:[{...ally,id:cleric,currentHp:0,fallen:{successes:0,failures:0,stable:true}}]},()=>8);
assert.equal(carried.battle.deathSaves[cleric].stable,true);
assert.ok(carried.battle.frame.party[0].conditions.some(c=>c.id==="prone"));
const allies=group.battle;
allies.frame.hp=0;
allies.phase="others";
allies.initiative.currentIndex=allies.initiative.combatants.findIndex(t=>t.id===cleric);
allies.deathSaves={player:{failures:2,successes:0,stable:false,dead:false}};
advanceBattle(allies,group.terrain,hero,{kind:"advance"},()=>1);
assert.ok(allies.frame.hp>0);
assert.equal(allies.deathSaves.player,undefined);
assert.equal(allies.partyResources[cleric].used[1],1);
allies.phase="others";
allies.initiative.currentIndex=allies.initiative.combatants.findIndex(t=>t.id===cleric);
allies.frame.party[0].currentHp=0;
advanceBattle(allies,group.terrain,hero,{kind:"advance"},()=>1);
assert.equal(allies.deathSaves[cleric].failures,2);
const reload=JSON.parse(JSON.stringify(allies));
reload.phase="others";
reload.initiative.currentIndex=reload.initiative.combatants.findIndex(t=>t.id===cleric);
advanceBattle(reload,group.terrain,hero,{kind:"advance"},s=>s);
assert.ok(reload.frame.party[0].currentHp>0);
assert.equal(reload.deathSaves[cleric],undefined);
console.log("Companion rescue, saved spell usage and death saves passed");

// Clients can submit intent, never an updated frame or a damage total.
const castHero={...wizard,int:18,spells:{cantripsKnown:[{name:"Fire Bolt"}],known:["Hold Person"],
  prepared:["Magic Missile","Shield","Fireball","Healing Word","Bless","Hex","Scorching Ray","Cure Wounds"],
  slotsMax:{1:4,2:3,3:2},slotsUsed:{}}};
function fixture(){
  const pc=structuredClone(castHero);
  const {battle,terrain}=createBattle(pc,input,()=>12);
  while(battle.phase!=="player")advanceBattle(battle,terrain,pc,{kind:"advance"},()=>1);
  const f=battle.frame,enemy=f.enemies[0];
  f.hp=5;
  enemy.currentHp=60;
  enemy.position={q:3,r:0};
  const act=(cmd,die=()=>1)=>advanceBattle(battle,terrain,pc,cmd,die);
  const cast=(spell,tier,target=enemy.id,die)=>act({kind:"cast",spell,tier,target},die);
  return {pc,battle,f,enemy,act,cast};
}
{
  const {pc,f,enemy,cast}=fixture();
  assert.throws(()=>envelope.parse({commandId:crypto.randomUUID(),revision:0,command:{kind:"effects",frame:f}}));
  for(const args of [["Shield",1],["Hold Person",2],["Fireball",2],["Magic Missile",4],["Magic Missile",1,"bad"],["Fire Bolt",1]])
    assert.throws(()=>cast(...args),RangeError);
  assert.deepEqual(pc.spells.slotsUsed,{});
  assert.equal(f.action,false);
  const receipt=cast("Magic Missile",3);
  assert.equal(enemy.currentHp,50);
  assert.equal(receipt.battle.frame.action,true);
  assert.throws(()=>cast("Healing Word",1,"player"));
  assert.deepEqual(pc.spells.slotsUsed,{3:1});
}
{
  const {f,cast,pc}=fixture();
  cast("Healing Word",2,"player");
  assert.equal(f.hp,11);
  assert.equal(f.bonus,true);
  assert.throws(()=>cast("Magic Missile",1));
  cast("Fire Bolt",0);
  assert.deepEqual(pc.spells.slotsUsed,{2:1});
}
{
  const {f,cast,enemy}=fixture();
  cast("Hex",1);
  assert.equal(f.focus.spellName,"hex");
  cast("Fire Bolt",0,enemy.id,s=>s===20?19:1);
  assert.equal(enemy.currentHp,57);
}
{
  const {cast}=fixture();
  const receipt=cast("Scorching Ray",3);
  assert.equal(receipt.events.filter(e=>e.kind==="roll"&&e.sides===20).length,4);
}
{
  const {cast,enemy,battle}=fixture();
  battle.monsters[0].resistances=["fire"];
  cast("Fireball",3,enemy.id,s=>s===20?20:2);
  assert.equal(enemy.currentHp,56);
}
{
  const {act,f,pc,battle}=fixture();
  pc.class="fighter";
  pc.inventory=[{name:"Potion of Healing",quantity:2}];
  act({kind:"ability",name:"Second Wind"});
  assert.equal(battle.resources.wind,true);
  assert.equal(f.hp,11);
  act({kind:"drink",name:"Potion of Healing"});
  assert.equal(f.hp,15);
  assert.equal(pc.inventory[0].quantity,1);
  assert.throws(()=>act({kind:"ability",name:"Dodge"}));
}
console.log("Spell validation, upcasting, bonus spells, Hex, rays, saves, resources and potions passed");
{
  const pc=structuredClone(castHero);
  const {battle,terrain}=createBattle(pc,{...input,party:[{...ally,id:cleric,currentHp:1}]},()=>8);
  battle.phase="player";
  const npc=battle.frame.party[0];
  npc.currentHp=0;
  battle.deathSaves={[cleric]:{failures:1,successes:0,stable:false}};
  const heal={kind:"cast",spell:"Cure Wounds",tier:2,target:cleric};
  npc.position={q:4,r:0};
  assert.throws(()=>advanceBattle(battle,terrain,pc,heal,()=>1),RangeError);
  assert.deepEqual(pc.spells.slotsUsed,{});
  npc.position={q:1,r:0};
  advanceBattle(battle,terrain,pc,heal,()=>1);
  assert.equal(npc.currentHp,6);
  assert.equal(battle.deathSaves[cleric],undefined);
  console.log("Touch range and downed companion healing passed");
}

// A lone adventurer's turn must still start when everyone is down.
function downed(){
  const {battle,terrain}=createBattle(hero,input,()=>10);
  battle.frame.hp=0;
  battle.frame.conditions=[{id:"prone",name:"Prone",duration:-1,source:"fall"}];
  const actors=battle.initiative.combatants;
  battle.phase="others";
  battle.initiative.currentIndex=(actors.findIndex(t=>t.id==="player")+actors.length-1)%actors.length;
  const advance=face=>advanceBattle(battle,terrain,hero,{kind:"advance"},s=>s===20?face:1);
  return {battle,advance,terrain};
}
{
  const {battle,advance,terrain}=downed();
  assert.equal(advance(20).phase,"player");
  assert.equal(battle.frame.hp,1);
  assert.equal(battle.movement,0);
  assert.ok(battle.frame.conditions.some(c=>c.id==="prone"));
  assert.equal(battle.deathSaves.player,undefined);
  advanceBattle(battle,terrain,hero,{kind:"stand"},()=>assert.fail("Standing rolled"));
  assert.equal(battle.movement,15);
}
{
  const {battle,advance,terrain}=downed();
  battle.frame.conditions.push({id:"bless",duration:10,source:"ally",name:"Bless"});
  advance(9);
  assert.equal(battle.deathSaves.player.successes,1);
  for(const face of [1,1]){
    advanceBattle(battle,terrain,hero,{kind:"end"},()=>1);
    while(battle.phase==="others")advance(face);
  }
  assert.equal(battle.phase,"lost");
  assert.equal(battle.deathSaves.player.dead,true);
}
{
  const {battle,advance}=downed();
  battle.deathSaves.player={successes:2,failures:2,stable:false,dead:false};
  assert.equal(advance(10).phase,"lost");
  assert.deepEqual(battle.deathSaves.player,{successes:0,failures:0,stable:true,dead:false});
}
{
  const pc={...hero,wis:14,skills:{medicine:{proficient:true}}};
  const {battle,terrain}=createBattle(pc,{...input,party:[{...ally,id:cleric,currentHp:0}]},()=>10);
  battle.phase="player";
  const allyState=battle.frame.party[0];
  allyState.position={q:3,r:0};
  const aid=()=>advanceBattle(battle,terrain,pc,{kind:"stabilize",target:cleric},()=>5);
  assert.throws(aid,RangeError);
  assert.equal(battle.frame.action,false);
  allyState.position={q:1,r:0};
  assert.equal(aid().battle.deathSaves[cleric].stable,true);
  assert.equal(battle.frame.action,true);
  assert.equal(allyState.currentHp,0);
  assert.throws(aid,RangeError);
}
console.log("Solo saves, Bless, prone recovery, stabilization, death and Medicine passed");

// Crossing a reach boundary, not the destination, determines the interrupt.
function lane(){
  const pc={...hero,class:"wizard",spells:{prepared:["Shield"],slotsMax:{1:2},slotsUsed:{}}};
  const {battle}=createBattle(pc,input,()=>10);
  battle.phase="player";
  battle.initiative.currentIndex=battle.initiative.combatants.findIndex(t=>t.type==="player");
  const enemy=battle.frame.enemies[0];
  for(const e of battle.frame.enemies)e.currentHp=0;
  enemy.position={q:1,r:0};
  enemy.currentHp=12;
  battle.monsters[0].template="goblin";
  const map={"0,0":5,"-1,0":5,"-2,0":10};
  const act=(c,die=()=>1)=>advanceBattle(battle,map,pc,c,die);
  return {pc,battle,enemy,map,act};
}
const walk={kind:"move",to:{q:-2,r:0}};
{
  const {pc,battle,act,map}=lane();
  assert.equal(act(walk,()=>10).phase,"reaction");
  assert.equal(battle.movement,0);
  assert.deepEqual(battle.position,{q:0,r:0});
  assert.throws(()=>act({kind:"end"}));
  const saved=JSON.parse(JSON.stringify(battle));
  const answer={kind:"react",choice:"shield"};
  const reply=advanceBattle(saved,map,pc,answer,()=>assert.fail("replayed hit"));
  assert.equal(reply.phase,"player");
  assert.equal(saved.movement,15);
  assert.deepEqual(saved.position,walk.to);
  assert.equal(saved.frame.hp,21);
  assert.equal(saved.frame.casts.slotSpell,true);
  assert.equal(pc.spells.slotsUsed[1],1);
  assert.equal(saved.initiative.currentIndex,battle.initiative.currentIndex);
  assert.throws(()=>advanceBattle(saved,map,pc,answer,()=>1));
}
{
  const {battle,act}=lane();
  battle.frame.hp=1;
  const result=act(walk,s=>s);
  assert.equal(result.battle.frame.hp,0);
  assert.equal(result.movement,0);
  assert.equal(result.position.q,0);
  assert.equal(battle.walk,undefined);
}
{
  const {pc,battle,act}=lane();
  assert.throws(()=>act({kind:"disengage",bonus:true}));
  pc.class="rogue";
  act({kind:"disengage",bonus:true});
  assert.equal(battle.frame.action,false);
  assert.equal(battle.frame.bonus,true);
  act(walk,()=>assert.fail("Disengage provoked"));
  assert.equal(battle.movement,15);
  act({kind:"end"});
  assert.ok(!battle.disengaged);
}
{
  const {battle,act}=lane();
  battle.monsters[0].template="wolf";
  const faces=[19,1,1,1];
  act(walk,()=>faces.shift());
  assert.ok(battle.frame.conditions.some(s=>s.id==="prone"));
  assert.equal(battle.movement,0);
  act({kind:"stand"});
  assert.equal(battle.movement,15);
  act(walk,()=>assert.fail("second reaction"));
  assert.equal(battle.movement,30);
}
{
  const {battle,act,enemy}=lane();
  enemy.conditions.push({id:"blinded",name:"Blinded",source:"test",duration:1});
  act(walk,()=>assert.fail("blind attack"));
  assert.equal(battle.movement,15);
}
{
  // An intelligent melee attacker moves past the hero toward the cleric.
  const pc={...hero,inventory:[{name:"Longsword",type:"weapon",equipped:true,damage:"1d8 slashing"}]};
  const {battle}=createBattle(pc,{...input,party:[{...ally,id:cleric,currentHp:ally.maxHp}]},()=>10);
  const a=battle.frame.enemies[0];
  a.position={q:1,r:0};a.currentHp=1;
  battle.monsters[0].template="goblin";
  battle.frame.party[0].position={q:3,r:0};
  battle.phase="others";
  battle.initiative.currentIndex=battle.initiative.combatants.findIndex(t=>t.id===a.id);
  const map={"1,0":5,"2,0":5,"3,0":5};
  advanceBattle(battle,map,pc,{kind:"advance"},()=>assert.fail("premature attack"));
  assert.equal(battle.phase,"reaction");
  assert.equal(battle.opportunity.weapon,"Longsword");
  assert.equal(a.position.q,1);
  const saved=JSON.parse(JSON.stringify(battle));
  const pass=advanceBattle(saved,map,pc,{kind:"opportunity",choice:"pass"},()=>1);
  assert.equal(saved.frame.enemies[0].position.q,2);
  assert.equal(pass.events.filter(e=>e.kind==="attack").length,1);
  assert.ok(!saved.reacted);
  const strike={kind:"opportunity",choice:"strike"};
  const killed=advanceBattle(battle,map,pc,strike,s=>s);
  assert.equal(a.currentHp,0);
  assert.equal(a.position.q,1);
  assert.equal(killed.events.filter(e=>e.kind==="attack").length,1);
  assert.equal(battle.slots,0);
  assert.throws(()=>advanceBattle(battle,map,pc,strike,()=>1));
}
console.log("Opportunity attacks, movement replay, Disengage, knockdown, pass and kill interrupts passed");
{
  const {walkingSpeed}=await import("../shared/combatStats.ts");
  assert.equal(walkingSpeed({...hero,race:"Dwarf"}),25);
  assert.equal(walkingSpeed({...hero,race:"Dwarf"},"2024"),30);
  assert.equal(walkingSpeed({...hero,class:"monk",level:6,subrace:"Wood Elf"}),50);
  assert.equal(walkingSpeed({...hero,class:"barbarian"}),40);
  const {pc,battle,act}=lane();
  pc.class="rogue";
  battle.speed=25;
  act({kind:"dash",bonus:true});
  assert.equal(battle.movement,-25);
  assert.equal(battle.frame.action,false);
  assert.throws(()=>act({kind:"disengage",bonus:true}));
  act({kind:"disengage",bonus:false});
  assert.equal(battle.frame.action,true);
  act(walk,()=>assert.fail("regular Disengage provoked"));
  assert.equal(battle.movement,-10);
}
{
  const {battle,act}=lane();
  battle.frame.conditions.push({id:"prone",name:"Prone",duration:-1,source:"fall"});
  battle.disengaged=true;
  act(walk);
  assert.equal(battle.movement,25);
  assert.throws(()=>act({kind:"stand"}));
}
console.log("Walking speed, Cunning Action, crawling and standing costs passed");

const {traceCover,sightMap,spread}=await import("../shared/rulesEngine/cover.ts");
const center={q:0,r:0},far={q:4,r:0};
const sight=(...rows)=>({rows,q:0,r:0});
{
  const map=sightMap(["none","tree_dead","tree_oak","none","none"].map((object,i)=>({
    q:i+10,r:20,object,isWalkable:false
  })),{q:10,r:20});
  assert.equal(traceCover(map,center,far),5);
  assert.equal(traceCover(map,far,center),5);
  assert.equal(traceCover(map,center,{q:2,r:0}),2);
  assert.equal(traceCover(map,center,{q:1,r:0}),0);
  assert.equal(traceCover(undefined,center,far,[{q:1,r:0},{q:2,r:0}]),2);
  assert.equal(traceCover(sight(".#",".."),center,{q:1,r:1}),2);
  assert.equal(traceCover(sight(".#","#."),center,{q:1,r:1}),"total");
  assert.equal(spread(sight(".#.","..."),center,15)({q:2,r:0}),true);
  assert.equal(spread(sight(".#.",".#."),center,20)({q:2,r:0}),false);
  const split=sight("..25#",".#...","5...2","..5..","...#.");
  for(let i=0;i<25;i++)for(let j=0;j<25;j++){
    const a={q:i%5,r:Math.floor(i/5)},b={q:j%5,r:Math.floor(j/5)};
    assert.equal(traceCover(split,a,b),traceCover(split,b,a));
  }
}
{
  const {battle,cast,pc,enemy,act}=fixture();
  battle.sight=sight(".#..");
  const before=structuredClone(battle);
  const noRoll=()=>assert.fail("blocked action rolled");
  assert.throws(()=>act({kind:"strike",target:enemy.id},noRoll),/Total cover/);
  assert.throws(()=>cast("Magic Missile",1,enemy.id,noRoll),/Total cover/);
  assert.throws(()=>cast("Fireball",3,enemy.id,noRoll),/Total cover/);
  assert.deepEqual(battle,before);
  assert.deepEqual(pc.spells.slotsUsed,{});
  battle.sight=sight(".5..");
  const shot=act({kind:"strike",target:enemy.id},()=>1);
  assert.ok(shot.events.some(e=>e.kind==="attack"&&e.message.includes("cover +5")));
}
{
  const {battle,enemy,cast,pc}=fixture();
  battle.sight=sight(".2..");
  pc.spells.cantripsKnown.push("Sacred Flame");
  enemy.conditions.push({id:"invisibility",name:"Invisible",duration:2,source:"test"});
  assert.throws(()=>cast("Magic Missile",1),/see the target/);
  enemy.conditions=[];
  const spell=cast("Sacred Flame",0);
  assert.ok(spell.events.some(e=>e.kind==="save"));
  assert.ok(!spell.events.some(e=>e.kind==="roll"&&e.name.includes("cover")));
}
{
  const {battle,enemy,cast,pc}=fixture();
  battle.sight=sight("..5..");
  pc.spells.prepared.push("Lightning Bolt");
  const result=cast("Lightning Bolt",3,enemy.id);
  assert.ok(result.events.some(e=>e.kind==="roll"&&e.name.includes("cover +5")));
}
{
  const {battle,enemy,pc}=lane();
  battle.sight=sight(".#..","....");
  battle.phase="others";
  battle.initiative.currentIndex=battle.initiative.combatants.findIndex(t=>t.id===enemy.id);
  enemy.position={q:2,r:0};
  const map={"0,0":5,"2,0":5,"1,1":5,"0,1":5,"2,1":5};
  const result=advanceBattle(battle,map,pc,{kind:"advance"},()=>1);
  assert.equal(enemy.position.r,1);
  assert.ok(result.events.some(e=>e.kind==="attack"));
}
console.log("Symmetric cover, blocked casting, sight, spell exceptions and NPC repositioning passed");

{
  const {battle,enemy,pc,act}=lane();
  pc.class="fighter";pc.str=16;
  pc.inventory=[{name:"Longsword",type:"weapon",damage:"1d8 slashing",equipped:true}];
  pc.skills={athletics:{proficient:true}};
  const shove={kind:"shove",target:enemy.id,mode:"prone"};
  const result=act(shove,()=>10);
  assert.equal(result.battle.slots,1);
  assert.equal(battle.frame.action,false);
  assert.ok(enemy.conditions.some(c=>c.id==="prone"));
  const hit=act({kind:"strike",target:enemy.id},()=>1);
  assert.equal(hit.strike.spent,true);
  assert.ok(hit.events.some(e=>e.kind==="roll"&&e.faces.length===2&&e.name.includes("prone target")));
}
{
  const {battle,pc,enemy,act,map}=lane();
  pc.class="fighter";pc.str=14;
  const push={kind:"shove",target:enemy.id,mode:"push"};
  assert.throws(()=>act(push),/open hex/);
  assert.equal(battle.slots,0);
  map["2,0"]=5;
  act(push,()=>10);
  assert.equal(enemy.position.q,1); // Goblin Dexterity +2 ties Strength +2
  assert.equal(battle.slots,1);
  enemy.conditions.push({id:"stunned",duration:1,name:"Stunned",source:"test"});
  act(push,()=>assert.fail("incapacitated target rolled"));
  assert.equal(enemy.position.q,2);
  assert.equal(battle.movement,0);
  assert.equal(battle.frame.action,true);
  assert.equal(battle.opportunity,undefined);
}
{
  const {battle,pc,enemy,act}=lane();
  battle.rules.edition="2024";
  const knock={kind:"shove",target:enemy.id,mode:"prone"};
  const result=act(knock,()=>1);
  assert.equal(result.events.filter(e=>e.kind==="save").length,1);
  assert.ok(enemy.conditions.some(c=>c.id==="prone"));
}
console.log("Shove contests, blocked displacement, Extra Attack, prone advantage and preview saves passed");

function wrestler(edition="2014"){
  const state=lane(),{pc,battle,enemy,act}=state;
  pc.class="fighter";pc.str=18;pc.skills={athletics:{proficient:true}};
  battle.rules.edition=edition;
  const grab={kind:"grapple",target:enemy.id};
  const takeHold=()=>act(grab,()=>5);
  const foeTurn=die=>{
    battle.phase="others";
    battle.initiative.currentIndex=battle.initiative.combatants.findIndex(t=>t.id===enemy.id);
    return act({kind:"advance"},die);
  };
  return {...state,grab,takeHold,foeTurn};
}
{
  const {pc,battle,enemy,act,takeHold}=wrestler();
  pc.equipment={offHand:{name:"Shield"}};
  assert.throws(takeHold,/hand/);
  assert.equal(battle.slots,0);
  pc.equipment={};
  battle.monsters[0].template="wraith";
  assert.throws(takeHold,/cannot be grappled/);
  battle.monsters[0].template="goblin";
  takeHold();
  assert.equal(battle.slots,1);
  assert.equal(battle.frame.action,false);
  assert.throws(()=>act({kind:"strike",target:enemy.id}),/Release/);
  assert.throws(takeHold,/current hold/);
  act(walk,()=>assert.fail("captive should not react to its own drag"));
  assert.equal(battle.movement,15);
  assert.equal(enemy.position.q,-1);
  assert.equal(battle.position.q,-2);
  assert.throws(()=>act({kind:"move",to:center}),/movement/);
  act({kind:"release"});
  assert.ok(!battle.grip);
  assert.ok(!enemy.conditions.some(s=>s.id==="grappled"));
  assert.equal(battle.slots,1);
  assert.equal(act({kind:"strike",target:enemy.id}).strike.spent,true);
}
{
  const {enemy,battle,act,takeHold,foeTurn}=wrestler();
  takeHold();
  act({kind:"shove",mode:"prone",target:enemy.id},()=>8);
  assert.equal(battle.frame.action,true);
  const tie=[10,5];
  foeTurn(()=>tie.shift());
  assert.ok(battle.grip);
  assert.ok(enemy.conditions.some(s=>s.id==="prone"));
  const win=[19,1];
  foeTurn(()=>win.shift());
  assert.ok(!battle.grip);
  assert.equal(enemy.conditions.length,0);
}
{
  const {enemy,battle,act,takeHold,foeTurn}=wrestler("2024");
  takeHold();
  assert.equal(battle.grip.dc,15);
  act(walk);
  assert.equal(battle.movement,25);
  assert.equal(enemy.position.q,-1);
  foeTurn(()=>13);
  assert.ok(!battle.grip);
}
{
  const {battle,enemy,map,act,takeHold}=wrestler();
  takeHold();
  map["2,0"]=5;
  act({kind:"shove",mode:"push",target:enemy.id},()=>8);
  assert.ok(!battle.grip);
  assert.equal(enemy.position.q,2);
  assert.ok(!enemy.conditions.some(s=>s.id==="grappled"));
}
{
  const {pc,battle,enemy,map,act,takeHold}=wrestler();
  // Stow the bow so the hand not grappling can cast Shield.
  pc.inventory=[];
  takeHold();
  // A second attacker interrupts the drag. Both positions must remain
  // unchanged until the saved choice is resolved.
  const other={...structuredClone(enemy),id:"guard",conditions:[],position:{q:0,r:1}};
  battle.frame.enemies.push(other);
  battle.monsters.push({...battle.monsters[0],id:"guard"});
  battle.initiative.combatants.push({...battle.initiative.combatants.find(x=>x.id===enemy.id),id:"guard"});
  act(walk,()=>10);
  assert.equal(battle.phase,"reaction");
  assert.equal(enemy.position.q,1);
  assert.equal(battle.position.q,0);
  const saved=JSON.parse(JSON.stringify(battle));
  advanceBattle(saved,map,pc,{kind:"react",choice:"shield"},()=>assert.fail("reroll"));
  assert.equal(saved.frame.enemies[0].position.q,-1);
  assert.equal(saved.position.q,-2);
  assert.equal(saved.grip.target,enemy.id);
  assert.equal(saved.movement,15);
  battle.frame.hp=1;
  act({kind:"react",choice:"pass"},()=>1);
  assert.equal(battle.frame.hp,0);
  assert.equal(battle.position.q,0);
  assert.equal(enemy.position.q,1);
  assert.ok(!battle.grip);
}
// A healthy captain can still swing at the adjacent cleric while held.
// The 2024 penalty applies even to a melee attack against that ally.
for(const edition of ["2014","2024"]){
  const {battle,enemy,takeHold,foeTurn}=wrestler(edition);
  battle.monsters[0].template="bandit_captain";
  battle.monsters[0].maxHp=enemy.currentHp=65;
  battle.frame.party=[{...structuredClone(allies.frame.party[0]),position:{q:2,r:0}}];
  battle.initiative.combatants.push(structuredClone(allies.initiative.combatants.find(t=>t.id===cleric)));
  battle.frame.party[0].currentHp=ally.maxHp;
  takeHold();
  const dice=[4,1];
  const result=foeTurn(()=>dice.shift()??1);
  assert.ok(battle.grip);
  assert.equal(enemy.position.q,1);
  assert.ok(result.events.some(e=>e.kind==="attack"&&e.message.includes("Scimitar")));
  const attack=result.events.find(e=>e.kind==="roll");
  assert.ok(attack.name.includes(ally.name),attack.name);
  assert.equal(attack.kept,edition==="2024"?1:4);
}
console.log("Grapple, escape, prone, forced separation, drag costs, interrupts and reload passed");

function enemyAction(template){
  const state=lane(),{battle,enemy,act}=state;
  battle.monsters[0].template=template;
  const turn=die=>{
    battle.phase="others";
    battle.initiative.currentIndex=battle.initiative.combatants.findIndex(t=>t.id===enemy.id);
    return act({kind:"advance"},die);
  };
  return {...state,turn};
}
for(const [template,count] of [["bandit_captain",3],["owlbear",2],["troll",3]]){
  const {battle,turn,pc,map}=enemyAction(template);
  const first=turn(()=>10);
  assert.equal(first.phase,"reaction");
  assert.equal(battle.sequence.weapons.length,count-1);
  const saved=structuredClone(battle);
  const resumed=advanceBattle(saved,map,pc,{kind:"react",choice:"shield"},()=>10);
  assert.equal(resumed.events.filter(e=>e.kind==="attack").length,count-1);
  assert.equal(saved.frame.hp,21);
  assert.equal(pc.spells.slotsUsed[1],1);
  assert.ok(!saved.sequence&&!saved.pending);
}
{
  const {battle,turn,act}=enemyAction("bandit_captain");
  turn(()=>10);
  const next=act({kind:"react",choice:"pass"},s=>s===20?10:1);
  assert.equal(next.phase,"reaction");
  assert.equal(battle.frame.hp,17);
  assert.deepEqual(battle.sequence.weapons,["Dagger"]);
  act({kind:"react",choice:"shield"},()=>1);
  assert.equal(battle.frame.hp,17);
}
{
  const {battle,turn,pc}=enemyAction("troll");
  battle.frame.hp=1;
  pc.spells={};
  const result=turn(s=>s===20?15:1);
  assert.equal(result.phase,"lost");
  assert.equal(battle.deathSaves.player.failures,4);
  assert.equal(battle.deathSaves.player.dead,true);
}
{
  const {pc,enemy,act,turn,battle,map}=enemyAction("zombie");
  pc.inventory=[{name:"Longsword",type:"weapon",equipped:true,damage:"1d8 slashing"}];
  enemy.position={q:3,r:0};enemy.currentHp=1;
  Object.assign(map,{"1,0":5,"2,0":5,"3,0":5});
  act({kind:"ready"});
  assert.throws(()=>act({kind:"ready"}));
  turn(()=>1);
  assert.ok(battle.opportunity?.readied);
  assert.equal(enemy.position.q,1);
  const reload=structuredClone(battle);
  const attack=advanceBattle(reload,map,pc,{kind:"opportunity",choice:"strike"},s=>s);
  assert.equal(attack.phase,"won");
  assert.ok(!reload.ready);
  const pass=act({kind:"opportunity",choice:"pass"},()=>1);
  assert.equal(pass.events.filter(e=>e.kind==="attack").length,1);
  assert.ok(!battle.opportunity);
}
for(const edition of ["2014","2024"]){
  const {enemy,act,turn,battle}=enemyAction("zombie");
  battle.rules.edition=edition;
  battle.frame.enemies.push({...structuredClone(enemy),position:{q:0,r:1},id:"backup"});
  battle.frame.conditions.push({id:"prone",name:"Prone",duration:-1,source:"test"});
  const dice=edition==="2014"?[20,1]:[1];
  turn(()=>dice.shift()??1);
  battle.phase="player";
  assert.ok(battle.frame.conditions.some(c=>c.id==="grappled"));
  assert.throws(()=>act({kind:"stand"}));
  assert.throws(()=>act(walk));
  const escape=[20,1];
  act({kind:"escape"},()=>escape.shift());
  assert.equal(battle.frame.action,true);
  assert.ok(!battle.frame.conditions.some(c=>c.id==="grappled"));
  act({kind:"stand"});
}
console.log("Multiattack, reaction chains, damage at zero, readied attacks and enemy grapples passed");
{
  const {battle,enemy,act,pc}=enemyAction("zombie");
  pc.inventory=[{name:"Longsword",type:"weapon",equipped:true,damage:"1d8 slashing"}];
  enemy.currentHp=1;
  const dice=[16,3,18];
  const save=act({kind:"strike",target:enemy.id},()=>dice.shift());
  assert.equal(save.strike.hp,1);
  assert.ok(save.events.some(e=>e.name?.includes("Undead Fortitude")));
  battle.frame.action=false;battle.slots=0;
  const crit=act({kind:"strike",target:enemy.id},s=>s);
  assert.equal(crit.phase,"won");
  assert.ok(!crit.events.some(e=>e.name?.includes("Undead Fortitude")));
}
{
  const {battle,pc,act,enemy,turn}=enemyAction("troll");
  pc.inventory=[{name:"Longsword",type:"weapon",equipped:true,damage:"1d8 slashing"}];
  enemy.currentHp=1;battle.monsters[0].maxHp=84;
  const down=act({kind:"strike",target:enemy.id},s=>s);
  assert.equal(down.strike.hp,0);
  assert.equal(down.phase,"player");
  assert.equal(battle.regeneration[enemy.id],"pending");
  turn(()=>1);
  assert.equal(enemy.currentHp,10);
  battle.phase="player";battle.frame.action=false;battle.slots=0;
  pc.int=18;pc.spells={cantripsKnown:["Fire Bolt"]};
  const burn=act({kind:"cast",spell:"Fire Bolt",tier:0,target:enemy.id},s=>s);
  assert.equal(burn.phase,"won");
  assert.equal(battle.regeneration[enemy.id],"blocked");
}
{
  const fighter=innParty(5).find(c=>c.class==="Fighter");
  const id="companion-"+fighter.id;
  const {battle,terrain}=createBattle(hero,{...input,party:[{...fighter,id,currentHp:fighter.maxHp}]},()=>10);
  const enemy=battle.frame.enemies[0];
  battle.phase="player";
  enemy.position={q:1,r:0};enemy.currentHp=100;
  battle.frame.party[0].position={q:1,r:-1};
  for(const e of battle.frame.enemies.slice(1))e.currentHp=0;
  const help={kind:"help",ally:id,target:enemy.id};
  const act=c=>advanceBattle(battle,terrain,hero,c,()=>1);
  act(help);
  assert.throws(()=>act(help));
  battle.phase="others";
  battle.initiative.currentIndex=battle.initiative.combatants.findIndex(a=>a.id===id);
  const result=act({kind:"advance"});
  const attacks=result.events.filter(e=>e.kind==="roll"&&e.sides===20);
  assert.deepEqual(attacks.map(e=>e.faces.length),[2,1]);
  assert.ok(!battle.help);
}
console.log("Undead Fortitude, troll regeneration and suppression, and single-use Help passed");
{
  const {battle,enemy,act,pc,f}=fixture();
  const other={...structuredClone(enemy),id:"second",position:{q:0,r:3}};
  f.enemies.push(other);
  battle.monsters.push({...battle.monsters[0],id:other.id});
  battle.initiative.combatants.push({...battle.initiative.combatants.find(x=>x.id===enemy.id),id:other.id});
  const cmd={kind:"cast",spell:"Magic Missile",tier:1,target:enemy.id,targets:[enemy.id,other.id,enemy.id]};
  assert.throws(()=>act({...cmd,targets:[enemy.id]}));
  assert.throws(()=>act({...cmd,targets:[enemy.id,other.id,"missing"]}));
  other.position.r=40;
  assert.throws(()=>act(cmd));
  assert.equal(f.action,false);
  assert.deepEqual(pc.spells.slotsUsed,{});
  other.position.r=3;
  act(cmd);
  assert.deepEqual([enemy.currentHp,other.currentHp],[56,58]);
  assert.deepEqual(pc.spells.slotsUsed,{1:1});
}
{
  const {battle,pc,cast,enemy}=fixture();
  battle.sight={q:0,r:0,rows:["....."],dark:{playerRange:10,lights:[]}};
  assert.throws(()=>cast("Magic Missile",1),/see/);
  assert.deepEqual(pc.spells.slotsUsed,{});
  battle.sight.dark.lights=[{q:4,r:0,radius:1}];
  cast("Magic Missile",1);
  assert.equal(enemy.currentHp,54);
}
{
  const {battle,enemy,turn}=enemyAction("spider");
  battle.frame.conditions.push({id:"invisibility",name:"Invisible",duration:-1,source:"test"});
  enemy.conditions.push({id:"blinded",name:"Blind",duration:-1,source:"test"});
  const result=turn(()=>1);
  assert.equal(result.events.find(e=>e.kind==="roll").faces.length,1);
}
console.log("Split projectiles, invalid target rollback, light and blindsight passed");
for(const race of ["human","high elf"]){
  const {battle,pc,turn,act}=enemyAction("ghoul");
  pc.race=race;
  battle.frame.focus={spellName:"bless",spellLevel:1,roundsCast:0};
  turn(()=>10);
  assert.ok(battle.pending.ghoulClaws);
  const dice=[1,1,20,1];
  act({kind:"react",choice:"pass"},()=>dice.shift());
  assert.equal(!!battle.clawTurns?.player,race==="human");
  if(race==="human"){
    assert.ok(!battle.frame.focus);
    battle.phase="player";
    battle.initiative.currentIndex=battle.initiative.combatants.findIndex(t=>t.type==="player");
    assert.throws(()=>act(walk),/Cannot act/);
    act({kind:"end"},()=>20);
    assert.ok(!battle.frame.conditions.some(c=>c.id==="paralyzed"));
  }
}
{
  const {battle,turn,act}=enemyAction("ghoul");
  turn(()=>10);
  act({kind:"react",choice:"shield"},()=>assert.fail("Blocked claws must not roll damage or a save"));
  assert.equal(battle.frame.hp,21);
  assert.ok(!battle.clawTurns);
}
{
  const {battle,pc,enemy,act}=enemyAction("bandit_captain");
  pc.class="fighter";pc.str=18;
  pc.inventory=[{name:"Longsword",type:"weapon",equipped:true,damage:"1d8 slashing"}];
  battle.monsters[0].ac=15;
  const hit=()=>act({kind:"strike",target:enemy.id},s=>s===20?8:1);
  const parried=hit();
  assert.ok(parried.events.some(e=>e.kind==="reaction"&&e.message.includes("Parry")));
  assert.equal(enemy.currentHp,12);
  assert.ok(battle.spentReactions.includes(enemy.id));
  hit();
  assert.ok(enemy.currentHp<12);
}
console.log("Ghoul claws, immunity, repeat saves, blocked hits and one-use Parry passed");

// The server's map highlights use the same weighted destinations as Move.
const {playerMoveOptions}=await import("../server/innMovement.ts");
{
  const {pc,battle,act}=lane();
  battle.rules={...battle.rules,edition:"2014"};
  const road={"0,0":5,"-1,0":5,"-2,0":10};
  battle.speed=20;
  battle.movement=0;
  battle.frame.conditions=[{id:"prone",name:"Prone",duration:-1,source:"test"}];
  assert.deepEqual(playerMoveOptions(battle,road,pc),{"-1,0":10});
  assert.throws(()=>act(walk),/insufficient movement/);
  battle.frame.conditions=[];
  battle.speed=30;
  assert.deepEqual(playerMoveOptions(battle,road,pc),{"-1,0":5,"-2,0":15});
  battle.iceStorms=[{center:{q:-2,r:0},caster:"player",round:1}];
  assert.deepEqual(playerMoveOptions(battle,road,pc),{"-1,0":10,"-2,0":20});
  delete battle.iceStorms;
  battle.mount={name:"Horse",hp:10,position:{q:-1,r:0},riding:false};
  assert.deepEqual(playerMoveOptions(battle,road,pc),{"-2,0":20});
  delete battle.mount;
  assert.equal(act(walk,()=>10).phase,"reaction");
  assert.deepEqual(battle.moveOptions,{});
  const saved=JSON.parse(JSON.stringify(battle));
  advanceBattle(saved,road,pc,{kind:"react",choice:"shield"},()=>assert.fail("Attack rerolled"));
  assert.deepEqual(saved.position,walk.to);
  assert.equal(saved.movement,15);
  assert.deepEqual(saved.moveOptions,{"-1,0":5,"0,0":10});
  battle.frame.enemies[0].position={q:2,r:0};
  battle.frame.conditions=[{id:"frightened",name:"Frightened",duration:-1,source:battle.frame.enemies[0].id}];
  battle.phase="player";
  const fork={"0,0":5,"-1,0":5,"1,0":5};
  assert.deepEqual(playerMoveOptions(battle,fork,pc),{"-1,0":5});
}

for(const occupant of ["ally","enemy"])for(const choice of ["shield","pass"]){
  const {pc,battle,enemy,act}=lane();
  battle.rules={...battle.rules,edition:"2014"};
  battle.monsters[0].template="wolf";
  enemy.position={q:0,r:-1};
  const occupied={q:-1,r:0},start={q:0,r:0};
  const holder={id:occupant==="ally"?"companion-thrain-ironforge":"blocker",position:occupied,
    currentHp:20,conditions:[],temporaryHp:0};
  if(occupant==="ally")battle.frame.party.push(holder);
  else{
    pc.race="Lightfoot Halfling";
    battle.frame.enemies.push(holder);
    battle.monsters.push({id:holder.id,template:"skeleton",name:"Skeleton",maxHp:20,ac:13,
      resistances:[],immunities:["poison"],vulnerabilities:["bludgeoning"]});
    battle.initiative.combatants.push({id:holder.id,type:"enemy",name:"Skeleton",initiative:5,isActive:true});
  }
  assert.throws(()=>act({kind:"move",to:occupied}),/Blocked route/);
  assert.equal(act(walk,()=>10).phase,"reaction");
  assert.deepEqual(battle.position,occupied);
  assert.deepEqual(battle.walkEntry,start);
  assert.equal(battle.movement,10);
  const saved=JSON.parse(JSON.stringify(battle));
  const road={"0,0":5,"-1,0":5,"-2,0":10};
  advanceBattle(saved,road,pc,{kind:"react",choice},n=>{
    assert.equal(choice,"pass","Shield rerolled the attack");
    return 1;
  });
  assert.equal(saved.walkEntry,undefined);
  assert.deepEqual([...saved.frame.party,...saved.frame.enemies].find(actor=>actor.id===holder.id).position,occupied);
  if(choice==="pass"){
    assert.ok(saved.frame.conditions.some(c=>c.id==="prone"));
    assert.deepEqual(saved.position,start);
    assert.equal(saved.movement,10);
  }else{
    assert.deepEqual(saved.position,walk.to);
    assert.equal(saved.movement,20);
  }
}

{
  // The footprint is one hex per token. The authoritative combat size
  // permits passing through a hostile token and never ending on it.
  for(const [race,template,canCross] of [
    ["human","spiderling",true],["human","wolf",false],["human","ogre",false],
    ["human","threshold-overlord",true],["gnome","ogre",true],["gnome","skeleton",false],
    ["goblin","skeleton",false],["Stout Halfling","skeleton",true],
    ["Lightfoot Halfling","goblin",false],["Halfling","spiderling",false],
  ]){
    const {pc,battle,enemy,map,act}=lane();
    battle.rules={...battle.rules,edition:"2014"};
    pc.race=race;
    battle.monsters[0].template=template;
    enemy.position={q:-1,r:0};
    enemy.conditions=[{id:"stunned",name:"Stunned",duration:-1,source:"test"}];
    const destinations=playerMoveOptions(battle,map,pc);
    assert.deepEqual(destinations,canCross?{"-2,0":20}:{},race+" vs "+template);
    assert.throws(()=>act({kind:"move",to:enemy.position}),/Blocked route/);
    if(canCross){
      act(walk,()=>assert.fail("A hit rolled while both steps were in enemy reach"));
      assert.equal(battle.movement,20);
      assert.deepEqual(battle.position,walk.to);
    }else assert.throws(()=>act(walk),/Blocked route/);
  }
}

{
  const {pc,battle,enemy,map,act}=lane();
  pc.race="halfling";
  enemy.position={q:-1,r:0};
  battle.monsters[0].template="skeleton";
  battle.rules.edition="2024";
  assert.deepEqual(playerMoveOptions(battle,map,pc),{});
  assert.throws(()=>act(walk),/Blocked route/);
  battle.rules.edition="2014";
  battle.wild={form:"dire_wolf",hp:37,maxHp:21,speed:50};
  assert.deepEqual(playerMoveOptions(battle,map,pc),{});
  battle.monsters[0].template="goblin";
  assert.deepEqual(playerMoveOptions(battle,map,pc),{"-2,0":20});
  delete battle.wild;
  battle.mount={id:"horse",hp:12,riding:true,position:battle.position,speed:60};
  battle.monsters[0].template="skeleton";
  assert.deepEqual(playerMoveOptions(battle,map,pc),{});
}

{
  const {pc,battle,enemy,map,act}=lane();
  battle.rules.edition="2014";
  pc.race="halfling";
  const holder={id:"blocker",position:{q:-1,r:0},currentHp:20,conditions:[],temporaryHp:0};
  battle.frame.enemies.push(holder);
  battle.monsters.push({id:holder.id,template:"skeleton",name:"Skeleton",maxHp:20,ac:13,
    resistances:[],immunities:["poison"],vulnerabilities:["bludgeoning"]});
  battle.initiative.combatants.push({id:holder.id,type:"enemy",name:"Skeleton",initiative:5,isActive:true});
  assert.equal(act(walk,()=>10).phase,"reaction");
  assert.deepEqual(battle.position,{q:0,r:0});
  assert.equal(battle.movement,0);
  const saved=JSON.parse(JSON.stringify(battle));
  pc.race="human";
  advanceBattle(saved,map,pc,{kind:"react",choice:"shield"},()=>assert.fail("Paused attack rerolled"));
  assert.deepEqual(saved.position,{q:0,r:0});
  assert.equal(saved.movement,0);
  assert.deepEqual(saved.moveOptions,{});
  assert.deepEqual(enemy.position,{q:1,r:0});
}

{
  for(const injury of ["stable","venom","paralysis","web","spell"]){
    const {pc,battle,map}=lane();
    battle.rules.edition="2014";
    battle.mount={id:"horse",hp:12,riding:true,position:battle.position,speed:60};
    battle.movement=-60; // Dash was committed before the condition applied.
    if(injury==="web")battle.webbing={"inn-mount":{hp:3,source:"spider"}};
    else if(injury==="spell")battle.spellZone={name:"web",center:battle.position,rounds:2,boundMount:true};
    else battle.mount[injury]=true;
    assert.deepEqual(playerMoveOptions(battle,map,pc),{},injury);
  }
}

{
  const {pc,battle,enemy,map,act}=lane();
  battle.rules={...battle.rules,edition:"2014"};
  battle.speed=30;
  battle.frame.action=true;
  battle.frame.bonus=true;
  enemy.conditions.push({id:"stunned",name:"Stunned",duration:-1,source:"test"});
  const drop={kind:"feature",id:"drop-prone"};
  act(drop,()=>assert.fail("Dropping prone rolled"));
  assert.equal(battle.movement,0);
  assert.equal(battle.frame.action,true);
  assert.equal(battle.frame.bonus,true);
  assert.throws(()=>act(drop));
  act({kind:"end"});
  for(let i=0;battle.phase==="others"&&i<10;i++)act({kind:"advance"});
  assert.equal(battle.phase,"player");
  assert.equal(battle.movement,0);
  assert.ok(battle.frame.conditions.some(c=>c.id==="prone"));
  assert.equal(battle.moveOptions["-1,0"],10);
  const saved=JSON.parse(JSON.stringify(battle));
  advanceBattle(saved,map,pc,{kind:"stand"},()=>assert.fail("Standing rolled"));
  assert.equal(saved.movement,15);
  assert.ok(!saved.frame.conditions.some(c=>c.id==="prone"));
  battle.rules.edition="2024";
  battle.frame.conditions=[];
  assert.throws(()=>act(drop));
}
