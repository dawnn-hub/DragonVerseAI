export type HaggleSkill = 'persuasion' | 'deception' | 'intimidation';

export interface HaggleRound {
  roundNumber: number;
  playerSkill: HaggleSkill;
  playerRoll: number;
  playerTotal: number;
  grinkRoll: number;
  grinkTotal: number;
  margin: number;
  priceAdjustment: number;
  grinkResponse: string;
  complication?: HaggleComplication;
}

export interface HaggleSession {
  rounds: HaggleRound[];
  currentRound: number;
  maxRounds: number;
  basePrice: number;
  currentPrice: number;
  pricePercent: number;
  isBuying: boolean;
  loyaltyBefore: number;
  loyaltyAfter: number;
  grinkSuggestionUsed: boolean;
  status: 'in_progress' | 'accepted' | 'walked_away' | 'kicked_out';
}

export interface HaggleComplication {
  type: string;
  name: string;
  description: string;
  effect: string;
  resolutionDC?: number;
  resolutionSkill?: string;
}

export const HAGGLE_COMPLICATIONS: HaggleComplication[] = [
  { 
    type: 'rival_bidder', 
    name: 'Rival Bidder', 
    description: 'A kobold scout suddenly offers 10% more for the item!', 
    effect: 'Fight or lose sale',
    resolutionDC: 14,
    resolutionSkill: 'intimidation',
  },
  { 
    type: 'fake_out', 
    name: 'Fake-Out', 
    description: 'Grink "accidentally" swaps your item with something else.', 
    effect: 'Deception DC 15 to detect',
    resolutionDC: 15,
    resolutionSkill: 'perception',
  },
  { 
    type: 'berry_curse', 
    name: 'Berry Curse', 
    description: 'The sold item carries a minor fey curse.', 
    effect: 'Your hair turns pink for 1d4 days',
  },
  { 
    type: 'goblin_gang', 
    name: 'Goblin Gang', 
    description: 'Grink\'s cousins appear demanding a cut!', 
    effect: 'Intimidation DC 13 to waive their fee',
    resolutionDC: 13,
    resolutionSkill: 'intimidation',
  },
  { 
    type: 'fey_echo', 
    name: 'Fey Echo', 
    description: 'Grink\'s horn summons a sprite witness.', 
    effect: 'Reroll haggle with -2 penalty',
  },
];

export const GRINK_RESPONSES = {
  crit_success: [
    "Heh-heh! You twist Grink's ear good—take extra shiny!",
    "Ooh, you drive hard bargain! Grink like your style!",
    "Grink's grandmother weep from her burrow at this deal!",
  ],
  success: [
    "Ooh, fine-fine! Grink budge little.",
    "You haggle like medium bunny—not bad!",
    "Grink respect the hustle. Deal is deal!",
  ],
  stalemate: [
    "Stalemate! Grink no move.",
    "We both stubborn like old goat. Price stay.",
    "Neither win, neither lose. Fair-fair!",
  ],
  failure: [
    "Ha! You haggle like baby bunny—Grink laugh!",
    "Grink smell weakness! Price go up!",
    "Try harder, friend-friend. Grink no pushover!",
  ],
  crit_failure: [
    "No deal! Grink kick you out!",
    "You insult Grink's honor! Get out of cart!",
    "Grink throw berry bomb! Deal is DEAD!",
  ],
  suggestion: [
    "You *want* to accept Grink's fair deal, yes-yes?",
    "Grink's price is... most reasonable. You agree, no?",
    "Why fight? This deal is exactly what you need...",
  ],
  high_loyalty: [
    "Ahh, old friend return! Special price for you!",
    "Grink remember you! Good customer get good deal!",
    "Loyal friend! Grink give you the best!",
  ],
  intimidation_fail: [
    "You try scare Grink?! Grink face DRAGONS!",
    "Threaten? Grink no scared of puny threats!",
    "HA! Grink laugh at your angry face!",
  ],
};

export interface GrinkStats {
  persuasionMod: number;
  insightMod: number;
  hasAdvantage: boolean;
  suggestionCharges: number;
  maxSuggestionCharges: number;
}

export const GRINK_BASE_STATS: GrinkStats = {
  persuasionMod: 6,
  insightMod: 6,
  hasAdvantage: true,
  suggestionCharges: 1,
  maxSuggestionCharges: 1,
};

export function rollGrinkContest(skill: HaggleSkill, hasAdvantage: boolean = true): { roll: number; total: number } {
  const mod = skill === 'intimidation' ? GRINK_BASE_STATS.persuasionMod : GRINK_BASE_STATS.insightMod;
  
  let roll = Math.floor(Math.random() * 20) + 1;
  if (hasAdvantage) {
    const roll2 = Math.floor(Math.random() * 20) + 1;
    roll = Math.max(roll, roll2);
  }
  
  return { roll, total: roll + mod };
}

export function calculateMarginEffect(margin: number): { 
  priceAdjustment: number; 
  responseType: keyof typeof GRINK_RESPONSES;
  loyaltyChange: number;
} {
  if (margin >= 10) {
    return { priceAdjustment: 25, responseType: 'crit_success', loyaltyChange: 2 };
  } else if (margin >= 5) {
    return { priceAdjustment: 15, responseType: 'success', loyaltyChange: 1 };
  } else if (margin >= 1) {
    return { priceAdjustment: 10, responseType: 'success', loyaltyChange: 1 };
  } else if (margin >= -4) {
    return { priceAdjustment: 0, responseType: 'stalemate', loyaltyChange: 0 };
  } else if (margin >= -9) {
    return { priceAdjustment: -10, responseType: 'failure', loyaltyChange: 0 };
  } else {
    return { priceAdjustment: -25, responseType: 'crit_failure', loyaltyChange: -1 };
  }
}

export function calculateFinalPrice(
  basePrice: number,
  pricePercent: number,
  isBuying: boolean
): number {
  if (isBuying) {
    return Math.round(basePrice * pricePercent / 100);
  } else {
    return Math.round(basePrice * pricePercent / 100);
  }
}

export function getLoyaltyBonus(loyalty: number): { marginBonus: number; autoBonus: number; freeAppraisal: boolean } {
  return {
    marginBonus: loyalty >= 5 ? 2 : 0,
    autoBonus: loyalty >= 10 ? 10 : 0,
    freeAppraisal: loyalty >= 3,
  };
}

export function shouldTriggerComplication(): boolean {
  return Math.random() < 0.1;
}

export function rollComplication(): HaggleComplication {
  const roll = Math.floor(Math.random() * 10) + 1;
  if (roll <= 2) return HAGGLE_COMPLICATIONS[0];
  if (roll <= 4) return HAGGLE_COMPLICATIONS[1];
  if (roll <= 6) return HAGGLE_COMPLICATIONS[2];
  if (roll <= 8) return HAGGLE_COMPLICATIONS[3];
  return HAGGLE_COMPLICATIONS[4];
}

export function getRandomGrinkResponse(type: keyof typeof GRINK_RESPONSES): string {
  const responses = GRINK_RESPONSES[type];
  return responses[Math.floor(Math.random() * responses.length)];
}

export function createHaggleSession(basePrice: number, isBuying: boolean, loyalty: number): HaggleSession {
  const startPercent = isBuying ? 100 : 40;
  
  return {
    rounds: [],
    currentRound: 0,
    maxRounds: 3,
    basePrice,
    currentPrice: calculateFinalPrice(basePrice, startPercent, isBuying),
    pricePercent: startPercent,
    isBuying,
    loyaltyBefore: loyalty,
    loyaltyAfter: loyalty,
    grinkSuggestionUsed: false,
    status: 'in_progress',
  };
}

export interface SellCategory {
  type: string;
  name: string;
  priceRange: [number, number];
  buyPercent: number;
}

export const SELL_CATEGORIES: SellCategory[] = [
  { type: 'raw_materials', name: 'Raw Materials', priceRange: [1, 5], buyPercent: 50 },
  { type: 'weapons_armor', name: 'Weapons & Armor', priceRange: [10, 150], buyPercent: 50 },
  { type: 'tools_goods', name: 'Tools & Trade Goods', priceRange: [50, 250], buyPercent: 50 },
  { type: 'consumables', name: 'Consumables', priceRange: [5, 50], buyPercent: 50 },
  { type: 'bulk_lot', name: 'Bulk Lot (10+)', priceRange: [10, 500], buyPercent: 45 },
];

export const SELL_LIMITS = {
  maxTransactionGp: 500,
  damagedMultiplier: 0.25,
  stolenDetectionDC: 15,
  magicItemsAllowed: false,
  cursedItemsAllowed: false,
};

export const APPRAISAL_COST = 5;
