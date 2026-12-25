// node --import tsx tests/innWitchBolt.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {advanceBattle} from "../server/battleEngine.ts";
import {INN_BOSSES} from "../shared/innBosses.ts";
const map={"0,0":5,"1,0":5,"2,0":5,"3,0":5,"0,1":5};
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
import {checkWitchBolt,zoneEnter,zoneStart} from "../server/spellZones.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {stopFocus} from "../server/battleSpells.ts";

const at=q=>({q,r:0});
const spell={kind:"cast",spell:"Witch Bolt",tier:3,target:"e"};
const again={kind:"moveZone",to:at(2)};
const pc=()=>({...hero,class:"wizard",int:18,spells:{known:["Witch Bolt"],slotsMax:{3:1},slotsUsed:{}}});
const roll=s=>s===20?12:3;
function linked(){
  const b=fixture(),caster=pc();
  b.frame.enemies[0].position=at(2);
  advanceBattle(b,map,caster,spell,roll);
  return {b,caster,f:b.frame,foe:b.frame.enemies[0],r:createResolver(roll)};
}

test("a hit links a single creature and only the initial attack benefits from a higher slot",()=>{
  const {b,caster,f,foe}=linked();
  assert.equal(foe.currentHp,41);
  assert.equal(f.focus?.spellName,"witch bolt");
  assert.equal(b.spellZone.target,"e");
  assert.throws(()=>act(b,again,1,caster),/action/);
  f.action=false;
  assert.throws(()=>act(b,{...again,to:at(1)},1,caster),/linked/);
  f.conditions.push(status("blinded"),status("silenced"));
  const events=act(b,again,5,caster);
  assert.equal(foe.currentHp,36);
  assert.ok(f.action&&f.focus);
  assert.ok(!events.some(e=>e.kind==="attack"||e.sides===20));
  assert.deepEqual(caster.spells.slotsUsed,{3:1});
});

test("a miss spends the slot and ends prior focus with no link, 2024 remains separate",()=>{
  const b=fixture(),caster=pc();
  b.frame.focus={spellName:"Bless",spellLevel:1,roundsCast:2};
  act(b,spell,1,caster);
  assert.ok(!b.frame.focus&&!b.spellZone&&b.frame.action);
  assert.equal(caster.spells.slotsUsed[3],1);
  const next=fixture();
  next.rules.edition="2024";
  assert.throws(()=>act(next,spell,4,pc()));
});

test("the connection follows the enemy and breaks immediately on distance or total cover",()=>{
  const {b,caster,f,foe,r}=linked();
  foe.position=at(6);
  zoneEnter(b,caster,r,foe.id,at(2));
  assert.deepEqual(b.spellZone.center,at(6));
  b.position=at(-1);
  zoneEnter(b,caster,r,"player",at(0));
  assert.ok(!f.focus&&!b.spellZone);
  b.position=at(0);
  zoneEnter(b,caster,r,"player",at(-1));
  assert.ok(!f.focus&&!b.spellZone);
  const other=linked();
  other.b.sight={q:0,r:0,rows:[".#."]};
  checkWitchBolt(other.b,other.r.events);
  assert.ok(!other.f.focus&&!other.b.spellZone);
});

test("normal actions end the connection, as do death, lost concentration and expiration",()=>{
  const {b,caster,f}=linked();
  f.action=false;
  act(b,"dash",1,caster);
  assert.ok(!f.focus&&!b.spellZone);
  const two=linked();
  two.foe.currentHp=1;
  two.f.action=false;
  act(two.b,again,3,two.caster);
  assert.ok(!two.f.focus&&!two.b.spellZone);
  const three=linked();
  stopFocus(three.b,three.caster.id);
  assert.ok(!three.f.focus&&!three.b.spellZone);
  const four=linked();
  for(let i=1;i<=10;i++){
    four.b.round++;
    zoneStart(four.b,four.caster,four.r,"player");
    assert.equal(!!four.f.focus,i<10);
  }
  assert.ok(!four.b.spellZone);
});
