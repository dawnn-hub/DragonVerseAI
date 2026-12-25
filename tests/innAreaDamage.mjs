// node --import tsx tests/innAreaDamage.mjs
import assert from "node:assert/strict";
import {resolvePlayerAction} from "../server/playerActions.ts";

function setup(edition="2014"){
  const hero={id:"pc",name:"Ava",class:"wizard",race:"human",level:9,int:18,con:10,dex:10,inventory:[],
    spells:{prepared:["Fireball","Thunderwave","Burning Hands","Shatter"],cantripsKnown:["Word of Radiance","Thunderclap"],
      slotsMax:{1:4,2:3,3:3},slotsUsed:{}}};
  const actor=(id,q,r)=>({id,position:{q,r},conditions:[],currentHp:50,temporaryHp:0});
  const ally=actor("companion-thrain-ironforge",2,1),enemy=actor("enemy",3,0);
  const f={party:[ally],enemies:[enemy],conditions:[],hp:50,temp:0,bonus:false,action:false};
  const b={rules:{edition},position:{q:0,r:0},levels:[9],maxHp:50,slots:0,frame:f,
    monsters:[{id:"enemy",name:"Goblin",template:"goblin",ac:12,maxHp:50}],
    initiative:{combatants:["player","enemy",ally.id].map(id=>({id,name:id,maxHp:50}))}};
  const cast=(spell="Fireball",tier=3,saves=[],terrain)=>resolvePlayerAction(b,hero,
    {kind:"cast",spell,tier,target:"enemy"},s=>s===20?saves.shift()??1:3,terrain);
  return {b,hero,f,ally,enemy,cast};
}
{
  const {hero,f,ally,enemy,cast}=setup();
  hero.race="Tiefling";
  f.temp=4;ally.temporaryHp=2;
  f.focus={spellName:"blur",spellLevel:2,roundsCast:0};
  f.conditions.push({id:"blur",duration:2,source:hero.id,name:"Blur"});
  const events=cast("Fireball",3,[1,20,1,1]);
  assert.deepEqual(events.filter(e=>e.kind==="roll"&&e.sides===6).map(e=>e.faces.length),[8]);
  assert.equal(events.filter(e=>e.kind==="roll"&&e.sides===20).length,4);
  assert.equal(enemy.currentHp,26);
  assert.equal(ally.currentHp,40);
  assert.equal(f.hp,42);
  assert.equal(ally.temporaryHp+f.temp,0);
  assert.equal(f.focus,undefined);
  assert.equal(f.conditions.some(s=>s.id==="blur"),false);
}
{
  const {b,f,ally,cast}=setup();
  f.hp=1;ally.currentHp=0;
  b.deathSaves={[ally.id]:{stable:true,successes:3,failures:0}};
  const events=cast();
  assert.equal(f.hp,0);
  assert.equal(b.deathSaves.player.dead,false);
  assert.equal(b.deathSaves[ally.id].failures,1);
  assert.equal(b.deathSaves[ally.id].stable,false);
  assert.equal(events.filter(e=>e.kind==="roll"&&e.sides===20).length,2);
}
for(const save of [1,20]){
  const {ally,cast}=setup();
  ally.id="companion-pip-nimblefingers";
  const events=cast("Fireball",3,save===1?[1,1,1,20]:[1,20,20]);
  assert.equal(ally.currentHp,save===1?38:50);
  if(save===1)assert.ok(events.some(e=>e.kind==="roll"&&e.reroll?.from===1&&e.reroll?.to===1));
}
for(const [name,tier,expected] of [["Thunderwave",1,44],["Word of Radiance",0,50],["Thunderclap",0,44]]){
  const {f,ally,enemy,cast}=setup();
  ally.position={q:0,r:1};enemy.position={q:1,r:0};
  cast(name,tier);
  assert.equal(f.hp,50);
  assert.equal(ally.currentHp,expected);
}
{
  const {ally,f,cast}=setup();
  ally.position={q:-2,r:0};
  cast("Shatter",2);
  assert.equal(f.hp,50);
  assert.equal(ally.currentHp,50);
}
{
  const {ally,f,cast}=setup("2024");
  cast();
  assert.equal(f.hp,50);
  assert.equal(ally.currentHp,50);
}
for(const [spell,tier,expected] of [["Shatter",2,50],["Fireball",3,26]]){
  const {b,ally,cast}=setup();
  b.sight={q:0,r:0,rows:["....#..","......."]};
  ally.position={q:5,r:0};
  cast(spell,tier);
  assert.equal(ally.currentHp,expected);
}
// The near face points toward the selected target. Test the far edge,
// behind the caster, beyond the side face, and a rotated aim.
for(const [aim,position,expected] of [
  [[3,0],[2,0],44],[[3,0],[-1,0],50],[[3,0],[0,2],50],[[0,-3],[0,-2],44]
]){
  const {ally,enemy,f,cast}=setup();
  enemy.position={q:aim[0],r:aim[1]};
  ally.position={q:position[0],r:position[1]};
  cast("Thunderwave",1);
  assert.equal(enemy.currentHp,44);
  assert.equal(ally.currentHp,expected);
  assert.equal(f.hp,50);
}
// Outer targets move first, including companions. A creature that saves
// occupies its space and blocks any creature directly behind it.
for(const [saves,edge,near,far] of [
  [[1,1],4,3,4], [[1,20],4,1,2], [[20,1],4,1,4], [[1,1],3,2,3], [[1,1],2,1,2]
]){
  const {enemy,ally,cast}=setup();
  enemy.position={q:1,r:0};ally.position={q:2,r:0};
  const terrain=Object.fromEntries(Array.from({length:edge},(_,i)=>[(i+1)+",0",10]));
  const failed=saves.filter(x=>x===1).length;
  const events=cast("Thunderwave",1,saves,terrain);
  assert.deepEqual(enemy.position,{q:near,r:0});
  assert.deepEqual(ally.position,{q:far,r:0});
  assert.equal(events.filter(e=>e.kind==="effect"&&e.message.includes("Thunderwave · ")).length,failed);
}
{
  const {enemy,ally,cast}=setup();
  ally.position={q:-1,r:0};enemy.position={q:1,r:1};
  cast("Thunderwave",1,[1],{"2,1":5,"1,2":5,"2,2":5});
  assert.deepEqual(enemy.position,{q:2,r:2});
  assert.deepEqual(ally.position,{q:-1,r:0});
}
{
  const {enemy,ally,cast}=setup();
  enemy.position={q:1,r:0};ally.position={q:-1,r:0};
  cast("Thunderwave",1,[1],{"3,0":5,"1,1":5});
  assert.deepEqual(enemy.position,{q:1,r:0});
}
{
  const {enemy,cast}=setup("2024");
  enemy.position={q:1,r:0};
  cast("Thunderwave",1,[1],{"2,0":5,"3,0":5});
  assert.deepEqual(enemy.position,{q:1,r:0});
}
console.log("2014 area damage, shared rolls, concentration, defense, death saves and selective spells passed");
