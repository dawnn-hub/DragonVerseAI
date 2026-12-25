import type {Character} from "@shared/schema";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {equippedWeapon} from "@shared/expedition";
import {weaponProfile} from "@shared/combatStats";
import {charmedBy,playerSlowed,type Battle,type FeatureOption} from "@shared/rulesEngine/battle";
import {coverBetween} from "@shared/rulesEngine/cover";
import {hexDistance} from "@shared/combatAI";

// Only distinct occupied hands count. Never infer the second weapon from
// a spare inventory item or from the fact that the first weapon was light.
export function secondWeapon(hero:Character,b:Battle){
  if(b.rules.edition!=="2014"||b.wild||b.grip)return;
  const sheet=resolveCharacter(hero),slots=sheet.hero.equipment;
  const main=slots.mainHand??slots.mainHandWeapon??slots.weapon;
  const off=slots.offHand??slots.offHandWeapon;
  if(!main||!off||!sheet.weapon||main===off)return;
  const second=equippedWeapon({equipment:{mainHand:off},inventory:[]});
  if(!second)return;
  for(const w of [sheet.weapon,second]){
    const p=weaponProfile(w);
    if(!p.baseName&&!w.damage||p.ranged||p.twoHanded||p.ammunition||
      p.baseName==="lance"&&!b.mount?.riding||/shield/i.test(w.name)||
      !p.light&&!sheet.feats.has("dual wielder"))return;
  }
  return second;
}
export function dualDefense(hero:Character,b:Battle){
  return b.rules.edition==="2014"&&resolveCharacter(hero).feats.has("dual wielder")&&!!secondWeapon(hero,b);
}

export function secondaryOptions(hero:Character,b:Battle):FeatureOption[]{
  if(b.effects?.pairedRound!==b.round||b.frame.bonus||playerSlowed(b))return [];
  const weapon=secondWeapon(hero,b);
  if(!weapon)return [];
  const reach=/\breach\b|whip|lance/.test(weaponProfile(weapon).tags)?2:1;
  return b.frame.enemies.filter(a=>a.currentHp>0&&!charmedBy(b,b.frame,a.id)&&
    hexDistance(b.position,a.position)<=reach&&coverBetween(b,b.position,a.position)!=="total").map(a=>{
    const target=b.monsters.find(m=>m.id===a.id)?.name??a.id;
    return {id:"offhand:"+a.id,label:weapon.name+" · off hand → "+target+" ("+a.position.q+", "+a.position.r+")",cost:"Bonus"};
  });
}
