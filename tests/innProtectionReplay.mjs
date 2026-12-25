// Run against an isolated TEST_ORIGIN and its disposable DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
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
  const {id}=await api("characters",{name:"Althea",level:8,class:"fighter",race:"human",int:18,dex:18,con:20});
  // Force first initiative in this fixture. A random enemy hit could correctly
  // obscure an otherwise deterministic reaction policy check.
  await db.update(characters).set({classFeatures:{feats:["Alert"],fightingStyle:"Protection"},
    inventory:[{id:"shield",name:"Shield",type:"shield",equipped:true,quantity:1}],
    equipment:{ring1:{name:"Test ring",initiativeBonus:30}}}).where(eq(characters.id,id));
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

  const first=await begin();
  assert.equal(first.phase,"player");
  const feature=id=>({kind:"feature",id:"protect:"+id});
  const guarded=await submit(first,feature("any"));
  assert.equal(guarded.protect,"any");
  assert.equal(guarded.revision,first.revision+1);
  assert.ok(!guarded.frame.action&&!guarded.frame.bonus&&!guarded.reacted);
  const resume=async()=>(await api(path+"/"+first.id+"?resume=1")).battle;
  assert.equal((await resume()).protect,"any");
  const ally=first.frame.party[0].id;
  const named=await submit(guarded,feature(ally));
  assert.equal(named.protect,ally);
  assert.ok(named.features.find(x=>x.id==="protect:"+ally)?.reason);
  await api(path+"/"+named.id,{revision:named.revision,commandId:uuid(),command:feature("player")},422);
  assert.equal((await resume()).protect,ally);
  const off=await submit(named,feature("off"));
  assert.equal(off.protect,undefined);
  assert.ok(!off.frame.action&&!off.frame.bonus&&!off.reacted);
  assert.equal((await resume()).protect,undefined);
  // Stage one adjacent enemy and a single line of attack so generated
  // initiative, random spawning and other allies cannot change the target.
  const state=await submit(off,feature(ally));
  const foe=state.frame.enemies[0],guardedAlly=state.frame.party[0];
  state.position={q:0,r:0};
  guardedAlly.position={q:1,r:0};
  foe.position={q:2,r:0};
  state.frame.party=[guardedAlly];
  state.frame.enemies=[foe];
  delete state.sight;
  delete state.boss;
  state.monsters=[{id:foe.id,name:"Zombie",template:"zombie",ac:8,maxHp:foe.currentHp,
    resistances:[],immunities:[],vulnerabilities:[]}];
  const order=state.initiative.combatants;
  state.initiative={currentIndex:0,combatants:["player",foe.id,ally].map(k=>order.find(x=>x.id===k))};
  await db.update(questBattles).set({state,terrain:{"0,0":5,"1,0":5,"2,0":5}}).where(eq(questBattles.id,state.id));
  const ended=await submit(await resume(),{kind:"end"});
  const req={revision:ended.revision,commandId:uuid(),command:{kind:"advance"}};
  const [attack,replay]=await Promise.all([api(path+"/"+first.id,req),api(path+"/"+first.id,req)]);
  assert.deepEqual(attack,replay);
  assert.equal(attack.events.filter(e=>e.kind==="reaction"&&e.message.includes("Protection")).length,1);
  assert.ok(attack.events.some(e=>e.kind==="roll"&&e.name.includes("Protection")&&e.faces.length===2));
  const saved=await resume();
  assert.ok(saved.reacted);
  assert.equal(saved.protect,ally);
  assert.equal(saved.frame.party[0].currentHp,attack.battle.frame.party[0].currentHp);
  console.log("Protection selection, cancellation, invalid self, automatic reaction, concurrent attack and reload passed.");
}finally{await db.$client.end()}
