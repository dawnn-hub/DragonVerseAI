import {rollAmbush} from "../server/ambush.ts";
import {enterSummons,leaveSummons} from "../server/summonTravel.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {advanceBattle} from "../server/battleEngine.ts";
import {frame,command} from "../shared/rulesEngine/battle.ts";
import {summonForm,summonLabel} from "../shared/rulesEngine/conjure.ts";
import {companionReactions} from "../server/opportunity.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {cleanupSummons,summonSave,summonProfile,summonTurn} from "../server/summons.ts";

function setup(){
  const pc={id:"pc",name:"Rowan",class:"druid",race:"human",level:17,str:10,dex:12,con:12,int:12,wis:18,cha:10,inventory:[],
    spells:{prepared:["Conjure Animals","Fog Cloud"],slotsMax:{1:2,3:3,4:2,5:2,6:1,7:1,8:1,9:1},slotsUsed:{}}};
  const map={};
  for(let q=-3;q<16;q++)for(let r=-3;r<=3;r++)map[q+","+r]=5;
  const b={id:"battle",revision:0,round:1,phase:"player",rules:{edition:"2014",autoDodge:false,flanking:false},
    levels:[17],position:{q:0,r:0},movement:0,slots:0,maxHp:90,monsters:[{id:"e",template:"ogre",name:"Ogre",
      ac:11,maxHp:90,resistances:[],immunities:[],vulnerabilities:[]}],
    frame:{hp:90,temp:0,action:false,bonus:false,conditions:[],party:[],enemies:[
      {id:"e",position:{q:4,r:0},currentHp:90,temporaryHp:0,conditions:[]}]},partyResources:{},
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player",name:pc.name,initiative:18,isActive:true},
      {id:"e",type:"enemy",name:"Ogre",initiative:5,isActive:true}]}};
  const run=(c,die=n=>Math.min(n,10))=>advanceBattle(b,map,pc,typeof c==="string"?{kind:c}:c,die).events;
  const cast=(tier=3,q=3,face=10)=>run({kind:"cast",spell:"Conjure Animals",tier,center:{q,r:0},target:"ground"},()=>face);
  return {pc,b,map,run,cast};
}
test("CR 1 pack scales by tier, rolls once and preserves the hero's initiative cursor",()=>{
  for(const [tier,n] of [[3,2],[4,2],[5,4],[6,4],[7,6],[8,6],[9,8]]){
    const {pc,b,cast,run}=setup();
    const events=cast(tier,2,20);
    assert.equal(events.filter(e=>e.kind==="roll").length,1);
    assert.equal(b.frame.party.length,n);
    assert.equal(new Set(b.frame.party.map(x=>JSON.stringify(x.position))).size,n);
    assert.equal(b.initiative.currentIndex,n);
    assert.ok(b.initiative.combatants.slice(0,n).every(t=>t.initiative===22));
    assert.deepEqual(pc.spells.slotsUsed,{[tier]:1});
    assert.deepEqual(b.partyResources,{});
    run("dropFocus");
    assert.equal(b.frame.party.length,0);
    assert.equal(b.initiative.currentIndex,0);
    assert.equal(b.summons,undefined);
  }
});
test("No slots spent for an occupied, distant, occluded or undersized summoning area or 2024",()=>{
  for(const prepare of [
    f=>()=>f.cast(3,4),f=>()=>f.cast(3,13),
    f=>{f.b.sight={q:0,r:0,rows:[".#..."]};return ()=>f.cast()},
    f=>{for(const k in f.map)if(!["0,0","3,0"].includes(k))delete f.map[k];return ()=>f.cast()},
    f=>{f.b.rules.edition="2024";return ()=>f.cast()}
  ]){
    const f=setup();assert.throws(prepare(f));
    assert.deepEqual(f.pc.spells.slotsUsed,{});
    assert.equal(f.b.frame.action,false);
    assert.equal(f.b.summons,undefined);
  }
});
test("Wolves act in group order, apply Pack Tactics and knockdown, and expire on the caster turn",()=>{
  const {b,cast,run}=setup();cast();
  Object.assign(b,JSON.parse(JSON.stringify(b)));
  run("end");
  const first=run("advance",n=>n===20?7:1);
  assert.equal(b.frame.enemies[0].currentHp,85);
  assert.equal(b.frame.enemies[0].conditions[0].id,"prone");
  const second=run("advance",n=>n===20?7:1);
  assert.ok([...first,...second].some(e=>e.name?.includes("Pack Tactics")));
  assert.equal(b.frame.enemies[0].currentHp,80);
  b.summons.rounds=1;
  run("advance",()=>1);
  assert.equal(b.phase,"player");
  assert.equal(b.frame.focus,undefined);
  assert.equal(b.summons,undefined);
});
test("A fallen spirit vanishes without death saves and the rest disappear when concentration breaks",()=>{
  const {b,cast,run}=setup();cast();
  const [one,two]=b.frame.party;
  one.currentHp=0;
  run("end");
  assert.deepEqual(b.summons.ids,[two.id]);
  assert.equal(b.initiative.combatants[b.initiative.currentIndex].id,two.id);
  assert.equal(b.deathSaves?.[one.id],undefined);
  delete b.frame.focus;
  cleanupSummons(b,[]);
  assert.equal(b.frame.party.length,0);
  assert.equal(b.initiative.combatants[b.initiative.currentIndex].id,"e");
});
test("A countered summon spends its slot and creates no combatants",()=>{
  const {b,pc,cast}=setup();
  b.monsters[0].template="mage";
  cast();
  assert.equal(b.summons,undefined);
  assert.equal(b.initiative.combatants.length,2);
  assert.deepEqual(pc.spells.slotsUsed,{3:1});
});
test("An enemy hit breaking concentration removes the pack before its next initiative",()=>{
  const {b,cast,run}=setup();
  b.frame.enemies[0].position={q:1,r:0};
  cast(3,7,1);
  run("end");
  const rolls=[16,1];
  run("advance",n=>n===20?rolls.shift():2);
  assert.ok(b.frame.hp<90);
  assert.equal(b.frame.focus,undefined);
  assert.equal(b.summons,undefined);
  assert.equal(b.initiative.combatants.length,2);
  assert.equal(b.phase,"player");
});
test("Withdrawal clears the battle roster without touching permanent companions",()=>{
  const {b,cast,run}=setup();
  const ally={id:"companion-thrain-ironforge",position:{q:-1,r:0},currentHp:40,temporaryHp:0,conditions:[]};
  b.frame.party.push(ally);
  b.initiative.combatants.push({id:ally.id,type:"companion",name:"Thrain",initiative:1,isActive:true});
  cast();
  run("leave");
  assert.deepEqual(b.frame.party,[ally]);
  assert.equal(b.initiative.combatants.length,3);
  assert.equal(b.summons,undefined);
});

const order=(order,target)=>({kind:"summonOrder",order,...(target?{target}:{})});
function addEnemy(b,q){
  b.frame.enemies.push({...b.frame.enemies[0],id:"second",position:{q,r:0},conditions:[]});
  b.monsters.push({...b.monsters[0],name:"Second ogre",id:"second"});
  b.initiative.combatants.push({...b.initiative.combatants[1],id:"second",name:"Second ogre",initiative:3});
}
test("A free focus command survives reload and takes precedence over a closer enemy",()=>{
  const {b,cast,run,pc}=setup();
  addEnemy(b,7);
  cast();
  const before=structuredClone(pc.spells);
  b.frame.action=false;
  run(order("focus","second"),()=>assert.fail("no roll to issue a verbal command"));
  assert.equal(b.frame.action,false);
  assert.equal(b.frame.bonus,false);
  assert.equal(b.reacted,undefined);
  assert.deepEqual(pc.spells,before);
  Object.assign(b,JSON.parse(JSON.stringify(b)));
  run("end");
  run("advance",n=>n===20?7:1);
  assert.equal(b.frame.enemies[0].currentHp,90);
  assert.equal(b.frame.enemies[1].currentHp,85);
  b.frame.enemies[1].currentHp=0;
  cleanupSummons(b,[]);
  assert.equal(b.summons.order,"auto");
  assert.equal(b.summons.target,undefined);
  run("advance",n=>n===20?7:1);
  assert.equal(b.frame.enemies[0].currentHp,85);
});
test("Dodge orders protect each wolf until its next turn, even if the caster changes orders",()=>{
  const {b,cast,run}=setup();
  cast();
  const before=b.frame.party.map(a=>a.position);
  run(order("defend"));
  run("end");
  const dodge=()=>b.frame.party.map(a=>a.conditions.some(c=>c.id==="dodge"));
  run("advance");
  run("advance");
  assert.deepEqual(b.frame.party.map(a=>a.position),before);
  assert.equal(b.frame.enemies[0].currentHp,90);
  assert.deepEqual(dodge(),[true,true]);
  run("advance",()=>1);
  assert.equal(b.phase,"player");
  run(order("auto"));
  assert.deepEqual(dodge(),[true,true]);
  run("end");
  run("advance");
  assert.deepEqual(dodge(),[false,true]);
});
test("Orders require active summons and speech, need a valid focus, and break hiding",()=>{
  const {b,cast,run}=setup();
  assert.throws(()=>run(order("defend")),/No summoned/);
  cast();
  assert.throws(()=>run(order("focus","ally")),/visible living/);
  assert.throws(()=>run(order("defend","e")),/focus order/);
  b.frame.conditions.push({id:"silenced",name:"Silence",source:"test",duration:2});
  assert.throws(()=>run(order("defend")),/verbal/);
  b.frame.conditions=[{id:"hidden",name:"Hidden",source:"pc",duration:-1}];
  b.effects={hidden:20};
  run(order("defend"));
  assert.equal(b.effects.hidden,undefined);
  assert.equal(b.frame.conditions.some(c=>c.id==="hidden"),false);
  assert.equal(b.frame.action,true);
  run("end");
  assert.throws(()=>run(order("auto")),/Wait for your turn/);
});
test("A deafened wolf keeps its earlier order until it hears a replacement",()=>{
  const {b,cast,run}=setup();
  cast();
  b.frame.party[0].conditions.push({id:"deafened",name:"Deafened",duration:1,source:"test"});
  run(order("defend"));
  assert.equal(b.summons.orders[b.frame.party[0].id].order,"auto");
  run("end");
  run("advance",n=>n===20?7:1);
  assert.equal(b.frame.enemies[0].currentHp,85);
  run("advance");
  assert.equal(b.frame.enemies[0].currentHp,85);
  assert.ok(b.frame.party[1].conditions.some(c=>c.id==="dodge"));
  run("advance",()=>1);
  run(order("defend"));
  assert.equal(b.summons.orders,undefined);
});

const wolves=tier=>command.parse({kind:"cast",spell:"Conjure Animals",beast:"wolf",tier,target:"ground",center:{q:3,r:0}});
test("CR 1/4 option uses the wolf profile and full pack across all slot tiers",()=>{
  for(const [tier,count] of [[3,8],[4,8],[5,16],[6,16],[7,24],[8,24],[9,32]]){
    const {b,run,pc}=setup();
    const events=run(wolves(tier));
    assert.equal(b.summons.beast,"wolf");
    assert.equal(b.summons.ids.length,count);
    assert.equal(b.frame.party.length,count);
    assert.ok(b.frame.party.every(a=>a.currentHp===11));
    assert.equal(b.initiative.combatants[1].name,"Wolf 1");
    assert.equal(events.filter(e=>e.kind==="roll").length,1);
    assert.equal(frame.parse({...b.frame,raging:false}).party.length,count);
    assert.deepEqual(pc.spells.slotsUsed,{[tier]:1});
  }
});
test("Ordinary wolf Bite uses 2d4+2 and DC 11, not the dire wolf stats",()=>{
  const {b,run}=setup();
  run(wolves(3));
  run("end");
  run("advance",n=>n===20?7:1);
  assert.equal(b.frame.enemies[0].currentHp,86);
  assert.deepEqual(b.frame.enemies[0].conditions,[]);
});
test("Unsupported beasts or too little space for all eight wolves leave the cast unspent",()=>{
  const {b,pc,map,run}=setup();
  assert.throws(()=>command.parse({...wolves(3),beast:"ogre"}));
  for(const k of Object.keys(map))if(!["0,0","1,0","2,0","3,0"].includes(k))delete map[k];
  assert.throws(()=>run(wolves(3)),/8 visible open spaces/);
  assert.equal(b.frame.action,false);
  assert.deepEqual(pc.spells.slotsUsed,{});
});

const summon=(beast,tier=3)=>command.parse({...wolves(tier),beast});
for(const [beast,label,cr,base,hp,ac,con,bonus,dice,damage] of [
  ["black_bear","Black Bear","1/2",4,19,11,2,4,[6,4,4],7],
  ["polar_bear","Polar Bear","2",1,42,12,3,7,[8,6,6],13],
  ["brown_bear","Brown Bear","1",2,34,11,3,6,[8,6,6],11],
  ["giant_badger","Giant Badger","1/4",8,13,10,2,3,[6,4,4],5]
]){
  test(label+" counts, defenses and group initiative survive reload at every tier",()=>{
    for(const [tier,multiplier] of [[3,1],[4,1],[5,2],[6,2],[7,3],[8,3],[9,4]]){
      const {b,pc,run}=setup();
      const count=base*multiplier;
      assert.equal(summonLabel(beast,tier),count+" "+label+(count===1?"":"s")+" · CR "+cr);
      const events=run(summon(beast,tier));
      Object.assign(b,JSON.parse(JSON.stringify(b)));
      assert.equal(b.summons.beast,beast);
      assert.equal(b.frame.party.length,count);
      assert.equal(new Set(b.frame.party.map(a=>JSON.stringify(a.position))).size,count);
      assert.deepEqual(b.summons.ids,b.frame.party.map(a=>a.id));
      assert.equal(b.frame.focus.spellLevel,tier);
      assert.deepEqual(pc.spells.slotsUsed,{[tier]:1});
      assert.equal(events.filter(e=>e.kind==="roll").length,1);
      for(const a of b.frame.party){
        const spirit=summonProfile(b,a);
        assert.equal(a.currentHp,hp);
        assert.equal(spirit.maxHp,hp);
        assert.equal(spirit.ac,ac);
        assert.equal(summonSave(b,a,"con"),con);
        assert.equal(b.initiative.combatants.find(t=>t.id===a.id).initiative,10);
      }
    }
  });
  test(label+" uses its own Bite and Claws without wolf benefits",()=>{
    const {b,run}=setup();
    run(summon(beast));
    b.position={q:4,r:-1}; // Adjacent ally must not grant Pack Tactics.
    run("end");
    const rolled=[];
    const events=run("advance",n=>{rolled.push(n);return n===20?10:1;});
    assert.deepEqual(rolled,[20,dice[0],20,...dice.slice(1)]);
    assert.deepEqual(events.filter(e=>e.kind==="roll"&&e.sides===20).map(e=>e.bonus),[bonus,bonus]);
    assert.equal(b.frame.enemies[0].currentHp,90-damage);
    assert.deepEqual(b.frame.enemies[0].conditions,[]);
    const attacks=events.filter(e=>e.kind==="attack");
    assert.equal(attacks.length,2);
    assert.match(attacks[0].message,new RegExp(label+" 1 · Bite"));
    assert.match(attacks[1].message,new RegExp(label+" 1 · Claws"));
  });
}
for(const [beast,scores,walk,bite,claws] of [
  ["brown_bear",[19,10,16,2,13,7],40,"1d8+4","2d6+4"],
  ["giant_badger",[13,10,15,2,12,5],30,"1d6+1","2d4+1"]
]){
  test(beast+" uses the 2014 ability scores and natural weapon damage types",()=>{
    const form=summonForm(beast);
    assert.deepEqual(["str","dex","con","int","wis","cha"].map(key=>form.abilityScores[key]),scores);
    assert.equal(form.speed.walk,walk);
    assert.deepEqual(form.attacks.map(a=>[a.name,a.damage,a.damageType,a.range.normal]),[
      ["Bite",bite,"piercing",5],["Claws",claws,"slashing",5]
    ]);
  });
  test(beast+" replays an upcast group turn and removes its remaining initiative entries on concentration loss",()=>{
    const {b,pc,map,run}=setup();
    run(summon(beast,5));
    run(order("focus","e"));
    run("end");
    const [first,second]=b.summons.ids;
    assert.equal(b.initiative.combatants[b.initiative.currentIndex].id,first);
    const saved=JSON.parse(JSON.stringify({b,pc}));
    const die=n=>n===20?10:1;
    const original=run("advance",die);
    const replay=advanceBattle(saved.b,map,saved.pc,{kind:"advance"},die);
    assert.deepEqual(replay.events,original);
    assert.deepEqual(JSON.parse(JSON.stringify(saved.b)),JSON.parse(JSON.stringify(b)));
    assert.equal(saved.b.initiative.combatants[saved.b.initiative.currentIndex].id,second);
    assert.equal(saved.b.summons.target,"e");
    advanceBattle(saved.b,map,saved.pc,{kind:"dropFocus"},()=>assert.fail("no extra roll on dismissal"));
    assert.deepEqual(saved.b.initiative.combatants.map(t=>t.id),["player","e"]);
    assert.equal(saved.b.initiative.currentIndex,1);
    assert.deepEqual(saved.b.frame.party,[]);
    assert.equal(saved.b.summons,undefined);
    assert.equal(saved.b.frame.focus,undefined);
    assert.deepEqual(saved.b.partyResources,{});
    assert.deepEqual(saved.pc.spells.slotsUsed,{5:1});
  });
}
test("a conjured badger can react in ordinary darkness where a brown bear cannot",()=>{
  for(const beast of ["giant_badger","brown_bear"]){
    const {b,pc,run}=setup();
    run(summon(beast));
    b.sight={q:-3,r:-3,rows:Array(7).fill(".".repeat(19)),dark:{playerRange:0,lights:[]}};
    const r=createResolver(n=>n===20?10:1,b.rules);
    const target=b.frame.enemies[0],first=b.summons.ids[0];
    const leave=()=>companionReactions(b,target,{q:5,r:0},{id:"player",position:b.position},r,pc);
    leave();
    const reactions=b.spentReactions??[];
    assert.equal(reactions.includes(first),beast==="giant_badger");
    assert.equal(target.currentHp,90-3*reactions.length);
    assert.equal(r.events.filter(e=>e.kind==="attack").length,reactions.length);
    const hp=target.currentHp;
    leave();
    assert.equal(target.currentHp,hp);
  }
});
test("Polar bear Claws are a single opportunity attack, with one reaction per turn cycle",()=>{
  const {b,pc,run}=setup();
  run(summon("polar_bear"));
  const r=createResolver(n=>n===20?10:1,b.rules);
  const target=b.frame.enemies[0];
  const move=()=>companionReactions(b,target,{q:5,r:0},{id:"player",position:b.position},r,pc);
  move();move();
  assert.equal(target.currentHp,83);
  assert.deepEqual(b.spentReactions,[b.summons.ids[0]]);
  assert.equal(r.events.filter(e=>e.kind==="attack").length,1);
  assert.match(r.events.find(e=>e.kind==="reaction").message,/Polar Bear 1/);
  assert.match(r.events.find(e=>e.kind==="attack").message,/Claws/);
});
test("Slow caps bear attacks and Multiattack cannot hit a defeated target",()=>{
  for(const slow of [true,false]){
    const {b,run}=setup();
    run(summon("polar_bear"));
    if(slow)b.frame.party[0].conditions.push({id:"slow",name:"Slow",source:"test",duration:2});
    else b.frame.enemies[0].currentHp=1;
    run("end");
    const attacks=run("advance").filter(e=>e.kind==="attack");
    assert.equal(attacks.length,1);
    assert.match(attacks[0].message,slow?/Claws/:/Bite/);
  }
});
test("A multiclass druid’s Divine Intervention heals a spirit to its combat maximum",()=>{
  const {b,pc,run}=setup();
  pc.classFeatures={classLevels:{cleric:10,druid:7}};
  run(summon("polar_bear"));
  run(order("defend"));
  run("end");
  run("advance");
  run("advance",()=>1);
  assert.equal(b.phase,"player");
  b.frame.party[0].currentHp=1;
  run({kind:"feature",id:"divine:divineIntervention"},()=>1);
  assert.equal(b.frame.party[0].currentHp,42);
  assert.equal(b.resources.features.divineIntervention,7);
});

test("Dispel Magic tests the upcast conjuration level and dismisses only the selected spirit",()=>{
  for(const [slot,face,success] of [[3,10,false],[3,11,true],[5,0,true]]){
    const {pc,b,run}=setup();
    pc.spells.prepared.push("Dispel Magic");
    run(summon("polar_bear",5));
    const [one,two]=b.summons.ids;
    assert.deepEqual(b.dispelTargets.map(t=>[t.id,t.spells]),[[one,["Conjure Animals (level 5)"]],[two,["Conjure Animals (level 5)"]]]);
    run(order("defend"));
    run("end");
    run("advance");run("advance");run("advance",()=>1);
    assert.equal(b.phase,"player");
    b.clawTurns={[one]:2};
    b.help={ally:one,target:"e"};
    b.effects={["inspire:"+one]:6};
    const events=run({kind:"cast",spell:"Dispel Magic",tier:slot,target:one},()=>face||assert.fail("matching slot requires no check"));
    assert.equal(events.filter(e=>e.kind==="roll").length,slot===5?0:1);
    assert.deepEqual(b.summons.ids,success?[two]:[one,two]);
    assert.deepEqual(b.dispelTargets.map(t=>t.id),b.summons.ids);
    assert.equal(b.frame.focus.spellName,"conjure animals");
    assert.equal(b.initiative.combatants[b.initiative.currentIndex].id,"player");
    assert.equal(b.clawTurns[one],success?undefined:2);
    assert.equal(b.help?.ally,success?undefined:one);
    assert.equal(b.effects["inspire:"+one],success?undefined:6);
    assert.equal(pc.spells.slotsUsed[slot],slot===5?2:1);
  }
});
test("Dispelling the final summoned creature ends concentration and retires its initiative",()=>{
  const {pc,b,run}=setup();
  pc.spells.prepared.push("Dispel Magic");
  run(summon("polar_bear"));
  const [target]=b.summons.ids;
  run(order("defend"));
  run("end");run("advance");run("advance",()=>1);
  run({kind:"cast",spell:"Dispel Magic",tier:3,target},()=>assert.fail("no roll"));
  assert.equal(b.frame.focus,undefined);
  assert.equal(b.summons,undefined);
  assert.deepEqual(b.frame.party,[]);
  assert.deepEqual(b.dispelTargets,[]);
  assert.equal(b.initiative.combatants.length,2);
});

test("A slowed beast can Dash around a detour without also making an attack",()=>{
  const {b,map,run}=setup();
  for(const k of Object.keys(map))delete map[k];
  const corridor=["0,0","1,0","1,-1","1,-2","1,-3","2,-3","3,-3","4,-3","4,-2","4,-1","4,0"];
  for(const k of corridor)map[k]=5;
  run({...summon("polar_bear"),center:{q:1,r:0}});
  const spirit=b.frame.party[0];
  spirit.conditions.push({id:"slow",name:"Slow",source:"test",duration:2});
  run("end");
  const events=run("advance");
  assert.ok(events.some(e=>e.message?.includes("Dash")));
  assert.deepEqual(spirit.position,{q:4,r:-1});
  assert.equal(events.some(e=>e.kind==="attack"),false);
  assert.equal(b.frame.enemies[0].currentHp,90);
});

test("Mighty Summoner uses the druid subclass and Hit Dice, with the same maximum after reload",()=>{
  for(const [beast,hp] of [["wolf",15],["dire_wolf",47],["black_bear",25],["polar_bear",52],["brown_bear",42],["giant_badger",17]]){
    const {b,pc,run}=setup();
    pc.subclass="Circle of the Shepherd";
    const events=run(summon(beast));
    assert.ok(events.some(e=>e.message?.includes("Mighty Summoner")));
    Object.assign(b,JSON.parse(JSON.stringify(b)));
    assert.equal(b.summons.mighty,true);
    for(const a of b.frame.party){
      assert.equal(a.currentHp,hp);
      assert.equal(summonProfile(b,a).maxHp,hp);
      assert.equal(b.initiative.combatants.find(t=>t.id===a.id).maxHp,hp);
    }
  }
  assert.throws(()=>command.parse({...summon("wolf"),mighty:true}));
});
test("Mighty Summoner needs six druid levels and bypasses only nonmagical physical defenses",()=>{
  for(const [druid,subclass,resistances,immunities,damage] of [
    [5,"shepherd",["nonmagical"],[],6],
    [6,"moon",["nonmagical"],[],6],
    [6,"shepherd",["nonmagical"],[],13],
    [5,"shepherd",[],["nonmagical"],0],
    [6,"shepherd",[],["nonmagical"],13],
    [6,"shepherd",["slashing"],["piercing"],3]
  ]){
    const {b,pc,run}=setup();
    pc.classFeatures={classLevels:{druid,cleric:17-druid},subclasses:{druid:subclass}};
    Object.assign(b.monsters[0],{resistances,immunities});
    run(summon("polar_bear"));
    Object.assign(b,JSON.parse(JSON.stringify(b)));
    run("end");
    run("advance",n=>n===20?10:1);
    assert.equal(b.frame.enemies[0].currentHp,90-damage);
  }
});
test("A normal wolf's bite is mundane and cannot knock a wraith prone",()=>{
  const {b,run}=setup();
  Object.assign(b.monsters[0],{template:"wraith",name:"Wraith",resistances:["nonmagical"]});
  run(wolves(3));
  run("end");
  const events=run("advance",n=>n===20?10:1);
  assert.equal(b.frame.enemies[0].currentHp,88);
  assert.equal(events.some(e=>e.kind==="save"),false);
  assert.deepEqual(b.frame.enemies[0].conditions,[]);
});

const horse=(q,r=0)=>({id:"horse",name:"Riding Horse",hp:13,maxHp:13,large:true,speed:60,
  position:{q,r},riding:false,movement:0,personal:0});

test("Summon placement and attack destinations exclude the dismounted horse",()=>{
  const {b,run,pc}=setup();
  b.mount=horse(3);
  assert.throws(()=>run(summon("polar_bear")),/unoccupied/);
  assert.deepEqual(pc.spells.slotsUsed,{});
  run({...summon("polar_bear"),center:{q:2,r:0}});
  run("end");
  const events=run("advance");
  assert.notDeepEqual(b.frame.party[0].position,b.mount.position);
  assert.equal(events.filter(e=>e.kind==="attack").length,2);
});

test("Only a conscious, capable mount enables Pack Tactics on a wolf's opportunity attack",()=>{
  for(const paralysis of [0,1]){
    const {pc,b,cast}=setup();
    cast();
    b.mount={...horse(4,-1),paralysis};
    b.frame.party[1].position={q:1,r:0};
    const r=createResolver(()=>1,b.rules);
    companionReactions(b,b.frame.enemies[0],{q:5,r:0},{id:"player",position:b.position},r,pc);
    assert.equal(r.events.some(e=>e.name?.includes("Pack Tactics")),!paralysis);
    assert.deepEqual(b.spentReactions,[b.frame.party[0].id]);
  }
});

test("Frightened spirits can pursue away from the source, or Dodge when only approaching it would work",()=>{
  for(const source of ["near","behind","hidden"]){
    const {pc,b,run}=setup();
    run({...summon("polar_bear"),center:{q:1,r:0}});
    const spirit=b.frame.party[0];
    if(source!=="near"){
      b.frame.enemies.push({...b.frame.enemies[0],id:"fear",position:{q:-2,r:0},
        conditions:source==="hidden"?[{id:"invisibility",name:"Invisible",source:"test",duration:-1}]:[]});
      b.monsters.push({...b.monsters[0],id:"fear"});
    }
    spirit.conditions.push({id:"frightened",name:"Frightened",source:source==="near"?"e":"fear",duration:2});
    run(order("focus","e"));
    run("end");
    const events=run("advance");
    assert.equal(spirit.conditions.some(c=>c.id==="frightened"),true);
    assert.equal(spirit.conditions.some(c=>c.id==="dodge"),source==="near");
    assert.equal(events.filter(e=>e.kind==="attack").length,source==="near"?0:2);
    assert.equal(events.some(e=>e.name?.includes("frightened")),source==="behind");
  }
});

test("a charmed bear cannot react to the charmer, and retains its reaction for other foes",()=>{
  const {b,pc,run}=setup();
  run(summon("polar_bear"));
  const r=createResolver(n=>n===20?10:1,b.rules);
  const target=b.frame.enemies[0],a=b.frame.party[0];
  a.conditions.push({id:"charmed",name:"Charm Gaze",source:"inn-boss:Charm Gaze",duration:-1});
  b.boss={id:target.id};
  const move=()=>companionReactions(b,target,{q:5,r:0},{id:"player",position:b.position},r,pc);
  move();
  assert.equal(target.currentHp,90);
  assert.ok(!b.spentReactions?.length);
  b.boss.id="other";
  move();
  assert.deepEqual(b.spentReactions,[a.id]);
  assert.equal(target.currentHp,83);
});

test("a bear can move after Bite and use Claws on a second foe with the movement left",()=>{
  for(const [far,attacks] of [[10,2],[11,1]]){
    const {b,run}=setup();
    run({...summon("polar_bear"),center:{q:1,r:0}});
    const first=b.frame.enemies[0];
    first.currentHp=1;
    b.frame.enemies.push({...first,id:"second",currentHp:90,position:{q:far,r:0},conditions:[]});
    b.monsters.push({...b.monsters[0],id:"second",name:"Second"});
    run(order("focus","e"));
    run("end");
    Object.assign(b,JSON.parse(JSON.stringify(b)));
    const events=run("advance",n=>n===20?10:1);
    const hits=events.filter(e=>e.kind==="attack");
    assert.equal(hits.length,attacks);
    assert.equal(b.frame.enemies[0].currentHp,0);
    assert.equal(b.frame.enemies[1].currentHp,attacks===2?83:90);
    assert.equal(events.some(e=>/Dash|Dodges/.test(e.message??"")),false);
    assert.equal(b.frame.party[0].position.q,attacks===2?9:3);
    if(attacks===2)assert.match(hits[1].message,/Claws → Second/);
  }
});

test("a bear uses hearing or adjacent scent to strike an unseen foe, without gaining a reaction",()=>{
  for(const variant of ["audible","hidden","silenced","deafened","distant"]){
    const {pc,b,run}=setup();
    run(summon("polar_bear"));
    const spirit=b.frame.party[0],foe=b.frame.enemies[0];
    const status=id=>({id,name:id,source:"foe",duration:-1});
    foe.conditions.push(status("greater_invisibility"));
    if(variant==="deafened")spirit.conditions.push(status(variant));
    if(["hidden","silenced"].includes(variant))foe.conditions.push(status(variant));
    if(variant==="distant")foe.position.q=6;
    const r=createResolver(()=>1,b.rules);
    companionReactions(b,foe,{q:7,r:0},{id:"player",position:b.position},r,pc);
    assert.equal(r.events.length,0);
    assert.ok(!b.spentReactions?.length);
    run("end");
    const events=run("advance",n=>n===20?10:1);
    const scent=variant==="silenced"||variant==="deafened";
    const detected=scent||variant==="audible";
    assert.equal(events.filter(e=>e.kind==="attack").length,detected?2:0,variant);
    assert.equal(events.some(e=>e.name?.includes("unseen target")),detected,variant);
    assert.equal(events.filter(e=>e.message?.includes("Keen Smell")).length,scent?1:0,variant);
    assert.equal(spirit.position.q,3);
  }
});

test("releasing the last slowed spirit also releases the Mage's concentration this command",()=>{
  const {b,cast,run}=setup();
  cast();
  b.frame.enemies[0].conditions.push({id:"mage_slow",name:"Slow",source:"e",duration:9,spellLevel:3});
  b.frame.party[0].conditions.push({id:"slow",name:"Slow",source:"e",duration:-1,spellLevel:3});
  const events=run("dropFocus");
  assert.equal(b.frame.party.length,0);
  assert.deepEqual(b.frame.enemies[0].conditions,[]);
  assert.ok(events.some(e=>e.message?.includes("no remaining targets")));
});

test("only wolves can locate an audible unseen target at 10 ft, without a new roll or revealing the foe",()=>{
  for(const variant of ["dire_wolf","wolf","brown_bear","hidden","deafened","silenced","poisoned","cover","distant"]){
    const {pc,b,run,map}=setup();
    const beast=variant==="brown_bear"||variant==="wolf"?variant:"dire_wolf";
    run(summon(beast));
    const a=b.frame.party[0],t=b.frame.enemies[0],heard=variant==="dire_wolf"||variant==="wolf";
    const status=id=>({id,name:id,source:"test",duration:-1});
    t.conditions.push(status("greater_invisibility"));
    t.position.q=variant==="distant"?6:5;
    if(["hidden","silenced"].includes(variant))t.conditions.push(status(variant));
    if(["deafened","poisoned"].includes(variant))a.conditions.push(status(variant));
    if(variant==="cover")b.sight={q:0,r:0,rows:["....#......"]};
    run("end");
    const saved=JSON.parse(JSON.stringify({b,pc}));
    const die=()=>1;
    const events=run("advance",die);
    assert.deepEqual(advanceBattle(saved.b,map,saved.pc,{kind:"advance"},die).events,events);
    assert.equal(events.some(e=>e.message?.includes("Keen Hearing · passive Perception 18")),heard,variant);
    assert.equal(events.filter(e=>e.kind==="attack").length,heard?1:0,variant);
    assert.equal(events.filter(e=>e.sides===20).length,heard?1:0,variant);
    assert.equal(events.some(e=>e.name?.includes("unseen target")),heard,variant);
    assert.equal(t.conditions[0].id,"greater_invisibility");
    assert.equal(a.position.q,heard?4:3,variant);
  }
});

test("Keen Smell locates a silenced adjacent foe without conferring sight, but poison cancels the passive bonus",()=>{
  for(const beast of ["wolf","dire_wolf","giant_badger","black_bear","brown_bear","polar_bear"]){
    for(const poisoned of [true,false]){
      const {b,run}=setup();
      run(summon(beast));
      const a=b.frame.party[0],t=b.frame.enemies[0];
      const status=id=>({id,name:id,source:"test",duration:-1});
      t.conditions.push(status("invisible"),status("silenced"));
      if(poisoned)a.conditions.push(status("poisoned"));
      run("end");
      const events=run("advance",()=>1);
      const expected=beast==="giant_badger"?16:18;
      assert.equal(events.some(e=>e.message?.includes("Keen Smell · passive Perception "+expected)),!poisoned,beast);
      assert.equal(events.some(e=>e.name?.includes("unseen target")),!poisoned,beast);
      assert.equal(a.conditions.some(c=>c.id==="dodge"),poisoned,beast);
    }
  }
});

test("a visible fear source cancels Keen Smell but an invisible one does not",()=>{
  for(const visible of [true,false]){
    const {b,run}=setup();
    addEnemy(b,1);
    run(summon("polar_bear"));
    run(order("focus","e"));
    const [foe,source]=b.frame.enemies;
    const status=id=>({id,name:id,source:source.id,duration:-1});
    foe.conditions.push(status("invisible"),status("silenced"));
    if(!visible)source.conditions.push(status("invisible"));
    b.frame.party[0].conditions.push(status("frightened"));
    run("end");
    const events=run("advance",()=>1);
    assert.equal(events.some(e=>e.message?.includes("Keen Smell")),!visible);
    assert.equal(events.some(e=>e.kind==="attack"),!visible);
  }
});

test("A wounded pack travels with one initiative roll, keeps its numbers and never replaces a fallen wolf",()=>{
  const {pc,b,map,cast}=setup();
  pc.subclass="Circle of the Shepherd";
  cast(5);
  b.frame.party[0].currentHp=0;
  b.frame.party[1].currentHp=2;
  b.frame.party[1].temporaryHp=7;
  b.summons.order="focus";b.summons.target="e";
  b.summons.orders={[b.summons.ids[1]]:{order:"defend"}};
  const ids=b.summons.ids.slice(1),travel={now:1000};
  const end=advanceBattle(b,map,pc,{kind:"leave"},()=>10,travel);
  assert.ok(end.events.some(e=>e.message?.includes("3 spirits travel")));
  assert.equal(b.summons,undefined);
  assert.equal(travel.pack.members.length,3);
  assert.equal(travel.pack.order,"auto");
  assert.ok(!JSON.stringify(travel.pack).includes('"target"'));
  const restore=()=>{
    const next=setup(),r=createResolver(()=>20);
    enterSummons(next.b,next.map,JSON.parse(JSON.stringify(travel.pack)),13000,r);
    const pack=next.b.summons;
    assert.deepEqual(pack.ids,ids);
    assert.equal(pack.rounds,598);
    assert.equal(pack.mighty,true);
    assert.equal(pack.orders[ids[0]].order,"defend");
    assert.equal(pack.order,"auto");
    assert.equal(r.events.filter(e=>e.kind==="roll").length,1);
    assert.equal(next.b.frame.focus.spellLevel,5);
    assert.equal(next.b.frame.party[0].currentHp,2);
    assert.equal(next.b.frame.party[0].temporaryHp,7);
    assert.equal(next.b.initiative.combatants[0].currentHp,2);
    assert.equal(next.b.initiative.combatants[0].name,"Dire Wolf 2");
    assert.equal(next.b.initiative.combatants[0].maxHp,summonForm("dire_wolf",true).hitPoints);
    assert.equal(next.b.initiative.currentIndex,0);
    assert.equal(next.b.initiative.isPlayerTurn,false);
    assert.equal(next.b.phase,"opening");
    assert.deepEqual(next.pc.spells.slotsUsed,{});
    assert.ok(!next.b.frame.action);
    frame.parse({...next.b.frame,raging:false});
    // Entering twice cannot duplicate the group or consume another roll.
    enterSummons(next.b,next.map,travel.pack,13000,r);
    assert.equal(r.events.filter(e=>e.kind==="roll").length,1);
    assert.equal(next.b.frame.party.length,3);
    return next.b;
  };
  assert.deepEqual(restore(),restore());
  assert.deepEqual(pc.spells.slotsUsed,{5:1});
});

test("Returning spirits walk in on open connected hexes and roll nothing if the group cannot fit",()=>{
  const {b,cast}=setup();
  cast();
  const saved=leaveSummons(b,0);
  const next=setup(),r=createResolver(()=>1);
  next.b.frame.party.push({id:"companion-a",position:{q:1,r:0}});
  next.b.frame.enemies[0].position={q:-1,r:0};
  const terrain={"0,0":5,"-1,0":5,"-2,0":5,"1,0":5,"2,0":5,"0,5":5};
  const before=structuredClone(next.b);
  assert.throws(()=>enterSummons(next.b,terrain,saved,0,r),/room for the pack/);
  assert.deepEqual(next.b,before);
  assert.equal(r.events.length,0);
  terrain["3,0"]=5;
  enterSummons(next.b,terrain,saved,0,r);
  assert.deepEqual(next.b.frame.party.slice(1).map(a=>a.position),[{q:2,r:0},{q:3,r:0}]);
  assert.equal(next.b.phase,"player");
  assert.equal(next.b.initiative.isPlayerTurn,true);
  assert.equal(next.b.initiative.combatants[0].id,"player");
});

test("Travel ages timed conditions, preserves ghoul saves and clears local bindings before a new ambush",()=>{
  const {b,cast}=setup();
  cast();
  const [a,d]=b.frame.party;
  const c=(id,duration=-1)=>({id,name:id,duration,source:"old-encounter"});
  a.conditions=[c("prone"),c("poisoned",4),c("blinded",2),c("slow",10),c("dodge"),c("grappled"),c("surprised"),
    {...c("paralyzed"),source:"Ghoul claws"}];
  b.clawTurns={[a.id]:6};
  const saved=leaveSummons(b,0);
  assert.ok(!JSON.stringify(saved).includes("old-encounter"));
  const n=setup();
  enterSummons(n.b,n.map,saved,12000,createResolver(()=>1),[summonForm("dire_wolf").passivePerception]);
  const [first,second]=n.b.frame.party;
  assert.deepEqual(first.conditions.map(x=>x.id),["prone","poisoned","paralyzed","surprised"]);
  assert.equal(first.conditions[1].duration,2);
  assert.equal(n.b.clawTurns[a.id],4);
  assert.equal(second.id,d.id);
  assert.deepEqual(second.conditions,[]);
  const late=setup();
  enterSummons(late.b,late.map,saved,36000,createResolver(()=>1));
  assert.equal(late.b.clawTurns,undefined);
  assert.deepEqual(late.b.frame.party[0].conditions.map(x=>x.id),["prone"]);
});

test("Pack transfer rejects expired, corrupted, over-budget, competing and preview saves",()=>{
  const {b,cast}=setup();
  cast();
  const saved=leaveSummons(b,0);
  assert.equal(saved.until,3600000);
  for(const patch of [{beast:"dragon"},{tier:2},{tier:10},{tier:4.5},{members:[]},{until:7200001},
      {members:[saved.members[0],saved.members[0]]},{members:[{...saved.members[0],id:"summon-0-2"}]},
      {members:[{...saved.members[0],currentHp:99}]},{members:[{...saved.members[0],currentHp:0}]},
      {members:[{...saved.members[0],conditions:null}]}]){
    const n=setup();
    enterSummons(n.b,n.map,{...saved,...patch},0,createResolver(()=>assert.fail("unexpected roll")));
    assert.equal(n.b.summons,undefined);
  }
  for(const mutate of [n=>n.rules.edition="2024",n=>n.frame.hp=0,n=>n.frame.raging=true,
    n=>n.frame.conditions.push({id:"stunned",duration:1}),n=>n.frame.focus={spellName:"blur",spellLevel:2}]){
    const n=setup();
    mutate(n.b);
    enterSummons(n.b,n.map,saved,0,createResolver(()=>assert.fail("unexpected roll")));
    assert.equal(n.b.summons,undefined);
    const old=structuredClone(b);
    mutate(old);
    assert.equal(leaveSummons(old,0),undefined);
  }
  const n=setup();
  enterSummons(n.b,n.map,saved,saved.until,createResolver(()=>assert.fail("unexpected roll")));
  assert.equal(n.b.summons,undefined);
  enterSummons(n.b,n.map,saved,saved.until-1,createResolver(()=>1));
  assert.equal(n.b.summons.rounds,1);
  n.run("dropFocus");
  assert.equal(leaveSummons(n.b,0),undefined);
});

test("Repeated withdrawals cannot extend the final fraction of a summon round",()=>{
  const {b,cast}=setup();
  cast();
  let saved=leaveSummons(b,0);
  const expiry=saved.until;
  for(let now=expiry-10000;now<expiry;now+=999){
    const n=setup();
    enterSummons(n.b,n.map,saved,now,createResolver(()=>1));
    assert.equal(n.b.summons.rounds,Math.ceil((expiry-now)/6000));
    saved=leaveSummons(n.b,now);
    assert.equal(saved.until,expiry);
  }
  const n=setup();
  enterSummons(n.b,n.map,saved,expiry,createResolver(()=>assert.fail("expired")));
  assert.equal(n.b.summons,undefined);
});

function packAmbush(beast,distances,rolls,{actor=[],foe=[],wall=false,dark=false}={}){
  const {b}=setup(),r=createResolver(()=>10);
  const conditions=ids=>ids.map(id=>({id,name:id,duration:3,source:"test"}));
  const saved={beast,tier:3,savedAt:1000,until:61000,order:"auto",
    members:[{id:"summon-3-0",currentHp:5,temporaryHp:0,conditions:conditions(actor)}]};
  const first=b.frame.enemies[0];
  b.frame.enemies=distances.map((d,i)=>({...first,id:"e"+i,position:{q:1+d,r:0},conditions:conditions(foe)}));
  b.sight={q:0,r:0,rows:[wall?"..#.......":".........."],...(dark?{dark:{playerRange:120,lights:[]}}:{})};
  enterSummons(b,{"0,0":5,"1,0":5},saved,1000,r,rolls);
  assert.equal(r.events.filter(e=>e.kind==="roll").length,1);
  assert.equal(b.frame.conditions.length,0);
  assert.deepEqual(b.frame.enemies[0].conditions,conditions(foe));
  return {surprised:b.frame.party[0].conditions.some(c=>c.id==="surprised"),
    report:r.events.find(e=>e.message?.includes("noticed the ambush"))?.message};
}

test("Returning animals compare each ambusher separately and never gain party-wide sight",()=>{
  // Farther creature is less stealthy. It cannot trigger the nearby one's advantage.
  const missed=packAmbush("brown_bear",[1,4],[19,14]);
  assert.equal(missed.surprised,true);
  assert.equal(missed.report,undefined);
  const noticed=packAmbush("brown_bear",[1,4],[18,14],{actor:["deafened","blinded"],foe:["silenced","invisibility"]});
  assert.equal(noticed.surprised,false);
  assert.match(noticed.report,/Keen Smell · passive Perception 18/);
  assert.equal(packAmbush("giant_badger",[1],[16]).surprised,false);
  assert.equal(packAmbush("giant_badger",[1],[17]).surprised,true);
  assert.equal(packAmbush("black_bear",[1],[13],{actor:["poisoned"]}).surprised,false);
  assert.equal(packAmbush("black_bear",[1],[14],{actor:["poisoned"]}).surprised,true);
});

test("Returning wolves can hear an ambush at 10 feet, with no bonus to sight-only checks",()=>{
  assert.match(packAmbush("dire_wolf",[2],[18]).report,/Keen Hearing · passive Perception 18/);
  for(const effect of [{actor:["deafened"]},{actor:["silenced"]},{foe:["silenced"]},{wall:true}])
    assert.equal(packAmbush("wolf",[2],[14],effect).surprised,true);
  assert.equal(packAmbush("polar_bear",[2],[14]).surprised,true);
  assert.equal(packAmbush("wolf",[3],[14]).surprised,true);
  assert.equal(packAmbush("wolf",[3],[1],{dark:true}).surprised,true);
  assert.equal(packAmbush("wolf",[2],[1],{dark:true}).surprised,false);
  assert.equal(packAmbush("polar_bear",[2],[1],{dark:true}).surprised,false);
  assert.equal(packAmbush("wolf",[2],[1],{actor:["deafened","blinded"]}).surprised,true);
  // A deafened badger uses its own darkvision, with disadvantage in darkness.
  assert.equal(packAmbush("giant_badger",[3],[6],{actor:["deafened"],dark:true}).surprised,false);
  assert.equal(packAmbush("giant_badger",[3],[7],{actor:["deafened"],dark:true}).surprised,true);
});

test("The server forwards the original ambush rolls in enemy order without rerolling for the pack",()=>{
  const faces=[13,8],r=createResolver(()=>faces.shift());
  const checks=rollAmbush([{monsterId:"goblin"},{monsterId:"goblin"}],r);
  assert.equal(r.events.filter(e=>e.kind==="roll").length,2);
  assert.deepEqual(checks,[19,14]);
  assert.equal(packAmbush("brown_bear",[1,4],checks).surprised,true);
  assert.equal(packAmbush("brown_bear",[4,1],checks).surprised,false);
});

function hunt(beast,steps=4){
  const game=setup();
  const {b,run}=game;
  run(summon(beast));
  const a=b.frame.party[0],t=b.frame.enemies[0];
  a.position={q:3,r:0};
  t.position={q:4+steps,r:0};
  b.frame.party.slice(1).forEach((ally,i)=>ally.position={q:2,r:i-3});
  run("end");
  return {...game,a,t};
}
for(const [beast,base,hp,mighty,dc,weapon,loss,speed] of [
  ["tiger",2,37,47,13,"Bite",8,40],
  ["saber_toothed_tiger",1,52,66,14,"Claw",13,40],
  ["lion",2,26,34,13,"Bite",8,50],
  ["panther",8,13,19,12,"Bite",6,50]
]){
  test(beast+" uses its 2014 stat block, pack size, senses, Mighty Summoner and travel ledger",()=>{
    const {b,run,pc}=setup();
    const m=summonForm(beast);
    assert.equal(m.darkvision,beast==="tiger"?60:undefined);
    assert.equal(m.hitPoints,hp);
    assert.equal(m.pounce.dc,dc);
    assert.equal(m.armorClass,12);
    assert.equal(m.speed.walk,speed);
    pc.subclass="Circle of the Shepherd";
    run(summon(beast,9));
    assert.equal(b.frame.party.length,4*base);
    const [a]=b.frame.party;
    assert.deepEqual(summonProfile(b,a).abilities,beast==="lion"?["Pack Tactics","Pounce","Keen Smell"]:["Pounce","Keen Smell"]);
    assert.equal(a.currentHp,mighty);
    a.currentHp--;
    const saved=JSON.parse(JSON.stringify(leaveSummons(b,1000)));
    const next=setup();
    enterSummons(next.b,next.map,saved,1010,createResolver(()=>10));
    assert.equal(next.b.summons.beast,beast);
    assert.equal(next.b.frame.party[0].currentHp,mighty-1);
    assert.equal(next.b.initiative.combatants.find(c=>c.id===a.id).maxHp,mighty);
    assert.equal(next.b.frame.party.length,4*base);
  });
  test(beast+" Pounce requires a straight 20 ft approach and a hit, grants a bonus Bite against a prone victim and replays",()=>{
    const {b,map,pc,run,t}=hunt(beast);
    const loaded=JSON.parse(JSON.stringify(b));
    const dice=()=>{
      const faces=[10,1,10,10];
      return n=>n===20?faces.shift():1;
    };
    const events=run("advance",dice());
    assert.deepEqual(advanceBattle(loaded,map,pc,{kind:"advance"},dice()).events,events);
    assert.deepEqual(JSON.parse(JSON.stringify(loaded)),JSON.parse(JSON.stringify(b)));
    assert.equal(t.currentHp,90-loss);
    assert.ok(t.conditions.some(c=>c.id==="prone"));
    const attacks=events.filter(e=>e.kind==="attack");
    assert.equal(attacks.length,2);
    assert.match(attacks[0].message,/Claw → Ogre/);
    assert.match(attacks[1].message,/Bite → Ogre/);
    assert.ok(events.some(e=>e.message?.includes("bonus action Bite")));
    assert.ok(events.some(e=>e.kind==="save"&&e.message.includes("DC "+dc)));
    assert.ok(events.some(e=>e.kind==="roll"&&e.name.includes("Bite")&&e.faces.length===2));
  });
  test(beast+" allows no free attack after a miss, successful save, Slow, short or bent approach, Dash or lethal claw",()=>{
    for(const mode of ["miss","save","slow","short","bent","dash","kill","adjacent"]){
      const {a,t,map,run}=hunt(beast,mode==="short"?3:mode==="adjacent"?0:mode==="dash"?speed/5+1:4);
      if(mode==="short")map["4,0"]=10;
      if(mode==="bent")delete map["5,0"];
      if(mode==="slow")a.conditions.push({id:"slow",name:"Slow",source:"e",duration:2});
      if(mode==="kill")t.currentHp=1;
      const faces=[mode==="miss"?1:10,mode==="save"?20:1];
      const events=run("advance",n=>n===20?faces.shift()??10:1);
      const attacks=events.filter(e=>e.kind==="attack");
      assert.equal(attacks.length,mode==="dash"?0:1,mode);
      if(["short","bent","adjacent"].includes(mode))assert.match(attacks[0].message,new RegExp(weapon+" →"),mode);
      assert.equal(t.conditions.some(c=>c.id==="prone"),mode==="slow",mode);
      assert.equal(events.some(e=>e.kind==="save"&&e.message.includes("Pounce")),mode==="slow"||mode==="save",mode);
    }
  });
  test(beast+" makes just one melee attack on a reaction, even against a prone creature",()=>{
    const {b,pc,a,t}=hunt(beast,0);
    t.conditions.push({id:"prone",name:"Prone",source:"player",duration:-1});
    const r=createResolver(n=>Math.min(10,n));
    companionReactions(b,t,{q:5,r:0},{id:"player",position:b.position},r,pc);
    assert.deepEqual(b.spentReactions,[a.id]);
    const attacks=r.events.filter(e=>e.kind==="attack");
    assert.equal(attacks.length,1);
    assert.match(attacks[0].message,new RegExp(weapon+" →"));
  });
}

import {monsterAttack} from "../server/actorTurns.ts";
test("A spirit keeps its own Death Ward clock across withdrawals, then consumes it on one lethal hit",()=>{
  const {pc,b,map,cast}=setup();
  cast();
  b.summons.elapsedMs=2500;
  const [a,d]=b.frame.party;
  const ward={id:"death_ward",name:"Death Ward",source:pc.id,duration:2,elapsedMs:777,spellLevel:5};
  d.conditions.push(ward);
  const travel={now:4000};
  advanceBattle(b,map,pc,{kind:"leave"},()=>10,travel);
  const resume=(saved,now,caster=pc.id)=>{
    const n=setup();
    enterSummons(n.b,n.map,JSON.parse(JSON.stringify(saved)),now,createResolver(()=>1),undefined,caster);
    return n.b;
  };
  const first=resume(travel.pack,8300);
  assert.deepEqual(first.frame.party[1].conditions,[{...ward,elapsedMs:5077}]);
  const saved=leaveSummons(first,8300,pc.id);
  const expiry=4000+12000-777;
  const next=resume(saved,expiry-1);
  const [other,protectedWolf]=next.frame.party;
  assert.deepEqual([other.id,other.conditions],[a.id,[]]);
  assert.equal(protectedWolf.id,d.id);
  assert.deepEqual(protectedWolf.conditions,[{...ward,duration:1,elapsedMs:5999}]);
  assert.deepEqual(resume(saved,expiry).frame.party[1].conditions,[]);
  assert.deepEqual(resume(saved,8300,"other").frame.party[1].conditions,[]);
  const r=createResolver(()=>2);
  monsterAttack(next,pc,next.frame.enemies[0],protectedWolf,{name:"Club",toHit:20,range:{type:"melee",normal:5},
    damage:"200",damageType:"bludgeoning"},r);
  assert.equal(protectedWolf.currentHp,1);
  assert.equal(r.events.filter(e=>e.message?.includes("Death Ward")).length,1);
  const after=resume(leaveSummons(next,expiry-1,pc.id),expiry-1);
  assert.deepEqual(after.frame.party[1].conditions,[]);
  assert.equal(after.frame.party[1].currentHp,1);
});
test("Invalid or duplicate Death Wards cannot ride with a pack",()=>{
  const {pc,b,cast}=setup();
  cast();
  const ward={id:"death_ward",name:"Death Ward",source:pc.id,duration:4800,spellLevel:4};
  for(const conditions of [[ward,ward],[{...ward,source:"e"}],[{...ward,spellLevel:3}],[{...ward,duration:-1}],
      [{...ward,duration:9601}],[{...ward,duration:0}]]){
    b.frame.party[0].conditions=conditions;
    assert.deepEqual(leaveSummons(b,0,pc.id).members[0].conditions,[]);
    const saved=leaveSummons(b,0,pc.id);
    saved.members[0].conditions=conditions;
    const n=setup();
    enterSummons(n.b,n.map,saved,0,createResolver(()=>1),undefined,pc.id);
    assert.deepEqual(n.b.frame.party[0].conditions,[]);
  }
});

test("Fire Form stops a fallen bear's Multiattack and uses summon cleanup, not death saves",()=>{
  const {b,run}=setup();
  b.monsters[0].template="fire_elemental";
  run(summon("polar_bear"));
  const bear=b.frame.party[0];
  bear.currentHp=1;
  run("end");
  const events=run("advance");
  assert.equal(events.filter(e=>e.kind==="attack").length,1);
  assert.equal(bear.currentHp,0);
  assert.ok(!b.frame.party.some(a=>a.id===bear.id));
  assert.ok(!b.deathSaves?.[bear.id]);
});

test("a summoned bear takes Fire Form once on an opportunity attack, even on a killing blow",()=>{
  const {b,run,pc}=setup();
  run(summon("polar_bear"));
  b.monsters[0].template="fire_elemental";
  const foe=b.frame.enemies[0],bear=b.frame.party[0];
  foe.currentHp=1;
  const r=createResolver(n=>Math.min(n,10),b.rules);
  companionReactions(b,foe,{q:5,r:0},{id:"player",position:b.position},r,pc);
  assert.equal(foe.currentHp,0);
  assert.equal(bear.currentHp,32);
});

test("Fire Form resolves the hero's concentration before a spirit can react to the same departure",()=>{
  for(const saved of [false,true]){
    const {b,run}=setup();
    run(summon("polar_bear"));
    const bear=b.frame.party[0];
    bear.position={q:1,r:-1};
    b.monsters[0].template="fire_elemental";
    b.frame.enemies[0].position={q:1,r:0};
    b.initiative.currentIndex=b.initiative.combatants.findIndex(t=>t.id==="e");
    b.phase="reaction";
    b.opportunity={mover:"e",name:"Fire Elemental",path:[{q:2,r:0}],target:"player",weapon:"Unarmed strike"};
    Object.assign(b,JSON.parse(JSON.stringify(b)));
    let rolls=0;
    const events=run({kind:"opportunity",choice:"strike"},n=>n!==20?1:++rolls===1||saved?20:1);
    assert.equal(b.frame.hp,89);
    assert.equal(!!b.frame.focus,saved);
    assert.equal(!!b.summons,saved);
    assert.equal(events.filter(e=>e.kind==="reaction"&&/Polar Bear/.test(e.message)).length,Number(saved));
    assert.equal(b.initiative.combatants[b.initiative.currentIndex].id,"player");
  }
});

import {MONSTER_REGISTRY} from "../shared/innMonsters.ts";
test("Life Drain follows one spirit through re-entry and reduced healing, then clears only when that spirit vanishes",()=>{
  const {b,pc,map,run}=setup();
  pc.subclass="Circle of the Shepherd";
  run(summon("polar_bear",5));
  const [one,two]=b.summons.ids;
  b.monsters[0].template="wight";
  b.drain={player:2};
  const faces=[12,1],r=createResolver(n=>n===20?faces.shift():6);
  monsterAttack(b,pc,b.frame.enemies[0],b.frame.party[0],MONSTER_REGISTRY.wight.attacks.find(w=>w.name==="Life Drain"),r);
  assert.equal(b.frame.party[0].currentHp,44);
  assert.equal(b.drain[one],8);
  assert.equal(b.initiative.combatants.find(a=>a.id===one).maxHp,44);
  b.frame.party[0].currentHp=12;
  assert.equal(summonProfile(b,b.frame.party[0]).maxHp,44);
  assert.equal(summonProfile(b,b.frame.party[1]).maxHp,52);
  const travel={now:10};
  advanceBattle(b,map,pc,{kind:"leave"},()=>10,travel);
  assert.equal(travel.pack.members[0].drain,8);
  assert.deepEqual(b.drain,{player:2});
  const next=setup();
  next.pc.classFeatures={classLevels:{cleric:10,druid:7}};
  enterSummons(next.b,next.map,JSON.parse(JSON.stringify(travel.pack)),100,createResolver(()=>10));
  assert.deepEqual(next.b.drain,{[one]:8});
  assert.equal(next.b.initiative.combatants.find(a=>a.id===one).maxHp,44);
  assert.equal(next.b.initiative.combatants.find(a=>a.id===two).maxHp,52);
  next.run({kind:"feature",id:"divine:divineIntervention"},()=>1);
  assert.equal(next.b.frame.party[0].currentHp,44);
  assert.equal(leaveSummons(next.b,150).members[0].drain,8);
  cleanupSummons(next.b,[],false,false,one);
  assert.equal(next.b.drain,undefined);
  assert.deepEqual(next.b.summons.ids,[two]);
});
test("travel rejects invalid Life Drain and HP beyond the spirit's reduced maximum without rolling",()=>{
  const {b,cast}=setup();
  cast();
  const saved=leaveSummons(b,0);
  for(const drain of [-1,1,1.5,37,"2"]){
    const next=setup();
    saved.members[0].drain=drain;
    enterSummons(next.b,next.map,saved,1,createResolver(()=>assert.fail()));
    assert.ok(!next.b.summons&&!next.b.drain);
  }
});

test("a summoned animal's poison protection and Death Ward have independent clocks across maps",()=>{
  const {pc,b,cast}=setup();
  cast();
  b.summons.elapsedMs=2300;
  const protection={id:"protection_from_poison",name:"Protection from Poison",source:pc.id,duration:3,elapsedMs:100,spellLevel:2};
  const ward={id:"death_ward",name:"Death Ward",source:pc.id,duration:6,elapsedMs:100,spellLevel:5};
  b.frame.party[0].conditions.push(protection,ward);
  const saved=leaveSummons(b,4000,pc.id);
  function loadAt(now){
    const n=setup();
    enterSummons(n.b,n.map,structuredClone(saved),now,createResolver(()=>1),undefined,pc.id);
    assert.equal(n.b.frame.party[1].conditions.length,0);
    return n.b.frame.party[0].conditions;
  }
  assert.deepEqual(loadAt(8000),[{...protection,elapsedMs:4100},{...ward,elapsedMs:4100}]);
  const {elapsedMs,...wholeWard}=ward;
  assert.deepEqual(loadAt(21900),[{...wholeWard,duration:3}]);
  for(const invalid of [[protection,protection],[{...protection,spellLevel:1}],[{...protection,source:"enemy"}],[{...protection,duration:1201}]]){
    b.frame.party[0].conditions=invalid;
    assert.deepEqual(leaveSummons(b,4000,pc.id).members[0].conditions,[]);
  }
});

const protectSpirit=id=>({kind:"feature",id:"protect:"+id});
function shieldSummoner(){
  const state=setup(),{b,pc,cast}=state;
  pc.inventory.push({id:"shield",name:"Wooden Shield",type:"shield",equipped:true,slot:"offHand"});
  pc.classFeatures={classLevels:{druid:16,fighter:1},fightingStyle:"Protection"};
  cast(3,1);
  b.frame.party[1].position={q:0,r:1};
  return state;
}
test("a multiclass shield user protects one specified spirit against a distant attack after reload",()=>{
  const {b,pc,run}=shieldSummoner();
  const [one,two]=b.summons.ids;
  assert.ok(b.features.some(o=>o.id==="protect:"+one&&!o.reason));
  run(protectSpirit(one));
  const loaded=JSON.parse(JSON.stringify(b));
  function strike(state){
    const r=createResolver(()=>1,state.rules);
    const attack=id=>monsterAttack(state,pc,state.frame.enemies[0],state.frame.party.find(a=>a.id===id),
      MONSTER_REGISTRY.ogre.attacks.find(w=>w.name==="Javelin"),r);
    attack(two);
    assert.ok(!state.reacted);
    attack(one);
    assert.equal(state.reacted,true);
    attack(one);
    assert.deepEqual(r.events.filter(e=>e.sides===20).map(e=>e.faces.length),[1,2,1]);
    assert.equal(r.events.filter(e=>e.kind==="reaction"&&e.message.includes("Protection")).length,1);
    assert.equal(state.frame.focus.spellName,"conjure animals");
    assert.ok(!state.spentReactions?.includes(one));
    return r.events;
  }
  assert.deepEqual(strike(loaded),strike(b));
});
test("a named spirit's Protection policy expires when concentration ends and never jumps to a later pack",()=>{
  const {b,run,cast}=shieldSummoner();
  const first=b.summons.ids[0];
  run(protectSpirit(first));
  assert.equal(b.protect,first);
  run("dropFocus");
  assert.equal(b.protect,undefined);
  assert.throws(()=>run(protectSpirit(first)));
  run("end");
  run("advance",()=>1);
  cast(3,1);
  assert.ok(!b.summons.ids.includes(first));
  assert.equal(b.protect,undefined);
});

test("a conjured wolf attacks a Fire Elemental sharing its hex without stepping away first",()=>{
  const {b,pc,map,cast}=setup();
  cast();
  const wolf=b.frame.party[0],elemental=b.frame.enemies[0];
  elemental.position={...wolf.position};
  Object.assign(b.monsters[0],{template:"fire_elemental",name:"Fire Elemental"});
  const r=createResolver(n=>n===20?19:1,b.rules);
  summonTurn(b,map,pc,wolf,r,()=>assert.fail("A shared hex is within melee reach"));
  assert.ok(r.events.some(event=>event.kind==="attack"&&event.message.includes("Bite")));
  assert.ok(r.events.some(event=>event.kind==="roll"&&event.name.includes("Fire Form")));
  assert.deepEqual(wolf.position,elemental.position);
});

test("Lions combine Pack Tactics and Pounce without applying wolf knockdown to a normal bite",()=>{
  for(const beast of ["lion","panther"])for(const steps of [0,4])for(const stunned of [false,true]){
    const {b,t,run}=hunt(beast,steps);
    const ally=b.frame.party[1];
    ally.position={q:t.position.q,r:1};
    if(stunned)ally.conditions.push({id:"stunned",name:"Stunned",source:"foe",duration:1});
    const advantage=beast==="lion"&&!stunned;
    const faces=advantage?[1,10,1,10,10]:[10,1,10,10];
    const events=run("advance",n=>n===20?faces.shift():1);
    assert.equal(events.some(e=>e.name?.includes("Pack Tactics")),advantage);
    assert.equal(events.filter(e=>e.kind==="attack").length,steps?2:1);
    assert.equal(t.conditions.some(c=>c.id==="prone"),!!steps);
    assert.equal(events.filter(e=>e.kind==="save").length,steps?1:0);
  }
});
