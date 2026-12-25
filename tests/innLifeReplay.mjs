// Run against an isolated TEST_ORIGIN and its disposable DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {characters,questBattles} from "../shared/schema.ts";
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
  await db.update(characters).set({spells:{prepared:["Healing Word"],slotsMax:{1:4,2:3,3:2},slotsUsed:{}},
    subclass:"Life Domain",classFeatures:{feats:["Alert"]},inventory:[{name:"Holy Symbol",quantity:1}],equipment:{ring1:{name:"Test ring",initiativeBonus:30}}}).where(eq(characters.id,id));
  const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(QUEST_TEMPLATES[0]),5,"road",[5]).getState();
  const enc=plan.encounters[0],root="threshold/"+id,path=root+"/battles";
  const party=innParty(5).slice(0,3).map(n=>({...n,id:"companion-"+n.id,currentHp:n.maxHp}));
  const setup={quest:"spider-den",zone:plan.currentZoneDef.id,encounter:enc.id,salt:"road",origin:enc.hexPosition,
    levels:[5],hp:4,rules:{edition:"2014",flanking:false},party};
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


  const patient=party[1];
  patient.currentHp=0;
  patient.fallen={successes:0,failures:2,stable:false};
  const first=await begin();
  const option=b=>b.features.find(o=>o.id==="divine:preserveLife");
  const choice=option(first);
  assert.ok(choice&&!choice.reason,JSON.stringify(choice));
  assert.equal(choice.preserveLife.pool,25);
  const allocation=[{target:"player",amount:4},{target:patient.id,amount:6}];
  const use={kind:"feature",id:choice.id,allocation};
  await api(path+"/"+first.id,{revision:first.revision,commandId:uuid(),command:{...use,allocation:[...allocation,allocation[1]]}},422);
  const rescued=await submit(first,use);
  assert.equal(rescued.frame.hp,8);
  assert.equal(rescued.frame.party.find(a=>a.id===patient.id).currentHp,6);
  assert.ok(!rescued.deathSaves?.[patient.id]);
  assert.equal(rescued.resources.features.channelDivinity,1);
  assert.deepEqual((await api(path+"/"+first.id+"?resume=1")).battle.frame,rescued.frame);
  await submit(rescued,{kind:"leave"});
  const b=await begin();
  assert.match(option(b).reason,/Rest/);
  assert.equal(b.frame.hp,8);
  assert.equal(b.frame.party.find(a=>a.id===patient.id).currentHp,6);
  await submit(b,{kind:"leave"});
  const rest={requestId:uuid(),edition:"2014",long:false};
  assert.deepEqual(await api(root+"/rest",rest),await api(root+"/rest",rest));
  const rested=await begin();
  assert.ok(!option(rested).reason);
  assert.deepEqual((await api(root)).character.spells.slotsUsed,{});
  const healed=await submit(rested,{kind:"cast",spell:"Cure Wounds",tier:1,target:"player"});
  assert.ok(healed.frame.hp>rested.frame.hp);
  await submit(healed,{kind:"leave"});
  const poisoned=await begin();
  // The fixture supplies two conditions. The server builds the selection
  // from the active revision, and rechecks it when the command arrives.
  poisoned.frame.conditions.push({id:"prone",name:"Prone",duration:-1,source:"fall"},
    {id:"poisoned",name:"Poisoned",duration:5,source:"venom"},
    {id:"blinded",name:"Blinded",duration:4,source:"dust"});
  await db.update(questBattles).set({state:poisoned}).where(eq(questBattles.id,poisoned.id));
  const ready=await submit(poisoned,{kind:"stand"});
  const restore=ready.features.find(x=>x.id.startsWith("restore:2:")&&x.label.includes("Poisoned"));
  assert.ok(restore&&!restore.reason);
  const clear=await submit(ready,{kind:"feature",id:restore.id});
  assert.ok(!clear.frame.conditions.some(c=>c.id==="poisoned"));
  assert.ok(clear.frame.conditions.some(c=>c.id==="blinded"));
  assert.equal(clear.frame.hp,poisoned.frame.hp);
  assert.deepEqual((await api(path+"/"+clear.id+"?resume=1")).battle.frame,clear.frame);
  const spells=(await api(root)).character.spells;
  assert.deepEqual(spells.slotsUsed,{1:1,2:1});
  assert.deepEqual(spells.prepared,["Healing Word"]);
  console.log("Preserve Life split HP, Channel Divinity recharged, domain spells replayed once and the prepared list stayed unchanged.");
}finally{await db.$client.end()}
