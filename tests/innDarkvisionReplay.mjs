// Run against an isolated TEST_ORIGIN and its disposable DATABASE_URL.
import assert from "node:assert/strict";
import {eq} from "drizzle-orm";
import {db} from "../server/storage.ts";
import {characters,questBattles} from "../shared/schema.ts";
import {innParty} from "../shared/innParty.ts";
import {hexDistance} from "../shared/combatAI.ts";
import {GAME_TIME_SCALE} from "../shared/gameTime.ts";
import {hourMs} from "../shared/expedition.ts";
import {spellLight} from "../shared/rulesEngine/cover.ts";
import {QUEST_TEMPLATES} from "../shared/innQuests.ts";
import {QuestOrchestrator} from "../client/src/lib/QuestOrchestrator.ts";
import {convertQuestTemplateToQuestBlock} from "../client/src/lib/questAdapter.ts";

let cookie="";
const uuid=()=>crypto.randomUUID();
async function request(path,body,status=200){
  const response=await fetch(process.env.TEST_ORIGIN+"/api/"+path,{
    method:body?"POST":"GET",
    headers:{cookie,Connection:"close","Content-Type":"application/json","X-Forwarded-Proto":"https"},
    body:JSON.stringify(body)
  });
  cookie=response.headers.get("set-cookie")?.split(";")[0]??cookie;
  const data=await response.json();
  assert.equal(response.status,status,JSON.stringify(data).slice(0,250));
  return data;
}

try{
  await request("auth/register",{email:uuid()+"@example.org",password:uuid()});
  const {id}=await request("characters",{name:"Ava",level:8,class:"wizard",race:"human",int:18,con:14,dex:16});
  await db.update(characters).set({spells:{prepared:["Darkvision"],slotsUsed:{}},classFeatures:{feats:["Alert"]},
    equipment:{ring1:{name:"Initiative Test",initiativeBonus:30}}}).where(eq(characters.id,id));
  const root="threshold/"+id,path=root+"/battles",edition="2014";
  const restId=uuid();
  await request(root+"/rest",{requestId:restId,edition,long:false,hp:10});
  const field={requestId:uuid(),edition,action:{kind:"cast",spell:"Darkvision",tier:2}};
  const [fieldCast,fieldRetry]=await Promise.all([request(root+"/care",field),request(root+"/care",field)]);
  assert.deepEqual(fieldCast,fieldRetry);
  assert.equal(fieldCast.vitals.rest,undefined);
  assert.equal(fieldCast.vitals.spent,0);
  await request(root+"/care",{requestId:uuid(),edition,action:{kind:"die",sides:6,rest:restId,expected:0}},422);
  assert.deepEqual((await request(root+"/recovery")).vitals,fieldCast.vitals);
  assert.deepEqual((await request(root)).character.spells.slotsUsed,{2:1});
  const effect=vitals=>vitals.ongoing.filter(s=>s.id==="darkvision");
  assert.equal(effect(fieldCast.vitals).length,1);
  const fieldDeadline=effect(fieldCast.vitals)[0].until;
  const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(QUEST_TEMPLATES[0]),8,"road",[8]).getState();
  const enc=plan.encounters[0];
  const party=innParty(8).slice(0,3).map(n=>({...n,id:"companion-"+n.id,currentHp:n.maxHp}));
  const setup={quest:"spider-den",zone:plan.currentZoneDef.id,encounter:enc.id,salt:"road",origin:enc.hexPosition,
    levels:[8],hp:fieldCast.vitals.hp,rules:{edition,flanking:false},party};
  await request("characters/"+id+"/quests/accept",{questId:setup.quest,name:"Spider Den",
    objectives:[{type:"kill",target:"Giant Spider",count:8}]});
  const begin=async()=> (await request(path,{...setup,requestId:uuid()})).battle;
  const resume=async b=> (await request(path+"/"+b.id+"?resume=1")).battle;
  const submit=async(b,command)=>{
    const payload={revision:b.revision,commandId:uuid(),command};
    const [first,second]=await Promise.all([request(path+"/"+b.id,payload),request(path+"/"+b.id,payload)]);
    assert.deepEqual(first,second);
    return first.battle;
  };

  const when=()=>Date.now()*GAME_TIME_SCALE+fieldCast.clock.elapsedHours*hourMs;
  const remaining=s=>s.duration*6000-(s.elapsedMs??0);
  const entryStarted=when();
  const first=await begin();
  const entryFinished=when();
  assert.equal(first.phase,"player");
  assert.equal(first.frame.conditions.filter(s=>s.id==="darkvision").length,1);
  const entryStamp=fieldDeadline-remaining(first.frame.conditions.find(s=>s.id==="darkvision"));
  assert.ok(entryStamp>=entryStarted&&entryStamp<=entryFinished);
  const target=first.frame.party.find(a=>hexDistance(first.position,a.position)===1);
  assert.ok(target);
  first.sight={q:-2,r:0,rows:[".".repeat(18),".".repeat(18)],dark:{playerRange:0,lights:[]}};
  await db.update(questBattles).set({state:first}).where(eq(questBattles.id,first.id));
  const resumed=await resume(first);
  assert.equal(spellLight(resumed).dark.playerRange,60);
  const cast=await submit(resumed,{kind:"cast",spell:"Darkvision",tier:2,target:target.id});
  assert.equal(cast.frame.action,true);
  assert.equal(cast.frame.focus,undefined);
  assert.equal((await resume(cast)).frame.party.find(a=>a.id===target.id).conditions.filter(s=>s.id==="darkvision").length,1);
  const exitStarted=when();
  await submit(cast,{kind:"leave"});
  const exitFinished=when();
  const saved=effect((await request(root+"/recovery")).vitals);
  assert.equal(saved.length,2);
  // Combat advances rounds rather than the accelerated real-world clock.
  // Bound the server's exit stamp, not the request duration under CPU load.
  const savedSelf=saved.find(s=>s.targets===undefined);
  const savedRecruit=saved.find(s=>s.targets);
  const exitStamp=savedSelf.until-remaining(cast.frame.conditions.find(s=>s.id==="darkvision"));
  assert.ok(exitStamp>=exitStarted&&exitStamp<=exitFinished);
  assert.deepEqual(savedRecruit.targets,[target.id]);
  assert.equal(savedRecruit.until-remaining(cast.frame.party.find(a=>a.id===target.id).conditions.find(s=>s.id==="darkvision")),exitStamp);

  const next=await resume(await begin());
  assert.equal(next.frame.conditions.filter(s=>s.id==="darkvision").length,1);
  assert.deepEqual(next.frame.party.filter(a=>a.conditions.some(s=>s.id==="darkvision")).map(a=>a.id),[target.id]);
  assert.deepEqual((await request(root)).character.spells.slotsUsed,{2:2});
  await submit(next,{kind:"leave"});
  const rested=await request(root+"/rest",{edition,long:true,requestId:uuid()});
  assert.equal(rested.vitals.ongoing?.some(s=>s.id==="darkvision")??false,false);
  assert.deepEqual((await request(root)).character.spells.slotsUsed,{});
  console.log("Darkvision field and recruit casts replayed once each, retained separate travel clocks and expired on a long rest.");
}finally{await db.$client.end()}
