// D&D 5e Spellcasting Rules Configuration
// Used by both client and server to enforce spell preparation limits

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
  const config = CLASS_SPELLCASTING[className.toLowerCase()];
  if (!config || config.casterType === 'none') return {};
  
  const level = Math.min(Math.max(characterLevel, 1), 20);
  
  switch (config.casterType) {
    case 'full':
      return FULL_CASTER_SPELL_SLOTS[level] || {};
    case 'half':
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
  const config = CLASS_SPELLCASTING[className.toLowerCase()];
  if (!config || config.casterType === 'none') return 0;
  
  const cantripsTable = CANTRIPS_KNOWN[className.toLowerCase()];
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
