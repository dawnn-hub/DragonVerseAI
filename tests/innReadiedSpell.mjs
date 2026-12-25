// node --import tsx tests/innReadiedSpell.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
import {INN_BOSSES} from "../shared/innBosses.ts";
import {MONSTER_REGISTRY} from "../shared/innMonsters.ts";
import {monsterReaction} from "../server/opportunity.ts";
import {heroActor} from "../server/actorTurns.ts";
const map={"0,0":5,"1,0":5,"2,0":5,"3,0":5,"0,1":5};
const hero={id:"pc",name:"Hero",race:"human",level:8,class:"fighter",str:14,dex:12,con:12,int:10,wis:10,cha:10};
const status=(id,source="pc")=>({id,name:id,source,duration:5});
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
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {readyOptions,canRelease,releaseSpell,cancelReadiedSpell} from "../server/readiedSpell.ts";
import {stopFocus} from "../server/battleSpells.ts";
const caster=()=>({...hero,class:"wizard",int:16,spells:{
  known:["Magic Missile","Hold Person","Healing Word","Fireball","Shield","Cure Wounds"],
  cantripsKnown:["Fire Bolt"],slotsMax:{1:1,2:1,3:1},slotsUsed:{}
}});
const ready=(spell="Magic Missile",tier=1,range=5)=>({kind:"readySpell",spell,tier,range});
const engine=()=>createResolver(()=>1);

test("2014 ready menu only shows castable action spells and available tiers without spending resources",()=>{
  const b=fixture(),pc=caster(),before=structuredClone([b,pc]);
  const choices=readyOptions(pc,b);
  assert.deepEqual(choices.filter(x=>x.spell==="magic missile").map(x=>x.tier),[1,2,3]);
  assert.ok(choices.some(x=>x.spell==="fire bolt"&&x.tier===0));
  assert.ok(choices.every(x=>["magic missile","fire bolt","hold person"].includes(x.spell)));
  assert.deepEqual([b,pc],before);
  for(const cmd of [ready("Fireball",3),ready("Shield"),ready("Healing Word"),ready("Cure Wounds"),ready("Magic Missile",1,125)])
    assert.throws(()=>act(b,cmd,1,pc));
  assert.deepEqual(pc.spells.slotsUsed,{});
  b.rules.edition="2024";
  assert.deepEqual(readyOptions(pc,b),[]);
  assert.throws(()=>act(b,ready(),1,pc));
});

test("a readied spell spends one slot before the enemy enters the trigger and releases only once",()=>{
  const b=fixture("zombie"),pc=caster();
  b.frame.enemies[0].position.q=3;
  b.frame.focus={spellName:"Bless",spellLevel:1,roundsCast:1};
  b.frame.conditions.push(status("bless"));
  act(b,ready(),1,pc);
  assert.equal(b.frame.focus.spellName,"Readied spell");
  assert.equal(b.frame.conditions.some(s=>s.id==="bless"),false);
  assert.equal(b.frame.action,true);
  assert.equal(b.frame.casts.slotSpell,true);
  assert.equal(pc.spells.slotsUsed[1],1);
  assert.equal(canRelease(b,"e"),false);
  assert.equal(b.frame.enemies[0].currentHp,50);
  act(b,"end",1,pc);act(b,"advance",1,pc);
  assert.ok(b.opportunity?.readied);
  assert.ok(canRelease(b,"e"));
  b.frame.conditions.push(status("silenced"));
  act(b,{kind:"opportunity",choice:"strike"},1,pc);
  assert.equal(b.frame.enemies[0].currentHp,44);
  assert.equal(pc.spells.slotsUsed[1],1);
  assert.ok(!b.ready&&!b.frame.focus);
  assert.throws(()=>releaseSpell(pc,b,"e",engine()));
});

test("dropping concentration, reaction denial and turn expiry prevent release without a refund",()=>{
  const b=fixture(),pc=caster();
  act(b,ready(),1,pc);
  assert.ok(canRelease(b,"e"));
  for(const id of ["incapacitated","no_reactions","blinded"]){
    b.frame.conditions.push(status(id));
    assert.equal(canRelease(b,"e"),false);
    b.frame.conditions.pop();
  }
  stopFocus(b,pc.id);
  assert.equal(canRelease(b,"e"),false);
  assert.equal(pc.spells.slotsUsed[1],1);
  const next=fixture(),other=caster();
  act(next,ready(),1,other);
  act(next,"end",1,other);act(next,"advance",1,other);
  assert.equal(next.phase,"player");
  assert.ok(!next.ready&&!next.frame.focus);
  assert.equal(other.spells.slotsUsed[1],1);
});

test("release replaces held energy with active concentration only on the selected humanoid",()=>{
  const b=fixture(),pc=caster();
  act(b,ready("Hold Person",3),1,pc);
  releaseSpell(pc,b,"e",engine());
  cancelReadiedSpell(b);
  assert.ok(b.reacted);
  assert.equal(b.frame.focus?.spellName,"hold person");
  assert.ok(b.frame.enemies[0].conditions.some(s=>s.name==="hold person"));
  assert.equal(pc.spells.slotsUsed[3],1);
});

test("a mage can counter a spell when it is readied, before any trigger",()=>{
  const b=fixture("mage"),pc=caster();
  b.frame.focus={spellName:"Bless",spellLevel:1,roundsCast:1};
  const events=act(b,ready(),1,pc);
  assert.ok(events.some(e=>e.message?.includes("interrupted")));
  assert.equal(pc.spells.slotsUsed[1],1);
  assert.ok(b.frame.action&&!b.ready&&!b.frame.focus&&!b.reacted);
  assert.deepEqual(b.spentReactions,["e"]);
});

test("a readied cantrip uses no slot and cannot be countered a second time at release",()=>{
  const b=fixture("mage"),pc=caster();
  b.spentReactions=["e"];
  act(b,ready("Fire Bolt",0),1,pc);
  b.spentReactions=[];
  releaseSpell(pc,b,"e",createResolver(sides=>sides===20?19:10));
  assert.equal(b.frame.enemies[0].currentHp,30);
  assert.deepEqual(b.spentReactions,[]);
  assert.deepEqual(pc.spells.slotsUsed,{});
});

test("a released spell can still trigger Shield on a narrow hit",()=>{
  const b=fixture("mage"),pc=caster();
  b.spentReactions=["e"];
  act(b,ready("Fire Bolt",0),1,pc);
  b.spentReactions=[];
  releaseSpell(pc,b,"e",createResolver(()=>10));
  assert.equal(b.frame.enemies[0].currentHp,50);
  assert.ok(b.frame.enemies[0].conditions.some(c=>c.id==="shield"));
  assert.deepEqual(b.spentReactions,["e"]);
  assert.deepEqual(pc.spells.slotsUsed,{});
});

import {innParty} from "../shared/innParty.ts";
import {healOnEntry} from "../server/readiedSpell.ts";

function medic(){
  const b=fixture("zombie"),pc={...caster(),class:"cleric",wis:16};
  const npc=innParty(8).find(p=>p.class.toLowerCase()==="fighter");
  const id="companion-"+npc.id,ally={id,position:{q:3,r:0},conditions:[],temporaryHp:0,currentHp:npc.maxHp-10};
  b.frame.enemies[0].position={q:0,r:1};
  b.frame.party.push(ally);
  b.partyResources[id]={used:{}};
  b.initiative.combatants.splice(1,0,{id,type:"companion",initiative:21,isActive:true,name:npc.name,maxHp:npc.maxHp});
  return {pc,b,ally,max:npc.maxHp};
}

test("Cure Wounds only triggers when a visible wounded ally crosses into touch range",()=>{
  const {pc,b,ally,max}=medic(),r=engine();
  assert.ok(readyOptions(pc,b).some(x=>x.spell==="cure wounds"&&x.range===5));
  assert.throws(()=>act(b,ready("Cure Wounds",1,10),1,pc));
  act(b,ready("Cure Wounds",2),1,pc);
  assert.equal(canRelease(b,"e"),false);
  assert.throws(()=>releaseSpell(pc,b,"e",r));
  const prior=ally.position;
  ally.position={q:1,r:0};
  ally.currentHp=max;
  healOnEntry(pc,b,ally.id,prior,r);
  ally.currentHp=0;
  b.deathSaves={[ally.id]:{failures:3,dead:true}};
  healOnEntry(pc,b,ally.id,prior,r);
  b.deathSaves[ally.id]={failures:1};
  healOnEntry(pc,b,ally.id,{q:0,r:1},r);
  b.frame.conditions.push(status("blinded"));
  healOnEntry(pc,b,ally.id,prior,r);
  assert.ok(!b.reacted&&b.ready);
  b.frame.conditions.pop();
  healOnEntry(pc,b,ally.id,prior,r);
  assert.equal(ally.currentHp,5);
  assert.equal(b.deathSaves[ally.id],undefined);
  assert.ok(b.reacted&&!b.ready&&!b.frame.focus);
  assert.equal(pc.spells.slotsUsed[2],1);
});

test("companion movement resolves the chosen healing reaction without repeating the companion turn",()=>{
  const {pc,b,ally,max}=medic();
  act(b,ready("Cure Wounds"),1,pc);
  act(b,"end",1,pc);
  const events=act(b,"advance",1,pc);
  assert.equal(ally.currentHp,max-6);
  assert.equal(events.filter(x=>x.message?.includes("releases cure wounds")).length,1);
  assert.equal(events.filter(x=>x.kind==="attack").length,2);
  assert.equal(pc.spells.slotsUsed[1],1);
  assert.equal(b.phase,"others");
  assert.ok(!b.ready&&b.reacted);
});

test("hiding after preparing an attack spell ends as soon as the readied attack is rolled",()=>{
  const b=fixture(),pc=caster();
  act(b,ready("Fire Bolt",0),1,pc);
  b.effects={hidden:18};
  b.frame.conditions.push(status("hidden"));
  releaseSpell(pc,b,"e",engine());
  assert.equal(b.effects.hidden,undefined);
  assert.ok(!b.frame.conditions.some(s=>s.id==="hidden"));
});

import {hurtHero} from "../server/actorTurns.ts";
import {command} from "../shared/rulesEngine/battle.ts";
function fleeingCaster(){
  const b=fixture("zombie"),pc={...caster(),classFeatures:{feats:["War Caster"]}};
  b.frame.enemies[0].conditions.push(status("turned","turn-undead"),status("no_reactions","turn-undead"));
  b.frame.action=true;b.frame.bonus=true;
  b.frame.casts={bonusSpell:true,slotSpell:true};
  b.frame.focus={spellName:"moonbeam",spellLevel:2,roundsCast:0};
  act(b,"end",1,pc);
  act(b,"advance",1,pc);
  return {b,pc};
}
const reaction=command.parse({kind:"opportunity",choice:"cast",spell:"magic missile",tier:1});
test("War Caster uses a reaction on departure, even after a bonus spell, and all missiles target the mover",()=>{
  const {b,pc}=fleeingCaster();
  assert.ok(b.opportunity.spells.some(s=>s.spell==="fire bolt"));
  assert.deepEqual(b.opportunity.spells.filter(s=>s.spell==="magic missile").map(s=>s.tier),[1,2,3]);
  assert.ok(!b.opportunity.spells.some(s=>["healing word","fireball","shield"].includes(s.spell)));
  assert.deepEqual(pc.spells.slotsUsed,{});
  const copy=structuredClone({b,pc});
  const events=act(b,reaction,1,pc);
  assert.equal(b.frame.enemies[0].currentHp,44);
  assert.equal(b.frame.enemies[0].position.q,1);
  assert.equal(b.frame.focus.spellName,"moonbeam");
  assert.equal(pc.spells.slotsUsed[1],1);
  assert.deepEqual(act(copy.b,reaction,1,copy.pc),events);
  assert.deepEqual(copy.b,b);
  assert.throws(()=>act(b,reaction,1,pc));
  assert.equal(pc.spells.slotsUsed[1],1);
});
test("War Caster rejects forged area targets, stale feat, lost slot, other edition and readied triggers",()=>{
  for(const alter of [
    (b,pc)=>{pc.classFeatures.feats=[]},
    (b,pc)=>{pc.spells.slotsUsed={1:99}},
    b=>{b.rules.edition="2024"},
    b=>{b.opportunity.readied=true},
    b=>{b.frame.conditions.push(status("silenced"))},
    b=>{b.frame.conditions.push(status("slow"))},
    b=>{b.frame.conditions.push(status("charmed","e"))},
    b=>{b.opportunity.path[0]={q:1,r:0}}
  ]){
    const {b,pc}=fleeingCaster();
    assert.throws(()=>act(b,{...reaction,spell:"fireball",tier:3},1,pc));
    alter(b,pc);
    const before=structuredClone({b,pc});
    assert.throws(()=>act(b,reaction,1,pc));
    assert.deepEqual({b,pc},before);
    act(b,{kind:"opportunity",choice:"pass"},1,pc);
  }
});
test("2014 War Caster gives advantage on concentration after damage, including damage absorbed by temporary HP",()=>{
  for(const feat of [false,true]){
    const b=fixture(),pc={...caster(),classFeatures:{feats:feat?["War Caster"]:[]}};
    b.frame.focus={spellName:"moonbeam",spellLevel:2,roundsCast:1};
    b.frame.temp=8;
    let next=0;
    const r=createResolver(()=>++next===1?1:19);
    hurtHero(b,pc,{attack:"Hit",dice:"4",damageType:"force",critical:false},false,r);
    assert.equal(!!b.frame.focus,feat);
    assert.equal(b.frame.temp,4);
    assert.equal(next,feat?2:1);
  }
});

const answered={kind:"opportunity",choice:"strike"},ignored={kind:"opportunity",choice:"pass"};
const afterAttack=c=>command.parse({...c,trigger:"afterAttack"});
const countAttacks=events=>events.filter(e=>e.kind==="attack").length;
function prepared(b,pc,c,roll=1){
  act(b,afterAttack(c),1,pc);
  assert.equal(b.ready.trigger,"afterAttack");
  act(b,"end",1,pc);
  return act(b,"advance",roll,pc);
}
test("a visible attack triggers Ready after that swing, then Hold Person interrupts the rest of Multiattack",()=>{
  const b=fixture("bandit_captain"),pc=caster();
  assert.equal(countAttacks(prepared(b,pc,ready("Hold Person",2))),1);
  assert.equal(b.phase,"reaction");
  assert.equal(b.opportunity.afterAttack,true);
  assert.deepEqual(b.sequence.weapons,["Scimitar","Dagger"]);
  const saved=JSON.parse(JSON.stringify(b));
  const release=act(b,answered,1,pc);
  assert.equal(countAttacks(release),0);
  assert.equal(b.sequence,undefined);
  assert.equal(b.frame.focus.spellName,"hold person");
  assert.equal(b.phase,"player");
  assert.equal(pc.spells.slotsUsed[2],1);
  assert.deepEqual(act(saved,answered,1,pc),release);
  assert.deepEqual(JSON.parse(JSON.stringify(b)),JSON.parse(JSON.stringify(saved)));
  assert.throws(()=>act(b,answered,1,pc));
});
test("passing preserves Ready for later attacks, a readied strike resumes only unrolled swings",()=>{
  const b=fixture("bandit_captain");
  assert.equal(countAttacks(prepared(b,hero,{kind:"ready"})),1);
  assert.equal(countAttacks(act(b,ignored)),1);
  assert.deepEqual(b.sequence.weapons,["Dagger"]);
  assert.ok(b.opportunity.afterAttack&&!b.reacted);
  const released=act(b,answered);
  assert.equal(countAttacks(released),2); // Readied strike and final dagger
  assert.ok(released.some(e=>e.message?.startsWith("Readied attack")));
  assert.equal(b.round,2);
  assert.ok(!b.ready&&!b.sequence&&!b.opportunity);
});
test("defensive reaction and concentration resolve before the after-attack spell prompt",()=>{
  for(const [choice,face,offer] of [["pass",19,true],["pass",1,false],["shield",1,false]]){
    const b=fixture(),pc=caster();
    assert.equal(countAttacks(prepared(b,pc,ready(),8)),1);
    assert.ok(b.pending.shield&&!b.opportunity);
    act(b,{kind:"react",choice},face,pc);
    assert.equal(!!b.opportunity?.afterAttack,offer);
    assert.equal(b.frame.hp,choice==="shield"?150:face===1?147:142);
    if(offer){
      const hp=b.frame.hp;
      act(b,answered,1,pc);
      assert.equal(b.frame.hp,hp);
      assert.equal(b.frame.enemies[0].currentHp,44);
    }
    assert.equal(b.phase,"player");
    assert.equal(pc.spells.slotsUsed[1],1);
    assert.equal(pc.spells.slotsUsed[2]??0,choice==="shield"?1:0);
  }
});
test("readied shots wait for the attack, respect range and consume ammunition exactly once",()=>{
  const pc={...hero,inventory:[{name:"Longbow",type:"weapon",equipped:true},{name:"Arrows",type:"ammo",quantity:2}]};
  const far=fixture();
  far.frame.enemies[0].position.q=3;
  prepared(far,pc,{kind:"ready",range:10});
  assert.equal(far.phase,"player");
  const b=fixture("zombie");
  b.frame.enemies[0].position.q=3;
  const trigger=prepared(b,pc,{kind:"ready",range:10});
  assert.equal(b.frame.enemies[0].position.q,1);
  assert.equal(countAttacks(trigger),1);
  assert.ok(b.opportunity.afterAttack&&b.opportunity.ranged);
  assert.equal(pc.inventory[1].quantity,2);
  assert.equal(countAttacks(act(b,answered,1,pc)),1);
  assert.equal(pc.inventory[1].quantity,1);
});
test("2014 Slow limits a monster to one swing, including after a passed readied trigger",()=>{
  const b=fixture("bandit_captain");
  b.frame.enemies[0].conditions.push(status("slow"));
  assert.equal(countAttacks(prepared(b,hero,{kind:"ready"})),1);
  assert.deepEqual(b.sequence.weapons,[]);
  assert.equal(countAttacks(act(b,ignored)),0);
  assert.equal(b.phase,"player");
});
test("Ready after attack rejects preview mode, unsupported triggers, Cure Wounds and invisible attackers",()=>{
  const b=fixture(),pc=caster();
  b.rules.edition="2024";
  assert.throws(()=>act(b,afterAttack({kind:"ready"})));
  assert.throws(()=>command.parse({kind:"ready",trigger:"anywhere"}));
  b.rules.edition="2014";
  assert.throws(()=>act(b,afterAttack(ready("Cure Wounds")),1,pc));
  b.frame.enemies[0].conditions.push(status("greater_invisibility","e"));
  prepared(b,pc,ready());
  assert.equal(b.phase,"player");
  assert.ok(!b.ready&&!b.opportunity);
});

test("Mage Fire Bolt is a spell attack, passing Counterspell and Shield cannot trigger a readied weapon response",()=>{
  for(const defense of ["shield","pass"]){
    const b=fixture("mage"),pc=caster();
    b.frame.enemies[0].position.q=2;
    b.effects=Object.fromEntries([4,3,3,3,1].map((n,i)=>["mage:e:"+(i+1),n]));
    pc.spells.known.push("Counterspell");
    prepared(b,pc,ready("Magic Missile",1,15));
    assert.equal(b.counter?.spell,"Fire Bolt");
    assert.equal(b.opportunity,undefined);
    const attack=act(b,{kind:"counter",tier:null},6,pc);
    assert.equal(countAttacks(attack),1);
    assert.equal(b.pending?.attack,"Fire Bolt");
    assert.equal(b.pending?.shield,2);
    assert.equal(b.sequence,undefined);
    const saved=JSON.parse(JSON.stringify(b));
    const events=act(saved,{kind:"react",choice:defense},12,pc);
    assert.equal(countAttacks(events),0);
    assert.equal(saved.frame.hp,defense==="shield"?150:130);
    assert.equal(saved.phase,"player");
    assert.ok(!saved.opportunity&&!saved.pending&&!saved.counter&&!saved.ready);
    assert.equal(pc.spells.slotsUsed[1],1);
    assert.equal(pc.spells.slotsUsed[2]??0,defense==="shield"?1:0);
  }
});

test("post-damage Rebuke and Ready are exclusive, and passing both resumes only unrolled attacks",()=>{
  const b=fixture("bandit_captain"),pc={...caster(),race:"tiefling"};
  prepared(b,pc,ready(),7);
  assert.ok(b.pending.shield&&!b.pending.rebuke&&!b.opportunity);
  act(b,{kind:"react",choice:"pass"},12,pc);
  assert.ok(b.pending.innateRebuke&&!b.opportunity);
  assert.equal(b.frame.hp,141);
  const copy=structuredClone(b),savedPC=structuredClone(pc);
  const rebuke=act(copy,{kind:"react",choice:"rebuke",tier:2,innate:true},1,savedPC);
  assert.equal(countAttacks(rebuke),2);
  assert.equal(copy.resources.features.infernalLegacy,1);
  assert.ok(!copy.opportunity&&!copy.sequence&&!copy.ready);
  assert.equal(copy.phase,"player");
  const deferred=act(b,{kind:"react",choice:"pass"},1,pc);
  assert.equal(countAttacks(deferred),0);
  assert.equal(b.frame.hp,141);
  assert.ok(!b.pending&&b.opportunity.afterAttack);
  assert.equal(countAttacks(act(b,ignored,1,pc)),1);
  assert.equal(b.sequence.weapons.length,1);
  assert.equal(countAttacks(act(b,ignored,1,pc)),1);
  assert.equal(b.sequence.weapons.length,0);
  assert.equal(countAttacks(act(b,ignored,1,pc)),0);
  assert.equal(b.frame.hp,141);
  assert.equal(b.phase,"player");
});

test("Auto Uncanny Dodge cannot silently consume the reaction reserved by Ready",()=>{
  const pc={...hero,class:"rogue"},b=fixture();
  b.rules.autoDodge=true;
  prepared(b,pc,{kind:"ready"},10);
  assert.ok(b.pending?.dodge&&!b.opportunity);
  const dodged=structuredClone(b);
  act(dodged,{kind:"react",choice:"dodge"},3,pc);
  assert.ok(!dodged.opportunity&&!dodged.ready);
  assert.equal(dodged.frame.hp,148);
  act(b,{kind:"react",choice:"pass"},3,pc);
  assert.equal(b.frame.hp,145);
  assert.ok(b.opportunity.afterAttack);
  act(b,answered,1,pc);
  assert.equal(b.phase,"player");
});

test("a weapon attack on a ridden mount also provokes the declared Ready trigger without repeating mount damage",()=>{
  const b=fixture(),pc={...hero,inventory:[{id:"horse",name:"Riding Horse",quantity:1}]};
  act(b,{kind:"mount",id:"horse"},1,pc);
  const triggered=prepared(b,pc,{kind:"ready"},10);
  assert.equal(countAttacks(triggered),1);
  assert.ok(b.opportunity?.afterAttack);
  assert.equal(b.mount.hp,5);
  assert.equal(b.frame.hp,150);
  act(b,ignored,1,pc);
  assert.equal(b.mount.hp,5);
  assert.equal(b.phase,"player");
});

test("2014 Slow limits a companion to one attack or a bonus-action recovery",()=>{
  const npc=innParty(8).find(p=>p.class.toLowerCase()==="fighter"),id="companion-"+npc.id;
  for(const wounded of [true,false]){
    const b=fixture();
    const ally={id,position:{q:0,r:1},conditions:[status("slow")],temporaryHp:0,currentHp:wounded?1:npc.maxHp};
    b.frame.party.push(ally);
    b.partyResources[id]={used:{}};
    b.initiative.combatants.splice(1,0,{id,type:"companion",initiative:21,isActive:true,name:npc.name});
    act(b,"end");
    const events=act(b,"advance");
    assert.equal(!!b.partyResources[id].wind,wounded);
    assert.equal(countAttacks(events),wounded?0:1);
  }
});

test("empty ammunition blocks Ready and stale shots cannot stall a turn after reconnect",()=>{
  const pc={...hero,inventory:[{name:"Longbow",type:"weapon",equipped:true},{name:"Arrows",type:"ammo",quantity:0}]};
  const b=fixture("zombie"),command=afterAttack({kind:"ready",range:10});
  assert.throws(()=>act(b,command,1,pc),/Out of arrows/);
  assert.equal(b.frame.action,false);
  pc.inventory[1].quantity=1;
  act(b,command,1,pc);
  act(b,"end",1,pc);
  pc.inventory[1].quantity=0;
  const resumed=JSON.parse(JSON.stringify(b));
  const events=act(resumed,"advance",1,pc);
  assert.ok(events.some(e=>e.message?.includes("Readied shot lost")));
  assert.equal(resumed.phase,"player");
  assert.equal(resumed.ready,undefined);
});

test("2014 Ready permits temporary denial but a blocked trigger cannot use a reaction",()=>{
  for(const id of ["slow","no_reactions"]){
    for(const choice of [{kind:"ready"},ready()]){
      const b=fixture("zombie"),pc=caster();
      b.frame.enemies[0].position.q=3;
      b.frame.conditions.push(status(id));
      const before=structuredClone({b,pc});
      assert.ok(readyOptions(pc,b).some(s=>s.spell==="magic missile"));
      assert.deepEqual({b,pc},before);
      act(b,choice,1,pc);
      assert.ok(b.ready&&b.frame.action&&!b.reacted);
      assert.equal(canRelease(b,"e"),false);
      act(b,"end",1,pc);
      act(b,"advance",1,pc);
      assert.equal(b.phase,"player");
      assert.ok(!b.ready&&!b.frame.focus&&!b.opportunity&&!b.reacted);
      assert.deepEqual(pc.spells.slotsUsed,choice.kind==="ready"?{}:{1:1});
    }
  }
});

test("Slow ending at turn end reopens a prepared weapon or spell after reload",()=>{
  for(const choice of [{kind:"ready"},ready()]){
    const pc=caster(),initial=fixture("zombie");
    initial.frame.enemies[0].position.q=3;
    initial.frame.conditions.push({...status("slow","e"),saveDC:14,saveType:"wis"});
    act(initial,choice,10,pc);
    assert.ok(initial.ready&&!initial.delayedCast);
    const b=JSON.parse(JSON.stringify(initial));
    act(b,"end",20,pc);
    assert.ok(!b.frame.conditions.some(c=>c.id==="slow"));
    act(b,"advance",1,pc);
    assert.ok(b.opportunity?.readied);
    act(b,answered,15,pc);
    assert.ok(b.frame.enemies[0].currentHp<50);
    assert.deepEqual(pc.spells.slotsUsed,choice.kind==="ready"?{}:{1:1});
  }
});

test("a delayed Ready cannot be completed in its trigger window or recycled as a targeted cast",()=>{
  const b=fixture("zombie"),pc=caster();
  b.frame.focus={spellName:"Bless",spellLevel:1,roundsCast:1};
  b.frame.conditions.push(status("bless"),status("slow","e"));
  const events=act(b,afterAttack(ready()),11,pc);
  assert.equal(events.filter(e=>e.kind==="roll").length,1);
  assert.ok(events.some(e=>e.message?.includes("Ready expires")));
  assert.ok(b.frame.action&&!b.frame.focus&&!b.ready&&!b.delayedCast&&!b.reacted);
  assert.ok(!b.frame.conditions.some(c=>c.id==="bless"));
  act(b,"end",1,pc);
  act(b,"advance",1,pc);
  assert.throws(()=>act(b,{kind:"feature",id:"finish-cast"},1,pc));
  assert.deepEqual(pc.spells.slotsUsed,{1:1});
});

test("2014 Ready can spend the action after a reaction, but no release can occur in that window",()=>{
  for(const choice of [afterAttack({kind:"ready"}),afterAttack(ready())]){
    const b=fixture(),pc=caster();
    b.reacted=true;
    b.frame.focus={spellName:"Bless",spellLevel:1,roundsCast:1};
    b.frame.conditions.push(status("bless"));
    assert.ok(readyOptions(pc,b).some(s=>s.spell==="magic missile"));
    act(b,choice,1,pc);
    assert.ok(b.reacted&&b.ready&&b.frame.action);
    assert.equal(b.frame.focus.spellName,choice.kind==="ready"?"Bless":"Readied spell");
    if(choice.kind==="readySpell"){
      assert.equal(canRelease(b,"e"),false);
      assert.equal(canRelease({...b,reacted:false},"e"),true);
      assert.ok(!b.frame.conditions.some(c=>c.id==="bless"));
    }
    const saved=JSON.parse(JSON.stringify(b));
    act(saved,"end",1,pc);
    assert.ok(saved.reacted&&saved.ready);
    assert.ok(!saved.opportunity);
    act(saved,"advance",1,pc);
    assert.equal(saved.phase,"player");
    assert.ok(!saved.opportunity&&!saved.ready&&!saved.reacted);
    assert.equal(saved.frame.enemies[0].currentHp,50);
    assert.equal(saved.frame.focus?.spellName,choice.kind==="ready"?"Bless":undefined);
    assert.deepEqual(pc.spells.slotsUsed,choice.kind==="ready"?{}:{1:1});
  }
  const preview=fixture();
  preview.rules.edition="2024";
  preview.reacted=true;
  assert.throws(()=>act(preview,{kind:"ready"}),/unavailable/i);
});

test("incapacity and Slow after a bonus action still prevent Ready",()=>{
  for(const alter of [b=>b.frame.conditions.push(status("stunned")),
    b=>{b.frame.bonus=true;b.frame.conditions.push(status("slow"))}]){
    for(const choice of [{kind:"ready"},ready()]){
      const b=fixture(),pc=caster();
      alter(b);
      const before=structuredClone({b,pc});
      assert.deepEqual(readyOptions(pc,b),[]);
      assert.throws(()=>advanceBattle(b,map,pc,choice,()=>assert.fail("unexpected die")));
      assert.deepEqual({b,pc},before);
    }
  }
});

test("new Slow or charm suppresses an already prepared hostile spell until the restriction ends",()=>{
  for(const id of ["slow","charmed"]){
    const b=fixture("zombie"),pc=caster();
    b.frame.enemies[0].position.q=3;
    act(b,ready(),1,pc);
    act(b,"end",1,pc);
    act(b,"advance",1,pc);
    assert.ok(b.opportunity.readied);
    const restored=JSON.parse(JSON.stringify(b));
    restored.frame.conditions.push(status(id,"e"));
    const before=structuredClone(restored);
    assert.equal(canRelease(restored,"e"),false);
    assert.throws(()=>act(restored,answered,1,pc),/release unavailable/);
    assert.deepEqual(restored,before);
    assert.deepEqual(pc.spells.slotsUsed,{1:1});
    restored.frame.conditions.pop();
    assert.ok(canRelease(restored,"e"));
    act(restored,answered,1,pc);
    assert.equal(restored.frame.enemies[0].currentHp,44);
    assert.deepEqual(pc.spells.slotsUsed,{1:1});
  }
});

const shock={kind:"cast",spell:"Shocking Grasp",tier:0,target:"e"};
const shockCaster=()=>{const pc=caster();pc.spells.cantripsKnown.push(shock.spell);return pc;};
const shocked=b=>b.frame.enemies[0].conditions.some(s=>s.id==="no_reactions"&&s.name===shock.spell);
test("2014 Shocking Grasp blocks opportunity attacks even through lightning immunity, then expires on the target's turn",()=>{
  const b=fixture("zombie"),pc=shockCaster();
  b.monsters[0].immunities=["lightning"];
  const reaction=b=>monsterReaction(b,b.frame.enemies[0],heroActor(b),{q:0,r:-1});
  assert.ok(reaction(b));
  act(b,shock,15,pc);
  assert.equal(b.frame.enemies[0].currentHp,50);
  assert.ok(shocked(b)&&!reaction(b));
  assert.ok(!b.spentReactions?.length);
  const restored=JSON.parse(JSON.stringify(b));
  act(restored,"end",1,pc);
  assert.ok(shocked(restored));
  act(restored,"advance",1,pc);
  assert.ok(!shocked(restored)&&reaction(restored));
});

test("Shocking Grasp released on entry persists across the player's turn, leaves unrelated denials alone",()=>{
  const b=fixture("zombie"),pc=shockCaster();
  b.frame.enemies[0].position.q=3;
  act(b,ready(shock.spell,0),1,pc);
  act(b,"end",1,pc);
  act(b,"advance",1,pc);
  assert.ok(b.opportunity.readied);
  act(b,answered,15,pc);
  assert.ok(shocked(b));
  if(b.pending)act(b,{kind:"react",choice:"pass"},1,pc);
  assert.equal(b.phase,"player");
  assert.ok(shocked(b));
  b.frame.enemies[0].conditions.push(status("no_reactions","other"));
  act(b,"end",1,pc);
  act(b,"advance",1,pc);
  assert.ok(!shocked(b));
  assert.ok(b.frame.enemies[0].conditions.some(s=>s.id==="no_reactions"&&s.source==="other"));
});

test("a miss or the 2024 preview cannot grant the 2014 Shocking Grasp rider",()=>{
  for(const edition of ["2014","2024"]){
    const b=fixture(),pc=shockCaster();
    b.rules.edition=edition;
    act(b,shock,edition==="2014"?1:15,pc);
    assert.equal(shocked(b),false);
  }
});

test("Shocking Grasp advantage requires explicit metal armor, not leather or a shield",()=>{
  const id="test-armored-target";
  try{
    for(const [armorType,expected] of [["chain mail, shield",2],["studded leather, shield",1],["natural armor",1],[undefined,1]]){
      MONSTER_REGISTRY[id]={...MONSTER_REGISTRY.goblin,id,armorType};
      const b=fixture(id),pc=shockCaster();
      const roll=act(b,shock,15,pc).find(e=>e.kind==="roll"&&e.sides===20);
      assert.equal(roll.faces.length,expected);
    }
  }finally{delete MONSTER_REGISTRY[id];}
});

const readyHealing=trigger=>command.parse({...ready("Cure Wounds"),trigger});
test("2014 manual Cure Wounds pauses on entry and resumes the companion once, including after reload",()=>{
  for(const choice of [answered,ignored]){
    const {b,pc,ally,max}=medic();
    act(b,readyHealing("allyEntry"),1,pc);
    act(b,"end",1,pc);
    assert.equal(countAttacks(act(b,"advance",1,pc)),0);
    assert.equal(b.phase,"reaction");
    assert.equal(b.opportunity.healing,"allyEntry");
    assert.equal(b.opportunity.mover,ally.id);
    assert.equal(ally.currentHp,max-10);
    assert.equal(pc.spells.slotsUsed[1],1);
    assert.throws(()=>act(b,reaction,1,pc));
    const copy=JSON.parse(JSON.stringify({b,pc}));
    const events=act(b,choice,1,pc);
    assert.equal(countAttacks(events),2);
    assert.equal(ally.currentHp,choice===answered?max-6:max-10);
    assert.equal(b.phase,"others");
    assert.equal(!!b.reacted,choice===answered);
    assert.equal(!!b.ready,choice===ignored);
    assert.equal(!!b.frame.focus,choice===ignored);
    assert.deepEqual(pc.spells.slotsUsed,{1:1});
    assert.deepEqual(act(copy.b,choice,1,copy.pc),events);
    assert.deepEqual(JSON.parse(JSON.stringify(copy.b)),JSON.parse(JSON.stringify(b)));
    assert.throws(()=>act(b,choice,1,pc));
  }
});
function woundedAlly(template="zombie",trigger="allyHit"){
  const {pc,b,ally,max}=medic();
  b.monsters[0].template=template;
  b.frame.enemies[0].position={q:2,r:0};
  ally.position={q:1,r:0};
  b.initiative.combatants.push(b.initiative.combatants.splice(1,1)[0]);
  act(b,readyHealing(trigger),1,pc);
  b.effects={hidden:20};
  b.frame.conditions.push(status("hidden"));
  act(b,"end",1,pc);
  return {pc,b,ally,max};
}
test("healing an ally dropped by a visible attacker costs the pre-paid slot once and stops death saves",()=>{
  const {b,pc,ally}=woundedAlly();
  ally.currentHp=1;
  assert.equal(countAttacks(act(b,"advance",19,pc)),1);
  assert.equal(ally.currentHp,0);
  assert.equal(b.opportunity?.healing,"allyHit");
  assert.equal(b.opportunity.target,ally.id);
  assert.equal(b.opportunity.mover,"e");
  assert.equal(b.phase,"reaction");
  const copy=JSON.parse(JSON.stringify({b,pc}));
  const result=act(b,answered,1,pc);
  assert.equal(countAttacks(result),0);
  assert.equal(ally.currentHp,4);
  assert.ok(!b.deathSaves?.[ally.id]&&!b.sequence&&!b.ready&&!b.frame.focus);
  assert.ok(b.reacted);
  assert.deepEqual(pc.spells.slotsUsed,{1:1});
  assert.deepEqual(act(copy.b,answered,1,copy.pc),result);
});
test("passing the first healing trigger preserves the spell through the next swing, never repeating damage",()=>{
  const {b,pc,ally}=woundedAlly("bandit_captain");
  assert.equal(countAttacks(act(b,"advance",19,pc)),1);
  assert.equal(b.opportunity?.healing,"allyHit");
  const first=ally.currentHp;
  assert.equal(countAttacks(act(b,ignored,19,pc)),1);
  assert.equal(b.opportunity?.healing,"allyHit");
  assert.equal(b.sequence.weapons.length,1);
  assert.ok(ally.currentHp<first&&b.frame.focus&&!b.reacted);
  const second=ally.currentHp;
  assert.equal(countAttacks(act(b,answered,1,pc)),1);
  assert.equal(ally.currentHp,second+4);
  assert.ok(!b.ready&&!b.opportunity&&!b.sequence);
});
test("the HP loss trigger ignores misses, temporary HP, unseen attacks, denied reactions and unrelated triggers",()=>{
  for(const flag of ["miss","temp","blind","hidden","denied","entry"]){
    const {b,pc,ally}=woundedAlly("zombie",flag==="entry"?"allyEntry":"allyHit");
    if(flag==="temp")ally.temporaryHp=100;
    if(flag==="blind")b.frame.conditions.push(status("blinded"));
    if(flag==="hidden")b.frame.enemies[0].conditions.push(status("greater_invisibility","e"));
    if(flag==="denied")b.frame.conditions.push(status("no_reactions"));
    act(b,"advance",flag==="miss"?1:19,pc);
    assert.equal(b.opportunity,undefined,flag);
    assert.ok(!b.reacted&&b.ready,flag);
  }
  for(const trigger of ["allyEntry","allyHit"]){
    const {b,pc}=medic();
    assert.throws(()=>act(b,{...ready(),trigger},1,pc));
    b.rules.edition="2024";
    assert.throws(()=>act(b,readyHealing(trigger),1,pc));
    assert.deepEqual(pc.spells.slotsUsed,{});
  }
});

test("entry pause saves only the unused companion path and cannot renew speed or Second Wind",()=>{
  const {b,pc,ally}=medic();
  const terrain={...map,"-1,1":5,"-2,1":5,"-3,1":5,"-4,1":5,"-5,1":5};
  b.frame.enemies[0].position={q:-5,r:1};
  ally.currentHp=1;
  act(b,readyHealing("allyEntry"),1,pc);
  act(b,"end",1,pc);
  const run=(state,command)=>advanceBattle(state,terrain,pc,command,()=>1).events;
  const first=run(b,{kind:"advance"});
  assert.equal(first.filter(e=>e.name?.includes("Second Wind")).length,1);
  assert.ok(b.opportunity.path.length>0);
  const copy=JSON.parse(JSON.stringify(b));
  const last=b.opportunity.path.at(-1);
  const events=run(copy,ignored);
  assert.equal(events.filter(e=>e.name?.includes("Second Wind")).length,0);
  assert.deepEqual(copy.frame.party[0].position,last);
  assert.equal(copy.frame.party[0].currentHp,ally.currentHp);
  assert.ok(copy.ready&&!copy.reacted);
  assert.deepEqual(pc.spells.slotsUsed,{1:1});
});

const afterCast=c=>command.parse({...c,trigger:"afterCast"});
test("2014 Ready after casting resolves all darts and concentration before a replayable response",()=>{
  for(const [shield,face,offer] of [[false,19,true],[false,1,false],[true,19,false]]){
    const b=fixture("mage"),pc=caster();
    b.spentReactions=["e"]; // The Mage can't Counterspell preparation.
    act(b,afterCast(ready("Hold Person",2)),1,pc);
    act(b,"end",1,pc);
    act(b,"advance",1,pc);
    assert.equal(b.counter.spell,"Magic Missile");
    assert.ok(!b.opportunity);
    act(b,{kind:"counter",tier:null,shield},face,pc);
    assert.equal(b.frame.hp,shield?150:face===1?144:135);
    assert.equal(!!b.opportunity,offer);
    assert.equal(b.effects["mage:e:1"],1);
    if(offer){
      assert.equal(b.opportunity.afterCast,"Magic Missile");
      const saved=JSON.parse(JSON.stringify(b)),sheet=structuredClone(pc);
      const events=act(b,answered,1,pc);
      assert.equal(b.frame.focus.spellName,"hold person");
      assert.equal(b.frame.hp,135);
      assert.equal(b.effects["mage:e:1"],1);
      assert.deepEqual(act(saved,answered,1,sheet),events);
      assert.equal(pc.spells.slotsUsed[2],1);
      assert.throws(()=>act(b,answered,1,pc));
    }
    assert.equal(b.phase,"player");
  }
});

test("Ready after casting requires a visible caster in range before and after spell resolution",()=>{
  for(const [round,q,hidden,offer] of [[1,1,false,true],[1,2,false,false],[3,1,true,false],[4,1,false,false]]){
    const b=fixture("mage");
    b.round=round;
    b.frame.enemies[0].position.q=q;
    if(hidden)b.frame.enemies[0].conditions.push(status("invisibility","e"));
    act(b,afterCast({kind:"ready"}));
    act(b,"end");act(b,"advance");
    assert.equal(!!b.opportunity,offer);
    if(offer){
      const hp=b.frame.hp;
      assert.equal(countAttacks(act(b,answered)),1);
      assert.equal(b.frame.hp,hp);
    }
    assert.equal(b.phase,"player");
  }
  const b=fixture("mage");
  assert.throws(()=>act(b,afterCast(ready("Cure Wounds")),1,caster()));
  b.rules.edition="2024";
  assert.throws(()=>act(b,afterCast({kind:"ready"})));
});

test("Passing Counterspell permits a readied shot, passing Ready never replays the cast",()=>{
  for(const tier of [null,3]){
    const b=fixture("mage"),pc=caster();
    pc.spells.known.push("Counterspell");
    pc.inventory=[{name:"Longbow",type:"weapon",equipped:true},{name:"Arrows",type:"ammo",quantity:2}];
    act(b,afterCast({kind:"ready",range:10}),1,pc);
    act(b,"end",1,pc);act(b,"advance",1,pc);
    act(b,{kind:"counter",tier},1,pc);
    assert.equal(!!b.opportunity,tier===null);
    if(tier===null){
      assert.ok(b.opportunity.ranged);
      act(b,ignored,1,pc);
    }
    assert.equal(b.frame.hp,tier===null?144:150);
    assert.equal(b.phase,"player");
    assert.equal(pc.inventory[1].quantity,2);
    assert.equal(b.effects["mage:e:1"],1);
  }
});

test("Ready after Fire Bolt survives a saved Shield decision but cannot spend the reaction twice",()=>{
  for(const choice of ["pass","shield"]){
    const b=fixture("mage"),pc=caster();
    b.frame.enemies[0].position.q=2;
    b.effects=Object.fromEntries([4,3,3,3,1].map((n,i)=>["mage:e:"+(i+1),n]));
    pc.spells.known.push("Counterspell");
    act(b,afterCast(ready("Magic Missile",1,15)),1,pc);
    act(b,"end",1,pc);act(b,"advance",1,pc);
    assert.equal(countAttacks(act(b,{kind:"counter",tier:null},6,pc)),1);
    assert.equal(b.pending.attack,"Fire Bolt");
    assert.ok(!b.opportunity);
    const saved=JSON.parse(JSON.stringify(b));
    assert.equal(countAttacks(act(saved,{kind:"react",choice},12,pc)),0);
    if(choice==="pass"){
      assert.equal(saved.opportunity.afterCast,"Fire Bolt");
      assert.equal(saved.ready.completedCast,undefined);
      act(saved,answered,1,pc);
      assert.equal(saved.frame.enemies[0].currentHp,44);
    }
    assert.equal(saved.frame.hp,choice==="pass"?130:150);
    assert.equal(saved.phase,"player");
    assert.ok(!saved.opportunity&&!saved.ready);
    assert.equal(pc.spells.slotsUsed[1],1);
  }
});

function spellMedic(trigger="allySpell"){
  const {pc,b,ally}=medic();
  b.monsters[0].template="mage";
  b.frame.enemies[0].position={q:3,r:0};
  ally.position={q:1,r:0};
  b.initiative.combatants.push(b.initiative.combatants.splice(1,1)[0]);
  b.spentReactions=["e"];
  act(b,readyHealing(trigger),1,pc);
  b.effects={hidden:20};
  b.frame.conditions.push(status("hidden"));
  act(b,"end",1,pc);
  return {pc,b,ally};
}

test("a visible spell wounding a companion offers one prepaid heal after all darts, persisted across reload",()=>{
  for(const choice of [answered,ignored]){
    const {pc,b,ally}=spellMedic();
    const before=ally.currentHp;
    act(b,"advance",1,pc);
    assert.equal(ally.currentHp,before-6);
    assert.equal(b.opportunity.healing,"allySpell");
    assert.equal(b.opportunity.target,ally.id);
    assert.equal(b.opportunity.afterCast,"Magic Missile");
    const copy=JSON.parse(JSON.stringify({b,pc}));
    const events=act(b,choice,1,pc);
    assert.deepEqual(act(copy.b,choice,1,copy.pc),events);
    assert.equal(ally.currentHp,before-6+(choice===answered?4:0));
    assert.equal(b.effects["mage:e:1"],1);
    assert.equal(!!b.reacted,choice===answered);
    assert.equal(!!b.ready,choice===ignored);
    assert.deepEqual(pc.spells.slotsUsed,{1:1});
    assert.throws(()=>act(b,choice,1,pc));
  }
});

test("a readied spell heal requires touch range, actual HP lost, a perceived cast, and a free reaction",()=>{
  for(const flag of ["temp","unseen","far","spent","denied"]){
    const {pc,b,ally}=spellMedic();
    if(flag==="temp")ally.temporaryHp=10;
    if(flag==="unseen")b.frame.enemies[0].conditions.push(status("invisibility","e"));
    if(flag==="far")ally.position.q=2;
    if(flag==="spent")b.reacted=true;
    if(flag==="denied")b.frame.conditions.push(status("no_reactions"));
    act(b,"advance",1,pc);
    assert.equal(b.opportunity,undefined,flag);
    assert.deepEqual(pc.spells.slotsUsed,{1:1});
  }
});

test("a blast checks concentration before offering Cure Wounds to the lowest HP companion who lost HP",()=>{
  for(const face of [1,19]){
    const {pc,b,ally}=spellMedic();
    b.effects={};
    b.frame.conditions=[];
    b.round=2;
    b.frame.enemies[0].position.q=6;
    const ranger=innParty(8).find(n=>n.class==="Ranger"),id="companion-"+ranger.id;
    const other={id,position:{q:0,r:1},conditions:[],temporaryHp:0,currentHp:30};
    b.frame.party.push(other);
    b.partyResources[id]={used:{}};
    b.initiative.combatants.push({id,type:"companion",initiative:4,isActive:true,name:ranger.name,maxHp:ranger.maxHp});
    const originalHp=ally.currentHp;
    const events=advanceBattle(b,{...map,"4,0":5,"5,0":5,"6,0":5},pc,{kind:"advance"},n=>n===20?face:1).events;
    assert.ok(events.some(e=>e.name?.includes("Fireball")));
    assert.ok(ally.currentHp<originalHp);
    assert.ok(other.currentHp<30);
    assert.equal(b.opportunity?.target,face===1?undefined:id);
    assert.equal(!!b.ready,face!==1);
  }
});

test("weapon Ready distinguishes hits, misses and intended recipients even when temporary HP absorbs everything",()=>{
  for(const trigger of ["afterHit","afterMiss","attacksHero","attacksAlly"]){
    for(const face of [1,19]){
      const b=fixture();
      b.frame.temp=50;
      act(b,command.parse({kind:"ready",trigger}));
      act(b,"end");
      act(b,"advance",face);
      assert.equal(b.frame.hp,150);
      const expected=trigger==="attacksHero"||trigger===(face===1?"afterMiss":"afterHit");
      assert.equal(b.opportunity?.attackTrigger,expected?trigger:undefined,trigger+" face "+face);
      if(expected){
        act(b,answered);
        assert.equal(b.phase,"player");
      }
    }
    const preview=fixture();
    preview.rules.edition="2024";
    assert.throws(()=>act(preview,{kind:"ready",trigger}));
    assert.throws(()=>act(fixture(),{...ready("Cure Wounds"),trigger},1,caster()));
  }
});

test("Ready on a hit survives save and reload between Shield and Rebuke and only fires once",()=>{
  const b=fixture("bandit_captain"),pc={...caster(),race:"tiefling"};
  act(b,command.parse({...ready(),trigger:"afterHit"}),1,pc);
  act(b,"end",1,pc);
  act(b,"advance",7,pc);
  assert.ok(b.pending.shield&&!b.opportunity);
  const saved=JSON.parse(JSON.stringify({b,pc}));
  for(const {b:battle,pc:sheet} of [{b,pc},saved]){
    act(battle,{kind:"react",choice:"pass"},12,sheet);
    assert.ok(battle.pending.innateRebuke&&!battle.opportunity);
    act(battle,{kind:"react",choice:"pass"},1,sheet);
    assert.equal(battle.opportunity.attackTrigger,"afterHit");
    assert.equal(battle.sequence.weapons.length,2);
    assert.equal(countAttacks(act(battle,answered,1,sheet)),2);
    assert.equal(battle.phase,"player");
    assert.equal(sheet.spells.slotsUsed[1],1);
    assert.equal(battle.frame.hp,141);
    assert.ok(!battle.ready&&!battle.sequence);
  }
  assert.deepEqual(JSON.parse(JSON.stringify(b)),JSON.parse(JSON.stringify(saved.b)));
});

test("a missed attack against an ally can release a spell targeting the attacker",()=>{
  for(const trigger of ["attacksAlly","attacksHero","afterMiss","afterHit"]){
    const {pc,b,ally}=medic();
    b.monsters[0].template="zombie";
    b.frame.enemies[0].position={q:2,r:0};
    ally.position={q:1,r:0};
    b.initiative.combatants.push(b.initiative.combatants.splice(1,1)[0]);
    act(b,command.parse({...ready("Magic Missile",1,10),trigger}),1,pc);
    b.effects={hidden:20};
    b.frame.conditions.push(status("hidden"));
    act(b,"end",1,pc);
    act(b,"advance",1,pc);
    const expected=trigger==="attacksAlly"||trigger==="afterMiss";
    assert.equal(b.opportunity?.attackTrigger,expected?trigger:undefined);
    if(expected){
      const hp=b.frame.enemies[0].currentHp;
      assert.equal(b.opportunity.target,ally.id);
      act(b,answered,1,pc);
      assert.ok(b.frame.enemies[0].currentHp<hp);
    }
  }
});

function woundedByBlast(trigger="allySpell",hp=30){
  const {pc,b,ally}=spellMedic(trigger);
  b.effects={};
  b.frame.conditions=[];
  b.round=2;
  b.frame.enemies[0].position.q=6;
  const ranger=innParty(8).find(n=>n.class==="Ranger"),id="companion-"+ranger.id;
  const other={id,position:{q:0,r:1},conditions:hp===29?[status("paralyzed")]:[],temporaryHp:0,currentHp:hp};
  b.frame.party.push(other);
  b.partyResources[id]={used:{}};
  b.initiative.combatants.push({id,type:"companion",initiative:4,isActive:true,name:ranger.name,maxHp:ranger.maxHp});
  advanceBattle(b,{...map,"4,0":5,"5,0":5,"6,0":5},pc,{kind:"advance"},n=>n===20?19:hp===29?n:1);
  return {pc,b,ally,other};
}

test("one Fireball offers each wounded companion, with one prepaid heal for the chosen recipient after reload",()=>{
  const {pc,b,ally,other}=woundedByBlast();
  assert.deepEqual(b.opportunity.recipients.map(x=>x.id),[other.id,ally.id]);
  const prior=b.frame.party.map(a=>a.currentHp);
  for(const recipient of [ally.id,other.id,undefined]){
    const cmd=command.parse({...answered,recipient});
    const copy=JSON.parse(JSON.stringify({b,pc}));
    const selected=recipient??other.id;
    act(copy.b,cmd,1,copy.pc);
    assert.deepEqual(copy.b.frame.party.map(a=>a.currentHp),b.frame.party.map((a,i)=>prior[i]+(a.id===selected?4:0)));
    assert.equal(copy.b.reacted,true);
    assert.ok(!copy.b.ready&&!copy.b.opportunity);
    assert.deepEqual(copy.pc.spells.slotsUsed,{1:1});
    assert.throws(()=>act(copy.b,cmd,1,copy.pc));
  }
});

test("forged, out-of-range, non-healing and pass choices cannot redirect a readied spell",()=>{
  const {pc,b,ally}=woundedByBlast();
  const deny=c=>{
    const snapshot=structuredClone({pc,b});
    assert.throws(()=>act(b,c,1,pc),/recipient|unavailable/);
    assert.deepEqual({pc,b},snapshot);
  };
  deny({...answered,recipient:"player"});
  deny({...answered,recipient:"e"});
  deny({...ignored,recipient:ally.id});
  b.frame.party[0].position.q=2;
  deny({...answered,recipient:ally.id});
  act(b,ignored,1,pc);
  assert.ok(!b.reacted&&b.ready&&!b.opportunity);
  const shot=fixture("zombie");
  shot.frame.enemies[0].position.q=3;
  act(shot,{kind:"ready"});
  act(shot,"end");
  act(shot,"advance");
  assert.throws(()=>act(shot,{...answered,recipient:ally.id}),/recipient/);
});

test("the 0 HP trigger ignores lesser injuries and offers only companions actually dropped by the spell",()=>{
  const hurt=woundedByBlast("allySpellDown");
  assert.ok(!hurt.b.opportunity&&hurt.b.ready);
  const {b,pc,ally,other}=woundedByBlast("allySpellDown",29);
  assert.equal(b.frame.party[1].currentHp,0);
  assert.equal(b.opportunity.healing,"allySpellDown");
  assert.deepEqual(b.opportunity.recipients.map(t=>t.id),[other.id]);
  assert.throws(()=>act(b,{...answered,recipient:ally.id},1,pc),/recipient/);
  act(b,{...answered,recipient:other.id},1,pc);
  assert.equal(b.frame.party[1].currentHp,4);
  assert.ok(!b.deathSaves?.[other.id]);
  assert.deepEqual(pc.spells.slotsUsed,{1:1});
});

test("a visible step already in range opens Ready again after passing without recharging the slot",()=>{
  const b=fixture("zombie"),pc=caster();
  b.frame.enemies[0].position.q=3;
  act(b,command.parse({...ready("Magic Missile",1,20),trigger:"afterMove"}),1,pc);
  act(b,"end",1,pc);act(b,"advance",1,pc);
  assert.equal(b.opportunity.afterMove,true);
  assert.equal(b.opportunity.movementSpent,5);
  assert.equal(b.frame.enemies[0].position.q,2);
  act(b,{kind:"opportunity",choice:"pass"},1,pc);
  assert.equal(b.opportunity.afterMove,true);
  assert.equal(b.opportunity.movementSpent,10);
  assert.equal(b.frame.enemies[0].position.q,1);
  const saved=JSON.parse(JSON.stringify(b)),sheet=structuredClone(pc);
  const release={kind:"opportunity",choice:"strike"};
  assert.deepEqual(act(b,release,1,pc),act(saved,release,1,sheet));
  assert.equal(pc.spells.slotsUsed[1],1);
  assert.equal(b.frame.enemies[0].currentHp,44);
  assert.ok(!b.opportunity&&!b.ready);
  assert.throws(()=>act(b,release,1,pc));
  const preview=fixture();preview.rules.edition="2024";
  assert.throws(()=>act(preview,{kind:"ready",trigger:"afterMove"}));
  assert.throws(()=>act(fixture(),{...ready("Cure Wounds"),trigger:"afterMove"},1,caster()));
});
