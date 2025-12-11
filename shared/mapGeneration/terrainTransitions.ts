/**
 * Terrain Transition Smoothing and Visual Coherence System
 * 
 * This module provides functions for creating visually coherent terrain transitions
 * between adjacent hex cells, inspired by classic isometric RPGs like Baldur's Gate 2
 * and Icewind Dale.
 * 
 * Key features:
 * - Detects terrain type changes between adjacent hexes
 * - Generates texture variants for natural variation
 * - Places decorative elements based on terrain and biome
 * - Calculates ambient lighting based on elevation and canopy
 * - Groups connected same-terrain hexes into clusters
 */

import { TerrainType, BiomeType, HexCell } from '../mapEngine';

/**
 * Decoration types that can be placed on hex cells
 */
export type DecorationType = 'grass_tuft' | 'small_rock' | 'flower' | 'puddle' | 'crack' | 'leaf';

/**
 * A single decoration placed within a hex cell
 */
export interface HexDecoration {
  type: DecorationType;
  offsetX: number;  // Offset from hex center (-0.5 to 0.5)
  offsetY: number;  // Offset from hex center (-0.5 to 0.5)
}

/**
 * Transition edge data indicating where terrain changes occur
 */
export interface TransitionEdge {
  direction: number;    // 0-5 for hex edge (0=E, 1=NE, 2=NW, 3=W, 4=SW, 5=SE)
  toTerrain: TerrainType;
}

/**
 * Complete visual data for a hex cell including texture, transitions,
 * decorations, and lighting information.
 */
export interface HexVisualData {
  textureVariant: number;  // 0-3 for visual variation
  transitionEdges: TransitionEdge[];
  decorations: HexDecoration[];
  ambientLight: number;    // 0-1, affected by canopy/cave
}

/**
 * Hex direction offsets for axial coordinates
 * Order: E, NE, NW, W, SW, SE (clockwise from east)
 */
const HEX_DIRECTIONS: Array<{ q: number; r: number }> = [
  { q: 1, r: 0 },   // 0: East
  { q: 1, r: -1 },  // 1: Northeast
  { q: 0, r: -1 },  // 2: Northwest
  { q: -1, r: 0 },  // 3: West
  { q: -1, r: 1 },  // 4: Southwest
  { q: 0, r: 1 },   // 5: Southeast
];

/**
 * Seeded random number generator for deterministic decoration placement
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

  nextInRange(min: number, max: number): number {
    return min + this.next() * (max - min);
  }
}

/**
 * Creates a unique string key for hex coordinates
 */
function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

/**
 * Parses a hex key back to coordinates
 */
function parseHexKey(key: string): { q: number; r: number } {
  const [q, r] = key.split(',').map(Number);
  return { q, r };
}

/**
 * Gets adjacent hex coordinates for a given hex position
 */
function getAdjacentHexes(q: number, r: number): Array<{ q: number; r: number; direction: number }> {
  return HEX_DIRECTIONS.map((dir, index) => ({
    q: q + dir.q,
    r: r + dir.r,
    direction: index,
  }));
}

/**
 * Decoration placement rules for each terrain type
 */
const TERRAIN_DECORATIONS: Record<TerrainType, Array<{ type: DecorationType; probability: number }>> = {
  grass: [
    { type: 'grass_tuft', probability: 0.3 },
    { type: 'flower', probability: 0.15 },
    { type: 'small_rock', probability: 0.05 },
  ],
  dirt: [
    { type: 'small_rock', probability: 0.2 },
    { type: 'crack', probability: 0.1 },
    { type: 'grass_tuft', probability: 0.1 },
  ],
  stone: [
    { type: 'small_rock', probability: 0.25 },
    { type: 'crack', probability: 0.2 },
  ],
  water: [
    { type: 'puddle', probability: 0.1 },
  ],
  deep_water: [],
  mud: [
    { type: 'puddle', probability: 0.35 },
    { type: 'crack', probability: 0.1 },
  ],
  sand: [
    { type: 'small_rock', probability: 0.1 },
    { type: 'crack', probability: 0.05 },
  ],
  snow: [
    { type: 'small_rock', probability: 0.08 },
  ],
  cave_floor: [
    { type: 'small_rock', probability: 0.2 },
    { type: 'crack', probability: 0.15 },
    { type: 'puddle', probability: 0.1 },
  ],
  dungeon_floor: [
    { type: 'crack', probability: 0.2 },
    { type: 'small_rock', probability: 0.1 },
  ],
};

/**
 * Additional decorations based on biome type
 */
const BIOME_DECORATIONS: Partial<Record<BiomeType, Array<{ type: DecorationType; probability: number }>>> = {
  forest: [
    { type: 'leaf', probability: 0.25 },
    { type: 'grass_tuft', probability: 0.15 },
  ],
  dense_forest: [
    { type: 'leaf', probability: 0.4 },
    { type: 'grass_tuft', probability: 0.1 },
  ],
  swamp: [
    { type: 'puddle', probability: 0.3 },
    { type: 'leaf', probability: 0.15 },
  ],
  plains: [
    { type: 'flower', probability: 0.2 },
    { type: 'grass_tuft', probability: 0.2 },
  ],
  ruins: [
    { type: 'crack', probability: 0.2 },
    { type: 'small_rock', probability: 0.15 },
  ],
};

/**
 * Ambient light values for different biome types
 * 1.0 = full daylight, 0.0 = complete darkness
 */
const BIOME_AMBIENT_LIGHT: Record<BiomeType, number> = {
  plains: 1.0,
  forest: 0.75,
  dense_forest: 0.5,
  mountain: 0.95,
  cave: 0.2,
  dungeon: 0.3,
  swamp: 0.65,
  ruins: 0.85,
  coast: 1.0,
  river: 0.9,
  village: 0.9,
  road: 0.95,
};

/**
 * Terrain types that should have smooth water-edge transitions
 */
const WATER_TERRAINS: Set<TerrainType> = new Set(['water', 'deep_water']);

/**
 * Terrain types that should have special edge blending
 */
const TERRAIN_BLEND_PRIORITY: Record<TerrainType, number> = {
  deep_water: 0,
  water: 1,
  mud: 2,
  sand: 3,
  grass: 4,
  dirt: 5,
  stone: 6,
  snow: 7,
  cave_floor: 8,
  dungeon_floor: 9,
};

/**
 * Computes visual transition data for all hexes in a map.
 * 
 * This function analyzes terrain type changes between adjacent hexes and
 * generates visual data including:
 * - Texture variants for natural variation
 * - Edge transitions where terrain types change
 * - Ambient lighting based on biome and elevation
 * 
 * @param hexes - Map of hex key to HexCell data
 * @param elevationLayer - Map of hex key to elevation values (0-1)
 * @returns Map of hex key to HexVisualData
 */
export function computeTransitions(
  hexes: Map<string, HexCell>,
  elevationLayer: Map<string, number>
): Map<string, HexVisualData> {
  const visualData = new Map<string, HexVisualData>();

  for (const [key, cell] of hexes) {
    const { q, r } = parseHexKey(key);
    const elevation = elevationLayer.get(key) ?? 0.5;
    
    // Calculate texture variant based on position (deterministic)
    const textureVariant = calculateTextureVariant(q, r);
    
    // Find transition edges
    const transitionEdges = findTransitionEdges(q, r, cell.terrain, hexes);
    
    // Generate decorations
    const seed = hashCoordinates(q, r);
    const decorations = generateDecorations({ q, r }, cell.terrain, cell.biome, seed);
    
    // Calculate ambient light
    const ambientLight = calculateAmbientLight(cell.biome, elevation, hexes, q, r);
    
    visualData.set(key, {
      textureVariant,
      transitionEdges,
      decorations,
      ambientLight,
    });
  }

  return visualData;
}

/**
 * Calculates a texture variant (0-3) based on hex position.
 * Uses a deterministic hash to ensure consistency across renders.
 * 
 * @param q - Hex q coordinate
 * @param r - Hex r coordinate
 * @returns Texture variant index (0-3)
 */
function calculateTextureVariant(q: number, r: number): number {
  // Use a simple hash for deterministic but varied results
  const hash = Math.abs((q * 73856093) ^ (r * 19349663));
  return hash % 4;
}

/**
 * Creates a numeric hash from hex coordinates for seeding RNG.
 */
function hashCoordinates(q: number, r: number): number {
  return Math.abs((q * 73856093) ^ (r * 19349663));
}

/**
 * Finds all edges where terrain type changes to a different type.
 * 
 * @param q - Hex q coordinate
 * @param r - Hex r coordinate
 * @param terrain - Current hex terrain type
 * @param hexes - Map of all hexes
 * @returns Array of transition edges
 */
function findTransitionEdges(
  q: number,
  r: number,
  terrain: TerrainType,
  hexes: Map<string, HexCell>
): TransitionEdge[] {
  const transitions: TransitionEdge[] = [];
  const adjacentHexes = getAdjacentHexes(q, r);

  for (const adj of adjacentHexes) {
    const adjKey = hexKey(adj.q, adj.r);
    const adjCell = hexes.get(adjKey);

    if (adjCell && adjCell.terrain !== terrain) {
      // Determine transition priority - higher priority terrains "win" at edges
      const currentPriority = TERRAIN_BLEND_PRIORITY[terrain] ?? 5;
      const adjPriority = TERRAIN_BLEND_PRIORITY[adjCell.terrain] ?? 5;

      // Only add transition if adjacent terrain has lower priority (bleeds into this hex)
      // or if this is a water edge (always show water transitions)
      if (adjPriority < currentPriority || WATER_TERRAINS.has(adjCell.terrain)) {
        transitions.push({
          direction: adj.direction,
          toTerrain: adjCell.terrain,
        });
      }
    }
  }

  return transitions;
}

/**
 * Generates decorative elements for a hex based on terrain and biome.
 * 
 * Decoration rules:
 * - Grass terrains get grass tufts and flowers
 * - Stone terrains get small rocks and cracks
 * - Forest biomes add leaves on the ground
 * - Swamp/water adjacent areas get puddles
 * 
 * @param hex - Hex coordinates
 * @param terrain - Terrain type of the hex
 * @param biome - Biome type of the hex
 * @param seed - Seed for deterministic random placement
 * @returns Array of decorations to place
 */
export function generateDecorations(
  hex: { q: number; r: number },
  terrain: TerrainType,
  biome: BiomeType,
  seed: number
): HexDecoration[] {
  const decorations: HexDecoration[] = [];
  const rng = new SeededRNG(seed);

  // Maximum decorations per hex (prevent overcrowding)
  const maxDecorations = 3;

  // Get terrain-based decorations
  const terrainDecs = TERRAIN_DECORATIONS[terrain] || [];
  for (const dec of terrainDecs) {
    if (decorations.length >= maxDecorations) break;
    if (rng.next() < dec.probability) {
      decorations.push({
        type: dec.type,
        offsetX: rng.nextInRange(-0.4, 0.4),
        offsetY: rng.nextInRange(-0.4, 0.4),
      });
    }
  }

  // Get biome-based decorations
  const biomeDecs = BIOME_DECORATIONS[biome] || [];
  for (const dec of biomeDecs) {
    if (decorations.length >= maxDecorations) break;
    if (rng.next() < dec.probability) {
      // Check we don't already have this type
      if (!decorations.some(d => d.type === dec.type)) {
        decorations.push({
          type: dec.type,
          offsetX: rng.nextInRange(-0.4, 0.4),
          offsetY: rng.nextInRange(-0.4, 0.4),
        });
      }
    }
  }

  return decorations;
}

/**
 * Calculates ambient light level for a hex.
 * 
 * Factors affecting ambient light:
 * - Base biome lighting (caves/dungeons are darker)
 * - Elevation (higher = slightly brighter, simulating less fog)
 * - Nearby canopy (forest hexes affect neighbors)
 * 
 * @param biome - Biome type
 * @param elevation - Elevation value (0-1)
 * @param hexes - Map of all hexes
 * @param q - Hex q coordinate
 * @param r - Hex r coordinate
 * @returns Ambient light value (0-1)
 */
function calculateAmbientLight(
  biome: BiomeType,
  elevation: number,
  hexes: Map<string, HexCell>,
  q: number,
  r: number
): number {
  // Start with base biome ambient light
  let ambientLight = BIOME_AMBIENT_LIGHT[biome] ?? 0.8;

  // Adjust for elevation (higher = slightly brighter, simulating thinner air/less fog)
  const elevationBonus = (elevation - 0.5) * 0.1;
  ambientLight += elevationBonus;

  // Check for canopy effect from adjacent forest hexes
  const adjacentHexes = getAdjacentHexes(q, r);
  let canopyCount = 0;

  for (const adj of adjacentHexes) {
    const adjKey = hexKey(adj.q, adj.r);
    const adjCell = hexes.get(adjKey);
    if (adjCell && (adjCell.biome === 'forest' || adjCell.biome === 'dense_forest')) {
      canopyCount++;
    }
  }

  // Reduce light based on nearby forest hexes (canopy shadow effect)
  if (canopyCount > 0) {
    const canopyDarkening = canopyCount * 0.03;
    ambientLight -= canopyDarkening;
  }

  // Clamp to valid range
  return Math.max(0, Math.min(1, ambientLight));
}

/**
 * Finds clusters of connected hexes with the same terrain type.
 * 
 * Uses flood-fill algorithm to group connected hexes, allowing for
 * unified visual treatment of terrain regions (e.g., consistent
 * texture orientation, shared lighting effects).
 * 
 * @param hexes - Map of hex key to HexCell data
 * @returns Map of cluster ID to array of hex keys in that cluster
 */
export function findTerrainClusters(
  hexes: Map<string, HexCell>
): Map<string, string[]> {
  const clusters = new Map<string, string[]>();
  const visited = new Set<string>();
  let clusterIdCounter = 0;

  for (const [key, cell] of hexes) {
    if (visited.has(key)) continue;

    // Start a new cluster
    const clusterId = `cluster_${clusterIdCounter++}_${cell.terrain}`;
    const clusterHexes: string[] = [];

    // Flood fill to find all connected hexes of same terrain
    const queue: string[] = [key];

    while (queue.length > 0) {
      const currentKey = queue.shift()!;
      
      if (visited.has(currentKey)) continue;
      
      const currentCell = hexes.get(currentKey);
      if (!currentCell || currentCell.terrain !== cell.terrain) continue;

      visited.add(currentKey);
      clusterHexes.push(currentKey);

      // Add unvisited neighbors of same terrain to queue
      const { q, r } = parseHexKey(currentKey);
      const adjacentHexes = getAdjacentHexes(q, r);

      for (const adj of adjacentHexes) {
        const adjKey = hexKey(adj.q, adj.r);
        if (!visited.has(adjKey)) {
          const adjCell = hexes.get(adjKey);
          if (adjCell && adjCell.terrain === cell.terrain) {
            queue.push(adjKey);
          }
        }
      }
    }

    if (clusterHexes.length > 0) {
      clusters.set(clusterId, clusterHexes);
    }
  }

  return clusters;
}

/**
 * Determines if two terrain types should have a smooth transition.
 * Used for visual blending decisions at edges.
 * 
 * @param terrain1 - First terrain type
 * @param terrain2 - Second terrain type
 * @returns True if smooth transition is recommended
 */
export function shouldBlendTerrains(terrain1: TerrainType, terrain2: TerrainType): boolean {
  // Water always blends with adjacent terrains
  if (WATER_TERRAINS.has(terrain1) || WATER_TERRAINS.has(terrain2)) {
    return true;
  }

  // Similar terrains should blend
  const similarPairs: [TerrainType, TerrainType][] = [
    ['grass', 'dirt'],
    ['dirt', 'sand'],
    ['stone', 'cave_floor'],
    ['stone', 'dungeon_floor'],
    ['mud', 'dirt'],
    ['mud', 'water'],
    ['sand', 'water'],
    ['grass', 'mud'],
    ['snow', 'stone'],
  ];

  for (const [a, b] of similarPairs) {
    if ((terrain1 === a && terrain2 === b) || (terrain1 === b && terrain2 === a)) {
      return true;
    }
  }

  return false;
}

/**
 * Calculates the visual transition strength between two terrain types.
 * Higher values mean more gradual/soft transitions.
 * 
 * @param fromTerrain - Source terrain type
 * @param toTerrain - Target terrain type
 * @returns Transition strength (0-1)
 */
export function getTransitionStrength(fromTerrain: TerrainType, toTerrain: TerrainType): number {
  // Water transitions are always soft
  if (WATER_TERRAINS.has(fromTerrain) || WATER_TERRAINS.has(toTerrain)) {
    return 0.8;
  }

  // Calculate based on priority difference
  const fromPriority = TERRAIN_BLEND_PRIORITY[fromTerrain] ?? 5;
  const toPriority = TERRAIN_BLEND_PRIORITY[toTerrain] ?? 5;
  const priorityDiff = Math.abs(fromPriority - toPriority);

  // Closer priorities = smoother transitions
  if (priorityDiff <= 1) return 0.9;
  if (priorityDiff <= 2) return 0.7;
  if (priorityDiff <= 3) return 0.5;
  
  return 0.3;
}

/**
 * Gets the recommended edge blend direction for terrain transitions.
 * Used for determining which direction transitions should fade.
 * 
 * @param terrain - Current terrain type
 * @param adjacentTerrain - Adjacent terrain type
 * @returns 'into' if transition fades into current hex, 'outof' if fades out
 */
export function getBlendDirection(
  terrain: TerrainType,
  adjacentTerrain: TerrainType
): 'into' | 'outof' {
  const currentPriority = TERRAIN_BLEND_PRIORITY[terrain] ?? 5;
  const adjPriority = TERRAIN_BLEND_PRIORITY[adjacentTerrain] ?? 5;

  // Lower priority terrains "bleed" into higher priority ones
  return adjPriority < currentPriority ? 'into' : 'outof';
}

/**
 * Computes cluster visual properties for unified rendering.
 * Large clusters can have special visual treatments like
 * consistent texture rotation or shared lighting gradients.
 * 
 * @param clusterHexes - Array of hex keys in the cluster
 * @param hexes - Map of all hex cells
 * @returns Cluster visual properties
 */
export function computeClusterVisuals(
  clusterHexes: string[],
  hexes: Map<string, HexCell>
): {
  centerQ: number;
  centerR: number;
  radius: number;
  textureRotation: number;
} {
  if (clusterHexes.length === 0) {
    return { centerQ: 0, centerR: 0, radius: 0, textureRotation: 0 };
  }

  // Calculate cluster center
  let sumQ = 0;
  let sumR = 0;

  for (const key of clusterHexes) {
    const { q, r } = parseHexKey(key);
    sumQ += q;
    sumR += r;
  }

  const centerQ = sumQ / clusterHexes.length;
  const centerR = sumR / clusterHexes.length;

  // Calculate approximate radius (max distance from center)
  let maxDist = 0;
  for (const key of clusterHexes) {
    const { q, r } = parseHexKey(key);
    const dist = Math.sqrt((q - centerQ) ** 2 + (r - centerR) ** 2);
    maxDist = Math.max(maxDist, dist);
  }

  // Calculate texture rotation based on cluster center (for visual variety)
  const textureRotation = (Math.abs(Math.round(centerQ) * 17 + Math.round(centerR) * 31) % 360);

  return {
    centerQ,
    centerR,
    radius: maxDist,
    textureRotation,
  };
}

/**
 * Checks if a hex is on the edge of its terrain cluster.
 * Edge hexes may need special border rendering.
 * 
 * @param hexKey - The hex to check
 * @param hexes - Map of all hex cells
 * @returns True if the hex has at least one neighbor of a different terrain
 */
export function isClusterEdge(hexKeyStr: string, hexes: Map<string, HexCell>): boolean {
  const cell = hexes.get(hexKeyStr);
  if (!cell) return false;

  const { q, r } = parseHexKey(hexKeyStr);
  const adjacentHexes = getAdjacentHexes(q, r);

  for (const adj of adjacentHexes) {
    const adjKey = hexKey(adj.q, adj.r);
    const adjCell = hexes.get(adjKey);
    
    // If no neighbor (map edge) or different terrain, this is an edge hex
    if (!adjCell || adjCell.terrain !== cell.terrain) {
      return true;
    }
  }

  return false;
}

/**
 * Counts the number of edge neighbors for a hex.
 * Used for determining corner vs edge vs interior hex styling.
 * 
 * @param hexKeyStr - The hex to check
 * @param hexes - Map of all hex cells
 * @returns Number of neighbors with different terrain (0-6)
 */
export function countEdgeNeighbors(hexKeyStr: string, hexes: Map<string, HexCell>): number {
  const cell = hexes.get(hexKeyStr);
  if (!cell) return 0;

  const { q, r } = parseHexKey(hexKeyStr);
  const adjacentHexes = getAdjacentHexes(q, r);
  let edgeCount = 0;

  for (const adj of adjacentHexes) {
    const adjKey = hexKey(adj.q, adj.r);
    const adjCell = hexes.get(adjKey);
    
    if (!adjCell || adjCell.terrain !== cell.terrain) {
      edgeCount++;
    }
  }

  return edgeCount;
}
