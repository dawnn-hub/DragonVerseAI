// Run against an isolated TEST_ORIGIN and its disposable DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {characters,questBattles} from "../shared/schema.ts";
import {eq} from "drizzle-orm";
import {QUEST_TEMPLATES} from "../shared/innQuests.ts";
import {QuestOrchestrator} from "../client/src/lib/QuestOrchestrator.ts";
import {convertQuestTemplateToQuestBlock} from "../client/src/lib/questAdapter.ts";

const uuid=()=>crypto.randomUUID();
const at=q=>({q,r:0});
let cookie="";
async function api(path,body,status=200){
  const response=await fetch(process.env.TEST_ORIGIN+"/api/"+path,{method:body?"POST":"GET",
    headers:{cookie,Connection:"close","Content-Type":"application/json","X-Forwarded-Proto":"https"},
    body:JSON.stringify(body)});
  cookie=response.headers.get("set-cookie")?.split(";")[0]??cookie;
  const data=await response.json();
  assert.equal(response.status,status,JSON.stringify(data).slice(0,300));
  return data;
}

try{
  await api("auth/register",{email:uuid()+"@example.org",password:uuid()});
  const {id}=await api("characters",{name:"Tess",level:5,class:"fighter",race:"human",con:20,dex:16});
  await db.update(characters).set({classFeatures:{feats:["Alert"]},
    inventory:[{id:"horse",name:"Riding Horse",quantity:1}],
    equipment:{ring1:{name:"Initiative fixture",initiativeBonus:30}}}).where(eq(characters.id,id));

  const quest=QUEST_TEMPLATES[0],salt="mount-initiative";
  const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(quest),5,salt,[5]).getState();
  const encounter=plan.encounters[0],root="threshold/"+id,path=root+"/battles";
  await api("characters/"+id+"/quests/accept",{questId:quest.id,name:quest.name,
    objectives:[{type:"kill",target:"Giant Spider",count:8}]});
  const {battle}=await api(path,{quest:quest.id,zone:plan.currentZoneDef.id,encounter:encounter.id,salt,
    origin:encounter.hexPosition,levels:[5],hp:30,rules:{edition:"2014",flanking:false},party:[],requestId:uuid()});
  assert.equal(battle.phase,"player");

  // Keep the generated encounter and active transaction, but pin its
  // formation so the animal will have a legal four-hex melee approach.
  const foe=battle.frame.enemies[0],enemyId=foe.id;
  foe.position=at(5);
  foe.currentHp=40;
  battle.frame.enemies=[foe];
  battle.monsters=[{...battle.monsters[0],id:enemyId,name:"Goblin",template:"goblin",ac:10,maxHp:40}];
  battle.sight={q:0,r:0,rows:["......."]};
  const order=battle.initiative;
  order.combatants=order.combatants.filter(a=>[enemyId,"player"].includes(a.id));
  order.combatants.find(a=>a.id===enemyId).initiative=0;
  order.combatants.find(a=>a.id==="player").initiative=50;
  const terrain=Object.fromEntries(Array.from({length:7},(_,q)=>[q+",0",5]));
  await db.update(questBattles).set({state:battle,terrain}).where(eq(questBattles.id,battle.id));

  const endpoint=path+"/"+battle.id,resume=async()=>(await api(endpoint+"?resume=1")).battle;
  const submit=async(b,command)=>{
    const req={revision:b.revision,commandId:uuid(),command};
    const [one,two]=await Promise.all([api(endpoint,req),api(endpoint,req)]);
    assert.deepEqual(one,two);
    return one;
  };
  const deployed=await submit(await resume(),{kind:"mount",id:"horse",independent:true});
  assert.equal(deployed.events.filter(e=>e.name==="Riding Horse · Initiative").length,1);
  assert.equal(deployed.battle.mount.independent,true);
  assert.deepEqual(deployed.battle.initiative.combatants.map(a=>a.id),["player","inn-mount",enemyId]);
  const parked=await resume();
  await api(endpoint,{revision:parked.revision,commandId:uuid(),command:{kind:"move",to:at(1)}},422);
  assert.deepEqual(await resume(),parked);

  const end=(await submit(parked,{kind:"end"})).battle;
  assert.equal(end.initiative.combatants[end.initiative.currentIndex].id,"inn-mount");
  const turn=await submit(await resume(),{kind:"advance"});
  const saved=await resume();
  assert.deepEqual(saved.position,at(4));
  assert.deepEqual(saved.mount.position,at(4));
  assert.equal(saved.mount.movement,20);
  assert.equal(saved.movement,15);
  assert.equal(turn.events.filter(e=>e.kind==="roll"&&e.sides===20&&e.name.includes("Hooves")).length,1);
  assert.equal(saved.frame.enemies[0].currentHp,turn.battle.frame.enemies[0].currentHp);
  assert.equal(saved.initiative.combatants[saved.initiative.currentIndex].id,enemyId);
  console.log("Independent mount initiative and the carrying turn replayed exactly once after reload.");
}finally{
  await db.$client.end();
}
