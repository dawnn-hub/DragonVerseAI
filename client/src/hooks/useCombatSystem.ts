/**
 * useCombatSystem.ts - React hook for clean combat system
 * Provides state management and actions for combat
 */

import { useState, useCallback, useRef } from 'react';
import {
  CombatState,
  CombatEntity,
  Position,
  Attack,
  createInitialState,
  startCombat as startCombatEngine,
  moveEntity as moveEntityEngine,
  attackTarget as attackTargetEngine,
  endTurn as endTurnEngine,
  checkVictory,
  endCombat as endCombatEngine,
  processNonPlayerTurns,
  getCurrentEntity,
  isPlayerTurn as isPlayerTurnEngine,
  createPlayerEntity,
  createEnemyEntity,
  createCompanionEntity,
} from '@shared/CombatSystem';

export interface CombatSystemActions {
  startCombat: (
    player: {
      id: string;
      name: string;
      hp: number;
      maxHp: number;
      ac: number;
      dexMod: number;
      attacks: Attack[];
      spellSlots?: Record<number, { current: number; max: number }>;
      portraitUrl?: string;
    },
    companions: Array<{
      id: string;
      name: string;
      hp: number;
      maxHp: number;
      ac: number;
      speed: number;
      dexMod: number;
      attacks: Attack[];
      spellSlots?: Record<number, { current: number; max: number }>;
      portraitUrl?: string;
    }>,
    enemies: Array<{
      id: string;
      name: string;
      hp: number;
      ac: number;
      speed: number;
      dexMod: number;
      attacks: Attack[];
      portraitUrl?: string;
    }>,
    combatOrigin: Position
  ) => void;
  movePlayer: (newPosition: Position) => void;
  attackEnemy: (targetId: string, attackIndex?: number) => void;
  endPlayerTurn: () => Promise<void>;
  endCombat: () => { victory: boolean; defeatedEnemies: CombatEntity[] };
}

export interface CombatSystemHook {
  state: CombatState;
  isActive: boolean;
  isPlayerTurn: boolean;
  currentEntity: CombatEntity | null;
  player: CombatEntity | null;
  companions: CombatEntity[];
  enemies: CombatEntity[];
  combatLog: string[];
  round: number;
  actions: CombatSystemActions;
}

export function useCombatSystem(): CombatSystemHook {
  const [state, setState] = useState<CombatState>(createInitialState());
  const processingRef = useRef(false);

  const startCombat = useCallback((
    player: {
      id: string;
      name: string;
      hp: number;
      maxHp: number;
      ac: number;
      dexMod: number;
      attacks: Attack[];
      spellSlots?: Record<number, { current: number; max: number }>;
      portraitUrl?: string;
    },
    companions: Array<{
      id: string;
      name: string;
      hp: number;
      maxHp: number;
      ac: number;
      speed: number;
      dexMod: number;
      attacks: Attack[];
      spellSlots?: Record<number, { current: number; max: number }>;
      portraitUrl?: string;
    }>,
    enemies: Array<{
      id: string;
      name: string;
      hp: number;
      ac: number;
      speed: number;
      dexMod: number;
      attacks: Attack[];
      portraitUrl?: string;
    }>,
    combatOrigin: Position
  ) => {
    const playerEntity = createPlayerEntity(
      player.id,
      player.name,
      { q: 0, r: 0 },
      player.hp,
      player.maxHp,
      player.ac,
      player.dexMod,
      player.attacks,
      player.spellSlots,
      player.portraitUrl
    );

    const companionEntities = companions.map((c, i) => 
      createCompanionEntity(
        c.id,
        c.name,
        { q: -1 - i, r: 1 },
        c.hp,
        c.maxHp,
        c.ac,
        c.speed,
        c.dexMod,
        c.attacks,
        c.spellSlots,
        c.portraitUrl
      )
    );

    const enemyEntities = enemies.map((e, i) =>
      createEnemyEntity(
        e.id,
        e.name,
        { q: 2 + i, r: -1 - Math.floor(i / 2) },
        e.hp,
        e.ac,
        e.speed,
        e.dexMod,
        e.attacks,
        e.portraitUrl
      )
    );

    let newState = startCombatEngine(
      createInitialState(),
      playerEntity,
      companionEntities,
      enemyEntities,
      combatOrigin
    );

    const firstEntity = getCurrentEntity(newState);
    if (firstEntity && firstEntity.type !== 'player') {
      newState = processNonPlayerTurns(newState);
    }

    setState(newState);
  }, []);

  const movePlayer = useCallback((newPosition: Position) => {
    setState(prev => {
      if (!prev.active) return prev;
      const player = prev.entities.find(e => e.type === 'player');
      if (!player) return prev;
      return moveEntityEngine(prev, player.id, newPosition);
    });
  }, []);

  const attackEnemy = useCallback((targetId: string, attackIndex: number = 0) => {
    setState(prev => {
      if (!prev.active) return prev;
      const player = prev.entities.find(e => e.type === 'player');
      if (!player) return prev;
      return attackTargetEngine(prev, player.id, targetId, attackIndex);
    });
  }, []);

  const endPlayerTurn = useCallback(async () => {
    if (processingRef.current) return;
    processingRef.current = true;

    setState(prev => {
      if (!prev.active) return prev;

      let newState = endTurnEngine(prev);

      const result = checkVictory(newState);
      if (result !== 'ongoing') {
        processingRef.current = false;
        return endCombatEngine(newState);
      }

      newState = processNonPlayerTurns(newState);

      const finalResult = checkVictory(newState);
      if (finalResult !== 'ongoing') {
        processingRef.current = false;
        return endCombatEngine(newState);
      }

      processingRef.current = false;
      return newState;
    });
  }, []);

  const endCombatAction = useCallback(() => {
    const defeatedEnemies = state.entities.filter(
      e => e.type === 'enemy' && !e.isActive
    );
    const victory = checkVictory(state) === 'victory';
    
    setState(createInitialState());
    
    return { victory, defeatedEnemies };
  }, [state]);

  const currentEntity = getCurrentEntity(state);
  const playerTurn = isPlayerTurnEngine(state);

  return {
    state,
    isActive: state.active,
    isPlayerTurn: playerTurn,
    currentEntity,
    player: state.entities.find(e => e.type === 'player') || null,
    companions: state.entities.filter(e => e.type === 'companion'),
    enemies: state.entities.filter(e => e.type === 'enemy'),
    combatLog: state.combatLog,
    round: state.round,
    actions: {
      startCombat,
      movePlayer,
      attackEnemy,
      endPlayerTurn,
      endCombat: endCombatAction,
    },
  };
}
