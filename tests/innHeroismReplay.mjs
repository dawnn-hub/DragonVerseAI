// Run against an isolated TEST_ORIGIN and its disposable DATABASE_URL.
import assert from "node:assert/strict";
import {eq} from "drizzle-orm";
import {db} from "../server/storage.ts";
import {characters,questBattles} from "../shared/schema.ts";
import {innParty} from "../shared/innParty.ts";
import {hexDistance} from "../shared/combatAI.ts";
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
  const {id}=await request("characters",{name:"Alys",level:8,class:"bard",race:"human",cha:18,con:14,dex:16});
  await db.update(characters).set({spells:{prepared:["Heroism"],slotsUsed:{}},
    equipment:{ring1:{name:"Initiative Test",initiativeBonus:30}}}).where(eq(characters.id,id));
  const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(QUEST_TEMPLATES[0]),8,"road",[8]).getState();
  const enc=plan.encounters[0],root="threshold/"+id,path=root+"/battles";
  const party=innParty(8).slice(0,3).map(n=>({...n,id:"companion-"+n.id,currentHp:n.maxHp}));
  const setup={quest:"spider-den",zone:plan.currentZoneDef.id,encounter:enc.id,salt:"road",origin:enc.hexPosition,
    levels:[8],hp:35,rules:{edition:"2014",flanking:false},party};
  await request("characters/"+id+"/quests/accept",{questId:setup.quest,name:"Spider Den",
    objectives:[{type:"kill",target:"Giant Spider",count:8}]});
  const begin=async()=>{
    const {battle}=await request(path,{...setup,requestId:uuid()});
    return battle;
  };
  const submit=async(b,command)=>{
    const payload={revision:b.revision,commandId:uuid(),command};
    const [first,second]=await Promise.all([request(path+"/"+b.id,payload),request(path+"/"+b.id,payload)]);
    assert.deepEqual(first,second);
    return first.battle;
  };

  let b=await begin();
  assert.equal(b.phase,"player");
  const target=b.frame.party.find(a=>hexDistance(b.position,a.position)===1);
  assert.ok(target);
  // Lock the fixture's other actions so that no random hit can alter a
  // spell recipient or interrupt Heroism before its next turn boundary.
  for(const a of [...b.frame.party,...b.frame.enemies])
    a.conditions=[{id:"stunned",name:"Stunned",source:"fixture",duration:-1}];
  await db.update(questBattles).set({state:b}).where(eq(questBattles.id,b.id));

  b=await submit(b,{kind:"cast",spell:"Heroism",tier:2,target:"player",targets:["player",target.id]});
  assert.equal(b.frame.temp,0);
  assert.equal(b.frame.party.find(a=>a.id===target.id).temporaryHp,0);
  assert.equal(b.frame.focus.spellName,"heroism");
  b=await submit(b,{kind:"end"});
  for(let i=0;b.phase==="others"&&i<16;i++)b=await submit(b,{kind:"advance"});
  assert.equal(b.phase,"player");
  assert.equal(b.frame.temp,4);
  assert.equal(b.frame.party.find(a=>a.id===target.id).temporaryHp,4);
  b.frame.party.find(a=>a.id===target.id).temporaryHp=1;
  await db.update(questBattles).set({state:b}).where(eq(questBattles.id,b.id));
  await submit(b,{kind:"leave"});
  const next=await begin();
  const read=await request(path+"/"+next.id+"?resume=1");
  assert.equal(read.battle.frame.focus.spellName,"heroism");
  assert.equal(read.battle.frame.party.find(a=>a.id===target.id).temporaryHp,1);
  assert.equal(read.battle.frame.party.filter(a=>a.temporaryHp>0).length,1);
  assert.deepEqual((await request(root)).character.spells.slotsUsed,{2:1});
  await submit(next,{kind:"leave"});
  await request(root+"/rest",{edition:"2014",long:false,requestId:uuid()});
  assert.ok(!(await request(root+"/recovery")).vitals.ongoing?.some(c=>c.id==="heroism"));
  console.log("Heroism replayed one slot and recipient selection, refreshed pools on turns, carried the partial recruit pool, and expired on rest.");
}finally{await db.$client.end()}
