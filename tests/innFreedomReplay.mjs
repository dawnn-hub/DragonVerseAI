// Run against an isolated TEST_ORIGIN and its disposable DATABASE_URL.
import assert from "node:assert/strict";
import {eq} from "drizzle-orm";
import {db} from "../server/storage.ts";
import {characters,questBattles} from "../shared/schema.ts";
import {hourMs} from "../shared/expedition.ts";
import {QUEST_TEMPLATES} from "../shared/innQuests.ts";
import {QuestOrchestrator} from "../client/src/lib/QuestOrchestrator.ts";
import {convertQuestTemplateToQuestBlock} from "../client/src/lib/questAdapter.ts";

const uuid=()=>crypto.randomUUID();
let cookie="";
async function request(path,body,status=200){
  const response=await fetch(process.env.TEST_ORIGIN+"/api/"+path,{
    method:body?"POST":"GET",headers:{cookie,Connection:"close","Content-Type":"application/json","X-Forwarded-Proto":"https"},
    body:JSON.stringify(body),
  });
  cookie=response.headers.get("set-cookie")?.split(";")[0]??cookie;
  const data=await response.json();
  assert.equal(response.status,status,JSON.stringify(data).slice(0,275));
  return data;
}

try{
  await request("auth/register",{email:uuid()+"@example.org",password:uuid()});
  const {id}=await request("characters",{name:"Bea",level:9,class:"cleric",race:"human",wis:18,con:14,dex:16});
  await db.update(characters).set({spells:{prepared:["Freedom of Movement"],slotsUsed:{}},classFeatures:{feats:["Alert"]},
    inventory:[{id:"horse",name:"Riding Horse",quantity:1}],
    equipment:{ring1:{name:"Fixture ring",initiativeBonus:30}}}).where(eq(characters.id,id));
  const root="threshold/"+id,path=root+"/battles";
  const quest=QUEST_TEMPLATES[0],plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(quest),9,"road",[9]).getState();
  const enc=plan.encounters[0];
  await request("characters/"+id+"/quests/accept",{questId:quest.id,name:quest.name,
    objectives:[{type:"kill",target:"Giant Spider",count:8}]});
  const begin=async()=> (await request(path,{quest:quest.id,zone:plan.currentZoneDef.id,encounter:enc.id,salt:"road",
    origin:enc.hexPosition,levels:[9],hp:30,rules:{edition:"2014",flanking:false},party:[],requestId:uuid()})).battle;
  const resume=async b=> (await request(path+"/"+b.id+"?resume=1")).battle;
  const submit=async(b,command)=>{
    const payload={revision:b.revision,commandId:uuid(),command};
    const [one,two]=await Promise.all([request(path+"/"+b.id,payload),request(path+"/"+b.id,payload)]);
    assert.deepEqual(one,two);
    return one.battle;
  };
  const field={requestId:uuid(),edition:"2014",action:{kind:"cast",spell:"Freedom of Movement",tier:4}};
  const [firstField,replayedField]=await Promise.all([request(root+"/care",field),request(root+"/care",field)]);
  assert.deepEqual(firstField,replayedField);
  assert.equal(firstField.vitals.ongoing.filter(c=>c.id==="freedom_of_movement").length,1);
  await request(root+"/care",{...field,requestId:uuid(),action:{...field.action,target:"companion-thrain-ironforge"}},422);
  const started=await begin();
  assert.equal(started.phase,"player");
  assert.equal(started.frame.conditions.filter(c=>c.id==="freedom_of_movement").length,1);
  let b=await submit(started,{kind:"cast",spell:"Freedom of Movement",tier:4,target:"player"});
  assert.equal(b.frame.action,true);
  assert.equal(b.frame.focus,undefined);
  const status=a=>a.frame.conditions.filter(c=>c.id==="freedom_of_movement").at(-1);
  b=await resume(b);
  assert.equal(status(b).duration,600);
  const terrain={"0,0":5,"1,0":10,"2,0":10,"3,0":10,"4,0":5};
  b.position={q:0,r:0};
  for(const [i,foe] of b.frame.enemies.entries())foe.position={q:4,r:2+i};
  await db.update(questBattles).set({state:b,terrain}).where(eq(questBattles.id,b.id));
  b=await resume(b);
  assert.equal(b.moveOptions["3,0"],15);
  b=await submit(b,{kind:"move",to:{q:3,r:0}});
  assert.equal(b.movement,15);
  assert.deepEqual(b.position,{q:3,r:0});
  await submit(b,{kind:"leave"});
  const saved=await request(root+"/recovery");
  const savedEffects=saved.vitals.ongoing.filter(c=>c.id==="freedom_of_movement");
  assert.equal(savedEffects.length,2);
  const effect=savedEffects[1];
  assert.equal(effect.spellLevel,4);
  assert.equal(effect.targets,undefined);
  assert.equal(effect.focus,undefined);
  b=await begin();
  assert.ok(status(b).duration>0&&status(b).duration<=600);
  assert.deepEqual((await request(root)).character.spells.slotsUsed,{4:2});
  await submit(b,{kind:"leave"});
  const rest=await request(root+"/rest",{requestId:uuid(),edition:"2014",long:false});
  assert.equal(rest.clock.elapsedHours,1);
  assert.ok(!rest.vitals.ongoing?.some(c=>c.id==="freedom_of_movement"));
  assert.deepEqual((await request(root)).character.spells.slotsUsed,{4:2});
  b=await begin();
  b.position={q:0,r:0};
  for(const [i,foe] of b.frame.enemies.entries())foe.position={q:4,r:2+i};
  await db.update(questBattles).set({state:b,terrain}).where(eq(questBattles.id,b.id));
  b=await resume(b);
  b=await submit(b,{kind:"mount",id:"horse"});
  assert.equal(b.moveOptions["3,0"],30);
  b=await submit(b,{kind:"cast",spell:"Freedom of Movement",tier:5,target:"inn-mount"});
  assert.equal((await resume(b)).moveOptions["3,0"],15);
  assert.equal(b.mountWards[0].id,"mount:horse");
  b=await submit(b,{kind:"move",to:{q:3,r:0}});
  assert.equal(b.mount.movement,15);
  assert.deepEqual(b.mount.position,{q:3,r:0});
  await submit(b,{kind:"leave"});
  const ward=(await request(root+"/recovery")).vitals.ongoing.find(c=>c.id==="freedom_of_movement");
  assert.deepEqual(ward.targets,["mount:horse"]);
  assert.equal(ward.spellLevel,5);
  b=await begin();
  assert.equal(b.mount,undefined);
  b=await submit(b,{kind:"mount",id:"horse"});
  assert.equal(b.mountWards[0].conditions[0].spellLevel,5);
  assert.deepEqual((await request(root)).character.spells.slotsUsed,{4:2,5:1});
  console.log("Freedom of Movement replayed field and combat casts, restored mounted movement and kept the same animal’s timer across reload and re-entry.");
}finally{await db.$client.end()}
