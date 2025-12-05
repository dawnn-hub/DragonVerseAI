// D&D 5e Equipment System
// Comprehensive item database with slot restrictions, stats, and full details

export const MAX_ATTUNEMENT_SLOTS = 3;

// ============= ITEM CATEGORIES =============
export const ITEM_CATEGORIES = {
  weapon: 'Weapon',
  armor: 'Armor',
  shield: 'Shield',
  ammunition: 'Ammunition',
  adventuringGear: 'Adventuring Gear',
  tool: 'Tool',
  mount: 'Mount',
  vehicle: 'Vehicle',
  potion: 'Potion',
  scroll: 'Scroll',
  wand: 'Wand',
  rod: 'Rod',
  staff: 'Staff',
  ring: 'Ring',
  wondrousItem: 'Wondrous Item',
} as const;

export type ItemCategory = keyof typeof ITEM_CATEGORIES;

// ============= ITEM CATEGORY ICONS =============
// Maps category to lucide-react icon name for UI display
export const ITEM_CATEGORY_ICONS: Record<ItemCategory | string, string> = {
  weapon: 'Sword',
  armor: 'Shield',
  shield: 'ShieldHalf',
  ammunition: 'Target',
  adventuringGear: 'Backpack',
  tool: 'Wrench',
  mount: 'Horse',
  vehicle: 'Caravan',
  potion: 'Flask',
  scroll: 'Scroll',
  wand: 'Wand2',
  rod: 'Scepter',
  staff: 'Wand',
  ring: 'CircleDot',
  wondrousItem: 'Sparkles',
};

// ============= WEAPON SUBTYPE ICONS =============
// More specific icons for weapon types
export const WEAPON_SUBTYPE_ICONS: Record<string, string> = {
  // Simple Melee
  club: 'Gavel',
  dagger: 'Knife',
  greatclub: 'Gavel',
  handaxe: 'Axe',
  javelin: 'ArrowUp',
  'light hammer': 'Hammer',
  mace: 'Gavel',
  quarterstaff: 'Wand',
  sickle: 'Slice',
  spear: 'ArrowUp',
  // Simple Ranged
  'light crossbow': 'Crosshair',
  crossbow: 'Crosshair',
  dart: 'MoveUpRight',
  shortbow: 'Target',
  bow: 'Target',
  sling: 'Circle',
  // Martial Melee
  battleaxe: 'Axe',
  flail: 'Link2',
  glaive: 'Sword',
  greataxe: 'Axe',
  greatsword: 'Swords',
  halberd: 'Sword',
  lance: 'ArrowUp',
  longsword: 'Sword',
  maul: 'Hammer',
  morningstar: 'Sparkles',
  pike: 'ArrowUp',
  rapier: 'Sword',
  scimitar: 'Sword',
  shortsword: 'Sword',
  trident: 'Trident',
  'war pick': 'Pickaxe',
  warhammer: 'Hammer',
  whip: 'Link',
  // Martial Ranged
  blowgun: 'Wind',
  'hand crossbow': 'Crosshair',
  'heavy crossbow': 'Crosshair',
  longbow: 'Target',
  net: 'Grid3x3',
};

// ============= EQUIPMENT SLOTS =============
export const EQUIPMENT_SLOTS = {
  head: {
    name: 'Head',
    icon: 'crown',
    description: 'Helmets, circlets, headbands',
    validCategories: ['wondrousItem'] as ItemCategory[],
    validSubtypes: ['helm', 'helmet', 'hat', 'circlet', 'headband', 'crown', 'cap', 'hood'],
  },
  neck: {
    name: 'Neck',
    icon: 'gem',
    description: 'Amulets, necklaces, medallions',
    validCategories: ['wondrousItem'] as ItemCategory[],
    validSubtypes: ['amulet', 'necklace', 'periapt', 'medallion', 'brooch', 'pendant', 'choker', 'torque'],
  },
  back: {
    name: 'Back',
    icon: 'shirt',
    description: 'Cloaks, capes, mantles',
    validCategories: ['wondrousItem'] as ItemCategory[],
    validSubtypes: ['cloak', 'cape', 'mantle', 'wings', 'backpack'],
  },
  chest: {
    name: 'Chest / Body',
    icon: 'shield',
    description: 'Armor, robes, vests',
    validCategories: ['armor', 'wondrousItem'] as ItemCategory[],
    validSubtypes: ['armor', 'robe', 'vest', 'vestment', 'coat', 'shirt', 'tunic'],
  },
  wrists: {
    name: 'Wrists',
    icon: 'watch',
    description: 'Bracers, bracelets',
    validCategories: ['wondrousItem'] as ItemCategory[],
    validSubtypes: ['bracers', 'bracelet', 'vambraces', 'shackles', 'manacles'],
  },
  hands: {
    name: 'Hands',
    icon: 'hand',
    description: 'Gloves, gauntlets',
    validCategories: ['wondrousItem'] as ItemCategory[],
    validSubtypes: ['gloves', 'gauntlets', 'glove', 'gauntlet'],
  },
  waist: {
    name: 'Waist',
    icon: 'ribbon',
    description: 'Belts, girdles, sashes',
    validCategories: ['wondrousItem'] as ItemCategory[],
    validSubtypes: ['belt', 'girdle', 'sash', 'cord'],
  },
  ring1: {
    name: 'Ring (Left)',
    icon: 'circle',
    description: 'Magic rings',
    validCategories: ['ring'] as ItemCategory[],
    validSubtypes: ['ring'],
  },
  ring2: {
    name: 'Ring (Right)',
    icon: 'circle',
    description: 'Magic rings',
    validCategories: ['ring'] as ItemCategory[],
    validSubtypes: ['ring'],
  },
  feet: {
    name: 'Feet',
    icon: 'footprints',
    description: 'Boots, shoes, slippers',
    validCategories: ['wondrousItem'] as ItemCategory[],
    validSubtypes: ['boots', 'shoes', 'slippers', 'sandals', 'greaves'],
  },
  mainHand: {
    name: 'Main Hand',
    icon: 'sword',
    description: 'Weapons, rods, staves, wands',
    validCategories: ['weapon', 'rod', 'staff', 'wand'] as ItemCategory[],
    validSubtypes: [],
  },
  offHand: {
    name: 'Off Hand',
    icon: 'shield',
    description: 'Shield, light weapon, or focus',
    validCategories: ['shield', 'weapon', 'rod', 'staff', 'wand'] as ItemCategory[],
    validSubtypes: [],
  },
  ammunition: {
    name: 'Ammunition',
    icon: 'target',
    description: 'Arrows, bolts, bullets',
    validCategories: ['ammunition'] as ItemCategory[],
    validSubtypes: ['arrow', 'bolt', 'bullet', 'needle', 'dart'],
  },
} as const;

export type EquipmentSlotId = keyof typeof EQUIPMENT_SLOTS;

// ============= RARITY LEVELS =============
export const RARITY_LEVELS = {
  mundane: { name: 'Mundane', color: '#6B7280', bgColor: 'bg-slate-100', textColor: 'text-slate-700', borderColor: 'border-slate-300' },
  common: { name: 'Common', color: '#9CA3AF', bgColor: 'bg-gray-100', textColor: 'text-gray-700', borderColor: 'border-gray-300' },
  uncommon: { name: 'Uncommon', color: '#22C55E', bgColor: 'bg-green-100', textColor: 'text-green-700', borderColor: 'border-green-400' },
  rare: { name: 'Rare', color: '#3B82F6', bgColor: 'bg-blue-100', textColor: 'text-blue-700', borderColor: 'border-blue-400' },
  'very rare': { name: 'Very Rare', color: '#8B5CF6', bgColor: 'bg-purple-100', textColor: 'text-purple-700', borderColor: 'border-purple-400' },
  legendary: { name: 'Legendary', color: '#F59E0B', bgColor: 'bg-amber-100', textColor: 'text-amber-700', borderColor: 'border-amber-400' },
  artifact: { name: 'Artifact', color: '#EF4444', bgColor: 'bg-red-100', textColor: 'text-red-700', borderColor: 'border-red-400' },
} as const;

export type ItemRarity = keyof typeof RARITY_LEVELS;

// ============= WEAPON PROPERTIES =============
export const WEAPON_PROPERTIES = {
  ammunition: 'Requires ammunition to fire',
  finesse: 'Use DEX or STR for attack/damage',
  heavy: 'Small creatures have disadvantage',
  light: 'Good for two-weapon fighting',
  loading: 'One attack per action regardless of attacks',
  range: 'Can make ranged attacks',
  reach: '+5 ft reach',
  special: 'See item description',
  thrown: 'Can be thrown for ranged attack',
  twoHanded: 'Requires two hands to use',
  versatile: 'Can be used one or two-handed',
  monk: 'Monk weapon',
  silvered: 'Silvered weapon',
  magical: 'Magical weapon',
} as const;

export type WeaponProperty = keyof typeof WEAPON_PROPERTIES;

// ============= ARMOR TYPES =============
export const ARMOR_TYPES = {
  none: { name: 'Unarmored', maxDexBonus: null, stealthDisadvantage: false },
  light: { name: 'Light Armor', maxDexBonus: null, stealthDisadvantage: false },
  medium: { name: 'Medium Armor', maxDexBonus: 2, stealthDisadvantage: false },
  heavy: { name: 'Heavy Armor', maxDexBonus: 0, stealthDisadvantage: true },
  shield: { name: 'Shield', maxDexBonus: null, stealthDisadvantage: false },
} as const;

export type ArmorType = keyof typeof ARMOR_TYPES;

// ============= DAMAGE TYPES =============
export const DAMAGE_TYPES = [
  'bludgeoning', 'piercing', 'slashing',
  'acid', 'cold', 'fire', 'force', 'lightning',
  'necrotic', 'poison', 'psychic', 'radiant', 'thunder',
] as const;

export type DamageType = typeof DAMAGE_TYPES[number];

// ============= ABILITY SCORES =============
export const ABILITIES = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'] as const;
export type Ability = typeof ABILITIES[number];
export const ABILITY_ABBREVIATIONS: Record<Ability, string> = {
  strength: 'STR',
  dexterity: 'DEX',
  constitution: 'CON',
  intelligence: 'INT',
  wisdom: 'WIS',
  charisma: 'CHA',
};

// ============= SKILLS =============
export const SKILLS = [
  'acrobatics', 'animalHandling', 'arcana', 'athletics', 'deception',
  'history', 'insight', 'intimidation', 'investigation', 'medicine',
  'nature', 'perception', 'performance', 'persuasion', 'religion',
  'sleightOfHand', 'stealth', 'survival'
] as const;
export type Skill = typeof SKILLS[number];

// ============= COMPREHENSIVE ITEM MODIFIERS =============
export interface ItemModifiers {
  // AC Modifiers
  acBonus?: number;
  
  // Attack and Damage Modifiers
  attackBonus?: number;
  damageBonus?: number;
  meleeAttackBonus?: number;
  meleeDamageBonus?: number;
  rangedAttackBonus?: number;
  rangedDamageBonus?: number;
  
  // Ability Score Modifiers
  abilityScoreBonuses?: Partial<Record<Ability, number>>;
  abilityScoreSet?: Partial<Record<Ability, number>>; // Sets ability to fixed value (e.g., Gauntlets of Ogre Power)
  
  // Saving Throw Modifiers
  savingThrowBonus?: number; // Universal bonus to all saves
  savingThrowBonuses?: Partial<Record<Ability, number>>; // Per-ability save bonuses
  
  // Skill Modifiers
  skillBonuses?: Partial<Record<Skill, number>>;
  
  // Speed Modifiers
  speedBonus?: number;
  flySpeed?: number;
  swimSpeed?: number;
  climbSpeed?: number;
  burrowSpeed?: number;
  
  // HP Modifiers
  maxHpBonus?: number;
  maxHpBonusPerLevel?: number;
  
  // Spellcasting Modifiers
  spellAttackBonus?: number;
  spellSaveDCBonus?: number;
  
  // Combat Modifiers
  initiativeBonus?: number;
  
  // Resistances and Immunities
  damageResistances?: DamageType[];
  damageImmunities?: DamageType[];
  damageVulnerabilities?: DamageType[];
  conditionImmunities?: string[];
  
  // Special Properties
  darkvision?: number;
  blindsight?: number;
  tremorsense?: number;
  truesight?: number;
  
  // Advantage/Disadvantage Flags
  advantageOnSaves?: string[]; // e.g., ['poison', 'fear']
  advantageOnChecks?: string[]; // e.g., ['stealth', 'perception']
}

// ============= MAIN ITEM INTERFACE =============
export interface EquipmentItem {
  id: string;
  slug: string;
  name: string;
  category: ItemCategory;
  subtype?: string;
  rarity: ItemRarity;
  magical: boolean;
  
  // Cost
  costValue?: number;
  costUnit?: 'cp' | 'sp' | 'ep' | 'gp' | 'pp';
  
  // Weight
  weight?: number;
  
  // Description
  description: string;
  shortDescription?: string;
  
  // Valid equipment slots
  validSlots: EquipmentSlotId[];
  
  // Attunement
  requiresAttunement: boolean;
  attunementRestriction?: string;
  
  // Armor stats
  armorType?: ArmorType;
  acBase?: number;
  acBonus?: number;
  acDexBonus?: boolean;
  maxDexBonus?: number | null;
  strengthRequirement?: number;
  stealthDisadvantage?: boolean;
  
  // Weapon stats
  weaponType?: 'simple' | 'martial';
  damageAmount?: string;
  damageType?: DamageType;
  versatileDamage?: string;
  rangeNormal?: number;
  rangeLong?: number;
  properties?: WeaponProperty[];
  
  // Legacy magic bonuses (for backward compatibility)
  attackBonus?: number;
  damageBonus?: number;
  savingThrowBonus?: number;
  spellAttackBonus?: number;
  spellSaveDCBonus?: number;
  abilityBonuses?: { ability: string; bonus: number }[];
  
  // Comprehensive modifiers (new system)
  modifiers?: ItemModifiers;
  
  // Charges (for magic items)
  charges?: number;
  chargesRegen?: string;
  
  // Consumable
  consumable?: boolean;
  
  // Source
  source: 'srd' | 'open5e' | 'custom';
  sourceDocument?: string;
}

// ============= INVENTORY ITEM (Character's copy) =============
export interface CharacterInventoryItem extends EquipmentItem {
  visibleId: string;
  quantity: number;
  equipped: boolean;
  attuned: boolean;
  equippedSlot?: EquipmentSlotId;
  currentCharges?: number;
  notes?: string;
}

// ============= AGGREGATED EQUIPMENT STATS =============
export interface AggregatedEquipmentStats {
  // AC contributions
  baseAC: number; // From armor (only highest)
  shieldBonus: number;
  acBonuses: number; // Sum of all AC bonuses (rings, cloaks, etc.)
  totalACBonus: number;
  
  // Attack/Damage bonuses
  meleeAttackBonus: number;
  meleeDamageBonus: number;
  rangedAttackBonus: number;
  rangedDamageBonus: number;
  
  // Ability Score Modifiers
  abilityBonuses: Record<Ability, number>;
  abilitySetValues: Partial<Record<Ability, number>>; // Fixed values like Gauntlets of Ogre Power
  
  // Saving Throw Bonuses
  savingThrowBonus: number; // Universal
  savingThrowBonuses: Record<Ability, number>; // Per-ability
  
  // Skill Bonuses
  skillBonuses: Partial<Record<Skill, number>>;
  
  // Speed
  speedBonus: number;
  flySpeed: number;
  swimSpeed: number;
  climbSpeed: number;
  burrowSpeed: number;
  
  // HP
  maxHpBonus: number;
  maxHpBonusPerLevel: number;
  
  // Spellcasting
  spellAttackBonus: number;
  spellSaveDCBonus: number;
  
  // Combat
  initiativeBonus: number;
  
  // Resistances
  damageResistances: DamageType[];
  damageImmunities: DamageType[];
  conditionImmunities: string[];
  
  // Senses
  darkvision: number;
  blindsight: number;
  
  // Armor properties
  stealthDisadvantage: boolean;
  strengthRequirement: number;
  
  // Equipped items summary
  equippedItems: { slot: EquipmentSlotId; item: CharacterInventoryItem }[];
  attunedCount: number;
}

// ============= STAT CALCULATION SERVICE =============
export function calculateEquipmentStats(equippedItems: CharacterInventoryItem[]): AggregatedEquipmentStats {
  const stats: AggregatedEquipmentStats = {
    baseAC: 0,
    shieldBonus: 0,
    acBonuses: 0,
    totalACBonus: 0,
    meleeAttackBonus: 0,
    meleeDamageBonus: 0,
    rangedAttackBonus: 0,
    rangedDamageBonus: 0,
    abilityBonuses: { strength: 0, dexterity: 0, constitution: 0, intelligence: 0, wisdom: 0, charisma: 0 },
    abilitySetValues: {},
    savingThrowBonus: 0,
    savingThrowBonuses: { strength: 0, dexterity: 0, constitution: 0, intelligence: 0, wisdom: 0, charisma: 0 },
    skillBonuses: {},
    speedBonus: 0,
    flySpeed: 0,
    swimSpeed: 0,
    climbSpeed: 0,
    burrowSpeed: 0,
    maxHpBonus: 0,
    maxHpBonusPerLevel: 0,
    spellAttackBonus: 0,
    spellSaveDCBonus: 0,
    initiativeBonus: 0,
    damageResistances: [],
    damageImmunities: [],
    conditionImmunities: [],
    darkvision: 0,
    blindsight: 0,
    stealthDisadvantage: false,
    strengthRequirement: 0,
    equippedItems: [],
    attunedCount: 0,
  };
  
  for (const item of equippedItems) {
    if (!item.equipped) continue;
    
    // Track equipped items
    if (item.equippedSlot) {
      stats.equippedItems.push({ slot: item.equippedSlot, item });
    }
    
    // Track attunement
    if (item.attuned) stats.attunedCount++;
    
    // Skip items requiring attunement that aren't attuned
    if (item.requiresAttunement && !item.attuned) continue;
    
    // Get modifiers from both legacy fields and new modifiers object
    const mods = item.modifiers || {};
    
    // AC from armor (only highest base AC)
    if (item.category === 'armor' && item.acBase && item.acBase > stats.baseAC) {
      stats.baseAC = item.acBase;
      stats.stealthDisadvantage = item.stealthDisadvantage || false;
      stats.strengthRequirement = Math.max(stats.strengthRequirement, item.strengthRequirement || 0);
    }
    
    // Shield bonus (only one shield)
    if (item.category === 'shield' && item.acBonus) {
      stats.shieldBonus = Math.max(stats.shieldBonus, item.acBonus);
    }
    
    // AC bonuses (stack from different items)
    if (item.acBonus && item.category !== 'shield' && item.category !== 'armor') {
      stats.acBonuses += item.acBonus;
    }
    if (mods.acBonus) stats.acBonuses += mods.acBonus;
    
    // Attack and damage bonuses
    const attackBonus = item.attackBonus || mods.attackBonus || 0;
    const damageBonus = item.damageBonus || mods.damageBonus || 0;
    
    // Apply to both melee and ranged by default
    stats.meleeAttackBonus += attackBonus + (mods.meleeAttackBonus || 0);
    stats.meleeDamageBonus += damageBonus + (mods.meleeDamageBonus || 0);
    stats.rangedAttackBonus += attackBonus + (mods.rangedAttackBonus || 0);
    stats.rangedDamageBonus += damageBonus + (mods.rangedDamageBonus || 0);
    
    // Ability score bonuses
    if (mods.abilityScoreBonuses) {
      for (const [ability, bonus] of Object.entries(mods.abilityScoreBonuses)) {
        stats.abilityBonuses[ability as Ability] += bonus || 0;
      }
    }
    // Legacy ability bonuses
    if (item.abilityBonuses) {
      for (const { ability, bonus } of item.abilityBonuses) {
        const ab = ability.toLowerCase() as Ability;
        if (ABILITIES.includes(ab)) {
          stats.abilityBonuses[ab] += bonus;
        }
      }
    }
    
    // Ability score set values (take highest)
    if (mods.abilityScoreSet) {
      for (const [ability, value] of Object.entries(mods.abilityScoreSet)) {
        const current = stats.abilitySetValues[ability as Ability] || 0;
        stats.abilitySetValues[ability as Ability] = Math.max(current, value || 0);
      }
    }
    
    // Saving throw bonuses
    const saveBonus = item.savingThrowBonus || mods.savingThrowBonus || 0;
    stats.savingThrowBonus += saveBonus;
    if (mods.savingThrowBonuses) {
      for (const [ability, bonus] of Object.entries(mods.savingThrowBonuses)) {
        stats.savingThrowBonuses[ability as Ability] += bonus || 0;
      }
    }
    
    // Skill bonuses
    if (mods.skillBonuses) {
      for (const [skill, bonus] of Object.entries(mods.skillBonuses)) {
        stats.skillBonuses[skill as Skill] = (stats.skillBonuses[skill as Skill] || 0) + (bonus || 0);
      }
    }
    
    // Speed bonuses
    stats.speedBonus += mods.speedBonus || 0;
    stats.flySpeed = Math.max(stats.flySpeed, mods.flySpeed || 0);
    stats.swimSpeed = Math.max(stats.swimSpeed, mods.swimSpeed || 0);
    stats.climbSpeed = Math.max(stats.climbSpeed, mods.climbSpeed || 0);
    stats.burrowSpeed = Math.max(stats.burrowSpeed, mods.burrowSpeed || 0);
    
    // HP bonuses
    stats.maxHpBonus += mods.maxHpBonus || 0;
    stats.maxHpBonusPerLevel += mods.maxHpBonusPerLevel || 0;
    
    // Spellcasting bonuses
    stats.spellAttackBonus += item.spellAttackBonus || mods.spellAttackBonus || 0;
    stats.spellSaveDCBonus += item.spellSaveDCBonus || mods.spellSaveDCBonus || 0;
    
    // Initiative
    stats.initiativeBonus += mods.initiativeBonus || 0;
    
    // Resistances (collect unique)
    if (mods.damageResistances) {
      for (const r of mods.damageResistances) {
        if (!stats.damageResistances.includes(r)) stats.damageResistances.push(r);
      }
    }
    if (mods.damageImmunities) {
      for (const i of mods.damageImmunities) {
        if (!stats.damageImmunities.includes(i)) stats.damageImmunities.push(i);
      }
    }
    if (mods.conditionImmunities) {
      for (const c of mods.conditionImmunities) {
        if (!stats.conditionImmunities.includes(c)) stats.conditionImmunities.push(c);
      }
    }
    
    // Senses (take highest)
    stats.darkvision = Math.max(stats.darkvision, mods.darkvision || 0);
    stats.blindsight = Math.max(stats.blindsight, mods.blindsight || 0);
  }
  
  // Calculate total AC bonus
  stats.totalACBonus = stats.shieldBonus + stats.acBonuses;
  
  return stats;
}

// ============= APPLY EQUIPMENT TO CHARACTER STATS =============
export interface CharacterBaseStats {
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  level: number;
  proficiencyBonus: number;
  baseSpeed: number;
  baseAC?: number;
  saveProficiencies: Ability[];
  skillProficiencies: Skill[];
}

export interface ModifiedCharacterStats extends CharacterBaseStats {
  modifiedAbilities: Record<Ability, number>;
  modifiedAC: number;
  modifiedSpeed: number;
  modifiedMaxHp: number;
  modifiedSaves: Record<Ability, number>;
  modifiedSkills: Partial<Record<Skill, number>>;
  attackBonuses: { melee: number; ranged: number };
  damageBonuses: { melee: number; ranged: number };
  spellAttackBonus: number;
  spellSaveDC: number;
  equipmentStats: AggregatedEquipmentStats;
}

export function applyEquipmentToStats(
  baseStats: CharacterBaseStats,
  equippedItems: CharacterInventoryItem[]
): ModifiedCharacterStats {
  const eqStats = calculateEquipmentStats(equippedItems);
  
  // Calculate modified abilities
  const modifiedAbilities: Record<Ability, number> = { ...baseStats } as Record<Ability, number>;
  for (const ability of ABILITIES) {
    // Apply set values first (take highest)
    if (eqStats.abilitySetValues[ability] !== undefined) {
      modifiedAbilities[ability] = Math.max(baseStats[ability], eqStats.abilitySetValues[ability]!);
    }
    // Then apply bonuses
    modifiedAbilities[ability] += eqStats.abilityBonuses[ability];
    // Cap at 20 for normal bonuses (30 for set values)
    const cap = eqStats.abilitySetValues[ability] !== undefined ? 30 : 20;
    modifiedAbilities[ability] = Math.min(modifiedAbilities[ability], cap);
  }
  
  // Calculate ability modifiers
  const getAbilityMod = (score: number) => Math.floor((score - 10) / 2);
  const dexMod = getAbilityMod(modifiedAbilities.dexterity);
  
  // Calculate AC
  let modifiedAC: number;
  if (eqStats.baseAC > 0) {
    // Has armor equipped
    modifiedAC = eqStats.baseAC + eqStats.totalACBonus;
    // Add DEX if armor allows it
    const armorItem = eqStats.equippedItems.find(e => e.item.category === 'armor');
    if (armorItem?.item.acDexBonus) {
      const maxDex = armorItem.item.maxDexBonus ?? Infinity;
      modifiedAC += Math.min(dexMod, maxDex);
    }
  } else {
    // Unarmored: 10 + DEX
    modifiedAC = (baseStats.baseAC || 10) + dexMod + eqStats.totalACBonus;
  }
  
  // Calculate modified saves
  const modifiedSaves: Record<Ability, number> = {} as Record<Ability, number>;
  for (const ability of ABILITIES) {
    const abilityMod = getAbilityMod(modifiedAbilities[ability]);
    const profBonus = baseStats.saveProficiencies.includes(ability) ? baseStats.proficiencyBonus : 0;
    const eqBonus = eqStats.savingThrowBonus + eqStats.savingThrowBonuses[ability];
    modifiedSaves[ability] = abilityMod + profBonus + eqBonus;
  }
  
  // Calculate modified skills
  const SKILL_ABILITIES: Record<Skill, Ability> = {
    acrobatics: 'dexterity', animalHandling: 'wisdom', arcana: 'intelligence',
    athletics: 'strength', deception: 'charisma', history: 'intelligence',
    insight: 'wisdom', intimidation: 'charisma', investigation: 'intelligence',
    medicine: 'wisdom', nature: 'intelligence', perception: 'wisdom',
    performance: 'charisma', persuasion: 'charisma', religion: 'intelligence',
    sleightOfHand: 'dexterity', stealth: 'dexterity', survival: 'wisdom',
  };
  
  const modifiedSkills: Partial<Record<Skill, number>> = {};
  for (const skill of SKILLS) {
    const ability = SKILL_ABILITIES[skill];
    const abilityMod = getAbilityMod(modifiedAbilities[ability]);
    const profBonus = baseStats.skillProficiencies.includes(skill) ? baseStats.proficiencyBonus : 0;
    const eqBonus = eqStats.skillBonuses[skill] || 0;
    modifiedSkills[skill] = abilityMod + profBonus + eqBonus;
  }
  
  // Speed
  const modifiedSpeed = baseStats.baseSpeed + eqStats.speedBonus;
  
  // HP bonus
  const modifiedMaxHp = eqStats.maxHpBonus + (eqStats.maxHpBonusPerLevel * baseStats.level);
  
  return {
    ...baseStats,
    modifiedAbilities,
    modifiedAC,
    modifiedSpeed,
    modifiedMaxHp,
    modifiedSaves,
    modifiedSkills,
    attackBonuses: { melee: eqStats.meleeAttackBonus, ranged: eqStats.rangedAttackBonus },
    damageBonuses: { melee: eqStats.meleeDamageBonus, ranged: eqStats.rangedDamageBonus },
    spellAttackBonus: eqStats.spellAttackBonus,
    spellSaveDC: eqStats.spellSaveDCBonus,
    equipmentStats: eqStats,
  };
}

// ============= SLOT VALIDATION =============
export function canEquipToSlot(item: EquipmentItem, slotId: EquipmentSlotId): boolean {
  return item.validSlots.includes(slotId);
}

export function getValidSlotsForItem(item: EquipmentItem): EquipmentSlotId[] {
  return item.validSlots;
}

export function determineValidSlots(item: Partial<EquipmentItem>): EquipmentSlotId[] {
  const slots: EquipmentSlotId[] = [];
  const category = item.category;
  const subtype = item.subtype?.toLowerCase() || '';
  const name = item.name?.toLowerCase() || '';
  
  for (const [slotId, slotDef] of Object.entries(EQUIPMENT_SLOTS)) {
    if (category && slotDef.validCategories.includes(category)) {
      slots.push(slotId as EquipmentSlotId);
      continue;
    }
    
    if (slotDef.validSubtypes.length > 0) {
      for (const validSubtype of slotDef.validSubtypes) {
        if (subtype.includes(validSubtype) || name.includes(validSubtype)) {
          slots.push(slotId as EquipmentSlotId);
          break;
        }
      }
    }
  }
  
  return Array.from(new Set(slots));
}

// ============= PARSE BONUSES FROM DESCRIPTION =============
export function parseBonusesFromDescription(desc: string): {
  acBonus?: number;
  attackBonus?: number;
  damageBonus?: number;
  savingThrowBonus?: number;
} {
  const bonuses: {
    acBonus?: number;
    attackBonus?: number;
    damageBonus?: number;
    savingThrowBonus?: number;
  } = {};
  
  const acMatch = desc.match(/\+(\d+)\s*(?:bonus\s+to\s+)?(?:AC|armor class)/i);
  if (acMatch) bonuses.acBonus = parseInt(acMatch[1]);
  
  const attackMatch = desc.match(/\+(\d+)\s*(?:bonus\s+to\s+)?attack(?:\s+and\s+damage)?\s+rolls?/i);
  if (attackMatch) {
    bonuses.attackBonus = parseInt(attackMatch[1]);
    if (desc.toLowerCase().includes('attack and damage')) {
      bonuses.damageBonus = parseInt(attackMatch[1]);
    }
  }
  
  const damageMatch = desc.match(/\+(\d+)\s*(?:bonus\s+to\s+)?damage\s+rolls?/i);
  if (damageMatch && !bonuses.damageBonus) {
    bonuses.damageBonus = parseInt(damageMatch[1]);
  }
  
  const saveMatch = desc.match(/\+(\d+)\s*(?:bonus\s+to\s+)?saving throws?/i);
  if (saveMatch) bonuses.savingThrowBonus = parseInt(saveMatch[1]);
  
  return bonuses;
}

// ============= FORMAT ITEM STATS FOR DISPLAY =============
export function formatItemStats(item: EquipmentItem): string[] {
  const stats: string[] = [];
  
  if (item.acBase) {
    let acText = `AC ${item.acBase}`;
    if (item.acDexBonus) {
      acText += item.maxDexBonus !== null ? ` + DEX (max ${item.maxDexBonus})` : ' + DEX';
    }
    stats.push(acText);
  }
  
  if (item.acBonus) stats.push(`+${item.acBonus} AC`);
  
  if (item.damageAmount) {
    let dmgText = `${item.damageAmount} ${item.damageType || ''}`;
    if (item.versatileDamage) dmgText += ` (${item.versatileDamage} versatile)`;
    stats.push(dmgText.trim());
  }
  
  if (item.attackBonus) stats.push(`+${item.attackBonus} to hit`);
  if (item.damageBonus && !item.attackBonus) stats.push(`+${item.damageBonus} damage`);
  
  if (item.rangeNormal) {
    stats.push(item.rangeLong 
      ? `Range ${item.rangeNormal}/${item.rangeLong} ft`
      : `Range ${item.rangeNormal} ft`
    );
  }
  
  if (item.strengthRequirement) stats.push(`Requires STR ${item.strengthRequirement}`);
  if (item.stealthDisadvantage) stats.push('Stealth Disadvantage');
  
  if (item.charges) {
    stats.push(`${item.charges} charges${item.chargesRegen ? ` (${item.chargesRegen})` : ''}`);
  }
  
  if (item.properties?.length) {
    const propNames = item.properties.map(p => p.replace(/([A-Z])/g, ' $1').trim());
    stats.push(propNames.join(', '));
  }
  
  return stats;
}

// ============= FORMAT COST =============
export function formatCost(value?: number, unit?: string): string {
  if (!value || !unit) return 'N/A';
  return `${value} ${unit}`;
}

// ============= FORMAT WEIGHT =============
export function formatWeight(weight?: number): string {
  if (!weight) return '-';
  return `${weight} lb${weight !== 1 ? 's' : ''}`;
}

// ============= MUNDANE EQUIPMENT DATA =============
// Core SRD weapons
export const SRD_WEAPONS: Partial<EquipmentItem>[] = [
  // Simple Melee Weapons
  { name: 'Club', category: 'weapon', weaponType: 'simple', damageAmount: '1d4', damageType: 'bludgeoning', properties: ['light'], costValue: 1, costUnit: 'sp', weight: 2 },
  { name: 'Dagger', category: 'weapon', weaponType: 'simple', damageAmount: '1d4', damageType: 'piercing', properties: ['finesse', 'light', 'thrown'], rangeNormal: 20, rangeLong: 60, costValue: 2, costUnit: 'gp', weight: 1 },
  { name: 'Greatclub', category: 'weapon', weaponType: 'simple', damageAmount: '1d8', damageType: 'bludgeoning', properties: ['twoHanded'], costValue: 2, costUnit: 'sp', weight: 10 },
  { name: 'Handaxe', category: 'weapon', weaponType: 'simple', damageAmount: '1d6', damageType: 'slashing', properties: ['light', 'thrown'], rangeNormal: 20, rangeLong: 60, costValue: 5, costUnit: 'gp', weight: 2 },
  { name: 'Javelin', category: 'weapon', weaponType: 'simple', damageAmount: '1d6', damageType: 'piercing', properties: ['thrown'], rangeNormal: 30, rangeLong: 120, costValue: 5, costUnit: 'sp', weight: 2 },
  { name: 'Light Hammer', category: 'weapon', weaponType: 'simple', damageAmount: '1d4', damageType: 'bludgeoning', properties: ['light', 'thrown'], rangeNormal: 20, rangeLong: 60, costValue: 2, costUnit: 'gp', weight: 2 },
  { name: 'Mace', category: 'weapon', weaponType: 'simple', damageAmount: '1d6', damageType: 'bludgeoning', costValue: 5, costUnit: 'gp', weight: 4 },
  { name: 'Quarterstaff', category: 'weapon', weaponType: 'simple', damageAmount: '1d6', damageType: 'bludgeoning', versatileDamage: '1d8', properties: ['versatile'], costValue: 2, costUnit: 'sp', weight: 4 },
  { name: 'Sickle', category: 'weapon', weaponType: 'simple', damageAmount: '1d4', damageType: 'slashing', properties: ['light'], costValue: 1, costUnit: 'gp', weight: 2 },
  { name: 'Spear', category: 'weapon', weaponType: 'simple', damageAmount: '1d6', damageType: 'piercing', versatileDamage: '1d8', properties: ['thrown', 'versatile'], rangeNormal: 20, rangeLong: 60, costValue: 1, costUnit: 'gp', weight: 3 },
  
  // Simple Ranged Weapons
  { name: 'Light Crossbow', category: 'weapon', weaponType: 'simple', damageAmount: '1d8', damageType: 'piercing', properties: ['ammunition', 'loading', 'twoHanded'], rangeNormal: 80, rangeLong: 320, costValue: 25, costUnit: 'gp', weight: 5 },
  { name: 'Dart', category: 'weapon', weaponType: 'simple', damageAmount: '1d4', damageType: 'piercing', properties: ['finesse', 'thrown'], rangeNormal: 20, rangeLong: 60, costValue: 5, costUnit: 'cp', weight: 0.25 },
  { name: 'Shortbow', category: 'weapon', weaponType: 'simple', damageAmount: '1d6', damageType: 'piercing', properties: ['ammunition', 'twoHanded'], rangeNormal: 80, rangeLong: 320, costValue: 25, costUnit: 'gp', weight: 2 },
  { name: 'Sling', category: 'weapon', weaponType: 'simple', damageAmount: '1d4', damageType: 'bludgeoning', properties: ['ammunition'], rangeNormal: 30, rangeLong: 120, costValue: 1, costUnit: 'sp', weight: 0 },
  
  // Martial Melee Weapons
  { name: 'Battleaxe', category: 'weapon', weaponType: 'martial', damageAmount: '1d8', damageType: 'slashing', versatileDamage: '1d10', properties: ['versatile'], costValue: 10, costUnit: 'gp', weight: 4 },
  { name: 'Flail', category: 'weapon', weaponType: 'martial', damageAmount: '1d8', damageType: 'bludgeoning', costValue: 10, costUnit: 'gp', weight: 2 },
  { name: 'Glaive', category: 'weapon', weaponType: 'martial', damageAmount: '1d10', damageType: 'slashing', properties: ['heavy', 'reach', 'twoHanded'], costValue: 20, costUnit: 'gp', weight: 6 },
  { name: 'Greataxe', category: 'weapon', weaponType: 'martial', damageAmount: '1d12', damageType: 'slashing', properties: ['heavy', 'twoHanded'], costValue: 30, costUnit: 'gp', weight: 7 },
  { name: 'Greatsword', category: 'weapon', weaponType: 'martial', damageAmount: '2d6', damageType: 'slashing', properties: ['heavy', 'twoHanded'], costValue: 50, costUnit: 'gp', weight: 6 },
  { name: 'Halberd', category: 'weapon', weaponType: 'martial', damageAmount: '1d10', damageType: 'slashing', properties: ['heavy', 'reach', 'twoHanded'], costValue: 20, costUnit: 'gp', weight: 6 },
  { name: 'Lance', category: 'weapon', weaponType: 'martial', damageAmount: '1d12', damageType: 'piercing', properties: ['reach', 'special'], costValue: 10, costUnit: 'gp', weight: 6 },
  { name: 'Longsword', category: 'weapon', weaponType: 'martial', damageAmount: '1d8', damageType: 'slashing', versatileDamage: '1d10', properties: ['versatile'], costValue: 15, costUnit: 'gp', weight: 3 },
  { name: 'Maul', category: 'weapon', weaponType: 'martial', damageAmount: '2d6', damageType: 'bludgeoning', properties: ['heavy', 'twoHanded'], costValue: 10, costUnit: 'gp', weight: 10 },
  { name: 'Morningstar', category: 'weapon', weaponType: 'martial', damageAmount: '1d8', damageType: 'piercing', costValue: 15, costUnit: 'gp', weight: 4 },
  { name: 'Pike', category: 'weapon', weaponType: 'martial', damageAmount: '1d10', damageType: 'piercing', properties: ['heavy', 'reach', 'twoHanded'], costValue: 5, costUnit: 'gp', weight: 18 },
  { name: 'Rapier', category: 'weapon', weaponType: 'martial', damageAmount: '1d8', damageType: 'piercing', properties: ['finesse'], costValue: 25, costUnit: 'gp', weight: 2 },
  { name: 'Scimitar', category: 'weapon', weaponType: 'martial', damageAmount: '1d6', damageType: 'slashing', properties: ['finesse', 'light'], costValue: 25, costUnit: 'gp', weight: 3 },
  { name: 'Shortsword', category: 'weapon', weaponType: 'martial', damageAmount: '1d6', damageType: 'piercing', properties: ['finesse', 'light'], costValue: 10, costUnit: 'gp', weight: 2 },
  { name: 'Trident', category: 'weapon', weaponType: 'martial', damageAmount: '1d6', damageType: 'piercing', versatileDamage: '1d8', properties: ['thrown', 'versatile'], rangeNormal: 20, rangeLong: 60, costValue: 5, costUnit: 'gp', weight: 4 },
  { name: 'War Pick', category: 'weapon', weaponType: 'martial', damageAmount: '1d8', damageType: 'piercing', costValue: 5, costUnit: 'gp', weight: 2 },
  { name: 'Warhammer', category: 'weapon', weaponType: 'martial', damageAmount: '1d8', damageType: 'bludgeoning', versatileDamage: '1d10', properties: ['versatile'], costValue: 15, costUnit: 'gp', weight: 2 },
  { name: 'Whip', category: 'weapon', weaponType: 'martial', damageAmount: '1d4', damageType: 'slashing', properties: ['finesse', 'reach'], costValue: 2, costUnit: 'gp', weight: 3 },
  
  // Martial Ranged Weapons
  { name: 'Blowgun', category: 'weapon', weaponType: 'martial', damageAmount: '1', damageType: 'piercing', properties: ['ammunition', 'loading'], rangeNormal: 25, rangeLong: 100, costValue: 10, costUnit: 'gp', weight: 1 },
  { name: 'Hand Crossbow', category: 'weapon', weaponType: 'martial', damageAmount: '1d6', damageType: 'piercing', properties: ['ammunition', 'light', 'loading'], rangeNormal: 30, rangeLong: 120, costValue: 75, costUnit: 'gp', weight: 3 },
  { name: 'Heavy Crossbow', category: 'weapon', weaponType: 'martial', damageAmount: '1d10', damageType: 'piercing', properties: ['ammunition', 'heavy', 'loading', 'twoHanded'], rangeNormal: 100, rangeLong: 400, costValue: 50, costUnit: 'gp', weight: 18 },
  { name: 'Longbow', category: 'weapon', weaponType: 'martial', damageAmount: '1d8', damageType: 'piercing', properties: ['ammunition', 'heavy', 'twoHanded'], rangeNormal: 150, rangeLong: 600, costValue: 50, costUnit: 'gp', weight: 2 },
  { name: 'Net', category: 'weapon', weaponType: 'martial', damageAmount: '0', damageType: 'bludgeoning', properties: ['special', 'thrown'], rangeNormal: 5, rangeLong: 15, costValue: 1, costUnit: 'gp', weight: 3 },
];

// Core SRD armor
export const SRD_ARMOR: Partial<EquipmentItem>[] = [
  // Light Armor
  { name: 'Padded Armor', category: 'armor', armorType: 'light', acBase: 11, acDexBonus: true, stealthDisadvantage: true, costValue: 5, costUnit: 'gp', weight: 8 },
  { name: 'Leather Armor', category: 'armor', armorType: 'light', acBase: 11, acDexBonus: true, costValue: 10, costUnit: 'gp', weight: 10 },
  { name: 'Studded Leather Armor', category: 'armor', armorType: 'light', acBase: 12, acDexBonus: true, costValue: 45, costUnit: 'gp', weight: 13 },
  
  // Medium Armor
  { name: 'Hide Armor', category: 'armor', armorType: 'medium', acBase: 12, acDexBonus: true, maxDexBonus: 2, costValue: 10, costUnit: 'gp', weight: 12 },
  { name: 'Chain Shirt', category: 'armor', armorType: 'medium', acBase: 13, acDexBonus: true, maxDexBonus: 2, costValue: 50, costUnit: 'gp', weight: 20 },
  { name: 'Scale Mail', category: 'armor', armorType: 'medium', acBase: 14, acDexBonus: true, maxDexBonus: 2, stealthDisadvantage: true, costValue: 50, costUnit: 'gp', weight: 45 },
  { name: 'Breastplate', category: 'armor', armorType: 'medium', acBase: 14, acDexBonus: true, maxDexBonus: 2, costValue: 400, costUnit: 'gp', weight: 20 },
  { name: 'Half Plate', category: 'armor', armorType: 'medium', acBase: 15, acDexBonus: true, maxDexBonus: 2, stealthDisadvantage: true, costValue: 750, costUnit: 'gp', weight: 40 },
  
  // Heavy Armor
  { name: 'Ring Mail', category: 'armor', armorType: 'heavy', acBase: 14, stealthDisadvantage: true, costValue: 30, costUnit: 'gp', weight: 40 },
  { name: 'Chain Mail', category: 'armor', armorType: 'heavy', acBase: 16, stealthDisadvantage: true, strengthRequirement: 13, costValue: 75, costUnit: 'gp', weight: 55 },
  { name: 'Splint Armor', category: 'armor', armorType: 'heavy', acBase: 17, stealthDisadvantage: true, strengthRequirement: 15, costValue: 200, costUnit: 'gp', weight: 60 },
  { name: 'Plate Armor', category: 'armor', armorType: 'heavy', acBase: 18, stealthDisadvantage: true, strengthRequirement: 15, costValue: 1500, costUnit: 'gp', weight: 65 },
  
  // Shield
  { name: 'Shield', category: 'shield', acBonus: 2, costValue: 10, costUnit: 'gp', weight: 6 },
];

// Magic Armor - separated by bonus level (each is its own item per PHB/DMG)
export const SRD_MAGIC_ARMOR: Partial<EquipmentItem>[] = [
  // +1 Light Armor
  { name: 'Padded Armor +1', category: 'armor', armorType: 'light', acBase: 11, acBonus: 1, acDexBonus: true, stealthDisadvantage: true, rarity: 'uncommon', magical: true, description: 'Magically enhanced padded armor that provides a +1 bonus to AC.' },
  { name: 'Leather Armor +1', category: 'armor', armorType: 'light', acBase: 11, acBonus: 1, acDexBonus: true, rarity: 'uncommon', magical: true, description: 'Magically enhanced leather armor that provides a +1 bonus to AC.' },
  { name: 'Studded Leather Armor +1', category: 'armor', armorType: 'light', acBase: 12, acBonus: 1, acDexBonus: true, rarity: 'uncommon', magical: true, description: 'Magically enhanced studded leather armor that provides a +1 bonus to AC.' },
  
  // +2 Light Armor
  { name: 'Padded Armor +2', category: 'armor', armorType: 'light', acBase: 11, acBonus: 2, acDexBonus: true, stealthDisadvantage: true, rarity: 'rare', magical: true, description: 'Magically enhanced padded armor that provides a +2 bonus to AC.' },
  { name: 'Leather Armor +2', category: 'armor', armorType: 'light', acBase: 11, acBonus: 2, acDexBonus: true, rarity: 'rare', magical: true, description: 'Magically enhanced leather armor that provides a +2 bonus to AC.' },
  { name: 'Studded Leather Armor +2', category: 'armor', armorType: 'light', acBase: 12, acBonus: 2, acDexBonus: true, rarity: 'rare', magical: true, description: 'Magically enhanced studded leather armor that provides a +2 bonus to AC.' },
  
  // +3 Light Armor
  { name: 'Padded Armor +3', category: 'armor', armorType: 'light', acBase: 11, acBonus: 3, acDexBonus: true, stealthDisadvantage: true, rarity: 'very rare', magical: true, description: 'Magically enhanced padded armor that provides a +3 bonus to AC.' },
  { name: 'Leather Armor +3', category: 'armor', armorType: 'light', acBase: 11, acBonus: 3, acDexBonus: true, rarity: 'very rare', magical: true, description: 'Magically enhanced leather armor that provides a +3 bonus to AC.' },
  { name: 'Studded Leather Armor +3', category: 'armor', armorType: 'light', acBase: 12, acBonus: 3, acDexBonus: true, rarity: 'very rare', magical: true, description: 'Magically enhanced studded leather armor that provides a +3 bonus to AC.' },
  
  // +1 Medium Armor
  { name: 'Hide Armor +1', category: 'armor', armorType: 'medium', acBase: 12, acBonus: 1, acDexBonus: true, maxDexBonus: 2, rarity: 'uncommon', magical: true, description: 'Magically enhanced hide armor that provides a +1 bonus to AC.' },
  { name: 'Chain Shirt +1', category: 'armor', armorType: 'medium', acBase: 13, acBonus: 1, acDexBonus: true, maxDexBonus: 2, rarity: 'uncommon', magical: true, description: 'Magically enhanced chain shirt that provides a +1 bonus to AC.' },
  { name: 'Scale Mail +1', category: 'armor', armorType: 'medium', acBase: 14, acBonus: 1, acDexBonus: true, maxDexBonus: 2, stealthDisadvantage: true, rarity: 'uncommon', magical: true, description: 'Magically enhanced scale mail that provides a +1 bonus to AC.' },
  { name: 'Breastplate +1', category: 'armor', armorType: 'medium', acBase: 14, acBonus: 1, acDexBonus: true, maxDexBonus: 2, rarity: 'uncommon', magical: true, description: 'Magically enhanced breastplate that provides a +1 bonus to AC.' },
  { name: 'Half Plate +1', category: 'armor', armorType: 'medium', acBase: 15, acBonus: 1, acDexBonus: true, maxDexBonus: 2, stealthDisadvantage: true, rarity: 'uncommon', magical: true, description: 'Magically enhanced half plate that provides a +1 bonus to AC.' },
  
  // +2 Medium Armor
  { name: 'Hide Armor +2', category: 'armor', armorType: 'medium', acBase: 12, acBonus: 2, acDexBonus: true, maxDexBonus: 2, rarity: 'rare', magical: true, description: 'Magically enhanced hide armor that provides a +2 bonus to AC.' },
  { name: 'Chain Shirt +2', category: 'armor', armorType: 'medium', acBase: 13, acBonus: 2, acDexBonus: true, maxDexBonus: 2, rarity: 'rare', magical: true, description: 'Magically enhanced chain shirt that provides a +2 bonus to AC.' },
  { name: 'Scale Mail +2', category: 'armor', armorType: 'medium', acBase: 14, acBonus: 2, acDexBonus: true, maxDexBonus: 2, stealthDisadvantage: true, rarity: 'rare', magical: true, description: 'Magically enhanced scale mail that provides a +2 bonus to AC.' },
  { name: 'Breastplate +2', category: 'armor', armorType: 'medium', acBase: 14, acBonus: 2, acDexBonus: true, maxDexBonus: 2, rarity: 'rare', magical: true, description: 'Magically enhanced breastplate that provides a +2 bonus to AC.' },
  { name: 'Half Plate +2', category: 'armor', armorType: 'medium', acBase: 15, acBonus: 2, acDexBonus: true, maxDexBonus: 2, stealthDisadvantage: true, rarity: 'rare', magical: true, description: 'Magically enhanced half plate that provides a +2 bonus to AC.' },
  
  // +3 Medium Armor
  { name: 'Hide Armor +3', category: 'armor', armorType: 'medium', acBase: 12, acBonus: 3, acDexBonus: true, maxDexBonus: 2, rarity: 'very rare', magical: true, description: 'Magically enhanced hide armor that provides a +3 bonus to AC.' },
  { name: 'Chain Shirt +3', category: 'armor', armorType: 'medium', acBase: 13, acBonus: 3, acDexBonus: true, maxDexBonus: 2, rarity: 'very rare', magical: true, description: 'Magically enhanced chain shirt that provides a +3 bonus to AC.' },
  { name: 'Scale Mail +3', category: 'armor', armorType: 'medium', acBase: 14, acBonus: 3, acDexBonus: true, maxDexBonus: 2, stealthDisadvantage: true, rarity: 'very rare', magical: true, description: 'Magically enhanced scale mail that provides a +3 bonus to AC.' },
  { name: 'Breastplate +3', category: 'armor', armorType: 'medium', acBase: 14, acBonus: 3, acDexBonus: true, maxDexBonus: 2, rarity: 'very rare', magical: true, description: 'Magically enhanced breastplate that provides a +3 bonus to AC.' },
  { name: 'Half Plate +3', category: 'armor', armorType: 'medium', acBase: 15, acBonus: 3, acDexBonus: true, maxDexBonus: 2, stealthDisadvantage: true, rarity: 'very rare', magical: true, description: 'Magically enhanced half plate that provides a +3 bonus to AC.' },
  
  // +1 Heavy Armor
  { name: 'Ring Mail +1', category: 'armor', armorType: 'heavy', acBase: 14, acBonus: 1, stealthDisadvantage: true, rarity: 'uncommon', magical: true, description: 'Magically enhanced ring mail that provides a +1 bonus to AC.' },
  { name: 'Chain Mail +1', category: 'armor', armorType: 'heavy', acBase: 16, acBonus: 1, stealthDisadvantage: true, strengthRequirement: 13, rarity: 'uncommon', magical: true, description: 'Magically enhanced chain mail that provides a +1 bonus to AC.' },
  { name: 'Splint Armor +1', category: 'armor', armorType: 'heavy', acBase: 17, acBonus: 1, stealthDisadvantage: true, strengthRequirement: 15, rarity: 'uncommon', magical: true, description: 'Magically enhanced splint armor that provides a +1 bonus to AC.' },
  { name: 'Plate Armor +1', category: 'armor', armorType: 'heavy', acBase: 18, acBonus: 1, stealthDisadvantage: true, strengthRequirement: 15, rarity: 'uncommon', magical: true, description: 'Magically enhanced plate armor that provides a +1 bonus to AC.' },
  
  // +2 Heavy Armor
  { name: 'Ring Mail +2', category: 'armor', armorType: 'heavy', acBase: 14, acBonus: 2, stealthDisadvantage: true, rarity: 'rare', magical: true, description: 'Magically enhanced ring mail that provides a +2 bonus to AC.' },
  { name: 'Chain Mail +2', category: 'armor', armorType: 'heavy', acBase: 16, acBonus: 2, stealthDisadvantage: true, strengthRequirement: 13, rarity: 'rare', magical: true, description: 'Magically enhanced chain mail that provides a +2 bonus to AC.' },
  { name: 'Splint Armor +2', category: 'armor', armorType: 'heavy', acBase: 17, acBonus: 2, stealthDisadvantage: true, strengthRequirement: 15, rarity: 'rare', magical: true, description: 'Magically enhanced splint armor that provides a +2 bonus to AC.' },
  { name: 'Plate Armor +2', category: 'armor', armorType: 'heavy', acBase: 18, acBonus: 2, stealthDisadvantage: true, strengthRequirement: 15, rarity: 'rare', magical: true, description: 'Magically enhanced plate armor that provides a +2 bonus to AC.' },
  
  // +3 Heavy Armor
  { name: 'Ring Mail +3', category: 'armor', armorType: 'heavy', acBase: 14, acBonus: 3, stealthDisadvantage: true, rarity: 'very rare', magical: true, description: 'Magically enhanced ring mail that provides a +3 bonus to AC.' },
  { name: 'Chain Mail +3', category: 'armor', armorType: 'heavy', acBase: 16, acBonus: 3, stealthDisadvantage: true, strengthRequirement: 13, rarity: 'very rare', magical: true, description: 'Magically enhanced chain mail that provides a +3 bonus to AC.' },
  { name: 'Splint Armor +3', category: 'armor', armorType: 'heavy', acBase: 17, acBonus: 3, stealthDisadvantage: true, strengthRequirement: 15, rarity: 'very rare', magical: true, description: 'Magically enhanced splint armor that provides a +3 bonus to AC.' },
  { name: 'Plate Armor +3', category: 'armor', armorType: 'heavy', acBase: 18, acBonus: 3, stealthDisadvantage: true, strengthRequirement: 15, rarity: 'very rare', magical: true, description: 'Magically enhanced plate armor that provides a +3 bonus to AC.' },
  
  // Magic Shields
  { name: 'Shield +1', category: 'shield', acBonus: 3, rarity: 'uncommon', magical: true, description: 'A magical shield that provides a +1 bonus to AC in addition to the shield\'s normal bonus to AC.' },
  { name: 'Shield +2', category: 'shield', acBonus: 4, rarity: 'rare', magical: true, description: 'A magical shield that provides a +2 bonus to AC in addition to the shield\'s normal bonus to AC.' },
  { name: 'Shield +3', category: 'shield', acBonus: 5, rarity: 'very rare', magical: true, description: 'A magical shield that provides a +3 bonus to AC in addition to the shield\'s normal bonus to AC.' },
];

// Robes for casters - wearable "armor" with no armor proficiency required
export const SRD_ROBES: Partial<EquipmentItem>[] = [
  // Basic Robes (no AC bonus, just clothing)
  { name: 'Traveler\'s Robes', category: 'armor', subtype: 'robe', armorType: 'none', acBase: 10, acDexBonus: true, rarity: 'mundane', magical: false, weight: 4, costValue: 1, costUnit: 'gp', description: 'Simple robes suitable for travel. Provides no armor bonus.' },
  { name: 'Scholar\'s Robes', category: 'armor', subtype: 'robe', armorType: 'none', acBase: 10, acDexBonus: true, rarity: 'mundane', magical: false, weight: 4, costValue: 2, costUnit: 'gp', description: 'Elegant robes befitting a scholar or wizard. Provides no armor bonus.' },
  { name: 'Priest\'s Vestments', category: 'armor', subtype: 'robe', armorType: 'none', acBase: 10, acDexBonus: true, rarity: 'mundane', magical: false, weight: 4, costValue: 5, costUnit: 'gp', description: 'Holy vestments worn by clergy. Provides no armor bonus.' },
  
  // Magic Robes
  { name: 'Robe of Protection', category: 'armor', subtype: 'robe', armorType: 'none', acBase: 10, acBonus: 1, acDexBonus: true, rarity: 'uncommon', magical: true, requiresAttunement: true, weight: 4, description: 'While wearing this robe, you gain a +1 bonus to AC and saving throws.' },
  { name: 'Robe of the Archmagi', category: 'armor', subtype: 'robe', armorType: 'none', acBase: 15, acDexBonus: true, rarity: 'legendary', magical: true, requiresAttunement: true, attunementRestriction: 'by a sorcerer, warlock, or wizard', weight: 4, description: 'This elegant garment is made from exquisite cloth and adorned with silvery runes. You gain these benefits while wearing the robe: Your base AC is 15 + your Dexterity modifier if you aren\'t wearing armor, you have advantage on saving throws against spells and other magical effects, and your spell save DC and spell attack bonus each increase by 2.' },
  { name: 'Robe of Eyes', category: 'armor', subtype: 'robe', armorType: 'none', acBase: 10, acDexBonus: true, rarity: 'rare', magical: true, requiresAttunement: true, weight: 4, description: 'This robe is adorned with eyelike patterns. While you wear the robe, you gain darkvision 120 feet, can see invisible creatures and objects within 120 feet, and have advantage on Wisdom (Perception) checks that rely on sight.' },
  { name: 'Robe of Stars', category: 'armor', subtype: 'robe', armorType: 'none', acBase: 10, acBonus: 1, acDexBonus: true, rarity: 'very rare', magical: true, requiresAttunement: true, weight: 4, description: 'This black or dark blue robe is embroidered with small white or silver stars. You gain a +1 bonus to saving throws while you wear it. The robe has 6 charges for casting Magic Missile.' },
  { name: 'Robe of Scintillating Colors', category: 'armor', subtype: 'robe', armorType: 'none', acBase: 10, acDexBonus: true, rarity: 'very rare', magical: true, requiresAttunement: true, weight: 4, description: 'This robe has 3 charges. While wearing it, you can use an action to activate one of the following effects: cast Blur, gain advantage on Dexterity saving throws, or blind creatures within 30 feet.' },
  { name: 'Robe of Useful Items', category: 'armor', subtype: 'robe', armorType: 'none', acBase: 10, acDexBonus: true, rarity: 'uncommon', magical: true, weight: 4, description: 'This robe has patches of various shapes and colors covering it. You can use an action to detach a patch, causing it to become the object or creature it represents.' },
  { name: 'Robe of Blending', category: 'armor', subtype: 'robe', armorType: 'none', acBase: 10, acDexBonus: true, rarity: 'uncommon', magical: true, requiresAttunement: true, weight: 4, description: 'While wearing this robe, you can pull its hood over your head to cause yourself to become invisible until you pull the hood back or take a hostile action.' },
  { name: 'Mantle of Spell Resistance', category: 'armor', subtype: 'robe', armorType: 'none', acBase: 10, acDexBonus: true, rarity: 'rare', magical: true, requiresAttunement: true, weight: 4, description: 'You have advantage on saving throws against spells while you wear this cloak.' },
  
  // Simple protective robes for lower-level casters
  { name: 'Apprentice\'s Warded Robes', category: 'armor', subtype: 'robe', armorType: 'none', acBase: 11, acDexBonus: true, rarity: 'common', magical: true, weight: 4, description: 'These robes have minor protective enchantments woven into the fabric, providing AC 11 + Dexterity modifier.' },
  { name: 'Robes of the Magi', category: 'armor', subtype: 'robe', armorType: 'none', acBase: 12, acDexBonus: true, rarity: 'uncommon', magical: true, requiresAttunement: true, attunementRestriction: 'by a spellcaster', weight: 4, description: 'These enchanted robes provide AC 12 + Dexterity modifier to spellcasters who attune to them.' },
  { name: 'Battlemage Robes', category: 'armor', subtype: 'robe', armorType: 'none', acBase: 13, acDexBonus: true, rarity: 'rare', magical: true, requiresAttunement: true, attunementRestriction: 'by a spellcaster', weight: 4, description: 'Reinforced magical robes designed for casters who enter combat. Provides AC 13 + Dexterity modifier.' },
  { name: 'Archmage\'s Vestments', category: 'armor', subtype: 'robe', armorType: 'none', acBase: 14, acDexBonus: true, rarity: 'very rare', magical: true, requiresAttunement: true, attunementRestriction: 'by a spellcaster', weight: 4, description: 'Exquisite robes worn by powerful archmages. Provides AC 14 + Dexterity modifier.' },
];

// Core SRD adventuring gear
export const SRD_ADVENTURING_GEAR: Partial<EquipmentItem>[] = [
  { name: 'Abacus', category: 'adventuringGear', costValue: 2, costUnit: 'gp', weight: 2 },
  { name: 'Acid (vial)', category: 'adventuringGear', costValue: 25, costUnit: 'gp', weight: 1, consumable: true },
  { name: 'Alchemist\'s Fire (flask)', category: 'adventuringGear', costValue: 50, costUnit: 'gp', weight: 1, consumable: true },
  { name: 'Arrows (20)', category: 'ammunition', costValue: 1, costUnit: 'gp', weight: 1 },
  { name: 'Blowgun Needles (50)', category: 'ammunition', costValue: 1, costUnit: 'gp', weight: 1 },
  { name: 'Crossbow Bolts (20)', category: 'ammunition', costValue: 1, costUnit: 'gp', weight: 1.5 },
  { name: 'Sling Bullets (20)', category: 'ammunition', costValue: 4, costUnit: 'cp', weight: 1.5 },
  { name: 'Antitoxin (vial)', category: 'adventuringGear', costValue: 50, costUnit: 'gp', weight: 0, consumable: true },
  { name: 'Backpack', category: 'adventuringGear', costValue: 2, costUnit: 'gp', weight: 5 },
  { name: 'Ball Bearings (bag of 1000)', category: 'adventuringGear', costValue: 1, costUnit: 'gp', weight: 2 },
  { name: 'Barrel', category: 'adventuringGear', costValue: 2, costUnit: 'gp', weight: 70 },
  { name: 'Basket', category: 'adventuringGear', costValue: 4, costUnit: 'sp', weight: 2 },
  { name: 'Bedroll', category: 'adventuringGear', costValue: 1, costUnit: 'gp', weight: 7 },
  { name: 'Bell', category: 'adventuringGear', costValue: 1, costUnit: 'gp', weight: 0 },
  { name: 'Blanket', category: 'adventuringGear', costValue: 5, costUnit: 'sp', weight: 3 },
  { name: 'Block and Tackle', category: 'adventuringGear', costValue: 1, costUnit: 'gp', weight: 5 },
  { name: 'Book', category: 'adventuringGear', costValue: 25, costUnit: 'gp', weight: 5 },
  { name: 'Bottle, glass', category: 'adventuringGear', costValue: 2, costUnit: 'gp', weight: 2 },
  { name: 'Bucket', category: 'adventuringGear', costValue: 5, costUnit: 'cp', weight: 2 },
  { name: 'Caltrops (bag of 20)', category: 'adventuringGear', costValue: 1, costUnit: 'gp', weight: 2 },
  { name: 'Candle', category: 'adventuringGear', costValue: 1, costUnit: 'cp', weight: 0 },
  { name: 'Case, crossbow bolt', category: 'adventuringGear', costValue: 1, costUnit: 'gp', weight: 1 },
  { name: 'Case, map or scroll', category: 'adventuringGear', costValue: 1, costUnit: 'gp', weight: 1 },
  { name: 'Chain (10 feet)', category: 'adventuringGear', costValue: 5, costUnit: 'gp', weight: 10 },
  { name: 'Chalk (1 piece)', category: 'adventuringGear', costValue: 1, costUnit: 'cp', weight: 0 },
  { name: 'Chest', category: 'adventuringGear', costValue: 5, costUnit: 'gp', weight: 25 },
  { name: 'Climber\'s Kit', category: 'adventuringGear', costValue: 25, costUnit: 'gp', weight: 12 },
  { name: 'Clothes, common', category: 'adventuringGear', costValue: 5, costUnit: 'sp', weight: 3 },
  { name: 'Clothes, costume', category: 'adventuringGear', costValue: 5, costUnit: 'gp', weight: 4 },
  { name: 'Clothes, fine', category: 'adventuringGear', costValue: 15, costUnit: 'gp', weight: 6 },
  { name: 'Clothes, traveler\'s', category: 'adventuringGear', costValue: 2, costUnit: 'gp', weight: 4 },
  { name: 'Component Pouch', category: 'adventuringGear', costValue: 25, costUnit: 'gp', weight: 2 },
  { name: 'Crowbar', category: 'adventuringGear', costValue: 2, costUnit: 'gp', weight: 5 },
  { name: 'Fishing Tackle', category: 'adventuringGear', costValue: 1, costUnit: 'gp', weight: 4 },
  { name: 'Flask or Tankard', category: 'adventuringGear', costValue: 2, costUnit: 'cp', weight: 1 },
  { name: 'Grappling Hook', category: 'adventuringGear', costValue: 2, costUnit: 'gp', weight: 4 },
  { name: 'Hammer', category: 'adventuringGear', costValue: 1, costUnit: 'gp', weight: 3 },
  { name: 'Hammer, sledge', category: 'adventuringGear', costValue: 2, costUnit: 'gp', weight: 10 },
  { name: 'Healer\'s Kit', category: 'adventuringGear', costValue: 5, costUnit: 'gp', weight: 3, consumable: true },
  { name: 'Holy Symbol', category: 'adventuringGear', costValue: 5, costUnit: 'gp', weight: 1 },
  { name: 'Holy Water (flask)', category: 'adventuringGear', costValue: 25, costUnit: 'gp', weight: 1, consumable: true },
  { name: 'Hourglass', category: 'adventuringGear', costValue: 25, costUnit: 'gp', weight: 1 },
  { name: 'Hunting Trap', category: 'adventuringGear', costValue: 5, costUnit: 'gp', weight: 25 },
  { name: 'Ink (1 ounce bottle)', category: 'adventuringGear', costValue: 10, costUnit: 'gp', weight: 0 },
  { name: 'Ink Pen', category: 'adventuringGear', costValue: 2, costUnit: 'cp', weight: 0 },
  { name: 'Jug or Pitcher', category: 'adventuringGear', costValue: 2, costUnit: 'cp', weight: 4 },
  { name: 'Ladder (10-foot)', category: 'adventuringGear', costValue: 1, costUnit: 'sp', weight: 25 },
  { name: 'Lamp', category: 'adventuringGear', costValue: 5, costUnit: 'sp', weight: 1 },
  { name: 'Lantern, bullseye', category: 'adventuringGear', costValue: 10, costUnit: 'gp', weight: 2 },
  { name: 'Lantern, hooded', category: 'adventuringGear', costValue: 5, costUnit: 'gp', weight: 2 },
  { name: 'Lock', category: 'adventuringGear', costValue: 10, costUnit: 'gp', weight: 1 },
  { name: 'Magnifying Glass', category: 'adventuringGear', costValue: 100, costUnit: 'gp', weight: 0 },
  { name: 'Manacles', category: 'adventuringGear', costValue: 2, costUnit: 'gp', weight: 6 },
  { name: 'Mess Kit', category: 'adventuringGear', costValue: 2, costUnit: 'sp', weight: 1 },
  { name: 'Mirror, steel', category: 'adventuringGear', costValue: 5, costUnit: 'gp', weight: 0.5 },
  { name: 'Oil (flask)', category: 'adventuringGear', costValue: 1, costUnit: 'sp', weight: 1, consumable: true },
  { name: 'Paper (one sheet)', category: 'adventuringGear', costValue: 2, costUnit: 'sp', weight: 0 },
  { name: 'Parchment (one sheet)', category: 'adventuringGear', costValue: 1, costUnit: 'sp', weight: 0 },
  { name: 'Perfume (vial)', category: 'adventuringGear', costValue: 5, costUnit: 'gp', weight: 0 },
  { name: 'Pick, miner\'s', category: 'adventuringGear', costValue: 2, costUnit: 'gp', weight: 10 },
  { name: 'Piton', category: 'adventuringGear', costValue: 5, costUnit: 'cp', weight: 0.25 },
  { name: 'Poison, basic (vial)', category: 'adventuringGear', costValue: 100, costUnit: 'gp', weight: 0, consumable: true },
  { name: 'Pole (10-foot)', category: 'adventuringGear', costValue: 5, costUnit: 'cp', weight: 7 },
  { name: 'Pot, iron', category: 'adventuringGear', costValue: 2, costUnit: 'gp', weight: 10 },
  { name: 'Pouch', category: 'adventuringGear', costValue: 5, costUnit: 'sp', weight: 1 },
  { name: 'Quiver', category: 'adventuringGear', costValue: 1, costUnit: 'gp', weight: 1 },
  { name: 'Ram, portable', category: 'adventuringGear', costValue: 4, costUnit: 'gp', weight: 35 },
  { name: 'Rations (1 day)', category: 'adventuringGear', costValue: 5, costUnit: 'sp', weight: 2, consumable: true },
  { name: 'Robes', category: 'adventuringGear', costValue: 1, costUnit: 'gp', weight: 4 },
  { name: 'Rope, hempen (50 feet)', category: 'adventuringGear', costValue: 1, costUnit: 'gp', weight: 10 },
  { name: 'Rope, silk (50 feet)', category: 'adventuringGear', costValue: 10, costUnit: 'gp', weight: 5 },
  { name: 'Sack', category: 'adventuringGear', costValue: 1, costUnit: 'cp', weight: 0.5 },
  { name: 'Scale, merchant\'s', category: 'adventuringGear', costValue: 5, costUnit: 'gp', weight: 3 },
  { name: 'Sealing Wax', category: 'adventuringGear', costValue: 5, costUnit: 'sp', weight: 0 },
  { name: 'Shovel', category: 'adventuringGear', costValue: 2, costUnit: 'gp', weight: 5 },
  { name: 'Signal Whistle', category: 'adventuringGear', costValue: 5, costUnit: 'cp', weight: 0 },
  { name: 'Signet Ring', category: 'adventuringGear', costValue: 5, costUnit: 'gp', weight: 0 },
  { name: 'Soap', category: 'adventuringGear', costValue: 2, costUnit: 'cp', weight: 0 },
  { name: 'Spellbook', category: 'adventuringGear', costValue: 50, costUnit: 'gp', weight: 3 },
  { name: 'Spikes, iron (10)', category: 'adventuringGear', costValue: 1, costUnit: 'gp', weight: 5 },
  { name: 'Spyglass', category: 'adventuringGear', costValue: 1000, costUnit: 'gp', weight: 1 },
  { name: 'Tent, two-person', category: 'adventuringGear', costValue: 2, costUnit: 'gp', weight: 20 },
  { name: 'Tinderbox', category: 'adventuringGear', costValue: 5, costUnit: 'sp', weight: 1 },
  { name: 'Torch', category: 'adventuringGear', costValue: 1, costUnit: 'cp', weight: 1, consumable: true },
  { name: 'Vial', category: 'adventuringGear', costValue: 1, costUnit: 'gp', weight: 0 },
  { name: 'Waterskin', category: 'adventuringGear', costValue: 2, costUnit: 'sp', weight: 5 },
  { name: 'Whetstone', category: 'adventuringGear', costValue: 1, costUnit: 'cp', weight: 1 },
];

// Tools
export const SRD_TOOLS: Partial<EquipmentItem>[] = [
  { name: 'Alchemist\'s Supplies', category: 'tool', costValue: 50, costUnit: 'gp', weight: 8 },
  { name: 'Brewer\'s Supplies', category: 'tool', costValue: 20, costUnit: 'gp', weight: 9 },
  { name: 'Calligrapher\'s Supplies', category: 'tool', costValue: 10, costUnit: 'gp', weight: 5 },
  { name: 'Carpenter\'s Tools', category: 'tool', costValue: 8, costUnit: 'gp', weight: 6 },
  { name: 'Cartographer\'s Tools', category: 'tool', costValue: 15, costUnit: 'gp', weight: 6 },
  { name: 'Cobbler\'s Tools', category: 'tool', costValue: 5, costUnit: 'gp', weight: 5 },
  { name: 'Cook\'s Utensils', category: 'tool', costValue: 1, costUnit: 'gp', weight: 8 },
  { name: 'Disguise Kit', category: 'tool', costValue: 25, costUnit: 'gp', weight: 3 },
  { name: 'Forgery Kit', category: 'tool', costValue: 15, costUnit: 'gp', weight: 5 },
  { name: 'Gaming Set, Dice', category: 'tool', costValue: 1, costUnit: 'sp', weight: 0 },
  { name: 'Gaming Set, Playing Cards', category: 'tool', costValue: 5, costUnit: 'sp', weight: 0 },
  { name: 'Glassblower\'s Tools', category: 'tool', costValue: 30, costUnit: 'gp', weight: 5 },
  { name: 'Herbalism Kit', category: 'tool', costValue: 5, costUnit: 'gp', weight: 3 },
  { name: 'Jeweler\'s Tools', category: 'tool', costValue: 25, costUnit: 'gp', weight: 2 },
  { name: 'Leatherworker\'s Tools', category: 'tool', costValue: 5, costUnit: 'gp', weight: 5 },
  { name: 'Mason\'s Tools', category: 'tool', costValue: 10, costUnit: 'gp', weight: 8 },
  { name: 'Musical Instrument, Bagpipes', category: 'tool', costValue: 30, costUnit: 'gp', weight: 6 },
  { name: 'Musical Instrument, Drum', category: 'tool', costValue: 6, costUnit: 'gp', weight: 3 },
  { name: 'Musical Instrument, Flute', category: 'tool', costValue: 2, costUnit: 'gp', weight: 1 },
  { name: 'Musical Instrument, Lute', category: 'tool', costValue: 35, costUnit: 'gp', weight: 2 },
  { name: 'Musical Instrument, Lyre', category: 'tool', costValue: 30, costUnit: 'gp', weight: 2 },
  { name: 'Musical Instrument, Horn', category: 'tool', costValue: 3, costUnit: 'gp', weight: 2 },
  { name: 'Musical Instrument, Pan Flute', category: 'tool', costValue: 12, costUnit: 'gp', weight: 2 },
  { name: 'Musical Instrument, Shawm', category: 'tool', costValue: 2, costUnit: 'gp', weight: 1 },
  { name: 'Musical Instrument, Viol', category: 'tool', costValue: 30, costUnit: 'gp', weight: 1 },
  { name: 'Navigator\'s Tools', category: 'tool', costValue: 25, costUnit: 'gp', weight: 2 },
  { name: 'Painter\'s Supplies', category: 'tool', costValue: 10, costUnit: 'gp', weight: 5 },
  { name: 'Poisoner\'s Kit', category: 'tool', costValue: 50, costUnit: 'gp', weight: 2 },
  { name: 'Potter\'s Tools', category: 'tool', costValue: 10, costUnit: 'gp', weight: 3 },
  { name: 'Smith\'s Tools', category: 'tool', costValue: 20, costUnit: 'gp', weight: 8 },
  { name: 'Thieves\' Tools', category: 'tool', costValue: 25, costUnit: 'gp', weight: 1 },
  { name: 'Tinker\'s Tools', category: 'tool', costValue: 50, costUnit: 'gp', weight: 10 },
  { name: 'Weaver\'s Tools', category: 'tool', costValue: 1, costUnit: 'gp', weight: 5 },
  { name: 'Woodcarver\'s Tools', category: 'tool', costValue: 1, costUnit: 'gp', weight: 5 },
];

// Spellcasting Focuses
export const SRD_FOCUSES: Partial<EquipmentItem>[] = [
  { name: 'Arcane Focus, Crystal', category: 'adventuringGear', subtype: 'arcane focus', costValue: 10, costUnit: 'gp', weight: 1 },
  { name: 'Arcane Focus, Orb', category: 'adventuringGear', subtype: 'arcane focus', costValue: 20, costUnit: 'gp', weight: 3 },
  { name: 'Arcane Focus, Rod', category: 'adventuringGear', subtype: 'arcane focus', costValue: 10, costUnit: 'gp', weight: 2 },
  { name: 'Arcane Focus, Staff', category: 'adventuringGear', subtype: 'arcane focus', costValue: 5, costUnit: 'gp', weight: 4 },
  { name: 'Arcane Focus, Wand', category: 'adventuringGear', subtype: 'arcane focus', costValue: 10, costUnit: 'gp', weight: 1 },
  { name: 'Druidic Focus, Sprig of Mistletoe', category: 'adventuringGear', subtype: 'druidic focus', costValue: 1, costUnit: 'gp', weight: 0 },
  { name: 'Druidic Focus, Totem', category: 'adventuringGear', subtype: 'druidic focus', costValue: 1, costUnit: 'gp', weight: 0 },
  { name: 'Druidic Focus, Wooden Staff', category: 'adventuringGear', subtype: 'druidic focus', costValue: 5, costUnit: 'gp', weight: 4 },
  { name: 'Druidic Focus, Yew Wand', category: 'adventuringGear', subtype: 'druidic focus', costValue: 10, costUnit: 'gp', weight: 1 },
  { name: 'Holy Symbol, Amulet', category: 'adventuringGear', subtype: 'holy symbol', costValue: 5, costUnit: 'gp', weight: 1 },
  { name: 'Holy Symbol, Emblem', category: 'adventuringGear', subtype: 'holy symbol', costValue: 5, costUnit: 'gp', weight: 0 },
  { name: 'Holy Symbol, Reliquary', category: 'adventuringGear', subtype: 'holy symbol', costValue: 5, costUnit: 'gp', weight: 2 },
];

// Potions
export const SRD_POTIONS: Partial<EquipmentItem>[] = [
  { name: 'Potion of Healing', category: 'potion', rarity: 'common', description: 'You regain 2d4+2 hit points when you drink this potion.', costValue: 50, costUnit: 'gp', weight: 0.5, consumable: true },
  { name: 'Potion of Greater Healing', category: 'potion', rarity: 'uncommon', description: 'You regain 4d4+4 hit points when you drink this potion.', costValue: 150, costUnit: 'gp', weight: 0.5, consumable: true },
  { name: 'Potion of Superior Healing', category: 'potion', rarity: 'rare', description: 'You regain 8d4+8 hit points when you drink this potion.', costValue: 450, costUnit: 'gp', weight: 0.5, consumable: true },
  { name: 'Potion of Supreme Healing', category: 'potion', rarity: 'very rare', description: 'You regain 10d4+20 hit points when you drink this potion.', costValue: 1350, costUnit: 'gp', weight: 0.5, consumable: true },
];

// Helper to create full item from partial
export function createEquipmentItem(partial: Partial<EquipmentItem>): EquipmentItem {
  const slug = partial.name?.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+$/, '') || 'unknown';
  const category = partial.category || 'adventuringGear';
  
  const item: EquipmentItem = {
    id: `srd-${slug}`,
    slug,
    name: partial.name || 'Unknown Item',
    category,
    subtype: partial.subtype,
    rarity: partial.rarity || 'mundane',
    magical: partial.magical ?? (partial.rarity && partial.rarity !== 'mundane' ? true : false),
    costValue: partial.costValue,
    costUnit: partial.costUnit,
    weight: partial.weight,
    description: partial.description || generateDefaultDescription(partial),
    validSlots: partial.validSlots || determineValidSlots(partial),
    requiresAttunement: partial.requiresAttunement || false,
    attunementRestriction: partial.attunementRestriction,
    armorType: partial.armorType,
    acBase: partial.acBase,
    acBonus: partial.acBonus,
    acDexBonus: partial.acDexBonus,
    maxDexBonus: partial.maxDexBonus,
    strengthRequirement: partial.strengthRequirement,
    stealthDisadvantage: partial.stealthDisadvantage,
    weaponType: partial.weaponType,
    damageAmount: partial.damageAmount,
    damageType: partial.damageType,
    versatileDamage: partial.versatileDamage,
    rangeNormal: partial.rangeNormal,
    rangeLong: partial.rangeLong,
    properties: partial.properties,
    attackBonus: partial.attackBonus,
    damageBonus: partial.damageBonus,
    savingThrowBonus: partial.savingThrowBonus,
    charges: partial.charges,
    chargesRegen: partial.chargesRegen,
    consumable: partial.consumable,
    source: 'srd',
  };
  
  return item;
}

function generateDefaultDescription(item: Partial<EquipmentItem>): string {
  const parts: string[] = [];
  
  if (item.category === 'weapon') {
    parts.push(`A ${item.weaponType || 'simple'} ${item.name?.toLowerCase() || 'weapon'}.`);
    if (item.damageAmount && item.damageType) {
      parts.push(`Deals ${item.damageAmount} ${item.damageType} damage.`);
    }
    if (item.properties?.length) {
      parts.push(`Properties: ${item.properties.join(', ')}.`);
    }
  } else if (item.category === 'armor' || item.category === 'shield') {
    if (item.acBase) {
      parts.push(`${item.armorType ? ARMOR_TYPES[item.armorType].name : 'Armor'} providing AC ${item.acBase}${item.acDexBonus ? ' + DEX' : ''}.`);
    } else if (item.acBonus) {
      parts.push(`Provides +${item.acBonus} to AC.`);
    }
  } else {
    parts.push(`${item.name || 'An item'}.`);
  }
  
  return parts.join(' ');
}

// Get all SRD equipment items
export function getAllSRDItems(): EquipmentItem[] {
  const allPartials = [
    ...SRD_WEAPONS,
    ...SRD_ARMOR,
    ...SRD_MAGIC_ARMOR,
    ...SRD_ROBES,
    ...SRD_ADVENTURING_GEAR,
    ...SRD_TOOLS,
    ...SRD_FOCUSES,
    ...SRD_POTIONS,
  ];
  
  return allPartials.map(createEquipmentItem);
}

// Get rarity style for UI display
export function getRarityStyle(rarity: string): typeof RARITY_LEVELS[ItemRarity] {
  const rarityLower = rarity.toLowerCase() as ItemRarity;
  return RARITY_LEVELS[rarityLower] || RARITY_LEVELS.common;
}
