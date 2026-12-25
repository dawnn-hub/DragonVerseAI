import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
import {thunderwavePush} from "../server/areaDamage.ts";
import {fireFormStep} from "../server/fireForm.ts";
import {innParty} from "../shared/innParty.ts";
import {openWater,sightMap,traceCover} from "../shared/rulesEngine/cover.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";

const pc={id:"pc",name:"Adventurer",race:"human",level:8,class:"fighter",str:18,dex:12,con:12,int:10,wis:10,cha:10};
const point=q=>({q,r:0});
const face=(n)=>Math.min(n,4);
const waterDamage=events=>events.filter(e=>e.message==="Water Susceptibility = 1");
const ground={"0,0":5,"3,0":5,"4,0":5};

function encounter({edition="2014",template="fire_elemental",start=4,rows=[".~~.."],hp=50}={}){
  const enemy={id:"e",position:point(start),conditions:[],currentHp:hp,temporaryHp:0};
  const name=template==="fire_elemental"?"Fire Elemental":"Owlbear";
  const b={id:"water-test",revision:0,phase:"player",round:1,rules:{edition,flanking:false},levels:[8],
    position:point(0),movement:0,slots:0,maxHp:100,
    monsters:[{id:enemy.id,template,name,ac:13,maxHp:50,resistances:[],immunities:["fire"],vulnerabilities:["cold"]}],
    initiative:{currentIndex:0,combatants:[{id:"player",type:"player",name:pc.name,initiative:20,isActive:true},
      {id:enemy.id,type:"enemy",name,initiative:8,isActive:true}]},partyResources:{},
    sight:{q:0,r:0,rows},frame:{hp:100,temp:0,action:false,bonus:false,conditions:[],party:[],enemies:[enemy]}};
  return {b,enemy};
}
const act=(b,cmd,terrain=ground,hero=pc,die=face)=>
  advanceBattle(b,terrain,hero,typeof cmd==="string"?{kind:cmd}:cmd,die).events;
function ally(b,q){
  const npc=innParty(pc.level).find(npc=>npc.class==="Fighter");
  const a={id:"companion-"+npc.id,position:point(q),currentHp:npc.maxHp,temporaryHp:0,conditions:[]};
  b.frame.party.push(a);
  b.initiative.combatants.push({id:a.id,type:"companion",initiative:-1,name:npc.name,isActive:true});
  return a;
}

test("water and bridges are recorded separately without adding cover",()=>{
  const origin={q:5,r:3};
  const make=(q,object,isWater,isWalkable=!isWater)=>({q:q+origin.q,r:origin.r,object,isWater,isWalkable});
  const sight=sightMap([make(0,"none",false),make(1,"none",true),make(2,"bridge",true,true),make(3,"none",false)],origin);
  assert.deepEqual(sight.rows,[".~.."]);
  assert.ok(openWater(sight,point(1)));
  assert.ok(!openWater(sight,point(2)));
  assert.equal(traceCover(sight,point(0),point(3)),0);
});

test("a Fire Elemental can swim through water in 2014, pays swimming cost and only loses 1 HP per wet edge",()=>{
  for(const {edition,template,slow,q,damage} of [
    {edition:"2014",q:0,damage:2},
    {edition:"2014",slow:true,q:1,damage:2},
    {edition:"2024",q:4,damage:0},
    {edition:"2014",template:"owlbear",q:4,damage:0},
  ]){
    const {b,enemy}=encounter({edition,template,start:4});
    if(slow)enemy.conditions.push({id:"slow",name:"Slow",source:pc.id,duration:3});
    act(b,"end");
    const trace=act(b,"advance");
    assert.equal(enemy.position.q,q);
    assert.equal(waterDamage(trace).length,damage);
    assert.equal(enemy.currentHp,50-damage);
    assert.ok(!trace.some(e=>e.kind==="roll"&&e.name?.includes("Water Susceptibility")));
  }
});

test("open water is never used when a dry route reaches melee",()=>{
  const {b,enemy}=encounter({start:3,rows:[".~~.","...."]});
  const lane={...ground,"0,1":5,"1,1":5,"2,1":5,"3,1":5};
  act(b,"end",lane);
  const trace=act(b,"advance",lane);
  assert.equal(enemy.position.q,0);
  assert.equal(enemy.currentHp,50);
  assert.equal(waterDamage(trace).length,0);
});

test("swimming still costs an extra five feet in each difficult hex",()=>{
  const {b,enemy}=encounter({start:3});
  enemy.conditions.push({id:"slow",name:"Slow",source:pc.id,duration:3});
  b.iceStorms=[{caster:"player",center:point(1),round:b.round}];
  act(b,"end");
  const trace=act(b,"advance");
  assert.equal(waterDamage(trace).length,1);
  assert.equal(enemy.position.q,2);
});

test("water steps settle once on either side of a saved readied interruption",()=>{
  const {b}=encounter();
  const archer={...pc,inventory:[{name:"Longbow",type:"weapon",equipped:true},{name:"Arrows",type:"ammo",quantity:10}]};
  act(b,{kind:"ready",range:10},ground,archer);
  act(b,"end",ground,archer);
  const first=act(b,"advance",ground,archer);
  assert.ok(b.opportunity?.readied);
  assert.equal(b.frame.enemies[0].position.q,2);
  assert.equal(b.opportunity.movementSpent,15);
  assert.equal(waterDamage(first).length,1);
  const saved=JSON.parse(JSON.stringify(b));
  const pass={kind:"opportunity",choice:"pass"};
  const resumed=act(saved,pass,ground,archer);
  assert.deepEqual(resumed,act(b,pass,ground,archer));
  assert.equal(waterDamage(resumed).length,1);
  assert.equal(saved.frame.enemies[0].currentHp,48);
  assert.equal(saved.frame.enemies[0].position.q,0);
  assert.deepEqual(JSON.parse(JSON.stringify(saved)),JSON.parse(JSON.stringify(b)));
});

test("a Fire Elemental declines a lethal swim and cannot cross a water edge sealed by Wall of Force",()=>{
  const low=encounter({start:3,hp:2});
  act(low.b,"end");
  assert.equal(waterDamage(act(low.b,"advance")).length,0);
  assert.equal(low.enemy.currentHp,2);

  const wall=b=>{
    b.frame.focus={spellName:"wall of force",spellLevel:5,roundsCast:0};
    b.spellZone={name:"wall of force",center:b.position,wall:{shape:"sphere",radius:5},
      tier:5,rounds:10,dc:15,entered:[]};
  };
  const walker=encounter({start:3,rows:["..~."]});
  wall(walker.b);
  act(walker.b,"end");
  const trace=act(walker.b,"advance");
  assert.equal(waterDamage(trace).length,0);
  assert.equal(walker.enemy.position.q,3);

  const pushed=encounter({start:1,rows:["..~."]});
  wall(pushed.b);
  const r=createResolver(()=>assert.fail("Blocked movement needs no dice"),pushed.b.rules);
  thunderwavePush(pushed.b,{"0,0":5,"1,0":5},new Set([pushed.enemy.id]),r,pc);
  assert.equal(pushed.enemy.position.q,1);
  assert.equal(waterDamage(r.events).length,0);
});

test("forced movement can push a Fire Elemental into water and stops immediately when the cold is fatal",()=>{
  const {b,enemy}=encounter({start:1,hp:1,rows:["..~."]});
  const result=act(b,{kind:"shove",mode:"push",target:enemy.id},{"0,0":5,"1,0":5},pc,n=>n);
  assert.equal(waterDamage(result).length,1);
  assert.equal(enemy.currentHp,0);
  assert.equal(enemy.position.q,2);
  const {b:blast,enemy:target}=encounter({start:1,hp:1,rows:["..~~"]});
  const r=createResolver(face,blast.rules);
  thunderwavePush(blast,{"0,0":5,"1,0":5},new Set([target.id]),r,pc);
  assert.equal(waterDamage(r.events).length,1);
  assert.equal(target.position.q,2);
  assert.equal(target.currentHp,0);
});

test("forced sharing applies Fire Form once per affected ally, but never to an allied monster",()=>{
  const {b,enemy}=encounter({start:1,rows:["...."]});
  const companion=ally(b,2);
  const floor={"0,0":5,"1,0":5,"2,0":5,"3,0":5};
  const r=createResolver(face,b.rules);
  thunderwavePush(b,floor,new Set([enemy.id]),r,pc);
  assert.equal(enemy.position.q,3);
  assert.equal(r.events.filter(e=>e.name==="Fire Form · entry").length,1);
  assert.ok(b.burning.includes(companion.id));
  enemy.position=point(1);
  thunderwavePush(b,floor,new Set([enemy.id]),r,pc);
  assert.equal(r.events.filter(e=>e.name==="Fire Form · entry").length,1);

  enemy.position=point(1);
  b.frame.enemies.push({id:"blocker",position:point(2),currentHp:2,temporaryHp:0,conditions:[]});
  thunderwavePush(b,floor,new Set([enemy.id]),r,pc);
  assert.equal(enemy.position.q,1);
});

test("same-hex status changes and dry placements retain HP and temporary HP",()=>{
  const {b,enemy}=encounter({start:1});
  enemy.temporaryHp=3;
  const r=createResolver(()=>assert.fail("Water damage has no die"),b.rules);
  fireFormStep(b,pc,enemy,point(1),r);
  assert.equal(enemy.temporaryHp,3);
  fireFormStep(b,pc,enemy,point(2),r);
  assert.equal(enemy.temporaryHp,2);
  assert.equal(enemy.currentHp,50);
  assert.equal(waterDamage(r.events).length,1);
});
