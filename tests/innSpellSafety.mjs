// node --import tsx tests/innSpellSafety.mjs
import assert from "node:assert/strict";
import {resolvePlayerAction} from "../server/playerActions.ts";

function setup(edition="2014"){
  const hero={id:"pc",name:"Ava",class:"wizard",race:"human",level:12,int:18,inventory:[],
    spells:{prepared:["Cure Wounds","Healing Word","Mass Healing Word","Mass Cure Wounds","Hold Person",
      "Scorching Ray","Invisibility","Bless","Inflict Wounds","Blur"],
      cantripsKnown:["Poison Spray","Acid Splash","Chill Touch","Vicious Mockery","Fire Bolt"],
      slotsMax:{1:4,2:3,3:3,4:2,5:2,6:1},slotsUsed:{}}};
  const actor=(id,q,r)=>({id,position:{q,r},conditions:[],currentHp:80,temporaryHp:0});
  const ally=actor("ally",0,1),one=actor("one",3,0),two=actor("two",-4,0);
  const f={party:[ally],enemies:[one,two],conditions:[],hp:2,temp:0,bonus:false,action:false};
  const b={rules:{edition},position:{q:0,r:0},slots:0,frame:f,
    monsters:f.enemies.map(a=>({id:a.id,name:a.id,template:"goblin",ac:12,maxHp:80})),
    initiative:{combatants:["player","one","two","ally"].map(id=>({id,name:id,maxHp:100}))}};
  const cast=(spell,tier,target="one",die=()=>1,targets)=>resolvePlayerAction(b,hero,{kind:"cast",spell,tier,target,targets},die);
  return {hero,b,f,cast,one,two,ally};
}
const noRoll=()=>assert.fail("Rejected cast rolled dice");
const rolls=(events,sides)=>events.filter(e=>e.kind==="roll"&&e.sides===sides);
for(const [spell,tier,sides,legacy,modern] of [
  ["Cure Wounds",2,8,2,4],["Healing Word",3,4,3,6],
  ["Mass Healing Word",4,4,2,3],["Mass Cure Wounds",6,8,4,6]
]){
  for(const edition of ["2024","2014"]){
    const {hero,f,cast,ally}=setup(edition);
    const events=cast(spell,tier,"player"),count=edition==="2024"?modern:legacy;
    assert.deepEqual(rolls(events,sides).map(e=>e.faces.length),[count]);
    assert.equal(f.hp,2+count+4);
    if(spell.startsWith("Mass"))assert.equal(ally.currentHp,80+count+4);
    assert.deepEqual(hero.spells.slotsUsed,{[tier]:1});
    assert.equal(f.bonus,spell.endsWith("Word"));
  }
}
{
  const {hero,b,f,cast,one}=setup();
  f.focus={spellName:"bless",spellLevel:1,roundsCast:0};
  f.conditions=[{id:"bless",name:"Bless",source:hero.id,duration:8}];
  hero.spells.slotsUsed[3]=3;
  const before=structuredClone({hero,b});
  assert.throws(()=>cast("Hold Person",3,"one",noRoll),/exhausted/);
  assert.throws(()=>cast("Blur",2,"ally",noRoll),/caster/);
  assert.throws(()=>cast("Scorching Ray",2,"one",noRoll,["one","two","absent"]),/projectile/);
  assert.deepEqual({hero,b},before);
  cast("Hold Person",2,"one",s=>s);
  assert.equal(f.focus,undefined);
  assert.deepEqual(f.conditions,[]);
  assert.deepEqual(one.conditions,[]);
  assert.equal(hero.spells.slotsUsed[2],1);
}
for(const edition of ["2014","2024"]){
  const {cast,two,one}=setup(edition);
  cast("Hold Person",3);
  assert.equal(one.conditions[0].id,"hold_person");
  assert.equal(two.conditions.length,edition==="2024"?1:0);
}
for(const reason of ["cover","invisible","range","type"]){
  const {cast,b,one,two}=setup("2024");
  if(reason==="cover")b.sight={q:-4,r:0,rows:["..#....."]};
  if(reason==="invisible")two.conditions.push({id:"invisibility",duration:10,source:"enemy"});
  if(reason==="range")two.position.q=-13;
  if(reason==="type")b.monsters[1].template="wolf";
  const events=cast("Hold Person",3);
  assert.equal(rolls(events,20).length,1,reason);
  assert.equal(one.conditions[0].id,"hold_person");
  assert.ok(!two.conditions.some(c=>c.id==="hold_person"),reason);
}
{
  const {cast,f,hero}=setup();
  cast("Invisibility",2,"player");
  f.action=false;delete f.casts;
  const events=cast("Scorching Ray",2);
  assert.deepEqual(rolls(events,20).map(e=>e.faces.length),[2,1,1]);
  assert.equal(f.focus,undefined);
  assert.deepEqual(hero.spells.slotsUsed,{2:2});
}
{
  const {cast,f,ally}=setup();
  cast("Invisibility",2,"ally");
  f.action=false;delete f.casts;
  cast("Fire Bolt",0);
  assert.equal(f.focus.spellName,"invisibility");
  assert.equal(ally.conditions[0].id,"invisibility");
}
{
  const {one,cast}=setup("2024");
  one.position.q=1;
  const events=cast("Inflict Wounds",2,"one",s=>s===20?20:3);
  assert.ok(events.some(e=>e.kind==="save"));
  assert.equal(one.currentHp,76);
}
{
  const {cast,one,two}=setup("2024");
  two.position.q=4;
  const events=cast("Acid Splash",0);
  assert.equal(rolls(events,6).length,1);
  assert.equal(one.currentHp,77);
  assert.equal(two.currentHp,77);
}
{
  const {cast}=setup("2024");
  assert.throws(()=>cast("Chill Touch",0,"one",noRoll),/range/);
  assert.ok(cast("Poison Spray",0).some(e=>e.kind==="attack"));
}
console.log("Inn spell validation, edition-specific healing, saves, area effects and concentration passed");
