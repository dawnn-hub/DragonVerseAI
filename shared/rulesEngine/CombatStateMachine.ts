/**
 * CombatStateMachine.ts - Unified D&D 5E Combat State Machine
 * 
 * Single source of truth for all combat state management.
 * Pure functions only - no side effects, no React dependencies.
 * All state changes are immutable and testable.
 */

import { CONDITIONS, COVER_TYPES } from '../combat';

// Re-define types locally to match shared/combat.ts
export type ConditionId = keyof typeof CONDITIONS;
export type CoverType = keyof typeof COVER_TYPES;
import { resolveDamage, PHYSICAL_DAMAGE_TYPES } from '../damageTypes';
import type { DamageTypeId, CreatureDamageProfile, DamagePacket } from '../damageTypes';
import type { MonsterRegistryEntry, MonsterAttack } from '../monsterRegistry';

// ============= CORE TYPES =============

export interface Position {
  q: number;
  r: number;
}

export interface Attack {
  name: string;
  toHit: number;
  damage: string;
  damageType: DamageTypeId;
  range: number;
  type: 'melee' | 'ranged';
  additionalEffects?: string;
}

export type AbilityType = 'strength' | 'dexterity' | 'constitution' | 'intelligence' | 'wisdom' | 'charisma';

/**
 * Buff/Debuff effects that modify combat stats
 * These effects are applied while the condition is active
 */
export interface ConditionEffects {
  acBonus?: number;
  attackBonus?: number;
  damageBonus?: number;
  savingThrowBonus?: number;
  temporaryHp?: number;
  damagePerRound?: { amount: string; type: DamageTypeId };
  healingPerRound?: string;
  advantage?: ('attack' | 'save' | 'ability')[];
  disadvantage?: ('attack' | 'save' | 'ability')[];
  resistances?: DamageTypeId[];
  vulnerabilities?: DamageTypeId[];
  immunities?: DamageTypeId[];
  speedModifier?: number;
  extraDamageOnHit?: { dice: string; type: DamageTypeId };
  extraDamageTaken?: { dice: string; type: DamageTypeId };
  concentration?: boolean;
}

export interface ActiveCondition {
  id: ConditionId | string;
  name: string;
  icon?: string;
  source: string;
  duration: number;
  isDebuff?: boolean;
  effects?: ConditionEffects;
  saveEndOfTurn?: {
    ability: AbilityType;
    dc: number;
  };
  saveStartOfTurn?: {
    ability: AbilityType;
    dc: number;
  };
}

export interface DeathSaveState {
  successes: number;
  failures: number;
  isStable: boolean;
}

export interface ConcentrationState {
  spellName: string;
  spellLevel: number;
  targetIds: string[];
  roundsCast: number;
  maxDuration: number;
}

export interface SpellSlots {
  [level: number]: { current: number; max: number };
}

/**
 * Unified Combatant Type
 * Combines the best features from CombatEntity, CombatParticipant, and InitiativeCombatant
 */
export interface Combatant {
  id: string;
  name: string;
  type: 'player' | 'companion' | 'enemy';
  
  position: Position;
  
  currentHp: number;
  maxHp: number;
  temporaryHp: number;
  
  ac: number;
  cover: CoverType;
  speed: number;
  
  initiative: number;
  initiativeMod: number;
  
  attacks: Attack[];
  
  isActive: boolean;
  
  conditions: ActiveCondition[];
  
  deathSaves?: DeathSaveState;
  isUnconscious: boolean;
  isStable: boolean;
  isDead: boolean;
  
  damageProfile: CreatureDamageProfile;
  
  concentration?: ConcentrationState;
  
  movementUsed: number;
  actionUsed: boolean;
  bonusActionUsed: boolean;
  reactionUsed: boolean;
  hasActed: boolean;
  hasMoved: boolean;
  
  isRaging?: boolean;
  rageTurnsRemaining?: number;
  isDodging?: boolean;
  usedDisengage?: boolean;
  
  portraitUrl?: string;
  spellSlots?: SpellSlots;
  
  monsterId?: string;
  creatureType?: string;
}

// ============= COMBAT LOG =============

export type CombatLogType = 
  | 'attack' | 'damage' | 'healing' | 'death' | 'condition' 
  | 'save' | 'movement' | 'spell' | 'feature' | 'reaction' | 'system' | 'initiative';

export interface CombatLogEntry {
  timestamp: number;
  type: CombatLogType;
  message: string;
  actor?: string;
  target?: string;
  rolls?: { die: string; result: number; modifier?: number; total?: number }[];
  damage?: { amount: number; type: DamageTypeId; modifier?: string }[];
  isCritical?: boolean;
}

// ============= COMBAT STATE =============

export type CombatPhase = 'not_started' | 'rolling_initiative' | 'in_progress' | 'victory' | 'defeat';

export interface CombatState {
  phase: CombatPhase;
  round: number;
  turnIndex: number;
  turnOrder: string[];
  combatants: Map<string, Combatant>;
  combatLog: CombatLogEntry[];
  combatOrigin: Position;
}

// ============= DICE UTILITIES =============

export function rollDice(sides: number): number {
  return Math.floor(Math.random() * sides) + 1;
}

export function rollD20(): number {
  return rollDice(20);
}

export function rollWithAdvantage(): { roll1: number; roll2: number; result: number } {
  const roll1 = rollD20();
  const roll2 = rollD20();
  return { roll1, roll2, result: Math.max(roll1, roll2) };
}

export function rollWithDisadvantage(): { roll1: number; roll2: number; result: number } {
  const roll1 = rollD20();
  const roll2 = rollD20();
  return { roll1, roll2, result: Math.min(roll1, roll2) };
}

export function parseDamage(diceStr: string): number {
  const match = diceStr.match(/(\d+)?d(\d+)(?:\s*([+-])\s*(\d+))?/i);
  if (!match) return parseInt(diceStr) || 1;
  
  const numDice = parseInt(match[1]) || 1;
  const sides = parseInt(match[2]);
  const sign = match[3] === '-' ? -1 : 1;
  const modifier = parseInt(match[4]) || 0;
  
  let total = sign * modifier;
  for (let i = 0; i < numDice; i++) {
    total += rollDice(sides);
  }
  return Math.max(1, total);
}

export function parseDamageCritical(diceStr: string): number {
  const match = diceStr.match(/(\d+)?d(\d+)(?:\s*([+-])\s*(\d+))?/i);
  if (!match) return parseInt(diceStr) || 1;
  
  const numDice = parseInt(match[1]) || 1;
  const sides = parseInt(match[2]);
  const sign = match[3] === '-' ? -1 : 1;
  const modifier = parseInt(match[4]) || 0;
  
  let total = sign * modifier;
  for (let i = 0; i < numDice * 2; i++) {
    total += rollDice(sides);
  }
  return Math.max(1, total);
}

// ============= HEX GRID UTILITIES =============

export function hexDistance(a: Position, b: Position): number {
  const dx = Math.abs(a.q - b.q);
  const dy = Math.abs(a.r - b.r);
  const dz = Math.abs((-a.q - a.r) - (-b.q - b.r));
  return Math.max(dx, dy, dz);
}

export function hexToFeet(hexes: number): number {
  return hexes * 5;
}

export function feetToHex(feet: number): number {
  return Math.floor(feet / 5);
}

export function getHexNeighbors(pos: Position): Position[] {
  const directions = [
    { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 },
    { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 }
  ];
  return directions.map(d => ({ q: pos.q + d.q, r: pos.r + d.r }));
}

export function getHexesInRange(center: Position, range: number): Position[] {
  const hexes: Position[] = [];
  for (let q = -range; q <= range; q++) {
    for (let r = Math.max(-range, -q - range); r <= Math.min(range, -q + range); r++) {
      hexes.push({ q: center.q + q, r: center.r + r });
    }
  }
  return hexes;
}

// ============= STATE FACTORY =============

export function createEmptyState(): CombatState {
  return {
    phase: 'not_started',
    round: 0,
    turnIndex: 0,
    turnOrder: [],
    combatants: new Map(),
    combatLog: [],
    combatOrigin: { q: 0, r: 0 },
  };
}

export function createDefaultDamageProfile(): CreatureDamageProfile {
  return {
    resistances: [],
    immunities: [],
    vulnerabilities: [],
    conditionImmunities: [],
    specialResistances: [],
  };
}

function convertMonsterAttack(monsterAttack: MonsterAttack): Attack {
  return {
    name: monsterAttack.name,
    toHit: monsterAttack.toHit,
    damage: monsterAttack.damage,
    damageType: monsterAttack.damageType as DamageTypeId,
    range: monsterAttack.range.type === 'melee' ? (monsterAttack.reach || 5) : monsterAttack.range.normal,
    type: monsterAttack.range.type === 'melee' ? 'melee' : 'ranged',
    additionalEffects: monsterAttack.additionalEffects,
  };
}

export function createCombatantFromMonster(
  monster: MonsterRegistryEntry,
  id: string,
  position: Position
): Combatant {
  const dexMod = Math.floor((monster.abilityScores.dex - 10) / 2);
  
  return {
    id,
    name: monster.name,
    type: 'enemy',
    position,
    currentHp: monster.hitPoints,
    maxHp: monster.hitPoints,
    temporaryHp: 0,
    ac: monster.armorClass,
    cover: 'none',
    speed: monster.speed.walk,
    initiative: 0,
    initiativeMod: dexMod,
    attacks: monster.attacks.map(convertMonsterAttack),
    isActive: true,
    conditions: [],
    isUnconscious: false,
    isStable: false,
    isDead: false,
    damageProfile: {
      resistances: monster.damageResistances as DamageTypeId[],
      immunities: monster.damageImmunities as DamageTypeId[],
      vulnerabilities: monster.damageVulnerabilities as DamageTypeId[],
      conditionImmunities: monster.conditionImmunities,
      specialResistances: [],
    },
    movementUsed: 0,
    actionUsed: false,
    bonusActionUsed: false,
    reactionUsed: false,
    hasActed: false,
    hasMoved: false,
    portraitUrl: monster.portraitPath,
    monsterId: monster.id,
    creatureType: monster.type,
  };
}

export interface PlayerCombatantInput {
  id: string;
  name: string;
  position: Position;
  currentHp: number;
  maxHp: number;
  ac: number;
  speed: number;
  initiativeMod: number;
  attacks: Attack[];
  portraitUrl?: string;
  spellSlots?: SpellSlots;
  damageProfile?: CreatureDamageProfile;
}

export function createPlayerCombatant(input: PlayerCombatantInput): Combatant {
  return {
    id: input.id,
    name: input.name,
    type: 'player',
    position: input.position,
    currentHp: input.currentHp,
    maxHp: input.maxHp,
    temporaryHp: 0,
    ac: input.ac,
    cover: 'none',
    speed: input.speed,
    initiative: 0,
    initiativeMod: input.initiativeMod,
    attacks: input.attacks,
    isActive: true,
    conditions: [],
    deathSaves: { successes: 0, failures: 0, isStable: false },
    isUnconscious: false,
    isStable: false,
    isDead: false,
    damageProfile: input.damageProfile || createDefaultDamageProfile(),
    movementUsed: 0,
    actionUsed: false,
    bonusActionUsed: false,
    reactionUsed: false,
    hasActed: false,
    hasMoved: false,
    portraitUrl: input.portraitUrl,
    spellSlots: input.spellSlots,
  };
}

export function createCompanionCombatant(input: PlayerCombatantInput): Combatant {
  const combatant = createPlayerCombatant(input);
  return { ...combatant, type: 'companion' };
}

// ============= CORE STATE TRANSITIONS =============

export function initCombat(
  player: Combatant,
  companions: Combatant[],
  enemies: Combatant[],
  origin: Position
): CombatState {
  const combatants = new Map<string, Combatant>();
  
  combatants.set(player.id, { ...player, position: player.position });
  companions.forEach(c => combatants.set(c.id, { ...c }));
  enemies.forEach(e => combatants.set(e.id, { ...e }));
  
  const log: CombatLogEntry[] = [{
    timestamp: Date.now(),
    type: 'system',
    message: `Combat initiated! ${combatants.size} combatants ready.`,
  }];
  
  return {
    phase: 'not_started',
    round: 0,
    turnIndex: 0,
    turnOrder: [],
    combatants,
    combatLog: log,
    combatOrigin: origin,
  };
}

export function rollAllInitiative(state: CombatState): CombatState {
  if (state.phase !== 'not_started') {
    return state;
  }
  
  const logs: CombatLogEntry[] = [...state.combatLog];
  const updatedCombatants = new Map<string, Combatant>();
  
  logs.push({
    timestamp: Date.now(),
    type: 'initiative',
    message: '--- Rolling Initiative ---',
  });
  
  state.combatants.forEach((combatant, id) => {
    const roll = rollD20();
    const total = roll + combatant.initiativeMod;
    
    updatedCombatants.set(id, {
      ...combatant,
      initiative: total,
    });
    
    logs.push({
      timestamp: Date.now(),
      type: 'initiative',
      message: `${combatant.name} rolls initiative: ${roll} + ${combatant.initiativeMod} = ${total}`,
      actor: combatant.name,
      rolls: [{ die: 'd20', result: roll, modifier: combatant.initiativeMod, total }],
    });
  });
  
  return {
    ...state,
    phase: 'rolling_initiative',
    combatants: updatedCombatants,
    combatLog: logs,
  };
}

export function startCombat(state: CombatState): CombatState {
  if (state.phase !== 'rolling_initiative') {
    return state;
  }
  
  const sortedCombatants = Array.from(state.combatants.values())
    .filter(c => c.isActive)
    .sort((a, b) => {
      if (b.initiative !== a.initiative) {
        return b.initiative - a.initiative;
      }
      return b.initiativeMod - a.initiativeMod;
    });
  
  const turnOrder = sortedCombatants.map(c => c.id);
  
  const logs = [...state.combatLog, {
    timestamp: Date.now(),
    type: 'system' as CombatLogType,
    message: `--- Round 1 Begins! ---`,
  }];
  
  const firstCombatant = sortedCombatants[0];
  if (firstCombatant) {
    logs.push({
      timestamp: Date.now(),
      type: 'system',
      message: `${firstCombatant.name}'s turn begins.`,
      actor: firstCombatant.name,
    });
  }
  
  return {
    ...state,
    phase: 'in_progress',
    round: 1,
    turnIndex: 0,
    turnOrder,
    combatLog: logs,
  };
}

export function advanceTurn(state: CombatState): CombatState {
  if (state.phase !== 'in_progress') {
    return state;
  }
  
  const victoryCheck = checkVictoryCondition(state);
  if (victoryCheck !== 'ongoing') {
    return endCombat(state, victoryCheck);
  }
  
  const currentId = state.turnOrder[state.turnIndex];
  const updatedCombatants = new Map(state.combatants);
  
  const currentCombatant = updatedCombatants.get(currentId);
  if (currentCombatant) {
    updatedCombatants.set(currentId, {
      ...currentCombatant,
      hasActed: true,
      hasMoved: true,
    });
  }
  
  let nextIndex = state.turnIndex + 1;
  let newRound = state.round;
  const logs = [...state.combatLog];
  
  if (nextIndex >= state.turnOrder.length) {
    nextIndex = 0;
    newRound = state.round + 1;
    
    logs.push({
      timestamp: Date.now(),
      type: 'system',
      message: `--- End of Round ${state.round} ---`,
    });
    
    Array.from(updatedCombatants.entries()).forEach(([combatantId, originalCombatant]) => {
      if (!originalCombatant.isActive) {
        updatedCombatants.set(combatantId, {
          ...originalCombatant,
          movementUsed: 0,
          actionUsed: false,
          bonusActionUsed: false,
          reactionUsed: false,
          hasActed: false,
          hasMoved: false,
        });
        return;
      }
      
      let currentHp = originalCombatant.currentHp;
      const remainingConditions: ActiveCondition[] = [];
      
      for (const condition of originalCombatant.conditions) {
        if (condition.effects?.damagePerRound && currentHp > 0) {
          const damageRoll = parseDamage(condition.effects.damagePerRound.amount);
          currentHp = Math.max(0, currentHp - damageRoll);
          logs.push({
            timestamp: Date.now(),
            type: 'damage' as CombatLogType,
            message: `${originalCombatant.name} takes ${damageRoll} ${condition.effects.damagePerRound.type} damage from ${condition.name}! (${currentHp}/${originalCombatant.maxHp} HP)`,
            target: originalCombatant.name,
            damage: [{ amount: damageRoll, type: condition.effects.damagePerRound.type }],
          });
        }
        
        if (condition.effects?.healingPerRound && currentHp > 0 && currentHp < originalCombatant.maxHp) {
          const healingRoll = parseDamage(condition.effects.healingPerRound);
          const actualHealing = Math.min(healingRoll, originalCombatant.maxHp - currentHp);
          currentHp = currentHp + actualHealing;
          logs.push({
            timestamp: Date.now(),
            type: 'healing' as CombatLogType,
            message: `${originalCombatant.name} heals ${actualHealing} HP from ${condition.name}! (${currentHp}/${originalCombatant.maxHp} HP)`,
            target: originalCombatant.name,
          });
        }
        
        const newDuration = condition.duration - 1;
        
        if (newDuration <= 0) {
          logs.push({
            timestamp: Date.now(),
            type: 'condition' as CombatLogType,
            message: `${condition.name} has worn off from ${originalCombatant.name}.`,
            target: originalCombatant.name,
          });
        } else {
          remainingConditions.push({ ...condition, duration: newDuration });
        }
      }
      
      updatedCombatants.set(combatantId, {
        ...originalCombatant,
        currentHp,
        conditions: remainingConditions,
        isActive: currentHp > 0,
        movementUsed: 0,
        actionUsed: false,
        bonusActionUsed: false,
        reactionUsed: false,
        hasActed: false,
        hasMoved: false,
      });
    });
    
    logs.push({
      timestamp: Date.now(),
      type: 'system',
      message: `--- Round ${newRound} Begins! ---`,
    });
  }
  
  while (!updatedCombatants.get(state.turnOrder[nextIndex])?.isActive) {
    nextIndex = (nextIndex + 1) % state.turnOrder.length;
    if (nextIndex === state.turnIndex) break;
  }
  
  const nextCombatant = updatedCombatants.get(state.turnOrder[nextIndex]);
  if (nextCombatant) {
    logs.push({
      timestamp: Date.now(),
      type: 'system',
      message: `${nextCombatant.name}'s turn begins.`,
      actor: nextCombatant.name,
    });
  }
  
  return {
    ...state,
    round: newRound,
    turnIndex: nextIndex,
    combatants: updatedCombatants,
    combatLog: logs,
  };
}

export function endCombat(state: CombatState, result?: 'victory' | 'defeat'): CombatState {
  const phase: CombatPhase = result || 'victory';
  
  const logs = [...state.combatLog, {
    timestamp: Date.now(),
    type: 'system' as CombatLogType,
    message: phase === 'victory' 
      ? '--- Victory! All enemies defeated! ---'
      : '--- Defeat! The party has fallen! ---',
  }];
  
  return {
    ...state,
    phase,
    combatLog: logs,
  };
}

// ============= COMBAT ACTIONS =============

export function moveCombatant(
  state: CombatState,
  combatantId: string,
  newPosition: Position
): CombatState {
  if (state.phase !== 'in_progress') {
    return state;
  }
  
  const combatant = state.combatants.get(combatantId);
  if (!combatant || !combatant.isActive) {
    return state;
  }
  
  const distance = hexDistance(combatant.position, newPosition);
  const distanceFeet = hexToFeet(distance);
  const remainingSpeed = combatant.speed - combatant.movementUsed;
  
  if (distanceFeet > remainingSpeed) {
    const logs = [...state.combatLog, {
      timestamp: Date.now(),
      type: 'movement' as CombatLogType,
      message: `${combatant.name} cannot move that far (${distanceFeet}ft > ${remainingSpeed}ft remaining).`,
      actor: combatant.name,
    }];
    return { ...state, combatLog: logs };
  }
  
  const isOccupied = Array.from(state.combatants.values()).some(
    c => c.id !== combatantId && c.isActive && c.position.q === newPosition.q && c.position.r === newPosition.r
  );
  
  if (isOccupied) {
    const logs = [...state.combatLog, {
      timestamp: Date.now(),
      type: 'movement' as CombatLogType,
      message: `${combatant.name} cannot move there - hex is occupied.`,
      actor: combatant.name,
    }];
    return { ...state, combatLog: logs };
  }
  
  const updatedCombatants = new Map(state.combatants);
  updatedCombatants.set(combatantId, {
    ...combatant,
    position: newPosition,
    movementUsed: combatant.movementUsed + distanceFeet,
    hasMoved: true,
  });
  
  const logs = [...state.combatLog, {
    timestamp: Date.now(),
    type: 'movement' as CombatLogType,
    message: `${combatant.name} moves ${distanceFeet}ft. (${remainingSpeed - distanceFeet}ft remaining)`,
    actor: combatant.name,
  }];
  
  return {
    ...state,
    combatants: updatedCombatants,
    combatLog: logs,
  };
}

export function attackTarget(
  state: CombatState,
  attackerId: string,
  targetId: string,
  attackIndex: number = 0
): CombatState {
  if (state.phase !== 'in_progress') {
    return state;
  }
  
  const attacker = state.combatants.get(attackerId);
  const target = state.combatants.get(targetId);
  
  if (!attacker || !target || !attacker.isActive || !target.isActive) {
    return state;
  }
  
  if (attacker.actionUsed) {
    const logs = [...state.combatLog, {
      timestamp: Date.now(),
      type: 'attack' as CombatLogType,
      message: `${attacker.name} has already used their action this turn.`,
      actor: attacker.name,
    }];
    return { ...state, combatLog: logs };
  }
  
  const attack = attacker.attacks[attackIndex] || attacker.attacks[0];
  if (!attack) {
    const logs = [...state.combatLog, {
      timestamp: Date.now(),
      type: 'attack' as CombatLogType,
      message: `${attacker.name} has no attacks available.`,
      actor: attacker.name,
    }];
    return { ...state, combatLog: logs };
  }
  
  const distance = hexToFeet(hexDistance(attacker.position, target.position));
  if (distance > attack.range) {
    const logs = [...state.combatLog, {
      timestamp: Date.now(),
      type: 'attack' as CombatLogType,
      message: `${target.name} is out of range (${distance}ft > ${attack.range}ft).`,
      actor: attacker.name,
      target: target.name,
    }];
    return { ...state, combatLog: logs };
  }
  
  const logs: CombatLogEntry[] = [...state.combatLog];
  const updatedCombatants = new Map(state.combatants);
  
  const attackRoll = rollD20();
  const isCrit = attackRoll === 20;
  const isCritFail = attackRoll === 1;
  
  let effectiveAC = target.ac;
  if (target.cover === 'half') effectiveAC += 2;
  else if (target.cover === 'threeQuarters') effectiveAC += 5;
  else if (target.cover === 'full') {
    logs.push({
      timestamp: Date.now(),
      type: 'attack',
      message: `${attacker.name} cannot target ${target.name} - they have total cover!`,
      actor: attacker.name,
      target: target.name,
    });
    return { ...state, combatLog: logs };
  }
  
  const totalAttack = attackRoll + attack.toHit;
  
  logs.push({
    timestamp: Date.now(),
    type: 'attack',
    message: `${attacker.name} attacks ${target.name} with ${attack.name}: ${attackRoll} + ${attack.toHit} = ${totalAttack} vs AC ${effectiveAC}`,
    actor: attacker.name,
    target: target.name,
    rolls: [{ die: 'd20', result: attackRoll, modifier: attack.toHit, total: totalAttack }],
    isCritical: isCrit,
  });
  
  if (isCrit || (!isCritFail && totalAttack >= effectiveAC)) {
    const damage = isCrit ? parseDamageCritical(attack.damage) : parseDamage(attack.damage);
    
    const damagePacket: DamagePacket = {
      amount: damage,
      type: attack.damageType,
      isMagical: false,
      source: attacker.name,
      isCritical: isCrit,
    };
    
    const resolution = resolveDamage(
      damagePacket,
      target.damageProfile.resistances,
      target.damageProfile.immunities,
      target.damageProfile.vulnerabilities,
      target.damageProfile.specialResistances
    );
    
    let newTempHp = target.temporaryHp;
    let actualDamage = resolution.finalAmount;
    
    if (newTempHp > 0 && actualDamage > 0) {
      const absorbed = Math.min(newTempHp, actualDamage);
      newTempHp -= absorbed;
      actualDamage -= absorbed;
      if (absorbed > 0) {
        logs.push({
          timestamp: Date.now(),
          type: 'damage',
          message: `${target.name}'s temporary HP absorbs ${absorbed} damage!`,
          target: target.name,
        });
      }
    }
    
    const newHp = Math.max(0, target.currentHp - actualDamage);
    const defeated = newHp <= 0;
    
    let damageMessage = `${isCrit ? 'CRITICAL HIT! ' : ''}${attacker.name} deals ${resolution.finalAmount} ${attack.damageType} damage to ${target.name}.`;
    if (resolution.modifier !== 'normal') {
      damageMessage += ` (${resolution.modifier}: ${resolution.modifierReason})`;
    }
    if (defeated) {
      damageMessage += ` ${target.name} is defeated!`;
    }
    
    logs.push({
      timestamp: Date.now(),
      type: 'damage',
      message: damageMessage,
      actor: attacker.name,
      target: target.name,
      damage: [{ amount: resolution.finalAmount, type: attack.damageType, modifier: resolution.modifier }],
      isCritical: isCrit,
    });
    
    updatedCombatants.set(targetId, {
      ...target,
      currentHp: newHp,
      temporaryHp: newTempHp,
      isActive: !defeated,
      isDead: defeated && target.type === 'enemy',
      isUnconscious: defeated && target.type !== 'enemy',
    });
    
    updatedCombatants.set(attackerId, {
      ...attacker,
      actionUsed: true,
      hasActed: true,
    });
  } else {
    logs.push({
      timestamp: Date.now(),
      type: 'attack',
      message: isCritFail 
        ? `Critical miss! ${attacker.name}'s attack fails spectacularly!`
        : `${attacker.name}'s attack misses ${target.name}.`,
      actor: attacker.name,
      target: target.name,
    });
    
    updatedCombatants.set(attackerId, {
      ...attacker,
      actionUsed: true,
      hasActed: true,
    });
  }
  
  let resultState: CombatState = {
    ...state,
    combatants: updatedCombatants,
    combatLog: logs,
  };
  
  const victoryCheck = checkVictoryCondition(resultState);
  if (victoryCheck !== 'ongoing') {
    resultState = endCombat(resultState, victoryCheck);
  }
  
  return resultState;
}

export function castSpell(
  state: CombatState,
  casterId: string,
  spellId: string,
  targetIds: string[]
): CombatState {
  if (state.phase !== 'in_progress') {
    return state;
  }
  
  const caster = state.combatants.get(casterId);
  if (!caster || !caster.isActive) {
    return state;
  }
  
  if (caster.actionUsed) {
    const logs = [...state.combatLog, {
      timestamp: Date.now(),
      type: 'spell' as CombatLogType,
      message: `${caster.name} has already used their action this turn.`,
      actor: caster.name,
    }];
    return { ...state, combatLog: logs };
  }
  
  const logs = [...state.combatLog, {
    timestamp: Date.now(),
    type: 'spell' as CombatLogType,
    message: `${caster.name} casts ${spellId} on ${targetIds.length} target(s).`,
    actor: caster.name,
  }];
  
  const updatedCombatants = new Map(state.combatants);
  updatedCombatants.set(casterId, {
    ...caster,
    actionUsed: true,
    hasActed: true,
  });
  
  return {
    ...state,
    combatants: updatedCombatants,
    combatLog: logs,
  };
}

export type BonusActionType = 'cunning_action_dash' | 'cunning_action_disengage' | 'cunning_action_hide' 
  | 'second_wind' | 'rage' | 'healing_word' | 'misty_step' | 'spiritual_weapon' | 'other';

export function useBonusAction(
  state: CombatState,
  combatantId: string,
  actionType: BonusActionType,
  targetId?: string
): CombatState {
  if (state.phase !== 'in_progress') {
    return state;
  }
  
  const combatant = state.combatants.get(combatantId);
  if (!combatant || !combatant.isActive) {
    return state;
  }
  
  if (combatant.bonusActionUsed) {
    const logs = [...state.combatLog, {
      timestamp: Date.now(),
      type: 'feature' as CombatLogType,
      message: `${combatant.name} has already used their bonus action this turn.`,
      actor: combatant.name,
    }];
    return { ...state, combatLog: logs };
  }
  
  const logs = [...state.combatLog];
  const updatedCombatants = new Map(state.combatants);
  let updatedCombatant = { ...combatant, bonusActionUsed: true };
  
  switch (actionType) {
    case 'cunning_action_dash':
      logs.push({
        timestamp: Date.now(),
        type: 'feature',
        message: `${combatant.name} uses Cunning Action to Dash! Movement doubled.`,
        actor: combatant.name,
      });
      break;
      
    case 'cunning_action_disengage':
      updatedCombatant.usedDisengage = true;
      logs.push({
        timestamp: Date.now(),
        type: 'feature',
        message: `${combatant.name} uses Cunning Action to Disengage! Movement won't provoke opportunity attacks.`,
        actor: combatant.name,
      });
      break;
      
    case 'cunning_action_hide':
      logs.push({
        timestamp: Date.now(),
        type: 'feature',
        message: `${combatant.name} uses Cunning Action to Hide!`,
        actor: combatant.name,
      });
      break;
      
    case 'rage':
      updatedCombatant.isRaging = true;
      updatedCombatant.rageTurnsRemaining = 10;
      logs.push({
        timestamp: Date.now(),
        type: 'feature',
        message: `${combatant.name} enters a RAGE! Resistance to physical damage, bonus damage on attacks.`,
        actor: combatant.name,
      });
      break;
      
    case 'second_wind':
      const healRoll = rollDice(10);
      const healAmount = healRoll + 1;
      updatedCombatant.currentHp = Math.min(combatant.maxHp, combatant.currentHp + healAmount);
      logs.push({
        timestamp: Date.now(),
        type: 'healing',
        message: `${combatant.name} uses Second Wind and heals for ${healAmount} HP!`,
        actor: combatant.name,
        rolls: [{ die: 'd10', result: healRoll, modifier: 1, total: healAmount }],
      });
      break;
      
    default:
      logs.push({
        timestamp: Date.now(),
        type: 'feature',
        message: `${combatant.name} uses bonus action: ${actionType}.`,
        actor: combatant.name,
      });
  }
  
  updatedCombatants.set(combatantId, updatedCombatant);
  
  return {
    ...state,
    combatants: updatedCombatants,
    combatLog: logs,
  };
}

export type ReactionType = 'opportunity_attack' | 'shield' | 'counterspell' | 'uncanny_dodge' | 'hellish_rebuke' | 'other';

export function useReaction(
  state: CombatState,
  combatantId: string,
  reactionType: ReactionType,
  triggerId?: string
): CombatState {
  if (state.phase !== 'in_progress') {
    return state;
  }
  
  const combatant = state.combatants.get(combatantId);
  if (!combatant || !combatant.isActive) {
    return state;
  }
  
  if (combatant.reactionUsed) {
    const logs = [...state.combatLog, {
      timestamp: Date.now(),
      type: 'reaction' as CombatLogType,
      message: `${combatant.name} has already used their reaction this round.`,
      actor: combatant.name,
    }];
    return { ...state, combatLog: logs };
  }
  
  const logs = [...state.combatLog];
  const updatedCombatants = new Map(state.combatants);
  let updatedCombatant = { ...combatant, reactionUsed: true };
  
  switch (reactionType) {
    case 'opportunity_attack':
      if (triggerId) {
        const trigger = state.combatants.get(triggerId);
        if (trigger) {
          logs.push({
            timestamp: Date.now(),
            type: 'reaction',
            message: `${combatant.name} makes an opportunity attack against ${trigger.name}!`,
            actor: combatant.name,
            target: trigger.name,
          });
        }
      }
      break;
      
    case 'shield':
      logs.push({
        timestamp: Date.now(),
        type: 'reaction',
        message: `${combatant.name} casts Shield! +5 AC until start of next turn.`,
        actor: combatant.name,
      });
      break;
      
    case 'uncanny_dodge':
      logs.push({
        timestamp: Date.now(),
        type: 'reaction',
        message: `${combatant.name} uses Uncanny Dodge! Damage halved.`,
        actor: combatant.name,
      });
      break;
      
    default:
      logs.push({
        timestamp: Date.now(),
        type: 'reaction',
        message: `${combatant.name} uses reaction: ${reactionType}.`,
        actor: combatant.name,
      });
  }
  
  updatedCombatants.set(combatantId, updatedCombatant);
  
  return {
    ...state,
    combatants: updatedCombatants,
    combatLog: logs,
  };
}

export function applyDamage(
  state: CombatState,
  targetId: string,
  damage: DamagePacket
): CombatState {
  if (state.phase !== 'in_progress') {
    return state;
  }
  
  const target = state.combatants.get(targetId);
  if (!target || !target.isActive) {
    return state;
  }
  
  const resolution = resolveDamage(
    damage,
    target.damageProfile.resistances,
    target.damageProfile.immunities,
    target.damageProfile.vulnerabilities,
    target.damageProfile.specialResistances
  );
  
  let newTempHp = target.temporaryHp;
  let actualDamage = resolution.finalAmount;
  const logs: CombatLogEntry[] = [...state.combatLog];
  
  if (newTempHp > 0 && actualDamage > 0) {
    const absorbed = Math.min(newTempHp, actualDamage);
    newTempHp -= absorbed;
    actualDamage -= absorbed;
  }
  
  const newHp = Math.max(0, target.currentHp - actualDamage);
  const defeated = newHp <= 0;
  
  logs.push({
    timestamp: Date.now(),
    type: 'damage',
    message: `${target.name} takes ${resolution.finalAmount} ${damage.type} damage from ${damage.source}.${defeated ? ` ${target.name} is defeated!` : ''}`,
    target: target.name,
    damage: [{ amount: resolution.finalAmount, type: damage.type, modifier: resolution.modifier }],
  });
  
  const updatedCombatants = new Map(state.combatants);
  updatedCombatants.set(targetId, {
    ...target,
    currentHp: newHp,
    temporaryHp: newTempHp,
    isActive: !defeated,
    isDead: defeated && target.type === 'enemy',
    isUnconscious: defeated && target.type !== 'enemy',
  });
  
  let resultState: CombatState = {
    ...state,
    combatants: updatedCombatants,
    combatLog: logs,
  };
  
  const victoryCheck = checkVictoryCondition(resultState);
  if (victoryCheck !== 'ongoing') {
    resultState = endCombat(resultState, victoryCheck);
  }
  
  return resultState;
}

export function applyHealing(
  state: CombatState,
  targetId: string,
  amount: number,
  source: string
): CombatState {
  const target = state.combatants.get(targetId);
  if (!target) {
    return state;
  }
  
  const actualHealing = Math.min(amount, target.maxHp - target.currentHp);
  const newHp = target.currentHp + actualHealing;
  
  const logs = [...state.combatLog, {
    timestamp: Date.now(),
    type: 'healing' as CombatLogType,
    message: `${target.name} heals for ${actualHealing} HP from ${source}. (${newHp}/${target.maxHp} HP)`,
    target: target.name,
  }];
  
  const updatedCombatants = new Map(state.combatants);
  updatedCombatants.set(targetId, {
    ...target,
    currentHp: newHp,
    isActive: newHp > 0,
    isUnconscious: false,
  });
  
  return {
    ...state,
    combatants: updatedCombatants,
    combatLog: logs,
  };
}

export function addCondition(
  state: CombatState,
  targetId: string,
  condition: ActiveCondition
): CombatState {
  const target = state.combatants.get(targetId);
  if (!target) {
    return state;
  }
  
  const conditionIdStr = condition.id as string;
  if (target.damageProfile.conditionImmunities.includes(conditionIdStr as ConditionId)) {
    const logs = [...state.combatLog, {
      timestamp: Date.now(),
      type: 'condition' as CombatLogType,
      message: `${target.name} is immune to ${condition.name}!`,
      target: target.name,
    }];
    return { ...state, combatLog: logs };
  }
  
  const existingIndex = target.conditions.findIndex(c => c.id === condition.id);
  let newConditions: ActiveCondition[];
  
  if (existingIndex >= 0) {
    newConditions = [...target.conditions];
    newConditions[existingIndex] = condition;
  } else {
    newConditions = [...target.conditions, condition];
  }
  
  const displayName = condition.name || condition.id;
  const isBuffOrDebuff = condition.isDebuff === false ? 'buffed with' : 
                         condition.isDebuff === true ? 'afflicted with' : 'affected by';
  
  const logs: CombatLogEntry[] = [...state.combatLog, {
    timestamp: Date.now(),
    type: 'condition' as CombatLogType,
    message: `${target.name} is ${isBuffOrDebuff} ${displayName}! (${condition.duration} rounds, Source: ${condition.source})`,
    target: target.name,
  }];
  
  const updatedCombatants = new Map(state.combatants);
  updatedCombatants.set(targetId, {
    ...target,
    conditions: newConditions,
  });
  
  return {
    ...state,
    combatants: updatedCombatants,
    combatLog: logs,
  };
}

export function removeCondition(
  state: CombatState,
  targetId: string,
  conditionId: ConditionId | string
): CombatState {
  const target = state.combatants.get(targetId);
  if (!target) {
    return state;
  }
  
  const conditionToRemove = target.conditions.find(c => c.id === conditionId);
  const newConditions = target.conditions.filter(c => c.id !== conditionId);
  
  if (newConditions.length === target.conditions.length) {
    return state;
  }
  
  const displayName = conditionToRemove?.name || conditionId;
  
  const logs = [...state.combatLog, {
    timestamp: Date.now(),
    type: 'condition' as CombatLogType,
    message: `${target.name} is no longer affected by ${displayName}.`,
    target: target.name,
  }];
  
  const updatedCombatants = new Map(state.combatants);
  updatedCombatants.set(targetId, {
    ...target,
    conditions: newConditions,
  });
  
  return {
    ...state,
    combatants: updatedCombatants,
    combatLog: logs,
  };
}

/**
 * Process end-of-round effects for all combatants:
 * - Decrement condition durations
 * - Remove expired conditions
 * - Apply damage-over-time effects
 * - Handle regeneration effects
 */
export function processRoundEnd(state: CombatState): CombatState {
  let newState = { ...state };
  const logs: CombatLogEntry[] = [...state.combatLog];
  const updatedCombatants = new Map(state.combatants);
  
  state.combatants.forEach((combatant, combatantId) => {
    if (!combatant.isActive) return;
    
    const expiredConditions: ActiveCondition[] = [];
    const remainingConditions: ActiveCondition[] = [];
    
    combatant.conditions.forEach(condition => {
      if (condition.effects?.damagePerRound && combatant.currentHp > 0) {
        const damageRoll = parseDamage(condition.effects.damagePerRound.amount);
        logs.push({
          timestamp: Date.now(),
          type: 'damage' as CombatLogType,
          message: `${combatant.name} takes ${damageRoll} ${condition.effects.damagePerRound.type} damage from ${condition.name}!`,
          target: combatant.name,
          damage: [{ amount: damageRoll, type: condition.effects.damagePerRound.type }],
        });
        combatant = { ...combatant, currentHp: Math.max(0, combatant.currentHp - damageRoll) };
      }
      
      if (condition.effects?.healingPerRound && combatant.currentHp > 0 && combatant.currentHp < combatant.maxHp) {
        const healingRoll = parseDamage(condition.effects.healingPerRound);
        const actualHealing = Math.min(healingRoll, combatant.maxHp - combatant.currentHp);
        logs.push({
          timestamp: Date.now(),
          type: 'healing' as CombatLogType,
          message: `${combatant.name} heals ${actualHealing} HP from ${condition.name}!`,
          target: combatant.name,
        });
        combatant = { ...combatant, currentHp: combatant.currentHp + actualHealing };
      }
      
      const newDuration = condition.duration - 1;
      
      if (newDuration <= 0) {
        expiredConditions.push(condition);
        logs.push({
          timestamp: Date.now(),
          type: 'condition' as CombatLogType,
          message: `${condition.name} has worn off from ${combatant.name}.`,
          target: combatant.name,
        });
      } else {
        remainingConditions.push({ ...condition, duration: newDuration });
      }
    });
    
    updatedCombatants.set(combatantId, {
      ...combatant,
      conditions: remainingConditions,
      isActive: combatant.currentHp > 0,
    });
  });
  
  logs.push({
    timestamp: Date.now(),
    type: 'system' as CombatLogType,
    message: `--- End of Round ${state.round} ---`,
  });
  
  return {
    ...newState,
    combatants: updatedCombatants,
    combatLog: logs,
  };
}

/**
 * Get total modifier from active conditions for a combatant
 */
export function getConditionModifiers(combatant: Combatant): {
  acBonus: number;
  attackBonus: number;
  damageBonus: number;
  savingThrowBonus: number;
  hasAdvantageOnAttacks: boolean;
  hasDisadvantageOnAttacks: boolean;
  hasAdvantageOnSaves: boolean;
  hasDisadvantageOnSaves: boolean;
  resistances: DamageTypeId[];
  vulnerabilities: DamageTypeId[];
  immunities: DamageTypeId[];
} {
  let acBonus = 0;
  let attackBonus = 0;
  let damageBonus = 0;
  let savingThrowBonus = 0;
  let hasAdvantageOnAttacks = false;
  let hasDisadvantageOnAttacks = false;
  let hasAdvantageOnSaves = false;
  let hasDisadvantageOnSaves = false;
  const resistances: DamageTypeId[] = [];
  const vulnerabilities: DamageTypeId[] = [];
  const immunities: DamageTypeId[] = [];
  
  combatant.conditions.forEach(condition => {
    if (!condition.effects) return;
    
    if (condition.effects.acBonus) acBonus += condition.effects.acBonus;
    if (condition.effects.attackBonus) attackBonus += condition.effects.attackBonus;
    if (condition.effects.damageBonus) damageBonus += condition.effects.damageBonus;
    if (condition.effects.savingThrowBonus) savingThrowBonus += condition.effects.savingThrowBonus;
    
    if (condition.effects.advantage?.includes('attack')) hasAdvantageOnAttacks = true;
    if (condition.effects.disadvantage?.includes('attack')) hasDisadvantageOnAttacks = true;
    if (condition.effects.advantage?.includes('save')) hasAdvantageOnSaves = true;
    if (condition.effects.disadvantage?.includes('save')) hasDisadvantageOnSaves = true;
    
    if (condition.effects.resistances) resistances.push(...condition.effects.resistances);
    if (condition.effects.vulnerabilities) vulnerabilities.push(...condition.effects.vulnerabilities);
    if (condition.effects.immunities) immunities.push(...condition.effects.immunities);
  });
  
  return {
    acBonus,
    attackBonus,
    damageBonus,
    savingThrowBonus,
    hasAdvantageOnAttacks,
    hasDisadvantageOnAttacks,
    hasAdvantageOnSaves,
    hasDisadvantageOnSaves,
    resistances: [...new Set(resistances)],
    vulnerabilities: [...new Set(vulnerabilities)],
    immunities: [...new Set(immunities)],
  };
}

// ============= STATE QUERIES =============

export function checkVictoryCondition(state: CombatState): 'ongoing' | 'victory' | 'defeat' {
  const activeEnemies = Array.from(state.combatants.values()).filter(
    c => c.type === 'enemy' && c.isActive
  );
  
  const activeParty = Array.from(state.combatants.values()).filter(
    c => (c.type === 'player' || c.type === 'companion') && c.isActive
  );
  
  if (activeEnemies.length === 0) {
    return 'victory';
  }
  
  if (activeParty.length === 0) {
    return 'defeat';
  }
  
  return 'ongoing';
}

export function getCurrentCombatant(state: CombatState): Combatant | null {
  if (state.phase !== 'in_progress' || state.turnOrder.length === 0) {
    return null;
  }
  
  const currentId = state.turnOrder[state.turnIndex];
  return state.combatants.get(currentId) || null;
}

export function isPlayerTurn(state: CombatState): boolean {
  const current = getCurrentCombatant(state);
  return current?.type === 'player';
}

export function isPartyTurn(state: CombatState): boolean {
  const current = getCurrentCombatant(state);
  return current?.type === 'player' || current?.type === 'companion';
}

export function getValidTargets(
  state: CombatState,
  combatantId: string,
  attackIndex: number = 0
): string[] {
  const combatant = state.combatants.get(combatantId);
  if (!combatant || !combatant.isActive) {
    return [];
  }
  
  const attack = combatant.attacks[attackIndex] || combatant.attacks[0];
  if (!attack) {
    return [];
  }
  
  const validTargets: string[] = [];
  
  state.combatants.forEach((target, targetId) => {
    if (targetId === combatantId) return;
    if (!target.isActive) return;
    
    if (combatant.type === 'enemy') {
      if (target.type === 'enemy') return;
    } else {
      if (target.type !== 'enemy') return;
    }
    
    const distance = hexToFeet(hexDistance(combatant.position, target.position));
    if (distance <= attack.range) {
      validTargets.push(targetId);
    }
  });
  
  return validTargets;
}

export function getValidMovePositions(
  state: CombatState,
  combatantId: string
): Position[] {
  const combatant = state.combatants.get(combatantId);
  if (!combatant || !combatant.isActive) {
    return [];
  }
  
  const remainingMovement = combatant.speed - combatant.movementUsed;
  const maxHexes = feetToHex(remainingMovement);
  
  if (maxHexes <= 0) {
    return [];
  }
  
  const occupiedPositions = new Set<string>();
  state.combatants.forEach((c) => {
    if (c.isActive && c.id !== combatantId) {
      occupiedPositions.add(`${c.position.q},${c.position.r}`);
    }
  });
  
  const validPositions: Position[] = [];
  const hexesInRange = getHexesInRange(combatant.position, maxHexes);
  
  hexesInRange.forEach(pos => {
    const posKey = `${pos.q},${pos.r}`;
    if (!occupiedPositions.has(posKey)) {
      if (pos.q !== combatant.position.q || pos.r !== combatant.position.r) {
        validPositions.push(pos);
      }
    }
  });
  
  return validPositions;
}

export function getCombatantsByType(state: CombatState, type: 'player' | 'companion' | 'enemy'): Combatant[] {
  return Array.from(state.combatants.values()).filter(c => c.type === type);
}

export function getActiveCombatants(state: CombatState): Combatant[] {
  return Array.from(state.combatants.values()).filter(c => c.isActive);
}

export function getTurnOrder(state: CombatState): { combatant: Combatant; isCurrent: boolean }[] {
  return state.turnOrder
    .map((id, index) => {
      const combatant = state.combatants.get(id);
      return combatant ? { combatant, isCurrent: index === state.turnIndex } : null;
    })
    .filter((item): item is { combatant: Combatant; isCurrent: boolean } => item !== null);
}

export function getRemainingMovement(state: CombatState, combatantId: string): number {
  const combatant = state.combatants.get(combatantId);
  if (!combatant) return 0;
  return combatant.speed - combatant.movementUsed;
}

export function canAct(state: CombatState, combatantId: string): boolean {
  const combatant = state.combatants.get(combatantId);
  if (!combatant || !combatant.isActive) return false;
  return !combatant.actionUsed;
}

export function canUseBonusAction(state: CombatState, combatantId: string): boolean {
  const combatant = state.combatants.get(combatantId);
  if (!combatant || !combatant.isActive) return false;
  return !combatant.bonusActionUsed;
}

export function canUseReaction(state: CombatState, combatantId: string): boolean {
  const combatant = state.combatants.get(combatantId);
  if (!combatant || !combatant.isActive) return false;
  return !combatant.reactionUsed;
}

export function hasCondition(state: CombatState, combatantId: string, conditionId: ConditionId): boolean {
  const combatant = state.combatants.get(combatantId);
  if (!combatant) return false;
  return combatant.conditions.some(c => c.id === conditionId);
}

// ============= SERIALIZATION =============

export function serializeCombatState(state: CombatState): string {
  const serializable = {
    ...state,
    combatants: Array.from(state.combatants.entries()),
  };
  return JSON.stringify(serializable);
}

export function deserializeCombatState(json: string): CombatState {
  const parsed = JSON.parse(json);
  return {
    ...parsed,
    combatants: new Map(parsed.combatants),
  };
}

// ============= ADDITIONAL EXPORTS =============
// Re-export from combat for convenience
export { CONDITIONS, COVER_TYPES } from '../combat';

// Re-export types from damageTypes
export { DAMAGE_TYPES } from '../damageTypes';
export type { DamageTypeId, CreatureDamageProfile, DamagePacket } from '../damageTypes';
