/**
 * CombatSystem.ts - Clean D&D 5E Combat Engine
 * Single source of truth for all combat state
 * Following Grok's architecture: entities, turnOrder, currentTurnIndex
 */

export interface Position {
  q: number;
  r: number;
}

export interface Attack {
  name: string;
  toHit: number;
  damage: string;
  range: number;
  type: 'melee' | 'ranged';
}

export interface CombatEntity {
  id: string;
  name: string;
  type: 'player' | 'companion' | 'enemy';
  position: Position;
  hp: number;
  maxHp: number;
  tempHp: number;
  ac: number;
  speed: number;
  initiative: number;
  initiativeMod: number;
  attacks: Attack[];
  isActive: boolean;
  conditions: string[];
  portraitUrl?: string;
  spellSlots?: Record<number, { current: number; max: number }>;
  movementUsed: number;
  actionUsed: boolean;
  bonusActionUsed: boolean;
  reactionUsed: boolean;
}

export interface CombatState {
  active: boolean;
  entities: CombatEntity[];
  turnOrder: string[];
  currentTurnIndex: number;
  round: number;
  combatLog: string[];
  combatOrigin: Position;
}

export interface TurnResult {
  logs: string[];
  damageDealt: number;
  targetId?: string;
  moved: boolean;
  newPosition?: Position;
}

export function rollDice(sides: number): number {
  return Math.floor(Math.random() * sides) + 1;
}

export function rollD20(): number {
  return rollDice(20);
}

export function parseDamage(diceStr: string): number {
  const match = diceStr.match(/(\d+)?d(\d+)(?:\s*\+\s*(\d+))?/i);
  if (!match) return parseInt(diceStr) || 1;
  
  const numDice = parseInt(match[1]) || 1;
  const sides = parseInt(match[2]);
  const modifier = parseInt(match[3]) || 0;
  
  let total = modifier;
  for (let i = 0; i < numDice; i++) {
    total += rollDice(sides);
  }
  return Math.max(1, total);
}

export function hexDistance(a: Position, b: Position): number {
  const dx = Math.abs(a.q - b.q);
  const dy = Math.abs(a.r - b.r);
  const dz = Math.abs((-a.q - a.r) - (-b.q - b.r));
  return Math.max(dx, dy, dz);
}

export function createInitialState(): CombatState {
  return {
    active: false,
    entities: [],
    turnOrder: [],
    currentTurnIndex: 0,
    round: 1,
    combatLog: [],
    combatOrigin: { q: 0, r: 0 },
  };
}

export function rollInitiative(entities: CombatEntity[]): CombatEntity[] {
  return entities.map(entity => ({
    ...entity,
    initiative: rollD20() + entity.initiativeMod,
  }));
}

export function sortTurnOrder(entities: CombatEntity[]): string[] {
  return [...entities]
    .filter(e => e.isActive)
    .sort((a, b) => b.initiative - a.initiative)
    .map(e => e.id);
}

export function startCombat(
  state: CombatState,
  playerEntity: CombatEntity,
  companions: CombatEntity[],
  enemies: CombatEntity[],
  combatOrigin: Position
): CombatState {
  const allEntities = [playerEntity, ...companions, ...enemies];
  const entitiesWithInitiative = rollInitiative(allEntities);
  const turnOrder = sortTurnOrder(entitiesWithInitiative);
  
  const logs: string[] = [
    `--- Combat Begins! ---`,
    ...entitiesWithInitiative.map(e => `${e.name} rolls ${e.initiative} initiative`),
  ];

  return {
    active: true,
    entities: entitiesWithInitiative,
    turnOrder,
    currentTurnIndex: 0,
    round: 1,
    combatLog: logs,
    combatOrigin,
  };
}

export function getCurrentEntity(state: CombatState): CombatEntity | null {
  if (!state.active || state.turnOrder.length === 0) return null;
  const currentId = state.turnOrder[state.currentTurnIndex];
  return state.entities.find(e => e.id === currentId) || null;
}

export function isPlayerTurn(state: CombatState): boolean {
  const current = getCurrentEntity(state);
  return current?.type === 'player';
}

export function moveEntity(
  state: CombatState,
  entityId: string,
  newPosition: Position
): CombatState {
  const entity = state.entities.find(e => e.id === entityId);
  if (!entity || !entity.isActive) return state;

  const distance = hexDistance(entity.position, newPosition) * 5;
  const remainingSpeed = entity.speed - entity.movementUsed;
  
  if (distance > remainingSpeed) {
    return {
      ...state,
      combatLog: [...state.combatLog, `${entity.name} cannot move that far (${distance}ft > ${remainingSpeed}ft remaining)`],
    };
  }

  const updatedEntities = state.entities.map(e =>
    e.id === entityId
      ? { ...e, position: newPosition, movementUsed: e.movementUsed + distance }
      : e
  );

  return {
    ...state,
    entities: updatedEntities,
    combatLog: [...state.combatLog, `${entity.name} moves ${distance}ft`],
  };
}

export function attackTarget(
  state: CombatState,
  attackerId: string,
  targetId: string,
  attackIndex: number = 0
): CombatState {
  const attacker = state.entities.find(e => e.id === attackerId);
  const target = state.entities.find(e => e.id === targetId);
  
  if (!attacker || !target || !attacker.isActive || !target.isActive) {
    return state;
  }

  if (attacker.actionUsed) {
    return {
      ...state,
      combatLog: [...state.combatLog, `${attacker.name} has already used their action`],
    };
  }

  const attack = attacker.attacks[attackIndex] || attacker.attacks[0];
  if (!attack) {
    return {
      ...state,
      combatLog: [...state.combatLog, `${attacker.name} has no attacks available`],
    };
  }

  const distance = hexDistance(attacker.position, target.position) * 5;
  if (distance > attack.range) {
    return {
      ...state,
      combatLog: [...state.combatLog, `${target.name} is out of range (${distance}ft > ${attack.range}ft)`],
    };
  }

  const attackRoll = rollD20();
  const isCrit = attackRoll === 20;
  const isCritFail = attackRoll === 1;
  const totalAttack = attackRoll + attack.toHit;
  
  const logs: string[] = [];
  let updatedEntities = state.entities;

  if (isCrit || (!isCritFail && totalAttack >= target.ac)) {
    let damage = parseDamage(attack.damage);
    if (isCrit) damage *= 2;

    const newHp = Math.max(0, target.hp - damage);
    const defeated = newHp <= 0;

    updatedEntities = state.entities.map(e => {
      if (e.id === targetId) {
        return { ...e, hp: newHp, isActive: !defeated };
      }
      if (e.id === attackerId) {
        return { ...e, actionUsed: true };
      }
      return e;
    });

    if (isCrit) {
      logs.push(`CRITICAL! ${attacker.name} hits ${target.name} for ${damage} damage!`);
    } else {
      logs.push(`${attacker.name} hits ${target.name} (${totalAttack} vs AC ${target.ac}) for ${damage} damage!`);
    }

    if (defeated) {
      logs.push(`${target.name} is defeated!`);
    }
  } else {
    updatedEntities = state.entities.map(e =>
      e.id === attackerId ? { ...e, actionUsed: true } : e
    );
    logs.push(`${attacker.name} misses ${target.name} (${totalAttack} vs AC ${target.ac})`);
  }

  return {
    ...state,
    entities: updatedEntities,
    combatLog: [...state.combatLog, ...logs],
  };
}

export function endTurn(state: CombatState): CombatState {
  if (!state.active) return state;

  let newIndex = state.currentTurnIndex + 1;
  let newRound = state.round;
  const logs: string[] = [];

  if (newIndex >= state.turnOrder.length) {
    newIndex = 0;
    newRound++;
    logs.push(`--- Round ${newRound} ---`);
  }

  const updatedEntities = state.entities.map(e => {
    const isNextTurn = e.id === state.turnOrder[newIndex];
    if (isNextTurn) {
      return {
        ...e,
        movementUsed: 0,
        actionUsed: false,
        bonusActionUsed: false,
        reactionUsed: false,
      };
    }
    return e;
  });

  const activeIds = new Set(updatedEntities.filter(e => e.isActive).map(e => e.id));
  const validTurnOrder = state.turnOrder.filter(id => activeIds.has(id));

  if (newIndex >= validTurnOrder.length) {
    newIndex = 0;
  }

  return {
    ...state,
    entities: updatedEntities,
    turnOrder: validTurnOrder,
    currentTurnIndex: newIndex,
    round: newRound,
    combatLog: [...state.combatLog, ...logs],
  };
}

export function checkVictory(state: CombatState): 'ongoing' | 'victory' | 'defeat' {
  if (!state.active) return 'ongoing';

  const player = state.entities.find(e => e.type === 'player');
  const enemies = state.entities.filter(e => e.type === 'enemy');
  
  if (!player || !player.isActive) {
    const activeCompanions = state.entities.filter(e => e.type === 'companion' && e.isActive);
    if (activeCompanions.length === 0) return 'defeat';
  }

  const activeEnemies = enemies.filter(e => e.isActive);
  if (activeEnemies.length === 0) return 'victory';

  return 'ongoing';
}

export function endCombat(state: CombatState): CombatState {
  return {
    ...state,
    active: false,
    combatLog: [...state.combatLog, `--- Combat Ends ---`],
  };
}

export function findNearestTarget(
  entity: CombatEntity,
  targets: CombatEntity[]
): CombatEntity | null {
  const activeTargets = targets.filter(t => t.isActive && t.id !== entity.id);
  if (activeTargets.length === 0) return null;

  return activeTargets.reduce((nearest, current) => {
    const nearestDist = hexDistance(entity.position, nearest.position);
    const currentDist = hexDistance(entity.position, current.position);
    return currentDist < nearestDist ? current : nearest;
  });
}

export function calculateMoveToward(
  from: Position,
  to: Position,
  maxDistance: number
): Position {
  const dist = hexDistance(from, to);
  if (dist === 0) return from;

  const hexesToMove = Math.min(Math.floor(maxDistance / 5), dist - 1);
  if (hexesToMove <= 0) return from;

  // Use axial coordinate direction vectors for proper hex grid movement
  // Get the direction in cube coordinates, then convert back to axial
  const dq = to.q - from.q;
  const dr = to.r - from.r;
  const ds = (-dq - dr) - (-from.q - from.r - (-to.q - to.r)); // s = -q - r
  
  // Normalize to unit direction (-1, 0, or 1 for each axis)
  const signQ = dq === 0 ? 0 : (dq > 0 ? 1 : -1);
  const signR = dr === 0 ? 0 : (dr > 0 ? 1 : -1);
  
  // Move step by step in hex grid
  let currentQ = from.q;
  let currentR = from.r;
  
  for (let step = 0; step < hexesToMove; step++) {
    // Calculate remaining distance to target
    const remainingQ = to.q - currentQ;
    const remainingR = to.r - currentR;
    
    // Choose primary direction based on larger remaining distance
    if (Math.abs(remainingQ) >= Math.abs(remainingR)) {
      currentQ += remainingQ > 0 ? 1 : (remainingQ < 0 ? -1 : 0);
    } else {
      currentR += remainingR > 0 ? 1 : (remainingR < 0 ? -1 : 0);
    }
  }

  return {
    q: currentQ,
    r: currentR,
  };
}

export function processEnemyTurn(state: CombatState, enemyId: string): CombatState {
  const enemy = state.entities.find(e => e.id === enemyId);
  if (!enemy || !enemy.isActive || enemy.type !== 'enemy') {
    return endTurn(state);
  }

  const targets = state.entities.filter(e => 
    (e.type === 'player' || e.type === 'companion') && e.isActive
  );

  const target = findNearestTarget(enemy, targets);
  if (!target) {
    return endTurn({
      ...state,
      combatLog: [...state.combatLog, `${enemy.name} finds no targets`],
    });
  }

  let currentState = state;
  const logs: string[] = [];
  
  const distanceToTarget = hexDistance(enemy.position, target.position) * 5;
  const attack = enemy.attacks[0];
  const attackRange = attack?.range || 5;

  if (distanceToTarget > attackRange) {
    const remainingSpeed = enemy.speed - enemy.movementUsed;
    const newPosition = calculateMoveToward(enemy.position, target.position, remainingSpeed);
    
    if (newPosition.q !== enemy.position.q || newPosition.r !== enemy.position.r) {
      const moveDistance = hexDistance(enemy.position, newPosition) * 5;
      logs.push(`${enemy.name} moves ${moveDistance}ft toward ${target.name}`);
      
      currentState = {
        ...currentState,
        entities: currentState.entities.map(e =>
          e.id === enemyId
            ? { ...e, position: newPosition, movementUsed: e.movementUsed + moveDistance }
            : e
        ),
      };
    }
  }

  const updatedEnemy = currentState.entities.find(e => e.id === enemyId)!;
  const newDistance = hexDistance(updatedEnemy.position, target.position) * 5;

  if (newDistance <= attackRange && attack) {
    currentState = attackTarget(currentState, enemyId, target.id, 0);
  } else if (newDistance > attackRange) {
    logs.push(`${enemy.name} cannot reach ${target.name} (${newDistance}ft away)`);
  }

  currentState = {
    ...currentState,
    combatLog: [...currentState.combatLog, ...logs],
  };

  return endTurn(currentState);
}

export function processCompanionTurn(state: CombatState, companionId: string): CombatState {
  const companion = state.entities.find(e => e.id === companionId);
  if (!companion || !companion.isActive || companion.type !== 'companion') {
    return endTurn(state);
  }

  const enemies = state.entities.filter(e => e.type === 'enemy' && e.isActive);
  const target = findNearestTarget(companion, enemies);
  
  if (!target) {
    return endTurn({
      ...state,
      combatLog: [...state.combatLog, `${companion.name} finds no enemies to attack`],
    });
  }

  let currentState = state;
  const logs: string[] = [];

  const distanceToTarget = hexDistance(companion.position, target.position) * 5;
  const attack = companion.attacks[0];
  const attackRange = attack?.range || 5;

  if (distanceToTarget > attackRange) {
    const remainingSpeed = companion.speed - companion.movementUsed;
    const newPosition = calculateMoveToward(companion.position, target.position, remainingSpeed);
    
    if (newPosition.q !== companion.position.q || newPosition.r !== companion.position.r) {
      const moveDistance = hexDistance(companion.position, newPosition) * 5;
      logs.push(`${companion.name} moves ${moveDistance}ft toward ${target.name}`);
      
      currentState = {
        ...currentState,
        entities: currentState.entities.map(e =>
          e.id === companionId
            ? { ...e, position: newPosition, movementUsed: e.movementUsed + moveDistance }
            : e
        ),
      };
    }
  }

  const updatedCompanion = currentState.entities.find(e => e.id === companionId)!;
  const newDistance = hexDistance(updatedCompanion.position, target.position) * 5;

  if (newDistance <= attackRange && attack) {
    currentState = attackTarget(currentState, companionId, target.id, 0);
  } else {
    logs.push(`${companion.name} cannot reach ${target.name}`);
  }

  currentState = {
    ...currentState,
    combatLog: [...currentState.combatLog, ...logs],
  };

  return endTurn(currentState);
}

export function processNonPlayerTurns(state: CombatState): CombatState {
  let currentState = state;
  
  while (currentState.active) {
    const current = getCurrentEntity(currentState);
    if (!current) break;
    
    if (current.type === 'player') {
      break;
    }
    
    if (current.type === 'enemy') {
      currentState = processEnemyTurn(currentState, current.id);
    } else if (current.type === 'companion') {
      currentState = processCompanionTurn(currentState, current.id);
    } else {
      currentState = endTurn(currentState);
    }

    const result = checkVictory(currentState);
    if (result !== 'ongoing') {
      currentState = endCombat(currentState);
      break;
    }
  }

  return currentState;
}

export function createPlayerEntity(
  id: string,
  name: string,
  position: Position,
  hp: number,
  maxHp: number,
  ac: number,
  dexMod: number,
  attacks: Attack[],
  spellSlots?: Record<number, { current: number; max: number }>,
  portraitUrl?: string
): CombatEntity {
  return {
    id,
    name,
    type: 'player',
    position,
    hp,
    maxHp,
    tempHp: 0,
    ac,
    speed: 30,
    initiative: 0,
    initiativeMod: dexMod,
    attacks,
    isActive: true,
    conditions: [],
    spellSlots,
    portraitUrl,
    movementUsed: 0,
    actionUsed: false,
    bonusActionUsed: false,
    reactionUsed: false,
  };
}

export function createEnemyEntity(
  id: string,
  name: string,
  position: Position,
  hp: number,
  ac: number,
  speed: number,
  dexMod: number,
  attacks: Attack[],
  portraitUrl?: string
): CombatEntity {
  return {
    id,
    name,
    type: 'enemy',
    position,
    hp,
    maxHp: hp,
    tempHp: 0,
    ac,
    speed,
    initiative: 0,
    initiativeMod: dexMod,
    attacks,
    isActive: true,
    conditions: [],
    portraitUrl,
    movementUsed: 0,
    actionUsed: false,
    bonusActionUsed: false,
    reactionUsed: false,
  };
}

export function createCompanionEntity(
  id: string,
  name: string,
  position: Position,
  hp: number,
  maxHp: number,
  ac: number,
  speed: number,
  dexMod: number,
  attacks: Attack[],
  spellSlots?: Record<number, { current: number; max: number }>,
  portraitUrl?: string
): CombatEntity {
  return {
    id,
    name,
    type: 'companion',
    position,
    hp,
    maxHp,
    tempHp: 0,
    ac,
    speed,
    initiative: 0,
    initiativeMod: dexMod,
    attacks,
    isActive: true,
    conditions: [],
    spellSlots,
    portraitUrl,
    movementUsed: 0,
    actionUsed: false,
    bonusActionUsed: false,
    reactionUsed: false,
  };
}
