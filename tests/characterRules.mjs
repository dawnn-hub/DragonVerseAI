// node --import tsx tests/characterRules.mjs
import assert from "node:assert/strict";
import {resolveCharacter,attackCount,fightingStyles,hasProtection} from "../shared/rulesEngine/character.ts";
import {abilityChoices} from "../shared/rulesEngine/abilities.ts";
import {getCharacterCombatStats,calculateAC,calculateSavingThrow} from "../shared/combatStats.ts";
import {advanceBattle} from "../server/battleEngine.ts";
import {command} from "../shared/rulesEngine/battle.ts";
import {stepSources} from "../server/mistyStep.ts";

const sword={id:"s",name:"Greatsword",equipped:true,type:"weapon",damage:"2d6 slashing",magicBonus:1};
const ring={id:"r",name:"Ring of Protection",equipped:true,requiresAttunement:true,attuned:true,acBonus:1,saveBonus:1};
const boots={id:"boots",name:"Boots",equipped:true,requiresAttunement:true,attuned:true,modifiers:{
  speedBonus:5,initiativeAdvantage:true,grantedSpell:{name:"Misty Step",recharge:"long"}}};
const base={id:"one",name:"Hero",race:"half-orc",class:"fighter",subclass:"champion",level:8,
  str:18,dex:12,con:14,int:10,wis:10,cha:8,classFeatures:{fightingStyle:"Great Weapon Fighting"},
  inventory:[sword,ring,boots,{id:"p",name:"Plate",type:"armor",equipped:true}],
  equipment:{mainHandWeapon:"Greatsword",ring1:{...ring}}};
function battle(){
  const enemy={id:"e",name:"Goblin",template:"goblin",ac:12,maxHp:400,resistances:[],immunities:[],vulnerabilities:[]};
  return {id:"b",revision:0,phase:"player",round:1,levels:[8],rules:{edition:"2014",flanking:false,autoDodge:false},
    maxHp:68,monsters:[enemy],position:{q:0,r:0},slots:0,movement:0,sneak:false,
    frame:{hp:50,temp:0,conditions:[],party:[],action:false,bonus:false,
      enemies:[{id:"e",conditions:[],position:{q:1,r:0},currentHp:400,temporaryHp:0}]},
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player",isActive:true,name:"Hero"},
      {id:"e",type:"enemy",name:"Goblin",isActive:true}]}};
}
const terrain={"0,0":5,"1,0":5,"2,0":5,"6,0":5,"7,0":5};
const act=(hero,b,c,die=()=>3)=>advanceBattle(b,terrain,hero,command.parse(c),die);
const ability=name=>({kind:"ability",name});
{
  const h=structuredClone(base),original=structuredClone(h);
  const stats=getCharacterCombatStats(h);
  assert.equal(stats.ac,19);
  assert.equal(stats.savingThrows.str,8);
  assert.equal(stats.attackBonus,8);
  assert.equal(stats.damageBonus,5);
  assert.equal(stats.speed,35);
  assert.equal(resolveCharacter(h).initiativeAdvantage,true);
  assert.deepEqual(h,original);
  h.inventory[1].attuned=false;
  assert.equal(calculateAC(h),18);
  assert.equal(calculateSavingThrow(h,"str"),7);
  h.inventory[1].equipped=false;
  assert.equal(calculateAC(h),18);
  h.inventory.push({name:"Belt",equipped:true,attuned:true,statModifiers:[{stat:"str",value:21}]});
  assert.equal(getCharacterCombatStats(h).attackBonus,9);
  assert.equal(h.str,18);
  h.inventory[0].equipped=false;
  assert.equal(resolveCharacter(h).weapon,null);
}
{
  const hero={...base,classFeatures:{classLevels:{fighter:3,rogue:5},feats:["Alert","Tough"]}};
  const sheet=resolveCharacter(hero);
  assert.equal(sheet.attacks,1);
  assert.equal(sheet.criticalAt,19);
  assert.equal(sheet.sneakDice,3);
  assert.ok(sheet.cunning&&sheet.uncanny);
  assert.equal(getCharacterCombatStats(hero).initiative,6);
  assert.equal(attackCount({...hero,level:10,classFeatures:{classLevels:{fighter:5,ranger:5}}}),2);
  assert.equal(abilityChoices(hero,battle()).find(x=>x.name==="Action Surge").remaining,1);
  const b=battle();
  act(hero,b,ability("Second Wind"),()=>5);
  assert.equal(b.frame.hp,58);
  assert.throws(()=>act(hero,b,ability("Rage")));
}
{
  const b=battle(),strike={kind:"strike",target:"e"};
  const dice=[19,1,2,3,4,5,6,1];
  act(base,b,strike,()=>dice.shift());
  // Champion critical, five weapon dice including Savage Attacks, two single rerolls.
  assert.equal(b.frame.enemies[0].currentHp,400-(6+1+3+4+5+5));
  assert.equal(dice.length,0);
  assert.throws(()=>act(base,b,ability("Action Surge")));
  act(base,b,strike);
  act(base,b,ability("Action Surge"));
  assert.equal(b.slots,0);
  act(base,b,strike);act(base,b,strike);
  assert.throws(()=>act(base,b,strike));
  assert.throws(()=>act(base,b,ability("Action Surge")));
  assert.equal(b.resources.surges,1);
}
{
  const b=battle(),step={kind:"step",item:"boots",tier:0,to:{q:6,r:0}};
  assert.equal(stepSources(base,b).length,1);
  for(const q of [1,3,7])assert.throws(()=>act(base,b,{...step,to:{q,r:0}}));
  assert.equal(b.frame.bonus,false);
  act(base,b,step);
  assert.equal(b.movement,0);
  assert.deepEqual(b.position,step.to);
  assert.equal(b.frame.bonus,true);
  const saved=JSON.parse(JSON.stringify(b));
  saved.frame.bonus=false;
  assert.throws(()=>act(base,saved,{...step,to:{q:0,r:0}}));
  const caster={...base,inventory:[],spells:{prepared:["Misty Step"],slotsMax:{2:1},slotsUsed:{}}};
  act(caster,battle(),{...step,item:undefined,tier:2});
  assert.equal(caster.spells.slotsUsed[2],1);
}
console.log("Character projection, attunement, multiclass limits, Champion, Savage Attacks, fighting style, Action Surge and Misty Step passed");
for(const edition of ["2014","2024"]){
  const b=battle(),hero={...base,class:"paladin",subclass:null,race:"human",classFeatures:{},
    spells:{slotsMax:{1:1,2:1},slotsUsed:{}}};
  b.rules.edition=edition;
  b.monsters[0].template="zombie";
  act(hero,b,{kind:"strike",target:"e"},n=>{assert.equal(n,20);return 20;});
  assert.equal(b.frame.enemies[0].currentHp,400);
  assert.equal(b.smite.choices.find(c=>c.tier===2).dice,"4d8");
  assert.throws(()=>act(hero,b,{kind:"end"}),/Divine Smite/);
  assert.throws(()=>act(hero,b,{kind:"smite",tier:3}),/unavailable/);
  const saved=JSON.parse(JSON.stringify(b));
  act(hero,saved,{kind:"smite",tier:edition==="2014"?2:0},()=>2);
  assert.equal(saved.frame.enemies[0].currentHp,400-8-5-(edition==="2014"?16:12));
  assert.equal(saved.frame.bonus,edition==="2024");
  assert.equal(hero.spells.slotsUsed[2]??0,edition==="2014"?1:0);
  assert.throws(()=>act(hero,saved,{kind:"smite",tier:1}));
  act(hero,b,{kind:"smite",tier:null},()=>2);
  assert.equal(b.frame.enemies[0].currentHp,387);
}
console.log("Divine Smite critical dice, undead, pass, slot use, 2024 bonus action and pending save restoration passed");
{
  const {recoverAbilities}=await import("../shared/rulesEngine/abilities.ts");
  const {attunementLimit}=await import("../shared/rulesEngine/character.ts");
  const used={ki:2,relentless:3,surges:1,wind:true,winds:2,rages:3,lay:4,freeSmite:true,spentItems:["boots"],endurance:true};
  const short=recoverAbilities(used,false,"2024");
  assert.deepEqual(short,{...used,ki:0,relentless:0,surges:0,winds:1,rages:2});
  assert.equal(recoverAbilities(used,false,"2014").winds,0);
  assert.equal(recoverAbilities(used,false,"2014").rages,3);
  assert.deepEqual(recoverAbilities(used,true,"2024"),{ki:0,relentless:0,surges:0,wind:false,winds:0,rages:0,lay:0,freeSmite:false,spentItems:[],endurance:false});
  assert.equal(attunementLimit({class:"artificer",level:18}),6);
  assert.equal(getCharacterCombatStats({...base,str:10}).speed,25);
  assert.equal(resolveCharacter({...base,race:"yuan-ti-pureblood"}).immunities.includes("poison"),true);
  assert.equal(stepSources({...base,race:"gith",subrace:"githyanki",inventory:[]},battle()).length,1);
}
console.log("Rest resources, heavy armor, Artificer attunement and ancestry passed");
for(const edition of ["2014","2024"]){
  const hero={...base,race:"human",class:"barbarian",level:11,inventory:[sword],equipment:{}};
  const b=battle();b.rules.edition=edition;
  const strike={kind:"strike",target:"e"};
  const d20=receipt=>receipt.events.find(e=>e.sides===20);
  act(hero,b,ability("Reckless Attack"));
  assert.equal(b.frame.action,false);
  assert.equal(b.frame.bonus,false);
  assert.equal(d20(act(hero,b,strike)).faces.length,2);
  assert.equal(d20(act(hero,b,strike)).faces.length,2);
  act(hero,b,{kind:"end"});
  assert.equal(d20(act(hero,b,{kind:"advance"})).faces.length,2);
  assert.equal(b.reckless,undefined);
  assert.equal(d20(act(hero,b,strike)).faces.length,1);
  assert.throws(()=>act(hero,b,ability("Reckless Attack")),/first attack/);
  const low=battle();low.rules.edition=edition;
  act(hero,low,ability("Rage"));
  for(const dc of [10,15]){
    low.frame.hp=1;
    act(hero,low,strike);
    act(hero,low,{kind:"end"});
    const result=act(hero,low,{kind:"advance"},n=>Math.min(n,18));
    assert.ok(result.events.some(e=>e.message?.includes("Relentless Rage")&&e.message.includes("DC "+dc)));
    assert.equal(low.frame.hp,edition==="2014"?1:22);
  }
  assert.equal(low.resources.relentless,2);
  const monk={...hero,class:"monk"};
  const m=battle();m.rules.edition=edition;
  act(monk,m,ability("Patient Defense"));
  assert.equal(m.frame.temp,edition==="2014"?0:6);
  assert.equal(m.frame.dodge,true);
  assert.equal(!!m.disengaged,edition==="2024");
  assert.throws(()=>act(monk,m,ability("Step of the Wind")),/spent/);
  assert.equal(m.resources.ki,1);
  const step=battle();step.rules.edition=edition;step.speed=45;
  act(monk,step,ability("Step of the Wind"));
  assert.equal(step.movement,-45);
  assert.equal(!!step.disengaged,edition==="2024");
  const empty=battle();empty.rules.edition=edition;empty.resources={ki:11,wind:false,lay:0,rages:0};
  assert.throws(()=>act(monk,empty,ability("Step of the Wind")),/Rest/);
  if(edition==="2024"){
    act(monk,empty,{kind:"dash",bonus:true});
    assert.equal(empty.movement,-30);
    assert.equal(empty.resources.ki,11);
  }else{
    empty.frame.conditions=["frightened","charmed"].map(id=>({id,name:id,duration:2,source:"boss"}));
    act(monk,empty,ability("Stillness of Mind"));
    assert.equal(empty.frame.conditions.length,1);
    assert.equal(empty.frame.action,true);
  }
}
console.log("Barbarian attack exposure and escalating saves, Monk bonus actions, resources and condition removal passed");

{
  const styles=(cls,level)=>fightingStyles(cls,level).filter(s=>s==="Protection"||s==="Two-Weapon Fighting");
  assert.deepEqual(styles("Fighter",1),["Protection","Two-Weapon Fighting"]);
  assert.deepEqual(styles("Paladin",1),[]);
  assert.deepEqual(styles("paladin",2),["Protection"]);
  assert.deepEqual(styles("Ranger",1),[]);
  assert.deepEqual(styles("ranger",2),["Two-Weapon Fighting"]);
  assert.deepEqual(styles("Cleric",12),[]);
  const shield={id:"ward",name:"Shield",type:"shield",equipped:true};
  const defender={...base,level:1,inventory:[shield],equipment:{},classFeatures:{fightingStyle:"Protection"}};
  const wielding=(patch={})=>hasProtection({...defender,...patch});
  assert.ok(wielding());
  assert.ok(hasProtection(resolveCharacter(defender).hero));
  assert.ok(!wielding({class:"paladin"}));
  assert.ok(wielding({class:"paladin",level:2}));
  assert.ok(!wielding({class:"ranger",level:7}));
  for(const [classLevels,eligible] of [[{bard:7,fighter:1},true],[{bard:6,paladin:2},true],
    [{bard:7,paladin:1},false],[{bard:3,ranger:5},false]]){
    assert.equal(wielding({class:"bard",level:8,classFeatures:{classLevels,fightingStyle:" protection "}}),eligible);
  }
  assert.ok(!wielding({classFeatures:{fightingStyle:"Defense"}}));
  assert.ok(!wielding({classFeatures:{feats:["Protection"]}}));
  assert.ok(wielding({inventory:[],equipment:{offHand:{name:"Shield"}}}));
  assert.ok(wielding({inventory:[{name:"Shield",type:"armor"}],equipment:{equippedShield:"Shield"}}));
  assert.ok(wielding({inventory:[{name:"Ward",armorType:"shield",equippedSlot:"offHand"}]}));
  assert.ok(wielding({inventory:[{name:"Shield +1",type:"armor",equipped:true}]}));
  assert.ok(wielding({inventory:[],equipment:{offHand:{name:"+2 Shield"}}}));
  for(const item of [{...shield,equipped:false},{...shield,quantity:0}]){
    assert.ok(!wielding({inventory:[item],equipment:{offHand:{...shield}}}));
  }
  assert.ok(!wielding({inventory:[{name:"Shield",category:"shield"}]}));
  for(const name of ["Shield of Faith","Shield Guardian","Ring of Mind Shielding","Scroll of Shield",
    "Shield Barding","Arrow Shield Charm","Shield Breaker","Shield Spell"]){
    assert.ok(!wielding({inventory:[{name,equipped:true}]}),name);
  }
  assert.ok(!wielding({inventory:[{name:"Shield",type:"scroll",equipped:true}]}));
  assert.ok(!wielding({inventory:[{...shield,equippedSlot:"back"}]}));
}
console.log("2014 Protection and Two-Weapon Fighting style eligibility, live shields and legacy slots passed");
