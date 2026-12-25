// node --import tsx tests/innInterrupts.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
import {INN_BOSSES} from "../shared/innBosses.ts";
import {innParty} from "../shared/innParty.ts";
const map={"0,0":5,"1,0":5,"2,0":5,"3,0":5,"0,1":5,"1,1":5};
const hero={id:"pc",name:"Hero",race:"human",level:8,class:"fighter",str:14,dex:12,con:12,int:10,wis:10,cha:10};
const status=(id,source="pc")=>({id,name:id,source,duration:5});
const focus=spellName=>({spellName,spellLevel:2,roundsCast:0});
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
test("War Cry never buffs the player's companions, and expires before the Warlord acts",()=>{
  const b=fixture("ironclad-warlord");
  companion(b);
  act(b,"end");
  assert.ok(b.boss.warCry);
  const attacks=act(b,"advance").filter(e=>e.name?.includes("Warhammer"));
  assert.ok(attacks.length);
  assert.ok(attacks.every(e=>!e.name.includes("War Cry")));
  assert.ok(!b.boss.warCry);
});
test("ordinary invisibility reveals an attacking companion after the first attack, even on a miss",()=>{
  const b=fixture(),ally=companion(b);
  ally.conditions.push(status("invisibility"));
  b.frame.focus=focus("invisibility");
  act(b,"end");
  const attacks=act(b,"advance").filter(e=>e.sides===20);
  assert.deepEqual(attacks.map(e=>e.faces.length),[2,1]);
  assert.equal(b.frame.focus,undefined);
});
test("readied attack consumes invisibility before the enemy can force concentration checks",()=>{
  const b=fixture("zombie");
  b.frame.enemies[0].position.q=3;
  b.frame.focus=focus("invisibility");b.frame.conditions.push(status("invisibility"));
  act(b,"ready");act(b,"end");act(b,"advance");
  assert.ok(b.opportunity.readied);
  const resumed=JSON.parse(JSON.stringify(b));
  const events=act(resumed,{kind:"opportunity",choice:"strike"},15);
  assert.equal(resumed.frame.focus,undefined);
  assert.ok(!events.some(e=>e.name?.includes("concentration")));
  assert.equal(resumed.round,2);
});
test("a successful Hold Person repeat save ends focus before the next actor acts",()=>{
  const b=fixture();
  b.frame.focus=focus("hold person");
  b.frame.enemies[0].conditions.push({...status("hold_person"),saveDC:10});
  const extra=structuredClone(b.initiative.combatants[1]);
  b.initiative.combatants.push({...extra,id:"second"});
  act(b,"end");act(b,"advance",20);
  assert.equal(b.frame.focus,undefined);
});
test("Chain Lightning Evasion checks the actual monk or rogue class level",()=>{
  for(const [cls,classLevels,expected] of [["rogue",{rogue:1,fighter:7},false],["fighter",{fighter:1,monk:7},true]]){
    const b=fixture("storm-myrmidon");b.round=2;
    const events=act(b,"end",17,{...hero,class:cls,classFeatures:{classLevels}});
    assert.ok(events.some(e=>e.message?.includes("Lair · Chain Lightning")));
    assert.equal(events.some(e=>e.message?.includes("Evasion")),expected);
  }
});
test("Greater Invisibility stays in effect after companion multiattack",()=>{
  const b=fixture(),ally=companion(b);
  ally.conditions.push(status("greater_invisibility"));
  b.frame.focus=focus("greater invisibility");
  act(b,"end");
  const attacks=act(b,"advance").filter(e=>e.sides===20);
  assert.deepEqual(attacks.map(e=>e.faces.length),[2,2]);
  assert.ok(b.frame.focus);
});
test("casting Shield reveals the caster but keeps other affected targets invisible",()=>{
  for(const shared of [false,true]){
    const b=fixture(),pc={...hero,class:"wizard",spells:{prepared:["Shield"],slotsMax:{1:1},slotsUsed:{}}};
    const f=b.frame;
    f.focus=focus("invisibility");f.conditions.push(status("invisibility"));
    if(shared)companion(b).conditions.push(status("invisibility"));
    b.walk=[{q:2,r:0}];b.phase="reaction";b.spentReactions=["e"];
    b.pending={attacker:"Goblin",attack:"Scimitar",ac:11,total:13,critical:false,dice:"1d6",damageType:"slashing",shield:1,dodge:false};
    const events=act(b,{kind:"react",choice:"shield"},1,pc);
    assert.ok(!events.some(e=>e.kind==="roll"));
    assert.equal(f.conditions.some(c=>c.id==="invisibility"),false);
    assert.equal(!!f.focus,shared);
    assert.equal(pc.spells.slotsUsed[1],1);
    assert.equal(b.reacted,true);
    assert.throws(()=>act(b,{kind:"react",choice:"shield"},1,pc),/No reaction/);
  }
});
test("striking from Invisibility preserves concentration for other affected targets",()=>{
  for(const shared of [true,false]){
    const b=fixture(),pc={...hero,inventory:[{name:"Longsword",equipped:true,type:"weapon",damage:"1d8 slashing"}]};
    b.frame.focus=focus("invisibility");
    b.frame.conditions.push(status("invisibility"));
    if(shared)companion(b).conditions.push(status("invisibility"));
    const events=act(b,{kind:"strike",target:"e"},2,pc);
    assert.equal(events.find(e=>e.sides===20).faces.length,2);
    assert.equal(b.frame.conditions.some(c=>c.id==="invisibility"),false);
    assert.equal(!!b.frame.focus,shared);
  }
});

import {missileOptions,deflectMissile} from "../server/deflect.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
test("a monk may deflect a charmer's missile but cannot return the attack, and Slow stops both",()=>{
  const b=fixture(),pc={...hero,class:"monk"};
  const p={attackerId:"e",attack:"Shortbow",deflect:true,returnMissile:true};
  b.frame.enemies[0].position.q=3;
  assert.deepEqual(missileOptions(b,pc,p),{deflect:true,returnMissile:true});
  for(const id of ["charmed","slow"]){
    const copy=structuredClone(b);
    copy.frame.conditions.push(status(id,"e"));
    assert.deepEqual(missileOptions(copy,pc,p),id==="slow"?{}:{deflect:true,returnMissile:false});
    const before=structuredClone(copy);
    assert.throws(()=>deflectMissile(copy,pc,p,createResolver(()=>1),true),/unavailable/);
    assert.deepEqual(copy,before);
  }
});

test("a pending Magic Missile cannot spend a slowed player's reaction after reload but a pass still resolves damage",()=>{
  const b=fixture("mage"),pc={...hero,class:"wizard",spells:{prepared:["Shield","Counterspell"],slotsMax:{1:1,3:1},slotsUsed:{}}};
  act(b,"end",1,pc);
  act(b,"advance",1,pc);
  assert.equal(b.counter.spell,"Magic Missile");
  const saved=JSON.parse(JSON.stringify(b));
  saved.frame.conditions.push(status("slow","e"));
  const before=structuredClone(saved);
  for(const cmd of [{kind:"counter",tier:null,shield:true},{kind:"counter",tier:3}]){
    assert.throws(()=>act(saved,cmd,1,pc),/unavailable/);
    assert.deepEqual(saved,before);
    assert.deepEqual(pc.spells.slotsUsed,{});
  }
  act(saved,{kind:"counter",tier:null},1,pc);
  assert.equal(saved.frame.hp,144);
  assert.equal(saved.effects["mage:e:1"],1);
  assert.equal(saved.counter,undefined);
});

const mirror={kind:"cast",spell:"Mirror Image",tier:2,target:"player"};
const duplicates=b=>b.frame.conditions.find(c=>c.id==="mirror_image"&&c.duration!==0);
function illusion(template="goblin"){
  const b=fixture(template),pc={...hero,class:"wizard",int:18,dex:18,inventory:[],
    spells:{prepared:["Mirror Image","Shield","Dispel Magic"],slotsMax:{1:2,2:2,3:2},slotsUsed:{}}};
  return {b,pc};
}
function rollCommand(b,pc,cmd,...faces){
  const result=advanceBattle(b,map,pc,typeof cmd==="string"?{kind:cmd}:cmd,sides=>{
    const face=faces.shift();
    assert.ok(face&&face<=sides,"unexpected d"+sides+" during "+JSON.stringify(cmd));
    return face;
  });
  assert.deepEqual(faces,[],"unused rolls");
  return result.events;
}

test("Mirror Image costs one slot, keeps concentration, refreshes on recast and dispels as one spell",()=>{
  const {b,pc}=illusion();
  b.frame.focus=focus("blur");
  b.frame.conditions.push(status("blur"));
  rollCommand(b,pc,mirror);
  assert.equal(duplicates(b).images,3);
  assert.equal(duplicates(b).duration,10);
  assert.equal(duplicates(b).spellLevel,2);
  assert.equal(b.frame.focus.spellName,"blur");
  assert.ok(b.frame.action);
  assert.deepEqual(pc.spells.slotsUsed,{2:1});
  rollCommand(b,pc,"end");
  // Blur on the wizard does not defend an illusory duplicate.
  rollCommand(b,pc,"advance",6,10);
  assert.equal(duplicates(b).images,2);
  rollCommand(b,pc,{...mirror,tier:3});
  assert.equal(b.frame.conditions.filter(c=>c.id==="mirror_image").length,1);
  assert.equal(duplicates(b).images,3);
  assert.equal(duplicates(b).spellLevel,3);
  assert.equal(duplicates(b).duration,10);
  rollCommand(b,pc,"end");
  rollCommand(b,pc,"advance",6,1);
  rollCommand(b,pc,{kind:"cast",spell:"Dispel Magic",tier:3,target:"player"});
  assert.equal(duplicates(b),undefined);
  assert.deepEqual(pc.spells.slotsUsed,{2:1,3:2});
});

test("Mirror Image redirects on 6, 8 and 11, checks 10 + Dex and never offers Shield for an image",()=>{
  for(const [count,threshold] of [[3,6],[2,8],[1,11]]){
    for(const face of [9,10,20]){
      const {b,pc}=illusion();
      b.frame.conditions.push({...status("mage_armor"),mageArmorAC:17});
      rollCommand(b,pc,mirror);
      duplicates(b).images=count;
      rollCommand(b,pc,"end");
      // Goblin +4 against duplicate AC 14 instead of the caster's 17.
      const events=rollCommand(b,pc,"advance",threshold,face);
      assert.equal(duplicates(b)?.images??0,count-Number(face>=10));
      assert.equal(events.filter(e=>e.kind==="attack").length,1);
      assert.equal(b.frame.hp,150);
      assert.equal(b.phase,"player");
      assert.ok(!b.pending);
      assert.deepEqual(pc.spells.slotsUsed,{2:1});
    }
    const {b,pc}=illusion();
    rollCommand(b,pc,mirror);
    duplicates(b).images=count;
    rollCommand(b,pc,"end");
    rollCommand(b,pc,"advance",threshold-1,10);
    assert.equal(b.phase,"reaction");
    assert.equal(b.pending.shield,1);
    assert.equal(b.pending.ac,14);
    const copy=JSON.parse(JSON.stringify({b,pc}));
    const shield={kind:"react",choice:"shield"};
    assert.deepEqual(rollCommand(copy.b,copy.pc,shield),rollCommand(b,pc,shield));
    assert.equal(copy.b.frame.hp,150);
    assert.equal(duplicates(copy.b).images,count);
    assert.deepEqual(copy.pc.spells.slotsUsed,{1:1,2:1});
    assert.throws(()=>act(copy.b,shield,1,copy.pc),/No reaction/);
  }
});

test("Multiattack recalculates each redirection and removes the spell after three image hits",()=>{
  const {b,pc}=illusion("bandit_captain");
  rollCommand(b,pc,mirror);
  rollCommand(b,pc,"end");
  const saved=JSON.parse(JSON.stringify(b));
  const attacks=state=>rollCommand(state,pc,"advance",6,18,8,18,11,18);
  assert.deepEqual(attacks(saved),attacks(b));
  assert.equal(duplicates(saved),undefined);
  assert.equal(saved.frame.hp,150);
  assert.equal(saved.phase,"player");
  rollCommand(saved,pc,"end");
  rollCommand(saved,pc,"advance",1,1,1);
});

test("a blinded attacker, blindsight and truesight bypass Mirror Image without a redirect roll",()=>{
  for(const sense of ["blinded","truesight","blindsight"]){
    const {b,pc}=illusion(sense==="blindsight"?"spider":"goblin");
    if(sense!=="blindsight")b.frame.enemies[0].conditions.push(status(sense,"e"));
    rollCommand(b,pc,mirror);
    rollCommand(b,pc,"end");
    const events=rollCommand(b,pc,"advance",...(sense==="blinded"?[1,1]:[1]));
    assert.equal(events.filter(e=>e.sides===20).length,1);
    assert.equal(duplicates(b).images,3);
  }
});

test("Mirror Image expires after ten rounds and a Mage counter wastes the slot before images appear",()=>{
  const {b,pc}=illusion();
  rollCommand(b,pc,mirror);
  for(let i=0;i<10;i++){
    assert.equal(duplicates(b).duration,10-i);
    rollCommand(b,pc,"end");
    rollCommand(b,pc,"advance",1,1);
  }
  assert.equal(duplicates(b),undefined);
  const mage=illusion("mage");
  rollCommand(mage.b,mage.pc,mirror);
  assert.equal(duplicates(mage.b),undefined);
  assert.deepEqual(mage.pc.spells.slotsUsed,{2:1});
  assert.equal(mage.b.effects["mage:e:3"],1);
});

test("Mirror Image can intercept an opportunity attack but never redirects Magic Missile",()=>{
  const {b,pc}=illusion();
  b.position.q=1;b.frame.enemies[0].position.q=0;
  rollCommand(b,pc,mirror);
  rollCommand(b,pc,{kind:"move",to:{q:2,r:0}},6,20);
  assert.equal(duplicates(b).images,2);
  assert.equal(b.frame.hp,150);
  assert.equal(b.position.q,2);
  assert.deepEqual(b.spentReactions,["e"]);

  const mage=illusion("mage");
  mage.b.spentReactions=["e"];
  rollCommand(mage.b,mage.pc,mirror);
  rollCommand(mage.b,mage.pc,"end");
  rollCommand(mage.b,mage.pc,"advance");
  assert.equal(mage.b.counter.spell,"Magic Missile");
  rollCommand(mage.b,mage.pc,{kind:"counter",tier:null},1);
  assert.equal(mage.b.frame.hp,144);
  assert.equal(duplicates(mage.b).images,3);
});

test("a wolf-shaped wizard druid uses the form's Dexterity for duplicate AC",()=>{
  const {b,pc}=illusion();
  pc.classFeatures={classLevels:{wizard:6,druid:2},subclasses:{druid:"Moon"}};
  rollCommand(b,pc,mirror);
  rollCommand(b,pc,{kind:"feature",id:"primal:wolf"});
  assert.equal(b.wild.form,"wolf");
  const hp=b.frame.hp;
  rollCommand(b,pc,"end");
  rollCommand(b,pc,"advance",6,8);
  assert.equal(duplicates(b).images,2);
  assert.equal(b.frame.hp,hp);
});

test("dismissing duplicates requires an available action and the 2024 preview gets no Mirror Image rider",()=>{
  const {b,pc}=illusion();
  const dismiss={kind:"feature",id:"dismiss-images"};
  assert.throws(()=>act(b,dismiss,1,pc),RangeError);
  rollCommand(b,pc,mirror);
  assert.throws(()=>act(b,dismiss,1,pc),RangeError);
  assert.equal(duplicates(b).images,3);
  rollCommand(b,pc,"end");
  rollCommand(b,pc,"advance",6,1);
  assert.ok(b.features.some(x=>x.id===dismiss.id&&!x.reason));
  rollCommand(b,pc,dismiss);
  assert.equal(duplicates(b),undefined);
  assert.equal(b.frame.action,true);
  assert.deepEqual(pc.spells.slotsUsed,{2:1});
  const preview=illusion();
  preview.b.rules.edition="2024";
  assert.throws(()=>act(preview.b,mirror,1,preview.pc),RangeError);
  assert.deepEqual(preview.pc.spells.slotsUsed,{});
  assert.equal(duplicates(preview.b),undefined);
});

test("grapples and shoves end ordinary Invisibility only for the attacking target even on a tie",()=>{
  for(const cmd of [{kind:"grapple",target:"e"},{kind:"shove",target:"e",mode:"prone"}]){
    for(const [self,shared] of [[true,true],[true,false],[false,true]]){
      const b=fixture(),f=b.frame,ally=companion(b);
      f.focus={...focus("Invisibility"),spellLevel:3};
      if(self)f.conditions.push(status("invisibility"));
      if(shared)ally.conditions.push(status("invisibility"));
      const events=act(b,cmd);
      assert.ok(events.some(e=>e.message?.includes("resists")));
      assert.equal(f.conditions.some(c=>c.id==="invisibility"),false);
      assert.equal(ally.conditions.some(c=>c.id==="invisibility"),shared);
      assert.equal(!!f.focus,shared);
    }
  }
});

test("Greater Invisibility survives a special melee attack, and an invalid attack never reveals its user",()=>{
  for(const id of ["greater_invisibility","invisibility"]){
    const b=fixture(),f=b.frame;
    f.focus=focus(id.replace("_"," "));f.conditions.push(status(id));
    if(id==="invisibility")assert.throws(()=>act(b,{kind:"grapple",target:"absent"}),/within 5 ft/);
    else act(b,{kind:"grapple",target:"e"});
    assert.ok(f.focus);
    assert.ok(f.conditions.some(c=>c.id===id));
  }
});

test("Counterspell after reload reveals a hidden caster only for ordinary Invisibility",()=>{
  for(const id of ["invisibility","greater_invisibility"]){
    const b=fixture("mage"),pc={...hero,class:"wizard",spells:{prepared:["Counterspell"],slotsMax:{3:1},slotsUsed:{}}};
    b.round=3;
    b.frame.focus=focus(id.replace("_"," "));b.frame.conditions.push(status(id));
    act(b,"end",1,pc);
    act(b,"advance",1,pc);
    assert.equal(b.counter?.spell,"Mage Armor");
    const saved=JSON.parse(JSON.stringify(b));
    act(saved,{kind:"counter",tier:3},1,pc);
    assert.equal(pc.spells.slotsUsed[3],1);
    assert.equal(saved.frame.conditions.some(c=>c.id===id),id==="greater_invisibility");
    assert.equal(!!saved.frame.focus,id==="greater_invisibility");
    assert.equal(saved.frame.enemies[0].conditions.some(c=>c.id==="mage_armor"),false);
  }
});

test("Slow delaying a cast ends ordinary Invisibility immediately, preserving other targets",()=>{
  for(const shared of [true,false]){
    const b=fixture(),f=b.frame,pc={...hero,class:"wizard",spells:{prepared:["Magic Missile"],slotsMax:{1:1},slotsUsed:{}}};
    f.focus={...focus("invisibility"),spellLevel:3};
    f.conditions.push(status("invisibility"),status("slow","e"));
    if(shared)companion(b).conditions.push(status("invisibility"));
    act(b,{kind:"cast",spell:"Magic Missile",tier:1,target:"e"},11,pc);
    assert.ok(b.delayedCast);
    assert.equal(pc.spells.slotsUsed[1],1);
    assert.equal(f.conditions.some(c=>c.id==="invisibility"),false);
    assert.equal(!!f.focus,shared);
  }
});
