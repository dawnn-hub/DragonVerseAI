// Run against an isolated TEST_ORIGIN and its disposable DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {characters,questBattles} from "../shared/schema.ts";
import {eq} from "drizzle-orm";
import {QUEST_TEMPLATES} from "../shared/innQuests.ts";
import {QuestOrchestrator} from "../client/src/lib/QuestOrchestrator.ts";
import {convertQuestTemplateToQuestBlock} from "../client/src/lib/questAdapter.ts";

import {hexDistance} from "../shared/combatAI.ts";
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
  const {id}=await api("characters",{name:"Rhea",level:8,class:"cleric",race:"human",int:18,dex:18,con:20});
  // Force first initiative in this fixture. A random enemy hit could correctly
  // break concentration before withdrawal and obscure a replay bug.
  await db.update(characters).set({spells:{prepared:["Protection from Poison"],slotsMax:{1:4,2:3,3:3,4:2},slotsUsed:{}},
    subclass:"Life Domain",classFeatures:{feats:["Alert"]},inventory:[{name:"Holy Symbol",quantity:1}],equipment:{ring1:{name:"Test ring",initiativeBonus:30}}}).where(eq(characters.id,id));
  const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(QUEST_TEMPLATES[0]),8,"road",[8]).getState();
  const enc=plan.encounters[0],root="threshold/"+id,path=root+"/battles";
  const party=innParty(8).slice(0,3).map(n=>({...n,id:"companion-"+n.id,currentHp:n.maxHp}));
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
  const patient=first.frame.party.find(a=>hexDistance(first.position,a.position)===1);
  const target=patient.id;
  const poison={id:"poisoned",name:"Poisoned",source:"inn-spider-venom"};
  patient.conditions.push({...poison,duration:600},{...poison,id:"paralyzed",name:"Paralyzed",duration:600},
    {id:"poisoned",name:"Toxic spores",source:"spores",duration:8});
  await db.update(questBattles).set({state:first}).where(eq(questBattles.id,first.id));
  assert.ok(first.features.some(o=>o.id==="ward:poison:2"&&!o.reason));
  const cast={kind:"cast",spell:"Protection from Poison",tier:2,target,restore:poison};
  await api(path+"/"+first.id,{revision:first.revision,commandId:uuid(),command:{
    ...cast,restore:{...poison,source:"missing"}}},422);
  const inspect=async()=> (await api(root)).character.spells;
  assert.deepEqual((await inspect()).slotsUsed,{});
  const protectedBattle=await submit(first,cast);
  const protectedAlly=b=>b.frame.party.find(a=>a.id===target);
  const ward=b=>protectedAlly(b).conditions.find(c=>c.id==="protection_from_poison");
  assert.equal(ward(protectedBattle).duration,600);
  assert.ok(protectedAlly(protectedBattle).conditions.some(c=>c.source==="spores"));
  assert.ok(!protectedAlly(protectedBattle).conditions.some(c=>c.source===poison.source));
  assert.deepEqual((await inspect()).slotsUsed,{2:1});
  await submit(protectedBattle,{kind:"leave"});
  const until=async()=> (await api(root+"/recovery")).vitals.ongoing?.find(c=>
    c.id==="protection_from_poison"&&c.targets?.includes(target))?.until;
  const expiry=await until();
  assert.ok(expiry);
  setup.party=[];
  const solo=await begin();
  assert.ok(!solo.frame.conditions.some(c=>c.id==="protection_from_poison"));
  await submit(solo,{kind:"leave"});
  assert.equal(await until(),expiry);
  setup.party=party;
  const restored=await begin();
  assert.ok(ward(restored)?.duration>0&&ward(restored).duration<=600);
  await submit(restored,{kind:"leave"});
  await api(root+"/rest",{requestId:uuid(),long:false,edition:"2014"});
  assert.equal(await until(),undefined);
  assert.equal(ward(await begin()),undefined);
  assert.deepEqual((await inspect()).slotsUsed,{2:1});
  console.log("Poison protection validates the chosen poison, spends once, follows the recruit and expires during rest.");
}finally{await db.$client.end()}
