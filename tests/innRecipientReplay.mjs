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
  await db.update(characters).set({spells:{prepared:["Bless"],slotsMax:{1:4,2:3,3:2},slotsUsed:{}},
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


  const b=await begin();
  assert.equal(b.phase,"player");
  const [first,,third]=party.map(a=>a.id);
  const blessed=b=>b.frame.party.filter(a=>a.conditions.some(c=>c.id==="bless")).map(a=>a.id).sort();
  const cast=await submit(b,{kind:"cast",spell:"Bless",tier:1,target:first,targets:[first,third]});
  assert.deepEqual(blessed(cast),[first,third].sort());
  assert.ok(!cast.frame.conditions.some(c=>c.id==="bless"));
  await submit(cast,{kind:"leave"});
  setup.party=[party[2],party[1],party[0]];
  const next=await begin();
  assert.deepEqual(blessed(next),[first,third].sort());
  assert.equal(next.frame.focus.spellName,"bless");
  assert.ok(!next.frame.conditions.some(c=>c.id==="bless"));
  const saved=(await api(path+"/"+next.id+"?resume=1")).battle;
  assert.deepEqual(saved.frame,next.frame);
  assert.deepEqual((await api(root)).character.spells.slotsUsed,{1:1});
  const dropped=await submit(next,{kind:"dropFocus"});
  assert.deepEqual(blessed(dropped),[]);
  assert.equal(dropped.frame.focus,undefined);
  await submit(dropped,{kind:"leave"});
  assert.deepEqual(blessed(await begin()),[]);
  console.log("Bless transferred only to the chosen companions across reordering, resume and dismissal.");
}finally{await db.$client.end()}
