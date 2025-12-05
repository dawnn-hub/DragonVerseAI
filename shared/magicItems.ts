// D&D 5e Magic Items Module
// Provides magic item data from Open5e API and equipment slot management

// Maximum number of attuned items per D&D 5e rules
export const MAX_ATTUNEMENT_SLOTS = 3;

// Equipment slot definitions with display names and valid item types
export const EQUIPMENT_SLOTS = {
  head: { name: 'Head', icon: 'crown', validTypes: ['wondrous item', 'helm', 'hat', 'circlet', 'headband'] },
  neck: { name: 'Neck', icon: 'gem', validTypes: ['wondrous item', 'amulet', 'necklace', 'periapt', 'medallion', 'brooch'] },
  back: { name: 'Back', icon: 'shirt', validTypes: ['wondrous item', 'cloak', 'cape', 'mantle', 'wings'] },
  chest: { name: 'Chest', icon: 'shield', validTypes: ['armor', 'robe', 'vest'] },
  wrist: { name: 'Wrists', icon: 'watch', validTypes: ['wondrous item', 'bracers', 'bracelet', 'vambraces'] },
  hands: { name: 'Hands', icon: 'hand', validTypes: ['wondrous item', 'gloves', 'gauntlets'] },
  waist: { name: 'Waist', icon: 'ribbon', validTypes: ['wondrous item', 'belt', 'girdle', 'sash'] },
  ring1: { name: 'Ring (Left)', icon: 'circle', validTypes: ['ring'] },
  ring2: { name: 'Ring (Right)', icon: 'circle', validTypes: ['ring'] },
  feet: { name: 'Feet', icon: 'footprints', validTypes: ['wondrous item', 'boots', 'shoes', 'slippers', 'sandals'] },
  mainHand: { name: 'Main Hand', icon: 'sword', validTypes: ['weapon', 'rod', 'staff', 'wand'] },
  offHand: { name: 'Off Hand', icon: 'shield', validTypes: ['weapon', 'shield', 'rod', 'staff', 'wand'] },
  ranged: { name: 'Ranged', icon: 'target', validTypes: ['weapon'] },
  ammunition: { name: 'Ammunition', icon: 'arrow-right', validTypes: ['ammunition'] },
} as const;

export type EquipmentSlotId = keyof typeof EQUIPMENT_SLOTS;

// Magic item rarity levels with colors for UI
export const RARITY_LEVELS = {
  common: { name: 'Common', color: '#9CA3AF', bgColor: 'bg-gray-100', textColor: 'text-gray-700', borderColor: 'border-gray-300' },
  uncommon: { name: 'Uncommon', color: '#22C55E', bgColor: 'bg-green-100', textColor: 'text-green-700', borderColor: 'border-green-400' },
  rare: { name: 'Rare', color: '#3B82F6', bgColor: 'bg-blue-100', textColor: 'text-blue-700', borderColor: 'border-blue-400' },
  'very rare': { name: 'Very Rare', color: '#8B5CF6', bgColor: 'bg-purple-100', textColor: 'text-purple-700', borderColor: 'border-purple-400' },
  legendary: { name: 'Legendary', color: '#F59E0B', bgColor: 'bg-amber-100', textColor: 'text-amber-700', borderColor: 'border-amber-400' },
  artifact: { name: 'Artifact', color: '#EF4444', bgColor: 'bg-red-100', textColor: 'text-red-700', borderColor: 'border-red-400' },
} as const;

export type ItemRarity = keyof typeof RARITY_LEVELS;

// Item types for filtering
export const ITEM_TYPES = [
  'Armor',
  'Potion',
  'Ring',
  'Rod',
  'Scroll',
  'Staff',
  'Wand',
  'Weapon',
  'Wondrous Item',
] as const;

export type ItemType = typeof ITEM_TYPES[number];

// Magic item interface matching Open5e API response
export interface MagicItem {
  slug: string;
  name: string;
  type: string;
  rarity: string;
  requires_attunement: string;
  desc: string;
  document__slug: string;
  document__title: string;
}

// Extended magic item for inventory use
export interface InventoryMagicItem extends MagicItem {
  id: string;
  quantity: number;
  equipped: boolean;
  attuned: boolean;
  equippedSlot?: EquipmentSlotId;
  // Parsed properties
  requiresAttunement: boolean;
  attunementRequirement?: string; // e.g., "by a cleric or paladin"
  // Bonuses parsed from description
  acBonus?: number;
  attackBonus?: number;
  damageBonus?: number;
  savingThrowBonus?: number;
  abilityScoreBonus?: { ability: string; bonus: number }[];
}

// Equipment slots state for a character
export interface CharacterEquipmentSlots {
  head?: InventoryMagicItem;
  neck?: InventoryMagicItem;
  back?: InventoryMagicItem;
  chest?: InventoryMagicItem;
  wrist?: InventoryMagicItem;
  hands?: InventoryMagicItem;
  waist?: InventoryMagicItem;
  ring1?: InventoryMagicItem;
  ring2?: InventoryMagicItem;
  feet?: InventoryMagicItem;
  mainHand?: InventoryMagicItem;
  offHand?: InventoryMagicItem;
  ranged?: InventoryMagicItem;
  ammunition?: InventoryMagicItem;
}

// Parse attunement requirement from Open5e format
export function parseAttunementRequirement(requiresAttunement: string): { 
  required: boolean; 
  restriction?: string;
} {
  if (!requiresAttunement || requiresAttunement.toLowerCase() === 'no' || requiresAttunement === '') {
    return { required: false };
  }
  
  // "requires attunement" or "yes"
  if (requiresAttunement.toLowerCase() === 'requires attunement' || requiresAttunement.toLowerCase() === 'yes') {
    return { required: true };
  }
  
  // "requires attunement by a cleric" etc.
  const match = requiresAttunement.match(/requires attunement(?: by (.+))?/i);
  if (match) {
    return { 
      required: true, 
      restriction: match[1]?.trim()
    };
  }
  
  return { required: false };
}

// Get the number of currently attuned items
export function getAttunedCount(items: InventoryMagicItem[]): number {
  return items.filter(item => item.attuned).length;
}

// Check if character can attune to another item
export function canAttune(items: InventoryMagicItem[]): boolean {
  return getAttunedCount(items) < MAX_ATTUNEMENT_SLOTS;
}

// Get all attuned items
export function getAttunedItems(items: InventoryMagicItem[]): InventoryMagicItem[] {
  return items.filter(item => item.attuned);
}

// Check if a character class can attune to an item with restrictions
export function canClassAttune(
  className: string, 
  attunementRestriction?: string
): boolean {
  if (!attunementRestriction) return true;
  
  const restriction = attunementRestriction.toLowerCase();
  const classLower = className.toLowerCase();
  
  // Check for class-based restrictions
  const classRestrictions = [
    'bard', 'barbarian', 'cleric', 'druid', 'fighter', 'monk',
    'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard'
  ];
  
  for (const restrictedClass of classRestrictions) {
    if (restriction.includes(restrictedClass)) {
      return classLower === restrictedClass || restriction.includes(classLower);
    }
  }
  
  // Check for spellcaster restriction
  if (restriction.includes('spellcaster')) {
    const spellcasters = ['bard', 'cleric', 'druid', 'paladin', 'ranger', 'sorcerer', 'warlock', 'wizard'];
    return spellcasters.includes(classLower);
  }
  
  // Check for alignment restrictions (we'd need alignment data)
  // For now, return true for unrecognized restrictions
  return true;
}

// Determine which slot(s) an item can be equipped to based on its type
export function getValidSlotsForItem(item: MagicItem): EquipmentSlotId[] {
  const typeLower = item.type.toLowerCase();
  const nameLower = item.name.toLowerCase();
  const validSlots: EquipmentSlotId[] = [];
  
  // Check name for specific slot hints
  if (nameLower.includes('ring')) {
    return ['ring1', 'ring2'];
  }
  if (nameLower.includes('amulet') || nameLower.includes('necklace') || 
      nameLower.includes('periapt') || nameLower.includes('medallion') ||
      nameLower.includes('brooch') || nameLower.includes('pendant')) {
    return ['neck'];
  }
  if (nameLower.includes('cloak') || nameLower.includes('cape') || 
      nameLower.includes('mantle') || nameLower.includes('wings')) {
    return ['back'];
  }
  if (nameLower.includes('helm') || nameLower.includes('hat') || 
      nameLower.includes('circlet') || nameLower.includes('headband') ||
      nameLower.includes('crown') || nameLower.includes('cap')) {
    return ['head'];
  }
  if (nameLower.includes('bracers') || nameLower.includes('bracelet') ||
      nameLower.includes('vambrace')) {
    return ['wrist'];
  }
  if (nameLower.includes('gloves') || nameLower.includes('gauntlet')) {
    return ['hands'];
  }
  if (nameLower.includes('belt') || nameLower.includes('girdle') || 
      nameLower.includes('sash')) {
    return ['waist'];
  }
  if (nameLower.includes('boots') || nameLower.includes('shoes') || 
      nameLower.includes('slippers') || nameLower.includes('sandals')) {
    return ['feet'];
  }
  if (nameLower.includes('robe') || nameLower.includes('vest') ||
      nameLower.includes('armor')) {
    return ['chest'];
  }
  
  // Check type
  if (typeLower.includes('armor')) {
    return ['chest'];
  }
  if (typeLower.includes('shield')) {
    return ['offHand'];
  }
  if (typeLower.includes('weapon')) {
    // Check for ranged weapons
    if (nameLower.includes('bow') || nameLower.includes('crossbow') ||
        nameLower.includes('sling') || nameLower.includes('dart') ||
        nameLower.includes('javelin')) {
      return ['ranged', 'mainHand'];
    }
    return ['mainHand', 'offHand'];
  }
  if (typeLower.includes('rod') || typeLower.includes('staff') || typeLower.includes('wand')) {
    return ['mainHand', 'offHand'];
  }
  if (typeLower.includes('ring')) {
    return ['ring1', 'ring2'];
  }
  if (typeLower.includes('ammunition')) {
    return ['ammunition'];
  }
  
  // Wondrous items - check description or default to no specific slot
  if (typeLower.includes('wondrous')) {
    // These could go in multiple slots depending on the specific item
    // Return empty to indicate manual selection needed
    return [];
  }
  
  return validSlots;
}

// Parse bonuses from item description
export function parseBonusesFromDescription(description: string): {
  acBonus?: number;
  attackBonus?: number;
  damageBonus?: number;
  savingThrowBonus?: number;
} {
  const bonuses: {
    acBonus?: number;
    attackBonus?: number;
    damageBonus?: number;
    savingThrowBonus?: number;
  } = {};
  
  // Look for +X patterns
  const acMatch = description.match(/\+(\d+) (?:bonus )?to (?:your )?(?:AC|armor class)/i);
  if (acMatch) bonuses.acBonus = parseInt(acMatch[1]);
  
  const attackMatch = description.match(/\+(\d+) (?:bonus )?to attack/i);
  if (attackMatch) bonuses.attackBonus = parseInt(attackMatch[1]);
  
  const damageMatch = description.match(/\+(\d+) (?:bonus )?to damage/i);
  if (damageMatch) bonuses.damageBonus = parseInt(damageMatch[1]);
  
  const saveMatch = description.match(/\+(\d+) (?:bonus )?to (?:all )?saving throws/i);
  if (saveMatch) bonuses.savingThrowBonus = parseInt(saveMatch[1]);
  
  // Check for combined attack and damage (common for magic weapons)
  const combinedMatch = description.match(/\+(\d+) (?:bonus )?to attack and damage rolls/i);
  if (combinedMatch) {
    const bonus = parseInt(combinedMatch[1]);
    bonuses.attackBonus = bonus;
    bonuses.damageBonus = bonus;
  }
  
  return bonuses;
}

// Convert Open5e magic item to inventory item
export function magicItemToInventoryItem(item: MagicItem): InventoryMagicItem {
  const attunement = parseAttunementRequirement(item.requires_attunement);
  const bonuses = parseBonusesFromDescription(item.desc);
  
  return {
    ...item,
    id: `magic_${item.slug}_${Date.now()}`,
    quantity: 1,
    equipped: false,
    attuned: false,
    requiresAttunement: attunement.required,
    attunementRequirement: attunement.restriction,
    ...bonuses,
  };
}

// API response types
export interface Open5eMagicItemsResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: MagicItem[];
}

// Sort items by rarity (highest first)
export function sortByRarity(items: MagicItem[]): MagicItem[] {
  const rarityOrder: Record<string, number> = {
    'artifact': 6,
    'legendary': 5,
    'very rare': 4,
    'rare': 3,
    'uncommon': 2,
    'common': 1,
  };
  
  return [...items].sort((a, b) => {
    const rarityA = rarityOrder[a.rarity.toLowerCase()] || 0;
    const rarityB = rarityOrder[b.rarity.toLowerCase()] || 0;
    return rarityB - rarityA;
  });
}

// Get rarity styling for an item
export function getRarityStyle(rarity: string): typeof RARITY_LEVELS[ItemRarity] {
  const rarityLower = rarity.toLowerCase() as ItemRarity;
  return RARITY_LEVELS[rarityLower] || RARITY_LEVELS.common;
}
