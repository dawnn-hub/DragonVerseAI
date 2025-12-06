export interface TradeZoneData {
  name: string;
  description: string;
  gridSize: number;
  campHexQ: number;
  campHexR: number;
}

export interface TradeRegionData {
  slug: string;
  name: string;
  description: string;
  biome: string;
  color: string;
  levelRange: string;
  primaryMaterials: string[];
  hexCoords: Array<{ q: number; r: number; terrain?: string; specialFeature?: string }>;
}

export const BUNNY_BERRY_HILLS: TradeZoneData = {
  name: "Bunny Berry Hills",
  description: "A vast, idyllic yet adventurous farming zone spanning roughly 10x10 miles of rolling hills, lush meadows, dense thickets, and hidden grottos. The terrain is themed around playful, berry-laden landscapes teeming with rabbit-like creatures.",
  gridSize: 10,
  campHexQ: 5,
  campHexR: 5,
};

export const BUNNY_BERRY_REGIONS: TradeRegionData[] = [
  {
    slug: "berry-meadows",
    name: "Berry Meadows",
    description: "Endless berry bushes, bunny burrows, wildflowers. The hills are dotted with berry bushes that yield sweet, magical fruits—some granting minor buffs like temporary hit points or resistance to poison when consumed raw.",
    biome: "meadow",
    color: "#7cb342",
    levelRange: "1-5",
    primaryMaterials: ["berries", "herbs", "dyes", "honey", "wildflowers"],
    hexCoords: [
      { q: 4, r: 1 }, { q: 5, r: 1 }, { q: 6, r: 1 },
      { q: 3, r: 2 }, { q: 4, r: 2 }, { q: 5, r: 2 }, { q: 6, r: 2 }, { q: 7, r: 2 },
      { q: 3, r: 3 }, { q: 4, r: 3 }, { q: 5, r: 3 }, { q: 6, r: 3 }, { q: 7, r: 3 },
    ],
  },
  {
    slug: "bunny-warrens",
    name: "Bunny Warrens",
    description: "Underground dens, traps, fungal groves. A network of burrows and tunnels where bunnies make their homes, rich with pelts, bones, and rare mushrooms.",
    biome: "underground",
    color: "#8d6e63",
    levelRange: "1-5",
    primaryMaterials: ["pelts", "bones", "mushrooms", "eggs", "burrow-fiber"],
    hexCoords: [
      { q: 7, r: 3 }, { q: 8, r: 3 },
      { q: 7, r: 4 }, { q: 8, r: 4 }, { q: 9, r: 4 },
      { q: 7, r: 5 }, { q: 8, r: 5 }, { q: 9, r: 5 },
      { q: 7, r: 6 }, { q: 8, r: 6 }, { q: 9, r: 6 },
      { q: 8, r: 7 }, { q: 9, r: 7 },
    ],
  },
  {
    slug: "timber-thickets",
    name: "Timber Thickets",
    description: "Dense forests with ancient trees, thick underbrush, and vine overgrowth. Prime source of wood, bark, and resins for crafting.",
    biome: "forest",
    color: "#2e7d32",
    levelRange: "2-6",
    primaryMaterials: ["logs", "bark", "resins", "vines", "nuts"],
    hexCoords: [
      { q: 1, r: 3 }, { q: 2, r: 3 },
      { q: 1, r: 4 }, { q: 2, r: 4 }, { q: 3, r: 4 },
      { q: 1, r: 5 }, { q: 2, r: 5 }, { q: 3, r: 5 },
      { q: 1, r: 6 }, { q: 2, r: 6 }, { q: 3, r: 6 },
      { q: 1, r: 7 }, { q: 2, r: 7 },
    ],
  },
  {
    slug: "crystal-caves",
    name: "Crystal Caves",
    description: "Underground caverns with glittering crystal formations, mineral deposits, and echoing chambers. Rich in ores, gems, and prismatic shards.",
    biome: "cave",
    color: "#5c6bc0",
    levelRange: "3-8",
    primaryMaterials: ["ore", "gems", "crystals", "stone", "prismatic-shards"],
    hexCoords: [
      { q: 4, r: 7 }, { q: 5, r: 7 }, { q: 6, r: 7 },
      { q: 3, r: 8 }, { q: 4, r: 8 }, { q: 5, r: 8 }, { q: 6, r: 8 }, { q: 7, r: 8 },
      { q: 4, r: 9 }, { q: 5, r: 9 }, { q: 6, r: 9 },
      { q: 5, r: 10 },
    ],
  },
  {
    slug: "pottery-pits",
    name: "Pottery Pits",
    description: "Muddy valleys with clay deposits, colorful pigments, and river reeds. Perfect for potters, painters, and calligraphers.",
    biome: "wetland",
    color: "#a1887f",
    levelRange: "1-4",
    primaryMaterials: ["clay", "pigments", "reeds", "fossils", "volcanic-ash"],
    hexCoords: [
      { q: 6, r: 6 }, { q: 7, r: 7 },
      { q: 5, r: 6 },
      { q: 6, r: 5 },
    ],
  },
  {
    slug: "forge-foothills",
    name: "Forge Foothills",
    description: "Rocky slopes with geothermal vents, metal ore deposits, and sulfurous fumes. The smith's paradise.",
    biome: "volcanic",
    color: "#d84315",
    levelRange: "4-9",
    primaryMaterials: ["metal-ore", "coal", "sulfur", "lava-rocks", "dragonfire-ore"],
    hexCoords: [
      { q: 1, r: 8 }, { q: 2, r: 8 }, { q: 3, r: 9 },
      { q: 1, r: 9 }, { q: 2, r: 9 },
      { q: 1, r: 10 }, { q: 2, r: 10 },
    ],
  },
  {
    slug: "weavers-weald",
    name: "Weaver's Weald",
    description: "Enchanted woods with silk-spinning spiders, dye plants, and magical vines. Fibers and threads of exceptional quality.",
    biome: "enchanted-forest",
    color: "#ab47bc",
    levelRange: "2-7",
    primaryMaterials: ["fibers", "silk", "dye-plants", "enchanted-vines"],
    hexCoords: [
      { q: 8, r: 1 }, { q: 9, r: 1 },
      { q: 8, r: 2 }, { q: 9, r: 2 }, { q: 10, r: 2 },
      { q: 9, r: 3 }, { q: 10, r: 3 },
    ],
  },
  {
    slug: "tinkers-tarns",
    name: "Tinker's Tarns",
    description: "Lakeside ruins with sunken relics, mechanical scraps, and glass sand beaches. A treasure trove for tinkers and glassblowers.",
    biome: "lakeside",
    color: "#0288d1",
    levelRange: "3-8",
    primaryMaterials: ["scraps", "glass-sand", "fish-scales", "aquatic-herbs", "sunken-relics"],
    hexCoords: [
      { q: 8, r: 8 }, { q: 9, r: 8 }, { q: 10, r: 8 },
      { q: 9, r: 9 }, { q: 10, r: 9 },
      { q: 10, r: 10 },
    ],
  },
];

export function generateHexGrid(size: number = 10): Array<{ q: number; r: number }> {
  const hexes: Array<{ q: number; r: number }> = [];
  for (let q = 1; q <= size; q++) {
    for (let r = 1; r <= size; r++) {
      hexes.push({ q, r });
    }
  }
  return hexes;
}

export function getRegionForHex(q: number, r: number): TradeRegionData | undefined {
  for (const region of BUNNY_BERRY_REGIONS) {
    if (region.hexCoords.some(coord => coord.q === q && coord.r === r)) {
      return region;
    }
  }
  return undefined;
}

export function isCampHex(q: number, r: number): boolean {
  return q === BUNNY_BERRY_HILLS.campHexQ && r === BUNNY_BERRY_HILLS.campHexR;
}
