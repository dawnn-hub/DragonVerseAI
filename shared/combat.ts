// D&D 5e PHB Combat System
// Comprehensive combat rules, conditions, and mechanics

import { getAbilityMod, getProficiencyBonus } from './combatStats';
import type { Character } from './schema';

// ============= PHB CONDITIONS =============
// All 14 official conditions from PHB p. 290-292

export const CONDITIONS = {
  blinded: {
    name: 'Blinded',
    description: 'Cannot see. Auto-fail sight-based ability checks. Attack rolls have disadvantage. Attacks against you have advantage.',
    effects: {
      attackDisadvantage: true,
      attacksAgainstAdvantage: true,
      autoFailSightChecks: true,
      cannotSee: true,
    }
  },
  charmed: {
    name: 'Charmed',
    description: 'Cannot attack the charmer or target them with harmful abilities. Charmer has advantage on social interactions.',
    effects: {
      cannotAttackCharmer: true,
      charmerSocialAdvantage: true,
    }
  },
  deafened: {
    name: 'Deafened',
    description: 'Cannot hear. Auto-fail hearing-based ability checks.',
    effects: {
      autoFailHearingChecks: true,
      cannotHear: true,
    }
  },
  frightened: {
    name: 'Frightened',
    description: 'Disadvantage on ability checks and attacks while source of fear is visible. Cannot willingly move closer to source.',
    effects: {
      attackDisadvantage: true,
      abilityCheckDisadvantage: true,
      cannotApproachSource: true,
    }
  },
  grappled: {
    name: 'Grappled',
    description: 'Speed becomes 0. Cannot benefit from speed bonuses. Ends if grappler is incapacitated or effect removes you from reach.',
    effects: {
      speedZero: true,
      noSpeedBonuses: true,
    }
  },
  incapacitated: {
    name: 'Incapacitated',
    description: 'Cannot take actions or reactions.',
    effects: {
      noActions: true,
      noReactions: true,
    }
  },
  invisible: {
    name: 'Invisible',
    description: 'Impossible to see without magic or special sense. For hiding, heavily obscured. Attack rolls against have disadvantage. Your attacks have advantage.',
    effects: {
      attackAdvantage: true,
      attacksAgainstDisadvantage: true,
      heavilyObscured: true,
    }
  },
  paralyzed: {
    name: 'Paralyzed',
    description: 'Incapacitated, cannot move or speak. Auto-fail STR and DEX saves. Attacks against have advantage. Melee hits within 5 ft are critical.',
    effects: {
      noActions: true,
      noReactions: true,
      cannotMove: true,
      cannotSpeak: true,
      autoFailStrDexSaves: true,
      attacksAgainstAdvantage: true,
      meleeAutoCrit: true,
    }
  },
  petrified: {
    name: 'Petrified',
    description: 'Transformed to stone. Incapacitated, unaware. Auto-fail STR/DEX saves. Resistance to all damage. Immune to poison/disease.',
    effects: {
      noActions: true,
      noReactions: true,
      cannotMove: true,
      unaware: true,
      autoFailStrDexSaves: true,
      attacksAgainstAdvantage: true,
      resistanceAll: true,
      immunePoison: true,
      immuneDisease: true,
    }
  },
  poisoned: {
    name: 'Poisoned',
    description: 'Disadvantage on attack rolls and ability checks.',
    effects: {
      attackDisadvantage: true,
      abilityCheckDisadvantage: true,
    }
  },
  prone: {
    name: 'Prone',
    description: 'Only movement is crawl (costs extra). Disadvantage on attacks. Melee attacks against have advantage. Ranged attacks against have disadvantage.',
    effects: {
      crawlOnly: true,
      attackDisadvantage: true,
      meleeAttacksAgainstAdvantage: true,
      rangedAttacksAgainstDisadvantage: true,
    }
  },
  restrained: {
    name: 'Restrained',
    description: 'Speed 0. No speed bonuses. Attacks against have advantage. Your attacks have disadvantage. Disadvantage on DEX saves.',
    effects: {
      speedZero: true,
      noSpeedBonuses: true,
      attacksAgainstAdvantage: true,
      attackDisadvantage: true,
      dexSaveDisadvantage: true,
    }
  },
  stunned: {
    name: 'Stunned',
    description: 'Incapacitated, cannot move, speak with difficulty. Auto-fail STR/DEX saves. Attacks against have advantage.',
    effects: {
      noActions: true,
      noReactions: true,
      cannotMove: true,
      autoFailStrDexSaves: true,
      attacksAgainstAdvantage: true,
    }
  },
  unconscious: {
    name: 'Unconscious',
    description: 'Incapacitated, cannot move or speak, unaware. Drop held items, fall prone. Auto-fail STR/DEX saves. Attacks have advantage. Melee within 5 ft auto-crit.',
    effects: {
      noActions: true,
      noReactions: true,
      cannotMove: true,
      cannotSpeak: true,
      unaware: true,
      dropItems: true,
      fallProne: true,
      autoFailStrDexSaves: true,
      attacksAgainstAdvantage: true,
      meleeAutoCrit: true,
    }
  },
} as const;

export type ConditionId = keyof typeof CONDITIONS;

// Exhaustion levels (PHB p. 291)
export const EXHAUSTION_LEVELS = {
  1: { description: 'Disadvantage on ability checks', effects: { abilityCheckDisadvantage: true } },
  2: { description: 'Speed halved', effects: { speedHalved: true } },
  3: { description: 'Disadvantage on attacks and saves', effects: { attackDisadvantage: true, saveDisadvantage: true } },
  4: { description: 'HP maximum halved', effects: { maxHpHalved: true } },
  5: { description: 'Speed reduced to 0', effects: { speedZero: true } },
  6: { description: 'Death', effects: { death: true } },
} as const;

// ============= COMBAT ACTIONS =============
// All PHB combat actions (PHB p. 192-193)

export const COMBAT_ACTIONS = {
  attack: {
    name: 'Attack',
    actionType: 'action',
    description: 'Make one melee or ranged attack. Higher levels grant Extra Attack feature.',
    special: ['Can be replaced with Grapple or Shove'],
  },
  castSpell: {
    name: 'Cast a Spell',
    actionType: 'action',
    description: 'Cast a spell with casting time of 1 action.',
    special: ['Check spell components', 'Concentration spells require tracking'],
  },
  dash: {
    name: 'Dash',
    actionType: 'action',
    description: 'Gain extra movement equal to your speed for this turn.',
    special: ['Rogues can use as bonus action via Cunning Action'],
  },
  disengage: {
    name: 'Disengage',
    actionType: 'action',
    description: 'Your movement does not provoke opportunity attacks for the rest of the turn.',
    special: ['Rogues can use as bonus action via Cunning Action'],
  },
  dodge: {
    name: 'Dodge',
    actionType: 'action',
    description: 'Until your next turn, attacks against you have disadvantage (if you can see attacker). DEX saves have advantage.',
    special: ['Ends if incapacitated or speed becomes 0'],
  },
  help: {
    name: 'Help',
    actionType: 'action',
    description: 'Grant advantage to an ally\'s next ability check or attack roll against a target within 5 ft of you.',
    special: ['Must be used before start of your next turn'],
  },
  hide: {
    name: 'Hide',
    actionType: 'action',
    description: 'Make a Stealth check to hide. Must be unseen and have cover or obscurement.',
    special: ['Rogues can use as bonus action via Cunning Action'],
  },
  ready: {
    name: 'Ready',
    actionType: 'action',
    description: 'Prepare an action to trigger on a specific condition. Uses reaction when triggered.',
    special: ['Readied spells require concentration until triggered'],
  },
  search: {
    name: 'Search',
    actionType: 'action',
    description: 'Make a Perception or Investigation check to find something.',
    special: ['DM determines which check is appropriate'],
  },
  useObject: {
    name: 'Use an Object',
    actionType: 'action',
    description: 'Interact with a second object (first is free). Use special item abilities.',
    special: ['Potions, traps, doors requiring effort'],
  },
  grapple: {
    name: 'Grapple',
    actionType: 'special_attack',
    description: 'Replace one attack with Athletics check vs target\'s Athletics or Acrobatics. Success: target is grappled.',
    special: ['Target must be no more than one size larger', 'You need a free hand'],
  },
  shove: {
    name: 'Shove',
    actionType: 'special_attack',
    description: 'Replace one attack with Athletics check vs target\'s Athletics or Acrobatics. Success: push 5 ft or knock prone.',
    special: ['Target must be no more than one size larger'],
  },
} as const;

export type CombatActionId = keyof typeof COMBAT_ACTIONS;

// ============= COVER SYSTEM =============
// PHB p. 196

export const COVER_TYPES = {
  none: { acBonus: 0, dexSaveBonus: 0, description: 'No cover' },
  half: { acBonus: 2, dexSaveBonus: 2, description: 'Half cover (+2 AC/DEX saves)' },
  threeQuarters: { acBonus: 5, dexSaveBonus: 5, description: 'Three-quarters cover (+5 AC/DEX saves)' },
  full: { acBonus: Infinity, dexSaveBonus: Infinity, description: 'Full cover (cannot be targeted)' },
} as const;

export type CoverType = keyof typeof COVER_TYPES;

// ============= DEATH SAVING THROWS =============
// PHB p. 197

export interface DeathSaveState {
  successes: number; // 0-3
  failures: number;  // 0-3
  stable: boolean;
  dead: boolean;
}

export function rollDeathSave(currentState: DeathSaveState): {
  newState: DeathSaveState;
  roll: number;
  result: 'success' | 'failure' | 'stable' | 'revived' | 'dead' | 'double_failure';
  message: string;
} {
  const roll = Math.floor(Math.random() * 20) + 1;
  const newState = { ...currentState };
  let result: 'success' | 'failure' | 'stable' | 'revived' | 'dead' | 'double_failure';
  let message: string;

  if (roll === 20) {
    // Natural 20: Regain 1 HP and become conscious
    newState.successes = 0;
    newState.failures = 0;
    newState.stable = false;
    result = 'revived';
    message = `Natural 20! You regain 1 HP and become conscious!`;
  } else if (roll === 1) {
    // Natural 1: Count as 2 failures
    newState.failures += 2;
    if (newState.failures >= 3) {
      newState.dead = true;
      result = 'dead';
      message = `Natural 1! Two failures. You have died.`;
    } else {
      result = 'double_failure';
      message = `Natural 1! Two failures. (${newState.failures}/3 failures)`;
    }
  } else if (roll >= 10) {
    // Success
    newState.successes += 1;
    if (newState.successes >= 3) {
      newState.stable = true;
      result = 'stable';
      message = `Success! (${roll}) You are now stable with ${newState.successes}/3 successes.`;
    } else {
      result = 'success';
      message = `Success! (${roll}) ${newState.successes}/3 successes.`;
    }
  } else {
    // Failure
    newState.failures += 1;
    if (newState.failures >= 3) {
      newState.dead = true;
      result = 'dead';
      message = `Failure. (${roll}) You have died.`;
    } else {
      result = 'failure';
      message = `Failure. (${roll}) ${newState.failures}/3 failures.`;
    }
  }

  return { newState, roll, result, message };
}

export function createInitialDeathSaveState(): DeathSaveState {
  return { successes: 0, failures: 0, stable: false, dead: false };
}

// Check if damage at 0 HP causes instant death (PHB p. 197)
export function checkInstantDeath(damage: number, maxHp: number): boolean {
  return damage >= maxHp;
}

// ============= ADVANTAGE/DISADVANTAGE SYSTEM =============
// PHB p. 173

export interface AdvantageState {
  advantages: string[];  // Sources of advantage
  disadvantages: string[]; // Sources of disadvantage
}

export function resolveAdvantageDisadvantage(state: AdvantageState): 'advantage' | 'disadvantage' | 'normal' {
  const hasAdvantage = state.advantages.length > 0;
  const hasDisadvantage = state.disadvantages.length > 0;

  // If both present, they cancel out
  if (hasAdvantage && hasDisadvantage) {
    return 'normal';
  }
  if (hasAdvantage) {
    return 'advantage';
  }
  if (hasDisadvantage) {
    return 'disadvantage';
  }
  return 'normal';
}

export function rollWithAdvantage(modifier: number): {
  roll1: number;
  roll2: number;
  chosen: number;
  total: number;
} {
  const roll1 = Math.floor(Math.random() * 20) + 1;
  const roll2 = Math.floor(Math.random() * 20) + 1;
  const chosen = Math.max(roll1, roll2);
  return { roll1, roll2, chosen, total: chosen + modifier };
}

export function rollWithDisadvantage(modifier: number): {
  roll1: number;
  roll2: number;
  chosen: number;
  total: number;
} {
  const roll1 = Math.floor(Math.random() * 20) + 1;
  const roll2 = Math.floor(Math.random() * 20) + 1;
  const chosen = Math.min(roll1, roll2);
  return { roll1, roll2, chosen, total: chosen + modifier };
}

// ============= ATTACK RESOLUTION =============
// PHB p. 194

export interface AttackContext {
  attackerConditions: ConditionId[];
  defenderConditions: ConditionId[];
  attackerDodging: boolean;
  defenderDodging: boolean;
  attackerInvisible: boolean;
  defenderInvisible: boolean;
  isMelee: boolean;
  isRanged: boolean;
  rangeToTarget: number; // in feet
  attackerCanSeeDefender: boolean;
  defenderCanSeeAttacker: boolean;
  cover: CoverType;
  defenderProne: boolean;
  attackerProne: boolean;
  specialAdvantages: string[];
  specialDisadvantages: string[];
}

export function calculateAttackAdvantageState(context: AttackContext): AdvantageState {
  const advantages: string[] = [...context.specialAdvantages];
  const disadvantages: string[] = [...context.specialDisadvantages];

  // Check attacker conditions
  for (const condition of context.attackerConditions) {
    const conditionData = CONDITIONS[condition];
    const effects = conditionData.effects as Record<string, boolean | undefined>;
    if (effects.attackDisadvantage) {
      disadvantages.push(`Attacker ${condition}`);
    }
    if (effects.attackAdvantage) {
      advantages.push(`Attacker ${condition}`);
    }
  }

  // Check defender conditions
  for (const condition of context.defenderConditions) {
    const conditionData = CONDITIONS[condition];
    const effects = conditionData.effects as Record<string, boolean | undefined>;
    if (effects.attacksAgainstAdvantage) {
      advantages.push(`Defender ${condition}`);
    }
    if (effects.attacksAgainstDisadvantage) {
      disadvantages.push(`Defender ${condition}`);
    }
  }

  // Prone target
  if (context.defenderProne) {
    if (context.isMelee && context.rangeToTarget <= 5) {
      advantages.push('Target prone (melee)');
    }
    if (context.isRanged || context.rangeToTarget > 5) {
      disadvantages.push('Target prone (ranged)');
    }
  }

  // Prone attacker
  if (context.attackerProne) {
    disadvantages.push('Attacker prone');
  }

  // Dodge action
  if (context.defenderDodging && context.defenderCanSeeAttacker) {
    disadvantages.push('Target dodging');
  }

  // Invisible attacker
  if (context.attackerInvisible && !context.defenderCanSeeAttacker) {
    advantages.push('Attacker invisible');
  }

  // Invisible defender
  if (context.defenderInvisible && !context.attackerCanSeeDefender) {
    disadvantages.push('Cannot see target');
  }

  // Ranged attack in melee range
  if (context.isRanged && context.rangeToTarget <= 5) {
    disadvantages.push('Ranged attack within 5 ft');
  }

  // Long range for ranged attacks (beyond normal range)
  // This would need weapon range info to implement fully

  return { advantages, disadvantages };
}

export function calculateACWithCover(baseAC: number, cover: CoverType): number {
  if (cover === 'full') {
    return Infinity; // Cannot be targeted
  }
  return baseAC + COVER_TYPES[cover].acBonus;
}

export interface AttackRollResult {
  roll: number;
  roll2?: number; // For advantage/disadvantage
  modifier: number;
  total: number;
  isCriticalHit: boolean;
  isCriticalMiss: boolean;
  isHit: boolean;
  advantageState: 'advantage' | 'disadvantage' | 'normal';
  damageMultiplier: number; // 2 for crit, 1 normal
  autoCrit: boolean; // From paralyzed/unconscious
}

export function resolveAttackRoll(
  attackBonus: number,
  targetAC: number,
  advantageState: AdvantageState,
  autoCrit: boolean = false
): AttackRollResult {
  const resolvedAdvantage = resolveAdvantageDisadvantage(advantageState);
  
  let roll: number;
  let roll2: number | undefined;
  
  if (resolvedAdvantage === 'advantage') {
    const result = rollWithAdvantage(0);
    roll = result.chosen;
    roll2 = result.roll1 === result.chosen ? result.roll2 : result.roll1;
  } else if (resolvedAdvantage === 'disadvantage') {
    const result = rollWithDisadvantage(0);
    roll = result.chosen;
    roll2 = result.roll1 === result.chosen ? result.roll2 : result.roll1;
  } else {
    roll = Math.floor(Math.random() * 20) + 1;
  }

  const total = roll + attackBonus;
  const isCriticalHit = roll === 20;
  const isCriticalMiss = roll === 1;
  const isHit = isCriticalHit || (!isCriticalMiss && total >= targetAC);
  
  // Paralyzed/unconscious targets: melee hits are auto-crits
  const damageMultiplier = (isCriticalHit || (isHit && autoCrit)) ? 2 : 1;

  return {
    roll,
    roll2,
    modifier: attackBonus,
    total,
    isCriticalHit,
    isCriticalMiss,
    isHit,
    advantageState: resolvedAdvantage,
    damageMultiplier,
    autoCrit
  };
}

// ============= OPPORTUNITY ATTACKS =============
// PHB p. 195

export interface OpportunityAttackContext {
  moverPosition: { q: number; r: number };
  moverDestination: { q: number; r: number };
  threatenerPosition: { q: number; r: number };
  threatenerReach: number; // in feet
  moverUsedDisengage: boolean;
  threatenerCanReact: boolean;
  threatenerCanSee: boolean;
}

export function checkOpportunityAttack(context: OpportunityAttackContext): boolean {
  // No opportunity attack if Disengage was used
  if (context.moverUsedDisengage) {
    return false;
  }

  // Threatener must be able to use reaction
  if (!context.threatenerCanReact) {
    return false;
  }

  // Threatener must be able to see the mover
  if (!context.threatenerCanSee) {
    return false;
  }

  // Calculate hex distance (assuming 5 ft per hex)
  const hexReach = Math.ceil(context.threatenerReach / 5);
  
  // Check if moving from within reach to outside reach
  const startDistance = Math.max(
    Math.abs(context.moverPosition.q - context.threatenerPosition.q),
    Math.abs(context.moverPosition.r - context.threatenerPosition.r),
    Math.abs(-context.moverPosition.q - context.moverPosition.r - (-context.threatenerPosition.q - context.threatenerPosition.r))
  );
  
  const endDistance = Math.max(
    Math.abs(context.moverDestination.q - context.threatenerPosition.q),
    Math.abs(context.moverDestination.r - context.threatenerPosition.r),
    Math.abs(-context.moverDestination.q - context.moverDestination.r - (-context.threatenerPosition.q - context.threatenerPosition.r))
  );

  // Opportunity attack triggers when leaving reach
  return startDistance <= hexReach && endDistance > hexReach;
}

// ============= CONCENTRATION =============
// PHB p. 203

export interface ConcentrationState {
  spellId: string;
  spellName: string;
  duration: number; // in rounds, -1 for "up to X minutes"
  casterHp: number; // HP when concentration started
}

export function calculateConcentrationDC(damageTaken: number): number {
  // DC is 10 or half damage, whichever is higher
  return Math.max(10, Math.floor(damageTaken / 2));
}

export function rollConcentrationSave(
  conModifier: number, 
  proficiencyBonus: number,
  hasWarCaster: boolean,
  dc: number
): {
  roll: number;
  total: number;
  success: boolean;
  message: string;
} {
  const roll = Math.floor(Math.random() * 20) + 1;
  let total = roll + conModifier;
  
  // War Caster gives advantage, but we'll handle that in the calling code
  // Add proficiency if character has proficiency in CON saves
  // This should be passed in from the character's save calculation
  
  const success = roll !== 1 && (roll === 20 || total >= dc);
  
  return {
    roll,
    total,
    success,
    message: success 
      ? `Concentration maintained! (${roll} + ${conModifier} = ${total} vs DC ${dc})`
      : `Concentration broken! (${roll} + ${conModifier} = ${total} vs DC ${dc})`
  };
}

// ============= INITIATIVE =============
// PHB p. 189

export interface InitiativeRoll {
  id: string;
  name: string;
  roll: number;
  dexMod: number;
  total: number;
  isPlayer: boolean;
  tiebreaker: number; // For ties, higher DEX goes first, then random
}

export function rollInitiative(
  id: string,
  name: string,
  dexMod: number,
  isPlayer: boolean,
  hasAdvantage: boolean = false
): InitiativeRoll {
  let roll: number;
  if (hasAdvantage) {
    const r1 = Math.floor(Math.random() * 20) + 1;
    const r2 = Math.floor(Math.random() * 20) + 1;
    roll = Math.max(r1, r2);
  } else {
    roll = Math.floor(Math.random() * 20) + 1;
  }

  return {
    id,
    name,
    roll,
    dexMod,
    total: roll + dexMod,
    isPlayer,
    tiebreaker: Math.random() // Random tiebreaker after DEX
  };
}

export function sortInitiativeOrder(rolls: InitiativeRoll[]): InitiativeRoll[] {
  return [...rolls].sort((a, b) => {
    // First by total
    if (b.total !== a.total) {
      return b.total - a.total;
    }
    // Then by DEX modifier
    if (b.dexMod !== a.dexMod) {
      return b.dexMod - a.dexMod;
    }
    // Finally by random tiebreaker
    return b.tiebreaker - a.tiebreaker;
  });
}

// ============= SURPRISE =============
// PHB p. 189

export interface SurpriseCheck {
  id: string;
  name: string;
  isPlayer: boolean;
  stealthRoll: number;
  passivePerception: number;
  isSurprised: boolean;
}

export function determineSurprise(
  stealthers: { id: string; name: string; stealthBonus: number; isPlayer: boolean }[],
  perceivers: { id: string; name: string; passivePerception: number; isPlayer: boolean }[]
): SurpriseCheck[] {
  const results: SurpriseCheck[] = [];

  // For each perceiver, check if they're surprised by any stealther
  for (const perceiver of perceivers) {
    let isSurprised = true;
    let lowestStealthRoll = Infinity;

    // Check against all stealthers on the opposite side
    for (const stealther of stealthers) {
      // Only check against enemies
      if (stealther.isPlayer === perceiver.isPlayer) continue;

      const stealthRoll = Math.floor(Math.random() * 20) + 1 + stealther.stealthBonus;
      lowestStealthRoll = Math.min(lowestStealthRoll, stealthRoll);

      if (stealthRoll <= perceiver.passivePerception) {
        isSurprised = false;
        break;
      }
    }

    results.push({
      id: perceiver.id,
      name: perceiver.name,
      isPlayer: perceiver.isPlayer,
      stealthRoll: lowestStealthRoll,
      passivePerception: perceiver.passivePerception,
      isSurprised
    });
  }

  return results;
}

// ============= GRAPPLE & SHOVE =============
// PHB p. 195

export interface ContestedCheckResult {
  attackerRoll: number;
  attackerBonus: number;
  attackerTotal: number;
  defenderRoll: number;
  defenderBonus: number;
  defenderTotal: number;
  success: boolean;
}

export function resolveGrapple(
  attackerAthleticsBonus: number,
  defenderAthleticsBonus: number,
  defenderAcrobaticsBonus: number,
  defenderChoice: 'athletics' | 'acrobatics' = 'athletics'
): ContestedCheckResult {
  const attackerRoll = Math.floor(Math.random() * 20) + 1;
  const defenderRoll = Math.floor(Math.random() * 20) + 1;
  
  const attackerTotal = attackerRoll + attackerAthleticsBonus;
  const defenderBonus = defenderChoice === 'athletics' ? defenderAthleticsBonus : defenderAcrobaticsBonus;
  const defenderTotal = defenderRoll + defenderBonus;

  return {
    attackerRoll,
    attackerBonus: attackerAthleticsBonus,
    attackerTotal,
    defenderRoll,
    defenderBonus,
    defenderTotal,
    success: attackerTotal >= defenderTotal
  };
}

export function resolveShove(
  attackerAthleticsBonus: number,
  defenderAthleticsBonus: number,
  defenderAcrobaticsBonus: number,
  defenderChoice: 'athletics' | 'acrobatics' = 'athletics'
): ContestedCheckResult {
  // Same as grapple - contested Athletics check
  return resolveGrapple(attackerAthleticsBonus, defenderAthleticsBonus, defenderAcrobaticsBonus, defenderChoice);
}

// ============= DAMAGE TYPES =============
// PHB p. 196

export const DAMAGE_TYPES = [
  'acid',
  'bludgeoning',
  'cold',
  'fire',
  'force',
  'lightning',
  'necrotic',
  'piercing',
  'poison',
  'psychic',
  'radiant',
  'slashing',
  'thunder',
] as const;

export type DamageType = typeof DAMAGE_TYPES[number];

// ============= DIFFICULT TERRAIN =============
// PHB p. 190

export function calculateMovementCost(
  distanceInFeet: number,
  isDifficultTerrain: boolean,
  isSwimming: boolean,
  isClimbing: boolean,
  hasClimbSpeed: boolean,
  hasSwimSpeed: boolean
): number {
  let cost = distanceInFeet;

  if (isDifficultTerrain) {
    cost *= 2;
  }

  if (isClimbing && !hasClimbSpeed) {
    cost *= 2;
  }

  if (isSwimming && !hasSwimSpeed) {
    cost *= 2;
  }

  return cost;
}

// ============= STANDING FROM PRONE =============
// PHB p. 190-191

export function getStandFromProneCost(speed: number): number {
  return Math.floor(speed / 2);
}

// ============= HELPER: Check if action can be performed =============

export interface TurnState {
  movementRemaining: number;
  actionUsed: boolean;
  bonusActionUsed: boolean;
  reactionUsed: boolean;
  hasDisengaged: boolean;
  hasDodged: boolean;
  hasReadied: boolean;
  readiedAction?: {
    trigger: string;
    action: CombatActionId;
    targetId?: string;
  };
  concentratingOn?: ConcentrationState;
  conditions: ConditionId[];
  deathSaves?: DeathSaveState;
  exhaustionLevel: number;
}

export function canPerformAction(turnState: TurnState, action: CombatActionId): { 
  canPerform: boolean; 
  reason?: string;
} {
  // Check if incapacitated
  if (turnState.conditions.includes('incapacitated') || 
      turnState.conditions.includes('paralyzed') ||
      turnState.conditions.includes('petrified') ||
      turnState.conditions.includes('stunned') ||
      turnState.conditions.includes('unconscious')) {
    return { canPerform: false, reason: 'You are incapacitated and cannot take actions.' };
  }

  // Check if action is already used
  if (turnState.actionUsed) {
    return { canPerform: false, reason: 'You have already used your action this turn.' };
  }

  return { canPerform: true };
}

export function canPerformBonusAction(turnState: TurnState): {
  canPerform: boolean;
  reason?: string;
} {
  if (turnState.conditions.includes('incapacitated') || 
      turnState.conditions.includes('paralyzed') ||
      turnState.conditions.includes('petrified') ||
      turnState.conditions.includes('stunned') ||
      turnState.conditions.includes('unconscious')) {
    return { canPerform: false, reason: 'You are incapacitated and cannot take bonus actions.' };
  }

  if (turnState.bonusActionUsed) {
    return { canPerform: false, reason: 'You have already used your bonus action this turn.' };
  }

  return { canPerform: true };
}

export function canPerformReaction(turnState: TurnState): {
  canPerform: boolean;
  reason?: string;
} {
  if (turnState.conditions.includes('incapacitated') || 
      turnState.conditions.includes('paralyzed') ||
      turnState.conditions.includes('petrified') ||
      turnState.conditions.includes('stunned') ||
      turnState.conditions.includes('unconscious')) {
    return { canPerform: false, reason: 'You are incapacitated and cannot take reactions.' };
  }

  if (turnState.reactionUsed) {
    return { canPerform: false, reason: 'You have already used your reaction this round.' };
  }

  return { canPerform: true };
}

export function canMove(turnState: TurnState, distance: number): {
  canMove: boolean;
  reason?: string;
} {
  // Check if can move
  if (turnState.conditions.includes('paralyzed') ||
      turnState.conditions.includes('petrified') ||
      turnState.conditions.includes('stunned') ||
      turnState.conditions.includes('unconscious') ||
      turnState.conditions.includes('grappled') ||
      turnState.conditions.includes('restrained')) {
    return { canMove: false, reason: 'You cannot move due to a condition.' };
  }

  // Check exhaustion level 5
  if (turnState.exhaustionLevel >= 5) {
    return { canMove: false, reason: 'Your exhaustion prevents you from moving.' };
  }

  if (turnState.movementRemaining < distance) {
    return { canMove: false, reason: `Not enough movement remaining. Need ${distance} ft, have ${turnState.movementRemaining} ft.` };
  }

  return { canMove: true };
}

// ============= TURN RESET =============

export function createNewTurnState(
  id: string,
  isPlayer: boolean,
  speed: number,
  existingConditions: ConditionId[] = [],
  exhaustionLevel: number = 0
): TurnState {
  // Calculate effective speed
  let effectiveSpeed = speed;
  
  // Exhaustion level 2: speed halved
  if (exhaustionLevel >= 2) {
    effectiveSpeed = Math.floor(effectiveSpeed / 2);
  }
  
  // Exhaustion level 5: speed is 0
  if (exhaustionLevel >= 5) {
    effectiveSpeed = 0;
  }

  // Grappled/restrained: speed is 0
  if (existingConditions.includes('grappled') || existingConditions.includes('restrained')) {
    effectiveSpeed = 0;
  }

  return {
    movementRemaining: effectiveSpeed,
    actionUsed: false,
    bonusActionUsed: false,
    reactionUsed: false,
    hasDisengaged: false,
    hasDodged: false,
    hasReadied: false,
    conditions: existingConditions,
    exhaustionLevel,
  };
}

export function resetReactionForNewRound(turnState: TurnState): TurnState {
  return {
    ...turnState,
    reactionUsed: false,
  };
}

// ============= HEX DISTANCE AND RANGE VALIDATION =============
// Hex-based distance calculation using axial coordinates

export type HexPosition = { q: number; r: number };

export function hexDistance(a: HexPosition, b: HexPosition): number {
  return Math.max(
    Math.abs(a.q - b.q),
    Math.abs(a.r - b.r),
    Math.abs((a.q + a.r) - (b.q + b.r))
  );
}

export function hexDistanceToFeet(hexes: number): number {
  return hexes * 5;
}

export function feetToHexes(feet: number): number {
  return Math.floor(feet / 5);
}

export function parseSpellRange(rangeString: string | undefined): { type: 'self' | 'touch' | 'feet' | 'unlimited'; feet?: number } {
  if (!rangeString) {
    return { type: 'feet', feet: 60 };
  }
  
  const rangeLower = rangeString.toLowerCase().trim();
  
  if (rangeLower === 'self' || rangeLower.startsWith('self ')) {
    return { type: 'self' };
  }
  
  if (rangeLower === 'touch') {
    return { type: 'touch' };
  }
  
  if (rangeLower === 'unlimited' || rangeLower === 'sight' || rangeLower === 'special') {
    return { type: 'unlimited' };
  }
  
  const feetMatch = rangeLower.match(/(\d+)\s*(feet|ft|foot)/);
  if (feetMatch) {
    return { type: 'feet', feet: parseInt(feetMatch[1], 10) };
  }
  
  const mileMatch = rangeLower.match(/(\d+)\s*mile/);
  if (mileMatch) {
    return { type: 'unlimited' };
  }
  
  return { type: 'feet', feet: 60 };
}

export function isTargetInSpellRange(
  casterPosition: HexPosition,
  targetPosition: HexPosition,
  spellRange: string | undefined
): { inRange: boolean; reason?: string } {
  const parsedRange = parseSpellRange(spellRange);
  const distance = hexDistance(casterPosition, targetPosition);
  const distanceInFeet = hexDistanceToFeet(distance);
  
  switch (parsedRange.type) {
    case 'self':
      if (distance !== 0) {
        return { inRange: false, reason: 'This spell can only target yourself' };
      }
      return { inRange: true };
      
    case 'touch':
      if (distance > 1) {
        return { inRange: false, reason: `Target is ${distanceInFeet} feet away. Touch spells require you to be adjacent (5 feet)` };
      }
      return { inRange: true };
      
    case 'feet':
      if (distanceInFeet > (parsedRange.feet || 60)) {
        return { inRange: false, reason: `Target is ${distanceInFeet} feet away, but spell range is only ${parsedRange.feet} feet` };
      }
      return { inRange: true };
      
    case 'unlimited':
      return { inRange: true };
      
    default:
      return { inRange: true };
  }
}

export function isSelfOnlySpell(spellRange: string | undefined): boolean {
  const parsedRange = parseSpellRange(spellRange);
  return parsedRange.type === 'self';
}

// ============= HEX OCCUPANCY SYSTEM =============
// Prevents multiple combatants from occupying the same hex

export interface OccupiedHexMap {
  [key: string]: string; // "q,r" -> combatantId
}

export function createOccupancyMap(
  playerPosition: HexPosition | null,
  monsters: Array<{ id: string; position: HexPosition; currentHp: number }>,
  npcPositions: Record<string, HexPosition>
): OccupiedHexMap {
  const occupied: OccupiedHexMap = {};
  
  if (playerPosition) {
    occupied[`${playerPosition.q},${playerPosition.r}`] = 'player';
  }
  
  for (const monster of monsters) {
    if (monster.currentHp > 0) {
      occupied[`${monster.position.q},${monster.position.r}`] = monster.id;
    }
  }
  
  for (const [npcId, pos] of Object.entries(npcPositions)) {
    if (pos) {
      occupied[`${pos.q},${pos.r}`] = npcId;
    }
  }
  
  return occupied;
}

export function isHexOccupied(position: HexPosition, occupiedMap: OccupiedHexMap): boolean {
  return `${position.q},${position.r}` in occupiedMap;
}

export function getHexOccupant(position: HexPosition, occupiedMap: OccupiedHexMap): string | null {
  return occupiedMap[`${position.q},${position.r}`] || null;
}

export function findUnoccupiedAdjacentHex(
  targetPosition: HexPosition,
  occupiedMap: OccupiedHexMap,
  mapLayout: Array<{ q: number; r: number; isPassable: boolean }>
): HexPosition | null {
  const neighbors = getHexNeighbors(targetPosition);
  
  for (const neighbor of neighbors) {
    const hex = mapLayout.find(h => h.q === neighbor.q && h.r === neighbor.r);
    if (hex && hex.isPassable && !isHexOccupied(neighbor, occupiedMap)) {
      return neighbor;
    }
  }
  
  return null;
}

// ============= FLANKING SYSTEM (PHB-inspired) =============
// Two allies on opposite sides of an enemy grant advantage

export function getHexNeighbors(position: HexPosition): HexPosition[] {
  const evenRowOffsets = [
    { q: +1, r: 0 }, { q: 0, r: -1 }, { q: -1, r: -1 },
    { q: -1, r: 0 }, { q: -1, r: +1 }, { q: 0, r: +1 }
  ];
  const oddRowOffsets = [
    { q: +1, r: 0 }, { q: +1, r: -1 }, { q: 0, r: -1 },
    { q: -1, r: 0 }, { q: 0, r: +1 }, { q: +1, r: +1 }
  ];
  
  const offsets = position.r % 2 === 0 ? evenRowOffsets : oddRowOffsets;
  
  return offsets.map(o => ({ q: position.q + o.q, r: position.r + o.r }));
}

export function arePositionsOpposite(
  pos1: HexPosition,
  pos2: HexPosition,
  target: HexPosition
): boolean {
  // Two positions are opposite if they are on roughly opposite sides of the target
  // For hex grids, positions are opposite if they are 3 neighbors apart around the target
  const neighbors = getHexNeighbors(target);
  
  const idx1 = neighbors.findIndex(n => n.q === pos1.q && n.r === pos1.r);
  const idx2 = neighbors.findIndex(n => n.q === pos2.q && n.r === pos2.r);
  
  if (idx1 === -1 || idx2 === -1) return false;
  
  // Opposite means 3 positions apart (180 degrees around the hex)
  const diff = Math.abs(idx1 - idx2);
  return diff === 3;
}

export function checkFlanking(
  attackerPosition: HexPosition,
  targetPosition: HexPosition,
  alliedPositions: HexPosition[]
): { isFlanking: boolean; flankingAllyId?: string } {
  // Check if attacker is adjacent to target
  const distToTarget = hexDistance(attackerPosition, targetPosition);
  if (distToTarget > 1) {
    return { isFlanking: false };
  }
  
  // Check each ally for flanking position
  for (let i = 0; i < alliedPositions.length; i++) {
    const allyPos = alliedPositions[i];
    
    // Ally must also be adjacent to target
    if (hexDistance(allyPos, targetPosition) > 1) continue;
    
    // Check if positions are opposite
    if (arePositionsOpposite(attackerPosition, allyPos, targetPosition)) {
      return { isFlanking: true };
    }
  }
  
  return { isFlanking: false };
}

// ============= TARGET SELECTION SYSTEM =============
// Allows NPCs to intelligently choose targets based on multiple factors

export interface PotentialTarget {
  id: string;
  name: string;
  position: HexPosition;
  currentHp: number;
  maxHp: number;
  ac: number;
  isPlayer: boolean;
  isHostile: boolean;
  distance: number;
  hpPercent: number;
  threatLevel: number;
}

export function calculateThreatLevel(target: {
  currentHp: number;
  maxHp: number;
  isPlayer: boolean;
  ac: number;
}): number {
  let threat = 50;
  
  // Players are generally higher threat
  if (target.isPlayer) {
    threat += 20;
  }
  
  // Lower HP means lower threat (finishing blow opportunity)
  const hpPercent = target.currentHp / target.maxHp;
  if (hpPercent < 0.25) {
    threat -= 15;
  } else if (hpPercent < 0.5) {
    threat -= 5;
  }
  
  // Higher AC means harder to hit
  if (target.ac >= 18) {
    threat -= 10;
  }
  
  return Math.max(0, Math.min(100, threat));
}

export function buildTargetList(
  attackerPosition: HexPosition,
  attackerIsMonster: boolean,
  playerPosition: HexPosition | null,
  playerHp: number,
  playerMaxHp: number,
  playerAc: number,
  npcPartyMembers: Array<{
    id: string;
    name: string;
    currentHp: number;
    maxHp: number;
    ac: number;
  }>,
  npcPositions: Record<string, HexPosition>,
  monsters: Array<{
    id: string;
    name: string;
    position: HexPosition;
    currentHp: number;
    maxHp: number;
    ac: number;
  }>
): PotentialTarget[] {
  const targets: PotentialTarget[] = [];
  
  if (attackerIsMonster) {
    // Monsters target the player and NPC party members
    if (playerPosition && playerHp > 0) {
      targets.push({
        id: 'player',
        name: 'Player',
        position: playerPosition,
        currentHp: playerHp,
        maxHp: playerMaxHp,
        ac: playerAc,
        isPlayer: true,
        isHostile: false,
        distance: hexDistance(attackerPosition, playerPosition),
        hpPercent: playerHp / playerMaxHp,
        threatLevel: calculateThreatLevel({ currentHp: playerHp, maxHp: playerMaxHp, isPlayer: true, ac: playerAc })
      });
    }
    
    for (const npc of npcPartyMembers) {
      const pos = npcPositions[npc.id];
      if (pos && npc.currentHp > 0) {
        targets.push({
          id: npc.id,
          name: npc.name,
          position: pos,
          currentHp: npc.currentHp,
          maxHp: npc.maxHp,
          ac: npc.ac,
          isPlayer: false,
          isHostile: false,
          distance: hexDistance(attackerPosition, pos),
          hpPercent: npc.currentHp / npc.maxHp,
          threatLevel: calculateThreatLevel({ currentHp: npc.currentHp, maxHp: npc.maxHp, isPlayer: false, ac: npc.ac })
        });
      }
    }
  } else {
    // NPC party members and player target monsters
    for (const monster of monsters) {
      if (monster.currentHp > 0) {
        targets.push({
          id: monster.id,
          name: monster.name,
          position: monster.position,
          currentHp: monster.currentHp,
          maxHp: monster.maxHp,
          ac: monster.ac,
          isPlayer: false,
          isHostile: true,
          distance: hexDistance(attackerPosition, monster.position),
          hpPercent: monster.currentHp / monster.maxHp,
          threatLevel: calculateThreatLevel({ currentHp: monster.currentHp, maxHp: monster.maxHp, isPlayer: false, ac: monster.ac })
        });
      }
    }
  }
  
  return targets;
}

export function selectBestTarget(
  targets: PotentialTarget[],
  preferProximity: boolean = true,
  preferWeakened: boolean = false
): PotentialTarget | null {
  if (targets.length === 0) return null;
  
  // Sort by priority
  const sorted = [...targets].sort((a, b) => {
    // First, prefer adjacent targets (melee range)
    if (a.distance <= 1 && b.distance > 1) return -1;
    if (b.distance <= 1 && a.distance > 1) return 1;
    
    // If preferring weakened targets, prioritize low HP
    if (preferWeakened) {
      if (a.hpPercent < 0.25 && b.hpPercent >= 0.25) return -1;
      if (b.hpPercent < 0.25 && a.hpPercent >= 0.25) return 1;
    }
    
    // If preferring proximity, sort by distance
    if (preferProximity) {
      return a.distance - b.distance;
    }
    
    // Otherwise sort by threat level (higher threat = higher priority)
    return b.threatLevel - a.threatLevel;
  });
  
  return sorted[0];
}
