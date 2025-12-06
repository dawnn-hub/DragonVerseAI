export interface RacialSpell {
  name: string;
  level: number;
  school: string;
  unlockLevel: number;
  usesPerRest: number;
  restType: 'short' | 'long';
  ability: 'INT' | 'WIS' | 'CHA' | 'CON';
  description: string;
}

export interface RacialSpellSource {
  race: string;
  subrace?: string;
  spells: RacialSpell[];
}

export const RACIAL_SPELLS: RacialSpellSource[] = [
  {
    race: 'Tiefling',
    spells: [
      { name: 'Thaumaturgy', level: 0, school: 'Transmutation', unlockLevel: 1, usesPerRest: -1, restType: 'long', ability: 'CHA', description: 'Manifest minor wonders - flickering flames, tremors, thunderous voice.' },
      { name: 'Hellish Rebuke', level: 1, school: 'Evocation', unlockLevel: 3, usesPerRest: 1, restType: 'long', ability: 'CHA', description: 'When damaged, surrounds attacker in hellish flames. Cast at 2nd level.' },
      { name: 'Darkness', level: 2, school: 'Evocation', unlockLevel: 5, usesPerRest: 1, restType: 'long', ability: 'CHA', description: 'Magical darkness spreads from a point, blocking darkvision.' }
    ]
  },
  {
    race: 'Drow',
    subrace: 'Drow',
    spells: [
      { name: 'Dancing Lights', level: 0, school: 'Evocation', unlockLevel: 1, usesPerRest: -1, restType: 'long', ability: 'CHA', description: 'Create up to 4 torch-sized lights within range.' },
      { name: 'Faerie Fire', level: 1, school: 'Evocation', unlockLevel: 3, usesPerRest: 1, restType: 'long', ability: 'CHA', description: 'Outlines creatures in colored light, granting advantage on attacks.' },
      { name: 'Darkness', level: 2, school: 'Evocation', unlockLevel: 5, usesPerRest: 1, restType: 'long', ability: 'CHA', description: 'Magical darkness spreads from a point, blocking darkvision.' }
    ]
  },
  {
    race: 'High Elf',
    subrace: 'High Elf',
    spells: [
      { name: 'Prestidigitation', level: 0, school: 'Transmutation', unlockLevel: 1, usesPerRest: -1, restType: 'long', ability: 'INT', description: 'Perform minor magical tricks - light, clean, warm, flavor.' }
    ]
  },
  {
    race: 'Forest Gnome',
    subrace: 'Forest Gnome',
    spells: [
      { name: 'Minor Illusion', level: 0, school: 'Illusion', unlockLevel: 1, usesPerRest: -1, restType: 'long', ability: 'INT', description: 'Create a sound or image of an object within range.' }
    ]
  },
  {
    race: 'Aasimar',
    spells: [
      { name: 'Light', level: 0, school: 'Evocation', unlockLevel: 1, usesPerRest: -1, restType: 'long', ability: 'CHA', description: 'Touch object to make it shed bright light in 20-foot radius.' },
      { name: 'Lesser Restoration', level: 2, school: 'Abjuration', unlockLevel: 3, usesPerRest: 1, restType: 'long', ability: 'CHA', description: 'End one disease or condition afflicting a creature.' }
    ]
  },
  {
    race: 'Aasimar',
    subrace: 'Protector Aasimar',
    spells: [
      { name: 'Light', level: 0, school: 'Evocation', unlockLevel: 1, usesPerRest: -1, restType: 'long', ability: 'CHA', description: 'Touch object to make it shed bright light in 20-foot radius.' },
      { name: 'Lesser Restoration', level: 2, school: 'Abjuration', unlockLevel: 3, usesPerRest: 1, restType: 'long', ability: 'CHA', description: 'End one disease or condition afflicting a creature.' },
      { name: 'Daylight', level: 3, school: 'Evocation', unlockLevel: 5, usesPerRest: 1, restType: 'long', ability: 'CHA', description: '60-foot sphere of bright light, dispels darkness.' }
    ]
  },
  {
    race: 'Aasimar',
    subrace: 'Scourge Aasimar',
    spells: [
      { name: 'Light', level: 0, school: 'Evocation', unlockLevel: 1, usesPerRest: -1, restType: 'long', ability: 'CHA', description: 'Touch object to make it shed bright light in 20-foot radius.' },
      { name: 'Lesser Restoration', level: 2, school: 'Abjuration', unlockLevel: 3, usesPerRest: 1, restType: 'long', ability: 'CHA', description: 'End one disease or condition afflicting a creature.' }
    ]
  },
  {
    race: 'Aasimar',
    subrace: 'Fallen Aasimar',
    spells: [
      { name: 'Light', level: 0, school: 'Evocation', unlockLevel: 1, usesPerRest: -1, restType: 'long', ability: 'CHA', description: 'Touch object to make it shed bright light in 20-foot radius.' },
      { name: 'Lesser Restoration', level: 2, school: 'Abjuration', unlockLevel: 3, usesPerRest: 1, restType: 'long', ability: 'CHA', description: 'End one disease or condition afflicting a creature.' }
    ]
  },
  {
    race: 'Firbolg',
    spells: [
      { name: 'Detect Magic', level: 1, school: 'Divination', unlockLevel: 1, usesPerRest: 1, restType: 'short', ability: 'WIS', description: 'Sense magic within 30 feet, see faint aura around magical creatures/objects.' },
      { name: 'Disguise Self', level: 1, school: 'Illusion', unlockLevel: 1, usesPerRest: 1, restType: 'short', ability: 'WIS', description: 'Change appearance including clothing, armor, weapons, and belongings.' }
    ]
  },
  {
    race: 'Genasi',
    subrace: 'Air Genasi',
    spells: [
      { name: 'Levitate', level: 2, school: 'Transmutation', unlockLevel: 3, usesPerRest: 1, restType: 'long', ability: 'CON', description: 'Rise vertically up to 20 feet, remain suspended for duration.' }
    ]
  },
  {
    race: 'Genasi',
    subrace: 'Earth Genasi',
    spells: [
      { name: 'Pass Without Trace', level: 2, school: 'Abjuration', unlockLevel: 3, usesPerRest: 1, restType: 'long', ability: 'CON', description: '+10 Stealth to all creatures within 30 feet of you.' }
    ]
  },
  {
    race: 'Genasi',
    subrace: 'Fire Genasi',
    spells: [
      { name: 'Produce Flame', level: 0, school: 'Conjuration', unlockLevel: 1, usesPerRest: -1, restType: 'long', ability: 'CON', description: 'Flickering flame appears in your hand, can be hurled at enemies.' },
      { name: 'Burning Hands', level: 1, school: 'Evocation', unlockLevel: 3, usesPerRest: 1, restType: 'long', ability: 'CON', description: '15-foot cone of flames deals 3d6 fire damage.' }
    ]
  },
  {
    race: 'Genasi',
    subrace: 'Water Genasi',
    spells: [
      { name: 'Shape Water', level: 0, school: 'Transmutation', unlockLevel: 1, usesPerRest: -1, restType: 'long', ability: 'CON', description: 'Control water within 30 feet, move, freeze, or change color.' },
      { name: 'Create or Destroy Water', level: 1, school: 'Transmutation', unlockLevel: 3, usesPerRest: 1, restType: 'long', ability: 'CON', description: 'Create up to 10 gallons of water or destroy fog/mist.' }
    ]
  },
  {
    race: 'Yuan-ti Pureblood',
    spells: [
      { name: 'Poison Spray', level: 0, school: 'Conjuration', unlockLevel: 1, usesPerRest: -1, restType: 'long', ability: 'CHA', description: 'Puff of noxious gas deals 1d12 poison damage on failed CON save.' },
      { name: 'Animal Friendship', level: 1, school: 'Enchantment', unlockLevel: 1, usesPerRest: -1, restType: 'long', ability: 'CHA', description: 'Charm a beast (snakes only) for 24 hours.' },
      { name: 'Suggestion', level: 2, school: 'Enchantment', unlockLevel: 3, usesPerRest: 1, restType: 'long', ability: 'CHA', description: 'Suggest a course of action to a creature that fails its WIS save.' }
    ]
  },
  {
    race: 'Triton',
    spells: [
      { name: 'Fog Cloud', level: 1, school: 'Conjuration', unlockLevel: 1, usesPerRest: 1, restType: 'long', ability: 'CHA', description: '20-foot sphere of fog, heavily obscures area.' },
      { name: 'Gust of Wind', level: 2, school: 'Evocation', unlockLevel: 3, usesPerRest: 1, restType: 'long', ability: 'CHA', description: '60-foot line of strong wind pushes creatures back.' },
      { name: 'Wall of Water', level: 3, school: 'Evocation', unlockLevel: 5, usesPerRest: 1, restType: 'long', ability: 'CHA', description: '30-foot long, 10-foot high wall of water.' }
    ]
  },
  {
    race: 'Tabaxi',
    spells: []
  },
  {
    race: 'Dragonborn',
    spells: []
  },
  {
    race: 'Dwarf',
    spells: []
  },
  {
    race: 'Dwarf',
    subrace: 'Hill Dwarf',
    spells: []
  },
  {
    race: 'Dwarf',
    subrace: 'Mountain Dwarf',
    spells: []
  },
  {
    race: 'Dwarf',
    subrace: 'Duergar',
    spells: [
      { name: 'Enlarge/Reduce', level: 2, school: 'Transmutation', unlockLevel: 3, usesPerRest: 1, restType: 'long', ability: 'INT', description: 'Enlarge to double size or reduce to half size.' },
      { name: 'Invisibility', level: 2, school: 'Illusion', unlockLevel: 5, usesPerRest: 1, restType: 'long', ability: 'INT', description: 'Become invisible until you attack or cast a spell.' }
    ]
  },
  {
    race: 'Elf',
    spells: []
  },
  {
    race: 'Elf',
    subrace: 'Wood Elf',
    spells: []
  },
  {
    race: 'Gnome',
    spells: []
  },
  {
    race: 'Gnome',
    subrace: 'Rock Gnome',
    spells: []
  },
  {
    race: 'Half-Elf',
    spells: []
  },
  {
    race: 'Halfling',
    spells: []
  },
  {
    race: 'Halfling',
    subrace: 'Lightfoot Halfling',
    spells: []
  },
  {
    race: 'Halfling',
    subrace: 'Stout Halfling',
    spells: []
  },
  {
    race: 'Halfling',
    subrace: 'Ghostwise Halfling',
    spells: []
  },
  {
    race: 'Half-Orc',
    spells: []
  },
  {
    race: 'Human',
    spells: []
  },
  {
    race: 'Human',
    subrace: 'Variant Human',
    spells: []
  }
];

export function getRacialSpells(race: string, subrace?: string, characterLevel: number = 1): RacialSpell[] {
  const results: RacialSpell[] = [];
  
  for (const source of RACIAL_SPELLS) {
    let matches = false;
    
    if (subrace && source.subrace) {
      matches = source.race.toLowerCase() === race.toLowerCase() && 
                source.subrace.toLowerCase() === subrace.toLowerCase();
    } else if (!subrace && !source.subrace) {
      matches = source.race.toLowerCase() === race.toLowerCase();
    } else if (subrace && !source.subrace) {
      matches = source.race.toLowerCase() === race.toLowerCase();
    }
    
    if (matches) {
      for (const spell of source.spells) {
        if (spell.unlockLevel <= characterLevel) {
          results.push(spell);
        }
      }
    }
  }
  
  const uniqueSpells = results.reduce((acc, spell) => {
    if (!acc.find(s => s.name === spell.name)) {
      acc.push(spell);
    }
    return acc;
  }, [] as RacialSpell[]);
  
  return uniqueSpells;
}

export function getAllRacialSpellsForRace(race: string, subrace?: string): RacialSpell[] {
  return getRacialSpells(race, subrace, 20);
}
