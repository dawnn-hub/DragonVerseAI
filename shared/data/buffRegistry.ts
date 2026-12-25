/**
 * D&D 5E Buff/Debuff Registry
 * Pre-defined conditions for common buff and debuff spells
 * These can be applied via spells, abilities, or items
 */

import type { ActiveCondition, ConditionEffects } from '../rulesEngine/CombatStateMachine';
import type { DamageTypeId } from '../damageTypes';

export interface BuffDefinition {
  id: string;
  name: string;
  icon: string;
  isDebuff: boolean;
  defaultDuration: number;
  concentration?: boolean;
  effects: ConditionEffects;
  description: string;
}

/**
 * Creates an ActiveCondition from a buff definition
 */
export function createBuffCondition(
  buffId: string,
  source: string,
  durationOverride?: number
): ActiveCondition | null {
  const buff = BUFF_REGISTRY[buffId];
  if (!buff) return null;
  
  return {
    id: buffId,
    name: buff.name,
    icon: buff.icon,
    source,
    duration: durationOverride ?? buff.defaultDuration,
    isDebuff: buff.isDebuff,
    effects: buff.effects,
  };
}

/**
 * Registry of all D&D 5E buff and debuff effects
 */
export const BUFF_REGISTRY: Record<string, BuffDefinition> = {
  // ============= BUFF SPELLS =============
  
  beacon_of_hope: {
    id: 'beacon_of_hope',
    name: 'Beacon of Hope',
    icon: '☀️',
    isDebuff: false,
    defaultDuration: 10,
    concentration: true,
    effects: {},
    description: 'Advantage on Wisdom and death saves. Healing restores the maximum possible HP.',
  },

  bless: {
    id: 'bless',
    name: 'Bless',
    icon: '✨',
    isDebuff: false,
    defaultDuration: 10,
    concentration: true,
    effects: {
      attackBonus: 1,
      savingThrowBonus: 1,
    },
    description: 'Add 1d4 to attack rolls and saving throws.',
  },
  
  shield_of_faith: {
    id: 'shield_of_faith',
    name: 'Shield of Faith',
    icon: '🛡️',
    isDebuff: false,
    defaultDuration: 10,
    concentration: true,
    effects: {
      acBonus: 2,
    },
    description: '+2 bonus to AC.',
  },
  
  protection_from_evil: {
    id: 'protection_from_evil',
    name: 'Protection from Evil and Good',
    icon: '☀️',
    isDebuff: false,
    defaultDuration: 10,
    concentration: true,
    effects: {
      advantage: ['save'],
    },
    description: 'Aberrations, celestials, elementals, fey, fiends, and undead have disadvantage on attacks against you.',
  },
  
  freedom_of_movement: {
    id: 'freedom_of_movement',
    name: 'Freedom of Movement',
    icon: '↗',
    isDebuff: false,
    defaultDuration: 600,
    concentration: false,
    effects: {},
    description: 'Ignore difficult terrain and magical speed reductions, paralysis and restraints.',
  },

  darkvision: {
    id: 'darkvision',
    name: 'Darkvision',
    icon: '👁️',
    isDebuff: false,
    defaultDuration: 4800,
    concentration: false,
    effects: {},
    description: 'Darkvision out to 60 feet for 8 hours.',
  },

  heroism: {
    id: 'heroism',
    name: 'Heroism',
    icon: '⚔️',
    isDebuff: false,
    defaultDuration: 10,
    concentration: true,
    effects: {
      temporaryHp: 5,
    },
    description: 'Gain temporary HP equal to spellcasting modifier each round. Immune to frightened.',
  },
  
  aid: {
    id: 'aid',
    name: 'Aid',
    icon: '❤️',
    isDebuff: false,
    defaultDuration: 80,
    concentration: false,
    effects: {},
    description: 'Max HP and current HP increase by 5 for 8 hours.',
  },
  
  barkskin: {
    id: 'barkskin',
    name: 'Barkskin',
    icon: '🌳',
    isDebuff: false,
    defaultDuration: 10,
    concentration: true,
    effects: {
      acBonus: 16,
    },
    description: 'AC cannot be less than 16.',
  },
  
  protection_from_poison: {
    id: 'protection_from_poison',
    name: 'Protection from Poison',
    icon: '💚',
    isDebuff: false,
    defaultDuration: 10,
    concentration: false,
    effects: {
      resistances: ['poison'],
      advantage: ['save'],
    },
    description: 'Resistance to poison damage, advantage on saves against poison.',
  },
  
  haste: {
    id: 'haste',
    name: 'Haste',
    icon: '⚡',
    isDebuff: false,
    defaultDuration: 10,
    concentration: true,
    effects: {
      acBonus: 2,
      advantage: ['save'],
      speedModifier: 2,
    },
    description: 'Speed doubled, +2 AC, advantage on DEX saves, additional action.',
  },
  
  stoneskin: {
    id: 'stoneskin',
    name: 'Stoneskin',
    icon: '🪨',
    isDebuff: false,
    defaultDuration: 10,
    concentration: true,
    effects: {
      resistances: ['bludgeoning', 'piercing', 'slashing'],
    },
    description: 'Resistance to nonmagical bludgeoning, piercing, and slashing damage.',
  },
  
  greater_invisibility: {
    id: 'greater_invisibility',
    name: 'Greater Invisibility',
    icon: '👻',
    isDebuff: false,
    defaultDuration: 10,
    concentration: true,
    effects: {
      advantage: ['attack'],
    },
    description: 'Invisible. Attack rolls against you have disadvantage, your attacks have advantage.',
  },
  
  fire_shield: {
    id: 'fire_shield',
    name: 'Fire Shield',
    icon: '🔥',
    isDebuff: false,
    defaultDuration: 10,
    concentration: false,
    effects: {
      resistances: ['cold'],
      extraDamageTaken: { dice: '2d8', type: 'fire' },
    },
    description: 'Resistance to cold damage. Attackers within 5 ft take 2d8 fire damage.',
  },
  
  armor_of_agathys: {
    id: 'armor_of_agathys',
    name: 'Armor of Agathys',
    icon: '❄️',
    isDebuff: false,
    defaultDuration: 10,
    concentration: false,
    effects: {
      temporaryHp: 5,
    },
    description: 'Gain 5 temp HP. While you have temp HP, melee attackers take 5 cold damage.',
  },
  
  mage_armor: {
    id: 'mage_armor',
    name: 'Mage Armor',
    icon: '🔮',
    isDebuff: false,
    defaultDuration: 80,
    concentration: false,
    effects: {
      acBonus: 13,
    },
    description: 'Base AC becomes 13 + DEX modifier.',
  },
  
  // ============= DEBUFF SPELLS =============
  
  bane: {
    id: 'bane',
    name: 'Bane',
    icon: '💀',
    isDebuff: true,
    defaultDuration: 10,
    concentration: true,
    effects: {
      attackBonus: -1,
      savingThrowBonus: -1,
    },
    description: 'Subtract 1d4 from attack rolls and saving throws.',
  },
  
  hex: {
    id: 'hex',
    name: 'Hex',
    icon: '🎯',
    isDebuff: true,
    defaultDuration: 10,
    concentration: true,
    effects: {
      extraDamageTaken: { dice: '1d6', type: 'necrotic' },
      disadvantage: ['ability'],
    },
    description: 'Take extra 1d6 necrotic damage on hits. Disadvantage on one ability check.',
  },
  
  hunters_mark: {
    id: 'hunters_mark',
    name: "Hunter's Mark",
    icon: '🏹',
    isDebuff: true,
    defaultDuration: 10,
    concentration: true,
    effects: {
      extraDamageTaken: { dice: '1d6', type: 'force' },
    },
    description: 'Take extra 1d6 damage from hunter\'s attacks.',
  },
  
  faerie_fire: {
    id: 'faerie_fire',
    name: 'Faerie Fire',
    icon: '✨',
    isDebuff: true,
    defaultDuration: 10,
    concentration: true,
    effects: {
      disadvantage: ['attack'],
    },
    description: 'Outlined in light. Cannot benefit from invisibility. Attacks against have advantage.',
  },
  
  hold_person: {
    id: 'hold_person',
    name: 'Hold Person',
    icon: '⛓️',
    isDebuff: true,
    defaultDuration: 10,
    concentration: true,
    effects: {},
    description: 'Paralyzed. Auto-fail STR/DEX saves. Attacks have advantage. Melee hits are crits.',
  },
  
  blindness: {
    id: 'blindness',
    name: 'Blindness',
    icon: '👁️',
    isDebuff: true,
    defaultDuration: 10,
    concentration: false,
    effects: {
      disadvantage: ['attack'],
    },
    description: 'Blinded. Auto-fail sight checks. Attacks have disadvantage. Attacks against have advantage.',
  },
  
  slow: {
    id: 'slow',
    name: 'Slow',
    icon: '🐢',
    isDebuff: true,
    defaultDuration: 10,
    concentration: true,
    effects: {
      acBonus: -2,
      savingThrowBonus: -2,
      speedModifier: 0.5,
    },
    description: 'Speed halved. -2 AC and DEX saves. Cannot use reactions. Limited actions.',
  },
  
  bestow_curse: {
    id: 'bestow_curse',
    name: 'Bestow Curse',
    icon: '💢',
    isDebuff: true,
    defaultDuration: 10,
    concentration: true,
    effects: {
      disadvantage: ['attack', 'ability'],
      extraDamageTaken: { dice: '1d8', type: 'necrotic' },
    },
    description: 'Cursed with chosen effect. Disadvantage on checks/saves, or take extra damage.',
  },
  
  // ============= CONDITION-BASED EFFECTS =============
  
  poisoned: {
    id: 'poisoned',
    name: 'Poisoned',
    icon: '🤢',
    isDebuff: true,
    defaultDuration: 10,
    concentration: false,
    effects: {
      disadvantage: ['attack', 'ability'],
    },
    description: 'Disadvantage on attack rolls and ability checks.',
  },
  
  frightened: {
    id: 'frightened',
    name: 'Frightened',
    icon: '😱',
    isDebuff: true,
    defaultDuration: 10,
    concentration: false,
    effects: {
      disadvantage: ['attack', 'ability'],
    },
    description: 'Disadvantage on attacks and ability checks while source of fear is visible.',
  },
  
  burning: {
    id: 'burning',
    name: 'Burning',
    icon: '🔥',
    isDebuff: true,
    defaultDuration: 3,
    concentration: false,
    effects: {
      damagePerRound: { amount: '1d6', type: 'fire' },
    },
    description: 'Take 1d6 fire damage at the start of each turn.',
  },
  
  bleeding: {
    id: 'bleeding',
    name: 'Bleeding',
    icon: '🩸',
    isDebuff: true,
    defaultDuration: 3,
    concentration: false,
    effects: {
      damagePerRound: { amount: '1d4', type: 'slashing' },
    },
    description: 'Take 1d4 slashing damage at the end of each turn.',
  },
  
  regenerating: {
    id: 'regenerating',
    name: 'Regenerating',
    icon: '💗',
    isDebuff: false,
    defaultDuration: 10,
    concentration: false,
    effects: {
      healingPerRound: '1d4',
    },
    description: 'Heal 1d4 HP at the end of each turn.',
  },
  
  rage: {
    id: 'rage',
    name: 'Rage',
    icon: '😤',
    isDebuff: false,
    defaultDuration: 10,
    concentration: false,
    effects: {
      damageBonus: 2,
      resistances: ['bludgeoning', 'piercing', 'slashing'],
      advantage: ['attack'],
    },
    description: '+2 damage, resistance to physical damage, advantage on STR checks/saves.',
  },
  
  blessed_weapon: {
    id: 'blessed_weapon',
    name: 'Divine Favor',
    icon: '⚔️',
    isDebuff: false,
    defaultDuration: 10,
    concentration: true,
    effects: {
      extraDamageOnHit: { dice: '1d4', type: 'radiant' },
    },
    description: 'Weapon attacks deal an extra 1d4 radiant damage.',
  },
  
  sanctuary: {
    id: 'sanctuary',
    name: 'Sanctuary',
    icon: '🕊️',
    isDebuff: false,
    defaultDuration: 10,
    concentration: false,
    effects: {},
    description: 'Creatures must make WIS save to target you with attacks or harmful spells.',
  },
  
  mirror_image: {
    id: 'mirror_image',
    name: 'Mirror Image',
    icon: '👥',
    isDebuff: false,
    defaultDuration: 10,
    concentration: false,
    effects: {
      acBonus: 3,
    },
    description: 'Three illusory duplicates. Attacks may hit duplicates instead of you.',
  },
  
  blur: {
    id: 'blur',
    name: 'Blur',
    icon: '💨',
    isDebuff: false,
    defaultDuration: 10,
    concentration: true,
    effects: {},
    description: 'Attack rolls against you have disadvantage unless attacker has truesight.',
  },
  
  death_ward: {
    id: 'death_ward',
    name: 'Death Ward',
    icon: '💀',
    isDebuff: false,
    defaultDuration: 80,
    concentration: false,
    effects: {},
    description: 'First time you drop to 0 HP, drop to 1 HP instead. Then spell ends.',
  },
  blade_ward: {
    id: 'blade_ward',
    name: 'Blade Ward',
    icon: '🛡️',
    isDebuff: false,
    defaultDuration: 1,
    concentration: false,
    effects: {
      resistances: ['bludgeoning', 'piercing', 'slashing'],
    },
    description: 'You have resistance against bludgeoning, piercing, and slashing damage dealt by weapon attacks until the end of your next turn.',
  },
  true_strike: {
    id: 'true_strike',
    name: 'True Strike',
    icon: '🎯',
    isDebuff: false,
    defaultDuration: 1,
    concentration: true,
    effects: {
      attackBonus: 5,
    },
    description: 'On your next turn, you gain advantage on your first attack roll against the target.',
  },
  resistance_cantrip: {
    id: 'resistance_cantrip',
    name: 'Resistance',
    icon: '✨',
    isDebuff: false,
    defaultDuration: 10,
    concentration: true,
    effects: {
      savingThrowBonus: 4,
    },
    description: 'The target can add a d4 to one saving throw of its choice.',
  },
  guidance: {
    id: 'guidance',
    name: 'Guidance',
    icon: '🙏',
    isDebuff: false,
    defaultDuration: 10,
    concentration: true,
    effects: {},
    description: 'The target can add a d4 to one ability check of its choice.',
  },
  shillelagh: {
    id: 'shillelagh',
    name: 'Shillelagh',
    icon: '🪵',
    isDebuff: false,
    defaultDuration: 10,
    concentration: false,
    effects: {
      damageBonus: 2,
    },
    description: 'Your club or quarterstaff becomes magical, uses spellcasting ability for attacks, and deals 1d8 damage.',
  },
  shield: {
    id: 'shield',
    name: 'Shield',
    icon: '🛡️',
    isDebuff: false,
    defaultDuration: 1,
    concentration: false,
    effects: {
      acBonus: 5,
    },
    description: '+5 bonus to AC until the start of your next turn, including against the triggering attack.',
  },
  see_invisibility: {
    id:"see_invisibility",name:"See Invisibility",icon:"👁",isDebuff:false,
    defaultDuration:600,concentration:false,effects:{},
    description:"Invisible targets can be seen when otherwise visible."
  },
  invisibility: {
    id: 'invisibility',
    name: 'Invisibility',
    icon: '👻',
    isDebuff: false,
    defaultDuration: 60,
    concentration: true,
    effects: {},
    description: 'Target becomes invisible. Spell ends if target attacks or casts a spell. Attackers have disadvantage.',
  },
  fly: {
    id: 'fly',
    name: 'Fly',
    icon: '🦅',
    isDebuff: false,
    defaultDuration: 100,
    concentration: true,
    effects: {},
    description: 'Target gains a flying speed of 60 feet.',
  },
  pass_without_trace: {
    id: 'pass_without_trace',
    name: 'Pass without Trace',
    icon: '🌫️',
    isDebuff: false,
    defaultDuration: 60,
    concentration: true,
    effects: {},
    description: '+10 bonus to Stealth checks and cannot be tracked except by magical means.',
  },
  thunderous_smite: {
    id: 'thunderous_smite',
    name: 'Thunderous Smite',
    icon: '⚡',
    isDebuff: false,
    defaultDuration: 10,
    concentration: true,
    effects: {
      damageBonus: 7,
    },
    description: 'Your next weapon attack deals an extra 2d6 thunder damage and may knock target prone.',
  },
  ensnaring_strike: {
    id: 'ensnaring_strike',
    name: 'Ensnaring Strike',
    icon: '🌿',
    isDebuff: false,
    defaultDuration: 10,
    concentration: true,
    effects: {
      damageBonus: 3,
    },
    description: 'Your next weapon attack restrains the target with thorny vines.',
  },
  enlarge: {
    id: 'enlarge',
    name: 'Enlarge',
    icon: '📈',
    isDebuff: false,
    defaultDuration: 10,
    concentration: true,
    effects: {
      damageBonus: 4,
      attackBonus: 0,
    },
    description: 'Target doubles in size, has advantage on Strength checks, and deals +1d4 damage.',
  },
  reduce: {
    id: 'reduce',
    name: 'Reduce',
    icon: '📉',
    isDebuff: true,
    defaultDuration: 10,
    concentration: true,
    effects: {
      damageBonus: -4,
    },
    description: 'Target halves in size, has disadvantage on Strength checks, and deals -1d4 damage.',
  },
  longstrider: {
    id: 'longstrider',
    name: 'Longstrider',
    icon: '🏃',
    isDebuff: false,
    defaultDuration: 60,
    concentration: false,
    effects: {},
    description: 'Target speed increases by 10 feet.',
  },
  expeditious_retreat: {
    id: 'expeditious_retreat',
    name: 'Expeditious Retreat',
    icon: '💨',
    isDebuff: false,
    defaultDuration: 100,
    concentration: true,
    effects: {},
    description: 'You can take the Dash action as a bonus action on each of your turns.',
  },
  false_life: {
    id: 'false_life',
    name: 'False Life',
    icon: '💀',
    isDebuff: false,
    defaultDuration: 60,
    concentration: false,
    effects: {
      temporaryHp: 8,
    },
    description: 'You gain 1d4+4 temporary hit points.',
  },
};

/**
 * Get condition icon for display
 */
export function getConditionIcon(conditionId: string): string {
  const buff = BUFF_REGISTRY[conditionId];
  if (buff) return buff.icon;
  
  const lowerCaseId = conditionId.toLowerCase();
  const buffByLowerCase = Object.values(BUFF_REGISTRY).find(
    b => b.id.toLowerCase() === lowerCaseId || b.name.toLowerCase() === lowerCaseId
  );
  if (buffByLowerCase) return buffByLowerCase.icon;
  
  const standardIcons: Record<string, string> = {
    blinded: '👁️',
    charmed: '💕',
    deafened: '👂',
    frightened: '😱',
    grappled: '🤜',
    incapacitated: '😵',
    invisible: '👻',
    paralyzed: '⚡',
    petrified: '🪨',
    poisoned: '🤢',
    prone: '🔻',
    restrained: '🔗',
    stunned: '💫',
    unconscious: '💤',
    hidden: '🥷',
    concentration: '🔮',
    rage: '😤',
    dodge: '🔄',
    inspired: '✨',
    blessed: '✨',
    cursed: '💢',
    burning: '🔥',
    bleeding: '🩸',
    frozen: '❄️',
    shocked: '⚡',
    slowed: '🐢',
    hasted: '⚡',
    protected: '🛡️',
    weakened: '📉',
    strengthened: '📈',
  };
  
  const foundIcon = standardIcons[lowerCaseId];
  if (foundIcon) return foundIcon;
  
  if (lowerCaseId.includes('buff') || lowerCaseId.includes('boost') || lowerCaseId.includes('bonus')) {
    return '✨';
  }
  if (lowerCaseId.includes('debuff') || lowerCaseId.includes('curse') || lowerCaseId.includes('hex')) {
    return '💢';
  }
  if (lowerCaseId.includes('damage') || lowerCaseId.includes('dot') || lowerCaseId.includes('burn')) {
    return '🔥';
  }
  if (lowerCaseId.includes('heal') || lowerCaseId.includes('regen')) {
    return '💗';
  }
  
  return '⚪';
}

/**
 * Check if a condition is a buff (positive) or debuff (negative)
 */
export function isBuffCondition(conditionId: string): boolean {
  const buff = BUFF_REGISTRY[conditionId];
  if (buff) return !buff.isDebuff;
  return false;
}

/**
 * Get spell duration in rounds based on spell level and name
 */
export function getSpellDuration(spellName: string, slotLevel: number = 1): number {
  const buff = Object.values(BUFF_REGISTRY).find(
    b => b.id === spellName || b.name.toLowerCase() === spellName.toLowerCase()
  );
  
  if (buff) {
    if (buff.concentration) {
      return Math.min(buff.defaultDuration, 10);
    }
    return buff.defaultDuration;
  }
  
  return 10;
}

/**
 * Maps spell names to buff IDs for automatic condition application
 */
export const SPELL_TO_BUFF_MAP: Record<string, string> = {
  // Cantrips
  'blade ward': 'blade_ward',
  'guidance': 'guidance',
  'resistance': 'resistance_cantrip',
  'true strike': 'true_strike',
  'shillelagh': 'shillelagh',
  
  // 1st Level
  'bless': 'bless',
  'beacon of hope': 'beacon_of_hope',
  'shield of faith': 'shield_of_faith',
  'protection from evil and good': 'protection_from_evil',
  'heroism': 'heroism',
  'mage armor': 'mage_armor',
  'shield': 'shield',
  'armor of agathys': 'armor_of_agathys',
  'divine favor': 'blessed_weapon',
  'sanctuary': 'sanctuary',
  'longstrider': 'longstrider',
  'expeditious retreat': 'expeditious_retreat',
  'false life': 'false_life',
  'thunderous smite': 'thunderous_smite',
  'ensnaring strike': 'ensnaring_strike',
  'hex': 'hex',
  "hunter's mark": 'hunters_mark',
  'bane': 'bane',
  'faerie fire': 'faerie_fire',
  
  // 2nd Level
  'aid': 'aid',
  'barkskin': 'barkskin',
  'protection from poison': 'protection_from_poison',
  'mirror image': 'mirror_image',
  'blur': 'blur',
  'darkvision': 'darkvision',
  'freedom of movement': 'freedom_of_movement',
  'see invisibility': 'see_invisibility',
  'invisibility': 'invisibility',
  'pass without trace': 'pass_without_trace',
  'enlarge/reduce': 'enlarge',
  'enlarge': 'enlarge',
  'reduce': 'reduce',
  'hold monster': 'hold_person',
  'hold person': 'hold_person',
  'blindness': 'blindness',
  'blindness/deafness': 'blindness',
  
  // 3rd Level
  'haste': 'haste',
  'fly': 'fly',
  'slow': 'slow',
  'bestow curse': 'bestow_curse',
  
  // 4th Level
  'stoneskin': 'stoneskin',
  'greater invisibility': 'greater_invisibility',
  'fire shield': 'fire_shield',
  'death ward': 'death_ward',
};

/**
 * Creates an ActiveCondition from a spell name
 */
export function createSpellCondition(
  spellName: string,
  casterName: string,
  durationOverride?: number
): ActiveCondition | null {
  const lowerName = spellName.toLowerCase();
  const buffId = SPELL_TO_BUFF_MAP[lowerName];
  
  if (buffId) {
    return createBuffCondition(buffId, `${casterName}'s ${spellName}`, durationOverride);
  }
  
  return null;
}

export default BUFF_REGISTRY;
