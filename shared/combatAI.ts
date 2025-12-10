export interface CombatPosition {
  q: number;
  r: number;
}

export interface CombatGridCell {
  q: number;
  r: number;
  isWalkable: boolean;
  isOccupied: boolean;
  occupiedBy?: string;
  terrain?: string;
  movementCost: number;
}

export interface CombatGrid {
  cells: Map<string, CombatGridCell>;
  playerPosition: CombatPosition;
  combatOrigin: CombatPosition;
  gridRadius: number;
}

export interface AIEnemy {
  id: string;
  name: string;
  position: CombatPosition;
  speed: number;
  movementRemaining: number;
  isActive: boolean;
  aiType: 'melee' | 'ranged' | 'caster' | 'support';
  preferredRange: number;
  attacks: {
    name: string;
    damage: string;
    toHit: number;
    range?: { type: string; normal: number; long?: number };
  }[];
  abilities?: {
    name: string;
    type: 'attack' | 'buff' | 'debuff' | 'movement';
    cooldown: number;
    currentCooldown: number;
    range: number;
    condition?: (enemy: AIEnemy, playerPos: CombatPosition) => boolean;
  }[];
  hasActed?: boolean;
  hasMoved?: boolean;
  int?: number;
  wis?: number;
}

export interface CombatTarget {
  id: string;
  type: 'player' | 'companion';
  position: CombatPosition;
  currentHp: number;
  maxHp: number;
  ac: number;
  role?: 'tank' | 'healer' | 'striker' | 'controller' | 'support';
  isUnconscious?: boolean;
  isConcentrating?: boolean;
  threatLevel?: number;
}

export interface ThreatAssessment {
  target: CombatTarget;
  threatScore: number;
  distance: number;
  reasoning: string;
}

const ROLE_THREAT_PRIORITY: Record<string, number> = {
  healer: 100,
  controller: 80,
  support: 70,
  striker: 50,
  tank: 20,
};

export function assessThreat(
  enemy: AIEnemy,
  target: CombatTarget,
  allTargets: CombatTarget[],
  allAllies: AIEnemy[]
): ThreatAssessment {
  const intScore = enemy.int ?? 10;
  const wisScore = enemy.wis ?? 10;
  const distance = hexDistance(enemy.position, target.position);
  
  let threatScore = 0;
  let reasoning = '';
  
  if (intScore < 4) {
    threatScore = 100 - distance * 10;
    reasoning = 'Low INT: Targets nearest enemy';
  } else if (intScore < 8) {
    threatScore = 100 - distance * 5;
    if (target.currentHp < target.maxHp * 0.3) {
      threatScore += 20;
      reasoning = 'Low-med INT: Targets nearest, prefers wounded';
    } else {
      reasoning = 'Low-med INT: Targets nearest enemy';
    }
  } else if (intScore < 12) {
    const rolePriority = ROLE_THREAT_PRIORITY[target.role || 'striker'] || 50;
    threatScore = rolePriority - distance * 3;
    if (target.isConcentrating) {
      threatScore += 15;
    }
    reasoning = `Med INT: Considers target role (${target.role})`;
  } else if (intScore < 16) {
    const rolePriority = ROLE_THREAT_PRIORITY[target.role || 'striker'] || 50;
    const hpPercent = target.currentHp / target.maxHp;
    threatScore = rolePriority + (1 - hpPercent) * 30 - distance * 2;
    if (target.isConcentrating) {
      threatScore += 25;
      reasoning = `High INT: Targets ${target.role}, breaking concentration`;
    } else if (target.role === 'healer') {
      threatScore += 20;
      reasoning = 'High INT: Prioritizes healer';
    } else {
      reasoning = `High INT: Strategic target selection (${target.role})`;
    }
  } else {
    const rolePriority = ROLE_THREAT_PRIORITY[target.role || 'striker'] || 50;
    const hpPercent = target.currentHp / target.maxHp;
    const lowHpBonus = hpPercent < 0.3 ? 40 : hpPercent < 0.5 ? 20 : 0;
    
    let canReachBonus = 0;
    const distanceFeet = distance * 5;
    if (distanceFeet <= enemy.speed) {
      canReachBonus = 15;
    }
    
    threatScore = rolePriority + lowHpBonus + canReachBonus - distance * 1.5;
    
    if (target.isConcentrating) {
      threatScore += 30;
    }
    if (target.isUnconscious) {
      threatScore -= 50;
    }
    
    reasoning = `Genius INT (${intScore}): Optimal target analysis`;
  }
  
  if (wisScore >= 12 && target.currentHp < target.maxHp * 0.25) {
    threatScore += 15;
    reasoning += ', finishes wounded';
  }
  
  if (wisScore >= 14 && target.role === 'healer' && !target.isUnconscious) {
    threatScore += 20;
    reasoning += ', focus healer';
  }
  
  return { target, threatScore, distance, reasoning };
}

export function selectBestTarget(
  enemy: AIEnemy,
  targets: CombatTarget[],
  allAllies: AIEnemy[]
): CombatTarget {
  if (targets.length === 0) {
    return { id: 'player', type: 'player', position: { q: 0, r: 0 }, currentHp: 1, maxHp: 1, ac: 10 };
  }
  
  if (targets.length === 1) {
    return targets[0];
  }
  
  const activeTargets = targets.filter(t => !t.isUnconscious);
  if (activeTargets.length === 0) {
    return targets.reduce((closest, t) => 
      hexDistance(enemy.position, t.position) < hexDistance(enemy.position, closest.position) ? t : closest
    );
  }
  
  const assessments = activeTargets.map(t => assessThreat(enemy, t, targets, allAllies));
  assessments.sort((a, b) => b.threatScore - a.threatScore);
  
  return assessments[0].target;
}

export function checkFlanking(
  attackerPos: CombatPosition,
  targetPos: CombatPosition,
  allAllies: { position: CombatPosition; isActive: boolean }[]
): boolean {
  const neighbors = getHexNeighbors(targetPos.q, targetPos.r);
  const attackerIndex = neighbors.findIndex(n => n.q === attackerPos.q && n.r === attackerPos.r);
  
  if (attackerIndex === -1) return false;
  
  const oppositeIndex = (attackerIndex + 3) % 6;
  const oppositeHex = neighbors[oppositeIndex];
  
  const allyInOpposite = allAllies.some(ally => 
    ally.isActive && ally.position.q === oppositeHex.q && ally.position.r === oppositeHex.r
  );
  
  return allyInOpposite;
}

export function checkFlankingForPlayer(
  attackerPos: CombatPosition,
  targetPos: CombatPosition,
  companions: { position: CombatPosition; isActive: boolean }[],
  playerPos: CombatPosition
): boolean {
  const neighbors = getHexNeighbors(targetPos.q, targetPos.r);
  const attackerIndex = neighbors.findIndex(n => n.q === attackerPos.q && n.r === attackerPos.r);
  
  if (attackerIndex === -1) return false;
  
  const oppositeIndex = (attackerIndex + 3) % 6;
  const oppositeHex = neighbors[oppositeIndex];
  
  if (playerPos.q === oppositeHex.q && playerPos.r === oppositeHex.r) {
    return true;
  }
  
  const companionInOpposite = companions.some(c => 
    c.isActive && c.position.q === oppositeHex.q && c.position.r === oppositeHex.r
  );
  
  return companionInOpposite;
}

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function hexDistance(pos1: CombatPosition, pos2: CombatPosition): number {
  return (Math.abs(pos1.q - pos2.q) + Math.abs(pos1.q + pos1.r - pos2.q - pos2.r) + Math.abs(pos1.r - pos2.r)) / 2;
}

export function hexDistanceFeet(pos1: CombatPosition, pos2: CombatPosition): number {
  return hexDistance(pos1, pos2) * 5;
}

export function getHexNeighbors(q: number, r: number): CombatPosition[] {
  return [
    { q: q + 1, r: r },
    { q: q + 1, r: r - 1 },
    { q: q, r: r - 1 },
    { q: q - 1, r: r },
    { q: q - 1, r: r + 1 },
    { q: q, r: r + 1 }
  ];
}

export function createCombatGrid(
  playerPos: CombatPosition,
  enemies: { id: string; position: CombatPosition }[],
  radius: number = 15,
  terrainBlocks?: Set<string>
): CombatGrid {
  const cells = new Map<string, CombatGridCell>();
  
  for (let dq = -radius; dq <= radius; dq++) {
    const r1 = Math.max(-radius, -dq - radius);
    const r2 = Math.min(radius, -dq + radius);
    for (let dr = r1; dr <= r2; dr++) {
      const q = playerPos.q + dq;
      const r = playerPos.r + dr;
      const key = hexKey(q, r);
      
      const isBlocked = terrainBlocks?.has(key) ?? false;
      const occupyingEnemy = enemies.find(e => e.position.q === q && e.position.r === r);
      const isPlayerHex = q === playerPos.q && r === playerPos.r;
      
      cells.set(key, {
        q,
        r,
        isWalkable: !isBlocked,
        isOccupied: isPlayerHex || !!occupyingEnemy,
        occupiedBy: isPlayerHex ? 'player' : occupyingEnemy?.id,
        movementCost: 1
      });
    }
  }
  
  return {
    cells,
    playerPosition: { ...playerPos },
    combatOrigin: { ...playerPos },
    gridRadius: radius
  };
}

interface PathNode {
  pos: CombatPosition;
  g: number;
  h: number;
  f: number;
  parent: PathNode | null;
}

export function findPath(
  start: CombatPosition,
  target: CombatPosition,
  grid: CombatGrid,
  maxCost: number,
  excludeTarget: boolean = true
): CombatPosition[] {
  const openSet: PathNode[] = [];
  const closedSet = new Set<string>();
  
  const startNode: PathNode = {
    pos: start,
    g: 0,
    h: hexDistance(start, target),
    f: hexDistance(start, target),
    parent: null
  };
  openSet.push(startNode);
  
  const goalDistance = excludeTarget ? 1 : 0;
  
  while (openSet.length > 0) {
    openSet.sort((a, b) => a.f - b.f);
    const current = openSet.shift()!;
    const currentKey = hexKey(current.pos.q, current.pos.r);
    
    if (hexDistance(current.pos, target) <= goalDistance) {
      const path: CombatPosition[] = [];
      let node: PathNode | null = current;
      while (node && node.parent) {
        path.unshift({ ...node.pos });
        node = node.parent;
      }
      return path;
    }
    
    closedSet.add(currentKey);
    
    for (const neighbor of getHexNeighbors(current.pos.q, current.pos.r)) {
      const neighborKey = hexKey(neighbor.q, neighbor.r);
      
      if (closedSet.has(neighborKey)) continue;
      
      const cell = grid.cells.get(neighborKey);
      if (!cell) continue;
      if (!cell.isWalkable) continue;
      
      const isTargetCell = neighbor.q === target.q && neighbor.r === target.r;
      if (cell.isOccupied && !isTargetCell) continue;
      
      const tentativeG = current.g + cell.movementCost;
      
      if (tentativeG > maxCost) continue;
      
      const existingNode = openSet.find(n => hexKey(n.pos.q, n.pos.r) === neighborKey);
      
      if (!existingNode) {
        const h = hexDistance(neighbor, target);
        openSet.push({
          pos: neighbor,
          g: tentativeG,
          h,
          f: tentativeG + h,
          parent: current
        });
      } else if (tentativeG < existingNode.g) {
        existingNode.g = tentativeG;
        existingNode.f = tentativeG + existingNode.h;
        existingNode.parent = current;
      }
    }
  }
  
  return [];
}

function findKitePosition(
  enemy: AIEnemy,
  playerPos: CombatPosition,
  grid: CombatGrid,
  allEnemies: AIEnemy[]
): CombatPosition | null {
  const safeEnemyPos: CombatPosition = {
    q: enemy.position?.q ?? 0,
    r: enemy.position?.r ?? 0
  };
  const safePlayerPos: CombatPosition = {
    q: playerPos?.q ?? 0,
    r: playerPos?.r ?? 0
  };
  
  const neighbors = getHexNeighbors(safeEnemyPos.q, safeEnemyPos.r);
  let bestPos: CombatPosition | null = null;
  let bestDistance = hexDistance(safeEnemyPos, safePlayerPos);
  
  const preferredRange = enemy.preferredRange || 6;
  
  for (const neighbor of neighbors) {
    const key = hexKey(neighbor.q, neighbor.r);
    const cell = grid.cells.get(key);
    
    if (!cell || !cell.isWalkable || cell.isOccupied) continue;
    
    const distToPlayer = hexDistance(neighbor, safePlayerPos);
    
    if (distToPlayer > bestDistance && distToPlayer <= preferredRange + 2) {
      bestDistance = distToPlayer;
      bestPos = neighbor;
    }
  }
  
  return bestPos;
}

export function determineAIType(enemyName: string, attacks?: AIEnemy['attacks']): 'melee' | 'ranged' | 'caster' | 'support' {
  const lowerName = enemyName.toLowerCase();
  
  if (lowerName.includes('mage') || lowerName.includes('wizard') || 
      lowerName.includes('sorcerer') || lowerName.includes('warlock') ||
      lowerName.includes('lich') || lowerName.includes('necromancer')) {
    return 'caster';
  }
  if (lowerName.includes('archer') || lowerName.includes('scout') || 
      lowerName.includes('ranger') || lowerName.includes('hunter') ||
      lowerName.includes('crossbow')) {
    return 'ranged';
  }
  if (lowerName.includes('cleric') || lowerName.includes('priest') || 
      lowerName.includes('healer') || lowerName.includes('shaman')) {
    return 'support';
  }
  
  if (attacks && attacks.length > 0) {
    const hasRangedAttack = attacks.some(a => 
      a.range && (a.range.type === 'ranged' || a.range.type === 'spell') && a.range.normal >= 30
    );
    const hasMeleeAttack = attacks.some(a => 
      !a.range || a.range.type === 'melee' || a.range.normal <= 10
    );
    
    if (hasRangedAttack && !hasMeleeAttack) {
      return 'ranged';
    }
    if (hasRangedAttack && hasMeleeAttack) {
      if (lowerName.includes('goblin') || lowerName.includes('skeleton') || lowerName.includes('kobold')) {
        return 'ranged';
      }
    }
  }
  
  return 'melee';
}

export function getPreferredRange(aiType: 'melee' | 'ranged' | 'caster' | 'support'): number {
  switch (aiType) {
    case 'melee': return 1;
    case 'ranged': return 6;
    case 'caster': return 8;
    case 'support': return 4;
  }
}

export interface AIAction {
  type: 'move' | 'attack' | 'ability' | 'dash' | 'disengage' | 'dodge' | 'none';
  targetPosition?: CombatPosition;
  attack?: { name: string; damage: string; toHit: number };
  ability?: { name: string };
  path?: CombatPosition[];
  movementUsed?: number;
  message?: string;
}

export function planEnemyTurn(
  enemy: AIEnemy,
  playerPos: CombatPosition,
  grid: CombatGrid,
  allEnemies: AIEnemy[]
): AIAction[] {
  const actions: AIAction[] = [];
  
  if (!enemy) {
    return [{ type: 'none', message: 'Enemy cannot act.' }];
  }
  
  const safeEnemyPos: CombatPosition = {
    q: enemy.position?.q ?? 0,
    r: enemy.position?.r ?? 0
  };
  
  const safePlayerPos: CombatPosition = {
    q: playerPos?.q ?? 0,
    r: playerPos?.r ?? 0
  };
  
  const safeEnemy: AIEnemy = {
    ...enemy,
    position: safeEnemyPos,
    speed: enemy.speed ?? 30,
    movementRemaining: enemy.movementRemaining ?? enemy.speed ?? 30
  };
  
  const distanceToPlayer = hexDistance(safeEnemyPos, safePlayerPos);
  const distanceFeet = distanceToPlayer * 5;
  
  const occupiedByOthers = new Set<string>();
  allEnemies.forEach(e => {
    if (e.id !== enemy.id && e.isActive) {
      const ePos = { q: e.position?.q ?? 0, r: e.position?.r ?? 0 };
      occupiedByOthers.add(hexKey(ePos.q, ePos.r));
    }
  });
  occupiedByOthers.add(hexKey(safePlayerPos.q, safePlayerPos.r));
  
  const tempGrid = { ...grid, cells: new Map(grid.cells) };
  occupiedByOthers.forEach(key => {
    const cell = tempGrid.cells.get(key);
    if (cell) {
      tempGrid.cells.set(key, { ...cell, isOccupied: true });
    }
  });
  
  const bestAttack = findBestAttackForEnemy(safeEnemy, distanceFeet);
  
  if (bestAttack.inRange) {
    if ((safeEnemy.aiType === 'ranged' || safeEnemy.aiType === 'caster') && distanceToPlayer <= 2) {
      const kitePosition = findKitePosition(safeEnemy, safePlayerPos, tempGrid, allEnemies);
      if (kitePosition) {
        const kiteDist = hexDistance(safeEnemyPos, kitePosition);
        const movementUsed = kiteDist * 5;
        
        if (movementUsed <= safeEnemy.movementRemaining) {
          actions.push({
            type: 'move',
            targetPosition: kitePosition,
            movementUsed,
            message: `${safeEnemy.name} moves back ${movementUsed}ft to maintain distance.`
          });
        }
      }
    }
    
    actions.push({
      type: 'attack',
      attack: bestAttack.attack,
      message: `${safeEnemy.name} attacks with ${bestAttack.attack.name}!`
    });
    return actions;
  }
  
  const maxHexes = Math.floor(safeEnemy.movementRemaining / 5);
  const path = findPath(safeEnemyPos, safePlayerPos, tempGrid, maxHexes, true);
  
  if (path.length > 0) {
    const hexesToMove = Math.min(path.length, maxHexes);
    const movePath = path.slice(0, hexesToMove);
    const newPosition = movePath[movePath.length - 1];
    const movementUsed = hexesToMove * 5;
    
    actions.push({
      type: 'move',
      targetPosition: newPosition,
      path: movePath,
      movementUsed,
      message: `${safeEnemy.name} moves ${movementUsed}ft toward you.`
    });
    
    const newDistance = hexDistance(newPosition, safePlayerPos);
    const newDistanceFeet = newDistance * 5;
    const attackAfterMove = findBestAttackForEnemy(safeEnemy, newDistanceFeet);
    
    if (attackAfterMove.inRange) {
      actions.push({
        type: 'attack',
        attack: attackAfterMove.attack,
        message: `${safeEnemy.name} attacks with ${attackAfterMove.attack.name}!`
      });
    }
  } else {
    if (distanceToPlayer > 1) {
      const adjacentHexes = getHexNeighbors(safePlayerPos.q, safePlayerPos.r);
      let bestAdjacentPath: CombatPosition[] = [];
      let bestPathLength = Infinity;
      
      for (const adjHex of adjacentHexes) {
        const adjKey = hexKey(adjHex.q, adjHex.r);
        const cell = tempGrid.cells.get(adjKey);
        if (!cell || !cell.isWalkable || cell.isOccupied) continue;
        
        const testPath = findPath(safeEnemyPos, adjHex, tempGrid, maxHexes, false);
        if (testPath.length > 0 && testPath.length < bestPathLength) {
          bestAdjacentPath = testPath;
          bestPathLength = testPath.length;
        }
      }
      
      if (bestAdjacentPath.length > 0) {
        const hexesToMove = Math.min(bestAdjacentPath.length, maxHexes);
        const movePath = bestAdjacentPath.slice(0, hexesToMove);
        const newPosition = movePath[movePath.length - 1];
        const movementUsed = hexesToMove * 5;
        
        actions.push({
          type: 'move',
          targetPosition: newPosition,
          path: movePath,
          movementUsed,
          message: `${safeEnemy.name} moves ${movementUsed}ft toward you.`
        });
        
        const newDistance = hexDistance(newPosition, safePlayerPos);
        const newDistanceFeet = newDistance * 5;
        const attackAfterMove = findBestAttackForEnemy(safeEnemy, newDistanceFeet);
        
        if (attackAfterMove.inRange) {
          actions.push({
            type: 'attack',
            attack: attackAfterMove.attack,
            message: `${safeEnemy.name} attacks with ${attackAfterMove.attack.name}!`
          });
        }
      } else {
        actions.push({
          type: 'none',
          message: `${safeEnemy.name} cannot reach you (${Math.round(distanceFeet)}ft away).`
        });
      }
    }
  }
  
  if (actions.length === 0) {
    actions.push({
      type: 'none',
      message: `${enemy.name} holds position.`
    });
  }
  
  return actions;
}

function findBestAttackForEnemy(
  enemy: AIEnemy,
  distanceFeet: number
): { attack: { name: string; damage: string; toHit: number; range?: { type: string; normal: number; long?: number } }; inRange: boolean; inLongRange: boolean } {
  if (!enemy || !enemy.attacks || enemy.attacks.length === 0) {
    return {
      attack: { name: 'Unarmed Strike', damage: '1d4', toHit: 2, range: { type: 'melee', normal: 5 } },
      inRange: distanceFeet <= 5,
      inLongRange: false
    };
  }
  
  const safeDistance = Math.max(0, distanceFeet ?? 0);
  
  for (const attack of enemy.attacks) {
    const range = attack.range;
    
    if (!range || range.type === 'melee') {
      const meleeRange = range?.normal || 5;
      if (safeDistance <= meleeRange) {
        return { attack, inRange: true, inLongRange: false };
      }
    } else if (range.type === 'ranged' || range.type === 'spell') {
      if (safeDistance <= range.normal) {
        return { attack, inRange: true, inLongRange: false };
      }
      if (range.long && safeDistance <= range.long) {
        return { attack, inRange: true, inLongRange: true };
      }
    }
  }
  
  for (const attack of enemy.attacks) {
    const range = attack.range;
    if (!range || range.type === 'melee') {
      return { attack, inRange: false, inLongRange: false };
    }
  }
  
  return {
    attack: enemy.attacks[0],
    inRange: false,
    inLongRange: false
  };
}

export function executeEnemyActions(
  enemy: AIEnemy,
  actions: AIAction[],
  playerAC: number,
  playerHP: number
): {
  updatedEnemy: AIEnemy;
  damageToPlayer: number;
  combatLogs: string[];
  playerNewHP: number;
} {
  let updatedEnemy = { ...enemy };
  let damageToPlayer = 0;
  let playerNewHP = playerHP;
  const combatLogs: string[] = [];
  
  for (const action of actions) {
    switch (action.type) {
      case 'move':
        if (action.targetPosition) {
          updatedEnemy = {
            ...updatedEnemy,
            position: { ...action.targetPosition },
            movementRemaining: updatedEnemy.movementRemaining - (action.movementUsed || 0),
            hasMoved: true
          };
          combatLogs.push(action.message || `${enemy.name} moves.`);
        }
        break;
        
      case 'attack':
        if (action.attack) {
          const attackRoll = Math.floor(Math.random() * 20) + 1;
          const totalAttack = attackRoll + action.attack.toHit;
          const isCrit = attackRoll === 20;
          const isHit = isCrit || totalAttack >= playerAC;
          
          if (isHit) {
            const damageRoll = rollDamage(action.attack.damage);
            const totalDamage = isCrit ? damageRoll * 2 : damageRoll;
            damageToPlayer += totalDamage;
            playerNewHP -= totalDamage;
            
            if (isCrit) {
              combatLogs.push(`CRITICAL HIT! ${enemy.name}'s ${action.attack.name} deals ${totalDamage} damage!`);
            } else {
              combatLogs.push(`${enemy.name} hits with ${action.attack.name} (${totalAttack} vs AC ${playerAC}) for ${totalDamage} damage!`);
            }
          } else {
            combatLogs.push(`${enemy.name} misses with ${action.attack.name} (${totalAttack} vs AC ${playerAC}).`);
          }
          
          updatedEnemy = { ...updatedEnemy, hasActed: true };
        }
        break;
        
      case 'none':
        if (action.message) {
          combatLogs.push(action.message);
        }
        break;
    }
  }
  
  return {
    updatedEnemy,
    damageToPlayer,
    combatLogs,
    playerNewHP: Math.max(0, playerNewHP)
  };
}

function rollDamage(damageStr: string): number {
  const matches = damageStr.match(/(\d+)?d(\d+)(?:\s*\+\s*(\d+))?/i);
  if (!matches) {
    return parseInt(damageStr) || 1;
  }
  
  const numDice = parseInt(matches[1]) || 1;
  const dieSize = parseInt(matches[2]);
  const modifier = parseInt(matches[3]) || 0;
  
  let total = 0;
  for (let i = 0; i < numDice; i++) {
    total += Math.floor(Math.random() * dieSize) + 1;
  }
  
  return total + modifier;
}

export function processAllEnemyTurns(
  enemies: AIEnemy[],
  playerPos: CombatPosition,
  playerAC: number,
  playerHP: number,
  terrainBlocks?: Set<string>
): {
  updatedEnemies: AIEnemy[];
  totalDamage: number;
  playerNewHP: number;
  allLogs: string[];
} {
  if (!enemies || enemies.length === 0) {
    return { updatedEnemies: [], totalDamage: 0, playerNewHP: playerHP, allLogs: [] };
  }
  
  const safePlayerPos: CombatPosition = {
    q: playerPos?.q ?? 0,
    r: playerPos?.r ?? 0
  };
  
  const normalizedEnemies: AIEnemy[] = enemies.map((e, idx) => ({
    ...e,
    id: e.id || `enemy_${idx}`,
    name: e.name || 'Enemy',
    position: {
      q: e.position?.q ?? (idx + 1),
      r: e.position?.r ?? 0
    },
    speed: e.speed ?? 30,
    movementRemaining: e.movementRemaining ?? e.speed ?? 30,
    isActive: e.isActive ?? true,
    aiType: e.aiType ?? 'melee',
    preferredRange: e.preferredRange ?? 1,
    attacks: e.attacks ?? [{ name: 'Attack', damage: '1d6', toHit: 4, range: { type: 'melee', normal: 5 } }],
    hasActed: false,
    hasMoved: false
  }));
  
  const grid = createCombatGrid(safePlayerPos, normalizedEnemies, 20, terrainBlocks);
  
  let currentEnemies: AIEnemy[] = normalizedEnemies;
  
  let totalDamage = 0;
  let currentPlayerHP = playerHP;
  const allLogs: string[] = [];
  
  for (let i = 0; i < currentEnemies.length; i++) {
    const enemy = currentEnemies[i];
    if (!enemy.isActive) continue;
    
    const updatedGrid = createCombatGrid(safePlayerPos, currentEnemies, 20, terrainBlocks);
    
    const actions = planEnemyTurn(enemy, safePlayerPos, updatedGrid, currentEnemies);
    const result = executeEnemyActions(enemy, actions, playerAC, currentPlayerHP);
    
    currentEnemies[i] = result.updatedEnemy;
    totalDamage += result.damageToPlayer;
    currentPlayerHP = result.playerNewHP;
    allLogs.push(...result.combatLogs);
    
    if (currentPlayerHP <= 0) {
      allLogs.push(`You have fallen in battle!`);
      break;
    }
  }
  
  return {
    updatedEnemies: currentEnemies,
    totalDamage,
    playerNewHP: Math.max(0, currentPlayerHP),
    allLogs
  };
}
