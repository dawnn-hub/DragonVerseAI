// D&D 5e Damage Type Resolution System
// Handles resistances, immunities, vulnerabilities, and damage modifiers

import type { DamageType } from './equipment';

// All 13 damage types from PHB
export const DAMAGE_TYPES = [
  'bludgeoning', 'piercing', 'slashing',  // Physical
  'acid', 'cold', 'fire', 'force', 'lightning', 
  'necrotic', 'poison', 'psychic', 'radiant', 'thunder'
] as const;

export type DamageTypeId = typeof DAMAGE_TYPES[number];

// Damage type categories
export const PHYSICAL_DAMAGE_TYPES: DamageTypeId[] = ['bludgeoning', 'piercing', 'slashing'];
export const ELEMENTAL_DAMAGE_TYPES: DamageTypeId[] = ['acid', 'cold', 'fire', 'lightning', 'thunder'];
export const MAGICAL_DAMAGE_TYPES: DamageTypeId[] = ['force', 'necrotic', 'psychic', 'radiant', 'poison'];

// Creature type damage modifiers (PHB/MM references)
export interface CreatureDamageProfile {
  resistances: DamageTypeId[];
  immunities: DamageTypeId[];
  vulnerabilities: DamageTypeId[];
  conditionImmunities: string[];
  specialResistances?: string[]; // e.g., "nonmagical weapons"
}

// Standard creature type profiles based on D&D 5e Monster Manual
export const CREATURE_TYPE_PROFILES: Record<string, Partial<CreatureDamageProfile>> = {
  // Constructs - immune to poison and psychic, many conditions
  construct: {
    immunities: ['poison', 'psychic'],
    conditionImmunities: ['charmed', 'exhaustion', 'frightened', 'paralyzed', 'petrified', 'poisoned'],
  },
  // Undead - immune to poison, resistant to necrotic
  undead: {
    immunities: ['poison'],
    resistances: ['necrotic'],
    vulnerabilities: ['radiant'],
    conditionImmunities: ['poisoned'],
  },
  // Fiends - resistant to cold, fire, lightning, immune to poison
  fiend: {
    resistances: ['cold', 'fire', 'lightning'],
    immunities: ['poison'],
    conditionImmunities: ['poisoned'],
  },
  // Celestials - resistant to radiant, resistant to nonmagical weapons
  celestial: {
    resistances: ['radiant'],
    specialResistances: ['nonmagical bludgeoning', 'nonmagical piercing', 'nonmagical slashing'],
  },
  // Elementals vary by type but generally immune to their element
  elemental_fire: {
    immunities: ['fire', 'poison'],
    conditionImmunities: ['exhaustion', 'paralyzed', 'petrified', 'poisoned', 'unconscious'],
  },
  elemental_water: {
    resistances: ['acid'],
    immunities: ['poison'],
    conditionImmunities: ['exhaustion', 'paralyzed', 'petrified', 'poisoned', 'unconscious'],
  },
  elemental_air: {
    resistances: ['lightning', 'thunder'],
    immunities: ['poison'],
    conditionImmunities: ['exhaustion', 'paralyzed', 'petrified', 'poisoned', 'unconscious'],
  },
  elemental_earth: {
    resistances: ['bludgeoning', 'piercing', 'slashing'],
    immunities: ['poison'],
    conditionImmunities: ['exhaustion', 'paralyzed', 'petrified', 'poisoned', 'unconscious'],
  },
  // Oozes - immune to many conditions
  ooze: {
    conditionImmunities: ['blinded', 'charmed', 'deafened', 'exhaustion', 'frightened', 'prone'],
  },
  // Plants - immune to many mental conditions
  plant: {
    conditionImmunities: ['blinded', 'deafened', 'exhaustion'],
  },
  // Dragons - vary by type, but chromatic have element immunity
  dragon_red: { immunities: ['fire'] },
  dragon_blue: { immunities: ['lightning'] },
  dragon_green: { immunities: ['poison'], conditionImmunities: ['poisoned'] },
  dragon_black: { immunities: ['acid'] },
  dragon_white: { immunities: ['cold'] },
  dragon_gold: { immunities: ['fire'] },
  dragon_silver: { immunities: ['cold'] },
  dragon_bronze: { immunities: ['lightning'] },
  dragon_copper: { immunities: ['acid'] },
  dragon_brass: { immunities: ['fire'] },
  // Aberrations - often have psychic resistance
  aberration: {
    resistances: ['psychic'],
  },
  // Beasts, humanoids, giants - typically no inherent resistances
  beast: {},
  humanoid: {},
  giant: {},
  fey: {},
  monstrosity: {},
};

// Damage packet for resolution
export interface DamagePacket {
  amount: number;
  type: DamageTypeId;
  isMagical: boolean;
  source: string;
  isCritical?: boolean;
  isHealing?: boolean;
}

// Damage resolution result
export interface DamageResolutionResult {
  originalAmount: number;
  finalAmount: number;
  type: DamageTypeId;
  modifier: 'normal' | 'resistant' | 'immune' | 'vulnerable';
  modifierReason?: string;
}

// Resolve damage against a target's defenses
export function resolveDamage(
  damage: DamagePacket,
  resistances: DamageTypeId[],
  immunities: DamageTypeId[],
  vulnerabilities: DamageTypeId[],
  specialResistances?: string[]
): DamageResolutionResult {
  const result: DamageResolutionResult = {
    originalAmount: damage.amount,
    finalAmount: damage.amount,
    type: damage.type,
    modifier: 'normal',
  };

  // Check for special resistances (nonmagical weapons)
  if (specialResistances && PHYSICAL_DAMAGE_TYPES.includes(damage.type)) {
    const hasNonmagicalResistance = specialResistances.some(sr => 
      sr.includes('nonmagical') && sr.includes(damage.type)
    );
    if (hasNonmagicalResistance && !damage.isMagical) {
      result.modifier = 'resistant';
      result.modifierReason = 'Resistant to nonmagical ' + damage.type;
    }
  }

  // Check immunity first (takes precedence)
  if (immunities.includes(damage.type)) {
    result.finalAmount = 0;
    result.modifier = 'immune';
    result.modifierReason = `Immune to ${damage.type}`;
    return result;
  }

  // Check resistance
  if (resistances.includes(damage.type)) {
    result.finalAmount = Math.floor(damage.amount / 2);
    result.modifier = 'resistant';
    result.modifierReason = `Resistant to ${damage.type}`;
  }

  // Check vulnerability (applied after resistance per PHB)
  if (vulnerabilities.includes(damage.type)) {
    // If both resistant and vulnerable, they cancel out (back to normal)
    if (result.modifier === 'resistant') {
      result.finalAmount = damage.amount;
      result.modifier = 'normal';
      result.modifierReason = 'Resistance and vulnerability cancel';
    } else {
      result.finalAmount = damage.amount * 2;
      result.modifier = 'vulnerable';
      result.modifierReason = `Vulnerable to ${damage.type}`;
    }
  }

  return result;
}

// Class feature damage modifiers
export interface ClassDamageModifiers {
  // Barbarian Rage
  rageActive?: boolean;
  rageDamageBonus?: number;
  rageResistances?: DamageTypeId[];
  
  // Rogue Sneak Attack
  sneakAttackDice?: number;
  canSneakAttack?: boolean;
  
  // Paladin Divine Smite
  divineSmiteSlotLevel?: number;
  isUndedOrFiend?: boolean;
  
  // Fighter features
  fightingStyle?: 'dueling' | 'greatWeapon' | 'twoWeapon' | 'archery' | 'defense' | 'protection';
  
  // Monk features
  martialArtsDie?: number;
  stunningStrikeAvailable?: boolean;
}

// Calculate Barbarian Rage resistance
export function getRageResistances(): DamageTypeId[] {
  return ['bludgeoning', 'piercing', 'slashing'];
}

// Calculate Sneak Attack damage
export function calculateSneakAttackDamage(rogueLevel: number): string {
  const dice = Math.ceil(rogueLevel / 2);
  return `${dice}d6`;
}

// Calculate Divine Smite damage
export function calculateDivineSmiteDamage(slotLevel: number, isUndeadOrFiend: boolean): string {
  // 2d8 for 1st level, +1d8 per level above 1st (max 5d8)
  // +1d8 against undead/fiends
  let dice = Math.min(1 + slotLevel, 5);
  if (isUndeadOrFiend) dice += 1;
  return `${dice}d8`;
}

// Calculate Rage damage bonus by barbarian level
export function getRageDamageBonus(barbarianLevel: number): number {
  if (barbarianLevel >= 16) return 4;
  if (barbarianLevel >= 9) return 3;
  return 2;
}

// Fighting style bonuses
export function getFightingStyleBonus(style: string): { attackBonus: number; damageBonus: number } {
  switch (style) {
    case 'dueling':
      return { attackBonus: 0, damageBonus: 2 }; // When wielding one-handed weapon with no other weapons
    case 'archery':
      return { attackBonus: 2, damageBonus: 0 };
    case 'greatWeapon':
      return { attackBonus: 0, damageBonus: 0 }; // Reroll 1s and 2s on damage
    default:
      return { attackBonus: 0, damageBonus: 0 };
  }
}

// Damage type display info
export const DAMAGE_TYPE_INFO: Record<DamageTypeId, { color: string; icon: string; description: string }> = {
  bludgeoning: { color: '#8B4513', icon: '🔨', description: 'Blunt force trauma' },
  piercing: { color: '#708090', icon: '🗡️', description: 'Puncturing wounds' },
  slashing: { color: '#DC143C', icon: '⚔️', description: 'Cutting wounds' },
  acid: { color: '#32CD32', icon: '🧪', description: 'Corrosive damage' },
  cold: { color: '#00BFFF', icon: '❄️', description: 'Freezing damage' },
  fire: { color: '#FF4500', icon: '🔥', description: 'Burning damage' },
  force: { color: '#9400D3', icon: '💫', description: 'Pure magical energy' },
  lightning: { color: '#FFD700', icon: '⚡', description: 'Electrical damage' },
  necrotic: { color: '#4B0082', icon: '💀', description: 'Life-draining energy' },
  poison: { color: '#228B22', icon: '☠️', description: 'Toxic damage' },
  psychic: { color: '#FF69B4', icon: '🧠', description: 'Mental damage' },
  radiant: { color: '#FFFF00', icon: '✨', description: 'Holy/divine energy' },
  thunder: { color: '#4169E1', icon: '💥', description: 'Concussive sound' },
};

// Create damage profile for a creature
export function createCreatureDamageProfile(
  creatureType: string,
  customResistances?: DamageTypeId[],
  customImmunities?: DamageTypeId[],
  customVulnerabilities?: DamageTypeId[]
): CreatureDamageProfile {
  const baseProfile = CREATURE_TYPE_PROFILES[creatureType] || {};
  
  return {
    resistances: [...(baseProfile.resistances || []), ...(customResistances || [])],
    immunities: [...(baseProfile.immunities || []), ...(customImmunities || [])],
    vulnerabilities: [...(baseProfile.vulnerabilities || []), ...(customVulnerabilities || [])],
    conditionImmunities: baseProfile.conditionImmunities || [],
    specialResistances: baseProfile.specialResistances,
  };
}

// Apply multiple damage packets and sum results
export function resolveMultipleDamage(
  damages: DamagePacket[],
  profile: CreatureDamageProfile
): { total: number; results: DamageResolutionResult[] } {
  const results: DamageResolutionResult[] = [];
  let total = 0;

  for (const damage of damages) {
    const result = resolveDamage(
      damage,
      profile.resistances,
      profile.immunities,
      profile.vulnerabilities,
      profile.specialResistances
    );
    results.push(result);
    total += result.finalAmount;
  }

  return { total, results };
}

// Get resistance/immunity status message for combat log
export function getDamageModifierMessage(result: DamageResolutionResult): string {
  if (result.modifier === 'immune') {
    return `(IMMUNE to ${result.type} - 0 damage)`;
  }
  if (result.modifier === 'resistant') {
    return `(Resistant - ${result.originalAmount} → ${result.finalAmount})`;
  }
  if (result.modifier === 'vulnerable') {
    return `(VULNERABLE - ${result.originalAmount} → ${result.finalAmount}!)`;
  }
  return '';
}
