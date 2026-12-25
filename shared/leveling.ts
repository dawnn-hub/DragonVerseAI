export const XP_FOR_LEVEL: Record<number, number> = {
  1: 0,
  2: 300,
  3: 900,
  4: 2700,
  5: 6500,
  6: 14000,
  7: 23000,
  8: 34000,
  9: 48000,
  10: 64000,
  11: 85000,
  12: 100000,
  13: 120000,
  14: 140000,
  15: 165000,
  16: 195000,
  17: 225000,
  18: 265000,
  19: 305000,
  20: 355000,
};

export const CLASS_HIT_DICE: Record<string, number> = {
  artificer: 8,
  barbarian: 12,
  fighter: 10,
  paladin: 10,
  ranger: 10,
  monk: 8,
  cleric: 8,
  druid: 8,
  bard: 8,
  rogue: 8,
  warlock: 8,
  sorcerer: 6,
  wizard: 6,
};

export const ASI_LEVELS = [4, 8, 12, 16, 19];

export const FIGHTER_EXTRA_ASI = [6, 14];

export const ROGUE_EXTRA_ASI = [10];

export function getProficiencyBonus(level: number): number {
  if (level >= 17) return 6;
  if (level >= 13) return 5;
  if (level >= 9) return 4;
  if (level >= 5) return 3;
  return 2;
}

export function getXPForNextLevel(currentLevel: number): number {
  if (currentLevel >= 20) return Infinity;
  return XP_FOR_LEVEL[currentLevel + 1];
}

export function canLevelUp(currentLevel: number, totalXP: number): boolean {
  if (currentLevel >= 20) return false;
  return totalXP >= XP_FOR_LEVEL[currentLevel + 1];
}

export function getLevelFromXP(totalXP: number): number {
  let level = 1;
  for (let i = 20; i >= 2; i--) {
    if (totalXP >= XP_FOR_LEVEL[i]) {
      level = i;
      break;
    }
  }
  return level;
}

export function hasASIAtLevel(level: number, characterClass: string): boolean {
  const classLower = characterClass.toLowerCase();
  if (ASI_LEVELS.includes(level)) return true;
  if (classLower === 'fighter' && FIGHTER_EXTRA_ASI.includes(level)) return true;
  if (classLower === 'rogue' && ROGUE_EXTRA_ASI.includes(level)) return true;
  return false;
}

export function rollHitDieWithAdvantage(hitDie: number): { roll1: number; roll2: number; result: number } {
  const roll1 = Math.floor(Math.random() * hitDie) + 1;
  const roll2 = Math.floor(Math.random() * hitDie) + 1;
  const result = Math.max(roll1, roll2);
  return { roll1, roll2, result };
}

export function calculateHPGain(hitDie: number, conMod: number): { roll1: number; roll2: number; dieResult: number; totalGain: number } {
  const { roll1, roll2, result } = rollHitDieWithAdvantage(hitDie);
  const totalGain = Math.max(1, result + conMod);
  return { roll1, roll2, dieResult: result, totalGain };
}

export interface ClassFeature {
  name: string;
  level: number;
  description: string;
}

export const CLASS_FEATURES: Record<string, ClassFeature[]> = {
  artificer:[
    {level:1,name:"Magical Tinkering",description:"Use tools to give a small object a minor magical effect."},
    {level:1,name:"Spellcasting",description:"Prepare artificer spells using Intelligence and cast with tools."},
    {level:2,name:"Infuse Item",description:"Imbue compatible objects with learned infusions after a long rest."},
    {level:3,name:"Artificer Specialist",description:"Choose a craft specialty."},
    {level:3,name:"The Right Tool for the Job",description:"Create a temporary set of artisan’s tools."},
    {level:6,name:"Tool Expertise",description:"Double proficiency on checks with proficient tools."},
    {level:7,name:"Flash of Genius",description:"Use a reaction to aid a nearby check or saving throw."},
    {level:10,name:"Magic Item Adept",description:"Attune to four items and craft common or uncommon magic items faster."},
    {level:11,name:"Spell-Storing Item",description:"Place a spell effect in a weapon or focus for repeated use."},
    {level:14,name:"Magic Item Savant",description:"Attune to five items and bypass certain item restrictions."},
    {level:18,name:"Magic Item Master",description:"Attune to six items."},
    {level:20,name:"Soul of Artifice",description:"Attuned items bolster saves. End an infusion to survive a lethal hit."}
  ],
  fighter: [
    { name: "Fighting Style", level: 1, description: "You adopt a particular style of fighting as your specialty." },
    { name: "Second Wind", level: 1, description: "You have a limited well of stamina that you can draw on to protect yourself from harm. You can use a bonus action to regain hit points equal to 1d10 + your fighter level. Once you use this feature, you must finish a short or long rest before you can use it again." },
    { name: "Action Surge", level: 2, description: "You can push yourself beyond your normal limits for a moment. On your turn, you can take one additional action. Once you use this feature, you must finish a short or long rest before you can use it again." },
    { name: "Martial Archetype", level: 3, description: "You choose an archetype that you strive to emulate in your combat styles and techniques." },
    { name: "Extra Attack", level: 5, description: "You can attack twice, instead of once, whenever you take the Attack action on your turn." },
    { name: "Ability Score Improvement", level: 6, description: "You can increase one ability score of your choice by 2, or you can increase two ability scores of your choice by 1." },
    { name: "Indomitable", level: 9, description: "You can reroll a saving throw that you fail. If you do so, you must use the new roll, and you can't use this feature again until you finish a long rest." },
    { name: "Extra Attack (2)", level: 11, description: "You can attack three times whenever you take the Attack action on your turn." },
    { name: "Indomitable (2 uses)", level: 13, description: "You can use Indomitable twice between long rests." },
    { name: "Ability Score Improvement", level: 14, description: "You can increase one ability score of your choice by 2, or you can increase two ability scores of your choice by 1." },
    { name: "Indomitable (3 uses)", level: 17, description: "You can use Indomitable three times between long rests." },
    { name: "Extra Attack (3)", level: 20, description: "You can attack four times whenever you take the Attack action on your turn." },
  ],
  cleric: [
    { name: "Spellcasting", level: 1, description: "As a conduit for divine power, you can cast cleric spells." },
    { name: "Divine Domain", level: 1, description: "Choose one domain related to your deity. Your domain grants you domain spells and other features." },
    { name: "Channel Divinity (1/rest)", level: 2, description: "You gain the ability to channel divine energy directly from your deity." },
    { name: "Destroy Undead (CR 1/2)", level: 5, description: "When an undead fails its saving throw against your Turn Undead feature, the creature is instantly destroyed if its challenge rating is at or below 1/2." },
    { name: "Channel Divinity (2/rest)", level: 6, description: "You can use your Channel Divinity twice between rests." },
    { name: "Destroy Undead (CR 1)", level: 8, description: "When an undead fails its saving throw against your Turn Undead feature, the creature is instantly destroyed if its challenge rating is at or below 1." },
    { name: "Divine Intervention", level: 10, description: "You can call on your deity to intervene on your behalf when your need is great." },
    { name: "Destroy Undead (CR 2)", level: 11, description: "Destroy undead of CR 2 or lower." },
    { name: "Destroy Undead (CR 3)", level: 14, description: "Destroy undead of CR 3 or lower." },
    { name: "Destroy Undead (CR 4)", level: 17, description: "Destroy undead of CR 4 or lower." },
    { name: "Channel Divinity (3/rest)", level: 18, description: "You can use your Channel Divinity three times between rests." },
    { name: "Divine Intervention Improvement", level: 20, description: "Your call for intervention succeeds automatically, no roll required." },
  ],
  wizard: [
    { name: "Spellcasting", level: 1, description: "As a student of arcane magic, you have a spellbook containing spells that show the first glimmerings of your true power." },
    { name: "Arcane Recovery", level: 1, description: "You have learned to regain some of your magical energy by studying your spellbook. Once per day when you finish a short rest, you can choose expended spell slots to recover." },
    { name: "Arcane Tradition", level: 2, description: "You choose an arcane tradition, shaping your practice of magic." },
    { name: "Spell Mastery", level: 18, description: "You have achieved such mastery over certain spells that you can cast them at will." },
    { name: "Signature Spells", level: 20, description: "You gain mastery over two powerful spells and can cast them with little effort." },
  ],
  rogue: [
    { name: "Expertise", level: 1, description: "Choose two of your skill proficiencies. Your proficiency bonus is doubled for any ability check you make that uses either of the chosen proficiencies." },
    { name: "Sneak Attack", level: 1, description: "You know how to strike subtly and exploit a foe's distraction. Once per turn, you can deal an extra 1d6 damage to one creature you hit with an attack." },
    { name: "Thieves' Cant", level: 1, description: "You have learned thieves' cant, a secret mix of dialect, jargon, and code that allows you to hide messages in seemingly normal conversation." },
    { name: "Cunning Action", level: 2, description: "You can take a bonus action on each of your turns to take the Dash, Disengage, or Hide action." },
    { name: "Roguish Archetype", level: 3, description: "You choose an archetype that you emulate in the exercise of your rogue abilities." },
    { name: "Uncanny Dodge", level: 5, description: "When an attacker that you can see hits you with an attack, you can use your reaction to halve the attack's damage against you." },
    { name: "Expertise (2)", level: 6, description: "Choose two more of your skill proficiencies to gain expertise." },
    { name: "Evasion", level: 7, description: "When you are subjected to an effect that allows you to make a Dexterity saving throw to take only half damage, you instead take no damage on a success, and only half damage on a failure." },
    { name: "Reliable Talent", level: 11, description: "You have refined your chosen skills until they approach perfection. Whenever you make an ability check that lets you add your proficiency bonus, you can treat a d20 roll of 9 or lower as a 10." },
    { name: "Blindsense", level: 14, description: "If you are able to hear, you are aware of the location of any hidden or invisible creature within 10 feet of you." },
    { name: "Slippery Mind", level: 15, description: "You have acquired greater mental strength. You gain proficiency in Wisdom saving throws." },
    { name: "Elusive", level: 18, description: "You are so evasive that attackers rarely gain the upper hand against you. No attack roll has advantage against you while you aren't incapacitated." },
    { name: "Stroke of Luck", level: 20, description: "You have an uncanny knack for succeeding when you need to. If your attack misses a target within range, you can turn the miss into a hit." },
  ],
  barbarian: [
    { name: "Rage", level: 1, description: "In battle, you fight with primal ferocity. On your turn, you can enter a rage as a bonus action." },
    { name: "Unarmored Defense", level: 1, description: "While you are not wearing any armor, your Armor Class equals 10 + your Dexterity modifier + your Constitution modifier." },
    { name: "Reckless Attack", level: 2, description: "You can throw aside all concern for defense to attack with fierce desperation." },
    { name: "Danger Sense", level: 2, description: "You have advantage on Dexterity saving throws against effects that you can see." },
    { name: "Primal Path", level: 3, description: "You choose a path that shapes the nature of your rage." },
    { name: "Extra Attack", level: 5, description: "You can attack twice when you take the Attack action on your turn." },
    { name: "Fast Movement", level: 5, description: "Your speed increases by 10 feet while you aren't wearing heavy armor." },
    { name: "Feral Instinct", level: 7, description: "Your instincts are so honed that you have advantage on initiative rolls." },
    { name: "Brutal Critical (1 die)", level: 9, description: "You can roll one additional weapon damage die when determining the extra damage for a critical hit." },
    { name: "Relentless Rage", level: 11, description: "Your rage can keep you fighting despite grievous wounds." },
    { name: "Brutal Critical (2 dice)", level: 13, description: "You can roll two additional weapon damage dice when determining the extra damage for a critical hit." },
    { name: "Persistent Rage", level: 15, description: "Your rage is so fierce that it ends early only if you fall unconscious or if you choose to end it." },
    { name: "Brutal Critical (3 dice)", level: 17, description: "You can roll three additional weapon damage dice when determining the extra damage for a critical hit." },
    { name: "Indomitable Might", level: 18, description: "If your total for a Strength check is less than your Strength score, you can use that score in place of the total." },
    { name: "Primal Champion", level: 20, description: "You embody the power of the wilds. Your Strength and Constitution scores increase by 4. Your maximum for those scores is now 24." },
  ],
  paladin: [
    { name: "Divine Sense", level: 1, description: "The presence of strong evil registers on your senses like a noxious odor." },
    { name: "Lay on Hands", level: 1, description: "Your blessed touch can heal wounds. You have a pool of healing power that replenishes when you take a long rest." },
    { name: "Fighting Style", level: 2, description: "You adopt a particular style of fighting as your specialty." },
    { name: "Spellcasting", level: 2, description: "You have learned to draw on divine magic through meditation and prayer to cast spells as a cleric does." },
    { name: "Divine Smite", level: 2, description: "When you hit a creature with a melee weapon attack, you can expend one spell slot to deal radiant damage to the target, in addition to the weapon's damage." },
    { name: "Divine Health", level: 3, description: "The divine magic flowing through you makes you immune to disease." },
    { name: "Sacred Oath", level: 3, description: "You swear the oath that binds you as a paladin forever." },
    { name: "Extra Attack", level: 5, description: "You can attack twice when you take the Attack action on your turn." },
    { name: "Aura of Protection", level: 6, description: "Whenever you or a friendly creature within 10 feet of you must make a saving throw, the creature gains a bonus to the saving throw equal to your Charisma modifier." },
    { name: "Aura of Courage", level: 10, description: "You and friendly creatures within 10 feet of you can't be frightened while you are conscious." },
    { name: "Improved Divine Smite", level: 11, description: "Whenever you hit a creature with a melee weapon, the creature takes an extra 1d8 radiant damage." },
    { name: "Cleansing Touch", level: 14, description: "You can use your action to end one spell on yourself or on one willing creature that you touch." },
    { name: "Aura Improvements", level: 18, description: "The range of your auras increases to 30 feet." },
  ],
  ranger: [
    { name: "Favored Enemy", level: 1, description: "You have significant experience studying, tracking, hunting, and even talking to a certain type of enemy." },
    { name: "Natural Explorer", level: 1, description: "You are particularly familiar with one type of natural environment and are adept at traveling and surviving in such regions." },
    { name: "Fighting Style", level: 2, description: "You adopt a particular style of fighting as your specialty." },
    { name: "Spellcasting", level: 2, description: "You have learned to use the magical essence of nature to cast spells." },
    { name: "Ranger Archetype", level: 3, description: "You choose an archetype that you strive to emulate." },
    { name: "Primeval Awareness", level: 3, description: "You can use your action and expend one ranger spell slot to focus your awareness on the region around you." },
    { name: "Extra Attack", level: 5, description: "You can attack twice when you take the Attack action on your turn." },
    { name: "Land's Stride", level: 8, description: "Moving through nonmagical difficult terrain costs you no extra movement." },
    { name: "Hide in Plain Sight", level: 10, description: "You can spend 1 minute creating camouflage for yourself." },
    { name: "Vanish", level: 14, description: "You can use the Hide action as a bonus action on your turn." },
    { name: "Feral Senses", level: 18, description: "You gain preternatural senses that help you fight creatures you can't see." },
    { name: "Foe Slayer", level: 20, description: "You become an unparalleled hunter of your enemies." },
  ],
  monk: [
    { name: "Unarmored Defense", level: 1, description: "While you are wearing no armor and not wielding a shield, your AC equals 10 + your Dexterity modifier + your Wisdom modifier." },
    { name: "Martial Arts", level: 1, description: "Your practice of martial arts gives you mastery of combat styles that use unarmed strikes and monk weapons." },
    { name: "Ki", level: 2, description: "Your training allows you to harness the mystic energy of ki." },
    { name: "Unarmored Movement", level: 2, description: "Your speed increases by 10 feet while you are not wearing armor or wielding a shield." },
    { name: "Monastic Tradition", level: 3, description: "You commit yourself to a monastic tradition." },
    { name: "Deflect Missiles", level: 3, description: "You can use your reaction to deflect or catch the missile when you are hit by a ranged weapon attack." },
    { name: "Slow Fall", level: 4, description: "You can use your reaction when you fall to reduce any falling damage you take." },
    { name: "Extra Attack", level: 5, description: "You can attack twice when you take the Attack action on your turn." },
    { name: "Stunning Strike", level: 5, description: "You can interfere with the flow of ki in an opponent's body." },
    { name: "Ki-Empowered Strikes", level: 6, description: "Your unarmed strikes count as magical for the purpose of overcoming resistance and immunity to nonmagical attacks and damage." },
    { name: "Evasion", level: 7, description: "When you are subjected to an effect that allows you to make a Dexterity saving throw to take only half damage, you instead take no damage on a success." },
    { name: "Stillness of Mind", level: 7, description: "You can use your action to end one effect on yourself that is causing you to be charmed or frightened." },
    { name: "Purity of Body", level: 10, description: "Your mastery of the ki flowing through you makes you immune to disease and poison." },
    { name: "Tongue of the Sun and Moon", level: 13, description: "You learn to touch the ki of other minds so that you understand all spoken languages." },
    { name: "Diamond Soul", level: 14, description: "Your mastery of ki grants you proficiency in all saving throws." },
    { name: "Timeless Body", level: 15, description: "Your ki sustains you so that you suffer none of the frailty of old age." },
    { name: "Empty Body", level: 18, description: "You can use your action to spend 4 ki points to become invisible for 1 minute." },
    { name: "Perfect Self", level: 20, description: "When you roll for initiative and have no ki points remaining, you regain 4 ki points." },
  ],
  bard: [
    { name: "Spellcasting", level: 1, description: "You have learned to untangle and reshape the fabric of reality in harmony with your wishes and music." },
    { name: "Bardic Inspiration (d6)", level: 1, description: "You can inspire others through stirring words or music." },
    { name: "Jack of All Trades", level: 2, description: "You can add half your proficiency bonus, rounded down, to any ability check you make that doesn't already include your proficiency bonus." },
    { name: "Song of Rest (d6)", level: 2, description: "You can use soothing music or oration to help revitalize your wounded allies during a short rest." },
    { name: "Bard College", level: 3, description: "You delve into the advanced techniques of a bard college of your choice." },
    { name: "Expertise", level: 3, description: "Choose two of your skill proficiencies. Your proficiency bonus is doubled for any ability check you make that uses either of the chosen proficiencies." },
    { name: "Bardic Inspiration (d8)", level: 5, description: "Your Bardic Inspiration die becomes a d8." },
    { name: "Font of Inspiration", level: 5, description: "You regain all of your expended uses of Bardic Inspiration when you finish a short or long rest." },
    { name: "Countercharm", level: 6, description: "You gain the ability to use musical notes or words of power to disrupt mind-influencing effects." },
    { name: "Song of Rest (d8)", level: 9, description: "Your Song of Rest die becomes a d8." },
    { name: "Bardic Inspiration (d10)", level: 10, description: "Your Bardic Inspiration die becomes a d10." },
    { name: "Magical Secrets", level: 10, description: "You have plundered magical knowledge from a wide spectrum of disciplines. Choose two spells from any classes." },
    { name: "Song of Rest (d10)", level: 13, description: "Your Song of Rest die becomes a d10." },
    { name: "Magical Secrets (2)", level: 14, description: "Choose two additional spells from any classes." },
    { name: "Bardic Inspiration (d12)", level: 15, description: "Your Bardic Inspiration die becomes a d12." },
    { name: "Song of Rest (d12)", level: 17, description: "Your Song of Rest die becomes a d12." },
    { name: "Magical Secrets (3)", level: 18, description: "Choose two additional spells from any classes." },
    { name: "Superior Inspiration", level: 20, description: "When you roll initiative and have no uses of Bardic Inspiration left, you regain one use." },
  ],
  druid: [
    { name: "Druidic", level: 1, description: "You know Druidic, the secret language of druids." },
    { name: "Spellcasting", level: 1, description: "Drawing on the divine essence of nature itself, you can cast spells to shape that essence to your will." },
    { name: "Wild Shape", level: 2, description: "You can use your action to magically assume the shape of a beast that you have seen before." },
    { name: "Druid Circle", level: 2, description: "You choose to identify with a circle of druids." },
    { name: "Wild Shape Improvement", level: 4, description: "You can transform into a beast with a challenge rating as high as 1/2 (no flying speed)." },
    { name: "Wild Shape Improvement", level: 8, description: "You can transform into a beast with a challenge rating as high as 1 (no flying speed)." },
    { name: "Timeless Body", level: 18, description: "The primal magic that you wield causes you to age more slowly." },
    { name: "Beast Spells", level: 18, description: "You can cast many of your druid spells in any shape you assume using Wild Shape." },
    { name: "Archdruid", level: 20, description: "You can use your Wild Shape an unlimited number of times." },
  ],
  sorcerer: [
    { name: "Spellcasting", level: 1, description: "An event in your past, or in the life of a parent or ancestor, left an indelible mark on you, infusing you with arcane magic." },
    { name: "Sorcerous Origin", level: 1, description: "Choose a sorcerous origin, which describes the source of your innate magical power." },
    { name: "Font of Magic", level: 2, description: "You tap into a deep wellspring of magic within yourself. This wellspring is represented by sorcery points." },
    { name: "Metamagic", level: 3, description: "You gain the ability to twist your spells to suit your needs. You gain two Metamagic options of your choice." },
    { name: "Metamagic (2)", level: 10, description: "You learn an additional Metamagic option." },
    { name: "Metamagic (3)", level: 17, description: "You learn an additional Metamagic option." },
    { name: "Sorcerous Restoration", level: 20, description: "You regain 4 expended sorcery points whenever you finish a short rest." },
  ],
  warlock: [
    { name: "Otherworldly Patron", level: 1, description: "You have struck a bargain with an otherworldly being of your choice." },
    { name: "Pact Magic", level: 1, description: "Your arcane research and the magic bestowed on you by your patron have given you facility with spells." },
    { name: "Eldritch Invocations", level: 2, description: "In your study of occult lore, you have unearthed eldritch invocations, fragments of forbidden knowledge." },
    { name: "Pact Boon", level: 3, description: "Your otherworldly patron bestows a gift upon you for your loyal service." },
    { name: "Mystic Arcanum (6th level)", level: 11, description: "Your patron bestows upon you a magical secret called an arcanum. Choose one 6th-level spell." },
    { name: "Mystic Arcanum (7th level)", level: 13, description: "Choose one 7th-level spell as your arcanum." },
    { name: "Mystic Arcanum (8th level)", level: 15, description: "Choose one 8th-level spell as your arcanum." },
    { name: "Mystic Arcanum (9th level)", level: 17, description: "Choose one 9th-level spell as your arcanum." },
    { name: "Eldritch Master", level: 20, description: "You can draw on your inner reserve of mystical power while entreating your patron to regain expended spell slots." },
  ],
};

export function getFeaturesAtLevel(characterClass: string, level: number): ClassFeature[] {
  const classLower = characterClass.toLowerCase();
  const features = CLASS_FEATURES[classLower] || [];
  return features.filter(f => f.level === level);
}

export interface SubclassFeature {
  name: string;
  level: number;
  description: string;
}

export interface SubclassOption {
  id: string;
  name: string;
  description: string;
  features: SubclassFeature[];
}

export const SUBCLASS_SELECTION_LEVEL: Record<string, number> = {
  artificer:3,
  barbarian: 3,
  bard: 3,
  cleric: 1,
  druid: 2,
  fighter: 3,
  monk: 3,
  paladin: 3,
  ranger: 3,
  rogue: 3,
  sorcerer: 1,
  warlock: 1,
  wizard: 2,
};

export const SUBCLASS_OPTIONS: Record<string, SubclassOption[]> = {
  artificer:[{id:"alchemist",name:"Alchemist",description:"Specialize in elixirs, restoration and alchemical damage.",features:[
    {name:"Experimental Elixir",level:3,description:"Brew an elixir after a long rest or expend spell slots for more."},
    {name:"Alchemical Savant",level:5,description:"Improve one qualifying healing or damage roll when casting with alchemist’s supplies."},
    {name:"Restorative Reagents",level:9,description:"Elixirs also grant temporary hit points."},
    {name:"Chemical Mastery",level:15,description:"Resist acid and poison damage and become immune to poisoning."}
  ]}],
  barbarian: [
    {
      id: "berserker",
      name: "Path of the Berserker",
      description: "For some barbarians, rage is a means to an end—that end being violence. The Path of the Berserker is a path of untrammeled fury, slick with blood.",
      features: [
        { name: "Frenzy", level: 3, description: "You can go into a frenzy when you rage. If you do so, for the duration of your rage you can make a single melee weapon attack as a bonus action on each of your turns after this one. When your rage ends, you suffer one level of exhaustion." },
        { name: "Mindless Rage", level: 6, description: "You can't be charmed or frightened while raging. If you are charmed or frightened when you enter your rage, the effect is suspended for the duration of the rage." },
        { name: "Intimidating Presence", level: 10, description: "You can use your action to frighten someone with your menacing presence. When you do so, choose one creature that you can see within 30 feet of you." },
        { name: "Retaliation", level: 14, description: "When you take damage from a creature that is within 5 feet of you, you can use your reaction to make a melee weapon attack against that creature." },
      ],
    },
    {
      id: "totem_warrior",
      name: "Path of the Totem Warrior",
      description: "The Path of the Totem Warrior is a spiritual journey, as the barbarian accepts a spirit animal as guide, protector, and inspiration.",
      features: [
        { name: "Spirit Seeker", level: 3, description: "You gain the ability to cast the beast sense and speak with animals spells, but only as rituals." },
        { name: "Totem Spirit (Bear)", level: 3, description: "While raging, you have resistance to all damage except psychic damage. The spirit of the bear makes you tough enough to stand up to any punishment." },
        { name: "Aspect of the Beast", level: 6, description: "You gain a magical benefit based on the totem animal of your choice." },
        { name: "Spirit Walker", level: 10, description: "You can cast the commune with nature spell, but only as a ritual. When you do so, a spiritual version of one of your totem animals appears to convey the information you seek." },
        { name: "Totemic Attunement", level: 14, description: "You gain a magical benefit based on a totem animal of your choice." },
      ],
    },
  ],
  bard: [
    {
      id: "lore",
      name: "College of Lore",
      description: "Bards of the College of Lore know something about most things, collecting bits of knowledge from sources as diverse as scholarly tomes and peasant tales.",
      features: [
        { name: "Bonus Proficiencies", level: 3, description: "You gain proficiency with three skills of your choice." },
        { name: "Cutting Words", level: 3, description: "You learn how to use your wit to distract, confuse, and otherwise sap the confidence and competence of others." },
        { name: "Additional Magical Secrets", level: 6, description: "You learn two spells of your choice from any class. A spell you choose must be of a level you can cast." },
        { name: "Peerless Skill", level: 14, description: "When you make an ability check, you can expend one use of Bardic Inspiration. Roll a Bardic Inspiration die and add the number rolled to your ability check." },
      ],
    },
    {
      id: "valor",
      name: "College of Valor",
      description: "Bards of the College of Valor are daring skalds whose tales keep alive the memory of the great heroes of the past.",
      features: [
        { name: "Bonus Proficiencies", level: 3, description: "You gain proficiency with medium armor, shields, and martial weapons." },
        { name: "Combat Inspiration", level: 3, description: "A creature that has a Bardic Inspiration die from you can roll that die and add the number rolled to a weapon damage roll it just made or to its AC against one attack." },
        { name: "Extra Attack", level: 6, description: "You can attack twice, instead of once, whenever you take the Attack action on your turn." },
        { name: "Battle Magic", level: 14, description: "When you use your action to cast a bard spell, you can make one weapon attack as a bonus action." },
      ],
    },
  ],
  cleric: [
    {
      id: "life",
      name: "Life Domain",
      description: "The Life domain focuses on the vibrant positive energy—one of the fundamental forces of the universe—that sustains all life.",
      features: [
        { name: "Bonus Proficiency", level: 1, description: "You gain proficiency with heavy armor." },
        { name: "Disciple of Life", level: 1, description: "Your healing spells are more effective. Whenever you use a spell of 1st level or higher to restore hit points to a creature, the creature regains additional hit points equal to 2 + the spell's level." },
        { name: "Channel Divinity: Preserve Life", level: 2, description: "You can use your Channel Divinity to heal the badly injured. As an action, you present your holy symbol and evoke healing energy that can restore a number of hit points equal to five times your cleric level." },
        { name: "Blessed Healer", level: 6, description: "The healing spells you cast on others heal you as well. When you cast a spell of 1st level or higher that restores hit points to a creature other than you, you regain hit points equal to 2 + the spell's level." },
        { name: "Divine Strike", level: 8, description: "You gain the ability to infuse your weapon strikes with divine energy. Once on each of your turns when you hit a creature with a weapon attack, you can cause the attack to deal an extra 1d8 radiant damage to the target." },
        { name: "Supreme Healing", level: 17, description: "When you would normally roll one or more dice to restore hit points with a spell, you instead use the highest number possible for each die." },
      ],
    },
    {
      id: "light",
      name: "Light Domain",
      description: "Gods of light promote the ideals of rebirth and renewal, truth, vigilance, and beauty.",
      features: [
        { name: "Bonus Cantrip", level: 1, description: "You gain the light cantrip if you don't already know it." },
        { name: "Warding Flare", level: 1, description: "When you are attacked by a creature within 30 feet of you that you can see, you can use your reaction to impose disadvantage on the attack roll, causing light to flare before the attacker." },
        { name: "Channel Divinity: Radiance of the Dawn", level: 2, description: "You can use your Channel Divinity to harness sunlight, banishing darkness and dealing radiant damage to your foes." },
        { name: "Improved Flare", level: 6, description: "You can also use your Warding Flare feature when a creature that you can see within 30 feet of you attacks a creature other than you." },
        { name: "Potent Spellcasting", level: 8, description: "You add your Wisdom modifier to the damage you deal with any cleric cantrip." },
        { name: "Corona of Light", level: 17, description: "You can use your action to activate an aura of sunlight that lasts for 1 minute or until you dismiss it using another action." },
      ],
    },
    {
      id: "war",
      name: "War Domain",
      description: "War has many manifestations. It can make heroes of ordinary people. It can be desperate and horrific, with acts of cruelty and cowardice eclipsing instances of excellence and courage.",
      features: [
        { name: "Bonus Proficiencies", level: 1, description: "You gain proficiency with martial weapons and heavy armor." },
        { name: "War Priest", level: 1, description: "When you use the Attack action, you can make one weapon attack as a bonus action. You can use this feature a number of times equal to your Wisdom modifier." },
        { name: "Channel Divinity: Guided Strike", level: 2, description: "You can use your Channel Divinity to strike with supernatural accuracy. When you make an attack roll, you can use your Channel Divinity to gain a +10 bonus to the roll." },
        { name: "Channel Divinity: War God's Blessing", level: 6, description: "When a creature within 30 feet of you makes an attack roll, you can use your reaction to grant that creature a +10 bonus to the roll, using your Channel Divinity." },
        { name: "Divine Strike", level: 8, description: "Once on each of your turns when you hit a creature with a weapon attack, you can cause the attack to deal an extra 1d8 damage of the same type dealt by the weapon to the target." },
        { name: "Avatar of Battle", level: 17, description: "You gain resistance to bludgeoning, piercing, and slashing damage from nonmagical weapons." },
      ],
    },
  ],
  druid: [
    {
      id: "land",
      name: "Circle of the Land",
      description: "The Circle of the Land is made up of mystics and sages who safeguard ancient knowledge and rites through a vast oral tradition.",
      features: [
        { name: "Bonus Cantrip", level: 2, description: "You learn one additional druid cantrip of your choice." },
        { name: "Natural Recovery", level: 2, description: "During a short rest, you can recover expended spell slots. The spell slots can have a combined level that is equal to or less than half your druid level (rounded up)." },
        { name: "Land's Stride", level: 6, description: "Moving through nonmagical difficult terrain costs you no extra movement. You can also pass through nonmagical plants without being slowed by them and without taking damage from them." },
        { name: "Nature's Ward", level: 10, description: "You can't be charmed or frightened by elementals or fey, and you are immune to poison and disease." },
        { name: "Nature's Sanctuary", level: 14, description: "Creatures of the natural world sense your connection to nature and become hesitant to attack you." },
      ],
    },
    {
      id: "moon",
      name: "Circle of the Moon",
      description: "Druids of the Circle of the Moon are fierce guardians of the wilds. Their order gathers under the full moon to share news and trade warnings.",
      features: [
        { name: "Combat Wild Shape", level: 2, description: "You gain the ability to use Wild Shape on your turn as a bonus action, rather than as an action. Additionally, while you are transformed by Wild Shape, you can use a bonus action to expend one spell slot to regain 1d8 hit points per level of the spell slot expended." },
        { name: "Circle Forms", level: 2, description: "You can transform into a beast with a challenge rating as high as 1. You can transform into a beast with a challenge rating as high as your druid level divided by 3, rounded down." },
        { name: "Primal Strike", level: 6, description: "Your attacks in beast form count as magical for the purpose of overcoming resistance and immunity to nonmagical attacks and damage." },
        { name: "Elemental Wild Shape", level: 10, description: "You can expend two uses of Wild Shape at the same time to transform into an air elemental, an earth elemental, a fire elemental, or a water elemental." },
        { name: "Thousand Forms", level: 14, description: "You have learned to use magic to alter your physical form in more subtle ways. You can cast the alter self spell at will." },
      ],
    },
  ],
  fighter: [
    {
      id: "champion",
      name: "Champion",
      description: "The archetypal Champion focuses on the development of raw physical power honed to deadly perfection.",
      features: [
        { name: "Improved Critical", level: 3, description: "Your weapon attacks score a critical hit on a roll of 19 or 20." },
        { name: "Remarkable Athlete", level: 7, description: "You can add half your proficiency bonus (round up) to any Strength, Dexterity, or Constitution check you make that doesn't already use your proficiency bonus." },
        { name: "Additional Fighting Style", level: 10, description: "You can choose a second option from the Fighting Style class feature." },
        { name: "Superior Critical", level: 15, description: "Your weapon attacks score a critical hit on a roll of 18-20." },
        { name: "Survivor", level: 18, description: "You attain the pinnacle of resilience in battle. At the start of each of your turns, you regain hit points equal to 5 + your Constitution modifier if you have no more than half of your hit points left." },
      ],
    },
    {
      id: "battle_master",
      name: "Battle Master",
      description: "Those who emulate the archetypal Battle Master employ martial techniques passed down through generations.",
      features: [
        { name: "Combat Superiority", level: 3, description: "You learn three maneuvers of your choice. You have four superiority dice, which are d8s. A superiority die is expended when you use it." },
        { name: "Student of War", level: 3, description: "You gain proficiency with one type of artisan's tools of your choice." },
        { name: "Know Your Enemy", level: 7, description: "If you spend at least 1 minute observing or interacting with another creature outside combat, you can learn certain information about its capabilities compared to your own." },
        { name: "Improved Combat Superiority", level: 10, description: "Your superiority dice turn into d10s. At 18th level, they turn into d12s." },
        { name: "Relentless", level: 15, description: "When you roll initiative and have no superiority dice remaining, you regain one superiority die." },
      ],
    },
    {
      id: "eldritch_knight",
      name: "Eldritch Knight",
      description: "The archetypal Eldritch Knight combines the martial mastery common to all fighters with a careful study of magic.",
      features: [
        { name: "Spellcasting", level: 3, description: "You augment your martial prowess with the ability to cast spells. You learn two cantrips and three 1st-level wizard spells." },
        { name: "Weapon Bond", level: 3, description: "You learn a ritual that creates a magical bond between yourself and one weapon. You can't be disarmed of a bonded weapon unless you are incapacitated." },
        { name: "War Magic", level: 7, description: "When you use your action to cast a cantrip, you can make one weapon attack as a bonus action." },
        { name: "Eldritch Strike", level: 10, description: "When you hit a creature with a weapon attack, that creature has disadvantage on the next saving throw it makes against a spell you cast before the end of your next turn." },
        { name: "Arcane Charge", level: 15, description: "When you use Action Surge, you can teleport up to 30 feet to an unoccupied space you can see." },
        { name: "Improved War Magic", level: 18, description: "When you use your action to cast a spell, you can make one weapon attack as a bonus action." },
      ],
    },
  ],
  monk: [
    {
      id: "open_hand",
      name: "Way of the Open Hand",
      description: "Monks of the Way of the Open Hand are the ultimate masters of martial arts combat, whether armed or unarmed.",
      features: [
        { name: "Open Hand Technique", level: 3, description: "Whenever you hit a creature with one of the attacks granted by your Flurry of Blows, you can impose one of several effects on that target." },
        { name: "Wholeness of Body", level: 6, description: "You gain the ability to heal yourself. As an action, you can regain hit points equal to three times your monk level. You must finish a long rest before you can use this feature again." },
        { name: "Tranquility", level: 11, description: "You can enter a special meditation that surrounds you with an aura of peace. At the end of a long rest, you gain the effect of a sanctuary spell that lasts until the start of your next long rest." },
        { name: "Quivering Palm", level: 17, description: "You gain the ability to set up lethal vibrations in someone's body. When you hit a creature with an unarmed strike, you can spend 3 ki points to start these imperceptible vibrations, which last for a number of days equal to your monk level." },
      ],
    },
    {
      id: "shadow",
      name: "Way of Shadow",
      description: "Monks of the Way of Shadow follow a tradition that values stealth and subterfuge.",
      features: [
        { name: "Shadow Arts", level: 3, description: "You can use your ki to duplicate the effects of certain spells. You can spend 2 ki points to cast darkness, darkvision, pass without trace, or silence." },
        { name: "Shadow Step", level: 6, description: "You gain the ability to step from one shadow into another. When you are in dim light or darkness, as a bonus action you can teleport up to 60 feet to an unoccupied space you can see that is also in dim light or darkness." },
        { name: "Cloak of Shadows", level: 11, description: "You have learned to become one with the shadows. When you are in an area of dim light or darkness, you can use your action to become invisible." },
        { name: "Opportunist", level: 17, description: "Whenever a creature within 5 feet of you is hit by an attack made by a creature other than you, you can use your reaction to make a melee attack against that creature." },
      ],
    },
  ],
  paladin: [
    {
      id: "devotion",
      name: "Oath of Devotion",
      description: "The Oath of Devotion binds a paladin to the loftiest ideals of justice, virtue, and order.",
      features: [
        { name: "Channel Divinity: Sacred Weapon", level: 3, description: "As an action, you can imbue one weapon that you are holding with positive energy. For 1 minute, you add your Charisma modifier to attack rolls made with that weapon." },
        { name: "Channel Divinity: Turn the Unholy", level: 3, description: "As an action, you present your holy symbol and speak a prayer censuring fiends and undead. Each fiend or undead that can see or hear you within 30 feet of you must make a Wisdom saving throw." },
        { name: "Aura of Devotion", level: 7, description: "You and friendly creatures within 10 feet of you can't be charmed while you are conscious." },
        { name: "Purity of Spirit", level: 15, description: "You are always under the effects of a protection from evil and good spell." },
        { name: "Holy Nimbus", level: 20, description: "As an action, you can emanate an aura of sunlight. For 1 minute, bright light shines from you in a 30-foot radius, and dim light shines 30 feet beyond that." },
      ],
    },
    {
      id: "vengeance",
      name: "Oath of Vengeance",
      description: "The Oath of Vengeance is a solemn commitment to punish those who have committed a grievous sin.",
      features: [
        { name: "Channel Divinity: Abjure Enemy", level: 3, description: "As an action, you present your holy symbol and speak a prayer of denunciation, using your Channel Divinity. Choose one creature within 60 feet of you that you can see." },
        { name: "Channel Divinity: Vow of Enmity", level: 3, description: "As a bonus action, you can utter a vow of enmity against a creature you can see within 10 feet of you. You gain advantage on attack rolls against the creature for 1 minute." },
        { name: "Relentless Avenger", level: 7, description: "When you hit a creature with an opportunity attack, you can move up to half your speed immediately after the attack and as part of the same reaction." },
        { name: "Soul of Vengeance", level: 15, description: "When a creature under the effect of your Vow of Enmity makes an attack, you can use your reaction to make a melee weapon attack against that creature." },
        { name: "Avenging Angel", level: 20, description: "You can assume the form of an angelic avenger. For 1 hour, you have a flying speed of 60 feet, and you emanate an aura of menace in a 30-foot radius." },
      ],
    },
  ],
  ranger: [
    {
      id: "hunter",
      name: "Hunter",
      description: "Emulating the Hunter archetype means accepting your place as a bulwark between civilization and the terrors of the wilderness.",
      features: [
        { name: "Hunter's Prey", level: 3, description: "You gain one of the following features of your choice: Colossus Slayer, Giant Killer, or Horde Breaker." },
        { name: "Defensive Tactics", level: 7, description: "You gain one of the following features of your choice: Escape the Horde, Multiattack Defense, or Steel Will." },
        { name: "Multiattack", level: 11, description: "You gain one of the following features of your choice: Volley or Whirlwind Attack." },
        { name: "Superior Hunter's Defense", level: 15, description: "You gain one of the following features of your choice: Evasion, Stand Against the Tide, or Uncanny Dodge." },
      ],
    },
    {
      id: "beast_master",
      name: "Beast Master",
      description: "The Beast Master archetype embodies a friendship between the civilized races and the beasts of the world.",
      features: [
        { name: "Ranger's Companion", level: 3, description: "You gain a beast companion that accompanies you on your adventures and is trained to fight alongside you." },
        { name: "Exceptional Training", level: 7, description: "On any of your turns when your beast companion doesn't attack, you can use a bonus action to command the beast to take the Dash, Disengage, or Help action on its turn." },
        { name: "Bestial Fury", level: 11, description: "Your beast companion can make two attacks when you command it to use the Attack action." },
        { name: "Share Spells", level: 15, description: "When you cast a spell targeting yourself, you can also affect your beast companion with the spell if the beast is within 30 feet of you." },
      ],
    },
  ],
  rogue: [
    {
      id: "thief",
      name: "Thief",
      description: "You hone your skills in the larcenous arts. Burglars, bandits, cutpurses, and other criminals typically follow this archetype.",
      features: [
        { name: "Fast Hands", level: 3, description: "You can use the bonus action granted by your Cunning Action to make a Dexterity (Sleight of Hand) check, use your thieves' tools to disarm a trap or open a lock, or take the Use an Object action." },
        { name: "Second-Story Work", level: 3, description: "You gain the ability to climb faster than normal; climbing no longer costs you extra movement. In addition, when you make a running jump, the distance you cover increases by a number of feet equal to your Dexterity modifier." },
        { name: "Supreme Sneak", level: 9, description: "You have advantage on a Dexterity (Stealth) check if you move no more than half your speed on the same turn." },
        { name: "Use Magic Device", level: 13, description: "You have learned enough about the workings of magic that you can improvise the use of items even when they are not intended for you. You ignore all class, race, and level requirements on the use of magic items." },
        { name: "Thief's Reflexes", level: 17, description: "You have become adept at laying ambushes and quickly escaping danger. You can take two turns during the first round of any combat." },
      ],
    },
    {
      id: "assassin",
      name: "Assassin",
      description: "You focus your training on the grim art of death. Those who adhere to this archetype are diverse.",
      features: [
        { name: "Bonus Proficiencies", level: 3, description: "You gain proficiency with the disguise kit and the poisoner's kit." },
        { name: "Assassinate", level: 3, description: "You are at your deadliest when you get the drop on your enemies. You have advantage on attack rolls against any creature that hasn't taken a turn in the combat yet. In addition, any hit you score against a creature that is surprised is a critical hit." },
        { name: "Infiltration Expertise", level: 9, description: "You can unfailingly create false identities for yourself. You must spend seven days and 25 gp to establish the history, profession, and affiliations for an identity." },
        { name: "Impostor", level: 13, description: "You gain the ability to unerringly mimic another person's speech, writing, and behavior." },
        { name: "Death Strike", level: 17, description: "When you attack and hit a creature that is surprised, it must make a Constitution saving throw (DC 8 + your Dexterity modifier + your proficiency bonus). On a failed save, double the damage of your attack against the creature." },
      ],
    },
  ],
  sorcerer: [
    {
      id: "draconic",
      name: "Draconic Bloodline",
      description: "Your innate magic comes from draconic magic that was mingled with your blood or that of your ancestors.",
      features: [
        { name: "Dragon Ancestor", level: 1, description: "You choose one type of dragon as your ancestor. The damage type associated with each dragon is used by features you gain later." },
        { name: "Draconic Resilience", level: 1, description: "As magic flows through your body, it causes physical traits of your dragon ancestors to emerge. Your hit point maximum increases by 1 and increases by 1 again whenever you gain a level in this class. Additionally, parts of your skin are covered by a thin sheen of dragon-like scales. When you aren't wearing armor, your AC equals 13 + your Dexterity modifier." },
        { name: "Elemental Affinity", level: 6, description: "When you cast a spell that deals damage of the type associated with your draconic ancestry, you can add your Charisma modifier to one damage roll of that spell." },
        { name: "Dragon Wings", level: 14, description: "You gain the ability to sprout a pair of dragon wings from your back, gaining a flying speed equal to your current speed." },
        { name: "Draconic Presence", level: 18, description: "You can channel the dread presence of your dragon ancestor, causing those around you to become awestruck or frightened." },
      ],
    },
    {
      id: "wild_magic",
      name: "Wild Magic",
      description: "Your innate magic comes from the wild forces of chaos that underlie the order of existence.",
      features: [
        { name: "Wild Magic Surge", level: 1, description: "Your spellcasting can unleash surges of untamed magic. Once per turn, the DM can have you roll a d20 immediately after you cast a sorcerer spell of 1st level or higher." },
        { name: "Tides of Chaos", level: 1, description: "You can manipulate the forces of chance and chaos to gain advantage on one attack roll, ability check, or saving throw." },
        { name: "Bend Luck", level: 6, description: "You have the ability to twist fate using your wild magic. When another creature you can see makes an attack roll, an ability check, or a saving throw, you can use your reaction and spend 2 sorcery points to roll 1d4 and apply the number rolled as a bonus or penalty to the creature's roll." },
        { name: "Controlled Chaos", level: 14, description: "You gain a modicum of control over the surges of your wild magic. Whenever you roll on the Wild Magic Surge table, you can roll twice and use either number." },
        { name: "Spell Bombardment", level: 18, description: "When you roll damage for a spell and roll the highest number possible on any of the dice, choose one of those dice, roll it again and add that roll to the damage." },
      ],
    },
  ],
  warlock: [
    {
      id: "fiend",
      name: "The Fiend",
      description: "You have made a pact with a fiend from the lower planes of existence, a being whose aims are evil.",
      features: [
        { name: "Dark One's Blessing", level: 1, description: "When you reduce a hostile creature to 0 hit points, you gain temporary hit points equal to your Charisma modifier + your warlock level (minimum of 1)." },
        { name: "Dark One's Own Luck", level: 6, description: "You can call on your patron to alter fate in your favor. When you make an ability check or a saving throw, you can use this feature to add a d10 to your roll." },
        { name: "Fiendish Resilience", level: 10, description: "You can choose one damage type when you finish a short or long rest. You gain resistance to that damage type until you choose a different one with this feature." },
        { name: "Hurl Through Hell", level: 14, description: "When you hit a creature with an attack, you can use this feature to instantly transport the target through the lower planes." },
      ],
    },
    {
      id: "archfey",
      name: "The Archfey",
      description: "Your patron is a lord or lady of the fey, a creature of legend who holds secrets that were forgotten before the mortal races were born.",
      features: [
        { name: "Fey Presence", level: 1, description: "Your patron bestows upon you the ability to project the beguiling and fearsome presence of the fey. As an action, you can cause each creature in a 10-foot cube originating from you to make a Wisdom saving throw against your warlock spell save DC." },
        { name: "Misty Escape", level: 6, description: "You can vanish in a puff of mist in response to harm. When you take damage, you can use your reaction to turn invisible and teleport up to 60 feet to an unoccupied space you can see." },
        { name: "Beguiling Defenses", level: 10, description: "Your patron teaches you how to turn the mind-affecting magic of your enemies against them. You are immune to being charmed, and when another creature attempts to charm you, you can use your reaction to attempt to turn the charm back on that creature." },
        { name: "Dark Delirium", level: 14, description: "You can plunge a creature into an illusory realm. As an action, choose a creature that you can see within 60 feet of you." },
      ],
    },
    {
      id: "great_old_one",
      name: "The Great Old One",
      description: "Your patron is a mysterious entity whose nature is utterly foreign to the fabric of reality.",
      features: [
        { name: "Awakened Mind", level: 1, description: "Your alien knowledge gives you the ability to touch the minds of other creatures. You can telepathically speak to any creature you can see within 30 feet of you." },
        { name: "Entropic Ward", level: 6, description: "You learn to magically ward yourself against attack and to turn an enemy's failed strike into good luck for yourself. When a creature makes an attack roll against you, you can use your reaction to impose disadvantage on that roll." },
        { name: "Thought Shield", level: 10, description: "Your thoughts can't be read by telepathy or other means unless you allow it. You also have resistance to psychic damage, and whenever a creature deals psychic damage to you, that creature takes the same amount of damage that you do." },
        { name: "Create Thrall", level: 14, description: "You gain the ability to infect a humanoid's mind with the alien magic of your patron." },
      ],
    },
  ],
  wizard: [
    {
      id: "evocation",
      name: "School of Evocation",
      description: "You focus your study on magic that creates powerful elemental effects such as bitter cold, searing flame, rolling thunder, crackling lightning, and burning acid.",
      features: [
        { name: "Evocation Savant", level: 2, description: "The gold and time you must spend to copy an evocation spell into your spellbook is halved." },
        { name: "Sculpt Spells", level: 2, description: "You can create pockets of relative safety within the effects of your evocation spells. When you cast an evocation spell that affects other creatures that you can see, you can choose a number of them equal to 1 + the spell's level." },
        { name: "Potent Cantrip", level: 6, description: "Your damaging cantrips affect even creatures that avoid the brunt of the effect. When a creature succeeds on a saving throw against your cantrip, the creature takes half the cantrip's damage (if any) but suffers no additional effect from the cantrip." },
        { name: "Empowered Evocation", level: 10, description: "You can add your Intelligence modifier to one damage roll of any wizard evocation spell you cast." },
        { name: "Overchannel", level: 14, description: "You can increase the power of your simpler spells. When you cast a wizard spell of 1st through 5th level that deals damage, you can deal maximum damage with that spell." },
      ],
    },
    {
      id: "abjuration",
      name: "School of Abjuration",
      description: "The School of Abjuration emphasizes magic that blocks, banishes, or protects.",
      features: [
        { name: "Abjuration Savant", level: 2, description: "The gold and time you must spend to copy an abjuration spell into your spellbook is halved." },
        { name: "Arcane Ward", level: 2, description: "You can weave magic around yourself for protection. When you cast an abjuration spell of 1st level or higher, you can simultaneously use a strand of the spell's magic to create a magical ward on yourself that lasts until you finish a long rest." },
        { name: "Projected Ward", level: 6, description: "When a creature that you can see within 30 feet of you takes damage, you can use your reaction to cause your Arcane Ward to absorb that damage." },
        { name: "Improved Abjuration", level: 10, description: "When you cast an abjuration spell that requires you to make an ability check as a part of casting that spell (as in counterspell and dispel magic), you add your proficiency bonus to that ability check." },
        { name: "Spell Resistance", level: 14, description: "You have advantage on saving throws against spells. Furthermore, you have resistance against the damage of spells." },
      ],
    },
    {
      id: "divination",
      name: "School of Divination",
      description: "The counsel of a diviner is sought by royalty and commoners alike, for all seek a clearer understanding of the past, present, and future.",
      features: [
        { name: "Divination Savant", level: 2, description: "The gold and time you must spend to copy a divination spell into your spellbook is halved." },
        { name: "Portent", level: 2, description: "Glimpses of the future begin to press in on your awareness. When you finish a long rest, roll two d20s and record the numbers rolled. You can replace any attack roll, saving throw, or ability check made by you or a creature that you can see with one of these foretelling rolls." },
        { name: "Expert Divination", level: 6, description: "Casting divination spells comes so easily to you that it expends only a fraction of your spellcasting efforts. When you cast a divination spell of 2nd level or higher using a spell slot, you regain one expended spell slot." },
        { name: "The Third Eye", level: 10, description: "You can use your action to increase your powers of perception. When you do so, choose one of the following benefits, which lasts until you are incapacitated or you take a short or long rest." },
        { name: "Greater Portent", level: 14, description: "The visions in your dreams intensify and paint a more accurate picture in your mind of what is to come. You roll three d20s for your Portent feature, rather than two." },
      ],
    },
  ],
};

export function getSubclassSelectionLevel(characterClass: string): number | null {
  const classLower = characterClass.toLowerCase();
  return SUBCLASS_SELECTION_LEVEL[classLower] || null;
}

export function getSubclassOptions(characterClass: string): SubclassOption[] {
  const classLower = characterClass.toLowerCase();
  return SUBCLASS_OPTIONS[classLower] || [];
}

export function getSubclassById(characterClass: string, subclassId: string): SubclassOption | null {
  const options = getSubclassOptions(characterClass);
  const slug=(text:string)=>text.toLowerCase().replace(/[^a-z0-9]+/g,"");
  const id=slug(subclassId);
  return options.find(s=>slug(s.id)===id||slug(s.name)===id)??null;
}

export function getSubclassFeaturesAtLevel(characterClass: string, subclassId: string, level: number): SubclassFeature[] {
  const subclass = getSubclassById(characterClass, subclassId);
  if (!subclass) return [];
  return subclass.features.filter(f => f.level === level);
}

export function needsSubclassChoice(characterClass: string, newLevel: number, currentSubclass: string | null | undefined): boolean {
  const selectionLevel = getSubclassSelectionLevel(characterClass);
  if (selectionLevel === null) return false;
  return newLevel >= selectionLevel && !currentSubclass;
}

export function getNewFeaturesOnLevelUp(characterClass: string, newLevel: number): ClassFeature[] {
  return getFeaturesAtLevel(characterClass, newLevel);
}

export const SPELL_SLOTS_BY_LEVEL: Record<number, Record<number, number>> = {
  1: { 1: 2 },
  2: { 1: 3 },
  3: { 1: 4, 2: 2 },
  4: { 1: 4, 2: 3 },
  5: { 1: 4, 2: 3, 3: 2 },
  6: { 1: 4, 2: 3, 3: 3 },
  7: { 1: 4, 2: 3, 3: 3, 4: 1 },
  8: { 1: 4, 2: 3, 3: 3, 4: 2 },
  9: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1 },
  10: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 },
  11: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1 },
  12: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1 },
  13: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1 },
  14: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1 },
  15: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1 },
  16: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1 },
  17: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1, 9: 1 },
  18: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 1, 7: 1, 8: 1, 9: 1 },
  19: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 1, 8: 1, 9: 1 },
  20: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 2, 8: 1, 9: 1 },
};

export const HALF_CASTER_SPELL_SLOTS: Record<number, Record<number, number>> = {
  2: { 1: 2 },
  3: { 1: 3 },
  4: { 1: 3 },
  5: { 1: 4, 2: 2 },
  6: { 1: 4, 2: 2 },
  7: { 1: 4, 2: 3 },
  8: { 1: 4, 2: 3 },
  9: { 1: 4, 2: 3, 3: 2 },
  10: { 1: 4, 2: 3, 3: 2 },
  11: { 1: 4, 2: 3, 3: 3 },
  12: { 1: 4, 2: 3, 3: 3 },
  13: { 1: 4, 2: 3, 3: 3, 4: 1 },
  14: { 1: 4, 2: 3, 3: 3, 4: 1 },
  15: { 1: 4, 2: 3, 3: 3, 4: 2 },
  16: { 1: 4, 2: 3, 3: 3, 4: 2 },
  17: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1 },
  18: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1 },
  19: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 },
  20: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 },
};

export const WARLOCK_SPELL_SLOTS: Record<number, { slots: number; level: number }> = {
  1: { slots: 1, level: 1 },
  2: { slots: 2, level: 1 },
  3: { slots: 2, level: 2 },
  4: { slots: 2, level: 2 },
  5: { slots: 2, level: 3 },
  6: { slots: 2, level: 3 },
  7: { slots: 2, level: 4 },
  8: { slots: 2, level: 4 },
  9: { slots: 2, level: 5 },
  10: { slots: 2, level: 5 },
  11: { slots: 3, level: 5 },
  12: { slots: 3, level: 5 },
  13: { slots: 3, level: 5 },
  14: { slots: 3, level: 5 },
  15: { slots: 3, level: 5 },
  16: { slots: 3, level: 5 },
  17: { slots: 4, level: 5 },
  18: { slots: 4, level: 5 },
  19: { slots: 4, level: 5 },
  20: { slots: 4, level: 5 },
};

export function getSpellSlotsForLevel(characterClass: string, level: number): Record<number, number> {
  const classLower = characterClass.toLowerCase();
  
  const fullCasters = ['wizard', 'cleric', 'druid', 'sorcerer', 'bard'];
  const halfCasters = ['paladin', 'ranger'];
  
  if (fullCasters.includes(classLower)) {
    return SPELL_SLOTS_BY_LEVEL[level] || {};
  }
  
  if (halfCasters.includes(classLower)) {
    return HALF_CASTER_SPELL_SLOTS[level] || {};
  }
  
  if (classLower === 'warlock') {
    const warlockSlots = WARLOCK_SPELL_SLOTS[level];
    if (warlockSlots) {
      const slots: Record<number, number> = {};
      slots[warlockSlots.level] = warlockSlots.slots;
      return slots;
    }
    return {};
  }
  
  return {};
}

export function getSneakAttackDice(level: number): number {
  return Math.ceil(level / 2);
}

export function getRageBonus(level: number): number {
  if (level >= 16) return 4;
  if (level >= 9) return 3;
  return 2;
}

export function getRageUses(level: number): number {
  if (level >= 20) return Infinity;
  if (level >= 17) return 6;
  if (level >= 12) return 5;
  if (level >= 6) return 4;
  if (level >= 3) return 3;
  return 2;
}

export function getKiPoints(level: number): number {
  return level >= 2 ? level : 0;
}

export function getLayOnHandsPool(level: number): number {
  return level * 5;
}

export function getBardicInspirationDie(level: number): number {
  if (level >= 15) return 12;
  if (level >= 10) return 10;
  if (level >= 5) return 8;
  return 6;
}

export function getSorceryPoints(level: number): number {
  return level >= 2 ? level : 0;
}

export interface LevelUpResult {
  newLevel: number;
  hpGain: {
    roll1: number;
    roll2: number;
    dieResult: number;
    conMod: number;
    total: number;
  };
  newMaxHp: number;
  proficiencyBonus: number;
  newFeatures: ClassFeature[];
  hasASI: boolean;
  newSpellSlots?: Record<number, number>;
  classResourceUpdates?: Record<string, any>;
}
