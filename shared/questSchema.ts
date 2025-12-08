import type { BiomeType, TerrainType, ObjectType } from './mapEngine';

export type QuestDifficulty = 'novice' | 'journeyman' | 'veteran' | 'master' | 'legendary';
export type QuestType = 'hunt' | 'retrieve' | 'explore' | 'escort' | 'purge' | 'boss';
export type WeatherType = 'clear' | 'rain' | 'snow' | 'fog' | 'storm' | 'darkness' | 'magical';
export type LightingPreset = 'daylight' | 'dusk' | 'night' | 'torchlit' | 'moonlit' | 'eldritch' | 'infernal';

export interface VisualKit {
  lightingPreset: LightingPreset;
  ambientColor: string;
  fogColor: string;
  fogDensity: number;
  particleEffects: ParticleEffect[];
  weatherOverlay: WeatherType;
  colorGrading: {
    saturation: number;
    contrast: number;
    brightness: number;
    tint: string;
  };
}

export interface ParticleEffect {
  type: 'dust' | 'embers' | 'snow' | 'rain' | 'spores' | 'webs' | 'wisps' | 'blood' | 'magic';
  density: number;
  color: string;
  speed: number;
  direction: 'down' | 'up' | 'left' | 'right' | 'random';
}

export interface EncounterSocket {
  id: string;
  type: 'combat' | 'trap' | 'puzzle' | 'event' | 'merchant' | 'rest' | 'lore';
  crRange: [number, number];
  mandatory: boolean;
  progressionOrder: number;
  enemyPool: string[];
  spawnPattern: 'single' | 'pack' | 'ambush' | 'patrol' | 'lair';
  triggerRadius: number;
  lootTier: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
}

export interface ProgressionGate {
  id: string;
  type: 'kill' | 'collect' | 'interact' | 'survive' | 'escort';
  description: string;
  requirement: {
    targetId?: string;
    targetName?: string;
    count: number;
    itemId?: string;
  };
  unlocksPortal: string;
  order: number;
}

export interface BossSpec {
  monsterId: string;
  name: string;
  cr: number;
  phases: BossPhase[];
  lairActions: LairAction[];
  legendaryActions: LegendaryAction[];
  arenaRequirements: ArenaRequirements;
  lootTable: string[];
  dialogueOnEngage?: string;
  dialogueOnDefeat?: string;
}

export interface BossPhase {
  hpThreshold: number;
  name: string;
  abilities: string[];
  visualChanges: {
    scale?: number;
    tint?: string;
    particleEffect?: ParticleEffect;
    arenaModification?: string;
  };
  behaviorModifiers: {
    aggressiveness: number;
    preferredRange: 'melee' | 'ranged' | 'mixed';
    targetPriority: 'lowest_hp' | 'highest_threat' | 'healers' | 'random';
  };
}

export interface LairAction {
  name: string;
  description: string;
  triggerCondition: 'initiative_20' | 'phase_change' | 'hp_threshold' | 'turn_count';
  triggerValue?: number | number[];
  effect: {
    type: 'damage' | 'terrain' | 'summon' | 'debuff' | 'movement';
    areaShape: 'cone' | 'line' | 'sphere' | 'cube' | 'custom';
    areaSize: number;
    damageType?: string;
    damageDice?: string;
    saveDC?: number;
    saveType?: string;
  };
  visualEffect: string;
  cooldown: number;
  turnInterval?: number;
}

export interface LegendaryAction {
  name: string;
  cost: number;
  description: string;
  effect: string;
}

export interface ArenaRequirements {
  minSize: number;
  maxSize: number;
  shape: 'circular' | 'rectangular' | 'throne' | 'pit' | 'multi_level';
  features: ArenaFeature[];
  entranceCount: number;
  escapeRoutes: boolean;
}

export interface ArenaFeature {
  type: 'pillar' | 'pit' | 'platform' | 'hazard' | 'cover' | 'interactive';
  count: number;
  placement: 'center' | 'edges' | 'corners' | 'random' | 'ring';
  destructible: boolean;
  interactEffect?: string;
}

export interface ZoneDefinition {
  id: string;
  order: number;
  name: string;
  description: string;
  biome: BiomeType;
  size: 'small' | 'medium' | 'large' | 'huge';
  dimensions: {
    minWidth: number;
    maxWidth: number;
    minHeight: number;
    maxHeight: number;
  };
  terrainOverrides: Partial<Record<TerrainType, number>>;
  objectDensity: number;
  objectOverrides: Partial<Record<ObjectType, number>>;
  visualKit: VisualKit;
  encounterSockets: EncounterSocket[];
  progressionGates: ProgressionGate[];
  portalLocations: PortalSpec[];
  loreNodes: LoreNode[];
  isBossZone: boolean;
  bossSpec?: BossSpec;
}

export interface PortalSpec {
  id: string;
  type: 'entrance' | 'exit' | 'bidirectional' | 'locked';
  targetZoneId: string;
  position: 'start' | 'end' | 'custom';
  unlockCondition?: string;
  visualStyle: 'archway' | 'cave_mouth' | 'portal' | 'stairs' | 'door';
}

export interface LoreNode {
  id: string;
  type: 'echo_wisp' | 'inscription' | 'corpse' | 'artifact' | 'vision';
  text: string;
  voiceover?: string;
  revealCondition?: string;
}

export interface QuestBlock {
  id: string;
  name: string;
  description: string;
  shortDescription: string;
  type: QuestType;
  difficulty: QuestDifficulty;
  recommendedLevel: [number, number];
  estimatedDuration: string;
  
  zones: ZoneDefinition[];
  
  globalVisualOverrides?: Partial<VisualKit>;
  
  crCurve: {
    zone1: [number, number];
    zone2: [number, number];
    zone3: [number, number];
    zone4: [number, number];
  };
  
  encounterDensity: {
    zone1: number;
    zone2: number;
    zone3: number;
    zone4: number;
  };
  
  echoWispDensity: {
    zone1: number;
    zone2: number;
    zone3: number;
    zone4: number;
  };
  
  enemyTheme: {
    primaryPool: string[];
    secondaryPool: string[];
    bossPool: string[];
    themeWeight: number;
  };
  
  rewards: QuestRewards;
  
  prerequisiteQuests: string[];
  unlockableQuests: string[];
  
  innDialogue: {
    available: string;
    accepted: string;
    completed: string;
    failed: string;
  };
  
  seedModifiers: {
    questId: string;
    replayVariance: number;
  };
}

export interface QuestRewards {
  gold: { min: number; max: number };
  xp: number;
  guaranteedItems: string[];
  lootTableRolls: number;
  innUpgrades?: string[];
  reputationGain: number;
  unlocks?: string[];
}

export interface QuestProgress {
  questId: string;
  currentZone: number;
  completedGates: string[];
  discoveredLore: string[];
  defeatedEncounters: string[];
  collectedItems: string[];
  bossDefeated: boolean;
  startTime: number;
  totalDeaths: number;
  zoneStates: ZoneState[];
}

export interface ZoneState {
  zoneId: string;
  exploredHexes: string[];
  lootedNodes: string[];
  clearedEncounters: string[];
  portalStates: Record<string, 'locked' | 'unlocked' | 'used'>;
  savedPosition?: { q: number; r: number };
}

export const SAMPLE_QUEST_QUEEN_OF_WEBVEIL: QuestBlock = {
  id: 'queen_of_webveil',
  name: 'Queen of the Webveil',
  description: 'Deep in the Webveil Forest, a monstrous spider queen has made her lair. Her brood grows daily, and the local villages live in terror. Venture into her domain, harvest the fangs of her lieutenants, and end her reign of terror.',
  shortDescription: 'Slay the Spider Queen and her brood',
  type: 'boss',
  difficulty: 'veteran',
  recommendedLevel: [5, 7],
  estimatedDuration: '45-60 min',
  
  zones: [
    {
      id: 'webveil_forest_edge',
      order: 0,
      name: 'Webveil Forest Edge',
      description: 'The forest grows dark as webs begin to appear among the branches',
      biome: 'forest',
      size: 'medium',
      dimensions: { minWidth: 30, maxWidth: 40, minHeight: 30, maxHeight: 40 },
      terrainOverrides: { grass: 0.6, dirt: 0.3 },
      objectDensity: 0.3,
      objectOverrides: { tree_oak: 0.4, tree_pine: 0.3, bush: 0.2 },
      visualKit: {
        lightingPreset: 'dusk',
        ambientColor: '#2a1a3a',
        fogColor: '#1a0a2a',
        fogDensity: 0.2,
        particleEffects: [
          { type: 'webs', density: 0.1, color: '#ffffff', speed: 0, direction: 'down' }
        ],
        weatherOverlay: 'fog',
        colorGrading: { saturation: 0.8, contrast: 1.1, brightness: 0.9, tint: '#3a1a4a' }
      },
      encounterSockets: [
        {
          id: 'patrol_1',
          type: 'combat',
          crRange: [0.5, 1],
          mandatory: false,
          progressionOrder: 1,
          enemyPool: ['giant_spider', 'spider_swarm'],
          spawnPattern: 'patrol',
          triggerRadius: 3,
          lootTier: 'common'
        },
        {
          id: 'ambush_1',
          type: 'combat',
          crRange: [1, 2],
          mandatory: false,
          progressionOrder: 2,
          enemyPool: ['giant_spider', 'phase_spider'],
          spawnPattern: 'ambush',
          triggerRadius: 2,
          lootTier: 'uncommon'
        }
      ],
      progressionGates: [],
      portalLocations: [
        { id: 'portal_to_tunnels', type: 'exit', targetZoneId: 'web_tunnels', position: 'end', visualStyle: 'cave_mouth' }
      ],
      loreNodes: [
        { id: 'lore_1', type: 'corpse', text: 'A hunter lies dead, wrapped in silk. His journal speaks of the queen\'s growing power.' }
      ],
      isBossZone: false
    },
    {
      id: 'web_tunnels',
      order: 1,
      name: 'Web Tunnels',
      description: 'Narrow passages choked with webs, where the brood lurks in every shadow',
      biome: 'cave',
      size: 'medium',
      dimensions: { minWidth: 25, maxWidth: 35, minHeight: 35, maxHeight: 45 },
      terrainOverrides: { cave_floor: 0.7, stone: 0.2 },
      objectDensity: 0.4,
      objectOverrides: { cave_stalagmite: 0.3, cave_crystal: 0.1 },
      visualKit: {
        lightingPreset: 'torchlit',
        ambientColor: '#1a0a1a',
        fogColor: '#0a0010',
        fogDensity: 0.4,
        particleEffects: [
          { type: 'webs', density: 0.3, color: '#cccccc', speed: 0, direction: 'down' },
          { type: 'dust', density: 0.1, color: '#666666', speed: 0.5, direction: 'random' }
        ],
        weatherOverlay: 'darkness',
        colorGrading: { saturation: 0.6, contrast: 1.3, brightness: 0.6, tint: '#2a1a3a' }
      },
      encounterSockets: [
        {
          id: 'broodmother_1',
          type: 'combat',
          crRange: [2, 3],
          mandatory: true,
          progressionOrder: 1,
          enemyPool: ['broodmother_spider'],
          spawnPattern: 'lair',
          triggerRadius: 4,
          lootTier: 'uncommon'
        }
      ],
      progressionGates: [
        {
          id: 'gate_fang_1',
          type: 'collect',
          description: 'Harvest Broodmother Fang',
          requirement: { itemId: 'broodmother_fang', count: 1 },
          unlocksPortal: 'portal_to_nest',
          order: 1
        }
      ],
      portalLocations: [
        { id: 'portal_from_forest', type: 'entrance', targetZoneId: 'webveil_forest_edge', position: 'start', visualStyle: 'cave_mouth' },
        { id: 'portal_to_nest', type: 'locked', targetZoneId: 'swarming_nest', position: 'end', unlockCondition: 'gate_fang_1', visualStyle: 'archway' }
      ],
      loreNodes: [
        { id: 'lore_2', type: 'echo_wisp', text: 'Whispers of the queen\'s ancient hunger echo through the tunnels...' }
      ],
      isBossZone: false
    },
    {
      id: 'swarming_nest',
      order: 2,
      name: 'The Swarming Nest',
      description: 'A massive cavern filled with egg sacs and crawling with the queen\'s children',
      biome: 'cave',
      size: 'large',
      dimensions: { minWidth: 40, maxWidth: 50, minHeight: 40, maxHeight: 50 },
      terrainOverrides: { cave_floor: 0.6, mud: 0.3 },
      objectDensity: 0.5,
      objectOverrides: { cave_stalagmite: 0.2, cave_crystal: 0.05 },
      visualKit: {
        lightingPreset: 'eldritch',
        ambientColor: '#1a001a',
        fogColor: '#0a0010',
        fogDensity: 0.5,
        particleEffects: [
          { type: 'webs', density: 0.5, color: '#aaaaaa', speed: 0, direction: 'down' },
          { type: 'spores', density: 0.2, color: '#4a1a4a', speed: 1, direction: 'up' }
        ],
        weatherOverlay: 'darkness',
        colorGrading: { saturation: 0.5, contrast: 1.4, brightness: 0.5, tint: '#3a0a3a' }
      },
      encounterSockets: [
        {
          id: 'broodmother_2',
          type: 'combat',
          crRange: [3, 4],
          mandatory: true,
          progressionOrder: 1,
          enemyPool: ['broodmother_spider', 'giant_spider'],
          spawnPattern: 'lair',
          triggerRadius: 5,
          lootTier: 'rare'
        },
        {
          id: 'swarm_event',
          type: 'event',
          crRange: [2, 3],
          mandatory: false,
          progressionOrder: 2,
          enemyPool: ['spider_swarm'],
          spawnPattern: 'ambush',
          triggerRadius: 3,
          lootTier: 'uncommon'
        }
      ],
      progressionGates: [
        {
          id: 'gate_fang_2',
          type: 'collect',
          description: 'Harvest Second Broodmother Fang',
          requirement: { itemId: 'broodmother_fang', count: 2 },
          unlocksPortal: 'portal_to_throne',
          order: 1
        }
      ],
      portalLocations: [
        { id: 'portal_from_tunnels', type: 'entrance', targetZoneId: 'web_tunnels', position: 'start', visualStyle: 'archway' },
        { id: 'portal_to_throne', type: 'locked', targetZoneId: 'royal_throne', position: 'end', unlockCondition: 'gate_fang_2', visualStyle: 'portal' }
      ],
      loreNodes: [
        { id: 'lore_3', type: 'vision', text: 'A vision flashes: the queen, ancient and terrible, weaving the Webveil itself...' }
      ],
      isBossZone: false
    },
    {
      id: 'royal_throne',
      order: 3,
      name: 'The Royal Throne',
      description: 'The Spider Queen\'s domain - a vast chamber draped in ancient webs, her throne of silk awaiting',
      biome: 'dungeon',
      size: 'huge',
      dimensions: { minWidth: 50, maxWidth: 60, minHeight: 50, maxHeight: 60 },
      terrainOverrides: { dungeon_floor: 0.7, stone: 0.2 },
      objectDensity: 0.3,
      objectOverrides: { ruins_pillar: 0.2, altar: 0.05 },
      visualKit: {
        lightingPreset: 'eldritch',
        ambientColor: '#2a0a2a',
        fogColor: '#1a0020',
        fogDensity: 0.3,
        particleEffects: [
          { type: 'webs', density: 0.6, color: '#ccaacc', speed: 0.2, direction: 'down' },
          { type: 'magic', density: 0.3, color: '#aa44aa', speed: 2, direction: 'up' }
        ],
        weatherOverlay: 'magical',
        colorGrading: { saturation: 0.7, contrast: 1.2, brightness: 0.7, tint: '#4a1a4a' }
      },
      encounterSockets: [],
      progressionGates: [
        {
          id: 'gate_queen',
          type: 'kill',
          description: 'Defeat the Spider Queen',
          requirement: { targetId: 'spider_queen', targetName: 'Queen of the Webveil', count: 1 },
          unlocksPortal: 'portal_exit',
          order: 1
        }
      ],
      portalLocations: [
        { id: 'portal_from_nest', type: 'entrance', targetZoneId: 'swarming_nest', position: 'start', visualStyle: 'portal' },
        { id: 'portal_exit', type: 'locked', targetZoneId: 'inn', position: 'end', unlockCondition: 'gate_queen', visualStyle: 'portal' }
      ],
      loreNodes: [],
      isBossZone: true,
      bossSpec: {
        monsterId: 'spider_queen',
        name: 'Queen of the Webveil',
        cr: 8,
        phases: [
          {
            hpThreshold: 1.0,
            name: 'The Weaver',
            abilities: ['web_spray', 'venomous_bite', 'summon_spiderlings'],
            visualChanges: {},
            behaviorModifiers: { aggressiveness: 0.6, preferredRange: 'ranged', targetPriority: 'highest_threat' }
          },
          {
            hpThreshold: 0.5,
            name: 'The Enraged',
            abilities: ['frenzy_bite', 'web_cocoon', 'earthquake_stomp'],
            visualChanges: { scale: 1.2, tint: '#ff4444', particleEffect: { type: 'magic', density: 0.5, color: '#ff0000', speed: 3, direction: 'up' } },
            behaviorModifiers: { aggressiveness: 0.9, preferredRange: 'melee', targetPriority: 'lowest_hp' }
          },
          {
            hpThreshold: 0.25,
            name: 'The Desperate',
            abilities: ['death_throes', 'mass_summon', 'venom_nova'],
            visualChanges: { scale: 1.3, tint: '#880088', arenaModification: 'webs_everywhere' },
            behaviorModifiers: { aggressiveness: 1.0, preferredRange: 'melee', targetPriority: 'random' }
          }
        ],
        lairActions: [
          {
            name: 'Web Spray',
            description: 'The queen sprays a cone of sticky webs',
            triggerCondition: 'initiative_20',
            effect: { type: 'terrain', areaShape: 'cone', areaSize: 5, saveDC: 15, saveType: 'DEX' },
            visualEffect: 'web_cone_spray',
            cooldown: 0
          },
          {
            name: 'Cocoon Drop',
            description: 'Egg sacs drop from the ceiling, releasing spiderlings',
            triggerCondition: 'turn_count',
            effect: { type: 'summon', areaShape: 'sphere', areaSize: 3 },
            visualEffect: 'cocoon_drop',
            cooldown: 3
          }
        ],
        legendaryActions: [
          { name: 'Venomous Strike', cost: 1, description: 'The queen makes a venomous bite attack', effect: 'melee_attack_with_poison' },
          { name: 'Web Shot', cost: 2, description: 'The queen fires a web at a creature, restraining it', effect: 'ranged_restrain' },
          { name: 'Summon Brood', cost: 3, description: 'The queen summons 1d4 giant spiders', effect: 'summon_spiders' }
        ],
        arenaRequirements: {
          minSize: 40,
          maxSize: 50,
          shape: 'throne',
          features: [
            { type: 'pillar', count: 8, placement: 'ring', destructible: false },
            { type: 'hazard', count: 4, placement: 'corners', destructible: false, interactEffect: 'web_trap' },
            { type: 'platform', count: 3, placement: 'edges', destructible: true, interactEffect: 'height_advantage' }
          ],
          entranceCount: 1,
          escapeRoutes: false
        },
        lootTable: ['queen_fang', 'webveil_silk', 'spider_eye_gem', 'crown_of_the_brood'],
        dialogueOnEngage: 'You dare enter my domain? Your bones will feed my children!',
        dialogueOnDefeat: 'The Webveil... will never... fade...'
      }
    }
  ],
  
  globalVisualOverrides: {
    particleEffects: [
      { type: 'webs', density: 0.2, color: '#cccccc', speed: 0, direction: 'down' }
    ]
  },
  
  crCurve: {
    zone1: [0.5, 2],
    zone2: [1, 3],
    zone3: [2, 4],
    zone4: [6, 8]
  },
  
  encounterDensity: {
    zone1: 0.15,
    zone2: 0.25,
    zone3: 0.35,
    zone4: 0.1
  },
  
  echoWispDensity: {
    zone1: 0.05,
    zone2: 0.15,
    zone3: 0.25,
    zone4: 0.4
  },
  
  enemyTheme: {
    primaryPool: ['giant_spider', 'phase_spider', 'spider_swarm'],
    secondaryPool: ['ettercap', 'web_zombie', 'cocooned_victim'],
    bossPool: ['broodmother_spider', 'spider_queen'],
    themeWeight: 0.7
  },
  
  rewards: {
    gold: { min: 500, max: 1000 },
    xp: 2500,
    guaranteedItems: ['queen_fang'],
    lootTableRolls: 3,
    innUpgrades: ['spider_silk_bedding'],
    reputationGain: 50,
    unlocks: ['quest_webveil_revenge']
  },
  
  prerequisiteQuests: [],
  unlockableQuests: ['quest_webveil_revenge', 'quest_spider_hunter'],
  
  innDialogue: {
    available: 'The Spider Queen grows bold. Her webs spread closer to the village each night. Someone must end her reign.',
    accepted: 'Venture into the Webveil. Find her lieutenants, claim their fangs, and use them to unlock the path to her throne.',
    completed: 'The Webveil grows quiet. You have done what no other could. The village owes you a debt beyond gold.',
    failed: 'The Webveil claims another. Perhaps the queen cannot be stopped...'
  },
  
  seedModifiers: {
    questId: 'queen_of_webveil',
    replayVariance: 0.15
  }
};

export function createQuestSeed(questId: string, playerLevel: number, salt?: string): number {
  const baseString = `${questId}-${playerLevel}-${salt || 'default'}`;
  let hash = 0;
  for (let i = 0; i < baseString.length; i++) {
    const char = baseString.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash);
}

export function getZoneDimensions(size: ZoneDefinition['size']): { width: number; height: number } {
  switch (size) {
    case 'small': return { width: 25, height: 25 };
    case 'medium': return { width: 40, height: 40 };
    case 'large': return { width: 55, height: 55 };
    case 'huge': return { width: 70, height: 70 };
  }
}
