// node --import tsx tests/innTurnRules.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
import {INN_BOSSES} from "../shared/innBosses.ts";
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
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {claws} from "../server/ghoul.ts";
import {monsterReaction,playerCanReact} from "../server/opportunity.ts";
const ability=name=>({kind:"ability",name});
const barb={...hero,class:"barbarian"};
test("surprise prevents a 2014 first action, reaction and legendary/lair use, then clears",()=>{
  const b=fixture("ironclad-warlord"),enemy=b.frame.enemies[0];
  enemy.conditions.push({...status("surprised"),duration:1});
  const target={id:"player",position:b.position,conditions:[],currentHp:20};
  assert.ok(!monsterReaction(b,enemy,target,{q:-1,r:0}));
  const start=act(b,"end");
  assert.ok(!start.some(e=>/Legendary|Lair/.test(e.message)));
  const skipped=act(b,"advance");
  assert.ok(skipped.some(e=>e.message?.includes("surprised")));
  assert.ok(!skipped.some(e=>e.kind==="attack"));
  assert.ok(monsterReaction(b,enemy,target,{q:-1,r:0}));
  const next=act(b,"end");
  assert.ok(next.some(e=>e.message?.startsWith("Legendary")));
  assert.ok(next.some(e=>e.message?.startsWith("Lair")));
});
test("2024 surprise does not remove actions or reactions",()=>{
  const b=fixture();b.rules.edition="2024";
  b.frame.conditions.push(status("surprised"));
  b.frame.enemies[0].conditions.push(status("surprised"));
  assert.ok(playerCanReact(b));
  act(b,"end");
  assert.ok(act(b,"advance").some(e=>e.kind==="attack"));
});
test("2014 surprise survives other turns and the shared round clock",()=>{
  const b=fixture();b.phase="opening";b.initiative.currentIndex=1;
  b.frame.conditions.push({...status("surprised"),duration:1},status("prone"));
  act(b,"advance");
  assert.equal(playerCanReact(b),false);
  assert.equal(b.movement,0);
  assert.ok(b.frame.conditions.some(s=>s.id==="prone"));
  act(b,"end");
  assert.equal(playerCanReact(b),true);
});
test("2014 Rage requires activity before ending even the activation turn, except Persistent Rage",()=>{
  for(const [level,attack,expected] of [[8,false,false],[8,true,true],[15,false,true]]){
    const b=fixture(),pc={...barb,level};
    act(b,ability("Rage"),1,pc);
    if(attack)act(b,{kind:"strike",target:"e"},1,pc);
    act(b,"end",1,pc);
    assert.equal(b.frame.raging,expected);
  }
});
test("damage between turns sustains legacy Rage once, even when absorbed by temporary HP",()=>{
  const b=fixture();b.frame.temp=20;
  act(b,ability("Rage"),1,barb);
  act(b,{kind:"strike",target:"e"},1,barb);
  act(b,"end",1,barb);act(b,"advance",18,barb);
  assert.ok(b.frame.temp<20);assert.equal(b.frame.hp,150);
  act(b,"end",1,barb);assert.ok(b.frame.raging);
  act(b,"advance",1,barb);act(b,"end",1,barb);
  assert.equal(b.frame.raging,false);
});
test("2024 Rage lasts through the following turn, then needs an attack, save or bonus extension",()=>{
  for(const choice of ["none","attack","bonus"]){
    const b=fixture();b.rules.edition="2024";
    act(b,ability("Rage"),1,barb);act(b,"end",1,barb);act(b,"advance",16,barb);
    assert.ok(b.frame.raging);
    if(choice==="attack")act(b,{kind:"strike",target:"e"},1,barb);
    if(choice==="bonus")act(b,ability("Extend Rage"),1,barb);
    act(b,"end",1,barb);
    assert.equal(b.frame.raging,choice!=="none");
  }
});
test("incapacitation breaks concentration and Dodge with no additional damage",()=>{
  const b=fixture();
  b.frame.dodge=true;
  b.frame.focus={spellName:"bless",spellLevel:1,roundsCast:0};
  b.frame.conditions=[status("stunned"),status("bless")];
  act(b,"end");
  assert.equal(b.frame.dodge,false);
  assert.equal(b.frame.focus,undefined);
  assert.ok(!b.frame.conditions.some(c=>c.id==="bless"));
});
test("ghoul immunity includes the Inn's elven ranger, and Persistent Rage survives paralysis",()=>{
  const b=fixture();
  claws(b,hero,"companion-lirael-whisper",createResolver(()=>assert.fail("immune target rolled")));
  b.rules.edition="2024";
  for(const level of [8,15]){
    b.frame.raging=true;
    claws(b,{...barb,level},"player",createResolver(()=>1));
    assert.equal(b.frame.raging,level===15);
  }
});
test("zero speed ends Dodge before the next incoming hit",()=>{
  const b=fixture();b.speed=0;
  act(b,ability("Dodge"));
  act(b,"end");
  assert.equal(b.frame.dodge,false);
  const attacks=act(b,"advance").filter(e=>e.sides===20);
  assert.equal(attacks[0].faces.length,1);
});
test("a turned boss cannot spend legendary or lair actions while fleeing",()=>{
  const b=fixture("vampire-spawn");b.frame.enemies[0].currentHp=40;
  b.frame.enemies[0].conditions.push({...status("turned"),source:"turn-undead"});
  const events=act(b,"end");
  assert.ok(!events.some(e=>/Legendary|Lair/.test(e.message)));
});
test("the legacy Rage clock includes a missed readied attack on another turn",()=>{
  const b=fixture("zombie");
  b.frame.enemies[0].position.q=3;
  b.frame.raging=true;b.frame.rageTurns=8;b.effects={rageDamage:1};
  act(b,"ready",1,barb);act(b,"end",1,barb);act(b,"advance",1,barb);
  assert.ok(b.opportunity?.readied);
  act(b,{kind:"opportunity",choice:"strike"},1,barb);
  assert.equal(b.frame.hp,150);
  act(b,"end",1,barb);
  assert.ok(b.frame.raging);
});
test("a surprised legacy barbarian must enter Rage before attacking",()=>{
  const b=fixture();
  b.frame.conditions.push(status("surprised"));
  assert.throws(()=>act(b,{kind:"strike",target:"e"},5,barb),/Surprised/);
  act(b,ability("Rage"),5,barb);
  assert.ok(act(b,{kind:"strike",target:"e"},5,barb).some(e=>e.kind==="attack"));
});
test("both editions prevent Shield and impose Dexterity save disadvantage in untrained plate",()=>{
  for(const edition of ["2014","2024"]){
    const wizard={...hero,class:"wizard",inventory:[{name:"Plate",type:"armor",equipped:true,armorType:"heavy"}],
      spells:{prepared:["Shield"],slotsMax:{1:1},slotsUsed:{}}};
    const b=fixture();b.rules.edition=edition;
    act(b,"end",1,wizard);
    const incoming=act(b,"advance",15,wizard);
    assert.ok(incoming.some(e=>e.kind==="attack"&&e.message.includes("HIT")));
    assert.ok(!b.pending);
    const boss=fixture("storm-myrmidon");boss.round=2;boss.rules.edition=edition;
    const events=act(boss,"end",15,wizard);
    const save=events.find(e=>e.name?.includes("DEX"));
    assert.equal(save.faces.length,2);
    assert.match(save.name,/disadvantage/);
  }
});
test("untrained leather affects physical contests, escape and stealth without stacking disadvantage",()=>{
  const pc={...hero,class:"wizard",dex:18,inventory:[{name:"Leather",type:"armor",armorType:"light",equipped:true}]};
  for(const kind of ["shove","grapple"]){
    const b=fixture();
    const cmd=kind==="shove"?{kind,target:"e",mode:"prone"}:{kind,target:"e"};
    const rolls=act(b,cmd,10,pc).filter(e=>e.sides===20);
    assert.deepEqual(rolls.map(e=>e.faces.length),[2,1]);
    assert.match(rolls[0].name,/untrained armor/);
    const raging=fixture();raging.frame.raging=true;raging.frame.conditions.push(status("poisoned"));
    assert.equal(act(raging,cmd,10,pc).find(e=>e.sides===20).faces.length,1);
  }
  for(const edition of ["2014","2024"]){
    const b=fixture();b.rules.edition=edition;
    b.frame.conditions.push({...status("grappled","e"),saveDC:11});
    const escape=act(b,"escape",10,pc).find(e=>e.sides===20);
    assert.equal(escape.faces.length,2);assert.match(escape.name,/Acrobatics/);
    const stealth=fixture();stealth.rules.edition=edition;
    stealth.frame.enemies[0].position.q=3;
    stealth.sight={q:0,r:0,rows:[".5.."]};
    const conceal=act(stealth,{kind:"feature",id:"scout:hide"},15,pc);
    assert.equal(conceal.find(e=>e.sides===20).faces.length,2);
  }
});

const duelist={...hero,dex:16,classFeatures:{feats:["Defensive Duelist"]},
  inventory:[{name:"Rapier",type:"weapon",equipped:true}]};
test("2014 Defensive Duelist blocks a narrow melee hit once without rolling damage or leaving an AC buff",()=>{
  const b=fixture();
  act(b,"end",1,duelist);
  const rolled=act(b,"advance",10,duelist);
  assert.equal(b.pending?.duelist,3);
  assert.equal(rolled.filter(e=>e.kind==="attack").length,1);
  const before=structuredClone(b);
  assert.throws(()=>act(b,{kind:"react",choice:"duelist"},1,{...duelist,inventory:[]}));
  assert.deepEqual(b,before);
  const events=act(b,{kind:"react",choice:"duelist"},1,duelist);
  assert.equal(events.some(e=>e.kind==="reaction"&&e.message.includes("Defensive Duelist")),true);
  assert.equal(events.some(e=>e.kind==="attack"),false);
  assert.equal(b.frame.hp,150);
  assert.deepEqual(b.frame.conditions,[]);
  assert.throws(()=>act(b,{kind:"react",choice:"duelist"},1,duelist));
});
test("Defensive Duelist checks weapon training, equipment, attack mode, final AC, feat and edition",()=>{
  for(const [pc,roll,q,edition] of [
    [duelist,12,1],[duelist,20,1],[duelist,10,3],[duelist,10,1,"2024"],
    [{...duelist,classFeatures:{}},10,1],[{...duelist,class:"wizard"},10,1],
    [{...duelist,inventory:[{name:"Longsword",type:"weapon",equipped:true}]},10,1]
  ]){
    const b=fixture();
    b.frame.enemies[0].position.q=q;
    b.rules.edition=edition??"2014";
    act(b,"end",1,pc);
    act(b,"advance",roll,pc);
    assert.equal(b.pending?.duelist,undefined,JSON.stringify([pc,roll,q,edition]));
  }
});

const mobile={...hero,classFeatures:{feats:["Mobile"]}};
test("Mobile protects against the attacked creature on a melee miss, including after reload",()=>{
  const b=fixture();
  b.initiative.combatants.push({...b.initiative.combatants[1],id:"other"});
  b.frame.enemies.push({...b.frame.enemies[0],id:"other",position:{q:1,r:-1}});
  b.monsters.push({...b.monsters[0],id:"other"});
  act(b,{kind:"strike",target:"e"},1,mobile);
  const resumed=JSON.parse(JSON.stringify(b));
  assert.deepEqual(resumed.mobileTargets,["e"]);
  const terrain={...map,"-1,0":5,"1,-1":5};
  advanceBattle(resumed,terrain,mobile,{kind:"move",to:{q:-1,r:0}},()=>1);
  assert.deepEqual(resumed.spentReactions,["other"]);
  act(resumed,"end",1,mobile);
  assert.equal(resumed.mobileTargets,undefined);
});
test("Mobile does not protect ranged attacks in melee or grant a 2024 exemption",()=>{
  for(const edition of ["2014","2024"]){
    const b=fixture();
    b.rules.edition=edition;
    const pc=edition==="2014"?{...mobile,inventory:[{name:"Longbow",equipped:true,type:"weapon"}]}:mobile;
    act(b,{kind:"strike",target:"e"},1,pc);
    assert.ok(!b.mobileTargets?.includes("e"));
    advanceBattle(b,{...map,"-1,0":5},pc,{kind:"move",to:{q:-1,r:0}},()=>1);
    assert.deepEqual(b.spentReactions,["e"]);
  }
});
test("Mobile Dash ignores difficult ground on the route and on each step, but crawling still costs extra",()=>{
  for(const [edition,prone,cost] of [["2014",false,5],["2014",true,10],["2024",false,10]]){
    const b=fixture();
    b.rules.edition=edition;
    b.frame.enemies[0].position.q=3;
    if(prone)b.frame.conditions.push(status("prone"));
    act(b,"dash",1,mobile);
    const start=b.movement;
    advanceBattle(b,{"0,0":5,"1,0":10},mobile,{kind:"move",to:{q:1,r:0}},()=>1);
    assert.equal(b.movement-start,cost);
  }
});

test("a known charm source blocks strikes and special attacks without losing the action",()=>{
  const b=fixture();
  b.frame.conditions.push(status("charmed","e"));
  for(const kind of ["strike","grapple","shove"]){
    assert.throws(()=>act(b,{kind,target:"e"}),/charming you/);
    assert.equal(b.slots,0);
    assert.equal(b.frame.action,false);
  }
  b.frame.conditions[0].duration=0;
  act(b,{kind:"strike",target:"e"});
  assert.equal(b.slots,1);
});

test("a parked mount blocks a shove before rolls and a slowed shove spends the entire action",()=>{
  const b=fixture();
  b.mount={hp:10,position:{q:2,r:0},riding:false};
  assert.throws(()=>advanceBattle(b,map,hero,{kind:"shove",mode:"push",target:"e"},()=>assert.fail("unexpected roll")),/open hex/);
  assert.equal(b.slots,0);
  delete b.mount;
  b.frame.conditions.push(status("slow"));
  act(b,{kind:"shove",mode:"prone",target:"e"});
  assert.equal(b.frame.action,true);
  assert.throws(()=>act(b,{kind:"strike",target:"e"}),/Slow · one attack per turn/);
});

test("2014 fear blocks pursuit of a visible or unseen source, including a saved character id",()=>{
  for(const [edition,source,invisible] of [["2014","pc",false],["2014","player",true],["2024","pc",false]]){
    const b=fixture("wolf");
    b.rules.edition=edition;
    b.frame.enemies[0].position.q=3;
    b.frame.enemies[0].conditions.push(status("frightened",source));
    if(invisible)b.frame.conditions.push(status("invisibility"));
    act(b,"end");
    const loaded=JSON.parse(JSON.stringify(b));
    const events=act(loaded,"advance");
    assert.equal(loaded.frame.enemies[0].position.q,edition==="2014"?3:1);
    assert.equal(events.some(e=>e.kind==="attack"),edition==="2024");
  }
});

test("fear prevents closing but permits an attack from current range",()=>{
  const b=fixture("goblin");
  b.frame.enemies[0].position.q=3;
  b.frame.enemies[0].conditions.push(status("frightened"));
  act(b,"end");
  const events=act(b,"advance");
  assert.equal(b.frame.enemies[0].position.q,3);
  assert.equal(events.some(e=>e.kind==="attack"),true);
  assert.ok(events.some(e=>e.kind==="roll"&&e.name.includes("frightened")));
});

import {innParty} from "../shared/innParty.ts";
import {hexDistance} from "../shared/combatAI.ts";
test("a frightened fighter declines an out-of-range attack but can skirt the source to reach another foe",()=>{
  for(const source of ["e","pc"]){
    const npc=innParty(8).find(ally=>ally.class==="Fighter"),id="companion-"+npc.id;
    const b=fixture();
    const terrain={};
    for(let q=-5;q<=2;q++)for(let r=-2;r<=2;r++)terrain[q+","+r]=5;
    const ally={id,position:{q:2,r:0},currentHp:npc.maxHp,temporaryHp:0,conditions:[status("frightened",source)]};
    b.frame.enemies[0].position.q=source==="pc"?-2:-5;
    b.frame.party.push(ally);
    b.partyResources[id]={used:{}};
    b.initiative.combatants.splice(1,0,{id,type:"companion",initiative:21,isActive:true,name:npc.name});
    act(b,"end");
    const {events}=advanceBattle(b,terrain,hero,{kind:"advance"},()=>1);
    const moves=events.flatMap(e=>{
      const m=e.message?.match(/moves to (-?\d+),(-?\d+)/);
      return m?[{q:Number(m[1]),r:Number(m[2])}]:[];
    });
    const origin=source==="pc"?b.position:b.frame.enemies[0].position;
    let previous=hexDistance(origin,{q:2,r:0});
    for(const p of moves){
      const d=hexDistance(origin,p);
      assert.ok(d>=previous);
      previous=d;
    }
    assert.equal(moves.length>0,source==="pc");
    assert.equal(events.some(e=>e.kind==="attack"),source==="pc");
    if(source==="pc")assert.equal(hexDistance(ally.position,b.frame.enemies[0].position),1);
  }
});

test("resuming a readied prompt checks fear before a queued step and rechecks weapon reach",()=>{
  const b=fixture("wolf");
  b.phase="reaction";b.initiative.currentIndex=1;
  const enemy=b.frame.enemies[0];
  enemy.position.q=2;
  enemy.conditions.push(status("frightened",hero.id));
  b.opportunity={readied:true,mover:"e",name:"Wolf",path:[{q:1,r:0}],target:"player",weapon:"Unarmed strike"};
  const events=act(b,{kind:"opportunity",choice:"pass"});
  assert.equal(enemy.position.q,2);
  assert.ok(!events.some(e=>e.kind==="attack"));
  assert.equal(b.opportunity,undefined);
  assert.equal(b.phase,"player");
});

const slowedByMage=()=>({...status("slow","e"),saveDC:14,saveType:"wis"});
test("Slow repeats the hero's Wisdom save on turn end before restoring reaction availability",()=>{
  for(const [face,react,spent] of [[13,false,false],[14,true,false],[20,false,true]]){
    const b=fixture();
    b.frame.conditions.push(slowedByMage());
    b.reacted=spent;
    assert.equal(playerCanReact(b),false);
    const events=act(b,"end",face);
    assert.equal(events.filter(e=>e.kind==="roll"&&e.name.includes("Slow")).length,1);
    assert.equal(playerCanReact(b),react);
    assert.equal(b.frame.conditions.some(c=>c.id==="slow"),face===13);
  }
});
test("a pending spell survives the first end turn and a successful Slow save but expires if unfinished next turn",()=>{
  const b=fixture();
  b.frame.conditions=[slowedByMage()];
  b.delayedCast={round:b.round,source:"wizard",command:{kind:"cast",spell:"Fire Bolt",tier:0,target:"e"}};
  b.frame.action=true;
  act(b,"end",20);
  assert.equal(b.frame.conditions.some(c=>c.id==="slow"),false);
  const loaded=JSON.parse(JSON.stringify(b));
  act(loaded,"advance");
  assert.equal(loaded.delayedCast.command.spell,"Fire Bolt");
  loaded.frame.conditions.push(status("stunned","e"));
  const events=act(loaded,"end");
  assert.equal(loaded.delayedCast,undefined);
  assert.equal(events.filter(e=>e.message?.includes("Fire Bolt")&&e.message.includes("wasted")).length,1);
});
function slowedCompanion(cls,missile=false){
  const b=fixture(),npc=innParty(8).find(ally=>ally.class===cls),id="companion-"+npc.id;
  const ally={id,position:{q:0,r:1},currentHp:npc.maxHp,temporaryHp:0,conditions:[slowedByMage()]};
  b.frame.enemies[0].position.q=2;
  if(missile)b.frame.enemies[0].currentHp=9;
  b.frame.party.push(ally);
  b.partyResources[id]={used:{}};
  b.initiative.combatants.splice(1,0,{id,type:"companion",initiative:21,isActive:true,name:npc.name});
  act(b,"end");
  return {b,ally,id};
}
test("companion spells delay on 11+ and remain committed after a successful save and reload",()=>{
  for(const [cls,spell,tier] of [["Wizard","Fire Bolt",0],["Cleric","Sacred Flame",0],["Wizard","Magic Missile",1]]){
    const {b,ally,id}=slowedCompanion(cls,tier);
    const before=b.frame.enemies[0].currentHp;
    const delayed=act(b,"advance",11);
    assert.equal(b.companionCasts[id].spell,spell);
    assert.equal(ally.conditions.some(c=>c.id==="slow"),false);
    assert.equal(delayed.filter(e=>e.kind==="roll"&&e.sides===20).length,2);
    assert.equal(b.frame.enemies[0].currentHp,before);
    assert.deepEqual(b.partyResources[id].used,tier?{1:1}:{});
    const loaded=JSON.parse(JSON.stringify(b));
    act(loaded,"advance");
    act(loaded,"end");
    // A delayed missile remains a missile even when the target heals.
    loaded.frame.enemies[0].currentHp=45;
    const result=act(loaded,"advance",cls==="Wizard"?17:1);
    assert.ok(result.some(e=>e.message?.includes("completes "+spell)));
    assert.ok(loaded.frame.enemies[0].currentHp<45);
    assert.deepEqual(loaded.partyResources[id].used,tier?{1:1}:{});
    assert.equal(loaded.companionCasts,undefined);
  }
});
test("a delayed companion spell is wasted if its caster is silenced or target is no longer valid",()=>{
  for(const failure of ["silenced","stunned","range","invisibility"]){
    const {b,id,ally}=slowedCompanion("Wizard",true);
    act(b,"advance",11);
    act(b,"advance");
    act(b,"end");
    const enemy=b.frame.enemies[0];
    if(failure==="range")enemy.position.q=30;
    else if(failure==="invisibility")enemy.conditions.push(status(failure,"e"));
    else ally.conditions.push(status(failure,"e"));
    const events=act(b,"advance",20);
    assert.ok(events.some(e=>e.message?.includes("spell wasted")),failure);
    assert.equal(enemy.currentHp,9);
    assert.equal(b.companionCasts,undefined);
    assert.deepEqual(b.partyResources[id].used,{1:1});
  }
});
test("Slow leaves Healing Word immediate and 10 on a delayed-cast roll still casts a spell now",()=>{
  const {b,id}=slowedCompanion("Cleric");
  b.frame.hp=1;
  const events=act(b,"advance",20);
  assert.equal(b.companionCasts,undefined);
  assert.deepEqual(b.partyResources[id].used,{1:1});
  assert.ok(b.frame.hp>1);
  assert.equal(events.some(e=>e.name?.includes("delayed on")),false);
  assert.equal(b.frame.enemies[0].currentHp,50);
  const {b:mage}=slowedCompanion("Wizard",true);
  act(mage,"advance",10);
  assert.equal(mage.companionCasts,undefined);
  assert.equal(mage.frame.enemies[0].currentHp,0);
});

import {heroActor,monsterAttack} from "../server/actorTurns.ts";
import {legendaryHit} from "../server/innBossTurns.ts";
const necromancer={...hero,class:"wizard",int:16,spells:{cantripsKnown:["Chill Touch"]}};
const chill={kind:"cast",spell:"Chill Touch",tier:0,target:"e"};
test("a troll blocked by Chill Touch dies at its own turn at zero or resumes healing after caster start",()=>{
  for(const hp of [1,35]){
    const b=fixture("troll"),a=b.frame.enemies[0];
    a.currentHp=hp;
    act(b,chill,14,necromancer);
    const hurt=a.currentHp;
    assert.equal(hurt,Math.max(0,hp-16));
    if(!hurt)assert.equal(b.regeneration.e,"pending");
    assert.equal(b.phase,"player");
    act(b,"end",1,necromancer);
    const resumed=JSON.parse(JSON.stringify(b));
    const events=act(resumed,"advance",1,necromancer);
    assert.ok(events.some(e=>e.message?.includes("Chill Touch prevents healing")));
    assert.equal(resumed.frame.enemies[0].currentHp,hurt);
    assert.equal(resumed.regeneration?.e,undefined);
    if(!hurt)assert.equal(resumed.phase,"won");
    else{
      assert.equal(resumed.phase,"player");
      act(resumed,"end",1,necromancer);
      act(resumed,"advance",1,necromancer);
      assert.equal(resumed.frame.enemies[0].currentHp,hurt+10);
    }
  }
});

test("on undead the Chill Touch penalty is caster-specific and lasts past the healing block through next turn",()=>{
  const b=fixture("zombie");
  b.monsters[0].immunities=["necrotic"];
  const a=b.frame.enemies[0];
  act(b,chill,14,necromancer);
  assert.equal(a.currentHp,50);
  act(b,"end",1,necromancer);
  const events=act(b,"advance",1,necromancer);
  assert.match(events.find(e=>e.sides===20).name,/Chill Touch/);
  assert.equal(b.phase,"player");
  assert.deepEqual(a.conditions.map(c=>c.id),["chill_undead"]);
  function swing(pc){
    const r=createResolver(()=>1);
    monsterAttack(b,pc,a,heroActor(b),{name:"Slam",toHit:3,damage:"1d6+1",damageType:"bludgeoning",range:{type:"melee",normal:5}},r,true);
    return r.events.find(e=>e.sides===20).faces.length;
  }
  assert.equal(swing(necromancer),2);
  assert.equal(swing({...necromancer,id:"other"}),1);
  act(b,"end",1,necromancer);
  assert.equal(swing(necromancer),1);
});

test("Chill Touch denies a boss's drain healing without undoing the damage dealt",()=>{
  for(const [template,name] of [["vampire-spawn","Life Drain"],["threshold-overlord","Consume Essence"]]){
    const b=fixture(template),a=b.frame.enemies[0];
    b.boss={id:a.id,template};
    a.currentHp=20;
    a.conditions=[{...status("chill_touch"),duration:1}];
    const r=createResolver(()=>1);
    legendaryHit(b,heroActor(b),name,8,r);
    assert.equal(a.currentHp,20);
    assert.ok(r.events.some(e=>e.message.includes("Chill Touch prevents healing")));
    a.conditions=[];
    legendaryHit(b,heroActor(b),name,8,r);
    assert.equal(a.currentHp,28);
  }
});
test("a miss or a preview cast never creates the 2014 Chill Touch riders",()=>{
  for(const [edition,face] of [["2014",1],["2024",14]]){
    const b=fixture("zombie");
    b.rules.edition=edition;
    act(b,chill,face,necromancer);
    assert.equal(b.frame.enemies[0].conditions.some(c=>c.id.startsWith("chill_")),false);
  }
});

function interruptedDeparture(kind,spent,conditions=[]){
  const b=fixture(),foe=b.frame.enemies[0],pc={...hero};
  const terrain=Object.fromEntries(Array.from({length:9},(_,q)=>[q+",0",q===2?10:5]));
  foe.conditions=conditions.map(s=>status(s));
  b.phase="reaction";b.initiative.currentIndex=1;
  b.opportunity={mover:"e",name:"Goblin",path:Array.from({length:5},(_,i)=>({q:i+2,r:0})),
    movementSpent:spent,target:"player",weapon:kind==="wolf"?"Bite":"Unarmed strike"};
  if(kind==="wolf"){
    pc.class="druid";
    b.wild={form:"wolf",hp:90,maxHp:90,speed:30,saves:{}};
  }else if(kind==="mount"){
    pc.race="gnome";pc.inventory=[{id:"dog",name:"Mastiff",quantity:1}];
    b.mount={id:"dog",name:"Mastiff",riding:true,hp:5,maxHp:5,position:b.position,speed:40};
  }else{
    const id="summon-0-0",position={q:1,r:-1};
    b.frame.party.push({id,position,currentHp:11,temporaryHp:0,conditions:[]});
    b.summons={ids:[id],beast:"wolf",rounds:30,order:"defend"};
    b.frame.focus={spellName:"conjure animals",spellLevel:3,roundsCast:0};
    b.initiative.combatants.push({id,name:"Wolf 1",type:"companion",initiative:1,isActive:true});
  }
  const run=state=>{
    const faces=kind==="summon"?[18,18,1]:[18,1];
    return advanceBattle(state,terrain,pc,{kind:"opportunity",choice:kind==="wolf"?"strike":"pass"},
      sides=>sides===20?faces.shift()??1:1).events;
  };
  return {b,foe,run};
}
test("Mastiff, Wild Shape and summoned wolf interrupts charge standing before departure, including after reload",()=>{
  for(const source of ["mount","wolf","summon"]){
    const {b,foe,run}=interruptedDeparture(source,0);
    const snapshot=JSON.parse(JSON.stringify(b));
    const events=run(b);
    assert.deepEqual(events,run(snapshot));
    assert.equal(events.filter(e=>e.message?.includes("stands · half movement spent")).length,1,source);
    assert.equal(foe.position.q,3,source); // speed 30, stand 15, difficult ground 10, ordinary 5
    assert.ok(!foe.conditions.some(c=>c.id==="prone"));
    assert.equal(events.filter(e=>e.kind==="attack"&&e.message.includes("Bite → Goblin")).length,1);
  }
});
test("A reaction knockdown never refunds spent speed or grants a free stand after Slow or Ray of Frost",()=>{
  for(const [spent,statuses,q,prone] of [
    [5,[],2,false],[15,[],1,false],[20,[],1,true],[undefined,[],1,true],
    [0,["ray_of_frost"],2,false],[0,["slow"],1,false],[15,["ray_of_frost"],1,true]
  ]){
    const {b,foe,run}=interruptedDeparture("wolf",spent,statuses);
    const events=run(b);
    assert.equal(foe.position.q,q);
    assert.equal(foe.conditions.some(c=>c.id==="prone"),prone);
    assert.ok(events.some(e=>e.kind==="attack"&&e.message.startsWith("Goblin · ")));
  }
});

test("A wolf bite on departure stops a companion's route but does not remove their ranged attacks",()=>{
  const b=fixture("wolf");
  b.monsters[0].name="Wolf";
  b.frame.enemies[0].position={q:0,r:1};
  b.frame.enemies.push({id:"other",position:{q:3,r:0},currentHp:20,temporaryHp:0,conditions:[]});
  b.monsters.push({...b.monsters[0],id:"other",name:"Goblin",template:"goblin"});
  const id="companion-thrain-ironforge";
  b.frame.party.push({id,position:{q:1,r:0},conditions:[status("charmed","e")],currentHp:50,temporaryHp:0});
  b.partyResources[id]={used:{},wind:true};
  b.initiative.combatants.push({id,name:"Thrain",type:"companion",isActive:true,initiative:1});
  b.phase="others";b.initiative.currentIndex=2;
  const faces=[20,1];
  const events=advanceBattle(b,{"0,0":5,"0,1":5,"1,0":5,"2,0":5,"3,0":5},hero,{kind:"advance"},sides=>sides===20?faces.shift()??1:1).events;
  assert.equal(b.frame.party[0].position.q,1);
  assert.ok(b.frame.party[0].conditions.some(c=>c.id==="prone"));
  assert.equal(events.filter(e=>e.kind==="attack"&&e.message.includes("Handaxe → Goblin")).length,2);
  assert.ok(!events.some(e=>e.kind==="attack"&&e.message.includes("→ Wolf")));
});

test("A tripped summon stops before leaving and can still Dodge against its attacker's next swing",()=>{
  const b=fixture("wolf");
  b.monsters[0].name="Wolf";
  b.frame.enemies[0].position={q:0,r:1};
  b.frame.enemies.push({id:"other",position:{q:3,r:0},currentHp:20,temporaryHp:0,conditions:[]});
  b.monsters.push({...b.monsters[0],id:"other",name:"Goblin",template:"goblin"});
  const id="summon-0-0";
  b.frame.party.push({id,position:{q:1,r:0},conditions:[],currentHp:37,temporaryHp:0});
  b.summons={ids:[id],beast:"dire_wolf",rounds:30,order:"focus",target:"other"};
  b.frame.focus={spellName:"conjure animals",spellLevel:3,roundsCast:0};
  b.initiative.combatants.push({id,name:"Dire Wolf 1",type:"companion",isActive:true,initiative:1});
  b.phase="others";b.initiative.currentIndex=2;
  const faces=[20,1];
  const events=advanceBattle(b,{"0,0":5,"0,1":5,"1,0":5,"2,0":5,"3,0":5},hero,{kind:"advance"},sides=>sides===20?faces.shift()??1:1).events;
  assert.equal(b.frame.party[0].position.q,1);
  assert.deepEqual(b.frame.party[0].conditions.map(c=>c.id),["prone","dodge"]);
  assert.equal(events.filter(e=>e.kind==="attack").length,1);
});

test("A resumed Bite supplies the rider's Danger Sense with the actual visible attacker",()=>{
  for(const source of ["visible","hidden","legacy"]){
    const b=fixture("wolf");
    const pc={...barb,race:"gnome",inventory:[{name:"Mastiff",quantity:1,id:"dog"}]};
    b.mount={id:"dog",name:"Mastiff",riding:true,hp:5,maxHp:5,position:b.position,speed:40};
    b.phase="reaction";b.initiative.currentIndex=1;
    if(source==="hidden")b.frame.enemies[0].conditions.push(status("hidden","e"));
    b.pending={attacker:"Wolf",attack:"Bite",attackerId:source==="legacy"?undefined:"e",ac:10,total:14,
      critical:false,dice:"1",damageType:"piercing",proneDC:11,dodge:false,shield:null};
    const saved=JSON.parse(JSON.stringify(b));
    const run=state=>{
      const faces=[1,1,20];
      return advanceBattle(state,map,pc,{kind:"react",choice:"pass"},s=>s===20?faces.shift()??1:1).events;
    };
    const events=run(b);
    assert.deepEqual(events,run(saved));
    const saves=events.filter(e=>e.name?.includes("Stay mounted"));
    assert.equal(saves.length,1);
    assert.deepEqual(saves[0].faces,source==="visible"?[1,20]:[1]);
    assert.equal(b.mount.riding,source==="visible");
  }
});

import {hurtHero} from "../server/actorTurns.ts";
function iceWard(b,tier=3,temp=5*tier,duration=600){
  b.frame.temp=temp;
  b.frame.conditions.push({id:"armor_of_agathys",name:"Armor of Agathys",source:hero.id,spellLevel:tier,duration});
  return b;
}
const iceHits=events=>events.filter(e=>e.message?.startsWith("Armor of Agathys →")).length;
function iceAttack(b,{dice="3",type="melee",face=18,pc=hero,opportunity=false,target=heroActor(b),reach=5}={}){
  const r=createResolver(()=>face),a=b.frame.enemies[0];
  monsterAttack(b,pc,a,target,{name:"Test",damage:dice,toHit:0,damageType:"slashing",range:{type,normal:reach}},r,opportunity);
  return r.events;
}

test("Armor of Agathys answers every melee hit including the one that consumes the final point, without spending a reaction",()=>{
  for(const [type,loss] of [["normal",15],["resistances",7],["immunities",0],["vulnerabilities",30]]){
    const b=iceWard(fixture(),3,4),a=b.frame.enemies[0];
    a.currentHp=90;
    a.position={q:2,r:0};
    if(type!=="normal")b.monsters[0][type]=["cold"];
    b.reacted=true;
    for(let i=1;i<=3;i++){
      const events=iceAttack(b,{reach:10,face:20});
      assert.equal(iceHits(events),Number(i<=2));
      assert.equal(a.currentHp,90-Math.min(i,2)*loss);
      assert.equal(b.frame.temp,Math.max(0,4-i*3));
      assert.equal(b.frame.hp,150-Math.max(0,i*3-4));
      assert.equal(b.frame.conditions.some(c=>c.id==="armor_of_agathys"),i===1);
      assert.equal(b.pending,undefined);
    }
  }
  const b=iceWard(fixture());
  assert.equal(iceHits(iceAttack(b,{dice:"0",opportunity:true})),1);
  assert.equal(b.frame.temp,15);
  assert.ok(!b.reacted);
});

test("Armor of Agathys ignores misses, ranged and thrown hits, duplicates, saves and unrelated temporary HP",()=>{
  for(const mode of ["miss","bow","thrown","duplicate","save","unrelated","preview"]){
    const b=iceWard(fixture(),1);
    if(mode==="preview")b.rules.edition="2024";
    if(mode==="duplicate")b.frame.conditions.push({...status("mirror_image"),images:3});
    if(mode==="thrown")b.frame.enemies[0].position={q:2,r:0};
    if(mode==="unrelated")b.frame.conditions=[];
    const r=createResolver(()=>1);
    if(mode==="save")hurtHero(b,hero,{attackerId:"e",attacker:"Mage",attack:"Fireball",dice:"5",damageType:"fire",critical:false},false,r);
    else r.events.push(...iceAttack(b,{type:mode==="bow"?"ranged":mode==="thrown"?"thrown":"melee",face:mode==="miss"?1:18,dice:"5"}));
    assert.equal(iceHits(r.events),0,mode);
    assert.equal(b.frame.enemies[0].currentHp,50);
    assert.equal(b.frame.temp,["miss","duplicate"].includes(mode)?5:0);
    if(["bow","thrown","save"].includes(mode))assert.ok(!b.frame.conditions.some(c=>c.id==="armor_of_agathys"));
  }
});

test("Shield cancels retaliation and replayed passes apply Armor of Agathys exactly once",()=>{
  const pc={...hero,class:"wizard",spells:{prepared:["Shield"],slotsMax:{1:3},slotsUsed:{}}};
  for(const choice of ["shield","pass"]){
    const b=iceWard(fixture(),2);
    b.phase="others";b.initiative.currentIndex=1;
    assert.equal(iceHits(iceAttack(b,{pc,face:12})),0);
    assert.equal(b.pending.melee,true);
    const saved=JSON.parse(JSON.stringify(b)),copy=structuredClone(pc);
    const events=act(b,{kind:"react",choice},1,pc);
    assert.deepEqual(events,act(saved,{kind:"react",choice},1,copy));
    assert.equal(iceHits(events),Number(choice==="pass"));
    assert.equal(b.frame.temp,choice==="pass"?7:10);
    assert.equal(b.frame.enemies[0].currentHp,choice==="pass"?40:50);
  }
});

test("A lethal counter-hit stops Multiattack and never prompts Hellish Rebuke against the corpse",()=>{
  const b=iceWard(fixture("bandit_captain"),3);
  b.frame.enemies[0].currentHp=8;
  b.phase="others";b.initiative.currentIndex=1;
  const pc={...hero,class:"warlock",spells:{known:["Hellish Rebuke"],slotsMax:{4:2},slotsUsed:{}}};
  const events=act(b,"advance",17,pc);
  assert.equal(events.filter(e=>e.kind==="attack").length,1);
  assert.equal(iceHits(events),1);
  assert.equal(b.phase,"won");
  assert.equal(b.sequence,undefined);
  assert.equal(b.pending,undefined);
});

test("Armor of Agathys reacts only to melee hits redirected to the rider, and expires on the caster clock",()=>{
  for(const redirected of [false,true]){
    const b=iceWard(fixture(),1),pc={...hero,classFeatures:{feats:redirected?["Mounted Combatant"]:[]}};
    b.mount={id:"dog",name:"Mastiff",riding:true,hp:5,maxHp:5,position:b.position,speed:40};
    const events=iceAttack(b,{target:{id:"inn-mount",position:b.position,currentHp:5,conditions:[]},pc,opportunity:true});
    assert.equal(iceHits(events),Number(redirected));
    assert.equal(b.mount.hp,redirected?5:2);
    assert.equal(b.frame.temp,redirected?2:5);
  }
  const b=iceWard(fixture(),1,2,1);
  act(b,"end");
  const events=act(b,"advance",1);
  assert.ok(events.some(e=>e.message?.startsWith("Armor of Agathys expires")));
  assert.equal(b.frame.temp,0);
  assert.equal(iceHits(iceAttack(b)),0);
});

test("Armor of Agathys resolves an interrupted legendary melee attack once, independent of Uncanny Dodge",()=>{
  const b=iceWard(fixture("vampire-spawn"),2),pc={...hero,class:"rogue"};
  b.frame.enemies[0].currentHp=45;
  const prompt=act(b,"end",16,pc);
  assert.equal(iceHits(prompt),0);
  assert.equal(b.pending.attack,"Life Drain");
  assert.equal(b.pending.melee,true);
  const saved=JSON.parse(JSON.stringify(b));
  const events=act(b,{kind:"react",choice:"dodge"},2,pc);
  assert.deepEqual(events,act(saved,{kind:"react",choice:"dodge"},2,pc));
  assert.equal(iceHits(events),1);
  assert.equal(b.frame.hp,150);
  assert.ok(b.frame.temp>0&&b.frame.temp<10);
  assert.ok(b.frame.enemies[0].currentHp<45);
});

test("Walking out of reach can kill a melee attacker with Armor of Agathys without replaying the edge",()=>{
  const b=iceWard(fixture(),1);
  b.frame.enemies[0].currentHp=1;
  const events=advanceBattle(b,{...map,"-1,0":5},hero,{kind:"move",to:{q:-1,r:0}},n=>Math.min(17,n)).events;
  assert.equal(iceHits(events),1);
  assert.equal(b.phase,"won");
  assert.equal(b.frame.enemies[0].currentHp,0);
  assert.equal(b.movement,5);
  assert.equal(b.position.q,-1);
});

test("2014 enemy weapon selection cannot pursue the charmer, including a saved sheet identity",()=>{
  for(const [source,edition,expires,attack] of [["pc","2014",false,false],["player","2014",false,false],
    ["other","2014",false,true],["pc","2014",true,true],["player","2024",false,true]]){
    const b=fixture("wolf"),enemy=b.frame.enemies[0];
    b.rules.edition=edition;
    enemy.position.q=3;
    enemy.conditions.push({...status("charmed",source),duration:expires?0:3});
    act(b,"end");
    const saved=JSON.parse(JSON.stringify(b));
    const result=act(saved,"advance");
    assert.equal(result.some(e=>e.kind==="attack"),attack,source);
    assert.equal(saved.frame.enemies[0].position.q,attack?1:3);
  }
});

test("2014 enemies choose a legal, visible threat over the nearer unseen hero",()=>{
  for(const variant of ["charmed","invisible","hidden recruit","charming recruit"]){
    const {b,ally,id}=slowedCompanion("Fighter"),enemy=b.frame.enemies[0];
    b.initiative.currentIndex=2;
    ally.conditions=[];
    enemy.position.q=1;
    ally.position={q:3,r:0};
    if(variant==="charmed")enemy.conditions.push(status("charmed","pc"));
    if(variant==="invisible"){
      b.frame.conditions.push(status("invisibility"));
      b.position.q=-1;ally.position.q=4;
    }
    if(variant==="hidden recruit"||variant==="charming recruit"){
      enemy.position.q=2;
      if(variant==="hidden recruit")ally.conditions.push(status("hidden"));
      else enemy.conditions.push(status("charmed",id));
    }
    const events=act(b,"advance",18);
    const attacks=events.filter(e=>e.kind==="attack");
    assert.equal(attacks.length,1,variant);
    const heroTarget=variant.endsWith("recruit");
    assert.equal(b.frame.hp<150,heroTarget,variant);
    assert.equal(ally.currentHp<innParty(8)[0].maxHp,!heroTarget,variant);
  }
});

test("no 2014 recruit pursues, attacks or spends a spell on a hidden enemy",()=>{
  for(const cls of ["Wizard","Rogue","Ranger","Fighter","Cleric"]){
    const {b,id,ally}=slowedCompanion(cls,true);
    ally.conditions=[];
    const start={...ally.position};
    b.frame.enemies[0].conditions=[status("hidden","e")];
    const events=act(b,"advance",20);
    assert.deepEqual(ally.position,start,cls);
    assert.equal(events.some(e=>e.kind==="roll"||e.kind==="attack"),false,cls);
    assert.deepEqual(b.partyResources[id].used,{});
    assert.equal(b.frame.enemies[0].currentHp,9);
  }
});

test("an archer prefers a visible enemy but can still shoot a located invisible one",()=>{
  for(const second of [true,false]){
    const {b,ally}=slowedCompanion("Ranger");
    ally.conditions=[];
    const first=b.frame.enemies[0];
    first.conditions=[status("invisibility","e")];
    if(second){
      b.frame.enemies.push({...first,id:"other",position:{q:3,r:0},conditions:[]});
      b.monsters.push({...b.monsters[0],id:"other",name:"Other"});
      b.initiative.combatants.push({...b.initiative.combatants[2],id:"other",name:"Other"});
    }
    const events=act(b,"advance",16);
    assert.equal(first.currentHp<50,!second);
    if(second)assert.ok(b.frame.enemies[1].currentHp<50);
    assert.equal(events.some(e=>e.name?.includes("unseen target")),!second);
  }
});

test("a delayed Fire Bolt cannot track a hidden creature or switch targets on reload",()=>{
  const {b,id}=slowedCompanion("Wizard");
  act(b,"advance",11);
  assert.equal(b.companionCasts[id].spell,"Fire Bolt");
  act(b,"advance");
  act(b,"end");
  b.frame.enemies[0].conditions=[status("hidden","e")];
  b.frame.enemies.push({...b.frame.enemies[0],id:"spare",position:{q:3,r:0},conditions:[]});
  b.monsters.push({...b.monsters[0],id:"spare",name:"Other"});
  b.initiative.combatants.push({...b.initiative.combatants[2],id:"spare",name:"Other"});
  const saved=JSON.parse(JSON.stringify(b));
  const events=act(saved,"advance",20);
  assert.ok(events.some(e=>e.message?.includes("Fire Bolt")&&e.message.includes("wasted")));
  assert.equal(saved.companionCasts,undefined);
  assert.equal(saved.frame.enemies[0].currentHp,50);
  assert.equal(saved.frame.enemies[1].currentHp,50);
});

test("Solara closes for a mace attack when a located enemy cannot be targeted with Sacred Flame",()=>{
  const {b,ally}=slowedCompanion("Cleric");
  ally.conditions=[];
  const enemy=b.frame.enemies[0];
  enemy.conditions=[status("invisibility","e")];
  const events=act(b,"advance",18);
  assert.equal(hexDistance(ally.position,enemy.position),1);
  assert.ok(events.some(e=>e.name?.includes("unseen target")&&e.name.includes("Mace")));
  assert.ok(enemy.currentHp<50);
});

test("a charmed opponent cannot spend an opportunity attack on the hero under either identity",()=>{
  for(const source of ["pc","player","other"]){
    const b=fixture();
    b.frame.enemies[0].conditions=[status("charmed",source)];
    const {events}=advanceBattle(b,{...map,"-1,0":5},hero,{kind:"move",to:{q:-1,r:0}},()=>1);
    assert.equal(events.some(e=>e.kind==="attack"),source==="other");
    assert.equal(!!b.spentReactions?.includes("e"),source==="other");
    assert.equal(b.position.q,-1);
  }
});

test("a saved Multiattack cannot redirect its remaining swings to a charmer or a hidden recruit",()=>{
  for(const condition of ["charmed","hidden","normal"]){
    const {b,ally,id}=slowedCompanion("Fighter");
    b.monsters[0].template="bandit_captain";
    const enemy=b.frame.enemies[0];
    enemy.position.q=1;
    ally.conditions=condition==="hidden"?[status("hidden")]:[];
    if(condition==="charmed")enemy.conditions.push(status("charmed",id));
    b.initiative.currentIndex=2;
    b.phase="reaction";
    b.frame.conditions=[status("hidden")];
    b.effects={hidden:15};
    b.sequence={actor:"e",target:"player",weapons:["Scimitar","Dagger"]};
    b.opportunity={readied:true,afterAttack:true,mover:"e",name:"Captain",target:"player",path:[],weapon:"Dagger"};
    const saved=JSON.parse(JSON.stringify(b));
    const events=act(saved,{kind:"opportunity",choice:"pass"},15);
    assert.equal(events.filter(e=>e.kind==="attack").length,condition==="normal"?2:0);
    assert.equal(saved.sequence,undefined);
  }
});
