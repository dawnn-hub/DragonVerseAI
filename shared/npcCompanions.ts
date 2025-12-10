import type { NPCRole, NPCEquipmentItem, ClassResources, SoloPartyMember } from './schema';
import { getSpellSlots } from './spellcasting';

export interface NPCClassTemplate {
  name: string;
  role: NPCRole;
  hitDie: number;
  primaryAbility: 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
  savingThrows: string[];
  baseStats: { str: number; dex: number; con: number; int: number; wis: number; cha: number };
  armorProficiencies: string[];
  weaponProficiencies: string[];
  isSpellcaster: boolean;
  spellcastingAbility?: 'int' | 'wis' | 'cha';
  baseSpeed: number;
}

export const NPC_CLASS_TEMPLATES: Record<string, NPCClassTemplate> = {
  fighter: {
    name: 'Fighter',
    role: 'tank',
    hitDie: 10,
    primaryAbility: 'str',
    savingThrows: ['str', 'con'],
    baseStats: { str: 16, dex: 14, con: 15, int: 10, wis: 12, cha: 8 },
    armorProficiencies: ['light', 'medium', 'heavy', 'shield'],
    weaponProficiencies: ['simple', 'martial'],
    isSpellcaster: false,
    baseSpeed: 30,
  },
  cleric: {
    name: 'Cleric',
    role: 'healer',
    hitDie: 8,
    primaryAbility: 'wis',
    savingThrows: ['wis', 'cha'],
    baseStats: { str: 14, dex: 10, con: 14, int: 10, wis: 16, cha: 12 },
    armorProficiencies: ['light', 'medium', 'heavy', 'shield'],
    weaponProficiencies: ['simple'],
    isSpellcaster: true,
    spellcastingAbility: 'wis',
    baseSpeed: 30,
  },
  wizard: {
    name: 'Wizard',
    role: 'controller',
    hitDie: 6,
    primaryAbility: 'int',
    savingThrows: ['int', 'wis'],
    baseStats: { str: 8, dex: 14, con: 14, int: 16, wis: 12, cha: 10 },
    armorProficiencies: [],
    weaponProficiencies: ['dagger', 'dart', 'sling', 'quarterstaff', 'light crossbow'],
    isSpellcaster: true,
    spellcastingAbility: 'int',
    baseSpeed: 30,
  },
  rogue: {
    name: 'Rogue',
    role: 'striker',
    hitDie: 8,
    primaryAbility: 'dex',
    savingThrows: ['dex', 'int'],
    baseStats: { str: 10, dex: 16, con: 14, int: 14, wis: 12, cha: 10 },
    armorProficiencies: ['light'],
    weaponProficiencies: ['simple', 'hand crossbow', 'longsword', 'rapier', 'shortsword'],
    isSpellcaster: false,
    baseSpeed: 30,
  },
  paladin: {
    name: 'Paladin',
    role: 'tank',
    hitDie: 10,
    primaryAbility: 'str',
    savingThrows: ['wis', 'cha'],
    baseStats: { str: 16, dex: 10, con: 14, int: 8, wis: 12, cha: 14 },
    armorProficiencies: ['light', 'medium', 'heavy', 'shield'],
    weaponProficiencies: ['simple', 'martial'],
    isSpellcaster: true,
    spellcastingAbility: 'cha',
    baseSpeed: 30,
  },
  ranger: {
    name: 'Ranger',
    role: 'striker',
    hitDie: 10,
    primaryAbility: 'dex',
    savingThrows: ['str', 'dex'],
    baseStats: { str: 12, dex: 16, con: 14, int: 10, wis: 14, cha: 8 },
    armorProficiencies: ['light', 'medium', 'shield'],
    weaponProficiencies: ['simple', 'martial'],
    isSpellcaster: true,
    spellcastingAbility: 'wis',
    baseSpeed: 30,
  },
  barbarian: {
    name: 'Barbarian',
    role: 'tank',
    hitDie: 12,
    primaryAbility: 'str',
    savingThrows: ['str', 'con'],
    baseStats: { str: 16, dex: 14, con: 16, int: 8, wis: 12, cha: 8 },
    armorProficiencies: ['light', 'medium', 'shield'],
    weaponProficiencies: ['simple', 'martial'],
    isSpellcaster: false,
    baseSpeed: 30,
  },
  bard: {
    name: 'Bard',
    role: 'support',
    hitDie: 8,
    primaryAbility: 'cha',
    savingThrows: ['dex', 'cha'],
    baseStats: { str: 10, dex: 14, con: 14, int: 12, wis: 10, cha: 16 },
    armorProficiencies: ['light'],
    weaponProficiencies: ['simple', 'hand crossbow', 'longsword', 'rapier', 'shortsword'],
    isSpellcaster: true,
    spellcastingAbility: 'cha',
    baseSpeed: 30,
  },
  monk: {
    name: 'Monk',
    role: 'striker',
    hitDie: 8,
    primaryAbility: 'dex',
    savingThrows: ['str', 'dex'],
    baseStats: { str: 12, dex: 16, con: 14, int: 10, wis: 14, cha: 8 },
    armorProficiencies: [],
    weaponProficiencies: ['simple', 'shortsword'],
    isSpellcaster: false,
    baseSpeed: 30,
  },
  warlock: {
    name: 'Warlock',
    role: 'striker',
    hitDie: 8,
    primaryAbility: 'cha',
    savingThrows: ['wis', 'cha'],
    baseStats: { str: 8, dex: 14, con: 14, int: 12, wis: 10, cha: 16 },
    armorProficiencies: ['light'],
    weaponProficiencies: ['simple'],
    isSpellcaster: true,
    spellcastingAbility: 'cha',
    baseSpeed: 30,
  },
  sorcerer: {
    name: 'Sorcerer',
    role: 'striker',
    hitDie: 6,
    primaryAbility: 'cha',
    savingThrows: ['con', 'cha'],
    baseStats: { str: 8, dex: 14, con: 14, int: 10, wis: 12, cha: 16 },
    armorProficiencies: [],
    weaponProficiencies: ['dagger', 'dart', 'sling', 'quarterstaff', 'light crossbow'],
    isSpellcaster: true,
    spellcastingAbility: 'cha',
    baseSpeed: 30,
  },
  druid: {
    name: 'Druid',
    role: 'controller',
    hitDie: 8,
    primaryAbility: 'wis',
    savingThrows: ['int', 'wis'],
    baseStats: { str: 10, dex: 14, con: 14, int: 12, wis: 16, cha: 10 },
    armorProficiencies: ['light', 'medium', 'shield'],
    weaponProficiencies: ['club', 'dagger', 'dart', 'javelin', 'mace', 'quarterstaff', 'scimitar', 'sickle', 'sling', 'spear'],
    isSpellcaster: true,
    spellcastingAbility: 'wis',
    baseSpeed: 30,
  },
};

const NPC_NAMES: Record<string, string[]> = {
  fighter: ['Marcus', 'Theron', 'Valeria', 'Gareth', 'Brynn', 'Roland', 'Lydia', 'Aldric'],
  cleric: ['Brother Aldric', 'Sister Miriam', 'Faithful Cedric', 'Priestess Elara', 'Deacon Marcus', 'Sister Beatrix'],
  wizard: ['Eldric', 'Morgana', 'Tharivol', 'Seraphina', 'Cornelius', 'Althea', 'Zephyr'],
  rogue: ['Shadow', 'Nyx', 'Fynn', 'Vesper', 'Dusk', 'Silks', 'Maven', 'Whisper'],
  paladin: ['Sir Galahad', 'Dame Helena', 'Sir Cedric', 'Lady Rowena', 'Sir Tristan', 'Dame Isolde'],
  ranger: ['Kael', 'Sylva', 'Thornwood', 'Hawke', 'Willow', 'Storm', 'Ash', 'Bramble'],
  barbarian: ['Grimjaw', 'Ulfgar', 'Freya', 'Ragnar', 'Helga', 'Bjorn', 'Astrid', 'Thork'],
  bard: ['Melodia', 'Lyric', 'Cadence', 'Verse', 'Harmony', 'Rhapsody', 'Sonnet', 'Aria'],
  monk: ['Brother Wind', 'Sister Stone', 'Master Kai', 'Disciple Ren', 'Initiate Shen', 'Elder Lotus'],
  warlock: ['Malachar', 'Thessaly', 'Erebus', 'Nocturne', 'Vespertine', 'Umbra', 'Hex'],
  sorcerer: ['Blaze', 'Tempest', 'Aurora', 'Ember', 'Frost', 'Spark', 'Zephyrine'],
  druid: ['Oakenheart', 'Fernweald', 'Mossbark', 'Willowmist', 'Thornshade', 'Riverstone'],
};

const EQUIPMENT_BY_CLASS: Record<string, { weapons: NPCEquipmentItem[]; armor: NPCEquipmentItem[]; other: NPCEquipmentItem[] }> = {
  fighter: {
    weapons: [
      { id: 'longsword', name: 'Longsword', type: 'weapon', equipped: true, damage: '1d8', damageType: 'slashing', range: '5 ft', properties: ['versatile'] },
      { id: 'shield', name: 'Shield', type: 'shield', equipped: true, acBonus: 2 },
    ],
    armor: [
      { id: 'chainmail', name: 'Chain Mail', type: 'armor', equipped: true, acBonus: 16, armorType: 'heavy' },
    ],
    other: [],
  },
  cleric: {
    weapons: [
      { id: 'mace', name: 'Mace', type: 'weapon', equipped: true, damage: '1d6', damageType: 'bludgeoning', range: '5 ft' },
      { id: 'shield', name: 'Shield', type: 'shield', equipped: true, acBonus: 2 },
    ],
    armor: [
      { id: 'chainmail', name: 'Chain Mail', type: 'armor', equipped: true, acBonus: 16, armorType: 'heavy' },
    ],
    other: [
      { id: 'holy_symbol', name: 'Holy Symbol', type: 'focus', equipped: true },
    ],
  },
  wizard: {
    weapons: [
      { id: 'quarterstaff', name: 'Quarterstaff', type: 'weapon', equipped: true, damage: '1d6', damageType: 'bludgeoning', range: '5 ft', properties: ['versatile'] },
    ],
    armor: [],
    other: [
      { id: 'arcane_focus', name: 'Arcane Focus', type: 'focus', equipped: true },
    ],
  },
  rogue: {
    weapons: [
      { id: 'rapier', name: 'Rapier', type: 'weapon', equipped: true, damage: '1d8', damageType: 'piercing', range: '5 ft', properties: ['finesse'] },
      { id: 'shortbow', name: 'Shortbow', type: 'weapon', equipped: false, damage: '1d6', damageType: 'piercing', range: '80/320 ft', properties: ['ammunition', 'two-handed'] },
    ],
    armor: [
      { id: 'leather_armor', name: 'Leather Armor', type: 'armor', equipped: true, acBonus: 11, armorType: 'light' },
    ],
    other: [],
  },
  paladin: {
    weapons: [
      { id: 'longsword', name: 'Longsword', type: 'weapon', equipped: true, damage: '1d8', damageType: 'slashing', range: '5 ft', properties: ['versatile'] },
      { id: 'shield', name: 'Shield', type: 'shield', equipped: true, acBonus: 2 },
    ],
    armor: [
      { id: 'chainmail', name: 'Chain Mail', type: 'armor', equipped: true, acBonus: 16, armorType: 'heavy' },
    ],
    other: [
      { id: 'holy_symbol', name: 'Holy Symbol', type: 'focus', equipped: true },
    ],
  },
  ranger: {
    weapons: [
      { id: 'longbow', name: 'Longbow', type: 'weapon', equipped: true, damage: '1d8', damageType: 'piercing', range: '150/600 ft', properties: ['ammunition', 'heavy', 'two-handed'] },
      { id: 'shortsword', name: 'Shortsword', type: 'weapon', equipped: false, damage: '1d6', damageType: 'piercing', range: '5 ft', properties: ['finesse', 'light'] },
    ],
    armor: [
      { id: 'scale_mail', name: 'Scale Mail', type: 'armor', equipped: true, acBonus: 14, armorType: 'medium' },
    ],
    other: [],
  },
  barbarian: {
    weapons: [
      { id: 'greataxe', name: 'Greataxe', type: 'weapon', equipped: true, damage: '1d12', damageType: 'slashing', range: '5 ft', properties: ['heavy', 'two-handed'] },
    ],
    armor: [],
    other: [],
  },
  bard: {
    weapons: [
      { id: 'rapier', name: 'Rapier', type: 'weapon', equipped: true, damage: '1d8', damageType: 'piercing', range: '5 ft', properties: ['finesse'] },
    ],
    armor: [
      { id: 'leather_armor', name: 'Leather Armor', type: 'armor', equipped: true, acBonus: 11, armorType: 'light' },
    ],
    other: [
      { id: 'lute', name: 'Lute', type: 'focus', equipped: true },
    ],
  },
  monk: {
    weapons: [
      { id: 'shortsword', name: 'Shortsword', type: 'weapon', equipped: true, damage: '1d6', damageType: 'piercing', range: '5 ft', properties: ['finesse', 'light', 'monk'] },
    ],
    armor: [],
    other: [],
  },
  warlock: {
    weapons: [
      { id: 'quarterstaff', name: 'Quarterstaff', type: 'weapon', equipped: true, damage: '1d6', damageType: 'bludgeoning', range: '5 ft', properties: ['versatile'] },
    ],
    armor: [
      { id: 'leather_armor', name: 'Leather Armor', type: 'armor', equipped: true, acBonus: 11, armorType: 'light' },
    ],
    other: [
      { id: 'arcane_focus', name: 'Arcane Focus', type: 'focus', equipped: true },
    ],
  },
  sorcerer: {
    weapons: [
      { id: 'dagger', name: 'Dagger', type: 'weapon', equipped: true, damage: '1d4', damageType: 'piercing', range: '20/60 ft', properties: ['finesse', 'light', 'thrown'] },
    ],
    armor: [],
    other: [
      { id: 'arcane_focus', name: 'Arcane Focus', type: 'focus', equipped: true },
    ],
  },
  druid: {
    weapons: [
      { id: 'scimitar', name: 'Scimitar', type: 'weapon', equipped: true, damage: '1d6', damageType: 'slashing', range: '5 ft', properties: ['finesse', 'light'] },
    ],
    armor: [
      { id: 'leather_armor', name: 'Leather Armor', type: 'armor', equipped: true, acBonus: 11, armorType: 'light' },
    ],
    other: [
      { id: 'druidic_focus', name: 'Druidic Focus', type: 'focus', equipped: true },
    ],
  },
};

export const PREPARED_SPELLS_BY_CLASS: Record<string, Record<number, { cantrips: string[]; spells: string[] }>> = {
  cleric: {
    1: { cantrips: ['Sacred Flame', 'Spare the Dying', 'Guidance'], spells: ['Cure Wounds', 'Healing Word', 'Bless', 'Shield of Faith'] },
    2: { cantrips: ['Sacred Flame', 'Spare the Dying', 'Guidance'], spells: ['Cure Wounds', 'Healing Word', 'Bless', 'Shield of Faith', 'Guiding Bolt'] },
    3: { cantrips: ['Sacred Flame', 'Spare the Dying', 'Guidance'], spells: ['Cure Wounds', 'Healing Word', 'Bless', 'Shield of Faith', 'Prayer of Healing', 'Spiritual Weapon'] },
    5: { cantrips: ['Sacred Flame', 'Spare the Dying', 'Guidance', 'Toll the Dead'], spells: ['Cure Wounds', 'Healing Word', 'Bless', 'Prayer of Healing', 'Spiritual Weapon', 'Spirit Guardians', 'Mass Healing Word'] },
  },
  wizard: {
    1: { cantrips: ['Fire Bolt', 'Mage Hand', 'Prestidigitation'], spells: ['Magic Missile', 'Shield', 'Mage Armor', 'Sleep'] },
    2: { cantrips: ['Fire Bolt', 'Mage Hand', 'Prestidigitation'], spells: ['Magic Missile', 'Shield', 'Mage Armor', 'Sleep', 'Detect Magic'] },
    3: { cantrips: ['Fire Bolt', 'Mage Hand', 'Prestidigitation'], spells: ['Magic Missile', 'Shield', 'Mage Armor', 'Scorching Ray', 'Misty Step', 'Hold Person'] },
    5: { cantrips: ['Fire Bolt', 'Mage Hand', 'Prestidigitation', 'Minor Illusion'], spells: ['Magic Missile', 'Shield', 'Mage Armor', 'Scorching Ray', 'Misty Step', 'Fireball', 'Counterspell'] },
  },
  paladin: {
    1: { cantrips: [], spells: [] },
    2: { cantrips: [], spells: ['Divine Smite', 'Shield of Faith', 'Cure Wounds'] },
    3: { cantrips: [], spells: ['Divine Smite', 'Shield of Faith', 'Cure Wounds', 'Thunderous Smite'] },
    5: { cantrips: [], spells: ['Divine Smite', 'Shield of Faith', 'Cure Wounds', 'Thunderous Smite', 'Find Steed', 'Lesser Restoration'] },
  },
  ranger: {
    1: { cantrips: [], spells: [] },
    2: { cantrips: [], spells: ["Hunter's Mark", 'Cure Wounds'] },
    3: { cantrips: [], spells: ["Hunter's Mark", 'Cure Wounds', 'Ensnaring Strike'] },
    5: { cantrips: [], spells: ["Hunter's Mark", 'Cure Wounds', 'Ensnaring Strike', 'Spike Growth', 'Pass without Trace'] },
  },
  bard: {
    1: { cantrips: ['Vicious Mockery', 'Minor Illusion'], spells: ['Healing Word', 'Dissonant Whispers', 'Faerie Fire', 'Sleep'] },
    2: { cantrips: ['Vicious Mockery', 'Minor Illusion'], spells: ['Healing Word', 'Dissonant Whispers', 'Faerie Fire', 'Thunderwave'] },
    3: { cantrips: ['Vicious Mockery', 'Minor Illusion'], spells: ['Healing Word', 'Dissonant Whispers', 'Faerie Fire', 'Hold Person', 'Heat Metal'] },
    5: { cantrips: ['Vicious Mockery', 'Minor Illusion', 'Mage Hand'], spells: ['Healing Word', 'Dissonant Whispers', 'Faerie Fire', 'Hold Person', 'Hypnotic Pattern', 'Dispel Magic'] },
  },
  warlock: {
    1: { cantrips: ['Eldritch Blast', 'Minor Illusion'], spells: ['Hex', 'Armor of Agathys'] },
    2: { cantrips: ['Eldritch Blast', 'Minor Illusion'], spells: ['Hex', 'Armor of Agathys', 'Hellish Rebuke'] },
    3: { cantrips: ['Eldritch Blast', 'Minor Illusion'], spells: ['Hex', 'Misty Step', 'Hold Person'] },
    5: { cantrips: ['Eldritch Blast', 'Minor Illusion', 'Prestidigitation'], spells: ['Hex', 'Misty Step', 'Counterspell', 'Hunger of Hadar'] },
  },
  sorcerer: {
    1: { cantrips: ['Fire Bolt', 'Ray of Frost', 'Prestidigitation', 'Light'], spells: ['Magic Missile', 'Shield'] },
    2: { cantrips: ['Fire Bolt', 'Ray of Frost', 'Prestidigitation', 'Light'], spells: ['Magic Missile', 'Shield', 'Thunderwave'] },
    3: { cantrips: ['Fire Bolt', 'Ray of Frost', 'Prestidigitation', 'Light'], spells: ['Magic Missile', 'Shield', 'Scorching Ray', 'Hold Person'] },
    5: { cantrips: ['Fire Bolt', 'Ray of Frost', 'Prestidigitation', 'Light', 'Mage Hand'], spells: ['Magic Missile', 'Shield', 'Scorching Ray', 'Fireball', 'Counterspell'] },
  },
  druid: {
    1: { cantrips: ['Produce Flame', 'Druidcraft', 'Shillelagh'], spells: ['Cure Wounds', 'Entangle', 'Faerie Fire', 'Healing Word'] },
    2: { cantrips: ['Produce Flame', 'Druidcraft', 'Shillelagh'], spells: ['Cure Wounds', 'Entangle', 'Faerie Fire', 'Healing Word', 'Thunderwave'] },
    3: { cantrips: ['Produce Flame', 'Druidcraft', 'Shillelagh'], spells: ['Cure Wounds', 'Entangle', 'Healing Word', 'Moonbeam', 'Spike Growth'] },
    5: { cantrips: ['Produce Flame', 'Druidcraft', 'Shillelagh', 'Thorn Whip'], spells: ['Cure Wounds', 'Healing Word', 'Moonbeam', 'Spike Growth', 'Call Lightning', 'Conjure Animals'] },
  },
};

export function getAbilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function getProficiencyBonus(level: number): number {
  return Math.floor((level - 1) / 4) + 2;
}

// Get equipment tier based on level (Tasha's Sidekick / DMG guidelines)
export function getEquipmentTier(level: number): 'tier1' | 'tier2' | 'tier3' | 'tier4' {
  if (level <= 4) return 'tier1';
  if (level <= 10) return 'tier2';
  if (level <= 16) return 'tier3';
  return 'tier4';
}

// ASI levels per PHB rules (4, 8, 12, 16, 19)
const ASI_LEVELS = [4, 8, 12, 16, 19];

// Secondary ability priority by class type
const SECONDARY_ABILITY_PRIORITY: Record<string, ('str' | 'dex' | 'con' | 'int' | 'wis' | 'cha')[]> = {
  str: ['con', 'dex', 'wis'],
  dex: ['con', 'wis', 'int'],
  con: ['str', 'dex', 'wis'],
  int: ['con', 'dex', 'wis'],
  wis: ['con', 'dex', 'int'],
  cha: ['con', 'dex', 'wis'],
};

// Calculate ability scores with ASIs applied (PHB-compliant with +1/+1 split option)
export function getScaledAbilityScores(
  baseStats: { str: number; dex: number; con: number; int: number; wis: number; cha: number },
  primaryAbility: 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha',
  level: number
): { str: number; dex: number; con: number; int: number; wis: number; cha: number } {
  const stats = { ...baseStats };
  const asiCount = ASI_LEVELS.filter(l => level >= l).length;
  const secondaryPriority = SECONDARY_ABILITY_PRIORITY[primaryAbility] || ['con', 'dex', 'wis'];
  
  for (let i = 0; i < asiCount; i++) {
    if (stats[primaryAbility] < 20) {
      if (stats[primaryAbility] === 19) {
        stats[primaryAbility] = 20;
        for (const secondary of secondaryPriority) {
          if (stats[secondary] < 20) {
            stats[secondary] = Math.min(20, stats[secondary] + 1);
            break;
          }
        }
      } else {
        stats[primaryAbility] = Math.min(20, stats[primaryAbility] + 2);
      }
    } else {
      let pointsRemaining = 2;
      for (const secondary of secondaryPriority) {
        if (pointsRemaining <= 0) break;
        if (stats[secondary] < 20) {
          const canAdd = Math.min(pointsRemaining, 20 - stats[secondary]);
          stats[secondary] += canAdd;
          pointsRemaining -= canAdd;
        }
      }
    }
  }
  
  return stats;
}

// Tiered equipment upgrades by class and tier
const TIERED_EQUIPMENT: Record<string, Record<'tier1' | 'tier2' | 'tier3' | 'tier4', { weapons: NPCEquipmentItem[]; armor: NPCEquipmentItem[]; other: NPCEquipmentItem[] }>> = {
  fighter: {
    tier1: {
      weapons: [
        { id: 'longsword', name: 'Longsword', type: 'weapon', equipped: true, damage: '1d8', damageType: 'slashing', range: '5 ft', properties: ['versatile'] },
        { id: 'shield', name: 'Shield', type: 'shield', equipped: true, acBonus: 2 },
      ],
      armor: [{ id: 'chainmail', name: 'Chain Mail', type: 'armor', equipped: true, acBonus: 16, armorType: 'heavy' }],
      other: [],
    },
    tier2: {
      weapons: [
        { id: 'longsword_plus1', name: 'Longsword +1', type: 'weapon', equipped: true, damage: '1d8+1', damageType: 'slashing', range: '5 ft', properties: ['versatile', 'magical'], isMagic: true, attackBonus: 1 },
        { id: 'shield_plus1', name: 'Shield +1', type: 'shield', equipped: true, acBonus: 3 },
      ],
      armor: [{ id: 'splint', name: 'Splint Armor', type: 'armor', equipped: true, acBonus: 17, armorType: 'heavy' }],
      other: [],
    },
    tier3: {
      weapons: [
        { id: 'longsword_plus2', name: 'Longsword +2', type: 'weapon', equipped: true, damage: '1d8+2', damageType: 'slashing', range: '5 ft', properties: ['versatile', 'magical'], isMagic: true, attackBonus: 2 },
        { id: 'shield_plus1', name: 'Shield +1', type: 'shield', equipped: true, acBonus: 3 },
      ],
      armor: [{ id: 'plate', name: 'Plate Armor', type: 'armor', equipped: true, acBonus: 18, armorType: 'heavy' }],
      other: [],
    },
    tier4: {
      weapons: [
        { id: 'longsword_plus3', name: 'Longsword +3', type: 'weapon', equipped: true, damage: '1d8+3', damageType: 'slashing', range: '5 ft', properties: ['versatile', 'magical'], isMagic: true, attackBonus: 3 },
        { id: 'shield_plus2', name: 'Shield +2', type: 'shield', equipped: true, acBonus: 4 },
      ],
      armor: [{ id: 'plate_plus1', name: 'Plate Armor +1', type: 'armor', equipped: true, acBonus: 19, armorType: 'heavy' }],
      other: [],
    },
  },
  cleric: {
    tier1: {
      weapons: [
        { id: 'mace', name: 'Mace', type: 'weapon', equipped: true, damage: '1d6', damageType: 'bludgeoning', range: '5 ft' },
        { id: 'shield', name: 'Shield', type: 'shield', equipped: true, acBonus: 2 },
      ],
      armor: [{ id: 'chainmail', name: 'Chain Mail', type: 'armor', equipped: true, acBonus: 16, armorType: 'heavy' }],
      other: [{ id: 'holy_symbol', name: 'Holy Symbol', type: 'focus', equipped: true }],
    },
    tier2: {
      weapons: [
        { id: 'mace_plus1', name: 'Mace +1', type: 'weapon', equipped: true, damage: '1d6+1', damageType: 'bludgeoning', range: '5 ft', isMagic: true, attackBonus: 1 },
        { id: 'shield_plus1', name: 'Shield +1', type: 'shield', equipped: true, acBonus: 3 },
      ],
      armor: [{ id: 'splint', name: 'Splint Armor', type: 'armor', equipped: true, acBonus: 17, armorType: 'heavy' }],
      other: [{ id: 'holy_symbol', name: 'Holy Symbol', type: 'focus', equipped: true }],
    },
    tier3: {
      weapons: [
        { id: 'mace_plus2', name: 'Mace +2', type: 'weapon', equipped: true, damage: '1d6+2', damageType: 'bludgeoning', range: '5 ft', isMagic: true, attackBonus: 2 },
        { id: 'shield_plus1', name: 'Shield +1', type: 'shield', equipped: true, acBonus: 3 },
      ],
      armor: [{ id: 'plate', name: 'Plate Armor', type: 'armor', equipped: true, acBonus: 18, armorType: 'heavy' }],
      other: [{ id: 'holy_symbol', name: 'Holy Symbol', type: 'focus', equipped: true }],
    },
    tier4: {
      weapons: [
        { id: 'mace_plus3', name: 'Mace +3', type: 'weapon', equipped: true, damage: '1d6+3', damageType: 'bludgeoning', range: '5 ft', isMagic: true, attackBonus: 3 },
        { id: 'shield_plus2', name: 'Shield +2', type: 'shield', equipped: true, acBonus: 4 },
      ],
      armor: [{ id: 'plate_plus1', name: 'Plate Armor +1', type: 'armor', equipped: true, acBonus: 19, armorType: 'heavy' }],
      other: [{ id: 'holy_symbol', name: 'Holy Symbol', type: 'focus', equipped: true }],
    },
  },
  wizard: {
    tier1: {
      weapons: [{ id: 'quarterstaff', name: 'Quarterstaff', type: 'weapon', equipped: true, damage: '1d6', damageType: 'bludgeoning', range: '5 ft', properties: ['versatile'] }],
      armor: [],
      other: [{ id: 'arcane_focus', name: 'Arcane Focus', type: 'focus', equipped: true }],
    },
    tier2: {
      weapons: [{ id: 'staff_plus1', name: 'Staff of Power +1', type: 'weapon', equipped: true, damage: '1d6+1', damageType: 'bludgeoning', range: '5 ft', properties: ['versatile', 'magical'], isMagic: true, attackBonus: 1 }],
      armor: [{ id: 'bracers_defense', name: 'Bracers of Defense', type: 'armor', equipped: true, acBonus: 12, armorType: 'light' }],
      other: [{ id: 'arcane_focus', name: 'Arcane Focus', type: 'focus', equipped: true }],
    },
    tier3: {
      weapons: [{ id: 'staff_plus2', name: 'Staff of Power +2', type: 'weapon', equipped: true, damage: '1d6+2', damageType: 'bludgeoning', range: '5 ft', properties: ['versatile', 'magical'], isMagic: true, attackBonus: 2 }],
      armor: [{ id: 'robe_archmagi', name: 'Robe of the Archmagi', type: 'armor', equipped: true, acBonus: 15, armorType: 'light' }],
      other: [{ id: 'arcane_focus', name: 'Arcane Focus', type: 'focus', equipped: true }],
    },
    tier4: {
      weapons: [{ id: 'staff_plus3', name: 'Staff of Power +3', type: 'weapon', equipped: true, damage: '1d6+3', damageType: 'bludgeoning', range: '5 ft', properties: ['versatile', 'magical'], isMagic: true, attackBonus: 3 }],
      armor: [{ id: 'robe_archmagi', name: 'Robe of the Archmagi', type: 'armor', equipped: true, acBonus: 15, armorType: 'light' }],
      other: [{ id: 'arcane_focus', name: 'Arcane Focus', type: 'focus', equipped: true }],
    },
  },
  rogue: {
    tier1: {
      weapons: [
        { id: 'rapier', name: 'Rapier', type: 'weapon', equipped: true, damage: '1d8', damageType: 'piercing', range: '5 ft', properties: ['finesse'] },
        { id: 'shortbow', name: 'Shortbow', type: 'weapon', equipped: false, damage: '1d6', damageType: 'piercing', range: '80/320 ft', properties: ['ammunition', 'two-handed'] },
      ],
      armor: [{ id: 'leather_armor', name: 'Leather Armor', type: 'armor', equipped: true, acBonus: 11, armorType: 'light' }],
      other: [],
    },
    tier2: {
      weapons: [
        { id: 'rapier_plus1', name: 'Rapier +1', type: 'weapon', equipped: true, damage: '1d8+1', damageType: 'piercing', range: '5 ft', properties: ['finesse', 'magical'], isMagic: true, attackBonus: 1 },
        { id: 'shortbow_plus1', name: 'Shortbow +1', type: 'weapon', equipped: false, damage: '1d6+1', damageType: 'piercing', range: '80/320 ft', properties: ['ammunition', 'two-handed', 'magical'], isMagic: true, attackBonus: 1 },
      ],
      armor: [{ id: 'studded_leather', name: 'Studded Leather', type: 'armor', equipped: true, acBonus: 12, armorType: 'light' }],
      other: [],
    },
    tier3: {
      weapons: [
        { id: 'rapier_plus2', name: 'Rapier +2', type: 'weapon', equipped: true, damage: '1d8+2', damageType: 'piercing', range: '5 ft', properties: ['finesse', 'magical'], isMagic: true, attackBonus: 2 },
        { id: 'shortbow_plus2', name: 'Shortbow +2', type: 'weapon', equipped: false, damage: '1d6+2', damageType: 'piercing', range: '80/320 ft', properties: ['ammunition', 'two-handed', 'magical'], isMagic: true, attackBonus: 2 },
      ],
      armor: [{ id: 'studded_leather_plus1', name: 'Studded Leather +1', type: 'armor', equipped: true, acBonus: 13, armorType: 'light' }],
      other: [],
    },
    tier4: {
      weapons: [
        { id: 'rapier_plus3', name: 'Rapier +3', type: 'weapon', equipped: true, damage: '1d8+3', damageType: 'piercing', range: '5 ft', properties: ['finesse', 'magical'], isMagic: true, attackBonus: 3 },
        { id: 'shortbow_plus3', name: 'Shortbow +3', type: 'weapon', equipped: false, damage: '1d6+3', damageType: 'piercing', range: '80/320 ft', properties: ['ammunition', 'two-handed', 'magical'], isMagic: true, attackBonus: 3 },
      ],
      armor: [{ id: 'studded_leather_plus2', name: 'Studded Leather +2', type: 'armor', equipped: true, acBonus: 14, armorType: 'light' }],
      other: [],
    },
  },
};

// Get number of attacks for martial classes (Extra Attack feature)
export function getAttackCount(className: string, level: number): number {
  const classLower = className.toLowerCase();
  
  // Fighter gets most Extra Attacks
  if (classLower === 'fighter') {
    if (level >= 20) return 4;
    if (level >= 11) return 3;
    if (level >= 5) return 2;
    return 1;
  }
  
  // Martial classes with Extra Attack at level 5
  const martialClasses = ['paladin', 'ranger', 'barbarian', 'monk'];
  if (martialClasses.includes(classLower)) {
    return level >= 5 ? 2 : 1;
  }
  
  // Monk gets more at level 11 with Flurry of Blows (bonus action)
  // But base attacks still 2
  
  return 1;
}

// Get scaled equipment for a class at a given tier
function getScaledEquipment(className: string, level: number): NPCEquipmentItem[] {
  const classLower = className.toLowerCase();
  const tier = getEquipmentTier(level);
  
  // Check if we have tiered equipment for this class
  const tieredEquip = TIERED_EQUIPMENT[classLower];
  if (tieredEquip && tieredEquip[tier]) {
    const tierData = tieredEquip[tier];
    return [...tierData.weapons, ...tierData.armor, ...tierData.other];
  }
  
  // Fall back to base equipment
  const baseEquip = EQUIPMENT_BY_CLASS[classLower];
  if (baseEquip) {
    return [...baseEquip.weapons, ...baseEquip.armor, ...baseEquip.other];
  }
  
  return [];
}

export function calculateNPCMaxHP(template: NPCClassTemplate, level: number): number {
  const conMod = getAbilityMod(template.baseStats.con);
  const avgRoll = Math.floor(template.hitDie / 2) + 1;
  const hpAtLevel1 = template.hitDie + conMod;
  const hpFromLevels = (level - 1) * (avgRoll + conMod);
  return Math.max(1, hpAtLevel1 + hpFromLevels);
}

// Calculate HP with scaled ability scores (includes ASI bonuses)
export function calculateScaledNPCMaxHP(template: NPCClassTemplate, level: number): number {
  const scaledStats = getScaledAbilityScores(template.baseStats, template.primaryAbility, level);
  const conMod = getAbilityMod(scaledStats.con);
  const avgRoll = Math.floor(template.hitDie / 2) + 1;
  const hpAtLevel1 = template.hitDie + conMod;
  const hpFromLevels = (level - 1) * (avgRoll + conMod);
  return Math.max(1, hpAtLevel1 + hpFromLevels);
}

// Calculate AC with scaled stats and tiered equipment
export function calculateScaledNPCAC(
  template: NPCClassTemplate,
  equipment: NPCEquipmentItem[],
  level: number
): number {
  const scaledStats = getScaledAbilityScores(template.baseStats, template.primaryAbility, level);
  const dexMod = getAbilityMod(scaledStats.dex);
  const wisMod = getAbilityMod(scaledStats.wis);
  const conMod = getAbilityMod(scaledStats.con);
  
  const armor = equipment.find(e => e.type === 'armor' && e.equipped);
  const shield = equipment.find(e => e.type === 'shield' && e.equipped);
  
  let ac = 10 + dexMod;
  
  if (armor) {
    const armorType = armor.armorType;
    const baseAC = armor.acBonus || 10;
    
    if (armorType === 'light') {
      ac = baseAC + dexMod;
    } else if (armorType === 'medium') {
      ac = baseAC + Math.min(dexMod, 2);
    } else if (armorType === 'heavy') {
      ac = baseAC;
    }
  } else {
    if (template.name === 'Barbarian') {
      ac = 10 + dexMod + conMod;
    } else if (template.name === 'Monk') {
      ac = 10 + dexMod + wisMod;
    }
  }
  
  if (shield) {
    ac += shield.acBonus || 2;
  }
  
  return ac;
}

export function calculateNPCAC(template: NPCClassTemplate, equipment: NPCEquipmentItem[]): number {
  const dexMod = getAbilityMod(template.baseStats.dex);
  const wisMod = getAbilityMod(template.baseStats.wis);
  const conMod = getAbilityMod(template.baseStats.con);
  
  const armor = equipment.find(e => e.type === 'armor' && e.equipped);
  const shield = equipment.find(e => e.type === 'shield' && e.equipped);
  
  let ac = 10 + dexMod;
  
  if (armor) {
    const armorType = armor.armorType;
    const baseAC = armor.acBonus || 10;
    
    if (armorType === 'light') {
      ac = baseAC + dexMod;
    } else if (armorType === 'medium') {
      ac = baseAC + Math.min(dexMod, 2);
    } else if (armorType === 'heavy') {
      ac = baseAC;
    }
  } else {
    if (template.name === 'Barbarian') {
      ac = 10 + dexMod + conMod;
    } else if (template.name === 'Monk') {
      ac = 10 + dexMod + wisMod;
    }
  }
  
  if (shield) {
    ac += shield.acBonus || 2;
  }
  
  return ac;
}

export function getClassResources(className: string, level: number): ClassResources {
  const classLower = className.toLowerCase();
  const resources: ClassResources = {};
  
  switch (classLower) {
    case 'barbarian':
      resources.rageUses = { current: level < 3 ? 2 : level < 6 ? 3 : level < 12 ? 4 : level < 17 ? 5 : 6, max: level < 3 ? 2 : level < 6 ? 3 : level < 12 ? 4 : level < 17 ? 5 : 6 };
      break;
    case 'bard':
      resources.bardicInspiration = { current: getAbilityMod(16), max: getAbilityMod(16) };
      break;
    case 'cleric':
    case 'paladin':
      resources.channelDivinity = { current: level < 6 ? 1 : level < 18 ? 2 : 3, max: level < 6 ? 1 : level < 18 ? 2 : 3 };
      if (classLower === 'paladin') {
        resources.layOnHandsPool = level * 5;
      }
      break;
    case 'fighter':
      resources.secondWind = { current: 1, max: 1 };
      if (level >= 2) {
        resources.actionSurge = { current: level < 17 ? 1 : 2, max: level < 17 ? 1 : 2 };
      }
      break;
    case 'monk':
      if (level >= 2) {
        resources.kiPoints = { current: level, max: level };
      }
      break;
    case 'sorcerer':
      if (level >= 2) {
        resources.sorceryPoints = { current: level, max: level };
      }
      break;
    case 'druid':
      resources.wildShapeUses = { current: 2, max: 2 };
      break;
    case 'wizard':
      resources.arcaneRecovery = { usedThisDay: false };
      break;
  }
  
  return resources;
}

export function generateNPCCompanion(
  className: string,
  level: number,
  sessionId: string
): Omit<SoloPartyMember, 'id' | 'createdAt'> {
  const classLower = className.toLowerCase();
  const template = NPC_CLASS_TEMPLATES[classLower];
  
  if (!template) {
    throw new Error(`Unknown NPC class: ${className}`);
  }
  
  const names = NPC_NAMES[classLower] || ['Companion'];
  const name = names[Math.floor(Math.random() * names.length)];
  
  // Use tiered equipment based on level
  const equipment = getScaledEquipment(classLower, level);
  
  // Apply ASI-scaled ability scores
  const scaledStats = getScaledAbilityScores(template.baseStats, template.primaryAbility, level);
  
  const spellData = PREPARED_SPELLS_BY_CLASS[classLower];
  let preparedSpells: string[] = [];
  let knownCantrips: string[] = [];
  
  if (spellData) {
    const spellLevel = Object.keys(spellData)
      .map(Number)
      .filter(l => l <= level)
      .sort((a, b) => b - a)[0] || 1;
    
    const spells = spellData[spellLevel];
    if (spells) {
      preparedSpells = spells.spells;
      knownCantrips = spells.cantrips;
    }
  }
  
  // Use scaled HP and AC calculations
  const maxHp = calculateScaledNPCMaxHP(template, level);
  const ac = calculateScaledNPCAC(template, equipment, level);
  const spellSlots = getSpellSlots(classLower, level);
  const spellSlotsFormatted: Record<string, { used: number; max: number }> = {};
  for (const [slotLevel, count] of Object.entries(spellSlots)) {
    spellSlotsFormatted[slotLevel] = { used: 0, max: count };
  }
  
  const classResources = getClassResources(classLower, level);
  
  return {
    sessionId,
    name,
    npcClass: template.name,
    level,
    role: template.role,
    str: scaledStats.str,
    dex: scaledStats.dex,
    con: scaledStats.con,
    int: scaledStats.int,
    wis: scaledStats.wis,
    cha: scaledStats.cha,
    currentHp: maxHp,
    maxHp,
    tempHp: 0,
    ac,
    speed: template.baseSpeed,
    hitDiceRemaining: level,
    hitDiceMax: level,
    spellSlots: spellSlotsFormatted,
    classResources,
    equipment,
    preparedSpells,
    knownCantrips,
    conditions: [],
    isActive: true,
    portraitUrl: null,
  };
}

// Sync an existing companion to a new level (when player levels up)
export function syncCompanionToLevel(
  companion: SoloPartyMember,
  newLevel: number
): Partial<SoloPartyMember> {
  const classLower = companion.npcClass.toLowerCase();
  const template = NPC_CLASS_TEMPLATES[classLower];
  
  if (!template) {
    return { level: newLevel };
  }
  
  // Recalculate scaled stats
  const scaledStats = getScaledAbilityScores(template.baseStats, template.primaryAbility, newLevel);
  
  // Get new tiered equipment
  const equipment = getScaledEquipment(classLower, newLevel);
  
  // Recalculate HP (keep current HP ratio)
  const oldMaxHp = companion.maxHp;
  const newMaxHp = calculateScaledNPCMaxHP(template, newLevel);
  const hpRatio = companion.currentHp / oldMaxHp;
  const newCurrentHp = Math.max(1, Math.floor(newMaxHp * hpRatio));
  
  // Recalculate AC
  const newAc = calculateScaledNPCAC(template, equipment, newLevel);
  
  // Get new spell slots
  const spellSlots = getSpellSlots(classLower, newLevel);
  const spellSlotsFormatted: Record<string, { used: number; max: number }> = {};
  const existingSlots = companion.spellSlots as Record<string, { used: number; max: number }> | undefined;
  for (const [slotLevel, count] of Object.entries(spellSlots)) {
    const existing = existingSlots?.[slotLevel];
    const used = existing ? Math.min(existing.used, count) : 0;
    spellSlotsFormatted[slotLevel] = { used, max: count };
  }
  
  // Get updated spells for new level
  const spellData = PREPARED_SPELLS_BY_CLASS[classLower];
  let preparedSpells: string[] = companion.preparedSpells || [];
  let knownCantrips: string[] = companion.knownCantrips || [];
  
  if (spellData) {
    const spellLevel = Object.keys(spellData)
      .map(Number)
      .filter(l => l <= newLevel)
      .sort((a, b) => b - a)[0] || 1;
    
    const spells = spellData[spellLevel];
    if (spells) {
      preparedSpells = spells.spells;
      knownCantrips = spells.cantrips;
    }
  }
  
  // Get updated class resources
  const classResources = getClassResources(classLower, newLevel);
  
  return {
    level: newLevel,
    str: scaledStats.str,
    dex: scaledStats.dex,
    con: scaledStats.con,
    int: scaledStats.int,
    wis: scaledStats.wis,
    cha: scaledStats.cha,
    currentHp: newCurrentHp,
    maxHp: newMaxHp,
    ac: newAc,
    hitDiceRemaining: newLevel,
    hitDiceMax: newLevel,
    spellSlots: spellSlotsFormatted,
    classResources,
    equipment,
    preparedSpells,
    knownCantrips,
  };
}

export function getAvailableNPCClasses(): string[] {
  return Object.keys(NPC_CLASS_TEMPLATES);
}

export function getRoleDescription(role: NPCRole): string {
  switch (role) {
    case 'healer': return 'Prioritizes healing wounded allies';
    case 'tank': return 'Engages enemies in melee and protects allies';
    case 'striker': return 'Deals high damage to priority targets';
    case 'controller': return 'Uses area effects and crowd control';
    case 'support': return 'Buffs allies and debuffs enemies';
    default: return 'A versatile companion';
  }
}
