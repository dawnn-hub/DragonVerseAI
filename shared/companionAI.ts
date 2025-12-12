import type { CombatPosition } from './combatAI';
import { hexDistance, getHexNeighbors, checkFlankingForPlayer } from './combatAI';

export interface ClassAbilityResult {
  success: boolean;
  abilityName: string;
  effect: string;
  damage?: string;
  healing?: number;
  targetId?: string;
  resourceUsed?: { name: string; amount: number };
  bonusToHit?: number;
  bonusDamage?: string;
  conditionApplied?: string;
  message: string;
}

export const CLASS_ABILITIES: Record<string, {
  name: string;
  class: string;
  level: number;
  isBonus: boolean;
  isReaction: boolean;
  usesPerRest: 'short' | 'long' | 'unlimited';
  resourceKey: string;
  condition?: (companion: CompanionCombatState) => boolean;
  execute: (companion: CompanionCombatState, context?: AbilityContext) => ClassAbilityResult;
}> = {
  'Second Wind': {
    name: 'Second Wind',
    class: 'Fighter',
    level: 1,
    isBonus: true,
    isReaction: false,
    usesPerRest: 'short',
    resourceKey: 'secondWind',
    condition: (c) => {
      const resource = c.classResources['secondWind'];
      if (typeof resource === 'object' && 'current' in resource) {
        return resource.current > 0 && c.currentHp < c.maxHp * 0.5;
      }
      return false;
    },
    execute: (c) => {
      const healing = Math.floor(Math.random() * 10) + 1 + c.level;
      return {
        success: true,
        abilityName: 'Second Wind',
        effect: 'heal',
        healing,
        resourceUsed: { name: 'secondWind', amount: 1 },
        message: `${c.name} uses Second Wind, healing for ${healing} HP!`
      };
    }
  },
  'Action Surge': {
    name: 'Action Surge',
    class: 'Fighter',
    level: 2,
    isBonus: false,
    isReaction: false,
    usesPerRest: 'short',
    resourceKey: 'actionSurge',
    condition: (c) => {
      const resource = c.classResources['actionSurge'];
      if (typeof resource === 'object' && 'current' in resource) {
        return resource.current > 0 && c.actionUsed;
      }
      return false;
    },
    execute: (c) => ({
      success: true,
      abilityName: 'Action Surge',
      effect: 'extra_action',
      resourceUsed: { name: 'actionSurge', amount: 1 },
      message: `${c.name} surges into action, gaining an additional action!`
    })
  },
  'Rage': {
    name: 'Rage',
    class: 'Barbarian',
    level: 1,
    isBonus: true,
    isReaction: false,
    usesPerRest: 'long',
    resourceKey: 'rageUses',
    condition: (c) => {
      const resource = c.classResources['rageUses'];
      const isRaging = c.classResources['isRaging'];
      if (typeof resource === 'object' && 'current' in resource && typeof isRaging !== 'object') {
        return resource.current > 0 && !isRaging;
      }
      return false;
    },
    execute: (c) => {
      const rageDamage = c.level >= 16 ? 4 : c.level >= 9 ? 3 : 2;
      return {
        success: true,
        abilityName: 'Rage',
        effect: 'buff',
        bonusDamage: `+${rageDamage}`,
        resourceUsed: { name: 'rageUses', amount: 1 },
        conditionApplied: 'Raging',
        message: `${c.name} enters a RAGE! (+${rageDamage} melee damage, resistance to physical)`
      };
    }
  },
  'Reckless Attack': {
    name: 'Reckless Attack',
    class: 'Barbarian',
    level: 2,
    isBonus: false,
    isReaction: false,
    usesPerRest: 'unlimited',
    resourceKey: '',
    condition: (c) => c.class.toLowerCase() === 'barbarian' && c.level >= 2,
    execute: (c) => ({
      success: true,
      abilityName: 'Reckless Attack',
      effect: 'advantage',
      bonusToHit: 5,
      message: `${c.name} attacks recklessly! (advantage on attacks, enemies have advantage against them)`
    })
  },
  'Sneak Attack': {
    name: 'Sneak Attack',
    class: 'Rogue',
    level: 1,
    isBonus: false,
    isReaction: false,
    usesPerRest: 'unlimited',
    resourceKey: 'sneakAttackUsed',
    condition: (c) => {
      const used = c.classResources['sneakAttackUsed'];
      return !used;
    },
    execute: (c, context) => {
      if (context?.hasDisadvantage) {
        return { success: false, abilityName: 'Sneak Attack', effect: 'none', message: 'Cannot use Sneak Attack with disadvantage.' };
      }
      if (!context?.hasAdvantage && !context?.hasAdjacentAlly) {
        return { success: false, abilityName: 'Sneak Attack', effect: 'none', message: 'Sneak Attack requires advantage or an adjacent ally.' };
      }
      const diceCount = Math.ceil(c.level / 2);
      return {
        success: true,
        abilityName: 'Sneak Attack',
        effect: 'bonus_damage',
        bonusDamage: `${diceCount}d6`,
        resourceUsed: { name: 'sneakAttackUsed', amount: 1 },
        message: `${c.name}'s Sneak Attack deals an extra ${diceCount}d6 damage!`
      };
    }
  },
  'Cunning Action': {
    name: 'Cunning Action',
    class: 'Rogue',
    level: 2,
    isBonus: true,
    isReaction: false,
    usesPerRest: 'unlimited',
    resourceKey: '',
    condition: (c) => c.class.toLowerCase() === 'rogue' && c.level >= 2 && !c.bonusActionUsed,
    execute: (c) => ({
      success: true,
      abilityName: 'Cunning Action',
      effect: 'movement',
      message: `${c.name} uses Cunning Action to Dash/Disengage/Hide!`
    })
  },
  'Divine Smite': {
    name: 'Divine Smite',
    class: 'Paladin',
    level: 2,
    isBonus: false,
    isReaction: false,
    usesPerRest: 'unlimited',
    resourceKey: '',
    condition: (c) => {
      return c.class.toLowerCase() === 'paladin' && c.level >= 2 && 
             Object.entries(c.spellSlots).some(([level, slot]) => 
               parseInt(level) >= 1 && typeof slot === 'object' && slot.used < slot.max);
    },
    execute: (c, context) => {
      let slotLevel = context?.slotLevel || 1;
      const availableSlot = Object.entries(c.spellSlots)
        .filter(([level, slot]) => parseInt(level) >= slotLevel && typeof slot === 'object' && slot.used < slot.max)
        .sort((a, b) => parseInt(a[0]) - parseInt(b[0]))[0];
      
      if (!availableSlot) {
        return { success: false, abilityName: 'Divine Smite', effect: 'none', message: 'No spell slots available for Divine Smite.' };
      }
      
      slotLevel = parseInt(availableSlot[0]);
      const diceCount = Math.min(2 + (slotLevel - 1), 5);
      const isUndead = context?.targetIsUndead || false;
      const totalDice = isUndead ? Math.min(diceCount + 1, 6) : diceCount;
      return {
        success: true,
        abilityName: 'Divine Smite',
        effect: 'bonus_damage',
        bonusDamage: `${totalDice}d8 radiant`,
        resourceUsed: { name: `spellSlot_${slotLevel}`, amount: 1 },
        message: `${c.name}'s Divine Smite (${slotLevel}st-level slot) adds ${totalDice}d8 radiant damage!`
      };
    }
  },
  'Lay on Hands': {
    name: 'Lay on Hands',
    class: 'Paladin',
    level: 1,
    isBonus: false,
    isReaction: false,
    usesPerRest: 'long',
    resourceKey: 'layOnHandsPool',
    condition: (c) => {
      const pool = c.classResources['layOnHandsPool'];
      return typeof pool === 'object' && 'current' in pool && pool.current >= 5;
    },
    execute: (c, context) => {
      const amount = context?.healAmount || Math.min(c.level * 5, 20);
      return {
        success: true,
        abilityName: 'Lay on Hands',
        effect: 'heal',
        healing: amount,
        resourceUsed: { name: 'layOnHandsPool', amount },
        message: `${c.name} uses Lay on Hands to heal for ${amount} HP!`
      };
    }
  },
  'Channel Divinity': {
    name: 'Channel Divinity',
    class: 'Cleric',
    level: 2,
    isBonus: false,
    isReaction: false,
    usesPerRest: 'short',
    resourceKey: 'channelDivinity',
    condition: (c) => {
      const resource = c.classResources['channelDivinity'];
      return typeof resource === 'object' && 'current' in resource && resource.current > 0;
    },
    execute: (c) => {
      return {
        success: true,
        abilityName: 'Channel Divinity',
        effect: 'special',
        resourceUsed: { name: 'channelDivinity', amount: 1 },
        message: `${c.name} invokes their Channel Divinity!`
      };
    }
  },
  'Bardic Inspiration': {
    name: 'Bardic Inspiration',
    class: 'Bard',
    level: 1,
    isBonus: true,
    isReaction: false,
    usesPerRest: 'long',
    resourceKey: 'bardicInspiration',
    condition: (c) => {
      const resource = c.classResources['bardicInspiration'];
      return typeof resource === 'object' && 'current' in resource && resource.current > 0;
    },
    execute: (c) => {
      const dieSize = c.level >= 15 ? 12 : c.level >= 10 ? 10 : c.level >= 5 ? 8 : 6;
      return {
        success: true,
        abilityName: 'Bardic Inspiration',
        effect: 'buff',
        bonusDamage: `1d${dieSize}`,
        resourceUsed: { name: 'bardicInspiration', amount: 1 },
        message: `${c.name} grants Bardic Inspiration (1d${dieSize} bonus)!`
      };
    }
  },
  'Wild Shape': {
    name: 'Wild Shape',
    class: 'Druid',
    level: 2,
    isBonus: false,
    isReaction: false,
    usesPerRest: 'short',
    resourceKey: 'wildShape',
    condition: (c) => {
      const resource = c.classResources['wildShape'];
      return typeof resource === 'object' && 'current' in resource && resource.current > 0;
    },
    execute: (c) => ({
      success: true,
      abilityName: 'Wild Shape',
      effect: 'transform',
      resourceUsed: { name: 'wildShape', amount: 1 },
      message: `${c.name} transforms using Wild Shape!`
    })
  }
};

export interface AbilityContext {
  slotLevel?: number;
  targetIsUndead?: boolean;
  healAmount?: number;
  targetId?: string;
  hasAdvantage?: boolean;
  hasAdjacentAlly?: boolean;
  hasDisadvantage?: boolean;
}

export function consumeResource(
  companion: CompanionCombatState,
  result: ClassAbilityResult
): CompanionCombatState {
  if (!result.resourceUsed) return companion;
  
  const { name, amount } = result.resourceUsed;
  const updated = { ...companion };
  
  if (name.startsWith('spellSlot_')) {
    const slotLevel = name.split('_')[1];
    if (updated.spellSlots[slotLevel]) {
      updated.spellSlots = {
        ...updated.spellSlots,
        [slotLevel]: {
          ...updated.spellSlots[slotLevel],
          used: updated.spellSlots[slotLevel].used + amount
        }
      };
    }
  } else if (updated.classResources[name]) {
    const resource = updated.classResources[name];
    if (typeof resource === 'object' && 'current' in resource) {
      updated.classResources = {
        ...updated.classResources,
        [name]: { ...resource, current: Math.max(0, resource.current - amount) }
      };
    }
  }
  
  return updated;
}

export function canUseSneakAttack(
  companion: CompanionCombatState,
  hasAdvantage: boolean,
  hasAdjacentAlly: boolean,
  hasDisadvantage: boolean
): boolean {
  if (companion.class.toLowerCase() !== 'rogue') return false;
  const used = companion.classResources['sneakAttackUsed'];
  if (used) return false;
  if (hasDisadvantage) return false;
  return hasAdvantage || hasAdjacentAlly;
}

export function canUseAbility(
  companion: CompanionCombatState, 
  abilityName: string,
  context?: AbilityContext
): boolean {
  const ability = CLASS_ABILITIES[abilityName];
  if (!ability) return false;
  
  if (ability.class.toLowerCase() !== companion.class.toLowerCase()) return false;
  if (companion.level < ability.level) return false;
  if (ability.isBonus && companion.bonusActionUsed) return false;
  if (ability.isReaction && companion.reactionUsed) return false;
  
  if (ability.condition && !ability.condition(companion)) return false;
  
  if (abilityName === 'Sneak Attack') {
    if (context?.hasDisadvantage) return false;
    if (!context?.hasAdvantage && !context?.hasAdjacentAlly) return false;
  }
  
  return true;
}

export function executeAbility(
  companion: CompanionCombatState,
  abilityName: string,
  context?: AbilityContext
): { result: ClassAbilityResult; updatedCompanion: CompanionCombatState } | null {
  const ability = CLASS_ABILITIES[abilityName];
  if (!ability || !canUseAbility(companion, abilityName, context)) {
    return null;
  }
  
  const result = ability.execute(companion, context);
  if (!result.success) {
    return { result, updatedCompanion: companion };
  }
  
  const updatedCompanion = consumeResource(companion, result);
  return { result, updatedCompanion };
}

export function getAvailableAbilities(companion: CompanionCombatState, context?: AbilityContext): string[] {
  return Object.keys(CLASS_ABILITIES).filter(name => canUseAbility(companion, name, context));
}

export function shouldUseSecondWind(companion: CompanionCombatState): boolean {
  if (companion.class.toLowerCase() !== 'fighter') return false;
  return companion.currentHp < companion.maxHp * 0.4 && canUseAbility(companion, 'Second Wind');
}

export function shouldRage(companion: CompanionCombatState, enemyCount: number): boolean {
  if (companion.class.toLowerCase() !== 'barbarian') return false;
  const isRaging = companion.classResources['isRaging'];
  if (isRaging) return false;
  return enemyCount > 0 && canUseAbility(companion, 'Rage');
}

export function shouldSmite(companion: CompanionCombatState, targetHpPercent: number, isCrit: boolean): boolean {
  if (companion.class.toLowerCase() !== 'paladin') return false;
  if (!canUseAbility(companion, 'Divine Smite')) return false;
  if (isCrit) return true;
  if (targetHpPercent < 0.3) return true;
  return false;
}

export function calculateSneakAttackDamage(level: number): string {
  const diceCount = Math.ceil(level / 2);
  return `${diceCount}d6`;
}

export interface CompanionCombatState {
  id: string;
  name: string;
  class: string;
  level: number;
  role: 'tank' | 'healer' | 'striker' | 'controller' | 'support';
  position: CombatPosition;
  currentHp: number;
  maxHp: number;
  ac: number;
  speed: number;
  movementRemaining: number;
  actionUsed: boolean;
  bonusActionUsed: boolean;
  reactionUsed: boolean;
  isActive: boolean;
  isUnconscious: boolean;
  abilityScores: { str: number; dex: number; con: number; int: number; wis: number; cha: number };
  attacks: { name: string; damage: string; toHit: number; range?: string; properties?: string[] }[];
  spellSlots: Record<string, { used: number; max: number }>;
  preparedSpells: string[];
  knownCantrips: string[];
  concentration?: { spellName: string; spellLevel: number; roundsCast: number };
  classResources: Record<string, { current: number; max: number } | number | { usedThisDay: boolean } | undefined>;
  extraAttacksRemaining: number;
}

export interface PartyTarget {
  id: string;
  type: 'player' | 'companion';
  position: CombatPosition;
  currentHp: number;
  maxHp: number;
  isUnconscious: boolean;
  needsHealing: boolean;
}

export interface EnemyTarget {
  id: string;
  position: CombatPosition;
  currentHp: number;
  maxHp: number;
  ac: number;
  isActive: boolean;
}

export interface CompanionAction {
  type: 'move' | 'attack' | 'spell' | 'ability' | 'dodge' | 'disengage' | 'help' | 'none';
  isBonus?: boolean;
  targetId?: string;
  targetPosition?: CombatPosition;
  spellName?: string;
  spellLevel?: number;
  damage?: string;
  abilityName?: string;
  path?: CombatPosition[];
  movementUsed?: number;
  attack?: { name: string; damage: string; toHit: number };
  message: string;
  hasAdvantage?: boolean;
}

const HEALING_SPELLS: Record<string, { level: number; isBonus: boolean; range: number; healing: string; targets: number }> = {
  'Healing Word': { level: 1, isBonus: true, range: 60, healing: '1d4+WIS', targets: 1 },
  'Cure Wounds': { level: 1, isBonus: false, range: 5, healing: '1d8+WIS', targets: 1 },
  'Mass Healing Word': { level: 3, isBonus: true, range: 60, healing: '1d4+WIS', targets: 6 },
  'Prayer of Healing': { level: 2, isBonus: false, range: 30, healing: '2d8+WIS', targets: 6 },
  'Heal': { level: 6, isBonus: false, range: 60, healing: '70', targets: 1 },
};

const CONCENTRATION_BUFF_SPELLS = [
  'Bless', 'Shield of Faith', 'Spirit Guardians', 'Spiritual Weapon',
  "Hunter's Mark", 'Hex', 'Faerie Fire', 'Entangle'
];

const DAMAGE_SPELLS: Record<string, { level: number; isBonus: boolean; range: number; damage: string; isCantrip: boolean }> = {
  'Sacred Flame': { level: 0, isBonus: false, range: 60, damage: '1d8', isCantrip: true },
  'Toll the Dead': { level: 0, isBonus: false, range: 60, damage: '1d8', isCantrip: true },
  'Guiding Bolt': { level: 1, isBonus: false, range: 120, damage: '4d6', isCantrip: false },
  'Fire Bolt': { level: 0, isBonus: false, range: 120, damage: '1d10', isCantrip: true },
  'Eldritch Blast': { level: 0, isBonus: false, range: 120, damage: '1d10', isCantrip: true },
  'Vicious Mockery': { level: 0, isBonus: false, range: 60, damage: '1d4', isCantrip: true },
  'Produce Flame': { level: 0, isBonus: false, range: 30, damage: '1d8', isCantrip: true },
};

function getAbilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

function hasSpellSlotAvailable(companion: CompanionCombatState, level: number): boolean {
  for (let l = level; l <= 9; l++) {
    const slot = companion.spellSlots[l.toString()];
    if (slot && slot.used < slot.max) {
      return true;
    }
  }
  return false;
}

function findLowestAvailableSlot(companion: CompanionCombatState, minLevel: number): number | null {
  for (let l = minLevel; l <= 9; l++) {
    const slot = companion.spellSlots[l.toString()];
    if (slot && slot.used < slot.max) {
      return l;
    }
  }
  return null;
}

export function planHealerTurn(
  companion: CompanionCombatState,
  partyMembers: PartyTarget[],
  enemies: EnemyTarget[],
  playerPos: CombatPosition
): CompanionAction[] {
  const actions: CompanionAction[] = [];
  const wisMod = getAbilityMod(companion.abilityScores.wis);
  
  const alliesAtZeroHp = partyMembers.filter(p => p.isUnconscious && p.currentHp <= 0);
  const alliesNeedingHealing = partyMembers.filter(p => p.needsHealing && !p.isUnconscious);
  
  if (alliesAtZeroHp.length > 0 && !companion.bonusActionUsed) {
    const hasHealingWord = companion.preparedSpells.includes('Healing Word');
    if (hasHealingWord && hasSpellSlotAvailable(companion, 1)) {
      const slotLevel = findLowestAvailableSlot(companion, 1);
      if (slotLevel) {
        const target = alliesAtZeroHp[0];
        const distance = hexDistance(companion.position, target.position) * 5;
        
        if (distance <= 60) {
          actions.push({
            type: 'spell',
            isBonus: true,
            targetId: target.id,
            targetPosition: target.position,
            spellName: 'Healing Word',
            spellLevel: slotLevel,
            message: `${companion.name} casts Healing Word on ${target.type === 'player' ? 'you' : target.id} to revive them!`
          });
        }
      }
    }
  }
  
  if (!companion.concentration && !companion.actionUsed) {
    if (companion.preparedSpells.includes('Spirit Guardians') && hasSpellSlotAvailable(companion, 3)) {
      const slotLevel = findLowestAvailableSlot(companion, 3);
      if (slotLevel) {
        actions.push({
          type: 'spell',
          isBonus: false,
          spellName: 'Spirit Guardians',
          spellLevel: slotLevel,
          message: `${companion.name} casts Spirit Guardians! Radiant spirits swirl around them.`
        });
        return actions;
      }
    }
    
    if (companion.preparedSpells.includes('Bless') && hasSpellSlotAvailable(companion, 1)) {
      const slotLevel = findLowestAvailableSlot(companion, 1);
      if (slotLevel) {
        actions.push({
          type: 'spell',
          isBonus: false,
          spellName: 'Bless',
          spellLevel: slotLevel,
          message: `${companion.name} casts Bless on the party!`
        });
        return actions;
      }
    }
  }
  
  if (!companion.actionUsed) {
    const activeEnemies = enemies.filter(e => e.isActive);
    if (activeEnemies.length > 0) {
      const nearestEnemy = activeEnemies.reduce((closest, e) => 
        hexDistance(companion.position, e.position) < hexDistance(companion.position, closest.position) ? e : closest
      );
      
      const hasCantrip = companion.knownCantrips.some(c => DAMAGE_SPELLS[c]);
      if (hasCantrip) {
        const cantrip = companion.knownCantrips.find(c => DAMAGE_SPELLS[c]);
        if (cantrip) {
          const spellData = DAMAGE_SPELLS[cantrip];
          const distanceFeet = hexDistance(companion.position, nearestEnemy.position) * 5;
          
          if (distanceFeet <= spellData.range) {
            actions.push({
              type: 'spell',
              isBonus: false,
              targetId: nearestEnemy.id,
              targetPosition: nearestEnemy.position,
              spellName: cantrip,
              spellLevel: 0,
              damage: spellData.damage,
              message: `${companion.name} casts ${cantrip} at the enemy!`
            });
          }
        }
      }
    }
  }
  
  if (actions.length === 0) {
    const activeEnemies = enemies.filter(e => e.isActive);
    if (activeEnemies.length > 0) {
      const distanceToNearestEnemy = Math.min(...activeEnemies.map(e => hexDistance(companion.position, e.position)));
      
      if (distanceToNearestEnemy <= 2 && companion.movementRemaining >= 10) {
        const safestPosition = findSafePosition(companion, activeEnemies, partyMembers);
        if (safestPosition) {
          const moveDist = hexDistance(companion.position, safestPosition) * 5;
          actions.push({
            type: 'move',
            targetPosition: safestPosition,
            movementUsed: moveDist,
            message: `${companion.name} moves to a safer position.`
          });
        }
      }
    }
  }
  
  if (actions.length === 0) {
    actions.push({ type: 'none', message: `${companion.name} holds position.` });
  }
  
  return actions;
}

export function planTankTurn(
  companion: CompanionCombatState,
  partyMembers: PartyTarget[],
  enemies: EnemyTarget[],
  playerPos: CombatPosition
): CompanionAction[] {
  const actions: CompanionAction[] = [];
  const strMod = getAbilityMod(companion.abilityScores.str);
  const dexMod = getAbilityMod(companion.abilityScores.dex);
  
  const activeEnemies = enemies.filter(e => e.isActive);
  if (activeEnemies.length === 0) {
    return [{ type: 'none', message: `${companion.name} sees no threats.` }];
  }
  
  const nearestEnemy = activeEnemies.reduce((closest, e) => 
    hexDistance(companion.position, e.position) < hexDistance(companion.position, closest.position) ? e : closest
  );
  
  const distanceToEnemy = hexDistance(companion.position, nearestEnemy.position);
  const distanceFeet = distanceToEnemy * 5;
  
  if (distanceToEnemy > 1 && companion.movementRemaining >= 5) {
    const neighbors = getHexNeighbors(nearestEnemy.position.q, nearestEnemy.position.r);
    const freeNeighbors = neighbors.filter(n => {
      const occupied = enemies.some(e => e.position.q === n.q && e.position.r === n.r) ||
                       partyMembers.some(p => p.position.q === n.q && p.position.r === n.r);
      return !occupied;
    });
    
    if (freeNeighbors.length > 0) {
      const targetPos = freeNeighbors.reduce((closest, pos) => 
        hexDistance(companion.position, pos) < hexDistance(companion.position, closest) ? pos : closest
      );
      const moveDist = hexDistance(companion.position, targetPos) * 5;
      
      if (moveDist <= companion.movementRemaining) {
        actions.push({
          type: 'move',
          targetPosition: targetPos,
          movementUsed: moveDist,
          message: `${companion.name} charges toward the enemy!`
        });
      }
    }
  }
  
  if (!companion.actionUsed && companion.attacks.length > 0) {
    const weapon = companion.attacks.find(a => a.range === '5 ft' || !a.range?.includes('/'));
    if (weapon) {
      const enemiesInMelee = activeEnemies.filter(e => hexDistance(companion.position, e.position) <= 1);
      
      if (enemiesInMelee.length > 0) {
        const target = enemiesInMelee[0];
        const isFlanking = checkFlankingForPlayer(
          companion.position,
          target.position,
          partyMembers.filter(p => p.type === 'companion').map(p => ({ position: p.position, isActive: true })),
          playerPos
        );
        
        // extraAttacksRemaining should be 1+ at turn start (1 = base attack)
        // If somehow it's 0, still allow 1 attack (base attack)
        const numAttacks = companion.extraAttacksRemaining > 0 ? companion.extraAttacksRemaining : 1;
        actions.push({
          type: 'attack',
          isBonus: false,
          targetId: target.id,
          targetPosition: target.position,
          attack: weapon,
          hasAdvantage: isFlanking,
          message: isFlanking 
            ? `${companion.name} attacks with advantage (flanking)!`
            : `${companion.name} attacks with ${weapon.name}!`
        });
        // Add extra attacks if multiattack
        for (let i = 1; i < numAttacks; i++) {
          actions.push({
            type: 'attack',
            isBonus: false,
            targetId: target.id,
            targetPosition: target.position,
            attack: weapon,
            hasAdvantage: isFlanking,
            message: `${companion.name} strikes again!`
          });
        }
      }
    }
  }
  
  if (actions.length === 0) {
    actions.push({ type: 'none', message: `${companion.name} stands ready.` });
  }
  
  return actions;
}

export function planStrikerTurn(
  companion: CompanionCombatState,
  partyMembers: PartyTarget[],
  enemies: EnemyTarget[],
  playerPos: CombatPosition
): CompanionAction[] {
  const actions: CompanionAction[] = [];
  
  const activeEnemies = enemies.filter(e => e.isActive);
  if (activeEnemies.length === 0) {
    return [{ type: 'none', message: `${companion.name} sees no threats.` }];
  }
  
  const lowestHpEnemy = activeEnemies.reduce((lowest, e) => 
    e.currentHp < lowest.currentHp ? e : lowest
  );
  
  const distToTarget = hexDistance(companion.position, lowestHpEnemy.position);
  const classLower = companion.class.toLowerCase();
  
  if (classLower === 'rogue') {
    const rangedWeapon = companion.attacks.find(a => a.range && a.range.includes('/'));
    const meleeWeapon = companion.attacks.find(a => a.range === '5 ft' || !a.range?.includes('/'));
    
    const adjacentAllies = partyMembers.filter(p => 
      !p.isUnconscious && hexDistance(lowestHpEnemy.position, p.position) <= 1
    );
    const hasSneakAttack = adjacentAllies.length > 0;
    
    // Rogue movement: move into melee range if there's an ally adjacent to enemy (for sneak attack)
    if (distToTarget > 1 && companion.movementRemaining >= 5) {
      const neighbors = getHexNeighbors(lowestHpEnemy.position.q, lowestHpEnemy.position.r);
      const freeNeighbors = neighbors.filter(n => {
        const occupied = enemies.some(e => e.position.q === n.q && e.position.r === n.r) ||
                        partyMembers.some(p => p.position.q === n.q && p.position.r === n.r);
        return !occupied;
      });
      
      if (freeNeighbors.length > 0) {
        const targetPos = freeNeighbors.reduce((closest, pos) => 
          hexDistance(companion.position, pos) < hexDistance(companion.position, closest) ? pos : closest
        );
        const moveDist = hexDistance(companion.position, targetPos) * 5;
        
        if (moveDist <= companion.movementRemaining) {
          actions.push({
            type: 'move',
            targetPosition: targetPos,
            movementUsed: moveDist,
            message: `${companion.name} sneaks into position!`
          });
        }
      }
    }
    
    // Calculate new distance after potential movement
    const newRogueDist = actions.length > 0 && actions[0].type === 'move' && actions[0].targetPosition
      ? hexDistance(actions[0].targetPosition, lowestHpEnemy.position)
      : distToTarget;
    const hasFlankAfterMove = adjacentAllies.length > 0 || newRogueDist <= 1;
    
    if (newRogueDist <= 1 && meleeWeapon && !companion.actionUsed) {
      actions.push({
        type: 'attack',
        targetId: lowestHpEnemy.id,
        targetPosition: lowestHpEnemy.position,
        attack: meleeWeapon,
        hasAdvantage: hasFlankAfterMove,
        message: hasFlankAfterMove 
          ? `${companion.name} strikes with Sneak Attack!`
          : `${companion.name} attacks with ${meleeWeapon.name}!`
      });
    } else if (rangedWeapon && !companion.actionUsed && newRogueDist > 1) {
      const rangeMatch = rangedWeapon.range?.match(/(\d+)/);
      const normalRange = rangeMatch ? parseInt(rangeMatch[1]) : 80;
      const distFeet = newRogueDist * 5;
      
      if (distFeet <= normalRange) {
        actions.push({
          type: 'attack',
          targetId: lowestHpEnemy.id,
          targetPosition: lowestHpEnemy.position,
          attack: rangedWeapon,
          hasAdvantage: hasSneakAttack,
          message: hasSneakAttack 
            ? `${companion.name} fires with Sneak Attack!`
            : `${companion.name} fires ${rangedWeapon.name}!`
        });
      }
    }
  } else {
    const weapon = companion.attacks[0];
    if (weapon && !companion.actionUsed) {
      const isRanged = weapon.range && weapon.range.includes('/');
      
      if (!isRanged && distToTarget > 1) {
        const neighbors = getHexNeighbors(lowestHpEnemy.position.q, lowestHpEnemy.position.r);
        const freeNeighbors = neighbors.filter(n => {
          const occupied = enemies.some(e => e.position.q === n.q && e.position.r === n.r) ||
                          partyMembers.some(p => p.position.q === n.q && p.position.r === n.r);
          return !occupied;
        });
        
        if (freeNeighbors.length > 0 && companion.movementRemaining >= 5) {
          const targetPos = freeNeighbors[0];
          const moveDist = hexDistance(companion.position, targetPos) * 5;
          
          if (moveDist <= companion.movementRemaining) {
            actions.push({
              type: 'move',
              targetPosition: targetPos,
              movementUsed: moveDist,
              message: `${companion.name} moves to attack!`
            });
          }
        }
      }
      
      const newDist = actions.length > 0 && actions[0].type === 'move' && actions[0].targetPosition
        ? hexDistance(actions[0].targetPosition, lowestHpEnemy.position)
        : distToTarget;
      
      if (newDist <= 1 || (isRanged && newDist * 5 <= 80)) {
        // extraAttacksRemaining should be 1+ at turn start (1 = base attack)
        const numAttacks = companion.extraAttacksRemaining > 0 ? companion.extraAttacksRemaining : 1;
        actions.push({
          type: 'attack',
          targetId: lowestHpEnemy.id,
          targetPosition: lowestHpEnemy.position,
          attack: weapon,
          message: `${companion.name} attacks with ${weapon.name}!`
        });
        // Add extra attacks if multiattack
        for (let i = 1; i < numAttacks; i++) {
          actions.push({
            type: 'attack',
            targetId: lowestHpEnemy.id,
            targetPosition: lowestHpEnemy.position,
            attack: weapon,
            message: `${companion.name} strikes again!`
          });
        }
      }
    }
  }
  
  if (actions.length === 0) {
    actions.push({ type: 'none', message: `${companion.name} looks for an opening.` });
  }
  
  return actions;
}

export function planControllerTurn(
  companion: CompanionCombatState,
  partyMembers: PartyTarget[],
  enemies: EnemyTarget[],
  playerPos: CombatPosition
): CompanionAction[] {
  const actions: CompanionAction[] = [];
  
  const activeEnemies = enemies.filter(e => e.isActive);
  if (activeEnemies.length === 0) {
    return [{ type: 'none', message: `${companion.name} sees no threats.` }];
  }
  
  if (!companion.concentration && !companion.actionUsed) {
    const aoeSpells = ['Fireball', 'Web', 'Entangle', 'Spike Growth', 'Hypnotic Pattern'];
    const hasAoe = companion.preparedSpells.some(s => aoeSpells.includes(s));
    
    if (hasAoe && activeEnemies.length >= 2) {
      const aoeSpell = companion.preparedSpells.find(s => aoeSpells.includes(s));
      if (aoeSpell) {
        const spellLevel = aoeSpell === 'Fireball' ? 3 : aoeSpell === 'Web' ? 2 : 1;
        if (hasSpellSlotAvailable(companion, spellLevel)) {
          const slot = findLowestAvailableSlot(companion, spellLevel);
          if (slot) {
            const centerEnemy = activeEnemies[0];
            actions.push({
              type: 'spell',
              spellName: aoeSpell,
              spellLevel: slot,
              targetPosition: centerEnemy.position,
              message: `${companion.name} casts ${aoeSpell}!`
            });
            return actions;
          }
        }
      }
    }
  }
  
  if (!companion.actionUsed) {
    const cantrip = companion.knownCantrips.find(c => DAMAGE_SPELLS[c]);
    if (cantrip) {
      const spellData = DAMAGE_SPELLS[cantrip];
      const nearestEnemy = activeEnemies[0];
      actions.push({
        type: 'spell',
        spellName: cantrip,
        spellLevel: 0,
        targetId: nearestEnemy.id,
        targetPosition: nearestEnemy.position,
        damage: spellData.damage,
        message: `${companion.name} casts ${cantrip}!`
      });
    }
  }
  
  if (actions.length === 0) {
    actions.push({ type: 'none', message: `${companion.name} maintains focus.` });
  }
  
  return actions;
}

export function planCompanionTurn(
  companion: CompanionCombatState,
  partyMembers: PartyTarget[],
  enemies: EnemyTarget[],
  playerPos: CombatPosition
): CompanionAction[] {
  switch (companion.role) {
    case 'healer':
      return planHealerTurn(companion, partyMembers, enemies, playerPos);
    case 'tank':
      return planTankTurn(companion, partyMembers, enemies, playerPos);
    case 'striker':
      return planStrikerTurn(companion, partyMembers, enemies, playerPos);
    case 'controller':
      return planControllerTurn(companion, partyMembers, enemies, playerPos);
    case 'support':
      return planHealerTurn(companion, partyMembers, enemies, playerPos);
    default:
      return planStrikerTurn(companion, partyMembers, enemies, playerPos);
  }
}

function findSafePosition(
  companion: CompanionCombatState,
  enemies: EnemyTarget[],
  allies: PartyTarget[]
): CombatPosition | null {
  const neighbors = getHexNeighbors(companion.position.q, companion.position.r);
  
  const scoredPositions = neighbors.map(pos => {
    const isOccupied = enemies.some(e => e.position.q === pos.q && e.position.r === pos.r) ||
                       allies.some(a => a.position.q === pos.q && a.position.r === pos.r);
    if (isOccupied) return null;
    
    const minEnemyDist = Math.min(...enemies.filter(e => e.isActive).map(e => hexDistance(pos, e.position)));
    const avgAllyDist = allies.filter(a => !a.isUnconscious).reduce((sum, a) => sum + hexDistance(pos, a.position), 0) / Math.max(allies.length, 1);
    
    const score = minEnemyDist * 2 - avgAllyDist;
    return { pos, score };
  }).filter((p): p is { pos: CombatPosition; score: number } => p !== null);
  
  if (scoredPositions.length === 0) return null;
  
  scoredPositions.sort((a, b) => b.score - a.score);
  return scoredPositions[0].pos;
}
