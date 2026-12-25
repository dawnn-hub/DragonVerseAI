// node --import tsx tests/innAttackRules.mjs
import assert from "node:assert/strict";
import {resolveStrike} from "../shared/rulesEngine/strike.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {getCharacterCombatStats,calculateAC,calculateSavingThrow} from "../shared/combatStats.ts";

const armed=(name,extra={})=>({id:"h",name:"Mara",str:12,dex:18,wis:16,con:10,int:10,cha:10,
  class:"fighter",race:"human",level:6,inventory:name?[{name,type:"weapon",equipped:true}]:[],...extra});
const status=id=>({id,name:id,source:"test",duration:3});
function strike(h,q,faces,opts={}){
  const attack=resolveStrike(h,{playerCombatPosition:{q:0,r:0},playerConditions:[],playerIsRaging:false,
    enemy:{id:"foe",position:{q,r:0},name:"Foe",ac:14,currentHp:90,temporaryHp:0,conditions:[]},
    slot:0,round:1,edition:"2014",flanking:false,hostiles:[],allies:[],...opts},
    ()=>faces.shift(),false);
  assert.deepEqual(faces,[]);
  return attack;
}
const halfling=armed("Longbow",{race:"Lightfoot Halfling"});
assert.equal(strike(halfling,2,[18,2]).hit,false);
assert.equal(strike(halfling,2,[18,4],{edition:"2024"}).hit,true);
assert.equal(strike(halfling,2,[8,2],{playerConditions:[status("invisible")]}).hit,true);
assert.equal(strike(armed("Lance"),1,[19,2]).hit,false);
assert.equal(strike(armed("Lance"),2,[10,5]).hp,84);
const shield={type:"shield",name:"Shield",equipped:true};
for(const w of ["Greatsword","Hand Crossbow","Lance","Sling"]){
  const h=armed(w,{classFeatures:{feats:["Crossbow Expert"]}});
  h.inventory.push(shield);
  assert.throws(()=>strike(h,1,[]),/Free your other hand/);
}
assert.equal(strike(armed("Longsword"),1,[11,6],{playerConditions:[status("slow")]}).spent,true);
const monk=armed(null,{class:"monk"});
assert.equal(getCharacterCombatStats(monk).attackBonus,7);
assert.equal(strike(monk,1,[7,4]).hp,82);
const defended={id:"foe",name:"Foe",ac:14,conditions:[],currentHp:90,temporaryHp:0,position:{q:1,r:0},resistances:["nonmagical"]};
assert.equal(strike(monk,1,[7,4],{enemy:defended}).hp,82);
assert.equal(strike({...monk,level:5},1,[7,4],{enemy:defended}).hp,86);
const multiclass={...monk,level:12,classFeatures:{classLevels:{monk:2,fighter:10}}};
assert.equal(getCharacterCombatStats(multiclass).damageDice,"1d4");
assert.equal(getCharacterCombatStats({...monk,inventory:[shield]}).damageDice,"1");
assert.equal(getCharacterCombatStats(armed("Quarterstaff",{class:"monk",level:12})).damageDice,"1d8");
assert.equal(getCharacterCombatStats(armed("Shortsword",{class:"monk",level:3})).damageDice,"1d6");
assert.equal(calculateSavingThrow({...monk,level:14},"cha"),5);
assert.equal(calculateSavingThrow({...monk,level:14},"dex"),9);
assert.equal(calculateAC(armed(null,{inventory:[{name:"Plate",type:"armor",baseAC:18,equipped:true}]})),18);
const r=createResolver(()=>10);
assert.equal(r.save("Mara","wis",0,10,[status("slow")]),true);
assert.equal(r.save("Mara","dex",0,10,[status("slow")]),false);
assert.equal(r.save("Mara","dex",0,10,[status("slow")],2),true);
assert.equal(r.deathRoll("Mara",[status("slow")]).total,10);
const faces=[9,3,9],resist=createResolver(()=>faces.shift()),list=[status("resistance_cantrip")];
assert.equal(resist.save("Mara","con",0,12,list),true);
assert.equal(resist.save("Mara","con",0,12,list),false);
assert.equal(faces.length,0);
console.log("2014 heavy weapons, lances, hands, Martial Arts, Ki, Diamond Soul, AC, Slow and Resistance passed");

import {untrainedArmor} from "../shared/combatStats.ts";
const armor=(name,armorType)=>({name,type:"armor",armorType,equipped:true});
const plate=armor("Plate","heavy"),mail=armor("Scale Mail","medium"),leather=armor("Leather","light");
const wearing=(cls,item,props={})=>armed(null,{class:cls,inventory:[item],...props});
assert.equal(untrainedArmor(wearing("wizard",plate)),"Plate");
assert.equal(untrainedArmor(wearing("fighter",plate)),undefined);
assert.equal(untrainedArmor(wearing("cleric",plate,{subclass:"Life Domain"})),undefined);
assert.equal(untrainedArmor(wearing("cleric",plate,{subclass:"light"})),"Plate");
assert.equal(untrainedArmor(wearing("cleric",plate,{subclass:"life"}),"2024"),"Plate");
assert.equal(untrainedArmor(wearing("cleric",plate,{classFeatures:{selectedOptions:{order:"Protector"}}}),"2024"),undefined);
assert.equal(untrainedArmor(wearing("druid",mail),"2024"),"Scale Mail");
assert.equal(untrainedArmor(wearing("druid",mail,{classFeatures:{selectedOptions:{order:"Warden"}}}),"2024"),undefined);
assert.equal(untrainedArmor(wearing("wizard",mail,{subrace:"Mountain Dwarf"})),undefined);
assert.equal(untrainedArmor(wearing("wizard",leather,{classFeatures:{feats:["Lightly Armored"]}})),undefined);
assert.equal(untrainedArmor(wearing("wizard",plate,{classFeatures:{feats:["Heavily Armored"]}})),undefined);
assert.equal(untrainedArmor(wearing("wizard",plate,{proficiencies:{armor:["All Armor"]}})),undefined);
assert.equal(untrainedArmor(wearing("wizard",plate,{classFeatures:{classLevels:{wizard:5,fighter:1}}})),"Plate");
assert.equal(untrainedArmor(wearing("wizard",mail,{classFeatures:{classLevels:{wizard:5,fighter:1}}})),undefined);
assert.equal(untrainedArmor(wearing("bard",mail,{subclass:"valor"})),undefined);
assert.equal(untrainedArmor(wearing("legacy NPC",plate)),undefined);
assert.equal(untrainedArmor({inventory:[plate]}),undefined);
const shieldUser=wearing("wizard",shield);
assert.equal(calculateAC(shieldUser),16);
assert.equal(untrainedArmor(shieldUser),"Shield");
assert.equal(calculateAC(shieldUser,"2024"),14);
assert.equal(untrainedArmor(shieldUser,"2024"),undefined);
assert.equal(untrainedArmor(wearing("bard",shield,{classFeatures:{feats:["Moderately Armored"]}})),undefined);
assert.equal(untrainedArmor(wearing("bard",shield,{proficiencies:{armor:["Shields"]}})),undefined);
const h=armed("Dagger",{class:"wizard"});
h.inventory.push(plate);
assert.equal(strike(h,1,[18,1]).hit,false);
assert.equal(strike(h,1,[12,2],{playerConditions:[status("invisible")]}).hit,true);
const penalties=[status("armor_penalty")];
for(const key of ["str","dex","con","int","wis","cha"]){
  const dice=[18,1],engine=createResolver(()=>dice.shift());
  assert.equal(engine.save("Mara",key,0,12,penalties),key!=="str"&&key!=="dex");
}
console.log("Armor training from class, multiclass, subclass, ancestry, feats and explicit grants passed");

import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
import {approachesFear,observer} from "../server/battleVision.ts";
const floor={"0,0":5,"1,0":5,"2,0":5,"3,0":5,"0,1":5,"1,1":5,"-1,0":5};
function afraid(){
  const actors=[["near",-1],["source",3]].map(([id,q])=>({
    id,currentHp:30,temporaryHp:0,conditions:[],position:{q,r:0}
  }));
  return {id:"test",phase:"player",revision:0,round:1,levels:[6],maxHp:30,position:{q:0,r:0},movement:0,slots:0,
    rules:{edition:"2014",flanking:false,autoDodge:false},
    frame:{hp:30,temp:0,action:false,bonus:false,conditions:[{...status("frightened"),source:"source"}],party:[],enemies:actors},
    monsters:actors.map(a=>({id:a.id,name:a.id,template:"goblin",ac:12,maxHp:30})),
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player",name:"Mara",isActive:true},
      ...actors.map(a=>({id:a.id,type:"enemy",name:a.id,isActive:true}))]}};
}
test("2014 attacks test the fear source separately from the visible target, including after a reload",()=>{
  for(const scenario of ["visible","hidden","expired","defeated","poison","preview"]){
    const b=afraid(),source=b.frame.enemies[1];
    if(["hidden","poison","preview"].includes(scenario))source.conditions=[status("invisibility")];
    if(scenario==="preview")b.rules.edition="2024";
    if(scenario==="poison")b.frame.conditions.push(status("poisoned"));
    if(scenario==="expired")b.frame.conditions[0].duration=0;
    if(scenario==="defeated")source.currentHp=0;
    const restored=JSON.parse(JSON.stringify(b));
    const result=advanceBattle(restored,floor,armed("Dagger"),{kind:"strike",target:"near"},()=>1);
    const attack=result.events.find(e=>e.sides===20);
    assert.equal(attack.faces.length,["visible","poison","preview"].includes(scenario)?2:1,scenario);
    assert.equal(attack.name.includes("frightened"),["visible","preview"].includes(scenario),scenario);
    assert.deepEqual(restored.frame.conditions,b.frame.conditions);
  }
});
test("a hidden fear source still prevents approach without consuming any movement or dice",()=>{
  const b=afraid(),pc=armed("Dagger");
  b.frame.enemies[1].conditions=[status("invisibility")];
  const snapshot=structuredClone(b),noDice=()=>assert.fail("unexpected roll");
  assert.throws(()=>advanceBattle(b,floor,pc,{kind:"move",to:{q:1,r:0}},noDice),/Frightened/);
  assert.deepEqual(b,snapshot);
  b.disengaged=true;
  advanceBattle(b,floor,pc,{kind:"move",to:{q:0,r:1}},noDice);
  assert.equal(b.movement,5);
  assert.equal(approachesFear(b,observer(b),b.position,{q:1,r:1}),true);
  b.frame.conditions[0].duration=0;
  advanceBattle(b,floor,pc,{kind:"move",to:{q:1,r:1}},noDice);
  assert.equal(b.movement,10);
});

test("2014 Halfling Lucky replaces exactly one natural 1 before choosing the attack face",()=>{
  const attack={actor:"Mara",target:"Foe",weapon:"Dagger",ac:12,mods:[],close:true,halflingLucky:true};
  for(const [advantages,disadvantages,dice,faces,kept,index,critical] of [
    [[],[],[1,17],[17],17,0,false],
    [["Advantage"],[],[1,14,20],[20,14],20,0,true],
    [[],["Disadvantage"],[6,1,18],[6,18],6,1,false],
    [["Advantage"],["Disadvantage"],[1,17],[17],17,0,false],
    [[],["Disadvantage"],[1,1,11],[11,1],1,0,false],
    [[],[],[1,1],[1],1,0,false]
  ]){
    const engine=createResolver(()=>dice.shift());
    const result=engine.attack({...attack,advantages,disadvantages});
    const roll=engine.events.find(event=>event.kind==="roll");
    assert.deepEqual(dice,[]);
    assert.deepEqual(roll.faces,faces);
    assert.equal(roll.kept,kept);
    assert.equal(result.critical,critical);
    assert.deepEqual(roll.reroll,{source:"Halfling Lucky",index,from:1,to:faces[index]});
    assert.match(roll.name,/Halfling Lucky/);
  }
  const preview=createResolver(()=>1,{edition:"2024"});
  assert.equal(preview.attack(attack).hit,false);
  assert.equal(preview.events[0].reroll,undefined);
});

test("Inn weapon and spell attacks read Halfling Lucky from the current character sheet",()=>{
  function weapon(race,edition="2014",eligible=true){
    const b=JSON.parse(JSON.stringify(afraid()));
    b.frame.conditions=[];
    b.rules.edition=edition;
    const supplied=eligible?[1,17,3]:[1];
    const hit=advanceBattle(b,floor,armed("Dagger",{race}),{kind:"strike",target:"near"},()=>supplied.shift());
    const roll=hit.events.find(event=>event.kind==="roll"&&event.sides===20);
    assert.deepEqual(supplied,[],race+" "+edition);
    assert.equal(hit.strike.hit,eligible);
    assert.equal(Boolean(roll.reroll),eligible);
  }
  for(const race of ["Halfling","lightfoot_halfling","Halfling (Stout)","Ghostwise Halfling","Mark of Healing Halfling"])
    weapon(race);
  weapon("human","2014",false);
  weapon("lightfoot-halfling","2024",false);

  const b=afraid();
  b.frame.conditions=[];
  const dice=[1,17,4,4];
  const pc=armed(null,{race:"stout-halfling",class:"wizard",int:18,spells:{cantripsKnown:["Shocking Grasp"]}});
  const receipt=advanceBattle(b,floor,pc,{kind:"cast",spell:"Shocking Grasp",tier:0,target:"near"},()=>dice.shift());
  assert.deepEqual(dice,[]);
  assert.equal(receipt.events.find(event=>event.kind==="roll"&&event.sides===20).reroll?.to,17);
  assert.equal(b.frame.enemies[0].currentHp,22);
});
