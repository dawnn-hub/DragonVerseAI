export interface VendorData {
  slug: string;
  name: string;
  title: string;
  description: string;
  buyMultiplier: number;
  sellMultiplier: number;
  haggleModifier: number;
  inventorySlots: number;
  refreshIntervalMinutes: number;
  specialAbilities: string[];
  backstory: string;
  personality: string[];
  quotes: string[];
}

export interface VendorItemTemplate {
  category: string;
  name: string;
  basePrice: number;
  rarity: 'common' | 'uncommon' | 'rare' | 'epic';
  weight: number;
  description: string;
  type: 'material' | 'potion' | 'tool' | 'recipe' | 'special' | 'weapon' | 'armor' | 'ammo';
  quantity?: number;
  materialSlug?: string;
}

export const GRINK_THE_HAGGLER: VendorData = {
  slug: "grink",
  name: "Grink",
  title: "The Haggler, Sovereign of Sweet Deals",
  description: "A shrewd goblin merchant with a rickety cart piled high with oddities. He's neutral-good aligned, always eager for a deal, and speaks in a raspy, enthusiastic voice.",
  buyMultiplier: 100,
  sellMultiplier: 50,
  haggleModifier: 6,
  inventorySlots: 8,
  refreshIntervalMinutes: 60,
  specialAbilities: ["identify", "quest_giver", "berry_regeneration", "epic_haggler"],
  backstory: "Born in the shadowy warrens of the Undermountain, Grink was a lowly scavenger until the 'Great Berry Blight' cataclysm changed everything. He discovered a mystical berry horn that grants him uncanny merchant instincts. Now he's the self-proclaimed 'Sovereign of Sweet Deals,' having outwitted dragons, bartered with devils, and traded secrets with archfey.",
  personality: [
    "Greedy but fair",
    "Soft spot for underdogs",
    "Compulsively haggles over everything",
    "Speaks in raspy, enthusiastic goblin patois",
  ],
  quotes: [
    "Ooh, shiny-shiny! What ya got for Grink?",
    "Grink give you berry good deal—two ears for one tail? Heh-heh!",
    "You haggle like a sleepy bunny!",
    "A good deal enriches both sides... but mostly Grink!",
    "The hills are Grink's kingdom; no blight shall berry Grink again!",
    "No-no, that price too low! Grink's grandmother roll in her burrow!",
    "Special for you, friend-friend! Grink like your face!",
  ],
};

export const VENDOR_ITEM_POOL: VendorItemTemplate[] = [
  { category: "potion", name: "Potion of Healing", basePrice: 50, rarity: "common", weight: 20, description: "Restores 2d4+2 HP", type: "potion" },
  { category: "potion", name: "Potion of Climbing", basePrice: 75, rarity: "common", weight: 15, description: "Gain climbing speed for 1 hour", type: "potion" },
  { category: "potion", name: "Antitoxin", basePrice: 50, rarity: "common", weight: 15, description: "Advantage on poison saves for 1 hour", type: "potion" },
  { category: "potion", name: "Potion of Animal Friendship", basePrice: 100, rarity: "uncommon", weight: 10, description: "Charm beasts for 1 hour", type: "potion" },
  { category: "potion", name: "Oil of Slipperiness", basePrice: 150, rarity: "uncommon", weight: 8, description: "Gain freedom of movement", type: "potion" },
  { category: "potion", name: "Greater Healing Potion", basePrice: 200, rarity: "uncommon", weight: 8, description: "Restores 4d4+4 HP", type: "potion" },
  { category: "potion", name: "Bunny Speed Potion", basePrice: 250, rarity: "rare", weight: 5, description: "Haste effect for 1 minute", type: "potion" },
  { category: "potion", name: "Berry Polymorph Potion", basePrice: 400, rarity: "rare", weight: 3, description: "Transform into a giant bunny", type: "potion" },
  { category: "weapon", name: "Dagger", basePrice: 2, rarity: "common", weight: 25, description: "1d4 piercing, finesse, light, thrown (20/60)", type: "weapon", quantity: 1 },
  { category: "weapon", name: "Handaxe", basePrice: 5, rarity: "common", weight: 20, description: "1d6 slashing, light, thrown (20/60)", type: "weapon", quantity: 1 },
  { category: "weapon", name: "Javelin", basePrice: 5, rarity: "common", weight: 20, description: "1d6 piercing, thrown (30/120)", type: "weapon", quantity: 3 },
  { category: "weapon", name: "Shortbow", basePrice: 25, rarity: "common", weight: 15, description: "1d6 piercing, ammunition (80/320), two-handed", type: "weapon", quantity: 1 },
  { category: "weapon", name: "Longsword", basePrice: 15, rarity: "common", weight: 12, description: "1d8 slashing, versatile (1d10)", type: "weapon", quantity: 1 },
  { category: "weapon", name: "Shortsword", basePrice: 10, rarity: "common", weight: 15, description: "1d6 piercing, finesse, light", type: "weapon", quantity: 1 },
  { category: "armor", name: "Leather Armor", basePrice: 10, rarity: "common", weight: 12, description: "AC 11 + DEX, light armor", type: "armor", quantity: 1 },
  { category: "armor", name: "Chain Shirt", basePrice: 50, rarity: "uncommon", weight: 10, description: "AC 13 + DEX (max 2), medium armor", type: "armor", quantity: 1 },
  { category: "armor", name: "Scale Mail", basePrice: 50, rarity: "uncommon", weight: 10, description: "AC 14 + DEX (max 2), medium armor, stealth disadvantage", type: "armor", quantity: 1 },
  { category: "armor", name: "Shield", basePrice: 10, rarity: "common", weight: 15, description: "+2 AC, requires one hand", type: "armor", quantity: 1 },
  { category: "weapon", name: "Longbow", basePrice: 50, rarity: "uncommon", weight: 8, description: "1d8 piercing, ammunition (150/600), heavy, two-handed", type: "weapon", quantity: 1 },
  { category: "weapon", name: "Battleaxe", basePrice: 10, rarity: "common", weight: 10, description: "1d8 slashing, versatile (1d10)", type: "weapon", quantity: 1 },
  { category: "weapon", name: "Warhammer", basePrice: 15, rarity: "common", weight: 10, description: "1d8 bludgeoning, versatile (1d10)", type: "weapon", quantity: 1 },
  { category: "ammo", name: "Arrows", basePrice: 1, rarity: "common", weight: 25, description: "Standard arrows for bows", type: "ammo", quantity: 20 },
  { category: "ammo", name: "Crossbow Bolts", basePrice: 1, rarity: "common", weight: 20, description: "Standard bolts for crossbows", type: "ammo", quantity: 20 },
  { category: "weapon", name: "Rapier", basePrice: 25, rarity: "uncommon", weight: 8, description: "1d8 piercing, finesse", type: "weapon", quantity: 1 },
  { category: "weapon", name: "Greatsword", basePrice: 50, rarity: "uncommon", weight: 5, description: "2d6 slashing, heavy, two-handed", type: "weapon", quantity: 1 },
  { category: "weapon", name: "Heavy Crossbow", basePrice: 50, rarity: "uncommon", weight: 5, description: "1d10 piercing, ammunition (100/400), heavy, loading, two-handed", type: "weapon", quantity: 1 },
  { category: "material", name: "Iron Ore", basePrice: 15, rarity: "common", weight: 20, description: "Raw iron for smithing weapons and armor", type: "material", quantity: 5, materialSlug: "iron-ore" },
  { category: "material", name: "Bunny Pelts", basePrice: 10, rarity: "common", weight: 20, description: "Soft pelts for leather goods", type: "material", quantity: 5, materialSlug: "pelts" },
  { category: "material", name: "Common Herbs", basePrice: 5, rarity: "common", weight: 25, description: "Medicinal plants for potions and salves", type: "material", quantity: 5, materialSlug: "herbs" },
  { category: "material", name: "Wood Logs", basePrice: 10, rarity: "common", weight: 15, description: "Quality wood for carpentry and carving", type: "material", quantity: 5, materialSlug: "logs" },
  { category: "material", name: "Potter's Clay", basePrice: 5, rarity: "common", weight: 15, description: "Smooth clay for ceramics", type: "material", quantity: 5, materialSlug: "clay" },
  { category: "material", name: "Wild Honey", basePrice: 25, rarity: "uncommon", weight: 12, description: "Sweet honey for brewing and cooking", type: "material", quantity: 5, materialSlug: "honey" },
  { category: "material", name: "Rough Gems", basePrice: 50, rarity: "uncommon", weight: 10, description: "Uncut gemstones for jewelry", type: "material", quantity: 5, materialSlug: "gems" },
  { category: "material", name: "Crystal Shards", basePrice: 40, rarity: "uncommon", weight: 10, description: "Clear crystals for lenses and glasswork", type: "material", quantity: 5, materialSlug: "crystals" },
  { category: "material", name: "Silk Thread", basePrice: 75, rarity: "uncommon", weight: 8, description: "Fine silk from spider webs", type: "material", quantity: 5, materialSlug: "silk" },
  { category: "material", name: "Refined Metal Ore", basePrice: 50, rarity: "uncommon", weight: 8, description: "High-quality ore with mithral traces", type: "material", quantity: 5, materialSlug: "metal-ore" },
  { category: "material", name: "Ancient Heartwood", basePrice: 200, rarity: "rare", weight: 5, description: "Dense, magical wood from ancient trees", type: "material", quantity: 5, materialSlug: "heartwood" },
  { category: "material", name: "Fey Berries", basePrice: 125, rarity: "rare", weight: 5, description: "Magical berries shimmering with fey energy", type: "material", quantity: 5, materialSlug: "fey-berries" },
  { category: "material", name: "Dragonfire Ore", basePrice: 250, rarity: "rare", weight: 4, description: "Ore infused with draconic fire", type: "material", quantity: 5, materialSlug: "dragonfire-ore" },
  { category: "special", name: "Berry Compass", basePrice: 50, rarity: "common", weight: 15, description: "Reveals explored hexes on map", type: "special" },
  { category: "special", name: "Bunny Charm", basePrice: 100, rarity: "uncommon", weight: 12, description: "Advantage on bunny-related checks", type: "special" },
  { category: "special", name: "Grink's Lucky Coin", basePrice: 250, rarity: "rare", weight: 5, description: "Reroll one haggle check per day", type: "special" },
];

export const UNIQUE_VENDOR_ITEMS = ["Grink's Lucky Coin", "Berry Compass"];

export function generateVendorInventory(slots: number = 8): (VendorItemTemplate & { sold: boolean })[] {
  const inventory: (VendorItemTemplate & { sold: boolean })[] = [];
  const availableItems = [...VENDOR_ITEM_POOL];
  
  const rarityWeights = {
    common: 50,
    uncommon: 30,
    rare: 15,
    epic: 5,
  };
  
  for (let i = 0; i < slots; i++) {
    const roll = Math.random() * 100;
    let targetRarity: 'common' | 'uncommon' | 'rare' | 'epic';
    
    if (roll < rarityWeights.common) {
      targetRarity = 'common';
    } else if (roll < rarityWeights.common + rarityWeights.uncommon) {
      targetRarity = 'uncommon';
    } else if (roll < rarityWeights.common + rarityWeights.uncommon + rarityWeights.rare) {
      targetRarity = 'rare';
    } else {
      targetRarity = 'epic';
    }
    
    const candidateItems = availableItems.filter(item => item.rarity === targetRarity);
    if (candidateItems.length === 0) {
      const commonItems = availableItems.filter(item => item.rarity === 'common');
      if (commonItems.length > 0) {
        const randomIndex = Math.floor(Math.random() * commonItems.length);
        inventory.push({ ...commonItems[randomIndex], sold: false });
      }
      continue;
    }
    
    const totalWeight = candidateItems.reduce((sum, item) => sum + item.weight, 0);
    let weightRoll = Math.random() * totalWeight;
    
    for (const item of candidateItems) {
      weightRoll -= item.weight;
      if (weightRoll <= 0) {
        inventory.push({ ...item, sold: false });
        break;
      }
    }
  }
  
  return inventory;
}

export function calculateHaggleResult(
  playerRoll: number,
  playerMod: number,
  vendorMod: number,
  basePrice: number,
  isBuying: boolean
): { finalPrice: number; margin: number; success: boolean; priceAdjustment: number } {
  const playerTotal = playerRoll + playerMod;
  const vendorRoll = Math.floor(Math.random() * 20) + 1 + vendorMod;
  const margin = playerTotal - vendorRoll;
  
  let priceAdjustment = 0;
  if (margin >= 10) {
    priceAdjustment = 25;
  } else if (margin >= 5) {
    priceAdjustment = 15;
  } else if (margin >= 1) {
    priceAdjustment = 10;
  } else if (margin >= -4) {
    priceAdjustment = 0;
  } else if (margin >= -9) {
    priceAdjustment = -10;
  } else {
    priceAdjustment = -20;
  }
  
  let finalPrice: number;
  if (isBuying) {
    finalPrice = Math.round(basePrice * (100 - priceAdjustment) / 100);
  } else {
    finalPrice = Math.round(basePrice * (50 + priceAdjustment) / 100);
  }
  
  return {
    finalPrice: Math.max(1, finalPrice),
    margin,
    success: margin > 0,
    priceAdjustment,
  };
}

export function getRandomGrinkQuote(): string {
  const index = Math.floor(Math.random() * GRINK_THE_HAGGLER.quotes.length);
  return GRINK_THE_HAGGLER.quotes[index];
}

// Interface for crafted items that can be sold to vendors
export interface CraftedVendorItem {
  id: string;
  generatedName: string;
  baseName: string;
  rarity: string;
  itemType: string;
  description: string;
  gpValue: number;
  crafterName: string;
  isCriticalSuccess: boolean;
}

// Calculate sell price for a crafted item
export function calculateCraftedItemSellPrice(gpValue: number, rarity: string, isCriticalSuccess: boolean): number {
  let baseMultiplier = 0.5; // Vendors pay 50% of item value
  
  // Rarity adjustments
  switch (rarity) {
    case 'uncommon':
      baseMultiplier = 0.55;
      break;
    case 'rare':
      baseMultiplier = 0.6;
      break;
    case 'epic':
      baseMultiplier = 0.65;
      break;
    case 'legendary':
      baseMultiplier = 0.7;
      break;
  }
  
  // Critical success items are worth more
  if (isCriticalSuccess) {
    baseMultiplier += 0.1;
  }
  
  return Math.max(1, Math.floor(gpValue * baseMultiplier));
}

// Calculate buy price for a crafted item (when vendor sells it back)
export function calculateCraftedItemBuyPrice(gpValue: number, rarity: string, isCriticalSuccess: boolean): number {
  let baseMultiplier = 1.0; // Vendors sell at full value
  
  // Rarity adjustments - rarer items have higher markups
  switch (rarity) {
    case 'uncommon':
      baseMultiplier = 1.1;
      break;
    case 'rare':
      baseMultiplier = 1.25;
      break;
    case 'epic':
      baseMultiplier = 1.5;
      break;
    case 'legendary':
      baseMultiplier = 2.0;
      break;
  }
  
  // Critical success items command premium prices
  if (isCriticalSuccess) {
    baseMultiplier += 0.25;
  }
  
  return Math.max(1, Math.floor(gpValue * baseMultiplier));
}

// Generate Grink's reaction to seeing a crafted item
export function getGrinkCraftedItemReaction(rarity: string, isCriticalSuccess: boolean): string {
  if (isCriticalSuccess) {
    return "Ooh! Masterwork! Grink's eyes sparkle-sparkle! Very-very good work, friend-friend!";
  }
  
  switch (rarity) {
    case 'legendary':
      return "By the great berry horn! This... this is LEGENDARY! Grink must have it!";
    case 'epic':
      return "Magnificent craftsmanship! Grink impressed-impressed!";
    case 'rare':
      return "Ooh, rare quality! Grink pay good-good price for this!";
    case 'uncommon':
      return "Nice work-work! Grink interested in buying!";
    default:
      return "Hmm, decent quality. Grink make fair offer!";
  }
}
