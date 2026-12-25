// node --import tsx tests/innCompanionReactions.mjs
import assert from "node:assert/strict";
import {enemyCounter} from "../server/counterspell.ts";
import {runActor} from "../server/actorTurns.ts";
import {companionMissileShield,preferMissileShield,companionCounter,companionDefense,expireCompanionShield} from "../server/companionReactions.ts";
import {active,createResolver,effectiveAC,tick} from "../shared/rulesEngine/resolution.ts";

const wizard="companion-eldric-stormweaver",rogue="companion-pip-nimblefingers";
const status=id=>({id,name:id,source:"enemy",duration:2});
const noDie=()=>assert.fail("Unexpected die");
const hit={hit:true,canShield:true,canDodge:true};
function setup(id=wizard,level=5,template="goblin"){
  const hero={id:"pc",name:"Ava",class:"fighter",race:"human",level,str:14,dex:10,int:10,con:10,wis:10,cha:10,inventory:[]};
  const actor=(id,q)=>({id,position:{q,r:0},conditions:[],currentHp:30,temporaryHp:0});
  const a=actor(id,2),enemy=actor("e",3),resource={wind:false,used:{}};
  const b={id:"enc",phase:"others",revision:0,round:1,rules:{edition:"2014",flanking:false},position:{q:0,r:0},levels:[level],maxHp:50,slots:0,
    frame:{enemies:[enemy],party:[a],hp:50,temp:0,action:false,bonus:false,conditions:[]},partyResources:{[id]:resource},
    monsters:[{id:"e",name:template,template,ac:12,maxHp:30,resistances:[],immunities:[],vulnerabilities:[]}],
    initiative:{currentIndex:0,combatants:[{id:"e",name:template,type:"enemy",initiative:17,isActive:true},
      {id:"player",name:"Ava",type:"player",initiative:12,isActive:true},
      {id,name:id,type:"companion",initiative:10,isActive:true}]}};
  const terrain={"0,0":5,"1,0":5,"2,0":5,"3,0":5};
  const run=(kind,face=10)=>runActor(b,terrain,hero,{kind},s=>s===20?face:3);
  return {hero,b,a,enemy,resource,run};
}
{
  const {hero,b,a,resource}=setup();
  resource.used={1:4};
  const r=createResolver(noDie);
  assert.equal(companionDefense(b,hero,r,a,hit),"shield");
  assert.deepEqual(resource.used,{1:4,2:1});
  assert.deepEqual(b.spentReactions,[wizard]);
  assert.equal(a.conditions[0].spellLevel,2);
  a.conditions=tick(a.conditions);
  assert.equal(effectiveAC(12,a.conditions),17);
  assert.equal(companionDefense(b,hero,r,a,hit),undefined);
  expireCompanionShield(a);
  assert.equal(effectiveAC(12,a.conditions),12);
}
for(const id of ["silenced","surprised","stunned","slow","no_reactions"]){
  const {hero,b,a,resource}=setup();
  a.conditions=[status(id)];
  assert.equal(companionDefense(b,hero,createResolver(noDie),a,hit),undefined);
  assert.deepEqual(resource.used,{});
}
{
  const {hero,b,a,resource}=setup();
  const r=createResolver(()=>20);
  const crit=r.attack({actor:"Goblin",weapon:"Sword",target:"Eldric",mods:[],ac:12,attacker:[],defender:[]});
  assert.equal(companionDefense(b,hero,r,a,crit),undefined);
  resource.used={1:4,2:3,3:2};
  assert.equal(companionDefense(b,hero,r,a,hit),undefined);
  assert.equal(b.spentReactions,undefined);
}
{
  const {hero,b,a}=setup(rogue);
  const r=createResolver(()=>20);
  const unseen=r.attack({actor:"Goblin",weapon:"Sword",target:"Pip",mods:[],ac:14,attacker:[],defender:[],defenderSees:false});
  assert.equal(companionDefense(b,hero,r,a,unseen),undefined);
  assert.equal(companionDefense(b,hero,r,a,hit),"dodge");
  assert.equal(companionDefense(b,hero,r,a,hit),undefined);
}
for(const [id,level,edition] of [[rogue,4,"2014"],[rogue,5,"2024"],[wizard,5,"2024"]]){
  const {hero,b,a}=setup(id,level);
  b.rules.edition=edition;
  assert.equal(companionDefense(b,hero,createResolver(noDie),a,hit),undefined);
}
{
  const {hero,b,a,enemy,resource}=setup();
  const r=createResolver(noDie);
  a.conditions=[status("silenced")];
  assert.equal(companionCounter(b,hero,r,enemy,"Fireball",3),true);
  assert.deepEqual(resource.used,{3:1});
  assert.equal(companionDefense(b,hero,r,a,hit),undefined);
  assert.equal(companionCounter(b,hero,r,enemy,"Fireball",3),false);
}
for(const [level,face,result,tier] of [[5,9,false,3],[5,10,true,3],[7,1,true,4]]){
  const {hero,b,enemy,resource}=setup(wizard,level);
  const r=createResolver(()=>face);
  assert.equal(companionCounter(b,hero,r,enemy,"Magic Missile",4),result);
  assert.deepEqual(resource.used,{[tier]:1});
  assert.equal(r.events.filter(e=>e.kind==="roll").length,tier===4?0:1);
}
for(const reason of ["far","invisible","low","spent","unconscious","wall"]){
  const {hero,b,a,enemy,resource}=setup(wizard,reason==="low"?4:5);
  if(reason==="far")enemy.position.q=15;
  if(reason==="invisible")enemy.conditions=[status("invisibility")];
  if(reason==="spent")b.spentReactions=[wizard];
  if(reason==="unconscious")a.currentHp=0;
  if(reason==="wall"){enemy.position.q=4;b.sight={q:0,r:0,rows:["...#."]};}
  assert.equal(companionCounter(b,hero,createResolver(noDie),enemy,"Magic Missile",1),false);
  assert.deepEqual(resource.used,{});
}
{
  const {b,a,run}=setup();
  const events=run("advance");
  assert.ok(events.some(e=>e.kind==="reaction"&&e.message.includes("Shield")));
  assert.equal(a.currentHp,30);
  assert.equal(active(a.conditions).has("shield"),true);
  run("end");
  run("advance",1);
  assert.equal(active(a.conditions).has("shield"),false);
  assert.equal(b.spentReactions.includes(wizard),false);
}
{
  const {a,run}=setup(rogue);
  const events=run("advance");
  assert.ok(events.some(e=>e.kind==="reaction"&&e.message.includes("Uncanny Dodge")));
  assert.equal(a.currentHp,28);
}
{
  const {b,run,resource}=setup(wizard,5,"mage");
  const events=run("advance");
  assert.ok(events.some(e=>e.kind==="reaction"&&e.message.includes("Counterspell")));
  assert.equal(b.frame.hp,50);
  assert.deepEqual(resource.used,{3:1});
}
{
  const {b,hero,resource}=setup(wizard,5,"mage");
  const r=createResolver(noDie);
  assert.equal(enemyCounter(b,hero,"Fireball",3,r),false);
  assert.deepEqual(resource.used,{3:1});
  assert.deepEqual(b.spentReactions,["e",wizard]);
  assert.equal(b.reacted,undefined);
  assert.ok(r.events.some(e=>e.kind==="reaction"&&e.message.includes("Counterspell interrupted")));
}
{
  const {b,hero,a,resource}=setup();
  const r=createResolver(noDie);
  a.conditions=[status("blinded")];
  assert.equal(preferMissileShield(b,a),true);
  assert.deepEqual(resource.used,{});
  assert.equal(companionMissileShield(b,hero,r,a),true);
  a.conditions.push(status("silenced"));
  assert.equal(companionMissileShield(b,hero,r,a),true);
  assert.deepEqual(resource.used,{1:1});
  assert.equal(r.events.filter(e=>e.kind==="reaction").length,1);
  assert.deepEqual(b.spentReactions,[wizard]);
  expireCompanionShield(a);
  assert.equal(companionMissileShield(b,hero,r,a),false);
}
for(const reason of ["silenced","spent","incapacitated","2024","empty","rogue"]){
  const {b,hero,a,resource}=setup(reason==="rogue"?rogue:wizard);
  if(reason==="2024")b.rules.edition="2024";
  if(reason==="spent")b.spentReactions=[a.id];
  if(reason==="empty")resource.used={1:4,2:3,3:2};
  if(["silenced","incapacitated"].includes(reason))a.conditions.push(status(reason));
  const before=structuredClone(b);
  assert.equal(preferMissileShield(b,a),false);
  assert.equal(companionMissileShield(b,hero,createResolver(noDie),a),false);
  assert.deepEqual(b,before);
}
for(const level of [1,5]){
  const {b,a,run,resource}=setup(wizard,level,"mage");
  b.frame.conditions.push(status("invisibility"));
  const events=run("advance");
  assert.ok(events.some(e=>e.kind==="reaction"&&e.message.includes("Shield")));
  assert.equal(events.some(e=>e.kind==="roll"&&e.sides===4),false);
  assert.equal(a.currentHp,30);
  assert.equal(b.frame.hp,50);
  assert.deepEqual(resource.used,{1:1});
  assert.deepEqual(b.spentReactions,[wizard]);
  assert.equal(active(a.conditions).has("shield"),true);
}
console.log("Inn companion Shield, Uncanny Dodge, Counterspell, visibility, resource persistence and turn timing passed");
{
  const {b,enemy,run,resource}=setup();
  enemy.currentHp=9;
  b.initiative.currentIndex=b.initiative.combatants.findIndex(t=>t.id===wizard);
  const events=run("advance");
  assert.deepEqual(events.filter(e=>e.sides===4).map(e=>e.faces),[[3]]);
  assert.deepEqual(resource.used,{1:1});
  assert.equal(enemy.currentHp,0);
  console.log("A companion Magic Missile spends one slot and shares the damage roll across darts");
}

import test from "node:test";
test("2014 companion Counterspell checks fear against its own source, including War Drums after reload",()=>{
  for(const [cause,low] of [["visible",true],["wall",false],["war drums",true],["obscured drums",false],
    ["expired",false],["hidden",false],["defeated",false],["multiple",true],["poisoned",true],["poisoned behind wall",true],["unknown",false]]){
    const {b,hero,a,enemy}=setup(wizard,5,"mage");
    const foe={...structuredClone(enemy),id:"war",position:{q:0,r:0}};
    b.frame.enemies.push(foe);
    b.monsters.push({id:foe.id,template:"goblin",name:"War drummer",ac:12,maxHp:30});
    const fear={...status("frightened"),source:foe.id};
    if(cause.includes("drums")){
      b.boss={id:foe.id};
      fear.source="inn-boss:War Drums";
    }
    if(["wall","obscured drums","multiple","poisoned behind wall"].includes(cause))b.sight={q:0,r:0,rows:[".#.."]};
    if(cause==="unknown")fear.source="untracked";
    if(cause==="expired")fear.duration=0;
    if(cause==="hidden")foe.conditions=[status("invisibility")];
    if(cause==="defeated")foe.currentHp=0;
    a.conditions=[fear];
    if(cause==="multiple")a.conditions.push({...fear,source:enemy.id});
    if(cause.startsWith("poisoned"))a.conditions.push(status("poisoned"));
    const saved=JSON.parse(JSON.stringify(b)),faces=[10,2];
    const r=createResolver(s=>{assert.equal(s,20);return faces.shift()});
    assert.equal(companionCounter(saved,hero,r,saved.frame.enemies[0],"Ice Storm",4),!low,cause);
    assert.deepEqual(r.events[0].faces,low?[10,2]:[10]);
    assert.equal(r.events[0].name.includes("frightened"),low&&cause!=="poisoned behind wall");
    assert.equal(r.events[0].name.includes("poisoned"),cause.startsWith("poisoned"));
    assert.deepEqual(saved.frame.party[0].conditions,a.conditions);
    assert.deepEqual(saved.spentReactions,[a.id]);
    assert.deepEqual(saved.partyResources[a.id].used,{3:1});
    assert.equal(companionCounter(saved,hero,r,saved.frame.enemies[0],"Ice Storm",4),false);
  }
});

test("a frightened companion cannot see the caster through a wall but may automatically counter in sight",()=>{
  const {b,hero,a,enemy,resource}=setup(wizard,7,"mage");
  a.conditions=[{...status("frightened"),source:enemy.id}];
  enemy.position.q=4;
  b.sight={q:0,r:0,rows:["...#."]};
  const r=createResolver(noDie);
  assert.equal(companionCounter(b,hero,r,enemy,"Ice Storm",4),false);
  assert.deepEqual(resource.used,{});
  b.sight.rows=["....."];
  assert.equal(companionCounter(b,hero,r,enemy,"Ice Storm",4),true);
  assert.deepEqual(resource.used,{4:1});
  assert.equal(r.events.filter(e=>e.kind==="roll").length,0);
});

test("Eldric's Counterspell uses his own Guidance before deciding whether Inspiration is needed",()=>{
  for(const [tier,face,bonus,expected] of [[3,0,0,[]],[4,10,0,[20]],[4,8,2,[20,4]],[4,8,1,[20,4,8]]]){
    const {hero,b,a,enemy}=setup(wizard,5,"mage");
    a.conditions=[{...status("guidance"),source:hero.id},status("bardic_inspiration")];
    b.frame.focus={spellName:"guidance",spellLevel:0,roundsCast:0};
    b.effects={["inspire:"+a.id]:8};
    const saved=JSON.parse(JSON.stringify(b)),r=createResolver(n=>n===20?face:n===4?bonus:1);
    assert.ok(companionCounter(saved,hero,r,enemy,"Spell",tier));
    assert.deepEqual(r.events.filter(e=>e.kind==="roll").map(e=>e.sides),expected);
    assert.equal(!!saved.frame.focus,!expected.includes(4));
    assert.equal(active(saved.frame.party[0].conditions).has("guidance"),!expected.includes(4));
    assert.equal(active(saved.frame.party[0].conditions).has("bardic_inspiration"),!expected.includes(8));
    assert.deepEqual(saved.partyResources[a.id].used,{3:1});
  }
});
