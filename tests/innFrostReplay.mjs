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
  const {id}=await api("characters",{name:"Rime",level:5,class:"warlock",race:"human",cha:18,dex:18,con:20});
  // Force first initiative in this fixture. A random enemy hit could correctly
  // consume temporary HP before inspection and obscure a replay bug.
  await db.update(characters).set({spells:{known:["Armor of Agathys"],slotsMax:{3:2},slotsUsed:{}},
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

  const frost=b=>b.frame.conditions.filter(c=>c.id==="armor_of_agathys");
  const resume=async b=>(await api(path+"/"+b.id+"?resume=1")).battle;
  const book=async()=>(await api(root)).character.spells;
  function check(b,temp){
    assert.equal(b.frame.temp,temp);
    assert.equal(b.frame.focus,undefined);
    const effects=frost(b);
    assert.equal(effects.length,1);
    assert.equal(effects[0].source,id);
    assert.equal(effects[0].spellLevel,3);
    assert.ok(effects[0].duration>0&&effects[0].duration<=600);
  }

  const first=(await begin()).battle;
  assert.equal(first.phase,"player");
  const armored=await submit(first,{kind:"cast",spell:"Armor of Agathys",tier:3,target:"player"});
  assert.equal(armored.frame.action,true);
  assert.equal(armored.frame.hp,first.frame.hp);
  check(armored,15);
  check(await resume(armored),15);
  assert.deepEqual((await book()).slotsUsed,{3:1});
  assert.equal((await book()).pactUsed,1);

  // Seed partial absorption only in this disposable encounter. Random enemy
  // attacks can miss or break through the entire pool before withdrawal.
  const damaged=structuredClone(armored);
  damaged.frame.temp=6;
  await db.update(questBattles).set({state:damaged}).where(eq(questBattles.id,damaged.id));
  await submit(damaged,{kind:"leave"});
  const next=(await begin()).battle;
  assert.notEqual(next.id,first.id);
  assert.equal(next.frame.action,false);
  assert.equal(next.frame.hp,first.frame.hp);
  check(next,6);
  check(await resume(next),6);
  assert.deepEqual((await book()).slotsUsed,{3:1});
  assert.equal((await book()).pactUsed,1);

  await submit(next,{kind:"leave"});
  const rest={requestId:uuid(),edition:"2014",long:false};
  assert.deepEqual(await api(root+"/rest",rest),await api(root+"/rest",rest));
  const rested=(await begin()).battle;
  assert.equal(rested.frame.temp,0);
  assert.deepEqual(frost(rested),[]);
  const recovered=await book();
  assert.deepEqual(recovered.slotsUsed,{});
  assert.equal(recovered.pactUsed??0,0);
  await submit(rested,{kind:"leave"});
  console.log("Armor of Agathys kept 6 of 15 temporary HP across withdrawal and reload. One short rest expired it and restored the Pact slot.");
}finally{await db.$client.end()}
