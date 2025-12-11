// Monster Registry - Re-export from the main monsterRegistry file
// This provides a consistent location in shared/data/ for all game data registries

export * from '../monsterRegistry';

// Re-export with alias for consistency with other registries
export { MONSTER_REGISTRY } from '../monsterRegistry';

// Additional helper functions specific to the data layer

import { MONSTER_REGISTRY, type MonsterRegistryEntry } from '../monsterRegistry';

// Get monster by ID
export function getMonsterById(id: string): MonsterRegistryEntry | undefined {
  return MONSTER_REGISTRY[id];
}

// Get all monsters
export function getAllMonsters(): MonsterRegistryEntry[] {
  return Object.values(MONSTER_REGISTRY);
}

// Get monsters by challenge rating
export function getMonstersByCR(cr: number): MonsterRegistryEntry[] {
  return Object.values(MONSTER_REGISTRY).filter(m => m.challengeRating === cr);
}

// Get monsters by CR range
export function getMonstersByCRRange(minCR: number, maxCR: number): MonsterRegistryEntry[] {
  return Object.values(MONSTER_REGISTRY).filter(
    m => m.challengeRating >= minCR && m.challengeRating <= maxCR
  );
}

// Get monsters by type
export function getMonstersByType(type: string): MonsterRegistryEntry[] {
  return Object.values(MONSTER_REGISTRY).filter(m => m.type === type);
}

// Get monsters by size
export function getMonstersBySize(size: string): MonsterRegistryEntry[] {
  return Object.values(MONSTER_REGISTRY).filter(m => m.size === size);
}

// Calculate XP for an encounter with multiple monsters
export function calculateEncounterXP(monsterIds: string[]): number {
  let totalXP = 0;
  for (const id of monsterIds) {
    const monster = MONSTER_REGISTRY[id];
    if (monster) {
      totalXP += monster.experiencePoints;
    }
  }
  return totalXP;
}

// Get a random monster by CR
export function getRandomMonsterByCR(cr: number): MonsterRegistryEntry | undefined {
  const monsters = getMonstersByCR(cr);
  if (monsters.length === 0) return undefined;
  return monsters[Math.floor(Math.random() * monsters.length)];
}

// Get a random monster by CR range
export function getRandomMonsterByCRRange(minCR: number, maxCR: number): MonsterRegistryEntry | undefined {
  const monsters = getMonstersByCRRange(minCR, maxCR);
  if (monsters.length === 0) return undefined;
  return monsters[Math.floor(Math.random() * monsters.length)];
}

// Check if a monster exists
export function monsterExists(id: string): boolean {
  return id in MONSTER_REGISTRY;
}

// Get monster count
export function getMonsterCount(): number {
  return Object.keys(MONSTER_REGISTRY).length;
}

// Get unique creature types in registry
export function getCreatureTypes(): string[] {
  const types = new Set<string>();
  for (const monster of Object.values(MONSTER_REGISTRY)) {
    types.add(monster.type);
  }
  return Array.from(types).sort();
}

// Get unique CRs in registry
export function getAvailableCRs(): number[] {
  const crs = new Set<number>();
  for (const monster of Object.values(MONSTER_REGISTRY)) {
    crs.add(monster.challengeRating);
  }
  return Array.from(crs).sort((a, b) => a - b);
}
