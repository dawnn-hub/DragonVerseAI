// Only run with a disposable server and its matching disposable DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {characters,questBattles} from "../shared/schema.ts";
import {eq} from "drizzle-orm";
let cookie="";
async function api(path,body,status=200){
  const res=await fetch(process.env.TEST_ORIGIN+"/api/"+path,{method:body?"POST":"GET",
    headers:{cookie,"Content-Type":"application/json","X-Forwarded-Proto":"https"},body:JSON.stringify(body)});
  cookie=res.headers.get("set-cookie")?.split(";")[0]??cookie;
  const data=await res.json();
  assert.equal(res.status,status,JSON.stringify(data).slice(0,220));
  return data;
}
try{
  await api("auth/register",{email:crypto.randomUUID()+"@example.org",password:crypto.randomUUID()});
  const pc=await api("characters",{name:"Reya",level:8,class:"wizard",race:"human",int:18});
  const spells={prepared:["Counterspell","Shield","Cloud of Daggers"],slotsMax:{1:2,2:2,3:2},slotsUsed:{}};
  await db.update(characters).set({spells,inventory:[],equipment:{}}).where(eq(characters.id,pc.id));
  const id=crypto.randomUUID(),base="threshold/"+pc.id,path=base+"/battles/"+id;
  const state={id,revision:0,phase:"others",rules:{edition:"2014",flanking:false,autoDodge:false},round:1,
    levels:[8],position:{q:0,r:0},movement:0,maxHp:40,slots:0,partyResources:{},monsters:[
      {id:"e",name:"Mage",template:"mage",ac:12,maxHp:40,resistances:[],immunities:[],vulnerabilities:[]}],
    frame:{hp:40,temp:0,action:false,bonus:false,conditions:[],party:[],enemies:[
      {id:"e",position:{q:2,r:0},currentHp:40,temporaryHp:0,conditions:[]}]},
    initiative:{currentIndex:0,combatants:[{id:"e",type:"enemy",name:"Mage",isActive:true},
      {id:"player",type:"player",name:"Reya",isActive:true}]}};
  await db.insert(questBattles).values({id,characterId:pc.id,state,terrain:{"0,0":5,"1,0":5,"2,0":5}});
  const send=(revision,command)=>({commandId:crypto.randomUUID(),revision,command});
  await api(path,send(0,{kind:"advance"}));
  const pending=await api(path+"?resume=1");
  assert.deepEqual(pending.battle.counter.tiers,[3]);
  const answer=send(1,{kind:"counter",tier:3});
  const [a,b]=await Promise.all([api(path,answer),api(path,answer)]);
  assert.deepEqual(a,b);
  assert.equal(a.battle.frame.hp,40);
  assert.equal(a.battle.phase,"player");
  await api(path,send(1,{kind:"counter",tier:3}),409);
  const cast=send(2,{kind:"cast",tier:2,spell:"Cloud of Daggers",target:"ground",center:{q:1,r:0}});
  const result=await api(path,cast);
  assert.ok(result.events.some(e=>e.message?.includes("interrupted")));
  assert.equal(result.battle.spellZone,undefined);
  assert.equal(result.battle.frame.action,true);
  assert.deepEqual(await api(path,cast),result);
  assert.deepEqual((await api(base)).character.spells.slotsUsed,{2:1,3:1});
  console.log("Reloaded a Mage interrupt, replayed simultaneous reactions and verified both slot debits once.");
  // Resume an already restrained caster. A replay must preserve both the
  // original Strength roll and the action debit, including on a failed roll.
  const web=result.battle;
  web.frame.action=false;
  web.frame.focus={spellName:"web",spellLevel:2,roundsCast:1};
  web.frame.conditions.push({id:"restrained",source:"inn-zone",duration:-1,name:"web",spellLevel:2});
  web.spellZone={name:"web",center:web.position,dc:14,tier:2,rounds:599,entered:[]};
  await db.update(questBattles).set({state:web}).where(eq(questBattles.id,id));
  const attempt=send(web.revision,{kind:"escapeZone"});
  const [first,retry]=await Promise.all([api(path,attempt),api(path,attempt)]);
  assert.deepEqual(first,retry);
  assert.equal(first.battle.frame.action,true);
  assert.equal(first.battle.revision,web.revision+1);
  assert.ok(first.events.some(e=>e.name?.includes("Strength to escape")||e.message?.includes("restrained by web")||e.message?.includes("escapes web")));
  const resumed=await api(path+"?resume=1");
  assert.deepEqual(resumed.battle.frame.conditions,first.battle.frame.conditions);
  assert.equal(resumed.battle.frame.action,true);
  assert.deepEqual((await api(base)).character.spells.slotsUsed,{2:1,3:1});
  console.log("Concurrent Web escapes preserve the check, action and slot balances on reload.");
  const infernal=await api("characters",{name:"Cinder",level:3,class:"fighter",race:"tiefling",cha:16});
  const ambush={...structuredClone(state),id:crypto.randomUUID(),levels:[3]};
  const duel="threshold/"+infernal.id+"/battles/"+ambush.id;
  await db.insert(questBattles).values({id:ambush.id,characterId:infernal.id,state:ambush,terrain:{"0,0":5,"1,0":5,"2,0":5}});
  const volley=await api(duel,send(0,{kind:"advance"}));
  assert.equal(volley.battle.pending?.innateRebuke,true);
  assert.equal(volley.battle.phase,"reaction");
  const offer=await api(duel+"?resume=1");
  assert.deepEqual(offer.battle.pending,volley.battle.pending);
  const respond=send(1,{kind:"react",choice:"rebuke",tier:2,innate:true});
  const [reply,duplicate]=await Promise.all([api(duel,respond),api(duel,respond)]);
  assert.deepEqual(reply,duplicate);
  assert.equal(reply.battle.frame.hp,volley.battle.frame.hp);
  assert.equal(reply.battle.resources.features.infernalLegacy,1);
  const final=await api(duel+"?resume=1");
  assert.equal(final.battle.resources.features.infernalLegacy,1);
  assert.equal(final.battle.pending,undefined);
  assert.equal(final.battle.phase,"player");
  console.log("Innate Rebuke survives reload and debits once without repeating missile damage.");
  const druid=await api("characters",{name:"Briar",level:5,class:"druid",race:"human",wis:16});
  await db.update(characters).set({spells:{prepared:["Conjure Animals"],slotsMax:{3:2},slotsUsed:{}},
    inventory:[],equipment:{}}).where(eq(characters.id,druid.id));
  const forest={...structuredClone(state),id:crypto.randomUUID(),levels:[5],phase:"player"};
  forest.initiative.currentIndex=1;
  forest.monsters[0].template="goblin";
  forest.monsters[0].name="Goblin";
  const packPath="threshold/"+druid.id+"/battles/"+forest.id;
  const terrain=Object.fromEntries(Array.from({length:12},(_,q)=>[q+",0",5]));
  await db.insert(questBattles).values({id:forest.id,characterId:druid.id,state:forest,terrain});
  const castPack=send(0,{kind:"cast",spell:"Conjure Animals",tier:3,target:"ground",center:{q:3,r:0},beast:"wolf"});
  const wolves=await api(packPath,castPack);
  assert.equal(wolves.battle.summons.ids.length,8);
  assert.deepEqual(await api(packPath,castPack),wolves);
  const focus=send(1,{kind:"summonOrder",order:"focus",target:"e"});
  const commanded=await api(packPath,focus);
  const packReload=await api(packPath+"?resume=1");
  assert.deepEqual(packReload.battle.summons,commanded.battle.summons);
  assert.equal(packReload.battle.summons.target,"e");
  assert.equal(packReload.battle.frame.party.length,8);
  assert.deepEqual((await api("threshold/"+druid.id)).character.spells.slotsUsed,{3:1});
  console.log("Replayed a wolf pack cast and restored the focused order with one slot spent.");
}finally{await db.$client.end()}
