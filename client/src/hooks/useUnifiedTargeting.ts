/**
 * useUnifiedTargeting - React hook for unified combat targeting
 * 
 * Provides a single interface for targeting any entity type:
 * - Players
 * - Companions (NPC party members)
 * - Enemies
 * 
 * Works with both portrait clicks and map sprite clicks.
 */

import { useState, useCallback, useMemo } from 'react';
import {
  TargetEntity,
  TargetingState,
  TargetingMode,
  PendingAction,
  createInitialTargetingState,
  selectTarget,
  clearTarget,
  startTargeting,
  getValidTargetsForAction,
  findTargetById,
  findTargetByPosition,
  buildTargetEntityFromEnemy,
  buildTargetEntityFromCompanion,
  buildTargetEntityFromPlayer,
  getTargetDisplayInfo
} from '@shared/targetingSystem';
import {
  resolveAttack,
  resolveSpell,
  resolveAbility,
  ActionResult,
  AttackParams,
  SpellParams,
  AbilityParams
} from '@shared/rulesEngine/ActionResolver';

export interface CombatEntityData {
  enemies: Array<{
    id: string;
    name: string;
    position: { q: number; r: number };
    currentHp: number;
    maxHp: number;
    ac: number;
    isActive: boolean;
    isUnconscious?: boolean;
    spriteUrl?: string;
  }>;
  companions: Array<{
    id: string;
    name: string;
    position: { q: number; r: number };
    currentHp: number;
    maxHp: number;
    ac: number;
    isActive: boolean;
    isUnconscious: boolean;
    portraitUrl?: string;
  }>;
  player: {
    name: string;
    position: { q: number; r: number };
    currentHp: number;
    maxHp: number;
    ac: number;
    isUnconscious: boolean;
    portraitUrl?: string;
  };
}

export interface UseUnifiedTargetingResult {
  targetingState: TargetingState;
  allTargets: TargetEntity[];
  selectedTarget: TargetEntity | null;
  validTargets: TargetEntity[];
  targetingMode: TargetingMode;
  
  selectTargetById: (id: string) => void;
  selectTargetByPosition: (position: { q: number; r: number }) => void;
  clearSelection: () => void;
  
  startAttackTargeting: (action: PendingAction) => void;
  startSpellTargeting: (action: PendingAction, isHealing: boolean) => void;
  startAbilityTargeting: (action: PendingAction) => void;
  cancelTargeting: () => void;
  
  executeAttack: (params: Omit<AttackParams, 'targetId' | 'targetAc'>) => ActionResult | null;
  executeSpell: (params: Omit<SpellParams, 'targetIds'>) => ActionResult[];
  executeAbility: (params: Omit<AbilityParams, 'targetId'>) => ActionResult | null;
  
  isTargetValid: (id: string) => boolean;
  getTargetInfo: (id: string) => ReturnType<typeof getTargetDisplayInfo> | null;
}

export function useUnifiedTargeting(
  entityData: CombatEntityData | null,
  sourceId: string = 'player'
): UseUnifiedTargetingResult {
  const [targetingState, setTargetingState] = useState<TargetingState>(createInitialTargetingState);

  const allTargets = useMemo((): TargetEntity[] => {
    if (!entityData) return [];

    const targets: TargetEntity[] = [];

    targets.push(buildTargetEntityFromPlayer(entityData.player));

    for (const companion of entityData.companions) {
      if (companion.isActive) {
        targets.push(buildTargetEntityFromCompanion(companion));
      }
    }

    for (const enemy of entityData.enemies) {
      if (enemy.isActive) {
        targets.push(buildTargetEntityFromEnemy(enemy));
      }
    }

    return targets;
  }, [entityData]);

  const selectTargetById = useCallback((id: string) => {
    const target = findTargetById(allTargets, id);
    setTargetingState(prev => selectTarget(prev, target));
  }, [allTargets]);

  const selectTargetByPosition = useCallback((position: { q: number; r: number }) => {
    const target = findTargetByPosition(allTargets, position);
    setTargetingState(prev => selectTarget(prev, target));
  }, [allTargets]);

  const clearSelection = useCallback(() => {
    setTargetingState(prev => clearTarget(prev));
  }, []);

  const startAttackTargeting = useCallback((action: PendingAction) => {
    const validTargets = getValidTargetsForAction(allTargets, sourceId, 'attack');
    setTargetingState(prev => startTargeting(prev, 'attack', action, validTargets));
  }, [allTargets, sourceId]);

  const startSpellTargeting = useCallback((action: PendingAction, isHealing: boolean) => {
    const mode: TargetingMode = isHealing ? 'heal' : 'spell_single';
    const validTargets = getValidTargetsForAction(allTargets, sourceId, mode);
    setTargetingState(prev => startTargeting(prev, mode, action, validTargets));
  }, [allTargets, sourceId]);

  const startAbilityTargeting = useCallback((action: PendingAction) => {
    const validTargets = getValidTargetsForAction(allTargets, sourceId, 'ability');
    setTargetingState(prev => startTargeting(prev, 'ability', action, validTargets));
  }, [allTargets, sourceId]);

  const cancelTargeting = useCallback(() => {
    setTargetingState(prev => ({
      ...prev,
      targetingMode: 'none',
      actionPending: null,
      validTargets: []
    }));
  }, []);

  const executeAttack = useCallback((params: Omit<AttackParams, 'targetId' | 'targetAc'>): ActionResult | null => {
    const target = targetingState.selectedTarget;
    if (!target) return null;

    const result = resolveAttack({
      ...params,
      targetId: target.id,
      targetAc: target.ac
    });

    clearSelection();
    return result;
  }, [targetingState.selectedTarget, clearSelection]);

  const executeSpell = useCallback((params: Omit<SpellParams, 'targetIds'>, multiTargetIds?: string[]): ActionResult[] => {
    const targetAcMap = new Map<string, number>();
    const targetSaveModMap = new Map<string, number>();
    
    allTargets.forEach(t => {
      targetAcMap.set(t.id, t.ac);
      targetSaveModMap.set(t.id, 0);
    });

    let targetIds: string[];
    
    if (multiTargetIds && multiTargetIds.length > 0) {
      targetIds = multiTargetIds;
    } else if (params.targetType === 'aoe_sphere' || params.targetType === 'aoe_cone' || 
               params.targetType === 'aoe_line' || params.targetType === 'aoe_cube') {
      targetIds = allTargets.filter(t => t.type === 'enemy' && t.isActive).map(t => t.id);
    } else {
      const target = targetingState.selectedTarget;
      if (!target) return [];
      targetIds = [target.id];
    }

    const results = resolveSpell({
      ...params,
      targetIds
    }, targetAcMap, targetSaveModMap);

    clearSelection();
    return results;
  }, [targetingState.selectedTarget, allTargets, clearSelection]);

  const executeAbility = useCallback((params: Omit<AbilityParams, 'targetId'>): ActionResult | null => {
    const target = targetingState.selectedTarget;
    
    const result = resolveAbility({
      ...params,
      targetId: target?.id
    });

    clearSelection();
    return result;
  }, [targetingState.selectedTarget, clearSelection]);

  const isTargetValid = useCallback((id: string): boolean => {
    return targetingState.validTargets.some(t => t.id === id);
  }, [targetingState.validTargets]);

  const getTargetInfo = useCallback((id: string) => {
    const target = findTargetById(allTargets, id);
    if (!target) return null;
    return getTargetDisplayInfo(target);
  }, [allTargets]);

  return {
    targetingState,
    allTargets,
    selectedTarget: targetingState.selectedTarget,
    validTargets: targetingState.validTargets,
    targetingMode: targetingState.targetingMode,
    
    selectTargetById,
    selectTargetByPosition,
    clearSelection,
    
    startAttackTargeting,
    startSpellTargeting,
    startAbilityTargeting,
    cancelTargeting,
    
    executeAttack,
    executeSpell,
    executeAbility,
    
    isTargetValid,
    getTargetInfo
  };
}
