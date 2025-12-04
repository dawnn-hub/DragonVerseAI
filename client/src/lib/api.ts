import type { Character, InsertCharacter, GameSession, InsertGameSession, GameState, InsertGameState, ChatMessage, InsertChatMessage } from "@shared/schema";

// Characters
export async function createCharacter(character: InsertCharacter): Promise<Character> {
  const res = await fetch("/api/characters", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(character),
  });
  if (!res.ok) throw new Error("Failed to create character");
  return res.json();
}

export async function getCharacters(): Promise<Character[]> {
  const res = await fetch("/api/characters");
  if (!res.ok) throw new Error("Failed to fetch characters");
  return res.json();
}

export async function getCharacter(id: string): Promise<Character> {
  const res = await fetch(`/api/characters/${id}`);
  if (!res.ok) throw new Error("Failed to fetch character");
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
