/**
 * Biome Classification System for D&D Terrain Generation
 * 
 * Maps noise values (elevation, moisture, temperature) to D&D terrain types
 * using a Whittaker diagram-inspired approach for natural-looking biome distribution.
 */

import { BiomeType, TerrainType, ObjectType } from '../mapEngine';

/**
 * Extended biome types for classification that includes additional terrain types
 * not in the base mapEngine (tundra, desert) - these map to existing biome behaviors
 */
export type ExtendedBiomeType = BiomeType | 'tundra' | 'desert';

/**
 * Full terrain classification result including biome, terrain, objects,
 * and movement properties for a single hex cell.
 */
export interface TerrainClassification {
  biome: BiomeType;
  terrain: TerrainType;
  object: ObjectType;
  isWalkable: boolean;
  movementCost: number;
  elevation: number;
  moisture: number;
  temperature: number;
}

/**
 * Object placement probability configuration
 */
interface ObjectPlacementRule {
  object: ObjectType;
  probability: number;
  walkable: boolean;
  movementCostModifier: number;
}

/**
 * Biome-specific object placement rules
 * Defines what objects appear in each biome and their probabilities
 */
const BIOME_OBJECT_RULES: Record<BiomeType, ObjectPlacementRule[]> = {
  forest: [
    { object: 'tree_oak', probability: 0.35, walkable: false, movementCostModifier: 0 },
    { object: 'tree_pine', probability: 0.15, walkable: false, movementCostModifier: 0 },
    { object: 'bush', probability: 0.15, walkable: true, movementCostModifier: 0.2 },
    { object: 'rock_small', probability: 0.05, walkable: true, movementCostModifier: 0.1 },
  ],
  dense_forest: [
    { object: 'tree_oak', probability: 0.4, walkable: false, movementCostModifier: 0 },
    { object: 'tree_pine', probability: 0.25, walkable: false, movementCostModifier: 0 },
    { object: 'tree_dead', probability: 0.05, walkable: false, movementCostModifier: 0 },
    { object: 'bush', probability: 0.1, walkable: true, movementCostModifier: 0.3 },
  ],
  plains: [
    { object: 'bush', probability: 0.1, walkable: true, movementCostModifier: 0.1 },
    { object: 'rock_small', probability: 0.05, walkable: true, movementCostModifier: 0.1 },
    { object: 'tree_oak', probability: 0.02, walkable: false, movementCostModifier: 0 },
  ],
  mountain: [
    { object: 'boulder', probability: 0.25, walkable: false, movementCostModifier: 0 },
    { object: 'rock_large', probability: 0.2, walkable: false, movementCostModifier: 0 },
    { object: 'rock_small', probability: 0.15, walkable: true, movementCostModifier: 0.3 },
  ],
  swamp: [
    { object: 'tree_dead', probability: 0.2, walkable: false, movementCostModifier: 0 },
    { object: 'bush', probability: 0.1, walkable: true, movementCostModifier: 0.2 },
    { object: 'rock_small', probability: 0.05, walkable: true, movementCostModifier: 0.1 },
  ],
  cave: [
    { object: 'cave_stalagmite', probability: 0.2, walkable: false, movementCostModifier: 0 },
    { object: 'rock_large', probability: 0.15, walkable: false, movementCostModifier: 0 },
    { object: 'rock_small', probability: 0.1, walkable: true, movementCostModifier: 0.2 },
    { object: 'cave_crystal', probability: 0.05, walkable: true, movementCostModifier: 0.1 },
  ],
  dungeon: [
    { object: 'barrel', probability: 0.1, walkable: false, movementCostModifier: 0 },
    { object: 'crate', probability: 0.1, walkable: false, movementCostModifier: 0 },
    { object: 'torch', probability: 0.08, walkable: true, movementCostModifier: 0 },
    { object: 'rock_small', probability: 0.05, walkable: true, movementCostModifier: 0.1 },
  ],
  coast: [
    { object: 'rock_small', probability: 0.1, walkable: true, movementCostModifier: 0.1 },
    { object: 'rock_large', probability: 0.05, walkable: false, movementCostModifier: 0 },
  ],
  river: [
    { object: 'rock_small', probability: 0.08, walkable: true, movementCostModifier: 0.1 },
    { object: 'bush', probability: 0.05, walkable: true, movementCostModifier: 0.1 },
  ],
  ruins: [
    { object: 'ruins_pillar', probability: 0.2, walkable: false, movementCostModifier: 0 },
    { object: 'ruins_wall', probability: 0.15, walkable: false, movementCostModifier: 0 },
    { object: 'rock_large', probability: 0.1, walkable: false, movementCostModifier: 0 },
    { object: 'rock_small', probability: 0.1, walkable: true, movementCostModifier: 0.2 },
  ],
  village: [
    { object: 'barrel', probability: 0.08, walkable: false, movementCostModifier: 0 },
    { object: 'crate', probability: 0.08, walkable: false, movementCostModifier: 0 },
    { object: 'well', probability: 0.02, walkable: false, movementCostModifier: 0 },
  ],
  road: [
    { object: 'signpost', probability: 0.02, walkable: true, movementCostModifier: 0 },
    { object: 'rock_small', probability: 0.02, walkable: true, movementCostModifier: 0.1 },
  ],
};

/**
 * Base terrain types for each biome
 */
const BIOME_TERRAIN_MAP: Record<BiomeType, TerrainType[]> = {
  forest: ['grass', 'dirt'],
  dense_forest: ['grass', 'dirt', 'mud'],
  plains: ['grass', 'dirt'],
  mountain: ['stone', 'dirt', 'snow'],
  swamp: ['mud', 'water', 'grass'],
  cave: ['cave_floor', 'stone'],
  dungeon: ['dungeon_floor', 'stone'],
  coast: ['sand', 'water', 'grass'],
  river: ['water', 'grass', 'dirt', 'sand'],
  ruins: ['stone', 'dirt', 'grass'],
  village: ['dirt', 'grass', 'stone'],
  road: ['dirt', 'stone'],
};

/**
 * Base movement costs for each biome
 */
const BIOME_MOVEMENT_COSTS: Record<BiomeType, number> = {
  forest: 1.2,
  dense_forest: 1.5,
  plains: 1.0,
  mountain: 1.8,
  swamp: 2.0,
  cave: 1.3,
  dungeon: 1.0,
  coast: 1.3,
  river: 1.1,
  ruins: 1.2,
  village: 0.8,
  road: 0.7,
};

/**
 * Seeded random number generator for deterministic object placement
 */
class SeededRNG {
  private seed: number;

  constructor(seed: number) {
    this.seed = seed;
  }

  next(): number {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return this.seed / 0x7fffffff;
  }
}

/**
 * Classifies terrain based on noise values using Whittaker diagram-inspired logic.
 * 
 * The classification follows these rules:
 * - High elevation (>0.8) + low temp → mountain/snow
 * - High moisture (>0.7) + low elevation → swamp/water
 * - High moisture + mid elevation → forest/dense_forest
 * - Low moisture + high temp → desert/sand (mapped to coast biome)
 * - Mid values → plains/grass
 * - Very low elevation (<0.2) → water
 * 
 * @param elevation - Elevation value (0-1), higher = mountains
 * @param moisture - Moisture value (0-1), higher = wetter
 * @param temperature - Temperature value (0-1), higher = hotter
 * @param primaryBiome - Quest-specified target biome to bias toward
 * @param seed - Optional seed for deterministic object placement
 * @returns Complete terrain classification for a hex cell
 */
export function classifyTerrain(
  elevation: number,
  moisture: number,
  temperature: number,
  primaryBiome: BiomeType,
  seed?: number
): TerrainClassification {
  // Determine base biome from noise values
  let biome = classifyBiomeFromNoise(elevation, moisture, temperature);
  
  // Apply bias toward the primary biome
  biome = biasTowardPrimaryBiome(biome, primaryBiome, elevation, moisture, temperature);
  
  // Determine terrain type based on biome and conditions
  const terrain = selectTerrain(biome, elevation, moisture, temperature);
  
  // Determine object placement
  const rng = new SeededRNG(seed ?? Math.floor(elevation * 10000 + moisture * 1000 + temperature * 100));
  const { object, walkable, movementCostMod } = selectObject(biome, rng);
  
  // Calculate final walkability (water and certain terrains override object walkability)
  const isWalkable = calculateWalkability(terrain, object, walkable);
  
  // Calculate movement cost
  const movementCost = calculateMovementCost(biome, terrain, movementCostMod);

  return {
    biome,
    terrain,
    object,
    isWalkable,
    movementCost,
    elevation,
    moisture,
    temperature,
  };
}

/**
 * Classifies biome purely from noise values using Whittaker diagram logic.
 * This is the "natural" classification before any quest biome bias is applied.
 */
function classifyBiomeFromNoise(
  elevation: number,
  moisture: number,
  temperature: number
): BiomeType {
  // Very low elevation is water (coast/river)
  if (elevation < 0.2) {
    return moisture > 0.5 ? 'river' : 'coast';
  }
  
  // High elevation + low temperature = mountain
  if (elevation > 0.8 && temperature < 0.4) {
    return 'mountain';
  }
  
  // High elevation even with moderate temp = mountain
  if (elevation > 0.85) {
    return 'mountain';
  }
  
  // High moisture + low elevation = swamp
  if (moisture > 0.7 && elevation < 0.4) {
    return 'swamp';
  }
  
  // High moisture + mid elevation = forest
  if (moisture > 0.6 && elevation >= 0.3 && elevation <= 0.7) {
    if (moisture > 0.75 || temperature < 0.3) {
      return 'dense_forest';
    }
    return 'forest';
  }
  
  // Mid-high moisture = forest
  if (moisture > 0.45 && elevation >= 0.25 && elevation <= 0.75) {
    return 'forest';
  }
  
  // Low moisture + high temp = desert-like (use coast with sand terrain)
  if (moisture < 0.25 && temperature > 0.7) {
    return 'coast'; // Will be mapped to sand terrain
  }
  
  // Low moisture + low temp = tundra-like (use mountain with snow)
  if (moisture < 0.3 && temperature < 0.3 && elevation > 0.4) {
    return 'mountain';
  }
  
  // Default to plains for mid-range values
  return 'plains';
}

/**
 * Biases the classified biome toward the quest's primary biome.
 * Creates natural-looking transitions while favoring the target biome.
 * 
 * @param naturalBiome - The biome classified purely from noise
 * @param primaryBiome - The quest-specified target biome
 * @param elevation - Current elevation value
 * @param moisture - Current moisture value
 * @param temperature - Current temperature value
 * @returns Biome after applying primary biome bias
 */
export function biasTowardPrimaryBiome(
  naturalBiome: BiomeType,
  primaryBiome: BiomeType,
  elevation: number,
  moisture: number,
  temperature: number
): BiomeType {
  // If natural biome matches primary, keep it
  if (naturalBiome === primaryBiome) {
    return naturalBiome;
  }
  
  // Calculate compatibility score between natural and primary biomes
  const compatibility = getBiomeCompatibility(naturalBiome, primaryBiome);
  
  // Strong bias: 70% chance to switch to primary if compatible
  // Weaker bias for incompatible combinations to maintain natural feel
  const biasStrength = compatibility > 0.5 ? 0.7 : 0.3;
  
  // Use noise values to create pseudo-random but deterministic decision
  const decisionValue = (elevation * 17 + moisture * 31 + temperature * 47) % 1;
  
  if (decisionValue < biasStrength) {
    // Check if the primary biome is valid for current conditions
    if (isPrimaryBiomeValidForConditions(primaryBiome, elevation, moisture, temperature)) {
      return primaryBiome;
    }
  }
  
  // Find a transitional biome if direct primary isn't suitable
  return findTransitionalBiome(naturalBiome, primaryBiome, elevation, moisture, temperature);
}

/**
 * Calculates compatibility between two biomes (0-1).
 * Higher values mean biomes can transition naturally.
 */
function getBiomeCompatibility(biome1: BiomeType, biome2: BiomeType): number {
  const compatibilityMatrix: Record<BiomeType, BiomeType[]> = {
    forest: ['dense_forest', 'plains', 'swamp', 'river', 'ruins'],
    dense_forest: ['forest', 'swamp', 'mountain'],
    plains: ['forest', 'road', 'village', 'river', 'coast', 'ruins'],
    mountain: ['dense_forest', 'cave', 'ruins'],
    swamp: ['forest', 'dense_forest', 'river', 'coast'],
    cave: ['mountain', 'dungeon'],
    dungeon: ['cave', 'ruins'],
    coast: ['plains', 'river', 'swamp'],
    river: ['forest', 'plains', 'swamp', 'coast'],
    ruins: ['plains', 'forest', 'mountain', 'dungeon'],
    village: ['plains', 'road', 'forest'],
    road: ['plains', 'village', 'forest'],
  };
  
  const compatible = compatibilityMatrix[biome1] ?? [];
  return compatible.includes(biome2) ? 0.8 : 0.2;
}

/**
 * Checks if the primary biome is valid given current noise conditions.
 */
function isPrimaryBiomeValidForConditions(
  biome: BiomeType,
  elevation: number,
  moisture: number,
  temperature: number
): boolean {
  switch (biome) {
    case 'mountain':
      return elevation > 0.5; // Mountains need higher elevation
    case 'swamp':
      return elevation < 0.5 && moisture > 0.4; // Swamps need lower elevation and moisture
    case 'coast':
    case 'river':
      return elevation < 0.5; // Water biomes need lower elevation
    case 'cave':
    case 'dungeon':
      return true; // Underground biomes can exist anywhere
    case 'forest':
    case 'dense_forest':
      return moisture > 0.3; // Forests need some moisture
    case 'plains':
      return elevation < 0.8; // Plains not on mountain peaks
    default:
      return true;
  }
}

/**
 * Finds a transitional biome between natural and primary biomes.
 */
function findTransitionalBiome(
  naturalBiome: BiomeType,
  primaryBiome: BiomeType,
  elevation: number,
  moisture: number,
  _temperature: number
): BiomeType {
  // Define transition paths between biomes
  const transitions: Record<string, BiomeType> = {
    'plains->forest': 'forest',
    'plains->dense_forest': 'forest',
    'plains->mountain': elevation > 0.6 ? 'mountain' : 'plains',
    'plains->swamp': moisture > 0.5 ? 'swamp' : 'plains',
    'forest->mountain': elevation > 0.6 ? 'mountain' : 'forest',
    'forest->swamp': moisture > 0.6 ? 'swamp' : 'forest',
    'forest->plains': 'plains',
    'mountain->cave': 'cave',
    'mountain->dungeon': 'cave',
    'swamp->forest': 'forest',
    'swamp->coast': 'coast',
    'coast->river': 'river',
    'coast->plains': 'plains',
  };
  
  const key = `${naturalBiome}->${primaryBiome}`;
  return transitions[key] ?? naturalBiome;
}

/**
 * Selects appropriate terrain type for the biome based on conditions.
 */
function selectTerrain(
  biome: BiomeType,
  elevation: number,
  moisture: number,
  temperature: number
): TerrainType {
  const terrains = BIOME_TERRAIN_MAP[biome] ?? ['grass'];
  
  // Special cases based on conditions
  if (elevation < 0.15) {
    return moisture > 0.6 ? 'deep_water' : 'water';
  }
  
  if (biome === 'mountain' && temperature < 0.3) {
    return 'snow';
  }
  
  if (biome === 'coast' && moisture < 0.3 && temperature > 0.6) {
    return 'sand'; // Desert-like conditions
  }
  
  if (biome === 'swamp') {
    return moisture > 0.8 ? 'water' : 'mud';
  }
  
  // Use moisture/elevation to weight terrain selection
  if (terrains.length > 1) {
    const index = Math.floor((elevation * 0.5 + moisture * 0.5) * terrains.length) % terrains.length;
    return terrains[index];
  }
  
  return terrains[0];
}

/**
 * Selects an object to place based on biome rules.
 */
function selectObject(
  biome: BiomeType,
  rng: SeededRNG
): { object: ObjectType; walkable: boolean; movementCostMod: number } {
  const rules = BIOME_OBJECT_RULES[biome] ?? [];
  
  const roll = rng.next();
  let cumulative = 0;
  
  for (const rule of rules) {
    cumulative += rule.probability;
    if (roll < cumulative) {
      return {
        object: rule.object,
        walkable: rule.walkable,
        movementCostMod: rule.movementCostModifier,
      };
    }
  }
  
  return { object: 'none', walkable: true, movementCostMod: 0 };
}

/**
 * Calculates final walkability based on terrain and object.
 */
function calculateWalkability(
  terrain: TerrainType,
  object: ObjectType,
  objectWalkable: boolean
): boolean {
  // Water terrain is not walkable
  if (terrain === 'water' || terrain === 'deep_water') {
    return false;
  }
  
  // Large blocking objects
  if (object === 'boulder' || object === 'ruins_wall' || object === 'tree_oak' || 
      object === 'tree_pine' || object === 'tree_dead' || object === 'rock_large') {
    return false;
  }
  
  return objectWalkable;
}

/**
 * Calculates movement cost based on biome, terrain, and objects.
 */
function calculateMovementCost(
  biome: BiomeType,
  terrain: TerrainType,
  objectMovementMod: number
): number {
  let cost = BIOME_MOVEMENT_COSTS[biome] ?? 1.0;
  
  // Terrain modifiers
  switch (terrain) {
    case 'mud':
      cost += 0.5;
      break;
    case 'snow':
      cost += 0.3;
      break;
    case 'sand':
      cost += 0.2;
      break;
    case 'water':
      cost += 1.0;
      break;
    case 'stone':
      cost += 0.1;
      break;
  }
  
  // Apply object modifier
  cost += objectMovementMod;
  
  return Math.round(cost * 10) / 10;
}

/**
 * Adjusts tree type based on temperature for forest biomes.
 * Cold forests get pine trees, temperate get oak trees.
 */
export function selectTreeTypeByTemperature(temperature: number): 'tree_oak' | 'tree_pine' {
  return temperature < 0.4 ? 'tree_pine' : 'tree_oak';
}

/**
 * Gets object placement rules for a specific biome.
 * Useful for external map generation code.
 */
export function getObjectRulesForBiome(biome: BiomeType): ObjectPlacementRule[] {
  return BIOME_OBJECT_RULES[biome] ?? [];
}

/**
 * Batch classifies terrain for multiple hex coordinates.
 * More efficient than calling classifyTerrain individually.
 * 
 * @param hexData - Array of hex data with coordinates and noise values
 * @param primaryBiome - Quest-specified target biome
 * @param seed - Seed for deterministic generation
 * @returns Map of hex keys to terrain classifications
 */
export function batchClassifyTerrain(
  hexData: Array<{
    q: number;
    r: number;
    elevation: number;
    moisture: number;
    temperature: number;
  }>,
  primaryBiome: BiomeType,
  seed: number
): Map<string, TerrainClassification> {
  const results = new Map<string, TerrainClassification>();
  
  for (const hex of hexData) {
    const hexSeed = seed + hex.q * 1000 + hex.r;
    const classification = classifyTerrain(
      hex.elevation,
      hex.moisture,
      hex.temperature,
      primaryBiome,
      hexSeed
    );
    results.set(`${hex.q},${hex.r}`, classification);
  }
  
  return results;
}
