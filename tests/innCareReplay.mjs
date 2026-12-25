// Run on a disposable Inn server. The generated character has no prior ledger.
import assert from "node:assert/strict";
const uuid=()=>crypto.randomUUID();
let cookie="";
async function api(path,body,status=200){
  const res=await fetch(process.env.TEST_ORIGIN+"/api/"+path,{method:body?"POST":"GET",
    headers:{cookie,Connection:"close","Content-Type":"application/json","X-Forwarded-Proto":"https"},body:JSON.stringify(body)});
  cookie=res.headers.get("set-cookie")?.split(";")[0]??cookie;
  const data=await res.json();
  assert.equal(res.status,status,JSON.stringify(data).slice(0,200));
  return data;
}
await api("auth/register",{email:uuid()+"@example.org",password:uuid()});
const {id}=await api("characters",{name:"Bran",level:7,class:"bard",race:"human",cha:16,con:16});
const root="threshold/"+id,rest=root+"/rest",care=root+"/care";
const start={requestId:uuid(),long:false,hp:1,spent:0,edition:"2014"};
const camp=await api(rest,start);
assert.equal(camp.vitals.hp,1);
assert.equal(camp.vitals.song,6);
const spend=expected=>({requestId:uuid(),edition:"2014",action:{kind:"die",sides:8,expected,rest:start.requestId}});
const first=spend(0);
const [a,b]=await Promise.all([api(care,first),api(care,first)]);
assert.deepEqual(a,b);
assert.deepEqual(a.events.filter(e=>e.kind==="roll").map(e=>e.sides),[8,6]);
assert.equal(a.vitals.spent,1);
assert.equal(a.vitals.song,0);
await api(care,{...first,action:{...first.action,expected:1}},409);
await api(care,spend(0),422);
assert.deepEqual(await api(care,first),a);
const second=spend(1),c=await api(care,second);
assert.deepEqual(c.events.filter(e=>e.kind==="roll").map(e=>e.sides),[8]);
assert.equal(c.vitals.spent,2);
await api(care,first,409);
assert.deepEqual((await api(root+"/recovery")).vitals,c.vitals);
assert.deepEqual(await api(care,second),c);
const night=await api(rest,{...start,long:true,requestId:uuid()});
assert.equal(night.vitals.spent,0);
assert.equal(night.clock.elapsedHours,9);
assert.equal(night.clock.careRolls,undefined);
await api(care,second,409);
await api(care,spend(2),422);
assert.deepEqual((await api(root+"/recovery")).vitals,night.vitals);
console.log("Concurrent Hit Die recovery replays one Song of Rest and superseded requests cannot change later vitals.");
