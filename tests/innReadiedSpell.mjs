// node --import tsx tests/innReadiedSpell.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
import {INN_BOSSES} from "../shared/innBosses.ts";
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
