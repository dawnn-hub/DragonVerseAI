import {companionReactions} from "../server/opportunity.ts";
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

import {encounterBoss,heroActor,monsterAttack} from "../server/actorTurns.ts";
import {applyEnemySpell} from "../server/enemySpells.ts";
import {playerCanReact} from "../server/opportunity.ts";
const blade={name:"Scimitar",toHit:4,range:{type:"melee",normal:5},damage:"1d6+2",damageType:"slashing"};
const useProtection=e=>e.kind==="reaction"&&e.message.includes("Protection");
function guard(template="goblin"){
  const state=setup(rogue,5,template);
  const {hero,b,a,enemy}=state;
  hero.classFeatures={fightingStyle:"Protection"};
  hero.inventory=[{id:"shield",name:"Shield",equipped:true,slot:"offHand",type:"shield"}];
  a.position.q=1;
  enemy.position.q=2;
  b.protect=a.id;
  return state;
}
test("Protection spends the shared reaction before the first die, even on a miss, and survives reload as a policy",()=>{
  const {hero,b}=guard(),saved=JSON.parse(JSON.stringify(b));
  function attacks(state){
    const target=state.frame.party[0],enemy=state.frame.enemies[0];
    const faces=[20,1,1],r=createResolver(s=>{
      assert.equal(s,20);
      assert.equal(state.reacted,true);
      assert.equal(playerCanReact(state),false);
      assert.ok(useProtection(r.events[0]));
      return faces.shift();
    });
    for(let i=0;i<2;i++)monsterAttack(state,hero,enemy,target,blade,r);
    assert.deepEqual(r.events.filter(e=>e.kind==="roll").map(e=>e.faces),[[20,1],[1]]);
    assert.equal(r.events.find(e=>e.kind==="roll").kept,1);
    assert.equal(r.events.filter(useProtection).length,1);
    assert.equal(target.currentHp,30);
    assert.equal(state.protect,target.id);
    return r.events;
  }
  assert.deepEqual(attacks(saved),attacks(b));
  assert.deepEqual(saved,b);
});
test("Protection shares the normal advantage rules and leaves the ally's own Uncanny Dodge available",()=>{
  for(const cause of ["prone","dodge","none"]){
    const {hero,b,a,enemy}=guard();
    b.protect="any";
    if(cause!=="none")a.conditions.push(status(cause));
    const r=createResolver(s=>s===20?18:6);
    monsterAttack(b,hero,enemy,a,blade,r);
    const roll=r.events.find(e=>e.kind==="roll");
    assert.match(roll.name,/Protection/);
    assert.equal(roll.name.includes("cancelled"),cause==="prone");
    assert.equal(roll.faces.length,cause==="prone"?1:2);
    assert.equal(b.reacted,true);
    assert.ok(b.spentReactions.includes(a.id));
    assert.equal(a.currentHp,26);
  }
});
test("Protection rechecks the policy, shield, distance, sight of attacker and reaction permission on the actual attack",()=>{
  for(const reason of ["off","other","self","no shield","other style","far","hidden","invisibility","blinded","slow",
    "unconscious","no_reactions","surprised","stunned","spent","wild","preview","force"]){
    const {hero,b,a,enemy}=guard();
    if(reason==="off")delete b.protect;
    if(reason==="other")b.protect=wizard;
    if(reason==="self")b.protect="any";
    if(reason==="no shield")hero.inventory=[];
    if(reason==="other style")hero.classFeatures.fightingStyle="Dueling";
    if(reason==="far")b.position.q=-1;
    if(["hidden","invisibility"].includes(reason))enemy.conditions.push(status(reason));
    if(["slow","blinded","unconscious","no_reactions","surprised","stunned"].includes(reason))
      b.frame.conditions.push(status(reason));
    if(reason==="spent")b.reacted=true;
    if(reason==="wild")b.wild={form:"wolf"};
    if(reason==="preview")b.rules.edition="2024";
    if(reason==="force"){
      b.frame.focus={spellName:"wall of force",spellLevel:5,roundsCast:0};
      b.spellZone={name:"wall of force",rounds:9,center:{q:-1,r:0},wall:{shape:"sphere",radius:5}};
    }
    const prior=b.reacted,r=createResolver(()=>1);
    if(reason==="self"){enemy.position={q:0,r:1};}
    monsterAttack(b,hero,enemy,reason==="self"?heroActor(b):a,blade,r);
    assert.ok(r.events.some(e=>e.kind==="roll"),reason);
    assert.equal(r.events.some(useProtection),false,reason);
    assert.equal(b.reacted,prior,reason);
  }
});
test("Protection needs sight of the attacker, not the ally, and total cover cancels the attack before spending",()=>{
  const {b,hero,a,enemy}=guard("mage");
  a.conditions.push(status("invisibility"));
  enemy.position.q=3;
  b.sight={q:0,r:0,rows:["..#."]};
  const r=createResolver(()=>1);
  const attack=()=>applyEnemySpell(b,hero,enemy,{spell:"Fire Bolt",tier:0,target:a.id},r);
  attack();
  assert.equal(r.events.filter(e=>e.kind==="roll").length,0);
  assert.ok(!b.reacted);
  b.sight.rows=["...."];
  attack();
  assert.ok(r.events.some(useProtection));
  assert.match(r.events.find(e=>e.kind==="roll").name,/Fire Bolt.*Protection/);
});
test("Protection applies to attack spells only. It can preempt the Sentinel reaction to a missed attack",()=>{
  for(const spell of ["Fire Bolt","Shocking Grasp","Magic Missile","Fireball"]){
    const {b,hero,a,enemy}=guard("mage");
    hero.class="paladin";
    hero.classFeatures.feats=["Sentinel"];
    const r=createResolver(()=>1);
    if(spell==="Fire Bolt")enemy.position.q=4;
    if(spell==="Shocking Grasp")enemy.position={q:0,r:1};
    const tier=spell==="Magic Missile"?1:spell==="Fireball"?3:0;
    const plan={spell,tier,target:a.id,center:a.position};
    if(spell==="Shocking Grasp"){
      const off=structuredClone(b);
      delete off.protect;
      applyEnemySpell(off,hero,off.frame.enemies[0],plan,createResolver(()=>1));
      assert.equal(off.opportunity.sentinel,true);
    }
    applyEnemySpell(b,hero,enemy,plan,r);
    assert.equal(r.events.some(useProtection),tier===0,spell);
    assert.equal(!!b.reacted,tier===0,spell);
    assert.equal(b.opportunity,undefined);
  }
});
test("Protection imposes disadvantage on the first matching legendary attack",()=>{
  const {b,hero,enemy}=guard("echo-spider-queen");
  enemy.position.q=4;
  const r=createResolver(()=>1);
  encounterBoss(b,{},hero,r).legendary();
  assert.equal(b.boss.lastAction,"Web Trap");
  assert.equal(b.reacted,true);
  assert.match(r.events.find(e=>e.kind==="roll").name,/Web Trap.*Protection/);
});
test("a single Nimble Escape check can hide an archer from a recruit while their protector still sees the attack",()=>{
  for(const trained of [false,true]){
    const {hero,b,enemy,a}=guard();
    if(trained)Object.assign(hero,{wis:18,skills:{perception:{expertise:true}}});
    enemy.position.q=4;
    b.sight={q:0,r:0,rows:["..5.."]};
    b.sequence={actor:enemy.id};
    const dice=[12,1,1],r=createResolver(()=>dice.shift());
    monsterAttack(b,hero,enemy,a,{...blade,name:"Shortbow",range:{type:"ranged",normal:80}},r);
    const rolls=r.events.filter(e=>e.kind==="roll");
    assert.equal(rolls.length,2);
    assert.match(rolls[0].name,/Stealth/);
    assert.match(rolls[1].name,/unseen attacker/);
    assert.equal(r.events.some(useProtection),trained);
    assert.equal(rolls[1].faces.length,trained?1:2);
  }
});

test("2014 Pip uses Lucky on his own turn and opportunity attack after reload",()=>{
  for(const opportunity of [false,true])for(const edition of ["2014","2024"]){
    const {b,hero,a,enemy}=setup(rogue);
    b.rules.edition=edition;
    b.initiative.currentIndex=2;
    const run=loaded=>{
      const target=loaded.frame.enemies[0],legacy=edition==="2014";
      const dice=legacy?[1,16]:[1];
      const die=sides=>sides===20?dice.shift():3;
      const r=createResolver(die,{edition});
      const terrain={"0,0":5,"1,0":5,"2,0":5,"3,0":5};
      if(opportunity)companionReactions(loaded,target,{q:4,r:0},heroActor(loaded),r,hero);
      else r.events.push(...runActor(loaded,terrain,hero,{kind:"advance"},die));
      const attack=r.events.find(e=>e.kind==="roll"&&e.sides===20&&e.name.startsWith("Pip"));
      assert.equal(attack.kept,legacy?16:1);
      assert.equal(attack.reroll?.to,legacy?16:undefined);
      assert.equal(target.currentHp<enemy.currentHp,legacy);
      assert.deepEqual(dice,[]);
      if(opportunity)assert.deepEqual(loaded.spentReactions,[a.id]);
      return r.events;
    };
    assert.deepEqual(run(JSON.parse(JSON.stringify(b))),run(structuredClone(b)));
  }
});
