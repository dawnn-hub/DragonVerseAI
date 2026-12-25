// Run only against a disposable PostgreSQL instance after db:push.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {spells,spellClasses} from "../shared/schema.ts";
import {lookupSpellClasses} from "../server/spellSlots.ts";
import {spellSource} from "../shared/rulesEngine/casting.ts";
import {resolveCharacter} from "../shared/rulesEngine/character.ts";

const hero={class:"wizard",level:6,classFeatures:{classLevels:{wizard:5,cleric:1}},
  spells:{known:["Test Prayer"]},race:"human",wis:14,int:16};
const rollback=new Error("fixture rollback");
await assert.rejects(db.transaction(async tx=>{
  const [row]=await tx.insert(spells).values({name:"Test Prayer",slug:"test-prayer",level:1,
    school:"evocation",castingTime:"action",range:"self",components:"V",duration:"instantaneous",description:"test"}).returning();
  await tx.insert(spellClasses).values({spellId:row.id,className:"cleric"});
  await lookupSpellClasses(tx,hero,"TEST PRAYER");
  const projected=resolveCharacter({...hero}).hero;
  assert.equal(spellSource(projected,"Test Prayer",1),"cleric");
  assert.equal(spellSource(projected,"Test Prayer",2),undefined);
  throw rollback;
}),e=>e===rollback);
console.log("Multiclass spell catalog transaction and projection passed");
await db.$client.end();
