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
    objectives:[{type:"kill",target:"Fire Elemental",count:1}]});
  const [hero]=await db.update(characters).set({inventory:[],equipment:{},classFeatures:{}})
    .where(eq(characters.id,id)).returning();
  const terrain={"0,0":5,"1,0":5};
  const b={id:crypto.randomUUID(),quest:"spider-den",salt:"ember",revision:0,phase:"player",
    rules:{edition:"2014",flanking:false,autoDodge:false},round:1,levels:[8],position:{q:0,r:0},
    movement:0,maxHp:80,slots:0,partyResources:{},monsters:[
      {id:"e",name:"Fire Elemental",template:"fire_elemental",ac:13,maxHp:102,resistances:[],immunities:["fire"],vulnerabilities:[]}],
    frame:{hp:80,temp:0,action:false,bonus:false,conditions:[],party:[],enemies:[
      {id:"e",position:{q:1,r:0},currentHp:1,temporaryHp:0,conditions:[]}]},
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player",name:"Ash",initiative:19,isActive:true},
      {id:"e",type:"enemy",name:"Fire Elemental",initiative:8,isActive:true}]}};
  const act=command=>advanceBattle(b,terrain,hero,command,n=>n===20?17:2);
  act({kind:"end"});
  act({kind:"advance"});
  act({kind:"strike",target:"e"});
  assert.equal(b.frame.enemies[0].currentHp,0);
  assert.deepEqual(b.burning,["player"]);
  assert.equal(b.phase,"player");
  await db.insert(questBattles).values({id:b.id,characterId:id,state:b,terrain});
  const root="threshold/"+id,url=root+"/battles/"+b.id;
  const resume=async()=>(await api(url+"?resume=1")).battle;
  const send=(revision,command)=>({revision,commandId:crypto.randomUUID(),command});
  const twice=async req=>{
    const [one,two]=await Promise.all([api(url,req),api(url,req)]);
    assert.deepEqual(one,two);
    return one;
  };
  const pending=await resume(),douse={kind:"feature",id:"douse:player"};
  await api(url,send(pending.revision,douse),422);
  await api(url,send(pending.revision,{kind:"leave"}),422);
  assert.deepEqual(await resume(),pending);
  const end=await twice(send(pending.revision,{kind:"end"}));
  const advance=await twice(send(end.revision,{kind:"advance"}));
  const fire=advance.events.filter(e=>e.name==="Burning");
  assert.equal(fire.length,1);
  const ready=await resume();
  assert.equal(ready.frame.hp,pending.frame.hp-fire[0].total);
  assert.equal((await api(root)).character.experience,hero.experience);
  assert.ok(ready.features.some(f=>f.id===douse.id&&!f.reason));
  const win=await twice(send(ready.revision,douse));
  assert.equal(win.phase,"won");
  assert.equal(win.battle.burning,undefined);
  assert.equal(win.battle.victory.claimId,b.id);
  assert.ok(win.battle.victory.xp>0);
  const saved=await api(root);
  assert.equal(saved.character.experience,hero.experience+win.battle.victory.xp);
  assert.equal(saved.character.activeQuests.find(q=>q.questId===b.quest).objectives[0].current,1);
  assert.deepEqual(await resume(),win.battle);
  console.log("Touch and final strike survived reload, fire applied once, Douse settled one claim.");
}finally{await db.$client.end()}
