import { XP_THRESHOLDS } from "./schema";
import type { 
  QuestBlock, 
  ZoneDefinition, 
  EncounterSocket, 
  BossSpec 
} from './questSchema';
import type { HexCell, MapZone } from './mapEngine';
import { hexKey, hexDistance, getHexNeighbors } from './mapEngine';
import { MONSTER_REGISTRY as ordinary, type MonsterRegistryEntry } from './monsterRegistry';
import { INN_MAGE } from './innMonsters';
const MONSTER_REGISTRY:Record<string,MonsterRegistryEntry>={...ordinary,mage:INN_MAGE};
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
    seed: number,
    private levels: number[] = [playerLevel]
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
    // Terminal zones have no onward portal. Use the far side as a planning anchor.
    const start = entrances[0];
    const exits = this.zone.exits.length || !start ? this.zone.exits : [
      walkableHexes.reduce((best, h) => hexDistance(start.q,start.r,h.q,h.r) >
        hexDistance(start.q,start.r,best.q,best.r) ? h : best)
    ];
    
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
    
    // A mandatory named encounter has its own arena. It must not depend
    // on a random minion fitting the ordinary party XP budget.
    const bossSocket=sortedSockets.find(s=>s.id.startsWith("socket_boss_"));
    if(bossSocket&&this.zoneDef.isBossZone&&this.zoneDef.bossSpec){
      const spec=this.zoneDef.bossSpec;
      const candidates=walkableHexes.filter(h=>!usedHexes.has(hexKey(h.q,h.r))&&!h.pointOfInterest&&
        hexDistance(start.q,start.r,h.q,h.r)>bossSocket.triggerRadius+1);
      candidates.sort((a,b)=>hexDistance(start.q,start.r,b.q,b.r)-hexDistance(start.q,start.r,a.q,a.r));
      const arena=this.planBossEncounter(spec,candidates.length?candidates:walkableHexes,usedHexes);
      result.bossEncounter=arena;
      result.encounters.push({id:bossSocket.id,socket:bossSocket,hexPosition:arena.arenaCenter,
        triggerRadius:bossSocket.triggerRadius,difficulty:"deadly",ambushHexes:[],
        enemies:[{monsterId:spec.monsterId,position:arena.bossSpawnHex,role:"leader"}],
        lootRolls:this.getLootRolls(bossSocket.lootTier)});
      return result;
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
      
      if (!candidateHexes.length) {
        // A short route can leave no cells in the preferred distance band.
        candidateHexes.push(...walkableHexes.filter(h => !usedHexes.has(hexKey(h.q,h.r)) &&
          !h.pointOfInterest && this.countWalkableNeighbors(h)>=2));
      }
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
      if (encounter.enemies.length) result.encounters.push(encounter);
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
    
    const limit = Math.min(thresholds.hard - 1, Math.max(targetXP, thresholds.medium));
    const fits = (id: string) => {
      const monster = MONSTER_REGISTRY[id];
      if(id==="mage"&&(this.playerLevel<8||enemies.some(e=>e.monsterId==="mage")))return false;
      return monster && monster.challengeRating <= this.playerLevel &&
        this.calculateAdjustedXP([...enemies, {monsterId: id, position: centerHex, role: "minion"}]) <= limit;
    };
    // Budget every addition, including leaders. Never add an over-budget fallback.
    const themed = socket.enemyPool.filter(fits);
    if(socket.enemyPool.length>2&&themed.some(id=>MONSTER_REGISTRY[id].type==="humanoid")&&fits("mage")&&!themed.includes("mage"))themed.push("mage");
    const all = Object.keys(MONSTER_REGISTRY).filter(fits);
    const pool = themed.length && themed.some(id=>MONSTER_REGISTRY[id].experiencePoints>=targetXP/10) ? themed : all;
    while (availablePositions.length && this.calculateAdjustedXP(enemies) < targetXP) {
      const choices = pool.filter(fits);
      if (!choices.length) break;
      const substantial = choices.filter(id=>MONSTER_REGISTRY[id].experiencePoints >= targetXP/8);
      const monsterId = !enemies.length && themed.length && socket.enemyPool.length<=2
        ? themed[0] : this.rng.pick(substantial.length ? substantial : choices);
      enemies.push({monsterId, position: availablePositions.shift()!, role: getMonsterRoleFromRegistry(monsterId)});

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
    if (!monsterCount) return 0;
    const tier = monsterCount === 1 ? 1 : monsterCount === 2 ? 2 : monsterCount <= 6 ? 3 :
      monsterCount <= 10 ? 4 : monsterCount <= 14 ? 5 : 6;
    const shift = this.levels.length < 3 ? 1 : this.levels.length >= 6 ? -1 : 0;
    return [0.5, 1, 1.5, 2, 2.5, 3, 4, 5][tier + shift];
  }

  private getXPThresholds(level: number) {
    const total = { easy: 0, medium: 0, hard: 0, deadly: 0 };
    for (const member of this.levels) {
      const row = XP_THRESHOLDS[Math.min(20, Math.max(1, member || level))];
      for (const key of Object.keys(total) as (keyof typeof total)[]) total[key] += row[key];
    }
    return total;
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
  seed: number,
  levels: number[] = [playerLevel]
): EncounterPlacementResult {
  const planner = new EncounterPlanner(quest, zone, zoneDef, playerLevel, seed, levels);
  return planner.planEncounters();
}
