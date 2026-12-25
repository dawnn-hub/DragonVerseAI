// D&D 5e Spellcasting Rules Configuration
// Used by both client and server to enforce spell preparation limits

// Import SPELL_REGISTRY for comprehensive spell lookup fallback
import { SPELL_REGISTRY, type SpellRegistryEntry } from './data/spellRegistry';

export type SpellcasterType = 'prepared' | 'known' | 'none';

export interface SpellcastingConfig {
  type: SpellcasterType;
  spellcastingAbility: 'INT' | 'WIS' | 'CHA';
  casterType: 'full' | 'half' | 'pact' | 'none';
}

export const CLASS_SPELLCASTING: Record<string, SpellcastingConfig> = {
  wizard: { type: 'prepared', spellcastingAbility: 'INT', casterType: 'full' },
  cleric: { type: 'prepared', spellcastingAbility: 'WIS', casterType: 'full' },
  druid: { type: 'prepared', spellcastingAbility: 'WIS', casterType: 'full' },
  bard: { type: 'known', spellcastingAbility: 'CHA', casterType: 'full' },
  sorcerer: { type: 'known', spellcastingAbility: 'CHA', casterType: 'full' },
  warlock: { type: 'known', spellcastingAbility: 'CHA', casterType: 'pact' },
  paladin: { type: 'prepared', spellcastingAbility: 'CHA', casterType: 'half' },
  ranger: { type: 'known', spellcastingAbility: 'WIS', casterType: 'half' },
  artificer: { type: 'prepared', spellcastingAbility: 'INT', casterType: 'half' },
  fighter: { type: 'none', spellcastingAbility: 'INT', casterType: 'none' },
  rogue: { type: 'none', spellcastingAbility: 'INT', casterType: 'none' },
  barbarian: { type: 'none', spellcastingAbility: 'INT', casterType: 'none' },
  monk: { type: 'none', spellcastingAbility: 'WIS', casterType: 'none' },
};

// Normalize class name to match CLASS_SPELLCASTING keys
// Handles subclasses like "Eldritch Knight" -> "fighter", "Arcane Trickster" -> "rogue"
export function normalizeClassName(className: string): string {
  if (!className) return '';
  const lower = className.toLowerCase().trim();
  
  // Direct match
  if (CLASS_SPELLCASTING[lower]) return lower;
  
  // Extract first word (handles "Battle Master Fighter" -> "battle")
  const firstWord = lower.split(/\s+/)[0];
  if (CLASS_SPELLCASTING[firstWord]) return firstWord;
  
  // Check if any base class is contained in the string
  const baseClasses = Object.keys(CLASS_SPELLCASTING);
  for (const baseClass of baseClasses) {
    if (lower.includes(baseClass)) return baseClass;
  }
  
  // Map common subclass names to their base class
  const subclassMap: Record<string, string> = {
    'eldritch knight': 'fighter',
    'arcane trickster': 'rogue',
    'way of the four elements': 'monk',
    'way of the shadow': 'monk',
    'battle master': 'fighter',
    'champion': 'fighter',
    'thief': 'rogue',
    'assassin': 'rogue',
    'berserker': 'barbarian',
    'totem warrior': 'barbarian',
    'life domain': 'cleric',
    'light domain': 'cleric',
    'war domain': 'cleric',
    'circle of the land': 'druid',
    'circle of the moon': 'druid',
    'college of lore': 'bard',
    'college of valor': 'bard',
    'school of evocation': 'wizard',
    'school of abjuration': 'wizard',
    'draconic bloodline': 'sorcerer',
    'wild magic': 'sorcerer',
    'the fiend': 'warlock',
    'the archfey': 'warlock',
    'oath of devotion': 'paladin',
    'oath of the ancients': 'paladin',
    'hunter': 'ranger',
    'beast master': 'ranger',
  };
  
  for (const [subclass, baseClass] of Object.entries(subclassMap)) {
    if (lower.includes(subclass)) return baseClass;
  }
  
  return lower;
}

// Full caster spell level access by character level
const FULL_CASTER_SPELL_LEVELS: Record<number, number> = {
  1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 3, 7: 4, 8: 4, 9: 5,
  10: 5, 11: 6, 12: 6, 13: 7, 14: 7, 15: 8, 16: 8, 17: 9, 18: 9, 19: 9, 20: 9
};

// Half caster spell level access (start at level 2)
const HALF_CASTER_SPELL_LEVELS: Record<number, number> = {
  1: 0, 2: 1, 3: 1, 4: 1, 5: 2, 6: 2, 7: 2, 8: 2, 9: 3,
  10: 3, 11: 3, 12: 3, 13: 4, 14: 4, 15: 4, 16: 4, 17: 5, 18: 5, 19: 5, 20: 5
};

// Warlock pact magic max spell level
const WARLOCK_SPELL_LEVELS: Record<number, number> = {
  1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 3, 7: 4, 8: 4, 9: 5,
  10: 5, 11: 5, 12: 5, 13: 5, 14: 5, 15: 5, 16: 5, 17: 5, 18: 5, 19: 5, 20: 5
};

// Bard spells known by level
const BARD_SPELLS_KNOWN: Record<number, number> = {
  1: 4, 2: 5, 3: 6, 4: 7, 5: 8, 6: 9, 7: 10, 8: 11, 9: 12,
  10: 14, 11: 15, 12: 15, 13: 16, 14: 18, 15: 19, 16: 19, 17: 20, 18: 22, 19: 22, 20: 22
};

// Sorcerer spells known by level
const SORCERER_SPELLS_KNOWN: Record<number, number> = {
  1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 7, 7: 8, 8: 9, 9: 10,
  10: 11, 11: 12, 12: 12, 13: 13, 14: 13, 15: 14, 16: 14, 17: 15, 18: 15, 19: 15, 20: 15
};

// Warlock spells known by level
const WARLOCK_SPELLS_KNOWN: Record<number, number> = {
  1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 7, 7: 8, 8: 9, 9: 10,
  10: 10, 11: 11, 12: 11, 13: 12, 14: 12, 15: 13, 16: 13, 17: 14, 18: 14, 19: 15, 20: 15
};

// Ranger spells known by level (half-caster known)
const RANGER_SPELLS_KNOWN: Record<number, number> = {
  1: 0, 2: 2, 3: 3, 4: 3, 5: 4, 6: 4, 7: 5, 8: 5, 9: 6,
  10: 6, 11: 7, 12: 7, 13: 8, 14: 8, 15: 9, 16: 9, 17: 10, 18: 10, 19: 11, 20: 11
};

export function getMaxSpellLevel(className: string, characterLevel: number): number {
  const config = CLASS_SPELLCASTING[className.toLowerCase()];
  if (!config || config.casterType === 'none') return 0;
  
  const level = Math.min(Math.max(characterLevel, 1), 20);
  
  switch (config.casterType) {
    case 'full':
      return FULL_CASTER_SPELL_LEVELS[level] || 0;
    case 'half':
      if(className.toLowerCase()==='artificer'&&level===1)return 1;
      return HALF_CASTER_SPELL_LEVELS[level] || 0;
    case 'pact':
      return WARLOCK_SPELL_LEVELS[level] || 0;
    default:
      return 0;
  }
}

export function getAbilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function getMaxPreparedSpells(
  className: string,
  characterLevel: number,
  abilityScores: { int: number; wis: number; cha: number }
): number {
  const config = CLASS_SPELLCASTING[className.toLowerCase()];
  if (!config || config.type === 'none') return 0;
  
  const level = Math.min(Math.max(characterLevel, 1), 20);
  
  // Get the relevant ability modifier
  let abilityMod = 0;
  switch (config.spellcastingAbility) {
    case 'INT':
      abilityMod = getAbilityModifier(abilityScores.int);
      break;
    case 'WIS':
      abilityMod = getAbilityModifier(abilityScores.wis);
      break;
    case 'CHA':
      abilityMod = getAbilityModifier(abilityScores.cha);
      break;
  }
  
  // Known casters have fixed spells known tables
  if (config.type === 'known') {
    const lowerClass = className.toLowerCase();
    switch (lowerClass) {
      case 'bard':
        return BARD_SPELLS_KNOWN[level] || 0;
      case 'sorcerer':
        return SORCERER_SPELLS_KNOWN[level] || 0;
      case 'warlock':
        return WARLOCK_SPELLS_KNOWN[level] || 0;
      case 'ranger':
        return RANGER_SPELLS_KNOWN[level] || 0;
      default:
        return 0;
    }
  }
  
  // Prepared casters use formulas
  const lowerClass = className.toLowerCase();
  switch (lowerClass) {
    case 'wizard':
      return Math.max(1, level + abilityMod);
    case 'cleric':
    case 'druid':
      return Math.max(1, level + abilityMod);
    case 'paladin':
      return Math.max(1, Math.floor(level / 2) + abilityMod);
    case 'artificer':
      return Math.max(1, Math.floor(level / 2) + abilityMod);
    default:
      return Math.max(1, level + abilityMod);
  }
}

export function getSpellcastingInfo(className: string): SpellcastingConfig | null {
  const config = CLASS_SPELLCASTING[className.toLowerCase()];
  if (!config || config.type === 'none') return null;
  return config;
}

export function canAccessSpellLevel(className: string, characterLevel: number, spellLevel: number): boolean {
  if (spellLevel === 0) return true; // Cantrips are always available
  const maxLevel = getMaxSpellLevel(className, characterLevel);
  return spellLevel <= maxLevel;
}

// Get label for spell limit (prepared vs known)
export function getSpellLimitLabel(className: string): string {
  const config = CLASS_SPELLCASTING[className.toLowerCase()];
  if (!config) return 'Spells';
  return config.type === 'known' ? 'Spells Known' : 'Prepared Spells';
}

// Full caster spell slots by level (PHB p. 165)
// Format: level -> { slotLevel: numberOfSlots }
const FULL_CASTER_SPELL_SLOTS: Record<number, Record<number, number>> = {
  1:  { 1: 2 },
  2:  { 1: 3 },
  3:  { 1: 4, 2: 2 },
  4:  { 1: 4, 2: 3 },
  5:  { 1: 4, 2: 3, 3: 2 },
  6:  { 1: 4, 2: 3, 3: 3 },
  7:  { 1: 4, 2: 3, 3: 3, 4: 1 },
  8:  { 1: 4, 2: 3, 3: 3, 4: 2 },
  9:  { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1 },
  10: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 },
  11: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1 },
  12: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1 },
  13: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1 },
  14: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1 },
  15: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1 },
  16: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1 },
  17: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1, 9: 1 },
  18: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 1, 7: 1, 8: 1, 9: 1 },
  19: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 1, 8: 1, 9: 1 },
  20: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 2, 8: 1, 9: 1 },
};

// Half caster spell slots (Paladin, Ranger, Artificer)
const HALF_CASTER_SPELL_SLOTS: Record<number, Record<number, number>> = {
  1:  {},
  2:  { 1: 2 },
  3:  { 1: 3 },
  4:  { 1: 3 },
  5:  { 1: 4, 2: 2 },
  6:  { 1: 4, 2: 2 },
  7:  { 1: 4, 2: 3 },
  8:  { 1: 4, 2: 3 },
  9:  { 1: 4, 2: 3, 3: 2 },
  10: { 1: 4, 2: 3, 3: 2 },
  11: { 1: 4, 2: 3, 3: 3 },
  12: { 1: 4, 2: 3, 3: 3 },
  13: { 1: 4, 2: 3, 3: 3, 4: 1 },
  14: { 1: 4, 2: 3, 3: 3, 4: 1 },
  15: { 1: 4, 2: 3, 3: 3, 4: 2 },
  16: { 1: 4, 2: 3, 3: 3, 4: 2 },
  17: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1 },
  18: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1 },
  19: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 },
  20: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 },
};

// Warlock pact magic slots (all slots same level)
const WARLOCK_SPELL_SLOTS: Record<number, { slots: number; slotLevel: number }> = {
  1:  { slots: 1, slotLevel: 1 },
  2:  { slots: 2, slotLevel: 1 },
  3:  { slots: 2, slotLevel: 2 },
  4:  { slots: 2, slotLevel: 2 },
  5:  { slots: 2, slotLevel: 3 },
  6:  { slots: 2, slotLevel: 3 },
  7:  { slots: 2, slotLevel: 4 },
  8:  { slots: 2, slotLevel: 4 },
  9:  { slots: 2, slotLevel: 5 },
  10: { slots: 2, slotLevel: 5 },
  11: { slots: 3, slotLevel: 5 },
  12: { slots: 3, slotLevel: 5 },
  13: { slots: 3, slotLevel: 5 },
  14: { slots: 3, slotLevel: 5 },
  15: { slots: 3, slotLevel: 5 },
  16: { slots: 3, slotLevel: 5 },
  17: { slots: 4, slotLevel: 5 },
  18: { slots: 4, slotLevel: 5 },
  19: { slots: 4, slotLevel: 5 },
  20: { slots: 4, slotLevel: 5 },
};

// Cantrips known by class and level
const CANTRIPS_KNOWN: Record<string, Record<number, number>> = {
  wizard: { 1: 3, 4: 4, 10: 5 },
  sorcerer: { 1: 4, 4: 5, 10: 6 },
  bard: { 1: 2, 4: 3, 10: 4 },
  cleric: { 1: 3, 4: 4, 10: 5 },
  druid: { 1: 2, 4: 3, 10: 4 },
  warlock: { 1: 2, 4: 3, 10: 4 },
  artificer: { 1: 2, 10: 3, 14: 4 },
};

// Get spell slots for a class at a given level
export function getSpellSlots(className: string, characterLevel: number): Record<number, number> {
  const normalizedClass = normalizeClassName(className);
  const config = CLASS_SPELLCASTING[normalizedClass];
  if (!config || config.casterType === 'none') return {};
  
  const level = Math.min(Math.max(characterLevel, 1), 20);
  
  switch (config.casterType) {
    case 'full':
      return FULL_CASTER_SPELL_SLOTS[level] || {};
    case 'half':
      if(normalizedClass==='artificer'&&level===1)return {1:2};
      return HALF_CASTER_SPELL_SLOTS[level] || {};
    case 'pact': {
      const pactSlots = WARLOCK_SPELL_SLOTS[level];
      if (!pactSlots) return {};
      // Return all slots at the pact magic slot level
      return { [pactSlots.slotLevel]: pactSlots.slots };
    }
    default:
      return {};
  }
}

// Get number of cantrips known for a class at a given level
export function getCantripsKnown(className: string, characterLevel: number): number {
  const normalizedClass = normalizeClassName(className);
  const config = CLASS_SPELLCASTING[normalizedClass];
  if (!config || config.casterType === 'none') return 0;
  
  const cantripsTable = CANTRIPS_KNOWN[normalizedClass];
  if (!cantripsTable) return 0;
  
  // Find the highest level that doesn't exceed character level
  let cantrips = 0;
  for (const [lvl, count] of Object.entries(cantripsTable)) {
    if (characterLevel >= parseInt(lvl)) {
      cantrips = count;
    }
  }
  return cantrips;
}

// Build complete spells data structure for a character
export function buildSpellsData(
  className: string,
  characterLevel: number,
  selectedCantrips: string[],
  knownSpells: string[],
  preparedSpells: string[]
): {
  cantripsKnown: string[];
  known: string[];
  prepared: string[];
  slotsMax: Record<string, number>;
  slotsUsed: Record<string, number>;
} {
  const slots = getSpellSlots(className, characterLevel);
  const slotsMax: Record<string, number> = {};
  const slotsUsed: Record<string, number> = {};
  
  // Convert numeric keys to string keys for JSON storage
  for (const [level, count] of Object.entries(slots)) {
    slotsMax[level.toString()] = count;
    slotsUsed[level.toString()] = 0;
  }
  
  return {
    cantripsKnown: selectedCantrips,
    known: knownSpells,
    prepared: preparedSpells,
    slotsMax,
    slotsUsed,
  };
}

// ========== SPELL EFFECT SYSTEM ==========

export type SpellEffectType = 'damage' | 'healing' | 'buff' | 'debuff' | 'utility' | 'summon' | 'control';
export type DamageType = 'fire' | 'cold' | 'lightning' | 'thunder' | 'acid' | 'poison' | 'necrotic' | 'radiant' | 'force' | 'psychic' | 'bludgeoning' | 'piercing' | 'slashing';
export type SaveType = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
export type TargetType = 'self' | 'ally' | 'enemy' | 'any';

export interface SpellEffect {
  type: SpellEffectType;
  level: number;
  school: string;
  concentration?: boolean;
  duration?: number; // in rounds (-1 for permanent/until dispelled, 0 for instant)
  attackType?: 'melee' | 'ranged' | 'none';
  autoHit?: boolean; // Spell automatically hits (e.g., Magic Missile) - no attack roll needed
  save?: SaveType;
  saveHalf?: boolean; // half damage on save
  damage?: {
    dice: number;
    sides: number;
    bonus?: number;
    type: DamageType;
    perLevel?: { dice: number; sides: number }; // extra damage per level above base
  };
  healing?: {
    dice: number;
    sides: number;
    bonus?: number;
    perLevel?: { dice: number; sides: number };
  };
  condition?: string; // condition name to apply
  conditionDuration?: number; // rounds
  areaOfEffect?: { type: 'sphere' | 'cone' | 'line' | 'cube' | 'cylinder' | 'square'; size: number };
  range?: string;
  selfOnly?: boolean;
  targetType?: 'creature' | 'self' | 'area' | 'object';
  allowedTargets?: TargetType[]; // Who can be targeted: self, ally, enemy, any
}

// Predefined spell effects for common D&D 5e spells
// These are used when casting spells to determine their mechanical effects
export const SPELL_EFFECTS: Record<string, SpellEffect> = {
  // ========== CANTRIPS (Level 0) ==========
  'fire-bolt': {
    type: 'damage',
    level: 0,
    school: 'evocation',
    attackType: 'ranged',
    damage: { dice: 1, sides: 10, type: 'fire' },
    range: '120 feet',
    targetType: 'creature',
  },
  'ray-of-frost': {
    type: 'damage',
    level: 0,
    school: 'evocation',
    attackType: 'ranged',
    damage: { dice: 1, sides: 8, type: 'cold' },
    condition: 'slowed',
    conditionDuration: 1,
    range: '60 feet',
    targetType: 'creature',
  },
  'sacred-flame': {
    type: 'damage',
    level: 0,
    school: 'evocation',
    save: 'dex',
    damage: { dice: 1, sides: 8, type: 'radiant' },
    range: '60 feet',
    targetType: 'creature',
  },
  'eldritch-blast': {
    type: 'damage',
    level: 0,
    school: 'evocation',
    attackType: 'ranged',
    damage: { dice: 1, sides: 10, type: 'force' },
    range: '120 feet',
    targetType: 'creature',
  },
  'chill-touch': {
    type: 'damage',
    level: 0,
    school: 'necromancy',
    attackType: 'ranged',
    damage: { dice: 1, sides: 8, type: 'necrotic' },
    condition: 'no-healing',
    conditionDuration: 1,
    range: '120 feet',
    targetType: 'creature',
  },
  'toll-the-dead': {
    type: 'damage',
    level: 0,
    school: 'necromancy',
    save: 'wis',
    damage: { dice: 1, sides: 12, type: 'necrotic' }, // d12 if damaged, d8 otherwise - we use d12 by default
    range: '60 feet',
    targetType: 'creature',
  },
  'shocking-grasp': {
    type: 'damage',
    level: 0,
    school: 'evocation',
    attackType: 'melee',
    damage: { dice: 1, sides: 8, type: 'lightning' },
    condition: 'no-reactions',
    conditionDuration: 1,
    range: 'Touch',
    targetType: 'creature',
  },
  'poison-spray': {
    type: 'damage',
    level: 0,
    school: 'conjuration',
    save: 'con',
    damage: { dice: 1, sides: 12, type: 'poison' },
    range: '10 feet',
    targetType: 'creature',
  },
  'vicious-mockery': {
    type: 'damage',
    level: 0,
    school: 'enchantment',
    save: 'wis',
    damage: { dice: 1, sides: 4, type: 'psychic' },
    condition: 'disadvantage-attacks',
    conditionDuration: 1,
    range: '60 feet',
    targetType: 'creature',
  },
  'spare-the-dying': {
    type: 'utility',
    level: 0,
    school: 'necromancy',
    range: 'Touch',
    selfOnly: false,
    targetType: 'creature',
  },
  'guidance': {
    type: 'buff',
    level: 0,
    school: 'divination',
    concentration: true,
    duration: 10, // 1 minute
    range: 'Touch',
    targetType: 'creature',
    condition: 'guidance',
  },
  'resistance': {
    type: 'buff',
    level: 0,
    school: 'abjuration',
    concentration: true,
    duration: 10, // 1 minute
    range: 'Touch',
    targetType: 'creature',
    condition: 'resistance-saves',
  },
  'acid-splash': {
    type: 'damage',
    level: 0,
    school: 'conjuration',
    save: 'dex',
    damage: { dice: 1, sides: 6, type: 'acid' },
    range: '60 feet',
    targetType: 'creature',
  },
  'blade-ward': {
    type: 'buff',
    level: 0,
    school: 'abjuration',
    duration: 1, // until start of next turn
    range: 'Self',
    targetType: 'self',
    condition: 'blade-ward', // resistance to bludgeoning, piercing, slashing
  },
  'booming-blade': {
    type: 'damage',
    level: 0,
    school: 'evocation',
    attackType: 'melee',
    damage: { dice: 0, sides: 0, type: 'thunder' }, // No extra damage at level 1-4; weapon damage only. 1d8 thunder on move at 5+
    range: 'Self (5-foot radius)',
    targetType: 'creature',
    condition: 'booming-blade', // Target takes 1d8 thunder if they move willingly
    conditionDuration: 1,
  },
  'create-bonfire': {
    type: 'damage',
    level: 0,
    school: 'conjuration',
    concentration: true,
    save: 'dex',
    damage: { dice: 1, sides: 8, type: 'fire' },
    duration: 10, // 1 minute
    range: '60 feet',
    targetType: 'area',
  },
  'dancing-lights': {
    type: 'utility',
    level: 0,
    school: 'evocation',
    concentration: true,
    duration: 10, // 1 minute
    range: '120 feet',
    targetType: 'area',
  },
  'friends': {
    type: 'utility',
    level: 0,
    school: 'enchantment',
    concentration: true,
    duration: 10, // 1 minute
    range: 'Self',
    targetType: 'self',
    condition: 'charmed-advantage',
  },
  'frostbite': {
    type: 'damage',
    level: 0,
    school: 'evocation',
    save: 'con',
    damage: { dice: 1, sides: 6, type: 'cold' },
    condition: 'disadvantage-attacks',
    conditionDuration: 1,
    range: '60 feet',
    targetType: 'creature',
  },
  'green-flame-blade': {
    type: 'damage',
    level: 0,
    school: 'evocation',
    attackType: 'melee',
    damage: { dice: 0, sides: 0, type: 'fire' }, // Level 1-4: weapon damage only, spellcasting mod fire to adjacent. At 5+: +1d8 to both
    range: 'Self (5-foot radius)',
    targetType: 'creature',
  },
  'gust': {
    type: 'utility',
    level: 0,
    school: 'transmutation',
    save: 'str',
    range: '30 feet',
    targetType: 'creature',
  },
  'infestation': {
    type: 'damage',
    level: 0,
    school: 'conjuration',
    save: 'con',
    damage: { dice: 1, sides: 6, type: 'poison' },
    range: '30 feet',
    targetType: 'creature',
  },
  'lightning-lure': {
    type: 'damage',
    level: 0,
    school: 'evocation',
    save: 'str',
    damage: { dice: 1, sides: 8, type: 'lightning' }, // Damage only if pulled within 5 feet of caster
    range: '15 feet',
    targetType: 'creature',
  },
  'magic-stone': {
    type: 'buff',
    level: 0,
    school: 'transmutation',
    duration: 10, // 1 minute
    range: 'Touch',
    targetType: 'object',
  },
  'mending': {
    type: 'utility',
    level: 0,
    school: 'transmutation',
    duration: 0, // Instant
    range: 'Touch',
    targetType: 'object',
  },
  'message': {
    type: 'utility',
    level: 0,
    school: 'transmutation',
    duration: 1, // 1 round
    range: '120 feet',
    targetType: 'creature',
  },
  'mold-earth': {
    type: 'utility',
    level: 0,
    school: 'transmutation',
    duration: 0, // Instant or 1 hour
    range: '30 feet',
    targetType: 'area',
  },
  'primal-savagery': {
    type: 'damage',
    level: 0,
    school: 'transmutation',
    attackType: 'melee',
    damage: { dice: 1, sides: 10, type: 'acid' },
    range: 'Self',
    targetType: 'creature',
  },
  'produce-flame': {
    type: 'damage',
    level: 0,
    school: 'conjuration',
    attackType: 'ranged',
    damage: { dice: 1, sides: 8, type: 'fire' },
    range: '30 feet',
    targetType: 'creature',
  },
  'shape-water': {
    type: 'utility',
    level: 0,
    school: 'transmutation',
    duration: 600, // 1 hour
    range: '30 feet',
    targetType: 'area',
  },
  'shillelagh': {
    type: 'buff',
    level: 0,
    school: 'transmutation',
    duration: 10, // 1 minute
    range: 'Touch',
    targetType: 'object',
    condition: 'shillelagh',
  },
  'sword-burst': {
    type: 'damage',
    level: 0,
    school: 'conjuration',
    save: 'dex',
    damage: { dice: 1, sides: 6, type: 'force' },
    range: 'Self (5-foot radius)',
    targetType: 'area',
  },
  'thorn-whip': {
    type: 'damage',
    level: 0,
    school: 'transmutation',
    attackType: 'melee',
    damage: { dice: 1, sides: 6, type: 'piercing' },
    range: '30 feet',
    targetType: 'creature',
  },
  'thunderclap': {
    type: 'damage',
    level: 0,
    school: 'evocation',
    save: 'con',
    damage: { dice: 1, sides: 6, type: 'thunder' },
    areaOfEffect: { type: 'sphere', size: 5 },
    range: 'Self',
    targetType: 'area',
  },
  'true-strike': {
    type: 'buff',
    level: 0,
    school: 'divination',
    concentration: true,
    duration: 1, // 1 round
    range: '30 feet',
    targetType: 'self',
    condition: 'advantage-next-attack',
  },
  'word-of-radiance': {
    type: 'damage',
    level: 0,
    school: 'evocation',
    save: 'con', // CON save
    damage: { dice: 1, sides: 6, type: 'radiant' },
    areaOfEffect: { type: 'sphere', size: 5 },
    range: 'Self',
    targetType: 'area',
  },
  'light': {
    type: 'utility',
    level: 0,
    school: 'evocation',
    duration: 600, // 1 hour
    range: 'Touch',
    targetType: 'object',
  },
  'mage-hand': {
    type: 'utility',
    level: 0,
    school: 'conjuration',
    duration: 10, // 1 minute
    range: '30 feet',
    targetType: 'area',
  },
  'minor-illusion': {
    type: 'utility',
    level: 0,
    school: 'illusion',
    duration: 10, // 1 minute
    range: '30 feet',
    targetType: 'area',
  },
  'prestidigitation': {
    type: 'utility',
    level: 0,
    school: 'transmutation',
    duration: 600, // 1 hour
    range: '10 feet',
    targetType: 'area',
  },
  'thaumaturgy': {
    type: 'utility',
    level: 0,
    school: 'transmutation',
    duration: 10, // 1 minute
    range: '30 feet',
    targetType: 'area',
  },
  'druidcraft': {
    type: 'utility',
    level: 0,
    school: 'transmutation',
    duration: 0,
    range: '30 feet',
    targetType: 'area',
  },
  
  // ========== 1ST LEVEL SPELLS ==========
  'magic-missile': {
    type: 'damage',
    level: 1,
    school: 'evocation',
    autoHit: true, // Magic Missile always hits - no attack roll needed (PHB p.257)
    damage: { dice: 3, sides: 4, bonus: 3, type: 'force', perLevel: { dice: 1, sides: 4 } },
    range: '120 feet',
    targetType: 'creature',
  },
  'burning-hands': {
    type: 'damage',
    level: 1,
    school: 'evocation',
    save: 'dex',
    saveHalf: true,
    damage: { dice: 3, sides: 6, type: 'fire', perLevel: { dice: 1, sides: 6 } },
    areaOfEffect: { type: 'cone', size: 15 },
    range: 'Self',
    targetType: 'area',
  },
  'thunderwave': {
    type: 'damage',
    level: 1,
    school: 'evocation',
    save: 'con',
    saveHalf: true,
    damage: { dice: 2, sides: 8, type: 'thunder', perLevel: { dice: 1, sides: 8 } },
    areaOfEffect: { type: 'cube', size: 15 },
    range: 'Self',
    targetType: 'area',
  },
  'chromatic-orb': {
    type: 'damage',
    level: 1,
    school: 'evocation',
    attackType: 'ranged',
    damage: { dice: 3, sides: 8, type: 'fire', perLevel: { dice: 1, sides: 8 } }, // player chooses type
    range: '90 feet',
    targetType: 'creature',
  },
  'inflict-wounds': {
    type: 'damage',
    level: 1,
    school: 'necromancy',
    attackType: 'melee',
    damage: { dice: 3, sides: 10, type: 'necrotic', perLevel: { dice: 1, sides: 10 } },
    range: 'Touch',
    targetType: 'creature',
  },
  'guiding-bolt': {
    type: 'damage',
    level: 1,
    school: 'evocation',
    attackType: 'ranged',
    damage: { dice: 4, sides: 6, type: 'radiant', perLevel: { dice: 1, sides: 6 } },
    condition: 'advantage-next-attack',
    conditionDuration: 1,
    range: '120 feet',
    targetType: 'creature',
  },
  'witch-bolt': {
    type: 'damage',
    level: 1,
    school: 'evocation',
    concentration: true,
    attackType: 'ranged',
    damage: { dice: 1, sides: 12, type: 'lightning', perLevel: { dice: 1, sides: 12 } },
    duration: 10, // 1 minute
    range: '30 feet',
    targetType: 'creature',
  },
  'ice-knife': {
    type: 'damage',
    level: 1,
    school: 'conjuration',
    attackType: 'ranged',
    save: 'dex', // secondary splash damage
    damage: { dice: 1, sides: 10, type: 'piercing', perLevel: { dice: 1, sides: 6 } }, // +1d6 cold splash
    range: '60 feet',
    targetType: 'creature',
  },
  'cure-wounds': {
    type: 'healing',
    level: 1,
    school: 'evocation',
    healing: { dice: 1, sides: 8, perLevel: { dice: 1, sides: 8 } },
    range: 'Touch',
    targetType: 'creature',
    allowedTargets: ['self', 'ally'],
  },
  'healing-word': {
    type: 'healing',
    level: 1,
    school: 'evocation',
    healing: { dice: 1, sides: 4, perLevel: { dice: 1, sides: 4 } },
    range: '60 feet',
    targetType: 'creature',
    allowedTargets: ['self', 'ally'],
  },
  'goodberry': {
    type: 'healing',
    level: 1,
    school: 'transmutation',
    healing: { dice: 0, sides: 0, bonus: 10 }, // 10 berries, 1 HP each
    duration: -1, // until used
    range: 'Touch',
    targetType: 'self',
  },
  'bless': {
    type: 'buff',
    level: 1,
    school: 'enchantment',
    concentration: true,
    duration: 10, // 1 minute
    condition: 'blessed',
    conditionDuration: 10,
    range: '30 feet',
    targetType: 'creature',
  },
  'shield-of-faith': {
    type: 'buff',
    level: 1,
    school: 'abjuration',
    concentration: true,
    duration: 100, // 10 minutes
    condition: 'shielded',
    conditionDuration: 100,
    range: '60 feet',
    targetType: 'creature',
  },
  'mage-armor': {
    type: 'buff',
    level: 1,
    school: 'abjuration',
    duration: 480, // 8 hours
    condition: 'mage-armor',
    conditionDuration: 480,
    range: 'Touch',
    targetType: 'creature',
  },
  'shield': {
    type: 'buff',
    level: 1,
    school: 'abjuration',
    duration: 1, // until start of next turn
    condition: 'shield-spell',
    conditionDuration: 1,
    range: 'Self',
    selfOnly: true,
    targetType: 'self',
  },
  'sanctuary': {
    type: 'buff',
    level: 1,
    school: 'abjuration',
    duration: 10, // 1 minute
    condition: 'sanctuary',
    conditionDuration: 10,
    range: '30 feet',
    targetType: 'creature',
  },
  'hex': {
    type: 'debuff',
    level: 1,
    school: 'enchantment',
    concentration: true,
    duration: 600, // 1 hour
    damage: { dice: 1, sides: 6, type: 'necrotic' }, // bonus damage per hit
    condition: 'hexed',
    conditionDuration: 600,
    range: '90 feet',
    targetType: 'creature',
  },
  'hunters-mark': {
    type: 'debuff',
    level: 1,
    school: 'divination',
    concentration: true,
    duration: 600, // 1 hour
    damage: { dice: 1, sides: 6, type: 'force' }, // bonus damage per hit
    condition: 'marked',
    conditionDuration: 600,
    range: '90 feet',
    targetType: 'creature',
  },
  'bane': {
    type: 'debuff',
    level: 1,
    school: 'enchantment',
    concentration: true,
    save: 'cha',
    duration: 10, // 1 minute
    condition: 'baned',
    conditionDuration: 10,
    range: '30 feet',
    targetType: 'creature',
  },
  'faerie-fire': {
    type: 'debuff',
    level: 1,
    school: 'evocation',
    concentration: true,
    save: 'dex',
    duration: 10, // 1 minute
    condition: 'outlined',
    conditionDuration: 10,
    areaOfEffect: { type: 'cube', size: 20 },
    range: '60 feet',
    targetType: 'area',
  },
  'sleep': {
    type: 'control',
    level: 1,
    school: 'enchantment',
    duration: 10, // 1 minute
    condition: 'asleep',
    conditionDuration: 10,
    areaOfEffect: { type: 'sphere', size: 20 },
    range: '90 feet',
    targetType: 'area',
  },
  'command': {
    type: 'control',
    level: 1,
    school: 'enchantment',
    save: 'wis',
    duration: 1,
    range: '60 feet',
    targetType: 'creature',
  },
  'entangle': {
    type: 'control',
    level: 1,
    school: 'conjuration',
    concentration: true,
    save: 'str',
    duration: 10, // 1 minute
    condition: 'restrained',
    conditionDuration: 10,
    areaOfEffect: { type: 'square', size: 20 } as any,
    range: '90 feet',
    targetType: 'area',
  },
  'fog-cloud': {
    type: 'utility',
    level: 1,
    school: 'conjuration',
    concentration: true,
    duration: 600, // 1 hour
    areaOfEffect: { type: 'sphere', size: 20 },
    range: '120 feet',
    targetType: 'area',
  },
  'detect-magic': {
    type: 'utility',
    level: 1,
    school: 'divination',
    concentration: true,
    duration: 100, // 10 minutes
    range: 'Self',
    selfOnly: true,
    targetType: 'self',
  },
  'identify': {
    type: 'utility',
    level: 1,
    school: 'divination',
    duration: 0,
    range: 'Touch',
    targetType: 'object',
  },
  'feather-fall': {
    type: 'utility',
    level: 1,
    school: 'transmutation',
    duration: 10, // 1 minute
    range: '60 feet',
    targetType: 'creature',
  },
  'disguise-self': {
    type: 'utility',
    level: 1,
    school: 'illusion',
    duration: 600, // 1 hour
    range: 'Self',
    selfOnly: true,
    targetType: 'self',
  },
  
  // ========== 2ND LEVEL SPELLS ==========
  'scorching-ray': {
    type: 'damage',
    level: 2,
    school: 'evocation',
    attackType: 'ranged',
    damage: { dice: 6, sides: 6, type: 'fire', perLevel: { dice: 2, sides: 6 } }, // 3 rays at 2d6 each
    range: '120 feet',
    targetType: 'creature',
  },
  'shatter': {
    type: 'damage',
    level: 2,
    school: 'evocation',
    save: 'con',
    saveHalf: true,
    damage: { dice: 3, sides: 8, type: 'thunder', perLevel: { dice: 1, sides: 8 } },
    areaOfEffect: { type: 'sphere', size: 10 },
    range: '60 feet',
    targetType: 'area',
  },
  'spiritual-weapon': {
    type: 'damage',
    level: 2,
    school: 'evocation',
    attackType: 'melee',
    damage: { dice: 1, sides: 8, type: 'force', perLevel: { dice: 1, sides: 8 } },
    duration: 10, // 1 minute
    range: '60 feet',
    targetType: 'creature',
  },
  'moonbeam': {
    type: 'damage',
    level: 2,
    school: 'evocation',
    concentration: true,
    save: 'con',
    saveHalf: true,
    damage: { dice: 2, sides: 10, type: 'radiant', perLevel: { dice: 1, sides: 10 } },
    duration: 10, // 1 minute
    areaOfEffect: { type: 'cylinder', size: 5 } as any,
    range: '120 feet',
    targetType: 'area',
  },
  'prayer-of-healing': {
    type: 'healing',
    level: 2,
    school: 'evocation',
    healing: { dice: 2, sides: 8, perLevel: { dice: 1, sides: 8 } },
    range: '30 feet',
    targetType: 'creature',
  },
  'lesser-restoration': {
    type: 'healing',
    level: 2,
    school: 'abjuration',
    range: 'Touch',
    targetType: 'creature',
  },
  'aid': {
    type: 'buff',
    level: 2,
    school: 'abjuration',
    healing: { dice: 0, sides: 0, bonus: 5 }, // +5 max HP per level above 2nd
    duration: 480, // 8 hours
    condition: 'aided',
    conditionDuration: 480,
    range: '30 feet',
    targetType: 'creature',
  },
  'blur': {
    type: 'buff',
    level: 2,
    school: 'illusion',
    concentration: true,
    duration: 10, // 1 minute
    condition: 'blurred',
    conditionDuration: 10,
    range: 'Self',
    selfOnly: true,
    targetType: 'self',
  },
  'mirror-image': {
    type: 'buff',
    level: 2,
    school: 'illusion',
    duration: 10, // 1 minute
    condition: 'mirror-images',
    conditionDuration: 10,
    range: 'Self',
    selfOnly: true,
    targetType: 'self',
  },
  'invisibility': {
    type: 'buff',
    level: 2,
    school: 'illusion',
    concentration: true,
    duration: 600, // 1 hour
    condition: 'invisible',
    conditionDuration: 600,
    range: 'Touch',
    targetType: 'creature',
  },
  'hold-person': {
    type: 'control',
    level: 2,
    school: 'enchantment',
    concentration: true,
    save: 'wis',
    duration: 10, // 1 minute
    condition: 'paralyzed',
    conditionDuration: 10,
    range: '60 feet',
    targetType: 'creature',
  },
  'web': {
    type: 'control',
    level: 2,
    school: 'conjuration',
    concentration: true,
    save: 'dex',
    duration: 600, // 1 hour
    condition: 'restrained',
    conditionDuration: 600,
    areaOfEffect: { type: 'cube', size: 20 },
    range: '60 feet',
    targetType: 'area',
  },
  'silence': {
    type: 'control',
    level: 2,
    school: 'illusion',
    concentration: true,
    duration: 100, // 10 minutes
    condition: 'silenced',
    conditionDuration: 100,
    areaOfEffect: { type: 'sphere', size: 20 },
    range: '120 feet',
    targetType: 'area',
  },
  'darkness': {
    type: 'utility',
    level: 2,
    school: 'evocation',
    concentration: true,
    duration: 100, // 10 minutes
    areaOfEffect: { type: 'sphere', size: 15 },
    range: '60 feet',
    targetType: 'area',
  },
  
  // ========== 3RD LEVEL SPELLS ==========
  'fireball': {
    type: 'damage',
    level: 3,
    school: 'evocation',
    save: 'dex',
    saveHalf: true,
    damage: { dice: 8, sides: 6, type: 'fire', perLevel: { dice: 1, sides: 6 } },
    areaOfEffect: { type: 'sphere', size: 20 },
    range: '150 feet',
    targetType: 'area',
  },
  'lightning-bolt': {
    type: 'damage',
    level: 3,
    school: 'evocation',
    save: 'dex',
    saveHalf: true,
    damage: { dice: 8, sides: 6, type: 'lightning', perLevel: { dice: 1, sides: 6 } },
    areaOfEffect: { type: 'line', size: 100 },
    range: 'Self',
    targetType: 'area',
  },
  'spirit-guardians': {
    type: 'damage',
    level: 3,
    school: 'conjuration',
    concentration: true,
    save: 'wis',
    saveHalf: true,
    damage: { dice: 3, sides: 8, type: 'radiant', perLevel: { dice: 1, sides: 8 } },
    duration: 100, // 10 minutes
    areaOfEffect: { type: 'sphere', size: 15 },
    range: 'Self',
    targetType: 'area',
  },
  'call-lightning': {
    type: 'damage',
    level: 3,
    school: 'conjuration',
    concentration: true,
    save: 'dex',
    saveHalf: true,
    damage: { dice: 3, sides: 10, type: 'lightning', perLevel: { dice: 1, sides: 10 } },
    duration: 100, // 10 minutes
    range: '120 feet',
    targetType: 'area',
  },
  'mass-healing-word': {
    type: 'healing',
    level: 3,
    school: 'evocation',
    healing: { dice: 1, sides: 4, perLevel: { dice: 1, sides: 4 } },
    range: '60 feet',
    targetType: 'creature',
  },
  'revivify': {
    type: 'healing',
    level: 3,
    school: 'necromancy',
    range: 'Touch',
    targetType: 'creature',
  },
  'haste': {
    type: 'buff',
    level: 3,
    school: 'transmutation',
    concentration: true,
    duration: 10, // 1 minute
    condition: 'hasted',
    conditionDuration: 10,
    range: '30 feet',
    targetType: 'creature',
  },
  'fly': {
    type: 'buff',
    level: 3,
    school: 'transmutation',
    concentration: true,
    duration: 100, // 10 minutes
    condition: 'flying',
    conditionDuration: 100,
    range: 'Touch',
    targetType: 'creature',
  },
  'protection-from-energy': {
    type: 'buff',
    level: 3,
    school: 'abjuration',
    concentration: true,
    duration: 600, // 1 hour
    condition: 'energy-resistance',
    conditionDuration: 600,
    range: 'Touch',
    targetType: 'creature',
  },
  'slow': {
    type: 'debuff',
    level: 3,
    school: 'transmutation',
    concentration: true,
    save: 'wis',
    duration: 10, // 1 minute
    condition: 'slowed',
    conditionDuration: 10,
    areaOfEffect: { type: 'cube', size: 40 },
    range: '120 feet',
    targetType: 'area',
  },
  'bestow-curse': {
    type: 'debuff',
    level: 3,
    school: 'necromancy',
    concentration: true,
    save: 'wis',
    duration: 10, // 1 minute (no concentration at higher levels)
    condition: 'cursed',
    conditionDuration: 10,
    range: 'Touch',
    targetType: 'creature',
  },
  'counterspell': {
    type: 'utility',
    level: 3,
    school: 'abjuration',
    duration: 0,
    range: '60 feet',
    targetType: 'creature',
  },
  'dispel-magic': {
    type: 'utility',
    level: 3,
    school: 'abjuration',
    duration: 0,
    range: '120 feet',
    targetType: 'creature',
  },
  'remove-curse': {
    type: 'utility',
    level: 3,
    school: 'abjuration',
    duration: 0,
    range: 'Touch',
    targetType: 'creature',
  },
  
  // ========== 4TH LEVEL SPELLS ==========
  'fire-shield': {
    type: 'buff',
    level: 4,
    school: 'evocation',
    duration: 100, // 10 minutes
    damage: { dice: 2, sides: 8, type: 'fire' }, // damage to attackers
    condition: 'fire-shielded',
    conditionDuration: 100,
    range: 'Self',
    selfOnly: true,
    targetType: 'self',
  },
  'greater-invisibility': {
    type: 'buff',
    level: 4,
    school: 'illusion',
    concentration: true,
    duration: 10, // 1 minute
    condition: 'greater-invisible',
    conditionDuration: 10,
    range: 'Touch',
    targetType: 'creature',
  },
  'stoneskin': {
    type: 'buff',
    level: 4,
    school: 'abjuration',
    concentration: true,
    duration: 600, // 1 hour
    condition: 'stoneskin',
    conditionDuration: 600,
    range: 'Touch',
    targetType: 'creature',
  },
  'banishment': {
    type: 'control',
    level: 4,
    school: 'abjuration',
    concentration: true,
    save: 'cha',
    duration: 10, // 1 minute
    condition: 'banished',
    conditionDuration: 10,
    range: '60 feet',
    targetType: 'creature',
  },
  'ice-storm': {
    type: 'damage',
    level: 4,
    school: 'evocation',
    save: 'dex',
    saveHalf: true,
    damage: { dice: 4, sides: 8, type: 'cold', perLevel: { dice: 1, sides: 8 } }, // 2d8 bludgeoning + 4d6 cold simplified
    areaOfEffect: { type: 'cylinder', size: 20 } as any,
    range: '300 feet',
    targetType: 'area',
  },
  'blight': {
    type: 'damage',
    level: 4,
    school: 'necromancy',
    save: 'con',
    saveHalf: true,
    damage: { dice: 8, sides: 8, type: 'necrotic', perLevel: { dice: 1, sides: 8 } },
    range: '30 feet',
    targetType: 'creature',
  },
  
  // ========== 5TH LEVEL SPELLS ==========
  'cone-of-cold': {
    type: 'damage',
    level: 5,
    school: 'evocation',
    save: 'con',
    saveHalf: true,
    damage: { dice: 8, sides: 8, type: 'cold', perLevel: { dice: 1, sides: 8 } },
    areaOfEffect: { type: 'cone', size: 60 },
    range: 'Self',
    targetType: 'area',
  },
  'flame-strike': {
    type: 'damage',
    level: 5,
    school: 'evocation',
    save: 'dex',
    saveHalf: true,
    damage: { dice: 8, sides: 6, type: 'radiant', perLevel: { dice: 1, sides: 6 } }, // 4d6 fire + 4d6 radiant simplified
    areaOfEffect: { type: 'cylinder', size: 10 } as any,
    range: '60 feet',
    targetType: 'area',
  },
  'mass-cure-wounds': {
    type: 'healing',
    level: 5,
    school: 'evocation',
    healing: { dice: 3, sides: 8, perLevel: { dice: 1, sides: 8 } },
    range: '60 feet',
    targetType: 'creature',
  },
  'greater-restoration': {
    type: 'healing',
    level: 5,
    school: 'abjuration',
    range: 'Touch',
    targetType: 'creature',
  },
  'hold-monster': {
    type: 'control',
    level: 5,
    school: 'enchantment',
    concentration: true,
    save: 'wis',
    duration: 10, // 1 minute
    condition: 'paralyzed',
    conditionDuration: 10,
    range: '90 feet',
    targetType: 'creature',
  },
  'wall-of-force': {
    type: 'control',
    level: 5,
    school: 'evocation',
    concentration: true,
    duration: 100, // 10 minutes
    range: '120 feet',
    targetType: 'area',
  },
};

// Get cantrip damage scaling based on character level (PHB p. 201)
export function getCantripDamageDice(characterLevel: number): number {
  if (characterLevel >= 17) return 4;
  if (characterLevel >= 11) return 3;
  if (characterLevel >= 5) return 2;
  return 1;
}

// Get spell effect data with level scaling
// Checks SPELL_EFFECTS first, then falls back to SPELL_REGISTRY for comprehensive coverage
export function getSpellEffect(spellName: string): SpellEffect | null {
  const slug = spellName.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  
  if (slug === 'hunter-s-mark') return SPELL_EFFECTS['hunters-mark'];
  // Check legacy SPELL_EFFECTS first
  if (SPELL_EFFECTS[slug]) {
    return SPELL_EFFECTS[slug];
  }
  
  // Fall back to SPELL_REGISTRY (new comprehensive system)
  const registrySpell = SPELL_REGISTRY[slug];
  if (registrySpell) {
    // Convert SpellRegistryEntry to SpellEffect format for compatibility
    const converted: SpellEffect = {
      type: registrySpell.type,
      level: registrySpell.level,
      school: registrySpell.school,
      damage: registrySpell.damage ? {
        dice: registrySpell.damage.dice,
        sides: registrySpell.damage.sides,
        type: registrySpell.damage.type,
        bonus: registrySpell.damage.bonus,
        perLevel: registrySpell.damage.perLevel
      } : undefined,
      healing: registrySpell.healing,
      attackType: registrySpell.attackType,
      save: registrySpell.save,
      saveHalf: registrySpell.saveHalf,
      autoHit: registrySpell.autoHit,
      areaOfEffect: registrySpell.areaOfEffect,
      concentration: registrySpell.concentration,
      duration: registrySpell.duration,
      condition: registrySpell.condition,
      conditionDuration: registrySpell.conditionDuration,
      range: registrySpell.range,
      targetType: registrySpell.targetType,
      selfOnly: registrySpell.selfOnly,
    };
    return converted;
  }
  
  return null;
}

// Calculate spell damage based on level cast and character level
export function calculateSpellDamage(
  effect: SpellEffect,
  castLevel: number,
  characterLevel: number,
  spellcastingMod: number
): { dice: number; sides: number; bonus: number } {
  if (!effect.damage) {
    return { dice: 0, sides: 0, bonus: 0 };
  }
  
  let dice = effect.damage.dice;
  const sides = effect.damage.sides;
  let bonus = effect.damage.bonus || 0;
  
  // Cantrip scaling
  if (effect.level === 0) {
    dice = getCantripDamageDice(characterLevel);
  }
  // Higher level spell slot scaling
  else if (effect.damage.perLevel && castLevel > effect.level) {
    const extraLevels = castLevel - effect.level;
    dice += extraLevels * effect.damage.perLevel.dice;
    // Magic Missile grants one extra dart (1d4 + 1) per slot level.
    if (effect === SPELL_EFFECTS["magic-missile"]) bonus += extraLevels;
  }
  
  return { dice, sides, bonus };
}

// Calculate spell healing based on level cast and spellcasting modifier
export function calculateSpellHealing(
  effect: SpellEffect,
  castLevel: number,
  spellcastingMod: number
): { dice: number; sides: number; bonus: number } {
  if (!effect.healing) {
    return { dice: 0, sides: 0, bonus: 0 };
  }
  
  let dice = effect.healing.dice;
  const sides = effect.healing.sides;
  // Spellcasting modifier is added, but can be negative for low-stat casters
  let bonus = (effect.healing.bonus || 0) + spellcastingMod;
  
  // Higher level spell slot scaling
  if (effect.healing.perLevel && castLevel > effect.level) {
    const extraLevels = castLevel - effect.level;
    dice += extraLevels * effect.healing.perLevel.dice;
  }
  
  return { dice, sides, bonus };
}

// Roll healing and ensure minimum of 1 HP healed (per D&D convention for healing spells)
export function rollSpellHealing(
  effect: SpellEffect,
  castLevel: number,
  spellcastingMod: number
): { total: number; diceRolls: number[]; bonus: number; breakdown: string } {
  const calc = calculateSpellHealing(effect, castLevel, spellcastingMod);
  
  let diceTotal = 0;
  const diceRolls: number[] = [];
  for (let i = 0; i < calc.dice; i++) {
    const roll = Math.floor(Math.random() * calc.sides) + 1;
    diceRolls.push(roll);
    diceTotal += roll;
  }
  
  // Healing is always at least 1 HP
  const total = Math.max(1, diceTotal + calc.bonus);
  const breakdown = `${calc.dice}d${calc.sides} (${diceRolls.join('+')}) + ${calc.bonus} = ${total}`;
  
  return { total, diceRolls, bonus: calc.bonus, breakdown };
}

// Check if a spell slot is available at the given level
export function hasAvailableSpellSlot(
  slotsUsed: Record<string, number>,
  slotsMax: Record<string, number>,
  spellLevel: number
): boolean {
  if (spellLevel === 0) return true; // Cantrips don't use slots
  
  const levelStr = spellLevel.toString();
  const used = slotsUsed[levelStr] || 0;
  const max = slotsMax[levelStr] || 0;
  
  return used < max;
}

// Find the lowest available spell slot at or above the required level
export function findLowestAvailableSlot(
  slotsUsed: Record<string, number>,
  slotsMax: Record<string, number>,
  minLevel: number
): number | null {
  if (minLevel === 0) return 0; // Cantrips don't use slots
  
  for (let level = minLevel; level <= 9; level++) {
    const levelStr = level.toString();
    const used = slotsUsed[levelStr] || 0;
    const max = slotsMax[levelStr] || 0;
    if (used < max) return level;
  }
  
  return null; // No available slots
}

// Consume a spell slot
export function consumeSpellSlot(
  slotsUsed: Record<string, number>,
  slotLevel: number
): Record<string, number> {
  if (slotLevel === 0) return slotsUsed; // Cantrips don't use slots
  
  const levelStr = slotLevel.toString();
  return {
    ...slotsUsed,
    [levelStr]: (slotsUsed[levelStr] || 0) + 1,
  };
}

// Get allowed targets for a spell with smart defaults
export function getAllowedTargets(effect: SpellEffect): TargetType[] {
  // If explicitly defined, use that
  if (effect.allowedTargets) {
    return effect.allowedTargets;
  }
  
  // Smart defaults based on spell type
  if (effect.selfOnly || effect.targetType === 'self') {
    return ['self'];
  }
  
  if (effect.type === 'healing') {
    return ['self', 'ally'];
  }
  
  if (effect.type === 'damage') {
    return ['enemy'];
  }
  
  if (effect.type === 'buff') {
    return ['self', 'ally'];
  }
  
  if (effect.type === 'debuff' || effect.type === 'control') {
    return ['enemy'];
  }
  
  // Default to any target
  return ['any'];
}

// Check if a target type is valid for a spell
export function isValidTarget(effect: SpellEffect, targetType: TargetType): boolean {
  const allowed = getAllowedTargets(effect);
  return allowed.includes('any') || allowed.includes(targetType);
}
