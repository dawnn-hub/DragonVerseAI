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
if(b.phase==="opening")run({kind:"ready",frame:structuredClone(b.frame)});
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
run({kind:"ready",frame:structuredClone(b.frame)});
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
  if(start.battle.phase==="opening"){
    await call(path,{commandId:crypto.randomUUID(),revision,command:{kind:"ready",frame:start.battle.frame}});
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
  console.log("Database start replay, concurrent strike, stale revision and journal passed");
}
