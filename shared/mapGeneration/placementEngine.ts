/**
 * Intelligent Placement Engine for Map Generation
 * 
 * Places encounters, portals, quest objects, and treasure based on
 * terrain characteristics and quest requirements using strategic placement rules.
 */

import { QuestMapRequirements, RequiredFeature, EncounterHint } from './questParser';
import { HexData, hexKey, parseHexKey, hexDistance, findPath, getHexNeighbors } from './pathfinding';

export interface PlacedEncounter {
  hex: { q: number; r: number };
  difficulty: 'easy' | 'medium' | 'hard' | 'boss';
  monsterType?: string;
  isAmbush?: boolean;
  guardingObjective?: boolean;
}

export interface PlacedPortal {
  hex: { q: number; r: number };
  type: 'entrance' | 'exit' | 'transition';
  destination?: string;
}

export interface PlacedFeature {
  hex: { q: number; r: number };
  type: 'chest' | 'shrine' | 'altar' | 'campfire' | 'objective' | 'trap' | 'secret';
  isHidden?: boolean;
  guardedBy?: string;
}

export interface MapPlacements {
  playerSpawn: { q: number; r: number };
  portals: PlacedPortal[];
  encounters: PlacedEncounter[];
  features: PlacedFeature[];
  trails: Array<{ q: number; r: number }>[];
}

type PlacementType = 'encounter' | 'treasure' | 'shrine' | 'portal' | 'objective' | 'campfire' | 'trap';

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

  shuffle<T>(array: T[]): T[] {
    const result = [...array];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
}

interface PlacementCandidate {
  hex: { q: number; r: number };
  score: number;
}

function getMapCenter(mapBounds: { width: number; height: number }): { q: number; r: number } {
  return {
    q: Math.floor(mapBounds.width / 2),
    r: Math.floor(mapBounds.height / 2)
  };
}

function isEdgeHex(
  hex: { q: number; r: number },
  mapBounds: { width: number; height: number }
): boolean {
  return hex.q === 0 || hex.r === 0 || 
         hex.q === mapBounds.width - 1 || hex.r === mapBounds.height - 1;
}

function getEdgeSide(
  hex: { q: number; r: number },
  mapBounds: { width: number; height: number }
): 'north' | 'south' | 'east' | 'west' | 'corner' | 'interior' {
  const isNorth = hex.r === 0;
  const isSouth = hex.r === mapBounds.height - 1;
  const isWest = hex.q === 0;
  const isEast = hex.q === mapBounds.width - 1;

  if ((isNorth && isWest) || (isNorth && isEast) || (isSouth && isWest) || (isSouth && isEast)) {
    return 'corner';
  }
  if (isNorth) return 'north';
  if (isSouth) return 'south';
  if (isWest) return 'west';
  if (isEast) return 'east';
  return 'interior';
}

function getOppositeSide(side: string): string {
  const opposites: Record<string, string> = {
    north: 'south',
    south: 'north',
    east: 'west',
    west: 'east'
  };
  return opposites[side] || side;
}

function countAdjacentWalkable(
  hex: { q: number; r: number },
  hexes: Map<string, HexData>
): number {
  const neighbors = getHexNeighbors(hex.q, hex.r);
  return neighbors.filter(n => {
    const data = hexes.get(hexKey(n.q, n.r));
    return data && data.isWalkable;
  }).length;
}

function isChokepoint(
  hex: { q: number; r: number },
  hexes: Map<string, HexData>
): boolean {
  const walkableCount = countAdjacentWalkable(hex, hexes);
  return walkableCount >= 2 && walkableCount <= 3;
}

function isDefensiblePosition(
  hex: { q: number; r: number },
  hexes: Map<string, HexData>
): boolean {
  const hexData = hexes.get(hexKey(hex.q, hex.r));
  if (!hexData) return false;
  
  const walkableCount = countAdjacentWalkable(hex, hexes);
  const hasHighElevation = hexData.elevation > 0.6;
  const isCornerLike = walkableCount <= 4;
  
  return hasHighElevation || isCornerLike;
}

function isHiddenPosition(
  hex: { q: number; r: number },
  hexes: Map<string, HexData>
): boolean {
  const neighbors = getHexNeighbors(hex.q, hex.r);
  let blockedCount = 0;
  
  for (const n of neighbors) {
    const data = hexes.get(hexKey(n.q, n.r));
    if (data && !data.isWalkable) {
      blockedCount++;
    }
  }
  
  return blockedCount >= 3;
}

function isPeacefulArea(
  hex: { q: number; r: number },
  hexes: Map<string, HexData>,
  existingPlacements: MapPlacements
): boolean {
  const data = hexes.get(hexKey(hex.q, hex.r));
  if (!data) return false;
  
  const minDistanceToEncounter = Math.min(
    ...existingPlacements.encounters.map(e => hexDistance(hex, e.hex)),
    Infinity
  );
  
  const hasGoodVisibility = countAdjacentWalkable(hex, hexes) >= 5;
  const isFarFromDanger = minDistanceToEncounter >= 4;
  
  return hasGoodVisibility && isFarFromDanger;
}

function distanceToNearestPlacement(
  hex: { q: number; r: number },
  placements: MapPlacements
): number {
  const allPositions = [
    placements.playerSpawn,
    ...placements.portals.map(p => p.hex),
    ...placements.encounters.map(e => e.hex),
    ...placements.features.map(f => f.hex)
  ].filter(p => p);

  if (allPositions.length === 0) return Infinity;

  return Math.min(...allPositions.map(p => hexDistance(hex, p)));
}

function distanceToNearestTrail(
  hex: { q: number; r: number },
  trails: Array<{ q: number; r: number }>[]
): number {
  let minDist = Infinity;
  
  for (const trail of trails) {
    for (const trailHex of trail) {
      const dist = hexDistance(hex, trailHex);
      if (dist < minDist) {
        minDist = dist;
      }
    }
  }
  
  return minDist;
}

export function scorePlacementLocation(
  hex: { q: number; r: number },
  placementType: PlacementType,
  hexData: HexData,
  existingPlacements: MapPlacements,
  hexes: Map<string, HexData>,
  mapBounds: { width: number; height: number }
): number {
  if (!hexData.isWalkable) return -Infinity;

  let score = 0;
  const distToNearest = distanceToNearestPlacement(hex, existingPlacements);
  const distToTrail = distanceToNearestTrail(hex, existingPlacements.trails);
  const mapCenter = getMapCenter(mapBounds);
  const distToCenter = hexDistance(hex, mapCenter);

  score += Math.min(distToNearest, 5) * 10;

  switch (placementType) {
    case 'portal':
      if (isEdgeHex(hex, mapBounds)) score += 50;
      score += countAdjacentWalkable(hex, hexes) * 5;
      score -= hexData.movementCost * 10;
      break;

    case 'encounter':
      if (isChokepoint(hex, hexes)) score += 30;
      if (isDefensiblePosition(hex, hexes)) score += 20;
      score += hexData.elevation * 15;
      if (distToTrail <= 2) score += 25;
      break;

    case 'treasure':
      if (isHiddenPosition(hex, hexes)) score += 40;
      score += hexData.elevation * 10;
      if (distToTrail <= 3 && distToTrail >= 1) score += 20;
      const nearbyEncounters = existingPlacements.encounters.filter(
        e => hexDistance(hex, e.hex) <= 3
      ).length;
      score += nearbyEncounters * 15;
      break;

    case 'shrine':
      if (isPeacefulArea(hex, hexes, existingPlacements)) score += 50;
      score += hexData.elevation * 20;
      score += countAdjacentWalkable(hex, hexes) * 5;
      break;

    case 'objective':
      score += (10 - distToCenter) * 5;
      if (isDefensiblePosition(hex, hexes)) score += 30;
      score += hexData.elevation * 10;
      break;

    case 'campfire':
      if (distToTrail <= 1) score += 40;
      if (isPeacefulArea(hex, hexes, existingPlacements)) score += 30;
      score += countAdjacentWalkable(hex, hexes) * 3;
      break;

    case 'trap':
      if (distToTrail === 0) score += 50;
      if (isChokepoint(hex, hexes)) score += 30;
      const objectiveDistance = Math.min(
        ...existingPlacements.features
          .filter(f => f.type === 'objective')
          .map(f => hexDistance(hex, f.hex)),
        Infinity
      );
      if (objectiveDistance <= 5 && objectiveDistance >= 2) score += 25;
      break;
  }

  return score;
}

function findBestPlacement(
  hexes: Map<string, HexData>,
  placementType: PlacementType,
  existingPlacements: MapPlacements,
  mapBounds: { width: number; height: number },
  rng: SeededRNG,
  filter?: (hex: { q: number; r: number }, data: HexData) => boolean
): { q: number; r: number } | null {
  const candidates: PlacementCandidate[] = [];

  for (const [key, data] of hexes) {
    const hex = parseHexKey(key);
    
    if (filter && !filter(hex, data)) continue;
    if (!data.isWalkable) continue;

    const score = scorePlacementLocation(
      hex,
      placementType,
      data,
      existingPlacements,
      hexes,
      mapBounds
    );

    if (score > -Infinity) {
      candidates.push({ hex, score });
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.score - a.score);

  const topCount = Math.min(5, candidates.length);
  const topCandidates = candidates.slice(0, topCount);
  
  const selected = topCandidates[rng.nextInt(0, topCandidates.length - 1)];
  return selected.hex;
}

function hasGoodConnectivity(
  hex: { q: number; r: number },
  hexes: Map<string, HexData>
): boolean {
  const walkableCount = countAdjacentWalkable(hex, hexes);
  return walkableCount >= 3;
}

function placePortals(
  hexes: Map<string, HexData>,
  placements: MapPlacements,
  mapBounds: { width: number; height: number },
  rng: SeededRNG
): void {
  const entranceHex = findBestPlacement(
    hexes,
    'portal',
    placements,
    mapBounds,
    rng,
    (hex, data) => isEdgeHex(hex, mapBounds) && hasGoodConnectivity(hex, hexes) && data.isWalkable
  );

  if (entranceHex) {
    placements.portals.push({
      hex: entranceHex,
      type: 'entrance'
    });
    placements.playerSpawn = entranceHex;

    const entranceSide = getEdgeSide(entranceHex, mapBounds);
    const oppositeSide = getOppositeSide(entranceSide);

    let exitHex: { q: number; r: number } | null = null;
    let attempts = 0;
    const maxAttempts = 5;

    while (!exitHex && attempts < maxAttempts) {
      const candidateExit = findBestPlacement(
        hexes,
        'portal',
        placements,
        mapBounds,
        rng,
        (hex, data) => {
          if (!data.isWalkable || !hasGoodConnectivity(hex, hexes)) return false;
          const side = getEdgeSide(hex, mapBounds);
          const isOppositeSide = side === oppositeSide || (entranceSide === 'corner' && isEdgeHex(hex, mapBounds));
          if (!isOppositeSide) return false;
          const distToEntrance = hexDistance(hex, entranceHex);
          return distToEntrance >= Math.min(mapBounds.width, mapBounds.height) / 3;
        }
      );

      if (candidateExit) {
        const testPath = findPath(entranceHex, candidateExit, hexes, { avoidWater: true });
        if (testPath.isValid) {
          exitHex = candidateExit;
        }
      }
      attempts++;
    }

    if (!exitHex) {
      exitHex = findBestPlacement(
        hexes,
        'portal',
        placements,
        mapBounds,
        rng,
        (hex, data) => {
          if (!data.isWalkable) return false;
          const path = findPath(entranceHex, hex, hexes, { avoidWater: true });
          return path.isValid && hexDistance(hex, entranceHex) >= 5;
        }
      );
    }

    if (exitHex) {
      placements.portals.push({
        hex: exitHex,
        type: 'exit'
      });
    }
  }
}

function placeEncounters(
  hexes: Map<string, HexData>,
  requirements: QuestMapRequirements,
  placements: MapPlacements,
  mapBounds: { width: number; height: number },
  rng: SeededRNG
): void {
  const mapArea = mapBounds.width * mapBounds.height;
  const baseEncounterCount = Math.floor(mapArea / 25);

  for (const hint of requirements.expectedEncounters) {
    for (let i = 0; i < hint.count; i++) {
      let hex: { q: number; r: number } | null = null;

      if (hint.difficulty === 'boss') {
        hex = findBestPlacement(
          hexes,
          'encounter',
          placements,
          mapBounds,
          rng,
          (h, data) => isDefensiblePosition(h, hexes) && data.elevation > 0.5
        );
      } else if (hint.difficulty === 'hard') {
        hex = findBestPlacement(
          hexes,
          'encounter',
          placements,
          mapBounds,
          rng,
          (h) => isDefensiblePosition(h, hexes) || isChokepoint(h, hexes)
        );
      } else {
        hex = findBestPlacement(
          hexes,
          'encounter',
          placements,
          mapBounds,
          rng
        );
      }

      if (hex) {
        const isAmbush = rng.next() < 0.3 && isHiddenPosition(hex, hexes);
        
        placements.encounters.push({
          hex,
          difficulty: hint.difficulty,
          monsterType: hint.suggestedMonsterType,
          isAmbush
        });
      }
    }
  }

  const additionalEncounters = Math.max(0, baseEncounterCount - placements.encounters.length);
  for (let i = 0; i < additionalEncounters; i++) {
    const hex = findBestPlacement(hexes, 'encounter', placements, mapBounds, rng);
    if (hex) {
      const difficulties: Array<'easy' | 'medium' | 'hard'> = ['easy', 'easy', 'medium', 'medium', 'hard'];
      const difficulty = difficulties[rng.nextInt(0, difficulties.length - 1)];
      
      placements.encounters.push({
        hex,
        difficulty,
        isAmbush: rng.next() < 0.2 && isHiddenPosition(hex, hexes)
      });
    }
  }
}

function placeFeatures(
  hexes: Map<string, HexData>,
  requirements: QuestMapRequirements,
  placements: MapPlacements,
  mapBounds: { width: number; height: number },
  rng: SeededRNG
): void {
  for (const feature of requirements.requiredFeatures) {
    for (let i = 0; i < feature.count; i++) {
      let hex: { q: number; r: number } | null = null;
      let featureType = feature.type as PlacedFeature['type'];

      switch (feature.placement) {
        case 'entrance':
          hex = placements.portals.find(p => p.type === 'entrance')?.hex || null;
          if (hex) {
            const nearby = findBestPlacement(
              hexes,
              featureType === 'objective' ? 'objective' : 'treasure',
              placements,
              mapBounds,
              rng,
              (h) => hexDistance(h, hex!) <= 3
            );
            hex = nearby || hex;
          }
          break;

        case 'center':
          hex = findBestPlacement(
            hexes,
            featureType === 'objective' ? 'objective' : 'treasure',
            placements,
            mapBounds,
            rng,
            (h) => hexDistance(h, getMapCenter(mapBounds)) <= 5
          );
          break;

        case 'edge':
          hex = findBestPlacement(
            hexes,
            featureType === 'objective' ? 'objective' : 'treasure',
            placements,
            mapBounds,
            rng,
            (h) => isEdgeHex(h, mapBounds)
          );
          break;

        case 'hidden':
          hex = findBestPlacement(
            hexes,
            'treasure',
            placements,
            mapBounds,
            rng,
            (h) => isHiddenPosition(h, hexes)
          );
          break;

        default:
          hex = findBestPlacement(
            hexes,
            featureType === 'objective' ? 'objective' : 
            featureType === 'shrine' ? 'shrine' : 
            featureType === 'campfire' ? 'campfire' : 
            featureType === 'trap' ? 'trap' : 'treasure',
            placements,
            mapBounds,
            rng
          );
      }

      if (hex) {
        const isHidden = feature.placement === 'hidden' || 
                         (rng.next() < 0.2 && isHiddenPosition(hex, hexes));

        const nearbyEncounter = placements.encounters.find(
          e => hexDistance(e.hex, hex!) <= 2
        );

        placements.features.push({
          hex,
          type: featureType,
          isHidden,
          guardedBy: nearbyEncounter ? nearbyEncounter.monsterType : undefined
        });

        if (nearbyEncounter && featureType === 'objective') {
          nearbyEncounter.guardingObjective = true;
        }
      }
    }
  }

  const hasShrine = requirements.requiredFeatures.some(f => f.type === 'shrine');
  if (!hasShrine) {
    const shrineHex = findBestPlacement(hexes, 'shrine', placements, mapBounds, rng);
    if (shrineHex) {
      placements.features.push({
        hex: shrineHex,
        type: 'shrine',
        isHidden: false
      });
    }
  }

  const hasCampfire = requirements.requiredFeatures.some(f => f.type === 'campfire');
  if (!hasCampfire && placements.trails.length > 0) {
    const campfireHex = findBestPlacement(hexes, 'campfire', placements, mapBounds, rng);
    if (campfireHex) {
      placements.features.push({
        hex: campfireHex,
        type: 'campfire',
        isHidden: false
      });
    }
  }

  const treasureCount = Math.min(2, Math.max(1, Math.floor((mapBounds.width * mapBounds.height) / 150)));
  for (let i = 0; i < treasureCount; i++) {
    const hex = findBestPlacement(hexes, 'treasure', placements, mapBounds, rng, 
      (candidateHex, data) => {
        if (!data.isWalkable) return false;
        const pathToChest = findPath(placements.playerSpawn, candidateHex, hexes, { avoidWater: true });
        return pathToChest.isValid;
      }
    );
    if (hex) {
      const nearbyEncounter = placements.encounters.find(
        e => hexDistance(e.hex, hex!) <= 3
      );

      placements.features.push({
        hex,
        type: 'chest',
        isHidden: rng.next() < 0.3,
        guardedBy: nearbyEncounter?.monsterType
      });
    }
  }

  if (requirements.hasBoss) {
    const trapCount = rng.nextInt(2, 4);
    for (let i = 0; i < trapCount; i++) {
      const hex = findBestPlacement(hexes, 'trap', placements, mapBounds, rng);
      if (hex) {
        placements.features.push({
          hex,
          type: 'trap',
          isHidden: true
        });
      }
    }
  }
}

function generateTrails(
  hexes: Map<string, HexData>,
  placements: MapPlacements,
  mapBounds: { width: number; height: number },
  rng: SeededRNG
): void {
  const keyPoints: Array<{ q: number; r: number }> = [
    placements.playerSpawn,
    ...placements.portals.map(p => p.hex),
    ...placements.features.filter(f => f.type === 'objective').map(f => f.hex),
    ...placements.encounters.filter(e => e.difficulty === 'boss').map(e => e.hex)
  ].filter(p => p);

  if (keyPoints.length < 2) return;

  for (let i = 0; i < keyPoints.length - 1; i++) {
    const start = keyPoints[i];
    const end = keyPoints[i + 1];

    const path = findPath(start, end, hexes, {
      avoidWater: true,
      preferLowElevation: true,
      terrainCostMultiplier: 1.0
    });

    if (path.isValid && path.hexes.length > 0) {
      placements.trails.push(path.hexes);
    }
  }

  if (placements.portals.length >= 2) {
    const entrance = placements.portals.find(p => p.type === 'entrance');
    const exit = placements.portals.find(p => p.type === 'exit');
    
    if (entrance && exit) {
      const mainPath = findPath(entrance.hex, exit.hex, hexes, {
        avoidWater: true,
        preferLowElevation: true
      });

      if (mainPath.isValid && !placements.trails.some(t => 
        t.length === mainPath.hexes.length && 
        t[0].q === mainPath.hexes[0].q && 
        t[0].r === mainPath.hexes[0].r
      )) {
        placements.trails.push(mainPath.hexes);
      }
    }
  }
}

export function generatePlacements(
  hexes: Map<string, HexData>,
  requirements: QuestMapRequirements,
  mapBounds: { width: number; height: number },
  seed: number
): MapPlacements {
  const rng = new SeededRNG(seed);

  const placements: MapPlacements = {
    playerSpawn: { q: 0, r: 0 },
    portals: [],
    encounters: [],
    features: [],
    trails: []
  };

  placePortals(hexes, placements, mapBounds, rng);

  if (!placements.playerSpawn || (placements.playerSpawn.q === 0 && placements.playerSpawn.r === 0)) {
    for (const [key, data] of hexes) {
      if (data.isWalkable && isEdgeHex(parseHexKey(key), mapBounds)) {
        placements.playerSpawn = parseHexKey(key);
        break;
      }
    }
  }

  generateTrails(hexes, placements, mapBounds, rng);

  const entrance = placements.portals.find(p => p.type === 'entrance');
  const exit = placements.portals.find(p => p.type === 'exit');
  if (entrance && exit) {
    const mainPath = findPath(entrance.hex, exit.hex, hexes, { avoidWater: true });
    if (mainPath.isValid && mainPath.hexes.length > 0) {
      const alreadyHasMainPath = placements.trails.some(trail => 
        trail.length > 0 && 
        trail[0].q === mainPath.hexes[0].q && 
        trail[0].r === mainPath.hexes[0].r
      );
      if (!alreadyHasMainPath) {
        placements.trails.unshift(mainPath.hexes);
      }
    }
  }

  placeFeatures(hexes, requirements, placements, mapBounds, rng);

  placeEncounters(hexes, requirements, placements, mapBounds, rng);

  for (const encounter of placements.encounters) {
    if (encounter.difficulty === 'boss') {
      const nearbyObjective = placements.features.find(
        f => f.type === 'objective' && hexDistance(f.hex, encounter.hex) <= 3
      );
      if (nearbyObjective) {
        encounter.guardingObjective = true;
      }
    }
  }

  return placements;
}

export function validatePlacements(
  placements: MapPlacements,
  hexes: Map<string, HexData>
): { isValid: boolean; issues: string[] } {
  const issues: string[] = [];

  if (!placements.playerSpawn) {
    issues.push('No player spawn point defined');
  } else {
    const spawnData = hexes.get(hexKey(placements.playerSpawn.q, placements.playerSpawn.r));
    if (!spawnData || !spawnData.isWalkable) {
      issues.push('Player spawn is on non-walkable terrain');
    }
  }

  const entrance = placements.portals.find(p => p.type === 'entrance');
  const exit = placements.portals.find(p => p.type === 'exit');
  
  if (!entrance) {
    issues.push('No entrance portal defined');
  }

  if (entrance && exit) {
    const path = findPath(entrance.hex, exit.hex, hexes, { avoidWater: true });
    if (!path.isValid) {
      issues.push('No valid path between entrance and exit');
    }
  }

  for (const encounter of placements.encounters) {
    const data = hexes.get(hexKey(encounter.hex.q, encounter.hex.r));
    if (!data || !data.isWalkable) {
      issues.push(`Encounter at (${encounter.hex.q}, ${encounter.hex.r}) is on non-walkable terrain`);
    }
  }

  for (const feature of placements.features) {
    const data = hexes.get(hexKey(feature.hex.q, feature.hex.r));
    if (!data || !data.isWalkable) {
      issues.push(`Feature ${feature.type} at (${feature.hex.q}, ${feature.hex.r}) is on non-walkable terrain`);
    }
  }

  return {
    isValid: issues.length === 0,
    issues
  };
}
