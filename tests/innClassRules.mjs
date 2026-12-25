import assert from "node:assert/strict";
import test from "node:test";
import {featureOptions} from "../server/innFeatures.ts";
import {advanceBattle} from "../server/battleEngine.ts";
import {INN_BOSSES} from "../shared/innBosses.ts";
import {innParty} from "../shared/innParty.ts";
const map={"0,0":5,"1,0":5,"2,0":5,"3,0":5,"0,1":5,"1,1":5};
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
function companion(b){
  const npc=innParty(8).find(c=>c.class.toLowerCase()==="fighter"),id="companion-"+npc.id;
  const actor={id,position:{q:0,r:1},conditions:[],temporaryHp:0,currentHp:npc.maxHp};
  b.frame.party.push(actor);
  b.partyResources[id]={used:{}};
  b.initiative.combatants.splice(1,0,{id,type:"companion",initiative:21,maxHp:npc.maxHp,isActive:true,name:npc.name});
  return actor;
}
import {care,restVitals} from "../server/innVitals.ts";
import {command} from "../shared/rulesEngine/battle.ts";
const paladin={...hero,class:"paladin"};
const lay=(target,amount,remedies=[])=>command.parse({kind:"lay",target,amount,remedies});
test("2014 touch restores a dying ally, spends the exact pool and uses an action",()=>{
  const b=fixture(),a=companion(b);
  a.currentHp=0;b.deathSaves={[a.id]:{successes:1,failures:2,stable:false}};
  act(b,lay(a.id,17),1,paladin);
  assert.equal(a.currentHp,17);
  assert.equal(b.deathSaves[a.id],undefined);
  assert.equal(b.resources.lay,17);
  assert.equal(b.frame.action,true);
  assert.equal(b.frame.bonus,false);
  assert.equal(b.initiative.combatants[1].isActive,true);
});
test("touch rejects dead, distant, unowned, duplicate and over-budget requests without spending",()=>{
  const b=fixture(),a=companion(b);
  a.currentHp=0;b.frame.hp=50;b.frame.conditions=[status("poisoned")];
  for(const c of [lay("player",41),lay("player",2,[0]),lay("player",0,[0,0]),lay("player",0,[1]),lay("e",1)]){
    const prior=structuredClone(b);
    assert.throws(()=>act(b,c,1,paladin));assert.deepEqual(b,prior);
  }
  b.frame.party[0].position={q:2,r:0};
  assert.throws(()=>act(b,lay(a.id,1),1,paladin));
  b.frame.party[0].position={q:0,r:1};b.deathSaves={[a.id]:{dead:true}};
  assert.throws(()=>act(b,lay(a.id,1),1,paladin));
  act(b,lay("player",0,[0]),1,paladin);
  assert.equal(b.resources.lay,5);assert.equal(b.frame.conditions.length,0);
});
test("2024 Restoring Touch uses paladin level and spends healing separately",()=>{
  const b=fixture(),a=companion(b);b.rules.edition="2024";
  a.currentHp=2;a.conditions=[status("paralyzed","Ghoul claws"),status("poisoned"),status("prone")];
  b.clawTurns={[a.id]:9};
  assert.throws(()=>act(b,lay(a.id,1,[0]),1,paladin));
  act(b,lay(a.id,3,[0,1]),1,{...paladin,level:14});
  assert.equal(b.clawTurns[a.id],undefined);
  assert.deepEqual(b.frame.party[0].conditions.map(s=>s.id),["prone"]);
  assert.equal(b.resources.lay,13);assert.equal(b.frame.bonus,true);assert.equal(b.frame.action,false);
});
test("2014 surprise allows Feral Instinct only when Rage comes first",()=>{
  const b=fixture();b.frame.conditions=[status("surprised")];
  const pc={...hero,class:"barbarian"};
  assert.throws(()=>act(b,{kind:"ability",name:"Dodge"},1,pc),/Surprised/);
  act(b,{kind:"ability",name:"Rage"},1,pc);
  act(b,{kind:"ability",name:"Dodge"},1,pc);
  assert.equal(b.frame.dodge,true);
});
test("short rests spend only owned dice and long rests recover the edition budget",()=>{
  const pc={...hero,level:3,classFeatures:{classLevels:{wizard:2,fighter:1}}};
  const spend=(v,sides)=>care(pc,v,{edition:"2014",action:{kind:"die",sides,rest:"rest",expected:v.spent}},n=>n).vitals;
  const v=restVitals(pc,{hp:1,spent:0},false,"2014","rest");
  assert.throws(()=>spend(v,12));
  const next=spend(v,10);
  assert.equal(next.hp,12);assert.throws(()=>spend(next,10));
  const last=spend(next,6);
  assert.deepEqual(last.spentByDie,{6:1,10:1});
  assert.deepEqual(restVitals(pc,last,true,"2014","long").spentByDie,{6:1,10:0});
  assert.equal(restVitals(pc,last,true,"2024","long").spent,0);
});
import {initiativeRules} from "../shared/combatStats.ts";
test("initiative applies only one proficiency fraction and keeps Champion editions separate",()=>{
  const champion={...hero,subclass:"champion"};
  assert.deepEqual(initiativeRules(champion),{bonus:2,mode:"sum"});
  assert.deepEqual(initiativeRules(champion,"2024"),{bonus:0,mode:"high"});
  assert.equal(initiativeRules({...hero,class:"bard"}).bonus,1);
  assert.equal(initiativeRules({...hero,class:"bard"},"2024").bonus,0);
  assert.equal(initiativeRules({...champion,level:9,classFeatures:{classLevels:{fighter:7,bard:2}}}).bonus,2);
});

import {currentSpeed} from "../shared/rulesEngine/battle.ts";
import {abilityChoices} from "../shared/rulesEngine/abilities.ts";
function slowedTurn(){
  const b=fixture();
  b.frame.conditions.push(status("slow","e"));
  b.speed=30;
  b.frame.hp=100;
  return b;
}
const ability=name=>({kind:"ability",name});
function rejectUnused(b,c,pc=hero){
  const before=structuredClone(b);
  assert.throws(()=>advanceBattle(b,map,pc,c,()=>assert.fail("rejected command rolled dice")),RangeError);
  assert.deepEqual(b,before);
}
test("2014 Slow blocks bonus after action, action after bonus and Action Surge without spending the blocked resources",()=>{
  for(const bonusFirst of [true,false]){
    const b=slowedTurn();
    const [first,second]=bonusFirst?["Second Wind","Dodge"]:["Dodge","Second Wind"];
    act(b,ability(first));
    const restored=JSON.parse(JSON.stringify(b));
    for(const name of [second,"Action Surge"]){
      assert.match(abilityChoices(hero,restored).find(c=>c.name===name).reason,/Slow/);
      rejectUnused(restored,ability(name));
    }
    if(bonusFirst)for(const command of [{kind:"strike",target:"e"},{kind:"shove",mode:"prone",target:"e"},{kind:"dash",bonus:false}]){
      rejectUnused(restored,command);
    }
    restored.frame.conditions=[];
    act(restored,ability(second));
    assert.equal(restored.frame.action,true);
    assert.equal(restored.frame.bonus,true);
    assert.equal(restored.frame.dodge,true);
    assert.equal(restored.resources.surges,undefined);
  }
});
test("2014 Slow permits only one monk attack and no follow-up Flurry or Cunning Action after attacking",()=>{
  for(const cls of ["monk","rogue"]){
    const b=slowedTurn(),pc={...hero,class:cls};
    const strike={kind:"strike",target:"e"};
    act(b,strike,1,pc);
    assert.equal(b.frame.action,true);
    assert.equal(b.attacked,true);
    rejectUnused(b,strike,pc);
    if(cls==="monk"){
      rejectUnused(b,{kind:"feature",id:"primal:flurry:e"},pc);
      rejectUnused(b,ability("Patient Defense"),pc);
    }else rejectUnused(b,{kind:"dash",bonus:true},pc);
    assert.equal(b.frame.bonus,false);
    assert.equal(b.resources?.ki??0,0);
  }
});
test("2014 Slow halves walking and Dash distance, including the remaining budget after a reload",()=>{
  const b=slowedTurn(),pc={...hero,class:"rogue"};
  const path=Object.fromEntries(Array.from({length:10},(_,q)=>[q+",0",5]));
  b.frame.enemies[0].position.q=9;
  const go=(state,q)=>advanceBattle(state,path,pc,{kind:"move",to:{q,r:0}},()=>assert.fail("unexpected roll"));
  assert.equal(currentSpeed(b),15);
  assert.throws(()=>go(b,4),/movement/);
  go(b,3);
  const restored=JSON.parse(JSON.stringify(b));
  act(restored,{kind:"dash",bonus:true},1,pc);
  assert.equal(restored.frame.bonus,true);
  rejectUnused(restored,ability("Dodge"),pc);
  go(restored,6);
  assert.throws(()=>go(restored,7),/movement/);
  assert.equal(restored.movement,15);
});
test("a slowed rider pays half their own reduced speed, while the controlled mount retains movement and its action",()=>{
  const pc={...hero,inventory:[{name:"Riding Horse",id:"horse",quantity:1}]};
  const b=slowedTurn();
  act(b,{kind:"mount",id:"horse"},1,pc);
  assert.equal(b.mount.personal,7);
  assert.equal(currentSpeed(b),60);
  act(b,ability("Dodge"),1,pc);
  act(b,{kind:"mountAction",action:"dash"},1,pc);
  assert.equal(b.movement,-60);
  assert.equal(b.mount.action,"dash");
  rejectUnused(b,ability("Second Wind"),pc);
  b.mount.changed=false;b.mount.personal=0;
  act(b,{kind:"dismount"},1,pc);
  assert.equal(currentSpeed(b),15);
  assert.equal(b.movement,7);
});
test("the preview and expired Slow retain speed, action, bonus and Action Surge",()=>{
  for(const modern of [true,false]){
    const b=slowedTurn();
    if(modern)b.rules.edition="2024";
    else b.frame.conditions[0].duration=0;
    assert.equal(currentSpeed(b),30);
    act(b,ability("Dodge"));
    act(b,ability("Second Wind"));
    act(b,ability("Action Surge"));
    assert.equal(b.frame.action,false);
    assert.equal(b.frame.bonus,true);
    assert.equal(b.resources.surges,1);
  }
});
test("a delayed upcast spends the last slot once, finishes after reload, or is forfeited by another action",()=>{
  const pc={...hero,class:"wizard",spells:{prepared:["Magic Missile"],slotsMax:{4:1},slotsUsed:{}}};
  const b=slowedTurn(),finish=command.parse({kind:"feature",id:"finish-cast"});
  act(b,{kind:"cast",spell:"Magic Missile",tier:4,target:"e"},11,pc);
  assert.equal(b.frame.enemies[0].currentHp,50);
  assert.deepEqual(pc.spells.slotsUsed,{4:1});
  assert.equal(b.delayedCast.command.tier,4);
  rejectUnused(b,finish,pc);
  act(b,"end",1,pc);
  act(b,"advance",1,pc);
  assert.equal(b.phase,"player");
  assert.equal(b.round,2);
  const conflicted=structuredClone(b);
  conflicted.frame.conditions=[];
  conflicted.frame.bonus=true;
  conflicted.frame.casts={bonusSpell:true,slotSpell:true};
  assert.match(featureOptions(pc,conflicted).find(o=>o.id==="finish-cast").reason,/Casting limit/);
  rejectUnused(conflicted,finish,pc);
  act(conflicted,ability("Dodge"),1,pc);
  assert.equal(conflicted.frame.dodge,true);
  for(const choice of [finish,ability("Dodge"),{kind:"end"}]){
    const {battle,hero}=JSON.parse(JSON.stringify({battle:b,hero:pc}));
    act(battle,choice,1,hero);
    assert.equal(battle.delayedCast,undefined);
    assert.deepEqual(hero.spells.slotsUsed,{4:1});
    assert.equal(battle.frame.enemies[0].currentHp,choice===finish?38:50);
    rejectUnused(battle,finish,hero);
  }
});

test("after shaking Slow a fighter wizard may finish the paid spell with Action Surge",()=>{
  const pc={...hero,class:"wizard",classFeatures:{classLevels:{wizard:6,fighter:2}},
    spells:{prepared:["Magic Missile"],slotsMax:{3:1},slotsUsed:{}}};
  const b=slowedTurn();
  act(b,{kind:"cast",spell:"Magic Missile",tier:3,target:"e"},11,pc);
  b.frame.conditions=[];
  act(b,"end",1,pc);
  act(b,"advance",1,pc);
  act(b,ability("Dodge"),1,pc);
  assert.equal(b.delayedCast.command.tier,3);
  act(b,ability("Action Surge"),1,pc);
  act(b,{kind:"feature",id:"finish-cast"},1,pc);
  assert.equal(b.frame.enemies[0].currentHp,40);
  assert.equal(b.delayedCast,undefined);
  assert.equal(b.resources.surges,1);
  assert.deepEqual(pc.spells.slotsUsed,{3:1});
});

test("Lay on Hands neutralizes only the selected spider venom and its linked paralysis",()=>{
  const b=fixture(),a=companion(b);
  a.conditions=[status("paralyzed","inn-spider-venom"),status("poisoned","other"),
    status("poisoned","inn-spider-venom"),status("paralyzed","Ghoul claws")];
  act(b,lay(a.id,0,[2]),1,paladin);
  assert.deepEqual(a.conditions,[status("poisoned","other"),status("paralyzed","Ghoul claws")]);
  assert.equal(b.resources.lay,5);
  assert.equal(b.frame.action,true);
});

test("spider venom blocks self care while paralyzed, not rescue or care after expiry",()=>{
  const v={hp:14,spent:0,venom:{player:800}};
  const input={edition:"2014",action:{kind:"drink",name:"Potion of Healing"}};
  const pc={...hero,inventory:[{name:"Potion of Healing",type:"potion",quantity:2}]};
  assert.throws(()=>care(pc,v,input,()=>1,799),/Paralyzed/);
  assert.equal(pc.inventory[0].quantity,2);
  assert.equal(care(pc,{...v,hp:0},{edition:"2014",action:{kind:"rescue"}},()=>1,799).vitals.hp,1);
  assert.ok(care(pc,v,input,()=>1,800).vitals.hp>14);
});

import {recipientOptions} from "../client/src/lib/innRecipients.ts";
function stableHorse(){
  const b=fixture();
  b.mount={id:"mare",name:"Riding Horse",hp:0,maxHp:13,stable:true,prone:true,venom:550,
    venomElapsedMs:2400,wakeRounds:750,wakeElapsedMs:2400,riding:false,position:{q:0,r:1},
    large:true,personal:0,movement:0,speed:60};
  b.resources={wind:false,rages:0,lay:0,features:{"mount:damage:mare":13}};
  return b;
}
const horse={id:"mare",name:"Riding Horse",quantity:1};
test("Lay on Hands distinguishes the stable horse from its rider and spends points on healing OR one cure",()=>{
  const b=stableHorse(),pc={...paladin,inventory:[horse]};
  for(const invalid of [lay("inn-mount",2,[0]),lay("inn-mount",0,[1]),lay("inn-mount",14)]){
    const before=structuredClone(b);
    assert.throws(()=>act(b,invalid,1,pc));
    assert.deepEqual(b,before);
  }
  const healed=structuredClone(b);
  act(healed,lay("inn-mount",4),1,pc);
  assert.equal(healed.mount.hp,4);
  assert.equal(healed.resources.features["mount:damage:mare"],9);
  assert.equal(healed.mount.venom,550);
  assert.equal(healed.mount.wakeRounds,undefined);
  assert.equal(healed.frame.hp,150);
  act(b,lay("inn-mount",0,[0]),1,pc);
  assert.equal(b.resources.lay,5);
  assert.equal(b.mount.hp,0);
  assert.equal(b.mount.venom,undefined);
  assert.equal(b.mount.wakeRounds,750);
  assert.equal(b.mount.stable,true);
  assert.equal(b.frame.action,true);
  assert.throws(()=>act(b,lay("inn-mount",1),1,pc));
});
test("mount healing UI respects range, fallen mounts and preview mode",()=>{
  const b=stableHorse();
  const pick=()=>recipientOptions(b,{kind:"cast",spell:"Cure Wounds",tier:1,target:"player"});
  assert.match(pick().recipients.at(-1).label,/stable at 0 HP/);
  b.mount.position={q:2,r:0};
  assert.equal(pick().recipients.at(-1).reason,"Out of range");
  assert.throws(()=>act(b,lay("inn-mount",2),1,paladin));
  b.rules.edition="2024";
  assert.equal(pick(),undefined);
  b.rules.edition="2014";delete b.mount.stable;
  assert.equal(pick(),undefined);
});
test("Preserve Life can wake a horse without dispelling its paralysis or exceeding half HP",()=>{
  const b=stableHorse(),pc={...hero,class:"cleric",subclass:"Life Domain",inventory:[horse,{name:"Holy Symbol"}]};
  const spend=amount=>act(b,{kind:"feature",id:"divine:preserveLife",allocation:[{target:"inn-mount",amount}]},1,pc);
  assert.throws(()=>spend(7));
  spend(6);
  assert.equal(b.mount.hp,6);
  assert.equal(b.mount.stable,undefined);
  assert.equal(b.mount.venom,550);
  assert.equal(b.resources.features["mount:damage:mare"],7);
});
