// Unified Class Ability Registry - Single Source of Truth for All Class Features
// D&D 5E PHB-compliant class abilities available in combat and exploration

export type ActionType = 'action' | 'bonus_action' | 'reaction' | 'free' | 'special';
export type RestType = 'short' | 'long' | 'unlimited';
export type AbilityCategory = 'offensive' | 'defensive' | 'utility' | 'healing' | 'movement' | 'buff' | 'control';

export interface ClassAbilityEntry {
  id: string;
  name: string;
  class: string;
  subclass?: string;
  level: number;
  actionType: ActionType;
  restType: RestType;
  resourceKey?: string;
  category: AbilityCategory;
  description: string;
  range?: string;
  usesFormula?: string; // e.g., "proficiency_bonus", "cha_mod", "level / 2"
  damageFormula?: string; // e.g., "ceil(level/2)d6"
  healingFormula?: string;
  condition?: string; // Condition applied to target
  selfCondition?: string; // Condition applied to self
  requiresWeaponAttack?: boolean;
  requiresAdvantage?: boolean;
  requiresTarget?: boolean;
  targetType?: 'self' | 'ally' | 'enemy' | 'any';
}

// Helper to calculate Sneak Attack dice
export function getSneakAttackDice(rogueLevel: number): number {
  return Math.ceil(rogueLevel / 2);
}

// Helper to calculate Rage damage bonus
export function getRageDamageBonus(barbarianLevel: number): number {
  if (barbarianLevel >= 16) return 4;
  if (barbarianLevel >= 9) return 3;
  return 2;
}

// Helper to calculate Rage uses per long rest
export function getRageUses(barbarianLevel: number): number {
  if (barbarianLevel >= 20) return Infinity; // Unlimited at 20
  if (barbarianLevel >= 17) return 6;
  if (barbarianLevel >= 12) return 5;
  if (barbarianLevel >= 6) return 4;
  if (barbarianLevel >= 3) return 3;
  return 2;
}

// Helper to calculate Bardic Inspiration die size
export function getBardicInspirationDie(bardLevel: number): number {
  if (bardLevel >= 15) return 12;
  if (bardLevel >= 10) return 10;
  if (bardLevel >= 5) return 8;
  return 6;
}

// Helper to calculate Lay on Hands pool
export function getLayOnHandsPool(paladinLevel: number): number {
  return paladinLevel * 5;
}

// Helper to calculate Divine Smite damage
export function getDivineSmiteDamage(slotLevel: number, isUndead: boolean = false): string {
  const baseDice = Math.min(2 + (slotLevel - 1), 5);
  const totalDice = isUndead ? Math.min(baseDice + 1, 6) : baseDice;
  return `${totalDice}d8`;
}

// Helper to calculate Ki points
export function getKiPoints(monkLevel: number): number {
  if (monkLevel < 2) return 0;
  return monkLevel;
}

// Helper to calculate Sorcery points
export function getSorceryPoints(sorcererLevel: number): number {
  if (sorcererLevel < 2) return 0;
  return sorcererLevel;
}

// Helper to calculate Martial Arts die
export function getMartialArtsDie(monkLevel: number): number {
  if (monkLevel >= 17) return 10;
  if (monkLevel >= 11) return 8;
  if (monkLevel >= 5) return 6;
  return 4;
}

// ============= FIGHTER ABILITIES =============
const FIGHTER_ABILITIES: ClassAbilityEntry[] = [
  {
    id: 'second-wind',
    name: 'Second Wind',
    class: 'Fighter',
    level: 1,
    actionType: 'bonus_action',
    restType: 'short',
    resourceKey: 'secondWind',
    category: 'healing',
    description: 'You have a limited well of stamina. Use a bonus action to regain 1d10 + Fighter level hit points.',
    range: 'Self',
    healingFormula: '1d10+level',
    targetType: 'self',
  },
  {
    id: 'action-surge',
    name: 'Action Surge',
    class: 'Fighter',
    level: 2,
    actionType: 'free',
    restType: 'short',
    resourceKey: 'actionSurge',
    category: 'utility',
    description: 'You can push yourself beyond your normal limits. Gain an additional action this turn.',
    range: 'Self',
    targetType: 'self',
  },
  {
    id: 'indomitable',
    name: 'Indomitable',
    class: 'Fighter',
    level: 9,
    actionType: 'reaction',
    restType: 'long',
    resourceKey: 'indomitable',
    category: 'defensive',
    description: 'Reroll a failed saving throw. You must use the new roll.',
    range: 'Self',
    targetType: 'self',
  },
];

// ============= BARBARIAN ABILITIES =============
const BARBARIAN_ABILITIES: ClassAbilityEntry[] = [
  {
    id: 'rage',
    name: 'Rage',
    class: 'Barbarian',
    level: 1,
    actionType: 'bonus_action',
    restType: 'long',
    resourceKey: 'rageUses',
    category: 'buff',
    description: 'Enter a rage as a bonus action. Gain advantage on STR checks/saves, bonus melee damage, and resistance to bludgeoning, piercing, and slashing damage.',
    range: 'Self',
    selfCondition: 'raging',
    targetType: 'self',
  },
  {
    id: 'reckless-attack',
    name: 'Reckless Attack',
    class: 'Barbarian',
    level: 2,
    actionType: 'special',
    restType: 'unlimited',
    category: 'offensive',
    description: 'When you make your first attack on your turn, you can attack recklessly. Gain advantage on melee weapon attacks using STR, but attacks against you have advantage until your next turn.',
    range: 'Self',
    requiresWeaponAttack: true,
    targetType: 'self',
  },
  {
    id: 'danger-sense',
    name: 'Danger Sense',
    class: 'Barbarian',
    level: 2,
    actionType: 'reaction',
    restType: 'unlimited',
    category: 'defensive',
    description: 'You have advantage on Dexterity saving throws against effects you can see.',
    range: 'Self',
    targetType: 'self',
  },
  {
    id: 'feral-instinct',
    name: 'Feral Instinct',
    class: 'Barbarian',
    level: 7,
    actionType: 'special',
    restType: 'unlimited',
    category: 'utility',
    description: 'Advantage on initiative. If surprised, you can act normally if you rage first.',
    range: 'Self',
    targetType: 'self',
  },
  {
    id: 'brutal-critical',
    name: 'Brutal Critical',
    class: 'Barbarian',
    level: 9,
    actionType: 'special',
    restType: 'unlimited',
    category: 'offensive',
    description: 'Roll one additional weapon damage die when determining extra damage for a critical hit with a melee attack.',
    range: 'Self',
    requiresWeaponAttack: true,
    targetType: 'self',
  },
  {
    id: 'relentless-rage',
    name: 'Relentless Rage',
    class: 'Barbarian',
    level: 11,
    actionType: 'reaction',
    restType: 'unlimited',
    category: 'defensive',
    description: 'If you drop to 0 hit points while raging, make a DC 10 Constitution save to drop to 1 HP instead. DC increases by 5 each time.',
    range: 'Self',
    targetType: 'self',
  },
];

// ============= ROGUE ABILITIES =============
const ROGUE_ABILITIES: ClassAbilityEntry[] = [
  {
    id: 'sneak-attack',
    name: 'Sneak Attack',
    class: 'Rogue',
    level: 1,
    actionType: 'special',
    restType: 'unlimited',
    category: 'offensive',
    description: 'Once per turn, deal extra damage to a creature you hit with a finesse or ranged weapon if you have advantage, or if another enemy of the target is within 5 feet.',
    range: 'Self',
    damageFormula: 'ceil(level/2)d6',
    requiresAdvantage: true,
    requiresWeaponAttack: true,
    targetType: 'enemy',
  },
  {
    id: 'cunning-action',
    name: 'Cunning Action',
    class: 'Rogue',
    level: 2,
    actionType: 'bonus_action',
    restType: 'unlimited',
    category: 'movement',
    description: 'Take a bonus action to Dash, Disengage, or Hide.',
    range: 'Self',
    targetType: 'self',
  },
  {
    id: 'hide',
    name: 'Hide',
    class: 'Rogue',
    level: 2,
    actionType: 'bonus_action',
    restType: 'unlimited',
    category: 'utility',
    description: 'Make a Dexterity (Stealth) check to become hidden. Attacks from hidden have advantage.',
    range: 'Self',
    selfCondition: 'hidden',
    targetType: 'self',
  },
  {
    id: 'uncanny-dodge',
    name: 'Uncanny Dodge',
    class: 'Rogue',
    level: 5,
    actionType: 'reaction',
    restType: 'unlimited',
    category: 'defensive',
    description: 'When an attacker you can see hits you with an attack, use your reaction to halve the damage.',
    range: 'Self',
    targetType: 'self',
  },
  {
    id: 'evasion',
    name: 'Evasion',
    class: 'Rogue',
    level: 7,
    actionType: 'special',
    restType: 'unlimited',
    category: 'defensive',
    description: 'When subjected to an effect that allows a Dexterity save for half damage, take no damage on success, half on failure.',
    range: 'Self',
    targetType: 'self',
  },
];

// ============= PALADIN ABILITIES =============
const PALADIN_ABILITIES: ClassAbilityEntry[] = [
  {
    id: 'lay-on-hands',
    name: 'Lay on Hands',
    class: 'Paladin',
    level: 1,
    actionType: 'action',
    restType: 'long',
    resourceKey: 'layOnHandsPool',
    category: 'healing',
    description: 'You have a pool of healing power equal to Paladin level x 5. Touch a creature to restore HP from this pool.',
    range: 'Touch',
    healingFormula: 'pool',
    requiresTarget: true,
    targetType: 'ally',
  },
  {
    id: 'divine-sense',
    name: 'Divine Sense',
    class: 'Paladin',
    level: 1,
    actionType: 'action',
    restType: 'long',
    resourceKey: 'divineSense',
    category: 'utility',
    usesFormula: '1+cha_mod',
    description: 'Detect celestials, fiends, and undead within 60 feet.',
    range: '60 feet',
    targetType: 'self',
  },
  {
    id: 'divine-smite',
    name: 'Divine Smite',
    class: 'Paladin',
    level: 2,
    actionType: 'special',
    restType: 'unlimited',
    category: 'offensive',
    description: 'When you hit with a melee weapon attack, expend a spell slot to deal 2d8 radiant damage (+1d8 per slot level above 1st, max 5d8). +1d8 vs undead/fiends.',
    range: 'Self',
    damageFormula: '(2+slotLevel-1)d8',
    requiresWeaponAttack: true,
    targetType: 'enemy',
  },
  {
    id: 'aura-of-protection',
    name: 'Aura of Protection',
    class: 'Paladin',
    level: 6,
    actionType: 'special',
    restType: 'unlimited',
    category: 'buff',
    description: 'You and allies within 10 feet gain a bonus to saving throws equal to your Charisma modifier (minimum +1).',
    range: '10 feet',
    targetType: 'ally',
  },
  {
    id: 'cleansing-touch',
    name: 'Cleansing Touch',
    class: 'Paladin',
    level: 14,
    actionType: 'action',
    restType: 'long',
    resourceKey: 'cleansingTouch',
    category: 'healing',
    usesFormula: 'cha_mod',
    description: 'End one spell on yourself or a willing creature you touch.',
    range: 'Touch',
    requiresTarget: true,
    targetType: 'ally',
  },
];

// ============= CLERIC ABILITIES =============
const CLERIC_ABILITIES: ClassAbilityEntry[] = [
  {
    id: 'channel-divinity-turn-undead',
    name: 'Turn Undead',
    class: 'Cleric',
    level: 2,
    actionType: 'action',
    restType: 'short',
    resourceKey: 'channelDivinity',
    category: 'control',
    description: 'Present your holy symbol. Each undead within 30 feet must make a Wisdom save or be turned for 1 minute.',
    range: '30 feet',
    targetType: 'enemy',
  },
  {
    id: 'destroy-undead',
    name: 'Destroy Undead',
    class: 'Cleric',
    level: 5,
    actionType: 'special',
    restType: 'unlimited',
    category: 'offensive',
    description: 'When an undead fails its save against Turn Undead, it is instantly destroyed if its CR is low enough.',
    range: '30 feet',
    targetType: 'enemy',
  },
  {
    id: 'divine-intervention',
    name: 'Divine Intervention',
    class: 'Cleric',
    level: 10,
    actionType: 'action',
    restType: 'long',
    resourceKey: 'divineIntervention',
    category: 'utility',
    description: 'Implore your deity for aid. Roll percentile dice; if the number is equal to or less than your cleric level, the deity intervenes.',
    range: 'Self',
    targetType: 'self',
  },
];

// ============= WIZARD/SORCERER ABILITIES =============
const ARCANE_ABILITIES: ClassAbilityEntry[] = [
  {
    id: 'arcane-recovery',
    name: 'Arcane Recovery',
    class: 'Wizard',
    level: 1,
    actionType: 'special',
    restType: 'long',
    resourceKey: 'arcaneRecovery',
    category: 'utility',
    description: 'During a short rest, recover spell slots with a combined level equal to or less than half your wizard level (rounded up).',
    range: 'Self',
    targetType: 'self',
  },
  {
    id: 'font-of-magic',
    name: 'Font of Magic',
    class: 'Sorcerer',
    level: 2,
    actionType: 'bonus_action',
    restType: 'long',
    resourceKey: 'sorceryPoints',
    category: 'utility',
    description: 'You have sorcery points equal to your sorcerer level. Convert spell slots to sorcery points or vice versa.',
    range: 'Self',
    targetType: 'self',
  },
  {
    id: 'metamagic',
    name: 'Metamagic',
    class: 'Sorcerer',
    level: 3,
    actionType: 'special',
    restType: 'unlimited',
    resourceKey: 'sorceryPoints',
    category: 'utility',
    description: 'Spend sorcery points to modify spells (Quickened, Twinned, Subtle, etc.).',
    range: 'Self',
    targetType: 'self',
  },
];

// ============= BARD ABILITIES =============
const BARD_ABILITIES: ClassAbilityEntry[] = [
  {
    id: 'bardic-inspiration',
    name: 'Bardic Inspiration',
    class: 'Bard',
    level: 1,
    actionType: 'bonus_action',
    restType: 'long',
    resourceKey: 'bardicInspiration',
    usesFormula: 'cha_mod',
    category: 'buff',
    description: 'Grant one creature a Bardic Inspiration die (d6, scaling with level) to add to an ability check, attack roll, or saving throw.',
    range: '60 feet',
    requiresTarget: true,
    targetType: 'ally',
  },
  {
    id: 'song-of-rest',
    name: 'Song of Rest',
    class: 'Bard',
    level: 2,
    actionType: 'special',
    restType: 'unlimited',
    category: 'healing',
    description: 'During a short rest, you and allies who spend Hit Dice regain extra HP (1d6, scaling).',
    range: 'Self',
    healingFormula: '1d6',
    targetType: 'ally',
  },
  {
    id: 'countercharm',
    name: 'Countercharm',
    class: 'Bard',
    level: 6,
    actionType: 'action',
    restType: 'unlimited',
    category: 'buff',
    description: 'Perform for 1 minute. You and allies within 30 feet have advantage on saves against being frightened or charmed.',
    range: '30 feet',
    targetType: 'ally',
  },
];

// ============= MONK ABILITIES =============
const MONK_ABILITIES: ClassAbilityEntry[] = [
  {
    id: 'flurry-of-blows',
    name: 'Flurry of Blows',
    class: 'Monk',
    level: 2,
    actionType: 'bonus_action',
    restType: 'unlimited',
    resourceKey: 'kiPoints',
    category: 'offensive',
    description: 'Immediately after taking the Attack action, spend 1 ki point to make two unarmed strikes as a bonus action.',
    range: 'Melee',
    targetType: 'enemy',
  },
  {
    id: 'patient-defense',
    name: 'Patient Defense',
    class: 'Monk',
    level: 2,
    actionType: 'bonus_action',
    restType: 'unlimited',
    resourceKey: 'kiPoints',
    category: 'defensive',
    description: 'Spend 1 ki point to take the Dodge action as a bonus action.',
    range: 'Self',
    targetType: 'self',
  },
  {
    id: 'step-of-the-wind',
    name: 'Step of the Wind',
    class: 'Monk',
    level: 2,
    actionType: 'bonus_action',
    restType: 'unlimited',
    resourceKey: 'kiPoints',
    category: 'movement',
    description: 'Spend 1 ki point to take the Disengage or Dash action as a bonus action, and your jump distance is doubled.',
    range: 'Self',
    targetType: 'self',
  },
  {
    id: 'stunning-strike',
    name: 'Stunning Strike',
    class: 'Monk',
    level: 5,
    actionType: 'special',
    restType: 'unlimited',
    resourceKey: 'kiPoints',
    category: 'control',
    description: 'When you hit with a melee weapon attack, spend 1 ki point. Target must make a Constitution save or be stunned until the end of your next turn.',
    range: 'Melee',
    condition: 'stunned',
    requiresWeaponAttack: true,
    targetType: 'enemy',
  },
  {
    id: 'stillness-of-mind',
    name: 'Stillness of Mind',
    class: 'Monk',
    level: 7,
    actionType: 'action',
    restType: 'unlimited',
    category: 'utility',
    description: 'Use your action to end one effect causing you to be charmed or frightened.',
    range: 'Self',
    targetType: 'self',
  },
];

// ============= RANGER ABILITIES =============
const RANGER_ABILITIES: ClassAbilityEntry[] = [
  {
    id: 'favored-enemy',
    name: 'Favored Enemy',
    class: 'Ranger',
    level: 1,
    actionType: 'special',
    restType: 'unlimited',
    category: 'offensive',
    description: 'You have advantage on Wisdom (Survival) checks to track your favored enemies and Intelligence checks to recall information about them.',
    range: 'Self',
    targetType: 'self',
  },
  {
    id: 'natural-explorer',
    name: 'Natural Explorer',
    class: 'Ranger',
    level: 1,
    actionType: 'special',
    restType: 'unlimited',
    category: 'utility',
    description: 'You are adept at traveling and surviving in your chosen terrain type.',
    range: 'Self',
    targetType: 'self',
  },
  {
    id: 'primeval-awareness',
    name: 'Primeval Awareness',
    class: 'Ranger',
    level: 3,
    actionType: 'action',
    restType: 'unlimited',
    resourceKey: 'spellSlot',
    category: 'utility',
    description: 'Expend a spell slot to sense the presence of certain creature types within 1 mile (6 miles in favored terrain).',
    range: '1 mile',
    targetType: 'self',
  },
  {
    id: 'hide-in-plain-sight',
    name: 'Hide in Plain Sight',
    class: 'Ranger',
    level: 10,
    actionType: 'action',
    restType: 'unlimited',
    category: 'utility',
    description: 'Spend 1 minute creating camouflage. Gain +10 to Dexterity (Stealth) checks while remaining still.',
    range: 'Self',
    selfCondition: 'camouflaged',
    targetType: 'self',
  },
  {
    id: 'vanish',
    name: 'Vanish',
    class: 'Ranger',
    level: 14,
    actionType: 'bonus_action',
    restType: 'unlimited',
    category: 'utility',
    description: 'You can use the Hide action as a bonus action on your turn. Also, you can\'t be tracked by nonmagical means unless you choose to leave a trail.',
    range: 'Self',
    selfCondition: 'hidden',
    targetType: 'self',
  },
];

// ============= WARLOCK ABILITIES =============
const WARLOCK_ABILITIES: ClassAbilityEntry[] = [
  {
    id: 'eldritch-invocations',
    name: 'Eldritch Invocations',
    class: 'Warlock',
    level: 2,
    actionType: 'special',
    restType: 'unlimited',
    category: 'utility',
    description: 'You gain eldritch invocations, fragments of forbidden knowledge that imbue you with an abiding magical ability.',
    range: 'Self',
    targetType: 'self',
  },
  {
    id: 'pact-boon',
    name: 'Pact Boon',
    class: 'Warlock',
    level: 3,
    actionType: 'special',
    restType: 'unlimited',
    category: 'utility',
    description: 'Your otherworldly patron bestows a gift upon you (Pact of the Chain/Blade/Tome).',
    range: 'Self',
    targetType: 'self',
  },
  {
    id: 'mystic-arcanum',
    name: 'Mystic Arcanum',
    class: 'Warlock',
    level: 11,
    actionType: 'action',
    restType: 'long',
    resourceKey: 'mysticArcanum',
    category: 'utility',
    description: 'You can cast a high-level spell once without expending a spell slot.',
    range: 'Varies',
    targetType: 'self',
  },
];

// ============= DRUID ABILITIES =============
const DRUID_ABILITIES: ClassAbilityEntry[] = [
  {
    id: 'wild-shape',
    name: 'Wild Shape',
    class: 'Druid',
    level: 2,
    actionType: 'action',
    restType: 'short',
    resourceKey: 'wildShape',
    category: 'utility',
    description: 'Magically assume the shape of a beast you have seen before. You can use this feature twice between short rests.',
    range: 'Self',
    targetType: 'self',
  },
  {
    id: 'timeless-body',
    name: 'Timeless Body',
    class: 'Druid',
    level: 18,
    actionType: 'special',
    restType: 'unlimited',
    category: 'utility',
    description: 'The primal magic you wield causes you to age more slowly.',
    range: 'Self',
    targetType: 'self',
  },
];

// ============= COMBAT ACTIONS (Available to all classes) =============
const COMBAT_ACTIONS: ClassAbilityEntry[] = [
  {
    id: 'attack',
    name: 'Attack',
    class: 'All',
    level: 1,
    actionType: 'action',
    restType: 'unlimited',
    category: 'offensive',
    description: 'Make a melee or ranged attack against a creature.',
    range: 'Weapon range',
    requiresTarget: true,
    targetType: 'enemy',
  },
  {
    id: 'dash',
    name: 'Dash',
    class: 'All',
    level: 1,
    actionType: 'action',
    restType: 'unlimited',
    category: 'movement',
    description: 'You gain extra movement equal to your speed for the current turn.',
    range: 'Self',
    targetType: 'self',
  },
  {
    id: 'disengage',
    name: 'Disengage',
    class: 'All',
    level: 1,
    actionType: 'action',
    restType: 'unlimited',
    category: 'movement',
    description: 'Your movement doesn\'t provoke opportunity attacks for the rest of the turn.',
    range: 'Self',
    targetType: 'self',
  },
  {
    id: 'dodge',
    name: 'Dodge',
    class: 'All',
    level: 1,
    actionType: 'action',
    restType: 'unlimited',
    category: 'defensive',
    description: 'Until the start of your next turn, attacks against you have disadvantage, and you make Dexterity saving throws with advantage.',
    range: 'Self',
    selfCondition: 'dodging',
    targetType: 'self',
  },
  {
    id: 'hide-action',
    name: 'Hide',
    class: 'All',
    level: 1,
    actionType: 'action',
    restType: 'unlimited',
    category: 'utility',
    description: 'Make a Dexterity (Stealth) check to become hidden. Attacks from hidden have advantage.',
    range: 'Self',
    selfCondition: 'hidden',
    targetType: 'self',
  },
  {
    id: 'help',
    name: 'Help',
    class: 'All',
    level: 1,
    actionType: 'action',
    restType: 'unlimited',
    category: 'buff',
    description: 'Aid an ally in attacking a creature or on an ability check. The ally gains advantage.',
    range: '5 feet',
    requiresTarget: true,
    targetType: 'ally',
  },
  {
    id: 'ready',
    name: 'Ready',
    class: 'All',
    level: 1,
    actionType: 'action',
    restType: 'unlimited',
    category: 'utility',
    description: 'Prepare to take an action later when a specific trigger occurs.',
    range: 'Self',
    targetType: 'self',
  },
  {
    id: 'use-object',
    name: 'Use Object',
    class: 'All',
    level: 1,
    actionType: 'action',
    restType: 'unlimited',
    category: 'utility',
    description: 'Interact with an object (drink a potion, use an item, etc.).',
    range: 'Self',
    targetType: 'self',
  },
  {
    id: 'shove',
    name: 'Shove',
    class: 'All',
    level: 1,
    actionType: 'action',
    restType: 'unlimited',
    category: 'control',
    description: 'Attempt to knock a creature prone or push it 5 feet away. Make a contested Athletics check.',
    range: '5 feet',
    condition: 'prone',
    requiresTarget: true,
    targetType: 'enemy',
  },
  {
    id: 'grapple',
    name: 'Grapple',
    class: 'All',
    level: 1,
    actionType: 'action',
    restType: 'unlimited',
    category: 'control',
    description: 'Attempt to grapple a creature. Make a contested Athletics check vs their Athletics or Acrobatics.',
    range: '5 feet',
    condition: 'grappled',
    requiresTarget: true,
    targetType: 'enemy',
  },
];

// ============= CONSOLIDATED ABILITY REGISTRY =============
const allAbilities = [
  ...FIGHTER_ABILITIES,
  ...BARBARIAN_ABILITIES,
  ...ROGUE_ABILITIES,
  ...PALADIN_ABILITIES,
  ...CLERIC_ABILITIES,
  ...ARCANE_ABILITIES,
  ...BARD_ABILITIES,
  ...MONK_ABILITIES,
  ...RANGER_ABILITIES,
  ...WARLOCK_ABILITIES,
  ...DRUID_ABILITIES,
  ...COMBAT_ACTIONS,
];

export const CLASS_ABILITY_REGISTRY: Record<string, ClassAbilityEntry> = {};

for (const ability of allAbilities) {
  CLASS_ABILITY_REGISTRY[ability.id] = ability;
}

// ============= HELPER FUNCTIONS =============

export function getAbilityById(id: string): ClassAbilityEntry | undefined {
  return CLASS_ABILITY_REGISTRY[id];
}

export function getAbilitiesByClass(className: string): ClassAbilityEntry[] {
  const normalizedClass = className.toLowerCase();
  return Object.values(CLASS_ABILITY_REGISTRY).filter(
    ability => ability.class.toLowerCase() === normalizedClass || ability.class === 'All'
  );
}

export function getAbilitiesForCharacter(className: string, level: number): ClassAbilityEntry[] {
  return getAbilitiesByClass(className).filter(ability => ability.level <= level);
}

export function getCombatActions(): ClassAbilityEntry[] {
  return Object.values(CLASS_ABILITY_REGISTRY).filter(ability => ability.class === 'All');
}

export function getAbilitiesByActionType(actionType: ActionType): ClassAbilityEntry[] {
  return Object.values(CLASS_ABILITY_REGISTRY).filter(ability => ability.actionType === actionType);
}

export function getAbilitiesByCategory(category: AbilityCategory): ClassAbilityEntry[] {
  return Object.values(CLASS_ABILITY_REGISTRY).filter(ability => ability.category === category);
}

export function getBonusActions(className: string, level: number): ClassAbilityEntry[] {
  return getAbilitiesForCharacter(className, level).filter(ability => ability.actionType === 'bonus_action');
}

export function getReactions(className: string, level: number): ClassAbilityEntry[] {
  return getAbilitiesForCharacter(className, level).filter(ability => ability.actionType === 'reaction');
}
