// Run against a disposable Inn server with matching TEST_ORIGIN and DATABASE_URL.
import assert from "node:assert/strict";
import {eq} from "drizzle-orm";
import {db} from "../server/storage.ts";
import {characters,innRecovery} from "../shared/schema.ts";
import {innParty} from "../shared/innParty.ts";
import {hourMs} from "../shared/expedition.ts";

const uuid=()=>crypto.randomUUID();
let cookie="";
async function api(path,body,status=200){
  const response=await fetch(process.env.TEST_ORIGIN+"/api/"+path,{method:body?"POST":"GET",
    headers:{cookie,Connection:"close","Content-Type":"application/json","X-Forwarded-Proto":"https"},body:JSON.stringify(body)});
  cookie=response.headers.get("set-cookie")?.split(";")[0]??cookie;
  const result=await response.json();
  assert.equal(response.status,status,JSON.stringify(result).slice(0,300));
  return result;
}

try{
  await api("auth/register",{email:uuid()+"@example.org",password:uuid()});
  const elf=await api("characters",{name:"Mira",level:8,class:"wizard",race:"elf",con:14,int:18});
  const human=await api("characters",{name:"Bryn",level:8,class:"wizard",race:"human",con:14,int:18});
  const rest=(id,overrides={})=>api("threshold/"+id+"/rest",
    {requestId:uuid(),edition:"2014",long:true,trance:true,...overrides},422);
  await rest(human.id);
  await rest(elf.id,{edition:"2024"});
  await rest(elf.id,{long:false});
  const roster=innParty(8);
  const wizard=roster.find(npc=>npc.class==="Wizard");
  const fighter=roster.find(npc=>npc.class==="Fighter");
  const mageId="companion-"+wizard.id,guardId="companion-"+fighter.id;
  const mage={hp:3,spent:3,used:{1:2},wind:false,revivalPenalty:2};
  const guard={hp:0,spent:2,used:{},wind:true,wakeHours:3,
    fallen:{stable:true,successes:0,failures:0}};
  const horse={id:"horse",name:"Riding Horse",quantity:1};
  const mount={"mount:damage:horse":5,"mount:dice:horse":1,"mount:drain:horse":2};
  await db.update(characters).set({inventory:[horse],
    spells:{prepared:["Magic Missile"],slotsUsed:{1:2}}}).where(eq(characters.id,elf.id));
  await db.insert(innRecovery).values({characterId:elf.id,
    vitals:{hp:2,spent:6,allies:{[mageId]:mage,[guardId]:guard}},
    resources:{wind:false,lay:0,rages:0,features:{...mount,"arcane:recovery":1}}});
  const endpoint="threshold/"+elf.id+"/rest";
  const request={requestId:uuid(),long:true,edition:"2014",trance:true};
  const [a,b]=await Promise.all([api(endpoint,request),api(endpoint,request)]);
  assert.deepEqual(a,b);
  assert.equal(a.clock.elapsedHours,4);
  assert.equal(a.vitals.spent,2);
  assert.ok(a.vitals.hp>2);
  assert.deepEqual(a.vitals.allies[mageId],mage);
  assert.deepEqual(a.vitals.allies[guardId],{hp:1,spent:2,used:{},wind:true});
  assert.deepEqual(a.resources.features,mount);
  assert.ok(a.events.some(event=>event.message.includes("Trance")));
  const ledger=(await api("threshold/"+elf.id+"/recovery"));
  assert.deepEqual(ledger.vitals,a.vitals);
  assert.deepEqual(ledger.clock,a.clock);
  const [sheet]=await db.select().from(characters).where(eq(characters.id,elf.id));
  assert.deepEqual(sheet.spells.slotsUsed,{});
  await api(endpoint,{...request,requestId:uuid()},409);
  await api(endpoint,{...request,trance:undefined},409);
  await db.update(innRecovery).set({clock:{...a.clock,lastLongEnd:a.clock.lastLongEnd-17*hourMs}}).where(eq(innRecovery.characterId,elf.id));
  await api(endpoint,{...request,requestId:uuid()},409);
  const party=await api(endpoint,{requestId:uuid(),long:true,edition:"2014"});
  assert.equal(party.clock.elapsedHours,12);
  assert.equal(party.vitals.allies[mageId].hp,wizard.maxHp);
  assert.equal(party.vitals.allies[mageId].revivalPenalty,1);
  assert.deepEqual(party.vitals.allies[mageId].used,{});
  assert.equal(party.resources.features?.["mount:damage:horse"],undefined);
  console.log("Trance replays four hours and restores hero resources, while the later party rest restores the recruits and mount.");
}finally{await db.$client.end()}
