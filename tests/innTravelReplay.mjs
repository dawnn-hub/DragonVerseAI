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
  const {id}=await api("characters",{name:"Fern",level:5,class:"druid",race:"human",wis:18,dex:18,con:20});
  // Force first initiative in this fixture. A random enemy hit could correctly
  // break concentration before travel and obscure a replay bug.
  await db.update(characters).set({spells:{prepared:["Conjure Animals"],slotsMax:{1:4,2:3,3:2},slotsUsed:{}},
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
    return data;
  };
  const submit=async(b,command)=>{
    const req={revision:b.revision,commandId:uuid(),command};
    const [one,two]=await Promise.all([api(path+"/"+b.id,req),api(path+"/"+b.id,req)]);
    assert.deepEqual(one,two);
    return one.battle;
  };

  const cast={kind:"cast",spell:"Conjure Animals",tier:3,beast:"brown_bear",target:"ground",center:{q:-1,r:0}};
  const recovery=async()=>(await api(root+"/recovery")).vitals;
  const slots=async()=>(await api(root)).character.spells.slotsUsed;
  const first=(await begin()).battle;
  assert.equal(first.phase,"player");
  const pack=await submit(first,cast);
  assert.equal(pack.summons.beast,"brown_bear");
  const ids=pack.summons.ids;
  assert.equal(ids.length,2);
  assert.deepEqual(pack.frame.party.map(a=>a.currentHp),[34,34]);
  // Seed one wound in this disposable encounter. Driving random hostile AI
  // until one particular animal is hit could kill it or break concentration.
  const injured=structuredClone(pack);
  injured.frame.party.find(a=>a.id===ids[0]).currentHp=17;
  injured.initiative.combatants.find(a=>a.id===ids[0]).currentHp=17;
  await db.update(questBattles).set({state:injured}).where(eq(questBattles.id,pack.id));
  const defending=await submit(injured,{kind:"summonOrder",order:"defend"});
  assert.equal(defending.summons.order,"defend");
  await submit(defending,{kind:"leave"});
  const between=await recovery();
  assert.deepEqual(between.pack.members.map(a=>[a.id,a.currentHp]),[[ids[0],17],[ids[1],34]]);
  assert.deepEqual(between.allies??{},{});
  assert.equal(between.pack.order,"defend");
  assert.equal(between.pack.tier,3);
  assert.deepEqual(await slots(),{3:1});

  const {battle:next,events}=await begin();
  assert.notEqual(next.id,first.id);
  assert.equal(next.phase,"player");
  assert.equal(next.frame.action,false);
  assert.equal(next.frame.focus.spellName,"conjure animals");
  assert.equal(next.frame.focus.spellLevel,3);
  assert.deepEqual(next.summons.ids,ids);
  assert.equal(next.summons.order,"defend");
  assert.equal(next.summons.beast,"brown_bear");
  assert.ok(next.summons.rounds>0&&next.summons.rounds<=defending.summons.rounds);
  assert.deepEqual(next.frame.party.map(a=>[a.id,a.currentHp]),[[ids[0],17],[ids[1],34]]);
  const turns=next.initiative.combatants.filter(c=>ids.includes(c.id));
  const groups=events.filter(e=>e.kind==="roll"&&e.name.includes("group initiative"));
  assert.equal(groups.length,1);
  assert.deepEqual(turns.map(c=>[c.id,c.currentHp,c.initiative]),[[ids[0],17,groups[0].total],[ids[1],34,groups[0].total]]);
  const occupied=[next.position,...next.frame.party.map(a=>a.position),...next.frame.enemies.map(a=>a.position)];
  assert.equal(new Set(occupied.map(p=>p.q+","+p.r)).size,occupied.length);
  const loaded=(await api(path+"/"+next.id+"?resume=1")).battle;
  assert.deepEqual(loaded.initiative,next.initiative);
  assert.deepEqual(loaded.summons,next.summons);
  assert.deepEqual(await slots(),{3:1});
  const ended=await submit(loaded,{kind:"dropFocus"});
  assert.equal(ended.summons,undefined);
  assert.deepEqual(ended.frame.party,[]);
  await submit(ended,{kind:"leave"});
  assert.equal((await recovery()).pack,undefined);

  const fresh=(await begin()).battle;
  assert.equal(fresh.summons,undefined);
  const second=await submit(fresh,cast);
  assert.deepEqual(second.frame.party.map(a=>a.currentHp),[34,34]);
  await submit(second,{kind:"leave"});
  assert.ok((await recovery()).pack);
  const rest={requestId:uuid(),edition:"2014",long:false};
  assert.deepEqual(await api(root+"/rest",rest),await api(root+"/rest",rest));
  assert.equal((await recovery()).pack,undefined);
  const rested=(await begin()).battle;
  assert.equal(rested.summons,undefined);
  assert.equal(rested.frame.focus,undefined);
  assert.deepEqual(rested.frame.party,[]);
  assert.deepEqual(await slots(),{3:2});
  console.log("Generated Inn bears survived withdrawal and replay with HP, order and one initiative roll. Dismissal and rest ended the pack.");
}finally{await db.$client.end()}
