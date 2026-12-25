export interface QuestTemplate {
  id: string;
  name: string;
  description: string;
  patronId: string;
  difficulty: "starter" | "intermediate" | "advanced" | "boss";
  zones: ZoneTemplate[];
  objectives: QuestObjective[];
  rewards: QuestReward;
  bossId?: string;
  bossImage?: string;
  unlockRequirement?: { bossesSlain: number };
}

export interface ZoneTemplate {
  name: string;
  theme: "forest" | "cave" | "ruins" | "mountain" | "swamp" | "crypt";
  size: "small" | "medium" | "large";
  encounterDensity: "low" | "medium" | "high";
  portalGateItem?: string;
  openSky?: boolean;
}

export interface QuestObjective {
  id: string;
  type: "kill" | "collect" | "explore" | "escort" | "boss";
  target: string;
  count: number;
  current?: number;
}

export interface QuestReward {
  gold: number;
  xp: number;
  items?: string[];
  innBuff?: string;
}

export const QUEST_TEMPLATES: QuestTemplate[] = [
  {
    id: "spider-den",
    name: "The Webbed Hollow",
    description: "Giant spiders have infested the old mine shaft. Clear them out before they spread to the village.",
    patronId: "eldric",
    difficulty: "starter",
    zones: [
      { name: "Forest Path", theme: "forest", openSky: true, size: "small", encounterDensity: "low" },
      { name: "Mine Entrance", theme: "cave", size: "medium", encounterDensity: "medium", portalGateItem: "Spider Silk" },
      { name: "Spider Nest", theme: "cave", size: "medium", encounterDensity: "high" }
    ],
    objectives: [
      { id: "kill-spiders", type: "kill", target: "Giant Spider", count: 8, current: 0 },
      { id: "collect-silk", type: "collect", target: "Spider Silk", count: 3, current: 0 },
      { id: "clear-nest", type: "explore", target: "Spider Nest", count: 1, current: 0 }
    ],
    rewards: { gold: 50, xp: 150 }
  },
  {
    id: "lost-tome",
    name: "The Scholar's Pursuit",
    description: "An ancient tome of considerable power was lost in the ruins. Recover it before darker forces do.",
    patronId: "lirael",
    difficulty: "starter",
    zones: [
      { name: "Overgrown Road", theme: "forest", openSky: true, size: "small", encounterDensity: "low" },
      { name: "Crumbling Library", theme: "ruins", size: "medium", encounterDensity: "medium" }
    ],
    objectives: [
      { id: "find-tome", type: "collect", target: "Ancient Tome", count: 1, current: 0 },
      { id: "kill-guardians", type: "kill", target: "Animated Armor", count: 4, current: 0 }
    ],
    rewards: { gold: 40, xp: 120, items: ["Scroll of Identify"] }
  },
  {
    id: "stolen-gems",
    name: "The Glittering Trail",
    description: "A shipment of gems was stolen by goblins. Track them to their hideout and recover what you can.",
    patronId: "pip",
    difficulty: "starter",
    zones: [
      { name: "Rocky Hills", theme: "mountain", openSky: true, size: "small", encounterDensity: "low" },
      { name: "Goblin Warren", theme: "cave", size: "medium", encounterDensity: "high" }
    ],
    objectives: [
      { id: "recover-gems", type: "collect", target: "Stolen Gems", count: 5, current: 0 },
      { id: "kill-goblins", type: "kill", target: "Goblin", count: 10, current: 0 }
    ],
    rewards: { gold: 75, xp: 130 }
  },
  {
    id: "cave-collapse",
    name: "The Hollow Deep",
    description: "Strange tremors have been felt in the old dwarven tunnels. Investigate and stabilize the passages.",
    patronId: "thrain",
    difficulty: "starter",
    zones: [
      { name: "Mountain Pass", theme: "mountain", openSky: true, size: "small", encounterDensity: "low" },
      { name: "Dwarven Tunnels", theme: "cave", size: "large", encounterDensity: "medium" }
    ],
    objectives: [
      { id: "explore-tunnels", type: "explore", target: "Unstable Chamber", count: 3, current: 0 },
      { id: "kill-creatures", type: "kill", target: "Cave Creature", count: 6, current: 0 }
    ],
    rewards: { gold: 60, xp: 140, items: ["Dwarven Mining Pick"] }
  },
  {
    id: "spider-queen",
    name: "The Echo Spider Queen",
    description: "The source of the spider infestation has been found - a massive Echo-corrupted Spider Queen lurks in the deepest cavern.",
    patronId: "eldric",
    difficulty: "boss",
    bossId: "echo-spider-queen",
    unlockRequirement: { bossesSlain: 0 },
    zones: [
      { name: "Darkened Tunnels", theme: "cave", size: "medium", encounterDensity: "medium" },
      { name: "Web-Choked Cavern", theme: "cave", size: "medium", encounterDensity: "high", portalGateItem: "Queen's Egg Sac" },
      { name: "The Queen's Lair", theme: "cave", size: "large", encounterDensity: "low" }
    ],
    objectives: [
      { id: "reach-lair", type: "explore", target: "Queen's Lair", count: 1, current: 0 },
      { id: "slay-queen", type: "boss", target: "Echo Spider Queen", count: 1, current: 0 }
    ],
    rewards: { gold: 200, xp: 500, items: ["Spider Queen's Fang", "Cloak of Arachnida"] }
  },
  {
    id: "orc-warlord",
    name: "The Ironclad Tyrant",
    description: "An orc warlord touched by the Echo has united the scattered tribes. End his reign before his army marches.",
    patronId: "thrain",
    difficulty: "boss",
    bossId: "ironclad-warlord",
    unlockRequirement: { bossesSlain: 1 },
    zones: [
      { name: "Scorched Foothills", theme: "mountain", openSky: true, size: "medium", encounterDensity: "medium" },
      { name: "War Camp", theme: "ruins", openSky: true, size: "large", encounterDensity: "high", portalGateItem: "Warlord's Banner" },
      { name: "Iron Throne", theme: "ruins", size: "medium", encounterDensity: "low" }
    ],
    objectives: [
      { id: "breach-camp", type: "explore", target: "War Camp", count: 1, current: 0 },
      { id: "slay-warlord", type: "boss", target: "Ironclad Warlord", count: 1, current: 0 }
    ],
    rewards: { gold: 300, xp: 750, items: ["Ironclad Greataxe", "Warlord's Helm"] }
  },
  {
    id: "vampire-spawn",
    name: "The Crimson Hunger",
    description: "A vampire spawn has taken residence in the old crypt, creating more undead each night.",
    patronId: "lirael",
    difficulty: "boss",
    bossId: "vampire-spawn",
    unlockRequirement: { bossesSlain: 2 },
    zones: [
      { name: "Haunted Road", theme: "swamp", openSky: true, size: "small", encounterDensity: "medium" },
      { name: "Forgotten Cemetery", theme: "ruins", openSky: true, size: "medium", encounterDensity: "high", portalGateItem: "Crypt Key" },
      { name: "Vampire's Sanctum", theme: "crypt", size: "medium", encounterDensity: "low" }
    ],
    objectives: [
      { id: "find-sanctum", type: "explore", target: "Vampire's Sanctum", count: 1, current: 0 },
      { id: "slay-vampire", type: "boss", target: "Vampire Spawn", count: 1, current: 0 }
    ],
    rewards: { gold: 350, xp: 900, items: ["Blooddrinker Blade", "Amulet of Night"] }
  },
  {
    id: "storm-elemental",
    name: "The Tempest's Heart",
    description: "A storm elemental myrmidon has claimed the mountain peak. The eternal storm threatens all below.",
    patronId: "pip",
    difficulty: "boss",
    bossId: "storm-myrmidon",
    unlockRequirement: { bossesSlain: 3 },
    zones: [
      { name: "Thunder Path", theme: "mountain", size: "medium", encounterDensity: "medium" },
      { name: "Lightning Spire", theme: "mountain", size: "medium", encounterDensity: "high", portalGateItem: "Storm Crystal" },
      { name: "Eye of the Storm", theme: "mountain", size: "large", encounterDensity: "low" }
    ],
    objectives: [
      { id: "reach-eye", type: "explore", target: "Eye of the Storm", count: 1, current: 0 },
      { id: "slay-elemental", type: "boss", target: "Storm Myrmidon", count: 1, current: 0 }
    ],
    rewards: { gold: 400, xp: 1100, items: ["Stormcaller Staff", "Boots of Lightning"] }
  },
  {
    id: "threshold-overlord",
    name: "The Echoing Threshold",
    description: "The barrier between worlds weakens. An ancient entity stirs in the void beyond. End this threat once and for all.",
    patronId: "grom",
    difficulty: "boss",
    bossId: "threshold-overlord",
    unlockRequirement: { bossesSlain: 4 },
    zones: [
      { name: "The Fraying Edge", theme: "ruins", size: "large", encounterDensity: "high" },
      { name: "The Void Breach", theme: "crypt", size: "large", encounterDensity: "high", portalGateItem: "Shard of Reality" },
      { name: "The Threshold Nexus", theme: "ruins", size: "large", encounterDensity: "low" }
    ],
    objectives: [
      { id: "reach-nexus", type: "explore", target: "The Threshold Nexus", count: 1, current: 0 },
      { id: "slay-overlord", type: "boss", target: "Threshold Overlord", count: 1, current: 0 }
    ],
    rewards: { gold: 1000, xp: 5000, items: ["Crown of the Threshold", "Reality Anchor", "Overlord's Essence"] }
  }
];

