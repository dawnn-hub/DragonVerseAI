import assert from "node:assert/strict";
import test from "node:test";
import {attachSpellClasses,spellBudget,spellSource,consumeBudget} from "../shared/rulesEngine/casting.ts";
import {arcaneRest} from "../server/arcaneFeatures.ts";
import {castSpell} from "../server/battleSpells.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
const resources=()=>({wind:false,lay:0,rages:0,features:{}});
function sheet(levels,subclasses={}){
  return {id:"pc",race:"human",name:"Sera",class:Object.keys(levels)[0],level:Object.values(levels).reduce((a,b)=>a+b,0),
    str:10,dex:12,con:12,wis:16,int:18,cha:14,classFeatures:{classLevels:levels,subclasses},inventory:[],
    spells:{slotsUsed:{},prepared:["Magic Missile","Fireball","Shield"]}};
}
test("multiclass ignores stale primary-class maxima and does not unlock higher-level spells",()=>{
  const hero=sheet({ranger:4,wizard:3});
  hero.spells.slotsMax={1:100,9:1};
  assert.deepEqual(spellBudget(hero).max,{1:4,2:3,3:2});
  assert.equal(spellSource(hero,"Fireball",3),undefined);
  assert.throws(()=>consumeBudget(hero,9));
  assert.equal(spellSource(hero,"Magic Missile",1),"wizard");
  assert.equal(spellSource(sheet({cleric:8,wizard:1}),"Fireball",3),undefined);
  hero.spells.prepared=[{name:"Magic Missile",sourceClass:"wizard"}];
  assert.equal(spellSource(hero,"Magic Missile",1),"wizard");
});
test("only Spellcasting classes contribute, with edition-specific rounding and single caster exception",()=>{
  const pal=sheet({wizard:2,paladin:3});
  assert.deepEqual(spellBudget(pal).max,{1:4,2:2});
  assert.deepEqual(spellBudget(pal,"2024").max,{1:4,2:3});
  assert.deepEqual(spellBudget(sheet({fighter:6,paladin:3})).max,{1:3});
  assert.deepEqual(spellBudget(sheet({fighter:6,paladin:1})).max,{});
  assert.deepEqual(spellBudget(sheet({fighter:6,paladin:1}),"2024").max,{1:2});
  assert.deepEqual(spellBudget(sheet({artificer:3,wizard:2})).max,{1:4,2:3});
  assert.deepEqual(spellBudget(sheet({rogue:4,wizard:2},{rogue:"arcane_trickster"})).max,{1:4,2:2});
  assert.deepEqual(spellBudget(sheet({fighter:4,barbarian:1},{fighter:"eldritch_knight"})).max,{1:3});
});
test("Pact Magic shares tiers but short rest recovers only expended Pact slots across reloads",()=>{
  for(const classes of [{warlock:2,wizard:2},{wizard:2,warlock:2}]){
    const hero=sheet(classes);
    assert.deepEqual(spellBudget(hero).max,{1:5});
    for(let i=0;i<4;i++)hero.spells=JSON.parse(JSON.stringify(consumeBudget(hero,1)));
    assert.equal(spellBudget(hero).pactSpent[1],2);
    arcaneRest(hero,resources(),false);
    assert.equal(spellBudget(hero).used[1],2);
    arcaneRest(hero,resources(),false);
    assert.equal(spellBudget(hero).used[1],2);
    hero.spells=consumeBudget(hero,1);
    arcaneRest(hero,resources(),false,[1]);
    assert.equal(spellBudget(hero).used[1],1);
    arcaneRest(hero,resources(),true);
    assert.deepEqual(spellBudget(hero).used,{});
  }
});
test("Pact-only expenditure cannot also fund Arcane Recovery",()=>{
  const hero=sheet({wizard:3,warlock:3});
  hero.spells=consumeBudget(hero,2);
  const before=structuredClone(hero);
  assert.throws(()=>arcaneRest(hero,resources(),false,[2]));
  assert.deepEqual(before,hero);
});
test("distinct Pact tiers, legacy shared expenditures and bonus slots survive a short rest",()=>{
  const hero=sheet({warlock:5,sorcerer:2});
  hero.spells.bonusSlots={1:1};
  hero.spells.slotsUsed={1:3,3:1};
  assert.deepEqual(spellBudget(hero).max,{1:4,3:2});
  const res=resources();res.features["arcane:slot:1"]=1;
  arcaneRest(hero,res,false);
  assert.equal(spellBudget(hero).used[1],3);
  assert.equal(spellBudget(hero).used[3]??0,0);
  arcaneRest(hero,res,true);
  assert.deepEqual(spellBudget(hero).max,{1:3,3:2});
});
test("combat allows upcasting a learned spell, rejects using a combined slot to learn Fireball",()=>{
  const hero=sheet({wizard:3,ranger:4});
  const target={id:"foe",currentHp:100,temporaryHp:0,conditions:[],position:{q:2,r:0}};
  const b={rules:{edition:"2014"},position:{q:0,r:0},slots:0,phase:"player",frame:{hp:24,conditions:[],party:[],enemies:[target]},
    monsters:[{id:"foe",name:"Goblin",template:"goblin",ac:10,maxHp:100}],
    initiative:{combatants:[{id:"foe",name:"Goblin"},{id:"player",name:"Sera"}]}};
  const cast=spell=>castSpell(b,hero,{kind:"cast",spell,tier:3,target:"foe"},createResolver(()=>1));
  assert.throws(()=>cast("Fireball"));
  assert.deepEqual(hero.spells.slotsUsed,{});
  cast("Magic Missile");
  assert.equal(hero.spells.slotsUsed[3],1);
  assert.ok(target.currentHp<100);
});
test("server spell catalog survives projection, does not persist and validates each class independently",async()=>{
  const {resolveCharacter}=await import("../shared/rulesEngine/character.ts");
  const hero=sheet({cleric:8,wizard:1});
  const before=JSON.stringify(hero);
  attachSpellClasses(hero,"Arcane Eye",["Wizard"]);
  assert.equal(spellSource(resolveCharacter(hero).hero,"arcane-eye",4),undefined);
  assert.equal(JSON.stringify(hero),before);
  const mixed=sheet({cleric:8,fighter:7},{fighter:"eldritch_knight"});
  attachSpellClasses(mixed,"Arcane Spell",["wizard"]);
  assert.equal(spellSource(mixed,"Arcane Spell",2),"fighter");
  assert.equal(spellSource(mixed,"Arcane Spell",3),undefined);
});
test("repeated short rests never duplicate a shared slot or renew Arcane Recovery",()=>{
  const hero=sheet({wizard:3,warlock:2}),res=resources();
  for(let i=0;i<6;i++)hero.spells=consumeBudget(hero,1);
  arcaneRest(hero,res,false,[1,1]);
  assert.equal(spellBudget(hero).used[1],2);
  assert.throws(()=>arcaneRest(hero,res,false,[1]));
  for(let i=0;i<4;i++){
    hero.spells=consumeBudget(hero,1);
    arcaneRest(hero,res,false);
    assert.equal(spellBudget(hero).used[1],2);
  }
  arcaneRest(hero,res,true);
  assert.deepEqual(spellBudget(hero).used,{});
});

import {resolveCharacter} from "../shared/rulesEngine/character.ts";
import {weaponModifiers} from "../shared/combatStats.ts";
test("College of Valor grants training at 3 and Extra Attack at 6 without overriding Fighter 11",()=>{
  const bard=n=>sheet({wizard:1,bard:n},{bard:"College of Valor"});
  const prof=(h,name)=>weaponModifiers(h,{name}).attack.find(x=>x.name==="Proficiency").value;
  assert.equal(prof(bard(2),"Whip"),0);
  assert.equal(prof(bard(3),"Whip"),2);
  assert.equal(prof(bard(3),"Handaxe"),0);
  assert.equal(resolveCharacter(bard(5)).attacks,1);
  assert.equal(resolveCharacter(bard(6)).attacks,2);
  assert.equal(resolveCharacter(sheet({bard:6,fighter:11},{bard:"valor"})).attacks,3);
  assert.equal(resolveCharacter(sheet({fighter:5,bard:6},{bard:"valor"})).attacks,2);
  assert.equal(resolveCharacter({...sheet({bard:6},{bard:"lore"}),subclass:"valor"}).attacks,1);
  assert.equal(prof(sheet({wizard:4,monk:1}),"Shortsword"),3);
  assert.equal(prof(sheet({wizard:4,warlock:1}),"Handaxe"),3);
  assert.equal(prof(sheet({wizard:4,rogue:1}),"Shortsword"),0);
});
