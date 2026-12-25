// Only run with a disposable server and its matching disposable DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {characters,questBattles} from "../shared/schema.ts";
import {eq} from "drizzle-orm";
import {advanceBattle} from "../server/battleEngine.ts";
import {innParty} from "../shared/innParty.ts";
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
  const pc=await api("characters",{name:"Reya",level:8,class:"cleric",race:"human",wis:16});
  pc.spells={prepared:["Cure Wounds"],slotsMax:{1:4},slotsUsed:{}};
  const id=crypto.randomUUID(),base="threshold/"+pc.id,path=base+"/battles/"+id;
  const terrain={"0,0":5,"0,1":5,"1,0":5,"2,0":5,"3,0":5,"4,0":5,"5,0":5,"6,0":5};
  const state={id,revision:0,phase:"player",rules:{edition:"2014",flanking:false,autoDodge:false},round:2,
    levels:[8],position:{q:0,r:0},movement:0,maxHp:40,slots:0,partyResources:{},monsters:[
      {id:"e",name:"Mage",template:"mage",ac:12,maxHp:40,resistances:[],immunities:[],vulnerabilities:[]}],
    frame:{hp:40,temp:0,action:false,bonus:false,conditions:[],party:[],enemies:[
      {id:"e",position:{q:6,r:0},currentHp:40,temporaryHp:0,conditions:[]}]},
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player",name:"Reya",isActive:true},
      {id:"e",type:"enemy",name:"Mage",isActive:true}]},spentReactions:["e"]};
  for(const [i,role] of ["Fighter","Ranger"].entries()){
    const npc=innParty(8).find(n=>n.class===role),id="companion-"+npc.id;
    state.frame.party.push({id,position:{q:1-i,r:i},conditions:[],temporaryHp:0,currentHp:40-i*10});
    state.partyResources[id]={used:{}};
    state.initiative.combatants.push({id,type:"companion",isActive:true,name:npc.name,maxHp:npc.maxHp});
  }
  for(const cmd of [{kind:"readySpell",spell:"Cure Wounds",tier:1,range:5,trigger:"allySpell"},{kind:"end"},{kind:"advance"}])
    advanceBattle(state,terrain,pc,cmd,n=>n===20?19:1);
  assert.equal(state.opportunity?.recipients?.length,2,JSON.stringify([state.effects,state.ready,state.frame.party,state.phase]));
  await db.update(characters).set({spells:pc.spells}).where(eq(characters.id,pc.id));
  await db.insert(questBattles).values({id,characterId:pc.id,state,terrain});
  const resumed=await api(path+"?resume=1");
  assert.deepEqual(resumed.battle.opportunity.recipients,state.opportunity.recipients);
  const [first,second]=state.opportunity.recipients;
  const strike={commandId:crypto.randomUUID(),revision:state.revision,command:{kind:"opportunity",choice:"strike",recipient:second.id}};
  const [a,b]=await Promise.all([api(path,strike),api(path,strike)]);
  assert.deepEqual(a,b);
  const saved=(await api(path+"?resume=1")).battle;
  assert.equal(saved.revision,state.revision+1);
  assert.equal(saved.frame.party.find(t=>t.id===first.id).currentHp,first.hp);
  assert.ok(saved.frame.party.find(t=>t.id===second.id).currentHp>second.hp);
  assert.equal((await api(base)).character.spells.slotsUsed[1],1);
  console.log("Fireball healing recipients persisted, concurrent retries healed the chosen companion once.");
}finally{await db.$client.end()}
