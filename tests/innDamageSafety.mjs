// Run with node --import tsx tests/innDamageSafety.mjs
import assert from "node:assert/strict";
import {resolveStrike,meleeProfile} from "../shared/rulesEngine/strike.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {getCharacterCombatStats} from "../shared/combatStats.ts";

const hero=(name,props={})=>({id:"ada",name:"Ada",class:"fighter",race:"human",level:5,
  str:18,dex:10,con:14,int:10,cha:10,wis:10,inventory:[{type:"weapon",name,equipped:true,...props}]});
const input=(q=1,enemy={})=>({
  battle:"battle",round:1,slot:0,edition:"2014",flanking:false,allies:[],hostiles:[],
  playerCombatPosition:{q:0,r:0},playerConditions:[],playerIsRaging:false,
  enemy:{id:"orc",name:"Orc",position:{q,r:0},ac:14,currentHp:100,temporaryHp:0,conditions:[],...enemy}
});
function strike(h,i,faces){
  const r=resolveStrike(h,i,sides=>{
    assert.ok(faces.length,"Unexpected extra die d"+sides);
    return faces.shift();
  },false);
  assert.deepEqual(faces,[]);
  return r;
}

for(const [weapon,slot] of [["Longsword",2],["Heavy Crossbow",1],["Blowgun",1]]){
  let rolls=0,applied=0;
  assert.throws(()=>resolveStrike(hero(weapon),{...input(),slot},()=>{rolls++;return 20},false,false,0,
    ()=>{applied++;return {hp:0,temporaryHp:0}}),/Action spent/);
  assert.deepEqual({rolls,applied},{rolls:0,applied:0});
}
assert.equal(strike(hero("Light Hammer"),input(4),[8,3]).hp,93);
assert.equal(strike(hero("Trident"),input(12),[10,8,5]).hp,91);
assert.throws(()=>strike(hero("Trident"),input(13),[]),/out of range/);
assert.equal(strike(hero("Dart"),input(4),[8,3]).hp,93);
assert.equal(getCharacterCombatStats(hero("Dart")).attackBonus,7);
assert.equal(meleeProfile(hero("Dart",{properties:"finesse, thrown"})).unarmed,true);
assert.equal(strike(hero("Blowgun"),input(5),[11]).spent,true);
assert.throws(()=>strike(hero("Blowgun"),input(21),[]),/out of range/);
assert.equal(strike(hero("Longsword",{properties:"ammunition",range:"10/30"}),input(6),[11,12,3]).hp,97);

// Mixed hit. Critical multiplies the weapon and fire dice. STR, +2 and
// the attuned weapon bonus apply once. Only the fire rider is resisted.
const blade=hero("Longsword",{damage:"1d8+STR+2 slashing + 1d6 fire",isMagic:true,
  requiresAttunement:true,attuned:true,modifiers:{damageBonus:1}});
assert.equal(getCharacterCombatStats(blade).damageBonus,5);
const critical=strike(blade,input(1,{resistances:["nonmagical","fire"],temporaryHp:3}),[20,4,5,2,5]);
assert.equal(critical.hp,84);
assert.equal(critical.temporaryHp,0);
blade.inventory[0].attuned=false;
assert.equal(getCharacterCombatStats(blade).damageBonus,4);
assert.equal(strike(blade,input(1,{resistances:["nonmagical"]}),[10,4,3]).hp,92);

const mark={id:"hex",name:"Hex",duration:2,source:"ada"};
assert.equal(strike(hero("Longsword"),input(1,{conditions:[mark,mark,{...mark,source:"ally"}]}),[9,3,4]).hp,89);
assert.equal(strike(hero("Longsword"),input(1,{conditions:[{...mark,duration:0}]}),[9,3]).hp,93);

const p={dice:"3",name:"Blade",type:"piercing"};
const mixed=[p,{...p,magic:true}];
const resolve=createResolver(()=>assert.fail("No random roll expected"));
assert.equal(resolve.damage(mixed,{resistances:["piercing"]}).total,3);
assert.equal(resolve.damage(mixed,{resistances:["piercing","nonmagical"]}).total,3);
assert.equal(resolve.damage(mixed,{resistances:["nonmagical"]}).total,4);
assert.equal(resolve.damage(mixed,{immunities:["nonmagical piercing"]}).total,3);
assert.equal(resolve.damage(mixed,{resistances:["nonmagical slashing","piercing"]}).total,3);
assert.throws(()=>resolve.damage([{...p,dice:"9999999999999999999999"}],{}),/Invalid damage/);
console.log("Inn damage passed: action rejection, ranges, finesse, typed riders, marks, critical dice, attunement and resistance rounding");
