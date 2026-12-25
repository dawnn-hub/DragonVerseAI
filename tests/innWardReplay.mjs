// Run against an isolated TEST_ORIGIN and its disposable DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {characters} from "../shared/schema.ts";
import {eq} from "drizzle-orm";
import {QUEST_TEMPLATES} from "../shared/innQuests.ts";
import {QuestOrchestrator} from "../client/src/lib/QuestOrchestrator.ts";
import {convertQuestTemplateToQuestBlock} from "../client/src/lib/questAdapter.ts";

import {hexDistance} from "../shared/combatAI.ts";
import {innParty} from "../shared/innParty.ts";
let cookie="";
async function api(path,body,status=200){
  const res=await fetch(process.env.TEST_ORIGIN+"/api/"+path,{method:body?"POST":"GET",
    headers:{cookie,Connection:"close","Content-Type":"application/json","X-Forwarded-Proto":"https"},body:JSON.stringify(body)});
  cookie=res.headers.get("set-cookie")?.split(";")[0]??cookie;
  const data=await res.json();
  assert.equal(res.status,status,JSON.stringify(data).slice(0,250));
  return data;
}
try{
  const uuid=()=>crypto.randomUUID();
  await api("auth/register",{email:uuid()+"@example.org",password:uuid()});
  const {id}=await api("characters",{name:"Rhea",level:8,class:"cleric",race:"human",int:18,dex:18,con:20});
  // Force first initiative in this fixture. A random enemy hit could correctly
  // break concentration before withdrawal and obscure a replay bug.
  // The Life domain grants both spells without manual preparation.
  await db.update(characters).set({spells:{prepared:["Healing Word"],slotsMax:{1:4,2:3,3:3,4:2},slotsUsed:{}},
    subclass:"Life Domain",classFeatures:{feats:["Alert"]},inventory:[{name:"Holy Symbol",quantity:1}],equipment:{ring1:{name:"Test ring",initiativeBonus:30}}}).where(eq(characters.id,id));
  const plan=new QuestOrchestrator(convertQuestTemplateToQuestBlock(QUEST_TEMPLATES[0]),8,"road",[8]).getState();
  const enc=plan.encounters[0],root="threshold/"+id,path=root+"/battles";
  const party=innParty(8).slice(0,3).map(n=>({...n,id:"companion-"+n.id,currentHp:n.maxHp}));
  const setup={quest:"spider-den",zone:plan.currentZoneDef.id,encounter:enc.id,salt:"road",origin:enc.hexPosition,
    levels:[8],hp:35,rules:{edition:"2014",flanking:false},party};
  await api("characters/"+id+"/quests/accept",{questId:setup.quest,name:"Spider Den",objectives:[{type:"kill",target:"Giant Spider",count:8}]});
  const begin=async()=>{
    const input={...setup,requestId:uuid()};
    const data=await api(path,input);
    assert.deepEqual(await api(path,input),data);
    return data.battle;
  };
  const submit=async(b,command)=>{
    const req={revision:b.revision,commandId:uuid(),command};
    const [one,two]=await Promise.all([api(path+"/"+b.id,req),api(path+"/"+b.id,req)]);
    assert.deepEqual(one,two);
    return one.battle;
  };

  party[0].spentDice=2;
  const first=await begin();
  const spent=async()=> (await api(root+"/recovery")).vitals.allies[party[0].id].spent;
  assert.equal(await spent(),2);
  party[0].spentDice=0;
  assert.equal(first.phase,"player");
  const patient=first.frame.party.find(a=>hexDistance(first.position,a.position)===1);
  assert.ok(patient,"The ward needs a recruit in touch range");
  const target=patient.id;
  function option(b,id){
    const feature=b.features.find(x=>x.id===id);
    assert.ok(feature&&!feature.reason,JSON.stringify(feature??{missing:id}));
  }
  function effects(b,death,beacon){
    assert.equal(b.frame.focus?.spellName,beacon?"beacon of hope":undefined);
    if(beacon)assert.equal(b.frame.focus.spellLevel,3);
    for(const a of [{id:"player",conditions:b.frame.conditions},...b.frame.party]){
      for(const [key,expected,tier,max] of [
        ["death_ward",death&&a.id===target,4,4800],
        ["beacon_of_hope",beacon&&(a.id==="player"||a.id===target),3,10]
      ]){
        const found=a.conditions.filter(c=>c.id===key);
        assert.equal(found.length,Number(expected),a.id+" · "+key);
        if(expected){
          assert.equal(found[0].source,id);
          assert.equal(found[0].spellLevel,tier);
          assert.ok(found[0].duration>0&&found[0].duration<=max);
        }
      }
    }
  }
  const stable=async b=>assert.deepEqual((await api(path+"/"+b.id+"?resume=1")).battle.frame,b.frame);
  const costs=async expected=>assert.deepEqual((await api(root)).character.spells.slotsUsed,expected);
  const rest=async long=>{
    const req={requestId:uuid(),edition:"2014",long};
    const [one,two]=await Promise.all([api(root+"/rest",req),api(root+"/rest",req)]);
    assert.deepEqual(one,two);
    return one.vitals;
  };
  option(first,"ward:death:4");
  const ward=await submit(first,{kind:"cast",spell:"Death Ward",tier:4,target});
  effects(ward,true,false);
  await stable(ward);
  await submit(ward,{kind:"leave"});
  // Change every roster index so a state transfer by index always fails.
  setup.party=[party[2],party[0],party[1]];
  const second=await begin();
  effects(second,true,false);
  assert.equal(await spent(),2,"A stale companion cannot regain Hit Dice by re-entering combat");
  await costs({4:1});
  option(second,"ward:beacon:3");
  const castBeacon={kind:"cast",spell:"Beacon of Hope",tier:3,target:"player",targets:["player",target]};
  const lit=await submit(second,castBeacon);
  effects(lit,true,true);
  setup.party=[party[1],party[2],party[0]];
  // At the accelerated game clock, the minute-long beacon expires quickly.
  // Make no other request between leaving the fight and resuming play.
  await submit(lit,{kind:"leave"});
  const third=await begin();
  effects(third,true,true);
  await stable(third);
  await costs({3:1,4:1});
  await submit(third,{kind:"leave"});
  await rest(false);
  const rested=await begin();
  effects(rested,true,false);
  const remaining=rested.frame.party.find(a=>a.id===target).conditions.find(c=>c.id==="death_ward");
  assert.ok(remaining.duration<=4200,"A short rest removes at least one hour from the ward");
  await costs({3:1,4:1});

  // Restore the Beacon to prove a long rest clears both simultaneous effects.
  const renewed=await submit(rested,castBeacon);
  effects(renewed,true,true);
  await costs({3:2,4:1});
  await submit(renewed,{kind:"leave"});
  const overnight=await rest(true);
  assert.deepEqual(overnight.ongoing??[],[]);
  party[0].spentDice=2;
  const fresh=await begin();
  assert.equal(await spent(),0,"Long-rest recovery survives a stale client");
  effects(fresh,false,false);
  option(fresh,"ward:death:4");
  option(fresh,"ward:beacon:3");
  await costs({});
  option(fresh,"ward:weapon:4");
  const placed=await submit(fresh,{kind:"cast",spell:"Spiritual Weapon",tier:4,target:"ground",center:fresh.position});
  assert.deepEqual(placed.spiritualWeapon,{tier:4,source:"cleric",rounds:10,position:fresh.position});
  assert.ok(placed.frame.bonus&&!placed.frame.action&&!placed.frame.focus);
  assert.deepEqual((await api(path+"/"+placed.id+"?resume=1")).battle.spiritualWeapon,placed.spiritualWeapon);
  await submit(placed,{kind:"leave"});
  const carried=await begin();
  assert.deepEqual(carried.spiritualWeapon.position,placed.spiritualWeapon.position);
  const menu=carried.features.find(f=>f.id==="command-weapon");
  assert.ok(menu&&!menu.reason&&menu.weaponChoices.length);
  const move=menu.weaponChoices.find(id=>/^spiritual:-?\d+,-?\d+$/.test(id));
  assert.ok(move);
  const moved=await submit(carried,{kind:"feature",id:move});
  assert.ok(moved.frame.bonus&&!moved.frame.casts);
  assert.notDeepEqual(moved.spiritualWeapon.position,placed.spiritualWeapon.position);
  assert.equal(moved.spiritualWeapon.rounds,carried.spiritualWeapon.rounds);
  assert.deepEqual((await api(path+"/"+moved.id+"?resume=1")).battle.spiritualWeapon,moved.spiritualWeapon);
  await costs({4:1});
  await submit(moved,{kind:"leave"});
  const after=await rest(false);
  assert.ok(!after.weaponEffect);
  await costs({4:1});
  assert.deepEqual((await api(root)).character.spells.prepared,["Healing Word"]);
  console.log("Spiritual Weapon placement, independent movement, retries, re-entry, slot debit and short-rest expiry passed.");
  const ready=await begin();
  option(ready,"ward:guardian:4");
  const [q,r,mask]=ready.features.find(o=>o.guardianChoices?.length).guardianChoices[0];
  const guardianDirection=[0,1,2,3,4,5].find(i=>mask&(1<<i));
  const castGuardian={kind:"cast",spell:"Guardian of Faith",target:"ground",tier:4,center:{q,r},guardianDirection};
  const guarded=await submit(ready,castGuardian);
  const [guardian]=guarded.guardians;
  assert.equal(guardian.cells.length,3);
  assert.equal(guardian.dealt,0);
  assert.equal(guardian.rounds,4800);
  assert.equal(guardian.tier,4);
  assert.ok(guarded.frame.action&&!guarded.frame.focus);
  assert.deepEqual((await api(path+"/"+guarded.id+"?resume=1")).battle.guardians,[guardian]);
  await submit(guarded,{kind:"leave"});
  const camp=await rest(false);
  assert.equal(camp.guardianEffects.length,1);
  const returned=await begin();
  const [same]=returned.guardians;
  assert.equal(same.id,guardian.id);
  assert.deepEqual(same.cells,guardian.cells);
  assert.ok(same.rounds<=4200&&same.rounds>0);
  assert.equal(same.dealt,0);
  assert.equal(same.dc,guardian.dc);
  assert.ok(returned.dispelTargets.some(t=>t.id===same.id));
  for(const t of returned.initiative.combatants)assert.ok(!same.cells.some(p=>hexDistance(p,t.position)===0));
  await costs({4:2});
  await submit(returned,{kind:"leave"});
  // This party already finished a long rest earlier today. A rejected
  // second long rest must not discard the guardian or replenish slots.
  const denied=await api(root+"/rest",{requestId:uuid(),edition:"2014",long:true},409);
  assert.match(denied.message,/before a long rest/);
  const saved=(await api(root+"/recovery")).vitals;
  assert.equal(saved.guardianEffects[0].id,guardian.id);
  await costs({4:2});
  console.log("Guardian of Faith retained its footprint, duration, identity and slot cost through rest and re-entry.");
  console.log("Life domain wards followed chosen allies, replayed each slot once and expired across short and long rests.");
}finally{await db.$client.end()}
