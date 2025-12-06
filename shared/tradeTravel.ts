export interface TravelResult {
  hoursElapsed: number;
  encounterCheck: boolean;
  encounterRoll: number;
  difficultTerrain: boolean;
  hazardWarning?: string;
}

export interface HexCoordinates {
  q: number;
  r: number;
  regionSlug: string;
  isCenter: boolean;
  isBossLair: boolean;
  borderBleedRegions: string[];
}

export const TRAVEL_SPEEDS = {
  walking: 1,
  mounted: 0.5,
  flying: 0.25,
  difficult_walking: 2,
  difficult_mounted: 1,
} as const;

export const REGION_HEX_MAP: Record<string, { hexes: string[]; difficultTerrain: boolean }> = {
  "berry-burrows": {
    hexes: ["5E"],
    difficultTerrain: false
  },
  "berry-meadows": {
    hexes: ["1B", "1C", "1D", "1E", "1F", "1G", "1H", "2C", "2D", "2E", "2F", "2G", "3D", "3E", "3F"],
    difficultTerrain: false
  },
  "bunny-warrens": {
    hexes: ["4H", "4I", "4J", "5H", "5I", "5J", "6H", "6I", "6J", "7H", "7I", "7J"],
    difficultTerrain: true
  },
  "timber-thickets": {
    hexes: ["4A", "4B", "4C", "4D", "5A", "5B", "5C", "5D", "6A", "6B", "6C", "6D", "7A", "7B", "7C", "7D"],
    difficultTerrain: true
  },
  "crystal-caves": {
    hexes: ["8D", "8E", "8F", "8G", "8H", "9D", "9E", "9F", "9G", "9H", "10D", "10E", "10F", "10G", "10H"],
    difficultTerrain: true
  },
  "pottery-pits": {
    hexes: ["7G", "7H", "7I", "7J", "8G", "8H", "8I", "8J", "9G", "9H", "9I", "9J", "10G", "10H", "10I", "10J"],
    difficultTerrain: true
  },
  "forge-foothills": {
    hexes: ["7A", "7B", "7C", "7D", "8A", "8B", "8C", "8D", "9A", "9B", "9C", "9D", "10A", "10B", "10C", "10D"],
    difficultTerrain: true
  },
  "weavers-weald": {
    hexes: ["1G", "1H", "1I", "1J", "2G", "2H", "2I", "2J", "3G", "3H", "3I", "3J", "4G", "4H", "4I", "4J"],
    difficultTerrain: false
  },
  "tinkers-tarns": {
    hexes: ["1A", "1B", "1C", "1D", "2A", "2B", "2C", "2D", "3A", "3B", "3C", "3D", "4A", "4B", "4C", "4D"],
    difficultTerrain: true
  }
};

export const BORDER_BLEED_CHANCE = 0.10;

export function getRegionForHexCoord(hexCoord: string): string {
  for (const [region, data] of Object.entries(REGION_HEX_MAP)) {
    if (data.hexes.includes(hexCoord)) {
      return region;
    }
  }
  return "berry-meadows";
}

export function getBorderBleedRegions(q: number, r: number): string[] {
  const neighbors = getHexNeighbors(q, r);
  const currentRegion = getRegionForQR(q, r);
  const adjacentRegions: Set<string> = new Set();
  
  for (const neighbor of neighbors) {
    const neighborRegion = getRegionForQR(neighbor.q, neighbor.r);
    if (neighborRegion !== currentRegion) {
      adjacentRegions.add(neighborRegion);
    }
  }
  
  return Array.from(adjacentRegions);
}

export function getHexNeighbors(q: number, r: number): { q: number; r: number }[] {
  const evenRowOffsets = [
    { q: 0, r: -1 }, { q: 1, r: -1 },
    { q: -1, r: 0 }, { q: 1, r: 0 },
    { q: 0, r: 1 }, { q: 1, r: 1 }
  ];
  const oddRowOffsets = [
    { q: -1, r: -1 }, { q: 0, r: -1 },
    { q: -1, r: 0 }, { q: 1, r: 0 },
    { q: -1, r: 1 }, { q: 0, r: 1 }
  ];
  
  const offsets = r % 2 === 0 ? evenRowOffsets : oddRowOffsets;
  return offsets.map(o => ({ q: q + o.q, r: r + o.r })).filter(n => n.q >= 0 && n.q < 10 && n.r >= 0 && n.r < 10);
}

export function getRegionForQR(q: number, r: number): string {
  const row = r + 1;
  const col = String.fromCharCode(65 + q);
  const hexCoord = `${row}${col}`;
  return getRegionForHexCoord(hexCoord);
}

export function calculateTravelTime(
  fromQ: number, fromR: number,
  toQ: number, toR: number,
  travelMode: keyof typeof TRAVEL_SPEEDS = "walking"
): TravelResult {
  const toRegion = getRegionForQR(toQ, toR);
  const regionData = REGION_HEX_MAP[toRegion];
  const isDifficult = regionData?.difficultTerrain || false;
  
  let baseSpeed = TRAVEL_SPEEDS[travelMode];
  if (isDifficult && (travelMode === "walking" || travelMode === "mounted")) {
    baseSpeed = travelMode === "walking" ? TRAVEL_SPEEDS.difficult_walking : TRAVEL_SPEEDS.difficult_mounted;
  }
  
  const encounterRoll = Math.floor(Math.random() * 20) + 1;
  const encounterCheck = encounterRoll >= 15;
  
  return {
    hoursElapsed: baseSpeed,
    encounterCheck,
    encounterRoll,
    difficultTerrain: isDifficult,
    hazardWarning: isDifficult ? `Difficult terrain in ${toRegion}` : undefined
  };
}

export function checkForBorderBleedMaterial(q: number, r: number): { hasBleed: boolean; bleedRegion: string | null } {
  const borderRegions = getBorderBleedRegions(q, r);
  if (borderRegions.length === 0) {
    return { hasBleed: false, bleedRegion: null };
  }
  
  if (Math.random() < BORDER_BLEED_CHANCE) {
    const randomRegion = borderRegions[Math.floor(Math.random() * borderRegions.length)];
    return { hasBleed: true, bleedRegion: randomRegion };
  }
  
  return { hasBleed: false, bleedRegion: null };
}

export const NODE_SPAWN_MECHANICS = {
  dawnSpawnChance: { min: 4, max: 6, nodeCount: "1d4" },
  sustainabilityThreshold: 0.20,
  blightDurationDays: { min: 1, max: 6 },
  sustainableBonusYield: 1,
} as const;

export function rollDawnNodeSpawn(): { spawns: boolean; nodeCount: number } {
  const roll = Math.floor(Math.random() * 6) + 1;
  if (roll >= NODE_SPAWN_MECHANICS.dawnSpawnChance.min) {
    const nodeCount = Math.floor(Math.random() * 4) + 1;
    return { spawns: true, nodeCount };
  }
  return { spawns: false, nodeCount: 0 };
}

export function checkSustainability(nodesRemaining: number, totalNodes: number): "sustainable" | "depleted" | "normal" {
  if (nodesRemaining === 0) return "depleted";
  const ratio = nodesRemaining / totalNodes;
  if (ratio >= NODE_SPAWN_MECHANICS.sustainabilityThreshold) return "sustainable";
  return "depleted";
}
