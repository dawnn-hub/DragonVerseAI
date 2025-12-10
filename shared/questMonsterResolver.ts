import { 
  MONSTER_REGISTRY, 
  type MonsterRegistryEntry,
  type CreatureType,
  convertRegistryToCombatEnemy 
} from './monsterRegistry';
import type { BiomeType } from './mapEngine';

export interface MonsterCriteria {
  creatureTypes?: CreatureType[];
  crRange?: [number, number];
  biomes?: BiomeType[];
  excludeIds?: string[];
  includeIds?: string[];
  maxCount?: number;
}

export interface ResolvedMonsterPool {
  primary: string[];
  secondary: string[];
  all: string[];
}

const BIOME_CREATURE_PREFERENCES: Record<BiomeType, CreatureType[]> = {
  plains: ['humanoid', 'beast'],
  forest: ['beast', 'humanoid', 'fey', 'plant'],
  dense_forest: ['beast', 'monstrosity', 'fey', 'plant'],
  mountain: ['humanoid', 'giant', 'beast'],
  cave: ['beast', 'undead', 'aberration', 'monstrosity'],
  dungeon: ['undead', 'construct', 'fiend', 'aberration'],
  swamp: ['undead', 'beast', 'plant', 'aberration'],
  ruins: ['undead', 'humanoid', 'construct'],
  coast: ['humanoid', 'beast'],
  river: ['beast', 'humanoid'],
  village: ['humanoid'],
  road: ['humanoid', 'beast'],
};

const CREATURE_TYPE_BIOME_FIT: Record<CreatureType, BiomeType[]> = {
  aberration: ['cave', 'dungeon', 'swamp'],
  beast: ['forest', 'dense_forest', 'plains', 'mountain', 'swamp', 'coast', 'river'],
  celestial: ['dungeon', 'ruins'],
  construct: ['dungeon', 'ruins'],
  dragon: ['mountain', 'cave', 'dungeon'],
  elemental: ['cave', 'dungeon', 'mountain'],
  fey: ['forest', 'dense_forest', 'swamp'],
  fiend: ['dungeon', 'cave', 'ruins'],
  giant: ['mountain', 'cave', 'dungeon'],
  humanoid: ['plains', 'forest', 'mountain', 'cave', 'ruins', 'village', 'road', 'coast'],
  monstrosity: ['cave', 'dungeon', 'dense_forest', 'swamp'],
  ooze: ['cave', 'dungeon', 'swamp'],
  plant: ['forest', 'dense_forest', 'swamp'],
  undead: ['dungeon', 'cave', 'ruins', 'swamp'],
};

export function getMonstersByBiome(biome: BiomeType): string[] {
  const preferredTypes = BIOME_CREATURE_PREFERENCES[biome] || ['humanoid', 'beast'];
  const monsters: string[] = [];
  
  for (const [id, monster] of Object.entries(MONSTER_REGISTRY)) {
    if (preferredTypes.includes(monster.type)) {
      monsters.push(id);
    }
  }
  
  return monsters;
}

export function getMonstersByCR(minCR: number, maxCR: number): string[] {
  const monsters: string[] = [];
  
  for (const [id, monster] of Object.entries(MONSTER_REGISTRY)) {
    if (monster.challengeRating >= minCR && monster.challengeRating <= maxCR) {
      monsters.push(id);
    }
  }
  
  return monsters;
}

export function getMonstersByCreatureType(types: CreatureType[]): string[] {
  const monsters: string[] = [];
  
  for (const [id, monster] of Object.entries(MONSTER_REGISTRY)) {
    if (types.includes(monster.type)) {
      monsters.push(id);
    }
  }
  
  return monsters;
}

export function resolveMonsterPool(criteria: MonsterCriteria): string[] {
  let candidates = Object.keys(MONSTER_REGISTRY);
  
  if (criteria.includeIds && criteria.includeIds.length > 0) {
    const validIncludes = criteria.includeIds.filter(id => MONSTER_REGISTRY[id]);
    if (validIncludes.length > 0) {
      candidates = [...new Set([...candidates, ...validIncludes])];
    }
  }
  
  if (criteria.creatureTypes && criteria.creatureTypes.length > 0) {
    candidates = candidates.filter(id => {
      const monster = MONSTER_REGISTRY[id];
      return monster && criteria.creatureTypes!.includes(monster.type);
    });
  }
  
  if (criteria.crRange) {
    const [minCR, maxCR] = criteria.crRange;
    candidates = candidates.filter(id => {
      const monster = MONSTER_REGISTRY[id];
      return monster && monster.challengeRating >= minCR && monster.challengeRating <= maxCR;
    });
  }
  
  if (criteria.biomes && criteria.biomes.length > 0) {
    const biomeFitTypes = new Set<CreatureType>();
    for (const biome of criteria.biomes) {
      const types = BIOME_CREATURE_PREFERENCES[biome] || [];
      types.forEach(t => biomeFitTypes.add(t));
    }
    
    if (biomeFitTypes.size > 0) {
      candidates = candidates.filter(id => {
        const monster = MONSTER_REGISTRY[id];
        return monster && biomeFitTypes.has(monster.type);
      });
    }
  }
  
  if (criteria.excludeIds && criteria.excludeIds.length > 0) {
    const excludeSet = new Set(criteria.excludeIds);
    candidates = candidates.filter(id => !excludeSet.has(id));
  }
  
  if (criteria.maxCount && candidates.length > criteria.maxCount) {
    candidates = candidates.slice(0, criteria.maxCount);
  }
  
  return candidates;
}

export interface QuestMonsterRequirements {
  primaryCreatureTypes: CreatureType[];
  secondaryCreatureTypes?: CreatureType[];
  biome: BiomeType;
  zoneCRRanges: { [zoneIndex: number]: [number, number] };
  themeWeight?: number;
}

export function buildQuestMonsterPool(requirements: QuestMonsterRequirements): ResolvedMonsterPool {
  const allCRRanges = Object.values(requirements.zoneCRRanges);
  const minCR = Math.min(...allCRRanges.map(r => r[0]));
  const maxCR = Math.max(...allCRRanges.map(r => r[1]));
  
  const primary = resolveMonsterPool({
    creatureTypes: requirements.primaryCreatureTypes,
    crRange: [minCR, maxCR],
    biomes: [requirements.biome],
  });
  
  const secondaryTypes = requirements.secondaryCreatureTypes || 
    BIOME_CREATURE_PREFERENCES[requirements.biome]?.filter(
      t => !requirements.primaryCreatureTypes.includes(t)
    ) || [];
  
  const secondary = resolveMonsterPool({
    creatureTypes: secondaryTypes,
    crRange: [minCR, maxCR],
    biomes: [requirements.biome],
    excludeIds: primary,
  });
  
  return {
    primary,
    secondary,
    all: [...primary, ...secondary],
  };
}

export function getEncounterMonstersForZone(
  biome: BiomeType,
  crRange: [number, number],
  preferredTypes?: CreatureType[],
  count: number = 5
): string[] {
  const types = preferredTypes || BIOME_CREATURE_PREFERENCES[biome] || ['humanoid', 'beast'];
  
  const candidates = resolveMonsterPool({
    creatureTypes: types,
    crRange,
    biomes: [biome],
  });
  
  if (candidates.length === 0) {
    return resolveMonsterPool({
      crRange,
      maxCount: count,
    });
  }
  
  const shuffled = [...candidates].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(count, shuffled.length));
}

export function getMonsterTemplateFromRegistry(monsterId: string) {
  return convertRegistryToCombatEnemy(monsterId);
}

export function validateMonsterIds(ids: string[]): { valid: string[]; invalid: string[] } {
  const valid: string[] = [];
  const invalid: string[] = [];
  
  for (const id of ids) {
    if (MONSTER_REGISTRY[id]) {
      valid.push(id);
    } else {
      invalid.push(id);
    }
  }
  
  return { valid, invalid };
}

export function getAllRegistryMonsterIds(): string[] {
  return Object.keys(MONSTER_REGISTRY);
}

export function getMonsterInfo(id: string): MonsterRegistryEntry | undefined {
  return MONSTER_REGISTRY[id];
}
