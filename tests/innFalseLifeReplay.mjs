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
  const {id}=await api("characters",{name:"Sael",level:5,class:"wizard",race:"human",int:18,dex:18,con:20});
  // Force first initiative in this fixture. A random enemy hit could correctly
  // consume temporary HP before inspection and obscure a replay bug.
  await db.update(characters).set({spells:{prepared:["False Life"],slotsMax:{3:2},slotsUsed:{}},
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
    return one;
  };

  const first=(await begin()).battle;
  assert.equal(first.phase,"player");
  const cast={kind:"cast",spell:"False Life",tier:3,target:"player"};
  const {battle,events}=await submit(first,cast);
  const roll=events.find(e=>e.kind==="roll"&&e.name==="False Life");
  assert.equal(roll.faces.length,1);
  assert.equal(roll.sides,4);
  assert.equal(roll.total,roll.faces[0]+14);
  assert.equal(battle.frame.temp,roll.total);
  assert.equal(battle.frame.hp,first.frame.hp);
  assert.equal(battle.frame.action,true);
  assert.equal(battle.frame.focus,undefined);
  const check=async(b,temp)=>{
    const {battle}=await api(path+"/"+b.id+"?resume=1");
    assert.equal(battle.frame.temp,temp);
    assert.equal(battle.frame.conditions.find(c=>c.id==="false_life").spellLevel,3);
    assert.deepEqual((await api(root)).character.spells.slotsUsed,{3:1});
  };
  await check(battle,roll.total);

  // Preload deterministic partial absorption. The battle API handles the
  // normal withdrawal, save, reload, re-entry and rest from this point.
  battle.frame.temp=5;
  await db.update(questBattles).set({state:battle}).where(eq(questBattles.id,battle.id));
  await submit(battle,{kind:"leave"});
  const next=(await begin()).battle;
  await check(next,5);
  await submit(next,{kind:"leave"});
  const rest={requestId:uuid(),edition:"2014",long:false};
  assert.deepEqual(await api(root+"/rest",rest),await api(root+"/rest",rest));
  const rested=(await begin()).battle;
  assert.equal(rested.frame.temp,0);
  assert.ok(!rested.frame.conditions.some(c=>c.id==="false_life"));
  assert.deepEqual((await api(root)).character.spells.slotsUsed,{3:1});
  console.log("False Life replayed one roll and slot, restored a partial pool and expired on rest.");
}finally{await db.$client.end()}
