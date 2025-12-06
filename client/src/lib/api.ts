import type { Character, InsertCharacter, GameSession, InsertGameSession, GameState, InsertGameState, ChatMessage, InsertChatMessage } from "@shared/schema";

// Characters
export async function createCharacter(character: InsertCharacter): Promise<Character> {
  const res = await fetch("/api/characters", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(character),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    const errorMessage = errorData.error || "Failed to create character";
    throw new Error(`${res.status}: ${errorMessage}`);
  }
  return res.json();
}

export async function getCharacters(): Promise<Character[]> {
  const res = await fetch("/api/characters");
  if (!res.ok) {
    if (res.status === 401) throw new Error("401: Unauthorized");
    throw new Error("Failed to fetch characters");
  }
  return res.json();
}

export async function deleteCharacter(id: string): Promise<void> {
  const res = await fetch(`/api/characters/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    if (res.status === 401) throw new Error("401: Unauthorized");
    throw new Error("Failed to delete character");
  }
}

export async function getCharacter(id: string): Promise<Character> {
  const res = await fetch(`/api/characters/${id}`);
  if (!res.ok) throw new Error("Failed to fetch character");
  return res.json();
}

export async function updateCharacter(id: string, data: Partial<Character>): Promise<Character> {
  const res = await fetch(`/api/characters/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    if (res.status === 401) throw new Error("401: Unauthorized");
    if (res.status === 404) throw new Error("404: Character not found");
    throw new Error("Failed to update character");
  }
  return res.json();
}

export async function generateCharacterPortrait(id: string): Promise<{ portraitUrl: string; character: Character }> {
  const res = await fetch(`/api/characters/${id}/generate-portrait`, {
    method: "POST",
  });
  if (!res.ok) {
    if (res.status === 401) throw new Error("401: Unauthorized");
    throw new Error("Failed to generate portrait");
  }
  return res.json();
}

export interface LevelUpInfo {
  canLevelUp: boolean;
  currentLevel: number;
  newLevel?: number;
  currentXP: number;
  xpForNextLevel: number | null;
  xpNeeded?: number | null;
  hitDie?: number;
  proficiencyBonusIncrease?: boolean;
  currentProfBonus?: number;
  newProfBonus?: number;
  newFeatures?: Array<{ name: string; level: number; description: string }>;
  hasASI?: boolean;
  currentSpellSlots?: Record<number, number>;
  newSpellSlots?: Record<number, number>;
  spellSlotsChanged?: boolean;
}

export interface LevelUpResult {
  success: boolean;
  levelUp: {
    newLevel: number;
    hpGain: {
      roll1: number;
      roll2: number;
      dieResult: number;
      conMod: number;
      hitDie: number;
      total: number;
    };
    oldMaxHp: number;
    newMaxHp: number;
    proficiencyBonus: number;
    newFeatures: Array<{ name: string; level: number; description: string }>;
    hasASI: boolean;
    asiApplied?: { abilities?: Record<string, number>; feat?: string } | null;
    newSpellSlots: Record<number, number> | null;
    classResourceUpdates: Record<string, any> | null;
  };
  character: Character;
}

export async function getLevelUpInfo(characterId: string): Promise<LevelUpInfo> {
  const res = await fetch(`/api/characters/${characterId}/level-up-info`);
  if (!res.ok) {
    if (res.status === 401) throw new Error("401: Unauthorized");
    if (res.status === 404) throw new Error("404: Character not found");
    throw new Error("Failed to get level up info");
  }
  return res.json();
}

export async function levelUpCharacter(
  characterId: string, 
  asiChoices?: { abilities?: Record<string, number>; feat?: string }
): Promise<LevelUpResult> {
  const res = await fetch(`/api/characters/${characterId}/level-up`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ asiChoices }),
  });
  if (!res.ok) {
    if (res.status === 401) throw new Error("401: Unauthorized");
    if (res.status === 404) throw new Error("404: Character not found");
    const errorData = await res.json().catch(() => ({ error: "Failed to level up" }));
    throw new Error(errorData.error || "Failed to level up");
  }
  return res.json();
}

// Game Sessions
export async function createGameSession(session: InsertGameSession): Promise<GameSession> {
  const res = await fetch("/api/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(session),
  });
  if (!res.ok) throw new Error("Failed to create session");
  return res.json();
}

export async function getGameSessions(): Promise<GameSession[]> {
  const res = await fetch("/api/sessions");
  if (!res.ok) throw new Error("Failed to fetch sessions");
  return res.json();
}

export async function getGameSession(id: string): Promise<GameSession> {
  const res = await fetch(`/api/sessions/${id}`);
  if (!res.ok) throw new Error("Failed to fetch session");
  return res.json();
}

// Game State
export async function updateGameState(state: InsertGameState): Promise<GameState> {
  const res = await fetch("/api/game-state", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(state),
  });
  if (!res.ok) throw new Error("Failed to update game state");
  return res.json();
}

export async function getGameState(sessionId: string): Promise<GameState> {
  const res = await fetch(`/api/game-state/${sessionId}`);
  if (!res.ok) throw new Error("Failed to fetch game state");
  return res.json();
}

// Chat Messages
export async function sendChatMessage(message: InsertChatMessage): Promise<ChatMessage> {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(message),
  });
  if (!res.ok) throw new Error("Failed to send message");
  return res.json();
}

export async function getChatMessages(sessionId: string): Promise<ChatMessage[]> {
  const res = await fetch(`/api/chat/${sessionId}`);
  if (!res.ok) throw new Error("Failed to fetch messages");
  return res.json();
}

// AI DM
export async function getAIDMResponse(sessionId: string, message: string, context?: string): Promise<{ response: string }> {
  const res = await fetch("/api/ai/dm-response", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId, message, context }),
  });
  if (!res.ok) throw new Error("Failed to get AI response");
  return res.json();
}

// D&D 5e Compendium API
export interface DndSpell {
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

export interface DndMonster {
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
}

export interface DndEquipment {
  slug?: string;
  index?: string;
  name: string;
  equipment_category?: any;
  cost?: { quantity: number; unit: string };
  weight?: number;
  desc?: string[];
  damage?: any;
  armor_class?: any;
}

export async function getSpells(search?: string, limit = 50): Promise<DndSpell[]> {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  params.set("limit", limit.toString());
  const res = await fetch(`/api/dnd/spells?${params}`);
  if (!res.ok) throw new Error("Failed to fetch spells");
  return res.json();
}

export async function getSpellByName(name: string): Promise<DndSpell> {
  const res = await fetch(`/api/dnd/spells/${encodeURIComponent(name)}`);
  if (!res.ok) throw new Error("Failed to fetch spell");
  return res.json();
}

// Database-backed spells API (comprehensive SRD spell data)
// Normalizes camelCase DB fields to snake_case to match Open5e format for UI compatibility
interface DbSpell {
  id: string;
  name: string;
  slug: string;
  level: number;
  school: string;
  castingTime: string;
  range: string;
  components: string;
  duration: string;
  description: string;
  higherLevel?: string | null;
  ritual: boolean;
  concentration: boolean;
  damageType?: string | null;
  savingThrow?: string | null;
  classes: string[];
}

function normalizeDbSpell(dbSpell: DbSpell): DndSpell {
  return {
    slug: dbSpell.slug,
    name: dbSpell.name,
    level: dbSpell.level,
    school: dbSpell.school,
    casting_time: dbSpell.castingTime,
    range: dbSpell.range,
    components: dbSpell.components,
    duration: dbSpell.duration,
    desc: dbSpell.description,
    higher_level: dbSpell.higherLevel || undefined,
    ritual: dbSpell.ritual,
    concentration: dbSpell.concentration,
    classes: dbSpell.classes,
  };
}

export async function getSpellsByClass(className: string, level?: number): Promise<DndSpell[]> {
  const params = new URLSearchParams();
  params.set("class", className.toLowerCase());
  if (level !== undefined) params.set("level", level.toString());
  const res = await fetch(`/api/spells?${params}`);
  if (!res.ok) throw new Error("Failed to fetch spells from database");
  const dbSpells: DbSpell[] = await res.json();
  return dbSpells.map(normalizeDbSpell);
}

export async function getSpellBySlug(slug: string): Promise<DndSpell> {
  const res = await fetch(`/api/spells/${encodeURIComponent(slug)}`);
  if (!res.ok) throw new Error("Failed to fetch spell");
  const dbSpell: DbSpell = await res.json();
  return normalizeDbSpell(dbSpell);
}

export async function getMonsters(search?: string, limit = 50): Promise<DndMonster[]> {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  params.set("limit", limit.toString());
  const res = await fetch(`/api/dnd/monsters?${params}`);
  if (!res.ok) throw new Error("Failed to fetch monsters");
  return res.json();
}

export async function getMonsterByName(name: string): Promise<DndMonster> {
  const res = await fetch(`/api/dnd/monsters/${encodeURIComponent(name)}`);
  if (!res.ok) throw new Error("Failed to fetch monster");
  return res.json();
}

export async function getEquipment(search?: string, limit = 50): Promise<DndEquipment[]> {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  params.set("limit", limit.toString());
  const res = await fetch(`/api/dnd/equipment?${params}`);
  if (!res.ok) throw new Error("Failed to fetch equipment");
  return res.json();
}

export async function getMagicItems(search?: string, limit = 50): Promise<DndEquipment[]> {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  params.set("limit", limit.toString());
  const res = await fetch(`/api/dnd/magic-items?${params}`);
  if (!res.ok) throw new Error("Failed to fetch magic items");
  return res.json();
}

// Detailed D&D Data for Character Builder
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

export async function getAllRacesDetailed(): Promise<RaceDetail[]> {
  const res = await fetch('/api/dnd/races?detailed=true');
  if (!res.ok) throw new Error("Failed to fetch races");
  return res.json();
}

export async function getRaceDetailed(slug: string): Promise<RaceDetail> {
  const res = await fetch(`/api/dnd/races/${slug}?detailed=true`);
  if (!res.ok) throw new Error("Failed to fetch race");
  return res.json();
}

export async function getAllClassesDetailed(): Promise<ClassDetail[]> {
  const res = await fetch('/api/dnd/classes');
  if (!res.ok) throw new Error("Failed to fetch classes");
  return res.json();
}

export async function getClassDetailed(slug: string): Promise<ClassDetail> {
  const res = await fetch(`/api/dnd/classes/${slug}`);
  if (!res.ok) throw new Error("Failed to fetch class");
  return res.json();
}

export async function getAllBackgrounds(): Promise<BackgroundDetail[]> {
  const res = await fetch('/api/dnd/backgrounds');
  if (!res.ok) throw new Error("Failed to fetch backgrounds");
  return res.json();
}

export async function getBackgroundDetailed(slug: string): Promise<BackgroundDetail> {
  const res = await fetch(`/api/dnd/backgrounds/${slug}`);
  if (!res.ok) throw new Error("Failed to fetch background");
  return res.json();
}
