import { equippedWeapon as resolveWeapon, rollWeaponDamage, castTier, restMember } from "@shared/expedition";
import { useState, useEffect, useCallback, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link, useParams } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import type { Character } from "@shared/schema";
import { calculateMaxHP, calculateAC, getProficiencyBonus, getAbilityMod, calculateAttackBonus, calculateDamageBonus, getWeaponDamage, getWeaponDamageType } from "@shared/combatStats";
import type { EquipmentItem } from "@shared/schema";
import { 
  getSpellEffect, 
  calculateSpellDamage, 
  calculateSpellHealing,
  rollSpellHealing,
  hasAvailableSpellSlot, 
  consumeSpellSlot,
  CLASS_SPELLCASTING,
  getAbilityModifier,
  type SpellEffect 
} from "@shared/spellcasting";
import { 
  ArrowLeft, 
  Scroll,
  Users,
  ShoppingBag,
  Sword,
  Swords,
  MapPin,
  Trophy,
  Skull,
  Star,
  Coins,
  MessageSquare,
  X,
  Heart,
  Target,
  Plus,
  Moon,
  Shield,
  Dice6,
  Sparkles,
  Gift,
  BookOpen,
  AlertCircle,
  Home
} from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { SoloExploration, type ExplorationCharacter, type ExplorationCompanion } from "@/components/SoloExploration";
import { QuestLogOverlay } from "@/components/GameOverlays";
import { CombatLogPanel, type CombatLogEntry } from "@/components/CombatLogPanel";
import { QuickSlotBar, type QuickSlotAction } from "@/components/QuickSlotBar";
import { TurnProgressWheel } from "@/components/TurnProgressWheel";
import { DiceRollFeedWithState, type DiceRoll, useDiceRollFeed } from "@/components/DiceRollFeed";
import type { BiomeType, MapZone } from "@shared/mapEngine";
import { useQuestOrchestrator } from "@/hooks/useQuestOrchestrator";
import { useRestMechanics } from "@/hooks/useRestMechanics";
import { convertQuestTemplateToQuestBlock } from "@/lib/questAdapter";
import type { QuestEvent } from "@/lib/QuestOrchestrator";
import { BossPhaseController, type BossPhaseEvent, type ArenaModification, type BossActiveEffect } from "@/lib/BossPhaseController";
import type { BossSpec } from "@shared/questSchema";
import { VFXManager } from "@/lib/VFXManager";
import { SceneLayerManager, type ZoneType } from "@/lib/SceneLayerManager";
import { VisualSceneComposer, type BiomeType as ComposerBiomeType } from "@/lib/VisualSceneComposer";
import SceneRenderer from "@/components/SceneRenderer";
import { LootDialog, DefeatDialog } from "@/components/dialogs/GameDialogs";
import { getGameTimeFromReal, type GameTime } from "@shared/gameTime";
import { 
  processAllEnemyTurns, 
  type AIEnemy, 
  type CombatPosition,
  type CombatTarget,
  hexDistance as aiHexDistance,
  determineAIType,
  getPreferredRange,
  selectBestTarget,
  assessThreat,
} from "@shared/combatAI";
import {
  PREPARED_SPELLS_BY_CLASS,
} from "@shared/npcCompanions";
import {
  createCombatGrid,
  planEnemyTurn,
  executeEnemyActions,
  checkFlanking,
  checkFlankingForPlayer
} from "@shared/combatAI";
import { 
  generateCombatLoot, 
  getCreatureType,
  type LootResult,
  type BeastComponent 
} from "@shared/lootEngine";
import {
  resolveDamage,
  createCreatureDamageProfile,
  type CreatureDamageProfile,
  type DamagePacket,
  type DamageResolutionResult,
  type DamageTypeId
} from "@shared/damageTypes";
import { MONSTER_REGISTRY, convertRegistryToCombatEnemy, type MonsterRegistryEntry } from "@shared/monsterRegistry";
import { 
  NPC_CLASS_TEMPLATES, 
  getScaledAbilityScores, 
  getClassResources, 
  getAttackCount,
  getProficiencyBonus as getNPCProficiencyBonus
} from "@shared/npcCompanions";
import { getSpellSlots } from "@shared/spellcasting";
import {
  createInitiativeState,
  getCurrentCombatant,
  advanceTurn,
  updateCombatantHp,
  updateCombatantPosition,
  isCombatOver,
  getTurnOrder as getInitiativeTurnOrder,
  type InitiativeState,
  type InitiativeCombatant
} from "@shared/initiativeManager";
import {
  planCompanionTurn,
  executeAbility,
  consumeResource,
  canUseAbility,
  shouldSmite,
  canUseSneakAttack,
  type CompanionCombatState,
  type CompanionAction,
  type PartyTarget,
  type EnemyTarget,
  type ClassAbilityResult
} from "@shared/companionAI";
import { hexDistance as companionHexDistance } from "@shared/combatAI";
import useCombatController from "@/hooks/useCombatController";
import { 
  legacyEnemyToCombatant,
  legacyCompanionToCombatant,
  type LegacyCombatState 
} from "@/hooks/combatStateAdapter";
import {
  createPlayerCombatant,
  type Combatant,
  type Attack as NewAttack,
  type Position,
} from "@shared/rulesEngine/CombatStateMachine";
import { createSpellCondition, SPELL_TO_BUFF_MAP } from "@shared/data/buffRegistry";

import tavernBg from "@assets/generated_images/cozy_medieval_tavern_interior.png";
import eldricPortrait from "@assets/generated_images/grizzled_ranger_eldric_portrait.png";
import liraelPortrait from "@assets/generated_images/elf_scholar_lirael_portrait.png";
import pipPortrait from "@assets/generated_images/halfling_thief_pip_portrait.png";
import thrainPortrait from "@assets/generated_images/dwarf_miner_thrain_portrait.png";
import gromPortrait from "@assets/generated_images/half-orc_barkeep_grom_portrait.png";
import silasPortrait from "@assets/generated_images/shady_merchant_silas_portrait.png";

import spiderQueenBoss from "@assets/generated_images/echo_spider_queen_boss.png";
import orcWarlordBoss from "@assets/generated_images/ironclad_orc_warlord_boss.png";
import vampireSpawnBoss from "@assets/generated_images/vampire_spawn_boss.png";
import stormElementalBoss from "@assets/generated_images/storm_elemental_boss.png";
import thresholdOverlordBoss from "@assets/generated_images/threshold_overlord_boss.png";
import clericPortrait from "@assets/generated_images/sun_cleric_companion_portrait.png";

import grassTile from "@assets/generated_images/natural_isometric_grass_tile_clean.png";
import forestTile from "@assets/generated_images/natural_isometric_forest_tile_clean.png";
import mountainTile from "@assets/generated_images/natural_isometric_stone_tile_clean.png";
import waterTile from "@assets/generated_images/natural_isometric_water_tile_clean.png";
import swampTile from "@assets/generated_images/natural_isometric_swamp_tile_clean.png";
import ruinsTile from "@assets/generated_images/natural_isometric_stone_tile_clean.png";
import caveTile from "@assets/generated_images/natural_isometric_cave_tile_clean.png";
import roadTile from "@assets/generated_images/natural_isometric_dirt_tile_clean.png";
import webTile from "@assets/generated_images/natural_isometric_swamp_tile_clean.png";
import campTile from "@assets/generated_images/natural_isometric_grass_tile_clean.png";
import compassIcon from "@assets/generated_images/navigation_compass_icon.png";
import dashIcon from "@assets/generated_images/dash_action_icon.png";
import dodgeIcon from "@assets/generated_images/dodge_action_icon.png";
import hideIcon from "@assets/generated_images/hide_action_icon.png";
import meleeIcon from "@assets/generated_images/melee_attack_icon.png";
import rangedIcon from "@assets/generated_images/ranged_attack_icon.png";
import spellIcon from "@assets/generated_images/spell_casting_icon.png";
import healingIcon from "@assets/generated_images/healing_magic_icon.png";
import potionIcon from "@assets/generated_images/health_potion_icon.png";
import endTurnIcon from "@assets/generated_images/end_turn_icon.png";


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

interface NPC {
  id: string;
  name: string;
  title: string;
  portrait: string;
  role: "patron" | "barkeep" | "merchant" | "bard";
  greeting: string;
  questIds?: string[];
  inventory?: MerchantItem[];
}

interface MerchantItem {
  name: string;
  type: string;
  price: number;
  description: string;
  rarity: "common" | "uncommon" | "rare";
}

type TerrainType = "grass" | "forest" | "mountain" | "water" | "swamp" | "ruins" | "cave" | "road" | "web" | "camp" | "portal";

type ObjectType = "none" | "tree_oak" | "tree_pine" | "tree_dead" | "bush" | "rock_small" | "rock_large" | "boulder" | "ruins_pillar" | "shrub";

interface HexCell {
  q: number;
  r: number;
  terrain: TerrainType;
  revealed: boolean;
  hasEncounter: boolean;
  hasLoot: boolean;
  isObjective: boolean;
  isPortal: boolean;
  encounterType?: string;
  occupiedBy?: "player" | "enemy" | "npc" | "companion";
  object?: ObjectType;
}

interface MapState {
  cells: HexCell[];
  playerPosition: { q: number; r: number };
  zoneIndex: number;
  zoneName: string;
}

interface CombatEnemy {
  id: string;
  name: string;
  maxHp: number;
  currentHp: number;
  temporaryHp: number;
  ac: number;
  position: { q: number; r: number };
  initiative: number;
  isActive: boolean;
  attacks: { name: string; damage: string; toHit: number; range?: { type: string; normal: number; long?: number } }[];
  cr: number;
  speed: number;
  movementRemaining: number;
  spriteType?: string;
  templateId?: string;
  portraitUrl?: string;
  isBoss?: boolean;
  legendaryActions?: number;
  legendaryActionsRemaining?: number;
  legendaryAttacks?: { name: string; damage: string; toHit: number; cost: number; description: string }[];
  phase?: number;
  phaseThresholds?: number[];
  image?: string;
  creatureType: string;
  resistances: string[];
  immunities: string[];
  vulnerabilities: string[];
  conditionImmunities: string[];
  specialResistances?: string[];
  conditions: { id: string; name: string; source: string; duration: number; saveDC?: number; saveType?: string }[];
  hasUsedReaction: boolean;
}

interface CombatState {
  enemies: CombatEnemy[];
  turnOrder: { id: string; type: "player" | "enemy" | "companion"; initiative: number }[];
  currentTurnIndex: number;
  combatLog: string[];
  playerActionUsed: boolean;
  playerBonusUsed: boolean;
  playerMovementUsed: number;
  playerCurrentHp: number;
  playerMaxHp: number;
  playerTemporaryHp: number;
  playerConditions: { id: string; name: string; source: string; duration: number; saveDC?: number; saveType?: string }[];
  playerDeathSaves: { successes: number; failures: number; stable: boolean };
  playerIsUnconscious: boolean;
  playerConcentration?: { spellName: string; spellLevel: number; roundsCast: number };
  playerHasUsedReaction: boolean;
  playerIsDodging: boolean;
  playerUsedDisengage: boolean;
  playerIsRaging: boolean;
  playerRageTurnsRemaining: number;
  companions?: CombatCompanion[];
  activeEncounterId?: string;
  roundNumber: number;
  playerCombatPosition: { q: number; r: number };
  combatOrigin: { q: number; r: number };
  initiativeState: InitiativeState | null;
}

interface CombatCompanion {
  id: string;
  name: string;
  class: string;
  level: number;
  maxHp: number;
  currentHp: number;
  temporaryHp: number;
  ac: number;
  speed: number;
  position: { q: number; r: number };
  initiative: number;
  isActive: boolean;
  attacks: { name: string; damage: string; toHit: number; range?: string; properties?: string[] }[];
  portrait: string;
  role: 'tank' | 'healer' | 'striker' | 'controller' | 'support';
  abilityScores: { str: number; dex: number; con: number; int: number; wis: number; cha: number };
  actionUsed: boolean;
  bonusActionUsed: boolean;
  reactionUsed: boolean;
  movementRemaining: number;
  hasDisengaged: boolean;
  hasDodged: boolean;
  isUnconscious: boolean;
  deathSaves: { successes: number; failures: number; stable: boolean };
  conditions: { id: string; name: string; source: string; duration: number; saveDC?: number; saveType?: string }[];
  concentration?: { spellName: string; spellLevel: number; roundsCast: number };
  spellSlots: Record<string, { used: number; max: number }>;
  preparedSpells: string[];
  knownCantrips: string[];
  classResources: {
    rageUses?: { current: number; max: number };
    bardicInspiration?: { current: number; max: number };
    channelDivinity?: { current: number; max: number };
    layOnHandsPool?: number;
    wildShapeUses?: { current: number; max: number };
    actionSurge?: { current: number; max: number };
    secondWind?: { current: number; max: number };
    kiPoints?: { current: number; max: number };
    sorceryPoints?: { current: number; max: number };
    arcaneRecovery?: { usedThisDay: boolean };
  };
  extraAttacksRemaining: number;
}

interface Companion {
  id: string;
  name: string;
  class: string;
  level: number;
  portrait: string | undefined;
  description: string;
  maxHp: number;
  ac: number;
  attacks: { name: string; damage: string; toHit: number }[];
  abilities: string[];
  preparedSpells: string[];
  knownCantrips: string[];
}

type PartialCombatEnemy = Omit<CombatEnemy, "id" | "position" | "initiative" | "isActive" | "movementRemaining" | "conditions" | "hasUsedReaction" | "temporaryHp" | "specialResistances"> & {
  temporaryHp?: number;
  conditions?: CombatEnemy["conditions"];
  hasUsedReaction?: boolean;
  specialResistances?: string[];
  skipCreatureTypeDefaults?: boolean;
};

function createCombatEnemy(
  template: PartialCombatEnemy,
  id: string,
  position: { q: number; r: number },
  initiative: number
): CombatEnemy {
  const creatureType = template.creatureType || 'humanoid';
  const skipDefaults = template.skipCreatureTypeDefaults === true;
  
  const damageProfile = skipDefaults 
    ? { resistances: [], immunities: [], vulnerabilities: [], conditionImmunities: [], specialResistances: undefined }
    : createCreatureDamageProfile(
        creatureType,
        template.resistances as DamageTypeId[] | undefined,
        template.immunities as DamageTypeId[] | undefined,
        template.vulnerabilities as DamageTypeId[] | undefined
      );
  
  const resistances = skipDefaults && template.resistances !== undefined
    ? template.resistances
    : (damageProfile.resistances || []);
  const immunities = skipDefaults && template.immunities !== undefined
    ? template.immunities
    : (damageProfile.immunities || []);
  const vulnerabilities = skipDefaults && template.vulnerabilities !== undefined
    ? template.vulnerabilities
    : (damageProfile.vulnerabilities || []);
  const conditionImmunities = template.conditionImmunities !== undefined 
    ? template.conditionImmunities 
    : (damageProfile.conditionImmunities || []);
  const specialResistances = template.specialResistances !== undefined
    ? template.specialResistances
    : damageProfile.specialResistances;
  
  return {
    ...template,
    id,
    position,
    initiative,
    isActive: true,
    movementRemaining: template.speed,
    temporaryHp: template.temporaryHp ?? 0,
    conditions: template.conditions ?? [],
    hasUsedReaction: template.hasUsedReaction ?? false,
    creatureType,
    resistances,
    immunities,
    vulnerabilities,
    conditionImmunities,
    specialResistances,
  };
}

function copyEnemyWithDamageProfile(enemy: CombatEnemy, updates: Partial<CombatEnemy>): CombatEnemy {
  return {
    ...enemy,
    ...updates,
    specialResistances: updates.specialResistances ?? enemy.specialResistances,
  };
}

function freshCompanion(
  companion: Companion,
  position: { q: number; r: number },
  initiative: number
): CombatCompanion {
  const classLower = companion.class.toLowerCase();
  const template = NPC_CLASS_TEMPLATES[classLower];
  const level = companion.level || 1;
  
  const scaledStats = template 
    ? getScaledAbilityScores(template.baseStats, template.primaryAbility, level)
    : { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
  
  const role = template?.role || 'striker';
  const speed = template?.baseSpeed || 30;
  
  const spellSlots = getSpellSlots(classLower, level);
  const spellSlotsFormatted: Record<string, { used: number; max: number }> = {};
  for (const [slotLevel, count] of Object.entries(spellSlots)) {
    spellSlotsFormatted[slotLevel] = { used: 0, max: count };
  }
  
  const classResources = getClassResources(classLower, level);
  const attackCount = getAttackCount(classLower, level);
  
  return {
    id: `companion-${companion.id}`,
    name: companion.name,
    class: companion.class,
    level,
    maxHp: companion.maxHp,
    currentHp: companion.maxHp,
    temporaryHp: 0,
    ac: companion.ac,
    speed,
    position,
    initiative,
    isActive: true,
    attacks: companion.attacks.map(a => ({ ...a, range: '5 ft', properties: [] })),
    portrait: companion.portrait ?? '',
    role,
    abilityScores: scaledStats,
    actionUsed: false,
    bonusActionUsed: false,
    reactionUsed: false,
    movementRemaining: speed,
    hasDisengaged: false,
    hasDodged: false,
    isUnconscious: false,
    deathSaves: { successes: 0, failures: 0, stable: false },
    conditions: [],
    concentration: undefined,
    spellSlots: spellSlotsFormatted,
    preparedSpells: companion.preparedSpells || [],
    knownCantrips: companion.knownCantrips || [],
    classResources,
    extraAttacksRemaining: attackCount,
  };
}

function createInitialCombatState(
  enemies: CombatEnemy[],
  turnOrder: { id: string; type: "player" | "enemy" | "companion"; initiative: number }[],
  playerCurrentHp: number,
  playerMaxHp: number,
  playerCombatPosition: { q: number; r: number },
  combatOrigin: { q: number; r: number },
  options?: {
    companions?: CombatCompanion[];
    combatLog?: string[];
    activeEncounterId?: string;
    initiativeState?: InitiativeState;
  }
): CombatState {
  const playerTurnIndex = turnOrder.findIndex(t => t.type === "player");
  return {
    enemies,
    turnOrder,
    currentTurnIndex: playerTurnIndex >= 0 ? playerTurnIndex : 0,
    combatLog: options?.combatLog || [`Combat begins!`],
    playerActionUsed: false,
    playerBonusUsed: false,
    playerMovementUsed: 0,
    playerCurrentHp,
    playerMaxHp,
    playerTemporaryHp: 0,
    playerConditions: [],
    playerDeathSaves: { successes: 0, failures: 0, stable: false },
    playerIsUnconscious: false,
    playerConcentration: undefined,
    playerHasUsedReaction: false,
    playerIsDodging: false,
    playerUsedDisengage: false,
    playerIsRaging: false,
    playerRageTurnsRemaining: 0,
    companions: options?.companions,
    activeEncounterId: options?.activeEncounterId,
    roundNumber: 1,
    playerCombatPosition,
    combatOrigin,
    initiativeState: options?.initiativeState || null,
  };
}

function applyDamageWithResistances(
  baseDamage: number,
  damageType: string,
  resistances: string[],
  immunities: string[],
  vulnerabilities: string[],
  isMagical: boolean = false,
  specialResistances?: string[]
): { finalDamage: number; modifier: 'normal' | 'resistant' | 'immune' | 'vulnerable'; message: string } {
  const damagePacket: DamagePacket = {
    amount: baseDamage,
    type: damageType as DamageTypeId,
    isMagical,
    source: 'attack'
  };
  
  const result = resolveDamage(
    damagePacket,
    resistances as DamageTypeId[],
    immunities as DamageTypeId[],
    vulnerabilities as DamageTypeId[],
    specialResistances
  );
  
  return {
    finalDamage: result.finalAmount,
    modifier: result.modifier,
    message: result.modifierReason || ''
  };
}

function buildEncounterMonstersFromRegistry(): Record<string, Omit<CombatEnemy, "id" | "position" | "initiative" | "isActive" | "movementRemaining" | "conditions" | "hasUsedReaction">> {
  const result: Record<string, any> = {};
  
  for (const [id, monster] of Object.entries(MONSTER_REGISTRY)) {
    const converted = convertRegistryToCombatEnemy(id);
    if (converted) {
      result[id] = converted;
    }
  }
  
  return result;
}

const ENCOUNTER_MONSTERS = buildEncounterMonstersFromRegistry();

const LOOT_TABLES: Record<string, { name: string; value: number; rarity: "common" | "uncommon" | "rare" }[]> = {
  common: [
    { name: "Gold Pieces", value: 5, rarity: "common" },
    { name: "Healing Potion", value: 50, rarity: "common" },
    { name: "Torch", value: 1, rarity: "common" },
    { name: "Rations (1 day)", value: 1, rarity: "common" },
  ],
  uncommon: [
    { name: "Greater Healing Potion", value: 150, rarity: "uncommon" },
    { name: "Scroll of Identify", value: 75, rarity: "uncommon" },
    { name: "Antitoxin", value: 50, rarity: "uncommon" },
    { name: "Silvered Dagger", value: 102, rarity: "uncommon" },
  ],
  rare: [
    { name: "Potion of Fire Resistance", value: 250, rarity: "rare" },
    { name: "Scroll of Fireball", value: 200, rarity: "rare" },
    { name: "Amulet of Proof Against Detection", value: 500, rarity: "rare" },
  ],
  boss: [
    { name: "Legendary Weapon Token", value: 1000, rarity: "rare" },
    { name: "Ring of Protection", value: 800, rarity: "rare" },
    { name: "Cloak of Elvenkind", value: 600, rarity: "rare" },
    { name: "Bag of Holding", value: 500, rarity: "rare" },
  ],
};

const CR_TO_XP: Record<number, number> = {
  0: 10, 0.125: 25, 0.25: 50, 0.5: 100, 1: 200, 2: 450, 3: 700, 4: 1100,
  5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400,
  13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000,
  20: 25000, 21: 33000, 22: 41000, 23: 50000, 24: 62000, 25: 75000, 26: 90000,
  27: 105000, 28: 120000, 29: 135000, 30: 155000,
};

interface CompanionTemplate {
  id: string;
  name: string;
  class: string;
  portrait: string | undefined;
  description: string;
  baseAbilities: string[];
}

const COMPANION_TEMPLATES: CompanionTemplate[] = [
  {
    id: "thrain-ironforge",
    name: "Thrain Ironforge",
    class: "Fighter",
    portrait: thrainPortrait,
    description: "A stalwart dwarven warrior seeking to reclaim his family's lost honor in the depths.",
    baseAbilities: ["Second Wind", "Action Surge", "Fighting Style: Defense"],
  },
  {
    id: "lirael-whisper",
    name: "Lirael Whisper",
    class: "Ranger",
    portrait: liraelPortrait,
    description: "An elven ranger who has tracked evil into the Threshold, bow ever at the ready.",
    baseAbilities: ["Hunter's Mark", "Favored Enemy: Undead", "Natural Explorer: Forest"],
  },
  {
    id: "pip-nimblefingers",
    name: "Pip Nimblefingers",
    class: "Rogue",
    portrait: pipPortrait,
    description: "A halfling rogue with quick hands and quicker wit, drawn by tales of treasure.",
    baseAbilities: ["Sneak Attack", "Cunning Action", "Expertise: Stealth"],
  },
  {
    id: "eldric-stormweaver",
    name: "Eldric Stormweaver",
    class: "Wizard",
    portrait: eldricPortrait,
    description: "A scholarly mage researching the arcane anomalies that plague this realm.",
    baseAbilities: ["Arcane Recovery", "Evocation Savant", "Sculpt Spells"],
  },
  {
    id: "sister-solara",
    name: "Sister Solara",
    class: "Cleric",
    portrait: clericPortrait,
    description: "A devoted cleric of the sun goddess, her healing light drives back the darkness of the Threshold.",
    baseAbilities: ["Healing Word", "Cure Wounds", "Channel Divinity: Turn Undead"],
  },
];

function getScaledCompanions(playerLevel: number): Companion[] {
  const profBonus = Math.floor((playerLevel - 1) / 4) + 2;
  
  return COMPANION_TEMPLATES.map(template => {
    const classLower = template.class.toLowerCase();
    let hitDie = 8;
    let primaryMod = 3;
    let baseAc = 14;
    let attacks: { name: string; damage: string; toHit: number }[] = [];
    let abilities = [...template.baseAbilities];
    
    switch (classLower) {
      case 'fighter':
        hitDie = 10;
        primaryMod = Math.min(3 + Math.floor(playerLevel / 4), 5);
        baseAc = 16 + Math.floor(playerLevel / 5);
        attacks = [
          { name: "Warhammer", damage: `1d8+${primaryMod}`, toHit: primaryMod + profBonus },
          { name: "Handaxe", damage: `1d6+${primaryMod}`, toHit: primaryMod + profBonus }
        ];
        if (playerLevel >= 5) abilities.push("Extra Attack");
        break;
      case 'ranger':
        hitDie = 10;
        primaryMod = Math.min(3 + Math.floor(playerLevel / 4), 5);
        baseAc = 14 + Math.floor(playerLevel / 5);
        attacks = [
          { name: "Longbow", damage: `1d8+${primaryMod}`, toHit: primaryMod + profBonus },
          { name: "Shortsword", damage: `1d6+${primaryMod}`, toHit: primaryMod + profBonus }
        ];
        if (playerLevel >= 5) abilities.push("Extra Attack");
        break;
      case 'rogue':
        hitDie = 8;
        primaryMod = Math.min(3 + Math.floor(playerLevel / 4), 5);
        baseAc = 13 + Math.floor(playerLevel / 5);
        const sneakDice = Math.ceil(playerLevel / 2);
        attacks = [
          { name: "Rapier", damage: `1d8+${primaryMod}`, toHit: primaryMod + profBonus },
          { name: "Dagger (Thrown)", damage: `1d4+${primaryMod}`, toHit: primaryMod + profBonus }
        ];
        abilities = abilities.map(a => a === 'Sneak Attack' ? `Sneak Attack (${sneakDice}d6)` : a);
        break;
      case 'wizard':
        hitDie = 6;
        primaryMod = Math.min(3 + Math.floor(playerLevel / 4), 5);
        baseAc = 12 + Math.floor(playerLevel / 6);
        const cantripDice = playerLevel >= 17 ? 4 : playerLevel >= 11 ? 3 : playerLevel >= 5 ? 2 : 1;
        attacks = [
          { name: "Fire Bolt", damage: `${cantripDice}d10`, toHit: primaryMod + profBonus },
          { name: "Magic Missile", damage: `${Math.min(3 + Math.floor(playerLevel / 2), 5)}d4+${Math.min(3 + Math.floor(playerLevel / 2), 5)}`, toHit: 99 }
        ];
        break;
      case 'cleric':
        hitDie = 8;
        primaryMod = Math.min(3 + Math.floor(playerLevel / 4), 5);
        baseAc = 15 + Math.floor(playerLevel / 5);
        const clericCantripDice = playerLevel >= 17 ? 4 : playerLevel >= 11 ? 3 : playerLevel >= 5 ? 2 : 1;
        attacks = [
          { name: "Sacred Flame", damage: `${clericCantripDice}d8`, toHit: primaryMod + profBonus },
          { name: "Mace", damage: `1d6+${Math.floor(primaryMod / 2)}`, toHit: Math.floor(primaryMod / 2) + profBonus }
        ];
        break;
    }
    
    const conMod = 2;
    const maxHp = hitDie + (hitDie / 2 + 1 + conMod) * (playerLevel - 1);
    
    // Get spells based on class and level using shared spell table
    let preparedSpells: string[] = [];
    let knownCantrips: string[] = [];
    
    const classSpells = PREPARED_SPELLS_BY_CLASS[classLower];
    if (classSpells) {
      const spellLevel = Object.keys(classSpells)
        .map(Number)
        .filter(l => l <= playerLevel)
        .sort((a, b) => b - a)[0] || 1;
      
      const spells = classSpells[spellLevel];
      if (spells) {
        preparedSpells = spells.spells;
        knownCantrips = spells.cantrips;
      }
    }
    
    return {
      id: template.id,
      name: template.name,
      class: template.class,
      level: playerLevel,
      portrait: template.portrait,
      description: template.description,
      maxHp: Math.floor(maxHp),
      ac: baseAc,
      attacks,
      abilities,
      preparedSpells,
      knownCantrips,
    };
  });
}

const BOSS_MONSTERS: Record<string, PartialCombatEnemy & { isBoss: true }> = {
  "echo-spider-queen": {
    name: "Echo Spider Queen",
    maxHp: 85,
    currentHp: 85,
    ac: 16,
    speed: 30,
    attacks: [
      { name: "Venomous Bite", damage: "2d10+4", toHit: 7, range: { type: 'melee', normal: 5 } },
      { name: "Web Blast", damage: "2d8+4", toHit: 6, range: { type: 'ranged', normal: 30, long: 60 } },
    ],
    cr: 5,
    isBoss: true,
    legendaryActions: 3,
    legendaryActionsRemaining: 3,
    legendaryAttacks: [
      { name: "Spawn Spiderling", damage: "0", toHit: 0, cost: 1, description: "Summons a Giant Spider nearby" },
      { name: "Poisonous Spit", damage: "2d6+3", toHit: 6, cost: 1, description: "Ranged poison attack" },
      { name: "Web Trap", damage: "1d8+4", toHit: 5, cost: 2, description: "Restrains and damages the target" },
    ],
    phase: 1,
    phaseThresholds: [50],
    image: spiderQueenBoss,
    creatureType: 'monstrosity',
    resistances: [],
    immunities: ['poison'],
    vulnerabilities: [],
    conditionImmunities: ['poisoned'],
  },
  "ironclad-warlord": {
    name: "Ironclad Warlord",
    maxHp: 120,
    currentHp: 120,
    ac: 18,
    speed: 30,
    attacks: [
      { name: "Greataxe Cleave", damage: "2d12+5", toHit: 8, range: { type: 'melee', normal: 5 } },
      { name: "Shield Bash", damage: "1d8+5", toHit: 7, range: { type: 'melee', normal: 5 } },
    ],
    cr: 6,
    isBoss: true,
    legendaryActions: 3,
    legendaryActionsRemaining: 3,
    legendaryAttacks: [
      { name: "War Cry", damage: "0", toHit: 0, cost: 1, description: "Allies gain +2 to hit until next turn" },
      { name: "Brutal Strike", damage: "2d8+5", toHit: 8, cost: 1, description: "A devastating blow" },
      { name: "Whirlwind Attack", damage: "3d6+5", toHit: 7, cost: 2, description: "Attacks all adjacent enemies" },
    ],
    phase: 1,
    phaseThresholds: [50],
    image: orcWarlordBoss,
    creatureType: 'humanoid',
    resistances: [],
    immunities: [],
    vulnerabilities: [],
    conditionImmunities: ['frightened'],
  },
  "vampire-spawn": {
    name: "Vampire Spawn",
    maxHp: 95,
    currentHp: 95,
    ac: 15,
    speed: 30,
    attacks: [
      { name: "Claws", damage: "2d8+3", toHit: 6, range: { type: 'melee', normal: 5 } },
      { name: "Bite", damage: "2d6+3", toHit: 6, range: { type: 'melee', normal: 5 } },
    ],
    cr: 5,
    isBoss: true,
    legendaryActions: 3,
    legendaryActionsRemaining: 3,
    legendaryAttacks: [
      { name: "Move", damage: "0", toHit: 0, cost: 1, description: "Moves up to half speed without provoking" },
      { name: "Life Drain", damage: "2d6+3", toHit: 6, cost: 2, description: "Drains life, healing the vampire" },
      { name: "Charm Gaze", damage: "0", toHit: 0, cost: 2, description: "Target must save or lose next action" },
    ],
    phase: 1,
    phaseThresholds: [50, 25],
    image: vampireSpawnBoss,
    creatureType: 'undead',
    resistances: ['necrotic', 'bludgeoning', 'piercing', 'slashing'],
    immunities: ['poison'],
    vulnerabilities: ['radiant'],
    conditionImmunities: ['poisoned'],
  },
  "storm-myrmidon": {
    name: "Storm Myrmidon",
    maxHp: 140,
    currentHp: 140,
    ac: 17,
    speed: 30,
    attacks: [
      { name: "Thunder Slam", damage: "3d8+4", toHit: 7, range: { type: 'melee', normal: 10 } },
      { name: "Lightning Strike", damage: "2d10+4", toHit: 8, range: { type: 'ranged', normal: 60, long: 120 } },
    ],
    cr: 7,
    isBoss: true,
    legendaryActions: 3,
    legendaryActionsRemaining: 3,
    legendaryAttacks: [
      { name: "Static Shock", damage: "1d8+4", toHit: 7, cost: 1, description: "Lightning chains to nearby foes" },
      { name: "Gust of Wind", damage: "0", toHit: 0, cost: 1, description: "Pushes target back 2 hexes" },
      { name: "Thunderclap", damage: "3d6+4", toHit: 6, cost: 3, description: "Massive AoE thunder damage" },
    ],
    phase: 1,
    phaseThresholds: [66, 33],
    image: stormElementalBoss,
    creatureType: 'elemental',
    resistances: ['bludgeoning', 'piercing', 'slashing'],
    immunities: ['lightning', 'poison'],
    vulnerabilities: [],
    conditionImmunities: ['exhaustion', 'grappled', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'unconscious'],
  },
  "threshold-overlord": {
    name: "Threshold Overlord",
    maxHp: 250,
    currentHp: 250,
    ac: 19,
    speed: 40,
    attacks: [
      { name: "Void Tendril", damage: "3d10+6", toHit: 10, range: { type: 'reach', normal: 10 } },
      { name: "Reality Tear", damage: "4d8+6", toHit: 9, range: { type: 'ranged', normal: 60, long: 120 } },
      { name: "Psychic Scream", damage: "3d6+6", toHit: 8, range: { type: 'ranged', normal: 30, long: 60 } },
    ],
    cr: 15,
    isBoss: true,
    legendaryActions: 4,
    legendaryActionsRemaining: 4,
    legendaryAttacks: [
      { name: "Eldritch Blast", damage: "2d10+6", toHit: 9, cost: 1, description: "Beam of void energy" },
      { name: "Summon Echo", damage: "0", toHit: 0, cost: 2, description: "Summons a shadow duplicate of a party member" },
      { name: "Warp Reality", damage: "0", toHit: 0, cost: 2, description: "Teleports and disorients all nearby" },
      { name: "Consume Essence", damage: "4d6+6", toHit: 10, cost: 3, description: "Life drain that heals the Overlord" },
    ],
    phase: 1,
    phaseThresholds: [75, 50, 25],
    image: thresholdOverlordBoss,
    creatureType: 'aberration',
    resistances: ['psychic'],
    immunities: ['necrotic', 'poison'],
    vulnerabilities: ['radiant'],
    conditionImmunities: ['charmed', 'frightened', 'paralyzed', 'poisoned'],
  },
};

const BOSS_SPECS: Record<string, BossSpec> = {
  "echo-spider-queen": {
    monsterId: "echo-spider-queen",
    name: "Echo Spider Queen",
    cr: 5,
    phases: [
      {
        hpThreshold: 100,
        name: "Hunting Phase",
        abilities: ["Venomous Bite", "Web Blast"],
        visualChanges: {},
        behaviorModifiers: { aggressiveness: 5, preferredRange: "melee", targetPriority: "random" }
      },
      {
        hpThreshold: 50,
        name: "Frenzied Phase",
        abilities: ["Venomous Bite", "Web Blast", "Spawn Spiderling"],
        visualChanges: { scale: 1.1, tint: "#8b0000", arenaModification: "web_floor" },
        behaviorModifiers: { aggressiveness: 8, preferredRange: "mixed", targetPriority: "lowest_hp" }
      }
    ],
    lairActions: [
      {
        name: "Web Eruption",
        description: "Webs erupt from the ground, restraining creatures",
        triggerCondition: "turn_count",
        triggerValue: 3,
        cooldown: 2,
        effect: { type: "terrain", areaShape: "sphere", areaSize: 15, saveDC: 14, saveType: "DEX" },
        visualEffect: "web_burst"
      }
    ],
    legendaryActions: [
      { name: "Spawn Spiderling", cost: 1, description: "Summons a Giant Spider nearby", effect: "summon:spider:1" },
      { name: "Poisonous Spit", cost: 1, description: "Ranged poison attack", effect: "damage:2d6+3:poison:30" },
      { name: "Web Trap", cost: 2, description: "Restrains and damages the target", effect: "damage:1d8+4:bludgeoning:restrained" }
    ],
    arenaRequirements: { minSize: 6, maxSize: 10, shape: "circular", features: [{ type: "pillar", count: 4, placement: "corners", destructible: false }], entranceCount: 1, escapeRoutes: false },
    lootTable: ["rare", "rare", "uncommon"],
    dialogueOnEngage: "You dare enter my web? Foolish prey!",
    dialogueOnDefeat: "My children... will avenge me..."
  },
  "ironclad-warlord": {
    monsterId: "ironclad-warlord",
    name: "Ironclad Warlord",
    cr: 6,
    phases: [
      {
        hpThreshold: 100,
        name: "Commander Phase",
        abilities: ["Greataxe Cleave", "Shield Bash", "War Cry"],
        visualChanges: {},
        behaviorModifiers: { aggressiveness: 6, preferredRange: "melee", targetPriority: "highest_threat" }
      },
      {
        hpThreshold: 50,
        name: "Berserker Phase",
        abilities: ["Greataxe Cleave", "Brutal Strike", "Whirlwind Attack"],
        visualChanges: { scale: 1.15, tint: "#ff4500", arenaModification: "fire_floor" },
        behaviorModifiers: { aggressiveness: 10, preferredRange: "melee", targetPriority: "random" }
      }
    ],
    lairActions: [
      {
        name: "War Drums",
        description: "War drums thunder, empowering allies",
        triggerCondition: "initiative_20",
        cooldown: 3,
        effect: { type: "debuff", areaShape: "sphere", areaSize: 30, saveDC: 14, saveType: "WIS" },
        visualEffect: "war_drums"
      }
    ],
    legendaryActions: [
      { name: "War Cry", cost: 1, description: "Allies gain +2 to hit", effect: "buff:inspired:1" },
      { name: "Brutal Strike", cost: 1, description: "A devastating blow", effect: "damage:2d8+5:slashing:5" },
      { name: "Whirlwind Attack", cost: 2, description: "Attacks all adjacent enemies", effect: "damage:3d6+5:slashing:aoe" }
    ],
    arenaRequirements: { minSize: 5, maxSize: 8, shape: "rectangular", features: [], entranceCount: 2, escapeRoutes: true },
    lootTable: ["rare", "uncommon", "uncommon"],
    dialogueOnEngage: "Finally, a worthy challenge!",
    dialogueOnDefeat: "A... warrior's death... I accept..."
  },
  "vampire-spawn": {
    monsterId: "vampire-spawn",
    name: "Vampire Spawn",
    cr: 5,
    phases: [
      {
        hpThreshold: 100,
        name: "Stalking Phase",
        abilities: ["Claws", "Bite"],
        visualChanges: {},
        behaviorModifiers: { aggressiveness: 4, preferredRange: "melee", targetPriority: "highest_threat" }
      },
      {
        hpThreshold: 50,
        name: "Feeding Frenzy",
        abilities: ["Claws", "Bite", "Life Drain"],
        visualChanges: { tint: "#660000", arenaModification: "blood_mist" },
        behaviorModifiers: { aggressiveness: 7, preferredRange: "melee", targetPriority: "lowest_hp" }
      },
      {
        hpThreshold: 25,
        name: "Desperate Phase",
        abilities: ["Bite", "Life Drain", "Charm Gaze"],
        visualChanges: { scale: 0.9, tint: "#330000" },
        behaviorModifiers: { aggressiveness: 3, preferredRange: "ranged", targetPriority: "lowest_hp" }
      }
    ],
    lairActions: [
      {
        name: "Darkness Falls",
        description: "Magical darkness spreads through the area",
        triggerCondition: "hp_threshold",
        triggerValue: [50, 25],
        cooldown: 1,
        effect: { type: "terrain", areaShape: "sphere", areaSize: 30, saveDC: 13, saveType: "CON" },
        visualEffect: "darkness_spread"
      }
    ],
    legendaryActions: [
      { name: "Move", cost: 1, description: "Moves up to half speed without provoking", effect: "move:15" },
      { name: "Life Drain", cost: 2, description: "Drains life, healing the vampire", effect: "damage:2d6+3:necrotic:heal" },
      { name: "Charm Gaze", cost: 2, description: "Target must save or lose next action", effect: "control:charmed:1" }
    ],
    arenaRequirements: { minSize: 6, maxSize: 10, shape: "throne", features: [{ type: "interactive", count: 1, placement: "center", destructible: false }], entranceCount: 1, escapeRoutes: false },
    lootTable: ["rare", "rare", "uncommon"],
    dialogueOnEngage: "Your blood smells... delicious.",
    dialogueOnDefeat: "The hunger... finally ends..."
  },
  "storm-myrmidon": {
    monsterId: "storm-myrmidon",
    name: "Storm Myrmidon",
    cr: 7,
    phases: [
      {
        hpThreshold: 100,
        name: "Gathering Storm",
        abilities: ["Thunder Slam", "Lightning Strike"],
        visualChanges: {},
        behaviorModifiers: { aggressiveness: 5, preferredRange: "mixed", targetPriority: "random" }
      },
      {
        hpThreshold: 66,
        name: "Tempest Unleashed",
        abilities: ["Thunder Slam", "Lightning Strike", "Static Shock"],
        visualChanges: { scale: 1.1, tint: "#00bfff", arenaModification: "lightning_floor" },
        behaviorModifiers: { aggressiveness: 7, preferredRange: "ranged", targetPriority: "highest_threat" }
      },
      {
        hpThreshold: 33,
        name: "Eye of the Storm",
        abilities: ["Lightning Strike", "Thunderclap", "Gust of Wind"],
        visualChanges: { scale: 1.2, tint: "#1e90ff", arenaModification: "storm_vortex" },
        behaviorModifiers: { aggressiveness: 9, preferredRange: "mixed", targetPriority: "lowest_hp" }
      }
    ],
    lairActions: [
      {
        name: "Chain Lightning",
        description: "Lightning arcs between creatures",
        triggerCondition: "turn_count",
        triggerValue: 2,
        cooldown: 2,
        effect: { type: "damage", damageDice: "3d6", damageType: "lightning", areaShape: "line", areaSize: 40, saveDC: 15, saveType: "DEX" },
        visualEffect: "chain_lightning"
      }
    ],
    legendaryActions: [
      { name: "Static Shock", cost: 1, description: "Lightning chains to nearby foes", effect: "damage:1d8+4:lightning:30" },
      { name: "Gust of Wind", cost: 1, description: "Pushes target back 2 hexes", effect: "control:push:10" },
      { name: "Thunderclap", cost: 3, description: "Massive AoE thunder damage", effect: "damage:3d6+4:thunder:aoe" }
    ],
    arenaRequirements: { minSize: 7, maxSize: 12, shape: "circular", features: [{ type: "pillar", count: 4, placement: "ring", destructible: true }], entranceCount: 1, escapeRoutes: true },
    lootTable: ["rare", "rare", "rare"],
    dialogueOnEngage: "The storm answers to none but me!",
    dialogueOnDefeat: "The tempest... subsides..."
  },
  "threshold-overlord": {
    monsterId: "threshold-overlord",
    name: "Threshold Overlord",
    cr: 15,
    phases: [
      {
        hpThreshold: 100,
        name: "Reality Anchor",
        abilities: ["Void Tendril", "Reality Tear"],
        visualChanges: {},
        behaviorModifiers: { aggressiveness: 5, preferredRange: "ranged", targetPriority: "highest_threat" }
      },
      {
        hpThreshold: 75,
        name: "Dimensional Rift",
        abilities: ["Void Tendril", "Reality Tear", "Psychic Scream"],
        visualChanges: { scale: 1.1, tint: "#4b0082", arenaModification: "void_rifts" },
        behaviorModifiers: { aggressiveness: 6, preferredRange: "mixed", targetPriority: "healers" }
      },
      {
        hpThreshold: 50,
        name: "Eldritch Ascension",
        abilities: ["Reality Tear", "Psychic Scream", "Summon Echo", "Warp Reality"],
        visualChanges: { scale: 1.2, tint: "#800080", arenaModification: "reality_fracture" },
        behaviorModifiers: { aggressiveness: 8, preferredRange: "mixed", targetPriority: "lowest_hp" }
      },
      {
        hpThreshold: 25,
        name: "Final Form",
        abilities: ["Reality Tear", "Psychic Scream", "Consume Essence", "Warp Reality"],
        visualChanges: { scale: 1.4, tint: "#ff00ff", arenaModification: "void_collapse" },
        behaviorModifiers: { aggressiveness: 10, preferredRange: "melee", targetPriority: "random" }
      }
    ],
    lairActions: [
      {
        name: "Reality Warp",
        description: "The arena shifts and warps",
        triggerCondition: "phase_change",
        cooldown: 1,
        effect: { type: "terrain", areaShape: "custom", areaSize: 60, saveDC: 17, saveType: "WIS" },
        visualEffect: "reality_warp"
      },
      {
        name: "Void Pulse",
        description: "A pulse of void energy damages all",
        triggerCondition: "hp_threshold",
        triggerValue: [75, 50, 25],
        cooldown: 1,
        effect: { type: "damage", damageDice: "4d6", damageType: "psychic", areaShape: "sphere", areaSize: 30, saveDC: 17, saveType: "INT" },
        visualEffect: "void_pulse"
      }
    ],
    legendaryActions: [
      { name: "Eldritch Blast", cost: 1, description: "Beam of void energy", effect: "damage:2d10+6:force:120" },
      { name: "Summon Echo", cost: 2, description: "Summons a shadow duplicate", effect: "summon:shadow:1" },
      { name: "Warp Reality", cost: 2, description: "Teleports and disorients all nearby", effect: "control:confused:1" },
      { name: "Consume Essence", cost: 3, description: "Life drain that heals the Overlord", effect: "damage:4d6+6:necrotic:heal" }
    ],
    arenaRequirements: { minSize: 8, maxSize: 14, shape: "throne", features: [{ type: "pillar", count: 6, placement: "ring", destructible: true }, { type: "interactive", count: 1, placement: "center", destructible: false }], entranceCount: 1, escapeRoutes: false },
    lootTable: ["legendary", "rare", "rare", "rare"],
    dialogueOnEngage: "You stand at the threshold of oblivion. There is no turning back.",
    dialogueOnDefeat: "The threshold... closes... but another... will open..."
  }
};

const THEME_ENCOUNTERS: Record<string, string[]> = {
  forest: ["wolf", "goblin", "bugbear"],
  cave: ["spider", "goblin", "orc"],
  ruins: ["skeleton", "zombie", "orc"],
  mountain: ["orc", "ogre", "goblin"],
  swamp: ["zombie", "spider", "wolf"],
  crypt: ["skeleton", "zombie", "spider"],
};

const TILE_IMAGES: Record<TerrainType, string> = {
  grass: grassTile,
  forest: forestTile,
  mountain: mountainTile,
  water: waterTile,
  swamp: swampTile,
  ruins: ruinsTile,
  cave: caveTile,
  road: roadTile,
  web: webTile,
  camp: campTile,
  portal: caveTile,
};

const THEME_TERRAINS: Record<string, TerrainType[]> = {
  forest: ["grass", "forest", "forest", "forest", "water", "road"],
  cave: ["cave", "cave", "cave", "water", "web", "road"],
  ruins: ["grass", "ruins", "ruins", "road", "road", "forest"],
  mountain: ["mountain", "mountain", "grass", "road", "cave", "forest"],
  swamp: ["swamp", "swamp", "water", "water", "grass", "forest"],
  crypt: ["cave", "ruins", "ruins", "web", "road", "cave"],
};

// Simple seeded noise for deterministic object placement
function seededNoise(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 43758.5453) * 43758.5453;
  return n - Math.floor(n);
}

// Multi-octave noise for natural-looking density fields
function fractalNoise(q: number, r: number, seed: number, octaves: number = 3): number {
  let value = 0;
  let amplitude = 1;
  let frequency = 0.1;
  let maxValue = 0;
  
  for (let i = 0; i < octaves; i++) {
    value += seededNoise(q * frequency, r * frequency, seed + i * 100) * amplitude;
    maxValue += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  
  return value / maxValue;
}

function generateZoneMap(theme: string, size: "small" | "medium" | "large", encounterDensity: "low" | "medium" | "high"): HexCell[] {
  // 4x larger maps for proper exploration (area scales with r², so ~2x radius = ~4x area)
  const sizeConfig = { small: 24, medium: 36, large: 50 };
  const radius = sizeConfig[size];
  const terrains = THEME_TERRAINS[theme] || THEME_TERRAINS.forest;
  const encounterChance = { low: 0.1, medium: 0.2, high: 0.35 }[encounterDensity];
  const mapSeed = Math.floor(Math.random() * 10000);
  
  const cells: HexCell[] = [];
  const cellMap = new Map<string, HexCell>();
  const clusterSeeds: { q: number; r: number; terrain: TerrainType }[] = [];
  const numClusters = Math.floor(radius * 2.5);
  
  for (let i = 0; i < numClusters; i++) {
    clusterSeeds.push({
      q: Math.floor(seededNoise(i, 0, mapSeed) * radius * 2) - radius,
      r: Math.floor(seededNoise(i, 1, mapSeed) * radius * 2) - radius,
      terrain: terrains[Math.floor(seededNoise(i, 2, mapSeed) * terrains.length)],
    });
  }
  
  // First pass: create all cells with terrain
  for (let q = -radius; q <= radius; q++) {
    const r1 = Math.max(-radius, -q - radius);
    const r2 = Math.min(radius, -q + radius);
    for (let r = r1; r <= r2; r++) {
      let nearestCluster = clusterSeeds[0];
      let minDist = Infinity;
      for (const seed of clusterSeeds) {
        const dist = Math.abs(seed.q - q) + Math.abs(seed.r - r) + Math.abs(-seed.q - seed.r + q + r);
        if (dist < minDist) {
          minDist = dist;
          nearestCluster = seed;
        }
      }
      
      let terrain = nearestCluster.terrain;
      if (seededNoise(q, r, mapSeed + 100) < 0.2) {
        terrain = terrains[Math.floor(seededNoise(q, r, mapSeed + 200) * terrains.length)];
      }
      
      const isEdge = Math.abs(q) === radius || Math.abs(r) === radius || Math.abs(-q - r) === radius;
      const hasEncounter = !isEdge && seededNoise(q, r, mapSeed + 300) < encounterChance;
      
      const cell: HexCell = {
        q,
        r,
        terrain,
        revealed: q === 0 && r === 0,
        hasEncounter,
        hasLoot: !hasEncounter && seededNoise(q, r, mapSeed + 400) < 0.08,
        isObjective: false,
        isPortal: false,
        object: "none",
      };
      
      cells.push(cell);
      cellMap.set(`${q},${r}`, cell);
    }
  }
  
  // Second pass: BG2-style object placement using noise fields and terrain awareness
  const treeDensity = fractalNoise(0, 0, mapSeed + 500);
  const bushDensity = fractalNoise(0, 0, mapSeed + 600);
  
  for (const cell of cells) {
    if (cell.hasEncounter || cell.hasLoot || cell.q === 0 && cell.r === 0) continue;
    
    const treeNoise = fractalNoise(cell.q, cell.r, mapSeed + 500);
    const bushNoise = fractalNoise(cell.q, cell.r, mapSeed + 600);
    const rockNoise = fractalNoise(cell.q, cell.r, mapSeed + 700);
    const varietyNoise = seededNoise(cell.q, cell.r, mapSeed + 800);
    
    // Check if at terrain edge (BG2 places trees along boundaries)
    const neighbors = [
      { q: cell.q + 1, r: cell.r },
      { q: cell.q - 1, r: cell.r },
      { q: cell.q, r: cell.r + 1 },
      { q: cell.q, r: cell.r - 1 },
      { q: cell.q + 1, r: cell.r - 1 },
      { q: cell.q - 1, r: cell.r + 1 },
    ];
    
    let atTerrainEdge = false;
    let nearWater = false;
    let nearMountain = false;
    
    for (const n of neighbors) {
      const neighbor = cellMap.get(`${n.q},${n.r}`);
      if (neighbor) {
        if (neighbor.terrain !== cell.terrain) atTerrainEdge = true;
        if (neighbor.terrain === "water") nearWater = true;
        if (neighbor.terrain === "mountain" || neighbor.terrain === "cave") nearMountain = true;
      }
    }
    
    // Object placement rules based on terrain and noise
    if (cell.terrain === "forest") {
      // Dense forest: mostly trees with some variation
      if (treeNoise > 0.3) {
        cell.object = varietyNoise > 0.6 ? "tree_pine" : "tree_oak";
      } else if (bushNoise > 0.55) {
        cell.object = varietyNoise > 0.5 ? "bush" : "shrub";
      }
    } else if (cell.terrain === "grass") {
      // Grass: sparse trees at edges, occasional bushes
      if (atTerrainEdge && treeNoise > 0.5) {
        cell.object = varietyNoise > 0.5 ? "tree_oak" : "tree_pine";
      } else if (treeNoise > 0.7) {
        // Occasional lone trees in clearings
        cell.object = varietyNoise > 0.5 ? "tree_oak" : "tree_pine";
      } else if (bushNoise > 0.65) {
        cell.object = varietyNoise > 0.5 ? "bush" : "shrub";
      } else if (rockNoise > 0.8 && nearMountain) {
        cell.object = "rock_small";
      }
    } else if (cell.terrain === "mountain" || cell.terrain === "cave") {
      // Mountains/caves: rocks and boulders
      if (rockNoise > 0.4) {
        cell.object = varietyNoise > 0.6 ? "boulder" : "rock_large";
      } else if (rockNoise > 0.25) {
        cell.object = "rock_small";
      }
    } else if (cell.terrain === "swamp") {
      // Swamp: dead trees, scattered bushes
      if (treeNoise > 0.55) {
        cell.object = "tree_dead";
      } else if (bushNoise > 0.6) {
        cell.object = "shrub";
      }
    } else if (cell.terrain === "ruins") {
      // Ruins: pillars and rocks
      if (rockNoise > 0.5) {
        cell.object = varietyNoise > 0.4 ? "ruins_pillar" : "rock_large";
      } else if (bushNoise > 0.7) {
        // Overgrown ruins
        cell.object = "bush";
      }
    } else if (cell.terrain === "road") {
      // Roads: mostly clear, occasional rocks at edges
      if (atTerrainEdge && rockNoise > 0.75) {
        cell.object = "rock_small";
      }
    }
    
    // Create natural clearings - if in a low-density area, clear objects
    const clearingNoise = fractalNoise(cell.q * 0.5, cell.r * 0.5, mapSeed + 900);
    if (clearingNoise < 0.25 && cell.object !== "none") {
      // 25% chance to be in a clearing zone
      if (seededNoise(cell.q, cell.r, mapSeed + 950) > 0.3) {
        cell.object = "none";
      }
    }
  }
  
  const centerCell = cells.find(c => c.q === 0 && c.r === 0);
  if (centerCell) {
    centerCell.terrain = "camp";
    centerCell.hasEncounter = false;
    centerCell.revealed = true;
    centerCell.object = "none";
  }
  
  // Clear objects around center for camp area
  for (const cell of cells) {
    const dist = Math.abs(cell.q) + Math.abs(cell.r) + Math.abs(-cell.q - cell.r);
    if (dist <= 2) {
      cell.object = "none";
      cell.hasEncounter = false;
    }
  }
  
  const edgeCells = cells.filter(c => {
    const dist = Math.abs(c.q) + Math.abs(c.r) + Math.abs(-c.q - c.r);
    return dist >= (radius - 1) * 2 && c.terrain !== "water" && c.terrain !== "mountain";
  });
  if (edgeCells.length > 0) {
    const portalCell = edgeCells[Math.floor(seededNoise(0, 0, mapSeed + 1000) * edgeCells.length)];
    portalCell.isPortal = true;
    portalCell.terrain = "portal";
    portalCell.hasEncounter = false;
    portalCell.object = "none";
  }
  
  return cells;
}

function hexToPixel(q: number, r: number, size: number): { x: number; y: number } {
  const x = size * (3/2 * q);
  const y = size * (Math.sqrt(3)/2 * q + Math.sqrt(3) * r);
  return { x, y };
}

function getHexCorners(cx: number, cy: number, size: number): string {
  const corners: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    corners.push(`${cx + size * Math.cos(angle)},${cy + size * Math.sin(angle)}`);
  }
  return corners.join(" ");
}

function getNeighbors(q: number, r: number): { q: number; r: number }[] {
  return [
    { q: q + 1, r: r },
    { q: q - 1, r: r },
    { q: q, r: r + 1 },
    { q: q, r: r - 1 },
    { q: q + 1, r: r - 1 },
    { q: q - 1, r: r + 1 },
  ];
}

function getHexDistance(pos1: { q: number; r: number }, pos2: { q: number; r: number }): number {
  const dq = pos2.q - pos1.q;
  const dr = pos2.r - pos1.r;
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
}

function getHexDistanceFeet(pos1: { q: number; r: number }, pos2: { q: number; r: number }): number {
  return getHexDistance(pos1, pos2) * 5;
}

function getRaceSpeed(race: string): number {
  const raceSpeedMap: Record<string, number> = {
    'Dwarf': 25, 'Hill Dwarf': 25, 'Mountain Dwarf': 25,
    'Elf': 30, 'High Elf': 30, 'Wood Elf': 35, 'Drow': 30,
    'Halfling': 25, 'Lightfoot Halfling': 25, 'Stout Halfling': 25,
    'Human': 30, 'Variant Human': 30,
    'Dragonborn': 30,
    'Gnome': 25, 'Forest Gnome': 25, 'Rock Gnome': 25,
    'Half-Elf': 30,
    'Half-Orc': 30,
    'Tiefling': 30,
  };
  return raceSpeedMap[race] || 30;
}

function applyPlayerDamage(
  damage: number,
  currentHp: number,
  tempHp: number,
  maxHp: number
): { newHp: number; newTempHp: number; damageLog: string; isUnconscious: boolean; massiveDamage: boolean } {
  let remaining = damage;
  let newTempHp = tempHp;
  let damageLog = '';
  
  if (newTempHp > 0) {
    const tempAbsorbed = Math.min(remaining, newTempHp);
    newTempHp -= tempAbsorbed;
    remaining -= tempAbsorbed;
    if (tempAbsorbed > 0) {
      damageLog = ` (${tempAbsorbed} absorbed by temp HP)`;
    }
  }
  
  const newHp = Math.max(0, currentHp - remaining);
  const isUnconscious = newHp <= 0;
  const massiveDamage = remaining >= maxHp;
  
  return { newHp, newTempHp, damageLog, isUnconscious, massiveDamage };
}

function rollDeathSave(currentSaves: { successes: number; failures: number; stable: boolean }): { 
  newSaves: { successes: number; failures: number; stable: boolean };
  roll: number;
  result: 'success' | 'failure' | 'critical_success' | 'critical_failure' | 'stable' | 'dead';
  message: string;
} {
  const roll = Math.floor(Math.random() * 20) + 1;
  let newSaves = { ...currentSaves };
  let result: 'success' | 'failure' | 'critical_success' | 'critical_failure' | 'stable' | 'dead';
  let message: string;
  
  if (roll === 20) {
    result = 'critical_success';
    message = `CRITICAL SUCCESS on death save! Player regains consciousness with 1 HP!`;
    newSaves = { successes: 0, failures: 0, stable: false };
  } else if (roll === 1) {
    result = 'critical_failure';
    newSaves.failures += 2;
    if (newSaves.failures >= 3) {
      result = 'dead';
      message = `CRITICAL FAILURE on death save! Player has died!`;
    } else {
      message = `CRITICAL FAILURE on death save! (${newSaves.failures}/3 failures)`;
    }
  } else if (roll >= 10) {
    newSaves.successes += 1;
    if (newSaves.successes >= 3) {
      result = 'stable';
      newSaves.stable = true;
      message = `Death save SUCCESS! Player is now stable.`;
    } else {
      result = 'success';
      message = `Death save SUCCESS (${newSaves.successes}/3 successes)`;
    }
  } else {
    newSaves.failures += 1;
    if (newSaves.failures >= 3) {
      result = 'dead';
      message = `Death save FAILURE! Player has died!`;
    } else {
      result = 'failure';
      message = `Death save FAILURE (${newSaves.failures}/3 failures)`;
    }
  }
  
  return { newSaves, roll, result, message };
}

function calculateSavingThrow(
  abilityScore: number,
  proficiencyBonus: number,
  isProficient: boolean,
  extraBonus: number = 0
): number {
  const abilityMod = getAbilityModifier(abilityScore);
  return abilityMod + (isProficient ? proficiencyBonus : 0) + extraBonus;
}

function rollConcentrationCheck(
  damage: number,
  constitutionMod: number,
  proficiencyBonus: number,
  isProficientInCon: boolean
): { success: boolean; roll: number; total: number; dc: number; message: string } {
  const dc = Math.max(10, Math.floor(damage / 2));
  const roll = Math.floor(Math.random() * 20) + 1;
  const saveBonus = calculateSavingThrow(10 + constitutionMod * 2, proficiencyBonus, isProficientInCon);
  const total = roll + saveBonus;
  
  if (roll === 1) {
    return { success: false, roll, total, dc, message: `Concentration FAILED (Natural 1)!` };
  }
  if (roll === 20) {
    return { success: true, roll, total, dc, message: `Concentration maintained (Natural 20)!` };
  }
  
  const success = total >= dc;
  return {
    success,
    roll,
    total,
    dc,
    message: success 
      ? `Concentration maintained (${total} vs DC ${dc})`
      : `Concentration BROKEN (${total} vs DC ${dc})!`
  };
}

type RollAdvantageType = 'normal' | 'advantage' | 'disadvantage';

interface D20RollResult {
  roll: number;
  roll1: number;
  roll2: number;
  rollType: RollAdvantageType;
  isCritical: boolean;
  isCriticalFail: boolean;
  logPrefix: string;
}

function rollD20WithAdvantage(
  hasAdvantage: boolean,
  hasDisadvantage: boolean,
  advantageReason?: string,
  disadvantageReason?: string
): D20RollResult {
  const roll1 = Math.floor(Math.random() * 20) + 1;
  const roll2 = Math.floor(Math.random() * 20) + 1;
  
  let rollType: RollAdvantageType = 'normal';
  let roll: number;
  let logPrefix = '';
  
  if (hasAdvantage && hasDisadvantage) {
    roll = roll1;
    rollType = 'normal';
    logPrefix = '(Advantage and disadvantage cancel out) ';
  } else if (hasAdvantage) {
    roll = Math.max(roll1, roll2);
    rollType = 'advantage';
    logPrefix = advantageReason 
      ? `(Advantage from ${advantageReason}: ${roll1}, ${roll2} → ${roll}) `
      : `(Advantage: ${roll1}, ${roll2} → ${roll}) `;
  } else if (hasDisadvantage) {
    roll = Math.min(roll1, roll2);
    rollType = 'disadvantage';
    logPrefix = disadvantageReason
      ? `(Disadvantage from ${disadvantageReason}: ${roll1}, ${roll2} → ${roll}) `
      : `(Disadvantage: ${roll1}, ${roll2} → ${roll}) `;
  } else {
    roll = roll1;
    rollType = 'normal';
  }
  
  return {
    roll,
    roll1,
    roll2,
    rollType,
    isCritical: roll === 20,
    isCriticalFail: roll === 1,
    logPrefix
  };
}

function rollCompanionDeathSave(
  currentSaves: { successes: number; failures: number; stable: boolean },
  companionName: string
): { 
  newSaves: { successes: number; failures: number; stable: boolean };
  roll: number;
  result: 'success' | 'failure' | 'critical_success' | 'critical_failure' | 'stable' | 'dead';
  message: string;
  regainedConsciousness: boolean;
  newHp: number;
} {
  const roll = Math.floor(Math.random() * 20) + 1;
  let newSaves = { ...currentSaves };
  let result: 'success' | 'failure' | 'critical_success' | 'critical_failure' | 'stable' | 'dead';
  let message: string;
  let regainedConsciousness = false;
  let newHp = 0;
  
  if (roll === 20) {
    result = 'critical_success';
    message = `CRITICAL SUCCESS! ${companionName} regains consciousness with 1 HP!`;
    newSaves = { successes: 0, failures: 0, stable: false };
    regainedConsciousness = true;
    newHp = 1;
  } else if (roll === 1) {
    result = 'critical_failure';
    newSaves.failures += 2;
    if (newSaves.failures >= 3) {
      result = 'dead';
      message = `CRITICAL FAILURE on death save! ${companionName} has died!`;
    } else {
      message = `CRITICAL FAILURE on death save! ${companionName} has ${newSaves.failures}/3 failures!`;
    }
  } else if (roll >= 10) {
    newSaves.successes += 1;
    if (newSaves.successes >= 3) {
      result = 'stable';
      newSaves.stable = true;
      message = `Death save SUCCESS! ${companionName} is now stable.`;
    } else {
      result = 'success';
      message = `${companionName} death save SUCCESS (${newSaves.successes}/3 successes)`;
    }
  } else {
    newSaves.failures += 1;
    if (newSaves.failures >= 3) {
      result = 'dead';
      message = `Death save FAILURE! ${companionName} has died!`;
    } else {
      result = 'failure';
      message = `${companionName} death save FAILURE (${newSaves.failures}/3 failures)`;
    }
  }
  
  return { newSaves, roll, result, message, regainedConsciousness, newHp };
}

function applyCompanionDamage(
  companion: CombatCompanion,
  damage: number,
  isCritical: boolean = false
): { 
  updatedCompanion: CombatCompanion; 
  damageLog: string; 
  becameUnconscious: boolean;
  died: boolean;
  concentrationBroken: boolean;
  concentrationMessage?: string;
} {
  let remaining = damage;
  let newTempHp = companion.temporaryHp;
  let damageLog = '';
  let concentrationBroken = false;
  let concentrationMessage: string | undefined;
  
  if (newTempHp > 0) {
    const tempAbsorbed = Math.min(remaining, newTempHp);
    newTempHp -= tempAbsorbed;
    remaining -= tempAbsorbed;
    if (tempAbsorbed > 0) {
      damageLog = ` (${tempAbsorbed} absorbed by temp HP)`;
    }
  }
  
  const wasUnconscious = companion.isUnconscious;
  const newHp = Math.max(0, companion.currentHp - remaining);
  const becameUnconscious = newHp <= 0 && !wasUnconscious;
  
  let newDeathSaves = { ...companion.deathSaves };
  let died = false;
  
  if (wasUnconscious && damage > 0 && !companion.deathSaves.stable) {
    const autoFailures = isCritical ? 2 : 1;
    newDeathSaves.failures += autoFailures;
    damageLog += isCritical 
      ? ` (Critical hit on unconscious - 2 automatic death save failures!)`
      : ` (Damage while unconscious - automatic death save failure!)`;
    if (newDeathSaves.failures >= 3) {
      died = true;
    }
  }
  
  if (remaining >= companion.maxHp && !wasUnconscious) {
    died = true;
    damageLog += ` (MASSIVE DAMAGE - instant death!)`;
  }
  
  if (companion.concentration && damage > 0 && !died) {
    const conMod = Math.floor((companion.abilityScores.con - 10) / 2);
    const profBonus = Math.floor((companion.level - 1) / 4) + 2;
    const isProficientCon = companion.class.toLowerCase() === 'fighter' || 
                            companion.class.toLowerCase() === 'sorcerer';
    const concResult = rollConcentrationCheck(damage, conMod, profBonus, isProficientCon);
    concentrationMessage = `${companion.name}: ${concResult.message}`;
    if (!concResult.success) {
      concentrationBroken = true;
    }
  }
  
  const updatedCompanion: CombatCompanion = {
    ...companion,
    currentHp: newHp,
    temporaryHp: newTempHp,
    isUnconscious: newHp <= 0 || companion.isUnconscious,
    isActive: !died,
    deathSaves: newDeathSaves,
    concentration: concentrationBroken ? undefined : companion.concentration,
  };
  
  return { updatedCompanion, damageLog, becameUnconscious, died, concentrationBroken, concentrationMessage };
}

function isInAttackRange(
  attackerPos: { q: number; r: number },
  targetPos: { q: number; r: number },
  attack: { range?: { type: string; normal: number; long?: number } }
): { inRange: boolean; inLongRange: boolean; distanceFeet: number } {
  const distanceFeet = getHexDistanceFeet(attackerPos, targetPos);
  const range = attack.range || { type: 'melee', normal: 5 };
  
  if (range.type === 'melee' || range.type === 'touch' || range.type === 'reach') {
    return { inRange: distanceFeet <= range.normal, inLongRange: false, distanceFeet };
  }
  
  const inNormalRange = distanceFeet <= range.normal;
  const inLongRange = !inNormalRange && range.long ? distanceFeet <= range.long : false;
  return { inRange: inNormalRange || inLongRange, inLongRange, distanceFeet };
}

function findBestAttack(
  enemy: CombatEnemy,
  targetPos: { q: number; r: number }
): { attack: typeof enemy.attacks[0]; inRange: boolean; inLongRange: boolean; distanceFeet: number } | null {
  if (!enemy.attacks.length) return null;
  
  let bestAttack = null;
  let bestResult = null;
  
  for (const attack of enemy.attacks) {
    const result = isInAttackRange(enemy.position, targetPos, attack);
    if (result.inRange) {
      if (!bestAttack || !result.inLongRange) {
        bestAttack = attack;
        bestResult = result;
        if (!result.inLongRange) break;
      }
    }
  }
  
  if (bestAttack && bestResult) {
    return { attack: bestAttack, ...bestResult };
  }
  
  return { attack: enemy.attacks[0], inRange: false, inLongRange: false, distanceFeet: getHexDistanceFeet(enemy.position, targetPos) };
}

function moveEnemyTowardTarget(
  enemy: CombatEnemy,
  targetPos: { q: number; r: number },
  mapCells: HexCell[],
  allEnemies: CombatEnemy[],
  additionalOccupied?: Set<string>
): { newPosition: { q: number; r: number }; movementUsed: number; moved: boolean } {
  const speed = enemy.movementRemaining || enemy.speed || 30;
  const maxHexes = Math.floor(speed / 5);
  
  let currentPos = { ...enemy.position };
  let hexesMoved = 0;
  
  const occupiedPositions = new Set<string>(additionalOccupied || []);
  for (const e of allEnemies) {
    if (e.id !== enemy.id && e.isActive) {
      occupiedPositions.add(`${e.position.q},${e.position.r}`);
    }
  }
  occupiedPositions.add(`${targetPos.q},${targetPos.r}`);
  
  while (hexesMoved < maxHexes) {
    const currentDist = getHexDistance(currentPos, targetPos);
    if (currentDist <= 1) break;
    
    const neighbors = getNeighbors(currentPos.q, currentPos.r);
    let bestNeighbor: { q: number; r: number } | null = null;
    let bestDist = currentDist;
    
    for (const neighbor of neighbors) {
      const neighborKey = `${neighbor.q},${neighbor.r}`;
      if (occupiedPositions.has(neighborKey)) continue;
      
      const cell = mapCells.find(c => c.q === neighbor.q && c.r === neighbor.r);
      if (!cell || cell.terrain === 'water' || cell.terrain === 'mountain') continue;
      
      const dist = getHexDistance(neighbor, targetPos);
      if (dist < bestDist) {
        bestDist = dist;
        bestNeighbor = neighbor;
      }
    }
    
    if (!bestNeighbor) break;
    
    occupiedPositions.delete(`${currentPos.q},${currentPos.r}`);
    currentPos = bestNeighbor;
    occupiedPositions.add(`${currentPos.q},${currentPos.r}`);
    hexesMoved++;
  }
  
  return {
    newPosition: currentPos,
    movementUsed: hexesMoved * 5,
    moved: hexesMoved > 0,
  };
}

const QUEST_TEMPLATES: QuestTemplate[] = [
  {
    id: "spider-den",
    name: "The Webbed Hollow",
    description: "Giant spiders have infested the old mine shaft. Clear them out before they spread to the village.",
    patronId: "eldric",
    difficulty: "starter",
    zones: [
      { name: "Forest Path", theme: "forest", size: "small", encounterDensity: "low" },
      { name: "Mine Entrance", theme: "cave", size: "medium", encounterDensity: "medium", portalGateItem: "Spider Silk" },
      { name: "Spider Nest", theme: "cave", size: "medium", encounterDensity: "high" }
    ],
    objectives: [
      { id: "kill-spiders", type: "kill", target: "Giant Spider", count: 8, current: 0 },
      { id: "collect-silk", type: "collect", target: "Spider Silk", count: 3, current: 0 },
      { id: "clear-nest", type: "explore", target: "Spider Nest", count: 1, current: 0 }
    ],
    rewards: { gold: 50, xp: 150 }
  },
  {
    id: "lost-tome",
    name: "The Scholar's Pursuit",
    description: "An ancient tome of considerable power was lost in the ruins. Recover it before darker forces do.",
    patronId: "lirael",
    difficulty: "starter",
    zones: [
      { name: "Overgrown Road", theme: "forest", size: "small", encounterDensity: "low" },
      { name: "Crumbling Library", theme: "ruins", size: "medium", encounterDensity: "medium" }
    ],
    objectives: [
      { id: "find-tome", type: "collect", target: "Ancient Tome", count: 1, current: 0 },
      { id: "kill-guardians", type: "kill", target: "Animated Armor", count: 4, current: 0 }
    ],
    rewards: { gold: 40, xp: 120, items: ["Scroll of Identify"] }
  },
  {
    id: "stolen-gems",
    name: "The Glittering Trail",
    description: "A shipment of gems was stolen by goblins. Track them to their hideout and recover what you can.",
    patronId: "pip",
    difficulty: "starter",
    zones: [
      { name: "Rocky Hills", theme: "mountain", size: "small", encounterDensity: "low" },
      { name: "Goblin Warren", theme: "cave", size: "medium", encounterDensity: "high" }
    ],
    objectives: [
      { id: "recover-gems", type: "collect", target: "Stolen Gems", count: 5, current: 0 },
      { id: "kill-goblins", type: "kill", target: "Goblin", count: 10, current: 0 }
    ],
    rewards: { gold: 75, xp: 130 }
  },
  {
    id: "cave-collapse",
    name: "The Hollow Deep",
    description: "Strange tremors have been felt in the old dwarven tunnels. Investigate and stabilize the passages.",
    patronId: "thrain",
    difficulty: "starter",
    zones: [
      { name: "Mountain Pass", theme: "mountain", size: "small", encounterDensity: "low" },
      { name: "Dwarven Tunnels", theme: "cave", size: "large", encounterDensity: "medium" }
    ],
    objectives: [
      { id: "explore-tunnels", type: "explore", target: "Unstable Chamber", count: 3, current: 0 },
      { id: "kill-creatures", type: "kill", target: "Cave Creature", count: 6, current: 0 }
    ],
    rewards: { gold: 60, xp: 140, items: ["Dwarven Mining Pick"] }
  },
  {
    id: "spider-queen",
    name: "The Echo Spider Queen",
    description: "The source of the spider infestation has been found - a massive Echo-corrupted Spider Queen lurks in the deepest cavern.",
    patronId: "eldric",
    difficulty: "boss",
    bossId: "echo-spider-queen",
    bossImage: spiderQueenBoss,
    unlockRequirement: { bossesSlain: 0 },
    zones: [
      { name: "Darkened Tunnels", theme: "cave", size: "medium", encounterDensity: "medium" },
      { name: "Web-Choked Cavern", theme: "cave", size: "medium", encounterDensity: "high", portalGateItem: "Queen's Egg Sac" },
      { name: "The Queen's Lair", theme: "cave", size: "large", encounterDensity: "low" }
    ],
    objectives: [
      { id: "reach-lair", type: "explore", target: "Queen's Lair", count: 1, current: 0 },
      { id: "slay-queen", type: "boss", target: "Echo Spider Queen", count: 1, current: 0 }
    ],
    rewards: { gold: 200, xp: 500, items: ["Spider Queen's Fang", "Cloak of Arachnida"] }
  },
  {
    id: "orc-warlord",
    name: "The Ironclad Tyrant",
    description: "An orc warlord touched by the Echo has united the scattered tribes. End his reign before his army marches.",
    patronId: "thrain",
    difficulty: "boss",
    bossId: "ironclad-warlord",
    bossImage: orcWarlordBoss,
    unlockRequirement: { bossesSlain: 1 },
    zones: [
      { name: "Scorched Foothills", theme: "mountain", size: "medium", encounterDensity: "medium" },
      { name: "War Camp", theme: "ruins", size: "large", encounterDensity: "high", portalGateItem: "Warlord's Banner" },
      { name: "Iron Throne", theme: "ruins", size: "medium", encounterDensity: "low" }
    ],
    objectives: [
      { id: "breach-camp", type: "explore", target: "War Camp", count: 1, current: 0 },
      { id: "slay-warlord", type: "boss", target: "Ironclad Warlord", count: 1, current: 0 }
    ],
    rewards: { gold: 300, xp: 750, items: ["Ironclad Greataxe", "Warlord's Helm"] }
  },
  {
    id: "vampire-spawn",
    name: "The Crimson Hunger",
    description: "A vampire spawn has taken residence in the old crypt, creating more undead each night.",
    patronId: "lirael",
    difficulty: "boss",
    bossId: "vampire-spawn",
    bossImage: vampireSpawnBoss,
    unlockRequirement: { bossesSlain: 2 },
    zones: [
      { name: "Haunted Road", theme: "swamp", size: "small", encounterDensity: "medium" },
      { name: "Forgotten Cemetery", theme: "ruins", size: "medium", encounterDensity: "high", portalGateItem: "Crypt Key" },
      { name: "Vampire's Sanctum", theme: "crypt", size: "medium", encounterDensity: "low" }
    ],
    objectives: [
      { id: "find-sanctum", type: "explore", target: "Vampire's Sanctum", count: 1, current: 0 },
      { id: "slay-vampire", type: "boss", target: "Vampire Spawn", count: 1, current: 0 }
    ],
    rewards: { gold: 350, xp: 900, items: ["Blooddrinker Blade", "Amulet of Night"] }
  },
  {
    id: "storm-elemental",
    name: "The Tempest's Heart",
    description: "A storm elemental myrmidon has claimed the mountain peak. The eternal storm threatens all below.",
    patronId: "pip",
    difficulty: "boss",
    bossId: "storm-myrmidon",
    bossImage: stormElementalBoss,
    unlockRequirement: { bossesSlain: 3 },
    zones: [
      { name: "Thunder Path", theme: "mountain", size: "medium", encounterDensity: "medium" },
      { name: "Lightning Spire", theme: "mountain", size: "medium", encounterDensity: "high", portalGateItem: "Storm Crystal" },
      { name: "Eye of the Storm", theme: "mountain", size: "large", encounterDensity: "low" }
    ],
    objectives: [
      { id: "reach-eye", type: "explore", target: "Eye of the Storm", count: 1, current: 0 },
      { id: "slay-elemental", type: "boss", target: "Storm Myrmidon", count: 1, current: 0 }
    ],
    rewards: { gold: 400, xp: 1100, items: ["Stormcaller Staff", "Boots of Lightning"] }
  },
  {
    id: "threshold-overlord",
    name: "The Echoing Threshold",
    description: "The barrier between worlds weakens. An ancient entity stirs in the void beyond. End this threat once and for all.",
    patronId: "grom",
    difficulty: "boss",
    bossId: "threshold-overlord",
    bossImage: thresholdOverlordBoss,
    unlockRequirement: { bossesSlain: 4 },
    zones: [
      { name: "The Fraying Edge", theme: "ruins", size: "large", encounterDensity: "high" },
      { name: "The Void Breach", theme: "crypt", size: "large", encounterDensity: "high", portalGateItem: "Shard of Reality" },
      { name: "The Threshold Nexus", theme: "ruins", size: "large", encounterDensity: "low" }
    ],
    objectives: [
      { id: "reach-nexus", type: "explore", target: "The Threshold Nexus", count: 1, current: 0 },
      { id: "slay-overlord", type: "boss", target: "Threshold Overlord", count: 1, current: 0 }
    ],
    rewards: { gold: 1000, xp: 5000, items: ["Crown of the Threshold", "Reality Anchor", "Overlord's Essence"] }
  }
];

const NPCS: NPC[] = [
  {
    id: "eldric",
    name: "Eldric Thornwood",
    title: "Veteran Ranger",
    portrait: eldricPortrait,
    role: "patron",
    greeting: "The wilds grow darker each day. If you've steel in your spine and wits about you, I've work that needs doing.",
    questIds: ["spider-den", "spider-queen"]
  },
  {
    id: "lirael",
    name: "Lirael Moonwhisper",
    title: "Scholar of the Arcane",
    portrait: liraelPortrait,
    role: "patron",
    greeting: "Ah, a curious soul! The Threshold holds many secrets... and I would see them uncovered before less scrupulous hands claim them.",
    questIds: ["lost-tome", "vampire-spawn"]
  },
  {
    id: "pip",
    name: "Pip Quickfingers",
    title: "Acquisitions Specialist",
    portrait: pipPortrait,
    role: "patron",
    greeting: "*grins* Don't let the size fool you - I know every shadow in this realm. Got a job that needs... discretion?",
    questIds: ["stolen-gems", "storm-elemental"]
  },
  {
    id: "thrain",
    name: "Thrain Irondelve",
    title: "Mining Guildmaster",
    portrait: thrainPortrait,
    role: "patron",
    greeting: "*wipes soot from brow* The deep places call, adventurer. There's ore to be found and creatures to be cleared.",
    questIds: ["cave-collapse", "orc-warlord"]
  },
  {
    id: "grom",
    name: "Grom",
    title: "Barkeep of The Hearth",
    portrait: gromPortrait,
    role: "barkeep",
    greeting: "Welcome to The Hearth's Whisper. Ale's cold, fire's warm, and I don't ask questions. What'll it be?",
    questIds: ["threshold-overlord"]
  },
  {
    id: "silas",
    name: "Silas Shadowmere",
    title: "Purveyor of Curiosities",
    portrait: silasPortrait,
    role: "merchant",
    greeting: "*glances around* You look like someone who appreciates... special merchandise. Step closer, friend.",
    inventory: [
      { name: "Potion of Healing", type: "consumable", price: 50, description: "Heals 2d4+2 HP", rarity: "common" },
      { name: "Potion of Greater Healing", type: "consumable", price: 150, description: "Heals 4d4+4 HP", rarity: "uncommon" },
      { name: "Antidote", type: "consumable", price: 25, description: "Cures poison condition", rarity: "common" },
      { name: "Oil of Sharpness", type: "consumable", price: 100, description: "+1 to attack rolls for 1 hour", rarity: "uncommon" },
      { name: "Scroll of Protection", type: "consumable", price: 75, description: "Protection from evil and good", rarity: "uncommon" },
      { name: "Bag of Holding", type: "wondrous", price: 500, description: "Holds up to 500 lbs", rarity: "rare" }
    ]
  }
];

interface ThresholdSessionData {
  session: {
    id: string;
    characterId: string;
    bossesSlain: string[];
    activeQuestId: string | null;
    questProgress: Record<string, QuestObjective[]>;
    gold: number;
    innBuffs: string[];
    purchasedItems: string[];
    completedQuests: string[];
  };
  character: Character;
}

async function getThresholdSession(characterId: string): Promise<ThresholdSessionData> {
  const res = await fetch(`/api/threshold/${characterId}`);
  if (!res.ok) throw new Error("Failed to fetch threshold session");
  return res.json();
}

async function acceptQuest(characterId: string, questId: string, objectives: QuestObjective[]): Promise<any> {
  const res = await fetch(`/api/threshold/${characterId}/accept-quest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ questId, objectives }),
  });
  if (!res.ok) throw new Error("Failed to accept quest");
  return res.json();
}

async function purchaseItem(characterId: string, itemName: string, price: number): Promise<any> {
  const res = await fetch(`/api/threshold/${characterId}/purchase`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ itemName, price }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Failed to purchase");
  }
  return res.json();
}

export default function EchoingThreshold() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  
  const [selectedNpc, setSelectedNpc] = useState<NPC | null>(null);
  const [showQuestDialog, setShowQuestDialog] = useState(false);
  const [selectedQuest, setSelectedQuest] = useState<QuestTemplate | null>(null);
  const [showMerchantDialog, setShowMerchantDialog] = useState(false);
  const [showQuestLog, setShowQuestLog] = useState(false);
  
  const [gameMode, setGameMode] = useState<"inn" | "exploration" | "combat" | "quest_exploration">("inn");
  const [mapState, setMapState] = useState<MapState | null>(null);
  const [hoveredHex, setHoveredHex] = useState<HexCell | null>(null);
  const [movementRange, setMovementRange] = useState<Set<string>>(new Set());
  const [showPortalDialog, setShowPortalDialog] = useState(false);
  const [pendingZoneTransition, setPendingZoneTransition] = useState<{ zoneIndex: number; zoneName: string } | null>(null);
  const [combatState, setCombatState] = useState<CombatState | null>(null);
  const [selectedEnemy, setSelectedEnemy] = useState<CombatEnemy | null>(null);
  const [victoryRewards, setVictoryRewards] = useState<{
    claimId: string;
    xp: number;
    gold: number;
    items: { 
      name: string; 
      rarity: string; 
      value?: number; 
      description?: string; 
      category?: string;
      damage?: string;
      damageType?: string;
      properties?: string[];
      acBase?: number;
      acBonus?: number;
      acDexBonus?: boolean;
      maxDexBonus?: number;
      armorType?: string;
      weight?: number;
      magical?: boolean;
    }[];
    components: BeastComponent[];
    defeatedEnemies: string[];
    xpBreakdown?: {
      totalXp: number;
      partySize: number;
      xpPerMember: number;
      monsterXp: { name: string; xp: number }[];
    };
  } | null>(null);
  const [isClaimingRewards, setIsClaimingRewards] = useState(false);
  const [showDefeatDialog, setShowDefeatDialog] = useState(false);
  const [targetedInteractable, setTargetedInteractable] = useState<{ hex: HexCell; type: 'chest' | 'portal' | 'door' } | null>(null);
  const [showLootDialog, setShowLootDialog] = useState(false);
  const [currentLoot, setCurrentLoot] = useState<Array<{ name: string; type: string; quantity: number; rarity?: string }>>([]);
  const [partyMembers, setPartyMembers] = useState<Companion[]>([]);
  const [showCompanionDialog, setShowCompanionDialog] = useState(false);
  const [selectedCompanion, setSelectedCompanion] = useState<Companion | null>(null);
  const [useNewExploration, setUseNewExploration] = useState(true);
  const [explorationBiome, setExplorationBiome] = useState<BiomeType>("forest");
  const [explorationSeed, setExplorationSeed] = useState<number | null>(null);
  const [currentQuestZone, setCurrentQuestZone] = useState<MapZone | null>(null);
  const [currentPlannedEncounters, setCurrentPlannedEncounters] = useState<Array<{
    id: string;
    hexPosition: { q: number; r: number };
    difficulty: string;
    monsterIds: string[];
    triggerRadius: number;
    triggered: boolean;
  }>>([]);
  const [currentPortalData, setCurrentPortalData] = useState<Array<{
    id: string;
    type: 'entrance' | 'exit' | 'locked' | 'bidirectional';
    position: { q: number; r: number };
    targetZoneId?: string;
    isLocked: boolean;
  }>>([]);
  const [gameTime, setGameTime] = useState<GameTime>(() => getGameTimeFromReal());
  
  const combatController = useCombatController({
    onVictory: (defeatedEnemies, totalXP) => {
      console.log('[NEW ENGINE] Victory!', defeatedEnemies.length, 'enemies defeated,', totalXP, 'XP');
    },
    onDefeat: () => {
      console.log('[NEW ENGINE] Defeat!');
    },
    onCombatLog: (message) => {
      console.log('[NEW ENGINE Combat]:', message);
    }
  });
  
  const [turnProgressState, setTurnProgressState] = useState<{
    isVisible: boolean;
    currentActor: { name: string; type: 'enemy' | 'companion' | 'player'; portraitUrl?: string } | null;
    actionMessage: string;
    progress: number;
  }>({
    isVisible: false,
    currentActor: null,
    actionMessage: '',
    progress: 0,
  });
  
  const animateTurnProgressGlobal = useCallback(async (
    actor: { name: string; type: 'enemy' | 'companion' | 'player'; portraitUrl?: string },
    actionMessage: string,
    durationMs: number = 1500
  ): Promise<void> => {
    console.log('[TURN PROGRESS] Showing wheel for:', actor.name, 'duration:', durationMs);
    return new Promise((resolve) => {
      const startTime = Date.now();
      const updateProgress = () => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(100, (elapsed / durationMs) * 100);
        
        setTurnProgressState({
          isVisible: true,
          currentActor: actor,
          actionMessage,
          progress,
        });
        
        if (progress < 100) {
          requestAnimationFrame(updateProgress);
        } else {
          resolve();
        }
      };
      updateProgress();
    });
  }, []);
  
  const hideTurnProgressGlobal = useCallback(() => {
    setTurnProgressState({
      isVisible: false,
      currentActor: null,
      actionMessage: '',
      progress: 0,
    });
  }, []);
  
  useEffect(() => {
    const interval = setInterval(() => {
      setGameTime(getGameTimeFromReal());
    }, 60000);
    return () => clearInterval(interval);
  }, []);
  
  const bossPhaseControllerRef = useRef<BossPhaseController | null>(null);
  const bossListenerUnsubscribeRef = useRef<(() => void) | null>(null);
  const vfxManagerRef = useRef<VFXManager | null>(null);
  const sceneManagerRef = useRef<SceneLayerManager | null>(null);
  const visualComposerRef = useRef<VisualSceneComposer | null>(null);
  
  if (!vfxManagerRef.current) {
    vfxManagerRef.current = new VFXManager();
  }
  const vfxManager = vfxManagerRef.current;
  
  if (!sceneManagerRef.current) {
    sceneManagerRef.current = new SceneLayerManager('haunted_forest');
    sceneManagerRef.current.generateGroundLayer(15, 12, 40);
    sceneManagerRef.current.generateDecorations(15, 12, 40, 0.25);
    sceneManagerRef.current.addLightSource(400, 350, { radius: 150, color: '#ffaa44', flicker: true });
  }
  const sceneManager = sceneManagerRef.current;
  
  if (!visualComposerRef.current) {
    visualComposerRef.current = new VisualSceneComposer({
      biome: 'forest',
      mapWidth: 55,
      mapHeight: 45,
      hexSize: 45,
      decorationDensity: 0.3,
    });
    visualComposerRef.current.initialize();
  }
  const visualComposer = visualComposerRef.current;
  const [, setVfxTick] = useState(0);
  
  useEffect(() => {
    if (gameMode !== 'combat' && gameMode !== 'exploration') return;
    
    let lastTime = performance.now();
    let animationId: number;
    
    const updateScene = () => {
      const now = performance.now();
      const deltaMs = now - lastTime;
      lastTime = now;
      
      if (gameMode === 'combat') {
        vfxManager.update(deltaMs);
      }
      visualComposer.update(deltaMs);
      setVfxTick(t => t + 1);
      animationId = requestAnimationFrame(updateScene);
    };
    
    animationId = requestAnimationFrame(updateScene);
    
    return () => {
      if (animationId) {
        cancelAnimationFrame(animationId);
      }
    };
  }, [gameMode, vfxManager, visualComposer]);
  
  useEffect(() => {
    if (!mapState) return;
    
    const zoneIndex = mapState.zoneIndex ?? 0;
    const zoneMap: Record<number, ZoneType> = {
      0: 'haunted_forest',
      1: 'frozen_caverns',
      2: 'ruined_temple',
      3: 'boss_arena',
    };
    
    const biomeMap: Record<number, ComposerBiomeType> = {
      0: 'forest',
      1: 'cavern',
      2: 'ruins',
      3: 'boss_arena',
    };
    
    const newZone = zoneMap[zoneIndex] || 'haunted_forest';
    const newBiome = biomeMap[zoneIndex] || 'forest';
    
    visualComposer.setBiome(newBiome);
    
    if (sceneManager.getState().zone !== newZone) {
      sceneManager.setZone(newZone);
      sceneManager.generateGroundLayer(15, 12, 40);
      sceneManager.generateDecorations(15, 12, 40, 0.25);
      
      if (newZone === 'haunted_forest') {
        sceneManager.addLightSource(400, 350, { radius: 80, color: '#44ff88', flicker: true, flickerAmount: 0.3 });
      } else if (newZone === 'frozen_caverns') {
        sceneManager.addLightSource(300, 300, { radius: 120, color: '#88ccff', flicker: false });
        sceneManager.addLightSource(500, 400, { radius: 100, color: '#aaddff', flicker: true, flickerAmount: 0.1 });
      } else if (newZone === 'ruined_temple') {
        sceneManager.addLightSource(200, 250, { radius: 60, color: '#ffaa44', flicker: true });
        sceneManager.addLightSource(400, 350, { radius: 80, color: '#ffaa44', flicker: true });
        sceneManager.addLightSource(600, 300, { radius: 60, color: '#ffaa44', flicker: true });
      } else if (newZone === 'boss_arena') {
        sceneManager.addLightSource(400, 350, { radius: 200, color: '#ff4444', flicker: true, flickerAmount: 0.4 });
      }
    }
  }, [mapState, sceneManager, visualComposer]);
  
  const [bossPhaseState, setBossPhaseState] = useState<{
    currentPhase: string;
    phaseIndex: number;
    arenaModifications: ArenaModification[];
    activeEffects: BossActiveEffect[];
    legendaryActionsRemaining: number;
    lairActionReady: boolean;
  } | null>(null);
  
  const [activityLog, setActivityLog] = useState<CombatLogEntry[]>([]);
  const [encounteredMonsters, setEncounteredMonsters] = useState<Set<string>>(new Set());
  const [showMonsterManual, setShowMonsterManual] = useState(false);
  const [selectedMonsterEntry, setSelectedMonsterEntry] = useState<string | null>(null);
  
  const { rolls: diceRolls, addRoll: addDiceRoll } = useDiceRollFeed();
  const lastCombatLogLengthRef = useRef(0);
  
  const addActivityLog = useCallback((message: string, type: CombatLogEntry['type'] = 'system', details?: CombatLogEntry['details']) => {
    setActivityLog(prev => [...prev.slice(-50), {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      message,
      type,
      timestamp: Date.now(),
      details
    }]);
  }, []);
  
  useEffect(() => {
    if (combatState && combatState.combatLog.length > lastCombatLogLengthRef.current) {
      const newEntries = combatState.combatLog.slice(lastCombatLogLengthRef.current);
      newEntries.forEach(msg => {
        const type: CombatLogEntry['type'] = msg.toLowerCase().includes('damage') || msg.toLowerCase().includes('hit') 
          ? 'damage' 
          : msg.toLowerCase().includes('heal') || msg.toLowerCase().includes('restore')
          ? 'heal'
          : msg.toLowerCase().includes('defeat') || msg.toLowerCase().includes('fallen') || msg.toLowerCase().includes('slain')
          ? 'death'
          : 'combat';
        addActivityLog(msg, type);
      });
      lastCombatLogLengthRef.current = combatState.combatLog.length;
    } else if (!combatState) {
      lastCombatLogLengthRef.current = 0;
    }
  }, [combatState?.combatLog.length, addActivityLog]);

  const handleQuestEvent = useCallback((event: QuestEvent) => {
    switch (event.type) {
      case 'zone_enter':
        toast({
          title: `Entering ${event.data.zoneName as string}`,
          description: event.data.isBossZone ? "The boss awaits..." : "Explore carefully.",
        });
        addActivityLog(`Entered ${event.data.zoneName as string}`, 'exploration');
        break;
      case 'encounter_triggered':
        toast({
          title: "Encounter!",
          description: `${event.data.enemies as number} enemies approach!`,
          variant: "destructive",
        });
        addActivityLog(`${event.data.enemies as number} enemies approach!`, 'combat');
        break;
      case 'portal_unlock':
        toast({
          title: "Portal Unlocked",
          description: "A new path has opened!",
        });
        addActivityLog("A portal to the next zone has opened!", 'discovery');
        break;
      case 'quest_complete':
        toast({
          title: "Quest Complete!",
          description: `Finished in ${Math.floor((event.data.totalTime as number) / 60000)} minutes`,
        });
        addActivityLog("Quest completed!", 'quest');
        break;
    }
  }, [toast, addActivityLog]);

  const questOrchestrator = useQuestOrchestrator(handleQuestEvent);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["threshold-session", id],
    queryFn: () => getThresholdSession(id!),
    enabled: !!id,
    staleTime: 0, // Always refetch for real-time data
    refetchOnWindowFocus: true,
  });

  const session = data?.session;
  const character = data?.character;

  // The inn and exploration screens outlive individual combat states.
  type Expedition = {hp?:number; spent:number; companions:Record<string,CombatCompanion>; spentByNpc:Record<string,number>};
  const saveKey = "threshold-party-v1:" + id;
  const [expedition, setExpedition] = useState<Expedition>(() => {
    try { const saved = sessionStorage.getItem(saveKey); if (saved) return JSON.parse(saved); } catch {}
    return {spent:0, companions:{}, spentByNpc:{}};
  });
  useEffect(() => {
    try { sessionStorage.setItem(saveKey, JSON.stringify(expedition)); } catch {}
  }, [saveKey, expedition]);
  useEffect(() => {
    if (!combatState) return;
    setExpedition(old => ({...old, hp:combatState.playerCurrentHp,
      companions:{...old.companions, ...Object.fromEntries((combatState.companions ?? []).map(c=>[c.id, structuredClone(c)]))}}));
  }, [combatState]);
  const createCombatCompanion = (...args:Parameters<typeof freshCompanion>) => {
    const next = freshCompanion(...args);
    const last = expedition.companions[next.id];
    if (!last) return next;
    return {...next, currentHp:Math.min(last.currentHp,next.maxHp), isUnconscious:last.currentHp<=0,
      isActive:last.currentHp>0, spellSlots:structuredClone(last.spellSlots), classResources:structuredClone(last.classResources)};
  };
  const recover = (long:boolean) => {
    if (!character || combatState) return;
    setExpedition(old => {
      const maxHp = calculateMaxHP(character);
      const hero = restMember({...character, currentHp:old.hp ?? maxHp, maxHp, spent:old.spent}, long);
      const spentByNpc = {...old.spentByNpc};
      const companions = {...old.companions};
      for (const npc of partyMembers) {
        const base = freshCompanion(npc, {q:0,r:0}, 0);
        const last = companions[base.id] ?? base;
        const rested = restMember({...last, con:last.abilityScores.con, spent:spentByNpc[base.id] ?? 0}, long);
        spentByNpc[base.id] = rested.spent;
        companions[base.id] = {...(long ? base : last), currentHp:rested.currentHp,
          spellSlots:long || npc.class.toLowerCase()==="warlock" ? base.spellSlots : last.spellSlots};
      }
      return {hp:hero.currentHp,spent:hero.spent,spentByNpc,companions};
    });
  };

  const { handleShortRest, handleLongRest } = useRestMechanics({
    character: character ?? null,
    recover, queryClient,
    toast
  });

  // Initialize encounteredMonsters from character data when it loads
  useEffect(() => {
    if (character?.encounteredMonsters) {
      const monstersFromDb = character.encounteredMonsters as string[];
      setEncounteredMonsters(new Set(monstersFromDb));
    }
  }, [character?.encounteredMonsters]);
  
  // Mutation to save monsters to the database
  const addToBestiaryMutation = useMutation({
    mutationFn: async (monsterIds: string[]) => {
      const response = await fetch(`/api/characters/${id}/bestiary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ monsterIds }),
      });
      if (!response.ok) throw new Error('Failed to update bestiary');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/characters", id] });
    },
  });
  
  const trackEncounteredMonsters = useCallback((monsterIds: string[]) => {
    setEncounteredMonsters(prev => {
      const newSet = new Set(prev);
      const newlyDiscovered: string[] = [];
      monsterIds.forEach(monsterId => {
        if (!newSet.has(monsterId)) {
          newSet.add(monsterId);
          newlyDiscovered.push(monsterId);
        }
      });
      if (newlyDiscovered.length > 0) {
        toast({
          title: "Monster Manual Updated",
          description: `New creature entries unlocked!`,
        });
        // Save to database
        addToBestiaryMutation.mutate(newlyDiscovered);
      }
      return newSet;
    });
  }, [addToBestiaryMutation]);

  const syncToNewEngine = useCallback((legacy: CombatState, playerChar: Character | null) => {
    if (!legacy || !playerChar) return;
    
    const charAc = calculateAC(playerChar);
    const charMaxHp = calculateMaxHP(playerChar);
    const dexMod = getAbilityMod(playerChar.dex);
    const strMod = getAbilityMod(playerChar.str);
    const profBonus = getProficiencyBonus(playerChar.level);
    
    const playerAttacks: NewAttack[] = [{
      name: 'Weapon Attack',
      toHit: profBonus + Math.max(strMod, dexMod),
      damage: '1d8+' + Math.max(strMod, dexMod),
      damageType: 'slashing',
      range: 5,
      type: 'melee',
    }];
    
    const playerCombatant = createPlayerCombatant({
      id: 'player',
      name: playerChar.name,
      position: legacy.playerCombatPosition,
      currentHp: legacy.playerCurrentHp,
      maxHp: legacy.playerMaxHp,
      ac: charAc,
      speed: 30,
      initiativeMod: dexMod,
      attacks: playerAttacks,
    });
    
    const enemies = legacy.enemies.map(e => legacyEnemyToCombatant(e));
    const companions = (legacy.companions || []).map(c => legacyCompanionToCombatant(c as any));
    
    console.log('[NEW ENGINE] Syncing combat state:', {
      player: playerCombatant.name,
      enemies: enemies.length,
      companions: companions.length,
      origin: legacy.combatOrigin
    });
    
    combatController.startEncounter(
      playerCombatant,
      companions,
      enemies,
      legacy.combatOrigin
    );
  }, [combatController]);

  // New character-based quest system
  const acceptQuestMutation = useMutation({
    mutationFn: async ({ quest }: { quest: QuestTemplate }) => {
      const response = await fetch(`/api/characters/${id}/quests/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          questId: quest.id,
          name: quest.name,
          description: quest.description,
          objectives: quest.objectives,
          rewards: { xp: quest.rewards.xp, gold: quest.rewards.gold },
        }),
      });
      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || 'Failed to accept quest');
      }
      return response.json();
    },
    onSuccess: () => {
      refetch();
      queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/characters", id] });
    },
  });

  const questProgressMutation = useMutation({
    mutationFn: async ({ questId, objectiveTarget, amount = 1 }: { questId: string; objectiveTarget: string; amount?: number }) => {
      const response = await fetch(`/api/characters/${id}/quests/progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ questId, objectiveTarget, amount }),
      });
      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || 'Failed to update progress');
      }
      return response.json();
    },
    onSuccess: () => {
      refetch();
      queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/characters", id] });
    },
  });

  const completeQuestMutation = useMutation({
    mutationFn: async ({ questId }: { questId: string }) => {
      const response = await fetch(`/api/characters/${id}/quests/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ questId }),
      });
      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || 'Failed to complete quest');
      }
      return response.json();
    },
    onSuccess: (data) => {
      refetch();
      queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/characters", id] });
      toast({
        title: "Quest Completed!",
        description: `Earned ${data.rewards.xp} XP and ${data.rewards.gold} gold!`,
      });
    },
  });

  const purchaseMutation = useMutation({
    mutationFn: ({ itemName, price }: { itemName: string; price: number }) => 
      purchaseItem(id!, itemName, price),
    onSuccess: () => {
      refetch();
      queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
    },
  });

  const handleNpcClick = (npc: NPC) => {
    setSelectedNpc(npc);
    if (npc.role === "merchant") {
      setShowMerchantDialog(true);
    }
  };

  const handleAcceptQuest = (quest: QuestTemplate) => {
    acceptQuestMutation.mutate(
      { quest },
      {
        onSuccess: () => {
          setShowQuestDialog(false);
          setSelectedNpc(null);
          toast({
            title: "Quest Accepted!",
            description: `You have accepted "${quest.name}"`,
          });
        },
        onError: (error) => {
          toast({
            title: "Failed to Accept Quest",
            description: error.message,
            variant: "destructive",
          });
        },
      }
    );
  };

  const handlePurchase = (item: MerchantItem) => {
    if (!session || session.gold < item.price) {
      toast({
        title: "Not Enough Gold",
        description: `You need ${item.price} gold to purchase ${item.name}`,
        variant: "destructive"
      });
      return;
    }
    purchaseMutation.mutate(
      { itemName: item.name, price: item.price },
      {
        onSuccess: () => {
          toast({
            title: "Purchase Complete",
            description: `You bought ${item.name} for ${item.price} gold`,
          });
        },
        onError: (error) => {
          toast({
            title: "Purchase Failed",
            description: error.message,
            variant: "destructive",
          });
        },
      }
    );
  };

  // Get character's active quests from database
  const characterActiveQuests = (character?.activeQuests as Array<{
    questId: string;
    name: string;
    description?: string;
    objectives: Array<{ type: string; target: string; count: number; current: number }>;
    acceptedAt: number;
    rewards?: { xp?: number; gold?: number };
  }>) || [];

  const getAvailableQuests = (npc: NPC): QuestTemplate[] => {
    if (!npc.questIds || !session) return [];
    const bossesSlainCount = (session.bossesSlain || []).length;
    
    return QUEST_TEMPLATES.filter(quest => {
      if (!npc.questIds?.includes(quest.id)) return false;
      if (quest.unlockRequirement && bossesSlainCount < quest.unlockRequirement.bossesSlain) {
        return false;
      }
      // Check if quest is already active on character
      if (characterActiveQuests.some(q => q.questId === quest.id)) return false;
      return true;
    });
  };

  // Get active quest from character's activeQuests (first one for now)
  const activeCharacterQuest = characterActiveQuests[0] || null;
  const activeQuest = activeCharacterQuest 
    ? QUEST_TEMPLATES.find(q => q.id === activeCharacterQuest.questId)
    : null;
  
  // Merge character quest progress with template for display
  const activeQuestWithProgress = activeQuest && activeCharacterQuest ? {
    ...activeQuest,
    objectives: activeQuest.objectives.map((obj, idx) => ({
      ...obj,
      current: activeCharacterQuest.objectives[idx]?.current || 0,
    })),
  } : null;

  const themeToExplorationBiome = (theme: string): BiomeType => {
    const mapping: Record<string, BiomeType> = {
      forest: "forest",
      cave: "cave",
      ruins: "ruins",
      mountain: "mountain",
      swamp: "swamp",
      crypt: "dungeon"
    };
    return mapping[theme] || "forest";
  };
  
  const convertToExplorationCharacter = (): ExplorationCharacter | null => {
    if (!character) return null;
    
    // Use shared utility functions - Character Sheet is source of truth
    const charMaxHp = calculateMaxHP(character);
    const charAC = calculateAC(character);
    const profBonus = getProficiencyBonus(character.level);
    const dexMod = getAbilityMod(character.dex || 10);
    const wisMod = getAbilityMod(character.wis || 10);
    
    const charCurrentHp = combatState?.playerCurrentHp ?? expedition.hp ?? charMaxHp;
    const displayMaxHp = combatState ? combatState.playerMaxHp : charMaxHp;
    
    return {
      id: character.id,
      name: character.name,
      level: character.level,
      class: character.class,
      race: character.race,
      currentHp: charCurrentHp,
      maxHp: displayMaxHp,
      ac: charAC,
      speed: 30,
      perception: wisMod + profBonus,
      stealth: dexMod,
      proficiencyBonus: profBonus,
      portraitUrl: character.portraitUrl || undefined,
      abilities: {
        str: character.str || 10,
        dex: character.dex || 10,
        con: character.con || 10,
        int: character.int || 10,
        wis: character.wis || 10,
        cha: character.cha || 10
      }
    };
  };
  
  const convertToExplorationCompanions = (): ExplorationCompanion[] => {
    return partyMembers.map(c => {
      // Combat companion IDs are prefixed with "companion-" (see createCombatCompanion)
      const combatCompanion = combatState?.companions?.find(cc => cc.id === `companion-${c.id}`);
      return {
        id: c.id,
        name: c.name,
        currentHp: combatCompanion?.currentHp ?? expedition.companions[`companion-${c.id}`]?.currentHp ?? c.maxHp,
        maxHp: c.maxHp,
        ac: combatCompanion ? combatCompanion.ac : c.ac,
        portraitUrl: c.portrait
      };
    });
  };
  
  const startExploration = () => {
    if (!activeQuest) {
      toast({
        title: "No Active Quest",
        description: "Accept a quest from the patrons before venturing out!",
        variant: "destructive"
      });
      return;
    }
    
    const questBlock = convertQuestTemplateToQuestBlock(activeQuest);
    const orchestratorInstance = questOrchestrator.initializeQuest(questBlock, character?.level || 1, `${id}_${Date.now()}`, [character?.level || 1, ...partyMembers.filter(c => (expedition.companions[`companion-${c.id}`]?.currentHp ?? c.maxHp)>0).map(c=>c.level)]);
    
    const orchestratorState = orchestratorInstance.getState();
    const orchestratorZone = orchestratorState.currentZone;
    // Ensure collection targets exist even when the random treasure roll misses.
    for (const def of questBlock.zones) {
      const zone = orchestratorState.allZones.get(def.id);
      if (!zone) continue;
      const required = new Map<string, number>();
      for (const gate of def.progressionGates) {
        if (gate.requirement.itemId) required.set(gate.requirement.itemId,gate.requirement.count);
      }
      if (!def.order) {
        for (const obj of activeQuestWithProgress?.objectives ?? []) {
          if (obj.type === "collect") required.set(obj.target, Math.max(required.get(obj.target) ?? 0,obj.count-(obj.current??0)));
        }
      }
      const spots = [...zone.hexes.values()].filter(h=>h.isWalkable && !h.pointOfInterest && !h.isWater)
        .sort((a,b)=>Number(b.isRoad)-Number(a.isRoad));
      const targets = [...required].flatMap(([item,n])=>Array<string>(n).fill(item));
      targets.forEach((item,i)=>{
        const h=spots[Math.floor(spots.length*(i+1)/(targets.length+1))];
        if (!h) return;
        h.pointOfInterest="treasure";
        h.object="none";
        h.metadata={...h.metadata,questItem:item};
      });
    }
    const zoneDef = orchestratorState.currentZoneDef;
    
    if (!orchestratorZone || !zoneDef) {
      toast({
        title: "Failed to Generate Zone",
        description: "Could not create the quest zone. Please try again.",
        variant: "destructive"
      });
      return;
    }
    
    // Store the quest zone and encounters for SoloExploration
    setCurrentQuestZone(orchestratorZone);

    // Convert planned encounters to the format SoloExploration expects
    const plannedEncountersForUI = orchestratorState.encounters.map(enc => ({
      id: enc.id,
      hexPosition: enc.hexPosition,
      difficulty: enc.difficulty,
      monsterIds: enc.enemies.map(e => e.monsterId),
      triggerRadius: enc.triggerRadius || 2,
      triggered: false
    }));
    setCurrentPlannedEncounters(plannedEncountersForUI);

    // Convert portal data from zone
    const portalsForUI = (orchestratorZone.portals || []).map(p => ({
      id: p.id,
      type: p.type as 'entrance' | 'exit' | 'locked' | 'bidirectional',
      position: p.position,
      targetZoneId: p.targetZoneId,
      isLocked: p.type === 'locked' || !!p.unlockCondition
    }));
    setCurrentPortalData(portalsForUI);
    
    setExplorationBiome(zoneDef.biome as BiomeType);
    // Generate a new seed for this zone
    setExplorationSeed(Date.now());
    
    const wisScore = character?.wis || 10;
    const wisMod = Math.floor((wisScore - 10) / 2);
    const profBonus = Math.ceil((character?.level || 1) / 4) + 1;
    const proficiencies = character?.proficiencies;
    const isPerceptionProficient = Array.isArray(proficiencies) 
      ? proficiencies.includes("Perception")
      : (typeof proficiencies === 'object' && proficiencies !== null && 'Perception' in proficiencies);
    const perceptionMod = wisMod + (isPerceptionProficient ? profBonus : 0);
    const perceptionRadius = perceptionMod >= 7 ? 3 : perceptionMod >= 4 ? 2 : 1;
    
    const revealKeys = new Set<string>();
    for (let dq = -perceptionRadius; dq <= perceptionRadius; dq++) {
      const r1 = Math.max(-perceptionRadius, -dq - perceptionRadius);
      const r2 = Math.min(perceptionRadius, -dq + perceptionRadius);
      for (let dr = r1; dr <= r2; dr++) {
        revealKeys.add(`${dq},${dr}`);
      }
    }
    
    const cells: HexCell[] = [];
    orchestratorZone.hexes.forEach((hex, key) => {
      const terrainMap: Record<string, TerrainType> = {
        'grass': 'grass',
        'forest': 'forest',
        'dirt': 'road',
        'stone': 'mountain',
        'water': 'water',
        'deep_water': 'water',
        'mud': 'swamp',
        'swamp': 'swamp',
        'sand': 'grass',
        'snow': 'mountain',
        'cave_floor': 'cave',
        'cave': 'cave',
        'dungeon_floor': 'ruins',
        'ruins': 'ruins',
        'mountain': 'mountain',
        'road': 'road'
      };
      
      // Map object types from shared mapEngine to local ObjectType
      const objectMap: Record<string, ObjectType> = {
        'tree_oak': 'tree_oak',
        'tree_pine': 'tree_pine', 
        'tree_dead': 'tree_dead',
        'bush': 'bush',
        'shrub': 'shrub',
        'rock_small': 'rock_small',
        'rock_large': 'rock_large',
        'boulder': 'boulder',
        'ruins_pillar': 'ruins_pillar',
        'ruins_wall': 'ruins_pillar',
        'ruins_archway': 'ruins_pillar',
        'chest': 'none',
        'shrine': 'ruins_pillar',
        'altar': 'ruins_pillar',
        'statue': 'ruins_pillar',
        'cave_stalagmite': 'boulder',
        'cave_crystal': 'rock_small',
        'none': 'none',
      };
      
      // Apply BG2-style object placement using noise if no object set
      let cellObject: ObjectType = objectMap[hex.object] || 'none';
      const cellTerrain = terrainMap[hex.terrain] || 'grass';
      
      if (cellObject === 'none' && hex.object !== 'chest') {
        // Use seeded noise for consistent object placement
        const treeNoise = fractalNoise(hex.q, hex.r, 12345);
        const bushNoise = fractalNoise(hex.q, hex.r, 23456);
        const rockNoise = fractalNoise(hex.q, hex.r, 34567);
        const varietyNoise = seededNoise(hex.q, hex.r, 45678);
        
        // Check terrain edges
        const neighbors = [
          { q: hex.q + 1, r: hex.r },
          { q: hex.q - 1, r: hex.r },
          { q: hex.q, r: hex.r + 1 },
          { q: hex.q, r: hex.r - 1 },
        ];
        let atEdge = false;
        let nearMountain = false;
        for (const n of neighbors) {
          const neighborHex = orchestratorZone.hexes.get(`${n.q},${n.r}`);
          if (neighborHex && neighborHex.terrain !== hex.terrain) atEdge = true;
          if (neighborHex && (neighborHex.terrain === 'stone' || neighborHex.terrain === 'cave_floor')) nearMountain = true;
        }
        
        // Terrain-based object placement
        if (cellTerrain === 'forest') {
          if (treeNoise > 0.3) {
            cellObject = varietyNoise > 0.6 ? 'tree_pine' : 'tree_oak';
          } else if (bushNoise > 0.55) {
            cellObject = varietyNoise > 0.5 ? 'bush' : 'shrub';
          }
        } else if (cellTerrain === 'grass') {
          if (atEdge && treeNoise > 0.5) {
            cellObject = varietyNoise > 0.5 ? 'tree_oak' : 'tree_pine';
          } else if (treeNoise > 0.7) {
            cellObject = varietyNoise > 0.5 ? 'tree_oak' : 'tree_pine';
          } else if (bushNoise > 0.65) {
            cellObject = varietyNoise > 0.5 ? 'bush' : 'shrub';
          } else if (rockNoise > 0.8 && nearMountain) {
            cellObject = 'rock_small';
          }
        } else if (cellTerrain === 'mountain' || cellTerrain === 'cave') {
          if (rockNoise > 0.4) {
            cellObject = varietyNoise > 0.6 ? 'boulder' : 'rock_large';
          } else if (rockNoise > 0.25) {
            cellObject = 'rock_small';
          }
        } else if (cellTerrain === 'swamp') {
          if (treeNoise > 0.55) {
            cellObject = 'tree_dead';
          } else if (bushNoise > 0.6) {
            cellObject = 'shrub';
          }
        } else if (cellTerrain === 'ruins') {
          if (rockNoise > 0.5) {
            cellObject = varietyNoise > 0.4 ? 'ruins_pillar' : 'rock_large';
          } else if (bushNoise > 0.7) {
            cellObject = 'bush';
          }
        }
        
        // Natural clearings
        const clearingNoise = fractalNoise(hex.q * 0.5, hex.r * 0.5, 56789);
        if (clearingNoise < 0.25 && cellObject !== 'none') {
          if (seededNoise(hex.q, hex.r, 67890) > 0.3) {
            cellObject = 'none';
          }
        }
        
        // Clear around spawn/entrances
        const distFromOrigin = Math.abs(hex.q) + Math.abs(hex.r) + Math.abs(-hex.q - hex.r);
        if (distFromOrigin <= 2) {
          cellObject = 'none';
        }
      }
      
      cells.push({
        q: hex.q,
        r: hex.r,
        terrain: cellTerrain,
        revealed: revealKeys.has(`${hex.q},${hex.r}`) || (hex.q === 0 && hex.r === 0),
        hasEncounter: false,
        hasLoot: hex.object === 'chest',
        isObjective: false,
        isPortal: orchestratorZone.exits.some(e => e.q === hex.q && e.r === hex.r),
        object: cellObject,
      });
    });
    
    const encounters = orchestratorState.encounters;
    encounters.forEach(enc => {
      const cell = cells.find(c => c.q === enc.hexPosition.q && c.r === enc.hexPosition.r);
      if (cell) {
        cell.hasEncounter = true;
        cell.encounterType = enc.difficulty;
      }
    });
    
    const isFinalZone = zoneDef.order === questBlock.zones.length - 1;
    const isBossQuest = zoneDef.isBossZone;
    
    if (isFinalZone && isBossQuest) {
      const bossEncounter = orchestratorState.bossEncounter;
      if (bossEncounter) {
        const bossCell = cells.find(c => c.q === bossEncounter.arenaCenter.q && c.r === bossEncounter.arenaCenter.r);
        if (bossCell) {
          bossCell.isObjective = true;
          bossCell.terrain = "ruins";
        }
      }
    }
    
    const entrance = orchestratorZone.entrances[0];
    const startPos = entrance ? { q: entrance.q, r: entrance.r } : { q: 0, r: 0 };
    
    setMapState({
      cells,
      playerPosition: startPos,
      zoneIndex: zoneDef.order,
      zoneName: zoneDef.name,
    });
    calculateMovementRange(startPos, cells);
    setGameMode("exploration");
  };

  const calculateMovementRange = (position: { q: number; r: number }, cells: HexCell[]) => {
    const range = new Set<string>();
    const speed = Math.floor(30 / 5);
    
    const queue: { q: number; r: number; remaining: number }[] = [{ ...position, remaining: speed }];
    const visited = new Map<string, number>();
    visited.set(`${position.q},${position.r}`, speed);
    
    while (queue.length > 0) {
      const current = queue.shift()!;
      
      for (const neighbor of getNeighbors(current.q, current.r)) {
        const key = `${neighbor.q},${neighbor.r}`;
        
        const cell = cells.find(c => c.q === neighbor.q && c.r === neighbor.r);
        if (!cell) continue;
        if (cell.terrain === "water" || cell.terrain === "mountain") continue;
        
        const moveCost = cell.terrain === "swamp" || cell.terrain === "web" ? 2 : 1;
        
        if (current.remaining < moveCost) continue;
        
        const newRemaining = current.remaining - moveCost;
        const prevRemaining = visited.get(key);
        
        if (prevRemaining !== undefined && prevRemaining >= newRemaining) continue;
        
        visited.set(key, newRemaining);
        range.add(key);
        
        if (newRemaining > 0) {
          queue.push({ ...neighbor, remaining: newRemaining });
        }
      }
    }
    
    setMovementRange(range);
  };

  const getPerceptionRadius = (): number => {
    if (!character) return 1;
    const wisScore = character.wis || 10;
    const wisMod = Math.floor((wisScore - 10) / 2);
    const profBonus = Math.ceil(character.level / 4) + 1;
    const proficienciesData = character.proficiencies;
    const isPerceptionProficient = Array.isArray(proficienciesData) 
      ? proficienciesData.includes("Perception")
      : (typeof proficienciesData === 'object' && proficienciesData !== null && 'Perception' in proficienciesData);
    
    const perceptionMod = wisMod + (isPerceptionProficient ? profBonus : 0);
    
    if (perceptionMod >= 7) return 3;
    if (perceptionMod >= 4) return 2;
    return 1;
  };
  
  const getHexesInRadius = (centerQ: number, centerR: number, radius: number): { q: number; r: number }[] => {
    const hexes: { q: number; r: number }[] = [];
    for (let dq = -radius; dq <= radius; dq++) {
      const r1 = Math.max(-radius, -dq - radius);
      const r2 = Math.min(radius, -dq + radius);
      for (let dr = r1; dr <= r2; dr++) {
        hexes.push({ q: centerQ + dq, r: centerR + dr });
      }
    }
    return hexes;
  };

  const rollDice = (notation: string): number => {
    const match = notation.match(/(\d+)d(\d+)(?:\+(\d+))?/);
    if (!match) return 0;
    const [, count, sides, mod] = match;
    let total = 0;
    for (let i = 0; i < parseInt(count); i++) {
      total += Math.floor(Math.random() * parseInt(sides)) + 1;
    }
    return total + (mod ? parseInt(mod) : 0);
  };

  const convertToCompanionCombatState = (companion: CombatCompanion): CompanionCombatState => {
    const classResourcesConverted: Record<string, { current: number; max: number } | number | { usedThisDay: boolean } | undefined> = {};
    
    if (companion.classResources.rageUses) {
      classResourcesConverted['rageUses'] = companion.classResources.rageUses;
    }
    if (companion.classResources.bardicInspiration) {
      classResourcesConverted['bardicInspiration'] = companion.classResources.bardicInspiration;
    }
    if (companion.classResources.channelDivinity) {
      classResourcesConverted['channelDivinity'] = companion.classResources.channelDivinity;
    }
    if (companion.classResources.layOnHandsPool !== undefined) {
      classResourcesConverted['layOnHandsPool'] = { current: companion.classResources.layOnHandsPool, max: companion.level * 5 };
    }
    if (companion.classResources.wildShapeUses) {
      classResourcesConverted['wildShape'] = companion.classResources.wildShapeUses;
    }
    if (companion.classResources.actionSurge) {
      classResourcesConverted['actionSurge'] = companion.classResources.actionSurge;
    }
    if (companion.classResources.secondWind) {
      classResourcesConverted['secondWind'] = companion.classResources.secondWind;
    }
    if (companion.classResources.kiPoints) {
      classResourcesConverted['kiPoints'] = companion.classResources.kiPoints;
    }
    if (companion.classResources.sorceryPoints) {
      classResourcesConverted['sorceryPoints'] = companion.classResources.sorceryPoints;
    }
    if (companion.classResources.arcaneRecovery) {
      classResourcesConverted['arcaneRecovery'] = companion.classResources.arcaneRecovery;
    }
    
    return {
      id: companion.id,
      name: companion.name,
      class: companion.class,
      level: companion.level,
      role: companion.role,
      position: companion.position,
      currentHp: companion.currentHp,
      maxHp: companion.maxHp,
      ac: companion.ac,
      speed: companion.speed,
      movementRemaining: companion.movementRemaining,
      actionUsed: companion.actionUsed,
      bonusActionUsed: companion.bonusActionUsed,
      reactionUsed: companion.reactionUsed,
      isActive: companion.isActive,
      isUnconscious: companion.isUnconscious,
      abilityScores: companion.abilityScores,
      attacks: companion.attacks,
      spellSlots: companion.spellSlots,
      preparedSpells: companion.preparedSpells,
      knownCantrips: companion.knownCantrips,
      concentration: companion.concentration,
      classResources: classResourcesConverted,
      extraAttacksRemaining: companion.extraAttacksRemaining,
    };
  };

  const buildPartyTargets = (
    playerPosition: { q: number; r: number },
    playerCurrentHp: number,
    playerMaxHp: number,
    playerIsUnconscious: boolean,
    companions: CombatCompanion[]
  ): PartyTarget[] => {
    const targets: PartyTarget[] = [];
    
    targets.push({
      id: 'player',
      type: 'player',
      position: playerPosition,
      currentHp: playerCurrentHp,
      maxHp: playerMaxHp,
      isUnconscious: playerIsUnconscious,
      needsHealing: playerCurrentHp < playerMaxHp * 0.5,
    });
    
    for (const c of companions) {
      if (c.isActive) {
        targets.push({
          id: c.id,
          type: 'companion',
          position: c.position,
          currentHp: c.currentHp,
          maxHp: c.maxHp,
          isUnconscious: c.isUnconscious,
          needsHealing: c.currentHp < c.maxHp * 0.5,
        });
      }
    }
    
    return targets;
  };

  const buildEnemyTargets = (enemies: CombatEnemy[]): EnemyTarget[] => {
    return enemies.filter(e => e.isActive).map(e => ({
      id: e.id,
      position: e.position,
      currentHp: e.currentHp,
      maxHp: e.maxHp,
      ac: e.ac,
      isActive: e.isActive,
    }));
  };

  const executeCompanionTurn = (
    companion: CombatCompanion,
    enemies: CombatEnemy[],
    companions: CombatCompanion[],
    playerPosition: { q: number; r: number },
    playerCurrentHp: number,
    playerMaxHp: number,
    playerIsUnconscious: boolean
  ): {
    updatedCompanion: CombatCompanion;
    updatedEnemies: CombatEnemy[];
    updatedOtherCompanions: { id: string; healing: number }[];
    playerHealing: number;
    logs: string[];
  } => {
    const logs: string[] = [];
    let updatedEnemies = [...enemies];
    let updatedCompanionData = { ...companion };
    let playerHealing = 0;
    const updatedOtherCompanions: { id: string; healing: number }[] = [];
    
    logs.push(`--- ${companion.name}'s Turn (${companion.role}) ---`);
    
    if (companion.isUnconscious && !companion.deathSaves.stable && companion.isActive) {
      const deathSaveResult = rollCompanionDeathSave(companion.deathSaves, companion.name);
      logs.push(deathSaveResult.message);
      
      updatedCompanionData.deathSaves = deathSaveResult.newSaves;
      
      if (deathSaveResult.result === 'critical_success') {
        updatedCompanionData.isUnconscious = false;
        updatedCompanionData.currentHp = deathSaveResult.newHp;
        logs.push(`${companion.name} springs back into action!`);
      } else if (deathSaveResult.result === 'stable') {
        logs.push(`${companion.name} is unconscious but stable.`);
        return { updatedCompanion: updatedCompanionData, updatedEnemies, updatedOtherCompanions, playerHealing, logs };
      } else if (deathSaveResult.result === 'dead') {
        updatedCompanionData.isActive = false;
        logs.push(`${companion.name} has fallen in battle!`);
        return { updatedCompanion: updatedCompanionData, updatedEnemies, updatedOtherCompanions, playerHealing, logs };
      } else {
        return { updatedCompanion: updatedCompanionData, updatedEnemies, updatedOtherCompanions, playerHealing, logs };
      }
    } else if (companion.isUnconscious) {
      logs.push(`${companion.name} is unconscious and cannot act.`);
      return { updatedCompanion: updatedCompanionData, updatedEnemies, updatedOtherCompanions, playerHealing, logs };
    }
    
    // CRITICAL: Reset per-turn flags at the start of each turn!
    // Without this, actionUsed stays true from previous round and attacks never execute
    updatedCompanionData.actionUsed = false;
    updatedCompanionData.bonusActionUsed = false;
    updatedCompanionData.reactionUsed = false;
    updatedCompanionData.movementRemaining = updatedCompanionData.speed;
    
    // Calculate extra attacks based on class (Fighter/Paladin/Ranger get Extra Attack at level 5+)
    const attackCount = getAttackCount(updatedCompanionData.class.toLowerCase(), updatedCompanionData.level);
    updatedCompanionData.extraAttacksRemaining = attackCount;
    
    const companionState = convertToCompanionCombatState(updatedCompanionData);
    const partyTargets = buildPartyTargets(playerPosition, playerCurrentHp, playerMaxHp, playerIsUnconscious, companions);
    const enemyTargets = buildEnemyTargets(enemies);
    
    const actions = planCompanionTurn(companionState, partyTargets, enemyTargets, playerPosition);
    
    let updatedCompanionState = { ...companionState };
    
    for (const action of actions) {
      switch (action.type) {
        case 'move': {
          if (action.targetPosition && action.movementUsed) {
            updatedCompanionData.position = action.targetPosition;
            updatedCompanionData.movementRemaining -= action.movementUsed;
            updatedCompanionState.position = action.targetPosition;
            updatedCompanionState.movementRemaining -= action.movementUsed;
            logs.push(action.message);
          }
          break;
        }
        
        case 'attack': {
          if (action.targetId && action.attack) {
            const target = updatedEnemies.find(e => e.id === action.targetId);
            if (target && target.isActive) {
              const attackName = action.attack.name.toLowerCase();
              const isMelee = !attackName.includes('ranged') && !attackName.includes('bow') && !attackName.includes('crossbow');
              const allAllyPositions = [
                { position: playerPosition, isActive: true },
                ...companions.filter(c => c.id !== companion.id && c.isActive && !c.isUnconscious)
                  .map(c => ({ position: c.position, isActive: true }))
              ];
              const hasFlanking = isMelee && checkFlanking(updatedCompanionData.position, target.position, allAllyPositions);
              
              const hasAdvantageSource = hasFlanking || action.hasAdvantage || false;
              const hasDisadvantageSource = (action as { hasDisadvantage?: boolean }).hasDisadvantage || false;
              const advantageReason = hasFlanking ? 'flanking' : (action.hasAdvantage ? 'ability' : undefined);
              const disadvantageReason = (action as { hasDisadvantage?: boolean }).hasDisadvantage ? 'ability' : undefined;
              
              const attackRollResult = rollD20WithAdvantage(hasAdvantageSource, hasDisadvantageSource, advantageReason, disadvantageReason);
              
              if (attackRollResult.logPrefix) {
                logs.push(`${companion.name} ${attackRollResult.logPrefix}`);
              }
              
              const totalAttack = attackRollResult.roll + action.attack.toHit;
              const isCrit = attackRollResult.isCritical;
              const hasAdvantage = hasAdvantageSource && !hasDisadvantageSource;
              
              if (isCrit || totalAttack >= target.ac) {
                let damage = rollDice(action.attack.damage);
                let sneakDamage = 0;
                let smiteDamage = 0;
                
                if (companion.class.toLowerCase() === 'rogue') {
                  const hasAdjacentAlly = partyTargets.some(p => 
                    p.id !== companion.id && 
                    !p.isUnconscious && 
                    companionHexDistance(target.position, p.position) <= 1
                  );
                  
                  if (canUseSneakAttack(updatedCompanionState, hasAdvantage, hasAdjacentAlly, false)) {
                    const sneakDice = Math.ceil(companion.level / 2);
                    sneakDamage = rollDice(`${sneakDice}d6`);
                    updatedCompanionState.classResources['sneakAttackUsed'] = 1;
                    logs.push(`  └ Sneak Attack adds ${sneakDamage} damage!`);
                  }
                }
                
                if (companion.class.toLowerCase() === 'paladin') {
                  const targetHpPercent = target.currentHp / target.maxHp;
                  const targetIsUndead = target.creatureType === 'undead' || target.creatureType === 'fiend';
                  
                  if (shouldSmite(updatedCompanionState, targetHpPercent, isCrit)) {
                    const smiteResult = executeAbility(updatedCompanionState, 'Divine Smite', { 
                      targetIsUndead, 
                      slotLevel: 1 
                    });
                    if (smiteResult && smiteResult.result.success && smiteResult.result.bonusDamage) {
                      const smiteDiceMatch = smiteResult.result.bonusDamage.match(/(\d+)d8/);
                      if (smiteDiceMatch) {
                        smiteDamage = rollDice(`${smiteDiceMatch[1]}d8`);
                        logs.push(`  └ ${smiteResult.result.message} (+${smiteDamage})`);
                      }
                      updatedCompanionState = smiteResult.updatedCompanion;
                      if (smiteResult.result.resourceUsed) {
                        const slotLevel = smiteResult.result.resourceUsed.name.split('_')[1];
                        if (updatedCompanionData.spellSlots[slotLevel]) {
                          updatedCompanionData.spellSlots[slotLevel].used += 1;
                        }
                      }
                    }
                  }
                }
                
                const totalDamage = (isCrit ? damage * 2 : damage) + sneakDamage + smiteDamage;
                const newHp = Math.max(0, target.currentHp - totalDamage);
                
                updatedEnemies = updatedEnemies.map(e =>
                  e.id === target.id
                    ? { ...e, currentHp: newHp, isActive: newHp > 0 }
                    : e
                );
                
                logs.push(isCrit
                  ? `CRITICAL! ${companion.name} hits ${target.name} for ${totalDamage}!`
                  : `${companion.name} attacks ${target.name} for ${totalDamage}!`);
                
                if (newHp <= 0) {
                  logs.push(`  └ ${target.name} is defeated!`);
                }
              } else {
                logs.push(`${companion.name}'s ${action.attack.name} misses ${target.name}!`);
              }
            }
            if (!action.isBonus) {
              updatedCompanionData.actionUsed = true;
              updatedCompanionState.actionUsed = true;
            }
          }
          break;
        }
        
        case 'spell': {
          logs.push(action.message);
          
          if (action.spellLevel && action.spellLevel > 0) {
            const slotKey = action.spellLevel.toString();
            if (updatedCompanionData.spellSlots[slotKey]) {
              updatedCompanionData.spellSlots[slotKey].used += 1;
              if (updatedCompanionState.spellSlots[slotKey]) {
                updatedCompanionState.spellSlots[slotKey].used += 1;
              }
              logs.push(`  └ Consumed level ${action.spellLevel} spell slot`);
            }
          }
          
          if (action.spellName === 'Spirit Guardians' || action.spellName === 'Bless') {
            updatedCompanionData.concentration = {
              spellName: action.spellName,
              spellLevel: action.spellLevel || 1,
              roundsCast: 0
            };
            updatedCompanionState.concentration = updatedCompanionData.concentration;
          }
          
          // Handle damage spells (cantrips and leveled)
          if (action.damage && action.targetId) {
            const target = updatedEnemies.find(e => e.id === action.targetId);
            if (target && target.isActive) {
              const spellMod = Math.floor((companion.abilityScores.wis - 10) / 2);
              const intMod = Math.floor((companion.abilityScores.int - 10) / 2);
              const castingMod = companion.class.toLowerCase() === 'wizard' ? intMod : spellMod;
              const spellAttackBonus = castingMod + Math.floor((companion.level - 1) / 4) + 2;
              const spellSaveDC = 8 + spellAttackBonus;
              
              // Determine if this is a spell attack or save-based
              const isSpellAttack = action.spellName === 'Firebolt' || action.spellName === 'Fire Bolt' || 
                                   action.spellName === 'Ray of Frost' || action.spellName === 'Eldritch Blast' ||
                                   action.spellName === 'Chill Touch' || action.spellName === 'Shocking Grasp';
              
              if (isSpellAttack) {
                // Roll spell attack
                const attackRoll = Math.floor(Math.random() * 20) + 1;
                const totalAttack = attackRoll + spellAttackBonus;
                const isCrit = attackRoll === 20;
                
                if (isCrit || (attackRoll !== 1 && totalAttack >= target.ac)) {
                  let damage = rollDice(action.damage);
                  if (isCrit) damage *= 2;
                  
                  const newHp = Math.max(0, target.currentHp - damage);
                  updatedEnemies = updatedEnemies.map(e =>
                    e.id === target.id ? { ...e, currentHp: newHp, isActive: newHp > 0 } : e
                  );
                  
                  logs.push(isCrit
                    ? `  └ CRITICAL! Deals ${damage} damage to ${target.name}!`
                    : `  └ Hits ${target.name} (${totalAttack} vs AC ${target.ac}) for ${damage} damage!`);
                  
                  if (newHp <= 0) {
                    logs.push(`  └ ${target.name} is defeated!`);
                  }
                } else {
                  logs.push(`  └ Misses ${target.name}! (${totalAttack} vs AC ${target.ac})`);
                }
              } else {
                // Save-based spell (Sacred Flame, etc.)
                const saveRoll = Math.floor(Math.random() * 20) + 1;
                const enemySaveMod = 0;
                const totalSave = saveRoll + enemySaveMod;
                
                if (totalSave < spellSaveDC) {
                  const damage = rollDice(action.damage);
                  const newHp = Math.max(0, target.currentHp - damage);
                  updatedEnemies = updatedEnemies.map(e =>
                    e.id === target.id ? { ...e, currentHp: newHp, isActive: newHp > 0 } : e
                  );
                  
                  logs.push(`  └ ${target.name} fails save (${totalSave} vs DC ${spellSaveDC})! Takes ${damage} damage!`);
                  
                  if (newHp <= 0) {
                    logs.push(`  └ ${target.name} is defeated!`);
                  }
                } else {
                  logs.push(`  └ ${target.name} saves! (${totalSave} vs DC ${spellSaveDC})`);
                }
              }
            }
          }
          
          if (action.spellName === 'Healing Word' || action.spellName === 'Cure Wounds') {
            const wisMod = Math.floor((companion.abilityScores.wis - 10) / 2);
            const healDice = action.spellName === 'Healing Word' ? '1d4' : '1d8';
            const diceRoll = rollDice(healDice);
            // CRITICAL: Healing is always at least 1 HP per PHB rules (minimum 1)
            const healing = Math.max(1, diceRoll + wisMod);
            
            // Actually apply the healing to the target!
            if (action.targetId === 'player') {
              playerHealing += healing;
              logs.push(`  └ Heals you for ${healing} HP!`);
            } else if (action.targetId) {
              // Target is a companion - find target name for display
              const targetCompanion = companions.find(c => c.id === action.targetId);
              const targetName = targetCompanion?.name || action.targetId.replace('companion-', '');
              
              if (action.targetId === companion.id) {
                // Self-heal
                updatedCompanionData.currentHp = Math.min(updatedCompanionData.maxHp, updatedCompanionData.currentHp + healing);
                if (updatedCompanionData.currentHp > 0 && updatedCompanionData.isUnconscious) {
                  updatedCompanionData.isUnconscious = false;
                  updatedCompanionData.deathSaves = { successes: 0, failures: 0, stable: false };
                }
                logs.push(`  └ Heals self for ${healing} HP!`);
              } else {
                // Heal another companion
                updatedOtherCompanions.push({ id: action.targetId, healing });
                logs.push(`  └ Heals ${targetName} for ${healing} HP!`);
              }
            } else {
              logs.push(`  └ Heals for ${healing} HP!`);
            }
          }
          
          if (action.isBonus) {
            updatedCompanionData.bonusActionUsed = true;
            updatedCompanionState.bonusActionUsed = true;
          } else {
            updatedCompanionData.actionUsed = true;
            updatedCompanionState.actionUsed = true;
          }
          break;
        }
        
        case 'ability': {
          if (action.abilityName) {
            const abilityResult = executeAbility(updatedCompanionState, action.abilityName);
            if (abilityResult && abilityResult.result.success) {
              logs.push(abilityResult.result.message);
              updatedCompanionState = abilityResult.updatedCompanion;
              
              if (abilityResult.result.resourceUsed) {
                const resName = abilityResult.result.resourceUsed.name;
                const resAmount = abilityResult.result.resourceUsed.amount;
                
                if (resName === 'secondWind' && updatedCompanionData.classResources.secondWind) {
                  updatedCompanionData.classResources.secondWind.current -= resAmount;
                  if (abilityResult.result.healing) {
                    updatedCompanionData.currentHp = Math.min(
                      updatedCompanionData.maxHp,
                      updatedCompanionData.currentHp + abilityResult.result.healing
                    );
                    logs.push(`  └ ${companion.name} heals for ${abilityResult.result.healing}!`);
                  }
                }
                if (resName === 'rageUses' && updatedCompanionData.classResources.rageUses) {
                  updatedCompanionData.classResources.rageUses.current -= resAmount;
                }
                if (resName === 'channelDivinity' && updatedCompanionData.classResources.channelDivinity) {
                  updatedCompanionData.classResources.channelDivinity.current -= resAmount;
                }
                if (resName === 'bardicInspiration' && updatedCompanionData.classResources.bardicInspiration) {
                  updatedCompanionData.classResources.bardicInspiration.current -= resAmount;
                }
                if (resName === 'layOnHandsPool' && updatedCompanionData.classResources.layOnHandsPool !== undefined) {
                  updatedCompanionData.classResources.layOnHandsPool -= resAmount;
                  if (abilityResult.result.healing) {
                    logs.push(`  └ ${companion.name} heals for ${abilityResult.result.healing}!`);
                  }
                }
              }
              
              if (abilityResult.result.effect === 'extra_action') {
                updatedCompanionData.actionUsed = false;
                updatedCompanionState.actionUsed = false;
              }
            }
          }
          break;
        }
        
        case 'dodge': {
          updatedCompanionData.hasDodged = true;
          updatedCompanionData.actionUsed = true;
          logs.push(`${companion.name} takes the Dodge action!`);
          break;
        }
        
        case 'disengage': {
          updatedCompanionData.hasDisengaged = true;
          if (!action.isBonus) {
            updatedCompanionData.actionUsed = true;
          } else {
            updatedCompanionData.bonusActionUsed = true;
          }
          logs.push(`${companion.name} disengages!`);
          break;
        }
        
        case 'none': {
          logs.push(action.message);
          break;
        }
      }
    }
    
    return {
      updatedCompanion: updatedCompanionData,
      updatedEnemies,
      updatedOtherCompanions,
      playerHealing,
      logs
    };
  };
  
  const calculatePlayerAC = (): number => {
    if (!character) return 10;
    const dexMod = getAbilityMod(character.dex);
    
    const equipment = character.equipment as { equippedArmor?: string } | undefined;
    const equippedArmorName = equipment?.equippedArmor;
    const inventory = character.inventory as Array<{ name: string; type?: string; description?: string; equipped?: boolean }> | undefined;
    const equippedArmor = inventory?.find(
      (i) => i.name === equippedArmorName || (i.type?.toLowerCase() === "armor" && i.equipped)
    );
    
    let shieldBonus = 0;
    const hasShield = inventory?.find(
      (i) => i.name?.toLowerCase().includes("shield") && i.equipped
    );
    if (hasShield) shieldBonus = 2;
    
    if (!equippedArmor) {
      return 10 + dexMod + shieldBonus;
    }
    
    const armorName = equippedArmor.name?.toLowerCase() || "";
    const armorDesc = equippedArmor.description?.toLowerCase() || "";
    
    const acMatch = armorDesc.match(/ac[:\s]*(\d+)/i);
    const magicBonus = armorName.match(/\+(\d+)/) ? parseInt(armorName.match(/\+(\d+)/)![1]) : 0;
    
    if (acMatch) {
      const baseAc = parseInt(acMatch[1]) + magicBonus;
      
      if (armorDesc.includes("+ dex") && !armorDesc.includes("max")) {
        return baseAc + dexMod + shieldBonus;
      }
      if (armorDesc.includes("max 2") || armorDesc.includes("(max 2)")) {
        return baseAc + Math.min(dexMod, 2) + shieldBonus;
      }
      
      if (armorName.includes("padded") || armorName.includes("leather")) {
        return baseAc + dexMod + shieldBonus;
      }
      if (armorName.includes("studded")) {
        return baseAc + dexMod + shieldBonus;
      }
      if (armorName.includes("hide") || armorName.includes("chain shirt") || 
          armorName.includes("scale") || armorName.includes("breastplate") || armorName.includes("half plate")) {
        return baseAc + Math.min(dexMod, 2) + shieldBonus;
      }
      if (armorName.includes("ring mail") || armorName.includes("chain mail") || 
          armorName.includes("splint") || armorName.includes("plate")) {
        return baseAc + shieldBonus;
      }
      
      return baseAc + dexMod + shieldBonus;
    }
    
    return 10 + dexMod + shieldBonus;
  };

  const triggerBossEncounter = (currentMapState: MapState, bossCell: HexCell) => {
    if (!activeQuest || !character) return;
    
    // Never trigger a boss encounter while already in combat
    if (combatState) {
      console.log("Blocked boss encounter trigger during active combat");
      return;
    }
    
    const bossId = activeQuest.bossId;
    if (!bossId || !BOSS_MONSTERS[bossId]) {
      toast({ title: "Error", description: "Boss not found!", variant: "destructive" });
      return;
    }
    
    const bossTemplate = BOSS_MONSTERS[bossId];
    const playerNeighbors = getNeighbors(bossCell.q, bossCell.r);
    const validSpawns = playerNeighbors
      .filter(n => {
        const cell = currentMapState.cells.find(c => c.q === n.q && c.r === n.r);
        return cell && cell.terrain !== "water" && cell.terrain !== "mountain" && !cell.occupiedBy;
      })
      .sort(() => Math.random() - 0.5);
    
    if (validSpawns.length === 0) {
      toast({ title: "Error", description: "No spawn location for boss!", variant: "destructive" });
      return;
    }
    
    const bossSpawn = validSpawns[0];
    const bossInitiative = Math.floor(Math.random() * 20) + 1 + 3;
    const boss: CombatEnemy = createCombatEnemy(
      {
        ...bossTemplate,
        currentHp: bossTemplate.maxHp,
      },
      `boss-${bossId}-${Date.now()}`,
      { q: bossSpawn.q, r: bossSpawn.r },
      bossInitiative
    );
    
    const dexMod = getAbilityMod(character.dex);
    const playerInit = Math.floor(Math.random() * 20) + 1 + dexMod;
    
    const companionCombatants: CombatCompanion[] = partyMembers.map((companion, idx) => {
      const companionSpawn = validSpawns[idx + 1] || validSpawns[0];
      const dexMod = Math.floor((getAbilityMod(NPC_CLASS_TEMPLATES[companion.class.toLowerCase()]?.baseStats.dex || 10)));
      const initiative = Math.floor(Math.random() * 20) + 1 + dexMod;
      return createCombatCompanion(
        companion,
        { q: companionSpawn?.q || currentMapState.playerPosition.q, r: companionSpawn?.r || currentMapState.playerPosition.r },
        initiative
      );
    });
    
    const turnOrder: { id: string; type: "player" | "enemy" | "companion"; initiative: number }[] = [
      { id: "player", type: "player" as const, initiative: playerInit },
      { id: boss.id, type: "enemy" as const, initiative: boss.initiative },
      ...companionCombatants.map(c => ({ id: c.id, type: "companion" as const, initiative: c.initiative })),
    ].sort((a, b) => b.initiative - a.initiative);
    
    const updatedCells = currentMapState.cells.map(c => {
      if (c.q === bossCell.q && c.r === bossCell.r) {
        return { ...c, isObjective: false };
      }
      if (c.q === bossSpawn.q && c.r === bossSpawn.r) {
        return { ...c, occupiedBy: "enemy" as const, revealed: true };
      }
      return c;
    });
    
    setMapState({ ...currentMapState, cells: updatedCells });
    const charMaxHp = calculateMaxHP(character);
    const charCurrentHp = expedition.hp ?? charMaxHp;
    
    const combatOrigin = { ...currentMapState.playerPosition };
    
    const normalizedBoss = {
      ...boss,
      position: {
        q: boss.position.q - combatOrigin.q,
        r: boss.position.r - combatOrigin.r,
      },
    };
    
    const normalizedCompanions = companionCombatants.map(c => ({
      ...c,
      position: {
        q: c.position.q - combatOrigin.q,
        r: c.position.r - combatOrigin.r,
      },
    }));
    
    const bossDexMod = 3;
    const initiativeStateForBoss = createInitiativeState(
      dexMod,
      { q: 0, r: 0 },
      charCurrentHp,
      charMaxHp,
      [{
        id: normalizedBoss.id,
        name: normalizedBoss.name,
        dexMod: bossDexMod,
        position: normalizedBoss.position,
        currentHp: normalizedBoss.currentHp,
        maxHp: normalizedBoss.maxHp
      }],
      normalizedCompanions.map(c => ({
        id: c.id,
        name: c.name,
        dexMod: Math.floor((c.abilityScores.dex - 10) / 2),
        position: c.position,
        currentHp: c.currentHp,
        maxHp: c.maxHp
      }))
    );
    
    const newBossCombatState = createInitialCombatState(
      [normalizedBoss],
      turnOrder,
      charCurrentHp,
      charMaxHp,
      { q: 0, r: 0 },
      combatOrigin,
      {
        companions: normalizedCompanions,
        combatLog: [`BOSS BATTLE! ${boss.name} emerges!`, `"You dare challenge me in my domain?"`, ...(companionCombatants.length > 0 ? [`Your companions ready for battle!`] : [])],
        initiativeState: initiativeStateForBoss,
      }
    );
    setCombatState(newBossCombatState);
    syncToNewEngine(newBossCombatState, character);
    setGameMode("combat");
    setMovementRange(new Set());
    
    const bossSpec = BOSS_SPECS[bossId];
    if (bossSpec && questOrchestrator.currentZone) {
      const controller = new BossPhaseController(bossSpec, questOrchestrator.currentZone);
      
      // Store the unsubscribe function to prevent memory leaks
      const unsubscribe = controller.addEventListener((event: BossPhaseEvent) => {
        const bossPixelPos = { x: bossSpawn.q * 60 + bossSpawn.r * 30 + 400, y: bossSpawn.r * 52 + 200 };
        
        switch (event.type) {
          case 'phase_transition':
            toast({
              title: `${event.data.newPhase || 'New Phase'}`,
              description: "The boss enters a new phase!",
              variant: "destructive",
            });
            setBossPhaseState(prev => prev ? {
              ...prev,
              currentPhase: (event.data.newPhase as string) || 'Unknown',
              phaseIndex: (event.data.phaseIndex as number) || 0,
            } : null);
            vfxManager.spawnPhaseFlash('#ff3300', '#990000', 4);
            vfxManager.spawnBossAbility('energy_burst', bossPixelPos, {
              color: '#ff6600',
              secondaryColor: '#cc3300',
              duration: 1.5
            });
            break;
          case 'legendary_action':
            setCombatState(prev => prev ? {
              ...prev,
              combatLog: [...prev.combatLog, `LEGENDARY ACTION: ${event.data.actionName}`],
            } : null);
            setBossPhaseState(prev => prev ? {
              ...prev,
              legendaryActionsRemaining: Math.max(0, prev.legendaryActionsRemaining - 1),
            } : null);
            vfxManager.spawnLegendaryTelegraph(bossPixelPos, 80, 'circle', {
              color: '#ff0000',
              warningText: event.data.actionName as string,
              duration: 1.5
            });
            vfxManager.triggerScreenShake(8, 0.4, 15);
            break;
          case 'lair_action':
            toast({
              title: "LAIR ACTION!",
              description: event.data.description as string,
              variant: "destructive",
            });
            setCombatState(prev => prev ? {
              ...prev,
              combatLog: [...prev.combatLog, `LAIR ACTION: ${event.data.description}`],
            } : null);
            vfxManager.spawnLairEffect('ground_crack', [bossPixelPos, { x: bossPixelPos.x - 60, y: bossPixelPos.y }, { x: bossPixelPos.x + 60, y: bossPixelPos.y }], {
              color: '#993399',
              intensity: 1.2,
              duration: 2.5
            });
            break;
          case 'arena_modification':
            setBossPhaseState(prev => prev ? {
              ...prev,
              arenaModifications: controller.getArenaModifications(),
            } : null);
            break;
          case 'effect_start':
          case 'effect_end':
            setBossPhaseState(prev => prev ? {
              ...prev,
              activeEffects: controller.getActiveEffects(),
            } : null);
            break;
          case 'effect_tick':
            if (event.data.tickEffect) {
              const tickData = event.data.tickEffect as { damage?: string; damageType?: string };
              if (tickData.damage) {
                const damage = rollDice(tickData.damage);
                setCombatState(prev => {
                  if (!prev) return prev;
                  const damageResult = applyPlayerDamage(damage, prev.playerCurrentHp, prev.playerTemporaryHp, prev.playerMaxHp);
                  return {
                    ...prev,
                    playerCurrentHp: damageResult.newHp,
                    playerTemporaryHp: damageResult.newTempHp,
                    playerIsUnconscious: damageResult.isUnconscious,
                    combatLog: [...prev.combatLog, `${event.data.effectName} deals ${damage} ${tickData.damageType || ''} damage!${damageResult.damageLog}`],
                  };
                });
              }
            }
            break;
          case 'hp_threshold':
            setCombatState(prev => prev ? {
              ...prev,
              combatLog: [...prev.combatLog, `${bossSpec.name} reaches ${event.data.threshold}% HP!`],
            } : null);
            vfxManager.spawnImpactFlash(bossPixelPos, '#ff0000', 100);
            vfxManager.triggerScreenShake(10, 0.5, 12);
            break;
          case 'boss_dialogue':
            toast({
              title: bossSpec.name,
              description: event.data.text as string,
            });
            setCombatState(prev => prev ? {
              ...prev,
              combatLog: [...prev.combatLog, `"${event.data.text}"`],
            } : null);
            vfxManager.spawnBossDialogue(
              { x: bossPixelPos.x, y: bossPixelPos.y - 60 },
              event.data.text as string,
              bossSpec.name,
              4.0
            );
            break;
          case 'summon_minions':
            toast({
              title: "Reinforcements!",
              description: `${bossSpec.name} summons allies!`,
              variant: "destructive",
            });
            setCombatState(prev => prev ? {
              ...prev,
              combatLog: [...prev.combatLog, `${bossSpec.name} summons reinforcements!`],
            } : null);
            vfxManager.spawnSummonPortal(
              { x: bossPixelPos.x - 100, y: bossPixelPos.y + 50 },
              { radius: 45, color: '#9933ff', duration: 2.5 }
            );
            vfxManager.spawnSummonPortal(
              { x: bossPixelPos.x + 100, y: bossPixelPos.y + 50 },
              { radius: 45, color: '#9933ff', duration: 2.5 }
            );
            vfxManager.spawnBossAbility('dark_ritual', bossPixelPos, {
              color: '#660066',
              duration: 2.0
            });
            break;
          case 'scripted_retreat':
            toast({
              title: "Boss Retreats!",
              description: event.data.reason as string,
              variant: "destructive",
            });
            
            vfxManager.spawnBossAbility('teleport', bossPixelPos, {
              color: '#9966ff',
              duration: 1.5
            });
            vfxManager.spawnPhaseFlash('#330066', '#110022', 2);
            vfxManager.triggerScreenShake(12, 0.8, 8);
            
            const activeEncounterId = combatState ? (combatState as { activeEncounterId?: string }).activeEncounterId : undefined;
            
            setCombatState(prev => {
              if (!prev) return prev;
              const retreatedEnemies = prev.enemies.map(e => ({ ...e, isActive: false }));
              const retreatedCompanions = prev.companions?.map(c => ({ ...c })) || [];
              return {
                ...prev,
                enemies: retreatedEnemies,
                companions: retreatedCompanions,
                turnOrder: [],
                combatLog: [...prev.combatLog, 
                  `${bossSpec.name} retreats into the shadows!`,
                  `The party regroups... Combat ends.`
                ],
              };
            });
            
            setTimeout(() => {
              if (mapState) {
                const updatedCells = mapState.cells.map(c => {
                  if (c.occupiedBy === 'enemy' || c.occupiedBy === 'companion') {
                    return { ...c, occupiedBy: undefined };
                  }
                  return c;
                });
                
                setMapState(prev => prev ? { ...prev, cells: updatedCells } : prev);
                setCombatState(null);
                setSelectedEnemy(null);
                setGameMode("exploration");
                
                if (activeEncounterId) {
                  questOrchestrator.completeEncounter(activeEncounterId, true);
                }
                
                toast({
                  title: "Victory!",
                  description: "The boss has fled. You've survived the encounter!",
                });
              }
            }, 2000);
            break;
          case 'arena_phase_reset':
            setBossPhaseState(prev => prev ? {
              ...prev,
              arenaModifications: [],
              activeEffects: [],
            } : null);
            break;
        }
      });
      
      bossPhaseControllerRef.current = controller;
      bossListenerUnsubscribeRef.current = unsubscribe;
      setBossPhaseState({
        currentPhase: bossSpec.phases[0]?.name || 'Initial',
        phaseIndex: 0,
        arenaModifications: [],
        activeEffects: [],
        legendaryActionsRemaining: bossSpec.legendaryActions?.length || 0,
        lairActionReady: false,
      });
    }
    
    if (turnOrder[0].type !== "player") {
      setTimeout(() => processFirstEnemyTurns([normalizedBoss], turnOrder, charCurrentHp, combatOrigin, normalizedCompanions), 500);
    }
    
    toast({
      title: "BOSS BATTLE!",
      description: `${boss.name} challenges you!`,
      variant: "destructive",
    });
  };

  const triggerEncounter = (currentMapState: MapState, encounterCell: HexCell) => {
    if (!activeQuest || !character) return;
    
    // Never trigger a new encounter while already in combat
    if (combatState) {
      console.log("Blocked encounter trigger during active combat");
      return;
    }
    
    const plannedEncounter = questOrchestrator.checkEncounterTrigger(encounterCell.q, encounterCell.r);
    
    const zone = activeQuest.zones[currentMapState.zoneIndex];
    const themeMonsters = THEME_ENCOUNTERS[zone.theme] || THEME_ENCOUNTERS.forest;
    
    const enemies: CombatEnemy[] = [];
    
    const playerNeighbors = getNeighbors(encounterCell.q, encounterCell.r);
    const validSpawns = playerNeighbors
      .filter(n => {
        const cell = currentMapState.cells.find(c => c.q === n.q && c.r === n.r);
        return cell && cell.terrain !== "water" && cell.terrain !== "mountain" && !cell.occupiedBy;
      })
      .sort(() => Math.random() - 0.5);
    
    const usedSpawns = new Set<string>();
    
    if (plannedEncounter && plannedEncounter.enemies.length > 0) {
      let spawnCursor = 0;
      
      const findNextFallbackSpawn = (): { q: number; r: number } | null => {
        while (spawnCursor < validSpawns.length) {
          const spawn = validSpawns[spawnCursor];
          const spawnKey = `${spawn.q},${spawn.r}`;
          if (!usedSpawns.has(spawnKey)) {
            usedSpawns.add(spawnKey);
            spawnCursor++;
            return spawn;
          }
          spawnCursor++;
        }
        return null;
      };
      
      for (const enemyDef of plannedEncounter.enemies) {
        const monsterTemplate = ENCOUNTER_MONSTERS[enemyDef.monsterId];
        if (!monsterTemplate) continue;
        
        let spawn: { q: number; r: number } | null = null;
        
        if (enemyDef.position) {
          const posKey = `${enemyDef.position.q},${enemyDef.position.r}`;
          if (!usedSpawns.has(posKey)) {
            spawn = enemyDef.position;
            usedSpawns.add(posKey);
          } else {
            console.warn(`Orchestrator position ${posKey} already occupied, using fallback`);
            spawn = findNextFallbackSpawn();
          }
        } else {
          spawn = findNextFallbackSpawn();
        }
        
        if (!spawn) {
          console.warn(`Ran out of spawn positions for planned encounter ${plannedEncounter.id}`);
          break;
        }
        
        const enemyDexMod = Math.floor(Math.random() * 4) - 1;
        
        enemies.push(createCombatEnemy(
          {
            ...monsterTemplate,
            currentHp: monsterTemplate.maxHp,
          },
          `enemy-${enemies.length}-${Date.now()}`,
          { q: spawn.q, r: spawn.r },
          Math.floor(Math.random() * 20) + 1 + enemyDexMod
        ));
      }
    } else {
      const baseEnemyCount = Math.floor(Math.random() * 2) + 1 + (zone.encounterDensity === "high" ? 1 : 0);
      const spawnedMonsterTypes: string[] = [];
      
      for (let i = 0; i < baseEnemyCount && i < validSpawns.length; i++) {
        const monsterType = themeMonsters[Math.floor(Math.random() * themeMonsters.length)];
        const monsterTemplate = ENCOUNTER_MONSTERS[monsterType];
        if (!monsterTemplate) continue;
        
        spawnedMonsterTypes.push(monsterType);
        
        const spawn = validSpawns[i];
        const spawnKey = `${spawn.q},${spawn.r}`;
        
        if (usedSpawns.has(spawnKey)) continue;
        usedSpawns.add(spawnKey);
        
        const enemyDexMod = Math.floor(Math.random() * 4) - 1;
        
        enemies.push(createCombatEnemy(
          {
            ...monsterTemplate,
            currentHp: monsterTemplate.maxHp,
          },
          `enemy-${i}-${Date.now()}`,
          { q: spawn.q, r: spawn.r },
          Math.floor(Math.random() * 20) + 1 + enemyDexMod
        ));
      }
      
      if (spawnedMonsterTypes.length > 0) {
        trackEncounteredMonsters(spawnedMonsterTypes);
      }
    }
    
    if (enemies.length === 0) {
      toast({
        title: "Encounter Avoided",
        description: "The creatures fled before you arrived.",
      });
      return;
    }
    
    const dexMod = getAbilityMod(character.dex);
    const playerInit = Math.floor(Math.random() * 20) + 1 + dexMod;
    
    const companionCombatants: CombatCompanion[] = partyMembers.map((companion) => {
      const dexMod = Math.floor((getAbilityMod(NPC_CLASS_TEMPLATES[companion.class.toLowerCase()]?.baseStats.dex || 10)));
      const initiative = Math.floor(Math.random() * 20) + 1 + dexMod;
      return createCombatCompanion(
        companion,
        { q: currentMapState.playerPosition.q, r: currentMapState.playerPosition.r },
        initiative
      );
    });
    
    const turnOrder: { id: string; type: "player" | "enemy" | "companion"; initiative: number }[] = [
      { id: "player", type: "player" as const, initiative: playerInit },
      ...enemies.map(e => ({ id: e.id, type: "enemy" as const, initiative: e.initiative })),
      ...companionCombatants.map(c => ({ id: c.id, type: "companion" as const, initiative: c.initiative })),
    ].sort((a, b) => b.initiative - a.initiative);
    
    const updatedCells = currentMapState.cells.map(c => {
      if (c.q === encounterCell.q && c.r === encounterCell.r) {
        return { ...c, hasEncounter: false };
      }
      const enemy = enemies.find(e => e.position.q === c.q && e.position.r === c.r);
      if (enemy) {
        return { ...c, occupiedBy: "enemy" as const, revealed: true };
      }
      return c;
    });
    
    setMapState({ ...currentMapState, cells: updatedCells });
    const charMaxHp = calculateMaxHP(character);
    const charCurrentHp = expedition.hp ?? charMaxHp;
    
    const combatOrigin = { ...currentMapState.playerPosition };
    
    const normalizedEnemies = enemies.map(e => ({
      ...e,
      position: {
        q: e.position.q - combatOrigin.q,
        r: e.position.r - combatOrigin.r,
      },
    }));
    
    const normalizedCompanions = companionCombatants.map(c => ({
      ...c,
      position: {
        q: c.position.q - combatOrigin.q,
        r: c.position.r - combatOrigin.r,
      },
    }));
    
    if (plannedEncounter) {
      const plannedMonsterIds = plannedEncounter.enemies.map(e => e.monsterId).filter((id): id is string => !!id);
      trackEncounteredMonsters(plannedMonsterIds);
    }
    
    const initiativeStateForEncounter = createInitiativeState(
      dexMod,
      { q: 0, r: 0 },
      charCurrentHp,
      charMaxHp,
      normalizedEnemies.map(e => ({
        id: e.id,
        name: e.name,
        dexMod: Math.floor(Math.random() * 4) - 1,
        position: e.position,
        currentHp: e.currentHp,
        maxHp: e.maxHp
      })),
      normalizedCompanions.map(c => ({
        id: c.id,
        name: c.name,
        dexMod: Math.floor((c.abilityScores.dex - 10) / 2),
        position: c.position,
        currentHp: c.currentHp,
        maxHp: c.maxHp
      }))
    );
    
    const newEncounterCombatState = createInitialCombatState(
      normalizedEnemies,
      turnOrder,
      charCurrentHp,
      charMaxHp,
      { q: 0, r: 0 },
      combatOrigin,
      {
        companions: normalizedCompanions,
        activeEncounterId: plannedEncounter?.id,
        combatLog: [`Combat begins! ${enemies.map(e => e.name).join(", ")} attack!`],
        initiativeState: initiativeStateForEncounter,
      }
    );
    setCombatState(newEncounterCombatState);
    syncToNewEngine(newEncounterCombatState, character);
    
    setMovementRange(new Set());
    
    // RESTORED: Legacy processFirstEnemyTurns for when enemies go before player in initiative
    if (turnOrder[0].type !== "player") {
      setTimeout(() => processFirstEnemyTurns(normalizedEnemies, turnOrder, charCurrentHp, combatOrigin, normalizedCompanions), 500);
    }
    
    toast({
      title: "Combat!",
      description: `${enemies.length} ${enemies.length > 1 ? "enemies" : "enemy"} attack!`,
      variant: "destructive",
    });
  };

  const buildCombatTargets = (
    playerPos: CombatPosition,
    playerHp: number,
    playerMaxHp: number,
    playerAC: number,
    playerIsUnconscious: boolean,
    playerIsConcentrating: boolean,
    companions: CombatCompanion[]
  ): CombatTarget[] => {
    const targets: CombatTarget[] = [];
    
    targets.push({
      id: 'player',
      type: 'player',
      position: playerPos,
      currentHp: playerHp,
      maxHp: playerMaxHp,
      ac: playerAC,
      role: 'striker',
      isUnconscious: playerIsUnconscious,
      isConcentrating: playerIsConcentrating,
      threatLevel: 100,
    });
    
    for (const companion of companions) {
      if (companion.isActive) {
        targets.push({
          id: companion.id,
          type: 'companion',
          position: companion.position,
          currentHp: companion.currentHp,
          maxHp: companion.maxHp,
          ac: companion.ac,
          role: companion.role,
          isUnconscious: companion.isUnconscious,
          isConcentrating: !!companion.concentration,
          threatLevel: companion.role === 'healer' ? 90 : companion.role === 'striker' ? 70 : 50,
        });
      }
    }
    
    return targets;
  };

  const getEnemyAbilityScores = (enemy: CombatEnemy): { int: number; wis: number } => {
    const templateId = enemy.templateId || enemy.name.toLowerCase().replace(/\s+/g, '_');
    const registryEntry = MONSTER_REGISTRY[templateId];
    if (registryEntry) {
      return {
        int: registryEntry.abilityScores.int,
        wis: registryEntry.abilityScores.wis,
      };
    }
    return { int: 10, wis: 10 };
  };

  const rollDamageLocal = (damageStr: string): number => {
    const matches = damageStr.match(/(\d+)?d(\d+)(?:\s*\+\s*(\d+))?/i);
    if (!matches) {
      return parseInt(damageStr) || 1;
    }
    const numDice = parseInt(matches[1]) || 1;
    const dieSize = parseInt(matches[2]);
    const modifier = parseInt(matches[3]) || 0;
    let total = 0;
    for (let i = 0; i < numDice; i++) {
      total += Math.floor(Math.random() * dieSize) + 1;
    }
    return total + modifier;
  };

  const processIntelligentEnemyTurns = (
    enemies: CombatEnemy[],
    playerPos: CombatPosition,
    playerAC: number,
    playerHp: number,
    playerMaxHp: number,
    playerIsUnconscious: boolean,
    playerIsConcentrating: boolean,
    companions: CombatCompanion[],
    terrainBlocks?: Set<string>
  ): {
    updatedEnemies: CombatEnemy[];
    updatedCompanions: CombatCompanion[];
    playerNewHP: number;
    allLogs: string[];
  } => {
    if (!enemies || enemies.length === 0) {
      return { updatedEnemies: [], updatedCompanions: companions, playerNewHP: playerHp, allLogs: [] };
    }

    const targets = buildCombatTargets(
      playerPos, playerHp, playerMaxHp, playerAC, 
      playerIsUnconscious, playerIsConcentrating, companions
    );

    let currentPlayerHP = playerHp;
    let currentCompanions = [...companions];
    const allLogs: string[] = [];
    const updatedEnemies: CombatEnemy[] = [...enemies];

    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (!enemy.isActive) continue;

      const { int, wis } = getEnemyAbilityScores(enemy);
      
      const aiEnemy: AIEnemy = {
        id: enemy.id,
        name: enemy.name,
        position: { ...enemy.position },
        speed: enemy.speed || 30,
        movementRemaining: enemy.speed || 30,
        isActive: enemy.isActive,
        aiType: determineAIType(enemy.name, enemy.attacks.map(a => ({
          name: a.name,
          damage: a.damage,
          toHit: a.toHit,
          range: a.range,
        }))),
        preferredRange: getPreferredRange(determineAIType(enemy.name, enemy.attacks.map(a => ({
          name: a.name,
          damage: a.damage,
          toHit: a.toHit,
          range: a.range,
        })))),
        attacks: enemy.attacks.map(a => ({
          name: a.name,
          damage: a.damage,
          toHit: a.toHit,
          range: a.range,
        })),
        int,
        wis,
      };

      const currentTargets = buildCombatTargets(
        playerPos, currentPlayerHP, playerMaxHp, playerAC,
        currentPlayerHP <= 0, playerIsConcentrating, currentCompanions
      );

      const activeTargets = currentTargets.filter(t => !t.isUnconscious && t.currentHp > 0);
      if (activeTargets.length === 0) {
        allLogs.push(`All targets are down!`);
        break;
      }

      const selectedTarget = selectBestTarget(aiEnemy, activeTargets, enemies.map(e => ({
        ...aiEnemy,
        id: e.id,
        name: e.name,
        position: e.position,
        isActive: e.isActive,
      })));

      const assessment = assessThreat(aiEnemy, selectedTarget, activeTargets, []);
      
      let targetingReason = '';
      if (int >= 12) {
        if (selectedTarget.role === 'healer') {
          targetingReason = `(High INT: prioritizing healer)`;
        } else if (selectedTarget.isConcentrating) {
          targetingReason = `(High INT: breaking concentration)`;
        } else {
          targetingReason = `(High INT: strategic target)`;
        }
      } else if (int >= 8) {
        if (selectedTarget.currentHp < selectedTarget.maxHp * 0.5) {
          targetingReason = `(targeting wounded)`;
        } else {
          targetingReason = `(closest target)`;
        }
      } else {
        targetingReason = `(attacking nearest)`;
      }

      const targetName = selectedTarget.type === 'player' 
        ? (character?.name || 'Hero')
        : currentCompanions.find(c => c.id === selectedTarget.id)?.name || 'Ally';

      const distanceToTarget = aiHexDistance(enemy.position, selectedTarget.position);
      const distanceFeet = distanceToTarget * 5;

      let bestAttack = enemy.attacks[0];
      let inRange = false;
      
      for (const attack of enemy.attacks) {
        const range = attack.range;
        if (!range || range.type === 'melee') {
          const meleeRange = range?.normal || 5;
          if (distanceFeet <= meleeRange) {
            bestAttack = attack;
            inRange = true;
            break;
          }
        } else if (range.type === 'ranged') {
          if (distanceFeet <= range.normal) {
            bestAttack = attack;
            inRange = true;
            break;
          }
        }
      }

      if (!inRange) {
        const moveDistance = Math.min(enemy.speed, distanceFeet - 5);
        allLogs.push(`${enemy.name} moves ${moveDistance}ft toward ${targetName} ${targetingReason}`);
        
        if (moveDistance >= distanceFeet - 5) {
          inRange = true;
        }
      }

      if (inRange && bestAttack) {
        const attackRange = bestAttack.range;
        const isMelee = !attackRange || attackRange.type === 'melee';
        const otherEnemyPositions = enemies
          .filter(e => e.id !== enemy.id && e.isActive)
          .map(e => ({ position: e.position, isActive: true }));
        const hasFlanking = isMelee && checkFlanking(enemy.position, selectedTarget.position, otherEnemyPositions);
        const targetIsUnconscious = selectedTarget.isUnconscious;
        
        const hasAdvantageSource = hasFlanking || (targetIsUnconscious && isMelee);
        const hasDisadvantageSource = false;
        const advantageReason = hasFlanking ? 'flanking' : (targetIsUnconscious ? 'target unconscious' : undefined);
        
        const attackRollResult = rollD20WithAdvantage(hasAdvantageSource ?? false, hasDisadvantageSource ?? false, advantageReason, undefined);
        
        if (attackRollResult.logPrefix) {
          allLogs.push(`${enemy.name} ${attackRollResult.logPrefix}`);
        }
        
        const totalAttack = attackRollResult.roll + bestAttack.toHit;
        const targetAC = selectedTarget.ac;
        const isCrit = attackRollResult.isCritical;
        const isHit = isCrit || (!attackRollResult.isCriticalFail && totalAttack >= targetAC);

        if (isHit) {
          const damageRoll = rollDamageLocal(bestAttack.damage);
          const totalDamage = isCrit ? damageRoll * 2 : damageRoll;

          if (selectedTarget.type === 'player') {
            currentPlayerHP = Math.max(0, currentPlayerHP - totalDamage);
            if (isCrit) {
              allLogs.push(`CRITICAL! ${enemy.name} hits ${targetName} for ${totalDamage} damage! ${targetingReason}`);
            } else {
              allLogs.push(`${enemy.name} hits ${targetName} (${totalAttack} vs AC ${targetAC}) for ${totalDamage} damage! ${targetingReason}`);
            }
          } else {
            currentCompanions = currentCompanions.map(c => {
              if (c.id === selectedTarget.id) {
                const damageResult = applyCompanionDamage(c, totalDamage, isCrit);
                
                if (isCrit) {
                  allLogs.push(`CRITICAL! ${enemy.name} hits ${c.name} for ${totalDamage} damage!${damageResult.damageLog} ${targetingReason}`);
                } else {
                  allLogs.push(`${enemy.name} hits ${c.name} (${totalAttack} vs AC ${targetAC}) for ${totalDamage} damage!${damageResult.damageLog} ${targetingReason}`);
                }
                
                if (damageResult.becameUnconscious) {
                  allLogs.push(`${c.name} falls unconscious and must make death saving throws!`);
                }
                if (damageResult.died) {
                  allLogs.push(`${c.name} has fallen in battle!`);
                }
                if (damageResult.concentrationMessage) {
                  allLogs.push(damageResult.concentrationMessage);
                }
                if (damageResult.concentrationBroken && c.concentration) {
                  allLogs.push(`${c.concentration.spellName} spell effect ends.`);
                }
                
                return damageResult.updatedCompanion;
              }
              return c;
            });
          }
        } else {
          allLogs.push(`${enemy.name} misses ${targetName} (${totalAttack} vs AC ${targetAC}) ${targetingReason}`);
        }
      } else if (!inRange) {
        allLogs.push(`${enemy.name} cannot reach ${targetName} (${Math.round(distanceFeet)}ft away)`);
      }

      updatedEnemies[i] = {
        ...enemy,
        movementRemaining: 0,
      };
    }

    return {
      updatedEnemies,
      updatedCompanions: currentCompanions,
      playerNewHP: Math.max(0, currentPlayerHP),
      allLogs,
    };
  };

  const processSingleEnemyTurn = (
    enemy: CombatEnemy,
    playerPos: CombatPosition,
    playerAC: number,
    playerHp: number,
    playerMaxHp: number,
    playerIsUnconscious: boolean,
    playerIsConcentrating: boolean,
    companions: CombatCompanion[],
    allEnemies: CombatEnemy[]
  ): {
    updatedEnemy: CombatEnemy;
    updatedCompanions: CombatCompanion[];
    playerNewHP: number;
    logs: string[];
    damageToPlayer: number;
  } => {
    if (!enemy.isActive) {
      return { 
        updatedEnemy: enemy, 
        updatedCompanions: companions, 
        playerNewHP: playerHp, 
        logs: [],
        damageToPlayer: 0 
      };
    }

    const logs: string[] = [];
    let currentPlayerHP = playerHp;
    let currentCompanions = [...companions];
    let damageToPlayer = 0;

    const { int, wis } = getEnemyAbilityScores(enemy);
    
    const aiEnemy: AIEnemy = {
      id: enemy.id,
      name: enemy.name,
      position: { ...enemy.position },
      speed: enemy.speed || 30,
      movementRemaining: enemy.speed || 30,
      isActive: enemy.isActive,
      aiType: determineAIType(enemy.name, enemy.attacks.map(a => ({
        name: a.name,
        damage: a.damage,
        toHit: a.toHit,
        range: a.range,
      }))),
      preferredRange: getPreferredRange(determineAIType(enemy.name, enemy.attacks.map(a => ({
        name: a.name,
        damage: a.damage,
        toHit: a.toHit,
        range: a.range,
      })))),
      attacks: enemy.attacks.map(a => ({
        name: a.name,
        damage: a.damage,
        toHit: a.toHit,
        range: a.range,
      })),
      int,
      wis,
    };

    const targets = buildCombatTargets(
      playerPos, currentPlayerHP, playerMaxHp, playerAC,
      currentPlayerHP <= 0 || playerIsUnconscious, playerIsConcentrating, currentCompanions
    );

    const activeTargets = targets.filter(t => !t.isUnconscious && t.currentHp > 0);
    if (activeTargets.length === 0) {
      logs.push(`${enemy.name} finds no valid targets!`);
      return { 
        updatedEnemy: { ...enemy, movementRemaining: 0 }, 
        updatedCompanions: currentCompanions, 
        playerNewHP: currentPlayerHP, 
        logs,
        damageToPlayer: 0 
      };
    }

    const selectedTarget = selectBestTarget(aiEnemy, activeTargets, allEnemies.map(e => ({
      ...aiEnemy,
      id: e.id,
      name: e.name,
      position: e.position,
      isActive: e.isActive,
    })));

    let targetingReason = '';
    if (int >= 12) {
      if (selectedTarget.role === 'healer') {
        targetingReason = `(High INT: prioritizing healer)`;
      } else if (selectedTarget.isConcentrating) {
        targetingReason = `(High INT: breaking concentration)`;
      } else {
        targetingReason = `(High INT: strategic target)`;
      }
    } else if (int >= 8) {
      if (selectedTarget.currentHp < selectedTarget.maxHp * 0.5) {
        targetingReason = `(targeting wounded)`;
      } else {
        targetingReason = `(closest target)`;
      }
    } else {
      targetingReason = `(attacking nearest)`;
    }

    const targetName = selectedTarget.type === 'player' 
      ? (character?.name || 'Hero')
      : currentCompanions.find(c => c.id === selectedTarget.id)?.name || 'Ally';

    const distanceToTarget = aiHexDistance(enemy.position, selectedTarget.position);
    const distanceFeet = distanceToTarget * 5;

    let bestAttack = enemy.attacks[0];
    let inRange = false;
    
    for (const attack of enemy.attacks) {
      const range = attack.range;
      if (!range || range.type === 'melee') {
        const meleeRange = range?.normal || 5;
        if (distanceFeet <= meleeRange) {
          bestAttack = attack;
          inRange = true;
          break;
        }
      } else if (range.type === 'ranged') {
        if (distanceFeet <= range.normal) {
          bestAttack = attack;
          inRange = true;
          break;
        }
      }
    }

    // Track the new position after movement
    let newPosition = { ...enemy.position };
    
    if (!inRange) {
      const moveDistance = Math.min(enemy.speed, distanceFeet - 5);
      const hexesToMove = Math.floor(moveDistance / 5);
      
      if (hexesToMove > 0) {
        // Calculate direction toward target and move
        const dx = selectedTarget.position.q - enemy.position.q;
        const dr = selectedTarget.position.r - enemy.position.r;
        const dist = Math.sqrt(dx*dx + dr*dr);
        
        if (dist > 0) {
          // Move toward target in hex coordinates
          const moveQ = Math.round((dx / dist) * hexesToMove);
          const moveR = Math.round((dr / dist) * hexesToMove);
          newPosition = {
            q: enemy.position.q + moveQ,
            r: enemy.position.r + moveR
          };
          logs.push(`${enemy.name} moves ${moveDistance}ft toward ${targetName} ${targetingReason}`);
        }
      }
      
      // Recalculate distance after movement
      const newDistanceToTarget = aiHexDistance(newPosition, selectedTarget.position);
      const newDistanceFeet = newDistanceToTarget * 5;
      
      // Check if now in range for melee (5ft)
      if (newDistanceFeet <= 5) {
        inRange = true;
      }
    }

    if (inRange && bestAttack) {
      const attackRange = bestAttack.range;
      const isMelee = !attackRange || attackRange.type === 'melee';
      const otherEnemyPositions = allEnemies
        .filter(e => e.id !== enemy.id && e.isActive)
        .map(e => ({ position: e.position, isActive: true }));
      const hasFlanking = isMelee && checkFlanking(enemy.position, selectedTarget.position, otherEnemyPositions);
      const targetIsUnconscious = selectedTarget.isUnconscious;
      
      const hasAdvantageSource = hasFlanking || (targetIsUnconscious && isMelee);
      const hasDisadvantageSource = false;
      const advantageReason = hasFlanking ? 'flanking' : (targetIsUnconscious ? 'target unconscious' : undefined);
      
      const attackRollResult = rollD20WithAdvantage(hasAdvantageSource ?? false, hasDisadvantageSource ?? false, advantageReason, undefined);
      
      if (attackRollResult.logPrefix) {
        logs.push(`${enemy.name} ${attackRollResult.logPrefix}`);
      }
      
      const totalAttack = attackRollResult.roll + bestAttack.toHit;
      const targetAC = selectedTarget.ac;
      const isCrit = attackRollResult.isCritical;
      const isHit = isCrit || (!attackRollResult.isCriticalFail && totalAttack >= targetAC);

      if (isHit) {
        const damageRoll = rollDamageLocal(bestAttack.damage);
        const totalDamage = isCrit ? damageRoll * 2 : damageRoll;

        if (selectedTarget.type === 'player') {
          currentPlayerHP = Math.max(0, currentPlayerHP - totalDamage);
          damageToPlayer = totalDamage;
          if (isCrit) {
            logs.push(`CRITICAL! ${enemy.name} hits ${targetName} for ${totalDamage} damage! ${targetingReason}`);
          } else {
            logs.push(`${enemy.name} hits ${targetName} (${totalAttack} vs AC ${targetAC}) for ${totalDamage} damage! ${targetingReason}`);
          }
        } else {
          currentCompanions = currentCompanions.map(c => {
            if (c.id === selectedTarget.id) {
              const damageResult = applyCompanionDamage(c, totalDamage, isCrit);
              
              if (isCrit) {
                logs.push(`CRITICAL! ${enemy.name} hits ${c.name} for ${totalDamage} damage!${damageResult.damageLog} ${targetingReason}`);
              } else {
                logs.push(`${enemy.name} hits ${c.name} (${totalAttack} vs AC ${targetAC}) for ${totalDamage} damage!${damageResult.damageLog} ${targetingReason}`);
              }
              
              if (damageResult.becameUnconscious) {
                logs.push(`${c.name} falls unconscious and must make death saving throws!`);
              }
              if (damageResult.died) {
                logs.push(`${c.name} has fallen in battle!`);
              }
              if (damageResult.concentrationMessage) {
                logs.push(damageResult.concentrationMessage);
              }
              if (damageResult.concentrationBroken && c.concentration) {
                logs.push(`${c.concentration.spellName} spell effect ends.`);
              }
              
              return damageResult.updatedCompanion;
            }
            return c;
          });
        }
      } else {
        logs.push(`${enemy.name} misses ${targetName} (${totalAttack} vs AC ${targetAC}) ${targetingReason}`);
      }
    } else if (!inRange) {
      logs.push(`${enemy.name} cannot reach ${targetName} (${Math.round(distanceFeet)}ft away)`);
    }

    return {
      updatedEnemy: { ...enemy, position: newPosition, movementRemaining: 0 },
      updatedCompanions: currentCompanions,
      playerNewHP: Math.max(0, currentPlayerHP),
      logs,
      damageToPlayer,
    };
  };

  const processFirstEnemyTurns = (
    enemies: CombatEnemy[], 
    turnOrder: { id: string; type: "player" | "enemy" | "companion"; initiative: number }[], 
    initialHp: number,
    combatOrigin: { q: number; r: number },
    companionCombatants: CombatCompanion[]
  ) => {
    const playerTurnIndex = turnOrder.findIndex(t => t.type === "player");
    if (playerTurnIndex < 0) {
      console.error("No player in turn order! Aborting enemy turns.");
      return;
    }
    
    const logs: string[] = [];
    
    for (let i = 0; i < playerTurnIndex; i++) {
      const turnEntry = turnOrder[i];
      if (turnEntry.type === "companion") {
        logs.push(`${turnEntry.id.replace('companion-', '')} readies for battle.`);
      }
    }
    
    const playerCombatPos: CombatPosition = { q: 0, r: 0 };
    const playerAC = calculatePlayerAC();
    const charMaxHp = character ? calculateMaxHP(character) : initialHp;
    

    const openingIds = new Set(turnOrder.slice(0,playerTurnIndex).filter(t=>t.type==="enemy").map(t=>t.id));
    const result = processIntelligentEnemyTurns(
      enemies.filter(e=>openingIds.has(e.id)),
      playerCombatPos,
      playerAC,
      initialHp,
      charMaxHp,
      false,
      !!combatState?.playerConcentration,
      companionCombatants,
      undefined
    );
    
    logs.push(...result.allLogs);
    
    const updatedEnemies = enemies.map(e=>result.updatedEnemies.find(updated=>updated.id===e.id) ?? e);
    const newPlayerHp = result.playerNewHP;
    
    if (newPlayerHp <= 0) {
      logs.push(`${character?.name || "Hero"} falls unconscious!`);
    }
    
    const updatedCompanions = result.updatedCompanions;
    
    setCombatState(prev => {
      if (!prev) return prev;
      
      const mergedCompanions = prev.companions?.map(c => {
        const updated = updatedCompanions.find(uc => uc.id === c.id);
        return updated || c;
      }) || updatedCompanions;
      
      return {
        ...prev,
        enemies: updatedEnemies,
        companions: mergedCompanions,
        currentTurnIndex: playerTurnIndex >= 0 ? playerTurnIndex : 0,
        combatLog: [...prev.combatLog, ...logs],
        playerActionUsed: false,
        playerBonusUsed: false,
        playerMovementUsed: 0,
        playerCurrentHp: newPlayerHp,
      };
    });
    
    if (mapState) {
      const updatedCells = mapState.cells.map(c => {
        const worldQ = c.q;
        const worldR = c.r;
        const combatQ = worldQ - combatOrigin.q;
        const combatR = worldR - combatOrigin.r;
        
        const hasEnemy = updatedEnemies.some(e => 
          e.position.q === combatQ && 
          e.position.r === combatR && 
          e.isActive
        );
        const hasCompanion = updatedCompanions.some(comp => 
          comp.position.q === combatQ && 
          comp.position.r === combatR && 
          comp.isActive
        );
        
        // Preserve player/npc markers
        const isPlayerCell = c.occupiedBy === "player" || c.occupiedBy === "npc";
        
        if (hasEnemy && !isPlayerCell) {
          return { ...c, occupiedBy: "enemy" as const };
        }
        if (hasCompanion && !isPlayerCell && !hasEnemy) {
          return { ...c, occupiedBy: "companion" as const };
        }
        if (!hasEnemy && !hasCompanion && (c.occupiedBy === "enemy" || c.occupiedBy === "companion")) {
          return { ...c, occupiedBy: undefined };
        }
        return c;
      });
      setMapState({ ...mapState, cells: updatedCells });
    }
    
    if (newPlayerHp <= 0) {
      setTimeout(() => {
        toast({
          title: "Defeated!",
          description: "You have fallen in battle. Retreating to the inn...",
          variant: "destructive",
        });
        setTimeout(() => {
          setCombatState(null);
          setSelectedEnemy(null);
          setGameMode("inn");
          setMapState(null);
          bossListenerUnsubscribeRef.current?.();
          bossListenerUnsubscribeRef.current = null;
          bossPhaseControllerRef.current = null;
          setBossPhaseState(null);
        }, 1000);
      }, 500);
    }
  };

  const handleHexClick = (cell: HexCell) => {
    if (!mapState) return;
    
    // Prevent exploration movement and encounter triggers during combat
    if (combatState) {
      // During combat, use the combat movement system instead
      return;
    }
    
    const key = `${cell.q},${cell.r}`;
    if (!movementRange.has(key)) return;
    
    const perceptionRadius = getPerceptionRadius();
    const revealHexes = getHexesInRadius(cell.q, cell.r, perceptionRadius);
    const revealKeys = new Set(revealHexes.map(h => `${h.q},${h.r}`));
    
    const newCells = mapState.cells.map(c => {
      const cellKey = `${c.q},${c.r}`;
      if (revealKeys.has(cellKey)) {
        return { ...c, revealed: true };
      }
      return c;
    });
    
    const newMapState = {
      ...mapState,
      cells: newCells,
      playerPosition: { q: cell.q, r: cell.r },
    };
    setMapState(newMapState);
    calculateMovementRange({ q: cell.q, r: cell.r }, newCells);
    
    if (cell.hasEncounter) {
      triggerEncounter(newMapState, cell);
      return;
    } else if (cell.isObjective && activeQuest?.bossId) {
      const isFinalZone = mapState.zoneIndex === activeQuest.zones.length - 1;
      if (isFinalZone) {
        triggerBossEncounter(newMapState, cell);
        return;
      }
    } else if (cell.hasLoot) {
      // Target the chest instead of auto-interacting
      setTargetedInteractable({ hex: cell, type: 'chest' });
      addActivityLog(`You see a chest at this location. Use Interact to open it.`, 'discovery');
      toast({
        title: "Chest Found!",
        description: "Click Interact to open the chest.",
      });
      return;
    } else if (cell.isPortal && activeQuest) {
      // Target the portal instead of auto-interacting
      setTargetedInteractable({ hex: cell, type: 'portal' });
      addActivityLog(`You discover a shimmering portal. Use Interact to enter.`, 'discovery');
      toast({
        title: "Portal Found!",
        description: "Click Interact to enter the portal.",
      });
    }
  };
  
  // Handle interaction with targeted objects
  const handleInteract = () => {
    if (!targetedInteractable || !mapState || !character) return;
    
    const { hex, type } = targetedInteractable;
    
    // Check if player is on or adjacent to the target
    const playerPos = mapState.playerPosition;
    const distance = Math.abs(hex.q - playerPos.q) + Math.abs(hex.r - playerPos.r);
    if (distance > 1) {
      toast({
        title: "Too Far",
        description: "Move closer to interact with this object.",
        variant: "destructive",
      });
      return;
    }
    
    if (type === 'chest') {
      // Generate loot and show dialog
      const loot = generateChestLoot();
      setCurrentLoot(loot);
      setShowLootDialog(true);
      addActivityLog(`${character.name} opens the chest!`, 'loot');
      
      // Mark chest as looted
      const updatedCells = mapState.cells.map(c => {
        if (c.q === hex.q && c.r === hex.r) {
          return { ...c, hasLoot: false };
        }
        return c;
      });
      setMapState({ ...mapState, cells: updatedCells });
      setTargetedInteractable(null);
      
    } else if (type === 'portal') {
      const portalInfo = questOrchestrator.currentZone?.exits.find(
        e => e.q === hex.q && e.r === hex.r
      );
      
      const inventory = (character.inventory as Array<{ id?: string; name: string; quantity?: number; type?: string }>) || [];
      const hasMysteriousKey = inventory.some(item => 
        item.name.toLowerCase().includes('mysterious key') || 
        item.name.toLowerCase().includes('portal key')
      );
      
      const currentZoneInfo = activeQuest?.zones[mapState.zoneIndex];
      const portalGateItem = currentZoneInfo?.portalGateItem;
      
      if (portalInfo && portalInfo.toZone) {
        const portalState = questOrchestrator.getPortalState(portalInfo.portalId || 'exit_portal');
        
        if (portalState && portalState.isLocked) {
          if (hasMysteriousKey) {
            const keyIndex = inventory.findIndex(item => 
              item.name.toLowerCase().includes('mysterious key') || 
              item.name.toLowerCase().includes('portal key')
            );
            
            if (keyIndex >= 0) {
              const updatedInventory = [...inventory];
              const keyItem = updatedInventory[keyIndex];
              if (keyItem.quantity && keyItem.quantity > 1) {
                updatedInventory[keyIndex] = { ...keyItem, quantity: keyItem.quantity - 1 };
              } else {
                updatedInventory.splice(keyIndex, 1);
              }
              
              fetch(`/api/characters/${character.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ inventory: updatedInventory })
              }).then(() => {
                queryClient.invalidateQueries({ queryKey: ["/api/characters", id] });
              }).catch(err => console.error('Failed to update inventory:', err));
              
              addActivityLog(`${character.name} uses a Mysterious Key to unlock the portal!`, 'exploration');
              toast({
                title: "Portal Unlocked!",
                description: "The Mysterious Key dissolves as the portal activates.",
              });
              
              const targetZone = questOrchestrator.state?.quest?.zones.find((z: { id: string }) => z.id === portalInfo.toZone);
              if (targetZone) {
                setPendingZoneTransition({ zoneIndex: targetZone.order, zoneName: targetZone.name });
                setShowPortalDialog(true);
                setTargetedInteractable(null);
              }
              return;
            }
          }
          
          const requiredItems = portalState.requiredItems;
          toast({
            title: "Portal Locked",
            description: requiredItems?.length 
              ? `Required: ${requiredItems.join(', ')} (or a Mysterious Key)`
              : "This portal is locked. Find a Mysterious Key to open it.",
            variant: "destructive",
          });
          return;
        }
        
        const targetZone = questOrchestrator.state?.quest?.zones.find((z: { id: string }) => z.id === portalInfo.toZone);
        if (targetZone) {
          setPendingZoneTransition({ zoneIndex: targetZone.order, zoneName: targetZone.name });
          setShowPortalDialog(true);
          setTargetedInteractable(null);
        }
      } else if (activeQuest) {
        const nextZoneIndex = (mapState.zoneIndex + 1);
        if (nextZoneIndex < activeQuest.zones.length) {
          const nextZone = activeQuest.zones[nextZoneIndex];
          
          if (portalGateItem) {
            const hasGateItem = inventory.some(item => 
              item.name.toLowerCase().includes(portalGateItem.toLowerCase())
            );
            const hasKey = hasMysteriousKey;
            
            if (!hasGateItem && !hasKey) {
              toast({
                title: "Portal Locked",
                description: `You need a ${portalGateItem} or a Mysterious Key to unlock this portal.`,
                variant: "destructive",
              });
              return;
            }
            
            if (hasKey && !hasGateItem) {
              const keyIndex = inventory.findIndex(item => 
                item.name.toLowerCase().includes('mysterious key') || 
                item.name.toLowerCase().includes('portal key')
              );
              
              if (keyIndex >= 0) {
                const updatedInventory = [...inventory];
                const keyItem = updatedInventory[keyIndex];
                if (keyItem.quantity && keyItem.quantity > 1) {
                  updatedInventory[keyIndex] = { ...keyItem, quantity: keyItem.quantity - 1 };
                } else {
                  updatedInventory.splice(keyIndex, 1);
                }
                
                fetch(`/api/characters/${character.id}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ inventory: updatedInventory })
                }).then(() => {
                  queryClient.invalidateQueries({ queryKey: ["/api/characters", id] });
                }).catch(err => console.error('Failed to update inventory:', err));
                
                addActivityLog(`${character.name} uses a Mysterious Key to unlock the portal!`, 'exploration');
                toast({
                  title: "Portal Unlocked!",
                  description: "The Mysterious Key dissolves as the portal activates.",
                });
              }
            } else if (hasGateItem) {
              const gateItemIndex = inventory.findIndex(item => 
                item.name.toLowerCase().includes(portalGateItem.toLowerCase())
              );
              
              if (gateItemIndex >= 0) {
                const updatedInventory = [...inventory];
                const gateItem = updatedInventory[gateItemIndex];
                if (gateItem.quantity && gateItem.quantity > 1) {
                  updatedInventory[gateItemIndex] = { ...gateItem, quantity: gateItem.quantity - 1 };
                } else {
                  updatedInventory.splice(gateItemIndex, 1);
                }
                
                fetch(`/api/characters/${character.id}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ inventory: updatedInventory })
                }).then(() => {
                  queryClient.invalidateQueries({ queryKey: ["/api/characters", id] });
                }).catch(err => console.error('Failed to update inventory:', err));
                
                addActivityLog(`${character.name} uses the ${portalGateItem} to unlock the portal!`, 'exploration');
                toast({
                  title: "Portal Unlocked!",
                  description: `The ${portalGateItem} activates the portal.`,
                });
              }
            }
          }
          
          setPendingZoneTransition({ zoneIndex: nextZoneIndex, zoneName: nextZone.name });
          setShowPortalDialog(true);
          setTargetedInteractable(null);
        } else {
          toast({
            title: "Quest Complete!",
            description: "You've reached the final destination. Return to the inn to claim your reward!",
          });
          setTargetedInteractable(null);
        }
      }
    } else if (type === 'door') {
      // Handle door opening
      addActivityLog(`${character.name} opens the door.`, 'exploration');
      toast({ title: "Door Opened", description: "The door creaks open." });
      setTargetedInteractable(null);
    }
  };
  
  // Generate random loot for chests
  const generateChestLoot = (): Array<{ name: string; type: string; quantity: number; rarity?: string }> => {
    const loot: Array<{ name: string; type: string; quantity: number; rarity?: string }> = [];
    
    // Always gold
    const goldAmount = Math.floor(Math.random() * 50) + 10;
    loot.push({ name: 'Gold Coins', type: 'currency', quantity: goldAmount });
    
    // Random chance for items
    const itemRoll = Math.random();
    if (itemRoll < 0.6) {
      // Common healing potion
      loot.push({ name: 'Potion of Healing', type: 'consumable', quantity: 1, rarity: 'common' });
    }
    if (itemRoll < 0.3) {
      // Uncommon item
      const uncommonItems = ['Antidote', 'Scroll of Protection', 'Rope of Climbing'];
      loot.push({ 
        name: uncommonItems[Math.floor(Math.random() * uncommonItems.length)], 
        type: 'consumable', 
        quantity: 1, 
        rarity: 'uncommon' 
      });
    }
    if (itemRoll < 0.1) {
      // Rare item
      const rareItems = ['Greater Healing Potion', 'Potion of Invisibility', 'Scroll of Fireball'];
      loot.push({ 
        name: rareItems[Math.floor(Math.random() * rareItems.length)], 
        type: 'consumable', 
        quantity: 1, 
        rarity: 'rare' 
      });
    }
    
    return loot;
  };
  
  // Collect loot from chest
  const collectLoot = async () => {
    if (!character || currentLoot.length === 0) return;
    
    const inventory = (character.inventory as Array<{ id?: string; name: string; quantity?: number; type?: string; isConsumable?: boolean }>) || [];
    const updatedInventory = [...inventory];
    let goldToAdd = 0;
    
    for (const item of currentLoot) {
      if (item.type === 'currency') {
        goldToAdd += item.quantity;
      } else {
        // Add to inventory
        const existingIdx = updatedInventory.findIndex(i => i.name === item.name);
        if (existingIdx >= 0) {
          updatedInventory[existingIdx] = {
            ...updatedInventory[existingIdx],
            quantity: (updatedInventory[existingIdx].quantity || 1) + item.quantity
          };
        } else {
          updatedInventory.push({
            id: `loot-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            name: item.name,
            quantity: item.quantity,
            type: item.type,
            isConsumable: item.type === 'consumable'
          });
        }
      }
    }
    
    // Update character inventory via API
    try {
      const inventoryRes = await fetch(`/api/characters/${character.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ inventory: updatedInventory })
      });
      if (!inventoryRes.ok) {
        throw new Error('Failed to save inventory');
      }
      
      // Update gold in threshold session
      if (goldToAdd > 0 && session) {
        const goldRes = await fetch(`/api/threshold/${character.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ gold: (session.gold || 0) + goldToAdd })
        });
        if (!goldRes.ok) {
          throw new Error('Failed to save gold');
        }
      }
      
      // Also update quest progress for collect objectives (await for real-time sync)
      // Let failures bubble up so the catch block can handle them properly
      if (activeCharacterQuest) {
        const collectPromises = currentLoot
          .filter(item => item.type !== 'currency')
          .map(item => 
            questProgressMutation.mutateAsync({
              questId: activeCharacterQuest.questId,
              objectiveTarget: item.name,
              amount: item.quantity,
            })
          );
        
        if (collectPromises.length > 0) {
          await Promise.all(collectPromises);
        }
      }
      
      // Also update orchestrator for Echoing Threshold quest tracking
      if (gameMode === 'quest_exploration') {
        for (const item of currentLoot) {
          if (item.type !== 'currency') {
            questOrchestrator.collectItem(item.name);
          }
        }
      }
      
      // Force real-time refresh of character and session data AFTER quest updates
      await queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
      await queryClient.invalidateQueries({ queryKey: ["/api/characters", id] });
      await refetch(); // Refresh exploration view immediately
      
      const itemNames = currentLoot.map(i => i.name).join(', ');
      addActivityLog(`Collected: ${itemNames}`, 'loot');
      toast({ title: "Loot Collected!", description: itemNames });
      
      // Only close dialog on success - keeps it open for retry on failure
      setShowLootDialog(false);
      setCurrentLoot([]);
    } catch (err) {
      console.error('Failed to collect loot:', err);
      // Refetch anyway to show any partial state
      await queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
      await queryClient.invalidateQueries({ queryKey: ["/api/characters", id] });
      toast({ title: "Error", description: "Failed to collect loot. Please try again.", variant: "destructive" });
      // Dialog stays open for retry
    }
  };
  
  const handleZoneTransition = () => {
    if (!pendingZoneTransition || !activeQuest) return;
    
    setShowPortalDialog(false);
    
    const targetZoneId = questOrchestrator.state?.quest?.zones.find(
      (z: { order: number }) => z.order === pendingZoneTransition.zoneIndex
    )?.id;
    
    if (targetZoneId) {
      const portalId = questOrchestrator.currentZone?.exits.find(e => e.toZone === targetZoneId)?.portalId || 'exit_portal';
      const newZone = questOrchestrator.usePortal(portalId);
      
      if (newZone) {
        const zoneDef = questOrchestrator.state?.currentZoneDef;
        const perceptionRadius = getPerceptionRadius();
        const revealHexes = getHexesInRadius(0, 0, perceptionRadius);
        const revealKeys = new Set(revealHexes.map(h => `${h.q},${h.r}`));
        
        const cells: HexCell[] = [];
        newZone.hexes.forEach((hex, key) => {
          const terrainMap: Record<string, TerrainType> = {
            'grass': 'grass',
            'forest': 'forest',
            'dirt': 'road',
            'stone': 'mountain',
            'water': 'water',
            'deep_water': 'water',
            'mud': 'swamp',
            'swamp': 'swamp',
            'sand': 'grass',
            'snow': 'mountain',
            'cave_floor': 'cave',
            'cave': 'cave',
            'dungeon_floor': 'ruins',
            'ruins': 'ruins',
            'mountain': 'mountain',
            'road': 'road'
          };
          
          // Map object types from shared mapEngine to local ObjectType
          const objectMap: Record<string, ObjectType> = {
            'tree_oak': 'tree_oak', 'tree_pine': 'tree_pine', 'tree_dead': 'tree_dead',
            'bush': 'bush', 'shrub': 'shrub', 'rock_small': 'rock_small',
            'rock_large': 'rock_large', 'boulder': 'boulder', 'ruins_pillar': 'ruins_pillar',
            'ruins_wall': 'ruins_pillar', 'ruins_archway': 'ruins_pillar', 'chest': 'none',
            'shrine': 'ruins_pillar', 'altar': 'ruins_pillar', 'statue': 'ruins_pillar',
            'cave_stalagmite': 'boulder', 'cave_crystal': 'rock_small', 'none': 'none',
          };
          
          let cellObject: ObjectType = objectMap[hex.object] || 'none';
          const cellTerrain = terrainMap[hex.terrain] || 'grass';
          
          if (cellObject === 'none' && hex.object !== 'chest') {
            const treeNoise = fractalNoise(hex.q, hex.r, 12345);
            const bushNoise = fractalNoise(hex.q, hex.r, 23456);
            const rockNoise = fractalNoise(hex.q, hex.r, 34567);
            const varietyNoise = seededNoise(hex.q, hex.r, 45678);
            
            const neighbors = [
              { q: hex.q + 1, r: hex.r }, { q: hex.q - 1, r: hex.r },
              { q: hex.q, r: hex.r + 1 }, { q: hex.q, r: hex.r - 1 },
            ];
            let atEdge = false;
            let nearMountain = false;
            for (const n of neighbors) {
              const neighborHex = newZone.hexes.get(`${n.q},${n.r}`);
              if (neighborHex && neighborHex.terrain !== hex.terrain) atEdge = true;
              if (neighborHex && (neighborHex.terrain === 'stone' || neighborHex.terrain === 'cave_floor')) nearMountain = true;
            }
            
            if (cellTerrain === 'forest') {
              if (treeNoise > 0.3) cellObject = varietyNoise > 0.6 ? 'tree_pine' : 'tree_oak';
              else if (bushNoise > 0.55) cellObject = varietyNoise > 0.5 ? 'bush' : 'shrub';
            } else if (cellTerrain === 'grass') {
              if (atEdge && treeNoise > 0.5) cellObject = varietyNoise > 0.5 ? 'tree_oak' : 'tree_pine';
              else if (treeNoise > 0.7) cellObject = varietyNoise > 0.5 ? 'tree_oak' : 'tree_pine';
              else if (bushNoise > 0.65) cellObject = varietyNoise > 0.5 ? 'bush' : 'shrub';
              else if (rockNoise > 0.8 && nearMountain) cellObject = 'rock_small';
            } else if (cellTerrain === 'mountain' || cellTerrain === 'cave') {
              if (rockNoise > 0.4) cellObject = varietyNoise > 0.6 ? 'boulder' : 'rock_large';
              else if (rockNoise > 0.25) cellObject = 'rock_small';
            } else if (cellTerrain === 'swamp') {
              if (treeNoise > 0.55) cellObject = 'tree_dead';
              else if (bushNoise > 0.6) cellObject = 'shrub';
            } else if (cellTerrain === 'ruins') {
              if (rockNoise > 0.5) cellObject = varietyNoise > 0.4 ? 'ruins_pillar' : 'rock_large';
              else if (bushNoise > 0.7) cellObject = 'bush';
            }
            
            const clearingNoise = fractalNoise(hex.q * 0.5, hex.r * 0.5, 56789);
            if (clearingNoise < 0.25 && cellObject !== 'none') {
              if (seededNoise(hex.q, hex.r, 67890) > 0.3) cellObject = 'none';
            }
            
            const distFromOrigin = Math.abs(hex.q) + Math.abs(hex.r) + Math.abs(-hex.q - hex.r);
            if (distFromOrigin <= 2) cellObject = 'none';
          }
          
          cells.push({
            q: hex.q,
            r: hex.r,
            terrain: cellTerrain,
            revealed: revealKeys.has(`${hex.q},${hex.r}`) || (hex.q === 0 && hex.r === 0),
            hasEncounter: false,
            hasLoot: hex.object === 'chest',
            isObjective: false,
            isPortal: newZone.exits.some(e => e.q === hex.q && e.r === hex.r),
            object: cellObject,
          });
        });
        
        const encounters = questOrchestrator.encounters;
        encounters.forEach(enc => {
          const cell = cells.find(c => c.q === enc.hexPosition.q && c.r === enc.hexPosition.r);
          if (cell) {
            cell.hasEncounter = true;
            cell.encounterType = enc.difficulty;
          }
        });
        
        const isFinalZone = zoneDef?.order === (questOrchestrator.state?.quest?.zones.length ?? 0) - 1;
        const isBossQuest = zoneDef?.isBossZone;
        
        if (isFinalZone && isBossQuest) {
          const bossEncounter = questOrchestrator.bossEncounter;
          if (bossEncounter) {
            const bossCell = cells.find(c => c.q === bossEncounter.arenaCenter.q && c.r === bossEncounter.arenaCenter.r);
            if (bossCell) {
              bossCell.isObjective = true;
              bossCell.terrain = "ruins";
            }
          }
        }
        
        const entrance = newZone.entrances[0];
        const startPos = entrance ? { q: entrance.q, r: entrance.r } : { q: 0, r: 0 };
        
        setMapState({
          cells,
          playerPosition: startPos,
          zoneIndex: pendingZoneTransition.zoneIndex,
          zoneName: zoneDef?.name || pendingZoneTransition.zoneName,
        });
        calculateMovementRange(startPos, cells);
        setPendingZoneTransition(null);
        
        toast({
          title: `Entered ${zoneDef?.name || pendingZoneTransition.zoneName}`,
          description: isFinalZone && isBossQuest 
            ? "The boss awaits! Seek out their lair!"
            : `Zone ${pendingZoneTransition.zoneIndex + 1} of ${questOrchestrator.state?.quest?.zones.length ?? 0}`,
        });
        return;
      }
    }
    
    const zone = activeQuest.zones[pendingZoneTransition.zoneIndex];
    const perceptionRadius = getPerceptionRadius();
    const revealHexes = getHexesInRadius(0, 0, perceptionRadius);
    const revealKeys = new Set(revealHexes.map(h => `${h.q},${h.r}`));
    
    let cells = generateZoneMap(zone.theme, zone.size, zone.encounterDensity).map(c => ({
      ...c,
      revealed: revealKeys.has(`${c.q},${c.r}`) || (c.q === 0 && c.r === 0),
    }));
    
    const isFinalZone = pendingZoneTransition.zoneIndex === activeQuest.zones.length - 1;
    const isBossQuest = !!activeQuest.bossId;
    
    if (isFinalZone && isBossQuest) {
      const portal = cells.find(c => c.isPortal);
      if (portal) {
        portal.isPortal = false;
        portal.isObjective = true;
        portal.terrain = "ruins";
      }
    }
    
    setMapState({
      cells,
      playerPosition: { q: 0, r: 0 },
      zoneIndex: pendingZoneTransition.zoneIndex,
      zoneName: zone.name,
    });
    calculateMovementRange({ q: 0, r: 0 }, cells);
    setPendingZoneTransition(null);
    
    toast({
      title: `Entered ${zone.name}`,
      description: isFinalZone && isBossQuest 
        ? "The boss awaits! Seek out their lair!"
        : `Zone ${pendingZoneTransition.zoneIndex + 1} of ${activeQuest.zones.length}`,
    });
  };

  const returnToInn = () => {
    if (combatState?.activeEncounterId && questOrchestrator.state) {
      questOrchestrator.markEncounterComplete(combatState.activeEncounterId, false);
    }
    setCombatState(null);
    setSelectedEnemy(null);
    setGameMode("inn");
    setMapState(null);
    setMovementRange(new Set());
    bossListenerUnsubscribeRef.current?.();
    bossListenerUnsubscribeRef.current = null;
    bossPhaseControllerRef.current = null;
    setBossPhaseState(null);
  };

  const currentTurnEntry = combatState?.turnOrder[combatState.currentTurnIndex];
  const isPlayerTurnGlobal = currentTurnEntry?.type === "player";

  // MOVED: endCombatGlobal must be defined before attackEnemyGlobal and endPlayerTurnGlobal
  // Accept optional finalEnemies parameter to avoid stale closure state
  const endCombatGlobal = useCallback(async (victory: boolean, finalEnemies?: CombatEnemy[]) => {
    if (!combatState) return;
    
    // Use passed enemies if available (avoids stale closure), otherwise fall back to combatState
    const enemiesForLoot = finalEnemies || combatState.enemies;
    
    if (combatState.activeEncounterId && questOrchestrator.state) {
      questOrchestrator.markEncounterComplete(combatState.activeEncounterId, victory);
    }
    
    if (victory) {
      if (enemiesForLoot.some(e=>e.isBoss)) questOrchestrator.defeatBoss();
      if (activeCharacterQuest?.questId === "cave-collapse" && questOrchestrator.state?.currentZoneDef.order === 1) {
        await questProgressMutation.mutateAsync({questId:"cave-collapse",objectiveTarget:"Unstable Chamber",amount:1})
          .catch(()=>toast({title:"Chamber progress could not be saved",variant:"destructive"}));
      }
      // Use enemiesForLoot instead of combatState.enemies to get current defeated enemies
      const defeatedEnemies = enemiesForLoot.filter(e => !e.isActive);
      const enemyNames: string[] = defeatedEnemies.map(e => e.name);
      
      if (activeCharacterQuest && enemyNames.length > 0) {
        const killCounts: Record<string, number> = {};
        enemyNames.forEach(name => {
          killCounts[name] = (killCounts[name] || 0) + 1;
        });
        
        try {
          for (const [enemyName,count] of Object.entries(killCounts)) {
            await questProgressMutation.mutateAsync({
              questId: activeCharacterQuest.questId,
              objectiveTarget: enemyName,
              amount: count,
            });
          }
        } catch (err) {
          console.error('Quest progress update failed:', err);
          toast({
            title: "Quest Progress Error",
            description: "Some kill progress may not have saved.",
            variant: "destructive"
          });
        }
      }
      
      try {
        await queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
        await queryClient.invalidateQueries({ queryKey: ["/api/characters", id] });
        await refetch();
      } catch (err) {
        console.error('Data refresh failed:', err);
      }
      
      const monsterXpBreakdown: { name: string; xp: number }[] = [];
      const lootResult = generateCombatLoot(
        defeatedEnemies.map(e => {
          const templateId = e.templateId || e.name.toLowerCase().replace(/\s+/g, '_');
          const registryEntry = MONSTER_REGISTRY[templateId];
          const xp = registryEntry?.experiencePoints || 0;
          monsterXpBreakdown.push({ name: e.name, xp });
          console.log(`[XP] ${e.name} (templateId: ${templateId}) → CR ${e.cr}, Registry XP: ${xp}`);
          return {
            name: e.name,
            cr: e.cr,
            isBoss: e.isBoss,
            xp: xp
          };
        })
      );
      
      const totalXp = lootResult.xp;
      const partySize = 1 + partyMembers.length;
      const xpPerMember = Math.floor(totalXp / partySize);
      
      console.log(`[XP Summary] Total: ${totalXp} XP | Party Size: ${partySize} | Per Member: ${xpPerMember} XP`);
      monsterXpBreakdown.forEach(m => console.log(`  - ${m.name}: ${m.xp} XP`));
      
      defeatedEnemies.forEach(e => {
        const creatureType = getCreatureType(e.name);
        const templateId = e.templateId || e.name.toLowerCase().replace(/\s+/g, '_');
        const registryEntry = MONSTER_REGISTRY[templateId];
        console.log(`[Loot] ${e.name} is a ${creatureType} (CR ${e.cr}, Registry XP: ${registryEntry?.experiencePoints || 'N/A'})`);
      });
      
      const lootItems = lootResult.items.map(item => ({
        ...item,
        name: item.name,
        rarity: item.rarity,
        value: item.value,
        description: item.description,
        category: item.category
      }));
      
      setVictoryRewards({
        claimId: crypto.randomUUID(),
        xp: xpPerMember,
        gold: lootResult.gold,
        items: lootItems,
        components: lootResult.components,
        defeatedEnemies: enemyNames,
        xpBreakdown: {
          totalXp,
          partySize,
          xpPerMember,
          monsterXp: monsterXpBreakdown,
        },
      });
    } else {
      // Show defeat dialog - keep combat state for proper rendering
      setShowDefeatDialog(true);
      // Don't clear combat state yet - wait for dialog dismissal
      // Just clean up boss controller
      bossListenerUnsubscribeRef.current?.();
      bossListenerUnsubscribeRef.current = null;
      bossPhaseControllerRef.current = null;
      setBossPhaseState(null);
      // Stay in current mode until user clicks Return to Inn
      return;
    }
    
    setCombatState(null);
    setSelectedEnemy(null);
    bossListenerUnsubscribeRef.current?.();
    bossListenerUnsubscribeRef.current = null;
    bossPhaseControllerRef.current = null;
    setBossPhaseState(null);
    setGameMode("exploration");
    
    if (mapState) {
      const updatedCells = mapState.cells.map(c => ({
        ...c,
        occupiedBy: c.occupiedBy === "enemy" ? undefined : c.occupiedBy,
      }));
      setMapState({ ...mapState, cells: updatedCells });
      calculateMovementRange(mapState.playerPosition, updatedCells);
    }
  }, [combatState, mapState, toast, questOrchestrator, activeCharacterQuest, questProgressMutation, id, refetch, partyMembers, calculateMovementRange]);

  const attackEnemyGlobal = useCallback((enemy: CombatEnemy) => {
    if (!combatState || !character || combatState.playerActionUsed || !isPlayerTurnGlobal) return;
    
    // Cannot attack while unconscious - check for TPK and return to inn
    if (combatState.playerIsUnconscious || combatState.playerCurrentHp <= 0) {
      const hasActiveCompanions = combatState.companions?.some(c => c.isActive && !c.isUnconscious);
      if (!hasActiveCompanions) {
        toast({
          title: "Defeated!",
          description: "You have fallen in battle with no allies to save you. Retreating to the inn...",
          variant: "destructive",
        });
        setTimeout(() => {
          setCombatState(null);
          setSelectedEnemy(null);
          setGameMode("inn");
          setMapState(null);
          bossListenerUnsubscribeRef.current?.();
          bossListenerUnsubscribeRef.current = null;
          bossPhaseControllerRef.current = null;
          setBossPhaseState(null);
        }, 1000);
      }
      return;
    }
    
    // RESTORED: Legacy attack system - directly calculate and apply damage
    const equippedWeapon = resolveWeapon(character);
    const weaponDesc = equippedWeapon?.description?.toLowerCase() || "";
    const weaponName = equippedWeapon?.name?.toLowerCase() || "";
    const isRanged = weaponDesc.includes("ammunition") || weaponDesc.includes("ranged") || 
      weaponName.includes("bow") || weaponName.includes("crossbow") || weaponName.includes("dart") || 
      weaponName.includes("sling");
    
    const weaponItem = equippedWeapon as unknown as EquipmentItem | null;
    const attackBonus = calculateAttackBonus(character, weaponItem, isRanged);
    const damageBonus = calculateDamageBonus(character, weaponItem, isRanged);
    const weaponDamage = getWeaponDamage(weaponItem, character);
    
    const playerPos = combatState.playerCombatPosition || { q: 0, r: 0 };
    const companionPositions = (combatState.companions || [])
      .filter(c => c.isActive && !c.isUnconscious)
      .map(c => ({ position: c.position, isActive: true }));
    const hasFlanking = !isRanged && checkFlankingForPlayer(playerPos, enemy.position, companionPositions, playerPos);
    
    const distance = companionHexDistance(playerPos, enemy.position)*5;
    const tags = [weaponDesc,weaponName,weaponItem?.properties,weaponItem?.range].join(" ").toLowerCase();
    const thrown = distance > 5 && /thrown|javelin|dagger|handaxe|spear/.test(tags);
    const ranges = tags.match(/(\d+)\s*\/\s*(\d+)/);
    const defaults = /longbow/.test(tags) ? [150,600] : /heavy crossbow/.test(tags) ? [100,400] :
      /hand crossbow|sling/.test(tags) ? [30,120] : /javelin/.test(tags) ? [30,120] :
      thrown || /dart/.test(tags) ? [20,60] : [80,320];
    const [normal,far] = ranges ? [Number(ranges[1]),Number(ranges[2])] : defaults;
    const rangedAttack = isRanged || thrown;
    const reach = /reach|glaive|halberd|whip|pike|lance/.test(tags) ? 10 : 5;
    if (distance > (rangedAttack ? far : reach)) {
      toast({title:"Target out of range", description:`Target is ${distance} feet away.`});
      return;
    }
    const disadvantage = rangedAttack && (distance>normal || combatState.enemies.some(e=>
      e.isActive && e.currentHp>0 && companionHexDistance(playerPos,e.position)<=1));
    const attackRoll = rollD20WithAdvantage(hasFlanking, disadvantage).roll;
    const totalAttack = attackRoll + attackBonus;
    const isCrit = attackRoll === 20;
    const isCritFail = attackRoll === 1;
    
    let logEntry = hasFlanking ? `${character.name} has advantage from flanking! ` : '';
    let updatedEnemies = combatState.enemies;
    
    if (isCrit || (!isCritFail && totalAttack >= enemy.ac)) {
      let totalDamage = rollWeaponDamage(weaponDamage, damageBonus, isCrit, rollDice);
      let sneakAttackText = '';
      
      // Check for Rogue Sneak Attack
      const isRogue = character.class.toLowerCase() === 'rogue';
      if (isRogue) {
        // Sneak Attack conditions: advantage OR adjacent ally to target
        const hasAdjacentAlly = (combatState.companions || []).some(c => {
          if (!c.isActive || c.isUnconscious) return false;
          const dist = companionHexDistance(c.position, enemy.position);
          return dist <= 1;
        });
        
        // Can sneak attack with: flanking (advantage), adjacent ally, or if hidden
        const canSneakAttack = !disadvantage && (hasFlanking || hasAdjacentAlly);
        
        // Must be using finesse or ranged weapon
        const isFinesseOrRanged = isRanged || 
          weaponName.includes('rapier') || weaponName.includes('dagger') || 
          weaponName.includes('shortsword') || weaponName.includes('scimitar') ||
          weaponDesc.includes('finesse');
        
        if (canSneakAttack && isFinesseOrRanged) {
          const sneakDice = Math.ceil(character.level / 2);
          const sneakDamage = rollDice(`${sneakDice}d6`);
          const finalSneakDamage = sneakDamage + (isCrit ? rollDice(`${sneakDice}d6`) : 0);
          totalDamage += finalSneakDamage;
          sneakAttackText = ` + ${finalSneakDamage} Sneak Attack`;
        }
      }
      
      updatedEnemies = combatState.enemies.map(e => {
        if (e.id === enemy.id) {
          const newHp = Math.max(0, e.currentHp - totalDamage);
          return { ...e, currentHp: newHp, isActive: newHp > 0 };
        }
        return e;
      });
      
      logEntry += isCrit
        ? `CRITICAL! ${character.name} hits ${enemy.name} for ${totalDamage} damage!${sneakAttackText ? ` (includes${sneakAttackText})` : ''}`
        : `${character.name} hits ${enemy.name} (${totalAttack} vs AC ${enemy.ac}) for ${totalDamage} damage!${sneakAttackText ? ` (includes${sneakAttackText})` : ''}`;
        
      const defeatedEnemy = updatedEnemies.find(e => e.id === enemy.id);
      if (defeatedEnemy && !defeatedEnemy.isActive) {
        logEntry += ` ${enemy.name} is defeated!`;
      }
    } else {
      logEntry += `${character.name} misses ${enemy.name} (${totalAttack} vs AC ${enemy.ac})`;
    }
    
    setCombatState({
      ...combatState,
      enemies: updatedEnemies,
      combatLog: [...combatState.combatLog, logEntry],
      playerActionUsed: true,
    });
    setSelectedEnemy(null);
    
    const livingEnemies = updatedEnemies.filter(e => e.isActive);
    if (livingEnemies.length === 0) {
      setTimeout(() => endCombatGlobal(true, updatedEnemies), 500);
    }
  }, [combatState, character, isPlayerTurnGlobal, endCombatGlobal]);

  const endPlayerTurnGlobal = useCallback(async () => {
    if (!combatState || !isPlayerTurnGlobal || !character) return;
    
    // Check for defeat: player unconscious/dead with no active companions
    if (combatState.playerIsUnconscious || combatState.playerCurrentHp <= 0) {
      const hasActiveCompanions = combatState.companions?.some(c => c.isActive && !c.isUnconscious);
      if (!hasActiveCompanions) {
        toast({
          title: "Defeated!",
          description: "You have fallen in battle with no allies to save you. Retreating to the inn...",
          variant: "destructive",
        });
        setTimeout(() => {
          setCombatState(null);
          setSelectedEnemy(null);
          setGameMode("inn");
          setMapState(null);
          bossListenerUnsubscribeRef.current?.();
          bossListenerUnsubscribeRef.current = null;
          bossPhaseControllerRef.current = null;
          setBossPhaseState(null);
        }, 1000);
        return;
      }
    }
    
    console.log('[END TURN] Starting turn processing...');
    console.log('[END TURN] Turn order:', combatState.turnOrder);
    console.log('[END TURN] Current turn index:', combatState.currentTurnIndex);
    console.log('[END TURN] Companions in combat:', combatState.companions?.length || 0);
    
    // RESTORED: Legacy turn processing - iterate through turn order until back to player
    const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
    const logs: string[] = [];
    logs.push('[DEBUG] Processing turns...');
    let totalDamage = 0;
    let updatedEnemies = [...combatState.enemies];
    let updatedCompanions = [...(combatState.companions || [])];
    let currentPlayerHp = combatState.playerCurrentHp;
    const playerAc = calculatePlayerAC();
    const playerPos = combatState.playerCombatPosition || { q: 0, r: 0 };
    
    // Find next turn index
    let newTurnIndex = (combatState.currentTurnIndex + 1) % combatState.turnOrder.length;
    
    // Process each combatant in initiative order until back to player
    console.log('[END TURN] Processing from index', newTurnIndex, 'Turn:', combatState.turnOrder[newTurnIndex]);
    while (combatState.turnOrder[newTurnIndex]?.type !== "player") {
      const currentTurn = combatState.turnOrder[newTurnIndex];
      console.log('[END TURN] Processing turn:', currentTurn);
      if (!currentTurn) break;
      
      if (currentTurn.type === 'companion') {
        console.log('[END TURN] Processing COMPANION turn for:', currentTurn.id);
        const companion = updatedCompanions.find(c => c.id === currentTurn.id && c.isActive);
        if (companion && !companion.isUnconscious) {
          await delay(600);
          
          await animateTurnProgressGlobal(
            { name: companion.name, type: 'companion', portraitUrl: companion.portrait },
            `${companion.name}'s turn`,
            800
          );
          
          const turnResult = executeCompanionTurn(
            companion,
            updatedEnemies,
            updatedCompanions,
            playerPos,
            currentPlayerHp,
            combatState.playerMaxHp,
            combatState.playerIsUnconscious
          );
          
          updatedEnemies = turnResult.updatedEnemies;
          logs.push(...turnResult.logs);
          
          // Apply player healing from companion spells (e.g., Healing Word)
          if (turnResult.playerHealing > 0) {
            currentPlayerHp = Math.min(combatState.playerMaxHp, currentPlayerHp + turnResult.playerHealing);
            logs.push(`You regain ${turnResult.playerHealing} HP! (${currentPlayerHp}/${combatState.playerMaxHp})`);
          }
          
          // Apply healing to other companions
          for (const heal of turnResult.updatedOtherCompanions) {
            updatedCompanions = updatedCompanions.map(c => {
              if (c.id === heal.id) {
                const newHp = Math.min(c.maxHp, c.currentHp + heal.healing);
                const wasUnconscious = c.isUnconscious;
                return {
                  ...c,
                  currentHp: newHp,
                  isUnconscious: newHp > 0 ? false : c.isUnconscious,
                  deathSaves: newHp > 0 && wasUnconscious ? { successes: 0, failures: 0, stable: false } : c.deathSaves
                };
              }
              return c;
            });
          }
          
          updatedCompanions = updatedCompanions.map(c =>
            c.id === companion.id ? turnResult.updatedCompanion : c
          );
          
          await delay(400);
        }
      } else if (currentTurn.type === 'enemy') {
        console.log('[END TURN] Processing ENEMY turn for:', currentTurn.id);
        const enemy = updatedEnemies.find(e => e.id === currentTurn.id && e.isActive);
        if (enemy) {
          console.log('[END TURN] Found active enemy:', enemy.name);
          await delay(600);
          
          await animateTurnProgressGlobal(
            { name: enemy.name, type: 'enemy', portraitUrl: enemy.portraitUrl || enemy.image },
            `${enemy.name}'s turn`,
            800
          );
          
          const enemyTurnResult = processSingleEnemyTurn(
            enemy,
            playerPos,
            playerAc,
            currentPlayerHp,
            combatState.playerMaxHp,
            combatState.playerIsUnconscious,
            !!combatState.playerConcentration,
            updatedCompanions,
            updatedEnemies
          );
          
          logs.push(...enemyTurnResult.logs);
          totalDamage += enemyTurnResult.damageToPlayer;
          currentPlayerHp = enemyTurnResult.playerNewHP;
          
          updatedEnemies = updatedEnemies.map(e => 
            e.id === enemy.id ? enemyTurnResult.updatedEnemy : e
          );
          updatedCompanions = enemyTurnResult.updatedCompanions;
          
          await delay(400);
        }
      }
      
      newTurnIndex = (newTurnIndex + 1) % combatState.turnOrder.length;
      
      // Check for victory
      const livingEnemies = updatedEnemies.filter(e => e.isActive);
      if (livingEnemies.length === 0) {
        setCombatState(prev => prev ? { 
          ...prev, 
          enemies: updatedEnemies, 
          combatLog: [...prev.combatLog, ...logs], 
          companions: updatedCompanions 
        } : prev);
        hideTurnProgressGlobal();
        setTimeout(() => endCombatGlobal(true, updatedEnemies), 500);
        return;
      }
      
      // Check for party defeat - player AND all companions must be down
      const playerDown = currentPlayerHp <= 0;
      const allCompanionsDown = updatedCompanions.every(c => !c.isActive || c.currentHp <= 0);
      const partyDefeated = playerDown && allCompanionsDown;
      
      if (playerDown && !partyDefeated) {
        // Player is down but companions still fighting - mark player unconscious
        if (!combatState.playerIsUnconscious) {
          logs.push(`${character.name} falls unconscious! Your companions fight on!`);
        }
        setCombatState(prev => prev ? { 
          ...prev, 
          enemies: updatedEnemies,
          playerCurrentHp: 0,
          playerIsUnconscious: true,
          combatLog: [...prev.combatLog, ...logs], 
          companions: updatedCompanions 
        } : prev);
        // Don't end combat - companions still fighting
      } else if (partyDefeated) {
        // Entire party is down
        logs.push(`Your entire party has fallen!`);
        setCombatState(prev => prev ? { 
          ...prev, 
          enemies: updatedEnemies,
          playerCurrentHp: 0,
          playerIsUnconscious: true,
          combatLog: [...prev.combatLog, ...logs], 
          companions: updatedCompanions 
        } : prev);
        hideTurnProgressGlobal();
        setTimeout(() => endCombatGlobal(false), 500);
        return;
      }
    }
    
    hideTurnProgressGlobal();
    
    // Check for new round
    const isNewRound = newTurnIndex === 0;
    const newRoundNumber = isNewRound ? (combatState.roundNumber || 1) + 1 : (combatState.roundNumber || 1);
    if (isNewRound) {
      logs.push(`--- Round ${newRoundNumber} begins! ---`);
    }
    
    setCombatState(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        enemies: updatedEnemies,
        companions: updatedCompanions,
        currentTurnIndex: newTurnIndex,
        combatLog: [...prev.combatLog, ...logs],
        playerActionUsed: false,
        playerBonusUsed: false,
        playerMovementUsed: 0,
        playerCurrentHp: currentPlayerHp,
        roundNumber: newRoundNumber,
      };
    });
    
    // Update map cells with enemy positions
    if (mapState) {
      const combatOrigin = combatState.combatOrigin || mapState.playerPosition;
      const updatedCells = mapState.cells.map(c => {
        const combatQ = c.q - combatOrigin.q;
        const combatR = c.r - combatOrigin.r;
        
        const hasEnemy = updatedEnemies.some(e => 
          e.position.q === combatQ && 
          e.position.r === combatR && 
          e.isActive
        );
        const hasCompanion = updatedCompanions.some(comp => 
          comp.position.q === combatQ && 
          comp.position.r === combatR && 
          comp.isActive
        );
        
        const isPlayerCell = c.occupiedBy === "player" || c.occupiedBy === "npc";
        
        if (hasEnemy && !isPlayerCell) {
          return { ...c, occupiedBy: "enemy" as const };
        }
        if (hasCompanion && !isPlayerCell && !hasEnemy) {
          return { ...c, occupiedBy: "companion" as const };
        }
        if (!hasEnemy && !hasCompanion && (c.occupiedBy === "enemy" || c.occupiedBy === "companion")) {
          return { ...c, occupiedBy: undefined };
        }
        return c;
      });
      setMapState({ ...mapState, cells: updatedCells });
    }
  }, [combatState, isPlayerTurnGlobal, character, mapState, animateTurnProgressGlobal, hideTurnProgressGlobal, executeCompanionTurn, processSingleEnemyTurn, endCombatGlobal, calculatePlayerAC]);

  // Helper: Get spellcasting ability score for this character's class
  const getSpellcastingAbilityScore = useCallback((char: Character): number => {
    const config = CLASS_SPELLCASTING[char.class.toLowerCase()];
    if (!config) return 10;
    switch (config.spellcastingAbility) {
      case 'INT': return char.int || 10;
      case 'WIS': return char.wis || 10;
      case 'CHA': return char.cha || 10;
      default: return 10;
    }
  }, []);

  // Helper: Calculate spell save DC (8 + proficiency + spellcasting mod)
  const getSpellSaveDC = useCallback((char: Character): number => {
    const profBonus = getProficiencyBonus(char.level);
    const spellAbilityScore = getSpellcastingAbilityScore(char);
    const spellMod = getAbilityMod(spellAbilityScore);
    return 8 + profBonus + spellMod;
  }, [getSpellcastingAbilityScore]);

  // Helper: Calculate spell attack bonus (proficiency + spellcasting mod)
  const getSpellAttackBonus = useCallback((char: Character): number => {
    const profBonus = getProficiencyBonus(char.level);
    const spellAbilityScore = getSpellcastingAbilityScore(char);
    const spellMod = getAbilityMod(spellAbilityScore);
    return profBonus + spellMod;
  }, [getSpellcastingAbilityScore]);

  // Comprehensive spell resolution for combat
  const resolveSpellCast = useCallback(async (
    spellName: string,
    spellLevel: number,
    targetEnemy?: CombatEnemy | null,
    isBonusAction: boolean = false,
    targetCompanionId?: string | null
  ): Promise<boolean> => {
    if (!character || !combatState || combatState.playerCurrentHp<=0 ||
        combatState.turnOrder[combatState.currentTurnIndex]?.type !== "player") return false;

    // Check action economy
    if (isBonusAction) {
      if (combatState.playerBonusUsed) {
        toast({ title: "No Bonus Action", description: "You've already used your bonus action this turn.", variant: "destructive" });
        return false;
      }
    } else {
      if (combatState.playerActionUsed) {
        toast({ title: "No Action", description: "You've already used your action this turn.", variant: "destructive" });
        return false;
      }
    }
    
    // Get spell effect data
    const spellEffect = getSpellEffect(spellName);
    if (!spellEffect) {
      toast({ title: "Unknown Spell", description: `No data found for ${spellName}.`, variant: "destructive" });
      return false;
    }
    
    // Determine cast level (use spell's base level if not specified or if cantrip)
    const castLevel = castTier(spellEffect.level, spellLevel, getSpellSlots(character.class, character.level));
    
    // Check spell slot availability for non-cantrips
    const characterSpells = character.spells as { 
      prepared?: string[]; known?: string[]; cantripsKnown?: string[];
      slotsMax?: Record<string, number>; slotsUsed?: Record<string, number>;
    } | null;
    
    // Fallback: If character has no spell slots data, calculate from class/level
    const calculatedSlots = getSpellSlots(character.class.toLowerCase(), character.level);
    const calculatedSlotsMax: Record<string, number> = {};
    for (const [level, count] of Object.entries(calculatedSlots)) {
      calculatedSlotsMax[level.toString()] = count;
    }
    
    const slotsMax = (characterSpells?.slotsMax && Object.keys(characterSpells.slotsMax).length > 0) 
      ? characterSpells.slotsMax 
      : calculatedSlotsMax;
    const slotsUsed = characterSpells?.slotsUsed || {};
    
    if (castLevel > 0 && !hasAvailableSpellSlot(slotsUsed, slotsMax, castLevel)) {
      toast({ title: "No Spell Slots", description: `No level ${castLevel} slots remaining.`, variant: "destructive" });
      return false;
    }
    
    // Get spellcasting modifier
    const spellAbilityScore = getSpellcastingAbilityScore(character);
    const spellMod = getAbilityMod(spellAbilityScore);
    const profBonus = getProficiencyBonus(character.level);
    
    const combatLogs: string[] = [];
    let newPlayerHp = combatState.playerCurrentHp;
    let updatedEnemies = [...combatState.enemies];
    
    // HEALING SPELLS
    if (spellEffect.type === 'healing' && spellEffect.healing) {
      // Roll healing with guaranteed minimum of 1 HP
      const healResult = rollSpellHealing(spellEffect, castLevel, spellMod);
      const totalHealing = healResult.total;
      const rollBreakdown = healResult.breakdown;
      
      // Show dice roll animation
      const healCalc = calculateSpellHealing(spellEffect, castLevel, spellMod);
      const dieType = healCalc.sides === 4 ? 'd4' : healCalc.sides === 6 ? 'd6' : healCalc.sides === 8 ? 'd8' : healCalc.sides === 10 ? 'd10' : 'd12';
      addDiceRoll(dieType, healResult.diceRolls.reduce((a, b) => a + b, 0), {
        modifier: healResult.bonus,
        label: `${spellName} Healing`
      });
      
      // Check if targeting a companion
      if (targetCompanionId && combatState.companions) {
        // Find companion in combat state (IDs are prefixed with "companion-")
        const combatCompanionId = targetCompanionId.startsWith('companion-') ? targetCompanionId : `companion-${targetCompanionId}`;
        const targetCompanion = combatState.companions.find(c => c.id === combatCompanionId || c.id === targetCompanionId);
        
        if (targetCompanion) {
          const actualHealing = Math.min(totalHealing, targetCompanion.maxHp - targetCompanion.currentHp);
          const newHp = Math.min(targetCompanion.currentHp + totalHealing, targetCompanion.maxHp);
          
          // Update companion HP in combat state
          const updatedCompanions = combatState.companions.map(c => {
            if (c.id === targetCompanion.id) {
              return {
                ...c,
                currentHp: newHp,
                isUnconscious: newHp > 0 ? false : c.isUnconscious
              };
            }
            return c;
          });
          
          // Update combat state with healed companion
          setCombatState({
            ...combatState,
            companions: updatedCompanions,
            playerActionUsed: isBonusAction ? combatState.playerActionUsed : true,
            playerBonusUsed: isBonusAction ? true : combatState.playerBonusUsed,
            combatLog: [...combatState.combatLog, `${character.name} casts ${spellName} on ${targetCompanion.name}! Healing: ${rollBreakdown}. Restored ${actualHealing} HP.`],
          });
          
          addActivityLog(`${character.name} casts ${spellName} on ${targetCompanion.name} for ${actualHealing} HP! (${rollBreakdown})`, 'heal', { healing: actualHealing });
          
          toast({
            title: spellName,
            description: `${targetCompanion.name} healed ${actualHealing} HP! (${rollBreakdown})`
          });
          
          // Consume spell slot and return early
          if (castLevel > 0) {
            const newSlotsUsed = consumeSpellSlot(slotsUsed, castLevel);
            try {
              await fetch(`/api/characters/${character.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ 
                  spells: { 
                    ...characterSpells, 
                    slotsUsed: newSlotsUsed 
                  } 
                })
              });
              queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
            } catch (err) {
              console.error('Failed to update spell slots:', err);
            }
          }
          return true;
        }
      } 
      
      // Otherwise heal the player (no companion targeted or no companion found)
      if (!targetCompanionId) {
        // Heal the player
        const maxHp = combatState.playerMaxHp;
        const actualHealing = Math.min(totalHealing, maxHp - newPlayerHp);
        newPlayerHp = Math.min(newPlayerHp + totalHealing, maxHp);
        
        combatLogs.push(`${character.name} casts ${spellName}! Healing: ${rollBreakdown}. Restored ${actualHealing} HP.`);
        addActivityLog(`${character.name} casts ${spellName} for ${actualHealing} HP! (${rollBreakdown})`, 'heal', { healing: actualHealing });
        
        toast({
          title: spellName,
          description: `Healed ${actualHealing} HP! (${rollBreakdown})`
        });
      }
    }
    // DAMAGE SPELLS
    else if (spellEffect.type === 'damage' && spellEffect.damage) {
      const isAoESpell = !!spellEffect.areaOfEffect;
      const dmgCalc = calculateSpellDamage(spellEffect, castLevel, character.level, spellMod);
      const spellAttackBonus = getSpellAttackBonus(character);
      const spellSaveDC = getSpellSaveDC(character);
      const damageType = spellEffect.damage.type || 'magical';
      const dieType = dmgCalc.sides === 4 ? 'd4' : dmgCalc.sides === 6 ? 'd6' : dmgCalc.sides === 8 ? 'd8' : dmgCalc.sides === 10 ? 'd10' : dmgCalc.sides === 12 ? 'd12' : 'd6';
      
      // Determine if spell attack, save-based, or auto-hit (e.g., Magic Missile)
      const isAutoHit = !!spellEffect.autoHit;
      const isSpellAttack = spellEffect.targetType === 'creature' && !spellEffect.save && !isAutoHit;
      
      if (isAoESpell) {
        // ========== AoE SPELL: Hits all enemies in area ==========
        const aliveEnemies = combatState.enemies.filter(e => e.currentHp > 0);
        if (aliveEnemies.length === 0) {
          toast({ title: spellName, description: "No enemies in range!", variant: "destructive" });
          return false;
        }
        
        // Roll damage ONCE for the spell (same damage roll for all targets per 5e rules)
        let diceTotal = 0;
        const diceRolls: number[] = [];
        for (let i = 0; i < dmgCalc.dice; i++) {
          const roll = Math.floor(Math.random() * dmgCalc.sides) + 1;
          diceRolls.push(roll);
          diceTotal += roll;
        }
        const baseDamage = diceTotal + dmgCalc.bonus;
        const rollBreakdown = `${dmgCalc.dice}d${dmgCalc.sides} (${diceRolls.join('+')}) + ${dmgCalc.bonus} = ${baseDamage}`;
        
        combatLogs.push(`${character.name} casts ${spellName}! ${rollBreakdown} ${damageType} damage!`);
        addDiceRoll(dieType, diceTotal, { modifier: dmgCalc.bonus, label: `${spellName} Damage` });
        
        // Roll saves for EACH enemy individually
        const saveType = spellEffect.save || 'dex';
        let totalDamageDealt = 0;
        const enemyResults: string[] = [];
        
        for (const enemy of aliveEnemies) {
          const saveRoll = Math.floor(Math.random() * 20) + 1;
          const enemySaveMod = 0; // Default enemy save bonus
          const totalSave = saveRoll + enemySaveMod;
          const savedSuccessfully = totalSave >= spellSaveDC;
          
          let damageToEnemy = baseDamage;
          let resultText = '';
          
          if (savedSuccessfully) {
            if (spellEffect.saveHalf) {
              // Save for half damage
              damageToEnemy = Math.floor(baseDamage / 2);
              resultText = `${enemy.name}: Save d20(${saveRoll})=${totalSave} vs DC ${spellSaveDC} - SAVED! Takes ${damageToEnemy} (half)`;
            } else {
              // Save for no damage
              damageToEnemy = 0;
              resultText = `${enemy.name}: Save d20(${saveRoll})=${totalSave} vs DC ${spellSaveDC} - SAVED! Takes 0 damage`;
            }
          } else {
            // Failed save = full damage
            resultText = `${enemy.name}: Save d20(${saveRoll})=${totalSave} vs DC ${spellSaveDC} - FAILED! Takes ${damageToEnemy} damage`;
          }
          
          enemyResults.push(resultText);
          totalDamageDealt += damageToEnemy;
          
          // Apply damage to this enemy
          updatedEnemies = updatedEnemies.map(e => {
            if (e.id === enemy.id) {
              const newHp = Math.max(0, e.currentHp - damageToEnemy);
              return { ...e, currentHp: newHp, isActive: newHp > 0 };
            }
            return e;
          });
        }
        
        // Log all enemy results
        enemyResults.forEach(r => combatLogs.push(r));
        
        addActivityLog(`${character.name} casts ${spellName}! ${aliveEnemies.length} enemies hit for ${totalDamageDealt} total ${damageType} damage!`, 'damage', { damage: totalDamageDealt });
        toast({ 
          title: `${spellName}`, 
          description: `Hit ${aliveEnemies.length} enemies for ${totalDamageDealt} total ${damageType} damage!` 
        });
        
      } else {
        // ========== SINGLE TARGET SPELL ==========
        if (!targetEnemy) {
          toast({ title: spellName, description: "Select an enemy target for this spell.", variant: "destructive" });
          return false;
        }
        
        let hitSuccess = false;
        let damageDealt = 0;
        let attackRoll = 0;
        let isNatural20 = false;
        let isNatural1 = false;
        
        if (isAutoHit) {
          // Auto-hit spell (e.g., Magic Missile) - always hits, no attack roll needed
          hitSuccess = true;
          combatLogs.push(`${character.name} casts ${spellName} at ${targetEnemy.name}! The spell unerringly strikes its target!`);
        } else if (isSpellAttack) {
          // Spell attack roll: d20 + proficiency + spellcasting mod vs AC
          attackRoll = Math.floor(Math.random() * 20) + 1;
          isNatural20 = attackRoll === 20;
          isNatural1 = attackRoll === 1;
          const totalAttack = attackRoll + spellAttackBonus;
          hitSuccess = isNatural20 || (!isNatural1 && totalAttack >= targetEnemy.ac);
          
          combatLogs.push(`${character.name} casts ${spellName} at ${targetEnemy.name}! Attack: d20(${attackRoll}) + ${spellAttackBonus} = ${totalAttack} vs AC ${targetEnemy.ac} - ${isNatural20 ? 'CRITICAL HIT!' : hitSuccess ? 'HIT!' : 'MISS!'}`);
          
          addDiceRoll('d20', attackRoll, { modifier: spellAttackBonus, label: `${spellName} Attack` });
        } else {
          // Save-based spell: enemy rolls save vs spell DC
          const saveType = spellEffect.save || 'dex';
          const enemySaveMod = 0;
          const saveRoll = Math.floor(Math.random() * 20) + 1;
          const totalSave = saveRoll + enemySaveMod;
          hitSuccess = totalSave < spellSaveDC; // Failed save = full damage
          
          combatLogs.push(`${character.name} casts ${spellName} at ${targetEnemy.name}! ${targetEnemy.name} ${saveType} Save: d20(${saveRoll}) + ${enemySaveMod} = ${totalSave} vs DC ${spellSaveDC} - ${hitSuccess ? 'FAILED!' : 'SAVED!'}`);
          
          addDiceRoll('d20', saveRoll, { modifier: enemySaveMod, label: `${targetEnemy.name} ${saveType.toUpperCase()} Save` });
        }
        
        // Determine if we should roll damage
        const shouldRollDamage = hitSuccess || (!isSpellAttack && spellEffect.saveHalf && !hitSuccess);
        
        if (shouldRollDamage) {
          let diceTotal = 0;
          const diceRolls: number[] = [];
          let diceCount = dmgCalc.dice;
          
          // Critical hit doubles damage dice
          if (isNatural20) diceCount *= 2;
          
          for (let i = 0; i < diceCount; i++) {
            const roll = Math.floor(Math.random() * dmgCalc.sides) + 1;
            diceRolls.push(roll);
            diceTotal += roll;
          }
          
          damageDealt = diceTotal + dmgCalc.bonus;
          
          // Half damage on successful save ONLY if spell has saveHalf
          const savedForHalf = !hitSuccess && !isSpellAttack && spellEffect.saveHalf;
          if (savedForHalf) {
            damageDealt = Math.floor(damageDealt / 2);
          }
          
          const rollBreakdown = `${diceCount}d${dmgCalc.sides} (${diceRolls.join('+')}) + ${dmgCalc.bonus} = ${diceTotal + dmgCalc.bonus}${savedForHalf ? ' (halved)' : ''}`;
          combatLogs.push(`${spellName} deals ${damageDealt} ${damageType} damage! ${rollBreakdown}`);
          
          addDiceRoll(dieType, diceTotal, { modifier: dmgCalc.bonus, label: `${spellName} Damage` });
          
          // Apply damage to enemy
          updatedEnemies = updatedEnemies.map(e => {
            if (e.id === targetEnemy.id) {
              const newHp = Math.max(0, e.currentHp - damageDealt);
              return { ...e, currentHp: newHp, isActive: newHp > 0 };
            }
            return e;
          });
          
          addActivityLog(`${character.name} casts ${spellName} for ${damageDealt} ${damageType} damage!`, 'damage', { damage: damageDealt });
          
          const description = savedForHalf 
            ? `Saved (half damage)! ${damageDealt} ${damageType} damage to ${targetEnemy.name}!`
            : `Hit! ${damageDealt} ${damageType} damage to ${targetEnemy.name}!`;
          toast({ title: spellName, description });
        } else {
          // Miss (spell attack) or successful save (no half damage)
          const reason = isSpellAttack ? 'misses' : 'is resisted by';
          addActivityLog(`${character.name}'s ${spellName} ${reason} ${targetEnemy.name}!`, 'combat');
          toast({ title: spellName, description: isSpellAttack ? `Missed ${targetEnemy.name}!` : `${targetEnemy.name} resisted the spell!` });
        }
      }
    }
    // BUFF/CONTROL SPELLS
    else {
      combatLogs.push(`${character.name} casts ${spellName}!`);
      addActivityLog(`${character.name} casts ${spellName}.`, 'combat');
      
      // Apply buff condition if this spell has one in the registry
      const spellCondition = createSpellCondition(spellName, character.name);
      if (spellCondition) {
        // Add condition to player's conditions (self-targeted buff)
        const updatedPlayerConditions = [
          ...combatState.playerConditions,
          {
            id: spellCondition.id,
            name: spellCondition.name,
            source: spellCondition.source,
            duration: spellCondition.duration,
          }
        ];
        
        setCombatState(prev => prev ? {
          ...prev,
          playerConditions: updatedPlayerConditions,
          playerActionUsed: isBonusAction ? prev.playerActionUsed : true,
          playerBonusUsed: isBonusAction ? true : prev.playerBonusUsed,
          combatLog: [...prev.combatLog, `${character.name} gains ${spellCondition.name} for ${spellCondition.duration} round(s)!`],
        } : null);
        
        toast({ 
          title: spellName, 
          description: `${spellCondition.name} active for ${spellCondition.duration} round${spellCondition.duration > 1 ? 's' : ''}!` 
        });
        
        // Consume spell slot and return early since we've updated state
        if (castLevel > 0) {
          const newSlotsUsed = consumeSpellSlot(slotsUsed, castLevel);
          try {
            await fetch(`/api/characters/${character.id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ 
                spells: { 
                  ...characterSpells, 
                  slotsUsed: newSlotsUsed 
                } 
              })
            });
            queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
          } catch (err) {
            console.error('Failed to update spell slots:', err);
          }
        }
        return true;
      }
      
      toast({ title: spellName, description: spellEffect.concentration ? 'Concentration spell active!' : 'Spell cast!' });
    }
    
    // Consume spell slot for non-cantrips
    if (castLevel > 0) {
      const newSlotsUsed = consumeSpellSlot(slotsUsed, castLevel);
      const remaining = (slotsMax[castLevel.toString()] || 0) - (newSlotsUsed[castLevel.toString()] || 0);
      combatLogs.push(`(Level ${castLevel} slot used. ${remaining} remaining)`);
      
      // Persist spell slot change to character
      try {
        await fetch(`/api/characters/${character.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ 
            spells: { 
              ...characterSpells, 
              slotsUsed: newSlotsUsed 
            } 
          })
        });
        queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
      } catch (err) {
        console.error('Failed to update spell slots:', err);
      }
    }
    
    // Check for defeated enemies
    const defeatedEnemies = updatedEnemies.filter(e => e.currentHp <= 0 && combatState.enemies.find(orig => orig.id === e.id && orig.currentHp > 0));
    defeatedEnemies.forEach(e => {
      combatLogs.push(`${e.name} is defeated!`);
      addActivityLog(`${e.name} has been defeated!`, 'combat');
    });
    
    // Update combat state
    setCombatState({
      ...combatState,
      enemies: updatedEnemies,
      playerCurrentHp: newPlayerHp,
      playerActionUsed: isBonusAction ? combatState.playerActionUsed : true,
      playerBonusUsed: isBonusAction ? true : combatState.playerBonusUsed,
      combatLog: [...combatState.combatLog, ...combatLogs],
    });
    
    // Check for victory - use updatedEnemies to avoid stale state
    const activeEnemies = updatedEnemies.filter(e => e.currentHp > 0);
    if (activeEnemies.length === 0) {
      // Mark all enemies with HP <= 0 as inactive before passing to endCombatGlobal
      const finalEnemies = updatedEnemies.map(e => ({ ...e, isActive: e.currentHp > 0 }));
      setTimeout(() => endCombatGlobal(true, finalEnemies), 500);
    }
    
    return true;
  }, [character, combatState, addDiceRoll, addActivityLog, toast, id, endCombatGlobal, getSpellcastingAbilityScore, getSpellAttackBonus, getSpellSaveDC, partyMembers, setPartyMembers]);

  const handleQuickSlotAction = useCallback((action: QuickSlotAction) => {
    if (!character) return;
    
    const inCombat = !!combatState;
    
    switch (action.type) {
      case 'melee_attack':
      case 'ranged_attack':
        if (inCombat && selectedEnemy && combatState && !combatState.playerActionUsed) {
          attackEnemyGlobal(selectedEnemy);
        } else {
          toast({ title: action.name, description: "Select an enemy target first." });
        }
        break;
      case 'spell':
        // Proper spell resolution with dice, modifiers, and slot consumption
        if (inCombat && combatState) {
          const spellEffect = getSpellEffect(action.name);
          const isHealingSpell = spellEffect?.type === 'healing';
          const isSelfSpell = spellEffect?.targetType === 'self' || spellEffect?.selfOnly;
          const isAreaSpell = !!spellEffect?.areaOfEffect; // AoE spells hit all enemies automatically
          const isBuffSpell = spellEffect?.type === 'buff' || spellEffect?.type === 'utility';
          const isBonusAction = action.name.toLowerCase().includes('healing word') || action.name.toLowerCase().includes('misty step');
          
          if (isHealingSpell || isSelfSpell || isBuffSpell) {
            // Healing spells can target companions - pass selected companion ID if one is selected
            const healTargetId = isHealingSpell && selectedCompanion ? selectedCompanion.id : null;
            resolveSpellCast(action.name, action.spellLevel || 1, null, isBonusAction, healTargetId);
          } else if (isAreaSpell) {
            // AoE spells hit all enemies in range - no target selection needed
            resolveSpellCast(action.name, action.spellLevel || 0, null, isBonusAction);
          } else if (selectedEnemy) {
            // Single-target damage/attack spells need a target
            resolveSpellCast(action.name, action.spellLevel || 0, selectedEnemy, isBonusAction);
          } else {
            toast({ title: action.name, description: "Select an enemy target for this spell.", variant: "destructive" });
          }
        } else {
          toast({ title: action.name, description: "Spells can only be cast in combat." });
        }
        break;
      case 'second_wind':
        if (combatState && !combatState.playerBonusUsed) {
          // Roll 1d10 + fighter level
          const dieRoll = Math.floor(Math.random() * 10) + 1;
          const healing = dieRoll + character.level;
          const newHp = Math.min(combatState.playerMaxHp, combatState.playerCurrentHp + healing);
          const actualHealing = newHp - combatState.playerCurrentHp;
          
          addDiceRoll('d10', dieRoll, {
            modifier: character.level,
            label: 'Second Wind'
          });
          
          setCombatState({
            ...combatState,
            playerCurrentHp: newHp,
            playerBonusUsed: true,
            combatLog: [...combatState.combatLog, `${character.name} uses Second Wind! 1d10(${dieRoll}) + ${character.level} = ${healing} HP restored.`],
          });
          addActivityLog(`${character.name} heals ${actualHealing} HP with Second Wind! (1d10(${dieRoll})+${character.level}=${healing})`, 'heal', { healing: actualHealing });
          toast({ title: "Second Wind", description: `Healed ${actualHealing} HP!` });
        }
        break;
      case 'healing_word':
        // Use proper spell resolution for Healing Word (bonus action spell)
        if (inCombat && combatState) {
          resolveSpellCast('Healing Word', 1, null, true);
        }
        break;
      case 'interact':
        handleInteract();
        break;
      case 'dash':
        if (combatState && !combatState.playerActionUsed) {
          setCombatState({
            ...combatState,
            playerActionUsed: true,
            playerMovementUsed: 0,
            combatLog: [...combatState.combatLog, `${character.name} takes the Dash action!`],
          });
          addActivityLog(`${character.name} dashes, doubling movement!`, 'combat');
        }
        break;
      case 'dodge':
        if (combatState && !combatState.playerActionUsed) {
          setCombatState({
            ...combatState,
            playerActionUsed: true,
            combatLog: [...combatState.combatLog, `${character.name} takes the Dodge action! Attacks against them have disadvantage.`],
          });
          addActivityLog(`${character.name} dodges, gaining defensive advantage!`, 'combat');
        }
        break;
      case 'consumable':
        toast({ title: "Use Item", description: `Using ${action.name}...` });
        addActivityLog(`${character.name} uses ${action.name}`, 'loot');
        break;
      default:
        toast({ title: action.name, description: "Action not yet implemented." });
    }
  }, [character, selectedEnemy, selectedCompanion, combatState, toast, addActivityLog, attackEnemyGlobal, addDiceRoll, resolveSpellCast, handleInteract]);

  const handlePortalUse = useCallback((portalId: string, targetZoneId: string) => {
    // Use the hook's usePortal method which handles portal state tracking
    const newZone = questOrchestrator.usePortal(portalId);
    if (newZone) {
      const newState = questOrchestrator.latest();
      if (activeCharacterQuest && newState?.currentZoneDef.name) {
        const zoneName = newState.currentZoneDef.name;
        if (activeCharacterQuest.objectives.some(o=>o.type==="explore" && o.target===zoneName))
          questProgressMutation.mutate({questId:activeCharacterQuest.questId, objectiveTarget:zoneName});
      }
      if (newState?.currentZone) {
        setCurrentQuestZone(newState.currentZone);
        setExplorationBiome(newState.currentZoneDef?.biome as BiomeType || 'forest');
        
        // Update encounters for new zone
        const newEncounters = newState.encounters.map(enc => ({
          id: enc.id,
          hexPosition: enc.hexPosition,
          difficulty: enc.difficulty,
          monsterIds: enc.enemies.map(e => e.monsterId),
          triggerRadius: enc.triggerRadius || 2,
          triggered: newState.progress.defeatedEncounters.includes(enc.id)
        }));
        setCurrentPlannedEncounters(newEncounters);
        
        // Update portals from MapZone.portals which has actual positions
        const zone = newState.currentZone;
        const portalStates = newState.portalStates || new Map();
        if (zone.portals && zone.portals.length > 0) {
          const newPortals = zone.portals.map(p => ({
            id: p.id,
            type: p.type as 'entrance' | 'exit' | 'locked' | 'bidirectional',
            position: p.position,
            targetZoneId: p.targetZoneId,
            isLocked: portalStates.get(p.id) === 'locked'
          }));
          setCurrentPortalData(newPortals);
        } else {
          // Fallback: Build from entrances/exits if no explicit portals
          const fallbackPortals: Array<{
            id: string;
            type: 'entrance' | 'exit' | 'locked' | 'bidirectional';
            position: { q: number; r: number };
            targetZoneId: string;
            isLocked: boolean;
          }> = [];
          
          if (zone.entrances) {
            zone.entrances.forEach((e, idx) => {
              fallbackPortals.push({
                id: `entrance_${idx}`,
                type: 'entrance',
                position: { q: e.q, r: e.r },
                targetZoneId: '',
                isLocked: false
              });
            });
          }
          if (zone.exits) {
            zone.exits.forEach((e, idx) => {
              const targetZoneId = e.toZone || '';
              fallbackPortals.push({
                id: e.portalId || `exit_${idx}`,
                type: 'exit',
                position: { q: e.q, r: e.r },
                targetZoneId,
                isLocked: portalStates.get(e.portalId || `exit_${idx}`) === 'locked'
              });
            });
          }
          setCurrentPortalData(fallbackPortals);
        }
        
        toast({
          title: "Zone Transition",
          description: `Entering ${newState.currentZoneDef?.name || 'new area'}...`,
        });
      }
    }
  }, [questOrchestrator, toast, activeCharacterQuest, questProgressMutation]);

  const handleQuestEncounterTrigger = useCallback((encounterId: string, position: { q: number; r: number }) => {
    if (!character) return;
    
    // Use orchestrator to trigger the encounter - this sets activeEncounter and isInCombat
    const encounter = questOrchestrator.triggerEncounterById(encounterId);
    if (!encounter) return;
    
    // Mark encounter as triggered in our local state for UI
    setCurrentPlannedEncounters(prev => prev.map(e => 
      e.id === encounterId ? { ...e, triggered: true } : e
    ));
    
    // Spawn combat using quest encounter's planned enemies
    const combatOrigin = position;
    const zone = questOrchestrator.currentZone;
    const occupied=new Set([`${position.q},${position.r}`]);
    const reserve = (preferred:{q:number;r:number}) => {
      const valid = (v:{q:number;r:number}) => {
        const key = `${v.q},${v.r}`;
        return !occupied.has(key) && zone?.hexes.get(key)?.isWalkable;
      };
      const cell = valid(preferred) ? preferred : [...(zone?.hexes.values() ?? [])].filter(valid)
        .sort((a,b)=>companionHexDistance(a,preferred)-companionHexDistance(b,preferred))[0] ?? preferred;
      occupied.add(`${cell.q},${cell.r}`);
      return {q:cell.q,r:cell.r};
    };
    const enemies: CombatEnemy[] = encounter.enemies.map((plannedEnemy, idx) => {
      const spawn = reserve(plannedEnemy.position);
      const bossId = encounterId.startsWith("socket_boss_") ? activeQuest?.bossId : undefined;
      const monsterTemplate = (bossId && BOSS_MONSTERS[bossId]) || ENCOUNTER_MONSTERS[plannedEnemy.monsterId] || ENCOUNTER_MONSTERS.wolf;
      
      return createCombatEnemy(
        {
          ...monsterTemplate,
          name: monsterTemplate.name,
          isBoss: !!bossId,
          maxHp: monsterTemplate.maxHp,
          currentHp: monsterTemplate.maxHp,
        },
        `quest-enemy-${encounterId}-${idx}`,
        { q: spawn.q - combatOrigin.q, r: spawn.r - combatOrigin.r },
        1 + Math.floor(Math.random()*20) + getAbilityMod(MONSTER_REGISTRY[plannedEnemy.monsterId]?.abilityScores.dex ?? 10)
      );
    });
    
    // Track encountered monsters in bestiary
    const monsterTypes = encounter.enemies.map(e => e.monsterId);
    trackEncounteredMonsters(monsterTypes);
    
    // Create combat companions from party members
    const companionCombatants: CombatCompanion[] = partyMembers.map((companion, idx) => {
      const dexMod = Math.floor((getAbilityMod(NPC_CLASS_TEMPLATES[companion.class.toLowerCase()]?.baseStats.dex || 10)));
      const initiative = Math.floor(Math.random() * 20) + 1 + dexMod;
      return createCombatCompanion(
        companion,
        reserve({ q: combatOrigin.q + (idx % 2 === 0 ? -1 : 1), r: combatOrigin.r + (idx < 2 ? -1 : 1) }),
        initiative
      );
    });
    
    const normalizedCompanions = companionCombatants.map(c => ({
      ...c,
      position: {
        q: c.position.q - combatOrigin.q,
        r: c.position.r - combatOrigin.r,
      },
    }));
    
    const playerDexMod = Math.floor(((character?.dex || 10) - 10) / 2);
    const playerInitiative = Math.floor(Math.random() * 20) + 1 + playerDexMod;
    
    const turnOrder: { id: string; type: "player" | "enemy" | "companion"; initiative: number }[] = [
      { id: "player", type: "player" as const, initiative: playerInitiative },
      ...enemies.map(e => ({ id: e.id, type: "enemy" as const, initiative: e.initiative })),
      ...normalizedCompanions.map(c => ({ id: c.id, type: "companion" as const, initiative: c.initiative }))
    ].sort((a, b) => b.initiative - a.initiative);
    
    const charMaxHp = calculateMaxHP(character);
    const charCurrentHp = expedition.hp ?? charMaxHp;
    
    const initiativeStateForQuest = createInitiativeState(
      playerDexMod,
      { q: 0, r: 0 },
      charCurrentHp,
      charMaxHp,
      enemies.map(e => ({
        id: e.id,
        name: e.name,
        dexMod: 0,
        position: e.position,
        currentHp: e.currentHp,
        maxHp: e.maxHp
      })),
      normalizedCompanions.map(c => ({
        id: c.id,
        name: c.name,
        dexMod: Math.floor((c.abilityScores.dex - 10) / 2),
        position: c.position,
        currentHp: c.currentHp,
        maxHp: c.maxHp
      }))
    );
    
    const newQuestCombatState = createInitialCombatState(
      enemies,
      turnOrder,
      charCurrentHp,
      charMaxHp,
      { q: 0, r: 0 },
      combatOrigin,
      { 
        companions: normalizedCompanions, activeEncounterId: encounter.id,
        combatLog: [`Quest encounter: ${encounter.difficulty} threat!`, ...(normalizedCompanions.length > 0 ? [`Your companions ready for battle!`] : [])], 
        initiativeState: initiativeStateForQuest 
      }
    );
    
    newQuestCombatState.currentTurnIndex = 0;
    setCombatState(newQuestCombatState);
    if (turnOrder[0]?.type !== "player") {
      setTimeout(() => processFirstEnemyTurns(enemies, turnOrder, charCurrentHp, combatOrigin, normalizedCompanions), 500);
    }
    syncToNewEngine(newQuestCombatState, character);
    
    addActivityLog(`Quest encounter triggered: ${encounter.difficulty} - ${enemies.length} enemies!`, 'combat');
    toast({
      title: "Quest Encounter!",
      description: `${enemies.length} enemies from the quest's forces attack!`,
      variant: "destructive"
    });
  }, [questOrchestrator, addActivityLog, character, partyMembers, toast, trackEncounteredMonsters, syncToNewEngine, expedition, activeQuest]);

  const handleLootCollect = useCallback((itemId: string, position: { q: number; r: number }) => {
    questOrchestrator.collectItem(itemId);
    addActivityLog(`Collected quest item: ${itemId}`, 'discovery');
  }, [questOrchestrator, addActivityLog]);

  const HEX_SIZE = 45;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-amber-950 to-stone-950 flex items-center justify-center">
        <div className="text-amber-200 text-xl animate-pulse">Entering The Threshold...</div>
      </div>
    );
  }

  if (!character) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-amber-950 to-stone-950 flex items-center justify-center">
        <div className="text-red-400">Character not found</div>
      </div>
    );
  }

  if (gameMode === "exploration") {
    const explorationChar = convertToExplorationCharacter();
    const explorationCompanions = convertToExplorationCompanions();
    
    if (useNewExploration && explorationChar) {
      return (
        <>
        {/* Turn Progress Wheel overlay for SoloExploration combat */}
        {combatState && (
          <TurnProgressWheel
            isVisible={turnProgressState.isVisible}
            currentTurn={turnProgressState.currentActor}
            actionMessage={turnProgressState.actionMessage || `Round ${combatState?.roundNumber || 1}`}
            progress={turnProgressState.progress}
          />
        )}
        <div className="h-screen w-screen overflow-hidden">
          <SoloExploration
            character={explorationChar}
            companions={explorationCompanions}
            biome={explorationBiome}
            mapSize={80}
            mapSeed={explorationSeed ?? undefined}
            combatState={combatState}
            selectedEnemy={selectedEnemy}
            onSelectEnemy={(enemy) => setSelectedEnemy(enemy as CombatEnemy | null)}
            onAttackEnemy={(enemy) => {
              if (combatState) {
                attackEnemyGlobal(enemy as CombatEnemy);
              }
            }}
            onEndTurn={() => {
              if (combatState) {
                endPlayerTurnGlobal();
              }
            }}
            onEncounter={(encounter) => {
              const combatOrigin = encounter.playerPosition 
                ? { ...encounter.playerPosition }
                : { q: 0, r: 0 };
              
              const enemies: CombatEnemy[] = encounter.enemies.map((e, idx) => {
                const templateKey = (e as { templateId?: string }).templateId || 'wolf';
                const monsterTemplate = ENCOUNTER_MONSTERS[templateKey] || ENCOUNTER_MONSTERS.wolf;
                
                return createCombatEnemy(
                  {
                    ...monsterTemplate,
                    name: e.name || monsterTemplate.name,
                    maxHp: e.maxHp || monsterTemplate.maxHp,
                    currentHp: e.hp || e.maxHp || monsterTemplate.currentHp,
                  },
                  e.id,
                  { q: e.position.q - combatOrigin.q, r: e.position.r - combatOrigin.r },
                  10 + idx
                );
              });
              
              // Create combat companions from party members
              const companionCombatants: CombatCompanion[] = partyMembers.map((companion, idx) => {
                const dexMod = Math.floor((getAbilityMod(NPC_CLASS_TEMPLATES[companion.class.toLowerCase()]?.baseStats.dex || 10)));
                const initiative = Math.floor(Math.random() * 20) + 1 + dexMod;
                return createCombatCompanion(
                  companion,
                  { q: combatOrigin.q + (idx % 2 === 0 ? -1 : 1), r: combatOrigin.r + (idx < 2 ? -1 : 1) },
                  initiative
                );
              });
              
              // Normalize companion positions relative to combat origin
              const normalizedCompanions = companionCombatants.map(c => ({
                ...c,
                position: {
                  q: c.position.q - combatOrigin.q,
                  r: c.position.r - combatOrigin.r,
                },
              }));
              
              const playerDexMod = Math.floor(((character?.dex || 10) - 10) / 2);
              const playerInitiative = Math.floor(Math.random() * 20) + 1 + playerDexMod;
              
              // Include companions in turn order
              const turnOrder: { id: string; type: "player" | "enemy" | "companion"; initiative: number }[] = [
                { id: "player", type: "player" as const, initiative: playerInitiative },
                ...enemies.map(e => ({ id: e.id, type: "enemy" as const, initiative: e.initiative })),
                ...normalizedCompanions.map(c => ({ id: c.id, type: "companion" as const, initiative: c.initiative }))
              ].sort((a, b) => b.initiative - a.initiative);
              
              const charMaxHp = character ? calculateMaxHP(character) : 20;
              const charCurrentHp = expedition.hp ?? charMaxHp;
              
              const travelMonsterIds = encounter.enemies.map(e => 
                (e as { templateId?: string }).templateId || 'wolf'
              );
              trackEncounteredMonsters(travelMonsterIds);
              
              const initiativeStateForTravel = createInitiativeState(
                playerDexMod,
                { q: 0, r: 0 },
                charCurrentHp,
                charMaxHp,
                enemies.map(e => ({
                  id: e.id,
                  name: e.name,
                  dexMod: 0,
                  position: e.position,
                  currentHp: e.currentHp,
                  maxHp: e.maxHp
                })),
                normalizedCompanions.map(c => ({
                  id: c.id,
                  name: c.name,
                  dexMod: Math.floor((c.abilityScores.dex - 10) / 2),
                  position: c.position,
                  currentHp: c.currentHp,
                  maxHp: c.maxHp
                }))
              );
              
              const newTravelCombatState = createInitialCombatState(
                enemies,
                turnOrder,
                charCurrentHp,
                charMaxHp,
                { q: 0, r: 0 },
                combatOrigin,
                { 
                  companions: normalizedCompanions,
                  combatLog: [encounter.description, ...(normalizedCompanions.length > 0 ? [`Your companions ready for battle!`] : [])], 
                  initiativeState: initiativeStateForTravel 
                }
              );
              setCombatState(newTravelCombatState);
              syncToNewEngine(newTravelCombatState, character);
              
              if (turnOrder[0].type !== "player") {
                setTimeout(() => {
                  processFirstEnemyTurns(enemies, turnOrder, charCurrentHp, combatOrigin, normalizedCompanions);
                }, 500);
              }
            }}
            onExit={returnToInn}
            onRest={async (type) => {
              if (combatState) return;
              if (type === 'long') {
                await handleLongRest();
              } else {
                await handleShortRest();
              }
            }}
            onOpenInventory={() => {
              toast({
                title: 'Inventory',
                description: `${character?.name} carries ${Array.isArray(character?.inventory) ? character.inventory.length : 0} items.`
              });
            }}
            onOpenQuestLog={() => setShowQuestLog(true)}
            onOpenCharacterSheet={() => {}}
            fullCharacter={character}
            questInfo={activeQuest ? {
              id: activeQuest.id,
              name: activeQuest.name,
              description: activeQuest.description,
              objectives: activeQuestWithProgress?.objectives ?? activeQuest.objectives,
              currentZone: questOrchestrator.currentZone?.name,
              zoneIndex: (questOrchestrator.state?.currentZoneDef.order ?? 0) + 1,
              totalZones: questOrchestrator.state?.allZones.size ?? 1,
              rewards: activeQuest.rewards
            } : undefined}
            questEvents={questOrchestrator.eventLog}
            completedQuests={[]}
            onEquipItem={async (itemId: string, equip: boolean) => {
              if (!character) return;
              const inventory = (character.inventory as Array<{ id?: string; name: string; equipped?: boolean }>) || [];
              const selected = inventory.find(i=>i.id===itemId);
              const isWeapon = (item:unknown) => {
                const i = item as {type?:string;category?:string;damage?:string};
                return i?.category==="weapon" || i?.type?.toLowerCase()==="weapon" || !!i?.damage;
              };
              const updatedInventory = inventory.map(item =>
                item.id===itemId ? {...item,equipped:equip} :
                equip && isWeapon(selected) && isWeapon(item) ? {...item,equipped:false} : item
              );
              try {
                await fetch(`/api/characters/${character.id}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  credentials: 'include',
                  body: JSON.stringify({ inventory: updatedInventory })
                });
                queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
              } catch (err) {
                console.error('Failed to update equipment:', err);
              }
            }}
            gameTime={{ hour: gameTime.gameHour, minute: gameTime.gameMinute }}
            weatherType={gameTime.isNight ? 'cloudy' : 'clear'}
            onCastSpell={async (spellName, spellLevel) => {
              if (!character) return;
              
              const spellEffect = getSpellEffect(spellName);
              const castLevel = castTier(spellEffect?.level ?? spellLevel ?? 0, spellLevel ?? 0, getSpellSlots(character.class, character.level));
              
              if (combatState) {
                await resolveSpellCast(spellName, castLevel, selectedEnemy, false, selectedCompanion?.id);
                return;
              }
              
              const characterSpells = character.spells as {
                slotsUsed?: Record<string, number>;
                slotsMax?: Record<string, number>;
              } | null;
              
              const calculatedSlots = getSpellSlots(character.class.toLowerCase(), character.level);
              const calculatedSlotsMax: Record<string, number> = {};
              for (const [lvl, count] of Object.entries(calculatedSlots)) {
                calculatedSlotsMax[lvl.toString()] = count;
              }
              
              const slotsUsed = characterSpells?.slotsUsed || {};
              const slotsMax = (characterSpells?.slotsMax && Object.keys(characterSpells.slotsMax).length > 0) 
                ? characterSpells.slotsMax 
                : calculatedSlotsMax;
              
              // Check spell slot availability for non-cantrips
              if (castLevel > 0) {
                if (!hasAvailableSpellSlot(slotsUsed, slotsMax, castLevel)) {
                  toast({
                    title: "No Spell Slots",
                    description: `No level ${castLevel} spell slots remaining!`,
                    variant: "destructive"
                  });
                  return;
                }
              }
              
              // Calculate spellcasting modifier based on class
              const classToAbility: Record<string, 'int' | 'wis' | 'cha'> = {
                wizard: 'int', artificer: 'int',
                cleric: 'wis', druid: 'wis', ranger: 'wis', monk: 'wis',
                bard: 'cha', sorcerer: 'cha', warlock: 'cha', paladin: 'cha'
              };
              const spellAbility = classToAbility[character.class.toLowerCase()] || 'int';
              const abilityScore = character[spellAbility] || 10;
              const spellMod = getAbilityMod(abilityScore);
              
              // Roll dice based on spell effect type
              let diceResult = 0;
              let diceCount = 0;
              let diceSides = 0;
              let totalResult = 0;
              let effectDescription = '';
              
              if (spellEffect) {
                if (spellEffect.type === 'damage' && spellEffect.damage) {
                  const dmg = calculateSpellDamage(spellEffect, castLevel, character.level, spellMod);
                  diceCount = dmg.dice;
                  diceSides = dmg.sides;
                  // Roll the dice
                  for (let i = 0; i < diceCount; i++) {
                    diceResult += Math.floor(Math.random() * diceSides) + 1;
                  }
                  totalResult = diceResult + dmg.bonus;
                  effectDescription = `${totalResult} ${spellEffect.damage.type} damage`;
                  
                  // Show dice roll - map to standard die types
                  const dieType = diceSides === 4 ? 'd4' : diceSides === 6 ? 'd6' : diceSides === 8 ? 'd8' : diceSides === 10 ? 'd10' : diceSides === 12 ? 'd12' : 'd20';
                  addDiceRoll(dieType, diceResult, {
                    modifier: dmg.bonus,
                    label: `${spellName} damage`
                  });
                  
                  addActivityLog(`${character.name} casts ${spellName} for ${effectDescription}!`, 'damage', {
                    attacker: character.name,
                    damage: totalResult
                  });
                  
                } else if (spellEffect.type === 'healing' && spellEffect.healing) {
                  const heal = calculateSpellHealing(spellEffect, castLevel, spellMod);
                  diceCount = heal.dice;
                  diceSides = heal.sides;
                  // Roll the dice
                  for (let i = 0; i < diceCount; i++) {
                    diceResult += Math.floor(Math.random() * diceSides) + 1;
                  }
                  totalResult = diceResult + heal.bonus;
                  
                  // Apply healing to character HP
                  const maxHp = calculateMaxHP(character);
                  const currentHp = expedition.hp ?? maxHp;
                  const newHp = Math.min(currentHp + totalResult, maxHp);
                  const actualHealing = newHp - currentHp;
                  setExpedition(old=>({...old,hp:newHp}));
                  effectDescription = `${actualHealing} HP healed`;
                  
                  // Show dice roll - map to standard die types
                  const dieType = diceSides === 4 ? 'd4' : diceSides === 6 ? 'd6' : diceSides === 8 ? 'd8' : diceSides === 10 ? 'd10' : diceSides === 12 ? 'd12' : 'd20';
                  addDiceRoll(dieType, diceResult, {
                    modifier: heal.bonus,
                    label: `${spellName} healing`
                  });
                  
                  addActivityLog(`${character.name} casts ${spellName} and restores ${actualHealing} HP! (${currentHp} → ${newHp})`, 'heal', {
                    attacker: character.name,
                    healing: actualHealing
                  });
                  
                  // Persist HP change - included with spell slot update below
                  
                } else {
                  // Buff/debuff/control spells
                  effectDescription = spellEffect.concentration ? 'Concentration' : 'Active';
                  addActivityLog(`${character.name} casts ${spellName}. ${spellEffect.condition ? `Target is ${spellEffect.condition}.` : ''}`, 'combat', {
                    attacker: character.name
                  });
                }
              } else {
                // Unknown spell - show generic message
                addActivityLog(`${character.name} casts ${spellName}.`, 'combat', {
                  attacker: character.name
                });
              }
              
              // Consume spell slot for non-cantrips
              if (castLevel > 0) {
                const newSlotsUsed = consumeSpellSlot(slotsUsed, castLevel);
                const remaining = (slotsMax[castLevel.toString()] || 0) - (newSlotsUsed[castLevel.toString()] || 0);
                
                toast({
                  title: `${spellName}`,
                  description: effectDescription || 'Spell cast!',
                });
                
                // Update character spell slots via API
                try {
                  await fetch(`/api/characters/${character.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ 
                      spells: { 
                        ...characterSpells, 
                        slotsUsed: newSlotsUsed 
                      } 
                    })
                  });
                  queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
                  
                  if (remaining === 0) {
                    toast({
                      title: "Spell Slots Depleted",
                      description: `No more level ${castLevel} slots remaining.`,
                      variant: "destructive"
                    });
                  }
                } catch (err) {
                  console.error('Failed to update spell slots:', err);
                }
              } else {
                // Cantrip - no slot consumed
                toast({
                  title: `${spellName}`,
                  description: effectDescription || 'Cantrip cast!'
                });
              }
            }}
            lastDiceRoll={diceRolls.length > 0 ? {
              diceType: parseInt(diceRolls[diceRolls.length - 1].dieType.replace('d', '')) || 20,
              result: diceRolls[diceRolls.length - 1].result,
              modifier: diceRolls[diceRolls.length - 1].modifier,
              total: diceRolls[diceRolls.length - 1].total,
              label: diceRolls[diceRolls.length - 1].label,
              timestamp: Date.now()
            } : null}
            externalCombatLog={activityLog}
            onReturnToInn={returnToInn}
            onUseAbility={async (abilityName) => {
              if (!character) return;
              
              const abilityEffects: Record<string, { dice: number; sides: number; bonus: number; type: 'heal' | 'buff'; description: string }> = {
                'Second Wind': { dice: 1, sides: 10, bonus: character.level, type: 'heal', description: 'Fighter regains HP' },
                'Lay on Hands': { dice: 0, sides: 0, bonus: 5, type: 'heal', description: 'Paladin heals using divine pool' },
              };
              
              const effect = abilityEffects[abilityName];
              if (effect) {
                let diceResult = 0;
                for (let i = 0; i < effect.dice; i++) {
                  diceResult += Math.floor(Math.random() * effect.sides) + 1;
                }
                const totalResult = diceResult + effect.bonus;
                
                if (effect.type === 'heal') {
                  // Calculate actual healing
                  const maxHp = calculateMaxHP(character);
                  const currentHp = combatState?.playerCurrentHp ?? expedition.hp ?? maxHp;
                  const newHp = Math.min(currentHp + totalResult, maxHp);
                  const actualHealing = newHp - currentHp;
                  
                  const dieType = effect.sides === 10 ? 'd10' : effect.sides === 8 ? 'd8' : 'd6';
                  if (effect.dice > 0) {
                    addDiceRoll(dieType, diceResult, {
                      modifier: effect.bonus,
                      label: abilityName
                    });
                  }
                  
                  addActivityLog(`${character.name} uses ${abilityName} and heals ${actualHealing} HP! (${currentHp} → ${newHp})`, 'heal', {
                    attacker: character.name,
                    healing: actualHealing
                  });
                  
                  toast({
                    title: abilityName,
                    description: `Healed ${actualHealing} HP!`
                  });
                  
                  // Update HP via API
                  try {
                    await fetch(`/api/characters/${character.id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      credentials: 'include',
                      body: JSON.stringify({ currentHp: newHp })
                    });
                    queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
                  } catch (err) {
                    console.error('Failed to update HP:', err);
                  }
                } else {
                  addActivityLog(`${character.name} activates ${abilityName}!`, 'combat', {
                    attacker: character.name
                  });
                  
                  toast({
                    title: abilityName,
                    description: effect.description
                  });
                }
              } else {
                addActivityLog(`${character.name} uses ${abilityName}.`, 'combat', {
                  attacker: character.name
                });
                toast({
                  title: abilityName,
                  description: 'Ability activated!'
                });
              }
            }}
            onUseItem={async (itemName) => {
              if (!character) return;
              
              const itemEffects: Record<string, { dice: number; sides: number; bonus: number; type: 'heal' | 'buff'; description: string }> = {
                'Potion of Healing': { dice: 2, sides: 4, bonus: 2, type: 'heal', description: 'Restores HP' },
                'Greater Healing Potion': { dice: 4, sides: 4, bonus: 4, type: 'heal', description: 'Restores HP' },
                'Superior Healing Potion': { dice: 8, sides: 4, bonus: 8, type: 'heal', description: 'Restores HP' },
                'Supreme Healing Potion': { dice: 10, sides: 4, bonus: 20, type: 'heal', description: 'Restores HP' },
                'Antidote': { dice: 0, sides: 0, bonus: 0, type: 'buff', description: 'Cures poison' },
              };
              
              const lowerName = itemName.toLowerCase();
              let effect = itemEffects[itemName];
              
              if (!effect) {
                if (lowerName.includes('healing') || lowerName.includes('potion')) {
                  effect = { dice: 2, sides: 4, bonus: 2, type: 'heal', description: 'Restores HP' };
                }
              }
              
              if (effect && effect.type === 'heal' && effect.dice > 0) {
                let diceResult = 0;
                for (let i = 0; i < effect.dice; i++) {
                  diceResult += Math.floor(Math.random() * effect.sides) + 1;
                }
                const totalResult = diceResult + effect.bonus;
                
                // Calculate actual healing
                const maxHp = calculateMaxHP(character);
                const currentHp = combatState?.playerCurrentHp ?? expedition.hp ?? maxHp;
                const newHp = Math.min(currentHp + totalResult, maxHp);
                const actualHealing = newHp - currentHp;
                
                addDiceRoll('d4', diceResult, {
                  modifier: effect.bonus,
                  label: itemName
                });
                
                addActivityLog(`${character.name} drinks ${itemName} and heals ${actualHealing} HP! (${currentHp} → ${newHp})`, 'heal', {
                  attacker: character.name,
                  healing: actualHealing
                });
                
                toast({
                  title: itemName,
                  description: `Healed ${actualHealing} HP!`
                });
                
                // Only consume item if it's marked as consumable
                const inventory = (character.inventory as Array<{ id?: string; name: string; quantity?: number; isConsumable?: boolean }>) || [];
                const itemIndex = inventory.findIndex(i => i.name.toLowerCase() === lowerName);
                const item = itemIndex >= 0 ? inventory[itemIndex] : null;
                const isConsumable = item?.isConsumable !== false; // Default to true for potions/healing items
                
                if (isConsumable && itemIndex >= 0) {
                  const updatedInventory = [...inventory];
                  if ((updatedInventory[itemIndex].quantity || 1) > 1) {
                    updatedInventory[itemIndex] = { ...updatedInventory[itemIndex], quantity: (updatedInventory[itemIndex].quantity || 1) - 1 };
                  } else {
                    updatedInventory.splice(itemIndex, 1);
                  }
                  try {
                    const saved = await fetch(`/api/characters/${character.id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      credentials: 'include',
                      body: JSON.stringify({ inventory: updatedInventory })
                    });
                    if (!saved.ok) throw new Error("Could not save potion use");
                    if (combatState) setCombatState(prev=>prev ? {...prev,playerCurrentHp:newHp,playerActionUsed:true} : prev);
                    else setExpedition(old=>({...old,hp:newHp}));
                    queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
                    queryClient.invalidateQueries({ queryKey: [`/api/characters/${character.id}`] });
                  } catch (err) {
                    console.error('Failed to update inventory:', err);
                  }
                }
              } else {
                addActivityLog(`${character.name} uses ${itemName}.`, 'combat', {
                  attacker: character.name
                });
                toast({
                  title: itemName,
                  description: effect?.description || 'Item used!'
                });
              }
            }}
            onPlayerCombatMove={(newPos, movementCost) => {
              if (!combatState) return;
              setCombatState(prev => {
                if (!prev) return prev;
                return {
                  ...prev,
                  playerCombatPosition: newPos,
                  playerMovementUsed: prev.playerMovementUsed + movementCost
                };
              });
            }}
            onDash={() => {
              if (!combatState) return;
              const isPlayerTurn = combatState.turnOrder[combatState.currentTurnIndex]?.type === 'player';
              if (!isPlayerTurn || combatState.playerActionUsed) {
                toast({ title: "Cannot Dash", description: "You've already used your action this turn.", variant: "destructive" });
                return;
              }
              const speed = (character as any)?.speed || 30;
              setCombatState(prev => {
                if (!prev) return prev;
                return {
                  ...prev,
                  playerMovementUsed: prev.playerMovementUsed - speed,
                  playerActionUsed: true
                };
              });
              addActivityLog(`${character?.name} uses Dash action, gaining ${speed}ft of movement!`, 'combat', {
                attacker: character?.name || 'Player'
              });
              toast({ title: "Dash!", description: `Gained ${speed}ft additional movement.` });
            }}
            questZone={currentQuestZone ?? undefined}
            plannedEncounters={currentPlannedEncounters}
            portalData={currentPortalData.map(p=>({...p, isLocked:questOrchestrator.state?.portalStates.get(p.id)==="locked"}))}
            onPortalUse={handlePortalUse}
            onQuestEncounterTrigger={handleQuestEncounterTrigger}
            onLootCollect={handleLootCollect}
            onChestLoot={(loot) => setVictoryRewards({...loot, claimId: crypto.randomUUID(), defeatedEnemies:[]})}
            onSelectCompanion={(companionId) => {
              // Update selectedCompanion state for healing spell targeting
              if (companionId) {
                // Normalize ID: SoloExploration uses "companion-" prefix, partyMembers uses raw IDs
                const rawId = companionId.startsWith('companion-') ? companionId.slice(10) : companionId;
                const companion = partyMembers.find(c => c.id === rawId);
                setSelectedCompanion(companion || null);
              } else {
                setSelectedCompanion(null);
              }
            }}
          />
        </div>
        
        {/* Victory Rewards Dialog - Always render outside gameMode blocks */}
        <Dialog open={!!victoryRewards} onOpenChange={() => {}}>
          <DialogContent className="bg-gradient-to-b from-amber-950 to-stone-950 border-amber-700 max-w-md">
            <DialogHeader>
              <DialogTitle className="text-amber-100 text-2xl flex items-center gap-2" style={{ fontFamily: "Cinzel, serif" }}>
                <Sword className="w-6 h-6 text-yellow-400" />
                {victoryRewards?.defeatedEnemies.length ? "Victory!" : "Treasure found"}
              </DialogTitle>
              <DialogDescription className="text-amber-200/70">
                {victoryRewards?.defeatedEnemies.length ? "Defeated " + victoryRewards.defeatedEnemies.join(", ") : "Claim the contents of this chest."}
              </DialogDescription>
            </DialogHeader>
            
            <div className="mt-4 space-y-3">
              {/* XP Reward with Breakdown */}
              <div className="p-3 rounded-lg bg-purple-900/30 border border-purple-700/50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-purple-400" />
                    <span className="text-purple-200 font-medium">Experience Points</span>
                  </div>
                  <div className="text-xl font-bold text-purple-300">+{victoryRewards?.xp} XP</div>
                </div>
                {victoryRewards?.xpBreakdown && victoryRewards.xpBreakdown.monsterXp.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-purple-700/30 text-xs text-purple-300/70 space-y-1">
                    {victoryRewards.xpBreakdown.monsterXp.map((m, idx) => (
                      <div key={idx} className="flex justify-between">
                        <span>{m.name}</span>
                        <span>{m.xp} XP</span>
                      </div>
                    ))}
                    <div className="flex justify-between pt-1 border-t border-purple-700/20 font-medium text-purple-200/80">
                      <span>Total</span>
                      <span>{victoryRewards.xpBreakdown.totalXp} XP</span>
                    </div>
                    {victoryRewards.xpBreakdown.partySize > 1 && (
                      <div className="flex justify-between text-purple-200/60 italic">
                        <span>Split among {victoryRewards.xpBreakdown.partySize} party members</span>
                        <span>{victoryRewards.xpBreakdown.xpPerMember} XP each</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
              
              {/* Gold Reward */}
              {(victoryRewards?.gold ?? 0) > 0 && (
                <div className="p-3 rounded-lg bg-yellow-900/30 border border-yellow-700/50 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Coins className="w-5 h-5 text-yellow-400" />
                    <span className="text-yellow-200 font-medium">Gold</span>
                  </div>
                  <div className="text-xl font-bold text-yellow-300">+{victoryRewards?.gold} gp</div>
                </div>
              )}
              
              {/* Components */}
              {victoryRewards?.components && victoryRewards.components.length > 0 && (
                <div className="space-y-2">
                  <div className="text-amber-200/70 text-sm font-medium flex items-center gap-2">
                    <Skull className="w-4 h-4" />
                    Harvested Components:
                  </div>
                  {victoryRewards.components.map((comp, idx) => (
                    <div key={idx} className="p-2 rounded bg-stone-800/50 border border-stone-700/50 flex items-center justify-between">
                      <span className="text-stone-200">{comp.name}</span>
                      <span className="text-amber-300">{comp.value} gp</span>
                    </div>
                  ))}
                </div>
              )}
              
              {/* Items */}
              {victoryRewards?.items && victoryRewards.items.length > 0 && (
                <div className="space-y-2">
                  <div className="text-amber-200/70 text-sm font-medium flex items-center gap-2">
                    <Package className="w-4 h-4" />
                    Loot:
                  </div>
                  {victoryRewards.items.map((item, idx) => (
                    <div key={idx} className={`p-2 rounded border flex items-center justify-between ${
                      item.rarity === 'rare' ? 'bg-blue-900/30 border-blue-700/50' :
                      item.rarity === 'uncommon' ? 'bg-green-900/30 border-green-700/50' :
                      'bg-stone-800/50 border-stone-700/50'
                    }`}>
                      <div>
                        <div className={`font-medium ${
                          item.rarity === 'rare' ? 'text-blue-200' :
                          item.rarity === 'uncommon' ? 'text-green-200' :
                          'text-stone-200'
                        }`}>{item.name}</div>
                        {item.rarity && <div className="text-xs text-stone-400 capitalize">{item.rarity}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            
            <DialogFooter>
              <Button
                className="w-full bg-amber-600 hover:bg-amber-500 text-white disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={isClaimingRewards}
                onClick={async () => {
                  if (!victoryRewards || !character || !session || isClaimingRewards) return;
                  setIsClaimingRewards(true);
                  
                  try {
                    const newItems = victoryRewards.items.map(item => ({
                      id: `loot_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                      name: item.name,
                      type: item.category || 'misc',
                      rarity: item.rarity,
                      quantity: 1,
                      description: item.description || '',
                      // Preserve full SRD item data
                      damage: item.damage,
                      damageType: item.damageType,
                      properties: item.properties,
                      acBase: item.acBase,
                      acBonus: item.acBonus,
                      acDexBonus: item.acDexBonus,
                      maxDexBonus: item.maxDexBonus,
                      armorType: item.armorType,
                      weight: item.weight,
                      magical: item.magical,
                      value: item.value,
                    }));
                    
                    const newComponents = (victoryRewards.components || []).map(comp => ({
                      id: `comp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                      name: comp.name,
                      type: 'component',
                      rarity: comp.rarity || 'common',
                      quantity: 1,
                      value: comp.value,
                      description: comp.description || ''
                    }));
                    
                    const items = [...newItems, ...newComponents];
                    const response = await fetch(`/api/threshold/${character.id}/rewards`, {
                      method: "POST", credentials: "include", headers: {"Content-Type":"application/json"},
                      body: JSON.stringify({claimId:victoryRewards.claimId, xp:victoryRewards.xp,
                        gold:victoryRewards.gold, items, questId:activeCharacterQuest?.questId,
                        combat:victoryRewards.defeatedEnemies.length>0})
                    });
                    if (!response.ok) throw new Error("Reward was not saved");
                    const {discovery} = await response.json();
                    for (const item of items) questOrchestrator.collectItem(item.name);
                    if (discovery) addActivityLog(`Found ${discovery.name}, crafted by ${discovery.craftedBy}.`, "discovery");
                    // Force real-time refresh AFTER quest updates
                    await queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
                    await queryClient.invalidateQueries({ queryKey: ["/api/characters", id] });
                    await refetch();
                    
                    toast({
                      title: "Rewards Claimed!",
                      description: `${discovery ? discovery.name + " by " + discovery.craftedBy + " · " : ""}+${victoryRewards.xp} XP${victoryRewards.gold > 0 ? `, +${victoryRewards.gold} gold` : ''}`,
                    });
                    
                    setVictoryRewards(null);
                    setIsClaimingRewards(false);
                  } catch (err) {
                    console.error('Failed to claim rewards:', err);
                    setIsClaimingRewards(false);
                    // Refetch anyway to show any partial progress
                    await queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
                    await queryClient.invalidateQueries({ queryKey: ["/api/characters", id] });
                    toast({
                      title: "Error",
                      description: "Failed to save rewards. Please try again.",
                      variant: "destructive",
                    });
                  }
                }}
                data-testid="button-claim-rewards"
              >
                <Coins className="w-4 h-4 mr-2" />
                {isClaimingRewards ? "Claiming..." : "Claim Rewards"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        </>
      );
    }
    
    if (!mapState) {
      return (
        <div className="min-h-screen bg-gradient-to-b from-stone-900 to-stone-950 flex items-center justify-center">
          <div className="text-amber-200">Loading map...</div>
        </div>
      );
    }
    
    const mapCenter = { x: 400, y: 350 };
    
    const isInCombat = !!combatState;
    const currentTurn = combatState?.turnOrder[combatState.currentTurnIndex];
    const isPlayerTurn = currentTurn?.type === "player";
    
    return (
      <div className={`min-h-screen bg-gradient-to-b ${isInCombat ? 'from-red-950 via-stone-900 to-stone-950' : 'from-stone-900 via-stone-800 to-stone-900'} flex flex-col`}>
        <header className={`p-3 flex items-center justify-between border-b ${isInCombat ? 'border-red-900/50' : 'border-amber-900/50'} bg-black/80`}>
          <div className="flex items-center gap-4">
            {isInCombat ? (
              <Badge className="bg-red-800 text-red-100 animate-pulse">
                <Swords className="w-4 h-4 mr-1" />
                COMBAT
              </Badge>
            ) : (
              <Button 
                variant="ghost" 
                size="sm" 
                className="text-amber-200 hover:text-amber-100"
                onClick={returnToInn}
                data-testid="button-return-inn"
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                Return to Inn
              </Button>
            )}
            <div className="h-6 w-px bg-amber-700" />
            <h2 className="text-xl font-bold text-amber-100" style={{ fontFamily: "Cinzel, serif" }}>
              {mapState.zoneName}
            </h2>
            {activeQuest && !isInCombat && (
              <Badge variant="outline" className="border-amber-600 text-amber-300">
                Zone {mapState.zoneIndex + 1}/{activeQuest.zones.length}
              </Badge>
            )}
          </div>
          
          <div className="flex items-center gap-6">
            {isInCombat && (
              <div className="flex items-center gap-2">
                <span className="text-sm text-stone-400">Turn:</span>
                <Badge variant="outline" className={isPlayerTurn ? "border-green-500 text-green-400" : "border-red-500 text-red-400"}>
                  {isPlayerTurn ? character.name : combatState.enemies.find(e => e.id === currentTurn?.id)?.name || "Enemy"}
                </Badge>
              </div>
            )}
            <div className="flex items-center gap-2 text-amber-200">
              <Coins className="w-4 h-4 text-yellow-500" />
              <span className="font-bold text-sm">{session?.gold ?? 100}</span>
            </div>
            <div className="flex items-center gap-2 px-2 py-1 bg-amber-900/50 rounded">
              <Heart className={`w-4 h-4 ${isInCombat && combatState.playerCurrentHp <= combatState.playerMaxHp / 4 ? "text-red-500 animate-pulse" : "text-red-400"}`} />
              <span className="text-amber-200 text-sm">{character.name}</span>
              <Badge 
                variant="outline" 
                className={`text-xs ${
                  isInCombat && combatState.playerCurrentHp <= combatState.playerMaxHp / 4 
                    ? "border-red-500 text-red-400 animate-pulse" 
                    : "border-amber-600 text-amber-300"
                }`}
              >
                {isInCombat ? `${combatState.playerCurrentHp}/${combatState.playerMaxHp}` : `L${character.level}`}
              </Badge>
            </div>
          </div>
        </header>
        
        {/* Turn Progress Wheel for combat - uses legacy turnProgressState */}
        {isInCombat && (
          <TurnProgressWheel
            isVisible={turnProgressState.isVisible}
            currentTurn={turnProgressState.currentActor}
            actionMessage={turnProgressState.actionMessage || `Round ${combatState?.roundNumber || 1}`}
            progress={turnProgressState.progress}
          />
        )}
        
        <div className="flex-1 flex">
          <div className="flex-1 relative overflow-hidden">
            <SceneRenderer 
              visualComposer={visualComposer}
              width={800}
              height={700}
              className="absolute inset-0"
            />
            <svg 
              width="100%" 
              height="100%" 
              viewBox="0 0 800 700"
              className="relative z-10"
              style={{ backgroundColor: 'transparent' }}
              data-testid="exploration-map"
            >
              <defs>
                {Object.entries(TILE_IMAGES).map(([terrain, src]) => (
                  <pattern 
                    key={terrain}
                    id={`tile-${terrain}`}
                    patternUnits="objectBoundingBox"
                    width="1"
                    height="1"
                  >
                    <image 
                      href={src} 
                      x="-10%" 
                      y="-10%" 
                      width="120%" 
                      height="120%"
                      preserveAspectRatio="xMidYMid slice"
                    />
                  </pattern>
                ))}
                <filter id="fog">
                  <feGaussianBlur stdDeviation="3" />
                  <feColorMatrix type="matrix" values="0.3 0 0 0 0  0 0.3 0 0 0  0 0 0.3 0 0  0 0 0 1 0" />
                </filter>
                <filter id="glow-green">
                  <feGaussianBlur stdDeviation="2" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              
              <g transform={`translate(${mapCenter.x}, ${mapCenter.y})`}>
                {mapState.cells.map((cell) => {
                  const pos = hexToPixel(cell.q, cell.r, HEX_SIZE);
                  const key = `${cell.q},${cell.r}`;
                  const isInRange = movementRange.has(key);
                  const isPlayer = cell.q === mapState.playerPosition.q && cell.r === mapState.playerPosition.r;
                  const isHovered = hoveredHex?.q === cell.q && hoveredHex?.r === cell.r;
                  
                  return (
                    <g 
                      key={key} 
                      transform={`translate(${pos.x}, ${pos.y})`}
                      onClick={() => handleHexClick(cell)}
                      onMouseEnter={() => setHoveredHex(cell)}
                      onMouseLeave={() => setHoveredHex(null)}
                      style={{ cursor: isInRange ? 'pointer' : 'default' }}
                      data-testid={`hex-${cell.q}-${cell.r}`}
                    >
                      <polygon
                        points={getHexCorners(0, 0, HEX_SIZE)}
                        fill={cell.revealed ? `url(#tile-${cell.terrain})` : '#1a1a2e'}
                        stroke={
                          isPlayer ? '#22c55e' :
                          isHovered && isInRange ? '#fbbf24' :
                          isInRange ? '#4ade80' :
                          'none'
                        }
                        strokeWidth={isPlayer ? 2 : isInRange ? 1.5 : 0}
                        filter={cell.revealed ? undefined : 'url(#fog)'}
                        opacity={cell.revealed ? 1 : 0.4}
                      />
                      
                      {cell.revealed && cell.object && cell.object !== 'none' && 
                        !cell.hasEncounter && !cell.hasLoot && !cell.isPortal && !isPlayer && (() => {
                          const seed = Math.abs((cell.q * 7919 + cell.r * 104729) % 100);
                          const variant = seed % 12; // 12 variations per object type
                          const offsetX = ((seed * 3) % 8) - 4;
                          const offsetY = ((seed * 7) % 6) - 3;
                          const scale = 0.85 + (seed % 30) / 100; // 0.85 to 1.15 scale
                          
                          // ===== TREES (12 variations) =====
                          if (cell.object.includes('tree')) {
                            const isConifer = cell.object === 'tree_pine';
                            const isDead = cell.object === 'tree_dead';
                            const baseSize = 12 + (seed % 8);
                            
                            // Tree color palettes (variety)
                            const oakColors = ['#2d7a3d', '#3d8b4d', '#4a9a5a', '#356b3f', '#2a6632', '#428a4d', '#3d7848', '#4f9b5a', '#2e6935', '#3a8044'];
                            const pineColors = ['#1a5f2a', '#1d6830', '#155525', '#1e7035', '#18612c', '#22753a', '#1b5c28', '#256b38', '#1f5f2e', '#2a7040'];
                            const deadColors = ['#4a3728', '#5a4535', '#3d2d20', '#4f3a2a', '#523f30', '#483525', '#5d4838', '#4a3a2c', '#5f4a3a', '#443020'];
                            const trunkColors = ['#5d4037', '#6b4a3f', '#4f3528', '#634840', '#574035', '#6a503f', '#5a4030', '#654538', '#523828', '#5f4535'];
                            
                            const foliageColor = isDead ? deadColors[variant] : (isConifer ? pineColors[variant] : oakColors[variant]);
                            const trunkColor = trunkColors[variant];
                            const trunkWidth = 1.5 + (variant % 3) * 0.5;
                            
                            return (
                              <g style={{ pointerEvents: 'none' }} transform={`translate(${offsetX}, ${offsetY - 8}) scale(${scale})`}>
                                {/* Variant 0-2: Classic round oak/layered pine */}
                                {variant < 3 && !isDead && (
                                  <>
                                    <rect x={-trunkWidth/2} y={baseSize * 0.5} width={trunkWidth} height={baseSize * 0.5} fill={trunkColor} />
                                    {isConifer ? (
                                      <g>
                                        <polygon points={`0,${-baseSize * 0.5} ${-baseSize * 0.35},${baseSize * 0.1} ${baseSize * 0.35},${baseSize * 0.1}`} fill={foliageColor} />
                                        <polygon points={`0,${-baseSize * 0.3} ${-baseSize * 0.45},${baseSize * 0.35} ${baseSize * 0.45},${baseSize * 0.35}`} fill={foliageColor} opacity="0.9" />
                                        <polygon points={`0,${-baseSize * 0.1} ${-baseSize * 0.55},${baseSize * 0.55} ${baseSize * 0.55},${baseSize * 0.55}`} fill={foliageColor} opacity="0.8" />
                                      </g>
                                    ) : (
                                      <ellipse cx={0} cy={0} rx={baseSize * 0.55} ry={baseSize * 0.5} fill={foliageColor} />
                                    )}
                                  </>
                                )}
                                {/* Variant 3-4: Tall skinny tree */}
                                {variant >= 3 && variant < 5 && !isDead && (
                                  <>
                                    <rect x={-1} y={baseSize * 0.3} width={2} height={baseSize * 0.7} fill={trunkColor} />
                                    {isConifer ? (
                                      <polygon points={`0,${-baseSize * 0.7} ${-baseSize * 0.25},${baseSize * 0.35} ${baseSize * 0.25},${baseSize * 0.35}`} fill={foliageColor} />
                                    ) : (
                                      <ellipse cx={0} cy={-baseSize * 0.1} rx={baseSize * 0.35} ry={baseSize * 0.55} fill={foliageColor} />
                                    )}
                                  </>
                                )}
                                {/* Variant 5-6: Wide spreading tree */}
                                {variant >= 5 && variant < 7 && !isDead && (
                                  <>
                                    <rect x={-1.5} y={baseSize * 0.4} width={3} height={baseSize * 0.6} fill={trunkColor} />
                                    <ellipse cx={0} cy={baseSize * 0.1} rx={baseSize * 0.7} ry={baseSize * 0.4} fill={foliageColor} />
                                    <ellipse cx={-baseSize * 0.25} cy={-baseSize * 0.15} rx={baseSize * 0.45} ry={baseSize * 0.35} fill={foliageColor} opacity="0.9" />
                                    <ellipse cx={baseSize * 0.2} cy={-baseSize * 0.1} rx={baseSize * 0.4} ry={baseSize * 0.3} fill={foliageColor} opacity="0.85" />
                                  </>
                                )}
                                {/* Variant 7-8: Young sapling */}
                                {variant >= 7 && variant < 9 && !isDead && (
                                  <>
                                    <rect x={-0.75} y={baseSize * 0.2} width={1.5} height={baseSize * 0.8} fill={trunkColor} />
                                    {isConifer ? (
                                      <polygon points={`0,${-baseSize * 0.3} ${-baseSize * 0.2},${baseSize * 0.25} ${baseSize * 0.2},${baseSize * 0.25}`} fill={foliageColor} />
                                    ) : (
                                      <ellipse cx={0} cy={-baseSize * 0.05} rx={baseSize * 0.28} ry={baseSize * 0.28} fill={foliageColor} />
                                    )}
                                  </>
                                )}
                                {/* Variant 9-10: Gnarled ancient tree */}
                                {variant >= 9 && variant < 11 && !isDead && (
                                  <>
                                    <path d={`M ${-2} ${baseSize * 0.6} Q ${-3} ${baseSize * 0.3} ${-1} ${baseSize * 0.1} L ${1} ${baseSize * 0.1} Q ${3} ${baseSize * 0.3} ${2} ${baseSize * 0.6} Z`} fill={trunkColor} />
                                    <ellipse cx={-baseSize * 0.2} cy={-baseSize * 0.15} rx={baseSize * 0.45} ry={baseSize * 0.4} fill={foliageColor} />
                                    <ellipse cx={baseSize * 0.25} cy={-baseSize * 0.05} rx={baseSize * 0.5} ry={baseSize * 0.35} fill={foliageColor} opacity="0.9" />
                                    <ellipse cx={0} cy={-baseSize * 0.3} rx={baseSize * 0.35} ry={baseSize * 0.3} fill={foliageColor} opacity="0.85" />
                                  </>
                                )}
                                {/* Variant 11: Autumn-tinted tree */}
                                {variant >= 11 && !isDead && (
                                  <>
                                    <rect x={-1} y={baseSize * 0.5} width={2} height={baseSize * 0.5} fill={trunkColor} />
                                    <ellipse cx={0} cy={0} rx={baseSize * 0.5} ry={baseSize * 0.45} fill="#c4a35a" />
                                    <ellipse cx={-baseSize * 0.15} cy={-baseSize * 0.1} rx={baseSize * 0.3} ry={baseSize * 0.25} fill="#d4a04a" opacity="0.8" />
                                  </>
                                )}
                                {/* Dead tree variations */}
                                {isDead && variant < 4 && (
                                  <>
                                    <rect x={-1.5} y={-baseSize * 0.1} width={3} height={baseSize * 0.8} fill={trunkColor} />
                                    <line x1={0} y1={-baseSize * 0.1} x2={-baseSize * 0.35} y2={-baseSize * 0.45} stroke={trunkColor} strokeWidth="2" />
                                    <line x1={0} y1={baseSize * 0.1} x2={baseSize * 0.3} y2={-baseSize * 0.25} stroke={trunkColor} strokeWidth="1.5" />
                                  </>
                                )}
                                {isDead && variant >= 4 && variant < 8 && (
                                  <>
                                    <rect x={-1} y={0} width={2} height={baseSize * 0.6} fill={trunkColor} />
                                    <line x1={-1} y1={baseSize * 0.15} x2={-baseSize * 0.4} y2={-baseSize * 0.15} stroke={trunkColor} strokeWidth="1.5" />
                                    <line x1={1} y1={baseSize * 0.25} x2={baseSize * 0.35} y2={baseSize * 0.05} stroke={trunkColor} strokeWidth="1.5" />
                                    <line x1={0} y1={0} x2={baseSize * 0.15} y2={-baseSize * 0.35} stroke={trunkColor} strokeWidth="2" />
                                  </>
                                )}
                                {isDead && variant >= 8 && (
                                  <>
                                    <path d={`M -2 ${baseSize * 0.5} L -1 0 L 0 ${-baseSize * 0.2} L 1 0 L 2 ${baseSize * 0.5} Z`} fill={trunkColor} />
                                    <line x1={0} y1={-baseSize * 0.2} x2={-baseSize * 0.25} y2={-baseSize * 0.5} stroke={trunkColor} strokeWidth="1.5" />
                                    <line x1={0} y1={-baseSize * 0.15} x2={baseSize * 0.2} y2={-baseSize * 0.4} stroke={trunkColor} strokeWidth="1" />
                                  </>
                                )}
                              </g>
                            );
                          }
                          
                          // ===== BUSHES (12 variations) =====
                          if (cell.object === 'bush' || cell.object === 'shrub') {
                            const baseSize = 5 + (seed % 5);
                            const bushColors = ['#2d6a3d', '#3d7a4d', '#4a8a5a', '#2a5f35', '#356b42', '#428a52', '#3a7545', '#4f9560', '#2e6038', '#407a48', '#559a62', '#3d7040'];
                            const bushColor = bushColors[variant];
                            
                            return (
                              <g style={{ pointerEvents: 'none' }} transform={`translate(${offsetX}, ${offsetY}) scale(${scale})`}>
                                {/* Variant 0-1: Round bush cluster */}
                                {variant < 2 && (
                                  <>
                                    <ellipse cx={0} cy={2} rx={baseSize} ry={baseSize * 0.6} fill={bushColor} />
                                    <ellipse cx={-2} cy={0} rx={baseSize * 0.7} ry={baseSize * 0.5} fill={bushColor} opacity="0.9" />
                                    <ellipse cx={2} cy={1} rx={baseSize * 0.6} ry={baseSize * 0.45} fill={bushColor} opacity="0.85" />
                                  </>
                                )}
                                {/* Variant 2-3: Flowering bush */}
                                {variant >= 2 && variant < 4 && (
                                  <>
                                    <ellipse cx={0} cy={1} rx={baseSize * 0.9} ry={baseSize * 0.55} fill={bushColor} />
                                    <circle cx={-baseSize * 0.3} cy={-baseSize * 0.1} r={1.5} fill="#e879a9" />
                                    <circle cx={baseSize * 0.25} cy={0} r={1.2} fill="#f59bc5" />
                                    <circle cx={0} cy={-baseSize * 0.2} r={1} fill="#fbb4d4" />
                                    <circle cx={baseSize * 0.4} cy={baseSize * 0.15} r={0.8} fill="#e879a9" />
                                  </>
                                )}
                                {/* Variant 4-5: Berry bush */}
                                {variant >= 4 && variant < 6 && (
                                  <>
                                    <ellipse cx={0} cy={1} rx={baseSize * 0.85} ry={baseSize * 0.5} fill={bushColor} />
                                    <circle cx={-baseSize * 0.25} cy={0} r={1.2} fill="#dc2626" />
                                    <circle cx={baseSize * 0.2} cy={-baseSize * 0.1} r={1} fill="#b91c1c" />
                                    <circle cx={0} cy={baseSize * 0.2} r={0.9} fill="#ef4444" />
                                    <circle cx={baseSize * 0.35} cy={baseSize * 0.1} r={1.1} fill="#dc2626" />
                                    <circle cx={-baseSize * 0.4} cy={baseSize * 0.15} r={0.8} fill="#b91c1c" />
                                  </>
                                )}
                                {/* Variant 6-7: Low ground cover */}
                                {variant >= 6 && variant < 8 && (
                                  <>
                                    <ellipse cx={0} cy={2} rx={baseSize * 1.1} ry={baseSize * 0.35} fill={bushColor} opacity="0.9" />
                                    <ellipse cx={-baseSize * 0.3} cy={1} rx={baseSize * 0.5} ry={baseSize * 0.25} fill={bushColor} />
                                    <ellipse cx={baseSize * 0.35} cy={1.5} rx={baseSize * 0.45} ry={baseSize * 0.22} fill={bushColor} opacity="0.85" />
                                  </>
                                )}
                                {/* Variant 8-9: Tall hedge bush */}
                                {variant >= 8 && variant < 10 && (
                                  <>
                                    <ellipse cx={0} cy={0} rx={baseSize * 0.6} ry={baseSize * 0.85} fill={bushColor} />
                                    <ellipse cx={0} cy={-baseSize * 0.4} rx={baseSize * 0.45} ry={baseSize * 0.5} fill={bushColor} opacity="0.9" />
                                  </>
                                )}
                                {/* Variant 10-11: Autumn bush */}
                                {variant >= 10 && (
                                  <>
                                    <ellipse cx={0} cy={1} rx={baseSize * 0.9} ry={baseSize * 0.55} fill="#a67c52" />
                                    <ellipse cx={-2} cy={0} rx={baseSize * 0.6} ry={baseSize * 0.4} fill="#c4883a" opacity="0.9" />
                                    <ellipse cx={2} cy={0.5} rx={baseSize * 0.5} ry={baseSize * 0.35} fill="#b8752e" opacity="0.85" />
                                  </>
                                )}
                              </g>
                            );
                          }
                          
                          // ===== ROCKS (12 variations) =====
                          if (cell.object.includes('rock') || cell.object === 'boulder') {
                            const isLarge = cell.object === 'rock_large' || cell.object === 'boulder';
                            const baseSize = isLarge ? 8 + (seed % 5) : 4 + (seed % 3);
                            const rockColors = ['#6b6b6b', '#7a7a7a', '#5c5c5c', '#8a8a8a', '#686868', '#757575', '#636363', '#808080', '#5a5a5a', '#727272', '#6e6e6e', '#787878'];
                            const highlightColors = ['#9a9a9a', '#a5a5a5', '#8f8f8f', '#b0b0b0', '#989898', '#a2a2a2', '#909090', '#a8a8a8', '#8a8a8a', '#9e9e9e', '#959595', '#aaaaaa'];
                            const rockColor = rockColors[variant];
                            const highlightColor = highlightColors[variant];
                            
                            return (
                              <g style={{ pointerEvents: 'none' }} transform={`translate(${offsetX}, ${offsetY + 2}) scale(${scale})`}>
                                {/* Variant 0-1: Round boulder */}
                                {variant < 2 && (
                                  <>
                                    <ellipse cx={0} cy={2} rx={baseSize} ry={baseSize * 0.6} fill={rockColor} />
                                    <ellipse cx={-1} cy={0} rx={baseSize * 0.7} ry={baseSize * 0.4} fill={highlightColor} opacity="0.4" />
                                  </>
                                )}
                                {/* Variant 2-3: Flat stone */}
                                {variant >= 2 && variant < 4 && (
                                  <>
                                    <ellipse cx={0} cy={2} rx={baseSize * 1.2} ry={baseSize * 0.35} fill={rockColor} />
                                    <ellipse cx={-baseSize * 0.2} cy={1} rx={baseSize * 0.6} ry={baseSize * 0.2} fill={highlightColor} opacity="0.35" />
                                  </>
                                )}
                                {/* Variant 4-5: Jagged rock */}
                                {variant >= 4 && variant < 6 && (
                                  <>
                                    <polygon points={`0,${-baseSize * 0.3} ${-baseSize * 0.7},${baseSize * 0.4} ${-baseSize * 0.3},${baseSize * 0.5} ${baseSize * 0.4},${baseSize * 0.5} ${baseSize * 0.8},${baseSize * 0.3} ${baseSize * 0.5},${-baseSize * 0.1}`} fill={rockColor} />
                                    <polygon points={`0,${-baseSize * 0.3} ${-baseSize * 0.2},${baseSize * 0.1} ${baseSize * 0.3},${baseSize * 0.1} ${baseSize * 0.5},${-baseSize * 0.1}`} fill={highlightColor} opacity="0.3" />
                                  </>
                                )}
                                {/* Variant 6-7: Pebble cluster */}
                                {variant >= 6 && variant < 8 && (
                                  <>
                                    <ellipse cx={-baseSize * 0.3} cy={2} rx={baseSize * 0.5} ry={baseSize * 0.35} fill={rockColor} />
                                    <ellipse cx={baseSize * 0.25} cy={1.5} rx={baseSize * 0.45} ry={baseSize * 0.3} fill={rockColor} opacity="0.95" />
                                    <ellipse cx={0} cy={0.5} rx={baseSize * 0.35} ry={baseSize * 0.25} fill={rockColor} opacity="0.9" />
                                    <ellipse cx={baseSize * 0.4} cy={2.5} rx={baseSize * 0.3} ry={baseSize * 0.22} fill={highlightColor} opacity="0.4" />
                                  </>
                                )}
                                {/* Variant 8-9: Mossy rock */}
                                {variant >= 8 && variant < 10 && (
                                  <>
                                    <ellipse cx={0} cy={2} rx={baseSize * 0.95} ry={baseSize * 0.55} fill={rockColor} />
                                    <ellipse cx={-baseSize * 0.2} cy={1} rx={baseSize * 0.5} ry={baseSize * 0.3} fill="#4a7a4a" opacity="0.6" />
                                    <ellipse cx={baseSize * 0.25} cy={0.5} rx={baseSize * 0.35} ry={baseSize * 0.2} fill="#5a8a5a" opacity="0.5" />
                                  </>
                                )}
                                {/* Variant 10-11: Stacked rocks */}
                                {variant >= 10 && (
                                  <>
                                    <ellipse cx={0} cy={3} rx={baseSize * 1.1} ry={baseSize * 0.4} fill={rockColor} />
                                    <ellipse cx={0} cy={1} rx={baseSize * 0.75} ry={baseSize * 0.35} fill={rockColor} opacity="0.95" />
                                    <ellipse cx={0} cy={-0.5} rx={baseSize * 0.5} ry={baseSize * 0.25} fill={highlightColor} opacity="0.5" />
                                  </>
                                )}
                              </g>
                            );
                          }
                          
                          // ===== RUINS (12 variations) =====
                          if (cell.object === 'ruins_pillar') {
                            const baseHeight = 14 + (seed % 8);
                            const stoneColors = ['#7a7a6a', '#8a8a7a', '#6a6a5a', '#858575', '#757565', '#808070', '#6f6f5f', '#8a8a7a', '#757560', '#858570', '#7a7a65', '#8f8f7f'];
                            const stoneColor = stoneColors[variant];
                            
                            return (
                              <g style={{ pointerEvents: 'none' }} transform={`translate(${offsetX}, ${offsetY - 6}) scale(${scale})`}>
                                {/* Variant 0-1: Intact pillar */}
                                {variant < 2 && (
                                  <>
                                    <rect x={-4} y={-baseHeight * 0.4} width={8} height={baseHeight} fill={stoneColor} />
                                    <rect x={-5} y={-baseHeight * 0.4 - 2} width={10} height={3} fill={stoneColor} />
                                    <rect x={-5} y={baseHeight * 0.55} width={10} height={3} fill={stoneColor} opacity="0.9" />
                                  </>
                                )}
                                {/* Variant 2-3: Broken pillar top */}
                                {variant >= 2 && variant < 4 && (
                                  <>
                                    <polygon points={`-4,${-baseHeight * 0.2} -4,${baseHeight * 0.6} 4,${baseHeight * 0.6} 4,${-baseHeight * 0.35} 2,${-baseHeight * 0.3} 0,${-baseHeight * 0.45} -2,${-baseHeight * 0.25}`} fill={stoneColor} />
                                    <rect x={-5} y={baseHeight * 0.55} width={10} height={3} fill={stoneColor} opacity="0.9" />
                                  </>
                                )}
                                {/* Variant 4-5: Tilted pillar */}
                                {variant >= 4 && variant < 6 && (
                                  <>
                                    <polygon points={`-3,${-baseHeight * 0.3} -5,${baseHeight * 0.6} 3,${baseHeight * 0.6} 5,${-baseHeight * 0.4}`} fill={stoneColor} />
                                    <polygon points={`-3,${-baseHeight * 0.3} 0,${-baseHeight * 0.35} 5,${-baseHeight * 0.4} 2,${-baseHeight * 0.3}`} fill={stoneColor} opacity="0.7" />
                                  </>
                                )}
                                {/* Variant 6-7: Crumbled wall */}
                                {variant >= 6 && variant < 8 && (
                                  <>
                                    <rect x={-8} y={baseHeight * 0.2} width={16} height={baseHeight * 0.45} fill={stoneColor} />
                                    <rect x={-6} y={-baseHeight * 0.1} width={4} height={baseHeight * 0.35} fill={stoneColor} opacity="0.9" />
                                    <rect x={3} y={0} width={3} height={baseHeight * 0.25} fill={stoneColor} opacity="0.85" />
                                  </>
                                )}
                                {/* Variant 8-9: Archway remains */}
                                {variant >= 8 && variant < 10 && (
                                  <>
                                    <rect x={-6} y={-baseHeight * 0.3} width={4} height={baseHeight * 0.9} fill={stoneColor} />
                                    <rect x={2} y={-baseHeight * 0.2} width={4} height={baseHeight * 0.8} fill={stoneColor} />
                                    <rect x={-6} y={-baseHeight * 0.35} width={12} height={3} fill={stoneColor} opacity="0.8" />
                                  </>
                                )}
                                {/* Variant 10-11: Fallen statue base */}
                                {variant >= 10 && (
                                  <>
                                    <ellipse cx={0} cy={baseHeight * 0.4} rx={7} ry={4} fill={stoneColor} />
                                    <ellipse cx={0} cy={baseHeight * 0.2} rx={5} ry={3} fill={stoneColor} opacity="0.9" />
                                    <ellipse cx={-2} cy={0} rx={3} ry={2} fill={stoneColor} opacity="0.8" />
                                  </>
                                )}
                              </g>
                            );
                          }
                          
                          return null;
                        })()
                      }
                      
                      {/* ===== GRASS DECORATIONS (on "empty" grass/forest cells) ===== */}
                      {cell.revealed && (!cell.object || cell.object === 'none') && 
                        !cell.hasEncounter && !cell.hasLoot && !cell.isPortal && !isPlayer &&
                        (cell.terrain === 'grass' || cell.terrain === 'forest' || cell.terrain === 'swamp') && (() => {
                          const seed = Math.abs((cell.q * 7919 + cell.r * 104729) % 100);
                          // Only ~40% of empty grass cells get decorations
                          if (seed > 40) return null;
                          
                          const variant = seed % 12;
                          const offsetX = ((seed * 5) % 10) - 5;
                          const offsetY = ((seed * 11) % 8) - 4;
                          const scale = 0.7 + (seed % 40) / 100;
                          
                          return (
                            <g style={{ pointerEvents: 'none' }} transform={`translate(${offsetX}, ${offsetY}) scale(${scale})`}>
                              {/* Variant 0-1: Wildflowers cluster */}
                              {variant < 2 && (
                                <>
                                  <line x1={0} y1={3} x2={0} y2={-2} stroke="#3a7a4a" strokeWidth="0.8" />
                                  <circle cx={0} cy={-3} r={1.5} fill="#e879f9" />
                                  <line x1={-3} y1={4} x2={-3} y2={0} stroke="#4a8a5a" strokeWidth="0.7" />
                                  <circle cx={-3} cy={-1} r={1.2} fill="#fbbf24" />
                                  <line x1={3} y1={3.5} x2={3} y2={-1} stroke="#3a7a4a" strokeWidth="0.6" />
                                  <circle cx={3} cy={-2} r={1} fill="#f472b6" />
                                </>
                              )}
                              {/* Variant 2-3: Tall grass tuft */}
                              {variant >= 2 && variant < 4 && (
                                <>
                                  <path d="M 0 4 Q -1 0 -2 -4" stroke="#5a9a5a" strokeWidth="1" fill="none" />
                                  <path d="M 0 4 Q 0.5 1 1 -3" stroke="#4a8a4a" strokeWidth="1" fill="none" />
                                  <path d="M 0 4 Q 1 0 3 -2" stroke="#6aaa6a" strokeWidth="0.8" fill="none" />
                                  <path d="M 0 4 Q -0.5 1 -1 -2" stroke="#4a8a5a" strokeWidth="0.9" fill="none" />
                                </>
                              )}
                              {/* Variant 4-5: Mushroom cluster */}
                              {variant >= 4 && variant < 6 && (
                                <>
                                  <rect x={-0.5} y={0} width={1} height={3} fill="#d4c4a4" />
                                  <ellipse cx={0} cy={-0.5} rx={2.5} ry={1.5} fill="#b91c1c" />
                                  <circle cx={-1} cy={-0.5} r={0.5} fill="#fef3c7" />
                                  <circle cx={0.8} cy={-0.3} r={0.4} fill="#fef3c7" />
                                  <rect x={2.5} y={1} width={0.8} height={2} fill="#d4c4a4" />
                                  <ellipse cx={2.9} cy={0.5} rx={1.8} ry={1.2} fill="#92400e" />
                                </>
                              )}
                              {/* Variant 6-7: Small fern */}
                              {variant >= 6 && variant < 8 && (
                                <>
                                  <path d="M 0 4 L 0 -1" stroke="#2a6a3a" strokeWidth="1" />
                                  <path d="M 0 2 Q -2 1 -3 2" stroke="#3a7a4a" strokeWidth="0.8" fill="none" />
                                  <path d="M 0 2 Q 2 1 3 2" stroke="#3a7a4a" strokeWidth="0.8" fill="none" />
                                  <path d="M 0 0 Q -2 -1 -2.5 0" stroke="#4a8a5a" strokeWidth="0.7" fill="none" />
                                  <path d="M 0 0 Q 2 -1 2.5 0" stroke="#4a8a5a" strokeWidth="0.7" fill="none" />
                                  <path d="M 0 -1 Q -1 -2 -1.5 -1" stroke="#5a9a6a" strokeWidth="0.6" fill="none" />
                                  <path d="M 0 -1 Q 1 -2 1.5 -1" stroke="#5a9a6a" strokeWidth="0.6" fill="none" />
                                </>
                              )}
                              {/* Variant 8: Fallen log */}
                              {variant === 8 && (
                                <>
                                  <ellipse cx={0} cy={2} rx={8} ry={2} fill="#5d4037" />
                                  <ellipse cx={-7} cy={2} rx={2} ry={2} fill="#4a3428" />
                                  <ellipse cx={7} cy={2} rx={2} ry={2} fill="#4a3428" />
                                  <ellipse cx={-2} cy={1} rx={3} ry={1} fill="#6b5040" opacity="0.5" />
                                </>
                              )}
                              {/* Variant 9: Clover patch */}
                              {variant === 9 && (
                                <>
                                  <g transform="translate(-2, 1)">
                                    <circle cx={-1} cy={-1} r={1} fill="#3a8a4a" />
                                    <circle cx={1} cy={-1} r={1} fill="#3a8a4a" />
                                    <circle cx={0} cy={0.5} r={1} fill="#4a9a5a" />
                                  </g>
                                  <g transform="translate(2, -1)">
                                    <circle cx={-0.8} cy={-0.8} r={0.8} fill="#4a9a5a" />
                                    <circle cx={0.8} cy={-0.8} r={0.8} fill="#4a9a5a" />
                                    <circle cx={0} cy={0.4} r={0.8} fill="#5aaa6a" />
                                  </g>
                                </>
                              )}
                              {/* Variant 10: Dandelions */}
                              {variant === 10 && (
                                <>
                                  <line x1={0} y1={4} x2={0} y2={-1} stroke="#4a7a4a" strokeWidth="0.8" />
                                  <circle cx={0} cy={-2} r={2} fill="#fef3c7" opacity="0.9" />
                                  <line x1={-4} y1={3} x2={-4} y2={0} stroke="#5a8a5a" strokeWidth="0.7" />
                                  <circle cx={-4} cy={-1} r={1.5} fill="#fbbf24" />
                                  <line x1={3} y1={4} x2={3} y2={1} stroke="#4a7a4a" strokeWidth="0.6" />
                                  <circle cx={3} cy={0} r={1.8} fill="#fef3c7" opacity="0.8" />
                                </>
                              )}
                              {/* Variant 11: Stone pebbles */}
                              {variant === 11 && (
                                <>
                                  <ellipse cx={-2} cy={2} rx={2} ry={1.2} fill="#7a7a7a" />
                                  <ellipse cx={1} cy={1} rx={1.5} ry={1} fill="#8a8a8a" />
                                  <ellipse cx={3} cy={2.5} rx={1.2} ry={0.8} fill="#6a6a6a" />
                                  <ellipse cx={-1} cy={0} rx={1} ry={0.6} fill="#9a9a9a" opacity="0.8" />
                                </>
                              )}
                            </g>
                          );
                        })()
                      }
                      
                      {cell.revealed && cell.hasEncounter && (
                        <g filter="url(#glow-green)">
                          <circle cx="0" cy="0" r="8" fill="#ef4444" />
                          <Skull className="w-4 h-4" x="-8" y="-8" color="white" />
                        </g>
                      )}
                      
                      {cell.revealed && cell.hasLoot && !cell.hasEncounter && (
                        <g>
                          <circle cx="0" cy="0" r="6" fill="#fbbf24" />
                          <Star className="w-3 h-3" x="-6" y="-6" color="white" />
                        </g>
                      )}
                      
                      {cell.revealed && cell.isPortal && (
                        <g filter="url(#glow-green)">
                          <circle cx="0" cy="0" r="10" fill="#a855f7" opacity="0.8" />
                          <circle cx="0" cy="0" r="5" fill="#e879f9" />
                        </g>
                      )}
                      
                      {isPlayer && (
                        <g>
                          <image
                            href={character.portraitUrl || ''}
                            x="-14"
                            y="-19"
                            width="28"
                            height="28"
                            preserveAspectRatio="xMidYMid slice"
                            clipPath="circle(14px at 14px 14px)"
                          />
                          <circle cx="0" cy="-5" r="14" fill="none" stroke="#16a34a" strokeWidth="2" />
                        </g>
                      )}
                      
                      {combatState && (() => {
                        const enemy = combatState.enemies.find(e => 
                          e.isActive && e.position.q === cell.q && e.position.r === cell.r
                        );
                        if (!enemy) return null;
                        
                        const hpPercent = enemy.currentHp / enemy.maxHp;
                        const hpColor = hpPercent > 0.5 ? '#22c55e' : hpPercent > 0.25 ? '#eab308' : '#ef4444';
                        
                        return (
                          <g 
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedEnemy(enemy);
                            }}
                            style={{ cursor: 'pointer' }}
                          >
                            <circle cx="0" cy="-5" r="14" fill="#ef4444" stroke="#dc2626" strokeWidth="2" />
                            <text 
                              x="0" 
                              y="-1" 
                              textAnchor="middle" 
                              fill="white" 
                              fontSize="10" 
                              fontWeight="bold"
                            >
                              {enemy.name.substring(0, 2)}
                            </text>
                            <rect x="-12" y="8" width="24" height="4" fill="#1a1a1a" rx="1" />
                            <rect x="-11" y="9" width={22 * hpPercent} height="2" fill={hpColor} rx="0.5" />
                            {selectedEnemy?.id === enemy.id && (
                              <circle cx="0" cy="-5" r="18" fill="none" stroke="#fbbf24" strokeWidth="2" strokeDasharray="4 2" />
                            )}
                          </g>
                        );
                      })()}
                    </g>
                  );
                })}
              </g>
            </svg>
            
            {(() => {
              const portal = mapState.cells.find(c => c.isPortal);
              if (!portal) return null;
              
              const playerPos = hexToPixel(mapState.playerPosition.q, mapState.playerPosition.r, 1);
              const portalPos = hexToPixel(portal.q, portal.r, 1);
              const angle = Math.atan2(portalPos.y - playerPos.y, portalPos.x - playerPos.x) * (180 / Math.PI) + 90;
              
              return (
                <div className="absolute top-4 right-4 w-20 h-20 bg-stone-900/80 rounded-full p-2 border-2 border-amber-700">
                  <div 
                    className="w-full h-full relative"
                    style={{ transform: `rotate(${angle}deg)` }}
                  >
                    <img src={compassIcon} alt="Compass" className="w-full h-full object-contain" />
                    <div className="absolute top-1 left-1/2 transform -translate-x-1/2 w-0 h-0 border-l-4 border-r-4 border-b-8 border-l-transparent border-r-transparent border-b-purple-500" />
                  </div>
                  <div className="absolute bottom-0 left-1/2 transform -translate-x-1/2 text-xs text-purple-300 whitespace-nowrap">
                    Portal
                  </div>
                </div>
              );
            })()}
          </div>
          
          <div className="w-72 bg-black/80 border-l border-amber-900/50 p-4 flex flex-col gap-4">
            <Card className="bg-amber-950/60 border-amber-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-amber-100 text-sm flex items-center gap-2">
                  <Users className="w-4 h-4" />
                  {character.name}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {(() => {
                  const charMaxHp = calculateMaxHP(character);
                  const charCurrentHp = combatState?.playerCurrentHp ?? expedition.hp ?? charMaxHp;
                  const charAC = calculateAC(character);
                  const dexMod = getAbilityMod(character.dex || 10);
                  return (
                    <>
                      <div className="flex items-center gap-2">
                        <div className="flex-1">
                          <div className="text-xs text-red-400/70 mb-1 flex items-center gap-1">
                            <Heart className="w-3 h-3" /> HP
                          </div>
                          <Progress 
                            value={(charCurrentHp / charMaxHp) * 100} 
                            className="h-3 bg-stone-800"
                          />
                        </div>
                        <span className="text-red-300 text-sm font-mono font-bold">
                          {charCurrentHp}/{charMaxHp}
                        </span>
                      </div>
                      
                      <div className="grid grid-cols-3 gap-2 text-center text-xs">
                        <div className="bg-stone-800/50 rounded p-1">
                          <div className="text-stone-400">AC</div>
                          <div className="text-amber-200 font-bold">{charAC}</div>
                        </div>
                        <div className="bg-stone-800/50 rounded p-1">
                          <div className="text-stone-400">Speed</div>
                          <div className="text-amber-200 font-bold">30ft</div>
                        </div>
                        <div className="bg-stone-800/50 rounded p-1">
                          <div className="text-stone-400">Init</div>
                          <div className="text-amber-200 font-bold">{dexMod >= 0 ? `+${dexMod}` : dexMod}</div>
                        </div>
                      </div>
                    </>
                  );
                })()}
                
                {character.class === "Fighter" && (
                  <div className="bg-red-950/30 rounded p-2 border border-red-900/50">
                    <div className="text-xs text-red-300/70">Second Wind</div>
                    <div className="text-sm text-red-200">1/Short Rest</div>
                  </div>
                )}
                {character.class === "Rogue" && (
                  <div className="bg-yellow-950/30 rounded p-2 border border-yellow-900/50">
                    <div className="text-xs text-yellow-300/70">Sneak Attack</div>
                    <div className="text-sm text-yellow-200">+{Math.ceil(character.level / 2)}d6</div>
                  </div>
                )}
                {(character.class === "Wizard" || character.class === "Sorcerer" || character.class === "Cleric") && (
                  <div className="bg-purple-950/30 rounded p-2 border border-purple-900/50">
                    <div className="text-xs text-purple-300/70">Spell Slots</div>
                    <div className="flex gap-1 mt-1">
                      {Array.from({ length: Math.min(character.level + 1, 4) }).map((_, i) => (
                        <div key={i} className="w-4 h-4 rounded-full bg-purple-600 border border-purple-400" />
                      ))}
                    </div>
                  </div>
                )}
                {character.class === "Barbarian" && (
                  <div className="bg-orange-950/30 rounded p-2 border border-orange-900/50">
                    <div className="text-xs text-orange-300/70">Rage</div>
                    <div className="text-sm text-orange-200">{Math.max(2, Math.ceil(character.level / 4) + 1)}/Long Rest</div>
                  </div>
                )}
              </CardContent>
            </Card>
            
            {isInCombat && combatState && (
              <>
                <Card className="bg-red-950/60 border-red-800">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-red-100 text-sm flex items-center gap-2">
                      <Swords className="w-4 h-4" />
                      Initiative Order
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1">
                    {combatState.turnOrder.map((turn, idx) => {
                      const isCurrent = idx === combatState.currentTurnIndex;
                      const enemy = combatState.enemies.find(e => e.id === turn.id);
                      const isDefeated = enemy && !enemy.isActive;
                      
                      return (
                        <div 
                          key={turn.id}
                          className={`flex items-center justify-between px-2 py-1 rounded text-xs ${
                            isCurrent ? 'bg-red-800/50 border border-red-600' : 
                            isDefeated ? 'opacity-40 line-through' : 'bg-stone-800/30'
                          }`}
                        >
                          <span className={turn.type === 'player' ? 'text-green-400' : 'text-red-400'}>
                            {turn.type === 'player' ? character.name : enemy?.name || 'Unknown'}
                          </span>
                          <span className="text-stone-400">{turn.initiative}</span>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
                
              </>
            )}
            
            {activeCharacterQuest && activeQuest && !isInCombat && (
              <Card className="bg-amber-950/60 border-amber-800">
                <CardHeader className="pb-2">
                  <CardTitle className="text-amber-100 text-sm flex items-center gap-2">
                    <Scroll className="w-4 h-4" />
                    Objectives
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {activeCharacterQuest.objectives.map((obj, idx) => (
                    <div key={idx} className="flex items-center gap-2 text-xs">
                      <div className={`w-2 h-2 rounded-full ${obj.current >= obj.count ? 'bg-green-500' : 'bg-amber-600'}`} />
                      <span className="text-amber-200 flex-1">{obj.target}</span>
                      <span className="text-amber-400">{obj.current}/{obj.count}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
            
            {hoveredHex && hoveredHex.revealed && (
              <Card className="bg-stone-900/80 border-stone-700">
                <CardHeader className="pb-1">
                  <CardTitle className="text-stone-300 text-xs uppercase tracking-wide">
                    Tile Info
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-stone-400 space-y-1">
                  <div>Terrain: <span className="text-stone-200 capitalize">{hoveredHex.terrain}</span></div>
                  {hoveredHex.hasEncounter && <div className="text-red-400">Encounter nearby!</div>}
                  {hoveredHex.hasLoot && <div className="text-yellow-400">Treasure here!</div>}
                  {hoveredHex.isPortal && <div className="text-purple-400">Portal to next zone</div>}
                </CardContent>
              </Card>
            )}
            
            {/* Dice Roll Feed */}
            <Card className="bg-stone-900/80 border-stone-700 mt-auto">
              <CardHeader className="pb-1">
                <CardTitle className="text-stone-300 text-xs uppercase tracking-wide flex items-center gap-2">
                  <Dice6 className="w-3 h-3" />
                  Dice Rolls
                </CardTitle>
              </CardHeader>
              <CardContent className="py-1">
                <DiceRollFeedWithState rolls={diceRolls} maxVisible={4} />
              </CardContent>
            </Card>
          </div>
        </div>
        
        {/* Activity Log - Bottom Left (offset for party panel) */}
        <div className="absolute bottom-28 left-60 z-30 w-80">
          <CombatLogPanel entries={activityLog} maxVisible={5} />
        </div>
        
        {/* Quick Slot Action Bar */}
        <div className="h-24 bg-black/90 border-t border-amber-900/50 p-3 flex items-center justify-center">
          <QuickSlotBar
            character={character}
            isInCombat={isInCombat}
            isPlayerTurn={isInCombat && isPlayerTurn}
            actionUsed={combatState?.playerActionUsed || false}
            bonusUsed={combatState?.playerBonusUsed || false}
            hasTarget={!!selectedEnemy}
            onExecuteAction={handleQuickSlotAction}
            onEndTurn={endPlayerTurnGlobal}
            onInteract={handleInteract}
            interactableName={targetedInteractable ? (
              targetedInteractable.type === 'chest' ? 'Chest' :
              targetedInteractable.type === 'portal' ? 'Portal' :
              targetedInteractable.type === 'door' ? 'Door' : null
            ) : null}
          />
        </div>
        
        <Dialog open={showPortalDialog} onOpenChange={setShowPortalDialog}>
          <DialogContent className="bg-gradient-to-b from-purple-950 to-stone-950 border-purple-700 max-w-md">
            <DialogHeader>
              <DialogTitle className="text-purple-100 text-xl flex items-center gap-2" style={{ fontFamily: "Cinzel, serif" }}>
                <MapPin className="w-5 h-5 text-purple-400" />
                Portal Discovered
              </DialogTitle>
              <DialogDescription className="text-purple-200/70">
                A shimmering portal pulses with arcane energy before you...
              </DialogDescription>
            </DialogHeader>
            
            {pendingZoneTransition && activeQuest && (
              <div className="mt-4 space-y-4">
                <div className="p-4 bg-purple-900/30 rounded-lg border border-purple-700/50">
                  <div className="text-sm text-purple-300/70 mb-1">Destination</div>
                  <div className="text-lg text-purple-100 font-semibold">{pendingZoneTransition.zoneName}</div>
                  <div className="text-sm text-purple-300/70 mt-1">
                    Zone {pendingZoneTransition.zoneIndex + 1} of {activeQuest.zones.length}
                  </div>
                </div>
                
                <div className="text-sm text-purple-200/70 text-center">
                  Entering this zone will generate new terrain. Are you ready to proceed?
                </div>
              </div>
            )}
            
            <DialogFooter className="gap-2">
              <Button 
                variant="outline" 
                className="border-purple-700 text-purple-300"
                onClick={() => {
                  setShowPortalDialog(false);
                  setPendingZoneTransition(null);
                }}
              >
                Stay Here
              </Button>
              <Button 
                className="bg-purple-600 hover:bg-purple-500 text-white"
                onClick={handleZoneTransition}
                data-testid="button-enter-portal"
              >
                <MapPin className="w-4 h-4 mr-2" />
                Enter Portal
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        
        {/* Loot Dialog */}
        <LootDialog
          open={showLootDialog}
          onOpenChange={(open) => {
            setShowLootDialog(open);
            if (!open) setCurrentLoot([]);
          }}
          loot={currentLoot}
          onCollect={collectLoot}
        />
        
        {/* Victory Rewards Dialog - Cannot be dismissed without claiming */}
        <Dialog open={!!victoryRewards} onOpenChange={() => {}}>
          <DialogContent className="bg-gradient-to-b from-amber-950 to-stone-950 border-amber-700 max-w-md">
            <DialogHeader>
              <DialogTitle className="text-amber-100 text-2xl flex items-center gap-2" style={{ fontFamily: "Cinzel, serif" }}>
                <Sword className="w-6 h-6 text-yellow-400" />
                Victory!
              </DialogTitle>
              <DialogDescription className="text-amber-200/70">
                You have defeated {victoryRewards?.defeatedEnemies.length === 1 
                  ? victoryRewards?.defeatedEnemies[0] 
                  : `${victoryRewards?.defeatedEnemies.length} enemies`}!
              </DialogDescription>
            </DialogHeader>
            
            <div className="mt-4 space-y-3">
              {/* XP Reward with Breakdown */}
              <div className="p-3 rounded-lg bg-purple-900/30 border border-purple-700/50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-purple-400" />
                    <span className="text-purple-200 font-medium">Experience Points</span>
                  </div>
                  <div className="text-xl font-bold text-purple-300">+{victoryRewards?.xp} XP</div>
                </div>
                {victoryRewards?.xpBreakdown && victoryRewards.xpBreakdown.monsterXp.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-purple-700/30 text-xs text-purple-300/70 space-y-1">
                    {victoryRewards.xpBreakdown.monsterXp.map((m, idx) => (
                      <div key={idx} className="flex justify-between">
                        <span>{m.name}</span>
                        <span>{m.xp} XP</span>
                      </div>
                    ))}
                    <div className="flex justify-between pt-1 border-t border-purple-700/20 font-medium text-purple-200/80">
                      <span>Total</span>
                      <span>{victoryRewards.xpBreakdown.totalXp} XP</span>
                    </div>
                    {victoryRewards.xpBreakdown.partySize > 1 && (
                      <div className="flex justify-between text-purple-200/60 italic">
                        <span>Split among {victoryRewards.xpBreakdown.partySize} party members</span>
                        <span>{victoryRewards.xpBreakdown.xpPerMember} XP each</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
              
              {/* Gold Reward - only show if gold > 0 */}
              {(victoryRewards?.gold ?? 0) > 0 && (
                <div className="p-3 rounded-lg bg-yellow-900/30 border border-yellow-700/50 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Coins className="w-5 h-5 text-yellow-400" />
                    <span className="text-yellow-200 font-medium">Gold</span>
                  </div>
                  <div className="text-xl font-bold text-yellow-300">+{victoryRewards?.gold} gp</div>
                </div>
              )}
              
              {/* Creature Components - pelts, fangs, essences, etc. */}
              {victoryRewards?.components && victoryRewards.components.length > 0 && (
                <div className="space-y-2">
                  <div className="text-amber-200/70 text-sm font-medium flex items-center gap-2">
                    <Skull className="w-4 h-4" />
                    Harvested Components:
                  </div>
                  {victoryRewards.components.map((component, idx) => (
                    <div 
                      key={idx}
                      className={`p-2 rounded-lg border flex items-center gap-2 ${
                        component.rarity === 'rare' ? 'bg-orange-900/30 border-orange-700/50' :
                        component.rarity === 'uncommon' ? 'bg-amber-900/30 border-amber-700/50' :
                        'bg-stone-800/50 border-stone-600/50'
                      }`}
                    >
                      <div className={`w-4 h-4 rounded-full ${
                        component.rarity === 'rare' ? 'bg-orange-500' :
                        component.rarity === 'uncommon' ? 'bg-amber-500' :
                        'bg-stone-500'
                      }`} />
                      <div className="flex-1">
                        <span className={`font-medium ${
                          component.rarity === 'rare' ? 'text-orange-200' :
                          component.rarity === 'uncommon' ? 'text-amber-200' :
                          'text-stone-200'
                        }`}>
                          {component.name}
                        </span>
                        <p className="text-xs text-stone-400">{component.description}</p>
                      </div>
                      <span className="text-xs text-yellow-400 font-medium">{component.value} gp</span>
                    </div>
                  ))}
                </div>
              )}
              
              {/* Loot Items - magic items, equipment */}
              {victoryRewards?.items && victoryRewards.items.length > 0 && (
                <div className="space-y-2">
                  <div className="text-amber-200/70 text-sm font-medium flex items-center gap-2">
                    <Gift className="w-4 h-4" />
                    Loot Found:
                  </div>
                  {victoryRewards.items.map((item, idx) => (
                    <div 
                      key={idx}
                      className={`p-2 rounded-lg border flex items-center gap-2 ${
                        item.rarity === 'legendary' ? 'bg-amber-900/40 border-amber-500/70' :
                        item.rarity === 'very-rare' ? 'bg-purple-900/40 border-purple-600/60' :
                        item.rarity === 'rare' ? 'bg-blue-900/30 border-blue-700/50' :
                        item.rarity === 'uncommon' ? 'bg-green-900/30 border-green-700/50' :
                        'bg-stone-800/50 border-stone-700/50'
                      }`}
                    >
                      <Gift className={`w-4 h-4 ${
                        item.rarity === 'legendary' ? 'text-amber-400' :
                        item.rarity === 'very-rare' ? 'text-purple-400' :
                        item.rarity === 'rare' ? 'text-blue-400' :
                        item.rarity === 'uncommon' ? 'text-green-400' :
                        'text-stone-400'
                      }`} />
                      <div className="flex-1">
                        <span className={`font-medium ${
                          item.rarity === 'legendary' ? 'text-amber-200' :
                          item.rarity === 'very-rare' ? 'text-purple-200' :
                          item.rarity === 'rare' ? 'text-blue-200' :
                          item.rarity === 'uncommon' ? 'text-green-200' :
                          'text-stone-200'
                        }`}>
                          {item.name}
                        </span>
                        {item.description && (
                          <p className="text-xs text-stone-400">{item.description}</p>
                        )}
                      </div>
                      <span className="text-xs text-stone-400 capitalize">({item.rarity})</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            
            <DialogFooter className="mt-4">
              <Button 
                className="w-full bg-amber-600 hover:bg-amber-500 text-white font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={isClaimingRewards}
                onClick={async () => {
                  if (!victoryRewards || !character || !session || isClaimingRewards) return;
                  setIsClaimingRewards(true);
                  
                  try {
                    // Add XP to character
                    const newXp = (character.experience || 0) + victoryRewards.xp;
                    
                    // Add gold to session
                    const newGold = (session.gold || 0) + victoryRewards.gold;
                    
                    // Add items and components to inventory - preserve full SRD data
                    const currentInventory = Array.isArray(character.inventory) ? character.inventory : [];
                    const newItems = victoryRewards.items.map(item => ({
                      id: `loot_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                      name: item.name,
                      type: item.category || 'loot',
                      quantity: 1,
                      rarity: item.rarity,
                      value: item.value,
                      description: item.description,
                      // Preserve full SRD item data
                      damage: item.damage,
                      damageType: item.damageType,
                      properties: item.properties,
                      acBase: item.acBase,
                      acBonus: item.acBonus,
                      acDexBonus: item.acDexBonus,
                      maxDexBonus: item.maxDexBonus,
                      armorType: item.armorType,
                      weight: item.weight,
                      magical: item.magical,
                    }));
                    const newComponents = (victoryRewards.components || []).map(comp => ({
                      id: `comp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                      name: comp.name,
                      type: 'component',
                      quantity: 1,
                      rarity: comp.rarity,
                      value: comp.value,
                      description: comp.description,
                    }));
                    const updatedInventory = [...currentInventory, ...newItems, ...newComponents];
                    
                    // Update character with XP and inventory
                    const charRes = await fetch(`/api/characters/${character.id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      credentials: 'include',
                      body: JSON.stringify({ 
                        experience: newXp,
                        inventory: updatedInventory,
                      })
                    });
                    if (!charRes.ok) {
                      throw new Error('Failed to save character data');
                    }
                    
                    // Update session with gold
                    const goldRes = await fetch(`/api/threshold/${id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      credentials: 'include',
                      body: JSON.stringify({ gold: newGold })
                    });
                    if (!goldRes.ok) {
                      throw new Error('Failed to save gold');
                    }
                    
                    // Update quest progress for collect objectives (silently ignore items that don't match quest objectives)
                    if (activeCharacterQuest) {
                      const allLoot = [...newItems, ...newComponents];
                      const collectPromises = allLoot.map(item =>
                        questProgressMutation.mutateAsync({
                          questId: activeCharacterQuest.questId,
                          objectiveTarget: item.name,
                          amount: item.quantity || 1,
                        }).catch(() => {
                          // Silently ignore - item doesn't match any quest objective
                        })
                      );
                      if (collectPromises.length > 0) {
                        await Promise.allSettled(collectPromises);
                      }
                    }
                    
                    // Force real-time refresh AFTER quest updates
                    await queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
                    await queryClient.invalidateQueries({ queryKey: ["/api/characters", id] });
                    await refetch();
                    
                    const componentCount = victoryRewards.components?.length || 0;
                    const itemCount = victoryRewards.items.length;
                    const lootDesc = itemCount > 0 && componentCount > 0 
                      ? `, ${itemCount} items, ${componentCount} components`
                      : itemCount > 0 ? `, ${itemCount} items` 
                      : componentCount > 0 ? `, ${componentCount} components` 
                      : '';
                    toast({
                      title: "Rewards Claimed!",
                      description: `+${victoryRewards.xp} XP${victoryRewards.gold > 0 ? `, +${victoryRewards.gold} gold` : ''}${lootDesc}`,
                    });
                    
                    setVictoryRewards(null);
                    setIsClaimingRewards(false);
                  } catch (err) {
                    console.error('Failed to claim rewards:', err);
                    setIsClaimingRewards(false);
                    // Refetch anyway to show any partial progress
                    await queryClient.invalidateQueries({ queryKey: ["threshold-session", id] });
                    await queryClient.invalidateQueries({ queryKey: ["/api/characters", id] });
                    toast({
                      title: "Error",
                      description: "Failed to save rewards. Please try again.",
                      variant: "destructive",
                    });
                  }
                }}
                data-testid="button-claim-rewards"
              >
                <Coins className="w-4 h-4 mr-2" />
                {isClaimingRewards ? "Claiming..." : "Claim Rewards"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        
        {/* Party Defeat Dialog */}
        <DefeatDialog
          open={showDefeatDialog}
          onReturnToInn={() => {
            setShowDefeatDialog(false);
            setCombatState(null);
            setSelectedEnemy(null);
            setGameMode("inn");
            setMapState(null);
            setMovementRange(new Set());
          }}
        />
      </div>
    );
  }

  if (gameMode === "combat" && mapState && combatState) {
    const mapCenter = { x: 400, y: 350 };
    const currentTurn = combatState.turnOrder[combatState.currentTurnIndex];
    const isPlayerTurn = currentTurn?.type === "player";
    const raceSpeed = getRaceSpeed(character.race || 'Human');
    const speedInHexes = Math.floor(raceSpeed / 5);
    const remainingMovement = speedInHexes - combatState.playerMovementUsed;
    const playerCombatPos = combatState.playerCombatPosition || mapState.playerPosition;
    
    const combatMovementRange = new Set<string>();
    if (isPlayerTurn && remainingMovement > 0) {
      const visited = new Map<string, number>();
      const queue: Array<{ q: number; r: number; cost: number }> = [{ ...playerCombatPos, cost: 0 }];
      visited.set(`${playerCombatPos.q},${playerCombatPos.r}`, 0);
      
      while (queue.length > 0) {
        const current = queue.shift()!;
        const neighbors = getNeighbors(current.q, current.r);
        
        for (const neighbor of neighbors) {
          const key = `${neighbor.q},${neighbor.r}`;
          const newCost = current.cost + 1;
          
          if (newCost <= remainingMovement && (!visited.has(key) || visited.get(key)! > newCost)) {
            const cell = mapState.cells.find(c => c.q === neighbor.q && c.r === neighbor.r);
            const hasEnemy = combatState.enemies.some(e => e.isActive && e.position.q === neighbor.q && e.position.r === neighbor.r);
            
            if (cell && cell.revealed && !hasEnemy) {
              visited.set(key, newCost);
              combatMovementRange.add(key);
              queue.push({ q: neighbor.q, r: neighbor.r, cost: newCost });
            }
          }
        }
      }
    }
    
    const handleCombatHexClick = (cell: HexCell) => {
      const key = `${cell.q},${cell.r}`;
      const enemy = combatState.enemies.find(e => e.isActive && e.position.q === cell.q && e.position.r === cell.r);
      
      if (enemy && isPlayerTurn) {
        setSelectedEnemy(enemy);
        return;
      }
      
      if (combatMovementRange.has(key) && isPlayerTurn) {
        const distance = getHexDistance(playerCombatPos, { q: cell.q, r: cell.r });
        setCombatState(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            playerCombatPosition: { q: cell.q, r: cell.r },
            playerMovementUsed: prev.playerMovementUsed + distance
          };
        });
        setMapState(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            playerPosition: { q: cell.q, r: cell.r }
          };
        });
        addActivityLog(`${character.name} moves ${distance * 5}ft.`, 'combat');
      }
    };
    
    const attackEnemy = (enemy: CombatEnemy) => {
      if (combatState.playerActionUsed || !isPlayerTurn) return;
      
      // Get equipped weapon from character inventory
      const equippedWeapon = resolveWeapon(character);
    const weaponDesc = equippedWeapon?.description?.toLowerCase() || "";
      const weaponName = equippedWeapon?.name?.toLowerCase() || "";
      const isRanged = weaponDesc.includes("ammunition") || weaponDesc.includes("ranged") || 
        weaponName.includes("bow") || weaponName.includes("crossbow") || weaponName.includes("dart") || 
        weaponName.includes("sling");
      
      // Use proper combat stat calculations from character sheet
      const weaponItem = equippedWeapon as unknown as EquipmentItem | null;
      const attackBonus = calculateAttackBonus(character, weaponItem, isRanged);
      const damageBonus = calculateDamageBonus(character, weaponItem, isRanged);
      const weaponDamage = getWeaponDamage(weaponItem, character);
      
      const playerPos = combatState.playerCombatPosition || { q: 0, r: 0 };
      const companionPositions = (combatState.companions || [])
        .filter(c => c.isActive && !c.isUnconscious)
        .map(c => ({ position: c.position, isActive: true }));
      const hasFlanking = !isRanged && checkFlankingForPlayer(playerPos, enemy.position, companionPositions, playerPos);
      const enemyHasDodged = false;
      
      const attackRollResult = rollD20WithAdvantage(hasFlanking, enemyHasDodged, hasFlanking ? 'flanking' : undefined, undefined);
      const attackRoll = attackRollResult.roll;
      const totalAttack = attackRoll + attackBonus;
      
      let logEntry = attackRollResult.logPrefix ? `${character.name} ${attackRollResult.logPrefix}` : '';
      let updatedEnemies = combatState.enemies;
      const isCrit = attackRollResult.isCritical;
      
      if (isCrit || (!attackRollResult.isCriticalFail && totalAttack >= enemy.ac)) {
        const damage = rollWeaponDamage(weaponDamage, damageBonus, isCrit, rollDice);
        
        updatedEnemies = combatState.enemies.map(e => {
          if (e.id === enemy.id) {
            const newHp = Math.max(0, e.currentHp - damage);
            if (e.isBoss && bossPhaseControllerRef.current) {
              bossPhaseControllerRef.current.updateBossHP(newHp, e.maxHp);
            }
            return { ...e, currentHp: newHp, isActive: newHp > 0 };
          }
          return e;
        });
        
        logEntry += attackRoll === 20
          ? `CRITICAL! ${character.name} hits ${enemy.name} for ${damage} damage!`
          : `${character.name} hits ${enemy.name} (${totalAttack} vs AC ${enemy.ac}) for ${damage} damage!`;
          
        const defeatedEnemy = updatedEnemies.find(e => e.id === enemy.id);
        if (defeatedEnemy && !defeatedEnemy.isActive) {
          logEntry += ` ${enemy.name} is defeated!`;
        }
      } else {
        logEntry += `${character.name} misses ${enemy.name} (${totalAttack} vs AC ${enemy.ac})`;
      }
      
      setCombatState({
        ...combatState,
        enemies: updatedEnemies,
        combatLog: [...combatState.combatLog, logEntry],
        playerActionUsed: true,
      });
      setSelectedEnemy(null);
      
      const livingEnemies = updatedEnemies.filter(e => e.isActive);
      if (livingEnemies.length === 0) {
        setTimeout(() => endCombatGlobal(true, updatedEnemies), 500);
      }
    };
    
    const animateTurnProgress = async (
      actor: { name: string; type: 'enemy' | 'companion' | 'player'; portraitUrl?: string },
      actionMessage: string,
      durationMs: number = 1500
    ): Promise<void> => {
      return new Promise((resolve) => {
        const startTime = Date.now();
        const updateProgress = () => {
          const elapsed = Date.now() - startTime;
          const progress = Math.min(100, (elapsed / durationMs) * 100);
          
          setTurnProgressState({
            isVisible: true,
            currentActor: actor,
            actionMessage,
            progress,
          });
          
          if (progress < 100) {
            requestAnimationFrame(updateProgress);
          } else {
            resolve();
          }
        };
        updateProgress();
      });
    };
    
    const hideTurnProgress = () => {
      setTurnProgressState({
        isVisible: false,
        currentActor: null,
        actionMessage: '',
        progress: 0,
      });
    };
    
    const endPlayerTurn = async () => {
      if (!isPlayerTurn) return;
      
      const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
      const logs: string[] = [];
      let totalDamage = 0;
      let updatedEnemies = [...combatState.enemies];
      let updatedCompanions = [...(combatState.companions || [])];
      let currentPlayerHp = combatState.playerCurrentHp;
      const playerAc = calculatePlayerAC();
      const playerPos = combatState.playerCombatPosition || { q: 0, r: 0 };
      
      // Use the initiative system for proper turn order
      let currentInitState = combatState.initiativeState;
      if (!currentInitState) {
        // Fallback: create initiative state from existing turn order
        const dexMod = character ? getAbilityMod(character.dex) : 0;
        currentInitState = createInitiativeState(
          dexMod,
          playerPos,
          combatState.playerCurrentHp,
          combatState.playerMaxHp,
          combatState.enemies.map(e => ({
            id: e.id,
            name: e.name,
            dexMod: 0,
            position: e.position,
            currentHp: e.currentHp,
            maxHp: e.maxHp
          })),
          updatedCompanions.map(c => ({
            id: c.id,
            name: c.name,
            dexMod: Math.floor((c.abilityScores.dex - 10) / 2),
            position: c.position,
            currentHp: c.currentHp,
            maxHp: c.maxHp
          }))
        );
      }
      
      // Check for boss legendary actions (happens at end of any turn)
      const boss = updatedEnemies.find(e => e.isBoss && e.isActive);
      if (boss && (boss.legendaryActionsRemaining || 0) > 0) {
        const availableActions = boss.legendaryAttacks?.filter(la => la.cost <= (boss.legendaryActionsRemaining || 0)) || [];
        if (availableActions.length > 0) {
          const chosenAction = availableActions[Math.floor(Math.random() * availableActions.length)];
          
          await animateTurnProgress(
            { name: boss.name, type: 'enemy', portraitUrl: boss.portraitUrl || boss.image },
            `Using ${chosenAction.name}...`,
            1200
          );
          
          logs.push(`LEGENDARY ACTION: ${boss.name} uses ${chosenAction.name}!`);
          
          if (chosenAction.damage !== "0") {
            const otherEnemyPositions = updatedEnemies
              .filter(e => e.id !== boss.id && e.isActive)
              .map(e => ({ position: e.position, isActive: true }));
            const hasFlanking = checkFlanking(boss.position, playerPos, otherEnemyPositions);
            
            let attackRoll: number;
            if (hasFlanking) {
              const roll1 = Math.floor(Math.random() * 20) + 1;
              const roll2 = Math.floor(Math.random() * 20) + 1;
              attackRoll = Math.max(roll1, roll2);
              logs.push(`${boss.name} gains advantage from flanking!`);
            } else {
              attackRoll = Math.floor(Math.random() * 20) + 1;
            }
            const totalAttack = attackRoll + chosenAction.toHit;
            
            if (attackRoll === 20 || totalAttack >= playerAc) {
              const damage = rollDice(chosenAction.damage);
              const finalDamage = attackRoll === 20 ? damage * 2 : damage;
              totalDamage += finalDamage;
              logs.push(attackRoll === 20 
                ? `CRITICAL! ${chosenAction.name} hits for ${finalDamage}!`
                : `${chosenAction.name} hits for ${finalDamage}!`);
            } else {
              logs.push(`${chosenAction.name} misses!`);
            }
          } else {
            logs.push(chosenAction.description);
          }
          
          updatedEnemies = updatedEnemies.map(e => 
            e.id === boss.id 
              ? { ...e, legendaryActionsRemaining: (e.legendaryActionsRemaining || 0) - chosenAction.cost }
              : e
          );
        }
      }
      
      // Advance from player's turn to next combatant
      currentInitState = advanceTurn(currentInitState);
      let newTurnIndex = currentInitState.currentIndex;
      
      // Process each combatant in initiative order until back to player
      while (!currentInitState.isPlayerTurn) {
        const currentCombatant = getCurrentCombatant(currentInitState);
        if (!currentCombatant) break;
        
        // Check if combat is over
        const combatStatus = isCombatOver(currentInitState);
        if (combatStatus.over) break;
        
        if (currentCombatant.type === 'companion') {
          const companion = updatedCompanions.find(c => c.id === currentCombatant.id && c.isActive);
          if (companion && !companion.isUnconscious) {
            // Delay before showing turn to create visual separation
            await delay(800);
            
            logs.push(`--- ${companion.name}'s Turn (Initiative ${currentCombatant.initiative}) ---`);
            
            // Show TurnProgressWheel with full animation time
            await animateTurnProgress(
              { name: companion.name, type: 'companion', portraitUrl: companion.portrait },
              `${companion.name}'s turn (Initiative ${currentCombatant.initiative})`,
              800
            );
            
            const turnResult = executeCompanionTurn(
              companion,
              updatedEnemies,
              updatedCompanions,
              playerPos,
              currentPlayerHp,
              combatState.playerMaxHp,
              combatState.playerIsUnconscious
            );
            
            const actionLog = turnResult.logs[0] || 'Acting...';
            const actionType = actionLog.includes('heals') ? 'Casting Healing Word...' :
                              actionLog.includes('attacks') || actionLog.includes('hits') ? 'Attacking...' :
                              actionLog.includes('moves') ? 'Moving...' : 'Taking action...';
            
            await animateTurnProgress(
              { name: companion.name, type: 'companion', portraitUrl: companion.portrait },
              actionType,
              1000
            );
            
            updatedEnemies = turnResult.updatedEnemies;
            logs.push(...turnResult.logs);
            
            // Apply player healing from companion spells (e.g., Healing Word)
            if (turnResult.playerHealing > 0) {
              currentPlayerHp = Math.min(combatState.playerMaxHp, currentPlayerHp + turnResult.playerHealing);
              logs.push(`You regain ${turnResult.playerHealing} HP! (${currentPlayerHp}/${combatState.playerMaxHp})`);
            }
            
            // Apply healing to other companions
            for (const heal of turnResult.updatedOtherCompanions) {
              updatedCompanions = updatedCompanions.map(c => {
                if (c.id === heal.id) {
                  const newHp = Math.min(c.maxHp, c.currentHp + heal.healing);
                  const wasUnconscious = c.isUnconscious;
                  return {
                    ...c,
                    currentHp: newHp,
                    isUnconscious: newHp > 0 ? false : c.isUnconscious,
                    deathSaves: newHp > 0 && wasUnconscious ? { successes: 0, failures: 0, stable: false } : c.deathSaves
                  };
                }
                return c;
              });
              // Update initiative state for healed companion
              const healedCompanion = updatedCompanions.find(c => c.id === heal.id);
              if (healedCompanion) {
                currentInitState = updateCombatantHp(currentInitState, heal.id, healedCompanion.currentHp);
              }
            }
            
            updatedCompanions = updatedCompanions.map(c =>
              c.id === companion.id ? turnResult.updatedCompanion : c
            );
            
            // Update initiative state with companion's new HP
            currentInitState = updateCombatantHp(currentInitState, companion.id, turnResult.updatedCompanion.currentHp);
            
            const bossCheck = updatedEnemies.find(e => e.isBoss && e.isActive);
            if (bossCheck && bossPhaseControllerRef.current) {
              bossPhaseControllerRef.current.updateBossHP(bossCheck.currentHp, bossCheck.maxHp);
            }
            
            // Brief pause after turn completes for visual separation
            await delay(500);
          }
        } else if (currentCombatant.type === 'enemy') {
          const enemy = updatedEnemies.find(e => e.id === currentCombatant.id && e.isActive);
        
          if (enemy) {
            // Delay before showing turn to create visual separation
            await delay(800);
            
            logs.push(`--- ${enemy.name}'s Turn (Initiative ${currentCombatant.initiative}) ---`);
            
            // Show TurnProgressWheel with full animation time
            await animateTurnProgress(
              { name: enemy.name, type: 'enemy', portraitUrl: enemy.portraitUrl || enemy.image },
              `${enemy.name}'s turn (Initiative ${currentCombatant.initiative})`,
              800
            );
            
            if (enemy.isBoss) {
              updatedEnemies = updatedEnemies.map(e => 
                e.id === enemy.id 
                  ? { ...e, legendaryActionsRemaining: e.legendaryActions || 3 }
                  : e
              );
              logs.push(`${enemy.name}'s legendary actions refresh!`);
              
              const hpPercent = (enemy.currentHp / enemy.maxHp) * 100;
              const thresholds = enemy.phaseThresholds || [];
              const currentPhase = enemy.phase || 1;
              const newPhase = thresholds.filter(t => hpPercent <= t).length + 1;
              
              if (newPhase > currentPhase) {
                updatedEnemies = updatedEnemies.map(e => 
                  e.id === enemy.id ? { ...e, phase: newPhase } : e
                );
                logs.push(`${enemy.name} enters PHASE ${newPhase}! Their fury intensifies!`);
              }
            }
            
            // Use processSingleEnemyTurn for proper individual enemy processing
            const enemyTurnResult = processSingleEnemyTurn(
              enemy,
              playerPos,
              playerAc,
              currentPlayerHp,
              combatState.playerMaxHp,
              combatState.playerIsUnconscious,
              !!combatState.playerConcentration,
              updatedCompanions,
              updatedEnemies
            );
            
            const attack = enemy.attacks[0];
            if (attack) {
              await animateTurnProgress(
                { name: enemy.name, type: 'enemy', portraitUrl: enemy.portraitUrl || enemy.image },
                `Using ${attack.name}...`,
                1100
              );
            }
            
            logs.push(...enemyTurnResult.logs);
            totalDamage += enemyTurnResult.damageToPlayer;
            currentPlayerHp = enemyTurnResult.playerNewHP;
            
            // Update the enemy in the list
            updatedEnemies = updatedEnemies.map(e => 
              e.id === enemy.id ? enemyTurnResult.updatedEnemy : e
            );
            updatedCompanions = enemyTurnResult.updatedCompanions;
            
            // Update initiative state with enemy's current state
            currentInitState = updateCombatantHp(currentInitState, enemy.id, enemy.currentHp);
            
            // Brief pause after turn completes for visual separation
            await delay(500);
          }
        }
        
        // Advance to next combatant in initiative order
        currentInitState = advanceTurn(currentInitState);
        newTurnIndex = currentInitState.currentIndex;
        
        // Check if we're back to player's turn
        if (currentInitState.isPlayerTurn) {
          logs.push(`--- Round ${combatState.roundNumber || 1} Complete ---`);
          break;
        }
        
        // Safety check: prevent infinite loops
        const activeCount = currentInitState.combatants.filter(c => c.isActive).length;
        if (activeCount <= 1) break;
      }
      
      hideTurnProgress();
      
      const livingEnemiesCheck = updatedEnemies.filter(e => e.isActive);
      if (livingEnemiesCheck.length === 0) {
        setCombatState(prev => prev ? { ...prev, enemies: updatedEnemies, combatLog: [...prev.combatLog, ...logs], companions: updatedCompanions } : prev);
        setTimeout(() => endCombatGlobal(true, updatedEnemies), 500);
        return;
      }
      
      const damageResult = applyPlayerDamage(
        totalDamage, 
        combatState.playerCurrentHp, 
        combatState.playerTemporaryHp, 
        combatState.playerMaxHp
      );
      
      if (damageResult.damageLog) {
        logs.push(damageResult.damageLog.trim());
      }
      
      const isNewRound = newTurnIndex === 0;
      const newRoundNumber = isNewRound ? (combatState.roundNumber || 1) + 1 : (combatState.roundNumber || 1);
      
      if (isNewRound && bossPhaseControllerRef.current) {
        bossPhaseControllerRef.current.onRoundStart(newRoundNumber);
        logs.push(`--- Round ${newRoundNumber} begins! ---`);
        
        setBossPhaseState(prev => prev ? {
          ...prev,
          legendaryActionsRemaining: bossPhaseControllerRef.current?.getBossSpec().legendaryActions?.length || 3,
          lairActionReady: bossPhaseControllerRef.current?.canUseLairAction() || false,
        } : null);
        
        const boss = updatedEnemies.find(e => e.isBoss && e.isActive);
        if (boss && bossPhaseControllerRef.current.canUseLairAction()) {
          const lairActions = bossPhaseControllerRef.current.getBossSpec().lairActions;
          const turnCountActions = lairActions.filter((la: { triggerCondition: string }) => 
            la.triggerCondition === 'initiative_20' || la.triggerCondition === 'turn_count'
          );
          if (turnCountActions.length > 0) {
            const action = turnCountActions[Math.floor(Math.random() * turnCountActions.length)];
            bossPhaseControllerRef.current.useLairAction(action.name);
          }
        }
      }
      
      const isBecomingPlayerTurn = combatState.turnOrder[newTurnIndex]?.type === 'player';
      const wasUnconscious = combatState.playerIsUnconscious;
      const currentDeathSaves = combatState.playerDeathSaves;
      
      let deathSaveUpdates: { 
        playerDeathSaves?: typeof currentDeathSaves; 
        playerIsUnconscious?: boolean;
        playerCurrentHp?: number;
      } = {};
      
      if (isBecomingPlayerTurn && (wasUnconscious || damageResult.isUnconscious) && !currentDeathSaves.stable) {
        const deathSaveResult = rollDeathSave(currentDeathSaves);
        logs.push(deathSaveResult.message);
        addActivityLog(deathSaveResult.message, deathSaveResult.result === 'success' || deathSaveResult.result === 'stable' || deathSaveResult.result === 'critical_success' ? 'combat' : 'death');
        
        addDiceRoll('d20', deathSaveResult.roll, {
          modifier: 0,
          label: 'Death Save'
        });
        
        if (deathSaveResult.result === 'critical_success') {
          deathSaveUpdates = {
            playerDeathSaves: { successes: 0, failures: 0, stable: false },
            playerIsUnconscious: false,
            playerCurrentHp: 1
          };
          toast({ title: "Critical Save!", description: "You regain consciousness with 1 HP!" });
        } else if (deathSaveResult.result === 'stable') {
          deathSaveUpdates = { 
            playerDeathSaves: deathSaveResult.newSaves,
            playerIsUnconscious: true 
          };
          toast({ title: "Stabilized!", description: "You are stable but unconscious." });
        } else if (deathSaveResult.result === 'dead') {
          deathSaveUpdates = { playerDeathSaves: deathSaveResult.newSaves };
          setTimeout(() => handlePlayerDeath(), 500);
        } else {
          deathSaveUpdates = { playerDeathSaves: deathSaveResult.newSaves };
        }
      }
      
      setCombatState(prev => {
        if (!prev) return prev;
        
        return {
          ...prev,
          enemies: updatedEnemies,
          currentTurnIndex: newTurnIndex,
          combatLog: [...prev.combatLog, ...logs],
          playerActionUsed: false,
          playerBonusUsed: false,
          playerMovementUsed: 0,
          playerCurrentHp: deathSaveUpdates.playerCurrentHp ?? damageResult.newHp,
          playerTemporaryHp: damageResult.newTempHp,
          playerIsUnconscious: deathSaveUpdates.playerIsUnconscious ?? damageResult.isUnconscious,
          playerDeathSaves: deathSaveUpdates.playerDeathSaves ?? prev.playerDeathSaves,
          companions: updatedCompanions,
          roundNumber: newRoundNumber,
          initiativeState: currentInitState,
        };
      });
      
      if (totalDamage > 0 && combatState.playerConcentration) {
        const conMod = getAbilityModifier(character.con || 10);
        const profBonus = getProficiencyBonus(character.level);
        const isProficientCon = (character.class || '').toLowerCase() === 'fighter' || 
                                 (character.class || '').toLowerCase() === 'sorcerer';
        const concentrationResult = rollConcentrationCheck(totalDamage, conMod, profBonus, isProficientCon);
        logs.push(concentrationResult.message);
        addActivityLog(concentrationResult.message, concentrationResult.success ? 'combat' : 'death');
        
        if (!concentrationResult.success) {
          setCombatState(prev => prev ? { ...prev, playerConcentration: undefined } : null);
          toast({
            title: "Concentration Broken!",
            description: `${combatState.playerConcentration.spellName} ends.`,
            variant: "destructive"
          });
        }
      }
      
      if (damageResult.massiveDamage) {
        addActivityLog(`MASSIVE DAMAGE! ${character.name} takes damage equal to or exceeding maximum HP - INSTANT DEATH!`, 'death');
        setTimeout(() => handlePlayerDeath(), 500);
      } else if (damageResult.isUnconscious && !combatState.playerIsUnconscious) {
        addActivityLog(`${character.name} falls unconscious and must make death saving throws!`, 'death');
        toast({
          title: "Unconscious!",
          description: "You've been knocked unconscious! Make death saving throws to stabilize.",
          variant: "destructive"
        });
      } else if (combatState.playerIsUnconscious && totalDamage > 0) {
        setCombatState(prev => {
          if (!prev) return prev;
          const newDeathSaves = { ...prev.playerDeathSaves, failures: prev.playerDeathSaves.failures + 1 };
          if (newDeathSaves.failures >= 3) {
            setTimeout(() => handlePlayerDeath(), 500);
          }
          return { ...prev, playerDeathSaves: newDeathSaves };
        });
        addActivityLog(`${character.name} takes damage while unconscious - automatic death save failure!`, 'death');
      }
    };
    
    const handlePlayerDeath = () => {
      toast({
        title: "Defeated!",
        description: "You have fallen in battle. Retreating to the inn...",
        variant: "destructive",
      });
      
      setTimeout(() => {
        endCombatGlobal(false);
        setGameMode("inn");
        setMapState(null);
        bossListenerUnsubscribeRef.current?.();
        bossListenerUnsubscribeRef.current = null;
        bossPhaseControllerRef.current = null;
        setBossPhaseState(null);
      }, 1000);
    };
    
    const endCombat = async (victory: boolean) => {
      if (!mapState) return;
      
      const defeatedEnemies = combatState.enemies.filter(e => !e.isActive);
      const defeatedBoss = defeatedEnemies.find(e => e.isBoss);
      const activeEncounterId = combatState.activeEncounterId;
      
      if (activeEncounterId && questOrchestrator.state) {
        questOrchestrator.markEncounterComplete(activeEncounterId, victory);
      }
      
      const updatedCells = mapState.cells.map(c => ({
        ...c,
        occupiedBy: c.occupiedBy === "enemy" ? undefined : c.occupiedBy,
      }));
      
      setMapState({ ...mapState, cells: updatedCells });
      setCombatState(null);
      setSelectedEnemy(null);
      bossListenerUnsubscribeRef.current?.();
      bossListenerUnsubscribeRef.current = null;
      bossPhaseControllerRef.current = null;
      setBossPhaseState(null);
      
      if (victory) {
        let totalXp = 0;
        let totalGold = 0;
        const lootItems: string[] = [];
        
        const activeEncounter = activeEncounterId && questOrchestrator.state
          ? questOrchestrator.state.encounters.find(e => e.id === activeEncounterId)
          : null;
        
        if (activeEncounter?.lootRolls) {
          for (let i = 0; i < activeEncounter.lootRolls; i++) {
            const tableKey = Math.random() < 0.3 ? "uncommon" : "common";
            const table = LOOT_TABLES[tableKey] || LOOT_TABLES.common;
            const item = table[Math.floor(Math.random() * table.length)];
            if (item.name !== "Gold Pieces") {
              lootItems.push(item.name);
            } else {
              totalGold += item.value * (Math.floor(Math.random() * 3) + 1);
            }
          }
        }
        
        for (const enemy of defeatedEnemies) {
          const xp = CR_TO_XP[enemy.cr] || Math.floor(enemy.cr * 200);
          totalXp += xp;
          
          const goldDrop = Math.floor(Math.random() * (enemy.cr + 1) * 5) + Math.ceil(enemy.cr * 2);
          totalGold += goldDrop;
          
          if (!activeEncounter?.lootRolls) {
            const lootChance = enemy.isBoss ? 1.0 : (enemy.cr >= 2 ? 0.4 : enemy.cr >= 1 ? 0.25 : 0.15);
            if (Math.random() < lootChance) {
              const tableKey = enemy.isBoss ? "boss" : (enemy.cr >= 2 ? "rare" : enemy.cr >= 1 ? "uncommon" : "common");
              const table = LOOT_TABLES[tableKey] || LOOT_TABLES.common;
              const item = table[Math.floor(Math.random() * table.length)];
              if (item.name !== "Gold Pieces") {
                lootItems.push(item.name);
              } else {
                totalGold += item.value * (Math.floor(Math.random() * 3) + 1);
              }
            }
          }
        }
        
        if (session) {
          const newGold = (session.gold || 100) + totalGold;
          
          try {
            if (defeatedBoss && activeQuest?.bossId) {
              const bossesSlain = [...(session.bossesSlain || [])];
              if (!bossesSlain.includes(activeQuest.bossId)) {
                bossesSlain.push(activeQuest.bossId);
              }
              
              const questRewards = activeQuest.rewards;
              const finalGold = newGold + (questRewards?.gold || 0);
              const finalXp = totalXp + (questRewards?.xp || 0);
              
              await apiRequest("PATCH", `/api/threshold-sessions/${session.id}`, {
                bossesSlain,
                activeQuestId: null,
                questProgress: session.questProgress,
                gold: finalGold,
                completedQuests: [...(session.completedQuests || []), activeQuest.id],
              });
              queryClient.invalidateQueries({ queryKey: ["/api/threshold-sessions", character.id] });
              
              toast({
                title: "BOSS SLAIN!",
                description: `${defeatedBoss.name} defeated! +${finalXp} XP, +${finalGold - (session.gold || 100)} gold${lootItems.length ? `, Found: ${lootItems.join(", ")}` : ""}`,
              });
              
              setTimeout(() => {
                setGameMode("inn");
                setMapState(null);
                setMovementRange(new Set());
              }, 2000);
              return;
            } else {
              await apiRequest("PATCH", `/api/threshold-sessions/${session.id}`, {
                gold: newGold,
              });
              queryClient.invalidateQueries({ queryKey: ["/api/threshold-sessions", character.id] });
            }
          } catch (error) {
            console.error("Failed to save combat rewards:", error);
          }
        }
        
        toast({
          title: "Victory!",
          description: `+${totalXp} XP, +${totalGold} gold${lootItems.length ? `. Found: ${lootItems.join(", ")}` : ""}`,
        });
      }
      
      setGameMode("exploration");
      calculateMovementRange(mapState.playerPosition, updatedCells);
    };
    
    const fleeFromCombat = () => {
      endCombatGlobal(false);
      setGameMode("exploration");
      if (mapState) {
        const updatedCells = mapState.cells.map(c => ({
          ...c,
          occupiedBy: c.occupiedBy === "enemy" ? undefined : c.occupiedBy,
        }));
        setMapState({ ...mapState, cells: updatedCells });
        calculateMovementRange(mapState.playerPosition, updatedCells);
      }
      bossListenerUnsubscribeRef.current?.();
      bossListenerUnsubscribeRef.current = null;
      bossPhaseControllerRef.current = null;
      setBossPhaseState(null);
      toast({
        title: "Retreat!",
        description: "You fled from combat.",
        variant: "destructive",
      });
    };
    
    return (
      <div className="min-h-screen bg-gradient-to-b from-red-950 via-stone-900 to-stone-950 flex flex-col">
        <header className="p-3 flex items-center justify-between border-b border-red-900/50 bg-black/80">
          <div className="flex items-center gap-4">
            <Badge className="bg-red-800 text-red-100 animate-pulse">
              <Swords className="w-4 h-4 mr-1" />
              COMBAT
            </Badge>
            <h2 className="text-xl font-bold text-red-100" style={{ fontFamily: "Cinzel, serif" }}>
              {mapState.zoneName}
            </h2>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-amber-200">
              <span className="text-sm">Turn:</span>
              <Badge variant="outline" className={isPlayerTurn ? "border-green-500 text-green-400" : "border-red-500 text-red-400"}>
                {isPlayerTurn ? character.name : combatState.enemies.find(e => e.id === currentTurn?.id)?.name || "Enemy"}
              </Badge>
            </div>
            <div className="flex items-center gap-2 px-2 py-1 bg-red-900/50 rounded">
              <Heart className={`w-4 h-4 ${combatState.playerCurrentHp <= combatState.playerMaxHp / 4 ? "text-red-500 animate-pulse" : "text-red-400"}`} />
              <span className="text-red-200 text-sm">{character.name}</span>
              <Badge 
                variant="outline" 
                className={`text-xs ${
                  combatState.playerCurrentHp <= combatState.playerMaxHp / 4 
                    ? "border-red-500 text-red-400 animate-pulse" 
                    : combatState.playerCurrentHp <= combatState.playerMaxHp / 2
                      ? "border-orange-500 text-orange-400"
                      : "border-green-600 text-green-400"
                }`}
              >
                {combatState.playerCurrentHp}/{combatState.playerMaxHp}
              </Badge>
            </div>
          </div>
        </header>
        
        <TurnProgressWheel
          isVisible={turnProgressState.isVisible}
          currentTurn={turnProgressState.currentActor}
          actionMessage={turnProgressState.actionMessage || `Round ${combatState.roundNumber || 1}`}
          progress={turnProgressState.progress}
        />
        
        <div className="flex-1 flex">
          <div className="flex-1 relative overflow-hidden">
            <SceneRenderer
              sceneManager={sceneManager}
              width={800}
              height={700}
              className="absolute inset-0 z-0"
            />
            <svg 
              width="100%" 
              height="100%" 
              viewBox="0 0 800 700"
              className="relative z-10"
              style={{ background: 'transparent' }}
              data-testid="combat-map"
            >
              <defs>
                {Object.entries(TILE_IMAGES).map(([terrain, src]) => (
                  <pattern 
                    key={terrain}
                    id={`combat-tile-${terrain}`}
                    patternUnits="objectBoundingBox"
                    width="1"
                    height="1"
                  >
                    <image 
                      href={src} 
                      x="-10%" 
                      y="-10%" 
                      width="120%" 
                      height="120%"
                      preserveAspectRatio="xMidYMid slice"
                    />
                  </pattern>
                ))}
                <filter id="combat-fog">
                  <feGaussianBlur stdDeviation="3" />
                  <feColorMatrix type="matrix" values="0.2 0 0 0 0  0 0.2 0 0 0  0 0 0.2 0 0  0 0 0 1 0" />
                </filter>
              </defs>
              
              <g transform={`translate(${mapCenter.x}, ${mapCenter.y})`}>
                {mapState.cells.map((cell) => {
                  const pos = hexToPixel(cell.q, cell.r, HEX_SIZE);
                  const key = `${cell.q},${cell.r}`;
                  const isPlayer = cell.q === playerCombatPos.q && cell.r === playerCombatPos.r;
                  const enemy = combatState.enemies.find(e => e.position.q === cell.q && e.position.r === cell.r && e.isActive);
                  const isEnemySelected = selectedEnemy && enemy && selectedEnemy.id === enemy.id;
                  const isInMovementRange = combatMovementRange.has(key);
                  const isHovered = hoveredHex?.q === cell.q && hoveredHex?.r === cell.r;
                  
                  return (
                    <g 
                      key={key} 
                      transform={`translate(${pos.x}, ${pos.y})`}
                      onClick={() => handleCombatHexClick(cell)}
                      onMouseEnter={() => setHoveredHex(cell)}
                      onMouseLeave={() => setHoveredHex(null)}
                      style={{ cursor: (enemy && isPlayerTurn) || isInMovementRange ? "pointer" : "default" }}
                    >
                      <polygon
                        points={getHexCorners(0, 0, HEX_SIZE)}
                        fill={cell.revealed ? `url(#combat-tile-${cell.terrain})` : "#1a1a1a"}
                        stroke={
                          isPlayer ? "#22c55e" :
                          isEnemySelected ? "#ff4444" : 
                          isHovered && isInMovementRange ? "#fbbf24" :
                          isInMovementRange ? "#4ade80" :
                          enemy ? "#aa3333" : "none"
                        }
                        strokeWidth={isPlayer ? 2 : isEnemySelected ? 2 : isInMovementRange ? 1.5 : enemy ? 1.5 : 0}
                        filter={!cell.revealed ? "url(#combat-fog)" : undefined}
                        opacity={cell.revealed ? 1 : 0.3}
                      />
                      
                      {cell.revealed && (cell.terrain === 'forest' || cell.terrain === 'grass') && 
                        !isPlayer && !enemy && (() => {
                          const seed = Math.abs((cell.q * 7919 + cell.r * 104729) % 100);
                          if (cell.terrain === 'grass' && seed > 25) return null;
                          if (cell.terrain === 'forest' && seed > 75) return null;
                          const treeSize = 12 + (seed % 6);
                          const offsetX = ((seed * 3) % 8) - 4;
                          const offsetY = ((seed * 7) % 6) - 3;
                          const isConifer = seed % 3 === 0;
                          const foliageColor = isConifer ? '#1a5f2a' : (seed % 2 === 0 ? '#2d7a3d' : '#3d8b4d');
                          const trunkColor = '#5d4037';
                          return (
                            <g style={{ pointerEvents: 'none' }} transform={`translate(${offsetX}, ${offsetY - 6})`}>
                              <rect x={-1} y={treeSize * 0.6} width={2} height={treeSize * 0.4} fill={trunkColor} />
                              {isConifer ? (
                                <polygon 
                                  points={`0,${-treeSize * 0.4} ${-treeSize * 0.5},${treeSize * 0.6} ${treeSize * 0.5},${treeSize * 0.6}`}
                                  fill={foliageColor}
                                />
                              ) : (
                                <ellipse 
                                  cx={0} 
                                  cy={0} 
                                  rx={treeSize * 0.55} 
                                  ry={treeSize * 0.5}
                                  fill={foliageColor}
                                />
                              )}
                            </g>
                          );
                        })()
                      }
                      
                      {isPlayer && (
                        <circle
                          cx={0}
                          cy={0}
                          r={HEX_SIZE * 0.5}
                          fill="#22c55e"
                          stroke="#166534"
                          strokeWidth={3}
                        />
                      )}
                      
                      {enemy && (
                        <g>
                          <circle
                            cx={0}
                            cy={0}
                            r={HEX_SIZE * 0.5}
                            fill="#dc2626"
                            stroke={isEnemySelected ? "#fef08a" : "#991b1b"}
                            strokeWidth={isEnemySelected ? 4 : 2}
                          />
                          <text
                            x={0}
                            y={HEX_SIZE * 0.7}
                            textAnchor="middle"
                            fill="#fef2f2"
                            fontSize={10}
                            fontWeight="bold"
                          >
                            {enemy.currentHp}/{enemy.maxHp}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
                
                {bossPhaseState?.arenaModifications?.map((mod) => (
                  mod.hexPositions.map((hex, idx) => {
                    const hazardPos = hexToPixel(hex.q, hex.r, HEX_SIZE);
                    const hazardColor = 
                      mod.type === 'damage_zone' ? (
                        mod.damageType === 'fire' ? 'rgba(255, 100, 0, 0.4)' :
                        mod.damageType === 'acid' ? 'rgba(0, 255, 100, 0.4)' :
                        mod.damageType === 'cold' ? 'rgba(100, 200, 255, 0.4)' :
                        mod.damageType === 'lightning' ? 'rgba(200, 200, 255, 0.4)' :
                        'rgba(255, 0, 0, 0.3)'
                      ) :
                      mod.type === 'hazard' ? 'rgba(255, 150, 0, 0.3)' :
                      mod.type === 'obstacle' ? 'rgba(100, 100, 100, 0.6)' :
                      mod.type === 'buff_zone' ? 'rgba(100, 255, 100, 0.3)' :
                      mod.type === 'teleport' ? 'rgba(200, 100, 255, 0.4)' :
                      'rgba(255, 255, 0, 0.2)';
                    
                    const strokeColor = 
                      mod.type === 'damage_zone' ? '#ff4400' :
                      mod.type === 'hazard' ? '#ff9900' :
                      mod.type === 'obstacle' ? '#666666' :
                      mod.type === 'buff_zone' ? '#00ff44' :
                      mod.type === 'teleport' ? '#aa44ff' :
                      '#ffff00';
                    
                    return (
                      <g key={`${mod.id}-${hex.q}-${hex.r}-${idx}`} transform={`translate(${hazardPos.x}, ${hazardPos.y})`}>
                        <polygon
                          points={getHexCorners(0, 0, HEX_SIZE * 0.95)}
                          fill={hazardColor}
                          stroke={strokeColor}
                          strokeWidth={2}
                          className="animate-pulse"
                          style={{ animationDuration: '2s' }}
                        />
                        {mod.type === 'damage_zone' && (
                          <text
                            x={0}
                            y={4}
                            textAnchor="middle"
                            fill={strokeColor}
                            fontSize={12}
                            fontWeight="bold"
                          >
                            ⚠
                          </text>
                        )}
                        {mod.type === 'teleport' && (
                          <text
                            x={0}
                            y={4}
                            textAnchor="middle"
                            fill={strokeColor}
                            fontSize={14}
                          >
                            ◉
                          </text>
                        )}
                      </g>
                    );
                  })
                ))}
                
                {/* VFX Rendering Layer */}
                {vfxManager.getState().legendaryTelegraphs.map(telegraph => (
                  <g key={telegraph.id} transform={`translate(${telegraph.position.x - 400}, ${telegraph.position.y - 200})`}>
                    <circle
                      cx={0}
                      cy={0}
                      r={telegraph.radius * (0.5 + Math.sin(telegraph.pulsePhase) * 0.2)}
                      fill="none"
                      stroke={telegraph.color}
                      strokeWidth={3}
                      opacity={0.7 + Math.sin(telegraph.pulsePhase * 2) * 0.3}
                      strokeDasharray="8 4"
                    />
                    <circle
                      cx={0}
                      cy={0}
                      r={telegraph.radius * 0.3}
                      fill={telegraph.color}
                      opacity={0.3}
                    />
                    {telegraph.warningText && (
                      <text
                        x={0}
                        y={-telegraph.radius - 10}
                        textAnchor="middle"
                        fill={telegraph.color}
                        fontSize={10}
                        fontWeight="bold"
                      >
                        {telegraph.warningText}
                      </text>
                    )}
                  </g>
                ))}
                
                {vfxManager.getState().summonPortals.map(portal => (
                  <g key={portal.id} transform={`translate(${portal.position.x - 400}, ${portal.position.y - 200})`}>
                    <circle
                      cx={0}
                      cy={0}
                      r={portal.radius}
                      fill="none"
                      stroke={portal.color}
                      strokeWidth={4}
                      opacity={portal.spawnProgress}
                      strokeDasharray="10 5"
                      transform={`rotate(${portal.rotationAngle * 57.3})`}
                    />
                    <circle
                      cx={0}
                      cy={0}
                      r={portal.radius * 0.7}
                      fill={portal.color}
                      opacity={0.3 * portal.spawnProgress}
                    />
                    <circle
                      cx={0}
                      cy={0}
                      r={portal.radius * 0.4 * portal.spawnProgress}
                      fill="#ffffff"
                      opacity={0.5 * portal.spawnProgress}
                    />
                  </g>
                ))}
                
                {vfxManager.getState().impactFlashes.map(flash => (
                  <circle
                    key={flash.id}
                    cx={flash.position.x - 400}
                    cy={flash.position.y - 200}
                    r={flash.radius}
                    fill={flash.color}
                    opacity={flash.alpha * 0.6}
                  />
                ))}
                
                {vfxManager.getState().bossAbilities.map(ability => (
                  <g key={ability.id} transform={`translate(${ability.origin.x - 400}, ${ability.origin.y - 200})`}>
                    {ability.abilityType === 'energy_burst' && (
                      <>
                        {[0, 1, 2, 3, 4, 5].map(i => (
                          <circle
                            key={i}
                            cx={0}
                            cy={0}
                            r={30 + ability.progress * 100 + i * 20}
                            fill="none"
                            stroke={ability.color}
                            strokeWidth={3 - ability.progress * 2}
                            opacity={(1 - ability.progress) * 0.5}
                          />
                        ))}
                      </>
                    )}
                    {ability.abilityType === 'teleport' && (
                      <>
                        {[0, 1, 2].map(i => (
                          <circle
                            key={i}
                            cx={0}
                            cy={0}
                            r={20 + i * 15}
                            fill="none"
                            stroke="#9966ff"
                            strokeWidth={2}
                            opacity={(1 - ability.progress) * 0.7}
                            strokeDasharray="5 3"
                          />
                        ))}
                      </>
                    )}
                    {ability.abilityType === 'dark_ritual' && (
                      <circle
                        cx={0}
                        cy={0}
                        r={60}
                        fill="none"
                        stroke="#660066"
                        strokeWidth={ability.progress < 0.5 ? 4 : 2}
                        opacity={(1 - ability.progress) * 0.8}
                        strokeDasharray="12 6"
                      />
                    )}
                  </g>
                ))}
                
                {vfxManager.getState().bossDialogues.map(dialogue => (
                  <g key={dialogue.id} transform={`translate(${dialogue.position.x - 400}, ${dialogue.position.y - 200})`}>
                    <rect
                      x={-100}
                      y={-30}
                      width={200}
                      height={45}
                      rx={8}
                      fill="rgba(0, 0, 0, 0.85)"
                      stroke="#aa6600"
                      strokeWidth={2}
                      opacity={dialogue.alpha}
                    />
                    <text
                      x={0}
                      y={-15}
                      textAnchor="middle"
                      fill="#ffcc00"
                      fontSize={10}
                      fontWeight="bold"
                      opacity={dialogue.alpha}
                    >
                      {dialogue.bossName}
                    </text>
                    <text
                      x={0}
                      y={5}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize={9}
                      opacity={dialogue.alpha}
                    >
                      {dialogue.text.length > 30 ? dialogue.text.substring(0, 30) + '...' : dialogue.text}
                    </text>
                  </g>
                ))}
              </g>
            </svg>
            
            {/* Phase Flash Overlay */}
            {vfxManager.getState().phaseFlashes.map(flash => (
              <div
                key={flash.id}
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: `radial-gradient(circle, ${flash.color}${Math.floor(flash.alpha * 80).toString(16).padStart(2, '0')} 0%, transparent 70%)`,
                  opacity: flash.alpha,
                }}
              />
            ))}
          </div>
          
          <div className="w-80 bg-black/60 p-4 space-y-4 border-l border-red-900/50 overflow-y-auto">
            <Card className="bg-red-950/60 border-red-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-red-100 text-sm flex items-center gap-2">
                  <Swords className="w-4 h-4" />
                  Initiative Order
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1">
                {combatState.turnOrder.map((turn, idx) => {
                  const isCurrent = idx === combatState.currentTurnIndex;
                  const enemy = combatState.enemies.find(e => e.id === turn.id);
                  const isDefeated = turn.type === "enemy" && enemy && !enemy.isActive;
                  
                  return (
                    <div 
                      key={turn.id}
                      className={`flex items-center justify-between p-2 rounded text-sm ${
                        isCurrent ? "bg-yellow-600/30 border border-yellow-600" :
                        isDefeated ? "bg-stone-800/50 opacity-50" : "bg-stone-800/30"
                      }`}
                    >
                      <span className={`${turn.type === "player" ? "text-green-400" : isDefeated ? "text-stone-500 line-through" : "text-red-400"}`}>
                        {turn.type === "player" ? character.name : enemy?.name || "Enemy"}
                      </span>
                      <span className="text-stone-400 text-xs">{turn.initiative}</span>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
            
            {selectedEnemy && (
              <Card className={`border ${selectedEnemy.isBoss ? "bg-purple-950/60 border-purple-800" : "bg-red-950/60 border-red-800"}`}>
                <CardHeader className="pb-2">
                  <CardTitle className={`text-sm flex items-center gap-2 ${selectedEnemy.isBoss ? "text-purple-100" : "text-red-100"}`}>
                    <Target className="w-4 h-4" />
                    {selectedEnemy.name}
                    {selectedEnemy.isBoss && <Badge className="bg-purple-700 text-purple-100 text-xs">BOSS</Badge>}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <Progress 
                        value={(selectedEnemy.currentHp / selectedEnemy.maxHp) * 100} 
                        className={`h-2 ${selectedEnemy.isBoss ? "bg-purple-900" : "bg-stone-800"}`}
                      />
                    </div>
                    <span className={`text-sm font-mono ${selectedEnemy.isBoss ? "text-purple-200" : "text-red-200"}`}>
                      {selectedEnemy.currentHp}/{selectedEnemy.maxHp}
                    </span>
                  </div>
                  <div className="text-xs text-stone-400">
                    AC: {selectedEnemy.ac} | CR: {selectedEnemy.cr}
                  </div>
                  
                  {selectedEnemy.isBoss && bossPhaseState && (
                    <div className="space-y-1 pt-2 border-t border-purple-800/50">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-purple-300">Phase:</span>
                        <Badge className="bg-purple-800/50 text-purple-200">{bossPhaseState.currentPhase}</Badge>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-purple-300">Legendary Actions:</span>
                        <span className="text-purple-200">{bossPhaseState.legendaryActionsRemaining}/3</span>
                      </div>
                      {bossPhaseState.activeEffects.length > 0 && (
                        <div className="text-xs">
                          <span className="text-purple-300">Active Effects:</span>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {bossPhaseState.activeEffects.map(effect => (
                              <Badge key={effect.id} className="bg-amber-800/50 text-amber-200 text-xs">
                                {effect.name}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                      {combatState.roundNumber && (
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-stone-400">Round:</span>
                          <span className="text-stone-300">{combatState.roundNumber}</span>
                        </div>
                      )}
                    </div>
                  )}
                  
                  {isPlayerTurn && !combatState.playerActionUsed && (
                    <Button 
                      className={`w-full ${selectedEnemy.isBoss ? "bg-purple-700 hover:bg-purple-600" : "bg-red-700 hover:bg-red-600"}`}
                      onClick={() => attackEnemy(selectedEnemy)}
                      data-testid="button-attack-enemy"
                    >
                      <Sword className="w-4 h-4 mr-2" />
                      Attack
                    </Button>
                  )}
                </CardContent>
              </Card>
            )}
            
          </div>
        </div>
        
        {/* Activity Log - Bottom Left (Boss Combat, offset for party panel) */}
        <div className="absolute bottom-28 left-60 z-30 w-80">
          <CombatLogPanel entries={activityLog} maxVisible={6} />
        </div>
        
        <div className="h-24 bg-black/90 border-t border-red-900/50 p-3 flex items-center justify-between">
          <div className="flex items-center gap-2 bg-stone-900 rounded-lg p-2">
            <Button 
              size="sm" 
              variant="ghost" 
              className={`w-12 h-12 p-0 ${combatState.playerActionUsed || !isPlayerTurn ? "opacity-50" : ""}`}
              disabled={combatState.playerActionUsed || !isPlayerTurn}
            >
              <img src={meleeIcon} alt="Attack" className="w-10 h-10 object-contain" />
            </Button>
            <Button size="sm" variant="ghost" className="w-12 h-12 p-0 opacity-50" disabled>
              <img src={rangedIcon} alt="Ranged" className="w-10 h-10 object-contain" />
            </Button>
            <Button size="sm" variant="ghost" className="w-12 h-12 p-0 opacity-50" disabled>
              <img src={spellIcon} alt="Cast" className="w-10 h-10 object-contain" />
            </Button>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="text-center">
              <div className="text-xs text-stone-400">Movement</div>
              <div className="text-lg text-amber-300 font-bold">{remainingMovement}/{speedInHexes}</div>
            </div>
            <div className="text-center">
              <div className="text-xs text-stone-400">Action</div>
              <div className={`text-lg font-bold ${combatState.playerActionUsed ? "text-stone-600" : "text-green-400"}`}>
                {combatState.playerActionUsed ? "Used" : "Ready"}
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <Button 
              variant="outline" 
              className="border-red-700 text-red-300 hover:bg-red-900/30"
              onClick={fleeFromCombat}
            >
              Flee
            </Button>
            <Button 
              className="bg-amber-700 hover:bg-amber-600 text-white"
              onClick={endPlayerTurn}
              disabled={!isPlayerTurn}
              data-testid="button-end-turn"
            >
              <img src={endTurnIcon} alt="End Turn" className="w-5 h-5 mr-2 invert" />
              End Turn
            </Button>
          </div>
        </div>
        
        {/* Party Defeat Dialog - Combat Mode */}
        <Dialog open={showDefeatDialog} onOpenChange={() => {}}>
          <DialogContent className="bg-gradient-to-b from-red-950 to-stone-950 border-red-800 max-w-md">
            <DialogHeader>
              <DialogTitle className="text-red-100 text-2xl flex items-center gap-2" style={{ fontFamily: "Cinzel, serif" }}>
                <Skull className="w-6 h-6 text-red-400" />
                Party Defeated
              </DialogTitle>
              <DialogDescription className="text-red-200/70">
                Your party has been vanquished. The darkness claims another group of adventurers...
              </DialogDescription>
            </DialogHeader>
            
            <div className="mt-4 space-y-3">
              <div className="p-4 rounded-lg bg-red-900/30 border border-red-700/50 text-center">
                <p className="text-red-200 text-sm">
                  All party members have fallen in battle. You may return to the Wayward Inn to rest and try again.
                </p>
              </div>
            </div>
            
            <DialogFooter className="gap-2 mt-4">
              <Button 
                className="bg-amber-700 hover:bg-amber-600 text-white w-full"
                onClick={() => {
                  setShowDefeatDialog(false);
                  setCombatState(null);
                  setSelectedEnemy(null);
                  setGameMode("inn");
                  setMapState(null);
                  setMovementRange(new Set());
                }}
                data-testid="button-return-to-inn-defeat-combat"
              >
                <Home className="w-4 h-4 mr-2" />
                Return to the Wayward Inn
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative overflow-hidden">
      <div 
        className="absolute inset-0 bg-cover bg-center"
        style={{ 
          backgroundImage: `url(${tavernBg})`,
          filter: "brightness(0.7)"
        }}
      />
      
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent" />
      
      <div className="relative z-10 min-h-screen flex flex-col">
        <header className="p-4 flex items-center justify-between border-b border-amber-900/50 bg-black/50 backdrop-blur-sm">
          <div className="flex items-center gap-4">
            <Link href={`/characters/${id}/edit`}>
              <Button variant="ghost" size="sm" className="text-amber-200 hover:text-amber-100">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Character Sheet
              </Button>
            </Link>
            <div className="h-6 w-px bg-amber-700" />
            <h1 className="text-2xl font-bold text-amber-100 tracking-wide" style={{ fontFamily: "Cinzel, serif" }}>
              The Hearth's Whisper
            </h1>
          </div>
          
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2 text-amber-200">
              <Coins className="w-5 h-5 text-yellow-500" />
              <span className="font-bold">{session?.gold ?? 100}</span>
            </div>
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-400" />
              <span className="text-amber-200">
                Bosses Slain: <span className="font-bold text-amber-100">{(session?.bossesSlain || []).length}/5</span>
              </span>
            </div>
            <div className="flex items-center gap-2 px-3 py-1 bg-amber-900/50 rounded-lg">
              <span className="text-amber-200">{character.name}</span>
              <Badge variant="outline" className="border-amber-600 text-amber-300">
                Lvl {character.level} {character.class}
              </Badge>
            </div>
          </div>
        </header>

        {activeCharacterQuest && activeQuest && (
          <div className="mx-4 mt-4 p-3 bg-amber-950/80 border border-amber-700 rounded-lg backdrop-blur-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Scroll className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="text-amber-100 font-semibold">{activeQuest.name}</h3>
                  <p className="text-amber-300/70 text-sm">{activeQuest.description}</p>
                </div>
              </div>
              <div className="flex gap-2">
                {activeCharacterQuest.objectives.every(obj => obj.current >= obj.count) ? (
                  <Button 
                    className="bg-green-700 hover:bg-green-600 text-white"
                    data-testid="button-complete-quest"
                    onClick={() => completeQuestMutation.mutate({ questId: activeCharacterQuest.questId })}
                    disabled={completeQuestMutation.isPending}
                  >
                    <Trophy className="w-4 h-4 mr-2" />
                    {completeQuestMutation.isPending ? 'Completing...' : 'Complete Quest'}
                  </Button>
                ) : (
                  <Button 
                    className="bg-amber-700 hover:bg-amber-600 text-white"
                    data-testid="button-embark"
                    onClick={startExploration}
                  >
                    <MapPin className="w-4 h-4 mr-2" />
                    Embark on Quest
                  </Button>
                )}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-3">
              {activeCharacterQuest.objectives.map((obj, idx) => (
                <div key={idx} className="flex items-center gap-2 text-sm">
                  <div className={`w-2 h-2 rounded-full ${obj.current >= obj.count ? 'bg-green-500' : 'bg-amber-600'}`} />
                  <span className="text-amber-200">
                    {obj.target}: {obj.current}/{obj.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
        
        <div className="mx-4 mt-4 p-3 bg-stone-950/80 border border-stone-700 rounded-lg backdrop-blur-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-blue-400" />
              <h3 className="text-stone-100 font-semibold" style={{ fontFamily: "Cinzel, serif" }}>Your Party</h3>
            </div>
            <div className="flex gap-2">
              <Button 
                variant="outline"
                size="sm"
                className="border-red-600 text-red-300 hover:bg-red-900/50"
                onClick={() => setShowMonsterManual(true)}
                data-testid="button-monster-manual"
              >
                <BookOpen className="w-4 h-4 mr-1" />
                Bestiary ({encounteredMonsters.size})
              </Button>
              <Button 
                variant="outline"
                size="sm"
                className="border-blue-600 text-blue-300 hover:bg-blue-900/50"
                onClick={() => setShowCompanionDialog(true)}
                data-testid="button-recruit"
              >
                <Plus className="w-4 h-4 mr-1" />
                Recruit
              </Button>
            </div>
          </div>
          <div className="flex gap-3">
            <div className="flex items-center gap-2 p-2 bg-amber-900/40 rounded-lg border border-amber-700">
              <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-amber-500 bg-amber-800 flex items-center justify-center">
                {(character.portrait || character.portraitUrl) ? (
                  <img src={character.portrait || character.portraitUrl || ''} alt={character.name} className="w-full h-full object-cover" />
                ) : (
                  <span className="text-amber-100 font-bold text-sm">{character.name.charAt(0)}</span>
                )}
              </div>
              <div>
                <p className="text-amber-100 text-sm font-semibold">{character.name}</p>
                <p className="text-amber-400 text-xs">Lvl {character.level} {character.class}</p>
              </div>
              <Badge className="bg-amber-600 text-xs ml-2">Leader</Badge>
            </div>
            {partyMembers.map((companion) => (
              <div 
                key={companion.id} 
                className="flex items-center gap-2 p-2 bg-blue-900/40 rounded-lg border border-blue-700 group cursor-pointer hover:border-red-500"
                onClick={() => setPartyMembers(partyMembers.filter(c => c.id !== companion.id))}
              >
                <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-blue-500">
                  <img src={companion.portrait} alt={companion.name} className="w-full h-full object-cover" />
                </div>
                <div>
                  <p className="text-blue-100 text-sm font-semibold">{companion.name.split(' ')[0]}</p>
                  <p className="text-blue-400 text-xs">Lvl {companion.level} {companion.class}</p>
                </div>
                <X className="w-4 h-4 text-red-400 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
            ))}
            {partyMembers.length === 0 && (
              <div className="flex items-center gap-2 p-2 border border-dashed border-stone-600 rounded-lg text-stone-500">
                <Users className="w-5 h-5" />
                <span className="text-sm">No companions recruited</span>
              </div>
            )}
          </div>
        </div>

        {/* How to Play Card */}
        <div className="flex-1 flex items-center justify-center px-4 py-6">
          <div className="max-w-2xl w-full bg-stone-900/80 backdrop-blur-sm border border-amber-700/50 rounded-xl p-6 shadow-xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-amber-700/50 flex items-center justify-center">
                <BookOpen className="w-5 h-5 text-amber-300" />
              </div>
              <h3 className="text-xl font-bold text-amber-100" style={{ fontFamily: "Cinzel, serif" }}>
                How to Play
              </h3>
            </div>
            
            <div className="grid md:grid-cols-2 gap-4 text-sm">
              <div className="space-y-3">
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full bg-amber-600 flex items-center justify-center text-amber-950 font-bold text-xs">1</div>
                  <div>
                    <p className="text-amber-100 font-medium">Accept a Quest</p>
                    <p className="text-amber-300/70">Talk to the NPCs below to find available quests. Each quest has objectives to complete.</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full bg-amber-600 flex items-center justify-center text-amber-950 font-bold text-xs">2</div>
                  <div>
                    <p className="text-amber-100 font-medium">Embark on Your Quest</p>
                    <p className="text-amber-300/70">Once you have a quest, click "Embark on Quest" to explore the wilderness.</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full bg-amber-600 flex items-center justify-center text-amber-950 font-bold text-xs">3</div>
                  <div>
                    <p className="text-amber-100 font-medium">Explore & Fight</p>
                    <p className="text-amber-300/70">Move through the hex map, discover enemies, and engage in turn-based D&D 5e combat.</p>
                  </div>
                </div>
              </div>
              
              <div className="space-y-3">
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-blue-950 font-bold text-xs">4</div>
                  <div>
                    <p className="text-amber-100 font-medium">Recruit Companions</p>
                    <p className="text-amber-300/70">Click "Recruit" to hire NPC adventurers to join your party and fight alongside you.</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full bg-amber-600 flex items-center justify-center text-amber-950 font-bold text-xs">5</div>
                  <div>
                    <p className="text-amber-100 font-medium">Collect Loot & XP</p>
                    <p className="text-amber-300/70">Defeat enemies to earn experience points, gold, and equipment from the SRD.</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full bg-amber-600 flex items-center justify-center text-amber-950 font-bold text-xs">6</div>
                  <div>
                    <p className="text-amber-100 font-medium">Defeat Bosses & Level Up</p>
                    <p className="text-amber-300/70">Complete quests, slay bosses, and gain XP to unlock new abilities!</p>
                  </div>
                </div>
              </div>
            </div>
            
            <div className="mt-4 pt-4 border-t border-amber-700/30 flex items-center justify-between text-xs text-amber-400/60">
              <span>Click on the NPCs below to get started</span>
              <span className="flex items-center gap-1">
                <Scroll className="w-3 h-3" />
                = Quest Available
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-end justify-center pb-8">
          <div className="flex gap-6 items-end">
            {NPCS.map((npc) => (
              <div
                key={npc.id}
                className="group cursor-pointer transform transition-all duration-300 hover:scale-105 hover:-translate-y-2"
                onClick={() => handleNpcClick(npc)}
                data-testid={`npc-${npc.id}`}
              >
                <div className="relative">
                  <div className="absolute -inset-2 bg-amber-500/20 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity" />
                  <div className="relative w-24 h-24 rounded-full overflow-hidden border-3 border-amber-700 group-hover:border-amber-400 transition-colors shadow-lg shadow-black/50">
                    <img 
                      src={npc.portrait} 
                      alt={npc.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  {npc.role === "patron" && getAvailableQuests(npc).length > 0 && (
                    <div className="absolute -top-1 -right-1 w-6 h-6 bg-amber-500 rounded-full flex items-center justify-center animate-bounce">
                      <Scroll className="w-3 h-3 text-amber-950" />
                    </div>
                  )}
                  {npc.role === "merchant" && (
                    <div className="absolute -top-1 -right-1 w-6 h-6 bg-emerald-500 rounded-full flex items-center justify-center">
                      <ShoppingBag className="w-3 h-3 text-emerald-950" />
                    </div>
                  )}
                </div>
                <div className="mt-2 text-center">
                  <p className="text-amber-100 font-semibold text-sm">{npc.name.split(' ')[0]}</p>
                  <p className="text-amber-400/70 text-xs">{npc.title}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="absolute bottom-4 right-4 flex flex-col gap-2">
          <Button
            variant="outline"
            className="border-amber-700 text-amber-200 hover:bg-amber-900/50"
            onClick={handleLongRest}
            data-testid="button-rest"
          >
            <Moon className="w-4 h-4 mr-2" />
            Rest at Inn
          </Button>
        </div>
      </div>

      <Dialog open={selectedNpc !== null && !showMerchantDialog} onOpenChange={(open) => !open && setSelectedNpc(null)}>
        <DialogContent className="bg-gradient-to-b from-amber-950 to-stone-950 border-amber-700 max-w-lg">
          {selectedNpc && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-4">
                  <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-amber-600">
                    <img src={selectedNpc.portrait} alt={selectedNpc.name} className="w-full h-full object-cover" />
                  </div>
                  <div>
                    <DialogTitle className="text-amber-100 text-xl" style={{ fontFamily: "Cinzel, serif" }}>
                      {selectedNpc.name}
                    </DialogTitle>
                    <p className="text-amber-400">{selectedNpc.title}</p>
                  </div>
                </div>
              </DialogHeader>
              
              <div className="mt-4 p-4 bg-amber-900/30 rounded-lg border border-amber-800/50">
                <p className="text-amber-200 italic">"{selectedNpc.greeting}"</p>
              </div>

              {selectedNpc.role === "patron" && (
                <div className="mt-4 space-y-3">
                  <h4 className="text-amber-300 font-semibold flex items-center gap-2">
                    <Scroll className="w-4 h-4" />
                    Available Quests
                  </h4>
                  {getAvailableQuests(selectedNpc).length === 0 ? (
                    <p className="text-amber-400/60 text-sm">No quests available at this time.</p>
                  ) : (
                    getAvailableQuests(selectedNpc).map((quest) => (
                      <Card 
                        key={quest.id}
                        className="bg-amber-900/40 border-amber-700 hover:border-amber-500 cursor-pointer transition-colors"
                        onClick={() => {
                          setSelectedQuest(quest);
                          setShowQuestDialog(true);
                        }}
                        data-testid={`quest-card-${quest.id}`}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between">
                            <div>
                              <h5 className="text-amber-100 font-semibold">{quest.name}</h5>
                              <p className="text-amber-300/70 text-sm mt-1">{quest.description}</p>
                            </div>
                            {quest.bossImage && (
                              <div className="w-12 h-12 rounded overflow-hidden border border-amber-600">
                                <img src={quest.bossImage} alt="Boss" className="w-full h-full object-cover" />
                              </div>
                            )}
                          </div>
                          <div className="mt-3 flex items-center gap-4 text-xs">
                            <Badge 
                              variant="outline" 
                              className={`
                                ${quest.difficulty === 'starter' ? 'border-green-600 text-green-400' : ''}
                                ${quest.difficulty === 'intermediate' ? 'border-yellow-600 text-yellow-400' : ''}
                                ${quest.difficulty === 'advanced' ? 'border-orange-600 text-orange-400' : ''}
                                ${quest.difficulty === 'boss' ? 'border-red-600 text-red-400' : ''}
                              `}
                            >
                              {quest.difficulty === 'boss' ? (
                                <><Skull className="w-3 h-3 mr-1" /> Boss Fight</>
                              ) : quest.difficulty}
                            </Badge>
                            <span className="text-amber-400 flex items-center gap-1">
                              <Coins className="w-3 h-3" /> {quest.rewards.gold}
                            </span>
                            <span className="text-purple-400 flex items-center gap-1">
                              <Star className="w-3 h-3" /> {quest.rewards.xp} XP
                            </span>
                          </div>
                        </CardContent>
                      </Card>
                    ))
                  )}
                </div>
              )}

              {selectedNpc.role === "barkeep" && (
                <div className="mt-4 space-y-3">
                  <p className="text-amber-300 text-sm">Grom tends the bar with a watchful eye. You can rest here to recover.</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button className="bg-amber-800 hover:bg-amber-700 text-amber-100">
                      <MessageSquare className="w-4 h-4 mr-2" />
                      Hear Rumors
                    </Button>
                    <Button className="bg-emerald-800 hover:bg-emerald-700 text-emerald-100">
                      <Moon className="w-4 h-4 mr-2" />
                      Rent a Room (10g)
                    </Button>
                  </div>
                </div>
              )}

              <DialogFooter>
                <Button 
                  variant="outline" 
                  className="border-amber-700 text-amber-300"
                  onClick={() => setSelectedNpc(null)}
                >
                  Farewell
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={showQuestDialog} onOpenChange={setShowQuestDialog}>
        <DialogContent className="bg-gradient-to-b from-amber-950 to-stone-950 border-amber-700 max-w-xl">
          {selectedQuest && (
            <>
              <DialogHeader>
                <DialogTitle className="text-amber-100 text-2xl flex items-center gap-3" style={{ fontFamily: "Cinzel, serif" }}>
                  {selectedQuest.bossImage && (
                    <div className="w-16 h-16 rounded overflow-hidden border-2 border-red-600">
                      <img src={selectedQuest.bossImage} alt="Boss" className="w-full h-full object-cover" />
                    </div>
                  )}
                  {selectedQuest.name}
                </DialogTitle>
                <DialogDescription className="text-amber-300">
                  {selectedQuest.description}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 mt-4">
                <div>
                  <h4 className="text-amber-400 font-semibold mb-2">Journey</h4>
                  <div className="flex items-center gap-2">
                    {selectedQuest.zones.map((zone, idx) => (
                      <div key={idx} className="flex items-center">
                        <div className="px-3 py-1 bg-amber-900/50 rounded border border-amber-700 text-amber-200 text-sm">
                          {zone.name}
                        </div>
                        {idx < selectedQuest.zones.length - 1 && (
                          <div className="w-4 h-px bg-amber-600 mx-1" />
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-amber-400 font-semibold mb-2">Objectives</h4>
                  <ul className="space-y-1">
                    {selectedQuest.objectives.map((obj, idx) => (
                      <li key={idx} className="flex items-center gap-2 text-amber-200 text-sm">
                        <div className="w-2 h-2 rounded-full bg-amber-600" />
                        {obj.type === 'kill' && <Sword className="w-4 h-4 text-red-400" />}
                        {obj.type === 'collect' && <Package className="w-4 h-4 text-blue-400" />}
                        {obj.type === 'explore' && <MapPin className="w-4 h-4 text-green-400" />}
                        {obj.type === 'boss' && <Skull className="w-4 h-4 text-purple-400" />}
                        {obj.target} × {obj.count}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="text-amber-400 font-semibold mb-2">Rewards</h4>
                  <div className="flex items-center gap-4">
                    <span className="text-yellow-400 flex items-center gap-1">
                      <Coins className="w-4 h-4" /> {selectedQuest.rewards.gold} gold
                    </span>
                    <span className="text-purple-400 flex items-center gap-1">
                      <Star className="w-4 h-4" /> {selectedQuest.rewards.xp} XP
                    </span>
                    {selectedQuest.rewards.items?.map((item, idx) => (
                      <Badge key={idx} variant="outline" className="border-amber-600 text-amber-300">
                        {item}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>

              <DialogFooter className="mt-6">
                <Button 
                  variant="outline" 
                  className="border-amber-700 text-amber-300"
                  onClick={() => setShowQuestDialog(false)}
                >
                  Decline
                </Button>
                <Button 
                  className="bg-amber-600 hover:bg-amber-500 text-white"
                  onClick={() => handleAcceptQuest(selectedQuest)}
                  data-testid="button-accept-quest"
                >
                  <Scroll className="w-4 h-4 mr-2" />
                  Accept Quest
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={showMerchantDialog} onOpenChange={(open) => {
        setShowMerchantDialog(open);
        if (!open) setSelectedNpc(null);
      }}>
        <DialogContent className="bg-gradient-to-b from-amber-950 to-stone-950 border-amber-700 max-w-2xl">
          {selectedNpc?.role === "merchant" && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-emerald-600">
                    <img src={selectedNpc.portrait} alt={selectedNpc.name} className="w-full h-full object-cover" />
                  </div>
                  <div>
                    <DialogTitle className="text-amber-100 text-xl" style={{ fontFamily: "Cinzel, serif" }}>
                      {selectedNpc.name}
                    </DialogTitle>
                    <p className="text-emerald-400">{selectedNpc.title}</p>
                  </div>
                  <div className="ml-auto flex items-center gap-2 px-3 py-1 bg-amber-900/50 rounded">
                    <Coins className="w-4 h-4 text-yellow-500" />
                    <span className="text-amber-200 font-bold">{session?.gold ?? 100}</span>
                  </div>
                </div>
              </DialogHeader>

              <div className="mt-4 p-3 bg-amber-900/30 rounded-lg border border-amber-800/50">
                <p className="text-amber-200 italic text-sm">"{selectedNpc.greeting}"</p>
              </div>

              <ScrollArea className="h-64 mt-4">
                <div className="grid grid-cols-2 gap-3">
                  {selectedNpc.inventory?.map((item, idx) => (
                    <Card 
                      key={idx}
                      className={`bg-amber-900/40 border-amber-700 hover:border-amber-500 cursor-pointer transition-colors ${
                        (session?.gold ?? 100) < item.price ? 'opacity-50' : ''
                      }`}
                      onClick={() => handlePurchase(item)}
                      data-testid={`merchant-item-${idx}`}
                    >
                      <CardContent className="p-3">
                        <div className="flex justify-between items-start">
                          <div>
                            <h5 className={`font-semibold ${
                              item.rarity === 'common' ? 'text-gray-300' :
                              item.rarity === 'uncommon' ? 'text-green-400' :
                              'text-blue-400'
                            }`}>{item.name}</h5>
                            <p className="text-amber-400/70 text-xs mt-1">{item.description}</p>
                          </div>
                          <Badge variant="outline" className="border-yellow-600 text-yellow-400 shrink-0">
                            {item.price}g
                          </Badge>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </ScrollArea>

              <DialogFooter>
                <Button 
                  variant="outline" 
                  className="border-amber-700 text-amber-300"
                  onClick={() => {
                    setShowMerchantDialog(false);
                    setSelectedNpc(null);
                  }}
                >
                  Done Shopping
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      
      <Dialog open={showCompanionDialog} onOpenChange={setShowCompanionDialog}>
        <DialogContent className="bg-gradient-to-b from-stone-950 to-blue-950 border-blue-700 max-w-3xl">
          <DialogHeader>
            <DialogTitle className="text-blue-100 text-xl" style={{ fontFamily: "Cinzel, serif" }}>
              Recruit Companions
            </DialogTitle>
            <DialogDescription className="text-blue-300">
              Recruit adventurers to join your party. Companions fight alongside you in combat.
            </DialogDescription>
          </DialogHeader>
          
          <div className="grid grid-cols-2 gap-4 mt-4">
            {getScaledCompanions(character?.level || 1).map((companion) => {
              const isRecruited = partyMembers.some(c => c.id === companion.id);
              const partyFull = partyMembers.length >= 3;
              
              return (
                <Card 
                  key={companion.id}
                  className={`bg-stone-900/60 border-stone-700 ${isRecruited ? 'border-blue-500 bg-blue-900/30' : partyFull ? 'opacity-50' : 'hover:border-blue-500 cursor-pointer'}`}
                  onClick={() => {
                    if (isRecruited) {
                      setPartyMembers(partyMembers.filter(c => c.id !== companion.id));
                    } else if (!partyFull) {
                      setPartyMembers([...partyMembers, companion]);
                    }
                  }}
                >
                  <CardContent className="p-4">
                    <div className="flex gap-4">
                      <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-stone-600 shrink-0">
                        <img src={companion.portrait} alt={companion.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <h4 className="text-stone-100 font-semibold">{companion.name}</h4>
                          {isRecruited && <Badge className="bg-blue-600">Recruited</Badge>}
                        </div>
                        <p className="text-stone-400 text-sm">Level {companion.level} {companion.class}</p>
                        <p className="text-stone-500 text-xs mt-1">{companion.description}</p>
                        <div className="flex gap-4 mt-2 text-xs">
                          <span className="text-red-400 flex items-center gap-1">
                            <Heart className="w-3 h-3" /> {companion.maxHp} HP
                          </span>
                          <span className="text-blue-400 flex items-center gap-1">
                            <Shield className="w-3 h-3" /> AC {companion.ac}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1 mt-2">
                          {companion.abilities.map((ability, idx) => (
                            <Badge key={idx} variant="outline" className="text-xs border-stone-600 text-stone-400">
                              {ability}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
          
          <DialogFooter className="mt-4">
            <div className="flex items-center gap-4 w-full justify-between">
              <p className="text-stone-400 text-sm">
                Party: {partyMembers.length + 1}/4 (You + {partyMembers.length} companion{partyMembers.length !== 1 ? 's' : ''})
              </p>
              <Button
                className="bg-blue-600 hover:bg-blue-500"
                onClick={() => setShowCompanionDialog(false)}
              >
                Done
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Monster Manual Dialog */}
      <Dialog open={showMonsterManual} onOpenChange={setShowMonsterManual}>
        <DialogContent className="bg-gradient-to-b from-red-950 to-stone-950 border-red-800 max-w-4xl max-h-[80vh] overflow-hidden">
          <DialogHeader>
            <DialogTitle className="text-2xl font-medieval text-red-200 flex items-center gap-2">
              <BookOpen className="w-6 h-6" />
              Monster Manual
            </DialogTitle>
            <DialogDescription className="text-stone-400">
              Creatures you have encountered on your adventures ({encounteredMonsters.size} discovered)
            </DialogDescription>
          </DialogHeader>
          
          <div className="flex gap-4 h-[60vh]">
            {/* Monster List */}
            <div className="w-1/3 overflow-y-auto pr-2 border-r border-stone-700">
              {encounteredMonsters.size === 0 ? (
                <div className="text-stone-500 text-center py-8">
                  <AlertCircle className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>No creatures discovered yet.</p>
                  <p className="text-sm mt-2">Encounter monsters during exploration to unlock entries!</p>
                </div>
              ) : (
                <div className="space-y-1">
                  {[...encounteredMonsters].sort().map(monsterId => {
                    const monster = ENCOUNTER_MONSTERS[monsterId];
                    if (!monster) return null;
                    return (
                      <button
                        key={monsterId}
                        data-testid={`monster-entry-${monsterId}`}
                        onClick={() => setSelectedMonsterEntry(monsterId)}
                        className={`w-full text-left px-3 py-2 rounded transition-colors ${
                          selectedMonsterEntry === monsterId
                            ? 'bg-red-900/50 text-red-200 border border-red-700'
                            : 'hover:bg-stone-800 text-stone-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{monster.name}</span>
                          <Badge 
                            variant="outline" 
                            className={`text-xs ${
                              monster.cr >= 5 ? 'border-red-500 text-red-400' :
                              monster.cr >= 2 ? 'border-orange-500 text-orange-400' :
                              monster.cr >= 1 ? 'border-yellow-500 text-yellow-400' :
                              'border-stone-500 text-stone-400'
                            }`}
                          >
                            CR {monster.cr}
                          </Badge>
                        </div>
                        <div className="text-xs text-stone-500 capitalize">{monster.creatureType}</div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            
            {/* Monster Details */}
            <div className="w-2/3 overflow-y-auto pl-2">
              {selectedMonsterEntry && MONSTER_REGISTRY[selectedMonsterEntry] ? (
                (() => {
                  const registry = MONSTER_REGISTRY[selectedMonsterEntry];
                  const monster = ENCOUNTER_MONSTERS[selectedMonsterEntry];
                  return (
                    <div className="space-y-4">
                      {/* Header with Portrait */}
                      <div className="flex gap-4 border-b border-red-800 pb-3">
                        <div className="w-20 h-20 rounded-lg overflow-hidden border-2 border-red-700 bg-stone-900 flex-shrink-0">
                          <img 
                            src={`/attached_assets/generated_images/${registry.portraitPath}`} 
                            alt={registry.name}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = '/attached_assets/generated_images/goblin_monster_portrait_clean.png';
                            }}
                          />
                        </div>
                        <div className="flex-1">
                          <h3 className="text-xl font-medieval text-red-200">{registry.name}</h3>
                          <p className="text-stone-400 text-sm capitalize">
                            {registry.size} {registry.type}, {registry.alignment}
                          </p>
                          <div className="flex gap-2 mt-1">
                            <Badge className="bg-amber-900/50 text-amber-300 text-xs">
                              CR {registry.challengeRating} ({registry.experiencePoints} XP)
                            </Badge>
                            {registry.senses.darkvision && (
                              <Badge className="bg-purple-900/50 text-purple-300 text-xs">
                                Darkvision {registry.senses.darkvision} ft
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>
                      
                      {/* Stats Block */}
                      <div className="bg-stone-900/50 rounded p-3 border border-stone-700">
                        <div className="grid grid-cols-4 gap-3 text-center mb-3">
                          <div>
                            <div className="text-2xl font-bold text-red-400">{registry.armorClass}</div>
                            <div className="text-xs text-stone-500">Armor Class</div>
                          </div>
                          <div>
                            <div className="text-2xl font-bold text-green-400">{registry.hitPoints}</div>
                            <div className="text-xs text-stone-500">Hit Points ({registry.hitDice})</div>
                          </div>
                          <div>
                            <div className="text-2xl font-bold text-blue-400">{registry.speed.walk} ft</div>
                            <div className="text-xs text-stone-500">Speed</div>
                          </div>
                          <div>
                            <div className="text-2xl font-bold text-amber-400">{registry.challengeRating}</div>
                            <div className="text-xs text-stone-500">Challenge</div>
                          </div>
                        </div>
                        
                        {/* Ability Scores */}
                        <div className="grid grid-cols-6 gap-2 text-center border-t border-stone-700 pt-2">
                          {(['str', 'dex', 'con', 'int', 'wis', 'cha'] as const).map(ability => {
                            const score = registry.abilityScores[ability];
                            const mod = Math.floor((score - 10) / 2);
                            return (
                              <div key={ability}>
                                <div className="text-xs text-stone-500 uppercase">{ability}</div>
                                <div className="text-lg font-bold text-stone-200">{score}</div>
                                <div className="text-xs text-stone-400">({mod >= 0 ? '+' : ''}{mod})</div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      
                      {/* Attacks */}
                      <div>
                        <h4 className="text-sm font-semibold text-stone-300 mb-2 flex items-center gap-2">
                          <Swords className="w-4 h-4" /> Attacks
                        </h4>
                        <div className="space-y-1">
                          {registry.attacks.map((attack, idx) => (
                            <div key={idx} className="bg-stone-800/50 rounded px-2 py-1 text-sm">
                              <div className="flex justify-between">
                                <span className="text-stone-300 font-medium">{attack.name}</span>
                                <span className="text-stone-400">+{attack.toHit} to hit, {attack.damage} {attack.damageType}</span>
                              </div>
                              {attack.additionalEffects && (
                                <div className="text-xs text-stone-500 mt-1">{attack.additionalEffects}</div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                      
                      {/* Special Abilities */}
                      {registry.specialAbilities && registry.specialAbilities.length > 0 && (
                        <div>
                          <h4 className="text-sm font-semibold text-amber-400 mb-2 flex items-center gap-2">
                            <Sparkles className="w-4 h-4" /> Special Abilities
                          </h4>
                          <div className="space-y-2">
                            {registry.specialAbilities.map((ability, idx) => (
                              <div key={idx} className="bg-amber-900/20 rounded px-2 py-1 text-sm border border-amber-800/30">
                                <div className="text-amber-300 font-medium">{ability.name}</div>
                                <div className="text-stone-400 text-xs">{ability.description}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      
                      {/* Resistances/Immunities/Vulnerabilities */}
                      {(registry.damageResistances.length > 0 || registry.damageImmunities.length > 0 || registry.damageVulnerabilities.length > 0 || registry.conditionImmunities.length > 0) && (
                        <div className="space-y-2">
                          {registry.damageVulnerabilities.length > 0 && (
                            <div>
                              <h4 className="text-xs font-semibold text-green-400 mb-1">Vulnerabilities (2x damage)</h4>
                              <div className="flex flex-wrap gap-1">
                                {registry.damageVulnerabilities.map(v => (
                                  <Badge key={v} className="bg-green-900/50 text-green-300 text-xs capitalize">{v}</Badge>
                                ))}
                              </div>
                            </div>
                          )}
                          {registry.damageResistances.length > 0 && (
                            <div>
                              <h4 className="text-xs font-semibold text-yellow-400 mb-1">Resistances (½ damage)</h4>
                              <div className="flex flex-wrap gap-1">
                                {registry.damageResistances.map(r => (
                                  <Badge key={r} className="bg-yellow-900/50 text-yellow-300 text-xs capitalize">{r}</Badge>
                                ))}
                              </div>
                            </div>
                          )}
                          {registry.damageImmunities.length > 0 && (
                            <div>
                              <h4 className="text-xs font-semibold text-red-400 mb-1">Immunities (no damage)</h4>
                              <div className="flex flex-wrap gap-1">
                                {registry.damageImmunities.map(i => (
                                  <Badge key={i} className="bg-red-900/50 text-red-300 text-xs capitalize">{i}</Badge>
                                ))}
                              </div>
                            </div>
                          )}
                          {registry.conditionImmunities.length > 0 && (
                            <div>
                              <h4 className="text-xs font-semibold text-purple-400 mb-1">Condition Immunities</h4>
                              <div className="flex flex-wrap gap-1">
                                {registry.conditionImmunities.map(c => (
                                  <Badge key={c} className="bg-purple-900/50 text-purple-300 text-xs capitalize">{c}</Badge>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                      
                      {/* Languages & Senses */}
                      <div className="grid grid-cols-2 gap-3 text-sm">
                        {registry.languages.length > 0 && (
                          <div>
                            <h4 className="text-xs font-semibold text-stone-400 mb-1">Languages</h4>
                            <p className="text-stone-300 text-xs">{registry.languages.join(', ')}</p>
                          </div>
                        )}
                        <div>
                          <h4 className="text-xs font-semibold text-stone-400 mb-1">Senses</h4>
                          <p className="text-stone-300 text-xs">
                            Passive Perception {registry.senses.passivePerception}
                            {registry.senses.darkvision && `, Darkvision ${registry.senses.darkvision} ft`}
                            {registry.senses.blindsight && `, Blindsight ${registry.senses.blindsight} ft`}
                            {registry.senses.tremorsense && `, Tremorsense ${registry.senses.tremorsense} ft`}
                            {registry.senses.truesight && `, Truesight ${registry.senses.truesight} ft`}
                          </p>
                        </div>
                      </div>
                      
                      {/* Lore from Registry */}
                      <div className="space-y-3 border-t border-stone-700 pt-3">
                        <div>
                          <h4 className="text-sm font-semibold text-stone-300 mb-1">Description</h4>
                          <p className="text-stone-400 text-sm italic">{registry.lore.description}</p>
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-stone-300 mb-1">Habitat</h4>
                          <p className="text-stone-400 text-sm">{registry.lore.habitat}</p>
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-amber-400 mb-1">Combat Tactics</h4>
                          <p className="text-stone-400 text-sm">{registry.lore.tactics}</p>
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-stone-300 mb-1">Behavior</h4>
                          <p className="text-stone-400 text-sm">{registry.lore.behavior}</p>
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-red-300 mb-1">Weaknesses</h4>
                          <p className="text-stone-400 text-sm">{registry.lore.weaknesses}</p>
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="text-stone-500 text-center py-12">
                  <BookOpen className="w-16 h-16 mx-auto mb-4 opacity-30" />
                  <p>Select a creature to view its details</p>
                </div>
              )}
            </div>
          </div>
          
          <DialogFooter>
            <Button
              className="bg-red-700 hover:bg-red-600"
              onClick={() => setShowMonsterManual(false)}
              data-testid="close-monster-manual"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <QuestLogOverlay
        isOpen={showQuestLog}
        onClose={() => setShowQuestLog(false)}
        activeQuest={activeQuest ? {
          id: activeQuest.id,
          name: activeQuest.name,
          description: activeQuest.description,
          objectives: activeCharacterQuest?.objectives.map((obj, idx) => ({
            id: `obj-${idx}`,
            type: obj.type as 'kill' | 'collect' | 'explore' | 'escort' | 'boss',
            target: obj.target,
            current: obj.current,
            count: obj.count
          })) || [],
          currentZone: questOrchestrator.currentZone?.name,
          zoneIndex: typeof questOrchestrator.state?.currentZone === 'number' ? questOrchestrator.state.currentZone : undefined,
          totalZones: Array.isArray(questOrchestrator.state?.allZones) ? questOrchestrator.state.allZones.length : undefined,
          portalGateItem: mapState ? activeQuest.zones[mapState.zoneIndex]?.portalGateItem || undefined : undefined,
          rewards: activeQuest.rewards
        } : null}
        questEvents={questOrchestrator.eventLog}
        completedQuests={[]}
      />
    </div>
  );
}

const Package = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="m7.5 4.27 9 5.15" />
    <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
    <path d="m3.3 7 8.7 5 8.7-5" />
    <path d="M12 22V12" />
  </svg>
);
