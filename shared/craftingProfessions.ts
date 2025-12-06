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

export const PROFESSION_RANKS = [
  { rank: "novice", minXp: 0, label: "Novice", bonus: 0 },
  { rank: "apprentice", minXp: 100, label: "Apprentice", bonus: 1 },
  { rank: "journeyman", minXp: 500, label: "Journeyman", bonus: 2 },
  { rank: "expert", minXp: 1500, label: "Expert", bonus: 3 },
  { rank: "master", minXp: 5000, label: "Master", bonus: 4 },
  { rank: "legendary", minXp: 15000, label: "Legendary", bonus: 5 },
];

export function getProfessionBySlug(slug: string): CraftingProfessionData | undefined {
  return CRAFTING_PROFESSIONS.find(p => p.slug === slug);
}

export function getRankForXp(xp: number): typeof PROFESSION_RANKS[0] {
  for (let i = PROFESSION_RANKS.length - 1; i >= 0; i--) {
    if (xp >= PROFESSION_RANKS[i].minXp) {
      return PROFESSION_RANKS[i];
    }
  }
  return PROFESSION_RANKS[0];
}

export function getAbilityModifier(abilityScore: number): number {
  return Math.floor((abilityScore - 10) / 2);
}
