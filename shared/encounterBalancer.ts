import { MONSTER_REGISTRY, type MonsterRegistryEntry } from './monsterRegistry';

export type EncounterDifficulty = 'easy' | 'medium' | 'hard' | 'deadly';

const XP_THRESHOLDS_BY_LEVEL: Record<number, Record<EncounterDifficulty, number>> = {
  1:  { easy: 25,   medium: 50,   hard: 75,   deadly: 100 },
  2:  { easy: 50,   medium: 100,  hard: 150,  deadly: 200 },
  3:  { easy: 75,   medium: 150,  hard: 225,  deadly: 400 },
  4:  { easy: 125,  medium: 250,  hard: 375,  deadly: 500 },
  5:  { easy: 250,  medium: 500,  hard: 750,  deadly: 1100 },
  6:  { easy: 300,  medium: 600,  hard: 900,  deadly: 1400 },
  7:  { easy: 350,  medium: 750,  hard: 1100, deadly: 1700 },
  8:  { easy: 450,  medium: 900,  hard: 1400, deadly: 2100 },
  9:  { easy: 550,  medium: 1100, hard: 1600, deadly: 2400 },
  10: { easy: 600,  medium: 1200, hard: 1900, deadly: 2800 },
  11: { easy: 800,  medium: 1600, hard: 2400, deadly: 3600 },
  12: { easy: 1000, medium: 2000, hard: 3000, deadly: 4500 },
  13: { easy: 1100, medium: 2200, hard: 3400, deadly: 5100 },
  14: { easy: 1250, medium: 2500, hard: 3800, deadly: 5700 },
  15: { easy: 1400, medium: 2800, hard: 4300, deadly: 6400 },
  16: { easy: 1600, medium: 3200, hard: 4800, deadly: 7200 },
  17: { easy: 2000, medium: 4000, hard: 6000, deadly: 9000 },
  18: { easy: 2100, medium: 4200, hard: 6300, deadly: 9500 },
  19: { easy: 2400, medium: 4900, hard: 7300, deadly: 10900 },
  20: { easy: 2800, medium: 5700, hard: 8500, deadly: 12700 },
};

const ENCOUNTER_MULTIPLIERS: { maxMonsters: number; multiplier: number }[] = [
  { maxMonsters: 1, multiplier: 1 },
  { maxMonsters: 2, multiplier: 1.5 },
  { maxMonsters: 6, multiplier: 2 },
  { maxMonsters: 10, multiplier: 2.5 },
  { maxMonsters: 14, multiplier: 3 },
  { maxMonsters: Infinity, multiplier: 4 },
];

const CR_TO_XP: Record<number, number> = {
  0: 10, 0.125: 25, 0.25: 50, 0.5: 100,
  1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800,
  6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900,
  11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000,
  16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000,
  21: 33000, 22: 41000, 23: 50000, 24: 62000, 25: 75000,
  26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000
};

export interface PartyMember {
  level: number;
}

export interface EncounterBudget {
  easy: number;
  medium: number;
  hard: number;
  deadly: number;
}

export interface BalancedEncounter {
  monsters: { monsterId: string; count: number }[];
  totalXP: number;
  adjustedXP: number;
  difficulty: EncounterDifficulty;
}

export function getXPForCR(cr: number): number {
  return CR_TO_XP[cr] ?? 0;
}

export function getEncounterMultiplier(monsterCount: number): number {
  for (const tier of ENCOUNTER_MULTIPLIERS) {
    if (monsterCount <= tier.maxMonsters) {
      return tier.multiplier;
    }
  }
  return 4;
}

export function calculatePartyBudget(party: PartyMember[]): EncounterBudget {
  const budget: EncounterBudget = { easy: 0, medium: 0, hard: 0, deadly: 0 };
  
  for (const member of party) {
    const level = Math.max(1, Math.min(20, member.level));
    const thresholds = XP_THRESHOLDS_BY_LEVEL[level];
    budget.easy += thresholds.easy;
    budget.medium += thresholds.medium;
    budget.hard += thresholds.hard;
    budget.deadly += thresholds.deadly;
  }
  
  return budget;
}

export function calculateAdjustedXP(monsters: { monsterId: string; count: number }[]): number {
  let totalXP = 0;
  let totalCount = 0;
  
  for (const { monsterId, count } of monsters) {
    const monster = MONSTER_REGISTRY[monsterId];
    if (monster) {
      totalXP += monster.experiencePoints * count;
      totalCount += count;
    }
  }
  
  const multiplier = getEncounterMultiplier(totalCount);
  return Math.floor(totalXP * multiplier);
}

export function classifyDifficulty(adjustedXP: number, budget: EncounterBudget): EncounterDifficulty {
  if (adjustedXP >= budget.deadly) return 'deadly';
  if (adjustedXP >= budget.hard) return 'hard';
  if (adjustedXP >= budget.medium) return 'medium';
  return 'easy';
}

export function getMaxCRForParty(party: PartyMember[]): number {
  const avgLevel = party.reduce((sum, m) => sum + m.level, 0) / party.length;
  
  if (avgLevel <= 1) return 0.5;
  if (avgLevel <= 2) return 1;
  if (avgLevel <= 3) return 2;
  if (avgLevel <= 4) return 3;
  if (avgLevel <= 6) return 4;
  if (avgLevel <= 8) return 5;
  if (avgLevel <= 10) return 7;
  if (avgLevel <= 12) return 9;
  if (avgLevel <= 14) return 11;
  if (avgLevel <= 16) return 13;
  if (avgLevel <= 18) return 15;
  return 17;
}

export function getMinCRForParty(party: PartyMember[]): number {
  const avgLevel = party.reduce((sum, m) => sum + m.level, 0) / party.length;
  
  if (avgLevel <= 2) return 0;
  if (avgLevel <= 4) return 0.125;
  if (avgLevel <= 6) return 0.25;
  if (avgLevel <= 8) return 0.5;
  if (avgLevel <= 10) return 1;
  if (avgLevel <= 12) return 2;
  if (avgLevel <= 14) return 3;
  if (avgLevel <= 16) return 4;
  if (avgLevel <= 18) return 5;
  return 6;
}

export interface EncounterConfig {
  targetDifficulty: EncounterDifficulty;
  allowedMonsterIds?: string[];
  preferredCount?: { min: number; max: number };
  biome?: string;
}

export function selectBalancedEncounter(
  party: PartyMember[],
  config: EncounterConfig
): BalancedEncounter | null {
  const budget = calculatePartyBudget(party);
  const targetBudget = budget[config.targetDifficulty];
  const minBudget = config.targetDifficulty === 'easy' ? 0 : budget[getPreviousDifficulty(config.targetDifficulty)];
  
  const maxCR = getMaxCRForParty(party);
  const minCR = getMinCRForParty(party);
  
  let eligibleMonsters = Object.values(MONSTER_REGISTRY).filter(m => 
    m.challengeRating >= minCR && m.challengeRating <= maxCR
  );
  
  if (config.allowedMonsterIds && config.allowedMonsterIds.length > 0) {
    eligibleMonsters = eligibleMonsters.filter(m => 
      config.allowedMonsterIds!.includes(m.id)
    );
  }
  
  if (eligibleMonsters.length === 0) {
    eligibleMonsters = Object.values(MONSTER_REGISTRY).filter(m => 
      m.challengeRating <= maxCR
    );
  }
  
  if (eligibleMonsters.length === 0) {
    return null;
  }
  
  eligibleMonsters.sort((a, b) => a.experiencePoints - b.experiencePoints);
  
  const minCount = config.preferredCount?.min ?? 1;
  const maxCount = config.preferredCount?.max ?? 6;
  
  let bestEncounter: BalancedEncounter | null = null;
  let bestScore = Infinity;
  
  for (const monster of eligibleMonsters) {
    for (let count = minCount; count <= maxCount; count++) {
      const monsters = [{ monsterId: monster.id, count }];
      const totalXP = monster.experiencePoints * count;
      const adjustedXP = calculateAdjustedXP(monsters);
      
      if (adjustedXP > targetBudget * 1.5) continue;
      if (adjustedXP < minBudget * 0.5) continue;
      
      const score = Math.abs(adjustedXP - targetBudget);
      
      if (score < bestScore) {
        bestScore = score;
        bestEncounter = {
          monsters,
          totalXP,
          adjustedXP,
          difficulty: classifyDifficulty(adjustedXP, budget),
        };
      }
    }
  }
  
  if (!bestEncounter) {
    const weakestMonster = eligibleMonsters[0];
    if (weakestMonster) {
      const monsters = [{ monsterId: weakestMonster.id, count: 1 }];
      const totalXP = weakestMonster.experiencePoints;
      const adjustedXP = calculateAdjustedXP(monsters);
      bestEncounter = {
        monsters,
        totalXP,
        adjustedXP,
        difficulty: classifyDifficulty(adjustedXP, budget),
      };
    }
  }
  
  return bestEncounter;
}

function getPreviousDifficulty(difficulty: EncounterDifficulty): EncounterDifficulty {
  switch (difficulty) {
    case 'deadly': return 'hard';
    case 'hard': return 'medium';
    case 'medium': return 'easy';
    case 'easy': return 'easy';
  }
}

export function generateRandomBalancedEncounter(
  party: PartyMember[],
  allowedMonsterIds?: string[]
): BalancedEncounter | null {
  const difficulties: EncounterDifficulty[] = ['easy', 'medium', 'medium', 'hard'];
  const randomDifficulty = difficulties[Math.floor(Math.random() * difficulties.length)];
  
  return selectBalancedEncounter(party, {
    targetDifficulty: randomDifficulty,
    allowedMonsterIds,
    preferredCount: { min: 1, max: 4 },
  });
}

export function getAppropriateMonsterIdsForLevel(partyLevel: number): string[] {
  const maxCR = getMaxCRForParty([{ level: partyLevel }]);
  const minCR = getMinCRForParty([{ level: partyLevel }]);
  
  return Object.values(MONSTER_REGISTRY)
    .filter(m => m.challengeRating >= minCR && m.challengeRating <= maxCR)
    .map(m => m.id);
}
