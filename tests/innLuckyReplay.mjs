// Run against an isolated TEST_ORIGIN and its disposable DATABASE_URL.
import assert from "node:assert/strict";
import {eq} from "drizzle-orm";
import {db} from "../server/storage.ts";
import {characters,innRecovery,questBattles} from "../shared/schema.ts";
import {QUEST_TEMPLATES} from "../shared/innQuests.ts";
import {QuestOrchestrator} from "../client/src/lib/QuestOrchestrator.ts";
import {convertQuestTemplateToQuestBlock} from "../client/src/lib/questAdapter.ts";

const uuid=()=>crypto.randomUUID();
let cookie="";
async function api(path,body){
  const res=await fetch(process.env.TEST_ORIGIN+"/api/"+path,{method:body?"POST":"GET",
    headers:{cookie,Connection:"close","Content-Type":"application/json","X-Forwarded-Proto":"https"},
    body:JSON.stringify(body)});
  cookie=res.headers.get("set-cookie")?.split(";")[0]??cookie;
  const data=await res.json();
  assert.equal(res.status,200,JSON.stringify(data).slice(0,300));
  return data;
}

function checkDie(roll){
  assert.ok(roll, "The live command must roll its own d20");
  assert.deepEqual(roll.faces,[roll.kept]);
  assert.ok(roll.kept>=1&&roll.kept<=20);
  if(roll.reroll){
    assert.deepEqual(roll.reroll,{source:"Halfling Lucky",index:0,from:1,to:roll.kept});
  }else assert.notEqual(roll.kept,1,"Only a replacement 1 can remain on a halfling's single die");
}

try{
  await api("auth/register",{email:uuid()+"@example.org",password:uuid()});
  const {id}=await api("characters",{name:"Althea",level:8,class:"fighter",race:"human",con:10});
  await db.update(characters).set({classFeatures:{feats:["Alert"]},
    equipment:{ring1:{name:"Initiative fixture",initiativeBonus:30}}}).where(eq(characters.id,id));
  const quest=QUEST_TEMPLATES[0],salt="halfling-lucky";
  const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(quest),8,salt,[8]).getState();
  const encounter=plan.encounters[0],path="threshold/"+id+"/battles";
  await api("characters/"+id+"/quests/accept",{questId:quest.id,name:quest.name,
    objectives:[{type:"kill",target:"Giant Spider",count:8}]});
  const {battle:start}=await api(path,{quest:quest.id,zone:plan.currentZoneDef.id,encounter:encounter.id,salt,
    origin:encounter.hexPosition,levels:[8],hp:25,rules:{edition:"2014",flanking:false},party:[],requestId:uuid()});
  assert.equal(start.phase,"player");
  const endpoint=path+"/"+start.id;
  const [foe]=start.frame.enemies;
  start.frame.enemies=[{...foe,position:{q:1,r:0},conditions:[{id:"stunned",name:"Stunned",source:"fixture",duration:-1}]}];
  start.monsters=start.monsters.filter(m=>m.id===foe.id);
  start.initiative.combatants=start.initiative.combatants.filter(a=>["player",foe.id].includes(a.id));
  start.initiative.currentIndex=1;
  start.position={q:0,r:0};
  start.sight={q:0,r:0,rows:[".."]};
  // Both saves use the character sheet edited after the encounter opens.
  await db.update(characters).set({race:"Lightfoot Halfling"}).where(eq(characters.id,id));
  const seed=battle=>db.update(questBattles).set({state:battle,terrain:{"0,0":5,"1,0":5}}).where(eq(questBattles.id,battle.id));
  const resolve=async(battle,command,kind)=>{
    await seed(battle);
    const request={revision:battle.revision,commandId:uuid(),command};
    const [first,duplicate]=await Promise.all([api(endpoint,request),api(endpoint,request)]);
    assert.deepEqual(first,duplicate);
    const {history}=await api(endpoint+"?after="+battle.revision);
    assert.equal(history.length,1);
    assert.deepEqual(history[0].result.events,first.events);
    const {events,battle:loaded}=await api(endpoint+"?resume=1");
    const [roll,...extra]=first.events.filter(e=>e.kind==="roll"&&e.sides===20);
    assert.equal(extra.length,0);
    checkDie(roll);
    assert.ok(roll.name.includes(kind),roll.name);
    assert.deepEqual(events.find(e=>e.kind==="roll"&&e.name===roll.name),roll);
    assert.equal(loaded.revision,battle.revision+1);
    return {roll,loaded};
  };

  const awaiting=structuredClone(start);
  awaiting.phase="reaction";
  awaiting.pending={attacker:"Goblin",attack:"Strike",dice:"10",damageType:"piercing",
    ac:10,total:17,shield:null,dodge:false,critical:false};
  awaiting.frame.focus={spellName:"hex",spellLevel:1,roundsCast:0};
  awaiting.frame.enemies[0].conditions.push({id:"hex",name:"Hex",source:id,spellLevel:1,duration:5});
  const concentration=await resolve(awaiting,{kind:"react",choice:"pass"},"concentration");
  assert.equal(concentration.loaded.frame.hp,awaiting.frame.hp-10);
  assert.equal(!!concentration.loaded.frame.focus,concentration.roll.total>=10);

  const dying=structuredClone(start);
  dying.revision=concentration.loaded.revision;
  dying.phase="others";
  dying.frame.hp=0;
  const death=await resolve(dying,{kind:"advance"},"Death save");
  const {kept,total}=death.roll;
  assert.equal(death.loaded.frame.hp,kept===20?1:0);
  if(kept===20)assert.equal(death.loaded.deathSaves?.player,undefined);
  else{
    assert.equal(death.loaded.deathSaves.player.successes,kept>1&&total>=10?1:0);
    assert.equal(death.loaded.deathSaves.player.failures,kept===1?2:total>=10?0:1);
  }
  const [ledger]=await db.select().from(innRecovery).where(eq(innRecovery.characterId,id));
  assert.equal(ledger.vitals.hp,death.loaded.frame.hp);
  console.log("Concentration and death saves replayed from the current sheet, with one stored roll each and persisted HP. "+
    (concentration.roll.reroll||death.roll.reroll?"The server rolled and recorded a Lucky replacement.":"Forced natural 1 outcomes are covered by the focused tests."));
}finally{await db.$client.end()}
