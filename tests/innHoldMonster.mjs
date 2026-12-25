// node --import tsx tests/innHoldMonster.mjs
import assert from "node:assert/strict";
import {resolvePlayerAction} from "../server/playerActions.ts";
import {runActor} from "../server/actorTurns.ts";
import {stopFocus} from "../server/battleSpells.ts";
import {readySpell,releaseSpell,canRelease} from "../server/readiedSpell.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";

const noDie=()=>assert.fail("Invalid cast consumed dice");
function setup(edition="2014"){
  const hero={id:"pc",name:"Ava",race:"human",class:"wizard",level:13,int:20,inventory:[],
    spells:{prepared:["Hold Monster","Hold Person"],slotsMax:{2:3,5:2,6:1,7:1},slotsUsed:{}}};
  const foes=["wolf","goblin","zombie","owlbear","fire_elemental"].map((id,i)=>({
    id,position:{q:4+i,r:0},conditions:[],currentHp:40,temporaryHp:0}));
  const f={enemies:foes,party:[],conditions:[],hp:50,temp:0,bonus:false,action:false};
  const b={rules:{edition},phase:"player",round:1,position:{q:0,r:0},levels:[13],frame:f,slots:0,maxHp:50,
    monsters:foes.map(({id})=>({id,name:id,template:id,ac:12,maxHp:40})),
    initiative:{currentIndex:0,combatants:["player",...foes.map(a=>a.id)].map(id=>({
      id,type:id==="player"?"player":"enemy",name:id,maxHp:40,isActive:true}))}};
  const cast=(tier,targets,die=()=>1,spell="Hold Monster")=>resolvePlayerAction(b,hero,
    {kind:"cast",spell,tier,target:targets?.[0]??"wolf",targets},die);
  return {hero,b,f,cast,foes};
}
{
  const {hero,b,f,cast,foes:[wolf,goblin,zombie,owlbear]}=setup();
  cast(7);
  assert.deepEqual(hero.spells.slotsUsed,{7:1});
  assert.equal(f.focus.spellName,"hold monster");
  for(const a of [wolf,goblin,owlbear]){
    const [held]=a.conditions;
    assert.equal(held.id,"hold_person");
    assert.equal(held.name,"hold monster");
    assert.equal(held.saveDC,18);
    assert.equal(held.saveType,"wis");
    assert.equal(held.spellLevel,7);
    assert.equal(held.duration,10);
  }
  assert.deepEqual(zombie.conditions,[]);
  const r=createResolver(()=>14);
  const hit=r.attack({actor:"Ava",weapon:"Dagger",target:"wolf",mods:[],ac:12,
    attacker:[],defender:wolf.conditions,close:true});
  assert.equal(hit.critical,true);
  assert.equal(hit.mode,"high");
  assert.equal(r.save("Wolf","dex",5,10,wolf.conditions),false);
  stopFocus(b,hero.id);
  assert.ok(f.enemies.every(a=>!a.conditions.length));
}
for(const [tier,targets] of [[5,["zombie"]],[6,["wolf","zombie"]],[6,["wolf","wolf"]],
  [5,["wolf","goblin"]],[6,["wolf","unknown"]],[7,["wolf","goblin","owlbear"]]]){
  const {b,hero,cast,foes}=setup();
  // Two secondary picks are each close to the primary but too far apart.
  foes[1].position.q=-1;foes[3].position.q=10;
  const before=structuredClone({b,hero});
  assert.throws(()=>cast(tier,targets,noDie),RangeError);
  assert.deepEqual({b,hero},before);
}
for(const reason of ["far","dark","invisible","cover"]){
  const {cast,b,foes:[wolf]}=setup();
  if(reason==="far")wolf.position.q=19;
  if(reason==="dark"){
    // Place the wolf just beyond the Fire Elemental's 60-foot light.
    b.frame.enemies.find(a=>a.id==="fire_elemental").position.q=wolf.position.q+13;
    b.sight={q:0,r:0,rows:[".".repeat(18)],dark:{playerRange:5,lights:[]}};
  }
  if(reason==="invisible")wolf.conditions.push({id:"invisibility",duration:4,source:wolf.id});
  if(reason==="cover")b.sight={q:0,r:0,rows:["..#......"]};
  assert.throws(()=>cast(5,["wolf"],noDie),RangeError);
}
{
  const {cast,f,foes:[wolf]}=setup();
  wolf.position.q=18;
  cast(5,["wolf"],()=>20);
  assert.equal(f.focus,undefined);
  assert.deepEqual(wolf.conditions,[]);
}
{
  const {cast,hero,f}=setup();
  cast(5,["fire_elemental"],noDie);
  assert.equal(f.focus,undefined);
  assert.deepEqual(hero.spells.slotsUsed,{5:1});
}
{
  const {cast,hero,b,f,foes:[wolf,goblin]}=setup();
  cast(6,["wolf","goblin"]);
  goblin.conditions.push({id:"surprised",name:"Surprised",duration:1,source:"opening"});
  b.phase="others";
  b.initiative.currentIndex=1;
  for(const a of [wolf,goblin]){
    const trace=runActor(b,{},hero,{kind:"advance"},()=>20);
    assert.ok(trace.some(e=>e.kind==="save"));
    assert.ok(!trace.some(e=>e.kind==="attack"));
    assert.deepEqual(a.conditions,[]);
    if(a===wolf)assert.equal(f.focus.spellName,"hold monster");
  }
  assert.equal(f.focus,undefined);
}
{
  const {hero,b,f,foes:[wolf,goblin]}=setup();
  const r=createResolver(()=>1);
  readySpell(hero,b,"Hold Monster",6,90,r);
  assert.equal(canRelease(b,"zombie"),false);
  assert.equal(canRelease(b,"wolf"),true);
  releaseSpell(hero,b,"wolf",r);
  assert.equal(wolf.conditions.length,1);
  assert.deepEqual(goblin.conditions,[]);
  assert.equal(f.focus.spellName,"hold monster");
  assert.deepEqual(hero.spells.slotsUsed,{6:1});
}
{
  assert.throws(()=>setup().cast(2,["wolf"],noDie,"Hold Person"),/humanoid/);
  assert.throws(()=>setup("2024").cast(5,["wolf"],noDie),RangeError);
}
console.log("2014 Hold Monster targeting, paralysis, upcasting, readied release, Wisdom saves and concentration passed");
