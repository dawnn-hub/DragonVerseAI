import type { 
  QuestBlock, 
  ZoneDefinition, 
  EncounterSocket, 
  BossSpec 
} from './questSchema';
import type { HexCell, MapZone } from './mapEngine';
import { hexKey, hexDistance, getHexNeighbors } from './mapEngine';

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

const MONSTER_CR_DATABASE: Record<string, { cr: number; role: string; preferredTerrain: string[] }> = {
  'giant_spider': { cr: 1, role: 'minion', preferredTerrain: ['cave_floor', 'dungeon_floor', 'grass'] },
  'phase_spider': { cr: 3, role: 'elite', preferredTerrain: ['cave_floor', 'dungeon_floor'] },
  'spider_swarm': { cr: 0.5, role: 'minion', preferredTerrain: ['cave_floor', 'dungeon_floor', 'grass'] },
  'broodmother_spider': { cr: 4, role: 'leader', preferredTerrain: ['cave_floor', 'dungeon_floor'] },
  'spider_queen': { cr: 8, role: 'boss', preferredTerrain: ['dungeon_floor'] },
  'ettercap': { cr: 2, role: 'support', preferredTerrain: ['cave_floor', 'grass'] },
  'web_zombie': { cr: 0.25, role: 'minion', preferredTerrain: ['dungeon_floor', 'cave_floor'] },
  'cocooned_victim': { cr: 0, role: 'minion', preferredTerrain: ['cave_floor', 'dungeon_floor'] },
  'goblin': { cr: 0.25, role: 'minion', preferredTerrain: ['cave_floor', 'grass', 'dirt'] },
  'goblin_boss': { cr: 1, role: 'leader', preferredTerrain: ['cave_floor', 'dungeon_floor'] },
  'hobgoblin': { cr: 0.5, role: 'elite', preferredTerrain: ['dungeon_floor', 'dirt'] },
  'orc': { cr: 0.5, role: 'minion', preferredTerrain: ['grass', 'dirt', 'cave_floor'] },
  'orc_war_chief': { cr: 4, role: 'leader', preferredTerrain: ['dungeon_floor', 'dirt'] },
  'skeleton': { cr: 0.25, role: 'minion', preferredTerrain: ['dungeon_floor', 'cave_floor'] },
  'skeleton_archer': { cr: 0.5, role: 'ranged', preferredTerrain: ['dungeon_floor', 'cave_floor'] },
  'zombie': { cr: 0.25, role: 'minion', preferredTerrain: ['dungeon_floor', 'cave_floor'] },
  'ghoul': { cr: 1, role: 'elite', preferredTerrain: ['dungeon_floor', 'cave_floor'] },
  'wolf': { cr: 0.25, role: 'minion', preferredTerrain: ['grass', 'dirt'] },
  'dire_wolf': { cr: 1, role: 'leader', preferredTerrain: ['grass', 'dirt', 'snow'] },
  'bandit': { cr: 0.125, role: 'minion', preferredTerrain: ['grass', 'dirt', 'cave_floor'] },
  'bandit_captain': { cr: 2, role: 'leader', preferredTerrain: ['dungeon_floor', 'cave_floor'] },
};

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
    
    const crRange = socket.crRange;
    const targetCR = this.rng.nextInt(
      Math.floor(crRange[0] * 10),
      Math.floor(crRange[1] * 10)
    ) / 10;
    
    let currentCR = 0;
    const availablePositions = this.getWalkableNeighbors(centerHex.q, centerHex.r);
    availablePositions.unshift({ q: centerHex.q, r: centerHex.r });
    
    const shuffledPool = this.rng.shuffle([...socket.enemyPool]);
    
    let leaderPlaced = false;
    for (const monsterId of shuffledPool) {
      if (currentCR >= targetCR || availablePositions.length === 0) break;
      
      const monsterInfo = MONSTER_CR_DATABASE[monsterId];
      if (!monsterInfo) continue;
      
      if (monsterInfo.role === 'leader' && !leaderPlaced) {
        const pos = availablePositions.shift()!;
        enemies.push({
          monsterId,
          position: pos,
          role: 'leader'
        });
        currentCR += monsterInfo.cr;
        leaderPlaced = true;
        continue;
      }
      
      while (currentCR < targetCR && availablePositions.length > 0) {
        const pos = availablePositions.shift()!;
        enemies.push({
          monsterId,
          position: pos,
          role: monsterInfo.role as PlannedEnemy['role']
        });
        currentCR += monsterInfo.cr;
        
        if (monsterInfo.role !== 'minion') break;
      }
    }
    
    const difficulty = this.calculateDifficulty(currentCR);
    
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
  
  private calculateDifficulty(totalCR: number): 'easy' | 'medium' | 'hard' | 'deadly' {
    const thresholds = this.getXPThresholds(this.playerLevel);
    
    if (totalCR <= thresholds.easy) return 'easy';
    if (totalCR <= thresholds.medium) return 'medium';
    if (totalCR <= thresholds.hard) return 'hard';
    return 'deadly';
  }
  
  private getXPThresholds(level: number): { easy: number; medium: number; hard: number; deadly: number } {
    const thresholdsByLevel: Record<number, { easy: number; medium: number; hard: number; deadly: number }> = {
      1: { easy: 0.5, medium: 1, hard: 1.5, deadly: 2 },
      2: { easy: 0.75, medium: 1.5, hard: 2, deadly: 3 },
      3: { easy: 1, medium: 2, hard: 3, deadly: 4 },
      4: { easy: 1.5, medium: 2.5, hard: 4, deadly: 5 },
      5: { easy: 2, medium: 3.5, hard: 5, deadly: 7 },
      6: { easy: 2.5, medium: 4, hard: 6, deadly: 8 },
      7: { easy: 3, medium: 5, hard: 7, deadly: 9 },
      8: { easy: 3.5, medium: 5.5, hard: 8, deadly: 10 },
      9: { easy: 4, medium: 6, hard: 9, deadly: 11 },
      10: { easy: 4.5, medium: 7, hard: 10, deadly: 13 },
    };
    
    return thresholdsByLevel[Math.min(level, 10)] || thresholdsByLevel[10];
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
