// Run against an isolated TEST_ORIGIN and its disposable DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {characters} from "../shared/schema.ts";
import {eq} from "drizzle-orm";
import {QUEST_TEMPLATES} from "../shared/innQuests.ts";
import {QuestOrchestrator} from "../client/src/lib/QuestOrchestrator.ts";
import {convertQuestTemplateToQuestBlock} from "../client/src/lib/questAdapter.ts";

let cookie="";
async function api(path,body,status=200){
  const res=await fetch(process.env.TEST_ORIGIN+"/api/"+path,{method:body?"POST":"GET",
    headers:{cookie,Connection:"close","Content-Type":"application/json","X-Forwarded-Proto":"https"},body:JSON.stringify(body)});
  cookie=res.headers.get("set-cookie")?.split(";")[0]??cookie;
  const data=await res.json();
  assert.equal(res.status,status,JSON.stringify(data).slice(0,250));
  return data;
}
try{
  const uuid=()=>crypto.randomUUID();
  await api("auth/register",{email:uuid()+"@example.org",password:uuid()});
  const {id}=await api("characters",{name:"Fern",level:10,class:"wizard",race:"human",int:18,dex:18,con:20});
  // Force first initiative in this fixture. A random enemy hit could correctly
  // break concentration before travel and obscure a replay bug.
  await db.update(characters).set({spells:{prepared:["Wall of Force","Fog Cloud","Cloud of Daggers"],slotsMax:{1:4,2:3,5:2},slotsUsed:{}},
    classFeatures:{feats:["Alert"]},inventory:[],equipment:{ring1:{name:"Test ring",initiativeBonus:30}}}).where(eq(characters.id,id));
  const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(QUEST_TEMPLATES[0]),10,"road",[10]).getState();
  const enc=plan.encounters[0],root="threshold/"+id,path=root+"/battles";
  const setup={quest:"spider-den",zone:plan.currentZoneDef.id,encounter:enc.id,salt:"road",origin:enc.hexPosition,
    levels:[10],hp:35,rules:{edition:"2014",flanking:false},party:[]};
  await api("characters/"+id+"/quests/accept",{questId:setup.quest,name:"Spider Den",objectives:[{type:"kill",target:"Giant Spider",count:8}]});
  const begin=async()=>{
    const input={...setup,requestId:uuid()};
    const data=await api(path,input);
    assert.deepEqual(await api(path,input),data);
    return data;
  };
  const submit=async(b,command)=>{
    const req={revision:b.revision,commandId:uuid(),command};
    const [one,two]=await Promise.all([api(path+"/"+b.id,req),api(path+"/"+b.id,req)]);
    assert.deepEqual(one,two);
    return one.battle;
  };

  const recovery=async()=>(await api(root+"/recovery")).vitals;
  const slots=async()=>(await api(root)).character.spells.slotsUsed;
  const wall={shape:"panels",count:3,direction:4};
  const first=(await begin()).battle;
  const cast=await submit(first,{kind:"cast",spell:"Wall of Force",tier:5,target:"ground",center:{q:0,r:0},wall});
  assert.deepEqual(cast.spellZone.wall,wall);
  await submit(cast,{kind:"leave"});
  const travel=(await recovery()).zoneEffect;
  assert.deepEqual(travel.center,setup.origin);
  const {battle:b,events}=await begin();
  assert.deepEqual(b.spellZone.wall,wall);
  assert.equal(b.spellZone.dc,cast.spellZone.dc);
  assert.ok(b.spellZone.rounds>0&&b.spellZone.rounds<=100);
  assert.equal(events.filter(e=>e.message?.includes("wall of force continues")).length,1);
  assert.deepEqual((await api(path+"/"+b.id+"?resume=1")).battle.spellZone,b.spellZone);
  assert.deepEqual(await slots(),{5:1});
  const dropped=await submit(b,{kind:"dropFocus"});
  assert.ok(!dropped.spellZone);
  await submit(dropped,{kind:"leave"});
  assert.ok(!(await recovery()).zoneEffect);
  const fog=await submit((await begin()).battle,{kind:"cast",spell:"Fog Cloud",tier:1,target:"ground",center:{q:0,r:0}});
  await submit(fog,{kind:"leave"});
  assert.equal((await recovery()).zoneEffect.name,"fog cloud");
  const rest={requestId:uuid(),edition:"2014",long:false};
  assert.deepEqual(await api(root+"/rest",rest),await api(root+"/rest",rest));
  assert.ok(!(await recovery()).zoneEffect);
  const rested=(await begin()).battle;
  assert.ok(!rested.spellZone);
  assert.deepEqual(await slots(),{1:1,5:1});
  const blade=await submit(rested,{kind:"cast",spell:"Cloud of Daggers",tier:2,target:"ground",center:{q:0,r:0}});
  assert.equal(blade.frame.hp,rested.frame.hp);
  await submit(blade,{kind:"leave"});
  // begin() retries the opening command and compares the entire receipt.
  const {battle:wounded,events:log}=await begin();
  const damage=log.filter(e=>e.kind==="roll"&&e.name==="cloud of daggers");
  assert.equal(damage.length,1);
  assert.equal(wounded.frame.hp,rested.frame.hp-damage[0].total);
  assert.equal(wounded.initiative.combatants.find(c=>c.type==="player").currentHp,wounded.frame.hp);
  const resumed=(await api(path+"/"+wounded.id+"?resume=1")).battle;
  assert.deepEqual(resumed.frame,wounded.frame);
  assert.equal((await recovery()).hp,wounded.frame.hp);
  assert.deepEqual(await slots(),{1:1,2:1,5:1});
  console.log("Wall geometry, fog expiry and opening Cloud of Daggers damage persisted once across re-entry and retry.");
}finally{await db.$client.end()}
