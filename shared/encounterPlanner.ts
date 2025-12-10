import type { 
  QuestBlock, 
  ZoneDefinition, 
  EncounterSocket, 
  BossSpec 
} from './questSchema';
import type { HexCell, MapZone } from './mapEngine';
import { hexKey, hexDistance, getHexNeighbors } from './mapEngine';
import { MONSTER_REGISTRY, type MonsterRegistryEntry } from './monsterRegistry';
import { resolveMonsterPool, getEncounterMonstersForZone } from './questMonsterResolver';

export interface PlannedEncounter {
  id: string;
  socket: EncounterSocket;
  hexPosition: { q: number; r: number };
  enemies: PlannedEnemy[];
  ambushHexes: { q: number; r: number }[];
  triggerRadius: number;
  difficulty: 'easy' | 'medium' | 'hard' | 'deadly';
  lootRolls: number;
}

export interface PlannedEnemy {
  monsterId: string;
  position: { q: number; r: number };
  role: 'leader' | 'elite' | 'minion' | 'support' | 'ranged';
}

export interface EncounterPlacementResult {
  encounters: PlannedEncounter[];
  bossEncounter?: PlannedBossEncounter;
  warnings: string[];
}

export interface PlannedBossEncounter {
  bossSpec: BossSpec;
  arenaCenter: { q: number; r: number };
  arenaRadius: number;
  bossSpawnHex: { q: number; r: number };
  playerEntryHex: { q: number; r: number };
  featureHexes: Map<string, string>;
  phaseTriggeredEffects: PhaseTriggeredEffect[];
}

export interface PhaseTriggeredEffect {
  phase: number;
  hexPositions: { q: number; r: number }[];
  effectType: string;
}

function getMonsterRoleFromRegistry(monsterId: string): 'leader' | 'elite' | 'minion' | 'support' | 'ranged' {
  const monster = MONSTER_REGISTRY[monsterId];
  if (!monster) return 'minion';
  
  const cr = monster.challengeRating;
  if (cr >= 3) return 'leader';
  if (cr >= 1) return 'elite';
  
  const hasRanged = monster.attacks.some(a => a.range.type === 'ranged' || a.range.normal > 5);
  if (hasRanged && cr < 1) return 'ranged';
  
  return 'minion';
}

function getMonsterCRFromRegistry(monsterId: string): number {
  const monster = MONSTER_REGISTRY[monsterId];
  return monster?.challengeRating ?? 0.25;
}

class SeededRandom {
  private seed: number;
  
  constructor(seed: number) {
    this.seed = seed;
  }
  
  next(): number {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return this.seed / 0x7fffffff;
  }
  
  nextInt(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }
  
  pick<T>(array: T[]): T {
    return array[Math.floor(this.next() * array.length)];
  }
  
  shuffle<T>(array: T[]): T[] {
    const result = [...array];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
}

export class EncounterPlanner {
  private quest: QuestBlock;
  private zone: MapZone;
  private zoneDef: ZoneDefinition;
  private rng: SeededRandom;
  private playerLevel: number;
  
  constructor(
    quest: QuestBlock,
    zone: MapZone,
    zoneDef: ZoneDefinition,
    playerLevel: number,
    seed: number
  ) {
    this.quest = quest;
    this.zone = zone;
    this.zoneDef = zoneDef;
    this.playerLevel = playerLevel;
    this.rng = new SeededRandom(seed);
  }
  
  planEncounters(): EncounterPlacementResult {
    const result: EncounterPlacementResult = {
      encounters: [],
      warnings: []
    };
    
    const walkableHexes = this.getWalkableHexes();
    if (walkableHexes.length === 0) {
      result.warnings.push('No walkable hexes found in zone');
      return result;
    }
    
    const entrances = this.zone.entrances;
    const exits = this.zone.exits;
    
    if (entrances.length === 0 || exits.length === 0) {
      result.warnings.push('Missing entrances or exits');
      return result;
    }
    
    const mainPathLength = this.estimatePathLength(entrances[0], exits[0]);
    
    const sortedSockets = [...this.zoneDef.encounterSockets]
      .sort((a, b) => a.progressionOrder - b.progressionOrder);
    
    const usedHexes = new Set<string>();
    
    for (const entrance of entrances) {
      usedHexes.add(hexKey(entrance.q, entrance.r));
      for (const neighbor of getHexNeighbors(entrance.q, entrance.r)) {
        usedHexes.add(hexKey(neighbor.q, neighbor.r));
      }
    }
    for (const exit of exits) {
      usedHexes.add(hexKey(exit.q, exit.r));
      for (const neighbor of getHexNeighbors(exit.q, exit.r)) {
        usedHexes.add(hexKey(neighbor.q, neighbor.r));
      }
    }
    
    for (const socket of sortedSockets) {
      const progressPercent = socket.progressionOrder / (sortedSockets.length + 1);
      const targetDistance = mainPathLength * progressPercent;
      
      const candidateHexes = walkableHexes.filter(hex => {
        const key = hexKey(hex.q, hex.r);
        if (usedHexes.has(key)) return false;
        
        const distFromEntrance = hexDistance(hex.q, hex.r, entrances[0].q, entrances[0].r);
        const distFromExit = hexDistance(hex.q, hex.r, exits[0].q, exits[0].r);
        
        const isInProgressionRange = Math.abs(distFromEntrance - targetDistance) < mainPathLength * 0.2;
        const hasEnoughSpace = this.countWalkableNeighbors(hex) >= 3;
        
        return isInProgressionRange && hasEnoughSpace && distFromExit > 3;
      });
      
      if (candidateHexes.length === 0) {
        result.warnings.push(`Could not find suitable position for encounter: ${socket.id}`);
        continue;
      }
      
      const chosenHex = this.rng.pick(candidateHexes);
      
      usedHexes.add(hexKey(chosenHex.q, chosenHex.r));
      for (let radius = 1; radius <= socket.triggerRadius + 1; radius++) {
        for (const neighbor of this.getHexesAtRadius(chosenHex.q, chosenHex.r, radius)) {
          usedHexes.add(hexKey(neighbor.q, neighbor.r));
        }
      }
      
      const encounter = this.planSingleEncounter(socket, chosenHex);
      result.encounters.push(encounter);
    }
    
    if (this.zoneDef.isBossZone && this.zoneDef.bossSpec) {
      result.bossEncounter = this.planBossEncounter(this.zoneDef.bossSpec, walkableHexes, usedHexes);
    }
    
    return result;
  }
  
  private planSingleEncounter(socket: EncounterSocket, centerHex: HexCell): PlannedEncounter {
    const enemies: PlannedEnemy[] = [];
    
    const thresholds = this.getXPThresholds(this.playerLevel);
    const targetXP = this.rng.nextInt(
      Math.floor(thresholds.easy * 0.8),
      Math.floor(thresholds.medium * 1.2)
    );
    
    const availablePositions = this.getWalkableNeighbors(centerHex.q, centerHex.r);
    availablePositions.unshift({ q: centerHex.q, r: centerHex.r });
    
    const validMonsters = socket.enemyPool
      .filter(id => MONSTER_REGISTRY[id])
      .sort((a, b) => {
        const crA = MONSTER_REGISTRY[a]?.challengeRating || 0;
        const crB = MONSTER_REGISTRY[b]?.challengeRating || 0;
        return crB - crA;
      });
    
    const shuffledPool = this.rng.shuffle([...validMonsters]);
    
    let leaderPlaced = false;
    for (const monsterId of shuffledPool) {
      const currentAdjustedXP = this.calculateAdjustedXP(enemies);
      if (currentAdjustedXP >= targetXP || availablePositions.length === 0) break;
      
      const monster = MONSTER_REGISTRY[monsterId];
      if (!monster) continue;
      
      const monsterXP = monster.experiencePoints;
      const monsterRole = getMonsterRoleFromRegistry(monsterId);
      
      if (monsterRole === 'leader' && !leaderPlaced) {
        const pos = availablePositions.shift()!;
        enemies.push({
          monsterId,
          position: pos,
          role: 'leader'
        });
        leaderPlaced = true;
        continue;
      }
      
      const potentialAdjustedXP = this.calculateAdjustedXP([...enemies, { monsterId, position: { q: 0, r: 0 }, role: 'minion' }]);
      if (potentialAdjustedXP <= targetXP * 1.3 && availablePositions.length > 0) {
        const pos = availablePositions.shift()!;
        enemies.push({
          monsterId,
          position: pos,
          role: monsterRole
        });
        
        if (monsterRole !== 'minion') continue;
        
        while (this.calculateAdjustedXP(enemies) < targetXP && availablePositions.length > 0) {
          const nextAdjusted = this.calculateAdjustedXP([...enemies, { monsterId, position: { q: 0, r: 0 }, role: 'minion' }]);
          if (nextAdjusted > targetXP * 1.3) break;
          
          const nextPos = availablePositions.shift()!;
          enemies.push({
            monsterId,
            position: nextPos,
            role: 'minion'
          });
        }
      }
    }
    
    if (enemies.length === 0 && validMonsters.length > 0) {
      const fallbackMonster = validMonsters.find(id => {
        const m = MONSTER_REGISTRY[id];
        return m && m.experiencePoints <= targetXP;
      }) || validMonsters[0];
      
      if (availablePositions.length > 0) {
        enemies.push({
          monsterId: fallbackMonster,
          position: availablePositions.shift()!,
          role: getMonsterRoleFromRegistry(fallbackMonster)
        });
      }
    }
    
    const difficulty = this.calculateDifficulty(enemies);
    
    const ambushHexes = socket.spawnPattern === 'ambush' 
      ? this.getAmbushPositions(centerHex.q, centerHex.r)
      : [];
    
    return {
      id: socket.id,
      socket,
      hexPosition: { q: centerHex.q, r: centerHex.r },
      enemies,
      ambushHexes,
      triggerRadius: socket.triggerRadius,
      difficulty,
      lootRolls: this.getLootRolls(socket.lootTier)
    };
  }
  
  private planBossEncounter(
    bossSpec: BossSpec,
    walkableHexes: HexCell[],
    usedHexes: Set<string>
  ): PlannedBossEncounter {
    const arenaReqs = bossSpec.arenaRequirements;
    const arenaRadius = Math.floor((arenaReqs.minSize + arenaReqs.maxSize) / 6);
    
    let arenaCenter = walkableHexes.find(hex => {
      const spaceAround = this.countWalkableHexesInRadius(hex.q, hex.r, arenaRadius);
      return spaceAround >= arenaRadius * arenaRadius * 0.6;
    });
    
    if (!arenaCenter) {
      arenaCenter = walkableHexes[Math.floor(walkableHexes.length / 2)];
    }
    
    const featureHexes = new Map<string, string>();
    
    for (const feature of arenaReqs.features) {
      const positions = this.getFeaturePositions(
        arenaCenter.q, arenaCenter.r, arenaRadius, feature
      );
      for (const pos of positions) {
        featureHexes.set(hexKey(pos.q, pos.r), feature.type);
      }
    }
    
    const entranceAngle = Math.PI;
    const entryDistance = arenaRadius * 0.8;
    const playerEntryHex = {
      q: arenaCenter.q + Math.round(Math.cos(entranceAngle) * entryDistance),
      r: arenaCenter.r + Math.round(Math.sin(entranceAngle) * entryDistance)
    };
    
    const phaseTriggeredEffects: PhaseTriggeredEffect[] = bossSpec.phases.map((phase, index) => ({
      phase: index,
      hexPositions: this.getPhaseEffectHexes(arenaCenter!.q, arenaCenter!.r, arenaRadius, index),
      effectType: phase.visualChanges.arenaModification || 'none'
    }));
    
    return {
      bossSpec,
      arenaCenter: { q: arenaCenter.q, r: arenaCenter.r },
      arenaRadius,
      bossSpawnHex: { q: arenaCenter.q, r: arenaCenter.r },
      playerEntryHex,
      featureHexes,
      phaseTriggeredEffects
    };
  }
  
  private getWalkableHexes(): HexCell[] {
    const hexes: HexCell[] = [];
    for (const [, hex] of this.zone.hexes) {
      if (hex.isWalkable) {
        hexes.push(hex);
      }
    }
    return hexes;
  }
  
  private estimatePathLength(start: { q: number; r: number }, end: { q: number; r: number }): number {
    return hexDistance(start.q, start.r, end.q, end.r);
  }
  
  private countWalkableNeighbors(hex: HexCell): number {
    return getHexNeighbors(hex.q, hex.r).filter(n => {
      const neighborHex = this.zone.hexes.get(hexKey(n.q, n.r));
      return neighborHex?.isWalkable;
    }).length;
  }
  
  private getWalkableNeighbors(q: number, r: number): { q: number; r: number }[] {
    return getHexNeighbors(q, r).filter(n => {
      const hex = this.zone.hexes.get(hexKey(n.q, n.r));
      return hex?.isWalkable;
    });
  }
  
  private getHexesAtRadius(q: number, r: number, radius: number): { q: number; r: number }[] {
    const hexes: { q: number; r: number }[] = [];
    for (let dq = -radius; dq <= radius; dq++) {
      for (let dr = -radius; dr <= radius; dr++) {
        const dist = hexDistance(0, 0, dq, dr);
        if (Math.abs(dist - radius) < 0.5) {
          hexes.push({ q: q + dq, r: r + dr });
        }
      }
    }
    return hexes;
  }
  
  private countWalkableHexesInRadius(q: number, r: number, radius: number): number {
    let count = 0;
    for (let dq = -radius; dq <= radius; dq++) {
      for (let dr = -radius; dr <= radius; dr++) {
        if (hexDistance(0, 0, dq, dr) <= radius) {
          const hex = this.zone.hexes.get(hexKey(q + dq, r + dr));
          if (hex?.isWalkable) count++;
        }
      }
    }
    return count;
  }
  
  private getAmbushPositions(centerQ: number, centerR: number): { q: number; r: number }[] {
    const positions: { q: number; r: number }[] = [];
    const angles = [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2];
    
    for (const angle of angles) {
      const distance = 3 + this.rng.nextInt(0, 2);
      const q = centerQ + Math.round(Math.cos(angle) * distance);
      const r = centerR + Math.round(Math.sin(angle) * distance);
      
      const hex = this.zone.hexes.get(hexKey(q, r));
      if (hex && !hex.isWalkable) {
        positions.push({ q, r });
      }
    }
    
    return positions;
  }
  
  private getFeaturePositions(
    centerQ: number, 
    centerR: number, 
    arenaRadius: number,
    feature: { type: string; count: number; placement: string }
  ): { q: number; r: number }[] {
    const positions: { q: number; r: number }[] = [];
    
    switch (feature.placement) {
      case 'ring':
        for (let i = 0; i < feature.count; i++) {
          const angle = (i / feature.count) * Math.PI * 2;
          const distance = arenaRadius * 0.7;
          positions.push({
            q: centerQ + Math.round(Math.cos(angle) * distance),
            r: centerR + Math.round(Math.sin(angle) * distance)
          });
        }
        break;
      
      case 'corners':
        const cornerAngles = [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4];
        for (let i = 0; i < Math.min(feature.count, 4); i++) {
          const distance = arenaRadius * 0.85;
          positions.push({
            q: centerQ + Math.round(Math.cos(cornerAngles[i]) * distance),
            r: centerR + Math.round(Math.sin(cornerAngles[i]) * distance)
          });
        }
        break;
      
      case 'center':
        positions.push({ q: centerQ, r: centerR });
        break;
      
      case 'edges':
        for (let i = 0; i < feature.count; i++) {
          const angle = (i / feature.count) * Math.PI * 2;
          const distance = arenaRadius * 0.9;
          positions.push({
            q: centerQ + Math.round(Math.cos(angle) * distance),
            r: centerR + Math.round(Math.sin(angle) * distance)
          });
        }
        break;
      
      case 'random':
      default:
        for (let i = 0; i < feature.count; i++) {
          const angle = this.rng.next() * Math.PI * 2;
          const distance = this.rng.nextInt(Math.floor(arenaRadius * 0.3), Math.floor(arenaRadius * 0.8));
          positions.push({
            q: centerQ + Math.round(Math.cos(angle) * distance),
            r: centerR + Math.round(Math.sin(angle) * distance)
          });
        }
    }
    
    return positions;
  }
  
  private getPhaseEffectHexes(
    centerQ: number, 
    centerR: number, 
    arenaRadius: number, 
    phaseIndex: number
  ): { q: number; r: number }[] {
    const hexes: { q: number; r: number }[] = [];
    
    const ringRadius = Math.floor(arenaRadius * (0.3 + phaseIndex * 0.2));
    const count = 6 + phaseIndex * 2;
    
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      hexes.push({
        q: centerQ + Math.round(Math.cos(angle) * ringRadius),
        r: centerR + Math.round(Math.sin(angle) * ringRadius)
      });
    }
    
    return hexes;
  }
  
  private calculateDifficulty(enemies: PlannedEnemy[]): 'easy' | 'medium' | 'hard' | 'deadly' {
    const adjustedXP = this.calculateAdjustedXP(enemies);
    const thresholds = this.getXPThresholds(this.playerLevel);
    
    if (adjustedXP <= thresholds.easy) return 'easy';
    if (adjustedXP <= thresholds.medium) return 'medium';
    if (adjustedXP <= thresholds.hard) return 'hard';
    return 'deadly';
  }
  
  private calculateAdjustedXP(enemies: PlannedEnemy[]): number {
    let totalXP = 0;
    for (const enemy of enemies) {
      const monster = MONSTER_REGISTRY[enemy.monsterId];
      if (monster) {
        totalXP += monster.experiencePoints;
      }
    }
    
    const multiplier = this.getEncounterMultiplier(enemies.length);
    return Math.floor(totalXP * multiplier);
  }
  
  private getEncounterMultiplier(monsterCount: number): number {
    if (monsterCount === 1) return 1;
    if (monsterCount === 2) return 1.5;
    if (monsterCount <= 6) return 2;
    if (monsterCount <= 10) return 2.5;
    if (monsterCount <= 14) return 3;
    return 4;
  }
  
  private getXPThresholds(level: number): { easy: number; medium: number; hard: number; deadly: number } {
    const partySize = 4;
    
    const perCharacterThresholds: Record<number, { easy: number; medium: number; hard: number; deadly: number }> = {
      1: { easy: 25, medium: 50, hard: 75, deadly: 100 },
      2: { easy: 50, medium: 100, hard: 150, deadly: 200 },
      3: { easy: 75, medium: 150, hard: 225, deadly: 400 },
      4: { easy: 125, medium: 250, hard: 375, deadly: 500 },
      5: { easy: 250, medium: 500, hard: 750, deadly: 1100 },
      6: { easy: 300, medium: 600, hard: 900, deadly: 1400 },
      7: { easy: 350, medium: 750, hard: 1100, deadly: 1700 },
      8: { easy: 450, medium: 900, hard: 1400, deadly: 2100 },
      9: { easy: 550, medium: 1100, hard: 1600, deadly: 2400 },
      10: { easy: 600, medium: 1200, hard: 1900, deadly: 2800 },
    };
    
    const baseThresholds = perCharacterThresholds[Math.min(level, 10)] || perCharacterThresholds[10];
    
    return {
      easy: baseThresholds.easy * partySize,
      medium: baseThresholds.medium * partySize,
      hard: baseThresholds.hard * partySize,
      deadly: baseThresholds.deadly * partySize,
    };
  }
  
  private getLootRolls(tier: EncounterSocket['lootTier']): number {
    switch (tier) {
      case 'common': return 1;
      case 'uncommon': return 2;
      case 'rare': return 3;
      case 'epic': return 4;
      case 'legendary': return 5;
      default: return 1;
    }
  }
}

export function planZoneEncounters(
  quest: QuestBlock,
  zone: MapZone,
  zoneDef: ZoneDefinition,
  playerLevel: number,
  seed: number
): EncounterPlacementResult {
  const planner = new EncounterPlanner(quest, zone, zoneDef, playerLevel, seed);
  return planner.planEncounters();
}
