import type {Character} from "@shared/schema";
import {hourMs,type InnVitals,type RestClock,type OngoingSpell} from "@shared/expedition";
import type {Battle} from "@shared/rulesEngine/battle";
import {active,cannotAct,type Status,type Trace} from "@shared/rulesEngine/resolution";
import {calculateACWithBreakdown,getAbilityMod} from "@shared/combatStats";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {MONSTER_REGISTRY} from "@shared/innMonsters";

// Only spells maintained solely on the hero cross this boundary. Targets,
// zones, encounter IDs and derived AC never enter the ledger.
const names={
  mage_armor:"Mage Armor",see_invisibility:"See Invisibility",mirror_image:"Mirror Image",
  blur:"Blur",greater_invisibility:"Greater Invisibility",invisibility:"Invisibility",
  stoneskin:"Stoneskin",shield_of_faith:"Shield of Faith",bless:"Bless"
} satisfies Record<OngoingSpell["id"],string>;
const focusLevels={blur:2,greater_invisibility:4,invisibility:2,stoneskin:4,shield_of_faith:1,bless:1};
const needsFocus=(id:string):id is keyof typeof focusLevels=>Object.hasOwn(focusLevels,id);
const validTier=(id:keyof typeof focusLevels,tier?:number)=>tier!==undefined&&
  Number.isInteger(tier)&&tier>=focusLevels[id]&&tier<=9;
const canFocus=(f:Battle["frame"])=>f.hp>0&&!f.raging&&!cannotAct(active(f.conditions));
type Id=keyof typeof names;
const known=(id:string):id is Id=>Object.hasOwn(names,id);
// An expiring or incomplete save must never recreate destroyed duplicates.
// Only the casting action can grant a new set of three.
function survives(c:{id:string;images?:number}){
  return c.id!=="mirror_image"||c.images===1||c.images===2||c.images===3;
}
const roundMs=6000;
export const gameMs=(clock:RestClock|undefined|null,worldMs:number)=>worldMs+(clock?.elapsedHours??0)*hourMs;

export function leaveEffects(b:Battle,hero:Character,now:number):OngoingSpell[]{
  if(b.rules.edition!=="2014")return [];
  const f=b.frame,saved:OngoingSpell[]=[];
  for(const c of f.conditions){
    if(c.source!==hero.id||!known(c.id)||!survives(c)||!(c.duration>0))continue;
    const entry:OngoingSpell={id:c.id,spellLevel:c.spellLevel,until:now+c.duration*roundMs};
    if(c.id==="mirror_image")entry.images=c.images;
    if(needsFocus(c.id)){
      if(!f.focus||!canFocus(f)||f.focus.spellName.toLowerCase()!==names[c.id].toLowerCase()||
        !validTier(c.id,c.spellLevel)||f.focus.spellLevel!==c.spellLevel||saved.some(s=>s.focus))continue;
      // Never convert a group spell into a self spell when leaving the map.
      if([...f.party,...f.enemies].some(a=>a.conditions.some(s=>
        s.source===hero.id&&s.id===c.id&&s.duration!==0)))continue;
      entry.focus=true;
    }
    saved.push(entry);
  }
  return saved;
}

function savedEffects(prior:InnVitals|null|undefined,now:number){
  const live=(prior?.ongoing??[]).filter(c=>known(c.id)&&Number.isFinite(c.until)&&c.until>now&&survives(c));
  // Never infer concentration from an orphan condition or choose arbitrarily
  // between two contradictory saved spells. Old non-focus records still work.
  const single=live.filter(c=>c.focus===true&&needsFocus(c.id)).length===1;
  return live.filter(c=>needsFocus(c.id)?single&&c.focus===true&&!!prior&&prior.hp>0&&
    validTier(c.id,c.spellLevel):!c.focus);
}

export function carryEffects(v:InnVitals,prior:InnVitals|null|undefined,hero:Character,now:number){
  const saved=savedEffects(prior,now).filter(c=>(!c.focus||v.hp>0)&&
    (c.id!=="mage_armor"||!calculateACWithBreakdown(hero,"2014").armorType));
  if(saved.length)v.ongoing=saved;
  else delete v.ongoing;
}

export function enterEffects(hero:Character,prior:InnVitals|null|undefined,now:number):Status[]{
  return savedEffects(prior,now).map(c=>({
    id:c.id,name:names[c.id],source:hero.id,spellLevel:c.spellLevel,duration:Math.ceil((c.until-now)/roundMs),
    ...(c.id==="mirror_image"?{images:c.images}:{})
  }));
}

// Called after appending the validated ledger entries, before initiative
// effects. Remaining rounds live on the status, not the zone action counter.
export function enterFocus(b:Battle,hero:Character,ongoing:Status[]){
  const f=b.frame;
  for(const c of ongoing){
    if(!needsFocus(c.id)||!f.conditions.includes(c))continue;
    if(b.rules.edition!=="2014"||f.focus||!canFocus(f)||c.source!==hero.id||
      c.duration<=0||!validTier(c.id,c.spellLevel)){
      f.conditions=f.conditions.filter(s=>s!==c);
      continue;
    }
    f.focus={spellName:names[c.id].toLowerCase(),spellLevel:c.spellLevel!,roundsCast:0};
  }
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
