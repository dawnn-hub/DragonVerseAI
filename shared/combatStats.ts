import type { Character, EquipmentSlots, EquipmentItem, CharacterSpells, CharacterFeature, CharacterProficiencies } from './schema';
import { SRD_WEAPONS } from './equipment';

// Calculate ability modifier from score
export function getAbilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

// Get proficiency bonus by level
export function getProficiencyBonus(level: number): number {
  return Math.floor((level - 1) / 4) + 2;
}

// Calculate character's armor class from equipment
export function calculateAC(character: Character): number {
  const equipment = character.equipment as EquipmentSlots | null;
  const inventory = character.inventory as any[] || [];
  const dexMod = getAbilityMod(character.dex);
  const classLower = character.class.toLowerCase();
  
  // If no equipment, check inventory for equipped armor
  let armor: EquipmentItem | null = null;
  let shield: EquipmentItem | null = null;
  
  // Check equipment slots first (chest = armor, offHand could be shield)
  if (equipment) {
    // Chest slot is for armor
    if (equipment.chest) {
      armor = equipment.chest;
    }
    // OffHand could be a shield - check if it's a shield type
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
  
  // Also check inventory for equipped armor/shield if not found in equipment slots
  for (const item of inventory) {
    if (!item.equipped) continue;
    
    const itemName = (item.name || '').toLowerCase();
    const itemType = (item.type || '').toLowerCase();
    const itemCategory = (item.category || '').toLowerCase();
    const itemSubtype = (item.subtype || '').toLowerCase();
    
    // Check if it's armor
    if (!armor && (itemCategory === 'armor' || itemType === 'armor' || 
        itemSubtype.includes('armor') || 
        itemName.includes('leather') || itemName.includes('chain') || 
        itemName.includes('plate') || itemName.includes('mail') ||
        itemName.includes('hide') || itemName.includes('scale') ||
        itemName.includes('breastplate') || itemName.includes('half plate'))) {
      armor = item as EquipmentItem;
    }
    
    // Check if it's a shield
    if (!shield && (itemCategory === 'shield' || itemType === 'shield' || 
        itemName.includes('shield'))) {
      shield = item as EquipmentItem;
    }
  }
  
  let baseAC = 10;
  let maxDexBonus = Infinity;
  let armorType: string | null = null;
  
  if (armor) {
    // Try to get base AC from the armor
    if (armor.baseAC !== undefined && armor.baseAC > 0) {
      baseAC = armor.baseAC;
    } else {
      // Determine base AC from armor name/type if baseAC not set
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
    
    // Get armor type from item if available
    if (armor.armorType) {
      armorType = armor.armorType.toLowerCase();
    }
    
    // Armor type determines DEX bonus cap (PHB rules)
    switch (armorType) {
      case 'light':
        maxDexBonus = Infinity; // Full DEX
        break;
      case 'medium':
        maxDexBonus = 2; // Max +2 DEX
        break;
      case 'heavy':
        maxDexBonus = 0; // No DEX bonus
        break;
    }
    
    // Add magic bonus from armor
    if (armor.magicBonus) {
      baseAC += armor.magicBonus;
    }
    if (armor.acBonus) {
      baseAC += armor.acBonus;
    }
  }
  
  // Apply DEX bonus with cap
  let effectiveDexMod: number;
  if (armorType === 'heavy') {
    effectiveDexMod = 0; // Heavy armor: no DEX contribution
  } else {
    effectiveDexMod = Math.min(dexMod, maxDexBonus);
  }
  let totalAC = baseAC + effectiveDexMod;
  
  // Add shield bonus (+2 base, plus magic) - only if proficient
  const shieldProficientClasses = ['fighter', 'paladin', 'ranger', 'cleric', 'druid', 'barbarian'];
  const proficiencies = character.proficiencies as CharacterProficiencies | null;
  
  const hasShieldProficiency = shieldProficientClasses.includes(classLower) ||
    proficiencies?.armor?.some(a => a.toLowerCase().includes('shield') || a.toLowerCase() === 'shields');
  
  if (shield && hasShieldProficiency) {
    totalAC += 2;
    if (shield.magicBonus) {
      totalAC += shield.magicBonus;
    }
    if (shield.acBonus) {
      totalAC += shield.acBonus;
    }
  }
  
  // Check for other AC modifiers from equipment slots
  if (equipment) {
    const acBonusSlots: (keyof EquipmentSlots)[] = ['ring1', 'ring2', 'neck', 'back', 'feet', 'waist', 'hands', 'head', 'wrist'];
    for (const slot of acBonusSlots) {
      const item = equipment[slot] as EquipmentItem | undefined;
      if (item?.acBonus) {
        totalAC += item.acBonus;
      }
    }
  }
  
  // Check for class features that affect AC (Unarmored Defense)
  if (!armor) {
    if (classLower === 'barbarian') {
      // Barbarian Unarmored Defense: 10 + DEX + CON (can use shield)
      const barbarianAC = 10 + dexMod + getAbilityMod(character.con);
      if (barbarianAC > totalAC) {
        totalAC = barbarianAC;
        if (shield && hasShieldProficiency) totalAC += 2;
      }
    } else if (classLower === 'monk' && !shield) {
      // Monk Unarmored Defense: 10 + DEX + WIS (PHB: no armor or shield)
      const monkAC = 10 + dexMod + getAbilityMod(character.wis);
      if (monkAC > totalAC) {
        totalAC = monkAC;
      }
    }
  }
  
  return totalAC;
}

// Calculate attack bonus for a weapon
export function calculateAttackBonus(character: Character, weapon: EquipmentItem | null, isRanged: boolean = false): number {
  const proficiencyBonus = getProficiencyBonus(character.level);
  const proficiencies = character.proficiencies as CharacterProficiencies | null;
  
  // Determine ability modifier
  let abilityMod: number;
  const isFinesse = weapon?.properties?.toLowerCase().includes('finesse');
  
  if (isRanged || (isFinesse && getAbilityMod(character.dex) > getAbilityMod(character.str))) {
    abilityMod = getAbilityMod(character.dex);
  } else {
    abilityMod = getAbilityMod(character.str);
  }
  
  let attackBonus = abilityMod;
  
  // Add proficiency if proficient with weapon (PHB rules)
  const classLower = character.class.toLowerCase();
  const weaponName = weapon?.name?.toLowerCase() || '';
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
    warlock: { simple: false, martial: false, specific: ['dagger', 'dart', 'sling', 'quarterstaff', 'light crossbow'] },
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
  
  if (isProficient === true) {
    attackBonus += proficiencyBonus;
  }
  
  // Add magic bonus from weapon
  if (weapon?.magicBonus) {
    attackBonus += weapon.magicBonus;
  }
  if (weapon?.attackBonus) {
    attackBonus += weapon.attackBonus;
  }
  
  return attackBonus;
}

// Calculate damage bonus for a weapon
export function calculateDamageBonus(character: Character, weapon: EquipmentItem | null, isRanged: boolean = false): number {
  const isFinesse = weapon?.properties?.toLowerCase().includes('finesse');
  
  let abilityMod: number;
  if (isRanged || (isFinesse && getAbilityMod(character.dex) > getAbilityMod(character.str))) {
    abilityMod = getAbilityMod(character.dex);
  } else {
    abilityMod = getAbilityMod(character.str);
  }
  
  let damageBonus = abilityMod;
  
  // Add magic bonus
  if (weapon?.magicBonus) {
    damageBonus += weapon.magicBonus;
  }
  
  return damageBonus;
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
export function getWeaponDamage(weapon: EquipmentItem | null, character: Character, versatile: boolean = false): string {
  if (!weapon) {
    // Unarmed strike
    const classLower = character.class.toLowerCase();
    if (classLower === 'monk') {
      // Monk martial arts die
      if (character.level >= 17) return '1d10';
      if (character.level >= 11) return '1d8';
      if (character.level >= 5) return '1d6';
      return '1d4';
    }
    return '1d4'; // Standard unarmed
  }
  
  // Check for explicit damage property (from schema.ts EquipmentItem)
  if (weapon.damage) {
    // Clean up damage string - remove ability modifier suffixes like "+STR"
    const cleanDamage = weapon.damage.replace(/\+\w+/g, '').trim();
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
  const proficiencyBonus = getProficiencyBonus(character.level);
  const classLower = character.class.toLowerCase();
  
  // Determine spellcasting ability
  let spellcastingMod: number;
  switch (classLower) {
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
  
  return 8 + proficiencyBonus + spellcastingMod;
}

// Calculate spell attack bonus
export function calculateSpellAttackBonus(character: Character): number {
  const proficiencyBonus = getProficiencyBonus(character.level);
  const classLower = character.class.toLowerCase();
  
  let spellcastingMod: number;
  switch (classLower) {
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
  
  return proficiencyBonus + spellcastingMod;
}

// Get max HP for a character
export function calculateMaxHP(character: Character): number {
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
  
  // Level 1: max hit die + CON mod
  // Each level after: average roll + CON mod
  const avgRoll = Math.floor(die / 2) + 1;
  const hpAtLevel1 = die + conMod;
  const hpFromLevels = (character.level - 1) * (avgRoll + conMod);
  
  return Math.max(1, hpAtLevel1 + hpFromLevels);
}

// Calculate saving throw bonus
export function calculateSavingThrow(character: Character, ability: string): number {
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
  
  if (isProficient || classIsProficient) {
    return abilityMod + proficiencyBonus;
  }
  
  return abilityMod;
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

export function getCharacterCombatStats(character: Character): CharacterCombatStats {
  const equipment = character.equipment as EquipmentSlots | null;
  const mainWeapon = equipment?.mainHand || null;
  
  // Race-based speed
  const raceSpeed: Record<string, number> = {
    elf: 30, 'high elf': 30, 'wood elf': 35, 'dark elf': 30,
    dwarf: 25, 'hill dwarf': 25, 'mountain dwarf': 25,
    halfling: 25, lightfoot: 25, stout: 25,
    human: 30, variant: 30,
    dragonborn: 30,
    gnome: 25, 'forest gnome': 25, 'rock gnome': 25,
    'half-elf': 30,
    'half-orc': 30,
    tiefling: 30,
  };
  
  const race = character.race?.toLowerCase() || 'human';
  const speed = raceSpeed[race] || 30;
  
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
    attackBonus: calculateAttackBonus(character, mainWeapon, false),
    damageBonus: calculateDamageBonus(character, mainWeapon, false),
    damageDice: getWeaponDamage(mainWeapon, character),
    spellSaveDC: calculateSpellSaveDC(character),
    spellAttackBonus: calculateSpellAttackBonus(character),
    initiative: getAbilityMod(character.dex),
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
