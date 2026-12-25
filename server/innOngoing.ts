import type {Character} from "@shared/schema";
import {hourMs,type InnVitals,type RestClock} from "@shared/expedition";
import type {Battle} from "@shared/rulesEngine/battle";
import type {Status,Trace} from "@shared/rulesEngine/resolution";
import {calculateACWithBreakdown,getAbilityMod} from "@shared/combatStats";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {MONSTER_REGISTRY} from "@shared/innMonsters";

// Only non-concentration spells cast by the hero on themselves cross this
// boundary. Targets, zones, encounter IDs and derived AC never enter the ledger.
const names={mage_armor:"Mage Armor",see_invisibility:"See Invisibility",mirror_image:"Mirror Image"} as const;
type Id=keyof typeof names;
const known=(id:string):id is Id=>Object.hasOwn(names,id);
// An expiring or incomplete save must never recreate destroyed duplicates.
// Only the casting action can grant a new set of three.
function survives(c:{id:string;images?:number}){
  return c.id!=="mirror_image"||c.images===1||c.images===2||c.images===3;
}
const roundMs=6000;
export const gameMs=(clock:RestClock|undefined|null,worldMs:number)=>worldMs+(clock?.elapsedHours??0)*hourMs;

export function leaveEffects(b:Battle,hero:Character,now:number){
  if(b.rules.edition!=="2014")return [];
  return b.frame.conditions.flatMap(c=>c.source===hero.id&&known(c.id)&&c.duration>0&&survives(c)?
    [{id:c.id,spellLevel:c.spellLevel,until:now+c.duration*roundMs,
      ...(c.id==="mirror_image"?{images:c.images}:{})}]:[]);
}

export function carryEffects(v:InnVitals,prior:InnVitals|null|undefined,hero:Character,now:number){
  const saved=prior?.ongoing?.filter(c=>known(c.id)&&c.until>now&&survives(c)&&
    (c.id!=="mage_armor"||!calculateACWithBreakdown(hero,"2014").armorType));
  if(saved?.length)v.ongoing=saved;
  else delete v.ongoing;
}

export function enterEffects(hero:Character,prior:InnVitals|null|undefined,now:number):Status[]{
  return (prior?.ongoing??[]).flatMap(c=>{
    if(!known(c.id)||!(c.until>now)||!survives(c))return [];
    return [{id:c.id,name:names[c.id],source:hero.id,spellLevel:c.spellLevel,duration:Math.ceil((c.until-now)/roundMs),
      ...(c.id==="mirror_image"?{images:c.images}:{})}];
  });
}

// Armor replaces the base calculation, not a shield or other AC bonuses.
// Re-evaluate from the locked sheet after equipment or form changes.
export function syncMageArmor(b:Battle,hero:Character,events:Trace){
  if(b.rules.edition!=="2014")return;
  const armor=b.frame.conditions.find(c=>c.id==="mage_armor"&&c.source===hero.id&&c.duration>0);
  if(!armor)return;
  if(b.wild){
    armor.mageArmorAC=13+getAbilityMod(MONSTER_REGISTRY[b.wild.form].abilityScores.dex);
    return;
  }
  const sheet=resolveCharacter(hero).hero,ac=calculateACWithBreakdown(sheet,"2014");
  if(ac.armorType){
    b.frame.conditions=b.frame.conditions.filter(c=>c!==armor);
    events.push({kind:"effect",message:"Mage Armor ends · armor equipped"});
    return;
  }
  armor.mageArmorAC=13+getAbilityMod(sheet.dex)+ac.shieldBonus+ac.shieldMagicBonus+ac.otherBonuses;
}
