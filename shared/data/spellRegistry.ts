// Unified Spell Registry - Single Source of Truth for All Spell Effects
// This consolidates all spell data including damage, healing, saves, and conditions

// ============= SPELL TYPES =============
export type SpellEffectType = 'damage' | 'healing' | 'buff' | 'debuff' | 'utility' | 'summon' | 'control';
export type SpellDamageType = 'fire' | 'cold' | 'lightning' | 'thunder' | 'acid' | 'poison' | 'necrotic' | 'radiant' | 'force' | 'psychic' | 'bludgeoning' | 'piercing' | 'slashing';
export type SaveType = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
export type SpellSchool = 'abjuration' | 'conjuration' | 'divination' | 'enchantment' | 'evocation' | 'illusion' | 'necromancy' | 'transmutation';
export type AreaOfEffectType = 'sphere' | 'cone' | 'line' | 'cube' | 'cylinder' | 'square';

// ============= SPELL EFFECT INTERFACE =============
export interface SpellDamage {
  dice: number;
  sides: number;
  bonus?: number;
  type: SpellDamageType;
  perLevel?: { dice: number; sides: number };
}

export interface SpellHealing {
  dice: number;
  sides: number;
  bonus?: number;
  perLevel?: { dice: number; sides: number };
}

export interface AreaOfEffect {
  type: AreaOfEffectType;
  size: number;
}

export interface SpellRegistryEntry {
  id: string;
  name: string;
  type: SpellEffectType;
  level: number;
  school: SpellSchool;
  castingTime?: string;
  ritual?: boolean;
  concentration?: boolean;
  duration?: number; // in rounds (-1 for permanent/until dispelled, 0 for instant)
  attackType?: 'melee' | 'ranged' | 'none';
  autoHit?: boolean; // Spell automatically hits (e.g., Magic Missile) - no attack roll needed
  save?: SaveType;
  saveHalf?: boolean;
  damage?: SpellDamage;
  healing?: SpellHealing;
  condition?: string;
  conditionDuration?: number;
  areaOfEffect?: AreaOfEffect;
  range?: string;
  selfOnly?: boolean;
  targetType?: 'creature' | 'self' | 'area' | 'object';
  components?: { v?: boolean; s?: boolean; m?: string };
  description?: string;
}

// Helper to create slug from spell name
function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
}

// ============= CANTRIPS (LEVEL 0) =============
const CANTRIPS: SpellRegistryEntry[] = [
  {
    id:"create-bonfire",name:"Create Bonfire",type:"damage",level:0,school:"conjuration",
    concentration:true,duration:10,save:"dex",damage:{dice:1,sides:8,type:"fire"},
    areaOfEffect:{type:"cube",size:5},range:"60 feet",targetType:"area",components:{v:true,s:true},
    description:"Place a bonfire on a visible hex. Creatures save against fire damage on creation, entry and turn end."
  },
  {
    id: 'fire-bolt',
    name: 'Fire Bolt',
    type: 'damage',
    level: 0,
    school: 'evocation',
    attackType: 'ranged',
    damage: { dice: 1, sides: 10, type: 'fire' },
    range: '120 feet',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'You hurl a mote of fire at a creature or object within range.',
  },
  {
    id: 'ray-of-frost',
    name: 'Ray of Frost',
    type: 'damage',
    level: 0,
    school: 'evocation',
    attackType: 'ranged',
    damage: { dice: 1, sides: 8, type: 'cold' },
    condition: 'slowed',
    conditionDuration: 1,
    range: '60 feet',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'A frigid beam of blue-white light streaks toward a creature within range.',
  },
  {
    id: 'sacred-flame',
    name: 'Sacred Flame',
    type: 'damage',
    level: 0,
    school: 'evocation',
    save: 'dex',
    damage: { dice: 1, sides: 8, type: 'radiant' },
    range: '60 feet',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'Flame-like radiance descends on a creature that you can see within range.',
  },
  {
    id: 'eldritch-blast',
    name: 'Eldritch Blast',
    type: 'damage',
    level: 0,
    school: 'evocation',
    attackType: 'ranged',
    damage: { dice: 1, sides: 10, type: 'force' },
    range: '120 feet',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'A beam of crackling energy streaks toward a creature within range.',
  },
  {
    id: 'chill-touch',
    name: 'Chill Touch',
    type: 'damage',
    level: 0,
    school: 'necromancy',
    attackType: 'ranged',
    damage: { dice: 1, sides: 8, type: 'necrotic' },
    condition: 'no-healing',
    conditionDuration: 1,
    range: '120 feet',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'You create a ghostly, skeletal hand in the space of a creature within range.',
  },
  {
    id: 'toll-the-dead',
    name: 'Toll the Dead',
    type: 'damage',
    level: 0,
    school: 'necromancy',
    save: 'wis',
    damage: { dice: 1, sides: 12, type: 'necrotic' },
    range: '60 feet',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'You point at one creature you can see within range, and the sound of a dolorous bell fills the air.',
  },
  {
    id: 'shocking-grasp',
    name: 'Shocking Grasp',
    type: 'damage',
    level: 0,
    school: 'evocation',
    attackType: 'melee',
    damage: { dice: 1, sides: 8, type: 'lightning' },
    condition: 'no-reactions',
    conditionDuration: 1,
    range: 'Touch',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'Lightning springs from your hand to deliver a shock to a creature you try to touch.',
  },
  {
    id: 'poison-spray',
    name: 'Poison Spray',
    type: 'damage',
    level: 0,
    school: 'conjuration',
    save: 'con',
    damage: { dice: 1, sides: 12, type: 'poison' },
    range: '10 feet',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'You extend your hand toward a creature you can see within range and project a puff of noxious gas.',
  },
  {
    id: 'vicious-mockery',
    name: 'Vicious Mockery',
    type: 'damage',
    level: 0,
    school: 'enchantment',
    save: 'wis',
    damage: { dice: 1, sides: 4, type: 'psychic' },
    condition: 'disadvantage-attacks',
    conditionDuration: 1,
    range: '60 feet',
    targetType: 'creature',
    components: { v: true },
    description: 'You unleash a string of insults laced with subtle enchantments at a creature you can see within range.',
  },
  {
    id: 'acid-splash',
    name: 'Acid Splash',
    type: 'damage',
    level: 0,
    school: 'conjuration',
    save: 'dex',
    damage: { dice: 1, sides: 6, type: 'acid' },
    range: '60 feet',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'You hurl a bubble of acid. Choose one creature within range, or choose two creatures within range that are within 5 feet of each other.',
  },
  {
    id: 'spare-the-dying',
    name: 'Spare the Dying',
    type: 'utility',
    level: 0,
    school: 'necromancy',
    range: 'Touch',
    selfOnly: false,
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'You touch a living creature that has 0 hit points. The creature becomes stable.',
  },
  {
    id: 'guidance',
    name: 'Guidance',
    type: 'buff',
    level: 0,
    school: 'divination',
    concentration: true,
    duration: 10,
    range: 'Touch',
    targetType: 'creature',
    condition: 'guidance',
    components: { v: true, s: true },
    description: 'You touch one willing creature. Once before the spell ends, the target can roll a d4 and add the number rolled to one ability check of its choice.',
  },
  {
    id: 'resistance',
    name: 'Resistance',
    type: 'buff',
    level: 0,
    school: 'abjuration',
    concentration: true,
    duration: 10,
    range: 'Touch',
    targetType: 'creature',
    condition: 'resistance-saves',
    components: { v: true, s: true, m: 'a miniature cloak' },
    description: 'You touch one willing creature. Once before the spell ends, the target can roll a d4 and add the number rolled to one saving throw of its choice.',
  },
  {
    id: 'blade-ward',
    name: 'Blade Ward',
    type: 'buff',
    level: 0,
    school: 'abjuration',
    duration: 1,
    range: 'Self',
    targetType: 'self',
    condition: 'blade-ward',
    components: { v: true, s: true },
    description: 'You extend your hand and trace a sigil of warding in the air. Until the end of your next turn, you have resistance against bludgeoning, piercing, and slashing damage dealt by weapon attacks.',
  },
  {
    id: 'light',
    name: 'Light',
    type: 'utility',
    level: 0,
    school: 'evocation',
    duration: 600,
    range: 'Touch',
    targetType: 'object',
    components: { v: true, m: 'a firefly or phosphorescent moss' },
    description: 'You touch one object that is no larger than 10 feet in any dimension. Until the spell ends, the object sheds bright light in a 20-foot radius and dim light for an additional 20 feet.',
  },
  {
    id: 'mage-hand',
    name: 'Mage Hand',
    type: 'utility',
    level: 0,
    school: 'conjuration',
    duration: 10,
    range: '30 feet',
    targetType: 'area',
    components: { v: true, s: true },
    description: 'A spectral, floating hand appears at a point you choose within range.',
  },
  {
    id: 'minor-illusion',
    name: 'Minor Illusion',
    type: 'utility',
    level: 0,
    school: 'illusion',
    duration: 10,
    range: '30 feet',
    targetType: 'area',
    components: { s: true, m: 'a bit of fleece' },
    description: 'You create a sound or an image of an object within range that lasts for the duration.',
  },
  {
    id: 'prestidigitation',
    name: 'Prestidigitation',
    type: 'utility',
    level: 0,
    school: 'transmutation',
    duration: 600,
    range: '10 feet',
    targetType: 'area',
    components: { v: true, s: true },
    description: 'This spell is a minor magical trick that novice spellcasters use for practice.',
  },
  {
    id: 'thaumaturgy',
    name: 'Thaumaturgy',
    type: 'utility',
    level: 0,
    school: 'transmutation',
    duration: 10,
    range: '30 feet',
    targetType: 'area',
    components: { v: true },
    description: 'You manifest a minor wonder, a sign of supernatural power.',
  },
  {
    id: 'druidcraft',
    name: 'Druidcraft',
    type: 'utility',
    level: 0,
    school: 'transmutation',
    duration: 0,
    range: '30 feet',
    targetType: 'area',
    components: { v: true, s: true },
    description: 'Whispering to the spirits of nature, you create one of several minor effects.',
  },
  {
    id: 'thunderclap',
    name: 'Thunderclap',
    type: 'damage',
    level: 0,
    school: 'evocation',
    save: 'con',
    damage: { dice: 1, sides: 6, type: 'thunder' },
    areaOfEffect: { type: 'sphere', size: 5 },
    range: 'Self',
    targetType: 'area',
    components: { s: true },
    description: 'You create a burst of thunderous sound that can be heard up to 100 feet away.',
  },
  {
    id: 'word-of-radiance',
    name: 'Word of Radiance',
    type: 'damage',
    level: 0,
    school: 'evocation',
    save: 'con',
    damage: { dice: 1, sides: 6, type: 'radiant' },
    areaOfEffect: { type: 'sphere', size: 5 },
    range: 'Self',
    targetType: 'area',
    components: { v: true, m: 'a holy symbol' },
    description: 'You utter a divine word, and burning radiance erupts from you.',
  },
  {
    id: 'sword-burst',
    name: 'Sword Burst',
    type: 'damage',
    level: 0,
    school: 'conjuration',
    save: 'dex',
    damage: { dice: 1, sides: 6, type: 'force' },
    range: 'Self (5-foot radius)',
    targetType: 'area',
    components: { v: true },
    description: 'You create a momentary circle of spectral blades that sweep around you.',
  },
  {
    id: 'thorn-whip',
    name: 'Thorn Whip',
    type: 'damage',
    level: 0,
    school: 'transmutation',
    attackType: 'melee',
    damage: { dice: 1, sides: 6, type: 'piercing' },
    range: '30 feet',
    targetType: 'creature',
    components: { v: true, s: true, m: 'the stem of a plant with thorns' },
    description: 'You create a long, vine-like whip covered in thorns that lashes out at your command toward a creature in range.',
  },
  {
    id: 'produce-flame',
    name: 'Produce Flame',
    type: 'damage',
    level: 0,
    school: 'conjuration',
    attackType: 'ranged',
    damage: { dice: 1, sides: 8, type: 'fire' },
    range: '30 feet',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'A flickering flame appears in your hand. The flame remains there for the duration and harms neither you nor your equipment.',
  },
  {
    id: 'primal-savagery',
    name: 'Primal Savagery',
    type: 'damage',
    level: 0,
    school: 'transmutation',
    attackType: 'melee',
    damage: { dice: 1, sides: 10, type: 'acid' },
    range: 'Self',
    targetType: 'creature',
    components: { s: true },
    description: 'You channel primal magic to cause your teeth or fingernails to sharpen, ready to deliver a corrosive attack.',
  },
  {
    id: 'true-strike',
    name: 'True Strike',
    type: 'buff',
    level: 0,
    school: 'divination',
    concentration: true,
    duration: 1,
    range: '30 feet',
    targetType: 'self',
    condition: 'advantage-next-attack',
    components: { s: true },
    description: 'You extend your hand and point a finger at a target in range. Your magic grants you a brief insight into the target\'s defenses.',
  },
  {
    id: 'shillelagh',
    name: 'Shillelagh',
    type: 'buff',
    level: 0,
    school: 'transmutation',
    duration: 10,
    range: 'Touch',
    selfOnly: true,
    targetType: 'self',
    condition: 'shillelagh',
    conditionDuration: 10,
    components: { v: true, s: true, m: 'mistletoe, a shamrock leaf, and a club or quarterstaff' },
    description: 'The wood of a club or quarterstaff you are holding is imbued with nature\'s power. For the duration, you can use your spellcasting ability instead of Strength for attack and damage rolls, and the weapon\'s damage die becomes a d8.',
  },
];

// ============= 1ST LEVEL SPELLS =============
const FIRST_LEVEL_SPELLS: SpellRegistryEntry[] = [
  {
    id: 'magic-missile',
    name: 'Magic Missile',
    type: 'damage',
    level: 1,
    school: 'evocation',
    autoHit: true, // Magic Missile always hits - no attack roll needed (PHB p.257)
    damage: { dice: 3, sides: 4, bonus: 3, type: 'force', perLevel: { dice: 1, sides: 4 } },
    range: '120 feet',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'You create three glowing darts of magical force. Each dart hits a creature of your choice that you can see within range.',
  },
  {
    id: 'burning-hands',
    name: 'Burning Hands',
    type: 'damage',
    level: 1,
    school: 'evocation',
    save: 'dex',
    saveHalf: true,
    damage: { dice: 3, sides: 6, type: 'fire', perLevel: { dice: 1, sides: 6 } },
    areaOfEffect: { type: 'cone', size: 15 },
    range: 'Self',
    targetType: 'area',
    components: { v: true, s: true },
    description: 'As you hold your hands with thumbs touching and fingers spread, a thin sheet of flames shoots forth from your outstretched fingertips.',
  },
  {
    id: 'thunderwave',
    name: 'Thunderwave',
    type: 'damage',
    level: 1,
    school: 'evocation',
    save: 'con',
    saveHalf: true,
    damage: { dice: 2, sides: 8, type: 'thunder', perLevel: { dice: 1, sides: 8 } },
    areaOfEffect: { type: 'cube', size: 15 },
    range: 'Self',
    targetType: 'area',
    components: { v: true, s: true },
    description: 'A wave of thunderous force sweeps out from you.',
  },
  {
    id: 'chromatic-orb',
    name: 'Chromatic Orb',
    type: 'damage',
    level: 1,
    school: 'evocation',
    attackType: 'ranged',
    damage: { dice: 3, sides: 8, type: 'fire', perLevel: { dice: 1, sides: 8 } },
    range: '90 feet',
    targetType: 'creature',
    components: { v: true, s: true, m: 'a diamond worth at least 50 gp' },
    description: 'You hurl a 4-inch-diameter sphere of energy at a creature that you can see within range.',
  },
  {
    id: 'inflict-wounds',
    name: 'Inflict Wounds',
    type: 'damage',
    level: 1,
    school: 'necromancy',
    attackType: 'melee',
    damage: { dice: 3, sides: 10, type: 'necrotic', perLevel: { dice: 1, sides: 10 } },
    range: 'Touch',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'Make a melee spell attack against a creature you can reach. On a hit, the target takes 3d10 necrotic damage.',
  },
  {
    id: 'guiding-bolt',
    name: 'Guiding Bolt',
    type: 'damage',
    level: 1,
    school: 'evocation',
    attackType: 'ranged',
    damage: { dice: 4, sides: 6, type: 'radiant', perLevel: { dice: 1, sides: 6 } },
    condition: 'advantage-next-attack',
    conditionDuration: 1,
    range: '120 feet',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'A flash of light streaks toward a creature of your choice within range.',
  },
  {
    id: 'cure-wounds',
    name: 'Cure Wounds',
    type: 'healing',
    level: 1,
    school: 'evocation',
    healing: { dice: 1, sides: 8, perLevel: { dice: 1, sides: 8 } },
    range: 'Touch',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'A creature you touch regains a number of hit points equal to 1d8 + your spellcasting ability modifier.',
  },
  {
    id: 'healing-word',
    name: 'Healing Word',
    type: 'healing',
    level: 1,
    school: 'evocation',
    healing: { dice: 1, sides: 4, perLevel: { dice: 1, sides: 4 } },
    range: '60 feet',
    targetType: 'creature',
    castingTime: 'bonus action',
    components: { v: true },
    description: 'A creature of your choice that you can see within range regains hit points equal to 1d4 + your spellcasting ability modifier.',
  },
  {
    id: 'bless',
    name: 'Bless',
    type: 'buff',
    level: 1,
    school: 'enchantment',
    concentration: true,
    duration: 10,
    condition: 'blessed',
    conditionDuration: 10,
    range: '30 feet',
    targetType: 'creature',
    components: { v: true, s: true, m: 'a sprinkling of holy water' },
    description: 'You bless up to three creatures of your choice within range. Whenever a target makes an attack roll or a saving throw before the spell ends, the target can roll a d4 and add the number rolled to the attack roll or saving throw.',
  },
  {
    id: 'shield-of-faith',
    name: 'Shield of Faith',
    type: 'buff',
    level: 1,
    school: 'abjuration',
    concentration: true,
    duration: 100,
    condition: 'shielded',
    conditionDuration: 100,
    range: '60 feet',
    targetType: 'creature',
    components: { v: true, s: true, m: 'a small parchment with a bit of holy text written on it' },
    description: 'A shimmering field appears and surrounds a creature of your choice within range, granting it a +2 bonus to AC for the duration.',
  },
  {
    id: 'mage-armor',
    name: 'Mage Armor',
    type: 'buff',
    level: 1,
    school: 'abjuration',
    duration: 480,
    condition: 'mage-armor',
    conditionDuration: 480,
    range: 'Touch',
    targetType: 'creature',
    components: { v: true, s: true, m: 'a piece of cured leather' },
    description: 'You touch a willing creature who isn\'t wearing armor, and a protective magical force surrounds it until the spell ends. The target\'s base AC becomes 13 + its Dexterity modifier.',
  },
  {
    id: 'shield',
    name: 'Shield',
    type: 'buff',
    level: 1,
    school: 'abjuration',
    duration: 1,
    condition: 'shield-spell',
    conditionDuration: 1,
    range: 'Self',
    selfOnly: true,
    targetType: 'self',
    castingTime: 'reaction',
    components: { v: true, s: true },
    description: 'An invisible barrier of magical force appears and protects you. Until the start of your next turn, you have a +5 bonus to AC, including against the triggering attack.',
  },
  {
    id: 'hex',
    name: 'Hex',
    type: 'debuff',
    level: 1,
    school: 'enchantment',
    concentration: true,
    duration: 600,
    damage: { dice: 1, sides: 6, type: 'necrotic' },
    condition: 'hexed',
    conditionDuration: 600,
    range: '90 feet',
    targetType: 'creature',
    castingTime: 'bonus action',
    components: { v: true, s: true, m: 'the petrified eye of a newt' },
    description: 'You place a curse on a creature that you can see within range. Until the spell ends, you deal an extra 1d6 necrotic damage to the target whenever you hit it with an attack.',
  },
  {
    id: 'hunters-mark',
    name: "Hunter's Mark",
    type: 'debuff',
    level: 1,
    school: 'divination',
    concentration: true,
    duration: 600,
    damage: { dice: 1, sides: 6, type: 'force' },
    condition: 'marked',
    conditionDuration: 600,
    range: '90 feet',
    targetType: 'creature',
    castingTime: 'bonus action',
    components: { v: true },
    description: 'You choose a creature you can see within range and mystically mark it as your quarry. Until the spell ends, you deal an extra 1d6 damage to the target whenever you hit it with a weapon attack.',
  },
  {
    id: 'bane',
    name: 'Bane',
    type: 'debuff',
    level: 1,
    school: 'enchantment',
    concentration: true,
    save: 'cha',
    duration: 10,
    condition: 'baned',
    conditionDuration: 10,
    range: '30 feet',
    targetType: 'creature',
    components: { v: true, s: true, m: 'a drop of blood' },
    description: 'Up to three creatures of your choice that you can see within range must make Charisma saving throws. Whenever a target that fails this saving throw makes an attack roll or a saving throw before the spell ends, the target must roll a d4 and subtract the number rolled from the attack roll or saving throw.',
  },
  {
    id: 'faerie-fire',
    name: 'Faerie Fire',
    type: 'debuff',
    level: 1,
    school: 'evocation',
    concentration: true,
    save: 'dex',
    duration: 10,
    condition: 'outlined',
    conditionDuration: 10,
    areaOfEffect: { type: 'cube', size: 20 },
    range: '60 feet',
    targetType: 'area',
    components: { v: true },
    description: 'Each object in a 20-foot cube within range is outlined in blue, green, or violet light. Any creature in the area when the spell is cast is also outlined in light if it fails a Dexterity saving throw.',
  },
  {
    id: 'sleep',
    name: 'Sleep',
    type: 'control',
    level: 1,
    school: 'enchantment',
    duration: 10,
    condition: 'asleep',
    conditionDuration: 10,
    areaOfEffect: { type: 'sphere', size: 20 },
    range: '90 feet',
    targetType: 'area',
    components: { v: true, s: true, m: 'a pinch of fine sand, rose petals, or a cricket' },
    description: 'This spell sends creatures into a magical slumber. Roll 5d8; the total is how many hit points of creatures this spell can affect.',
  },
  {
    id: 'entangle',
    name: 'Entangle',
    type: 'control',
    level: 1,
    school: 'conjuration',
    concentration: true,
    save: 'str',
    duration: 10,
    condition: 'restrained',
    conditionDuration: 10,
    areaOfEffect: { type: 'square', size: 20 },
    range: '90 feet',
    targetType: 'area',
    components: { v: true, s: true },
    description: 'Grasping weeds and vines sprout from the ground in a 20-foot square starting from a point within range.',
  },
  {
    id: 'detect-magic',
    name: 'Detect Magic',
    type: 'utility',
    level: 1,
    school: 'divination',
    ritual: true,
    concentration: true,
    duration: 100,
    range: 'Self',
    selfOnly: true,
    targetType: 'self',
    components: { v: true, s: true },
    description: 'For the duration, you sense the presence of magic within 30 feet of you.',
  },
  {
    id: 'dissonant-whispers',
    name: 'Dissonant Whispers',
    type: 'damage',
    level: 1,
    school: 'enchantment',
    save: 'wis',
    saveHalf: true,
    damage: { dice: 3, sides: 6, type: 'psychic', perLevel: { dice: 1, sides: 6 } },
    range: '60 feet',
    targetType: 'creature',
    components: { v: true },
    description: 'You whisper a discordant melody that only one creature of your choice within range can hear, wracking it with terrible pain.',
  },
  {
    id: 'false-life',
    name: 'False Life',
    type: 'buff',
    level: 1,
    school: 'necromancy',
    duration: 600,
    condition: 'false_life',
    range: 'Self',
    selfOnly: true,
    targetType: 'self',
    components: { v: true, s: true, m: 'a small amount of alcohol or distilled spirits' },
    description: 'Gain 1d4 + 4 temporary hit points for one hour. Add 5 for each slot level above 1st.',
  },
  {
    id: 'armor-of-agathys',
    name: 'Armor of Agathys',
    type: 'buff',
    level: 1,
    school: 'abjuration',
    duration: 600,
    condition: 'armor-of-agathys',
    conditionDuration: 600,
    range: 'Self',
    selfOnly: true,
    targetType: 'self',
    components: { v: true, s: true, m: 'a cup of water' },
    description: 'A protective magical force surrounds you, manifesting as a spectral frost. You gain 5 temporary hit points for the duration. If a creature hits you with a melee attack while you have these hit points, the creature takes 5 cold damage.',
  },
  {
    id: 'hellish-rebuke',
    name: 'Hellish Rebuke',
    type: 'damage',
    level: 1,
    school: 'evocation',
    save: 'dex',
    saveHalf: true,
    damage: { dice: 2, sides: 10, type: 'fire', perLevel: { dice: 1, sides: 10 } },
    range: '60 feet',
    targetType: 'creature',
    castingTime: 'reaction',
    components: { v: true, s: true },
    description: 'You point your finger, and the creature that damaged you is momentarily surrounded by hellish flames.',
  },
  {
    id: 'thunderous-smite',
    name: 'Thunderous Smite',
    type: 'buff',
    level: 1,
    school: 'evocation',
    concentration: true,
    duration: 10,
    condition: 'thunderous-smite',
    conditionDuration: 10,
    range: 'Self',
    selfOnly: true,
    targetType: 'self',
    castingTime: 'bonus action',
    components: { v: true },
    description: 'The first time you hit with a melee weapon attack during this spell\'s duration, your weapon rings with thunder. The attack deals an extra 2d6 thunder damage to the target.',
  },
  {
    id: 'ensnaring-strike',
    name: 'Ensnaring Strike',
    type: 'buff',
    level: 1,
    school: 'conjuration',
    concentration: true,
    duration: 10,
    condition: 'ensnaring-strike',
    conditionDuration: 10,
    range: 'Self',
    selfOnly: true,
    targetType: 'self',
    castingTime: 'bonus action',
    components: { v: true },
    description: 'The next time you hit a creature with a weapon attack before this spell ends, a writhing mass of thorny vines appears at the point of impact.',
  },
];

// ============= 2ND LEVEL SPELLS =============
const SECOND_LEVEL_SPELLS: SpellRegistryEntry[] = [
  {
    id:"see-invisibility",name:"See Invisibility",type:"buff",level:2,school:"divination",
    duration:600,range:"Self",selfOnly:true,targetType:"self",
    components:{v:true,s:true,m:"talc and powdered silver"},
    description:"See invisible creatures and objects for one hour, without concentration."
  },
  {
    id:"flaming-sphere",name:"Flaming Sphere",type:"damage",level:2,school:"conjuration",
    concentration:true,duration:10,save:"dex",saveHalf:true,damage:{dice:2,sides:6,type:"fire",perLevel:{dice:1,sides:6}},
    areaOfEffect:{type:"sphere",size:5},range:"60 feet",targetType:"area",components:{v:true,s:true,m:"tallow, brimstone and powdered iron"},
    description:"Summon a burning sphere in an empty hex. Use a bonus action to roll it up to 30 feet and ram a creature."
  },
  {
    id:"cloud-of-daggers",name:"Cloud of Daggers",type:"damage",level:2,school:"conjuration",
    concentration:true,duration:10,damage:{dice:4,sides:4,type:"slashing",perLevel:{dice:2,sides:4}},
    areaOfEffect:{type:"cube",size:5},range:"60 feet",targetType:"area",components:{v:true,s:true,m:"a sliver of glass"},
    description:"Fill one hex with blades. Creatures take slashing damage when entering or starting a turn there."
  },
  {
    id: 'scorching-ray',
    name: 'Scorching Ray',
    type: 'damage',
    level: 2,
    school: 'evocation',
    attackType: 'ranged',
    damage: { dice: 6, sides: 6, type: 'fire', perLevel: { dice: 2, sides: 6 } },
    range: '120 feet',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'You create three rays of fire and hurl them at targets within range. You can hurl them at one target or several.',
  },
  {
    id: 'shatter',
    name: 'Shatter',
    type: 'damage',
    level: 2,
    school: 'evocation',
    save: 'con',
    saveHalf: true,
    damage: { dice: 3, sides: 8, type: 'thunder', perLevel: { dice: 1, sides: 8 } },
    areaOfEffect: { type: 'sphere', size: 10 },
    range: '60 feet',
    targetType: 'area',
    components: { v: true, s: true, m: 'a chip of mica' },
    description: 'A sudden loud ringing noise, painfully intense, erupts from a point of your choice within range.',
  },
  {
    id: 'spiritual-weapon',
    name: 'Spiritual Weapon',
    type: 'damage',
    level: 2,
    school: 'evocation',
    attackType: 'melee',
    damage: { dice: 1, sides: 8, type: 'force', perLevel: { dice: 1, sides: 8 } },
    duration: 10,
    range: '60 feet',
    targetType: 'creature',
    castingTime: 'bonus action',
    components: { v: true, s: true },
    description: 'You create a floating, spectral weapon within range that lasts for the duration or until you cast this spell again.',
  },
  {
    id: 'hold-person',
    name: 'Hold Person',
    type: 'control',
    level: 2,
    school: 'enchantment',
    concentration: true,
    save: 'wis',
    duration: 10,
    condition: 'paralyzed',
    conditionDuration: 10,
    range: '60 feet',
    targetType: 'creature',
    components: { v: true, s: true, m: 'a small, straight piece of iron' },
    description: 'Choose a humanoid that you can see within range. The target must succeed on a Wisdom saving throw or be paralyzed for the duration.',
  },
  {
    id: 'web',
    name: 'Web',
    type: 'control',
    level: 2,
    school: 'conjuration',
    concentration: true,
    save: 'dex',
    duration: 600,
    condition: 'restrained',
    conditionDuration: 600,
    areaOfEffect: { type: 'cube', size: 20 },
    range: '60 feet',
    targetType: 'area',
    components: { v: true, s: true, m: 'a bit of spiderweb' },
    description: 'You conjure a mass of thick, sticky webbing at a point of your choice within range.',
  },
  {
    id: 'invisibility',
    name: 'Invisibility',
    type: 'buff',
    level: 2,
    school: 'illusion',
    concentration: true,
    duration: 600,
    condition: 'invisible',
    conditionDuration: 600,
    range: 'Touch',
    targetType: 'creature',
    components: { v: true, s: true, m: 'an eyelash encased in gum arabic' },
    description: 'A creature you touch becomes invisible until the spell ends.',
  },
  {
    id: 'mirror-image',
    name: 'Mirror Image',
    type: 'buff',
    level: 2,
    school: 'illusion',
    duration: 10,
    condition: 'mirror-images',
    conditionDuration: 10,
    range: 'Self',
    selfOnly: true,
    targetType: 'self',
    components: { v: true, s: true },
    description: 'Three illusory duplicates of yourself appear in your space.',
  },
  {
    id: 'blur',
    name: 'Blur',
    type: 'buff',
    level: 2,
    school: 'illusion',
    concentration: true,
    duration: 10,
    condition: 'blurred',
    conditionDuration: 10,
    range: 'Self',
    selfOnly: true,
    targetType: 'self',
    components: { v: true },
    description: 'Your body becomes blurred, shifting and wavering to all who can see you.',
  },
  {
    id: 'lesser-restoration',
    name: 'Lesser Restoration',
    type: 'healing',
    level: 2,
    school: 'abjuration',
    range: 'Touch',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'You touch a creature and can end either one disease or one condition afflicting it. The condition can be blinded, deafened, paralyzed, or poisoned.',
  },
  {
    id: 'prayer-of-healing',
    name: 'Prayer of Healing',
    type: 'healing',
    level: 2,
    school: 'evocation',
    healing: { dice: 2, sides: 8, perLevel: { dice: 1, sides: 8 } },
    range: '30 feet',
    targetType: 'creature',
    castingTime: '10 minutes',
    components: { v: true },
    description: 'Up to six creatures of your choice that you can see within range each regain hit points equal to 2d8 + your spellcasting ability modifier.',
  },
  {
    id: 'misty-step',
    name: 'Misty Step',
    type: 'utility',
    level: 2,
    school: 'conjuration',
    duration: 0,
    range: 'Self',
    selfOnly: true,
    targetType: 'self',
    castingTime: 'bonus action',
    components: { v: true },
    description: 'Briefly surrounded by silvery mist, you teleport up to 30 feet to an unoccupied space that you can see.',
  },
  {
    id: 'heat-metal',
    name: 'Heat Metal',
    type: 'damage',
    level: 2,
    school: 'transmutation',
    concentration: true,
    save: 'con',
    duration: 10,
    damage: { dice: 2, sides: 8, type: 'fire', perLevel: { dice: 1, sides: 8 } },
    condition: 'disadvantage-attacks',
    conditionDuration: 1,
    range: '60 feet',
    targetType: 'object',
    components: { v: true, s: true, m: 'a piece of iron and a flame' },
    description: 'Choose a manufactured metal object, such as a metal weapon or a suit of heavy or medium metal armor, that you can see within range.',
  },
  {
    id: 'spike-growth',
    name: 'Spike Growth',
    type: 'control',
    level: 2,
    school: 'transmutation',
    concentration: true,
    duration: 100,
    damage: { dice: 2, sides: 4, type: 'piercing' },
    areaOfEffect: { type: 'sphere', size: 20 },
    range: '150 feet',
    targetType: 'area',
    components: { v: true, s: true, m: 'seven sharp thorns or seven small twigs, each sharpened to a point' },
    description: 'The ground in a 20-foot radius centered on a point within range twists and sprouts hard spikes and thorns.',
  },
  {
    id: 'pass-without-trace',
    name: 'Pass without Trace',
    type: 'buff',
    level: 2,
    school: 'abjuration',
    concentration: true,
    duration: 600,
    condition: 'pass-without-trace',
    conditionDuration: 600,
    range: 'Self',
    targetType: 'creature',
    components: { v: true, s: true, m: 'ashes from a burned leaf of mistletoe and a sprig of spruce' },
    description: 'A veil of shadows and silence radiates from you, masking you and your companions from detection. Each creature you choose within 30 feet of you has a +10 bonus to Stealth checks.',
  },
  {
    id: 'moonbeam',
    name: 'Moonbeam',
    type: 'damage',
    level: 2,
    school: 'evocation',
    concentration: true,
    save: 'con',
    saveHalf: true,
    duration: 10,
    damage: { dice: 2, sides: 10, type: 'radiant', perLevel: { dice: 1, sides: 10 } },
    areaOfEffect: { type: 'cylinder', size: 5 },
    range: '120 feet',
    targetType: 'area',
    components: { v: true, s: true, m: 'several seeds of any moonseed plant and a piece of opalescent feldspar' },
    description: 'A silvery beam of pale light shines down in a 5-foot-radius, 40-foot-high cylinder centered on a point within range.',
  },
];

// ============= 3RD LEVEL SPELLS =============
const THIRD_LEVEL_SPELLS: SpellRegistryEntry[] = [
  {
    id: 'fireball',
    name: 'Fireball',
    type: 'damage',
    level: 3,
    school: 'evocation',
    save: 'dex',
    saveHalf: true,
    damage: { dice: 8, sides: 6, type: 'fire', perLevel: { dice: 1, sides: 6 } },
    areaOfEffect: { type: 'sphere', size: 20 },
    range: '150 feet',
    targetType: 'area',
    components: { v: true, s: true, m: 'a tiny ball of bat guano and sulfur' },
    description: 'A bright streak flashes from your pointing finger to a point you choose within range and then blossoms with a low roar into an explosion of flame.',
  },
  {
    id: 'lightning-bolt',
    name: 'Lightning Bolt',
    type: 'damage',
    level: 3,
    school: 'evocation',
    save: 'dex',
    saveHalf: true,
    damage: { dice: 8, sides: 6, type: 'lightning', perLevel: { dice: 1, sides: 6 } },
    areaOfEffect: { type: 'line', size: 100 },
    range: 'Self',
    targetType: 'area',
    components: { v: true, s: true, m: 'a bit of fur and a rod of amber, crystal, or glass' },
    description: 'A stroke of lightning forming a line 100 feet long and 5 feet wide blasts out from you in a direction you choose.',
  },
  {
    id: 'spirit-guardians',
    name: 'Spirit Guardians',
    type: 'damage',
    level: 3,
    school: 'conjuration',
    concentration: true,
    save: 'wis',
    saveHalf: true,
    damage: { dice: 3, sides: 8, type: 'radiant', perLevel: { dice: 1, sides: 8 } },
    duration: 100,
    areaOfEffect: { type: 'sphere', size: 15 },
    range: 'Self',
    targetType: 'area',
    components: { v: true, s: true, m: 'a holy symbol' },
    description: 'You call forth spirits to protect you. They flit around you to a distance of 15 feet for the duration.',
  },
  {
    id: 'haste',
    name: 'Haste',
    type: 'buff',
    level: 3,
    school: 'transmutation',
    concentration: true,
    duration: 10,
    condition: 'hasted',
    conditionDuration: 10,
    range: '30 feet',
    targetType: 'creature',
    components: { v: true, s: true, m: 'a shaving of licorice root' },
    description: 'Choose a willing creature that you can see within range. Until the spell ends, the target\'s speed is doubled, it gains a +2 bonus to AC, it has advantage on Dexterity saving throws, and it gains an additional action on each of its turns.',
  },
  {
    id: 'fly',
    name: 'Fly',
    type: 'buff',
    level: 3,
    school: 'transmutation',
    concentration: true,
    duration: 100,
    condition: 'flying',
    conditionDuration: 100,
    range: 'Touch',
    targetType: 'creature',
    components: { v: true, s: true, m: 'a wing feather from any bird' },
    description: 'You touch a willing creature. The target gains a flying speed of 60 feet for the duration.',
  },
  {
    id: 'slow',
    name: 'Slow',
    type: 'debuff',
    level: 3,
    school: 'transmutation',
    concentration: true,
    save: 'wis',
    duration: 10,
    condition: 'slowed',
    conditionDuration: 10,
    areaOfEffect: { type: 'cube', size: 40 },
    range: '120 feet',
    targetType: 'area',
    components: { v: true, s: true, m: 'a drop of molasses' },
    description: 'You alter time around up to six creatures of your choice in a 40-foot cube within range.',
  },
  {
    id: 'mass-healing-word',
    name: 'Mass Healing Word',
    type: 'healing',
    level: 3,
    school: 'evocation',
    healing: { dice: 1, sides: 4, perLevel: { dice: 1, sides: 4 } },
    range: '60 feet',
    targetType: 'creature',
    castingTime: 'bonus action',
    components: { v: true },
    description: 'As you call out words of restoration, up to six creatures of your choice that you can see within range regain hit points equal to 1d4 + your spellcasting ability modifier.',
  },
  {
    id: 'revivify',
    name: 'Revivify',
    type: 'healing',
    level: 3,
    school: 'necromancy',
    range: 'Touch',
    targetType: 'creature',
    components: { v: true, s: true, m: 'diamonds worth 300 gp, which the spell consumes' },
    description: 'You touch a creature that has died within the last minute. That creature returns to life with 1 hit point.',
  },
  {
    id: 'counterspell',
    name: 'Counterspell',
    type: 'utility',
    level: 3,
    school: 'abjuration',
    duration: 0,
    range: '60 feet',
    targetType: 'creature',
    castingTime: 'reaction',
    components: { s: true },
    description: 'You attempt to interrupt a creature in the process of casting a spell.',
  },
  {
    id: 'dispel-magic',
    name: 'Dispel Magic',
    type: 'utility',
    level: 3,
    school: 'abjuration',
    duration: 0,
    range: '120 feet',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'Choose one creature, object, or magical effect within range. Any spell of 3rd level or lower on the target ends.',
  },
  {
    id: 'hypnotic-pattern',
    name: 'Hypnotic Pattern',
    type: 'control',
    level: 3,
    school: 'illusion',
    concentration: true,
    save: 'wis',
    duration: 10,
    condition: 'charmed',
    conditionDuration: 10,
    areaOfEffect: { type: 'cube', size: 30 },
    range: '120 feet',
    targetType: 'area',
    components: { s: true, m: 'a glowing stick of incense or a crystal vial filled with phosphorescent material' },
    description: 'You create a twisting pattern of colors that weaves through the air inside a 30-foot cube within range. Creatures that can see the pattern must make a Wisdom saving throw.',
  },
  {
    id: 'call-lightning',
    name: 'Call Lightning',
    type: 'damage',
    level: 3,
    school: 'conjuration',
    concentration: true,
    save: 'dex',
    saveHalf: true,
    duration: 100,
    damage: { dice: 3, sides: 10, type: 'lightning', perLevel: { dice: 1, sides: 10 } },
    areaOfEffect: { type: 'cylinder', size: 5 },
    range: '120 feet',
    targetType: 'area',
    components: { v: true, s: true },
    description: 'A storm cloud appears in the shape of a cylinder that is 10 feet tall with a 60-foot radius, centered on a point you can see within range directly above you.',
  },
  {
    id: 'conjure-animals',
    name: 'Conjure Animals',
    type: 'summon',
    level: 3,
    school: 'conjuration',
    concentration: true,
    duration: 600,
    range: '60 feet',
    targetType: 'area',
    components: { v: true, s: true },
    description: 'You summon fey spirits that take the form of beasts and appear in unoccupied spaces that you can see within range.',
  },
  {
    id: 'hunger-of-hadar',
    name: 'Hunger of Hadar',
    type: 'damage',
    level: 3,
    school: 'conjuration',
    concentration: true,
    save: 'dex',
    duration: 10,
    damage: { dice: 2, sides: 6, type: 'cold' },
    areaOfEffect: { type: 'sphere', size: 20 },
    range: '150 feet',
    targetType: 'area',
    components: { v: true, s: true, m: 'a pickled octopus tentacle' },
    description: 'You open a gateway to the dark between the stars, a region infested with unknown horrors. A 20-foot-radius sphere of blackness and bitter cold appears.',
  },
];

// ============= 4TH LEVEL SPELLS =============
const FOURTH_LEVEL_SPELLS: SpellRegistryEntry[] = [
  {
    id: 'ice-storm',
    name: 'Ice Storm',
    type: 'damage',
    level: 4,
    school: 'evocation',
    save: 'dex',
    saveHalf: true,
    damage: { dice: 4, sides: 8, type: 'cold', perLevel: { dice: 1, sides: 8 } },
    areaOfEffect: { type: 'cylinder', size: 20 },
    range: '300 feet',
    targetType: 'area',
    components: { v: true, s: true, m: 'a pinch of dust and a few drops of water' },
    description: 'A hail of rock-hard ice pounds to the ground in a 20-foot-radius, 40-foot-high cylinder centered on a point within range.',
  },
  {
    id: 'blight',
    name: 'Blight',
    type: 'damage',
    level: 4,
    school: 'necromancy',
    save: 'con',
    saveHalf: true,
    damage: { dice: 8, sides: 8, type: 'necrotic', perLevel: { dice: 1, sides: 8 } },
    range: '30 feet',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'Necromantic energy washes over a creature of your choice that you can see within range, draining moisture and vitality from it.',
  },
  {
    id: 'greater-invisibility',
    name: 'Greater Invisibility',
    type: 'buff',
    level: 4,
    school: 'illusion',
    concentration: true,
    duration: 10,
    condition: 'greater-invisible',
    conditionDuration: 10,
    range: 'Touch',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'You or a creature you touch becomes invisible until the spell ends. Anything the target is wearing or carrying is invisible as long as it is on the target\'s person.',
  },
  {
    id: 'stoneskin',
    name: 'Stoneskin',
    type: 'buff',
    level: 4,
    school: 'abjuration',
    concentration: true,
    duration: 600,
    condition: 'stoneskin',
    conditionDuration: 600,
    range: 'Touch',
    targetType: 'creature',
    components: { v: true, s: true, m: 'diamond dust worth 100 gp, which the spell consumes' },
    description: 'This spell turns the flesh of a willing creature you touch as hard as stone. Until the spell ends, the target has resistance to nonmagical bludgeoning, piercing, and slashing damage.',
  },
  {
    id: 'banishment',
    name: 'Banishment',
    type: 'control',
    level: 4,
    school: 'abjuration',
    concentration: true,
    save: 'cha',
    duration: 10,
    condition: 'banished',
    conditionDuration: 10,
    range: '60 feet',
    targetType: 'creature',
    components: { v: true, s: true, m: 'an item distasteful to the target' },
    description: 'You attempt to send one creature that you can see within range to another plane of existence.',
  },
];

// ============= 5TH LEVEL SPELLS =============
const FIFTH_LEVEL_SPELLS: SpellRegistryEntry[] = [
  {
    id: 'cone-of-cold',
    name: 'Cone of Cold',
    type: 'damage',
    level: 5,
    school: 'evocation',
    save: 'con',
    saveHalf: true,
    damage: { dice: 8, sides: 8, type: 'cold', perLevel: { dice: 1, sides: 8 } },
    areaOfEffect: { type: 'cone', size: 60 },
    range: 'Self',
    targetType: 'area',
    components: { v: true, s: true, m: 'a small crystal or glass cone' },
    description: 'A blast of cold air erupts from your hands. Each creature in a 60-foot cone must make a Constitution saving throw.',
  },
  {
    id: 'flame-strike',
    name: 'Flame Strike',
    type: 'damage',
    level: 5,
    school: 'evocation',
    save: 'dex',
    saveHalf: true,
    damage: { dice: 8, sides: 6, type: 'radiant', perLevel: { dice: 1, sides: 6 } },
    areaOfEffect: { type: 'cylinder', size: 10 },
    range: '60 feet',
    targetType: 'area',
    components: { v: true, s: true, m: 'pinch of sulfur' },
    description: 'A vertical column of divine fire roars down from the heavens in a location you specify.',
  },
  {
    id: 'mass-cure-wounds',
    name: 'Mass Cure Wounds',
    type: 'healing',
    level: 5,
    school: 'evocation',
    healing: { dice: 3, sides: 8, perLevel: { dice: 1, sides: 8 } },
    range: '60 feet',
    targetType: 'creature',
    components: { v: true, s: true },
    description: 'A wave of healing energy washes out from a point of your choice within range.',
  },
  {
    id: 'greater-restoration',
    name: 'Greater Restoration',
    type: 'healing',
    level: 5,
    school: 'abjuration',
    range: 'Touch',
    targetType: 'creature',
    components: { v: true, s: true, m: 'diamond dust worth at least 100 gp, which the spell consumes' },
    description: 'You imbue a creature you touch with positive energy to undo a debilitating effect.',
  },
  {
    id: 'hold-monster',
    name: 'Hold Monster',
    type: 'control',
    level: 5,
    school: 'enchantment',
    concentration: true,
    save: 'wis',
    duration: 10,
    condition: 'paralyzed',
    conditionDuration: 10,
    range: '90 feet',
    targetType: 'creature',
    components: { v: true, s: true, m: 'a small, straight piece of iron' },
    description: 'Choose a creature that you can see within range. The target must succeed on a Wisdom saving throw or be paralyzed for the duration.',
  },
  {
    id: 'wall-of-force',
    name: 'Wall of Force',
    type: 'control',
    level: 5,
    school: 'evocation',
    concentration: true,
    duration: 100,
    range: '120 feet',
    targetType: 'area',
    components: { v: true, s: true, m: 'a pinch of powder made by crushing a clear gemstone' },
    description: 'An invisible wall of force springs into existence at a point you choose within range.',
  },
];

const SIXTH_LEVEL_SPELLS: SpellRegistryEntry[] = [
  {
    id:"disintegrate",name:"Disintegrate",type:"damage",level:6,school:"transmutation",
    range:"60 feet",targetType:"creature",save:"dex",saveHalf:false,
    damage:{dice:10,sides:6,bonus:40,type:"force",perLevel:{dice:3,sides:6}},
    components:{v:true,s:true,m:"a lodestone and dust"},
    description:"A visible creature risks force damage and turns to dust at zero HP. Can destroy a visible Wall of Force."
  },
];

// ============= CONSOLIDATED SPELL REGISTRY =============
const allSpells = [
  ...CANTRIPS,
  ...FIRST_LEVEL_SPELLS,
  ...SECOND_LEVEL_SPELLS,
  ...THIRD_LEVEL_SPELLS,
  ...FOURTH_LEVEL_SPELLS,
  ...FIFTH_LEVEL_SPELLS,
  ...SIXTH_LEVEL_SPELLS,
];

export const SPELL_REGISTRY: Record<string, SpellRegistryEntry> = {};

for (const spell of allSpells) {
  SPELL_REGISTRY[spell.id] = spell;
}

// ============= HELPER FUNCTIONS =============

export function getSpellById(id: string): SpellRegistryEntry | undefined {
  return SPELL_REGISTRY[id];
}

export function getSpellByName(name: string): SpellRegistryEntry | undefined {
  const slug = slugify(name);
  return SPELL_REGISTRY[slug];
}

export function getSpellsByLevel(level: number): SpellRegistryEntry[] {
  return Object.values(SPELL_REGISTRY).filter(spell => spell.level === level);
}

export function getCantrips(): SpellRegistryEntry[] {
  return getSpellsByLevel(0);
}

export function getSpellsBySchool(school: SpellSchool): SpellRegistryEntry[] {
  return Object.values(SPELL_REGISTRY).filter(spell => spell.school === school);
}

export function getSpellsByType(type: SpellEffectType): SpellRegistryEntry[] {
  return Object.values(SPELL_REGISTRY).filter(spell => spell.type === type);
}

export function getDamageSpells(): SpellRegistryEntry[] {
  return getSpellsByType('damage');
}

export function getHealingSpells(): SpellRegistryEntry[] {
  return getSpellsByType('healing');
}

export function getBuffSpells(): SpellRegistryEntry[] {
  return getSpellsByType('buff');
}

export function getDebuffSpells(): SpellRegistryEntry[] {
  return getSpellsByType('debuff');
}

export function getControlSpells(): SpellRegistryEntry[] {
  return getSpellsByType('control');
}

export function getConcentrationSpells(): SpellRegistryEntry[] {
  return Object.values(SPELL_REGISTRY).filter(spell => spell.concentration);
}

export function getSpellsRequiringSave(saveType?: SaveType): SpellRegistryEntry[] {
  if (saveType) {
    return Object.values(SPELL_REGISTRY).filter(spell => spell.save === saveType);
  }
  return Object.values(SPELL_REGISTRY).filter(spell => spell.save !== undefined);
}

export function getSpellsWithAttackRoll(): SpellRegistryEntry[] {
  return Object.values(SPELL_REGISTRY).filter(spell => spell.attackType !== undefined && spell.attackType !== 'none');
}

// Get cantrip damage scaling based on character level (PHB p. 201)
export function getCantripDamageDice(characterLevel: number): number {
  if (characterLevel >= 17) return 4;
  if (characterLevel >= 11) return 3;
  if (characterLevel >= 5) return 2;
  return 1;
}

// Calculate spell damage based on level cast and character level
export function calculateSpellDamage(
  spell: SpellRegistryEntry,
  castLevel: number,
  characterLevel: number,
  spellcastingMod: number = 0
): { dice: number; sides: number; bonus: number } | null {
  if (!spell.damage) return null;
  
  let dice = spell.damage.dice;
  const sides = spell.damage.sides;
  let bonus = spell.damage.bonus || 0;
  
  // Cantrip scaling
  if (spell.level === 0) {
    dice = getCantripDamageDice(characterLevel);
  }
  // Higher level spell slot scaling
  else if (spell.damage.perLevel && castLevel > spell.level) {
    const extraLevels = castLevel - spell.level;
    dice += extraLevels * spell.damage.perLevel.dice;
  }
  
  return { dice, sides, bonus };
}

// Calculate spell healing based on level cast and spellcasting modifier
export function calculateSpellHealing(
  spell: SpellRegistryEntry,
  castLevel: number,
  spellcastingMod: number
): { dice: number; sides: number; bonus: number } | null {
  if (!spell.healing) return null;
  
  let dice = spell.healing.dice;
  const sides = spell.healing.sides;
  let bonus = (spell.healing.bonus || 0) + spellcastingMod;
  
  // Higher level spell slot scaling
  if (spell.healing.perLevel && castLevel > spell.level) {
    const extraLevels = castLevel - spell.level;
    dice += extraLevels * spell.healing.perLevel.dice;
  }
  
  return { dice, sides, bonus };
}

// Roll dice for a spell effect
export function rollSpellDamage(
  dice: number,
  sides: number,
  bonus: number = 0
): { total: number; rolls: number[] } {
  const rolls: number[] = [];
  for (let i = 0; i < dice; i++) {
    rolls.push(Math.floor(Math.random() * sides) + 1);
  }
  const total = rolls.reduce((sum, roll) => sum + roll, 0) + bonus;
  return { total, rolls };
}

// Format spell damage as dice notation
export function formatSpellDamage(dice: number, sides: number, bonus: number = 0): string {
  let result = `${dice}d${sides}`;
  if (bonus > 0) result += ` + ${bonus}`;
  else if (bonus < 0) result += ` - ${Math.abs(bonus)}`;
  return result;
}
