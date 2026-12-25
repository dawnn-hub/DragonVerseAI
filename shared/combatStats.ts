import {resolveCharacter,scoreNames} from "./rulesEngine/character";
import {getRacialTraits} from "./schema";
import { startingHP } from "./characterBuild";
import type { Character, EquipmentSlots, EquipmentItem, CharacterSpells, CharacterFeature, CharacterProficiencies, ClassFeatures } from './schema';
import { SRD_WEAPONS } from './equipment';

// Calculate ability modifier from score
export function getAbilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

// Get proficiency bonus by level
export function getProficiencyBonus(level: number): number {
  return Math.floor((level - 1) / 4) + 2;
}

// Natural Armor by race (PHB/VGtM/XGtE/MPMM/Spelljammer)
// Includes Armored Casing (Autognome) and similar AC-modifying racial traits
const NATURAL_ARMOR_RACES: Record<string, { baseAC: number; addDex: boolean; addCon: boolean; canWearArmor: boolean; traitName?: string }> = {
  'tortle': { baseAC: 17, addDex: false, addCon: false, canWearArmor: false, traitName: 'Natural Armor (Shell)' },
  'lizardfolk': { baseAC: 13, addDex: true, addCon: false, canWearArmor: true, traitName: 'Natural Armor (Scales)' },
  'loxodon': { baseAC: 12, addDex: false, addCon: true, canWearArmor: true, traitName: 'Natural Armor (Thick Hide)' },
  'warforged': { baseAC: 11, addDex: true, addCon: false, canWearArmor: true, traitName: 'Integrated Protection' },
  'simic-hybrid': { baseAC: 13, addDex: true, addCon: false, canWearArmor: true, traitName: 'Carapace' },
  'locathah': { baseAC: 12, addDex: true, addCon: false, canWearArmor: true, traitName: 'Natural Armor' },
  'thri-kreen': { baseAC: 13, addDex: true, addCon: false, canWearArmor: true, traitName: 'Chameleon Carapace' },
  'autognome': { baseAC: 13, addDex: true, addCon: false, canWearArmor: true, traitName: 'Armored Casing' },
};

// Calculate character's armor class from equipment with full breakdown
export interface ACBreakdown {
  total: number;
  base: number;
  dexBonus: number;
  shieldBonus: number;
  armorMagicBonus: number;
  shieldMagicBonus: number;
  otherBonuses: number;
  sources: string[];
  armorName?: string;
  armorType?: string;
  isNaturalArmor: boolean;
  isUnarmoredDefense: boolean;
}

type Edition="2014"|"2024";
const armorClasses=new Set(["fighter","barbarian","bard","cleric","druid","ranger","paladin","rogue","monk","warlock","wizard","sorcerer","artificer"]);
function armorTraining(sheet:ReturnType<typeof resolveCharacter>,edition:Edition){
  const {hero,levels,feats}=sheet,primary=hero.class.toLowerCase().trim(),legacy=edition==="2014";
  const features=hero.classFeatures as {subclasses?:Record<string,string>;selectedOptions?:Record<string,string>}|null;
  const subclass=(cls:string)=>String(features?.subclasses?.[cls]??(primary===cls?hero.subclass:"")).toLowerCase().replace(/[-_]+/g," ");
  const selections=Object.values(features?.selectedOptions??{}).map(s=>String(s).toLowerCase());
  const training=new Set<string>();
  // The primary class supplies starting proficiencies. Dipping into Fighter
  // grants medium armor and shields, not heavy armor. Barbarian grants shields.
  if(["fighter","paladin"].includes(primary))training.add("heavy");
  if(primary==="barbarian"){training.add("light");training.add("medium")}
  for(const cls of Object.keys(levels)){
    if(["bard","rogue","warlock"].includes(cls))training.add("light");
    if(cls==="barbarian")training.add("shield");
    if(["fighter","paladin","ranger","cleric","druid","artificer"].includes(cls)){
      training.add("shield");training.add("light");
      if(cls!=="druid"||legacy||selections.includes("warden"))training.add("medium");
    }
  }
  if(levels.cleric&&(legacy?/\b(life|war|tempest|forge|nature|order|twilight)\b/.test(subclass("cleric")):selections.includes("protector")))
    training.add("heavy");
  if(levels.bard>=3&&/\bvalor\b/.test(subclass("bard"))||
    legacy&&levels.warlock&&/\bhexblade\b/.test(subclass("warlock"))){
    training.add("medium");training.add("shield");
  }
  if(levels.artificer>=3&&/\barmorer\b/.test(subclass("artificer")))training.add("heavy");
  if(feats.has("lightly armored")){training.add("light");if(!legacy)training.add("shield")}
  if(feats.has("moderately armored")){training.add("medium");if(legacy)training.add("shield")}
  if(feats.has("heavily armored"))training.add("heavy");
  const explicit=(hero.proficiencies as CharacterProficiencies|null)?.armor;
  const descriptions=[...(Array.isArray(explicit)?explicit:[]),
    ...[hero.race,hero.subrace].flatMap(name=>name?getRacialTraits(name)?.armorProficiencies??[]:[])];
  for(const entry of descriptions){
    const label=String(entry).trim().toLowerCase();
    if(/\ball armou?r\b/.test(label)||label==="all"){
      training.add("light");training.add("medium");training.add("heavy");
    }
    for(const category of ["light","medium","heavy","shield"])
      if(label.includes(category))training.add(category);
  }
  return training;
}

// Unknown classes and legacy NPC stat blocks have no reliable class grants.
// Only penalize a known equipped item on a class-backed character.
export function untrainedArmor(hero:Character,edition:Edition="2014"):string|undefined{
  if(!hero?.class||!armorClasses.has(hero.class.toLowerCase().trim()))return;
  const sheet=resolveCharacter(hero);
  if(!sheet.hero.inventory.length)return;
  const ac=calculateACWithBreakdown(sheet.hero,edition);
  const trained=armorTraining(sheet,edition);
  if(ac.armorType&&["light","medium","heavy"].includes(ac.armorType)&&!trained.has(ac.armorType))
    return ac.armorName??ac.armorType+" armor";
  if(edition==="2014"&&ac.shieldBonus&&!trained.has("shield"))return "Shield";
}

export function calculateACWithBreakdown(character: Character,edition:Edition="2014"): ACBreakdown { 
  const sheet=resolveCharacter(character);
  character=sheet.hero;
  const equipment = character.equipment as EquipmentSlots | null;
  const inventory = character.inventory as any[] || [];
  const dexMod = getAbilityMod(character.dex);
  const conMod = getAbilityMod(character.con);
  const wisMod = getAbilityMod(character.wis);
  const classLower = character.class.toLowerCase();
  const raceLower = (character.race || '').toLowerCase().replace(/\s+/g, '-');
  const subraceLower = (character.subrace || '').toLowerCase().replace(/\s+/g, '-');
  const subclass = (character.subclass || '').toLowerCase();
  const classFeatures = character.classFeatures as ClassFeatures | null;
  const fightingStyle = classFeatures?.fightingStyle?.toLowerCase() || '';
  
  const breakdown: ACBreakdown = {
    total: 10,
    base: 10,
    dexBonus: 0,
    shieldBonus: 0,
    armorMagicBonus: 0,
    shieldMagicBonus: 0,
    otherBonuses: 0,
    sources: [],
    isNaturalArmor: false,
    isUnarmoredDefense: false,
  };
  
  // Find equipped armor and shield
  let armor: EquipmentItem | null = null;
  let shield: EquipmentItem | null = null;
  
  if (equipment) {
    if (equipment.chest) {
      armor = equipment.chest;
    }
    if (equipment.offHand) {
      const offHandItem = equipment.offHand;
      const isShield = offHandItem.category?.toLowerCase() === 'shield' ||
                       offHandItem.subtype?.toLowerCase().includes('shield') ||
                       offHandItem.name?.toLowerCase().includes('shield') ||
                       offHandItem.armorType?.toLowerCase() === 'shield';
      if (isShield) {
        shield = offHandItem;
      }
    }
  }
  
  for (const item of inventory) {
    if (!item.equipped) continue;
    
    const itemName = (item.name || '').toLowerCase();
    const itemType = (item.type || '').toLowerCase();
    const itemCategory = (item.category || '').toLowerCase();
    const itemSubtype = (item.subtype || '').toLowerCase();
    
    if (!armor && !itemName.includes('shield') && (itemCategory === 'armor' || itemType === 'armor' || 
        itemSubtype.includes('armor') || 
        itemName.includes('leather') || itemName.includes('chain') || 
        itemName.includes('plate') || itemName.includes('mail') ||
        itemName.includes('hide') || itemName.includes('scale') ||
        itemName.includes('breastplate') || itemName.includes('half plate'))) {
      armor = item as EquipmentItem;
    }
    
    if (!shield && (itemCategory === 'shield' || itemType === 'shield' || 
        itemName.includes('shield'))) {
      shield = item as EquipmentItem;
    }
  }
  
  let baseAC = 10;
  let maxDexBonus = Infinity;
  let armorType: string | null = null;
  let wearingArmor = false;
  
  // Check for Natural Armor races first
  const raceKey = subraceLower || raceLower;
  const naturalArmor = NATURAL_ARMOR_RACES[raceKey] || NATURAL_ARMOR_RACES[raceLower];
  
  if (naturalArmor) {
    // Tortle: Fixed AC 17, cannot benefit from armor
    if (!naturalArmor.canWearArmor || !armor) {
      baseAC = naturalArmor.baseAC;
      breakdown.isNaturalArmor = true;
      breakdown.sources.push(naturalArmor.traitName || `Natural Armor (${character.race})`);
      
      if (naturalArmor.addDex) {
        breakdown.dexBonus = dexMod;
      }
      if (naturalArmor.addCon) {
        breakdown.dexBonus = conMod;
        breakdown.sources.push(`CON +${conMod}`);
      }
    }
  }
  
  // If wearing armor (and race allows it), calculate armor AC
  if (armor && (!naturalArmor || naturalArmor.canWearArmor)) {
    wearingArmor = true;
    breakdown.isNaturalArmor = false;
    
    // A saved base AC does not replace the armor category or its Dexterity cap.
    {
      const armorName = (armor.name || '').toLowerCase();
      const armorSubtype = (armor.subtype || '').toLowerCase();
      
      // PHB armor base AC values
      if (armorName.includes('padded') || armorSubtype.includes('padded')) {
        baseAC = 11; armorType = 'light';
      } else if (armorName.includes('leather') && !armorName.includes('studded')) {
        baseAC = 11; armorType = 'light';
      } else if (armorName.includes('studded leather') || armorSubtype.includes('studded')) {
        baseAC = 12; armorType = 'light';
      } else if (armorName.includes('hide')) {
        baseAC = 12; armorType = 'medium';
      } else if (armorName.includes('chain shirt')) {
        baseAC = 13; armorType = 'medium';
      } else if (armorName.includes('scale mail') || armorName.includes('scale')) {
        baseAC = 14; armorType = 'medium';
      } else if (armorName.includes('breastplate')) {
        baseAC = 14; armorType = 'medium';
      } else if (armorName.includes('half plate')) {
        baseAC = 15; armorType = 'medium';
      } else if (armorName.includes('ring mail')) {
        baseAC = 14; armorType = 'heavy';
      } else if (armorName.includes('chain mail') || (armorName.includes('chain') && !armorName.includes('shirt'))) {
        baseAC = 16; armorType = 'heavy';
      } else if (armorName.includes('splint')) {
        baseAC = 17; armorType = 'heavy';
      } else if (armorName.includes('plate') && !armorName.includes('half') && !armorName.includes('breast')) {
        baseAC = 18; armorType = 'heavy';
      }
    }
    
    if (armor.baseAC !== undefined && armor.baseAC > 0) baseAC = armor.baseAC;
    if (armor.armorType) {
      armorType = armor.armorType.toLowerCase();
    }
    
    switch (armorType) {
      case 'light':
        maxDexBonus = Infinity;
        break;
      case 'medium':
        maxDexBonus = 2;
        break;
      case 'heavy':
        maxDexBonus = 0;
        break;
    }
    
    if (armor.magicBonus) {
      breakdown.armorMagicBonus = armor.magicBonus;
    }
    if (armor.acBonus) {
      breakdown.armorMagicBonus += armor.acBonus;
    }
    
    breakdown.armorName = armor.name;
    breakdown.armorType = armorType || undefined;
    breakdown.sources.push(armor.name || 'Armor');
  }
  
  // Calculate DEX bonus
  if (!breakdown.isNaturalArmor || (naturalArmor?.addDex)) {
    if (armorType === 'heavy') {
      breakdown.dexBonus = 0;
    } else {
      breakdown.dexBonus = Math.min(dexMod, maxDexBonus);
    }
  }
  
  breakdown.base = baseAC;
  let totalAC = baseAC + breakdown.dexBonus + breakdown.armorMagicBonus;
  
  // In 2014 untrained shield use has the normal armor penalties. The
  // 2024 rule instead withholds the shield's AC bonus.
  const shieldApplies=shield&&(edition==="2014"||armorTraining(sheet,edition).has("shield"));
  if (shield && shieldApplies) {
    breakdown.shieldBonus = 2;
    totalAC += 2;
    breakdown.sources.push('Shield +2');
    
    if (shield.magicBonus) {
      breakdown.shieldMagicBonus = shield.magicBonus;
      totalAC += shield.magicBonus;
    }
    if (shield.acBonus) {
      breakdown.shieldMagicBonus += shield.acBonus;
      totalAC += shield.acBonus;
    }
  }
  
  // Fighting Style: Defense (+1 AC when wearing armor)
  if (wearingArmor && (fightingStyle === 'defense' || fightingStyle.includes('defense'))) {
    breakdown.otherBonuses += 1;
    totalAC += 1;
    breakdown.sources.push('Defense Fighting Style +1');
  }
  
  if(sheet.stats.acBonuses){
    breakdown.otherBonuses+=sheet.stats.acBonuses;
    totalAC+=sheet.stats.acBonuses;
    breakdown.sources.push("Equipment "+sheet.stats.acBonuses);
  }

  // Unarmored Defense class features (only when not wearing armor)
  if (!wearingArmor && !breakdown.isNaturalArmor) {
    // Barbarian Unarmored Defense: 10 + DEX + CON (can use shield)
    if (classLower === 'barbarian') {
      const barbarianAC = 10 + dexMod + conMod;
      if (barbarianAC > totalAC - breakdown.otherBonuses - breakdown.shieldBonus - breakdown.shieldMagicBonus) {
        breakdown.base = 10;
        breakdown.dexBonus = dexMod;
        breakdown.isUnarmoredDefense = true;
        totalAC = barbarianAC + breakdown.shieldBonus + breakdown.shieldMagicBonus + breakdown.otherBonuses;
        breakdown.sources = [`Unarmored Defense (10 + DEX ${dexMod} + CON ${conMod})`];
        if (shield && shieldApplies) breakdown.sources.push(`Shield +${breakdown.shieldBonus + breakdown.shieldMagicBonus}`);
      }
    }
    // Monk Unarmored Defense: 10 + DEX + WIS (no shield)
    else if (classLower === 'monk' && !shield) {
      const monkAC = 10 + dexMod + wisMod;
      if (monkAC > totalAC - breakdown.otherBonuses) {
        breakdown.base = 10;
        breakdown.dexBonus = dexMod;
        breakdown.isUnarmoredDefense = true;
        totalAC = monkAC + breakdown.otherBonuses;
        breakdown.sources = [`Unarmored Defense (10 + DEX ${dexMod} + WIS ${wisMod})`];
      }
    }
    // Draconic Sorcerer: 13 + DEX when unarmored (Draconic Resilience)
    else if (classLower === 'sorcerer' && (subclass.includes('draconic') || subclass.includes('dragon'))) {
      const draconicAC = 13 + dexMod;
      if (draconicAC > totalAC - breakdown.otherBonuses - breakdown.shieldBonus - breakdown.shieldMagicBonus) {
        breakdown.base = 13;
        breakdown.dexBonus = dexMod;
        breakdown.isUnarmoredDefense = true;
        totalAC = draconicAC + breakdown.shieldBonus + breakdown.shieldMagicBonus + breakdown.otherBonuses;
        breakdown.sources = [`Draconic Resilience (13 + DEX ${dexMod})`];
        if (shield && shieldApplies) breakdown.sources.push(`Shield +${breakdown.shieldBonus + breakdown.shieldMagicBonus}`);
      }
    }
  }
  
  breakdown.total = totalAC;
  return breakdown;
}

// Original function for backward compatibility
export function calculateAC(character: Character,edition:Edition="2014"): number {
  return calculateACWithBreakdown(character,edition).total;
}

// Calculate attack bonus for a weapon
// Sheet previews, normal attacks and reactions use the same weapon category.
// A thrown melee weapon remains a melee weapon even when used at range.
export function weaponProfile(weapon: EquipmentItem | null){
  const baseName=getBaseWeaponType(weapon?.name??"");
  const base=SRD_WEAPONS.find(w=>w.name?.toLowerCase()===baseName);
  const tags=[weapon?.name,weapon?.properties,weapon?.description,weapon?.range,base?.properties].join(" ").toLowerCase();
  const thrown=/\bthrown\b/.test(tags);
  const ranged=baseName==="dart"||baseName==="net"||/ammunition/.test(tags)||
    (!thrown&&/bow|sling|blowgun|dart|ranged/.test(tags));
  const range=tags.match(/(\d+)\s*\/\s*(\d+)/);
  const item=weapon as (EquipmentItem & {rangeNormal?:number;rangeLong?:number})|null;
  const normal=range?Number(range[1]):item?.rangeNormal??base?.rangeNormal??(thrown?20:80);
  const far=range?Number(range[2]):item?.rangeLong??base?.rangeLong??(thrown?60:320);
  const properties=[weapon?.properties,base?.properties].join(" ").toLowerCase();
  return {tags,ranged,thrown,normal,far,baseName,
    simple:(weapon?.weaponType??base?.weaponType)==="simple",
    light:/\blight\b/.test(properties),heavy:/\bheavy\b/.test(properties),twoHanded:/two[-_ ]?handed/.test(properties),
    ammunition:/\bammunition\b/.test(tags)};
}

// Use class levels for scaling. A bow still in hand disables the 2014
// unarmed Martial Arts bonus even when making an opportunity attack.
export function martialArtsDie(character:Character,weapon:EquipmentItem|null){
  const sheet=resolveCharacter(character),level=sheet.levels.monk;
  if(!level)return 0;
  const armor=calculateACWithBreakdown(sheet.hero);
  if(armor.armorName||sheet.hero.inventory.some(i=>i.category==="shield"||i.type==="shield"||/\bshield\b/i.test(i.name)))return 0;
  function valid(w:EquipmentItem){
    const profile=weaponProfile(w);
    return !profile.ranged&&!profile.twoHanded&&!profile.heavy&&(profile.simple||profile.baseName==="shortsword");
  }
  if(weapon&&!valid(weapon))return 0;
  if(sheet.hero.inventory.some(i=>i.category==="weapon"&&!valid(i as EquipmentItem)))return 0;
  return level>=17?10:level>=11?8:level>=5?6:4;
}

export function weaponModifiers(character: Character, weapon: EquipmentItem | null, isRanged=false,edition:"2014"|"2024"="2014") { 
  const sheet=resolveCharacter(character);
  character=sheet.hero;
  const proficiencyBonus = getProficiencyBonus(character.level);
  const proficiencies = character.proficiencies as CharacterProficiencies | null;
  
  // Determine ability modifier
  let abilityMod: number;
  // Check both properties and description for finesse (inventory items may have it in description)
  const weaponProps = String(weapon?.properties || '').toLowerCase();
  const weaponDesc = (weapon?.description || '').toLowerCase();
  const weaponName = (weapon?.name || '').toLowerCase();
  const isFinesse = weaponProps.includes('finesse') || weaponDesc.includes('finesse') ||
    // Known finesse weapons by name
    weaponName.includes('rapier') || weaponName.includes('dagger') || 
    weaponName.includes('shortsword') || weaponName.includes('scimitar') ||
    weaponName.includes('whip') || weaponName.includes('dart');
  
  const flexible=isFinesse||(edition==="2014"&&martialArtsDie(character,weapon)>0);
  const ability = (isRanged&&!isFinesse)||(flexible&&character.dex>character.str) ? "DEX" : "STR";
  abilityMod=getAbilityMod(ability==="DEX"?character.dex:character.str);

  // Add proficiency if proficient with weapon (PHB rules)
  const classLower = character.class.toLowerCase();
  const weaponType = weapon?.weaponType?.toLowerCase() || '';
  
  // PHB class weapon proficiencies
  const classWeaponProficiencies: Record<string, { simple: boolean; martial: boolean; specific: string[] }> = {
    fighter: { simple: true, martial: true, specific: [] },
    paladin: { simple: true, martial: true, specific: [] },
    ranger: { simple: true, martial: true, specific: [] },
    barbarian: { simple: true, martial: true, specific: [] },
    cleric: { simple: true, martial: false, specific: [] },
    rogue: { simple: true, martial: false, specific: ['hand crossbow', 'longsword', 'rapier', 'shortsword'] },
    bard: { simple: true, martial: false, specific: ['hand crossbow', 'longsword', 'rapier', 'shortsword'] },
    monk: { simple: true, martial: false, specific: ['shortsword'] },
    druid: { simple: false, martial: false, specific: ['club', 'dagger', 'dart', 'javelin', 'mace', 'quarterstaff', 'scimitar', 'sickle', 'sling', 'spear'] },
    warlock: { simple:true,martial:false,specific:[] },
    artificer:{ simple:true,martial:false,specific:[] },
    sorcerer: { simple: false, martial: false, specific: ['dagger', 'dart', 'sling', 'quarterstaff', 'light crossbow'] },
    wizard: { simple: false, martial: false, specific: ['dagger', 'dart', 'sling', 'quarterstaff', 'light crossbow'] },
  };
  
  // Simple weapons list
  const simpleWeapons = ['club', 'dagger', 'greatclub', 'handaxe', 'javelin', 'light hammer', 
    'mace', 'quarterstaff', 'sickle', 'spear', 'light crossbow', 'dart', 'shortbow', 'sling'];
  
  // Determine weapon category first
  const isSimple = simpleWeapons.some(w => weaponName.includes(w)) || weaponType === 'simple';
  const isMartial = weaponType === 'martial' || (!isSimple && weapon !== null);
  
  // Check proficiency sources
  let isProficient = false;
  
  // Check explicit weapon proficiencies from character data (handle group labels)
  if (proficiencies?.weapons) {
    for (const prof of proficiencies.weapons) {
      const profLower = prof.toLowerCase();
      // Handle group proficiency labels
      if (profLower === 'simple weapons' || profLower === 'all simple weapons') {
        if (isSimple) isProficient = true;
      } else if (profLower === 'martial weapons' || profLower === 'all martial weapons') {
        if (isMartial) isProficient = true;
      } else if (profLower === 'all' || profLower === 'all weapons') {
        isProficient = true;
      } else if (profLower === 'monk weapons') {
        // Monk weapons = shortswords + simple melee
        if (weaponName.includes('shortsword') || (isSimple && !weaponName.includes('crossbow') && !weaponName.includes('dart') && !weaponName.includes('sling'))) {
          isProficient = true;
        }
      } else if (weaponName.includes(profLower)) {
        // Direct weapon name match
        isProficient = true;
      }
    }
  }
  
  // Check class-based proficiency
  const classProficiency = classWeaponProficiencies[classLower];
  if(Object.keys(sheet.levels).some(cls=>["fighter","paladin","barbarian","ranger"].includes(cls)))isProficient=true;
  
  if (classProficiency) {
    // Check all simple weapons
    if (isSimple && classProficiency.simple) {
      isProficient = true;
    }
    // Check all martial weapons
    if (isMartial && classProficiency.martial) {
      isProficient = true;
    }
    // Check specific weapon proficiencies
    if (classProficiency.specific.some(w => weaponName.includes(w))) {
      isProficient = true;
    }
  }
  
  // Unarmed strike - everyone is proficient
  if (!weapon) {
    isProficient = true;
  }
  
  const base=[{name:ability,value:abilityMod},{name:"Enchantment",value:weapon?.magicBonus??0}];
  const style=(character.classFeatures as ClassFeatures|null)?.fightingStyle?.toLowerCase();
  const attack=[...base,{name:"Proficiency",value:isProficient?proficiencyBonus:0},
    {name:"Weapon",value:weapon?.attackBonus??0},
    {name:"Archery",value:isRanged&&style==="archery"?2:0}];
  const item=weapon as (EquipmentItem & {damageBonus?:number;modifiers?:{damageBonus?:number}})|null;
  const itemDamage=item?.damageBonus??item?.modifiers?.damageBonus;
  const damage=[...base];
  if(itemDamage&&Number.isSafeInteger(itemDamage)&&(!item?.requiresAttunement||item.attuned))
    damage.push({name:"Weapon",value:itemDamage});
  if(weapon && style==="dueling" && !isRanged && !/two.handed|greatsword|greataxe|maul|glaive|halberd|pike/.test(weaponProps+" "+weaponDesc+" "+weaponName)
    && !(character.inventory as EquipmentItem[]|null)?.some(i=>i.equipped && i.category==="weapon" && i.name!==weapon.name))
    damage.push({name:"Dueling",value:2});
  const gear=sheet.stats;
  attack.push({name:"Equipment",value:isRanged?gear.rangedAttackBonus:gear.meleeAttackBonus});
  damage.push({name:"Equipment",value:isRanged?gear.rangedDamageBonus:gear.meleeDamageBonus});
  return {attack,damage,ability};
}

export function calculateAttackBonus(character: Character, weapon: EquipmentItem | null, isRanged=false) {
  return weaponModifiers(character,weapon,isRanged).attack.reduce((n,m)=>n+m.value,0);
}

export function calculateDamageBonus(character: Character, weapon: EquipmentItem | null, isRanged=false) {
  return weaponModifiers(character,weapon,isRanged).damage.reduce((n,m)=>n+m.value,0);
}

// Build a weapon lookup table from SRD_WEAPONS for faster access
const WEAPON_LOOKUP: Map<string, { damage: string; damageType: string; versatileDamage?: string }> = new Map();

// Initialize the weapon lookup from SRD_WEAPONS
function initWeaponLookup() {
  if (WEAPON_LOOKUP.size === 0) {
    for (const weapon of SRD_WEAPONS) {
      if (weapon.name && weapon.damageAmount) {
        WEAPON_LOOKUP.set(weapon.name.toLowerCase(), {
          damage: weapon.damageAmount,
          damageType: weapon.damageType || 'bludgeoning',
          versatileDamage: weapon.versatileDamage
        });
      }
    }
  }
  return WEAPON_LOOKUP;
}

// Generic weapon class to default SRD weapon mapping
// Used when a magic item name contains a generic term like "sword" but not a specific type
const GENERIC_WEAPON_DEFAULTS: Record<string, string> = {
  'sword': 'longsword',
  'blade': 'longsword',
  'axe': 'battleaxe',
  'hammer': 'warhammer',
  'mace': 'mace',
  'staff': 'quarterstaff',
  'spear': 'spear',
  'bow': 'longbow',
  'crossbow': 'light crossbow',
  'dagger': 'dagger',
  'knife': 'dagger',
  'club': 'club',
  'flail': 'flail',
  'trident': 'trident',
  'halberd': 'halberd',
  'glaive': 'glaive',
  'pike': 'pike',
  'lance': 'lance',
  'whip': 'whip',
  'scimitar': 'scimitar',
  'rapier': 'rapier',
  'sickle': 'sickle',
};

// Get the base weapon data from SRD_WEAPONS by weapon name
export function getBaseWeaponData(weaponName: string): { damage: string; damageType: string; versatileDamage?: string } | null {
  const lookup = initWeaponLookup();
  const nameLower = weaponName.toLowerCase().trim();
  
  // Check for exact match first
  if (lookup.has(nameLower)) {
    return lookup.get(nameLower)!;
  }
  
  // Check if weapon name contains a base weapon type (for magic items like "Flame Tongue Longsword")
  // Sort by length descending to match longer names first (e.g., "light crossbow" before "crossbow")
  const weaponNames = Array.from(lookup.keys()).sort((a, b) => b.length - a.length);
  for (const baseType of weaponNames) {
    if (nameLower.includes(baseType)) {
      return lookup.get(baseType)!;
    }
  }
  
  // Check generic weapon class names (e.g., "Sword of Wounding" → "sword" → longsword)
  for (const [genericName, defaultWeapon] of Object.entries(GENERIC_WEAPON_DEFAULTS)) {
    if (nameLower.includes(genericName)) {
      if (lookup.has(defaultWeapon)) {
        return lookup.get(defaultWeapon)!;
      }
    }
  }
  
  return null;
}

// Get the base weapon type name from a magic weapon name
export function getBaseWeaponType(weaponName: string): string | null {
  const lookup = initWeaponLookup();
  const nameLower = weaponName.toLowerCase().trim();
  
  // Check for exact match first
  if (lookup.has(nameLower)) {
    return nameLower;
  }
  
  // Check if weapon name contains a base weapon type
  const weaponNames = Array.from(lookup.keys()).sort((a, b) => b.length - a.length);
  for (const baseType of weaponNames) {
    if (nameLower.includes(baseType)) {
      return baseType;
    }
  }
  
  // Check generic weapon class names (e.g., "Sword of Wounding" → "sword" → longsword)
  for (const [genericName, defaultWeapon] of Object.entries(GENERIC_WEAPON_DEFAULTS)) {
    if (nameLower.includes(genericName)) {
      if (lookup.has(defaultWeapon)) {
        return defaultWeapon;
      }
    }
  }
  
  return null;
}

// Get weapon damage dice - checks damage property or looks up by weapon name
// Set versatile=true to get the two-handed damage for versatile weapons
export function getWeaponDamage(weapon: EquipmentItem | null, character: Character, versatile=false,edition:"2014"|"2024"="2014"): string {
  const base=baseWeaponDamage(weapon,character,versatile,edition);
  const sides=edition==="2014"?martialArtsDie(character,weapon):0;
  if(!sides)return base;
  // Martial Arts replaces only the base weapon die, never an elemental rider.
  return base.replace(/^(?:1?d(\d+)|1)(?=\s|[+-]|$)/i,(term,n)=>Number(n??1)<sides?"1d"+sides:term);
}

function baseWeaponDamage(weapon:EquipmentItem|null,character:Character,versatile:boolean,edition:"2014"|"2024"):string {
  if (!weapon) {
    // Unarmed strike
    const classLower = character.class.toLowerCase();
    if (edition==="2024"&&classLower === 'monk') {
      // Preserve the separate preview behavior.
      if (character.level >= 17) return '1d10';
      if (character.level >= 11) return '1d8';
      if (character.level >= 5) return '1d6';
      return '1d4';
    }
    return '1'; // Unarmed damage before Strength
  }
  
  // Check for explicit damage property (from schema.ts EquipmentItem)
  if (weapon.damage) {
    // Clean up damage string - remove ability modifier suffixes like "+STR"
    const cleanDamage = weapon.damage.replace(/\s*\+\s*(?:str|dex|con|int|wis|cha)\b/gi, '').trim();
    return cleanDamage || weapon.damage;
  }
  
  // Check for damageAmount property (from equipment.ts EquipmentItem)
  if ((weapon as any).damageAmount) {
    return (weapon as any).damageAmount;
  }
  
  // Look up by weapon name from SRD_WEAPONS
  const weaponData = getBaseWeaponData(weapon.name || '');
  if (weaponData) {
    // Return versatile damage if requested and available
    if (versatile && weaponData.versatileDamage) {
      return weaponData.versatileDamage;
    }
    return weaponData.damage;
  }
  
  // Default to 1d4 if unknown weapon
  return '1d4';
}

// Get versatile weapon damage (two-handed)
export function getVersatileWeaponDamage(weapon: EquipmentItem | null, character: Character): string | null {
  if (!weapon) return null;
  
  const weaponData = getBaseWeaponData(weapon.name || '');
  if (weaponData?.versatileDamage) {
    return weaponData.versatileDamage;
  }
  
  return null;
}

// Get weapon damage type
export function getWeaponDamageType(weapon: EquipmentItem | null): string {
  if (!weapon) return 'bludgeoning'; // Unarmed
  
  // Check for explicit damage type
  if (weapon.damageType) {
    return weapon.damageType;
  }
  
  // Look up by weapon name from SRD_WEAPONS
  const weaponData = getBaseWeaponData(weapon.name || '');
  if (weaponData) {
    return weaponData.damageType;
  }
  
  return 'bludgeoning'; // Default
}

// Calculate spell save DC
export function calculateSpellSaveDC(character: Character): number { 
  const sheet=resolveCharacter(character);
  character=sheet.hero;
  const proficiencyBonus = getProficiencyBonus(character.level);
  const classLower = character.class.toLowerCase();
  
  // Determine spellcasting ability
  let spellcastingMod: number;
  switch (classLower) {
    case 'artificer':
    case 'wizard':
      spellcastingMod = getAbilityMod(character.int);
      break;
    case 'cleric':
    case 'druid':
    case 'ranger':
      spellcastingMod = getAbilityMod(character.wis);
      break;
    case 'bard':
    case 'paladin':
    case 'sorcerer':
    case 'warlock':
      spellcastingMod = getAbilityMod(character.cha);
      break;
    default:
      spellcastingMod = Math.max(
        getAbilityMod(character.int),
        getAbilityMod(character.wis),
        getAbilityMod(character.cha)
      );
  }
  
  return 8 + proficiencyBonus + spellcastingMod + sheet.stats.spellSaveDCBonus;
}

// Calculate spell attack bonus
export function calculateSpellAttackBonus(character: Character): number { 
  const sheet=resolveCharacter(character);
  character=sheet.hero;
  const proficiencyBonus = getProficiencyBonus(character.level);
  const classLower = character.class.toLowerCase();
  
  let spellcastingMod: number;
  switch (classLower) {
    case 'artificer':
    case 'wizard':
      spellcastingMod = getAbilityMod(character.int);
      break;
    case 'cleric':
    case 'druid':
    case 'ranger':
      spellcastingMod = getAbilityMod(character.wis);
      break;
    case 'bard':
    case 'paladin':
    case 'sorcerer':
    case 'warlock':
      spellcastingMod = getAbilityMod(character.cha);
      break;
    default:
      spellcastingMod = Math.max(
        getAbilityMod(character.int),
        getAbilityMod(character.wis),
        getAbilityMod(character.cha)
      );
  }
  
  return proficiencyBonus + spellcastingMod + sheet.stats.spellAttackBonus;
}

// Get max HP for a character
export function calculateMaxHP(character: Character): number { 
  const sheet=resolveCharacter(character);
  character=sheet.hero;
  const conMod = getAbilityMod(character.con);
  const classLower = character.class.toLowerCase();
  
  // Hit die by class
  const hitDie: Record<string, number> = {
    barbarian: 12,
    fighter: 10,
    paladin: 10,
    ranger: 10,
    monk: 8,
    cleric: 8,
    druid: 8,
    bard: 8,
    rogue: 8,
    warlock: 8,
    sorcerer: 6,
    wizard: 6,
  };
  
  const die = hitDie[classLower] || 8;
  
  const rolls=(character.backgroundDetails as {hpRolls?:number[]} | null)?.hpRolls;
  let hp=startingHP(die,sheet.levels[classLower]??character.level,conMod,rolls);
  let offset=(sheet.levels[classLower]??character.level)-1;
  for(const [cls,count] of Object.entries(sheet.levels)){
    if(cls===classLower)continue;
    const sides=hitDie[cls]??8;
    for(let i=0;i<count;i++){
      const roll=rolls?.[offset++];
      hp+=Math.max(1,conMod+(roll&&Number.isInteger(roll)&&roll>0&&roll<=sides?roll:sides/2+1));
    }
  }
  return hp+sheet.stats.maxHpBonus+character.level*(sheet.stats.maxHpBonusPerLevel+(sheet.feats.has("tough")?2:0));
}

// Calculate saving throw bonus
export function calculateSavingThrow(character: Character, ability: string): number { 
  const sheet=resolveCharacter(character);
  character=sheet.hero;
  const proficiencyBonus = getProficiencyBonus(character.level);
  const proficiencies = character.proficiencies as CharacterProficiencies | null;
  
  const abilityScores: Record<string, number> = {
    str: character.str,
    dex: character.dex,
    con: character.con,
    int: character.int,
    wis: character.wis,
    cha: character.cha,
  };
  
  const abilityMod = getAbilityMod(abilityScores[ability.toLowerCase()] || 10);
  
  // Check if proficient in this save
  const isProficient = proficiencies?.savingThrows?.includes(ability.toLowerCase()) || 
    proficiencies?.savingThrows?.includes(ability);
  
  // Default class saving throw proficiencies
  const classSaves: Record<string, string[]> = {
    artificer: ['con','int'],
    barbarian: ['str', 'con'],
    bard: ['dex', 'cha'],
    cleric: ['wis', 'cha'],
    druid: ['int', 'wis'],
    fighter: ['str', 'con'],
    monk: ['str', 'dex'],
    paladin: ['wis', 'cha'],
    ranger: ['str', 'dex'],
    rogue: ['dex', 'int'],
    sorcerer: ['con', 'cha'],
    warlock: ['wis', 'cha'],
    wizard: ['int', 'wis'],
  };
  
  const classLower = character.class.toLowerCase();
  const classIsProficient = classSaves[classLower]?.includes(ability.toLowerCase());
  
  const stat=scoreNames[ability.toLowerCase() as keyof typeof scoreNames];
  return abilityMod+(isProficient||classIsProficient||sheet.levels.monk>=14?proficiencyBonus:0)+
    sheet.stats.savingThrowBonus+(sheet.stats.savingThrowBonuses[stat]??0)+
    (sheet.levels.artificer>=20?sheet.stats.attunedCount:0);
}

// Get combat-relevant character stats
export interface CharacterCombatStats {
  ac: number;
  maxHp: number;
  speed: number;
  proficiencyBonus: number;
  attackBonus: number;
  damageBonus: number;
  damageDice: string;
  spellSaveDC: number;
  spellAttackBonus: number;
  initiative: number;
  savingThrows: Record<string, number>;
  passivePerception: number;
}

export function armorSpeedPenalty(character:Character,edition:"2014"|"2024"="2014"){
  const sheet=resolveCharacter(character);
  if(edition==="2014"&&/dwarf/i.test(character.race))return 0;
  const armor=calculateACWithBreakdown(sheet.hero);
  if(armor.armorType!=="heavy")return 0;
  const required=sheet.stats.strengthRequirement||(/splint|plate/i.test(armor.armorName??"")?15:/chain mail/i.test(armor.armorName??"")?13:0);
  return sheet.hero.str<required?10:0;
}

export function walkingSpeed(character:Character,edition:"2014"|"2024"="2014"){ 
  const sheet=resolveCharacter(character);
  character=sheet.hero;
  const ancestry=[character.subrace,character.race].join(" ").toLowerCase().replace(/[-_]/g," ");
  let speed=/wood elf/.test(ancestry)?35:edition==="2014"&&/dwarf|halfling|gnome|lightfoot|stout/.test(ancestry)?25:30;
  const {barbarian,monk}=sheet.levels;
  if(monk||barbarian){
    const armor=calculateACWithBreakdown(character);
    if(barbarian>=5&&armor.armorType!=="heavy")speed+=10;
    if(monk>=2&&!armor.armorType&&!armor.shieldBonus)
      speed+=10+5*[6,10,14,18].filter(tier=>monk>=tier).length;
  }
  return Math.max(0,speed-armorSpeedPenalty(character,edition)+sheet.stats.speedBonus+(edition==="2014"&&sheet.feats.has("mobile")?10:0));
}

export function initiativeRules(hero:Character,edition:Edition="2014",surprised=false){
  const sheet=resolveCharacter(hero),pb=getProficiencyBonus(hero.level),modern=edition==="2024";
  const alert=sheet.feats.has("alert")?(modern?pb:5):0;
  const athlete=sheet.champion&&sheet.levels.fighter>=(modern?3:7);
  // Only one fraction of proficiency can apply to the Dexterity check.
  const proficiency=modern?0:athlete?Math.ceil(pb/2):sheet.levels.bard>=2?Math.floor(pb/2):0;
  const advantage=sheet.initiativeAdvantage||modern&&athlete;
  const disadvantage=modern&&surprised||!!untrainedArmor(hero,edition);
  const mode=advantage===disadvantage?"sum":advantage?"high":"low";
  return {bonus:sheet.stats.initiativeBonus+alert+proficiency,mode} as const;
}

export function getCharacterCombatStats(character: Character): CharacterCombatStats { 
  const sheet=resolveCharacter(character);
  character=sheet.hero;
  const equipment = character.equipment as EquipmentSlots | null;
  const mainWeapon = sheet.weapon;
  const {ranged}=weaponProfile(mainWeapon);
  
  const speed = walkingSpeed(character);

  // Calculate passive perception
  const wisMod = getAbilityMod(character.wis);
  const profBonus = getProficiencyBonus(character.level);
  const skills = character.skills as any || {};
  const perceptionProf = skills.perception?.proficient ? profBonus : 0;
  const perceptionExpertise = skills.perception?.expertise ? profBonus : 0;
  const passivePerception = 10 + wisMod + perceptionProf + perceptionExpertise;
  
  return {
    ac: calculateAC(character),
    maxHp: calculateMaxHP(character),
    speed,
    proficiencyBonus: profBonus,
    attackBonus: calculateAttackBonus(character, mainWeapon, ranged),
    damageBonus: calculateDamageBonus(character, mainWeapon, ranged),
    damageDice: getWeaponDamage(mainWeapon, character),
    spellSaveDC: calculateSpellSaveDC(character),
    spellAttackBonus: calculateSpellAttackBonus(character),
    initiative: getAbilityMod(character.dex)+initiativeRules(character).bonus,
    savingThrows: {
      str: calculateSavingThrow(character, 'str'),
      dex: calculateSavingThrow(character, 'dex'),
      con: calculateSavingThrow(character, 'con'),
      int: calculateSavingThrow(character, 'int'),
      wis: calculateSavingThrow(character, 'wis'),
      cha: calculateSavingThrow(character, 'cha'),
    },
    passivePerception,
  };
}

// ============= SPELL DAMAGE MODIFIERS =============
// Calculate bonus damage from racial/class/subclass features

export interface SpellDamageModifiers {
  bonusDamage: number;
  bonusDice: string | null;
  sources: string[];
}

const DRAGONBORN_ANCESTRY_DAMAGE: Record<string, string> = {
  'black': 'acid',
  'blue': 'lightning', 
  'brass': 'fire',
  'bronze': 'lightning',
  'copper': 'acid',
  'gold': 'fire',
  'green': 'poison',
  'red': 'fire',
  'silver': 'cold',
  'white': 'cold',
};

const DRACONIC_SORCERER_ANCESTRY_DAMAGE: Record<string, string> = {
  'black dragon': 'acid',
  'blue dragon': 'lightning',
  'brass dragon': 'fire',
  'bronze dragon': 'lightning',
  'copper dragon': 'acid',
  'gold dragon': 'fire',
  'green dragon': 'poison',
  'red dragon': 'fire',
  'silver dragon': 'cold',
  'white dragon': 'cold',
};

export function getDraconicAncestryDamageType(character: Character): string | null {
  const subrace = (character.subrace || '').toLowerCase();
  const subclass = (character.subclass || '').toLowerCase();
  const draconicAncestry = (character.draconicAncestry || '').toLowerCase();
  const classLower = (character.class || '').toLowerCase();
  
  // Check for Dragonborn subrace first
  for (const [ancestry, damageType] of Object.entries(DRAGONBORN_ANCESTRY_DAMAGE)) {
    if (subrace.includes(ancestry)) {
      return damageType;
    }
  }
  
  // Check for Draconic Bloodline Sorcerer
  if (classLower === 'sorcerer' && (subclass.includes('draconic') || subclass.includes('dragon'))) {
    // Check draconicAncestry field first
    if (draconicAncestry) {
      for (const [ancestry, damageType] of Object.entries(DRACONIC_SORCERER_ANCESTRY_DAMAGE)) {
        if (draconicAncestry.includes(ancestry.split(' ')[0])) {
          return damageType;
        }
      }
    }
    
    // Check subclass name for dragon color
    for (const [ancestry, damageType] of Object.entries(DRAGONBORN_ANCESTRY_DAMAGE)) {
      if (subclass.includes(ancestry)) {
        return damageType;
      }
    }
  }
  
  return null;
}

export function getSpellDamageModifiers(
  character: Character,
  spellDamageType: string | null,
  isCantrip: boolean = false
): SpellDamageModifiers {
  const result: SpellDamageModifiers = {
    bonusDamage: 0,
    bonusDice: null,
    sources: [],
  };
  
  const classLower = (character.class || '').toLowerCase();
  const subclass = (character.subclass || '').toLowerCase();
  const level = character.level;
  const chaMod = getAbilityMod(character.cha);
  const intMod = getAbilityMod(character.int);
  const wisMod = getAbilityMod(character.wis);
  
  // 1. Draconic Bloodline Sorcerer - Elemental Affinity (Level 6+)
  // PHB p. 102: Add CHA modifier to damage of spells that match ancestry damage type
  if (classLower === 'sorcerer' && 
      (subclass.includes('draconic') || subclass.includes('dragon')) && 
      level >= 6) {
    const ancestryDamage = getDraconicAncestryDamageType(character);
    if (ancestryDamage && spellDamageType && 
        spellDamageType.toLowerCase() === ancestryDamage.toLowerCase()) {
      result.bonusDamage += chaMod;
      result.sources.push(`Elemental Affinity (Draconic Sorcerer) +${chaMod}`);
    }
  }
  
  // 2. Evocation Wizard - Empowered Evocation (Level 10+)
  // PHB p. 117: Add INT modifier to damage of evocation spells
  if (classLower === 'wizard' && 
      (subclass.includes('evocation') || subclass.includes('evoker')) && 
      level >= 10) {
    // This applies to all evocation spells - caller should check spell school
    result.bonusDamage += intMod;
    result.sources.push(`Empowered Evocation (Evoker) +${intMod}`);
  }
  
  // 3. Light Domain Cleric - Potent Spellcasting (Level 8+)
  // PHB p. 61: Add WIS modifier to cleric cantrip damage
  if (classLower === 'cleric' && 
      (subclass.includes('light')) && 
      level >= 8 && isCantrip) {
    result.bonusDamage += wisMod;
    result.sources.push(`Potent Spellcasting (Light Domain) +${wisMod}`);
  }
  
  // 4. Arcana Domain Cleric - Potent Spellcasting (Level 8+)
  if (classLower === 'cleric' && 
      (subclass.includes('arcana')) && 
      level >= 8 && isCantrip) {
    result.bonusDamage += wisMod;
    result.sources.push(`Potent Spellcasting (Arcana Domain) +${wisMod}`);
  }
  
  // 5. Celestial Warlock - Radiant Soul (Level 6+)
  // XGE: Add CHA modifier to radiant/fire damage
  if (classLower === 'warlock' && 
      subclass.includes('celestial') && 
      level >= 6) {
    if (spellDamageType && ['radiant', 'fire'].includes(spellDamageType.toLowerCase())) {
      result.bonusDamage += chaMod;
      result.sources.push(`Radiant Soul (Celestial Warlock) +${chaMod}`);
    }
  }
  
  // 6. Fiend Warlock - Fiendish Resilience doesn't add damage, but Dark One's Blessing does at level 14
  // Skipping as it's more complex (on kill effects)
  
  // 7. Storm Sorcery - Heart of the Storm (Level 6+) 
  // XGE: When casting lightning/thunder spell, deal extra damage to creatures within 10 feet
  // This is an area effect, not direct damage bonus - handled separately
  
  return result;
}
