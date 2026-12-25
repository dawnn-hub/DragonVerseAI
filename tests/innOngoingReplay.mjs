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
    headers:{cookie,"Content-Type":"application/json","X-Forwarded-Proto":"https"},body:JSON.stringify(body)});
  cookie=res.headers.get("set-cookie")?.split(";")[0]??cookie;
  const data=await res.json();
  assert.equal(res.status,status,JSON.stringify(data).slice(0,250));
  return data;
}
try{
  const uuid=()=>crypto.randomUUID();
  await api("auth/register",{email:uuid()+"@example.org",password:uuid()});
  const {id}=await api("characters",{name:"Rhea",level:5,class:"wizard",race:"human",int:18,dex:18,con:20});
  await db.update(characters).set({spells:{prepared:["Mage Armor","See Invisibility","Mirror Image"],slotsMax:{1:4,2:3},slotsUsed:{}},
    inventory:[],equipment:{}}).where(eq(characters.id,id));
  const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(QUEST_TEMPLATES[0]),5,"road",[5]).getState();
  const enc=plan.encounters[0],root="threshold/"+id,path=root+"/battles";
  const setup={quest:"spider-den",zone:plan.currentZoneDef.id,encounter:enc.id,salt:"road",origin:enc.hexPosition,
    levels:[5],hp:35,rules:{edition:"2014",flanking:false},party:[]};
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
  const rest=long=>({requestId:uuid(),long,edition:"2014"});
  for(const [spell,tier] of [["Mage Armor",1],["See Invisibility",2],["Mirror Image",2]]){
    let b=await begin();
    while(b.phase==="opening"||b.phase==="others")b=await submit(b,{kind:"advance"});
    assert.equal(b.phase,"player");
    b=await submit(b,{kind:"cast",spell,tier,target:"player"});
    await api(root+"/rest",rest(false),409);
    await submit(b,{kind:"leave"});
  }
  const b=await begin(),has=(battle,id)=>battle.frame.conditions.find(c=>c.id===id);
  assert.equal(has(b,"mirror_image")?.images,3);
  assert.ok(has(b,"see_invisibility")?.duration>0);
  assert.equal(has(b,"mage_armor").mageArmorAC,17);
  assert.deepEqual((await api(path+"/"+b.id+"?resume=1")).battle.frame.conditions,b.frame.conditions);
  assert.deepEqual((await api(root)).character.spells.slotsUsed,{1:1,2:2});
  await submit(b,{kind:"leave"});
  const req=rest(false);
  assert.deepEqual(await api(root+"/rest",req),await api(root+"/rest",req));
  const after=await begin();
  assert.ok(has(after,"mage_armor").duration<=4200);
  assert.ok(!has(after,"see_invisibility")&&!has(after,"mirror_image"));
  await submit(after,{kind:"leave"});
  await api(root+"/rest",rest(true));
  const end=await begin();
  assert.ok(!has(end,"mage_armor")&&!has(end,"see_invisibility"));
  console.log("Generated Inn encounters preserved timed spells, replayed costs once and expired effects across rests.");
}finally{await db.$client.end()}
