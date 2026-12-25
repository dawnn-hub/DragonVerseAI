// Run against a disposable app with its schema applied. Creates two test accounts.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
const origin=process.env.TEST_ORIGIN;
assert.ok(origin,"Set TEST_ORIGIN to the disposable test server");
async function client(){
  let cookie="";
  async function post(path,body,status=200){
    const response=await fetch(origin+"/api/"+path,{method:"POST",
      headers:{"Content-Type":"application/json",cookie,"X-Forwarded-Proto":"https"},
      body:JSON.stringify(body)});
    const data=await response.json();
    assert.equal(response.status,status,path+" "+JSON.stringify(data).slice(0,180));
    cookie=response.headers.get("set-cookie")?.split(";")[0]??cookie;
    return data;
  }
  await post("auth/register",{email:randomUUID()+"@example.org",password:randomUUID()});
  return post;
}
const owner=await client(),friend=await client();
const hero=await owner("characters",{name:"Lark",race:"human",class:"fighter",level:5,dex:18,con:16,
  inventory:[{name:"Longbow",type:"weapon",quantity:1,damage:"1d8 piercing",magicBonus:1,equipped:true}]});
const base="threshold/"+hero.id;
const strike=base+"/strike",invite=base+"/roll-invite";
const request={battle:randomUUID(),round:1,slot:0,edition:"2014",flanking:true,playerConditions:[],
  playerIsRaging:false,playerCombatPosition:{q:0,r:0},allies:[],hostiles:[{q:3,r:0}],
  enemy:{id:"foe",name:"Sentinel",ac:12,currentHp:80,conditions:[],position:{q:3,r:0}}};
await owner(strike,{...request,round:1,slot:1},409);
await friend(strike,request,404);
await friend(invite,{action:"start"},404);
await owner(strike,{...request,attackBonus:100},400);
await owner(strike,{...request,enemy:{...request.enemy,position:{q:140,r:0}}},422);
await owner(strike,{...request,battle:randomUUID()});
const {code}=await owner(invite,{action:"start"});
assert.deepEqual(await friend("watch-strikes",{code}),[]);
const results=await Promise.all(Array.from({length:8},()=>owner(strike,request)));
const first=results[0];
for(const result of results) assert.deepEqual(result,first);
assert.equal(first.events[0].bonus,8);
assert.equal(first.remaining,1);
assert.equal(first.hp,80-(first.events.find(e=>e.kind==="roll"&&e.sides===8)?.total??0));
await owner(strike,{...request,enemy:{...request.enemy,id:"other"}},409);
const second={...request,slot:1,enemy:{...request.enemy,currentHp:first.hp}};
await owner(strike,{...second,enemy:{...second.enemy,currentHp:first.hp+1}},409);
const last=await owner(strike,second);
assert.equal(last.spent,true);
await owner(strike,{...request,slot:2},409);
const feed=await friend("watch-strikes",{code});
assert.equal(feed.length,2);
for(const [index,r] of [last,first].entries()){
  assert.deepEqual(feed[index],{hp:r.hp,events:r.events,round:1,slot:r.slot});
}
await owner(invite,{action:"stop"});
await friend("watch-strikes",{code},404);
console.log("Passed concurrent retries, conflicting targets, equipment, range, extra attacks, permissions, shared rolls and revocation",feed.map(e=>e.hp));
