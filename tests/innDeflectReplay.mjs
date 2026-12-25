// Run against a disposable TEST_ORIGIN and its matching DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {advanceBattle} from "../server/battleEngine.ts";
import {characters,questBattles} from "../shared/schema.ts";
import {eq} from "drizzle-orm";

let cookie="";
async function api(path,body,status=200){
  const response=await fetch(process.env.TEST_ORIGIN+"/api/"+path,{method:body?"POST":"GET",
    headers:{cookie,Connection:"close","Content-Type":"application/json","X-Forwarded-Proto":"https"},body:JSON.stringify(body)});
  cookie=response.headers.get("set-cookie")?.split(";")[0]??cookie;
  const data=await response.json();
  assert.equal(response.status,status,JSON.stringify(data).slice(0,220));
  return data;
}

const uuid=()=>crypto.randomUUID();
try{
  await api("auth/register",{email:uuid()+"@example.org",password:uuid()});
  const {id}=await api("characters",{name:"Ash",level:12,class:"monk",race:"human",dex:20,con:16});
  await api("characters/"+id+"/quests/accept",{questId:"spider-den",name:"Spider Den",
    objectives:[{type:"kill",target:"Goblin",count:2}]});
  const [hero]=await db.update(characters).set({inventory:[],equipment:{},classFeatures:{}})
    .where(eq(characters.id,id)).returning();
  const terrain={"0,0":5,"13,0":5,"0,3":5};
  const b={id:uuid(),quest:"spider-den",salt:"return-replay",revision:0,phase:"others",
    rules:{edition:"2014",flanking:false,autoDodge:false},round:1,levels:[12],position:{q:0,r:0},
    movement:0,maxHp:70,slots:0,partyResources:{},monsters:[
      {id:"archer",name:"Archer",template:"goblin",ac:12,maxHp:50,resistances:[],immunities:[],vulnerabilities:[]},
      {id:"scout",name:"Scout",template:"goblin",ac:12,maxHp:50,resistances:[],immunities:[],vulnerabilities:[]}],
    frame:{hp:70,temp:0,action:false,bonus:false,conditions:[],party:[],enemies:[
      {id:"archer",position:{q:13,r:0},currentHp:50,temporaryHp:0,conditions:[]},
      {id:"scout",position:{q:0,r:3},currentHp:50,temporaryHp:0,conditions:[]}]},
    initiative:{currentIndex:1,combatants:[{id:"player",type:"player",name:"Ash",initiative:20,isActive:true},
      {id:"archer",type:"enemy",name:"Archer",initiative:8,isActive:true},{id:"scout",type:"enemy",name:"Scout",initiative:5,isActive:true}]}};
  advanceBattle(b,terrain,hero,{kind:"advance"},n=>Math.min(n,15));
  assert.equal(b.pending?.returnMissile,true);
  await db.insert(questBattles).values({id:b.id,characterId:id,state:b,terrain});
  const url="threshold/"+id+"/battles/"+b.id;
  const resume=async()=>(await api(url+"?resume=1")).battle;
  const saved=await resume();
  assert.deepEqual(saved.pending.returnTargets,[{id:"scout",name:"Scout",feet:15,position:{q:0,r:3}}]);

  const catchCommand={revision:saved.revision,commandId:uuid(),command:{kind:"react",choice:"deflect"}};
  const [caught,catchRetry]=await Promise.all([api(url,catchCommand),api(url,catchCommand)]);
  assert.deepEqual(caught,catchRetry);
  assert.equal(caught.events.filter(event=>event.name?.includes("Deflect Missiles")).length,1);
  assert.equal(caught.events.filter(event=>event.name?.includes("Returned")).length,0);
  assert.equal(caught.battle.frame.hp,70);
  assert.equal(caught.battle.resources?.ki??0,0);
  assert.equal(caught.battle.pending.caughtMissile,true);
  assert.equal(caught.battle.reacted,true);
  assert.deepEqual(await resume(),caught.battle);

  const request=target=>({revision:caught.battle.revision,commandId:uuid(),command:{kind:"react",choice:"return",target}});
  await api(url,request("archer"),422);
  assert.deepEqual(await resume(),caught.battle);
  const choice=request("scout");
  const [first,retry]=await Promise.all([api(url,choice),api(url,choice)]);
  assert.deepEqual(first,retry);
  assert.equal(first.events.filter(event=>event.name?.includes("Deflect Missiles")).length,0);
  assert.equal(first.events.filter(event=>event.name?.includes("Returned Shortbow missile")&&event.sides===20).length,1);
  assert.equal(first.battle.resources.ki,1);
  assert.equal(first.battle.frame.hp,70);
  assert.equal(first.battle.frame.enemies.find(enemy=>enemy.id==="archer").currentHp,50);
  assert.deepEqual(await resume(),first.battle);
  assert.deepEqual(await api(url,catchCommand),caught);
  assert.deepEqual(await resume(),first.battle);
  console.log("A successful catch and alternate return survive separate reloads and concurrent retries, with one damage reduction and one ki debit.");
}finally{await db.$client.end();}
