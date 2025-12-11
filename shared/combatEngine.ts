// D&D 5e Combat Engine
// Comprehensive combat state management and resolution

import { 
  CONDITIONS, 
  rollDeathSave, 
  createInitialDeathSaveState,
  checkInstantDeath,
  calculateConcentrationDC,
  rollConcentrationSave,
  resolveAdvantageDisadvantage,
  calculateAttackAdvantageState,
  resolveAttackRoll,
  COVER_TYPES,
  checkOpportunityAttack,
} from './combat';
import type {
  ConditionId,
  DeathSaveState,
  AttackContext,
  AdvantageState,
  AttackRollResult,
  CoverType,
} from './combat';

import {
  resolveDamage,
  createCreatureDamageProfile,
  getRageResistances,
  getRageDamageBonus,
  calculateSneakAttackDamage,
  calculateDivineSmiteDamage,
  getDamageModifierMessage,
} from './damageTypes';
import type {
  DamageTypeId,
  DamagePacket,
  CreatureDamageProfile,
} from './damageTypes';

// Combat participant (player or enemy)
export interface CombatParticipant {
  id: string;
  name: string;
  isPlayer: boolean;
  
  // HP
  currentHp: number;
  maxHp: number;
  temporaryHp: number;
  
  // AC and defenses
  ac: number;
  cover: CoverType;
  
  // Conditions
  conditions: ActiveCondition[];
  
  // Death saves (only for players)
  deathSaves?: DeathSaveState;
  isUnconscious: boolean;
  isStable: boolean;
  isDead: boolean;
  
  // Position
  position: { q: number; r: number };
  
  // Movement
  speed: number;
  movementRemaining: number;
  
  // Combat state
  isActive: boolean;
  hasUsedAction: boolean;
  hasUsedBonusAction: boolean;
  hasUsedReaction: boolean;
  hasUsedMovement: boolean;
  
  // Damage profile
  damageProfile: CreatureDamageProfile;
  
  // Concentration
  concentration?: ConcentrationState;
  
  // Class features active
  isRaging?: boolean;
  rageTurnsRemaining?: number;
  isDodging?: boolean;
  usedDisengage?: boolean;
}

export interface ActiveCondition {
  id: ConditionId;
  source: string;
  duration: number; // -1 for indefinite, otherwise rounds remaining
  saveEndOfTurn?: {
    ability: 'strength' | 'dexterity' | 'constitution' | 'intelligence' | 'wisdom' | 'charisma';
    dc: number;
  };
  saveStartOfTurn?: {
    ability: 'strength' | 'dexterity' | 'constitution' | 'intelligence' | 'wisdom' | 'charisma';
    dc: number;
  };
}

export interface ConcentrationState {
  spellName: string;
  spellLevel: number;
  targetIds: string[];
  roundsCast: number;
  maxDuration: number; // -1 for "until dispelled"
}

// Combat log entry types
export type CombatLogType = 
  | 'attack' | 'damage' | 'healing' | 'death' | 'condition' 
  | 'save' | 'movement' | 'spell' | 'feature' | 'reaction' | 'system';

export interface CombatLogEntry {
  timestamp: number;
  type: CombatLogType;
  message: string;
  actor?: string;
  target?: string;
  rolls?: { die: string; result: number; modifier?: number }[];
  damage?: { amount: number; type: DamageTypeId; modifier?: string }[];
  isCritical?: boolean;
}

// Full combat state
export interface CombatEngineState {
  roundNumber: number;
  turnIndex: number;
  turnOrder: string[]; // Participant IDs in initiative order
  participants: Map<string, CombatParticipant>;
  combatLog: CombatLogEntry[];
  isComplete: boolean;
  victor: 'players' | 'enemies' | null;
}

// Apply damage to a participant with full resolution
export function applyDamageToParticipant(
  participant: CombatParticipant,
  damage: DamagePacket,
  attackerName: string
): {
  participant: CombatParticipant;
  log: CombatLogEntry[];
  concentrationBroken: boolean;
  knockedUnconscious: boolean;
  killedOutright: boolean;
} {
  const log: CombatLogEntry[] = [];
  let concentrationBroken = false;
  let knockedUnconscious = false;
  let killedOutright = false;

  // Check for special resistances from Rage
  let effectiveProfile = participant.damageProfile;
  if (participant.isRaging) {
    const rageResistances = getRageResistances();
    effectiveProfile = {
      ...effectiveProfile,
      resistances: [...effectiveProfile.resistances, ...rageResistances],
    };
  }

  // Resolve damage against defenses
  const resolution = resolveDamage(
    damage,
    effectiveProfile.resistances,
    effectiveProfile.immunities,
    effectiveProfile.vulnerabilities,
    effectiveProfile.specialResistances
  );

  // Log damage resolution
  const modMsg = getDamageModifierMessage(resolution);
  log.push({
    timestamp: Date.now(),
    type: 'damage',
    message: `${participant.name} takes ${resolution.finalAmount} ${damage.type} damage from ${attackerName}. ${modMsg}`,
    target: participant.name,
    damage: [{ amount: resolution.finalAmount, type: damage.type, modifier: resolution.modifier }],
  });

  // Apply damage - temporary HP absorbs first
  let remainingDamage = resolution.finalAmount;
  const updatedParticipant = { ...participant };

  if (updatedParticipant.temporaryHp > 0) {
    const tempHpAbsorbed = Math.min(updatedParticipant.temporaryHp, remainingDamage);
    updatedParticipant.temporaryHp -= tempHpAbsorbed;
    remainingDamage -= tempHpAbsorbed;
    
    if (tempHpAbsorbed > 0) {
      log.push({
        timestamp: Date.now(),
        type: 'damage',
        message: `${participant.name}'s temporary HP absorbs ${tempHpAbsorbed} damage! (${updatedParticipant.temporaryHp} temp HP remaining)`,
        target: participant.name,
      });
    }
  }

  // Apply remaining damage to HP
  const previousHp = updatedParticipant.currentHp;
  updatedParticipant.currentHp = Math.max(0, updatedParticipant.currentHp - remainingDamage);

  // Check for concentration break
  if (updatedParticipant.concentration && remainingDamage > 0) {
    const conDC = calculateConcentrationDC(remainingDamage);
    const conMod = 0; // Would need character CON modifier
    const conResult = rollConcentrationSave(conMod, 0, false, conDC);
    
    if (!conResult.success) {
      concentrationBroken = true;
      log.push({
        timestamp: Date.now(),
        type: 'spell',
        message: `${participant.name}'s concentration on ${updatedParticipant.concentration.spellName} is broken! ${conResult.message}`,
        target: participant.name,
      });
      updatedParticipant.concentration = undefined;
    } else {
      log.push({
        timestamp: Date.now(),
        type: 'spell',
        message: `${participant.name} maintains concentration on ${updatedParticipant.concentration.spellName}! ${conResult.message}`,
        target: participant.name,
      });
    }
  }

  // Check for going to 0 HP
  if (updatedParticipant.currentHp === 0 && previousHp > 0) {
    if (updatedParticipant.isPlayer) {
      // Check for instant death (massive damage)
      const excessDamage = remainingDamage - previousHp;
      if (checkInstantDeath(excessDamage, updatedParticipant.maxHp)) {
        killedOutright = true;
        updatedParticipant.isDead = true;
        updatedParticipant.isActive = false;
        log.push({
          timestamp: Date.now(),
          type: 'death',
          message: `${participant.name} is killed outright by massive damage!`,
          target: participant.name,
        });
      } else {
        // Fall unconscious and start death saves
        knockedUnconscious = true;
        updatedParticipant.isUnconscious = true;
        updatedParticipant.deathSaves = createInitialDeathSaveState();
        updatedParticipant.conditions.push({
          id: 'unconscious',
          source: 'damage',
          duration: -1,
        });
        log.push({
          timestamp: Date.now(),
          type: 'death',
          message: `${participant.name} falls unconscious and begins making death saving throws!`,
          target: participant.name,
        });
      }
    } else {
      // Enemies die at 0 HP (unless DM uses optional death save rules)
      updatedParticipant.isDead = true;
      updatedParticipant.isActive = false;
      log.push({
        timestamp: Date.now(),
        type: 'death',
        message: `${participant.name} is defeated!`,
        target: participant.name,
      });
    }
  }

  // Taking damage while unconscious causes death save failures
  if (participant.isUnconscious && !participant.isDead && remainingDamage > 0) {
    if (!updatedParticipant.deathSaves) {
      updatedParticipant.deathSaves = createInitialDeathSaveState();
    }
    // Critical hits cause 2 failures, otherwise 1
    const failures = damage.isCritical ? 2 : 1;
    updatedParticipant.deathSaves.failures += failures;
    
    if (updatedParticipant.deathSaves.failures >= 3) {
      updatedParticipant.isDead = true;
      updatedParticipant.isActive = false;
      log.push({
        timestamp: Date.now(),
        type: 'death',
        message: `${participant.name} has died! (3 death save failures)`,
        target: participant.name,
      });
    } else {
      log.push({
        timestamp: Date.now(),
        type: 'death',
        message: `${participant.name} takes damage while unconscious! ${failures} death save failure(s). (${updatedParticipant.deathSaves.failures}/3)`,
        target: participant.name,
      });
    }
  }

  return {
    participant: updatedParticipant,
    log,
    concentrationBroken,
    knockedUnconscious,
    killedOutright,
  };
}

// Apply healing to a participant
export function applyHealingToParticipant(
  participant: CombatParticipant,
  healing: number,
  source: string
): {
  participant: CombatParticipant;
  log: CombatLogEntry[];
  revivedFromUnconscious: boolean;
} {
  const log: CombatLogEntry[] = [];
  let revivedFromUnconscious = false;
  const updatedParticipant = { ...participant };

  // Can't heal the dead (without resurrection)
  if (participant.isDead) {
    log.push({
      timestamp: Date.now(),
      type: 'healing',
      message: `${source} cannot heal ${participant.name} - they are dead.`,
      target: participant.name,
    });
    return { participant: updatedParticipant, log, revivedFromUnconscious };
  }

  // Apply healing
  const previousHp = updatedParticipant.currentHp;
  updatedParticipant.currentHp = Math.min(updatedParticipant.maxHp, updatedParticipant.currentHp + healing);
  const actualHealing = updatedParticipant.currentHp - previousHp;

  log.push({
    timestamp: Date.now(),
    type: 'healing',
    message: `${participant.name} heals ${actualHealing} HP from ${source}. (${updatedParticipant.currentHp}/${updatedParticipant.maxHp})`,
    target: participant.name,
  });

  // Revive from unconscious if going from 0 to positive HP
  if (previousHp === 0 && updatedParticipant.currentHp > 0) {
    revivedFromUnconscious = true;
    updatedParticipant.isUnconscious = false;
    updatedParticipant.isStable = false;
    updatedParticipant.deathSaves = undefined;
    updatedParticipant.conditions = updatedParticipant.conditions.filter(c => c.id !== 'unconscious');
    
    log.push({
      timestamp: Date.now(),
      type: 'healing',
      message: `${participant.name} regains consciousness!`,
      target: participant.name,
    });
  }

  return { participant: updatedParticipant, log, revivedFromUnconscious };
}

// Process death saving throw
export function processDeathSave(
  participant: CombatParticipant
): {
  participant: CombatParticipant;
  log: CombatLogEntry[];
  stabilized: boolean;
  revived: boolean;
  died: boolean;
} {
  const log: CombatLogEntry[] = [];
  let stabilized = false;
  let revived = false;
  let died = false;
  const updatedParticipant = { ...participant };

  if (!updatedParticipant.deathSaves) {
    updatedParticipant.deathSaves = createInitialDeathSaveState();
  }

  if (updatedParticipant.isStable || updatedParticipant.isDead) {
    return { participant: updatedParticipant, log, stabilized, revived, died };
  }

  const result = rollDeathSave(updatedParticipant.deathSaves);
  updatedParticipant.deathSaves = result.newState;

  log.push({
    timestamp: Date.now(),
    type: 'save',
    message: `${participant.name} Death Save: ${result.message}`,
    actor: participant.name,
    rolls: [{ die: 'd20', result: result.roll }],
  });

  if (result.result === 'stable') {
    stabilized = true;
    updatedParticipant.isStable = true;
  } else if (result.result === 'revived') {
    revived = true;
    updatedParticipant.currentHp = 1;
    updatedParticipant.isUnconscious = false;
    updatedParticipant.deathSaves = undefined;
    updatedParticipant.conditions = updatedParticipant.conditions.filter(c => c.id !== 'unconscious');
  } else if (result.result === 'dead') {
    died = true;
    updatedParticipant.isDead = true;
    updatedParticipant.isActive = false;
  }

  return { participant: updatedParticipant, log, stabilized, revived, died };
}

// Add condition to participant
export function addCondition(
  participant: CombatParticipant,
  conditionId: ConditionId,
  source: string,
  duration: number,
  saveInfo?: ActiveCondition['saveEndOfTurn']
): {
  participant: CombatParticipant;
  log: CombatLogEntry[];
  applied: boolean;
} {
  const log: CombatLogEntry[] = [];
  const updatedParticipant = { ...participant };

  // Check condition immunity
  if (participant.damageProfile.conditionImmunities.includes(conditionId)) {
    log.push({
      timestamp: Date.now(),
      type: 'condition',
      message: `${participant.name} is immune to ${CONDITIONS[conditionId].name}!`,
      target: participant.name,
    });
    return { participant: updatedParticipant, log, applied: false };
  }

  // Check if already has condition from same source
  const existingIndex = updatedParticipant.conditions.findIndex(
    c => c.id === conditionId && c.source === source
  );

  if (existingIndex >= 0) {
    // Refresh duration
    updatedParticipant.conditions[existingIndex].duration = duration;
    log.push({
      timestamp: Date.now(),
      type: 'condition',
      message: `${participant.name}'s ${CONDITIONS[conditionId].name} condition is refreshed.`,
      target: participant.name,
    });
  } else {
    // Add new condition
    updatedParticipant.conditions.push({
      id: conditionId,
      source,
      duration,
      saveEndOfTurn: saveInfo,
    });
    log.push({
      timestamp: Date.now(),
      type: 'condition',
      message: `${participant.name} is now ${CONDITIONS[conditionId].name}!`,
      target: participant.name,
    });
  }

  return { participant: updatedParticipant, log, applied: true };
}

// Remove condition from participant
export function removeCondition(
  participant: CombatParticipant,
  conditionId: ConditionId,
  source?: string
): {
  participant: CombatParticipant;
  log: CombatLogEntry[];
} {
  const log: CombatLogEntry[] = [];
  const updatedParticipant = { ...participant };

  const beforeCount = updatedParticipant.conditions.length;
  
  if (source) {
    updatedParticipant.conditions = updatedParticipant.conditions.filter(
      c => !(c.id === conditionId && c.source === source)
    );
  } else {
    updatedParticipant.conditions = updatedParticipant.conditions.filter(
      c => c.id !== conditionId
    );
  }

  if (updatedParticipant.conditions.length < beforeCount) {
    log.push({
      timestamp: Date.now(),
      type: 'condition',
      message: `${participant.name} is no longer ${CONDITIONS[conditionId].name}.`,
      target: participant.name,
    });
  }

  return { participant: updatedParticipant, log };
}

// Process start of turn effects
export function processStartOfTurn(
  participant: CombatParticipant,
  savingThrowMods: Record<string, number>
): {
  participant: CombatParticipant;
  log: CombatLogEntry[];
  canAct: boolean;
} {
  const log: CombatLogEntry[] = [];
  let updatedParticipant = { ...participant };

  // Reset action economy
  updatedParticipant.hasUsedAction = false;
  updatedParticipant.hasUsedBonusAction = false;
  updatedParticipant.hasUsedMovement = false;
  updatedParticipant.usedDisengage = false;
  updatedParticipant.isDodging = false;
  
  // Reset movement
  updatedParticipant.movementRemaining = updatedParticipant.speed;

  // Process death saves for unconscious players
  if (updatedParticipant.isUnconscious && updatedParticipant.isPlayer && !updatedParticipant.isStable && !updatedParticipant.isDead) {
    const deathResult = processDeathSave(updatedParticipant);
    updatedParticipant = deathResult.participant;
    log.push(...deathResult.log);
  }

  // Check for incapacitating conditions
  const incapacitatedConditions: ConditionId[] = ['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious'];
  const isIncapacitated = updatedParticipant.conditions.some(c => incapacitatedConditions.includes(c.id));

  // Process conditions with start-of-turn saves
  const conditionsToCheck = [...updatedParticipant.conditions];
  for (const condition of conditionsToCheck) {
    if (condition.saveStartOfTurn) {
      const saveMod = savingThrowMods[condition.saveStartOfTurn.ability] || 0;
      const roll = Math.floor(Math.random() * 20) + 1;
      const total = roll + saveMod;
      const success = roll !== 1 && (roll === 20 || total >= condition.saveStartOfTurn.dc);

      log.push({
        timestamp: Date.now(),
        type: 'save',
        message: `${participant.name} ${condition.saveStartOfTurn.ability.toUpperCase()} save vs ${CONDITIONS[condition.id].name}: ${roll} + ${saveMod} = ${total} vs DC ${condition.saveStartOfTurn.dc} - ${success ? 'SUCCESS!' : 'FAILED!'}`,
        actor: participant.name,
        rolls: [{ die: 'd20', result: roll, modifier: saveMod }],
      });

      if (success) {
        const removeResult = removeCondition(updatedParticipant, condition.id, condition.source);
        updatedParticipant = removeResult.participant;
        log.push(...removeResult.log);
      }
    }
  }

  // Decrement Rage turns if active
  if (updatedParticipant.isRaging && updatedParticipant.rageTurnsRemaining !== undefined) {
    updatedParticipant.rageTurnsRemaining -= 1;
    if (updatedParticipant.rageTurnsRemaining <= 0) {
      updatedParticipant.isRaging = false;
      log.push({
        timestamp: Date.now(),
        type: 'feature',
        message: `${participant.name}'s Rage ends!`,
        actor: participant.name,
      });
    }
  }

  return {
    participant: updatedParticipant,
    log,
    canAct: !isIncapacitated && !updatedParticipant.isDead && !updatedParticipant.isUnconscious,
  };
}

// Process end of turn effects
export function processEndOfTurn(
  participant: CombatParticipant,
  savingThrowMods: Record<string, number>
): {
  participant: CombatParticipant;
  log: CombatLogEntry[];
} {
  const log: CombatLogEntry[] = [];
  let updatedParticipant = { ...participant };

  // Decrement condition durations
  const updatedConditions: ActiveCondition[] = [];
  
  for (const condition of updatedParticipant.conditions) {
    // Check for end-of-turn saves
    if (condition.saveEndOfTurn) {
      const saveMod = savingThrowMods[condition.saveEndOfTurn.ability] || 0;
      const roll = Math.floor(Math.random() * 20) + 1;
      const total = roll + saveMod;
      const success = roll !== 1 && (roll === 20 || total >= condition.saveEndOfTurn.dc);

      log.push({
        timestamp: Date.now(),
        type: 'save',
        message: `${participant.name} ${condition.saveEndOfTurn.ability.toUpperCase()} save vs ${CONDITIONS[condition.id].name}: ${roll} + ${saveMod} = ${total} vs DC ${condition.saveEndOfTurn.dc} - ${success ? 'SUCCESS!' : 'FAILED!'}`,
        actor: participant.name,
        rolls: [{ die: 'd20', result: roll, modifier: saveMod }],
      });

      if (success) {
        log.push({
          timestamp: Date.now(),
          type: 'condition',
          message: `${participant.name} is no longer ${CONDITIONS[condition.id].name}!`,
          target: participant.name,
        });
        continue; // Don't add to updated conditions
      }
    }

    // Decrement duration
    if (condition.duration > 0) {
      const newDuration = condition.duration - 1;
      if (newDuration <= 0) {
        log.push({
          timestamp: Date.now(),
          type: 'condition',
          message: `${CONDITIONS[condition.id].name} wears off from ${participant.name}.`,
          target: participant.name,
        });
        continue; // Don't add to updated conditions
      }
      updatedConditions.push({ ...condition, duration: newDuration });
    } else {
      updatedConditions.push(condition);
    }
  }

  updatedParticipant.conditions = updatedConditions;

  // Mark reaction as available for next round
  updatedParticipant.hasUsedReaction = false;

  return { participant: updatedParticipant, log };
}

// Check if participant has condition effect
export function hasConditionEffect(
  participant: CombatParticipant,
  effect: string
): boolean {
  for (const condition of participant.conditions) {
    const conditionData = CONDITIONS[condition.id];
    const effects = conditionData.effects as Record<string, boolean | undefined>;
    if (effects[effect]) {
      return true;
    }
  }
  return false;
}

// Calculate attack context from combat state
export function buildAttackContext(
  attacker: CombatParticipant,
  defender: CombatParticipant,
  isMelee: boolean,
  isRanged: boolean
): AttackContext {
  const attackerConditions = attacker.conditions.map(c => c.id);
  const defenderConditions = defender.conditions.map(c => c.id);
  
  // Calculate hex distance (5ft per hex)
  const distance = Math.max(
    Math.abs(attacker.position.q - defender.position.q),
    Math.abs(attacker.position.r - defender.position.r),
    Math.abs(-attacker.position.q - attacker.position.r - (-defender.position.q - defender.position.r))
  ) * 5;

  return {
    attackerConditions,
    defenderConditions,
    attackerDodging: attacker.isDodging || false,
    defenderDodging: defender.isDodging || false,
    attackerInvisible: hasConditionEffect(attacker, 'invisible'),
    defenderInvisible: hasConditionEffect(defender, 'invisible'),
    isMelee,
    isRanged,
    rangeToTarget: distance,
    attackerCanSeeDefender: !hasConditionEffect(attacker, 'blinded') && !hasConditionEffect(defender, 'invisible'),
    defenderCanSeeAttacker: !hasConditionEffect(defender, 'blinded') && !hasConditionEffect(attacker, 'invisible'),
    cover: defender.cover,
    defenderProne: hasConditionEffect(defender, 'prone'),
    attackerProne: hasConditionEffect(attacker, 'prone'),
    specialAdvantages: [],
    specialDisadvantages: [],
  };
}

// Check for victory conditions
export function checkVictoryConditions(
  participants: Map<string, CombatParticipant>
): { isComplete: boolean; victor: 'players' | 'enemies' | null } {
  let playersAlive = false;
  let enemiesAlive = false;

  for (const [, p] of participants) {
    if (p.isActive && !p.isDead && p.currentHp > 0) {
      if (p.isPlayer) {
        playersAlive = true;
      } else {
        enemiesAlive = true;
      }
    }
  }

  if (!enemiesAlive) {
    return { isComplete: true, victor: 'players' };
  }
  if (!playersAlive) {
    return { isComplete: true, victor: 'enemies' };
  }
  return { isComplete: false, victor: null };
}

// Create a participant from enemy data
export function createEnemyParticipant(
  id: string,
  name: string,
  hp: number,
  ac: number,
  speed: number,
  position: { q: number; r: number },
  creatureType: string = 'humanoid',
  customProfile?: Partial<CreatureDamageProfile>
): CombatParticipant {
  return {
    id,
    name,
    isPlayer: false,
    currentHp: hp,
    maxHp: hp,
    temporaryHp: 0,
    ac,
    cover: 'none',
    conditions: [],
    isUnconscious: false,
    isStable: false,
    isDead: false,
    position,
    speed,
    movementRemaining: speed,
    isActive: true,
    hasUsedAction: false,
    hasUsedBonusAction: false,
    hasUsedReaction: false,
    hasUsedMovement: false,
    damageProfile: createCreatureDamageProfile(
      creatureType,
      customProfile?.resistances,
      customProfile?.immunities,
      customProfile?.vulnerabilities
    ),
  };
}

// Create a player participant
export function createPlayerParticipant(
  id: string,
  name: string,
  hp: number,
  maxHp: number,
  ac: number,
  speed: number,
  position: { q: number; r: number },
  resistances?: DamageTypeId[],
  immunities?: DamageTypeId[]
): CombatParticipant {
  return {
    id,
    name,
    isPlayer: true,
    currentHp: hp,
    maxHp,
    temporaryHp: 0,
    ac,
    cover: 'none',
    conditions: [],
    deathSaves: undefined,
    isUnconscious: false,
    isStable: false,
    isDead: false,
    position,
    speed,
    movementRemaining: speed,
    isActive: true,
    hasUsedAction: false,
    hasUsedBonusAction: false,
    hasUsedReaction: false,
    hasUsedMovement: false,
    damageProfile: {
      resistances: resistances || [],
      immunities: immunities || [],
      vulnerabilities: [],
      conditionImmunities: [],
    },
  };
}
