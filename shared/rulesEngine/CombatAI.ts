/**
 * CombatAI.ts - Unified Combat AI Module
 * 
 * Consolidates companion and enemy AI into a single module.
 * Pure functions only - no side effects, deterministic decisions.
 * Works with CombatStateMachine's Combatant type.
 */

import {
  Combatant,
  CombatState,
  Position,
  Attack,
  SpellSlots,
  hexDistance,
  hexToFeet,
  feetToHex,
  getHexNeighbors,
  getHexesInRange,
  parseDamage,
  rollDice,
} from './CombatStateMachine';

// ============= CLASS ABILITIES SYSTEM =============

export interface AbilityResult {
  success: boolean;
  abilityName: string;
  damage?: number;
  healing?: number;
  message: string;
  newState?: Partial<Combatant>;
  bonusDamage?: string;
  bonusToHit?: number;
  conditionApplied?: string;
}

export interface AbilityContext {
  targetId?: string;
  targetIsUndead?: boolean;
  slotLevel?: number;
  healAmount?: number;
  hasAdvantage?: boolean;
  hasAdjacentAlly?: boolean;
  hasDisadvantage?: boolean;
}

export interface ClassAbility {
  name: string;
  class: string;
  level: number;
  actionType: 'action' | 'bonus_action' | 'reaction' | 'free';
  usesPerRest: 'short' | 'long' | 'unlimited';
  canUse: (combatant: Combatant, state: CombatState, context?: AbilityContext) => boolean;
  execute: (combatant: Combatant, state: CombatState, context?: AbilityContext) => AbilityResult;
}

function getCombatantLevel(combatant: Combatant): number {
  const match = combatant.name.match(/Level\s*(\d+)/i);
  if (match) return parseInt(match[1]);
  return 1;
}

function getCombatantClass(combatant: Combatant): string {
  const classNames = ['Fighter', 'Barbarian', 'Rogue', 'Paladin', 'Cleric', 'Bard', 'Druid', 'Wizard', 'Sorcerer', 'Warlock', 'Monk', 'Ranger'];
  const lowerName = combatant.name.toLowerCase();
  for (const cls of classNames) {
    if (lowerName.includes(cls.toLowerCase())) return cls;
  }
  return '';
}

function hasSpellSlotAvailable(combatant: Combatant, minLevel: number): boolean {
  if (!combatant.spellSlots) return false;
  for (let level = minLevel; level <= 9; level++) {
    const slot = combatant.spellSlots[level];
    if (slot && slot.current > 0) return true;
  }
  return false;
}

function findLowestAvailableSlot(combatant: Combatant, minLevel: number): number | null {
  if (!combatant.spellSlots) return null;
  for (let level = minLevel; level <= 9; level++) {
    const slot = combatant.spellSlots[level];
    if (slot && slot.current > 0) return level;
  }
  return null;
}

export const CLASS_ABILITIES: Record<string, ClassAbility> = {
  'Second Wind': {
    name: 'Second Wind',
    class: 'Fighter',
    level: 1,
    actionType: 'bonus_action',
    usesPerRest: 'short',
    canUse: (combatant, state) => {
      const cls = getCombatantClass(combatant);
      const level = getCombatantLevel(combatant);
      if (cls.toLowerCase() !== 'fighter' || level < 1) return false;
      if (combatant.bonusActionUsed) return false;
      return combatant.currentHp < combatant.maxHp * 0.5;
    },
    execute: (combatant, state) => {
      const level = getCombatantLevel(combatant);
      const healing = rollDice(10) + level;
      const newHp = Math.min(combatant.maxHp, combatant.currentHp + healing);
      return {
        success: true,
        abilityName: 'Second Wind',
        healing,
        message: `${combatant.name} uses Second Wind, healing for ${healing} HP!`,
        newState: { currentHp: newHp, bonusActionUsed: true }
      };
    }
  },

  'Action Surge': {
    name: 'Action Surge',
    class: 'Fighter',
    level: 2,
    actionType: 'free',
    usesPerRest: 'short',
    canUse: (combatant, state) => {
      const cls = getCombatantClass(combatant);
      const level = getCombatantLevel(combatant);
      if (cls.toLowerCase() !== 'fighter' || level < 2) return false;
      return combatant.actionUsed;
    },
    execute: (combatant, state) => {
      return {
        success: true,
        abilityName: 'Action Surge',
        message: `${combatant.name} surges into action, gaining an additional action!`,
        newState: { actionUsed: false }
      };
    }
  },

  'Rage': {
    name: 'Rage',
    class: 'Barbarian',
    level: 1,
    actionType: 'bonus_action',
    usesPerRest: 'long',
    canUse: (combatant, state) => {
      const cls = getCombatantClass(combatant);
      if (cls.toLowerCase() !== 'barbarian') return false;
      if (combatant.bonusActionUsed) return false;
      return !combatant.isRaging;
    },
    execute: (combatant, state) => {
      const level = getCombatantLevel(combatant);
      const rageDamage = level >= 16 ? 4 : level >= 9 ? 3 : 2;
      return {
        success: true,
        abilityName: 'Rage',
        message: `${combatant.name} enters a RAGE! (+${rageDamage} melee damage, resistance to physical)`,
        bonusDamage: `+${rageDamage}`,
        conditionApplied: 'Raging',
        newState: { isRaging: true, rageTurnsRemaining: 10, bonusActionUsed: true }
      };
    }
  },

  'Reckless Attack': {
    name: 'Reckless Attack',
    class: 'Barbarian',
    level: 2,
    actionType: 'free',
    usesPerRest: 'unlimited',
    canUse: (combatant, state) => {
      const cls = getCombatantClass(combatant);
      const level = getCombatantLevel(combatant);
      return cls.toLowerCase() === 'barbarian' && level >= 2;
    },
    execute: (combatant, state) => {
      return {
        success: true,
        abilityName: 'Reckless Attack',
        message: `${combatant.name} attacks recklessly! (advantage on attacks, enemies have advantage)`,
        bonusToHit: 5
      };
    }
  },

  'Sneak Attack': {
    name: 'Sneak Attack',
    class: 'Rogue',
    level: 1,
    actionType: 'free',
    usesPerRest: 'unlimited',
    canUse: (combatant, state, context) => {
      const cls = getCombatantClass(combatant);
      if (cls.toLowerCase() !== 'rogue') return false;
      if (context?.hasDisadvantage) return false;
      return context?.hasAdvantage || context?.hasAdjacentAlly || false;
    },
    execute: (combatant, state, context) => {
      if (context?.hasDisadvantage) {
        return { success: false, abilityName: 'Sneak Attack', message: 'Cannot use Sneak Attack with disadvantage.' };
      }
      if (!context?.hasAdvantage && !context?.hasAdjacentAlly) {
        return { success: false, abilityName: 'Sneak Attack', message: 'Sneak Attack requires advantage or an adjacent ally.' };
      }
      const level = getCombatantLevel(combatant);
      const diceCount = Math.ceil(level / 2);
      return {
        success: true,
        abilityName: 'Sneak Attack',
        bonusDamage: `${diceCount}d6`,
        message: `${combatant.name}'s Sneak Attack deals an extra ${diceCount}d6 damage!`
      };
    }
  },

  'Cunning Action': {
    name: 'Cunning Action',
    class: 'Rogue',
    level: 2,
    actionType: 'bonus_action',
    usesPerRest: 'unlimited',
    canUse: (combatant, state) => {
      const cls = getCombatantClass(combatant);
      const level = getCombatantLevel(combatant);
      return cls.toLowerCase() === 'rogue' && level >= 2 && !combatant.bonusActionUsed;
    },
    execute: (combatant, state) => {
      return {
        success: true,
        abilityName: 'Cunning Action',
        message: `${combatant.name} uses Cunning Action to Dash/Disengage/Hide!`,
        newState: { bonusActionUsed: true }
      };
    }
  },

  'Divine Smite': {
    name: 'Divine Smite',
    class: 'Paladin',
    level: 2,
    actionType: 'free',
    usesPerRest: 'unlimited',
    canUse: (combatant, state) => {
      const cls = getCombatantClass(combatant);
      const level = getCombatantLevel(combatant);
      if (cls.toLowerCase() !== 'paladin' || level < 2) return false;
      return hasSpellSlotAvailable(combatant, 1);
    },
    execute: (combatant, state, context) => {
      const slotLevel = context?.slotLevel || findLowestAvailableSlot(combatant, 1) || 1;
      if (!hasSpellSlotAvailable(combatant, slotLevel)) {
        return { success: false, abilityName: 'Divine Smite', message: 'No spell slots available for Divine Smite.' };
      }
      
      const diceCount = Math.min(2 + (slotLevel - 1), 5);
      const isUndead = context?.targetIsUndead || false;
      const totalDice = isUndead ? Math.min(diceCount + 1, 6) : diceCount;
      
      const newSpellSlots: SpellSlots = { ...combatant.spellSlots };
      if (newSpellSlots[slotLevel]) {
        newSpellSlots[slotLevel] = {
          ...newSpellSlots[slotLevel],
          current: newSpellSlots[slotLevel].current - 1
        };
      }
      
      return {
        success: true,
        abilityName: 'Divine Smite',
        bonusDamage: `${totalDice}d8 radiant`,
        message: `${combatant.name}'s Divine Smite (level ${slotLevel} slot) adds ${totalDice}d8 radiant damage!`,
        newState: { spellSlots: newSpellSlots }
      };
    }
  },

  'Lay on Hands': {
    name: 'Lay on Hands',
    class: 'Paladin',
    level: 1,
    actionType: 'action',
    usesPerRest: 'long',
    canUse: (combatant, state) => {
      const cls = getCombatantClass(combatant);
      if (cls.toLowerCase() !== 'paladin') return false;
      return !combatant.actionUsed;
    },
    execute: (combatant, state, context) => {
      const level = getCombatantLevel(combatant);
      const poolMax = level * 5;
      const amount = context?.healAmount || Math.min(poolMax, 20);
      return {
        success: true,
        abilityName: 'Lay on Hands',
        healing: amount,
        message: `${combatant.name} uses Lay on Hands to heal for ${amount} HP!`,
        newState: { actionUsed: true }
      };
    }
  },

  'Channel Divinity': {
    name: 'Channel Divinity',
    class: 'Cleric',
    level: 2,
    actionType: 'action',
    usesPerRest: 'short',
    canUse: (combatant, state) => {
      const cls = getCombatantClass(combatant);
      const level = getCombatantLevel(combatant);
      return cls.toLowerCase() === 'cleric' && level >= 2 && !combatant.actionUsed;
    },
    execute: (combatant, state) => {
      return {
        success: true,
        abilityName: 'Channel Divinity',
        message: `${combatant.name} invokes their Channel Divinity!`,
        newState: { actionUsed: true }
      };
    }
  },

  'Bardic Inspiration': {
    name: 'Bardic Inspiration',
    class: 'Bard',
    level: 1,
    actionType: 'bonus_action',
    usesPerRest: 'long',
    canUse: (combatant, state) => {
      const cls = getCombatantClass(combatant);
      if (cls.toLowerCase() !== 'bard') return false;
      return !combatant.bonusActionUsed;
    },
    execute: (combatant, state) => {
      const level = getCombatantLevel(combatant);
      const dieSize = level >= 15 ? 12 : level >= 10 ? 10 : level >= 5 ? 8 : 6;
      return {
        success: true,
        abilityName: 'Bardic Inspiration',
        bonusDamage: `1d${dieSize}`,
        message: `${combatant.name} grants Bardic Inspiration (1d${dieSize} bonus)!`,
        newState: { bonusActionUsed: true }
      };
    }
  },

  'Wild Shape': {
    name: 'Wild Shape',
    class: 'Druid',
    level: 2,
    actionType: 'action',
    usesPerRest: 'short',
    canUse: (combatant, state) => {
      const cls = getCombatantClass(combatant);
      const level = getCombatantLevel(combatant);
      return cls.toLowerCase() === 'druid' && level >= 2 && !combatant.actionUsed;
    },
    execute: (combatant, state) => {
      return {
        success: true,
        abilityName: 'Wild Shape',
        message: `${combatant.name} transforms using Wild Shape!`,
        newState: { actionUsed: true }
      };
    }
  },

  'Arcane Recovery': {
    name: 'Arcane Recovery',
    class: 'Wizard',
    level: 1,
    actionType: 'free',
    usesPerRest: 'long',
    canUse: (combatant, state) => {
      const cls = getCombatantClass(combatant);
      return cls.toLowerCase() === 'wizard';
    },
    execute: (combatant, state) => {
      const level = getCombatantLevel(combatant);
      const recoveryLevels = Math.ceil(level / 2);
      return {
        success: true,
        abilityName: 'Arcane Recovery',
        message: `${combatant.name} uses Arcane Recovery to regain spell slots (up to ${recoveryLevels} combined levels)!`
      };
    }
  }
};

export function canUseAbility(
  combatant: Combatant,
  abilityName: string,
  state: CombatState,
  context?: AbilityContext
): boolean {
  const ability = CLASS_ABILITIES[abilityName];
  if (!ability) return false;
  return ability.canUse(combatant, state, context);
}

export function executeAbility(
  combatant: Combatant,
  abilityName: string,
  state: CombatState,
  context?: AbilityContext
): AbilityResult {
  const ability = CLASS_ABILITIES[abilityName];
  if (!ability) {
    return { success: false, abilityName, message: `Unknown ability: ${abilityName}` };
  }
  if (!ability.canUse(combatant, state, context)) {
    return { success: false, abilityName, message: `Cannot use ${abilityName} right now.` };
  }
  return ability.execute(combatant, state, context);
}

export function getAvailableAbilities(
  combatant: Combatant,
  state: CombatState,
  context?: AbilityContext
): string[] {
  return Object.keys(CLASS_ABILITIES).filter(name => 
    canUseAbility(combatant, name, state, context)
  );
}

// ============= ENEMY AI SYSTEM =============

export interface ThreatAssessment {
  targetId: string;
  threatScore: number;
  distance: number;
  reasoning: string;
}

export interface AIDecision {
  moveToPosition?: Position;
  action: 'attack' | 'ability' | 'dash' | 'disengage' | 'dodge';
  targetId?: string;
  abilityName?: string;
  reasoning: string;
}

const ROLE_THREAT_PRIORITY: Record<string, number> = {
  healer: 100,
  controller: 80,
  support: 70,
  striker: 50,
  tank: 20,
};

function getEnemyInt(enemy: Combatant): number {
  return 10;
}

function getEnemyWis(enemy: Combatant): number {
  return 10;
}

function getCombatantRole(combatant: Combatant): string {
  const name = combatant.name.toLowerCase();
  if (name.includes('cleric') || name.includes('healer') || name.includes('priest')) return 'healer';
  if (name.includes('wizard') || name.includes('mage') || name.includes('sorcerer')) return 'controller';
  if (name.includes('bard') || name.includes('support')) return 'support';
  if (name.includes('fighter') || name.includes('paladin') || name.includes('tank')) return 'tank';
  return 'striker';
}

export function assessThreat(
  enemy: Combatant,
  target: Combatant,
  state: CombatState
): ThreatAssessment {
  const intScore = getEnemyInt(enemy);
  const wisScore = getEnemyWis(enemy);
  const distance = hexDistance(enemy.position, target.position);
  const role = getCombatantRole(target);
  
  let threatScore = 0;
  let reasoning = '';
  
  if (intScore < 4) {
    threatScore = 100 - distance * 10;
    reasoning = 'Low INT: Targets nearest enemy';
  } else if (intScore < 8) {
    threatScore = 100 - distance * 5;
    if (target.currentHp < target.maxHp * 0.3) {
      threatScore += 20;
      reasoning = 'Low-med INT: Targets nearest, prefers wounded';
    } else {
      reasoning = 'Low-med INT: Targets nearest enemy';
    }
  } else if (intScore < 12) {
    const rolePriority = ROLE_THREAT_PRIORITY[role] || 50;
    threatScore = rolePriority - distance * 3;
    if (target.concentration) {
      threatScore += 15;
    }
    reasoning = `Med INT: Considers target role (${role})`;
  } else if (intScore < 16) {
    const rolePriority = ROLE_THREAT_PRIORITY[role] || 50;
    const hpPercent = target.currentHp / target.maxHp;
    threatScore = rolePriority + (1 - hpPercent) * 30 - distance * 2;
    if (target.concentration) {
      threatScore += 25;
      reasoning = `High INT: Targets ${role}, breaking concentration`;
    } else if (role === 'healer') {
      threatScore += 20;
      reasoning = 'High INT: Prioritizes healer';
    } else {
      reasoning = `High INT: Strategic target selection (${role})`;
    }
  } else {
    const rolePriority = ROLE_THREAT_PRIORITY[role] || 50;
    const hpPercent = target.currentHp / target.maxHp;
    const lowHpBonus = hpPercent < 0.3 ? 40 : hpPercent < 0.5 ? 20 : 0;
    
    let canReachBonus = 0;
    const distanceFeet = hexToFeet(distance);
    if (distanceFeet <= enemy.speed) {
      canReachBonus = 15;
    }
    
    threatScore = rolePriority + lowHpBonus + canReachBonus - distance * 1.5;
    
    if (target.concentration) {
      threatScore += 30;
    }
    if (target.isUnconscious) {
      threatScore -= 50;
    }
    
    reasoning = `Genius INT (${intScore}): Optimal target analysis`;
  }
  
  if (wisScore >= 12 && target.currentHp < target.maxHp * 0.25) {
    threatScore += 15;
    reasoning += ', finishes wounded';
  }
  
  if (wisScore >= 14 && role === 'healer' && !target.isUnconscious) {
    threatScore += 20;
    reasoning += ', focus healer';
  }
  
  return { targetId: target.id, threatScore, distance, reasoning };
}

export function selectBestTarget(
  enemy: Combatant,
  state: CombatState
): Combatant | null {
  const targets = Array.from(state.combatants.values()).filter(c => 
    c.isActive && (c.type === 'player' || c.type === 'companion')
  );
  
  if (targets.length === 0) return null;
  if (targets.length === 1) return targets[0];
  
  const activeTargets = targets.filter(t => !t.isUnconscious);
  if (activeTargets.length === 0) {
    return targets.reduce((closest, t) =>
      hexDistance(enemy.position, t.position) < hexDistance(enemy.position, closest.position) ? t : closest
    );
  }
  
  const assessments = activeTargets.map(t => assessThreat(enemy, t, state));
  assessments.sort((a, b) => b.threatScore - a.threatScore);
  
  return state.combatants.get(assessments[0].targetId) || null;
}

export function calculateBestMove(
  enemy: Combatant,
  target: Combatant,
  state: CombatState
): Position | null {
  const distance = hexDistance(enemy.position, target.position);
  const distanceFeet = hexToFeet(distance);
  
  const preferredAttack = enemy.attacks[0];
  const preferredRange = preferredAttack ? preferredAttack.range : 5;
  
  if (distanceFeet <= preferredRange) {
    return null;
  }
  
  const maxHexMove = feetToHex(enemy.speed - enemy.movementUsed);
  if (maxHexMove <= 0) return null;
  
  const targetNeighbors = getHexNeighbors(target.position);
  const occupiedPositions = new Set<string>();
  
  state.combatants.forEach(c => {
    if (c.isActive && c.id !== enemy.id) {
      occupiedPositions.add(`${c.position.q},${c.position.r}`);
    }
  });
  
  const validNeighbors = targetNeighbors.filter(pos => 
    !occupiedPositions.has(`${pos.q},${pos.r}`)
  );
  
  if (validNeighbors.length === 0) return null;
  
  let bestPosition: Position | null = null;
  let bestDistance = Infinity;
  
  for (const neighbor of validNeighbors) {
    const distToNeighbor = hexDistance(enemy.position, neighbor);
    if (distToNeighbor <= maxHexMove && distToNeighbor < bestDistance) {
      bestDistance = distToNeighbor;
      bestPosition = neighbor;
    }
  }
  
  if (!bestPosition) {
    const direction = {
      q: Math.sign(target.position.q - enemy.position.q),
      r: Math.sign(target.position.r - enemy.position.r)
    };
    
    const moveToward: Position = {
      q: enemy.position.q + direction.q * maxHexMove,
      r: enemy.position.r + direction.r * maxHexMove
    };
    
    if (!occupiedPositions.has(`${moveToward.q},${moveToward.r}`)) {
      bestPosition = moveToward;
    }
  }
  
  return bestPosition;
}

export function decideTurn(
  enemy: Combatant,
  state: CombatState
): AIDecision {
  if (!enemy.isActive || enemy.isDead) {
    return { action: 'dodge', reasoning: 'Enemy is not active' };
  }
  
  const target = selectBestTarget(enemy, state);
  if (!target) {
    return { action: 'dodge', reasoning: 'No valid targets found' };
  }
  
  const distance = hexDistance(enemy.position, target.position);
  const distanceFeet = hexToFeet(distance);
  
  const preferredAttack = enemy.attacks[0];
  const attackRange = preferredAttack ? preferredAttack.range : 5;
  
  if (distanceFeet <= attackRange) {
    return {
      action: 'attack',
      targetId: target.id,
      reasoning: `Target ${target.name} is in range (${distanceFeet}ft)`
    };
  }
  
  const movePosition = calculateBestMove(enemy, target, state);
  
  if (movePosition) {
    const newDistance = hexDistance(movePosition, target.position);
    const newDistanceFeet = hexToFeet(newDistance);
    
    if (newDistanceFeet <= attackRange) {
      return {
        moveToPosition: movePosition,
        action: 'attack',
        targetId: target.id,
        reasoning: `Moving to attack ${target.name}`
      };
    } else {
      return {
        moveToPosition: movePosition,
        action: 'dash',
        reasoning: `Moving toward ${target.name} (out of attack range)`
      };
    }
  }
  
  return {
    action: 'dash',
    reasoning: `Cannot reach ${target.name} this turn`
  };
}

// ============= COMPANION AI SYSTEM =============

export interface CompanionDecision {
  moveToPosition?: Position;
  action: 'attack' | 'ability' | 'dash' | 'help' | 'dodge';
  bonusAction?: string;
  targetId?: string;
  abilityName?: string;
  reasoning: string;
}

function findAlliesNeedingHealing(state: CombatState): Combatant[] {
  return Array.from(state.combatants.values()).filter(c =>
    c.isActive && (c.type === 'player' || c.type === 'companion') &&
    c.currentHp < c.maxHp * 0.5
  ).sort((a, b) => (a.currentHp / a.maxHp) - (b.currentHp / b.maxHp));
}

function findUnconsciousAllies(state: CombatState): Combatant[] {
  return Array.from(state.combatants.values()).filter(c =>
    (c.type === 'player' || c.type === 'companion') && c.isUnconscious && !c.isDead
  );
}

function findEnemies(state: CombatState): Combatant[] {
  return Array.from(state.combatants.values()).filter(c =>
    c.type === 'enemy' && c.isActive && !c.isDead
  );
}

function findNearestEnemy(companion: Combatant, state: CombatState): Combatant | null {
  const enemies = findEnemies(state);
  if (enemies.length === 0) return null;
  
  return enemies.reduce((nearest, e) =>
    hexDistance(companion.position, e.position) < hexDistance(companion.position, nearest.position) ? e : nearest
  );
}

function findPlayer(state: CombatState): Combatant | null {
  return Array.from(state.combatants.values()).find(c => c.type === 'player') || null;
}

function planHealerTurn(
  companion: Combatant,
  state: CombatState,
  level: number
): CompanionDecision {
  const unconsciousAllies = findUnconsciousAllies(state);
  if (unconsciousAllies.length > 0 && !companion.bonusActionUsed) {
    const target = unconsciousAllies[0];
    const distance = hexToFeet(hexDistance(companion.position, target.position));
    
    if (distance <= 60 && hasSpellSlotAvailable(companion, 1)) {
      return {
        action: 'ability',
        bonusAction: 'Healing Word',
        abilityName: 'Healing Word',
        targetId: target.id,
        reasoning: `Reviving ${target.name} with Healing Word`
      };
    }
  }
  
  const alliesNeedHealing = findAlliesNeedingHealing(state);
  if (alliesNeedHealing.length > 0 && !companion.actionUsed) {
    const target = alliesNeedHealing[0];
    const distance = hexToFeet(hexDistance(companion.position, target.position));
    
    if (distance <= 5 && hasSpellSlotAvailable(companion, 1)) {
      return {
        action: 'ability',
        abilityName: 'Cure Wounds',
        targetId: target.id,
        reasoning: `Healing ${target.name} with Cure Wounds`
      };
    }
  }
  
  const nearestEnemy = findNearestEnemy(companion, state);
  if (nearestEnemy && !companion.actionUsed) {
    const distance = hexToFeet(hexDistance(companion.position, nearestEnemy.position));
    if (distance <= 60) {
      return {
        action: 'attack',
        targetId: nearestEnemy.id,
        reasoning: `Attacking ${nearestEnemy.name} with cantrip`
      };
    }
  }
  
  return {
    action: 'dodge',
    reasoning: 'Holding position and dodging'
  };
}

function planTankTurn(
  companion: Combatant,
  state: CombatState,
  level: number,
  cls: string
): CompanionDecision {
  const enemies = findEnemies(state);
  if (enemies.length === 0) {
    return { action: 'dodge', reasoning: 'No enemies to fight' };
  }
  
  if (cls.toLowerCase() === 'barbarian' && !companion.isRaging && !companion.bonusActionUsed) {
    if (canUseAbility(companion, 'Rage', state)) {
      return {
        action: 'ability',
        bonusAction: 'Rage',
        abilityName: 'Rage',
        reasoning: 'Entering Rage for combat bonus'
      };
    }
  }
  
  if (companion.currentHp < companion.maxHp * 0.4 && !companion.bonusActionUsed) {
    if (cls.toLowerCase() === 'fighter' && canUseAbility(companion, 'Second Wind', state)) {
      return {
        action: 'ability',
        bonusAction: 'Second Wind',
        abilityName: 'Second Wind',
        reasoning: 'Using Second Wind to heal'
      };
    }
  }
  
  const player = findPlayer(state);
  const enemiesNearPlayer = player ? enemies.filter(e => 
    hexDistance(e.position, player.position) <= 2
  ) : [];
  
  let targetEnemy: Combatant | null = null;
  
  if (enemiesNearPlayer.length > 0) {
    targetEnemy = enemiesNearPlayer[0];
  } else {
    targetEnemy = findNearestEnemy(companion, state);
  }
  
  if (!targetEnemy) {
    return { action: 'dodge', reasoning: 'No target available' };
  }
  
  const distance = hexDistance(companion.position, targetEnemy.position);
  const distanceFeet = hexToFeet(distance);
  
  const meleeRange = companion.attacks.find(a => a.type === 'melee')?.range || 5;
  
  if (distanceFeet <= meleeRange) {
    return {
      action: 'attack',
      targetId: targetEnemy.id,
      reasoning: `Attacking ${targetEnemy.name} in melee`
    };
  }
  
  const movePosition = calculateBestMove(companion, targetEnemy, state);
  if (movePosition) {
    const newDistance = hexToFeet(hexDistance(movePosition, targetEnemy.position));
    if (newDistance <= meleeRange) {
      return {
        moveToPosition: movePosition,
        action: 'attack',
        targetId: targetEnemy.id,
        reasoning: `Moving to attack ${targetEnemy.name}`
      };
    }
  }
  
  return {
    moveToPosition: movePosition || undefined,
    action: 'dash',
    reasoning: `Moving toward ${targetEnemy.name}`
  };
}

function planStrikerTurn(
  companion: Combatant,
  state: CombatState,
  level: number,
  cls: string
): CompanionDecision {
  const enemies = findEnemies(state);
  if (enemies.length === 0) {
    return { action: 'dodge', reasoning: 'No enemies to fight' };
  }
  
  const lowHpEnemies = enemies.filter(e => e.currentHp < e.maxHp * 0.3);
  let targetEnemy: Combatant | null = lowHpEnemies.length > 0 
    ? lowHpEnemies[0]
    : findNearestEnemy(companion, state);
  
  if (!targetEnemy) {
    return { action: 'dodge', reasoning: 'No target available' };
  }
  
  const player = findPlayer(state);
  const hasFlankingAlly = player && hexDistance(player.position, targetEnemy.position) <= 1;
  
  if (cls.toLowerCase() === 'rogue') {
    if (!companion.bonusActionUsed && canUseAbility(companion, 'Cunning Action', state)) {
      const distance = hexToFeet(hexDistance(companion.position, targetEnemy.position));
      if (distance > 5) {
        return {
          action: 'ability',
          bonusAction: 'Cunning Action',
          abilityName: 'Cunning Action',
          reasoning: 'Using Cunning Action to Dash for positioning'
        };
      }
    }
  }
  
  const distance = hexDistance(companion.position, targetEnemy.position);
  const distanceFeet = hexToFeet(distance);
  
  const preferredAttack = companion.attacks[0];
  const attackRange = preferredAttack?.range || 5;
  
  if (distanceFeet <= attackRange) {
    return {
      action: 'attack',
      targetId: targetEnemy.id,
      reasoning: `Attacking ${targetEnemy.name}${hasFlankingAlly ? ' with flanking' : ''}`
    };
  }
  
  const movePosition = calculateBestMove(companion, targetEnemy, state);
  if (movePosition) {
    return {
      moveToPosition: movePosition,
      action: 'attack',
      targetId: targetEnemy.id,
      reasoning: `Moving to attack ${targetEnemy.name}`
    };
  }
  
  return {
    action: 'dash',
    reasoning: `Moving toward ${targetEnemy.name}`
  };
}

function planControllerTurn(
  companion: Combatant,
  state: CombatState,
  level: number
): CompanionDecision {
  const enemies = findEnemies(state);
  if (enemies.length === 0) {
    return { action: 'dodge', reasoning: 'No enemies to fight' };
  }
  
  const clusteredEnemies = enemies.filter(e => {
    const nearbyEnemies = enemies.filter(other => 
      other.id !== e.id && hexDistance(e.position, other.position) <= 3
    );
    return nearbyEnemies.length >= 1;
  });
  
  if (clusteredEnemies.length >= 2 && hasSpellSlotAvailable(companion, 1) && !companion.actionUsed) {
    return {
      action: 'ability',
      abilityName: 'Area Spell',
      targetId: clusteredEnemies[0].id,
      reasoning: 'Targeting clustered enemies with area spell'
    };
  }
  
  const nearestEnemy = findNearestEnemy(companion, state);
  if (nearestEnemy) {
    const distance = hexToFeet(hexDistance(companion.position, nearestEnemy.position));
    
    if (distance <= 2 * 5) {
      const retreatPosition = findSafePosition(companion, state);
      if (retreatPosition) {
        return {
          moveToPosition: retreatPosition,
          action: 'attack',
          targetId: nearestEnemy.id,
          reasoning: 'Retreating while attacking'
        };
      }
    }
    
    return {
      action: 'attack',
      targetId: nearestEnemy.id,
      reasoning: `Attacking ${nearestEnemy.name} with spell`
    };
  }
  
  return { action: 'dodge', reasoning: 'Holding position' };
}

function findSafePosition(companion: Combatant, state: CombatState): Position | null {
  const enemies = findEnemies(state);
  const player = findPlayer(state);
  
  if (!player) return null;
  
  const candidates = getHexNeighbors(companion.position);
  const occupiedPositions = new Set<string>();
  
  state.combatants.forEach(c => {
    if (c.isActive && c.id !== companion.id) {
      occupiedPositions.add(`${c.position.q},${c.position.r}`);
    }
  });
  
  const validPositions = candidates.filter(pos => 
    !occupiedPositions.has(`${pos.q},${pos.r}`)
  );
  
  let bestPosition: Position | null = null;
  let bestScore = -Infinity;
  
  for (const pos of validPositions) {
    let score = 0;
    
    const distToPlayer = hexDistance(pos, player.position);
    score += (5 - distToPlayer) * 2;
    
    for (const enemy of enemies) {
      const distToEnemy = hexDistance(pos, enemy.position);
      score += distToEnemy * 3;
    }
    
    if (score > bestScore) {
      bestScore = score;
      bestPosition = pos;
    }
  }
  
  return bestPosition;
}

export function decideCompanionTurn(
  companion: Combatant,
  state: CombatState,
  companionClass: string,
  companionLevel: number
): CompanionDecision {
  if (!companion.isActive || companion.isUnconscious) {
    return { action: 'dodge', reasoning: 'Companion is not active' };
  }
  
  const role = getCombatantRole(companion);
  const cls = companionClass || getCombatantClass(companion);
  const level = companionLevel || getCombatantLevel(companion);
  
  switch (role) {
    case 'healer':
      return planHealerTurn(companion, state, level);
    case 'tank':
      return planTankTurn(companion, state, level, cls);
    case 'striker':
      return planStrikerTurn(companion, state, level, cls);
    case 'controller':
    case 'support':
      return planControllerTurn(companion, state, level);
    default:
      return planStrikerTurn(companion, state, level, cls);
  }
}

// ============= FLANKING UTILITIES =============

export function checkFlanking(
  attackerPos: Position,
  targetPos: Position,
  allies: { position: Position; isActive: boolean }[]
): boolean {
  const neighbors = getHexNeighbors(targetPos);
  const attackerIndex = neighbors.findIndex(n => n.q === attackerPos.q && n.r === attackerPos.r);
  
  if (attackerIndex === -1) return false;
  
  const oppositeIndex = (attackerIndex + 3) % 6;
  const oppositeHex = neighbors[oppositeIndex];
  
  return allies.some(ally => 
    ally.isActive && ally.position.q === oppositeHex.q && ally.position.r === oppositeHex.r
  );
}

export function checkFlankingForPlayer(
  attackerPos: Position,
  targetPos: Position,
  companions: Combatant[],
  playerPos: Position
): boolean {
  const neighbors = getHexNeighbors(targetPos);
  const attackerIndex = neighbors.findIndex(n => n.q === attackerPos.q && n.r === attackerPos.r);
  
  if (attackerIndex === -1) return false;
  
  const oppositeIndex = (attackerIndex + 3) % 6;
  const oppositeHex = neighbors[oppositeIndex];
  
  if (playerPos.q === oppositeHex.q && playerPos.r === oppositeHex.r) {
    return true;
  }
  
  return companions.some(c => 
    c.isActive && c.position.q === oppositeHex.q && c.position.r === oppositeHex.r
  );
}

// ============= EXPORTS =============

export {
  getCombatantLevel,
  getCombatantClass,
  getCombatantRole,
  hasSpellSlotAvailable,
  findLowestAvailableSlot,
  findAlliesNeedingHealing,
  findUnconsciousAllies,
  findEnemies,
  findNearestEnemy,
  findPlayer,
  findSafePosition,
};
