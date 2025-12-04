const OPEN5E_BASE = "https://api.open5e.com/v1";
const DND5E_BASE = "https://www.dnd5eapi.co/api";

export interface RaceDetail {
  name: string;
  slug: string;
  desc: string;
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
    const response = await fetch(url);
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

export async function getMagicItems(search?: string, limit = 50): Promise<Equipment[]> {
  const searchParam = search ? `&search=${encodeURIComponent(search)}` : "";
  
  try {
    const response = await fetch(`${OPEN5E_BASE}/magicitems/?limit=${limit}${searchParam}`);
    if (response.ok) {
      const data = await response.json();
      return data.results || [];
    }
  } catch (e) {}
  
  return [];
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

export async function getAllRacesDetailed(): Promise<RaceDetail[]> {
  const allRaces: RaceDetail[] = [];
  let nextUrl: string | null = `${OPEN5E_BASE}/races/?limit=50`;
  
  try {
    while (nextUrl) {
      console.log(`Fetching races from: ${nextUrl}`);
      const response = await fetch(nextUrl);
      if (!response.ok) {
        console.log(`Failed to fetch: ${response.status}`);
        break;
      }
      
      const data = await response.json();
      if (data.results) {
        allRaces.push(...data.results);
        console.log(`Added ${data.results.length} races, total: ${allRaces.length}`);
      }
      
      // Handle next URL - ensure https and handle null
      if (data.next) {
        nextUrl = data.next.replace('http://', 'https://');
      } else {
        nextUrl = null;
      }
    }
    console.log(`Fetched ${allRaces.length} total races from Open5e API`);
    return allRaces;
  } catch (e) {
    console.error("Failed to fetch races:", e);
  }
  return allRaces;
}

export async function getRaceDetailed(slug: string): Promise<RaceDetail | null> {
  try {
    const response = await fetch(`${OPEN5E_BASE}/races/${slug}/`);
    if (response.ok) {
      return await response.json();
    }
  } catch (e) {
    console.error("Failed to fetch race:", e);
  }
  return null;
}

export async function getAllClassesDetailed(): Promise<ClassDetail[]> {
  try {
    const response = await fetch(`${OPEN5E_BASE}/classes/?limit=20`);
    if (response.ok) {
      const data = await response.json();
      return data.results || [];
    }
  } catch (e) {
    console.error("Failed to fetch classes:", e);
  }
  return [];
}

export async function getClassDetailed(slug: string): Promise<ClassDetail | null> {
  try {
    const response = await fetch(`${OPEN5E_BASE}/classes/${slug}/`);
    if (response.ok) {
      return await response.json();
    }
  } catch (e) {
    console.error("Failed to fetch class:", e);
  }
  return null;
}

export async function getAllBackgrounds(): Promise<BackgroundDetail[]> {
  try {
    const response = await fetch(`${OPEN5E_BASE}/backgrounds/?limit=50`);
    if (response.ok) {
      const data = await response.json();
      return data.results || [];
    }
  } catch (e) {
    console.error("Failed to fetch backgrounds:", e);
  }
  return [];
}

export async function getBackgroundDetailed(slug: string): Promise<BackgroundDetail | null> {
  try {
    const response = await fetch(`${OPEN5E_BASE}/backgrounds/${slug}/`);
    if (response.ok) {
      return await response.json();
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
