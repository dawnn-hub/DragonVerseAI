// node --import tsx tests/resolution.mjs
import assert from "node:assert/strict";
import {createResolver,defaults,effectiveAC,tick,describe} from "../shared/rulesEngine/resolution.ts";
import {DAMAGE_TYPES} from "../shared/damageTypes.ts";
import {calculateAC,weaponModifiers} from "../shared/combatStats.ts";
import {equippedWeapon} from "../shared/expedition.ts";
import {MONSTER_REGISTRY} from "../shared/monsterRegistry.ts";
const fixed=(faces,options={})=>createResolver(()=>faces.shift(),{...defaults,...options});
const conditions=(...ids)=>ids.map(id=>({id,duration:2,source:"test",name:id}));
const base={actor:"Ada",weapon:"Rapier",target:"Scout",ac:17,mods:[],close:true};
const part=(dice,type="piercing",magic=false)=>({name:"Strike",type,dice,magic});
const hero={name:"Ada",str:12,dex:18,con:12,class:"fighter",race:"human",level:5,
 inventory:[{name:"Rapier",type:"weapon",magicBonus:1,equipped:true,damage:"1d8"},
 {name:"Chain Mail",type:"armor",equipped:true},{name:"Shield",type:"shield",equipped:true}]};
assert.equal(calculateAC(hero),18);
const mods=weaponModifiers(hero,equippedWeapon(hero));
function replay(){
  const engine=fixed([2,14,7,6]);
  const result=engine.attack({...base,attacker:conditions("bless","bless"),mods:mods.attack});
  assert.equal(result.hit,true);
  const dealt=engine.damage([part("1d8","piercing",true),part("1d6","fire",true)],
    {resistances:["fire","fire"],temporaryHp:4},{flat:mods.damage});
  assert.deepEqual(dealt,{total:15,hpLoss:11,temporaryHp:0});
  assert.equal(engine.events[1].total,24);
  return engine.events;
}
const events=replay();
assert.deepEqual(events,replay());
console.log(events.map(describe).join("\n"));
assert.equal(fixed([1]).attack({...base,ac:1,mods:[{name:"boost",value:50}]}).hit,false);
assert.equal(fixed([20]).attack({...base,ac:100}).critical,true);
assert.equal(fixed([19]).attack({...base,criticalAt:19}).critical,true);
assert.equal(fixed([5,19]).attack({...base,defender:conditions("prone")}).mode,"high");
assert.equal(fixed([5,19]).attack({...base,close:false,defender:conditions("prone")}).mode,"low");
assert.equal(fixed([18]).attack({...base,defender:conditions("prone"),attacker:conditions("poisoned")}).mode,"sum");
assert.equal(fixed([18]).attack({...base,cover:2}).hit,false);
assert.equal(fixed([18]).attack({...base,reaction:"shield"}).hit,false);
assert.equal(fixed([20]).attack({...base,reaction:"shield"}).reaction,undefined);
assert.equal(fixed([18,19]).attack({...base,defender:conditions("paralyzed")}).critical,true);
assert.equal(fixed([18],{autoDodge:false}).attack({...base,reaction:"uncanny_dodge"}).reaction,undefined);
assert.equal(fixed([1,6]).damage([part("1d6+3")],{},{critical:true}).total,10);
assert.equal(fixed([]).damage([part("5"),part("3")],{resistances:["piercing"]}).total,4);
assert.equal(fixed([]).damage([part("9")],{resistances:["piercing"]},{uncanny:true}).total,2);
assert.equal(fixed([]).damage([part("9")],{specialResistances:["nonmagical piercing"]}).total,4);
assert.equal(fixed([]).damage([part("9","piercing",true)],{resistances:["nonmagical"]}).total,9);
assert.equal(fixed([]).damage([part("9","piercing",true)],{conditions:conditions("stoneskin")}).total,9);
assert.equal(fixed([],{edition:"2024"}).damage([part("9","piercing",true)],{conditions:conditions("stoneskin")}).total,4);
assert.equal(fixed([]).save("Hold","dex",10,4,conditions("stunned")),false);
assert.equal(fixed([1]).save("Save","con",10,10),true);
assert.equal(fixed([20]).save("Save","con",0,22),false);
assert.equal(fixed([19]).concentration("Bless",80,2,11,[]),false);
assert.equal(fixed([19],{edition:"2024"}).concentration("Bless",80,2,11,[]),true);
assert.equal(fixed([2,8]).concentration("Bless",5,10,0,conditions("bless")),true);
assert.equal(fixed([]).concentration("Bless",5,0,10,[]),false);
assert.equal(effectiveAC(12,conditions("mage_armor","shield_of_faith","shield_of_faith"),15),17);
assert.equal(effectiveAC(18,conditions("barkskin")),18);
assert.deepEqual(tick(tick(conditions("bless"))),[]);
assert.throws(()=>fixed([21]).attack(base));
let total=0;
for(const type of DAMAGE_TYPES)for(let n=0;n<=50;n++)for(let mask=0;mask<16;mask++){
  const immunity=mask&1, resistance=mask&2, vulnerability=mask&4, half=!!(mask&8);
  const expected=immunity?0:Math.floor(n/(half?2:1)/(resistance?2:1))*(vulnerability?2:1);
  const hit=fixed([]).damage([part(String(n),type)],{immunities:immunity?[type]:[],resistances:resistance?[type]:[],
    vulnerabilities:vulnerability?[type]:[],temporaryHp:7},{half});
  assert.equal(hit.total,expected);
  assert.equal(hit.hpLoss,Math.max(0,expected-7));
  assert.equal(hit.temporaryHp,Math.max(0,7-expected));
  total++;
}
let count=0;
for(const monster of Object.values(MONSTER_REGISTRY)) for(const attack of monster.attacks){
  const engine=createResolver(n=>n);
  const result=engine.damage([part(attack.damage,attack.damageType)],{},{critical:true});
  assert.ok(Number.isInteger(result.total)&&result.total>=0);
  count++;
}
console.log({damageCases:total,monsterAttacks:count});

import {nextCast,spellBudget} from "../shared/rulesEngine/casting.ts";
assert.equal(fixed([18]).attack(base).canShield,true);
assert.equal(fixed([20]).attack(base).canShield,false);
assert.equal(fixed([18]).attack({...base,defender:conditions("shield")}).hit,false);
assert.equal(fixed([18]).attack({...base,defender:conditions("slow")}).canDodge,false);
assert.equal(fixed([18,19]).attack({...base,attacker:conditions("invisible")}).canDodge,false);
const mage={class:"wizard",level:3,spells:{prepared:["Shield"],slotsUsed:{"1":4}}};
assert.equal(spellBudget(mage).shieldTier,2);
assert.equal(spellBudget({...mage,spells:{prepared:["Sleep"],known:["Shield"]}}).shieldTier,null);
for(const edition of ["2014","2024"]){
  const bonus=nextCast(edition,undefined,true,1);
  assert.ok(nextCast(edition,bonus,false,0));
  assert.equal(nextCast(edition,bonus,false,1),null);
  const action=nextCast(edition,undefined,false,1);
  assert.equal(nextCast(edition,action,true,1),null);
  assert.equal(!!nextCast(edition,action,true,0),edition==="2024");
}
console.log("Reaction eligibility, Shield slots and turn spell limits passed");

// The Inn passes shared status records through shallow condition list views.
const mark=(id,duration,source="caster")=>({id,duration,name:id,source});
for(const [key,side,mode,duration] of [["guiding_bolt","defender","high",2],["vicious_mockery","attacker","low",-1]]){
  const records=[mark(key,duration),mark(key,duration,"second"),mark("unknown",3)];
  const input={...base,[side]:[...records]};
  const first=fixed([1,2,18]);
  const miss=first.attack(input);
  assert.equal(miss.mode,mode);
  assert.equal(miss.hit,false);
  assert.deepEqual(records.map(s=>s.duration),[0,0,3]);
  assert.equal(first.attack(input).mode,"sum");
  assert.deepEqual(tick(records),[mark("unknown",2)]);
  const modern=[mark(key,duration)];
  assert.equal(fixed([7],{edition:"2024"}).attack({...base,[side]:modern}).mode,"sum");
  assert.equal(modern[0].duration,duration);
}
{
  const actor=[mark("vicious_mockery",-2)],foe=[mark("guiding_bolt",1)];
  const r=fixed([10,10,10]);
  r.save("Other effect","wis",0,8,actor);
  r.attack({...base,attacker:foe,defender:actor});
  assert.deepEqual([actor[0].duration,foe[0].duration],[-2,1]);
  assert.throws(()=>fixed([21]).attack({...base,attacker:actor,defender:foe}),/Invalid die/);
  assert.deepEqual([actor[0].duration,foe[0].duration],[-2,1]);
  const result=r.attack({...base,attacker:actor,defender:foe});
  assert.equal(result.mode,"sum");
  assert.match(r.events.filter(e=>e.kind==="roll").at(-1).name,/Guiding Bolt.*Vicious Mockery.*cancelled/);
  assert.deepEqual([actor[0].duration,foe[0].duration],[0,0]);
}
{
  const marks=[mark("guiding_bolt",2)];
  const result=fixed([8,18]).attack({...base,defender:marks,castShield:()=>{
    assert.equal(marks[0].duration,0);
    return true;
  }});
  assert.equal(result.reaction,"shield");
  assert.equal(result.hit,false);
  const elusive=[mark("guiding_bolt",2)];
  assert.equal(fixed([17]).attack({...base,defender:elusive,elusive:true}).mode,"sum");
  assert.equal(elusive[0].duration,0);
}
console.log("Guiding Bolt and Vicious Mockery spend one roll, including misses and cancellation");
