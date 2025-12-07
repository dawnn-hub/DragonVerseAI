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
  rarity: 'common' | 'uncommon' | 'rare' | 'epic';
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
    minXp: 100, 
    label: "Apprentice", 
    bonus: 1, 
    critSuccessBonus: 1, 
    dcReduction: 1,
    recipeUnlocks: ["common", "uncommon"],
    perks: ["+1 to crafting rolls", "Unlock uncommon recipes", "+1 to crit success chance"]
  },
  { 
    rank: "journeyman", 
    minXp: 500, 
    label: "Journeyman", 
    bonus: 2, 
    critSuccessBonus: 2, 
    dcReduction: 2,
    recipeUnlocks: ["common", "uncommon", "rare"],
    perks: ["+2 to crafting rolls", "Unlock rare recipes", "DC -2 for common recipes"]
  },
  { 
    rank: "expert", 
    minXp: 1500, 
    label: "Expert", 
    bonus: 3, 
    critSuccessBonus: 3, 
    dcReduction: 3,
    recipeUnlocks: ["common", "uncommon", "rare"],
    perks: ["+3 to crafting rolls", "Critical success bonus: Enhanced quality", "DC -3 for uncommon recipes"]
  },
  { 
    rank: "master", 
    minXp: 5000, 
    label: "Master", 
    bonus: 4, 
    critSuccessBonus: 4, 
    dcReduction: 4,
    recipeUnlocks: ["common", "uncommon", "rare", "epic"],
    perks: ["+4 to crafting rolls", "Unlock epic recipes", "Can add signatures to crafted items"]
  },
  { 
    rank: "legendary", 
    minXp: 15000, 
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
    baseGpValue: 40,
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
    baseGpValue: 100,
    craftingDays: 5,
    materials: [{ materialSlug: "fey-berries", quantity: 4 }, { materialSlug: "honey", quantity: 2 }],
    outputItem: { name: "Fey Wine", type: "consumable", description: "Grants advantage on CHA saves for 1 hour" }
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
    baseGpValue: 30,
    craftingDays: 1,
    materials: [{ materialSlug: "mushrooms", quantity: 3 }, { materialSlug: "herbs", quantity: 2 }],
    outputItem: { name: "Hearty Stew", type: "consumable", description: "+2 HP on next long rest", properties: { restBonus: 2 } }
  },
  // Leatherworker Recipes
  {
    slug: "leather-armor",
    name: "Leather Armor",
    professionSlug: "leatherworker",
    description: "Light armor made from treated pelts.",
    rarity: "common",
    baseDC: 12,
    baseGpValue: 45,
    craftingDays: 3,
    materials: [{ materialSlug: "pelts", quantity: 5 }],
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
    baseGpValue: 35,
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
    baseGpValue: 40,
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
    baseGpValue: 45,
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
    baseGpValue: 40,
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
    outputItem: { name: "Boots of Elvenkind", type: "gear", description: "Advantage on Stealth checks to move silently" }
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
    baseGpValue: 400,
    craftingDays: 8,
    materials: [{ materialSlug: "pelts", quantity: 8 }, { materialSlug: "moonpetal", quantity: 5 }, { materialSlug: "sparkdust", quantity: 4 }],
    outputItem: { name: "Gloves of Thievery", type: "gear", description: "+5 to Sleight of Hand checks, invisible while worn" }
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
    baseGpValue: 35,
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
    baseGpValue: 35,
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
    slug: "leather-boots",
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
    baseGpValue: 45,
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
    baseGpValue: 40,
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
    baseGpValue: 35,
    craftingDays: 3,
    materials: [{ materialSlug: "iron-ore", quantity: 2 }, { materialSlug: "gems", quantity: 1 }],
    outputItem: { name: "Clockwork Toy", type: "trinket", description: "A charming mechanical toy" }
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
