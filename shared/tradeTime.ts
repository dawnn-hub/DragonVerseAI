export interface GameTimeState {
  currentHour: number;
  currentDay: number;
  weather: WeatherType;
  moonPhase: MoonPhase;
  activeEvents: DailyEvent[];
  lastEventRoll: number;
}

export type WeatherType = 'clear' | 'rainy' | 'foggy' | 'windy' | 'stormy';
export type MoonPhase = 'new' | 'waxing' | 'full' | 'waning';

export interface DailyEvent {
  type: DailyEventType;
  name: string;
  description: string;
  effects: EventEffect[];
  durationDays: number;
  affectedRegions: string[];
  questTriggered?: string;
}

export type DailyEventType = 
  | 'berry_blight'
  | 'bunny_stampede'
  | 'fey_mist'
  | 'normal_day'
  | 'resource_surge'
  | 'intruder_alert'
  | 'epic_find';

export interface EventEffect {
  type: 'spawn_modifier' | 'dc_modifier' | 'yield_modifier' | 'rarity_boost' | 'spawn_guards';
  target: 'plant' | 'animal' | 'mineral' | 'all';
  value: number;
  regionSlug?: string;
}

export const DAILY_EVENT_TABLE: Array<{ roll: [number, number]; event: DailyEventType; chance: number }> = [
  { roll: [1, 2], event: 'berry_blight', chance: 10 },
  { roll: [3, 5], event: 'bunny_stampede', chance: 15 },
  { roll: [6, 8], event: 'fey_mist', chance: 15 },
  { roll: [9, 12], event: 'normal_day', chance: 20 },
  { roll: [13, 15], event: 'resource_surge', chance: 15 },
  { roll: [16, 18], event: 'intruder_alert', chance: 15 },
  { roll: [19, 20], event: 'epic_find', chance: 10 },
];

export const DAILY_EVENT_DEFINITIONS: Record<DailyEventType, Omit<DailyEvent, 'affectedRegions' | 'durationDays'>> = {
  berry_blight: {
    type: 'berry_blight',
    name: 'Berry Blight',
    description: 'A mysterious fungal infection has spread across the berry bushes! Plant-based nodes wither and yields drop significantly.',
    effects: [
      { type: 'spawn_modifier', target: 'plant', value: 0.5 },
      { type: 'yield_modifier', target: 'plant', value: 0.5 },
    ],
    questTriggered: 'blight-buster',
  },
  bunny_stampede: {
    type: 'bunny_stampede',
    name: 'Bunny Stampede',
    description: 'A massive stampede of bunnies rushes through the zone! Animal materials are plentiful but harder to gather due to the chaos.',
    effects: [
      { type: 'spawn_modifier', target: 'animal', value: 2.0 },
      { type: 'dc_modifier', target: 'animal', value: 5 },
    ],
  },
  fey_mist: {
    type: 'fey_mist',
    name: 'Fey Mist',
    description: 'A shimmering mist rolls in from the Feywild! Rare magical variants of materials begin to appear.',
    effects: [
      { type: 'rarity_boost', target: 'all', value: 20 },
    ],
  },
  normal_day: {
    type: 'normal_day',
    name: 'Peaceful Day',
    description: 'A calm day in Bunny Berry Hills. Standard gathering conditions apply.',
    effects: [],
  },
  resource_surge: {
    type: 'resource_surge',
    name: 'Resource Surge',
    description: 'The land seems especially bountiful today! Extra nodes spawn across a random region.',
    effects: [
      { type: 'spawn_modifier', target: 'all', value: 1.5 },
    ],
  },
  intruder_alert: {
    type: 'intruder_alert',
    name: 'Intruder Alert',
    description: 'Kobolds and goblins have been spotted near resource nodes! Some nodes are now guarded by hostile creatures.',
    effects: [
      { type: 'spawn_guards', target: 'all', value: 0.3 },
    ],
  },
  epic_find: {
    type: 'epic_find',
    name: 'Epic Discovery',
    description: 'Rumor spreads of an incredible discovery! A unique epic material node has appeared somewhere in the zone.',
    effects: [
      { type: 'rarity_boost', target: 'all', value: 50 },
    ],
  },
};

export const WEATHER_EFFECTS: Record<WeatherType, EventEffect[]> = {
  clear: [],
  rainy: [
    { type: 'yield_modifier', target: 'plant', value: 1.5 },
  ],
  foggy: [
    { type: 'dc_modifier', target: 'all', value: 2 },
    { type: 'rarity_boost', target: 'all', value: 10 },
  ],
  windy: [
    { type: 'spawn_modifier', target: 'plant', value: 1.25 },
  ],
  stormy: [
    { type: 'dc_modifier', target: 'all', value: 3 },
    { type: 'yield_modifier', target: 'mineral', value: 1.25 },
  ],
};

export const MOON_PHASE_EFFECTS: Record<MoonPhase, EventEffect[]> = {
  new: [],
  waxing: [
    { type: 'rarity_boost', target: 'plant', value: 5 },
  ],
  full: [
    { type: 'rarity_boost', target: 'animal', value: 25 },
    { type: 'spawn_modifier', target: 'animal', value: 1.25 },
  ],
  waning: [
    { type: 'yield_modifier', target: 'mineral', value: 1.1 },
  ],
};

export function rollDailyEvent(): DailyEventType {
  const roll = Math.floor(Math.random() * 20) + 1;
  for (const entry of DAILY_EVENT_TABLE) {
    if (roll >= entry.roll[0] && roll <= entry.roll[1]) {
      return entry.event;
    }
  }
  return 'normal_day';
}

export function rollWeather(): WeatherType {
  const roll = Math.random() * 100;
  if (roll < 50) return 'clear';
  if (roll < 70) return 'rainy';
  if (roll < 85) return 'foggy';
  if (roll < 95) return 'windy';
  return 'stormy';
}

export function getMoonPhase(day: number): MoonPhase {
  const phase = day % 28;
  if (phase < 7) return 'new';
  if (phase < 14) return 'waxing';
  if (phase < 21) return 'full';
  return 'waning';
}

export function advanceTime(state: GameTimeState, hours: number = 1): GameTimeState {
  let newHour = state.currentHour + hours;
  let newDay = state.currentDay;
  
  while (newHour >= 24) {
    newHour -= 24;
    newDay++;
  }
  
  const isDayChange = newDay > state.currentDay;
  
  return {
    ...state,
    currentHour: newHour,
    currentDay: newDay,
    weather: isDayChange ? rollWeather() : state.weather,
    moonPhase: getMoonPhase(newDay),
    activeEvents: isDayChange ? [] : state.activeEvents,
    lastEventRoll: isDayChange ? 0 : state.lastEventRoll,
  };
}

export function createInitialTimeState(): GameTimeState {
  return {
    currentHour: 8,
    currentDay: 1,
    weather: 'clear',
    moonPhase: 'new',
    activeEvents: [],
    lastEventRoll: 0,
  };
}
