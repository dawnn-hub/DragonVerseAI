// node --import tsx tests/innSurvival.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
import {INN_BOSSES} from "../shared/innBosses.ts";
import {innParty} from "../shared/innParty.ts";
const map={"0,0":5,"1,0":5,"2,0":5,"3,0":5,"0,1":5,"1,1":5};
const hero={id:"pc",name:"Hero",race:"human",level:8,class:"fighter",str:14,dex:12,con:12,int:10,wis:10,cha:10};
const act=(b,kind,face=1,pc=hero)=>advanceBattle(b,map,pc,typeof kind==="string"?{kind}:kind,n=>Math.min(n,face)).events;
function fixture(template="goblin"){
  const def=INN_BOSSES[template]??{name:"Goblin",ac:12,maxHp:50,resistances:[],immunities:[],vulnerabilities:[]};
  const enemy={id:"e",position:{q:1,r:0},conditions:[],currentHp:def.maxHp,temporaryHp:0};
  return {id:"battle",revision:0,round:1,phase:"player",rules:{edition:"2014",autoDodge:false,flanking:false},
    levels:[8],position:{q:0,r:0},movement:0,slots:0,maxHp:150,monsters:[{id:"e",template,...def}],
    frame:{hp:150,temp:0,action:false,bonus:false,conditions:[],party:[],enemies:[enemy]},partyResources:{},
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player",name:hero.name,initiative:22,isActive:true},
      {id:"e",type:"enemy",name:def.name,initiative:10,isActive:true}]}};
}
function companion(b){
  const npc=innParty(8).find(c=>c.class.toLowerCase()==="fighter"),id="companion-"+npc.id;
  const actor={id,position:{q:0,r:1},conditions:[],temporaryHp:0,currentHp:npc.maxHp};
  b.frame.party.push(actor);
  b.partyResources[id]={used:{}};
  b.initiative.combatants.splice(1,0,{id,type:"companion",initiative:21,isActive:true,name:npc.name});
  return actor;
}
import {defeated,dying} from "../server/firstAid.ts";
const fallen=(successes=0,failures=0,stable=false)=>({successes,failures,stable,dead:false});
function interrupted(amount){
  const b=fixture("troll");
  const ally=companion(b);
  b.frame.hp=2;b.maxHp=10;
  b.phase="reaction";b.initiative.currentIndex=2;
  b.pending={attacker:"Troll",attack:"Bite",dice:String(amount),damageType:"piercing",ac:12,total:18,shield:null,dodge:true,critical:false};
  b.sequence={actor:"e",target:"player",weapons:["Claw"]};
  return {b,ally};
}
test("massive damage on a resumed hit stops an unrolled multiattack even with a living companion",()=>{
  const {b,ally}=interrupted(12);
  const hp=ally.currentHp;
  const events=act(b,{kind:"react",choice:"pass"},20);
  assert.ok(b.deathSaves.player.dead);
  assert.equal(b.phase,"lost");
  assert.equal(b.sequence,undefined);
  assert.equal(b.pending,undefined);
  assert.equal(ally.currentHp,hp);
  assert.ok(!events.some(e=>e.kind==="roll"));
});
test("temporary HP changes the massive damage threshold before death is determined",()=>{
  const {b}=interrupted(12);b.frame.temp=1;
  act(b,{kind:"react",choice:"pass"},10);
  assert.equal(b.frame.temp,0);
  assert.equal(b.deathSaves.player.dead,false);
  assert.equal(b.deathSaves.player.successes,1);
});
test("stability ends the encounter only if no companion can still recover",()=>{
  const b=fixture(),a=companion(b);
  assert.equal(dying(b,a.id),false);
  b.frame.hp=0;a.currentHp=0;
  b.partyResources[a.id].wind=true;
  b.deathSaves={player:fallen(0,0,true),[a.id]:fallen(0,2)};
  assert.equal(defeated(b),false);
  act(b,"end");act(b,"advance",20);
  assert.equal(a.currentHp,1);
  assert.equal(b.deathSaves[a.id],undefined);
  a.currentHp=0;
  for(const saved of [fallen(3),fallen(0,3),fallen(0,0,true)]){
    b.deathSaves[a.id]=saved;
    assert.equal(defeated(b),true);
  }
});
test("universal saving throw gear applies to death saves without ability or proficiency",()=>{
  const b=fixture();
  b.frame.hp=0;
  const pc={...hero,inventory:[{name:"Ring of Protection",id:"r",type:"ring",equipped:true,attuned:true,saveBonus:1}]};
  act(b,"end",9,pc);act(b,"advance",9,pc);
  assert.equal(b.deathSaves.player.successes,1);
});
test("lair damage breaks stability, adds failures and gives unconscious targets no Dexterity roll",()=>{
  const b=fixture("storm-myrmidon"),a=companion(b);
  b.frame.hp=0;a.currentHp=0;a.position={q:-1,r:0};
  b.round=2;b.deathSaves={player:fallen(0,1),[a.id]:fallen(0,0,true)};
  b.initiative.combatants[1].initiative=15;
  const events=act(b,"end",2);
  assert.equal(events.filter(e=>e.message?.includes("automatically fails")).length,2);
  assert.equal(b.deathSaves.player.failures,2);
  assert.deepEqual(b.deathSaves[a.id],fallen(0,1));
});

const frightened=source=>({id:"frightened",name:"Frightened",duration:2,source});
const blind={id:"blinded",name:"Blinded",duration:2,source:"spell"};
test("2014 grapple, escape and shove check fear from each participant's own sight",()=>{
  for(const kind of ["grapple","escape","shove"]){
    for(const blindHero of [true,false]){
      const b=fixture(),enemy=b.frame.enemies[0];
      b.frame.conditions.push(frightened(enemy.id));
      enemy.conditions.push(frightened(hero.id));
      (blindHero?b.frame:enemy).conditions.push({...blind});
      if(kind==="escape")b.frame.conditions.push({id:"grappled",name:"Grappled",duration:-1,source:enemy.id});
      const command=kind==="escape"?{kind}:kind==="grapple"?{kind,target:enemy.id}:{kind,mode:"prone",target:enemy.id};
      const rolls=act(b,command).filter(e=>e.kind==="roll"&&/Athletics|Acrobatics/.test(e.name));
      assert.deepEqual(rolls.map(e=>e.faces.length),blindHero?[1,2]:[2,1]);
      assert.ok(b.frame.conditions.some(c=>c.id==="frightened"));
    }
  }
});

test("2014 first aid uses the healer's sight and still respects poison and 2024 preview",()=>{
  for(const [edition,blinded,poisoned,dice] of [
    ["2014",false,false,2],["2014",true,false,1],["2014",true,true,2],["2024",true,false,2]
  ]){
    const b=fixture(),target=companion(b);
    b.rules.edition=edition;
    target.currentHp=0;
    b.frame.conditions.push(frightened("e"));
    if(blinded)b.frame.conditions.push({...blind});
    if(poisoned)b.frame.conditions.push({id:"poisoned",name:"Poisoned",source:"trap",duration:1});
    const faces=[12,2];
    const {events}=advanceBattle(b,map,hero,{kind:"stabilize",target:target.id},()=>faces.shift());
    assert.equal(events.find(e=>e.kind==="roll"&&e.name.includes("Medicine")).faces.length,dice);
    assert.equal(dying(b,target.id),dice===2);
    assert.ok(b.frame.action);
  }
});

import {createResolver,active} from "../shared/rulesEngine/resolution.ts";
import {deathSave,defenses,hurtHero} from "../server/actorTurns.ts";
import {partySave} from "../server/divineFeatures.ts";
const resistance=(source=hero.id)=>({id:"resistance_cantrip",name:"Resistance",source,duration:10,spellLevel:0});

test("2014 Resistance spends one d4 on a rescuable companion death save across reload",()=>{
  const b=fixture(),a=companion(b);
  a.currentHp=0;
  a.conditions.push(resistance());
  b.frame.focus={spellName:"resistance",spellLevel:0,roundsCast:0};
  b.deathSaves={[a.id]:fallen(2,2)};
  act(b,"end");
  const copy=JSON.parse(JSON.stringify(b));
  const resolve=battle=>{
    const faces=[6,4];
    const result=advanceBattle(battle,map,hero,{kind:"advance"},()=>faces.shift());
    assert.deepEqual(faces,[]);
    assert.deepEqual(battle.deathSaves[a.id],fallen(0,0,true));
    assert.ok(!active(battle.frame.party[0].conditions).has("resistance_cantrip"));
    return result.events;
  };
  const events=resolve(copy);
  assert.deepEqual(events,resolve(b));
  assert.deepEqual(events.filter(e=>e.kind==="roll").map(e=>e.sides),[20,4]);
});

test("death save modifiers precede Resistance, and natural outcomes never spend it",()=>{
  for(const [face,gear,expected,dice] of [
    [1,7,fallen(0,2),[20]], [20,0,undefined,[20]], [5,0,fallen(0,1),[20]],
    [9,1,fallen(1),[20]], [5,1,fallen(1),[20,4]], [6,0,fallen(0,1),[20,4]]
  ]){
    const b=fixture();
    b.frame.hp=0;
    b.frame.conditions.push(resistance("ally"));
    const pc={...hero,inventory:gear?[{name:"Test Ring",id:"r",type:"ring",equipped:true,attuned:true,saveBonus:gear}]:[]};
    const r=createResolver(s=>s===20?face:gear?4:1);
    assert.equal(deathSave(b,"player",r,pc),face===20);
    assert.deepEqual(b.deathSaves.player,expected);
    assert.deepEqual(r.events.filter(e=>e.kind==="roll").map(e=>e.sides),dice);
    assert.equal(active(b.frame.conditions).has("resistance_cantrip"),dice.length===1);
  }
});

test("2014 Halfling Lucky uses the replacement face for death saves after reload",()=>{
  for(const [id,race,edition,dice,expected] of [
    ["player","Ghostwise Halfling","2014",[1,20],undefined],
    ["player","Halfling","2014",[1,1],fallen(0,2)],
    ["player","Halfling","2014",[1,10],fallen(1)],
    ["player","Halfling","2014",[1,4],fallen(0,1)],
    ["player","Human","2014",[1],fallen(0,2)],
    ["player","Halfling","2024",[1],fallen(0,2)],
    ["companion-pip-nimblefingers","Human","2014",[1,20],undefined]
  ]){
    const b=fixture();
    if(id==="player"){
      b.frame.hp=0;
      b.frame.conditions.push(resistance("ally"));
    }else{
      b.frame.party.push({id,position:{q:0,r:1},currentHp:0,temporaryHp:0,conditions:[resistance("ally")]});
      b.initiative.combatants.push({id,type:"companion",name:"Pip",initiative:3,isActive:true});
    }
    b.rules.edition=edition;
    const resolve=loaded=>{
      const queue=[...dice],r=createResolver(()=>queue.shift(),{edition});
      assert.equal(deathSave(loaded,id,r,{...hero,race}),!expected);
      assert.deepEqual(loaded.deathSaves[id],expected);
      assert.deepEqual(queue,[]);
      assert.equal(r.events[0].reroll?.to,dice[1]);
      const conditions=id==="player"?loaded.frame.conditions:loaded.frame.party[0].conditions;
      assert.ok(active(conditions).has("resistance_cantrip"));
      return r.events;
    };
    assert.deepEqual(resolve(JSON.parse(JSON.stringify(b))),resolve(b));
  }
});

test("a 2014 halfling hero can keep concentration through a natural 1",()=>{
  for(const [edition,race,dice,concentrates] of [
    ["2014","Halfling",[1,14],true],["2014","Human",[1],false],["2024","Halfling",[1],false]
  ]){
    const b=fixture();
    b.rules.edition=edition;
    b.frame.focus={spellName:"bless",spellLevel:1,roundsCast:0};
    const queue=[...dice],r=createResolver(()=>queue.shift(),{edition});
    hurtHero(b,{...hero,race},{attack:"Hit",dice:"10",damageType:"fire",critical:false},false,r);
    assert.equal(b.frame.hp,140);
    assert.equal(!!b.frame.focus,concentrates);
    assert.equal(r.events.find(e=>e.sides===20).reroll?.to,dice[1]);
    assert.deepEqual(queue,[]);
  }
});

test("a halfling's Medicine check can stabilize a downed companion through the Inn command",()=>{
  const b=fixture(),target=companion(b);
  target.currentHp=0;
  const dice=[1,14];
  const {events}=advanceBattle(b,map,{...hero,race:"Halfling"},{kind:"stabilize",target:target.id},()=>dice.shift());
  assert.equal(b.deathSaves[target.id].stable,true);
  assert.equal(b.frame.action,true);
  assert.equal(events.find(e=>e.kind==="roll").reroll?.to,14);
  assert.deepEqual(dice,[]);
});

test("Aura of Protection precedes Resistance which precedes Bardic Inspiration on death saves",()=>{
  for(const face of [6,8,1]){
    const b=fixture(),a=companion(b);
    a.currentHp=0;
    a.conditions.push(resistance(),{id:"bardic_inspiration",duration:5,source:"bard"});
    b.effects={["inspire:"+a.id]:6};
    const r=createResolver(s=>s===20?face:1);
    deathSave(b,a.id,r,{...hero,class:"paladin",cha:14});
    const dice=r.events.filter(e=>e.kind==="roll").map(e=>e.sides);
    assert.deepEqual(dice,face===6?[20,4,6]:[20]);
    assert.deepEqual(b.deathSaves[a.id],face===1?fallen(0,2):fallen(1));
  }
});

test("Resistance on a projected save expires before damage can demand another concentration roll",()=>{
  const b=fixture(),f=b.frame;
  f.conditions.push(resistance());
  f.focus={spellName:"resistance",spellLevel:0,roundsCast:0};
  const faces=[9,1];
  const r=createResolver(()=>faces.shift());
  assert.ok(partySave(b,hero,r,"player","Blast","dex",0,10,defenses(b,hero)));
  assert.ok(!active(f.conditions).has("resistance_cantrip"));
  hurtHero(b,hero,{attack:"Blast",dice:"10",damageType:"fire",critical:false},false,r,true);
  assert.equal(f.hp,145);
  assert.equal(f.focus,undefined);
  assert.deepEqual(r.events.filter(e=>e.kind==="roll").map(e=>e.sides),[20,4]);
  assert.equal(createResolver(()=>9).save("Hero","con",0,10,defenses(b,hero)),false);
});

import {featureOptions,innMenu} from "../server/innFeatures.ts";
function rescue(){
  const b=fixture(),a=companion(b);
  a.currentHp=0;
  a.conditions.push({id:"prone",source:"fall",duration:-1});
  b.deathSaves={[a.id]:fallen(1,2)};
  const pc={...hero,class:"cleric",spells:{cantripsKnown:[{name:"Spare the Dying"}],slotsUsed:{}}};
  const c={kind:"feature",id:"divine:spare:"+a.id};
  return {b,a,pc,c};
}
test("Spare the Dying menu uses the sheet, spends an action and stabilizes without a Medicine roll or healing",()=>{
  const {b,a,pc,c}=rescue();
  const menu=featureOptions(pc,b).find(o=>o.id===c.id);
  assert.equal(menu.cost,"Action");
  assert.equal(menu.reason,undefined);
  const {events}=advanceBattle(b,map,pc,c,()=>assert.fail("unnecessary roll"));
  assert.ok(events.some(e=>e.message?.includes("stable at 0 HP")));
  assert.deepEqual(b.deathSaves[a.id],fallen(0,0,true));
  assert.equal(a.currentHp,0);
  assert.ok(a.conditions.some(e=>e.id==="prone"));
  assert.equal(b.frame.action,true);
  assert.deepEqual(pc.spells.slotsUsed,{});
  assert.ok(!b.features.some(o=>o.id===c.id));
});
test("Spare the Dying rejects stale or forged targets, silence, range, spent actions and preview without cost",()=>{
  for(const change of [
    ({a})=>a.currentHp=1,({a})=>a.position={q:3,r:0},({b,a})=>b.deathSaves[a.id]=fallen(0,3),
    ({pc})=>pc.spells.cantripsKnown=[],({b})=>b.frame.action=true,({b})=>b.rules.edition="2024",
    ({b})=>b.frame.conditions.push({id:"silenced",source:"enemy",duration:2}),({c})=>c.id+="stale"
  ]){
    const s=rescue();
    change(s);
    const before=structuredClone(s.b);
    assert.throws(()=>act(s.b,s.c,1,s.pc),RangeError);
    assert.deepEqual(s.b,before);
  }
});

import {care} from "../server/innVitals.ts";
import {command} from "../shared/rulesEngine/battle.ts";
import {recoverAbilities} from "../shared/rulesEngine/abilities.ts";
const lifeCleric=(level=8)=>({...hero,class:"cleric",subclass:"Life Domain",level,wis:16,
  spells:{prepared:["Cure Wounds","Mass Healing Word"],slotsUsed:{},slotsMax:{1:2,2:3,3:1}},
  inventory:[{name:"Holy Symbol",quantity:1}]});
function patient(){
  const b=fixture(),a=companion(b);
  b.frame.hp=10;
  b.initiative.combatants[0].maxHp=b.maxHp;
  b.initiative.combatants[1].maxHp=a.currentHp;
  a.currentHp=0;
  b.deathSaves={[a.id]:fallen(0,2)};
  return {b,a};
}
const cure=(target,tier=2)=>({kind:"cast",spell:"Cure Wounds",tier,target});
test("Life Domain uses actual cleric levels, spent tier and a single Blessed Healer recovery per cast",()=>{
  for(const level of [1,6,17]){
    const {a,b}=patient(),pc=lifeCleric(level);
    const tier=level===1?1:2;
    const events=advanceBattle(b,map,pc,cure(a.id,tier),()=>level===17?assert.fail("Supreme Healing cannot roll"):1).events;
    assert.equal(a.currentHp,(level===17?8:1)*tier+3+2+tier);
    assert.equal(b.frame.hp,level<6?10:14);
    assert.equal(!!b.deathSaves[a.id],false);
    assert.equal(pc.spells.slotsUsed[tier],1);
    assert.equal(events.filter(e=>e.message?.includes("Supreme Healing")).length,Number(level===17));
  }
  const {a,b}=patient(),pc=lifeCleric();
  const second=companion(b);
  second.id="second";
  const info=b.initiative.combatants[1];
  info.id=second.id;info.maxHp=second.currentHp;
  second.currentHp=1;
  const events=act(b,{...cure(a.id,3),spell:"Mass Healing Word"},1,pc);
  assert.equal(a.currentHp,9);
  assert.equal(second.currentHp,10);
  assert.equal(b.frame.hp,10+9+5);
  assert.equal(events.filter(e=>e.message?.includes("Blessed Healer")).length,1);
});
test("a Life cleric dip improves field healing without borrowing total level or granting 2024 benefits",()=>{
  for(const [cls,edition,expected] of [["life","2014",7],["light","2014",4],["life","2024",5]]){
    const pc={...lifeCleric(17),class:"wizard",subclass:"abjuration",
      classFeatures:{classLevels:{wizard:16,cleric:1},subclasses:{cleric:cls}}};
    const {vitals}=care(pc,{hp:2,spent:0},{action:{kind:"cast",spell:"Cure Wounds",tier:1},edition},()=>1);
    assert.equal(vitals.hp,2+expected);
    assert.equal(pc.spells.slotsUsed[1],1);
  }
});
const distribute=(...pairs)=>command.parse({kind:"feature",id:"divine:preserveLife",
  allocation:pairs.map(([target,amount])=>({target,amount}))});
test("Preserve Life splits one 2014 Channel Divinity, clears death saves, survives reload and resets on a short rest",()=>{
  const {b,a}=patient(),pc=lifeCleric(2);
  const option=()=>featureOptions(pc,b).find(o=>o.id==="divine:preserveLife");
  assert.equal(option().preserveLife.pool,10);
  assert.equal(option().reason,undefined);
  const cmd=distribute(["player",7],[a.id,3]),copy=structuredClone(b);
  const events=act(b,cmd,1,pc);
  assert.deepEqual(act(copy,cmd,1,pc),events);
  assert.equal(b.frame.hp,17);
  assert.equal(a.currentHp,3);
  assert.equal(b.frame.action,true);
  assert.equal(b.resources.features.channelDivinity,1);
  assert.deepEqual(pc.spells.slotsUsed,{});
  assert.ok(!b.deathSaves[a.id]);
  b.frame.action=false;
  assert.match(option().reason,/Rest/);
  assert.throws(()=>act(b,cmd,1,pc),/Rest/);
  b.resources=recoverAbilities(b.resources,false,"2014");
  assert.equal(option().reason,undefined);
});
test("Preserve Life rejects stale or oversized allocations, missing symbols, dead allies and unsupported sheets atomically",()=>{
  for(const scenario of ["total","duplicate","half","range","dead","empty","hands","other","preview","spent","invalid"]){
    const {b,a}=patient(),pc=lifeCleric(2);
    let cmd=distribute(["player",2],[a.id,2]);
    if(scenario==="total")cmd=distribute([a.id,6],["player",5]);
    if(scenario==="duplicate")cmd=distribute([a.id,2],[a.id,2]);
    if(scenario==="half"){b.maxHp=23;b.frame.hp=10;}
    if(scenario==="range")a.position={q:7,r:0};
    if(scenario==="dead")b.deathSaves[a.id]=fallen(0,3);
    if(scenario==="empty")pc.inventory[0].quantity=0;
    if(scenario==="hands")pc.equipment={mainHand:{name:"Mace",type:"weapon"},offHand:{name:"Shield",type:"shield"}};
    if(scenario==="other")pc.subclass="Light Domain";
    if(scenario==="preview")b.rules.edition="2024";
    if(scenario==="spent")b.frame.action=true;
    if(scenario==="invalid")cmd.id="divine:channelDivinity";
    const before=structuredClone(b);
    assert.throws(()=>act(b,cmd,1,pc),RangeError,scenario);
    assert.deepEqual(b,before);
  }
});

test("Preserve Life shares Turn Undead uses at cleric 2, 6 and 18 and refreshes after either rest",()=>{
  for(const [level,limit] of [[2,1],[6,2],[18,3]]){
    const {b}=patient(),pc=lifeCleric(level);
    b.monsters[0].template="zombie";
    const options=()=>featureOptions(pc,b);
    const turn="divine:channelDivinity",preserve="divine:preserveLife";
    const command=distribute(["player",1]);
    act(b,{kind:"feature",id:turn},20,pc);
    for(let i=1;i<limit;i++){
      b.frame.action=false;
      act(b,command,1,pc);
    }
    b.frame.action=false;
    assert.equal(b.resources.features.channelDivinity,limit);
    for(const id of [turn,preserve])assert.match(options().find(o=>o.id===id).reason,/Rest/);
    const used=structuredClone(b.resources);
    for(const long of [true,false]){
      b.resources=recoverAbilities(used,long,"2014");
      assert.equal(b.resources.features.channelDivinity,undefined);
      for(const id of [turn,preserve])assert.equal(options().find(o=>o.id===id).reason,undefined);
    }
  }
});
test("2014 field healing upcasts Supreme Healing without rolling or granting Blessed Healer for self",()=>{
  const pc=lifeCleric(17);
  const receipt=care(pc,{hp:1,spent:0},{edition:"2014",action:{kind:"cast",spell:"Cure Wounds",tier:3}},
    ()=>assert.fail("No die for maximum healing"));
  assert.equal(receipt.vitals.hp,1+24+3+5);
  assert.deepEqual(pc.spells.slotsUsed,{3:1});
  assert.ok(!receipt.events.some(e=>e.message?.includes("Blessed Healer")));
});
test("a held Cure Wounds applies Life Domain only on release, including after a saved interrupt",()=>{
  const {b,a}=patient(),pc=lifeCleric(8);
  a.currentHp=1;
  delete b.deathSaves;
  a.position={q:1,r:0};
  b.frame.enemies[0].position={q:2,r:0};
  b.initiative.combatants.push(b.initiative.combatants.splice(1,1)[0]);
  act(b,{kind:"readySpell",trigger:"allyHit",spell:"Cure Wounds",tier:2,range:5},1,pc);
  assert.equal(b.frame.hp,10);
  assert.equal(a.currentHp,1);
  b.effects={hidden:20};
  act(b,"end",1,pc);
  act(b,"advance",19,pc);
  assert.equal(b.opportunity?.healing,"allyHit");
  const copy=JSON.parse(JSON.stringify(b));
  act(copy,{kind:"opportunity",choice:"strike"},1,pc);
  assert.equal(copy.frame.party[0].currentHp,2+3+4);
  assert.equal(copy.frame.hp,14);
  assert.deepEqual(pc.spells.slotsUsed,{2:1});
});

import {lifeSpellSource,withLifeSpells} from "../shared/rulesEngine/lifeSpells.ts";
import {readyOptions} from "../server/readiedSpell.ts";
test("Life Domain adds only implemented 2014 spells at cleric thresholds without editing the prepared list",()=>{
  const prepared=["Guiding Bolt","cure-wounds","Cure Wounds"];
  for(const [level,count] of [[1,2],[2,2],[3,3],[4,3],[5,3],[6,3],[7,3],[8,3],[9,4],[20,4]]){
    const pc=lifeCleric(level);
    const book=withLifeSpells(pc,prepared,"2014");
    assert.deepEqual(book,["Guiding Bolt","Cure Wounds","Bless","Lesser Restoration","Mass Cure Wounds"].slice(0,count+1));
    assert.deepEqual(withLifeSpells(pc,[...prepared,"Spiritual Weapon","Beacon of Hope","Death Ward"],"2014"),book);
    assert.equal(lifeSpellSource(pc,"Spiritual Weapon","2014"),level>=3?"cleric":undefined);
    assert.equal(lifeSpellSource(pc,"Beacon of Hope","2014"),level>=5?"cleric":undefined);
    assert.equal(lifeSpellSource(pc,"Death Ward","2014"),level>=7?"cleric":undefined);
    assert.equal(lifeSpellSource(pc,"MASS_CURE_WOUNDS","2014"),level>=9?"cleric":undefined);
    assert.deepEqual(withLifeSpells(pc,prepared,"2024"),prepared);
    assert.deepEqual(withLifeSpells({...pc,subclass:"Light Domain"},prepared,"2014"),prepared);
  }
  assert.deepEqual(prepared,["Guiding Bolt","cure-wounds","Cure Wounds"]);
});
test("a Life dip grants Wisdom-based Cure Wounds to the Inn and Ready without displacing bard preparations",()=>{
  const {b,a}=patient();
  const pc={...lifeCleric(9),class:"bard",subclass:"Lore",cha:10,
    classFeatures:{classLevels:{bard:8,cleric:1},subclasses:{cleric:"life"}},
    spells:{prepared:["Healing Word"],known:[{name:"Cure Wounds",sourceClass:"bard"}],slotsUsed:{}}};
  const original=structuredClone(pc);
  assert.ok(readyOptions(pc,b).some(o=>o.spell==="cure wounds"&&o.tier===1));
  assert.deepEqual(pc,original);
  assert.throws(()=>act(b,{...cure(a.id,5),spell:"Mass Cure Wounds"},1,pc));
  assert.throws(()=>act(b,{...cure(a.id,2),spell:"Lesser Restoration"},1,pc));
  assert.deepEqual(pc.spells.slotsUsed,{});
  act(b,cure(a.id,1),1,pc);
  assert.equal(a.currentHp,7);
  assert.deepEqual(pc.spells.prepared,original.spells.prepared);
  assert.deepEqual(pc.spells.known,original.spells.known);
  assert.deepEqual(pc.spells.slotsUsed,{1:1});
  const again=patient();
  pc.spells.prepared=[{name:"Cure Wounds",sourceClass:"bard"}];
  act(again.b,cure(again.a.id,1),1,pc);
  assert.equal(again.a.currentHp,4);
});
test("domain access is re-evaluated after a sheet change and cannot grant free slots or new preview spells",()=>{
  for(const mode of ["ready","spent","changed","preview","bless","mass"]){
    const {b,a}=patient(),pc=lifeCleric(9);
    pc.spells={prepared:[],slotsMax:{1:1,5:1},slotsUsed:{}};
    if(mode==="ready"){
      act(b,{kind:"readySpell",spell:"Cure Wounds",tier:1,range:5},1,pc);
      assert.equal(b.ready.source,"cleric");
      assert.equal(pc.spells.slotsUsed[1],1);
    }else if(mode==="bless"){
      act(b,{...cure("player",1),spell:"Bless"},1,pc);
      assert.equal(b.frame.focus.spellName,"bless");
      assert.equal(pc.spells.slotsUsed[1],1);
    }else if(mode==="mass"){
      act(b,{...cure(a.id,5),spell:"Mass Cure Wounds"},1,pc);
      assert.equal(a.currentHp,13);
      assert.equal(pc.spells.slotsUsed[5],1);
    }else{
      if(mode==="spent")pc.spells.slotsUsed[1]=1;
      if(mode==="changed")pc.subclass="Light Domain";
      if(mode==="preview")b.rules.edition="2024";
      const before=structuredClone(pc);
      assert.throws(()=>act(b,cure(a.id,1),1,pc));
      assert.deepEqual(pc,before);
      assert.equal(b.frame.action,false);
    }
    assert.deepEqual(pc.spells.prepared,[]);
  }
});

import {monsterAttack} from "../server/actorTurns.ts";
import {applyEnemySpell} from "../server/enemySpells.ts";
import {friendlyArea} from "../server/areaDamage.ts";
import {getSpellEffect} from "../shared/spellcasting.ts";
const deathWard=()=>({id:"death_ward",name:"Death Ward",duration:4800,source:hero.id,spellLevel:4});
const warded=a=>active(a.conditions).has("death_ward");
const deal=(b,amount,pc=hero,r=createResolver(()=>1))=>{
  hurtHero(b,pc,{attack:"Blast",dice:String(amount),damageType:"force",critical:false},false,r);
  return r.events;
};

test("Death Ward waits for actual HP loss, then prevents massive damage before either Relentless feature",()=>{
  const pc={...hero,class:"barbarian",level:11,race:"half-orc"};
  const b=fixture(),f=b.frame;
  f.hp=4;f.raging=true;f.temp=10;
  f.conditions.push(deathWard());
  deal(b,8,pc);
  assert.deepEqual([f.hp,f.temp,warded(f)],[4,2,true]);
  deal(b,5,pc);
  assert.deepEqual([f.hp,f.temp,warded(f)],[1,0,true]);
  const saved=JSON.parse(JSON.stringify(b));
  const events=deal(saved,250,pc,createResolver(()=>assert.fail("No Relentless Rage save")));
  assert.equal(events.filter(e=>e.message?.includes("Death Ward")).length,1);
  assert.equal(saved.frame.hp,1);
  assert.ok(!warded(saved.frame));
  assert.ok(saved.frame.raging);
  assert.ok(!saved.resources?.endurance&&!saved.resources?.relentless);
  assert.ok(!saved.deathSaves?.player);
  deal(saved,1,pc);
  assert.ok(saved.resources.endurance);
  assert.equal(saved.frame.hp,1);
  deal(saved,1,pc);
  assert.equal(saved.resources.relentless,1);
});
test("A warded beast stays in Wild Shape at one HP but concentration uses the full damage taken",()=>{
  const b=fixture(),f=b.frame;
  b.wild={hp:34,maxHp:40,form:"wolf",saves:{con:1},speed:30};
  b.maxHp=11;f.hp=5;
  f.conditions.push(deathWard());
  f.focus={spellName:"blur",spellLevel:2,roundsCast:1};
  deal(b,40,hero,createResolver(()=>12));
  assert.equal(f.hp,1);
  assert.equal(b.wild.hp,34);
  assert.ok(!warded(f));
  assert.equal(f.focus,undefined);
  deal(b,3);
  assert.equal(f.hp,32);
  assert.equal(b.wild,undefined);
});
test("Death Ward does not spend on a blocked hit, existing zero, or legacy or expired status",()=>{
  const {b}=interrupted(20);
  b.pending.shield=1;b.pending.total=12;b.pending.ac=11;
  b.frame.conditions.push(deathWard());
  delete b.sequence;
  const wizard={...hero,class:"wizard",spells:{prepared:["Shield"],slotsMax:{1:1},slotsUsed:{}}};
  act(b,{kind:"react",choice:"shield"},1,wizard);
  assert.equal(b.frame.hp,2);
  assert.ok(warded(b.frame));
  for(const mode of ["zero","expired","missingTier","preview"]){
    const fresh=fixture(),ward=deathWard();
    if(mode==="preview")fresh.rules.edition="2024";
    if(mode==="expired")ward.duration=0;
    if(mode==="missingTier")delete ward.spellLevel;
    fresh.frame.hp=mode==="zero"?0:4;
    fresh.frame.conditions.push(ward);
    const events=deal(fresh,5);
    assert.equal(fresh.frame.hp,0);
    assert.equal(fresh.deathSaves.player.failures,mode==="zero"?1:0);
    assert.ok(!events.some(e=>e.message?.includes("Death Ward")));
  }
});
test("Shared area and lair damage resolve separate Death Wards for hero and recruit",()=>{
  for(const lair of [false,true]){
    const b=fixture(lair?"storm-myrmidon":"goblin"),a=companion(b);
    b.frame.hp=a.currentHp=1;
    b.frame.conditions.push(deathWard());
    a.conditions.push(deathWard());
    if(lair){
      b.round=2;
      b.initiative.combatants[1].initiative=15;
      a.position={q:-1,r:0};
      act(b,"end",2);
    }else friendlyArea(b,hero,createResolver(()=>1),getSpellEffect("Fireball"),34,20,"Fireball",b.position,()=>true);
    assert.deepEqual([b.frame.hp,a.currentHp],[1,1]);
    assert.ok(!warded(a)&&!warded(b.frame));
    assert.ok(!b.deathSaves?.player&&!b.deathSaves?.[a.id]);
  }
});
test("Death Ward on a recruit survives absorption and stops exactly one lethal dart",()=>{
  const b=fixture(),a=companion(b),r=createResolver(()=>1);
  a.currentHp=2;a.temporaryHp=2;a.conditions.push(deathWard());
  applyEnemySpell(b,hero,b.frame.enemies[0],{spell:"Magic Missile",tier:1,target:a.id},r);
  assert.equal(a.temporaryHp,0);
  assert.equal(a.currentHp,0);
  assert.ok(!warded(a));
  assert.deepEqual(b.deathSaves[a.id],fallen());
  assert.equal(r.events.filter(e=>e.message?.includes("Death Ward")).length,1);
});
test("A recruit surviving an otherwise lethal ghoul hit is still subject to the claws",()=>{
  const b=fixture("ghoul"),a=companion(b);
  a.currentHp=1;a.conditions.push(deathWard());
  monsterAttack(b,hero,b.frame.enemies[0],a,{name:"Claws",toHit:20,range:{type:"melee",normal:5},
    damage:"200",damageType:"slashing"},createResolver(()=>2));
  assert.equal(a.currentHp,1);
  assert.ok(!warded(a));
  assert.ok(active(a.conditions).has("paralyzed"));
});
test("Death Ward negates a lethal Power Word Kill without changing HP and leaves a harmless word alone",()=>{
  for(const hp of [100,101]){
    const b=fixture(),foe=b.frame.enemies[0];
    foe.currentHp=hp;
    foe.conditions.push(deathWard());
    const pc={...hero,class:"warlock",level:17,inventory:[],spells:{slotsUsed:{}},
      classFeatures:{selectedOptions:{mysticArcanum9:"Power Word Kill"}}};
    act(b,{kind:"feature",id:"arcane:arcanum:9:0"},1,pc);
    assert.equal(foe.currentHp,hp);
    assert.equal(warded(foe),hp>100);
    assert.ok(b.frame.action);
    assert.equal(b.resources.features["arcane:arcanum:9"],1);
  }
});
test("A ward shields an undead target from a lethal channel but never refunds the cleric's use",()=>{
  const b=fixture("zombie"),enemy=b.frame.enemies[0];
  const pc={...hero,class:"cleric",wis:18};
  enemy.conditions.push(deathWard());
  const events=act(b,{kind:"feature",id:"divine:channelDivinity"},1,pc);
  assert.equal(enemy.currentHp,50);
  assert.ok(!warded(enemy));
  assert.ok(events.some(e=>e.message?.includes("Destroy Undead negated")));
  assert.equal(b.resources.features.channelDivinity,1);
});

const beacon=()=>({id:"beacon_of_hope",name:"Beacon of Hope",duration:10,spellLevel:3,source:hero.id});
const light=(...targets)=>({kind:"cast",spell:"Beacon of Hope",tier:3,target:targets[0],targets});
test("Beacon of Hope links only selected allies, costs one slot and ends on concentration loss after reload",()=>{
  const {b,a}=patient(),pc=lifeCleric(5);
  const before=structuredClone(pc.spells.prepared);
  act(b,light(a.id),1,pc);
  assert.equal(b.frame.focus.spellName,"beacon of hope");
  assert.equal(b.frame.focus.spellLevel,3);
  assert.equal(b.frame.action,true);
  assert.ok(active(a.conditions).has("beacon_of_hope"));
  assert.ok(!active(b.frame.conditions).has("beacon_of_hope"));
  assert.equal(a.conditions.find(c=>c.id==="beacon_of_hope").duration,10);
  assert.deepEqual(pc.spells.slotsUsed,{3:1});
  assert.deepEqual(pc.spells.prepared,before);
  const serialized=JSON.parse(JSON.stringify(b));
  for(const state of [b,serialized]){
    const r=createResolver(()=>1);
    hurtHero(state,pc,{attack:"Arrow",dice:"4",damageType:"piercing",critical:false},false,r);
    assert.equal(state.frame.hp,6);
    assert.ok(r.events.some(e=>e.kind==="roll"&&e.sides===20));
    assert.equal(state.frame.focus,undefined);
    assert.ok(!active(state.frame.party[0].conditions).has("beacon_of_hope"));
  }
});
test("Beacon of Hope rechecks every recipient before payment and honors manual dismissal",()=>{
  const {b,a}=patient(),pc=lifeCleric(5);
  for(const cmd of [light("player",a.id,a.id),light("player","bogus"),light("player","e")])
    assert.throws(()=>act(b,cmd,1,pc));
  a.position={q:7,r:0};
  assert.throws(()=>act(b,light("player",a.id),1,pc));
  a.position={q:6,r:0};
  assert.deepEqual(pc.spells.slotsUsed,{});
  assert.equal(b.frame.action,false);
  act(b,light("player",a.id),1,pc);
  assert.ok([b.frame,a].every(x=>active(x.conditions).has("beacon_of_hope")));
  act(b,"dropFocus",1,pc);
  assert.ok([b.frame,a].every(x=>!active(x.conditions).has("beacon_of_hope")));
  assert.deepEqual(pc.spells.slotsUsed,{3:1});
  const preview=fixture();
  preview.rules.edition="2024";
  assert.throws(()=>act(preview,light("player"),1,{...pc,spells:{prepared:["Beacon of Hope"],slotsMax:{3:1}}}));
});
test("Beacon grants exactly one advantage on Wisdom and death saves, including natural 20 revival",()=>{
  const list=[beacon(),beacon()];
  const die=[2,17,2,1,20];
  const r=createResolver(()=>die.shift());
  assert.equal(r.save("Fear","wis",0,15,list),true);
  const both=createResolver(()=>2);
  both.save("Fear","wis",0,15,list,0,"Brave");
  assert.deepEqual(both.events.find(e=>e.kind==="roll").faces,[2,2]);
  assert.equal(r.save("Poison","con",0,15,list),false);
  const {b,a}=patient();
  a.conditions=list;
  assert.equal(deathSave(b,a.id,r,hero),true);
  assert.equal(b.deathSaves[a.id],undefined);
  assert.deepEqual(die,[]);
  for(const [edition,duration] of [["2024",10],["2014",0]]){
    const fresh=createResolver(()=>1,{edition});
    assert.equal(fresh.deathRoll("Fallen",[{...beacon(),duration}]).faces.length,1);
    fresh.save("Fear","wis",0,15,[{...beacon(),duration}]);
    assert.equal(fresh.events.filter(e=>e.kind==="roll").at(-1).faces.length,1);
  }
});
test("a mixed mass spell maximizes only Beacon recipients without leaking or rerolling the shared result",()=>{
  const {b,a}=patient(),pc=lifeCleric(8);
  a.conditions=[beacon()];
  const ally=companion(b);
  const turn=b.initiative.combatants[1];
  turn.maxHp=ally.currentHp;
  turn.id=ally.id="third";
  ally.currentHp=1;
  const events=act(b,{...cure(a.id,3),spell:"Mass Healing Word"},1,pc);
  assert.equal(a.currentHp,4+3+5);
  assert.equal(ally.currentHp,1+1+3+5);
  assert.equal(b.frame.hp,10+1+3+5+5);
  assert.equal(events.filter(e=>e.kind==="roll"&&e.sides===4).length,1);
});
test("Beacon maximizes a single cure, potion or Second Wind without rolling dice or refunding a resource",()=>{
  for(const kind of ["spell","potion","wind"]){
    const {b}=patient(),pc=kind==="spell"?lifeCleric(8):{...hero,inventory:[{name:"Potion of Healing",quantity:2}]};
    b.frame.conditions.push(beacon());
    const cmd=kind==="spell"?cure("player"):kind==="potion"?{kind:"drink",name:"Potion of Healing"}:{kind:"ability",name:"Second Wind"};
    advanceBattle(b,map,pc,cmd,()=>assert.fail("a maximized heal should not consume RNG"));
    assert.equal(b.frame.hp,10+(kind==="spell"?16+3+4:kind==="potion"?10:18));
    if(kind==="spell")assert.deepEqual(pc.spells.slotsUsed,{2:1});
    else if(kind==="potion")assert.equal(pc.inventory[0].quantity,1);
    else assert.ok(b.resources.wind&&b.frame.bonus);
  }
});

test("companion Healing Word and Second Wind use the recipient's active Beacon once",()=>{
  for(const cls of ["cleric","fighter"]){
    const b=fixture(),a=companion(b);
    const npc=innParty(8).find(p=>p.class.toLowerCase()===cls);
    const turn=b.initiative.combatants[1];
    turn.id=a.id="companion-"+npc.id;
    turn.name=npc.name;turn.maxHp=npc.maxHp;
    b.partyResources={[a.id]:{used:{}}};
    const target=cls==="cleric"?b.frame:a;
    if(cls==="cleric"){b.frame.hp=1;a.currentHp=npc.maxHp;}
    else a.currentHp=1;
    target.conditions.push(beacon());
    act(b,"end");
    const events=act(b,"advance",1);
    assert.ok(events.some(e=>e.message?.includes("Beacon of Hope")));
    if(cls==="cleric"){
      assert.equal(b.frame.hp,1+4+5);
      assert.equal(b.partyResources[a.id].used[1],1);
    }else{
      assert.equal(a.currentHp,1+10+8);
      assert.equal(b.partyResources[a.id].wind,true);
    }
  }
});

const spiritualCast=(tier=2,target="e",center)=>({kind:"cast",spell:"Spiritual Weapon",tier,target,...(center?{center}:{})});
const spectral=(q,tier=2)=>({tier,position:{q,r:0},source:"cleric",rounds:10});
const commandWeapon=(q,attack=true)=>({kind:"feature",id:"spiritual:"+q+",0"+(attack?":e":"")});
test("Spiritual Weapon uses Wisdom, one bonus action and one slot without displacing concentration",()=>{
  const b=fixture(),pc=lifeCleric();
  b.frame.focus={spellName:"hex",spellLevel:1,roundsCast:1};
  b.frame.enemies[0].conditions=[{id:"hex",source:pc.id,duration:9,name:"Hex"}];
  const events=act(b,spiritualCast(),6,pc);
  assert.ok(events.some(e=>e.kind==="attack"&&e.message.includes("12 vs AC 12")));
  assert.equal(b.frame.enemies[0].currentHp,50-6-3-6);
  assert.equal(b.frame.focus.spellName,"hex");
  assert.deepEqual(b.spiritualWeapon,spectral(1));
  assert.ok(b.attacked&&b.frame.bonus&&!b.frame.action);
  assert.deepEqual(pc.spells.slotsUsed,{2:1});
  assert.throws(()=>act(b,commandWeapon(1),6,pc));
  assert.throws(()=>act(b,cure("player"),6,pc));
  assert.deepEqual(pc.spells.slotsUsed,{2:1});
});
test("Spiritual Weapon doubles only damage dice on a crit and gains a die every two tiers",()=>{
  for(const tier of [2,3,4,5,6,7,8,9]){
    const b=fixture(),pc=lifeCleric(20);
    pc.spells.slotsMax={[tier]:1};
    b.monsters[0].resistances=["force"];
    act(b,spiritualCast(tier),20,pc);
    assert.equal(b.frame.enemies[0].currentHp,50-Math.floor((16*Math.floor(tier/2)+3)/2));
    assert.equal(b.spiritualWeapon.tier,tier);
    assert.deepEqual(pc.spells.slotsUsed,{[tier]:1});
  }
});
test("Spiritual Weapon centers obey casting range and path, then use their own 5 ft attack reach",()=>{
  const b=fixture(),pc=lifeCleric();
  const row=Object.fromEntries(Array.from({length:14},(_,q)=>[q+",0",5]));
  b.frame.enemies[0].position={q:13,r:0};
  const cast=(q,target="e")=>advanceBattle(b,row,pc,spiritualCast(2,target,{q,r:0}),s=>Math.min(10,s));
  assert.throws(()=>cast(13));
  assert.throws(()=>cast(11));
  assert.throws(()=>cast(12,"missing"));
  b.sight={q:0,r:0,rows:[".#............"]};
  assert.throws(()=>cast(12),/cover/);
  assert.deepEqual(pc.spells.slotsUsed,{});
  assert.ok(!b.frame.bonus&&!b.spiritualWeapon);
  b.sight.rows=[".............."];
  cast(12);
  assert.equal(b.frame.enemies[0].currentHp,39);
  assert.deepEqual(b.spiritualWeapon,spectral(12));
});
test("Spiritual Weapon placement can omit the attack and recasting replaces the previous weapon",()=>{
  const b=fixture(),pc=lifeCleric();
  b.spiritualWeapon=spectral(3);
  const receipt=advanceBattle(b,map,pc,spiritualCast(2,"ground",{q:2,r:0}),()=>assert.fail("no initial attack"));
  assert.ok(!receipt.events.some(e=>e.kind==="attack"));
  assert.deepEqual(b.spiritualWeapon,spectral(2));
  assert.ok(!b.attacked&&b.frame.bonus);
});
test("Spiritual Weapon activation is replayable even while silenced and never debits another slot",()=>{
  const b=fixture(),pc=lifeCleric();
  b.frame.enemies[0].position={q:3,r:0};
  b.frame.conditions=[{id:"silenced",name:"Silenced",duration:2,source:"e"}];
  b.frame.action=true;
  b.spiritualWeapon=spectral(1);
  const selected=commandWeapon(2);
  assert.ok(featureOptions(pc,b,map).some(o=>o.id===selected.id&&o.cost==="Bonus"&&!o.reason));
  const repeat=JSON.parse(JSON.stringify(b));
  const events=act(b,selected,10,pc);
  assert.deepEqual(act(repeat,selected,10,pc),events);
  assert.deepEqual(b.spiritualWeapon,spectral(2));
  assert.ok(b.frame.bonus&&b.attacked&&!b.frame.casts);
  assert.equal(b.frame.enemies[0].currentHp,39);
  assert.deepEqual(pc.spells.slotsUsed,{});
  assert.throws(()=>act(b,selected,10,pc));
});
test("Spiritual Weapon floats up to 20 feet without spending hero movement or making a mandatory attack",()=>{
  const b=fixture(),pc=lifeCleric();
  const row={"0,0":5,"1,0":5,"2,0":10,"3,0":10,"4,0":10,"5,0":5};
  b.spiritualWeapon=spectral(0);
  assert.throws(()=>advanceBattle(b,row,pc,commandWeapon(5,false),()=>1));
  assert.throws(()=>advanceBattle(b,row,pc,commandWeapon(4),()=>1));
  advanceBattle(b,row,pc,commandWeapon(4,false),()=>assert.fail("move only"));
  assert.deepEqual(b.spiritualWeapon,spectral(4));
  assert.equal(b.movement,0);
  assert.ok(!b.attacked&&b.frame.bonus);
});
test("Spiritual Weapon rechecks movement, attack path, Slow, charm, expiry and preview before spending",()=>{
  for(const reason of ["force","wall","charmed","slow","expired","preview"]){
    const b=fixture(),pc=lifeCleric();
    b.spiritualWeapon=spectral(1);
    b.frame.enemies[0].position={q:2,r:0};
    if(reason==="force"){
      b.frame.focus={spellName:"wall of force",spellLevel:5,roundsCast:1};
      b.spellZone={name:"wall of force",tier:5,dc:16,rounds:99,center:b.position,wall:{shape:"sphere",radius:5},entered:[]};
    }
    if(reason==="wall")b.sight={q:0,r:0,rows:["..#."]};
    if(reason==="expired")b.spiritualWeapon.rounds=0;
    if(reason==="preview")b.rules.edition="2024";
    if(reason==="slow"||reason==="charmed")b.frame.conditions=[{id:reason,name:reason,duration:1,source:"e"}];
    if(reason==="slow")b.attacked=true;
    assert.throws(()=>act(b,commandWeapon(reason==="wall"?3:1),10,pc),RangeError,reason);
    if(reason==="force")assert.throws(()=>act(b,commandWeapon(2),10,pc));
    assert.equal(b.frame.enemies[0].currentHp,50);
    assert.ok(!b.frame.bonus);
  }
});
test("Spiritual Weapon recast can be countered, while an existing weapon triggers only Shield",()=>{
  const pc=lifeCleric(),b=fixture("mage");
  b.spiritualWeapon=spectral(0);
  const events=act(b,spiritualCast(),10,pc);
  assert.ok(events.some(e=>e.message.includes("Counterspell")));
  assert.equal(b.spiritualWeapon,undefined);
  assert.equal(b.effects["mage:e:3"],1);
  assert.deepEqual(pc.spells.slotsUsed,{2:1});
  assert.equal(b.frame.enemies[0].currentHp,50);
  const resumed=fixture("mage");
  resumed.spiritualWeapon=spectral(0);
  act(resumed,commandWeapon(1),6,pc);
  assert.equal(resumed.effects["mage:e:1"],1);
  assert.equal(resumed.effects["mage:e:3"],undefined);
  assert.equal(resumed.frame.enemies[0].currentHp,50);
  assert.ok(resumed.frame.bonus&&resumed.attacked);
});
test("Spiritual Weapon expires on the caster's clock, never on merely reloading or issuing a command",()=>{
  const pc=lifeCleric(),b=fixture();
  b.spiritualWeapon={...spectral(0),rounds:1};
  act(b,commandWeapon(0),1,pc);
  assert.equal(b.spiritualWeapon.rounds,1);
  act(b,"end",1,pc);
  assert.equal(b.spiritualWeapon.rounds,1);
  const resumed=structuredClone(b);
  const events=act(resumed,"advance",1,pc);
  assert.equal(resumed.spiritualWeapon,undefined);
  assert.ok(events.some(e=>e.message==="Spiritual Weapon expires"));
  assert.ok(!resumed.features.some(o=>o.id==="command-weapon"||o.id.startsWith("spiritual:")));
});
test("Spiritual Weapon measures visibility and prone from the caster while origin and attack range remain separate",()=>{
  const pc=lifeCleric(),b=fixture();
  b.spiritualWeapon=spectral(3);
  b.frame.enemies[0].position={q:3,r:0};
  b.frame.enemies[0].conditions.push({id:"prone",name:"Prone",duration:-1,source:"shove"});
  let d20=0;
  advanceBattle(b,map,pc,commandWeapon(3),s=>s===20?(++d20===1?19:1):1);
  assert.equal(d20,2);
  assert.equal(b.frame.enemies[0].currentHp,50);
});

import {leaveWeapon,enterWeapon} from "../server/spiritualTravel.ts";
test("Spiritual Weapon survives only on its original map without refreshing fractional rounds or following the party",()=>{
  const area={quest:"road",zone:"forest",salt:"seed",levels:[8],origin:{q:5,r:1}};
  const b={...fixture(),...area,spiritualWeapon:{...spectral(3,6),elapsedMs:4200}};
  const saved=JSON.parse(JSON.stringify(leaveWeapon(b,24000)));
  assert.equal(saved.until,79800);
  assert.deepEqual(saved.position,{q:8,r:1});
  const resume={...fixture(),...area,origin:{q:7,r:1}};
  enterWeapon(resume,saved,28000,[]);
  assert.deepEqual(resume.spiritualWeapon,{...spectral(1,6),rounds:9,elapsedMs:2200});
  assert.equal(leaveWeapon(resume,28000).until,saved.until);
  for(const changed of [{zone:"ruins"},{salt:"other"},{levels:[7]},{quest:"cave"},{rules:{edition:"2024"}}]){
    const next={...fixture(),...area,...changed};
    enterWeapon(next,saved,28000,[]);
    assert.equal(next.spiritualWeapon,undefined);
  }
  for(const invalid of [{tier:1},{until:28000},{until:999000},{position:null},{source:""}]){
    const next={...fixture(),...area};
    enterWeapon(next,{...saved,...invalid},28000,[]);
    assert.equal(next.spiritualWeapon,undefined);
  }
});
test("Dispel Magic checks Spiritual Weapon against its original slot tier and leaves an unrelated focus intact",()=>{
  for(const [tier,face,resisted] of [[3,1,true],[3,17,false],[4,1,false]]){
    const pc=lifeCleric(),b=fixture();
    pc.spells={prepared:["Dispel Magic"],slotsMax:{[tier]:1},slotsUsed:{}};
    b.spiritualWeapon=spectral(2,4);
    b.frame.focus={spellName:"bless",spellLevel:1,roundsCast:0};
    b.frame.conditions.push({id:"bless",name:"Bless",duration:9,source:pc.id});
    const events=act(b,{kind:"cast",spell:"Dispel Magic",tier,target:"active-spiritual-weapon"},face,pc);
    assert.equal(!!b.spiritualWeapon,resisted);
    assert.equal(b.frame.focus.spellName,"bless");
    assert.equal(events.some(e=>e.kind==="roll"&&e.sides===20),tier<4);
    assert.deepEqual(pc.spells.slotsUsed,{[tier]:1});
  }
});
import {weaponChoices} from "../client/src/lib/innWeaponPicker.ts";
test("the Inn Spiritual Weapon picker sends the selected center and uses the server's saved move and attack options",()=>{
  const pc=lifeCleric(),b=fixture();
  b.sight={q:0,r:0,rows:["...."]};
  const spell=weaponChoices(b,2).find(o=>o.destination==="2,0"&&o.command.target==="e");
  assert.deepEqual(spell.command,spiritualCast(2,"e",{q:2,r:0}));
  act(b,spell.command,1,pc);
  assert.deepEqual(weaponChoices(b),[]);
  b.frame.bonus=false;
  b.attacked=false;
  b.features=innMenu(pc,b,map);
  const pick=weaponChoices(JSON.parse(JSON.stringify(b)));
  assert.ok(pick.some(o=>o.command.id==="spiritual:2,0:e"));
  assert.ok(pick.some(o=>o.command.id==="spiritual:3,0"));
  assert.ok(!pick.some(o=>o.command.id==="spiritual:3,0:e"));
  assert.ok(!b.features.some(o=>o.id.startsWith("spiritual:")));
  assert.equal(b.features.filter(o=>o.id==="command-weapon").length,1);
  assert.deepEqual(weaponChoices({...b,rules:{edition:"2024"}}),[]);
});

test("Spiritual Weapon can be placed above non-walkable water but never in a wall or outside the map",()=>{
  const pc=lifeCleric(),b=fixture();
  b.sight={q:0,r:0,rows:["...#"]};
  const place=q=>advanceBattle(b,{"0,0":5,"1,0":5},pc,spiritualCast(2,"ground",{q,r:0}),()=>assert.fail("no attack"));
  for(const q of [3,4])assert.throws(()=>place(q),/open space/);
  assert.deepEqual(pc.spells.slotsUsed,{});
  place(2);
  assert.deepEqual(b.spiritualWeapon,spectral(2));
});

test("the last enemy's death cannot bypass a fire, duplicate a turn or issue victory before Douse",()=>{
  const b=fixture("fire_elemental");
  b.burning=["player"];
  b.frame.enemies[0].currentHp=1;
  const hit=act(b,{kind:"strike",target:"e"},18);
  assert.equal(b.frame.enemies[0].currentHp,0);
  assert.equal(b.phase,"player");
  assert.ok(hit.some(e=>e.message?.includes("Douse flames")));
  const saved=JSON.parse(JSON.stringify(b));
  const douse={kind:"feature",id:"douse:player"};
  assert.throws(()=>act(b,douse),/Action spent|unavailable/);
  assert.throws(()=>act(b,"leave"),/Douse flames/);
  assert.deepEqual(JSON.parse(JSON.stringify(b)),saved);
  for(const state of [b,saved]){
    act(state,"end");
    assert.equal(state.phase,"others");
    const advance=act(state,"advance",4);
    assert.equal(advance.filter(e=>e.name==="Burning").length,1);
    assert.equal(state.frame.hp,136);
    assert.equal(state.round,2);
    assert.ok(state.features.some(f=>f.id===douse.id&&!f.reason));
    act(state,douse);
    assert.equal(state.phase,"won");
    assert.equal(state.burning,undefined);
    assert.throws(()=>act(state,douse),/closed/);
  }
});
test("a companion can put out the last flame and a dead spirit cannot hold the encounter open",()=>{
  const b=fixture("fire_elemental");
  const ally=companion(b);
  b.burning=["player","departed-spirit"];
  b.frame.enemies[0].currentHp=1;
  act(b,{kind:"strike",target:"e"},18);
  assert.deepEqual(b.burning,["player"]);
  act(b,"end");
  const aid=act(b,"advance",4);
  assert.ok(aid.some(e=>e.message?.includes("Douse flames")));
  assert.ok(ally.currentHp>0);
  assert.equal(b.frame.hp,140);
  assert.equal(b.phase,"won");
  assert.equal(b.burning,undefined);
});
