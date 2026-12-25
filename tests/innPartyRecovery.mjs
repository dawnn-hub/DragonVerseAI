// Run with node --import tsx --test tests/innPartyRecovery.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
import {fall} from "../server/actorTurns.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {advanceRecruitTime,partyBudget,finishSaves,recordParty,recruitVitals,restoreParty,restAllies,wakeStableHero,waitForRecovery,waitThroughTrance} from "../server/partyRecovery.ts";
import {care,restVitals} from "../server/innVitals.ts";
import {innParty} from "../shared/innParty.ts";
import {enterDrainApplications,recordDrainVitals} from "../server/drainLedger.ts";

const hero={id:"pc",name:"Aster",class:"fighter",level:8,race:"human",str:16,dex:14,con:14,int:10,wis:12,cha:10};
const roster=innParty(hero.level);
const fighter=roster.find(n=>n.class==="Fighter"),wizard=roster.find(n=>n.class==="Wizard");
const id=npc=>"companion-"+npc.id;
const stable={dead:false,stable:true,successes:0,failures:0};
const dying={...stable,stable:false};
const dead={...dying,dead:true,failures:3};
const noDie=()=>assert.fail("Unexpected roll");
const terrain=Object.fromEntries(Array.from({length:8},(_,q)=>[q+",0",5]));
const strike={kind:"strike",target:"foe"};
const rolls=events=>events.filter(e=>e.kind==="roll");

test("tracked Life Drain persists across encounters without changing an older aggregate cap",()=>{
  const f=id(fighter),w=id(wizard);
  const first={rules:{edition:"2014"},drain:{player:12,[f]:9,[w]:7},
    drainApplications:{player:[{id:"older:0:0",amount:6}],[f]:[{id:"0:0",amount:9}]}};
  const saved=JSON.parse(JSON.stringify(recordDrainVitals(first)));
  assert.deepEqual(saved,{drain:first.drain,drainApplications:first.drainApplications});
  const next={rules:{edition:"2014"},drain:{player:12,[w]:7}};
  enterDrainApplications(next,saved.drainApplications);
  assert.deepEqual(next.drainApplications,{player:first.drainApplications.player});
  assert.notEqual(next.drainApplications.player,saved.drainApplications.player);
  assert.deepEqual(recordDrainVitals(next,saved),saved);
  next.drain.player=6;
  next.drainApplications.player=[];
  assert.deepEqual(recordDrainVitals(next,saved),
    {drain:{player:6,[f]:9,[w]:7},drainApplications:{[f]:[{id:"0:0",amount:9}]}});
  const preview={rules:{edition:"2024"},drain:{player:0}};
  enterDrainApplications(preview,saved.drainApplications);
  assert.equal(preview.drainApplications,undefined);
  assert.deepEqual(recordDrainVitals(preview,saved),saved);
});

test("invalid or duplicate Life Drain applications never erase or inflate the aggregate",()=>{
  const id="same",b={rules:{edition:"2014"},drain:{player:9}};
  for(const malformed of [
    [{id,amount:10}],
    [{id,amount:2},{id,amount:2}],
    [{id,amount:5},{id:"other",amount:5}],
    [{id:"",amount:2}],
    [{id,amount:0}],
    [{id,amount:"2"}],
    [{id,"amount":2.5}],
    [null],
    {id,amount:2}
  ]){
    enterDrainApplications(b,{player:malformed});
    assert.equal(b.drainApplications,undefined);
    assert.deepEqual(recordDrainVitals({...b,drainApplications:{player:malformed}}),
      {drain:{player:9},drainApplications:undefined});
  }
});

test("only an eligible 2014 long rest clears matching tracked Life Drain",()=>{
  const f=id(fighter),p={hp:12,spent:0,drain:{player:4,[f]:5},
    drainApplications:{player:[{id:"a",amount:4}],[f]:[{id:"b",amount:5}]},
    allies:{[f]:{hp:0,spent:0,used:{},wind:false,fallen:stable,wakeHours:1}}};
  const preview=restVitals(hero,structuredClone(p),true,"2024","preview");
  assert.deepEqual(preview.drainApplications,p.drainApplications);
  const rested=restVitals(hero,p,true,"2014","camp");
  restAllies(hero,rested,true,"2014",noDie);
  assert.deepEqual(rested.drain,{[f]:5});
  assert.deepEqual(rested.drainApplications,{[f]:[{id:"b",amount:5}]});
  restAllies(hero,rested,true,"2014",noDie);
  assert.equal(rested.drain,undefined);
  assert.equal(rested.drainApplications,undefined);
  assert.ok(p.drainApplications.player);
});

function setup(...companions){
  const party=companions.map((npc,i)=>({id:id(npc),position:{q:0,r:1+i},currentHp:0,temporaryHp:0,conditions:[]}));
  const enemy={id:"foe",position:{q:1,r:0},conditions:[],currentHp:1,temporaryHp:0};
  return {id:"b",phase:"player",round:1,revision:0,levels:[hero.level],maxHp:50,position:{q:0,r:0},
    rules:{edition:"2014",flanking:false,autoDodge:false},slots:0,movement:0,
    frame:{hp:50,temp:0,action:false,bonus:false,conditions:[],party,enemies:[enemy]},
    monsters:[{id:enemy.id,name:"Goblin",template:"goblin",ac:12,maxHp:7,resistances:[],immunities:[],vulnerabilities:[]}],
    partyResources:Object.fromEntries(party.map(a=>[a.id,{used:{},wind:false}])),
    deathSaves:Object.fromEntries(party.map(a=>[a.id,{...dying}])),
    initiative:{currentIndex:0,combatants:[
      {id:"player",name:hero.name,type:"player",isActive:true,initiative:22},
      ...companions.map((n,i)=>({id:id(n),name:n.name,type:"companion",isActive:false,initiative:20-i})),
      {id:enemy.id,name:"Goblin",type:"enemy",isActive:true,initiative:10}
    ]}};
}

test("last hostile falls, a natural 20 revives a companion who can immediately stabilize another",()=>{
  const b=setup(fighter,wizard);
  b.deathSaves[id(wizard)].failures=2;
  const result=advanceBattle(b,terrain,hero,strike,s=>s);
  assert.equal(result.phase,"won");
  assert.equal(b.frame.party[0].currentHp,1);
  assert.equal(b.initiative.combatants[1].currentHp,1);
  assert.equal(b.deathSaves[id(fighter)],undefined);
  assert.deepEqual(b.deathSaves[id(wizard)],stable);
  assert.equal(rolls(result.events).filter(e=>e.name.includes("Death save")).length,1);
  assert.ok(rolls(result.events).some(e=>e.name.includes(fighter.name+" · Medicine")));
  finishSaves(b,hero,noDie,[]);
});

test("post-battle Medicine prioritizes the ally closest to death and respects hero training",()=>{
  const b=setup(fighter,wizard);
  b.phase="won";
  b.initiative.currentIndex=3;
  b.deathSaves[id(wizard)].failures=2;
  const events=[];
  finishSaves(b,{...hero,skills:{medicine:{expertise:true}}},()=>3,events);
  assert.ok(rolls(events)[0].name.endsWith(wizard.name));
  assert.equal(rolls(events)[0].total,10);
  assert.deepEqual(b.deathSaves[id(wizard)],stable);
  assert.deepEqual(b.deathSaves[id(fighter)],stable);
});

test("a companion's killing blow does not grant victory if the hero dies before receiving aid",()=>{
  const b=setup(fighter);
  b.initiative.currentIndex=1;
  b.initiative.combatants[1].isActive=true;
  b.phase="others";
  b.frame.hp=0;
  b.deathSaves={player:{...dying,failures:1}};
  Object.assign(b.frame.party[0],{currentHp:fighter.maxHp,position:{q:5,r:0}});
  b.frame.enemies[0].position.q=6;
  let attacks=0;
  const result=advanceBattle(b,terrain,hero,{kind:"advance"},s=>s===20&&attacks++?1:Math.min(s,16));
  assert.equal(b.frame.enemies[0].currentHp,0);
  assert.ok(b.deathSaves.player.dead);
  assert.equal(result.phase,"lost");
});

test("retreat finishes death saves without free Medicine, including five-roll stabilization, and leaves 2024 unchanged",()=>{
  const b=setup(fighter),copy=structuredClone(b);
  const dice=[10,2,10,2,10];
  const result=advanceBattle(b,terrain,hero,{kind:"leave"},()=>dice.shift());
  assert.equal(result.phase,"left");
  assert.equal(dice.length,0);
  assert.equal(rolls(result.events).length,5);
  assert.deepEqual(b.deathSaves[id(fighter)],stable);
  copy.rules.edition="2024";
  advanceBattle(copy,terrain,hero,{kind:"leave"},noDie);
  assert.deepEqual(copy.deathSaves[id(fighter)],dying);
});

test("the party ledger preserves spell and recovery expenditure across reload and excludes summons",()=>{
  const b=setup(fighter,wizard);
  b.frame.party[1].currentHp=9;
  b.deathSaves[id(fighter)]={...stable};
  b.partyResources[id(fighter)].wind=true;
  b.partyResources[id(wizard)].used={1:2,2:1};
  b.summons={ids:["summon-0"]};
  b.frame.party.push({id:"summon-0",currentHp:12});
  b.partyResources["summon-0"]={used:{},wind:true};
  const prior={hp:20,spent:1,allies:{[id(fighter)]:{hp:0,spent:3,wakeHours:2,fallen:stable,used:{},wind:true}}};
  const vitals={...prior,...recordParty(b,prior,noDie,[])};
  assert.deepEqual(Object.keys(vitals.allies),[id(fighter),id(wizard)]);
  assert.equal(vitals.allies[id(fighter)].wakeHours,2);
  assert.equal(vitals.allies[id(fighter)].spent,3);
  const next={party:[fighter,wizard].map(n=>({id:id(n),currentHp:n.maxHp,maxHp:n.maxHp,wind:false,used:{}}))};
  restoreParty(next,JSON.parse(JSON.stringify(vitals)));
  assert.deepEqual(next.party.map(a=>a.currentHp),[0,9]);
  assert.equal(next.party[0].wind,true);
  assert.deepEqual(next.party[0].fallen,stable);
  assert.deepEqual(next.party[1].used,{1:2,2:1});
  const absent=recordParty(setup(),vitals,noDie,[]);
  assert.deepEqual(absent.allies,vitals.allies);
});

test("a stable companion keeps the original timer unless new damage forces another stabilization",()=>{
  const b=setup(fighter),f=id(fighter);
  b.deathSaves[f]={...stable};
  const prior={hp:10,spent:0,allies:{[f]:{hp:0,spent:0,wind:false,used:{},wakeHours:1,fallen:stable}}};
  const priorFalls=new Set(Object.values(b.deathSaves));
  assert.equal(recordParty(b,prior,noDie,[],priorFalls).allies[f].wakeHours,1);
  fall(b,f,1,fighter.maxHp,createResolver(noDie),true);
  assert.equal(b.deathSaves[f].failures,1);
  assert.equal(recordParty(b,prior,noDie,[],priorFalls).allies[f].wakeHours,undefined);
  b.phase="won";
  b.initiative.currentIndex=2;
  const events=[];
  finishSaves(b,hero,()=>15,events);
  assert.deepEqual(b.deathSaves[f],stable);
  const vitals=recordParty(b,prior,sides=>sides,events,priorFalls);
  assert.equal(vitals.allies[f].wakeHours,4);
  assert.deepEqual(rolls(events).map(r=>r.kept),[15,4]);
});

test("stable survivors independently regain 1 HP after 1d4 hours, without resurrecting the dead",()=>{
  const b=setup(fighter,wizard);
  b.frame.hp=0;b.phase="lost";
  b.deathSaves={player:stable,[id(fighter)]:stable,[id(wizard)]:dead};
  const events=[],dice=[3,2];
  const v={hp:0,spent:0,...recordParty(b,null,sides=>{assert.equal(sides,4);return dice.shift()},events)};
  assert.deepEqual(rolls(events).map(r=>r.kept),[3,2]);
  const next=waitForRecovery(v);
  assert.equal(next.hp,1);
  assert.equal(next.allies[id(fighter)].wakeHours,1);
  assert.equal(next.allies[id(wizard)].wakeHours,undefined);
  assert.throws(()=>waitForRecovery(next));
  restAllies(hero,next,false,"2014",noDie);
  assert.equal(next.allies[id(fighter)].hp,1);
  assert.equal(next.allies[id(fighter)].fallen,undefined);
  assert.equal(next.allies[id(wizard)].hp,0);
  restAllies(hero,next,true,"2014",noDie);
  assert.equal(next.allies[id(wizard)].hp,0);
});

test("a stable hero's saved deadline expires at exactly 1 HP and explicit waiting spends only the remainder",()=>{
  const b=setup(fighter),start=10*hourMs;
  b.frame.hp=0;
  b.phase="lost";
  b.deathSaves={player:stable,[id(fighter)]:stable};
  const initial={hp:0,spent:3,...recordParty(b,null,()=>3,[],undefined,undefined,start)};
  const loaded=JSON.parse(JSON.stringify(initial));
  assert.equal(loaded.wakeAt,start+3*hourMs);
  assert.equal(wakeStableHero(loaded,loaded.wakeAt-1),false);
  assert.throws(()=>restVitals(hero,loaded,true,"2014","early"),/Seek aid/);
  const wait={edition:"2014",action:{kind:"wait"}};
  const skipped=care(hero,structuredClone(initial),wait,noDie,start+2*hourMs);
  assert.equal(skipped.elapsedHours,1);
  assert.equal(skipped.vitals.hp,1);
  assert.equal(skipped.vitals.wakeAt,undefined);
  assert.equal(skipped.vitals.allies[id(fighter)].hp,1);
  assert.equal(care(hero,structuredClone(initial),wait,noDie,initial.wakeAt).elapsedHours,0);
  assert.equal(care(hero,structuredClone(initial),{...wait,edition:"2024"},noDie,start+2*hourMs).elapsedHours,3);
  assert.equal(wakeStableHero(loaded,loaded.wakeAt),true);
  assert.equal(loaded.hp,1);
  assert.equal(loaded.spent,3);
  assert.equal(loaded.wakeAt,undefined);
  assert.equal(wakeStableHero(loaded,start+3*hourMs),false);
  assert.equal(wakeStableHero({hp:0,spent:0},start+3*hourMs),false);
});

test("a recruit's saved wake deadline survives re-entry and damage replaces it",()=>{
  const b=setup(fighter,wizard),f=id(fighter),w=id(wizard),now=8*hourMs;
  b.phase="left";
  b.deathSaves={[f]:{...stable},[w]:dead};
  b.partyResources[f].wind=true;
  const events=[];
  const v={hp:16,spent:1,...recordParty(b,null,()=>3,events,undefined,undefined,now)};
  assert.deepEqual(rolls(events).map(roll=>roll.kept),[3]);
  assert.equal(v.allies[f].wakeAt,now+3*hourMs);
  assert.equal(v.allies[w].wakeAt,undefined);

  const saved=JSON.parse(JSON.stringify(v));
  const earlier=now+3*hourMs-1;
  assert.deepEqual(advanceRecruitTime(hero.level,saved,0,earlier),[]);
  assert.equal(saved.allies[f].hp,0);
  const stillStable=new Set(Object.values(b.deathSaves));
  assert.equal(recordParty(b,saved,noDie,[],stillStable,undefined,earlier).allies[f].wakeAt,now+3*hourMs);

  const wakes=advanceRecruitTime(hero.level,saved,0,earlier+1);
  assert.deepEqual(wakes,[{kind:"effect",message:fighter.name+" wakes with 1 HP."}]);
  assert.deepEqual(saved.allies[f],{hp:1,spent:0,used:{},wind:true});
  assert.equal(saved.allies[w].hp,0);
  assert.deepEqual(advanceRecruitTime(hero.level,saved,0,earlier+1),[]);

  fall(b,f,1,fighter.maxHp,createResolver(noDie),false);
  b.deathSaves[f]={...stable};
  const replacement=recordParty(b,v,()=>1,[],stillStable,undefined,earlier);
  assert.equal(replacement.allies[f].wakeAt,earlier+hourMs);
});

test("only a recruit who wakes before a 2014 long rest gets its benefits",()=>{
  const f=id(fighter),w=id(wizard),start=10*hourMs;
  const v={hp:16,spent:0,drain:{[f]:5,[w]:3},allies:{
    [f]:{hp:0,spent:5,used:{},wind:true,fallen:stable,wakeHours:1,wakeAt:start},
    [w]:{hp:0,spent:4,used:{2:1},wind:false,fallen:stable,wakeHours:3,wakeAt:start+3*hourMs}
  }};
  assert.equal(advanceRecruitTime(hero.level,v,0,start).length,1);
  const receipt=restAllies(hero,v,true,"2014",noDie,start+8*hourMs);
  assert.deepEqual(v.allies[f],{hp:fighter.maxHp,spent:1,used:{},wind:false});
  assert.deepEqual(v.allies[w],{hp:1,spent:4,used:{2:1},wind:false});
  assert.deepEqual(v.drain,{[w]:3});
  assert.ok(receipt.some(event=>event.message===wizard.name+" wakes with 1 HP."));
});

test("short and long rests recover only eligible companion resources, including capped 2014 Hit Dice",()=>{
  const f=id(fighter),w=id(wizard);
  const prior={hp:20,spent:0,allies:{
    [f]:{hp:1,spent:fighter.level-1,used:{},wind:true},
    [w]:{hp:wizard.maxHp,spent:0,used:{1:1},wind:false}
  }};
  const short=restVitals(hero,prior,false,"2014","first");
  const events=restAllies(hero,short,false,"2014",s=>s);
  assert.equal(rolls(events).length,1);
  assert.equal(short.allies[f].spent,fighter.level);
  assert.equal(short.allies[f].wind,false);
  assert.deepEqual(short.allies[w].used,{});
  assert.equal(short.allies[w].arcaneRecoveryUsed,true);
  restAllies(hero,short,false,"2014",noDie);
  const long=restVitals(hero,short,true,"2014","second");
  restAllies(hero,long,true,"2014",noDie);
  assert.equal(long.allies[f].hp,fighter.maxHp);
  assert.equal(long.allies[f].spent,Math.ceil(fighter.level/2));
  assert.deepEqual(long.allies[w].used,{});
});

test("only the explicit Inn rescue brings back a dead companion and it refunds no spent resources",()=>{
  const f=id(fighter),w=id(wizard);
  const prior={hp:7,spent:3,allies:{
    [f]:{hp:0,spent:2,used:{},wind:true,fallen:stable,wakeHours:3},
    [w]:{hp:0,spent:4,used:{2:1},wind:false,fallen:dead}
  }};
  assert.throws(()=>care(hero,prior,{edition:"2014",action:{kind:"wait"}},noDie));
  const {vitals}=care(hero,prior,{edition:"2014",action:{kind:"rescue"}},noDie);
  assert.deepEqual(vitals.allies[f],{hp:1,spent:2,used:{},wind:true});
  assert.deepEqual(vitals.allies[w],{hp:1,spent:4,used:{2:1},wind:false});
  assert.equal(vitals.hp,7);
  assert.equal(vitals.spent,3);
});

test("Song of Rest adds one die per recovering companion and preserves the hero's own song",()=>{
  const bard={...hero,class:"bard"};
  const v=restVitals(bard,{hp:10,spent:0,allies:{
    [id(fighter)]:{hp:1,spent:0,wind:false,used:{}},
    [id(wizard)]:{hp:1,spent:0,wind:false,used:{1:1}}
  }},false,"2014","camp");
  const events=restAllies(bard,v,false,"2014",s=>s);
  assert.deepEqual(rolls(events).map(r=>r.kept),[10,6,10,10,6,6,6,6]);
  assert.equal(rolls(events).filter(r=>r.name.includes("Song of Rest")).length,2);
  assert.equal(v.song,6);
  for(const npc of [fighter,wizard]){
    assert.equal(v.allies[id(npc)].spent,3);
    assert.ok(v.allies[id(npc)].hp*2>=npc.maxHp);
  }
});

test("recruits carry only legal class costs and server records override stale first-entry costs",()=>{
  const mage={id:id(wizard),maxHp:wizard.maxHp,currentHp:1,used:{1:99,2:1,9:2,unknown:5},wind:true};
  const guard={...mage,id:id(fighter),maxHp:fighter.maxHp};
  assert.deepEqual(partyBudget(wizard,mage,"2014"),{used:{1:4,2:1},wind:false});
  assert.deepEqual(partyBudget(fighter,guard,"2014"),{used:{},wind:true});
  assert.deepEqual(partyBudget(wizard,mage,"2024"),{used:mage.used,wind:true});
  const saved={allies:{[mage.id]:{hp:7,used:{1:1},wind:false}}};
  restoreParty({party:[mage]},saved);
  assert.equal(mage.currentHp,7);
  assert.deepEqual(partyBudget(wizard,mage,"2014"),{used:{1:1},wind:false});
});

function recruit(npc,patch={}){
  return {...npc,id:id(npc),currentHp:npc.maxHp,used:{},wind:false,...patch};
}
function entry(...party){
  return {rules:{edition:"2014"},levels:[hero.level,...party.map(n=>n.level)],party};
}

test("first Inn entry validates the plan against the sheet and imports only roster resources",()=>{
  const mage=recruit(wizard,{name:"Fake",currentHp:9999,fallen:dead,wind:true,used:{1:100,3:2,9:1}});
  const guard=recruit(fighter,{currentHp:3,used:{1:3},wind:true});
  const input=entry(mage,guard);
  restoreParty(input,null,hero.level);
  assert.equal(mage.name,wizard.name);
  assert.equal(mage.currentHp,wizard.maxHp);
  assert.equal(mage.fallen,undefined);
  assert.deepEqual(mage.used,{1:4,3:2});
  assert.equal(mage.wind,false);
  assert.equal(guard.currentHp,3);
  assert.deepEqual(guard.used,{});
  assert.equal(guard.wind,true);
  for(const patch of [{levels:[8,2]},{levels:[8,8,8]},{levels:[6,6]}])
    assert.throws(()=>restoreParty({...entry(mage),...patch},null,hero.level),/Invalid party level/);
  for(const patch of [{id:"summon-1"},{class:"Fighter"},{level:20},{maxHp:9999}])
    assert.throws(()=>restoreParty({...entry(mage),party:[{...mage,...patch}]},null,hero.level),/Invalid companion/);
  assert.throws(()=>restoreParty(entry(mage,mage),null,hero.level),/Invalid companion/);
  const preview=entry(recruit(wizard,{used:{9:1},wind:true}));
  preview.rules.edition="2024";
  const before=structuredClone(preview);
  restoreParty(preview,null,hero.level);
  assert.deepEqual(preview,before);
});

test("legacy downed recruits resolve death before stability and clear spent death saves once stable",()=>{
  const party=entry(recruit(wizard,{currentHp:0,fallen:{...dying,successes:3,failures:2}}),
    recruit(fighter,{currentHp:0,fallen:{...stable,failures:3}}));
  restoreParty(party,null,hero.level);
  assert.deepEqual(party.party[0].fallen,stable);
  assert.deepEqual(party.party[1].fallen,dead);
});

test("rehire ignores refreshed client resources and a saved non-recruit cannot enter the ledger",()=>{
  const b=setup(fighter,wizard);
  b.frame.party[1].currentHp=2;
  b.partyResources[id(wizard)]={used:{2:2,9:9},wind:true};
  b.partyResources[id(fighter)]={used:{1:1},wind:true};
  b.deathSaves[id(fighter)]={...dead};
  b.frame.party.push({id:"summon-orphan",currentHp:10});
  b.partyResources["summon-orphan"]={used:{},wind:true};
  const prior={hp:10,spent:0,allies:{[id(fighter)]:{hp:1,spent:2,used:{},wind:true}}};
  const vitals=recordParty(b,prior,noDie,[]);
  assert.equal(vitals.allies["summon-orphan"],undefined);
  assert.equal(vitals.allies[id(fighter)].spent,2);
  const absent=recordParty(setup(),vitals,noDie,[]);
  const next=entry(recruit(fighter),recruit(wizard));
  next.levels=[hero.level,hero.level]; // the fallen fighter did not count on departure
  restoreParty(next,JSON.parse(JSON.stringify(absent)),hero.level);
  const [guard,mage]=next.party;
  assert.equal(guard.currentHp,0);
  assert.deepEqual(guard.fallen,dead);
  assert.equal(guard.wind,true);
  assert.deepEqual(guard.used,{});
  assert.equal(mage.currentHp,2);
  assert.equal(mage.wind,false);
  assert.deepEqual(mage.used,{2:2});
});

import {BattleLink} from "../client/src/lib/BattleLink.ts";
import {setup as parseStart} from "../shared/rulesEngine/battle.ts";

test("a 2014 recruit imports spent Hit Dice once by identity and never overwrites saved balances",()=>{
  const b=setup(fighter,wizard),f=id(fighter),w=id(wizard);
  b.frame.party[0].currentHp=4;
  b.frame.party[1].currentHp=wizard.maxHp-1;
  const first=entry(recruit(wizard,{spentDice:2}),recruit(fighter,{spentDice:20}));
  restoreParty(first,null,hero.level);
  const record=(prior,input)=>recordParty(b,prior,noDie,[],undefined,input.party);
  const imported=record(undefined,first);
  assert.equal(imported.allies[f].spent,hero.level);
  assert.equal(imported.allies[w].spent,2);
  const vitals={hp:10,spent:0,...structuredClone(imported)};
  restAllies(hero,vitals,false,"2014",()=>1);
  assert.equal(vitals.allies[f].hp,4);
  assert.equal(vitals.allies[w].spent,3);
  vitals.allies[f].spent=0;
  const rehire=entry(recruit(fighter,{spentDice:6}),recruit(wizard,{spentDice:0}));
  const second=record(vitals,rehire);
  assert.equal(second.allies[f].spent,0);
  assert.equal(second.allies[w].spent,3);
  b.rules.edition="2024";
  assert.equal(record(null,first).allies[w].spent,0);
});

test("BattleLink imports only valid session Hit Dice and freezes them for retries without mutating the setup",async t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,"sessionStorage");
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,"sessionStorage",original);
    else delete globalThis.sessionStorage;
  });
  const f=id(fighter),w=id(wizard),saved=count=>JSON.stringify({spentByNpc:{[f]:count,[w]:2,"companion-stranger":1}});
  let data=saved(99);
  Object.defineProperty(globalThis,"sessionStorage",{configurable:true,value:{getItem(key){
    assert.equal(key,"threshold-party-v1:"+hero.id);
    return data;
  }}});
  const requests=[];
  t.mock.method(globalThis,"fetch",async(_url,init)=>{
    requests.push(JSON.parse(init.body));
    return Response.json({battle:{id:"start",revision:0,phase:"player",round:1}});
  });
  const opening=()=>({...entry(recruit(fighter),recruit(wizard)),requestId:crypto.randomUUID(),quest:"quest",
    zone:"zone",encounter:"fight",salt:"seed",origin:{q:0,r:0},hp:10,rules:{edition:"2014",flanking:false}});
  const first=opening();
  await BattleLink.begin(hero.id,first);
  assert.ok(first.party.every(p=>p.spentDice===undefined));
  const sent=parseStart.parse(requests[0]);
  assert.deepEqual(sent.party.map(p=>p.spentDice),[hero.level,2]);
  data=saved(1);
  await BattleLink.begin(hero.id,first);
  assert.deepEqual(requests[1],requests[0]);
  for(const malformed of [null,"{",saved(-1),saved(0.5),saved("3"),saved(true),saved({})]){
    data=malformed;
    await BattleLink.begin(hero.id,opening());
    assert.equal(requests.at(-1).party[0].spentDice,undefined);
  }
  for(const spentDice of [-1,0.5,21,"3"]){
    const bad=structuredClone(sent);
    bad.party[0].spentDice=spentDice;
    assert.equal(parseStart.safeParse(bad).success,false);
  }
  data=saved(3);
  const preview=opening();
  preview.rules.edition="2024";
  await BattleLink.begin(hero.id,preview);
  assert.deepEqual(requests.at(-1),JSON.parse(JSON.stringify(preview)));
});

import {clearRevival,enterRevivals,remainingRevivalMs,stampRevival} from "../server/revivalClock.ts";
import {deathSave} from "../server/actorTurns.ts";

test("each verified companion death has ten complete rounds from the triggering initiative slot",()=>{
  for(const cause of ["damage","save","critical"]){
    const b=setup(fighter),f=id(fighter),r=createResolver(()=>1);
    b.initiative.currentIndex=2;
    b.deathSaves[f].failures=1;
    if(cause==="damage")fall(b,f,fighter.maxHp,fighter.maxHp,r);
    else if(cause==="save")deathSave(b,f,r,hero);
    else fall(b,f,1,fighter.maxHp,r,true,true);
    assert.equal(remainingRevivalMs(b,f),60000);
    const resumed=structuredClone(b);
    resumed.round+=10;
    resumed.initiative.currentIndex=0;
    assert.equal(remainingRevivalMs(resumed,f),6000);
    resumed.initiative.currentIndex=2;
    assert.equal(remainingRevivalMs(resumed,f),0);
    // A duplicate death report and an extra combat command cannot reset it.
    stampRevival(resumed,f);
    fall(resumed,f,fighter.maxHp,fighter.maxHp,r,true);
    assert.equal(remainingRevivalMs(resumed,f),0);
    clearRevival(b,f);
    assert.equal(remainingRevivalMs(b,f),0);
  }
});

test("withdrawal and repeated re-entry preserve the exact fraction of a Revivify minute on the dead recruit",()=>{
  const b=setup(fighter),f=id(fighter),r=createResolver(noDie);
  fall(b,f,fighter.maxHp,fighter.maxHp,r);
  b.phase="left";
  b.round+=4;
  const saved=recordParty(b,null,noDie,[],undefined,undefined,50000);
  assert.deepEqual(saved.allies[f].revival,{savedAt:50000,until:86000});
  const second=setup(wizard,fighter);
  second.deathSaves[f]={...dead};
  enterRevivals(second,structuredClone(saved.allies),50679);
  assert.equal(remainingRevivalMs(second,f),35321);
  assert.equal(remainingRevivalMs(second,id(wizard)),0);
  second.round+=5;
  second.phase="won";
  const next=recordParty(second,saved,noDie,[],undefined,undefined,1234567);
  assert.deepEqual(next.allies[f].revival,{savedAt:1234567,until:1239888});
  for(const [time,remaining] of [[1234566,0],[1239887,1],[1239888,0]]){
    const last=setup(fighter);
    last.deathSaves[f]={...dead};
    enterRevivals(last,next.allies,time);
    assert.equal(remainingRevivalMs(last,f),remaining);
  }
  restAllies(hero,next,false,"2014",noDie);
  assert.ok(!next.allies[f].revival);
  assert.ok(next.allies[f].fallen.dead);
});

test("post-fight saves age existing deaths while a newly fatal save starts its own clock",()=>{
  const b=setup(fighter,wizard),f=id(fighter),w=id(wizard);
  fall(b,f,100,fighter.maxHp,createResolver(noDie));
  b.phase="left";
  finishSaves(b,hero,()=>2,[]);
  assert.equal(b.initiative.currentIndex,0);
  assert.equal(b.round,1);
  assert.equal(remainingRevivalMs(b,f),48000);
  assert.equal(remainingRevivalMs(b,w),60000);
});

test("old saves, untrusted death imports, summoned actors and living recruits cannot create a revival clock",()=>{
  const f=id(fighter),timer={savedAt:100,until:60100};
  for(const [name,record] of Object.entries({
    old:{},future:{revival:{savedAt:101,until:60500}},oversize:{revival:{...timer,until:60101}},
    living:{hp:1,revival:timer},stable:{fallen:stable,revival:timer},missing:{fallen:undefined,revival:timer}
  })){
    const b=setup(fighter);
    b.deathSaves[f]={...dead};
    enterRevivals(b,{[f]:{hp:0,fallen:dead,...record}},100);
    assert.equal(remainingRevivalMs(b,f),0,name);
  }
  for(const flag of ["preview","summon","healthy","alive"]){
    const b=setup(fighter);
    b.deathSaves[f]={...dead};
    if(flag==="preview")b.rules.edition="2024";
    if(flag==="summon")b.summons={ids:[f]};
    if(flag==="healthy")b.frame.party[0].currentHp=1;
    if(flag==="alive")b.deathSaves[f]={...dying};
    stampRevival(b,f);
    assert.equal(remainingRevivalMs(b,f),0);
    assert.ok(!b.revivals);
  }
});

import {currentVitals} from "../server/innVitals.ts";
import {prepareRevival} from "../server/innRevivify.ts";
import {friendlyArea} from "../server/areaDamage.ts";
import {recoverAbilities} from "../shared/rulesEngine/abilities.ts";

test("Life Drain caps loaded HP and field care until a qualifying long rest",()=>{
  for(const action of [{kind:"drink",name:"Healing Potion"},{kind:"cast",spell:"Cure Wounds",tier:1},
    {kind:"die",rest:"camp",expected:0}]){
    const pc={...hero,class:"cleric",wis:16,inventory:[{name:"Healing Potion",quantity:2}],
      spells:{prepared:["Cure Wounds"],slotsMax:{1:3},slotsUsed:{}}};
    const max=currentVitals(pc,null,{}).hp,drain={player:7,[id(wizard)]:4};
    const drainApplications={player:[{id:"hero-drain",amount:7}],[id(wizard)]:[{id:"npc-drain",amount:4}]};
    const saved=currentVitals(pc,{hp:max,spent:0,drain,drainApplications},{hp:max,edition:"2014"});
    assert.equal(saved.hp,max-7);
    const camp=restVitals(pc,{...saved,hp:max-8},false,"2014","camp");
    const result=care(pc,JSON.parse(JSON.stringify(camp)),{edition:"2014",action},s=>s);
    assert.equal(result.vitals.hp,max-7);
    assert.deepEqual(result.vitals.drain,drain);
    assert.deepEqual(result.vitals.drainApplications,drainApplications);
    const after=structuredClone(pc);
    assert.throws(()=>care(pc,result.vitals,{edition:"2014",action},noDie),/full health/);
    assert.deepEqual(pc,after);
    const recovered=restVitals(pc,result.vitals,true,"2014","night");
    assert.deepEqual(recovered.drain,{[id(wizard)]:4});
    assert.equal(restVitals(pc,{...result.vitals,drain:{player:7}},true,"2014","night").drain,undefined);
    assert.equal(recovered.hp,max);
    assert.equal(currentVitals(pc,{hp:max,spent:0,drain},{edition:"2024"}).hp,max);
  }
});
test("Life Drain trusts only the saved reduction and caps companion Hit Dice and Song of Rest",()=>{
  const f=id(fighter),w=id(wizard),cap=fighter.maxHp-8;
  const v={hp:12,spent:0,drain:{[f]:8,[w]:5},song:6,allies:{
    [f]:{hp:cap-1,spent:0,used:{},wind:true},
    [w]:{hp:0,fallen:stable,wakeHours:3,spent:2,used:{1:1},wind:false}
  }};
  restAllies(hero,v,false,"2014",s=>s);
  assert.equal(v.allies[f].hp,cap);
  assert.equal(v.allies[f].spent,1);
  restAllies(hero,v,false,"2014",noDie);
  assert.equal(v.allies[f].spent,1);
  for(const maxHp of [cap,fighter.maxHp]){
    const npc=recruit(fighter,{maxHp});
    restoreParty(entry(npc),v,hero.level);
    assert.equal(npc.maxHp,fighter.maxHp);
    assert.equal(npc.currentHp,cap);
  }
  assert.throws(()=>restoreParty(entry(recruit(fighter,{maxHp:cap-1})),v,hero.level),/Invalid companion/);
  restAllies(hero,v,true,"2014",noDie);
  assert.equal(v.allies[f].hp,fighter.maxHp);
  assert.equal(v.allies[w].hp,1);
  assert.deepEqual(v.drain,{[w]:5});
  restAllies(hero,v,true,"2014",noDie);
  assert.equal(v.drain,undefined);
});
test("Inn rescue clears only lethal Life Drain, preserving unrelated reductions and resources",()=>{
  const f=id(fighter),w=id(wizard);
  const full=currentVitals(hero,null,{}).hp;
  const drainApplications={player:[{id:"kill-hero",amount:full}],
    [f]:[{id:"kill-fighter",amount:fighter.maxHp}],[w]:[{id:"drain-wizard",amount:8}]};
  const v={hp:0,spent:3,drain:{player:full,[f]:fighter.maxHp,[w]:8},drainApplications,allies:{
    [f]:{hp:0,spent:3,used:{},wind:true,fallen:dead,revival:{savedAt:0,until:60000}},
    [w]:{hp:0,spent:1,used:{1:1},wind:false,fallen:dead}
  }};
  assert.throws(()=>restVitals(hero,v,true,"2014","night"),/aid/);
  assert.throws(()=>care(hero,{...v,wakeHours:1},{edition:"2014",action:{kind:"wait"}},noDie),/aid/);
  const {vitals,events}=care(hero,v,{edition:"2014",action:{kind:"rescue"}},noDie);
  assert.deepEqual(vitals.drain,{[w]:8});
  assert.deepEqual(vitals.drainApplications,{[w]:drainApplications[w]});
  assert.equal(vitals.hp,1);
  assert.equal(vitals.spent,3);
  assert.deepEqual(vitals.allies[f],{hp:1,spent:3,used:{},wind:true});
  assert.deepEqual(vitals.allies[w],{hp:1,spent:1,used:{1:1},wind:false});
  assert.equal(events.filter(e=>e.message?.includes("Life Drain")).length,2);
  assert.deepEqual(care(hero,vitals,{edition:"2014",action:{kind:"rescue"}},noDie).events,[]);
});
test("a reduced maximum controls instant death from area damage and Revivify cannot exceed zero",()=>{
  const b=setup(fighter),f=id(fighter);
  b.frame.party[0].currentHp=2;
  b.drain={[f]:fighter.maxHp-3};
  b.initiative.combatants[1].maxHp=3;
  delete b.deathSaves[f];
  friendlyArea(b,hero,createResolver(noDie),{damage:{type:"cold"},areaOfEffect:{type:"sphere",size:10}},5,10,"Frost",b.position,p=>p.r===1);
  assert.equal(b.deathSaves[f].dead,true);
  b.drain[f]=fighter.maxHp;
  b.initiative.combatants[1].maxHp=0;
  assert.throws(()=>prepareRevival(b,{target:f},5),/Life Drain/);
  assert.equal(b.frame.party[0].currentHp,0);
});
test("only a living mount loses its 2014 Life Drain after a long rest",()=>{
  const states={features:{"mount:drain:pony":3,"mount:drain:horse":8,"mount:fallen:horse":1}};
  assert.deepEqual(recoverAbilities(states,false,"2014").features,states.features);
  assert.deepEqual(recoverAbilities(states,true,"2024").features,states.features);
  assert.deepEqual(recoverAbilities(states,true,"2014").features,{"mount:drain:horse":8,"mount:fallen:horse":1});
});

import {corpseLifetimeMs,hourMs} from "../shared/expedition.ts";
import {remainingCorpseMs} from "../server/revivalClock.ts";
import {stabilize} from "../server/firstAid.ts";

test("a corpse stays eligible after the Revivify minute and carries its ten-day deadline across encounters",()=>{
  const target=id(fighter),now=6_000_000;
  const b=setup(fighter);
  fall(b,target,100,fighter.maxHp,createResolver(noDie));
  b.phase="left";
  const saved=recordParty(b,null,noDie,[],undefined,undefined,now);
  assert.deepEqual(saved.allies[target].corpse,{savedAt:now,until:now+corpseLifetimeMs});
  const legacy=structuredClone(saved);
  delete legacy.allies[target].corpse;
  restAllies(hero,legacy,false,"2014",noDie);
  assert.deepEqual(legacy.allies[target].corpse,saved.allies[target].corpse);
  restAllies(hero,saved,false,"2014",noDie);
  assert.equal(saved.allies[target].revival,undefined);
  const resumed=setup(fighter);
  resumed.deathSaves[target]={...dead};
  enterRevivals(resumed,saved.allies,now+hourMs+23);
  assert.equal(remainingRevivalMs(resumed,target),0);
  assert.equal(remainingCorpseMs(resumed,target),corpseLifetimeMs-hourMs-23);
  resumed.round+=3;
  resumed.phase="won";
  const second=recordParty(resumed,saved,noDie,[],undefined,undefined,now+hourMs+23);
  assert.equal(second.allies[target].corpse.until,now+corpseLifetimeMs-18000);
  const expired=setup(fighter);
  expired.deathSaves[target]={...dead};
  enterRevivals(expired,second.allies,now+corpseLifetimeMs);
  assert.equal(remainingCorpseMs(expired,target),0);
});

test("Raise Dead at touch consumes one diamond and a valid slot at the ten-day boundary",()=>{
  const target=id(fighter),now=2*corpseLifetimeMs;
  const fallen={hp:0,spent:2,used:{1:1},wind:true,fallen:{...dead},
    corpse:{savedAt:now-30,until:now+hourMs}};
  const vitals={hp:35,spent:1,rest:"camp",song:6,allies:{[target]:fallen},
    venom:{[target]:now+60_000,[id(wizard)]:now+1},ongoing:[
      {id:"bless",focus:true,spellLevel:1,until:now+50_000},
      {id:"death_ward",spellLevel:4,until:now+2*hourMs}
    ]};
  const cleric={...hero,class:"cleric",subclass:"Life Domain",level:9,spells:{prepared:["Cure Wounds"],slotsUsed:{}},
    inventory:[{name:"Diamond",value:"300 gp",quantity:2},{name:"Diamond",value:"800 gp"},{name:"Diamond",value:"500 gp",quantity:2}]};
  const request={edition:"2014",action:{kind:"cast",spell:"Raise Dead",tier:5,target}};
  const input=structuredClone(vitals);
  const result=care(cleric,vitals,request,noDie,now);
  assert.equal(result.elapsedHours,1);
  assert.deepEqual(cleric.spells.slotsUsed,{5:1});
  assert.deepEqual(cleric.inventory.map(item=>item.quantity),[2,undefined,1]);
  assert.deepEqual(result.vitals.allies[target],{hp:1,spent:2,used:{1:1},wind:true,revivalPenalty:4});
  assert.deepEqual(result.vitals.venom,{[id(wizard)]:now+1});
  assert.deepEqual(result.vitals.ongoing,[vitals.ongoing[1]]);
  assert.equal(result.vitals.rest,undefined);
  assert.equal(result.vitals.song,undefined);
  assert.deepEqual(vitals,input);
  assert.equal(result.events.filter(event=>event.kind==="roll").length,0);
});

test("Raise Dead rejects expired or unverifiable bodies, preview, missing stone, unauthorized source and exhausted slots",()=>{
  const target=id(fighter),now=2*corpseLifetimeMs;
  const fallen={hp:0,spent:2,used:{},wind:true,fallen:{...dead},
    corpse:{savedAt:now-30,until:now+hourMs}};
  const vitals={hp:30,spent:1,allies:{[target]:fallen}};
  const fresh=()=>({...hero,class:"cleric",level:9,spells:{prepared:["Raise Dead"],slotsUsed:{}},
    inventory:[{name:"Diamond",value:"500 gp",quantity:1}]});
  const request={edition:"2014",action:{kind:"cast",spell:"Raise Dead",tier:5,target}};
  for(const [configure,error] of [
    [({v})=>{v.allies[target].corpse.until--},/within 10 days/],
    [({v})=>{delete v.allies[target].corpse},/recorded death/],
    [({v})=>{v.allies[target].corpse.savedAt=now+1},/recorded death/],
    [({v})=>{v.drain={[target]:100000}},/Life Drain/],
    [({q})=>{q.edition="2024"},/2014 Raise Dead/],
    [({q})=>{q.action.tier=4},/level 5/],
    [({h})=>{h.inventory=[{name:"Diamond",value:"300 gp",quantity:2}]},/diamond.*500 gp/],
    [({h})=>{h.class="wizard"},/class levels/],
    [({h})=>{h.classFeatures={classLevels:{cleric:3,wizard:6}}},/class levels/],
    [({h})=>{h.spells.prepared=["Bless"]},/not known or prepared/],
    [({h})=>{h.spells.slotsUsed={5:1}},/exhausted/],
  ]){
    const h=fresh(),v=structuredClone(vitals),q=structuredClone(request);
    configure({h,v,q});
    const before=structuredClone({h,v});
    assert.throws(()=>care(h,v,q,noDie,now),error);
    assert.deepEqual({h,v},before);
  }
});

test("Raise Dead penalizes attack, saving throw, death save and Medicine, then reduces only on qualified long rests",()=>{
  const penalty={id:"raise_dead",name:"Raise Dead · −4",source:"inn-revival",duration:-1,revivalPenalty:4};
  const r=createResolver(()=>16);
  const check={actor:fighter.name,target:"Goblin",weapon:"Sword",ac:15,mods:[],attacker:[penalty],close:true};
  assert.equal(r.attack(check).hit,false);
  assert.equal(r.save(fighter.name,"con",0,15,[penalty]),false);
  assert.equal(r.deathRoll(fighter.name,[penalty]).bonus,-4);
  const preview=createResolver(()=>16,{edition:"2024",flanking:false,autoDodge:false,showDice:true});
  assert.equal(preview.attack(check).hit,true);
  assert.equal(preview.save(fighter.name,"con",0,15,[penalty]),true);
  const b=setup(fighter,wizard),ally=b.frame.party[0],target=b.frame.party[1];
  ally.currentHp=1;
  ally.conditions.push(penalty);
  stabilize(b,createResolver(()=>12),fighter.name,target,0,ally,hero);
  assert.equal(b.deathSaves[target.id].stable,false);
  const ledger=recordParty(b,null,noDie,[]);
  assert.equal(ledger.allies[ally.id].revivalPenalty,4);
  restAllies(hero,ledger,false,"2014",()=>1);
  restAllies(hero,ledger,true,"2024",noDie);
  assert.equal(ledger.allies[ally.id].revivalPenalty,4);
  for(const value of [3,2,1,undefined]){
    restAllies(hero,ledger,true,"2014",noDie);
    assert.equal(ledger.allies[ally.id].revivalPenalty,value);
  }
});

test("a hero's Trance lets a stable recruit wake without restoring other party resources",()=>{
  const guard={hp:6,spent:2,used:{},wind:true,revivalPenalty:4};
  const mage={hp:0,spent:4,used:{2:1},wind:false,fallen:stable,wakeHours:3};
  const before={hp:6,spent:4,allies:{[id(fighter)]:guard,[id(wizard)]:mage},drain:{[id(fighter)]:3}};
  const v=restVitals(hero,before,true,"2014","trance");
  assert.equal(v.spent,0);
  assert.equal(v.hp,restVitals(hero,{hp:1,spent:0},true,"2014","normal").hp);
  const events=waitThroughTrance(hero,v);
  assert.deepEqual(v.allies[id(fighter)],guard);
  assert.deepEqual(v.allies[id(wizard)],{hp:1,spent:4,used:{2:1},wind:false});
  assert.equal(v.drain[id(fighter)],3);
  assert.equal(before.allies[id(wizard)].hp,0);
  assert.equal(events[0].message,wizard.name+" wakes with 1 HP.");
});

test("recorded 2014 recruitment overrides the first client profile and retains previously saved injury",()=>{
  const injured={hp:4,spent:3,used:{2:1},wind:false};
  const saved=recruitVitals(hero.level,{hp:23,spent:1,allies:{[id(wizard)]:injured}},[wizard.id,fighter.id]);
  assert.deepEqual(saved.allies[id(wizard)],injured);
  assert.deepEqual(saved.allies[id(fighter)],{hp:fighter.maxHp,spent:0,used:{},wind:false});
  const bad=recruit(wizard,{name:"Unknown",class:"Fighter",level:20,maxHp:1,currentHp:1,spentDice:16,wind:true});
  const data=entry(bad,recruit(fighter,{currentHp:0,fallen:dead}));
  data.levels=[hero.level,wizard.level,fighter.level];
  const roster={revision:1,ids:[wizard.id,fighter.id]};
  restoreParty(data,saved,hero.level,roster);
  assert.equal(data.party[0].name,wizard.name);
  assert.equal(data.party[0].level,wizard.level);
  assert.equal(data.party[0].class,wizard.class);
  assert.equal(data.party[0].currentHp,4);
  assert.deepEqual(data.party[0].used,{2:1});
  assert.equal(data.party[0].spentDice,undefined);
  assert.equal(data.party[1].currentHp,fighter.maxHp);
  assert.equal(data.party[1].fallen,undefined);
  assert.throws(()=>restoreParty(entry(recruit(fighter)),saved,hero.level,roster),/Inn roster/);
  const preview={...entry(recruit(fighter)),rules:{edition:"2024"}};
  restoreParty(preview,saved,hero.level,roster);
  assert.deepEqual(preview.party.map(npc=>npc.id),[id(fighter)]);
});

test("Eldric recovers the best legal slot combination only once across combat and rehire",()=>{
  const w=id(wizard);
  const v={hp:10,spent:0,allies:{[w]:{hp:wizard.maxHp,spent:0,wind:false,used:{2:2,3:1}}}};
  const events=restAllies(hero,v,false,"2014",noDie);
  assert.deepEqual(v.allies[w].used,{3:1});
  assert.match(events[0].message,/Arcane Recovery.*2, 2/);
  const b=setup(wizard);
  b.frame.party[0].currentHp=wizard.maxHp;
  b.partyResources[w].used={3:1};
  const updated=recordParty(b,v,noDie,[]);
  const saved=recruitVitals(hero.level,JSON.parse(JSON.stringify(updated)),[wizard.id]);
  restAllies(hero,saved,false,"2014",noDie);
  assert.deepEqual(saved.allies[w].used,{3:1});
  restAllies(hero,saved,true,"2014",noDie);
  assert.equal(saved.allies[w].arcaneRecoveryUsed,undefined);
  saved.allies[w].used={3:1};
  restAllies(hero,saved,false,"2014",noDie);
  assert.deepEqual(saved.allies[w].used,{});
});

test("no automatic high-tier, unconscious or preview Arcane Recovery",()=>{
  const mage=innParty(20).find(n=>n.class==="Wizard"),w=id(mage);
  const ally={hp:mage.maxHp,spent:0,used:{6:1},wind:false};
  const v={allies:{[w]:ally}};
  const sheet={...hero,level:20};
  restAllies(sheet,v,false,"2014",noDie);
  assert.deepEqual(ally.used,{6:1});
  assert.equal(ally.arcaneRecoveryUsed,undefined);
  ally.used[1]=1;
  ally.hp=1;
  restAllies(sheet,v,false,"2024",()=>1);
  assert.equal(ally.spent,1);
  ally.hp=0;
  ally.wakeHours=1;
  ally.fallen={...stable};
  restAllies(sheet,v,false,"2014",noDie);
  assert.equal(ally.hp,1);
  assert.deepEqual(ally.used,{1:1,6:1});
  assert.equal(ally.arcaneRecoveryUsed,undefined);
});

import {threatensCamp} from "../shared/innCamp.ts";
import {interruptCamp,closeCamp} from "../server/innCamp.ts";
import {restWindow} from "../shared/expedition.ts";

test("patrol interruption needs a path within reach, excludes bosses and protected rest points",()=>{
  const tiles=new Map([0,1,2,3].map(q=>[q+",0",{isWalkable:true}]));
  const site={q:0,r:0},enemy={id:"patrol",hexPosition:{q:3,r:0},triggerRadius:2};
  assert.equal(threatensCamp(tiles,site,enemy),true);
  assert.equal(threatensCamp(tiles,site,{...enemy,id:"socket_boss_1"}),false);
  assert.equal(threatensCamp(tiles,site,{...enemy,triggerRadius:1}),false);
  tiles.get("0,0").pointOfInterest="rest_point";
  assert.equal(threatensCamp(tiles,site,enemy),false);
  delete tiles.get("0,0").pointOfInterest;
  tiles.delete("1,0");
  assert.equal(threatensCamp(tiles,site,enemy),false);
});

test("2014 camp suspends recovery and only a qualifying victory retains long-rest credit",()=>{
  const input={camp:"long",quest:"q",salt:"s",zone:"z",origin:{q:2,r:3},rules:{edition:"2014"}};
  const clock={roster:{revision:2},expedition:{quest:"q",salt:"s",rosterRevision:2}};
  const v={hp:3,spent:3,allies:{[id(wizard)]:{hp:0,spent:4,used:{1:1},wind:false}}};
  const asleep=interruptCamp(hero,input,clock,v,0);
  assert.deepEqual(asleep.camp.eligible,[]);
  assert.equal(asleep.elapsedHours,4);
  assert.equal(asleep.lastLongEnd,undefined);
  assert.equal(v.hp,3);
  asleep.camp.battle="b";
  const b={id:"b",phase:"won",round:599,frame:{hp:1}};
  const resume=closeCamp(structuredClone(asleep),b,[]);
  assert.ok(resume.camp.resume);
  assert.equal(restWindow(resume,true,0,false,resume.camp.hours).elapsedHours,8);
  v.allies[id(wizard)].hp=1;
  restAllies(hero,v,true,"2014",noDie,8*hourMs,resume.camp);
  assert.equal(v.allies[id(wizard)].hp,1);
  assert.deepEqual(v.allies[id(wizard)].used,{1:1});
  for(const change of [{phase:"left"},{phase:"lost"},{frame:{hp:0}},{round:600}])
    assert.equal(closeCamp(asleep,{...b,...change},[]).camp,undefined);
  assert.equal(closeCamp({...asleep,camp:{...asleep.camp,kind:"short"}},b,[]).camp,undefined);
  assert.throws(()=>interruptCamp(hero,input,clock,{hp:0},0),/conscious/);
  assert.throws(()=>interruptCamp(hero,input,{...clock,lastLongEnd:0},v,0),/unavailable/);
  assert.throws(()=>interruptCamp(hero,{...input,rules:{edition:"2024"}},clock,v,0),/requires/);
  const trance=interruptCamp({...hero,race:"elf"},{...input,camp:"trance"},clock,v,0);
  assert.equal(trance.elapsedHours,2);
  assert.equal(restWindow(trance,true,0,true,trance.camp.hours).elapsedHours,4);
});
