/**
 * Unified Targeting System - Single source of truth for all combat targeting
 * 
 * Works consistently for:
 * - Players
 * - NPC Party Members (Companions)
 * - Enemies
 * 
 * Supports selection via:
 * - Clicking portraits in the HUD
 * - Clicking sprites on the hex map
 */

export type TargetType = 'player' | 'companion' | 'enemy';

export interface TargetEntity {
  id: string;
  name: string;
  type: TargetType;
  position: { q: number; r: number };
  currentHp: number;
  maxHp: number;
  ac: number;
  isActive: boolean;
  isUnconscious: boolean;
  portraitUrl?: string;
}

export interface TargetingState {
  selectedTarget: TargetEntity | null;
  validTargets: TargetEntity[];
  targetingMode: TargetingMode;
  actionPending: PendingAction | null;
}

export type TargetingMode = 
  | 'none'           // No targeting active
  | 'attack'         // Selecting target for melee/ranged attack
  | 'spell_single'   // Selecting single target for spell
  | 'spell_aoe'      // Selecting hex for AoE center
  | 'heal'           // Selecting ally to heal
  | 'buff'           // Selecting ally to buff
  | 'ability';       // Selecting target for class ability

export interface PendingAction {
  type: 'attack' | 'spell' | 'ability';
  name: string;
  sourceId: string;
  actionData: SpellActionData | AttackActionData | AbilityActionData;
}

export interface SpellActionData {
  spellName: string;
  spellLevel: number;
  slotLevel: number;
  targetType: SpellTargetType;
  range: number;
  savingThrow?: { ability: AbilityType; dc: number };
  damage?: string;
  damageType?: string;
  healing?: string;
  aoeRadius?: number;
  duration?: number;
  concentration?: boolean;
}

export interface AttackActionData {
  weaponName: string;
  toHit: number;
  damage: string;
  damageType: string;
  range: number;
  isRanged: boolean;
  extraDamage?: string;
}

export interface AbilityActionData {
  abilityName: string;
  resourceName?: string;
  targetType: 'self' | 'ally' | 'enemy' | 'any';
  effect: string;
}

export type SpellTargetType = 
  | 'self'
  | 'single_enemy'
  | 'single_ally'
  | 'single_any'
  | 'aoe_sphere'
  | 'aoe_cone'
  | 'aoe_line'
  | 'aoe_cube';

export type AbilityType = 'strength' | 'dexterity' | 'constitution' | 'intelligence' | 'wisdom' | 'charisma';

export function createInitialTargetingState(): TargetingState {
  return {
    selectedTarget: null,
    validTargets: [],
    targetingMode: 'none',
    actionPending: null
  };
}

export function selectTarget(
  state: TargetingState,
  target: TargetEntity | null
): TargetingState {
  return {
    ...state,
    selectedTarget: target
  };
}

export function clearTarget(state: TargetingState): TargetingState {
  return {
    ...state,
    selectedTarget: null,
    targetingMode: 'none',
    actionPending: null
  };
}

export function startTargeting(
  state: TargetingState,
  mode: TargetingMode,
  action: PendingAction,
  validTargets: TargetEntity[]
): TargetingState {
  return {
    ...state,
    targetingMode: mode,
    actionPending: action,
    validTargets,
    selectedTarget: null
  };
}

export function isValidTarget(
  entity: TargetEntity,
  mode: TargetingMode,
  sourceId: string
): boolean {
  if (!entity.isActive || entity.isUnconscious) {
    if (mode === 'heal') {
      return entity.isActive;
    }
    return false;
  }

  switch (mode) {
    case 'attack':
    case 'spell_single':
      return entity.type === 'enemy' && entity.id !== sourceId;
    
    case 'heal':
    case 'buff':
      return entity.type === 'player' || entity.type === 'companion';
    
    case 'ability':
      return true;
    
    default:
      return false;
  }
}

export function buildTargetEntityFromEnemy(enemy: {
  id: string;
  name: string;
  position: { q: number; r: number };
  currentHp: number;
  maxHp: number;
  ac: number;
  isActive: boolean;
  isUnconscious?: boolean;
  spriteUrl?: string;
}): TargetEntity {
  return {
    id: enemy.id,
    name: enemy.name,
    type: 'enemy',
    position: enemy.position,
    currentHp: enemy.currentHp,
    maxHp: enemy.maxHp,
    ac: enemy.ac,
    isActive: enemy.isActive,
    isUnconscious: enemy.isUnconscious || false,
    portraitUrl: enemy.spriteUrl
  };
}

export function buildTargetEntityFromCompanion(companion: {
  id: string;
  name: string;
  position: { q: number; r: number };
  currentHp: number;
  maxHp: number;
  ac: number;
  isActive: boolean;
  isUnconscious: boolean;
  portraitUrl?: string;
}): TargetEntity {
  return {
    id: companion.id.startsWith('companion-') ? companion.id : `companion-${companion.id}`,
    name: companion.name,
    type: 'companion',
    position: companion.position,
    currentHp: companion.currentHp,
    maxHp: companion.maxHp,
    ac: companion.ac,
    isActive: companion.isActive,
    isUnconscious: companion.isUnconscious,
    portraitUrl: companion.portraitUrl
  };
}

export function buildTargetEntityFromPlayer(player: {
  name: string;
  position: { q: number; r: number };
  currentHp: number;
  maxHp: number;
  ac: number;
  isUnconscious: boolean;
  portraitUrl?: string;
}): TargetEntity {
  return {
    id: 'player',
    name: player.name,
    type: 'player',
    position: player.position,
    currentHp: player.currentHp,
    maxHp: player.maxHp,
    ac: player.ac,
    isActive: true,
    isUnconscious: player.isUnconscious,
    portraitUrl: player.portraitUrl
  };
}

export function getTargetDisplayInfo(target: TargetEntity): {
  displayName: string;
  healthPercent: number;
  healthColor: string;
  isHostile: boolean;
} {
  const healthPercent = (target.currentHp / target.maxHp) * 100;
  
  let healthColor = '#4ade80';
  if (healthPercent < 25) healthColor = '#ef4444';
  else if (healthPercent < 50) healthColor = '#f59e0b';
  else if (healthPercent < 75) healthColor = '#eab308';
  
  return {
    displayName: target.name,
    healthPercent,
    healthColor,
    isHostile: target.type === 'enemy'
  };
}

export function findTargetByPosition(
  targets: TargetEntity[],
  position: { q: number; r: number }
): TargetEntity | null {
  return targets.find(t => 
    t.position.q === position.q && 
    t.position.r === position.r &&
    t.isActive
  ) || null;
}

export function findTargetById(
  targets: TargetEntity[],
  id: string
): TargetEntity | null {
  const normalizedId = id.startsWith('companion-') ? id : 
    targets.some(t => t.id === `companion-${id}`) ? `companion-${id}` : id;
  
  return targets.find(t => t.id === normalizedId || t.id === id) || null;
}

export function getValidTargetsForAction(
  allEntities: TargetEntity[],
  sourceId: string,
  mode: TargetingMode
): TargetEntity[] {
  return allEntities.filter(entity => 
    isValidTarget(entity, mode, sourceId)
  );
}
