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

const PREPARED_SPELLS_BY_CLASS: Record<string, Record<number, { cantrips: string[]; spells: string[] }>> = {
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

export function calculateNPCMaxHP(template: NPCClassTemplate, level: number): number {
  const conMod = getAbilityMod(template.baseStats.con);
  const avgRoll = Math.floor(template.hitDie / 2) + 1;
  const hpAtLevel1 = template.hitDie + conMod;
  const hpFromLevels = (level - 1) * (avgRoll + conMod);
  return Math.max(1, hpAtLevel1 + hpFromLevels);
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
  
  const equipmentData = EQUIPMENT_BY_CLASS[classLower] || { weapons: [], armor: [], other: [] };
  const equipment = [...equipmentData.weapons, ...equipmentData.armor, ...equipmentData.other];
  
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
  
  const maxHp = calculateNPCMaxHP(template, level);
  const ac = calculateNPCAC(template, equipment);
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
    str: template.baseStats.str,
    dex: template.baseStats.dex,
    con: template.baseStats.con,
    int: template.baseStats.int,
    wis: template.baseStats.wis,
    cha: template.baseStats.cha,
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
