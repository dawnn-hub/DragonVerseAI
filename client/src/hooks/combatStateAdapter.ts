/**
 * Combat State Adapter
 * 
 * Bridges the legacy EchoingThreshold CombatState format with the new
 * unified CombatStateMachine format, allowing gradual migration.
 */

import type {
  CombatState as NewCombatState,
  Combatant,
  Position,
  Attack,
  ActiveCondition,
} from '@shared/rulesEngine/CombatStateMachine';

import type { DamageTypeId } from '@shared/damageTypes';
import { DAMAGE_TYPES } from '@shared/damageTypes';
import { CONDITIONS } from '@shared/combat';
import type { ConditionId } from '@shared/combat';

/**
 * Infers the damage type from an attack name and damage string.
 * Uses pattern matching to identify weapon/damage types from naming conventions.
 */
function inferDamageType(attackName: string, damage: string): DamageTypeId {
  const name = attackName.toLowerCase();
  const dmg = damage.toLowerCase();
  
  // Slashing weapons
  if (/sword|blade|axe|slash|claw|scimitar|glaive|halberd|scythe|sickle|greatsword|longsword|shortsword|falchion|cutlass|saber|katana/.test(name)) {
    return 'slashing';
  }
  
  // Piercing weapons
  if (/arrow|bow|crossbow|dart|javelin|spear|pike|lance|rapier|dagger|trident|stab|pierce|sting|bite|fang|tusk|horn|needle/.test(name)) {
    return 'piercing';
  }
  
  // Bludgeoning weapons
  if (/club|hammer|mace|staff|fist|slam|punch|maul|flail|morningstar|greatclub|warhammer|rock|boulder|crush|smash|bludgeon|pummel/.test(name)) {
    return 'bludgeoning';
  }
  
  // Fire damage
  if (/fire|flame|burn|blaze|inferno|scorch|ember|fireball|immolat/.test(name) || /fire/.test(dmg)) {
    return 'fire';
  }
  
  // Cold damage
  if (/frost|cold|ice|freeze|chill|winter|glacial|blizzard/.test(name) || /cold/.test(dmg)) {
    return 'cold';
  }
  
  // Lightning damage
  if (/lightning|shock|electric|spark|bolt|storm/.test(name) || /lightning/.test(dmg)) {
    return 'lightning';
  }
  
  // Thunder damage
  if (/thunder|sonic|boom|shatter|deafen/.test(name) || /thunder/.test(dmg)) {
    return 'thunder';
  }
  
  // Poison damage
  if (/poison|venom|toxic|envenom|blight/.test(name) || /poison/.test(dmg)) {
    return 'poison';
  }
  
  // Necrotic damage
  if (/necrotic|drain|death|wither|decay|rot|life.?drain|soul/.test(name) || /necrotic/.test(dmg)) {
    return 'necrotic';
  }
  
  // Radiant damage
  if (/radiant|holy|divine|sacred|smite|light|sun|celestial/.test(name) || /radiant/.test(dmg)) {
    return 'radiant';
  }
  
  // Psychic damage
  if (/psychic|mind|mental|psionic|telepathic|brain/.test(name) || /psychic/.test(dmg)) {
    return 'psychic';
  }
  
  // Force damage
  if (/force|magic.?missile|eldritch.?blast|arcane/.test(name) || /force/.test(dmg)) {
    return 'force';
  }
  
  // Acid damage
  if (/acid|corrosive|dissolve|caustic|vitriol/.test(name) || /acid/.test(dmg)) {
    return 'acid';
  }
  
  // Unarmed strikes default to bludgeoning
  if (/unarmed|punch|kick|headbutt|slam/.test(name)) {
    return 'bludgeoning';
  }
  
  // Default: physical attacks default to slashing (most common for monsters)
  return 'slashing';
}

/**
 * Validates a condition ID string against known CONDITIONS.
 * Returns a valid ConditionId or a safe fallback.
 */
function validateConditionId(id: string): ConditionId {
  if (id in CONDITIONS) {
    return id as ConditionId;
  }
  console.warn(`Unknown condition ID "${id}" encountered, using fallback`);
  return 'incapacitated';
}

type AbilityType = 'strength' | 'dexterity' | 'constitution' | 'intelligence' | 'wisdom' | 'charisma';
const VALID_ABILITIES: AbilityType[] = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];

/**
 * Validates an ability type string.
 * Returns a valid AbilityType or a safe fallback.
 */
function validateAbilityType(ability: string): AbilityType {
  const lowerAbility = ability.toLowerCase() as AbilityType;
  if (VALID_ABILITIES.includes(lowerAbility)) {
    return lowerAbility;
  }
  console.warn(`Unknown ability type "${ability}" encountered, using fallback`);
  return 'constitution';
}

export interface LegacyCombatEnemy {
  id: string;
  name: string;
  maxHp: number;
  currentHp: number;
  temporaryHp?: number;
  ac: number;
  speed: number;
  position: { q: number; r: number };
  initiative: number;
  isActive: boolean;
  attacks: { name: string; damage: string; toHit: number; range?: { type: string; normal: number; long?: number } }[];
  portrait?: string;
  monsterId?: string;
  damageResistances?: string[];
  damageImmunities?: string[];
  damageVulnerabilities?: string[];
  conditionImmunities?: string[];
  conditions?: { id: string; source: string; duration: number }[];
  movementRemaining?: number;
  hasUsedReaction?: boolean;
}

export interface LegacyCombatCompanion {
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
  isRaging?: boolean;
  rageTurnsRemaining?: number;
  concentration?: { spellName: string; spellLevel: number; roundsCast: number };
  conditions?: { id: string; source: string; duration: number }[];
  classResources?: Record<string, any>;
  spellSlots?: Record<number, { current: number; max: number }>;
}

export interface LegacyCombatState {
  enemies: LegacyCombatEnemy[];
  turnOrder: { id: string; type: 'player' | 'enemy' | 'companion'; initiative: number }[];
  currentTurnIndex: number;
  combatLog: string[];
  playerActionUsed: boolean;
  playerBonusUsed: boolean;
  playerMovementUsed: number;
  playerCurrentHp: number;
  playerMaxHp: number;
  playerTemporaryHp: number;
  playerConditions: { id: string; source: string; duration: number; saveDC?: number; saveType?: string }[];
  playerDeathSaves: { successes: number; failures: number; stable: boolean };
  playerIsUnconscious: boolean;
  playerConcentration?: { spellName: string; spellLevel: number; roundsCast: number };
  playerHasUsedReaction: boolean;
  playerIsDodging: boolean;
  playerUsedDisengage: boolean;
  playerIsRaging: boolean;
  playerRageTurnsRemaining: number;
  companions?: LegacyCombatCompanion[];
  activeEncounterId?: string;
  roundNumber: number;
  playerCombatPosition: { q: number; r: number };
  combatOrigin: { q: number; r: number };
  initiativeState: any | null;
}

function convertLegacyAttack(attack: LegacyCombatEnemy['attacks'][0]): Attack {
  const range = attack.range 
    ? attack.range.normal 
    : (attack.name.toLowerCase().includes('bow') || attack.name.toLowerCase().includes('crossbow') ? 120 : 5);
  
  return {
    name: attack.name,
    toHit: attack.toHit,
    damage: attack.damage,
    damageType: inferDamageType(attack.name, attack.damage),
    range,
    type: range > 5 ? 'ranged' : 'melee',
  };
}

function convertLegacyCondition(cond: { id: string; source: string; duration: number }): ActiveCondition {
  return {
    id: validateConditionId(cond.id),
    name: cond.id,
    source: cond.source,
    duration: cond.duration,
  };
}

export function legacyEnemyToCombatant(enemy: LegacyCombatEnemy): Combatant {
  return {
    id: enemy.id,
    name: enemy.name,
    type: 'enemy',
    position: enemy.position,
    currentHp: enemy.currentHp,
    maxHp: enemy.maxHp,
    temporaryHp: enemy.temporaryHp ?? 0,
    ac: enemy.ac,
    cover: 'none',
    speed: enemy.speed,
    initiative: enemy.initiative,
    initiativeMod: 0,
    attacks: enemy.attacks.map(convertLegacyAttack),
    isActive: enemy.isActive,
    conditions: (enemy.conditions ?? []).map(convertLegacyCondition),
    isUnconscious: false,
    isStable: false,
    isDead: !enemy.isActive && enemy.currentHp <= 0,
    damageProfile: {
      resistances: (enemy.damageResistances ?? []) as DamageTypeId[],
      immunities: (enemy.damageImmunities ?? []) as DamageTypeId[],
      vulnerabilities: (enemy.damageVulnerabilities ?? []) as DamageTypeId[],
      specialResistances: [],
      conditionImmunities: (enemy.conditionImmunities ?? []).map(validateConditionId),
    },
    movementUsed: enemy.speed - (enemy.movementRemaining ?? enemy.speed),
    actionUsed: false,
    bonusActionUsed: false,
    reactionUsed: enemy.hasUsedReaction ?? false,
    hasActed: false,
    hasMoved: false,
    monsterId: enemy.monsterId,
    portraitUrl: enemy.portrait,
  };
}

export function legacyCompanionToCombatant(companion: LegacyCombatCompanion): Combatant {
  const attacks: Attack[] = companion.attacks.map(a => ({
    name: a.name,
    toHit: a.toHit,
    damage: a.damage,
    damageType: inferDamageType(a.name, a.damage),
    range: a.range?.includes('Ranged') ? 120 : 5,
    type: a.range?.includes('Ranged') ? 'ranged' : 'melee',
  }));

  return {
    id: companion.id,
    name: companion.name,
    type: 'companion',
    position: companion.position,
    currentHp: companion.currentHp,
    maxHp: companion.maxHp,
    temporaryHp: companion.temporaryHp,
    ac: companion.ac,
    cover: 'none',
    speed: companion.speed,
    initiative: companion.initiative,
    initiativeMod: Math.floor((companion.abilityScores.dex - 10) / 2),
    attacks,
    isActive: companion.isActive,
    conditions: (companion.conditions ?? []).map(convertLegacyCondition),
    isUnconscious: false,
    isStable: false,
    isDead: !companion.isActive && companion.currentHp <= 0,
    damageProfile: {
      resistances: [],
      immunities: [],
      vulnerabilities: [],
      specialResistances: [],
      conditionImmunities: [],
    },
    concentration: companion.concentration ? {
      spellName: companion.concentration.spellName,
      spellLevel: companion.concentration.spellLevel,
      targetIds: [],
      roundsCast: companion.concentration.roundsCast,
      maxDuration: -1,
    } : undefined,
    movementUsed: companion.speed - companion.movementRemaining,
    actionUsed: companion.actionUsed,
    bonusActionUsed: companion.bonusActionUsed,
    reactionUsed: companion.reactionUsed,
    hasActed: companion.actionUsed,
    hasMoved: companion.movementRemaining < companion.speed,
    isRaging: companion.isRaging,
    rageTurnsRemaining: companion.rageTurnsRemaining,
    isDodging: companion.hasDodged,
    usedDisengage: companion.hasDisengaged,
    portraitUrl: companion.portrait,
    spellSlots: companion.spellSlots,
    creatureType: 'humanoid',
  };
}

export function legacyToNewCombatState(
  legacy: LegacyCombatState,
  playerData: {
    name: string;
    ac: number;
    speed: number;
    attacks: Attack[];
    initiativeMod: number;
    spellSlots?: Record<number, { current: number; max: number }>;
  }
): NewCombatState {
  const combatants = new Map<string, Combatant>();

  const player: Combatant = {
    id: 'player',
    name: playerData.name,
    type: 'player',
    position: legacy.playerCombatPosition,
    currentHp: legacy.playerCurrentHp,
    maxHp: legacy.playerMaxHp,
    temporaryHp: legacy.playerTemporaryHp,
    ac: playerData.ac,
    cover: 'none',
    speed: playerData.speed,
    initiative: legacy.turnOrder.find(t => t.id === 'player')?.initiative ?? 10,
    initiativeMod: playerData.initiativeMod,
    attacks: playerData.attacks,
    isActive: legacy.playerCurrentHp > 0,
    conditions: legacy.playerConditions.map(c => ({
      id: validateConditionId(c.id),
      name: c.id,
      source: c.source,
      duration: c.duration,
      saveEndOfTurn: c.saveDC && c.saveType ? {
        ability: validateAbilityType(c.saveType),
        dc: c.saveDC,
      } : undefined,
    })),
    deathSaves: {
      successes: legacy.playerDeathSaves.successes,
      failures: legacy.playerDeathSaves.failures,
      isStable: legacy.playerDeathSaves.stable,
    },
    isUnconscious: legacy.playerIsUnconscious,
    isStable: legacy.playerDeathSaves.stable,
    isDead: legacy.playerDeathSaves.failures >= 3,
    damageProfile: {
      resistances: [],
      immunities: [],
      vulnerabilities: [],
      specialResistances: [],
      conditionImmunities: [],
    },
    concentration: legacy.playerConcentration ? {
      spellName: legacy.playerConcentration.spellName,
      spellLevel: legacy.playerConcentration.spellLevel,
      targetIds: [],
      roundsCast: legacy.playerConcentration.roundsCast,
      maxDuration: -1,
    } : undefined,
    movementUsed: legacy.playerMovementUsed,
    actionUsed: legacy.playerActionUsed,
    bonusActionUsed: legacy.playerBonusUsed,
    reactionUsed: legacy.playerHasUsedReaction,
    hasActed: legacy.playerActionUsed,
    hasMoved: legacy.playerMovementUsed > 0,
    isRaging: legacy.playerIsRaging,
    rageTurnsRemaining: legacy.playerRageTurnsRemaining,
    isDodging: legacy.playerIsDodging,
    usedDisengage: legacy.playerUsedDisengage,
    spellSlots: playerData.spellSlots,
  };
  combatants.set('player', player);

  for (const enemy of legacy.enemies) {
    combatants.set(enemy.id, legacyEnemyToCombatant(enemy));
  }

  if (legacy.companions) {
    for (const companion of legacy.companions) {
      combatants.set(companion.id, legacyCompanionToCombatant(companion));
    }
  }

  const turnOrder = legacy.turnOrder.map(t => t.id);

  return {
    phase: 'in_progress',
    round: legacy.roundNumber,
    turnIndex: legacy.currentTurnIndex,
    turnOrder,
    combatants,
    combatLog: legacy.combatLog.map((msg, i) => ({
      timestamp: Date.now() - (legacy.combatLog.length - i) * 1000,
      type: 'system' as const,
      message: msg,
    })),
    combatOrigin: legacy.combatOrigin,
  };
}

export function combatantToLegacyEnemy(combatant: Combatant): LegacyCombatEnemy {
  return {
    id: combatant.id,
    name: combatant.name,
    maxHp: combatant.maxHp,
    currentHp: combatant.currentHp,
    temporaryHp: combatant.temporaryHp,
    ac: combatant.ac,
    speed: combatant.speed,
    position: combatant.position,
    initiative: combatant.initiative,
    isActive: combatant.isActive,
    attacks: combatant.attacks.map(a => ({
      name: a.name,
      damage: a.damage,
      toHit: a.toHit,
      range: a.type === 'ranged' ? { type: 'ranged', normal: a.range, long: a.range * 2 } : undefined,
    })),
    portrait: combatant.portraitUrl,
    monsterId: combatant.monsterId,
    damageResistances: combatant.damageProfile.resistances,
    damageImmunities: combatant.damageProfile.immunities,
    damageVulnerabilities: combatant.damageProfile.vulnerabilities,
    conditions: combatant.conditions.map(c => ({
      id: c.id,
      source: c.source,
      duration: c.duration,
    })),
    movementRemaining: combatant.speed - combatant.movementUsed,
    hasUsedReaction: combatant.reactionUsed,
  };
}

export function combatantToLegacyCompanion(combatant: Combatant, originalCompanion?: LegacyCombatCompanion): LegacyCombatCompanion {
  return {
    id: combatant.id,
    name: combatant.name,
    class: originalCompanion?.class ?? 'Fighter',
    level: originalCompanion?.level ?? 1,
    maxHp: combatant.maxHp,
    currentHp: combatant.currentHp,
    temporaryHp: combatant.temporaryHp,
    ac: combatant.ac,
    speed: combatant.speed,
    position: combatant.position,
    initiative: combatant.initiative,
    isActive: combatant.isActive,
    attacks: combatant.attacks.map(a => ({
      name: a.name,
      damage: a.damage,
      toHit: a.toHit,
      range: a.type === 'ranged' ? 'Ranged' : undefined,
    })),
    portrait: combatant.portraitUrl ?? originalCompanion?.portrait ?? '',
    role: originalCompanion?.role ?? 'striker',
    abilityScores: originalCompanion?.abilityScores ?? { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    actionUsed: combatant.actionUsed,
    bonusActionUsed: combatant.bonusActionUsed,
    reactionUsed: combatant.reactionUsed,
    movementRemaining: combatant.speed - combatant.movementUsed,
    hasDisengaged: combatant.usedDisengage ?? false,
    hasDodged: combatant.isDodging ?? false,
    isRaging: combatant.isRaging,
    rageTurnsRemaining: combatant.rageTurnsRemaining,
    concentration: combatant.concentration ? {
      spellName: combatant.concentration.spellName,
      spellLevel: combatant.concentration.spellLevel,
      roundsCast: combatant.concentration.roundsCast,
    } : undefined,
    conditions: combatant.conditions.map(c => ({
      id: c.id,
      source: c.source,
      duration: c.duration,
    })),
    classResources: originalCompanion?.classResources,
    spellSlots: combatant.spellSlots,
  };
}

export function newToLegacyCombatState(
  newState: NewCombatState,
  legacyCompanions?: LegacyCombatCompanion[]
): Partial<LegacyCombatState> {
  const player = newState.combatants.get('player');
  if (!player) {
    throw new Error('No player in combat state');
  }

  const enemies: LegacyCombatEnemy[] = [];
  const companions: LegacyCombatCompanion[] = [];

  for (const [id, combatant] of newState.combatants) {
    if (combatant.type === 'enemy') {
      enemies.push(combatantToLegacyEnemy(combatant));
    } else if (combatant.type === 'companion') {
      const original = legacyCompanions?.find(c => c.id === id);
      companions.push(combatantToLegacyCompanion(combatant, original));
    }
  }

  const turnOrder = newState.turnOrder.map(id => {
    const combatant = newState.combatants.get(id);
    return {
      id,
      type: combatant?.type ?? 'enemy' as const,
      initiative: combatant?.initiative ?? 0,
    };
  });

  return {
    enemies,
    turnOrder,
    currentTurnIndex: newState.turnIndex,
    combatLog: newState.combatLog.map(e => e.message),
    playerActionUsed: player.actionUsed,
    playerBonusUsed: player.bonusActionUsed,
    playerMovementUsed: player.movementUsed,
    playerCurrentHp: player.currentHp,
    playerMaxHp: player.maxHp,
    playerTemporaryHp: player.temporaryHp,
    playerConditions: player.conditions.map(c => ({
      id: c.id,
      source: c.source,
      duration: c.duration,
      saveDC: c.saveEndOfTurn?.dc,
      saveType: c.saveEndOfTurn?.ability,
    })),
    playerDeathSaves: {
      successes: player.deathSaves?.successes ?? 0,
      failures: player.deathSaves?.failures ?? 0,
      stable: player.deathSaves?.isStable ?? false,
    },
    playerIsUnconscious: player.isUnconscious,
    playerConcentration: player.concentration ? {
      spellName: player.concentration.spellName,
      spellLevel: player.concentration.spellLevel,
      roundsCast: player.concentration.roundsCast,
    } : undefined,
    playerHasUsedReaction: player.reactionUsed,
    playerIsDodging: player.isDodging ?? false,
    playerUsedDisengage: player.usedDisengage ?? false,
    playerIsRaging: player.isRaging ?? false,
    playerRageTurnsRemaining: player.rageTurnsRemaining ?? 0,
    companions: companions.length > 0 ? companions : undefined,
    roundNumber: newState.round,
    playerCombatPosition: player.position,
    combatOrigin: newState.combatOrigin,
  };
}
