// Only run with a disposable server and its matching disposable DATABASE_URL.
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
    headers:{cookie,"Content-Type":"application/json","X-Forwarded-Proto":"https"},body:JSON.stringify(body)});
  cookie=res.headers.get("set-cookie")?.split(";")[0]??cookie;
  const data=await res.json();
  assert.equal(res.status,status,JSON.stringify(data).slice(0,220));
  return data;
}
import {advanceBattle} from "../server/battleEngine.ts";
try{
  await api("auth/register",{email:crypto.randomUUID()+"@example.org",password:crypto.randomUUID()});
  const explorer=await api("characters",{name:"Aren",level:1,class:"fighter",race:"elf",subrace:"dark-elf"});
  const template=QUEST_TEMPLATES[0],salt="ambush-check";
  const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(template),1,salt,[1]).getState();
  const generated=[...plan.encounterCache].flatMap(([zone,cache])=>cache.encounters
    .filter(enc=>enc.socket.spawnPattern==="ambush").map(enc=>({zone,enc})))[0];
  assert.ok(generated,"Generated ambush fixture");
  await api("characters/"+explorer.id+"/quests/accept",{questId:template.id,name:"Spider Den",
    objectives:[{type:"kill",target:"Giant Spider",count:8}]});
  const startPath="threshold/"+explorer.id+"/battles";
  const {zone,enc}=generated;
  const setup={quest:template.id,zone,salt,levels:[1],hp:10,encounter:enc.id,origin:enc.hexPosition,
    rules:{edition:"2014",flanking:false,autoDodge:false},party:[],requestId:crypto.randomUUID()};
  const [opening,retry]=await Promise.all([api(startPath,setup),api(startPath,setup)]);
  assert.deepEqual(opening,retry);
  const trace=opening.events;
  const stealth=trace.filter(e=>e.name?.endsWith("Ambush Stealth"));
  assert.equal(stealth.length,opening.battle.frame.enemies.length);
  const mark=trace.findIndex(e=>e.message?.startsWith("Aren · "));
  assert.ok(mark>=stealth.length&&mark<trace.findIndex(e=>e.name?.startsWith("Aren · Initiative")));
  assert.match(trace[mark].message,/\((?:hearing|sight|blindsight)\)|no sensory cue/);
  const reloaded=(await api(startPath+"/"+opening.battle.id+"?resume=1")).battle;
  assert.equal(reloaded.revision,0);
  assert.deepEqual(reloaded.frame.conditions,opening.battle.frame.conditions);
  assert.equal(reloaded.frame.conditions.some(c=>c.id==="surprised"),trace[mark].message.endsWith(" · surprised"));
  console.log("Generated opening senses and Stealth replayed exactly once and the surprise state survived reload.");

  const owner=await api("characters",{name:"Pip",level:8,class:"rogue",race:"human",dex:14});
  const [hero]=await db.update(characters).set({inventory:[],equipment:{},classFeatures:{}})
    .where(eq(characters.id,owner.id)).returning();
  const terrain={"0,0":5,"1,0":5};
  const b={id:crypto.randomUUID(),revision:0,phase:"player",rules:{edition:"2014",flanking:false,autoDodge:false},
    round:1,levels:[8],position:{q:0,r:0},movement:0,maxHp:60,slots:0,partyResources:{},monsters:[
      {id:"e",name:"Bugbear",template:"bugbear",ac:16,maxHp:27,resistances:[],immunities:[],vulnerabilities:[]}],
    frame:{hp:60,temp:0,action:false,bonus:false,conditions:[
      {id:"surprised",name:"Surprised",source:"Ambush",duration:1}],party:[],enemies:[
      {id:"e",position:{q:1,r:0},currentHp:27,temporaryHp:0,conditions:[]}]},
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player",name:"Pip",initiative:19,isActive:true},
      {id:"e",type:"enemy",name:"Bugbear",initiative:8,isActive:true}]}};
  // Guarantee a noncritical hit. Persist an actual engine interruption,
  // then let the HTTP handler roll damage and complete the reaction.
  advanceBattle(b,terrain,hero,{kind:"end"},()=>1);
  advanceBattle(b,terrain,hero,{kind:"advance"},n=>Math.min(n,16));
  assert.ok(b.pending?.dodge);
  await db.insert(questBattles).values({id:b.id,characterId:hero.id,state:b,terrain});
  const url="threshold/"+hero.id+"/battles/"+b.id;
  const resume=async()=>(await api(url+"?resume=1")).battle;
  const pending=await resume();
  assert.deepEqual(pending.ambushed,["player"]);
  assert.ok(!pending.frame.conditions.some(c=>c.id==="surprised"));
  assert.deepEqual(pending.pending.parts.map(p=>p.name),["Morningstar","Surprise Attack"]);
  const cmd={commandId:crypto.randomUUID(),revision:b.revision,command:{kind:"react",choice:"dodge"}};
  const [one,two]=await Promise.all([api(url,cmd),api(url,cmd)]);
  assert.deepEqual(one,two);
  const dice=name=>one.events.filter(e=>e.name===name).flatMap(e=>e.faces);
  const base=dice("Morningstar"),bonus=dice("Surprise Attack");
  assert.equal(base.length,2);
  assert.equal(bonus.length,2);
  const saved=await resume();
  assert.equal(saved.frame.hp,60-Math.floor([...base,...bonus].reduce((total,n)=>total+n,2)/2));
  assert.equal(saved.revision,b.revision+1);
  assert.ok(!saved.pending&&!saved.ambushed);
  await api(url,{...cmd,commandId:crypto.randomUUID()},409);
  assert.deepEqual(await resume(),saved);
  console.log("Bugbear reaction restored and dodged once, duplicate and stale requests preserved HP.");
}finally{await db.$client.end()}
