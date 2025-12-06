export interface EncounterEntry {
  rollMin: number;
  rollMax: number;
  name: string;
  cr: string;
  count: string;
  description: string;
  hostile: boolean;
  special?: string;
}

export interface BossLair {
  hexCoord: string;
  name: string;
  bossName: string;
  cr: number;
  description: string;
  loot: string[];
  unlockCondition?: string;
}

export interface RegionEncounterData {
  regionSlug: string;
  encounters: EncounterEntry[];
  bossLair: BossLair;
  ambientDescription: string;
  hazards: string[];
}

export const REGION_ENCOUNTERS: Record<string, RegionEncounterData> = {
  "berry-burrows": {
    regionSlug: "berry-burrows",
    ambientDescription: "A cozy base camp nestled in the heart of the hills. Smoke rises from cook fires, and the sound of hammers on anvils echoes through the clearing.",
    hazards: [],
    encounters: [
      { rollMin: 1, rollMax: 20, name: "Friendly Traders", cr: "0", count: "1d4", description: "Traveling merchants passing through camp", hostile: false }
    ],
    bossLair: {
      hexCoord: "0F",
      name: "Berry Burrows Camp",
      bossName: "Camp Master",
      cr: 0,
      description: "The central camp - a safe haven",
      loot: []
    }
  },
  "berry-meadows": {
    regionSlug: "berry-meadows",
    ambientDescription: "Sun-dappled grassland with knee-high wildflowers and sprawling berry thickets. Sweet pollen-scented air carries the hum of wild bees.",
    hazards: ["Bee swarms guard rare honey nodes", "Wildflower labyrinths (Survival DC 12 to navigate)"],
    encounters: [
      { rollMin: 1, rollMax: 6, name: "Bunny Swarm", cr: "0", count: "2d6", description: "Fluffy white bunnies scatter underfoot", hostile: false },
      { rollMin: 7, rollMax: 10, name: "Stirges", cr: "1/8", count: "1d4", description: "Berry-sucking pests dive from the bushes", hostile: true },
      { rollMin: 11, rollMax: 14, name: "Twig Blight", cr: "1/8", count: "1d6", description: "Animated twigs from the berry bushes attack", hostile: true },
      { rollMin: 15, rollMax: 17, name: "Fey Pixies", cr: "1/4", count: "1d3", description: "Mischievous sprites offer riddles for rare materials", hostile: false, special: "Trade riddles for rare materials" },
      { rollMin: 18, rollMax: 19, name: "Swarm of Insects", cr: "1/2", count: "1", description: "Angry bees defending their hives", hostile: true },
      { rollMin: 20, rollMax: 20, name: "Shambling Mound", cr: "3", count: "1", description: "A living mound of berry vines and compost", hostile: true, special: "Rare encounter - drops Fey Berries" }
    ],
    bossLair: {
      hexCoord: "2E",
      name: "The Berry Heart",
      bossName: "Thornmother (Elder Shambling Mound)",
      cr: 3,
      description: "A large mound of living berry vines animated by fey magic, protector of the meadows",
      loot: ["Crown of Thorns (rare)", "Heartberry Seeds x5", "50 mixed berries"],
      unlockCondition: "Explore all Berry Meadows hexes"
    }
  },
  "bunny-warrens": {
    regionSlug: "bunny-warrens",
    ambientDescription: "Earthy burrow-hills pocked with rabbit-hole entrances. Underground: torchlit tunnels fragrant with moss and fur.",
    hazards: ["Trap-filled tunnels (Dex DC 13)", "Narrow passages (Medium creatures Squeeze)", "Cave-ins possible"],
    encounters: [
      { rollMin: 1, rollMax: 6, name: "Giant Rabbits", cr: "1/4", count: "1d4", description: "Territorial bunnies the size of dogs", hostile: true },
      { rollMin: 7, rollMax: 10, name: "Kobold Scavengers", cr: "1/8", count: "2d4", description: "Tunnel-dwelling scavengers collecting scraps", hostile: true },
      { rollMin: 11, rollMax: 14, name: "Giant Weasel", cr: "1/8", count: "1d3", description: "Sleek predators hunting through the tunnels", hostile: true },
      { rollMin: 15, rollMax: 17, name: "Giant Badger", cr: "1/4", count: "1", description: "An angry badger defending its territory", hostile: true },
      { rollMin: 18, rollMax: 19, name: "Swarm of Rats", cr: "1/4", count: "1d2", description: "A tide of vermin swarming from the tunnels", hostile: true },
      { rollMin: 20, rollMax: 20, name: "Dire Wolf", cr: "1", count: "1", description: "A massive wolf that has claimed a burrow as its den", hostile: true, special: "Rare encounter - drops Dire Pelt" }
    ],
    bossLair: {
      hexCoord: "6I",
      name: "The King's Den",
      bossName: "Bunnarch (Dire Wolverine)",
      cr: 3,
      description: "The deepest warren chamber where an alpha dire wolverine has claimed territory",
      loot: ["Bunny King's Crown (rare)", "Royal Pelt x3", "Warren Map (reveals all burrow hexes)"],
      unlockCondition: "Defeat 10 Giant Rabbits"
    }
  },
  "timber-thickets": {
    regionSlug: "timber-thickets",
    ambientDescription: "Impenetrable ancient forest of gnarled oaks and vines. Air thick with resin-pine scent; emerald light filters through the canopy.",
    hazards: ["Vine bridges over chasms (Acrobatics DC 12)", "Treant groves (don't harm trees)", "Poison ivy patches"],
    encounters: [
      { rollMin: 1, rollMax: 6, name: "Wolves", cr: "1/4", count: "1d3", description: "A hunting pack prowling the undergrowth", hostile: true },
      { rollMin: 7, rollMax: 10, name: "Twig Blights", cr: "1/8", count: "2d6", description: "Animated plant creatures emerge from the brush", hostile: true },
      { rollMin: 11, rollMax: 14, name: "Needle Blights", cr: "1/4", count: "1d4", description: "Spiny plant creatures hurling needles", hostile: true },
      { rollMin: 15, rollMax: 17, name: "Vine Blights", cr: "1/2", count: "1d2", description: "Entangling plant creatures blocking the path", hostile: true },
      { rollMin: 18, rollMax: 19, name: "Dryad", cr: "1", count: "1", description: "A forest spirit - friendly if respectful", hostile: false, special: "Offers quests for rare heartwood" },
      { rollMin: 20, rollMax: 20, name: "Awakened Tree", cr: "2", count: "1", description: "An ancient tree roused from slumber", hostile: true, special: "Rare encounter - drops Heartwood" }
    ],
    bossLair: {
      hexCoord: "5C",
      name: "Whispering Grove",
      bossName: "Elderoak (Awakened Tree)",
      cr: 2,
      description: "A dryad shrine deep in the forest guarded by an ancient awakened oak",
      loot: ["Staff of the Forest (rare)", "Living Wood x10", "Dryad's Blessing (crafting bonus)"],
      unlockCondition: "Complete a Dryad quest"
    }
  },
  "crystal-caves": {
    regionSlug: "crystal-caves",
    ambientDescription: "Subterranean wonderland of jagged hills leading to glowing cave mouths. Bioluminescent crystals refract rainbows across stalactite-draped chambers.",
    hazards: ["Flooded caverns (Swim DC 12)", "Unstable crystals (Dex DC 14)", "Darkness in deep tunnels"],
    encounters: [
      { rollMin: 1, rollMax: 6, name: "Swarm of Bats", cr: "1/4", count: "1", description: "A cloud of chittering bats disturbed from rest", hostile: true },
      { rollMin: 7, rollMax: 10, name: "Darkmantle", cr: "1/2", count: "1d2", description: "Ceiling creatures that drop on unwary travelers", hostile: true },
      { rollMin: 11, rollMax: 14, name: "Piercer", cr: "1/2", count: "1d4", description: "Stalactite creatures waiting to drop", hostile: true },
      { rollMin: 15, rollMax: 17, name: "Dust Mephit", cr: "1/2", count: "1d3", description: "Mischievous elemental spirits in the caves", hostile: false, special: "Can be befriended for mining tips" },
      { rollMin: 18, rollMax: 19, name: "Giant Spider", cr: "1", count: "1d2", description: "Cave spiders lurking in the darkness", hostile: true },
      { rollMin: 20, rollMax: 20, name: "Grick", cr: "2", count: "1", description: "A tentacled predator ambushing from the shadows", hostile: true, special: "Rare encounter - drops crystal shards" }
    ],
    bossLair: {
      hexCoord: "9F",
      name: "Prism Spire",
      bossName: "Crystalwyrm (Basilisk)",
      cr: 3,
      description: "A vertical shaft where a crystal-covered basilisk guards its hoard",
      loot: ["Prism Shard (very rare)", "Rainbow Crystals x20", "Crystal Armor Schematic"],
      unlockCondition: "Mine 50 ore from Crystal Caves"
    }
  },
  "pottery-pits": {
    regionSlug: "pottery-pits",
    ambientDescription: "Muddy terracotta valleys of clay pits and sluggish rivers. Steam rises from sun-baked bogs; earthy scent permeates everything.",
    hazards: ["Quicksand (Str DC 13 to escape)", "Reed-choked waterways", "Slippery clay slopes"],
    encounters: [
      { rollMin: 1, rollMax: 6, name: "Mud Mephits", cr: "1/4", count: "1d3", description: "Playful elementals splashing in the mud", hostile: false },
      { rollMin: 7, rollMax: 10, name: "Giant Frogs", cr: "1/4", count: "1d4", description: "Massive amphibians lurking in the water", hostile: true },
      { rollMin: 11, rollMax: 14, name: "Giant Crab", cr: "1/8", count: "1d4", description: "Mud crabs scuttling through the clay", hostile: true },
      { rollMin: 15, rollMax: 17, name: "Gray Ooze", cr: "1/2", count: "1", description: "A nearly invisible ooze in the mud pools", hostile: true, special: "Hard to detect" },
      { rollMin: 18, rollMax: 19, name: "Bullywugs", cr: "1/4", count: "1d4", description: "Frog-folk who claim the pits as their territory", hostile: true, special: "Can be negotiated with" },
      { rollMin: 20, rollMax: 20, name: "Giant Toad", cr: "1", count: "1", description: "A massive toad lurking in a mud pit", hostile: true, special: "Rare encounter - drops rare fossils" }
    ],
    bossLair: {
      hexCoord: "8J",
      name: "Mudheart Pit",
      bossName: "The Mudmother (Giant Toad)",
      cr: 1,
      description: "A massive quicksand pit guarded by an enormous mud-dwelling toad",
      loot: ["Mudmother's Clay (rare crafting)", "Fossil Collection", "Eternal Kiln Flame"],
      unlockCondition: "Craft 10 pottery items"
    }
  },
  "forge-foothills": {
    regionSlug: "forge-foothills",
    ambientDescription: "Jagged volcanic slopes of black basalt and glowing fissures. Superheated air shimmers over lava pools; sulfur reeks in the air.",
    hazards: ["Extreme heat (Con DC 12 every hour)", "Precarious ledges (Acrobatics DC 14)", "Lava pools"],
    encounters: [
      { rollMin: 1, rollMax: 6, name: "Fire Snakes", cr: "1", count: "1d2", description: "Serpents made of living flame slither across rocks", hostile: true },
      { rollMin: 7, rollMax: 10, name: "Magmin", cr: "1/2", count: "1d3", description: "Small fire elementals playing in the lava", hostile: true },
      { rollMin: 11, rollMax: 14, name: "Steam Mephit", cr: "1/4", count: "1d4", description: "Hot steam elementals bursting from vents", hostile: true },
      { rollMin: 15, rollMax: 17, name: "Smoke Mephit", cr: "1/4", count: "1d4", description: "Choking smoke elementals in the ash clouds", hostile: true },
      { rollMin: 18, rollMax: 19, name: "Azer", cr: "2", count: "1", description: "A fire dwarf smith seeking rare metals", hostile: false, special: "Will trade smithing tips for ores" },
      { rollMin: 20, rollMax: 20, name: "Magma Mephit", cr: "1/2", count: "2", description: "Dangerous molten elementals from the deep vents", hostile: true, special: "Rare encounter - drops volcanic ash" }
    ],
    bossLair: {
      hexCoord: "9B",
      name: "Inferno Vent",
      bossName: "Emberclaw (Hell Hound)",
      cr: 3,
      description: "A natural volcanic forge where a fierce hell hound guards the ancient forge",
      loot: ["Emberclaw's Hammer (rare)", "Volcanic Steel x15", "Inferno Vent Access (+2 smithing)"],
      unlockCondition: "Survive 5 encounters in Forge Foothills"
    }
  },
  "weavers-weald": {
    regionSlug: "weavers-weald",
    ambientDescription: "Flowery woodland of cotton fields and silk-spider lairs. Petals carpet glades in pastel hues; webs drape like gossamer curtains.",
    hazards: ["Poison spiders (Con DC 12)", "Sticky webs (Str DC 14 to break free)", "Allergenic pollen"],
    encounters: [
      { rollMin: 1, rollMax: 6, name: "Giant Wolf Spiders", cr: "1/4", count: "1d4", description: "Fast-moving spiders hunting on the ground", hostile: true },
      { rollMin: 7, rollMax: 10, name: "Swarm of Insects", cr: "1/2", count: "1", description: "Clouds of butterflies or moths - mostly harmless", hostile: false },
      { rollMin: 11, rollMax: 14, name: "Giant Spiders", cr: "1", count: "1d2", description: "Massive web-spinners lurking in the silk", hostile: true },
      { rollMin: 15, rollMax: 17, name: "Sprite", cr: "1/4", count: "1d3", description: "Tiny fey creatures protecting the weald", hostile: false, special: "Can trade for rare fibers" },
      { rollMin: 18, rollMax: 19, name: "Ettercap", cr: "2", count: "1", description: "A spider-folk tending its web garden", hostile: true },
      { rollMin: 20, rollMax: 20, name: "Giant Constrictor Snake", cr: "2", count: "1", description: "A massive snake hiding among the vines", hostile: true, special: "Rare encounter - drops spider silk" }
    ],
    bossLair: {
      hexCoord: "3I",
      name: "Silk Spire",
      bossName: "Silkweaver Matron (Phase Spider)",
      cr: 3,
      description: "A towering web structure where a phase spider queen weaves her domain",
      loot: ["Cloak of Arachnida (rare)", "Fate Thread x3", "Silk Spire Map"],
      unlockCondition: "Harvest 30 silk from Weaver's Weald"
    }
  },
  "tinkers-tarns": {
    regionSlug: "tinkers-tarns",
    ambientDescription: "Mist-shrouded lakes and ponds amid rusty ruins. Lily pads and sunken scrap heaps bubble mysteriously; fresh water-ozone scent.",
    hazards: ["Deep water (Swim DC 13)", "Rusted metal (Tetanus - Con DC 11)", "Mysterious fog (disadvantage on Perception)"],
    encounters: [
      { rollMin: 1, rollMax: 6, name: "Swarm of Quippers", cr: "1", count: "1", description: "Schools of aggressive fish in the waters", hostile: true },
      { rollMin: 7, rollMax: 10, name: "Giant Frogs", cr: "1/4", count: "1d4", description: "Large amphibians lurking in the shallows", hostile: true },
      { rollMin: 11, rollMax: 14, name: "Giant Crabs", cr: "1/8", count: "1d6", description: "Crustaceans scuttling among the ruins", hostile: true },
      { rollMin: 15, rollMax: 17, name: "Ice Mephit", cr: "1/2", count: "1d3", description: "Cold elementals playing in the misty waters", hostile: false, special: "Can reveal sunken relics" },
      { rollMin: 18, rollMax: 19, name: "Giant Octopus", cr: "1", count: "1", description: "A large octopus in the deeper tarns", hostile: true },
      { rollMin: 20, rollMax: 20, name: "Crocodile", cr: "1/2", count: "1d2", description: "Scaly predators basking near the shore", hostile: true, special: "Rare encounter - drops aquatic herbs" }
    ],
    bossLair: {
      hexCoord: "3B",
      name: "Scrap Lagoon",
      bossName: "Rustking (Spectator)",
      cr: 3,
      description: "A sunken ruin where a lone spectator guards ancient scrap and relics",
      loot: ["Automaton Core (rare)", "Ancient Schematics", "Salvaged Relics x10"],
      unlockCondition: "Dive in 5 different tarns"
    }
  }
};

export function rollEncounter(regionSlug: string): EncounterEntry | null {
  const data = REGION_ENCOUNTERS[regionSlug];
  if (!data) return null;
  
  const roll = Math.floor(Math.random() * 20) + 1;
  return data.encounters.find(e => roll >= e.rollMin && roll <= e.rollMax) || null;
}

export function getBossLair(regionSlug: string): BossLair | null {
  return REGION_ENCOUNTERS[regionSlug]?.bossLair || null;
}

export function getRegionHazards(regionSlug: string): string[] {
  return REGION_ENCOUNTERS[regionSlug]?.hazards || [];
}

export function getAmbientDescription(regionSlug: string): string {
  return REGION_ENCOUNTERS[regionSlug]?.ambientDescription || "An unexplored wilderness.";
}
