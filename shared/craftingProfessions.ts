export interface CraftingProfessionData {
  slug: string;
  name: string;
  stationName: string;
  governingAbility: 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
  description: string;
  stationDescription: string;
  toolRequired: string;
}

export interface CraftingRecipe {
  slug: string;
  name: string;
  professionSlug: string;
  description: string;
  rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
  baseDC: number;
  baseGpValue: number;
  craftingDays: number;
  materials: Array<{ materialSlug: string; quantity: number }>;
  outputItem: {
    name: string;
    type: string;
    description: string;
    properties?: Record<string, any>;
  };
  criticalBonus?: string;
  source?: 'level' | 'vendor';
  vendorPrice?: number;
}

export const CRAFTING_PROFESSIONS: CraftingProfessionData[] = [
  {
    slug: "alchemist",
    name: "Alchemist's Supplies",
    stationName: "Alchemist's Lab",
    governingAbility: "int",
    description: "Create potions, acids, alchemical fires, and other concoctions using herbs, berries, and reagents.",
    stationDescription: "A bubbling lab tent with vials and herbs for potions and acids.",
    toolRequired: "Alchemist's Supplies",
  },
  {
    slug: "brewer",
    name: "Brewer's Supplies",
    stationName: "Brewery",
    governingAbility: "wis",
    description: "Brew ales, wines, and magical meads using berries and fermentation techniques.",
    stationDescription: "A barrel-filled shack for ales, wines, and magical brews using berries.",
    toolRequired: "Brewer's Supplies",
  },
  {
    slug: "calligrapher",
    name: "Calligrapher's Supplies",
    stationName: "Scriptorium",
    governingAbility: "int",
    description: "Create scrolls, maps, and forged documents with inks and parchments.",
    stationDescription: "A scriptorium desk with inks and parchments for scrolls and maps.",
    toolRequired: "Calligrapher's Supplies",
  },
  {
    slug: "carpenter",
    name: "Carpenter's Tools",
    stationName: "Woodworking Shed",
    governingAbility: "str",
    description: "Build furniture, structures, and wooden frameworks from logs and lumber.",
    stationDescription: "A woodworking shed with saws and lathes for furniture and structures.",
    toolRequired: "Carpenter's Tools",
  },
  {
    slug: "cartographer",
    name: "Cartographer's Tools",
    stationName: "Mapping Table",
    governingAbility: "int",
    description: "Create detailed maps with compasses and dyes for navigation and exploration.",
    stationDescription: "A mapping table with compasses and dyes for creating detailed maps.",
    toolRequired: "Cartographer's Tools",
  },
  {
    slug: "cobbler",
    name: "Cobbler's Tools",
    stationName: "Cobbler's Booth",
    governingAbility: "dex",
    description: "Craft shoes, boots, and footwear from leather and threads.",
    stationDescription: "A leather-stitching booth for shoes and boots.",
    toolRequired: "Cobbler's Tools",
  },
  {
    slug: "cook",
    name: "Cook's Utensils",
    stationName: "Camp Kitchen",
    governingAbility: "wis",
    description: "Prepare meals that grant temporary buffs like hero's feast variants.",
    stationDescription: "An open-fire kitchen for meals that grant buffs.",
    toolRequired: "Cook's Utensils",
  },
  {
    slug: "glassblower",
    name: "Glassblower's Tools",
    stationName: "Glass Furnace",
    governingAbility: "dex",
    description: "Create vials, lenses, and decorative glass items using sand and crystals.",
    stationDescription: "A furnace hut for vials, lenses, and decorative glass.",
    toolRequired: "Glassblower's Tools",
  },
  {
    slug: "jeweler",
    name: "Jeweler's Tools",
    stationName: "Gem Cutting Anvil",
    governingAbility: "dex",
    description: "Cut gems and craft rings, amulets, and jewelry with precious materials.",
    stationDescription: "A gem-cutting anvil for rings and amulets.",
    toolRequired: "Jeweler's Tools",
  },
  {
    slug: "leatherworker",
    name: "Leatherworker's Tools",
    stationName: "Tanning Rack",
    governingAbility: "dex",
    description: "Create armor, bags, and leather goods from bunny hides and pelts.",
    stationDescription: "A tanning rack for armor and bags from bunny hides.",
    toolRequired: "Leatherworker's Tools",
  },
  {
    slug: "mason",
    name: "Mason's Tools",
    stationName: "Stone Yard",
    governingAbility: "str",
    description: "Carve bricks, statues, and stone structures from quarried rock.",
    stationDescription: "A stone-carving yard for bricks and statues.",
    toolRequired: "Mason's Tools",
  },
  {
    slug: "painter",
    name: "Painter's Tools",
    stationName: "Artist's Studio",
    governingAbility: "dex",
    description: "Create artworks, pigments, and illusion-imbued paintings.",
    stationDescription: "An easel studio with pigments for artworks and illusions.",
    toolRequired: "Painter's Supplies",
  },
  {
    slug: "potter",
    name: "Potter's Tools",
    stationName: "Kiln and Wheel",
    governingAbility: "dex",
    description: "Shape ceramics and vessels from clay using the wheel and kiln.",
    stationDescription: "A kiln and wheel for ceramics and vessels.",
    toolRequired: "Potter's Tools",
  },
  {
    slug: "smith",
    name: "Smith's Tools",
    stationName: "The Forge",
    governingAbility: "str",
    description: "Forge weapons, armor, and tools from ores and metals.",
    stationDescription: "A full forge for weapons, armor, and tools from ores.",
    toolRequired: "Smith's Tools",
  },
  {
    slug: "tinker",
    name: "Tinker's Tools",
    stationName: "Gadget Workshop",
    governingAbility: "int",
    description: "Build mechanical devices, traps, and clockwork contraptions.",
    stationDescription: "A gadget workshop for mechanical devices and traps.",
    toolRequired: "Tinker's Tools",
  },
  {
    slug: "weaver",
    name: "Weaver's Tools",
    stationName: "Loom Tent",
    governingAbility: "dex",
    description: "Weave cloth, tapestries, and clothing from fibers and threads.",
    stationDescription: "A loom tent for cloth, tapestries, and clothing.",
    toolRequired: "Weaver's Tools",
  },
  {
    slug: "woodcarver",
    name: "Woodcarver's Tools",
    stationName: "Carving Station",
    governingAbility: "dex",
    description: "Carve bows, staffs, figurines, and detailed wooden items.",
    stationDescription: "A carving station for bows, staffs, and figurines.",
    toolRequired: "Woodcarver's Tools",
  },
  {
    slug: "herbalist",
    name: "Herbalism Kit",
    stationName: "Greenhouse",
    governingAbility: "wis",
    description: "Identify and prepare plants for healing salves and poultices.",
    stationDescription: "A greenhouse for identifying and preparing plants.",
    toolRequired: "Herbalism Kit",
  },
  {
    slug: "poisoner",
    name: "Poisoner's Kit",
    stationName: "Poison Lab",
    governingAbility: "int",
    description: "Distill venoms and toxins for poisons and antidotes.",
    stationDescription: "A discreet poison lab hidden behind the alchemist's tent.",
    toolRequired: "Poisoner's Kit",
  },
];

export interface ProfessionRank {
  rank: string;
  minXp: number;
  label: string;
  bonus: number;
  critSuccessBonus: number; // Added to crit success roll chance
  dcReduction: number; // Reduces DC for common/uncommon recipes
  recipeUnlocks: string[]; // Rarity tiers unlocked at this rank
  perks: string[]; // Description of perks at this rank
}

export const PROFESSION_RANKS: ProfessionRank[] = [
  { 
    rank: "novice", 
    minXp: 0, 
    label: "Novice", 
    bonus: 0, 
    critSuccessBonus: 0, 
    dcReduction: 0,
    recipeUnlocks: ["common"],
    perks: ["Can craft common recipes"]
  },
  { 
    rank: "apprentice", 
    minXp: 200, 
    label: "Apprentice", 
    bonus: 1, 
    critSuccessBonus: 1, 
    dcReduction: 1,
    recipeUnlocks: ["common", "uncommon"],
    perks: ["+1 to crafting rolls", "Unlock uncommon recipes", "+1 to crit success chance"]
  },
  { 
    rank: "journeyman", 
    minXp: 1000, 
    label: "Journeyman", 
    bonus: 2, 
    critSuccessBonus: 2, 
    dcReduction: 2,
    recipeUnlocks: ["common", "uncommon", "rare"],
    perks: ["+2 to crafting rolls", "Unlock rare recipes", "DC -2 for common recipes"]
  },
  { 
    rank: "expert", 
    minXp: 3000, 
    label: "Expert", 
    bonus: 3, 
    critSuccessBonus: 3, 
    dcReduction: 3,
    recipeUnlocks: ["common", "uncommon", "rare"],
    perks: ["+3 to crafting rolls", "Critical success bonus: Enhanced quality", "DC -3 for uncommon recipes"]
  },
  { 
    rank: "master", 
    minXp: 10000, 
    label: "Master", 
    bonus: 4, 
    critSuccessBonus: 4, 
    dcReduction: 4,
    recipeUnlocks: ["common", "uncommon", "rare", "epic"],
    perks: ["+4 to crafting rolls", "Unlock epic recipes", "Can add signatures to crafted items"]
  },
  { 
    rank: "legendary", 
    minXp: 30000, 
    label: "Legendary", 
    bonus: 5, 
    critSuccessBonus: 5, 
    dcReduction: 5,
    recipeUnlocks: ["common", "uncommon", "rare", "epic", "legendary"],
    perks: ["+5 to crafting rolls", "Unlock legendary recipes", "Chance to create masterwork items"]
  },
];

export function getProfessionBySlug(slug: string): CraftingProfessionData | undefined {
  return CRAFTING_PROFESSIONS.find(p => p.slug === slug);
}

export function getRankForXp(xp: number): ProfessionRank {
  for (let i = PROFESSION_RANKS.length - 1; i >= 0; i--) {
    if (xp >= PROFESSION_RANKS[i].minXp) {
      return PROFESSION_RANKS[i];
    }
  }
  return PROFESSION_RANKS[0];
}

export function getNextRank(currentRank: string): ProfessionRank | null {
  const currentIndex = PROFESSION_RANKS.findIndex(r => r.rank === currentRank);
  if (currentIndex < 0 || currentIndex >= PROFESSION_RANKS.length - 1) {
    return null; // Already at max or not found
  }
  return PROFESSION_RANKS[currentIndex + 1];
}

export function getXpToNextRank(currentXp: number): { xpNeeded: number; nextRank: ProfessionRank | null; progress: number } {
  const currentRank = getRankForXp(currentXp);
  const currentIndex = PROFESSION_RANKS.findIndex(r => r.rank === currentRank.rank);
  
  if (currentIndex >= PROFESSION_RANKS.length - 1) {
    return { xpNeeded: 0, nextRank: null, progress: 100 }; // At max rank
  }
  
  const nextRank = PROFESSION_RANKS[currentIndex + 1];
  const xpIntoCurrentRank = currentXp - currentRank.minXp;
  const xpForThisLevel = nextRank.minXp - currentRank.minXp;
  const progress = Math.min(100, Math.floor((xpIntoCurrentRank / xpForThisLevel) * 100));
  
  return {
    xpNeeded: nextRank.minXp - currentXp,
    nextRank,
    progress
  };
}

export function checkRankUp(oldXp: number, newXp: number): { didRankUp: boolean; oldRank: ProfessionRank; newRank: ProfessionRank } {
  const oldRank = getRankForXp(oldXp);
  const newRank = getRankForXp(newXp);
  
  return {
    didRankUp: newRank.rank !== oldRank.rank,
    oldRank,
    newRank
  };
}

export function getAbilityModifier(abilityScore: number): number {
  return Math.floor((abilityScore - 10) / 2);
}

// Rarity-Based Crafting Constants
// Used to ensure consistent stats across all recipes
export interface RarityStats {
  craftingDaysMin: number;
  craftingDaysMax: number;
  dcMin: number;
  dcMax: number;
  gpValueMin: number;
  gpValueMax: number;
  requiredRank: string;
}

export const RARITY_CRAFTING_STATS: Record<string, RarityStats> = {
  common: { craftingDaysMin: 1, craftingDaysMax: 2, dcMin: 8, dcMax: 12, gpValueMin: 5, gpValueMax: 50, requiredRank: "novice" },
  uncommon: { craftingDaysMin: 2, craftingDaysMax: 4, dcMin: 12, dcMax: 15, gpValueMin: 50, gpValueMax: 150, requiredRank: "apprentice" },
  rare: { craftingDaysMin: 4, craftingDaysMax: 7, dcMin: 15, dcMax: 18, gpValueMin: 150, gpValueMax: 500, requiredRank: "journeyman" },
  epic: { craftingDaysMin: 7, craftingDaysMax: 12, dcMin: 18, dcMax: 22, gpValueMin: 500, gpValueMax: 2000, requiredRank: "master" },
  legendary: { craftingDaysMin: 12, craftingDaysMax: 21, dcMin: 22, dcMax: 25, gpValueMin: 2000, gpValueMax: 10000, requiredRank: "legendary" }
};

export const CRAFTING_RECIPES: CraftingRecipe[] = [
  // Alchemist Recipes
  {
    slug: "healing-potion",
    name: "Healing Potion",
    professionSlug: "alchemist",
    description: "A red potion that restores 2d4+2 hit points when consumed.",
    rarity: "common",
    baseDC: 12,
    baseGpValue: 50,
    craftingDays: 2,
    materials: [{ materialSlug: "herbs", quantity: 3 }, { materialSlug: "berries", quantity: 2 }],
    outputItem: { name: "Potion of Healing", type: "potion", description: "Heals 2d4+2 HP", properties: { healing: "2d4+2" } }
  },
  {
    slug: "alchemists-fire",
    name: "Alchemist's Fire",
    professionSlug: "alchemist",
    description: "A flask of sticky, flammable liquid that ignites on impact.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 75,
    craftingDays: 3,
    materials: [{ materialSlug: "herbs", quantity: 2 }, { materialSlug: "honey", quantity: 1 }],
    outputItem: { name: "Alchemist's Fire", type: "consumable", description: "Deals 1d4 fire damage per round" }
  },
  {
    slug: "greater-healing-potion",
    name: "Greater Healing Potion",
    professionSlug: "alchemist",
    description: "A more potent red potion that restores 4d4+4 hit points.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 150,
    craftingDays: 4,
    materials: [{ materialSlug: "fey-berries", quantity: 2 }, { materialSlug: "herbs", quantity: 5 }],
    outputItem: { name: "Potion of Greater Healing", type: "potion", description: "Heals 4d4+4 HP", properties: { healing: "4d4+4" } }
  },
  // Brewer Recipes
  {
    slug: "berry-ale",
    name: "Berry Ale",
    professionSlug: "brewer",
    description: "A refreshing ale brewed from wild berries.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 15,
    craftingDays: 2,
    materials: [{ materialSlug: "berries", quantity: 5 }],
    outputItem: { name: "Berry Ale", type: "consumable", description: "A refreshing beverage" }
  },
  {
    slug: "honey-mead",
    name: "Honey Mead",
    professionSlug: "brewer",
    description: "Sweet mead made with wild honey, grants temporary vigor.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 50,
    craftingDays: 3,
    materials: [{ materialSlug: "honey", quantity: 3 }, { materialSlug: "berries", quantity: 2 }],
    outputItem: { name: "Honey Mead", type: "consumable", description: "Grants 1d6 temp HP for 1 hour", properties: { tempHp: "1d6" } }
  },
  {
    slug: "fey-wine",
    name: "Fey Wine",
    professionSlug: "brewer",
    description: "Magical wine that shimmers with fey energy.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 200,
    craftingDays: 5,
    materials: [{ materialSlug: "fey-berries", quantity: 4 }, { materialSlug: "honey", quantity: 2 }],
    outputItem: { name: "Fey Wine", type: "consumable", description: "Grants advantage on CHA saves for 1 hour", properties: { duration: "1 hour", effect: "advantage on CHA saves" } }
  },
  // Cook Recipes
  {
    slug: "trail-rations",
    name: "Trail Rations",
    professionSlug: "cook",
    description: "Dried and preserved food for long journeys.",
    rarity: "common",
    baseDC: 8,
    baseGpValue: 10,
    craftingDays: 1,
    materials: [{ materialSlug: "berries", quantity: 3 }, { materialSlug: "mushrooms", quantity: 2 }],
    outputItem: { name: "Trail Rations (5 days)", type: "consumable", description: "Provides sustenance for 5 days" }
  },
  {
    slug: "hearty-stew",
    name: "Hearty Stew",
    professionSlug: "cook",
    description: "A warming stew that restores vigor after a long rest.",
    rarity: "uncommon",
    baseDC: 12,
    baseGpValue: 50,
    craftingDays: 2,
    materials: [{ materialSlug: "mushrooms", quantity: 4 }, { materialSlug: "herbs", quantity: 3 }],
    outputItem: { name: "Hearty Stew", type: "consumable", description: "+2 HP on next long rest", properties: { restBonus: 2 } }
  },
  // Leatherworker Recipes
  {
    slug: "leather-armor",
    name: "Leather Armor",
    professionSlug: "leatherworker",
    description: "Light armor made from treated pelts.",
    rarity: "common",
    baseDC: 11,
    baseGpValue: 30,
    craftingDays: 2,
    materials: [{ materialSlug: "pelts", quantity: 4 }],
    outputItem: { name: "Leather Armor", type: "armor", description: "AC 11 + DEX", properties: { ac: 11, armorType: "light" } }
  },
  {
    slug: "leather-backpack",
    name: "Leather Backpack",
    professionSlug: "leatherworker",
    description: "A sturdy backpack for carrying adventuring gear.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 20,
    craftingDays: 2,
    materials: [{ materialSlug: "pelts", quantity: 3 }],
    outputItem: { name: "Backpack", type: "gear", description: "Can hold 30 lbs of gear" }
  },
  {
    slug: "studded-leather",
    name: "Studded Leather",
    professionSlug: "leatherworker",
    description: "Leather armor reinforced with metal studs.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 90,
    craftingDays: 4,
    materials: [{ materialSlug: "pelts", quantity: 8 }, { materialSlug: "bones", quantity: 4 }],
    outputItem: { name: "Studded Leather", type: "armor", description: "AC 12 + DEX", properties: { ac: 12, armorType: "light" } }
  },
  {
    slug: "leather-quiver",
    name: "Leather Quiver",
    professionSlug: "leatherworker",
    description: "A fine quiver that holds arrows securely.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 15,
    craftingDays: 1,
    materials: [{ materialSlug: "pelts", quantity: 2 }],
    outputItem: { name: "Quiver", type: "gear", description: "Holds 20 arrows" }
  },
  {
    slug: "leather-belt-pouch",
    name: "Belt Pouch",
    professionSlug: "leatherworker",
    description: "A small pouch worn on the belt for coins and small items.",
    rarity: "common",
    baseDC: 8,
    baseGpValue: 8,
    craftingDays: 1,
    materials: [{ materialSlug: "pelts", quantity: 1 }],
    outputItem: { name: "Belt Pouch", type: "gear", description: "Holds small items and coins" }
  },
  {
    slug: "leather-gloves",
    name: "Leather Gloves",
    professionSlug: "leatherworker",
    description: "Supple leather gloves for grip and protection.",
    rarity: "uncommon",
    baseDC: 12,
    baseGpValue: 50,
    craftingDays: 2,
    materials: [{ materialSlug: "pelts", quantity: 3 }, { materialSlug: "fibers", quantity: 1 }],
    outputItem: { name: "Leather Gloves", type: "gear", description: "+1 to climbing checks" }
  },
  {
    slug: "leather-boots",
    name: "Leather Boots",
    professionSlug: "leatherworker",
    description: "Sturdy boots for long journeys.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 12,
    craftingDays: 2,
    materials: [{ materialSlug: "pelts", quantity: 3 }],
    outputItem: { name: "Leather Boots", type: "gear", description: "Comfortable footwear for travel" }
  },
  {
    slug: "leather-cap",
    name: "Leather Cap",
    professionSlug: "leatherworker",
    description: "A simple leather cap that protects from the elements.",
    rarity: "common",
    baseDC: 8,
    baseGpValue: 6,
    craftingDays: 1,
    materials: [{ materialSlug: "pelts", quantity: 1 }],
    outputItem: { name: "Leather Cap", type: "gear", description: "Protects from sun and rain" }
  },
  {
    slug: "leather-satchel",
    name: "Messenger Satchel",
    professionSlug: "leatherworker",
    description: "A stylish bag worn across the shoulder.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 18,
    craftingDays: 2,
    materials: [{ materialSlug: "pelts", quantity: 2 }, { materialSlug: "fibers", quantity: 1 }],
    outputItem: { name: "Messenger Satchel", type: "gear", description: "Holds documents and small items" }
  },
  {
    slug: "waterskin",
    name: "Waterskin",
    professionSlug: "leatherworker",
    description: "A leather container for carrying water.",
    rarity: "common",
    baseDC: 8,
    baseGpValue: 5,
    craftingDays: 1,
    materials: [{ materialSlug: "pelts", quantity: 1 }],
    outputItem: { name: "Waterskin", type: "gear", description: "Holds 4 pints of liquid" }
  },
  {
    slug: "leather-belt",
    name: "Leather Belt",
    professionSlug: "leatherworker",
    description: "A sturdy belt with metal buckle.",
    rarity: "common",
    baseDC: 9,
    baseGpValue: 10,
    craftingDays: 1,
    materials: [{ materialSlug: "pelts", quantity: 1 }],
    outputItem: { name: "Leather Belt", type: "gear", description: "Can hold pouches and small items" }
  },
  {
    slug: "hide-armor",
    name: "Hide Armor",
    professionSlug: "leatherworker",
    description: "Crude but effective armor made from thick hides.",
    rarity: "common",
    baseDC: 11,
    baseGpValue: 35,
    craftingDays: 2,
    materials: [{ materialSlug: "pelts", quantity: 4 }],
    outputItem: { name: "Hide Armor", type: "armor", description: "AC 12 + DEX (max 2)", properties: { ac: 12, maxDex: 2, armorType: "medium" } }
  },
  {
    slug: "padded-armor",
    name: "Padded Armor",
    professionSlug: "leatherworker",
    description: "Quilted layers of cloth and leather.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 25,
    craftingDays: 2,
    materials: [{ materialSlug: "pelts", quantity: 2 }, { materialSlug: "fibers", quantity: 3 }],
    outputItem: { name: "Padded Armor", type: "armor", description: "AC 11 + DEX, disadvantage on Stealth", properties: { ac: 11, stealthDisadvantage: true, armorType: "light" } }
  },
  {
    slug: "hunters-cloak",
    name: "Hunter's Cloak",
    professionSlug: "leatherworker",
    description: "A camouflage cloak for blending into the wilderness.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 50,
    craftingDays: 3,
    materials: [{ materialSlug: "pelts", quantity: 4 }, { materialSlug: "fibers", quantity: 2 }],
    outputItem: { name: "Hunter's Cloak", type: "gear", description: "+2 to Stealth in forest environments" },
    source: "vendor",
    vendorPrice: 75
  },
  {
    slug: "bandolier",
    name: "Bandolier",
    professionSlug: "leatherworker",
    description: "A leather strap with loops for holding potions and vials.",
    rarity: "uncommon",
    baseDC: 12,
    baseGpValue: 50,
    craftingDays: 2,
    materials: [{ materialSlug: "pelts", quantity: 3 }, { materialSlug: "bones", quantity: 1 }],
    outputItem: { name: "Bandolier", type: "gear", description: "Holds 6 potions for quick access" },
    source: "vendor",
    vendorPrice: 60
  },
  {
    slug: "travelers-saddlebags",
    name: "Traveler's Saddlebags",
    professionSlug: "leatherworker",
    description: "Sturdy bags designed to hang from a mount's saddle.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 65,
    craftingDays: 3,
    materials: [{ materialSlug: "pelts", quantity: 6 }, { materialSlug: "fibers", quantity: 2 }],
    outputItem: { name: "Saddlebags", type: "gear", description: "Holds 30 lbs of gear on a mount" },
    source: "vendor",
    vendorPrice: 95
  },
  {
    slug: "leather-vambraces",
    name: "Leather Vambraces",
    professionSlug: "leatherworker",
    description: "Forearm guards that protect without hindering movement.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 50,
    craftingDays: 2,
    materials: [{ materialSlug: "pelts", quantity: 4 }, { materialSlug: "bones", quantity: 2 }],
    outputItem: { name: "Leather Vambraces", type: "armor", description: "+1 to AC against melee attacks" }
  },
  {
    slug: "riding-boots",
    name: "Riding Boots",
    professionSlug: "leatherworker",
    description: "Tall boots with reinforced heels for riding.",
    rarity: "uncommon",
    baseDC: 12,
    baseGpValue: 50,
    craftingDays: 2,
    materials: [{ materialSlug: "pelts", quantity: 4 }],
    outputItem: { name: "Riding Boots", type: "gear", description: "+2 to Animal Handling while mounted" }
  },
  {
    slug: "component-pouch",
    name: "Component Pouch",
    professionSlug: "leatherworker",
    description: "A waterproof pouch for spell components.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 55,
    craftingDays: 2,
    materials: [{ materialSlug: "pelts", quantity: 3 }, { materialSlug: "moonpetal", quantity: 1 }],
    outputItem: { name: "Component Pouch", type: "gear", description: "Holds material components for spells" },
    source: "vendor",
    vendorPrice: 80
  },
  {
    slug: "leather-weapon-sheath",
    name: "Weapon Sheath",
    professionSlug: "leatherworker",
    description: "A custom-fit sheath for a sword or dagger.",
    rarity: "common",
    baseDC: 9,
    baseGpValue: 8,
    craftingDays: 1,
    materials: [{ materialSlug: "pelts", quantity: 2 }],
    outputItem: { name: "Weapon Sheath", type: "gear", description: "Protects blade and allows quick draw" }
  },
  {
    slug: "bracers-of-defense",
    name: "Bracers of Defense",
    professionSlug: "leatherworker",
    description: "Reinforced leather bracers that provide extra protection.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 150,
    craftingDays: 5,
    materials: [{ materialSlug: "pelts", quantity: 6 }, { materialSlug: "bones", quantity: 3 }, { materialSlug: "moonpetal", quantity: 2 }],
    outputItem: { name: "Bracers of Defense", type: "armor", description: "+1 AC when not wearing armor or shield", properties: { acBonus: 1 } }
  },
  {
    slug: "boots-of-elvenkind",
    name: "Boots of Elvenkind",
    professionSlug: "leatherworker",
    description: "Soft leather boots that make no sound when walking.",
    rarity: "rare",
    baseDC: 17,
    baseGpValue: 200,
    craftingDays: 6,
    materials: [{ materialSlug: "pelts", quantity: 8 }, { materialSlug: "moonpetal", quantity: 3 }, { materialSlug: "sparkdust", quantity: 2 }],
    outputItem: { name: "Boots of Elvenkind", type: "gear", description: "Advantage on Stealth checks to move silently", properties: { stealthAdvantage: true } }
  },
  {
    slug: "cloak-of-protection",
    name: "Cloak of Protection",
    professionSlug: "leatherworker",
    description: "A masterwork cloak imbued with protective magic.",
    rarity: "rare",
    baseDC: 18,
    baseGpValue: 250,
    craftingDays: 7,
    materials: [{ materialSlug: "pelts", quantity: 10 }, { materialSlug: "fibers", quantity: 5 }, { materialSlug: "sparkdust", quantity: 3 }],
    outputItem: { name: "Cloak of Protection", type: "armor", description: "+1 to AC and saving throws", properties: { acBonus: 1, saveBonus: 1 } }
  },
  {
    slug: "gloves-of-thievery",
    name: "Gloves of Thievery",
    professionSlug: "leatherworker",
    description: "Masterfully crafted gloves that enhance dexterity.",
    rarity: "epic",
    baseDC: 20,
    baseGpValue: 500,
    craftingDays: 8,
    materials: [{ materialSlug: "pelts", quantity: 8 }, { materialSlug: "moonpetal", quantity: 5 }, { materialSlug: "sparkdust", quantity: 4 }],
    outputItem: { name: "Gloves of Thievery", type: "gear", description: "+5 to Sleight of Hand checks, invisible while worn", properties: { sleightOfHandBonus: 5, invisible: true } }
  },
  {
    slug: "armor-of-resistance",
    name: "Armor of Resistance",
    professionSlug: "leatherworker",
    description: "Legendary armor that grants resistance to a damage type.",
    rarity: "epic",
    baseDC: 22,
    baseGpValue: 600,
    craftingDays: 10,
    materials: [{ materialSlug: "pelts", quantity: 15 }, { materialSlug: "bones", quantity: 8 }, { materialSlug: "sparkdust", quantity: 6 }],
    outputItem: { name: "Armor of Resistance", type: "armor", description: "AC 12 + DEX, resistance to one damage type", properties: { ac: 12, armorType: "light" } }
  },
  // Woodcarver Recipes
  {
    slug: "simple-bow",
    name: "Shortbow",
    professionSlug: "woodcarver",
    description: "A simple wooden bow for hunting.",
    rarity: "common",
    baseDC: 11,
    baseGpValue: 25,
    craftingDays: 2,
    materials: [{ materialSlug: "logs", quantity: 2 }, { materialSlug: "fibers", quantity: 1 }],
    outputItem: { name: "Shortbow", type: "weapon", description: "1d6 piercing, range 80/320", properties: { damage: "1d6", damageType: "piercing" } }
  },
  {
    slug: "quarterstaff",
    name: "Quarterstaff",
    professionSlug: "woodcarver",
    description: "A versatile wooden staff for combat.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 15,
    craftingDays: 1,
    materials: [{ materialSlug: "logs", quantity: 1 }],
    outputItem: { name: "Quarterstaff", type: "weapon", description: "1d6/1d8 bludgeoning", properties: { damage: "1d6", damageType: "bludgeoning" } }
  },
  {
    slug: "carved-figurine",
    name: "Carved Figurine",
    professionSlug: "woodcarver",
    description: "A decorative carved wooden figurine.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 50,
    craftingDays: 2,
    materials: [{ materialSlug: "logs", quantity: 1 }],
    outputItem: { name: "Carved Figurine", type: "trinket", description: "A beautifully carved decoration" }
  },
  // Smith Recipes
  {
    slug: "iron-dagger",
    name: "Iron Dagger",
    professionSlug: "smith",
    description: "A simple iron dagger for close combat.",
    rarity: "common",
    baseDC: 11,
    baseGpValue: 20,
    craftingDays: 2,
    materials: [{ materialSlug: "iron-ore", quantity: 2 }],
    outputItem: { name: "Dagger", type: "weapon", description: "1d4 piercing, finesse, light", properties: { damage: "1d4", damageType: "piercing" } }
  },
  {
    slug: "iron-longsword",
    name: "Iron Longsword",
    professionSlug: "smith",
    description: "A standard iron longsword for warriors.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 75,
    craftingDays: 4,
    materials: [{ materialSlug: "iron-ore", quantity: 5 }, { materialSlug: "coal", quantity: 3 }],
    outputItem: { name: "Longsword", type: "weapon", description: "1d8/1d10 slashing", properties: { damage: "1d8", damageType: "slashing" } }
  },
  {
    slug: "chain-shirt",
    name: "Chain Shirt",
    professionSlug: "smith",
    description: "Medium armor made of interlocking metal rings.",
    rarity: "uncommon",
    baseDC: 15,
    baseGpValue: 100,
    craftingDays: 5,
    materials: [{ materialSlug: "iron-ore", quantity: 8 }, { materialSlug: "coal", quantity: 4 }],
    outputItem: { name: "Chain Shirt", type: "armor", description: "AC 13 + DEX (max 2)", properties: { ac: 13, armorType: "medium" } }
  },
  // Jeweler Recipes
  {
    slug: "silver-ring",
    name: "Silver Ring",
    professionSlug: "jeweler",
    description: "A simple but elegant silver ring.",
    rarity: "common",
    baseDC: 11,
    baseGpValue: 25,
    craftingDays: 2,
    materials: [{ materialSlug: "gems", quantity: 1 }],
    outputItem: { name: "Silver Ring", type: "ring", description: "A decorative silver ring" }
  },
  {
    slug: "gem-amulet",
    name: "Gem Amulet",
    professionSlug: "jeweler",
    description: "An amulet with a beautiful cut gemstone.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 80,
    craftingDays: 3,
    materials: [{ materialSlug: "gems", quantity: 2 }, { materialSlug: "crystals", quantity: 1 }],
    outputItem: { name: "Gem Amulet", type: "amulet", description: "A finely crafted gemstone amulet" }
  },
  // Herbalist Recipes
  {
    slug: "healing-salve",
    name: "Healing Salve",
    professionSlug: "herbalist",
    description: "A soothing salve that speeds healing during rest.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 15,
    craftingDays: 1,
    materials: [{ materialSlug: "herbs", quantity: 3 }],
    outputItem: { name: "Healing Salve", type: "consumable", description: "+1 HP per hit die spent during short rest" }
  },
  {
    slug: "antitoxin",
    name: "Antitoxin",
    professionSlug: "herbalist",
    description: "A vial that grants advantage against poison.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 50,
    craftingDays: 2,
    materials: [{ materialSlug: "herbs", quantity: 4 }, { materialSlug: "mushrooms", quantity: 2 }],
    outputItem: { name: "Antitoxin", type: "consumable", description: "Advantage on saves vs poison for 1 hour" }
  },
  // Weaver Recipes
  {
    slug: "common-clothes",
    name: "Common Clothes",
    professionSlug: "weaver",
    description: "Simple but well-made clothing.",
    rarity: "common",
    baseDC: 8,
    baseGpValue: 10,
    craftingDays: 1,
    materials: [{ materialSlug: "fibers", quantity: 3 }],
    outputItem: { name: "Common Clothes", type: "gear", description: "Simple but comfortable attire" }
  },
  {
    slug: "travelers-cloak",
    name: "Traveler's Cloak",
    professionSlug: "weaver",
    description: "A warm cloak for protection from the elements.",
    rarity: "uncommon",
    baseDC: 12,
    baseGpValue: 50,
    craftingDays: 2,
    materials: [{ materialSlug: "fibers", quantity: 5 }, { materialSlug: "dyes", quantity: 2 }],
    outputItem: { name: "Traveler's Cloak", type: "cloak", description: "A warm cloak for journeys" }
  },
  // Glassblower Recipes
  {
    slug: "empty-vial",
    name: "Empty Vial",
    professionSlug: "glassblower",
    description: "A small glass container for potions or liquids.",
    rarity: "common",
    baseDC: 9,
    baseGpValue: 5,
    craftingDays: 1,
    materials: [{ materialSlug: "glass-sand", quantity: 2 }],
    outputItem: { name: "Glass Vial", type: "gear", description: "Holds one potion or liquid" }
  },
  {
    slug: "magnifying-lens",
    name: "Magnifying Lens",
    professionSlug: "glassblower",
    description: "A polished glass lens for examining small objects.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 50,
    craftingDays: 3,
    materials: [{ materialSlug: "glass-sand", quantity: 3 }, { materialSlug: "crystals", quantity: 1 }],
    outputItem: { name: "Magnifying Glass", type: "gear", description: "Helps examine fine details" }
  },
  // Cobbler Recipes
  {
    slug: "cobbler-leather-boots",
    name: "Leather Boots",
    professionSlug: "cobbler",
    description: "Sturdy boots for adventuring.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 20,
    craftingDays: 2,
    materials: [{ materialSlug: "pelts", quantity: 2 }],
    outputItem: { name: "Leather Boots", type: "boots", description: "Comfortable boots for travel" }
  },
  {
    slug: "reinforced-boots",
    name: "Reinforced Boots",
    professionSlug: "cobbler",
    description: "Boots with extra reinforcement for durability.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 50,
    craftingDays: 3,
    materials: [{ materialSlug: "pelts", quantity: 3 }, { materialSlug: "bones", quantity: 2 }],
    outputItem: { name: "Reinforced Boots", type: "boots", description: "Extra durable adventuring boots" }
  },
  // Potter Recipes
  {
    slug: "clay-pot",
    name: "Clay Pot",
    professionSlug: "potter",
    description: "A simple clay container for storage.",
    rarity: "common",
    baseDC: 8,
    baseGpValue: 5,
    craftingDays: 1,
    materials: [{ materialSlug: "clay", quantity: 2 }],
    outputItem: { name: "Clay Pot", type: "gear", description: "Useful for storing small items" }
  },
  {
    slug: "decorative-vase",
    name: "Decorative Vase",
    professionSlug: "potter",
    description: "A beautifully crafted decorative vase.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 50,
    craftingDays: 2,
    materials: [{ materialSlug: "clay", quantity: 3 }, { materialSlug: "dyes", quantity: 2 }],
    outputItem: { name: "Decorative Vase", type: "trinket", description: "An ornate pottery piece" }
  },
  // Tinker Recipes
  {
    slug: "caltrops",
    name: "Caltrops",
    professionSlug: "tinker",
    description: "Sharp metal spikes to slow pursuers.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 15,
    craftingDays: 1,
    materials: [{ materialSlug: "iron-ore", quantity: 2 }],
    outputItem: { name: "Caltrops (bag of 20)", type: "gear", description: "Slows creatures that step on them" }
  },
  {
    slug: "clockwork-toy",
    name: "Clockwork Toy",
    professionSlug: "tinker",
    description: "A small mechanical toy that moves on its own.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 50,
    craftingDays: 3,
    materials: [{ materialSlug: "iron-ore", quantity: 2 }, { materialSlug: "gems", quantity: 1 }],
    outputItem: { name: "Clockwork Toy", type: "trinket", description: "A charming mechanical toy" }
  },
  
  // ===== EXPANDED SMITH RECIPES =====
  {
    slug: "iron-shortsword",
    name: "Iron Shortsword",
    professionSlug: "smith",
    description: "A short blade ideal for close quarters combat.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 25,
    craftingDays: 2,
    materials: [{ materialSlug: "iron-ore", quantity: 3 }],
    outputItem: { name: "Shortsword", type: "weapon", description: "1d6 piercing, finesse, light", properties: { damage: "1d6", damageType: "piercing" } }
  },
  {
    slug: "iron-handaxe",
    name: "Iron Handaxe",
    professionSlug: "smith",
    description: "A versatile throwing axe.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 20,
    craftingDays: 2,
    materials: [{ materialSlug: "iron-ore", quantity: 2 }, { materialSlug: "logs", quantity: 1 }],
    outputItem: { name: "Handaxe", type: "weapon", description: "1d6 slashing, light, thrown (20/60)", properties: { damage: "1d6", damageType: "slashing" } }
  },
  {
    slug: "iron-mace",
    name: "Iron Mace",
    professionSlug: "smith",
    description: "A heavy crushing weapon.",
    rarity: "common",
    baseDC: 11,
    baseGpValue: 25,
    craftingDays: 2,
    materials: [{ materialSlug: "iron-ore", quantity: 3 }],
    outputItem: { name: "Mace", type: "weapon", description: "1d6 bludgeoning", properties: { damage: "1d6", damageType: "bludgeoning" } }
  },
  {
    slug: "iron-warhammer",
    name: "Iron Warhammer",
    professionSlug: "smith",
    description: "A devastating two-handed hammer.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 80,
    craftingDays: 4,
    materials: [{ materialSlug: "iron-ore", quantity: 6 }, { materialSlug: "coal", quantity: 3 }, { materialSlug: "logs", quantity: 2 }],
    outputItem: { name: "Warhammer", type: "weapon", description: "1d8/1d10 bludgeoning", properties: { damage: "1d8", damageType: "bludgeoning" } }
  },
  {
    slug: "iron-greataxe",
    name: "Iron Greataxe",
    professionSlug: "smith",
    description: "A massive two-handed axe.",
    rarity: "uncommon",
    baseDC: 15,
    baseGpValue: 100,
    craftingDays: 5,
    materials: [{ materialSlug: "iron-ore", quantity: 7 }, { materialSlug: "coal", quantity: 4 }, { materialSlug: "logs", quantity: 2 }],
    outputItem: { name: "Greataxe", type: "weapon", description: "1d12 slashing, heavy, two-handed", properties: { damage: "1d12", damageType: "slashing" } }
  },
  {
    slug: "iron-shield",
    name: "Iron Shield",
    professionSlug: "smith",
    description: "A sturdy metal shield for defense.",
    rarity: "common",
    baseDC: 12,
    baseGpValue: 30,
    craftingDays: 2,
    materials: [{ materialSlug: "iron-ore", quantity: 4 }, { materialSlug: "coal", quantity: 2 }],
    outputItem: { name: "Shield", type: "armor", description: "+2 AC", properties: { acBonus: 2 } }
  },
  {
    slug: "scale-mail",
    name: "Scale Mail",
    professionSlug: "smith",
    description: "Overlapping metal scales on leather.",
    rarity: "uncommon",
    baseDC: 15,
    baseGpValue: 150,
    craftingDays: 6,
    materials: [{ materialSlug: "iron-ore", quantity: 10 }, { materialSlug: "coal", quantity: 5 }, { materialSlug: "pelts", quantity: 4 }],
    outputItem: { name: "Scale Mail", type: "armor", description: "AC 14 + DEX (max 2), stealth disadvantage", properties: { ac: 14, armorType: "medium" } }
  },
  {
    slug: "steel-longsword",
    name: "Steel Longsword",
    professionSlug: "smith",
    description: "A finely forged steel blade.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 200,
    craftingDays: 5,
    materials: [{ materialSlug: "metal-ore", quantity: 4 }, { materialSlug: "coal", quantity: 5 }],
    outputItem: { name: "Steel Longsword", type: "weapon", description: "1d8/1d10 slashing, +1 attack", properties: { damage: "1d8", damageType: "slashing", attackBonus: 1 } }
  },
  {
    slug: "half-plate",
    name: "Half Plate Armor",
    professionSlug: "smith",
    description: "Heavy armor with shaped metal plates.",
    rarity: "rare",
    baseDC: 17,
    baseGpValue: 400,
    craftingDays: 8,
    materials: [{ materialSlug: "metal-ore", quantity: 8 }, { materialSlug: "iron-ore", quantity: 6 }, { materialSlug: "coal", quantity: 8 }],
    outputItem: { name: "Half Plate", type: "armor", description: "AC 15 + DEX (max 2), stealth disadvantage", properties: { ac: 15, armorType: "medium" } }
  },
  {
    slug: "mithral-chain",
    name: "Mithral Chain Shirt",
    professionSlug: "smith",
    description: "Lightweight armor of rare mithral.",
    rarity: "rare",
    baseDC: 18,
    baseGpValue: 500,
    craftingDays: 7,
    materials: [{ materialSlug: "metal-ore", quantity: 10 }, { materialSlug: "prismatic-shards", quantity: 1 }],
    outputItem: { name: "Mithral Chain Shirt", type: "armor", description: "AC 13 + DEX, no stealth penalty, no STR requirement", properties: { ac: 13, armorType: "medium" } },
    source: "vendor",
    vendorPrice: 300
  },
  {
    slug: "flaming-blade",
    name: "Blade of Ember",
    professionSlug: "smith",
    description: "A weapon imbued with dragonfire ore.",
    rarity: "epic",
    baseDC: 20,
    baseGpValue: 1200,
    craftingDays: 10,
    materials: [{ materialSlug: "dragonfire-ore", quantity: 2 }, { materialSlug: "metal-ore", quantity: 6 }, { materialSlug: "coal", quantity: 10 }],
    outputItem: { name: "Blade of Ember", type: "weapon", description: "1d8 slashing + 1d6 fire, sheds bright light 20ft", properties: { damage: "1d8", damageType: "slashing", bonusDamage: "1d6 fire" } },
    source: "vendor",
    vendorPrice: 500
  },
  {
    slug: "adamantine-plate",
    name: "Adamantine Plate",
    professionSlug: "smith",
    description: "Legendary armor that negates critical hits.",
    rarity: "epic",
    baseDC: 22,
    baseGpValue: 2000,
    craftingDays: 14,
    materials: [{ materialSlug: "dragonfire-ore", quantity: 3 }, { materialSlug: "metal-ore", quantity: 12 }, { materialSlug: "prismatic-shards", quantity: 2 }],
    outputItem: { name: "Adamantine Plate", type: "armor", description: "AC 18, critical hits become normal hits", properties: { ac: 18, armorType: "heavy" } }
  },

  // ===== EXPANDED ALCHEMIST RECIPES =====
  {
    slug: "acid-vial",
    name: "Acid Vial",
    professionSlug: "alchemist",
    description: "A corrosive liquid that dissolves materials.",
    rarity: "common",
    baseDC: 11,
    baseGpValue: 25,
    craftingDays: 1,
    materials: [{ materialSlug: "mushrooms", quantity: 2 }, { materialSlug: "sulfur", quantity: 1 }],
    outputItem: { name: "Acid Vial", type: "consumable", description: "Deals 2d6 acid damage on hit" }
  },
  {
    slug: "smoke-bomb",
    name: "Smoke Bomb",
    professionSlug: "alchemist",
    description: "Creates a cloud of obscuring smoke.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 20,
    craftingDays: 1,
    materials: [{ materialSlug: "herbs", quantity: 2 }, { materialSlug: "coal", quantity: 1 }],
    outputItem: { name: "Smoke Bomb", type: "consumable", description: "10ft radius heavily obscured for 1 minute" }
  },
  {
    slug: "potion-of-climbing",
    name: "Potion of Climbing",
    professionSlug: "alchemist",
    description: "Grants a climbing speed for an hour.",
    rarity: "common",
    baseDC: 11,
    baseGpValue: 35,
    craftingDays: 2,
    materials: [{ materialSlug: "herbs", quantity: 3 }, { materialSlug: "vines", quantity: 2 }],
    outputItem: { name: "Potion of Climbing", type: "potion", description: "Gain climbing speed equal to walking speed for 1 hour" }
  },
  {
    slug: "oil-of-slipperiness",
    name: "Oil of Slipperiness",
    professionSlug: "alchemist",
    description: "Makes surfaces or creatures extremely slippery.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 80,
    craftingDays: 3,
    materials: [{ materialSlug: "honey", quantity: 2 }, { materialSlug: "herbs", quantity: 3 }],
    outputItem: { name: "Oil of Slipperiness", type: "consumable", description: "Freedom of Movement effect for 8 hours" }
  },
  {
    slug: "potion-of-resistance",
    name: "Potion of Resistance",
    professionSlug: "alchemist",
    description: "Grants resistance to one damage type.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 100,
    craftingDays: 3,
    materials: [{ materialSlug: "fey-berries", quantity: 1 }, { materialSlug: "herbs", quantity: 4 }],
    outputItem: { name: "Potion of Resistance", type: "potion", description: "Resistance to chosen damage type for 1 hour" }
  },
  {
    slug: "potion-of-speed",
    name: "Potion of Speed",
    professionSlug: "alchemist",
    description: "Grants the effects of the Haste spell.",
    rarity: "rare",
    baseDC: 17,
    baseGpValue: 250,
    craftingDays: 5,
    materials: [{ materialSlug: "fey-berries", quantity: 3 }, { materialSlug: "glow-berries", quantity: 1 }],
    outputItem: { name: "Potion of Speed", type: "potion", description: "Haste effect for 1 minute (no concentration)", properties: { duration: "1 minute", effect: "Haste" } }
  },
  {
    slug: "superior-healing-potion",
    name: "Superior Healing Potion",
    professionSlug: "alchemist",
    description: "A potent red potion that restores 8d4+8 hit points.",
    rarity: "rare",
    baseDC: 18,
    baseGpValue: 300,
    craftingDays: 5,
    materials: [{ materialSlug: "glow-berries", quantity: 2 }, { materialSlug: "fey-berries", quantity: 3 }, { materialSlug: "herbs", quantity: 6 }],
    outputItem: { name: "Potion of Superior Healing", type: "potion", description: "Heals 8d4+8 HP", properties: { healing: "8d4+8" } }
  },
  {
    slug: "elixir-of-health",
    name: "Elixir of Health",
    professionSlug: "alchemist",
    description: "Cures all diseases and conditions.",
    rarity: "rare",
    baseDC: 17,
    baseGpValue: 200,
    craftingDays: 4,
    materials: [{ materialSlug: "moonpetal", quantity: 2 }, { materialSlug: "fey-berries", quantity: 2 }, { materialSlug: "herbs", quantity: 4 }],
    outputItem: { name: "Elixir of Health", type: "potion", description: "Cures blindness, deafness, disease, and poison", properties: { curesConditions: ["blindness", "deafness", "disease", "poison"] } }
  },
  {
    slug: "potion-of-invisibility",
    name: "Potion of Invisibility",
    professionSlug: "alchemist",
    description: "Renders the drinker invisible.",
    rarity: "epic",
    baseDC: 20,
    baseGpValue: 800,
    craftingDays: 8,
    materials: [{ materialSlug: "glow-berries", quantity: 3 }, { materialSlug: "moonpetal", quantity: 4 }, { materialSlug: "sparkdust", quantity: 2 }],
    outputItem: { name: "Potion of Invisibility", type: "potion", description: "Invisible for 1 hour, ends if you attack or cast a spell", properties: { duration: "1 hour", effect: "Invisibility" } },
    source: "vendor",
    vendorPrice: 400
  },
  {
    slug: "potion-of-flying",
    name: "Potion of Flying",
    professionSlug: "alchemist",
    description: "Grants the ability to fly.",
    rarity: "epic",
    baseDC: 21,
    baseGpValue: 1000,
    craftingDays: 9,
    materials: [{ materialSlug: "glow-berries", quantity: 4 }, { materialSlug: "sparkdust", quantity: 3 }, { materialSlug: "fey-berries", quantity: 5 }],
    outputItem: { name: "Potion of Flying", type: "potion", description: "Flying speed 60ft for 1 hour", properties: { flyingSpeed: 60, duration: "1 hour" } },
    source: "vendor",
    vendorPrice: 500
  },

  // ===== EXPANDED BREWER RECIPES =====
  {
    slug: "moonshine-elixir",
    name: "Moonshine Elixir",
    professionSlug: "brewer",
    description: "A potent brew infused with moonpetals.",
    rarity: "rare",
    baseDC: 17,
    baseGpValue: 250,
    craftingDays: 6,
    materials: [{ materialSlug: "moonpetal", quantity: 3 }, { materialSlug: "fey-berries", quantity: 2 }, { materialSlug: "honey", quantity: 3 }],
    outputItem: { name: "Moonshine Elixir", type: "consumable", description: "+2 to Wisdom saves and Perception for 4 hours", properties: { wisdomSaveBonus: 2, perceptionBonus: 2, duration: "4 hours" } }
  },
  {
    slug: "dragons-breath-whiskey",
    name: "Dragon's Breath Whiskey",
    professionSlug: "brewer",
    description: "A fiery spirit that grants temporary fire resistance.",
    rarity: "epic",
    baseDC: 19,
    baseGpValue: 500,
    craftingDays: 8,
    materials: [{ materialSlug: "glow-berries", quantity: 2 }, { materialSlug: "volcanic-ash", quantity: 2 }, { materialSlug: "honey", quantity: 4 }],
    outputItem: { name: "Dragon's Breath Whiskey", type: "consumable", description: "Fire resistance and can breathe 10ft cone of fire (2d6) once", properties: { fireResistance: true, breathWeaponDamage: "2d6 fire" } },
    source: "vendor",
    vendorPrice: 300
  },

  // ===== EXPANDED COOK RECIPES =====
  {
    slug: "berry-pie",
    name: "Berry Pie",
    professionSlug: "cook",
    description: "A delicious pie that restores morale.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 15,
    craftingDays: 1,
    materials: [{ materialSlug: "berries", quantity: 4 }, { materialSlug: "honey", quantity: 1 }],
    outputItem: { name: "Berry Pie", type: "consumable", description: "Heals 1d4 HP and grants +1 to next saving throw" }
  },
  {
    slug: "courage-feast",
    name: "Feast of Courage",
    professionSlug: "cook",
    description: "A magnificent meal that bolsters bravery.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 200,
    craftingDays: 4,
    materials: [{ materialSlug: "fey-berries", quantity: 2 }, { materialSlug: "honey", quantity: 4 }, { materialSlug: "mushrooms", quantity: 5 }],
    outputItem: { name: "Feast of Courage", type: "consumable", description: "Immunity to fear, +2 to attack rolls for 1 hour", properties: { fearImmunity: true, attackBonus: 2, duration: "1 hour" } },
    source: "vendor",
    vendorPrice: 150
  },
  {
    slug: "heroes-banquet",
    name: "Hero's Banquet",
    professionSlug: "cook",
    description: "A legendary meal worthy of heroes.",
    rarity: "epic",
    baseDC: 19,
    baseGpValue: 600,
    craftingDays: 7,
    materials: [{ materialSlug: "glow-berries", quantity: 2 }, { materialSlug: "moonpetal", quantity: 2 }, { materialSlug: "honey", quantity: 6 }, { materialSlug: "fey-berries", quantity: 3 }],
    outputItem: { name: "Hero's Banquet (serves 6)", type: "consumable", description: "Max HP +10, advantage on all saves for 24 hours", properties: { maxHpBonus: 10, saveAdvantage: true, duration: "24 hours" } }
  },

  // ===== EXPANDED LEATHERWORKER RECIPES =====
  {
    slug: "backpack",
    name: "Adventurer's Backpack",
    professionSlug: "leatherworker",
    description: "A sturdy backpack for adventuring.",
    rarity: "common",
    baseDC: 9,
    baseGpValue: 15,
    craftingDays: 1,
    materials: [{ materialSlug: "pelts", quantity: 3 }],
    outputItem: { name: "Backpack", type: "gear", description: "Holds 30 lbs of gear" }
  },
  {
    slug: "quiver",
    name: "Quiver",
    professionSlug: "leatherworker",
    description: "Holds arrows or bolts.",
    rarity: "common",
    baseDC: 9,
    baseGpValue: 10,
    craftingDays: 1,
    materials: [{ materialSlug: "pelts", quantity: 2 }],
    outputItem: { name: "Quiver", type: "gear", description: "Holds 20 arrows or bolts" }
  },
  {
    slug: "belt-of-pouches",
    name: "Belt of Many Pouches",
    professionSlug: "leatherworker",
    description: "A belt with multiple secure pouches.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 60,
    craftingDays: 3,
    materials: [{ materialSlug: "pelts", quantity: 4 }, { materialSlug: "bones", quantity: 2 }],
    outputItem: { name: "Belt of Many Pouches", type: "gear", description: "6 pouches, each holds 5 lbs" }
  },
  {
    slug: "gloves-of-dexterity",
    name: "Gloves of Dexterity",
    professionSlug: "leatherworker",
    description: "Enchanted gloves that enhance nimbleness.",
    rarity: "epic",
    baseDC: 21,
    baseGpValue: 1500,
    craftingDays: 10,
    materials: [{ materialSlug: "king-pelt", quantity: 1 }, { materialSlug: "moonpetal", quantity: 4 }, { materialSlug: "sparkdust", quantity: 5 }],
    outputItem: { name: "Gloves of Dexterity +2", type: "gear", description: "+2 to Dexterity score (max 22)", properties: { dexterityBonus: 2, requiresAttunement: true } },
    source: "vendor",
    vendorPrice: 600
  },

  // ===== EXPANDED WOODCARVER RECIPES =====
  {
    slug: "longbow",
    name: "Longbow",
    professionSlug: "woodcarver",
    description: "A powerful ranged weapon.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 75,
    craftingDays: 3,
    materials: [{ materialSlug: "logs", quantity: 3 }, { materialSlug: "fibers", quantity: 2 }],
    outputItem: { name: "Longbow", type: "weapon", description: "1d8 piercing, range 150/600, heavy, two-handed", properties: { damage: "1d8", damageType: "piercing" } }
  },
  {
    slug: "wooden-shield",
    name: "Wooden Shield",
    professionSlug: "woodcarver",
    description: "A carved wooden shield.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 20,
    craftingDays: 2,
    materials: [{ materialSlug: "logs", quantity: 2 }],
    outputItem: { name: "Wooden Shield", type: "armor", description: "+2 AC", properties: { acBonus: 2 } }
  },
  {
    slug: "crossbow",
    name: "Light Crossbow",
    professionSlug: "woodcarver",
    description: "A mechanical ranged weapon.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 80,
    craftingDays: 4,
    materials: [{ materialSlug: "logs", quantity: 3 }, { materialSlug: "fibers", quantity: 2 }, { materialSlug: "iron-ore", quantity: 2 }],
    outputItem: { name: "Light Crossbow", type: "weapon", description: "1d8 piercing, range 80/320, loading", properties: { damage: "1d8", damageType: "piercing" } }
  },
  {
    slug: "arcane-focus-staff",
    name: "Arcane Focus Staff",
    professionSlug: "woodcarver",
    description: "A wooden staff for spellcasting.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 100,
    craftingDays: 4,
    materials: [{ materialSlug: "heartwood", quantity: 1 }, { materialSlug: "crystals", quantity: 2 }],
    outputItem: { name: "Arcane Focus Staff", type: "focus", description: "Can be used as a spellcasting focus" }
  },
  {
    slug: "heartwood-bow",
    name: "Heartwood Bow",
    professionSlug: "woodcarver",
    description: "A powerful bow made from ancient heartwood.",
    rarity: "rare",
    baseDC: 17,
    baseGpValue: 350,
    craftingDays: 6,
    materials: [{ materialSlug: "heartwood", quantity: 2 }, { materialSlug: "enchanted-vines", quantity: 1 }],
    outputItem: { name: "Heartwood Bow", type: "weapon", description: "1d8+1 piercing, range 150/600, +1 attack", properties: { damage: "1d8", damageType: "piercing", attackBonus: 1, damageBonus: 1 } }
  },
  {
    slug: "staff-of-the-woodlands",
    name: "Staff of the Woodlands",
    professionSlug: "woodcarver",
    description: "A powerful druidic staff.",
    rarity: "epic",
    baseDC: 20,
    baseGpValue: 1500,
    craftingDays: 12,
    materials: [{ materialSlug: "ancient-wood", quantity: 2 }, { materialSlug: "moonpetal", quantity: 5 }, { materialSlug: "sparkdust", quantity: 3 }],
    outputItem: { name: "Staff of the Woodlands", type: "weapon", description: "+2 quarterstaff, can cast Pass Without Trace, Animal Friendship, Speak with Animals", properties: { attackBonus: 2, damageBonus: 2, spells: ["Pass Without Trace", "Animal Friendship", "Speak with Animals"] } },
    source: "vendor",
    vendorPrice: 700
  },

  // ===== EXPANDED JEWELER RECIPES =====
  {
    slug: "bone-jewelry",
    name: "Bone Jewelry Set",
    professionSlug: "jeweler",
    description: "Ornamental jewelry made from polished bones.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 15,
    craftingDays: 1,
    materials: [{ materialSlug: "bones", quantity: 4 }],
    outputItem: { name: "Bone Jewelry Set", type: "trinket", description: "A set of bone earrings and necklace" }
  },
  {
    slug: "crystal-pendant",
    name: "Crystal Pendant",
    professionSlug: "jeweler",
    description: "A pendant with a faceted crystal.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 60,
    craftingDays: 2,
    materials: [{ materialSlug: "crystals", quantity: 2 }, { materialSlug: "metal-ore", quantity: 1 }],
    outputItem: { name: "Crystal Pendant", type: "amulet", description: "A beautiful crystal pendant" }
  },
  {
    slug: "ring-of-protection",
    name: "Ring of Protection",
    professionSlug: "jeweler",
    description: "A ring enchanted with protective magic.",
    rarity: "rare",
    baseDC: 17,
    baseGpValue: 400,
    craftingDays: 6,
    materials: [{ materialSlug: "gems", quantity: 4 }, { materialSlug: "metal-ore", quantity: 3 }, { materialSlug: "moonpetal", quantity: 2 }],
    outputItem: { name: "Ring of Protection", type: "ring", description: "+1 to AC and saving throws", properties: { acBonus: 1, saveBonus: 1 } }
  },
  {
    slug: "amulet-of-health",
    name: "Amulet of Health",
    professionSlug: "jeweler",
    description: "Increases the wearer's vitality.",
    rarity: "rare",
    baseDC: 18,
    baseGpValue: 500,
    craftingDays: 7,
    materials: [{ materialSlug: "gems", quantity: 5 }, { materialSlug: "fey-berries", quantity: 3 }, { materialSlug: "metal-ore", quantity: 4 }],
    outputItem: { name: "Amulet of Health", type: "amulet", description: "Constitution score becomes 19 while wearing", properties: { setConstitution: 19, requiresAttunement: true } }
  },
  {
    slug: "prismatic-crown",
    name: "Prismatic Crown",
    professionSlug: "jeweler",
    description: "A crown of incredible beauty and power.",
    rarity: "epic",
    baseDC: 22,
    baseGpValue: 2500,
    craftingDays: 14,
    materials: [{ materialSlug: "prismatic-shards", quantity: 3 }, { materialSlug: "gems", quantity: 8 }, { materialSlug: "sparkdust", quantity: 4 }],
    outputItem: { name: "Prismatic Crown", type: "headwear", description: "+2 Charisma, can cast Charm Person 3/day", properties: { charismaBonus: 2, spellsPerDay: { "Charm Person": 3 }, requiresAttunement: true } },
    source: "vendor",
    vendorPrice: 1000
  },

  // ===== EXPANDED GLASSBLOWER RECIPES =====
  {
    slug: "flask-set",
    name: "Flask Set",
    professionSlug: "glassblower",
    description: "A set of glass flasks for potions.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 15,
    craftingDays: 1,
    materials: [{ materialSlug: "glass-sand", quantity: 3 }],
    outputItem: { name: "Flask Set (5)", type: "gear", description: "5 empty glass flasks" }
  },
  {
    slug: "spyglass",
    name: "Spyglass",
    professionSlug: "glassblower",
    description: "A telescope for viewing distant objects.",
    rarity: "uncommon",
    baseDC: 15,
    baseGpValue: 100,
    craftingDays: 4,
    materials: [{ materialSlug: "glass-sand", quantity: 5 }, { materialSlug: "crystals", quantity: 2 }, { materialSlug: "metal-ore", quantity: 2 }],
    outputItem: { name: "Spyglass", type: "gear", description: "Magnifies objects to 2x size" }
  },
  {
    slug: "hourglass",
    name: "Hourglass",
    professionSlug: "glassblower",
    description: "Measures the passage of time.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 75,
    craftingDays: 3,
    materials: [{ materialSlug: "glass-sand", quantity: 4 }, { materialSlug: "metal-ore", quantity: 1 }],
    outputItem: { name: "Hourglass", type: "gear", description: "Measures 1 minute precisely" }
  },
  {
    slug: "crystal-ball",
    name: "Crystal Ball",
    professionSlug: "glassblower",
    description: "A clear sphere for divination.",
    rarity: "rare",
    baseDC: 18,
    baseGpValue: 400,
    craftingDays: 7,
    materials: [{ materialSlug: "crystals", quantity: 5 }, { materialSlug: "glass-sand", quantity: 6 }, { materialSlug: "prismatic-shards", quantity: 1 }],
    outputItem: { name: "Crystal Ball", type: "focus", description: "Can be used for scrying spells", properties: { scryingFocus: true, spellDCBonus: 1 } },
    source: "vendor",
    vendorPrice: 250
  },
  {
    slug: "prismatic-orb",
    name: "Orb of Prismatic Light",
    professionSlug: "glassblower",
    description: "An orb that creates dazzling light displays.",
    rarity: "epic",
    baseDC: 21,
    baseGpValue: 1200,
    craftingDays: 10,
    materials: [{ materialSlug: "prismatic-shards", quantity: 4 }, { materialSlug: "glow-berries", quantity: 3 }, { materialSlug: "sparkdust", quantity: 3 }],
    outputItem: { name: "Orb of Prismatic Light", type: "focus", description: "Can cast Color Spray and Hypnotic Pattern 1/day each", properties: { spellsPerDay: { "Color Spray": 1, "Hypnotic Pattern": 1 }, requiresAttunement: true } }
  },

  // ===== EXPANDED TINKER RECIPES =====
  {
    slug: "ball-bearings",
    name: "Ball Bearings",
    professionSlug: "tinker",
    description: "Small metal balls that create difficult terrain.",
    rarity: "common",
    baseDC: 9,
    baseGpValue: 10,
    craftingDays: 1,
    materials: [{ materialSlug: "iron-ore", quantity: 1 }, { materialSlug: "scraps", quantity: 1 }],
    outputItem: { name: "Ball Bearings (1000)", type: "gear", description: "Covers 10ft square, DC 10 DEX or fall prone" }
  },
  {
    slug: "hunting-trap",
    name: "Hunting Trap",
    professionSlug: "tinker",
    description: "A spring-loaded trap for catching prey.",
    rarity: "common",
    baseDC: 11,
    baseGpValue: 25,
    craftingDays: 2,
    materials: [{ materialSlug: "iron-ore", quantity: 3 }, { materialSlug: "scraps", quantity: 2 }],
    outputItem: { name: "Hunting Trap", type: "gear", description: "DC 13 to escape, 1d4 piercing damage" }
  },
  {
    slug: "thieves-tools",
    name: "Thieves' Tools",
    professionSlug: "tinker",
    description: "Lockpicks and tools for disarming traps.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 75,
    craftingDays: 3,
    materials: [{ materialSlug: "iron-ore", quantity: 3 }, { materialSlug: "scraps", quantity: 4 }],
    outputItem: { name: "Thieves' Tools", type: "gear", description: "Required for picking locks and disarming traps" }
  },
  {
    slug: "clockwork-amulet",
    name: "Clockwork Amulet",
    professionSlug: "tinker",
    description: "A ticking amulet that aids concentration.",
    rarity: "rare",
    baseDC: 17,
    baseGpValue: 300,
    craftingDays: 6,
    materials: [{ materialSlug: "scraps", quantity: 6 }, { materialSlug: "gems", quantity: 3 }, { materialSlug: "bunny-horns", quantity: 1 }],
    outputItem: { name: "Clockwork Amulet", type: "amulet", description: "Once per day, treat a d20 roll of 9 or lower as 10", properties: { rollFloor: 10, usesPerDay: 1 } },
    source: "vendor",
    vendorPrice: 200
  },
  {
    slug: "mechanical-servant",
    name: "Mechanical Servant",
    professionSlug: "tinker",
    description: "A small clockwork creature that follows commands.",
    rarity: "epic",
    baseDC: 21,
    baseGpValue: 2000,
    craftingDays: 14,
    materials: [{ materialSlug: "sunken-relics", quantity: 2 }, { materialSlug: "scraps", quantity: 10 }, { materialSlug: "prismatic-shards", quantity: 2 }],
    outputItem: { name: "Mechanical Servant", type: "construct", description: "Follows simple commands, AC 13, 10 HP, can carry 30 lbs", properties: { ac: 13, hp: 10, carryCapacity: 30, isConstruct: true } }
  },

  // ===== EXPANDED WEAVER RECIPES =====
  {
    slug: "fine-clothes",
    name: "Fine Clothes",
    professionSlug: "weaver",
    description: "Elegant attire for nobles.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 75,
    craftingDays: 3,
    materials: [{ materialSlug: "fibers", quantity: 6 }, { materialSlug: "dyes", quantity: 4 }],
    outputItem: { name: "Fine Clothes", type: "gear", description: "Elegant noble attire" }
  },
  {
    slug: "silk-rope",
    name: "Silk Rope",
    professionSlug: "weaver",
    description: "Strong and lightweight rope.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 50,
    craftingDays: 2,
    materials: [{ materialSlug: "spider-silk", quantity: 3 }],
    outputItem: { name: "Silk Rope (50ft)", type: "gear", description: "2 HP, DC 17 to break" }
  },
  {
    slug: "cloak-of-many-fashions",
    name: "Cloak of Many Fashions",
    professionSlug: "weaver",
    description: "A cloak that changes appearance at will.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 200,
    craftingDays: 5,
    materials: [{ materialSlug: "enchanted-vines", quantity: 2 }, { materialSlug: "spider-silk", quantity: 4 }, { materialSlug: "dye-plants", quantity: 3 }],
    outputItem: { name: "Cloak of Many Fashions", type: "cloak", description: "Change style, color, and appearance as bonus action", properties: { illusionEffect: true, bonusActionUse: true } }
  },
  {
    slug: "robe-of-useful-items",
    name: "Robe of Useful Items",
    professionSlug: "weaver",
    description: "A robe covered in magical patches.",
    rarity: "rare",
    baseDC: 18,
    baseGpValue: 400,
    craftingDays: 7,
    materials: [{ materialSlug: "enchanted-vines", quantity: 3 }, { materialSlug: "spider-silk", quantity: 5 }, { materialSlug: "sparkdust", quantity: 2 }],
    outputItem: { name: "Robe of Useful Items", type: "armor", description: "Patches become real items when removed", properties: { patchItems: true, requiresAttunement: true } },
    source: "vendor",
    vendorPrice: 300
  },
  {
    slug: "cloak-of-displacement",
    name: "Cloak of Displacement",
    professionSlug: "weaver",
    description: "Projects an illusion that makes you hard to hit.",
    rarity: "epic",
    baseDC: 21,
    baseGpValue: 1800,
    craftingDays: 12,
    materials: [{ materialSlug: "enchanted-vines", quantity: 5 }, { materialSlug: "sparkdust", quantity: 5 }, { materialSlug: "moonpetal", quantity: 4 }],
    outputItem: { name: "Cloak of Displacement", type: "cloak", description: "Attackers have disadvantage until you're hit", properties: { attackersDisadvantage: true, requiresAttunement: true } }
  },

  // ===== EXPANDED HERBALIST RECIPES =====
  {
    slug: "medicinal-herbs",
    name: "Medicinal Herb Pouch",
    professionSlug: "herbalist",
    description: "A collection of healing herbs.",
    rarity: "common",
    baseDC: 9,
    baseGpValue: 10,
    craftingDays: 1,
    materials: [{ materialSlug: "herbs", quantity: 4 }],
    outputItem: { name: "Medicinal Herbs", type: "consumable", description: "Advantage on Medicine checks for 1 hour" }
  },
  {
    slug: "goodberry-seeds",
    name: "Goodberry Seeds",
    professionSlug: "herbalist",
    description: "Magical seeds that grow into nourishing berries.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 60,
    craftingDays: 3,
    materials: [{ materialSlug: "fey-berries", quantity: 2 }, { materialSlug: "herbs", quantity: 3 }],
    outputItem: { name: "Goodberry Seeds (5)", type: "consumable", description: "Each grows 1d4 berries that heal 1 HP each" }
  },
  {
    slug: "restorative-poultice",
    name: "Restorative Poultice",
    professionSlug: "herbalist",
    description: "Speeds healing during a long rest.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 150,
    craftingDays: 4,
    materials: [{ materialSlug: "moonpetal", quantity: 2 }, { materialSlug: "aquatic-herbs", quantity: 2 }, { materialSlug: "herbs", quantity: 5 }],
    outputItem: { name: "Restorative Poultice", type: "consumable", description: "Regain extra hit dice equal to CON mod on long rest", properties: { extraHitDice: "CON mod", onLongRest: true } },
    source: "vendor",
    vendorPrice: 100
  },
  {
    slug: "herbal-remedy-kit",
    name: "Herbal Remedy Kit",
    professionSlug: "herbalist",
    description: "A comprehensive kit for treating ailments.",
    rarity: "rare",
    baseDC: 17,
    baseGpValue: 200,
    craftingDays: 5,
    materials: [{ materialSlug: "herbs", quantity: 8 }, { materialSlug: "aquatic-herbs", quantity: 3 }, { materialSlug: "moonpetal", quantity: 1 }],
    outputItem: { name: "Herbal Remedy Kit", type: "gear", description: "+5 to Medicine checks, 10 uses", properties: { medicineBonus: 5, uses: 10 } }
  },

  // ===== EXPANDED POTTER RECIPES =====
  {
    slug: "jug",
    name: "Ceramic Jug",
    professionSlug: "potter",
    description: "A large container for liquids.",
    rarity: "common",
    baseDC: 9,
    baseGpValue: 8,
    craftingDays: 1,
    materials: [{ materialSlug: "clay", quantity: 3 }],
    outputItem: { name: "Ceramic Jug", type: "gear", description: "Holds 1 gallon of liquid" }
  },
  {
    slug: "oil-lamp",
    name: "Oil Lamp",
    professionSlug: "potter",
    description: "A ceramic lamp for lighting.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 12,
    craftingDays: 1,
    materials: [{ materialSlug: "clay", quantity: 2 }],
    outputItem: { name: "Oil Lamp", type: "gear", description: "Provides bright light 15ft, dim 30ft" }
  },
  {
    slug: "alchemy-jug",
    name: "Alchemy Jug",
    professionSlug: "potter",
    description: "A magical jug that produces liquids.",
    rarity: "rare",
    baseDC: 17,
    baseGpValue: 400,
    craftingDays: 7,
    materials: [{ materialSlug: "clay", quantity: 8 }, { materialSlug: "volcanic-ash", quantity: 3 }, { materialSlug: "fey-berries", quantity: 2 }],
    outputItem: { name: "Alchemy Jug", type: "gear", description: "Produces water, honey, vinegar, wine, or other liquids daily", properties: { producesLiquids: true, usesPerDay: 1, requiresAttunement: false } },
    source: "vendor",
    vendorPrice: 300
  },
  {
    slug: "pot-of-awakening",
    name: "Pot of Awakening",
    professionSlug: "potter",
    description: "A magical pot for growing awakened shrubs.",
    rarity: "epic",
    baseDC: 20,
    baseGpValue: 800,
    craftingDays: 10,
    materials: [{ materialSlug: "clay", quantity: 10 }, { materialSlug: "volcanic-ash", quantity: 4 }, { materialSlug: "glow-berries", quantity: 2 }, { materialSlug: "sparkdust", quantity: 2 }],
    outputItem: { name: "Pot of Awakening", type: "gear", description: "Plant grows into awakened shrub after 30 days", properties: { awakensPlant: true, growthDays: 30 } }
  },

  // ===== EXPANDED COBBLER RECIPES =====
  {
    slug: "sandals",
    name: "Simple Sandals",
    professionSlug: "cobbler",
    description: "Basic footwear for warm weather.",
    rarity: "common",
    baseDC: 8,
    baseGpValue: 5,
    craftingDays: 1,
    materials: [{ materialSlug: "pelts", quantity: 1 }],
    outputItem: { name: "Sandals", type: "boots", description: "Simple open footwear" }
  },
  {
    slug: "climbing-boots",
    name: "Climbing Boots",
    professionSlug: "cobbler",
    description: "Boots with enhanced grip.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 80,
    craftingDays: 3,
    materials: [{ materialSlug: "pelts", quantity: 4 }, { materialSlug: "spider-silk", quantity: 2 }],
    outputItem: { name: "Climbing Boots", type: "boots", description: "Advantage on Athletics checks to climb" }
  },
  {
    slug: "boots-of-striding",
    name: "Boots of Striding and Springing",
    professionSlug: "cobbler",
    description: "Magical boots that enhance movement.",
    rarity: "rare",
    baseDC: 17,
    baseGpValue: 400,
    craftingDays: 6,
    materials: [{ materialSlug: "pelts", quantity: 6 }, { materialSlug: "spider-silk", quantity: 4 }, { materialSlug: "moonpetal", quantity: 2 }],
    outputItem: { name: "Boots of Striding and Springing", type: "boots", description: "Speed 30ft minimum, triple jump distance", properties: { minimumSpeed: 30, jumpMultiplier: 3, requiresAttunement: true } },
    source: "vendor",
    vendorPrice: 300
  },
  {
    slug: "winged-boots",
    name: "Winged Boots",
    professionSlug: "cobbler",
    description: "Boots that grant the power of flight.",
    rarity: "epic",
    baseDC: 21,
    baseGpValue: 2000,
    craftingDays: 12,
    materials: [{ materialSlug: "king-pelt", quantity: 1 }, { materialSlug: "sparkdust", quantity: 5 }, { materialSlug: "enchanted-vines", quantity: 3 }],
    outputItem: { name: "Winged Boots", type: "boots", description: "Fly for up to 4 hours, regain 2 hours after rest", properties: { flyingSpeed: 30, flyingHours: 4, rechargeHours: 2, requiresAttunement: true } }
  },

  // ===== CARPENTER RECIPES =====
  {
    slug: "wooden-chest",
    name: "Wooden Chest",
    professionSlug: "carpenter",
    description: "A sturdy storage container.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 20,
    craftingDays: 2,
    materials: [{ materialSlug: "logs", quantity: 4 }],
    outputItem: { name: "Wooden Chest", type: "gear", description: "Holds 12 cubic feet, lockable" }
  },
  {
    slug: "ladder",
    name: "Wooden Ladder",
    professionSlug: "carpenter",
    description: "A 10-foot climbing ladder.",
    rarity: "common",
    baseDC: 9,
    baseGpValue: 10,
    craftingDays: 1,
    materials: [{ materialSlug: "logs", quantity: 2 }],
    outputItem: { name: "Ladder (10ft)", type: "gear", description: "Extends 10 feet for climbing" }
  },
  {
    slug: "portable-ram",
    name: "Portable Ram",
    professionSlug: "carpenter",
    description: "A two-person battering ram.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 50,
    craftingDays: 3,
    materials: [{ materialSlug: "logs", quantity: 5 }, { materialSlug: "iron-ore", quantity: 3 }],
    outputItem: { name: "Portable Ram", type: "gear", description: "+4 to Strength checks to break doors" }
  },
  {
    slug: "folding-boat",
    name: "Folding Boat",
    professionSlug: "carpenter",
    description: "A magical boat that folds into a box.",
    rarity: "rare",
    baseDC: 18,
    baseGpValue: 500,
    craftingDays: 8,
    materials: [{ materialSlug: "heartwood", quantity: 3 }, { materialSlug: "logs", quantity: 8 }, { materialSlug: "enchanted-vines", quantity: 2 }],
    outputItem: { name: "Folding Boat", type: "vehicle", description: "Unfolds into a 10ft boat or 24ft ship", properties: { boatSize: "10ft or 24ft", transformable: true } },
    source: "vendor",
    vendorPrice: 400
  },
  {
    slug: "immovable-rod-housing",
    name: "Immovable Rod",
    professionSlug: "carpenter",
    description: "A rod that stays fixed in space.",
    rarity: "epic",
    baseDC: 20,
    baseGpValue: 1000,
    craftingDays: 10,
    materials: [{ materialSlug: "heartwood", quantity: 2 }, { materialSlug: "ancient-wood", quantity: 1 }, { materialSlug: "sparkdust", quantity: 4 }],
    outputItem: { name: "Immovable Rod", type: "gear", description: "Fixes in place, holds up to 8000 lbs", properties: { weightCapacity: 8000, immovable: true } }
  },

  // ===== CALLIGRAPHER RECIPES =====
  {
    slug: "parchment-bundle",
    name: "Parchment Bundle",
    professionSlug: "calligrapher",
    description: "High-quality writing parchment.",
    rarity: "common",
    baseDC: 9,
    baseGpValue: 10,
    craftingDays: 1,
    materials: [{ materialSlug: "reeds", quantity: 3 }, { materialSlug: "pigments", quantity: 1 }],
    outputItem: { name: "Parchment (20 sheets)", type: "gear", description: "Fine quality writing parchment" }
  },
  {
    slug: "spell-scroll-1st",
    name: "Spell Scroll (1st Level)",
    professionSlug: "calligrapher",
    description: "A scroll containing a 1st level spell.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 75,
    craftingDays: 2,
    materials: [{ materialSlug: "reeds", quantity: 2 }, { materialSlug: "pigments", quantity: 3 }, { materialSlug: "herbs", quantity: 2 }],
    outputItem: { name: "Spell Scroll (1st)", type: "consumable", description: "Contains one 1st level spell" }
  },
  {
    slug: "spell-scroll-2nd",
    name: "Spell Scroll (2nd Level)",
    professionSlug: "calligrapher",
    description: "A scroll containing a 2nd level spell.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 200,
    craftingDays: 4,
    materials: [{ materialSlug: "reeds", quantity: 3 }, { materialSlug: "pigments", quantity: 5 }, { materialSlug: "fey-berries", quantity: 1 }],
    outputItem: { name: "Spell Scroll (2nd)", type: "consumable", description: "Contains one 2nd level spell", properties: { spellLevel: 2, saveDC: 13, attackBonus: 5 } }
  },
  {
    slug: "spell-scroll-3rd",
    name: "Spell Scroll (3rd Level)",
    professionSlug: "calligrapher",
    description: "A scroll containing a 3rd level spell.",
    rarity: "rare",
    baseDC: 18,
    baseGpValue: 400,
    craftingDays: 6,
    materials: [{ materialSlug: "reeds", quantity: 4 }, { materialSlug: "pigments", quantity: 8 }, { materialSlug: "moonpetal", quantity: 2 }],
    outputItem: { name: "Spell Scroll (3rd)", type: "consumable", description: "Contains one 3rd level spell", properties: { spellLevel: 3, saveDC: 15, attackBonus: 7 } },
    source: "vendor",
    vendorPrice: 250
  },
  {
    slug: "forged-documents",
    name: "Forged Documents",
    professionSlug: "calligrapher",
    description: "Expert forgeries of official documents.",
    rarity: "uncommon",
    baseDC: 15,
    baseGpValue: 100,
    craftingDays: 3,
    materials: [{ materialSlug: "reeds", quantity: 3 }, { materialSlug: "pigments", quantity: 4 }, { materialSlug: "dyes", quantity: 2 }],
    outputItem: { name: "Forged Documents", type: "gear", description: "DC 20 Investigation to detect as fake" }
  },

  // ===== CARTOGRAPHER RECIPES =====
  {
    slug: "local-map",
    name: "Local Area Map",
    professionSlug: "cartographer",
    description: "A detailed map of the local area.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 15,
    craftingDays: 1,
    materials: [{ materialSlug: "reeds", quantity: 2 }, { materialSlug: "dyes", quantity: 2 }],
    outputItem: { name: "Local Map", type: "gear", description: "Advantage on Survival checks in mapped area" }
  },
  {
    slug: "treasure-map",
    name: "Treasure Map",
    professionSlug: "cartographer",
    description: "A map leading to hidden treasure.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 100,
    craftingDays: 3,
    materials: [{ materialSlug: "reeds", quantity: 3 }, { materialSlug: "dyes", quantity: 4 }, { materialSlug: "pigments", quantity: 2 }],
    outputItem: { name: "Treasure Map", type: "gear", description: "Leads to a random treasure location" }
  },
  {
    slug: "map-of-revealing",
    name: "Map of Revealing",
    professionSlug: "cartographer",
    description: "A magical map that shows hidden paths.",
    rarity: "rare",
    baseDC: 17,
    baseGpValue: 350,
    craftingDays: 6,
    materials: [{ materialSlug: "reeds", quantity: 5 }, { materialSlug: "moonpetal", quantity: 2 }, { materialSlug: "sparkdust", quantity: 1 }],
    outputItem: { name: "Map of Revealing", type: "gear", description: "Reveals secret doors within 30ft when held", properties: { detectSecretDoors: true, range: 30, requiresAttunement: false } },
    source: "vendor",
    vendorPrice: 250
  },

  // ===== PAINTER RECIPES =====
  {
    slug: "portrait",
    name: "Portrait Painting",
    professionSlug: "painter",
    description: "A detailed portrait of a person.",
    rarity: "common",
    baseDC: 11,
    baseGpValue: 25,
    craftingDays: 2,
    materials: [{ materialSlug: "pigments", quantity: 3 }, { materialSlug: "dyes", quantity: 2 }],
    outputItem: { name: "Portrait", type: "trinket", description: "A lifelike portrait painting" }
  },
  {
    slug: "camouflage-paint",
    name: "Camouflage Paint Kit",
    professionSlug: "painter",
    description: "Face paint for concealment.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 50,
    craftingDays: 2,
    materials: [{ materialSlug: "pigments", quantity: 4 }, { materialSlug: "dye-plants", quantity: 2 }],
    outputItem: { name: "Camouflage Paint", type: "consumable", description: "+2 to Stealth in natural environments, 10 uses" }
  },
  {
    slug: "painting-of-shadows",
    name: "Painting of Shadows",
    professionSlug: "painter",
    description: "A magical painting that creates darkness.",
    rarity: "rare",
    baseDC: 17,
    baseGpValue: 300,
    craftingDays: 6,
    materials: [{ materialSlug: "dye-plants", quantity: 4 }, { materialSlug: "moonpetal", quantity: 2 }, { materialSlug: "sparkdust", quantity: 1 }],
    outputItem: { name: "Painting of Shadows", type: "gear", description: "Can cast Darkness 1/day when unveiled", properties: { spellsPerDay: { "Darkness": 1 } } },
    source: "vendor",
    vendorPrice: 200
  },

  // ===== MASON RECIPES =====
  {
    slug: "stone-block",
    name: "Carved Stone Block",
    professionSlug: "mason",
    description: "A precisely cut building stone.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 10,
    craftingDays: 1,
    materials: [{ materialSlug: "stone", quantity: 3 }],
    outputItem: { name: "Stone Block", type: "gear", description: "2x1x1 foot building block" }
  },
  {
    slug: "stone-statue",
    name: "Stone Statue",
    professionSlug: "mason",
    description: "A decorative stone sculpture.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 80,
    craftingDays: 4,
    materials: [{ materialSlug: "stone", quantity: 8 }, { materialSlug: "lava-rocks", quantity: 2 }],
    outputItem: { name: "Stone Statue", type: "trinket", description: "A beautiful carved statue" }
  },
  {
    slug: "stone-golem-core",
    name: "Golem Core Fragment",
    professionSlug: "mason",
    description: "A magical stone that could animate a golem.",
    rarity: "epic",
    baseDC: 22,
    baseGpValue: 2500,
    craftingDays: 14,
    materials: [{ materialSlug: "stone", quantity: 20 }, { materialSlug: "lava-rocks", quantity: 8 }, { materialSlug: "prismatic-shards", quantity: 3 }],
    outputItem: { name: "Golem Core Fragment", type: "gear", description: "A component for creating stone golems", properties: { golemComponent: true, constructType: "stone golem" } },
    source: "vendor",
    vendorPrice: 1000
  },

  // ===== LEGENDARY RECIPES =====
  {
    slug: "vorpal-blade",
    name: "Vorpal Blade",
    professionSlug: "smith",
    description: "A legendary weapon that can sever heads with a single stroke.",
    rarity: "legendary",
    baseDC: 25,
    baseGpValue: 8000,
    craftingDays: 21,
    materials: [{ materialSlug: "dragonfire-ore", quantity: 5 }, { materialSlug: "prismatic-shards", quantity: 4 }, { materialSlug: "metal-ore", quantity: 15 }],
    outputItem: { name: "Vorpal Blade", type: "weapon", description: "+3 longsword, on a roll of 20 decapitates if target has a head", properties: { damage: "1d8", damageType: "slashing", attackBonus: 3, damageBonus: 3 } },
    source: "vendor",
    vendorPrice: 5000
  },
  {
    slug: "elixir-of-immortality",
    name: "Elixir of Immortality",
    professionSlug: "alchemist",
    description: "A legendary potion that grants eternal youth.",
    rarity: "legendary",
    baseDC: 25,
    baseGpValue: 10000,
    craftingDays: 21,
    materials: [{ materialSlug: "glow-berries", quantity: 8 }, { materialSlug: "moonpetal", quantity: 8 }, { materialSlug: "sparkdust", quantity: 8 }],
    outputItem: { name: "Elixir of Immortality", type: "potion", description: "Stops aging for 100 years, grants immunity to disease and poison for 1 year", properties: { stopsAging: 100, diseaseImmunity: true, poisonImmunity: true, duration: "1 year" } },
    source: "vendor",
    vendorPrice: 8000
  },
  {
    slug: "cloak-of-invisibility",
    name: "Cloak of Invisibility",
    professionSlug: "weaver",
    description: "A legendary cloak that renders the wearer completely invisible.",
    rarity: "legendary",
    baseDC: 24,
    baseGpValue: 6000,
    craftingDays: 18,
    materials: [{ materialSlug: "enchanted-vines", quantity: 8 }, { materialSlug: "sparkdust", quantity: 8 }, { materialSlug: "spider-silk", quantity: 10 }],
    outputItem: { name: "Cloak of Invisibility", type: "cloak", description: "Invisibility at will, can't be detected by Truesight", properties: { invisibilityAtWill: true, bypassesTruesight: true, requiresAttunement: true } },
    source: "vendor",
    vendorPrice: 4000
  },
  // === BARK RECIPES (Leatherworker, Tinker) ===
  {
    slug: "bark-tanning-solution",
    name: "Bark Tanning Solution",
    professionSlug: "leatherworker",
    description: "A natural tanning solution made from tree bark, essential for treating raw hides.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 15,
    craftingDays: 1,
    materials: [{ materialSlug: "bark", quantity: 3 }],
    outputItem: { name: "Bark Tanning Solution", type: "crafting material", description: "A jar of natural tanning solution for processing leather" },
  },
  {
    slug: "bark-reinforced-belt",
    name: "Bark-Reinforced Belt",
    professionSlug: "leatherworker",
    description: "A sturdy belt with bark fiber reinforcement for durability.",
    rarity: "common",
    baseDC: 11,
    baseGpValue: 20,
    craftingDays: 1,
    materials: [{ materialSlug: "bark", quantity: 2 }, { materialSlug: "pelts", quantity: 1 }],
    outputItem: { name: "Bark-Reinforced Belt", type: "belt", description: "A durable belt with bark fiber reinforcement" },
  },
  {
    slug: "bark-fiber-rope",
    name: "Bark Fiber Rope",
    professionSlug: "tinker",
    description: "Strong, flexible rope woven from processed bark fibers.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 15,
    craftingDays: 1,
    materials: [{ materialSlug: "bark", quantity: 4 }],
    outputItem: { name: "Bark Fiber Rope (50 ft)", type: "adventuring gear", description: "50 feet of strong bark fiber rope" },
  },
  {
    slug: "bark-adhesive-paste",
    name: "Bark Adhesive Paste",
    professionSlug: "tinker",
    description: "A waterproof adhesive made from processed bark sap.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 50,
    craftingDays: 2,
    materials: [{ materialSlug: "bark", quantity: 5 }, { materialSlug: "resins", quantity: 2 }],
    outputItem: { name: "Bark Adhesive Paste", type: "crafting material", description: "Waterproof adhesive paste for repairs and crafting" },
  },
  {
    slug: "bark-weave-armor-padding",
    name: "Bark-Weave Armor Padding",
    professionSlug: "leatherworker",
    description: "Lightweight armor padding made from layered bark fibers.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 75,
    craftingDays: 2,
    materials: [{ materialSlug: "bark", quantity: 6 }, { materialSlug: "pelts", quantity: 3 }, { materialSlug: "fibers", quantity: 2 }],
    outputItem: { name: "Bark-Weave Padding", type: "armor component", description: "Lightweight padding that reduces armor weight by 1 lb" },
  },
  // === FOSSILS RECIPES (Jeweler) ===
  {
    slug: "fossil-pendant",
    name: "Fossil Pendant",
    professionSlug: "jeweler",
    description: "A polished fossil set in a simple pendant.",
    rarity: "common",
    baseDC: 11,
    baseGpValue: 25,
    craftingDays: 1,
    materials: [{ materialSlug: "fossils", quantity: 1 }],
    outputItem: { name: "Fossil Pendant", type: "jewelry", description: "An ancient fossil set in a simple chain" },
  },
  {
    slug: "ammonite-earrings",
    name: "Ammonite Earrings",
    professionSlug: "jeweler",
    description: "Elegant earrings featuring spiral fossil patterns.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 65,
    craftingDays: 2,
    materials: [{ materialSlug: "fossils", quantity: 2 }, { materialSlug: "metal-ore", quantity: 1 }],
    outputItem: { name: "Ammonite Earrings", type: "jewelry", description: "Spiral fossil earrings that shimmer with ancient beauty" },
  },
  {
    slug: "fossil-inlay-ring",
    name: "Fossil Inlay Ring",
    professionSlug: "jeweler",
    description: "A ring with intricate fossil fragments set in precious metal.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 90,
    craftingDays: 2,
    materials: [{ materialSlug: "fossils", quantity: 2 }, { materialSlug: "gems", quantity: 1 }],
    outputItem: { name: "Fossil Inlay Ring", type: "ring", description: "A ring featuring preserved ancient life forms" },
  },
  {
    slug: "primordial-amulet",
    name: "Amulet of Primordial Wisdom",
    professionSlug: "jeweler",
    description: "An ancient fossil infused with magical properties that grants insight.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 300,
    craftingDays: 4,
    materials: [{ materialSlug: "fossils", quantity: 4 }, { materialSlug: "gems", quantity: 3 }, { materialSlug: "moonpetal", quantity: 2 }],
    outputItem: { name: "Amulet of Primordial Wisdom", type: "amulet", description: "+1 to History and Nature checks", properties: { historyBonus: 1, natureBonus: 1 } },
    criticalBonus: "Also grants advantage on Arcana checks related to ancient magic",
  },
  {
    slug: "fossil-collectors-case",
    name: "Fossil Collector's Display Case",
    professionSlug: "jeweler",
    description: "An ornate case for displaying a prized fossil collection.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 100,
    craftingDays: 2,
    materials: [{ materialSlug: "fossils", quantity: 3 }, { materialSlug: "crystals", quantity: 2 }],
    outputItem: { name: "Fossil Display Case", type: "trinket", description: "A beautiful display case showcasing ancient specimens" },
  },
  // === FISH-SCALES RECIPES (Jeweler, Leatherworker) ===
  {
    slug: "scale-bracelet",
    name: "Iridescent Scale Bracelet",
    professionSlug: "jeweler",
    description: "A shimmering bracelet made from polished fish scales.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 18,
    craftingDays: 1,
    materials: [{ materialSlug: "fish-scales", quantity: 5 }],
    outputItem: { name: "Scale Bracelet", type: "jewelry", description: "A bracelet that shimmers with iridescent colors" },
  },
  {
    slug: "scale-mail-patch",
    name: "Scale Mail Patch",
    professionSlug: "leatherworker",
    description: "Reinforcing scales that can be sewn onto leather armor.",
    rarity: "common",
    baseDC: 11,
    baseGpValue: 25,
    craftingDays: 1,
    materials: [{ materialSlug: "fish-scales", quantity: 8 }, { materialSlug: "pelts", quantity: 1 }],
    outputItem: { name: "Scale Mail Patch", type: "armor component", description: "Adds +1 AC when sewn onto light armor (one-time use)" },
  },
  {
    slug: "merfolk-necklace",
    name: "Merfolk-Style Necklace",
    professionSlug: "jeweler",
    description: "An elegant necklace inspired by merfolk artisans.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 70,
    craftingDays: 2,
    materials: [{ materialSlug: "fish-scales", quantity: 10 }, { materialSlug: "gems", quantity: 1 }],
    outputItem: { name: "Merfolk Necklace", type: "jewelry", description: "A beautiful necklace with scales arranged in flowing patterns" },
  },
  {
    slug: "scale-studded-gloves",
    name: "Scale-Studded Gloves",
    professionSlug: "leatherworker",
    description: "Protective gloves with fish scale reinforcement.",
    rarity: "common",
    baseDC: 11,
    baseGpValue: 30,
    craftingDays: 1,
    materials: [{ materialSlug: "fish-scales", quantity: 6 }, { materialSlug: "pelts", quantity: 2 }],
    outputItem: { name: "Scale-Studded Gloves", type: "gloves", description: "Durable gloves with fish scale protection" },
  },
  {
    slug: "rainbow-scale-circlet",
    name: "Rainbow Scale Circlet",
    professionSlug: "jeweler",
    description: "A stunning circlet made from rare rainbow-hued scales.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 250,
    craftingDays: 4,
    materials: [{ materialSlug: "fish-scales", quantity: 20 }, { materialSlug: "gems", quantity: 3 }, { materialSlug: "moonpetal", quantity: 1 }],
    outputItem: { name: "Rainbow Scale Circlet", type: "headwear", description: "+1 to Persuasion checks, shimmers in light", properties: { persuasionBonus: 1 } },
    criticalBonus: "Also grants water breathing for 1 hour per day",
  },
  {
    slug: "aquatic-scale-armor",
    name: "Aquatic Scale Armor",
    professionSlug: "leatherworker",
    description: "Light armor covered in overlapping fish scales for water resistance.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 120,
    craftingDays: 3,
    materials: [{ materialSlug: "fish-scales", quantity: 30 }, { materialSlug: "pelts", quantity: 5 }, { materialSlug: "fibers", quantity: 3 }],
    outputItem: { name: "Aquatic Scale Armor", type: "light armor", description: "AC 12 + Dex, advantage on swimming checks" },
  },
  // === RESINS RECIPES (Tinker, Carpenter, Glassblower) ===
  {
    slug: "resin-torch",
    name: "Long-Burning Resin Torch",
    professionSlug: "tinker",
    description: "A torch treated with tree resins that burns longer and brighter.",
    rarity: "common",
    baseDC: 10,
    baseGpValue: 15,
    craftingDays: 1,
    materials: [{ materialSlug: "resins", quantity: 2 }, { materialSlug: "logs", quantity: 1 }],
    outputItem: { name: "Resin Torch", type: "adventuring gear", description: "Burns for 2 hours instead of 1, brighter light" },
  },
  {
    slug: "waterproof-coating",
    name: "Waterproof Resin Coating",
    professionSlug: "tinker",
    description: "A resin mixture that waterproofs containers and equipment.",
    rarity: "common",
    baseDC: 11,
    baseGpValue: 25,
    craftingDays: 1,
    materials: [{ materialSlug: "resins", quantity: 3 }],
    outputItem: { name: "Waterproof Coating", type: "crafting material", description: "Enough coating for 5 items or one large container" },
  },
  {
    slug: "resin-varnished-staff",
    name: "Resin-Varnished Staff",
    professionSlug: "carpenter",
    description: "A quarterstaff with a durable resin finish.",
    rarity: "common",
    baseDC: 11,
    baseGpValue: 20,
    craftingDays: 1,
    materials: [{ materialSlug: "resins", quantity: 2 }, { materialSlug: "logs", quantity: 2 }],
    outputItem: { name: "Varnished Quarterstaff", type: "weapon", description: "A durable quarterstaff with a glossy finish" },
  },
  {
    slug: "resin-sealed-vial",
    name: "Resin-Sealed Vials",
    professionSlug: "glassblower",
    description: "Airtight vials sealed with tree resin for volatile substances.",
    rarity: "common",
    baseDC: 11,
    baseGpValue: 20,
    craftingDays: 1,
    materials: [{ materialSlug: "resins", quantity: 2 }, { materialSlug: "glass-sand", quantity: 2 }],
    outputItem: { name: "Sealed Vials (set of 5)", type: "container", description: "Airtight vials for storing potions or alchemical substances" },
  },
  {
    slug: "amber-resin-pendant",
    name: "Amber Resin Pendant",
    professionSlug: "glassblower",
    description: "A beautiful pendant of hardened resin with preserved inclusions.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 75,
    craftingDays: 2,
    materials: [{ materialSlug: "resins", quantity: 4 }, { materialSlug: "crystals", quantity: 1 }],
    outputItem: { name: "Amber Pendant", type: "jewelry", description: "A golden amber pendant with tiny preserved flowers" },
  },
  {
    slug: "resin-reinforced-bow",
    name: "Resin-Reinforced Bow",
    professionSlug: "carpenter",
    description: "A composite bow strengthened with tree resin lamination.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 100,
    craftingDays: 3,
    materials: [{ materialSlug: "resins", quantity: 4 }, { materialSlug: "logs", quantity: 3 }, { materialSlug: "fibers", quantity: 2 }],
    outputItem: { name: "Resin-Reinforced Bow", type: "weapon", description: "Shortbow with +5 ft range due to laminated construction" },
  },
  {
    slug: "preservation-jar",
    name: "Resin Preservation Jar",
    professionSlug: "glassblower",
    description: "A jar sealed with magical resins that preserves contents indefinitely.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 200,
    craftingDays: 4,
    materials: [{ materialSlug: "resins", quantity: 6 }, { materialSlug: "glass-sand", quantity: 4 }, { materialSlug: "fey-berries", quantity: 2 }],
    outputItem: { name: "Preservation Jar", type: "container", description: "Contents never spoil or decay while sealed", properties: { preventsDecay: true } },
    criticalBonus: "Jar is also unbreakable",
  },
  {
    slug: "living-wood-shield",
    name: "Living Wood Shield",
    professionSlug: "carpenter",
    description: "A shield crafted from resin-bonded living wood that regenerates damage.",
    rarity: "rare",
    baseDC: 17,
    baseGpValue: 350,
    craftingDays: 5,
    materials: [{ materialSlug: "resins", quantity: 8 }, { materialSlug: "heartwood", quantity: 2 }, { materialSlug: "moonpetal", quantity: 2 }],
    outputItem: { name: "Living Wood Shield", type: "shield", description: "Shield +2; regenerates 1 HP of damage to itself per hour", properties: { acBonus: 2, selfHealing: 1, requiresAttunement: true } },
    criticalBonus: "Shield can cast Barkskin once per day",
  },

  // ===== SELF-BOOST CRAFTING TOOLS (Each profession crafts tools that boost their own profession) =====
  {
    slug: "alchemist-precision-kit",
    name: "Alchemist's Precision Kit",
    professionSlug: "alchemist",
    description: "A set of calibrated tools that improve alchemical accuracy.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 300,
    craftingDays: 5,
    materials: [{ materialSlug: "crystals", quantity: 3 }, { materialSlug: "glass-sand", quantity: 4 }, { materialSlug: "moonpetal", quantity: 2 }],
    outputItem: { name: "Alchemist's Precision Kit", type: "crafting tool", description: "+2 bonus to Alchemist crafting checks", properties: { craftingBonus: 2, profession: "alchemist" } }
  },
  {
    slug: "brewers-perfect-barrel",
    name: "Brewer's Perfect Barrel",
    professionSlug: "brewer",
    description: "An enchanted barrel that optimizes fermentation.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 280,
    craftingDays: 5,
    materials: [{ materialSlug: "heartwood", quantity: 2 }, { materialSlug: "fey-berries", quantity: 4 }, { materialSlug: "honey", quantity: 3 }],
    outputItem: { name: "Perfect Fermentation Barrel", type: "crafting tool", description: "+2 bonus to Brewer crafting checks", properties: { craftingBonus: 2, profession: "brewer" } }
  },
  {
    slug: "master-chefs-knife",
    name: "Master Chef's Knife",
    professionSlug: "cook",
    description: "An expertly balanced knife that never dulls.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 300,
    craftingDays: 5,
    materials: [{ materialSlug: "iron-ore", quantity: 4 }, { materialSlug: "heartwood", quantity: 1 }, { materialSlug: "moonpetal", quantity: 1 }],
    outputItem: { name: "Master Chef's Knife", type: "crafting tool", description: "+2 bonus to Cook crafting checks", properties: { craftingBonus: 2, profession: "cook" } }
  },
  {
    slug: "smiths-masterwork-hammer",
    name: "Smith's Masterwork Hammer",
    professionSlug: "smith",
    description: "A perfectly weighted hammer that strikes true.",
    rarity: "rare",
    baseDC: 17,
    baseGpValue: 350,
    craftingDays: 6,
    materials: [{ materialSlug: "dragonfire-ore", quantity: 1 }, { materialSlug: "iron-ore", quantity: 5 }, { materialSlug: "lava-rocks", quantity: 3 }],
    outputItem: { name: "Masterwork Smith's Hammer", type: "crafting tool", description: "+2 bonus to Smith crafting checks", properties: { craftingBonus: 2, profession: "smith" } }
  },
  {
    slug: "jewelers-enchanted-loupe",
    name: "Jeweler's Enchanted Loupe",
    professionSlug: "jeweler",
    description: "A magnifying lens that reveals gem flaws and perfect cuts.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 320,
    craftingDays: 5,
    materials: [{ materialSlug: "prismatic-shards", quantity: 1 }, { materialSlug: "crystals", quantity: 3 }, { materialSlug: "gems", quantity: 2 }],
    outputItem: { name: "Enchanted Jeweler's Loupe", type: "crafting tool", description: "+2 bonus to Jeweler crafting checks", properties: { craftingBonus: 2, profession: "jeweler" } }
  },
  {
    slug: "leatherworkers-awl-set",
    name: "Leatherworker's Mastercraft Awls",
    professionSlug: "leatherworker",
    description: "A set of perfectly balanced awls and punches.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 280,
    craftingDays: 5,
    materials: [{ materialSlug: "king-pelt", quantity: 1 }, { materialSlug: "iron-ore", quantity: 3 }, { materialSlug: "bones", quantity: 4 }],
    outputItem: { name: "Mastercraft Awl Set", type: "crafting tool", description: "+2 bonus to Leatherworker crafting checks", properties: { craftingBonus: 2, profession: "leatherworker" } }
  },
  {
    slug: "weavers-golden-needles",
    name: "Weaver's Golden Needles",
    professionSlug: "weaver",
    description: "Enchanted needles that never snag or break.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 300,
    craftingDays: 5,
    materials: [{ materialSlug: "spider-silk", quantity: 5 }, { materialSlug: "enchanted-vines", quantity: 2 }, { materialSlug: "gems", quantity: 1 }],
    outputItem: { name: "Golden Weaving Needles", type: "crafting tool", description: "+2 bonus to Weaver crafting checks", properties: { craftingBonus: 2, profession: "weaver" } }
  },
  {
    slug: "potters-enchanted-wheel",
    name: "Potter's Enchanted Wheel",
    professionSlug: "potter",
    description: "A wheel that spins at the perfect speed for any clay.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 280,
    craftingDays: 5,
    materials: [{ materialSlug: "volcanic-ash", quantity: 4 }, { materialSlug: "clay", quantity: 8 }, { materialSlug: "moonpetal", quantity: 1 }],
    outputItem: { name: "Enchanted Potter's Wheel", type: "crafting tool", description: "+2 bonus to Potter crafting checks", properties: { craftingBonus: 2, profession: "potter" } }
  },
  {
    slug: "woodcarvers-spirit-chisels",
    name: "Woodcarver's Spirit Chisels",
    professionSlug: "woodcarver",
    description: "Chisels imbued with the spirit of ancient trees.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 300,
    craftingDays: 5,
    materials: [{ materialSlug: "ancient-wood", quantity: 1 }, { materialSlug: "heartwood", quantity: 2 }, { materialSlug: "iron-ore", quantity: 3 }],
    outputItem: { name: "Spirit Wood Chisels", type: "crafting tool", description: "+2 bonus to Woodcarver crafting checks", properties: { craftingBonus: 2, profession: "woodcarver" } }
  },
  {
    slug: "tinkers-precision-gears",
    name: "Tinker's Precision Gear Set",
    professionSlug: "tinker",
    description: "A set of perfectly machined reference gears.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 300,
    craftingDays: 5,
    materials: [{ materialSlug: "scraps", quantity: 8 }, { materialSlug: "sunken-relics", quantity: 1 }, { materialSlug: "gems", quantity: 1 }],
    outputItem: { name: "Precision Gear Set", type: "crafting tool", description: "+2 bonus to Tinker crafting checks", properties: { craftingBonus: 2, profession: "tinker" } }
  },
  {
    slug: "herbalists-identification-guide",
    name: "Herbalist's Living Guidebook",
    professionSlug: "herbalist",
    description: "A magical book that identifies herbs and their properties.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 280,
    craftingDays: 5,
    materials: [{ materialSlug: "moonpetal", quantity: 3 }, { materialSlug: "herbs", quantity: 10 }, { materialSlug: "reeds", quantity: 5 }],
    outputItem: { name: "Living Herbalist's Guide", type: "crafting tool", description: "+2 bonus to Herbalist crafting checks", properties: { craftingBonus: 2, profession: "herbalist" } }
  },
  {
    slug: "glassblowers-eternal-flame",
    name: "Glassblower's Eternal Flame",
    professionSlug: "glassblower",
    description: "A magical flame that burns at perfect temperature.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 300,
    craftingDays: 5,
    materials: [{ materialSlug: "prismatic-shards", quantity: 1 }, { materialSlug: "glass-sand", quantity: 6 }, { materialSlug: "glow-berries", quantity: 3 }],
    outputItem: { name: "Eternal Glassblower's Flame", type: "crafting tool", description: "+2 bonus to Glassblower crafting checks", properties: { craftingBonus: 2, profession: "glassblower" } }
  },
  {
    slug: "cobblers-enchanted-last",
    name: "Cobbler's Enchanted Last",
    professionSlug: "cobbler",
    description: "A shoe form that shapes leather perfectly.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 280,
    craftingDays: 5,
    materials: [{ materialSlug: "pelts", quantity: 6 }, { materialSlug: "heartwood", quantity: 2 }, { materialSlug: "moonpetal", quantity: 1 }],
    outputItem: { name: "Enchanted Cobbler's Last", type: "crafting tool", description: "+2 bonus to Cobbler crafting checks", properties: { craftingBonus: 2, profession: "cobbler" } }
  },
  {
    slug: "carpenters-spirit-level",
    name: "Carpenter's Spirit Level",
    professionSlug: "carpenter",
    description: "A level that always finds true horizontal.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 280,
    craftingDays: 5,
    materials: [{ materialSlug: "heartwood", quantity: 3 }, { materialSlug: "crystals", quantity: 2 }, { materialSlug: "aquatic-herbs", quantity: 2 }],
    outputItem: { name: "Spirit Level", type: "crafting tool", description: "+2 bonus to Carpenter crafting checks", properties: { craftingBonus: 2, profession: "carpenter" } }
  },
  {
    slug: "calligraphers-enchanted-quill",
    name: "Calligrapher's Enchanted Quill",
    professionSlug: "calligrapher",
    description: "A quill that never blots and writes perfectly.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 300,
    craftingDays: 5,
    materials: [{ materialSlug: "reeds", quantity: 5 }, { materialSlug: "pigments", quantity: 6 }, { materialSlug: "moonpetal", quantity: 2 }],
    outputItem: { name: "Enchanted Quill", type: "crafting tool", description: "+2 bonus to Calligrapher crafting checks", properties: { craftingBonus: 2, profession: "calligrapher" } }
  },
  {
    slug: "cartographers-enchanted-compass",
    name: "Cartographer's True Compass",
    professionSlug: "cartographer",
    description: "A compass that always points true north.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 300,
    craftingDays: 5,
    materials: [{ materialSlug: "reeds", quantity: 4 }, { materialSlug: "iron-ore", quantity: 3 }, { materialSlug: "prismatic-shards", quantity: 1 }],
    outputItem: { name: "True Compass", type: "crafting tool", description: "+2 bonus to Cartographer crafting checks", properties: { craftingBonus: 2, profession: "cartographer" } }
  },
  {
    slug: "painters-enchanted-palette",
    name: "Painter's Enchanted Palette",
    professionSlug: "painter",
    description: "A palette where colors never dry or mix improperly.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 280,
    craftingDays: 5,
    materials: [{ materialSlug: "dye-plants", quantity: 5 }, { materialSlug: "pigments", quantity: 6 }, { materialSlug: "heartwood", quantity: 1 }],
    outputItem: { name: "Enchanted Palette", type: "crafting tool", description: "+2 bonus to Painter crafting checks", properties: { craftingBonus: 2, profession: "painter" } }
  },
  {
    slug: "masons-perfect-trowel",
    name: "Mason's Perfect Trowel",
    professionSlug: "mason",
    description: "A trowel that spreads mortar flawlessly.",
    rarity: "rare",
    baseDC: 16,
    baseGpValue: 280,
    craftingDays: 5,
    materials: [{ materialSlug: "stone", quantity: 8 }, { materialSlug: "iron-ore", quantity: 4 }, { materialSlug: "lava-rocks", quantity: 2 }],
    outputItem: { name: "Perfect Trowel", type: "crafting tool", description: "+2 bonus to Mason crafting checks", properties: { craftingBonus: 2, profession: "mason" } }
  },

  // ===== CROSS-PROFESSION SYNERGY RECIPES (Each profession makes items that boost other professions) =====
  {
    slug: "alchemist-flux-powder",
    name: "Alchemist's Flux Powder",
    professionSlug: "alchemist",
    description: "A powder that helps metals bind perfectly.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 100,
    craftingDays: 3,
    materials: [{ materialSlug: "volcanic-ash", quantity: 3 }, { materialSlug: "crystals", quantity: 2 }],
    outputItem: { name: "Flux Powder", type: "crafting material", description: "+1 bonus to Smith crafting checks (consumable, 5 uses)", properties: { craftingBonus: 1, profession: "smith", uses: 5 } }
  },
  {
    slug: "brewer-yeast-culture",
    name: "Brewer's Special Yeast Culture",
    professionSlug: "brewer",
    description: "A yeast culture that enhances alchemical fermentation.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 90,
    craftingDays: 3,
    materials: [{ materialSlug: "fey-berries", quantity: 3 }, { materialSlug: "honey", quantity: 2 }],
    outputItem: { name: "Special Yeast Culture", type: "crafting material", description: "+1 bonus to Alchemist crafting checks (consumable, 5 uses)", properties: { craftingBonus: 1, profession: "alchemist", uses: 5 } }
  },
  {
    slug: "cook-seasoning-blend",
    name: "Cook's Preservation Seasoning",
    professionSlug: "cook",
    description: "A blend that helps preserve herbal preparations.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 80,
    craftingDays: 2,
    materials: [{ materialSlug: "herbs", quantity: 5 }, { materialSlug: "honey", quantity: 2 }],
    outputItem: { name: "Preservation Seasoning", type: "crafting material", description: "+1 bonus to Herbalist crafting checks (consumable, 5 uses)", properties: { craftingBonus: 1, profession: "herbalist", uses: 5 } }
  },
  {
    slug: "smith-jewelers-setting-tools",
    name: "Smith's Jeweler Setting Tools",
    professionSlug: "smith",
    description: "Precision metal tools for setting gems.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 100,
    craftingDays: 3,
    materials: [{ materialSlug: "iron-ore", quantity: 4 }, { materialSlug: "metal-ore", quantity: 2 }],
    outputItem: { name: "Jeweler Setting Tools", type: "crafting tool", description: "+1 bonus to Jeweler crafting checks (permanent)", properties: { craftingBonus: 1, profession: "jeweler" } }
  },
  {
    slug: "jeweler-glass-cutting-gems",
    name: "Jeweler's Glass-Cutting Gems",
    professionSlug: "jeweler",
    description: "Small gems perfect for scoring glass.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 80,
    craftingDays: 2,
    materials: [{ materialSlug: "gems", quantity: 3 }, { materialSlug: "crystals", quantity: 2 }],
    outputItem: { name: "Glass-Cutting Gems", type: "crafting material", description: "+1 bonus to Glassblower crafting checks (consumable, 5 uses)", properties: { craftingBonus: 1, profession: "glassblower", uses: 5 } }
  },
  {
    slug: "leatherworker-binding-strips",
    name: "Leatherworker's Book Binding Strips",
    professionSlug: "leatherworker",
    description: "Supple leather strips for binding books.",
    rarity: "uncommon",
    baseDC: 12,
    baseGpValue: 60,
    craftingDays: 2,
    materials: [{ materialSlug: "pelts", quantity: 4 }],
    outputItem: { name: "Binding Strips", type: "crafting material", description: "+1 bonus to Calligrapher crafting checks (consumable, 5 uses)", properties: { craftingBonus: 1, profession: "calligrapher", uses: 5 } }
  },
  {
    slug: "weaver-cushioning-pads",
    name: "Weaver's Cushioning Pads",
    professionSlug: "weaver",
    description: "Soft pads that make cobbler work more comfortable.",
    rarity: "uncommon",
    baseDC: 12,
    baseGpValue: 60,
    craftingDays: 2,
    materials: [{ materialSlug: "fibers", quantity: 5 }, { materialSlug: "spider-silk", quantity: 2 }],
    outputItem: { name: "Cushioning Pads", type: "crafting material", description: "+1 bonus to Cobbler crafting checks (consumable, 5 uses)", properties: { craftingBonus: 1, profession: "cobbler", uses: 5 } }
  },
  {
    slug: "potter-grinding-stones",
    name: "Potter's Grinding Stones",
    professionSlug: "potter",
    description: "Ceramic stones for sharpening tools.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 70,
    craftingDays: 2,
    materials: [{ materialSlug: "clay", quantity: 5 }, { materialSlug: "volcanic-ash", quantity: 2 }],
    outputItem: { name: "Ceramic Grinding Stones", type: "crafting tool", description: "+1 bonus to Woodcarver crafting checks (permanent)", properties: { craftingBonus: 1, profession: "woodcarver" } }
  },
  {
    slug: "woodcarver-loom-parts",
    name: "Woodcarver's Loom Components",
    professionSlug: "woodcarver",
    description: "Precision wooden parts for weaving looms.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 75,
    craftingDays: 2,
    materials: [{ materialSlug: "heartwood", quantity: 2 }, { materialSlug: "logs", quantity: 3 }],
    outputItem: { name: "Loom Components", type: "crafting tool", description: "+1 bonus to Weaver crafting checks (permanent)", properties: { craftingBonus: 1, profession: "weaver" } }
  },
  {
    slug: "tinker-measuring-calipers",
    name: "Tinker's Precision Calipers",
    professionSlug: "tinker",
    description: "Precision measuring tools for craftsmen.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 90,
    craftingDays: 3,
    materials: [{ materialSlug: "scraps", quantity: 5 }, { materialSlug: "iron-ore", quantity: 2 }],
    outputItem: { name: "Precision Calipers", type: "crafting tool", description: "+1 bonus to Carpenter crafting checks (permanent)", properties: { craftingBonus: 1, profession: "carpenter" } }
  },
  {
    slug: "herbalist-drying-herbs",
    name: "Herbalist's Drying Herbs",
    professionSlug: "herbalist",
    description: "Special herbs that aid in pigment preservation.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 70,
    craftingDays: 2,
    materials: [{ materialSlug: "herbs", quantity: 6 }, { materialSlug: "dye-plants", quantity: 2 }],
    outputItem: { name: "Pigment Preservation Herbs", type: "crafting material", description: "+1 bonus to Painter crafting checks (consumable, 5 uses)", properties: { craftingBonus: 1, profession: "painter", uses: 5 } }
  },
  {
    slug: "glassblower-kiln-lining",
    name: "Glassblower's Kiln Lining",
    professionSlug: "glassblower",
    description: "Heat-resistant glass lining for kilns.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 90,
    craftingDays: 3,
    materials: [{ materialSlug: "glass-sand", quantity: 6 }, { materialSlug: "volcanic-ash", quantity: 3 }],
    outputItem: { name: "Glass Kiln Lining", type: "crafting tool", description: "+1 bonus to Potter crafting checks (permanent)", properties: { craftingBonus: 1, profession: "potter" } }
  },
  {
    slug: "cobbler-travel-kit",
    name: "Cobbler's Travel Kit",
    professionSlug: "cobbler",
    description: "A portable kit for field repairs on expeditions.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 80,
    craftingDays: 2,
    materials: [{ materialSlug: "pelts", quantity: 4 }, { materialSlug: "fibers", quantity: 3 }],
    outputItem: { name: "Travel Repair Kit", type: "crafting tool", description: "+1 bonus to Cartographer crafting checks (permanent)", properties: { craftingBonus: 1, profession: "cartographer" } }
  },
  {
    slug: "carpenter-mold-frames",
    name: "Carpenter's Mold Frames",
    professionSlug: "carpenter",
    description: "Wooden frames for casting molds.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 70,
    craftingDays: 2,
    materials: [{ materialSlug: "logs", quantity: 5 }, { materialSlug: "heartwood", quantity: 1 }],
    outputItem: { name: "Mold Frames", type: "crafting tool", description: "+1 bonus to Mason crafting checks (permanent)", properties: { craftingBonus: 1, profession: "mason" } }
  },
  {
    slug: "calligrapher-recipe-book",
    name: "Calligrapher's Recipe Compendium",
    professionSlug: "calligrapher",
    description: "A beautifully written book of cooking recipes.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 100,
    craftingDays: 3,
    materials: [{ materialSlug: "reeds", quantity: 5 }, { materialSlug: "pigments", quantity: 4 }, { materialSlug: "pelts", quantity: 2 }],
    outputItem: { name: "Recipe Compendium", type: "crafting tool", description: "+1 bonus to Cook crafting checks (permanent)", properties: { craftingBonus: 1, profession: "cook" } }
  },
  {
    slug: "cartographer-material-map",
    name: "Cartographer's Material Survey",
    professionSlug: "cartographer",
    description: "A detailed map of brewing ingredient locations.",
    rarity: "uncommon",
    baseDC: 14,
    baseGpValue: 90,
    craftingDays: 3,
    materials: [{ materialSlug: "reeds", quantity: 4 }, { materialSlug: "dyes", quantity: 3 }],
    outputItem: { name: "Ingredient Survey Map", type: "crafting tool", description: "+1 bonus to Brewer crafting checks (permanent)", properties: { craftingBonus: 1, profession: "brewer" } }
  },
  {
    slug: "painter-tool-coating",
    name: "Painter's Protective Coating",
    professionSlug: "painter",
    description: "A coating that protects metal from rust.",
    rarity: "uncommon",
    baseDC: 13,
    baseGpValue: 80,
    craftingDays: 2,
    materials: [{ materialSlug: "pigments", quantity: 5 }, { materialSlug: "dye-plants", quantity: 3 }],
    outputItem: { name: "Rust-Proof Coating", type: "crafting material", description: "+1 bonus to Tinker crafting checks (consumable, 5 uses)", properties: { craftingBonus: 1, profession: "tinker", uses: 5 } }
  },
  {
    slug: "mason-tanning-stones",
    name: "Mason's Tanning Stones",
    professionSlug: "mason",
    description: "Smooth stones perfect for working leather.",
    rarity: "uncommon",
    baseDC: 12,
    baseGpValue: 60,
    craftingDays: 2,
    materials: [{ materialSlug: "stone", quantity: 6 }, { materialSlug: "lava-rocks", quantity: 2 }],
    outputItem: { name: "Tanning Stones", type: "crafting tool", description: "+1 bonus to Leatherworker crafting checks (permanent)", properties: { craftingBonus: 1, profession: "leatherworker" } }
  },
];

export function getRecipesForProfession(professionSlug: string): CraftingRecipe[] {
  return CRAFTING_RECIPES.filter(r => r.professionSlug === professionSlug);
}

export function getRecipeBySlug(slug: string): CraftingRecipe | undefined {
  return CRAFTING_RECIPES.find(r => r.slug === slug);
}

// Crafted Item Name Generation System
export interface CraftedItemNameParts {
  prefix?: string;   // Quality modifier (e.g., "Fine", "Masterwork")
  adjective?: string; // Material or style (e.g., "Oaken", "Crystal-bound")
  baseName: string;  // The core item name
  suffix?: string;   // Enchantment or special property (e.g., "of the Meadow")
}

const QUALITY_PREFIXES: Record<string, string[]> = {
  common: ["Simple", "Basic", "Plain", "Humble", "Rustic"],
  uncommon: ["Fine", "Quality", "Sturdy", "Well-Made", "Polished"],
  rare: ["Superior", "Exceptional", "Elegant", "Pristine", "Refined"],
  epic: ["Masterwork", "Exquisite", "Magnificent", "Perfect", "Flawless"],
  legendary: ["Legendary", "Mythic", "Wondrous", "Celestial", "Divine"]
};

const CRITICAL_SUCCESS_ADJECTIVES = [
  "Blessed", "Enchanted", "Gleaming", "Radiant", "Mystical",
  "Glowing", "Shimmering", "Ethereal", "Arcane", "Hallowed"
];

const MATERIAL_ADJECTIVES: Record<string, string[]> = {
  berries: ["Berry-Stained", "Crimson", "Sweetened", "Fruited"],
  pelts: ["Fur-Lined", "Soft", "Plush", "Downy"],
  herbs: ["Herbal", "Aromatic", "Fragrant", "Botanical"],
  honey: ["Honeyed", "Sweet", "Golden", "Amber"],
  crystals: ["Crystal-Bound", "Prismatic", "Faceted", "Sparkling"],
  wood: ["Oaken", "Wooden", "Timber", "Carved"],
  ore: ["Iron-Forged", "Steel", "Metallic", "Hammered"],
  clay: ["Earthen", "Terracotta", "Molded", "Shaped"],
  gems: ["Gem-Studded", "Jeweled", "Bejeweled", "Glistening"],
  silk: ["Silken", "Woven", "Gossamer", "Lustrous"],
  fiber: ["Threaded", "Braided", "Spun", "Woven"],
  sand: ["Glass", "Crystalline", "Clear", "Vitreous"],
  bones: ["Bone", "Skeletal", "Reinforced", "Hardened"],
  dyes: ["Colored", "Tinted", "Vibrant", "Dyed"]
};

const REGION_SUFFIXES: Record<string, string[]> = {
  "berry-meadows": ["of the Meadow", "of Spring Bloom", "of Sweet Fields", "of the Harvest"],
  "bunny-warrens": ["of the Warren", "of Soft Burrows", "of the Den", "of Quick Paws"],
  "timber-thickets": ["of the Thicket", "of Deep Woods", "of Ancient Bark", "of the Grove"],
  "crystal-caves": ["of the Cavern", "of Hidden Depths", "of Prismatic Light", "of the Deep"],
  "pottery-pits": ["of the Kiln", "of Red Earth", "of the Clay Beds", "of the Forge"],
  "forge-foothills": ["of the Forge", "of Burning Stone", "of the Anvil", "of Ember Hills"],
  "weavers-weald": ["of the Weald", "of Silken Threads", "of the Loom", "of Spider's Craft"],
  "tinkers-tarns": ["of the Tarn", "of Misty Waters", "of Sunken Relics", "of the Deep Pool"]
};

const PROFESSION_SUFFIXES: Record<string, string[]> = {
  alchemist: ["Brew", "Elixir", "Tincture", "Concoction"],
  brewer: ["Ale", "Mead", "Draft", "Vintage"],
  cook: ["Dish", "Feast", "Meal", "Delight"],
  smith: ["Blade", "Guard", "Shield", "Armor"],
  jeweler: ["Crown", "Gem", "Trinket", "Bauble"],
  leatherworker: ["Hide", "Wrap", "Guard", "Cover"],
  weaver: ["Weave", "Cloth", "Garment", "Wrap"],
  potter: ["Vessel", "Urn", "Container", "Form"],
  woodcarver: ["Carving", "Sculpture", "Figure", "Craft"],
  tinker: ["Device", "Gadget", "Contraption", "Mechanism"]
};

export interface GeneratedItemName {
  fullName: string;
  parts: CraftedItemNameParts;
  displayDescription: string;
}

export function generateCraftedItemName(
  baseName: string,
  options: {
    rarity: string;
    professionSlug: string;
    primaryMaterial?: string;
    regionSlug?: string;
    isCriticalSuccess?: boolean;
    crafterName?: string;
    rankLabel?: string;
  }
): GeneratedItemName {
  const parts: CraftedItemNameParts = { baseName };
  
  // Add quality prefix based on rarity
  const prefixes = QUALITY_PREFIXES[options.rarity] || QUALITY_PREFIXES.common;
  parts.prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  
  // Add material adjective if primary material is provided
  if (options.primaryMaterial) {
    const adjectives = MATERIAL_ADJECTIVES[options.primaryMaterial];
    if (adjectives) {
      parts.adjective = adjectives[Math.floor(Math.random() * adjectives.length)];
    }
  }
  
  // Add critical success adjective
  if (options.isCriticalSuccess) {
    parts.adjective = CRITICAL_SUCCESS_ADJECTIVES[Math.floor(Math.random() * CRITICAL_SUCCESS_ADJECTIVES.length)];
  }
  
  // Add region suffix for higher rarity items
  if (options.regionSlug && (options.rarity === 'rare' || options.rarity === 'epic' || options.rarity === 'legendary')) {
    const suffixes = REGION_SUFFIXES[options.regionSlug];
    if (suffixes) {
      parts.suffix = suffixes[Math.floor(Math.random() * suffixes.length)];
    }
  }
  
  // Build full name
  let fullName = "";
  if (parts.prefix) fullName += parts.prefix + " ";
  if (parts.adjective) fullName += parts.adjective + " ";
  fullName += parts.baseName;
  if (parts.suffix) fullName += " " + parts.suffix;
  
  // Build description
  let displayDescription = `A ${options.rarity} quality ${baseName.toLowerCase()}`;
  if (options.crafterName) {
    displayDescription += `. Crafted by: ${options.crafterName}`;
    if (options.rankLabel && options.rankLabel !== 'Novice') {
      displayDescription += ` (${options.rankLabel})`;
    }
  }
  
  return {
    fullName,
    parts,
    displayDescription
  };
}

// Generate a random unique identifier suffix for truly unique names
export function generateUniqueItemId(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < 4; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}
