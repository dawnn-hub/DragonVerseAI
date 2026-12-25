import assert from "node:assert/strict";
import test from "node:test";
import {recipientOptions} from "../client/src/lib/innRecipients.ts";
import {advanceBattle} from "../server/battleEngine.ts";
import {observer,searchSense,sees} from "../server/battleVision.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {spellLight} from "../shared/rulesEngine/cover.ts";
import {dispel,dispelTargets} from "../server/dispel.ts";
import {carryEffects,enterEffects,enterFocus,leaveEffects} from "../server/innOngoing.ts";
import {mountActor} from "../server/mounted.ts";
import {enterSummons,leaveSummons} from "../server/summonTravel.ts";
import {care} from "../server/innVitals.ts";
import {hourMs} from "../shared/expedition.ts";

const at=(q,r=0)=>({q,r});
const recruit="companion-eldric-stormweaver";
const status=(id,source="fixture",duration=-1)=>({id,name:id,source,duration});
const cast=(target="player",tier=2)=>({kind:"cast",spell:"Darkvision",target,tier});
const noRoll=()=>assert.fail("Unexpected die");
const terrain=Object.fromEntries(Array.from({length:26},(_,q)=>[`${q},0`,5]));
function setup(){
  const hero={id:"pc",name:"Ava",class:"wizard",race:"human",level:5,str:10,dex:10,con:10,int:18,wis:12,cha:10,inventory:[],
    spells:{prepared:["Darkvision","Dispel Magic"],slotsMax:{1:4,2:3,3:2},slotsUsed:{}}};
  const ally={id:recruit,position:at(1),currentHp:24,temporaryHp:0,conditions:[status("stunned")]};
  const enemy={id:"e",position:at(12),currentHp:24,temporaryHp:0,conditions:[status("stunned")]};
  const b={id:"b",phase:"player",revision:0,rules:{edition:"2014",autoDodge:false,flanking:false},position:at(0),
    levels:[5],maxHp:22,slots:0,movement:0,round:1,partyResources:{},
    frame:{conditions:[],party:[ally],enemies:[enemy],hp:22,temp:0,bonus:false,action:false},
    sight:{q:0,r:0,rows:[".".repeat(26)],dark:{playerRange:0,lights:[]}},
    monsters:[{id:"e",name:"Goblin",template:"goblin",ac:12,maxHp:24}],
    initiative:{currentIndex:0,combatants:[
      {id:"player",name:hero.name,type:"player",isActive:true,maxHp:22,initiative:20},
      {id:recruit,name:"Eldric",type:"companion",isActive:true,maxHp:24,initiative:15},
      {id:"e",name:"Goblin",type:"enemy",isActive:true,maxHp:24,initiative:10}
    ]}};
  const run=(command,die=noRoll)=>advanceBattle(b,terrain,hero,command,die).events;
  return {hero,ally,enemy,b,run};
}

test("2014 Darkvision sees ordinary darkness at 60 feet, permits dim-light vision, and keeps focus",()=>{
  const {b,hero,enemy,run}=setup();
  b.frame.conditions=[{...status("bless",hero.id,10),spellLevel:1}];
  b.frame.focus={spellName:"bless",spellLevel:1,roundsCast:0};
  assert.equal(sees(b,observer(b),enemy),false);
  run(cast());
  assert.deepEqual(hero.spells.slotsUsed,{2:1});
  assert.equal(b.frame.action,true);
  assert.equal(b.frame.focus.spellName,"bless");
  assert.equal(b.frame.conditions.find(s=>s.id==="darkvision").duration,4800);
  assert.equal(sees(b,observer(b),enemy),true);
  assert.equal(searchSense(b,observer(b),enemy),"dim");
  assert.equal(sees(b,observer(b),{...enemy,position:at(13)}),false);
  assert.equal(spellLight(b).dark.playerRange,60);
  assert.equal(b.sight.dark.playerRange,0);
  b.sight.dark.lights=[{...enemy.position,radius:1,bright:0}];
  assert.equal(searchSense(b,observer(b),enemy),"clear");
  b.frame.focus={spellName:"darkness",spellLevel:2,roundsCast:0};
  b.spellZone={name:"darkness",center:at(6),tier:2,rounds:3};
  assert.equal(sees(b,observer(b),enemy),false);
});

test("Darkvision extends with Goggles of Night, preserves stronger darkvision and remains active on Wild Shape",()=>{
  const {b,hero,enemy,run}=setup();
  hero.inventory=[{name:"Goggles of Night",equipped:true}];
  run(cast());
  assert.equal(b.sight.dark.playerRange,60);
  assert.equal(spellLight(b).dark.playerRange,120);
  assert.equal(sees(b,observer(b),{...enemy,position:at(24)}),true);
  b.wild={form:"wolf"};
  assert.equal(spellLight(b).dark.playerRange,60);
  assert.equal(sees(b,observer(b),enemy),true);
  assert.equal(sees(b,observer(b),{...enemy,position:at(13)}),false);

  const drow=setup();
  drow.hero.race="drow";
  drow.run(cast());
  assert.equal(spellLight(drow.b).dark.playerRange,120);
});

test("Combat chooses one conscious recruit for Darkvision, uses their own vision, and recognizes Dispel Magic",()=>{
  const {b,hero,ally,enemy,run}=setup();
  const options=recipientOptions(b,cast());
  assert.deepEqual([options.single,options.max,options.range],[true,1,5]);
  assert.equal(options.recipients.find(a=>a.id===recruit).reason,"");
  run(cast(recruit,3));
  assert.equal(ally.conditions.find(s=>s.id==="darkvision").spellLevel,3);
  assert.equal(sees(b,ally,enemy),true);
  assert.equal(sees(b,observer(b),enemy),false);
  assert.deepEqual(dispelTargets(b,hero)[0].spells,["darkvision (level 3)"]);
  dispel(b,hero,recruit,3,"wizard",createResolver(noRoll));
  assert.equal(sees(b,ally,enemy),false);
  assert.equal(ally.conditions.some(s=>s.id==="stunned"),true);
});

test("Edition, recipient consent, obstructed touch, unprepared spell, and class level are checked before spending",()=>{
  for(const {change,command,error} of [
    {change:({b})=>b.rules.edition="2024",command:cast(),error:/unavailable/},
    {change:({ally})=>ally.conditions.push(status("unconscious")),command:cast(recruit),error:/willing/},
    {change:({ally})=>ally.position=at(2),command:cast(recruit),error:/range/},
    {change:({b})=>{
      b.frame.focus={spellName:"wall of force",spellLevel:5,roundsCast:0};
      b.spellZone={name:"wall of force",center:at(3),tier:5,rounds:8};
    },command:cast(recruit),error:/cover|path/i},
    {change:({hero})=>hero.spells.prepared=["Dispel Magic"],command:cast(),error:/known or prepared/},
    {change:({hero})=>hero.class="cleric",command:cast(),error:/class levels/},
    {change:({hero})=>hero.level=2,command:cast(),error:/class levels/},
    {change:()=>{},command:{...cast(),targets:["player",recruit]},error:/target/},
  ]){
    const fixture=setup(),{b,hero,run}=fixture;
    change(fixture);
    const before=structuredClone(b);
    assert.throws(()=>run(command),error);
    assert.deepEqual(b,before);
    assert.deepEqual(hero.spells.slotsUsed,{});
  }
});

test("Darkvision requires its components and Distant Spell extends the same single-target picker to 30 feet",()=>{
  const empty=setup();
  empty.hero.inventory=[{name:"Component Pouch",quantity:0}];
  assert.throws(()=>empty.run(cast()),/component/);
  empty.hero.inventory.push({name:"Agate",quantity:1});
  empty.run(cast());
  assert.equal(empty.hero.inventory.find(i=>i.name==="Agate").quantity,1);

  const distant=setup();
  distant.hero.class="sorcerer";
  distant.hero.classFeatures={metamagic:["Distant Spell"]};
  distant.b.effects={"arcane:metamagic":2};
  distant.ally.position=at(6);
  assert.equal(recipientOptions(distant.b,cast()).range,30);
  distant.run(cast(recruit));
  assert.equal(distant.ally.conditions.some(s=>s.id==="darkvision"),true);
  assert.deepEqual(distant.hero.spells.slotsUsed,{2:1});
});

test("Darkvision supports Extended Spell and exact partial expiry on one specific recruit after travel",()=>{
  const {b,hero,ally,run}=setup();
  hero.class="sorcerer";
  hero.classFeatures={metamagic:["Extended Spell"]};
  b.effects={"arcane:metamagic":3};
  run(cast(recruit));
  assert.equal(ally.conditions.find(s=>s.id==="darkvision").duration,9600);
  ally.conditions.find(s=>s.id==="darkvision").elapsedMs=875;
  const now=3000,until=now+16*hourMs-875;
  const ledger={hp:22,spent:0,ongoing:leaveEffects(b,hero,now)};
  assert.deepEqual(ledger.ongoing,[{id:"darkvision",spellLevel:2,until,targets:[recruit]}]);
  const next=setup(),effects=enterEffects(next.hero,JSON.parse(JSON.stringify(ledger)),now+325);
  next.b.frame.conditions.push(...effects);
  enterFocus(next.b,next.hero,effects);
  assert.equal(next.ally.conditions.find(s=>s.id==="darkvision").elapsedMs,1200);
  assert.equal(next.b.frame.conditions.some(s=>s.id==="darkvision"),false);
  next.b.frame.party=[];
  assert.deepEqual(leaveEffects(next.b,next.hero,now+500,ledger),ledger.ongoing);
  assert.deepEqual(enterEffects(next.hero,ledger,until),[]);
});

test("Darkvision can target a living mount or a conjured spirit and travels with that creature",()=>{
  const mounted=setup();
  mounted.hero.inventory=[{id:"horse",name:"Riding Horse",quantity:1}];
  mounted.run({kind:"mount",id:"horse"});
  assert.equal(recipientOptions(mounted.b,cast()).recipients.find(a=>a.id==="inn-mount").reason,"");
  mounted.run(cast("inn-mount"));
  assert.equal(sees(mounted.b,mountActor(mounted.b),mounted.enemy),true);
  const mountEffects=leaveEffects(mounted.b,mounted.hero,1000);
  assert.deepEqual(mountEffects,[{id:"darkvision",spellLevel:2,until:1000+8*hourMs,targets:["mount:horse"]}]);
  const resumed=setup();
  resumed.hero.inventory=mounted.hero.inventory;
  const effects=enterEffects(resumed.hero,{hp:22,spent:0,ongoing:mountEffects},1200);
  resumed.b.frame.conditions.push(...effects);
  enterFocus(resumed.b,resumed.hero,effects);
  resumed.run({kind:"mount",id:"horse"});
  assert.equal(mountActor(resumed.b).conditions.find(s=>s.id==="darkvision").elapsedMs,200);

  const spirits=setup();
  spirits.hero.class="druid";
  spirits.hero.spells.prepared.push("Conjure Animals");
  const {b,hero,run}=spirits;
  b.sight.dark.lights=[{...at(2),radius:2,bright:2}];
  b.frame.party=[];
  b.initiative.combatants=b.initiative.combatants.filter(a=>a.id!==recruit);
  run({kind:"cast",spell:"Conjure Animals",tier:3,target:"ground",center:at(1),beast:"brown_bear"},()=>8);
  b.frame.action=false;
  delete b.frame.casts;
  const target=b.frame.party.find(a=>a.position.q===1);
  assert.ok(target);
  assert.equal(recipientOptions(b,cast()).recipients.find(a=>a.id===target.id).reason,"");
  run(cast(target.id));
  assert.equal(b.frame.focus.spellName,"conjure animals");
  assert.equal(b.frame.conditions.some(s=>s.id==="darkvision"),false);
  const pack=leaveSummons(b,2000,hero.id);
  const next=setup();
  const entry=createResolver(()=>8);
  enterSummons(next.b,terrain,pack,2300,entry,undefined,hero.id);
  assert.equal(entry.events.filter(e=>e.kind==="roll").length,1);
  assert.equal(next.b.frame.party.find(a=>a.id===target.id).conditions.find(s=>s.id==="darkvision").elapsedMs,300);
  assert.equal(next.b.frame.party.filter(a=>a.conditions.some(s=>s.id==="darkvision")).length,1);
});

test("Overlapping Darkvision castings persist separately but never add ranges",()=>{
  const {b,hero,run}=setup();
  hero.class="sorcerer";
  hero.classFeatures={metamagic:["Extended Spell"]};
  b.effects={"arcane:metamagic":3};
  run(cast("player",3));
  b.frame.action=false;
  delete b.frame.casts;
  run(cast());
  assert.equal(spellLight(b).dark.playerRange,60);
  const now=1000;
  const saved={hp:22,spent:0,ongoing:leaveEffects(b,hero,now)};
  assert.deepEqual(saved.ongoing.map(s=>[s.spellLevel,s.until]),[[3,now+16*hourMs],[2,now+8*hourMs]]);
  assert.deepEqual(enterEffects(hero,saved,now+8*hourMs).map(s=>s.spellLevel),[3]);
  assert.deepEqual(enterEffects(hero,saved,now+16*hourMs),[]);
});

test("Field Darkvision is available at full health, pays once, and preserves unrelated travel effects",()=>{
  const {hero}=setup();
  const now=3000;
  const oldEffect={id:"protection_from_poison",spellLevel:2,until:now+hourMs,targets:[recruit]};
  const prior={hp:22,spent:0,ongoing:[oldEffect]};
  const input={edition:"2014",requestId:crypto.randomUUID(),action:{kind:"cast",spell:"Darkvision",tier:2}};
  const receipt=care(hero,prior,input,noRoll,now);
  assert.deepEqual(hero.spells.slotsUsed,{2:1});
  assert.deepEqual(receipt.vitals.ongoing,[oldEffect,{id:"darkvision",spellLevel:2,until:now+8*hourMs}]);
  assert.equal(receipt.updatedTravel,true);
  const refresh={...receipt.vitals};
  carryEffects(refresh,receipt.vitals,hero,now+hourMs);
  assert.deepEqual(refresh.ongoing,[{id:"darkvision",spellLevel:2,until:now+8*hourMs}]);
  assert.throws(()=>care(hero,prior,{...input,edition:"2024"},noRoll,now),/2014/);
});

test("successful field casting closes the short-rest dice and song, but invalid casts do not",()=>{
  const {hero}=setup();
  const now=5*hourMs;
  const camp={hp:1,spent:0,rest:"camp",song:6};
  const input={edition:"2014",action:{kind:"cast",spell:"Darkvision",tier:2}};
  const spend={edition:"2014",action:{kind:"die",sides:6,rest:"camp",expected:0}};
  assert.throws(()=>care(hero,camp,{...input,action:{...input.action,tier:1}},noRoll,now),/spell slot/i);
  assert.deepEqual(hero.spells.slotsUsed,{});
  assert.equal(care(hero,camp,spend,()=>3,now).vitals.spent,1);
  const receipt=care(hero,camp,input,noRoll,now);
  assert.equal(receipt.vitals.rest,undefined);
  assert.equal(receipt.vitals.song,undefined);
  assert.equal(receipt.vitals.spent,0);
  assert.throws(()=>care(hero,receipt.vitals,spend,noRoll,now),/Hit Die unavailable/);
  assert.equal(camp.rest,"camp");
});
