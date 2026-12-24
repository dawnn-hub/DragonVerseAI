import type { 
  QuestBlock, 
  ZoneDefinition, 
  EncounterSocket, 
  ProgressionGate,
  PortalSpec,
  LoreNode,
  VisualKit,
  BossSpec,
  ArenaRequirements
} from './questSchema';
import { createQuestSeed, getZoneDimensions } from './questSchema';
import type { BiomeType, TerrainType, ObjectType, HexCell, MapZone } from './mapEngine';
import { BIOME_DEFINITIONS, hexKey, getHexNeighbors, hexDistance } from './mapEngine';
import { generateProceduralMap, convertToMapZone, parseQuestForMapGeneration, type GeneratedMap } from './mapGeneration';

export interface ZoneLayer {
  terrain: Map<string, HexCell>;
  objects: Map<string, PlacedObject>;
  encounters: Map<string, PlacedEncounter>;
  portals: Map<string, PlacedPortal>;
  loreNodes: Map<string, PlacedLoreNode>;
  navigationMesh: NavigationMesh;
  visualData: ZoneVisualData;
}

export interface PlacedObject {
  id: string;
  type: ObjectType;
  position: { q: number; r: number };
  elevation: number;
  scale: number;
  rotation: number;
  destructible: boolean;
  interactable: boolean;
  blocksMovement: boolean;
  blocksVision: boolean;
}

export interface PlacedEncounter {
  id: string;
  socket: EncounterSocket;
  position: { q: number; r: number };
  radius: number;
  triggered: boolean;
  enemies: SpawnedEnemy[];
  loot: string[];
}

export interface SpawnedEnemy {
  id: string;
  monsterId: string;
  position: { q: number; r: number };
  hp: number;
  maxHp: number;
}

export interface PlacedPortal {
  id: string;
  spec: PortalSpec;
  position: { q: number; r: number };
  visualStyle: string;
  isLocked: boolean;
  unlockCondition?: string;
}

export interface PlacedLoreNode {
  id: string;
  node: LoreNode;
  position: { q: number; r: number };
  discovered: boolean;
}

export interface NavigationMesh {
  walkableHexes: Set<string>;
  pathCache: Map<string, string[]>;
  distanceCache: Map<string, number>;
}

export interface ZoneVisualData {
  visualKit: VisualKit;
  lightingZones: LightingZone[];
  ambientSounds: AmbientSound[];
  weatherIntensity: number;
}

export interface LightingZone {
  center: { q: number; r: number };
  radius: number;
  color: string;
  intensity: number;
  flickerRate: number;
}

export interface AmbientSound {
  id: string;
  type: string;
  volume: number;
  position?: { q: number; r: number };
  global: boolean;
}

export interface BossArena {
  center: { q: number; r: number };
  radius: number;
  shape: ArenaRequirements['shape'];
  features: PlacedArenaFeature[];
  entranceHex: { q: number; r: number };
  bossSpawnHex: { q: number; r: number };
}

export interface PlacedArenaFeature {
  type: string;
  position: { q: number; r: number };
  destructible: boolean;
  currentHp?: number;
  maxHp?: number;
  interactEffect?: string;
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
  
  nextFloat(min: number, max: number): number {
    return this.next() * (max - min) + min;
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

interface PlacedEncounterSocket {
  id: string;
  position: { q: number; r: number };
  progressionOrder: number;
  triggerRadius: number;
  difficulty: string;
}

export class QuestZoneGenerator {
  private quest: QuestBlock;
  private playerLevel: number;
  private salt?: string;
  private rng: SeededRandom;
  private placedEncounterSockets: PlacedEncounterSocket[] = [];
  
  constructor(quest: QuestBlock, playerLevel: number, salt?: string) {
    this.quest = quest;
    this.playerLevel = playerLevel;
    this.salt = salt;
    const seed = createQuestSeed(quest.id, playerLevel, salt);
    this.rng = new SeededRandom(seed);
  }
  
  generateAllZones(): Map<string, MapZone> {
    const zones = new Map<string, MapZone>();
    
    for (const zoneDef of this.quest.zones) {
      const zone = this.generateZone(zoneDef);
      zones.set(zoneDef.id, zone);
    }
    
    return zones;
  }
  
  generateProceduralZone(zoneDef: ZoneDefinition): GeneratedMap {
    const width = this.rng.nextInt(zoneDef.dimensions.minWidth, zoneDef.dimensions.maxWidth);
    const height = this.rng.nextInt(zoneDef.dimensions.minHeight, zoneDef.dimensions.maxHeight);
    
    const seed = createQuestSeed(this.quest.id, this.playerLevel, zoneDef.id + (this.salt ?? ""));
    
    const encounterDensity: 'sparse' | 'normal' | 'dense' = 
      zoneDef.encounterSockets.length <= 1 ? 'sparse' :
      zoneDef.encounterSockets.length >= 4 ? 'dense' : 'normal';
    
    const generatedMap = generateProceduralMap({
      width,
      height,
      seed,
      questTitle: zoneDef.name,
      questDescription: zoneDef.description,
      forceBiome: zoneDef.biome,
      encounterDensity
    });
    
    return generatedMap;
  }
  
  generateZone(zoneDef: ZoneDefinition): MapZone {
    this.placedEncounterSockets = [];
    
    const proceduralMap = this.generateProceduralZone(zoneDef);
    const hexes = proceduralMap.hexes;
    
    const width = proceduralMap.metadata.bounds.width;
    const height = proceduralMap.metadata.bounds.height;
    const centerQ = Math.floor(width / 2);
    const centerR = Math.floor(height / 2);
    
    const entrances = this.placePortals(hexes, zoneDef, 'entrance', centerQ, centerR);
    const exits = this.placePortals(hexes, zoneDef, 'exit', centerQ, centerR);
    
    if (zoneDef.isBossZone && zoneDef.bossSpec) {
      this.carveBossArena(hexes, zoneDef.bossSpec.arenaRequirements, centerQ, centerR);
    }
    
    this.generatePaths(hexes, entrances, exits, zoneDef);
    
    this.placeEncounterSockets(hexes, zoneDef, entrances, exits);
    
    this.placeLoreNodes(hexes, zoneDef);
    // Roads must be traversable in the same grid used by movement.
    for (const h of hexes.values()) {
      if (h.isRoad) Object.assign(h, { isWalkable: true, isWater: false, terrain: "dirt", object: "none", movementCost: 1 });
    }
    const start = entrances[0];
    if (start) connectWalkableHexes(hexes, start);

    
    const portals = this.buildPortalData(zoneDef, entrances, exits);
    const lightingZones = this.buildLightingZones(zoneDef, hexes, centerQ, centerR);
    const bossArena = zoneDef.isBossZone && zoneDef.bossSpec 
      ? this.buildBossArenaData(zoneDef.bossSpec.arenaRequirements, centerQ, centerR)
      : undefined;
    const navigationMesh = this.buildNavigationMesh(hexes, entrances, exits);
    const encounterSocketData = this.buildEncounterSocketData();
    
    return {
      id: zoneDef.id,
      name: zoneDef.name,
      description: zoneDef.description,
      biome: zoneDef.biome,
      width,
      height,
      hexes,
      entrances: entrances.map((e, i) => {
        const matchingPortal = portals.find(p => 
          p.type === 'entrance' && p.position.q === e.q && p.position.r === e.r
        ) || portals.filter(p => p.type === 'entrance')[i];
        return { 
          q: e.q, 
          r: e.r, 
          portalId: matchingPortal?.id 
        };
      }),
      exits: exits.map((e, i) => {
        const matchingPortal = portals.find(p => 
          (p.type === 'exit' || p.type === 'locked' || p.type === 'bidirectional') && 
          p.position.q === e.q && p.position.r === e.r
        ) || portals.filter(p => p.type === 'exit' || p.type === 'locked' || p.type === 'bidirectional')[i];
        return { 
          q: e.q, 
          r: e.r, 
          toZone: e.targetZone,
          portalId: matchingPortal?.id
        };
      }),
      pointsOfInterest: [],
      encounterTable: this.quest.enemyTheme.primaryPool,
      bossEncounter: zoneDef.isBossZone ? zoneDef.bossSpec?.monsterId : undefined,
      minLevel: this.quest.recommendedLevel[0],
      maxLevel: this.quest.recommendedLevel[1],
      portals,
      lightingZones,
      bossArena,
      navigationMesh,
      encounterSockets: encounterSocketData,
      isBossZone: zoneDef.isBossZone,
      order: zoneDef.order
    };
  }
  
  private buildNavigationMesh(
    hexes: Map<string, HexCell>,
    entrances: { q: number; r: number }[],
    exits: { q: number; r: number }[]
  ): import('@shared/mapEngine').NavigationMeshData {
    const walkableHexKeys: string[] = [];
    for (const [key, hex] of hexes) {
      if (hex.isWalkable) {
        walkableHexKeys.push(key);
      }
    }
    
    let entranceToExitPath: { q: number; r: number }[] = [];
    if (entrances.length > 0 && exits.length > 0) {
      entranceToExitPath = this.findPath(hexes, entrances[0], exits[0]);
    }
    
    return {
      walkableHexKeys,
      pathCache: new Map(),
      entranceToExitPath
    };
  }
  
  private buildEncounterSocketData(): import('@shared/mapEngine').EncounterSocketData[] {
    return this.placedEncounterSockets.map(socket => ({
      id: socket.id,
      hexPosition: socket.position,
      progressionOrder: socket.progressionOrder,
      triggerRadius: socket.triggerRadius,
      difficulty: socket.difficulty
    }));
  }
  
  private buildPortalData(
    zoneDef: ZoneDefinition, 
    entrances: { q: number; r: number; targetZone?: string }[],
    exits: { q: number; r: number; targetZone?: string }[]
  ): import('@shared/mapEngine').PortalData[] {
    const portals: import('@shared/mapEngine').PortalData[] = [];
    
    let entranceIndex = 0;
    let exitIndex = 0;
    
    for (const portal of zoneDef.portalLocations) {
      let position: { q: number; r: number } | undefined;
      
      if (portal.type === 'entrance' || portal.position === 'start') {
        position = entrances[entranceIndex];
        entranceIndex = Math.min(entranceIndex + 1, entrances.length - 1);
      } else if (portal.type === 'exit' || portal.type === 'locked' || portal.type === 'bidirectional' || portal.position === 'end') {
        position = exits[exitIndex];
        exitIndex = Math.min(exitIndex + 1, exits.length - 1);
      }
      
      if (position) {
        portals.push({
          id: portal.id,
          type: portal.type,
          position: { q: position.q, r: position.r },
          targetZoneId: portal.targetZoneId,
          visualStyle: portal.visualStyle,
          unlockCondition: portal.unlockCondition
        });
      }
    }
    
    return portals;
  }
  
  private buildLightingZones(
    zoneDef: ZoneDefinition,
    hexes: Map<string, HexCell>,
    centerQ: number,
    centerR: number
  ): import('@shared/mapEngine').LightingZoneData[] {
    const zones: import('@shared/mapEngine').LightingZoneData[] = [];
    
    const biomeProfile = BIOME_DEFINITIONS[zoneDef.biome];
    const isDark = zoneDef.biome === 'dungeon' || zoneDef.biome === 'cave';
    
    if (isDark) {
      for (const [, hex] of hexes) {
        if (hex.pointOfInterest === 'camp' || hex.object === 'torch') {
          zones.push({
            center: { q: hex.q, r: hex.r },
            radius: 4,
            color: '#ff9944',
            intensity: 0.8,
            flickerRate: 0.3
          });
        }
      }
    }
    
    zones.push({
      center: { q: centerQ, r: centerR },
      radius: Math.max(zoneDef.dimensions.minWidth, zoneDef.dimensions.minHeight) / 2,
      color: biomeProfile.colors.fog?.replace('rgba(', '').split(',').slice(0, 3).map(v => parseInt(v.trim())).reduce((_, v, i) => {
        const hexVal = v.toString(16).padStart(2, '0');
        return _ + hexVal;
      }, '#') || '#ffffff',
      intensity: 0.3,
      flickerRate: 0
    });
    
    return zones;
  }
  
  private buildBossArenaData(
    requirements: ArenaRequirements,
    centerQ: number,
    centerR: number
  ): import('@shared/mapEngine').BossArenaData {
    const featureHexes: { q: number; r: number; type: string }[] = [];
    const minRadius = Math.floor(requirements.minSize / 3);
    
    if (requirements.features) {
      for (const feature of requirements.features) {
        for (let i = 0; i < feature.count; i++) {
          const angle = (i / feature.count) * Math.PI * 2;
          const radius = minRadius * 0.7;
          featureHexes.push({
            q: centerQ + Math.round(Math.cos(angle) * radius),
            r: centerR + Math.round(Math.sin(angle) * radius),
            type: feature.type
          });
        }
      }
    }
    
    return {
      center: { q: centerQ, r: centerR },
      radius: minRadius,
      shape: requirements.shape,
      featureHexes
    };
  }
  
  private generateShapeNoise(centerQ: number, centerR: number, radius: number): Map<string, number> {
    const noise = new Map<string, number>();
    const frequency = 0.15;
    
    for (let q = 0; q < centerQ * 2 + 10; q++) {
      for (let r = 0; r < centerR * 2 + 10; r++) {
        const angle = Math.atan2(r - centerR, q - centerQ);
        const baseNoise = Math.sin(angle * 3 + this.rng.next() * 0.5) * 0.3 +
                         Math.sin(angle * 5 + this.rng.next() * 0.3) * 0.2 +
                         Math.sin(angle * 7 + this.rng.next() * 0.2) * 0.1;
        noise.set(hexKey(q, r), baseNoise);
      }
    }
    
    return noise;
  }
  
  private generateHex(q: number, r: number, zoneDef: ZoneDefinition, distFromCenter: number, maxRadius: number): HexCell {
    const biomeDef = BIOME_DEFINITIONS[zoneDef.biome];
    const edgeFactor = distFromCenter / maxRadius;
    
    let terrain = this.pickTerrain(zoneDef, edgeFactor);
    
    const isEdge = edgeFactor > 0.8;
    const isPath = false;
    
    let movementCost = biomeDef.movementCostMultiplier;
    if (terrain === 'water' || terrain === 'deep_water') {
      movementCost = 3;
    } else if (terrain === 'mud') {
      movementCost = 2;
    }
    
    return {
      q,
      r,
      terrain,
      biome: zoneDef.biome,
      object: 'none',
      elevation: this.rng.nextFloat(0, isEdge ? 0.3 : 0.1),
      isWalkable: terrain !== 'water' && terrain !== 'deep_water',
      isRoad: isPath,
      isWater: terrain === 'water' || terrain === 'deep_water',
      movementCost,
      visibilityModifier: biomeDef.baseVisibilityRadius,
      revealed: false,
      visited: false,
    };
  }
  
  private pickTerrain(zoneDef: ZoneDefinition, edgeFactor: number): TerrainType {
    const biomeDef = BIOME_DEFINITIONS[zoneDef.biome];
    const allowed = biomeDef.allowedTerrains;
    
    const weights: Record<string, number> = {};
    for (const t of allowed) {
      weights[t] = 1;
    }
    
    for (const [terrain, weight] of Object.entries(zoneDef.terrainOverrides)) {
      if (weight !== undefined) {
        weights[terrain] = weight;
      }
    }
    
    const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0);
    let roll = this.rng.next() * totalWeight;
    
    for (const [terrain, weight] of Object.entries(weights)) {
      roll -= weight;
      if (roll <= 0) {
        return terrain as TerrainType;
      }
    }
    
    return allowed[0];
  }
  
  private placePortals(
    hexes: Map<string, HexCell>,
    zoneDef: ZoneDefinition,
    type: 'entrance' | 'exit',
    centerQ: number,
    centerR: number
  ): { q: number; r: number; targetZone: string }[] {
    const portals: { q: number; r: number; targetZone: string }[] = [];
    
    const relevantSpecs = zoneDef.portalLocations.filter(p => 
      type === 'entrance' ? (p.type === 'entrance' || p.type === 'bidirectional') :
                           (p.type === 'exit' || p.type === 'locked' || (p.type === 'bidirectional' && p.position !== 'start'))
    );
    
    for (const spec of relevantSpecs) {
      let targetAngle: number;
      if (spec.position === 'start') {
        targetAngle = Math.PI;
      } else if (spec.position === 'end') {
        targetAngle = 0;
      } else {
        targetAngle = this.rng.next() * Math.PI * 2;
      }
      
      const walkableHexes = Array.from(hexes.values()).filter(h => h.isWalkable);
      
      walkableHexes.sort((a, b) => {
        const angleA = Math.atan2(a.r - centerR, a.q - centerQ);
        const angleB = Math.atan2(b.r - centerR, b.q - centerQ);
        const diffA = Math.abs(angleA - targetAngle);
        const diffB = Math.abs(angleB - targetAngle);
        return diffA - diffB;
      });
      
      const edgeHexes = walkableHexes.filter(h => {
        const dist = hexDistance(h.q, h.r, centerQ, centerR);
        return dist > Math.min(centerQ, centerR) * 0.5;
      });
      
      if (edgeHexes.length > 0) {
        const chosen = edgeHexes[Math.min(this.rng.nextInt(0, 5), edgeHexes.length - 1)];
        portals.push({ q: chosen.q, r: chosen.r, targetZone: spec.targetZoneId });
        
        this.clearAreaAroundHex(hexes, chosen.q, chosen.r, 2);
        
        const hex = hexes.get(hexKey(chosen.q, chosen.r));
        if (hex) {
          hex.pointOfInterest = type === 'entrance' ? 'entrance' : 'exit';
        }
      }
    }
    
    return portals;
  }
  
  private clearAreaAroundHex(hexes: Map<string, HexCell>, q: number, r: number, radius: number): void {
    for (const [key, hex] of hexes.entries()) {
      if (hexDistance(hex.q, hex.r, q, r) <= radius) {
        hex.object = 'none';
        hex.isWalkable = true;
        if (hex.isWater) {hex.isWater=false; hex.terrain="dirt";}
        hex.movementCost = 1;
      }
    }
  }
  
  private carveBossArena(
    hexes: Map<string, HexCell>,
    requirements: ArenaRequirements,
    centerQ: number,
    centerR: number
  ): void {
    const arenaRadius = this.rng.nextInt(requirements.minSize / 3, requirements.maxSize / 3);
    
    for (const [key, hex] of hexes.entries()) {
      if (hexDistance(hex.q, hex.r, centerQ, centerR) <= arenaRadius) {
        hex.object = 'none';
        hex.isWalkable = true;
        hex.terrain = 'dungeon_floor';
        hex.movementCost = 1;
      }
    }
    
    for (const feature of requirements.features) {
      this.placeArenaFeatures(hexes, feature, centerQ, centerR, arenaRadius);
    }
    
    const centerHex = hexes.get(hexKey(centerQ, centerR));
    if (centerHex) {
      centerHex.spawnPoint = 'boss';
    }
  }
  
  private placeArenaFeatures(
    hexes: Map<string, HexCell>,
    feature: { type: string; count: number; placement: string; destructible: boolean },
    centerQ: number,
    centerR: number,
    arenaRadius: number
  ): void {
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
          const distance = arenaRadius * 0.8;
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
      case 'random':
      default:
        for (let i = 0; i < feature.count; i++) {
          const angle = this.rng.next() * Math.PI * 2;
          const distance = this.rng.nextFloat(arenaRadius * 0.3, arenaRadius * 0.8);
          positions.push({
            q: centerQ + Math.round(Math.cos(angle) * distance),
            r: centerR + Math.round(Math.sin(angle) * distance)
          });
        }
    }
    
    for (const pos of positions) {
      const hex = hexes.get(hexKey(pos.q, pos.r));
      if (hex) {
        if (feature.type === 'pillar') {
          hex.object = 'ruins_pillar';
          hex.isWalkable = false;
        } else if (feature.type === 'hazard') {
          hex.object = 'trap';
        } else if (feature.type === 'platform') {
          hex.elevation = 0.5;
        }
      }
    }
  }
  
  private generatePaths(
    hexes: Map<string, HexCell>,
    entrances: { q: number; r: number }[],
    exits: { q: number; r: number }[],
    zoneDef: ZoneDefinition
  ): void {
    if (entrances.length === 0 || exits.length === 0) return;
    
    for (const entrance of entrances) {
      for (const exit of exits) {
        const path = this.findPath(hexes, entrance, exit);
        
        for (const pos of path) {
          const hex = hexes.get(hexKey(pos.q, pos.r));
          if (hex) {
            hex.isRoad = true;
            hex.movementCost = Math.min(hex.movementCost, 1);
            hex.object = 'none';
            
            for (const neighbor of getHexNeighbors(pos.q, pos.r)) {
              const neighborHex = hexes.get(hexKey(neighbor.q, neighbor.r));
              if (neighborHex && this.rng.next() < 0.3) {
                neighborHex.object = 'none';
              }
            }
          }
        }
      }
    }
  }
  
  private findPath(
    hexes: Map<string, HexCell>,
    start: { q: number; r: number },
    end: { q: number; r: number }
  ): { q: number; r: number }[] {
    const openSet: { q: number; r: number; f: number; g: number; parent?: { q: number; r: number } }[] = [
      { q: start.q, r: start.r, f: hexDistance(start.q, start.r, end.q, end.r), g: 0 }
    ];
    const closedSet = new Set<string>();
    const cameFrom = new Map<string, { q: number; r: number }>();
    
    while (openSet.length > 0) {
      openSet.sort((a, b) => a.f - b.f);
      const current = openSet.shift()!;
      
      if (current.q === end.q && current.r === end.r) {
        const path: { q: number; r: number }[] = [];
        let pos: { q: number; r: number } | undefined = { q: current.q, r: current.r };
        while (pos) {
          path.unshift(pos);
          pos = cameFrom.get(hexKey(pos.q, pos.r));
        }
        return path;
      }
      
      closedSet.add(hexKey(current.q, current.r));
      
      for (const neighbor of getHexNeighbors(current.q, current.r)) {
        const key = hexKey(neighbor.q, neighbor.r);
        if (closedSet.has(key)) continue;
        
        const hex = hexes.get(key);
        if (!hex) continue;
        
        const moveCost = hex.isWalkable ? hex.movementCost : 10;
        const g = current.g + moveCost;
        const h = hexDistance(neighbor.q, neighbor.r, end.q, end.r);
        const f = g + h;
        
        const existing = openSet.find(n => n.q === neighbor.q && n.r === neighbor.r);
        if (!existing || g < existing.g) {
          if (existing) {
            existing.g = g;
            existing.f = f;
          } else {
            openSet.push({ q: neighbor.q, r: neighbor.r, f, g });
          }
          cameFrom.set(key, { q: current.q, r: current.r });
        }
      }
    }
    
    return [];
  }
  
  private placeObjects(hexes: Map<string, HexCell>, zoneDef: ZoneDefinition): void {
    const biomeDef = BIOME_DEFINITIONS[zoneDef.biome];
    const allObjects = [...biomeDef.commonObjects, ...biomeDef.rareObjects];
    
    for (const [key, hex] of hexes.entries()) {
      if (!hex.isWalkable) continue;
      if (hex.isRoad) continue;
      if (hex.pointOfInterest) continue;
      if (hex.object !== 'none') continue;
      
      if (this.rng.next() < zoneDef.objectDensity) {
        const weights: Record<string, number> = {};
        for (const obj of allObjects) {
          weights[obj] = biomeDef.commonObjects.includes(obj) ? 2 : 0.5;
        }
        
        for (const [obj, weight] of Object.entries(zoneDef.objectOverrides)) {
          if (weight !== undefined) {
            weights[obj] = weight;
          }
        }
        
        const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0);
        let roll = this.rng.next() * totalWeight;
        
        for (const [obj, weight] of Object.entries(weights)) {
          roll -= weight;
          if (roll <= 0) {
            hex.object = obj as ObjectType;
            
            if (obj.includes('tree') || obj.includes('rock') || obj.includes('boulder') || obj.includes('pillar')) {
              hex.isWalkable = false;
            }
            break;
          }
        }
      }
    }
  }
  
  private placeEncounterSockets(
    hexes: Map<string, HexCell>,
    zoneDef: ZoneDefinition,
    entrances: { q: number; r: number }[],
    exits: { q: number; r: number }[]
  ): void {
    if (entrances.length === 0 || exits.length === 0) return;
    
    const mainPath = this.findPath(hexes, entrances[0], exits[0]);
    if (mainPath.length === 0) return;
    
    const sortedSockets = [...zoneDef.encounterSockets].sort((a, b) => a.progressionOrder - b.progressionOrder);
    
    for (const socket of sortedSockets) {
      const progressPercent = socket.progressionOrder / (sortedSockets.length + 1);
      const pathIndex = Math.floor(progressPercent * mainPath.length);
      const basePos = mainPath[Math.min(pathIndex, mainPath.length - 1)];
      
      const offsetQ = this.rng.nextInt(-3, 3);
      const offsetR = this.rng.nextInt(-3, 3);
      const targetQ = basePos.q + offsetQ;
      const targetR = basePos.r + offsetR;
      
      const targetHex = hexes.get(hexKey(targetQ, targetR));
      if (targetHex && targetHex.isWalkable) {
        targetHex.spawnPoint = 'enemy';
        
        this.placedEncounterSockets.push({
          id: socket.id,
          position: { q: targetQ, r: targetR },
          progressionOrder: socket.progressionOrder,
          triggerRadius: socket.triggerRadius,
          difficulty: socket.lootTier
        });
        
        this.clearAreaAroundHex(hexes, targetQ, targetR, 2);
      }
    }
  }
  
  private placeLoreNodes(hexes: Map<string, HexCell>, zoneDef: ZoneDefinition): void {
    const walkableHexes = Array.from(hexes.values()).filter(h => 
      h.isWalkable && !h.pointOfInterest && !h.spawnPoint && h.object === 'none'
    );
    
    for (const lore of zoneDef.loreNodes) {
      if (walkableHexes.length === 0) break;
      
      const index = this.rng.nextInt(0, walkableHexes.length - 1);
      const hex = walkableHexes.splice(index, 1)[0];
      
      hex.pointOfInterest = 'secret';
    }
  }
}

export function generateQuestZones(quest: QuestBlock, playerLevel: number, salt?: string): Map<string, MapZone> {
  const generator = new QuestZoneGenerator(quest, playerLevel, salt);
  return generator.generateAllZones();
}

// Flood the map from spawn. Join isolated islands through the shortest barrier
// found by a multi-source search, preserving all unrelated trees and water.
export function connectWalkableHexes(hexes: Map<string, HexCell>, start: {q:number;r:number}) {
  const root = hexKey(start.q, start.r);
  if (!hexes.has(root)) return;
  const connected = new Set<string>();
  const frontier: string[] = [];
  const flood = (key: string) => {
    const queue = [key];
    connected.add(key);
    frontier.push(key);
    for (const k of queue) {
      const h = hexes.get(k)!;
      for (const n of getHexNeighbors(h.q, h.r)) {
        const id = hexKey(n.q,n.r);
        if (!connected.has(id) && hexes.get(id)?.isWalkable) {
          connected.add(id);
          frontier.push(id);
          queue.push(id);
        }
      }
    }
  };
  flood(root);
  const queue = frontier;
  const parent = new Map<string,string>();
  for (const k of queue) {
    const h = hexes.get(k)!;
    for (const n of getHexNeighbors(h.q,h.r)) {
      const id = hexKey(n.q,n.r);
      const cell = hexes.get(id);
      if (!cell || connected.has(id) || parent.has(id)) continue;
      parent.set(id,k);
      if (!cell.isWalkable) { queue.push(id); continue; }
      for (let cursor = k; !connected.has(cursor); cursor = parent.get(cursor)!) {
        Object.assign(hexes.get(cursor)!, {isRoad:true, isWater:false, isWalkable:true, movementCost:1, terrain:"dirt", object:"none"});
        connected.add(cursor);
      }
      flood(id);
    }
  }
}
