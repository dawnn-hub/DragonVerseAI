import {PREPARED_SPELLS_BY_CLASS} from "./npcCompanions";
export interface Companion {
  id: string;
  name: string;
  class: string;
  level: number;
  portrait: string | undefined;
  description: string;
  maxHp: number;
  ac: number;
  attacks: { name: string; damage: string; toHit: number }[];
  abilities: string[];
  preparedSpells: string[];
  knownCantrips: string[];
}

interface CompanionTemplate {
  id: string;
  name: string;
  class: string;
  portrait: string | undefined;
  description: string;
  baseAbilities: string[];
}

const COMPANION_TEMPLATES: CompanionTemplate[] = [
  {
    id: "thrain-ironforge",
    name: "Thrain Ironforge",
    class: "Fighter",
    portrait: undefined,
    description: "A stalwart dwarven warrior seeking to reclaim his family's lost honor in the depths.",
    baseAbilities: ["Second Wind", "Action Surge", "Fighting Style: Defense"],
  },
  {
    id: "lirael-whisper",
    name: "Lirael Whisper",
    class: "Ranger",
    portrait: undefined,
    description: "An elven ranger who has tracked evil into the Threshold, bow ever at the ready.",
    baseAbilities: ["Hunter's Mark", "Favored Enemy: Undead", "Natural Explorer: Forest"],
  },
  {
    id: "pip-nimblefingers",
    name: "Pip Nimblefingers",
    class: "Rogue",
    portrait: undefined,
    description: "A halfling rogue with quick hands and quicker wit, drawn by tales of treasure.",
    baseAbilities: ["Sneak Attack", "Cunning Action", "Expertise: Stealth"],
  },
  {
    id: "eldric-stormweaver",
    name: "Eldric Stormweaver",
    class: "Wizard",
    portrait: undefined,
    description: "A scholarly mage researching the arcane anomalies that plague this realm.",
    baseAbilities: ["Arcane Recovery", "Evocation Savant", "Sculpt Spells"],
  },
  {
    id: "sister-solara",
    name: "Sister Solara",
    class: "Cleric",
    portrait: undefined,
    description: "A devoted cleric of the sun goddess, her healing light drives back the darkness of the Threshold.",
    baseAbilities: ["Healing Word", "Cure Wounds", "Channel Divinity: Turn Undead"],
  },
];

export function innParty(playerLevel: number): Companion[] {
  const profBonus = Math.floor((playerLevel - 1) / 4) + 2;
  
  return COMPANION_TEMPLATES.map(template => {
    const classLower = template.class.toLowerCase();
    let hitDie = 8;
    let primaryMod = 3;
    let baseAc = 14;
    let attacks: { name: string; damage: string; toHit: number }[] = [];
    let abilities = [...template.baseAbilities];
    
    switch (classLower) {
      case 'fighter':
        hitDie = 10;
        primaryMod = Math.min(3 + Math.floor(playerLevel / 4), 5);
        baseAc = 16 + Math.floor(playerLevel / 5);
        attacks = [
          { name: "Warhammer", damage: `1d8+${primaryMod}`, toHit: primaryMod + profBonus },
          { name: "Handaxe", damage: `1d6+${primaryMod}`, toHit: primaryMod + profBonus }
        ];
        if (playerLevel >= 5) abilities.push("Extra Attack");
        break;
      case 'ranger':
        hitDie = 10;
        primaryMod = Math.min(3 + Math.floor(playerLevel / 4), 5);
        baseAc = 14 + Math.floor(playerLevel / 5);
        attacks = [
          { name: "Longbow", damage: `1d8+${primaryMod}`, toHit: primaryMod + profBonus },
          { name: "Shortsword", damage: `1d6+${primaryMod}`, toHit: primaryMod + profBonus }
        ];
        if (playerLevel >= 5) abilities.push("Extra Attack");
        break;
      case 'rogue':
        hitDie = 8;
        primaryMod = Math.min(3 + Math.floor(playerLevel / 4), 5);
        baseAc = 13 + Math.floor(playerLevel / 5);
        const sneakDice = Math.ceil(playerLevel / 2);
        attacks = [
          { name: "Rapier", damage: `1d8+${primaryMod}`, toHit: primaryMod + profBonus },
          { name: "Dagger (Thrown)", damage: `1d4+${primaryMod}`, toHit: primaryMod + profBonus }
        ];
        if (playerLevel >= 5) abilities.push("Uncanny Dodge");
        if (playerLevel >= 7) abilities.push("Evasion");
        abilities = abilities.map(a => a === 'Sneak Attack' ? `Sneak Attack (${sneakDice}d6)` : a);
        break;
      case 'wizard':
        hitDie = 6;
        primaryMod = Math.min(3 + Math.floor(playerLevel / 4), 5);
        baseAc = 12 + Math.floor(playerLevel / 6);
        const cantripDice = playerLevel >= 17 ? 4 : playerLevel >= 11 ? 3 : playerLevel >= 5 ? 2 : 1;
        attacks = [
          { name: "Fire Bolt", damage: `${cantripDice}d10`, toHit: primaryMod + profBonus },
          { name: "Magic Missile", damage: `${Math.min(3 + Math.floor(playerLevel / 2), 5)}d4+${Math.min(3 + Math.floor(playerLevel / 2), 5)}`, toHit: 99 }
        ];
        break;
      case 'cleric':
        hitDie = 8;
        primaryMod = Math.min(3 + Math.floor(playerLevel / 4), 5);
        baseAc = 15 + Math.floor(playerLevel / 5);
        const clericCantripDice = playerLevel >= 17 ? 4 : playerLevel >= 11 ? 3 : playerLevel >= 5 ? 2 : 1;
        attacks = [
          { name: "Sacred Flame", damage: `${clericCantripDice}d8`, toHit: primaryMod + profBonus },
          { name: "Mace", damage: `1d6+${Math.floor(primaryMod / 2)}`, toHit: Math.floor(primaryMod / 2) + profBonus }
        ];
        break;
    }
    
    const conMod = 2;
    const maxHp = hitDie + (hitDie / 2 + 1 + conMod) * (playerLevel - 1);
    
    // Get spells based on class and level using shared spell table
    let preparedSpells: string[] = [];
    let knownCantrips: string[] = [];
    
    const classSpells = PREPARED_SPELLS_BY_CLASS[classLower];
    if (classSpells) {
      const spellLevel = Object.keys(classSpells)
        .map(Number)
        .filter(l => l <= playerLevel)
        .sort((a, b) => b - a)[0] || 1;
      
      const spells = classSpells[spellLevel];
      if (spells) {
        preparedSpells = spells.spells;
        knownCantrips = spells.cantrips;
      }
    }
    
    return {
      id: template.id,
      name: template.name,
      class: template.class,
      level: playerLevel,
      portrait: template.portrait,
      description: template.description,
      maxHp: Math.floor(maxHp),
      ac: baseAc,
      attacks,
      abilities,
      preparedSpells,
      knownCantrips,
    };
  });
}
