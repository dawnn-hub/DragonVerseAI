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
}finally{await db.$client.end()}
