// node --import tsx tests/innEnemyCasting.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {advanceBattle} from "../server/battleEngine.ts";
import {monsterDamage} from "../server/monsterDamage.ts";
import {escapeDestination,planEnemySpell} from "../server/enemySpells.ts";
import {enemyCast,enemyCounter,mageShield,guardTiers} from "../server/counterspell.ts";
import {createResolver} from "../shared/rulesEngine/resolution.ts";
import {sees,observer} from "../server/battleVision.ts";
import {castZone} from "../server/spellZones.ts";
import {scoutFeature,detectHidden} from "../server/scoutFeatures.ts";

function setup(round=2){
  const pc={id:"pc",name:"Aria",race:"human",level:8,class:"wizard",str:10,dex:12,con:12,int:18,wis:10,cha:10,
    inventory:[],spells:{prepared:["Counterspell","Shield"],slotsMax:{1:1,3:2,4:1},slotsUsed:{}}};
  const actor=(id,q)=>({id,position:{q,r:0},conditions:[],currentHp:40,temporaryHp:0});
  const mage=actor("mage-id",7),ally=actor("companion-thrain-ironforge",1);
  const b={id:"battle",revision:0,round,phase:"others",rules:{edition:"2014",autoDodge:false,flanking:false},
    levels:[8,8],position:{q:0,r:0},movement:0,slots:0,maxHp:50,monsters:[{id:mage.id,template:"mage",name:"Mage",
      ac:12,maxHp:40,resistances:[],immunities:[],vulnerabilities:[]}],
    frame:{hp:50,temp:0,action:false,bonus:false,conditions:[],party:[ally],enemies:[mage]},partyResources:{[ally.id]:{used:{}}},
    initiative:{currentIndex:2,combatants:[{id:"player",type:"player",name:pc.name,initiative:20,isActive:true},
      {id:ally.id,type:"companion",name:"Thrain",initiative:12,isActive:true},
      {id:mage.id,type:"enemy",name:"Mage",initiative:10,isActive:true}]}};
  const plan=()=>planEnemySpell(b,mage,()=>true)?.spell;
  const run=(command={kind:"advance"},dice=n=>n===6?3:1)=>advanceBattle(b,{"0,0":5,"1,0":5,"7,0":5},pc,command,dice).events;
  return {b,pc,mage,ally,run,plan};
}

test("Eldric spends Bardic Inspiration only for a recoverable Counterspell check, even on a failed rescue",()=>{
  for(const [face,bonus,stopped] of [[7,3,true],[7,2,false],[10,null,true],[1,null,false]]){
    const {b,pc,mage,ally}=setup(4);
    pc.class="bard";
    pc.level=5;
    pc.spells.prepared=[];
    b.levels=[5,5];
    ally.id="companion-eldric-stormweaver";
    b.initiative.combatants[1]={...b.initiative.combatants[1],id:ally.id,name:"Eldric"};
    b.partyResources={[ally.id]:{used:{}}};
    const key="inspire:"+ally.id;
    b.effects={[key]:8};
    ally.conditions.push({id:"bardic_inspiration",name:"Bardic Inspiration d8",duration:100,source:pc.id});
    const r=createResolver(sides=>sides===20?face:bonus??assert.fail("Unexpected inspiration die"));
    assert.equal(enemyCast(b,pc,mage,r),true);
    assert.equal(mage.conditions.some(c=>c.id==="greater_invisibility"),!stopped);
    assert.deepEqual(r.events.filter(e=>e.kind==="roll").map(e=>e.sides),bonus?[20,8]:[20]);
    assert.deepEqual(b.partyResources[ally.id].used,{3:1});
    assert.deepEqual(b.spentReactions,[ally.id]);
    assert.equal(b.effects[key],bonus?undefined:8);
    assert.equal(ally.conditions.some(c=>c.id==="bardic_inspiration"),!bonus);
  }
});

test("A serialized Fireball waits for a counter and consumes exactly one shared Mage slot",()=>{
  const {b,pc,mage,ally,run}=setup();
  run();
  assert.equal(b.phase,"reaction");
  assert.equal(b.counter.spell,"Fireball");
  assert.equal(b.counter.shield,undefined);
  assert.deepEqual(b.counter.center,b.position);
  assert.equal(ally.currentHp,40);
  assert.equal(b.effects["mage:mage-id:3"],1);
  b.counter=JSON.parse(JSON.stringify(b.counter));
  assert.throws(()=>run({kind:"counter",tier:null,shield:true}),/unavailable/);
  run({kind:"counter",tier:3},()=>assert.fail("Automatic counter should not roll"));
  assert.equal(b.frame.hp,50);
  assert.equal(mage.currentHp,40);
  assert.deepEqual(pc.spells.slotsUsed,{3:1});
  assert.equal(b.effects["mage:mage-id:3"],1);
  assert.equal(b.phase,"player");
});

test("A single 8d6 roll feeds separate DC 14 saves with half damage and Evasion",()=>{
  const {b,ally,run}=setup();
  ally.id="companion-pip-nimblefingers";
  b.initiative.combatants[1].id=ally.id;
  run();
  const saves=[1,1,13];
  const events=run({kind:"counter",tier:null},n=>n===20?saves.shift():3);
  assert.deepEqual(events.filter(e=>e.sides===6).map(e=>e.faces.length),[8]);
  assert.equal(ally.currentHp,28);
  assert.ok(events.some(e=>e.reroll?.source==="Halfling Lucky"&&e.reroll?.to===1));
  assert.equal(b.frame.hp,38);
  assert.equal(saves.length,0);
});

test("The Mage avoids an opening blast, bystanders, solo or injured targets and blocked paths",()=>{
  for(const change of [
    ({b})=>b.round=1,
    ({b})=>b.frame.party=[],
    ({b})=>b.frame.hp=28,
    ({ally})=>ally.currentHp=0,
    ({ally})=>ally.position.q=5,
    ({mage})=>mage.position.q=4,
    ({b,mage})=>b.frame.enemies.push({...mage,id:"goblin",position:{q:-1,r:0}}),
    ({b,ally})=>{ally.position.q=-3;b.sight={q:-3,r:0,rows:[".#........."]}},
    ({b})=>b.sight={q:0,r:0,rows:["...#...."]},
    ({b})=>b.rules.edition="2024",
  ]){
    const f=setup();
    change(f);
    assert.notEqual(f.plan(),"Fireball");
  }
});

test("Fireball and Mage Counterspell share slots, with at most one blast per fight",()=>{
  const {b,pc,mage,plan}=setup();
  const r=createResolver(()=>1);
  b.effects={"mage:mage-id:3":2};
  enemyCast(b,pc,mage,r);
  assert.equal(b.counter.spell,"Fireball");
  assert.equal(b.effects["mage:mage-id:3"],3);
  assert.equal(plan(),"Magic Missile");
  assert.equal(enemyCounter(b,pc,"Magic Missile",1,r),false);
});

for(const [round,spell,id,tier] of [[3,"Mage Armor","mage_armor",1],[4,"Greater Invisibility","greater_invisibility",4]]){
  test(spell+" is interruptible before its ongoing effect begins",()=>{
    for(const counter of [true,false]){
      const {b,mage,run}=setup(round);
      run();
      assert.equal(b.counter.spell,spell);
      assert.equal(b.counter.shield,undefined);
      assert.equal(mage.conditions.length,0);
      run({kind:"counter",tier:counter?4:null});
      const effect=mage.conditions.find(c=>c.id===id);
      assert.equal(!!effect,!counter);
      assert.equal(b.effects["mage:mage-id:"+tier],1);
      if(!effect)continue;
      assert.equal(effect.name,spell);
      assert.equal(effect.source,mage.id);
      assert.equal(effect.spellLevel,tier);
      if(tier===1)assert.equal(effect.mageArmorAC,15);
      else assert.equal(sees(b,observer(b),mage),false);
    }
  });
}

test("Fireball's cover bonus is measured from the point of impact, not the caster",()=>{
  const {b,ally,run}=setup();
  ally.position.q=-2;
  b.sight={q:-2,r:0,rows:[".5........"]};
  run();
  const events=run({kind:"counter",tier:null});
  const saves=events.filter(e=>e.sides===20);
  assert.match(saves[0].name,/cover \+5/);
  assert.doesNotMatch(saves[1].name,/cover/);
});

test("A roll of 14 misses the protected Mage, but hits after losing Mage Armor",()=>{
  const {run,mage}=setup(3);
  run();run({kind:"counter",tier:null});
  const attack=()=>createResolver(()=>14).attack({actor:"Aria",weapon:"Dagger",target:"Mage",
    mods:[],ac:12,defender:mage.conditions,close:true}).hit;
  assert.equal(attack(),false);
  mage.conditions=[];
  assert.equal(attack(),true);
});

test("A damaged Mage must save to maintain Greater Invisibility, without dropping non-concentration spells",()=>{
  const {b,run,mage}=setup(4);
  run();run({kind:"counter",tier:null});
  mage.conditions.push({id:"mage_armor",name:"Mage Armor",source:mage.id,spellLevel:1,mageArmorAC:15,duration:4799});
  for(const face of [10,9]){
    const r=createResolver(()=>face);
    monsterDamage(b,mage)(r,[{name:"Arrow",type:"piercing",dice:"5"}],{});
    assert.equal(r.events.filter(e=>e.sides===20).length,1);
    assert.equal(sees(b,observer(b),mage),face===9);
    assert.ok(mage.conditions.some(c=>c.id==="mage_armor"));
  }
});

test("A mage invisible at the moment of casting cannot be countered retroactively",()=>{
  const {b,mage,pc}=setup();
  mage.conditions.push({id:"invisibility",name:"Invisibility",source:mage.id,duration:5});
  assert.equal(enemyCounter(b,pc,"Fire Bolt",0,createResolver(()=>1),3),true);
  assert.equal(mage.conditions.length,0);
  assert.deepEqual(pc.spells.slotsUsed,{});
});

test("A hidden player's visible companion is the fixed missile target across a resume",()=>{
  const {b,pc,ally,run}=setup(1);
  b.effects={hidden:1};
  ally.temporaryHp=2;
  run();
  b.counter=JSON.parse(JSON.stringify(b.counter));
  assert.equal(b.counter.target,ally.id);
  assert.equal(b.counter.targetName,"Thrain");
  assert.equal(b.counter.shield,undefined);
  assert.throws(()=>run({kind:"counter",tier:null,shield:true}),/unavailable/);
  run({kind:"counter",tier:null});
  assert.equal(ally.temporaryHp,0);
  assert.equal(ally.currentHp,36);
  assert.equal(b.frame.hp,50);
  assert.deepEqual(pc.spells.slotsUsed,{});
});

test("A player can counter a volley aimed at a companion despite their own active Shield",()=>{
  const {b,ally,run,pc}=setup(1);
  b.frame.conditions.push({id:"shield",name:"Shield",duration:1,source:pc.id});
  run();
  assert.equal(b.counter.target,ally.id);
  run({kind:"counter",tier:3});
  assert.deepEqual(pc.spells.slotsUsed,{3:1});
  assert.equal(ally.currentHp,40);
});

test("The Mage never redirects missiles to downed, hidden, distant or obstructed companions",()=>{
  for(const change of [
    ({ally})=>ally.currentHp=0,
    ({ally})=>ally.conditions.push({id:"hidden",name:"Hidden",duration:1,source:ally.id}),
    ({ally})=>ally.position.q=-18,
    ({b})=>b.sight={q:0,r:0,rows:["...#...."]},
  ]){
    const f=setup(1);
    f.b.effects={hidden:1};
    change(f);
    assert.equal(f.plan(),undefined);
  }
});

test("A volley hitting a companion uses existing death saves after the first dart drops them",()=>{
  const {b,ally,run}=setup(1);
  b.effects={hidden:1};
  ally.currentHp=1;
  run();
  run({kind:"counter",tier:null});
  assert.equal(ally.currentHp,0);
  assert.equal(b.deathSaves[ally.id].failures,2);
  assert.equal(b.frame.hp,50);
});

function againstMage(){
  const f=setup(1),{b,pc,mage}=f;
  b.phase="player";b.initiative.currentIndex=0;
  b.frame.party=[];b.initiative.combatants.splice(1,1);
  pc.spells.prepared.push("Magic Missile");
  pc.spells.cantripsKnown=["Fire Bolt"];
  mage.position.q=13; // Outside Counterspell range but within Magic Missile range.
  return f;
}

test("One Mage Shield stops every dart and expires on the Mage's next turn",()=>{
  const {b,pc,mage,run}=againstMage();
  run({kind:"cast",spell:"Magic Missile",tier:1,target:mage.id},()=>assert.fail("Shield stops damage rolls"));
  assert.equal(mage.currentHp,40);
  assert.deepEqual(b.spentReactions,[mage.id]);
  assert.equal(b.effects["mage:mage-id:1"],1);
  assert.equal(mage.conditions.find(s=>s.id==="shield").spellLevel,1);
  assert.deepEqual(pc.spells.slotsUsed,{1:1});
  run({kind:"end"});
  run();
  assert.equal(mage.conditions.some(s=>s.id==="shield"),false);
  assert.equal(b.effects["mage:mage-id:1"],2);
});

test("Mage Shield turns a narrow spell attack hit into a miss, never a critical hit",()=>{
  for(const face of [6,20]){
    const {b,mage,run}=againstMage();
    run({kind:"cast",spell:"Fire Bolt",tier:0,target:mage.id},n=>n===20?face:1);
    assert.equal(mage.currentHp,face===6?40:36);
    assert.equal(!!b.spentReactions?.includes(mage.id),face===6);
  }
});

test("A blockable melee hit can trigger Mage Shield before damage",()=>{
  const {b,mage,run}=againstMage();
  mage.position.q=1;
  run({kind:"strike",target:mage.id},()=>10);
  assert.equal(mage.currentHp,40);
  assert.equal(b.effects["mage:mage-id:1"],1);
});

test("Mage Shield shares reaction and slot limits, needs speech but not sight",()=>{
  const r=createResolver(()=>1);
  for(const id of ["silenced","surprised","no_reactions","slow","stunned","blinded"]){
    const {b,pc,mage}=againstMage();
    mage.conditions.push({id,name:id,source:pc.id,duration:1});
    b.effects={"mage:mage-id:1":4};
    assert.equal(mageShield(b,pc,mage,r),id==="blinded");
    assert.equal(b.effects["mage:mage-id:2"],id==="blinded"?1:undefined);
    assert.equal(mageShield(b,pc,mage,r),false);
  }
  const {b,mage,pc}=againstMage();
  b.spentReactions=[mage.id];
  assert.equal(mageShield(b,pc,mage,r),false);
  assert.equal(b.effects,undefined);
  b.spentReactions=[];
  b.effects=Object.fromEntries([4,3,3,3,1].map((n,i)=>["mage:mage-id:"+(i+1),n]));
  assert.equal(mageShield(b,pc,mage,r),false);
});

test("A companion can interrupt Mage Shield, without refunding the Mage's slot or reaction",()=>{
  const {b,pc,mage,ally}=setup(1);
  ally.id="companion-eldric-stormweaver";
  b.partyResources[ally.id]={used:{}};
  const r=createResolver(()=>assert.fail("Counterspell automatic against Shield"));
  assert.equal(mageShield(b,pc,mage,r),false);
  assert.deepEqual(b.spentReactions,[mage.id,ally.id]);
  assert.equal(b.effects["mage:mage-id:1"],1);
  assert.equal(mage.conditions.length,0);
});

function guardFixture(){
  const f=againstMage();
  f.mage.position.q=12;
  f.b.effects={"mage:mage-id:3":3};
  return f;
}

test("The player's selected guard interrupts Shield once across all darts",()=>{
  const {b,pc,mage,run}=guardFixture();
  assert.deepEqual(guardTiers(b,pc),[3,4]);
  const events=run({kind:"cast",spell:"Magic Missile",tier:1,target:mage.id,counterTier:3});
  assert.equal(mage.currentHp,34);
  assert.equal(mage.conditions.length,0);
  assert.deepEqual(pc.spells.slotsUsed,{1:1,3:1});
  assert.deepEqual(b.spentReactions,[mage.id]);
  assert.equal(b.reacted,true);
  assert.equal(b.effects["mage:mage-id:1"],1);
  assert.equal(events.filter(e=>e.message?.includes("stops the Mage’s Shield")).length,1);
});

test("An upcast Shield requires a Counterspell check even on an otherwise successful spell attack",()=>{
  for(const check of [9,10]){
    const {b,pc,mage,run}=guardFixture();
    Object.assign(b.effects,{"mage:mage-id:1":4,"mage:mage-id:2":3});
    const dice=[6,check];
    run({kind:"cast",spell:"Fire Bolt",tier:0,target:mage.id,counterTier:3},n=>n===20?dice.shift():1);
    assert.equal(dice.length,0);
    assert.equal(mage.currentHp,check===9?40:38);
    assert.equal(b.effects["mage:mage-id:4"],1);
    assert.deepEqual(pc.spells.slotsUsed,{3:1});
    assert.equal(b.reacted,true);
    assert.equal(b.frame.casts.slotSpell,true);
  }
});

test("Guard cannot reach an out-of-range Shield and costs nothing for an unshieldable hit",()=>{
  for(const [q,face] of [[13,6],[12,20]]){
    const {b,pc,mage,run}=guardFixture();
    mage.position.q=q;
    run({kind:"cast",spell:"Fire Bolt",tier:0,target:mage.id,counterTier:3},n=>n===20?face:1);
    assert.deepEqual(pc.spells.slotsUsed,{});
    assert.equal(!!b.reacted,false);
    assert.equal(mage.currentHp,q===13?40:36);
  }
});

test("The late Cone of Cold uses the Mage's sole fifth-level slot and Counterspell DC 15",()=>{
  for(const face of [10,11]){
    const {b,pc,run,ally}=setup(5);
    run();
    assert.equal(b.counter.spell,"Cone of Cold");
    assert.equal(b.counter.tier,5);
    assert.equal(b.counter.shield,undefined);
    assert.deepEqual(b.counter.center,b.position);
    b.counter=JSON.parse(JSON.stringify(b.counter));
    const events=run({kind:"counter",tier:3},n=>n===20?face:2);
    assert.equal(b.effects["mage:mage-id:5"],1);
    assert.equal(b.effects["mage:mage-id:lastBlast"],5);
    assert.deepEqual(pc.spells.slotsUsed,{3:1});
    assert.equal(events.some(e=>e.name?.includes("Counterspell check DC 15")),true);
    assert.equal(b.frame.hp,face===11?50:34);
    if(face===11)assert.equal(ally.currentHp,40);
    assert.equal(events.some(e=>e.sides===8),face!==11);
  }
});

test("A cone rolls 8d8 once and uses CON saves with no Evasion or partial-cover bonus",()=>{
  const {b,run,ally}=setup(5);
  ally.id="companion-pip-nimblefingers";
  b.initiative.combatants[1].id=ally.id;
  b.sight={q:0,r:0,rows:["...5...."]};
  run();
  const saves=[1,1,13]; // The hero's +1 CON reaches DC 14.
  const events=run({kind:"counter",tier:null},n=>n===20?saves.shift():3);
  assert.deepEqual(events.filter(e=>e.sides===8).map(e=>e.faces.length),[8]);
  assert.equal(ally.currentHp,16);
  assert.ok(events.some(e=>e.reroll?.source==="Halfling Lucky"&&e.reroll?.to===1));
  assert.equal(b.frame.hp,38);
  assert.equal(events.filter(e=>e.sides===20).length,2);
  assert.ok(events.filter(e=>e.sides===20).every(e=>!e.name.includes("cover")));
});

test("A cone leaves companions behind its caster, off-axis and behind total cover unharmed",()=>{
  const {b,run,ally}=setup(5);
  const extras=[{q:8,r:0},{q:6,r:3},{q:-3,r:0}].map((position,i)=>({
    ...ally,position,id:"bystander"+i,currentHp:2,conditions:[]
  }));
  b.frame.party.push(...extras);
  b.sight={q:-3,r:0,rows:[".#.........."]};
  run();
  assert.equal(b.counter.spell,"Cone of Cold");
  run({kind:"counter",tier:null},n=>n===8?3:1);
  assert.ok(extras.every(e=>e.currentHp===2));
  assert.equal(ally.currentHp,16);
});

test("No cone against a solo, wounded or obstructed group, no splash on allies and no consecutive blasts",()=>{
  for(const change of [
    ({b})=>b.frame.party=[],
    ({b})=>b.frame.hp=36,
    ({ally})=>ally.currentHp=0,
    ({ally})=>ally.position.q=8,
    ({mage})=>mage.position.q=13,
    ({b,mage})=>b.frame.enemies.push({...mage,id:"goblin",position:{q:4,r:0}}),
    ({b})=>b.sight={q:0,r:0,rows:["...#...."]},
    ({b})=>b.rules.edition="2024",
    ({b})=>b.round=2,
    ({b})=>b.effects={"mage:mage-id:lastBlast":4}
  ]){
    const f=setup(5);
    change(f);
    assert.notEqual(f.plan(),"Cone of Cold");
  }
  const {b,run}=setup(5);
  b.effects={"mage:mage-id:5":1};
  run();
  assert.equal(b.counter.spell,"Fireball");
});

test("Triton cold resistance stacks with a successful Constitution save and temporary HP",()=>{
  const {b,pc,run}=setup(5);
  pc.race="triton";
  b.frame.temp=3;
  run();
  run({kind:"counter",tier:null},n=>n===8?4:20);
  assert.equal(b.frame.hp,45);
  assert.equal(b.frame.temp,0);
});

test("a visible fireball caster can be rebuked after a pass, but not after spending Counterspell",()=>{
  for(const counter of [null,3]){
    const {b,pc,run}=setup();
    pc.race="tiefling";
    run();
    assert.equal(b.counter.spell,"Fireball");
    run({kind:"counter",tier:counter});
    if(counter){
      assert.equal(b.pending,undefined);
      assert.equal(b.frame.hp,50);
    }else{
      assert.equal(b.pending.innateRebuke,true);
      assert.equal(b.phase,"reaction");
      assert.equal(b.pending.attackerId,"mage-id");
      const hp=b.frame.hp;
      assert.ok(hp<50);
      run({kind:"react",choice:"pass"});
      assert.equal(b.frame.hp,hp);
      assert.equal(b.pending,undefined);
    }
    assert.equal(b.phase,"player");
  }
});

function outOfSlots(){
  const f=setup(1);
  f.b.effects=Object.fromEntries([4,3,3,3,1].map((n,i)=>["mage:mage-id:"+(i+1),n]));
  return f;
}
test("A spent 2014 Mage casts Fire Bolt without spending or inventing a slot, even when countered",()=>{
  const {b,run,pc}=outOfSlots(),slots=structuredClone(b.effects);
  run();
  assert.equal(b.counter.spell,"Fire Bolt");
  assert.equal(b.counter.tier,0);
  assert.equal(b.counter.shield,undefined);
  assert.deepEqual(b.effects,slots);
  assert.throws(()=>run({kind:"counter",tier:null,shield:true}),/unavailable/);
  run({kind:"counter",tier:3},()=>assert.fail("No roll for a stopped cantrip"));
  assert.equal(b.frame.hp,50);
  assert.deepEqual(pc.spells.slotsUsed,{3:1});
  assert.equal(b.effects["mage:mage-id:0"],undefined);
  assert.equal(b.phase,"player");
});

test("A passed counter leads to one +6 attack and a distinct, resumable Shield trigger before damage",()=>{
  const {b,pc,run,ally}=outOfSlots();
  ally.position.r=1;
  run();
  b.counter=JSON.parse(JSON.stringify(b.counter));
  const rolls=run({kind:"counter",tier:null},()=>6);
  assert.equal(rolls.filter(e=>e.kind==="attack").length,1);
  assert.equal(b.counter,undefined);
  assert.equal(b.pending.attack,"Fire Bolt");
  assert.equal(b.pending.total,12);
  assert.equal(b.pending.shield,1);
  assert.equal(b.pending.deflect,undefined);
  assert.equal(b.frame.hp,50);
  b.pending=JSON.parse(JSON.stringify(b.pending));
  run({kind:"react",choice:"shield"},()=>assert.fail("No attack replay or damage through Shield"));
  assert.deepEqual(pc.spells.slotsUsed,{1:1});
  assert.equal(b.frame.hp,50);
  assert.equal(b.phase,"player");
});

test("A ninth-level Mage rolls two fire dice, four on critical, and triggers Hellish Rebuke only after damage",()=>{
  for(const face of [17,20]){
    const {b,pc,run}=outOfSlots();
    pc.race="tiefling";
    run();
    const events=run({kind:"counter",tier:null},n=>n===20?face:4);
    assert.deepEqual(events.filter(e=>e.sides===10).map(e=>e.faces.length),[face===20?4:2]);
    assert.equal(b.frame.hp,face===20?42:46);
    assert.equal(b.pending.innateRebuke,true);
    assert.equal(b.pending.attackerId,"mage-id");
    run({kind:"react",choice:"pass"});
    assert.equal(b.phase,"player");
  }
});

test("Mage cantrips respect nearby hostiles, visibility, range, intervening cover and preview isolation",()=>{
  const {b,ally,run}=outOfSlots();
  ally.position.q=6;
  run();
  const events=run({kind:"counter",tier:null},()=>1);
  const roll=events.find(e=>e.sides===20);
  assert.equal(roll.faces.length,2);
  assert.match(roll.name,/close range/);
  for(const change of [
    ({b})=>b.rules.edition="2024",
    ({mage})=>mage.position.q=26,
    ({b})=>b.sight={q:0,r:0,rows:["...#...."]},
    ({mage})=>mage.conditions.push({id:"blinded",name:"Blind",duration:2,source:"pc"})
  ]){
    const f=outOfSlots();
    change(f);
    assert.equal(planEnemySpell(f.b,f.mage,()=>false),undefined);
  }
});

test("Mage avoids wasting darts against Shield and switches to a ranged attack",()=>{
  const {b,ally,run}=setup(1);
  for(const target of [b.frame,ally])target.conditions.push({id:"shield",name:"Shield",duration:1,source:"pc"});
  run();
  assert.equal(b.counter.spell,"Fire Bolt");
  assert.equal(b.effects?.["mage:mage-id:1"],undefined);
});

test("An exposed mount can receive a volley without redirecting an automatic hit to its shielded rider",()=>{
  const {b,pc,ally,run}=setup(1);
  pc.classFeatures={feats:["Mounted Combatant"]};
  pc.inventory=[{id:"h",name:"Warhorse",quantity:1}];
  b.mount={id:"h",name:"Warhorse",riding:true,position:{...b.position},hp:19,maxHp:19,
    guard:true,large:true,speed:60,personal:0,movement:0};
  b.frame.conditions.push({id:"shield",name:"Shield",duration:1,source:"pc"});
  ally.currentHp=0;
  run();
  assert.equal(b.counter.target,"inn-mount");
  assert.equal(b.counter.targetName,"Warhorse");
  assert.equal(b.counter.shield,undefined);
  run({kind:"counter",tier:null},()=>1);
  assert.equal(b.mount.hp,13);
  assert.equal(b.resources.features["mount:damage:h"],6);
  assert.equal(b.frame.hp,50);
});

function boundMage(web=false){
  const f=setup(1),{b,pc,mage}=f;
  b.frame.party=[];
  b.initiative.combatants.splice(1,1);
  b.initiative.currentIndex=1;
  mage.position={q:1,r:0};
  if(web){
    b.frame.focus={spellName:"web",spellLevel:2,roundsCast:1};
    b.spellZone={name:"web",tier:2,center:{q:1,r:0},rounds:10,dc:14,entered:[]};
    mage.conditions.push({id:"restrained",source:"inn-zone",duration:-1,name:"web",spellLevel:2});
  }else{
    b.grip={target:mage.id,source:pc.id,dc:15,light:false};
    mage.conditions.push({id:"grappled",name:"Grappled",source:pc.id,duration:-1});
  }
  return f;
}
test("A grappled Mage spends one bonus spell and only the following Fire Bolt can be countered after arrival",()=>{
  const {b,mage,run,pc}=boundMage();
  run();
  assert.equal(b.counter.spell,"Misty Step");
  assert.deepEqual(b.counter.center,{q:7,r:0});
  assert.equal(b.effects["mage:mage-id:2"],1);
  assert.equal(mage.position.q,1);
  b.counter=JSON.parse(JSON.stringify(b.counter));
  const events=run({kind:"counter",tier:null});
  assert.equal(b.phase,"reaction");
  assert.equal(b.counter.spell,"Fire Bolt");
  assert.equal(mage.position.q,7);
  assert.equal(b.grip,undefined);
  assert.equal(b.opportunity,undefined);
  assert.ok(events.some(e=>e.message?.includes("Grapple ends")));
  assert.equal(enemyCounter(b,pc,"Hellish Rebuke",1,createResolver(()=>1)),false);
  assert.equal(mageShield(b,pc,mage,createResolver(()=>1)),false);
  run({kind:"counter",tier:3},()=>assert.fail("Countered cantrip"));
  assert.equal(b.phase,"player");
  assert.equal(b.effects["mage:mage-id:2"],1);
  assert.equal(b.effects["mage:mage-id:1"],undefined);
  assert.deepEqual(pc.spells.slotsUsed,{3:1});
  assert.equal(mageShield(b,pc,mage,createResolver(()=>1)),true);
});
test("Interrupting a Mage teleport preserves the grip and rolls one adjacent cantrip with disadvantage",()=>{
  const {b,mage,run,pc}=boundMage();
  run();
  const events=run({kind:"counter",tier:3},()=>1);
  assert.equal(b.effects["mage:mage-id:2"],1);
  assert.equal(b.grip.target,mage.id);
  assert.equal(mage.position.q,1);
  assert.equal(b.phase,"player");
  assert.equal(events.filter(e=>e.kind==="attack").length,1);
  const shot=events.find(e=>e.sides===20);
  assert.equal(shot.faces.length,2);
  assert.match(shot.name,/close range/);
  assert.deepEqual(pc.spells.slotsUsed,{3:1});
});
test("Teleporting out of Web clears its restraint without a separate escape check",()=>{
  const {b,run,mage}=boundMage(true);
  const start=run();
  assert.ok(!start.some(e=>e.name?.includes("Strength to escape")));
  assert.equal(b.counter.spell,"Misty Step");
  run({kind:"counter",tier:null});
  assert.equal(mage.position.q,7);
  assert.ok(mage.conditions.every(c=>c.id!=="restrained"));
  assert.equal(b.counter.spell,"Fire Bolt");
});
test("A Mage needs a valid free destination, sight, speech and a remaining escape attempt and slot",()=>{
  for(const change of [
    ({b})=>b.rules.edition="2024",
    ({b})=>b.effects={"mage:mage-id:2":3},
    ({b})=>b.effects={"mage:mage-id:step":1},
    ({b})=>b.sight={q:0,r:0,rows:["..#....."]},
    ({b})=>b.frame.party.push({id:"other",position:{q:7,r:0},currentHp:40,conditions:[]}),
    ({mage})=>mage.conditions.push({id:"silenced",name:"Silence",duration:2,source:"pc"}),
    ({mage})=>mage.conditions.push({id:"blinded",name:"Blind",duration:2,source:"pc"})
  ]){
    const f=boundMage();
    change(f);
    const before=f.b.effects?.["mage:mage-id:2"];
    f.run();
    assert.notEqual(f.b.counter?.spell,"Misty Step");
    assert.equal(f.b.effects?.["mage:mage-id:2"],before);
  }
});

test("A Mage with no third-level slots uses the actual fourth or fifth slot for a costly interrupt",()=>{
  for(const tier of [4,5]){
    const {b,pc,mage}=guardFixture();
    b.effects["mage:mage-id:4"]=tier===4?2:3;
    const r=createResolver(()=>assert.fail("Matching upcast automatically interrupts"));
    assert.equal(enemyCounter(b,pc,"High-level cast",tier,r),true);
    assert.equal(b.effects["mage:mage-id:3"],3);
    assert.equal(b.effects["mage:mage-id:4"],3);
    assert.equal(b.effects["mage:mage-id:5"]??0,tier===5?1:0);
    assert.match(r.events.at(-1).message,new RegExp("level "+tier));
    assert.equal(mageShield(b,pc,mage,r),false);
    if(tier===5){
      b.spentReactions=[];
      assert.equal(enemyCounter(b,pc,"Another cast",tier,r),false);
      assert.equal(mageShield(b,pc,mage,r),true);
    }
  }
});

test("The original spell and its protection each spend a slot even if the upcast counter defeats the guard",()=>{
  for(const guardRoll of [9,10]){
    const {b,pc,mage,run}=guardFixture();
    const events=run({kind:"cast",spell:"Magic Missile",target:mage.id,tier:4,counterTier:3},s=>s===20?guardRoll:1);
    assert.equal(b.effects["mage:mage-id:4"],1);
    assert.deepEqual(pc.spells.slotsUsed,{3:1,4:1});
    assert.ok(events.some(e=>e.name?.includes("Counterspell check DC 14")));
    assert.equal(mage.currentHp,guardRoll===9?40:28);
  }
});

test("Mage Counterspell needs current sight but only somatic components, and Shield still works in fog",()=>{
  const {b,pc,mage}=guardFixture();
  const r=createResolver(()=>assert.fail("Unexpected check"));
  b.frame.focus={spellName:"fog cloud",spellLevel:1,roundsCast:1};
  b.spellZone={name:"fog cloud",tier:1,center:{q:5,r:0},dc:15,rounds:10,entered:[]};
  assert.equal(enemyCounter(b,pc,"Spell",4,r),false);
  assert.equal(b.effects["mage:mage-id:4"],undefined);
  assert.deepEqual(guardTiers(b,pc),[]);
  assert.equal(mageShield(b,pc,mage,r),true);

  const g=guardFixture();
  g.mage.conditions.push({id:"silenced",source:"pc",name:"Silence",duration:1});
  assert.deepEqual(guardTiers(g.b,g.pc),[3,4]);
  assert.equal(mageShield(g.b,g.pc,g.mage,r),false);
  assert.equal(enemyCounter(g.b,g.pc,"Spell",4,r),true);
  assert.equal(g.b.effects["mage:mage-id:4"],1);
});

function iceFixture(){
  const f=setup(2);
  f.b.effects={"mage:mage-id:3":3};
  return f;
}

test("Ice Storm waits through reload, allows Counterspell but never Shield, and spends one fourth-level slot",()=>{
  for(const [tier,face,stopped] of [[4,null,true],[3,10,true],[3,9,false]]){
    const {b,pc,run}=iceFixture();
    run();
    assert.equal(b.counter.spell,"Ice Storm");
    assert.equal(b.counter.tier,4);
    assert.deepEqual(b.counter.center,b.position);
    assert.equal(b.counter.shield,undefined);
    assert.equal(b.iceStorms,undefined);
    assert.equal(b.frame.hp,50);
    assert.throws(()=>run({kind:"counter",tier:null,shield:true}),/unavailable/);
    b.counter=JSON.parse(JSON.stringify(b.counter));
    const events=run({kind:"counter",tier},s=>s===20?face??assert.fail("automatic counter"):2);
    assert.equal(events.some(e=>e.name?.includes("Counterspell check DC 14")),tier===3);
    assert.equal(b.frame.hp,stopped?50:38);
    assert.equal(b.effects["mage:mage-id:4"],1);
    assert.equal(b.effects["mage:mage-id:lastBlast"],2);
    assert.deepEqual(pc.spells.slotsUsed,{[tier]:1});
    assert.deepEqual(b.iceStorms,stopped?undefined:[{caster:"mage-id",center:{q:0,r:0},round:2}]);
    assert.equal(b.phase,"player");
  }
});

test("Ice Storm rolls two damage pools once, saves once per creature and checks concentration once on combined loss",()=>{
  const {b,pc,ally,run}=iceFixture();
  pc.race="triton";
  b.frame.temp=3;
  b.frame.focus={spellName:"Stoneskin",spellLevel:4,roundsCast:0};
  b.frame.conditions.push({id:"stoneskin",name:"Stoneskin",source:pc.id,duration:10});
  ally.id="companion-pip-nimblefingers";
  b.initiative.combatants[1].id=ally.id;
  run();
  const saves=[20,1,20]; // Evasion, failed DEX, successful CON
  const events=run({kind:"counter",tier:null},s=>s===20?saves.shift():s);
  assert.deepEqual(events.filter(e=>e.sides===8||e.sides===6).map(e=>[e.sides,e.faces.length]),[[8,2],[6,4]]);
  assert.equal(ally.currentHp,40);
  assert.equal(saves.length,0);
  assert.equal(b.frame.temp,0);
  assert.equal(b.frame.hp,25); // 16 magical impact + 24/2 cold - 3 temp
  assert.equal(events.filter(e=>e.kind==="save"&&/concentration.*DC 14/.test(e.message)).length,1);
});

test("Ice Storm takes Dexterity cover from the impact, leaves protected targets alone and halves a successful save",()=>{
  const {b,ally,run}=iceFixture();
  ally.position.q=-2;
  b.sight={q:-4,r:0,rows:[".#.5........"]};
  const protectedAlly={...ally,id:"protected",currentHp:1,position:{q:-4,r:0}};
  b.frame.party.push(protectedAlly);
  run();
  const events=run({kind:"counter",tier:null},s=>s===20?20:2);
  assert.equal(protectedAlly.currentHp,1);
  assert.equal(ally.currentHp,34);
  assert.equal(b.frame.hp,44);
  assert.ok(events.some(e=>e.sides===20&&e.name.includes("cover +5")));
});

test("Ice Storm respects 300 ft, avoids bystanders and never chains into an immediate second blast",()=>{
  for(const change of [
    ({b})=>b.round=1,
    ({b})=>b.frame.party=[],
    ({ally})=>ally.currentHp=28,
    ({mage})=>mage.position.q=61,
    ({mage})=>mage.position.q=4,
    ({b})=>b.effects["mage:mage-id:lastBlast"]=1,
    ({b})=>b.effects["mage:mage-id:iceStorm"]=1,
    ({b})=>b.sight={q:0,r:0,rows:["...#...."]},
    ({b})=>b.rules.edition="2024"
  ]){
    const f=iceFixture();
    change(f);
    assert.notEqual(f.plan(),"Ice Storm");
  }
  const f=iceFixture();
  f.mage.position.q=60;
  assert.equal(f.plan(),"Ice Storm");
});

test("A visible storm offers only one Rebuke after both damage types and cannot repeat after reload",()=>{
  const {b,pc,run}=iceFixture();
  pc.race="tiefling";
  run();
  run({kind:"counter",tier:null},()=>2);
  assert.equal(b.frame.hp,38);
  assert.equal(b.pending.innateRebuke,true);
  assert.equal(b.iceStorms.length,1);
  const restored=JSON.parse(JSON.stringify(b));
  advanceBattle(restored,{"0,0":5,"1,0":5,"7,0":5},pc,{kind:"react",choice:"pass"},
    ()=>assert.fail("No additional damage or saving throws after the storm"));
  assert.equal(restored.frame.hp,38);
  assert.equal(restored.iceStorms.length,1);
  assert.equal(restored.phase,"player");
  assert.equal(restored.pending,undefined);
});

function slowMage(){
  const f=setup(1);
  f.mage.conditions.push({id:"slow",name:"Slow",duration:5,source:f.pc.id});
  f.b.frame.party=[];
  f.b.initiative.combatants.splice(1,1);
  f.b.initiative.currentIndex=1;
  return f;
}

test("Slow preserves the 10/11 boundary and a delayed Mage spell uses both turns and only one slot",()=>{
  const prompt=slowMage();
  prompt.run({kind:"advance"},()=>10);
  assert.equal(prompt.b.counter.spell,"Magic Missile");
  assert.equal(prompt.b.slowCasts,undefined);
  for(const choice of [{tier:3},{tier:null,shield:true},{tier:null}]){
    const {b,mage,run,pc}=slowMage();
    run({kind:"advance"},()=>11);
    assert.equal(b.slowCasts[mage.id].spell,"Magic Missile");
    assert.equal(b.effects["mage:mage-id:1"],1);
    assert.equal(b.counter,undefined);
    assert.equal(b.phase,"player");
    assert.equal(b.frame.hp,50);
    // Losing Slow doesn't remove the next action requirement.
    mage.conditions=[];
    run({kind:"end"});
    const saved=JSON.parse(JSON.stringify(b));
    const act=(c)=>advanceBattle(saved,{"0,0":5,"7,0":5},pc,c,()=>2);
    act({kind:"advance"});
    assert.equal(saved.counter.spell,"Magic Missile");
    assert.equal(saved.slowCasts,undefined);
    assert.equal(saved.effects["mage:mage-id:1"],1);
    act({kind:"counter",...choice});
    assert.equal(saved.frame.hp,choice.tier||choice.shield?50:41);
    assert.equal(saved.phase,"player");
    assert.equal(saved.effects["mage:mage-id:1"],1);
    assert.equal(saved.effects["mage:mage-id:4"],undefined);
  }
});

test("Wasted Slow spells cannot retarget, spend another slot or attack after losing a legal completion",()=>{
  for(const id of ["silenced","stunned","blinded","out-of-range"]){
    const {b,mage,run}=slowMage();
    run({kind:"advance"},()=>11);
    run({kind:"end"});
    if(id==="out-of-range")b.position={q:35,r:0};
    else mage.conditions=[{id,name:id,duration:5,source:"pc"}];
    const events=run();
    assert.ok(events.some(e=>e.message?.includes("spell wasted")),id);
    assert.equal(b.counter,undefined);
    assert.equal(b.slowCasts,undefined);
    assert.equal(b.phase,"player");
    assert.equal(b.frame.hp,50);
    assert.equal(b.effects["mage:mage-id:1"],1);
  }
});

test("Misty Step favors a visible destination with a legal follow-up over an isolated hex across a force barrier",()=>{
  const {b,pc}=boundMage();
  b.frame.focus={spellName:"wall of force",spellLevel:5,roundsCast:1};
  b.spellZone={name:"wall of force",tier:5,center:{q:7,r:0},rounds:100,dc:14,entered:[],wall:{shape:"sphere",radius:5}};
  advanceBattle(b,{"0,0":5,"1,0":5,"4,0":5,"7,0":5},pc,{kind:"advance"},()=>1);
  assert.equal(b.counter.spell,"Misty Step");
  assert.deepEqual(b.counter.center,{q:4,r:0});
});

test("2014 Inn ruling checks voluntary Misty Step endpoints against unseen fear before spending",()=>{
  const {b,pc,mage}=setup(1);
  b.phase="player";b.initiative.currentIndex=0;
  pc.spells.prepared.push("Misty Step");pc.spells.slotsMax[2]=1;
  b.frame.conditions.push({id:"frightened",name:"Fear",duration:3,source:mage.id});
  mage.conditions.push({id:"invisibility",name:"Invisible",duration:2,source:mage.id});
  b.spentReactions=[mage.id];
  b.mount={position:{q:-3,r:0},hp:12,riding:false};
  const step=q=>advanceBattle(b,{"0,0":5,"2,0":5,"-2,0":5,"-3,0":5},pc,{kind:"step",to:{q,r:0},tier:2},()=>1);
  assert.throws(()=>step(2),/fear/);
  assert.throws(()=>step(-3),/mount/);
  assert.deepEqual(pc.spells.slotsUsed,{});
  assert.equal(b.frame.bonus,false);
  step(-2);
  assert.equal(b.position.q,-2);
  assert.equal(pc.spells.slotsUsed[2],1);
});

test("A grappled Mage chooses an escape away from its fear source or forgoes Misty Step",()=>{
  const {b,mage,ally,pc}=boundMage();
  ally.position={q:8,r:0};
  ally.conditions.push({id:"invisibility",name:"Invisible",duration:3,source:ally.id});
  b.frame.party.push(ally);
  mage.conditions.push({id:"frightened",name:"Fear",duration:2,source:ally.id});
  assert.equal(escapeDestination(b,mage,{"7,0":5},pc.id),undefined);
  assert.deepEqual(escapeDestination(b,mage,{"7,0":5,"-2,0":5},pc.id),{q:-2,r:0});
});

test("2014 Spike Growth discovery, Search and Recall only take fear disadvantage in sight",()=>{
  for(const unseen of [false,true]){
    const {b,mage,pc,ally}=setup(1);
    const r=createResolver(()=>3);
    b.sight={q:0,r:0,rows:[".".repeat(16)],dark:{playerRange:60,lights:[{q:0,r:0,radius:1}]}};
    mage.conditions.push({id:"frightened",name:"Fear",duration:3,source:pc.id});
    if(unseen)b.frame.conditions.push({id:"invisibility",name:"Invisible",duration:3,source:pc.id});
    castZone(b,pc,r,"spike growth",2,14,{q:5,r:0},20);
    assert.equal(r.events.find(e=>e.name?.includes("spot Spike Growth")).faces.length,unseen?1:2);
    delete b.sight;
    mage.conditions[0].source=ally.id;
    if(unseen)ally.conditions.push({id:"invisibility",name:"Invisible",duration:3,source:ally.id});
    b.effects={hidden:20};
    detectHidden(b,mage.id,r);
    assert.equal(r.events.find(e=>e.name?.includes("Search")).faces.length,unseen?1:2);
    pc.class="ranger";
    b.frame.conditions.push({id:"frightened",name:"Fear",duration:3,source:mage.id});
    if(unseen)mage.conditions.push({id:"invisibility",name:"Invisible",duration:3,source:mage.id});
    scoutFeature(pc,b,"scout:study:"+mage.id,r);
    assert.equal(r.events.find(e=>e.name?.includes("Recall")).faces.length,unseen?1:2);
  }
});

import {applyMageSlow} from "../server/enemySpells.ts";

test("Mage Slow uses independent Wisdom saves in declared order and links only failed targets",()=>{
  const {b,pc,mage,ally}=setup();
  const wolf={...ally,id:"summon-wolf",conditions:[],position:{q:0,r:1}};
  b.summons={ids:[wolf.id],rounds:10,beast:"wolf"};
  b.frame.party.push(wolf);
  b.initiative.combatants.push({id:wolf.id,type:"companion",name:"Wolf",isActive:true});
  const faces=[20,1,1],r=createResolver(n=>{assert.equal(n,20);return faces.shift()});
  applyMageSlow(b,pc,mage,r,4,[ally.id,"player",ally.id,wolf.id,mage.id]);
  assert.equal(faces.length,0);
  assert.equal(ally.conditions.length,0);
  const applied=[{id:"slow",name:"Slow",source:mage.id,saveDC:14,saveType:"wis",spellLevel:4,duration:-1}];
  assert.deepEqual(wolf.conditions,applied);
  assert.deepEqual(b.frame.conditions,applied);
  assert.equal(mage.conditions.length,0);
  assert.equal(r.events.filter(e=>e.sides===20).length,3);
  // A second caster can independently sustain the spell. Mechanical
  // penalties use a single active id. Neither link replaces its sibling.
  applyMageSlow(b,pc,{...mage,id:"other"},createResolver(()=>1),3,["player"]);
  assert.deepEqual(b.frame.conditions.map(c=>c.source),[mage.id,"other"]);
});
test("Gnome Cunning protects against the immediate and repeat Slow save after reload",()=>{
  const {b,pc,mage,run}=setup();
  pc.race="gnome";
  b.phase="player";b.initiative.currentIndex=0;
  mage.conditions.push({id:"mage_slow",name:"Slow",spellLevel:3,duration:10,source:mage.id});
  const r=createResolver(()=>1);
  applyMageSlow(b,pc,mage,r,3,["player"]);
  assert.deepEqual(r.events.find(e=>e.sides===20).faces,[1,1]);
  assert.equal(b.frame.conditions[0].id,"slow");
  const next=JSON.parse(JSON.stringify(b));
  const faces=[1,20];
  const result=advanceBattle(next,{},pc,{kind:"end"},()=>faces.shift());
  assert.deepEqual(result.events.find(e=>e.sides===20).faces,[1,20]);
  assert.equal(next.frame.conditions.some(c=>c.id==="slow"),false);
});
test("Mage Slow expiration follows the Mage initiative, never an earlier player tick",()=>{
  const {b,pc,mage,ally,run}=setup();
  const tag=(id,duration)=>({id,name:id,duration,source:mage.id});
  mage.conditions.push({...tag("mage_slow",1),spellLevel:3},tag("surprised",1));
  applyMageSlow(b,pc,mage,createResolver(()=>1),3,["player",ally.id]);
  run();
  assert.ok(!b.frame.conditions.some(c=>c.id==="slow"));
  assert.ok(!ally.conditions.some(c=>c.id==="slow"));
  assert.ok(!mage.conditions.some(c=>c.id==="mage_slow"));
});

test("2014 Mage substitutes Slow for an unsafe opening-round follow-up, pausing for one counter before saves",()=>{
  for(const counter of [true,false]){
    const {b,pc,mage,ally,run,plan}=setup();
    b.effects={"mage:mage-id:slowPrepared":1};
    b.frame.hp=21;
    assert.equal(plan(),"Slow");
    run();
    assert.equal(b.counter.spell,"Slow");
    assert.deepEqual(b.counter.targets,["player",ally.id]);
    assert.equal(b.effects["mage:mage-id:3"],1);
    assert.equal(b.frame.conditions.length,0);
    const resumed=JSON.parse(JSON.stringify(b)),map={"0,0":5,"1,0":5,"7,0":5};
    const reply={kind:"counter",tier:counter?3:null};
    const events=advanceBattle(resumed,map,pc,reply,()=>1).events;
    assert.equal(resumed.frame.conditions.some(s=>s.id==="slow"),!counter);
    assert.equal(resumed.frame.party[0].conditions.some(s=>s.id==="slow"),!counter);
    assert.equal(resumed.frame.enemies[0].conditions.some(s=>s.id==="mage_slow"),!counter);
    assert.equal(events.filter(e=>e.sides===20).length,counter?0:2);
    assert.equal(resumed.effects["mage:mage-id:3"],1);
    assert.equal(pc.spells.slotsUsed[3]??0,counter?1:0);
  }
});
test("Mage respects shared slot exhaustion, total cover, eligible targets, preview and previously saved preparations",()=>{
  const {b,mage,ally,plan}=setup();
  b.frame.hp=22;
  assert.notEqual(plan(),"Slow");
  b.effects={"mage:mage-id:slowPrepared":1};
  assert.notEqual(planEnemySpell(b,mage,t=>t!==3)?.spell,"Slow");
  b.rules.edition="2024";assert.notEqual(plan(),"Slow");
  b.rules.edition="2014";ally.position.q=-5;
  assert.deepEqual(planEnemySpell(b,mage,()=>true).targets,["player"]);
  b.sight={q:0,r:0,rows:["...#...."]};
  assert.notEqual(plan(),"Slow");
});

function companionCaster(wizard=false){
  const state=setup(),{b,ally}=state;
  ally.id=wizard?"companion-eldric-stormweaver":"companion-sister-solara";
  b.initiative.combatants[1]={...b.initiative.combatants[1],id:ally.id,name:wizard?"Eldric":"Solara"};
  b.partyResources={[ally.id]:{used:{}}};
  b.initiative.currentIndex=1;
  return state;
}

test("Mage checks the actual Healing Word caster before reveal and leaves the cleric a cantrip",()=>{
  for(const reason of ["in range","hidden caster","distant player","too far","spent","preview","slowed","force"]){
    const {b,pc,mage,ally,run}=companionCaster();
    b.frame.hp=1;
    const invisible={id:"invisibility",duration:4,source:pc.id,name:"Invisibility"};
    if(reason==="in range")ally.position.q=-5;
    if(reason==="hidden caster")ally.conditions.push(invisible);
    if(reason==="distant player")b.position.q=-6;
    if(reason==="too far")ally.position.q=-6;
    if(reason==="spent")b.spentReactions=[mage.id];
    if(reason==="preview")b.rules.edition="2024";
    if(reason==="slowed")ally.conditions.push({id:"slow",duration:4,source:mage.id,name:"Slow"});
    if(reason==="force"){
      b.frame.focus={spellName:"wall of force",spellLevel:5,roundsCast:1};
      b.spellZone={name:"wall of force",tier:5,center:mage.position,rounds:100,dc:14,entered:[],wall:{shape:"sphere",radius:5}};
    }
    const events=run();
    const stopped=["in range","distant player","slowed"].includes(reason);
    assert.equal(events.some(e=>e.message?.includes("Healing Word interrupted")),stopped,reason);
    assert.equal(b.frame.hp===1,stopped,reason);
    assert.equal(b.effects?.["mage:mage-id:3"]??0,Number(stopped),reason);
    assert.deepEqual(b.partyResources[ally.id].used,{1:1},reason);
    if(stopped)assert.equal(mage.currentHp<40,reason!=="slowed",reason);
    assert.equal(!!b.reacted,false);
  }
});

test("Eldric may guard his own missiles with a separate reaction and spell slot",()=>{
  for(const canGuard of [true,false]){
    const {b,mage,ally,run}=companionCaster(true);
    mage.currentHp=9;
    if(!canGuard)b.levels=[4,4];
    const events=run();
    assert.equal(events.some(e=>e.message?.includes("Counterspell interrupted")),canGuard);
    assert.equal(events.some(e=>e.message?.includes("Magic Missile interrupted")),!canGuard);
    assert.deepEqual(b.partyResources[ally.id].used,canGuard?{1:1,3:1}:{1:1});
    assert.deepEqual(b.spentReactions,canGuard?[mage.id,ally.id]:[mage.id]);
    assert.equal(b.effects["mage:mage-id:3"],1);
    assert.equal(mage.currentHp,canGuard?3:9);
    assert.equal(!!b.reacted,false);
  }
});

test("a delayed companion missile opens one interruption after reload without spending twice",()=>{
  const {b,mage,ally,pc,run}=companionCaster(true);
  b.levels=[4,4];
  mage.currentHp=9;
  ally.conditions.push({id:"slow",duration:4,source:mage.id,name:"Slow"});
  run({kind:"advance"},()=>11);
  assert.equal(b.companionCasts[ally.id].spell,"Magic Missile");
  assert.equal(b.effects?.["mage:mage-id:3"],undefined);
  const saved=JSON.parse(JSON.stringify(b));
  saved.round++;
  saved.initiative.currentIndex=1;
  const {events}=advanceBattle(saved,{"0,0":5,"1,0":5,"7,0":5},pc,{kind:"advance"},()=>1);
  assert.equal(events.filter(e=>e.message?.includes("Magic Missile interrupted")).length,1);
  assert.equal(saved.companionCasts,undefined);
  assert.deepEqual(saved.partyResources[ally.id].used,{1:1});
  assert.equal(saved.effects["mage:mage-id:3"],1);
  assert.equal(saved.frame.enemies[0].currentHp,9);
});

test("a Mage conserves Counterspell against ordinary cantrips but interrupts a lethal Sacred Flame",()=>{
  for(const hp of [40,5]){
    const {b,mage,run}=companionCaster();
    mage.currentHp=hp;
    const events=run();
    assert.equal(events.some(e=>e.message?.includes("Sacred Flame interrupted")),hp===5);
    assert.equal(b.effects?.["mage:mage-id:3"]??0,Number(hp===5));
    assert.equal(mage.currentHp,hp===5?5:38);
  }
});

test("Solara uses her mace as an attack when silence or lost sight prevents Sacred Flame",()=>{
  for(const reason of ["silenced","invisible","blinded","preview","hidden"]){
    const {b,mage,ally,run}=companionCaster();
    mage.position.q=2;
    if(reason==="preview")b.rules.edition="2024";
    const blind=reason==="invisible"||reason==="preview";
    const id=blind?"invisibility":reason;
    (blind||reason==="hidden"?mage:ally).conditions.push({id,name:id,duration:5,source:"other"});
    const events=run({kind:"advance"},n=>n===20?17:2);
    const attack=events.find(e=>e.sides===20&&e.name.includes("Mace"));
    if(reason==="preview"||reason==="hidden"){
      assert.equal(attack,undefined);
      assert.equal(mage.currentHp,40);
    }else{
      assert.equal(attack.faces.length,reason==="silenced"?1:2);
      assert.equal(mage.currentHp,36);
      assert.ok(!events.some(e=>e.sides===8));
    }
    assert.deepEqual(b.partyResources[ally.id].used,{});
  }
});

test("a silenced cleric approaches within reach, respecting her speed and total cover",()=>{
  for(const reason of ["reachable","slow","wall"]){
    const {b,pc,mage,ally}=companionCaster();
    ally.conditions.push({id:"silenced",name:"Silence",duration:5,source:"other"});
    if(reason==="slow")ally.conditions.push({id:"slow",name:"Slow",duration:2,source:"other"});
    if(reason==="wall")b.sight={q:0,r:0,rows:["....#..."]};
    const map=Object.fromEntries(Array.from({length:8},(_,q)=>[q+",0",5]));
    if(reason==="wall")delete map["4,0"];
    const {events}=advanceBattle(b,map,pc,{kind:"advance"},n=>n===20?17:2);
    assert.equal(events.some(e=>e.sides===20&&e.name.includes("Mace")),reason==="reachable");
    assert.equal(mage.currentHp,reason==="reachable"?36:40);
    assert.ok(ally.position.q<=(reason==="slow"?4:6));
  }
});

test("Eldric avoids wasting a fresh missile against Shield but cannot switch a delayed cast",()=>{
  for(const reason of ["shield","delayed","preview"]){
    const {b,ally,mage,run}=companionCaster(true);
    if(reason==="preview")b.rules.edition="2024";
    mage.currentHp=9;
    mage.conditions.push({id:"shield",name:"Shield",source:mage.id,duration:-1,spellLevel:1});
    b.spentReactions=[mage.id];
    if(reason==="delayed"){
      b.companionCasts={[ally.id]:{spell:"Magic Missile",target:mage.id,tier:1,round:b.round-1}};
      b.partyResources[ally.id].used={1:1};
    }
    const events=run({kind:"advance"},n=>n===20?17:2);
    assert.equal(events.some(e=>e.sides===20&&e.name.includes("Fire Bolt")),reason==="shield");
    assert.equal(mage.currentHp,reason==="shield"?5:9);
    assert.deepEqual(b.partyResources[ally.id].used,reason==="shield"?{}:{1:1});
  }
});

function touchMage(){
  const f=setup(1),{b,mage,ally}=f;
  mage.position.q=1;
  ally.position.q=7;
  b.effects={["mage:"+mage.id+":shockPrepared"]:1};
  return f;
}
const shockedByMage=a=>a.conditions.some(c=>c.id==="no_reactions"&&c.name==="Shocking Grasp");
test("New 2014 Mages use a touch cantrip only in reach, without changing existing encounters or preview",()=>{
  const {b,mage,ally,plan}=touchMage();
  assert.equal(plan(),"Shocking Grasp");
  mage.position.q=2;
  assert.equal(plan(),"Magic Missile");
  mage.position.q=1;
  b.rules.edition="2024";
  assert.equal(plan(),"Magic Missile");
  b.rules.edition="2014";
  b.effects.hidden=1;
  assert.equal(plan(),"Magic Missile");
  assert.equal(planEnemySpell(b,mage,()=>true).target,ally.id);
  b.effects={};
  assert.equal(plan(),"Magic Missile");
});
test("Shocking Grasp can be countered before the attack or deflected by Shield before its rider",()=>{
  for(const reaction of ["counter","shield","miss"]){
    const {b,pc,run}=touchMage();
    run();
    assert.equal(b.counter.spell,"Shocking Grasp");
    assert.equal(b.counter.tier,0);
    assert.equal(b.counter.shield,undefined);
    b.counter=JSON.parse(JSON.stringify(b.counter));
    const events=run({kind:"counter",tier:reaction==="counter"?3:null},()=>reaction==="miss"?1:6);
    if(reaction==="shield"){
      assert.equal(b.pending.melee,true);
      assert.equal(b.pending.shield,1);
      assert.ok(!shockedByMage(b.frame));
      b.pending=JSON.parse(JSON.stringify(b.pending));
      events.push(...run({kind:"react",choice:"shield"},()=>assert.fail("no new attack or damage")));
    }
    assert.equal(events.some(e=>e.message?.includes("cannot react")),false);
    assert.equal(b.frame.hp,50);
    assert.deepEqual(pc.spells.slotsUsed,reaction==="counter"?{3:1}:reaction==="shield"?{1:1}:{});
    assert.equal(b.effects["mage:mage-id:0"],undefined);
  }
});
test("Mage touch uses a ninth-level cantrip, prevents Rebuke and ends at the hero's turn",()=>{
  for(const face of [16,20]){
    const {pc,b,run}=touchMage();
    pc.race="tiefling";
    // Keep the next combatant between the hit and the hero's turn.
    b.initiative.combatants.push(b.initiative.combatants.splice(1,1)[0]);
    b.initiative.currentIndex=1;
    run();
    const events=run({kind:"counter",tier:null},s=>s===20?face:2);
    assert.equal(events.find(e=>e.sides===8).faces.length,face===20?4:2);
    assert.equal(b.frame.hp,face===20?42:46);
    assert.ok(shockedByMage(b.frame));
    assert.equal(b.pending,undefined);
    assert.equal(b.reacted,undefined);
    assert.equal(b.phase,"others");
    run();
    assert.equal(b.phase,"player");
    assert.ok(!shockedByMage(b.frame));
  }
});
test("Mage touch advantage uses equipped metal, never armor sitting in the inventory",()=>{
  for(const [name,equipped,expected] of [["Chain Mail +1",true,2],["Studded Leather",true,1],["Plate",false,1]]){
    const {pc,b,mage}=touchMage();
    const item={name,type:"armor",equipped};
    pc.inventory=[item];
    pc.equipment=equipped?{chest:item}:{};
    pc.spells.prepared=[];
    const r=createResolver(()=>1);
    enemyCast(b,pc,mage,r);
    assert.equal(r.events.find(e=>e.sides===20).faces.length,expected,name);
  }
});
test("Shock on a recruit survives a player turn and expires only on the recruit's turn",()=>{
  const {pc,b,ally,run}=touchMage();
  ally.position={q:1,r:-1};
  b.effects.hidden=1;
  pc.spells.prepared=[];
  run({kind:"advance"},s=>s===20?18:3);
  assert.equal(ally.currentHp,34);
  assert.ok(shockedByMage(ally));
  assert.equal(b.phase,"player");
  run({kind:"end"});
  run();
  assert.ok(!shockedByMage(ally));
});
test("A delayed Mage touch cannot hit beyond five feet or retarget",()=>{
  const {b,mage,run}=slowMage();
  mage.position.q=1;
  b.effects={["mage:"+mage.id+":shockPrepared"]:1};
  run({kind:"advance"},()=>11);
  assert.equal(b.slowCasts[mage.id].spell,"Shocking Grasp");
  run({kind:"end"});
  b.position.q=-1;
  const events=run();
  assert.equal(b.counter,undefined);
  assert.ok(events.some(e=>e.message?.includes("cannot complete Shocking Grasp")));
  assert.equal(b.frame.hp,50);
});
