// D&D 5e Range System
// Handles weapon reach, ranged weapon distances, and spell ranges

export type RangeType = 'melee' | 'ranged' | 'reach' | 'thrown' | 'spell' | 'self' | 'touch';

export interface RangeProfile {
  type: RangeType;
  normal: number;  // Normal range in feet (5ft for melee, varies for ranged/spells)
  long?: number;   // Long range for ranged weapons (disadvantage beyond normal, impossible beyond long)
  reach?: number;  // For reach weapons (10ft instead of 5ft)
}

// Standard range profiles for quick access
export const RANGE_PROFILES = {
  // Melee weapons
  MELEE_5: { type: 'melee' as RangeType, normal: 5 },
  MELEE_10: { type: 'reach' as RangeType, normal: 10, reach: 10 },
  
  // Thrown weapons
  DAGGER_THROWN: { type: 'thrown' as RangeType, normal: 20, long: 60 },
  HANDAXE_THROWN: { type: 'thrown' as RangeType, normal: 20, long: 60 },
  JAVELIN_THROWN: { type: 'thrown' as RangeType, normal: 30, long: 120 },
  DART_THROWN: { type: 'thrown' as RangeType, normal: 20, long: 60 },
  SPEAR_THROWN: { type: 'thrown' as RangeType, normal: 20, long: 60 },
  
  // Ranged weapons
  SHORTBOW: { type: 'ranged' as RangeType, normal: 80, long: 320 },
  LONGBOW: { type: 'ranged' as RangeType, normal: 150, long: 600 },
  LIGHT_CROSSBOW: { type: 'ranged' as RangeType, normal: 80, long: 320 },
  HEAVY_CROSSBOW: { type: 'ranged' as RangeType, normal: 100, long: 400 },
  HAND_CROSSBOW: { type: 'ranged' as RangeType, normal: 30, long: 120 },
  SLING: { type: 'ranged' as RangeType, normal: 30, long: 120 },
  BLOWGUN: { type: 'ranged' as RangeType, normal: 25, long: 100 },
  
  // Spell ranges (common)
  TOUCH: { type: 'touch' as RangeType, normal: 5 },
  SELF: { type: 'self' as RangeType, normal: 0 },
  SPELL_30: { type: 'spell' as RangeType, normal: 30 },
  SPELL_60: { type: 'spell' as RangeType, normal: 60 },
  SPELL_90: { type: 'spell' as RangeType, normal: 90 },
  SPELL_120: { type: 'spell' as RangeType, normal: 120 },
  SPELL_150: { type: 'spell' as RangeType, normal: 150 },
  SPELL_300: { type: 'spell' as RangeType, normal: 300 },
  
  // Cantrips
  FIRE_BOLT: { type: 'spell' as RangeType, normal: 120 },
  SACRED_FLAME: { type: 'spell' as RangeType, normal: 60 },
  CHILL_TOUCH: { type: 'spell' as RangeType, normal: 120 },
  ELDRITCH_BLAST: { type: 'spell' as RangeType, normal: 120 },
  RAY_OF_FROST: { type: 'spell' as RangeType, normal: 60 },
  SHOCKING_GRASP: { type: 'touch' as RangeType, normal: 5 },
  POISON_SPRAY: { type: 'spell' as RangeType, normal: 10 },
};

// Default creature speeds (in feet) for common monster types
export const CREATURE_SPEEDS: Record<string, number> = {
  // Standard humanoids
  goblin: 30,
  orc: 30,
  skeleton: 30,
  zombie: 20,
  bugbear: 30,
  ogre: 40,
  hobgoblin: 30,
  gnoll: 30,
  kobold: 30,
  cultist: 30,
  bandit: 30,
  guard: 30,
  
  // Beasts
  wolf: 40,
  giant_spider: 30,
  dire_wolf: 50,
  giant_rat: 30,
  giant_bat: 10, // Walk speed (fly 60)
  bear: 40,
  boar: 40,
  
  // Undead
  ghoul: 30,
  wight: 30,
  wraith: 0, // Hover/fly 60
  specter: 0, // Hover/fly 50
  vampire_spawn: 30,
  
  // Demons/Devils
  imp: 20,
  quasit: 40,
  shadow_demon: 30,
  
  // Dragons
  young_dragon: 40,
  adult_dragon: 40,
  
  // Giants
  troll: 30,
  hill_giant: 40,
  
  // Default fallback
  default: 30,
};

// Get creature speed by template ID or name
export function getCreatureSpeed(templateIdOrName: string): number {
  const key = templateIdOrName.toLowerCase().replace(/\s+/g, '_').replace(/-/g, '_');
  return CREATURE_SPEEDS[key] ?? CREATURE_SPEEDS.default;
}

// Calculate hex distance in feet (each hex = 5 feet in D&D)
// Uses axial coordinates (q, r)
export function hexDistanceFeet(
  pos1: { q: number; r: number },
  pos2: { q: number; r: number }
): number {
  const hexCount = hexDistance(pos1, pos2);
  return hexCount * 5; // Each hex is 5 feet
}

// Calculate hex distance in hex count (axial coordinates)
export function hexDistance(
  pos1: { q: number; r: number },
  pos2: { q: number; r: number }
): number {
  const dq = pos2.q - pos1.q;
  const dr = pos2.r - pos1.r;
  // Axial hex distance formula
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
}

// Check if target is within range
export function isInRange(
  attackerPos: { q: number; r: number },
  targetPos: { q: number; r: number },
  rangeProfile: RangeProfile
): { inRange: boolean; inNormalRange: boolean; inLongRange: boolean; distanceFeet: number } {
  const distanceFeet = hexDistanceFeet(attackerPos, targetPos);
  
  // Self spells always succeed
  if (rangeProfile.type === 'self') {
    return { inRange: true, inNormalRange: true, inLongRange: false, distanceFeet: 0 };
  }
  
  // Touch and melee need to be within normal range
  if (rangeProfile.type === 'melee' || rangeProfile.type === 'touch' || rangeProfile.type === 'reach') {
    const inRange = distanceFeet <= rangeProfile.normal;
    return { inRange, inNormalRange: inRange, inLongRange: false, distanceFeet };
  }
  
  // Ranged and thrown weapons have normal and long range
  if (rangeProfile.type === 'ranged' || rangeProfile.type === 'thrown') {
    const inNormalRange = distanceFeet <= rangeProfile.normal;
    const inLongRange = !inNormalRange && distanceFeet <= (rangeProfile.long ?? rangeProfile.normal);
    return {
      inRange: inNormalRange || inLongRange,
      inNormalRange,
      inLongRange,
      distanceFeet,
    };
  }
  
  // Spells just check normal range
  if (rangeProfile.type === 'spell') {
    const inRange = distanceFeet <= rangeProfile.normal;
    return { inRange, inNormalRange: inRange, inLongRange: false, distanceFeet };
  }
  
  // Default: check normal range
  return {
    inRange: distanceFeet <= rangeProfile.normal,
    inNormalRange: distanceFeet <= rangeProfile.normal,
    inLongRange: false,
    distanceFeet,
  };
}

// Calculate movement needed to reach a target position
export function movementToReach(
  currentPos: { q: number; r: number },
  targetPos: { q: number; r: number },
  rangeProfile: RangeProfile
): { hexesNeeded: number; feetNeeded: number; canReachWithoutMoving: boolean } {
  const rangeCheck = isInRange(currentPos, targetPos, rangeProfile);
  
  if (rangeCheck.inRange) {
    return { hexesNeeded: 0, feetNeeded: 0, canReachWithoutMoving: true };
  }
  
  // Calculate how many feet we need to close
  const distanceToClose = rangeCheck.distanceFeet - rangeProfile.normal;
  const hexesToClose = Math.ceil(distanceToClose / 5);
  
  return {
    hexesNeeded: hexesToClose,
    feetNeeded: hexesToClose * 5,
    canReachWithoutMoving: false,
  };
}

// Get range profile from attack name (heuristic matching)
export function getRangeProfileFromAttackName(attackName: string): RangeProfile {
  const name = attackName.toLowerCase();
  
  // Ranged weapons
  if (name.includes('longbow')) return RANGE_PROFILES.LONGBOW;
  if (name.includes('shortbow')) return RANGE_PROFILES.SHORTBOW;
  if (name.includes('heavy crossbow')) return RANGE_PROFILES.HEAVY_CROSSBOW;
  if (name.includes('hand crossbow')) return RANGE_PROFILES.HAND_CROSSBOW;
  if (name.includes('crossbow') || name.includes('light crossbow')) return RANGE_PROFILES.LIGHT_CROSSBOW;
  if (name.includes('sling')) return RANGE_PROFILES.SLING;
  if (name.includes('blowgun')) return RANGE_PROFILES.BLOWGUN;
  
  // Thrown weapons (check for "thrown" keyword or specific thrown weapons)
  if (name.includes('thrown') || name.includes('throw')) {
    if (name.includes('dagger')) return RANGE_PROFILES.DAGGER_THROWN;
    if (name.includes('handaxe')) return RANGE_PROFILES.HANDAXE_THROWN;
    if (name.includes('javelin')) return RANGE_PROFILES.JAVELIN_THROWN;
    if (name.includes('dart')) return RANGE_PROFILES.DART_THROWN;
    if (name.includes('spear')) return RANGE_PROFILES.SPEAR_THROWN;
    return RANGE_PROFILES.DAGGER_THROWN; // Default thrown
  }
  if (name === 'javelin') return RANGE_PROFILES.JAVELIN_THROWN;
  if (name === 'dart' || name === 'darts') return RANGE_PROFILES.DART_THROWN;
  
  // Spells/Cantrips
  if (name.includes('fire bolt') || name.includes('firebolt')) return RANGE_PROFILES.FIRE_BOLT;
  if (name.includes('sacred flame')) return RANGE_PROFILES.SACRED_FLAME;
  if (name.includes('eldritch blast')) return RANGE_PROFILES.ELDRITCH_BLAST;
  if (name.includes('ray of frost')) return RANGE_PROFILES.RAY_OF_FROST;
  if (name.includes('chill touch')) return RANGE_PROFILES.CHILL_TOUCH;
  if (name.includes('shocking grasp')) return RANGE_PROFILES.SHOCKING_GRASP;
  if (name.includes('poison spray')) return RANGE_PROFILES.POISON_SPRAY;
  if (name.includes('magic missile')) return RANGE_PROFILES.SPELL_120;
  if (name.includes('guiding bolt')) return RANGE_PROFILES.SPELL_120;
  if (name.includes('inflict wounds')) return RANGE_PROFILES.TOUCH;
  if (name.includes('cure wounds') || name.includes('healing')) return RANGE_PROFILES.TOUCH;
  
  // Reach weapons
  if (name.includes('glaive') || name.includes('halberd') || name.includes('pike') || 
      name.includes('lance') || name.includes('whip') || name.includes('reach')) {
    return RANGE_PROFILES.MELEE_10;
  }
  
  // Default: melee weapon
  return RANGE_PROFILES.MELEE_5;
}

// Determine if an attack uses DEX (ranged) or STR (melee)
export function isRangedAttack(rangeProfile: RangeProfile): boolean {
  return rangeProfile.type === 'ranged' || rangeProfile.type === 'thrown' || rangeProfile.type === 'spell';
}

// Get the ideal distance for a creature (melee creatures want to be close, ranged want distance)
export function getIdealDistance(
  attacks: { name: string; range?: RangeProfile }[],
  isBoss?: boolean
): number {
  // Find if creature has any ranged attacks
  const hasRanged = attacks.some(a => {
    const range = a.range ?? getRangeProfileFromAttackName(a.name);
    return isRangedAttack(range);
  });
  
  // Find if creature has melee attacks
  const hasMelee = attacks.some(a => {
    const range = a.range ?? getRangeProfileFromAttackName(a.name);
    return range.type === 'melee' || range.type === 'reach' || range.type === 'touch';
  });
  
  // Bosses with ranged prefer mid-range
  if (isBoss && hasRanged) {
    return 30; // 6 hexes - close enough to use abilities but not in melee
  }
  
  // Pure ranged creatures prefer to stay at range
  if (hasRanged && !hasMelee) {
    return 40; // 8 hexes
  }
  
  // Mixed or melee creatures want to be in melee
  return 5; // 1 hex - adjacent
}

// Attack interface with range (to be used in combat)
export interface RangedAttack {
  name: string;
  damage: string;
  toHit: number;
  range: RangeProfile;
}

// Convert basic attack to ranged attack
export function addRangeToAttack(attack: { name: string; damage: string; toHit: number }): RangedAttack {
  return {
    ...attack,
    range: getRangeProfileFromAttackName(attack.name),
  };
}
