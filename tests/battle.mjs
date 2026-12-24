// node --import tsx tests/battle.mjs
import assert from "node:assert/strict";
import {createBattle,advanceBattle} from "../server/battleEngine.ts";
import {route,setup,envelope} from "../shared/rulesEngine/battle.ts";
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
assert.equal(pass.events.filter(e=>e.kind==="roll"&&e.sides===20).length,0);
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

const {innParty}=await import("../shared/innParty.ts");
const ally=innParty(5).find(c=>c.class==="Cleric");
const cleric="companion-"+ally.id;
const group=createBattle(hero,{...input,party:[{...ally,id:cleric,currentHp:ally.maxHp}]},()=>8);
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
  const {battle,advance}=downed();
  assert.equal(advance(20).phase,"player");
  assert.equal(battle.frame.hp,1);
  assert.equal(battle.movement,15);
  assert.equal(battle.deathSaves.player,undefined);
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
