// node --import tsx tests/innComponents.mjs
import assert from "node:assert/strict";
import {componentFailure,checkComponents,spellComponents} from "../shared/rulesEngine/components.ts";
import {resolveCharacter} from "../shared/rulesEngine/character.ts";
import {castSpell} from "../server/battleSpells.ts";
import {mistyStep,stepSources} from "../server/mistyStep.ts";
import {care} from "../server/innVitals.ts";
import {advanceBattle} from "../server/battleEngine.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";

const blade={id:"s",name:"Sword",type:"weapon",quantity:1,equipped:true};
const shield={id:"h",name:"Shield",type:"shield",quantity:1,equipped:true};
const cleric={id:"c",name:"Eve",class:"cleric",race:"human",level:7,inventory:[blade,shield]};
const b={rules:{edition:"2014"},frame:{conditions:[]}};
const check=(spell,hero=cleric)=>componentFailure(hero,b,spell);
assert.match(check("cure wounds"),/somatic/);
assert.match(check("bless"),/somatic/);
assert.equal(check("healing word"),undefined);
assert.equal(check("bless",{...cleric,inventory:[blade,{...shield,holySymbol:true}]}),undefined);
assert.match(check("cure wounds",{...cleric,inventory:[blade,{...shield,holySymbol:true}]}),/somatic/);
const caster={...cleric,classFeatures:{feats:["War Caster"]}};
assert.equal(check("cure wounds",caster),undefined);
assert.match(check("bless",caster),/access/);
assert.match(check("shield",cleric),/somatic/);
assert.equal(check("shield",caster),undefined);
assert.match(componentFailure({...cleric,inventory:[blade]},{...b,grip:{}},"cure wounds"),/somatic/);
const wizard={...cleric,class:"wizard",int:18,inventory:[],spells:{
  prepared:["Stoneskin","Chromatic Orb","Mage Armor"],slotsMax:{1:4,4:1},slotsUsed:{}}};
assert.equal(checkComponents(wizard,b,"mage armor").legacyPouch,true);
const pouch={name:"Component Pouch",type:"gear",quantity:0};
assert.match(check("mage armor",{...wizard,inventory:[pouch]}),/pouch/);
{
  const full={...wizard,inventory:[blade,shield]};
  const silenced={...b,frame:{conditions:[{id:"silenced",duration:1}]}};
  assert.equal(check("Lightning Lure",full),undefined);
  assert.match(componentFailure(full,silenced,"lightning-lure"),/verbal/);
  assert.equal(componentFailure(full,silenced,"lightning lure",{subtle:true}),undefined);
  const empty={...wizard,inventory:[pouch]};
  assert.match(check("Infestation",empty),/living flea/);
  assert.match(componentFailure(empty,silenced,"Infestation",{subtle:true}),/living flea/);
  assert.equal(check("Infestation",{...wizard,inventory:[pouch,{name:"Living Flea",quantity:1}]}),undefined);
  assert.equal(spellComponents("Infestation").m,"living flea");
  assert.equal(spellComponents("Ice Knife").v,undefined);
  assert.equal(spellComponents("Counterspell").s,true);
}
assert.match(check("mage armor",{...wizard,inventory:[{name:"Holy Symbol",type:"focus"}]}),/pouch/);
assert.equal(check("mage armor",{...wizard,inventory:[{name:"Arcane Focus (Crystal)",quantity:1}]}),undefined);
assert.match(check("chromatic orb",{...wizard,inventory:[{name:"Diamond",value:"49 gp",quantity:2}]}),/50 gp/);
const diamond={name:"Diamond",quantity:1,value:"50 gp"};
assert.equal(check("chromatic orb",{...wizard,inventory:[diamond]}),undefined);
assert.equal(diamond.quantity,1);
assert.match(check("stoneskin",{...wizard,inventory:[{...pouch,quantity:1}]}),/100 gp/);
assert.match(check("circle of death",wizard),/500 gp/);
assert.match(componentFailure(cleric,b,"stoneskin",{subtle:true}),/Free a hand/);
const dust={name:"Diamond Dust",quantity:2,value:100,type:"component"};
wizard.inventory=[dust];
const projected=resolveCharacter(wizard).hero;
assert.deepEqual(projected.inventory,[]);
const battle={rules:{edition:"2014"},position:{q:0,r:0},slots:0,frame:{hp:15,temp:0,action:false,bonus:false,
  conditions:[],party:[],enemies:[]},monsters:[],initiative:{combatants:[{id:"player",name:"Eve",maxHp:20}]}};
const cast=target=>castSpell(battle,projected,{kind:"cast",spell:"Stoneskin",tier:4,target},createResolver(()=>1));
assert.throws(()=>cast("missing"),RangeError);
assert.equal(dust.quantity,2);
assert.deepEqual(wizard.spells.slotsUsed,{});
cast("player");
assert.equal(dust.quantity,1);
assert.equal(projected.spells.slotsUsed[4],1);
assert.throws(()=>cast("player"));
assert.equal(dust.quantity,1);
// A gem-like name on costly gear must not satisfy or consume a material.
for(const name of ["Diamond Ring","Diamond Dust","Diamond Sword"]){
  assert.match(check("chromatic orb",{...wizard,inventory:[{name,value:500,quantity:1}]}),/50 gp/);
}
{
  const pc={...cleric,wis:16,con:12,spells:{prepared:["Cure Wounds","Healing Word"],slotsMax:{1:3},slotsUsed:{}}};
  const field=spell=>care(pc,{hp:2,spent:0},{edition:"2014",action:{kind:"cast",spell,tier:1}},()=>1);
  assert.throws(()=>field("Cure Wounds"),/somatic/);
  assert.deepEqual(pc.spells.slotsUsed,{});
  assert.equal(field("Healing Word").vitals.hp,6);
  pc.classFeatures={feats:["War Caster"]};
  assert.equal(field("Cure Wounds").vitals.hp,6);
  assert.equal(pc.spells.slotsUsed[1],2);
  assert.deepEqual(pc.inventory,[blade,shield]);
}
{
  const pc={...cleric,wis:16,con:12,spells:{prepared:["Shield"],slotsMax:{1:1},slotsUsed:{}}};
  const encounter={id:"shield",revision:0,round:1,phase:"reaction",position:{q:0,r:0},movement:0,maxHp:30,
    rules:{edition:"2014",autoDodge:false,flanking:false},levels:[7],slots:0,partyResources:{},walk:[],
    pending:{attacker:"Goblin",attack:"Scimitar",ac:14,total:16,critical:false,dice:"1d6",damageType:"slashing",shield:1,dodge:false},
    monsters:[{id:"e",template:"goblin",name:"Goblin",ac:12,maxHp:8}],
    frame:{hp:20,temp:0,conditions:[],party:[],bonus:false,action:false,
      enemies:[{id:"e",currentHp:8,temporaryHp:0,conditions:[],position:{q:1,r:0}}]},
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player"},{id:"e",type:"enemy"}]}};
  const react=()=>advanceBattle(encounter,{"0,0":5},pc,{kind:"react",choice:"shield"},()=>assert.fail("Rerolled hit"));
  assert.throws(react,/Shield slot unavailable/);
  assert.ok(encounter.pending);
  assert.deepEqual(pc.spells.slotsUsed,{});
  pc.classFeatures={feats:["War Caster"]};
  react();
  assert.equal(pc.spells.slotsUsed[1],1);
  assert.equal(encounter.reacted,true);
}
{
  const boots={name:"Wayfarer's Boots",id:"base",visibleId:"equipped-copy",quantity:1,equipped:true,
    requiresAttunement:true,attuned:true,modifiers:{grantedSpell:{name:"Misty Step",recharge:"long"}}};
  const pc={...wizard,inventory:[boots,{...boots,visibleId:"spare-copy",equipped:false}]};
  const state={monsters:[],rules:{edition:"2014"},position:{q:0,r:0},frame:{hp:5,party:[],enemies:[],conditions:[]}};
  const use=item=>mistyStep(pc,state,{"1,0":5},{kind:"step",tier:0,item,to:{q:1,r:0}});
  assert.throws(()=>use(boots.name));
  assert.throws(()=>use(boots.id));
  assert.throws(()=>use("spare-copy"));
  use("equipped-copy");
  assert.deepEqual(state.resources.spentItems,["equipped-copy"]);
  assert.deepEqual(stepSources(pc,state),[]);
  assert.deepEqual(pc.spells.slotsUsed,{});
}
console.log("Field healing, Shield, War Caster, component costs and item charge identity passed");
