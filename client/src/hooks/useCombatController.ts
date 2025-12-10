import { useState, useEffect, useCallback, useRef } from 'react';
import { CombatController, CombatEvent, CombatActor, Position, Attack, SpellSlot, EventType } from '@shared/CombatController';

export interface CombatUIState {
  isInCombat: boolean;
  phase: string;
  round: number;
  currentActorId: string | null;
  currentActorName: string | null;
  currentActorType: string | null;
  isPlayerTurn: boolean;
  turnOrder: { id: string; name: string; type: string; initiative: number; hp: number; maxHp: number; isActive: boolean }[];
  combatLog: string[];
  actors: CombatActor[];
  isVictory: boolean;
  isDefeat: boolean;
  lastEvent: CombatEvent | null;
  turnProgress: number;
}

interface PlayerData {
  id: string;
  name: string;
  position: Position;
  maxHp: number;
  currentHp: number;
  ac: number;
  speed: number;
  abilityScores: { str: number; dex: number; con: number; int: number; wis: number; cha: number };
  attacks: Attack[];
  class: string;
  level: number;
  spellSlots: Record<string, SpellSlot>;
  preparedSpells: string[];
  knownCantrips: string[];
}

interface CompanionData {
  id: string;
  name: string;
  class: string;
  level: number;
  position: Position;
  portrait?: string;
}

interface EnemyData {
  id: string;
  name: string;
  templateId?: string;
  position: Position;
  cr: number;
  isBoss?: boolean;
}

export function useCombatController() {
  const controllerRef = useRef<CombatController>(new CombatController());
  const turnStartTimeRef = useRef<number>(Date.now());
  const turnProgressIntervalRef = useRef<number | null>(null);
  
  const [uiState, setUIState] = useState<CombatUIState>({
    isInCombat: false,
    phase: 'idle',
    round: 1,
    currentActorId: null,
    currentActorName: null,
    currentActorType: null,
    isPlayerTurn: false,
    turnOrder: [],
    combatLog: [],
    actors: [],
    isVictory: false,
    isDefeat: false,
    lastEvent: null,
    turnProgress: 0,
  });
  
  const updateUIFromController = useCallback(() => {
    const controller = controllerRef.current;
    const state = controller.getState();
    const currentActor = controller.getCurrentActor();
    
    setUIState(prev => ({
      ...prev,
      isInCombat: state.phase !== 'idle' && state.phase !== 'victory' && state.phase !== 'defeat',
      phase: state.phase,
      round: state.round,
      currentActorId: state.currentActorId || null,
      currentActorName: currentActor?.name || null,
      currentActorType: currentActor?.type || null,
      isPlayerTurn: state.isPlayerTurn,
      turnOrder: state.turnOrder.map(id => {
        const actor = controller.getActor(id);
        return actor ? {
          id: actor.id,
          name: actor.name,
          type: actor.type,
          initiative: actor.initiative,
          hp: actor.currentHp,
          maxHp: actor.maxHp,
          isActive: actor.isActive && !actor.isUnconscious,
        } : { id, name: 'Unknown', type: 'enemy', initiative: 0, hp: 0, maxHp: 1, isActive: false };
      }),
      combatLog: state.log,
      actors: state.actors,
      isVictory: state.phase === 'victory',
      isDefeat: state.phase === 'defeat',
    }));
  }, []);
  
  useEffect(() => {
    const controller = controllerRef.current;
    
    const handleEvent = (event: CombatEvent) => {
      setUIState(prev => ({
        ...prev,
        lastEvent: event,
      }));
      
      if (event.type === 'turn_start') {
        turnStartTimeRef.current = Date.now();
        setUIState(prev => ({ ...prev, turnProgress: 0 }));
      }
      
      updateUIFromController();
    };
    
    const unsubscribe = controller.subscribe(handleEvent);
    
    return () => {
      unsubscribe();
      if (turnProgressIntervalRef.current) {
        clearInterval(turnProgressIntervalRef.current);
      }
    };
  }, [updateUIFromController]);
  
  useEffect(() => {
    if (uiState.isInCombat && !uiState.isPlayerTurn) {
      turnProgressIntervalRef.current = window.setInterval(() => {
        const elapsed = Date.now() - turnStartTimeRef.current;
        const progress = Math.min(100, (elapsed / 2000) * 100);
        setUIState(prev => ({ ...prev, turnProgress: progress }));
      }, 50);
    } else {
      if (turnProgressIntervalRef.current) {
        clearInterval(turnProgressIntervalRef.current);
        turnProgressIntervalRef.current = null;
      }
    }
    
    return () => {
      if (turnProgressIntervalRef.current) {
        clearInterval(turnProgressIntervalRef.current);
      }
    };
  }, [uiState.isInCombat, uiState.isPlayerTurn]);
  
  const startCombat = useCallback((
    player: PlayerData,
    companions: CompanionData[],
    enemies: EnemyData[],
    origin: Position,
    terrain: Set<string> = new Set()
  ) => {
    controllerRef.current.start(player, companions, enemies, origin, terrain);
    updateUIFromController();
  }, [updateUIFromController]);
  
  const playerAttack = useCallback((targetId: string, attackIndex: number = 0) => {
    controllerRef.current.playerAttack(targetId, attackIndex);
    updateUIFromController();
  }, [updateUIFromController]);
  
  const playerMove = useCallback((targetPos: Position) => {
    controllerRef.current.playerMove(targetPos);
    updateUIFromController();
  }, [updateUIFromController]);
  
  const playerEndTurn = useCallback(() => {
    controllerRef.current.playerEndTurn();
    updateUIFromController();
  }, [updateUIFromController]);
  
  const getActor = useCallback((id: string): CombatActor | undefined => {
    return controllerRef.current.getActor(id);
  }, []);
  
  const getActorsByType = useCallback((type: 'player' | 'companion' | 'enemy'): CombatActor[] => {
    return controllerRef.current.getActorsByType(type);
  }, []);
  
  const getOccupancy = useCallback((): Map<string, string> => {
    return controllerRef.current.getOccupancy();
  }, []);
  
  const cleanup = useCallback(() => {
    controllerRef.current.cleanup();
    setUIState({
      isInCombat: false,
      phase: 'idle',
      round: 1,
      currentActorId: null,
      currentActorName: null,
      currentActorType: null,
      isPlayerTurn: false,
      turnOrder: [],
      combatLog: [],
      actors: [],
      isVictory: false,
      isDefeat: false,
      lastEvent: null,
      turnProgress: 0,
    });
  }, []);
  
  return {
    ...uiState,
    startCombat,
    playerAttack,
    playerMove,
    playerEndTurn,
    getActor,
    getActorsByType,
    getOccupancy,
    cleanup,
  };
}
