// Run with the matching disposable TEST_ORIGIN and DATABASE_URL.
import assert from "node:assert/strict";
import {eq} from "drizzle-orm";
import {db} from "../server/storage.ts";
import {characters,questBattles} from "../shared/schema.ts";
import {innParty} from "../shared/innParty.ts";
import {QUEST_TEMPLATES} from "../shared/innQuests.ts";
import {QuestOrchestrator} from "../client/src/lib/QuestOrchestrator.ts";
import {convertQuestTemplateToQuestBlock} from "../client/src/lib/questAdapter.ts";

let cookie="";
const uuid=()=>crypto.randomUUID();
async function request(path,body,status=200){
  const response=await fetch(process.env.TEST_ORIGIN+"/api/"+path,{method:body?"POST":"GET",
    headers:{cookie,Connection:"close","Content-Type":"application/json","X-Forwarded-Proto":"https"},body:JSON.stringify(body)});
  cookie=response.headers.get("set-cookie")?.split(";")[0]??cookie;
  const data=await response.json();
  assert.equal(response.status,status,JSON.stringify(data).slice(0,300));
  return data;
}

try{
  await request("auth/register",{email:uuid()+"@example.org",password:uuid()});
  const {id}=await request("characters",{name:"Mira",level:8,class:"wizard",race:"human",con:16,int:18});
  await db.update(characters).set({classFeatures:{feats:["Alert"]},
    equipment:{ring1:{name:"Fixture initiative",initiativeBonus:30}}}).where(eq(characters.id,id));
  const root="threshold/"+id,recruits=root+"/recruits",path=root+"/battles",expeditions=root+"/expeditions";
  const npc=innParty(8).find(actor=>actor.class==="Wizard");
  const recruit="companion-"+npc.id;
  await request(recruits,{expected:0,ids:["unknown"]},422);
  await request(recruits,{expected:0,ids:[npc.id,npc.id]},400);
  const enroll={expected:0,ids:[npc.id]};
  const [first,retry]=await Promise.all([request(recruits,enroll),request(recruits,enroll)]);
  assert.deepEqual(first,retry);
  assert.deepEqual(first.clock.roster,{revision:1,ids:[npc.id]});
  assert.deepEqual(first.vitals.allies[recruit],{hp:npc.maxHp,spent:0,used:{},wind:false});
  const rest=await request(root+"/rest",{requestId:uuid(),long:false,edition:"2014"});
  assert.deepEqual(rest.clock.roster,first.clock.roster);

  const embark={requestId:uuid(),quest:"spider-den",rosterRevision:1};
  await request(expeditions,embark,422);
  await request("characters/"+id+"/quests/accept",{questId:embark.quest,name:"Spider Den",
    objectives:[{type:"kill",target:"Giant Spider",count:8}]});
  const [departure,departureRetry]=await Promise.all([request(expeditions,embark),request(expeditions,embark)]);
  assert.deepEqual(departure,departureRetry);
  assert.deepEqual(departure.expedition.levels,[8,8]);
  assert.match(departure.expedition.salt,/^[0-9a-f-]{36}$/i);
  await request(expeditions,{...embark,quest:"lost-tome"},409);
  const testedRest=await request(root+"/rest",{requestId:uuid(),long:false,edition:"2014"});
  assert.deepEqual(testedRest.clock.expedition,departure.expedition);
  function battleSetup({quest,salt,levels}){
    const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(QUEST_TEMPLATES[0]),8,salt,levels).getState();
    const encounterZone=[...plan.encounterCache].find(([,cache])=>cache.encounters.length);
    assert.ok(encounterZone);
    const [zone,{encounters:[enc]}]=encounterZone;
    return {quest,zone,encounter:enc.id,salt,origin:enc.hexPosition,hp:1,levels,rules:{edition:"2014",flanking:false},
      party:[{id:recruit,name:"Altered",class:"Fighter",level:20,currentHp:1,maxHp:1,used:{2:2},spentDice:17,wind:true}]};
  }
  const setup=battleSetup(departure.expedition);
  await request(path,{...setup,requestId:uuid(),salt:"changed-by-client"},409);
  await request(path,{...setup,requestId:uuid(),party:[]},422);
  await request(path,{...setup,requestId:uuid(),levels:[8]},409);
  const payload={...setup,requestId:uuid()};
  const [one,two]=await Promise.all([request(path,payload),request(path,payload)]);
  assert.deepEqual(one,two);
  const b=one.battle;
  assert.equal(b.phase,"player");
  assert.equal(b.frame.party.find(a=>a.id===recruit).currentHp,npc.maxHp);
  assert.equal(b.initiative.combatants.find(a=>a.id===recruit).name,npc.name);
  assert.deepEqual(b.partyResources[recruit],{used:{},wind:false});
  assert.notEqual(b.frame.hp,1);
  await request(recruits,{expected:1,ids:[]},409);
  const ally=b.frame.party.find(a=>a.id===recruit);
  ally.currentHp=5;
  b.partyResources[recruit].used={2:1};
  await db.update(questBattles).set({state:b}).where(eq(questBattles.id,b.id));
  const issue={revision:b.revision,commandId:uuid(),command:{kind:"leave"}};
  await request(path+"/"+b.id,issue);
  const dismissed=await request(recruits,{expected:1,ids:[]});
  assert.equal(dismissed.clock.roster.revision,2);
  await request(recruits,enroll,409);
  const hired=await request(recruits,{expected:2,ids:[npc.id]});
  assert.equal(hired.clock.roster.revision,3);
  assert.equal(hired.vitals.allies[recruit].hp,5);
  assert.deepEqual(hired.vitals.allies[recruit].used,{2:1});
  const ledger=await request(root+"/recovery");
  assert.deepEqual(ledger.clock.roster,hired.clock.roster);
  assert.deepEqual(ledger.vitals,hired.vitals);
  await request(path,{...setup,requestId:uuid()},409);
  const next=await request(expeditions,{...embark,requestId:uuid(),rosterRevision:3});
  assert.notEqual(next.expedition.salt,departure.expedition.salt);
  await request(expeditions,embark,409);
  const returned=(await request(path,{...battleSetup(next.expedition),requestId:uuid()})).battle;
  assert.equal(returned.frame.party.find(a=>a.id===recruit).currentHp,5);
  assert.deepEqual(returned.partyResources[recruit].used,{2:1});
  await request(path+"/"+returned.id,{revision:returned.revision,commandId:uuid(),command:{kind:"leave"}});
  const camp={requestId:uuid(),long:false,edition:"2014"};
  const [receipt,duplicate]=await Promise.all([request(root+"/rest",camp),request(root+"/rest",camp)]);
  assert.deepEqual(receipt,duplicate);
  const saved=(await request(root+"/recovery")).vitals.allies[recruit];
  assert.deepEqual(saved,receipt.vitals.allies[recruit]);
  assert.equal(saved.arcaneRecoveryUsed,true);
  assert.deepEqual(saved.used,{});
  assert.ok(saved.spent>=2);
  assert.ok(saved.hp*2>=npc.maxHp||saved.spent===npc.level);
  assert.ok(receipt.events.some(e=>e.message?.includes("Arcane Recovery")));
  console.log("Authoritative enrollment and expedition seeds survived retries, stale requests, rest, reload and dismissal.");
}finally{await db.$client.end();}
