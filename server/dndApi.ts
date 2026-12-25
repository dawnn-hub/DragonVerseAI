import { BACKGROUNDS } from "../shared/backgrounds";
import { RACIAL_TRAITS, RACE_DARKVISION, getRacialAbilityScoreDescription } from "../shared/schema";
import { CLASS_HIT_DICE } from "../shared/leveling";
const OPEN5E_BASE = "https://api.open5e.com/v1";
const DND5E_BASE = "https://www.dnd5eapi.co/api";

// Utility to strip markdown formatting from text
function stripMarkdown(text: string | null | undefined): string {
  if (!text) return "";
  return text
    // Remove headers at start of lines (# ## ### etc)
    .replace(/^#{1,6}\s*/gm, '')
    // Remove inline ### markers (sometimes appear mid-text)
    .replace(/\s*#{1,6}\s+/g, ' ')
    // Remove any remaining # symbols that look like headers
    .replace(/#{2,}/g, '')
    // Remove (table) references
    .replace(/\s*\(table\)\s*/gi, ' ')
    // Remove bold/italic markers (* ** _ __)
    .replace(/\*\*\*(.+?)\*\*\*/g, '$1')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/___(.+?)___/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/_(.+?)_/g, '$1')
    // Remove standalone asterisks at start of lines (bullet points)
    .replace(/^\s*\*\s+/gm, '• ')
    // Remove stray asterisks
    .replace(/\s\*\s/g, ' ')
    // Remove markdown links [text](url) -> text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Remove inline code backticks
    .replace(/`([^`]+)`/g, '$1')
    // Remove horizontal rules
    .replace(/^[-*_]{3,}\s*$/gm, '')
    // Clean up excessive whitespace
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

// Parse markdown table to structured data
function parseMarkdownTable(tableStr: string | null | undefined): { headers: string[], rows: string[][] } | null {
  if (!tableStr) return null;
  
  const lines = tableStr.split('\n').filter(line => line.trim() && !line.match(/^\|?\s*[-:]+\s*\|/));
  if (lines.length < 1) return null;
  
  const parseRow = (line: string): string[] => {
    return line.split('|')
      .map(cell => cell.trim())
      .filter(cell => cell.length > 0);
  };
  
  const headers = parseRow(lines[0]);
  const rows = lines.slice(1).map(parseRow);
  
  return { headers, rows };
}

// Clean all text fields in a race object
function cleanRaceDetail(race: RaceDetail): RaceDetail {
  // Get short description from our mapping, or create a truncated version
  const shortDesc = RACE_SHORT_DESCRIPTIONS[race.slug.toLowerCase()] || 
    stripMarkdown(race.desc).slice(0, 115).replace(/\s+\S*$/, '');
  
  return {
    ...race,
    desc: stripMarkdown(race.desc),
    shortDesc: shortDesc,
    asi_desc: stripMarkdown(race.asi_desc),
    age: stripMarkdown(race.age),
    alignment: stripMarkdown(race.alignment),
    size: stripMarkdown(race.size),
    speed_desc: stripMarkdown(race.speed_desc),
    languages: stripMarkdown(race.languages),
    vision: stripMarkdown(race.vision),
    traits: stripMarkdown(race.traits),
    subraces: race.subraces?.map(sub => ({
      ...sub,
      desc: stripMarkdown(sub.desc)
    })) || []
  };
}

// Clean all text fields in a class object
function cleanClassDetail(cls: ClassDetail): ClassDetail {
  // Get short description from our mapping, or create a truncated version
  const shortDesc = CLASS_SHORT_DESCRIPTIONS[cls.slug.toLowerCase()] || 
    stripMarkdown(cls.desc).slice(0, 115).replace(/\s+\S*$/, '') + (cls.desc.length > 115 ? '' : '');
  
  return {
    ...cls,
    desc: stripMarkdown(cls.desc),
    shortDesc: shortDesc,
    hp_at_1st_level: stripMarkdown(cls.hp_at_1st_level),
    hp_at_higher_levels: stripMarkdown(cls.hp_at_higher_levels),
    prof_armor: stripMarkdown(cls.prof_armor),
    prof_weapons: stripMarkdown(cls.prof_weapons),
    prof_tools: stripMarkdown(cls.prof_tools),
    prof_skills: stripMarkdown(cls.prof_skills),
    equipment: stripMarkdown(cls.equipment),
    parsedTable: parseMarkdownTable(cls.table),
    archetypes: cls.archetypes?.map(arch => ({
      ...arch,
      desc: stripMarkdown(arch.desc)
    })) || []
  };
}

// Clean all text fields in a background object
function cleanBackgroundDetail(bg: BackgroundDetail): BackgroundDetail {
  return {
    ...bg,
    desc: stripMarkdown(bg.desc),
    skill_proficiencies: stripMarkdown(bg.skill_proficiencies),
    tool_proficiencies: stripMarkdown(bg.tool_proficiencies),
    languages: stripMarkdown(bg.languages),
    equipment: stripMarkdown(bg.equipment),
    feature: stripMarkdown(bg.feature),
    feature_desc: stripMarkdown(bg.feature_desc),
    suggested_characteristics: stripMarkdown(bg.suggested_characteristics)
  };
}

// Short descriptions for race list cards (max 120 chars, no traits)
const RACE_SHORT_DESCRIPTIONS: Record<string, string> = {
  // Core Races
  "human": "Versatile and ambitious, humans are the most adaptable and diverse of all the civilized races.",
  "elf": "Graceful and long-lived, elves are a magical people with an otherworldly presence and beauty.",
  "dwarf": "Bold and hardy, dwarves are skilled warriors and craftsmen who live in mountain strongholds.",
  "halfling": "Small but brave, halflings are a cheerful folk who value home, hearth, and good company.",
  "half-elf": "Combining human ambition with elven grace, half-elves walk between two worlds.",
  "half-orc": "Strong and resilient, half-orcs blend human determination with orcish ferocity.",
  "gnome": "Curious and inventive, gnomes are small folk with a love for discovery and illusion.",
  "tiefling": "Descended from fiends, tieflings bear the marks of their infernal heritage.",
  "dragonborn": "Proud draconic humanoids who carry the blood and breath of ancient dragons.",
  
  // Expanded Races
  "aarakocra": "Bird-like humanoids from the Elemental Plane of Air who soar through the skies.",
  "aasimar": "Blessed with celestial heritage, aasimars are champions of good and light.",
  "bugbear": "Massive goblinoids known for their stealth and brutal strength in combat.",
  "centaur": "Half-human, half-horse beings who roam the wilds as fierce hunters and warriors.",
  "changeling": "Shapeshifters who can alter their appearance at will to become anyone.",
  "deep-gnome": "Also called svirfneblin, these gnomes dwell in the depths of the Underdark.",
  "duergar": "Gray dwarves corrupted by the Underdark, known for their psionic abilities.",
  "firbolg": "Gentle giants with a deep connection to nature and the fey.",
  "genasi": "Elemental-touched humanoids born with the power of air, earth, fire, or water.",
  "air-genasi": "Touched by elemental air, these genasi are swift and free as the wind.",
  "earth-genasi": "Infused with elemental earth, these genasi are strong and unyielding.",
  "fire-genasi": "Born of elemental fire, these genasi burn with inner flame and passion.",
  "water-genasi": "Blessed by elemental water, these genasi flow like the tides.",
  "gith": "Ancient humanoids who escaped mind flayer enslavement and now war among the planes.",
  "githyanki": "Fierce warriors from the Astral Plane who raid the multiverse on red dragons.",
  "githzerai": "Disciplined monks from Limbo who have mastered their minds through meditation.",
  "goblin": "Small but cunning, goblins are resourceful survivors found throughout the world.",
  "goliath": "Towering mountain dwellers who live for competition and glory in harsh climates.",
  "grung": "Poisonous frog-like humanoids from tropical rainforests with a rigid caste system.",
  "harengon": "Rabbit-folk blessed with luck and quick reflexes, always ready to leap into action.",
  "hobgoblin": "Disciplined and militaristic goblinoids who excel in organized warfare.",
  "kalashtar": "Humans bound to spirits of light, gifted with psychic powers and dual souls.",
  "kenku": "Flightless bird-folk cursed to only speak by mimicking sounds they have heard.",
  "kobold": "Small reptilian creatures distantly related to dragons, known for their traps.",
  "leonin": "Proud lion-like humanoids who value honor and protect their prides fiercely.",
  "lizardfolk": "Cold-blooded reptilian hunters who view the world through practical survival.",
  "locathah": "Amphibious fish-folk who dwell in coastal waters and value community.",
  "loxodon": "Elephant-like humanoids known for their wisdom, loyalty, and long memories.",
  "minotaur": "Bull-headed warriors driven by passion and fury, born to charge into battle.",
  "orc": "Fierce and aggressive, orcs are powerful warriors who thrive in harsh conditions.",
  "owlin": "Owl-like humanoids with silent wings and keen senses for hunting in darkness.",
  "satyr": "Fey creatures with goat legs who revel in music, celebration, and mischief.",
  "shifter": "Descendants of lycanthropes who can temporarily enhance their bestial nature.",
  "simic-hybrid": "Magically enhanced beings created by the Simic Combine with animal adaptations.",
  "tabaxi": "Feline humanoids driven by curiosity to explore the world and collect stories.",
  "thri-kreen": "Insectoid hunters from desert wastes with four arms and alien minds.",
  "tortle": "Turtle-like wanderers who carry their homes on their backs and seek wisdom.",
  "triton": "Aquatic guardians from the Elemental Plane of Water who protect the seas.",
  "vedalken": "Blue-skinned perfectionists dedicated to logic, knowledge, and improvement.",
  "verdan": "Goblinoid beings transformed by chaos magic into curious, adaptable creatures.",
  "warforged": "Living constructs originally built for war who now seek their own purpose.",
  "yuan-ti": "Serpentine humanoids with cold cunning and ancient ties to dark powers.",
  "yuan-ti-pureblood": "The most human-like yuan-ti, masters of infiltration and manipulation.",
  "fairy": "Tiny fey beings with gossamer wings and innate magical abilities.",
  "hadozee": "Simian spacefaring folk with gliding membranes, adapted for life among the stars.",
  "autognome": "Mechanical beings created by gnomes, clockwork constructs with their own souls.",
  "plasmoid": "Amorphous ooze-like beings who can reshape their bodies at will.",
  
  // Additional Races from Open5e
  "alseid": "Graceful deer-centaurs who dwell in enchanted forests as guardians of nature.",
  "catfolk": "Feline humanoids known for their agility, curiosity, and love of exploration.",
  "darakhul": "Intelligent undead ghouls who have built an empire beneath the earth.",
  "derro": "Maddened dwarf-like beings from the Underdark twisted by dark experiments.",
  "drow": "Dark elves who dwell in the Underdark, known for their cunning and magic.",
  "erina": "Hedgehog-like folk who are friendly, brave, and fiercely loyal to their friends.",
  "gearforged": "Souls transferred into mechanical bodies, living constructs with mortal minds.",
  "mushroomfolk": "Fungal humanoids who communicate through spores and tend to underground gardens.",
  "satarre": "Enigmatic beings touched by the void, often serving as mercenaries and mystics.",
  "shade": "Humanoids infused with shadow essence, dwelling between light and darkness.",
  
  // Subraces
  "high-elf": "Elves with a natural gift for magic and a deep appreciation for the arcane arts.",
  "wood-elf": "Forest-dwelling elves who are swift, stealthy, and attuned to nature.",
  "dark-elf": "Also called drow, these elves dwell in the Underdark and worship dark powers.",
  "hill-dwarf": "Hardy dwarves known for their keen senses, intuition, and remarkable resilience.",
  "mountain-dwarf": "Strong dwarves trained in armor and weapons from an early age.",
  "lightfoot-halfling": "Stealthy halflings who can easily hide and slip away unnoticed.",
  "stout-halfling": "Hardy halflings with dwarven blood, resistant to poison and hardship.",
  "forest-gnome": "Gnomes with a natural talent for illusion and communication with small animals.",
  "rock-gnome": "Inventive gnomes with a knack for creating clever devices and contraptions.",
};

// Short descriptions for class list cards (max 120 chars)
const CLASS_SHORT_DESCRIPTIONS: Record<string, string> = {
  "barbarian": "Fierce warriors who channel primal rage to become unstoppable forces in battle.",
  "bard": "Charismatic performers who weave magic through music, words, and artistic expression.",
  "cleric": "Divine spellcasters who serve the gods and channel sacred power to heal and smite.",
  "druid": "Nature's guardians who draw magic from the natural world and can shapeshift into beasts.",
  "fighter": "Masters of martial combat trained in a wide variety of weapons and fighting styles.",
  "monk": "Disciplined warriors who harness ki energy to perform extraordinary physical feats.",
  "paladin": "Holy warriors bound by sacred oaths, combining martial prowess with divine magic.",
  "ranger": "Skilled hunters and trackers who protect civilization from wilderness threats.",
  "rogue": "Stealthy specialists who use cunning and precision to overcome any obstacle.",
  "sorcerer": "Innate spellcasters whose magic flows from a powerful bloodline or cosmic event.",
  "warlock": "Wielders of eldritch power granted through pacts with otherworldly patrons.",
  "wizard": "Scholarly magic-users who study the arcane arts and cast spells from spellbooks.",
  // Extended classes from Open5e
  "blood-hunter": "Monster hunters who sacrifice their own vitality to fuel dark blood magic.",
  "artificer": "Inventors who infuse everyday objects with magical power and create wondrous items.",
};

export interface RaceDetail {
  name: string;
  slug: string;
  desc: string;
  shortDesc?: string;
  asi_desc: string;
  asi: { attributes: string[]; value: number }[];
  age: string;
  alignment: string;
  size: string;
  size_raw: string;
  speed: { walk: number };
  speed_desc: string;
  languages: string;
  vision: string;
  traits: string;
  subraces: { name: string; slug: string; desc: string }[];
  document__title: string;
}

export interface ClassDetail {
  name: string;
  slug: string;
  desc: string;
  shortDesc?: string;
  hit_dice: string;
  hp_at_1st_level: string;
  hp_at_higher_levels: string;
  prof_armor: string;
  prof_weapons: string;
  prof_tools: string;
  prof_saving_throws: string;
  prof_skills: string;
  equipment: string;
  table: string;
  parsedTable?: { headers: string[], rows: string[][] } | null;
  spellcasting_ability: string;
  subtypes_name: string;
  archetypes: { name: string; slug: string; desc: string }[];
  document__title: string;
}

export interface BackgroundDetail {
  name: string;
  slug: string;
  desc: string;
  skill_proficiencies: string;
  tool_proficiencies: string;
  languages: string;
  equipment: string;
  feature: string;
  feature_desc: string;
  suggested_characteristics: string;
}

export interface Spell {
  slug?: string;
  index?: string;
  name: string;
  level: number | string;
  school: string;
  casting_time: string;
  range: string;
  duration: string;
  components: string | string[];
  desc: string | string[];
  higher_level?: string | string[];
  ritual?: boolean;
  concentration?: boolean;
  classes?: string[] | { name: string }[];
}

export interface Monster {
  slug?: string;
  index?: string;
  name: string;
  size: string;
  type: string;
  alignment: string;
  armor_class: number | { value: number }[];
  hit_points: number;
  hit_dice: string;
  speed: any;
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  challenge_rating: number | string;
  actions?: any[];
  special_abilities?: any[];
  legendary_actions?: any[];
}

export interface DndClass {
  slug?: string;
  index?: string;
  name: string;
  hit_die: number;
  proficiencies?: any[];
  saving_throws?: any[];
  starting_equipment?: any[];
  class_levels?: string;
  subclasses?: any[];
}

export interface Race {
  slug?: string;
  index?: string;
  name: string;
  speed: number | { walk: string };
  ability_bonuses?: any[];
  traits?: any[];
  languages?: any[];
  size: string;
  size_description?: string;
}

export interface Equipment {
  slug?: string;
  index?: string;
  name: string;
  equipment_category?: any;
  cost?: { quantity: number; unit: string };
  weight?: number;
  desc?: string[];
  damage?: any;
  armor_class?: any;
  properties?: any[];
}

export interface Condition {
  index?: string;
  name: string;
  desc: string[];
}

async function fetchWithFallback<T>(open5eUrl: string, dnd5eUrl: string): Promise<T[]> {
  try {
    const response = await fetch(open5eUrl);
    if (response.ok) {
      const data = await response.json();
      return data.results || data;
    }
  } catch (e) {
    console.log("Open5e failed, trying DnD5eAPI...");
  }

  try {
    const response = await fetch(dnd5eUrl);
    if (response.ok) {
      const data = await response.json();
      return data.results || data;
    }
  } catch (e) {
    console.error("Both APIs failed");
  }

  return [];
}

export async function getSpells(search?: string, limit = 50): Promise<Spell[]> {
  const searchParam = search ? `&search=${encodeURIComponent(search)}` : "";
  const url = `${OPEN5E_BASE}/spells/?limit=${limit}${searchParam}`;
  
  try {
    const response = await fetch(url,{signal:AbortSignal.timeout(6000)});
    if (response.ok) {
      const data = await response.json();
      return data.results || [];
    }
  } catch (e) {
    console.error("Failed to fetch spells:", e);
  }
  return [];
}

export async function getSpellByName(name: string): Promise<Spell | null> {
  const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');
  
  try {
    const response = await fetch(`${OPEN5E_BASE}/spells/${slug}/`);
    if (response.ok) {
      return await response.json();
    }
  } catch (e) {}
  
  try {
    const index = name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');
    const response = await fetch(`${DND5E_BASE}/spells/${index}`);
    if (response.ok) {
      return await response.json();
    }
  } catch (e) {}
  
  return null;
}

export async function getMonsters(search?: string, limit = 50): Promise<Monster[]> {
  const searchParam = search ? `&search=${encodeURIComponent(search)}` : "";
  const url = `${OPEN5E_BASE}/monsters/?limit=${limit}${searchParam}`;
  
  try {
    const response = await fetch(url);
    if (response.ok) {
      const data = await response.json();
      return data.results || [];
    }
  } catch (e) {
    console.error("Failed to fetch monsters:", e);
  }
  return [];
}

export async function getMonsterByName(name: string): Promise<Monster | null> {
  const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');
  
  try {
    const response = await fetch(`${OPEN5E_BASE}/monsters/${slug}/`);
    if (response.ok) {
      return await response.json();
    }
  } catch (e) {}
  
  try {
    const index = name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');
    const response = await fetch(`${DND5E_BASE}/monsters/${index}`);
    if (response.ok) {
      return await response.json();
    }
  } catch (e) {}
  
  return null;
}

export async function getClasses(): Promise<DndClass[]> {
  try {
    const response = await fetch(`${OPEN5E_BASE}/classes/`);
    if (response.ok) {
      const data = await response.json();
      return data.results || [];
    }
  } catch (e) {}
  
  try {
    const response = await fetch(`${DND5E_BASE}/classes`);
    if (response.ok) {
      const data = await response.json();
      return data.results || [];
    }
  } catch (e) {}
  
  return [];
}

export async function getClassByName(name: string): Promise<DndClass | null> {
  const slug = name.toLowerCase();
  
  try {
    const response = await fetch(`${OPEN5E_BASE}/classes/${slug}/`);
    if (response.ok) {
      return await response.json();
    }
  } catch (e) {}
  
  try {
    const response = await fetch(`${DND5E_BASE}/classes/${slug}`);
    if (response.ok) {
      return await response.json();
    }
  } catch (e) {}
  
  return null;
}

export async function getRaces(): Promise<Race[]> {
  try {
    const response = await fetch(`${OPEN5E_BASE}/races/`);
    if (response.ok) {
      const data = await response.json();
      return data.results || [];
    }
  } catch (e) {}
  
  try {
    const response = await fetch(`${DND5E_BASE}/races`);
    if (response.ok) {
      const data = await response.json();
      return data.results || [];
    }
  } catch (e) {}
  
  return [];
}

export async function getRaceByName(name: string): Promise<Race | null> {
  const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '-');
  
  try {
    const response = await fetch(`${OPEN5E_BASE}/races/${slug}/`);
    if (response.ok) {
      return await response.json();
    }
  } catch (e) {}
  
  try {
    const response = await fetch(`${DND5E_BASE}/races/${slug}`);
    if (response.ok) {
      return await response.json();
    }
  } catch (e) {}
  
  return null;
}

export async function getEquipment(search?: string, limit = 50): Promise<Equipment[]> {
  const searchParam = search ? `&search=${encodeURIComponent(search)}` : "";
  
  try {
    const response = await fetch(`${OPEN5E_BASE}/weapons/?limit=${limit}${searchParam}`);
    if (response.ok) {
      const data = await response.json();
      return data.results || [];
    }
  } catch (e) {}
  
  return [];
}

export async function getConditions(): Promise<Condition[]> {
  try {
    const response = await fetch(`${DND5E_BASE}/conditions`);
    if (response.ok) {
      const data = await response.json();
      const conditions: Condition[] = [];
      
      for (const cond of data.results || []) {
        const detailRes = await fetch(`${DND5E_BASE}/conditions/${cond.index}`);
        if (detailRes.ok) {
          conditions.push(await detailRes.json());
        }
      }
      return conditions;
    }
  } catch (e) {}
  
  return [];
}

export interface MagicItemFilters {
  search?: string;
  rarity?: string;
  type?: string;
  requiresAttunement?: boolean;
  limit?: number;
}

export async function getMagicItems(filters: MagicItemFilters = {}): Promise<any[]> {
  const { search, rarity, type, requiresAttunement, limit = 100 } = filters;
  
  let url = `${OPEN5E_BASE}/magicitems/?limit=${limit}`;
  
  if (search) {
    url += `&search=${encodeURIComponent(search)}`;
  }
  if (rarity) {
    url += `&rarity=${encodeURIComponent(rarity)}`;
  }
  if (type) {
    url += `&type__icontains=${encodeURIComponent(type)}`;
  }
  
  try {
    const response = await fetch(url);
    if (response.ok) {
      const data = await response.json();
      let items = data.results || [];
      
      // Filter by attunement if specified
      if (requiresAttunement !== undefined) {
        items = items.filter((item: any) => {
          const needsAttunement = item.requires_attunement && 
            item.requires_attunement.toLowerCase() !== 'no' && 
            item.requires_attunement !== '';
          return requiresAttunement ? needsAttunement : !needsAttunement;
        });
      }
      
      return items;
    }
  } catch (e) {
    console.error('Error fetching magic items:', e);
  }
  
  return [];
}

export async function getMagicItemBySlug(slug: string): Promise<any | null> {
  try {
    const response = await fetch(`${OPEN5E_BASE}/magicitems/${slug}/`);
    if (response.ok) {
      return await response.json();
    }
  } catch (e) {
    console.error('Error fetching magic item:', e);
  }
  
  return null;
}

export async function getAllMagicItems(): Promise<any[]> {
  const allItems: any[] = [];
  let nextUrl: string | null = `${OPEN5E_BASE}/magicitems/?limit=100`;
  
  try {
    while (nextUrl) {
      const response: Response = await fetch(nextUrl);
      if (response.ok) {
        const data = await response.json();
        allItems.push(...(data.results || []));
        nextUrl = data.next;
      } else {
        break;
      }
    }
  } catch (e) {
    console.error('Error fetching all magic items:', e);
  }
  
  return allItems;
}

export function formatSpellForAI(spell: Spell): string {
  const desc = Array.isArray(spell.desc) ? spell.desc.join('\n') : spell.desc;
  const components = Array.isArray(spell.components) ? spell.components.join(', ') : spell.components;
  const higherLevel = spell.higher_level 
    ? (Array.isArray(spell.higher_level) ? spell.higher_level.join('\n') : spell.higher_level)
    : '';
  
  return `**${spell.name}** (Level ${spell.level} ${spell.school})
Casting Time: ${spell.casting_time}
Range: ${spell.range}
Components: ${components}
Duration: ${spell.duration}${spell.concentration ? ' (Concentration)' : ''}
${desc}
${higherLevel ? `\nAt Higher Levels: ${higherLevel}` : ''}`;
}

export function formatMonsterForAI(monster: Monster): string {
  const ac = typeof monster.armor_class === 'number' 
    ? monster.armor_class 
    : (monster.armor_class?.[0]?.value || monster.armor_class);
  
  return `**${monster.name}** (${monster.size} ${monster.type}, ${monster.alignment})
AC: ${ac} | HP: ${monster.hit_points} (${monster.hit_dice}) | CR: ${monster.challenge_rating}
STR ${monster.strength} | DEX ${monster.dexterity} | CON ${monster.constitution} | INT ${monster.intelligence} | WIS ${monster.wisdom} | CHA ${monster.charisma}
${monster.special_abilities?.map((a: any) => `• ${a.name}: ${a.desc}`).join('\n') || ''}
${monster.actions?.map((a: any) => `• ${a.name}: ${a.desc}`).join('\n') || ''}`;
}

const EXTENDED_RACES: RaceDetail[] = [
  {
    name: "Aasimar",
    slug: "aasimar",
    desc: "Aasimar bear within their souls the light of the heavens. They are descended from humans with a touch of the power of Mount Celestia, the divine realm of many lawful good deities.",
    asi_desc: "Your Charisma score increases by 2.",
    asi: [{ attributes: ["Charisma"], value: 2 }],
    age: "Aasimar mature at the same rate as humans, but they can live up to 160 years.",
    alignment: "Imbued with celestial power, most aasimar are good. Outcast aasimar are most often neutral or even evil.",
    size: "Aasimar have the same range of height and weight as humans. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and Celestial.",
    vision: "Darkvision. You can see in dim light within 60 feet of you as if it were bright light, and in darkness as if it were dim light.",
    traits: "Celestial Resistance. You have resistance to necrotic damage and radiant damage.\n\nHealing Hands. As an action, you can touch a creature and cause it to regain hit points equal to your level. Once you use this trait, you can't use it again until you finish a long rest.\n\nLight Bearer. You know the light cantrip.",
    subraces: [
      { name: "Protector Aasimar", slug: "protector-aasimar", desc: "Protector aasimar are charged by the powers of good to guard the weak. Wisdom +1, Radiant Soul transformation." },
      { name: "Scourge Aasimar", slug: "scourge-aasimar", desc: "Scourge aasimar are imbued with divine energy that blazes within them. Constitution +1, Radiant Consumption ability." },
      { name: "Fallen Aasimar", slug: "fallen-aasimar", desc: "An aasimar who was touched by dark powers. Strength +1, Necrotic Shroud transformation." }
    ],
    document__title: "Volo's Guide to Monsters"
  },
  {
    name: "Aarakocra",
    slug: "aarakocra",
    desc: "Sequestered in high mountains atop tall trees, the aarakocra evoke fear and wonder. Many are immigrants from the Elemental Plane of Air.",
    asi_desc: "Your Dexterity score increases by 2, and your Wisdom score increases by 1.",
    asi: [{ attributes: ["Dexterity"], value: 2 }, { attributes: ["Wisdom"], value: 1 }],
    age: "Aarakocra reach maturity by age 3 and don't usually live longer than 30 years.",
    alignment: "Most aarakocra are good and rarely choose sides when it comes to law and chaos.",
    size: "Aarakocra are about 5 feet tall with thin, lightweight bodies. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 25 },
    speed_desc: "Your base walking speed is 25 feet.",
    languages: "You can speak, read, and write Common, Aarakocra, and Auran.",
    vision: "",
    traits: "Flight. You have a flying speed of 50 feet. To use this speed, you can't be wearing medium or heavy armor.\n\nTalons. Your talons are natural weapons, dealing 1d4 slashing damage on hit.",
    subraces: [],
    document__title: "Elemental Evil Player's Companion"
  },
  {
    name: "Bugbear",
    slug: "bugbear",
    desc: "Bugbears are the boogeymen of many races. These massive goblinoids are stealthy hunters that sow terror wherever they go.",
    asi_desc: "Your Strength score increases by 2, and your Dexterity score increases by 1.",
    asi: [{ attributes: ["Strength"], value: 2 }, { attributes: ["Dexterity"], value: 1 }],
    age: "Bugbears reach adulthood at age 16 and live up to 80 years.",
    alignment: "Bugbears endure a harsh existence that demands each of them to remain self-sufficient. They tend toward chaotic evil.",
    size: "Bugbears are between 6 and 8 feet tall and weigh between 250 and 350 pounds. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and Goblin.",
    vision: "Darkvision. You can see in dim light within 60 feet of you as if it were bright light, and in darkness as if it were dim light.",
    traits: "Long-Limbed. When you make a melee attack on your turn, your reach for it is 5 feet greater than normal.\n\nPowerful Build. You count as one size larger when determining your carrying capacity.\n\nSneaky. You are proficient in the Stealth skill.\n\nSurprise Attack. If you hit a creature that is surprised, it takes an extra 2d6 damage.",
    subraces: [],
    document__title: "Volo's Guide to Monsters"
  },
  {
    name: "Centaur",
    slug: "centaur",
    desc: "Centaurs gallop throughout the multiverse and trace their origins to many different realms. A centaur has the body of a large horse and the torso, arms, and head of a humanoid.",
    asi_desc: "Your Strength score increases by 2, and your Wisdom score increases by 1.",
    asi: [{ attributes: ["Strength"], value: 2 }, { attributes: ["Wisdom"], value: 1 }],
    age: "Centaurs mature and age at about the same rate as humans.",
    alignment: "Centaurs are inclined toward neutrality.",
    size: "Centaurs stand between 6 and 7 feet tall, with their equine bodies reaching about 4 feet at the withers. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 40 },
    speed_desc: "Your base walking speed is 40 feet.",
    languages: "You can speak, read, and write Common and Sylvan.",
    vision: "",
    traits: "Fey. Your creature type is fey, rather than humanoid.\n\nCharge. If you move at least 30 feet straight toward a target and hit it with a melee weapon attack, you deal extra 1d6 damage.\n\nHooves. Your hooves are natural weapons, dealing 1d4+Str bludgeoning damage.\n\nEquine Build. You count as one size larger for carrying capacity. Climbing costs extra movement.",
    subraces: [],
    document__title: "Guildmaster's Guide to Ravnica"
  },
  {
    name: "Changeling",
    slug: "changeling",
    desc: "Changelings are subtle shapeshifters capable of disguising their appearance. Their ability to adopt other creatures' guises makes them excellent spies and criminals.",
    asi_desc: "Your Charisma score increases by 2, and one other ability score of your choice increases by 1.",
    asi: [{ attributes: ["Charisma"], value: 2 }, { attributes: ["Other"], value: 1 }],
    age: "Changelings mature slightly faster than humans but share a similar lifespan—typically a century or less.",
    alignment: "Changelings tend toward pragmatic neutrality, though they can be any alignment.",
    size: "Changelings are built much like humans, but a bit leaner. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and two other languages of your choice.",
    vision: "",
    traits: "Shapechanger. As an action, you can change your appearance and voice. You can't duplicate the appearance of a creature you've never seen.\n\nChangeling Instincts. You gain proficiency with two skills from: Deception, Insight, Intimidation, and Persuasion.",
    subraces: [],
    document__title: "Eberron: Rising from the Last War"
  },
  {
    name: "Firbolg",
    slug: "firbolg",
    desc: "Firbolg tribes cloister in remote forest strongholds, preferring to spend their days in quiet harmony with the woods. Giant kin who prefer peace and nature.",
    asi_desc: "Your Wisdom score increases by 2, and your Strength score increases by 1.",
    asi: [{ attributes: ["Wisdom"], value: 2 }, { attributes: ["Strength"], value: 1 }],
    age: "Firbolg have lifespans of approximately 500 years.",
    alignment: "Firbolg are very typically neutral good.",
    size: "Firbolg are between 7 and 8 feet tall. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common, Elvish, and Giant.",
    vision: "",
    traits: "Firbolg Magic. You can cast detect magic and disguise self once per short rest each.\n\nHidden Step. As a bonus action, you can magically turn invisible until the start of your next turn.\n\nPowerful Build. You count as one size larger for carrying capacity.\n\nSpeech of Beast and Leaf. You can communicate simple ideas with beasts and plants.",
    subraces: [],
    document__title: "Volo's Guide to Monsters"
  },
  {
    name: "Genasi",
    slug: "genasi",
    desc: "Those who think of other planes as distant realms know nothing of their power. Genasi are touched by elemental chaos.",
    asi_desc: "Your Constitution score increases by 2.",
    asi: [{ attributes: ["Constitution"], value: 2 }],
    age: "Genasi mature at about the same rate as humans and reach adulthood in their late teens. They live somewhat longer than humans do, up to 120 years.",
    alignment: "Independent and self-reliant, genasi tend toward neutral alignment.",
    size: "Genasi are as varied as their mortal parents but are generally built like humans. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and Primordial.",
    vision: "",
    traits: "Elemental heritage varies by subrace.",
    subraces: [
      { name: "Air Genasi", slug: "air-genasi", desc: "Dexterity +1. Unending Breath, can hold breath indefinitely. Mingle with the Wind, cast levitate once per long rest." },
      { name: "Earth Genasi", slug: "earth-genasi", desc: "Strength +1. Earth Walk, move across difficult terrain made of earth or stone without extra movement. Merge with Stone, cast pass without trace once per long rest." },
      { name: "Fire Genasi", slug: "fire-genasi", desc: "Intelligence +1. Darkvision 60 feet. Fire Resistance. Reach to the Blaze, know produce flame cantrip and cast burning hands once per long rest." },
      { name: "Water Genasi", slug: "water-genasi", desc: "Wisdom +1. Amphibious, can breathe air and water. Swim speed of 30 feet. Call to the Wave, know shape water cantrip and cast create or destroy water once per long rest." }
    ],
    document__title: "Elemental Evil Player's Companion"
  },
  {
    name: "Goblin",
    slug: "goblin",
    desc: "Goblins are small, black-hearted humanoids that lair in despoiled dungeons and other dismal settings. Individually weak, they gather in large numbers to torment other creatures.",
    asi_desc: "Your Dexterity score increases by 2, and your Constitution score increases by 1.",
    asi: [{ attributes: ["Dexterity"], value: 2 }, { attributes: ["Constitution"], value: 1 }],
    age: "Goblins reach adulthood at age 8 and live up to 60 years.",
    alignment: "Goblins are typically neutral evil, as they care only for their own needs.",
    size: "Goblins are between 3 and 4 feet tall and weigh between 40 and 80 pounds. Your size is Small.",
    size_raw: "Small",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and Goblin.",
    vision: "Darkvision. You can see in dim light within 60 feet of you as if it were bright light, and in darkness as if it were dim light.",
    traits: "Fury of the Small. When you damage a creature of a size larger than yours, you can deal extra damage equal to your level once per short rest.\n\nNimble Escape. You can take the Disengage or Hide action as a bonus action on each of your turns.",
    subraces: [],
    document__title: "Volo's Guide to Monsters"
  },
  {
    name: "Goliath",
    slug: "goliath",
    desc: "At the highest mountain peaks dwell the reclusive goliaths, wandering a bleak realm of rock, wind, and cold.",
    asi_desc: "Your Strength score increases by 2, and your Constitution score increases by 1.",
    asi: [{ attributes: ["Strength"], value: 2 }, { attributes: ["Constitution"], value: 1 }],
    age: "Goliaths have lifespans comparable to humans. They enter adulthood in their late teens and usually live less than a century.",
    alignment: "Goliath society's fairness leads most goliaths toward lawful neutral.",
    size: "Goliaths are between 7 and 8 feet tall and weigh between 280 and 340 pounds. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and Giant.",
    vision: "",
    traits: "Natural Athlete. You have proficiency in the Athletics skill.\n\nStone's Endurance. You can reduce damage taken by 1d12 + Con modifier once per short rest.\n\nPowerful Build. You count as one size larger for carrying capacity.\n\nMountain Born. You're acclimated to high altitude and are naturally adapted to cold climates.",
    subraces: [],
    document__title: "Elemental Evil Player's Companion"
  },
  {
    name: "Hobgoblin",
    slug: "hobgoblin",
    desc: "Hobgoblins are large goblinoids with dark orange or red-orange skin. A hobgoblin's civilization is built on conquest and legions of soldiers.",
    asi_desc: "Your Constitution score increases by 2, and your Intelligence score increases by 1.",
    asi: [{ attributes: ["Constitution"], value: 2 }, { attributes: ["Intelligence"], value: 1 }],
    age: "Hobgoblins mature at the same rate as humans and have lifespans similar in length to theirs.",
    alignment: "Hobgoblin society is built on fidelity to a rigid, unforgiving code of conduct. They tend toward lawful evil.",
    size: "Hobgoblins are between 5 and 6 feet tall. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and Goblin.",
    vision: "Darkvision. You can see in dim light within 60 feet of you as if it were bright light, and in darkness as if it were dim light.",
    traits: "Martial Training. You are proficient with two martial weapons and light armor.\n\nSaving Face. When you miss with an attack or fail an ability check/saving throw, you can gain a bonus to the roll equal to allies you can see within 30 feet (max +5).",
    subraces: [],
    document__title: "Volo's Guide to Monsters"
  },
  {
    name: "Kalashtar",
    slug: "kalashtar",
    desc: "The kalashtar are a compound people: incorporeal entities from the plane of dreams inhabit human bodies. They are wise, thoughtful, and compassionate.",
    asi_desc: "Your Wisdom score increases by 2, and your Charisma score increases by 1.",
    asi: [{ attributes: ["Wisdom"], value: 2 }, { attributes: ["Charisma"], value: 1 }],
    age: "Kalashtar mature and age at the same rate as humans.",
    alignment: "The noble spirit tied to a kalashtar drives it toward lawful and good behavior.",
    size: "Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common, Quori, and one other language of your choice.",
    vision: "",
    traits: "Dual Mind. You have advantage on all Wisdom saving throws.\n\nMental Discipline. You have resistance to psychic damage.\n\nMind Link. You can speak telepathically to any creature within 10 × your level feet.\n\nSevered from Dreams. You are immune to spells and effects that require you to dream.",
    subraces: [],
    document__title: "Eberron: Rising from the Last War"
  },
  {
    name: "Kenku",
    slug: "kenku",
    desc: "Haunted by an ancient crime that robbed them of their wings, the kenku wander the world as vagabonds, living at the edge of society.",
    asi_desc: "Your Dexterity score increases by 2, and your Wisdom score increases by 1.",
    asi: [{ attributes: ["Dexterity"], value: 2 }, { attributes: ["Wisdom"], value: 1 }],
    age: "Kenku have shorter lifespans than humans. They reach maturity at about 12 years old and can live to 60.",
    alignment: "Kenku are chaotic creatures, rarely making long-term plans. They tend toward chaotic neutral.",
    size: "Kenku are around 5 feet tall and weigh between 90 and 120 pounds. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can read and write Common and Auran, but can only speak using Mimicry.",
    vision: "",
    traits: "Expert Forgery. You can duplicate other creatures' handwriting and craftwork with advantage on checks.\n\nKenku Training. You are proficient in your choice of two skills from: Acrobatics, Deception, Stealth, and Sleight of Hand.\n\nMimicry. You can mimic sounds you have heard, including voices.",
    subraces: [],
    document__title: "Volo's Guide to Monsters"
  },
  {
    name: "Kobold",
    slug: "kobold",
    desc: "Kobolds are often dismissed as cowardly, foolish, and weak, but these little reptilian creatures are industrious and inventive.",
    asi_desc: "Your Dexterity score increases by 2.",
    asi: [{ attributes: ["Dexterity"], value: 2 }],
    age: "Kobolds reach adulthood at age 6 and can live up to 120 years but rarely do so.",
    alignment: "Kobolds are fundamentally selfish. They tend toward lawful evil.",
    size: "Kobolds are between 2 and 3 feet tall. Your size is Small.",
    size_raw: "Small",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and Draconic.",
    vision: "Darkvision. You can see in dim light within 60 feet of you as if it were bright light, and in darkness as if it were dim light.",
    traits: "Draconic Cry. As a bonus action, you let out a cry. Until the start of your next turn, you and your allies have advantage on attack rolls against any enemy within 10 feet of you.\n\nKobold Legacy. Choose one of: Craftiness (proficiency in one skill), Defiance (advantage on saves vs. frightened), or Draconic Sorcery (know a cantrip).",
    subraces: [],
    document__title: "Volo's Guide to Monsters"
  },
  {
    name: "Leonin",
    slug: "leonin",
    desc: "Leonin are proud lion-like humanoids who tend to distrust outsiders. They are fierce warriors with a strong sense of honor.",
    asi_desc: "Your Constitution score increases by 2, and your Strength score increases by 1.",
    asi: [{ attributes: ["Constitution"], value: 2 }, { attributes: ["Strength"], value: 1 }],
    age: "Leonin mature and age at about the same rate as humans.",
    alignment: "Leonin tend toward good alignments, with most being neutral good.",
    size: "Leonin are typically over 6 feet tall. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 35 },
    speed_desc: "Your base walking speed is 35 feet.",
    languages: "You can speak, read, and write Common and Leonin.",
    vision: "Darkvision. You can see in dim light within 60 feet of you as if it were bright light, and in darkness as if it were dim light.",
    traits: "Claws. Your claws are natural weapons dealing 1d4+Str slashing damage.\n\nHunter's Instincts. You have proficiency in one of: Athletics, Intimidation, Perception, or Survival.\n\nDaunting Roar. As a bonus action, you let out a menacing roar. Creatures within 10 feet must succeed on Wisdom save or become frightened until end of your next turn.",
    subraces: [],
    document__title: "Mythic Odysseys of Theros"
  },
  {
    name: "Lizardfolk",
    slug: "lizardfolk",
    desc: "Lizardfolk are primitive reptilian humanoids that lurk in the swamps and jungles of the world. They are cold and calculating, seeing other creatures as either food, tools, or threats.",
    asi_desc: "Your Constitution score increases by 2, and your Wisdom score increases by 1.",
    asi: [{ attributes: ["Constitution"], value: 2 }, { attributes: ["Wisdom"], value: 1 }],
    age: "Lizardfolk reach maturity around age 14 and rarely live longer than 60 years.",
    alignment: "Most lizardfolk are neutral, as they view the world as survival of the fittest.",
    size: "Lizardfolk are between 6 and 7 feet tall. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet, and you have a swimming speed of 30 feet.",
    languages: "You can speak, read, and write Common and Draconic.",
    vision: "",
    traits: "Bite. Your fanged maw is a natural weapon dealing 1d6+Str piercing damage.\n\nCunning Artisan. You can craft simple weapons and shields from creature remains.\n\nHold Breath. You can hold your breath for up to 15 minutes.\n\nHunter's Lore. You gain proficiency in two skills from: Animal Handling, Nature, Perception, Stealth, and Survival.\n\nNatural Armor. Your AC equals 13 + Dex modifier when not wearing armor.",
    subraces: [],
    document__title: "Volo's Guide to Monsters"
  },
  {
    name: "Loxodon",
    slug: "loxodon",
    desc: "Loxodons are elephant-folk known for their serenity, wisdom, and their ability to form close bonds with others.",
    asi_desc: "Your Constitution score increases by 2, and your Wisdom score increases by 1.",
    asi: [{ attributes: ["Constitution"], value: 2 }, { attributes: ["Wisdom"], value: 1 }],
    age: "Loxodons physically mature at the same rate as humans, but are considered young until they reach 60. They live about 450 years.",
    alignment: "Most loxodons are lawful, believing in the value of peaceful, ordered life.",
    size: "Loxodons stand between 7 and 8 feet tall. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and Loxodon.",
    vision: "",
    traits: "Loxodon Serenity. You have advantage on saving throws against being charmed or frightened.\n\nNatural Armor. Your thick skin grants AC of 12 + Con modifier when unarmored.\n\nTrunk. You can grasp things with your trunk. It can lift weight up to 5× your Strength score.\n\nKeen Smell. You have advantage on Perception, Investigation, and Survival checks using smell.",
    subraces: [],
    document__title: "Guildmaster's Guide to Ravnica"
  },
  {
    name: "Orc",
    slug: "orc",
    desc: "Orcs are savage humanoids with stooped postures, piggish faces, and prominent teeth that resemble tusks. They gather in tribes that satisfy their bloodlust by raiding.",
    asi_desc: "Your Strength score increases by 2, and your Constitution score increases by 1.",
    asi: [{ attributes: ["Strength"], value: 2 }, { attributes: ["Constitution"], value: 1 }],
    age: "Orcs reach adulthood at age 12 and live up to 50 years.",
    alignment: "Orcs are vicious raiders. They tend toward chaotic evil.",
    size: "Orcs are usually over 6 feet tall. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and Orc.",
    vision: "Darkvision. You can see in dim light within 60 feet of you as if it were bright light, and in darkness as if it were dim light.",
    traits: "Adrenaline Rush. You can take the Dash action as a bonus action. You can use this proficiency bonus times per long rest, and gain temporary HP when you do.\n\nPowerful Build. You count as one size larger for carrying capacity.\n\nRelentless Endurance. When reduced to 0 HP but not killed outright, drop to 1 HP instead. Once per long rest.",
    subraces: [],
    document__title: "Volo's Guide to Monsters"
  },
  {
    name: "Satyr",
    slug: "satyr",
    desc: "Satyrs are fey creatures who delight in music, wine, dancing, and the pleasures of the flesh. Their goat legs and horned heads give them a distinctive appearance.",
    asi_desc: "Your Charisma score increases by 2, and your Dexterity score increases by 1.",
    asi: [{ attributes: ["Charisma"], value: 2 }, { attributes: ["Dexterity"], value: 1 }],
    age: "Satyrs mature and age at about the same rate as humans.",
    alignment: "Satyrs delight in living a life free of constraints, and they lean toward chaotic alignments.",
    size: "Satyrs range from just under 5 feet to about 6 feet tall. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 35 },
    speed_desc: "Your base walking speed is 35 feet.",
    languages: "You can speak, read, and write Common and Sylvan.",
    vision: "",
    traits: "Fey. Your creature type is fey, rather than humanoid.\n\nMagic Resistance. You have advantage on saving throws against spells and other magical effects.\n\nMirthful Leaps. Whenever you make a long or high jump, you can roll a d8 and add to the distance.\n\nReveler. You have proficiency with Performance and Persuasion skills, and one musical instrument.",
    subraces: [],
    document__title: "Mythic Odysseys of Theros"
  },
  {
    name: "Shifter",
    slug: "shifter",
    desc: "Shifters are sometimes called the weretouched, as many believe they are the descendants of humans and lycanthropes. They can temporarily shift to become more bestial.",
    asi_desc: "Varies by subrace.",
    asi: [],
    age: "Shifters are quick to mature both physically and emotionally, reaching adulthood at 10. They rarely live over 70 years.",
    alignment: "Shifters tend toward neutrality. They focus on survival.",
    size: "Shifters range from 5 to almost 7 feet tall. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common.",
    vision: "Darkvision. You can see in dim light within 60 feet of you as if it were bright light, and in darkness as if it were dim light.",
    traits: "Shifting. As a bonus action, you can assume a more bestial form for 1 minute or until you end it. You gain temporary HP equal to your level + Con modifier. Benefits vary by subrace.",
    subraces: [
      { name: "Beasthide", slug: "beasthide", desc: "Constitution +2, Strength +1. While shifted, +1 AC and more temp HP." },
      { name: "Longtooth", slug: "longtooth", desc: "Strength +2, Dexterity +1. While shifted, can make bite attack as bonus action." },
      { name: "Swiftstride", slug: "swiftstride", desc: "Dexterity +2, Charisma +1. While shifted, +10 speed and reaction to move." },
      { name: "Wildhunt", slug: "wildhunt", desc: "Wisdom +2, Dexterity +1. While shifted, advantage on Wisdom checks and no creature has advantage on attacks against you." }
    ],
    document__title: "Eberron: Rising from the Last War"
  },
  {
    name: "Tabaxi",
    slug: "tabaxi",
    desc: "Hailing from a strange and distant land, tabaxi are cat-like humanoids driven by curiosity to collect interesting artifacts, stories, and secrets.",
    asi_desc: "Your Dexterity score increases by 2, and your Charisma score increases by 1.",
    asi: [{ attributes: ["Dexterity"], value: 2 }, { attributes: ["Charisma"], value: 1 }],
    age: "Tabaxi have lifespans equivalent to humans.",
    alignment: "Tabaxi tend toward chaotic alignments, as they let impulse and fancy guide their decisions.",
    size: "Tabaxi are taller on average than humans and relatively slender. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet, and you have a climbing speed of 20 feet.",
    languages: "You can speak, read, and write Common and one other language of your choice.",
    vision: "Darkvision. You can see in dim light within 60 feet of you as if it were bright light, and in darkness as if it were dim light.",
    traits: "Feline Agility. When you move on your turn, you can double your speed until the end of the turn. Can't use again until you move 0 feet on one of your turns.\n\nCat's Claws. Your claws deal 1d4+Str slashing damage. Climbing speed of 20 feet.\n\nCat's Talent. You have proficiency in Perception and Stealth.",
    subraces: [],
    document__title: "Volo's Guide to Monsters"
  },
  {
    name: "Tortle",
    slug: "tortle",
    desc: "Tortles are turtle-like humanoids with shells on their backs. They are simple folk who live their lives exploring the world.",
    asi_desc: "Your Strength score increases by 2, and your Wisdom score increases by 1.",
    asi: [{ attributes: ["Strength"], value: 2 }, { attributes: ["Wisdom"], value: 1 }],
    age: "Tortles reach adulthood by age 15 and live an average of 50 years.",
    alignment: "Tortles tend to lead orderly, ritualistic lives. They are generally lawful good.",
    size: "Tortles stand between 5 and 6 feet tall. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Aquan and Common.",
    vision: "",
    traits: "Claws. Your claws are natural weapons dealing 1d4+Str slashing damage.\n\nHold Breath. You can hold your breath for up to 1 hour.\n\nNatural Armor. Your shell provides base AC of 17. You can't wear armor, but can use shields.\n\nShell Defense. You can withdraw into your shell as an action, gaining +4 AC and advantage on Str and Con saves, but speed becomes 0.",
    subraces: [],
    document__title: "The Tortle Package"
  },
  {
    name: "Triton",
    slug: "triton",
    desc: "Tritons guard the ocean depths, ever vigilant for threats from the Elemental Plane of Water. They are noble, proud protectors of the seas.",
    asi_desc: "Your Strength, Constitution, and Charisma scores each increase by 1.",
    asi: [{ attributes: ["Strength"], value: 1 }, { attributes: ["Constitution"], value: 1 }, { attributes: ["Charisma"], value: 1 }],
    age: "Tritons reach maturity around age 15 and can live up to 200 years.",
    alignment: "Tritons tend toward lawful good.",
    size: "Tritons are slightly shorter than humans. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet, and you have a swimming speed of 30 feet.",
    languages: "You can speak, read, and write Common and Primordial.",
    vision: "Darkvision. You can see in dim light within 60 feet of you as if it were bright light, and in darkness as if it were dim light.",
    traits: "Amphibious. You can breathe air and water.\n\nControl Air and Water. You can cast fog cloud, gust of wind, and wall of water, each once per long rest.\n\nEmissary of the Sea. You can communicate simple ideas with beasts that can breathe water.\n\nGuardians of the Depths. Resistance to cold damage and ignore deep water pressure.",
    subraces: [],
    document__title: "Volo's Guide to Monsters"
  },
  {
    name: "Warforged",
    slug: "warforged",
    desc: "Warforged are living constructs created to fight in the Last War. With the war ended, they must find purpose beyond battle.",
    asi_desc: "Your Constitution score increases by 2, and one other ability score of your choice increases by 1.",
    asi: [{ attributes: ["Constitution"], value: 2 }, { attributes: ["Other"], value: 1 }],
    age: "The typical warforged is between 2 and 30 years old. Maximum lifespan is unknown.",
    alignment: "Most warforged take comfort in order and discipline, tending toward lawful neutral.",
    size: "Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and one other language of your choice.",
    vision: "",
    traits: "Constructed Resilience. You have advantage on saves vs. poison, resistance to poison damage, immunity to disease, don't need to eat, drink, or breathe.\n\nSentry's Rest. You don't need to sleep. You remain conscious during a long rest.\n\nIntegrated Protection. Your body has built-in defensive layers. +1 AC. You can only wear armor if you're proficient with it.\n\nSpecialized Design. You gain one skill proficiency and one tool proficiency.",
    subraces: [],
    document__title: "Eberron: Rising from the Last War"
  },
  {
    name: "Yuan-ti Pureblood",
    slug: "yuan-ti-pureblood",
    desc: "Yuan-ti purebloods are the most human-seeming of all yuan-ti. They are cold, calculating creatures that scheme to advance their serpentine race.",
    asi_desc: "Your Charisma score increases by 2, and your Intelligence score increases by 1.",
    asi: [{ attributes: ["Charisma"], value: 2 }, { attributes: ["Intelligence"], value: 1 }],
    age: "Purebloods mature at the same rate as humans and have lifespans similar in length.",
    alignment: "Purebloods are devoid of emotion and see others as tools. They tend toward neutral evil.",
    size: "Purebloods match humans in size. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common, Abyssal, and Draconic.",
    vision: "Darkvision. You can see in dim light within 60 feet of you as if it were bright light, and in darkness as if it were dim light.",
    traits: "Innate Spellcasting. You know the poison spray cantrip. At 3rd level, cast animal friendship on snakes at will. At 5th level, cast suggestion once per long rest.\n\nMagic Resistance. You have advantage on saving throws against spells and other magical effects.\n\nPoison Immunity. You are immune to poison damage and the poisoned condition.",
    subraces: [],
    document__title: "Volo's Guide to Monsters"
  },
  {
    name: "Grung",
    slug: "grung",
    desc: "Grungs are aggressive frog-like humanoids found in rain forests and tropical jungles. They are fiercely territorial and see themselves as superior.",
    asi_desc: "Your Dexterity score increases by 2, and your Constitution score increases by 1.",
    asi: [{ attributes: ["Dexterity"], value: 2 }, { attributes: ["Constitution"], value: 1 }],
    age: "Grungs mature to adulthood in a single year, but have been known to live up to 50 years.",
    alignment: "Most grungs are lawful, having been raised in strict caste-based society.",
    size: "Grungs stand between 2.5 and 3.5 feet tall. Your size is Small.",
    size_raw: "Small",
    speed: { walk: 25 },
    speed_desc: "Your base walking speed is 25 feet, and you have a climbing speed of 25 feet.",
    languages: "You can speak, read, and write Grung.",
    vision: "",
    traits: "Arboreal Alertness. You have proficiency in the Perception skill.\n\nPoisonous Skin. Any creature that grapples you or hits you with unarmed strikes must make a Con save or become poisoned.\n\nStanding Leap. Your long jump is up to 25 feet and high jump is up to 15 feet.\n\nWater Dependency. You must immerse in water for at least 1 hour each day or suffer exhaustion.",
    subraces: [],
    document__title: "One Grung Above"
  },
  {
    name: "Locathah",
    slug: "locathah",
    desc: "Locathah are fish-like humanoids who dwell in the oceans. They are resilient, having survived enslavement and the dangers of the deep.",
    asi_desc: "Your Strength score increases by 2, and your Dexterity score increases by 1.",
    asi: [{ attributes: ["Strength"], value: 2 }, { attributes: ["Dexterity"], value: 1 }],
    age: "Locathah mature at age 10 but rarely live beyond 80 years.",
    alignment: "Most locathah are true neutral or have some aspect of neutrality in their alignment.",
    size: "Locathah stand between 5 and 6 feet tall. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet, and you have a swimming speed of 30 feet.",
    languages: "You can speak, read, and write Aquan and Common.",
    vision: "",
    traits: "Natural Armor. You have tough skin and scales. Your AC equals 12 + Dex modifier when unarmored.\n\nObservant & Athletic. You have proficiency in Athletics and Perception.\n\nLeviathan Will. You have advantage on saves vs. charmed, frightened, paralyzed, poisoned, stunned, or being put to sleep.\n\nLimited Amphibiousness. You can breathe air and water, but need to be submerged at least once every 4 hours.",
    subraces: [],
    document__title: "Locathah Rising"
  },
  {
    name: "Vedalken",
    slug: "vedalken",
    desc: "Vedalken are tall, blue-skinned humanoids known for their meticulous pursuit of perfection. They are analytical and intelligent.",
    asi_desc: "Your Intelligence score increases by 2, and your Wisdom score increases by 1.",
    asi: [{ attributes: ["Intelligence"], value: 2 }, { attributes: ["Wisdom"], value: 1 }],
    age: "Vedalken mature slower than humans, reaching maturity around 40 and living up to 500 years.",
    alignment: "Vedalken are usually lawful and non-evil.",
    size: "Tall and slender, vedalken stand 6 to 6.5 feet tall. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common, Vedalken, and one other language of your choice.",
    vision: "",
    traits: "Vedalken Dispassion. You have advantage on all Intelligence, Wisdom, and Charisma saving throws.\n\nTireless Precision. You are proficient with one tool and one skill of your choice from Arcana, History, Investigation, Medicine, Performance, or Sleight of Hand. When you make a check with chosen proficiencies, you can add 1d4.\n\nPartially Amphibious. You can breathe underwater for 1 hour. Resets after a long rest.",
    subraces: [],
    document__title: "Guildmaster's Guide to Ravnica"
  },
  {
    name: "Simic Hybrid",
    slug: "simic-hybrid",
    desc: "Simic hybrids are created through bio-magical experimentation, fusing humanoid and animal traits. Each is a unique creation.",
    asi_desc: "Your Constitution score increases by 2, and one other ability score of your choice increases by 1.",
    asi: [{ attributes: ["Constitution"], value: 2 }, { attributes: ["Other"], value: 1 }],
    age: "Hybrids begin their lives as adult humans, elves, or vedalken. Age at normal rate after transformation.",
    alignment: "Most hybrids share the generally neutral outlook of the Simic.",
    size: "Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and Elvish or Vedalken.",
    vision: "Darkvision. You can see in dim light within 60 feet of you as if it were bright light, and in darkness as if it were dim light.",
    traits: "Animal Enhancement. Your body has been altered with animal characteristics. At 1st level, choose one 1st level adaptation: Manta Glide (glide when falling), Nimble Climber (climb speed), or Underwater Adaptation (swim speed and water breathing).\n\nAt 5th level, gain a 5th level adaptation: Grappling Appendages (grapple with extra limbs), Carapace (+1 AC), or Acid Spit (ranged acid attack).",
    subraces: [],
    document__title: "Guildmaster's Guide to Ravnica"
  },
  {
    name: "Verdan",
    slug: "verdan",
    desc: "Verdan are a young race created through mutation from goblins and hobgoblins. They are curious, peaceful, and constantly changing.",
    asi_desc: "Your Charisma score increases by 2, and your Constitution score increases by 1.",
    asi: [{ attributes: ["Charisma"], value: 2 }, { attributes: ["Constitution"], value: 1 }],
    age: "Verdan reach adulthood at 24 and live up to 200 years. They grow throughout their lives.",
    alignment: "Verdan are generally good, though their chaos-touched nature gives them a tendency toward chaotic.",
    size: "Verdan start Small but can grow to Medium (your choice). Your size is Small or Medium.",
    size_raw: "Small or Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common, Goblin, and one additional language.",
    vision: "",
    traits: "Black Blood Healing. When you roll a 1 or 2 on any Hit Dice spent during short rest, reroll.\n\nLimited Telepathy. You can telepathically communicate simple ideas to one creature within 30 feet that shares a language with you.\n\nPersuasive. You have proficiency in the Persuasion skill.\n\nTelepathic Insight. You have advantage on all Wisdom and Charisma saving throws.",
    subraces: [],
    document__title: "Acquisitions Incorporated"
  },
  {
    name: "Fairy",
    slug: "fairy",
    desc: "The Feywild is home to many fantastic peoples. Fairies are small winged beings who embody the wonder and whimsy of the Feywild.",
    asi_desc: "Increase one ability score by 2, and another by 1, or increase three different scores by 1.",
    asi: [{ attributes: ["Any"], value: 2 }, { attributes: ["Any"], value: 1 }],
    age: "Fairies reach maturity at the same rate as humans.",
    alignment: "Fairies tend toward chaotic alignments.",
    size: "You are Small.",
    size_raw: "Small",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and Sylvan.",
    vision: "",
    traits: "Fey. Your creature type is fey, rather than humanoid.\n\nFlight. You have a flying speed equal to your walking speed. You can't use this if wearing medium or heavy armor.\n\nFairy Magic. You know the druidcraft cantrip. At 3rd level, cast faerie fire once per long rest. At 5th level, cast enlarge/reduce once per long rest.",
    subraces: [],
    document__title: "The Wild Beyond the Witchlight"
  },
  {
    name: "Harengon",
    slug: "harengon",
    desc: "Harengon are rabbit-folk native to the Feywild. Quick and perceptive, they are natural adventurers.",
    asi_desc: "Increase one ability score by 2, and another by 1, or increase three different scores by 1.",
    asi: [{ attributes: ["Any"], value: 2 }, { attributes: ["Any"], value: 1 }],
    age: "Harengon have lifespans of about a century.",
    alignment: "Harengon tend toward chaotic alignments.",
    size: "You are Small or Medium (your choice).",
    size_raw: "Small or Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and one other language.",
    vision: "",
    traits: "Hare-Trigger. You can add your proficiency bonus to initiative rolls.\n\nLeporine Senses. You have proficiency in the Perception skill.\n\nLucky Footwork. When you fail a Dexterity saving throw, you can use your reaction to add 1d4 to the save, potentially turning failure into success.\n\nRabbit Hop. As a bonus action, you can jump a distance up to 5 times your proficiency bonus without provoking opportunity attacks.",
    subraces: [],
    document__title: "The Wild Beyond the Witchlight"
  },
  {
    name: "Owlin",
    slug: "owlin",
    desc: "Owlin are owl-like humanoids who are at home in the dark. They are quiet, observant, and intelligent.",
    asi_desc: "Increase one ability score by 2, and another by 1, or increase three different scores by 1.",
    asi: [{ attributes: ["Any"], value: 2 }, { attributes: ["Any"], value: 1 }],
    age: "Owlin have lifespans of about a century.",
    alignment: "Owlin tend toward neutral alignments.",
    size: "You are Small or Medium (your choice).",
    size_raw: "Small or Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and one other language.",
    vision: "Darkvision. You can see in dim light within 120 feet of you as if it were bright light, and in darkness as if it were dim light.",
    traits: "Flight. You have a flying speed equal to your walking speed. You can't use this if wearing medium or heavy armor.\n\nSilent Feathers. You have proficiency in the Stealth skill.",
    subraces: [],
    document__title: "Strixhaven: A Curriculum of Chaos"
  },
  {
    name: "Plasmoid",
    slug: "plasmoid",
    desc: "Plasmoids are amorphous beings composed of malleable slime. They can reshape their bodies to fit through small spaces.",
    asi_desc: "Increase one ability score by 2, and another by 1, or increase three different scores by 1.",
    asi: [{ attributes: ["Any"], value: 2 }, { attributes: ["Any"], value: 1 }],
    age: "Plasmoids mature to adulthood by 20 and live about 100 years.",
    alignment: "Plasmoids tend toward neutral alignments.",
    size: "You are Small or Medium (your choice).",
    size_raw: "Small or Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and one other language.",
    vision: "Darkvision. You can see in dim light within 60 feet of you as if it were bright light, and in darkness as if it were dim light.",
    traits: "Amorphous. You can squeeze through spaces as narrow as 1 inch wide.\n\nHold Breath. You can hold your breath for 1 hour.\n\nNatural Resilience. You have resistance to acid and poison damage, and advantage on saves against being poisoned.\n\nShape Self. You can reshape your body to have a head, limbs, or other features. You can also form a pseudopod for simple tasks.",
    subraces: [],
    document__title: "Spelljammer: Adventures in Space"
  },
  {
    name: "Thri-kreen",
    slug: "thri-kreen",
    desc: "Thri-kreen are insect-like humanoids, wanderers and hunters who communicate through telepathy and clicks.",
    asi_desc: "Increase one ability score by 2, and another by 1, or increase three different scores by 1.",
    asi: [{ attributes: ["Any"], value: 2 }, { attributes: ["Any"], value: 1 }],
    age: "Thri-kreen have short lifespans of about 30 years.",
    alignment: "Thri-kreen tend toward lawful neutral.",
    size: "You are Small or Medium (your choice).",
    size_raw: "Small or Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and one other language, and can communicate telepathically.",
    vision: "Darkvision. You can see in dim light within 60 feet of you as if it were bright light, and in darkness as if it were dim light.",
    traits: "Chameleon Carapace. You can change color to gain advantage on Stealth checks.\n\nSecondary Arms. You have two smaller secondary arms that can manipulate objects and interact with simple objects.\n\nSleepless. You don't require sleep and magic can't put you to sleep.\n\nThri-kreen Telepathy. You have limited telepathy up to 120 feet. You don't need to share a language.",
    subraces: [],
    document__title: "Spelljammer: Adventures in Space"
  },
  {
    name: "Gith",
    slug: "gith",
    desc: "The gith comprise two separate races: the githyanki and the githzerai. Once a single people enslaved by mind flayers, they diverged after winning their freedom.",
    asi_desc: "Your Intelligence score increases by 1.",
    asi: [{ attributes: ["Intelligence"], value: 1 }],
    age: "Gith reach adulthood in their late teens and live for about a century.",
    alignment: "Githyanki tend toward lawful evil, while githzerai lean toward lawful neutral.",
    size: "Gith are taller and leaner than humans. Your size is Medium.",
    size_raw: "Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and Gith.",
    vision: "",
    traits: "Choose Githyanki or Githzerai subrace for specific traits.",
    subraces: [
      { name: "Githyanki", slug: "githyanki", desc: "Strength +2. Decadent Mastery (one skill and language). Martial Prodigy (light/medium armor, shortswords, longswords, greatswords). Githyanki Psionics (mage hand, jump, misty step)." },
      { name: "Githzerai", slug: "githzerai", desc: "Wisdom +2. Mental Discipline (advantage on saves vs. charmed and frightened). Githzerai Psionics (mage hand, shield, detect thoughts)." }
    ],
    document__title: "Mordenkainen's Tome of Foes"
  },
  {
    name: "Hadozee",
    slug: "hadozee",
    desc: "Hadozee are simian beings with wing-like membranes that allow them to glide. They are natural sailors and explorers of wildspace.",
    asi_desc: "Increase one ability score by 2, and another by 1, or increase three different scores by 1.",
    asi: [{ attributes: ["Any"], value: 2 }, { attributes: ["Any"], value: 1 }],
    age: "Hadozee reach adulthood around 12 years and live up to 60 years.",
    alignment: "Hadozee tend toward neutral alignments.",
    size: "You are Small or Medium (your choice).",
    size_raw: "Small or Medium",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet, and you have a climbing speed equal to your walking speed.",
    languages: "You can speak, read, and write Common and one other language.",
    vision: "",
    traits: "Dexterous Feet. You can take the Use an Object action as a bonus action.\n\nGlide. When you fall, you can extend your membrane and glide horizontally 5 feet for every 1 foot you fall.\n\nHadozee Resilience. When you take damage, you can use your reaction to roll 1d6 and reduce the damage by that amount plus your proficiency bonus.",
    subraces: [],
    document__title: "Spelljammer: Adventures in Space"
  },
  {
    name: "Autognome",
    slug: "autognome",
    desc: "Autognomes are mechanical beings created by rock gnomes. These clockwork constructs are built for various purposes but often develop their own personalities.",
    asi_desc: "Increase one ability score by 2, and another by 1, or increase three different scores by 1.",
    asi: [{ attributes: ["Any"], value: 2 }, { attributes: ["Any"], value: 1 }],
    age: "The maximum autognome lifespan is unknown; as long as they are maintained, they don't age.",
    alignment: "Autognomes inherit the neutral tendencies of gnomes.",
    size: "You are Small.",
    size_raw: "Small",
    speed: { walk: 30 },
    speed_desc: "Your base walking speed is 30 feet.",
    languages: "You can speak, read, and write Common and Gnomish.",
    vision: "",
    traits: "Armored Casing. You are encased in armor. While not wearing armor, your AC equals 13 + Dex modifier.\n\nBuilt for Success. You can add 1d4 to one attack roll, ability check, or save. Prof bonus uses per long rest.\n\nHealing Machine. Cure wounds, healing word, and spare the dying work on you. Mending can also restore hit points to you.\n\nMechanical Nature. You have resistance to poison damage and immunity to disease. You don't need to eat, drink, or breathe.\n\nSentry's Rest. You don't need to sleep. You remain conscious during a long rest.\n\nSpecialized Design. You gain two tool proficiencies of your choice.",
    subraces: [],
    document__title: "Spelljammer: Adventures in Space"
  }
];

// Keep the builder usable without an external rules service. Merge on exact slugs
// so similarly named lineages and classes never inherit each other's details.
function catalog<T extends {slug:string;name:string}>(local:T[], remote:T[]):T[] {
  const bySlug = new Map<string,T>();
  for (const entry of [...local,...remote]) {
    if(!entry?.slug || !entry.name) continue;
    const slug=entry.slug.trim().toLowerCase();
    const fields=Object.entries(entry).filter(([,v])=>v!=null && v!=="" && (!Array.isArray(v)||v.length));
    bySlug.set(slug,{...entry,...bySlug.get(slug),...Object.fromEntries(fields),slug});
  }
  return Array.from(bySlug.values()).sort((a,b)=>a.name.localeCompare(b.name));
}

const baseRaces:Record<string,[number,string,string[]]> = {
  human:[30,"Common and one other language",["variant-human"]],
  dwarf:[25,"Common and Dwarvish",["hill-dwarf","mountain-dwarf","duergar"]],
  elf:[30,"Common and Elvish",["high-elf","wood-elf","drow"]],
  halfling:[25,"Common and Halfling",["lightfoot-halfling","stout-halfling"]],
  gnome:[25,"Common and Gnomish",["forest-gnome","rock-gnome","deep-gnome"]],
  "half-elf":[30,"Common, Elvish and one other language",[]],
  "half-orc":[30,"Common and Orc",[]],
  tiefling:[30,"Common and Infernal",[]],
  dragonborn:[30,"Common and Draconic",[]],
};
const localRaces:RaceDetail[]=Object.entries(baseRaces).map(([slug,[walk,languages,variants]])=>{
  const t=RACIAL_TRAITS[slug];
  const size=["gnome","halfling"].includes(slug)?"Small":"Medium";
  return {slug,name:t.name,desc:t.description,asi_desc:getRacialAbilityScoreDescription(slug),
    asi:[],age:"",alignment:"",size,size_raw:size,speed:{walk},speed_desc:walk+" feet",languages,
    vision:RACE_DARKVISION[slug] ? "Darkvision "+RACE_DARKVISION[slug]+" ft" : "Normal",
    traits:[t.resistances?.length && "Resistance. "+t.resistances.join(", "),t.weaponProficiencies?.length && "Weapon training. "+t.weaponProficiencies.join(", "),t.savingThrowAdvantage?.length && "Saving throw advantage. "+t.savingThrowAdvantage.join(", ")].filter(Boolean).join("\n\n"),
    subraces:variants.map(key=>({slug:key,name:RACIAL_TRAITS[key].name,desc:RACIAL_TRAITS[key].description})),
    document__title:"DragonVerse"};
});

const martial="Simple and martial weapons";
const heavy="All armor and shields";
const medium="Light armor, medium armor and shields";
const arcane="Daggers, darts, slings, quarterstaffs, light crossbows";
const classDefaults:Record<string,[string,string,string,string,string,string]> = {
  barbarian:[medium,martial,"Strength, Constitution","","Berserker","Rage and reckless attacks"],
  bard:["Light armor","Simple weapons, hand crossbows, longswords, rapiers, shortswords","Dexterity, Charisma","Charisma","College of Lore","Inspiration and expertise"],
  cleric:[medium,"Simple weapons","Wisdom, Charisma","Wisdom","Life Domain","Healing and divine magic"],
  druid:[medium,"Clubs, daggers, darts, javelins, maces, quarterstaffs, scimitars, sickles, slings, spears","Intelligence, Wisdom","Wisdom","Circle of the Land","Wild Shape and nature magic"],
  fighter:[heavy,martial,"Strength, Constitution","","Champion","Fighting Style and Second Wind"],
  monk:["None","Simple weapons, shortswords","Strength, Dexterity","","Way of the Open Hand","Martial arts and mobility"],
  paladin:[heavy,martial,"Wisdom, Charisma","Charisma","Oath of Devotion","Lay on Hands and Divine Smite"],
  ranger:[medium,martial,"Strength, Dexterity","Wisdom","Hunter","Tracking and wilderness survival"],
  rogue:["Light armor","Simple weapons, hand crossbows, longswords, rapiers, shortswords","Dexterity, Intelligence","","Thief","Sneak Attack and expertise"],
  sorcerer:["None",arcane,"Constitution, Charisma","Charisma","Draconic Bloodline","Innate magic and Metamagic"],
  warlock:["Light armor","Simple weapons","Wisdom, Charisma","Charisma","The Fiend","Pact Magic and invocations"],
  wizard:["None",arcane,"Intelligence, Wisdom","Intelligence","School of Evocation","Spellbook and Arcane Recovery"],
  artificer:[medium,"Simple weapons","Constitution, Intelligence","Intelligence","Alchemist","Magical tinkering and infusions"],
};
const localClasses:ClassDetail[]=Object.entries(classDefaults).map(([slug,[prof_armor,prof_weapons,prof_saving_throws,spellcasting_ability,path,focus]])=>{
  const die=CLASS_HIT_DICE[slug]??8;
  return {slug,name:slug[0].toUpperCase()+slug.slice(1),desc:focus,hit_dice:"1d"+die,
    hp_at_1st_level:die+" + CON modifier",hp_at_higher_levels:"1d"+die+" + CON modifier",
    prof_armor,prof_weapons,prof_saving_throws,prof_tools:"",prof_skills:"Choose on the Skills step",
    equipment:"",table:"",spellcasting_ability,subtypes_name:"Subclass",
    archetypes:[{name:path,slug:path.toLowerCase().replaceAll(" ","-"),desc:"You can record your own specialization in the builder."}],
    document__title:"DragonVerse"};
});
const localBackgrounds=BACKGROUNDS.map(b=>({
  slug:b.id,name:b.name,desc:b.description,skill_proficiencies:b.skillProficiencies.join(", "),
  tool_proficiencies:b.toolProficiencies.join(", "),languages:b.languages ? b.languages+" languages of your choice" : "",
  equipment:b.equipment.join(", "),feature:b.feature,feature_desc:b.featureDescription,
  suggested_characteristics:b.personalityTraits.join("\n"),document__title:"DragonVerse"
}));

export async function getAllRacesDetailed(): Promise<RaceDetail[]> {
  const allRaces: RaceDetail[] = [];
  let nextUrl: string | null = `${OPEN5E_BASE}/races/?limit=50`;
  
  const signal=AbortSignal.timeout(4500);
  try {
    while (nextUrl) {
      const response: Response = await fetch(nextUrl,{signal});
      if (!response.ok) break;
      
      const data = await response.json();
      if (data.results) {
        allRaces.push(...data.results);
      }
      
      if (data.next) {
        nextUrl = data.next.replace('http://', 'https://');
      } else {
        nextUrl = null;
      }
    }
  } catch (e) {
    console.error("Failed to fetch races from Open5e:", e);
  }
  
  return catalog([...localRaces,...EXTENDED_RACES],allRaces).map(r=>cleanRaceDetail({
    ...r,subraces:catalog(localRaces.find(base=>base.slug===r.slug)?.subraces??[],r.subraces??[])
  }));
}

export async function getRaceDetailed(slug: string): Promise<RaceDetail | null> {
  try {
    const response = await fetch(`${OPEN5E_BASE}/races/${slug}/`);
    if (response.ok) {
      const race = await response.json();
      return cleanRaceDetail(race);
    }
  } catch (e) {
    console.error("Failed to fetch race:", e);
  }
  return null;
}

export async function getAllClassesDetailed(): Promise<ClassDetail[]> {
  try {
    const response = await fetch(`${OPEN5E_BASE}/classes/?limit=20`,{signal:AbortSignal.timeout(4500)});
    if (response.ok) {
      const data = await response.json();
      // Clean markdown from all class text fields
      return catalog(localClasses,data.results || []).map(cleanClassDetail);
    }
  } catch (e) {
    console.error("Failed to fetch classes:", e);
  }
  return localClasses.map(cleanClassDetail);
}

export async function getClassDetailed(slug: string): Promise<ClassDetail | null> {
  try {
    const response = await fetch(`${OPEN5E_BASE}/classes/${slug}/`);
    if (response.ok) {
      const cls = await response.json();
      return cleanClassDetail(cls);
    }
  } catch (e) {
    console.error("Failed to fetch class:", e);
  }
  return null;
}

export async function getAllBackgrounds(): Promise<BackgroundDetail[]> {
  try {
    const response = await fetch(`${OPEN5E_BASE}/backgrounds/?limit=50`,{signal:AbortSignal.timeout(4500)});
    if (response.ok) {
      const data = await response.json();
      // Clean markdown from all background text fields
      return catalog(localBackgrounds,data.results || []).map(cleanBackgroundDetail);
    }
  } catch (e) {
    console.error("Failed to fetch backgrounds:", e);
  }
  return localBackgrounds.map(cleanBackgroundDetail);
}

export async function getBackgroundDetailed(slug: string): Promise<BackgroundDetail | null> {
  try {
    const response = await fetch(`${OPEN5E_BASE}/backgrounds/${slug}/`);
    if (response.ok) {
      const bg = await response.json();
      return cleanBackgroundDetail(bg);
    }
  } catch (e) {
    console.error("Failed to fetch background:", e);
  }
  return null;
}

export async function getRelevantRulesContext(query: string): Promise<string> {
  const lowerQuery = query.toLowerCase();
  let context = "";
  
  const spellKeywords = ['cast', 'spell', 'magic', 'fireball', 'heal', 'cure', 'damage', 'attack spell'];
  const monsterKeywords = ['monster', 'creature', 'beast', 'dragon', 'goblin', 'orc', 'skeleton', 'zombie', 'fight', 'attack', 'enemy'];
  
  if (spellKeywords.some(k => lowerQuery.includes(k))) {
    const spellMatch = lowerQuery.match(/cast\s+(\w+(?:\s+\w+)?)|(\w+(?:\s+\w+)?)\s+spell/);
    if (spellMatch) {
      const spellName = spellMatch[1] || spellMatch[2];
      const spell = await getSpellByName(spellName);
      if (spell) {
        context += "\n\n[SPELL REFERENCE]\n" + formatSpellForAI(spell);
      }
    }
  }
  
  if (monsterKeywords.some(k => lowerQuery.includes(k))) {
    const commonMonsters = ['goblin', 'orc', 'skeleton', 'zombie', 'dragon', 'wolf', 'spider', 'ogre', 'troll'];
    for (const m of commonMonsters) {
      if (lowerQuery.includes(m)) {
        const monster = await getMonsterByName(m);
        if (monster) {
          context += "\n\n[MONSTER REFERENCE]\n" + formatMonsterForAI(monster);
          break;
        }
      }
    }
  }
  
  return context;
}
