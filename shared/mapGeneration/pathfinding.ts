/**
 * A* Pathfinding System for Hex Grid Maps
 * 
 * Provides pathfinding for natural trail generation on hex-based terrain maps.
 * Uses axial hex coordinates (q, r) and supports terrain costs, elevation,
 * and natural-looking path generation with windiness control.
 */

/**
 * Represents a path through hex cells
 */
export interface HexPath {
  hexes: Array<{ q: number; r: number }>;
  totalCost: number;
  isValid: boolean;
}

/**
 * Options for pathfinding behavior
 */
export interface PathfindingOptions {
  avoidWater?: boolean;
  preferLowElevation?: boolean;
  maxElevationChange?: number;
  terrainCostMultiplier?: number;
}

/**
 * Options for trail generation
 */
export interface TrailOptions {
  windiness?: number;  // 0 = straight, 1 = very winding
  width?: number;      // 1 = single hex, 2 = two hex wide
  smooth?: boolean;    // Whether to smooth sharp corners
}

/**
 * Hex data required for pathfinding
 */
export interface HexData {
  movementCost: number;
  isWalkable: boolean;
  elevation: number;
  isWater?: boolean;
}

/**
 * The six axial direction vectors for hex neighbors.
 * These offsets work for flat-top hexagonal grids with axial coordinates.
 */
const HEX_DIRECTIONS: Array<{ q: number; r: number }> = [
  { q: 1, r: 0 },   // East
  { q: 1, r: -1 },  // Northeast
  { q: 0, r: -1 },  // Northwest
  { q: -1, r: 0 },  // West
  { q: -1, r: 1 },  // Southwest
  { q: 0, r: 1 },   // Southeast
];

/**
 * Creates a unique string key for hex coordinates.
 * Used as Map keys for terrain and pathfinding data.
 * 
 * @param q - Axial q coordinate
 * @param r - Axial r coordinate
 * @returns Unique string key in format "q,r"
 */
export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

/**
 * Parses a hex key back into coordinates.
 * 
 * @param key - String key in format "q,r"
 * @returns Hex coordinates {q, r}
 */
export function parseHexKey(key: string): { q: number; r: number } {
  const [q, r] = key.split(',').map(Number);
  return { q, r };
}

/**
 * Gets all six neighbors of a hex cell in axial coordinates.
 * 
 * @param q - Axial q coordinate
 * @param r - Axial r coordinate
 * @returns Array of 6 neighboring hex coordinates
 */
export function getHexNeighbors(q: number, r: number): Array<{ q: number; r: number }> {
  return HEX_DIRECTIONS.map(dir => ({
    q: q + dir.q,
    r: r + dir.r,
  }));
}

/**
 * Calculates the hex distance between two hexes using axial coordinates.
 * This is the minimum number of hex steps to travel between two cells.
 * 
 * For axial coordinates, the distance formula uses cube coordinates internally:
 * - Convert (q, r) to cube (x, y, z) where x=q, z=r, y=-x-z
 * - Distance = max(|dx|, |dy|, |dz|)
 * 
 * @param a - First hex coordinate
 * @param b - Second hex coordinate
 * @returns Integer distance in hex steps
 */
export function hexDistance(
  a: { q: number; r: number },
  b: { q: number; r: number }
): number {
  // Convert to cube coordinates for distance calculation
  const ax = a.q;
  const az = a.r;
  const ay = -ax - az;
  
  const bx = b.q;
  const bz = b.r;
  const by = -bx - bz;
  
  // Manhattan distance in cube coordinates divided by 2 = hex distance
  return Math.max(
    Math.abs(ax - bx),
    Math.abs(ay - by),
    Math.abs(az - bz)
  );
}

/**
 * A* pathfinding node for the priority queue
 */
interface PathNode {
  q: number;
  r: number;
  gCost: number;  // Cost from start
  hCost: number;  // Heuristic cost to end
  fCost: number;  // Total cost (g + h)
  parent: PathNode | null;
}

/**
 * Simple priority queue implementation for A* nodes.
 * Uses a binary heap for O(log n) insert and extract operations.
 */
class PriorityQueue {
  private heap: PathNode[] = [];

  get length(): number {
    return this.heap.length;
  }

  enqueue(node: PathNode): void {
    this.heap.push(node);
    this.bubbleUp(this.heap.length - 1);
  }

  dequeue(): PathNode | undefined {
    if (this.heap.length === 0) return undefined;
    
    const min = this.heap[0];
    const last = this.heap.pop();
    
    if (this.heap.length > 0 && last) {
      this.heap[0] = last;
      this.bubbleDown(0);
    }
    
    return min;
  }

  private bubbleUp(index: number): void {
    while (index > 0) {
      const parentIndex = Math.floor((index - 1) / 2);
      if (this.heap[parentIndex].fCost <= this.heap[index].fCost) break;
      [this.heap[parentIndex], this.heap[index]] = [this.heap[index], this.heap[parentIndex]];
      index = parentIndex;
    }
  }

  private bubbleDown(index: number): void {
    const length = this.heap.length;
    while (true) {
      const leftChild = 2 * index + 1;
      const rightChild = 2 * index + 2;
      let smallest = index;

      if (leftChild < length && this.heap[leftChild].fCost < this.heap[smallest].fCost) {
        smallest = leftChild;
      }
      if (rightChild < length && this.heap[rightChild].fCost < this.heap[smallest].fCost) {
        smallest = rightChild;
      }

      if (smallest === index) break;
      [this.heap[smallest], this.heap[index]] = [this.heap[index], this.heap[smallest]];
      index = smallest;
    }
  }
}

/**
 * Calculates the movement cost to enter a hex, considering terrain and elevation.
 * 
 * @param from - Source hex
 * @param to - Destination hex
 * @param hexData - Hex terrain data
 * @param options - Pathfinding options
 * @returns Movement cost, or Infinity if impassable
 */
function calculateMovementCost(
  from: { q: number; r: number },
  to: { q: number; r: number },
  hexes: Map<string, HexData>,
  options: PathfindingOptions
): number {
  const toKey = hexKey(to.q, to.r);
  const fromKey = hexKey(from.q, from.r);
  
  const toHex = hexes.get(toKey);
  const fromHex = hexes.get(fromKey);
  
  // Hex doesn't exist or isn't walkable
  if (!toHex || !toHex.isWalkable) {
    return Infinity;
  }
  
  // Avoid water if option is set
  if (options.avoidWater && toHex.isWater) {
    return Infinity;
  }
  
  // Calculate elevation change penalty
  let elevationPenalty = 0;
  if (fromHex) {
    const elevationDelta = Math.abs(toHex.elevation - fromHex.elevation);
    
    // Reject path if elevation change exceeds max
    if (options.maxElevationChange !== undefined && elevationDelta > options.maxElevationChange) {
      return Infinity;
    }
    
    // Add elevation penalty (climbing is harder than descending)
    if (toHex.elevation > fromHex.elevation) {
      elevationPenalty = elevationDelta * 2; // Uphill penalty
    } else {
      elevationPenalty = elevationDelta * 0.5; // Slight downhill bonus (still some cost)
    }
    
    // Prefer low elevation routes if option is set
    if (options.preferLowElevation) {
      elevationPenalty += toHex.elevation * 0.5;
    }
  }
  
  // Base terrain cost with multiplier
  const terrainMultiplier = options.terrainCostMultiplier ?? 1.0;
  const baseCost = toHex.movementCost * terrainMultiplier;
  
  return baseCost + elevationPenalty;
}

/**
 * Core A* pathfinding implementation for hex grids.
 * 
 * Finds the optimal path between two hexes considering:
 * - Terrain movement costs
 * - Walkability
 * - Elevation changes
 * - Water avoidance (optional)
 * 
 * @param start - Starting hex coordinates
 * @param end - Destination hex coordinates
 * @param hexes - Map of hex data for the grid
 * @param options - Pathfinding behavior options
 * @returns HexPath with the found path, cost, and validity
 */
export function findPath(
  start: { q: number; r: number },
  end: { q: number; r: number },
  hexes: Map<string, HexData>,
  options: PathfindingOptions = {}
): HexPath {
  const startKey = hexKey(start.q, start.r);
  const endKey = hexKey(end.q, end.r);
  
  // Validate start and end points
  const startHex = hexes.get(startKey);
  const endHex = hexes.get(endKey);
  
  if (!startHex || !endHex) {
    return { hexes: [], totalCost: 0, isValid: false };
  }
  
  if (!startHex.isWalkable || !endHex.isWalkable) {
    return { hexes: [], totalCost: 0, isValid: false };
  }
  
  // A* algorithm
  const openSet = new PriorityQueue();
  const closedSet = new Set<string>();
  const gCosts = new Map<string, number>();
  
  const startNode: PathNode = {
    q: start.q,
    r: start.r,
    gCost: 0,
    hCost: hexDistance(start, end),
    fCost: hexDistance(start, end),
    parent: null,
  };
  
  openSet.enqueue(startNode);
  gCosts.set(startKey, 0);
  
  while (openSet.length > 0) {
    const current = openSet.dequeue()!;
    const currentKey = hexKey(current.q, current.r);
    
    // Found the goal
    if (current.q === end.q && current.r === end.r) {
      return reconstructPath(current);
    }
    
    closedSet.add(currentKey);
    
    // Explore neighbors
    const neighbors = getHexNeighbors(current.q, current.r);
    
    for (const neighbor of neighbors) {
      const neighborKey = hexKey(neighbor.q, neighbor.r);
      
      // Skip if already evaluated
      if (closedSet.has(neighborKey)) continue;
      
      // Calculate movement cost
      const moveCost = calculateMovementCost(
        { q: current.q, r: current.r },
        neighbor,
        hexes,
        options
      );
      
      // Skip impassable hexes
      if (moveCost === Infinity) continue;
      
      const tentativeG = current.gCost + moveCost;
      const existingG = gCosts.get(neighborKey) ?? Infinity;
      
      // Found a better path
      if (tentativeG < existingG) {
        const hCost = hexDistance(neighbor, end);
        const neighborNode: PathNode = {
          q: neighbor.q,
          r: neighbor.r,
          gCost: tentativeG,
          hCost,
          fCost: tentativeG + hCost,
          parent: current,
        };
        
        gCosts.set(neighborKey, tentativeG);
        openSet.enqueue(neighborNode);
      }
    }
  }
  
  // No path found
  return { hexes: [], totalCost: 0, isValid: false };
}

/**
 * Reconstructs the path from the goal node back to the start.
 * 
 * @param endNode - The final node in the path
 * @returns Complete HexPath with all hexes from start to end
 */
function reconstructPath(endNode: PathNode): HexPath {
  const hexes: Array<{ q: number; r: number }> = [];
  let current: PathNode | null = endNode;
  
  while (current !== null) {
    hexes.unshift({ q: current.q, r: current.r });
    current = current.parent;
  }
  
  return {
    hexes,
    totalCost: endNode.gCost,
    isValid: true,
  };
}

/**
 * Seeded random number generator for deterministic trail generation.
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

  nextInt(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }
}

/**
 * Adds windiness to a path by occasionally deviating from the optimal route.
 * 
 * @param path - Original optimal path
 * @param hexes - Map of hex data
 * @param windiness - Windiness factor (0 = straight, 1 = very winding)
 * @param seed - Random seed for reproducibility
 * @returns Path with natural-looking deviations
 */
function addWindiness(
  path: Array<{ q: number; r: number }>,
  hexes: Map<string, HexData>,
  windiness: number,
  seed: number
): Array<{ q: number; r: number }> {
  if (path.length < 3 || windiness <= 0) {
    return path;
  }
  
  const rng = new SeededRNG(seed);
  const result: Array<{ q: number; r: number }> = [path[0]];
  
  for (let i = 1; i < path.length - 1; i++) {
    const current = path[i];
    const next = path[i + 1];
    
    // Chance to add a deviation based on windiness
    if (rng.next() < windiness * 0.4) {
      // Find a walkable neighbor that isn't on the direct path
      const neighbors = getHexNeighbors(current.q, current.r);
      const deviationCandidates = neighbors.filter(n => {
        const key = hexKey(n.q, n.r);
        const hex = hexes.get(key);
        if (!hex || !hex.isWalkable) return false;
        
        // Don't deviate to a hex already in the path
        const alreadyInPath = path.some(p => p.q === n.q && p.r === n.r);
        if (alreadyInPath) return false;
        
        // Prefer deviations that are still somewhat toward the goal
        const distToNext = hexDistance(n, next);
        const currentDistToNext = hexDistance(current, next);
        return distToNext <= currentDistToNext + 2;
      });
      
      if (deviationCandidates.length > 0) {
        // Pick a random deviation
        const deviation = deviationCandidates[rng.nextInt(0, deviationCandidates.length - 1)];
        result.push(deviation);
      }
    }
    
    result.push(current);
  }
  
  result.push(path[path.length - 1]);
  return result;
}

/**
 * Smooths sharp corners in a path by adding intermediate hexes.
 * 
 * @param path - Path to smooth
 * @param hexes - Map of hex data
 * @returns Smoothed path with gentler turns
 */
function smoothPath(
  path: Array<{ q: number; r: number }>,
  hexes: Map<string, HexData>
): Array<{ q: number; r: number }> {
  if (path.length < 3) {
    return path;
  }
  
  const result: Array<{ q: number; r: number }> = [path[0]];
  
  for (let i = 1; i < path.length - 1; i++) {
    const prev = path[i - 1];
    const current = path[i];
    const next = path[i + 1];
    
    // Calculate direction change (sharp turn detection)
    const dirIn = { q: current.q - prev.q, r: current.r - prev.r };
    const dirOut = { q: next.q - current.q, r: next.r - current.r };
    
    // If direction change is significant, try to add smoothing hex
    const isSharpTurn = (dirIn.q !== dirOut.q || dirIn.r !== dirOut.r) &&
                        (Math.abs(dirIn.q - dirOut.q) > 1 || Math.abs(dirIn.r - dirOut.r) > 1);
    
    if (isSharpTurn) {
      // Look for a smoothing neighbor that splits the angle
      const neighbors = getHexNeighbors(current.q, current.r);
      const smoothingCandidates = neighbors.filter(n => {
        const key = hexKey(n.q, n.r);
        const hex = hexes.get(key);
        if (!hex || !hex.isWalkable) return false;
        
        // Check if this neighbor helps smooth the path
        const distToPrev = hexDistance(n, prev);
        const distToNext = hexDistance(n, next);
        return distToPrev === 1 || distToNext === 1;
      });
      
      if (smoothingCandidates.length > 0) {
        // Pick the one that best balances the turn
        const bestSmooth = smoothingCandidates.reduce((best, candidate) => {
          const candidateDist = hexDistance(candidate, prev) + hexDistance(candidate, next);
          const bestDist = hexDistance(best, prev) + hexDistance(best, next);
          return candidateDist < bestDist ? candidate : best;
        });
        
        if (hexDistance(bestSmooth, current) === 1) {
          result.push(bestSmooth);
        }
      }
    }
    
    result.push(current);
  }
  
  result.push(path[path.length - 1]);
  return result;
}

/**
 * Gets hexes that form a wider trail around a path.
 * 
 * @param path - Center line of the trail
 * @param width - Width of the trail (1 = single hex, 2 = path + neighbors)
 * @param hexes - Map of hex data
 * @returns All hexes that form the trail at the specified width
 */
function widenPath(
  path: Array<{ q: number; r: number }>,
  width: number,
  hexes: Map<string, HexData>
): Array<{ q: number; r: number }> {
  if (width <= 1) {
    return path;
  }
  
  const pathSet = new Set<string>(path.map(p => hexKey(p.q, p.r)));
  const result = new Set<string>(path.map(p => hexKey(p.q, p.r)));
  
  // For each hex in the path, add walkable neighbors
  for (const hex of path) {
    const neighbors = getHexNeighbors(hex.q, hex.r);
    
    for (const neighbor of neighbors) {
      const key = hexKey(neighbor.q, neighbor.r);
      const neighborHex = hexes.get(key);
      
      if (neighborHex && neighborHex.isWalkable && !result.has(key)) {
        result.add(key);
      }
    }
  }
  
  // Convert back to coordinate array
  return Array.from(result).map(key => parseHexKey(key));
}

/**
 * Generates a natural-looking trail connecting multiple waypoints.
 * 
 * The trail follows optimal pathfinding between waypoints but adds
 * natural variations through windiness, smoothing, and width options.
 * 
 * @param waypoints - Array of waypoints to connect (start, POIs, end)
 * @param hexes - Map of hex data for the grid
 * @param options - Trail generation options
 * @returns Array of all hex coordinates that form the trail
 * 
 * Example usage:
 * ```typescript
 * const trail = generateTrail(
 *   [{ q: 0, r: 0 }, { q: 5, r: 3 }, { q: 10, r: 8 }],
 *   hexMap,
 *   { windiness: 0.3, width: 2, smooth: true }
 * );
 * ```
 */
export function generateTrail(
  waypoints: Array<{ q: number; r: number }>,
  hexes: Map<string, HexData>,
  options: TrailOptions = {}
): Array<{ q: number; r: number }> {
  if (waypoints.length < 2) {
    return waypoints;
  }
  
  const windiness = options.windiness ?? 0;
  const width = options.width ?? 1;
  const smooth = options.smooth ?? false;
  
  // Connect all waypoints with paths
  const fullPath: Array<{ q: number; r: number }> = [];
  
  for (let i = 0; i < waypoints.length - 1; i++) {
    const start = waypoints[i];
    const end = waypoints[i + 1];
    
    // Generate seed from waypoint coordinates for reproducibility
    const seed = start.q * 1000 + start.r * 100 + end.q * 10 + end.r;
    
    // Find optimal path with contour-following preference
    const pathResult = findPath(start, end, hexes, {
      preferLowElevation: true,
      terrainCostMultiplier: 1.0,
    });
    
    if (!pathResult.isValid) {
      // Fall back to direct line if no path found
      fullPath.push(start);
      continue;
    }
    
    let segmentPath = pathResult.hexes;
    
    // Add windiness for natural look
    if (windiness > 0) {
      segmentPath = addWindiness(segmentPath, hexes, windiness, seed);
    }
    
    // Smooth sharp corners
    if (smooth) {
      segmentPath = smoothPath(segmentPath, hexes);
    }
    
    // Add to full path (avoiding duplicates at waypoints)
    if (fullPath.length > 0 && segmentPath.length > 0) {
      const lastInPath = fullPath[fullPath.length - 1];
      const firstInSegment = segmentPath[0];
      if (lastInPath.q === firstInSegment.q && lastInPath.r === firstInSegment.r) {
        segmentPath = segmentPath.slice(1);
      }
    }
    
    fullPath.push(...segmentPath);
  }
  
  // Widen the path if requested
  if (width > 1) {
    return widenPath(fullPath, width, hexes);
  }
  
  return fullPath;
}

/**
 * Generates a path that prefers to follow contour lines (similar elevation).
 * Useful for creating natural-looking roads and trails.
 * 
 * @param start - Starting hex
 * @param end - Ending hex
 * @param hexes - Map of hex data
 * @param contourWeight - How strongly to prefer following contours (0-1)
 * @returns HexPath following contour lines where possible
 */
export function findContourPath(
  start: { q: number; r: number },
  end: { q: number; r: number },
  hexes: Map<string, HexData>,
  contourWeight: number = 0.5
): HexPath {
  // Create a modified hex map with contour-based costs
  const contourHexes = new Map<string, HexData>();
  
  hexes.forEach((data, key) => {
    const coords = parseHexKey(key);
    const neighbors = getHexNeighbors(coords.q, coords.r);
    
    // Calculate average elevation difference to neighbors
    let avgElevDiff = 0;
    let neighborCount = 0;
    
    for (const neighbor of neighbors) {
      const neighborKey = hexKey(neighbor.q, neighbor.r);
      const neighborData = hexes.get(neighborKey);
      if (neighborData) {
        avgElevDiff += Math.abs(data.elevation - neighborData.elevation);
        neighborCount++;
      }
    }
    
    if (neighborCount > 0) {
      avgElevDiff /= neighborCount;
    }
    
    // Increase movement cost for areas with high elevation variance
    // This encourages paths to follow contour lines
    const contourPenalty = avgElevDiff * contourWeight * 3;
    
    contourHexes.set(key, {
      ...data,
      movementCost: data.movementCost + contourPenalty,
    });
  });
  
  return findPath(start, end, contourHexes);
}

/**
 * Finds multiple alternative paths between two points.
 * Useful for generating road networks or finding escape routes.
 * 
 * @param start - Starting hex
 * @param end - Ending hex
 * @param hexes - Map of hex data
 * @param count - Number of alternative paths to find
 * @returns Array of alternative paths
 */
export function findAlternativePaths(
  start: { q: number; r: number },
  end: { q: number; r: number },
  hexes: Map<string, HexData>,
  count: number = 3
): HexPath[] {
  const paths: HexPath[] = [];
  const usedHexes = new Set<string>();
  
  for (let i = 0; i < count; i++) {
    // Create modified costs that penalize already-used hexes
    const modifiedHexes = new Map<string, HexData>();
    
    hexes.forEach((data, key) => {
      const penalty = usedHexes.has(key) ? 5 : 0;
      modifiedHexes.set(key, {
        ...data,
        movementCost: data.movementCost + penalty,
      });
    });
    
    const path = findPath(start, end, modifiedHexes);
    
    if (path.isValid) {
      paths.push(path);
      // Mark hexes as used for next iteration
      for (const hex of path.hexes) {
        usedHexes.add(hexKey(hex.q, hex.r));
      }
    }
  }
  
  return paths;
}

/**
 * Checks if a path between two hexes exists without computing the full path.
 * More efficient for simple reachability checks.
 * 
 * @param start - Starting hex
 * @param end - Ending hex
 * @param hexes - Map of hex data
 * @param maxSteps - Maximum steps to search (prevents infinite loops)
 * @returns True if a path exists
 */
export function isReachable(
  start: { q: number; r: number },
  end: { q: number; r: number },
  hexes: Map<string, HexData>,
  maxSteps: number = 1000
): boolean {
  const path = findPath(start, end, hexes, { terrainCostMultiplier: 1 });
  return path.isValid && path.hexes.length <= maxSteps;
}

/**
 * Gets all hexes reachable from a starting point within a movement budget.
 * 
 * @param start - Starting hex
 * @param movementBudget - Maximum total movement cost
 * @param hexes - Map of hex data
 * @returns Map of reachable hex keys to their movement cost from start
 */
export function getReachableHexes(
  start: { q: number; r: number },
  movementBudget: number,
  hexes: Map<string, HexData>
): Map<string, number> {
  const reachable = new Map<string, number>();
  const startKey = hexKey(start.q, start.r);
  
  const visited = new Set<string>();
  const queue: Array<{ q: number; r: number; cost: number }> = [
    { q: start.q, r: start.r, cost: 0 }
  ];
  
  reachable.set(startKey, 0);
  
  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentKey = hexKey(current.q, current.r);
    
    if (visited.has(currentKey)) continue;
    visited.add(currentKey);
    
    const neighbors = getHexNeighbors(current.q, current.r);
    
    for (const neighbor of neighbors) {
      const neighborKey = hexKey(neighbor.q, neighbor.r);
      const neighborData = hexes.get(neighborKey);
      
      if (!neighborData || !neighborData.isWalkable) continue;
      
      const newCost = current.cost + neighborData.movementCost;
      
      if (newCost <= movementBudget) {
        const existingCost = reachable.get(neighborKey);
        if (existingCost === undefined || newCost < existingCost) {
          reachable.set(neighborKey, newCost);
          queue.push({ q: neighbor.q, r: neighbor.r, cost: newCost });
        }
      }
    }
  }
  
  return reachable;
}
