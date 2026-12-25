// Run against an isolated TEST_ORIGIN and its disposable DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {characters,questBattles} from "../shared/schema.ts";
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
  const {id}=await api("characters",{name:"Althea",level:8,class:"fighter",race:"human",int:18,dex:18,con:20});
  // Keep the first turn deterministic so neither a hit nor a reaction
  // can alter the snapshot before the ancestry edit.
  await db.update(characters).set({classFeatures:{feats:["Alert"]},
    equipment:{ring1:{name:"Test ring",initiativeBonus:30}}}).where(eq(characters.id,id));
  const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(QUEST_TEMPLATES[0]),8,"road",[8]).getState();
  const enc=plan.encounters[0],root="threshold/"+id,path=root+"/battles";
  const party=[];
  const setup={quest:"spider-den",zone:plan.currentZoneDef.id,encounter:enc.id,salt:"road",origin:enc.hexPosition,
    levels:[8],hp:35,rules:{edition:"2014",flanking:false},party};
  await api("characters/"+id+"/quests/accept",{questId:setup.quest,name:"Spider Den",objectives:[{type:"kill",target:"Giant Spider",count:8}]});
  const begin=async()=>{
    const input={...setup,requestId:uuid()};
    const data=await api(path,input);
    assert.deepEqual(await api(path,input),data);
    return data.battle;
  };

  const first=await begin();
  assert.equal(first.phase,"player");
  assert.ok(first.frame.enemies.length>0);
  const foe=first.frame.enemies[0];
  first.position={q:0,r:0};
  foe.position={q:1,r:0};
  foe.conditions=[];
  first.frame.party=[];
  first.frame.enemies=[foe];
  first.monsters=first.monsters.filter(actor=>actor.id===foe.id);
  first.initiative.combatants=first.initiative.combatants.filter(actor=>actor.id==="player"||actor.id===foe.id);
  first.initiative.currentIndex=first.initiative.combatants.findIndex(actor=>actor.id==="player");
  first.dayClockAtStart=12*3600000;
  first.sight={q:0,r:0,rows:[".."]};
  await db.update(questBattles).set({state:first,terrain:{"0,0":5,"1,0":5}}).where(eq(questBattles.id,first.id));
  const endpoint=path+"/"+first.id;
  const resume=async()=>(await api(endpoint+"?resume=1")).battle;
  assert.equal((await resume()).dayClockAtStart,first.dayClockAtStart);
  await db.update(characters).set({race:"elf",subrace:"dark-elf",
    inventory:[{name:"Longsword",type:"weapon",equipped:true,damage:"1d8 slashing"}]}).where(eq(characters.id,id));
  const current=await resume();
  assert.equal(current.revision,first.revision);
  const request={revision:current.revision,commandId:uuid(),command:{kind:"strike",target:foe.id}};
  const [result,retried]=await Promise.all([api(endpoint,request),api(endpoint,request)]);
  assert.deepEqual(result,retried);
  const roll=result.events.find(event=>event.kind==="roll"&&event.sides===20&&event.name.startsWith("Althea"));
  assert.ok(roll.name.includes("Sunlight Sensitivity"),roll.name);
  assert.equal(roll.faces.length,2);
  assert.equal((await resume()).revision,result.battle.revision);
  console.log("The current ancestry and serialized daylight produce one persisted disadvantage roll across concurrent retries.");
}finally{await db.$client.end()}
