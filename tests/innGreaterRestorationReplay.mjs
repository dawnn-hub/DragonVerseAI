// Run against an isolated TEST_ORIGIN and its disposable DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {restorationOptions} from "../server/innRestoration.ts";
import {characters,innRecovery,questBattles} from "../shared/schema.ts";
import {eq} from "drizzle-orm";
import {QUEST_TEMPLATES} from "../shared/innQuests.ts";
import {QuestOrchestrator} from "../client/src/lib/QuestOrchestrator.ts";
import {convertQuestTemplateToQuestBlock} from "../client/src/lib/questAdapter.ts";

const uuid=()=>crypto.randomUUID();
let cookie="";
async function api(path,body){
  const response=await fetch(process.env.TEST_ORIGIN+"/api/"+path,{method:body?"POST":"GET",
    headers:{cookie,Connection:"close","Content-Type":"application/json","X-Forwarded-Proto":"https"},
    body:JSON.stringify(body)});
  cookie=response.headers.get("set-cookie")?.split(";")[0]??cookie;
  const data=await response.json();
  assert.equal(response.status,200,JSON.stringify(data).slice(0,300));
  return data;
}

try{
  await api("auth/register",{email:uuid()+"@example.org",password:uuid()});
  const {id}=await api("characters",{name:"Dena",level:9,class:"cleric",race:"human",con:16,wis:18});
  await db.update(characters).set({classFeatures:{feats:["Alert"]},
    equipment:{ring1:{name:"Initiative fixture",initiativeBonus:30}},
    inventory:[{name:"Diamond dust",value:"100 gp",quantity:1}],
    spells:{prepared:["Greater Restoration"],slotsUsed:{}}}).where(eq(characters.id,id));
  const quest=QUEST_TEMPLATES[0],salt="greater-restoration";
  const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(quest),9,salt,[9]).getState();
  const encounter=plan.encounters[0],root="threshold/"+id,path=root+"/battles";
  await api("characters/"+id+"/quests/accept",{questId:quest.id,name:quest.name,
    objectives:[{type:"kill",target:"Giant Spider",count:8}]});
  const first=(await api(path,{quest:quest.id,zone:plan.currentZoneDef.id,encounter:encounter.id,salt,
    origin:encounter.hexPosition,levels:[9],hp:30,rules:{edition:"2014",flanking:false},party:[],requestId:uuid()})).battle;
  assert.equal(first.phase,"player");
  const full=first.maxHp,wasHp=first.frame.hp;
  first.maxHp-=9;
  first.drain={player:9};
  first.drainApplications={player:[{id:"fixture:1",amount:9}]};
  first.initiative.combatants.find(a=>a.id==="player").maxHp=first.maxHp;
  const [caster]=await db.select().from(characters).where(eq(characters.id,id));
  first.features=[...first.features??[],...restorationOptions(caster,first)];
  await db.update(questBattles).set({state:first}).where(eq(questBattles.id,first.id));
  const [state]=await db.select().from(innRecovery).where(eq(innRecovery.characterId,id));
  await db.update(innRecovery).set({vitals:{...state.vitals,drain:{player:9}}}).where(eq(innRecovery.characterId,id));
  const endpoint=path+"/"+first.id;
  const save=await api(endpoint+"?resume=1");
  const option=save.battle.features.find(f=>f.id==="restore:greater:5:0:player"&&!f.reason);
  assert.ok(option);
  const command={revision:first.revision,commandId:uuid(),command:{kind:"feature",id:option.id}};
  const [one,two]=await Promise.all([api(endpoint,command),api(endpoint,command)]);
  assert.deepEqual(one,two);
  assert.equal(one.battle.maxHp,full);
  assert.equal(one.battle.frame.hp,wasHp);
  assert.equal(one.battle.frame.action,true);
  assert.deepEqual((await api(root)).character.spells.slotsUsed,{5:1});
  assert.equal((await api(root)).character.inventory[0].quantity,0);
  assert.equal((await api(root+"/recovery")).vitals.drain,undefined);
  assert.equal((await api(endpoint+"?resume=1")).battle.maxHp,full);
  console.log("Greater Restoration replays one slot, one diamond-dust payment, and a persisted maximum-HP recovery.");
}finally{await db.$client.end()}
