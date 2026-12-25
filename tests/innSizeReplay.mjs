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
  // Force first initiative in this fixture. A random enemy hit could correctly
  // obscure an otherwise deterministic reaction policy check.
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
  const submit=async(b,command)=>{
    const req={revision:b.revision,commandId:uuid(),command};
    const [one,two]=await Promise.all([api(path+"/"+b.id,req),api(path+"/"+b.id,req)]);
    assert.deepEqual(one,two);
    return one.battle;
  };

  const first=await begin();
  assert.equal(first.phase,"player");
  // Keep the generated encounter and persisted journal. Make its test
  // terrain a three-hex corridor for one hostile and one way through.
  const foe=first.frame.enemies[0];
  first.position={q:0,r:0};
  foe.position={q:-1,r:0};
  foe.conditions=[{id:"stunned",name:"Stunned",duration:-1,source:"test"}];
  first.frame.party=[];
  first.frame.enemies=[foe];
  first.monsters=[{id:foe.id,name:"Skeleton",template:"skeleton",ac:13,maxHp:foe.currentHp,
    resistances:[],immunities:["poison"],vulnerabilities:["bludgeoning"]}];
  first.initiative.combatants=first.initiative.combatants.filter(a=>a.id==="player"||a.id===foe.id);
  first.initiative.currentIndex=first.initiative.combatants.findIndex(a=>a.id==="player");
  const road={"0,0":5,"-1,0":5,"-2,0":5};
  await db.update(questBattles).set({state:first,terrain:road}).where(eq(questBattles.id,first.id));
  const endpoint=path+"/"+first.id;
  const resume=async()=>(await api(endpoint+"?resume=1")).battle;
  assert.deepEqual((await resume()).moveOptions,{});
  await db.update(characters).set({race:"Lightfoot Halfling"}).where(eq(characters.id,id));
  const mobile=await resume();
  assert.deepEqual(mobile.moveOptions,{"-2,0":15});
  assert.equal(mobile.revision,first.revision);
  await api(endpoint,{revision:mobile.revision,commandId:uuid(),command:{kind:"move",to:foe.position}},422);
  const moved=await submit(mobile,{kind:"move",to:{q:-2,r:0}});
  assert.deepEqual(moved.position,{q:-2,r:0});
  assert.equal(moved.movement,15);
  assert.deepEqual((await resume()).position,moved.position);
  assert.deepEqual((await resume()).frame.enemies[0].position,{q:-1,r:0});
  console.log("Halfling Nimbleness rechecks the sheet on reload, blocks occupied endpoints, and replays one crossing.");
}finally{await db.$client.end()}
