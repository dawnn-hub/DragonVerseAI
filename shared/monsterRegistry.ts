export type CreatureSize = 'Tiny' | 'Small' | 'Medium' | 'Large' | 'Huge' | 'Gargantuan';
export type CreatureType = 'aberration' | 'beast' | 'celestial' | 'construct' | 'dragon' | 'elemental' | 'fey' | 'fiend' | 'giant' | 'humanoid' | 'monstrosity' | 'ooze' | 'plant' | 'undead';
export type Alignment = 'lawful good' | 'neutral good' | 'chaotic good' | 'lawful neutral' | 'true neutral' | 'chaotic neutral' | 'lawful evil' | 'neutral evil' | 'chaotic evil' | 'unaligned' | 'any alignment' | 'any evil alignment' | 'any chaotic alignment' | 'any non-good alignment' | 'any non-lawful alignment';
export type DamageType = 'acid' | 'bludgeoning' | 'cold' | 'fire' | 'force' | 'lightning' | 'necrotic' | 'piercing' | 'poison' | 'psychic' | 'radiant' | 'slashing' | 'thunder' | 'nonmagical';
export type Condition = 'blinded' | 'charmed' | 'deafened' | 'exhaustion' | 'frightened' | 'grappled' | 'incapacitated' | 'invisible' | 'paralyzed' | 'petrified' | 'poisoned' | 'prone' | 'restrained' | 'stunned' | 'unconscious';
export type Skill = 'acrobatics' | 'animal_handling' | 'arcana' | 'athletics' | 'deception' | 'history' | 'insight' | 'intimidation' | 'investigation' | 'medicine' | 'nature' | 'perception' | 'performance' | 'persuasion' | 'religion' | 'sleight_of_hand' | 'stealth' | 'survival';

export interface AbilityScores {
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
}

export interface Speed {
  walk: number;
  fly?: number;
  swim?: number;
  climb?: number;
  burrow?: number;
  hover?: boolean;
}

export interface Senses {
  darkvision?: number;
  blindsight?: number;
  tremorsense?: number;
  truesight?: number;
  passivePerception: number;
}

export interface MonsterAttack {
  name: string;
  damage: string;
  damageType: DamageType;
  toHit: number;
  range: { type: 'melee' | 'ranged' | 'thrown'; normal: number; long?: number };
  reach?: number;
  additionalEffects?: string;
}

export interface SpecialAbility {
  name: string;
  description: string;
  recharge?: string;
}

export interface LegendaryAction {
  name: string;
  description: string;
  cost: number;
}

export interface MonsterLore {
  description: string;
  habitat: string;
  behavior: string;
  tactics: string;
  weaknesses: string;
}

export interface MonsterRegistryEntry {
  id: string;
  name: string;
  size: CreatureSize;
  type: CreatureType;
  alignment: Alignment;
  armorClass: number;
  armorType?: string;
  hitPoints: number;
  hitDice: string;
  speed: Speed;
  abilityScores: AbilityScores;
  savingThrows?: Partial<Record<keyof AbilityScores, number>>;
  skills?: Partial<Record<Skill, number>>;
  damageResistances: DamageType[];
  damageImmunities: DamageType[];
  damageVulnerabilities: DamageType[];
  conditionImmunities: Condition[];
  senses: Senses;
  languages: string[];
  challengeRating: number;
  experiencePoints: number;
  attacks: MonsterAttack[];
  specialAbilities?: SpecialAbility[];
  legendaryActions?: LegendaryAction[];
  legendaryActionCount?: number;
  lairActions?: string[];
  lore: MonsterLore;
  spritePath: string;
  portraitPath: string;
}

function getAbilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

function crToXP(cr: number): number {
  const xpByCR: Record<number, number> = {
    0: 10, 0.125: 25, 0.25: 50, 0.5: 100,
    1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800,
    6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900,
    11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000,
    16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000,
    21: 33000, 22: 41000, 23: 50000, 24: 62000, 25: 75000,
    26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000
  };
  return xpByCR[cr] ?? 0;
}

export const MONSTER_REGISTRY: Record<string, MonsterRegistryEntry> = {
  goblin: {
    id: 'goblin',
    name: 'Goblin',
    size: 'Small',
    type: 'humanoid',
    alignment: 'neutral evil',
    armorClass: 15,
    armorType: 'leather armor, shield',
    hitPoints: 7,
    hitDice: '2d6',
    speed: { walk: 30 },
    abilityScores: { str: 8, dex: 14, con: 10, int: 10, wis: 8, cha: 8 },
    skills: { stealth: 6 },
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    conditionImmunities: [],
    senses: { darkvision: 60, passivePerception: 9 },
    languages: ['Common', 'Goblin'],
    challengeRating: 0.25,
    experiencePoints: crToXP(0.25),
    attacks: [
      { name: 'Scimitar', damage: '1d6+2', damageType: 'slashing', toHit: 4, range: { type: 'melee', normal: 5 } },
      { name: 'Shortbow', damage: '1d6+2', damageType: 'piercing', toHit: 4, range: { type: 'ranged', normal: 80, long: 320 } }
    ],
    specialAbilities: [
      { name: 'Nimble Escape', description: 'The goblin can take the Disengage or Hide action as a bonus action on each of its turns.' }
    ],
    lore: {
      description: 'Goblins are small, black-hearted, selfish humanoids that lair in caves, abandoned mines, despoiled dungeons, and other dismal settings. Individually weak, goblins gather in large—sometimes overwhelming—numbers.',
      habitat: 'Caves, mines, dungeons, forests, and other dark places away from civilization.',
      behavior: 'Goblins are cowardly and cruel, bullying weaker creatures and fleeing from stronger ones. They worship Maglubiyet, the Lord of Depths and Darkness.',
      tactics: 'Goblins prefer ambush tactics, attacking from hiding with ranged weapons. They use Nimble Escape to disengage and reposition when threatened.',
      weaknesses: 'Low hit points and poor Wisdom saves make them susceptible to fear effects and area damage.'
    },
    spritePath: 'isometric_goblin_warrior_sprite_clean.png',
    portraitPath: 'goblin_monster_portrait_clean.png'
  },

  skeleton: {
    id: 'skeleton',
    name: 'Skeleton',
    size: 'Medium',
    type: 'undead',
    alignment: 'lawful evil',
    armorClass: 13,
    armorType: 'armor scraps',
    hitPoints: 13,
    hitDice: '2d8+4',
    speed: { walk: 30 },
    abilityScores: { str: 10, dex: 14, con: 15, int: 6, wis: 8, cha: 5 },
    damageResistances: [],
    damageImmunities: ['poison'],
    damageVulnerabilities: ['bludgeoning'],
    conditionImmunities: ['exhaustion', 'poisoned'],
    senses: { darkvision: 60, passivePerception: 9 },
    languages: ['understands languages it knew in life but cannot speak'],
    challengeRating: 0.25,
    experiencePoints: crToXP(0.25),
    attacks: [
      { name: 'Shortsword', damage: '1d6+2', damageType: 'piercing', toHit: 4, range: { type: 'melee', normal: 5 } },
      { name: 'Shortbow', damage: '1d6+2', damageType: 'piercing', toHit: 4, range: { type: 'ranged', normal: 80, long: 320 } }
    ],
    lore: {
      description: 'Skeletons arise when animated by dark magic. They heed the summons of spellcasters who call them from their stony tombs and ancient battlefields, or rise of their own accord in places corrupted by death.',
      habitat: 'Crypts, tombs, dungeons, battlefields, and places of dark magic.',
      behavior: 'Mindless automatons that follow the commands of their creator. Without orders, they defend their territory or attack living creatures.',
      tactics: 'Skeletons fight with weapons they wielded in life. They feel no fear and attack relentlessly until destroyed.',
      weaknesses: 'Vulnerable to bludgeoning damage. Their bones shatter under heavy blows. Holy magic and radiant damage are particularly effective.'
    },
    spritePath: 'isometric_skeleton_warrior_sprite_clean.png',
    portraitPath: 'skeleton_monster_portrait_clean.png'
  },

  wolf: {
    id: 'wolf',
    name: 'Wolf',
    size: 'Medium',
    type: 'beast',
    alignment: 'unaligned',
    armorClass: 13,
    armorType: 'natural armor',
    hitPoints: 11,
    hitDice: '2d8+2',
    speed: { walk: 40 },
    abilityScores: { str: 12, dex: 15, con: 12, int: 3, wis: 12, cha: 6 },
    skills: { perception: 3, stealth: 4 },
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    conditionImmunities: [],
    senses: { passivePerception: 13 },
    languages: [],
    challengeRating: 0.25,
    experiencePoints: crToXP(0.25),
    attacks: [
      { name: 'Bite', damage: '2d4+2', damageType: 'piercing', toHit: 4, range: { type: 'melee', normal: 5 }, additionalEffects: 'Target must succeed on a DC 11 Strength saving throw or be knocked prone.' }
    ],
    specialAbilities: [
      { name: 'Keen Hearing and Smell', description: 'The wolf has advantage on Wisdom (Perception) checks that rely on hearing or smell.' },
      { name: 'Pack Tactics', description: 'The wolf has advantage on attack rolls against a creature if at least one of the wolf\'s allies is within 5 feet of the creature and the ally isn\'t incapacitated.' }
    ],
    lore: {
      description: 'Wolves are pack hunters known for their cunning and ferocity. They can be found throughout the wilderness, from frozen tundra to dense forests.',
      habitat: 'Forests, mountains, tundra, and grasslands. Anywhere prey can be found.',
      behavior: 'Wolves hunt in packs, using coordinated tactics to bring down larger prey. They are fiercely protective of pack members.',
      tactics: 'Wolves use Pack Tactics to gain advantage, flanking enemies and trying to knock them prone with their bites.',
      weaknesses: 'Wolves rely on their pack. Isolated wolves are much less dangerous. Fire and loud noises can frighten them.'
    },
    spritePath: 'isometric_wolf_predator_sprite_clean.png',
    portraitPath: 'wolf_beast_portrait_clean.png'
  },

  zombie: {
    id: 'zombie',
    name: 'Zombie',
    size: 'Medium',
    type: 'undead',
    alignment: 'neutral evil',
    armorClass: 8,
    hitPoints: 22,
    hitDice: '3d8+9',
    speed: { walk: 20 },
    abilityScores: { str: 13, dex: 6, con: 16, int: 3, wis: 6, cha: 5 },
    savingThrows: { wis: 0 },
    damageResistances: [],
    damageImmunities: ['poison'],
    damageVulnerabilities: [],
    conditionImmunities: ['poisoned'],
    senses: { darkvision: 60, passivePerception: 8 },
    languages: ['understands languages it knew in life but cannot speak'],
    challengeRating: 0.25,
    experiencePoints: crToXP(0.25),
    attacks: [
      { name: 'Slam', damage: '1d6+1', damageType: 'bludgeoning', toHit: 3, range: { type: 'melee', normal: 5 } }
    ],
    specialAbilities: [
      { name: 'Undead Fortitude', description: 'If damage reduces the zombie to 0 hit points, it must make a Constitution saving throw with a DC of 5 + the damage taken, unless the damage is radiant or from a critical hit. On a success, the zombie drops to 1 hit point instead.' }
    ],
    lore: {
      description: 'Zombies are undead corpses reanimated through dark and sinister magic. They shamble about, driven by an insatiable hunger for living flesh.',
      habitat: 'Graveyards, crypts, battlefields, and anywhere dark magic has been practiced.',
      behavior: 'Zombies are mindless, following the commands of their creator or wandering aimlessly until they sense living creatures.',
      tactics: 'Zombies attack directly, using their numbers to overwhelm opponents. They never retreat or show fear.',
      weaknesses: 'Slow speed and low AC make them easy targets. Radiant damage bypasses Undead Fortitude. Fire is also effective.'
    },
    spritePath: 'isometric_zombie_undead_sprite_clean.png',
    portraitPath: 'zombie_undead_portrait_clean.png'
  },

  orc: {
    id: 'orc',
    name: 'Orc',
    size: 'Medium',
    type: 'humanoid',
    alignment: 'chaotic evil',
    armorClass: 13,
    armorType: 'hide armor',
    hitPoints: 15,
    hitDice: '2d8+6',
    speed: { walk: 30 },
    abilityScores: { str: 16, dex: 12, con: 16, int: 7, wis: 11, cha: 10 },
    skills: { intimidation: 2 },
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    conditionImmunities: [],
    senses: { darkvision: 60, passivePerception: 10 },
    languages: ['Common', 'Orc'],
    challengeRating: 0.5,
    experiencePoints: crToXP(0.5),
    attacks: [
      { name: 'Greataxe', damage: '1d12+3', damageType: 'slashing', toHit: 5, range: { type: 'melee', normal: 5 } },
      { name: 'Javelin', damage: '1d6+3', damageType: 'piercing', toHit: 5, range: { type: 'thrown', normal: 30, long: 120 } }
    ],
    specialAbilities: [
      { name: 'Aggressive', description: 'As a bonus action, the orc can move up to its speed toward a hostile creature that it can see.' }
    ],
    lore: {
      description: 'Orcs are savage humanoids with stooped postures, low foreheads, and piggish faces. They worship Gruumsh, the one-eyed god of slaughter, and raid settlements for sport and plunder.',
      habitat: 'Mountains, caves, and wilderness. They establish war camps and fortified strongholds.',
      behavior: 'Orcs live for battle and conquest. They respect strength above all else and are constantly seeking worthy opponents.',
      tactics: 'Orcs use their Aggressive ability to close distance quickly, then attack with devastating greataxe strikes.',
      weaknesses: 'Low Intelligence and Wisdom make them susceptible to illusions and charm effects. They can be provoked into making tactical mistakes.'
    },
    spritePath: 'isometric_orc_warrior_sprite_clean.png',
    portraitPath: 'orc_warrior_portrait.png'
  },

  spider: {
    id: 'spider',
    name: 'Giant Spider',
    size: 'Large',
    type: 'beast',
    alignment: 'unaligned',
    armorClass: 14,
    armorType: 'natural armor',
    hitPoints: 26,
    hitDice: '4d10+4',
    speed: { walk: 30, climb: 30 },
    abilityScores: { str: 14, dex: 16, con: 12, int: 2, wis: 11, cha: 4 },
    skills: { stealth: 7 },
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    conditionImmunities: [],
    senses: { blindsight: 10, darkvision: 60, passivePerception: 10 },
    languages: [],
    challengeRating: 1,
    experiencePoints: crToXP(1),
    attacks: [
      { name: 'Bite', damage: '1d8+3', damageType: 'piercing', toHit: 5, range: { type: 'melee', normal: 5 }, additionalEffects: 'Plus 2d8 poison damage. Target must make DC 11 Constitution save or be poisoned for 1 hour. If save fails by 5+, target is paralyzed while poisoned.' },
      { name: 'Web', damage: '0', damageType: 'bludgeoning', toHit: 5, range: { type: 'ranged', normal: 30, long: 60 }, additionalEffects: 'Target is restrained by webbing. As an action, restrained target can make DC 12 Strength check to break free.' }
    ],
    specialAbilities: [
      { name: 'Spider Climb', description: 'The spider can climb difficult surfaces, including upside down on ceilings, without needing to make an ability check.' },
      { name: 'Web Sense', description: 'While in contact with a web, the spider knows the exact location of any other creature in contact with the same web.' },
      { name: 'Web Walker', description: 'The spider ignores movement restrictions caused by webbing.' }
    ],
    lore: {
      description: 'Giant spiders are massive arachnids that spin elaborate webs in dark places. Their venomous bite can paralyze prey, making them terrifying ambush predators.',
      habitat: 'Caves, dungeons, forests, and any dark location where they can spin webs.',
      behavior: 'Giant spiders are patient hunters, waiting in their webs for vibrations that signal trapped prey. They are territorial and aggressive.',
      tactics: 'Spiders use Web to restrain targets, then close in for venomous bites. They prefer ceilings and walls for ambush positions.',
      weaknesses: 'Fire destroys webs easily. Their reliance on webs makes them less effective in open areas. Poison immunity negates their venom.'
    },
    spritePath: 'isometric_giant_spider_sprite_clean.png',
    portraitPath: 'giant_spider_portrait_clean.png'
  },

  bugbear: {
    id: 'bugbear',
    name: 'Bugbear',
    size: 'Medium',
    type: 'humanoid',
    alignment: 'chaotic evil',
    armorClass: 16,
    armorType: 'hide armor, shield',
    hitPoints: 27,
    hitDice: '5d8+5',
    speed: { walk: 30 },
    abilityScores: { str: 15, dex: 14, con: 13, int: 8, wis: 11, cha: 9 },
    skills: { stealth: 6, survival: 2 },
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    conditionImmunities: [],
    senses: { darkvision: 60, passivePerception: 10 },
    languages: ['Common', 'Goblin'],
    challengeRating: 1,
    experiencePoints: crToXP(1),
    attacks: [
      { name: 'Morningstar', damage: '2d8+2', damageType: 'piercing', toHit: 4, range: { type: 'melee', normal: 5 }, reach: 5 },
      { name: 'Javelin', damage: '1d6+2', damageType: 'piercing', toHit: 4, range: { type: 'thrown', normal: 30, long: 120 } }
    ],
    specialAbilities: [
      { name: 'Brute', description: 'A melee weapon deals one extra die of its damage when the bugbear hits with it (included in the attack).' },
      { name: 'Surprise Attack', description: 'If the bugbear surprises a creature and hits it with an attack during the first round of combat, the target takes an extra 7 (2d6) damage from the attack.' }
    ],
    lore: {
      description: 'Bugbears are hairy goblinoids that are born for battle and mayhem. They survive by raiding and hunting, and are fond of ambushing their quarry.',
      habitat: 'Forests, caves, ruins, and goblin territories where they serve as enforcers.',
      behavior: 'Bugbears are lazy but violent, preferring to let goblins do menial work while they hunt and fight. They enjoy bullying smaller creatures.',
      tactics: 'Bugbears use stealth to set up ambushes, striking for massive Surprise Attack damage. They target isolated enemies first.',
      weaknesses: 'Their laziness means they rarely prepare properly. Creatures immune to surprise negate their best ability.'
    },
    spritePath: 'isometric_bugbear_warrior_sprite_clean.png',
    portraitPath: 'bugbear_monster_portrait_clean.png'
  },

  ogre: {
    id: 'ogre',
    name: 'Ogre',
    size: 'Large',
    type: 'giant',
    alignment: 'chaotic evil',
    armorClass: 11,
    armorType: 'hide armor',
    hitPoints: 59,
    hitDice: '7d10+21',
    speed: { walk: 40 },
    abilityScores: { str: 19, dex: 8, con: 16, int: 5, wis: 7, cha: 7 },
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    conditionImmunities: [],
    senses: { darkvision: 60, passivePerception: 8 },
    languages: ['Common', 'Giant'],
    challengeRating: 2,
    experiencePoints: crToXP(2),
    attacks: [
      { name: 'Greatclub', damage: '2d8+4', damageType: 'bludgeoning', toHit: 6, range: { type: 'melee', normal: 5 }, reach: 5 },
      { name: 'Javelin', damage: '2d6+4', damageType: 'piercing', toHit: 6, range: { type: 'thrown', normal: 30, long: 120 } }
    ],
    lore: {
      description: 'Ogres are hulking giants notorious for their quick tempers and voracious appetites. They hunt anything they can catch and eat anything they can kill.',
      habitat: 'Hills, mountains, caves, and ruins. They often serve more powerful creatures as minions.',
      behavior: 'Ogres are dimwitted but dangerous. They solve most problems through brute force and are easily manipulated by smarter creatures.',
      tactics: 'Ogres charge into battle, swinging their massive clubs. They focus on the nearest enemy and rarely use complex tactics.',
      weaknesses: 'Low Intelligence and Wisdom make them vulnerable to illusions, charm effects, and tactical misdirection. Their low AC makes them easy to hit.'
    },
    spritePath: 'isometric_ogre_giant_sprite_clean.png',
    portraitPath: 'ogre_giant_portrait_clean.png'
  },

  troll: {
    id: 'troll',
    name: 'Troll',
    size: 'Large',
    type: 'giant',
    alignment: 'chaotic evil',
    armorClass: 15,
    armorType: 'natural armor',
    hitPoints: 84,
    hitDice: '8d10+40',
    speed: { walk: 30 },
    abilityScores: { str: 18, dex: 13, con: 20, int: 7, wis: 9, cha: 7 },
    skills: { perception: 2 },
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    conditionImmunities: [],
    senses: { darkvision: 60, passivePerception: 12 },
    languages: ['Giant'],
    challengeRating: 5,
    experiencePoints: crToXP(5),
    attacks: [
      { name: 'Bite', damage: '1d6+4', damageType: 'piercing', toHit: 7, range: { type: 'melee', normal: 5 }, reach: 5 },
      { name: 'Claw', damage: '2d6+4', damageType: 'slashing', toHit: 7, range: { type: 'melee', normal: 5 }, reach: 5 }
    ],
    specialAbilities: [
      { name: 'Keen Smell', description: 'The troll has advantage on Wisdom (Perception) checks that rely on smell.' },
      { name: 'Regeneration', description: 'The troll regains 10 hit points at the start of its turn. If the troll takes acid or fire damage, this trait doesn\'t function at the start of the troll\'s next turn. The troll dies only if it starts its turn with 0 hit points and doesn\'t regenerate.' }
    ],
    lore: {
      description: 'Trolls are fearsome giants known for their incredible regenerative abilities. Even severed limbs continue to fight independently, reattaching when possible.',
      habitat: 'Swamps, caves, forests, and underground. They prefer damp environments.',
      behavior: 'Trolls are driven by endless hunger. They are territorial and attack anything that enters their domain.',
      tactics: 'Trolls rely on their regeneration to outlast opponents, making multiple claw and bite attacks. They retreat only from fire.',
      weaknesses: 'Fire and acid damage prevents regeneration. This is the only reliable way to kill a troll permanently.'
    },
    spritePath: 'isometric_troll_monster_sprite_clean.png',
    portraitPath: 'troll_monster_portrait_clean.png'
  },

  wight: {
    id: 'wight',
    name: 'Wight',
    size: 'Medium',
    type: 'undead',
    alignment: 'neutral evil',
    armorClass: 14,
    armorType: 'studded leather',
    hitPoints: 45,
    hitDice: '6d8+18',
    speed: { walk: 30 },
    abilityScores: { str: 15, dex: 14, con: 16, int: 10, wis: 13, cha: 15 },
    skills: { perception: 3, stealth: 4 },
    damageResistances: ['necrotic', 'nonmagical'],
    damageImmunities: ['poison'],
    damageVulnerabilities: [],
    conditionImmunities: ['exhaustion', 'poisoned'],
    senses: { darkvision: 60, passivePerception: 13 },
    languages: ['languages it knew in life'],
    challengeRating: 3,
    experiencePoints: crToXP(3),
    attacks: [
      { name: 'Longsword', damage: '1d10+2', damageType: 'slashing', toHit: 4, range: { type: 'melee', normal: 5 } },
      { name: 'Life Drain', damage: '1d6+2', damageType: 'necrotic', toHit: 4, range: { type: 'melee', normal: 5 }, additionalEffects: 'Target must succeed on DC 13 Constitution save or its HP maximum is reduced by damage taken. Target dies if reduced to 0 HP maximum. Reduction lasts until long rest. Humanoid slain rises as zombie under wight\'s control.' },
      { name: 'Longbow', damage: '1d8+2', damageType: 'piercing', toHit: 4, range: { type: 'ranged', normal: 150, long: 600 } }
    ],
    specialAbilities: [
      { name: 'Sunlight Sensitivity', description: 'While in sunlight, the wight has disadvantage on attack rolls, as well as on Wisdom (Perception) checks that rely on sight.' }
    ],
    lore: {
      description: 'Wights are undead warriors driven by hatred for all living things. They possess a dark intelligence and lead lesser undead in service to evil.',
      habitat: 'Crypts, tombs, ruins, and dungeons. They often command legions of zombies and skeletons.',
      behavior: 'Wights retain memories of their mortal lives and use tactical thinking. They are ambitious and seek to expand their undead armies.',
      tactics: 'Wights use Life Drain to weaken enemies and create new zombie servants. They coordinate with undead minions effectively.',
      weaknesses: 'Sunlight impairs their abilities. Radiant damage is particularly effective. They cannot drain life from constructs or undead.'
    },
    spritePath: 'isometric_wight_undead_sprite_clean.png',
    portraitPath: 'wight_undead_portrait_clean.png'
  },

  wraith: {
    id: 'wraith',
    name: 'Wraith',
    size: 'Medium',
    type: 'undead',
    alignment: 'neutral evil',
    armorClass: 13,
    hitPoints: 67,
    hitDice: '9d8+27',
    speed: { walk: 0, fly: 60, hover: true },
    abilityScores: { str: 6, dex: 16, con: 16, int: 12, wis: 14, cha: 15 },
    damageResistances: ['acid', 'cold', 'fire', 'lightning', 'thunder', 'nonmagical'],
    damageImmunities: ['necrotic', 'poison'],
    damageVulnerabilities: [],
    conditionImmunities: ['charmed', 'exhaustion', 'grappled', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained'],
    senses: { darkvision: 60, passivePerception: 12 },
    languages: ['languages it knew in life'],
    challengeRating: 5,
    experiencePoints: crToXP(5),
    attacks: [
      { name: 'Life Drain', damage: '4d8+3', damageType: 'necrotic', toHit: 6, range: { type: 'melee', normal: 5 }, additionalEffects: 'Target must succeed on DC 14 Constitution save or its HP maximum is reduced by damage taken. Target dies if reduced to 0 HP maximum. Reduction lasts until long rest.' }
    ],
    specialAbilities: [
      { name: 'Incorporeal Movement', description: 'The wraith can move through other creatures and objects as if they were difficult terrain. It takes 5 (1d10) force damage if it ends its turn inside an object.' },
      { name: 'Sunlight Sensitivity', description: 'While in sunlight, the wraith has disadvantage on attack rolls, as well as on Wisdom (Perception) checks that rely on sight.' },
      { name: 'Create Specter', description: 'The wraith targets a humanoid within 10 feet that has been dead for no longer than 1 minute and died violently. The target\'s spirit rises as a specter in the space of its corpse or in the nearest unoccupied space. The specter is under the wraith\'s control.' }
    ],
    lore: {
      description: 'A wraith is malice incarnate, the twisted soul of a humanoid who embraced evil in life and now exists only to spread suffering.',
      habitat: 'Haunted ruins, crypts, battlefields, and places of great tragedy. They shun sunlight.',
      behavior: 'Wraiths are driven by hatred and envy of the living. They seek to drain life force and create more undead servants.',
      tactics: 'Wraiths use their incorporeal movement to pass through walls and attack from unexpected angles. They create specters from fallen foes.',
      weaknesses: 'Sunlight impairs them. Radiant damage is their greatest weakness. Force damage affects them even when incorporeal.'
    },
    spritePath: 'isometric_wraith_ghost_sprite_clean.png',
    portraitPath: 'wraith_specter_portrait_clean.png'
  },

  bandit: {
    id: 'bandit',
    name: 'Bandit',
    size: 'Medium',
    type: 'humanoid',
    alignment: 'any non-lawful alignment',
    armorClass: 12,
    armorType: 'leather armor',
    hitPoints: 11,
    hitDice: '2d8+2',
    speed: { walk: 30 },
    abilityScores: { str: 11, dex: 12, con: 12, int: 10, wis: 10, cha: 10 },
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    conditionImmunities: [],
    senses: { passivePerception: 10 },
    languages: ['Common'],
    challengeRating: 0.125,
    experiencePoints: crToXP(0.125),
    attacks: [
      { name: 'Scimitar', damage: '1d6+1', damageType: 'slashing', toHit: 3, range: { type: 'melee', normal: 5 } },
      { name: 'Light Crossbow', damage: '1d8+1', damageType: 'piercing', toHit: 3, range: { type: 'ranged', normal: 80, long: 320 } }
    ],
    lore: {
      description: 'Bandits rove in gangs and are sometimes led by thugs, veterans, or spellcasters. Not all bandits are evil. Oppression, drought, disease, or famine can often drive otherwise honest folk to lives of banditry.',
      habitat: 'Roads, forests, and wilderness areas. They establish hidden camps and prey on travelers.',
      behavior: 'Bandits value coin above all else. Some have honor among thieves while others are ruthless cutthroats.',
      tactics: 'Bandits prefer ambushes and overwhelming numbers. They flee when outmatched and surrender when cornered.',
      weaknesses: 'Poor equipment and training. They lack discipline and will often scatter when their leader falls.'
    },
    spritePath: 'isometric_bandit_rogue_sprite_clean.png',
    portraitPath: 'bandit_rogue_portrait.png'
  },

  bandit_captain: {
    id: 'bandit_captain',
    name: 'Bandit Captain',
    size: 'Medium',
    type: 'humanoid',
    alignment: 'any non-lawful alignment',
    armorClass: 15,
    armorType: 'studded leather',
    hitPoints: 65,
    hitDice: '10d8+20',
    speed: { walk: 30 },
    abilityScores: { str: 15, dex: 16, con: 14, int: 14, wis: 11, cha: 14 },
    savingThrows: { str: 4, dex: 5, wis: 2 },
    skills: { athletics: 4, deception: 4 },
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    conditionImmunities: [],
    senses: { passivePerception: 10 },
    languages: ['Common', 'one other language'],
    challengeRating: 2,
    experiencePoints: crToXP(2),
    attacks: [
      { name: 'Scimitar', damage: '1d6+3', damageType: 'slashing', toHit: 5, range: { type: 'melee', normal: 5 } },
      { name: 'Dagger', damage: '1d4+3', damageType: 'piercing', toHit: 5, range: { type: 'thrown', normal: 20, long: 60 } }
    ],
    specialAbilities: [
      { name: 'Multiattack', description: 'The captain makes three melee attacks: two with its scimitar and one with its dagger. Or the captain makes two ranged attacks with its daggers.' },
      { name: 'Parry', description: 'The captain adds 2 to its AC against one melee attack that would hit it. To do so, the captain must see the attacker and be wielding a melee weapon.' }
    ],
    lore: {
      description: 'Bandit captains are cunning leaders who command groups of bandits through strength, charisma, and ruthless pragmatism. They often have colorful histories and infamous reputations.',
      habitat: 'Leads bandit gangs from hidden strongholds in forests, caves, or abandoned structures.',
      behavior: 'Bandit captains are shrewd tacticians who know when to fight and when to parley. They maintain control through a mix of fear and reward.',
      tactics: 'Captains use Multiattack for devastating offense and Parry for defense. They coordinate their gang effectively and lead from the front.',
      weaknesses: 'Taking down the captain often causes the gang to scatter. They can be bribed or negotiated with if offered enough gold.'
    },
    spritePath: 'isometric_bandit_captain_sprite_clean.png',
    portraitPath: 'bandit_captain_portrait_clean.png'
  },

  dire_wolf: {
    id: 'dire_wolf',
    name: 'Dire Wolf',
    size: 'Large',
    type: 'beast',
    alignment: 'unaligned',
    armorClass: 14,
    armorType: 'natural armor',
    hitPoints: 37,
    hitDice: '5d10+10',
    speed: { walk: 50 },
    abilityScores: { str: 17, dex: 15, con: 15, int: 3, wis: 12, cha: 7 },
    skills: { perception: 3, stealth: 4 },
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    conditionImmunities: [],
    senses: { passivePerception: 13 },
    languages: [],
    challengeRating: 1,
    experiencePoints: crToXP(1),
    attacks: [
      { name: 'Bite', damage: '2d6+3', damageType: 'piercing', toHit: 5, range: { type: 'melee', normal: 5 }, additionalEffects: 'Target must succeed on a DC 13 Strength saving throw or be knocked prone.' }
    ],
    specialAbilities: [
      { name: 'Keen Hearing and Smell', description: 'The wolf has advantage on Wisdom (Perception) checks that rely on hearing or smell.' },
      { name: 'Pack Tactics', description: 'The wolf has advantage on an attack roll against a creature if at least one of the wolf\'s allies is within 5 feet of the creature and the ally isn\'t incapacitated.' }
    ],
    lore: {
      description: 'Dire wolves are prehistoric wolves of enormous size and ferocity. They are apex predators that hunt in coordinated packs.',
      habitat: 'Forests, mountains, tundra, and other wilderness areas. They roam vast territories.',
      behavior: 'Dire wolves are intelligent pack hunters. The alpha leads the pack and coordinates complex hunting strategies.',
      tactics: 'Dire wolves use Pack Tactics aggressively, flanking prey and knocking them prone for the pack to finish.',
      weaknesses: 'Like wolves, they can be frightened by fire. Killing the alpha may cause the pack to flee.'
    },
    spritePath: 'isometric_dire_wolf_sprite_clean.png',
    portraitPath: 'dire_wolf_beast_portrait_clean.png'
  },

  owlbear: {
    id: 'owlbear',
    name: 'Owlbear',
    size: 'Large',
    type: 'monstrosity',
    alignment: 'unaligned',
    armorClass: 13,
    armorType: 'natural armor',
    hitPoints: 59,
    hitDice: '7d10+21',
    speed: { walk: 40 },
    abilityScores: { str: 20, dex: 12, con: 17, int: 3, wis: 12, cha: 7 },
    skills: { perception: 3 },
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    conditionImmunities: [],
    senses: { darkvision: 60, passivePerception: 13 },
    languages: [],
    challengeRating: 3,
    experiencePoints: crToXP(3),
    attacks: [
      { name: 'Beak', damage: '1d10+5', damageType: 'piercing', toHit: 7, range: { type: 'melee', normal: 5 }, reach: 5 },
      { name: 'Claws', damage: '2d8+5', damageType: 'slashing', toHit: 7, range: { type: 'melee', normal: 5 }, reach: 5 }
    ],
    specialAbilities: [
      { name: 'Keen Sight and Smell', description: 'The owlbear has advantage on Wisdom (Perception) checks that rely on sight or smell.' },
      { name: 'Multiattack', description: 'The owlbear makes two attacks: one with its beak and one with its claws.' }
    ],
    lore: {
      description: 'An owlbear\'s screech echoes through dark valleys and fills prey with terror. This ferocious predator combines the physical features of a giant owl and a bear.',
      habitat: 'Dense forests, caves, and wooded hills. They are fiercely territorial.',
      behavior: 'Owlbears are aggressive and attack almost anything that moves. They are difficult to domesticate but some manage it.',
      tactics: 'Owlbears charge aggressively, using their Multiattack to deal massive damage. They fight to the death when defending territory.',
      weaknesses: 'Their low Intelligence makes them predictable. They can be lured with food or distracted. Fire may cause them to hesitate.'
    },
    spritePath: 'isometric_owlbear_creature_sprite_clean.png',
    portraitPath: 'owlbear_creature_portrait_clean.png'
  },

  ghoul: {
    id: 'ghoul',
    name: 'Ghoul',
    size: 'Medium',
    type: 'undead',
    alignment: 'chaotic evil',
    armorClass: 12,
    hitPoints: 22,
    hitDice: '5d8',
    speed: { walk: 30 },
    abilityScores: { str: 13, dex: 15, con: 10, int: 7, wis: 10, cha: 6 },
    damageResistances: [],
    damageImmunities: ['poison'],
    damageVulnerabilities: [],
    conditionImmunities: ['charmed', 'exhaustion', 'poisoned'],
    senses: { darkvision: 60, passivePerception: 10 },
    languages: ['Common'],
    challengeRating: 1,
    experiencePoints: crToXP(1),
    attacks: [
      { name: 'Bite', damage: '2d6+2', damageType: 'piercing', toHit: 2, range: { type: 'melee', normal: 5 } },
      { name: 'Claws', damage: '2d4+2', damageType: 'slashing', toHit: 4, range: { type: 'melee', normal: 5 }, additionalEffects: 'Target must succeed on DC 10 Constitution save or be paralyzed for 1 minute. Target can repeat save at end of each turn. Elves are immune to this paralysis.' }
    ],
    lore: {
      description: 'Ghouls roam the night in packs, driven by an insatiable hunger for humanoid flesh. Their touch causes paralysis, making them terrifying to face.',
      habitat: 'Graveyards, crypts, battlefields, and sewers. They lurk wherever corpses can be found.',
      behavior: 'Ghouls retain some intelligence from life but are driven mad by hunger. They remember enough to speak but are consumed by their craving.',
      tactics: 'Ghouls swarm targets, using their claws to paralyze prey. Once paralyzed, victims are helpless as the pack feeds.',
      weaknesses: 'Elves are immune to ghoul paralysis. Radiant damage is effective. Turn Undead can scatter them.'
    },
    spritePath: 'isometric_ghoul_undead_sprite_clean.png',
    portraitPath: 'ghoul_undead_portrait_clean.png'
  },

  fire_elemental: {
    id: 'fire_elemental',
    name: 'Fire Elemental',
    size: 'Large',
    type: 'elemental',
    alignment: 'true neutral',
    armorClass: 13,
    hitPoints: 102,
    hitDice: '12d10+36',
    speed: { walk: 50 },
    abilityScores: { str: 10, dex: 17, con: 16, int: 6, wis: 10, cha: 7 },
    damageResistances: ['bludgeoning', 'piercing', 'slashing'],
    damageImmunities: ['fire', 'poison'],
    damageVulnerabilities: ['cold'],
    conditionImmunities: ['exhaustion', 'grappled', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'unconscious'],
    senses: { darkvision: 60, passivePerception: 10 },
    languages: ['Ignan'],
    challengeRating: 5,
    experiencePoints: crToXP(5),
    attacks: [
      { name: 'Touch', damage: '2d6+3', damageType: 'fire', toHit: 6, range: { type: 'melee', normal: 5 }, additionalEffects: 'Target ignites, taking 1d10 fire damage at start of each turn until someone takes an action to douse the flames.' }
    ],
    specialAbilities: [
      { name: 'Fire Form', description: 'The elemental can move through a space as narrow as 1 inch wide without squeezing. A creature that touches the elemental or hits it with a melee attack while within 5 feet takes 1d10 fire damage.' },
      { name: 'Illumination', description: 'The elemental sheds bright light in a 30-foot radius and dim light for an additional 30 feet.' },
      { name: 'Water Susceptibility', description: 'For every 5 feet the elemental moves in water or for every gallon of water splashed on it, it takes 1 cold damage.' }
    ],
    lore: {
      description: 'A living pillar of flame that burns everything it touches. Fire elementals are beings of pure destruction summoned from the Elemental Plane of Fire.',
      habitat: 'Volcanic regions, areas of magical fire, summoning circles.',
      behavior: 'Fire elementals spread flames wherever they go. They are drawn to combustible materials and living creatures.',
      tactics: 'Attacks relentlessly, setting targets ablaze. Uses its Fire Form to damage melee attackers. Avoids water at all costs.',
      weaknesses: 'Vulnerable to cold damage. Water causes damage. Cannot cross bodies of water.'
    },
    spritePath: 'isometric_wraith_undead_sprite_clean.png',
    portraitPath: 'wraith_undead_portrait_clean.png'
  },

  shadow: {
    id: 'shadow',
    name: 'Shadow',
    size: 'Medium',
    type: 'undead',
    alignment: 'chaotic evil',
    armorClass: 12,
    hitPoints: 16,
    hitDice: '3d8+3',
    speed: { walk: 40 },
    abilityScores: { str: 6, dex: 14, con: 13, int: 6, wis: 10, cha: 8 },
    damageResistances: ['acid', 'cold', 'fire', 'lightning', 'thunder', 'bludgeoning', 'piercing', 'slashing'],
    damageImmunities: ['necrotic', 'poison'],
    damageVulnerabilities: ['radiant'],
    conditionImmunities: ['exhaustion', 'frightened', 'grappled', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained'],
    senses: { darkvision: 60, passivePerception: 10 },
    languages: [],
    challengeRating: 0.5,
    experiencePoints: crToXP(0.5),
    attacks: [
      { name: 'Strength Drain', damage: '2d6+2', damageType: 'necrotic', toHit: 4, range: { type: 'melee', normal: 5 }, additionalEffects: 'Target\'s Strength score is reduced by 1d4. Target dies if Strength is reduced to 0. Reduction lasts until finishing a short or long rest.' }
    ],
    specialAbilities: [
      { name: 'Amorphous', description: 'The shadow can move through a space as narrow as 1 inch wide without squeezing.' },
      { name: 'Shadow Stealth', description: 'While in dim light or darkness, the shadow can take the Hide action as a bonus action.' },
      { name: 'Sunlight Weakness', description: 'While in sunlight, the shadow has disadvantage on attack rolls, ability checks, and saving throws.' }
    ],
    lore: {
      description: 'Creatures of living darkness, shadows are formed from the essence of creatures slain by other shadows or powerful necromancy.',
      habitat: 'Dark places, cursed ruins, sites of great evil.',
      behavior: 'Shadows lurk in darkness, emerging to drain the strength of living creatures. They are drawn to strong life forces.',
      tactics: 'Uses Shadow Stealth to approach unseen, then drains Strength. A creature killed by a shadow rises as a new shadow in 1d4 hours.',
      weaknesses: 'Vulnerable to radiant damage. Sunlight severely weakens them. Turn Undead can repel them.'
    },
    spritePath: 'isometric_skeleton_warrior_sprite_clean.png',
    portraitPath: 'skeleton_warrior_portrait_clean.png'
  }
};

// Original low-threat quest variants for adventurers travelling without a party.
// Use a separate template ID so the bestiary and XP ledger retain the variant.
export const QUEST_VARIANTS: Record<string,string> = {
  mage:"bandit", spiderling:"spider", goblin_scout:"goblin", battered_armor:"skeleton", cave_rat:"wolf"
};
for (const [id, name, attack, type] of [
  ["spiderling","Giant Spider Hatchling","Bite","beast"],
  ["goblin_scout","Goblin Lookout","Knife","humanoid"],
  ["battered_armor","Battered Animated Armor","Slam","construct"],
  ["cave_rat","Cave Creature: Tunnel Rat","Bite","beast"]
] as const) {
  const base = MONSTER_REGISTRY[QUEST_VARIANTS[id]];
  MONSTER_REGISTRY[id] = {
    ...base,id,name,type, hitPoints:5, hitDice:"2d4", armorClass:12, size:"Tiny",
    challengeRating:0.125, experiencePoints:25, specialAbilities:[],
    abilityScores:{str:10,dex:12,con:10,int:5,wis:10,cha:5},
    attacks:[{name:attack, damage:"1d4+1", damageType:attack==="Slam"?"bludgeoning":"piercing",
      toHit:3, range:{type:"melee",normal:5}}],
    lore:{...base.lore,description:name+" guards the outskirts of the quest area.", tactics:"Closes to melee range."}
  };
}

export function getMonsterById(id: string): MonsterRegistryEntry | undefined {
  return MONSTER_REGISTRY[id];
}

export function getMonstersByType(type: CreatureType): MonsterRegistryEntry[] {
  return Object.values(MONSTER_REGISTRY).filter(m => m.type === type);
}

export function getMonstersByCR(minCR: number, maxCR: number): MonsterRegistryEntry[] {
  return Object.values(MONSTER_REGISTRY).filter(m => m.challengeRating >= minCR && m.challengeRating <= maxCR);
}

export function getMonsterSpritePath(id: string): string {
  const monster = MONSTER_REGISTRY[id];
  return monster?.spritePath ?? 'isometric_goblin_warrior_sprite_clean.png';
}

export function getMonsterPortraitPath(id: string): string {
  const monster = MONSTER_REGISTRY[id];
  return monster?.portraitPath ?? 'goblin_monster_portrait_clean.png';
}

export function getAllMonsterIds(): string[] {
  return Object.keys(MONSTER_REGISTRY);
}

export function convertRegistryToCombatEnemy(id: string, monster:MonsterRegistryEntry|undefined=MONSTER_REGISTRY[id]): {
  templateId: string;
  name: string;
  maxHp: number;
  currentHp: number;
  temporaryHp: number;
  ac: number;
  speed: number;
  spriteType: string;
  portraitUrl: string;
  attacks: { name: string; damage: string; toHit: number; range: { type: string; normal: number; long?: number } }[];
  cr: number;
  creatureType: string;
  resistances: string[];
  immunities: string[];
  vulnerabilities: string[];
  conditionImmunities: string[];
  skipCreatureTypeDefaults: boolean;
} | undefined {
  if (!monster) return undefined;

  return {
    templateId: id,
    name: monster.name,
    maxHp: monster.hitPoints,
    currentHp: monster.hitPoints,
    temporaryHp: 0,
    ac: monster.armorClass,
    speed: monster.speed.walk,
    spriteType: `enemy_${QUEST_VARIANTS[id] ?? id}`,
    portraitUrl: `/attached_assets/generated_images/${monster.portraitPath}`,
    attacks: monster.attacks.map(a => ({
      name: a.name,
      damage: a.damage,
      toHit: a.toHit,
      range: { type: a.range.type, normal: a.range.normal, long: a.range.long }
    })),
    cr: monster.challengeRating,
    creatureType: monster.type,
    resistances: monster.damageResistances,
    immunities: monster.damageImmunities,
    vulnerabilities: monster.damageVulnerabilities,
    conditionImmunities: monster.conditionImmunities,
    skipCreatureTypeDefaults: true
  };
}

export function convertRegistryToTravelMonster(id: string): { name: string; hp: number; ac: number; cr: number } | undefined {
  const monster = MONSTER_REGISTRY[id];
  if (!monster) return undefined;

  return {
    name: monster.name,
    hp: monster.hitPoints,
    ac: monster.armorClass,
    cr: monster.challengeRating
  };
}
