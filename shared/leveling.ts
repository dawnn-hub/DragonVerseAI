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
