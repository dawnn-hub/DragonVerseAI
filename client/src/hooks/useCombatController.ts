import { useState, useCallback, useRef, useEffect } from 'react';
import {
  CombatState,
  Combatant,
  Position,
  Attack,
  initCombat,
  rollAllInitiative,
  startCombat,
  advanceTurn,
  endCombat,
  moveCombatant,
  attackTarget,
  applyHealing,
  getCurrentCombatant,
  isPlayerTurn as checkIsPlayerTurn,
  getValidTargets,
  getValidMovePositions,
  serializeCombatState,
  deserializeCombatState,
  createPlayerCombatant,
  createCompanionCombatant,
  createCombatantFromMonster,
  getCombatantsByType,
} from '@shared/rulesEngine/CombatStateMachine';

import {
  decideTurn,
  decideCompanionTurn,
  AIDecision,
  CompanionDecision,
  getCombatantClass,
  getCombatantLevel,
} from '@shared/rulesEngine/CombatAI';

const COMBAT_STATE_STORAGE_KEY = 'combat_state_session';
const AI_TURN_DELAY_MS = 800;

interface UseCombatControllerProps {
  onVictory?: (defeatedEnemies: Combatant[], totalXP: number) => void;
  onDefeat?: () => void;
  onCombatLog?: (message: string) => void;
}

interface UseCombatControllerReturn {
  state: CombatState | null;
  isInCombat: boolean;
  isPlayerTurn: boolean;
  currentCombatant: Combatant | null;
  combatLog: string[];
  round: number;
  
  startEncounter: (player: Combatant, companions: Combatant[], enemies: Combatant[], origin: Position) => void;
  movePlayer: (position: Position) => void;
  playerAttack: (targetId: string, attackIndex?: number) => void;
  playerCastSpell: (spellId: string, targetIds: string[], spellDamage?: string, damageType?: string) => void;
  playerEndTurn: () => void;
  playerDash: () => void;
  playerDodge: () => void;
  playerDisengage: () => void;
  useItem: (itemId: string, targetId?: string) => void;
  
  processAITurns: () => Promise<void>;
  
  getValidMoveHexes: () => Position[];
  getValidAttackTargets: (attackIndex?: number) => string[];
  getCombatant: (id: string) => Combatant | undefined;
  getEnemies: () => Combatant[];
  getCompanions: () => Combatant[];
  getPlayer: () => Combatant | undefined;
  
  endCombat: () => void;
  retreatFromCombat: () => void;
  
  saveCombatState: () => void;
  loadCombatState: () => boolean;
  clearSavedCombatState: () => void;
}

function useCombatController(props: UseCombatControllerProps = {}): UseCombatControllerReturn {
  const { onVictory, onDefeat, onCombatLog } = props;
  
  const [state, setState] = useState<CombatState | null>(null);
  const processingAIRef = useRef(false);
  const onVictoryRef = useRef(onVictory);
  const onDefeatRef = useRef(onDefeat);
  const onCombatLogRef = useRef(onCombatLog);
  
  useEffect(() => {
    onVictoryRef.current = onVictory;
    onDefeatRef.current = onDefeat;
    onCombatLogRef.current = onCombatLog;
  }, [onVictory, onDefeat, onCombatLog]);
  
  const isInCombat = state?.phase === 'in_progress';
  const isPlayerTurnNow = state ? checkIsPlayerTurn(state) : false;
  const currentCombatant = state ? getCurrentCombatant(state) : null;
  const combatLog = state?.combatLog.map(entry => entry.message) ?? [];
  const round = state?.round ?? 0;
  
  const logMessage = useCallback((message: string) => {
    if (onCombatLogRef.current) {
      onCombatLogRef.current(message);
    }
  }, []);
  
  const checkCombatEnd = useCallback((newState: CombatState) => {
    if (newState.phase === 'victory') {
      const defeatedEnemies = Array.from(newState.combatants.values()).filter(
        c => c.type === 'enemy' && !c.isActive
      );
      const totalXP = defeatedEnemies.reduce((sum, e) => {
        return sum + 100;
      }, 0);
      onVictoryRef.current?.(defeatedEnemies, totalXP);
    } else if (newState.phase === 'defeat') {
      onDefeatRef.current?.();
    }
  }, []);
  
  const startEncounter = useCallback((
    player: Combatant,
    companions: Combatant[],
    enemies: Combatant[],
    origin: Position
  ) => {
    let combatState = initCombat(player, companions, enemies, origin);
    logMessage('Combat begins!');
    
    combatState = rollAllInitiative(combatState);
    combatState.combatLog.forEach(entry => {
      if (entry.type === 'initiative') {
        logMessage(entry.message);
      }
    });
    
    combatState = startCombat(combatState);
    logMessage(`Round ${combatState.round} begins!`);
    
    setState(combatState);
  }, [logMessage]);
  
  const movePlayer = useCallback((position: Position) => {
    setState(prevState => {
      if (!prevState || prevState.phase !== 'in_progress') return prevState;
      
      const player = getPlayer();
      if (!player) return prevState;
      
      const newState = moveCombatant(prevState, player.id, position);
      const lastLog = newState.combatLog[newState.combatLog.length - 1];
      if (lastLog) logMessage(lastLog.message);
      
      return newState;
    });
  }, [logMessage]);
  
  const playerAttack = useCallback((targetId: string, attackIndex: number = 0) => {
    setState(prevState => {
      if (!prevState || prevState.phase !== 'in_progress') return prevState;
      
      const player = Array.from(prevState.combatants.values()).find(c => c.type === 'player');
      if (!player) return prevState;
      
      const newState = attackTarget(prevState, player.id, targetId, attackIndex);
      
      const newLogs = newState.combatLog.slice(prevState.combatLog.length);
      newLogs.forEach(entry => logMessage(entry.message));
      
      checkCombatEnd(newState);
      return newState;
    });
  }, [logMessage, checkCombatEnd]);
  
  const playerCastSpell = useCallback((spellId: string, targetIds: string[], spellDamage?: string, damageType?: string) => {
    setState(prevState => {
      if (!prevState || prevState.phase !== 'in_progress') return prevState;
      
      const player = Array.from(prevState.combatants.values()).find(c => c.type === 'player');
      if (!player) return prevState;
      
      let newState = prevState;
      const updatedCombatants = new Map(prevState.combatants);
      
      updatedCombatants.set(player.id, {
        ...player,
        actionUsed: true,
      });
      newState = { ...newState, combatants: updatedCombatants };
      
      if (spellDamage && targetIds.length > 0) {
        const dmgType = damageType || 'force';
        
        for (const targetId of targetIds) {
          const target = updatedCombatants.get(targetId);
          if (!target || target.currentHp <= 0) continue;
          
          const diceMatch = spellDamage.match(/(\d+)?d(\d+)(?:\s*([+-])\s*(\d+))?/i);
          let damage = 0;
          let rollStr = '';
          
          if (diceMatch) {
            const count = parseInt(diceMatch[1]) || 1;
            const sides = parseInt(diceMatch[2]);
            const sign = diceMatch[3] === '-' ? -1 : 1;
            const modifier = (parseInt(diceMatch[4]) || 0) * sign;
            
            const rolls: number[] = [];
            for (let i = 0; i < count; i++) {
              rolls.push(Math.floor(Math.random() * sides) + 1);
            }
            damage = Math.max(1, rolls.reduce((a, b) => a + b, 0) + modifier);
            rollStr = `(${rolls.join('+')}${modifier !== 0 ? (modifier > 0 ? '+' : '') + modifier : ''})`;
          } else {
            damage = parseInt(spellDamage) || 0;
          }
          
          const newHp = Math.max(0, target.currentHp - damage);
          updatedCombatants.set(targetId, {
            ...target,
            currentHp: newHp,
          });
          
          if (newHp <= 0) {
            logMessage(`${player.name} casts ${spellId} on ${target.name} for ${damage} ${dmgType} damage ${rollStr}! ${target.name} is defeated!`);
          } else {
            logMessage(`${player.name} casts ${spellId} on ${target.name} for ${damage} ${dmgType} damage ${rollStr}!`);
          }
        }
        
        newState = { ...newState, combatants: updatedCombatants };
      } else {
        logMessage(`${player.name} casts ${spellId}!`);
      }
      
      checkCombatEnd(newState);
      return newState;
    });
  }, [logMessage, checkCombatEnd]);
  
  const playerEndTurn = useCallback(() => {
    setState(prevState => {
      if (!prevState || prevState.phase !== 'in_progress') return prevState;
      
      const newState = advanceTurn(prevState);
      const newLogs = newState.combatLog.slice(prevState.combatLog.length);
      newLogs.forEach(entry => logMessage(entry.message));
      
      checkCombatEnd(newState);
      return newState;
    });
  }, [logMessage, checkCombatEnd]);
  
  const playerDash = useCallback(() => {
    setState(prevState => {
      if (!prevState || prevState.phase !== 'in_progress') return prevState;
      
      const player = Array.from(prevState.combatants.values()).find(c => c.type === 'player');
      if (!player || player.actionUsed) return prevState;
      
      const updatedCombatants = new Map(prevState.combatants);
      updatedCombatants.set(player.id, {
        ...player,
        speed: player.speed * 2,
        actionUsed: true,
      });
      
      logMessage(`${player.name} uses Dash! Movement doubled for this turn.`);
      
      return {
        ...prevState,
        combatants: updatedCombatants,
      };
    });
  }, [logMessage]);
  
  const playerDodge = useCallback(() => {
    setState(prevState => {
      if (!prevState || prevState.phase !== 'in_progress') return prevState;
      
      const player = Array.from(prevState.combatants.values()).find(c => c.type === 'player');
      if (!player || player.actionUsed) return prevState;
      
      const updatedCombatants = new Map(prevState.combatants);
      updatedCombatants.set(player.id, {
        ...player,
        isDodging: true,
        actionUsed: true,
      });
      
      logMessage(`${player.name} takes the Dodge action! Attacks against them have disadvantage.`);
      
      return {
        ...prevState,
        combatants: updatedCombatants,
      };
    });
  }, [logMessage]);
  
  const playerDisengage = useCallback(() => {
    setState(prevState => {
      if (!prevState || prevState.phase !== 'in_progress') return prevState;
      
      const player = Array.from(prevState.combatants.values()).find(c => c.type === 'player');
      if (!player || player.actionUsed) return prevState;
      
      const updatedCombatants = new Map(prevState.combatants);
      updatedCombatants.set(player.id, {
        ...player,
        usedDisengage: true,
        actionUsed: true,
      });
      
      logMessage(`${player.name} takes the Disengage action! No opportunity attacks this turn.`);
      
      return {
        ...prevState,
        combatants: updatedCombatants,
      };
    });
  }, [logMessage]);
  
  const useItem = useCallback((itemId: string, targetId?: string) => {
    setState(prevState => {
      if (!prevState || prevState.phase !== 'in_progress') return prevState;
      
      const player = Array.from(prevState.combatants.values()).find(c => c.type === 'player');
      if (!player) return prevState;
      
      logMessage(`${player.name} uses ${itemId}.`);
      
      if (itemId.toLowerCase().includes('potion') && itemId.toLowerCase().includes('healing')) {
        const healingAmount = 7;
        const target = targetId ? prevState.combatants.get(targetId) : player;
        if (target) {
          return applyHealing(prevState, target.id, healingAmount, itemId);
        }
      }
      
      return prevState;
    });
  }, [logMessage]);
  
  const executeAIDecision = useCallback((
    currentState: CombatState,
    combatant: Combatant,
    decision: AIDecision | CompanionDecision
  ): CombatState => {
    let newState = currentState;
    
    if (decision.moveToPosition) {
      newState = moveCombatant(newState, combatant.id, decision.moveToPosition);
    }
    
    switch (decision.action) {
      case 'attack':
        if (decision.targetId) {
          newState = attackTarget(newState, combatant.id, decision.targetId, 0);
        }
        break;
      case 'dash':
        const updatedCombatants = new Map(newState.combatants);
        const currentCombatantData = updatedCombatants.get(combatant.id);
        if (currentCombatantData) {
          updatedCombatants.set(combatant.id, {
            ...currentCombatantData,
            speed: currentCombatantData.speed * 2,
            actionUsed: true,
          });
          newState = { ...newState, combatants: updatedCombatants };
        }
        break;
      case 'dodge':
        const dodgeCombatants = new Map(newState.combatants);
        const dodgingCombatant = dodgeCombatants.get(combatant.id);
        if (dodgingCombatant) {
          dodgeCombatants.set(combatant.id, {
            ...dodgingCombatant,
            isDodging: true,
            actionUsed: true,
          });
          newState = { ...newState, combatants: dodgeCombatants };
        }
        break;
      case 'disengage':
        const disengageCombatants = new Map(newState.combatants);
        const disengagingCombatant = disengageCombatants.get(combatant.id);
        if (disengagingCombatant) {
          disengageCombatants.set(combatant.id, {
            ...disengagingCombatant,
            usedDisengage: true,
            actionUsed: true,
          });
          newState = { ...newState, combatants: disengageCombatants };
        }
        break;
    }
    
    return newState;
  }, []);
  
  const processAITurns = useCallback(async () => {
    if (processingAIRef.current) return;
    processingAIRef.current = true;
    
    try {
      let currentState = state;
      
      while (currentState && 
             currentState.phase === 'in_progress' && 
             !checkIsPlayerTurn(currentState)) {
        const current = getCurrentCombatant(currentState);
        if (!current) break;
        
        await new Promise(resolve => setTimeout(resolve, AI_TURN_DELAY_MS));
        
        let decision: AIDecision | CompanionDecision;
        
        if (current.type === 'enemy') {
          decision = decideTurn(current, currentState);
          logMessage(`${current.name}: ${decision.reasoning}`);
        } else if (current.type === 'companion') {
          const companionClass = getCombatantClass(current);
          const companionLevel = getCombatantLevel(current);
          decision = decideCompanionTurn(current, currentState, companionClass, companionLevel);
          logMessage(`${current.name}: ${decision.reasoning}`);
        } else {
          break;
        }
        
        currentState = executeAIDecision(currentState, current, decision);
        
        const newLogs = currentState.combatLog.slice(state?.combatLog.length ?? 0);
        newLogs.forEach(entry => logMessage(entry.message));
        
        currentState = advanceTurn(currentState);
        
        checkCombatEnd(currentState);
        
        if (currentState.phase !== 'in_progress') {
          setState(currentState);
          break;
        }
        
        setState(currentState);
        
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    } finally {
      processingAIRef.current = false;
    }
  }, [state, logMessage, checkCombatEnd, executeAIDecision]);
  
  useEffect(() => {
    if (state && 
        state.phase === 'in_progress' && 
        !checkIsPlayerTurn(state) && 
        !processingAIRef.current) {
      processAITurns();
    }
  }, [state, processAITurns]);
  
  const getValidMoveHexes = useCallback((): Position[] => {
    if (!state) return [];
    const player = Array.from(state.combatants.values()).find(c => c.type === 'player');
    if (!player) return [];
    return getValidMovePositions(state, player.id);
  }, [state]);
  
  const getValidAttackTargets = useCallback((attackIndex: number = 0): string[] => {
    if (!state) return [];
    const player = Array.from(state.combatants.values()).find(c => c.type === 'player');
    if (!player) return [];
    return getValidTargets(state, player.id, attackIndex);
  }, [state]);
  
  const getCombatant = useCallback((id: string): Combatant | undefined => {
    return state?.combatants.get(id);
  }, [state]);
  
  const getEnemies = useCallback((): Combatant[] => {
    if (!state) return [];
    return getCombatantsByType(state, 'enemy');
  }, [state]);
  
  const getCompanions = useCallback((): Combatant[] => {
    if (!state) return [];
    return getCombatantsByType(state, 'companion');
  }, [state]);
  
  const getPlayer = useCallback((): Combatant | undefined => {
    if (!state) return undefined;
    return Array.from(state.combatants.values()).find(c => c.type === 'player');
  }, [state]);
  
  const endCombatAction = useCallback(() => {
    setState(prevState => {
      if (!prevState) return prevState;
      const newState = endCombat(prevState, 'victory');
      checkCombatEnd(newState);
      return newState;
    });
  }, [checkCombatEnd]);
  
  const retreatFromCombat = useCallback(() => {
    setState(prevState => {
      if (!prevState) return prevState;
      logMessage('The party retreats from combat!');
      return endCombat(prevState, 'defeat');
    });
  }, [logMessage]);
  
  const saveCombatState = useCallback(() => {
    if (!state) return;
    try {
      const serialized = serializeCombatState(state);
      sessionStorage.setItem(COMBAT_STATE_STORAGE_KEY, serialized);
    } catch (error) {
      console.error('Failed to save combat state:', error);
    }
  }, [state]);
  
  const loadCombatState = useCallback((): boolean => {
    try {
      const saved = sessionStorage.getItem(COMBAT_STATE_STORAGE_KEY);
      if (!saved) return false;
      
      const loadedState = deserializeCombatState(saved);
      setState(loadedState);
      return true;
    } catch (error) {
      console.error('Failed to load combat state:', error);
      return false;
    }
  }, []);
  
  const clearSavedCombatState = useCallback(() => {
    sessionStorage.removeItem(COMBAT_STATE_STORAGE_KEY);
  }, []);
  
  useEffect(() => {
    if (state && state.phase === 'in_progress') {
      saveCombatState();
    }
  }, [state, saveCombatState]);
  
  return {
    state,
    isInCombat,
    isPlayerTurn: isPlayerTurnNow,
    currentCombatant,
    combatLog,
    round,
    
    startEncounter,
    movePlayer,
    playerAttack,
    playerCastSpell,
    playerEndTurn,
    playerDash,
    playerDodge,
    playerDisengage,
    useItem,
    
    processAITurns,
    
    getValidMoveHexes,
    getValidAttackTargets,
    getCombatant,
    getEnemies,
    getCompanions,
    getPlayer,
    
    endCombat: endCombatAction,
    retreatFromCombat,
    
    saveCombatState,
    loadCombatState,
    clearSavedCombatState,
  };
}

export default useCombatController;

export {
  useCombatController,
  type UseCombatControllerProps,
  type UseCombatControllerReturn,
  type CombatState,
  type Combatant,
  type Position,
  type Attack,
  createPlayerCombatant,
  createCompanionCombatant,
  createCombatantFromMonster,
};
