// Run against a disposable TEST_ORIGIN and its matching DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {characters,questBattles} from "../shared/schema.ts";
import {eq} from "drizzle-orm";
import {sightMap} from "../shared/rulesEngine/cover.ts";

let cookie="";
async function api(path,body){
  const response=await fetch(process.env.TEST_ORIGIN+"/api/"+path,{method:body?"POST":"GET",
    headers:{cookie,Connection:"close","Content-Type":"application/json","X-Forwarded-Proto":"https"},body:JSON.stringify(body)});
  cookie=response.headers.get("set-cookie")?.split(";")[0]??cookie;
  const data=await response.json();
  assert.equal(response.status,200,JSON.stringify(data).slice(0,250));
  return data;
}
const uuid=()=>crypto.randomUUID();
const position=q=>({q,r:0});
const waterDamage=events=>events.filter(event=>event.message==="Water Susceptibility = 1").length;

try{
  await api("auth/register",{email:uuid()+"@example.org",password:uuid()});
  const {id}=await api("characters",{name:"Ash",level:8,class:"fighter",race:"human",str:18,con:16});
  await api("characters/"+id+"/quests/accept",{questId:"spider-den",name:"Spider Den",
    objectives:[{type:"kill",target:"Fire Elemental",count:1}]});
  await db.update(characters).set({inventory:[
    {name:"Longbow",type:"weapon",equipped:true},{name:"Arrows",type:"ammo",quantity:4}
  ],equipment:{},classFeatures:{}}).where(eq(characters.id,id));
  const ground={"0,0":5,"3,0":5,"4,0":5};
  const sight=sightMap(Array.from({length:5},(_,q)=>({...position(q),object:"none",
    isWater:q===1||q===2,isWalkable:!!ground[q+",0"]})),position(0));
  const battleId=uuid();
  await db.insert(questBattles).values({id:battleId,characterId:id,terrain:ground,state:{
    id:battleId,sight,quest:"spider-den",salt:"water-replay",revision:0,phase:"player",round:1,levels:[8],
    rules:{edition:"2014",flanking:false,autoDodge:false},position:position(0),movement:0,maxHp:90,slots:0,partyResources:{},
    monsters:[{id:"e",name:"Fire Elemental",template:"fire_elemental",ac:13,maxHp:50,resistances:[],immunities:["fire"],vulnerabilities:[]}],
    frame:{hp:90,temp:0,action:false,bonus:false,conditions:[],party:[],enemies:[
      {id:"e",position:position(4),currentHp:50,temporaryHp:0,conditions:[]}]},
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player",name:"Ash",initiative:19,isActive:true},
      {id:"e",type:"enemy",name:"Fire Elemental",initiative:8,isActive:true}]}
  }});
  const root="threshold/"+id,endpoint=root+"/battles/"+battleId;
  const resume=async()=>(await api(endpoint+"?resume=1")).battle;
  const submit=async(revision,command)=>{
    const request={revision,commandId:uuid(),command};
    const [first,duplicate]=await Promise.all([api(endpoint,request),api(endpoint,request)]);
    assert.deepEqual(first,duplicate);
    return first;
  };

  const initial=await resume();
  assert.deepEqual(initial.sight.rows,[".~~.."]);
  const ready=await submit(initial.revision,{kind:"ready",range:10});
  const ended=await submit(ready.revision,{kind:"end"});
  const interrupted=await submit(ended.revision,{kind:"advance"});
  assert.equal(waterDamage(interrupted.events),1);
  const persisted=await resume();
  assert.ok(persisted.opportunity?.readied);
  assert.equal(persisted.opportunity.movementSpent,15);
  assert.equal(persisted.frame.enemies[0].currentHp,49);
  assert.deepEqual(persisted.frame.enemies[0].position,position(2));

  const pass=await submit(persisted.revision,{kind:"opportunity",choice:"pass"});
  assert.equal(waterDamage(pass.events),1);
  const result=await resume();
  assert.equal(result.frame.enemies[0].currentHp,48);
  assert.deepEqual(result.frame.enemies[0].position,position(0));
  const arrow=(await api(root)).character.inventory.find(item=>item.name==="Arrows");
  assert.equal(arrow.quantity,4);
  console.log("Water terrain, swimming distance and one cold packet per wet hex survived a persisted readied interrupt and concurrent retries.");
}finally{await db.$client.end();}
