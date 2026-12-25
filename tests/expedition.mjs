import assert from 'node:assert/strict';
import {QuestOrchestrator} from '../client/src/lib/QuestOrchestrator.ts';
import {convertQuestTemplateToQuestBlock} from '../client/src/lib/questAdapter.ts';
import {MONSTER_REGISTRY} from '../shared/innMonsters.ts';
import {getHexNeighbors,hexKey} from '../shared/mapEngine.ts';
import {XP_THRESHOLDS} from '../shared/schema.ts';
import {restMember,equippedWeapon,rollWeaponDamage,castTier} from '../shared/expedition.ts';

const hurt = {class:"fighter",level:4,currentHp:2,maxHp:30,con:14,spent:1};
assert.equal(restMember(hurt,false,()=>0).currentHp,5);
assert.equal(restMember({...hurt,spent:4},false).currentHp,2);
assert.equal(restMember({...hurt,spent:4},true).spent,2);
assert.equal(restMember(hurt,true).currentHp,30);
assert.equal(castTier(1,0,{1:2}),1);
assert.equal(castTier(0,4,{4:1}),0);
assert.equal(castTier(1,3,{3:2}),3);
assert.equal(castTier(1,1,{4:2}),4);
const rolls=[1,6];
assert.equal(rollWeaponDamage("1d6",3,true,()=>rolls.shift()),10);
assert.equal(equippedWeapon({inventory:[{id:"s",name:"Sword",properties:["finesse"]}],equipment:{mainHand:"s"}}).properties,"finesse");

let count=0,encounters=0,cells=0;
for(let i=0;i<Number(process.env.TRIALS||12);i++){
  const levels=[[1],[2,1],[5,4,4,3],[12,11,10],[20]][i%5];
  const template={id:"test",name:"Test",description:"test",difficulty:"starter",patronId:"inn",rewards:{gold:5,xp:5},objectives:[],
    zones:["forest","cave","ruins"].map((theme,i)=>({name:theme,theme,size:"small",encounterDensity:"medium",portalGateItem:i===1?"Key":undefined}))};
  const quest=convertQuestTemplateToQuestBlock(template);
  const game=new QuestOrchestrator(quest,levels[0],"seed"+i,levels);
  for(const def of quest.zones){
    const state=game.getState(), zone=state.currentZone;
    assert.equal(zone.id,def.id);
    const seen=new Set();
    const queue=[zone.entrances[0]];
    for(const h of queue){
      const key=hexKey(h.q,h.r);
      if(seen.has(key)) continue;
      seen.add(key);
      for(const n of getHexNeighbors(h.q,h.r)) if(zone.hexes.get(hexKey(n.q,n.r))?.isWalkable) queue.push(n);
    }
    for(const [key,h] of zone.hexes){
      if(h.isRoad) assert.ok(h.isWalkable && !h.isWater);
      if(h.isWalkable) assert.ok(seen.has(key),JSON.stringify([key,zone.entrances,zone.id,seen.size,zone.hexes.size,i]));
    }
    for(const p of zone.portals) assert.ok(seen.has(hexKey(p.position.q,p.position.r)));
    cells+=seen.size;count++;
    assert.ok(state.encounters.length,def.id+" has no encounters");
    for(const e of state.encounters){
      const n=e.enemies.length;
      const multiplier=[1,1.5,2,2.5,3,4][(n===1?0:n===2?1:n<=6?2:3)+(levels.length<3?1:0)];
      assert.ok(n);
      const xp=e.enemies.reduce((sum,m)=>sum+MONSTER_REGISTRY[m.monsterId].experiencePoints,0);
      assert.ok(xp*multiplier < levels.reduce((sum,l)=>sum+XP_THRESHOLDS[l].hard,0),JSON.stringify({levels,xp,n}));
      for(const m of e.enemies) assert.ok(seen.has(hexKey(m.position.q,m.position.r)));
      assert.ok(game.triggerEncounterById(e.id));
      game.completeEncounter(e.id,false);
      assert.ok(game.triggerEncounterById(e.id));
      game.completeEncounter(e.id,true);
      assert.equal(game.triggerEncounterById(e.id),null);
      encounters++;
    }
    if(def.order===1) game.collectItem("Key");
    if(def.order<2){
      const exit=zone.portals.find(p=>p.type==="locked");
      assert.ok(exit);
      assert.ok(game.transitionToZone(exit.targetZoneId),JSON.stringify([...state.portalStates]));
    }
  }
}
console.log({count,encounters,cells});

import {getSpellEffect,calculateSpellDamage} from '../shared/spellcasting.ts';
assert.deepEqual(calculateSpellDamage(getSpellEffect("Magic Missile"),3,5,4),{dice:5,sides:4,bonus:5});
assert.equal(calculateSpellDamage(getSpellEffect("Fireball"),5,10,4).dice,10);
for(const [target,required,densities] of [["Giant Spider",8,["low","medium","high"]],["Animated Armor",4,["low","medium"]],["Goblin",10,["low","high"]],["Cave Creature",6,["medium","medium"]]]){
  const quest=convertQuestTemplateToQuestBlock({id:target,name:target,description:"hunt",difficulty:"starter",patronId:"inn",rewards:{gold:10,xp:10},
    objectives:[{type:"kill",target,count:required}],zones:densities.map((encounterDensity,i)=>({name:String(i),theme:i?"cave":"forest",size:i?"medium":"small",encounterDensity}))});
  const game=new QuestOrchestrator(quest,1,"starter",[1]);
  const enemies=[...game.getState().encounterCache.values()].flatMap(z=>z.encounters.flatMap(e=>e.enemies));
  const matches=enemies.filter(e=>MONSTER_REGISTRY[e.monsterId].name.includes(target)).length;
  console.log({target,matches,required});
  assert.ok(matches>=required);
}

const {canTrance,hourMs,restWindow}=await import("../shared/expedition.ts");
assert.equal(restMember({...hurt,currentHp:0},true).currentHp,0);
assert.equal(restMember({...hurt,spent:4},true,()=>0,"2024").spent,0);
const night=restWindow({},true,0);
assert.equal(night.elapsedHours,8);
assert.equal(restWindow(night,true,0).waitMinutes,960);
const breakTime=restWindow(night,false,0);
assert.equal(restWindow(breakTime,true,0).waitMinutes,900);
assert.equal(restWindow(breakTime,true,15*hourMs).waitMinutes,0);
console.log("Rest timing, zero HP and edition-specific Hit Dice passed");

const elf={race:"elf",subrace:"dark-elf"};
assert.equal(canTrance(elf,"2014"),true);
assert.equal(canTrance(elf,"2024"),false);
assert.equal(canTrance({race:"half-elf"},"2014"),false);
assert.equal(canTrance({race:"human"},"2014"),false);
const firstTrance=restWindow({},true,0,true);
assert.equal(firstTrance.elapsedHours,4);
assert.equal(firstTrance.lastLongEnd,4*hourMs);
assert.equal(restWindow(firstTrance,true,0,true).waitMinutes,1200);
assert.equal(restWindow(firstTrance,true,19*hourMs,true).waitMinutes,60);
assert.equal(restWindow(firstTrance,true,20*hourMs,true).lastLongEnd,28*hourMs);
assert.equal(restWindow(firstTrance,true,16*hourMs).lastLongEnd,28*hourMs);
