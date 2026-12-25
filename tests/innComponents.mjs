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

{
  const gem=(value,quantity=1)=>({name:"Diamond",quantity,value});
  const payment=(...inventory)=>checkComponents({...cleric,inventory},b,"Revivify");
  for(const missing of [[],[gem("299.99 gp")],[gem(150),gem(149)],[gem(300,0)],[gem(200,1.5)],
    [gem(-400)],[gem("0.009 gp",40000)],["Diamond Dust","Diamond Ring","Component Pouch","Holy Symbol"]
      .map(name=>({name,value:500,quantity:2}))]){
    const before=structuredClone(missing);
    assert.match(payment(...missing).reason,/diamonds worth 300 gp/);
    assert.deepEqual(missing,before);
  }
  const jewels=[gem(310),gem(160),gem(100,4),gem(75,4),gem(200)];
  const first=payment(...jewels);
  assert.equal(first.diamondGp,300);
  assert.equal(payment(gem(500),gem(160,2),gem(395)).diamondGp,320);
  assert.equal(payment(gem("299.99 gp"),gem("1 cp")).diamondGp,300);
  assert.deepEqual(first.diamonds,[{item:jewels[2],count:1},{item:jewels[4],count:1}]);
  assert.deepEqual(payment(...jewels),first);
  assert.deepEqual(jewels.map(i=>i.quantity),[1,1,4,4,1]);
  const cp=gem("1 cp",1000000);
  assert.deepEqual(payment(cp).diamonds,[{item:cp,count:30000}]);
  const piece=gem(150);
  assert.match(payment(piece,piece).reason,/300 gp/);
  const mixed=[{name:"Diamonds",costValue:20,costUnit:"pp",quantity:1},gem("500 sp",2)];
  assert.deepEqual(payment(...mixed).diamonds,[{item:mixed[0],count:1},{item:mixed[1],count:2}]);
  const full={...caster,inventory:[blade,{...shield,holySymbol:true},gem(500)]};
  assert.match(componentFailure(full,b,"Revivify",{subtle:true}),/Free a hand/);
  assert.deepEqual(checkComponents(cleric,{...b,rules:{edition:"2024"}},"Revivify"),{});
}

import {stampRevival} from "../server/revivalClock.ts";
import {innParty} from "../shared/innParty.ts";
{
  const target="companion-"+innParty(7)[0].id;
  const revive={kind:"cast",spell:"Revivify",tier:3,target};
  for(const mode of ["normal","counter","slow","invalid"]){
    const pc={...cleric,wis:16,con:12,spells:{prepared:["Revivify"],slotsMax:{3:1},slotsUsed:{}},
      inventory:[{name:"Diamond",value:"200 gp",quantity:1},{name:"Diamond",value:"50 gp",quantity:2}]};
    const state={id:"revive",rules:{edition:"2014",autoDodge:false,flanking:false},levels:[7],
      round:1,phase:"player",revision:0,position:{q:0,r:0},movement:0,maxHp:30,slots:0,
      deathSaves:{[target]:{dead:true,stable:false,successes:0,failures:3}},partyResources:{[target]:{used:{}}},
      monsters:[{id:"e",template:mode==="counter"?"mage":"goblin",name:"Enemy",ac:13,maxHp:30}],
      frame:{hp:30,temp:0,action:false,bonus:false,
        conditions:mode==="slow"?[{id:"slow",source:"e",duration:10,name:"Slow"}]:[],
        party:[{id:target,position:{q:0,r:1},currentHp:0,temporaryHp:0,conditions:[]}],
        enemies:[{id:"e",position:{q:1,r:0},currentHp:30,temporaryHp:0,conditions:[]}]},
      initiative:{currentIndex:0,combatants:[{id:"player",type:"player"},{id:target,type:"companion"},{id:"e",type:"enemy"}]}};
    const act=command=>advanceBattle(state,{"0,0":5,"1,0":5,"0,1":5},pc,command,s=>s);
    if(mode==="invalid"){
      assert.throws(()=>act(revive),RangeError);
      assert.deepEqual(pc.inventory.map(i=>i.quantity),[1,2]);
      assert.deepEqual(pc.spells.slotsUsed,{});
      continue;
    }
    stampRevival(state,target);
    const start=act(revive);
    assert.deepEqual(pc.inventory.map(i=>i.quantity),[0,0]);
    assert.deepEqual(pc.spells.slotsUsed,{3:1});
    if(mode==="counter"){
      assert.ok(start.events.some(e=>e.message.includes("Counterspell")));
      assert.equal(state.frame.party[0].currentHp,0);
      assert.ok(state.deathSaves[target].dead);
      continue;
    }
    if(mode==="slow"){
      assert.ok(state.delayedCast);
      assert.equal(state.frame.party[0].currentHp,0);
      state.round++;
      state.frame.action=false;
      delete state.frame.casts;
      const done=act({kind:"completeCast"});
      assert.ok(!done.events.some(e=>e.message.includes("Consumed")));
      assert.deepEqual(pc.inventory.map(i=>i.quantity),[0,0]);
      assert.deepEqual(pc.spells.slotsUsed,{3:1});
    }
    assert.equal(state.frame.party[0].currentHp,1);
  }
}
console.log("Revivify pays whole diamonds once across multiple stacks, Counterspell and Slow, after target validation");
