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
  // Force first initiative in this fixture. A random enemy hit could correctly
  // break concentration before the replacement cast and obscure a replay bug.
  await db.update(characters).set({spells:{prepared:["Blur","Invisibility","Cure Wounds"],slotsMax:{1:4,2:3,3:2},slotsUsed:{}},
    classFeatures:{feats:["Alert"]},inventory:[],equipment:{ring1:{name:"Test ring",initiativeBonus:30}}}).where(eq(characters.id,id));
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

  const effects=b=>b.frame.conditions.filter(c=>["blur","invisibility"].includes(c.id));
  function check(b,spellName,spellLevel,maxDuration){
    assert.deepEqual(b.frame.focus,spellName?{spellName,spellLevel,roundsCast:0}:undefined);
    assert.equal(effects(b).length,spellName?1:0);
    if(!spellName)return;
    const [effect]=effects(b);
    assert.equal(effect.id,spellName);
    assert.equal(effect.source,id);
    assert.equal(effect.spellLevel,spellLevel);
    assert.ok(effect.duration>0&&effect.duration<=maxDuration);
  }
  const resume=async b=>{
    const saved=(await api(path+"/"+b.id+"?resume=1")).battle;
    assert.deepEqual(saved.frame.focus,b.frame.focus);
    assert.deepEqual(effects(saved),effects(b));
    return saved;
  };
  const transfer=async(b,name,tier)=>{
    await submit(b,{kind:"leave"});
    const next=await begin();
    assert.notEqual(next.id,b.id);
    check(next,name,tier,effects(b)[0].duration);
    return resume(next);
  };

  let b=await begin();
  assert.equal(b.phase,"player");
  b=await submit(b,{kind:"cast",spell:"Blur",tier:2,target:"player"});
  check(b,"blur",2,10);
  b=await transfer(b,"blur",2);
  assert.deepEqual((await api(root)).character.spells.slotsUsed,{2:1});
  assert.equal(b.phase,"player");
  assert.equal(b.frame.focus?.spellName,"blur");
  b=await submit(b,{kind:"cast",spell:"Invisibility",tier:3,target:"player"});
  check(b,"invisibility",3,600);
  b=await transfer(b,"invisibility",3);
  b=await submit(b,{kind:"dropFocus"});
  check(await resume(b));
  await submit(b,{kind:"leave"});
  assert.deepEqual((await api(root+"/recovery")).vitals.ongoing??[],[]);
  const end=await begin();
  check(await resume(end));
  assert.deepEqual((await api(root)).character.spells.slotsUsed,{2:1,3:1});
  const hidden=await submit(end,{kind:"cast",spell:"Invisibility",tier:2,target:"player"});
  await submit(hidden,{kind:"leave"});
  const care={requestId:uuid(),edition:"2014",action:{kind:"cast",spell:"Cure Wounds",tier:1}};
  await api(root+"/care",{...care,action:{...care.action,spell:"Blur"}},422);
  assert.ok((await api(root+"/recovery")).vitals.ongoing.some(c=>c.id==="invisibility"&&c.focus));
  const [healed,retry]=await Promise.all([api(root+"/care",care),api(root+"/care",care)]);
  assert.deepEqual(retry,healed);
  assert.ok(healed.events.some(e=>e.message?.includes("Invisibility ends")));
  assert.deepEqual((await api(root+"/care",care)).vitals.ongoing??[],[]);
  const reopened=await begin();
  check(reopened);
  await submit(reopened,{kind:"leave"});
  await api(root+"/care",care,409);
  assert.deepEqual((await api(root)).character.spells.slotsUsed,{1:1,2:2,3:1});
  console.log("Inn concentration survives transfer and resume, upcast replacement and manual dismissal replay once.");
}finally{await db.$client.end()}
