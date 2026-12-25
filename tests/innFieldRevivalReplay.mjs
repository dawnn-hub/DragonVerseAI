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
  const kill=async (battle,target)=>{
    const ally=battle.frame.party.find(a=>a.id===target);
    const turn=battle.initiative.combatants.find(t=>t.id===target);
    ally.currentHp=turn.currentHp=0;
    turn.isActive=false;
    fall(battle,target,turn.maxHp,turn.maxHp,createResolver(()=>assert.fail("Unexpected roll")));
    assert.ok(battle.deathSaves[target].dead);
    await db.update(questBattles).set({state:battle}).where(eq(questBattles.id,battle.id));
  };
  const first=await begin();
  const target=first.frame.party.find(a=>hexDistance(first.position,a.position)===1).id;
  await kill(first,target);
  const request={requestId:uuid(),edition:"2014",action:{kind:"cast",spell:"Revivify",tier:3,target}};
  // An active battle requires the normal combat action.
  await api(root+"/care",request,409);
  const failed={revision:first.revision,commandId:uuid(),command:{kind:"leave",revive:{target,tier:9}}};
  await api(path+"/"+first.id,failed,422);
  const unspent=await api(root);
  assert.deepEqual(unspent.character.spells.slotsUsed,{});
  assert.equal((await api(root+"/recovery")).active,first.id);
  const before=(await api(path+"/"+first.id+"?resume=1")).battle;
  assert.equal(before.revision,first.revision);
  assert.ok(before.deathSaves[target].dead);
  await submit(first,{kind:"leave"});
  const [a,b]=await Promise.all([api(root+"/care",request),api(root+"/care",request)]);
  assert.deepEqual(a,b);
  assert.equal(a.vitals.allies[target].hp,1);
  assert.equal(a.vitals.allies[target].fallen,undefined);
  assert.equal(a.vitals.allies[target].revival,undefined);
  assert.equal(a.events.filter(e=>e.kind==="effect"&&e.message.includes("returns to life")).length,1);
  assert.deepEqual((await api(root+"/recovery")).vitals,a.vitals);
  await api(root+"/care",{...request,action:{...request.action,target:"player"}},409);
  await api(root+"/care",{...request,requestId:uuid()},422);
  const {character}=await api(root);
  assert.deepEqual(character.spells.slotsUsed,{3:1});
  assert.deepEqual(character.spells.prepared,["Healing Word"]);
  assert.equal(character.inventory.reduce((gp,item)=>gp+item.quantity*parseInt(item.value),0),50);
  const next=await begin();
  assert.equal(next.frame.party.find(p=>p.id===target).currentHp,1);
  assert.ok(!next.deathSaves?.[target]);
  assert.ok(next.initiative.combatants.find(t=>t.id===target).isActive);
  await db.update(characters).set({inventory:[{name:"Diamond",value:"300 gp",quantity:1}]}).where(eq(characters.id,id));
  await kill(next,target);
  const withdrawn=await submit(next,{kind:"leave",revive:{target,tier:3}});
  assert.equal(withdrawn.phase,"left");
  assert.equal(withdrawn.frame.party.find(p=>p.id===target).currentHp,1);
  assert.ok(!withdrawn.deathSaves?.[target]);
  assert.ok(withdrawn.initiative.combatants.find(t=>t.id===target).isActive);
  const after=await api(root);
  assert.deepEqual(after.character.spells.slotsUsed,{3:2});
  assert.equal(after.character.inventory[0]?.quantity??0,0);
  const final=await api(root+"/recovery");
  assert.equal(final.active,null);
  assert.equal(final.vitals.allies[target].hp,1);
  console.log("Withdraw and cast is atomic. A failed cast kept combat active, and a duplicate successful withdrawal spent one slot and one diamond.");
  console.log("Field Revivify replayed one successful cast, spent one slot and 300 gp, and carried 1 HP into the next battle.");
}finally{await db.$client.end()}
