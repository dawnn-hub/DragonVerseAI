import assert from "node:assert/strict";
import test from "node:test";
import {recipientOptions} from "../client/src/lib/innRecipients.ts";
import {advanceBattle} from "../server/battleEngine.ts";
import {approachesFear,observer,visibleFear} from "../server/battleVision.ts";
import {dispel} from "../server/dispel.ts";
import {partySave} from "../server/divineFeatures.ts";
import {startHeroism} from "../server/innHeroism.ts";
import {enterEffects,enterFocus,leaveEffects} from "../server/innOngoing.ts";
import {hurtHero} from "../server/actorTurns.ts";
import {active,createResolver} from "../shared/rulesEngine/resolution.ts";

const allyId="companion-thrain-ironforge";
const noRoll=()=>assert.fail("Unexpected die");
const map={"0,0":5,"0,1":5,"1,0":5,"2,0":5};
const status=(id,source="foe",duration=-1)=>({id,name:id,source,duration});
function battle(edition="2014"){
  const hero={id:"pc",name:"Hero",race:"human",level:8,class:"bard",str:14,dex:12,con:12,int:10,wis:10,cha:18,
    spells:{prepared:["Heroism","False Life"],slotsMax:{1:4,2:3,3:2},slotsUsed:{}}};
  const ally={id:allyId,position:{q:0,r:1},currentHp:35,temporaryHp:0,conditions:[status("stunned")]};
  const enemy={id:"foe",position:{q:2,r:0},currentHp:35,temporaryHp:0,conditions:[status("stunned")]};
  const b={id:"battle",revision:0,phase:"player",round:1,levels:[8],rules:{edition,autoDodge:false,flanking:false},
    position:{q:0,r:0},movement:0,slots:0,maxHp:60,monsters:[{id:enemy.id,name:"Goblin",template:"goblin",maxHp:35,ac:12}],
    frame:{hp:40,temp:0,action:false,bonus:false,conditions:[],party:[ally],enemies:[enemy]},partyResources:{},
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player",name:hero.name,initiative:22,isActive:true,maxHp:60},
      {id:ally.id,type:"companion",name:"Thrain",initiative:16,isActive:true,maxHp:35},
      {id:enemy.id,type:"enemy",name:"Goblin",initiative:10,isActive:true,maxHp:35}]}};
  return {b,hero,ally,enemy};
}
function run({b,hero},command,die=noRoll){
  return advanceBattle(b,map,hero,typeof command==="string"?{kind:command}:command,die);
}
const group={kind:"cast",spell:"Heroism",target:"player",tier:2,targets:["player",allyId]};
function cycle(fixture){
  run(fixture,"end");
  run(fixture,"advance");
  return run(fixture,"advance");
}
const copy=x=>JSON.parse(JSON.stringify(x));

test("Heroism grants upcast fear immunity now, and separate pools at each actor's next start",()=>{
  const f=battle(),{b,hero,ally}=f;
  b.frame.conditions=[status("frightened")];
  ally.conditions.push(status("frightened"));
  assert.equal(visibleFear(b,observer(b),hero.id),true);
  assert.equal(approachesFear(b,observer(b),b.position,{q:1,r:0},hero.id),true);
  const offered=recipientOptions(b,{...group,targets:undefined});
  assert.deepEqual([offered.max,offered.range,offered.single],[2,5,false]);
  assert.equal(offered.recipients.find(a=>a.id===allyId).reason,"");
  run(f,group);
  assert.deepEqual(hero.spells.slotsUsed,{2:1});
  assert.equal(b.frame.action,true);
  assert.equal(b.frame.temp,0);
  assert.equal(ally.temporaryHp,0);
  assert.equal(b.frame.focus.spellName,"heroism");
  assert.equal(visibleFear(b,observer(b),hero.id),false);
  assert.equal(approachesFear(b,observer(b),b.position,{q:1,r:0},hero.id),false);
  assert.equal(active(ally.conditions).has("frightened"),false);
  const saver=createResolver(noRoll);
  assert.ok(partySave(b,hero,saver,allyId,"War Drums","wis",0,15,ally.conditions,0,undefined,"frightened"));
  assert.match(saver.events[0].message,/Heroism/);
  const reload={b:copy(b),hero:copy(hero)};
  run(f,"end");
  run(reload,"end");
  const left=run(f,"advance"),right=run(reload,"advance");
  assert.deepEqual(copy(left),copy(right));
  assert.equal(ally.temporaryHp,4);
  assert.equal(b.frame.temp,0);
  run(f,"advance");
  run(reload,"advance");
  assert.deepEqual(copy(b),copy(reload.b));
  assert.equal(b.frame.temp,4);
  ally.temporaryHp=1;
  b.frame.temp=2;
  cycle(f);
  assert.deepEqual([b.frame.temp,ally.temporaryHp],[4,4]);
  run(f,"dropFocus");
  assert.equal(b.frame.focus,undefined);
  assert.deepEqual([b.frame.temp,ally.temporaryHp],[0,0]);
  assert.equal(visibleFear(b,observer(b),hero.id),true);
});

test("invalid Heroism recipients and edition are rejected before spending or replacing focus",()=>{
  const cases=[
    {change:()=>{},cast:{...group,tier:1},error:/target limit/},
    {change:()=>{},cast:{...group,targets:["player","player"]},error:/distinct/},
    {change:({ally})=>{ally.currentHp=0},error:/willing/},
    {change:({ally})=>{ally.conditions.push(status("unconscious"))},error:/willing/},
    {change:({ally})=>{ally.position={q:0,r:2}},error:/range/},
    {change:({b})=>{b.summons={ids:[allyId]}},error:/remain after concentration/},
    {change:({b})=>{b.rules.edition="2024"},error:/unavailable/},
  ];
  for(const {change,cast=group,error} of cases){
    const f=battle(),{b,hero}=f;
    b.frame.focus={spellName:"bless",spellLevel:1,roundsCast:0};
    change(f);
    const saved=copy(b);
    assert.throws(()=>run(f,cast),error);
    assert.deepEqual(b,saved);
    assert.deepEqual(hero.spells.slotsUsed,{});
    assert.equal(b.frame.action,false);
  }
});

test("Heroism respects a saved temporary HP preference and cannot retain discarded Armor of Agathys",()=>{
  const f=battle(),{b,hero}=f;
  b.frame.temp=1;
  b.frame.conditions.push({...status("armor_of_agathys",hero.id,600),name:"Armor of Agathys",spellLevel:1});
  run(f,group);
  cycle(f);
  assert.equal(b.frame.temp,1);
  assert.ok(active(b.frame.conditions).has("armor_of_agathys"));
  assert.ok(b.features.some(o=>o.id==="heroism:replace"&&!o.reason));
  run(f,{kind:"feature",id:"heroism:replace"});
  assert.equal(b.frame.action,false);
  const saved={b:copy(b),hero:copy(hero)};
  cycle(saved);
  assert.equal(saved.b.frame.temp,4);
  assert.equal(active(saved.b.frame.conditions).has("armor_of_agathys"),false);
  const falseLife={kind:"cast",spell:"False Life",target:"player",tier:1,keepTemp:false};
  run(saved,falseLife,()=>3);
  assert.equal(saved.b.frame.temp,7);
  run(saved,"dropFocus");
  assert.equal(saved.b.frame.temp,7);
  assert.ok(active(saved.b.frame.conditions).has("false_life"));

  const keep=battle();
  keep.b.frame.temp=1;
  run(keep,group);
  run(keep,{kind:"feature",id:"heroism:keep"});
  cycle(keep);
  run(keep,"dropFocus");
  assert.equal(keep.b.frame.temp,1);
});

test("Dispel, expiration and damage stop only the affected Heroism pools",()=>{
  const f=battle(),{b,hero,ally}=f;
  run(f,group);
  cycle(f);
  dispel(b,hero,ally.id,3,"bard",createResolver(noRoll));
  assert.equal(ally.temporaryHp,0);
  assert.equal(b.frame.temp,4);
  assert.equal(b.frame.focus.spellName,"heroism");
  b.frame.conditions.find(c=>c.id==="heroism").duration=1;
  cycle(f);
  assert.equal(b.frame.temp,0);
  assert.equal(b.frame.focus,undefined);

  const broken=battle();
  run(broken,group);
  cycle(broken);
  const damage=createResolver(()=>1);
  hurtHero(broken.b,broken.hero,{attack:"Test",attackerId:"foe",attacker:"Goblin",dice:"1",damageType:"slashing",critical:false},false,damage);
  assert.equal(broken.b.frame.focus,undefined);
  assert.equal(broken.b.frame.temp,0);
  assert.equal(broken.ally.temporaryHp,0);
});

test("Heroism stores partial time, exact recipient IDs and only remaining owned pools across encounters",()=>{
  const f=battle(),{b,hero,ally}=f;
  run(f,group);
  cycle(f);
  run(f,{kind:"feature",id:"heroism:replace"});
  b.frame.temp=2;
  ally.temporaryHp=1;
  for(const a of [b.frame,ally])a.conditions.find(c=>c.id==="heroism").elapsedMs=550;
  const ledger={hp:40,spent:0,ongoing:leaveEffects(b,hero,1000)};
  assert.deepEqual(ledger.ongoing,[{id:"heroism",spellLevel:2,until:54450,focus:true,targets:["player",allyId],
    heroism:{points:4,pools:{player:2,[allyId]:1},choice:"replace"}}]);
  const next=battle();
  const carried=enterEffects(next.hero,copy(ledger),1200);
  next.b.frame.conditions.push(...carried);
  enterFocus(next.b,next.hero,carried);
  assert.equal(next.b.frame.conditions.find(c=>c.id==="heroism").elapsedMs,750);
  assert.deepEqual([next.b.frame.temp,next.ally.temporaryHp],[2,1]);
  startHeroism(next.b,"player",[]);
  assert.deepEqual([next.b.frame.temp,next.ally.temporaryHp],[4,1]);
  run(next,"dropFocus");
  assert.deepEqual([next.b.frame.temp,next.ally.temporaryHp],[0,0]);
  assert.deepEqual(enterEffects(next.hero,ledger,55000),[]);
  assert.deepEqual(enterEffects(next.hero,{...ledger,ongoing:[{...ledger.ongoing[0],heroism:{points:4,pools:{[allyId]:5}}}]},1200),[]);
});

test("Heroism respects Counterspell and Slow before granting any pool or fear immunity",()=>{
  const countered=battle(),{b}=countered;
  b.monsters[0].template="mage";
  b.frame.enemies[0].conditions=[];
  run(countered,group);
  assert.equal(b.frame.focus,undefined);
  assert.equal(b.frame.temp,0);
  assert.equal(active(countered.ally.conditions).has("heroism"),false);
  assert.deepEqual(countered.hero.spells.slotsUsed,{2:1});

  const delayed=battle();
  delayed.b.frame.conditions.push(status("slow"));
  run(delayed,group,()=>11);
  assert.equal(delayed.b.delayedCast.command.spell,"Heroism");
  assert.equal(delayed.b.frame.focus,undefined);
  assert.equal(active(delayed.ally.conditions).has("heroism"),false);
  cycle(delayed);
  run(delayed,"completeCast");
  assert.equal(delayed.b.frame.focus.spellName,"heroism");
  assert.equal(delayed.b.frame.temp,0);
  assert.equal(delayed.ally.temporaryHp,0);
  assert.deepEqual(delayed.hero.spells.slotsUsed,{2:1});
});
