import {INN_BOSSES} from "@shared/innBosses";
import type { 
  QuestBlock, 
  ZoneDefinition, 
  VisualKit, 
  EncounterSocket, 
  ProgressionGate, 
  PortalSpec,
  BossSpec,
  BossPhase,
  LairAction,
  LegendaryAction,
  QuestRewards
} from '@shared/questSchema';
import type { BiomeType } from '@shared/mapEngine';

interface QuestTemplate {
  id: string;
  name: string;
  description: string;
  patronId: string;
  difficulty: "starter" | "intermediate" | "advanced" | "boss";
  zones: ZoneTemplate[];
  objectives: QuestObjective[];
  rewards: QuestReward;
  bossId?: string;
  bossImage?: string;
  unlockRequirement?: { bossesSlain: number };
}

interface ZoneTemplate {
  name: string;
  theme: "forest" | "cave" | "ruins" | "mountain" | "swamp" | "crypt";
  size: "small" | "medium" | "large";
  encounterDensity: "low" | "medium" | "high";
  portalGateItem?: string;
  openSky?: boolean;
}

interface QuestObjective {
  id: string;
  type: "kill" | "collect" | "explore" | "escort" | "boss";
  target: string;
  count: number;
  current?: number;
}

interface QuestReward {
  gold: number;
  xp: number;
  items?: string[];
  innBuff?: string;
}

const THEME_TO_BIOME: Record<string, BiomeType> = {
  'forest': 'forest',
  'cave': 'cave',
  'ruins': 'ruins',
  'mountain': 'mountain',
  'swamp': 'swamp',
  'crypt': 'dungeon'
};

const DIFFICULTY_MAP = {
  'starter': 'novice' as const,
  'intermediate': 'journeyman' as const,
  'advanced': 'veteran' as const,
  'boss': 'master' as const
};

const ENCOUNTER_DENSITY_VALUES = {
  'low': 0.15,
  'medium': 0.3,
  'high': 0.5
};

function createVisualKit(theme: string): VisualKit {
  const kits: Record<string, VisualKit> = {
    'forest': {
      lightingPreset: 'daylight',
      ambientColor: '#2d4a2d',
      fogColor: '#1a3a1a',
      fogDensity: 0.1,
      particleEffects: [{ type: 'dust', density: 0.1, color: '#8b7355', speed: 0.5, direction: 'down' }],
      weatherOverlay: 'clear',
      colorGrading: { saturation: 1.1, contrast: 1.0, brightness: 1.0, tint: '#ffffff' }
    },
    'cave': {
      lightingPreset: 'torchlit',
      ambientColor: '#1a1a2a',
      fogColor: '#0a0a1a',
      fogDensity: 0.3,
      particleEffects: [{ type: 'dust', density: 0.2, color: '#555555', speed: 0.2, direction: 'random' }],
      weatherOverlay: 'darkness',
      colorGrading: { saturation: 0.8, contrast: 1.2, brightness: 0.8, tint: '#aaaacc' }
    },
    'ruins': {
      lightingPreset: 'dusk',
      ambientColor: '#3a3a4a',
      fogColor: '#2a2a3a',
      fogDensity: 0.2,
      particleEffects: [{ type: 'dust', density: 0.15, color: '#888888', speed: 0.3, direction: 'random' }],
      weatherOverlay: 'fog',
      colorGrading: { saturation: 0.9, contrast: 1.1, brightness: 0.9, tint: '#ddddee' }
    },
    'mountain': {
      lightingPreset: 'daylight',
      ambientColor: '#4a5a6a',
      fogColor: '#ffffff',
      fogDensity: 0.15,
      particleEffects: [{ type: 'snow', density: 0.1, color: '#ffffff', speed: 1.0, direction: 'down' }],
      weatherOverlay: 'clear',
      colorGrading: { saturation: 0.95, contrast: 1.1, brightness: 1.1, tint: '#eeeeff' }
    },
    'swamp': {
      lightingPreset: 'dusk',
      ambientColor: '#2a3a2a',
      fogColor: '#1a2a1a',
      fogDensity: 0.4,
      particleEffects: [{ type: 'spores', density: 0.2, color: '#55aa55', speed: 0.3, direction: 'up' }],
      weatherOverlay: 'fog',
      colorGrading: { saturation: 0.7, contrast: 1.0, brightness: 0.85, tint: '#aaccaa' }
    },
    'crypt': {
      lightingPreset: 'torchlit',
      ambientColor: '#1a1a1a',
      fogColor: '#0a0a0a',
      fogDensity: 0.25,
      particleEffects: [{ type: 'wisps', density: 0.1, color: '#aaddff', speed: 0.5, direction: 'up' }],
      weatherOverlay: 'darkness',
      colorGrading: { saturation: 0.6, contrast: 1.3, brightness: 0.7, tint: '#ccccff' }
    }
  };
  
  return kits[theme] || kits['forest'];
}

function createEncounterSockets(zoneOrder: number, density: string, isBossZone: boolean): EncounterSocket[] {
  const densityCount = { 'low': 2, 'medium': 4, 'high': 6 };
  const count = densityCount[density as keyof typeof densityCount] || 3;
  
  if (isBossZone) {
    return [{
      id: `socket_boss_${zoneOrder}`,
      type: 'combat',
      crRange: [4, 8],
      mandatory: true,
      progressionOrder: 0,
      enemyPool: [],
      spawnPattern: 'lair',
      triggerRadius: 2,
      lootTier: 'legendary'
    }];
  }
  
  const sockets: EncounterSocket[] = [];
  for (let i = 0; i < count; i++) {
    sockets.push({
      id: `socket_${zoneOrder}_${i}`,
      type: 'combat',
      crRange: [0.5 + zoneOrder * 0.5, 2 + zoneOrder],
      mandatory: i === 0,
      progressionOrder: i,
      enemyPool: ['goblin', 'skeleton', 'wolf', 'spider'],
      spawnPattern: i === 0 ? 'pack' : 'ambush',
      triggerRadius: 1,
      lootTier: i === count - 1 ? 'uncommon' : 'common'
    });
  }
  
  return sockets;
}

function createProgressionGates(
  zoneOrder: number, 
  nextZoneId: string | null, 
  portalGateItem?: string
): ProgressionGate[] {
  if (!nextZoneId) return [];
  
  if (portalGateItem) {
    return [{
      id: `gate_${zoneOrder}_collect`,
      type: 'collect',
      description: `Collect ${portalGateItem} to unlock the passage`,
      requirement: {
        itemId: portalGateItem,
        count: 1
      },
      unlocksPortal: `portal_${zoneOrder}_exit`,
      order: 0
    }];
  }
  
  return [{
    id: `gate_${zoneOrder}_clear`,
    type: 'kill',
    description: 'Clear all enemies to proceed',
    requirement: {
      count: 3
    },
    unlocksPortal: `portal_${zoneOrder}_exit`,
    order: 0
  }];
}

function createPortalSpecs(zoneOrder: number, totalZones: number, zoneId: string, nextZoneId: string | null, prevZoneId: string | null): PortalSpec[] {
  const portals: PortalSpec[] = [];
  
  if (zoneOrder === 0) {
    portals.push({
      id: `portal_${zoneOrder}_entrance`,
      type: 'entrance',
      targetZoneId: '',
      position: 'start',
      visualStyle: 'archway'
    });
  }
  
  if (prevZoneId) {
    portals.push({
      id: `portal_${zoneOrder}_back`,
      type: 'bidirectional',
      targetZoneId: prevZoneId,
      position: 'start',
      visualStyle: 'cave_mouth'
    });
  }
  
  if (nextZoneId) {
    portals.push({
      id: `portal_${zoneOrder}_exit`,
      type: 'locked',
      targetZoneId: nextZoneId,
      position: 'end',
      unlockCondition: `gate_${zoneOrder}_clear`,
      visualStyle: zoneOrder === totalZones - 2 ? 'portal' : 'cave_mouth'
    });
  }
  
  return portals;
}

function createBossSpec(bossId: string): BossSpec {
  const bossConfigs: Record<string, Partial<BossSpec>> = {
    'echo-spider-queen': {
      monsterId: 'spider_queen',
      name: 'Echo Spider Queen',
      cr: 8,
      dialogueOnEngage: 'You dare enter my domain? Your flesh will feed my children!',
      dialogueOnDefeat: 'The Echo... it fades... my children...'
    },
    'ironclad-warlord': {
      monsterId: 'orc_war_chief',
      name: 'Ironclad Warlord',
      cr: 10,
      dialogueOnEngage: 'BLOOD FOR THE ECHO! SKULLS FOR MY THRONE!',
      dialogueOnDefeat: 'My... my empire... crumbles...'
    },
    'vampire-spawn': {
      monsterId: 'vampire_spawn',
      name: 'Crimson Hunger',
      cr: 12,
      dialogueOnEngage: 'Such sweet blood... it calls to me...',
      dialogueOnDefeat: 'The darkness... releases me...'
    },
    'storm-myrmidon': {
      monsterId: 'air_elemental',
      name: 'Storm Myrmidon',
      cr: 14,
      dialogueOnEngage: 'THE TEMPEST ANSWERS TO NO MORTAL!',
      dialogueOnDefeat: 'The storm... subsides...'
    },
    'threshold-overlord': {
      monsterId: 'threshold_overlord',
      name: 'Threshold Overlord',
      cr: 18,
      dialogueOnEngage: 'YOU STAND AT THE EDGE OF REALITY ITSELF. EMBRACE OBLIVION.',
      dialogueOnDefeat: 'The threshold... seals... for now...'
    }
  };

  const config = bossConfigs[bossId] || {
    monsterId: bossId,
    name: bossId.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
    cr: 8
  };

  const phases: BossPhase[] = [
    {
      hpThreshold: 100,
      name: 'Phase 1',
      abilities: ['basic_attack', 'special_1'],
      visualChanges: {},
      behaviorModifiers: { aggressiveness: 0.5, preferredRange: 'melee', targetPriority: 'highest_threat' }
    },
    {
      hpThreshold: 66,
      name: 'Phase 2',
      abilities: ['basic_attack', 'special_1', 'special_2'],
      visualChanges: { tint: '#ff8888', scale: 1.1 },
      behaviorModifiers: { aggressiveness: 0.7, preferredRange: 'mixed', targetPriority: 'healers' }
    },
    {
      hpThreshold: 33,
      name: 'Enraged',
      abilities: ['basic_attack', 'special_1', 'special_2', 'ultimate'],
      visualChanges: { tint: '#ff4444', scale: 1.2 },
      behaviorModifiers: { aggressiveness: 1.0, preferredRange: 'melee', targetPriority: 'lowest_hp' }
    }
  ];

  const lairActions: LairAction[] = [
    {
      name: 'Tremor',
      description: 'The ground shakes violently',
      triggerCondition: 'initiative_20',
      effect: { type: 'damage', areaShape: 'sphere', areaSize: 3, damageType: 'bludgeoning', damageDice: '2d6', saveDC: 14, saveType: 'dex' },
      visualEffect: 'ground_shake',
      cooldown: 0
    },
    {
      name: 'Summon Minions',
      description: 'Calls forth lesser creatures',
      triggerCondition: 'hp_threshold',
      triggerValue: [66, 33],
      effect: { type: 'summon', areaShape: 'sphere', areaSize: 4 },
      visualEffect: 'dark_portal',
      cooldown: 0
    }
  ];

  const legendaryActions: LegendaryAction[] = [
    { name: 'Move', cost: 1, description: 'Move up to half speed', effect: 'move' },
    { name: 'Attack', cost: 2, description: 'Make one attack', effect: 'attack' },
    { name: 'Special', cost: 3, description: 'Use a special ability', effect: 'special' }
  ];

  return {
    monsterId: bossId,
    name: INN_BOSSES[bossId]?.name??config.name!,
    cr: INN_BOSSES[bossId]?.cr??config.cr!,
    phases,
    lairActions,
    legendaryActions,
    arenaRequirements: {
      minSize: 8,
      maxSize: 12,
      shape: 'circular',
      features: [
        { type: 'pillar', count: 4, placement: 'ring', destructible: true },
        { type: 'hazard', count: 2, placement: 'random', destructible: false }
      ],
      entranceCount: 1,
      escapeRoutes: false
    },
    lootTable: ['rare_weapon', 'rare_armor', 'epic_accessory'],
    dialogueOnEngage: config.dialogueOnEngage,
    dialogueOnDefeat: config.dialogueOnDefeat
  };
}

export function convertQuestTemplateToQuestBlock(template: QuestTemplate): QuestBlock {
  const zones: ZoneDefinition[] = template.zones.map((zone, idx) => {
    const zoneId = `${template.id}_zone_${idx}`;
    const nextZoneId = idx < template.zones.length - 1 ? `${template.id}_zone_${idx + 1}` : null;
    const prevZoneId = idx > 0 ? `${template.id}_zone_${idx - 1}` : null;
    const isBossZone = template.bossId && idx === template.zones.length - 1;
    const sockets = createEncounterSockets(idx, zone.encounterDensity, !!isBossZone);
    const hunt = template.objectives.find(o=>o.type==="kill");
    const prey = ({
      "Giant Spider":["spider","spiderling"],"Goblin":["goblin","goblin_scout"],
      "Animated Armor":["battered_armor"],"Cave Creature":["cave_rat"]
    } as Record<string,string[]>)[hunt?.target ?? ""];
    if (hunt && prey && !isBossZone) {
      // Even when only one enemy fits each encounter, the hunt must be finishable.
      const minimum = Math.ceil(hunt.count/template.zones.length);
      while (sockets.length<minimum) {
        sockets.push({...sockets[0],id:`socket_${idx}_${sockets.length}`,progressionOrder:sockets.length});
      }
      for (const socket of sockets) socket.enemyPool=prey;
    }
    
    return {
      id: zoneId,
      order: idx,
      name: zone.name,
      description: `${zone.name} - ${zone.theme} terrain`,
      biome: THEME_TO_BIOME[zone.theme] || 'forest',
      openSky: zone.openSky,
      size: zone.size,
      dimensions: {
        minWidth: zone.size === 'small' ? 20 : zone.size === 'medium' ? 30 : 40,
        maxWidth: zone.size === 'small' ? 25 : zone.size === 'medium' ? 40 : 50,
        minHeight: zone.size === 'small' ? 20 : zone.size === 'medium' ? 30 : 40,
        maxHeight: zone.size === 'small' ? 25 : zone.size === 'medium' ? 40 : 50
      },
      terrainOverrides: {},
      objectDensity: ENCOUNTER_DENSITY_VALUES[zone.encounterDensity],
      objectOverrides: {},
      visualKit: createVisualKit(zone.theme),
      encounterSockets: sockets,
      progressionGates: createProgressionGates(idx, nextZoneId, zone.portalGateItem),
      portalLocations: createPortalSpecs(idx, template.zones.length, zoneId, nextZoneId, prevZoneId),
      loreNodes: [],
      isBossZone: !!isBossZone,
      bossSpec: isBossZone && template.bossId ? createBossSpec(template.bossId) : undefined
    };
  });

  const crBase = template.difficulty === 'starter' ? 0.5 : 
                 template.difficulty === 'intermediate' ? 2 :
                 template.difficulty === 'advanced' ? 4 : 6;

  const rewards: QuestRewards = {
    gold: { min: Math.floor(template.rewards.gold * 0.8), max: Math.floor(template.rewards.gold * 1.2) },
    xp: template.rewards.xp,
    guaranteedItems: template.rewards.items || [],
    lootTableRolls: template.bossId ? 3 : 1,
    reputationGain: template.difficulty === 'boss' ? 100 : 25
  };

  return {
    id: template.id,
    name: template.name,
    description: template.description,
    shortDescription: template.description.slice(0, 100),
    type: template.bossId ? 'boss' : 'hunt',
    difficulty: DIFFICULTY_MAP[template.difficulty],
    recommendedLevel: [1, 5],
    estimatedDuration: template.bossId ? '45-60 min' : '20-30 min',
    zones,
    crCurve: {
      zone1: [crBase, crBase + 1],
      zone2: [crBase + 0.5, crBase + 1.5],
      zone3: [crBase + 1, crBase + 2],
      zone4: [crBase + 2, crBase + 3]
    },
    encounterDensity: {
      zone1: ENCOUNTER_DENSITY_VALUES[template.zones[0]?.encounterDensity || 'low'],
      zone2: ENCOUNTER_DENSITY_VALUES[template.zones[1]?.encounterDensity || 'medium'],
      zone3: ENCOUNTER_DENSITY_VALUES[template.zones[2]?.encounterDensity || 'high'],
      zone4: 0.2
    },
    echoWispDensity: {
      zone1: 0.1,
      zone2: 0.15,
      zone3: 0.2,
      zone4: 0.25
    },
    enemyTheme: {
      primaryPool: ['goblin', 'skeleton', 'wolf'],
      secondaryPool: ['orc', 'ghoul', 'spider'],
      bossPool: template.bossId ? [template.bossId] : [],
      themeWeight: 0.7
    },
    rewards,
    prerequisiteQuests: [],
    unlockableQuests: [],
    innDialogue: {
      available: `${template.name} awaits brave adventurers.`,
      accepted: `Good luck on ${template.name}!`,
      completed: `${template.name} is complete! Well done!`,
      failed: `${template.name} proved too difficult this time.`
    },
    seedModifiers: {
      questId: template.id,
      replayVariance: 0.3
    }
  };
}

export type { QuestTemplate, ZoneTemplate, QuestObjective, QuestReward };
