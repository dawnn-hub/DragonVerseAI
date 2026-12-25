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
