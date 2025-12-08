export type BiomeType = 
  | 'plains' 
  | 'forest' 
  | 'dense_forest'
  | 'mountain' 
  | 'cave' 
  | 'dungeon' 
  | 'swamp' 
  | 'ruins' 
  | 'coast' 
  | 'river'
  | 'village'
  | 'road';

export type TerrainType = 
  | 'grass' 
  | 'dirt' 
  | 'stone' 
  | 'water' 
  | 'deep_water'
  | 'mud'
  | 'sand'
  | 'snow'
  | 'cave_floor'
  | 'dungeon_floor';

export type ObjectType = 
  | 'tree_oak'
  | 'tree_pine' 
  | 'tree_dead'
  | 'bush'
  | 'rock_small'
  | 'rock_large'
  | 'boulder'
  | 'ruins_pillar'
  | 'ruins_wall'
  | 'ruins_archway'
  | 'cave_stalagmite'
  | 'cave_crystal'
  | 'bridge'
  | 'campfire'
  | 'chest'
  | 'door'
  | 'trap'
  | 'shrine'
  | 'well'
  | 'signpost'
  | 'tent'
  | 'wagon'
  | 'barrel'
  | 'crate'
  | 'torch'
  | 'grave'
  | 'statue'
  | 'altar'
  | 'portal'
  | 'shipwreck'
  | 'none';

export type PointOfInterestType = 
  | 'entrance'
  | 'exit'
  | 'boss_spawn'
  | 'treasure'
  | 'camp'
  | 'merchant'
  | 'quest_giver'
  | 'secret'
  | 'trap'
  | 'puzzle'
  | 'rest_point'
  | 'waypoint';

export interface BiomeDefinition {
  id: BiomeType;
  name: string;
  description: string;
  baseVisibilityRadius: number;
  movementCostMultiplier: number;
  encounterChanceBase: number;
  encounterChancePerMove: number;
  ambientDanger: number;
  allowedTerrains: TerrainType[];
  commonObjects: ObjectType[];
  rareObjects: ObjectType[];
  colors: {
    primary: string;
    secondary: string;
    accent: string;
    fog: string;
  };
  generationRules: {
    minOpenSpace: number;
    maxOpenSpace: number;
    clusterDensity: number;
    pathWidth: number;
    roomChance?: number;
    corridorChance?: number;
  };
}

export interface HexCell {
  q: number;
  r: number;
  terrain: TerrainType;
  biome: BiomeType;
  object: ObjectType;
  elevation: number;
  isWalkable: boolean;
  isRoad: boolean;
  isWater: boolean;
  movementCost: number;
  visibilityModifier: number;
  revealed: boolean;
  visited: boolean;
  pointOfInterest?: PointOfInterestType;
  spawnPoint?: 'player' | 'enemy' | 'ally' | 'boss';
  metadata?: Record<string, unknown>;
}

export interface PortalData {
  id: string;
  type: 'entrance' | 'exit' | 'bidirectional' | 'locked';
  position: { q: number; r: number };
  targetZoneId: string;
  visualStyle: string;
  unlockCondition?: string;
}

export interface LightingZoneData {
  center: { q: number; r: number };
  radius: number;
  color: string;
  intensity: number;
  flickerRate: number;
}

export interface BossArenaData {
  center: { q: number; r: number };
  radius: number;
  shape: string;
  featureHexes: { q: number; r: number; type: string }[];
}

export interface NavigationMeshData {
  walkableHexKeys: string[];
  pathCache: Map<string, { q: number; r: number }[]>;
  entranceToExitPath: { q: number; r: number }[];
}

export interface EncounterSocketData {
  id: string;
  hexPosition: { q: number; r: number };
  progressionOrder: number;
  triggerRadius: number;
  difficulty: string;
}

export interface MapZone {
  id: string;
  name: string;
  description: string;
  biome: BiomeType;
  width: number;
  height: number;
  hexes: Map<string, HexCell>;
  entrances: { q: number; r: number; fromZone?: string; portalId?: string }[];
  exits: { q: number; r: number; toZone?: string; portalId?: string }[];
  pointsOfInterest: { q: number; r: number; type: PointOfInterestType }[];
  encounterTable: string[];
  bossEncounter?: string;
  minLevel: number;
  maxLevel: number;
  portals?: PortalData[];
  lightingZones?: LightingZoneData[];
  bossArena?: BossArenaData;
  navigationMesh?: NavigationMeshData;
  encounterSockets?: EncounterSocketData[];
  isBossZone?: boolean;
  order?: number;
}

export const BIOME_DEFINITIONS: Record<BiomeType, BiomeDefinition> = {
  plains: {
    id: 'plains',
    name: 'Open Plains',
    description: 'Wide open grasslands with scattered rocks and occasional trees',
    baseVisibilityRadius: 8,
    movementCostMultiplier: 1.0,
    encounterChanceBase: 0.05,
    encounterChancePerMove: 0.03,
    ambientDanger: 1,
    allowedTerrains: ['grass', 'dirt'],
    commonObjects: ['rock_small', 'bush'],
    rareObjects: ['tree_oak', 'well', 'signpost'],
    colors: {
      primary: '#7cb342',
      secondary: '#9ccc65',
      accent: '#558b2f',
      fog: 'rgba(200, 200, 180, 0.8)'
    },
    generationRules: {
      minOpenSpace: 0.7,
      maxOpenSpace: 0.9,
      clusterDensity: 0.1,
      pathWidth: 3
    }
  },
  
  forest: {
    id: 'forest',
    name: 'Woodland',
    description: 'Light forest with clearings and winding paths',
    baseVisibilityRadius: 5,
    movementCostMultiplier: 1.2,
    encounterChanceBase: 0.08,
    encounterChancePerMove: 0.05,
    ambientDanger: 2,
    allowedTerrains: ['grass', 'dirt'],
    commonObjects: ['tree_oak', 'tree_pine', 'bush', 'rock_small'],
    rareObjects: ['shrine', 'campfire', 'chest'],
    colors: {
      primary: '#2e7d32',
      secondary: '#43a047',
      accent: '#1b5e20',
      fog: 'rgba(30, 60, 30, 0.85)'
    },
    generationRules: {
      minOpenSpace: 0.3,
      maxOpenSpace: 0.5,
      clusterDensity: 0.4,
      pathWidth: 2
    }
  },
  
  dense_forest: {
    id: 'dense_forest',
    name: 'Dark Forest',
    description: 'Thick, ancient forest where light barely penetrates',
    baseVisibilityRadius: 3,
    movementCostMultiplier: 1.5,
    encounterChanceBase: 0.12,
    encounterChancePerMove: 0.08,
    ambientDanger: 4,
    allowedTerrains: ['grass', 'dirt', 'mud'],
    commonObjects: ['tree_oak', 'tree_pine', 'tree_dead', 'bush', 'rock_small'],
    rareObjects: ['shrine', 'grave', 'ruins_pillar', 'chest'],
    colors: {
      primary: '#1b5e20',
      secondary: '#2e7d32',
      accent: '#0d3d12',
      fog: 'rgba(10, 30, 10, 0.9)'
    },
    generationRules: {
      minOpenSpace: 0.15,
      maxOpenSpace: 0.3,
      clusterDensity: 0.6,
      pathWidth: 1
    }
  },
  
  mountain: {
    id: 'mountain',
    name: 'Mountain Pass',
    description: 'Rocky mountain terrain with narrow paths and steep cliffs',
    baseVisibilityRadius: 10,
    movementCostMultiplier: 1.8,
    encounterChanceBase: 0.06,
    encounterChancePerMove: 0.04,
    ambientDanger: 3,
    allowedTerrains: ['stone', 'dirt', 'snow'],
    commonObjects: ['rock_large', 'boulder', 'rock_small'],
    rareObjects: ['cave_stalagmite', 'shrine', 'bridge'],
    colors: {
      primary: '#616161',
      secondary: '#9e9e9e',
      accent: '#424242',
      fog: 'rgba(100, 100, 110, 0.8)'
    },
    generationRules: {
      minOpenSpace: 0.2,
      maxOpenSpace: 0.4,
      clusterDensity: 0.5,
      pathWidth: 2
    }
  },
  
  cave: {
    id: 'cave',
    name: 'Cavern',
    description: 'Underground cave system with winding tunnels and chambers',
    baseVisibilityRadius: 2,
    movementCostMultiplier: 1.3,
    encounterChanceBase: 0.10,
    encounterChancePerMove: 0.06,
    ambientDanger: 4,
    allowedTerrains: ['cave_floor', 'stone', 'water'],
    commonObjects: ['cave_stalagmite', 'rock_small', 'rock_large'],
    rareObjects: ['cave_crystal', 'chest', 'torch', 'altar'],
    colors: {
      primary: '#37474f',
      secondary: '#455a64',
      accent: '#263238',
      fog: 'rgba(0, 0, 0, 0.95)'
    },
    generationRules: {
      minOpenSpace: 0.25,
      maxOpenSpace: 0.45,
      clusterDensity: 0.3,
      pathWidth: 2,
      roomChance: 0.15,
      corridorChance: 0.7
    }
  },
  
  dungeon: {
    id: 'dungeon',
    name: 'Dungeon',
    description: 'Ancient constructed dungeon with rooms, corridors, and traps',
    baseVisibilityRadius: 3,
    movementCostMultiplier: 1.0,
    encounterChanceBase: 0.15,
    encounterChancePerMove: 0.08,
    ambientDanger: 5,
    allowedTerrains: ['dungeon_floor', 'stone'],
    commonObjects: ['torch', 'barrel', 'crate'],
    rareObjects: ['chest', 'trap', 'door', 'altar', 'statue'],
    colors: {
      primary: '#4e342e',
      secondary: '#6d4c41',
      accent: '#3e2723',
      fog: 'rgba(0, 0, 0, 0.95)'
    },
    generationRules: {
      minOpenSpace: 0.35,
      maxOpenSpace: 0.55,
      clusterDensity: 0.1,
      pathWidth: 3,
      roomChance: 0.3,
      corridorChance: 0.5
    }
  },
  
  swamp: {
    id: 'swamp',
    name: 'Murky Swamp',
    description: 'Treacherous wetlands with hidden dangers beneath the murky water',
    baseVisibilityRadius: 4,
    movementCostMultiplier: 2.0,
    encounterChanceBase: 0.10,
    encounterChancePerMove: 0.07,
    ambientDanger: 4,
    allowedTerrains: ['mud', 'water', 'grass'],
    commonObjects: ['tree_dead', 'bush', 'rock_small'],
    rareObjects: ['shrine', 'grave', 'chest'],
    colors: {
      primary: '#5d4037',
      secondary: '#6d4c41',
      accent: '#33691e',
      fog: 'rgba(60, 80, 40, 0.85)'
    },
    generationRules: {
      minOpenSpace: 0.4,
      maxOpenSpace: 0.6,
      clusterDensity: 0.35,
      pathWidth: 1
    }
  },
  
  ruins: {
    id: 'ruins',
    name: 'Ancient Ruins',
    description: 'Crumbling remnants of a once-great civilization',
    baseVisibilityRadius: 6,
    movementCostMultiplier: 1.2,
    encounterChanceBase: 0.08,
    encounterChancePerMove: 0.05,
    ambientDanger: 3,
    allowedTerrains: ['stone', 'dirt', 'grass'],
    commonObjects: ['ruins_pillar', 'ruins_wall', 'rock_large', 'rock_small'],
    rareObjects: ['ruins_archway', 'statue', 'altar', 'chest', 'trap'],
    colors: {
      primary: '#78909c',
      secondary: '#90a4ae',
      accent: '#546e7a',
      fog: 'rgba(120, 120, 130, 0.8)'
    },
    generationRules: {
      minOpenSpace: 0.4,
      maxOpenSpace: 0.6,
      clusterDensity: 0.35,
      pathWidth: 2
    }
  },
  
  coast: {
    id: 'coast',
    name: 'Coastal Shore',
    description: 'Sandy beaches meeting the endless sea',
    baseVisibilityRadius: 10,
    movementCostMultiplier: 1.3,
    encounterChanceBase: 0.04,
    encounterChancePerMove: 0.03,
    ambientDanger: 2,
    allowedTerrains: ['sand', 'water', 'deep_water', 'grass'],
    commonObjects: ['rock_small', 'rock_large'],
    rareObjects: ['chest', 'shipwreck', 'campfire'],
    colors: {
      primary: '#ffd54f',
      secondary: '#64b5f6',
      accent: '#1976d2',
      fog: 'rgba(200, 220, 240, 0.7)'
    },
    generationRules: {
      minOpenSpace: 0.6,
      maxOpenSpace: 0.8,
      clusterDensity: 0.15,
      pathWidth: 3
    }
  },
  
  river: {
    id: 'river',
    name: 'Riverside',
    description: 'Flowing river with banks and crossing points',
    baseVisibilityRadius: 7,
    movementCostMultiplier: 1.1,
    encounterChanceBase: 0.05,
    encounterChancePerMove: 0.03,
    ambientDanger: 2,
    allowedTerrains: ['water', 'grass', 'dirt', 'sand'],
    commonObjects: ['rock_small', 'bush', 'tree_oak'],
    rareObjects: ['bridge', 'campfire', 'chest'],
    colors: {
      primary: '#4fc3f7',
      secondary: '#81c784',
      accent: '#0288d1',
      fog: 'rgba(180, 200, 220, 0.75)'
    },
    generationRules: {
      minOpenSpace: 0.5,
      maxOpenSpace: 0.7,
      clusterDensity: 0.2,
      pathWidth: 2
    }
  },
  
  village: {
    id: 'village',
    name: 'Village',
    description: 'A small settlement with buildings and villagers',
    baseVisibilityRadius: 8,
    movementCostMultiplier: 0.8,
    encounterChanceBase: 0.02,
    encounterChancePerMove: 0.01,
    ambientDanger: 0,
    allowedTerrains: ['dirt', 'grass', 'stone'],
    commonObjects: ['tent', 'barrel', 'crate', 'wagon', 'well'],
    rareObjects: ['shrine', 'statue', 'signpost'],
    colors: {
      primary: '#8d6e63',
      secondary: '#a1887f',
      accent: '#5d4037',
      fog: 'rgba(200, 180, 160, 0.6)'
    },
    generationRules: {
      minOpenSpace: 0.5,
      maxOpenSpace: 0.7,
      clusterDensity: 0.25,
      pathWidth: 3
    }
  },
  
  road: {
    id: 'road',
    name: 'Trade Road',
    description: 'Well-traveled road connecting settlements',
    baseVisibilityRadius: 8,
    movementCostMultiplier: 0.7,
    encounterChanceBase: 0.04,
    encounterChancePerMove: 0.02,
    ambientDanger: 1,
    allowedTerrains: ['dirt', 'stone', 'grass'],
    commonObjects: ['signpost', 'rock_small'],
    rareObjects: ['campfire', 'wagon', 'chest'],
    colors: {
      primary: '#8d6e63',
      secondary: '#7cb342',
      accent: '#6d4c41',
      fog: 'rgba(180, 180, 160, 0.7)'
    },
    generationRules: {
      minOpenSpace: 0.7,
      maxOpenSpace: 0.9,
      clusterDensity: 0.1,
      pathWidth: 3
    }
  }
};

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function parseHexKey(key: string): { q: number; r: number } {
  const [q, r] = key.split(',').map(Number);
  return { q, r };
}

export function hexDistance(q1: number, r1: number, q2: number, r2: number): number {
  return (Math.abs(q1 - q2) + Math.abs(q1 + r1 - q2 - r2) + Math.abs(r1 - r2)) / 2;
}

export function getHexNeighbors(q: number, r: number): { q: number; r: number }[] {
  return [
    { q: q + 1, r: r },
    { q: q + 1, r: r - 1 },
    { q: q, r: r - 1 },
    { q: q - 1, r: r },
    { q: q - 1, r: r + 1 },
    { q: q, r: r + 1 }
  ];
}

export function hexToPixel(q: number, r: number, hexSize: number): { x: number; y: number } {
  const x = hexSize * (3/2 * q);
  const y = hexSize * (Math.sqrt(3)/2 * q + Math.sqrt(3) * r);
  return { x, y };
}

export function pixelToHex(x: number, y: number, hexSize: number): { q: number; r: number } {
  const q = (2/3 * x) / hexSize;
  const r = (-1/3 * x + Math.sqrt(3)/3 * y) / hexSize;
  return { q: Math.round(q), r: Math.round(r) };
}

export function getHexesInRadius(centerQ: number, centerR: number, radius: number): { q: number; r: number }[] {
  const hexes: { q: number; r: number }[] = [];
  for (let dq = -radius; dq <= radius; dq++) {
    const r1 = Math.max(-radius, -dq - radius);
    const r2 = Math.min(radius, -dq + radius);
    for (let dr = r1; dr <= r2; dr++) {
      hexes.push({ q: centerQ + dq, r: centerR + dr });
    }
  }
  return hexes;
}

export function createEmptyHex(q: number, r: number, biome: BiomeType): HexCell {
  const biomeDef = BIOME_DEFINITIONS[biome];
  return {
    q,
    r,
    terrain: biomeDef.allowedTerrains[0],
    biome,
    object: 'none',
    elevation: 0,
    isWalkable: true,
    isRoad: false,
    isWater: false,
    movementCost: biomeDef.movementCostMultiplier,
    visibilityModifier: 0,
    revealed: false,
    visited: false
  };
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
  
  shuffle<T>(array: T[]): T[] {
    const result = [...array];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
}

export class MapGenerator {
  private rng: SeededRandom;
  private width: number;
  private height: number;
  private biome: BiomeType;
  private biomeDef: BiomeDefinition;
  private hexes: Map<string, HexCell>;
  
  constructor(width: number, height: number, biome: BiomeType, seed?: number) {
    this.width = width;
    this.height = height;
    this.biome = biome;
    this.biomeDef = BIOME_DEFINITIONS[biome];
    this.rng = new SeededRandom(seed || Date.now());
    this.hexes = new Map();
  }
  
  generate(): MapZone {
    this.initializeHexes();
    
    switch (this.biome) {
      case 'cave':
      case 'dungeon':
        this.generateCaveSystem();
        break;
      case 'forest':
      case 'dense_forest':
        this.generateForest();
        break;
      case 'mountain':
        this.generateMountain();
        break;
      case 'swamp':
        this.generateSwamp();
        break;
      case 'ruins':
        this.generateRuins();
        break;
      case 'coast':
      case 'river':
        this.generateWaterBiome();
        break;
      case 'village':
        this.generateVillage();
        break;
      default:
        this.generatePlains();
    }
    
    this.generateRoads();
    this.placeObjects();
    this.calculateMovementCosts();
    
    const entrances = this.findEntrances();
    const exits = this.findExits();
    const pois = this.findPointsOfInterest();
    
    return {
      id: `${this.biome}_${Date.now()}`,
      name: this.biomeDef.name,
      description: this.biomeDef.description,
      biome: this.biome,
      width: this.width,
      height: this.height,
      hexes: this.hexes,
      entrances,
      exits,
      pointsOfInterest: pois,
      encounterTable: this.getEncounterTable(),
      minLevel: 1,
      maxLevel: 5
    };
  }
  
  private initializeHexes(): void {
    const centerQ = Math.floor(this.width / 2);
    const centerR = Math.floor(this.height / 2);
    const baseRadius = Math.min(this.width, this.height) * 0.45;
    
    for (let q = 0; q < this.width; q++) {
      for (let r = 0; r < this.height; r++) {
        const dist = hexDistance(q, r, centerQ, centerR);
        
        const noiseValue = this.simpleNoise(q * 0.1, r * 0.1);
        const radiusVariation = baseRadius * (0.7 + noiseValue * 0.4);
        
        if (dist <= radiusVariation) {
          const hex = createEmptyHex(q, r, this.biome);
          this.hexes.set(hexKey(q, r), hex);
        }
      }
    }
  }
  
  private simpleNoise(x: number, y: number): number {
    const seed = this.rng.next() * 10000;
    const n = Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453;
    return Math.abs((n - Math.floor(n)));
  }
  
  private generatePlains(): void {
    for (const [, hex] of Array.from(this.hexes)) {
      hex.terrain = this.rng.next() < 0.8 ? 'grass' : 'dirt';
      hex.isWalkable = true;
      
      if (this.rng.next() < 0.05) {
        hex.object = this.rng.next() < 0.7 ? 'rock_small' : 'bush';
      }
    }
  }
  
  private generateForest(): void {
    const treeDensity = this.biome === 'dense_forest' ? 0.6 : 0.35;
    const clearingCenters: { q: number; r: number }[] = [];
    
    const numClearings = Math.floor(this.width * this.height * 0.002);
    for (let i = 0; i < numClearings; i++) {
      clearingCenters.push({
        q: this.rng.nextInt(5, this.width - 5),
        r: this.rng.nextInt(5, this.height - 5)
      });
    }
    
    for (const [, hex] of Array.from(this.hexes)) {
      hex.terrain = this.rng.next() < 0.85 ? 'grass' : 'dirt';
      
      let inClearing = false;
      for (const center of clearingCenters) {
        const dist = hexDistance(hex.q, hex.r, center.q, center.r);
        if (dist < 4) {
          inClearing = true;
          break;
        }
      }
      
      if (!inClearing && this.rng.next() < treeDensity) {
        const treeType = this.rng.next();
        if (treeType < 0.5) {
          hex.object = 'tree_oak';
        } else if (treeType < 0.85) {
          hex.object = 'tree_pine';
        } else {
          hex.object = 'bush';
        }
        hex.visibilityModifier = -2;
      }
      
      hex.isWalkable = hex.object === 'none' || hex.object === 'bush';
    }
  }
  
  private generateCaveSystem(): void {
    for (const [, hex] of Array.from(this.hexes)) {
      hex.terrain = 'stone';
      hex.isWalkable = false;
      hex.object = 'boulder';
    }
    
    const rooms: { q: number; r: number; size: number }[] = [];
    const numRooms = Math.floor(this.width * this.height * 0.003);
    
    for (let i = 0; i < numRooms; i++) {
      const room = {
        q: this.rng.nextInt(8, this.width - 8),
        r: this.rng.nextInt(8, this.height - 8),
        size: this.rng.nextInt(3, 6)
      };
      
      let overlap = false;
      for (const existing of rooms) {
        if (hexDistance(room.q, room.r, existing.q, existing.r) < room.size + existing.size + 2) {
          overlap = true;
          break;
        }
      }
      
      if (!overlap) {
        rooms.push(room);
        this.carveRoom(room.q, room.r, room.size);
      }
    }
    
    for (let i = 0; i < rooms.length - 1; i++) {
      this.carveCorridor(rooms[i].q, rooms[i].r, rooms[i + 1].q, rooms[i + 1].r);
    }
    
    if (rooms.length > 0) {
      const entrance = rooms[0];
      const entranceHex = this.hexes.get(hexKey(entrance.q, entrance.r));
      if (entranceHex) {
        entranceHex.pointOfInterest = 'entrance';
        entranceHex.spawnPoint = 'player';
      }
      
      const exit = rooms[rooms.length - 1];
      const exitHex = this.hexes.get(hexKey(exit.q, exit.r));
      if (exitHex) {
        exitHex.pointOfInterest = 'exit';
        if (this.rng.next() < 0.3) {
          exitHex.spawnPoint = 'boss';
        }
      }
    }
  }
  
  private carveRoom(centerQ: number, centerR: number, radius: number): void {
    const hexes = getHexesInRadius(centerQ, centerR, radius);
    for (const { q, r } of hexes) {
      const hex = this.hexes.get(hexKey(q, r));
      if (hex) {
        hex.terrain = this.biome === 'dungeon' ? 'dungeon_floor' : 'cave_floor';
        hex.isWalkable = true;
        hex.object = 'none';
        
        if (this.rng.next() < 0.1) {
          hex.object = this.biome === 'dungeon' ? 'torch' : 'cave_stalagmite';
          if (hex.object === 'cave_stalagmite') hex.isWalkable = false;
        }
      }
    }
  }
  
  private carveCorridor(q1: number, r1: number, q2: number, r2: number): void {
    let q = q1;
    let r = r1;
    
    while (q !== q2 || r !== r2) {
      const hex = this.hexes.get(hexKey(q, r));
      if (hex) {
        hex.terrain = this.biome === 'dungeon' ? 'dungeon_floor' : 'cave_floor';
        hex.isWalkable = true;
        hex.object = 'none';
      }
      
      for (const neighbor of getHexNeighbors(q, r)) {
        const neighborHex = this.hexes.get(hexKey(neighbor.q, neighbor.r));
        if (neighborHex && this.rng.next() < 0.3) {
          neighborHex.terrain = this.biome === 'dungeon' ? 'dungeon_floor' : 'cave_floor';
          neighborHex.isWalkable = true;
          neighborHex.object = 'none';
        }
      }
      
      if (this.rng.next() < 0.5 && q !== q2) {
        q += q < q2 ? 1 : -1;
      } else if (r !== r2) {
        r += r < r2 ? 1 : -1;
      } else {
        q += q < q2 ? 1 : -1;
      }
    }
  }
  
  private generateMountain(): void {
    for (let q = 0; q < this.width; q++) {
      for (let r = 0; r < this.height; r++) {
        const hex = this.hexes.get(hexKey(q, r));
        if (!hex) continue;
        
        const noiseVal = this.perlinNoise(q * 0.1, r * 0.1);
        hex.elevation = noiseVal;
        
        if (noiseVal > 0.6) {
          hex.terrain = 'stone';
          hex.object = this.rng.next() < 0.5 ? 'boulder' : 'rock_large';
          hex.isWalkable = false;
        } else if (noiseVal > 0.3) {
          hex.terrain = 'stone';
          hex.object = this.rng.next() < 0.2 ? 'rock_small' : 'none';
          hex.isWalkable = true;
        } else {
          hex.terrain = 'dirt';
          hex.isWalkable = true;
        }
      }
    }
    
    this.carvePassage(0, Math.floor(this.height / 2), this.width - 1, Math.floor(this.height / 2));
  }
  
  private carvePassage(q1: number, r1: number, q2: number, r2: number): void {
    let q = q1;
    let r = r1;
    
    while (q <= q2) {
      for (let dr = -2; dr <= 2; dr++) {
        const hex = this.hexes.get(hexKey(q, r + dr));
        if (hex) {
          hex.terrain = 'dirt';
          hex.isWalkable = true;
          hex.object = 'none';
          hex.isRoad = Math.abs(dr) <= 1;
        }
      }
      
      q++;
      if (this.rng.next() < 0.3) {
        r += this.rng.next() < 0.5 ? 1 : -1;
        r = Math.max(3, Math.min(this.height - 3, r));
      }
    }
  }
  
  private generateSwamp(): void {
    for (const [, hex] of Array.from(this.hexes)) {
      const noiseVal = this.perlinNoise(hex.q * 0.15, hex.r * 0.15);
      
      if (noiseVal > 0.5) {
        hex.terrain = 'water';
        hex.isWater = true;
        hex.isWalkable = false;
        hex.movementCost = 999;
      } else if (noiseVal > 0.2) {
        hex.terrain = 'mud';
        hex.isWalkable = true;
        hex.movementCost = 2.5;
      } else {
        hex.terrain = 'grass';
        hex.isWalkable = true;
        
        if (this.rng.next() < 0.25) {
          hex.object = 'tree_dead';
          hex.visibilityModifier = -1;
        }
      }
    }
    
    this.carveSwampPath();
  }
  
  private carveSwampPath(): void {
    let r = Math.floor(this.height / 2);
    for (let q = 0; q < this.width; q++) {
      for (let dr = -1; dr <= 1; dr++) {
        const hex = this.hexes.get(hexKey(q, r + dr));
        if (hex) {
          hex.terrain = 'mud';
          hex.isWalkable = true;
          hex.isWater = false;
          hex.movementCost = 1.5;
          hex.object = 'none';
          if (dr === 0) hex.isRoad = true;
        }
      }
      
      if (this.rng.next() < 0.2) {
        r += this.rng.next() < 0.5 ? 1 : -1;
        r = Math.max(2, Math.min(this.height - 2, r));
      }
    }
  }
  
  private generateRuins(): void {
    for (const [, hex] of Array.from(this.hexes)) {
      hex.terrain = this.rng.next() < 0.6 ? 'stone' : 'dirt';
      hex.isWalkable = true;
    }
    
    const numBuildings = Math.floor(this.width * this.height * 0.002);
    for (let i = 0; i < numBuildings; i++) {
      const centerQ = this.rng.nextInt(5, this.width - 5);
      const centerR = this.rng.nextInt(5, this.height - 5);
      const size = this.rng.nextInt(2, 4);
      
      this.generateRuinedBuilding(centerQ, centerR, size);
    }
  }
  
  private generateRuinedBuilding(centerQ: number, centerR: number, size: number): void {
    const perimeter = getHexesInRadius(centerQ, centerR, size)
      .filter(({ q, r }) => hexDistance(q, r, centerQ, centerR) >= size - 1);
    
    for (const { q, r } of perimeter) {
      const hex = this.hexes.get(hexKey(q, r));
      if (hex && this.rng.next() < 0.7) {
        hex.object = this.rng.next() < 0.6 ? 'ruins_wall' : 'ruins_pillar';
        hex.isWalkable = false;
      }
    }
    
    const interior = getHexesInRadius(centerQ, centerR, size - 1);
    for (const { q, r } of interior) {
      const hex = this.hexes.get(hexKey(q, r));
      if (hex) {
        hex.terrain = 'stone';
        if (this.rng.next() < 0.1) {
          hex.object = this.rng.next() < 0.5 ? 'barrel' : 'crate';
        }
      }
    }
  }
  
  private generateWaterBiome(): void {
    const riverWidth = this.biome === 'river' ? 4 : 0;
    const isCoast = this.biome === 'coast';
    
    for (const [, hex] of Array.from(this.hexes)) {
      if (isCoast) {
        if (hex.r > this.height * 0.6) {
          hex.terrain = hex.r > this.height * 0.8 ? 'deep_water' : 'water';
          hex.isWater = true;
          hex.isWalkable = false;
        } else if (hex.r > this.height * 0.4) {
          hex.terrain = 'sand';
          hex.isWalkable = true;
        } else {
          hex.terrain = 'grass';
          hex.isWalkable = true;
        }
      } else {
        const distFromCenter = Math.abs(hex.r - this.height / 2);
        if (distFromCenter < riverWidth) {
          hex.terrain = distFromCenter < riverWidth / 2 ? 'deep_water' : 'water';
          hex.isWater = true;
          hex.isWalkable = false;
        } else if (distFromCenter < riverWidth + 2) {
          hex.terrain = 'sand';
          hex.isWalkable = true;
        } else {
          hex.terrain = 'grass';
          hex.isWalkable = true;
        }
      }
    }
    
    if (!isCoast) {
      this.placeBridges();
    }
  }
  
  private placeBridges(): void {
    const bridgeSpacing = 15;
    for (let q = bridgeSpacing; q < this.width - bridgeSpacing; q += bridgeSpacing) {
      for (let r = 0; r < this.height; r++) {
        const hex = this.hexes.get(hexKey(q, r));
        if (hex && hex.isWater) {
          hex.object = 'bridge';
          hex.isWalkable = true;
          hex.isRoad = true;
        }
      }
    }
  }
  
  private generateVillage(): void {
    for (const [, hex] of Array.from(this.hexes)) {
      hex.terrain = 'dirt';
      hex.isWalkable = true;
    }
    
    const numBuildings = this.rng.nextInt(4, 8);
    const buildings: { q: number; r: number }[] = [];
    
    for (let i = 0; i < numBuildings; i++) {
      const buildingQ = this.rng.nextInt(10, this.width - 10);
      const buildingR = this.rng.nextInt(10, this.height - 10);
      buildings.push({ q: buildingQ, r: buildingR });
      
      const buildingHexes = getHexesInRadius(buildingQ, buildingR, 2);
      for (const { q, r } of buildingHexes) {
        const hex = this.hexes.get(hexKey(q, r));
        if (hex) {
          const dist = hexDistance(q, r, buildingQ, buildingR);
          if (dist >= 2) {
            if (this.rng.next() < 0.6) {
              hex.object = 'tent';
              hex.isWalkable = false;
            }
          } else {
            hex.terrain = 'stone';
          }
        }
      }
    }
    
    const centerQ = Math.floor(this.width / 2);
    const centerR = Math.floor(this.height / 2);
    const wellHex = this.hexes.get(hexKey(centerQ, centerR));
    if (wellHex) {
      wellHex.object = 'well';
      wellHex.pointOfInterest = 'rest_point';
    }
  }
  
  private generateRoads(): void {
    if (this.biome === 'cave' || this.biome === 'dungeon') return;
    
    const startR = Math.floor(this.height / 2);
    let currentR = startR;
    
    for (let q = 0; q < this.width; q++) {
      const hex = this.hexes.get(hexKey(q, currentR));
      if (hex && hex.isWalkable) {
        hex.isRoad = true;
        hex.terrain = 'dirt';
        hex.movementCost = 0.7;
      }
      
      if (this.rng.next() < 0.15) {
        currentR += this.rng.next() < 0.5 ? 1 : -1;
        currentR = Math.max(5, Math.min(this.height - 5, currentR));
      }
    }
  }
  
  private placeObjects(): void {
    for (const [, hex] of Array.from(this.hexes)) {
      if (hex.object !== 'none' || !hex.isWalkable || hex.isRoad) continue;
      
      const neighbors = getHexNeighbors(hex.q, hex.r);
      let blockedNeighbors = 0;
      for (const n of neighbors) {
        const nHex = this.hexes.get(hexKey(n.q, n.r));
        if (!nHex || !nHex.isWalkable) blockedNeighbors++;
      }
      if (blockedNeighbors >= 3) continue;
      
      const objectChance = this.rng.next();
      const commonChance = 0.05;
      const rareChance = 0.01;
      
      if (objectChance < rareChance && this.biomeDef.rareObjects.length > 0) {
        const idx = this.rng.nextInt(0, this.biomeDef.rareObjects.length - 1);
        hex.object = this.biomeDef.rareObjects[idx];
      } else if (objectChance < commonChance && this.biomeDef.commonObjects.length > 0) {
        const idx = this.rng.nextInt(0, this.biomeDef.commonObjects.length - 1);
        hex.object = this.biomeDef.commonObjects[idx];
      }
      
      if (hex.object === 'tree_oak' || hex.object === 'tree_pine' || hex.object === 'tree_dead') {
        hex.isWalkable = true;
        hex.visibilityModifier = -1;
      } else if (hex.object === 'rock_large' || hex.object === 'boulder' || hex.object === 'ruins_wall') {
        hex.isWalkable = false;
        hex.visibilityModifier = -1;
      }
    }
  }
  
  private calculateMovementCosts(): void {
    for (const [, hex] of Array.from(this.hexes)) {
      if (!hex.isWalkable) {
        hex.movementCost = 999;
        continue;
      }
      
      let cost = this.biomeDef.movementCostMultiplier;
      
      if (hex.isRoad) {
        cost = 0.7;
      } else if (hex.terrain === 'mud') {
        cost *= 1.5;
      } else if (hex.terrain === 'sand') {
        cost *= 1.2;
      } else if (hex.terrain === 'stone') {
        cost *= 1.1;
      }
      
      if (hex.object === 'bush') {
        cost *= 1.2;
      }
      
      hex.movementCost = cost;
    }
  }
  
  private findEntrances(): { q: number; r: number; fromZone?: string }[] {
    const entrances: { q: number; r: number }[] = [];
    
    for (const [, hex] of Array.from(this.hexes)) {
      if (hex.pointOfInterest === 'entrance') {
        entrances.push({ q: hex.q, r: hex.r });
      }
    }
    
    if (entrances.length === 0) {
      const walkableHexes: HexCell[] = [];
      for (const [, hex] of Array.from(this.hexes)) {
        if (hex.isWalkable && hex.object === 'none') {
          walkableHexes.push(hex);
        }
      }
      
      if (walkableHexes.length > 0) {
        const centerQ = Math.floor(this.width / 2);
        const centerR = Math.floor(this.height / 2);
        
        walkableHexes.sort((a, b) => {
          const distA = hexDistance(a.q, a.r, centerQ, centerR);
          const distB = hexDistance(b.q, b.r, centerQ, centerR);
          return distA - distB;
        });
        
        const candidateCount = Math.min(20, Math.floor(walkableHexes.length * 0.3));
        const candidates = walkableHexes.slice(0, Math.max(1, candidateCount));
        const selected = candidates[this.rng.nextInt(0, candidates.length - 1)];
        
        selected.pointOfInterest = 'entrance';
        selected.spawnPoint = 'player';
        entrances.push({ q: selected.q, r: selected.r });
        
        this.clearAreaAroundSpawn(selected.q, selected.r);
      }
    }
    
    return entrances;
  }
  
  private clearAreaAroundSpawn(q: number, r: number): void {
    const neighbors = getHexNeighbors(q, r);
    for (const neighbor of neighbors) {
      const hex = this.hexes.get(hexKey(neighbor.q, neighbor.r));
      if (hex) {
        hex.object = 'none';
        hex.isWalkable = true;
      }
    }
    
    const ring2 = getHexesInRadius(q, r, 2);
    for (const pos of ring2) {
      const hex = this.hexes.get(hexKey(pos.q, pos.r));
      if (hex && !hex.isWalkable) {
        if (this.rng.next() < 0.7) {
          hex.object = 'none';
          hex.isWalkable = true;
        }
      }
    }
  }
  
  private findExits(): { q: number; r: number; toZone?: string }[] {
    const exits: { q: number; r: number }[] = [];
    
    for (const [, hex] of Array.from(this.hexes)) {
      if (hex.pointOfInterest === 'exit') {
        exits.push({ q: hex.q, r: hex.r });
      }
    }
    
    if (exits.length === 0) {
      for (let r = 0; r < this.height; r++) {
        const hex = this.hexes.get(hexKey(this.width - 1, r));
        if (hex && hex.isWalkable) {
          hex.pointOfInterest = 'exit';
          exits.push({ q: this.width - 1, r });
          break;
        }
      }
    }
    
    return exits;
  }
  
  private findPointsOfInterest(): { q: number; r: number; type: PointOfInterestType }[] {
    const pois: { q: number; r: number; type: PointOfInterestType }[] = [];
    
    for (const [, hex] of Array.from(this.hexes)) {
      if (hex.pointOfInterest) {
        pois.push({ q: hex.q, r: hex.r, type: hex.pointOfInterest });
      }
    }
    
    return pois;
  }
  
  private getEncounterTable(): string[] {
    switch (this.biome) {
      case 'forest':
      case 'dense_forest':
        return ['wolf', 'spider', 'goblin', 'bugbear'];
      case 'cave':
        return ['spider', 'skeleton', 'zombie', 'bugbear'];
      case 'dungeon':
        return ['skeleton', 'zombie', 'orc', 'bugbear'];
      case 'mountain':
        return ['orc', 'ogre', 'wolf'];
      case 'swamp':
        return ['zombie', 'spider', 'wolf'];
      case 'ruins':
        return ['skeleton', 'zombie', 'goblin'];
      default:
        return ['goblin', 'wolf', 'orc'];
    }
  }
  
  private perlinNoise(x: number, y: number): number {
    const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return n - Math.floor(n);
  }
}

export function generateMap(
  width: number, 
  height: number, 
  biome: BiomeType, 
  seed?: number
): MapZone {
  const generator = new MapGenerator(width, height, biome, seed);
  return generator.generate();
}

export function serializeMap(zone: MapZone): object {
  return {
    ...zone,
    hexes: Array.from(zone.hexes.entries())
  };
}

export function deserializeMap(data: { hexes: [string, HexCell][] } & Omit<MapZone, 'hexes'>): MapZone {
  return {
    ...data,
    hexes: new Map(data.hexes)
  };
}
