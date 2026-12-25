import {guidedTotal} from "./guidance";
import {getRacialTraits,type Character,type ClassFeatures} from "@shared/schema";
import {getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {getSpellcastingInfo} from "@shared/spellcasting";
import {classLevels} from "@shared/rulesEngine/classLevels";
import {active,type createResolver} from "@shared/rulesEngine/resolution";
import type {Battle} from "@shared/rulesEngine/battle";
import {observer,visibleFear} from "./battleVision";

// Counterspell and Dispel Magic call for spellcasting ability checks,
// never attacks or saves. A multi-effect Dispel rechecks the live state
// before each roll: removing Invisibility may expose a source of fear.
export function abjurationCheck(b:Battle,hero:Character,r:ReturnType<typeof createResolver>,source:string,label:string,dc:number){
  const ability=getSpellcastingInfo(source)?.spellcastingAbility??"INT";
  const levels=classLevels(hero),prof=getProficiencyBonus(hero.level);
  const wizard=(hero.classFeatures as ClassFeatures|null)?.subclasses?.wizard??
    (hero.class.toLowerCase()==="wizard"?hero.subclass:"");
  const improved=levels.wizard>=10&&/^(school of )?abjuration$/i.test(wizard??"");
  const jack=!improved&&levels.bard>=2;
  const bonus=getAbilityMod(hero[ability.toLowerCase() as "int"|"cha"|"wis"]??10)+
    (improved?prof:jack?Math.floor(prof/2):0);
  const f=b.frame,ids=active(f.conditions),legacy=b.rules.edition==="2014";
  const low=ids.has("poisoned")||visibleFear(b,observer(b),hero.id);
  const high=legacy&&ids.has("foresight");
  const mode=high===low?"sum":high?"high":"low";
  const name=label+" · "+ability+(improved?" · Improved Abjuration":jack?" · Jack of All Trades":"")+
    (mode==="low"?" · disadvantage":mode==="high"?" · advantage":"");
  const first=r.roll(name,20,mode==="sum"?1:2,bonus,mode);
  let total=first.total;
  // Inn policy: take the free Halfling reroll on a failed check. Replace
  // just one natural 1 and compare again, keeping both roll events intact.
  if(legacy&&total<dc&&first.faces.includes(1)&&
    (getRacialTraits(hero.race??"")?.rerollOnes||getRacialTraits(hero.subrace??"")?.rerollOnes)){
    const faces=[...first.faces];
    faces[faces.indexOf(1)]=r.roll("Halfling Lucky · reroll one 1",20).kept;
    total=bonus+(mode==="low"?Math.min(...faces):Math.max(...faces));
    r.events.push({kind:"effect",message:"Lucky · "+label+" · revised total "+total});
  }
  return guidedTotal(b,r,hero.id,"player",label,total,dc)>=dc;
}
