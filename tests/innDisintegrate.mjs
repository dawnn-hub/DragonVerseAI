import test from "node:test";
import assert from "node:assert/strict";
import {advanceBattle} from "../server/battleEngine.ts";
import {observer,sees} from "../server/battleVision.ts";

const at=q=>({q,r:0});
const ray=(target="e",tier=6)=>({kind:"cast",spell:"Disintegrate",target,tier});
const sight={kind:"cast",spell:"See Invisibility",target:"player",tier:2};
const wall={kind:"cast",spell:"Wall of Force",target:"ground",center:at(3),tier:5};
function scene(template="goblin"){
  const pc={id:"pc",name:"Ava",class:"wizard",race:"human",level:15,str:12,dex:10,con:10,int:18,wis:12,cha:10,inventory:[],
    spells:{prepared:["Wall of Force","Dispel Magic","Disintegrate","See Invisibility"],slotsMax:{2:1,3:1,5:1,6:1,7:1},slotsUsed:{}}};
  const e={id:"e",position:at(1),conditions:[],currentHp:120,temporaryHp:0};
  const f={party:[],enemies:[e],conditions:[],hp:50,temp:0,bonus:false,action:false};
  const b={id:"b",phase:"player",revision:0,rules:{edition:"2014"},position:at(0),levels:[15],maxHp:50,
    slots:0,movement:0,frame:f,round:1,partyResources:{},
    monsters:[{id:"e",name:template,template,ac:12,maxHp:120}],
    initiative:{currentIndex:0,combatants:["player","e"].map((id,i)=>({id,name:id,maxHp:i?120:50,
      type:i?"enemy":"player",isActive:true,initiative:20-5*i}))}};
  const terrain=Object.fromEntries(Array.from({length:26},(_,q)=>[q+",0",5]));
  const cast=(c,face=1)=>advanceBattle(b,terrain,pc,c,n=>Math.min(face,n)).events;
  return {b,pc,f,e,cast};
}
test("Disintegrate applies 10d6 + 40 force, adds three dice per slot and allows a full save",()=>{
  const {cast,e,pc,f}=scene();
  cast(ray());
  assert.equal(e.currentHp,70);
  f.action=false;
  cast(ray("e",7));
  assert.equal(e.currentHp,17);
  assert.deepEqual(pc.spells.slotsUsed,{6:1,7:1});
  const saved=scene();
  saved.cast(ray(),20);
  assert.equal(saved.e.currentHp,120);
  assert.equal(saved.f.action,true);
});
test("only a lethal ray leaves dust and no regenerating troll or pending return",()=>{
  const {cast,b,e}=scene("troll");
  e.currentHp=50;
  const events=cast(ray());
  assert.equal(b.phase,"won");
  assert.equal(b.regeneration?.e,undefined);
  assert.ok(events.some(x=>x.message?.includes("dust")));
  assert.ok(!events.some(x=>x.message?.includes("pending")));
  const resisted=scene();
  resisted.b.monsters[0].resistances=["force"];
  resisted.e.currentHp=25;
  resisted.e.temporaryHp=1;
  assert.ok(!resisted.cast(ray()).some(x=>x.message?.includes("dust")));
  assert.equal(resisted.e.currentHp,1);
});
test("See Invisibility preserves focus and makes the wall targetable without opening a path through it",()=>{
  const {cast,b,e,pc}=scene();
  cast(wall);
  b.frame.action=false;
  assert.throws(()=>cast(ray("active-spell-zone")),/visible/);
  assert.equal(pc.spells.slotsUsed[6],undefined);
  cast(sight);
  assert.equal(b.frame.focus.spellName,"wall of force");
  assert.equal(b.frame.conditions.find(s=>s.id==="see_invisibility").duration,600);
  b.frame.action=false;
  assert.throws(()=>cast(ray()),/cover/i);
  cast(ray("active-spell-zone"));
  assert.equal(b.spellZone,undefined);
  assert.equal(b.frame.focus,undefined);
  assert.equal(e.currentHp,120);
  assert.equal(pc.spells.slotsUsed[6],1);
});
test("dispel and hidden creatures still matter with See Invisibility",()=>{
  const {cast,e,b,f}=scene();
  e.conditions=[{id:"greater_invisibility",source:e.id,name:"Greater Invisibility",duration:10}];
  assert.throws(()=>cast(ray()),/see/);
  cast(sight);
  assert.ok(sees(b,observer(b),e));
  e.conditions.push({id:"hidden",source:e.id,name:"Hidden",duration:10});
  assert.ok(!sees(b,observer(b),e));
  e.conditions.pop();
  f.action=false;
  cast({kind:"cast",spell:"Dispel Magic",tier:3,target:"player"});
  assert.ok(!sees(b,observer(b),e));
});
test("the ray cannot exceed 60 ft, bypass Counterspell or enable 2024",()=>{
  const far=scene();
  far.e.position=at(13);
  assert.throws(()=>far.cast(ray()),/range/);
  assert.deepEqual(far.pc.spells.slotsUsed,{});
  const counter=scene("mage");
  counter.cast(ray(),20);
  assert.equal(counter.e.currentHp,120);
  assert.ok(counter.b.spentReactions.includes("e"));
  assert.equal(counter.pc.spells.slotsUsed[6],1);
  const revised=scene();
  revised.b.rules.edition="2024";
  assert.throws(()=>revised.cast(ray()),/unavailable/);
});
test("an attuned Robe of Eyes sees the force wall, but losing attunement removes that option",()=>{
  const {cast,b,pc}=scene();
  b.sight={q:0,r:0,rows:["....................."]};
  pc.inventory=[{name:"Robe of Eyes",equipped:true,requiresAttunement:true,attuned:true}];
  cast({...wall,center:at(8)});
  assert.equal(b.sight.playerSeeInvisible,120);
  b.frame.action=false;
  pc.inventory[0].attuned=false;
  assert.throws(()=>cast(ray("active-spell-zone")),/visible/);
  assert.equal(pc.spells.slotsUsed[6],undefined);
  pc.inventory[0].attuned=true;
  cast(ray("active-spell-zone"));
  assert.equal(b.spellZone,undefined);
});
