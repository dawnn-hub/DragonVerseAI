import test from "node:test";
import assert from "node:assert/strict";
import {hourMs} from "../shared/expedition.ts";
import {innParty} from "../shared/innParty.ts";
import {tick} from "../shared/rulesEngine/resolution.ts";
import {frame} from "../shared/rulesEngine/battle.ts";
import {activeVenom,carryVenom,enterVenom,recordVenom,venomParalyzes,venomPoisons} from "../server/venomLedger.ts";

const hero={id:"pc",name:"Alix",class:"fighter",race:"human",level:10,con:14};
const [ally,absent]=innParty(hero.level).map(n=>"companion-"+n.id);
const now=42000000000000,source="inn-spider-venom";
function encounter(edition="2014"){
  const party=[ally,"summon-1-0"].map(id=>({id,conditions:[],currentHp:2}));
  return {rules:{edition},summons:{ids:["summon-1-0"]},frame:{hp:1,conditions:[],party},
    initiative:{combatants:[{id:"player",name:hero.name},{id:ally,name:"Recruit"}]}};
}
function poison(duration=600){
  return ["poisoned","paralyzed"].map(id=>({id,name:id==="poisoned"?"Poisoned":"Paralyzed",source,duration}));
}
test("HP recovery does not end Giant Spider venom or refresh a partial round across travel",()=>{
  const b=encounter();
  b.frame.hp=0;
  b.frame.conditions=poison();
  const prior={venom:recordVenom(b,null,now)};
  assert.deepEqual(prior.venom,{player:now+hourMs});
  const reloaded=encounter(),events=[];
  enterVenom(reloaded,JSON.parse(JSON.stringify(prior.venom)),now+7001,events,hero);
  enterVenom(reloaded,prior.venom,now+7001,events,hero);
  assert.equal(events.length,1);
  assert.match(events[0].message,/Alix.*poisoned and paralyzed/);
  assert.equal(reloaded.frame.hp,1);
  const conditions=frame.shape.conditions.parse(reloaded.frame.conditions);
  assert.deepEqual(conditions,poison(599).map(c=>({...c,elapsedMs:1001})));
  assert.deepEqual(recordVenom(reloaded,prior,now+7001),prior.venom);
  reloaded.frame.conditions=tick(conditions);
  assert.deepEqual(recordVenom(reloaded,prior,now+7001),{player:now+hourMs-6000});
  const last=encounter();
  enterVenom(last,prior.venom,now+hourMs-1,[]);
  assert.equal(last.frame.conditions[0].elapsedMs,5999);
  last.frame.conditions=tick(last.frame.conditions);
  assert.equal(recordVenom(last,prior,now+hourMs),undefined);
});

test("a cured active recruit stays cured, dismissed recruits age, and transient IDs cannot carry venom",()=>{
  const b=encounter(),present=b.frame.party[0],events=[];
  const prior={venom:{[ally]:now+9000,[absent]:now+7000,"summon-1-0":now+8000,"inn-mount":now+8000}};
  enterVenom(b,prior.venom,now,events);
  assert.equal(events.length,1);
  assert.equal(present.conditions.length,2);
  assert.equal(b.frame.party[1].conditions.length,0);
  assert.deepEqual(recordVenom(b,prior,now),{[ally]:now+9000,[absent]:now+7000});
  present.conditions=[{...poison()[0],source:"other poison"},poison()[1]];
  b.frame.party[1].conditions=poison();
  const v={hp:1,spent:0,venom:recordVenom(b,prior,now)};
  assert.deepEqual(v.venom,{[absent]:now+7000});
  const fresh={hp:1,spent:0};
  carryVenom(fresh,v,now+6999);
  assert.deepEqual(fresh.venom,v.venom);
  carryVenom(fresh,v,now+7000);
  assert.equal(fresh.venom,undefined);
  assert.equal(v.venom[absent],now+7000);
});

test("the current sheet determines whether the poison and its linked paralysis apply",()=>{
  const ward=condition=>({name:"Ward",equipped:true,conditionImmunities:[condition]});
  for(const [pc,expected] of [[hero,2],[{...hero,class:"monk"},0],
    [{...hero,inventory:[ward("poisoned")]},0],[{...hero,inventory:[ward("paralyzed")]},1],
    [{...hero,inventory:[{...ward("paralyzed"),equipped:false}]},2]]){
    const b=encounter(),venom={player:now+6000,[ally]:now+6000};
    assert.equal(venomPoisons(pc),expected>0);
    assert.equal(venomParalyzes(pc),expected===2);
    enterVenom(b,venom,now,[],pc);
    assert.deepEqual(b.frame.conditions,poison(1).slice(0,expected));
    assert.deepEqual(b.frame.party[0].conditions,poison(1));
    assert.equal(recordVenom(b,null,now).player,expected?now+6000:undefined);
  }
});

test("stale and invalid clocks are discarded without opting the preview into 2014 venom",()=>{
  for(const until of [undefined,now,now-1,now+0.5,now+hourMs+1,NaN,Infinity,"invalid"]){
    assert.equal(activeVenom(until,now),false);
    const b=encounter(),events=[];
    enterVenom(b,{player:until},now,events);
    assert.deepEqual(events,[]);
    assert.deepEqual(b.frame.conditions,[]);
  }
  for(const c of [{duration:-1},{duration:601},{elapsedMs:6000},{elapsedMs:-1}]){
    const b=encounter();
    b.frame.conditions=[{...poison()[0],...c}];
    assert.equal(recordVenom(b,null,now),undefined);
  }
  const preview=encounter("2024"),prior={venom:{player:now+hourMs}};
  enterVenom(preview,prior.venom,now,[]);
  assert.deepEqual(preview.frame.conditions,[]);
  assert.deepEqual(recordVenom(preview,prior,now),prior.venom);
});
