import type { BiomeType, HexCell, MapZone } from './mapEngine';
import { BIOME_DEFINITIONS, hexKey, hexDistance, getHexNeighbors } from './mapEngine';
import { MONSTER_REGISTRY, convertRegistryToTravelMonster } from './monsterRegistry';
import { 
  selectBalancedEncounter, 
  generateRandomBalancedEncounter,
  getMaxCRForParty,
  getMinCRForParty,
  type PartyMember,
  type EncounterDifficulty 
} from './encounterBalancer';

export interface EncounterResult {
  triggered: boolean;
  encounterType: 'ambush' | 'patrol' | 'lair' | 'event' | 'none';
  enemies: SpawnedEnemy[];
  spawnPositions: { q: number; r: number }[];
  description: string;
  initiative: 'player' | 'enemy';
}

export interface SpawnedEnemy {
  id: string;
  templateId: string;
  name: string;
  position: { q: number; r: number };
  hp: number;
  maxHp: number;
  ac: number;
}

export interface TravelState {
  distanceTraveled: number;
  lastEncounterDistance: number;
  encounterAccumulator: number;
  currentBiome: BiomeType;
  isOnRoad: boolean;
  dangerLevel: number;
}

function getMonsterTemplate(id: string): { name: string; hp: number; ac: number; cr: number } {
  const template = convertRegistryToTravelMonster(id);
  if (template) return template;
  return { name: 'Unknown', hp: 10, ac: 10, cr: 0.25 };
}

const BIOME_ENCOUNTER_TABLES: Record<BiomeType, { monsters: string[]; events: string[] }> = {
  plains: {
    monsters: ['goblin', 'wolf', 'bandit', 'orc'],
    events: ['merchant_caravan', 'traveling_bard', 'abandoned_camp'],
  },
  forest: {
    monsters: ['wolf', 'spider', 'goblin', 'bugbear', 'owlbear'],
    events: ['fairy_circle', 'hidden_shrine', 'ranger_camp'],
  },
  dense_forest: {
    monsters: ['spider', 'wolf', 'goblin', 'bugbear', 'owlbear', 'dire_wolf', 'troll'],
    events: ['ancient_tree', 'druid_grove', 'dark_ritual'],
  },
  mountain: {
    monsters: ['orc', 'goblin', 'ogre', 'troll', 'dire_wolf'],
    events: ['mountain_shrine', 'collapsed_mine', 'eagle_nest'],
  },
  cave: {
    monsters: ['spider', 'skeleton', 'zombie', 'ghoul', 'wight'],
    events: ['underground_spring', 'crystal_formation', 'ancient_bones'],
  },
  dungeon: {
    monsters: ['skeleton', 'zombie', 'ghoul', 'wight', 'wraith'],
    events: ['treasure_room', 'trap_corridor', 'ancient_library'],
  },
  swamp: {
    monsters: ['zombie', 'spider', 'skeleton', 'ghoul', 'troll'],
    events: ['will_o_wisp', 'sunken_ruins', 'poison_flowers'],
  },
  ruins: {
    monsters: ['skeleton', 'zombie', 'bandit', 'wight', 'wraith'],
    events: ['ancient_inscription', 'collapsed_tower', 'hidden_vault'],
  },
  coast: {
    monsters: ['bandit', 'goblin', 'wolf'],
    events: ['shipwreck', 'pirates_cache', 'seaside_cave'],
  },
  river: {
    monsters: ['wolf', 'bandit', 'goblin'],
    events: ['fishing_spot', 'river_crossing', 'water_spirit'],
  },
  village: {
    monsters: ['bandit', 'goblin'],
    events: ['market_day', 'village_celebration', 'quest_giver'],
  },
  road: {
    monsters: ['bandit', 'bandit_captain', 'goblin', 'wolf'],
    events: ['merchant_caravan', 'broken_wagon', 'patrol'],
  },
};

export function createTravelState(biome: BiomeType): TravelState {
  const biomeDef = BIOME_DEFINITIONS[biome];
  return {
    distanceTraveled: 0,
    lastEncounterDistance: 0,
    encounterAccumulator: 0,
    currentBiome: biome,
    isOnRoad: false,
    dangerLevel: biomeDef.ambientDanger,
  };
}

export function checkForEncounter(
  travelState: TravelState,
  currentHex: HexCell,
  zone: MapZone,
  playerLevel: number,
  partySize: number = 1
): EncounterResult {
  const biomeDef = BIOME_DEFINITIONS[currentHex.biome];
  
  let encounterChance = biomeDef.encounterChanceBase;
  encounterChance += travelState.encounterAccumulator;
  
  if (currentHex.isRoad) {
    encounterChance *= 0.5;
  }
  
  const distanceSinceLastEncounter = travelState.distanceTraveled - travelState.lastEncounterDistance;
  if (distanceSinceLastEncounter < 5) {
    encounterChance *= 0.3;
  } else if (distanceSinceLastEncounter > 20) {
    encounterChance *= 1.5;
  }
  
  if (currentHex.object === 'tree_oak' || currentHex.object === 'tree_pine' || currentHex.object === 'bush') {
    encounterChance *= 1.3;
  }
  
  const roll = Math.random();
  
  if (roll >= encounterChance) {
    travelState.encounterAccumulator += biomeDef.encounterChancePerMove;
    return {
      triggered: false,
      encounterType: 'none',
      enemies: [],
      spawnPositions: [],
      description: '',
      initiative: 'player',
    };
  }
  
  travelState.lastEncounterDistance = travelState.distanceTraveled;
  travelState.encounterAccumulator = 0;
  
  const encounterTable = BIOME_ENCOUNTER_TABLES[currentHex.biome];
  const encounterTypeRoll = Math.random();
  
  if (encounterTypeRoll < 0.15) {
    const event = encounterTable.events[Math.floor(Math.random() * encounterTable.events.length)];
    return {
      triggered: true,
      encounterType: 'event',
      enemies: [],
      spawnPositions: [],
      description: generateEventDescription(event, currentHex.biome),
      initiative: 'player',
    };
  }
  
  const ambushType = encounterTypeRoll < 0.5 ? 'ambush' : encounterTypeRoll < 0.8 ? 'patrol' : 'lair';
  
  const numEnemies = calculateEnemyCount(playerLevel, partySize, biomeDef.ambientDanger);
  const spawnPositions = findSpawnPositions(currentHex, zone, numEnemies);
  
  const enemies = spawnEnemies(
    encounterTable.monsters,
    spawnPositions,
    playerLevel,
    biomeDef.ambientDanger,
    partySize
  );
  
  const surpriseRoll = Math.random();
  const playerSurprised = ambushType === 'ambush' && surpriseRoll < 0.3;
  
  return {
    triggered: true,
    encounterType: ambushType,
    enemies,
    spawnPositions,
    description: generateEncounterDescription(ambushType, enemies, currentHex.biome),
    initiative: playerSurprised ? 'enemy' : 'player',
  };
}

function calculateEnemyCount(playerLevel: number, partySize: number, dangerLevel: number): number {
  if (playerLevel <= 2) {
    return Math.max(1, Math.min(3, 1 + Math.floor(Math.random() * 2)));
  }
  
  if (playerLevel <= 4) {
    const base = Math.min(partySize, 3);
    return Math.max(1, Math.min(4, base + Math.floor(Math.random() * 2) - 1));
  }
  
  const baseCount = Math.max(1, Math.floor(partySize * 0.5));
  const levelBonus = Math.floor(playerLevel / 5);
  const dangerBonus = Math.floor(dangerLevel / 3);
  
  const total = baseCount + levelBonus + dangerBonus;
  const variance = Math.floor(Math.random() * 2);
  
  return Math.max(1, Math.min(6, total + variance));
}

function findSpawnPositions(
  playerHex: HexCell,
  zone: MapZone,
  count: number
): { q: number; r: number }[] {
  const positions: { q: number; r: number }[] = [];
  const usedPositions = new Set<string>();
  usedPositions.add(hexKey(playerHex.q, playerHex.r));
  
  const candidateHexes: HexCell[] = [];
  
  for (let radius = 2; radius <= 5; radius++) {
    for (let dq = -radius; dq <= radius; dq++) {
      const r1 = Math.max(-radius, -dq - radius);
      const r2 = Math.min(radius, -dq + radius);
      for (let dr = r1; dr <= r2; dr++) {
        const q = playerHex.q + dq;
        const r = playerHex.r + dr;
        const key = hexKey(q, r);
        
        if (usedPositions.has(key)) continue;
        
        const hex = zone.hexes.get(key);
        if (!hex || !hex.isWalkable) continue;
        
        const dist = hexDistance(playerHex.q, playerHex.r, q, r);
        if (dist < 2 || dist > 5) continue;
        
        const hasConcealment = hex.object === 'tree_oak' || 
                               hex.object === 'tree_pine' || 
                               hex.object === 'bush' ||
                               hex.object === 'rock_large' ||
                               hex.object === 'boulder' ||
                               hex.object === 'ruins_wall';
        
        if (hasConcealment || Math.random() < 0.5) {
          candidateHexes.push(hex);
        }
      }
    }
  }
  
  candidateHexes.sort(() => Math.random() - 0.5);
  
  for (const hex of candidateHexes) {
    if (positions.length >= count) break;
    
    const key = hexKey(hex.q, hex.r);
    if (!usedPositions.has(key)) {
      positions.push({ q: hex.q, r: hex.r });
      usedPositions.add(key);
    }
  }
  
  if (positions.length < count) {
    const neighbors = getHexNeighbors(playerHex.q, playerHex.r);
    for (const neighbor of neighbors) {
      if (positions.length >= count) break;
      
      const key = hexKey(neighbor.q, neighbor.r);
      if (usedPositions.has(key)) continue;
      
      const hex = zone.hexes.get(key);
      if (hex && hex.isWalkable) {
        positions.push({ q: neighbor.q, r: neighbor.r });
        usedPositions.add(key);
      }
    }
  }
  
  return positions;
}

function spawnEnemies(
  monsterPool: string[],
  positions: { q: number; r: number }[],
  playerLevel: number,
  dangerLevel: number,
  partySize: number = 1
): SpawnedEnemy[] {
  const enemies: SpawnedEnemy[] = [];
  
  const party: PartyMember[] = Array(partySize).fill({ level: playerLevel });
  const maxCR = getMaxCRForParty(party);
  const minCR = getMinCRForParty(party);
  
  const filteredPool = monsterPool.filter(id => {
    const monster = MONSTER_REGISTRY[id];
    if (!monster) return false;
    return monster.challengeRating >= minCR && monster.challengeRating <= maxCR;
  });
  
  let usePool = filteredPool.length > 0 ? filteredPool : monsterPool.filter(id => {
    const monster = MONSTER_REGISTRY[id];
    return monster && monster.challengeRating <= maxCR;
  });
  
  if (usePool.length === 0) {
    usePool = ['goblin', 'wolf', 'bandit'].filter(id => MONSTER_REGISTRY[id]);
  }
  
  const numEnemies = Math.min(positions.length, Math.max(1, Math.floor(positions.length * (0.5 + dangerLevel * 0.1))));
  
  for (let i = 0; i < numEnemies; i++) {
    const templateId = usePool[Math.floor(Math.random() * usePool.length)];
    const template = getMonsterTemplate(templateId);
    
    const hpVariance = Math.floor(template.hp * (Math.random() * 0.2 - 0.1));
    
    enemies.push({
      id: `enemy_${Date.now()}_${i}`,
      templateId,
      name: template.name,
      position: positions[i],
      hp: template.hp + hpVariance,
      maxHp: template.hp + hpVariance,
      ac: template.ac,
    });
  }
  
  return enemies;
}

function generateEncounterDescription(
  encounterType: 'ambush' | 'patrol' | 'lair',
  enemies: SpawnedEnemy[],
  biome: BiomeType
): string {
  const enemyNames = Array.from(new Set(enemies.map(e => e.name)));
  const enemyList = enemyNames.join(' and ');
  
  const biomeDescriptions: Record<BiomeType, Record<string, string>> = {
    forest: {
      ambush: `${enemyList} emerge from the treeline, weapons ready!`,
      patrol: `You spot ${enemyList} moving through the forest ahead.`,
      lair: `You've stumbled upon a ${enemyList} den among the trees.`,
    },
    dense_forest: {
      ambush: `From the dark shadows between ancient trees, ${enemyList} spring their trap!`,
      patrol: `${enemyList} prowl through the underbrush nearby.`,
      lair: `Deep in the forest, you've found where ${enemyList} make their home.`,
    },
    cave: {
      ambush: `${enemyList} drop from the cave ceiling above!`,
      patrol: `The sound of ${enemyList} echoes through the tunnels.`,
      lair: `This chamber is home to ${enemyList}.`,
    },
    dungeon: {
      ambush: `${enemyList} burst through a hidden door!`,
      patrol: `${enemyList} patrol the dungeon corridors ahead.`,
      lair: `You've entered the domain of ${enemyList}.`,
    },
    mountain: {
      ambush: `${enemyList} descend from the rocks above!`,
      patrol: `${enemyList} traverse the mountain path.`,
      lair: `A cave here shelters ${enemyList}.`,
    },
    swamp: {
      ambush: `${enemyList} rise from the murky water!`,
      patrol: `${enemyList} wade through the swamp nearby.`,
      lair: `This fetid pool is home to ${enemyList}.`,
    },
    ruins: {
      ambush: `${enemyList} emerge from behind crumbling walls!`,
      patrol: `${enemyList} wander among the ancient stones.`,
      lair: `These ruins are infested with ${enemyList}.`,
    },
    plains: {
      ambush: `${enemyList} spring from behind tall grass!`,
      patrol: `${enemyList} approach across the open field.`,
      lair: `You've found a camp of ${enemyList}.`,
    },
    coast: {
      ambush: `${enemyList} emerge from behind the rocks!`,
      patrol: `${enemyList} patrol along the shore.`,
      lair: `A cave along the coast shelters ${enemyList}.`,
    },
    river: {
      ambush: `${enemyList} leap from the riverbank!`,
      patrol: `${enemyList} follow the river's edge.`,
      lair: `${enemyList} have made camp by the water.`,
    },
    village: {
      ambush: `${enemyList} attack from the shadows!`,
      patrol: `${enemyList} approach the village.`,
      lair: `${enemyList} have taken over this building.`,
    },
    road: {
      ambush: `${enemyList} block the road ahead!`,
      patrol: `${enemyList} patrol the trade road.`,
      lair: `${enemyList} have set up a roadside camp.`,
    },
  };
  
  const descriptions = biomeDescriptions[biome] || biomeDescriptions.plains;
  return descriptions[encounterType] || `${enemyList} appear!`;
}

function generateEventDescription(event: string, biome: BiomeType): string {
  const eventDescriptions: Record<string, string> = {
    merchant_caravan: 'A merchant caravan passes by. The traders offer their wares.',
    traveling_bard: 'A traveling bard offers a song and news from distant lands.',
    abandoned_camp: 'You discover an abandoned campsite with supplies left behind.',
    fairy_circle: 'A mysterious ring of mushrooms pulses with faint magical energy.',
    hidden_shrine: 'A hidden shrine to an old god offers a moment of peace.',
    ranger_camp: 'A ranger camp provides temporary shelter and information.',
    ancient_tree: 'An ancient tree radiates primordial magic.',
    druid_grove: 'You\'ve stumbled upon a druid\'s sacred grove.',
    dark_ritual: 'Signs of a dark ritual disturb this clearing.',
    mountain_shrine: 'A shrine to the mountain gods offers blessings.',
    collapsed_mine: 'A collapsed mine entrance hints at treasure within.',
    eagle_nest: 'A giant eagle\'s nest crowns the peak above.',
    underground_spring: 'A spring of pure water offers refreshment.',
    crystal_formation: 'Glowing crystals illuminate this cavern.',
    ancient_bones: 'Ancient bones suggest this cave\'s dark history.',
    treasure_room: 'You\'ve discovered a treasure vault!',
    trap_corridor: 'This corridor is riddled with ancient traps.',
    ancient_library: 'Dusty tomes fill the shelves of this forgotten library.',
    will_o_wisp: 'Strange lights dance over the murky water.',
    sunken_ruins: 'Ruins beneath the water suggest a flooded city.',
    poison_flowers: 'Beautiful but deadly flowers grow here.',
    ancient_inscription: 'Ancient writing covers these stones.',
    collapsed_tower: 'A collapsed tower still holds secrets.',
    hidden_vault: 'A hidden vault door awaits discovery.',
    shipwreck: 'A shipwreck lies half-buried in the sand.',
    pirates_cache: 'Signs suggest pirates once hid treasure here.',
    seaside_cave: 'A cave in the cliffs beckons exploration.',
    fishing_spot: 'The river teems with fish here.',
    river_crossing: 'A shallow crossing allows safe passage.',
    water_spirit: 'A water spirit watches from beneath the surface.',
    market_day: 'The village market offers various goods.',
    village_celebration: 'The village celebrates a local festival.',
    quest_giver: 'A villager approaches with a request for help.',
    broken_wagon: 'A broken wagon blocks part of the road.',
    patrol: 'A patrol of guards passes by.',
  };
  
  return eventDescriptions[event] || 'You encounter something unusual.';
}

export function updateTravelState(
  travelState: TravelState,
  newHex: HexCell
): TravelState {
  return {
    ...travelState,
    distanceTraveled: travelState.distanceTraveled + 1,
    currentBiome: newHex.biome,
    isOnRoad: newHex.isRoad,
    dangerLevel: BIOME_DEFINITIONS[newHex.biome].ambientDanger,
  };
}

export function canMove(
  fromHex: HexCell,
  toHex: HexCell,
  zone: MapZone,
  movementPoints: number
): { canMove: boolean; cost: number; reason?: string } {
  if (!toHex.isWalkable) {
    return { canMove: false, cost: 0, reason: 'Hex is not walkable' };
  }
  
  const distance = hexDistance(fromHex.q, fromHex.r, toHex.q, toHex.r);
  if (distance > 1) {
    return { canMove: false, cost: 0, reason: 'Hex is not adjacent' };
  }
  
  const cost = toHex.movementCost;
  if (cost > movementPoints) {
    return { canMove: false, cost, reason: 'Not enough movement points' };
  }
  
  return { canMove: true, cost };
}

export interface ReachableHex {
  q: number;
  r: number;
  cost: number;
  steps: number;
  path: { q: number; r: number }[];
}

export function getMovableHexes(
  fromHex: HexCell,
  zone: MapZone,
  movementPoints: number
): ReachableHex[] {
  const visited = new Map<string, { cost: number; steps: number; predecessor: string | null }>();
  const frontier: { q: number; r: number; cost: number; steps: number }[] = [
    { q: fromHex.q, r: fromHex.r, cost: 0, steps: 0 }
  ];
  const startKey = hexKey(fromHex.q, fromHex.r);
  visited.set(startKey, { cost: 0, steps: 0, predecessor: null });
  
  while (frontier.length > 0) {
    frontier.sort((a, b) => a.cost - b.cost);
    const current = frontier.shift()!;
    const currentKey = hexKey(current.q, current.r);
    
    const currentData = visited.get(currentKey);
    if (currentData && currentData.cost < current.cost) continue;
    
    const neighbors = getHexNeighbors(current.q, current.r);
    
    for (const neighbor of neighbors) {
      const key = hexKey(neighbor.q, neighbor.r);
      const hex = zone.hexes.get(key);
      if (!hex || !hex.isWalkable) continue;
      
      const totalCost = current.cost + hex.movementCost;
      const totalSteps = current.steps + 1;
      
      if (totalCost <= movementPoints) {
        const existing = visited.get(key);
        if (!existing || totalCost < existing.cost) {
          visited.set(key, { cost: totalCost, steps: totalSteps, predecessor: currentKey });
          frontier.push({ q: neighbor.q, r: neighbor.r, cost: totalCost, steps: totalSteps });
        }
      }
    }
  }
  
  visited.delete(startKey);
  
  const movable: ReachableHex[] = [];
  for (const [key, data] of visited.entries()) {
    const [q, r] = key.split(',').map(Number);
    
    const path: { q: number; r: number }[] = [];
    let current: string | null = key;
    while (current && current !== startKey) {
      const [cq, cr] = current.split(',').map(Number);
      path.unshift({ q: cq, r: cr });
      const currentData = visited.get(current);
      current = currentData?.predecessor ?? null;
    }
    
    movable.push({ q, r, cost: data.cost, steps: data.steps, path });
  }
  
  return movable;
}
