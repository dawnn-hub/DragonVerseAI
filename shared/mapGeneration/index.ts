/**
 * Procedural Map Generation System - Main Integration Module
 * 
 * This module ties together all map generation components into a unified API
 * for creating complete procedural hex-based maps from quest descriptions.
 * 
 * Generation Pipeline:
 * 1. Parse quest text for terrain/encounter requirements
 * 2. Generate noise layers (elevation, moisture, temperature)
 * 3. Classify terrain for each hex using Whittaker-inspired biome logic
 * 4. Apply biome bias toward quest requirements
 * 5. Generate intelligent placements (encounters, portals, features)
 * 6. Create connecting trails between key locations
 * 7. Compute visual transitions and decorations
 */

export * from './noiseEngine';
export * from './biomeClassifier';
export * from './questParser';
export * from './pathfinding';
export * from './placementEngine';
export * from './terrainTransitions';

import { BiomeType, HexCell, MapZone, ObjectType, PointOfInterestType } from '../mapEngine';
import { SimplexNoise, generateElevationLayer, generateMoistureLayer, generateTemperatureLayer } from './noiseEngine';
import { classifyTerrain, TerrainClassification } from './biomeClassifier';
import { parseQuestForMapGeneration, QuestMapRequirements } from './questParser';
import { hexKey, parseHexKey, HexData } from './pathfinding';
import { generatePlacements, validatePlacements, MapPlacements, PlacedEncounter, PlacedFeature, PlacedPortal } from './placementEngine';
import { computeTransitions, HexVisualData } from './terrainTransitions';

export interface ProceduralMapConfig {
  width: number;
  height: number;
  seed?: number;
  questTitle?: string;
  questDescription?: string;
  questZones?: Array<{ name: string; description: string }>;
  forceBiome?: BiomeType;
  noiseScale?: number;
  encounterDensity?: 'sparse' | 'normal' | 'dense';
}

export interface GeneratedMap {
  hexes: Map<string, HexCell>;
  placements: MapPlacements;
  visuals: Map<string, HexVisualData>;
  metadata: {
    seed: number;
    primaryBiome: BiomeType;
    requirements: QuestMapRequirements;
    bounds: { width: number; height: number };
  };
}

export const MAP_PRESETS: Record<string, Partial<ProceduralMapConfig>> = {
  small_encounter: {
    width: 30,
    height: 24,
    encounterDensity: 'sparse'
  },
  standard_exploration: {
    width: 80,
    height: 60,
    encounterDensity: 'normal'
  },
  large_dungeon: {
    width: 120,
    height: 90,
    encounterDensity: 'dense'
  },
  epic_quest: {
    width: 150,
    height: 120,
    encounterDensity: 'normal'
  },
  massive_wilderness: {
    width: 200,
    height: 150,
    encounterDensity: 'normal'
  }
};

function getDefaultRequirements(biome: BiomeType): QuestMapRequirements {
  return {
    primaryBiome: biome,
    secondaryBiomes: [],
    requiredFeatures: [
      { type: 'portal', count: 2, placement: 'entrance' }
    ],
    expectedEncounters: [
      { difficulty: 'medium', count: 2 }
    ],
    environmentalHazards: [],
    hasWater: false,
    hasIndoors: biome === 'cave' || biome === 'dungeon',
    hasBoss: false,
    suggestedMapSize: 'medium'
  };
}

function adjustRequirementsForDensity(
  requirements: QuestMapRequirements,
  density: 'sparse' | 'normal' | 'dense',
  mapSize: { width: number; height: number }
): QuestMapRequirements {
  const baseMultiplier = density === 'sparse' ? 0.5 : density === 'dense' ? 1.5 : 1.0;
  const mapArea = mapSize.width * mapSize.height;
  const baseArea = 40 * 30;
  const areaScaling = Math.sqrt(mapArea / baseArea);
  const multiplier = baseMultiplier * areaScaling;
  
  return {
    ...requirements,
    expectedEncounters: requirements.expectedEncounters.map(e => ({
      ...e,
      count: Math.max(1, Math.round(e.count * multiplier))
    })),
    requiredFeatures: requirements.requiredFeatures.map(f => ({
      ...f,
      count: Math.max(1, Math.round(f.count * multiplier * (density === 'dense' ? 1.2 : 1)))
    }))
  };
}

/**
 * Generates hex coordinates for a rectangular grid using axial coordinates.
 * Uses "odd-r" offset layout where odd rows are shifted to maintain a rectangular appearance.
 * This matches mapEngine's hex grid layout expectations.
 * 
 * In axial coordinates, a rectangular visual grid requires offsetting q by floor(r/2).
 * This ensures the hexes align properly when rendered using hexToPixel conversion.
 */
function generateHexCoordinates(width: number, height: number): Array<{ q: number; r: number }> {
  const hexes: Array<{ q: number; r: number }> = [];
  for (let r = 0; r < height; r++) {
    const rOffset = Math.floor(r / 2);
    for (let col = 0; col < width; col++) {
      const q = col - rOffset;
      hexes.push({ q, r });
    }
  }
  return hexes;
}

function classificationToHexCell(
  q: number,
  r: number,
  classification: TerrainClassification
): HexCell {
  return {
    q,
    r,
    terrain: classification.terrain,
    biome: classification.biome,
    object: classification.object,
    elevation: classification.elevation,
    isWalkable: classification.isWalkable,
    isRoad: false,
    isWater: classification.terrain === 'water' || classification.terrain === 'deep_water',
    movementCost: classification.movementCost,
    visibilityModifier: 0,
    revealed: false,
    visited: false
  };
}

function hexCellToHexData(cell: HexCell): HexData {
  return {
    movementCost: cell.movementCost,
    isWalkable: cell.isWalkable,
    elevation: cell.elevation,
    isWater: cell.isWater
  };
}

function applyPlacementsToHexes(
  hexes: Map<string, HexCell>,
  placements: MapPlacements
): void {
  if (placements.playerSpawn) {
    const key = hexKey(placements.playerSpawn.q, placements.playerSpawn.r);
    const cell = hexes.get(key);
    if (cell) {
      cell.spawnPoint = 'player';
    }
  }

  for (const portal of placements.portals) {
    const key = hexKey(portal.hex.q, portal.hex.r);
    const cell = hexes.get(key);
    if (cell) {
      if (portal.type === 'entrance') {
        cell.pointOfInterest = 'entrance';
      } else if (portal.type === 'exit') {
        cell.pointOfInterest = 'exit';
      }
      cell.object = 'portal';
    }
  }

  for (const feature of placements.features) {
    const key = hexKey(feature.hex.q, feature.hex.r);
    const cell = hexes.get(key);
    if (cell) {
      switch (feature.type) {
        case 'chest':
          cell.object = 'chest';
          cell.pointOfInterest = 'treasure';
          break;
        case 'shrine':
          cell.object = 'shrine';
          cell.pointOfInterest = 'rest_point';
          break;
        case 'altar':
          cell.object = 'altar';
          cell.pointOfInterest = 'puzzle';
          break;
        case 'campfire':
          cell.object = 'campfire';
          cell.pointOfInterest = 'camp';
          break;
        case 'objective':
          cell.pointOfInterest = 'quest_giver';
          break;
        case 'trap':
          cell.pointOfInterest = 'trap';
          break;
        case 'secret':
          cell.pointOfInterest = 'secret';
          break;
      }
    }
  }

  for (const encounter of placements.encounters) {
    const key = hexKey(encounter.hex.q, encounter.hex.r);
    const cell = hexes.get(key);
    if (cell) {
      if (encounter.difficulty === 'boss') {
        cell.spawnPoint = 'boss';
        cell.pointOfInterest = 'boss_spawn';
      } else {
        cell.spawnPoint = 'enemy';
      }
    }
  }

  for (const trail of placements.trails) {
    for (const pos of trail) {
      const key = hexKey(pos.q, pos.r);
      const cell = hexes.get(key);
      if (cell && cell.isWalkable && !cell.pointOfInterest) {
        cell.isRoad = true;
        cell.movementCost = Math.max(0.7, cell.movementCost * 0.7);
      }
    }
  }
}

export function generateProceduralMap(config: ProceduralMapConfig): GeneratedMap {
  const {
    width,
    height,
    seed = Date.now(),
    questTitle = '',
    questDescription = '',
    questZones,
    forceBiome,
    noiseScale = 0.08,
    encounterDensity = 'normal'
  } = config;

  let requirements: QuestMapRequirements;
  if (questTitle || questDescription) {
    requirements = parseQuestForMapGeneration(questTitle, questDescription, questZones);
  } else {
    requirements = getDefaultRequirements(forceBiome ?? 'plains');
  }

  if (forceBiome) {
    requirements = { ...requirements, primaryBiome: forceBiome };
  }

  requirements = adjustRequirementsForDensity(requirements, encounterDensity, { width, height });

  const hexCoords = generateHexCoordinates(width, height);

  const elevationLayer = generateElevationLayer(hexCoords, noiseScale, seed);
  const moistureLayer = generateMoistureLayer(hexCoords, noiseScale, seed);
  const temperatureLayer = generateTemperatureLayer(hexCoords, noiseScale, seed, elevationLayer);

  const hexes = new Map<string, HexCell>();
  const hexDataMap = new Map<string, HexData>();

  for (const { q, r } of hexCoords) {
    const key = hexKey(q, r);
    const elevation = elevationLayer.get(key) ?? 0.5;
    const moisture = moistureLayer.get(key) ?? 0.5;
    const temperature = temperatureLayer.get(key) ?? 0.5;

    const cellSeed = seed + q * 1000 + r;
    const classification = classifyTerrain(
      elevation,
      moisture,
      temperature,
      requirements.primaryBiome,
      cellSeed
    );

    const cell = classificationToHexCell(q, r, classification);
    hexes.set(key, cell);
    hexDataMap.set(key, hexCellToHexData(cell));
  }

  const mapBounds = { width, height };
  
  let placements = generatePlacements(hexDataMap, requirements, mapBounds, seed);
  let validation = validatePlacements(placements, hexDataMap);
  
  let regenerationAttempts = 0;
  const maxRegenerationAttempts = 3;
  
  while (!validation.isValid && regenerationAttempts < maxRegenerationAttempts) {
    regenerationAttempts++;
    const newSeed = seed + regenerationAttempts * 12345;
    placements = generatePlacements(hexDataMap, requirements, mapBounds, newSeed);
    validation = validatePlacements(placements, hexDataMap);
  }

  applyPlacementsToHexes(hexes, placements);

  const visuals = computeTransitions(hexes, elevationLayer);

  return {
    hexes,
    placements,
    visuals,
    metadata: {
      seed,
      primaryBiome: requirements.primaryBiome,
      requirements,
      bounds: { width, height }
    }
  };
}

export function generateFromPreset(
  presetName: keyof typeof MAP_PRESETS,
  overrides?: Partial<ProceduralMapConfig>
): GeneratedMap {
  const preset = MAP_PRESETS[presetName];
  if (!preset) {
    throw new Error(`Unknown map preset: ${presetName}`);
  }

  const config: ProceduralMapConfig = {
    width: preset.width ?? 25,
    height: preset.height ?? 20,
    ...preset,
    ...overrides
  };

  return generateProceduralMap(config);
}

function encounterDifficultyToLevel(difficulty: 'easy' | 'medium' | 'hard' | 'boss'): number {
  switch (difficulty) {
    case 'easy': return 1;
    case 'medium': return 3;
    case 'hard': return 5;
    case 'boss': return 7;
    default: return 3;
  }
}

function getEncounterTableFromPlacements(placements: MapPlacements): string[] {
  const table: string[] = [];
  
  for (const encounter of placements.encounters) {
    if (encounter.monsterType) {
      table.push(encounter.monsterType);
    } else {
      switch (encounter.difficulty) {
        case 'easy':
          table.push('goblin', 'kobold', 'wolf');
          break;
        case 'medium':
          table.push('orc', 'skeleton', 'giant_spider');
          break;
        case 'hard':
          table.push('troll', 'wight', 'owlbear');
          break;
        case 'boss':
          table.push('boss_creature');
          break;
      }
    }
  }

  return [...new Set(table)];
}

function featureToPointOfInterest(feature: PlacedFeature): PointOfInterestType {
  switch (feature.type) {
    case 'chest': return 'treasure';
    case 'shrine': return 'rest_point';
    case 'altar': return 'puzzle';
    case 'campfire': return 'camp';
    case 'objective': return 'quest_giver';
    case 'trap': return 'trap';
    case 'secret': return 'secret';
    default: return 'waypoint';
  }
}

export function convertToMapZone(
  generatedMap: GeneratedMap,
  options?: {
    id?: string;
    name?: string;
    description?: string;
    minLevel?: number;
    maxLevel?: number;
  }
): MapZone {
  const { hexes, placements, metadata } = generatedMap;
  const zoneId = options?.id ?? `zone_${metadata.seed}`;

  const entrances: Array<{ q: number; r: number; fromZone?: string; portalId?: string }> = [];
  const exits: Array<{ q: number; r: number; toZone?: string; portalId?: string }> = [];
  const pointsOfInterest: Array<{ q: number; r: number; type: PointOfInterestType }> = [];

  const portals: import('../mapEngine').PortalData[] = placements.portals.map((p, idx) => {
    const portalId = `portal_${zoneId}_${idx}`;
    const portalType: 'entrance' | 'exit' | 'bidirectional' = 
      p.type === 'entrance' ? 'entrance' : 
      p.type === 'exit' ? 'exit' : 'bidirectional';
    
    if (p.type === 'entrance') {
      entrances.push({
        q: p.hex.q,
        r: p.hex.r,
        fromZone: p.destination,
        portalId
      });
      pointsOfInterest.push({
        q: p.hex.q,
        r: p.hex.r,
        type: 'entrance'
      });
    } else if (p.type === 'exit') {
      exits.push({
        q: p.hex.q,
        r: p.hex.r,
        toZone: p.destination,
        portalId
      });
      pointsOfInterest.push({
        q: p.hex.q,
        r: p.hex.r,
        type: 'exit'
      });
    } else {
      entrances.push({
        q: p.hex.q,
        r: p.hex.r,
        fromZone: p.destination,
        portalId
      });
      exits.push({
        q: p.hex.q,
        r: p.hex.r,
        toZone: p.destination,
        portalId
      });
      pointsOfInterest.push({
        q: p.hex.q,
        r: p.hex.r,
        type: 'waypoint'
      });
    }

    return {
      id: portalId,
      type: portalType,
      position: { q: p.hex.q, r: p.hex.r },
      targetZoneId: p.destination ?? '',
      visualStyle: metadata.primaryBiome
    };
  });

  for (const feature of placements.features) {
    pointsOfInterest.push({
      q: feature.hex.q,
      r: feature.hex.r,
      type: featureToPointOfInterest(feature)
    });
  }

  for (const encounter of placements.encounters) {
    if (encounter.difficulty === 'boss') {
      pointsOfInterest.push({
        q: encounter.hex.q,
        r: encounter.hex.r,
        type: 'boss_spawn'
      });
    }
  }

  const encounterTable = getEncounterTableFromPlacements(placements);

  const bossEncounter = placements.encounters.find(e => e.difficulty === 'boss');
  const hasBoss = !!bossEncounter;

  const maxEncounterDifficulty = Math.max(
    ...placements.encounters.map(e => encounterDifficultyToLevel(e.difficulty)),
    1
  );

  const encounterSockets = placements.encounters.map((e, idx) => ({
    id: `encounter_${idx}`,
    hexPosition: { q: e.hex.q, r: e.hex.r },
    progressionOrder: idx,
    triggerRadius: e.difficulty === 'boss' ? 3 : 2,
    difficulty: e.difficulty
  }));

  const walkableHexKeys: string[] = [];
  for (const [key, cell] of hexes) {
    if (cell.isWalkable) {
      walkableHexKeys.push(key);
    }
  }

  const entranceToExitPath: Array<{ q: number; r: number }> = [];
  if (placements.trails.length > 0) {
    entranceToExitPath.push(...placements.trails[0]);
  }

  const navigationMesh = {
    walkableHexKeys,
    pathCache: new Map<string, Array<{ q: number; r: number }>>(),
    entranceToExitPath
  };

  return {
    id: zoneId,
    name: options?.name ?? `Generated ${metadata.primaryBiome} Zone`,
    description: options?.description ?? `A procedurally generated ${metadata.primaryBiome} area`,
    biome: metadata.primaryBiome,
    width: metadata.bounds.width,
    height: metadata.bounds.height,
    hexes,
    entrances,
    exits,
    pointsOfInterest,
    encounterTable,
    bossEncounter: bossEncounter?.monsterType,
    minLevel: options?.minLevel ?? 1,
    maxLevel: options?.maxLevel ?? maxEncounterDifficulty + 2,
    portals,
    lightingZones: [],
    bossArena: hasBoss && bossEncounter ? {
      center: { q: bossEncounter.hex.q, r: bossEncounter.hex.r },
      radius: 3,
      shape: 'circle',
      featureHexes: []
    } : undefined,
    navigationMesh,
    encounterSockets,
    isBossZone: hasBoss
  };
}

export function createQuickMap(
  biome: BiomeType,
  size: 'small' | 'medium' | 'large' = 'medium',
  options?: {
    seed?: number;
    encounterDensity?: 'sparse' | 'normal' | 'dense';
  }
): GeneratedMap {
  const sizeConfig = {
    small: { width: 15, height: 12 },
    medium: { width: 25, height: 20 },
    large: { width: 40, height: 30 }
  };

  return generateProceduralMap({
    ...sizeConfig[size],
    forceBiome: biome,
    seed: options?.seed,
    encounterDensity: options?.encounterDensity ?? 'normal'
  });
}

export function regenerateWithNewSeed(
  originalMap: GeneratedMap,
  newSeed?: number
): GeneratedMap {
  return generateProceduralMap({
    width: originalMap.metadata.bounds.width,
    height: originalMap.metadata.bounds.height,
    seed: newSeed ?? Date.now(),
    forceBiome: originalMap.metadata.primaryBiome,
    questTitle: '',
    questDescription: ''
  });
}
