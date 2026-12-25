// node --import tsx tests/innCoverage.mjs
// Emit the gaps as well as the totals. A metadata match does not prove support.
import assert from "node:assert/strict";
import {getAllClassesDetailed,getAllRacesDetailed} from "../server/dndApi.ts";
import {CLASS_ABILITY_REGISTRY} from "../shared/data/classAbilityRegistry.ts";
import {CLASS_FEATURES,SUBCLASS_OPTIONS} from "../shared/leveling.ts";
import {getRacialTraits} from "../shared/schema.ts";
import {resolveCharacter} from "../shared/rulesEngine/character.ts";
import {innAutomation,featSlots} from "../shared/rulesEngine/coverage.ts";
import {getCharacterCombatStats} from "../shared/combatStats.ts";
const original=globalThis.fetch;
globalThis.fetch=async()=>({ok:false});
try{
  const races=await getAllRacesDetailed(),classes=await getAllClassesDetailed();
  const missingTraits=races.filter(r=>!getRacialTraits(r.slug)).map(r=>r.slug);
  const missingFeatures=classes.filter(c=>!CLASS_FEATURES[c.slug]?.length).map(c=>c.slug);
  const missingSubclasses=classes.filter(c=>!SUBCLASS_OPTIONS[c.slug]?.length).map(c=>c.slug);
  assert.deepEqual({missingTraits,missingFeatures,missingSubclasses},{missingTraits:[],missingFeatures:[],missingSubclasses:[]});
  let projections=0;
  for(const cls of classes){
    const choices=SUBCLASS_OPTIONS[cls.slug]??[];
    for(const race of races){
      const hero={class:cls.slug,race:race.slug,level:1,str:10,dex:10,con:10,int:10,wis:10,cha:10};
      const stats=getCharacterCombatStats(hero);
      assert.ok(stats.ac>0&&stats.maxHp>0&&stats.speed>0,cls.slug+" "+race.slug);
      projections++;
    }
    for(const choice of choices){
      for(const level of [1,3,5,11,17,20]){
        const hero={class:cls.slug,subclass:choice.id,race:"human",level};
        const rules=resolveCharacter(hero);
        if(cls.slug!=="fighter"||choice.id!=="champion"||level<3)assert.equal(rules.criticalAt,20);
        assert.ok(rules.attacks>=1&&rules.attacks<=4);
      }
    }
  }
  assert.equal(featSlots("fighter",6),2);
  assert.equal(featSlots("wizard",6),1);
  for(const id of Object.keys(innAutomation))assert.ok(CLASS_ABILITY_REGISTRY[id],id);
  const manual=Object.keys(CLASS_ABILITY_REGISTRY).filter(id=>!innAutomation[id]);
  console.log(JSON.stringify({projections,classes:classes.length,races:races.length,subclasses:Object.values(SUBCLASS_OPTIONS).flat().length,
    missingTraits,missingFeatures,missingSubclasses,automatedInPart:Object.keys(innAutomation).length,manual},null,2));
}finally{globalThis.fetch=original}
