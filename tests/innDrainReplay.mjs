// Run against an isolated TEST_ORIGIN and its disposable DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {monsterAttack,heroActor} from "../server/actorTurns.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {characters,questBattles} from "../shared/schema.ts";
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
  const {id}=await api("characters",{name:"Althea",level:8,class:"cleric",race:"human",int:18,dex:18,con:20});
  // Force first initiative in this fixture. A random enemy hit could correctly
  // break concentration before withdrawal and obscure a replay bug.
  await db.update(characters).set({spells:{prepared:["Healing Word"],slotsMax:{1:4,2:3,3:3,4:2},slotsUsed:{}},
    subclass:"Life Domain",classFeatures:{feats:["Alert"]},inventory:[],equipment:{ring1:{name:"Test ring",initiativeBonus:30}}}).where(eq(characters.id,id));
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

  // Use an actual generated fight and the server damage pipeline to
  // preload deterministic failed saves before exercising live receipts.
  const first=await begin();
  first.dayClockAtStart=0; // A nighttime fixture avoids Wight Sunlight Sensitivity.
  const [hero]=await db.select().from(characters).where(eq(characters.id,id));
  const full=first.maxHp,ally=first.frame.party[0],target=ally.id,allyFull=party[0].maxHp;
  const foe=first.frame.enemies[0];
  first.monsters.find(m=>m.id===foe.id).template="wight";
  const {MONSTER_REGISTRY}=await import("../shared/innMonsters.ts");
  const weapon=MONSTER_REGISTRY.wight.attacks.find(a=>a.name==="Life Drain");
  function drain(actor){
    foe.position={...actor.position};
    let attack=true;
    const roller=createResolver(n=>{
      if(n!==20)return 2;
      if(attack){attack=false;return 20}
      return 1;
    });
    monsterAttack(first,hero,foe,actor,weapon,roller);
    assert.equal(first.drain[actor.id],6);
  }
  drain(heroActor(first));
  drain(ally);
  await db.update(questBattles).set({state:first}).where(eq(questBattles.id,first.id));
  const exit=async b=>submit(b,{kind:"leave"});
  const ledger=async()=> (await api(root+"/recovery")).vitals;
  const reduced={player:6,[target]:6};
  const tracked=first.drainApplications;
  assert.deepEqual(tracked,{player:[{id:first.id+":0:0",amount:6}],[target]:[{id:first.id+":0:0",amount:6}]});
  await exit(first);
  assert.deepEqual((await ledger()).drain,reduced);
  assert.deepEqual((await ledger()).drainApplications,tracked);
  // The field service replaces vitals on healing. It must not lose the debt.
  const healing={requestId:uuid(),edition:"2014",action:{kind:"cast",spell:"Healing Word",tier:1}};
  const healed=await api(root+"/care",healing);
  assert.deepEqual(healed.vitals.drain,reduced);
  assert.deepEqual(healed.vitals.drainApplications,tracked);
  assert.deepEqual(await api(root+"/care",healing),healed);
  const rest=async long=>{
    const req={requestId:uuid(),long,edition:"2014"};
    const [one,two]=await Promise.all([api(root+"/rest",req),api(root+"/rest",req)]);
    assert.deepEqual(one,two);
    return one.vitals;
  };
  const short=await rest(false);
  assert.deepEqual(short.drain,reduced);
  assert.equal(short.allies[target].hp,allyFull-6);
  setup.party=[];
  const solo=await begin();
  assert.equal(solo.maxHp,full-6);
  assert.equal(solo.frame.hp,healed.vitals.hp);
  await exit(solo);
  assert.deepEqual((await ledger()).drain,reduced);
  assert.deepEqual((await ledger()).drainApplications,tracked);
  setup.party=structuredClone(party);
  setup.party[0].maxHp=allyFull-6;
  setup.party[0].currentHp=allyFull;
  const resumed=await begin();
  assert.equal(resumed.maxHp,full-6);
  assert.equal(resumed.frame.party[0].maxHp,allyFull-6);
  assert.equal(resumed.frame.party[0].currentHp,allyFull-6);
  assert.equal(resumed.initiative.combatants.find(t=>t.id===target).maxHp,allyFull-6);
  assert.deepEqual((await api(path+"/"+resumed.id+"?resume=1")).battle.drain,reduced);
  assert.deepEqual(resumed.drainApplications,tracked);
  await api(root+"/rest",{requestId:uuid(),long:true,edition:"2014"},409);
  assert.deepEqual((await ledger()).drain,reduced);
  await exit(resumed);
  const long=await rest(true);
  assert.equal(long.drain,undefined);
  assert.equal(long.drainApplications,undefined);
  assert.equal(long.hp,full);
  assert.equal(long.allies[target].hp,allyFull);
  // Reject a stale reduced maximum unless backed by a live reduction.
  await api(path,{...setup,requestId:uuid()},422);
  setup.party=party;
  const next=await begin();
  assert.equal(next.maxHp,full);
  assert.equal(next.frame.party[0].maxHp,allyFull);
  assert.equal(next.drain,undefined);
  console.log("Life Drain survived care, short rest, dismissal, rehire and reload. Long rest restored both caps once.");
}finally{await db.$client.end()}
