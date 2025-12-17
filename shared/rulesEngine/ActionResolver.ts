/**
 * ActionResolver.ts - D&D 5E Rules Engine for Action Resolution
 * 
 * Single source of truth for:
 * - Attack resolution (melee, ranged, with advantage/disadvantage)
 * - Spell casting (damage, healing, saves, conditions)
 * - Ability usage (class features, racial traits)
 * 
 * All logic follows D&D 5E PHB rules.
 * 
 * Design: Dice can be injected for deterministic testing/replays.
 * When rolls are not provided, uses random generation.
 */

import type { AbilityType, SpellTargetType } from '../targetingSystem';

export interface DiceRoll {
  die: string;
  count: number;
  modifier: number;
  result: number;
  rolls: number[];
  isCritical?: boolean;
}

export interface ActionResult {
  success: boolean;
  type: 'attack' | 'spell' | 'ability' | 'save';
  message: string;
  damage?: number;
  damageType?: string;
  healing?: number;
  targetId: string;
  sourceId: string;
  rolls: DiceRoll[];
  isCritical?: boolean;
  isMiss?: boolean;
  conditionApplied?: string;
  conditionRemoved?: string;
  saveMade?: boolean;
  effects?: ActionEffect[];
}

export interface InjectedRolls {
  attackRoll?: number;
  damageRolls?: number[];
  bonusDamageRolls?: number[];
  sneakAttackRolls?: number[];
  smiteRolls?: number[];
  saveRoll?: number;
}

export interface ActionEffect {
  type: 'damage' | 'healing' | 'condition' | 'movement' | 'resource';
  targetId: string;
  value?: number;
  condition?: string;
  duration?: number;
}

export interface AttackParams {
  attackerId: string;
  attackerName: string;
  targetId: string;
  targetAc: number;
  toHit: number;
  damage: string;
  damageType: string;
  weaponName: string;
  isRanged: boolean;
  advantage?: boolean;
  disadvantage?: boolean;
  critRange?: number;
  bonusDamage?: string;
  sneakAttackDamage?: string;
  divineSmiteDamage?: string;
  injectedRolls?: InjectedRolls;
}

export interface SpellParams {
  casterId: string;
  casterName: string;
  targetIds: string[];
  spellName: string;
  spellLevel: number;
  slotLevel: number;
  spellDc: number;
  spellAttackBonus: number;
  abilityMod: number;
  damage?: string;
  damageType?: string;
  healing?: string;
  savingThrow?: AbilityType;
  halfOnSave?: boolean;
  aoeRadius?: number;
  targetType: SpellTargetType;
  concentration?: boolean;
  duration?: number;
  condition?: string;
  autoHit?: boolean; // Spell automatically hits (e.g., Magic Missile) - no attack roll
  attackType?: 'melee' | 'ranged' | 'none'; // Type of attack roll if needed
  injectedRolls?: InjectedRolls[];
}

export type AbilityTargetRequirement = 'self' | 'ally_required' | 'enemy_required' | 'any_required' | 'optional';

export interface AbilityParams {
  userId: string;
  userName: string;
  targetId?: string;
  abilityName: string;
  effect: AbilityEffect;
  targetRequirement?: AbilityTargetRequirement;
  injectedRolls?: InjectedRolls;
}

export type AbilityEffect = 
  | { type: 'healing'; value: string }
  | { type: 'temp_hp'; value: number }
  | { type: 'condition'; condition: string; duration: number }
  | { type: 'damage_bonus'; value: string; duration: number }
  | { type: 'ac_bonus'; value: number; duration: number }
  | { type: 'advantage'; on: 'attacks' | 'saves' | 'checks'; duration: number }
  | { type: 'resistance'; damageType: string; duration: number };

function rollDie(sides: number): number {
  return Math.floor(Math.random() * sides) + 1;
}

function rollDice(diceStr: string): DiceRoll {
  const match = diceStr.match(/(\d+)?d(\d+)(?:\s*([+-])\s*(\d+))?/i);
  if (!match) {
    const flat = parseInt(diceStr) || 0;
    return { die: diceStr, count: 0, modifier: flat, result: flat, rolls: [] };
  }

  const count = parseInt(match[1]) || 1;
  const sides = parseInt(match[2]);
  const sign = match[3] === '-' ? -1 : 1;
  const modifier = (parseInt(match[4]) || 0) * sign;

  const rolls: number[] = [];
  for (let i = 0; i < count; i++) {
    rolls.push(rollDie(sides));
  }

  const total = rolls.reduce((a, b) => a + b, 0) + modifier;
  return {
    die: `${count}d${sides}`,
    count,
    modifier,
    result: Math.max(0, total),
    rolls
  };
}

function rollDiceCritical(diceStr: string): DiceRoll {
  const match = diceStr.match(/(\d+)?d(\d+)(?:\s*([+-])\s*(\d+))?/i);
  if (!match) {
    const flat = parseInt(diceStr) || 0;
    return { die: diceStr, count: 0, modifier: flat, result: flat, rolls: [], isCritical: true };
  }

  const count = parseInt(match[1]) || 1;
  const sides = parseInt(match[2]);
  const sign = match[3] === '-' ? -1 : 1;
  const modifier = (parseInt(match[4]) || 0) * sign;

  const rolls: number[] = [];
  for (let i = 0; i < count * 2; i++) {
    rolls.push(rollDie(sides));
  }

  const total = rolls.reduce((a, b) => a + b, 0) + modifier;
  return {
    die: `${count * 2}d${sides}`,
    count: count * 2,
    modifier,
    result: Math.max(1, total),
    rolls,
    isCritical: true
  };
}

function rollD20WithAdvantage(
  advantage: boolean, 
  disadvantage: boolean,
  injectedRoll?: number
): { roll: number; roll1: number; roll2: number; hadAdvantage: boolean; hadDisadvantage: boolean } {
  if (injectedRoll !== undefined) {
    return { roll: injectedRoll, roll1: injectedRoll, roll2: 0, hadAdvantage: false, hadDisadvantage: false };
  }
  
  const roll1 = rollDie(20);
  const roll2 = rollDie(20);

  if (advantage && !disadvantage) {
    return { roll: Math.max(roll1, roll2), roll1, roll2, hadAdvantage: true, hadDisadvantage: false };
  } else if (disadvantage && !advantage) {
    return { roll: Math.min(roll1, roll2), roll1, roll2, hadAdvantage: false, hadDisadvantage: true };
  } else {
    return { roll: roll1, roll1, roll2: 0, hadAdvantage: false, hadDisadvantage: false };
  }
}

function rollDiceWithInjection(diceStr: string, injectedRolls?: number[], isCritical?: boolean): DiceRoll {
  const match = diceStr.match(/(\d+)?d(\d+)(?:\s*([+-])\s*(\d+))?/i);
  if (!match) {
    const flat = parseInt(diceStr) || 0;
    return { die: diceStr, count: 0, modifier: flat, result: flat, rolls: [], isCritical };
  }

  const count = parseInt(match[1]) || 1;
  const sides = parseInt(match[2]);
  const sign = match[3] === '-' ? -1 : 1;
  const modifier = (parseInt(match[4]) || 0) * sign;
  const diceCount = isCritical ? count * 2 : count;

  let rolls: number[];
  if (injectedRolls && injectedRolls.length >= diceCount) {
    rolls = injectedRolls.slice(0, diceCount);
  } else {
    rolls = [];
    for (let i = 0; i < diceCount; i++) {
      rolls.push(rollDie(sides));
    }
  }

  const total = rolls.reduce((a, b) => a + b, 0) + modifier;
  return {
    die: `${diceCount}d${sides}`,
    count: diceCount,
    modifier,
    result: Math.max(isCritical ? 1 : 0, total),
    rolls,
    isCritical
  };
}

export function resolveAttack(params: AttackParams): ActionResult {
  const { roll, roll1, roll2, hadAdvantage, hadDisadvantage } = rollD20WithAdvantage(
    params.advantage || false,
    params.disadvantage || false,
    params.injectedRolls?.attackRoll
  );

  const critRange = params.critRange || 20;
  const isCritical = roll >= critRange;
  const isCriticalMiss = roll === 1;
  
  const totalToHit = roll + params.toHit;
  const hits = !isCriticalMiss && (isCritical || totalToHit >= params.targetAc);

  const rolls: DiceRoll[] = [{
    die: 'd20',
    count: 1,
    modifier: params.toHit,
    result: totalToHit,
    rolls: hadAdvantage || hadDisadvantage ? [roll1, roll2] : [roll],
    isCritical
  }];

  if (!hits) {
    const missReason = isCriticalMiss ? 'Critical miss!' : `Rolled ${totalToHit} vs AC ${params.targetAc}`;
    return {
      success: false,
      type: 'attack',
      message: `${params.attackerName} attacks with ${params.weaponName} and misses! ${missReason}`,
      targetId: params.targetId,
      sourceId: params.attackerId,
      rolls,
      isMiss: true
    };
  }

  const damageRoll = rollDiceWithInjection(params.damage, params.injectedRolls?.damageRolls, isCritical);
  rolls.push(damageRoll);

  let totalDamage = damageRoll.result;
  
  if (params.bonusDamage) {
    const bonusRoll = rollDiceWithInjection(params.bonusDamage, params.injectedRolls?.bonusDamageRolls, isCritical);
    rolls.push(bonusRoll);
    totalDamage += bonusRoll.result;
  }

  if (params.sneakAttackDamage) {
    const sneakRoll = rollDiceWithInjection(params.sneakAttackDamage, params.injectedRolls?.sneakAttackRolls, isCritical);
    rolls.push(sneakRoll);
    totalDamage += sneakRoll.result;
  }

  if (params.divineSmiteDamage) {
    const smiteRoll = rollDiceWithInjection(params.divineSmiteDamage, params.injectedRolls?.smiteRolls, isCritical);
    rolls.push(smiteRoll);
    totalDamage += smiteRoll.result;
  }

  const critText = isCritical ? 'CRITICAL HIT! ' : '';
  return {
    success: true,
    type: 'attack',
    message: `${critText}${params.attackerName} hits with ${params.weaponName} for ${totalDamage} ${params.damageType} damage!`,
    damage: totalDamage,
    damageType: params.damageType,
    targetId: params.targetId,
    sourceId: params.attackerId,
    rolls,
    isCritical,
    effects: [{
      type: 'damage',
      targetId: params.targetId,
      value: totalDamage
    }]
  };
}

export function resolveSpell(params: SpellParams, targetAcMap?: Map<string, number>, targetSaveModMap?: Map<string, number>): ActionResult[] {
  const results: ActionResult[] = [];
  const injectedRolls = params.injectedRolls || [];

  for (let i = 0; i < params.targetIds.length; i++) {
    const targetId = params.targetIds[i];
    const targetInjected = injectedRolls[i];
    
    if (params.healing) {
      const healRoll = rollDiceWithInjection(params.healing, targetInjected?.damageRolls);
      const healing = Math.max(1, healRoll.result + params.abilityMod);

      results.push({
        success: true,
        type: 'spell',
        message: `${params.casterName} casts ${params.spellName} on ${targetId}, healing for ${healing} HP!`,
        healing,
        targetId,
        sourceId: params.casterId,
        rolls: [healRoll],
        effects: [{
          type: 'healing',
          targetId,
          value: healing
        }]
      });
      continue;
    }

    if (params.savingThrow && params.damage) {
      const saveMod = targetSaveModMap?.get(targetId) || 0;
      const saveRoll = targetInjected?.saveRoll ?? rollDie(20);
      const saveTotal = saveRoll + saveMod;
      const saveMade = saveTotal >= params.spellDc;

      const damageRoll = rollDiceWithInjection(params.damage, targetInjected?.damageRolls);
      let damage = damageRoll.result;
      
      if (saveMade && params.halfOnSave) {
        damage = Math.floor(damage / 2);
      } else if (saveMade) {
        damage = 0;
      }

      const saveText = saveMade ? 
        (params.halfOnSave ? `saves for half damage (${saveTotal} vs DC ${params.spellDc})` : `saves and takes no damage`) :
        `fails the save (${saveTotal} vs DC ${params.spellDc})`;

      results.push({
        success: true,
        type: 'spell',
        message: `${params.casterName} casts ${params.spellName}! Target ${saveText}. ${damage > 0 ? `Takes ${damage} ${params.damageType || 'magical'} damage!` : ''}`,
        damage: damage > 0 ? damage : undefined,
        damageType: params.damageType,
        targetId,
        sourceId: params.casterId,
        rolls: [{ die: 'd20', count: 1, modifier: saveMod, result: saveTotal, rolls: [saveRoll] }, damageRoll],
        saveMade,
        effects: damage > 0 ? [{
          type: 'damage',
          targetId,
          value: damage
        }] : []
      });
      continue;
    }

    // Auto-hit spells (e.g., Magic Missile) - no attack roll, always hit
    if (params.damage && params.autoHit && !params.savingThrow) {
      const damageRoll = rollDiceWithInjection(params.damage, targetInjected?.damageRolls);
      const damage = damageRoll.result;

      results.push({
        success: true,
        type: 'spell',
        message: `${params.casterName} casts ${params.spellName}! Automatically hits for ${damage} ${params.damageType || 'magical'} damage!`,
        damage,
        damageType: params.damageType,
        targetId,
        sourceId: params.casterId,
        rolls: [damageRoll],
        effects: [{
          type: 'damage',
          targetId,
          value: damage
        }]
      });
      continue;
    }

    // Spells requiring attack rolls (melee/ranged spell attacks)
    if (params.damage && !params.savingThrow && !params.autoHit) {
      const targetAc = targetAcMap?.get(targetId) || 10;
      const attackRoll = targetInjected?.attackRoll ?? rollDie(20);
      const isCritical = attackRoll === 20;
      const totalToHit = attackRoll + params.spellAttackBonus;
      const hits = attackRoll !== 1 && (isCritical || totalToHit >= targetAc);

      if (!hits) {
        results.push({
          success: false,
          type: 'spell',
          message: `${params.casterName} casts ${params.spellName} but misses! (${totalToHit} vs AC ${targetAc})`,
          targetId,
          sourceId: params.casterId,
          rolls: [{ die: 'd20', count: 1, modifier: params.spellAttackBonus, result: totalToHit, rolls: [attackRoll] }],
          isMiss: true
        });
        continue;
      }

      const damageRoll = rollDiceWithInjection(params.damage, targetInjected?.damageRolls, isCritical);
      const damage = damageRoll.result;

      results.push({
        success: true,
        type: 'spell',
        message: `${isCritical ? 'CRITICAL! ' : ''}${params.casterName} hits with ${params.spellName} for ${damage} ${params.damageType || 'magical'} damage!`,
        damage,
        damageType: params.damageType,
        targetId,
        sourceId: params.casterId,
        rolls: [{ die: 'd20', count: 1, modifier: params.spellAttackBonus, result: totalToHit, rolls: [attackRoll], isCritical }, damageRoll],
        isCritical,
        effects: [{
          type: 'damage',
          targetId,
          value: damage
        }]
      });
    }

    if (params.condition) {
      results.push({
        success: true,
        type: 'spell',
        message: `${params.casterName} casts ${params.spellName}! Target is now ${params.condition}!`,
        targetId,
        sourceId: params.casterId,
        rolls: [],
        conditionApplied: params.condition,
        effects: [{
          type: 'condition',
          targetId,
          condition: params.condition,
          duration: params.duration
        }]
      });
    }
  }

  return results;
}

export function resolveAbility(params: AbilityParams): ActionResult {
  const { userId, userName, targetId, abilityName, effect, targetRequirement = 'optional' } = params;
  
  if (targetRequirement === 'ally_required' && !targetId) {
    return {
      success: false,
      type: 'ability',
      message: `${abilityName} requires an ally target to be selected.`,
      targetId: userId,
      sourceId: userId,
      rolls: []
    };
  }
  
  if (targetRequirement === 'enemy_required' && !targetId) {
    return {
      success: false,
      type: 'ability',
      message: `${abilityName} requires an enemy target to be selected.`,
      targetId: userId,
      sourceId: userId,
      rolls: []
    };
  }
  
  if (targetRequirement === 'any_required' && !targetId) {
    return {
      success: false,
      type: 'ability',
      message: `${abilityName} requires a target to be selected.`,
      targetId: userId,
      sourceId: userId,
      rolls: []
    };
  }
  
  const actualTargetId = targetRequirement === 'self' ? userId : (targetId || userId);

  switch (effect.type) {
    case 'healing': {
      const healRoll = rollDiceWithInjection(effect.value, params.injectedRolls?.damageRolls);
      const healing = Math.max(1, healRoll.result);
      return {
        success: true,
        type: 'ability',
        message: `${userName} uses ${abilityName}, healing for ${healing} HP!`,
        healing,
        targetId: actualTargetId,
        sourceId: userId,
        rolls: [healRoll],
        effects: [{ type: 'healing', targetId: actualTargetId, value: healing }]
      };
    }

    case 'temp_hp': {
      return {
        success: true,
        type: 'ability',
        message: `${userName} uses ${abilityName}, gaining ${effect.value} temporary HP!`,
        targetId: actualTargetId,
        sourceId: userId,
        rolls: [],
        effects: [{ type: 'healing', targetId: actualTargetId, value: effect.value }]
      };
    }

    case 'condition': {
      return {
        success: true,
        type: 'ability',
        message: `${userName} uses ${abilityName}! ${effect.condition} for ${effect.duration} rounds!`,
        targetId: actualTargetId,
        sourceId: userId,
        rolls: [],
        conditionApplied: effect.condition,
        effects: [{ type: 'condition', targetId: actualTargetId, condition: effect.condition, duration: effect.duration }]
      };
    }

    case 'damage_bonus':
    case 'ac_bonus':
    case 'advantage':
    case 'resistance': {
      return {
        success: true,
        type: 'ability',
        message: `${userName} activates ${abilityName}!`,
        targetId: actualTargetId,
        sourceId: userId,
        rolls: [],
        effects: []
      };
    }

    default:
      return {
        success: false,
        type: 'ability',
        message: `${userName} attempts to use ${abilityName} but it has no effect.`,
        targetId: actualTargetId,
        sourceId: userId,
        rolls: []
      };
  }
}

export function calculateSavingThrowDC(casterLevel: number, abilityMod: number, proficiencyBonus: number): number {
  return 8 + proficiencyBonus + abilityMod;
}

export function getAbilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function getProficiencyBonus(level: number): number {
  return Math.floor((level - 1) / 4) + 2;
}

export function calculateSpellAttackBonus(abilityMod: number, proficiencyBonus: number): number {
  return abilityMod + proficiencyBonus;
}
