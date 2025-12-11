// Unified Equipment Registry - Single Source of Truth for All Equipment
// This consolidates all weapons, armor, shields, and items from the D&D 5e system

import type {
  EquipmentItem,
  ItemCategory,
  ItemRarity,
  ArmorType,
  WeaponProperty,
  EquipmentSlotId,
} from '../equipment';

import type { DamageType } from '../equipment';

// Re-export types for convenience
export type {
  EquipmentItem,
  ItemCategory,
  ItemRarity,
  ArmorType,
  WeaponProperty,
  EquipmentSlotId,
  DamageType,
};

// ============= EQUIPMENT REGISTRY ENTRY =============
export interface EquipmentRegistryEntry extends EquipmentItem {
  id: string;
}

// Helper to generate slug from name
function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
}

// Helper to create a complete equipment entry from partial data
function createEquipmentEntry(
  partial: Partial<EquipmentItem> & { name: string; category: ItemCategory }
): EquipmentRegistryEntry {
  const slug = slugify(partial.name);
  
  // Determine valid slots based on category
  let validSlots: EquipmentSlotId[] = [];
  if (partial.category === 'weapon') {
    validSlots = ['mainHand', 'offHand'];
  } else if (partial.category === 'armor') {
    validSlots = ['chest'];
  } else if (partial.category === 'shield') {
    validSlots = ['offHand'];
  } else if (partial.category === 'ammunition') {
    validSlots = ['ammunition'];
  }
  
  return {
    id: slug,
    slug,
    name: partial.name,
    category: partial.category,
    subtype: partial.subtype,
    rarity: partial.rarity || 'mundane',
    magical: partial.magical || false,
    costValue: partial.costValue,
    costUnit: partial.costUnit,
    weight: partial.weight,
    description: partial.description || `A ${partial.name.toLowerCase()}.`,
    shortDescription: partial.shortDescription,
    validSlots: partial.validSlots || validSlots,
    requiresAttunement: partial.requiresAttunement || false,
    attunementRestriction: partial.attunementRestriction,
    armorType: partial.armorType,
    acBase: partial.acBase,
    acBonus: partial.acBonus,
    acDexBonus: partial.acDexBonus,
    maxDexBonus: partial.maxDexBonus,
    strengthRequirement: partial.strengthRequirement,
    stealthDisadvantage: partial.stealthDisadvantage,
    weaponType: partial.weaponType,
    damageAmount: partial.damageAmount,
    damageType: partial.damageType,
    versatileDamage: partial.versatileDamage,
    rangeNormal: partial.rangeNormal,
    rangeLong: partial.rangeLong,
    properties: partial.properties,
    attackBonus: partial.attackBonus,
    damageBonus: partial.damageBonus,
    savingThrowBonus: partial.savingThrowBonus,
    spellAttackBonus: partial.spellAttackBonus,
    spellSaveDCBonus: partial.spellSaveDCBonus,
    abilityBonuses: partial.abilityBonuses,
    modifiers: partial.modifiers,
    charges: partial.charges,
    chargesRegen: partial.chargesRegen,
    consumable: partial.consumable,
    source: partial.source || 'srd',
    sourceDocument: partial.sourceDocument,
  };
}

// ============= WEAPONS =============
const WEAPONS: EquipmentRegistryEntry[] = [
  // === SIMPLE MELEE WEAPONS ===
  createEquipmentEntry({
    name: 'Club',
    category: 'weapon',
    weaponType: 'simple',
    damageAmount: '1d4',
    damageType: 'bludgeoning',
    properties: ['light'],
    costValue: 1,
    costUnit: 'sp',
    weight: 2,
    description: 'A simple wooden club.',
  }),
  createEquipmentEntry({
    name: 'Dagger',
    category: 'weapon',
    weaponType: 'simple',
    damageAmount: '1d4',
    damageType: 'piercing',
    properties: ['finesse', 'light', 'thrown'],
    rangeNormal: 20,
    rangeLong: 60,
    costValue: 2,
    costUnit: 'gp',
    weight: 1,
    description: 'A small blade for close combat or throwing.',
  }),
  createEquipmentEntry({
    name: 'Greatclub',
    category: 'weapon',
    weaponType: 'simple',
    damageAmount: '1d8',
    damageType: 'bludgeoning',
    properties: ['twoHanded'],
    costValue: 2,
    costUnit: 'sp',
    weight: 10,
    description: 'A large, heavy wooden club.',
  }),
  createEquipmentEntry({
    name: 'Handaxe',
    category: 'weapon',
    weaponType: 'simple',
    damageAmount: '1d6',
    damageType: 'slashing',
    properties: ['light', 'thrown'],
    rangeNormal: 20,
    rangeLong: 60,
    costValue: 5,
    costUnit: 'gp',
    weight: 2,
    description: 'A small axe for one-handed use or throwing.',
  }),
  createEquipmentEntry({
    name: 'Javelin',
    category: 'weapon',
    weaponType: 'simple',
    damageAmount: '1d6',
    damageType: 'piercing',
    properties: ['thrown'],
    rangeNormal: 30,
    rangeLong: 120,
    costValue: 5,
    costUnit: 'sp',
    weight: 2,
    description: 'A light spear designed for throwing.',
  }),
  createEquipmentEntry({
    name: 'Light Hammer',
    category: 'weapon',
    weaponType: 'simple',
    damageAmount: '1d4',
    damageType: 'bludgeoning',
    properties: ['light', 'thrown'],
    rangeNormal: 20,
    rangeLong: 60,
    costValue: 2,
    costUnit: 'gp',
    weight: 2,
    description: 'A small hammer that can be thrown.',
  }),
  createEquipmentEntry({
    name: 'Mace',
    category: 'weapon',
    weaponType: 'simple',
    damageAmount: '1d6',
    damageType: 'bludgeoning',
    costValue: 5,
    costUnit: 'gp',
    weight: 4,
    description: 'A weighted club with a metal head.',
  }),
  createEquipmentEntry({
    name: 'Quarterstaff',
    category: 'weapon',
    weaponType: 'simple',
    damageAmount: '1d6',
    damageType: 'bludgeoning',
    versatileDamage: '1d8',
    properties: ['versatile'],
    costValue: 2,
    costUnit: 'sp',
    weight: 4,
    description: 'A long wooden staff.',
  }),
  createEquipmentEntry({
    name: 'Sickle',
    category: 'weapon',
    weaponType: 'simple',
    damageAmount: '1d4',
    damageType: 'slashing',
    properties: ['light'],
    costValue: 1,
    costUnit: 'gp',
    weight: 2,
    description: 'A curved blade on a short handle.',
  }),
  createEquipmentEntry({
    name: 'Spear',
    category: 'weapon',
    weaponType: 'simple',
    damageAmount: '1d6',
    damageType: 'piercing',
    versatileDamage: '1d8',
    properties: ['thrown', 'versatile'],
    rangeNormal: 20,
    rangeLong: 60,
    costValue: 1,
    costUnit: 'gp',
    weight: 3,
    description: 'A simple thrusting weapon with a pointed tip.',
  }),
  
  // === SIMPLE RANGED WEAPONS ===
  createEquipmentEntry({
    name: 'Light Crossbow',
    category: 'weapon',
    weaponType: 'simple',
    damageAmount: '1d8',
    damageType: 'piercing',
    properties: ['ammunition', 'loading', 'twoHanded'],
    rangeNormal: 80,
    rangeLong: 320,
    costValue: 25,
    costUnit: 'gp',
    weight: 5,
    description: 'A mechanical bow that fires bolts.',
  }),
  createEquipmentEntry({
    name: 'Dart',
    category: 'weapon',
    weaponType: 'simple',
    damageAmount: '1d4',
    damageType: 'piercing',
    properties: ['finesse', 'thrown'],
    rangeNormal: 20,
    rangeLong: 60,
    costValue: 5,
    costUnit: 'cp',
    weight: 0.25,
    description: 'A small thrown missile.',
  }),
  createEquipmentEntry({
    name: 'Shortbow',
    category: 'weapon',
    weaponType: 'simple',
    damageAmount: '1d6',
    damageType: 'piercing',
    properties: ['ammunition', 'twoHanded'],
    rangeNormal: 80,
    rangeLong: 320,
    costValue: 25,
    costUnit: 'gp',
    weight: 2,
    description: 'A compact bow for ranged attacks.',
  }),
  createEquipmentEntry({
    name: 'Sling',
    category: 'weapon',
    weaponType: 'simple',
    damageAmount: '1d4',
    damageType: 'bludgeoning',
    properties: ['ammunition'],
    rangeNormal: 30,
    rangeLong: 120,
    costValue: 1,
    costUnit: 'sp',
    weight: 0,
    description: 'A simple weapon that hurls stones.',
  }),
  
  // === MARTIAL MELEE WEAPONS ===
  createEquipmentEntry({
    name: 'Battleaxe',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d8',
    damageType: 'slashing',
    versatileDamage: '1d10',
    properties: ['versatile'],
    costValue: 10,
    costUnit: 'gp',
    weight: 4,
    description: 'A large axe designed for combat.',
  }),
  createEquipmentEntry({
    name: 'Flail',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d8',
    damageType: 'bludgeoning',
    costValue: 10,
    costUnit: 'gp',
    weight: 2,
    description: 'A hinged striking head on a chain.',
  }),
  createEquipmentEntry({
    name: 'Glaive',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d10',
    damageType: 'slashing',
    properties: ['heavy', 'reach', 'twoHanded'],
    costValue: 20,
    costUnit: 'gp',
    weight: 6,
    description: 'A polearm with a single-edged blade.',
  }),
  createEquipmentEntry({
    name: 'Greataxe',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d12',
    damageType: 'slashing',
    properties: ['heavy', 'twoHanded'],
    costValue: 30,
    costUnit: 'gp',
    weight: 7,
    description: 'A massive two-handed axe.',
  }),
  createEquipmentEntry({
    name: 'Greatsword',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '2d6',
    damageType: 'slashing',
    properties: ['heavy', 'twoHanded'],
    costValue: 50,
    costUnit: 'gp',
    weight: 6,
    description: 'A massive two-handed sword.',
  }),
  createEquipmentEntry({
    name: 'Halberd',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d10',
    damageType: 'slashing',
    properties: ['heavy', 'reach', 'twoHanded'],
    costValue: 20,
    costUnit: 'gp',
    weight: 6,
    description: 'A polearm with an axe blade and spike.',
  }),
  createEquipmentEntry({
    name: 'Lance',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d12',
    damageType: 'piercing',
    properties: ['reach', 'special'],
    costValue: 10,
    costUnit: 'gp',
    weight: 6,
    description: 'A mounted weapon with a long shaft.',
  }),
  createEquipmentEntry({
    name: 'Longsword',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d8',
    damageType: 'slashing',
    versatileDamage: '1d10',
    properties: ['versatile'],
    costValue: 15,
    costUnit: 'gp',
    weight: 3,
    description: 'A versatile sword for one or two hands.',
  }),
  createEquipmentEntry({
    name: 'Maul',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '2d6',
    damageType: 'bludgeoning',
    properties: ['heavy', 'twoHanded'],
    costValue: 10,
    costUnit: 'gp',
    weight: 10,
    description: 'A massive two-handed hammer.',
  }),
  createEquipmentEntry({
    name: 'Morningstar',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d8',
    damageType: 'piercing',
    costValue: 15,
    costUnit: 'gp',
    weight: 4,
    description: 'A spiked mace.',
  }),
  createEquipmentEntry({
    name: 'Pike',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d10',
    damageType: 'piercing',
    properties: ['heavy', 'reach', 'twoHanded'],
    costValue: 5,
    costUnit: 'gp',
    weight: 18,
    description: 'A very long thrusting spear.',
  }),
  createEquipmentEntry({
    name: 'Rapier',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d8',
    damageType: 'piercing',
    properties: ['finesse'],
    costValue: 25,
    costUnit: 'gp',
    weight: 2,
    description: 'A slender, sharply pointed sword.',
  }),
  createEquipmentEntry({
    name: 'Scimitar',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d6',
    damageType: 'slashing',
    properties: ['finesse', 'light'],
    costValue: 25,
    costUnit: 'gp',
    weight: 3,
    description: 'A curved blade optimized for slashing.',
  }),
  createEquipmentEntry({
    name: 'Shortsword',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d6',
    damageType: 'piercing',
    properties: ['finesse', 'light'],
    costValue: 10,
    costUnit: 'gp',
    weight: 2,
    description: 'A short blade for quick strikes.',
  }),
  createEquipmentEntry({
    name: 'Trident',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d6',
    damageType: 'piercing',
    versatileDamage: '1d8',
    properties: ['thrown', 'versatile'],
    rangeNormal: 20,
    rangeLong: 60,
    costValue: 5,
    costUnit: 'gp',
    weight: 4,
    description: 'A three-pronged spear.',
  }),
  createEquipmentEntry({
    name: 'War Pick',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d8',
    damageType: 'piercing',
    costValue: 5,
    costUnit: 'gp',
    weight: 2,
    description: 'A military pick for piercing armor.',
  }),
  createEquipmentEntry({
    name: 'Warhammer',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d8',
    damageType: 'bludgeoning',
    versatileDamage: '1d10',
    properties: ['versatile'],
    costValue: 15,
    costUnit: 'gp',
    weight: 2,
    description: 'A military hammer for crushing blows.',
  }),
  createEquipmentEntry({
    name: 'Whip',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d4',
    damageType: 'slashing',
    properties: ['finesse', 'reach'],
    costValue: 2,
    costUnit: 'gp',
    weight: 3,
    description: 'A flexible striking weapon with reach.',
  }),
  
  // === MARTIAL RANGED WEAPONS ===
  createEquipmentEntry({
    name: 'Blowgun',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1',
    damageType: 'piercing',
    properties: ['ammunition', 'loading'],
    rangeNormal: 25,
    rangeLong: 100,
    costValue: 10,
    costUnit: 'gp',
    weight: 1,
    description: 'A tube that fires darts with breath.',
  }),
  createEquipmentEntry({
    name: 'Hand Crossbow',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d6',
    damageType: 'piercing',
    properties: ['ammunition', 'light', 'loading'],
    rangeNormal: 30,
    rangeLong: 120,
    costValue: 75,
    costUnit: 'gp',
    weight: 3,
    description: 'A small crossbow that can be fired one-handed.',
  }),
  createEquipmentEntry({
    name: 'Heavy Crossbow',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d10',
    damageType: 'piercing',
    properties: ['ammunition', 'heavy', 'loading', 'twoHanded'],
    rangeNormal: 100,
    rangeLong: 400,
    costValue: 50,
    costUnit: 'gp',
    weight: 18,
    description: 'A powerful crossbow that requires two hands.',
  }),
  createEquipmentEntry({
    name: 'Longbow',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d8',
    damageType: 'piercing',
    properties: ['ammunition', 'heavy', 'twoHanded'],
    rangeNormal: 150,
    rangeLong: 600,
    costValue: 50,
    costUnit: 'gp',
    weight: 2,
    description: 'A tall bow for long-range attacks.',
  }),
  createEquipmentEntry({
    name: 'Net',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '0',
    damageType: 'bludgeoning',
    properties: ['special', 'thrown'],
    rangeNormal: 5,
    rangeLong: 15,
    costValue: 1,
    costUnit: 'gp',
    weight: 3,
    description: 'A mesh weapon to restrain targets.',
  }),
];

// ============= ARMOR =============
const ARMOR: EquipmentRegistryEntry[] = [
  // === LIGHT ARMOR ===
  createEquipmentEntry({
    name: 'Padded Armor',
    category: 'armor',
    armorType: 'light',
    acBase: 11,
    acDexBonus: true,
    stealthDisadvantage: true,
    costValue: 5,
    costUnit: 'gp',
    weight: 8,
    description: 'Quilted layers of cloth and batting.',
  }),
  createEquipmentEntry({
    name: 'Leather Armor',
    category: 'armor',
    armorType: 'light',
    acBase: 11,
    acDexBonus: true,
    costValue: 10,
    costUnit: 'gp',
    weight: 10,
    description: 'Chest and shoulder protection made of leather.',
  }),
  createEquipmentEntry({
    name: 'Studded Leather Armor',
    category: 'armor',
    armorType: 'light',
    acBase: 12,
    acDexBonus: true,
    costValue: 45,
    costUnit: 'gp',
    weight: 13,
    description: 'Leather armor reinforced with metal rivets.',
  }),
  
  // === MEDIUM ARMOR ===
  createEquipmentEntry({
    name: 'Hide Armor',
    category: 'armor',
    armorType: 'medium',
    acBase: 12,
    acDexBonus: true,
    maxDexBonus: 2,
    costValue: 10,
    costUnit: 'gp',
    weight: 12,
    description: 'Crude armor made of thick furs and pelts.',
  }),
  createEquipmentEntry({
    name: 'Chain Shirt',
    category: 'armor',
    armorType: 'medium',
    acBase: 13,
    acDexBonus: true,
    maxDexBonus: 2,
    costValue: 50,
    costUnit: 'gp',
    weight: 20,
    description: 'Interlocking metal rings worn as a shirt.',
  }),
  createEquipmentEntry({
    name: 'Scale Mail',
    category: 'armor',
    armorType: 'medium',
    acBase: 14,
    acDexBonus: true,
    maxDexBonus: 2,
    stealthDisadvantage: true,
    costValue: 50,
    costUnit: 'gp',
    weight: 45,
    description: 'Overlapping metal scales on leather.',
  }),
  createEquipmentEntry({
    name: 'Breastplate',
    category: 'armor',
    armorType: 'medium',
    acBase: 14,
    acDexBonus: true,
    maxDexBonus: 2,
    costValue: 400,
    costUnit: 'gp',
    weight: 20,
    description: 'A fitted metal chest piece.',
  }),
  createEquipmentEntry({
    name: 'Half Plate',
    category: 'armor',
    armorType: 'medium',
    acBase: 15,
    acDexBonus: true,
    maxDexBonus: 2,
    stealthDisadvantage: true,
    costValue: 750,
    costUnit: 'gp',
    weight: 40,
    description: 'Metal plates covering most vital areas.',
  }),
  
  // === HEAVY ARMOR ===
  createEquipmentEntry({
    name: 'Ring Mail',
    category: 'armor',
    armorType: 'heavy',
    acBase: 14,
    stealthDisadvantage: true,
    costValue: 30,
    costUnit: 'gp',
    weight: 40,
    description: 'Leather armor with heavy rings sewn into it.',
  }),
  createEquipmentEntry({
    name: 'Chain Mail',
    category: 'armor',
    armorType: 'heavy',
    acBase: 16,
    stealthDisadvantage: true,
    strengthRequirement: 13,
    costValue: 75,
    costUnit: 'gp',
    weight: 55,
    description: 'Full interlocking metal ring armor.',
  }),
  createEquipmentEntry({
    name: 'Splint Armor',
    category: 'armor',
    armorType: 'heavy',
    acBase: 17,
    stealthDisadvantage: true,
    strengthRequirement: 15,
    costValue: 200,
    costUnit: 'gp',
    weight: 60,
    description: 'Vertical metal strips riveted to leather.',
  }),
  createEquipmentEntry({
    name: 'Plate Armor',
    category: 'armor',
    armorType: 'heavy',
    acBase: 18,
    stealthDisadvantage: true,
    strengthRequirement: 15,
    costValue: 1500,
    costUnit: 'gp',
    weight: 65,
    description: 'Full metal plate armor covering the entire body.',
  }),
];

// ============= SHIELDS =============
const SHIELDS: EquipmentRegistryEntry[] = [
  createEquipmentEntry({
    name: 'Shield',
    category: 'shield',
    acBonus: 2,
    costValue: 10,
    costUnit: 'gp',
    weight: 6,
    description: 'A wooden or metal shield strapped to the arm.',
    validSlots: ['offHand'],
  }),
];

// ============= MAGIC WEAPONS =============
const MAGIC_WEAPONS: EquipmentRegistryEntry[] = [
  // +1 Weapons
  createEquipmentEntry({
    name: 'Longsword +1',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d8',
    damageType: 'slashing',
    versatileDamage: '1d10',
    properties: ['versatile', 'magical'],
    attackBonus: 1,
    damageBonus: 1,
    rarity: 'uncommon',
    magical: true,
    description: 'A magical longsword with a +1 bonus to attack and damage rolls.',
  }),
  createEquipmentEntry({
    name: 'Shortsword +1',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d6',
    damageType: 'piercing',
    properties: ['finesse', 'light', 'magical'],
    attackBonus: 1,
    damageBonus: 1,
    rarity: 'uncommon',
    magical: true,
    description: 'A magical shortsword with a +1 bonus to attack and damage rolls.',
  }),
  createEquipmentEntry({
    name: 'Dagger +1',
    category: 'weapon',
    weaponType: 'simple',
    damageAmount: '1d4',
    damageType: 'piercing',
    properties: ['finesse', 'light', 'thrown', 'magical'],
    rangeNormal: 20,
    rangeLong: 60,
    attackBonus: 1,
    damageBonus: 1,
    rarity: 'uncommon',
    magical: true,
    description: 'A magical dagger with a +1 bonus to attack and damage rolls.',
  }),
  createEquipmentEntry({
    name: 'Longbow +1',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d8',
    damageType: 'piercing',
    properties: ['ammunition', 'heavy', 'twoHanded', 'magical'],
    rangeNormal: 150,
    rangeLong: 600,
    attackBonus: 1,
    damageBonus: 1,
    rarity: 'uncommon',
    magical: true,
    description: 'A magical longbow with a +1 bonus to attack and damage rolls.',
  }),
  
  // +2 Weapons
  createEquipmentEntry({
    name: 'Longsword +2',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d8',
    damageType: 'slashing',
    versatileDamage: '1d10',
    properties: ['versatile', 'magical'],
    attackBonus: 2,
    damageBonus: 2,
    rarity: 'rare',
    magical: true,
    description: 'A magical longsword with a +2 bonus to attack and damage rolls.',
  }),
  createEquipmentEntry({
    name: 'Greatsword +2',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '2d6',
    damageType: 'slashing',
    properties: ['heavy', 'twoHanded', 'magical'],
    attackBonus: 2,
    damageBonus: 2,
    rarity: 'rare',
    magical: true,
    description: 'A magical greatsword with a +2 bonus to attack and damage rolls.',
  }),
  
  // +3 Weapons
  createEquipmentEntry({
    name: 'Longsword +3',
    category: 'weapon',
    weaponType: 'martial',
    damageAmount: '1d8',
    damageType: 'slashing',
    versatileDamage: '1d10',
    properties: ['versatile', 'magical'],
    attackBonus: 3,
    damageBonus: 3,
    rarity: 'very rare',
    magical: true,
    description: 'A magical longsword with a +3 bonus to attack and damage rolls.',
  }),
];

// ============= MAGIC ARMOR =============
const MAGIC_ARMOR: EquipmentRegistryEntry[] = [
  // +1 Armor
  createEquipmentEntry({
    name: 'Leather Armor +1',
    category: 'armor',
    armorType: 'light',
    acBase: 11,
    acBonus: 1,
    acDexBonus: true,
    rarity: 'uncommon',
    magical: true,
    description: 'Magically enhanced leather armor that provides a +1 bonus to AC.',
  }),
  createEquipmentEntry({
    name: 'Studded Leather Armor +1',
    category: 'armor',
    armorType: 'light',
    acBase: 12,
    acBonus: 1,
    acDexBonus: true,
    rarity: 'uncommon',
    magical: true,
    description: 'Magically enhanced studded leather armor that provides a +1 bonus to AC.',
  }),
  createEquipmentEntry({
    name: 'Chain Shirt +1',
    category: 'armor',
    armorType: 'medium',
    acBase: 13,
    acBonus: 1,
    acDexBonus: true,
    maxDexBonus: 2,
    rarity: 'uncommon',
    magical: true,
    description: 'Magically enhanced chain shirt that provides a +1 bonus to AC.',
  }),
  createEquipmentEntry({
    name: 'Breastplate +1',
    category: 'armor',
    armorType: 'medium',
    acBase: 14,
    acBonus: 1,
    acDexBonus: true,
    maxDexBonus: 2,
    rarity: 'uncommon',
    magical: true,
    description: 'Magically enhanced breastplate that provides a +1 bonus to AC.',
  }),
  createEquipmentEntry({
    name: 'Chain Mail +1',
    category: 'armor',
    armorType: 'heavy',
    acBase: 16,
    acBonus: 1,
    stealthDisadvantage: true,
    strengthRequirement: 13,
    rarity: 'uncommon',
    magical: true,
    description: 'Magically enhanced chain mail that provides a +1 bonus to AC.',
  }),
  createEquipmentEntry({
    name: 'Plate Armor +1',
    category: 'armor',
    armorType: 'heavy',
    acBase: 18,
    acBonus: 1,
    stealthDisadvantage: true,
    strengthRequirement: 15,
    rarity: 'uncommon',
    magical: true,
    description: 'Magically enhanced plate armor that provides a +1 bonus to AC.',
  }),
  
  // +2 Armor
  createEquipmentEntry({
    name: 'Leather Armor +2',
    category: 'armor',
    armorType: 'light',
    acBase: 11,
    acBonus: 2,
    acDexBonus: true,
    rarity: 'rare',
    magical: true,
    description: 'Magically enhanced leather armor that provides a +2 bonus to AC.',
  }),
  createEquipmentEntry({
    name: 'Plate Armor +2',
    category: 'armor',
    armorType: 'heavy',
    acBase: 18,
    acBonus: 2,
    stealthDisadvantage: true,
    strengthRequirement: 15,
    rarity: 'rare',
    magical: true,
    description: 'Magically enhanced plate armor that provides a +2 bonus to AC.',
  }),
  
  // +3 Armor
  createEquipmentEntry({
    name: 'Plate Armor +3',
    category: 'armor',
    armorType: 'heavy',
    acBase: 18,
    acBonus: 3,
    stealthDisadvantage: true,
    strengthRequirement: 15,
    rarity: 'very rare',
    magical: true,
    description: 'Magically enhanced plate armor that provides a +3 bonus to AC.',
  }),
  
  // Magic Shields
  createEquipmentEntry({
    name: 'Shield +1',
    category: 'shield',
    acBonus: 3, // 2 base + 1 magic
    rarity: 'uncommon',
    magical: true,
    description: 'A magical shield that provides a +1 bonus to AC in addition to the shield\'s normal bonus.',
    validSlots: ['offHand'],
  }),
  createEquipmentEntry({
    name: 'Shield +2',
    category: 'shield',
    acBonus: 4, // 2 base + 2 magic
    rarity: 'rare',
    magical: true,
    description: 'A magical shield that provides a +2 bonus to AC in addition to the shield\'s normal bonus.',
    validSlots: ['offHand'],
  }),
  createEquipmentEntry({
    name: 'Shield +3',
    category: 'shield',
    acBonus: 5, // 2 base + 3 magic
    rarity: 'very rare',
    magical: true,
    description: 'A magical shield that provides a +3 bonus to AC in addition to the shield\'s normal bonus.',
    validSlots: ['offHand'],
  }),
];

// ============= AMMUNITION =============
const AMMUNITION: EquipmentRegistryEntry[] = [
  createEquipmentEntry({
    name: 'Arrows (20)',
    category: 'ammunition',
    costValue: 1,
    costUnit: 'gp',
    weight: 1,
    description: 'A quiver of 20 arrows.',
  }),
  createEquipmentEntry({
    name: 'Crossbow Bolts (20)',
    category: 'ammunition',
    costValue: 1,
    costUnit: 'gp',
    weight: 1.5,
    description: 'A case of 20 crossbow bolts.',
  }),
  createEquipmentEntry({
    name: 'Sling Bullets (20)',
    category: 'ammunition',
    costValue: 4,
    costUnit: 'cp',
    weight: 1.5,
    description: 'A pouch of 20 sling bullets.',
  }),
  createEquipmentEntry({
    name: 'Blowgun Needles (50)',
    category: 'ammunition',
    costValue: 1,
    costUnit: 'gp',
    weight: 1,
    description: 'A case of 50 blowgun needles.',
  }),
  // Magic Ammunition
  createEquipmentEntry({
    name: 'Arrows +1 (20)',
    category: 'ammunition',
    attackBonus: 1,
    damageBonus: 1,
    rarity: 'uncommon',
    magical: true,
    description: 'Magical arrows that grant +1 to attack and damage rolls.',
  }),
  createEquipmentEntry({
    name: 'Arrows +2 (20)',
    category: 'ammunition',
    attackBonus: 2,
    damageBonus: 2,
    rarity: 'rare',
    magical: true,
    description: 'Magical arrows that grant +2 to attack and damage rolls.',
  }),
  createEquipmentEntry({
    name: 'Arrows +3 (20)',
    category: 'ammunition',
    attackBonus: 3,
    damageBonus: 3,
    rarity: 'very rare',
    magical: true,
    description: 'Magical arrows that grant +3 to attack and damage rolls.',
  }),
];

// ============= CONSOLIDATED EQUIPMENT REGISTRY =============
// This is the single source of truth for all equipment in the game

export const EQUIPMENT_REGISTRY: Record<string, EquipmentRegistryEntry> = {};

// Populate the registry
const allEquipment = [
  ...WEAPONS,
  ...ARMOR,
  ...SHIELDS,
  ...MAGIC_WEAPONS,
  ...MAGIC_ARMOR,
  ...AMMUNITION,
];

for (const item of allEquipment) {
  EQUIPMENT_REGISTRY[item.id] = item;
}

// ============= HELPER FUNCTIONS =============

export function getEquipmentById(id: string): EquipmentRegistryEntry | undefined {
  return EQUIPMENT_REGISTRY[id];
}

export function getEquipmentByName(name: string): EquipmentRegistryEntry | undefined {
  const slug = slugify(name);
  return EQUIPMENT_REGISTRY[slug];
}

export function getWeapons(): EquipmentRegistryEntry[] {
  return Object.values(EQUIPMENT_REGISTRY).filter(item => item.category === 'weapon');
}

export function getArmor(): EquipmentRegistryEntry[] {
  return Object.values(EQUIPMENT_REGISTRY).filter(item => item.category === 'armor');
}

export function getShields(): EquipmentRegistryEntry[] {
  return Object.values(EQUIPMENT_REGISTRY).filter(item => item.category === 'shield');
}

export function getMagicItems(): EquipmentRegistryEntry[] {
  return Object.values(EQUIPMENT_REGISTRY).filter(item => item.magical);
}

export function getEquipmentByRarity(rarity: ItemRarity): EquipmentRegistryEntry[] {
  return Object.values(EQUIPMENT_REGISTRY).filter(item => item.rarity === rarity);
}

export function getEquipmentByCategory(category: ItemCategory): EquipmentRegistryEntry[] {
  return Object.values(EQUIPMENT_REGISTRY).filter(item => item.category === category);
}

export function getSimpleWeapons(): EquipmentRegistryEntry[] {
  return Object.values(EQUIPMENT_REGISTRY).filter(
    item => item.category === 'weapon' && item.weaponType === 'simple'
  );
}

export function getMartialWeapons(): EquipmentRegistryEntry[] {
  return Object.values(EQUIPMENT_REGISTRY).filter(
    item => item.category === 'weapon' && item.weaponType === 'martial'
  );
}

export function getMeleeWeapons(): EquipmentRegistryEntry[] {
  return Object.values(EQUIPMENT_REGISTRY).filter(
    item => item.category === 'weapon' && !item.properties?.includes('ammunition')
  );
}

export function getRangedWeapons(): EquipmentRegistryEntry[] {
  return Object.values(EQUIPMENT_REGISTRY).filter(
    item => item.category === 'weapon' && 
    (item.properties?.includes('ammunition') || item.properties?.includes('thrown'))
  );
}

// Parse damage dice string to components
export function parseDamageDice(damageAmount: string): { count: number; sides: number; bonus: number } {
  const match = damageAmount.match(/^(\d+)d(\d+)(?:\s*\+\s*(\d+))?$/);
  if (match) {
    return {
      count: parseInt(match[1], 10),
      sides: parseInt(match[2], 10),
      bonus: match[3] ? parseInt(match[3], 10) : 0,
    };
  }
  // Handle flat damage (like blowgun's "1")
  const flatMatch = damageAmount.match(/^(\d+)$/);
  if (flatMatch) {
    return { count: 0, sides: 0, bonus: parseInt(flatMatch[1], 10) };
  }
  return { count: 0, sides: 0, bonus: 0 };
}

// Calculate average damage for a weapon
export function calculateAverageDamage(weapon: EquipmentRegistryEntry, abilityMod: number = 0): number {
  if (!weapon.damageAmount) return 0;
  const { count, sides, bonus } = parseDamageDice(weapon.damageAmount);
  const diceAvg = count * ((sides + 1) / 2);
  const weaponBonus = weapon.damageBonus || 0;
  return diceAvg + bonus + weaponBonus + abilityMod;
}
