import type { CombatPosition } from './combatAI';

export interface InitiativeCombatant {
  id: string;
  type: 'player' | 'enemy' | 'companion';
  name: string;
  initiative: number;
  dexMod: number;
  position: CombatPosition;
  isActive: boolean;
  hasActed: boolean;
  hasMoved: boolean;
  currentHp: number;
  maxHp: number;
}

export interface InitiativeState {
  combatants: InitiativeCombatant[];
  currentIndex: number;
  roundNumber: number;
  isPlayerTurn: boolean;
  turnPhase: 'movement' | 'action' | 'bonus' | 'end';
}

export function rollInitiative(dexMod: number): number {
  return Math.floor(Math.random() * 20) + 1 + dexMod;
}

export function createInitiativeState(
  playerDexMod: number,
  playerPosition: CombatPosition,
  playerHp: number,
  playerMaxHp: number,
  enemies: { id: string; name: string; dexMod: number; position: CombatPosition; currentHp: number; maxHp: number }[],
  companions: { id: string; name: string; dexMod: number; position: CombatPosition; currentHp: number; maxHp: number }[]
): InitiativeState {
  const combatants: InitiativeCombatant[] = [];

  const playerInit = rollInitiative(playerDexMod);
  combatants.push({
    id: 'player',
    type: 'player',
    name: 'You',
    initiative: playerInit,
    dexMod: playerDexMod,
    position: playerPosition,
    isActive: true,
    hasActed: false,
    hasMoved: false,
    currentHp: playerHp,
    maxHp: playerMaxHp
  });

  for (const enemy of enemies) {
    const init = rollInitiative(enemy.dexMod);
    combatants.push({
      id: enemy.id,
      type: 'enemy',
      name: enemy.name,
      initiative: init,
      dexMod: enemy.dexMod,
      position: enemy.position,
      isActive: true,
      hasActed: false,
      hasMoved: false,
      currentHp: enemy.currentHp,
      maxHp: enemy.maxHp
    });
  }

  for (const companion of companions) {
    const init = rollInitiative(companion.dexMod);
    combatants.push({
      id: companion.id,
      type: 'companion',
      name: companion.name,
      initiative: init,
      dexMod: companion.dexMod,
      position: companion.position,
      isActive: true,
      hasActed: false,
      hasMoved: false,
      currentHp: companion.currentHp,
      maxHp: companion.maxHp
    });
  }

  combatants.sort((a, b) => {
    if (b.initiative !== a.initiative) {
      return b.initiative - a.initiative;
    }
    return b.dexMod - a.dexMod;
  });

  const firstCombatant = combatants[0];

  return {
    combatants,
    currentIndex: 0,
    roundNumber: 1,
    isPlayerTurn: firstCombatant?.type === 'player',
    turnPhase: 'movement'
  };
}

export function getCurrentCombatant(state: InitiativeState): InitiativeCombatant | null {
  const activeCombatants = state.combatants.filter(c => c.isActive);
  if (activeCombatants.length === 0) return null;
  
  let index = state.currentIndex % state.combatants.length;
  while (!state.combatants[index]?.isActive) {
    index = (index + 1) % state.combatants.length;
    if (index === state.currentIndex) return null;
  }
  
  return state.combatants[index];
}

export function advanceTurn(state: InitiativeState): InitiativeState {
  const newState = { ...state };
  
  const currentCombatant = state.combatants[state.currentIndex];
  if (currentCombatant) {
    newState.combatants = state.combatants.map((c, i) => 
      i === state.currentIndex ? { ...c, hasActed: true, hasMoved: true } : c
    );
  }
  
  let nextIndex = (state.currentIndex + 1) % state.combatants.length;
  let loopCount = 0;
  
  while (!newState.combatants[nextIndex]?.isActive && loopCount < state.combatants.length) {
    nextIndex = (nextIndex + 1) % state.combatants.length;
    loopCount++;
  }
  
  if (nextIndex <= state.currentIndex || loopCount >= state.combatants.length) {
    newState.roundNumber = state.roundNumber + 1;
    newState.combatants = newState.combatants.map(c => ({
      ...c,
      hasActed: false,
      hasMoved: false
    }));
  }
  
  newState.currentIndex = nextIndex;
  newState.turnPhase = 'movement';
  
  const nextCombatant = newState.combatants[nextIndex];
  newState.isPlayerTurn = nextCombatant?.type === 'player';
  
  return newState;
}

export function markCombatantDefeated(state: InitiativeState, combatantId: string): InitiativeState {
  return {
    ...state,
    combatants: state.combatants.map(c => 
      c.id === combatantId ? { ...c, isActive: false, currentHp: 0 } : c
    )
  };
}

export function updateCombatantHp(state: InitiativeState, combatantId: string, newHp: number): InitiativeState {
  return {
    ...state,
    combatants: state.combatants.map(c => 
      c.id === combatantId ? { 
        ...c, 
        currentHp: Math.max(0, Math.min(newHp, c.maxHp)),
        isActive: newHp > 0
      } : c
    )
  };
}

export function updateCombatantPosition(state: InitiativeState, combatantId: string, newPosition: CombatPosition): InitiativeState {
  return {
    ...state,
    combatants: state.combatants.map(c => 
      c.id === combatantId ? { ...c, position: newPosition } : c
    )
  };
}

export function isCombatOver(state: InitiativeState): { over: boolean; playerWon: boolean } {
  const activeEnemies = state.combatants.filter(c => c.type === 'enemy' && c.isActive);
  const activePlayer = state.combatants.find(c => c.type === 'player' && c.isActive);
  const activeCompanions = state.combatants.filter(c => c.type === 'companion' && c.isActive);
  
  if (activeEnemies.length === 0) {
    return { over: true, playerWon: true };
  }
  
  if (!activePlayer && activeCompanions.length === 0) {
    return { over: true, playerWon: false };
  }
  
  return { over: false, playerWon: false };
}

export function getTurnOrder(state: InitiativeState): { id: string; type: 'player' | 'enemy' | 'companion'; initiative: number; name: string; isCurrent: boolean }[] {
  return state.combatants
    .filter(c => c.isActive)
    .map((c, _i, arr) => ({
      id: c.id,
      type: c.type,
      initiative: c.initiative,
      name: c.name,
      isCurrent: c.id === arr[state.currentIndex % arr.length]?.id
    }));
}

export function getNextTurnPreview(state: InitiativeState, count: number = 3): InitiativeCombatant[] {
  const preview: InitiativeCombatant[] = [];
  let index = state.currentIndex;
  
  for (let i = 0; i < count && preview.length < count; i++) {
    index = (index + 1) % state.combatants.length;
    const combatant = state.combatants[index];
    if (combatant?.isActive) {
      preview.push(combatant);
    }
  }
  
  return preview;
}

export function addCombatantMidCombat(
  state: InitiativeState,
  combatant: Omit<InitiativeCombatant, 'initiative' | 'hasActed' | 'hasMoved'>
): InitiativeState {
  const initiative = rollInitiative(combatant.dexMod);
  const newCombatant: InitiativeCombatant = {
    ...combatant,
    initiative,
    hasActed: true,
    hasMoved: true
  };
  
  const newCombatants = [...state.combatants, newCombatant];
  newCombatants.sort((a, b) => {
    if (b.initiative !== a.initiative) {
      return b.initiative - a.initiative;
    }
    return b.dexMod - a.dexMod;
  });
  
  const newCurrentIndex = newCombatants.findIndex(
    c => c.id === state.combatants[state.currentIndex]?.id
  );
  
  return {
    ...state,
    combatants: newCombatants,
    currentIndex: newCurrentIndex >= 0 ? newCurrentIndex : 0
  };
}
