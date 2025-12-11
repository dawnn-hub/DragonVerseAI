/**
 * Quest Text Analyzer for Map Generation
 * 
 * Extracts biome hints, expected encounters, and required map features
 * from quest descriptions to inform procedural map generation.
 */

import { BiomeType } from '../mapEngine';

export interface RequiredFeature {
  type: 'portal' | 'chest' | 'shrine' | 'altar' | 'campfire' | 'objective';
  count: number;
  placement: 'entrance' | 'center' | 'edge' | 'hidden' | 'any';
}

export interface EncounterHint {
  difficulty: 'easy' | 'medium' | 'hard' | 'boss';
  suggestedMonsterType?: string;
  count: number;
}

export interface QuestMapRequirements {
  primaryBiome: BiomeType;
  secondaryBiomes: BiomeType[];
  requiredFeatures: RequiredFeature[];
  expectedEncounters: EncounterHint[];
  environmentalHazards: string[];
  hasWater: boolean;
  hasIndoors: boolean;
  hasBoss: boolean;
  suggestedMapSize: 'small' | 'medium' | 'large';
}

/**
 * Keyword mappings for biome detection
 */
const BIOME_KEYWORDS: Record<BiomeType, string[]> = {
  forest: ['forest', 'woods', 'trees', 'grove', 'woodland', 'thicket', 'glade', 'copse'],
  dense_forest: ['dark forest', 'ancient forest', 'deep woods', 'old growth', 'primeval'],
  mountain: ['mountain', 'peak', 'cliff', 'heights', 'summit', 'ridge', 'alpine', 'highlands'],
  swamp: ['swamp', 'marsh', 'bog', 'wetland', 'mire', 'fen', 'bayou', 'murky'],
  cave: ['cave', 'cavern', 'underground', 'depths', 'grotto', 'tunnel', 'subterranean'],
  dungeon: ['dungeon', 'crypt', 'tomb', 'castle', 'fortress', 'keep', 'vault', 'prison', 'catacomb'],
  ruins: ['ruins', 'ancient', 'temple', 'forgotten', 'crumbling', 'abandoned', 'relic'],
  coast: ['coast', 'beach', 'shore', 'sea', 'ocean', 'bay', 'cove', 'harbor', 'port'],
  river: ['river', 'stream', 'creek', 'waterfall', 'rapids', 'ford', 'crossing'],
  plains: ['plains', 'grassland', 'meadow', 'field', 'prairie', 'steppe', 'desert', 'sand', 'dunes'],
  village: ['village', 'town', 'settlement', 'hamlet', 'outpost', 'camp'],
  road: ['road', 'path', 'trail', 'highway', 'route', 'passage']
};

/**
 * Monster type keywords for encounter detection
 */
const MONSTER_TYPE_KEYWORDS: Record<string, string[]> = {
  dragon: ['dragon', 'wyrm', 'drake', 'wyvern', 'serpent'],
  undead: ['undead', 'skeleton', 'zombie', 'ghost', 'wraith', 'specter', 'lich', 'vampire', 'ghoul', 'wight', 'necromancer', 'risen'],
  goblinoid: ['goblin', 'orc', 'kobold', 'hobgoblin', 'bugbear', 'gnoll'],
  beast: ['beast', 'wolf', 'bear', 'spider', 'boar', 'lion', 'tiger', 'serpent', 'snake', 'rat', 'bat', 'owl'],
  humanoid: ['bandit', 'thief', 'cultist', 'pirate', 'assassin', 'mercenary', 'brigand', 'raider', 'thug'],
  elemental: ['elemental', 'fire', 'water', 'earth', 'air', 'lightning', 'ice', 'frost'],
  demon: ['demon', 'devil', 'fiend', 'imp', 'hellspawn', 'infernal'],
  giant: ['giant', 'ogre', 'troll', 'cyclops', 'titan', 'colossus'],
  fey: ['fey', 'fairy', 'sprite', 'pixie', 'dryad', 'nymph', 'satyr'],
  construct: ['construct', 'golem', 'automaton', 'animated', 'clockwork']
};

/**
 * Feature keywords for map element detection
 */
const FEATURE_KEYWORDS: Record<RequiredFeature['type'], string[]> = {
  chest: ['treasure', 'gold', 'loot', 'hoard', 'riches', 'chest', 'cache', 'stash'],
  shrine: ['shrine', 'holy', 'blessed', 'sacred', 'divine', 'prayer'],
  altar: ['altar', 'sacrifice', 'ritual', 'ceremonial', 'offering'],
  objective: ['artifact', 'relic', 'item', 'mcguffin', 'orb', 'amulet', 'crystal', 'stone', 'key', 'scroll', 'tome'],
  portal: ['portal', 'gateway', 'rift', 'dimensional', 'teleport', 'warp'],
  campfire: ['camp', 'rest', 'shelter', 'haven', 'respite', 'fire']
};

/**
 * Environmental hazard keywords
 */
const HAZARD_KEYWORDS: Record<string, string[]> = {
  poison: ['poison', 'toxic', 'venomous', 'noxious', 'miasma'],
  fire: ['fire', 'lava', 'volcanic', 'burning', 'inferno', 'flame'],
  ice: ['ice', 'frozen', 'frost', 'cold', 'frigid', 'blizzard'],
  trap: ['trap', 'snare', 'pitfall', 'tripwire', 'spike'],
  darkness: ['darkness', 'shadow', 'blind', 'lightless', 'void'],
  water: ['flood', 'drowning', 'current', 'whirlpool', 'tide']
};

/**
 * Boss indicator keywords
 */
const BOSS_KEYWORDS = [
  'boss', 'lord', 'king', 'queen', 'master', 'chief', 'leader', 'overlord',
  'ancient', 'elder', 'legendary', 'mighty', 'great', 'supreme', 'arch',
  'final', 'ultimate', 'dreaded', 'feared', 'terrorizing', 'menace'
];

/**
 * Difficulty indicator keywords
 */
const DIFFICULTY_KEYWORDS: Record<EncounterHint['difficulty'], string[]> = {
  easy: ['weak', 'minor', 'small', 'few', 'scouts', 'patrol'],
  medium: ['moderate', 'group', 'band', 'pack', 'force'],
  hard: ['elite', 'dangerous', 'powerful', 'veteran', 'strong', 'formidable'],
  boss: ['boss', 'lord', 'king', 'queen', 'master', 'ancient', 'legendary', 'dread']
};

/**
 * Water indicator keywords
 */
const WATER_KEYWORDS = [
  'water', 'river', 'lake', 'pond', 'stream', 'ocean', 'sea', 'shore',
  'swamp', 'marsh', 'bog', 'wetland', 'waterfall', 'coast', 'bay', 'flood'
];

/**
 * Indoor indicator keywords
 */
const INDOOR_KEYWORDS = [
  'dungeon', 'crypt', 'tomb', 'castle', 'fortress', 'keep', 'vault',
  'cave', 'cavern', 'tunnel', 'underground', 'temple', 'prison', 'tower',
  'hall', 'chamber', 'room', 'corridor', 'cellar', 'basement', 'lair'
];

/**
 * Size indicator keywords
 */
const SIZE_KEYWORDS: Record<QuestMapRequirements['suggestedMapSize'], string[]> = {
  small: ['small', 'brief', 'quick', 'short', 'single', 'simple', 'nearby', 'close'],
  medium: ['moderate', 'several', 'some', 'journey', 'expedition'],
  large: ['vast', 'huge', 'massive', 'sprawling', 'extensive', 'epic', 'long', 'grand', 'great']
};

/**
 * Combines text from quest title, description, and zones into a searchable string
 */
function combineQuestText(
  questTitle: string,
  questDescription: string,
  questZones?: Array<{ name: string; description: string }>
): string {
  let combined = `${questTitle} ${questDescription}`.toLowerCase();
  
  if (questZones) {
    for (const zone of questZones) {
      combined += ` ${zone.name} ${zone.description}`;
    }
  }
  
  return combined.toLowerCase();
}

/**
 * Counts keyword matches in text
 */
function countKeywordMatches(text: string, keywords: string[]): number {
  let count = 0;
  for (const keyword of keywords) {
    const regex = new RegExp(`\\b${keyword}\\b`, 'gi');
    const matches = text.match(regex);
    if (matches) {
      count += matches.length;
    }
  }
  return count;
}

/**
 * Checks if any keyword from the list appears in text
 */
function hasKeyword(text: string, keywords: string[]): boolean {
  return keywords.some(keyword => {
    const regex = new RegExp(`\\b${keyword}\\b`, 'i');
    return regex.test(text);
  });
}

/**
 * Detects primary and secondary biomes from quest text
 */
function detectBiomes(text: string): { primary: BiomeType; secondary: BiomeType[] } {
  const biomeScores: Record<BiomeType, number> = {
    forest: 0,
    dense_forest: 0,
    mountain: 0,
    swamp: 0,
    cave: 0,
    dungeon: 0,
    ruins: 0,
    coast: 0,
    river: 0,
    plains: 0,
    village: 0,
    road: 0
  };
  
  for (const [biome, keywords] of Object.entries(BIOME_KEYWORDS)) {
    biomeScores[biome as BiomeType] = countKeywordMatches(text, keywords);
  }
  
  const sortedBiomes = (Object.entries(biomeScores) as [BiomeType, number][])
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1]);
  
  const primary = sortedBiomes.length > 0 ? sortedBiomes[0][0] : 'plains';
  const secondary = sortedBiomes
    .slice(1)
    .filter(([, score]) => score > 0)
    .map(([biome]) => biome);
  
  return { primary, secondary };
}

/**
 * Detects expected encounters from quest text
 */
function detectEncounters(text: string): EncounterHint[] {
  const encounters: EncounterHint[] = [];
  const detectedTypes = new Set<string>();
  
  for (const [monsterType, keywords] of Object.entries(MONSTER_TYPE_KEYWORDS)) {
    if (hasKeyword(text, keywords) && !detectedTypes.has(monsterType)) {
      detectedTypes.add(monsterType);
      
      let difficulty: EncounterHint['difficulty'] = 'medium';
      
      if (monsterType === 'dragon') {
        difficulty = 'boss';
      } else {
        for (const [diff, diffKeywords] of Object.entries(DIFFICULTY_KEYWORDS)) {
          if (hasKeyword(text, diffKeywords)) {
            difficulty = diff as EncounterHint['difficulty'];
            break;
          }
        }
      }
      
      const isBoss = difficulty === 'boss' || hasKeyword(text, BOSS_KEYWORDS.filter(k => 
        text.includes(k) && keywords.some(mk => text.indexOf(k) - text.indexOf(mk) < 30 && text.indexOf(k) - text.indexOf(mk) > -30)
      ));
      
      encounters.push({
        difficulty: isBoss ? 'boss' : difficulty,
        suggestedMonsterType: monsterType,
        count: isBoss ? 1 : (difficulty === 'easy' ? 3 : difficulty === 'medium' ? 2 : 1)
      });
    }
  }
  
  if (encounters.length === 0) {
    encounters.push({
      difficulty: 'medium',
      count: 2
    });
  }
  
  return encounters;
}

/**
 * Detects required map features from quest text
 */
function detectFeatures(text: string): RequiredFeature[] {
  const features: RequiredFeature[] = [];
  
  for (const [featureType, keywords] of Object.entries(FEATURE_KEYWORDS)) {
    const matchCount = countKeywordMatches(text, keywords);
    if (matchCount > 0) {
      let placement: RequiredFeature['placement'] = 'any';
      
      if (featureType === 'objective' || featureType === 'altar') {
        placement = 'center';
      } else if (featureType === 'chest') {
        placement = hasKeyword(text, ['hidden', 'secret', 'buried']) ? 'hidden' : 'any';
      } else if (featureType === 'portal') {
        placement = 'entrance';
      } else if (featureType === 'campfire') {
        placement = 'entrance';
      }
      
      features.push({
        type: featureType as RequiredFeature['type'],
        count: Math.min(matchCount, 3),
        placement
      });
    }
  }
  
  return features;
}

/**
 * Detects environmental hazards from quest text
 */
function detectHazards(text: string): string[] {
  const hazards: string[] = [];
  
  for (const [hazardType, keywords] of Object.entries(HAZARD_KEYWORDS)) {
    if (hasKeyword(text, keywords)) {
      hazards.push(hazardType);
    }
  }
  
  return hazards;
}

/**
 * Determines suggested map size from quest text
 */
function detectMapSize(text: string, zoneCount: number): QuestMapRequirements['suggestedMapSize'] {
  if (zoneCount >= 3) return 'large';
  if (zoneCount === 2) return 'medium';
  
  for (const [size, keywords] of Object.entries(SIZE_KEYWORDS)) {
    if (hasKeyword(text, keywords)) {
      return size as QuestMapRequirements['suggestedMapSize'];
    }
  }
  
  return 'medium';
}

/**
 * Parses quest text to extract map generation requirements
 * 
 * @param questTitle - The title of the quest
 * @param questDescription - The full description of the quest
 * @param questZones - Optional array of zone names and descriptions
 * @returns Complete map requirements derived from quest text analysis
 */
export function parseQuestForMapGeneration(
  questTitle: string,
  questDescription: string,
  questZones?: Array<{ name: string; description: string }>
): QuestMapRequirements {
  const combinedText = combineQuestText(questTitle, questDescription, questZones);
  
  const { primary: primaryBiome, secondary: secondaryBiomes } = detectBiomes(combinedText);
  const expectedEncounters = detectEncounters(combinedText);
  const requiredFeatures = detectFeatures(combinedText);
  const environmentalHazards = detectHazards(combinedText);
  
  const hasWater = hasKeyword(combinedText, WATER_KEYWORDS);
  const hasIndoors = hasKeyword(combinedText, INDOOR_KEYWORDS);
  const hasBoss = expectedEncounters.some(e => e.difficulty === 'boss') || hasKeyword(combinedText, BOSS_KEYWORDS);
  const suggestedMapSize = detectMapSize(combinedText, questZones?.length ?? 0);
  
  if (hasBoss && !requiredFeatures.some(f => f.type === 'objective')) {
    requiredFeatures.push({
      type: 'objective',
      count: 1,
      placement: 'center'
    });
  }
  
  return {
    primaryBiome,
    secondaryBiomes,
    requiredFeatures,
    expectedEncounters,
    environmentalHazards,
    hasWater,
    hasIndoors,
    hasBoss,
    suggestedMapSize
  };
}

/**
 * Utility function to get a human-readable summary of map requirements
 */
export function summarizeMapRequirements(requirements: QuestMapRequirements): string {
  const lines: string[] = [];
  
  lines.push(`Primary Biome: ${requirements.primaryBiome}`);
  if (requirements.secondaryBiomes.length > 0) {
    lines.push(`Secondary Biomes: ${requirements.secondaryBiomes.join(', ')}`);
  }
  lines.push(`Map Size: ${requirements.suggestedMapSize}`);
  lines.push(`Has Boss: ${requirements.hasBoss}`);
  lines.push(`Has Water: ${requirements.hasWater}`);
  lines.push(`Has Indoors: ${requirements.hasIndoors}`);
  
  if (requirements.requiredFeatures.length > 0) {
    lines.push(`Features: ${requirements.requiredFeatures.map(f => `${f.count}x ${f.type} (${f.placement})`).join(', ')}`);
  }
  
  if (requirements.expectedEncounters.length > 0) {
    lines.push(`Encounters: ${requirements.expectedEncounters.map(e => 
      `${e.count}x ${e.difficulty}${e.suggestedMonsterType ? ` ${e.suggestedMonsterType}` : ''}`
    ).join(', ')}`);
  }
  
  if (requirements.environmentalHazards.length > 0) {
    lines.push(`Hazards: ${requirements.environmentalHazards.join(', ')}`);
  }
  
  return lines.join('\n');
}
