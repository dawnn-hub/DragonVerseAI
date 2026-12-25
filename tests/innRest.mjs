// node --import tsx tests/innRest.mjs
import assert from "node:assert/strict";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {useRestMechanics} from "../client/src/hooks/useRestMechanics.ts";
import {care,restVitals} from "../server/innVitals.ts";
import {arcaneRest} from "../server/arcaneFeatures.ts";
import {sing} from "../shared/rulesEngine/songOfRest.ts";

const bard={id:"lyra",name:"Lyra",race:"human",class:"bard",level:5,con:8,inventory:[]};
const spend=(prior,die)=>care(bard,prior,{edition:"2014",
  action:{kind:"die",rest:"camp",expected:prior.spent}},die);
{
  const start=restVitals(bard,{hp:1,spent:0},false,"2014","camp");
  const zero=spend(start,()=>1);
  assert.equal(zero.vitals.spent,1);
  assert.equal(zero.vitals.hp,1);
  assert.equal(zero.vitals.song,6);
  assert.deepEqual(zero.events.map(e=>e.sides),[8]);
  const heal=spend(structuredClone(zero.vitals),()=>3);
  assert.deepEqual(heal.events.map(e=>e.sides),[8,6]);
  assert.equal(heal.vitals.hp,6);
  assert.equal(heal.vitals.song,0);
  const next=spend(heal.vitals,()=>2);
  assert.deepEqual(next.events.map(e=>e.sides),[8]);
  assert.equal(next.vitals.hp,7);
  const full=restVitals(bard,next.vitals,true,"2014","night");
  assert.equal(full.spent,1);
  assert.throws(()=>spend({...full,hp:1},()=>1),/unavailable/);
  const ally={spent:1,currentHp:4,maxHp:10};
  assert.equal(sing(0,ally,6,()=>assert.fail("No healing"),4),ally);
}

// A wizard with two Pact slots at the same tier as ordinary wizard slots
// must see the updated book in the Inn even with no Arcane Recovery choice.
for(const tiers of [[],[1]]){
  const character={...bard,class:"wizard",classFeatures:{classLevels:{wizard:3,warlock:2}},
    spells:{slotsUsed:{1:4},pactUsed:2}};
  let hook,recovered;
  const refreshed=[],messages=[];
  const resources={features:{},wind:false,rages:0,lay:0};
  function Harness(){
    hook=useRestMechanics({character,edition:"2014",resources,hp:10,spent:1,
      checkRest:()=>undefined,recover:(_,result)=>{recovered=result},
      toast:message=>messages.push(message),
      queryClient:{invalidateQueries:({queryKey})=>refreshed.push(queryKey)}});
    return null;
  }
  renderToStaticMarkup(React.createElement(Harness));
  const save=globalThis.fetch;
  try{
    globalThis.fetch=async(_,options)=>{
      const request=JSON.parse(options.body);
      arcaneRest(character,resources,request.long,request.arcaneRecovery,request.edition);
      return Response.json({resources,vitals:{hp:10,spent:1},clock:{}});
    };
    await hook.handleShortRest(tiers);
  }finally{globalThis.fetch=save}
  assert.equal(recovered.vitals.hp,10);
  assert.equal(character.spells.slotsUsed[1],2-tiers.length);
  assert.deepEqual(refreshed,[["threshold-session","lyra"],["/api/characters","lyra"]]);
  assert.match(messages[0].description,/Pact slots restored/);
}
// Only the temporary slot disappears. A permanent extra first-level slot
// and a separate custom fourth-level slot must both survive repeated rests.
for(const records of ["both","book","journal"]){
  const hero={class:"sorcerer",level:5,spells:{slotsMax:{1:6,2:3,3:2,4:1},slotsUsed:{1:6}}};
  const resources={features:{},wind:false,rages:0,lay:0};
  if(records!=="journal")hero.spells.bonusSlots={1:1};
  if(records!=="book")resources.features["arcane:slot:1"]=1;
  arcaneRest(hero,resources,false);
  assert.equal(hero.spells.slotsMax[1],6);
  for(let i=0;i<2;i++){
    arcaneRest(hero,resources,true);
    assert.deepEqual(hero.spells.slotsMax,{1:5,2:3,3:2,4:1});
    assert.deepEqual(hero.spells.slotsUsed,{});
    assert.equal(hero.spells.bonusSlots,undefined);
    assert.equal(resources.features["arcane:slot:1"],undefined);
  }
}
{
  const other={class:"wizard",level:5,spells:{slotsMax:{1:5},bonusSlots:{1:1}}};
  arcaneRest(other,{features:{}},true);
  assert.deepEqual(other.spells.slotsMax,{1:5});
  assert.deepEqual(other.spells.bonusSlots,{1:1});
}
{
  const mixed={class:"sorcerer",level:5,classFeatures:{classLevels:{sorcerer:3,wizard:2}},spells:{slotsUsed:{1:4}}};
  arcaneRest(mixed,{features:{"arcane:slot:1":1}},true);
  assert.deepEqual(mixed.spells.slotsMax,{1:4,2:3,3:2});
}
console.log("2014 Song of Rest after zero healing and multiclass Pact slot refresh and Flexible Casting recovery passed");

import {restMounts,mountedOptions} from "../server/mounted.ts";
import {recoverAbilities} from "../shared/rulesEngine/abilities.ts";
import {setup,frame} from "../shared/rulesEngine/battle.ts";
{
  const id="x".repeat(80),damage="mount:damage:"+id,dice="mount:dice:"+id;
  const rider={...bard,class:"fighter",inventory:[{id,name:"Warhorse"},{id:"lost",name:"Camel"}]};
  const before={features:{[damage]:14,"mount:fallen:lost":1,"mount:damage:lost":15,"mount:dice:lost":1}};
  let saved=before;
  const rest=(long,face=1)=>{
    const ledger=recoverAbilities(saved,long,"2014");
    const events=restMounts(rider,ledger,long,"2014",()=>face);
    saved=setup.shape.resources.parse(JSON.parse(JSON.stringify(ledger)));
    return events;
  };
  for(let i=1;i<=3;i++){
    const events=rest(false);
    assert.equal(events[0].sides,10);
    assert.equal(saved.features[dice],i);
    assert.equal(saved.features[damage],14-i*2);
  }
  assert.equal(before.features[damage],14);
  assert.deepEqual(rest(false),[]);
  assert.equal(saved.features[damage],8);
  assert.deepEqual(rest(true),[]);
  assert.equal(saved.features[dice],2);
  assert.equal(saved.features[damage],undefined);
  assert.equal(saved.features["mount:fallen:lost"],1);
  assert.equal(saved.features["mount:dice:lost"],1);
  assert.deepEqual(mountedOptions(rider,{rules:{edition:"2014"},resources:saved}).map(m=>m.hp),[19]);
  assert.deepEqual(rest(false),[]);
  rest(true);rest(true);
  assert.equal(saved.features[dice],undefined);
}
{
  const rider={...bard,race:"gnome",inventory:[{id:"m",name:"Mastiff"},{id:"c",name:"Camel"}]};
  const used={features:{"mount:damage:m":4,"mount:damage:c":12}};
  assert.deepEqual(restMounts(rider,used,false,"2024",()=>assert.fail("preview")),[]);
  const events=restMounts(rider,used,false,"2014",()=>1);
  assert.deepEqual(events.filter(e=>e.kind==="roll").map(e=>e.sides),[8,6,10,6]);
  assert.equal(used.features["mount:damage:m"],1);
  assert.equal(used.features["mount:damage:c"],8);
  const next=restMounts(rider,used,false,"2014",s=>s);
  assert.deepEqual(next.filter(e=>e.kind==="roll").map(e=>e.sides),[10,6]);
  assert.equal(used.features["mount:damage:c"],undefined);
}
console.log("Injured mounts spend individual Hit Dice, benefit from Song of Rest and never revive from a rest");

import {consumeBudget,spellBudget} from "../shared/rulesEngine/casting.ts";

// Inn ruling for crossing a level boundary without an intervening rest:
// the spent Pact slots change tier with their pool. No free refresh, and
// the new tier must never steal the wizard's short-rest recovery.
for(const [from,to,oldTier,newTier] of [[2,3,1,2],[4,5,2,3],[6,7,3,4],[8,9,4,5]]){
  const hero={class:"wizard",level:from+10,classFeatures:{classLevels:{wizard:10,warlock:from}},spells:{}};
  const spend=tier=>{hero.spells=JSON.parse(JSON.stringify(consumeBudget(hero,tier)))};
  spend(oldTier);spend(oldTier);spend(oldTier); // 2 Pact, 1 wizard
  spend(newTier); // wizard
  const before=structuredClone(hero.spells);
  hero.level=to+10;
  hero.classFeatures.classLevels.warlock=to;
  assert.deepEqual(spellBudget(hero).used,{[oldTier]:1,[newTier]:3});
  assert.deepEqual(hero.spells,before);
  assert.deepEqual(spellBudget(hero).pactSpent,{[newTier]:2});
  spend(newTier);
  assert.equal(hero.spells.pactClassLevel,to);
  assert.deepEqual(hero.spells.slotsUsed,{[oldTier]:1,[newTier]:4});
  for(let i=0;i<2;i++){
    arcaneRest(hero,{features:{}},false);
    assert.deepEqual(hero.spells.slotsUsed,{[oldTier]:1,[newTier]:2});
  }
  arcaneRest(hero,{features:{}},true);
  assert.deepEqual(hero.spells.slotsUsed,{});
}
{
  const hero={class:"warlock",level:2,spells:{}};
  hero.spells=consumeBudget(hero,1);
  hero.level=3;
  assert.deepEqual(spellBudget(hero).max,{2:2});
  assert.deepEqual(spellBudget(hero).used,{2:1});
  assert.throws(()=>consumeBudget(hero,1));
  arcaneRest(hero,{features:{}},false);
  assert.deepEqual(hero.spells.slotsMax,{2:2});
  assert.deepEqual(hero.spells.slotsUsed,{});
  hero.level=11;
  assert.deepEqual(spellBudget(hero).max,{5:3});
  hero.spells.slotsMax={2:4,3:1};
  assert.deepEqual(spellBudget(hero).max,{2:4,3:1});
}
console.log("Pact expenditure follows class level across tier changes, preserving ordinary slots on short rests");

import {revealInField,carryEffects,gameMs,enterEffects,enterFocus,leaveEffects,syncMageArmor} from "../server/innOngoing.ts";
import {featureOptions,runFeature} from "../server/innFeatures.ts";
import {createResolver,tick} from "../shared/rulesEngine/resolution.ts";
{
  const pc={...bard,dex:14,str:10,wis:10,int:12,cha:16,class:"fighter",inventory:[
    {name:"Shield",type:"armor",equipped:true,slot:"offHand",magicBonus:1}
  ]};
  const effect=(id,duration,source=pc.id)=>({name:id,id,duration,source,spellLevel:2});
  const f={hp:12,action:false,bonus:false,conditions:[effect("mage_armor",9600),effect("see_invisibility",600),
    effect("shield",1),effect("blur",5),effect("mage_armor",10,"other"),effect("see_invisibility",0)],party:[],enemies:[]};
  const b={frame:f,round:1,phase:"player",position:{q:0,r:0},slots:0,monsters:[],maxHp:30,
    levels:[5],rules:{edition:"2014"},initiative:{combatants:[]}};
  const start=gameMs({elapsedHours:3},12000),saved={hp:12,spent:0,ongoing:leaveEffects(b,pc,start)};
  assert.deepEqual(saved.ongoing.map(s=>s.id),["mage_armor","see_invisibility"]);
  const long=restVitals(pc,saved,true,"2014","camp");
  const end=gameMs({elapsedHours:11},12000);
  carryEffects(long,saved,pc,end);
  f.conditions=enterEffects(pc,JSON.parse(JSON.stringify(long)),end);
  assert.equal(f.conditions.length,1);
  assert.equal(f.conditions[0].duration,4800);
  assert.deepEqual(enterEffects(pc,long,end+4800*6000),[]);
  const events=[];
  syncMageArmor(b,pc,events);
  assert.equal(f.conditions[0].mageArmorAC,18);
  const id="dismiss-armor";
  assert.equal(featureOptions(pc,b).find(o=>o.id===id).cost,"Action");
  const r=createResolver(()=>assert.fail("dismissal rolled"));
  runFeature(pc,b,id,r);
  assert.ok(f.action);
  assert.deepEqual(leaveEffects(b,pc,end),[]);
  assert.throws(()=>runFeature(pc,b,id,r));
  f.conditions=enterEffects(pc,long,end);
  syncMageArmor(b,{...pc,inventory:[{name:"Leather Armor",type:"armor",equipped:true,slot:"chest"}]},events);
  assert.deepEqual(f.conditions,[]);
  assert.match(events[0].message,/armor equipped/);
  b.rules.edition="2024";
  f.conditions=enterEffects(pc,long,end);
  assert.ok(!featureOptions(pc,b).some(o=>o.id===id));
  console.log("Persisted effects honor the game clock, armor equipment, dismissal cost and preview separation.");
}

{
  const now=gameMs({elapsedHours:1},0);
  const image={id:"mirror_image",name:"Mirror Image",source:bard.id,images:3,duration:10,spellLevel:4};
  const leave=condition=>leaveEffects({rules:{edition:"2014"},frame:{conditions:[condition]}},bard,now);
  const saved={hp:12,spent:0,ongoing:leave(image)};
  assert.deepEqual(saved.ongoing,[{id:image.id,until:now+60000,spellLevel:4,images:3}]);
  assert.equal(enterEffects(bard,saved,now+59999)[0].duration,1);
  assert.deepEqual(enterEffects(bard,saved,now+60000),[]);
  const rested={hp:12,spent:0};
  carryEffects(rested,saved,bard,gameMs({elapsedHours:2},0));
  assert.equal(rested.ongoing,undefined);
  const restored=enterEffects(bard,JSON.parse(JSON.stringify(saved)),now+6000)[0];
  assert.deepEqual(restored,{...image,duration:9});
  for(const count of [2,1]){
    restored.images=count;
    restored.duration--;
    const next=leaveEffects({rules:{edition:"2014"},frame:{conditions:[restored]}},bard,now+6000);
    const held={hp:12,spent:0};
    carryEffects(held,{ongoing:next},bard,now+12000);
    const entry=enterEffects(bard,JSON.parse(JSON.stringify(held)),now+12000);
    assert.deepEqual(entry,[{...restored,duration:restored.duration-1}]);
    assert.equal(saved.ongoing[0].images,3);
  }
  for(const images of [0,undefined,null,4,-1,1.5,"3"]){
    assert.deepEqual(leave({...image,images}),[]);
    const malformed={ongoing:[{...saved.ongoing[0],images}]};
    assert.deepEqual(enterEffects(bard,malformed,now),[]);
    const next={...malformed};
    carryEffects(next,malformed,bard,now);
    assert.equal(next.ongoing,undefined);
  }
  assert.deepEqual(leave({...image,source:"somebody else"}),[]);
  assert.deepEqual(leave({...image,duration:0}),[]);
  assert.deepEqual(leaveEffects({rules:{edition:"2024"},frame:{conditions:[image]}},bard,now),[]);
  console.log("Mirror Image preserves surviving duplicates across encounters and expires at one minute or depletion.");
}

import {castSpell,stopFocus} from "../server/battleSpells.ts";
{
  const now=gameMs({elapsedHours:2},12000);
  const spell=(id,duration=10,spellLevel=4)=>({id,name:id.replaceAll("_"," "),source:bard.id,duration,spellLevel});
  const focus=c=>({spellName:c.name,spellLevel:c.spellLevel,roundsCast:0});
  const battle=(conditions=[],extra={})=>({rules:{edition:"2014"},frame:{
    hp:10,party:[],enemies:[],conditions,...extra
  }});
  const save=b=>({hp:b.frame.hp,spent:0,ongoing:leaveEffects(b,bard,now)});
  function resume(saved,extra={},edition="2014"){
    const b=battle([],extra),ongoing=enterEffects(bard,JSON.parse(JSON.stringify(saved)),now+6000);
    b.rules.edition=edition;
    b.frame.conditions.push(...ongoing);
    enterFocus(b,bard,ongoing);
    return b;
  }
  const shield=spell("shield_of_faith",100),mirror={...spell("mirror_image"),images:2};
  for(const [id,time] of [["blur",10],["greater_invisibility",10],["invisibility",600],
    ["stoneskin",600],["shield_of_faith",100],["bless",10]]){
    const c=spell(id,time),b=battle([c,mirror],{focus:focus(c)});
    const ledger=save(b);
    assert.deepEqual(ledger.ongoing[0],{id,until:now+6000*time,spellLevel:4,focus:true});
    assert.equal(enterEffects(bard,ledger,now+6000*time).length,0);
    const loaded=resume(ledger);
    assert.deepEqual(loaded.frame.focus,focus(c));
    assert.equal(loaded.frame.conditions[0].duration,time-1);
    assert.equal(loaded.frame.conditions[1].images,2);
    stopFocus(loaded,bard.id);
    assert.equal(loaded.frame.focus,undefined);
    assert.deepEqual(save(loaded).ongoing.map(c=>c.id),["mirror_image"]);
  }
  const bless=spell("bless"),active=focus(bless);
  for(const extra of [
    {},{focus:focus(shield)},{focus:active,hp:0},{focus:active,raging:true},
    {focus:active,party:[{conditions:[bless]}]},{focus:active,enemies:[{conditions:[bless]}]},
    {focus:{...active,spellLevel:2}}
  ])assert.deepEqual(save(battle([bless],extra)).ongoing,[]);
  assert.deepEqual(save(battle([{...bless,source:"ally"}],{focus:active})).ongoing,[]);
  const stunned=spell("stunned");
  assert.deepEqual(save(battle([stunned,bless],{focus:active})).ongoing,[]);
  const self=save(battle([bless,shield],{focus:focus(shield)}));
  assert.deepEqual(self.ongoing.map(e=>e.id),["shield_of_faith"]);
  const old={...self.ongoing[0]};
  delete old.focus;
  assert.deepEqual(resume({...self,ongoing:[old]}).frame.conditions,[]);
  assert.deepEqual(resume({...self,ongoing:[...self.ongoing,{...old,id:"bless",focus:true}]}).frame.conditions,[]);
  assert.deepEqual(resume({...self,hp:0}).frame.conditions,[]);
  assert.deepEqual(resume(self,{},"2024").frame.conditions,[]);
  assert.deepEqual(resume(self,{hp:0}).frame.conditions,[]);
  assert.deepEqual(resume(self,{conditions:[stunned]}).frame.conditions,[stunned]);
  assert.deepEqual(resume(self,{focus:active}).frame.focus,active);
  assert.deepEqual(resume(self,{focus:active}).frame.conditions,[]);
  const short={hp:10,spent:0},extended=spell("stoneskin",1200);
  const longCast=save(battle([extended],{focus:focus(extended)}));
  carryEffects(short,longCast,bard,now+3600000);
  assert.equal(enterEffects(bard,short,now+3600000)[0].duration,600);
  carryEffects(short,longCast,bard,now+7200000);
  assert.equal(short.ongoing,undefined);
  carryEffects(short,{...longCast,hp:0},bard,now);
  assert.equal(short.ongoing,undefined);
  console.log("One living caster carries one explicit self focus across travel, expiry, rest and dismissal.");
}

{
  const pip="companion-pip-nimblefingers",thrain="companion-thrain-ironforge",lirael="companion-lirael-whisper";
  const hero={...bard,wis:18,class:"cleric",
    spells:{prepared:["Bless","Shield of Faith"],slotsMax:{1:4},slotsUsed:{}}};
  function encounter(...ids){
    const party=ids.map((id,i)=>({id,currentHp:20,temporaryHp:0,conditions:[],position:{q:i+1,r:0}}));
    return {rules:{edition:"2014"},phase:"player",round:1,slots:0,position:{q:0,r:0},monsters:[],
      frame:{hp:20,temp:0,action:false,bonus:false,conditions:[],party,enemies:[]},
      initiative:{combatants:[...ids,"player"].map(id=>({id,name:id,maxHp:20}))}};
  }
  const cast=(b,spell,target)=>castSpell(b,hero,{kind:"cast",spell,target,tier:1},createResolver(()=>10));
  const save=b=>({hp:20,spent:0,ongoing:leaveEffects(b,hero,0)});
  function restore(saved,...ids){
    const battle=encounter(...ids);
    const effects=enterEffects(hero,JSON.parse(JSON.stringify(saved)),6000);
    battle.frame.conditions.push(...effects);
    enterFocus(battle,hero,effects);
    return battle;
  }
  const b=encounter(thrain,pip,lirael);
  cast(b,"Bless","player");
  const saved=save(b);
  assert.deepEqual(saved.ongoing,[{id:"bless",focus:true,spellLevel:1,until:60000,targets:["player",thrain,pip]}]);
  const reloaded=restore(saved,pip,lirael,thrain);
  const f=reloaded.frame;
  assert.equal(f.focus.spellName,"bless");
  assert.deepEqual(f.party.map(a=>a.conditions.length),[1,0,1]);
  assert.equal(f.conditions[0].duration,9);
  assert.equal(f.party[0].conditions[0].duration,9);
  assert.notEqual(f.conditions[0],f.party[0].conditions[0]);
  assert.equal(f.conditions[0].targets,undefined);
  // No recipient substitution on changed roster. No revival of a dispelled effect.
  f.party[0].conditions=[];
  const next=restore(save(reloaded),thrain,pip);
  assert.deepEqual(next.frame.party.map(a=>a.conditions.length),[1,0]);
  stopFocus(next,hero.id);
  assert.deepEqual(save(next).ongoing,[]);
  assert.deepEqual(next.frame.party[0].conditions,[]);
  const protection=encounter(pip);
  cast(protection,"Shield of Faith",pip);
  const ally=save(protection);
  assert.deepEqual(ally.ongoing[0].targets,[pip]);
  const shielded=restore(ally,lirael,pip);
  assert.deepEqual(shielded.frame.conditions,[]);
  assert.equal(shielded.frame.party[1].conditions[0].id,"shield_of_faith");
  assert.equal(shielded.frame.focus.spellName,"shield of faith");
  assert.equal(restore(ally,thrain).frame.focus,undefined);
  assert.deepEqual(hero.spells.slotsUsed,{1:2});

  const group={...saved,ongoing:[{id:"invisibility",focus:true,spellLevel:3,until:3600000,targets:["player",thrain]}]};
  const travel={hp:20,spent:0};
  carryEffects(travel,group,hero,6000);
  assert.equal(revealInField(travel),true);
  assert.equal(revealInField(travel),false);
  assert.deepEqual(group.ongoing[0].targets,["player",thrain]);
  assert.deepEqual(travel.ongoing[0].targets,[thrain]);
  const hidden=restore(travel,pip,thrain);
  assert.equal(hidden.frame.focus.spellLevel,3);
  assert.deepEqual(hidden.frame.conditions,[]);
  assert.equal(hidden.frame.party[1].conditions[0].id,"invisibility");
  for(const targets of [[],null,thrain,[thrain,thrain],["summon-1"],["companion-fake"],[pip,thrain,"player"]]){
    const bad={...group,ongoing:[{...group.ongoing[0],targets}]};
    assert.deepEqual(enterEffects(hero,bad,0),[]);
  }
  console.log("Recruited spell recipients survive reordering, slot debits, dispels and field casting by stable ID.");
}

{
  const ally="companion-pip-nimblefingers";
  const ledger={hp:15,spent:0,ongoing:[
    {id:"bless",spellLevel:1,focus:true,targets:["player",ally],until:60000},
    {id:"mirror_image",images:2,spellLevel:2,until:60000},
    {id:"mage_armor",spellLevel:1,until:28800000}
  ]};
  function enter(now){
    const effects=enterEffects(bard,ledger,now);
    const b={rules:{edition:"2014"},frame:{hp:15,temp:0,conditions:[...effects],raging:false,
      action:false,bonus:false,enemies:[],party:[{id:ally,currentHp:10,temporaryHp:0,position:{q:1,r:0},conditions:[]}]}};
    enterFocus(b,bard,effects);
    b.frame=frame.parse(JSON.parse(JSON.stringify(b.frame)));
    return b;
  }
  const initial=structuredClone(ledger.ongoing);
  for(const now of [0,1,1099,5999,6000,6120,10100,22000,30000,38000,39000]){
    const battle=enter(now);
    assert.equal(battle.frame.party[0].conditions[0].elapsedMs??0,now%6000);
    ledger.ongoing=leaveEffects(battle,bard,now);
    assert.deepEqual(ledger.ongoing,initial);
  }
  const fighting=enter(40001);
  for(const actor of [fighting.frame,...fighting.frame.party])actor.conditions=tick(actor.conditions);
  ledger.ongoing=leaveEffects(fighting,bard,40001);
  assert.deepEqual(ledger.ongoing.map(c=>c.until),[54000,54000,28794000]);
  assert.equal(enter(53999).frame.conditions[0].elapsedMs,5999);
  assert.deepEqual(enter(54000).frame.conditions.map(c=>c.id),["mage_armor"]);
  assert.deepEqual(enter(28794000).frame.conditions,[]);
  console.log("Repeated exits preserve partial rounds for self and group effects. One battle round costs exactly six seconds.");
}

{
  const armor={id:"armor_of_agathys",name:"Armor of Agathys",spellLevel:3,duration:600,source:bard.id};
  const blur={id:"blur",name:"Blur",spellLevel:2,duration:10,source:bard.id};
  const fresh=(temp=0)=>({rules:{edition:"2014"},frame:{hp:15,temp,conditions:[],raging:false,
    action:false,bonus:false,enemies:[],party:[]}});
  const restore=(ledger,now,temp=0,edition="2014")=>{
    const b=fresh(temp),effects=enterEffects(bard,JSON.parse(JSON.stringify(ledger)),now);
    b.rules.edition=edition;
    b.frame.conditions.push(...effects);
    enterFocus(b,bard,effects);
    b.frame=frame.parse(JSON.parse(JSON.stringify(b.frame)));
    return b;
  };
  const b=fresh(9);
  b.frame.conditions.push(armor,blur);
  b.frame.focus={spellName:"blur",spellLevel:2,roundsCast:0};
  const ledger={hp:b.frame.hp,spent:0,ongoing:leaveEffects(b,bard,0)};
  const saved=ledger.ongoing.find(c=>c.id===armor.id);
  assert.deepEqual(saved,{id:armor.id,spellLevel:3,until:3600000,temp:9});
  const loaded=restore(ledger,2450);
  assert.equal(loaded.frame.focus.spellName,"blur");
  assert.equal(loaded.frame.temp,9);
  assert.deepEqual(loaded.frame.conditions.find(c=>c.id===armor.id),{...armor,elapsedMs:2450});
  loaded.frame.temp=2;
  const after={hp:15,spent:0,ongoing:leaveEffects(loaded,bard,2450)};
  assert.equal(saved.temp,9);
  assert.equal(restore(after,3599999).frame.temp,2);
  assert.equal(restore(after,3600000).frame.temp,0);
  assert.equal(restore(after,1,0,"2024").frame.temp,0);
  const occupied=restore(after,1,4);
  assert.equal(occupied.frame.temp,4);
  assert.ok(!occupied.frame.conditions.some(c=>c.id===armor.id));
  const rested={hp:20,spent:0};
  carryEffects(rested,after,bard,3600000);
  assert.equal(rested.ongoing,undefined);
  for(const temp of [0,-1,16,2.5,"1",null,undefined]){
    const test=fresh(0);
    test.frame.temp=temp;
    test.frame.conditions.push(armor);
    assert.deepEqual(leaveEffects(test,bard,0),[]);
    assert.deepEqual(enterEffects(bard,{ongoing:[{...saved,temp}]},0),[]);
  }
  for(const spellLevel of [0,1,10,2.5,undefined]){
    assert.deepEqual(enterEffects(bard,{ongoing:[{...saved,spellLevel}]},0),[]);
  }
  assert.deepEqual(enterEffects(bard,{ongoing:[saved,saved]},0),[]);
  const other=fresh(3);
  other.frame.conditions.push({...armor,source:"other"});
  assert.deepEqual(leaveEffects(other,bard,0),[]);
  console.log("Armor of Agathys travels with only its remaining temporary HP, independently of concentration.");
}

// A custom single-class book can hold non-Pact slots, including one at
// the same tier as the warlock's two Pact slots. Repeated rests cannot
// recharge those extra grants simply because warlock is the only class.
{
  const warlock={level:5,class:"warlock",spells:{slotsMax:{1:1,3:3},slotsUsed:{}}};
  const use=tier=>{warlock.spells=JSON.parse(JSON.stringify(consumeBudget(warlock,tier)))};
  use(1);use(3);use(3);use(3);
  const preview=structuredClone(warlock);
  assert.equal(warlock.spells.pactUsed,2);
  const resources={features:{"arcane:arcanum:6":1}};
  for(let i=0;i<3;i++){
    arcaneRest(warlock,resources,false);
    assert.deepEqual(warlock.spells.slotsUsed,{1:1,3:1});
    assert.equal(warlock.spells.pactUsed,undefined);
    assert.equal(resources.features["arcane:arcanum:6"],1);
    assert.throws(()=>consumeBudget(warlock,1),/exhausted/);
    use(3);use(3);
    assert.throws(()=>consumeBudget(warlock,3),/exhausted/);
  }
  arcaneRest(warlock,resources,true);
  assert.deepEqual(warlock.spells.slotsUsed,{});
  assert.deepEqual(warlock.spells.slotsMax,{1:1,3:3});
  assert.deepEqual(resources.features,{});
  arcaneRest(preview,{features:{}},false,[],"2024");
  assert.deepEqual(preview.spells.slotsUsed,{});
}

// The second requested tier is invalid. Neither the preceding selection
// nor the once-per-day use should be charged on a failed recovery.
for(const [maximum,used] of [[2,0.5],[2,3],[2.5,1]]){
  const pc={class:"wizard",level:5,spells:{slotsMax:{1:4,2:maximum},slotsUsed:{1:2,2:used}}};
  const resources={features:{}};
  const before=structuredClone(pc);
  assert.throws(()=>arcaneRest(pc,resources,false,[1,2]),/Arcane Recovery limit/);
  assert.deepEqual(pc,before);
  assert.deepEqual(resources.features,{});
}
console.log("2014 Pact recovery respects custom grants and invalid Arcane Recovery selections commit no changes");

// Losing both responses must not change the Arcane Recovery payment on
// the next click or skip refreshing the book after a confirmed retry.
{
  const character={...bard,class:"wizard"};
  let hook;
  const attempts=[],refreshes=[],messages=[],recovered=[];
  function Harness(){
    hook=useRestMechanics({character,edition:"2014",resources:{wind:false,rages:0,lay:0},hp:10,spent:0,
      checkRest:()=>undefined,recover:(_,result)=>recovered.push(result),
      toast:m=>messages.push(m),queryClient:{invalidateQueries:({queryKey})=>refreshes.push(queryKey)}});
    return null;
  }
  renderToStaticMarkup(React.createElement(Harness));
  const original=globalThis.fetch;
  try{
    globalThis.fetch=async(_,options)=>{
      attempts.push(options.body);
      if(attempts.length<3)throw Error("lost response");
      return Response.json({resources:{},vitals:{hp:10,spent:0},clock:{}});
    };
    await hook.handleShortRest([1]);
    assert.equal(recovered.length,0);
    await hook.handleShortRest([]);
    assert.equal(attempts.length,3);
    assert.equal(new Set(attempts).size,1);
    assert.deepEqual(JSON.parse(attempts[2]).arcaneRecovery,[1]);
    assert.equal(recovered.length,1);
    assert.deepEqual(refreshes,[["threshold-session",character.id],["/api/characters",character.id]]);
    assert.match(messages.at(-1).description,/Arcane Recovery/);
  }finally{globalThis.fetch=original}
}

// The 2014 minimum applies to the total, and a second pendant never
// doubles it again. Roll records keep the actual die and modifier.
const pendant={id:"pendant",name:"Periapt of Wound Closure",equipped:true,attuned:true};
{
  const roll=(pc,face,edition="2014",song=0,hp=1)=>care(pc,{hp,spent:0,rest:"camp",song},
    {edition,action:{kind:"die",rest:"camp",expected:0}},s=>s===6?2:face);
  const sturdy={...bard,con:16,classFeatures:{feats:["Durable"]}};
  assert.equal(roll(sturdy,1).vitals.hp,7);
  assert.equal(roll(sturdy,8).vitals.hp,12);
  assert.equal(roll({...sturdy,con:8},1).vitals.hp,3);
  const wearer={...sturdy,inventory:[pendant,{...pendant,id:"other"}]};
  const combined=roll(wearer,1,"2014",6);
  assert.equal(combined.vitals.hp,1+2*6+2);
  assert.equal(combined.vitals.spent,1);
  assert.equal(combined.vitals.song,0);
  assert.deepEqual(combined.events.filter(e=>e.kind==="roll").map(e=>e.total),[4,2]);
  assert.equal(roll(wearer,8).vitals.hp,1+2*(8+3));
  assert.equal(roll(wearer,1,"2024").vitals.hp,5);
  const max=restVitals(wearer,{hp:1,spent:0},true,"2014","night").hp;
  assert.equal(roll(wearer,8,"2014",6,max-1).vitals.hp,max);
  for(const invalid of [{equipped:false},{attuned:false},{quantity:0},{name:"Periapt of Health"}]){
    const pc={...sturdy,inventory:[{...pendant,...invalid}],equipment:{neck:pendant}};
    assert.equal(roll(pc,1).vitals.hp,7);
  }
  const multiclass={...wearer,classFeatures:{classLevels:{bard:3,fighter:2}}};
  const spend=care(multiclass,{hp:1,rest:"camp",spent:2,spentByDie:{8:1,10:1}},
    {edition:"2014",action:{kind:"die",sides:10,rest:"camp",expected:2}},()=>2);
  assert.equal(spend.vitals.hp,11);
  assert.deepEqual(spend.vitals.spentByDie,{8:1,10:2});
}
console.log("Durable and attuned Periapt recovery apply once to the chosen Hit Die, excluding Song of Rest.");

import {deathSave,fall} from "../server/actorTurns.ts";
{
  const pc={...bard,inventory:[pendant]};
  const initial={rules:{edition:"2014"},frame:{hp:0,party:[],conditions:[]},
    deathSaves:{player:{successes:1,failures:2,stable:false,dead:false}},
    initiative:{combatants:[{id:"player",name:pc.name}]}};
  const state=structuredClone(initial);
  const r=createResolver(()=>assert.fail("Wearer is stable before the death save"));
  assert.equal(deathSave(state,"player",r,pc),false);
  assert.equal(state.frame.hp,0);
  assert.deepEqual(state.deathSaves.player,{successes:0,failures:0,stable:true,dead:false});
  assert.match(r.events[0].message,/Periapt/);
  fall(state,"player",4,20,r,true);
  assert.equal(state.deathSaves.player.failures,1);
  assert.ok(!state.deathSaves.player.stable);
  const reloaded=JSON.parse(JSON.stringify(state));
  deathSave(reloaded,"player",r,pc);
  assert.ok(reloaded.deathSaves.player.stable);
  fall(reloaded,"player",20,20,r,true);
  deathSave(reloaded,"player",r,pc);
  assert.ok(reloaded.deathSaves.player.dead);
  for(const reason of ["unattuned","preview"]){
    const replay=structuredClone(initial),hero=structuredClone(pc);
    if(reason==="unattuned")hero.inventory[0].attuned=false;
    else replay.rules.edition="2024";
    const resolver=createResolver(()=>1,replay.rules);
    deathSave(replay,"player",resolver,hero);
    assert.ok(replay.deathSaves.player.dead);
    assert.equal(resolver.events.filter(e=>e.kind==="roll").length,1);
  }
}
console.log("Periapt stabilizes a dying wearer before the save, never prevents death from later damage.");

{
  // Field care must use the same selected recipients and actual game clock
  // as a fresh battle, even when the party list has been reordered.
  const beacon={id:"beacon_of_hope",spellLevel:3,focus:true,until:60000};
  const drink=(targets,now,edition="2014")=>care(
    {...bard,inventory:[{name:"Potion of Healing",quantity:1}]},
    {hp:1,spent:0,ongoing:[{...beacon,targets}]},
    {edition,action:{kind:"drink",name:"Potion of Healing"}},()=>1,now).vitals.hp;
  assert.equal(drink(undefined,59999),11);
  assert.equal(drink(["player"],60000),5);
  assert.equal(drink(["player"],0,"2024"),5);
  const ally="companion-"+(await import("../shared/innParty.ts")).innParty(5)[0].id;
  assert.equal(drink([ally],59999),5);
  assert.equal(drink([ally,"player"],59999),11);
  const ward={id:"death_ward",spellLevel:4,until:9000};
  const other={...ward,targets:[ally]};
  const restore=(...ongoing)=>enterEffects(bard,{hp:1,spent:0,ongoing},1000);
  assert.deepEqual(restore(other,other,{...ward,spellLevel:3},{...ward,targets:["player"]}),[]);
  const conditions=restore(ward,other);
  const b={frame:{conditions,party:[]},rules:{edition:"2014"}};
  enterFocus(b,bard,conditions);
  assert.equal(b.frame.conditions.length,1);
  assert.equal(b.frame.conditions[0].elapsedMs,4000);
  assert.deepEqual(leaveEffects(b,bard,1000),[ward]);
}

import {advanceBattle,entryComponent} from "../server/battleEngine.ts";
import {carryGuardians,enterGuardians,guardianTerrain,leaveGuardians} from "../server/guardianTravel.ts";
{
  const map={quest:"q",zone:"cave",salt:"dark",levels:[8],origin:{q:10,r:3},rules:{edition:"2014"}};
  const guardian=(q,id,rounds,dealt)=>({id:"guardian-prev-"+id,cells:[{q,r:0},{q:q+1,r:0},{q,r:1}],
    rounds,dealt,tier:4+id,dc:15+id,turn:"1:foe",entered:["foe"]});
  const b={...map,guardians:[guardian(2,0,4800,10),guardian(5,1,9600,55)]};
  const ground={};
  for(let q=-1;q<9;q++)for(let r=-1;r<=2;r++)ground[q+","+r]=5;
  const saved=leaveGuardians(b,1000);
  assert.equal(saved.length,2);
  const next={...map,origin:{q:11,r:3}};
  const restore=(time,site=next,list=saved,events=[])=>enterGuardians(site,list,time,ground,5,entryComponent,events);
  const restored=restore(1333);
  assert.equal(restored.guardians.length,2);
  const [first,second]=restored.guardians;
  assert.deepEqual(first.cells,[{q:1,r:0},{q:2,r:0},{q:1,r:1}]);
  assert.equal(first.entered,undefined);
  assert.equal(first.turn,undefined);
  assert.equal(first.dealt,10);
  assert.equal(second.dealt,55);
  assert.equal(second.dc,16);
  assert.equal(second.elapsedMs,333);
  assert.deepEqual(leaveGuardians({...next,guardians:restored.guardians},1333),saved);
  for(const g of restored.guardians)for(const {q,r} of g.cells){
    assert.equal(restored.ground[q+","+r],undefined);
    assert.equal(ground[q+","+r],5);
  }
  const previous={hp:0,spent:0,guardianEffects:saved};
  const cared={hp:1,spent:0};
  carryGuardians(cared,previous,2025);
  assert.deepEqual(cared.guardianEffects,saved);
  const rested={hp:10,spent:0};
  carryGuardians(rested,cared,gameMs({elapsedHours:8},1000));
  assert.deepEqual(rested.guardianEffects,[saved[1]]);
  carryGuardians(rested,rested,gameMs({elapsedHours:16},1000));
  assert.equal(rested.guardianEffects,undefined);
  assert.equal(restore(1333,{...map,levels:[9]}).guardians.length,0);
  assert.equal(restore(1333,{...map,rules:{edition:"2024"}}).guardians.length,0);
  assert.equal(restore(1333,{...map,salt:"different"}).guardians.length,0);
  const trace=[];
  const conflict=restore(1333,{...map,origin:{q:12,r:3}},saved,trace);
  assert.equal(conflict.guardians.length,1);
  assert.ok(trace.some(e=>e.message.includes("no room")));
  for(const patch of [{dealt:60},{dealt:-1},{tier:3},{dc:0},{cells:[{q:0,r:0}]},
    {cells:[{q:1,r:0},{q:2,r:0},{q:3,r:0}]},{until:1e12},{savedAt:2000}]){
    assert.equal(restore(1333,next,[{...saved[0],...patch}]).guardians.length,0);
  }
  assert.equal(restore(1333,next,[saved[0],structuredClone(saved[0])]).guardians.length,0);
  const enclosed={"0,0":5,"1,0":5,"2,0":5,"1,1":5,"3,0":5};
  assert.equal(enterGuardians(next,saved,1333,enclosed,2,entryComponent,[]).guardians.length,0);

  const pc={...bard,level:8,class:"cleric",wis:18,str:10,dex:10};
  const battle={...next,id:"camp",revision:0,round:1,phase:"player",position:{q:0,r:0},
    movement:0,slots:0,maxHp:30,guardians:[first],partyResources:{},
    frame:{hp:30,temp:0,action:false,bonus:false,conditions:[],party:[],
      enemies:[{id:"e",position:{q:3,r:0},conditions:[],currentHp:7,temporaryHp:0}]},
    monsters:[{id:"e",name:"Goblin",template:"goblin",ac:12,maxHp:7,resistances:[],immunities:[],vulnerabilities:[]}],
    initiative:{currentIndex:0,combatants:[{id:"player",name:"Lyra",type:"player",isActive:true},
      {id:"e",name:"Goblin",type:"enemy",isActive:true}]}};
  const noRoll=()=>assert.fail("movement rolled");
  const move={kind:"move",to:{q:1,r:0}};
  assert.throws(()=>advanceBattle(battle,enclosed,pc,move,noRoll),/Blocked/);
  assert.equal(enclosed["1,0"],5);
  assert.equal(battle.movement,0);
  battle.spiritualWeapon={position:{q:0,r:0},tier:2,rounds:5,source:"cleric"};
  advanceBattle(battle,enclosed,pc,{kind:"feature",id:"spiritual:2,0"},noRoll);
  assert.deepEqual(battle.spiritualWeapon.position,{q:2,r:0});
  delete battle.guardians;
  assert.equal(guardianTerrain(battle,enclosed)["1,0"],5);
  advanceBattle(battle,enclosed,pc,move,noRoll);
  assert.equal(battle.position.q,1);
}
console.log("Guardian footprints, fixed damage budgets, fractional duration, travel, care, rest and blocked movement passed");

// Field Revivify shares normal casting and material rules with combat.
{
  const target="companion-thrain-ironforge",now=1_000_000;
  const fresh=()=>({
    id:"healer",name:"Healer",class:"cleric",subclass:"Life Domain",race:"human",level:5,
    wis:16,con:14,inventory:[{name:"Diamond",quantity:4,value:"100 gp"}],
    spells:{prepared:["Cure Wounds"],slotsUsed:{}}
  });
  const dead={hp:0,spent:2,used:{1:1},wind:true,fallen:{dead:true,stable:false,successes:0,failures:3},
    revival:{savedAt:now-59_999,until:now+1}};
  const vitals={hp:999,spent:1,rest:"camp",song:6,allies:{[target]:dead,other:{...dead}}};
  const input={edition:"2014",action:{kind:"cast",spell:"Revivify",tier:3,target}};
  const noDie=()=>assert.fail("Revivify doesn't roll");
  for(const [change,check,time] of [
    [{},/one minute/,now+1],
    [{edition:"2024"},/one recently deceased recruit/,now],
    [{action:{...input.action,target:"other"}},/one recently deceased recruit/,now],
    [{action:{...input.action,tier:2}},/slot/,now],
    [{action:{...input.action,spell:"Cure Wounds"}},/Choose a healing spell|Already at full health/,now]
  ]){
    const hero=fresh();
    assert.throws(()=>care(hero,vitals,{...input,...change},noDie,time),check);
    assert.equal(hero.inventory[0].quantity,4);
    assert.deepEqual(hero.spells.slotsUsed,{});
  }
  const noDiamonds=fresh();
  noDiamonds.inventory=[];
  assert.throws(()=>care(noDiamonds,vitals,input,noDie,now),/diamonds worth 300 gp/);
  const hero=fresh();
  const result=care(hero,vitals,input,noDie,now);
  assert.equal(result.vitals.hp,vitals.hp);
  assert.equal(result.vitals.rest,undefined);
  assert.equal(result.vitals.song,undefined);
  assert.equal(vitals.rest,"camp");
  assert.equal(result.vitals.spent,1);
  assert.deepEqual(result.vitals.allies[target],{hp:1,spent:2,used:{1:1},wind:true});
  assert.deepEqual(result.vitals.allies.other,dead);
  assert.equal(dead.hp,0);
  assert.equal(hero.inventory[0].quantity,1);
  assert.deepEqual(hero.spells.slotsUsed,{3:1});
  assert.throws(()=>care(hero,result.vitals,input,noDie,now),/one recently deceased recruit/);
}
