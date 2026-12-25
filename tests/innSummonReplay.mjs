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
  const forest={revision:0,phase:"player",rules:{edition:"2014",flanking:false,autoDodge:false},round:1,
    levels:[5],position:{q:0,r:0},movement:0,maxHp:40,slots:0,partyResources:{},monsters:[
      {id:"e",name:"Goblin",template:"goblin",ac:12,maxHp:40,resistances:[],immunities:[],vulnerabilities:[]}],
    frame:{hp:40,temp:0,action:false,bonus:false,conditions:[],party:[],enemies:[
      {id:"e",position:{q:2,r:0},currentHp:40,temporaryHp:0,conditions:[]}]},
    initiative:{currentIndex:1,combatants:[{id:"e",type:"enemy",name:"Goblin",isActive:true},
      {id:"player",type:"player",name:"Fern",isActive:true}]}};
  const send=(revision,command)=>({commandId:crypto.randomUUID(),revision,command});
  const terrain=Object.fromEntries(Array.from({length:12},(_,q)=>[q+",0",5]));
  for(const [beast,count,hp] of [["brown_bear",2,34],["giant_badger",8,13],["lion",2,26],["panther",8,13]]){
    const owner=await api("characters",{name:"Fern",level:5,class:"druid",race:"human",wis:16});
    await db.update(characters).set({spells:{prepared:["Conjure Animals"],slotsMax:{3:2},slotsUsed:{}},
      inventory:[],equipment:{}}).where(eq(characters.id,owner.id));
    const snapshot={...structuredClone(forest),id:crypto.randomUUID()};
    const root="threshold/"+owner.id,url=root+"/battles/"+snapshot.id;
    await db.insert(questBattles).values({id:snapshot.id,characterId:owner.id,state:snapshot,terrain});
    const order=send(0,{kind:"cast",spell:"Conjure Animals",tier:3,target:"ground",center:{q:3,r:0},beast});
    const [first,again]=await Promise.all([api(url,order),api(url,order)]);
    assert.deepEqual(first,again);
    const saved=(await api(url+"?resume=1")).battle;
    assert.equal(saved.summons.beast,beast);
    assert.equal(saved.summons.ids.length,count);
    assert.deepEqual(saved.frame.party.map(a=>a.currentHp),Array(count).fill(hp));
    assert.deepEqual(saved.initiative,first.battle.initiative);
    await api(url,send(1,{kind:"dropFocus"}));
    const cleared=(await api(url+"?resume=1")).battle;
    assert.equal(cleared.summons,undefined);
    assert.equal(cleared.frame.party.length,0);
    assert.deepEqual((await api(root)).character.spells.slotsUsed,{3:1});
  }
  console.log("Brown Bear, Giant Badger, Lion and Panther packs replayed concurrently and dismissed without a second slot.");
}finally{await db.$client.end()}
