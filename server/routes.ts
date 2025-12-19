import type { Express } from "express";
import { createServer, type Server } from "http";
import fs from "fs";
import path from "path";
import { storage, type IStorage } from "./storage";
import { setupAuth, isAuthenticated } from "./auth";
import { type CombatContext, type NPCCombatState, decideNPCAction } from "./npcAI";
import { registerTradeSkillRoutes } from "./tradeSkillRoutes";
import { getRacialSpells, getAllRacialSpellsForRace } from "@shared/racialSpells";
import { 
  insertCharacterSchema, 
  insertGameSessionSchema,
  insertGameStateSchema,
  insertChatMessageSchema,
  insertSoloSessionSchema,
  insertSoloMapSchema,
  insertSoloEncounterSchema,
  insertSoloLogSchema,
  type HexCell,
  type MonsterInstance,
  type MonsterAction,
  type InitiativeEntry,
  type DiceRoll,
  type CombatState,
  type CombatantTurnState,
  type Character,
  type EquipmentSlots,
  type TreasureRoll,
  type DeathSaveState,
  type ActiveCondition,
  type ConcentrationState,
  type CoverType,
  type TerrainFeature,
  XP_THRESHOLDS,
  CR_XP,
  getVisionRangeInHexes,
  getHexesInVisionRange,
  getHexesInVisionRangeWithBlocking,
  getCoverFromLineOfFire,
  TERRAIN_FEATURE_REGISTRY,
  ENVIRONMENT_FEATURES,
  getRacialTraits,
  hasRacialResistance,
  hasRacialImmunity,
  type DamageType
} from "@shared/schema";
import {
  CONDITIONS,
  rollDeathSave,
  createInitialDeathSaveState,
  checkInstantDeath,
  resolveAdvantageDisadvantage,
  rollWithAdvantage,
  rollWithDisadvantage,
  calculateAttackAdvantageState,
  calculateACWithCover,
  resolveAttackRoll,
  checkOpportunityAttack,
  calculateConcentrationDC,
  rollConcentrationSave,
  rollInitiative as rollCombatInitiative,
  sortInitiativeOrder,
  resolveGrapple,
  resolveShove,
  calculateMovementCost,
  getStandFromProneCost,
  COMBAT_ACTIONS,
  COVER_TYPES,
  type ConditionId,
  hexDistance,
  isTargetInSpellRange,
  isSelfOnlySpell,
  type HexPosition,
  getHexNeighbors
} from "@shared/combat";
import { 
  calculateAC, 
  getCharacterCombatStats,
  getAbilityMod as getAbilityModShared,
  getProficiencyBonus,
  calculateAttackBonus,
  calculateDamageBonus,
  getWeaponDamage,
  getSpellDamageModifiers
} from "@shared/combatStats";
import { 
  calculateEquipmentStats,
  type CharacterInventoryItem
} from "@shared/equipment";
import {
  getSpellEffect,
  calculateSpellDamage,
  calculateSpellHealing,
  getCantripDamageDice,
  findLowestAvailableSlot,
  consumeSpellSlot,
  getSpellcastingInfo,
  getSpellSlots,
  CLASS_SPELLCASTING,
  type SpellEffect
} from "@shared/spellcasting";
import { ZodError } from "zod";
import OpenAI from "openai";
import {
  getSpells,
  getSpellByName,
  getMonsters,
  getMonsterByName,
  getClasses,
  getClassByName,
  getRaces,
  getRaceByName,
  getEquipment,
  getMagicItems,
  getMagicItemBySlug,
  getAllMagicItems,
  getConditions,
  getRelevantRulesContext,
  formatSpellForAI,
  formatMonsterForAI,
  getAllRacesDetailed,
  getRaceDetailed,
  getAllClassesDetailed,
  getClassDetailed,
  getAllBackgrounds,
  getBackgroundDetailed
} from "./dndApi";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

const MAX_CHARACTERS_PER_USER = 5;

// Helper function to get ability modifier from character stats
function getAbilityModifier(stats: any, abilityName: string): number {
  if (!stats) return 0;
  const abilityMap: Record<string, string> = {
    'STR': 'strength',
    'DEX': 'dexterity',
    'CON': 'constitution',
    'INT': 'intelligence',
    'WIS': 'wisdom',
    'CHA': 'charisma',
    'Strength': 'strength',
    'Dexterity': 'dexterity',
    'Constitution': 'constitution',
    'Intelligence': 'intelligence',
    'Wisdom': 'wisdom',
    'Charisma': 'charisma'
  };
  const key = abilityMap[abilityName] || abilityName.toLowerCase();
  const score = stats[key] || 10;
  return Math.floor((score - 10) / 2);
}

// Helper function to roll dice
function rollDice(count: number, sides: number): number {
  let total = 0;
  for (let i = 0; i < count; i++) {
    total += Math.floor(Math.random() * sides) + 1;
  }
  return total;
}

// Helper function to derive map environment from description
function deriveEnvironmentFromDescription(description: string, campaignSetting?: string): string {
  const text = `${description || ''} ${campaignSetting || ''}`.toLowerCase();
  
  const environmentKeywords: Record<string, string[]> = {
    forest: ['forest', 'woods', 'grove', 'glade', 'trees', 'woodland', 'jungle'],
    cave: ['cave', 'cavern', 'underground', 'grotto', 'mine', 'tunnel'],
    swamp: ['swamp', 'marsh', 'bog', 'wetland', 'bayou', 'fen'],
    ruins: ['ruin', 'ancient', 'abandoned', 'crumbling', 'overgrown'],
    crypt: ['crypt', 'tomb', 'mausoleum', 'catacomb', 'cemetery', 'graveyard', 'undead'],
    temple: ['temple', 'shrine', 'sanctuary', 'chapel', 'altar', 'holy', 'sacred'],
    desert: ['desert', 'sand', 'dune', 'oasis', 'arid', 'scorching'],
    city: ['city', 'town', 'urban', 'streets', 'marketplace', 'tavern', 'inn'],
    village: ['village', 'hamlet', 'settlement', 'farm', 'cottage'],
    mountain: ['mountain', 'peak', 'cliff', 'rocky', 'highland', 'alpine'],
    coast: ['coast', 'beach', 'shore', 'harbor', 'port', 'sea', 'ocean', 'island'],
    dungeon: ['dungeon', 'castle', 'fortress', 'prison', 'keep', 'stronghold', 'tower']
  };
  
  for (const [environment, keywords] of Object.entries(environmentKeywords)) {
    if (keywords.some(keyword => text.includes(keyword))) {
      return environment;
    }
  }
  
  return 'dungeon';
}

// Helper function to select a random terrain feature for an environment
function selectTerrainFeature(environment: string): TerrainFeature | undefined {
  const features = ENVIRONMENT_FEATURES[environment] || ENVIRONMENT_FEATURES.dungeon;
  if (!features || features.length === 0) return undefined;
  
  const totalWeight = features.reduce((sum, f) => sum + f.weight, 0);
  const roll = Math.random() * totalWeight;
  let cumulative = 0;
  
  for (const f of features) {
    cumulative += f.weight;
    if (roll < cumulative) {
      return f.feature;
    }
  }
  
  return undefined;
}

// Helper function to generate a hex map procedurally
function generateHexMap(width: number, height: number, theme: string): HexCell[] {
  const cells: HexCell[] = [];
  
  const terrainWeights: Record<string, Record<string, number>> = {
    dungeon: { floor: 70, wall: 25, door: 3, chest: 2 },
    cave: { floor: 65, wall: 30, water: 3, chest: 2 },
    forest: { floor: 80, wall: 15, water: 3, chest: 2 },
    ruins: { floor: 60, wall: 30, door: 5, chest: 3, stairs: 2 },
    castle: { floor: 65, wall: 25, door: 7, chest: 2, stairs: 1 },
    crypt: { floor: 55, wall: 35, door: 5, chest: 3, stairs: 2 },
    swamp: { floor: 60, wall: 10, water: 25, chest: 2, lava: 0, pit: 3 },
    temple: { floor: 65, wall: 25, door: 5, chest: 3, stairs: 2 },
    desert: { floor: 85, wall: 10, water: 2, chest: 3 },
    city: { floor: 70, wall: 25, door: 3, chest: 2 },
    village: { floor: 75, wall: 15, door: 5, chest: 3, water: 2 },
    mountain: { floor: 55, wall: 35, water: 5, chest: 2, pit: 3 },
    coast: { floor: 50, wall: 15, water: 30, chest: 3, pit: 2 },
  };
  
  const weights = terrainWeights[theme] || terrainWeights.dungeon;
  
  // Feature density varies by environment (percentage of floor tiles that get features)
  const featureDensity: Record<string, number> = {
    dungeon: 0.12,
    cave: 0.18,
    forest: 0.25,
    swamp: 0.15,
    ruins: 0.20,
    crypt: 0.15,
    temple: 0.18,
    desert: 0.10,
    city: 0.15,
    village: 0.12,
    mountain: 0.22,
    coast: 0.12,
  };
  
  const density = featureDensity[theme] || 0.12;
  
  for (let r = 0; r < height; r++) {
    for (let q = 0; q < width; q++) {
      // Create border walls
      const isBorder = q === 0 || q === width - 1 || r === 0 || r === height - 1;
      
      if (isBorder) {
        cells.push({
          q, r,
          terrain: 'wall',
          walkable: false,
          blocksVision: true,
          cover: 'full',
          textureVariant: Math.floor(Math.random() * 4)
        });
        continue;
      }
      
      // Weighted random terrain selection
      const roll = Math.random() * 100;
      let cumulative = 0;
      let selectedTerrain: HexCell['terrain'] = 'floor';
      
      for (const [terrain, weight] of Object.entries(weights)) {
        cumulative += weight;
        if (roll < cumulative) {
          selectedTerrain = terrain as HexCell['terrain'];
          break;
        }
      }
      
      // Determine base walkability
      let walkable = !['wall', 'water', 'lava', 'pit'].includes(selectedTerrain);
      let blocksVision = selectedTerrain === 'wall';
      let cover: CoverType = selectedTerrain === 'wall' ? 'full' : 'none';
      let difficultTerrain = selectedTerrain === 'water' || selectedTerrain === 'lava';
      let feature: TerrainFeature | undefined = undefined;
      
      // Add contents for special tiles
      let contents: string | undefined;
      if (selectedTerrain === 'chest') {
        contents = 'treasure';
        selectedTerrain = 'floor'; // Chest is on a floor tile
      } else if (Math.random() < 0.05 && walkable) {
        contents = 'monster_spawn';
      }
      
      // Add terrain features to floor tiles (not on special content tiles)
      if (selectedTerrain === 'floor' && !contents && Math.random() < density) {
        feature = selectTerrainFeature(theme);
        if (feature && feature !== 'none') {
          const props = TERRAIN_FEATURE_REGISTRY[feature];
          if (props) {
            walkable = props.walkable;
            blocksVision = props.blocksVision;
            cover = props.cover;
            difficultTerrain = props.difficultTerrain;
          }
        }
      }
      
      cells.push({
        q, r,
        terrain: selectedTerrain,
        walkable,
        contents,
        cover,
        difficultTerrain,
        feature,
        blocksVision,
        textureVariant: Math.floor(Math.random() * 4)
      });
    }
  }
  
  // Ensure starting area is walkable and clear of obstacles
  const startCells = cells.filter(c => c.q >= 1 && c.q <= 3 && c.r >= 1 && c.r <= 3);
  startCells.forEach(c => {
    c.terrain = 'floor';
    c.walkable = true;
    c.contents = undefined;
    c.feature = undefined;
    c.blocksVision = false;
    c.cover = 'none';
    c.difficultTerrain = false;
  });
  
  // Add a rest area somewhere on the map
  const restAreaCandidates = cells.filter(c => 
    c.walkable && !c.contents && !c.feature && 
    c.q > 5 && c.r > 5 && c.q < width - 3 && c.r < height - 3
  );
  if (restAreaCandidates.length > 0) {
    const restCell = restAreaCandidates[Math.floor(Math.random() * restAreaCandidates.length)];
    restCell.contents = 'rest_area';
  }
  
  return cells;
}

// Zone exit interface for transitions between areas
interface ZoneExit {
  q: number;
  r: number;
  targetZone: string;
  targetEnvironment: string;
  description: string;
}

// Available zone themes for transitions
const ZONE_THEMES = [
  { name: 'Forest Path', environment: 'forest', description: 'A winding trail leads into a dense forest' },
  { name: 'Beach Cove', environment: 'coast', description: 'The sound of crashing waves beckons from a sandy shore' },
  { name: 'Mountain Pass', environment: 'mountain', description: 'A rugged path climbs into the misty peaks' },
  { name: 'Swamp Trail', environment: 'swamp', description: 'A murky path winds through fog-shrouded wetlands' },
  { name: 'Desert Expanse', environment: 'desert', description: 'Endless dunes shimmer in the heat' },
  { name: 'Ancient Ruins', environment: 'ruins', description: 'Crumbling stone structures hint at a forgotten civilization' },
  { name: 'Dark Cave', environment: 'cave', description: 'A yawning cavern opens into darkness' },
  { name: 'Haunted Crypt', environment: 'crypt', description: 'Stone steps descend into the musty depths' },
  { name: 'Castle Gate', environment: 'castle', description: 'Weathered towers rise above the trees' },
  { name: 'Village Road', environment: 'village', description: 'A well-worn path leads toward scattered buildings' },
  { name: 'Temple Grounds', environment: 'temple', description: 'Sacred architecture emerges from the wilderness' },
  { name: 'City Streets', environment: 'city', description: 'The bustle of urban life awaits ahead' },
];

// Generate zone exits at map edges for transitioning to new areas
function generateZoneExits(width: number, height: number, currentTheme: string): ZoneExit[] {
  const exits: ZoneExit[] = [];
  
  // Filter out the current theme to prevent transitioning to same zone type
  const availableThemes = ZONE_THEMES.filter(t => t.environment !== currentTheme);
  
  // Place 3-4 exits at various map edges
  const exitPositions = [
    // North edge (top)
    { q: Math.floor(width / 2), r: 0, edge: 'north' },
    // East edge (right)  
    { q: width - 1, r: Math.floor(height / 2), edge: 'east' },
    // South edge (bottom)
    { q: Math.floor(width / 2), r: height - 1, edge: 'south' },
    // West edge (left) - skip as it's near spawn
  ];
  
  // Shuffle and pick 2-3 exits
  const shuffled = exitPositions.sort(() => Math.random() - 0.5);
  const numExits = 2 + Math.floor(Math.random() * 2); // 2-3 exits
  
  for (let i = 0; i < Math.min(numExits, shuffled.length); i++) {
    const pos = shuffled[i];
    const theme = availableThemes[Math.floor(Math.random() * availableThemes.length)];
    
    // Offset position slightly from edge to ensure walkability
    let adjustedQ = pos.q;
    let adjustedR = pos.r;
    
    if (pos.edge === 'north') adjustedR = 1;
    if (pos.edge === 'south') adjustedR = height - 2;
    if (pos.edge === 'east') adjustedQ = width - 2;
    if (pos.edge === 'west') adjustedQ = 1;
    
    exits.push({
      q: adjustedQ,
      r: adjustedR,
      targetZone: theme.name,
      targetEnvironment: theme.environment,
      description: theme.description
    });
  }
  
  return exits;
}

// Generate random mission rewards based on character level
interface MissionReward {
  type: 'gold' | 'item' | 'bonus_xp';
  name: string;
  description: string;
  value: number;
  rarity?: string;
}

function generateMissionRewards(characterLevel: number): MissionReward[] {
  const rewards: MissionReward[] = [];
  
  // Gold reward option
  const baseGold = characterLevel * 25;
  const goldVariation = Math.floor(Math.random() * characterLevel * 10);
  rewards.push({
    type: 'gold',
    name: 'Gold Coins',
    description: `A pouch containing ${baseGold + goldVariation} gold pieces`,
    value: baseGold + goldVariation
  });
  
  // Magic item reward option (rarity based on level)
  const itemRarities = [
    { rarity: 'common', minLevel: 1, maxLevel: 4, items: ['Potion of Healing', 'Scroll of Protection', 'Bag of Holding', 'Cloak of Billowing'] },
    { rarity: 'uncommon', minLevel: 3, maxLevel: 8, items: ['Boots of Elvenkind', 'Cloak of Protection', 'Gauntlets of Ogre Power', 'Ring of Jumping'] },
    { rarity: 'rare', minLevel: 5, maxLevel: 12, items: ['Flame Tongue Sword', 'Ring of Protection', 'Amulet of Health', 'Belt of Giant Strength'] },
    { rarity: 'very rare', minLevel: 10, maxLevel: 20, items: ['Staff of Power', 'Ring of Regeneration', 'Vorpal Sword', 'Robe of Stars'] }
  ];
  
  const eligibleRarities = itemRarities.filter(r => characterLevel >= r.minLevel && characterLevel <= r.maxLevel);
  if (eligibleRarities.length > 0) {
    const selectedRarity = eligibleRarities[Math.floor(Math.random() * eligibleRarities.length)];
    const selectedItem = selectedRarity.items[Math.floor(Math.random() * selectedRarity.items.length)];
    rewards.push({
      type: 'item',
      name: selectedItem,
      description: `A ${selectedRarity.rarity} magic item`,
      value: 0,
      rarity: selectedRarity.rarity
    });
  }
  
  // Bonus XP reward option
  const bonusXP = characterLevel * 50 + Math.floor(Math.random() * characterLevel * 25);
  rewards.push({
    type: 'bonus_xp',
    name: 'Combat Training',
    description: `Learn from your adventure and gain ${bonusXP} bonus experience`,
    value: bonusXP
  });
  
  return rewards;
}

// Helper function to persist NPC party member HP after combat ends
async function persistNpcPartyMemberHp(combatState: any, storage: IStorage): Promise<void> {
  const npcPartyMembers = combatState?.npcPartyMembers || [];
  for (const npc of npcPartyMembers) {
    if (npc.id && typeof npc.currentHp === 'number') {
      try {
        await storage.updatePartyMember(npc.id, { 
          currentHp: npc.currentHp,
          tempHp: npc.tempHp || 0,
          spellSlots: npc.spellSlots || {},
          classResources: npc.classResources || {},
          conditions: npc.conditions || []
        });
      } catch (err) {
        console.error(`Failed to persist NPC ${npc.name} HP:`, err);
      }
    }
  }
}

// PHB Monster Templates with full stats for combat
const MONSTER_TEMPLATES: Record<string, Omit<MonsterInstance, 'id' | 'position' | 'movementRemaining' | 'actionUsed' | 'bonusActionUsed' | 'reactionUsed'>> = {
  goblin: {
    monsterId: 'goblin',
    name: 'Goblin',
    currentHp: 7,
    maxHp: 7,
    ac: 15,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 8, dex: 14, con: 10, int: 10, wis: 8, cha: 8,
    actions: [
      { name: 'Scimitar', attackBonus: 4, damage: '1d6+2', damageType: 'slashing', range: '5 ft' },
      { name: 'Shortbow', attackBonus: 4, damage: '1d6+2', damageType: 'piercing', range: '80 ft' }
    ]
  },
  skeleton: {
    monsterId: 'skeleton',
    name: 'Skeleton',
    currentHp: 13,
    maxHp: 13,
    ac: 13,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 10, dex: 14, con: 15, int: 6, wis: 8, cha: 5,
    actions: [
      { name: 'Shortsword', attackBonus: 4, damage: '1d6+2', damageType: 'piercing', range: '5 ft' },
      { name: 'Shortbow', attackBonus: 4, damage: '1d6+2', damageType: 'piercing', range: '80 ft' }
    ]
  },
  orc: {
    monsterId: 'orc',
    name: 'Orc',
    currentHp: 15,
    maxHp: 15,
    ac: 13,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 16, dex: 12, con: 16, int: 7, wis: 11, cha: 10,
    actions: [
      { name: 'Greataxe', attackBonus: 5, damage: '1d12+3', damageType: 'slashing', range: '5 ft' },
      { name: 'Javelin', attackBonus: 5, damage: '1d6+3', damageType: 'piercing', range: '30 ft' }
    ]
  },
  zombie: {
    monsterId: 'zombie',
    name: 'Zombie',
    currentHp: 22,
    maxHp: 22,
    ac: 8,
    speed: 20,
    conditions: [],
    isHostile: true,
    str: 13, dex: 6, con: 16, int: 3, wis: 6, cha: 5,
    actions: [
      { name: 'Slam', attackBonus: 3, damage: '1d6+1', damageType: 'bludgeoning', range: '5 ft' }
    ]
  },
  wolf: {
    monsterId: 'wolf',
    name: 'Wolf',
    currentHp: 11,
    maxHp: 11,
    ac: 13,
    speed: 40,
    conditions: [],
    isHostile: true,
    str: 12, dex: 15, con: 12, int: 3, wis: 12, cha: 6,
    actions: [
      { name: 'Bite', attackBonus: 4, damage: '2d4+2', damageType: 'piercing', range: '5 ft', description: 'DC 11 STR save or knocked prone' }
    ]
  },
  giant_spider: {
    monsterId: 'giant_spider',
    name: 'Giant Spider',
    currentHp: 26,
    maxHp: 26,
    ac: 14,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 14, dex: 16, con: 12, int: 2, wis: 11, cha: 4,
    actions: [
      { name: 'Bite', attackBonus: 5, damage: '1d8+3', damageType: 'piercing', range: '5 ft', description: 'Plus 2d8 poison damage, DC 11 CON save for half' },
      { name: 'Web', attackBonus: 5, damage: '0', range: '30 ft', description: 'Target is restrained, DC 12 STR to escape', recharge: '5-6' }
    ]
  },
  bandit: {
    monsterId: 'bandit',
    name: 'Bandit',
    currentHp: 11,
    maxHp: 11,
    ac: 12,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 11, dex: 12, con: 12, int: 10, wis: 10, cha: 10,
    actions: [
      { name: 'Scimitar', attackBonus: 3, damage: '1d6+1', damageType: 'slashing', range: '5 ft' },
      { name: 'Light Crossbow', attackBonus: 3, damage: '1d8+1', damageType: 'piercing', range: '80 ft' }
    ]
  },
  cultist: {
    monsterId: 'cultist',
    name: 'Cultist',
    currentHp: 9,
    maxHp: 9,
    ac: 12,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 11, dex: 12, con: 10, int: 10, wis: 11, cha: 10,
    actions: [
      { name: 'Scimitar', attackBonus: 3, damage: '1d6+1', damageType: 'slashing', range: '5 ft' }
    ]
  },
  kobold: {
    monsterId: 'kobold',
    name: 'Kobold',
    currentHp: 5,
    maxHp: 5,
    ac: 12,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 7, dex: 15, con: 9, int: 8, wis: 7, cha: 8,
    actions: [
      { name: 'Dagger', attackBonus: 4, damage: '1d4+2', damageType: 'piercing', range: '5 ft' },
      { name: 'Sling', attackBonus: 4, damage: '1d4+2', damageType: 'bludgeoning', range: '30 ft' }
    ]
  },
  hobgoblin: {
    monsterId: 'hobgoblin',
    name: 'Hobgoblin',
    currentHp: 11,
    maxHp: 11,
    ac: 18,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 13, dex: 12, con: 12, int: 10, wis: 10, cha: 9,
    actions: [
      { name: 'Longsword', attackBonus: 3, damage: '1d10+1', damageType: 'slashing', range: '5 ft' },
      { name: 'Longbow', attackBonus: 3, damage: '1d8+1', damageType: 'piercing', range: '150 ft' }
    ]
  },
  gnoll: {
    monsterId: 'gnoll',
    name: 'Gnoll',
    currentHp: 22,
    maxHp: 22,
    ac: 15,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 14, dex: 12, con: 11, int: 6, wis: 10, cha: 7,
    actions: [
      { name: 'Bite', attackBonus: 4, damage: '1d4+2', damageType: 'piercing', range: '5 ft' },
      { name: 'Spear', attackBonus: 4, damage: '1d6+2', damageType: 'piercing', range: '5 ft' }
    ]
  },
  bugbear: {
    monsterId: 'bugbear',
    name: 'Bugbear',
    currentHp: 27,
    maxHp: 27,
    ac: 16,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 15, dex: 14, con: 13, int: 8, wis: 11, cha: 9,
    actions: [
      { name: 'Morningstar', attackBonus: 4, damage: '2d8+2', damageType: 'piercing', range: '5 ft' },
      { name: 'Javelin', attackBonus: 4, damage: '1d6+2', damageType: 'piercing', range: '30 ft' }
    ]
  },
  ghoul: {
    monsterId: 'ghoul',
    name: 'Ghoul',
    currentHp: 22,
    maxHp: 22,
    ac: 12,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 13, dex: 15, con: 10, int: 7, wis: 10, cha: 6,
    actions: [
      { name: 'Bite', attackBonus: 2, damage: '2d6+2', damageType: 'piercing', range: '5 ft' },
      { name: 'Claws', attackBonus: 4, damage: '2d4+2', damageType: 'slashing', range: '5 ft', description: 'DC 10 CON save or paralyzed for 1 minute' }
    ]
  },
  specter: {
    monsterId: 'specter',
    name: 'Specter',
    currentHp: 22,
    maxHp: 22,
    ac: 12,
    speed: 50,
    conditions: [],
    isHostile: true,
    str: 1, dex: 14, con: 11, int: 10, wis: 10, cha: 11,
    actions: [
      { name: 'Life Drain', attackBonus: 4, damage: '3d6', damageType: 'necrotic', range: '5 ft', description: 'DC 10 CON save or max HP reduced by damage dealt' }
    ]
  },
  ogre: {
    monsterId: 'ogre',
    name: 'Ogre',
    currentHp: 59,
    maxHp: 59,
    ac: 11,
    speed: 40,
    conditions: [],
    isHostile: true,
    str: 19, dex: 8, con: 16, int: 5, wis: 7, cha: 7,
    actions: [
      { name: 'Greatclub', attackBonus: 6, damage: '2d8+4', damageType: 'bludgeoning', range: '5 ft' },
      { name: 'Javelin', attackBonus: 6, damage: '2d6+4', damageType: 'piercing', range: '30 ft' }
    ]
  },
  ghast: {
    monsterId: 'ghast',
    name: 'Ghast',
    currentHp: 36,
    maxHp: 36,
    ac: 13,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 16, dex: 17, con: 10, int: 11, wis: 10, cha: 8,
    actions: [
      { name: 'Bite', attackBonus: 3, damage: '2d8+3', damageType: 'piercing', range: '5 ft' },
      { name: 'Claws', attackBonus: 5, damage: '2d6+3', damageType: 'slashing', range: '5 ft', description: 'DC 10 CON save or paralyzed' }
    ]
  },
  gargoyle: {
    monsterId: 'gargoyle',
    name: 'Gargoyle',
    currentHp: 52,
    maxHp: 52,
    ac: 15,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 15, dex: 11, con: 16, int: 6, wis: 11, cha: 7,
    actions: [
      { name: 'Bite', attackBonus: 4, damage: '1d6+2', damageType: 'piercing', range: '5 ft' },
      { name: 'Claws', attackBonus: 4, damage: '1d6+2', damageType: 'slashing', range: '5 ft' }
    ]
  },
  wight: {
    monsterId: 'wight',
    name: 'Wight',
    currentHp: 45,
    maxHp: 45,
    ac: 14,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 15, dex: 14, con: 16, int: 10, wis: 13, cha: 15,
    actions: [
      { name: 'Longsword', attackBonus: 4, damage: '1d10+2', damageType: 'slashing', range: '5 ft' },
      { name: 'Life Drain', attackBonus: 4, damage: '1d6+2', damageType: 'necrotic', range: '5 ft', description: 'DC 13 CON save or max HP reduced' }
    ]
  },
  minotaur: {
    monsterId: 'minotaur',
    name: 'Minotaur',
    currentHp: 76,
    maxHp: 76,
    ac: 14,
    speed: 40,
    conditions: [],
    isHostile: true,
    str: 18, dex: 11, con: 16, int: 6, wis: 16, cha: 9,
    actions: [
      { name: 'Greataxe', attackBonus: 6, damage: '2d12+4', damageType: 'slashing', range: '5 ft' },
      { name: 'Gore', attackBonus: 6, damage: '2d8+4', damageType: 'piercing', range: '5 ft' }
    ]
  },
  owlbear: {
    monsterId: 'owlbear',
    name: 'Owlbear',
    currentHp: 59,
    maxHp: 59,
    ac: 13,
    speed: 40,
    conditions: [],
    isHostile: true,
    str: 20, dex: 12, con: 17, int: 3, wis: 12, cha: 7,
    actions: [
      { name: 'Beak', attackBonus: 7, damage: '1d10+5', damageType: 'piercing', range: '5 ft' },
      { name: 'Claws', attackBonus: 7, damage: '2d8+5', damageType: 'slashing', range: '5 ft' }
    ]
  },
  werewolf: {
    monsterId: 'werewolf',
    name: 'Werewolf',
    currentHp: 58,
    maxHp: 58,
    ac: 12,
    speed: 40,
    conditions: [],
    isHostile: true,
    str: 15, dex: 13, con: 14, int: 10, wis: 11, cha: 10,
    actions: [
      { name: 'Bite', attackBonus: 4, damage: '1d8+2', damageType: 'piercing', range: '5 ft', description: 'DC 12 CON save or cursed with lycanthropy' },
      { name: 'Claws', attackBonus: 4, damage: '2d4+2', damageType: 'slashing', range: '5 ft' }
    ]
  },
  ettin: {
    monsterId: 'ettin',
    name: 'Ettin',
    currentHp: 85,
    maxHp: 85,
    ac: 12,
    speed: 40,
    conditions: [],
    isHostile: true,
    str: 21, dex: 8, con: 17, int: 6, wis: 10, cha: 8,
    actions: [
      { name: 'Battleaxe', attackBonus: 7, damage: '2d8+5', damageType: 'slashing', range: '5 ft' },
      { name: 'Morningstar', attackBonus: 7, damage: '2d8+5', damageType: 'piercing', range: '5 ft' }
    ]
  },
  ghost: {
    monsterId: 'ghost',
    name: 'Ghost',
    currentHp: 45,
    maxHp: 45,
    ac: 11,
    speed: 40,
    conditions: [],
    isHostile: true,
    str: 7, dex: 13, con: 10, int: 10, wis: 12, cha: 17,
    actions: [
      { name: 'Withering Touch', attackBonus: 5, damage: '4d6+3', damageType: 'necrotic', range: '5 ft' },
      { name: 'Horrifying Visage', attackBonus: 0, damage: '0', range: '60 ft', description: 'DC 13 WIS save or frightened and aged 1d4x10 years' }
    ]
  },
  troll: {
    monsterId: 'troll',
    name: 'Troll',
    currentHp: 84,
    maxHp: 84,
    ac: 15,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 18, dex: 13, con: 20, int: 7, wis: 9, cha: 7,
    actions: [
      { name: 'Bite', attackBonus: 7, damage: '1d6+4', damageType: 'piercing', range: '5 ft' },
      { name: 'Claws', attackBonus: 7, damage: '2d6+4', damageType: 'slashing', range: '5 ft' }
    ]
  },
  wraith: {
    monsterId: 'wraith',
    name: 'Wraith',
    currentHp: 67,
    maxHp: 67,
    ac: 13,
    speed: 60,
    conditions: [],
    isHostile: true,
    str: 6, dex: 16, con: 16, int: 12, wis: 14, cha: 15,
    actions: [
      { name: 'Life Drain', attackBonus: 6, damage: '4d8+3', damageType: 'necrotic', range: '5 ft', description: 'DC 14 CON save or max HP reduced' }
    ]
  },
  chimera: {
    monsterId: 'chimera',
    name: 'Chimera',
    currentHp: 114,
    maxHp: 114,
    ac: 14,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 19, dex: 11, con: 19, int: 3, wis: 14, cha: 10,
    actions: [
      { name: 'Bite', attackBonus: 7, damage: '2d6+4', damageType: 'piercing', range: '5 ft' },
      { name: 'Horns', attackBonus: 7, damage: '1d12+4', damageType: 'bludgeoning', range: '5 ft' },
      { name: 'Fire Breath', attackBonus: 0, damage: '7d8', damageType: 'fire', range: '15 ft cone', description: 'DC 15 DEX save for half', recharge: '5-6' }
    ]
  },
  oni: {
    monsterId: 'oni',
    name: 'Oni',
    currentHp: 110,
    maxHp: 110,
    ac: 16,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 19, dex: 11, con: 16, int: 14, wis: 12, cha: 15,
    actions: [
      { name: 'Glaive', attackBonus: 7, damage: '2d10+4', damageType: 'slashing', range: '10 ft' },
      { name: 'Claw', attackBonus: 7, damage: '1d8+4', damageType: 'slashing', range: '5 ft' }
    ]
  },
  hydra: {
    monsterId: 'hydra',
    name: 'Hydra',
    currentHp: 172,
    maxHp: 172,
    ac: 15,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 20, dex: 12, con: 20, int: 2, wis: 10, cha: 7,
    actions: [
      { name: 'Bite (x5)', attackBonus: 8, damage: '1d10+5', damageType: 'piercing', range: '10 ft', description: 'Multiple heads - can attack up to 5 times' }
    ]
  },
  young_red_dragon: {
    monsterId: 'young_red_dragon',
    name: 'Young Red Dragon',
    currentHp: 178,
    maxHp: 178,
    ac: 18,
    speed: 40,
    conditions: [],
    isHostile: true,
    str: 23, dex: 10, con: 21, int: 14, wis: 11, cha: 19,
    actions: [
      { name: 'Bite', attackBonus: 10, damage: '2d10+6', damageType: 'piercing', range: '10 ft' },
      { name: 'Claw', attackBonus: 10, damage: '2d6+6', damageType: 'slashing', range: '5 ft' },
      { name: 'Fire Breath', attackBonus: 0, damage: '16d6', damageType: 'fire', range: '30 ft cone', description: 'DC 17 DEX save for half', recharge: '5-6' }
    ]
  },
  bandit_captain: {
    monsterId: 'bandit_captain',
    name: 'Bandit Captain',
    currentHp: 65,
    maxHp: 65,
    ac: 15,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 15, dex: 16, con: 14, int: 14, wis: 11, cha: 14,
    actions: [
      { name: 'Scimitar', attackBonus: 5, damage: '1d6+3', damageType: 'slashing', range: '5 ft' },
      { name: 'Dagger', attackBonus: 5, damage: '1d4+3', damageType: 'piercing', range: '20 ft' }
    ]
  },
  salamander: {
    monsterId: 'salamander',
    name: 'Salamander',
    currentHp: 90,
    maxHp: 90,
    ac: 15,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 18, dex: 14, con: 15, int: 11, wis: 10, cha: 12,
    actions: [
      { name: 'Spear', attackBonus: 7, damage: '2d6+4', damageType: 'piercing', range: '5 ft', description: 'Plus 1d6 fire damage' },
      { name: 'Tail', attackBonus: 7, damage: '2d6+4', damageType: 'bludgeoning', range: '10 ft', description: 'Plus 2d6 fire damage and grapple' }
    ]
  },
  cyclops: {
    monsterId: 'cyclops',
    name: 'Cyclops',
    currentHp: 138,
    maxHp: 138,
    ac: 14,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 22, dex: 11, con: 20, int: 8, wis: 6, cha: 10,
    actions: [
      { name: 'Greatclub', attackBonus: 9, damage: '3d8+6', damageType: 'bludgeoning', range: '10 ft' },
      { name: 'Rock', attackBonus: 9, damage: '4d10+6', damageType: 'bludgeoning', range: '120 ft' }
    ]
  },
  shield_guardian: {
    monsterId: 'shield_guardian',
    name: 'Shield Guardian',
    currentHp: 142,
    maxHp: 142,
    ac: 17,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 18, dex: 8, con: 18, int: 7, wis: 10, cha: 3,
    actions: [
      { name: 'Fist', attackBonus: 7, damage: '2d6+4', damageType: 'bludgeoning', range: '5 ft' }
    ]
  },
  frost_giant: {
    monsterId: 'frost_giant',
    name: 'Frost Giant',
    currentHp: 138,
    maxHp: 138,
    ac: 15,
    speed: 40,
    conditions: [],
    isHostile: true,
    str: 23, dex: 9, con: 21, int: 9, wis: 10, cha: 12,
    actions: [
      { name: 'Greataxe', attackBonus: 9, damage: '3d12+6', damageType: 'slashing', range: '10 ft' },
      { name: 'Rock', attackBonus: 9, damage: '4d10+6', damageType: 'bludgeoning', range: '60 ft' }
    ]
  },
  fire_giant: {
    monsterId: 'fire_giant',
    name: 'Fire Giant',
    currentHp: 162,
    maxHp: 162,
    ac: 18,
    speed: 30,
    conditions: [],
    isHostile: true,
    str: 25, dex: 9, con: 23, int: 10, wis: 14, cha: 13,
    actions: [
      { name: 'Greatsword', attackBonus: 11, damage: '6d6+7', damageType: 'slashing', range: '10 ft' },
      { name: 'Rock', attackBonus: 11, damage: '4d10+7', damageType: 'bludgeoning', range: '60 ft' }
    ]
  },
  bone_devil: {
    monsterId: 'bone_devil',
    name: 'Bone Devil',
    currentHp: 142,
    maxHp: 142,
    ac: 19,
    speed: 40,
    conditions: [],
    isHostile: true,
    str: 18, dex: 16, con: 18, int: 13, wis: 14, cha: 16,
    actions: [
      { name: 'Claw', attackBonus: 8, damage: '1d8+4', damageType: 'slashing', range: '10 ft' },
      { name: 'Sting', attackBonus: 8, damage: '2d8+4', damageType: 'piercing', range: '10 ft', description: 'DC 14 CON save or 5d6 poison damage' }
    ]
  },
  aboleth: {
    monsterId: 'aboleth',
    name: 'Aboleth',
    currentHp: 135,
    maxHp: 135,
    ac: 17,
    speed: 10,
    conditions: [],
    isHostile: true,
    str: 21, dex: 9, con: 15, int: 18, wis: 15, cha: 18,
    actions: [
      { name: 'Tentacle', attackBonus: 9, damage: '2d6+5', damageType: 'bludgeoning', range: '10 ft', description: 'DC 14 CON save or diseased' },
      { name: 'Tail', attackBonus: 9, damage: '3d6+5', damageType: 'bludgeoning', range: '10 ft' }
    ]
  },
  beholder: {
    monsterId: 'beholder',
    name: 'Beholder',
    currentHp: 180,
    maxHp: 180,
    ac: 18,
    speed: 20,
    conditions: [],
    isHostile: true,
    str: 10, dex: 14, con: 18, int: 17, wis: 15, cha: 17,
    actions: [
      { name: 'Bite', attackBonus: 5, damage: '4d6', damageType: 'piercing', range: '5 ft' },
      { name: 'Eye Ray', attackBonus: 7, damage: '4d10', damageType: 'force', range: '120 ft', description: 'Random ray effect' }
    ]
  },
  adult_red_dragon: {
    monsterId: 'adult_red_dragon',
    name: 'Adult Red Dragon',
    currentHp: 256,
    maxHp: 256,
    ac: 19,
    speed: 40,
    conditions: [],
    isHostile: true,
    str: 27, dex: 10, con: 25, int: 16, wis: 13, cha: 21,
    actions: [
      { name: 'Bite', attackBonus: 14, damage: '2d10+8', damageType: 'piercing', range: '10 ft', description: 'Plus 2d6 fire damage' },
      { name: 'Claw', attackBonus: 14, damage: '2d6+8', damageType: 'slashing', range: '5 ft' },
      { name: 'Fire Breath', attackBonus: 0, damage: '18d6', damageType: 'fire', range: '60 ft cone', description: 'DC 21 DEX save for half', recharge: '5-6' }
    ]
  },
  ancient_red_dragon: {
    monsterId: 'ancient_red_dragon',
    name: 'Ancient Red Dragon',
    currentHp: 546,
    maxHp: 546,
    ac: 22,
    speed: 40,
    conditions: [],
    isHostile: true,
    str: 30, dex: 10, con: 29, int: 18, wis: 15, cha: 23,
    actions: [
      { name: 'Bite', attackBonus: 17, damage: '2d10+10', damageType: 'piercing', range: '15 ft', description: 'Plus 4d6 fire damage' },
      { name: 'Claw', attackBonus: 17, damage: '2d6+10', damageType: 'slashing', range: '10 ft' },
      { name: 'Fire Breath', attackBonus: 0, damage: '26d6', damageType: 'fire', range: '90 ft cone', description: 'DC 24 DEX save for half', recharge: '5-6' }
    ]
  }
};

// Monster XP values by CR (from D&D 5e DMG) - Expanded for all levels
const MONSTER_CR_XP: Record<string, { cr: number, xp: number }> = {
  // CR 1/8 (25 XP)
  bandit: { cr: 0.125, xp: 25 },
  cultist: { cr: 0.125, xp: 25 },
  kobold: { cr: 0.125, xp: 25 },
  // CR 1/4 (50 XP)
  goblin: { cr: 0.25, xp: 50 },
  skeleton: { cr: 0.25, xp: 50 },
  wolf: { cr: 0.25, xp: 50 },
  zombie: { cr: 0.25, xp: 50 },
  // CR 1/2 (100 XP)
  orc: { cr: 0.5, xp: 100 },
  hobgoblin: { cr: 0.5, xp: 100 },
  gnoll: { cr: 0.5, xp: 100 },
  // CR 1 (200 XP)
  giant_spider: { cr: 1, xp: 200 },
  bugbear: { cr: 1, xp: 200 },
  ghoul: { cr: 1, xp: 200 },
  specter: { cr: 1, xp: 200 },
  // CR 2 (450 XP)
  ogre: { cr: 2, xp: 450 },
  ghast: { cr: 2, xp: 450 },
  gargoyle: { cr: 2, xp: 450 },
  werewolf: { cr: 3, xp: 700 },
  // CR 3 (700 XP)
  wight: { cr: 3, xp: 700 },
  minotaur: { cr: 3, xp: 700 },
  owlbear: { cr: 3, xp: 700 },
  // CR 4 (1100 XP)
  ettin: { cr: 4, xp: 1100 },
  ghost: { cr: 4, xp: 1100 },
  bandit_captain: { cr: 2, xp: 450 },
  // CR 5 (1800 XP)
  troll: { cr: 5, xp: 1800 },
  wraith: { cr: 5, xp: 1800 },
  salamander: { cr: 5, xp: 1800 },
  // CR 6 (2300 XP)
  chimera: { cr: 6, xp: 2300 },
  cyclops: { cr: 6, xp: 2300 },
  // CR 7 (2900 XP)
  oni: { cr: 7, xp: 2900 },
  shield_guardian: { cr: 7, xp: 2900 },
  // CR 8 (3900 XP)
  hydra: { cr: 8, xp: 3900 },
  frost_giant: { cr: 8, xp: 3900 },
  // CR 9 (5000 XP)
  fire_giant: { cr: 9, xp: 5000 },
  bone_devil: { cr: 9, xp: 5000 },
  // CR 10+ (Boss tier)
  young_red_dragon: { cr: 10, xp: 5900 },
  aboleth: { cr: 10, xp: 5900 },
  beholder: { cr: 13, xp: 10000 },
  adult_red_dragon: { cr: 17, xp: 18000 },
  ancient_red_dragon: { cr: 24, xp: 62000 }
};

// Get encounter multiplier based on number of monsters (DMG pg 82)
function getEncounterMultiplier(monsterCount: number): number {
  if (monsterCount === 1) return 1;
  if (monsterCount === 2) return 1.5;
  if (monsterCount <= 6) return 2;
  if (monsterCount <= 10) return 2.5;
  if (monsterCount <= 14) return 3;
  return 4;
}

// Get XP threshold based on character level and difficulty
function getXPThreshold(level: number, difficulty: 'easy' | 'medium' | 'hard' | 'deadly'): number {
  const thresholds = XP_THRESHOLDS[level] || XP_THRESHOLDS[1];
  return thresholds[difficulty];
}

// Build an encounter with proper D&D 5e encounter tuning
function buildEncounter(
  characterLevel: number, 
  targetDifficulty: 'easy' | 'medium' | 'hard' | 'deadly' = 'medium'
): string[] {
  const xpBudget = getXPThreshold(characterLevel, targetDifficulty);
  const availableMonsters = Object.entries(MONSTER_CR_XP)
    .filter(([_, stats]) => stats.xp <= xpBudget * 0.6) // Single monster shouldn't exceed 60% of budget
    .sort((a, b) => b[1].xp - a[1].xp); // Sort by XP descending
  
  if (availableMonsters.length === 0) {
    return ['goblin']; // Fallback
  }
  
  const selected: string[] = [];
  let adjustedXP = 0;
  let attempts = 0;
  const maxAttempts = 20;
  
  while (adjustedXP < xpBudget * 0.8 && attempts < maxAttempts && selected.length < 6) {
    // Weight selection toward appropriate CR monsters
    const weights: number[] = availableMonsters.map(([id, stats]) => {
      const potentialTotal = (selected.length + 1) * stats.xp * getEncounterMultiplier(selected.length + 1);
      if (potentialTotal > xpBudget * 1.2) return 0.1; // Over budget
      if (potentialTotal > xpBudget * 0.8) return 1.5; // Good fit
      return 1;
    });
    
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    let roll = Math.random() * totalWeight;
    let selectedIdx = 0;
    
    for (let i = 0; i < weights.length; i++) {
      roll -= weights[i];
      if (roll <= 0) {
        selectedIdx = i;
        break;
      }
    }
    
    const [monsterId, stats] = availableMonsters[selectedIdx];
    selected.push(monsterId);
    
    // Recalculate adjusted XP
    const baseXP = selected.reduce((sum, id) => sum + MONSTER_CR_XP[id].xp, 0);
    adjustedXP = baseXP * getEncounterMultiplier(selected.length);
    attempts++;
  }
  
  // Ensure at least one monster
  if (selected.length === 0) {
    selected.push(availableMonsters[0][0]);
  }
  
  return selected;
}

// Calculate party XP threshold based on all members (DMG pg 82-83)
function getPartyXPThreshold(
  partyLevels: number[], 
  difficulty: 'easy' | 'medium' | 'hard' | 'deadly'
): number {
  return partyLevels.reduce((total, level) => {
    return total + getXPThreshold(level, difficulty);
  }, 0);
}

// Adjust encounter multiplier based on party size vs monster count (DMG pg 83)
function getAdjustedEncounterMultiplier(monsterCount: number, partySize: number): number {
  let baseMultiplier = getEncounterMultiplier(monsterCount);
  
  // Adjust for party size
  if (partySize < 3) {
    // Small parties: encounters are harder
    if (baseMultiplier === 1) baseMultiplier = 1.5;
    else if (baseMultiplier === 1.5) baseMultiplier = 2;
    else baseMultiplier = Math.min(baseMultiplier + 0.5, 5);
  } else if (partySize >= 6) {
    // Large parties: encounters are easier
    if (baseMultiplier <= 1.5) baseMultiplier = 1;
    else baseMultiplier = Math.max(baseMultiplier - 0.5, 1);
  }
  
  return baseMultiplier;
}

// Build encounter for a full party (player + NPCs)
function buildPartyEncounter(
  partyLevels: number[],
  targetDifficulty: 'easy' | 'medium' | 'hard' | 'deadly' = 'medium',
  mapTheme: string = 'dungeon'
): string[] {
  const partySize = partyLevels.length;
  const avgLevel = Math.round(partyLevels.reduce((a, b) => a + b, 0) / partySize);
  const xpBudget = getPartyXPThreshold(partyLevels, targetDifficulty);
  
  // Theme-appropriate monsters
  const themeMonsters: Record<string, string[]> = {
    dungeon: ['goblin', 'skeleton', 'orc', 'zombie', 'bugbear', 'ogre', 'ghoul', 'wight', 'minotaur', 'troll'],
    cave: ['kobold', 'giant_spider', 'wolf', 'ghoul', 'owlbear', 'troll', 'ogre'],
    forest: ['wolf', 'gnoll', 'bugbear', 'owlbear', 'werewolf'],
    ruins: ['skeleton', 'zombie', 'ghoul', 'specter', 'wight', 'wraith', 'ghost'],
    castle: ['bandit', 'cultist', 'hobgoblin', 'orc', 'gargoyle', 'ghost', 'wight'],
    crypt: ['skeleton', 'zombie', 'ghoul', 'specter', 'ghast', 'wight', 'wraith', 'ghost'],
    swamp: ['zombie', 'ghoul', 'giant_spider', 'troll', 'hydra'],
    mountain: ['orc', 'ogre', 'ettin', 'chimera', 'cyclops', 'frost_giant'],
    volcanic: ['salamander', 'fire_giant', 'chimera', 'young_red_dragon'],
    temple: ['cultist', 'skeleton', 'ghoul', 'specter', 'wight', 'ghost', 'oni']
  };
  
  const themePool = themeMonsters[mapTheme] || themeMonsters.dungeon;
  
  // Filter by CR appropriate for party level and available in theme
  const availableMonsters = Object.entries(MONSTER_CR_XP)
    .filter(([id, stats]) => {
      // Must be in theme pool OR if theme pool doesn't have enough options, allow any
      const isInTheme = themePool.includes(id) || themePool.length < 3;
      // CR should be appropriate for average party level
      const maxCR = Math.min(avgLevel + 3, 20);
      const minCR = Math.max(0, (avgLevel - 4) / 4);
      // Single monster shouldn't exceed budget
      const withinBudget = stats.xp <= xpBudget * 0.7;
      return isInTheme && stats.cr <= maxCR && stats.cr >= minCR && withinBudget;
    })
    .sort((a, b) => b[1].xp - a[1].xp);
  
  if (availableMonsters.length === 0) {
    // Fallback to level-appropriate monsters from any theme
    const fallbackMonsters = Object.entries(MONSTER_CR_XP)
      .filter(([_, stats]) => stats.xp <= xpBudget * 0.7)
      .sort((a, b) => b[1].xp - a[1].xp);
    
    if (fallbackMonsters.length === 0) return ['goblin'];
    return [fallbackMonsters[0][0]];
  }
  
  const selected: string[] = [];
  let adjustedXP = 0;
  let attempts = 0;
  const maxAttempts = 25;
  const maxMonsters = Math.max(4, partySize + 2);
  
  while (adjustedXP < xpBudget * 0.75 && attempts < maxAttempts && selected.length < maxMonsters) {
    // Weight selection based on how well monster fits the XP budget
    const weights: number[] = availableMonsters.map(([id, stats]) => {
      const potentialBaseXP = selected.reduce((sum, sid) => sum + MONSTER_CR_XP[sid].xp, 0) + stats.xp;
      const potentialAdjusted = potentialBaseXP * getAdjustedEncounterMultiplier(selected.length + 1, partySize);
      
      if (potentialAdjusted > xpBudget * 1.25) return 0.05; // Way over budget
      if (potentialAdjusted > xpBudget * 1.1) return 0.2; // Slightly over
      if (potentialAdjusted > xpBudget * 0.75) return 2; // Good fit
      if (potentialAdjusted > xpBudget * 0.5) return 1.5; // Under budget but okay
      return 1;
    });
    
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    if (totalWeight <= 0) break;
    
    let roll = Math.random() * totalWeight;
    let selectedIdx = 0;
    
    for (let i = 0; i < weights.length; i++) {
      roll -= weights[i];
      if (roll <= 0) {
        selectedIdx = i;
        break;
      }
    }
    
    const [monsterId, stats] = availableMonsters[selectedIdx];
    selected.push(monsterId);
    
    // Recalculate adjusted XP with party size consideration
    const baseXP = selected.reduce((sum, id) => sum + MONSTER_CR_XP[id].xp, 0);
    adjustedXP = baseXP * getAdjustedEncounterMultiplier(selected.length, partySize);
    attempts++;
  }
  
  if (selected.length === 0) {
    selected.push(availableMonsters[0][0]);
  }
  
  return selected;
}

// AI-powered encounter generation that considers party composition
async function generateAIEncounter(
  character: any,
  partyMembers: any[],
  mapTheme: string
): Promise<string[]> {
  const partyLevels = [character.level, ...partyMembers.map(m => m.level)];
  const partySize = partyLevels.length;
  const avgLevel = Math.round(partyLevels.reduce((a, b) => a + b, 0) / partySize);
  
  // Determine difficulty based on party composition
  const difficultyRoll = Math.random();
  let difficulty: 'easy' | 'medium' | 'hard' | 'deadly';
  if (difficultyRoll < 0.15) difficulty = 'easy';
  else if (difficultyRoll < 0.60) difficulty = 'medium';
  else if (difficultyRoll < 0.88) difficulty = 'hard';
  else difficulty = 'deadly';
  
  const xpBudget = getPartyXPThreshold(partyLevels, difficulty);
  
  // Build party description
  const partyDesc = [
    `${character.name} (${character.race} ${character.class} level ${character.level})`,
    ...partyMembers.map(m => `${m.name} (${m.npcClass} level ${m.level}, role: ${m.role})`)
  ].join(', ');
  
  // Available monsters with their stats for AI context
  const availableMonsters = Object.entries(MONSTER_CR_XP)
    .filter(([_, stats]) => stats.xp <= xpBudget * 0.75)
    .map(([id, stats]) => ({ id, cr: stats.cr, xp: stats.xp }));
  
  const prompt = `You are a D&D 5e encounter designer. Create a balanced encounter for this party:

Party composition (${partySize} members, avg level ${avgLevel}):
${partyDesc}

Environment: ${mapTheme}
Target difficulty: ${difficulty}
XP Budget: ${xpBudget} XP

Available monsters (select from these):
${availableMonsters.map(m => `- ${m.id} (CR ${m.cr}, ${m.xp} XP)`).join('\n')}

RULES:
1. Select monsters that make tactical sense together
2. Total adjusted XP (base XP * encounter multiplier) should be close to ${xpBudget}
3. Encounter multipliers: 1 monster = x1, 2 = x1.5, 3-6 = x2, 7-10 = x2.5
4. Consider party composition - if they have a healer, encounters can be slightly harder
5. Match monsters to the environment theme
6. For larger parties (${partySize}+), use fewer but stronger monsters OR multiple weaker ones

Respond with ONLY a JSON array of monster IDs. Example: ["orc", "orc", "hobgoblin"]`;

  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.7,
      max_tokens: 200
    });
    
    const responseText = completion.choices[0]?.message?.content?.trim() || '["goblin"]';
    
    // Parse the JSON response
    const jsonMatch = responseText.match(/\[.*\]/s);
    if (jsonMatch) {
      const monsters = JSON.parse(jsonMatch[0]) as string[];
      // Validate that all monsters exist in our templates
      const validMonsters = monsters.filter(m => MONSTER_CR_XP[m] && MONSTER_TEMPLATES[m]);
      if (validMonsters.length > 0) {
        console.log(`AI generated encounter: ${validMonsters.join(', ')} for ${difficulty} difficulty (${xpBudget} XP budget)`);
        return validMonsters;
      }
    }
  } catch (error) {
    console.error('AI encounter generation failed, falling back to algorithmic:', error);
  }
  
  // Fallback to algorithmic generation
  return buildPartyEncounter(partyLevels, difficulty, mapTheme);
}

// Get random monsters for an encounter based on party composition
async function getRandomMonstersForParty(
  character: any,
  partyMembers: any[] = [],
  mapTheme: string = 'dungeon'
): Promise<string[]> {
  const activeParty = partyMembers.filter(m => m.isActive && m.currentHp > 0);
  
  // Use AI-powered generation for better encounters
  return generateAIEncounter(character, activeParty, mapTheme);
}

// Legacy function for backward compatibility
function getRandomMonsters(characterLevel: number, count?: number): string[] {
  // Use proper encounter building if no specific count requested
  if (count === undefined) {
    // Vary difficulty randomly with weighted distribution
    const difficultyRoll = Math.random();
    let difficulty: 'easy' | 'medium' | 'hard' | 'deadly';
    if (difficultyRoll < 0.15) difficulty = 'easy';
    else if (difficultyRoll < 0.65) difficulty = 'medium';
    else if (difficultyRoll < 0.90) difficulty = 'hard';
    else difficulty = 'deadly';
    
    return buildPartyEncounter([characterLevel], difficulty);
  }
  
  // Legacy behavior for specific count
  const monstersByLevel: Record<number, string[]> = {
    1: ['goblin', 'skeleton', 'bandit', 'cultist', 'kobold'],
    2: ['goblin', 'skeleton', 'orc', 'wolf', 'bandit', 'hobgoblin'],
    3: ['orc', 'zombie', 'wolf', 'giant_spider', 'gnoll', 'bugbear'],
    4: ['orc', 'zombie', 'giant_spider', 'bugbear', 'ghoul'],
    5: ['bugbear', 'ghoul', 'ogre', 'specter'],
    6: ['ogre', 'ghast', 'gargoyle', 'wight'],
    7: ['wight', 'minotaur', 'owlbear', 'werewolf'],
    8: ['minotaur', 'owlbear', 'werewolf', 'ettin'],
    9: ['ettin', 'ghost', 'troll', 'wraith'],
    10: ['troll', 'wraith', 'chimera', 'cyclops']
  };
  
  const tier = Math.min(characterLevel, 10);
  const available = monstersByLevel[tier] || monstersByLevel[1];
  
  const selected: string[] = [];
  for (let i = 0; i < count; i++) {
    selected.push(available[Math.floor(Math.random() * available.length)]);
  }
  return selected;
}

// Create monster instances from templates
function createMonsterInstances(monsterTypes: string[], combatMapWidth: number, combatMapHeight: number): MonsterInstance[] {
  return monsterTypes.map((type, index) => {
    const template = MONSTER_TEMPLATES[type] || MONSTER_TEMPLATES.goblin;
    // Position monsters on the opposite side of the map from player
    const q = combatMapWidth - 3 + (index % 3);
    const r = Math.floor(combatMapHeight / 2) + (index - 1);
    
    return {
      ...template,
      id: `monster_${index}_${Date.now()}`,
      position: { q, r },
      movementRemaining: template.speed,
      actionUsed: false,
      bonusActionUsed: false,
      reactionUsed: false
    };
  });
}

// Generate a combat map with appropriate terrain and cover objects matching the travel map style
function generateCombatMap(width: number, height: number, theme: string): HexCell[] {
  const cells: HexCell[] = [];
  
  // Terrain weights for combat - only include combat-supported types (floor, wall, water, pit)
  // Door/stairs/lava are not supported in combat pathing, so we convert them to floor/wall
  const terrainWeights: Record<string, Record<string, number>> = {
    dungeon: { floor: 78, wall: 18, pit: 4 },
    cave: { floor: 72, wall: 20, water: 5, pit: 3 },
    forest: { floor: 82, wall: 12, water: 4, pit: 2 },
    ruins: { floor: 70, wall: 24, pit: 6 },
    castle: { floor: 75, wall: 20, pit: 5 },
    crypt: { floor: 68, wall: 25, pit: 7 },
    swamp: { floor: 62, wall: 8, water: 25, pit: 5 },
    temple: { floor: 72, wall: 22, pit: 6 },
    desert: { floor: 88, wall: 8, pit: 2, water: 2 },
    city: { floor: 78, wall: 18, pit: 4 },
    village: { floor: 82, wall: 12, water: 4, pit: 2 },
    mountain: { floor: 62, wall: 28, pit: 5, water: 5 },
    coast: { floor: 58, wall: 10, water: 27, pit: 5 }
  };
  
  // Feature pools for combat maps (providing cover) - expanded to match travel map features
  const combatFeaturePools: Record<string, TerrainFeature[]> = {
    dungeon: ['pillar', 'rubble', 'crates', 'barrel', 'statue', 'altar', 'tombstone', 'rocks'],
    cave: ['rocks', 'boulder', 'stalagmite', 'mushrooms', 'rubble', 'crystal', 'coral'],
    forest: ['tree', 'rocks', 'dense_trees', 'rubble', 'bush', 'mushrooms', 'boulder'],
    ruins: ['pillar', 'rubble', 'statue', 'boulder', 'crates', 'tombstone', 'altar', 'rocks'],
    castle: ['pillar', 'crates', 'barrel', 'statue', 'rubble', 'altar', 'rocks'],
    crypt: ['tombstone', 'altar', 'pillar', 'rubble', 'statue', 'bones', 'rocks'],
    swamp: ['tree', 'rocks', 'mushrooms', 'rubble', 'bush', 'dense_trees'],
    temple: ['pillar', 'altar', 'statue', 'rubble', 'rocks', 'crystal'],
    desert: ['rocks', 'boulder', 'sand_dune', 'rubble', 'crates', 'tent'],
    city: ['crates', 'barrel', 'rubble', 'pillar', 'rocks', 'statue'],
    village: ['crates', 'barrel', 'tent', 'tree', 'bush', 'rocks', 'rubble'],
    mountain: ['rocks', 'boulder', 'rubble', 'stalagmite', 'crystal', 'pillar'],
    coast: ['rocks', 'boulder', 'coral', 'rubble', 'crystal', 'sand_dune']
  };
  
  // Feature density matching the travel map (higher density for more interesting terrain)
  const featureDensities: Record<string, number> = {
    dungeon: 0.18,
    cave: 0.22,
    forest: 0.28,
    swamp: 0.20,
    ruins: 0.25,
    crypt: 0.20,
    temple: 0.22,
    desert: 0.15,
    city: 0.20,
    village: 0.18,
    mountain: 0.26,
    coast: 0.18,
    castle: 0.18
  };
  
  const combatFeatureDensity = featureDensities[theme] || 0.20;
  
  const weights = terrainWeights[theme] || terrainWeights.dungeon;
  const featurePool = combatFeaturePools[theme] || combatFeaturePools.dungeon;
  
  for (let r = 0; r < height; r++) {
    for (let q = 0; q < width; q++) {
      // Ensure edges are walls to create arena boundaries
      const isEdge = q === 0 || q === width - 1 || r === 0 || r === height - 1;
      
      let selectedTerrain = 'floor';
      let walkable = true;
      let blocksVision = false;
      let cover: CoverType = 'none';
      let difficultTerrain = false;
      let feature: TerrainFeature = 'none';
      
      if (isEdge) {
        selectedTerrain = 'wall';
        walkable = false;
        blocksVision = true;
      } else {
        const roll = Math.random() * 100;
        let cumulative = 0;
        for (const [terrain, weight] of Object.entries(weights)) {
          cumulative += weight;
          if (roll < cumulative) {
            selectedTerrain = terrain;
            break;
          }
        }
        
        walkable = !['wall', 'water', 'lava', 'pit'].includes(selectedTerrain);
        blocksVision = selectedTerrain === 'wall';
        
        // Add terrain features (cover objects) to floor tiles
        if (selectedTerrain === 'floor' && Math.random() < combatFeatureDensity) {
          feature = featurePool[Math.floor(Math.random() * featurePool.length)];
          if (feature && feature !== 'none') {
            const props = TERRAIN_FEATURE_REGISTRY[feature];
            if (props) {
              walkable = props.walkable;
              blocksVision = props.blocksVision;
              cover = props.cover;
              difficultTerrain = props.difficultTerrain;
            }
          }
        }
      }
      
      cells.push({
        q, r,
        terrain: selectedTerrain as HexCell['terrain'],
        walkable,
        blocksVision,
        cover,
        difficultTerrain,
        feature
      });
    }
  }
  
  // Ensure player starting area (left side) is walkable and clear - scaled for larger map
  const playerClearQ = Math.max(6, Math.floor(width * 0.2));
  const playerClearR = Math.max(6, Math.floor(height * 0.35));
  cells.filter(c => 
    c.q >= 1 && c.q <= playerClearQ && 
    c.r >= Math.floor(height / 2) - playerClearR && c.r <= Math.floor(height / 2) + playerClearR
  ).forEach(c => {
    c.terrain = 'floor';
    c.walkable = true;
    c.blocksVision = false;
    c.feature = 'none';
    c.cover = 'none';
  });
  
  // Ensure monster starting area (right side) is walkable - scaled for larger map
  const monsterClearQ = Math.max(6, Math.floor(width * 0.2));
  cells.filter(c => 
    c.q >= width - monsterClearQ - 1 && c.q <= width - 2 && 
    c.r >= Math.floor(height / 2) - playerClearR && c.r <= Math.floor(height / 2) + playerClearR
  ).forEach(c => {
    c.terrain = 'floor';
    c.walkable = true;
    c.blocksVision = false;
    c.feature = 'none';
    c.cover = 'none';
  });
  
  // Add strategic cover scattered across the battlefield for tactical gameplay - scaled for map size
  const midQ = Math.floor(width / 2);
  const midR = Math.floor(height / 2);
  const spreadX = Math.floor(width * 0.3);
  const spreadY = Math.floor(height * 0.35);
  
  const coverPositions = [
    // Central cover cluster
    { q: midQ - 2, r: midR },
    { q: midQ + 2, r: midR },
    { q: midQ, r: midR - 2 },
    { q: midQ, r: midR + 2 },
    { q: midQ - 1, r: midR - 1 },
    { q: midQ + 1, r: midR + 1 },
    // Flanking cover (proportional to map size)
    { q: midQ - spreadX / 2, r: midR - spreadY / 2 },
    { q: midQ + spreadX / 2, r: midR + spreadY / 2 },
    { q: midQ - spreadX / 2, r: midR + spreadY / 2 },
    { q: midQ + spreadX / 2, r: midR - spreadY / 2 },
    // Approach cover (left third)
    { q: midQ - spreadX, r: midR - 2 },
    { q: midQ - spreadX, r: midR + 2 },
    { q: midQ - spreadX + 2, r: midR },
    // Approach cover (right third)
    { q: midQ + spreadX, r: midR - 2 },
    { q: midQ + spreadX, r: midR + 2 },
    { q: midQ + spreadX - 2, r: midR },
    // Upper/lower cover
    { q: midQ - 3, r: midR - spreadY },
    { q: midQ + 3, r: midR + spreadY },
    { q: midQ, r: midR - spreadY - 1 },
    { q: midQ, r: midR + spreadY + 1 },
    // Corner quadrant cover
    { q: midQ - spreadX / 2, r: midR - spreadY },
    { q: midQ + spreadX / 2, r: midR + spreadY },
    { q: midQ - spreadX / 2, r: midR + spreadY },
    { q: midQ + spreadX / 2, r: midR - spreadY },
  ];
  
  coverPositions.forEach(pos => {
    const cell = cells.find(c => c.q === pos.q && c.r === pos.r);
    if (cell && cell.terrain === 'floor' && !cell.feature) {
      const coverFeature = featurePool[Math.floor(Math.random() * featurePool.length)];
      if (coverFeature) {
        const props = TERRAIN_FEATURE_REGISTRY[coverFeature];
        if (props && props.walkable) {
          cell.feature = coverFeature;
          cell.cover = props.cover;
          cell.difficultTerrain = props.difficultTerrain;
        }
      }
    }
  });
  
  return cells;
}

// Calculate player speed based on class and equipment
function getPlayerSpeed(character: Character): number {
  const baseSpeed: Record<string, number> = {
    elf: 30, 'high elf': 30, 'wood elf': 35, 'dark elf': 30,
    dwarf: 25, 'hill dwarf': 25, 'mountain dwarf': 25,
    halfling: 25, lightfoot: 25, stout: 25,
    human: 30, variant: 30,
    dragonborn: 30,
    gnome: 25, 'forest gnome': 25, 'rock gnome': 25,
    'half-elf': 30,
    'half-orc': 30,
    tiefling: 30
  };
  
  const race = character.race.toLowerCase();
  return baseSpeed[race] || 30;
}

// Roll initiative for a combatant
function rollInitiative(dexMod: number): { roll: number, total: number } {
  const roll = rollDice(1, 20);
  return { roll, total: roll + dexMod };
}

// Calculate ability modifier
function getAbilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

// Parse damage string like "1d8+3" and roll it
function rollDamage(damageStr: string): { rolls: number[], modifier: number, total: number } {
  const match = damageStr.match(/(\d+)d(\d+)(?:\+(\d+))?/);
  if (!match) return { rolls: [0], modifier: 0, total: 0 };
  
  const count = parseInt(match[1]);
  const sides = parseInt(match[2]);
  const modifier = match[3] ? parseInt(match[3]) : 0;
  
  const rolls: number[] = [];
  for (let i = 0; i < count; i++) {
    rolls.push(rollDice(1, sides));
  }
  
  const total = rolls.reduce((a, b) => a + b, 0) + modifier;
  return { rolls, modifier, total };
}

// Calculate hex distance (for movement and range)
function hexDistance(a: { q: number, r: number }, b: { q: number, r: number }): number {
  return Math.max(
    Math.abs(a.q - b.q),
    Math.abs(a.r - b.r),
    Math.abs((a.q + a.r) - (b.q + b.r))
  );
}

// Convert hex distance to feet (5 ft per hex)
const HEX_SIZE_FEET = 5;

// ============= AI-POWERED MONSTER TACTICS =============
// Uses OpenAI to make intelligent combat decisions based on monster stats and battlefield state

interface MonsterTacticalDecision {
  action: 'attack' | 'move_attack' | 'ranged_attack' | 'retreat' | 'seek_cover' | 'flank' | 'hold_position';
  targetPosition?: { q: number; r: number };
  selectedActionIndex: number;
  reasoning: string;
  shouldFlee: boolean;
}

interface CombatSituation {
  monster: {
    name: string;
    currentHp: number;
    maxHp: number;
    int: number;
    wis: number;
    speed: number;
    position: { q: number; r: number };
    actions: Array<{ name: string; range: string; damage: string; damageType?: string }>;
    conditions: string[];
  };
  player: {
    name: string;
    className: string;
    position: { q: number; r: number };
    estimatedAC: string; // "high", "medium", "low" based on armor type
    isSpellcaster: boolean;
  };
  battlefield: {
    distanceInFeet: number;
    nearestCover?: { q: number; r: number; distance: number };
    flankingPosition?: { q: number; r: number };
  };
  alliesNearby: number;
}

// Get tactical advice from AI based on monster intelligence
async function getAITacticalDecision(situation: CombatSituation): Promise<MonsterTacticalDecision> {
  const { monster, player, battlefield, alliesNearby } = situation;
  
  // Determine tactical sophistication based on INT
  const intLevel = monster.int <= 7 ? 'instinctive' : 
                   monster.int <= 11 ? 'basic' : 
                   monster.int <= 13 ? 'competent' : 
                   monster.int <= 15 ? 'clever' : 'genius';
  
  // Determine survival instinct based on WIS
  const wisLevel = monster.wis <= 7 ? 'poor' :
                   monster.wis <= 11 ? 'average' :
                   monster.wis <= 15 ? 'good' : 'excellent';
  
  // Check if monster should flee (based on WIS and HP)
  const hpPercent = (monster.currentHp / monster.maxHp) * 100;
  const fleeThreshold = monster.wis <= 7 ? 10 : 
                        monster.wis <= 11 ? 30 : 
                        monster.wis <= 15 ? 40 : 50;
  
  // Determine available attack types
  const meleeActions = monster.actions.filter(a => {
    const range = parseInt(a.range?.match(/(\d+)/)?.[1] || '5');
    return range <= 10;
  });
  const rangedActions = monster.actions.filter(a => {
    const range = parseInt(a.range?.match(/(\d+)/)?.[1] || '5');
    return range > 10;
  });
  
  const hasRanged = rangedActions.length > 0;
  const hasMelee = meleeActions.length > 0;
  
  const prompt = `You are a D&D 5e monster AI making a tactical combat decision. Respond ONLY with valid JSON.

MONSTER STATE:
- Name: ${monster.name}
- HP: ${monster.currentHp}/${monster.maxHp} (${Math.round(hpPercent)}%)
- Intelligence: ${monster.int} (${intLevel} tactics)
- Wisdom: ${monster.wis} (${wisLevel} survival instinct)
- Speed: ${monster.speed} ft
- Conditions: ${monster.conditions.length > 0 ? monster.conditions.join(', ') : 'none'}
- Has Melee Attack: ${hasMelee} ${hasMelee ? `(${meleeActions[0].name}: ${meleeActions[0].damage} ${meleeActions[0].damageType || ''})` : ''}
- Has Ranged Attack: ${hasRanged} ${hasRanged ? `(${rangedActions[0].name}: ${rangedActions[0].damage} ${rangedActions[0].damageType || ''} range ${rangedActions[0].range})` : ''}

BATTLEFIELD:
- Distance to player: ${battlefield.distanceInFeet} ft
- Cover nearby: ${battlefield.nearestCover ? `yes, ${battlefield.nearestCover.distance} ft away` : 'no'}
- Flanking position available: ${battlefield.flankingPosition ? 'yes' : 'no'}
- Allies nearby: ${alliesNearby}

PLAYER:
- Class: ${player.className} ${player.isSpellcaster ? '(spellcaster)' : '(martial)'}
- Estimated AC: ${player.estimatedAC}

TACTICS BY INTELLIGENCE:
- INT 1-7 (${intLevel}): Use one attack pattern repeatedly, no adaptation, fight until dead
- INT 8-11: Basic tactics, can switch targets, retreat when seriously hurt
- INT 12-13: Coordinate, use terrain, target wounded enemies
- INT 14+: Target spellcasters first, exploit weaknesses, tactical retreat

DECISION RULES:
1. Ranged attackers should maintain distance (optimal range) and avoid melee
2. Melee fighters close distance efficiently
3. Low HP + good WIS = consider retreat
4. ${player.isSpellcaster ? 'Target spellcaster to break concentration (if INT 14+)' : 'Standard targeting'}
5. Use cover if available and fighting ranged

Respond with ONLY this JSON (no other text):
{
  "action": "attack" | "move_attack" | "ranged_attack" | "retreat" | "seek_cover" | "hold_position",
  "preferRanged": true | false,
  "shouldFlee": true | false,
  "reasoning": "1-2 sentence tactical explanation"
}`;

  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 300,
      temperature: 0.3
    });
    
    const responseText = completion.choices[0]?.message?.content || '{}';
    const cleanedResponse = responseText.replace(/```json\n?|\n?```/g, '').trim();
    const decision = JSON.parse(cleanedResponse);
    
    // Normalize action to supported types
    let normalizedAction: MonsterTacticalDecision['action'] = 'attack';
    const validActions = ['attack', 'move_attack', 'ranged_attack', 'retreat', 'hold_position'];
    if (validActions.includes(decision.action)) {
      normalizedAction = decision.action;
    } else if (decision.action === 'seek_cover') {
      // Seek cover becomes retreat if no ranged capability, otherwise hold position
      normalizedAction = hasRanged ? 'hold_position' : 'retreat';
    } else if (decision.action === 'flank') {
      normalizedAction = 'move_attack';
    }
    
    // Map AI decision to tactical action with safe index selection
    const preferRanged = decision.preferRanged && hasRanged;
    let selectedActionIndex = 0;
    
    if (preferRanged) {
      const rangedIdx = monster.actions.findIndex(a => parseInt(a.range?.match(/(\d+)/)?.[1] || '5') > 10);
      selectedActionIndex = rangedIdx >= 0 ? rangedIdx : 0; // Fall back to first action if no ranged found
    }
    
    // Ensure index is always valid
    selectedActionIndex = Math.min(Math.max(0, selectedActionIndex), monster.actions.length - 1);
    
    return {
      action: normalizedAction,
      selectedActionIndex,
      reasoning: decision.reasoning || 'Default attack pattern',
      shouldFlee: decision.shouldFlee === true && hpPercent <= fleeThreshold
    };
  } catch (error) {
    console.error('AI tactical decision error:', error);
    // Fallback to basic tactics based on INT/WIS
    return getDefaultTacticalDecision(situation, hpPercent, fleeThreshold);
  }
}

// Fallback tactical decision without AI
function getDefaultTacticalDecision(
  situation: CombatSituation, 
  hpPercent: number, 
  fleeThreshold: number
): MonsterTacticalDecision {
  const { monster, battlefield } = situation;
  
  // Ensure we always have a valid action index
  const safeIndex = (idx: number) => Math.min(Math.max(0, idx), Math.max(0, monster.actions.length - 1));
  
  // Check for ranged attacks
  const rangedActionIndex = monster.actions.findIndex(a => {
    const range = parseInt(a.range?.match(/(\d+)/)?.[1] || '5');
    return range > 10;
  });
  const hasRanged = rangedActionIndex >= 0;
  
  // Intelligent creatures with ranged attacks prefer to stay at range
  if (monster.int >= 10 && hasRanged) {
    const rangedRange = parseInt(monster.actions[rangedActionIndex].range?.match(/(\d+)/)?.[1] || '30');
    
    // If too close, move back; if at good range, attack
    if (battlefield.distanceInFeet < 20) {
      return {
        action: 'retreat',
        selectedActionIndex: safeIndex(rangedActionIndex),
        reasoning: 'Moving to optimal ranged position',
        shouldFlee: false
      };
    } else if (battlefield.distanceInFeet <= rangedRange) {
      return {
        action: 'ranged_attack',
        selectedActionIndex: safeIndex(rangedActionIndex),
        reasoning: 'Attacking from range',
        shouldFlee: false
      };
    }
  }
  
  // Check for flee
  if (monster.wis >= 8 && hpPercent <= fleeThreshold) {
    return {
      action: 'retreat',
      selectedActionIndex: safeIndex(0),
      reasoning: `Wounded (${Math.round(hpPercent)}% HP), attempting to flee`,
      shouldFlee: true
    };
  }
  
  // Default: move and melee attack
  return {
    action: battlefield.distanceInFeet > 5 ? 'move_attack' : 'attack',
    selectedActionIndex: safeIndex(0),
    reasoning: 'Standard melee engagement',
    shouldFlee: false
  };
}

// Find a position to retreat to (away from player)
function findRetreatPosition(
  currentPos: { q: number; r: number },
  playerPos: { q: number; r: number },
  combatMapLayout: HexCell[],
  movementHexes: number
): { q: number; r: number } | null {
  const HEX_NEIGHBORS = [
    { dq: 1, dr: 0 }, { dq: -1, dr: 0 },
    { dq: 0, dr: 1 }, { dq: 0, dr: -1 },
    { dq: 1, dr: -1 }, { dq: -1, dr: 1 }
  ];
  
  let bestPosition = currentPos;
  let bestDistance = hexDistance(currentPos, playerPos);
  let currentSearchPos = currentPos;
  
  for (let step = 0; step < movementHexes; step++) {
    let foundBetter = false;
    
    for (const dir of HEX_NEIGHBORS) {
      const neighbor = { q: currentSearchPos.q + dir.dq, r: currentSearchPos.r + dir.dr };
      const cell = combatMapLayout.find(c => c.q === neighbor.q && c.r === neighbor.r);
      
      if (cell && cell.walkable) {
        const dist = hexDistance(neighbor, playerPos);
        if (dist > bestDistance) {
          bestDistance = dist;
          bestPosition = neighbor;
          foundBetter = true;
        }
      }
    }
    
    if (foundBetter) {
      currentSearchPos = bestPosition;
    } else {
      break;
    }
  }
  
  return bestPosition.q !== currentPos.q || bestPosition.r !== currentPos.r ? bestPosition : null;
}

// Find optimal ranged attack position (maintain distance but in range)
function findRangedPosition(
  currentPos: { q: number; r: number },
  playerPos: { q: number; r: number },
  combatMapLayout: HexCell[],
  optimalRange: number,
  movementHexes: number
): { q: number; r: number } | null {
  const HEX_NEIGHBORS = [
    { dq: 1, dr: 0 }, { dq: -1, dr: 0 },
    { dq: 0, dr: 1 }, { dq: 0, dr: -1 },
    { dq: 1, dr: -1 }, { dq: -1, dr: 1 }
  ];
  
  const currentDistance = hexDistance(currentPos, playerPos);
  const optimalHexes = Math.ceil(optimalRange / HEX_SIZE_FEET);
  
  // If too close, find position further away but still in range
  if (currentDistance < optimalHexes * 0.5) {
    return findRetreatPosition(currentPos, playerPos, combatMapLayout, movementHexes);
  }
  
  // If too far, move closer but stop at optimal range
  if (currentDistance > optimalHexes) {
    let bestPos = currentPos;
    let currentSearchPos = currentPos;
    
    for (let step = 0; step < movementHexes; step++) {
      let bestNeighbor: { q: number; r: number } | null = null;
      let bestDist = hexDistance(currentSearchPos, playerPos);
      
      for (const dir of HEX_NEIGHBORS) {
        const neighbor = { q: currentSearchPos.q + dir.dq, r: currentSearchPos.r + dir.dr };
        const cell = combatMapLayout.find(c => c.q === neighbor.q && c.r === neighbor.r);
        
        if (cell && cell.walkable) {
          const dist = hexDistance(neighbor, playerPos);
          // Move closer but stay at optimal range
          if (dist < bestDist && dist >= optimalHexes * 0.6) {
            bestDist = dist;
            bestNeighbor = neighbor;
          }
        }
      }
      
      if (bestNeighbor) {
        currentSearchPos = bestNeighbor;
        bestPos = bestNeighbor;
      } else {
        break;
      }
    }
    
    return bestPos.q !== currentPos.q || bestPos.r !== currentPos.r ? bestPos : null;
  }
  
  // Already at good range
  return null;
}

// Class Resource Types (shared with frontend)
interface ClassResources {
  rageUses?: { current: number; max: number };
  bardicInspiration?: { current: number; max: number };
  channelDivinity?: { current: number; max: number };
  layOnHandsPool?: number;
  wildShapeUses?: { current: number; max: number };
  actionSurge?: { current: number; max: number };
  secondWind?: { current: number; max: number };
  kiPoints?: { current: number; max: number };
  divineSmite?: boolean;
  sorceryPoints?: { current: number; max: number };
  arcaneRecovery?: { usedThisDay: boolean };
}

// Initialize class resources based on class and level (PHB rules)
function initializeClassResources(classLower: string, level: number, chaMod: number): ClassResources {
  const resources: ClassResources = {};
  
  switch (classLower) {
    case 'barbarian':
      resources.rageUses = { current: Math.min(2 + Math.floor((level - 1) / 4), 6), max: Math.min(2 + Math.floor((level - 1) / 4), 6) };
      break;
    case 'bard':
      const bardicMax = Math.max(1, chaMod);
      resources.bardicInspiration = { current: bardicMax, max: bardicMax };
      break;
    case 'cleric':
      resources.channelDivinity = { current: level >= 18 ? 3 : level >= 6 ? 2 : 1, max: level >= 18 ? 3 : level >= 6 ? 2 : 1 };
      break;
    case 'druid':
      resources.wildShapeUses = { current: 2, max: 2 };
      break;
    case 'fighter':
      if (level >= 2) resources.actionSurge = { current: level >= 17 ? 2 : 1, max: level >= 17 ? 2 : 1 };
      resources.secondWind = { current: 1, max: 1 };
      break;
    case 'monk':
      resources.kiPoints = { current: level, max: level };
      break;
    case 'paladin':
      resources.channelDivinity = { current: 1, max: 1 };
      resources.layOnHandsPool = level * 5;
      resources.divineSmite = true;
      break;
    case 'sorcerer':
      resources.sorceryPoints = { current: level, max: level };
      break;
    case 'warlock':
      // Warlock uses Pact Magic (spell slots) - handled separately
      break;
    case 'wizard':
      resources.arcaneRecovery = { usedThisDay: false };
      break;
  }
  
  return resources;
}

// Map ability names to resource keys for consumption (comprehensive PHB list)
const ABILITY_RESOURCE_MAP: Record<string, { resourceKey: keyof ClassResources; consumeType: 'decrement' | 'flag'; cost?: number }> = {
  // Barbarian
  'rage': { resourceKey: 'rageUses', consumeType: 'decrement' },
  'reckless attack': { resourceKey: 'rageUses', consumeType: 'flag' }, // Needs active rage
  'frenzy': { resourceKey: 'rageUses', consumeType: 'flag' }, // Berserker - needs active rage
  
  // Bard
  'bardic inspiration': { resourceKey: 'bardicInspiration', consumeType: 'decrement' },
  'cutting words': { resourceKey: 'bardicInspiration', consumeType: 'decrement' },
  'countercharm': { resourceKey: 'bardicInspiration', consumeType: 'flag' }, // Free
  
  // Cleric - Channel Divinity variants
  'channel divinity': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  'turn undead': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  'preserve life': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  'sacred weapon': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  'turn the unholy': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  'radiance of the dawn': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  'war god\'s blessing': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  'guided strike': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  'charm animals and plants': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  'read thoughts': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  'invoke duplicity': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  'cloak of shadows': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  'destructive wrath': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  'path to the grave': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  'touch of death': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  
  // Druid
  'wild shape': { resourceKey: 'wildShapeUses', consumeType: 'decrement' },
  
  // Fighter
  'action surge': { resourceKey: 'actionSurge', consumeType: 'decrement' },
  'second wind': { resourceKey: 'secondWind', consumeType: 'decrement' },
  
  // Monk - Ki abilities
  'flurry of blows': { resourceKey: 'kiPoints', consumeType: 'decrement' },
  'patient defense': { resourceKey: 'kiPoints', consumeType: 'decrement' },
  'step of the wind': { resourceKey: 'kiPoints', consumeType: 'decrement' },
  'stunning strike': { resourceKey: 'kiPoints', consumeType: 'decrement' },
  'deflect missiles': { resourceKey: 'kiPoints', consumeType: 'decrement' },
  'slow fall': { resourceKey: 'kiPoints', consumeType: 'flag' }, // Free reaction
  'stillness of mind': { resourceKey: 'kiPoints', consumeType: 'flag' }, // Free action
  'quivering palm': { resourceKey: 'kiPoints', consumeType: 'decrement', cost: 3 },
  'empty body': { resourceKey: 'kiPoints', consumeType: 'decrement', cost: 4 },
  
  // Paladin
  'lay on hands': { resourceKey: 'layOnHandsPool', consumeType: 'decrement' },
  'divine smite': { resourceKey: 'divineSmite', consumeType: 'flag' }, // Uses spell slots
  'sacred weapon (paladin)': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  'vow of enmity': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  'abjure enemy': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  'nature\'s wrath': { resourceKey: 'channelDivinity', consumeType: 'decrement' },
  
  // Sorcerer - Metamagic
  'font of magic': { resourceKey: 'sorceryPoints', consumeType: 'decrement' },
  'metamagic': { resourceKey: 'sorceryPoints', consumeType: 'decrement' },
  'careful spell': { resourceKey: 'sorceryPoints', consumeType: 'decrement' },
  'distant spell': { resourceKey: 'sorceryPoints', consumeType: 'decrement' },
  'empowered spell': { resourceKey: 'sorceryPoints', consumeType: 'decrement' },
  'extended spell': { resourceKey: 'sorceryPoints', consumeType: 'decrement' },
  'heightened spell': { resourceKey: 'sorceryPoints', consumeType: 'decrement', cost: 3 },
  'quickened spell': { resourceKey: 'sorceryPoints', consumeType: 'decrement', cost: 2 },
  'subtle spell': { resourceKey: 'sorceryPoints', consumeType: 'decrement' },
  'twinned spell': { resourceKey: 'sorceryPoints', consumeType: 'decrement' }, // Cost varies by spell level
  
  // Wizard
  'arcane recovery': { resourceKey: 'arcaneRecovery', consumeType: 'flag' },
};

// Try to consume a class resource - returns { success, message, newResources }
function consumeClassResource(
  abilityName: string, 
  resources: ClassResources,
  overrideCost?: number
): { success: boolean; message: string; newResources: ClassResources } {
  const abilityLower = abilityName.toLowerCase();
  const mapping = ABILITY_RESOURCE_MAP[abilityLower];
  
  if (!mapping) {
    // Ability doesn't require a resource (standard attacks, cantrips, etc.)
    return { success: true, message: '', newResources: resources };
  }
  
  const resourceKey = mapping.resourceKey;
  const consumeType = mapping.consumeType;
  const cost = overrideCost ?? mapping.cost ?? 1;
  const newResources = { ...resources };
  
  if (consumeType === 'decrement') {
    const resource = resources[resourceKey] as { current: number; max: number } | number | undefined;
    
    if (typeof resource === 'number') {
      // Pool-type resource (Lay on Hands)
      if (resource < cost) {
        return { 
          success: false, 
          message: `Not enough ${abilityName} pool remaining (have ${resource}, need ${cost})`,
          newResources: resources 
        };
      }
      (newResources as any)[resourceKey] = resource - cost;
    } else if (resource && typeof resource === 'object' && 'current' in resource) {
      // Uses-type resource (Rage, Ki, etc.)
      if (resource.current < cost) {
        return { 
          success: false, 
          message: `No ${abilityName} uses remaining (${resource.current}/${resource.max})`,
          newResources: resources 
        };
      }
      (newResources as any)[resourceKey] = { ...resource, current: resource.current - cost };
    } else {
      return { 
        success: false, 
        message: `${abilityName} is not available for this class`,
        newResources: resources 
      };
    }
  } else if (consumeType === 'flag') {
    const resource = resources[resourceKey];
    if (resourceKey === 'arcaneRecovery') {
      const ar = resource as { usedThisDay: boolean } | undefined;
      if (!ar || ar.usedThisDay) {
        return { 
          success: false, 
          message: 'Arcane Recovery already used today',
          newResources: resources 
        };
      }
      (newResources as any)[resourceKey] = { usedThisDay: true };
    }
    // Divine Smite uses spell slots, not tracked here
  }
  
  return { success: true, message: '', newResources };
}

// D&D 5e Treasure Generation (DMG Tables)
interface TreasureLoot {
  coins: { gold: number; silver: number; copper: number };
  items: { name: string; rarity: string; type: string }[];
}

// Loot item pools by rarity tier (DMG-style, expanded)
// Rarity order: Mundane < Common < Uncommon < Rare < Very Rare < Legendary < Artifact
const LOOT_ITEMS = {
  mundane: [
    { name: 'Dagger', type: 'Weapon' },
    { name: 'Handaxe', type: 'Weapon' },
    { name: 'Javelin', type: 'Weapon' },
    { name: 'Light Crossbow', type: 'Weapon' },
    { name: 'Shortbow', type: 'Weapon' },
    { name: 'Shortsword', type: 'Weapon' },
    { name: 'Leather Armor', type: 'Armor' },
    { name: 'Hide Armor', type: 'Armor' },
    { name: 'Chain Shirt', type: 'Armor' },
    { name: 'Shield', type: 'Armor' },
    { name: 'Rope (50 ft)', type: 'Adventuring Gear' },
    { name: 'Torch (5)', type: 'Adventuring Gear' },
    { name: 'Rations (3 days)', type: 'Adventuring Gear' },
    { name: 'Waterskin', type: 'Adventuring Gear' },
    { name: 'Tinderbox', type: 'Adventuring Gear' },
    { name: 'Backpack', type: 'Adventuring Gear' },
    { name: 'Bedroll', type: 'Adventuring Gear' },
    { name: 'Crowbar', type: 'Adventuring Gear' },
    { name: 'Grappling Hook', type: 'Adventuring Gear' },
    { name: 'Lantern (Hooded)', type: 'Adventuring Gear' },
    { name: 'Oil Flask (3)', type: 'Adventuring Gear' },
    { name: 'Caltrops (bag of 20)', type: 'Adventuring Gear' },
    { name: 'Healer\'s Kit', type: 'Adventuring Gear' },
    { name: 'Antitoxin Vial', type: 'Adventuring Gear' },
  ],
  common: [
    { name: 'Potion of Healing', type: 'Potion' },
    { name: 'Spell Scroll (Cantrip)', type: 'Scroll' },
    { name: 'Potion of Climbing', type: 'Potion' },
    { name: 'Candle of the Deep', type: 'Wondrous' },
    { name: 'Cloak of Billowing', type: 'Wondrous' },
    { name: 'Clockwork Amulet', type: 'Wondrous' },
    { name: 'Ear Horn of Hearing', type: 'Wondrous' },
    { name: 'Hat of Vermin', type: 'Wondrous' },
    { name: 'Mystery Key', type: 'Wondrous' },
    { name: 'Orb of Direction', type: 'Wondrous' },
    { name: 'Pole of Collapsing', type: 'Wondrous' },
    { name: 'Pot of Awakening', type: 'Wondrous' },
    { name: 'Rope of Mending', type: 'Wondrous' },
    { name: 'Tankard of Sobriety', type: 'Wondrous' },
    { name: 'Veteran\'s Cane', type: 'Wondrous' },
    { name: 'Silvered Weapon', type: 'Weapon' },
  ],
  uncommon: [
    { name: 'Potion of Greater Healing', type: 'Potion' },
    { name: '+1 Weapon', type: 'Weapon' },
    { name: 'Bag of Holding', type: 'Wondrous' },
    { name: 'Boots of Elvenkind', type: 'Wondrous' },
    { name: 'Cloak of Elvenkind', type: 'Wondrous' },
    { name: 'Goggles of Night', type: 'Wondrous' },
    { name: 'Ring of Protection', type: 'Ring' },
    { name: 'Spell Scroll (1st Level)', type: 'Scroll' },
    { name: 'Spell Scroll (2nd Level)', type: 'Scroll' },
    { name: 'Wand of Magic Missiles', type: 'Wand' },
    { name: 'Gloves of Thievery', type: 'Wondrous' },
    { name: 'Bracers of Archery', type: 'Wondrous' },
    { name: 'Circlet of Blasting', type: 'Wondrous' },
    { name: 'Cloak of Protection', type: 'Wondrous' },
    { name: 'Dust of Disappearance', type: 'Wondrous' },
    { name: 'Eyes of Minute Seeing', type: 'Wondrous' },
    { name: 'Gauntlets of Ogre Power', type: 'Wondrous' },
    { name: 'Headband of Intellect', type: 'Wondrous' },
    { name: 'Immovable Rod', type: 'Wondrous' },
    { name: 'Lantern of Revealing', type: 'Wondrous' },
    { name: 'Medallion of Thoughts', type: 'Wondrous' },
    { name: 'Pearl of Power', type: 'Wondrous' },
    { name: 'Periapt of Wound Closure', type: 'Wondrous' },
    { name: 'Ring of Jumping', type: 'Ring' },
    { name: 'Ring of Swimming', type: 'Ring' },
    { name: 'Ring of Water Walking', type: 'Ring' },
    { name: 'Rope of Climbing', type: 'Wondrous' },
    { name: 'Slippers of Spider Climbing', type: 'Wondrous' },
    { name: 'Stone of Good Luck', type: 'Wondrous' },
    { name: 'Wand of Web', type: 'Wand' },
    { name: 'Wind Fan', type: 'Wondrous' },
    { name: 'Winged Boots', type: 'Wondrous' },
  ],
  rare: [
    { name: 'Potion of Superior Healing', type: 'Potion' },
    { name: '+2 Weapon', type: 'Weapon' },
    { name: '+1 Armor', type: 'Armor' },
    { name: 'Amulet of Health', type: 'Wondrous' },
    { name: 'Belt of Giant Strength (Hill)', type: 'Wondrous' },
    { name: 'Flame Tongue', type: 'Weapon' },
    { name: 'Ring of Spell Storing', type: 'Ring' },
    { name: 'Staff of the Woodlands', type: 'Staff' },
    { name: 'Armor of Resistance', type: 'Armor' },
    { name: 'Belt of Dwarvenkind', type: 'Wondrous' },
    { name: 'Boots of Speed', type: 'Wondrous' },
    { name: 'Cloak of Displacement', type: 'Wondrous' },
    { name: 'Cloak of the Bat', type: 'Wondrous' },
    { name: 'Cube of Force', type: 'Wondrous' },
    { name: 'Daern\'s Instant Fortress', type: 'Wondrous' },
    { name: 'Dragon Slayer', type: 'Weapon' },
    { name: 'Elven Chain', type: 'Armor' },
    { name: 'Figurine of Wondrous Power (Silver Raven)', type: 'Wondrous' },
    { name: 'Helm of Teleportation', type: 'Wondrous' },
    { name: 'Mace of Disruption', type: 'Weapon' },
    { name: 'Mantle of Spell Resistance', type: 'Wondrous' },
    { name: 'Necklace of Fireballs', type: 'Wondrous' },
    { name: 'Periapt of Proof Against Poison', type: 'Wondrous' },
    { name: 'Ring of Evasion', type: 'Ring' },
    { name: 'Ring of Free Action', type: 'Ring' },
    { name: 'Ring of X-Ray Vision', type: 'Ring' },
    { name: 'Robe of Eyes', type: 'Wondrous' },
    { name: 'Staff of Charming', type: 'Staff' },
    { name: 'Staff of Healing', type: 'Staff' },
    { name: 'Sun Blade', type: 'Weapon' },
    { name: 'Sword of Wounding', type: 'Weapon' },
    { name: 'Wand of Binding', type: 'Wand' },
    { name: 'Wand of Fear', type: 'Wand' },
    { name: 'Wand of Fireballs', type: 'Wand' },
    { name: 'Wand of Lightning Bolts', type: 'Wand' },
    { name: 'Wand of Paralysis', type: 'Wand' },
  ],
  very_rare: [
    { name: '+3 Weapon', type: 'Weapon' },
    { name: '+2 Armor', type: 'Armor' },
    { name: 'Cloak of Invisibility', type: 'Wondrous' },
    { name: 'Ring of Regeneration', type: 'Ring' },
    { name: 'Vorpal Sword', type: 'Weapon' },
    { name: 'Amulet of the Planes', type: 'Wondrous' },
    { name: 'Animated Shield', type: 'Armor' },
    { name: 'Belt of Giant Strength (Fire)', type: 'Wondrous' },
    { name: 'Belt of Giant Strength (Frost)', type: 'Wondrous' },
    { name: 'Carpet of Flying', type: 'Wondrous' },
    { name: 'Dancing Sword', type: 'Weapon' },
    { name: 'Demon Armor', type: 'Armor' },
    { name: 'Dwarven Plate', type: 'Armor' },
    { name: 'Dwarven Thrower', type: 'Weapon' },
    { name: 'Efreeti Chain', type: 'Armor' },
    { name: 'Frost Brand', type: 'Weapon' },
    { name: 'Helm of Brilliance', type: 'Wondrous' },
    { name: 'Horn of Valhalla (Bronze)', type: 'Wondrous' },
    { name: 'Instrument of the Bards (Anstruth Harp)', type: 'Wondrous' },
    { name: 'Ioun Stone (Mastery)', type: 'Wondrous' },
    { name: 'Manual of Bodily Health', type: 'Wondrous' },
    { name: 'Mirror of Life Trapping', type: 'Wondrous' },
    { name: 'Nine Lives Stealer', type: 'Weapon' },
    { name: 'Oathbow', type: 'Weapon' },
    { name: 'Ring of Shooting Stars', type: 'Ring' },
    { name: 'Ring of Telekinesis', type: 'Ring' },
    { name: 'Robe of Scintillating Colors', type: 'Wondrous' },
    { name: 'Robe of Stars', type: 'Wondrous' },
    { name: 'Rod of Absorption', type: 'Rod' },
    { name: 'Rod of Security', type: 'Rod' },
    { name: 'Scimitar of Speed', type: 'Weapon' },
    { name: 'Staff of Fire', type: 'Staff' },
    { name: 'Staff of Frost', type: 'Staff' },
    { name: 'Staff of Power', type: 'Staff' },
    { name: 'Staff of Striking', type: 'Staff' },
    { name: 'Staff of Thunder and Lightning', type: 'Staff' },
    { name: 'Spellguard Shield', type: 'Armor' },
    { name: 'Tome of Clear Thought', type: 'Wondrous' },
    { name: 'Tome of Leadership and Influence', type: 'Wondrous' },
    { name: 'Tome of Understanding', type: 'Wondrous' },
  ],
  legendary: [
    { name: '+3 Armor', type: 'Armor' },
    { name: 'Apparatus of Kwalish', type: 'Wondrous' },
    { name: 'Armor of Invulnerability', type: 'Armor' },
    { name: 'Belt of Giant Strength (Cloud)', type: 'Wondrous' },
    { name: 'Belt of Giant Strength (Storm)', type: 'Wondrous' },
    { name: 'Cloak of Arachnida', type: 'Wondrous' },
    { name: 'Crystal Ball (True Seeing)', type: 'Wondrous' },
    { name: 'Cubic Gate', type: 'Wondrous' },
    { name: 'Defender', type: 'Weapon' },
    { name: 'Efreeti Bottle', type: 'Wondrous' },
    { name: 'Hammer of Thunderbolts', type: 'Weapon' },
    { name: 'Holy Avenger', type: 'Weapon' },
    { name: 'Horn of Valhalla (Iron)', type: 'Wondrous' },
    { name: 'Ioun Stone (Greater Absorption)', type: 'Wondrous' },
    { name: 'Ioun Stone (Regeneration)', type: 'Wondrous' },
    { name: 'Iron Flask', type: 'Wondrous' },
    { name: 'Luck Blade', type: 'Weapon' },
    { name: 'Plate Armor of Etherealness', type: 'Armor' },
    { name: 'Ring of Djinni Summoning', type: 'Ring' },
    { name: 'Ring of Elemental Command', type: 'Ring' },
    { name: 'Ring of Invisibility', type: 'Ring' },
    { name: 'Ring of Spell Turning', type: 'Ring' },
    { name: 'Ring of Three Wishes', type: 'Ring' },
    { name: 'Robe of the Archmagi', type: 'Wondrous' },
    { name: 'Rod of Lordly Might', type: 'Rod' },
    { name: 'Scarab of Protection', type: 'Wondrous' },
    { name: 'Sphere of Annihilation', type: 'Wondrous' },
    { name: 'Staff of the Magi', type: 'Staff' },
    { name: 'Sword of Sharpness', type: 'Weapon' },
    { name: 'Talisman of Pure Good', type: 'Wondrous' },
    { name: 'Talisman of Ultimate Evil', type: 'Wondrous' },
    { name: 'Well of Many Worlds', type: 'Wondrous' },
  ],
  artifact: [
    { name: 'Axe of the Dwarvish Lords', type: 'Artifact' },
    { name: 'Book of Exalted Deeds', type: 'Artifact' },
    { name: 'Book of Vile Darkness', type: 'Artifact' },
    { name: 'Eye and Hand of Vecna', type: 'Artifact' },
    { name: 'Orb of Dragonkind', type: 'Artifact' },
    { name: 'Sword of Kas', type: 'Artifact' },
    { name: 'Wand of Orcus', type: 'Artifact' },
    { name: 'Blackrazor', type: 'Artifact' },
    { name: 'Moonblade', type: 'Artifact' },
    { name: 'Wave', type: 'Artifact' },
    { name: 'Whelm', type: 'Artifact' },
    { name: 'Sunsword', type: 'Artifact' },
    { name: 'Staff of the Forgotten One', type: 'Artifact' },
    { name: 'Deck of Many Things', type: 'Artifact' },
    { name: 'Iron Horn of Valhalla (Legendary)', type: 'Artifact' },
    { name: 'Talisman of the Sphere', type: 'Artifact' },
  ],
};

// Define monster types for loot purposes
type MonsterType = 'normal' | 'elite' | 'boss';

// Rarity type for loot
type LootRarity = 'mundane' | 'common' | 'uncommon' | 'rare' | 'very_rare' | 'legendary' | 'artifact';

// Loot drop rate tables (percentages) - First roll determines IF an item drops
// Higher CR monsters have better drop chances
const ITEM_DROP_CHANCE = {
  normal: {
    base: 0.25, // 25% base chance for any item
    perCR: 0.05, // +5% per CR
    max: 0.60   // Cap at 60%
  },
  elite: {
    base: 0.50, // 50% base chance
    perCR: 0.05,
    max: 0.80   // Cap at 80%
  },
  boss: {
    base: 0.85, // 85% base chance (bosses almost always drop something)
    perCR: 0.02,
    max: 0.98   // Cap at 98%
  }
};

// Rarity distribution tables (cumulative percentages) - Second roll determines rarity
// Each entry is the cumulative chance threshold for that rarity or lower
// Normal mobs: max rarity is Rare (no Very Rare, Legendary, or Artifact)
// Boss mobs: can drop Legendary (5%) and Artifact (5%)
const RARITY_DISTRIBUTION = {
  // Normal monsters - can only drop up to Rare
  normal: {
    mundane: 0.45,    // 45% mundane
    common: 0.70,     // 25% common (45-70)
    uncommon: 0.88,   // 18% uncommon (70-88)
    rare: 1.00,       // 12% rare (88-100)
    very_rare: 1.00,  // 0% (unreachable)
    legendary: 1.00,  // 0% (unreachable)
    artifact: 1.00    // 0% (unreachable)
  },
  // Elite monsters - can drop up to Very Rare (no Legendary/Artifact)
  elite: {
    mundane: 0.30,    // 30% mundane
    common: 0.55,     // 25% common
    uncommon: 0.75,   // 20% uncommon
    rare: 0.90,       // 15% rare
    very_rare: 1.00,  // 10% very rare
    legendary: 1.00,  // 0% (unreachable)
    artifact: 1.00    // 0% (unreachable)
  },
  // Boss monsters - can drop Legendary (5%) and Artifact (5%)
  boss: {
    mundane: 0.10,    // 10% mundane (bosses rarely drop junk)
    common: 0.25,     // 15% common
    uncommon: 0.45,   // 20% uncommon
    rare: 0.65,       // 20% rare
    very_rare: 0.85,  // 20% very rare
    legendary: 0.95,  // 10% legendary (boss exclusive)
    artifact: 1.00    // 5% artifact (boss exclusive)
  }
};

// Determine monster type based on CR and monster characteristics
function determineMonsterType(monsterId: string, cr: number): MonsterType {
  // Boss indicators: high CR, unique names, or specific monster types
  const bossIndicators = [
    'dragon', 'lich', 'beholder', 'demon lord', 'devil lord', 'archmage',
    'ancient', 'elder', 'archdevil', 'balor', 'pit fiend', 'death knight',
    'demilich', 'dracolich', 'kraken', 'tarrasque', 'empyrean', 'solar',
    'planetar', 'mummy lord', 'vampire lord', 'mind flayer arcanist'
  ];
  
  const eliteIndicators = [
    'captain', 'champion', 'veteran', 'warlord', 'priest', 'mage',
    'assassin', 'knight', 'gladiator', 'oni', 'troll', 'giant'
  ];
  
  const monsterLower = monsterId.toLowerCase();
  
  // Check for boss indicators
  if (cr >= 10 || bossIndicators.some(b => monsterLower.includes(b))) {
    return 'boss';
  }
  
  // Check for elite indicators
  if (cr >= 3 || eliteIndicators.some(e => monsterLower.includes(e))) {
    return 'elite';
  }
  
  return 'normal';
}

// Roll for rarity based on monster type
function rollLootRarity(monsterType: MonsterType): LootRarity {
  const distribution = RARITY_DISTRIBUTION[monsterType];
  const roll = Math.random();
  
  if (roll < distribution.mundane) return 'mundane';
  if (roll < distribution.common) return 'common';
  if (roll < distribution.uncommon) return 'uncommon';
  if (roll < distribution.rare) return 'rare';
  if (roll < distribution.very_rare) return 'very_rare';
  if (roll < distribution.legendary) return 'legendary';
  return 'artifact';
}

// Roll for a specific item from a rarity pool
function rollLootItem(rarity: LootRarity): { name: string; rarity: string; type: string } {
  const pool = LOOT_ITEMS[rarity];
  const item = pool[Math.floor(Math.random() * pool.length)];
  
  // Format rarity for display
  const rarityDisplay = rarity.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase());
  
  return {
    name: item.name,
    rarity: rarityDisplay,
    type: item.type
  };
}

// Generate loot drops for defeated monsters (two-roll system)
function generateMonsterLoot(monsters: { monsterId: string; cr?: number }[]): { name: string; rarity: string; type: string }[] {
  const items: { name: string; rarity: string; type: string }[] = [];
  
  for (const monster of monsters) {
    const cr = monster.cr || MONSTER_CR_XP[monster.monsterId]?.cr || 0.25;
    const monsterType = determineMonsterType(monster.monsterId, cr);
    const dropChance = ITEM_DROP_CHANCE[monsterType];
    
    // Calculate actual drop chance (base + CR scaling, capped at max)
    const actualDropChance = Math.min(dropChance.max, dropChance.base + (cr * dropChance.perCR));
    
    // First roll: Does this monster drop an item?
    if (Math.random() < actualDropChance) {
      // Second roll: What rarity is the item?
      const rarity = rollLootRarity(monsterType);
      
      // Third roll: What specific item is it?
      const item = rollLootItem(rarity);
      items.push(item);
      
      // Boss monsters have a small chance to drop a second item
      if (monsterType === 'boss' && Math.random() < 0.30) {
        const bonusRarity = rollLootRarity(monsterType);
        const bonusItem = rollLootItem(bonusRarity);
        items.push(bonusItem);
      }
    }
  }
  
  return items;
}

// Generate treasure based on CR (DMG-style individual treasure)
// Now uses the new two-roll loot system with monster type-based rarity distribution
function generateTreasure(monsters: { monsterId: string; cr?: number }[]): TreasureLoot {
  const loot: TreasureLoot = {
    coins: { gold: 0, silver: 0, copper: 0 },
    items: []
  };
  
  // Calculate total CR for treasure purposes
  let totalCR = 0;
  monsters.forEach(m => {
    const crInfo = MONSTER_CR_XP[m.monsterId];
    totalCR += crInfo?.cr || 0.25;
  });
  
  // Generate coins based on CR range (DMG Individual Treasure Tables)
  if (totalCR <= 4) {
    // CR 0-4: mostly copper and silver, some gold
    loot.coins.copper = rollDice(5, 6);
    loot.coins.silver = rollDice(4, 6);
    loot.coins.gold = rollDice(2, 6);
  } else if (totalCR <= 10) {
    // CR 5-10: more silver and gold
    loot.coins.silver = rollDice(6, 6) * 2;
    loot.coins.gold = rollDice(4, 6) * 2;
  } else if (totalCR <= 16) {
    // CR 11-16: gold and electrum (convert to gold)
    loot.coins.gold = rollDice(4, 6) * 10;
  } else {
    // CR 17+: lots of gold and platinum (convert to gold)
    loot.coins.gold = rollDice(4, 6) * 25;
  }
  
  // Generate item drops using new two-roll loot system
  // Each monster is evaluated individually for drops based on type (normal/elite/boss)
  // Normal mobs: max Rare, Elite mobs: max Very Rare, Boss mobs: can drop Legendary/Artifact
  loot.items = generateMonsterLoot(monsters);
  
  return loot;
}

// Initialize combat state for all combatants
function initializeCombatState(
  playerId: string,
  playerSpeed: number,
  monsters: MonsterInstance[],
  npcPartyMembers?: Array<{ id: string; speed: number }>
): CombatState {
  const turnStates: Record<string, CombatantTurnState> = {};
  
  // Player turn state
  turnStates[playerId] = {
    id: playerId,
    isPlayer: true,
    movementRemaining: playerSpeed,
    actionUsed: false,
    bonusActionUsed: false,
    reactionUsed: false
  };
  
  // NPC party member turn states (allies)
  if (npcPartyMembers) {
    npcPartyMembers.forEach(npc => {
      turnStates[`npc-${npc.id}`] = {
        id: `npc-${npc.id}`,
        isPlayer: true, // Fights on player's side
        movementRemaining: npc.speed,
        actionUsed: false,
        bonusActionUsed: false,
        reactionUsed: false
      };
    });
  }
  
  // Monster turn states
  monsters.forEach(monster => {
    turnStates[monster.id] = {
      id: monster.id,
      isPlayer: false,
      movementRemaining: monster.speed,
      actionUsed: false,
      bonusActionUsed: false,
      reactionUsed: false
    };
  });
  
  return {
    turnStates,
    round: 1,
    currentTurnId: playerId,
    combatLog: []
  };
}

// Get equipped weapon info from character
interface EquippedWeaponInfo {
  name: string;
  damageDice: string;
  damageType: string;
  attackBonus: number;
  damageBonus: number;
  isFinesse: boolean;
  isRanged: boolean; // Uses DEX (ammunition weapons only)
  isThrown: boolean; // Can be thrown (javelins, daggers) - still uses STR unless finesse
  rangeNormal?: number;
  rangeLong?: number;
  properties: string[];
}

function getEquippedWeapon(character: Character): EquippedWeaponInfo {
  const equipment = character.equipment as Record<string, any> | null;
  const mainHandItem = equipment?.mainHand;
  
  // Default unarmed strike (1 + STR mod damage per PHB)
  const defaultWeapon: EquippedWeaponInfo = {
    name: 'Unarmed Strike',
    damageDice: '1d1', // Will roll 1, then add STR modifier
    damageType: 'bludgeoning',
    attackBonus: 0,
    damageBonus: 0,
    isFinesse: false,
    isRanged: false,
    isThrown: false,
    properties: []
  };
  
  // Class-based fallback weapons when no weapon equipped
  const classDefaultWeapons: Record<string, { name: string; dice: string; type: string; isFinesse?: boolean }> = {
    barbarian: { name: 'Greataxe', dice: '1d12', type: 'slashing' },
    fighter: { name: 'Longsword', dice: '1d8', type: 'slashing' },
    paladin: { name: 'Longsword', dice: '1d8', type: 'slashing' },
    ranger: { name: 'Longbow', dice: '1d8', type: 'piercing' },
    rogue: { name: 'Shortsword', dice: '1d6', type: 'piercing', isFinesse: true },
    monk: { name: 'Quarterstaff', dice: '1d6', type: 'bludgeoning' },
    cleric: { name: 'Mace', dice: '1d6', type: 'bludgeoning' },
    druid: { name: 'Quarterstaff', dice: '1d6', type: 'bludgeoning' },
    bard: { name: 'Rapier', dice: '1d8', type: 'piercing', isFinesse: true },
    warlock: { name: 'Eldritch Blast', dice: '1d10', type: 'force' },
    sorcerer: { name: 'Dagger', dice: '1d4', type: 'piercing', isFinesse: true },
    wizard: { name: 'Quarterstaff', dice: '1d6', type: 'bludgeoning' }
  };
  
  if (!mainHandItem || !mainHandItem.category || mainHandItem.category !== 'weapon') {
    // Use class default weapon
    const classDefault = classDefaultWeapons[character.class.toLowerCase()];
    if (classDefault) {
      return {
        name: classDefault.name,
        damageDice: classDefault.dice,
        damageType: classDefault.type,
        attackBonus: 0,
        damageBonus: 0,
        isFinesse: classDefault.isFinesse || false,
        isRanged: ['Longbow', 'Shortbow', 'Light Crossbow', 'Hand Crossbow', 'Heavy Crossbow', 'Eldritch Blast'].includes(classDefault.name),
        isThrown: false,
        properties: classDefault.isFinesse ? ['finesse'] : []
      };
    }
    return defaultWeapon;
  }
  
  // Extract weapon properties
  const properties = (mainHandItem.properties as string[]) || [];
  const isFinesse = properties.includes('finesse');
  const isThrown = properties.includes('thrown');
  // A weapon uses DEX (is "ranged") ONLY if it has 'ammunition' property (bows, crossbows)
  // Thrown weapons use STR even when thrown at range, per PHB
  const hasAmmunition = properties.includes('ammunition');
  const isRanged = hasAmmunition; // Only ammunition weapons use DEX
  
  return {
    name: mainHandItem.name || 'Unknown Weapon',
    damageDice: mainHandItem.damageAmount || '1d4',
    damageType: mainHandItem.damageType || 'bludgeoning',
    attackBonus: mainHandItem.attackBonus || 0,
    damageBonus: mainHandItem.damageBonus || 0,
    isFinesse,
    isRanged,
    isThrown,
    rangeNormal: mainHandItem.rangeNormal,
    rangeLong: mainHandItem.rangeLong,
    properties
  };
}

// Get attack bonus for player using equipped weapon
function getPlayerAttackBonus(character: Character): number {
  const weapon = getEquippedWeapon(character);
  
  // D&D 5e PHB Rules for attack ability modifiers:
  // - Finesse weapons: use higher of STR or DEX
  // - Ranged weapons (bows, crossbows with ammunition): use DEX
  // - Thrown weapons (javelins, handaxes): use STR even when thrown
  // - Melee weapons: use STR
  let abilityMod: number;
  if (weapon.isFinesse) {
    // Finesse weapons can use either STR or DEX
    abilityMod = Math.max(getAbilityMod(character.str), getAbilityMod(character.dex));
  } else if (weapon.isRanged) {
    // Only true ranged weapons (ammunition property) use DEX
    abilityMod = getAbilityMod(character.dex);
  } else {
    // Melee and thrown weapons use STR
    abilityMod = getAbilityMod(character.str);
  }
  
  const profBonus = getProficiencyBonus(character.level);
  const weaponBonus = weapon.attackBonus;
  
  return abilityMod + profBonus + weaponBonus;
}

// Get player damage dice based on equipped weapon
function getPlayerDamageDice(character: Character): string {
  const weapon = getEquippedWeapon(character);
  return weapon.damageDice;
}

// Get damage modifier for player using equipped weapon
function getPlayerDamageModifier(character: Character): number {
  const weapon = getEquippedWeapon(character);
  
  // D&D 5e PHB Rules for damage ability modifiers:
  // - Finesse weapons: use higher of STR or DEX
  // - Ranged weapons (bows, crossbows with ammunition): use DEX
  // - Thrown weapons (javelins, handaxes): use STR even when thrown
  // - Melee weapons: use STR
  let abilityMod: number;
  if (weapon.isFinesse) {
    // Finesse weapons can use either STR or DEX
    abilityMod = Math.max(getAbilityMod(character.str), getAbilityMod(character.dex));
  } else if (weapon.isRanged) {
    // Only true ranged weapons (ammunition property) use DEX
    abilityMod = getAbilityMod(character.dex);
  } else {
    // Melee and thrown weapons use STR
    abilityMod = getAbilityMod(character.str);
  }
  
  return abilityMod + weapon.damageBonus;
}

// Apply racial resistances/immunities to damage (D&D 5e PHB Chapter 2)
// PHB p. 197: Resistance and vulnerability are applied after all other modifiers
// Multiple resistances/immunities don't stack - you either have it or you don't
function applyRacialDamageModifiers(
  character: Character,
  damage: number,
  damageType: string,
  playerConditions: Array<{ id: string; resistances?: string[] }> = []
): { 
  modifiedDamage: number; 
  resistanceApplied: boolean; 
  immunityApplied: boolean;
  resistanceSource?: string;
} {
  // Check subrace first, then fall back to base race
  const subrace = character.subrace?.toLowerCase().replace(/\s+/g, '-') || '';
  const race = character.race?.toLowerCase().replace(/\s+/g, '-') || 'human';
  const normalizedDamageType = damageType.toLowerCase() as DamageType;
  
  // Check for immunity first (takes precedence over resistance)
  // Check subrace first for more specific traits
  if (hasRacialImmunity(subrace, normalizedDamageType) || hasRacialImmunity(race, normalizedDamageType)) {
    return { 
      modifiedDamage: 0, 
      resistanceApplied: false, 
      immunityApplied: true,
      resistanceSource: `${subrace || race} racial immunity to ${damageType}`
    };
  }
  
  // Check for racial resistance (check subrace first)
  const hasSubraceResistance = hasRacialResistance(subrace, normalizedDamageType);
  const hasBaseRaceResistance = hasRacialResistance(race, normalizedDamageType);
  
  if (hasSubraceResistance || hasBaseRaceResistance) {
    // PHB p. 197: Halve damage (round down is standard for D&D 5e)
    return { 
      modifiedDamage: Math.floor(damage / 2), 
      resistanceApplied: true, 
      immunityApplied: false,
      resistanceSource: `${hasSubraceResistance ? subrace : race} racial resistance to ${damageType}`
    };
  }
  
  // Check for condition-based resistances (rage, bear totem, etc.)
  // These don't stack with racial resistance (PHB p. 197)
  for (const condition of playerConditions) {
    if (condition.resistances?.includes(normalizedDamageType)) {
      return { 
        modifiedDamage: Math.floor(damage / 2), 
        resistanceApplied: true, 
        immunityApplied: false,
        resistanceSource: `${condition.id} resistance to ${damageType}`
      };
    }
  }
  
  return { 
    modifiedDamage: damage, 
    resistanceApplied: false, 
    immunityApplied: false 
  };
}

// Get character's active resistances from race and subrace
function getCharacterResistances(character: Character): DamageType[] {
  const subrace = character.subrace?.toLowerCase().replace(/\s+/g, '-') || '';
  const race = character.race?.toLowerCase().replace(/\s+/g, '-') || 'human';
  
  // Get traits from subrace first (more specific), then base race
  const subraceTraits = getRacialTraits(subrace);
  const raceTraits = getRacialTraits(race);
  
  // Combine resistances (subrace traits take precedence for same type)
  const resistances = new Set<DamageType>();
  subraceTraits?.resistances?.forEach(r => resistances.add(r));
  raceTraits?.resistances?.forEach(r => resistances.add(r));
  
  return Array.from(resistances);
}

// Get character's active immunities from race and subrace
function getCharacterImmunities(character: Character): DamageType[] {
  const subrace = character.subrace?.toLowerCase().replace(/\s+/g, '-') || '';
  const race = character.race?.toLowerCase().replace(/\s+/g, '-') || 'human';
  
  const subraceTraits = getRacialTraits(subrace);
  const raceTraits = getRacialTraits(race);
  
  const immunities = new Set<DamageType>();
  subraceTraits?.immunities?.forEach(i => immunities.add(i));
  raceTraits?.immunities?.forEach(i => immunities.add(i));
  
  return Array.from(immunities);
}

// Check for Half-Orc Relentless Endurance trait
function hasRelentlessEndurance(character: Character): boolean {
  const subrace = character.subrace?.toLowerCase().replace(/\s+/g, '-') || '';
  const race = character.race?.toLowerCase().replace(/\s+/g, '-') || '';
  
  const subraceTraits = getRacialTraits(subrace);
  const raceTraits = getRacialTraits(race);
  
  return subraceTraits?.relentlessEndurance === true || raceTraits?.relentlessEndurance === true;
}

// Check for Halfling Lucky trait (reroll 1s on d20 rolls)
// PHB p. 28: When you roll a 1 on the d20 for an attack roll, ability check, or saving throw
function hasHalflingLucky(character: Character): boolean {
  const subrace = character.subrace?.toLowerCase().replace(/\s+/g, '-') || '';
  const race = character.race?.toLowerCase().replace(/\s+/g, '-') || '';
  
  const subraceTraits = getRacialTraits(subrace);
  const raceTraits = getRacialTraits(race);
  
  return subraceTraits?.rerollOnes === true || raceTraits?.rerollOnes === true;
}

// Execute NPC party member decision - resolves the AI's tactical choice into game actions
function executeNPCDecision(
  decision: { actionType: string; targetId?: string; spellName?: string; moveToPosition?: { q: number; r: number }; reasoning?: string },
  npcData: any,
  npcPosition: { q: number; r: number },
  monsters: MonsterInstance[],
  npcPositions: Record<string, { q: number; r: number }>,
  combatState: CombatState,
  playerPosition?: { q: number; r: number },
  playerHp?: number,
  playerMaxHp?: number,
  npcPartyMembers?: any[],
  mapWidth: number = 20,
  mapHeight: number = 16,
  npcTurnState?: CombatantTurnState
): { message: string; damage?: number; hit?: boolean; targetId?: string; newPosition?: { q: number; r: number }; healingDone?: number; healingTarget?: string; movementUsed?: number; actionUsed?: boolean } {
  const npcName = npcData.name;
  const npcSpeed = npcData.speed || 30;
  const movementRemaining = npcTurnState?.movementRemaining ?? npcSpeed;
  const { actionType, targetId, spellName, moveToPosition, reasoning } = decision;
  
  const getAbilityMod = (score: number) => Math.floor((score - 10) / 2);
  
  // Build occupied hexes map for collision detection
  const occupiedHexes: Record<string, string> = {};
  if (playerPosition) {
    occupiedHexes[`${playerPosition.q},${playerPosition.r}`] = 'player';
  }
  for (const m of monsters) {
    if (m.currentHp > 0) {
      occupiedHexes[`${m.position.q},${m.position.r}`] = m.id;
    }
  }
  for (const [npcId, pos] of Object.entries(npcPositions)) {
    if (npcId !== npcData.id && pos) {
      occupiedHexes[`${pos.q},${pos.r}`] = npcId;
    }
  }
  
  // Find target monster if applicable
  const targetMonster = targetId ? monsters.find(m => m.id === targetId && m.currentHp > 0) : null;
  
  switch (actionType) {
    case 'attack': {
      if (!targetMonster) {
        return { message: `${npcName} readies for combat.` };
      }
      
      const weapon = (npcData.equipment || []).find((e: any) => e.type === 'weapon' && e.equipped);
      const weaponName = weapon?.name || 'unarmed strike';
      const damageDice = weapon?.damage || '1d4';
      const damageType = weapon?.damageType || 'bludgeoning';
      const isFinesse = weapon?.properties?.includes('finesse');
      
      const strMod = getAbilityMod(npcData.str);
      const dexMod = getAbilityMod(npcData.dex);
      const attackMod = isFinesse ? Math.max(strMod, dexMod) : strMod;
      const profBonus = Math.ceil(npcData.level / 4) + 1;
      
      const attackRoll = Math.floor(Math.random() * 20) + 1;
      const totalAttack = attackRoll + attackMod + profBonus;
      const isCrit = attackRoll === 20;
      const hit = isCrit || totalAttack >= targetMonster.ac;
      
      if (hit) {
        const [numDice, dieSize] = damageDice.split('d').map(Number);
        let damageTotal = 0;
        const rollCount = isCrit ? numDice * 2 : numDice;
        for (let i = 0; i < rollCount; i++) {
          damageTotal += Math.floor(Math.random() * dieSize) + 1;
        }
        damageTotal += attackMod;
        
        return {
          message: `${npcName} attacks ${targetMonster.name} with ${weaponName}. ${isCrit ? 'CRITICAL HIT! ' : ''}(${totalAttack} vs AC ${targetMonster.ac}) - ${damageTotal} ${damageType} damage!`,
          damage: damageTotal,
          hit: true,
          targetId: targetMonster.id,
          actionUsed: true
        };
      } else {
        return {
          message: `${npcName} attacks ${targetMonster.name} with ${weaponName}. (${totalAttack} vs AC ${targetMonster.ac}) - Miss!`,
          damage: 0,
          hit: false,
          targetId: targetMonster.id,
          actionUsed: true
        };
      }
    }
    
    case 'spell': {
      const spell = spellName || 'a spell';
      if (targetMonster) {
        const spellcastingMod = getAbilityMod(Math.max(npcData.int, npcData.wis, npcData.cha));
        const profBonus = Math.ceil(npcData.level / 4) + 1;
        const saveDC = 8 + profBonus + spellcastingMod;
        
        const isHealingSpell = ['Cure Wounds', 'Healing Word', 'Mass Healing Word', 'Heal'].includes(spell);
        
        if (isHealingSpell) {
          return { message: `${npcName} casts ${spell} on an ally!`, actionUsed: true };
        }
        
        const spellDamage = 8 + Math.floor(Math.random() * 8);
        
        return {
          message: `${npcName} casts ${spell} at ${targetMonster.name} (DC ${saveDC})! ${spellDamage} damage!`,
          damage: spellDamage,
          hit: true,
          targetId: targetMonster.id,
          actionUsed: true
        };
      }
      return { message: `${npcName} casts ${spell}!`, actionUsed: true };
    }
    
    case 'heal': {
      const spell = spellName || 'Cure Wounds';
      const getAbilMod = (score: number) => Math.floor((score - 10) / 2);
      const wisMod = getAbilMod(npcData.wis || 14);
      const npcLevel = npcData.level || 1;
      
      // Calculate healing based on spell
      let healingDone = 0;
      if (spell === 'Healing Word') {
        healingDone = Math.floor(Math.random() * 4) + 1 + wisMod;
      } else if (spell === 'Cure Wounds') {
        healingDone = Math.floor(Math.random() * 8) + 1 + wisMod;
      } else if (spell === 'Mass Healing Word') {
        healingDone = Math.floor(Math.random() * 4) + 1 + wisMod;
      } else {
        healingDone = Math.floor(Math.random() * 8) + 1 + wisMod;
      }
      
      // Determine who to heal - prioritize player at 0 HP, then lowest HP ally
      let healTarget = 'player';
      let healTargetName = 'the player';
      
      if (targetId === 'player' || (playerHp !== undefined && playerHp <= 0)) {
        healTarget = 'player';
        healTargetName = 'the player';
      } else if (targetId && targetId !== 'player' && npcPartyMembers) {
        const targetNpc = npcPartyMembers.find((n: any) => n.id === targetId);
        if (targetNpc) {
          healTarget = targetId;
          healTargetName = targetNpc.name;
        }
      }
      
      // Use a spell slot if available
      if (npcData.spellSlots) {
        for (const [level, slots] of Object.entries(npcData.spellSlots)) {
          const slotData = slots as { max: number; used: number };
          if (slotData.max - slotData.used > 0) {
            slotData.used++;
            break;
          }
        }
      }
      
      return { 
        message: `${npcName} casts ${spell} on ${healTargetName}, healing for ${healingDone} HP!`,
        healingDone,
        healingTarget: healTarget,
        actionUsed: true
      };
    }
    
    case 'move': {
      if (moveToPosition) {
        // Helper to check if position is within map bounds
        const isInBounds = (pos: { q: number; r: number }) => 
          pos.q >= 1 && pos.q < mapWidth - 1 && pos.r >= 1 && pos.r < mapHeight - 1;
        
        // Calculate maximum hexes NPC can move this turn
        const maxHexes = Math.floor(movementRemaining / HEX_SIZE_FEET);
        if (maxHexes <= 0) {
          return { message: `${npcName} has no movement remaining.`, movementUsed: 0 };
        }
        
        // Clamp target position to map bounds first
        const clampedTarget = {
          q: Math.max(1, Math.min(mapWidth - 2, moveToPosition.q)),
          r: Math.max(1, Math.min(mapHeight - 2, moveToPosition.r))
        };
        
        // Calculate distance to target
        const distanceToTarget = hexDistance(npcPosition, clampedTarget);
        
        // If target is beyond movement range, move as far as possible toward it
        let finalTarget = clampedTarget;
        if (distanceToTarget > maxHexes) {
          // Calculate direction and move step-by-step toward target
          const direction = {
            q: clampedTarget.q - npcPosition.q,
            r: clampedTarget.r - npcPosition.r
          };
          const length = Math.sqrt(direction.q * direction.q + direction.r * direction.r);
          if (length > 0) {
            finalTarget = {
              q: Math.round(npcPosition.q + (direction.q / length) * maxHexes),
              r: Math.round(npcPosition.r + (direction.r / length) * maxHexes)
            };
            // Clamp to bounds
            finalTarget.q = Math.max(1, Math.min(mapWidth - 2, finalTarget.q));
            finalTarget.r = Math.max(1, Math.min(mapHeight - 2, finalTarget.r));
          }
        }
        
        const targetKey = `${finalTarget.q},${finalTarget.r}`;
        
        // Check if target hex is occupied or out of bounds
        if (occupiedHexes[targetKey] || !isInBounds(finalTarget)) {
          // Target is occupied or invalid - find a valid adjacent hex using shared hex neighbor logic
          const neighbors = getHexNeighbors(finalTarget);
          
          // Find a valid adjacent hex that isn't occupied, is in bounds, within movement range, and isn't our current position
          for (const adjPos of neighbors) {
            const adjKey = `${adjPos.q},${adjPos.r}`;
            const adjDistance = hexDistance(npcPosition, adjPos);
            // Check bounds (valid map coordinates - stay inside the walls)
            if (!isInBounds(adjPos)) continue;
            if (adjDistance > maxHexes) continue; // Must be within movement range
            if (!occupiedHexes[adjKey] && (adjPos.q !== npcPosition.q || adjPos.r !== npcPosition.r)) {
              const movementUsed = adjDistance * HEX_SIZE_FEET;
              return {
                message: `${npcName} moves adjacent to ${targetMonster?.name || 'the target'}. (${movementUsed} ft)`,
                newPosition: adjPos,
                movementUsed
              };
            }
          }
          // No valid adjacent hex found - NPC holds position
          return { message: `${npcName} holds position (all nearby hexes occupied).`, movementUsed: 0 };
        }
        
        const actualDistance = hexDistance(npcPosition, finalTarget);
        const movementUsed = actualDistance * HEX_SIZE_FEET;
        return {
          message: `${npcName} moves to a better position. (${movementUsed} ft)`,
          newPosition: finalTarget,
          movementUsed
        };
      }
      return { message: `${npcName} repositions.`, movementUsed: 0 };
    }
    
    case 'dodge': {
      return { message: `${npcName} takes the Dodge action, gaining advantage on DEX saves.`, actionUsed: true };
    }
    
    case 'disengage': {
      return { message: `${npcName} disengages from combat.`, actionUsed: true };
    }
    
    case 'help': {
      return { message: `${npcName} assists an ally with the Help action!`, actionUsed: true };
    }
    
    default:
      return { message: `${npcName} ${reasoning || 'takes a defensive stance'}.`, actionUsed: true };
  }
}

// Monster AI decision making - uses AI-powered tactical decisions based on D&D 5e rules
// Now supports targeting both player AND NPC party members
interface MonsterTurnContext {
  monster: MonsterInstance;
  playerPosition: { q: number; r: number };
  combatMapLayout: HexCell[];
  character: Character;
  sessionId: string;
  allMonsters?: MonsterInstance[];
  npcPartyMembers?: Array<{ id: string; name: string; currentHp: number; maxHp: number; ac: number }>;
  npcPositions?: Record<string, { q: number; r: number }>;
  occupiedHexes?: Record<string, string>;
}

async function executeMonsterTurn(
  monster: MonsterInstance,
  playerPosition: { q: number, r: number },
  combatMapLayout: HexCell[],
  character: Character,
  sessionId: string,
  allMonsters?: MonsterInstance[],
  npcPartyMembers?: Array<{ id: string; name: string; currentHp: number; maxHp: number; ac: number }>,
  npcPositions?: Record<string, { q: number; r: number }>,
  occupiedHexes?: Record<string, string>
): Promise<{ action: string, damage?: number, hit?: boolean, message: string, newPosition?: { q: number, r: number }, fled?: boolean, targetId?: string, targetType?: 'player' | 'npc' }> {
  const originalPosition = { ...monster.position };
  const movementInHexes = Math.floor(monster.speed / HEX_SIZE_FEET);
  
  // Build target list - monsters can now target both player AND NPC party members
  const potentialTargets: Array<{ id: string; name: string; position: { q: number; r: number }; hp: number; maxHp: number; ac: number; isPlayer: boolean }> = [];
  
  // Add player as target
  const basePlayerAC = calculateAC(character);
  const session = await storage.getSoloSession(sessionId);
  const playerHp = session?.currentHp || 0;
  if (playerHp > 0) {
    potentialTargets.push({
      id: 'player',
      name: character.name,
      position: playerPosition,
      hp: playerHp,
      maxHp: session?.maxHp || 1,
      ac: basePlayerAC,
      isPlayer: true
    });
  }
  
  // Add NPC party members as targets
  if (npcPartyMembers && npcPositions) {
    for (const npc of npcPartyMembers) {
      const pos = npcPositions[npc.id];
      if (pos && npc.currentHp > 0) {
        potentialTargets.push({
          id: npc.id,
          name: npc.name,
          position: pos,
          hp: npc.currentHp,
          maxHp: npc.maxHp,
          ac: npc.ac,
          isPlayer: false
        });
      }
    }
  }
  
  // If no valid targets, skip turn
  if (potentialTargets.length === 0) {
    return {
      action: 'skip',
      message: `${monster.name} has no valid targets.`
    };
  }
  
  // Select best target based on proximity (closest target gets priority)
  const sortedTargets = potentialTargets.sort((a, b) => {
    const distA = hexDistance(monster.position, a.position);
    const distB = hexDistance(monster.position, b.position);
    
    // Prioritize adjacent targets first
    if (distA <= 1 && distB > 1) return -1;
    if (distB <= 1 && distA > 1) return 1;
    
    // Then prefer targets with lower HP percentage (easier kill)
    const hpPercentA = a.hp / a.maxHp;
    const hpPercentB = b.hp / b.maxHp;
    if (hpPercentA < 0.25 && hpPercentB >= 0.25) return -1;
    if (hpPercentB < 0.25 && hpPercentA >= 0.25) return 1;
    
    // Finally sort by distance
    return distA - distB;
  });
  
  const selectedTarget = sortedTargets[0];
  const targetPosition = selectedTarget.position;
  const distanceToTarget = hexDistance(monster.position, targetPosition);
  const distanceInFeet = distanceToTarget * HEX_SIZE_FEET;
  
  // Determine if player is a spellcaster (for tactical decisions)
  const spellcasterClasses = ['wizard', 'sorcerer', 'warlock', 'cleric', 'druid', 'bard'];
  const isTargetSpellcaster = selectedTarget.isPlayer && spellcasterClasses.includes(character.class.toLowerCase());
  
  // Calculate cover from monster to target
  const targetCover = getCoverFromLineOfFire(
    monster.position.q, monster.position.r,
    targetPosition.q, targetPosition.r,
    combatMapLayout
  );
  const targetCoverBonus = targetCover === 'half' ? 2 : targetCover === 'threeQuarters' ? 5 : 0;
  const targetAC = selectedTarget.ac + targetCoverBonus;
  const estimatedAC = targetAC >= 18 ? 'high' : targetAC >= 14 ? 'medium' : 'low';
  
  // Count nearby monster allies
  const alliesNearby = allMonsters 
    ? allMonsters.filter(m => m.id !== monster.id && m.currentHp > 0 && hexDistance(m.position, monster.position) <= 2).length 
    : 0;
  
  // Build combat situation for AI decision
  const situation: CombatSituation = {
    monster: {
      name: monster.name,
      currentHp: monster.currentHp,
      maxHp: monster.maxHp,
      int: monster.int || 10,
      wis: monster.wis || 10,
      speed: monster.speed,
      position: monster.position,
      actions: monster.actions.map(a => ({ 
        name: a.name, 
        range: a.range || '5 ft', 
        damage: a.damage || '1d4',
        damageType: a.damageType
      })),
      conditions: monster.conditions || []
    },
    player: {
      name: selectedTarget.name,
      className: selectedTarget.isPlayer ? character.class : 'NPC',
      position: targetPosition,
      estimatedAC,
      isSpellcaster: isTargetSpellcaster
    },
    battlefield: {
      distanceInFeet,
      nearestCover: undefined, // TODO: Implement cover detection
      flankingPosition: undefined // TODO: Implement flanking detection
    },
    alliesNearby
  };
  
  // Get tactical decision from AI
  const tacticalDecision = await getAITacticalDecision(situation);
  
  let message = "";
  let movedPosition = { ...monster.position };
  let didMove = false;
  
  // Select the action based on AI decision
  const selectedAction = monster.actions[tacticalDecision.selectedActionIndex] || monster.actions[0];
  const actionRangeMatch = selectedAction.range?.match(/(\d+)/);
  const actionRangeInFeet = actionRangeMatch ? parseInt(actionRangeMatch[1]) : 5;
  const actionRangeInHexes = Math.ceil(actionRangeInFeet / HEX_SIZE_FEET);
  
  // Log the tactical decision
  await storage.createSoloLog({
    sessionId,
    type: 'tactics',
    actor: monster.name,
    payload: { 
      decision: tacticalDecision.action, 
      reasoning: tacticalDecision.reasoning,
      monsterInt: monster.int || 10,
      monsterWis: monster.wis || 10,
      hpPercent: Math.round((monster.currentHp / monster.maxHp) * 100)
    }
  });
  
  // Handle flee/retreat action
  if (tacticalDecision.shouldFlee) {
    const retreatPos = findRetreatPosition(monster.position, playerPosition, combatMapLayout, movementInHexes);
    if (retreatPos) {
      const stepsTaken = hexDistance(monster.position, retreatPos);
      monster.position = retreatPos;
      movedPosition = retreatPos;
      const movedFeet = stepsTaken * HEX_SIZE_FEET;
      
      await storage.createSoloLog({
        sessionId,
        type: 'movement',
        actor: monster.name,
        payload: { from: originalPosition, to: retreatPos, distance: movedFeet, reason: 'fleeing - wounded' }
      });
      
      return {
        action: 'flee',
        message: `${monster.name} is badly wounded and flees ${movedFeet} ft! (${tacticalDecision.reasoning})`,
        newPosition: retreatPos,
        fled: true
      };
    }
    // If can't retreat, continue to attack
    message += `${monster.name} is cornered and fights desperately! `;
  }
  
  // Handle hold_position - monster stays in place and attacks only if already in range
  if (tacticalDecision.action === 'hold_position') {
    await storage.createSoloLog({
      sessionId,
      type: 'movement',
      actor: monster.name,
      payload: { from: originalPosition, to: originalPosition, distance: 0, reason: 'holding position' }
    });
    
    // Check if in range to attack from current position
    if (distanceToTarget > actionRangeInHexes) {
      // Not in range, hold position and wait
      return {
        action: 'hold',
        message: `${monster.name} holds position, watching warily. (${tacticalDecision.reasoning})`,
        newPosition: movedPosition,
        targetId: selectedTarget.id,
        targetType: selectedTarget.isPlayer ? 'player' : 'npc'
      };
    }
    // In range, fall through to attack logic below
  }
  // Handle ranged attack positioning
  else if (tacticalDecision.action === 'ranged_attack' || tacticalDecision.action === 'retreat') {
    const rangedPos = findRangedPosition(monster.position, targetPosition, combatMapLayout, actionRangeInFeet, movementInHexes);
    
    // Only move if we got a valid position different from current
    if (rangedPos && (rangedPos.q !== monster.position.q || rangedPos.r !== monster.position.r)) {
      const stepsTaken = hexDistance(monster.position, rangedPos);
      const movedFeet = stepsTaken * HEX_SIZE_FEET;
      
      // Moving to better ranged position
      const moveDirection = hexDistance(rangedPos, targetPosition) > hexDistance(monster.position, targetPosition) ? 'back' : 'into position';
      message += `${monster.name} repositions ${movedFeet} ft ${moveDirection}. `;
      
      movedPosition = rangedPos;
      monster.position = rangedPos;
      didMove = true;
      
      await storage.createSoloLog({
        sessionId,
        type: 'movement',
        actor: monster.name,
        payload: { from: originalPosition, to: rangedPos, distance: movedFeet, reason: 'tactical repositioning for ranged attack', target: selectedTarget.name }
      });
    }
    // If position helper returned null or same position, stay put and attack from current position
  }
  // Handle move to melee range - now includes hex occupancy checking
  else if (tacticalDecision.action === 'move_attack' || tacticalDecision.action === 'attack' || distanceToTarget > actionRangeInHexes) {
    const HEX_NEIGHBORS = [
      { dq: 1, dr: 0 }, { dq: -1, dr: 0 },
      { dq: 0, dr: 1 }, { dq: 0, dr: -1 },
      { dq: 1, dr: -1 }, { dq: -1, dr: 1 }
    ];
    
    let remainingMovement = movementInHexes;
    let currentPos = { ...monster.position };
    let stepsTaken = 0;
    
    while (remainingMovement > 0 && hexDistance(currentPos, targetPosition) > actionRangeInHexes) {
      const currentDist = hexDistance(currentPos, targetPosition);
      let bestNeighbor: { q: number; r: number } | null = null;
      let bestDist = currentDist;
      
      for (const dir of HEX_NEIGHBORS) {
        const neighbor = { q: currentPos.q + dir.dq, r: currentPos.r + dir.dr };
        const neighborCell = combatMapLayout.find(c => c.q === neighbor.q && c.r === neighbor.r);
        
        // Check if hex is walkable AND not occupied by another combatant
        const hexKey = `${neighbor.q},${neighbor.r}`;
        const isOccupied = occupiedHexes && hexKey in occupiedHexes && occupiedHexes[hexKey] !== monster.id;
        
        if (neighborCell && neighborCell.walkable && !isOccupied) {
          const neighborDist = hexDistance(neighbor, targetPosition);
          if (neighborDist < bestDist) {
            bestDist = neighborDist;
            bestNeighbor = neighbor;
          }
        }
      }
      
      if (bestNeighbor) {
        currentPos = bestNeighbor;
        remainingMovement--;
        stepsTaken++;
        didMove = true;
      } else {
        break;
      }
    }
    
    if (didMove) {
      movedPosition = currentPos;
      monster.position = movedPosition;
      const movedFeet = stepsTaken * HEX_SIZE_FEET;
      message += `${monster.name} advances ${movedFeet} ft toward ${selectedTarget.name}. `;
      
      await storage.createSoloLog({
        sessionId,
        type: 'movement',
        actor: monster.name,
        payload: { from: originalPosition, to: movedPosition, distance: movedFeet, stepsTaken, reason: 'engaging target', target: selectedTarget.name }
      });
    }
  }
  
  // Check if in range to attack after movement
  const finalDistance = hexDistance(monster.position, targetPosition);
  if (finalDistance > actionRangeInHexes) {
    return { 
      action: 'move', 
      message: message + `${monster.name} closes distance but cannot attack ${selectedTarget.name} yet.`,
      newPosition: movedPosition,
      targetId: selectedTarget.id,
      targetType: selectedTarget.isPlayer ? 'player' : 'npc'
    };
  }
  
  // Recalculate cover from monster's new position after movement
  const updatedTargetCover = getCoverFromLineOfFire(
    monster.position.q, monster.position.r,
    targetPosition.q, targetPosition.r,
    combatMapLayout
  );
  const updatedTargetCoverBonus = updatedTargetCover === 'half' ? 2 : updatedTargetCover === 'threeQuarters' ? 5 : 0;
  const updatedTargetAC = selectedTarget.ac + updatedTargetCoverBonus;
  
  // Check for full cover - monster cannot attack (PHB p.196)
  if (updatedTargetCover === 'full') {
    return {
      action: 'blocked',
      message: message + `${monster.name} cannot attack - ${selectedTarget.name} has full cover!`,
      newPosition: movedPosition,
      targetId: selectedTarget.id,
      targetType: selectedTarget.isPlayer ? 'player' : 'npc'
    };
  }
  
  // Execute the attack (using updated cover from monster's current position)
  const attackRoll = rollDice(1, 20);
  const attackBonus = selectedAction.attackBonus || 0;
  const attackTotal = attackRoll + attackBonus;
  
  const isCrit = attackRoll === 20;
  const isCritMiss = attackRoll === 1;
  const isHit = isCrit || (!isCritMiss && attackTotal >= updatedTargetAC);
  
  // Determine attack type description
  const isRangedAttack = actionRangeInFeet > 10;
  const attackVerb = isRangedAttack ? 'fires' : 'strikes';
  
  if (isHit) {
    const damageResult = rollDamage(selectedAction.damage || '1d4');
    const totalDamage = isCrit ? damageResult.total * 2 : damageResult.total;
    const coverText = updatedTargetCoverBonus > 0 ? ` (${updatedTargetCover === 'threeQuarters' ? '3/4' : '1/2'} cover +${updatedTargetCoverBonus})` : "";
    
    message += isCrit 
      ? `CRITICAL HIT! ${monster.name} ${attackVerb} ${selectedTarget.name} with ${selectedAction.name} for ${totalDamage} ${selectedAction.damageType || ''} damage!`
      : `${monster.name} ${attackVerb} ${selectedTarget.name} with ${selectedAction.name} (${attackRoll}+${attackBonus}=${attackTotal} vs AC ${updatedTargetAC}${coverText}) dealing ${totalDamage} ${selectedAction.damageType || ''} damage.`;
    
    await storage.createSoloLog({
      sessionId,
      type: 'attack',
      actor: monster.name,
      target: selectedTarget.name,
      payload: { 
        action: selectedAction.name, 
        attackRoll, 
        attackBonus,
        attackTotal, 
        targetAC: updatedTargetAC,
        targetId: selectedTarget.id,
        targetType: selectedTarget.isPlayer ? 'player' : 'npc',
        damage: totalDamage,
        damageType: selectedAction.damageType,
        critical: isCrit,
        isRanged: isRangedAttack,
        cover: updatedTargetCover,
        tacticalReasoning: tacticalDecision.reasoning
      },
      result: 'hit'
    });
    
    return { 
      action: 'attack', 
      damage: totalDamage, 
      hit: true, 
      message, 
      newPosition: movedPosition,
      targetId: selectedTarget.id,
      targetType: selectedTarget.isPlayer ? 'player' : 'npc'
    };
  } else {
    const coverTextMiss = updatedTargetCoverBonus > 0 ? ` (${updatedTargetCover === 'threeQuarters' ? '3/4' : '1/2'} cover +${updatedTargetCoverBonus})` : "";
    message += isCritMiss
      ? `CRITICAL MISS! ${monster.name}'s ${selectedAction.name} goes wildly astray!`
      : `${monster.name} ${attackVerb} ${selectedTarget.name} with ${selectedAction.name} (${attackRoll}+${attackBonus}=${attackTotal} vs AC ${updatedTargetAC}${coverTextMiss}) and misses.`;
    
    await storage.createSoloLog({
      sessionId,
      type: 'attack',
      actor: monster.name,
      target: selectedTarget.name,
      payload: { 
        action: selectedAction.name, 
        attackRoll, 
        attackBonus,
        attackTotal,
        targetAC: updatedTargetAC,
        targetId: selectedTarget.id,
        targetType: selectedTarget.isPlayer ? 'player' : 'npc',
        critical: isCritMiss,
        isRanged: isRangedAttack,
        cover: updatedTargetCover,
        tacticalReasoning: tacticalDecision.reasoning
      },
      result: 'miss'
    });
    
    return { 
      action: 'attack', 
      damage: 0, 
      hit: false, 
      message, 
      newPosition: movedPosition,
      targetId: selectedTarget.id,
      targetType: selectedTarget.isPlayer ? 'player' : 'npc'
    };
  }
}

// Helper function to check for encounters when moving to a tile
async function checkForEncounter(
  sessionId: string, 
  mapId: string, 
  hex: HexCell, 
  userId: string,
  characterId?: string,
  mapExits?: ZoneExit[]
): Promise<any> {
  if (hex.contents === 'monster_spawn') {
    // Check for any completed or active encounter at this exact position
    // Uses targeted query by sessionId, mapId, and position to avoid pagination issues
    const existingEncounter = await storage.getEncounterAtPosition(sessionId, mapId, hex.q, hex.r);
    
    if (existingEncounter) {
      // If encounter was completed/victory_pending, don't respawn - it's permanently cleared
      if (existingEncounter.status === 'completed' || existingEncounter.status === 'victory_pending') {
        return null;
      }
      
      // If encounter is active/pending, return it to resume
      if (existingEncounter.status === 'active' || existingEncounter.status === 'pending') {
        return existingEncounter;
      }
    }
    
    // Note: 'fled' encounters (or no encounter) allow creating a new encounter
    
    // Create an encounter with pending status (combat starts via dedicated endpoint)
    // Store the spawn position so we can clear it after combat
    const encounter = await storage.createSoloEncounter({
      sessionId,
      mapId,
      status: 'pending',
      name: 'Random Encounter',
      description: 'Enemies lurk ahead! Prepare for combat.',
      monsters: [],
      initiativeOrder: [],
      currentTurnIndex: 0,
      round: 1,
      loot: [],
      experienceReward: 50,
      spawnPosition: { q: hex.q, r: hex.r }
    });
    
    await storage.createSoloLog({
      sessionId,
      type: 'encounter',
      actor: 'system',
      payload: { encounterId: encounter.id, message: 'You sense danger ahead...' }
    });
    
    return encounter;
  }
  
  if (hex.contents === 'treasure') {
    // Roll for treasure
    const goldFound = rollDice(4, 10) * 10;
    const silverFound = rollDice(3, 6) * 5;
    const copperFound = rollDice(5, 10);
    
    // Add treasure directly to character inventory
    if (characterId) {
      const character = await storage.getCharacter(characterId);
      if (character) {
        const currentCoins = (character.coins as { cp: number; sp: number; ep: number; gp: number; pp: number }) || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
        const newCoins = {
          cp: (currentCoins.cp || 0) + copperFound,
          sp: (currentCoins.sp || 0) + silverFound,
          ep: currentCoins.ep || 0,
          gp: (currentCoins.gp || 0) + goldFound,
          pp: currentCoins.pp || 0
        };
        
        await storage.updateCharacter(character.id, userId, { coins: newCoins });
      }
    }
    
    await storage.createSoloLog({
      sessionId,
      type: 'discovery',
      actor: 'player',
      payload: { 
        type: 'treasure', 
        message: `You found a treasure chest! Gained ${goldFound} gold, ${silverFound} silver, and ${copperFound} copper.`,
        gold: goldFound,
        silver: silverFound,
        copper: copperFound
      }
    });
    
    return { type: 'treasure', gold: goldFound, silver: silverFound, copper: copperFound };
  }
  
  // Handle zone exit - player stepping on a transition point
  if (hex.contents === 'zone_exit') {
    // Find the zone exit data from the map exits array
    const zoneExit = mapExits?.find(e => e.q === hex.q && e.r === hex.r);
    if (zoneExit) {
      await storage.createSoloLog({
        sessionId,
        type: 'discovery',
        actor: 'player',
        payload: { 
          type: 'zone_exit', 
          message: zoneExit.description,
          targetZone: zoneExit.targetZone,
          targetEnvironment: zoneExit.targetEnvironment
        }
      });
      
      return { 
        type: 'zone_exit', 
        targetZone: zoneExit.targetZone,
        targetEnvironment: zoneExit.targetEnvironment,
        description: zoneExit.description
      };
    }
  }
  
  // Handle objective - player reaching the campaign objective
  if (hex.contents === 'objective') {
    const session = await storage.getSoloSession(sessionId);
    const objective = session?.objective as { type: string; description: string; completed: boolean } | null;
    
    if (objective && !objective.completed) {
      await storage.createSoloLog({
        sessionId,
        type: 'discovery',
        actor: 'player',
        payload: { 
          type: 'objective_reached', 
          message: `You have reached the objective: ${objective.description}`,
          objective: objective.description
        }
      });
      
      return { 
        type: 'objective_reached', 
        description: objective.description,
        objectiveType: objective.type
      };
    }
  }
  
  return null;
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // Setup custom authentication
  await setupAuth(app);
  
  // Register trade skill routes (Bunny Berry Hills crafting zone)
  registerTradeSkillRoutes(app, isAuthenticated);

  // Online Users Route (Public - shows who's currently online)
  app.get("/api/users/online", async (req, res) => {
    try {
      const onlineUsers = await storage.getOnlineUsers(5); // Last 5 minutes
      res.json(onlineUsers);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch online users" });
    }
  });

  // Middleware to update user activity on authenticated requests
  app.use(async (req: any, res, next) => {
    if (req.session?.userId) {
      storage.updateUserActivity(req.session.userId).catch(() => {});
    }
    next();
  });

  // Character Routes (Protected - users can only access their own characters)
  app.post("/api/characters", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      
      // Check character limit
      const currentCount = await storage.countCharactersByUserId(userId);
      if (currentCount >= MAX_CHARACTERS_PER_USER) {
        res.status(400).json({ 
          error: `You can only have ${MAX_CHARACTERS_PER_USER} characters. Please delete one to create a new character.` 
        });
        return;
      }
      
      const validatedData = insertCharacterSchema.parse({
        ...req.body,
        userId
      });
      const character = await storage.createCharacter(validatedData);
      res.json(character);
    } catch (error) {
      if (error instanceof ZodError) {
        res.status(400).json({ error: error.errors });
      } else {
        res.status(500).json({ error: "Failed to create character" });
      }
    }
  });

  app.get("/api/characters", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const characters = await storage.getCharactersByUserId(userId);
      res.json(characters);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch characters" });
    }
  });

  app.get("/api/characters/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const character = await storage.getCharacter(req.params.id);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      // Verify ownership
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      res.json(character);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch character" });
    }
  });

  app.patch("/api/characters/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const character = await storage.getCharacter(req.params.id);
      
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const { updateCharacterSchema } = await import("@shared/schema");
      const parseResult = updateCharacterSchema.safeParse(req.body);
      
      if (!parseResult.success) {
        res.status(400).json({ 
          error: "Invalid update data", 
          details: parseResult.error.flatten() 
        });
        return;
      }

      // Validate spell preparation limits if preparedSpells is being updated
      if (parseResult.data.preparedSpells !== undefined) {
        const { getSpellcastingInfo, getMaxSpellLevel, getMaxPreparedSpells } = await import("@shared/spellcasting");
        
        const charClass = (character.class || '').toLowerCase();
        const spellcastingInfo = getSpellcastingInfo(charClass);
        
        if (spellcastingInfo) {
          // Extract ability scores from character stats
          const stats = character.stats || {};
          const abilityScores = {
            int: stats.intelligence || 10,
            wis: stats.wisdom || 10,
            cha: stats.charisma || 10
          };
          
          const maxSpellLevel = getMaxSpellLevel(charClass, character.level);
          const maxPreparedSpells = getMaxPreparedSpells(charClass, character.level, abilityScores);
          
          // Dedupe spell names to prevent inflation attacks
          const spellNames = [...new Set(parseResult.data.preparedSpells as string[])];
          
          // Fetch the spells from database to validate levels and class
          const spells = await storage.getSpellsByNamesWithClasses(spellNames);
          
          // Verify all requested spells exist in database
          if (spells.length !== spellNames.length) {
            const foundNames = new Set(spells.map(s => s.name));
            const unknownSpells = spellNames.filter(n => !foundNames.has(n));
            res.status(400).json({ 
              error: `Unknown spell(s): ${unknownSpells.join(', ')}`
            });
            return;
          }
          
          // Count non-cantrip spells and validate
          let nonCantripCount = 0;
          for (const spell of spells) {
            const spellLevel = typeof spell.level === 'number' ? spell.level : parseInt(spell.level as string) || 0;
            
            // Check if spell belongs to character's class (normalize both to lowercase)
            const spellClasses = (spell.classes || []).map(c => c.toLowerCase());
            if (!spellClasses.includes(charClass)) {
              res.status(400).json({ 
                error: `Cannot prepare ${spell.name}: this spell is not available to ${character.class} class`
              });
              return;
            }
            
            // Check if spell level is accessible
            if (spellLevel > 0 && spellLevel > maxSpellLevel) {
              res.status(400).json({ 
                error: `Cannot prepare ${spell.name}: spell level ${spellLevel} is not yet accessible at character level ${character.level}`
              });
              return;
            }
            
            if (spellLevel > 0) {
              nonCantripCount++;
            }
          }
          
          // Check spell count limit
          if (nonCantripCount > maxPreparedSpells) {
            res.status(400).json({ 
              error: `Cannot prepare ${nonCantripCount} spells: maximum is ${maxPreparedSpells} at your current level`
            });
            return;
          }
          
          // Replace with validated, deduped spell list
          parseResult.data.preparedSpells = spellNames;
        }
      }

      const updatedCharacter = await storage.updateCharacter(req.params.id, userId, parseResult.data);
      if (!updatedCharacter) {
        res.status(500).json({ error: "Failed to update character" });
        return;
      }
      
      res.json(updatedCharacter);
    } catch (error) {
      console.error("Error updating character:", error);
      res.status(500).json({ error: "Failed to update character" });
    }
  });

  app.delete("/api/characters/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const deleted = await storage.deleteCharacter(req.params.id, userId);
      if (!deleted) {
        res.status(404).json({ error: "Character not found or access denied" });
        return;
      }
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete character" });
    }
  });

  // Bank System - 50 slot storage that doesn't affect weight
  const BANK_SLOT_LIMIT = 50;
  const STACKABLE_TYPES = ['potion', 'consumable', 'crafting', 'ammunition', 'ammo', 'material', 'component', 'food', 'drink'];
  const NON_STACKABLE_TYPES = ['weapon', 'armor', 'shield', 'ring', 'amulet', 'cloak', 'boots', 'gloves', 'helmet', 'belt', 'bracers', 'wondrous', 'staff', 'wand', 'rod'];
  const STACK_LIMIT = 100;

  // Helper to check if item is stackable (weapons, armor, wearables never stack)
  function isItemStackable(item: any): boolean {
    const itemType = (item.type || '').toLowerCase();
    const itemCategory = (item.category || '').toLowerCase();
    
    // Explicitly non-stackable items (weapons, armor, wearables)
    if (NON_STACKABLE_TYPES.includes(itemType) || NON_STACKABLE_TYPES.includes(itemCategory)) {
      return false;
    }
    
    // Items with requiresAttunement are never stackable (magic items)
    if (item.requiresAttunement) {
      return false;
    }
    
    // Explicitly stackable items
    if (item.isStackable) {
      return true;
    }
    
    // Check if type/category is in stackable list
    return STACKABLE_TYPES.includes(itemType) || STACKABLE_TYPES.includes(itemCategory);
  }

  // Helper to get stack limit for item
  function getStackLimit(item: any): number {
    if (item.stackLimit) return Math.min(item.stackLimit, STACK_LIMIT);
    if (isItemStackable(item)) return STACK_LIMIT;
    return 1;
  }

  // Deposit items to bank
  app.post("/api/characters/:id/bank/deposit", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { itemId, quantity = 1 } = req.body;

      if (!itemId) {
        res.status(400).json({ error: "Item ID required" });
        return;
      }

      const character = await storage.getCharacter(req.params.id);
      if (!character || character.userId !== userId) {
        res.status(404).json({ error: "Character not found or access denied" });
        return;
      }

      const inventory = (character.inventory as any[]) || [];
      const bank = (character.bank as any[]) || [];
      
      // Find item in inventory
      const itemIndex = inventory.findIndex(i => i.id === itemId);
      if (itemIndex === -1) {
        res.status(404).json({ error: "Item not found in inventory" });
        return;
      }

      const item = inventory[itemIndex];
      const transferQty = Math.min(quantity, item.quantity);
      
      // Check bank slot limit (count unique non-stackable items + stack slots)
      const uniqueBankSlots = bank.reduce((count, bankItem) => {
        return count + (isItemStackable(bankItem) ? 1 : bankItem.quantity);
      }, 0);
      
      // Check if we can add to existing stack or need new slot
      const existingBankItem = isItemStackable(item) 
        ? bank.find(b => b.name === item.name && b.type === item.type)
        : null;
      
      if (!existingBankItem && uniqueBankSlots >= BANK_SLOT_LIMIT) {
        res.status(400).json({ error: "Bank is full (50 slots max)" });
        return;
      }

      // Update inventory
      const newInventory = [...inventory];
      if (item.quantity <= transferQty) {
        newInventory.splice(itemIndex, 1);
      } else {
        newInventory[itemIndex] = { ...item, quantity: item.quantity - transferQty };
      }

      // Update bank
      const newBank = [...bank];
      if (existingBankItem) {
        const bankIndex = newBank.findIndex(b => b.id === existingBankItem.id);
        const stackLimit = getStackLimit(existingBankItem);
        const newQty = Math.min(existingBankItem.quantity + transferQty, stackLimit);
        newBank[bankIndex] = { ...existingBankItem, quantity: newQty };
      } else {
        newBank.push({
          ...item,
          id: `bank-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          quantity: transferQty,
          equipped: false
        });
      }

      const updated = await storage.updateCharacter(req.params.id, userId, {
        inventory: newInventory,
        bank: newBank
      });

      res.json({ success: true, character: updated });
    } catch (error) {
      console.error("Bank deposit error:", error);
      res.status(500).json({ error: "Failed to deposit item" });
    }
  });

  // Withdraw items from bank
  app.post("/api/characters/:id/bank/withdraw", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { itemId, quantity = 1 } = req.body;

      if (!itemId) {
        res.status(400).json({ error: "Item ID required" });
        return;
      }

      const character = await storage.getCharacter(req.params.id);
      if (!character || character.userId !== userId) {
        res.status(404).json({ error: "Character not found or access denied" });
        return;
      }

      const inventory = (character.inventory as any[]) || [];
      const bank = (character.bank as any[]) || [];
      
      // Find item in bank
      const itemIndex = bank.findIndex(i => i.id === itemId);
      if (itemIndex === -1) {
        res.status(404).json({ error: "Item not found in bank" });
        return;
      }

      const item = bank[itemIndex];
      const transferQty = Math.min(quantity, item.quantity);

      // Update bank
      const newBank = [...bank];
      if (item.quantity <= transferQty) {
        newBank.splice(itemIndex, 1);
      } else {
        newBank[itemIndex] = { ...item, quantity: item.quantity - transferQty };
      }

      // Update inventory - stack if possible
      const newInventory = [...inventory];
      const existingInvItem = isItemStackable(item)
        ? newInventory.find(i => i.name === item.name && i.type === item.type)
        : null;

      if (existingInvItem) {
        const invIndex = newInventory.findIndex(i => i.id === existingInvItem.id);
        const stackLimit = getStackLimit(existingInvItem);
        const newQty = Math.min(existingInvItem.quantity + transferQty, stackLimit);
        newInventory[invIndex] = { ...existingInvItem, quantity: newQty };
      } else {
        newInventory.push({
          ...item,
          id: `inv-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          quantity: transferQty
        });
      }

      const updated = await storage.updateCharacter(req.params.id, userId, {
        inventory: newInventory,
        bank: newBank
      });

      res.json({ success: true, character: updated });
    } catch (error) {
      console.error("Bank withdraw error:", error);
      res.status(500).json({ error: "Failed to withdraw item" });
    }
  });

  // Deposit coins to bank
  app.post("/api/characters/:id/bank/deposit-coins", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { coinType, amount } = req.body;

      if (!coinType || !['cp', 'sp', 'ep', 'gp', 'pp'].includes(coinType)) {
        res.status(400).json({ error: "Invalid coin type" });
        return;
      }
      if (!amount || amount <= 0) {
        res.status(400).json({ error: "Invalid amount" });
        return;
      }

      const character = await storage.getCharacter(req.params.id);
      if (!character || character.userId !== userId) {
        res.status(404).json({ error: "Character not found or access denied" });
        return;
      }

      const coins = (character.coins as any) || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
      const bankCoins = (character.bankCoins as any) || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };

      if (coins[coinType] < amount) {
        res.status(400).json({ error: `Not enough ${coinType.toUpperCase()}` });
        return;
      }

      const newCoins = { ...coins, [coinType]: coins[coinType] - amount };
      const newBankCoins = { ...bankCoins, [coinType]: bankCoins[coinType] + amount };

      const updated = await storage.updateCharacter(req.params.id, userId, {
        coins: newCoins,
        bankCoins: newBankCoins
      });

      res.json({ success: true, character: updated });
    } catch (error) {
      console.error("Bank deposit coins error:", error);
      res.status(500).json({ error: "Failed to deposit coins" });
    }
  });

  // Withdraw coins from bank
  app.post("/api/characters/:id/bank/withdraw-coins", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { coinType, amount } = req.body;

      if (!coinType || !['cp', 'sp', 'ep', 'gp', 'pp'].includes(coinType)) {
        res.status(400).json({ error: "Invalid coin type" });
        return;
      }
      if (!amount || amount <= 0) {
        res.status(400).json({ error: "Invalid amount" });
        return;
      }

      const character = await storage.getCharacter(req.params.id);
      if (!character || character.userId !== userId) {
        res.status(404).json({ error: "Character not found or access denied" });
        return;
      }

      const coins = (character.coins as any) || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
      const bankCoins = (character.bankCoins as any) || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };

      if (bankCoins[coinType] < amount) {
        res.status(400).json({ error: `Not enough ${coinType.toUpperCase()} in bank` });
        return;
      }

      const newCoins = { ...coins, [coinType]: coins[coinType] + amount };
      const newBankCoins = { ...bankCoins, [coinType]: bankCoins[coinType] - amount };

      const updated = await storage.updateCharacter(req.params.id, userId, {
        coins: newCoins,
        bankCoins: newBankCoins
      });

      res.json({ success: true, character: updated });
    } catch (error) {
      console.error("Bank withdraw coins error:", error);
      res.status(500).json({ error: "Failed to withdraw coins" });
    }
  });

  // Update character background details
  app.patch("/api/characters/:id/background", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { background, backgroundDetails } = req.body;

      const character = await storage.getCharacter(req.params.id);
      if (!character || character.userId !== userId) {
        res.status(404).json({ error: "Character not found or access denied" });
        return;
      }

      const updateData: any = {};
      if (background) updateData.background = background;
      if (backgroundDetails) updateData.backgroundDetails = backgroundDetails;

      const updated = await storage.updateCharacter(req.params.id, userId, updateData);
      res.json({ success: true, character: updated });
    } catch (error) {
      console.error("Update background error:", error);
      res.status(500).json({ error: "Failed to update background" });
    }
  });

  // Update character class features
  app.patch("/api/characters/:id/class-features", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { classFeatures, subclass } = req.body;

      const character = await storage.getCharacter(req.params.id);
      if (!character || character.userId !== userId) {
        res.status(404).json({ error: "Character not found or access denied" });
        return;
      }

      const updateData: any = {};
      if (classFeatures) updateData.classFeatures = classFeatures;
      if (subclass) updateData.subclass = subclass;

      const updated = await storage.updateCharacter(req.params.id, userId, updateData);
      res.json({ success: true, character: updated });
    } catch (error) {
      console.error("Update class features error:", error);
      res.status(500).json({ error: "Failed to update class features" });
    }
  });

  // Read-only equipment catalog (browse but can't add)
  app.get("/api/equipment-catalog", async (req, res) => {
    try {
      const { category, search } = req.query;
      
      // Fetch from Open5e API
      let url = 'https://api.open5e.com/v1/weapons/?limit=100';
      if (category === 'armor') {
        url = 'https://api.open5e.com/v1/armor/?limit=100';
      } else if (category === 'gear') {
        url = 'https://api.open5e.com/v1/equipment/?limit=100';
      } else if (category === 'magic-items') {
        url = 'https://api.open5e.com/v1/magicitems/?limit=100';
      }

      const response = await fetch(url);
      if (!response.ok) {
        throw new Error('Failed to fetch equipment catalog');
      }

      const data = await response.json();
      let items = data.results || [];

      // Apply search filter
      if (search && typeof search === 'string') {
        const searchLower = search.toLowerCase();
        items = items.filter((item: any) => 
          item.name?.toLowerCase().includes(searchLower) ||
          item.desc?.toLowerCase().includes(searchLower)
        );
      }

      res.json({ 
        items,
        category: category || 'weapons',
        readOnly: true,
        message: "Equipment can only be obtained by looting in-game"
      });
    } catch (error) {
      console.error("Equipment catalog error:", error);
      res.status(500).json({ error: "Failed to fetch equipment catalog" });
    }
  });

  // Get racial spells for a character
  app.get("/api/characters/:id/racial-spells", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const character = await storage.getCharacter(req.params.id);
      
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const availableSpells = getRacialSpells(character.race, character.subrace || undefined, character.level);
      const allSpells = getAllRacialSpellsForRace(character.race, character.subrace || undefined);
      
      res.json({
        available: availableSpells,
        all: allSpells,
        race: character.race,
        subrace: character.subrace,
        level: character.level
      });
    } catch (error) {
      console.error("Racial spells error:", error);
      res.status(500).json({ error: "Failed to get racial spells" });
    }
  });

  // Get racial spells for any race/subrace (for character creation)
  app.get("/api/racial-spells/:race", async (req, res) => {
    try {
      const { race } = req.params;
      const { subrace, level = '1' } = req.query;
      
      const characterLevel = parseInt(level as string) || 1;
      const subraceStr = subrace ? String(subrace) : undefined;
      
      const availableSpells = getRacialSpells(race, subraceStr, characterLevel);
      const allSpells = getAllRacialSpellsForRace(race, subraceStr);
      
      res.json({
        available: availableSpells,
        all: allSpells,
        race,
        subrace: subraceStr,
        level: characterLevel
      });
    } catch (error) {
      console.error("Racial spells lookup error:", error);
      res.status(500).json({ error: "Failed to get racial spells" });
    }
  });

  // Update character racial spells (sync with current race/level)
  app.post("/api/characters/:id/sync-racial-spells", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const character = await storage.getCharacter(req.params.id);
      
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const racialSpells = getRacialSpells(character.race, character.subrace || undefined, character.level);
      
      const updated = await storage.updateCharacter(req.params.id, userId, {
        racialSpells: racialSpells
      });
      
      res.json({ 
        success: true, 
        character: updated,
        racialSpells
      });
    } catch (error) {
      console.error("Sync racial spells error:", error);
      res.status(500).json({ error: "Failed to sync racial spells" });
    }
  });

  // Backgrounds API
  app.get("/api/backgrounds", async (req, res) => {
    try {
      const { getAllBackgrounds } = await import("@shared/backgrounds");
      res.json(getAllBackgrounds());
    } catch (error) {
      console.error("Get backgrounds error:", error);
      res.status(500).json({ error: "Failed to fetch backgrounds" });
    }
  });

  app.get("/api/backgrounds/:id", async (req, res) => {
    try {
      const { getBackgroundById } = await import("@shared/backgrounds");
      const background = getBackgroundById(req.params.id);
      if (!background) {
        res.status(404).json({ error: "Background not found" });
        return;
      }
      res.json(background);
    } catch (error) {
      console.error("Get background error:", error);
      res.status(500).json({ error: "Failed to fetch background" });
    }
  });

  // Update character background
  app.put("/api/characters/:id/background", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const character = await storage.getCharacter(req.params.id);
      
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const { background, backgroundDetails } = req.body;
      
      const updated = await storage.updateCharacter(req.params.id, userId, {
        background,
        backgroundDetails
      });
      
      res.json({ success: true, character: updated });
    } catch (error) {
      console.error("Update background error:", error);
      res.status(500).json({ error: "Failed to update background" });
    }
  });

  app.post("/api/characters/:id/generate-portrait", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const character = await storage.getCharacter(req.params.id);
      
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      // Build detailed prompt from character info
      const raceInfo = character.subrace ? `${character.subrace} ${character.race}` : character.race;
      const classInfo = character.subclass ? `${character.class} (${character.subclass})` : character.class;
      
      const prompt = `Fantasy character portrait for D&D 5e: A heroic ${raceInfo} ${classInfo} named ${character.name}. High fantasy art style, detailed face with expressive features, dramatic cinematic lighting, epic heroic pose, medieval fantasy setting with rich atmosphere. Professional digital illustration suitable for a tabletop RPG character portrait. Portrait orientation, upper body focus, painterly style.`;

      // Using gpt-image-1 model with Replit's AI Integrations
      // the newest OpenAI image model is "gpt-image-1". do not change this unless explicitly requested by the user
      const response = await openai.images.generate({
        model: "gpt-image-1",
        prompt,
        size: "1024x1024",
      });

      const base64Image = response.data?.[0]?.b64_json;
      
      if (!base64Image) {
        res.status(500).json({ error: "Failed to generate portrait" });
        return;
      }

      // Save image to file system
      const portraitsDir = path.join(process.cwd(), "attached_assets", "portraits");
      if (!fs.existsSync(portraitsDir)) {
        fs.mkdirSync(portraitsDir, { recursive: true });
      }

      const filename = `portrait_${character.id}_${Date.now()}.png`;
      const filepath = path.join(portraitsDir, filename);
      
      // Write base64 image to file
      const imageBuffer = Buffer.from(base64Image, "base64");
      fs.writeFileSync(filepath, imageBuffer);

      // Store relative URL for serving
      const imageUrl = `/assets/portraits/${filename}`;

      const updated = await storage.updateCharacter(req.params.id, userId, { portraitUrl: imageUrl });
      res.json({ portraitUrl: imageUrl, character: updated });
    } catch (error) {
      console.error("Portrait generation error:", error);
      res.status(500).json({ error: "Failed to generate portrait" });
    }
  });

  // Level Up Character
  app.post("/api/characters/:id/level-up", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { id: characterId } = req.params;
      const { asiChoices, subclassChoice } = req.body;
      
      const character = await storage.getCharacter(characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      
      const { 
        canLevelUp, 
        XP_FOR_LEVEL, 
        CLASS_HIT_DICE, 
        calculateHPGain, 
        getProficiencyBonus,
        getNewFeaturesOnLevelUp,
        hasASIAtLevel,
        getSpellSlotsForLevel,
        getSneakAttackDice,
        getRageBonus,
        getRageUses,
        getKiPoints,
        getLayOnHandsPool,
        getBardicInspirationDie,
        getSorceryPoints,
        needsSubclassChoice,
        getSubclassById,
        getSubclassFeaturesAtLevel
      } = await import("@shared/leveling");
      
      const currentXP = character.experience || 0;
      const currentLevel = character.level;
      
      if (currentLevel >= 20) {
        res.status(400).json({ error: "Already at maximum level (20)" });
        return;
      }
      
      if (!canLevelUp(currentLevel, currentXP)) {
        const xpNeeded = XP_FOR_LEVEL[currentLevel + 1];
        res.status(400).json({ 
          error: `Not enough XP to level up. Need ${xpNeeded} XP, have ${currentXP} XP.` 
        });
        return;
      }
      
      const newLevel = currentLevel + 1;
      const classLower = character.class.toLowerCase();
      const hitDie = CLASS_HIT_DICE[classLower] || 8;
      const conMod = getAbilityMod(character.con);
      
      const hpRoll = calculateHPGain(hitDie, conMod);
      const { calculateMaxHP } = await import("@shared/combatStats");
      
      const oldMaxHp = calculateMaxHP(character);
      const newMaxHp = oldMaxHp + hpRoll.totalGain;
      
      const proficiencyBonus = getProficiencyBonus(newLevel);
      let newFeatures = getNewFeaturesOnLevelUp(character.class, newLevel);
      const hasASI = hasASIAtLevel(newLevel, character.class);
      
      const requiresSubclass = needsSubclassChoice(character.class, newLevel, character.subclass);
      let selectedSubclassName: string | null = null;
      let subclassToStore: string | null = character.subclass || null;
      
      if (requiresSubclass) {
        if (!subclassChoice) {
          res.status(400).json({ error: "You must choose a subclass at this level" });
          return;
        }
        const subclassData = getSubclassById(character.class, subclassChoice);
        if (!subclassData) {
          res.status(400).json({ error: "Invalid subclass choice" });
          return;
        }
        subclassToStore = subclassChoice;
        selectedSubclassName = subclassData.name;
        const subclassFeatures = getSubclassFeaturesAtLevel(character.class, subclassChoice, newLevel);
        newFeatures = [
          ...newFeatures.filter(f => !f.name.includes('Archetype') && !f.name.includes('Tradition') && !f.name.includes('Domain') && !f.name.includes('Origin') && !f.name.includes('Patron') && !f.name.includes('Path') && !f.name.includes('College') && !f.name.includes('Circle')),
          ...subclassFeatures.map(f => ({ name: f.name, level: f.level, description: f.description }))
        ];
      } else if (character.subclass) {
        const subclassFeatures = getSubclassFeaturesAtLevel(character.class, character.subclass, newLevel);
        if (subclassFeatures.length > 0) {
          newFeatures = [
            ...newFeatures,
            ...subclassFeatures.map(f => ({ name: f.name, level: f.level, description: f.description }))
          ];
        }
      }
      
      let updatedStr = character.str;
      let updatedDex = character.dex;
      let updatedCon = character.con;
      let updatedInt = character.int;
      let updatedWis = character.wis;
      let updatedCha = character.cha;
      
      if (hasASI && asiChoices) {
        if (asiChoices.feat) {
          // TODO: Handle feat selection in the future
        } else if (asiChoices.abilities) {
          const abilityIncreases = asiChoices.abilities as Record<string, number>;
          let totalIncrease = 0;
          
          for (const [ability, increase] of Object.entries(abilityIncreases)) {
            if (typeof increase === 'number' && increase > 0) {
              totalIncrease += increase;
              if (totalIncrease > 2) {
                res.status(400).json({ error: "ASI allows maximum 2 points distributed" });
                return;
              }
              
              switch (ability.toLowerCase()) {
                case 'str': updatedStr = Math.min(20, updatedStr + increase); break;
                case 'dex': updatedDex = Math.min(20, updatedDex + increase); break;
                case 'con': updatedCon = Math.min(20, updatedCon + increase); break;
                case 'int': updatedInt = Math.min(20, updatedInt + increase); break;
                case 'wis': updatedWis = Math.min(20, updatedWis + increase); break;
                case 'cha': updatedCha = Math.min(20, updatedCha + increase); break;
              }
            }
          }
        }
      }
      
      const newSpellSlots = getSpellSlotsForLevel(character.class, newLevel);
      
      const classResourceUpdates: Record<string, any> = {};
      switch (classLower) {
        case 'rogue':
          classResourceUpdates.sneakAttackDice = getSneakAttackDice(newLevel);
          break;
        case 'barbarian':
          classResourceUpdates.rageBonus = getRageBonus(newLevel);
          classResourceUpdates.rageUses = getRageUses(newLevel);
          break;
        case 'monk':
          classResourceUpdates.kiPoints = getKiPoints(newLevel);
          break;
        case 'paladin':
          classResourceUpdates.layOnHandsPool = getLayOnHandsPool(newLevel);
          break;
        case 'bard':
          classResourceUpdates.bardicInspirationDie = getBardicInspirationDie(newLevel);
          break;
        case 'sorcerer':
          classResourceUpdates.sorceryPoints = getSorceryPoints(newLevel);
          break;
      }
      
      const characterSpells = character.spells as { preparedSpells?: string[]; knownCantrips?: string[] } || {};
      const updatedSpells = {
        ...characterSpells,
        spellSlots: newSpellSlots
      };
      
      const updateData: any = {
        level: newLevel,
        str: updatedStr,
        dex: updatedDex,
        con: updatedCon,
        int: updatedInt,
        wis: updatedWis,
        cha: updatedCha,
        spells: updatedSpells
      };
      
      if (subclassToStore && subclassToStore !== character.subclass) {
        updateData.subclass = subclassToStore;
      }
      
      const updatedCharacter = await storage.updateCharacter(characterId, userId, updateData);
      
      // Try to log level up, but don't fail if logging fails (e.g., no solo session exists)
      try {
        await storage.createSoloLog({
          sessionId: 'character-' + characterId,
          type: 'level_up',
          actor: character.name,
          payload: {
            oldLevel: currentLevel,
            newLevel,
            hpGain: hpRoll,
            newFeatures: newFeatures.map(f => f.name),
            asiChoices: hasASI ? asiChoices : null,
            subclassChosen: selectedSubclassName
          },
          result: selectedSubclassName 
            ? `Leveled up to ${newLevel} and chose ${selectedSubclassName}` 
            : `Leveled up to ${newLevel}`
        });
      } catch (logError) {
        // Logging is optional - character leveled up successfully even if log fails
        console.log("Level up log skipped (no solo session):", (logError as any)?.code);
      }
      
      res.json({
        success: true,
        levelUp: {
          newLevel,
          hpGain: {
            roll1: hpRoll.roll1,
            roll2: hpRoll.roll2,
            dieResult: hpRoll.dieResult,
            conMod,
            hitDie,
            total: hpRoll.totalGain
          },
          oldMaxHp,
          newMaxHp,
          proficiencyBonus,
          newFeatures,
          hasASI,
          asiApplied: hasASI ? asiChoices : null,
          subclassChosen: selectedSubclassName,
          newSpellSlots: Object.keys(newSpellSlots).length > 0 ? newSpellSlots : null,
          classResourceUpdates: Object.keys(classResourceUpdates).length > 0 ? classResourceUpdates : null
        },
        character: updatedCharacter
      });
      
    } catch (error) {
      console.error("Level up error:", error);
      res.status(500).json({ error: "Failed to level up character" });
    }
  });
  
  // Check if character can level up
  app.get("/api/characters/:id/level-up-info", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { id: characterId } = req.params;
      
      const character = await storage.getCharacter(characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      
      const { 
        canLevelUp, 
        XP_FOR_LEVEL, 
        CLASS_HIT_DICE,
        getProficiencyBonus,
        getNewFeaturesOnLevelUp,
        hasASIAtLevel,
        getSpellSlotsForLevel
      } = await import("@shared/leveling");
      
      const currentXP = character.experience || 0;
      const currentLevel = character.level;
      const xpForNextLevel = currentLevel >= 20 ? null : XP_FOR_LEVEL[currentLevel + 1];
      const canLevel = canLevelUp(currentLevel, currentXP);
      
      if (!canLevel) {
        res.json({
          canLevelUp: false,
          currentLevel,
          currentXP,
          xpForNextLevel,
          xpNeeded: xpForNextLevel ? xpForNextLevel - currentXP : null
        });
        return;
      }
      
      const newLevel = currentLevel + 1;
      const classLower = character.class.toLowerCase();
      const hitDie = CLASS_HIT_DICE[classLower] || 8;
      const newProfBonus = getProficiencyBonus(newLevel);
      const currentProfBonus = getProficiencyBonus(currentLevel);
      const newFeatures = getNewFeaturesOnLevelUp(character.class, newLevel);
      const hasASI = hasASIAtLevel(newLevel, character.class);
      const currentSpellSlots = getSpellSlotsForLevel(character.class, currentLevel);
      const newSpellSlots = getSpellSlotsForLevel(character.class, newLevel);
      
      res.json({
        canLevelUp: true,
        currentLevel,
        newLevel,
        currentXP,
        hitDie,
        proficiencyBonusIncrease: newProfBonus > currentProfBonus,
        currentProfBonus,
        newProfBonus,
        newFeatures,
        hasASI,
        currentSpellSlots,
        newSpellSlots,
        spellSlotsChanged: JSON.stringify(currentSpellSlots) !== JSON.stringify(newSpellSlots)
      });
      
    } catch (error) {
      console.error("Level up info error:", error);
      res.status(500).json({ error: "Failed to get level up info" });
    }
  });

  // =====================================================
  // ECHOING THRESHOLD API ROUTES
  // =====================================================
  
  // Get or create threshold session for a character
  app.get("/api/threshold/:characterId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { characterId } = req.params;
      
      const character = await storage.getCharacter(characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      
      // Get character's gold from their coins
      const coins = character.coins as { cp?: number; sp?: number; ep?: number; gp?: number; pp?: number } || {};
      const characterGold = (coins.gp || 0) + (coins.pp || 0) * 10 + Math.floor((coins.ep || 0) / 2) + Math.floor((coins.sp || 0) / 10) + Math.floor((coins.cp || 0) / 100);
      
      const session = await storage.getOrCreateThresholdSession(characterId, characterGold);
      res.json({ session, character });
    } catch (error) {
      console.error("Threshold session error:", error);
      res.status(500).json({ error: "Failed to get threshold session" });
    }
  });
  
  // Update threshold session (quest acceptance, progress, purchases, etc.)
  app.patch("/api/threshold/:characterId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { characterId } = req.params;
      
      const character = await storage.getCharacter(characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      
      const existingSession = await storage.getThresholdSessionByCharacterId(characterId);
      if (!existingSession) {
        res.status(404).json({ error: "Threshold session not found" });
        return;
      }
      
      const updatedSession = await storage.updateThresholdSession(existingSession.id, req.body);
      res.json({ session: updatedSession });
    } catch (error) {
      console.error("Threshold update error:", error);
      res.status(500).json({ error: "Failed to update threshold session" });
    }
  });
  
  // Add monsters to character's bestiary
  app.post("/api/characters/:characterId/bestiary", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { characterId } = req.params;
      const { monsterIds } = req.body;
      
      if (!Array.isArray(monsterIds)) {
        res.status(400).json({ error: "monsterIds must be an array" });
        return;
      }
      
      const character = await storage.getCharacter(characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      
      // Get existing encountered monsters and merge with new ones (deduplicate)
      const existingMonsters = (character.encounteredMonsters as string[]) || [];
      const allMonsters = [...new Set([...existingMonsters, ...monsterIds])];
      
      // Update character with new bestiary entries
      const updatedCharacter = await storage.updateCharacter(characterId, userId, {
        encounteredMonsters: allMonsters,
      } as any);
      
      res.json({ 
        encounteredMonsters: allMonsters,
        newlyAdded: monsterIds.filter((id: string) => !existingMonsters.includes(id))
      });
    } catch (error) {
      console.error("Bestiary update error:", error);
      res.status(500).json({ error: "Failed to update bestiary" });
    }
  });
  
  // Accept a quest - stores on character for persistence
  app.post("/api/characters/:characterId/quests/accept", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { characterId } = req.params;
      const { questId, name, description, objectives, rewards } = req.body;
      
      const character = await storage.getCharacter(characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      
      // Get existing active quests
      const activeQuests = (character.activeQuests as any[]) || [];
      
      // Check if quest is already active
      if (activeQuests.some(q => q.questId === questId)) {
        res.status(400).json({ error: "Quest already active" });
        return;
      }
      
      // Add the new quest
      const newQuest = {
        questId,
        name,
        description,
        objectives: objectives.map((obj: any) => ({ ...obj, current: 0 })),
        acceptedAt: Date.now(),
        rewards,
      };
      
      activeQuests.push(newQuest);
      
      await storage.updateCharacter(characterId, userId, {
        activeQuests,
      } as any);
      
      res.json({ activeQuests, quest: newQuest });
    } catch (error) {
      console.error("Accept quest error:", error);
      res.status(500).json({ error: "Failed to accept quest" });
    }
  });
  
  // Update quest progress - for kills/collection tracking
  app.post("/api/characters/:characterId/quests/progress", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { characterId } = req.params;
      const { questId, objectiveTarget, amount = 1 } = req.body;
      
      const character = await storage.getCharacter(characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      
      const activeQuests = (character.activeQuests as any[]) || [];
      const questIndex = activeQuests.findIndex(q => q.questId === questId);
      
      if (questIndex === -1) {
        res.status(404).json({ error: "Quest not found" });
        return;
      }
      
      // Update the objective progress with fuzzy matching
      const quest = activeQuests[questIndex];
      let updated = false;
      const targetLower = objectiveTarget.toLowerCase().trim();
      
      for (const obj of quest.objectives) {
        const questTargetLower = obj.target.toLowerCase().trim();
        // Exact match
        if (questTargetLower === targetLower) {
          obj.current = Math.min((obj.current || 0) + amount, obj.count);
          updated = true;
        }
        // Fuzzy match: objective target contains the killed enemy name or vice versa
        // e.g., "Giant Spider" contains "Spider", or "Spider" is in "Giant Spider"
        else if (questTargetLower.includes(targetLower) || targetLower.includes(questTargetLower)) {
          obj.current = Math.min((obj.current || 0) + amount, obj.count);
          updated = true;
        }
        // Word-based match: any word matches (e.g., "Wolf" matches "Dire Wolf")
        else {
          const targetWords = targetLower.split(/\s+/);
          const questWords = questTargetLower.split(/\s+/);
          const hasMatchingWord = targetWords.some(tw => questWords.some(qw => tw === qw && tw.length > 2));
          if (hasMatchingWord) {
            obj.current = Math.min((obj.current || 0) + amount, obj.count);
            updated = true;
          }
        }
      }
      
      if (!updated) {
        // Silently return success for non-matching items (not an error, just no update)
        res.json({ quest, updated: false, message: "No matching objective found" });
        return;
      }
      
      await storage.updateCharacter(characterId, userId, {
        activeQuests,
      } as any);
      
      // Check if all objectives are complete
      const allComplete = quest.objectives.every((obj: any) => obj.current >= obj.count);
      
      res.json({ 
        quest,
        updated: true,
        allObjectivesComplete: allComplete
      });
    } catch (error) {
      console.error("Quest progress error:", error);
      res.status(500).json({ error: "Failed to update quest progress" });
    }
  });
  
  // Complete a quest - removes from activeQuests and awards rewards
  app.post("/api/characters/:characterId/quests/complete", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { characterId } = req.params;
      const { questId } = req.body;
      
      const character = await storage.getCharacter(characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      
      const activeQuests = (character.activeQuests as any[]) || [];
      const questIndex = activeQuests.findIndex(q => q.questId === questId);
      
      if (questIndex === -1) {
        res.status(404).json({ error: "Quest not found" });
        return;
      }
      
      const quest = activeQuests[questIndex];
      
      // Verify all objectives are complete
      const allComplete = quest.objectives.every((obj: any) => obj.current >= obj.count);
      if (!allComplete) {
        res.status(400).json({ error: "Quest objectives not complete" });
        return;
      }
      
      // Remove quest from active quests
      activeQuests.splice(questIndex, 1);
      
      // Track completion (for repeatable quests)
      const completedQuests = (character.completedQuests as string[]) || [];
      const completionRecord = `${questId}_${Date.now()}`;
      completedQuests.push(completionRecord);
      
      // Award XP if specified
      const currentXP = character.experience || 0;
      const xpReward = quest.rewards?.xp || 0;
      const newXP = currentXP + xpReward;
      
      // Award gold if specified
      const currentCoins = (character.coins as any) || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
      const goldReward = quest.rewards?.gold || 0;
      currentCoins.gp = (currentCoins.gp || 0) + goldReward;
      
      await storage.updateCharacter(characterId, userId, {
        activeQuests,
        completedQuests,
        experience: newXP,
        coins: currentCoins,
      } as any);
      
      res.json({ 
        success: true,
        questCompleted: quest.name,
        rewards: {
          xp: xpReward,
          gold: goldReward,
        },
        newExperience: newXP,
        activeQuests,
      });
    } catch (error) {
      console.error("Quest complete error:", error);
      res.status(500).json({ error: "Failed to complete quest" });
    }
  });
  
  // Accept a quest (legacy - threshold session based)
  app.post("/api/threshold/:characterId/accept-quest", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { characterId } = req.params;
      const { questId, objectives } = req.body;
      
      const character = await storage.getCharacter(characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      
      const session = await storage.getOrCreateThresholdSession(characterId);
      
      // Update with new quest
      const currentProgress = (session.questProgress as Record<string, any>) || {};
      currentProgress[questId] = objectives;
      
      const updatedSession = await storage.updateThresholdSession(session.id, {
        activeQuestId: questId,
        questProgress: currentProgress,
        currentZoneIndex: 0,
      });
      
      res.json({ session: updatedSession });
    } catch (error) {
      console.error("Accept quest error:", error);
      res.status(500).json({ error: "Failed to accept quest" });
    }
  });
  
  // Purchase item from merchant
  app.post("/api/threshold/:characterId/purchase", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { characterId } = req.params;
      const { itemName, price } = req.body;
      
      const character = await storage.getCharacter(characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      
      const session = await storage.getOrCreateThresholdSession(characterId);
      
      if (session.gold < price) {
        res.status(400).json({ error: "Not enough gold" });
        return;
      }
      
      const purchasedItems = (session.purchasedItems as string[]) || [];
      purchasedItems.push(itemName);
      
      const updatedSession = await storage.updateThresholdSession(session.id, {
        gold: session.gold - price,
        purchasedItems: purchasedItems,
      });
      
      res.json({ session: updatedSession, itemPurchased: itemName });
    } catch (error) {
      console.error("Purchase error:", error);
      res.status(500).json({ error: "Failed to purchase item" });
    }
  });
  
  // Update quest progress when enemies are killed
  app.post("/api/threshold/:characterId/update-progress", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { characterId } = req.params;
      const { questId, defeatedEnemyNames } = req.body;
      
      const character = await storage.getCharacter(characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      
      const session = await storage.getOrCreateThresholdSession(characterId);
      
      const currentProgress = (session.questProgress as Record<string, any>) || {};
      const questObjectives = currentProgress[questId] || [];
      
      const updatedObjectives = questObjectives.map((obj: any) => {
        if (obj.type === 'kill') {
          const matchingKills = defeatedEnemyNames.filter((name: string) => 
            name.toLowerCase().includes(obj.target.toLowerCase()) ||
            obj.target.toLowerCase().includes(name.toLowerCase())
          );
          return {
            ...obj,
            current: Math.min((obj.current || 0) + matchingKills.length, obj.count)
          };
        }
        return obj;
      });
      
      currentProgress[questId] = updatedObjectives;
      
      const updatedSession = await storage.updateThresholdSession(session.id, {
        questProgress: currentProgress,
      });
      
      res.json({ session: updatedSession });
    } catch (error) {
      console.error("Update progress error:", error);
      res.status(500).json({ error: "Failed to update quest progress" });
    }
  });

  // Record boss kill (for meta-progression)
  app.post("/api/threshold/:characterId/boss-killed", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { characterId } = req.params;
      const { bossId, questId, rewards } = req.body;
      
      const character = await storage.getCharacter(characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      if (character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      
      const session = await storage.getOrCreateThresholdSession(characterId);
      
      const bossesSlain = (session.bossesSlain as string[]) || [];
      if (!bossesSlain.includes(bossId)) {
        bossesSlain.push(bossId);
      }
      
      const completedQuests = (session.completedQuests as string[]) || [];
      if (questId && !completedQuests.includes(questId)) {
        completedQuests.push(questId);
      }
      
      // Clear active quest and add rewards
      const newGold = session.gold + (rewards?.gold || 0);
      
      const updatedSession = await storage.updateThresholdSession(session.id, {
        bossesSlain,
        completedQuests,
        gold: newGold,
        activeQuestId: null,
        currentZoneIndex: 0,
        currentMapData: null,
        playerPosition: null,
      });
      
      // Add XP to character if provided
      if (rewards?.xp) {
        await storage.addExperience(characterId, rewards.xp);
      }
      
      res.json({ session: updatedSession, bossSlain: bossId });
    } catch (error) {
      console.error("Boss killed error:", error);
      res.status(500).json({ error: "Failed to record boss kill" });
    }
  });

  // Game Session Routes
  app.post("/api/sessions", async (req, res) => {
    try {
      const validatedData = insertGameSessionSchema.parse(req.body);
      const session = await storage.createGameSession(validatedData);
      res.json(session);
    } catch (error) {
      if (error instanceof ZodError) {
        res.status(400).json({ error: error.errors });
      } else {
        res.status(500).json({ error: "Failed to create session" });
      }
    }
  });

  app.get("/api/sessions", async (req, res) => {
    try {
      const sessions = await storage.getAllGameSessions();
      res.json(sessions);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch sessions" });
    }
  });

  app.get("/api/sessions/:id", async (req, res) => {
    try {
      const session = await storage.getGameSession(req.params.id);
      if (!session) {
        res.status(404).json({ error: "Session not found" });
        return;
      }
      res.json(session);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch session" });
    }
  });

  // Game State Routes
  app.post("/api/game-state", async (req, res) => {
    try {
      const validatedData = insertGameStateSchema.parse(req.body);
      const state = await storage.createOrUpdateGameState(validatedData);
      res.json(state);
    } catch (error) {
      if (error instanceof ZodError) {
        res.status(400).json({ error: error.errors });
      } else {
        res.status(500).json({ error: "Failed to update game state" });
      }
    }
  });

  app.get("/api/game-state/:sessionId", async (req, res) => {
    try {
      const state = await storage.getGameState(req.params.sessionId);
      if (!state) {
        res.status(404).json({ error: "Game state not found" });
        return;
      }
      res.json(state);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch game state" });
    }
  });

  // Chat Message Routes
  app.post("/api/chat", async (req, res) => {
    try {
      const validatedData = insertChatMessageSchema.parse(req.body);
      const message = await storage.createChatMessage(validatedData);
      res.json(message);
    } catch (error) {
      if (error instanceof ZodError) {
        res.status(400).json({ error: error.errors });
      } else {
        res.status(500).json({ error: "Failed to save message" });
      }
    }
  });

  app.get("/api/chat/:sessionId", async (req, res) => {
    try {
      const messages = await storage.getChatMessages(req.params.sessionId);
      res.json(messages);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch messages" });
    }
  });

  // Database-backed Spells API (SRD spell database)
  app.get("/api/spells", async (req, res) => {
    try {
      const className = req.query.class as string | undefined;
      const levelStr = req.query.level as string | undefined;
      const level = levelStr !== undefined ? parseInt(levelStr) : undefined;
      
      const spells = await storage.getSpells({ 
        className: className?.toLowerCase(), 
        level: !isNaN(level as number) ? level : undefined 
      });
      res.json(spells);
    } catch (error) {
      console.error("Failed to fetch spells:", error);
      res.status(500).json({ error: "Failed to fetch spells from database" });
    }
  });

  app.get("/api/spells/:slug", async (req, res) => {
    try {
      const spell = await storage.getSpellBySlug(req.params.slug);
      if (!spell) {
        res.status(404).json({ error: "Spell not found" });
        return;
      }
      res.json(spell);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch spell" });
    }
  });

  // D&D 5e API Routes (Compendium)
  app.get("/api/dnd/spells", async (req, res) => {
    try {
      const search = req.query.search as string | undefined;
      const limit = parseInt(req.query.limit as string) || 50;
      const spells = await getSpells(search, limit);
      res.json(spells);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch spells" });
    }
  });

  app.get("/api/dnd/spells/:name", async (req, res) => {
    try {
      const spell = await getSpellByName(req.params.name);
      if (!spell) {
        res.status(404).json({ error: "Spell not found" });
        return;
      }
      res.json(spell);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch spell" });
    }
  });

  app.get("/api/dnd/monsters", async (req, res) => {
    try {
      const search = req.query.search as string | undefined;
      const limit = parseInt(req.query.limit as string) || 50;
      const monsters = await getMonsters(search, limit);
      res.json(monsters);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch monsters" });
    }
  });

  app.get("/api/dnd/monsters/:name", async (req, res) => {
    try {
      const monster = await getMonsterByName(req.params.name);
      if (!monster) {
        res.status(404).json({ error: "Monster not found" });
        return;
      }
      res.json(monster);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch monster" });
    }
  });

  app.get("/api/dnd/classes", async (req, res) => {
    try {
      const classes = await getAllClassesDetailed();
      res.json(classes);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch classes" });
    }
  });

  app.get("/api/dnd/classes/:name", async (req, res) => {
    try {
      const dndClass = await getClassDetailed(req.params.name);
      if (!dndClass) {
        res.status(404).json({ error: "Class not found" });
        return;
      }
      res.json(dndClass);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch class" });
    }
  });

  app.get("/api/dnd/races", async (req, res) => {
    try {
      const detailed = req.query.detailed === 'true';
      const races = detailed ? await getAllRacesDetailed() : await getRaces();
      res.json(races);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch races" });
    }
  });

  app.get("/api/dnd/races/:name", async (req, res) => {
    try {
      const detailed = req.query.detailed === 'true';
      const race = detailed ? await getRaceDetailed(req.params.name) : await getRaceByName(req.params.name);
      if (!race) {
        res.status(404).json({ error: "Race not found" });
        return;
      }
      res.json(race);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch race" });
    }
  });

  app.get("/api/dnd/backgrounds", async (req, res) => {
    try {
      const backgrounds = await getAllBackgrounds();
      res.json(backgrounds);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch backgrounds" });
    }
  });

  app.get("/api/dnd/backgrounds/:slug", async (req, res) => {
    try {
      const background = await getBackgroundDetailed(req.params.slug);
      if (!background) {
        res.status(404).json({ error: "Background not found" });
        return;
      }
      res.json(background);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch background" });
    }
  });

  app.get("/api/dnd/equipment", async (req, res) => {
    try {
      const search = req.query.search as string | undefined;
      const limit = parseInt(req.query.limit as string) || 50;
      const equipment = await getEquipment(search, limit);
      res.json(equipment);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch equipment" });
    }
  });

  app.get("/api/dnd/magic-items", async (req, res) => {
    try {
      const search = req.query.search as string | undefined;
      const rarity = req.query.rarity as string | undefined;
      const type = req.query.type as string | undefined;
      const requiresAttunement = req.query.requiresAttunement === 'true' ? true : 
                                  req.query.requiresAttunement === 'false' ? false : undefined;
      const limit = parseInt(req.query.limit as string) || 100;
      
      const items = await getMagicItems({ search, rarity, type, requiresAttunement, limit });
      res.json(items);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch magic items" });
    }
  });

  app.get("/api/dnd/magic-items/:slug", async (req, res) => {
    try {
      const item = await getMagicItemBySlug(req.params.slug);
      if (!item) {
        res.status(404).json({ error: "Magic item not found" });
        return;
      }
      res.json(item);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch magic item" });
    }
  });

  app.get("/api/dnd/conditions", async (req, res) => {
    try {
      const conditions = await getConditions();
      res.json(conditions);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch conditions" });
    }
  });

  // ========================================
  // COMPREHENSIVE EQUIPMENT API
  // ========================================
  
  // Get all equipment (mundane + magic) with filters
  app.get("/api/equipment", async (req, res) => {
    try {
      const { getAllSRDItems, parseBonusesFromDescription, determineValidSlots } = await import("@shared/equipment");
      
      const search = (req.query.search as string)?.toLowerCase() || '';
      const category = req.query.category as string | undefined;
      const rarity = req.query.rarity as string | undefined;
      const slot = req.query.slot as string | undefined;
      const magical = req.query.magical === 'true' ? true : req.query.magical === 'false' ? false : undefined;
      const limit = Math.min(parseInt(req.query.limit as string) || 200, 500);
      const offset = parseInt(req.query.offset as string) || 0;
      
      // Get SRD mundane items
      let items = getAllSRDItems();
      
      // If requesting magic items too or specifically magical items
      if (magical !== false) {
        try {
          const magicItems = await getMagicItems({ limit: 500 });
          const convertedMagicItems = magicItems.map((mi: any) => {
            const bonuses = parseBonusesFromDescription(mi.desc || '');
            const validSlots = determineValidSlots({ 
              category: mi.type?.toLowerCase().includes('armor') ? 'armor' :
                        mi.type?.toLowerCase().includes('weapon') ? 'weapon' :
                        mi.type?.toLowerCase() === 'ring' ? 'ring' :
                        mi.type?.toLowerCase() === 'rod' ? 'rod' :
                        mi.type?.toLowerCase() === 'staff' ? 'staff' :
                        mi.type?.toLowerCase() === 'wand' ? 'wand' :
                        mi.type?.toLowerCase() === 'potion' ? 'potion' :
                        mi.type?.toLowerCase() === 'scroll' ? 'scroll' :
                        'wondrousItem',
              name: mi.name,
              subtype: mi.type
            });
            
            const needsAttunement = mi.requires_attunement && 
              mi.requires_attunement.toLowerCase() !== 'no' && 
              mi.requires_attunement !== '';
            
            return {
              id: `magic-${mi.slug}`,
              slug: mi.slug,
              name: mi.name,
              category: mi.type?.toLowerCase().includes('armor') ? 'armor' :
                        mi.type?.toLowerCase().includes('weapon') ? 'weapon' :
                        mi.type?.toLowerCase() === 'ring' ? 'ring' :
                        mi.type?.toLowerCase() === 'rod' ? 'rod' :
                        mi.type?.toLowerCase() === 'staff' ? 'staff' :
                        mi.type?.toLowerCase() === 'wand' ? 'wand' :
                        mi.type?.toLowerCase() === 'potion' ? 'potion' :
                        mi.type?.toLowerCase() === 'scroll' ? 'scroll' :
                        'wondrousItem',
              subtype: mi.type,
              rarity: mi.rarity?.toLowerCase() || 'uncommon',
              magical: true,
              description: mi.desc || '',
              validSlots,
              requiresAttunement: needsAttunement,
              attunementRestriction: needsAttunement && mi.requires_attunement !== 'requires attunement' 
                ? mi.requires_attunement.replace(/requires attunement/i, '').trim()
                : undefined,
              acBonus: bonuses.acBonus,
              attackBonus: bonuses.attackBonus,
              damageBonus: bonuses.damageBonus,
              savingThrowBonus: bonuses.savingThrowBonus,
              source: 'open5e',
              sourceDocument: mi.document__title,
            };
          });
          
          items = [...items, ...convertedMagicItems];
        } catch (err) {
          console.error('Error fetching magic items:', err);
        }
      }
      
      // Filter by search
      if (search) {
        items = items.filter(item => 
          item.name.toLowerCase().includes(search) ||
          item.description?.toLowerCase().includes(search) ||
          item.category?.toLowerCase().includes(search)
        );
      }
      
      // Filter by category
      if (category) {
        items = items.filter(item => item.category === category);
      }
      
      // Filter by rarity
      if (rarity) {
        items = items.filter(item => item.rarity === rarity);
      }
      
      // Filter by valid slot
      if (slot) {
        items = items.filter(item => item.validSlots?.includes(slot as any));
      }
      
      // Filter by magical
      if (magical === true) {
        items = items.filter(item => item.magical);
      } else if (magical === false) {
        items = items.filter(item => !item.magical);
      }
      
      // Sort by name
      items.sort((a, b) => a.name.localeCompare(b.name));
      
      // Paginate
      const total = items.length;
      items = items.slice(offset, offset + limit);
      
      res.json({
        items,
        total,
        limit,
        offset,
        hasMore: offset + limit < total
      });
    } catch (error) {
      console.error('Equipment API error:', error);
      res.status(500).json({ error: "Failed to fetch equipment" });
    }
  });
  
  // Get single equipment item by slug
  app.get("/api/equipment/:slug", async (req, res) => {
    try {
      const { getAllSRDItems, parseBonusesFromDescription, determineValidSlots } = await import("@shared/equipment");
      const slug = req.params.slug;
      
      // Check SRD items first
      const srdItems = getAllSRDItems();
      const srdItem = srdItems.find(item => item.slug === slug || item.id === slug);
      
      if (srdItem) {
        res.json(srdItem);
        return;
      }
      
      // Check magic items
      if (slug.startsWith('magic-')) {
        const magicSlug = slug.replace('magic-', '');
        const magicItem = await getMagicItemBySlug(magicSlug);
        
        if (magicItem) {
          const bonuses = parseBonusesFromDescription(magicItem.desc || '');
          const validSlots = determineValidSlots({ 
            category: magicItem.type?.toLowerCase().includes('armor') ? 'armor' : 'wondrousItem',
            name: magicItem.name,
            subtype: magicItem.type
          });
          
          res.json({
            id: `magic-${magicItem.slug}`,
            slug: magicItem.slug,
            name: magicItem.name,
            category: magicItem.type?.toLowerCase() || 'wondrousItem',
            subtype: magicItem.type,
            rarity: magicItem.rarity?.toLowerCase() || 'uncommon',
            magical: true,
            description: magicItem.desc || '',
            validSlots,
            requiresAttunement: magicItem.requires_attunement && 
              magicItem.requires_attunement.toLowerCase() !== 'no',
            ...bonuses,
            source: 'open5e',
            sourceDocument: magicItem.document__title,
          });
          return;
        }
      }
      
      // Try fetching from magic items directly
      const magicItem = await getMagicItemBySlug(slug);
      if (magicItem) {
        const bonuses = parseBonusesFromDescription(magicItem.desc || '');
        const validSlots = determineValidSlots({ 
          category: magicItem.type?.toLowerCase().includes('armor') ? 'armor' : 'wondrousItem',
          name: magicItem.name,
          subtype: magicItem.type
        });
        
        res.json({
          id: `magic-${magicItem.slug}`,
          slug: magicItem.slug,
          name: magicItem.name,
          category: magicItem.type?.toLowerCase() || 'wondrousItem',
          subtype: magicItem.type,
          rarity: magicItem.rarity?.toLowerCase() || 'uncommon',
          magical: true,
          description: magicItem.desc || '',
          validSlots,
          requiresAttunement: magicItem.requires_attunement && 
            magicItem.requires_attunement.toLowerCase() !== 'no',
          ...bonuses,
          source: 'open5e',
          sourceDocument: magicItem.document__title,
        });
        return;
      }
      
      res.status(404).json({ error: "Equipment not found" });
    } catch (error) {
      console.error('Equipment detail error:', error);
      res.status(500).json({ error: "Failed to fetch equipment details" });
    }
  });

  // ========================================
  // SOLO PLAY ROUTES
  // ========================================

  // Create new solo session with AI-generated campaign
  app.post("/api/solo-sessions", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { characterId } = req.body;

      if (!characterId) {
        res.status(400).json({ error: "Character ID is required" });
        return;
      }

      // Verify character ownership
      const character = await storage.getCharacter(characterId);
      if (!character || character.userId !== userId) {
        res.status(403).json({ error: "Character not found or access denied" });
        return;
      }

      // Generate campaign using AI
      const raceInfo = character.subrace ? `${character.subrace} ${character.race}` : character.race;
      const classInfo = character.subclass ? `${character.class} (${character.subclass})` : character.class;

      const campaignPrompt = `Generate a one-shot D&D 5e adventure for a level ${character.level} ${raceInfo} ${classInfo} named ${character.name}.

Return a JSON object with:
{
  "campaignName": "Adventure title (evocative fantasy name)",
  "campaignDescription": "2-3 sentence hook that sets up the adventure",
  "startingLocation": "Name and brief description of starting area",
  "mainObjective": "Clear goal for the adventure",
  "mapTheme": "dungeon/cave/forest/ruins/castle/crypt"
}

Make it appropriate for the character's level and class. Be creative and atmospheric.`;

      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: "You are a creative D&D adventure designer. Always respond with valid JSON only, no markdown." },
          { role: "user", content: campaignPrompt }
        ],
        temperature: 0.9,
        max_tokens: 500,
      });

      let campaignData;
      try {
        const responseText = completion.choices[0]?.message?.content || "{}";
        campaignData = JSON.parse(responseText.replace(/```json\n?|\n?```/g, ''));
      } catch {
        campaignData = {
          campaignName: "The Forgotten Depths",
          campaignDescription: "Ancient evil stirs beneath the ruins. A call for help reaches your ears.",
          startingLocation: "The village tavern, where rumors of treasure and danger await",
          mainObjective: "Explore the ruins and defeat the darkness within",
          mapTheme: "dungeon"
        };
      }

      // Calculate character HP
      const conMod = Math.floor((character.con - 10) / 2);
      const chaMod = Math.floor((character.cha - 10) / 2);
      const hitDice: Record<string, number> = {
        barbarian: 12, fighter: 10, paladin: 10, ranger: 10,
        bard: 8, cleric: 8, druid: 8, monk: 8, rogue: 8, warlock: 8,
        sorcerer: 6, wizard: 6
      };
      const hitDie = hitDice[character.class.toLowerCase()] || 8;
      const maxHp = hitDie + conMod + ((character.level - 1) * (Math.ceil(hitDie / 2) + 1 + conMod));

      // Initialize class resources (Rage, Ki, Channel Divinity, etc.)
      const classResources = initializeClassResources(character.class.toLowerCase(), character.level, chaMod);

      // Reset character spell slots on new game
      const charSpells = (character.spells as any) || {};
      const calculatedSlots = getSpellSlots(character.class, character.level);
      const slotsMax: Record<string, number> = {};
      const slotsUsed: Record<string, number> = {};
      for (const [level, count] of Object.entries(calculatedSlots)) {
        slotsMax[level.toString()] = count as number;
        slotsUsed[level.toString()] = 0;
      }
      
      // Update character with reset spell slots and full HP
      const resetSpells = { ...charSpells, slotsMax, slotsUsed };
      await storage.updateCharacter(character.id, userId, { 
        spells: resetSpells,
        currentHp: maxHp // Also reset HP to max for new game
      });

      // Create the solo session
      const session = await storage.createSoloSession({
        userId,
        characterId,
        status: "active",
        campaignName: campaignData.campaignName,
        campaignDescription: campaignData.campaignDescription,
        currentHp: maxHp,
        maxHp: maxHp,
        tempHp: 0,
        spellSlots: {},
        classResources: classResources,
        conditions: [],
        narrativeState: {
          mainObjective: campaignData.mainObjective,
          startingLocation: campaignData.startingLocation,
          mapTheme: campaignData.mapTheme,
          storyProgress: []
        }
      });

      // Generate the starting map (40x30 for larger exploration experience)
      const mapLayout = generateHexMap(40, 30, campaignData.mapTheme || 'dungeon');
      
      // Calculate initial vision range based on character race, equipment, and map lighting
      const startingPosition = { q: 1, r: 1 };
      const charInventory = (character.inventory || []) as CharacterInventoryItem[];
      const charEquippedItems = charInventory.filter(item => item.equipped);
      const charEquipmentStats = calculateEquipmentStats(charEquippedItems);
      const charEquipmentDarkvision = charEquipmentStats.darkvision || 0;
      
      // Determine if starting area is dark based on map theme
      // Use substring matching for robust darkness detection
      const mapTheme = (campaignData.mapTheme || 'dungeon').toLowerCase();
      const darkKeywords = ['dungeon', 'cave', 'underground', 'crypt', 'catacomb', 'sewer', 'mine', 'tomb', 'cellar', 'basement', 'shadow', 'dark', 'abyss', 'underdark', 'depths'];
      const lightKeywords = ['forest', 'field', 'village', 'town', 'city', 'beach', 'desert', 'mountain', 'outdoor', 'daylight', 'sunny', 'bright'];
      const hasDarkKeyword = darkKeywords.some(keyword => mapTheme.includes(keyword));
      const hasLightKeyword = lightKeywords.some(keyword => mapTheme.includes(keyword));
      const startInDarkness = hasDarkKeyword && !hasLightKeyword;
      
      const initialVisionRange = getVisionRangeInHexes(character.race, charEquipmentDarkvision, startInDarkness);
      const initialFogState = getHexesInVisionRangeWithBlocking(startingPosition.q, startingPosition.r, initialVisionRange, mapLayout);
      
      // Derive environment from description for hex textures
      const mapEnvironment = deriveEnvironmentFromDescription(
        campaignData.campaignDescription || '', 
        campaignData.startingLocation || ''
      );
      
      // Generate zone exits for transitioning to new areas
      const zoneExits = generateZoneExits(40, 30, campaignData.mapTheme || 'dungeon');
      
      // Add zone exits to the map layout (mark hex as zone_exit)
      zoneExits.forEach(exit => {
        const exitHex = mapLayout.find(h => h.q === exit.q && h.r === exit.r);
        if (exitHex) {
          exitHex.contents = 'zone_exit';
          exitHex.walkable = true;
          exitHex.terrain = 'floor';
          exitHex.blocksVision = false;
        }
      });
      
      // Place the campaign objective on a reachable tile far from the start
      const objectiveCandidates = mapLayout.filter(h => 
        h.walkable && 
        !h.contents && // Not occupied by treasure, monsters, or exits
        h.q > 25 && h.r > 15 && // Far half of the map
        h.q < 39 && h.r < 29 // Not on border
      );
      
      let objectiveHex: { q: number; r: number } | null = null;
      if (objectiveCandidates.length > 0) {
        const selectedObjective = objectiveCandidates[Math.floor(Math.random() * objectiveCandidates.length)];
        objectiveHex = { q: selectedObjective.q, r: selectedObjective.r };
        selectedObjective.contents = 'objective';
      } else {
        // Fallback: place in a guaranteed position if no candidates
        const fallbackHex = mapLayout.find(h => h.q === 30 && h.r === 20 && h.walkable);
        if (fallbackHex) {
          objectiveHex = { q: fallbackHex.q, r: fallbackHex.r };
          fallbackHex.contents = 'objective';
        }
      }
      
      const map = await storage.createSoloMap({
        sessionId: session.id,
        name: campaignData.startingLocation || "Starting Area",
        description: campaignData.campaignDescription,
        environment: mapEnvironment,
        width: 40,
        height: 30,
        layout: mapLayout,
        fogState: initialFogState, // Reveal hexes based on character vision
        playerPosition: startingPosition,
        exits: zoneExits,
        objectiveHex: objectiveHex,
        hasObjective: objectiveHex !== null
      });
      
      // Update session with objective info
      await storage.updateSoloSession(session.id, userId, {
        objective: {
          type: 'main',
          description: campaignData.mainObjective || 'Complete the adventure',
          targetMapId: map.id,
          targetHex: objectiveHex,
          discovered: false,
          completed: false
        }
      });

      // Update session with map ID
      await storage.updateSoloSession(session.id, userId, { currentMapId: map.id });

      // Create initial log entry
      await storage.createSoloLog({
        sessionId: session.id,
        type: "narrative",
        actor: "DM",
        payload: {
          message: `Welcome to "${campaignData.campaignName}". ${campaignData.campaignDescription}`
        }
      });

      res.json({ session: { ...session, currentMapId: map.id }, map, character });
    } catch (error) {
      console.error("Solo session creation error:", error);
      res.status(500).json({ error: "Failed to create solo session" });
    }
  });

  // Get user's solo sessions
  app.get("/api/solo-sessions", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const sessions = await storage.getSoloSessionsByUserId(userId);
      res.json(sessions);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch solo sessions" });
    }
  });

  // Get specific solo session with full state
  app.get("/api/solo-sessions/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const session = await storage.getSoloSession(req.params.id);
      
      if (!session) {
        res.status(404).json({ error: "Session not found" });
        return;
      }
      
      if (session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      // Get associated data
      const character = await storage.getCharacter(session.characterId);
      const maps = await storage.getSoloMapsBySessionId(session.id);
      const currentMap = session.currentMapId ? await storage.getSoloMap(session.currentMapId) : maps[0];
      const activeEncounter = await storage.getActiveEncounterBySessionId(session.id);
      const recentLogs = await storage.getSoloLogs(session.id, 20);
      const loadout = await storage.getOrCreateAbilityLoadout(session.characterId);

      res.json({
        session,
        character,
        currentMap,
        activeEncounter,
        recentLogs,
        loadout
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch solo session" });
    }
  });

  // Update solo session (HP, conditions, etc.)
  app.patch("/api/solo-sessions/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const updated = await storage.updateSoloSession(req.params.id, userId, req.body);
      
      if (!updated) {
        res.status(404).json({ error: "Session not found or access denied" });
        return;
      }

      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: "Failed to update session" });
    }
  });

  // Delete solo session
  app.delete("/api/solo-sessions/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const deleted = await storage.deleteSoloSession(req.params.id, userId);
      
      if (!deleted) {
        res.status(404).json({ error: "Session not found or access denied" });
        return;
      }

      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete session" });
    }
  });

  // Move player on map and update fog of war
  app.post("/api/solo-sessions/:id/move", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { q, r } = req.body;
      
      const session = await storage.getSoloSession(req.params.id);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      if (!session.currentMapId) {
        res.status(400).json({ error: "No active map" });
        return;
      }

      const map = await storage.getSoloMap(session.currentMapId);
      if (!map) {
        res.status(404).json({ error: "Map not found" });
        return;
      }

      // Get character for vision range calculation
      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      // Check if hex is walkable
      const layout = map.layout as HexCell[];
      const targetHex = layout.find((h: HexCell) => h.q === q && h.r === r);
      if (!targetHex || !targetHex.walkable) {
        res.status(400).json({ error: "Cannot move to that location" });
        return;
      }

      // Calculate character's vision range based on race and equipment
      // Get equipment darkvision from character's equipped items
      const inventory = (character.inventory || []) as CharacterInventoryItem[];
      const equippedItems = inventory.filter(item => item.equipped);
      const equipmentStats = calculateEquipmentStats(equippedItems);
      const equipmentDarkvision = equipmentStats.darkvision || 0;
      
      // Determine lighting based on map theme (stored in narrative state)
      // Dungeons, caves, underground areas are dark; outdoor areas are lit
      const narrativeState = session.narrativeState as any || {};
      const mapTheme = (narrativeState.mapTheme || 'dungeon').toLowerCase();
      
      // Use substring matching for robust darkness detection
      // Dark keywords indicate no natural light source
      const darkKeywords = ['dungeon', 'cave', 'underground', 'crypt', 'catacomb', 'sewer', 'mine', 'tomb', 'cellar', 'basement', 'shadow', 'dark', 'abyss', 'underdark', 'depths'];
      const lightKeywords = ['forest', 'field', 'village', 'town', 'city', 'beach', 'desert', 'mountain', 'outdoor', 'daylight', 'sunny', 'bright'];
      
      // Check if theme contains any dark keywords (unless it also has light keywords)
      const hasDarkKeyword = darkKeywords.some(keyword => mapTheme.includes(keyword));
      const hasLightKeyword = lightKeywords.some(keyword => mapTheme.includes(keyword));
      const inDarkness = hasDarkKeyword && !hasLightKeyword;
      
      const visionRangeHexes = getVisionRangeInHexes(character.race, equipmentDarkvision, inDarkness);
      
      // Update player position and reveal hexes within vision range (considering blocking terrain)
      const newFogState = [...(map.fogState as Array<{q: number, r: number}>)];
      const visibleHexes = getHexesInVisionRangeWithBlocking(q, r, visionRangeHexes, layout);
      
      // Add newly visible hexes to fog state (revealed hexes stay revealed)
      for (const hex of visibleHexes) {
        if (!newFogState.find(f => f.q === hex.q && f.r === hex.r)) {
          newFogState.push(hex);
        }
      }

      await storage.updateSoloMap(map.id, {
        playerPosition: { q, r },
        fogState: newFogState
      });

      // Log movement
      await storage.createSoloLog({
        sessionId: session.id,
        type: "movement",
        actor: "player",
        payload: { from: map.playerPosition, to: { q, r } }
      });

      // Check for encounters or special tiles
      let encounterTriggered = null;
      if (targetHex.contents) {
        // Handle special contents (chest, trap, monster spawn, zone exit)
        const mapExits = (map.exits as ZoneExit[]) || [];
        encounterTriggered = await checkForEncounter(session.id, map.id, targetHex, userId, session.characterId, mapExits);
        
        // Clear the contents after pickup (treasure only)
        if (encounterTriggered && encounterTriggered.type === 'treasure') {
          const updatedLayout = (map.layout as HexCell[]).map(h => 
            h.q === targetHex.q && h.r === targetHex.r 
              ? { ...h, contents: undefined } 
              : h
          );
          await storage.updateSoloMap(map.id, { layout: updatedLayout });
        }
      }

      const updatedMap = await storage.getSoloMap(map.id);
      res.json({ map: updatedMap, encounterTriggered });
    } catch (error) {
      console.error("Movement error:", error);
      res.status(500).json({ error: "Failed to process movement" });
    }
  });

  // Use ability (triggers combat actions, dice rolls) - Proper D&D 5e ability resolution
  app.post("/api/solo-sessions/:id/ability", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { abilityId, abilityType, targetId, targetPosition, actionType, category, damage, damageType } = req.body;

      const session = await storage.getSoloSession(req.params.id);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      // Check and consume class resources if ability requires them
      const currentResources = (session.classResources as ClassResources) || {};
      const resourceCheck = consumeClassResource(abilityId, currentResources);
      
      if (!resourceCheck.success) {
        res.status(400).json({ 
          error: resourceCheck.message,
          resourceDepleted: true,
          classResources: currentResources
        });
        return;
      }
      
      // If resource was consumed, update session
      if (JSON.stringify(resourceCheck.newResources) !== JSON.stringify(currentResources)) {
        await storage.updateSoloSession(session.id, userId, { 
          classResources: resourceCheck.newResources 
        });
      }

      // Get active encounter for combat action economy
      const activeEncounter = await storage.getActiveEncounterBySessionId(session.id);
      let combatState: CombatState | null = null;
      let playerTurn: any = null;
      let monsters: MonsterInstance[] = [];
      
      if (activeEncounter) {
        combatState = (activeEncounter.combatState as CombatState) || { turnStates: {}, currentTurnId: 'player' };
        monsters = (activeEncounter.monsters as MonsterInstance[]) || [];
        
        // Check if it's player's turn - allow reactions during enemy turns
        const isReaction = actionType === 'reaction';
        if (combatState.currentTurnId !== 'player' && !isReaction) {
          res.status(400).json({ error: "Not your turn" });
          return;
        }
        
        // Initialize player turn state if missing
        if (!combatState.turnStates) {
          combatState.turnStates = {};
        }
        if (!combatState.turnStates['player']) {
          combatState.turnStates['player'] = {
            id: 'player',
            isPlayer: true,
            actionUsed: false,
            bonusActionUsed: false,
            movementRemaining: 30,
            reactionUsed: false
          };
        }
        playerTurn = combatState.turnStates['player'];
        
        // Check action economy based on action type (only for spells, not class abilities)
        if (abilityType === 'spell') {
          const spellActionType = actionType || 'action'; // Default to action for most spells
          
          if (spellActionType === 'action' && playerTurn.actionUsed) {
            res.status(400).json({ error: "You have already used your action this turn" });
            return;
          }
          if (spellActionType === 'bonus' && playerTurn.bonusActionUsed) {
            res.status(400).json({ error: "You have already used your bonus action this turn" });
            return;
          }
        }
      }

      const rolls: DiceRoll[] = [];
      let resultMessage = "";
      let healingDone = 0;
      let effectApplied: string | null = null;
      let newHp = session.currentHp || 0;
      const maxHp = session.maxHp || character.level * 8;
      
      const strMod = Math.floor((character.str - 10) / 2);
      const dexMod = Math.floor((character.dex - 10) / 2);
      const conMod = Math.floor((character.con - 10) / 2);
      const wisMod = Math.floor((character.wis - 10) / 2);
      const chaMod = Math.floor((character.cha - 10) / 2);
      const profBonus = Math.ceil(character.level / 4) + 1;

      // Normalize ability ID to lowercase and handle spaces/hyphens
      const normalizedAbilityId = abilityId.toLowerCase().replace(/\s+/g, '-');

      // List of abilities that require active combat (make attack rolls or target enemies)
      // Excludes movement/utility abilities that work outside combat
      const combatOnlyAbilities = [
        // Attack-based abilities
        'flurry-of-blows', 'stunning-strike', 'sneak-attack', 'divine-smite',
        'retaliation', 'breath-weapon',
        // Abilities that only affect enemies
        'intimidating-presence', 'turn-the-unholy', 'turn-undead',
        // Reaction abilities (need an attack to react to)
        'deflect-missiles', 'uncanny-dodge', 'slow-fall'
      ];
      
      // Block combat-only abilities when not in combat
      if (!activeEncounter && combatOnlyAbilities.includes(normalizedAbilityId)) {
        res.status(400).json({ 
          error: "This ability can only be used in combat",
          combatRequired: true 
        });
        return;
      }

      // Handle ability based on its type/category
      switch (normalizedAbilityId) {
        // ========== FIGHTER ABILITIES ==========
        case 'second-wind': {
          // PHB: Regain 1d10 + fighter level HP as bonus action
          const healRoll = rollDice(1, 10);
          healingDone = healRoll + character.level;
          newHp = Math.min(maxHp, (session.currentHp || 0) + healingDone);
          rolls.push({ dice: "1d10", rolls: [healRoll], modifier: character.level, total: healingDone, type: "healing" });
          resultMessage = `${character.name} uses Second Wind and recovers ${healingDone} HP! (${newHp}/${maxHp})`;
          await storage.updateSoloSession(session.id, userId, { currentHp: newHp });
          break;
        }
        
        case 'action-surge': {
          // PHB: Gain an additional action this turn
          effectApplied = 'action_surge';
          resultMessage = `${character.name} uses Action Surge! You gain an additional action this turn.`;
          break;
        }
        
        // ========== BARBARIAN ABILITIES ==========
        case 'rage': {
          // PHB: Advantage on STR checks/saves, +2 melee damage, resistance to physical damage
          // Apply rage as a combat buff that persists for 10 rounds
          const activeEncounter = await storage.getActiveEncounterBySessionId(session.id);
          if (activeEncounter) {
            const combatState = (activeEncounter.combatState as CombatState) || { turnStates: {} };
            combatState.playerConditions = combatState.playerConditions || [];
            
            // Remove existing rage if present
            combatState.playerConditions = combatState.playerConditions.filter(c => c.id !== 'rage');
            
            // Add rage condition - lasts 10 rounds (1 minute)
            combatState.playerConditions.push({
              id: 'rage' as ConditionId,
              name: 'Raging',
              source: 'Barbarian Rage',
              duration: 10, // 10 rounds = 1 minute
              damageBonus: 2, // +2 melee damage
              resistances: ['bludgeoning', 'piercing', 'slashing'],
              advantageOn: ['str_checks', 'str_saves']
            });
            
            // Update encounter with rage applied
            await storage.updateSoloEncounter(activeEncounter.id, { combatState });
          }
          
          effectApplied = 'rage';
          resultMessage = `${character.name} enters a RAGE! +2 melee damage, resistance to bludgeoning/piercing/slashing, advantage on STR checks and saves. (10 rounds)`;
          break;
        }
        
        case 'reckless-attack': {
          // PHB: Advantage on melee attacks, enemies have advantage on you
          const recklessEncounter = await storage.getActiveEncounterBySessionId(session.id);
          if (recklessEncounter) {
            const combatState = (recklessEncounter.combatState as CombatState) || { turnStates: {} };
            combatState.playerConditions = combatState.playerConditions || [];
            
            // Remove existing reckless attack if present
            combatState.playerConditions = combatState.playerConditions.filter(c => c.id !== 'reckless_attack');
            
            // Add reckless attack condition - lasts 1 round (until next turn)
            combatState.playerConditions.push({
              id: 'reckless_attack' as ConditionId,
              name: 'Reckless Attack',
              source: 'Barbarian ability',
              duration: 1,
              advantageOn: ['melee_attacks'],
              grantAdvantageToEnemies: true
            });
            
            await storage.updateSoloEncounter(recklessEncounter.id, { combatState });
          }
          
          effectApplied = 'reckless_attack';
          resultMessage = `${character.name} attacks recklessly! Advantage on melee attacks this turn, but enemies have advantage on attacks against you.`;
          break;
        }
        
        // ========== ROGUE ABILITIES ==========
        case 'cunning-action': {
          effectApplied = 'cunning_action';
          resultMessage = `${character.name} uses Cunning Action! You can Dash, Disengage, or Hide as a bonus action.`;
          break;
        }
        
        case 'sneak-attack': {
          // PHB: Extra damage when you have advantage or ally nearby
          const sneakDice = Math.ceil(character.level / 2);
          const sneakRolls: number[] = [];
          for (let i = 0; i < sneakDice; i++) {
            sneakRolls.push(rollDice(1, 6));
          }
          const sneakDamage = sneakRolls.reduce((a, b) => a + b, 0);
          rolls.push({ dice: `${sneakDice}d6`, rolls: sneakRolls, modifier: 0, total: sneakDamage, type: "damage" });
          resultMessage = `${character.name}'s Sneak Attack deals an additional ${sneakDamage} damage!`;
          break;
        }
        
        // ========== MONK ABILITIES ==========
        case 'flurry-of-blows': {
          // PHB: After Attack action, make 2 unarmed strikes as bonus action (1 ki)
          const martialArtsDie = character.level >= 17 ? 10 : character.level >= 11 ? 8 : character.level >= 5 ? 6 : 4;
          const hit1 = rollDice(1, 20) + dexMod + profBonus;
          const hit2 = rollDice(1, 20) + dexMod + profBonus;
          const dmg1 = rollDice(1, martialArtsDie) + dexMod;
          const dmg2 = rollDice(1, martialArtsDie) + dexMod;
          rolls.push({ dice: "1d20", rolls: [hit1 - dexMod - profBonus], modifier: dexMod + profBonus, total: hit1, type: "attack" });
          rolls.push({ dice: `1d${martialArtsDie}`, rolls: [dmg1 - dexMod], modifier: dexMod, total: dmg1, type: "damage" });
          rolls.push({ dice: "1d20", rolls: [hit2 - dexMod - profBonus], modifier: dexMod + profBonus, total: hit2, type: "attack" });
          rolls.push({ dice: `1d${martialArtsDie}`, rolls: [dmg2 - dexMod], modifier: dexMod, total: dmg2, type: "damage" });
          resultMessage = `${character.name} unleashes a Flurry of Blows! Attack 1: ${hit1} to hit, ${dmg1} damage. Attack 2: ${hit2} to hit, ${dmg2} damage.`;
          break;
        }
        
        case 'patient-defense': {
          effectApplied = 'dodge';
          resultMessage = `${character.name} uses Patient Defense! Attacks against you have disadvantage until your next turn.`;
          break;
        }
        
        case 'step-of-the-wind': {
          effectApplied = 'step_of_the_wind';
          resultMessage = `${character.name} uses Step of the Wind! Your jump distance is doubled and you can Dash or Disengage as a bonus action.`;
          break;
        }
        
        // ========== PALADIN ABILITIES ==========
        case 'divine-smite': {
          // PHB: Extra 2d8 radiant damage, +1d8 per slot level above 1st
          const smiteLevel = 1; // Default to 1st level slot
          const smiteDice = 2 + (smiteLevel - 1);
          const smiteRolls: number[] = [];
          for (let i = 0; i < smiteDice; i++) {
            smiteRolls.push(rollDice(1, 8));
          }
          const smiteDamage = smiteRolls.reduce((a, b) => a + b, 0);
          rolls.push({ dice: `${smiteDice}d8`, rolls: smiteRolls, modifier: 0, total: smiteDamage, type: "damage" });
          resultMessage = `${character.name}'s Divine Smite deals ${smiteDamage} radiant damage!`;
          break;
        }
        
        case 'lay-on-hands': {
          // PHB: Heal up to 5 HP per paladin level from pool
          const poolMax = character.level * 5;
          const healAmount = Math.min(10, poolMax, maxHp - (session.currentHp || 0));
          if (healAmount > 0) {
            newHp = Math.min(maxHp, (session.currentHp || 0) + healAmount);
            healingDone = healAmount;
            resultMessage = `${character.name} uses Lay on Hands and heals ${healAmount} HP! (${newHp}/${maxHp})`;
            await storage.updateSoloSession(session.id, userId, { currentHp: newHp });
          } else {
            resultMessage = `${character.name} is already at full health.`;
          }
          break;
        }
        
        // ========== CLERIC/DRUID HEALING ==========
        case 'healing-word':
        case 'cure-wounds': {
          const healDice = abilityId === 'healing-word' ? 4 : 8;
          const healRoll = rollDice(1, healDice);
          healingDone = healRoll + wisMod;
          newHp = Math.min(maxHp, (session.currentHp || 0) + healingDone);
          rolls.push({ dice: `1d${healDice}`, rolls: [healRoll], modifier: wisMod, total: healingDone, type: "healing" });
          resultMessage = `${character.name} casts ${abilityId === 'healing-word' ? 'Healing Word' : 'Cure Wounds'} and heals ${healingDone} HP! (${newHp}/${maxHp})`;
          await storage.updateSoloSession(session.id, userId, { currentHp: newHp });
          break;
        }
        
        // ========== STANDARD ACTIONS ==========
        case 'dash': {
          // Check if action is available (these use the action for the turn)
          if (activeEncounter && playerTurn?.actionUsed) {
            res.status(400).json({ error: "You have already used your action this turn" });
            return;
          }
          
          // PHB p.192: Dash - gain extra movement equal to your speed for this turn
          const dashSpeed = getPlayerSpeed(character);
          if (playerTurn) {
            playerTurn.movementRemaining += dashSpeed;
            playerTurn.actionUsed = true;
          }
          effectApplied = 'dash';
          resultMessage = `${character.name} takes the Dash action! Gained ${dashSpeed} ft of movement. (${playerTurn?.movementRemaining || dashSpeed * 2} ft remaining)`;
          break;
        }
        
        case 'disengage': {
          if (activeEncounter && playerTurn?.actionUsed) {
            res.status(400).json({ error: "You have already used your action this turn" });
            return;
          }
          
          // PHB p.192: Disengage - movement doesn't provoke opportunity attacks this turn
          if (playerTurn) {
            playerTurn.hasDisengaged = true;
            playerTurn.actionUsed = true;
          }
          effectApplied = 'disengage';
          resultMessage = `${character.name} takes the Disengage action! Movement doesn't provoke opportunity attacks this turn.`;
          break;
        }
        
        case 'dodge': {
          if (activeEncounter && playerTurn?.actionUsed) {
            res.status(400).json({ error: "You have already used your action this turn" });
            return;
          }
          
          // PHB p.192: Dodge - attacks against you have disadvantage, DEX saves have advantage
          if (playerTurn) {
            playerTurn.isDodging = true;
            playerTurn.actionUsed = true;
          }
          effectApplied = 'dodge';
          resultMessage = `${character.name} takes the Dodge action! Attacks against you have disadvantage until your next turn.`;
          break;
        }
        
        case 'hide':
        case 'hide-action': {
          // 'hide' = Rogue's Cunning Action (bonus action), 'hide-action' = standard action
          const isHideBonusAction = normalizedAbilityId === 'hide';
          
          // Check appropriate action usage
          if (activeEncounter) {
            if (isHideBonusAction && playerTurn?.bonusActionUsed) {
              res.status(400).json({ error: "You have already used your bonus action this turn" });
              return;
            }
            if (!isHideBonusAction && playerTurn?.actionUsed) {
              res.status(400).json({ error: "You have already used your action this turn" });
              return;
            }
          }
          
          const stealthRaw = rollDice(1, 20);
          const stealthCheck = stealthRaw + dexMod + profBonus;
          rolls.push({ dice: "1d20", rolls: [stealthRaw], modifier: dexMod + profBonus, total: stealthCheck, type: "check" });
          const hideSuccess = stealthCheck >= 15;
          effectApplied = hideSuccess ? 'hidden' : null;
          if (playerTurn) {
            playerTurn.isHidden = hideSuccess;
            if (isHideBonusAction) {
              playerTurn.bonusActionUsed = true;
            } else {
              playerTurn.actionUsed = true;
            }
          }
          const actionTypeText = isHideBonusAction ? '(Bonus Action)' : '';
          resultMessage = hideSuccess 
            ? `${character.name} hides successfully! ${actionTypeText} (Stealth: ${stealthCheck}) You are hidden.`
            : `${character.name} fails to hide. ${actionTypeText} (Stealth: ${stealthCheck})`;
          break;
        }
        
        case 'help': {
          if (activeEncounter && playerTurn?.actionUsed) {
            res.status(400).json({ error: "You have already used your action this turn" });
            return;
          }
          
          // PHB p.192: Help - give ally advantage on next ability check or attack roll
          if (playerTurn) {
            playerTurn.actionUsed = true;
          }
          effectApplied = 'helped';
          resultMessage = `${character.name} takes the Help action! An ally has advantage on their next attack or check.`;
          break;
        }
        
        // ========== SUBCLASS ABILITIES ==========
        // Berserker (Barbarian)
        case 'frenzy-attack': {
          // PHB: While in frenzy rage, make one melee attack as bonus action
          // Use equipped weapon or default to greataxe (1d12)
          const equipment = (character.equipment as any) || {};
          const mainWeapon = equipment.mainHand || { damageDice: '1d12' };
          const weaponDiceMatch = mainWeapon.damageDice?.match(/(\d+)d(\d+)/);
          const weaponDiceNum = weaponDiceMatch ? parseInt(weaponDiceMatch[1]) : 1;
          const weaponDiceSize = weaponDiceMatch ? parseInt(weaponDiceMatch[2]) : 12;
          
          // Rage damage: +2 at levels 1-8, +3 at 9-15, +4 at 16+
          const rageDamageBonus = character.level >= 16 ? 4 : character.level >= 9 ? 3 : 2;
          
          const frenzyHitRaw = rollDice(1, 20);
          const frenzyHit = frenzyHitRaw + strMod + profBonus;
          const frenzyDmgRaw = rollDice(weaponDiceNum, weaponDiceSize);
          const frenzyDmg = frenzyDmgRaw + strMod + rageDamageBonus;
          rolls.push({ dice: "1d20", rolls: [frenzyHitRaw], modifier: strMod + profBonus, total: frenzyHit, type: "attack" });
          rolls.push({ dice: `${weaponDiceNum}d${weaponDiceSize}`, rolls: [frenzyDmgRaw], modifier: strMod + rageDamageBonus, total: frenzyDmg, type: "damage" });
          resultMessage = `${character.name} makes a frenzied attack! ${frenzyHit} to hit, ${frenzyDmg} damage (+${rageDamageBonus} rage).`;
          break;
        }
        
        case 'retaliation': {
          // PHB: Reaction to attack creature that hit you - can be used on enemy turns
          // Check if reaction is already used this round
          if (activeEncounter && playerTurn?.reactionUsed) {
            resultMessage = `${character.name} has already used their reaction this round!`;
            break;
          }
          
          const reqEquip = (character.equipment as any) || {};
          const retWeapon = reqEquip.mainHand || { damageDice: '1d12' };
          const retDiceMatch = retWeapon.damageDice?.match(/(\d+)d(\d+)/);
          const retDiceNum = retDiceMatch ? parseInt(retDiceMatch[1]) : 1;
          const retDiceSize = retDiceMatch ? parseInt(retDiceMatch[2]) : 12;
          const retRageDmg = character.level >= 16 ? 4 : character.level >= 9 ? 3 : 2;
          
          const retaliationHitRaw = rollDice(1, 20);
          const retaliationHit = retaliationHitRaw + strMod + profBonus;
          const retaliationDmgRaw = rollDice(retDiceNum, retDiceSize);
          const retaliationDmg = retaliationDmgRaw + strMod + retRageDmg;
          rolls.push({ dice: "1d20", rolls: [retaliationHitRaw], modifier: strMod + profBonus, total: retaliationHit, type: "attack" });
          rolls.push({ dice: `${retDiceNum}d${retDiceSize}`, rolls: [retaliationDmgRaw], modifier: strMod + retRageDmg, total: retaliationDmg, type: "damage" });
          resultMessage = `${character.name} retaliates with a furious strike! ${retaliationHit} to hit, ${retaliationDmg} damage.`;
          
          // Mark reaction as used
          if (activeEncounter && combatState) {
            if (!combatState.turnStates) combatState.turnStates = {};
            if (!combatState.turnStates['player']) {
              combatState.turnStates['player'] = { id: 'player', isPlayer: true, actionUsed: false, bonusActionUsed: false, movementRemaining: 30, reactionUsed: false };
            }
            combatState.turnStates['player'].reactionUsed = true;
            await storage.updateSoloEncounter(activeEncounter.id, { combatState });
          }
          break;
        }
        
        case 'intimidating-presence': {
          const intimidateDC = 8 + profBonus + chaMod;
          // Apply frightened condition to monsters in encounter
          if (activeEncounter) {
            const cs = (activeEncounter.combatState as CombatState) || { turnStates: {} };
            // Initialize monster conditions if needed
            cs.monsterConditions = cs.monsterConditions || {};
            
            // Each monster makes a WIS save
            const affectedMonsters: string[] = [];
            const saveResults: string[] = [];
            for (const monster of monsters) {
              if (monster.currentHp > 0) {
                const monsterWisMod = Math.floor(((monster.stats?.wis || 10) - 10) / 2);
                const wisSaveRoll = rollDice(1, 20);
                const wisSave = wisSaveRoll + monsterWisMod;
                
                saveResults.push(`${monster.name}: ${wisSave} (${wisSaveRoll}+${monsterWisMod})`);
                
                if (wisSave < intimidateDC) {
                  // Monster is frightened - PHB: disadvantage on ability checks and attacks while source is in sight, can't move closer
                  cs.monsterConditions[monster.id] = cs.monsterConditions[monster.id] || [];
                  // Remove existing frightened from this source if present
                  cs.monsterConditions[monster.id] = cs.monsterConditions[monster.id].filter(
                    (c: any) => !(c.id === 'frightened' && c.source === 'Intimidating Presence')
                  );
                  cs.monsterConditions[monster.id].push({
                    id: 'frightened' as ConditionId,
                    name: 'Frightened',
                    source: 'Intimidating Presence',
                    duration: 10, // 1 minute = 10 rounds
                    saveDC: intimidateDC, // Save DC for repeat saves
                    saveAbility: 'WIS',
                    disadvantageOn: ['attack_rolls', 'ability_checks'], // PHB frightened effects
                    cantApproachSource: true
                  });
                  affectedMonsters.push(monster.name);
                }
              }
            }
            await storage.updateSoloEncounter(activeEncounter.id, { combatState: cs });
            
            if (affectedMonsters.length > 0) {
              resultMessage = `${character.name} channels intimidating presence! ${affectedMonsters.join(', ')} ${affectedMonsters.length === 1 ? 'is' : 'are'} frightened! (DC ${intimidateDC} WIS save - disadvantage on attacks/checks, can't move closer)`;
            } else {
              resultMessage = `${character.name} channels intimidating presence, but all creatures resist! (DC ${intimidateDC} WIS save)`;
            }
          } else {
            resultMessage = `${character.name} channels intimidating presence! Creatures within 30ft must make a DC ${intimidateDC} Wisdom save or be frightened for 1 minute.`;
          }
          effectApplied = 'intimidating_presence';
          break;
        }
        
        // Way of Shadow (Monk)
        case 'shadow-step': {
          // PHB: Teleport up to 60ft from dim light/darkness to another dim light/darkness space
          // Handle teleportation to target position if provided
          if (targetPosition) {
            const map = await storage.getSoloMapBySessionId(session.id);
            if (!map) {
              resultMessage = `${character.name} cannot find shadows to step through!`;
              break;
            }
            
            // Calculate distance (60ft = ~12 hexes at 5ft per hex)
            const currentPos = combatState?.playerPosition || map.playerPosition;
            if (currentPos) {
              const hexDistance = Math.max(
                Math.abs(targetPosition.q - currentPos.q),
                Math.abs(targetPosition.r - currentPos.r),
                Math.abs((-targetPosition.q - targetPosition.r) - (-currentPos.q - currentPos.r))
              );
              const distanceFeet = hexDistance * 5;
              
              if (distanceFeet > 60) {
                resultMessage = `${character.name} cannot Shadow Step more than 60 feet! (Target is ${distanceFeet}ft away)`;
                break;
              }
            }
            
            // Check if destination hex exists and is not blocked
            const layout = map.layout as any[];
            const destHex = layout?.find((h: any) => h.q === targetPosition.q && h.r === targetPosition.r);
            if (!destHex) {
              resultMessage = `${character.name} cannot step to an invalid location!`;
              break;
            }
            
            // Check for dim light/darkness (forest, cave, night, or shadow terrain)
            const isDimLightDest = destHex.terrain === 'forest' || destHex.terrain === 'cave' || 
                                   destHex.terrain === 'shadow' || destHex.terrain === 'ruins' ||
                                   destHex.lightLevel === 'dim' || destHex.lightLevel === 'dark';
            
            // In combat at night or in dungeons, we assume dim light is available
            const isNightOrDungeon = map.environment === 'dungeon' || map.environment === 'cave' || 
                                     map.environment === 'night' || map.biome === 'cave';
            
            if (!isDimLightDest && !isNightOrDungeon && !activeEncounter) {
              // Only warn in exploration, combat is more lenient
              resultMessage = `${character.name} can only Shadow Step to areas of dim light or darkness! (Destination appears well-lit)`;
              break;
            }
            
            // Update player position on map (exploration mode)
            await storage.updateSoloMap(map.id, { playerPosition: targetPosition });
            
            // Also update combat position if in encounter
            if (activeEncounter && combatState) {
              // Update player's combat position in combatState
              combatState.playerPosition = targetPosition;
              await storage.updateSoloEncounter(activeEncounter.id, { combatState });
            }
            
            resultMessage = `${character.name} vanishes into the shadows and reappears at a new location! (Advantage on next melee attack this turn)`;
          } else {
            resultMessage = `${character.name} prepares to step through the shadows! Select a destination within 60ft in dim light or darkness. (Advantage on next melee attack)`;
          }
          effectApplied = 'shadow_step';
          // Apply advantage on next attack
          if (activeEncounter) {
            const cs = (activeEncounter.combatState as CombatState) || { turnStates: {} };
            cs.playerConditions = cs.playerConditions || [];
            cs.playerConditions = cs.playerConditions.filter(c => c.id !== 'shadow_step');
            cs.playerConditions.push({
              id: 'shadow_step' as ConditionId,
              name: 'Shadow Step',
              source: 'Way of Shadow',
              duration: 1,
              advantageOn: ['melee_attacks']
            });
            await storage.updateSoloEncounter(activeEncounter.id, { combatState: cs });
          }
          break;
        }
        
        case 'cloak-of-shadows': {
          // PHB: Become invisible while in dim light/darkness
          resultMessage = `${character.name} wraps themselves in shadows and becomes invisible!`;
          effectApplied = 'invisible';
          if (activeEncounter) {
            const cs = (activeEncounter.combatState as CombatState) || { turnStates: {} };
            cs.playerConditions = cs.playerConditions || [];
            cs.playerConditions = cs.playerConditions.filter(c => c.id !== 'invisible');
            cs.playerConditions.push({
              id: 'invisible' as ConditionId,
              name: 'Invisible',
              source: 'Cloak of Shadows',
              duration: -1, // Until broken
              advantageOn: ['attack_rolls'],
              disadvantageOn: ['enemy_attacks']
            });
            await storage.updateSoloEncounter(activeEncounter.id, { combatState: cs });
          }
          break;
        }
        
        case 'wholeness-of-body': {
          // PHB: Heal 3x monk level once per long rest
          const healAmount = character.level * 3;
          newHp = Math.min(maxHp, (session.currentHp || 0) + healAmount);
          healingDone = healAmount;
          resultMessage = `${character.name} channels ki to heal ${healAmount} HP! (${newHp}/${maxHp})`;
          await storage.updateSoloSession(session.id, userId, { currentHp: newHp });
          break;
        }
        
        // Champion (Fighter)
        case 'remarkable-athlete': {
          const athleteBonus = Math.ceil(profBonus / 2);
          resultMessage = `${character.name}'s Remarkable Athlete adds +${athleteBonus} to STR/DEX/CON checks that don't already use proficiency!`;
          effectApplied = 'remarkable_athlete';
          break;
        }
        
        // Oath of Devotion (Paladin)
        case 'sacred-weapon': {
          // PHB: Add CHA to attack rolls, weapon emits light for 1 minute
          resultMessage = `${character.name}'s weapon glows with divine radiance! +${chaMod} to attack rolls for 1 minute.`;
          effectApplied = 'sacred_weapon';
          if (activeEncounter) {
            const cs = (activeEncounter.combatState as CombatState) || { turnStates: {} };
            cs.playerConditions = cs.playerConditions || [];
            cs.playerConditions = cs.playerConditions.filter(c => c.id !== 'sacred_weapon');
            cs.playerConditions.push({
              id: 'sacred_weapon' as ConditionId,
              name: 'Sacred Weapon',
              source: 'Channel Divinity',
              duration: 10,
              attackBonus: chaMod
            });
            await storage.updateSoloEncounter(activeEncounter.id, { combatState: cs });
          }
          break;
        }
        
        case 'turn-the-unholy': {
          const turnDC = 8 + profBonus + chaMod;
          resultMessage = `${character.name} presents their holy symbol! Fiends and undead within 30ft must make DC ${turnDC} WIS save or be turned for 1 minute.`;
          effectApplied = 'turn_the_unholy';
          break;
        }
        
        // Dragonborn Racial (Breath Weapon)
        case 'breath-weapon': {
          // PHB: Damage scales with level - 2d6 at 1st, 3d6 at 6th, 4d6 at 11th, 5d6 at 16th
          const breathDice = character.level >= 16 ? 5 : character.level >= 11 ? 4 : character.level >= 6 ? 3 : 2;
          const breathRolls: number[] = [];
          for (let i = 0; i < breathDice; i++) {
            breathRolls.push(rollDice(1, 6));
          }
          const breathDamage = breathRolls.reduce((a, b) => a + b, 0);
          const breathDC = 8 + conMod + profBonus;
          rolls.push({ dice: `${breathDice}d6`, rolls: breathRolls, modifier: 0, total: breathDamage, type: "damage" });
          resultMessage = `${character.name} unleashes their Breath Weapon! ${breathDamage} damage (DC ${breathDC} DEX save for half) in a 15ft cone/30ft line.`;
          break;
        }
        
        // Life Domain (Cleric)
        case 'preserve-life': {
          // PHB: Restore 5x cleric level HP distributed among creatures within 30ft
          const preserveTotal = character.level * 5;
          const healedAmount = Math.min(preserveTotal, maxHp - (session.currentHp || 0));
          newHp = Math.min(maxHp, (session.currentHp || 0) + healedAmount);
          healingDone = healedAmount;
          resultMessage = `${character.name} channels Preserve Life! Healed ${healedAmount} HP. (${newHp}/${maxHp})`;
          await storage.updateSoloSession(session.id, userId, { currentHp: newHp });
          break;
        }
        
        // War Domain (Cleric)  
        case 'war-priest': {
          // PHB: Make a bonus action weapon attack after Attack action
          const warHit = rollDice(1, 20) + strMod + profBonus;
          const warDmg = rollDice(1, 8) + strMod;
          rolls.push({ dice: "1d20", rolls: [warHit - strMod - profBonus], modifier: strMod + profBonus, total: warHit, type: "attack" });
          rolls.push({ dice: "1d8", rolls: [warDmg - strMod], modifier: strMod, total: warDmg, type: "damage" });
          resultMessage = `${character.name} strikes with divine fury! ${warHit} to hit, ${warDmg} damage.`;
          break;
        }
        
        case 'guided-strike': {
          // PHB: +10 to attack roll after seeing roll
          resultMessage = `${character.name} invokes Guided Strike! +10 to that attack roll.`;
          effectApplied = 'guided_strike';
          break;
        }
        
        // Wild Magic (Sorcerer)
        case 'tides-of-chaos': {
          resultMessage = `${character.name} bends fate! Advantage on the next attack roll, ability check, or saving throw.`;
          effectApplied = 'tides_of_chaos';
          if (activeEncounter) {
            const cs = (activeEncounter.combatState as CombatState) || { turnStates: {} };
            cs.playerConditions = cs.playerConditions || [];
            cs.playerConditions = cs.playerConditions.filter(c => c.id !== 'tides_of_chaos');
            cs.playerConditions.push({
              id: 'tides_of_chaos' as ConditionId,
              name: 'Tides of Chaos',
              source: 'Wild Magic',
              duration: 1,
              advantageOn: ['attack_rolls', 'ability_checks', 'saving_throws']
            });
            await storage.updateSoloEncounter(activeEncounter.id, { combatState: cs });
          }
          break;
        }
        
        case 'bend-luck': {
          const luckRoll = rollDice(1, 4);
          rolls.push({ dice: "1d4", rolls: [luckRoll], modifier: 0, total: luckRoll, type: "modifier" });
          resultMessage = `${character.name} bends luck! Roll of ${luckRoll} is added to or subtracted from a creature's roll.`;
          break;
        }
        
        // Draconic Bloodline (Sorcerer)
        case 'draconic-resilience': {
          resultMessage = `${character.name}'s draconic scales provide natural armor (AC = 13 + DEX) and extra HP!`;
          effectApplied = 'draconic_resilience';
          break;
        }
        
        case 'elemental-affinity': {
          resultMessage = `${character.name}'s draconic heritage adds +${chaMod} damage to spells matching their ancestry damage type!`;
          effectApplied = 'elemental_affinity';
          break;
        }
        
        // The Fiend (Warlock)
        case 'dark-ones-blessing': {
          // PHB: Gain temp HP = CHA mod + warlock level when reducing hostile to 0
          const tempHp = chaMod + character.level;
          resultMessage = `${character.name} gains ${tempHp} temporary HP from Dark One's Blessing!`;
          effectApplied = 'temp_hp';
          break;
        }
        
        case 'dark-ones-own-luck': {
          const luckDie = rollDice(1, 10);
          rolls.push({ dice: "1d10", rolls: [luckDie], modifier: 0, total: luckDie, type: "modifier" });
          resultMessage = `${character.name} calls upon Dark One's Own Luck! Add ${luckDie} to an ability check or saving throw.`;
          break;
        }
        
        // Great Old One (Warlock)
        case 'awakened-mind': {
          resultMessage = `${character.name} establishes telepathic communication with a creature within 30ft that can understand at least one language.`;
          effectApplied = 'awakened_mind';
          break;
        }
        
        // Hunter (Ranger)
        case 'colossus-slayer': {
          // PHB: Extra 1d8 damage to creatures below max HP
          const colossusRoll = rollDice(1, 8);
          rolls.push({ dice: "1d8", rolls: [colossusRoll], modifier: 0, total: colossusRoll, type: "damage" });
          resultMessage = `${character.name}'s Colossus Slayer deals an extra ${colossusRoll} damage!`;
          break;
        }
        
        case 'giant-killer': {
          // PHB: Reaction attack against Large+ creature that attacks you
          const giantHit = rollDice(1, 20) + dexMod + profBonus;
          const giantDmg = rollDice(1, 8) + dexMod;
          rolls.push({ dice: "1d20", rolls: [giantHit - dexMod - profBonus], modifier: dexMod + profBonus, total: giantHit, type: "attack" });
          rolls.push({ dice: "1d8", rolls: [giantDmg - dexMod], modifier: dexMod, total: giantDmg, type: "damage" });
          resultMessage = `${character.name} strikes back at the giant! ${giantHit} to hit, ${giantDmg} damage.`;
          break;
        }
        
        case 'horde-breaker': {
          // PHB: Make an extra attack against a different creature within 5ft
          const hordeHit = rollDice(1, 20) + dexMod + profBonus;
          const hordeDmg = rollDice(1, 8) + dexMod;
          rolls.push({ dice: "1d20", rolls: [hordeHit - dexMod - profBonus], modifier: dexMod + profBonus, total: hordeHit, type: "attack" });
          rolls.push({ dice: "1d8", rolls: [hordeDmg - dexMod], modifier: dexMod, total: hordeDmg, type: "damage" });
          resultMessage = `${character.name} strikes a second foe! ${hordeHit} to hit, ${hordeDmg} damage.`;
          break;
        }
        
        // College of Valor (Bard)
        case 'combat-inspiration': {
          const bardDie = character.level >= 15 ? 12 : character.level >= 10 ? 10 : character.level >= 5 ? 8 : 6;
          const inspirationRoll = rollDice(1, bardDie);
          rolls.push({ dice: `1d${bardDie}`, rolls: [inspirationRoll], modifier: 0, total: inspirationRoll, type: "modifier" });
          resultMessage = `${character.name} grants Combat Inspiration! Add ${inspirationRoll} to damage or AC.`;
          break;
        }
        
        // College of Lore (Bard)
        case 'cutting-words': {
          const bardDie = character.level >= 15 ? 12 : character.level >= 10 ? 10 : character.level >= 5 ? 8 : 6;
          const cutRoll = rollDice(1, bardDie);
          rolls.push({ dice: `1d${bardDie}`, rolls: [cutRoll], modifier: 0, total: cutRoll, type: "modifier" });
          resultMessage = `${character.name} uses Cutting Words! Subtract ${cutRoll} from the creature's attack, ability check, or damage.`;
          break;
        }
        
        // Circle of the Moon (Druid)
        case 'combat-wild-shape': {
          resultMessage = `${character.name} transforms into a beast using Combat Wild Shape as a bonus action!`;
          effectApplied = 'wild_shape';
          break;
        }
        
        // ========== DEFAULT - SPELLS AND ATTACKS ==========
        default: {
          // First, check if this is a spell by looking up spell effect data
          const spellEffect = getSpellEffect(normalizedAbilityId);
          
          if (spellEffect && abilityType === 'spell') {
            // ========== SPELL RESOLUTION ==========
            const spellLevel = spellEffect.level;
            const spellConfig = getSpellcastingInfo(character.class);
            
            // Get spellcasting modifier based on class
            let spellMod = 0;
            if (spellConfig) {
              switch (spellConfig.spellcastingAbility) {
                case 'INT': spellMod = Math.floor((character.int - 10) / 2); break;
                case 'WIS': spellMod = wisMod; break;
                case 'CHA': spellMod = chaMod; break;
              }
            }
            const spellAttackBonus = spellMod + profBonus;
            const spellSaveDC = 8 + spellMod + profBonus;
            
            // Handle spell slot consumption for non-cantrips
            let spellSlotUsed = spellLevel;
            if (spellLevel > 0) {
              // Get character's spell slots
              const charSpells = (character.spells as any) || {};
              let slotsMax = charSpells.slotsMax || {};
              let slotsUsed = charSpells.slotsUsed || {};
              
              // If slotsMax is empty, initialize spell slots based on class and level
              if (Object.keys(slotsMax).length === 0) {
                const calculatedSlots = getSpellSlots(character.class, character.level);
                // Convert numeric keys to string keys for consistency
                slotsMax = {};
                slotsUsed = {};
                for (const [level, count] of Object.entries(calculatedSlots)) {
                  slotsMax[level.toString()] = count;
                  slotsUsed[level.toString()] = 0;
                }
                // Save the initialized slots to the character
                const initializedSpells = { ...charSpells, slotsMax, slotsUsed };
                await storage.updateCharacter(character.id, userId, { spells: initializedSpells });
              }
              
              // Find lowest available slot
              const availableSlot = findLowestAvailableSlot(slotsUsed, slotsMax, spellLevel);
              if (availableSlot === null) {
                resultMessage = `${character.name} has no spell slots available to cast ${abilityId}!`;
                break;
              }
              
              spellSlotUsed = availableSlot;
              
              // Consume the spell slot
              const newSlotsUsed = consumeSpellSlot(slotsUsed, spellSlotUsed);
              const updatedSpells = { ...charSpells, slotsMax, slotsUsed: newSlotsUsed };
              await storage.updateCharacter(character.id, userId, { spells: updatedSpells });
            }
            
            // Format spell name for display
            const spellName = abilityId.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
            
            // Get player position for range validation - use encounter.playerPosition, not combatState
            const playerPos = (activeEncounter?.playerPosition as HexPosition) || { q: 0, r: 0 };
            
            // Get spell damage modifiers from racial/class features
            const isCantrip = spellEffect.level === 0;
            const spellDamageType = spellEffect.damage?.type || null;
            const spellModifiers = getSpellDamageModifiers(character, spellDamageType, isCantrip);
            
            // Handle spell based on type
            switch (spellEffect.type) {
              case 'damage': {
                const damageCalc = calculateSpellDamage(spellEffect, spellSlotUsed, character.level, spellMod);
                // Add feature bonuses to damage calculation
                damageCalc.bonus += spellModifiers.bonusDamage;
                
                if (spellEffect.attackType) {
                  // Attack roll spell - find and damage target monster
                  const target = targetId ? monsters.find(m => m.id === targetId) : monsters.find(m => m.currentHp > 0);
                  
                  // Validate spell range
                  if (target && target.position) {
                    const rangeCheck = isTargetInSpellRange(playerPos, target.position as HexPosition, spellEffect.range);
                    if (!rangeCheck.inRange) {
                      resultMessage = `${character.name} cannot cast ${spellName}: ${rangeCheck.reason}`;
                      break;
                    }
                  }
                  const targetAC = target?.ac || 13;
                  
                  const attackRoll = rollDice(1, 20);
                  const attackTotal = attackRoll + spellAttackBonus;
                  const isCrit = attackRoll === 20;
                  const isCritMiss = attackRoll === 1;
                  
                  rolls.push({
                    dice: "1d20",
                    rolls: [attackRoll],
                    modifier: spellAttackBonus,
                    total: attackTotal,
                    type: "attack",
                    criticalHit: isCrit,
                    criticalMiss: isCritMiss
                  });
                  
                  if (attackTotal >= targetAC && !isCritMiss) {
                    const critMultiplier = isCrit ? 2 : 1;
                    const damageRolls: number[] = [];
                    for (let i = 0; i < damageCalc.dice * critMultiplier; i++) {
                      damageRolls.push(rollDice(1, damageCalc.sides));
                    }
                    const damageTotal = damageRolls.reduce((a, b) => a + b, 0) + damageCalc.bonus;
                    
                    rolls.push({
                      dice: isCrit ? `${damageCalc.dice * 2}d${damageCalc.sides}` : `${damageCalc.dice}d${damageCalc.sides}`,
                      rolls: damageRolls,
                      modifier: damageCalc.bonus,
                      total: damageTotal,
                      type: "damage",
                      criticalHit: isCrit
                    });
                    
                    // Apply damage to target monster
                    if (target && activeEncounter) {
                      target.currentHp = Math.max(0, target.currentHp - damageTotal);
                      effectApplied = 'spell_damage';
                      
                      // Apply spell condition if defined
                      if (spellEffect.condition && target.currentHp > 0) {
                        const conditionDuration = spellEffect.conditionDuration || 1;
                        if (!target.conditions) target.conditions = [];
                        // Avoid duplicate conditions
                        if (!target.conditions.includes(spellEffect.condition)) {
                          target.conditions.push(spellEffect.condition);
                        }
                        // Store condition in combat state's monsterConditions
                        if (combatState) {
                          combatState.monsterConditions = combatState.monsterConditions || {};
                          combatState.monsterConditions[target.id] = combatState.monsterConditions[target.id] || [];
                          // Remove existing condition of same type
                          combatState.monsterConditions[target.id] = combatState.monsterConditions[target.id].filter(
                            (c: any) => c.condition !== spellEffect.condition
                          );
                          combatState.monsterConditions[target.id].push({
                            condition: spellEffect.condition,
                            duration: conditionDuration,
                            source: spellName
                          });
                        }
                        resultMessage += ` ${target.name} is ${spellEffect.condition}!`;
                      }
                    }
                    
                    const targetName = target?.name || 'target';
                    const bonusText = spellModifiers.sources.length > 0 ? ` (${spellModifiers.sources.join(', ')})` : '';
                    if (!resultMessage) {
                      resultMessage = isCrit 
                        ? `Critical Hit! ${character.name} casts ${spellName} on ${targetName} for ${damageTotal} ${spellEffect.damage?.type || ''} damage!${bonusText}`
                        : `${character.name} casts ${spellName}! Hits ${targetName} for ${damageTotal} ${spellEffect.damage?.type || ''} damage.${bonusText}`;
                    }
                    
                    if (target && target.currentHp <= 0) {
                      resultMessage += ` ${targetName} is defeated!`;
                    }
                  } else {
                    const targetName = target?.name || 'target';
                    resultMessage = isCritMiss 
                      ? `${character.name} casts ${spellName} but the spell goes wide!`
                      : `${character.name} casts ${spellName} at ${targetName} but misses. (${attackTotal} vs AC ${targetAC})`;
                  }
                } else if (spellEffect.save) {
                  // Saving throw spell - find target monster
                  const target = targetId ? monsters.find(m => m.id === targetId) : monsters.find(m => m.currentHp > 0);
                  
                  // Validate spell range
                  if (target && target.position) {
                    const rangeCheck = isTargetInSpellRange(playerPos, target.position as HexPosition, spellEffect.range);
                    if (!rangeCheck.inRange) {
                      resultMessage = `${character.name} cannot cast ${spellName}: ${rangeCheck.reason}`;
                      break;
                    }
                  }
                  
                  const targetName = target?.name || 'target';
                  
                  // Get monster's save modifier based on save type
                  let saveMod = 2; // Default average
                  if (target) {
                    // Use appropriate ability modifier for the save
                    const saveType = spellEffect.save;
                    if (saveType === 'dex') saveMod = Math.floor(((target as any).dex || 10) - 10) / 2;
                    else if (saveType === 'con') saveMod = Math.floor(((target as any).con || 10) - 10) / 2;
                    else if (saveType === 'wis') saveMod = Math.floor(((target as any).wis || 10) - 10) / 2;
                    else if (saveType === 'int') saveMod = Math.floor(((target as any).int || 10) - 10) / 2;
                    else if (saveType === 'str') saveMod = Math.floor(((target as any).str || 10) - 10) / 2;
                    else if (saveType === 'cha') saveMod = Math.floor(((target as any).cha || 10) - 10) / 2;
                  }
                  
                  const saveRoll = rollDice(1, 20);
                  const saveTotal = saveRoll + saveMod;
                  const saveSuccess = saveTotal >= spellSaveDC;
                  
                  rolls.push({
                    dice: "1d20",
                    rolls: [saveRoll],
                    modifier: saveMod,
                    total: saveTotal,
                    type: "save"
                  });
                  
                  const damageRolls: number[] = [];
                  for (let i = 0; i < damageCalc.dice; i++) {
                    damageRolls.push(rollDice(1, damageCalc.sides));
                  }
                  let damageTotal = damageRolls.reduce((a, b) => a + b, 0) + damageCalc.bonus;
                  
                  if (saveSuccess && spellEffect.saveHalf) {
                    damageTotal = Math.floor(damageTotal / 2);
                  } else if (saveSuccess) {
                    damageTotal = 0;
                  }
                  
                  if (damageTotal > 0) {
                    rolls.push({
                      dice: `${damageCalc.dice}d${damageCalc.sides}`,
                      rolls: damageRolls,
                      modifier: damageCalc.bonus,
                      total: damageTotal,
                      type: "damage"
                    });
                    
                    // Apply damage to target monster
                    if (target && activeEncounter) {
                      target.currentHp = Math.max(0, target.currentHp - damageTotal);
                      effectApplied = 'spell_damage';
                    }
                  }
                  
                  // Apply spell condition if save failed (conditions from save spells only apply on failed save)
                  if (!saveSuccess && spellEffect.condition && target && target.currentHp > 0) {
                    const conditionDuration = spellEffect.conditionDuration || 1;
                    if (!target.conditions) target.conditions = [];
                    if (!target.conditions.includes(spellEffect.condition)) {
                      target.conditions.push(spellEffect.condition);
                    }
                    if (combatState) {
                      combatState.monsterConditions = combatState.monsterConditions || {};
                      combatState.monsterConditions[target.id] = combatState.monsterConditions[target.id] || [];
                      combatState.monsterConditions[target.id] = combatState.monsterConditions[target.id].filter(
                        (c: any) => c.condition !== spellEffect.condition
                      );
                      combatState.monsterConditions[target.id].push({
                        condition: spellEffect.condition,
                        duration: conditionDuration,
                        source: spellName
                      });
                    }
                  }
                  
                  const saveTypeName = (spellEffect.save || 'save').toUpperCase();
                  let conditionText = '';
                  if (!saveSuccess && spellEffect.condition && target && target.currentHp > 0) {
                    conditionText = ` ${targetName} is ${spellEffect.condition}!`;
                  }
                  const bonusTextSave = spellModifiers.sources.length > 0 ? ` (${spellModifiers.sources.join(', ')})` : '';
                  resultMessage = saveSuccess 
                    ? `${character.name} casts ${spellName}! ${targetName} makes ${saveTypeName} save (${saveTotal} vs DC ${spellSaveDC})${spellEffect.saveHalf ? ` for ${damageTotal} ${spellEffect.damage?.type || ''} damage.${bonusTextSave}` : ', avoiding the effect.'}`
                    : `${character.name} casts ${spellName}! ${targetName} fails ${saveTypeName} save (${saveTotal} vs DC ${spellSaveDC}) for ${damageTotal} ${spellEffect.damage?.type || ''} damage!${bonusTextSave}${conditionText}`;
                  
                  if (target && target.currentHp <= 0) {
                    resultMessage += ` ${targetName} is defeated!`;
                  }
                } else {
                  // Auto-hit spell (like Magic Missile) - find target monster
                  const target = targetId ? monsters.find(m => m.id === targetId) : monsters.find(m => m.currentHp > 0);
                  
                  // Validate spell range
                  if (target && target.position) {
                    const rangeCheck = isTargetInSpellRange(playerPos, target.position as HexPosition, spellEffect.range);
                    if (!rangeCheck.inRange) {
                      resultMessage = `${character.name} cannot cast ${spellName}: ${rangeCheck.reason}`;
                      break;
                    }
                  }
                  
                  const targetName = target?.name || 'target';
                  
                  const damageRolls: number[] = [];
                  for (let i = 0; i < damageCalc.dice; i++) {
                    damageRolls.push(rollDice(1, damageCalc.sides));
                  }
                  const damageTotal = damageRolls.reduce((a, b) => a + b, 0) + damageCalc.bonus;
                  
                  rolls.push({
                    dice: `${damageCalc.dice}d${damageCalc.sides}`,
                    rolls: damageRolls,
                    modifier: damageCalc.bonus,
                    total: damageTotal,
                    type: "damage"
                  });
                  
                  // Apply damage to target monster
                  if (target && activeEncounter) {
                    target.currentHp = Math.max(0, target.currentHp - damageTotal);
                    effectApplied = 'spell_damage';
                    
                    // Apply spell condition if defined for auto-hit spells
                    if (spellEffect.condition && target.currentHp > 0) {
                      const conditionDuration = spellEffect.conditionDuration || 1;
                      if (!target.conditions) target.conditions = [];
                      if (!target.conditions.includes(spellEffect.condition)) {
                        target.conditions.push(spellEffect.condition);
                      }
                      if (combatState) {
                        combatState.monsterConditions = combatState.monsterConditions || {};
                        combatState.monsterConditions[target.id] = combatState.monsterConditions[target.id] || [];
                        combatState.monsterConditions[target.id] = combatState.monsterConditions[target.id].filter(
                          (c: any) => c.condition !== spellEffect.condition
                        );
                        combatState.monsterConditions[target.id].push({
                          condition: spellEffect.condition,
                          duration: conditionDuration,
                          source: spellName
                        });
                      }
                    }
                  }
                  
                  let conditionText = '';
                  if (spellEffect.condition && target && target.currentHp > 0) {
                    conditionText = ` ${targetName} is ${spellEffect.condition}!`;
                  }
                  const bonusTextAuto = spellModifiers.sources.length > 0 ? ` (${spellModifiers.sources.join(', ')})` : '';
                  resultMessage = `${character.name} casts ${spellName} on ${targetName} for ${damageTotal} ${spellEffect.damage?.type || ''} damage!${bonusTextAuto}${conditionText}`;
                  
                  if (target && target.currentHp <= 0) {
                    resultMessage += ` ${targetName} is defeated!`;
                  }
                }
                break;
              }
              
              case 'healing': {
                const healCalc = calculateSpellHealing(spellEffect, spellSlotUsed, spellMod);
                const healRolls: number[] = [];
                for (let i = 0; i < healCalc.dice; i++) {
                  healRolls.push(rollDice(1, healCalc.sides));
                }
                healingDone = Math.max(1, healRolls.reduce((a, b) => a + b, 0) + healCalc.bonus);
                newHp = Math.min(maxHp, (session.currentHp || 0) + healingDone);
                
                rolls.push({
                  dice: `${healCalc.dice}d${healCalc.sides}`,
                  rolls: healRolls,
                  modifier: healCalc.bonus,
                  total: healingDone,
                  type: "healing"
                });
                
                await storage.updateSoloSession(session.id, userId, { currentHp: newHp });
                resultMessage = `${character.name} casts ${spellName} and heals ${healingDone} HP! (${newHp}/${maxHp})`;
                break;
              }
              
              case 'buff': {
                // Apply buff condition - works in both combat and exploration
                const activeEncounter = await storage.getActiveEncounterBySessionId(session.id);
                
                if (activeEncounter) {
                  // In combat: update encounter's combat state
                  const combatState = (activeEncounter.combatState as CombatState) || { turnStates: {} };
                  combatState.playerConditions = combatState.playerConditions || [];
                  
                  // Remove existing same condition
                  combatState.playerConditions = combatState.playerConditions.filter(
                    c => c.id !== spellEffect.condition
                  );
                  
                  // Add new condition with appropriate buff effects
                  if (spellEffect.condition) {
                    const buffCondition: any = {
                      id: spellEffect.condition as ConditionId,
                      name: spellName,
                      source: `${spellName} spell`,
                      duration: spellEffect.conditionDuration || spellEffect.duration || 10
                    };
                    
                    // Add specific buff effects based on spell
                    if (spellEffect.condition === 'blade-ward') {
                      buffCondition.resistances = ['bludgeoning', 'piercing', 'slashing'];
                    } else if (spellEffect.condition === 'shield') {
                      buffCondition.acBonus = 5;
                    } else if (spellEffect.condition === 'mage-armor') {
                      buffCondition.acBonus = 3;
                    } else if (spellEffect.condition === 'bless') {
                      buffCondition.savingThrowBonus = '1d4';
                      buffCondition.attackBonus = '1d4';
                    } else if (spellEffect.condition === 'protection-from-evil') {
                      buffCondition.protectedFrom = ['aberration', 'celestial', 'elemental', 'fey', 'fiend', 'undead'];
                    }
                    
                    combatState.playerConditions.push(buffCondition);
                  }
                  
                  // Handle concentration
                  if (spellEffect.concentration) {
                    const currentRound = (activeEncounter.round as number) || 1;
                    combatState.playerConcentration = {
                      spellId: normalizedAbilityId,
                      spellName: spellName,
                      startRound: currentRound,
                      duration: spellEffect.duration || 10
                    };
                  }
                  
                  await storage.updateSoloEncounter(activeEncounter.id, { combatState });
                } else {
                  // In exploration: update session's conditions array
                  const currentConditions = (session.conditions as string[]) || [];
                  
                  // Remove existing same condition
                  const filteredConditions = currentConditions.filter(
                    c => c !== spellEffect.condition
                  );
                  
                  // Add new condition
                  if (spellEffect.condition) {
                    filteredConditions.push(spellEffect.condition);
                  }
                  
                  // Store concentration spell info in session for exploration mode
                  const sessionUpdate: any = { conditions: filteredConditions };
                  if (spellEffect.concentration) {
                    sessionUpdate.concentrationSpell = spellName;
                  }
                  
                  await storage.updateSoloSession(session.id, userId, sessionUpdate);
                }
                
                effectApplied = spellEffect.condition || 'buff';
                resultMessage = `${character.name} casts ${spellName}!${spellEffect.concentration ? ' (Concentration)' : ''} Effect applied for ${spellEffect.conditionDuration || spellEffect.duration || 10} rounds.`;
                break;
              }
              
              case 'debuff':
              case 'control': {
                // Apply debuff to target (monster)
                if (spellEffect.save) {
                  const saveRoll = rollDice(1, 20);
                  const saveMod = 2;
                  const saveTotal = saveRoll + saveMod;
                  const saveSuccess = saveTotal >= spellSaveDC;
                  
                  rolls.push({
                    dice: "1d20",
                    rolls: [saveRoll],
                    modifier: saveMod,
                    total: saveTotal,
                    type: "save"
                  });
                  
                  if (!saveSuccess) {
                    effectApplied = spellEffect.condition || 'debuff';
                    resultMessage = `${character.name} casts ${spellName}! Target fails save (${saveTotal} vs DC ${spellSaveDC}).${spellEffect.condition ? ` Target is ${spellEffect.condition}!` : ''}`;
                    
                    // Handle concentration for debuff spells
                    if (spellEffect.concentration) {
                      const debuffEncounter = await storage.getActiveEncounterBySessionId(session.id);
                      if (debuffEncounter) {
                        const debuffCombatState = (debuffEncounter.combatState as CombatState) || { turnStates: {} };
                        const currentRound = (debuffEncounter.round as number) || 1;
                        debuffCombatState.playerConcentration = {
                          spellId: normalizedAbilityId,
                          spellName: spellName,
                          startRound: currentRound,
                          duration: spellEffect.duration || 10
                        };
                        await storage.updateSoloEncounter(debuffEncounter.id, { combatState: debuffCombatState });
                      }
                    }
                  } else {
                    resultMessage = `${character.name} casts ${spellName}! Target saves (${saveTotal} vs DC ${spellSaveDC}), resisting the effect.`;
                  }
                } else {
                  effectApplied = spellEffect.condition || 'effect';
                  resultMessage = `${character.name} casts ${spellName}! Effect applied.`;
                }
                break;
              }
              
              case 'utility': {
                resultMessage = `${character.name} casts ${spellName}!`;
                if (spellEffect.duration && spellEffect.duration > 0) {
                  resultMessage += ` Effect lasts for ${spellEffect.duration} rounds.`;
                }
                effectApplied = 'utility_spell';
                break;
              }
              
              default: {
                resultMessage = `${character.name} casts ${spellName}!`;
                effectApplied = 'spell_cast';
              }
            }
          } else if (abilityType === 'spell') {
            // ========== UNKNOWN SPELL (not in registry) ==========
            // Fallback for spells not in SPELL_EFFECTS - log a warning and treat as utility
            const spellName = abilityId.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
            console.warn(`[SPELL_REGISTRY] Spell "${spellName}" (${normalizedAbilityId}) not found in SPELL_EFFECTS registry. Consider adding it.`);
            resultMessage = `${character.name} casts ${spellName}! (Spell effect not fully defined - treating as utility spell)`;
            effectApplied = 'unknown_spell';
          } else {
            // ========== GENERIC ATTACK (non-spell) ==========
            const isRanged = abilityType === 'ranged' || (damage && damage.includes('ranged'));
            const attackMod = isRanged ? dexMod + profBonus : strMod + profBonus;
            const damageMod = isRanged ? dexMod : strMod;
            
            const attackRoll = rollDice(1, 20);
            const attackTotal = attackRoll + attackMod;
            const isCrit = attackRoll === 20;
            const isCritMiss = attackRoll === 1;

            rolls.push({
              dice: "1d20",
              rolls: [attackRoll],
              modifier: attackMod,
              total: attackTotal,
              type: "attack",
              criticalHit: isCrit,
              criticalMiss: isCritMiss
            });

            // Parse damage dice from ability (e.g., "1d8", "2d6+3")
            const damageMatch = damage?.match(/(\d+)d(\d+)(?:\+(\d+))?/);
            const damageDiceCount = damageMatch ? parseInt(damageMatch[1]) : 1;
            const damageDieSides = damageMatch ? parseInt(damageMatch[2]) : 8;
            const bonusDamage = damageMatch && damageMatch[3] ? parseInt(damageMatch[3]) : 0;
            
            if (attackTotal >= 13 && !isCritMiss) {
              const critMultiplier = isCrit ? 2 : 1;
              const damageRolls: number[] = [];
              for (let i = 0; i < damageDiceCount * critMultiplier; i++) {
                damageRolls.push(rollDice(1, damageDieSides));
              }
              const damageTotal = damageRolls.reduce((a, b) => a + b, 0) + damageMod + bonusDamage;

              rolls.push({
                dice: isCrit ? `${damageDiceCount * 2}d${damageDieSides}` : `${damageDiceCount}d${damageDieSides}`,
                rolls: damageRolls,
                modifier: damageMod + bonusDamage,
                total: damageTotal,
                type: "damage",
                criticalHit: isCrit
              });

              resultMessage = isCrit 
                ? `Critical Hit! ${character.name} deals ${damageTotal} ${damageType || ''} damage!`
                : `Hit! ${character.name} deals ${damageTotal} ${damageType || ''} damage.`;
            } else {
              resultMessage = isCritMiss 
                ? "Critical Miss! The attack goes wildly astray."
                : `Miss. The attack fails to connect (${attackTotal} vs AC).`;
            }
          }
          break;
        }
      }

      // Mark action as used and update encounter state (only in combat)
      if (activeEncounter && combatState && playerTurn) {
        // For spells, mark action/bonus action based on spell type
        if (abilityType === 'spell') {
          const spellActionType = actionType || 'action';
          
          if (spellActionType === 'action') {
            playerTurn.actionUsed = true;
          } else if (spellActionType === 'bonus') {
            playerTurn.bonusActionUsed = true;
          }
        }
        // Note: Standard actions (dash, dodge, etc.) already mark actionUsed in their case blocks
        
        combatState.turnStates['player'] = playerTurn;
        
        // Update encounter with new combat state and monster HP
        await storage.updateSoloEncounter(activeEncounter.id, {
          monsters: monsters,
          combatState: combatState
        });
      }

      // Log the action
      await storage.createSoloLog({
        sessionId: session.id,
        type: category || "ability",
        actor: character.name,
        target: targetId || "self",
        payload: { abilityId, abilityType, rolls, effectApplied, healingDone },
        result: resultMessage
      });

      res.json({ 
        rolls, 
        result: resultMessage, 
        classResources: resourceCheck.newResources,
        abilityId,
        effectApplied,
        healingDone,
        newHp: healingDone > 0 ? newHp : undefined,
        unknownSpell: effectApplied === 'unknown_spell' ? true : undefined
      });
    } catch (error) {
      console.error("Ability error:", error);
      res.status(500).json({ error: "Failed to process ability" });
    }
  });

  // ========================================
  // REST MECHANICS (PHB p. 186-187)
  // ========================================

  // Short Rest - Spend hit dice to heal, recharge short rest abilities
  app.post("/api/solo-sessions/:id/short-rest", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { hitDiceToSpend = 0 } = req.body;
      
      const session = await storage.getSoloSession(req.params.id);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      
      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      // Check for random encounter (25% chance during short rest)
      const encounterRoll = rollDice(1, 100);
      if (encounterRoll <= 25) {
        // Get the current map for this session
        const maps = await storage.getSoloMaps(session.id);
        const currentMap = maps.find(m => m.id === session.currentMapId) || maps[0];
        
        if (currentMap) {
          // Create a pending encounter so combat can start
          const encounter = await storage.createSoloEncounter({
            sessionId: session.id,
            mapId: currentMap.id,
            status: 'pending',
            name: 'Ambush During Rest',
            description: 'Hostile creatures attack while you were resting!',
            monsters: [],
            initiativeOrder: [],
            currentTurnIndex: 0,
            round: 1,
            loot: [],
            experienceReward: 50
          });
          
          await storage.createSoloLog({
            sessionId: session.id,
            type: "rest_interrupted",
            actor: "system",
            payload: { restType: "short", encounterRoll, encounterId: encounter.id },
            result: "Your rest is interrupted by hostile creatures!"
          });
          
          res.json({
            success: false,
            interrupted: true,
            message: "Your rest is interrupted by hostile creatures!",
            encounterRoll,
            encounterId: encounter.id
          });
          return;
        }
        
        // Fallback if no map found
        await storage.createSoloLog({
          sessionId: session.id,
          type: "rest_interrupted",
          actor: "system",
          payload: { restType: "short", encounterRoll },
          result: "Your rest is interrupted by hostile creatures!"
        });
        
        res.json({
          success: false,
          interrupted: true,
          message: "Your rest is interrupted by hostile creatures!",
          encounterRoll
        });
        return;
      }
      
      // Get hit die size based on class
      const hitDiceByClass: Record<string, number> = {
        'barbarian': 12, 'fighter': 10, 'paladin': 10, 'ranger': 10,
        'bard': 8, 'cleric': 8, 'druid': 8, 'monk': 8, 'rogue': 8, 'warlock': 8,
        'sorcerer': 6, 'wizard': 6
      };
      const hitDie = hitDiceByClass[character.class.toLowerCase()] || 8;
      const conMod = Math.floor((character.con - 10) / 2);
      
      // Initialize hit dice if not set
      const maxHitDice = character.level;
      let hitDiceRemaining = session.hitDiceRemaining ?? maxHitDice;
      
      // Calculate healing from hit dice
      const diceToSpend = Math.min(hitDiceToSpend, hitDiceRemaining);
      let totalHealing = 0;
      const healingRolls: number[] = [];
      
      for (let i = 0; i < diceToSpend; i++) {
        const roll = rollDice(1, hitDie);
        const healing = Math.max(1, roll + conMod);
        healingRolls.push(healing);
        totalHealing += healing;
      }
      
      const maxHp = session.maxHp || character.level * 8;
      const newHp = Math.min(maxHp, (session.currentHp || 0) + totalHealing);
      hitDiceRemaining -= diceToSpend;
      
      // Recharge short rest abilities
      const currentResources = (session.classResources as ClassResources) || {};
      const refreshedResources = { ...currentResources };
      
      // Reset short rest abilities based on class
      const shortRestAbilities: Record<string, string[]> = {
        'fighter': ['second-wind', 'action-surge'],
        'monk': ['ki'],
        'warlock': ['spell_slots'],
        'bard': ['bardic-inspiration'],
        'cleric': ['channel-divinity'],
        'druid': ['wild-shape']
      };
      
      const classAbilities = shortRestAbilities[character.class.toLowerCase()] || [];
      for (const ability of classAbilities) {
        if (refreshedResources[ability] !== undefined) {
          // Reset to max uses
          const maxByLevel: Record<string, number> = {
            'second-wind': 1,
            'action-surge': character.level >= 17 ? 2 : 1,
            'ki': character.level,
            'bardic-inspiration': Math.max(1, Math.floor((character.cha - 10) / 2)),
            'channel-divinity': character.level >= 18 ? 3 : character.level >= 6 ? 2 : 1,
            'wild-shape': 2
          };
          refreshedResources[ability] = maxByLevel[ability] || 1;
        }
      }
      
      // Update session
      await storage.updateSoloSession(session.id, userId, {
        currentHp: newHp,
        hitDiceRemaining,
        hitDiceMax: maxHitDice,
        classResources: refreshedResources
      });
      
      // Also heal NPC party members during short rest
      const partyMembersSR = await storage.getSoloPartyMembers(session.id);
      const partyHealedSR: string[] = [];
      
      for (const member of partyMembersSR) {
        const memberMaxHp = member.maxHp;
        const memberCurrentHp = member.currentHp;
        const memberHitDiceMax = member.hitDiceMax || member.level;
        let memberHitDiceRemaining = member.hitDiceRemaining ?? memberHitDiceMax;
        let memberSpellSlots = (member.spellSlots as Record<string, { used: number; max: number }>) || {};
        let memberClassResources = (member.classResources as Record<string, any>) || {};
        let newMemberHp = memberCurrentHp;
        
        // Hit die types by class
        const hitDieTypes: Record<string, number> = {
          'barbarian': 12, 'fighter': 10, 'paladin': 10, 'ranger': 10,
          'bard': 8, 'cleric': 8, 'druid': 8, 'monk': 8, 'rogue': 8, 'warlock': 8,
          'sorcerer': 6, 'wizard': 6
        };
        const memberHitDie = hitDieTypes[member.npcClass.toLowerCase()] || 8;
        const memberConMod = Math.floor((member.con - 10) / 2);
        
        // NPCs spend only as many hit dice as needed to heal, up to half their pool
        const memberMissingHp = memberMaxHp - memberCurrentHp;
        if (memberMissingHp > 0 && memberHitDiceRemaining > 0) {
          const avgHealPerDie = Math.floor(memberHitDie / 2) + 1 + memberConMod;
          const estimatedDiceNeeded = Math.max(1, Math.ceil(memberMissingHp / Math.max(1, avgHealPerDie)));
          const maxDiceToSpend = Math.ceil(memberHitDiceRemaining / 2);
          const diceToSpendNpc = Math.min(estimatedDiceNeeded, maxDiceToSpend, memberHitDiceRemaining);
          
          let healing = 0;
          let diceActuallySpent = 0;
          for (let i = 0; i < diceToSpendNpc && newMemberHp < memberMaxHp; i++) {
            healing += Math.max(1, rollDice(1, memberHitDie) + memberConMod);
            diceActuallySpent++;
            newMemberHp = Math.min(memberMaxHp, memberCurrentHp + healing);
          }
          memberHitDiceRemaining -= diceActuallySpent;
          if (healing > 0) {
            partyHealedSR.push(`${member.name} healed ${healing} HP`);
          }
        }
        
        // Reset short rest class resources for NPCs
        const memberClassLower = member.npcClass.toLowerCase();
        if (memberClassLower === 'monk' && memberClassResources.kiPoints) {
          memberClassResources.kiPoints.current = memberClassResources.kiPoints.max;
        }
        if (memberClassLower === 'warlock') {
          for (const level in memberSpellSlots) {
            memberSpellSlots[level].used = 0;
          }
        }
        if (memberClassLower === 'fighter') {
          if (memberClassResources.secondWind) memberClassResources.secondWind.current = memberClassResources.secondWind.max;
          if (memberClassResources.actionSurge) memberClassResources.actionSurge.current = memberClassResources.actionSurge.max;
        }
        if ((memberClassLower === 'cleric' || memberClassLower === 'paladin') && memberClassResources.channelDivinity) {
          memberClassResources.channelDivinity.current = memberClassResources.channelDivinity.max;
        }
        if (memberClassLower === 'druid' && memberClassResources.wildShapeUses) {
          memberClassResources.wildShapeUses.current = memberClassResources.wildShapeUses.max;
        }
        if (memberClassLower === 'bard' && memberClassResources.bardicInspiration) {
          memberClassResources.bardicInspiration.current = memberClassResources.bardicInspiration.max;
        }
        
        await storage.updateSoloPartyMember(member.id, {
          currentHp: newMemberHp,
          hitDiceRemaining: memberHitDiceRemaining,
          spellSlots: memberSpellSlots,
          classResources: memberClassResources
        });
      }
      
      // Log the rest
      await storage.createSoloLog({
        sessionId: session.id,
        type: "short_rest",
        actor: character.name,
        payload: { hitDiceSpent: diceToSpend, healingRolls, totalHealing, abilitiesRecharged: classAbilities, partyHealed: partyHealedSR },
        result: diceToSpend > 0 
          ? `${character.name} takes a short rest, spending ${diceToSpend} hit dice to recover ${totalHealing} HP. (${newHp}/${maxHp})${partyHealedSR.length > 0 ? ` Party: ${partyHealedSR.join(', ')}.` : ''}`
          : `${character.name} takes a short rest. Short rest abilities recharged.${partyHealedSR.length > 0 ? ` Party: ${partyHealedSR.join(', ')}.` : ''}`
      });
      
      res.json({
        success: true,
        interrupted: false,
        message: diceToSpend > 0 
          ? `Short rest complete! Spent ${diceToSpend} hit dice, recovered ${totalHealing} HP.${partyHealedSR.length > 0 ? ` Party members also recovered.` : ''}`
          : `Short rest complete! Abilities recharged.${partyHealedSR.length > 0 ? ` Party members also recovered.` : ''}`,
        hitDiceSpent: diceToSpend,
        hitDiceRemaining,
        hitDiceMax: maxHitDice,
        hitDie,
        healingRolls,
        totalHealing,
        currentHp: newHp,
        maxHp,
        classResources: refreshedResources,
        abilitiesRecharged: classAbilities,
        partyHealed: partyHealedSR
      });
    } catch (error) {
      console.error("Short rest error:", error);
      res.status(500).json({ error: "Failed to complete short rest" });
    }
  });

  // Long Rest - Full HP, reset all abilities, regain half hit dice (PHB p. 186)
  app.post("/api/solo-sessions/:id/long-rest", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      
      const session = await storage.getSoloSession(req.params.id);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      
      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      // Check 5-minute cooldown (gameplay-friendly)
      const lastLongRestLR = session.lastLongRestAt;
      const nowLR = new Date();
      if (lastLongRestLR) {
        const minutesSinceLastRestLR = (nowLR.getTime() - new Date(lastLongRestLR).getTime()) / (1000 * 60);
        if (minutesSinceLastRestLR < 5) {
          const remainingMinutesLR = Math.ceil(5 - minutesSinceLastRestLR);
          res.status(400).json({ 
            error: `You must wait ${remainingMinutesLR} more minute${remainingMinutesLR !== 1 ? 's' : ''} before taking another long rest.` 
          });
          return;
        }
      }
      
      // Check for random encounter (15% chance during long rest)
      const encounterRoll = rollDice(1, 100);
      if (encounterRoll <= 15) {
        // Get the current map for this session
        const maps = await storage.getSoloMaps(session.id);
        const currentMap = maps.find(m => m.id === session.currentMapId) || maps[0];
        
        if (currentMap) {
          // Create a pending encounter so combat can start
          const encounter = await storage.createSoloEncounter({
            sessionId: session.id,
            mapId: currentMap.id,
            status: 'pending',
            name: 'Night Ambush',
            description: 'Hostile creatures attack while you slept!',
            monsters: [],
            initiativeOrder: [],
            currentTurnIndex: 0,
            round: 1,
            loot: [],
            experienceReward: 75
          });
          
          await storage.createSoloLog({
            sessionId: session.id,
            type: "rest_interrupted",
            actor: "system",
            payload: { restType: "long", encounterRoll, encounterId: encounter.id },
            result: "Your rest is interrupted! Hostile creatures approach in the night!"
          });
          
          res.json({
            success: false,
            interrupted: true,
            message: "Your long rest is interrupted by hostile creatures approaching in the night!",
            encounterRoll,
            encounterId: encounter.id
          });
          return;
        }
        
        // Fallback if no map found
        await storage.createSoloLog({
          sessionId: session.id,
          type: "rest_interrupted",
          actor: "system",
          payload: { restType: "long", encounterRoll },
          result: "Your rest is interrupted! Hostile creatures approach in the night!"
        });
        
        res.json({
          success: false,
          interrupted: true,
          message: "Your long rest is interrupted by hostile creatures approaching in the night!",
          encounterRoll
        });
        return;
      }
      
      const maxHp = session.maxHp || character.level * 8;
      const maxHitDice = character.level;
      
      // PHB: Regain at least 1 hit die, up to half your total (rounded down)
      const hitDiceToRegain = Math.max(1, Math.floor(maxHitDice / 2));
      const currentHitDice = session.hitDiceRemaining ?? 0;
      const newHitDice = Math.min(maxHitDice, currentHitDice + hitDiceToRegain);
      
      // Reset ALL class resources and spell slots
      const fullResources: ClassResources = {};
      const classLower = character.class.toLowerCase();
      
      // Set all class-specific resources to max
      switch (classLower) {
        case 'fighter':
          fullResources['second-wind'] = 1;
          fullResources['action-surge'] = character.level >= 17 ? 2 : character.level >= 2 ? 1 : 0;
          if (character.level >= 9) fullResources['indomitable'] = character.level >= 17 ? 3 : character.level >= 13 ? 2 : 1;
          break;
        case 'barbarian':
          fullResources['rage'] = Math.min(2 + Math.floor((character.level - 1) / 4), character.level >= 20 ? 999 : 6);
          break;
        case 'monk':
          fullResources['ki'] = character.level;
          break;
        case 'paladin':
          fullResources['lay-on-hands'] = character.level * 5;
          fullResources['divine-sense'] = 1 + Math.floor((character.cha - 10) / 2);
          if (character.level >= 3) fullResources['channel-divinity'] = character.level >= 18 ? 3 : character.level >= 6 ? 2 : 1;
          break;
        case 'cleric':
          fullResources['channel-divinity'] = character.level >= 18 ? 3 : character.level >= 6 ? 2 : character.level >= 2 ? 1 : 0;
          break;
        case 'druid':
          fullResources['wild-shape'] = 2;
          break;
        case 'bard':
          fullResources['bardic-inspiration'] = Math.max(1, Math.floor((character.cha - 10) / 2));
          break;
        case 'rogue':
          fullResources['sneak-attack'] = 999; // Unlimited uses
          break;
        case 'sorcerer':
          fullResources['sorcery-points'] = character.level;
          break;
        case 'warlock':
          // Warlock spell slots reset on short rest, but other features here
          fullResources['eldritch-invocations'] = 999;
          break;
        case 'wizard':
          fullResources['arcane-recovery'] = 1;
          break;
      }
      
      // Reset spell slots for spellcasters
      const spellSlotsByLevel: Record<string, Record<number, { max: number; used: number }>> = {
        'wizard': { 1: { max: 2, used: 0 }, 2: { max: 0, used: 0 } },
        'sorcerer': { 1: { max: 2, used: 0 }, 2: { max: 0, used: 0 } },
        'cleric': { 1: { max: 2, used: 0 }, 2: { max: 0, used: 0 } },
        'druid': { 1: { max: 2, used: 0 }, 2: { max: 0, used: 0 } },
        'bard': { 1: { max: 2, used: 0 }, 2: { max: 0, used: 0 } },
        'paladin': { 1: { max: character.level >= 2 ? 2 : 0, used: 0 } },
        'ranger': { 1: { max: character.level >= 2 ? 2 : 0, used: 0 } },
        'warlock': { 1: { max: 1, used: 0 } }
      };
      
      // Calculate proper spell slots based on level
      const casterLevel = classLower === 'paladin' || classLower === 'ranger' 
        ? Math.floor(character.level / 2) 
        : character.level;
      
      const fullSpellSlots: Record<number, { max: number; used: number }> = {};
      if (['wizard', 'sorcerer', 'cleric', 'druid', 'bard', 'warlock', 'paladin', 'ranger'].includes(classLower)) {
        // Simplified spell slot progression
        if (casterLevel >= 1) fullSpellSlots[1] = { max: Math.min(4, 1 + Math.floor(casterLevel / 2)), used: 0 };
        if (casterLevel >= 3) fullSpellSlots[2] = { max: Math.min(3, Math.floor((casterLevel - 1) / 2)), used: 0 };
        if (casterLevel >= 5) fullSpellSlots[3] = { max: Math.min(3, Math.floor((casterLevel - 3) / 2)), used: 0 };
        if (casterLevel >= 7) fullSpellSlots[4] = { max: Math.min(3, Math.floor((casterLevel - 5) / 2)), used: 0 };
        if (casterLevel >= 9) fullSpellSlots[5] = { max: Math.min(2, 1), used: 0 };
      }
      
      // Clear all conditions except permanent ones
      const permanentConditions = ['lycanthropy', 'vampirism'];
      const currentConditions = (session.conditions as string[]) || [];
      const remainingConditions = currentConditions.filter(c => permanentConditions.includes(c));
      
      // Also reset the character's spell slots (used during combat)
      const charSpells = (character.spells as any) || {};
      const resetSlotsMax: Record<string, number> = {};
      const resetSlotsUsed: Record<string, number> = {};
      
      // Convert fullSpellSlots to character spell format
      for (const [level, slotData] of Object.entries(fullSpellSlots)) {
        resetSlotsMax[level.toString()] = slotData.max;
        resetSlotsUsed[level.toString()] = 0; // Reset used to 0
      }
      
      const updatedSpells = {
        ...charSpells,
        slotsMax: resetSlotsMax,
        slotsUsed: resetSlotsUsed
      };
      
      // Update character's spell slots
      await storage.updateCharacter(character.id, userId, { spells: updatedSpells });
      
      // Update session
      await storage.updateSoloSession(session.id, userId, {
        currentHp: maxHp,
        hitDiceRemaining: newHitDice,
        hitDiceMax: maxHitDice,
        classResources: fullResources,
        spellSlots: fullSpellSlots,
        conditions: remainingConditions,
        lastLongRestAt: new Date() // Track for 5-minute cooldown
      });
      
      // Also heal NPC party members during long rest
      const partyMembersLR = await storage.getSoloPartyMembers(session.id);
      const partyHealedLR: string[] = [];
      
      for (const member of partyMembersLR) {
        const memberMaxHp = member.maxHp;
        const memberHitDiceMax = member.hitDiceMax || member.level;
        const diceRecovered = Math.max(1, Math.floor(memberHitDiceMax / 2));
        const newMemberHitDice = Math.min(memberHitDiceMax, (member.hitDiceRemaining || 0) + diceRecovered);
        
        // Reset all spell slots (except Warlock)
        let memberSpellSlots = (member.spellSlots as Record<string, { used: number; max: number }>) || {};
        const memberClassLower = member.npcClass.toLowerCase();
        if (memberClassLower !== 'warlock') {
          for (const level in memberSpellSlots) {
            memberSpellSlots[level].used = 0;
          }
        }
        
        // Reset all class resources
        let memberClassResources = (member.classResources as Record<string, any>) || {};
        for (const key of Object.keys(memberClassResources)) {
          if (memberClassResources[key] && typeof memberClassResources[key] === 'object' && 'current' in memberClassResources[key] && 'max' in memberClassResources[key]) {
            memberClassResources[key].current = memberClassResources[key].max;
          }
        }
        if (memberClassResources.layOnHandsPool !== undefined) {
          memberClassResources.layOnHandsPool = member.level * 5;
        }
        
        await storage.updateSoloPartyMember(member.id, {
          currentHp: memberMaxHp,
          hitDiceRemaining: newMemberHitDice,
          spellSlots: memberSpellSlots,
          classResources: memberClassResources
        });
        
        if (member.currentHp < memberMaxHp) {
          partyHealedLR.push(`${member.name} fully healed`);
        }
      }
      
      // Log the rest
      await storage.createSoloLog({
        sessionId: session.id,
        type: "long_rest",
        actor: character.name,
        payload: { hitDiceRegained: hitDiceToRegain, newHitDice, spellSlotsReset: true, partyHealed: partyHealedLR },
        result: `${character.name} completes a long rest. Fully healed to ${maxHp} HP. Regained ${hitDiceToRegain} hit dice (${newHitDice}/${maxHitDice}). All abilities and spell slots restored.${partyHealedLR.length > 0 ? ` Party members also recovered.` : ''}`
      });
      
      res.json({
        success: true,
        interrupted: false,
        message: `Long rest complete! Fully healed. Regained ${hitDiceToRegain} hit dice. All abilities restored.${partyHealedLR.length > 0 ? ` Party members: ${partyHealedLR.join(', ')}.` : ''}`,
        currentHp: maxHp,
        maxHp,
        hitDiceRemaining: newHitDice,
        hitDiceMax: maxHitDice,
        hitDiceRegained: hitDiceToRegain,
        classResources: fullResources,
        spellSlots: fullSpellSlots,
        conditionsCleared: currentConditions.filter(c => !permanentConditions.includes(c)),
        partyHealed: partyHealedLR
      });
    } catch (error) {
      console.error("Long rest error:", error);
      res.status(500).json({ error: "Failed to complete long rest" });
    }
  });

  // ========================================
  // CONSUMABLE ITEM USAGE (Potions, etc.)
  // ========================================

  // Use a consumable item (potions, scrolls, etc.) - works in combat and exploration
  app.post("/api/solo-sessions/:id/use-item", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { itemId, itemName, targetId } = req.body;
      
      const session = await storage.getSoloSession(req.params.id);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      
      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      // Find the item in inventory
      const inventory = (character.inventory as any[]) || [];
      const itemIndex = inventory.findIndex(item => 
        item.id === itemId || item.name?.toLowerCase() === itemName?.toLowerCase()
      );
      
      if (itemIndex === -1) {
        res.status(404).json({ error: "Item not found in inventory" });
        return;
      }
      
      const item = inventory[itemIndex];
      const itemNameLower = (item.name || '').toLowerCase();
      
      let effect: { type: string; value: number; roll?: number[]; modifier?: number } | null = null;
      let resultMessage = "";
      const maxHp = session.maxHp || character.level * 8;
      let newHp = session.currentHp || 0;
      
      // Determine item effect based on name/type
      if (itemNameLower.includes('potion of healing') || itemNameLower === 'healing potion') {
        // PHB Healing Potions
        let healDice = 2;
        let healDie = 4;
        let bonus = 2;
        
        if (itemNameLower.includes('greater')) {
          healDice = 4; healDie = 4; bonus = 4; // 4d4+4
        } else if (itemNameLower.includes('superior')) {
          healDice = 8; healDie = 4; bonus = 8; // 8d4+8
        } else if (itemNameLower.includes('supreme')) {
          healDice = 10; healDie = 4; bonus = 20; // 10d4+20
        }
        
        const rolls: number[] = [];
        for (let i = 0; i < healDice; i++) {
          rolls.push(rollDice(1, healDie));
        }
        const healing = rolls.reduce((a, b) => a + b, 0) + bonus;
        newHp = Math.min(maxHp, newHp + healing);
        
        effect = { type: 'healing', value: healing, roll: rolls, modifier: bonus };
        resultMessage = `${character.name} drinks a ${item.name} and recovers ${healing} HP! (${newHp}/${maxHp})`;
        
        await storage.updateSoloSession(session.id, userId, { currentHp: newHp });
      } 
      else if (itemNameLower.includes('antidote')) {
        // Remove poisoned condition
        const currentConditions = (session.conditions as string[]) || [];
        const newConditions = currentConditions.filter(c => c !== 'poisoned');
        
        if (currentConditions.includes('poisoned')) {
          effect = { type: 'cure_condition', value: 1 };
          resultMessage = `${character.name} drinks an antidote and is no longer poisoned!`;
          await storage.updateSoloSession(session.id, userId, { conditions: newConditions });
        } else {
          effect = { type: 'no_effect', value: 0 };
          resultMessage = `${character.name} drinks an antidote, but wasn't poisoned.`;
        }
      }
      else if (itemNameLower.includes('potion of climbing')) {
        effect = { type: 'buff', value: 60 }; // Duration in minutes
        resultMessage = `${character.name} drinks a Potion of Climbing and gains climbing speed for 1 hour!`;
      }
      else if (itemNameLower.includes('potion of invisibility')) {
        effect = { type: 'buff', value: 60 };
        resultMessage = `${character.name} drinks a Potion of Invisibility and becomes invisible for 1 hour!`;
      }
      else if (itemNameLower.includes('potion of speed')) {
        effect = { type: 'buff', value: 1 }; // 1 minute
        resultMessage = `${character.name} drinks a Potion of Speed and gains the effects of Haste for 1 minute!`;
      }
      else if (itemNameLower.includes('scroll')) {
        effect = { type: 'spell_scroll', value: 1 };
        resultMessage = `${character.name} reads and consumes a ${item.name}.`;
      }
      else {
        // Generic consumable
        effect = { type: 'consumed', value: 1 };
        resultMessage = `${character.name} uses ${item.name}.`;
      }
      
      // Remove item from inventory (decrease quantity or remove entirely)
      const updatedInventory = [...inventory];
      if (item.quantity && item.quantity > 1) {
        updatedInventory[itemIndex] = { ...item, quantity: item.quantity - 1 };
      } else {
        updatedInventory.splice(itemIndex, 1);
      }
      
      await storage.updateCharacter(character.id, userId, { inventory: updatedInventory });
      
      // Log the usage
      await storage.createSoloLog({
        sessionId: session.id,
        type: "item_use",
        actor: character.name,
        target: targetId || "self",
        payload: { itemName: item.name, effect },
        result: resultMessage
      });
      
      res.json({
        success: true,
        message: resultMessage,
        effect,
        currentHp: newHp,
        maxHp,
        itemRemaining: item.quantity ? item.quantity - 1 : 0,
        updatedInventory
      });
    } catch (error) {
      console.error("Use item error:", error);
      res.status(500).json({ error: "Failed to use item" });
    }
  });

  // ========================================
  // INVENTORY DROP/PICKUP MECHANICS
  // ========================================

  // Drop an item from inventory onto the current map tile
  app.post("/api/solo-sessions/:id/drop-item", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { itemId, itemName, quantity = 1 } = req.body;
      
      const session = await storage.getSoloSession(req.params.id);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      
      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      const map = session.currentMapId ? await storage.getSoloMap(session.currentMapId) : null;
      if (!map) {
        res.status(404).json({ error: "No active map" });
        return;
      }
      
      // Find item in inventory
      const inventory = (character.inventory as any[]) || [];
      const itemIndex = inventory.findIndex(item => 
        item.id === itemId || item.name?.toLowerCase() === itemName?.toLowerCase()
      );
      
      if (itemIndex === -1) {
        res.status(404).json({ error: "Item not found in inventory" });
        return;
      }
      
      const item = inventory[itemIndex];
      const dropQuantity = Math.min(quantity, item.quantity || 1);
      
      // Remove from inventory
      const updatedInventory = [...inventory];
      if (item.quantity && item.quantity > dropQuantity) {
        updatedInventory[itemIndex] = { ...item, quantity: item.quantity - dropQuantity };
      } else {
        updatedInventory.splice(itemIndex, 1);
      }
      
      await storage.updateCharacter(character.id, userId, { inventory: updatedInventory });
      
      // Add to map tile as dropped item
      const playerPos = map.playerPosition as { q: number; r: number };
      const layout = (map.layout as HexCell[]) || [];
      const tileIndex = layout.findIndex(h => h.q === playerPos.q && h.r === playerPos.r);
      
      if (tileIndex !== -1) {
        const tile = layout[tileIndex];
        const droppedItems = (tile as any).droppedItems || [];
        droppedItems.push({
          ...item,
          quantity: dropQuantity,
          droppedAt: new Date().toISOString()
        });
        
        const updatedLayout = [...layout];
        updatedLayout[tileIndex] = { ...tile, droppedItems } as any;
        
        await storage.updateSoloMap(map.id, { layout: updatedLayout });
      }
      
      // Log the drop
      await storage.createSoloLog({
        sessionId: session.id,
        type: "item_drop",
        actor: character.name,
        payload: { itemName: item.name, quantity: dropQuantity, position: playerPos },
        result: `${character.name} dropped ${dropQuantity}x ${item.name} on the ground.`
      });
      
      res.json({
        success: true,
        message: `Dropped ${dropQuantity}x ${item.name}`,
        updatedInventory,
        position: playerPos
      });
    } catch (error) {
      console.error("Drop item error:", error);
      res.status(500).json({ error: "Failed to drop item" });
    }
  });

  // Pick up items from current map tile
  app.post("/api/solo-sessions/:id/pickup-items", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { itemId, itemName, all = false } = req.body;
      
      const session = await storage.getSoloSession(req.params.id);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      
      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }
      
      const map = session.currentMapId ? await storage.getSoloMap(session.currentMapId) : null;
      if (!map) {
        res.status(404).json({ error: "No active map" });
        return;
      }
      
      const playerPos = map.playerPosition as { q: number; r: number };
      const layout = (map.layout as HexCell[]) || [];
      const tileIndex = layout.findIndex(h => h.q === playerPos.q && h.r === playerPos.r);
      
      if (tileIndex === -1) {
        res.status(404).json({ error: "Invalid player position" });
        return;
      }
      
      const tile = layout[tileIndex] as any;
      const droppedItems = tile.droppedItems || [];
      
      if (droppedItems.length === 0) {
        res.status(404).json({ error: "No items to pick up" });
        return;
      }
      
      const inventory = (character.inventory as any[]) || [];
      const updatedInventory = [...inventory];
      const pickedUpItems: any[] = [];
      let remainingDroppedItems = [...droppedItems];
      
      if (all) {
        // Pick up all items
        for (const droppedItem of droppedItems) {
          const existingIndex = updatedInventory.findIndex(i => 
            i.name?.toLowerCase() === droppedItem.name?.toLowerCase()
          );
          
          if (existingIndex !== -1) {
            updatedInventory[existingIndex] = {
              ...updatedInventory[existingIndex],
              quantity: (updatedInventory[existingIndex].quantity || 1) + (droppedItem.quantity || 1)
            };
          } else {
            updatedInventory.push({ ...droppedItem, droppedAt: undefined });
          }
          
          pickedUpItems.push(droppedItem);
        }
        remainingDroppedItems = [];
      } else {
        // Pick up specific item
        const itemIdx = droppedItems.findIndex((item: any) => 
          item.id === itemId || item.name?.toLowerCase() === itemName?.toLowerCase()
        );
        
        if (itemIdx === -1) {
          res.status(404).json({ error: "Specified item not found on ground" });
          return;
        }
        
        const droppedItem = droppedItems[itemIdx];
        const existingIndex = updatedInventory.findIndex(i => 
          i.name?.toLowerCase() === droppedItem.name?.toLowerCase()
        );
        
        if (existingIndex !== -1) {
          updatedInventory[existingIndex] = {
            ...updatedInventory[existingIndex],
            quantity: (updatedInventory[existingIndex].quantity || 1) + (droppedItem.quantity || 1)
          };
        } else {
          updatedInventory.push({ ...droppedItem, droppedAt: undefined });
        }
        
        pickedUpItems.push(droppedItem);
        remainingDroppedItems.splice(itemIdx, 1);
      }
      
      // Update character inventory
      await storage.updateCharacter(character.id, userId, { inventory: updatedInventory });
      
      // Update map tile
      const updatedLayout = [...layout];
      updatedLayout[tileIndex] = { ...tile, droppedItems: remainingDroppedItems };
      await storage.updateSoloMap(map.id, { layout: updatedLayout });
      
      // Log the pickup
      const itemNames = pickedUpItems.map(i => `${i.quantity || 1}x ${i.name}`).join(', ');
      await storage.createSoloLog({
        sessionId: session.id,
        type: "item_pickup",
        actor: character.name,
        payload: { items: pickedUpItems, position: playerPos },
        result: `${character.name} picked up ${itemNames}.`
      });
      
      res.json({
        success: true,
        message: `Picked up ${itemNames}`,
        pickedUpItems,
        updatedInventory,
        remainingOnGround: remainingDroppedItems
      });
    } catch (error) {
      console.error("Pickup items error:", error);
      res.status(500).json({ error: "Failed to pick up items" });
    }
  });

  // Get items on current tile (for UI display)
  app.get("/api/solo-sessions/:id/ground-items", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      
      const session = await storage.getSoloSession(req.params.id);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
      
      const map = session.currentMapId ? await storage.getSoloMap(session.currentMapId) : null;
      if (!map) {
        res.json({ items: [] });
        return;
      }
      
      const playerPos = map.playerPosition as { q: number; r: number };
      const layout = (map.layout as HexCell[]) || [];
      const tile = layout.find(h => h.q === playerPos.q && h.r === playerPos.r) as any;
      
      res.json({
        items: tile?.droppedItems || [],
        position: playerPos
      });
    } catch (error) {
      console.error("Get ground items error:", error);
      res.status(500).json({ error: "Failed to get ground items" });
    }
  });

  // Get/Update ability loadout
  app.get("/api/ability-loadouts/:characterId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const character = await storage.getCharacter(req.params.characterId);
      
      if (!character || character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const loadout = await storage.getOrCreateAbilityLoadout(req.params.characterId);
      res.json(loadout);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch loadout" });
    }
  });

  app.put("/api/ability-loadouts/:characterId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const character = await storage.getCharacter(req.params.characterId);
      
      if (!character || character.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const updated = await storage.updateAbilityLoadout(req.params.characterId, req.body.slots);
      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: "Failed to update loadout" });
    }
  });

  // Get solo session logs
  app.get("/api/solo-sessions/:id/logs", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const session = await storage.getSoloSession(req.params.id);
      
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const limit = parseInt(req.query.limit as string) || 50;
      const logs = await storage.getSoloLogs(session.id, limit);
      res.json(logs);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch logs" });
    }
  });

  // ========================================
  // NPC PARTY COMPANIONS (Solo Play)
  // ========================================

  // Get all party members for a session
  app.get("/api/solo-sessions/:sessionId/party", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const session = await storage.getSoloSession(req.params.sessionId);
      
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const partyMembers = await storage.getPartyMembersBySessionId(session.id);
      res.json(partyMembers);
    } catch (error) {
      console.error("Error fetching party members:", error);
      res.status(500).json({ error: "Failed to fetch party members" });
    }
  });

  // Add a new party member (recruit NPC companion)
  app.post("/api/solo-sessions/:sessionId/party", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { npcClass, level } = req.body;
      
      if (!npcClass) {
        res.status(400).json({ error: "NPC class is required" });
        return;
      }

      const session = await storage.getSoloSession(req.params.sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      // Check party size limit (max 3 companions)
      const currentCount = await storage.countPartyMembersBySessionId(session.id);
      if (currentCount >= 3) {
        res.status(400).json({ error: "Party is full (maximum 3 companions)" });
        return;
      }

      // Import NPC generation function
      const { generateNPCCompanion } = await import("@shared/npcCompanions");
      
      // Get character level if not specified
      const character = await storage.getCharacter(session.characterId);
      const npcLevel = level || character?.level || 1;
      
      const npcData = generateNPCCompanion(npcClass, npcLevel, session.id);
      const newMember = await storage.createPartyMember(npcData);

      // Log the recruitment
      await storage.createSoloLog({
        sessionId: session.id,
        type: 'narrative',
        actor: 'System',
        payload: { 
          message: `${newMember.name} the ${newMember.npcClass} has joined the party!`,
          npcId: newMember.id
        }
      });

      res.json(newMember);
    } catch (error) {
      console.error("Error recruiting party member:", error);
      res.status(500).json({ error: "Failed to recruit party member" });
    }
  });

  // Update a party member
  app.patch("/api/solo-sessions/:sessionId/party/:memberId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const session = await storage.getSoloSession(req.params.sessionId);
      
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const member = await storage.getPartyMember(req.params.memberId);
      if (!member || member.sessionId !== session.id) {
        res.status(404).json({ error: "Party member not found" });
        return;
      }

      const updated = await storage.updatePartyMember(req.params.memberId, req.body);
      res.json(updated);
    } catch (error) {
      console.error("Error updating party member:", error);
      res.status(500).json({ error: "Failed to update party member" });
    }
  });

  // Dismiss a party member
  app.delete("/api/solo-sessions/:sessionId/party/:memberId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const session = await storage.getSoloSession(req.params.sessionId);
      
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const member = await storage.getPartyMember(req.params.memberId);
      if (!member || member.sessionId !== session.id) {
        res.status(404).json({ error: "Party member not found" });
        return;
      }

      await storage.deletePartyMember(req.params.memberId);
      
      // Log the dismissal
      await storage.createSoloLog({
        sessionId: session.id,
        type: 'narrative',
        actor: 'System',
        payload: { message: `${member.name} the ${member.npcClass} has left the party.` }
      });

      res.json({ success: true });
    } catch (error) {
      console.error("Error dismissing party member:", error);
      res.status(500).json({ error: "Failed to dismiss party member" });
    }
  });

  // Get available NPC classes for recruitment
  app.get("/api/npc-classes", isAuthenticated, async (req: any, res) => {
    try {
      const { getAvailableNPCClasses, NPC_CLASS_TEMPLATES, getRoleDescription } = await import("@shared/npcCompanions");
      const classes = getAvailableNPCClasses();
      const classInfo = classes.map(className => {
        const template = NPC_CLASS_TEMPLATES[className];
        return {
          id: className,
          name: template.name,
          role: template.role,
          roleDescription: getRoleDescription(template.role),
          hitDie: template.hitDie,
          isSpellcaster: template.isSpellcaster,
          primaryAbility: template.primaryAbility
        };
      });
      res.json(classInfo);
    } catch (error) {
      console.error("Error fetching NPC classes:", error);
      res.status(500).json({ error: "Failed to fetch NPC classes" });
    }
  });

  // ========================================
  // AI DUNGEON MASTER CHAT (Solo Play)
  // ========================================

  // Get chat history for solo session
  app.get("/api/solo-sessions/:id/chat", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const session = await storage.getSoloSession(req.params.id);
      
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      // Get recent DM chat logs (type: 'dm_chat')
      const logs = await storage.getSoloLogs(session.id, 100);
      const chatLogs = logs.filter(log => log.type === 'dm_chat' || log.type === 'player_chat');
      res.json(chatLogs);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch chat history" });
    }
  });

  // Send message to AI Dungeon Master
  app.post("/api/solo-sessions/:id/chat", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { message } = req.body;
      
      if (!message?.trim()) {
        res.status(400).json({ error: "Message is required" });
        return;
      }

      const session = await storage.getSoloSession(req.params.id);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      const currentMap = session.currentMapId ? await storage.getSoloMap(session.currentMapId) : null;
      const narrativeState = session.narrativeState as any;
      
      // Log player message
      await storage.createSoloLog({
        sessionId: session.id,
        type: 'player_chat',
        actor: character.name,
        payload: { message: message.trim() }
      });

      // Get recent logs for context
      const recentLogs = await storage.getSoloLogs(session.id, 20);

      // Build AI context
      const systemPrompt = `You are an AI Dungeon Master for a D&D 5th Edition solo adventure.
      
Current Campaign: ${session.campaignName}
Campaign Description: ${session.campaignDescription}
Character: ${character.name}, Level ${character.level} ${character.race} ${character.class}
Current Location: ${currentMap?.name || 'Unknown'}
Map Environment: ${currentMap?.environment || 'dungeon'}
Current HP: ${session.currentHp}/${session.maxHp}

Recent Events:
${recentLogs.slice(0, 10).map(log => `- ${log.type}: ${JSON.stringify(log.payload)}`).join('\n')}

You are the Dungeon Master guiding this adventure. Respond to the player's messages with:
- Vivid descriptions of the environment and NPCs
- Narration of actions and their consequences  
- Information about the world when asked
- Hints and guidance when appropriate
- Dice roll requests when actions require checks

If the player wants to TRAVEL to a new location (like a city, dungeon, forest, etc.), include a special marker in your response: [TRAVEL_TO: location_name, environment_type] where environment_type is one of: dungeon, forest, cave, swamp, ruins, crypt, temple, desert, city, village, mountain, coast

Keep responses concise but immersive. Stay in character as the DM.`;

      // Call OpenAI
      const completion = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: message.trim() }
        ],
        max_tokens: 500,
        temperature: 0.8
      });

      const dmResponse = completion.choices[0]?.message?.content || "The DM ponders your words...";

      // Check for travel commands in response
      const travelMatch = dmResponse.match(/\[TRAVEL_TO:\s*([^,\]]+),\s*([^\]]+)\]/);
      let travelInfo = null;
      
      if (travelMatch) {
        const locationName = travelMatch[1].trim();
        const environmentType = travelMatch[2].trim().toLowerCase();
        travelInfo = { locationName, environmentType };
      }

      // Log DM response
      await storage.createSoloLog({
        sessionId: session.id,
        type: 'dm_chat',
        actor: 'DM',
        payload: { 
          message: dmResponse.replace(/\[TRAVEL_TO:[^\]]+\]/g, '').trim(),
          travelInfo 
        }
      });

      res.json({ 
        response: dmResponse.replace(/\[TRAVEL_TO:[^\]]+\]/g, '').trim(),
        travelInfo
      });
    } catch (error) {
      console.error("AI DM chat error:", error);
      res.status(500).json({ error: "Failed to get DM response" });
    }
  });

  // Travel to new location (regenerate map)
  app.post("/api/solo-sessions/:id/travel", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { locationName, environmentType } = req.body;
      
      if (!locationName) {
        res.status(400).json({ error: "Location name is required" });
        return;
      }

      const session = await storage.getSoloSession(req.params.id);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      // Generate new map for the location
      const environment = environmentType || deriveEnvironmentFromDescription(locationName, '');
      const mapTheme = environment === 'city' || environment === 'village' ? 'ruins' : 
                       environment === 'forest' ? 'forest' : 
                       environment === 'cave' ? 'cave' : 
                       environment === 'crypt' ? 'crypt' : 'dungeon';
      
      // Generate larger map (40x30) for new location
      const mapLayout = generateHexMap(40, 30, mapTheme);
      const startingPosition = { q: 1, r: 1 };
      
      // Generate zone exits for transitioning to other areas
      const zoneExits = generateZoneExits(40, 30, mapTheme);
      
      // Add zone exits to the map layout (mark hex as zone_exit)
      zoneExits.forEach(exit => {
        const exitHex = mapLayout.find(h => h.q === exit.q && h.r === exit.r);
        if (exitHex) {
          exitHex.contents = 'zone_exit';
          exitHex.walkable = true;
          exitHex.terrain = 'floor';
          exitHex.blocksVision = false;
        }
      });
      
      // Calculate vision for new map
      const charInventory = (character.inventory || []) as CharacterInventoryItem[];
      const charEquippedItems = charInventory.filter(item => item.equipped);
      const charEquipmentStats = calculateEquipmentStats(charEquippedItems);
      const charEquipmentDarkvision = charEquipmentStats.darkvision || 0;
      
      const darkEnvironments = ['dungeon', 'cave', 'crypt'];
      const startInDarkness = darkEnvironments.includes(environment);
      
      const visionRange = getVisionRangeInHexes(character.race, charEquipmentDarkvision, startInDarkness);
      const initialFogState = getHexesInVisionRangeWithBlocking(startingPosition.q, startingPosition.r, visionRange, mapLayout);

      // Create new map
      const newMap = await storage.createSoloMap({
        sessionId: session.id,
        name: locationName,
        description: `You have arrived at ${locationName}.`,
        environment: environment,
        width: 40,
        height: 30,
        layout: mapLayout,
        fogState: initialFogState,
        playerPosition: startingPosition,
        exits: zoneExits
      });

      // Update session with new map
      await storage.updateSoloSession(session.id, userId, { currentMapId: newMap.id });

      // Log the travel
      await storage.createSoloLog({
        sessionId: session.id,
        type: 'travel',
        actor: character.name,
        payload: { 
          destination: locationName, 
          environment: environment,
          message: `You travel to ${locationName}.`
        }
      });

      res.json({ 
        success: true,
        map: newMap,
        message: `You have arrived at ${locationName}.`
      });
    } catch (error) {
      console.error("Travel error:", error);
      res.status(500).json({ error: "Failed to travel" });
    }
  });

  // Complete mission objective and generate rewards
  app.post("/api/solo-sessions/:id/complete-objective", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const sessionId = req.params.id;

      const session = await storage.getSoloSession(sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const objective = session.objective as { type: string; description: string; completed: boolean } | null;
      if (!objective) {
        res.status(400).json({ error: "No objective to complete" });
        return;
      }

      if (objective.completed) {
        res.status(400).json({ error: "Objective already completed" });
        return;
      }

      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      // Generate random reward options (2-3 choices)
      const rewardOptions = generateMissionRewards(character.level);

      // Mark objective as completed
      const updatedObjective = { ...objective, completed: true };
      const completedCount = (session.objectivesCompleted || 0) + 1;
      await storage.updateSoloSession(sessionId, userId, { 
        objective: updatedObjective,
        objectivesCompleted: completedCount,
        status: 'completed'
      });

      // Calculate XP reward based on character level
      const xpReward = character.level * 100 + Math.floor(Math.random() * 50) + 50;

      // Log completion
      await storage.createSoloLog({
        sessionId,
        type: 'narrative',
        actor: 'DM',
        payload: { 
          message: `Congratulations! You have completed the objective: ${objective.description}`,
          xpReward,
          rewardOptions
        }
      });

      res.json({ 
        success: true,
        message: `Mission Complete: ${objective.description}`,
        xpReward,
        rewardOptions,
        objectivesCompleted: completedCount
      });
    } catch (error) {
      console.error("Complete objective error:", error);
      res.status(500).json({ error: "Failed to complete objective" });
    }
  });

  // Claim mission reward
  app.post("/api/solo-sessions/:id/claim-reward", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const sessionId = req.params.id;
      const { rewardIndex, xpReward } = req.body;

      const session = await storage.getSoloSession(sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      // Add XP
      if (xpReward && xpReward > 0) {
        await storage.addExperience(character.id, xpReward);
      }

      // Add reward item to inventory (if item reward was selected)
      // For now, just log the reward claim
      await storage.createSoloLog({
        sessionId,
        type: 'narrative',
        actor: character.name,
        payload: { 
          message: `Claimed reward and gained ${xpReward} XP!`,
          rewardIndex
        }
      });

      res.json({ 
        success: true,
        message: `Reward claimed! Gained ${xpReward} XP.`
      });
    } catch (error) {
      console.error("Claim reward error:", error);
      res.status(500).json({ error: "Failed to claim reward" });
    }
  });

  // ========================================
  // COMBAT SYSTEM ROUTES (PHB-Compliant)
  // ========================================

  // Start combat from a pending encounter
  app.post("/api/solo-sessions/:sessionId/encounters/:encounterId/start", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { sessionId, encounterId } = req.params;

      // Verify session ownership
      const session = await storage.getSoloSession(sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      // Get the encounter
      const encounter = await storage.getSoloEncounter(encounterId);
      if (!encounter || encounter.sessionId !== sessionId) {
        res.status(404).json({ error: "Encounter not found" });
        return;
      }

      if (encounter.status !== 'pending') {
        res.status(400).json({ error: "Encounter already started or completed" });
        return;
      }

      // Get character for stats
      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      // Get map theme from narrative state
      const narrativeState = session.narrativeState as any;
      const mapTheme = narrativeState?.mapTheme || 'dungeon';

      // Generate combat map (30x24 for tactical combat with room to maneuver - 50% larger than before)
      const combatMapWidth = 30;
      const combatMapHeight = 24;
      const combatMapLayout = generateCombatMap(combatMapWidth, combatMapHeight, mapTheme);

      // Get party members for this session BEFORE generating encounters (for CR calculation)
      const partyMembers = await storage.getPartyMembersBySessionId(sessionId);
      const activePartyMembers = partyMembers.filter(m => m.isActive && m.currentHp > 0);

      // Create combat map in database
      const combatMap = await storage.createSoloMap({
        sessionId,
        name: `Combat Arena - ${encounter.name}`,
        description: 'Tactical combat map',
        width: combatMapWidth,
        height: combatMapHeight,
        layout: combatMapLayout,
        fogState: combatMapLayout.map(c => ({ q: c.q, r: c.r })), // All visible in combat
        playerPosition: { q: 2, r: Math.floor(combatMapHeight / 2) },
        exits: []
      });

      // Generate monsters using AI-powered party-aware encounter scaling
      // This considers the full party (player + NPC companions) and map theme
      const monsterTypes = await getRandomMonstersForParty(character, activePartyMembers, mapTheme);
      const monsters = createMonsterInstances(monsterTypes, combatMapWidth, combatMapHeight);
      
      console.log(`Generated encounter for party of ${1 + activePartyMembers.length} (level ${character.level}): ${monsterTypes.join(', ')}`);


      // Roll initiative for all combatants
      const playerDexMod = getAbilityMod(character.dex);
      const playerInit = rollInitiative(playerDexMod);
      
      const initiativeOrder: InitiativeEntry[] = [
        {
          id: 'player',
          name: character.name,
          initiative: playerInit.total,
          isPlayer: true,
          dexMod: playerDexMod
        }
      ];

      // Roll initiative for NPC party members (allies)
      const npcPositions: Record<string, { q: number; r: number }> = {};
      activePartyMembers.forEach((npc, index) => {
        const npcDexMod = getAbilityMod(npc.dex);
        const npcInit = rollInitiative(npcDexMod);
        initiativeOrder.push({
          id: `npc-${npc.id}`,
          name: npc.name,
          initiative: npcInit.total,
          isPlayer: true, // NPCs fight on player's side
          dexMod: npcDexMod,
          isNpc: true,
          npcId: npc.id
        } as InitiativeEntry & { isNpc?: boolean; npcId?: string });
        
        // Position NPCs near player (left side of map, spread out vertically)
        npcPositions[npc.id] = {
          q: 1,
          r: Math.floor(combatMapHeight / 2) - 1 + index
        };
      });

      // Roll initiative for each monster
      monsters.forEach(monster => {
        const monsterDexMod = getAbilityMod(monster.dex);
        const monsterInit = rollInitiative(monsterDexMod);
        initiativeOrder.push({
          id: monster.id,
          name: monster.name,
          initiative: monsterInit.total,
          isPlayer: false,
          dexMod: monsterDexMod
        });
      });

      // Sort by initiative (highest first), use dex mod as tiebreaker
      initiativeOrder.sort((a, b) => {
        if (b.initiative !== a.initiative) return b.initiative - a.initiative;
        return b.dexMod - a.dexMod;
      });

      // Initialize combat state with turn tracking
      const playerSpeed = getPlayerSpeed(character);
      const npcPartyData = activePartyMembers.map(npc => ({ id: npc.id, speed: npc.speed }));
      const combatState = initializeCombatState('player', playerSpeed, monsters, npcPartyData);
      combatState.currentTurnId = initiativeOrder[0].id;
      
      // Transfer any persistent conditions from session to combat
      const sessionConditions = (session.conditions as string[]) || [];
      if (sessionConditions.length > 0) {
        combatState.playerConditions = sessionConditions.map(condId => ({
          id: condId as ConditionId,
          name: condId.charAt(0).toUpperCase() + condId.slice(1).replace(/_/g, ' '),
          source: 'Persistent Effect',
          duration: -1 // Conditions from exploration persist until removed
        }));
      }
      
      // Store NPC positions in combat state
      (combatState as any).npcPositions = npcPositions;
      (combatState as any).npcPartyMembers = activePartyMembers.map(npc => ({
        id: npc.id,
        name: npc.name,
        npcClass: npc.npcClass,
        role: npc.role,
        currentHp: npc.currentHp,
        maxHp: npc.maxHp,
        tempHp: npc.tempHp || 0,
        ac: npc.ac,
        speed: npc.speed,
        str: npc.str,
        dex: npc.dex,
        con: npc.con,
        int: npc.int,
        wis: npc.wis,
        cha: npc.cha,
        conditions: npc.conditions || [],
        equipment: npc.equipment || [],
        preparedSpells: npc.preparedSpells || [],
        knownCantrips: npc.knownCantrips || [],
        spellSlots: npc.spellSlots || {},
        classResources: npc.classResources || {}
      }));

      // Calculate XP reward (basic CR calculation)
      const totalXP = monsters.reduce((sum, m) => {
        const template = MONSTER_TEMPLATES[m.monsterId];
        const baseXP: Record<string, number> = {
          goblin: 50, skeleton: 50, orc: 100, zombie: 50,
          wolf: 50, giant_spider: 200, bandit: 25, cultist: 25
        };
        return sum + (baseXP[m.monsterId] || 50);
      }, 0);

      // Generate treasure loot based on monsters
      const treasureLoot = generateTreasure(monsters);

      // Update encounter with combat data
      await storage.updateSoloEncounter(encounterId, {
        status: 'active',
        combatMapId: combatMap.id,
        monsters: monsters,
        initiativeOrder: initiativeOrder,
        currentTurnIndex: 0,
        round: 1,
        combatState: combatState,
        playerPosition: { q: 2, r: Math.floor(combatMapHeight / 2) },
        experienceReward: totalXP,
        loot: treasureLoot
      });

      // Log combat start
      await storage.createSoloLog({
        sessionId,
        type: 'combat_start',
        actor: 'system',
        payload: {
          monsters: monsters.map(m => m.name),
          initiativeOrder: initiativeOrder.map(i => `${i.name}: ${i.initiative}`)
        }
      });

      // If monsters/NPCs go first, process their turns before giving control to player
      const monsterActions: any[] = [];
      const npcActionsInitial: any[] = [];
      let playerDamageTotal = 0;
      let currentIndex = 0;
      let round = 1;
      const playerPosition = { q: 2, r: Math.floor(combatMapHeight / 2) };

      // Process until we reach the actual player (id === 'player')
      while (initiativeOrder[currentIndex].id !== 'player') {
        const currentCombatant = initiativeOrder[currentIndex] as InitiativeEntry & { isNpc?: boolean; npcId?: string };
        const isNpcCompanion = currentCombatant.isNpc === true;
        
        if (isNpcCompanion) {
          const npcId = currentCombatant.npcId || currentCombatant.id.replace('npc-', '');
          const npcData = ((combatState as any).npcPartyMembers || []).find((n: any) => n.id === npcId);
          const npcPos = npcPositions[npcId];
          
          if (npcData && npcData.currentHp > 0 && npcPos) {
            try {
              const npcCombatState: NPCCombatState = {
                id: npcId,
                name: npcData.name,
                npcClass: npcData.npcClass,
                role: npcData.role,
                currentHp: npcData.currentHp,
                maxHp: npcData.maxHp,
                tempHp: npcData.tempHp || 0,
                ac: npcData.ac,
                speed: npcData.speed || 30,
                position: npcPos,
                str: npcData.str,
                dex: npcData.dex,
                con: npcData.con,
                int: npcData.int,
                wis: npcData.wis,
                cha: npcData.cha,
                conditions: npcData.conditions || [],
                equipment: npcData.equipment || [],
                preparedSpells: npcData.preparedSpells || [],
                knownCantrips: npcData.knownCantrips || [],
                spellSlots: npcData.spellSlots || {},
                classResources: npcData.classResources || {}
              };
              
              const npcPartyList = (combatState as any).npcPartyMembers || [];
              const playerAC = calculateAC(character);
              const context: CombatContext = {
                npc: npcCombatState,
                playerPosition,
                playerHp: session.currentHp || character.level * 8,
                playerMaxHp: session.maxHp || character.level * 8,
                playerAc: playerAC,
                allies: npcPartyList
                  .filter((n: any) => n.id !== npcId && n.currentHp > 0)
                  .map((n: any) => ({
                    id: n.id,
                    name: n.name,
                    position: npcPositions[n.id] || { q: 0, r: 0 },
                    hp: n.currentHp,
                    maxHp: n.maxHp
                  })),
                enemies: monsters.filter(m => m.currentHp > 0),
                mapLayout: (combatMap.layout as HexCell[]).map(h => ({
                  q: h.q,
                  r: h.r,
                  terrain: h.terrain,
                  isPassable: h.walkable
                }))
              };
              
              const decision = await decideNPCAction(context);
              
              // Get NPC turn state for movement constraints
              const npcTurnStateId = `npc-${npcId}`;
              const npcTurnState = combatState.turnStates?.[npcTurnStateId];
              
              const actionResult = executeNPCDecision(
                decision,
                npcData,
                npcPos,
                monsters,
                npcPositions,
                combatState,
                playerPosition,
                session.currentHp || 0,
                session.maxHp || 1,
                npcPartyList,
                combatMapWidth,
                combatMapHeight,
                npcTurnState
              );
              
              // Update NPC turn state after action
              if (combatState.turnStates && npcTurnState) {
                if (actionResult.movementUsed !== undefined && actionResult.movementUsed > 0) {
                  combatState.turnStates[npcTurnStateId].movementRemaining = Math.max(0, npcTurnState.movementRemaining - actionResult.movementUsed);
                }
                if (actionResult.actionUsed) {
                  combatState.turnStates[npcTurnStateId].actionUsed = true;
                }
              }
              
              npcActionsInitial.push({
                npcId: npcId,
                npcName: npcData.name,
                ...actionResult
              });
              
              if (actionResult.newPosition) {
                npcPositions[npcId] = actionResult.newPosition;
              }
              
              if (actionResult.targetId && actionResult.damage && actionResult.hit) {
                const targetMonster = monsters.find(m => m.id === actionResult.targetId);
                if (targetMonster) {
                  targetMonster.currentHp = Math.max(0, targetMonster.currentHp - actionResult.damage);
                }
              }
              
              // Process healing from NPC
              if (actionResult.healingDone && actionResult.healingTarget) {
                if (actionResult.healingTarget === 'player') {
                  const newHp = Math.min((session.maxHp || 1), (session.currentHp || 0) + actionResult.healingDone);
                  await storage.updateSoloSession(sessionId, session.userId, { currentHp: newHp });
                  session.currentHp = newHp;
                  
                  // Clear unconscious condition if healed from 0
                  if (combatState.playerConditions) {
                    combatState.playerConditions = combatState.playerConditions.filter((c: any) => c.id !== 'unconscious');
                  }
                  if (combatState.playerDeathSaves) {
                    combatState.playerDeathSaves = undefined;
                  }
                } else {
                  // Heal an NPC ally
                  const targetNpc = npcPartyList.find((n: any) => n.id === actionResult.healingTarget);
                  if (targetNpc) {
                    targetNpc.currentHp = Math.min(targetNpc.maxHp, targetNpc.currentHp + actionResult.healingDone);
                  }
                }
              }
              
              // Reset NPC's turn state for next round (if alive)
              if (npcData.currentHp > 0 && combatState.turnStates[npcTurnStateId]) {
                combatState.turnStates[npcTurnStateId].movementRemaining = npcData.speed || 30;
                combatState.turnStates[npcTurnStateId].actionUsed = false;
                combatState.turnStates[npcTurnStateId].bonusActionUsed = false;
                combatState.turnStates[npcTurnStateId].reactionUsed = false;
              }
            } catch (err) {
              console.error(`NPC ${npcData?.name} initial turn error:`, err);
              npcActionsInitial.push({
                npcId: npcId,
                npcName: npcData?.name || 'Unknown NPC',
                message: `${npcData?.name || 'NPC'} prepares for combat.`
              });
            }
          }
        } else {
          // Process monster turn
          const monster = monsters.find(m => m.id === currentCombatant.id);

          if (monster && monster.currentHp > 0) {
            // Build occupied hexes map for collision detection
            const occupiedHexes: Record<string, string> = {};
            // Add player position
            occupiedHexes[`${playerPosition.q},${playerPosition.r}`] = 'player';
            // Add all living monsters
            for (const m of monsters) {
              if (m.currentHp > 0) {
                occupiedHexes[`${m.position.q},${m.position.r}`] = m.id;
              }
            }
            // Add NPC positions
            const npcPartyList = (combatState as any).npcPartyMembers || [];
            for (const [npcId, pos] of Object.entries(npcPositions)) {
              const npcData = npcPartyList.find((n: any) => n.id === npcId);
              if (npcData && npcData.currentHp > 0 && pos) {
                occupiedHexes[`${(pos as any).q},${(pos as any).r}`] = npcId;
              }
            }
            
            // Format NPC party members for monster targeting
            const formattedNpcMembers = npcPartyList.filter((n: any) => n.currentHp > 0).map((n: any) => ({
              id: n.id,
              name: n.name,
              currentHp: n.currentHp,
              maxHp: n.maxHp,
              ac: n.ac
            }));
            
            const result = await executeMonsterTurn(
              monster,
              playerPosition,
              combatMap.layout as HexCell[],
              character,
              sessionId,
              monsters,
              formattedNpcMembers,
              npcPositions,
              occupiedHexes
            );

            monsterActions.push({
              monsterId: monster.id,
              monsterName: monster.name,
              ...result
            });

            // Apply damage to the appropriate target (player OR NPC)
            if (result.damage && result.hit) {
              if (result.targetType === 'npc' && result.targetId) {
                // Apply damage to NPC party member
                const npcTarget = npcPartyList.find((n: any) => n.id === result.targetId);
                if (npcTarget) {
                  npcTarget.currentHp = Math.max(0, npcTarget.currentHp - result.damage);
                }
              } else {
                // Apply damage to player (default)
                playerDamageTotal += result.damage;
              }
            }

            if (result.newPosition) {
              monster.position = result.newPosition;
            }

            if (result.fled) {
              monster.currentHp = 0;
              if (combatState.turnStates[monster.id]) {
                combatState.turnStates[monster.id].movementRemaining = 0;
                combatState.turnStates[monster.id].actionUsed = true;
                combatState.turnStates[monster.id].bonusActionUsed = true;
                combatState.turnStates[monster.id].reactionUsed = true;
              }
            } else {
              if (combatState.turnStates[monster.id]) {
                combatState.turnStates[monster.id].movementRemaining = monster.speed;
                combatState.turnStates[monster.id].actionUsed = false;
                combatState.turnStates[monster.id].bonusActionUsed = false;
                combatState.turnStates[monster.id].reactionUsed = false;
              }
            }
          }
        }

        currentIndex = (currentIndex + 1) % initiativeOrder.length;

        if (currentIndex === 0) {
          round++;
          combatState.round = round;
        }
      }
      
      // Update NPC positions after initial turns
      (combatState as any).npcPositions = npcPositions;

      // Apply damage to player if monsters attacked first
      let currentHp = session.currentHp || character.level * 8;
      if (playerDamageTotal > 0) {
        currentHp = Math.max(0, currentHp - playerDamageTotal);
        await storage.updateSoloSession(sessionId, userId, { currentHp });
      }

      // Set it to player's turn now
      combatState.currentTurnId = 'player';
      combatState.turnStates['player'] = {
        id: 'player',
        isPlayer: true,
        movementRemaining: playerSpeed,
        actionUsed: false,
        bonusActionUsed: false,
        reactionUsed: false
      };

      // Update encounter with processed monster turns
      await storage.updateSoloEncounter(encounterId, {
        currentTurnIndex: currentIndex,
        round: round,
        combatState: combatState,
        monsters: monsters
      });

      // Get the updated encounter
      const updatedEncounter = await storage.getSoloEncounter(encounterId);

      const npcMsgs = npcActionsInitial.map(a => a.message).join(' ');
      const monsterMsgs = monsterActions.map(a => a.message).join(' ');
      const startMessage = (npcActionsInitial.length > 0 || monsterActions.length > 0)
        ? `Combat begins! ${npcMsgs} ${monsterMsgs} Your turn!`.trim().replace(/\s+/g, ' ')
        : `Combat begins! Initiative order: ${initiativeOrder.map(i => `${i.name} (${i.initiative})`).join(', ')}`;

      res.json({
        encounter: updatedEncounter,
        combatMap,
        monsters,
        initiativeOrder,
        combatState,
        monsterActions,
        npcActions: npcActionsInitial,
        playerDamage: playerDamageTotal,
        currentHp,
        message: startMessage,
        npcPositions
      });
    } catch (error) {
      console.error("Start combat error:", error);
      res.status(500).json({ error: "Failed to start combat" });
    }
  });

  // Get current combat state
  app.get("/api/solo-sessions/:sessionId/combat", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { sessionId } = req.params;

      const session = await storage.getSoloSession(sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const encounter = await storage.getActiveEncounterBySessionId(sessionId);
      if (!encounter) {
        res.status(404).json({ error: "No active combat" });
        return;
      }

      const combatMap = encounter.combatMapId ? await storage.getSoloMap(encounter.combatMapId) : null;
      const character = await storage.getCharacter(session.characterId);

      res.json({
        encounter,
        combatMap,
        character,
        currentHp: session.currentHp,
        maxHp: session.maxHp
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch combat state" });
    }
  });

  // Player movement in combat
  app.post("/api/solo-sessions/:sessionId/combat/move", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { sessionId } = req.params;
      const { q, r } = req.body;

      const session = await storage.getSoloSession(sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const encounter = await storage.getActiveEncounterBySessionId(sessionId);
      if (!encounter) {
        res.status(404).json({ error: "No active combat" });
        return;
      }

      const combatState = encounter.combatState as CombatState;
      if (combatState.currentTurnId !== 'player') {
        res.status(400).json({ error: "Not your turn" });
        return;
      }

      const playerTurn = combatState.turnStates['player'];
      if (!playerTurn) {
        res.status(400).json({ error: "Combat state error" });
        return;
      }

      const currentPos = encounter.playerPosition as { q: number, r: number };
      const distance = hexDistance(currentPos, { q, r });
      const movementCost = distance * HEX_SIZE_FEET;

      if (movementCost > playerTurn.movementRemaining) {
        res.status(400).json({ 
          error: `Not enough movement. Need ${movementCost} ft, have ${playerTurn.movementRemaining} ft remaining.`
        });
        return;
      }

      // Check if target hex is walkable and not occupied
      const combatMap = await storage.getSoloMap(encounter.combatMapId!);
      if (!combatMap) {
        res.status(404).json({ error: "Combat map not found" });
        return;
      }

      const layout = combatMap.layout as HexCell[];
      const targetHex = layout.find(h => h.q === q && h.r === r);
      if (!targetHex || !targetHex.walkable) {
        res.status(400).json({ error: "Cannot move to that location" });
        return;
      }

      // Check for monster occupation
      const monsters = encounter.monsters as MonsterInstance[];
      const occupied = monsters.find(m => m.currentHp > 0 && m.position.q === q && m.position.r === r);
      if (occupied) {
        res.status(400).json({ error: "Hex is occupied by an enemy" });
        return;
      }

      // Update movement remaining
      playerTurn.movementRemaining -= movementCost;
      combatState.turnStates['player'] = playerTurn;

      // Update encounter with new position and combat state
      await storage.updateSoloEncounter(encounter.id, {
        playerPosition: { q, r },
        combatState: combatState
      });

      // Log movement
      await storage.createSoloLog({
        sessionId,
        type: 'movement',
        actor: 'player',
        payload: { from: currentPos, to: { q, r }, cost: movementCost }
      });

      res.json({
        newPosition: { q, r },
        movementRemaining: playerTurn.movementRemaining,
        message: `Moved ${movementCost} ft. ${playerTurn.movementRemaining} ft remaining.`
      });
    } catch (error) {
      console.error("Combat move error:", error);
      res.status(500).json({ error: "Failed to move" });
    }
  });

  // Player attack action in combat
  app.post("/api/solo-sessions/:sessionId/combat/attack", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { sessionId } = req.params;
      const { targetId, isRanged } = req.body;

      const session = await storage.getSoloSession(sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const encounter = await storage.getActiveEncounterBySessionId(sessionId);
      if (!encounter) {
        res.status(404).json({ error: "No active combat" });
        return;
      }

      const combatState = encounter.combatState as CombatState;
      if (combatState.currentTurnId !== 'player') {
        res.status(400).json({ error: "Not your turn" });
        return;
      }

      const playerTurn = combatState.turnStates['player'];
      if (playerTurn.actionUsed) {
        res.status(400).json({ error: "You have already used your action this turn" });
        return;
      }

      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      // Find target monster
      const monsters = encounter.monsters as MonsterInstance[];
      const target = monsters.find(m => m.id === targetId);
      if (!target || target.currentHp <= 0) {
        res.status(400).json({ error: "Invalid target" });
        return;
      }

      // Get equipped weapon info first to determine range capabilities
      const weapon = getEquippedWeapon(character);
      
      // Check range based on attack type and weapon capabilities
      const playerPos = encounter.playerPosition as { q: number, r: number };
      const distance = hexDistance(playerPos, target.position);
      const distanceInFeet = distance * HEX_SIZE_FEET;
      
      // Determine if this attack can be made at range
      // Ranged weapons (bows) and thrown weapons can attack beyond melee range
      const canAttackAtRange = weapon.isRanged || weapon.isThrown;
      
      // PHB-compliant default ranges:
      // - Thrown weapons without data: 20/60 (handaxe, javelin, dagger, dart, spear, trident)
      // - Ranged weapons without data: 80/320 (shortbow), 150/600 (longbow), 30/120 (light crossbow)
      // Use weapon data if available, otherwise reasonable defaults
      const thrownDefaultNormal = 20;
      const thrownDefaultLong = 60;
      const rangedDefaultNormal = 80;
      const rangedDefaultLong = 320;
      
      let weaponNormalRange = weapon.rangeNormal;
      let weaponLongRange = weapon.rangeLong;
      
      // Apply defaults based on weapon type if no data
      if (!weaponNormalRange && canAttackAtRange) {
        weaponNormalRange = weapon.isThrown ? thrownDefaultNormal : rangedDefaultNormal;
        weaponLongRange = weaponLongRange || (weapon.isThrown ? thrownDefaultLong : rangedDefaultLong);
      }
      if (!weaponLongRange && canAttackAtRange) {
        weaponLongRange = weapon.isThrown ? thrownDefaultLong : rangedDefaultLong;
      }
      
      // Melee attack validation - must be within 5ft if not a ranged/thrown attack
      if (!isRanged && distanceInFeet > 5) {
        res.status(400).json({ error: "Target is not in melee range (5 ft)" });
        return;
      }
      
      // Ranged attack validation - check weapon range
      if (isRanged) {
        // Can only make ranged attack if weapon supports it
        if (!canAttackAtRange) {
          res.status(400).json({ error: `${weapon.name} cannot be used for ranged attacks` });
          return;
        }
        if (distanceInFeet > (weaponLongRange || 60)) {
          res.status(400).json({ error: `Target is out of ${weapon.name} range (${Math.round(distanceInFeet)} ft, max ${weaponLongRange || 60} ft)` });
          return;
        }
      }

      // Check for cover from line-of-fire obstructions (use combat map, not exploration map)
      const combatMap = encounter.combatMapId ? await storage.getSoloMap(encounter.combatMapId) : null;
      const combatLayout = combatMap ? (combatMap.layout as HexCell[]) : [];
      
      // Calculate cover from intervening terrain AND target's hex (PHB p. 196)
      const targetCover = getCoverFromLineOfFire(
        playerPos.q, playerPos.r,
        target.position.q, target.position.r,
        combatLayout
      );
      
      // Full cover blocks targeting (PHB p. 196)
      if (targetCover === 'full') {
        res.status(400).json({ error: `${target.name} has full cover and cannot be targeted` });
        return;
      }
      
      // Calculate target AC with cover bonus (PHB p. 196)
      const coverBonus = targetCover === 'half' ? 2 : targetCover === 'threeQuarters' ? 5 : 0;
      const effectiveAC = target.ac + coverBonus;
      
      // Roll attack with advantage/disadvantage calculations
      const attackBonus = getPlayerAttackBonus(character);
      
      // PHB p. 173-174: Advantage/Disadvantage from conditions
      let hasAdvantage = false;
      let hasDisadvantage = false;
      let advantageSources: string[] = [];
      let disadvantageSources: string[] = [];
      
      // Check if player is hidden (grants advantage on attack against unaware targets)
      // PHB p. 177: Being hidden grants advantage as the target can't see you
      // In combat, we grant this as long as the player successfully hid earlier
      if (playerTurn.isHidden) {
        hasAdvantage = true;
        advantageSources.push('hidden');
      }
      
      // Check for reckless attack (grants advantage on melee)
      const playerConditions = combatState.playerConditions || [];
      const recklessCondition = playerConditions.find((c: any) => c.id === 'reckless_attack');
      if (recklessCondition && !isRanged) {
        hasAdvantage = true;
        advantageSources.push('reckless attack');
      }
      
      // PHB p. 292: Attacking a prone target - advantage on melee, disadvantage on ranged
      const targetConditions = target.conditions || [];
      const targetIsProne = target.isProne || targetConditions.some((c: any) => c?.id === 'prone');
      if (targetIsProne) {
        if (isRanged) {
          hasDisadvantage = true;
          disadvantageSources.push('target prone (ranged)');
        } else {
          hasAdvantage = true;
          advantageSources.push('target prone');
        }
      }
      
      // Ranged attack at long range = disadvantage (PHB p. 195)
      const weaponNormRange = weapon.rangeNormal || 30;
      if (isRanged && distanceInFeet > weaponNormRange) {
        hasDisadvantage = true;
        disadvantageSources.push('long range');
      }
      
      // Ranged attack in melee (hostile creature within 5ft that isn't the target) = disadvantage (PHB p. 195)
      // Only applies if there's an ENEMY within 5ft that is NOT the creature you're targeting
      if (isRanged) {
        const hasOtherEnemyNearby = monsters.some(m => {
          if (m.currentHp <= 0) return false;
          if (m.id === target.id) return false; // Exclude the current target
          const dist = hexDistance(playerPos.q, playerPos.r, m.position.q, m.position.r) * 5;
          return dist <= 5;
        });
        if (hasOtherEnemyNearby) {
          hasDisadvantage = true;
          disadvantageSources.push('hostile creature within 5 ft');
        }
      }
      
      // Prone ATTACKER = disadvantage on attacks (PHB p. 292)
      // Note: This is different from attacking a prone target
      if (playerConditions.find((c: any) => c.id === 'prone')) {
        hasDisadvantage = true;
        disadvantageSources.push('you are prone');
      }
      
      // Roll with advantage/disadvantage (if both, they cancel out)
      let attackRoll: number;
      let roll1 = rollDice(1, 20);
      let roll2 = rollDice(1, 20);
      let rollMode = 'normal';
      
      if (hasAdvantage && !hasDisadvantage) {
        attackRoll = Math.max(roll1, roll2);
        rollMode = 'advantage';
      } else if (hasDisadvantage && !hasAdvantage) {
        attackRoll = Math.min(roll1, roll2);
        rollMode = 'disadvantage';
      } else {
        attackRoll = roll1;
        rollMode = 'normal';
      }
      
      const attackTotal = attackRoll + attackBonus;

      const isCrit = attackRoll === 20;
      const isCritMiss = attackRoll === 1;
      const isHit = isCrit || (!isCritMiss && attackTotal >= effectiveAC);
      
      // Clear hidden status after attacking (PHB p. 177)
      if (playerTurn.isHidden) {
        playerTurn.isHidden = false;
      }

      const rolls: DiceRoll[] = [{
        dice: "1d20",
        rolls: rollMode !== 'normal' ? [roll1, roll2] : [attackRoll],
        modifier: attackBonus,
        total: attackTotal,
        type: "attack",
        criticalHit: isCrit,
        criticalMiss: isCritMiss
      }];

      let damageDealt = 0;
      let resultMessage = "";

      if (isHit) {
        // Roll damage using equipped weapon
        const damageDice = weapon.damageDice;
        let damageMod = getPlayerDamageModifier(character);
        
        // Check for rage damage bonus (only applies to melee attacks)
        // playerConditions already defined above during advantage calculation
        const rageCondition = playerConditions.find((c: any) => c.id === 'rage');
        let rageBonusDamage = 0;
        if (rageCondition && !isRanged) {
          // Rage adds +2 damage to melee attacks (+3 at level 9, +4 at level 16)
          rageBonusDamage = character.level >= 16 ? 4 : character.level >= 9 ? 3 : 2;
        }
        
        const damageResult = rollDamage(damageDice);
        const baseDamage = isCrit ? damageResult.total * 2 : damageResult.total;
        const totalDamageMod = damageMod + rageBonusDamage;
        damageDealt = Math.max(1, baseDamage + totalDamageMod); // Minimum 1 damage on hit

        rolls.push({
          dice: isCrit ? `2x${damageDice}` : damageDice,
          rolls: isCrit ? [...damageResult.rolls, ...damageResult.rolls] : damageResult.rolls,
          modifier: totalDamageMod,
          total: damageDealt,
          type: "damage",
          criticalHit: isCrit
        });

        // Apply damage to monster
        target.currentHp = Math.max(0, target.currentHp - damageDealt);

        // Detailed attack message with weapon info, cover, and advantage
        const critText = isCrit ? "CRITICAL HIT! " : "";
        const rageText = rageBonusDamage > 0 ? ` (RAGE +${rageBonusDamage})` : "";
        const coverText = coverBonus > 0 ? ` (${targetCover === 'threeQuarters' ? '3/4' : '1/2'} cover +${coverBonus})` : "";
        const advText = rollMode === 'advantage' ? ` (ADV: ${advantageSources.join(', ')})` : 
                        rollMode === 'disadvantage' ? ` (DISADV: ${disadvantageSources.join(', ')})` : '';
        const rollDisplay = rollMode !== 'normal' ? `[${roll1},${roll2}=>${attackRoll}]` : `[${attackRoll}]`;
        const attackBreakdown = `${rollDisplay}+${attackBonus}=${attackTotal} vs AC ${effectiveAC}${coverText}${advText}`;
        const damageBreakdown = isCrit 
          ? `[${damageResult.rolls.join('+')}]x2+${totalDamageMod}=${damageDealt} ${weapon.damageType}${rageText}`
          : `[${damageResult.rolls.join('+')}]+${totalDamageMod}=${damageDealt} ${weapon.damageType}${rageText}`;
        
        resultMessage = `${critText}${character.name} attacks ${target.name} with ${weapon.name}! ${attackBreakdown} - HIT! ${damageBreakdown} damage.`;

        if (target.currentHp <= 0) {
          resultMessage += ` ${target.name} is defeated!`;
        }
      } else {
        const missText = isCritMiss ? "CRITICAL MISS! " : "";
        const coverText = coverBonus > 0 ? ` (${targetCover === 'threeQuarters' ? '3/4' : '1/2'} cover +${coverBonus})` : "";
        const advText = rollMode === 'advantage' ? ` (ADV: ${advantageSources.join(', ')})` : 
                        rollMode === 'disadvantage' ? ` (DISADV: ${disadvantageSources.join(', ')})` : '';
        const rollDisplay = rollMode !== 'normal' ? `[${roll1},${roll2}=>${attackRoll}]` : `[${attackRoll}]`;
        const attackBreakdown = `${rollDisplay}+${attackBonus}=${attackTotal} vs AC ${effectiveAC}${coverText}${advText}`;
        resultMessage = `${missText}${character.name} attacks ${target.name} with ${weapon.name}. ${attackBreakdown} - MISS!`;
      }

      // Mark action as used
      playerTurn.actionUsed = true;
      combatState.turnStates['player'] = playerTurn;

      // Update encounter
      await storage.updateSoloEncounter(encounter.id, {
        monsters: monsters,
        combatState: combatState
      });

      // Log the attack
      await storage.createSoloLog({
        sessionId,
        type: 'attack',
        actor: character.name,
        target: target.name,
        payload: { rolls, damage: damageDealt, targetHpRemaining: target.currentHp },
        result: isHit ? 'hit' : 'miss'
      });

      // Check for victory
      const allDefeated = monsters.every(m => m.currentHp <= 0);
      let victoryData = null;
      if (allDefeated) {
        const xpReward = encounter.experienceReward || 0;
        
        // Get all characters in party for XP split (future multiplayer support)
        // For now, solo play awards full XP to the single character
        const partySize = 1; // Will be dynamic in multiplayer
        const xpPerCharacter = Math.floor(xpReward / partySize);
        
        // Award XP to character immediately
        let updatedCharacter = character;
        if (xpPerCharacter > 0) {
          updatedCharacter = await storage.addExperience(character.id, xpPerCharacter) || character;
        }
        
        // Calculate gold from loot (TreasureLoot structure)
        const treasureLoot = encounter.loot as TreasureLoot | null;
        const goldEarned = treasureLoot?.coins?.gold || 0;
        const silverEarned = treasureLoot?.coins?.silver || 0;
        const copperEarned = treasureLoot?.coins?.copper || 0;
        const magicItemsFound = treasureLoot?.items || [];
        
        // Actually add the loot to character's inventory
        const currentCoins = (character.coins as { cp: number; sp: number; ep: number; gp: number; pp: number }) || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
        const newCoins = {
          cp: (currentCoins.cp || 0) + copperEarned,
          sp: (currentCoins.sp || 0) + silverEarned,
          ep: currentCoins.ep || 0,
          gp: (currentCoins.gp || 0) + goldEarned,
          pp: currentCoins.pp || 0
        };
        
        // Add magic items to inventory
        const currentInventory = (character.inventory as any[]) || [];
        const newInventory = [...currentInventory];
        for (const item of magicItemsFound) {
          newInventory.push({
            id: `loot-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            name: item.name,
            type: item.type || 'wondrousItem',
            quantity: 1,
            weight: item.weight || 0,
            value: item.value || 0,
            description: item.description || '',
            rarity: item.rarity || 'common',
            magical: true,
            isConsumable: false
          });
        }
        
        // Update character with new coins and inventory
        await storage.updateCharacter(character.id, userId, { 
          coins: newCoins,
          inventory: newInventory
        });
        
        // Get defeated monsters summary
        const defeatedMonsters = monsters.map(m => ({
          name: m.name,
          cr: MONSTER_CR_XP[m.monsterId]?.cr || 0,
          xp: MONSTER_CR_XP[m.monsterId]?.xp || 0
        }));
        
        // Build comprehensive combat summary
        victoryData = {
          victory: true,
          combatSummary: {
            monstersDefeated: defeatedMonsters,
            totalMonsters: monsters.length,
            roundsElapsed: encounter.round || 1,
          },
          rewards: {
            totalXP: xpReward,
            xpPerCharacter: xpPerCharacter,
            partySize: partySize,
            coins: {
              gold: goldEarned,
              silver: silverEarned,
              copper: copperEarned
            },
            magicItems: magicItemsFound
          },
          characterProgress: {
            characterId: character.id,
            characterName: character.name,
            previousXP: character.experience || 0,
            xpAwarded: xpPerCharacter,
            newXP: updatedCharacter.experience || 0,
            currentLevel: updatedCharacter.level,
            xpToNextLevel: XP_THRESHOLDS[updatedCharacter.level]?.medium || 0
          }
        };
        
        // Set status to victory_pending - don't end combat yet, wait for player to acknowledge
        // This keeps the combat view open so the player can see the victory screen
        await storage.updateSoloEncounter(encounter.id, { status: 'victory_pending' });
        
        // Persist NPC party member HP to database after combat
        await persistNpcPartyMemberHp(combatState, storage);
        
        // Clear the monster_spawn marker from the exploration map
        const spawnPos = encounter.spawnPosition as { q: number; r: number } | null;
        if (spawnPos && encounter.mapId) {
          const explorationMap = await storage.getSoloMap(encounter.mapId);
          if (explorationMap) {
            const updatedLayout = (explorationMap.layout as HexCell[]).map(h => 
              h.q === spawnPos.q && h.r === spawnPos.r 
                ? { ...h, contents: undefined } 
                : h
            );
            await storage.updateSoloMap(encounter.mapId, { layout: updatedLayout });
          }
        }
        
        await storage.createSoloLog({
          sessionId,
          type: 'combat_end',
          actor: 'system',
          payload: { 
            victory: true, 
            xpTotal: xpReward,
            xpAwarded: xpPerCharacter,
            goldEarned,
            monstersDefeated: defeatedMonsters.length
          },
          result: 'victory'
        });
      }

      res.json({
        rolls,
        hit: isHit,
        damage: damageDealt,
        targetHp: target.currentHp,
        message: resultMessage,
        actionUsed: true,
        victory: victoryData,
        weaponInfo: {
          name: weapon.name,
          damageDice: weapon.damageDice,
          damageType: weapon.damageType,
          attackBonus,
          isRanged: isRanged || weapon.isRanged
        }
      });
    } catch (error) {
      console.error("Combat attack error:", error);
      res.status(500).json({ error: "Failed to process attack" });
    }
  });

  // Get combat summary for completed encounter
  app.get("/api/solo-sessions/:sessionId/encounters/:encounterId/summary", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { sessionId, encounterId } = req.params;

      const session = await storage.getSoloSession(sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const encounter = await storage.getSoloEncounter(encounterId);
      if (!encounter || encounter.sessionId !== sessionId) {
        res.status(404).json({ error: "Encounter not found" });
        return;
      }

      if (encounter.status !== 'completed') {
        res.status(400).json({ error: "Encounter is not completed" });
        return;
      }

      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      // Get monsters that were in the encounter
      const monsters = encounter.monsters as MonsterInstance[] || [];
      
      // Calculate XP and loot from stored data
      const xpReward = encounter.experienceReward || 0;
      const treasureLoot = encounter.loot as TreasureLoot | null;
      
      // Get defeated monsters summary
      const defeatedMonsters = monsters.map(m => ({
        name: m.name,
        cr: MONSTER_CR_XP[m.monsterId]?.cr || 0,
        xp: MONSTER_CR_XP[m.monsterId]?.xp || 0
      }));

      res.json({
        encounterId: encounter.id,
        encounterName: encounter.name,
        status: encounter.status,
        combatSummary: {
          monstersDefeated: defeatedMonsters,
          totalMonsters: monsters.length,
          roundsElapsed: encounter.round || 1,
        },
        rewards: {
          totalXP: xpReward,
          coins: {
            gold: treasureLoot?.coins?.gold || 0,
            silver: treasureLoot?.coins?.silver || 0,
            copper: treasureLoot?.coins?.copper || 0
          },
          magicItems: treasureLoot?.items || []
        },
        character: {
          id: character.id,
          name: character.name,
          currentXP: character.experience || 0,
          level: character.level,
          xpToNextLevel: XP_THRESHOLDS[character.level]?.medium || 0
        }
      });
    } catch (error) {
      console.error("Get combat summary error:", error);
      res.status(500).json({ error: "Failed to get combat summary" });
    }
  });

  // PHB Death Saving Throw (p. 197)
  app.post("/api/solo-sessions/:sessionId/combat/death-save", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { sessionId } = req.params;

      const session = await storage.getSoloSession(sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const encounter = await storage.getActiveEncounterBySessionId(sessionId);
      if (!encounter) {
        res.status(404).json({ error: "No active combat" });
        return;
      }

      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      // Check if player is at 0 HP
      if (session.currentHp !== 0) {
        res.status(400).json({ error: "You are not making death saves (HP is not 0)" });
        return;
      }

      const combatState = encounter.combatState as CombatState;
      
      // PHB: Death saves are made at the start of your turn (once per turn)
      if (combatState.currentTurnId !== 'player') {
        res.status(400).json({ error: "Death saves can only be rolled on your turn" });
        return;
      }
      
      // Check if death save already rolled this turn
      const playerTurn = combatState.turnStates['player'];
      if (playerTurn?.deathSaveRolledThisTurn) {
        res.status(400).json({ error: "You have already rolled your death save this turn" });
        return;
      }
      
      // Get or initialize death save state
      let deathSaves: DeathSaveState = combatState.playerDeathSaves || createInitialDeathSaveState();
      
      if (deathSaves.stable) {
        res.status(400).json({ error: "You are already stable" });
        return;
      }
      
      if (deathSaves.dead) {
        res.status(400).json({ error: "You have already died" });
        return;
      }

      // Roll the death save
      const { newState, roll, result, message } = rollDeathSave(deathSaves);
      
      // Mark death save as rolled this turn
      combatState.turnStates['player'].deathSaveRolledThisTurn = true;
      
      // Update combat state
      combatState.playerDeathSaves = newState;

      // Log the death save
      await storage.createSoloLog({
        sessionId,
        type: 'death_save',
        actor: character.name,
        payload: { 
          roll, 
          result,
          successes: newState.successes, 
          failures: newState.failures,
          stable: newState.stable,
          dead: newState.dead
        },
        result: result
      });

      // Handle revive (natural 20)
      let currentHp = session.currentHp;
      if (result === 'revived') {
        currentHp = 1;
        await storage.updateSoloSession(sessionId, userId, { currentHp: 1 });
        combatState.playerDeathSaves = undefined; // Clear death saves
        
        // Remove unconscious condition
        combatState.playerConditions = (combatState.playerConditions || []).filter(c => c.id !== 'unconscious');
      }

      // Handle death
      if (newState.dead) {
        await storage.updateSoloEncounter(encounter.id, { status: 'completed' });
        await storage.updateSoloSession(sessionId, userId, { status: 'failed' });
        
        await storage.createSoloLog({
          sessionId,
          type: 'combat_end',
          actor: 'system',
          payload: { victory: false, cause: 'death_saves_failed' },
          result: 'defeat'
        });
      }

      await storage.updateSoloEncounter(encounter.id, { combatState });

      const rolls: DiceRoll[] = [{
        dice: "1d20",
        rolls: [roll],
        modifier: 0,
        total: roll,
        type: "save" as const,
        criticalHit: roll === 20,
        criticalMiss: roll === 1
      }];

      res.json({
        roll,
        rolls,
        result,
        message,
        deathSaves: newState,
        currentHp,
        revived: result === 'revived',
        stabilized: newState.stable,
        dead: newState.dead
      });
    } catch (error) {
      console.error("Death save error:", error);
      res.status(500).json({ error: "Failed to roll death save" });
    }
  });

  // PHB Dash Action (p. 192) - Double movement for this turn
  app.post("/api/solo-sessions/:sessionId/combat/dash", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { sessionId } = req.params;

      const session = await storage.getSoloSession(sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const encounter = await storage.getActiveEncounterBySessionId(sessionId);
      if (!encounter) {
        res.status(404).json({ error: "No active combat" });
        return;
      }

      const combatState = encounter.combatState as CombatState;
      if (combatState.currentTurnId !== 'player') {
        res.status(400).json({ error: "Not your turn" });
        return;
      }

      const playerTurn = combatState.turnStates['player'];
      if (playerTurn.actionUsed) {
        res.status(400).json({ error: "You have already used your action this turn" });
        return;
      }

      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      // Dash grants additional movement equal to speed
      const speed = getPlayerSpeed(character);
      playerTurn.movementRemaining += speed;
      playerTurn.actionUsed = true;
      combatState.turnStates['player'] = playerTurn;

      await storage.updateSoloEncounter(encounter.id, { combatState });

      await storage.createSoloLog({
        sessionId,
        type: 'action',
        actor: character.name,
        payload: { action: 'Dash', extraMovement: speed, totalMovement: playerTurn.movementRemaining },
        result: 'success'
      });

      res.json({
        action: 'Dash',
        extraMovement: speed,
        movementRemaining: playerTurn.movementRemaining,
        message: `You dash! Gained ${speed} ft of movement. Total: ${playerTurn.movementRemaining} ft remaining.`
      });
    } catch (error) {
      console.error("Dash action error:", error);
      res.status(500).json({ error: "Failed to use Dash" });
    }
  });

  // PHB Disengage Action (p. 192) - No opportunity attacks this turn
  app.post("/api/solo-sessions/:sessionId/combat/disengage", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { sessionId } = req.params;

      const session = await storage.getSoloSession(sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const encounter = await storage.getActiveEncounterBySessionId(sessionId);
      if (!encounter) {
        res.status(404).json({ error: "No active combat" });
        return;
      }

      const combatState = encounter.combatState as CombatState;
      if (combatState.currentTurnId !== 'player') {
        res.status(400).json({ error: "Not your turn" });
        return;
      }

      const playerTurn = combatState.turnStates['player'];
      if (playerTurn.actionUsed) {
        res.status(400).json({ error: "You have already used your action this turn" });
        return;
      }

      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      // Disengage prevents opportunity attacks
      playerTurn.hasDisengaged = true;
      playerTurn.actionUsed = true;
      combatState.turnStates['player'] = playerTurn;

      await storage.updateSoloEncounter(encounter.id, { combatState });

      await storage.createSoloLog({
        sessionId,
        type: 'action',
        actor: character.name,
        payload: { action: 'Disengage' },
        result: 'success'
      });

      res.json({
        action: 'Disengage',
        message: 'You disengage! Your movement does not provoke opportunity attacks this turn.'
      });
    } catch (error) {
      console.error("Disengage action error:", error);
      res.status(500).json({ error: "Failed to use Disengage" });
    }
  });

  // PHB Dodge Action (p. 192) - Attacks against you have disadvantage
  app.post("/api/solo-sessions/:sessionId/combat/dodge", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { sessionId } = req.params;

      const session = await storage.getSoloSession(sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const encounter = await storage.getActiveEncounterBySessionId(sessionId);
      if (!encounter) {
        res.status(404).json({ error: "No active combat" });
        return;
      }

      const combatState = encounter.combatState as CombatState;
      if (combatState.currentTurnId !== 'player') {
        res.status(400).json({ error: "Not your turn" });
        return;
      }

      const playerTurn = combatState.turnStates['player'];
      if (playerTurn.actionUsed) {
        res.status(400).json({ error: "You have already used your action this turn" });
        return;
      }

      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      // Dodge gives disadvantage on attacks against you until your next turn
      playerTurn.hasDodged = true;
      playerTurn.actionUsed = true;
      combatState.turnStates['player'] = playerTurn;

      await storage.updateSoloEncounter(encounter.id, { combatState });

      await storage.createSoloLog({
        sessionId,
        type: 'action',
        actor: character.name,
        payload: { action: 'Dodge' },
        result: 'success'
      });

      res.json({
        action: 'Dodge',
        message: 'You take the Dodge action! Attacks against you have disadvantage until your next turn. You have advantage on DEX saving throws.'
      });
    } catch (error) {
      console.error("Dodge action error:", error);
      res.status(500).json({ error: "Failed to use Dodge" });
    }
  });

  // PHB Hide Action (p. 192) - Make a Stealth check to hide
  app.post("/api/solo-sessions/:sessionId/combat/hide", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { sessionId } = req.params;

      const session = await storage.getSoloSession(sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const encounter = await storage.getActiveEncounterBySessionId(sessionId);
      if (!encounter) {
        res.status(404).json({ error: "No active combat" });
        return;
      }

      const combatState = encounter.combatState as CombatState;
      if (combatState.currentTurnId !== 'player') {
        res.status(400).json({ error: "Not your turn" });
        return;
      }

      const playerTurn = combatState.turnStates['player'];
      if (playerTurn.actionUsed) {
        res.status(400).json({ error: "You have already used your action this turn" });
        return;
      }

      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      // Roll stealth check
      const dexMod = getAbilityMod(character.dex);
      const profBonus = getProficiencyBonus(character.level);
      const skills = character.skills as any || {};
      const stealthProficiency = skills.stealth?.proficient ? profBonus : 0;
      const stealthExpertise = skills.stealth?.expertise ? profBonus : 0;
      const stealthBonus = dexMod + stealthProficiency + stealthExpertise;
      
      const stealthRoll = Math.floor(Math.random() * 20) + 1;
      const stealthTotal = stealthRoll + stealthBonus;

      // Compare against enemy passive perception
      const monsters = encounter.monsters as MonsterInstance[];
      const lowestPerception = monsters
        .filter(m => m.currentHp > 0)
        .reduce((min, m) => {
          const wisModMonster = Math.floor((m.wis - 10) / 2);
          const passivePerception = 10 + wisModMonster;
          return Math.min(min, passivePerception);
        }, 99);

      const isHidden = stealthTotal >= lowestPerception;

      playerTurn.isHidden = isHidden;
      playerTurn.stealthRoll = stealthTotal;
      playerTurn.actionUsed = true;
      combatState.turnStates['player'] = playerTurn;

      await storage.updateSoloEncounter(encounter.id, { combatState });

      await storage.createSoloLog({
        sessionId,
        type: 'action',
        actor: character.name,
        payload: { 
          action: 'Hide', 
          stealthRoll, 
          stealthBonus, 
          stealthTotal,
          success: isHidden
        },
        result: isHidden ? 'success' : 'failure'
      });

      res.json({
        action: 'Hide',
        stealthRoll,
        stealthBonus,
        stealthTotal,
        success: isHidden,
        message: isHidden 
          ? `You successfully hide! (Stealth ${stealthTotal}) Attacks have advantage until you are found.`
          : `You fail to hide. (Stealth ${stealthTotal}) The enemies can still see you.`
      });
    } catch (error) {
      console.error("Hide action error:", error);
      res.status(500).json({ error: "Failed to use Hide" });
    }
  });

  // PHB Grapple (p. 195) - Special melee attack to restrain an enemy
  app.post("/api/solo-sessions/:sessionId/combat/grapple", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { sessionId } = req.params;
      const { targetId } = req.body;

      const session = await storage.getSoloSession(sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const encounter = await storage.getActiveEncounterBySessionId(sessionId);
      if (!encounter) {
        res.status(404).json({ error: "No active combat" });
        return;
      }

      const combatState = encounter.combatState as CombatState;
      if (combatState.currentTurnId !== 'player') {
        res.status(400).json({ error: "Not your turn" });
        return;
      }

      const playerTurn = combatState.turnStates['player'];
      if (playerTurn.actionUsed) {
        res.status(400).json({ error: "You have already used your action this turn" });
        return;
      }

      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      // Find target
      const monsters = encounter.monsters as MonsterInstance[];
      const target = monsters.find(m => m.id === targetId);
      if (!target || target.currentHp <= 0) {
        res.status(400).json({ error: "Invalid target" });
        return;
      }

      // Check range (grapple is melee, 5 ft)
      const playerPos = encounter.playerPosition as { q: number, r: number };
      const distance = hexDistance(playerPos, target.position);
      if (distance > 1) {
        res.status(400).json({ error: "Target must be within 5 ft for grapple" });
        return;
      }

      // Athletics contest
      const strMod = getAbilityMod(character.str);
      const profBonus = getProficiencyBonus(character.level);
      const skills = character.skills as any || {};
      const athleticsProficiency = skills.athletics?.proficient ? profBonus : 0;
      const playerAthleticsBonus = strMod + athleticsProficiency;

      // Monster uses higher of Athletics or Acrobatics
      const targetStrMod = Math.floor((target.str - 10) / 2);
      const targetDexMod = Math.floor((target.dex - 10) / 2);
      const targetAthleticsBonus = targetStrMod;
      const targetAcrobaticsBonus = targetDexMod;

      const result = resolveGrapple(
        playerAthleticsBonus, 
        targetAthleticsBonus, 
        targetAcrobaticsBonus,
        targetDexMod > targetStrMod ? 'acrobatics' : 'athletics'
      );

      // Apply grappled condition if successful
      if (result.success) {
        if (!target.conditions.includes('grappled')) {
          target.conditions.push('grappled');
        }
      }

      playerTurn.actionUsed = true;
      combatState.turnStates['player'] = playerTurn;

      await storage.updateSoloEncounter(encounter.id, { 
        combatState,
        monsters 
      });

      await storage.createSoloLog({
        sessionId,
        type: 'action',
        actor: character.name,
        target: target.name,
        payload: { 
          action: 'Grapple', 
          attackerRoll: result.attackerRoll,
          attackerTotal: result.attackerTotal,
          defenderRoll: result.defenderRoll,
          defenderTotal: result.defenderTotal,
          success: result.success
        },
        result: result.success ? 'success' : 'failure'
      });

      res.json({
        action: 'Grapple',
        success: result.success,
        attackerRoll: result.attackerRoll,
        attackerTotal: result.attackerTotal,
        defenderRoll: result.defenderRoll,
        defenderTotal: result.defenderTotal,
        message: result.success
          ? `You successfully grapple ${target.name}! Their speed is now 0. (${result.attackerTotal} vs ${result.defenderTotal})`
          : `${target.name} breaks free of your grapple attempt! (${result.attackerTotal} vs ${result.defenderTotal})`
      });
    } catch (error) {
      console.error("Grapple action error:", error);
      res.status(500).json({ error: "Failed to use Grapple" });
    }
  });

  // PHB Shove (p. 195) - Push enemy 5 ft or knock prone
  app.post("/api/solo-sessions/:sessionId/combat/shove", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { sessionId } = req.params;
      const { targetId, effect } = req.body; // effect: 'push' or 'prone'

      const session = await storage.getSoloSession(sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const encounter = await storage.getActiveEncounterBySessionId(sessionId);
      if (!encounter) {
        res.status(404).json({ error: "No active combat" });
        return;
      }

      const combatState = encounter.combatState as CombatState;
      if (combatState.currentTurnId !== 'player') {
        res.status(400).json({ error: "Not your turn" });
        return;
      }

      const playerTurn = combatState.turnStates['player'];
      if (playerTurn.actionUsed) {
        res.status(400).json({ error: "You have already used your action this turn" });
        return;
      }

      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      // Find target
      const monsters = encounter.monsters as MonsterInstance[];
      const target = monsters.find(m => m.id === targetId);
      if (!target || target.currentHp <= 0) {
        res.status(400).json({ error: "Invalid target" });
        return;
      }

      // Check range
      const playerPos = encounter.playerPosition as { q: number, r: number };
      const distance = hexDistance(playerPos, target.position);
      if (distance > 1) {
        res.status(400).json({ error: "Target must be within 5 ft for shove" });
        return;
      }

      // Athletics contest
      const strMod = getAbilityMod(character.str);
      const profBonus = getProficiencyBonus(character.level);
      const skills = character.skills as any || {};
      const athleticsProficiency = skills.athletics?.proficient ? profBonus : 0;
      const playerAthleticsBonus = strMod + athleticsProficiency;

      const targetStrMod = Math.floor((target.str - 10) / 2);
      const targetDexMod = Math.floor((target.dex - 10) / 2);
      const targetAthleticsBonus = targetStrMod;
      const targetAcrobaticsBonus = targetDexMod;

      const result = resolveShove(
        playerAthleticsBonus, 
        targetAthleticsBonus, 
        targetAcrobaticsBonus,
        targetDexMod > targetStrMod ? 'acrobatics' : 'athletics'
      );

      // Apply effect if successful
      const shoveEffect = effect === 'prone' ? 'prone' : 'push';
      if (result.success) {
        if (shoveEffect === 'prone') {
          if (!target.conditions.includes('prone')) {
            target.conditions.push('prone');
          }
        } else {
          // Push 5 ft away - simple implementation: move to adjacent hex away from player
          const dx = target.position.q - playerPos.q;
          const dr = target.position.r - playerPos.r;
          target.position.q += Math.sign(dx) || 0;
          target.position.r += Math.sign(dr) || 0;
        }
      }

      playerTurn.actionUsed = true;
      combatState.turnStates['player'] = playerTurn;

      await storage.updateSoloEncounter(encounter.id, { 
        combatState,
        monsters 
      });

      await storage.createSoloLog({
        sessionId,
        type: 'action',
        actor: character.name,
        target: target.name,
        payload: { 
          action: 'Shove', 
          effect: shoveEffect,
          attackerRoll: result.attackerRoll,
          attackerTotal: result.attackerTotal,
          defenderRoll: result.defenderRoll,
          defenderTotal: result.defenderTotal,
          success: result.success
        },
        result: result.success ? 'success' : 'failure'
      });

      const effectDescription = shoveEffect === 'prone' ? 'knocked prone' : 'pushed 5 ft';
      res.json({
        action: 'Shove',
        effect: shoveEffect,
        success: result.success,
        attackerRoll: result.attackerRoll,
        attackerTotal: result.attackerTotal,
        defenderRoll: result.defenderRoll,
        defenderTotal: result.defenderTotal,
        message: result.success
          ? `You successfully shove ${target.name}! They are ${effectDescription}. (${result.attackerTotal} vs ${result.defenderTotal})`
          : `${target.name} resists your shove attempt! (${result.attackerTotal} vs ${result.defenderTotal})`
      });
    } catch (error) {
      console.error("Shove action error:", error);
      res.status(500).json({ error: "Failed to use Shove" });
    }
  });

  // End player turn
  app.post("/api/solo-sessions/:sessionId/combat/end-turn", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { sessionId } = req.params;

      const session = await storage.getSoloSession(sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const encounter = await storage.getActiveEncounterBySessionId(sessionId);
      if (!encounter) {
        res.status(404).json({ error: "No active combat" });
        return;
      }

      const combatState = encounter.combatState as CombatState;
      if (combatState.currentTurnId !== 'player') {
        res.status(400).json({ error: "Not your turn" });
        return;
      }

      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      const combatMap = await storage.getSoloMap(encounter.combatMapId!);
      if (!combatMap) {
        res.status(404).json({ error: "Combat map not found" });
        return;
      }

      const initiativeOrder = encounter.initiativeOrder as InitiativeEntry[];
      let currentIndex = encounter.currentTurnIndex || 0;
      let round = encounter.round || 1;
      let monsters = encounter.monsters as MonsterInstance[];
      const playerPosition = encounter.playerPosition as { q: number, r: number };

      // Check for victory before processing turns (all monsters defeated)
      const allMonstersDefeated = monsters.every(m => m.currentHp <= 0);
      if (allMonstersDefeated) {
        // Award victory - but use victory_pending status to keep combat view open
        const xpReward = encounter.experienceReward || 0;
        const treasureLoot = encounter.loot as TreasureLoot | null;
        const goldEarned = treasureLoot?.coins?.gold || 0;
        
        await storage.addExperience(character.id, xpReward);
        
        // Clear unconscious condition if present (stabilized by combat ending)
        const playerConditions = combatState.playerConditions || [];
        const updatedConditions = playerConditions.filter((c: any) => c.id !== 'unconscious');
        combatState.playerConditions = updatedConditions;
        combatState.playerDeathSaves = undefined;
        
        // Set to victory_pending instead of completed - wait for player to acknowledge
        await storage.updateSoloEncounter(encounter.id, { 
          status: 'victory_pending',
          combatState: combatState
        });
        
        // Persist NPC party member HP to database after combat
        await persistNpcPartyMemberHp(combatState, storage);
        
        await storage.createSoloLog({
          sessionId,
          type: 'combat_end',
          actor: 'system',
          payload: { victory: true, xpTotal: xpReward, goldEarned },
          result: 'victory'
        });
        
        res.json({
          round,
          victory: {
            rewards: {
              totalXP: xpReward,
              xpPerCharacter: xpReward,
              coins: treasureLoot?.coins,
              magicItems: treasureLoot?.items || []
            }
          },
          message: `Victory! All enemies have been defeated. You earned ${xpReward} XP!`
        });
        return;
      }

      // Process all monster and NPC turns until it's the player's turn again
      const monsterActions: any[] = [];
      const npcActions: any[] = [];
      let playerDamageTotal = 0;

      // Get NPC party member data from combat state
      const npcPartyMembers = (combatState as any).npcPartyMembers || [];
      const npcPositions = (combatState as any).npcPositions || {};
      
      // Calculate combat map dimensions from layout
      const mapLayout = combatMap.layout as HexCell[];
      const mapQValues = mapLayout.map(c => c.q);
      const mapRValues = mapLayout.map(c => c.r);
      const combatMapWidth = mapQValues.length > 0 ? Math.max(...mapQValues) + 1 : 30;
      const combatMapHeight = mapRValues.length > 0 ? Math.max(...mapRValues) + 1 : 24;

      // Move to next combatant
      currentIndex = (currentIndex + 1) % initiativeOrder.length;

      // Safety limit to prevent infinite loops
      let turnProcessingLimit = initiativeOrder.length + 1;
      let turnsProcessed = 0;

      // Process until we reach the actual player (id === 'player')
      while (initiativeOrder[currentIndex]?.id !== 'player' && turnsProcessed < turnProcessingLimit) {
        turnsProcessed++;
        const currentCombatant = initiativeOrder[currentIndex] as InitiativeEntry & { isNpc?: boolean; npcId?: string };
        if (!currentCombatant) {
          currentIndex = (currentIndex + 1) % initiativeOrder.length;
          continue;
        }
        const isNpcCompanion = currentCombatant.isNpc === true;
        
        if (isNpcCompanion) {
          // Process NPC companion turn
          const npcId = currentCombatant.npcId || currentCombatant.id.replace('npc-', '');
          const npcData = npcPartyMembers.find((n: any) => n.id === npcId);
          const npcPosition = npcPositions[npcId];
          
          if (npcData && npcData.currentHp > 0 && npcPosition) {
            try {
              const npcCombatState: NPCCombatState = {
                id: npcId,
                name: npcData.name,
                npcClass: npcData.npcClass,
                role: npcData.role,
                currentHp: npcData.currentHp,
                maxHp: npcData.maxHp,
                tempHp: npcData.tempHp || 0,
                ac: npcData.ac,
                speed: npcData.speed || 30,
                position: npcPosition,
                str: npcData.str,
                dex: npcData.dex,
                con: npcData.con,
                int: npcData.int,
                wis: npcData.wis,
                cha: npcData.cha,
                conditions: npcData.conditions || [],
                equipment: npcData.equipment || [],
                preparedSpells: npcData.preparedSpells || [],
                knownCantrips: npcData.knownCantrips || [],
                spellSlots: npcData.spellSlots || {},
                classResources: npcData.classResources || {}
              };
              
              const playerAC = calculateAC(character);
              const context: CombatContext = {
                npc: npcCombatState,
                playerPosition,
                playerHp: session.currentHp || 1,
                playerMaxHp: session.maxHp || 1,
                playerAc: playerAC,
                allies: npcPartyMembers
                  .filter((n: any) => n.id !== npcId && n.currentHp > 0)
                  .map((n: any) => ({
                    id: n.id,
                    name: n.name,
                    position: npcPositions[n.id] || { q: 0, r: 0 },
                    hp: n.currentHp,
                    maxHp: n.maxHp
                  })),
                enemies: monsters.filter(m => m.currentHp > 0),
                mapLayout: (combatMap.layout as HexCell[]).map(h => ({
                  q: h.q,
                  r: h.r,
                  terrain: h.terrain,
                  isPassable: h.walkable
                }))
              };
              
              const decision = await decideNPCAction(context);
              
              // Get NPC turn state for movement constraints
              const npcTurnStateId = `npc-${npcId}`;
              const npcTurnState = combatState.turnStates?.[npcTurnStateId];
              
              const actionResult = executeNPCDecision(
                decision,
                npcData,
                npcPosition,
                monsters,
                npcPositions,
                combatState,
                playerPosition,
                session.currentHp || 0,
                session.maxHp || 1,
                npcPartyMembers,
                combatMapWidth,
                combatMapHeight,
                npcTurnState
              );
              
              // Update NPC turn state after action
              if (combatState.turnStates && npcTurnState) {
                if (actionResult.movementUsed !== undefined && actionResult.movementUsed > 0) {
                  combatState.turnStates[npcTurnStateId].movementRemaining = Math.max(0, npcTurnState.movementRemaining - actionResult.movementUsed);
                }
                if (actionResult.actionUsed) {
                  combatState.turnStates[npcTurnStateId].actionUsed = true;
                }
              }
              
              npcActions.push({
                npcId: npcId,
                npcName: npcData.name,
                ...actionResult
              });
              
              if (actionResult.newPosition) {
                npcPositions[npcId] = actionResult.newPosition;
              }
              
              if (actionResult.targetId && actionResult.damage && actionResult.hit) {
                const targetMonster = monsters.find(m => m.id === actionResult.targetId);
                if (targetMonster) {
                  targetMonster.currentHp = Math.max(0, targetMonster.currentHp - actionResult.damage);
                }
              }
              
              // Process healing from NPC
              if (actionResult.healingDone && actionResult.healingTarget) {
                if (actionResult.healingTarget === 'player') {
                  const newHp = Math.min((session.maxHp || 1), (session.currentHp || 0) + actionResult.healingDone);
                  await storage.updateSoloSession(sessionId, session.userId, { currentHp: newHp });
                  session.currentHp = newHp;
                  
                  // Clear unconscious condition if healed from 0
                  if (combatState.playerConditions) {
                    combatState.playerConditions = combatState.playerConditions.filter((c: any) => c.id !== 'unconscious');
                  }
                  if (combatState.playerDeathSaves) {
                    combatState.playerDeathSaves = undefined;
                  }
                } else {
                  // Heal an NPC ally
                  const targetNpc = npcPartyMembers.find((n: any) => n.id === actionResult.healingTarget);
                  if (targetNpc) {
                    targetNpc.currentHp = Math.min(targetNpc.maxHp, targetNpc.currentHp + actionResult.healingDone);
                  }
                }
              }
              
              await storage.createSoloLog({
                sessionId,
                type: 'combat',
                actor: npcData.name,
                payload: { action: decision.actionType, target: decision.targetId, damage: actionResult.damage, healingDone: actionResult.healingDone },
                result: actionResult.message
              });
              
              // Reset NPC's turn state for next round (if alive)
              if (npcData.currentHp > 0 && combatState.turnStates[npcTurnStateId]) {
                combatState.turnStates[npcTurnStateId].movementRemaining = npcData.speed || 30;
                combatState.turnStates[npcTurnStateId].actionUsed = false;
                combatState.turnStates[npcTurnStateId].bonusActionUsed = false;
                combatState.turnStates[npcTurnStateId].reactionUsed = false;
              }
            } catch (err) {
              console.error(`NPC ${npcData?.name} turn error:`, err);
              npcActions.push({
                npcId: npcId,
                npcName: npcData?.name || 'Unknown NPC',
                message: `${npcData?.name || 'NPC'} takes a defensive stance.`
              });
            }
          }
        } else {
          // Process monster turn
          const monster = monsters.find(m => m.id === currentCombatant.id);

          if (monster && monster.currentHp > 0) {
            // Build occupied hexes map for collision detection
            const occupiedHexes: Record<string, string> = {};
            // Add player position
            occupiedHexes[`${playerPosition.q},${playerPosition.r}`] = 'player';
            // Add all living monsters
            for (const m of monsters) {
              if (m.currentHp > 0) {
                occupiedHexes[`${m.position.q},${m.position.r}`] = m.id;
              }
            }
            // Add NPC positions
            for (const [npcId, pos] of Object.entries(npcPositions)) {
              const npcData = npcPartyMembers.find((n: any) => n.id === npcId);
              if (npcData && npcData.currentHp > 0 && pos) {
                occupiedHexes[`${(pos as any).q},${(pos as any).r}`] = npcId;
              }
            }
            
            // Format NPC party members for monster targeting
            const formattedNpcMembers = npcPartyMembers.filter((n: any) => n.currentHp > 0).map((n: any) => ({
              id: n.id,
              name: n.name,
              currentHp: n.currentHp,
              maxHp: n.maxHp,
              ac: n.ac
            }));
            
            // Execute monster turn with AI-powered tactics (now targets both player AND NPCs)
            const result = await executeMonsterTurn(
              monster,
              playerPosition,
              combatMap.layout as HexCell[],
              character,
              sessionId,
              monsters,
              formattedNpcMembers,
              npcPositions,
              occupiedHexes
            );

            monsterActions.push({
              monsterId: monster.id,
              monsterName: monster.name,
              ...result
            });

            // Apply damage to the appropriate target (player OR NPC)
            if (result.damage && result.hit) {
              if (result.targetType === 'npc' && result.targetId) {
                // Apply damage to NPC party member
                const npcTarget = npcPartyMembers.find((n: any) => n.id === result.targetId);
                if (npcTarget) {
                  npcTarget.currentHp = Math.max(0, npcTarget.currentHp - result.damage);
                }
              } else {
                // Apply damage to player (default)
                playerDamageTotal += result.damage;
              }
            }

            // Handle fled monsters - remove from combat
            if (result.fled) {
              monster.currentHp = 0; // Mark as effectively removed
              if (combatState.turnStates[monster.id]) {
                combatState.turnStates[monster.id].movementRemaining = 0;
                combatState.turnStates[monster.id].actionUsed = true;
                combatState.turnStates[monster.id].bonusActionUsed = true;
                combatState.turnStates[monster.id].reactionUsed = true;
              }
            } else {
              // Reset monster's turn state for next round
              if (combatState.turnStates[monster.id]) {
                combatState.turnStates[monster.id].movementRemaining = monster.speed;
                combatState.turnStates[monster.id].actionUsed = false;
                combatState.turnStates[monster.id].bonusActionUsed = false;
                combatState.turnStates[monster.id].reactionUsed = false;
              }
            }
            
            // Decrement monster condition durations at end of their turn
            if (combatState.monsterConditions && combatState.monsterConditions[monster.id]) {
              const monsterConditions = combatState.monsterConditions[monster.id];
              combatState.monsterConditions[monster.id] = monsterConditions.filter((c: any) => {
                c.duration--;
                if (c.duration <= 0) {
                  // Remove expired condition from monster's conditions array
                  if (monster.conditions) {
                    monster.conditions = monster.conditions.filter(cond => cond !== c.condition);
                  }
                  return false; // Remove from monsterConditions
                }
                return true; // Keep active conditions
              });
            }
          }
        }

        // Move to next combatant
        currentIndex = (currentIndex + 1) % initiativeOrder.length;

        // Check if we've looped back to start (new round)
        if (currentIndex === 0) {
          round++;
          combatState.round = round;
        }
      }
      
      // Update NPC positions in combat state
      (combatState as any).npcPositions = npcPositions;

      // Apply damage to player (PHB death save system)
      let currentHp = session.currentHp || 0;
      let deathSaveInfo: { 
        isDown: boolean; 
        requiresDeathSave: boolean; 
        dead?: boolean; 
        instantDeath?: boolean;
        autoFailure?: boolean;
      } | null = null;
      
      // Check for rage resistance (half physical damage)
      const playerConditions = combatState.playerConditions || [];
      const rageCondition = playerConditions.find((c: any) => c.id === 'rage' && c.resistances);
      let damageReduction = 0;
      if (rageCondition && playerDamageTotal > 0) {
        // Rage grants resistance to bludgeoning, piercing, slashing
        // For simplicity, assume all monster physical damage is halved while raging
        damageReduction = Math.floor(playerDamageTotal / 2);
        playerDamageTotal = Math.ceil(playerDamageTotal / 2);
      }
      
      if (playerDamageTotal > 0) {
        const wasDown = currentHp === 0;
        
        // Check for instant death (massive damage)
        const maxHp = session.maxHp || 1;
        if (!wasDown && playerDamageTotal >= currentHp + maxHp) {
          // Instant death - damage equals or exceeds max HP + current HP
          deathSaveInfo = { isDown: true, requiresDeathSave: false, dead: true, instantDeath: true };
          currentHp = 0;
          
          await storage.updateSoloSession(sessionId, userId, { currentHp: 0, status: 'failed' });
          await storage.updateSoloEncounter(encounter.id, { status: 'completed' });
          
          await storage.createSoloLog({
            sessionId,
            type: 'combat_end',
            actor: 'system',
            payload: { victory: false, cause: 'instant_death_massive_damage' },
            result: 'defeat'
          });
        } else if (wasDown) {
          // Already at 0 HP - taking damage causes automatic death save failure
          let deathSaves: DeathSaveState = combatState.playerDeathSaves || createInitialDeathSaveState();
          deathSaves.failures = Math.min(3, deathSaves.failures + 1);
          
          if (deathSaves.failures >= 3) {
            deathSaves.dead = true;
            deathSaveInfo = { isDown: true, requiresDeathSave: false, dead: true, autoFailure: true };
            
            await storage.updateSoloSession(sessionId, userId, { status: 'failed' });
            await storage.updateSoloEncounter(encounter.id, { status: 'completed' });
            
            await storage.createSoloLog({
              sessionId,
              type: 'combat_end',
              actor: 'system',
              payload: { victory: false, cause: 'death_saves_failed_from_damage' },
              result: 'defeat'
            });
          } else {
            deathSaveInfo = { isDown: true, requiresDeathSave: true, autoFailure: true };
            combatState.playerDeathSaves = deathSaves;
          }
          
          await storage.createSoloLog({
            sessionId,
            type: 'death_save',
            actor: character.name,
            payload: { 
              autoFailure: true, 
              reason: 'damage_while_unconscious',
              failures: deathSaves.failures,
              dead: deathSaves.dead
            },
            result: 'failure'
          });
        } else {
          // Normal damage reduction
          currentHp = Math.max(0, currentHp - playerDamageTotal);
          await storage.updateSoloSession(sessionId, userId, { currentHp });
          
          // Player just dropped to 0 HP - start death saves
          if (currentHp === 0) {
            const initialDeathSaves = createInitialDeathSaveState();
            combatState.playerDeathSaves = initialDeathSaves;
            
            // Add unconscious condition
            combatState.playerConditions = combatState.playerConditions || [];
            if (!combatState.playerConditions.find(c => c.id === 'unconscious')) {
              combatState.playerConditions.push({
                id: 'unconscious' as ConditionId,
                name: 'Unconscious',
                source: 'Dropped to 0 HP',
                duration: -1
              });
            }
            
            deathSaveInfo = { isDown: true, requiresDeathSave: true };
            
            await storage.createSoloLog({
              sessionId,
              type: 'status',
              actor: character.name,
              payload: { status: 'unconscious', reason: 'dropped_to_0_hp' },
              result: 'unconscious'
            });
          }
        }
      }

      // Reset player's turn state for new turn
      const playerSpeed = getPlayerSpeed(character);
      
      // Check if player is unconscious - they can only roll death saves
      const isUnconscious = (combatState.playerConditions || []).some(
        (c: any) => c.id === 'unconscious'
      );
      
      combatState.turnStates['player'] = {
        id: 'player',
        isPlayer: true,
        movementRemaining: isUnconscious ? 0 : playerSpeed, // No movement when unconscious
        actionUsed: isUnconscious, // Can't take actions when unconscious
        bonusActionUsed: isUnconscious, // Can't take bonus actions when unconscious
        reactionUsed: false,
        deathSaveRolledThisTurn: false // Reset death save flag for new turn
      };
      combatState.currentTurnId = 'player';

      // Update encounter
      await storage.updateSoloEncounter(encounter.id, {
        currentTurnIndex: currentIndex,
        round: round,
        combatState: combatState,
        monsters: monsters
      });

      // Build response based on state
      let defeatData = null;
      const rageResistText = damageReduction > 0 ? ` (Rage resisted ${damageReduction})` : '';
      let message = `Round ${round} - Your turn! You took ${playerDamageTotal} damage${rageResistText}. HP: ${currentHp}/${session.maxHp}`;
      
      if (deathSaveInfo?.dead) {
        if (deathSaveInfo.instantDeath) {
          defeatData = { message: "Massive damage! You have been slain instantly." };
          message = "Instant death from massive damage!";
        } else {
          defeatData = { message: "You have succumbed to your wounds..." };
          message = "You have died from accumulated wounds...";
        }
      } else if (deathSaveInfo?.isDown) {
        message = deathSaveInfo.autoFailure
          ? `Round ${round} - You are unconscious and took ${playerDamageTotal} damage (automatic death save failure)! You must roll death saves.`
          : `Round ${round} - You have fallen unconscious! Roll a death save to survive.`;
      }

      res.json({
        round,
        monsterActions,
        npcActions,
        playerDamageTaken: playerDamageTotal,
        currentHp,
        maxHp: session.maxHp,
        deathSaves: combatState.playerDeathSaves,
        deathSaveInfo,
        defeat: defeatData,
        message,
        npcPositions: (combatState as any).npcPositions || {},
        npcPartyMembers: (combatState as any).npcPartyMembers || []
      });
    } catch (error: any) {
      console.error("End turn error:", error);
      console.error("End turn error stack:", error?.stack);
      res.status(500).json({ error: "Failed to end turn", details: error?.message });
    }
  });

  // Flee from combat
  app.post("/api/solo-sessions/:sessionId/combat/flee", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { sessionId } = req.params;

      const session = await storage.getSoloSession(sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      const encounter = await storage.getActiveEncounterBySessionId(sessionId);
      if (!encounter) {
        res.status(404).json({ error: "No active combat" });
        return;
      }

      // Dexterity check to flee (DC 10)
      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      const dexMod = getAbilityMod(character.dex);
      const fleeRoll = rollDice(1, 20);
      const fleeTotal = fleeRoll + dexMod;
      const dc = 10;

      if (fleeTotal >= dc) {
        // Successful flee
        await storage.updateSoloEncounter(encounter.id, { status: 'fled' });
        
        await storage.createSoloLog({
          sessionId,
          type: 'combat_end',
          actor: character.name,
          payload: { roll: fleeRoll, total: fleeTotal, dc },
          result: 'fled'
        });

        res.json({
          success: true,
          roll: fleeRoll,
          total: fleeTotal,
          dc,
          message: `You successfully flee from combat! (Rolled ${fleeTotal} vs DC ${dc})`
        });
      } else {
        // Failed flee - lose your action
        const combatState = encounter.combatState as CombatState;
        if (combatState.turnStates['player']) {
          combatState.turnStates['player'].actionUsed = true;
          await storage.updateSoloEncounter(encounter.id, { combatState });
        }

        await storage.createSoloLog({
          sessionId,
          type: 'flee_attempt',
          actor: character.name,
          payload: { roll: fleeRoll, total: fleeTotal, dc },
          result: 'failed'
        });

        res.json({
          success: false,
          roll: fleeRoll,
          total: fleeTotal,
          dc,
          message: `Failed to flee! (Rolled ${fleeTotal} vs DC ${dc}) You lose your action this turn.`
        });
      }
    } catch (error) {
      console.error("Flee error:", error);
      res.status(500).json({ error: "Failed to process flee attempt" });
    }
  });

  // Acknowledge victory and finalize combat - called when player clicks "Continue Adventure"
  app.post("/api/solo-sessions/:sessionId/combat/acknowledge-victory", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { sessionId } = req.params;

      const session = await storage.getSoloSession(sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      // Find the victory_pending encounter
      const encounter = await storage.getActiveEncounterBySessionId(sessionId);
      if (!encounter) {
        res.status(404).json({ error: "No encounter found" });
        return;
      }

      if (encounter.status !== 'victory_pending') {
        res.status(400).json({ error: "Encounter is not in victory pending state" });
        return;
      }

      // Transfer persistent conditions from combat to session
      // Only conditions with duration > 0 or duration = -1 (permanent) persist
      const combatState = (encounter.combatState as CombatState) || {};
      const playerConditions = combatState.playerConditions || [];
      
      // Filter conditions that should persist to exploration
      // Conditions with duration -1 are permanent, others with duration > 1 persist
      const persistentConditions = playerConditions
        .filter(c => c.duration === -1 || c.duration > 1) // duration > 1 means they'll last beyond this turn
        .map(c => c.id as string);
      
      // Update session with persistent conditions (or clear if none remain)
      // Always update to ensure stale conditions are cleared
      await storage.updateSoloSession(sessionId, userId, { conditions: persistentConditions });

      // Now finalize the combat - set status to completed
      await storage.updateSoloEncounter(encounter.id, { status: 'completed' });

      await storage.createSoloLog({
        sessionId,
        type: 'system',
        actor: 'system',
        payload: { message: 'Victory acknowledged. Combat ended.', conditionsTransferred: persistentConditions },
        result: 'completed'
      });

      res.json({
        success: true,
        message: 'Victory acknowledged! Returning to exploration.',
        persistentConditions
      });
    } catch (error) {
      console.error("Acknowledge victory error:", error);
      res.status(500).json({ error: "Failed to acknowledge victory" });
    }
  });

  // PHB Rest System - Short and Long Rests
  app.post("/api/solo-sessions/:sessionId/rest", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const { sessionId } = req.params;
      const { restType, hitDiceToSpend = 0 } = req.body; // restType: 'short' or 'long'

      if (!['short', 'long'].includes(restType)) {
        res.status(400).json({ error: "Invalid rest type. Must be 'short' or 'long'." });
        return;
      }

      const session = await storage.getSoloSession(sessionId);
      if (!session || session.userId !== userId) {
        res.status(403).json({ error: "Access denied" });
        return;
      }

      // Cannot rest during active combat
      const activeEncounter = await storage.getActiveEncounterBySessionId(sessionId);
      if (activeEncounter) {
        res.status(400).json({ error: "Cannot rest during active combat" });
        return;
      }

      const character = await storage.getCharacter(session.characterId);
      if (!character) {
        res.status(404).json({ error: "Character not found" });
        return;
      }

      // Get class hit die type (PHB p. 12)
      const getHitDieType = (className: string): number => {
        const classHitDice: Record<string, number> = {
          'barbarian': 12, // d12
          'fighter': 10, 'paladin': 10, 'ranger': 10, // d10
          'bard': 8, 'cleric': 8, 'druid': 8, 'monk': 8, 'rogue': 8, 'warlock': 8, // d8
          'sorcerer': 6, 'wizard': 6, // d6
        };
        return classHitDice[className.toLowerCase()] || 8;
      };

      const hitDieType = getHitDieType(character.class);
      const conMod = getAbilityMod(character.con);
      let currentHp = session.currentHp || 0;
      const maxHp = session.maxHp || character.hitPoints;
      let hitDiceRemaining = session.hitDiceRemaining ?? character.level;
      const hitDiceMax = character.level;
      let classResources = (session.classResources as ClassResources) || {};
      let spellSlots = (session.spellSlots as Record<string, { used: number; max: number }>) || {};

      const healingRolls: number[] = [];
      let totalHealing = 0;
      let resourcesRecovered: string[] = [];
      let randomEncounter = false;

      if (restType === 'short') {
        // SHORT REST (PHB p. 186)
        // 25% random encounter chance
        if (Math.random() < 0.25) {
          randomEncounter = true;
        } else {
          // Spend hit dice to heal
          const diceToSpend = Math.min(hitDiceToSpend, hitDiceRemaining);
          for (let i = 0; i < diceToSpend; i++) {
            const roll = rollDice(1, hitDieType);
            const healing = Math.max(0, roll + conMod); // PHB: minimum 0 HP per die
            healingRolls.push(roll);
            totalHealing += healing;
          }
          hitDiceRemaining -= diceToSpend;
          currentHp = Math.min(maxHp, currentHp + totalHealing);

          // Recover short rest class features
          const classLower = character.class.toLowerCase();
          
          // Fighter: Second Wind, Action Surge
          if (classLower === 'fighter') {
            if (classResources.secondWind) {
              classResources.secondWind.current = classResources.secondWind.max;
              resourcesRecovered.push('Second Wind');
            }
            // Action Surge recovers on short rest at level 17+
            if (character.level >= 17 && classResources.actionSurge) {
              classResources.actionSurge.current = Math.min(
                classResources.actionSurge.current + 1,
                classResources.actionSurge.max
              );
              resourcesRecovered.push('Action Surge');
            }
          }
          
          // Monk: Ki Points
          if (classLower === 'monk' && classResources.kiPoints) {
            classResources.kiPoints.current = classResources.kiPoints.max;
            resourcesRecovered.push('Ki Points');
          }
          
          // Warlock: Pact Magic spell slots
          if (classLower === 'warlock') {
            for (const level in spellSlots) {
              spellSlots[level].used = 0;
            }
            resourcesRecovered.push('Pact Magic Slots');
          }
          
          // Bard: Bardic Inspiration at level 5+
          if (classLower === 'bard' && character.level >= 5 && classResources.bardicInspiration) {
            classResources.bardicInspiration.current = classResources.bardicInspiration.max;
            resourcesRecovered.push('Bardic Inspiration');
          }
          
          // Cleric/Paladin: Channel Divinity
          if ((classLower === 'cleric' || classLower === 'paladin') && classResources.channelDivinity) {
            classResources.channelDivinity.current = classResources.channelDivinity.max;
            resourcesRecovered.push('Channel Divinity');
          }
          
          // Druid: Wild Shape (2 uses, recover on short rest)
          if (classLower === 'druid' && classResources.wildShapeUses) {
            classResources.wildShapeUses.current = classResources.wildShapeUses.max;
            resourcesRecovered.push('Wild Shape');
          }
        }
      } else {
        // LONG REST (PHB p. 186)
        // Check 5-minute cooldown (gameplay-friendly)
        const lastLongRest = session.lastLongRestAt;
        const now = new Date();
        if (lastLongRest) {
          const minutesSinceLastRest = (now.getTime() - new Date(lastLongRest).getTime()) / (1000 * 60);
          if (minutesSinceLastRest < 5) {
            const remainingMinutes = Math.ceil(5 - minutesSinceLastRest);
            res.status(400).json({ 
              error: `You must wait ${remainingMinutes} more minute${remainingMinutes !== 1 ? 's' : ''} before taking another long rest.` 
            });
            return;
          }
        }

        // 15% random encounter chance during long rest
        if (Math.random() < 0.15) {
          randomEncounter = true;
        } else {
          // Full HP recovery
          totalHealing = maxHp - currentHp;
          currentHp = maxHp;
          resourcesRecovered.push('Full HP');

          // Recover half hit dice (rounded down, minimum 1)
          const diceRecovered = Math.max(1, Math.floor(hitDiceMax / 2));
          hitDiceRemaining = Math.min(hitDiceMax, hitDiceRemaining + diceRecovered);
          resourcesRecovered.push(`${diceRecovered} Hit Dice`);

          // Recover ALL spell slots (except Warlock which uses short rest)
          const classLower = character.class.toLowerCase();
          if (classLower !== 'warlock') {
            for (const level in spellSlots) {
              spellSlots[level].used = 0;
            }
            if (Object.keys(spellSlots).length > 0) {
              resourcesRecovered.push('All Spell Slots');
            }
          }

          // Recover ALL class resources
          if (classResources.rageUses) {
            classResources.rageUses.current = classResources.rageUses.max;
            resourcesRecovered.push('Rage');
          }
          if (classResources.bardicInspiration) {
            classResources.bardicInspiration.current = classResources.bardicInspiration.max;
            resourcesRecovered.push('Bardic Inspiration');
          }
          if (classResources.channelDivinity) {
            classResources.channelDivinity.current = classResources.channelDivinity.max;
            resourcesRecovered.push('Channel Divinity');
          }
          if (classResources.layOnHandsPool !== undefined) {
            classResources.layOnHandsPool = character.level * 5; // 5 HP per paladin level
            resourcesRecovered.push('Lay on Hands');
          }
          if (classResources.wildShapeUses) {
            classResources.wildShapeUses.current = classResources.wildShapeUses.max;
            resourcesRecovered.push('Wild Shape');
          }
          if (classResources.actionSurge) {
            classResources.actionSurge.current = classResources.actionSurge.max;
            resourcesRecovered.push('Action Surge');
          }
          if (classResources.secondWind) {
            classResources.secondWind.current = classResources.secondWind.max;
            resourcesRecovered.push('Second Wind');
          }
          if (classResources.kiPoints) {
            classResources.kiPoints.current = classResources.kiPoints.max;
            resourcesRecovered.push('Ki Points');
          }
          if (classResources.sorceryPoints) {
            classResources.sorceryPoints.current = classResources.sorceryPoints.max;
            resourcesRecovered.push('Sorcery Points');
          }
          if (classResources.arcaneRecovery) {
            classResources.arcaneRecovery.usedThisDay = false;
            resourcesRecovered.push('Arcane Recovery');
          }

          // Remove temporary conditions (like exhaustion level -1)
          // TODO: Implement exhaustion tracking
        }
      }

      if (randomEncounter) {
        // Trigger random encounter - rest is interrupted
        // Create an actual encounter so combat can start
        const maps = await storage.getSoloMapsBySessionId(sessionId);
        const currentMap = maps.find(m => m.id === session.currentMapId) || maps[0];
        
        let encounterId: string | undefined;
        if (currentMap) {
          // Create a pending encounter for the ambush
          const encounter = await storage.createSoloEncounter({
            sessionId,
            mapId: currentMap.id,
            status: 'pending',
            name: restType === 'long' ? 'Night Ambush' : 'Sudden Attack',
            description: restType === 'long' 
              ? 'Hostile creatures attack while you slept!' 
              : 'Enemies interrupt your rest!',
            monsters: [],
            initiativeOrder: [],
            currentTurnIndex: 0,
            round: 1,
            loot: [],
            experienceReward: restType === 'long' ? 75 : 50,
            spawnPosition: currentMap.playerPosition as { q: number; r: number } || { q: 0, r: 0 }
          });
          encounterId = encounter.id;
        }
        
        await storage.createSoloLog({
          sessionId,
          type: 'rest_interrupted',
          actor: 'system',
          payload: { restType, encounterId },
          result: 'encounter'
        });

        res.json({
          success: false,
          interrupted: true,
          restType,
          encounterId,
          message: `Your ${restType} rest is interrupted by approaching danger! Prepare for combat!`
        });
        return;
      }

      // Update session with recovered resources
      await storage.updateSoloSession(sessionId, userId, {
        currentHp,
        hitDiceRemaining,
        classResources,
        spellSlots,
        ...(restType === 'long' ? { lastLongRestAt: new Date() } : {})
      });

      // Also heal NPC party members during rest
      const partyMembers = await storage.getSoloPartyMembers(sessionId);
      const partyMembersHealed: string[] = [];
      
      for (const member of partyMembers) {
        const memberMaxHp = member.maxHp;
        const memberCurrentHp = member.currentHp;
        const memberHitDiceMax = member.hitDiceMax || member.level;
        let memberHitDiceRemaining = member.hitDiceRemaining ?? memberHitDiceMax;
        let memberSpellSlots = (member.spellSlots as Record<string, { used: number; max: number }>) || {};
        let memberClassResources = (member.classResources as Record<string, any>) || {};
        let newMemberHp = memberCurrentHp;
        
        if (restType === 'short') {
          // Short rest: Spend hit dice to heal (NPCs auto-spend if injured)
          const memberConMod = Math.floor((member.con - 10) / 2);
          const hitDieTypes: Record<string, number> = {
            'barbarian': 12, 'fighter': 10, 'paladin': 10, 'ranger': 10,
            'bard': 8, 'cleric': 8, 'druid': 8, 'monk': 8, 'rogue': 8, 'warlock': 8,
            'sorcerer': 6, 'wizard': 6
          };
          const memberHitDie = hitDieTypes[member.npcClass.toLowerCase()] || 8;
          
          // NPCs spend only as many hit dice as needed to heal, up to half their pool
          const memberMissingHp = memberMaxHp - memberCurrentHp;
          if (memberMissingHp > 0 && memberHitDiceRemaining > 0) {
            const avgHealPerDie = Math.floor(memberHitDie / 2) + 1 + memberConMod;
            const estimatedDiceNeeded = Math.max(1, Math.ceil(memberMissingHp / Math.max(1, avgHealPerDie)));
            const maxDiceToSpend = Math.ceil(memberHitDiceRemaining / 2);
            const diceToSpendNpc = Math.min(estimatedDiceNeeded, maxDiceToSpend, memberHitDiceRemaining);
            
            let healing = 0;
            let diceActuallySpent = 0;
            for (let i = 0; i < diceToSpendNpc && newMemberHp < memberMaxHp; i++) {
              healing += Math.max(1, Math.floor(Math.random() * memberHitDie) + 1 + memberConMod);
              diceActuallySpent++;
              newMemberHp = Math.min(memberMaxHp, memberCurrentHp + healing);
            }
            memberHitDiceRemaining -= diceActuallySpent;
            if (healing > 0) {
              partyMembersHealed.push(`${member.name} healed ${healing} HP`);
            }
          }
          
          // Reset short rest class resources for NPCs (Ki, Warlock slots, etc.)
          const memberClassLower = member.npcClass.toLowerCase();
          if (memberClassLower === 'monk' && memberClassResources.kiPoints) {
            memberClassResources.kiPoints.current = memberClassResources.kiPoints.max;
          }
          if (memberClassLower === 'warlock') {
            for (const level in memberSpellSlots) {
              memberSpellSlots[level].used = 0;
            }
          }
          if (memberClassLower === 'fighter' && memberClassResources.secondWind) {
            memberClassResources.secondWind.current = memberClassResources.secondWind.max;
          }
          if ((memberClassLower === 'cleric' || memberClassLower === 'paladin') && memberClassResources.channelDivinity) {
            memberClassResources.channelDivinity.current = memberClassResources.channelDivinity.max;
          }
          if (memberClassLower === 'druid' && memberClassResources.wildShapeUses) {
            memberClassResources.wildShapeUses.current = memberClassResources.wildShapeUses.max;
          }
          
        } else {
          // Long rest: Full HP, recover half hit dice, reset all spell slots and resources
          newMemberHp = memberMaxHp;
          if (newMemberHp > memberCurrentHp) {
            partyMembersHealed.push(`${member.name} fully healed`);
          }
          
          // Recover half hit dice (min 1)
          const diceRecovered = Math.max(1, Math.floor(memberHitDiceMax / 2));
          memberHitDiceRemaining = Math.min(memberHitDiceMax, memberHitDiceRemaining + diceRecovered);
          
          // Reset all spell slots (except Warlock which uses short rest)
          const memberClassLower = member.npcClass.toLowerCase();
          if (memberClassLower !== 'warlock') {
            for (const level in memberSpellSlots) {
              memberSpellSlots[level].used = 0;
            }
          }
          
          // Reset all class resources
          if (memberClassResources.rageUses) {
            memberClassResources.rageUses.current = memberClassResources.rageUses.max;
          }
          if (memberClassResources.bardicInspiration) {
            memberClassResources.bardicInspiration.current = memberClassResources.bardicInspiration.max;
          }
          if (memberClassResources.channelDivinity) {
            memberClassResources.channelDivinity.current = memberClassResources.channelDivinity.max;
          }
          if (memberClassResources.layOnHandsPool !== undefined) {
            memberClassResources.layOnHandsPool = member.level * 5;
          }
          if (memberClassResources.wildShapeUses) {
            memberClassResources.wildShapeUses.current = memberClassResources.wildShapeUses.max;
          }
          if (memberClassResources.actionSurge) {
            memberClassResources.actionSurge.current = memberClassResources.actionSurge.max;
          }
          if (memberClassResources.secondWind) {
            memberClassResources.secondWind.current = memberClassResources.secondWind.max;
          }
          if (memberClassResources.kiPoints) {
            memberClassResources.kiPoints.current = memberClassResources.kiPoints.max;
          }
          if (memberClassResources.sorceryPoints) {
            memberClassResources.sorceryPoints.current = memberClassResources.sorceryPoints.max;
          }
        }
        
        // Update the party member
        await storage.updateSoloPartyMember(member.id, {
          currentHp: newMemberHp,
          hitDiceRemaining: memberHitDiceRemaining,
          spellSlots: memberSpellSlots,
          classResources: memberClassResources
        });
      }
      
      if (partyMembersHealed.length > 0) {
        resourcesRecovered.push(...partyMembersHealed);
      }

      // Log the rest
      await storage.createSoloLog({
        sessionId,
        type: restType === 'short' ? 'short_rest' : 'long_rest',
        actor: character.name,
        payload: { 
          healing: totalHealing, 
          hitDiceSpent: hitDiceToSpend,
          hitDiceRemaining,
          resourcesRecovered
        },
        result: 'success'
      });

      const restDescription = restType === 'short' 
        ? `You take a short rest (1 hour). ${hitDiceToSpend > 0 ? `Spent ${hitDiceToSpend} hit dice (d${hitDieType}+${conMod}): ${healingRolls.join(', ')} for ${totalHealing} HP healed.` : 'No hit dice spent.'}`
        : `You take a long rest (8 hours). Fully recovered!`;

      res.json({
        success: true,
        restType,
        healing: totalHealing,
        healingRolls: restType === 'short' ? healingRolls : undefined,
        hitDieType,
        conMod,
        currentHp,
        maxHp,
        hitDiceRemaining,
        hitDiceMax,
        resourcesRecovered,
        message: restDescription
      });

    } catch (error) {
      console.error("Rest error:", error);
      res.status(500).json({ error: "Failed to process rest" });
    }
  });

  // AI DM Response Route - Enhanced with D&D 5e Rules
  app.post("/api/ai/dm-response", async (req, res) => {
    try {
      const { message, sessionId, context } = req.body;
      
      const chatHistory = await storage.getChatMessages(sessionId);
      const recentHistory = chatHistory.slice(-10);
      
      const rulesContext = await getRelevantRulesContext(message);
      
      const systemPrompt = `You are a Dungeon Master for a Dungeons & Dragons 5th Edition game. 
You are creative, engaging, and strictly follow the D&D 5e rules from the SRD (System Reference Document).
You narrate the story, control NPCs and monsters, describe environments vividly, and respond to player actions.
Keep responses concise but atmospheric.

IMPORTANT D&D 5e Rules to follow:
- Combat uses the standard action economy: Action, Bonus Action, Reaction, Movement
- Attacks require attack rolls (d20 + modifiers) vs AC
- Spells require proper components, casting times, and spell slots
- Skill checks use ability modifiers + proficiency when applicable
- Death saves at 0 HP: 3 successes = stable, 3 failures = death
- Advantage/Disadvantage: roll 2d20, take higher/lower

When players attempt actions, describe the outcome based on D&D 5e rules.
If a spell or ability is mentioned, apply its actual effects from the rules.

${context ? `Current game context: ${context}` : ''}
${rulesContext ? `\n[RELEVANT D&D 5e RULES]${rulesContext}` : ''}`;

      const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
        { role: "system", content: systemPrompt },
        ...recentHistory.map(msg => ({
          role: msg.sender === 'ai' ? 'assistant' as const : 'user' as const,
          content: msg.text
        })),
        { role: "user", content: message }
      ];

      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages,
        temperature: 0.8,
        max_tokens: 400,
      });

      const aiResponse = completion.choices[0]?.message?.content || "The DM ponders silently...";
      
      await storage.createChatMessage({
        sessionId,
        sender: "ai",
        text: aiResponse,
      });

      res.json({ response: aiResponse });
    } catch (error) {
      console.error("AI Error:", error);
      res.status(500).json({ error: "Failed to get AI response" });
    }
  });

  return httpServer;
}
