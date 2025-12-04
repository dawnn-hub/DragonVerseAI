import type { Character, EquipmentSlots, EquipmentItem, CharacterSpells, CharacterFeature, CharacterProficiencies } from './schema';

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
  const dexMod = getAbilityMod(character.dex);
  
  // If no equipment, use unarmored AC
  if (!equipment) {
    return 10 + dexMod;
  }
  
  // Check for equipped armor
  const armor = equipment.armor;
  const shield = equipment.shield;
  
  let baseAC = 10;
  let maxDexBonus = Infinity;
  
  if (armor) {
    if (armor.baseAC !== undefined) {
      baseAC = armor.baseAC;
    }
    
    // Armor type determines DEX bonus cap (PHB rules)
    switch (armor.armorType) {
      case 'light':
        maxDexBonus = Infinity; // Full DEX
        break;
      case 'medium':
        maxDexBonus = 2; // Max +2 DEX
        break;
      case 'heavy':
        maxDexBonus = 0; // No DEX bonus (PHB: heavy armor ignores DEX entirely)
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
  // PHB: Heavy armor ignores DEX entirely (always 0), light/medium armor allows negative DEX penalty
  let effectiveDexMod: number;
  if (armor?.armorType === 'heavy') {
    effectiveDexMod = 0; // Heavy armor: no DEX contribution at all
  } else {
    effectiveDexMod = Math.min(dexMod, maxDexBonus); // Allow negative DEX for light/medium
  }
  let totalAC = baseAC + effectiveDexMod;
  
  // Add shield bonus (+2 base, plus magic) - only if proficient
  // PHB: Shield proficiency by class
  const shieldProficientClasses = ['fighter', 'paladin', 'ranger', 'cleric', 'druid', 'barbarian'];
  const proficiencies = character.proficiencies as CharacterProficiencies | null;
  const classLower = character.class.toLowerCase();
  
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
  
  // Check for other AC modifiers from equipment
  const slots: (keyof EquipmentSlots)[] = ['ring1', 'ring2', 'amulet', 'cloak', 'boots', 'belt', 'gloves', 'helm'];
  for (const slot of slots) {
    const item = equipment[slot] as EquipmentItem | undefined;
    if (item?.acBonus) {
      totalAC += item.acBonus;
    }
  }
  
  // Check for class features that affect AC (Unarmored Defense)
  // Note: classLower already defined above for shield proficiency
  if (!armor) {
    if (classLower === 'barbarian') {
      // Barbarian Unarmored Defense: 10 + DEX + CON (can use shield)
      const barbarianAC = 10 + dexMod + getAbilityMod(character.con);
      if (barbarianAC > totalAC) {
        totalAC = barbarianAC;
        if (shield) totalAC += 2;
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

// Get weapon damage dice
export function getWeaponDamage(weapon: EquipmentItem | null, character: Character): string {
  if (!weapon || !weapon.damage) {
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
  return weapon.damage;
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
