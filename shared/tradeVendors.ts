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
  type: 'material' | 'potion' | 'tool' | 'recipe' | 'special';
}

export const GRINK_THE_HAGGLER: VendorData = {
  slug: "grink",
  name: "Grink",
  title: "The Haggler, Sovereign of Sweet Deals",
  description: "A shrewd goblin merchant with a rickety cart piled high with oddities. He's neutral-good aligned, always eager for a deal, and speaks in a raspy, enthusiastic voice.",
  buyMultiplier: 50,
  sellMultiplier: 100,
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
  { category: "material", name: "Iron Ore Bundle (5 lbs)", basePrice: 15, rarity: "common", weight: 25, description: "Raw iron for smithing", type: "material" },
  { category: "material", name: "Rare Herb Bundle", basePrice: 20, rarity: "common", weight: 20, description: "Assorted herbs for alchemy", type: "material" },
  { category: "material", name: "Gem Dust (50 gp worth)", basePrice: 50, rarity: "uncommon", weight: 10, description: "Powdered gems for enchanting", type: "material" },
  { category: "material", name: "Exotic Wood Log", basePrice: 25, rarity: "uncommon", weight: 12, description: "Quality wood for crafting", type: "material" },
  { category: "material", name: "Mithral Ore (10 lbs)", basePrice: 500, rarity: "rare", weight: 3, description: "Precious mithral for masterwork", type: "material" },
  { category: "material", name: "Dragon Bunny Hide", basePrice: 300, rarity: "rare", weight: 4, description: "Legendary leather material", type: "material" },
  { category: "tool", name: "Masterwork Hammer", basePrice: 100, rarity: "uncommon", weight: 8, description: "+1 to Smith checks", type: "tool" },
  { category: "tool", name: "Fine Brushes Set", basePrice: 75, rarity: "uncommon", weight: 10, description: "+1 to Painter checks", type: "tool" },
  { category: "tool", name: "Enhanced Mortar", basePrice: 80, rarity: "uncommon", weight: 10, description: "+1 to Alchemist checks", type: "tool" },
  { category: "tool", name: "Precision Chisel Set", basePrice: 90, rarity: "uncommon", weight: 8, description: "+1 to Jeweler checks", type: "tool" },
  { category: "recipe", name: "Potion Recipe Scroll", basePrice: 150, rarity: "uncommon", weight: 5, description: "Unlock a random potion recipe", type: "recipe" },
  { category: "recipe", name: "Armor Schematic", basePrice: 200, rarity: "uncommon", weight: 5, description: "Unlock an armor crafting recipe", type: "recipe" },
  { category: "recipe", name: "Weapon Blueprint", basePrice: 200, rarity: "uncommon", weight: 5, description: "Unlock a weapon crafting recipe", type: "recipe" },
  { category: "special", name: "Berry Compass", basePrice: 50, rarity: "common", weight: 15, description: "Reveals explored hexes on map", type: "special" },
  { category: "special", name: "Bunny Charm", basePrice: 100, rarity: "uncommon", weight: 12, description: "Advantage on bunny-related checks", type: "special" },
  { category: "special", name: "Grink's Lucky Coin", basePrice: 250, rarity: "rare", weight: 5, description: "Reroll one haggle check per day", type: "special" },
];

export function generateVendorInventory(slots: number = 8): VendorItemTemplate[] {
  const inventory: VendorItemTemplate[] = [];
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
        inventory.push(commonItems[randomIndex]);
      }
      continue;
    }
    
    const totalWeight = candidateItems.reduce((sum, item) => sum + item.weight, 0);
    let weightRoll = Math.random() * totalWeight;
    
    for (const item of candidateItems) {
      weightRoll -= item.weight;
      if (weightRoll <= 0) {
        inventory.push(item);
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
