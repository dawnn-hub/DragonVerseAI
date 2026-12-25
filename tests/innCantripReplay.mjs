// Run against an isolated TEST_ORIGIN and its disposable DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {characters} from "../shared/schema.ts";
import {eq} from "drizzle-orm";
import {QUEST_TEMPLATES} from "../shared/innQuests.ts";
import {QuestOrchestrator} from "../client/src/lib/QuestOrchestrator.ts";
import {convertQuestTemplateToQuestBlock} from "../client/src/lib/questAdapter.ts";

import {innParty} from "../shared/innParty.ts";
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
  const {id}=await api("characters",{name:"Rhea",level:5,class:"cleric",race:"human",int:18,dex:18,con:20});
  // Force first initiative in this fixture. A random enemy hit could correctly
  // break concentration before dismissal and obscure a replay bug.
  await db.update(characters).set({spells:{cantripsKnown:["Guidance","Resistance","Spare the Dying"],slotsMax:{1:4,2:3,3:2},slotsUsed:{}},
    classFeatures:{feats:["Alert"]},inventory:[],equipment:{ring1:{name:"Test ring",initiativeBonus:30}}}).where(eq(characters.id,id));
  const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(QUEST_TEMPLATES[0]),5,"road",[5]).getState();
  const enc=plan.encounters[0],root="threshold/"+id,path=root+"/battles";
  const party=innParty(5).slice(0,3).map(n=>({...n,id:"companion-"+n.id,currentHp:n.maxHp}));
  const setup={quest:"spider-den",zone:plan.currentZoneDef.id,encounter:enc.id,salt:"road",origin:enc.hexPosition,
    levels:[5],hp:35,rules:{edition:"2014",flanking:false},party};
  await api("characters/"+id+"/quests/accept",{questId:setup.quest,name:"Spider Den",objectives:[{type:"kill",target:"Giant Spider",count:8}]});
  const begin=async()=>{
    const input={...setup,requestId:uuid()};
    const data=await api(path,input);
    assert.deepEqual(await api(path,input),data);
    return data.battle;
  };
  const submit=async(b,command)=>{
    const req={revision:b.revision,commandId:uuid(),command};
    const [one,two]=await Promise.all([api(path+"/"+b.id,req),api(path+"/"+b.id,req)]);
    assert.deepEqual(one,two);
    return one.battle;
  };


  const cast=async(b,spell,status)=>{
    const result=await submit(b,{kind:"cast",spell,tier:0,target:"player"});
    assert.equal(result.frame.focus.spellLevel,0);
    assert.equal(result.frame.focus.spellName,spell.toLowerCase());
    assert.equal(result.frame.action,true);
    assert.equal(result.frame.conditions.find(c=>c.id===status).duration,10);
    return result;
  };
  const patient=party[1];
  patient.currentHp=0;
  patient.fallen={successes:1,failures:2,stable:false};
  const first=await begin();
  const choice=first.features.find(o=>o.id==="divine:spare:"+patient.id);
  assert.ok(choice&&!choice.reason,JSON.stringify({choice,party:first.frame.party.map(a=>[a.id,a.position])}));
  const rescued=await submit(first,{kind:"feature",id:choice.id});
  const stable={successes:0,failures:0,stable:true,dead:false};
  assert.deepEqual(rescued.deathSaves[patient.id],stable);
  assert.equal(rescued.frame.party.find(a=>a.id===patient.id).currentHp,0);
  assert.equal(rescued.frame.action,true);
  await submit(rescued,{kind:"leave"});
  const again=await begin();
  assert.deepEqual(again.deathSaves[patient.id],stable);
  assert.ok(!again.features.some(o=>o.id===choice.id));
  const guided=await cast(again,"Guidance","guidance");
  await submit(guided,{kind:"leave"});
  const next=await begin();
  assert.ok(!next.frame.focus);
  assert.ok(!next.frame.conditions.some(c=>c.id==="guidance"));
  const saved=await api(path+"/"+next.id+"?resume=1");
  assert.deepEqual(saved.battle.initiative,next.initiative);
  assert.equal(saved.events.filter(e=>e.name?.startsWith("Guidance · ")).length,1);
  const ward=await cast(next,"Resistance","resistance_cantrip");
  await submit(ward,{kind:"leave"});
  const warded=await begin();
  assert.equal(warded.frame.focus.spellLevel,0);
  assert.equal(warded.frame.focus.spellName,"resistance");
  assert.ok(warded.frame.conditions.some(c=>c.id==="resistance_cantrip"&&c.duration>0&&c.duration<=10));
  const dropped=await submit(warded,{kind:"dropFocus"});
  assert.ok(!dropped.frame.conditions.some(c=>c.id==="resistance_cantrip"));
  assert.deepEqual((await api(root)).character.spells.slotsUsed,{});
  console.log("Stabilization, cantrip focus, initiative, retry, reload and dismissal preserved zero slot costs.");
}finally{await db.$client.end()}
