export interface GameTime {
  gameHour: number;
  gameMinute: number;
  gameDayOfWeek: number;
  isNight: boolean;
  timeOfDay: 'dawn' | 'morning' | 'midday' | 'afternoon' | 'dusk' | 'evening' | 'night' | 'midnight';
  realTimestamp: number;
}

export const GAME_TIME_SCALE = 24;

export function getGameTimeFromReal(realTimestamp?: number): GameTime {
  const now = realTimestamp ?? Date.now();
  const realMinutesSinceMidnight = Math.floor((now % (60 * 60 * 1000)) / (60 * 1000));
  const realMinuteOfHour = Math.floor((now % (60 * 60 * 1000)) / (60 * 1000));
  const realSecondOfMinute = Math.floor((now % (60 * 1000)) / 1000);
  
  const totalGameMinutesFractional = (realMinuteOfHour * 60 + realSecondOfMinute) / 3600 * 24 * 60;
  
  const realHourOfDay = new Date(now).getHours();
  const totalGameMinutes = Math.floor(realHourOfDay * 24 * 60 + totalGameMinutesFractional);
  
  const gameHour = Math.floor(totalGameMinutes / 60) % 24;
  const gameMinute = Math.floor(totalGameMinutes % 60);
  
  const gameDayOfWeek = new Date(now).getDay();
  
  const isNight = gameHour >= 20 || gameHour < 6;
  
  let timeOfDay: GameTime['timeOfDay'];
  if (gameHour >= 5 && gameHour < 7) timeOfDay = 'dawn';
  else if (gameHour >= 7 && gameHour < 11) timeOfDay = 'morning';
  else if (gameHour >= 11 && gameHour < 14) timeOfDay = 'midday';
  else if (gameHour >= 14 && gameHour < 17) timeOfDay = 'afternoon';
  else if (gameHour >= 17 && gameHour < 19) timeOfDay = 'dusk';
  else if (gameHour >= 19 && gameHour < 22) timeOfDay = 'evening';
  else if (gameHour >= 22 || gameHour < 2) timeOfDay = 'night';
  else timeOfDay = 'midnight';
  
  return {
    gameHour,
    gameMinute,
    gameDayOfWeek,
    isNight,
    timeOfDay,
    realTimestamp: now
  };
}

export function formatGameTime(gameTime: GameTime): string {
  const hour = gameTime.gameHour.toString().padStart(2, '0');
  const minute = gameTime.gameMinute.toString().padStart(2, '0');
  return `${hour}:${minute}`;
}

export function getGameHoursSinceTimestamp(startTimestamp: number, endTimestamp?: number): number {
  const end = endTimestamp ?? Date.now();
  const realMillisecondsElapsed = end - startTimestamp;
  const realHoursElapsed = realMillisecondsElapsed / (1000 * 60 * 60);
  const gameHoursElapsed = realHoursElapsed * GAME_TIME_SCALE;
  return gameHoursElapsed;
}

export function realHoursToGameDays(realHours: number): number {
  return realHours;
}

export function gameDaysToRealHours(gameDays: number): number {
  return gameDays;
}

export function gameDaysToRealMilliseconds(gameDays: number): number {
  return gameDays * 60 * 60 * 1000;
}

export function getTimeRemaining(startTimestamp: number, gameDaysRequired: number): {
  gameHoursRemaining: number;
  gameMinutesRemaining: number;
  percentComplete: number;
  isComplete: boolean;
  realMillisecondsRemaining: number;
} {
  const totalGameHoursNeeded = gameDaysRequired * 24;
  const gameHoursElapsed = getGameHoursSinceTimestamp(startTimestamp);
  const gameHoursRemaining = Math.max(0, totalGameHoursNeeded - gameHoursElapsed);
  const percentComplete = Math.min(100, (gameHoursElapsed / totalGameHoursNeeded) * 100);
  
  const realHoursRemaining = gameHoursRemaining / GAME_TIME_SCALE;
  const realMillisecondsRemaining = realHoursRemaining * 60 * 60 * 1000;
  
  return {
    gameHoursRemaining: Math.floor(gameHoursRemaining),
    gameMinutesRemaining: Math.floor((gameHoursRemaining % 1) * 60),
    percentComplete,
    isComplete: gameHoursRemaining <= 0,
    realMillisecondsRemaining
  };
}

export function getTimeOfDayDescription(timeOfDay: GameTime['timeOfDay']): string {
  switch (timeOfDay) {
    case 'dawn': return 'The sun rises over the hills';
    case 'morning': return 'A bright morning greets you';
    case 'midday': return 'The sun is high overhead';
    case 'afternoon': return 'The afternoon warmth fills the air';
    case 'dusk': return 'The sun begins to set';
    case 'evening': return 'Twilight settles over the land';
    case 'night': return 'Stars twinkle in the night sky';
    case 'midnight': return 'Deep night blankets the world';
    default: return 'Time passes...';
  }
}

export const TIME_OF_DAY_ICONS: Record<GameTime['timeOfDay'], string> = {
  dawn: '🌅',
  morning: '☀️',
  midday: '🌞',
  afternoon: '🌤️',
  dusk: '🌇',
  evening: '🌆',
  night: '🌙',
  midnight: '🌑'
};
