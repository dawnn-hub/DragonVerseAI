export interface MaterialNode {
  id: string;
  hexQ: number;
  hexR: number;
  regionSlug: string;
  materialSlug: string;
  materialName: string;
  rarity: 'common' | 'uncommon' | 'rare' | 'epic';
  depleted: boolean;
  depletedAt?: number;
  respawnDay?: number;
  guardedBy?: string;
  isDiscovered: boolean;
  discoveredBy?: string;
}

export interface NodeSpawnResult {
  spawned: boolean;
  nodeCount: number;
  nodes: MaterialNode[];
}

export interface HarvestResult {
  success: boolean;
  roll: number;
  total: number;
  dc: number;
  yield: number;
  materialName: string;
  isCritical: boolean;
  nodeDestroyed: boolean;
  bonusYield: number;
  encounter?: string;
}

export const RARITY_CHANCES = {
  common: { min: 1, max: 60, dc: 10, spawnWeight: 60 },
  uncommon: { min: 61, max: 85, dc: 13, spawnWeight: 25 },
  rare: { min: 86, max: 95, dc: 16, spawnWeight: 10 },
  epic: { min: 96, max: 100, dc: 20, spawnWeight: 5 },
};

export const REGION_NODE_TABLES: Record<string, Array<{ roll: [number, number]; material: string; name: string; rarity: 'common' | 'uncommon' | 'rare' | 'epic'; category: 'plant' | 'animal' | 'mineral' }>> = {
  'berry-meadows': [
    { roll: [1, 3], material: 'berries', name: 'Berry Bushes', rarity: 'common', category: 'plant' },
    { roll: [4, 5], material: 'wildflowers', name: 'Wildflowers', rarity: 'common', category: 'plant' },
    { roll: [6, 6], material: 'honey', name: 'Honeycombs', rarity: 'uncommon', category: 'animal' },
    { roll: [7, 7], material: 'herbs', name: 'Healing Herbs', rarity: 'common', category: 'plant' },
    { roll: [8, 8], material: 'fey-berries', name: 'Fey Berries', rarity: 'rare', category: 'plant' },
  ],
  'bunny-warrens': [
    { roll: [1, 3], material: 'pelts', name: 'Bunny Pelts', rarity: 'common', category: 'animal' },
    { roll: [4, 5], material: 'mushrooms', name: 'Cave Mushrooms', rarity: 'common', category: 'plant' },
    { roll: [6, 6], material: 'bones', name: 'Bone Fragments', rarity: 'common', category: 'animal' },
    { roll: [7, 7], material: 'bunny-eggs', name: 'Bunny Eggs', rarity: 'uncommon', category: 'animal' },
    { roll: [8, 8], material: 'mutant-horns', name: 'Mutated Bunny Horns', rarity: 'rare', category: 'animal' },
  ],
  'timber-thickets': [
    { roll: [1, 3], material: 'logs', name: 'Wood Logs', rarity: 'common', category: 'plant' },
    { roll: [4, 5], material: 'resin', name: 'Tree Resin', rarity: 'uncommon', category: 'plant' },
    { roll: [6, 6], material: 'vines', name: 'Climbing Vines', rarity: 'common', category: 'plant' },
    { roll: [7, 7], material: 'nuts', name: 'Forest Nuts', rarity: 'common', category: 'plant' },
    { roll: [8, 8], material: 'heartwood', name: 'Ancient Heartwood', rarity: 'rare', category: 'plant' },
  ],
  'crystal-caves': [
    { roll: [1, 3], material: 'ore', name: 'Iron Ore Vein', rarity: 'common', category: 'mineral' },
    { roll: [4, 5], material: 'gems', name: 'Gem Cluster', rarity: 'uncommon', category: 'mineral' },
    { roll: [6, 6], material: 'crystals', name: 'Crystal Formation', rarity: 'uncommon', category: 'mineral' },
    { roll: [7, 7], material: 'stone', name: 'Stone Slabs', rarity: 'common', category: 'mineral' },
    { roll: [8, 8], material: 'prismatic-shards', name: 'Prismatic Shards', rarity: 'epic', category: 'mineral' },
  ],
  'pottery-pits': [
    { roll: [1, 3], material: 'clay', name: 'Clay Deposits', rarity: 'common', category: 'mineral' },
    { roll: [4, 5], material: 'pigments', name: 'Mineral Pigments', rarity: 'common', category: 'mineral' },
    { roll: [6, 6], material: 'reeds', name: 'River Reeds', rarity: 'common', category: 'plant' },
    { roll: [7, 7], material: 'fossils', name: 'Ancient Fossils', rarity: 'rare', category: 'mineral' },
    { roll: [8, 8], material: 'volcanic-ash', name: 'Volcanic Ash', rarity: 'rare', category: 'mineral' },
  ],
  'forge-foothills': [
    { roll: [1, 3], material: 'metal-ore', name: 'Metal Ore Vein', rarity: 'uncommon', category: 'mineral' },
    { roll: [4, 5], material: 'coal', name: 'Coal Deposit', rarity: 'common', category: 'mineral' },
    { roll: [6, 6], material: 'sulfur', name: 'Sulfur Vent', rarity: 'uncommon', category: 'mineral' },
    { roll: [7, 7], material: 'lava-rocks', name: 'Cooled Lava', rarity: 'common', category: 'mineral' },
    { roll: [8, 8], material: 'dragonfire-ore', name: 'Dragonfire Ore', rarity: 'epic', category: 'mineral' },
  ],
  'weavers-weald': [
    { roll: [1, 3], material: 'fiber', name: 'Plant Fibers', rarity: 'common', category: 'plant' },
    { roll: [4, 5], material: 'dyes', name: 'Natural Dyes', rarity: 'common', category: 'plant' },
    { roll: [6, 6], material: 'spider-silk', name: 'Spider Silk', rarity: 'uncommon', category: 'animal' },
    { roll: [7, 7], material: 'berries', name: 'Weald Berries', rarity: 'common', category: 'plant' },
    { roll: [8, 8], material: 'enchanted-vines', name: 'Enchanted Vines', rarity: 'rare', category: 'plant' },
  ],
  'tinkers-tarns': [
    { roll: [1, 3], material: 'scraps', name: 'Mechanical Scraps', rarity: 'common', category: 'mineral' },
    { roll: [4, 5], material: 'sand', name: 'Glass Sand', rarity: 'common', category: 'mineral' },
    { roll: [6, 6], material: 'fish-scales', name: 'Fish Scales', rarity: 'common', category: 'animal' },
    { roll: [7, 7], material: 'aquatic-herbs', name: 'Aquatic Herbs', rarity: 'uncommon', category: 'plant' },
    { roll: [8, 8], material: 'sunken-relics', name: 'Sunken Relics', rarity: 'epic', category: 'mineral' },
  ],
};

export const REGION_SPECIAL_EFFECTS: Record<string, { check: string; dc: number; effect: string }> = {
  'berry-meadows': { check: 'nature', dc: 12, effect: 'Bunny burrows reveal hidden nodes' },
  'bunny-warrens': { check: 'perception', dc: 14, effect: 'Tunnel collapse exposes new nodes (1d20: 1-5)' },
  'timber-thickets': { check: 'persuasion', dc: 15, effect: 'Dryads guard rare nodes' },
  'crystal-caves': { check: 'investigation', dc: 14, effect: 'Echoes reveal hidden veins' },
  'pottery-pits': { check: 'acrobatics', dc: 12, effect: 'Floods make harvesting slippery' },
  'forge-foothills': { check: 'dexterity', dc: 13, effect: 'Vents erupt (1d20: 11+ = 1d6 fire damage)' },
  'weavers-weald': { check: 'stealth', dc: 15, effect: 'Spider traps guard nodes' },
  'tinkers-tarns': { check: 'survival', dc: 13, effect: 'Water levels fluctuate - dive for nodes' },
};

export function rollNodeSpawn(hexQ: number, hexR: number): boolean {
  const roll = Math.floor(Math.random() * 6) + 1;
  return roll >= 4;
}

export function rollNodeCount(): number {
  return Math.floor(Math.random() * 4) + 1;
}

export function rollNodeRarity(regionSlug: string): 'common' | 'uncommon' | 'rare' | 'epic' {
  const roll = Math.floor(Math.random() * 100) + 1;
  
  let rarityBoost = 0;
  if (regionSlug === 'crystal-caves' || regionSlug === 'forge-foothills') {
    rarityBoost = 10;
  }
  
  const adjustedRoll = Math.min(100, roll + rarityBoost);
  
  if (adjustedRoll <= RARITY_CHANCES.common.max) return 'common';
  if (adjustedRoll <= RARITY_CHANCES.uncommon.max) return 'uncommon';
  if (adjustedRoll <= RARITY_CHANCES.rare.max) return 'rare';
  return 'epic';
}

export function rollNodeMaterial(regionSlug: string): { material: string; name: string; rarity: 'common' | 'uncommon' | 'rare' | 'epic'; category: 'plant' | 'animal' | 'mineral' } | null {
  const table = REGION_NODE_TABLES[regionSlug];
  if (!table) return null;
  
  const roll = Math.floor(Math.random() * 8) + 1;
  
  for (const entry of table) {
    if (roll >= entry.roll[0] && roll <= entry.roll[1]) {
      return entry;
    }
  }
  
  return table[0];
}

export function rollRespawnDays(): number {
  return Math.floor(Math.random() * 4) + 1;
}

export function calculateHarvestYield(proficiencyBonus: number, hasToolProficiency: boolean, isCritical: boolean): number {
  const baseYield = Math.floor(Math.random() * 6) + 1 + proficiencyBonus;
  const toolBonus = hasToolProficiency ? 2 : 0;
  const critMultiplier = isCritical ? 2 : 1;
  
  return (baseYield + toolBonus) * critMultiplier;
}

export function rollHarvest(
  characterModifier: number,
  proficiencyBonus: number,
  dc: number,
  hasToolProficiency: boolean
): HarvestResult {
  const roll = Math.floor(Math.random() * 20) + 1;
  const toolBonus = hasToolProficiency ? 2 : 0;
  const total = roll + characterModifier + proficiencyBonus + toolBonus;
  
  const isCritSuccess = roll === 20;
  const isCritFail = roll === 1;
  const success = isCritSuccess || (!isCritFail && total >= dc);
  
  let yield_ = 0;
  let bonusYield = 0;
  let nodeDestroyed = false;
  let encounter: string | undefined;
  
  if (success) {
    yield_ = calculateHarvestYield(proficiencyBonus, hasToolProficiency, isCritSuccess);
    if (isCritSuccess) {
      bonusYield = yield_;
    }
  } else if (isCritFail) {
    nodeDestroyed = true;
    if (Math.random() < 0.3) {
      encounter = 'angry_bunny_swarm';
    }
  }
  
  return {
    success,
    roll,
    total,
    dc,
    yield: yield_,
    materialName: '',
    isCritical: isCritSuccess || isCritFail,
    nodeDestroyed,
    bonusYield,
    encounter,
  };
}

export interface BlightState {
  hexQ: number;
  hexR: number;
  startDay: number;
  endDay: number;
  reason: 'overharvesting' | 'event' | 'curse';
}

export function checkOverharvesting(nodesCleared: number, totalNodes: number): boolean {
  return nodesCleared >= totalNodes && totalNodes > 0;
}

export function createBlight(hexQ: number, hexR: number, currentDay: number, reason: BlightState['reason']): BlightState {
  const duration = Math.floor(Math.random() * 4) + 1;
  return {
    hexQ,
    hexR,
    startDay: currentDay,
    endDay: currentDay + duration,
    reason,
  };
}
