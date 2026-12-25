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
import {advanceBattle} from "../server/battleEngine.ts";
try{
  await api("auth/register",{email:crypto.randomUUID()+"@example.org",password:crypto.randomUUID()});
  const {id}=await api("characters",{name:"Ash",level:8,class:"fighter",race:"human",str:18});
  await api("characters/"+id+"/quests/accept",{questId:"spider-den",name:"Spider Den",
    objectives:[{type:"kill",target:"Giant Spider",count:1}]});
  const [hero]=await db.update(characters).set({inventory:[{name:"Longbow",type:"weapon",equipped:true},{name:"Arrows",type:"ammo",quantity:2}],equipment:{},classFeatures:{}})
    .where(eq(characters.id,id)).returning();
  const terrain={"0,0":5,"1,0":5,"2,0":5,"3,0":5};
  const b={id:crypto.randomUUID(),quest:"spider-den",salt:"ember",revision:0,phase:"player",
    rules:{edition:"2014",flanking:false,autoDodge:false},round:1,levels:[8],position:{q:0,r:0},
    movement:0,maxHp:80,slots:0,partyResources:{},monsters:[
      {id:"e",name:"Giant Spider",template:"spider",ac:14,maxHp:26,resistances:[],immunities:[],vulnerabilities:[]}],
    frame:{hp:80,temp:0,action:false,bonus:false,conditions:[],party:[],enemies:[
      {id:"e",position:{q:3,r:0},currentHp:26,temporaryHp:0,conditions:[]}]},
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player",name:"Ash",initiative:19,isActive:true},
      {id:"e",type:"enemy",name:"Giant Spider",initiative:8,isActive:true}]}};
  const act=command=>advanceBattle(b,terrain,hero,command,n=>n===20?17:2);
  act({kind:"end"});
  act({kind:"advance"});
  assert.equal(b.frame.hp,80);
  assert.deepEqual(b.webSpent,["e"]);
  assert.equal(b.webbing.player.hp,5);
  await db.insert(questBattles).values({id:b.id,characterId:id,state:b,terrain});
  const root="threshold/"+id,url=root+"/battles/"+b.id;
  const resume=async()=>(await api(url+"?resume=1")).battle;
  const send=(command,revision=b.revision)=>({revision,commandId:crypto.randomUUID(),command});
  const ready=await resume();
  for(const option of ["escape-spider-web","cut-web:player"])
    assert.ok(ready.features.some(x=>x.id===option&&!x.reason));
  await api(url,send({kind:"move",to:{q:1,r:0}}),422);
  await api(url,send({kind:"feature",id:"cut-web:e"}),422);
  assert.deepEqual(await resume(),ready);
  const attack=send({kind:"feature",id:"cut-web:player"});
  const [one,two]=await Promise.all([api(url,attack),api(url,attack)]);
  assert.deepEqual(one,two);
  const saved=await resume();
  assert.equal(saved.revision,ready.revision+1);
  assert.equal(saved.slots,1);
  assert.equal(saved.frame.hp,80);
  assert.equal(saved.frame.enemies[0].currentHp,26);
  assert.deepEqual(saved.webSpent,["e"]);
  const count=async()=>(await api(root)).character.inventory.find(i=>i.name==="Arrows").quantity;
  assert.equal(await count(),1);
  assert.equal(!!saved.webbing,saved.frame.conditions.some(c=>c.source==="inn-spider-web"));
  await api(url,send({kind:"feature",id:"escape-spider-web"}),409);
  assert.equal(await count(),1);
  console.log("Giant Spider Web persisted, movement blocked, duplicate object attack used one arrow and one attack.");
}finally{await db.$client.end()}
