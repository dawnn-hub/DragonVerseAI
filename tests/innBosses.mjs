// node --import tsx tests/innBosses.mjs. Only use TEST_ORIGIN with a disposable server.
import assert from "node:assert/strict";
import {QUEST_TEMPLATES} from "../shared/innQuests.ts";
import {INN_BOSSES} from "../shared/innBosses.ts";
import {MONSTER_REGISTRY} from "../shared/monsterRegistry.ts";
import {QuestOrchestrator} from "../client/src/lib/QuestOrchestrator.ts";
import {convertQuestTemplateToQuestBlock} from "../client/src/lib/questAdapter.ts";
import {advanceBattle,createBattle} from "../server/battleEngine.ts";
import {hexDistance} from "../shared/combatAI.ts";

const templates=QUEST_TEMPLATES.filter(t=>t.bossId);
assert.equal(templates.length,5);
function plan(t,level){
  const quest=convertQuestTemplateToQuestBlock(t),salt="boss-"+t.id;
  const game=new QuestOrchestrator(quest,level,salt,[level]);
  const zone=quest.zones.at(-1).id;
  const {encounters,bossEncounter}=game.getState().encounterCache.get(zone);
  assert.equal(encounters.length,1);
  const [enc]=encounters;
  assert.equal(enc.enemies[0].monsterId,t.bossId);
  assert.equal(MONSTER_REGISTRY[t.bossId],undefined);
  assert.deepEqual(enc.hexPosition,bossEncounter.arenaCenter);
  game.restoreEncounter(zone,enc.id);
  return {requestId:crypto.randomUUID(),quest:t.id,zone,salt,levels:[level],hp:200,encounter:enc.id,
    origin:enc.hexPosition,checkpoint:game.serialize(),rules:{edition:"2014",flanking:false,autoDodge:false},party:[]};
}
for(const t of templates){
  console.log("Starting",t.id);
  const input=plan(t,1);
  const hero={name:"Sera",id:"one",level:1,class:"fighter",race:"human",str:16,dex:14,con:14,activeQuests:[{questId:t.id}]};
  const {battle,terrain}=createBattle(hero,input,()=>10);
  const boss=INN_BOSSES[t.bossId];
  assert.equal(battle.monsters[0].maxHp,boss.maxHp);
  assert.equal(battle.monsters[0].ac,boss.ac);
  assert.equal(hexDistance(battle.position,battle.frame.enemies[0].position),1);
  assert.throws(()=>createBattle(hero,{...input,zone:t.id+"_zone_0"},()=>10));
  const saved=JSON.parse(JSON.stringify(battle));
  if(saved.phase==="player")advanceBattle(saved,terrain,hero,{kind:"end"},()=>1);
  const attack=advanceBattle(saved,terrain,hero,{kind:"advance"},()=>1);
  assert.ok(attack.events.some(e=>e.kind==="attack"&&e.message.includes(boss.attacks[0].name)));
}
console.log("All five Inn bosses, arena triggers, saved turns and isolation from random encounters passed");
if(process.env.TEST_ORIGIN){
  let cookie="";
  async function api(path,body){
    const response=await fetch(process.env.TEST_ORIGIN+"/api/"+path,{method:body?"POST":"GET",
      headers:{cookie,"Content-Type":"application/json","X-Forwarded-Proto":"https"},body:JSON.stringify(body)});
    cookie=response.headers.get("set-cookie")?.split(";")[0]??cookie;
    const data=await response.json();
    assert.equal(response.status,200,JSON.stringify(data).slice(0,180));
    return data;
  }
  await api("auth/register",{email:crypto.randomUUID()+"@example.org",password:crypto.randomUUID()});
  const t=templates[0],input=plan(t,20);
  // High-damage test gear keeps the integration check independent of loot and initiative rolls.
  const hero=await api("characters",{name:"Sera",level:20,class:"fighter",race:"elf",dex:20,str:20,con:20,
    inventory:[{name:"Longsword",type:"weapon",quantity:1,damage:"90d4 slashing",equipped:true}]});
  const base="threshold/"+hero.id;
  await api("characters/"+hero.id+"/quests/accept",{questId:t.id,name:t.name,objectives:t.objectives});
  await api("characters/"+hero.id+"/quests/progress",{questId:t.id,objectiveTarget:"Giant Spider"});
  const before=await api(base);
  assert.equal(before.character.activeQuests[0].objectives.find(o=>o.type==="boss").current,0);
  let {battle}=await api(base+"/battles",input);
  assert.equal(battle.sight.dark.playerRange,60);
  const path=base+"/battles/"+battle.id;
  for(let i=0;i<50&&battle.phase!=="won";i++){
    const command=battle.phase!=="player"?{kind:"advance"}:battle.frame.action?{kind:"end"}:
      {kind:"strike",target:battle.monsters[0].id};
    const cmd={commandId:crypto.randomUUID(),revision:battle.revision,command};
    const [a,b]=await Promise.all([api(path,cmd),api(path,cmd)]);
    assert.deepEqual(a,b);
    battle=a.battle;
  }
  assert.equal(battle.phase,"won");
  const after=await api(base);
  assert.equal(after.character.experience-before.character.experience,1800);
  assert.equal(after.session.gold-before.session.gold,battle.victory.gold);
  assert.deepEqual(after.session.bossesSlain,[t.bossId]);
  assert.equal(after.character.activeQuests[0].objectives.find(o=>o.type==="boss").current,1);
  assert.equal(after.character.inventory.length,1+battle.victory.items.length+battle.victory.components.length);
  assert.deepEqual((await api(path)).battle.victory,battle.victory);
  console.log("Concurrent winning commands awarded XP, gold, items, boss credit and unlock once");
}
