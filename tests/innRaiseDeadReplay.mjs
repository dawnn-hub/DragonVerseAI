// Run against an isolated TEST_ORIGIN and its disposable DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {fall} from "../server/actorTurns.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {characters,innRecovery,questBattles} from "../shared/schema.ts";
import {eq} from "drizzle-orm";
import {QUEST_TEMPLATES} from "../shared/innQuests.ts";
import {QuestOrchestrator} from "../client/src/lib/QuestOrchestrator.ts";
import {convertQuestTemplateToQuestBlock} from "../client/src/lib/questAdapter.ts";

import {innParty} from "../shared/innParty.ts";
import {hourMs} from "../shared/expedition.ts";
import {GAME_TIME_SCALE} from "../shared/gameTime.ts";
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
  const {id}=await api("characters",{name:"Althea",level:9,class:"cleric",race:"human",int:18,dex:18,con:20});
  // Force first initiative in this fixture. A random enemy hit could correctly
  // break concentration before withdrawal and obscure a replay bug.
  // The Life domain grants Raise Dead without manual preparation.
  await db.update(characters).set({spells:{prepared:["Healing Word"],slotsMax:{1:4,2:3,3:3,4:3,5:1},slotsUsed:{}},
    subclass:"Life Domain",classFeatures:{feats:["Alert"]},inventory:[{name:"Diamond",value:"500 gp",quantity:2}],equipment:{ring1:{name:"Test ring",initiativeBonus:30}}}).where(eq(characters.id,id));
  const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(QUEST_TEMPLATES[0]),9,"road",[9]).getState();
  const enc=plan.encounters[0],root="threshold/"+id,path=root+"/battles";
  const party=innParty(9).slice(0,3).map(n=>({...n,id:"companion-"+n.id,currentHp:n.maxHp}));
  const setup={quest:"spider-den",zone:plan.currentZoneDef.id,encounter:enc.id,salt:"road",origin:enc.hexPosition,
    levels:[9],hp:35,rules:{edition:"2014",flanking:false},party};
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
  const target=first.frame.party[0].id;
  await kill(first,target);
  const guard=first.frame.party[1].id;
  first.frame.party[1].currentHp=0;
  first.initiative.combatants.find(actor=>actor.id===guard).currentHp=0;
  first.deathSaves[guard]={stable:true,dead:false,failures:0,successes:0};
  await db.update(questBattles).set({state:first}).where(eq(questBattles.id,first.id));
  const request={requestId:uuid(),edition:"2014",action:{kind:"cast",spell:"Raise Dead",tier:5,target}};
  await api(root+"/care",request,409);
  await api(path+"/"+first.id,{revision:first.revision,commandId:uuid(),
    command:{kind:"cast",spell:"Raise Dead",tier:5,target}},422);
  await submit(first,{kind:"leave"});
  const settled=await api(root+"/recovery");
  const timer=settled.vitals.allies[guard];
  assert.equal(timer.hp,0);
  assert.ok(timer.wakeHours>=1&&timer.wakeHours<=4);
  const now=Date.now()*GAME_TIME_SCALE;
  assert.ok(timer.wakeAt<=now+timer.wakeHours*hourMs);
  assert.ok(timer.wakeAt>=now+(timer.wakeHours-1)*hourMs);
  // Put the deadline between the one-hour rest and the one-hour field
  // cast irrespective of the successful withdrawal's own d4 roll.
  timer.wakeAt=now+1.5*hourMs;
  const ready=first.frame.party[2].id;
  settled.vitals.allies[ready]={hp:0,spent:0,used:{},wind:false,
    fallen:{stable:true,dead:false,failures:0,successes:0},wakeHours:1,wakeAt:now-1};
  await db.update(innRecovery).set({vitals:settled.vitals}).where(eq(innRecovery.characterId,id));
  assert.equal((await api(root+"/recovery?edition=2024")).vitals.allies[ready].hp,0);
  assert.equal((await api(root+"/recovery")).vitals.allies[ready].hp,1);
  const short={requestId:uuid(),edition:"2014",long:false};
  const rested=await api(root+"/rest",short);
  assert.equal(rested.clock.elapsedHours,1);
  assert.ok(rested.vitals.allies[target].fallen.dead);
  assert.equal(rested.vitals.allies[target].revival,undefined);
  assert.ok(rested.vitals.allies[target].corpse);
  assert.equal(rested.vitals.allies[guard].hp,0);
  assert.equal(rested.vitals.allies[guard].wakeAt,timer.wakeAt);
  assert.equal(rested.vitals.allies[ready].spent,1);
  await api(root+"/care",{...request,requestId:uuid(),action:{...request.action,tier:4}},422);
  const [a,b]=await Promise.all([api(root+"/care",request),api(root+"/care",request)]);
  assert.deepEqual(a,b);
  assert.equal(a.clock.elapsedHours,2);
  assert.equal(a.vitals.allies[target].hp,1);
  assert.equal(a.vitals.allies[target].corpse,undefined);
  assert.equal(a.vitals.allies[target].revivalPenalty,4);
  assert.deepEqual(a.vitals.allies[guard],{hp:1,spent:timer.spent,used:timer.used,wind:timer.wind});
  assert.equal(a.events.filter(event=>event.message?.includes("wakes with 1 HP.")).length,1);
  assert.deepEqual((await api(root+"/recovery")).vitals.allies[guard],a.vitals.allies[guard]);
  const after=await api(root);
  assert.deepEqual(after.character.spells.slotsUsed,{5:1});
  assert.equal(after.character.inventory[0].quantity,1);
  const next=await begin();
  assert.equal(next.frame.party.find(actor=>actor.id===guard).currentHp,1);
  const ally=next.frame.party.find(p=>p.id===target);
  assert.equal(ally.currentHp,1);
  assert.equal(ally.conditions.find(s=>s.id==="raise_dead").revivalPenalty,4);
  assert.ok(!next.deathSaves?.[target]);
  await submit(next,{kind:"leave"});
  await api(root+"/rest",{...short,requestId:uuid()});
  assert.equal((await api(root+"/recovery")).vitals.allies[target].revivalPenalty,4);
  const long={...short,long:true,requestId:uuid()};
  const [one,two]=await Promise.all([api(root+"/rest",long),api(root+"/rest",long)]);
  assert.deepEqual(one,two);
  assert.equal(one.vitals.allies[target].revivalPenalty,3);
  const final=await begin();
  assert.equal(final.frame.party.find(p=>p.id===target).conditions.find(s=>s.id==="raise_dead").revivalPenalty,3);
  console.log("Raise Dead replays one hour, one diamond and one slot, wakes a stable recruit once, and keeps the revival penalty until long rest.");
}finally{await db.$client.end()}
