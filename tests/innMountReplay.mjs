// Run against an isolated TEST_ORIGIN and its disposable DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {mountedVenom} from "../server/mounted.ts";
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
  const {id}=await api("characters",{name:"Althea",level:8,class:"paladin",race:"human",int:18,dex:18,con:20});
  // Force first initiative in this fixture. A random enemy hit could correctly
  // obscure an otherwise deterministic recovery ledger check.
  await db.update(characters).set({spells:{prepared:["Cure Wounds"],slotsMax:{1:4,2:3},slotsUsed:{}},
    classFeatures:{feats:["Alert"]},inventory:[{id:"horse",name:"Riding Horse",quantity:1}],equipment:{ring1:{name:"Test ring",initiativeBonus:30}}}).where(eq(characters.id,id));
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
  const [hero]=await db.select().from(characters).where(eq(characters.id,id));
  const exit=b=>submit(b,{kind:"leave"});
  const ledger=()=>api(root+"/recovery");
  const ride={kind:"mount",id:"horse"};
  const damage="mount:damage:horse";
  // Seed the server's venom damage step, then use only normal API commands.
  // At 13 HP the failed save drops the horse, which wakes in three hours.
  const knockOut=async b=>{
    const roller=createResolver(n=>n===4?3:n===8?7:1);
    mountedVenom(b,hero,roller);
    assert.equal(b.mount.hp,0);
    assert.equal(b.mount.wakeRounds,1800);
    assert.equal(b.mount.stable,true);
    assert.equal(b.mount.riding,false);
    await db.update(questBattles).set({state:b}).where(eq(questBattles.id,b.id));
    await exit(b);
  };
  await knockOut(await submit(await begin(),ride));
  const saved=await ledger();
  assert.equal(saved.resources.features[damage],13);
  assert.ok(saved.vitals.mountRecovery.horse.wakeAt>saved.vitals.mountRecovery.horse.venomUntil);
  const second=await begin();
  assert.equal(second.mount.stable,true);
  assert.ok(second.features.some(x=>x.id==="mount-status"&&x.label.includes("stable")));
  assert.equal(second.mounts.length,0);
  await api(path+"/"+second.id,{revision:second.revision,commandId:uuid(),command:ride},422);
  const lay=(amount,remedies=[])=>({kind:"lay",target:"inn-mount",amount,remedies});
  const healed=await submit(second,lay(7));
  assert.equal(healed.resources.lay,7);
  assert.equal(healed.mount.hp,7);
  assert.ok(healed.mount.venom);
  assert.equal(healed.mount.stable,undefined);
  assert.equal(healed.frame.hp,second.frame.hp);
  await exit(healed);
  assert.equal((await ledger()).vitals.mountRecovery.horse.wakeAt,undefined);
  const third=await begin();
  assert.equal(third.mount.hp,7);
  assert.equal(third.mounts.length,0);
  const cured=await submit(third,lay(0,[0]));
  assert.equal(cured.resources.lay,12);
  assert.equal(cured.mount.venom,undefined);
  assert.equal(cured.mounts[0].hp,7);
  await exit(cured);
  assert.equal((await ledger()).vitals.mountRecovery,undefined);
  await knockOut(await submit(await begin(),ride));
  const rest=async long=>{
    const req={requestId:uuid(),long,edition:"2014"};
    const [one,two]=await Promise.all([api(root+"/rest",req),api(root+"/rest",req)]);
    assert.deepEqual(one,two);
    return one;
  };
  const short=await rest(false);
  assert.equal(short.resources.features[damage],13);
  assert.ok(short.vitals.mountRecovery.horse.wakeAt);
  assert.equal(short.vitals.mountRecovery.horse.venomUntil,undefined);
  const overnight=await rest(true);
  assert.equal(overnight.resources.features[damage],12);
  assert.equal(overnight.vitals.mountRecovery,undefined);
  const awake=await submit(await begin(),ride);
  assert.equal(awake.mount.hp,1);
  assert.equal(awake.mount.riding,true);
  console.log("Venom, withdrawal, re-entry, healing, neutralization, duplicate rest and waking at 1 HP passed.");
}finally{await db.$client.end()}
