export interface QuestObjective {
  type: 'gather' | 'hunt' | 'explore' | 'craft' | 'trade' | 'deliver' | 'defend' | 'find';
  target: string;
  quantity: number;
  description: string;
  regionSlug?: string;
  materialSlug?: string;
}

export interface QuestReward {
  type: 'gold' | 'item' | 'material' | 'discount' | 'reputation' | 'recipe' | 'tool' | 'professionXp';
  value: number | string;
  description: string;
}

export interface QuestTemplateData {
  slug: string;
  title: string;
  questType: 'gather' | 'hunt' | 'explore' | 'craft' | 'trade' | 'defend' | 'deliver' | 'secret' | 'boss';
  giverName: string;
  synopsis: string;
  regionSlug?: string;
  objectives: QuestObjective[];
  rewards: QuestReward[];
  levelMin: number;
  levelMax: number;
  repeatable: boolean;
  cooldownMinutes: number;
}

export const QUEST_GIVERS = [
  { name: "Grink the Haggler", role: "Merchant", description: "The shrewd goblin vendor" },
  { name: "Camp Cook", role: "NPC", description: "The halfling cook at Berry Burrows" },
  { name: "Halfling Farmer", role: "NPC", description: "A cheerful farmer from the meadows" },
  { name: "Gnome Tinker", role: "NPC", description: "An eccentric gnome inventor" },
  { name: "Bunny Elder", role: "NPC", description: "An ancient, wise giant bunny" },
  { name: "Treant Guardian", role: "NPC", description: "A protective tree spirit" },
  { name: "Fey Spirit", role: "NPC", description: "A mischievous fey creature" },
  { name: "Regional Scout", role: "NPC", description: "A ranger who patrols the zone" },
  { name: "Kobold Informant", role: "NPC", description: "A sneaky kobold with information" },
];

export const QUEST_TEMPLATES: QuestTemplateData[] = [
  {
    slug: "berry-stew-boost",
    title: "Berry Stew Boost",
    questType: "gather",
    giverName: "Camp Cook",
    synopsis: "The cook needs fresh berries for a special stew that will boost the camp's morale.",
    regionSlug: "berry-meadows",
    objectives: [{ type: "gather", target: "berries", quantity: 20, description: "Gather 20 Berries from Berry Meadows" }],
    rewards: [
      { type: "gold", value: 25, description: "25 gold pieces" },
      { type: "item", value: "cook-buff", description: "+1 to Cooking checks for 1 week" },
      { type: "professionXp", value: 25, description: "+25 Profession XP (choose profession)" }
    ],
    levelMin: 1,
    levelMax: 5,
    repeatable: true,
    cooldownMinutes: 1440,
  },
  {
    slug: "pelt-haul",
    title: "Pelt Haul",
    questType: "trade",
    giverName: "Grink the Haggler",
    synopsis: "Grink needs bunny pelts for a special order. Sell him 10 pelts for a discount.",
    objectives: [{ type: "trade", target: "pelts", quantity: 10, description: "Sell 10 Bunny Pelts to Grink" }],
    rewards: [
      { type: "discount", value: 20, description: "20% discount on next purchase" },
      { type: "professionXp", value: 30, description: "+30 Profession XP (choose profession)" }
    ],
    levelMin: 1,
    levelMax: 10,
    repeatable: true,
    cooldownMinutes: 720,
  },
  {
    slug: "crystal-heist",
    title: "Crystal Heist",
    questType: "gather",
    giverName: "Gnome Tinker",
    synopsis: "The tinker needs crystals for a new invention. But beware—the caves are guarded!",
    regionSlug: "crystal-caves",
    objectives: [{ type: "gather", target: "crystals", quantity: 15, description: "Mine 15 Crystal Shards from Crystal Caves" }],
    rewards: [
      { type: "tool", value: "rare-tool", description: "Rare Jeweler Tool (+1 to checks)" },
      { type: "professionXp", value: 50, description: "+50 Profession XP (choose profession)" }
    ],
    levelMin: 3,
    levelMax: 10,
    repeatable: true,
    cooldownMinutes: 2880,
  },
  {
    slug: "bunny-king-hunt",
    title: "The Bunny King",
    questType: "boss",
    giverName: "Bunny Elder",
    synopsis: "A corrupted Bunny King threatens the warrens. Defeat it to restore peace.",
    regionSlug: "bunny-warrens",
    objectives: [{ type: "hunt", target: "bunny-king", quantity: 1, description: "Defeat the Bunny King in the Warrens" }],
    rewards: [
      { type: "material", value: "king-pelt", description: "King Bunny Pelt (Epic material)" },
      { type: "gold", value: 100, description: "100 gold pieces" },
      { type: "professionXp", value: 100, description: "+100 Profession XP (choose profession)" }
    ],
    levelMin: 5,
    levelMax: 15,
    repeatable: true,
    cooldownMinutes: 10080,
  },
  {
    slug: "explore-thickets",
    title: "Map the Thickets",
    questType: "explore",
    giverName: "Regional Scout",
    synopsis: "The scout needs updated maps of the Timber Thickets region.",
    regionSlug: "timber-thickets",
    objectives: [{ type: "explore", target: "hexes", quantity: 5, description: "Explore 5 hexes in Timber Thickets", regionSlug: "timber-thickets" }],
    rewards: [
      { type: "gold", value: 50, description: "50 gold pieces" },
      { type: "reputation", value: 10, description: "+10 Camp Reputation" },
      { type: "professionXp", value: 35, description: "+35 Profession XP (choose profession)" }
    ],
    levelMin: 2,
    levelMax: 8,
    repeatable: true,
    cooldownMinutes: 1440,
  },
  {
    slug: "forge-fury",
    title: "Forge Fury",
    questType: "gather",
    giverName: "Gnome Tinker",
    synopsis: "The forge needs fuel! Gather coal and ore from the Foothills.",
    regionSlug: "forge-foothills",
    objectives: [
      { type: "gather", target: "coal", quantity: 10, description: "Gather 10 Smithing Coal" },
      { type: "gather", target: "iron-ore", quantity: 5, description: "Gather 5 Iron Ore" },
    ],
    rewards: [
      { type: "gold", value: 75, description: "75 gold pieces" },
      { type: "professionXp", value: 45, description: "+45 Profession XP (choose profession)" }
    ],
    levelMin: 4,
    levelMax: 12,
    repeatable: true,
    cooldownMinutes: 1440,
  },
  {
    slug: "secret-cache-meadows",
    title: "Hidden Treasure",
    questType: "secret",
    giverName: "Fey Spirit",
    synopsis: "A fey spirit whispers of a hidden cache in the meadows. Find it!",
    regionSlug: "berry-meadows",
    objectives: [{ type: "find", target: "secret-cache", quantity: 1, description: "Find the hidden cache in Berry Meadows (Investigation DC 16)" }],
    rewards: [
      { type: "material", value: "rare-bundle", description: "Rare material bundle" },
      { type: "professionXp", value: 75, description: "+75 Profession XP (choose profession)" }
    ],
    levelMin: 3,
    levelMax: 10,
    repeatable: true,
    cooldownMinutes: 4320,
  },
  {
    slug: "defend-camp-goblins",
    title: "Goblin Raid!",
    questType: "defend",
    giverName: "Regional Scout",
    synopsis: "Goblins are attacking the camp! Help defend it!",
    objectives: [{ type: "hunt", target: "goblins", quantity: 5, description: "Defeat 5 goblin raiders" }],
    rewards: [
      { type: "gold", value: 100, description: "100 gold pieces" },
      { type: "reputation", value: 25, description: "+25 Camp Reputation" },
      { type: "professionXp", value: 60, description: "+60 Profession XP (choose profession)" }
    ],
    levelMin: 3,
    levelMax: 10,
    repeatable: true,
    cooldownMinutes: 2880,
  },
  {
    slug: "deliver-pigments",
    title: "Colorful Delivery",
    questType: "deliver",
    giverName: "Treant Guardian",
    synopsis: "The treant needs pigments delivered from the Pottery Pits.",
    regionSlug: "pottery-pits",
    objectives: [
      { type: "gather", target: "pigments", quantity: 10, description: "Gather 10 Mineral Pigments" },
      { type: "deliver", target: "treant-guardian", quantity: 1, description: "Deliver to Treant Guardian" },
    ],
    rewards: [
      { type: "item", value: "buff", description: "Temporary nature buff" },
      { type: "professionXp", value: 40, description: "+40 Profession XP (choose profession)" }
    ],
    levelMin: 2,
    levelMax: 8,
    repeatable: true,
    cooldownMinutes: 1440,
  },
  {
    slug: "craft-potion-quest",
    title: "Alchemist's Challenge",
    questType: "craft",
    giverName: "Halfling Farmer",
    synopsis: "Craft a healing potion to help the farmer's sick livestock.",
    objectives: [{ type: "craft", target: "healing-potion", quantity: 1, description: "Craft 1 Healing Potion" }],
    rewards: [
      { type: "gold", value: 30, description: "30 gold pieces" },
      { type: "reputation", value: 5, description: "+5 Camp Reputation" },
      { type: "professionXp", value: 35, description: "+35 Profession XP (choose profession)" }
    ],
    levelMin: 1,
    levelMax: 5,
    repeatable: true,
    cooldownMinutes: 1440,
  },
  {
    slug: "spider-hunt",
    title: "Web of Trouble",
    questType: "hunt",
    giverName: "Regional Scout",
    synopsis: "Giant spiders are overrunning Weaver's Weald. Thin their numbers!",
    regionSlug: "weavers-weald",
    objectives: [{ type: "hunt", target: "giant-spiders", quantity: 3, description: "Hunt 3 Giant Spiders in Weaver's Weald" }],
    rewards: [
      { type: "material", value: "spider-silk", description: "5 Spider Silk" },
      { type: "gold", value: 40, description: "40 gold pieces" },
      { type: "professionXp", value: 45, description: "+45 Profession XP (choose profession)" }
    ],
    levelMin: 3,
    levelMax: 8,
    repeatable: true,
    cooldownMinutes: 1440,
  },
  {
    slug: "sunken-relics",
    title: "Treasures of the Deep",
    questType: "gather",
    giverName: "Gnome Tinker",
    synopsis: "Ancient relics lie beneath Tinker's Tarns. Recover them!",
    regionSlug: "tinkers-tarns",
    objectives: [{ type: "gather", target: "scraps", quantity: 20, description: "Gather 20 Mechanical Scraps" }],
    rewards: [
      { type: "recipe", value: "gadget-recipe", description: "Rare Gadget Blueprint" },
      { type: "professionXp", value: 55, description: "+55 Profession XP (choose profession)" }
    ],
    levelMin: 4,
    levelMax: 12,
    repeatable: true,
    cooldownMinutes: 2880,
  },
  {
    slug: "trade-master",
    title: "Trade Master",
    questType: "trade",
    giverName: "Grink the Haggler",
    synopsis: "Prove yourself as a trader! Sell 20 items to Grink.",
    objectives: [{ type: "trade", target: "any-items", quantity: 20, description: "Sell 20 items to Grink" }],
    rewards: [
      { type: "discount", value: 15, description: "Permanent 15% better rates with Grink" },
      { type: "professionXp", value: 150, description: "+150 Profession XP (choose profession)" }
    ],
    levelMin: 1,
    levelMax: 20,
    repeatable: false,
    cooldownMinutes: 0,
  },
  {
    slug: "wolf-hunt",
    title: "Wolf Pack",
    questType: "hunt",
    giverName: "Halfling Farmer",
    synopsis: "Wolves are threatening the meadow bunnies. Drive them off!",
    regionSlug: "berry-meadows",
    objectives: [{ type: "hunt", target: "wolves", quantity: 3, description: "Hunt 3 Wolves in Berry Meadows" }],
    rewards: [
      { type: "gold", value: 50, description: "50 gold pieces" },
      { type: "professionXp", value: 40, description: "+40 Profession XP (choose profession)" }
    ],
    levelMin: 2,
    levelMax: 6,
    repeatable: true,
    cooldownMinutes: 1440,
  },
  {
    slug: "honey-harvest",
    title: "Sweet Success",
    questType: "gather",
    giverName: "Camp Cook",
    synopsis: "The cook needs wild honey for special recipes.",
    regionSlug: "berry-meadows",
    objectives: [{ type: "gather", target: "honey", quantity: 5, description: "Gather 5 Wild Honey" }],
    rewards: [
      { type: "gold", value: 35, description: "35 gold pieces" },
      { type: "item", value: "honey-cake", description: "Honey Cake (restores 2d4 HP)" },
      { type: "professionXp", value: 30, description: "+30 Profession XP (choose profession)" }
    ],
    levelMin: 2,
    levelMax: 6,
    repeatable: true,
    cooldownMinutes: 1440,
  },
];

export function getQuestBySlug(slug: string): QuestTemplateData | undefined {
  return QUEST_TEMPLATES.find(q => q.slug === slug);
}

export function getQuestsForRegion(regionSlug: string): QuestTemplateData[] {
  return QUEST_TEMPLATES.filter(q => q.regionSlug === regionSlug);
}

export function getQuestsForLevel(level: number): QuestTemplateData[] {
  return QUEST_TEMPLATES.filter(q => level >= q.levelMin && level <= q.levelMax);
}

export function getQuestsByType(questType: string): QuestTemplateData[] {
  return QUEST_TEMPLATES.filter(q => q.questType === questType);
}

export function rollRandomQuest(level: number = 1): QuestTemplateData | undefined {
  const eligibleQuests = getQuestsForLevel(level);
  if (eligibleQuests.length === 0) return undefined;
  
  const index = Math.floor(Math.random() * eligibleQuests.length);
  return eligibleQuests[index];
}

export function getQuestGiverByName(name: string) {
  return QUEST_GIVERS.find(g => g.name === name);
}
