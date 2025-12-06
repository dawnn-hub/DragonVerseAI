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
      { rollMin: 1, rollMax: 5, name: "Bunny Swarm", cr: "0", count: "2d6", description: "Fluffy white bunnies scatter underfoot", hostile: false },
      { rollMin: 6, rollMax: 10, name: "Stirges", cr: "1/8", count: "1d4", description: "Berry-sucking pests dive from the bushes", hostile: true },
      { rollMin: 11, rollMax: 15, name: "Blight Ooze", cr: "1/2", count: "1", description: "A plant guardian rises from rotting berries", hostile: true },
      { rollMin: 16, rollMax: 18, name: "Fey Pixies", cr: "1/4", count: "1d3", description: "Mischievous sprites offer riddles for rare materials", hostile: false, special: "Trade riddles for rare materials" },
      { rollMin: 19, rollMax: 20, name: "Berry Elemental", cr: "3", count: "1", description: "A massive treant-like creature made of living berry vines", hostile: true, special: "Epic encounter - drops rare Fey Berries" }
    ],
    bossLair: {
      hexCoord: "2E",
      name: "The Berry Heart",
      bossName: "Thornmother Bramblequeen",
      cr: 5,
      description: "A mega-bush pulsing with fey energy, home to the queen of all berry spirits",
      loot: ["Crown of Thorns (rare)", "Heartberry Seeds x5", "50 mixed berries"],
      unlockCondition: "Explore all Berry Meadows hexes"
    }
  },
  "bunny-warrens": {
    regionSlug: "bunny-warrens",
    ambientDescription: "Earthy burrow-hills pocked with rabbit-hole entrances. Underground: torchlit tunnels fragrant with moss and fur.",
    hazards: ["Trap-filled tunnels (Dex DC 13)", "Narrow passages (Medium creatures Squeeze)", "Cave-ins possible"],
    encounters: [
      { rollMin: 1, rollMax: 5, name: "Giant Rabbits", cr: "1/4", count: "1d6", description: "Territorial bunnies the size of dogs", hostile: true },
      { rollMin: 6, rollMax: 10, name: "Kobold Scavengers", cr: "1/8", count: "2d4", description: "Tunnel-dwelling scavengers collecting scraps", hostile: true },
      { rollMin: 11, rollMax: 15, name: "Giant Badger", cr: "1", count: "1", description: "An angry badger defending its territory", hostile: true },
      { rollMin: 16, rollMax: 18, name: "Mimic Burrow", cr: "2", count: "1", description: "A burrow entrance that's actually a hungry mimic", hostile: true, special: "Surprise attack" },
      { rollMin: 19, rollMax: 20, name: "Bunny Lord", cr: "3", count: "1", description: "A giant rabbit with mystical powers and a crown of carrots", hostile: true, special: "Can cast Burrow spell, drops epic pelts" }
    ],
    bossLair: {
      hexCoord: "6I",
      name: "The King's Den",
      bossName: "Bunnarch the Underboss",
      cr: 6,
      description: "The deepest warren chamber where the legendary Bunny King holds court",
      loot: ["Bunny King's Crown (rare)", "Royal Pelt x3", "Warren Map (reveals all burrow hexes)"],
      unlockCondition: "Defeat 10 Giant Rabbits"
    }
  },
  "timber-thickets": {
    regionSlug: "timber-thickets",
    ambientDescription: "Impenetrable ancient forest of gnarled oaks and vines. Air thick with resin-pine scent; emerald light filters through the canopy.",
    hazards: ["Vine bridges over chasms (Acrobatics DC 12)", "Treant groves (don't harm trees)", "Poison ivy patches"],
    encounters: [
      { rollMin: 1, rollMax: 5, name: "Wolves", cr: "1/4", count: "1d4", description: "A hunting pack prowling the undergrowth", hostile: true },
      { rollMin: 6, rollMax: 10, name: "Twig Blights", cr: "1/8", count: "2d6", description: "Animated plant creatures emerge from the brush", hostile: true },
      { rollMin: 11, rollMax: 15, name: "Awakened Trees", cr: "2", count: "1d2", description: "Ancient trees roused from slumber", hostile: true },
      { rollMin: 16, rollMax: 18, name: "Dryad", cr: "1", count: "1", description: "A forest spirit - friendly if respectful, hostile if trees harmed", hostile: false, special: "Offers quests for rare heartwood" },
      { rollMin: 19, rollMax: 20, name: "Treant Patriarch", cr: "9", count: "1", description: "An ancient treant guardian of the deep woods", hostile: true, special: "Scaled encounter - drops Heartwood" }
    ],
    bossLair: {
      hexCoord: "5C",
      name: "Whispering Grove",
      bossName: "Elderoak the Eternal",
      cr: 7,
      description: "A dryad shrine deep in the forest where an ancient treant slumbers",
      loot: ["Staff of the Forest (rare)", "Living Wood x10", "Dryad's Blessing (crafting bonus)"],
      unlockCondition: "Complete a Dryad quest"
    }
  },
  "crystal-caves": {
    regionSlug: "crystal-caves",
    ambientDescription: "Subterranean wonderland of jagged hills leading to glowing cave mouths. Bioluminescent crystals refract rainbows across stalactite-draped chambers.",
    hazards: ["Flooded caverns (Swim DC 12)", "Unstable crystals (Dex DC 14)", "Darkness in deep tunnels"],
    encounters: [
      { rollMin: 1, rollMax: 5, name: "Cave Bats", cr: "1/4", count: "1 swarm", description: "A cloud of chittering bats disturbed from rest", hostile: true },
      { rollMin: 6, rollMax: 10, name: "Earth Elementals", cr: "1/2", count: "1d2", description: "Small elemental spirits emerge from the stone", hostile: true },
      { rollMin: 11, rollMax: 15, name: "Crystal Golem", cr: "2", count: "1", description: "An animated construct of living crystal", hostile: true },
      { rollMin: 16, rollMax: 18, name: "Mineral Mephits", cr: "1/2", count: "3", description: "Mischievous elemental spirits playing in the caves", hostile: false, special: "Can be befriended for mining tips" },
      { rollMin: 19, rollMax: 20, name: "Cave Behir", cr: "5", count: "1", description: "A juvenile behir that has claimed the caves as its lair", hostile: true, special: "Drops rare gems and scales" }
    ],
    bossLair: {
      hexCoord: "9F",
      name: "Prism Spire",
      bossName: "Crystalwyrm",
      cr: 8,
      description: "A vertical shaft where an ancient crystal dragon-kin guards its hoard",
      loot: ["Prism Shard (very rare)", "Rainbow Crystals x20", "Crystal Armor Schematic"],
      unlockCondition: "Mine 50 ore from Crystal Caves"
    }
  },
  "pottery-pits": {
    regionSlug: "pottery-pits",
    ambientDescription: "Muddy terracotta valleys of clay pits and sluggish rivers. Steam rises from sun-baked bogs; earthy scent permeates everything.",
    hazards: ["Quicksand (Str DC 13 to escape)", "Reed-choked waterways", "Slippery clay slopes"],
    encounters: [
      { rollMin: 1, rollMax: 5, name: "Mud Mephits", cr: "1/4", count: "4", description: "Playful elementals splashing in the mud", hostile: false },
      { rollMin: 6, rollMax: 10, name: "Giant Frogs", cr: "1/4", count: "1d4", description: "Massive amphibians lurking in the water", hostile: true },
      { rollMin: 11, rollMax: 15, name: "Gray Ooze", cr: "1/2", count: "1", description: "A nearly invisible ooze in the mud pools", hostile: true, special: "Hard to detect" },
      { rollMin: 16, rollMax: 18, name: "Bullywug Tribe", cr: "1/4", count: "2d4", description: "Frog-folk who claim the pits as their territory", hostile: true, special: "Can be negotiated with" },
      { rollMin: 19, rollMax: 20, name: "Clay Golem", cr: "4", count: "1", description: "An ancient golem formed from the living clay", hostile: true, special: "Immune to most magic" }
    ],
    bossLair: {
      hexCoord: "8J",
      name: "Mudheart Pit",
      bossName: "The Mudmother",
      cr: 6,
      description: "A massive quicksand pit where an elemental mud queen dwells",
      loot: ["Mudmother's Clay (rare crafting)", "Fossil Collection", "Eternal Kiln Flame"],
      unlockCondition: "Craft 10 pottery items"
    }
  },
  "forge-foothills": {
    regionSlug: "forge-foothills",
    ambientDescription: "Jagged volcanic slopes of black basalt and glowing fissures. Superheated air shimmers over lava pools; sulfur reeks in the air.",
    hazards: ["Extreme heat (Con DC 12 every hour)", "Precarious ledges (Acrobatics DC 14)", "Lava pools"],
    encounters: [
      { rollMin: 1, rollMax: 5, name: "Fire Snakes", cr: "1/8", count: "3", description: "Serpents made of living flame slither across rocks", hostile: true },
      { rollMin: 6, rollMax: 10, name: "Magmin", cr: "1/2", count: "1d3", description: "Small fire elementals playing in the lava", hostile: true },
      { rollMin: 11, rollMax: 15, name: "Salamanders", cr: "1", count: "1d2", description: "Lesser salamanders hunting for prey", hostile: true },
      { rollMin: 16, rollMax: 18, name: "Azer", cr: "2", count: "1", description: "A fire dwarf smith seeking rare metals", hostile: false, special: "Will trade smithing tips for ores" },
      { rollMin: 19, rollMax: 20, name: "Young Fire Elemental", cr: "5", count: "1", description: "A powerful elemental guarding precious ore deposits", hostile: true, special: "Drops Dragon Ore" }
    ],
    bossLair: {
      hexCoord: "9B",
      name: "Inferno Vent",
      bossName: "Emberclaw the Forgeborn",
      cr: 8,
      description: "A natural volcanic forge where a fire giant's spirit still works",
      loot: ["Emberclaw's Hammer (rare)", "Volcanic Steel x15", "Inferno Vent Access (+2 smithing)"],
      unlockCondition: "Survive 5 encounters in Forge Foothills"
    }
  },
  "weavers-weald": {
    regionSlug: "weavers-weald",
    ambientDescription: "Flowery woodland of cotton fields and silk-spider lairs. Petals carpet glades in pastel hues; webs drape like gossamer curtains.",
    hazards: ["Poison spiders (Con DC 12)", "Sticky webs (Str DC 14 to break free)", "Allergenic pollen"],
    encounters: [
      { rollMin: 1, rollMax: 5, name: "Giant Spiders", cr: "1", count: "2", description: "Massive web-spinners lurking in the silk", hostile: true },
      { rollMin: 6, rollMax: 10, name: "Insect Swarms", cr: "1/4", count: "1d2", description: "Clouds of butterflies or moths - mostly harmless", hostile: false },
      { rollMin: 11, rollMax: 15, name: "Ettercaps", cr: "2", count: "1d2", description: "Spider-folk tending their web gardens", hostile: true },
      { rollMin: 16, rollMax: 18, name: "Phase Spiders", cr: "3", count: "1", description: "A spider that shifts between planes", hostile: true, special: "Ethereal Jaunt ability" },
      { rollMin: 19, rollMax: 20, name: "Arachnid Queen", cr: "6", count: "1", description: "The queen of all silk spiders in the weald", hostile: true, special: "Drops Fate Thread - legendary crafting material" }
    ],
    bossLair: {
      hexCoord: "3I",
      name: "Silk Spire",
      bossName: "Silkweaver Arachnia",
      cr: 7,
      description: "A towering web structure where the spider queen weaves fate itself",
      loot: ["Cloak of Arachnida (rare)", "Fate Thread x3", "Silk Spire Map"],
      unlockCondition: "Harvest 30 silk from Weaver's Weald"
    }
  },
  "tinkers-tarns": {
    regionSlug: "tinkers-tarns",
    ambientDescription: "Mist-shrouded lakes and ponds amid rusty ruins. Lily pads and sunken scrap heaps bubble mysteriously; fresh water-ozone scent.",
    hazards: ["Deep water (Swim DC 13)", "Rusted metal (Tetanus - Con DC 11)", "Mysterious fog (disadvantage on Perception)"],
    encounters: [
      { rollMin: 1, rollMax: 5, name: "Giant Quippers", cr: "1/4", count: "1 swarm", description: "Schools of aggressive fish in the waters", hostile: true },
      { rollMin: 6, rollMax: 10, name: "Water Weird", cr: "3", count: "1", description: "An elemental guardian of the springs", hostile: false, special: "Friendly if approached peacefully" },
      { rollMin: 11, rollMax: 15, name: "Merrow", cr: "2", count: "1", description: "An aquatic ogre lurking in the depths", hostile: true },
      { rollMin: 16, rollMax: 18, name: "Sea Hag", cr: "3", count: "1", description: "An illusory hag creating mirages in the mist", hostile: true, special: "Uses illusions" },
      { rollMin: 19, rollMax: 20, name: "Kraken Spawn", cr: "5", count: "1", description: "A tentacled horror from the deepest tarn", hostile: true, special: "Drops Ancient Relics" }
    ],
    bossLair: {
      hexCoord: "3B",
      name: "Scrap Lagoon",
      bossName: "Rustking Automaton",
      cr: 7,
      description: "A sunken ruin containing an ancient construct still powered by magic",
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
