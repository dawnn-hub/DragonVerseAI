// Run with the matching disposable TEST_ORIGIN and DATABASE_URL.
import assert from "node:assert/strict";
import {eq} from "drizzle-orm";
import {db} from "../server/storage.ts";
import {characters,questBattles} from "../shared/schema.ts";
import {QUEST_TEMPLATES} from "../shared/innQuests.ts";
import {QuestOrchestrator} from "../client/src/lib/QuestOrchestrator.ts";
import {convertQuestTemplateToQuestBlock} from "../client/src/lib/questAdapter.ts";

let cookie="";
const uuid=()=>crypto.randomUUID();
async function request(path,body,status=200){
  const response=await fetch(process.env.TEST_ORIGIN+"/api/"+path,{method:body?"POST":"GET",
    headers:{cookie,Connection:"close","Content-Type":"application/json","X-Forwarded-Proto":"https"},body:JSON.stringify(body)});
  cookie=response.headers.get("set-cookie")?.split(";")[0]??cookie;
  const data=response.headers.get("content-type")?.includes("application/json")?await response.json():await response.text();
  assert.equal(response.status,status,JSON.stringify(data).slice(0,300));
  return data;
}

try{
  await request("auth/register",{email:uuid()+"@example.org",password:uuid()});
  const {id}=await request("characters",{name:"Mira",level:8,class:"wizard",race:"human",con:16,int:18});
  await db.update(characters).set({classFeatures:{feats:["Alert"]},
    equipment:{ring1:{name:"Fixture initiative",initiativeBonus:30}}}).where(eq(characters.id,id));
  const root="threshold/"+id,recruits=root+"/recruits",path=root+"/battles",expeditions=root+"/expeditions";
  await request(recruits,{expected:0,ids:[]});
  const quest="spider-den";
  await request("characters/"+id+"/quests/accept",{questId:quest,name:"Spider Den",
    objectives:[{type:"kill",target:"Giant Spider",count:8}]});
  const {expedition}=await request(expeditions,{requestId:uuid(),quest,rosterRevision:1});
  const {salt,levels}=expedition;
  const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(QUEST_TEMPLATES[0]),8,salt,levels).getState();
  const [zone,cache]=[...plan.encounterCache].find(([,v])=>v.encounters.some(e=>!e.id.startsWith("socket_boss_")));
  const enc=cache.encounters.find(e=>!e.id.startsWith("socket_boss_"));
  const start={quest,zone,encounter:enc.id,salt,origin:enc.hexPosition,hp:1,levels,
    rules:{edition:"2014",flanking:false},party:[]};
  const read=()=>request(root+"/recovery");
  const camp=async kind=>{
    const payload={...start,requestId:uuid(),camp:kind};
    const [one,two]=await Promise.all([request(path,payload),request(path,payload)]);
    assert.deepEqual(one,two);
    assert.equal(one.battle.phase,"player");
    const saved=await read();
    assert.equal(saved.clock.camp.battle,one.battle.id);
    assert.deepEqual(saved.clock.camp.origin,start.origin);
    assert.equal(saved.clock.camp.resume,undefined);
    return one.battle;
  };
  const rest={long:true,edition:"2014",requestId:uuid()};
  await request(path,{...start,requestId:uuid(),camp:"long",origin:{q:999,r:999}},422);
  assert.equal((await read()).clock.camp,undefined);
  const short=await camp("short");
  assert.equal((await read()).clock.elapsedHours,0.5);
  await request(root+"/rest",rest,409);
  await request(path+"/"+short.id,{revision:short.revision,commandId:uuid(),command:{kind:"leave"}});
  assert.equal((await read()).clock.camp,undefined);
  await request(root+"/rest",{...rest,resumeCamp:short.id},409);
  const b=await camp("long");
  assert.equal((await read()).clock.elapsedHours,4.5);
  // Seed a final round with no standing hostiles. The production command
  // still owns victory, journaling, rewards and the recovery transition.
  for(const actor of b.frame.enemies)actor.currentHp=0;
  b.frame.hp=3;
  await db.update(questBattles).set({state:b}).where(eq(questBattles.id,b.id));
  const end={revision:b.revision,commandId:uuid(),command:{kind:"dash"}};
  const won=await request(path+"/"+b.id,end);
  assert.equal(won.phase,"won");
  const pending=await read();
  assert.equal(pending.clock.camp.resume,true);
  assert.equal(pending.vitals.hp,3);
  await request(root+"/camp/leave",{battle:short.id},409);
  await request(root+"/rest",{...rest,resumeCamp:uuid()},409);
  const finish={...rest,resumeCamp:b.id};
  const [one,two]=await Promise.all([request(root+"/rest",finish),request(root+"/rest",finish)]);
  assert.deepEqual(one,two);
  assert.equal(one.clock.elapsedHours,8.5);
  assert.equal(one.clock.camp,undefined);
  assert.ok(one.vitals.hp>3);
  await request(root+"/rest",{...finish,requestId:uuid()},409);
  console.log("Interrupted short rest, retreat, saved long rest, victory and concurrent resume verified.");
}finally{await db.$client.end()}
