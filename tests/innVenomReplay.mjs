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
  const [hero]=await db.select().from(characters).where(eq(characters.id,id));
  const ally=first.frame.party[1],foe=first.frame.enemies[0];
  first.monsters.find(m=>m.id===foe.id).template="spider";
  const {MONSTER_REGISTRY}=await import("../shared/innMonsters.ts");
  const weapon=MONSTER_REGISTRY.spider.attacks.find(a=>a.name==="Bite");
  first.frame.hp=ally.currentHp=8;
  for(const actor of [heroActor(first),ally]){
    foe.position={...actor.position};
    let attacking=true;
    const roller=createResolver(n=>{
      if(n!==20)return 2;
      if(attacking){attacking=false;return 20}
      return 1;
    });
    monsterAttack(first,hero,foe,actor,weapon,roller);
    assert.equal(first.deathSaves?.[actor.id]?.stable,true,JSON.stringify(roller.events));
  }
  await db.update(questBattles).set({state:first}).where(eq(questBattles.id,first.id));
  const exit=async b=>submit(b,{kind:"leave"});
  const ledger=async()=> (await api(root+"/recovery")).vitals;
  await exit(first);
  const until=(await ledger()).venom;
  assert.deepEqual(Object.keys(until).sort(),[ally.id,"player"].sort());
  const care=action=>api(root+"/care",{requestId:uuid(),edition:"2014",action});
  const rescued=await care({kind:"rescue"});
  assert.equal(rescued.vitals.hp,1);
  assert.deepEqual(rescued.vitals.venom,until);
  const spell={kind:"cast",spell:"Healing Word",tier:1};
  await api(root+"/care",{requestId:uuid(),edition:"2014",action:spell},422);
  assert.deepEqual((await api(root)).character.spells.slotsUsed,{});
  setup.party=[];
  const solo=await begin();
  const marked=actor=>actor.conditions.filter(c=>c.source==="inn-spider-venom").map(c=>c.id).sort();
  assert.deepEqual(marked(solo.frame),["paralyzed","poisoned"]);
  await api(path+"/"+solo.id,{revision:solo.revision,commandId:uuid(),command:{kind:"ability",name:"Dodge"}},422);
  await exit(solo);
  assert.equal((await ledger()).venom[ally.id],until[ally.id]);
  setup.party=party;
  const again=await begin();
  assert.deepEqual(marked(again.frame.party[1]),["paralyzed","poisoned"]);
  await exit(again);
  const rest={requestId:uuid(),long:false,edition:"2014"};
  const [one,two]=await Promise.all([api(root+"/rest",rest),api(root+"/rest",rest)]);
  assert.deepEqual(one,two);
  assert.equal(one.vitals.venom,undefined);
  assert.equal((await ledger()).venom,undefined);
  assert.ok((await care(spell)).vitals.hp>1);
  const ready=await begin();
  assert.deepEqual(marked(ready.frame),[]);
  assert.deepEqual(marked(ready.frame.party[1]),[]);
  console.log("Bite stabilized both victims. Rescue, blocked cast, solo withdrawal, rehire, short rest and reload passed.");
}finally{await db.$client.end()}
