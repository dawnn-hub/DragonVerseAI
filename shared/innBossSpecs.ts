import type {BossSpec} from "./questSchema";

export const BOSS_SPECS: Record<string, BossSpec> = {
  "echo-spider-queen": {
    monsterId: "echo-spider-queen",
    name: "Echo Spider Queen",
    cr: 5,
    phases: [
      {
        hpThreshold: 100,
        name: "Hunting Phase",
        abilities: ["Venomous Bite", "Web Blast"],
        visualChanges: {},
        behaviorModifiers: { aggressiveness: 5, preferredRange: "melee", targetPriority: "random" }
      },
      {
        hpThreshold: 50,
        name: "Frenzied Phase",
        abilities: ["Venomous Bite", "Web Blast", "Spawn Spiderling"],
        visualChanges: { scale: 1.1, tint: "#8b0000", arenaModification: "web_floor" },
        behaviorModifiers: { aggressiveness: 8, preferredRange: "mixed", targetPriority: "lowest_hp" }
      }
    ],
    lairActions: [
      {
        name: "Web Eruption",
        description: "Webs erupt from the ground, restraining creatures",
        triggerCondition: "turn_count",
        triggerValue: 3,
        cooldown: 2,
        effect: { type: "terrain", areaShape: "sphere", areaSize: 15, saveDC: 14, saveType: "DEX" },
        visualEffect: "web_burst"
      }
    ],
    legendaryActions: [
      { name: "Spawn Spiderling", cost: 1, description: "Summons a Giant Spider nearby", effect: "summon:spider:1" },
      { name: "Poisonous Spit", cost: 1, description: "Ranged poison attack", effect: "damage:2d6+3:poison:30" },
      { name: "Web Trap", cost: 2, description: "Restrains and damages the target", effect: "damage:1d8+4:bludgeoning:restrained" }
    ],
    arenaRequirements: { minSize: 6, maxSize: 10, shape: "circular", features: [{ type: "pillar", count: 4, placement: "corners", destructible: false }], entranceCount: 1, escapeRoutes: false },
    lootTable: ["rare", "rare", "uncommon"],
    dialogueOnEngage: "You dare enter my web? Foolish prey!",
    dialogueOnDefeat: "My children... will avenge me..."
  },
  "ironclad-warlord": {
    monsterId: "ironclad-warlord",
    name: "Ironclad Warlord",
    cr: 6,
    phases: [
      {
        hpThreshold: 100,
        name: "Commander Phase",
        abilities: ["Greataxe Cleave", "Shield Bash", "War Cry"],
        visualChanges: {},
        behaviorModifiers: { aggressiveness: 6, preferredRange: "melee", targetPriority: "highest_threat" }
      },
      {
        hpThreshold: 50,
        name: "Berserker Phase",
        abilities: ["Greataxe Cleave", "Brutal Strike", "Whirlwind Attack"],
        visualChanges: { scale: 1.15, tint: "#ff4500", arenaModification: "fire_floor" },
        behaviorModifiers: { aggressiveness: 10, preferredRange: "melee", targetPriority: "random" }
      }
    ],
    lairActions: [
      {
        name: "War Drums",
        description: "War drums thunder, empowering allies",
        triggerCondition: "initiative_20",
        cooldown: 3,
        effect: { type: "debuff", areaShape: "sphere", areaSize: 30, saveDC: 14, saveType: "WIS" },
        visualEffect: "war_drums"
      }
    ],
    legendaryActions: [
      { name: "War Cry", cost: 1, description: "Allies gain +2 to hit", effect: "buff:inspired:1" },
      { name: "Brutal Strike", cost: 1, description: "A devastating blow", effect: "damage:2d8+5:slashing:5" },
      { name: "Whirlwind Attack", cost: 2, description: "Attacks all adjacent enemies", effect: "damage:3d6+5:slashing:aoe" }
    ],
    arenaRequirements: { minSize: 5, maxSize: 8, shape: "rectangular", features: [], entranceCount: 2, escapeRoutes: true },
    lootTable: ["rare", "uncommon", "uncommon"],
    dialogueOnEngage: "Finally, a worthy challenge!",
    dialogueOnDefeat: "A... warrior's death... I accept..."
  },
  "vampire-spawn": {
    monsterId: "vampire-spawn",
    name: "Vampire Spawn",
    cr: 5,
    phases: [
      {
        hpThreshold: 100,
        name: "Stalking Phase",
        abilities: ["Claws", "Bite"],
        visualChanges: {},
        behaviorModifiers: { aggressiveness: 4, preferredRange: "melee", targetPriority: "highest_threat" }
      },
      {
        hpThreshold: 50,
        name: "Feeding Frenzy",
        abilities: ["Claws", "Bite", "Life Drain"],
        visualChanges: { tint: "#660000", arenaModification: "blood_mist" },
        behaviorModifiers: { aggressiveness: 7, preferredRange: "melee", targetPriority: "lowest_hp" }
      },
      {
        hpThreshold: 25,
        name: "Desperate Phase",
        abilities: ["Bite", "Life Drain", "Charm Gaze"],
        visualChanges: { scale: 0.9, tint: "#330000" },
        behaviorModifiers: { aggressiveness: 3, preferredRange: "ranged", targetPriority: "lowest_hp" }
      }
    ],
    lairActions: [
      {
        name: "Darkness Falls",
        description: "Magical darkness spreads through the area",
        triggerCondition: "hp_threshold",
        triggerValue: [50, 25],
        cooldown: 1,
        effect: { type: "terrain", areaShape: "sphere", areaSize: 30, saveDC: 13, saveType: "CON" },
        visualEffect: "darkness_spread"
      }
    ],
    legendaryActions: [
      { name: "Move", cost: 1, description: "Moves up to half speed without provoking", effect: "move:15" },
      { name: "Life Drain", cost: 2, description: "Drains life, healing the vampire", effect: "damage:2d6+3:necrotic:heal" },
      { name: "Charm Gaze", cost: 2, description: "Target must save or lose next action", effect: "control:charmed:1" }
    ],
    arenaRequirements: { minSize: 6, maxSize: 10, shape: "throne", features: [{ type: "interactive", count: 1, placement: "center", destructible: false }], entranceCount: 1, escapeRoutes: false },
    lootTable: ["rare", "rare", "uncommon"],
    dialogueOnEngage: "Your blood smells... delicious.",
    dialogueOnDefeat: "The hunger... finally ends..."
  },
  "storm-myrmidon": {
    monsterId: "storm-myrmidon",
    name: "Storm Myrmidon",
    cr: 7,
    phases: [
      {
        hpThreshold: 100,
        name: "Gathering Storm",
        abilities: ["Thunder Slam", "Lightning Strike"],
        visualChanges: {},
        behaviorModifiers: { aggressiveness: 5, preferredRange: "mixed", targetPriority: "random" }
      },
      {
        hpThreshold: 66,
        name: "Tempest Unleashed",
        abilities: ["Thunder Slam", "Lightning Strike", "Static Shock"],
        visualChanges: { scale: 1.1, tint: "#00bfff", arenaModification: "lightning_floor" },
        behaviorModifiers: { aggressiveness: 7, preferredRange: "ranged", targetPriority: "highest_threat" }
      },
      {
        hpThreshold: 33,
        name: "Eye of the Storm",
        abilities: ["Lightning Strike", "Thunderclap", "Gust of Wind"],
        visualChanges: { scale: 1.2, tint: "#1e90ff", arenaModification: "storm_vortex" },
        behaviorModifiers: { aggressiveness: 9, preferredRange: "mixed", targetPriority: "lowest_hp" }
      }
    ],
    lairActions: [
      {
        name: "Chain Lightning",
        description: "Lightning arcs between creatures",
        triggerCondition: "turn_count",
        triggerValue: 2,
        cooldown: 2,
        effect: { type: "damage", damageDice: "3d6", damageType: "lightning", areaShape: "line", areaSize: 40, saveDC: 15, saveType: "DEX" },
        visualEffect: "chain_lightning"
      }
    ],
    legendaryActions: [
      { name: "Static Shock", cost: 1, description: "Lightning chains to nearby foes", effect: "damage:1d8+4:lightning:30" },
      { name: "Gust of Wind", cost: 1, description: "Pushes target back 2 hexes", effect: "control:push:10" },
      { name: "Thunderclap", cost: 3, description: "Massive AoE thunder damage", effect: "damage:3d6+4:thunder:aoe" }
    ],
    arenaRequirements: { minSize: 7, maxSize: 12, shape: "circular", features: [{ type: "pillar", count: 4, placement: "ring", destructible: true }], entranceCount: 1, escapeRoutes: true },
    lootTable: ["rare", "rare", "rare"],
    dialogueOnEngage: "The storm answers to none but me!",
    dialogueOnDefeat: "The tempest... subsides..."
  },
  "threshold-overlord": {
    monsterId: "threshold-overlord",
    name: "Threshold Overlord",
    cr: 15,
    phases: [
      {
        hpThreshold: 100,
        name: "Reality Anchor",
        abilities: ["Void Tendril", "Reality Tear"],
        visualChanges: {},
        behaviorModifiers: { aggressiveness: 5, preferredRange: "ranged", targetPriority: "highest_threat" }
      },
      {
        hpThreshold: 75,
        name: "Dimensional Rift",
        abilities: ["Void Tendril", "Reality Tear", "Psychic Scream"],
        visualChanges: { scale: 1.1, tint: "#4b0082", arenaModification: "void_rifts" },
        behaviorModifiers: { aggressiveness: 6, preferredRange: "mixed", targetPriority: "healers" }
      },
      {
        hpThreshold: 50,
        name: "Eldritch Ascension",
        abilities: ["Reality Tear", "Psychic Scream", "Summon Echo", "Warp Reality"],
        visualChanges: { scale: 1.2, tint: "#800080", arenaModification: "reality_fracture" },
        behaviorModifiers: { aggressiveness: 8, preferredRange: "mixed", targetPriority: "lowest_hp" }
      },
      {
        hpThreshold: 25,
        name: "Final Form",
        abilities: ["Reality Tear", "Psychic Scream", "Consume Essence", "Warp Reality"],
        visualChanges: { scale: 1.4, tint: "#ff00ff", arenaModification: "void_collapse" },
        behaviorModifiers: { aggressiveness: 10, preferredRange: "melee", targetPriority: "random" }
      }
    ],
    lairActions: [
      {
        name: "Reality Warp",
        description: "The arena shifts and warps",
        triggerCondition: "phase_change",
        cooldown: 1,
        effect: { type: "terrain", areaShape: "custom", areaSize: 60, saveDC: 17, saveType: "WIS" },
        visualEffect: "reality_warp"
      },
      {
        name: "Void Pulse",
        description: "A pulse of void energy damages all",
        triggerCondition: "hp_threshold",
        triggerValue: [75, 50, 25],
        cooldown: 1,
        effect: { type: "damage", damageDice: "4d6", damageType: "psychic", areaShape: "sphere", areaSize: 30, saveDC: 17, saveType: "INT" },
        visualEffect: "void_pulse"
      }
    ],
    legendaryActions: [
      { name: "Eldritch Blast", cost: 1, description: "Beam of void energy", effect: "damage:2d10+6:force:120" },
      { name: "Summon Echo", cost: 2, description: "Summons a shadow duplicate", effect: "summon:shadow:1" },
      { name: "Warp Reality", cost: 2, description: "Teleports and disorients all nearby", effect: "control:confused:1" },
      { name: "Consume Essence", cost: 3, description: "Life drain that heals the Overlord", effect: "damage:4d6+6:necrotic:heal" }
    ],
    arenaRequirements: { minSize: 8, maxSize: 14, shape: "throne", features: [{ type: "pillar", count: 6, placement: "ring", destructible: true }, { type: "interactive", count: 1, placement: "center", destructible: false }], entranceCount: 1, escapeRoutes: false },
    lootTable: ["legendary", "rare", "rare", "rare"],
    dialogueOnEngage: "You stand at the threshold of oblivion. There is no turning back.",
    dialogueOnDefeat: "The threshold... closes... but another... will open..."
  }
};
