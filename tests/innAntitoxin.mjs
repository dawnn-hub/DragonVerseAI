import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
import {createResolver,poisonSaveAdvantage} from "../shared/rulesEngine/resolution.ts";
import {spiderVenom} from "../server/spiderBite.ts";
import {antitoxinOptions} from "../server/innAntitoxin.ts";
import {dispelTargets} from "../server/dispel.ts";
import {carryEffects,enterEffects,leaveEffects} from "../server/innOngoing.ts";

const noRoll=()=>assert.fail("Unexpected die");
const potion={kind:"drink",name:"Antitoxin"};
const use={kind:"feature",id:"drink-antitoxin"};
const fast={kind:"feature",id:"drink-antitoxin:fast"};
const ground={"0,0":5,"1,0":5,"2,0":5};
const pos=q=>({q,r:0});
function encounter(fastHands=false){
  const hero={id:"h",name:"Vera",level:5,class:fastHands?"rogue":"fighter",race:"human",
    subclass:fastHands?"Thief":undefined,str:10,dex:10,con:10,cha:10,int:10,wis:10,
    inventory:[{name:"Antitoxin (vial)",quantity:2}]};
  const b={id:"fight",revision:0,rules:{edition:"2014",flanking:false},phase:"player",
    position:pos(0),maxHp:30,movement:0,round:1,levels:[5],slots:0,
    monsters:[{id:"e",name:"Giant Spider",template:"spider",maxHp:25,ac:14,resistances:[],immunities:[],vulnerabilities:[]}],
    initiative:{currentIndex:0,combatants:[{type:"player",id:"player",name:"Vera"},{type:"enemy",id:"e",name:"Giant Spider"}]},
    frame:{hp:30,temp:0,action:false,bonus:false,party:[],conditions:[],
      enemies:[{id:"e",position:pos(2),currentHp:25,temporaryHp:0,conditions:[]}]}};
  const play=(c,die=noRoll)=>advanceBattle(b,ground,hero,c,die);
  return {hero,b,play};
}

test("Antitoxin works at full HP, spends one ordinary action, consumes a dose, and has no cure or resistance",()=>{
  const {hero,b,play}=encounter();
  b.frame.conditions.push({id:"poisoned",name:"Poisoned",source:"existing",duration:4});
  assert.deepEqual(antitoxinOptions(b,hero).map(x=>x.cost),["Action"]);
  play(use);
  assert.equal(hero.inventory[0].quantity,1);
  assert.equal(b.frame.hp,30);
  assert.ok(b.frame.action&&!b.frame.bonus);
  assert.ok(b.frame.conditions.some(c=>c.id==="poisoned"));
  assert.equal(b.frame.conditions.find(c=>c.id==="antitoxin").duration,600);
  assert.ok(b.features.find(x=>x.id==="drink-antitoxin"&&x.reason==="Action spent"));
  assert.throws(()=>play(potion),/Action spent/);
  assert.equal(hero.inventory[0].quantity,1);
  assert.deepEqual(dispelTargets(b,hero),[]);
  const r=createResolver(s=>s===20?6:4,b.rules);
  // A failure normally deals the whole poison roll. Antitoxin only
  // changes the save and remains in place after exposure.
  spiderVenom(b,hero,"player",r);
  const save=r.events.find(e=>e.kind==="roll"&&e.sides===20);
  assert.match(save.name,/Antitoxin/);
  assert.equal(save.faces.length,2);
  assert.equal(b.frame.hp,22);
  assert.equal(poisonSaveAdvantage(b.rules,b.frame.conditions,undefined,true),"Antitoxin");
  assert.equal(poisonSaveAdvantage(b.rules,b.frame.conditions,"frightened"),undefined);
});

test("only a 2014 Thief can drink Antitoxin with Fast Hands, and Slow still gates the cost",()=>{
  const {hero,b,play}=encounter(true);
  assert.deepEqual(antitoxinOptions(b,hero).map(x=>x.cost),["Action","Bonus"]);
  b.frame.action=true;
  b.frame.conditions.push({id:"slow",name:"Slow",source:"spell",duration:2});
  assert.throws(()=>play(fast),/Slow/);
  assert.equal(hero.inventory[0].quantity,2);
  b.frame.conditions=[];
  play(fast);
  assert.ok(b.frame.action&&b.frame.bonus);
  assert.equal(hero.inventory[0].quantity,1);
  assert.throws(()=>play(fast),/Bonus action spent/);
  assert.throws(()=>encounter().play(fast),/unavailable/);
  b.rules.edition="2024";
  b.frame.bonus=false;
  assert.throws(()=>play(potion),/unavailable/);
  assert.equal(hero.inventory[0].quantity,1);
});

test("Antitoxin does not stack, does not work on a construct, and carries only its remaining hour across travel",()=>{
  const {hero,b,play}=encounter();
  hero.race="autognome";
  play(use);
  assert.equal(hero.inventory[0].quantity,1);
  assert.ok(!b.frame.conditions.length);
  hero.race="human";
  hero.inventory[0].quantity=2;
  b.frame.action=false;
  play(use);
  b.frame.action=false;
  play(use);
  assert.deepEqual(hero.inventory,[]);
  assert.equal(b.frame.conditions.filter(c=>c.id==="antitoxin").length,1);
  b.frame.conditions[0].elapsedMs=2000;
  const saved=leaveEffects(b,hero,20000);
  assert.deepEqual(saved.map(x=>[x.id,x.until,x.spellLevel]),[["antitoxin",3618000,undefined]]);
  const v={hp:30,spent:0,ongoing:saved};
  const [carried]=enterEffects(hero,JSON.parse(JSON.stringify(v)),22000);
  assert.equal(carried.duration,600);
  assert.equal(carried.elapsedMs,4000);
  carryEffects(v,v,hero,3618000);
  assert.ok(!v.ongoing);
  assert.deepEqual(enterEffects(hero,{...v,ongoing:[{id:"antitoxin",until:4000000,spellLevel:4}]},0),[]);
});
