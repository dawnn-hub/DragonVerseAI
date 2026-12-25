import assert from "node:assert/strict";
import test from "node:test";
import {hourMs} from "../shared/expedition.ts";
import {recoverAbilities} from "../shared/rulesEngine/abilities.ts";
import {enterMountRecovery,recordMountRecovery,carryMountRecovery} from "../server/mountRecovery.ts";
import {mountedOptions,mountedStart,restMounts} from "../server/mounted.ts";

const hero={id:"pc",name:"Ada",class:"fighter",level:5,race:"human",inventory:[
  {id:"mare",name:"Riding Horse"},{name:"Chain Mail Barding",mountId:"mare",equipped:true}]};
const now=42000000000000,injury="mount:damage:mare",drain="mount:drain:mare",dice="mount:dice:mare";
const ledger={mare:{venomUntil:now+hourMs,wakeAt:now+3*hourMs}};
const vitals=()=>({hp:12,spent:0,mountRecovery:structuredClone(ledger)});
function battle(edition="2014"){
  return {rules:{edition},position:{q:4,r:8},movement:0,resources:{wind:false,lay:0,rages:0,
    features:{[injury]:11,[drain]:2,[dice]:2}}};
}
const noDie=()=>assert.fail("No Hit Dice for an unconscious mount");
test("stable sheet mount returns parked with actual injury, barding and separate fractional clocks",()=>{
  const b=battle(),events=[],time=now+6472;
  enterMountRecovery(b,hero,ledger,time,events);
  const m=b.mount;
  assert.equal(m.hp,0);
  assert.equal(m.maxHp,11);
  assert.equal(m.ac,16);
  assert.ok(m.stable&&!m.riding&&m.prone);
  assert.deepEqual(m.position,b.position);
  assert.notEqual(m.position,b.position);
  assert.equal(m.venom,599);
  assert.equal(m.venomElapsedMs,472);
  assert.equal(m.wakeRounds,1799);
  assert.equal(m.wakeElapsedMs,472);
  const loaded=JSON.parse(JSON.stringify(b));
  assert.deepEqual(recordMountRecovery(loaded,null,time),ledger);
  mountedStart(loaded,hero);
  assert.deepEqual(recordMountRecovery(loaded,vitals(),time),
    {mare:{venomUntil:ledger.mare.venomUntil-6000,wakeAt:ledger.mare.wakeAt-6000}});
});
test("healing cancels wake, not venom, and curing venom does not heal or refresh the mount",()=>{
  const b=battle();
  b.resources.features[injury]=7;
  enterMountRecovery(b,hero,ledger,now,[]);
  assert.equal(b.mount.hp,4);
  assert.ok(!b.mount.stable&&!b.mount.wakeRounds);
  assert.equal(b.mount.venom,600);
  assert.equal(b.mount.prone,true);
  assert.deepEqual(recordMountRecovery(b,vitals(),now),{mare:{venomUntil:now+hourMs}});
  delete b.mount.venom;
  assert.equal(recordMountRecovery(b,vitals(),now),undefined);
  assert.equal(b.mount.hp,4);
});
test("field time removes poison independently and wake-up credits exactly one HP once even on immediate combat entry",()=>{
  const v=vitals(),b=battle();
  carryMountRecovery(v,v,hero,b.resources,now+hourMs,"2014");
  assert.deepEqual(v.mountRecovery,{mare:{wakeAt:now+3*hourMs}});
  assert.equal(b.resources.features[injury],11);
  const events=[],inFight=structuredClone(b);
  enterMountRecovery(inFight,hero,v.mountRecovery,now+3*hourMs,events);
  assert.equal(inFight.mount.hp,1);
  assert.equal(inFight.resources.features[injury],10);
  assert.equal(recordMountRecovery(inFight,v,now+3*hourMs),undefined);
  enterMountRecovery(inFight,hero,v.mountRecovery,now+3*hourMs,events);
  assert.equal(events.length,1);
  carryMountRecovery(v,v,hero,b.resources,now+3*hourMs,"2014");
  assert.equal(v.mountRecovery,undefined);
  assert.equal(b.resources.features[injury],10);
  carryMountRecovery(v,vitals(),hero,b.resources,now+4*hourMs,"2014");
  assert.equal(b.resources.features[injury],10);
});
test("a mount waking during a rest receives no HP, drain or Hit Dice recovery from that rest",()=>{
  for(const long of [true,false]){
    const old=battle().resources,next=recoverAbilities(old,long,"2014");
    const prior=vitals(),v={hp:12,spent:0};
    prior.mountRecovery.mare.wakeAt=now+hourMs;
    const skip=carryMountRecovery(v,prior,hero,next,now+(long?8:1)*hourMs,"2014",old,now);
    assert.ok(skip.has("mare"));
    restMounts(hero,next,long,"2014",noDie,skip);
    assert.equal(v.mountRecovery,undefined);
    assert.deepEqual(next.features,{[injury]:10,[drain]:2,[dice]:2});
    assert.equal(old.features[injury],11);
    assert.equal(mountedOptions(hero,{rules:{edition:"2014"},resources:next})[0].hp,1);
  }
});
test("a mount already awake at the start of a long rest regains full HP",()=>{
  const old=battle().resources,next=recoverAbilities(old,true,"2014"),v=vitals();
  const skip=carryMountRecovery(v,v,hero,next,now+11*hourMs,"2014",old,now+3*hourMs);
  assert.equal(skip.size,0);
  restMounts(hero,next,true,"2014",noDie,skip);
  assert.deepEqual(next.features,{[dice]:1});
  assert.equal(mountedOptions(hero,{rules:{edition:"2014"},resources:next})[0].hp,13);
});
test("absent inventory, fallen mounts, malformed timers and the 2024 preview cannot create living mounts",()=>{
  for(const mode of ["removed","fallen","unknown","expired","bad","preview"]){
    const b=battle(mode==="preview"?"2024":"2014"),v=vitals(),events=[];
    const pc=mode==="removed"?{...hero,inventory:[]}:hero;
    if(mode==="fallen")b.resources.features["mount:fallen:mare"]=1;
    if(mode==="unknown")v.mountRecovery={fake:{wakeAt:now+1}};
    if(mode==="expired")v.mountRecovery={mare:{venomUntil:now}};
    if(mode==="bad")v.mountRecovery={mare:{venomUntil:Infinity,wakeAt:now+5*hourMs}};
    const before=structuredClone(b.resources);
    enterMountRecovery(b,pc,v.mountRecovery,now,events);
    assert.equal(b.mount,undefined,mode);
    assert.equal(events.length,0);
    carryMountRecovery(v,v,pc,b.resources,now,b.rules.edition);
    assert.deepEqual(b.resources,before);
    assert.deepEqual(v.mountRecovery,mode==="preview"?ledger:undefined,mode);
    if(mode==="preview")assert.deepEqual(recordMountRecovery(b,v,now),ledger);
  }
});
test("preview rest cannot reset an unconscious mount to full HP when returning to 2014",()=>{
  const before=battle().resources,after=recoverAbilities(before,true,"2024");
  const v=vitals();
  carryMountRecovery(v,v,hero,after,now+8*hourMs,"2024",before,now);
  const resumed=battle();
  resumed.resources=after;
  enterMountRecovery(resumed,hero,v.mountRecovery,now+8*hourMs,[]);
  assert.equal(resumed.mount.hp,1);
  assert.equal(resumed.mount.venom,undefined);
  assert.equal(resumed.mount.stable,undefined);
});
