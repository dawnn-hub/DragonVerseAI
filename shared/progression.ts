/**
 * D&D 5e Experience and Progression System
 * Based on official Player's Handbook XP thresholds
 */

// XP required to reach each level (cumulative)
export const XP_LEVEL_THRESHOLDS: Record<number, number> = {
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

// Get the level a character should be based on their XP
export function getLevelFromXP(xp: number): number {
  let level = 1;
  for (let i = 20; i >= 1; i--) {
    if (xp >= XP_LEVEL_THRESHOLDS[i]) {
      level = i;
      break;
    }
  }
  return level;
}

// Get XP required for the next level
export function getXPForNextLevel(currentLevel: number): number {
  if (currentLevel >= 20) return XP_LEVEL_THRESHOLDS[20];
  return XP_LEVEL_THRESHOLDS[currentLevel + 1];
}

// Get XP required for current level
export function getXPForCurrentLevel(level: number): number {
  return XP_LEVEL_THRESHOLDS[level] || 0;
}

// Check if character can level up
export function canLevelUp(currentXP: number, currentLevel: number): boolean {
  if (currentLevel >= 20) return false;
  return currentXP >= XP_LEVEL_THRESHOLDS[currentLevel + 1];
}

// Get XP progress as percentage towards next level
export function getXPProgressPercent(currentXP: number, currentLevel: number): number {
  if (currentLevel >= 20) return 100;
  
  const currentLevelXP = XP_LEVEL_THRESHOLDS[currentLevel];
  const nextLevelXP = XP_LEVEL_THRESHOLDS[currentLevel + 1];
  const xpIntoLevel = currentXP - currentLevelXP;
  const xpNeededForLevel = nextLevelXP - currentLevelXP;
  
  return Math.min(100, Math.max(0, (xpIntoLevel / xpNeededForLevel) * 100));
}

// Get XP remaining until next level
export function getXPToNextLevel(currentXP: number, currentLevel: number): number {
  if (currentLevel >= 20) return 0;
  return Math.max(0, XP_LEVEL_THRESHOLDS[currentLevel + 1] - currentXP);
}

// Format XP display (e.g., "1,234 / 2,700")
export function formatXPProgress(currentXP: number, currentLevel: number): string {
  if (currentLevel >= 20) {
    return `${currentXP.toLocaleString()} (MAX)`;
  }
  const nextLevelXP = XP_LEVEL_THRESHOLDS[currentLevel + 1];
  return `${currentXP.toLocaleString()} / ${nextLevelXP.toLocaleString()}`;
}

// Monster CR to XP reward mapping (D&D 5e standard)
export const CR_XP_VALUES: Record<string, number> = {
  "0": 10,
  "1/8": 25,
  "1/4": 50,
  "1/2": 100,
  "1": 200,
  "2": 450,
  "3": 700,
  "4": 1100,
  "5": 1800,
  "6": 2300,
  "7": 2900,
  "8": 3900,
  "9": 5000,
  "10": 5900,
  "11": 7200,
  "12": 8400,
  "13": 10000,
  "14": 11500,
  "15": 13000,
  "16": 15000,
  "17": 18000,
  "18": 20000,
  "19": 22000,
  "20": 25000,
  "21": 33000,
  "22": 41000,
  "23": 50000,
  "24": 62000,
  "25": 75000,
  "26": 90000,
  "27": 105000,
  "28": 120000,
  "29": 135000,
  "30": 155000,
};

// Calculate XP reward from monster CR
export function getXPFromCR(cr: string | number): number {
  const crString = String(cr);
  return CR_XP_VALUES[crString] || 10;
}

// Calculate total XP from an encounter
export function calculateEncounterXP(monsterCRs: (string | number)[]): number {
  return monsterCRs.reduce((total: number, cr) => total + getXPFromCR(cr), 0);
}
