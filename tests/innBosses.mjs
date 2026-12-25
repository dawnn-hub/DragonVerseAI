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
function plan(t,level,salt="boss-"+t.id){
  const quest=convertQuestTemplateToQuestBlock(t);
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
  async function api(path,body,status=200){
    const response=await fetch(process.env.TEST_ORIGIN+"/api/"+path,{method:body?"POST":"GET",
      headers:{cookie,"Content-Type":"application/json","X-Forwarded-Proto":"https"},body:JSON.stringify(body)});
    cookie=response.headers.get("set-cookie")?.split(";")[0]??cookie;
    const data=await response.json();
    assert.equal(response.status,status,JSON.stringify(data).slice(0,180));
    return data;
  }
  const t=templates[0],input=plan(t,20),second=plan(t,20,"second-expedition");
  await api("auth/register",{email:crypto.randomUUID()+"@example.org",password:crypto.randomUUID()});
  // High-damage test gear keeps the integration check independent of loot and initiative rolls.
  const hero=await api("characters",{name:"Sera",level:20,class:"fighter",race:"elf",dex:20,str:20,con:20,
    inventory:[{name:"Longsword",type:"weapon",quantity:1,damage:"90d4 slashing",equipped:true}]});
  const base="threshold/"+hero.id;
  await api("characters/"+hero.id+"/quests/accept",{questId:t.id,name:t.name,objectives:t.objectives});
  await api("characters/"+hero.id+"/quests/progress",{questId:t.id,objectiveTarget:"Giant Spider"});
  const before=await api(base);
  assert.equal(before.character.activeQuests[0].objectives.find(o=>o.type==="boss").current,0);
  input.resources={wind:true,winds:2,ki:3,relentless:1,rages:2,lay:5,spentItems:["boots"]};
  let {battle}=await api(base+"/battles",input);
  const rest={requestId:crypto.randomUUID(),long:false,edition:"2014"};
  await api(base+"/rest",rest,409);
  assert.equal(battle.sight.dark.playerRange,60);
  const path=base+"/battles/"+battle.id;
  const resumed=await api(path+"?resume=1");
  assert.equal(resumed.checkpoint,input.checkpoint);
  assert.deepEqual(resumed.battle,battle);
  assert.ok(resumed.events.length);
  await api(path,{commandId:crypto.randomUUID(),revision:99,command:{kind:"leave"}},409);
  assert.deepEqual((await api(path+"?resume=1")).battle,battle);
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

  await api(base+"/battles",{...input,requestId:crypto.randomUUID()},409);
  assert.equal((await api(base)).character.experience,after.character.experience);
  const stale={...second,hp:1,resources:{wind:false,rages:0,lay:0}};
  const next=(await api(base+"/battles",stale)).battle;
  assert.equal(next.frame.hp,battle.frame.hp);
  assert.equal(next.resources.lay,5);
  assert.equal(next.resources.ki,3);
  const forged={commandId:crypto.randomUUID(),revision:next.revision,command:{kind:"feature",id:"primal:wolf"}};
  await api(base+"/battles/"+next.id,forged,422);
  assert.equal((await api(base+"/battles/"+next.id+"?resume=1")).battle.revision,next.revision);
  await api(base+"/battles/"+next.id,{commandId:crypto.randomUUID(),revision:next.revision,command:{kind:"leave"}});
  const [first,retry]=await Promise.all([api(base+"/rest",rest),api(base+"/rest",rest)]);
  assert.deepEqual(first,retry);
  assert.equal(first.clock.elapsedHours,1);
  assert.equal(first.resources.ki,0);
  assert.equal(first.resources.relentless,0);
  assert.equal(first.resources.rages,2);
  assert.deepEqual(first.resources.spentItems,["boots"]);
  await api(base+"/rest",{...rest,edition:"2024"},409);
  const long={...rest,long:true,requestId:crypto.randomUUID()};
  const rested=await api(base+"/rest",long);
  assert.equal(rested.resources.lay,0);
  assert.equal(rested.clock.elapsedHours,9);
  await api(base+"/rest",rest,409);
  assert.equal((await api(base+"/recovery")).clock.elapsedHours,9);
  await api(base+"/rest",{...long,requestId:crypto.randomUUID()},409);
  for(const cls of ["warlock","wizard"]){
    const warlock=cls==="warlock";
    // The level-3 warlock spends a second-level Pact slot and an
    // independent, custom first-level slot. Recover only Pact Magic.
    const known=warlock?["Armor of Agathys"]:["Shield"];
    const slotsMax={1:3,2:warlock?2:1};
    const spellsBefore=warlock?{known,slotsMax,slotsUsed:{1:1,2:1},pactUsed:1}:{known,slotsMax,slotsUsed:{1:1}};
    const caster=await api("characters",{name:"Vera",level:3,class:cls,race:"elf",spells:spellsBefore});
    const route="threshold/"+caster.id;
    await api(route+"/rest",rest);
    const spells=(await api(route)).character.spells;
    assert.deepEqual(spells.known,known);
    assert.deepEqual(spells.slotsUsed,{1:1});
    assert.equal(spells.pactUsed,undefined);
    if(cls==="wizard"){
      const recover={...rest,requestId:crypto.randomUUID(),arcaneRecovery:[1]};
      await api(route+"/rest",{...recover,arcaneRecovery:[1,1]},422);
      assert.equal((await api(route+"/recovery")).clock.elapsedHours,1);
      await api(route+"/rest",recover);
      assert.equal((await api(route)).character.spells.slotsUsed[1],0);
      await api(route+"/rest",{...recover,requestId:crypto.randomUUID()},422);
    }
    await api(route+"/rest",long);
    const recovered=(await api(route)).character.spells;
    assert.deepEqual(recovered.slotsUsed,{});
    assert.deepEqual(recovered.slotsMax,slotsMax);
  }
  const singer=await api("characters",{name:"Lyra",class:"bard",race:"elf",level:10,con:16,cha:18,
    inventory:[{name:"Potion of Healing",quantity:2,type:"potion"}],
    spells:{known:["Cure Wounds"],slotsMax:{"1":4},slotsUsed:{}}});
  const route="threshold/"+singer.id;
  const firstRest=await api(route+"/rest",{...rest,hp:1,spent:2});
  assert.equal(firstRest.vitals.hp,1);
  assert.equal(firstRest.vitals.song,8);
  const die={edition:"2014",requestId:crypto.randomUUID(),action:{kind:"die",rest:rest.requestId,expected:2}};
  const rolled=await api(route+"/care",die);
  assert.equal(rolled.vitals.spent,3);
  assert.equal(rolled.events.filter(e=>e.kind==="roll").length,2);
  assert.deepEqual((await api(route+"/care",die)).vitals,rolled.vitals);
  await api(route+"/care",{...die,requestId:crypto.randomUUID()},422);
  const potion={...die,requestId:crypto.randomUUID(),action:{kind:"drink",name:"Potion of Healing"}};
  await Promise.all([api(route+"/care",potion),api(route+"/care",potion)]);
  assert.equal((await api(route)).character.inventory[0].quantity,1);
  const healing={...die,requestId:crypto.randomUUID(),action:{kind:"cast",spell:"Cure Wounds",tier:1}};
  const healed=await api(route+"/care",healing);
  assert.equal((await api(route)).character.spells.slotsUsed[1],1);
  assert.deepEqual((await api(route+"/recovery")).vitals,healed.vitals);
  const finished=await api(route+"/rest",{...long,hp:0,spent:9});
  assert.equal(finished.vitals.spent,0);
  assert.ok(finished.vitals.hp>healed.vitals.hp);
  console.log("Persisted HP, hit dice, Song of Rest, retry-safe potions and field spell slots passed");
  console.log("Inn carryover, duplicate rest, cooldown, spell retention and recovery passed");
}
