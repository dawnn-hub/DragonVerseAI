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
  const hour24 = gameTime.gameHour;
  const hour12 = hour24 === 0 ? 12 : hour24 > 12 ? hour24 - 12 : hour24;
  const ampm = hour24 >= 12 ? 'PM' : 'AM';
  const minute = gameTime.gameMinute.toString().padStart(2, '0');
  return `${hour12}:${minute} ${ampm}`;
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
  gameDaysRemaining: number;
  gameHoursRemaining: number;
  gameMinutesRemaining: number;
  percentComplete: number;
  isComplete: boolean;
  realMinutesRemaining: number;
} {
  const now = Date.now();
  const realMillisecondsElapsed = now - startTimestamp;
  const realMinutesElapsed = realMillisecondsElapsed / (1000 * 60);
  
  const totalRealMinutesNeeded = gameDaysRequired * 60;
  const realMinutesRemaining = Math.max(0, totalRealMinutesNeeded - realMinutesElapsed);
  
  const percentComplete = Math.min(100, (realMinutesElapsed / totalRealMinutesNeeded) * 100);
  
  const gameDaysRemaining = realMinutesRemaining / 60;
  const fullGameDays = Math.floor(gameDaysRemaining);
  const remainingGameHours = (gameDaysRemaining - fullGameDays) * 24;
  const fullGameHours = Math.floor(remainingGameHours);
  const remainingGameMinutes = Math.floor((remainingGameHours - fullGameHours) * 60);
  
  return {
    gameDaysRemaining: fullGameDays,
    gameHoursRemaining: fullGameHours,
    gameMinutesRemaining: remainingGameMinutes,
    percentComplete,
    isComplete: realMinutesRemaining <= 0,
    realMinutesRemaining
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
