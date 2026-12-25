// node --import tsx tests/innDivine.mjs
import assert from "node:assert/strict";
import test from "node:test";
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
  b.initiative.combatants.splice(1,0,{id,type:"companion",initiative:21,isActive:true,name:npc.name});
  return actor;
}
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {partySave} from "../server/divineFeatures.ts";
import {monsterDamage} from "../server/monsterDamage.ts";
const feature=id=>({kind:"feature",id:"divine:"+id});
const cleric={...hero,class:"cleric",level:4,wis:16};
const bard={...hero,class:"bard",cha:18};
const paladin={...hero,class:"paladin",level:14,cha:16};
test("Turn Undead limits targets and blocks reactions, fleeing instead of attacking until damaged",()=>{
  assert.throws(()=>act(fixture(),feature("channelDivinity"),1,cleric));
  const b=fixture("zombie"),target=b.frame.enemies[0];
  act(b,feature("channelDivinity"),1,cleric);
  assert.equal(b.resources.features.channelDivinity,1);
  assert.ok(target.conditions.some(c=>c.id==="no_reactions"));
  act(b,"end",1,cleric);
  const flee=act(b,"advance",1,cleric);
  assert.equal(b.phase,"reaction");
  assert.ok(flee.some(e=>e.message?.includes("flees")));
  const resumed=act(b,{kind:"opportunity",choice:"pass"},1,cleric);
  assert.ok(target.position.q>1);
  assert.equal(resumed.some(e=>e.kind==="attack"),false);
  assert.throws(()=>act(b,feature("channelDivinity"),1,cleric),/Rest/);
  monsterDamage(b,target)(createResolver(()=>1),[{name:"test",type:"radiant",dice:"1"}],{});
  assert.deepEqual(target.conditions,[]);
});
test("Destroy Undead bypasses Undead Fortitude, but only after failed Wisdom saves",()=>{
  for(const face of [1,20]){
    const b=fixture("zombie");
    const events=act(b,feature("channelDivinity"),face,{...cleric,level:5});
    assert.equal(b.phase==="won",face===1);
    assert.equal(events.filter(e=>e.kind==="roll").length,1);
  }
});
test("Indomitable arms freely, consumes on failure and rerolls only once",()=>{
  const pc={...hero,level:9},b=fixture();
  act(b,feature("indomitable"),1,pc);
  assert.equal(b.frame.action,false);
  const attempts=[18,2,19,2],r=createResolver(()=>attempts.shift());
  const save=()=>partySave(b,pc,r,"player","Hero","dex",0,15,[]);
  assert.equal(save(),true);assert.equal(b.resources.features.indomitable,undefined);
  assert.equal(save(),true);assert.equal(b.resources.features.indomitable,1);
  assert.equal(save(),false);
  assert.throws(()=>act(b,feature("indomitable"),1,pc),/Rest/);
});
test("Divine Sense reports creature type and location, Cleansing Touch removes one spell",()=>{
  const b=fixture("zombie");
  const events=act(b,feature("divineSense"),1,paladin);
  assert.ok(events.some(e=>e.message?.includes("undead at 1,0")));
  const c=fixture(),ally=companion(c);
  ally.conditions.push(status("bane","foe"),status("prone"));
  act(c,feature("cleansingTouch:"+ally.id+":0"),1,paladin);
  assert.deepEqual(ally.conditions.map(s=>s.id),["prone"]);
  assert.equal(c.resources.features.cleansingTouch,1);
});
test("Aura of Protection obeys radius, class level and consciousness",()=>{
  const b=fixture(),ally=companion(b),r=createResolver(()=>7);
  const save=pc=>partySave(b,pc,r,ally.id,"Ally","wis",0,10,[]);
  assert.equal(save(paladin),true);
  ally.position={q:3,r:0};
  assert.equal(save(paladin),false);
  assert.equal(save({...paladin,level:18}),true);
  b.frame.hp=0;
  assert.equal(save({...paladin,level:18}),false);
});
test("Divine Intervention automates Mass Heal and records failure or the longer recovery",()=>{
  for(const [level,face,healed] of [[10,11,false],[10,10,true],[20,99,true]]){
    const b=fixture();b.frame.hp=7;
    act(b,feature("divineIntervention"),face,{...cleric,level});
    assert.equal(b.frame.hp,healed?150:7);
    assert.equal(b.resources.features.divineIntervention,healed?7:1);
  }
});
test("Bardic Inspiration on an ally helps one near miss, never a natural one",()=>{
  const b=fixture(),ally=companion(b);
  act(b,feature("bardicInspiration:"+ally.id),1,bard);
  assert.equal(b.frame.bonus,true);
  act(b,"end",1,bard);
  const events=act(b,"advance",3,bard);
  assert.equal(events.filter(e=>e.name?.includes("Bardic Inspiration")).length,1);
  assert.equal(ally.conditions.length,0);
  assert.equal(b.resources.features.bardicInspiration,1);
});
test("Countercharm ends at end of next turn, helps against fear while audible",()=>{
  const b=fixture();
  act(b,feature("countercharm"),1,bard);
  act(b,"end",1,bard);act(b,"advance",1,bard);
  const r=createResolver(()=>9);
  const save=()=>partySave(b,bard,r,"player","Bard","wis",0,10,b.frame.conditions,0,undefined,"frightened");
  save();
  act(b,"end",1,bard);
  save();
  assert.deepEqual(r.events.filter(e=>e.sides===20).map(e=>e.faces.length),[2,1]);
});
test("Bardic Inspiration survives a natural one and cannot be granted twice to the same ally",()=>{
  const b=fixture(),ally=companion(b);
  const inspire=feature("bardicInspiration:"+ally.id);
  act(b,inspire,1,bard);
  act(b,"end",1,bard);
  act(b,"advance",1,bard);
  act(b,"advance",1,bard);
  assert.ok(ally.conditions.some(c=>c.id==="bardic_inspiration"));
  assert.throws(()=>act(b,inspire,1,bard),/Already inspired/);
  const r=createResolver(()=>6);
  assert.ok(partySave(b,bard,r,ally.id,"Ally","con",0,11,ally.conditions));
  assert.ok(!ally.conditions.some(c=>c.id==="bardic_inspiration"));
});
test("an opportunity hit ends fleeing without granting a second action or movement",()=>{
  const b=fixture("zombie");
  act(b,feature("channelDivinity"),1,cleric);
  act(b,"end",1,cleric);
  act(b,"advance",1,cleric);
  const events=act(b,{kind:"opportunity",choice:"strike"},20,cleric);
  assert.equal(events.filter(e=>e.kind==="attack").length,1);
  assert.equal(b.frame.enemies[0].position.q,1);
  assert.equal(b.frame.enemies[0].conditions.length,0);
  assert.equal(b.phase,"player");
});
test("Power Word Stun repeats the Constitution save at each affected enemy turn end",()=>{
  const b=fixture();
  b.frame.enemies[0].conditions.push({...status("stunned"),name:"power word stun",duration:-1,saveDC:14});
  act(b,"end");
  assert.equal(act(b,"advance",1).some(e=>e.kind==="attack"),false);
  assert.equal(b.frame.enemies[0].conditions.length,1);
  act(b,"end");
  assert.equal(act(b,"advance",20).some(e=>e.kind==="attack"),false);
  assert.equal(b.frame.enemies[0].conditions.length,0);
});
function hiddenLane(){
  const b=fixture("zombie");
  b.frame.enemies[0].position.q=3;
  b.sight={q:0,r:0,rows:[".5..","...."]};
  b.effects={hidden:18};
  b.frame.conditions.push({...status("hidden"),duration:-1});
  return b;
}
test("crossing exposed hexes breaks hiding before the next opportunity attack",()=>{
  const b=hiddenLane();
  b.frame.enemies[0].position.q=2;
  const lane={"0,0":5,"1,0":5,"2,-1":5,"2,-2":5,"2,0":5};
  const events=advanceBattle(b,lane,hero,{kind:"move",to:{q:2,r:-2}},()=>1).events;
  assert.ok(events.some(e=>e.message?.includes("Opportunity attack")));
  assert.equal(b.effects.hidden,undefined);
  assert.equal(b.movement,15);
});
test("an enemy flanking cover to reach an ally reveals the hidden player",()=>{
  const b=hiddenLane();
  const ally=companion(b);
  ally.conditions.push(status("stunned"));
  act(b,"end");act(b,"advance");act(b,"advance");
  assert.equal(b.effects.hidden,undefined);
});
test("a saved defensive prompt cannot spend a reaction while incapacitated or down",()=>{
  for(const down of [true,false]){
    const b=fixture(),rogue={...hero,class:"rogue"};
    act(b,"end",1,rogue);
    act(b,"advance",16,rogue);
    assert.ok(b.pending?.dodge);
    if(down)b.frame.hp=0;
    else b.frame.conditions.push(status("paralyzed"));
    const prior=structuredClone(b);
    assert.throws(()=>act(b,{kind:"react",choice:"dodge"},1,rogue));
    assert.deepEqual(b,prior);
    act(b,{kind:"react",choice:"pass"},1,rogue);
    assert.equal(b.pending,undefined);
  }
});
test("resuming a readied response never moves or attacks with an incapacitated enemy",()=>{
  const b=fixture("zombie"),enemy=b.frame.enemies[0];
  b.phase="reaction";b.initiative.currentIndex=1;
  enemy.position.q=2;enemy.conditions.push(status("stunned"));
  b.opportunity={readied:true,mover:"e",name:"Zombie",path:[{q:1,r:0}],target:"player",weapon:"Unarmed strike"};
  const events=act(b,{kind:"opportunity",choice:"pass"});
  assert.equal(enemy.position.q,2);
  assert.ok(!events.some(e=>e.kind==="attack"));
});

import {visibleFear,approachesFear} from "../server/battleVision.ts";
test("2014 Aura of Courage prevents War Drums fear only from paladin level 10 while conscious",()=>{
  for(const [paladin,edition,immune] of [[9,"2014",false],[10,"2014",true],[10,"2024",false]]){
    const b=fixture("ironclad-warlord");
    b.rules.edition=edition;
    const pc={...hero,level:12,classFeatures:{classLevels:{fighter:12-paladin,paladin}}};
    const events=act(b,"end",1,pc);
    assert.equal(events.some(e=>e.message?.includes("Aura of Courage")),immune);
    assert.equal(b.frame.conditions.some(c=>c.id==="frightened"),!immune);
  }
});
test("Courage checks current distance and consciousness without deleting the fear effect",()=>{
  for(const level of [10,17,18]){
    const b=fixture(),ally=companion(b),paladin={...hero,class:"paladin",level};
    const r=createResolver(()=>1),radius=level===18?6:2;
    b.frame.enemies[0].position={q:radius+3,r:0};
    ally.position={q:radius,r:0};
    ally.conditions=[status("frightened","e")];
    const save=()=>partySave(b,paladin,r,ally.id,"Ally","wis",0,20,ally.conditions,0,undefined,"frightened");
    assert.equal(save(),true);
    assert.equal(r.events.some(e=>e.sides===20),false);
    assert.equal(visibleFear(b,ally),false);
    assert.equal(approachesFear(b,ally,ally.position,{q:radius+1,r:0}),false);
    ally.position={q:radius+1,r:0};
    assert.equal(visibleFear(b,ally),true);
    assert.equal(save(),false);
    ally.position={q:radius,r:0};
    b.frame.conditions=[status("unconscious")];
    assert.equal(save(),false);
    assert.equal(visibleFear(b,ally),true);
    assert.deepEqual(ally.conditions,[status("frightened","e")]);
  }
});

test("2014 Wisdom saves gain Slippery Mind at rogue 15 and never stack existing proficiency",()=>{
  const b=fixture(),pc={...hero,class:"rogue",level:15};
  function roll(h,bonus=0,id="player"){
    const r=createResolver(()=>10);
    partySave(b,h,r,id,"Target","wis",bonus,18,[]);
    return r.events.find(e=>e.sides===20);
  }
  assert.equal(roll(pc).bonus,5);
  assert.equal(roll({...pc,level:14}).bonus,0);
  assert.equal(roll({...pc,proficiencies:{savingThrows:["wis"]}},5).bonus,5);
  assert.equal(roll({...pc,class:"wizard",level:16,classFeatures:{classLevels:{wizard:1,rogue:15}}},5).bonus,5);
  b.levels=[18];
  const pip=companion(b);
  pip.id="companion-pip-nimblefingers";
  assert.equal(roll(hero,1,pip.id).bonus,7);
  b.rules.edition="2024";
  assert.equal(roll(pc).bonus,0);
});

test("Brave and Fey Ancestry grant only the matching 2014 saves to heroes and Inn recruits",()=>{
  const b=fixture(),ally=companion(b);
  function roll(race,condition,id="player"){
    const r=createResolver(()=>7);
    partySave(b,{...hero,race},r,id,"Target","wis",0,14,[],0,undefined,condition);
    return r.events.find(e=>e.sides===20);
  }
  assert.match(roll("Lightfoot Halfling","frightened").name,/Brave/);
  assert.equal(roll("Lightfoot Halfling","charmed").faces.length,1);
  assert.match(roll("Elf","charmed").name,/Fey Ancestry/);
  assert.equal(roll("Elf","frightened").faces.length,1);
  ally.id="companion-pip-nimblefingers";
  assert.equal(roll("human","frightened",ally.id).faces.length,2);
  ally.id="companion-lirael-whisper";
  assert.equal(roll("human","charmed",ally.id).faces.length,2);
  b.rules.edition="2024";
  assert.equal(roll("Elf","charmed").faces.length,1);
});

test("2014 Halfling Lucky applies to the saving actor and respects armor, immunity and auto-failure",()=>{
  const run=(edition,race,recruit,stat,advantage,statuses,dice,expected)=>{
    const b=fixture(),ally=recruit&&companion(b);
    b.rules.edition=edition;
    if(ally)ally.id="companion-"+recruit;
    const queue=[...dice],r=createResolver(()=>queue.shift(),{edition});
    const save=partySave(b,{...hero,race},r,ally?ally.id:"player","Target",stat,0,12,statuses.map(s=>status(s)),0,advantage);
    assert.equal(save,expected);
    assert.deepEqual(queue,[]);
    return r.events.find(e=>e.sides===20);
  };
  const low=run("2014","Halfling",null,"dex",undefined,["armor_penalty"],[1,12,16],true);
  assert.equal(low.kept,12);
  assert.deepEqual(low.reroll,{source:"Halfling Lucky",index:0,from:1,to:16});
  assert.equal(run("2014","Human","pip-nimblefingers","wis","Brave",[],[13,1,19],true).kept,19);
  assert.ok(!run("2014","Halfling","thrain-ironforge","wis",undefined,[],[1],false).reroll);
  assert.ok(!run("2024","Halfling",null,"wis",undefined,[],[1],false).reroll);
  assert.equal(run("2014","Halfling",null,"dex",undefined,["restrained","paralyzed"],[],false),undefined);
});

const primary={kind:"strike",target:"e"};
const secondary={kind:"feature",id:"offhand:e"};
function armed(features={},main="Shortsword",off="Dagger"){
  const weapon=(name,id)=>({name,type:"weapon",category:"weapon",id,equipped:true});
  return {...hero,str:18,dex:16,classFeatures:features,equipment:{
    mainHand:weapon(main,"right"),offHand:weapon(off,"left")}};
}
test("Off-hand attacks spend only a bonus, even between Extra Attacks. Positive ability damage requires the style",()=>{
  for(const [style,bonus] of [["Defense",0],["Two-Weapon Fighting",4],["Dueling",0]]){
    const b=fixture(),pc=armed({fightingStyle:style});
    assert.throws(()=>act(b,secondary,15,pc),/unavailable/);
    act(b,primary,1,pc);
    assert.equal(b.frame.action,false);
    assert.ok(b.features.some(o=>o.id===secondary.id&&!o.reason));
    const copy=structuredClone(b);
    const log=act(b,secondary,15,pc);
    assert.deepEqual(act(copy,secondary,15,pc),log);
    assert.equal(b.frame.enemies[0].currentHp,50-4-bonus,style);
    assert.equal(b.frame.bonus,true);
    assert.equal(b.frame.action,false);
    assert.equal(b.slots,1);
    assert.throws(()=>act(b,secondary,15,pc),/unavailable/);
    act(b,primary,15,pc);
    assert.equal(b.frame.enemies[0].currentHp,50-4-bonus-10);
    assert.equal(b.frame.action,true);
  }
});
test("Negative modifiers and weapon-specific enchantments apply to the actual off hand",()=>{
  const b=fixture(),pc=armed({},"Handaxe","Handaxe");
  pc.str=8;
  pc.equipment.offHand.magicBonus=2;
  act(b,primary,1,pc);
  act(b,secondary,15,pc);
  assert.equal(b.frame.enemies[0].currentHp,50-6+1-2);
});
test("The two-weapon option requires distinct melee weapons and revalidates every target and turn",()=>{
  for(const change of [
    (b,pc)=>pc.equipment.offHand.id="right",(b,pc)=>pc.equipment.offHand.equipped=false,
    (b,pc)=>pc.equipment.offHand.name="Shield",(b,pc)=>pc.equipment.offHand.name="Rapier",
    (b,pc)=>pc.equipment.offHand.name="Shortbow",b=>b.frame.enemies[0].position.q=2,
    b=>b.round++,b=>b.frame.bonus=true,b=>b.frame.conditions.push(status("slow")),b=>b.rules.edition="2024"
  ]){
    const b=fixture(),pc=armed();
    act(b,primary,15,pc);
    change(b,pc);
    const before=structuredClone(b);
    assert.throws(()=>act(b,secondary,15,pc),/unavailable/);
    assert.deepEqual(b,before);
  }
  const b=fixture(),pc=armed({feats:["Dual Wielder"]},"Longsword","Rapier");
  act(b,primary,15,pc);
  act(b,secondary,15,pc);
  assert.equal(b.frame.enemies[0].currentHp,50-8-4-8);
});
test("Divine Strike is optional on the cleric's turn and uses actual cleric levels, with critical dice",()=>{
  for(const [n,dice] of [[7,0],[8,1],[13,1],[14,2]]){
    const b=fixture(),pc={...armed(),class:"cleric",subclass:"Life Domain",level:n};
    act(b,primary,20,pc);
    assert.equal(b.frame.enemies[0].currentHp,50-12-4-dice*16);
  }
  const b=fixture(),pc=armed({classLevels:{fighter:5,cleric:8},subclasses:{cleric:"life"}});
  pc.level=13;
  act(b,{kind:"feature",id:"life:hold"},15,pc);
  act(b,primary,15,pc);
  assert.equal(b.frame.enemies[0].currentHp,40);
  act(b,{kind:"feature",id:"life:arm"},15,pc);
  act(b,secondary,15,pc);
  assert.equal(b.frame.enemies[0].currentHp,28);
  act(b,primary,15,pc);
  assert.equal(b.frame.enemies[0].currentHp,18);
});

import {effectiveAC} from "../shared/rulesEngine/resolution.ts";
import {defenses} from "../server/actorTurns.ts";
test("Dual Wielder adds one AC after Mage Armor only with both melee weapons held",()=>{
  const b=fixture(),pc=armed({feats:["Dual Wielder"]},"Longsword","Rapier");
  b.frame.conditions=[{...status("mage_armor"),mageArmorAC:16}];
  assert.equal(effectiveAC(13,defenses(b,pc)),17);
  b.frame.conditions.push(status("slow"));
  assert.equal(effectiveAC(13,defenses(b,pc)),15);
  b.rules.edition="2024";
  assert.equal(effectiveAC(13,defenses(b,pc)),14);
  b.rules.edition="2014";
  pc.equipment.offHand.name="Shield";
  assert.equal(effectiveAC(13,defenses(b,pc)),14);
});

import {stampRevival,remainingRevivalMs} from "../server/revivalClock.ts";
import {lifeSpellSource,withLifeSpells} from "../shared/rulesEngine/lifeSpells.ts";
import {spellSource} from "../shared/rulesEngine/casting.ts";
import {featureOptions} from "../server/innFeatures.ts";
import {BattleLink} from "../client/src/lib/BattleLink.ts";
function revival(){
  const b=fixture(),a=companion(b);
  a.currentHp=0;
  b.deathSaves={[a.id]:{successes:0,failures:3,dead:true,stable:false}};
  stampRevival(b,a.id);
  const pc={...cleric,level:8,subclass:"Life Domain",inventory:[{name:"Diamond",quantity:3,value:"100 gp"}],
    spells:{prepared:["Bless"],slotsUsed:{},slotsMax:{1:4,2:3,3:3,4:2}}};
  const cast={kind:"cast",spell:"Revivify",tier:3,target:a.id};
  const options=()=>featureOptions(pc,b).filter(o=>o.id.startsWith("revive:"));
  return {b,a,pc,cast,options};
}
test("Revivify is a 5th cleric level Life grant and the legacy multiclass list uses individual spell levels",()=>{
  const {pc}=revival();
  assert.equal(lifeSpellSource({...pc,level:4},"Revivify","2014"),undefined);
  assert.equal(lifeSpellSource({...pc,level:5},"Revivify","2014"),"cleric");
  assert.equal(lifeSpellSource(pc,"Revivify","2024"),undefined);
  assert.deepEqual(withLifeSpells(pc,["Revivify"],"2014").filter(s=>s==="Revivify"),[]);
  assert.deepEqual(withLifeSpells(pc,["Revivify"],"2024"),["Revivify"]);
  for(const [cls,n] of [["paladin",9],["cleric",5]]){
    const source=count=>spellSource({...pc,class:"wizard",level:5+count,subclass:null,
      classFeatures:{classLevels:{wizard:5,[cls]:count}},spells:{prepared:["Revivify"]}},"Revivify",3,"2014");
    assert.equal(source(n),cls);
    assert.equal(source(n-1),undefined);
  }
});
test("Revivify restores one prone recruit at 1 HP without refreshing its resources or the caster's prepared spells",()=>{
  const {b,a,pc,cast,options}=revival();
  b.partyResources[a.id].used["Second Wind"]=1;
  b.spentReactions=[a.id];
  a.conditions=[status("poisoned","foe")];
  assert.deepEqual(options().map(o=>o.id),[3,4].map(t=>"revive:"+t+":"+a.id));
  assert.match(options()[0].label,/60 s left · consumes 300 gp/);
  assert.ok(options().every(o=>!o.reason&&o.cost==="Action"));
  const copy=JSON.parse(JSON.stringify({b,pc}));
  const log=act(b,cast,1,pc);
  assert.deepEqual(act(copy.b,cast,1,copy.pc),log);
  assert.equal(a.currentHp,1);
  assert.deepEqual(a.conditions.map(c=>c.id),["poisoned","prone"]);
  assert.equal(b.deathSaves?.[a.id],undefined);
  assert.equal(remainingRevivalMs(b,a.id),0);
  assert.equal(b.partyResources[a.id].used["Second Wind"],1);
  assert.deepEqual(b.spentReactions,[a.id]);
  assert.ok(b.initiative.combatants.find(t=>t.id===a.id).isActive);
  assert.ok(b.frame.action);
  assert.deepEqual(pc.spells.slotsUsed,{3:1});
  assert.deepEqual(pc.spells.prepared,["Bless"]);
  assert.equal(pc.inventory[0].quantity,0);
  assert.deepEqual(options(),[]);
});
test("Revivify checks range, cover, death, time, materials and action economy before spending anything",()=>{
  for(const mode of ["expired","legacy","dying","living","range","wall","poor","spent","preview","summon"]){
    const {b,a,pc,cast,options}=revival();
    if(mode==="expired")b.round+=10;
    if(mode==="legacy")delete b.revivals;
    if(mode==="dying")b.deathSaves[a.id]={successes:0,failures:2};
    if(mode==="living")a.currentHp=1;
    if(mode==="range")a.position={q:2,r:0};
    if(mode==="wall"){
      b.frame.focus={spellName:"wall of force",spellLevel:5,roundsCast:0};
      b.spellZone={name:"wall of force",tier:5,center:{q:0,r:2},wall:{shape:"sphere",radius:5},rounds:10,dc:14,entered:[]};
    }
    if(mode==="poor")pc.inventory[0].quantity=2;
    if(mode==="spent")b.frame.action=true;
    if(mode==="preview")b.rules.edition="2024";
    if(mode==="summon")b.summons={ids:[a.id],beast:"wolf",rounds:1};
    assert.ok(options().every(o=>!!o.reason),mode);
    const before=structuredClone(pc);
    assert.throws(()=>act(b,cast,1,pc),RangeError,mode);
    assert.deepEqual(pc,before,mode);
    assert.equal(a.currentHp,mode==="living"?1:0);
  }
});
test("the Inn shows the full value of indivisible stones and sends a normal cast retaining its recipient across retries",async t=>{
  const {b,a,pc,options}=revival();
  pc.inventory=[{name:"Diamond",value:"325 gp",quantity:1}];
  const option=options().find(o=>o.id==="revive:4:"+a.id);
  assert.match(option.label,/consumes 325 gp/);
  const sent=[];
  t.mock.method(globalThis,"fetch",async(_url,init)=>{
    if(!init.body)return Response.json({battle:{...b,salt:"road"}});
    sent.push(JSON.parse(init.body));
    if(sent.length===1)throw Error("Connection reset");
    return Response.json({battle:b,phase:"player",round:1,revision:1});
  });
  const link=await BattleLink.resume(pc.id,b.id);
  await link.run(1,{kind:"feature",id:option.id});
  assert.deepEqual(sent[0].command,{kind:"cast",spell:"Revivify",tier:4,target:a.id});
  assert.deepEqual(sent[0],sent[1]);
});

import {innMenu} from "../server/innFeatures.ts";
import {guardianChoices} from "../client/src/lib/innGuardianPicker.ts";
import {command} from "../shared/rulesEngine/battle.ts";
function guardianBattle(){
  const b=fixture();
  const pc={...cleric,level:9,subclass:"Life Domain",spells:{prepared:["Bless"],slotsUsed:{},slotsMax:{4:3,5:1}}};
  const terrain={...map,"3,-1":5,"4,0":5,"5,0":5,"5,1":5,"6,0":5,"7,0":5,"7,-1":5,"8,0":5};
  const cast={kind:"cast",spell:"Guardian of Faith",target:"ground",tier:4,center:{q:2,r:0},guardianDirection:0};
  const menu=()=>b.features=innMenu(pc,b,terrain);
  const invoke=(c=cast)=>advanceBattle(b,terrain,pc,c,()=>assert.fail("placement must never roll damage"));
  return {b,pc,terrain,cast,menu,invoke};
}
test("Guardian of Faith is a cleric 7 grant with a shared legal-placement picker for all usable slots",()=>{
  const {b,pc,menu,cast,invoke}=guardianBattle();
  assert.equal(lifeSpellSource({...pc,level:6},"Guardian of Faith","2014"),undefined);
  assert.equal(lifeSpellSource({...pc,level:7},"Guardian of Faith","2014"),"cleric");
  assert.equal(lifeSpellSource(pc,"Guardian of Faith","2024"),undefined);
  assert.ok(!withLifeSpells(pc,["Guardian of Faith"],"2014").includes("Guardian of Faith"));
  const choices=menu().filter(o=>o.id.startsWith("ward:guardian:"));
  assert.deepEqual(choices.map(o=>o.id),["ward:guardian:4","ward:guardian:5"]);
  assert.equal(choices.filter(o=>o.guardianChoices).length,1);
  for(const tier of [4,5]){
    const sites=guardianChoices(JSON.parse(JSON.stringify(b)),tier);
    assert.ok(sites.some(s=>s.center.q===6&&s.distance===30));
    assert.ok(sites.every(s=>s.distance<=30));
    const chosen=sites.find(s=>s.center.q===2&&s.center.r===0).directions.find(d=>d.command.guardianDirection===0);
    assert.deepEqual(command.parse(chosen.command),{...cast,tier});
    assert.equal(chosen.label,"3,0 and 3,-1");
  }
  assert.deepEqual(guardianChoices(b,6),[]);
  b.frame.focus={spellName:"bless",spellLevel:1,roundsCast:0};
  b.frame.conditions=[{...status("bless"),spellLevel:1}];
  const copy=JSON.parse(JSON.stringify({b,pc}));
  const receipt=invoke();
  assert.deepEqual(advanceBattle(copy.b,guardianBattle().terrain,copy.pc,cast,()=>1).events,receipt.events);
  assert.deepEqual(copy.b.guardians,b.guardians);
  assert.equal(b.frame.focus.spellName,"bless");
  assert.deepEqual(b.guardians,[{id:"guardian-battle-0",tier:4,dc:15,rounds:4800,dealt:0,
    cells:[{q:2,r:0},{q:3,r:0},{q:3,r:-1}]}]);
  assert.deepEqual(pc.spells.slotsUsed,{4:1});
  assert.ok(b.frame.action&&!b.frame.bonus);
  assert.equal(b.frame.enemies[0].currentHp,50);
});
test("Guardian placement validates all cells and the current sight line before spending a slot",()=>{
  for(const mode of ["sight","occupied","mount","dying","blocked","wall","range","silence","direction","targets","preview"]){
    const {b,pc,terrain,cast,invoke}=guardianBattle();
    if(mode==="sight")b.frame.conditions.push(status("blinded","foe"));
    if(mode==="occupied")b.frame.enemies[0].position={q:3,r:-1};
    if(mode==="mount")b.mount={hp:4,position:{q:3,r:0}};
    if(mode==="dying")Object.assign(companion(b),{currentHp:0,position:{q:3,r:0}});
    if(mode==="blocked")delete terrain["3,-1"];
    if(mode==="wall")b.sight={q:0,r:0,rows:[".#........"]};
    if(mode==="range"){cast.center={q:7,r:0};cast.guardianDirection=2;}
    if(mode==="silence")b.frame.conditions.push(status("silenced","foe"));
    if(mode==="direction")cast.guardianDirection=6;
    if(mode==="targets")cast.targets=["e"];
    if(mode==="preview")b.rules.edition="2024";
    assert.throws(()=>invoke(),RangeError,mode);
    assert.deepEqual(pc.spells.slotsUsed,{},mode);
    assert.ok(!b.guardians&&!b.frame.action,mode);
  }
});
test("a second Guardian cannot overlap the first and status retains each footprint and damage budget without slots",()=>{
  const {b,pc,menu,invoke,cast}=guardianBattle();
  invoke();
  b.guardians[0].dealt=20;
  b.frame.action=false;
  assert.throws(()=>invoke(),/open/);
  assert.deepEqual(pc.spells.slotsUsed,{4:1});
  invoke({...cast,center:{q:6,r:0},guardianDirection:0});
  assert.deepEqual(b.guardians.map(g=>g.id),["guardian-battle-0","guardian-battle-1"]);
  pc.spells.slotsUsed={4:3,5:1};
  const info=menu().filter(o=>o.id.startsWith("guardian-info:"));
  assert.equal(info.length,2);
  assert.match(info[0].label,/2,0 \/ 3,0 \/ 3,-1/);
  assert.match(info[0].reason,/20\/60/);
  assert.match(info[1].reason,/0\/60/);
});

import {lifeDrain} from "../server/lifeDrain.ts";
import {recordDrain} from "../server/drainLedger.ts";

function restorationFixture(){
  const b=fixture("wight");
  b.levels=[9];
  b.maxHp=141;
  b.frame.hp=45;
  b.drain={player:9};
  b.initiative.combatants[0].maxHp=141;
  const caster={...hero,class:"cleric",level:9,wis:18,spells:{prepared:["Greater Restoration"],slotsUsed:{}},
    inventory:[{name:"Diamond dust",value:"50 gp",quantity:2},{name:"Diamond",value:"100 gp",quantity:1}]};
  return {b,caster};
}

test("Greater Restoration removes one selected Life Drain, consumes diamond dust, and leaves current HP unchanged",()=>{
  const {b,caster}=restorationFixture(),r=createResolver(()=>1);
  lifeDrain(b,caster,"player","e",6,r);
  lifeDrain(b,caster,"player","e",4,r);
  assert.equal(b.maxHp,131);
  const selected={kind:"feature",id:"restore:greater:5:1:player"};
  const saved=JSON.parse(JSON.stringify(b));
  const loaded=structuredClone(caster);
  const original=advanceBattle(b,map,caster,selected,()=>assert.fail("No restoration roll"));
  const replay=advanceBattle(saved,map,loaded,selected,()=>assert.fail("No restoration roll"));
  assert.deepEqual(JSON.parse(JSON.stringify(original)),JSON.parse(JSON.stringify(replay)));
  assert.equal(b.maxHp,135);
  assert.equal(b.frame.hp,45);
  assert.equal(b.frame.action,true);
  assert.equal(b.drain.player,15);
  assert.deepEqual(recordDrain(b,{drain:{player:19}}),{player:15});
  assert.deepEqual(b.drainApplications.player,[{id:b.id+":0:0",amount:6}]);
  assert.equal(caster.inventory[0].quantity,0);
  assert.equal(caster.inventory[1].quantity,1);
  assert.deepEqual(caster.spells.slotsUsed,{5:1});
});

test("Greater Restoration checks its target, old saves, edition, prepared spell, and exact dust before spending",()=>{
  const cast={kind:"cast",spell:"Greater Restoration",tier:5,target:"player"};
  for(const invalid of ["legacy","wrong material","unprepared","preview","unknown effect","duplicate saved effects"]){
    const {b,caster}=restorationFixture();
    lifeDrain(b,caster,"player","e",4,createResolver(()=>1));
    if(invalid==="legacy")delete b.drainApplications;
    if(invalid==="duplicate saved effects")b.drainApplications.player.push({...b.drainApplications.player[0]});
    if(invalid==="wrong material")caster.inventory.shift();
    if(invalid==="unprepared")caster.spells.prepared=[];
    if(invalid==="preview")b.rules.edition="2024";
    const command=invalid==="unknown effect"?{...cast,restore:{id:"life_drain",name:"Life Drain",source:"0:99"}}:cast;
    const before=structuredClone(caster.inventory);
    assert.throws(()=>act(b,command,1,caster));
    assert.deepEqual(caster.inventory,before);
    assert.deepEqual(caster.spells.slotsUsed,{});
    assert.equal(b.frame.action,false);
  }
});

test("Greater Restoration can end one charm or petrification on a living ally, including at zero HP",()=>{
  for(const effect of ["charmed","petrified"]){
    const {b,caster}=restorationFixture();
    const recruit=companion(b),turn=b.initiative.combatants.find(t=>t.id===recruit.id);
    turn.maxHp=recruit.currentHp-6;
    recruit.currentHp=0;
    const deathSaves={stable:true,successes:3,failures:0};
    b.deathSaves={[recruit.id]:deathSaves};
    const charm={id:"charmed",name:"Charm Gaze",source:"inn-boss:Charm Gaze",duration:2};
    const stone={id:"petrified",name:"Petrified",source:"monster",duration:-1};
    recruit.conditions=[charm,stone];
    b.drain={[recruit.id]:6};
    b.drainApplications={[recruit.id]:[{id:"fixture:6",amount:6}]};
    const maxHp=turn.maxHp;
    const raw={kind:"cast",spell:"Greater Restoration",tier:5,target:recruit.id};
    assert.throws(()=>act(b,raw,1,caster),/eligible affliction/i);
    assert.deepEqual(caster.spells.slotsUsed,{});
    const index=effect==="charmed"?0:1;
    act(b,{kind:"feature",id:"restore:greater:5:affliction:"+index+":"+recruit.id},1,caster);
    assert.deepEqual(recruit.conditions,[effect==="charmed"?stone:charm]);
    assert.equal(turn.maxHp,maxHp);
    assert.equal(recruit.currentHp,0);
    assert.deepEqual(b.deathSaves[recruit.id],deathSaves);
    assert.deepEqual(caster.spells.slotsUsed,{5:1});
    assert.equal(caster.inventory[0].quantity,0);
  }
});

test("Greater Restoration restores a downed recruit's maximum HP without waking or stabilizing them",()=>{
  const {b,caster}=restorationFixture();
  const recruit=companion(b),turn=b.initiative.combatants.find(t=>t.id===recruit.id);
  turn.maxHp=recruit.currentHp-6;
  recruit.currentHp=0;
  const dying={stable:false,successes:1,failures:2};
  b.deathSaves={[recruit.id]:dying};
  b.drain={[recruit.id]:6};
  b.drainApplications={[recruit.id]:[{id:"fixture:6",amount:6}]};
  const prior=turn.maxHp;
  const cast={kind:"cast",spell:"Greater Restoration",tier:5,target:recruit.id};
  act(b,cast,1,caster);
  assert.equal(turn.maxHp,prior+6);
  assert.equal(recruit.currentHp,0);
  assert.deepEqual(b.deathSaves[recruit.id],dying);
  assert.deepEqual(b.drainApplications[recruit.id],[]);
});

import {care,careRequest} from "../server/innVitals.ts";
import {fieldRestorationOptions} from "../shared/rulesEngine/fieldRestoration.ts";
const fieldNow=1_500_000;
function fieldRemedies(){
  const {caster}=restorationFixture();
  caster.spells.prepared.push("Lesser Restoration");
  const npc=innParty(9)[0],id="companion-"+npc.id,clock={roster:{revision:2,ids:[npc.id]}};
  const member={hp:0,spent:2,wind:true,used:{},fallen:{stable:true,dead:false,failures:0,successes:0},wakeHours:2};
  const v={hp:20,spent:1,rest:"camp",song:6,allies:{[id]:member},drain:{player:8,[id]:5},
    drainApplications:{player:[{id:"old",amount:3},{id:"new",amount:4}],[id]:[{id:"npc",amount:5}]},
    venom:{[id]:fieldNow+35000,"companion-pip-nimblefingers":fieldNow+30000}};
  const options=fieldRestorationOptions(caster,v,clock,fieldNow);
  const apply=(action,edition="2014")=>care(caster,v,careRequest.parse({requestId:crypto.randomUUID(),edition,action}),
    ()=>assert.fail("No die expected"),fieldNow,clock.roster.ids);
  return {caster,v,options,apply,id,clock};
}
test("Field Greater Restoration selects the chosen effect and retains untracked reductions, HP and wake clocks",()=>{
  for(const drainId of ["new","npc"]){
    const {caster,v,options,apply,id}=fieldRemedies();
    const before=structuredClone(v);
    const result=apply(options.find(o=>o.action.drainId===drainId).action);
    assert.deepEqual(v,before);
    assert.deepEqual(result.vitals.allies,v.allies);
    assert.deepEqual(result.vitals.venom,v.venom);
    assert.equal(result.vitals.hp,v.hp);
    assert.equal(result.vitals.rest,undefined);
    assert.deepEqual(result.vitals.drain,drainId==="new"?{player:4,[id]:5}:{player:8});
    assert.deepEqual(result.vitals.drainApplications,drainId==="new"?
      {...v.drainApplications,player:[v.drainApplications.player[0]]}:{player:v.drainApplications.player});
    assert.equal(caster.inventory[0].quantity,0);
    assert.deepEqual(caster.spells.slotsUsed,{5:1});
  }
});
test("Field Lesser Restoration removes only the chosen recruit's spider venom without waking them",()=>{
  const {caster,v,options,apply,id}=fieldRemedies();
  const action=options.find(o=>o.action.venomUntil).action;
  assert.equal(action.target,id);
  const result=apply(action);
  assert.equal(result.updatedTravel,true);
  assert.deepEqual(result.vitals.venom,{"companion-pip-nimblefingers":fieldNow+30000});
  assert.deepEqual(result.vitals.allies,v.allies);
  assert.deepEqual(result.vitals.drainApplications,v.drainApplications);
  assert.deepEqual(caster.spells.slotsUsed,{2:1});
  assert.equal(caster.inventory[0].quantity,2);
});
test("Field cures reject stale effects, dismissed or dead targets, preview, paralysis and missing components before spending",()=>{
  for(const fail of ["clock","effect","dismissed","dead","preview","paralyzed","dust","wrong spell"]){
    const {caster,v,options,apply,id,clock}=fieldRemedies();
    const action=options.find(o=>fail==="clock"?o.action.venomUntil:o.action.drainId==="npc").action;
    if(fail==="clock")v.venom[id]++;
    if(fail==="effect")action.drainId="stale";
    if(fail==="dismissed")clock.roster.ids=[];
    if(fail==="dead")v.allies[id].fallen.dead=true;
    if(fail==="paralyzed")v.venom.player=fieldNow+1;
    if(fail==="dust")caster.inventory[0].quantity=1;
    if(fail==="wrong spell")action.spell="Lesser Restoration";
    const before=structuredClone({caster,v});
    assert.throws(()=>apply(action,fail==="preview"?"2024":"2014"),RangeError,fail);
    assert.deepEqual({caster,v},before);
  }
});
