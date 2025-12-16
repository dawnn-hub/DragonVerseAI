// D&D 5e Loot Engine - AAA Quality Loot Generation
// Based on DMG treasure tables with creature type considerations

import { SRD_WEAPONS, SRD_ARMOR, SRD_ADVENTURING_GEAR, SRD_TOOLS, SRD_MAGIC_ARMOR, SRD_POTIONS, type EquipmentItem } from './equipment';

// Master equipment lookup - combines all SRD databases
const ALL_EQUIPMENT: Partial<EquipmentItem>[] = [
  ...SRD_WEAPONS,
  ...SRD_ARMOR,
  ...SRD_MAGIC_ARMOR,
  ...SRD_ADVENTURING_GEAR,
  ...SRD_TOOLS,
  ...SRD_POTIONS,
];

// Lookup function to get full item details from the database
export function lookupEquipmentByName(name: string): Partial<EquipmentItem> | null {
  // Exact match first
  let item = ALL_EQUIPMENT.find(e => e.name?.toLowerCase() === name.toLowerCase());
  if (item) return item;
  
  // Try partial match (for cases like "Studded Leather" vs "Studded Leather Armor")
  item = ALL_EQUIPMENT.find(e => 
    e.name?.toLowerCase().includes(name.toLowerCase()) ||
    name.toLowerCase().includes(e.name?.toLowerCase() || '')
  );
  
  return item || null;
}

// Get full item with all stats for loot drops
export function getFullItemForLoot(itemName: string, category: string): {
  name: string;
  rarity: string;
  value: number;
  description: string;
  category: string;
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
} {
  const dbItem = lookupEquipmentByName(itemName);
  
  if (dbItem) {
    // Build description from stats
    let description = dbItem.description || '';
    
    // Weapon description
    if (dbItem.damageAmount) {
      description = `${dbItem.damageAmount} ${dbItem.damageType || 'damage'}`;
      if (dbItem.properties && dbItem.properties.length > 0) {
        description += `. Properties: ${dbItem.properties.join(', ')}`;
      }
    }
    
    // Armor description
    if (dbItem.acBase !== undefined) {
      description = `AC: ${dbItem.acBase}`;
      if (dbItem.acDexBonus) {
        description += dbItem.maxDexBonus ? ` + DEX (max ${dbItem.maxDexBonus})` : ' + DEX';
      }
      if (dbItem.acBonus) {
        description += ` (+${dbItem.acBonus} magical bonus)`;
      }
      if (dbItem.stealthDisadvantage) {
        description += '. Stealth disadvantage';
      }
      if (dbItem.strengthRequirement) {
        description += `. Requires STR ${dbItem.strengthRequirement}`;
      }
    }
    
    return {
      name: dbItem.name || itemName,
      rarity: dbItem.rarity || 'common',
      value: dbItem.costValue || 10,
      description: description || `${category} item`,
      category: dbItem.category || category,
      damage: dbItem.damageAmount,
      damageType: dbItem.damageType,
      properties: dbItem.properties,
      acBase: dbItem.acBase,
      acBonus: dbItem.acBonus,
      acDexBonus: dbItem.acDexBonus,
      maxDexBonus: dbItem.maxDexBonus !== null ? dbItem.maxDexBonus : undefined,
      armorType: dbItem.armorType,
      weight: dbItem.weight,
      magical: dbItem.magical,
    };
  }
  
  // Fallback for items not in database - log warning for debugging
  console.warn(`[LootEngine] Item "${itemName}" not found in SRD database, using fallback`);
  return {
    name: itemName,
    rarity: 'common',
    value: 10,
    description: `Standard ${category}`,
    category: category,
  };
}

// Creature types per D&D 5e rules
export type CreatureType = 
  | 'beast' 
  | 'humanoid' 
  | 'undead' 
  | 'dragon' 
  | 'elemental' 
  | 'fiend' 
  | 'celestial' 
  | 'aberration' 
  | 'construct' 
  | 'fey' 
  | 'giant' 
  | 'monstrosity' 
  | 'ooze' 
  | 'plant';

// CR to XP mapping (DMG)
export const CR_XP_TABLE: Record<string, number> = {
  '0': 10,
  '1/8': 25,
  '0.125': 25,
  '1/4': 50,
  '0.25': 50,
  '1/2': 100,
  '0.5': 100,
  '1': 200,
  '2': 450,
  '3': 700,
  '4': 1100,
  '5': 1800,
  '6': 2300,
  '7': 2900,
  '8': 3900,
  '9': 5000,
  '10': 5900,
  '11': 7200,
  '12': 8400,
  '13': 10000,
  '14': 11500,
  '15': 13000,
  '16': 15000,
  '17': 18000,
  '18': 20000,
  '19': 22000,
  '20': 25000,
  '21': 33000,
  '22': 41000,
  '23': 50000,
  '24': 62000,
  '25': 75000,
  '26': 90000,
  '27': 105000,
  '28': 120000,
  '29': 135000,
  '30': 155000,
};

// Individual treasure by CR (DMG p. 136)
export const INDIVIDUAL_TREASURE: Record<string, { copper?: string; silver?: string; electrum?: string; gold?: string; platinum?: string }[]> = {
  '0-4': [
    { copper: '5d6' },
    { silver: '4d6' },
    { electrum: '3d6' },
    { gold: '3d6' },
  ],
  '5-10': [
    { copper: '4d6x100', silver: '1d6x10' },
    { silver: '6d6x10', gold: '2d6x10' },
    { electrum: '3d6x10', gold: '2d6x10' },
    { gold: '4d6x10' },
    { gold: '2d6x10', platinum: '3d6' },
  ],
  '11-16': [
    { silver: '4d6x100', gold: '1d6x100' },
    { electrum: '1d6x100', gold: '1d6x100' },
    { gold: '2d6x100', platinum: '1d6x10' },
    { gold: '2d6x100', platinum: '2d6x10' },
  ],
  '17+': [
    { electrum: '2d6x1000', gold: '8d6x100' },
    { gold: '1d6x1000', platinum: '1d6x100' },
    { gold: '1d6x1000', platinum: '2d6x100' },
    { platinum: '2d6x100' },
  ],
};

// Beast component drops - beasts don't drop gold, they drop parts
export interface BeastComponent {
  name: string;
  value: number; // gold value
  rarity: 'common' | 'uncommon' | 'rare';
  description: string;
}

export const BEAST_COMPONENTS: Record<string, BeastComponent[]> = {
  wolf: [
    { name: 'Wolf Pelt', value: 5, rarity: 'common', description: 'A thick gray wolf pelt, useful for crafting or trade.' },
    { name: 'Wolf Fangs', value: 2, rarity: 'common', description: 'Sharp canine teeth, useful for trinkets or alchemy.' },
  ],
  direwolf: [
    { name: 'Dire Wolf Pelt', value: 15, rarity: 'uncommon', description: 'A massive dire wolf pelt of exceptional quality.' },
    { name: 'Dire Wolf Fangs', value: 5, rarity: 'uncommon', description: 'Enormous fangs from a dire wolf.' },
    { name: 'Dire Wolf Heart', value: 25, rarity: 'rare', description: 'The heart of a dire wolf, prized by alchemists.' },
  ],
  bear: [
    { name: 'Bear Pelt', value: 10, rarity: 'common', description: 'A thick brown bear pelt.' },
    { name: 'Bear Claws', value: 5, rarity: 'common', description: 'Massive bear claws, useful for crafting.' },
    { name: 'Bear Fat', value: 3, rarity: 'common', description: 'Rendered bear fat, useful for cooking and alchemy.' },
  ],
  boar: [
    { name: 'Boar Hide', value: 3, rarity: 'common', description: 'Tough boar hide, useful for leather.' },
    { name: 'Boar Tusks', value: 2, rarity: 'common', description: 'Curved tusks from a wild boar.' },
    { name: 'Wild Boar Meat', value: 1, rarity: 'common', description: 'Fresh meat from a wild boar.' },
  ],
  spider: [
    { name: 'Spider Silk', value: 5, rarity: 'common', description: 'Strong silk threads from a giant spider.' },
    { name: 'Spider Venom Sac', value: 15, rarity: 'uncommon', description: 'A venom sac that can be harvested for poison.' },
    { name: 'Spider Eyes', value: 3, rarity: 'common', description: 'Multifaceted spider eyes, useful in alchemy.' },
  ],
  snake: [
    { name: 'Snake Skin', value: 3, rarity: 'common', description: 'Patterned snake skin, useful for crafting.' },
    { name: 'Snake Venom', value: 10, rarity: 'uncommon', description: 'Potent venom extracted from the snake.' },
    { name: 'Snake Fangs', value: 2, rarity: 'common', description: 'Hollow fangs, prized for dart making.' },
  ],
  rat: [
    { name: 'Rat Tail', value: 1, rarity: 'common', description: 'A greasy rat tail. Some alchemists use these.' },
    { name: 'Rat Pelt', value: 1, rarity: 'common', description: 'A small, matted pelt.' },
  ],
  bat: [
    { name: 'Bat Wing', value: 2, rarity: 'common', description: 'Leathery bat wings, used in potions.' },
    { name: 'Bat Guano', value: 1, rarity: 'common', description: 'Material component for Fireball spell.' },
  ],
  default: [
    { name: 'Beast Hide', value: 3, rarity: 'common', description: 'Animal hide that can be tanned.' },
    { name: 'Beast Bones', value: 1, rarity: 'common', description: 'Bones useful for crafting or fertilizer.' },
    { name: 'Raw Meat', value: 1, rarity: 'common', description: 'Fresh meat from a wild creature.' },
  ],
};

// Undead drops - no gold, unique components
export const UNDEAD_COMPONENTS: BeastComponent[] = [
  { name: 'Bone Dust', value: 5, rarity: 'common', description: 'Ground bone dust, a necromancy component.' },
  { name: 'Grave Dirt', value: 3, rarity: 'common', description: 'Earth from where the undead rose.' },
  { name: 'Tattered Shroud', value: 2, rarity: 'common', description: 'A decaying burial shroud.' },
  { name: 'Necrotic Essence', value: 15, rarity: 'uncommon', description: 'Condensed necrotic energy, useful in dark rituals.' },
  { name: 'Soul Fragment', value: 50, rarity: 'rare', description: 'A shard of trapped soul energy.' },
  { name: 'Lich Phylactery Shard', value: 500, rarity: 'rare', description: 'A fragment of a destroyed phylactery.' },
];

// Elemental drops - essence and gems
export const ELEMENTAL_COMPONENTS: Record<string, BeastComponent[]> = {
  fire: [
    { name: 'Fire Essence', value: 25, rarity: 'uncommon', description: 'Pure elemental fire, burns without fuel.' },
    { name: 'Charred Core', value: 50, rarity: 'rare', description: 'The solidified heart of a fire elemental.' },
    { name: 'Ember Dust', value: 10, rarity: 'common', description: 'Glowing ash that never cools.' },
  ],
  water: [
    { name: 'Water Essence', value: 25, rarity: 'uncommon', description: 'Pure elemental water, impossibly clear.' },
    { name: 'Aqua Core', value: 50, rarity: 'rare', description: 'A sphere of water that defies gravity.' },
    { name: 'Sea Foam', value: 10, rarity: 'common', description: 'Magical foam that never dissipates.' },
  ],
  earth: [
    { name: 'Earth Essence', value: 25, rarity: 'uncommon', description: 'Pure elemental earth, impossibly heavy.' },
    { name: 'Stone Core', value: 50, rarity: 'rare', description: 'A perfectly spherical stone core.' },
    { name: 'Elemental Dust', value: 10, rarity: 'common', description: 'Fine mineral dust with magical properties.' },
  ],
  air: [
    { name: 'Air Essence', value: 25, rarity: 'uncommon', description: 'Bottled wind that swirls eternally.' },
    { name: 'Storm Core', value: 50, rarity: 'rare', description: 'Condensed storm energy.' },
    { name: 'Zephyr Dust', value: 10, rarity: 'common', description: 'Magical dust that floats.' },
  ],
  default: [
    { name: 'Elemental Residue', value: 15, rarity: 'common', description: 'Leftover elemental energy.' },
    { name: 'Planar Dust', value: 20, rarity: 'uncommon', description: 'Dust from the elemental planes.' },
  ],
};

// Dragon hoard components - scales, teeth, and treasure
export const DRAGON_COMPONENTS: BeastComponent[] = [
  { name: 'Dragon Scale', value: 100, rarity: 'rare', description: 'A lustrous scale from a dragon, extremely durable.' },
  { name: 'Dragon Tooth', value: 75, rarity: 'rare', description: 'A massive fang, sharp as a blade.' },
  { name: 'Dragon Blood (vial)', value: 50, rarity: 'uncommon', description: 'Potent blood with magical properties.' },
  { name: 'Dragon Heart', value: 500, rarity: 'rare', description: 'The still-warm heart of a dragon.' },
  { name: 'Dragon Eye', value: 200, rarity: 'rare', description: 'A preserved dragon eye, a powerful focus.' },
];

// Fiend components
export const FIEND_COMPONENTS: BeastComponent[] = [
  { name: 'Demon Ichor', value: 25, rarity: 'uncommon', description: 'Black blood of a demon, burns mortals.' },
  { name: 'Devil Horn Fragment', value: 35, rarity: 'uncommon', description: 'A piece of a devil\'s horn.' },
  { name: 'Infernal Iron', value: 50, rarity: 'rare', description: 'Metal forged in the Nine Hells.' },
  { name: 'Soul Coin', value: 100, rarity: 'rare', description: 'A coin containing a trapped soul.' },
  { name: 'Brimstone Shard', value: 15, rarity: 'common', description: 'Sulfurous stone from the lower planes.' },
];

// Construct drops - no gold, mechanical parts
export const CONSTRUCT_COMPONENTS: BeastComponent[] = [
  { name: 'Arcane Cog', value: 25, rarity: 'uncommon', description: 'A precisely crafted magical gear.' },
  { name: 'Animated Core', value: 75, rarity: 'rare', description: 'The enchanted core that gave the construct life.' },
  { name: 'Golem Clay', value: 15, rarity: 'common', description: 'Magically imbued clay.' },
  { name: 'Mithral Scraps', value: 50, rarity: 'rare', description: 'Fragments of mithral plating.' },
  { name: 'Clockwork Gears', value: 10, rarity: 'common', description: 'Intricate mechanical components.' },
];

// Aberration components
export const ABERRATION_COMPONENTS: BeastComponent[] = [
  { name: 'Strange Ichor', value: 20, rarity: 'uncommon', description: 'Otherworldly fluid from beyond.' },
  { name: 'Mind Crystal', value: 75, rarity: 'rare', description: 'A crystal that resonates with psychic energy.' },
  { name: 'Tentacle', value: 10, rarity: 'common', description: 'A severed tentacle, still twitching.' },
  { name: 'Eye of the Deep', value: 100, rarity: 'rare', description: 'An eye from an aberrant creature.' },
  { name: 'Void Dust', value: 30, rarity: 'uncommon', description: 'Dust from the Far Realm.' },
];

// Fey components
export const FEY_COMPONENTS: BeastComponent[] = [
  { name: 'Fey Dust', value: 15, rarity: 'common', description: 'Glittering dust from a fey creature.' },
  { name: 'Pixie Wing', value: 25, rarity: 'uncommon', description: 'Iridescent wing from a pixie.' },
  { name: 'Faerie Flower', value: 20, rarity: 'uncommon', description: 'A flower that blooms in moonlight.' },
  { name: 'Glamour Essence', value: 50, rarity: 'rare', description: 'Pure fey magic, can create illusions.' },
  { name: 'Satyr Horn', value: 30, rarity: 'uncommon', description: 'A curved horn from a satyr.' },
];

// Plant components
export const PLANT_COMPONENTS: BeastComponent[] = [
  { name: 'Verdant Sap', value: 10, rarity: 'common', description: 'Magical sap with healing properties.' },
  { name: 'Awakened Bark', value: 15, rarity: 'common', description: 'Bark from an awakened tree.' },
  { name: 'Living Wood', value: 25, rarity: 'uncommon', description: 'Wood that continues to grow.' },
  { name: 'Blight Spores', value: 20, rarity: 'uncommon', description: 'Dangerous spores from a blight.' },
  { name: 'Heart of the Forest', value: 75, rarity: 'rare', description: 'The magical core of a powerful plant creature.' },
];

// Ooze components
export const OOZE_COMPONENTS: BeastComponent[] = [
  { name: 'Acidic Residue', value: 15, rarity: 'common', description: 'Caustic slime that dissolves metal.' },
  { name: 'Ooze Core', value: 30, rarity: 'uncommon', description: 'The nucleus of an ooze creature.' },
  { name: 'Gelatinous Cube Fragment', value: 25, rarity: 'uncommon', description: 'A still-acidic piece of cube.' },
  { name: 'Preserved Remains', value: 10, rarity: 'common', description: 'Items found floating in the ooze.' },
];

// Giant components - they carry stuff
export const GIANT_COMPONENTS: BeastComponent[] = [
  { name: 'Giant Fingernail', value: 5, rarity: 'common', description: 'Enormous fingernail, tough as leather.' },
  { name: 'Giant Tooth', value: 15, rarity: 'common', description: 'A tooth the size of a dagger.' },
  { name: 'Giant Hair Bundle', value: 3, rarity: 'common', description: 'Coarse giant hair, can be woven.' },
];

// Monstrosity components
export const MONSTROSITY_COMPONENTS: BeastComponent[] = [
  { name: 'Monster Hide', value: 20, rarity: 'common', description: 'Tough hide from a fearsome creature.' },
  { name: 'Venomous Gland', value: 35, rarity: 'uncommon', description: 'A gland containing potent venom.' },
  { name: 'Monster Fang', value: 15, rarity: 'common', description: 'A deadly fang or claw.' },
  { name: 'Chimera Blood', value: 50, rarity: 'rare', description: 'Blood containing multiple creature essences.' },
  { name: 'Basilisk Eye', value: 100, rarity: 'rare', description: 'An eye that retains petrifying magic.' },
];

// Celestial components
export const CELESTIAL_COMPONENTS: BeastComponent[] = [
  { name: 'Angel Feather', value: 100, rarity: 'rare', description: 'A radiant feather from a celestial being.' },
  { name: 'Divine Light (vial)', value: 50, rarity: 'rare', description: 'Bottled radiance from the upper planes.' },
  { name: 'Celestial Essence', value: 75, rarity: 'rare', description: 'Pure good energy, banishes evil.' },
  { name: 'Halo Fragment', value: 150, rarity: 'rare', description: 'A piece of a celestial\'s halo.' },
];

// Humanoid equipment - they carry actual gear and gold
export const HUMANOID_EQUIPMENT: { name: string; category: string; chance: number }[] = [
  // Weapons
  { name: 'Dagger', category: 'weapon', chance: 0.15 },
  { name: 'Shortsword', category: 'weapon', chance: 0.10 },
  { name: 'Longsword', category: 'weapon', chance: 0.05 },
  { name: 'Handaxe', category: 'weapon', chance: 0.08 },
  { name: 'Mace', category: 'weapon', chance: 0.06 },
  { name: 'Spear', category: 'weapon', chance: 0.08 },
  { name: 'Shortbow', category: 'weapon', chance: 0.08 },
  { name: 'Light Crossbow', category: 'weapon', chance: 0.05 },
  // Armor
  { name: 'Leather Armor', category: 'armor', chance: 0.10 },
  { name: 'Studded Leather Armor', category: 'armor', chance: 0.05 },
  { name: 'Chain Shirt', category: 'armor', chance: 0.03 },
  { name: 'Shield', category: 'armor', chance: 0.08 },
  // Gear
  { name: 'Potion of Healing', category: 'consumable', chance: 0.10 },
  { name: 'Thieves\' Tools', category: 'tool', chance: 0.02 },
  { name: 'Rope (50 feet)', category: 'gear', chance: 0.05 },
  { name: 'Torch', category: 'gear', chance: 0.08 },
];

// Rarity-based magic item tables
export type ItemRarity = 'mundane' | 'common' | 'uncommon' | 'rare' | 'very-rare' | 'legendary';

export const MAGIC_ITEM_POOLS: Record<ItemRarity, { name: string; value: number; description: string }[]> = {
  mundane: [],
  common: [
    { name: 'Potion of Healing', value: 50, description: 'Restores 2d4+2 HP' },
    { name: 'Potion of Climbing', value: 50, description: 'Gain climbing speed for 1 hour' },
    { name: 'Candle of the Deep', value: 50, description: 'Candle that burns underwater' },
    { name: 'Ear Horn of Hearing', value: 50, description: '+1 to Perception checks' },
    { name: 'Mystery Key', value: 50, description: 'Opens one random lock, then becomes mundane' },
  ],
  uncommon: [
    { name: 'Potion of Greater Healing', value: 150, description: 'Restores 4d4+4 HP' },
    { name: 'Bag of Holding', value: 400, description: 'Extradimensional storage space' },
    { name: 'Boots of Elvenkind', value: 400, description: 'Advantage on Stealth checks' },
    { name: 'Cloak of Elvenkind', value: 400, description: 'Advantage on Stealth, disadvantage to spot you' },
    { name: 'Goggles of Night', value: 400, description: 'Gain darkvision 60 feet' },
    { name: 'Sending Stones', value: 400, description: 'Communicate over any distance' },
    { name: 'Wand of Magic Detection', value: 400, description: 'Cast Detect Magic 3/day' },
    { name: '+1 Weapon', value: 500, description: '+1 to attack and damage rolls' },
    { name: '+1 Armor', value: 500, description: '+1 to AC' },
    { name: '+1 Shield', value: 500, description: '+1 to AC on top of shield bonus' },
  ],
  rare: [
    { name: 'Potion of Superior Healing', value: 500, description: 'Restores 8d4+8 HP' },
    { name: 'Flame Tongue', value: 5000, description: 'Sword that deals extra 2d6 fire damage' },
    { name: 'Ring of Protection', value: 3500, description: '+1 to AC and saving throws' },
    { name: 'Cloak of Protection', value: 3500, description: '+1 to AC and saving throws' },
    { name: 'Amulet of Health', value: 5000, description: 'Constitution becomes 19' },
    { name: 'Belt of Giant Strength (Hill)', value: 5000, description: 'Strength becomes 21' },
    { name: '+2 Weapon', value: 4000, description: '+2 to attack and damage rolls' },
    { name: '+2 Armor', value: 4000, description: '+2 to AC' },
  ],
  'very-rare': [
    { name: 'Potion of Supreme Healing', value: 1000, description: 'Restores 10d4+20 HP' },
    { name: 'Staff of Fire', value: 16000, description: 'Cast fire spells, regains charges daily' },
    { name: 'Staff of Power', value: 25000, description: '+2 AC, saves, spell attacks; multiple spell options' },
    { name: 'Robe of Stars', value: 20000, description: '+1 saves, cast Magic Missile, travel to Astral' },
    { name: 'Tome of Understanding', value: 25000, description: 'Permanently increase Wisdom by 2' },
    { name: '+3 Weapon', value: 20000, description: '+3 to attack and damage rolls' },
    { name: '+3 Armor', value: 20000, description: '+3 to AC' },
  ],
  legendary: [
    { name: 'Vorpal Sword', value: 50000, description: 'Critical hits decapitate on 20' },
    { name: 'Staff of the Magi', value: 50000, description: 'Ultimate spellcaster staff' },
    { name: 'Luck Blade', value: 50000, description: '+1 sword with Wish spells stored' },
    { name: 'Holy Avenger', value: 50000, description: '+3 sword, extra vs fiends/undead, aura' },
    { name: 'Rod of Lordly Might', value: 50000, description: 'Transforming weapon with many abilities' },
    { name: 'Robe of the Archmagi', value: 50000, description: '+2 AC, advantage on saves vs magic, +2 spell DC' },
  ],
};

// Roll dice helper
function rollDice(notation: string): number {
  const match = notation.match(/(\d+)d(\d+)(?:x(\d+))?/i);
  if (!match) return parseInt(notation) || 0;
  
  const [, count, sides, multiplier] = match;
  let total = 0;
  for (let i = 0; i < parseInt(count); i++) {
    total += Math.floor(Math.random() * parseInt(sides)) + 1;
  }
  return total * (parseInt(multiplier) || 1);
}

// Get CR bracket for treasure table
function getCRBracket(cr: number): string {
  if (cr <= 4) return '0-4';
  if (cr <= 10) return '5-10';
  if (cr <= 16) return '11-16';
  return '17+';
}

// Determine creature type from name
export function getCreatureType(name: string): CreatureType {
  const nameLower = name.toLowerCase();
  
  // Beasts
  if (/wolf|bear|boar|spider|snake|rat|bat|lion|tiger|eagle|hawk|panther|deer|elk|horse|ox|cow|pig|chicken|dog|cat|ape|badger|weasel|crab|crocodile|frog|owl|raven|scorpion|shark|vulture|hyena|jackal|mammoth|rhinoceros|octopus|squid|constrictor|viper|winter wolf|dire/i.test(nameLower)) {
    return 'beast';
  }
  
  // Dragons
  if (/dragon|drake|wyvern|wyrm/i.test(nameLower)) {
    return 'dragon';
  }
  
  // Undead
  if (/zombie|skeleton|ghost|specter|wraith|wight|vampire|lich|mummy|ghoul|banshee|revenant|shadow|death knight/i.test(nameLower)) {
    return 'undead';
  }
  
  // Elementals
  if (/elemental|mephit|salamander|water weird|galeb duhr|gargoyle|xorn|efreeti|djinni|marid|dao/i.test(nameLower)) {
    return 'elemental';
  }
  
  // Fiends
  if (/demon|devil|imp|quasit|succubus|incubus|hell hound|nightmare|balor|pit fiend|marilith|vrock|hezrou|glabrezu|nalfeshnee/i.test(nameLower)) {
    return 'fiend';
  }
  
  // Celestials
  if (/angel|deva|planetar|solar|couatl|unicorn|pegasus|ki-rin/i.test(nameLower)) {
    return 'celestial';
  }
  
  // Constructs
  if (/golem|animated|construct|shield guardian|homunculus|scarecrow|helmed horror|modron/i.test(nameLower)) {
    return 'construct';
  }
  
  // Aberrations
  if (/aboleth|beholder|mind flayer|illithid|chuul|cloaker|gibbering|nothic|otyugh|slaad|intellect devourer/i.test(nameLower)) {
    return 'aberration';
  }
  
  // Fey
  if (/fey|pixie|sprite|dryad|satyr|hag|quickling|redcap|meenlock|blink dog/i.test(nameLower)) {
    return 'fey';
  }
  
  // Giants
  if (/giant|ogre|troll|ettin|cyclops/i.test(nameLower)) {
    return 'giant';
  }
  
  // Monstrosities
  if (/basilisk|behir|bulette|chimera|cockatrice|darkmantle|displacer|ettercap|grick|griffon|harpy|hippogriff|hydra|kraken|lamia|manticore|medusa|mimic|minotaur|owlbear|peryton|phase spider|purple worm|remorhaz|roc|roper|rust monster|tarrasque|umber hulk|yeti/i.test(nameLower)) {
    return 'monstrosity';
  }
  
  // Oozes
  if (/ooze|slime|jelly|cube|pudding/i.test(nameLower)) {
    return 'ooze';
  }
  
  // Plants
  if (/treant|blight|shambling mound|myconid|vegepygmy|awakened|shrieker|violet fungus/i.test(nameLower)) {
    return 'plant';
  }
  
  // Default to humanoid
  return 'humanoid';
}

// Get beast-specific component pool
function getBeastComponentPool(name: string): BeastComponent[] {
  const nameLower = name.toLowerCase();
  
  for (const [key, pool] of Object.entries(BEAST_COMPONENTS)) {
    if (nameLower.includes(key)) {
      return pool;
    }
  }
  return BEAST_COMPONENTS.default;
}

// Get elemental subtype
function getElementalSubtype(name: string): string {
  const nameLower = name.toLowerCase();
  if (/fire|flame|magma|lava|efreeti|salamander/i.test(nameLower)) return 'fire';
  if (/water|ice|frost|cold|marid|water weird/i.test(nameLower)) return 'water';
  if (/earth|stone|rock|mud|dao|xorn|galeb/i.test(nameLower)) return 'earth';
  if (/air|wind|storm|lightning|djinni/i.test(nameLower)) return 'air';
  return 'default';
}

// Main loot result interface
export interface LootResult {
  gold: number;
  items: { name: string; rarity: string; value: number; description: string; category?: string }[];
  components: BeastComponent[];
  xp: number;
}

// Generate loot for a single defeated enemy
// xp parameter takes precedence - use Monster Registry's experiencePoints as source of truth
export function generateEnemyLoot(
  enemyName: string,
  cr: number,
  isBoss: boolean = false,
  xp?: number
): LootResult {
  const creatureType = getCreatureType(enemyName);
  // Use provided XP (from Monster Registry) if available, otherwise fall back to CR lookup
  const calculatedXp = xp !== undefined && xp > 0 
    ? xp 
    : (CR_XP_TABLE[String(cr)] || Math.max(10, Math.floor(cr * 200)));
  const result: LootResult = {
    gold: 0,
    items: [],
    components: [],
    xp: calculatedXp,
  };
  
  // CR-based drop chance and rarity
  const baseDropChance = isBoss ? 1.0 : Math.min(0.1 + cr * 0.1, 0.75);
  const rarityTier = isBoss 
    ? (cr >= 17 ? 'legendary' : cr >= 11 ? 'very-rare' : cr >= 5 ? 'rare' : 'uncommon')
    : (cr >= 17 ? 'very-rare' : cr >= 11 ? 'rare' : cr >= 5 ? 'uncommon' : 'common');
  
  switch (creatureType) {
    case 'beast':
      // Beasts drop components, not gold or equipment
      const beastPool = getBeastComponentPool(enemyName);
      const componentCount = isBoss ? 3 : Math.random() < 0.5 ? 2 : 1;
      for (let i = 0; i < componentCount; i++) {
        const component = beastPool[Math.floor(Math.random() * beastPool.length)];
        // Check for duplicates
        if (!result.components.find(c => c.name === component.name)) {
          result.components.push({ ...component });
        }
      }
      // Larger beasts might have more valuable pelts
      if (isBoss || cr >= 3) {
        result.components.forEach(c => {
          c.value = Math.floor(c.value * (1 + cr * 0.3));
        });
      }
      break;
      
    case 'humanoid':
      // Humanoids drop gold and equipment
      const crBracket = getCRBracket(cr);
      const treasureTable = INDIVIDUAL_TREASURE[crBracket];
      const treasureRoll = treasureTable[Math.floor(Math.random() * treasureTable.length)];
      
      // Calculate gold
      if (treasureRoll.gold) result.gold += rollDice(treasureRoll.gold);
      if (treasureRoll.silver) result.gold += Math.floor(rollDice(treasureRoll.silver) / 10);
      if (treasureRoll.copper) result.gold += Math.floor(rollDice(treasureRoll.copper) / 100);
      if (treasureRoll.platinum) result.gold += rollDice(treasureRoll.platinum) * 10;
      
      // Equipment drops - pull full item data from SRD database
      for (const equip of HUMANOID_EQUIPMENT) {
        const adjustedChance = equip.chance * (1 + cr * 0.1) * (isBoss ? 2 : 1);
        if (Math.random() < adjustedChance) {
          // Use SRD database lookup for full item details
          const fullItem = getFullItemForLoot(equip.name, equip.category);
          result.items.push(fullItem);
          break; // Only one equipment drop typically
        }
      }
      
      // Magic item chance for higher CR
      if (Math.random() < baseDropChance) {
        const magicPool = MAGIC_ITEM_POOLS[rarityTier as ItemRarity] || MAGIC_ITEM_POOLS.common;
        if (magicPool.length > 0) {
          const magicItem = magicPool[Math.floor(Math.random() * magicPool.length)];
          result.items.push({
            ...magicItem,
            rarity: rarityTier,
            category: 'magic',
          });
        }
      }
      break;
      
    case 'undead':
      // Undead drop components, maybe cursed items
      const undeadComponentCount = isBoss ? 2 : 1;
      for (let i = 0; i < undeadComponentCount; i++) {
        // Higher CR = better components
        const filteredPool = cr >= 5 
          ? UNDEAD_COMPONENTS 
          : UNDEAD_COMPONENTS.filter(c => c.rarity !== 'rare');
        const component = filteredPool[Math.floor(Math.random() * filteredPool.length)];
        if (!result.components.find(c => c.name === component.name)) {
          result.components.push({ ...component });
        }
      }
      // Some undead might have treasure from their living days
      if (Math.random() < 0.3) {
        result.gold += Math.floor(Math.random() * cr * 10);
      }
      break;
      
    case 'dragon':
      // Dragons have hoards - lots of gold and good items
      result.gold = Math.floor(cr * 100 * (0.5 + Math.random()));
      if (isBoss) result.gold *= 3;
      
      // Dragon components
      const dragonComponentCount = isBoss ? 4 : 2;
      for (let i = 0; i < dragonComponentCount; i++) {
        const component = DRAGON_COMPONENTS[Math.floor(Math.random() * DRAGON_COMPONENTS.length)];
        if (!result.components.find(c => c.name === component.name)) {
          result.components.push({ 
            ...component,
            value: Math.floor(component.value * (1 + cr * 0.1)) 
          });
        }
      }
      
      // High chance of magic items
      if (Math.random() < 0.8 || isBoss) {
        const magicPool = MAGIC_ITEM_POOLS[rarityTier as ItemRarity] || MAGIC_ITEM_POOLS.rare;
        if (magicPool.length > 0) {
          const magicItem = magicPool[Math.floor(Math.random() * magicPool.length)];
          result.items.push({
            ...magicItem,
            rarity: rarityTier,
            category: 'magic',
          });
        }
      }
      break;
      
    case 'elemental':
      // Elementals drop essences, no gold
      const elementType = getElementalSubtype(enemyName);
      const elementPool = ELEMENTAL_COMPONENTS[elementType] || ELEMENTAL_COMPONENTS.default;
      const elementCount = isBoss ? 3 : Math.random() < 0.5 ? 2 : 1;
      for (let i = 0; i < elementCount; i++) {
        const component = elementPool[Math.floor(Math.random() * elementPool.length)];
        if (!result.components.find(c => c.name === component.name)) {
          result.components.push({ ...component });
        }
      }
      break;
      
    case 'fiend':
      // Fiends drop infernal components and sometimes soul coins
      const fiendCount = isBoss ? 3 : 1;
      for (let i = 0; i < fiendCount; i++) {
        const component = FIEND_COMPONENTS[Math.floor(Math.random() * FIEND_COMPONENTS.length)];
        if (!result.components.find(c => c.name === component.name)) {
          result.components.push({ ...component });
        }
      }
      // Some gold (stolen from victims)
      if (Math.random() < 0.4) {
        result.gold += Math.floor(cr * 15 * Math.random());
      }
      break;
      
    case 'celestial':
      // Celestials drop radiant components, no gold (they don't care for material wealth)
      const celestialCount = isBoss ? 3 : 1;
      for (let i = 0; i < celestialCount; i++) {
        const component = CELESTIAL_COMPONENTS[Math.floor(Math.random() * CELESTIAL_COMPONENTS.length)];
        if (!result.components.find(c => c.name === component.name)) {
          result.components.push({ ...component });
        }
      }
      break;
      
    case 'construct':
      // Constructs drop mechanical parts, no gold
      const constructCount = isBoss ? 3 : Math.random() < 0.5 ? 2 : 1;
      for (let i = 0; i < constructCount; i++) {
        const component = CONSTRUCT_COMPONENTS[Math.floor(Math.random() * CONSTRUCT_COMPONENTS.length)];
        if (!result.components.find(c => c.name === component.name)) {
          result.components.push({ ...component });
        }
      }
      break;
      
    case 'aberration':
      // Aberrations drop strange components
      const aberrationCount = isBoss ? 3 : 1;
      for (let i = 0; i < aberrationCount; i++) {
        const component = ABERRATION_COMPONENTS[Math.floor(Math.random() * ABERRATION_COMPONENTS.length)];
        if (!result.components.find(c => c.name === component.name)) {
          result.components.push({ ...component });
        }
      }
      break;
      
    case 'fey':
      // Fey drop magical components
      const feyCount = isBoss ? 3 : Math.random() < 0.5 ? 2 : 1;
      for (let i = 0; i < feyCount; i++) {
        const component = FEY_COMPONENTS[Math.floor(Math.random() * FEY_COMPONENTS.length)];
        if (!result.components.find(c => c.name === component.name)) {
          result.components.push({ ...component });
        }
      }
      // Fey sometimes have stolen trinkets
      if (Math.random() < 0.3) {
        result.gold += Math.floor(Math.random() * 20);
      }
      break;
      
    case 'giant':
      // Giants carry gold and sometimes equipment
      result.gold = Math.floor(cr * 20 * (0.5 + Math.random()));
      
      // Giant components
      const giantCount = isBoss ? 3 : 1;
      for (let i = 0; i < giantCount; i++) {
        const component = GIANT_COMPONENTS[Math.floor(Math.random() * GIANT_COMPONENTS.length)];
        if (!result.components.find(c => c.name === component.name)) {
          result.components.push({ ...component });
        }
      }
      
      // Giants might have oversized equipment (flavor only, can't be used)
      if (Math.random() < 0.3) {
        result.items.push({
          name: 'Giant-sized Club',
          rarity: 'common',
          value: 5,
          description: 'A massive club, too large for normal use but valuable as a curiosity.',
          category: 'curiosity',
        });
      }
      break;
      
    case 'monstrosity':
      // Monstrosities drop components
      const monstrosityCount = isBoss ? 3 : Math.random() < 0.5 ? 2 : 1;
      const monstrosityFiltered = cr >= 5 
        ? MONSTROSITY_COMPONENTS 
        : MONSTROSITY_COMPONENTS.filter(c => c.rarity !== 'rare');
      for (let i = 0; i < monstrosityCount; i++) {
        const component = monstrosityFiltered[Math.floor(Math.random() * monstrosityFiltered.length)];
        if (!result.components.find(c => c.name === component.name)) {
          result.components.push({ ...component });
        }
      }
      // Some monstrosities have treasure in their lairs
      if (Math.random() < 0.2) {
        result.gold += Math.floor(cr * 10 * Math.random());
      }
      break;
      
    case 'ooze':
      // Oozes drop residue and sometimes things they've absorbed
      const oozeCount = isBoss ? 2 : 1;
      for (let i = 0; i < oozeCount; i++) {
        const component = OOZE_COMPONENTS[Math.floor(Math.random() * OOZE_COMPONENTS.length)];
        if (!result.components.find(c => c.name === component.name)) {
          result.components.push({ ...component });
        }
      }
      // Oozes might have absorbed coins
      if (Math.random() < 0.3) {
        result.gold += Math.floor(Math.random() * 15);
      }
      break;
      
    case 'plant':
      // Plants drop natural components
      const plantCount = isBoss ? 3 : Math.random() < 0.5 ? 2 : 1;
      for (let i = 0; i < plantCount; i++) {
        const component = PLANT_COMPONENTS[Math.floor(Math.random() * PLANT_COMPONENTS.length)];
        if (!result.components.find(c => c.name === component.name)) {
          result.components.push({ ...component });
        }
      }
      break;
  }
  
  // Boss bonus: guaranteed extra magic item
  if (isBoss && result.items.length === 0) {
    const bossPool = MAGIC_ITEM_POOLS[rarityTier as ItemRarity] || MAGIC_ITEM_POOLS.uncommon;
    if (bossPool.length > 0) {
      const magicItem = bossPool[Math.floor(Math.random() * bossPool.length)];
      result.items.push({
        ...magicItem,
        rarity: rarityTier,
        category: 'magic',
      });
    }
  }
  
  return result;
}

// Generate loot for multiple enemies (combat summary)
export function generateCombatLoot(
  enemies: { name: string; cr: number; isBoss?: boolean; xp?: number }[]
): LootResult {
  const combinedResult: LootResult = {
    gold: 0,
    items: [],
    components: [],
    xp: 0,
  };
  
  for (const enemy of enemies) {
    const enemyLoot = generateEnemyLoot(enemy.name, enemy.cr, enemy.isBoss, enemy.xp);
    combinedResult.gold += enemyLoot.gold;
    combinedResult.xp += enemyLoot.xp;
    
    // Merge items (keep all)
    combinedResult.items.push(...enemyLoot.items);
    
    // Merge components (stack quantities would be better, but for now keep unique)
    for (const component of enemyLoot.components) {
      const existing = combinedResult.components.find(c => c.name === component.name);
      if (existing) {
        // Could stack quantities here in future
      } else {
        combinedResult.components.push(component);
      }
    }
  }
  
  return combinedResult;
}

// Chest rarity based on zone difficulty and player level
export type ChestRarity = 'common' | 'uncommon' | 'rare';

// Generate loot from a treasure chest
export function generateChestLoot(
  playerLevel: number,
  rarity: ChestRarity = 'common'
): LootResult {
  const result: LootResult = {
    gold: 0,
    items: [],
    components: [],
    xp: 0,
  };
  
  // Gold based on level and rarity (using individual treasure tables)
  const crEquivalent = Math.min(playerLevel, 20);
  const crBracket = getCRBracket(crEquivalent);
  const treasureTable = INDIVIDUAL_TREASURE[crBracket];
  const treasureRoll = treasureTable[Math.floor(Math.random() * treasureTable.length)];
  
  // Calculate gold from treasure roll
  for (const [coinType, dice] of Object.entries(treasureRoll)) {
    const amount = rollDice(dice);
    switch (coinType) {
      case 'copper': result.gold += Math.floor(amount / 100); break;
      case 'silver': result.gold += Math.floor(amount / 10); break;
      case 'electrum': result.gold += Math.floor(amount / 2); break;
      case 'gold': result.gold += amount; break;
      case 'platinum': result.gold += amount * 10; break;
    }
  }
  
  // Rarity multipliers for gold
  const rarityMultipliers: Record<ChestRarity, number> = {
    common: 1,
    uncommon: 1.5,
    rare: 2.5,
  };
  result.gold = Math.floor(result.gold * rarityMultipliers[rarity]);
  
  // Item drop chances based on rarity
  const itemChances: Record<ChestRarity, { equipment: number; consumable: number; magic: number }> = {
    common: { equipment: 0.4, consumable: 0.3, magic: 0.05 },
    uncommon: { equipment: 0.5, consumable: 0.4, magic: 0.2 },
    rare: { equipment: 0.7, consumable: 0.5, magic: 0.5 },
  };
  const chances = itemChances[rarity];
  
  // Roll for equipment
  if (Math.random() < chances.equipment) {
    const equipmentPool = HUMANOID_EQUIPMENT.filter(e => 
      e.category === 'weapon' || e.category === 'armor'
    );
    const equipment = equipmentPool[Math.floor(Math.random() * equipmentPool.length)];
    const fullItem = getFullItemForLoot(equipment.name, equipment.category);
    result.items.push(fullItem);
  }
  
  // Roll for consumables (potions)
  if (Math.random() < chances.consumable) {
    const potions = [
      { name: 'Potion of Healing', value: 50, description: 'Restores 2d4+2 HP' },
      { name: 'Antitoxin', value: 50, description: 'Advantage on saves vs poison for 1 hour' },
    ];
    if (playerLevel >= 5) {
      potions.push({ name: 'Potion of Greater Healing', value: 150, description: 'Restores 4d4+4 HP' });
    }
    if (playerLevel >= 10) {
      potions.push({ name: 'Potion of Superior Healing', value: 500, description: 'Restores 8d4+8 HP' });
    }
    const potion = potions[Math.floor(Math.random() * potions.length)];
    result.items.push({
      name: potion.name,
      rarity: 'common',
      value: potion.value,
      description: potion.description,
      category: 'consumable',
    });
  }
  
  // Roll for magic items
  if (Math.random() < chances.magic) {
    let magicRarity: ItemRarity = 'common';
    if (rarity === 'rare' && playerLevel >= 10) {
      magicRarity = Math.random() < 0.3 ? 'rare' : 'uncommon';
    } else if (rarity === 'uncommon' || playerLevel >= 5) {
      magicRarity = Math.random() < 0.5 ? 'uncommon' : 'common';
    }
    
    const magicPool = MAGIC_ITEM_POOLS[magicRarity];
    if (magicPool.length > 0) {
      const magicItem = magicPool[Math.floor(Math.random() * magicPool.length)];
      result.items.push({
        name: magicItem.name,
        rarity: magicRarity,
        value: magicItem.value,
        description: magicItem.description,
        category: 'magic',
      });
    }
  }
  
  // Small XP bonus for exploration
  result.xp = Math.floor(10 + playerLevel * 5 * rarityMultipliers[rarity]);
  
  return result;
}
