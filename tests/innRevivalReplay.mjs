// Run against an isolated TEST_ORIGIN and its disposable DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {fall} from "../server/actorTurns.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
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
  const {id}=await api("characters",{name:"Althea",level:8,class:"cleric",race:"human",int:18,dex:18,con:20});
  // Force first initiative in this fixture. A random enemy hit could correctly
  // break concentration before withdrawal and obscure a replay bug.
  // The Life domain grants Revivify without manual preparation.
  await db.update(characters).set({spells:{prepared:["Healing Word"],slotsMax:{1:4,2:3,3:3,4:2},slotsUsed:{}},
    subclass:"Life Domain",classFeatures:{feats:["Alert"]},inventory:[{name:"Diamond",value:"100 gp",quantity:2},{name:"Diamond",value:"50 gp",quantity:3}],equipment:{ring1:{name:"Test ring",initiativeBonus:30}}}).where(eq(characters.id,id));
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

  // Seed a confirmed massive-damage death via the server's actual fall
  // handler rather than relying on a random attack or a client timer.
  const first=await begin();
  const ally=first.frame.party.find(a=>hexDistance(first.position,a.position)===1);
  assert.ok(ally);
  const target=ally.id,turn=first.initiative.combatants.find(t=>t.id===target);
  ally.currentHp=turn.currentHp=0;
  turn.isActive=false;
  fall(first,target,turn.maxHp,turn.maxHp,createResolver(()=>assert.fail("Unexpected roll")));
  assert.ok(first.deathSaves[target].dead);
  await db.update(questBattles).set({state:first}).where(eq(questBattles.id,first.id));
  await submit(first,{kind:"leave"});
  const second=await begin();
  assert.ok(second.deathSaves[target].dead);
  assert.ok(second.features.some(o=>o.id==="revive:3:"+target&&!o.reason));
  const cast={kind:"cast",spell:"Revivify",tier:3,target};
  const stock=async()=>{
    const {character}=await api(root);
    assert.deepEqual(character.spells.prepared,["Healing Word"]);
    return [character.spells.slotsUsed,character.inventory.reduce((n,i)=>n+i.quantity*parseInt(i.value),0)];
  };
  await api(root+"/spend-slot",{edition:"2014",spell:"Revivify",tier:3,expectedUsed:0,reaction:false},422);
  await api(path+"/"+second.id,{commandId:uuid(),revision:second.revision,command:{...cast,target:"player"}},422);
  assert.deepEqual(await stock(),[{},350]);
  const raised=await submit(second,cast);
  const survivor=b=>b.frame.party.find(a=>a.id===target);
  assert.equal(survivor(raised).currentHp,1);
  assert.ok(!raised.deathSaves?.[target]&&raised.frame.action);
  assert.ok(raised.initiative.combatants.find(t=>t.id===target).isActive);
  assert.ok(survivor(raised).conditions.some(c=>c.id==="prone"));
  assert.deepEqual(await stock(),[{3:1},50]);
  const resumed=(await api(path+"/"+raised.id+"?resume=1")).battle;
  assert.equal(survivor(resumed).currentHp,1);
  await submit(resumed,{kind:"leave"});
  const next=await begin();
  assert.equal(survivor(next).currentHp,1);
  assert.ok(!next.features.some(o=>o.id.startsWith("revive:")));
  const ledger=(await api(root+"/recovery")).vitals.allies[target];
  assert.ok(!ledger.fallen&&ledger.hp===1);
  assert.deepEqual(await stock(),[{3:1},50]);
  console.log("Revivify survived withdrawal, duplicate commands, reload and re-entry with one slot and 300 gp of diamonds spent.");
}finally{await db.$client.end()}
