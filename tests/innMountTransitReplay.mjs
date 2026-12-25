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
  const {id}=await api("characters",{name:"Althea",level:8,class:"rogue",race:"human",int:18,dex:18,con:20});
  // Force first initiative in this fixture. A random enemy hit could correctly
  // obscure an otherwise deterministic reaction policy check.
  await db.update(characters).set({classFeatures:{feats:["Alert"]},subclass:"Thief",
    inventory:[{id:"horse",name:"Riding Horse",quantity:1},{name:"Antitoxin Vial",quantity:2}],
    equipment:{ring1:{name:"Test ring",initiativeBonus:30}}}).where(eq(characters.id,id));
  const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(QUEST_TEMPLATES[0]),8,"road",[8]).getState();
  const enc=plan.encounters[0],root="threshold/"+id,path=root+"/battles";
  const party=[];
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
  const foe=first.frame.enemies[0];
  first.position={q:0,r:0};
  foe.position={q:-1,r:0};
  foe.conditions=[{id:"stunned",name:"Stunned",duration:-1,source:"test"}];
  first.frame.party=[];
  first.frame.enemies=[foe];
  first.monsters=[{id:foe.id,name:"Goblin",template:"goblin",ac:12,maxHp:foe.currentHp,
    resistances:[],immunities:[],vulnerabilities:[]}];
  first.initiative.combatants=first.initiative.combatants.filter(a=>a.id==="player"||a.id===foe.id);
  first.initiative.currentIndex=first.initiative.combatants.findIndex(a=>a.id==="player");
  const road={"0,0":5,"-1,0":5,"-2,0":5};
  await db.update(questBattles).set({state:first,terrain:road}).where(eq(questBattles.id,first.id));
  const endpoint=path+"/"+first.id;
  const resume=async()=>(await api(endpoint+"?resume=1")).battle;

  assert.deepEqual((await resume()).moveOptions,{});
  const riding=await submit(first,{kind:"mount",id:"horse"});
  assert.deepEqual(riding.moveOptions,{"-2,0":15});
  const moved=await submit(await resume(),{kind:"move",to:{q:-2,r:0}});
  assert.deepEqual(moved.position,{q:-2,r:0});
  assert.deepEqual(moved.mount.position,moved.position);
  assert.equal(moved.mount.movement,15);
  assert.equal(moved.mount.personal,15);
  assert.ok(moved.features.some(option=>option.id==="drink-antitoxin:fast"&&!option.reason));
  const protectedBattle=await submit(moved,{kind:"feature",id:"drink-antitoxin:fast"});
  assert.ok(protectedBattle.frame.bonus&&!protectedBattle.frame.action);
  assert.ok((await resume()).frame.conditions.some(c=>c.id==="antitoxin"&&c.duration===600));
  assert.equal((await api(root)).character.inventory.find(item=>item.name==="Antitoxin Vial").quantity,1);

  await submit(protectedBattle,{kind:"leave"});
  const ledger=await api(root+"/recovery");
  assert.ok(ledger.vitals.ongoing.some(effect=>effect.id==="antitoxin"));
  const reentered=await begin();
  assert.ok(reentered.frame.conditions.some(c=>c.id==="antitoxin"&&c.duration<=600));
  await submit(reentered,{kind:"leave"});
  const resting=await api(root+"/rest",{requestId:uuid(),edition:"2014",long:true});
  assert.ok(!resting.vitals.ongoing?.some(effect=>effect.id==="antitoxin"));
  const dose={requestId:uuid(),edition:"2014",action:{kind:"drink",name:"Antitoxin Vial"}};
  const [field,again]=await Promise.all([api(root+"/care",dose),api(root+"/care",dose)]);
  assert.deepEqual(field,again);
  assert.equal(field.vitals.hp,resting.vitals.hp);
  assert.ok(field.vitals.ongoing.some(effect=>effect.id==="antitoxin"));
  assert.ok(!(await api(root)).character.inventory.some(item=>item.name==="Antitoxin Vial"));
  console.log("Mounted transit, Fast Hands, one field dose and timer replayed through Inn travel and rest.");
}finally{await db.$client.end()}
