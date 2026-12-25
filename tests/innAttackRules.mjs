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
