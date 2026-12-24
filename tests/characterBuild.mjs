// Run with node --import tsx tests/characterBuild.mjs
import assert from "node:assert/strict";
import { ancestryScores, resolveBuild, startingHP } from "../shared/characterBuild.ts";
import { calculateMaxHP } from "../shared/combatStats.ts";
import { insertCharacterSchema, backgroundDetailsSchema } from "../shared/schema.ts";
import { getAllRacesDetailed, getAllClassesDetailed, getAllBackgrounds } from "../server/dndApi.ts";

const original=globalThis.fetch;
try {
  globalThis.fetch=async()=>({ok:false});
  const races=await getAllRacesDetailed();
  const classes=await getAllClassesDetailed();
  const backgrounds=await getAllBackgrounds();
  for (const list of [races,classes,backgrounds]) {
    assert.equal(new Set(list.map(x=>x.slug)).size,list.length);
    assert.ok(list.every(x=>x.name && x.desc));
  }
  assert.ok(classes.length>=13 && backgrounds.length>=13 && races.length>=40);
  const elf=races.find(x=>x.slug==="elf");
  const half=ancestryScores(races.find(x=>x.slug==="half-elf"),"");
  assert.equal(half.cha,2);
  assert.equal(half.dex,0);
  const bonus=ancestryScores(elf,"high-elf");
  const {scores,sources}=resolveBuild({str:14,dex:15,con:13,int:12,wis:10,cha:8},bonus);
  assert.equal(scores.dex,17);
  assert.equal(scores.int,13);
  assert.equal(sources.dex.base,15);
  const backgroundDetails=backgroundDetailsSchema.parse({ideals:["Hope"],hpRolls:[1,3,7,10]});
  const hero=insertCharacterSchema.parse({name:"Briar",class:"fighter",race:"elf",level:5,backgroundDetails,...scores});
  assert.equal(calculateMaxHP(hero),36);
  assert.equal(calculateMaxHP({...hero,level:6}),43);
  assert.equal(startingHP(6,3,-2,[1,1]),6);
  assert.equal(calculateMaxHP({...hero,backgroundDetails:null}),39);
  globalThis.fetch=async()=>({ok:true,json:async()=>({results:[{slug:"elf",name:"Elf",desc:"Test"}, {slug:"elf",name:"Elf",desc:""}]})});
  const merged=(await getAllRacesDetailed()).filter(r=>r.slug==="elf");
  assert.equal(merged.length,1);
  assert.equal(merged[0].desc,"Test");
  assert.ok(merged[0].subraces.some(s=>s.slug==="high-elf"));
  console.log("Character checks passed", {races:races.length,classes:classes.length,backgrounds:backgrounds.length});
} finally {
  globalThis.fetch=original;
}
