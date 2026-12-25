// Run against an isolated TEST_ORIGIN and its disposable DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {characters,innRecovery,questBattles} from "../shared/schema.ts";
import {eq} from "drizzle-orm";
import {fieldRestorationOptions} from "../shared/rulesEngine/fieldRestoration.ts";
import {GAME_TIME_SCALE} from "../shared/gameTime.ts";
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
    inventory:[{name:"Diamond dust",value:"100 gp",quantity:2}],
    spells:{prepared:["Greater Restoration"],slotsUsed:{}}}).where(eq(characters.id,id));
  const quest=QUEST_TEMPLATES[0],salt="greater-restoration";
  const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(quest),9,salt,[9]).getState();
  const encounter=plan.encounters[0],root="threshold/"+id,path=root+"/battles";
  await api("characters/"+id+"/quests/accept",{questId:quest.id,name:quest.name,
    objectives:[{type:"kill",target:"Giant Spider",count:8}]});
  const begin=async()=>(await api(path,{quest:quest.id,zone:plan.currentZoneDef.id,encounter:encounter.id,salt,
    origin:encounter.hexPosition,levels:[9],hp:30,rules:{edition:"2014",flanking:false},party:[],requestId:uuid()})).battle;
  const first=await begin();
  assert.equal(first.phase,"player");
  const full=first.maxHp,wasHp=first.frame.hp;
  first.maxHp-=19;
  first.drain={player:19};
  first.drainApplications={player:[{id:"fixture:1",amount:9},{id:"fixture:2",amount:6}]};
  first.initiative.combatants.find(a=>a.id==="player").maxHp=first.maxHp;
  await db.update(questBattles).set({state:first}).where(eq(questBattles.id,first.id));
  const [state]=await db.select().from(innRecovery).where(eq(innRecovery.characterId,id));
  await db.update(innRecovery).set({vitals:{...state.vitals,drain:{player:19}}}).where(eq(innRecovery.characterId,id));
  const leave={revision:first.revision,commandId:uuid(),command:{kind:"leave"}};
  const [withdrawn,retry]=await Promise.all([api(path+"/"+first.id,leave),api(path+"/"+first.id,leave)]);
  assert.deepEqual(withdrawn,retry);
  assert.deepEqual((await api(root+"/recovery")).vitals.drainApplications,first.drainApplications);
  const next=await begin();
  assert.equal(next.maxHp,full-19);
  assert.deepEqual(next.drainApplications,first.drainApplications);
  const endpoint=path+"/"+next.id;
  const save=await api(endpoint+"?resume=1");
  const option=save.battle.features.find(f=>f.id==="restore:greater:5:0:player"&&!f.reason);
  assert.ok(option);
  const command={revision:next.revision,commandId:uuid(),command:{kind:"feature",id:option.id}};
  const [one,two]=await Promise.all([api(endpoint,command),api(endpoint,command)]);
  assert.deepEqual(one,two);
  assert.equal(one.battle.maxHp,full-10);
  assert.equal(one.battle.frame.hp,wasHp);
  assert.equal(one.battle.frame.action,true);
  assert.deepEqual((await api(root)).character.spells.slotsUsed,{5:1});
  assert.equal((await api(root)).character.inventory[0].quantity,1);
  const remaining={player:[{id:"fixture:2",amount:6}]};
  const recovery=await api(root+"/recovery");
  assert.deepEqual(recovery.vitals.drain,{player:10});
  assert.deepEqual(recovery.vitals.drainApplications,remaining);
  const resumed=(await api(endpoint+"?resume=1")).battle;
  assert.equal(resumed.maxHp,full-10);
  assert.deepEqual(resumed.drainApplications,remaining);
  await api(endpoint,{...leave,revision:resumed.revision,commandId:uuid()});
  const rest=await api(root+"/rest",{requestId:uuid(),edition:"2014",long:true});
  assert.equal(rest.vitals.hp,full);
  assert.equal(rest.vitals.drain,undefined);
  assert.equal(rest.vitals.drainApplications,undefined);
  const conditionBattle=await begin();
  assert.equal(conditionBattle.phase,"player");
  const charm={id:"charmed",name:"Charm Gaze",source:"inn-boss:Charm Gaze",duration:2};
  const fear={id:"frightened",name:"Fear",source:"fixture:dragon",duration:2};
  conditionBattle.frame.conditions.push(charm,fear);
  await db.update(questBattles).set({state:conditionBattle}).where(eq(questBattles.id,conditionBattle.id));
  const afflictionEndpoint=path+"/"+conditionBattle.id;
  // The seeded afflictions have no saved menu until an ordinary action
  // projects them. Dropping prone refreshes the snapshot at no action cost.
  const afflicted=(await api(afflictionEndpoint,{revision:conditionBattle.revision,commandId:uuid(),
    command:{kind:"feature",id:"drop-prone"}})).battle;
  const reloadedAffliction=(await api(afflictionEndpoint+"?resume=1")).battle;
  const charmOption=reloadedAffliction.features.find(f=>f.id.includes(":affliction:")&&f.label.includes("Charm Gaze")&&!f.reason);
  assert.ok(charmOption);
  const castAffliction={revision:afflicted.revision,commandId:uuid(),command:{kind:"feature",id:charmOption.id}};
  const [cured,repeated]=await Promise.all([api(afflictionEndpoint,castAffliction),api(afflictionEndpoint,castAffliction)]);
  assert.deepEqual(cured,repeated);
  const cureReload=(await api(afflictionEndpoint+"?resume=1")).battle;
  assert.ok(!cureReload.frame.conditions.some(c=>c.id==="charmed"));
  assert.deepEqual(cureReload.frame.conditions.find(c=>c.id==="frightened"),fear);
  assert.deepEqual((await api(root)).character.spells.slotsUsed,{5:1});
  assert.equal((await api(root)).character.inventory[0].quantity,0);
  const healer=await api("characters",{name:"Ena",level:9,class:"cleric",race:"human",con:16,wis:18});
  const spells={prepared:["Greater Restoration","Lesser Restoration"],slotsUsed:{}};
  await db.update(characters).set({spells,inventory:[{name:"Diamond dust",value:"100 gp",quantity:1}]})
    .where(eq(characters.id,healer.id));
  const field="threshold/"+healer.id,thrain="companion-thrain-ironforge";
  const enrolled=await api(field+"/recruits",{expected:0,ids:["thrain-ironforge"]});
  const vitals={...enrolled.vitals,venom:{[thrain]:Date.now()*GAME_TIME_SCALE+3600000},
    drain:{[thrain]:8},drainApplications:{[thrain]:[{id:"field:1",amount:5}]}};
  await db.update(innRecovery).set({vitals}).where(eq(innRecovery.characterId,healer.id));
  const menu=fieldRestorationOptions((await api(field)).character,vitals,enrolled.clock,Date.now()*GAME_TIME_SCALE);
  for(const spell of ["Lesser Restoration","Greater Restoration"]){
    const action=menu.find(o=>o.action.spell===spell).action;
    const payload={requestId:uuid(),edition:"2014",action};
    const [first,again]=await Promise.all([api(field+"/care",payload),api(field+"/care",payload)]);
    assert.deepEqual(first,again);
    const refreshed=(await api(field+"/recovery")).vitals;
    assert.deepEqual(refreshed.allies,vitals.allies);
    assert.equal(refreshed.venom,undefined);
    assert.deepEqual(refreshed.drain,{[thrain]:spell==="Lesser Restoration"?8:3});
  }
  const result=(await api(field)).character;
  assert.deepEqual(result.spells.slotsUsed,{2:1,5:1});
  assert.equal(result.inventory[0].quantity,0);
  console.log("Concurrent field cures persist the selected Life Drain and venom removals, paying one slot each.");
  console.log("Greater Restoration replays one tracked Life Drain across encounters and removes one selected charm. Both persist one payment, the original HP, and unrelated effects.");
}finally{await db.$client.end()}
