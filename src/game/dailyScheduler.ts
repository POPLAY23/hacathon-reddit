import { BossId, DailyScheduleInfo } from './types';

export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

const ALL_BOSS_IDS: readonly BossId[] = [0, 1, 2, 3, 4, 5, 6];

/**
 * Deterministic 32-bit FNV-1a string hash used to seed weekly PRNG.
 */
export function hashStringFnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Mulberry32 deterministic PRNG returning floats in [0, 1).
 */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Computes UTC ISO-8601 week string (e.g. "2026-W48"), UTC date key ("YYYY-MM-DD"),
 * and day index where 0 = Monday .. 6 = Sunday.
 */
export function getUtcIsoWeekInfo(date: Date = new Date()): {
  isoWeek: string;
  isoYear: number;
  weekNumber: number;
  dayIndex: number;
  dateKey: string;
} {
  const utcYear = date.getUTCFullYear();
  const utcMonth = date.getUTCMonth();
  const utcDay = date.getUTCDate();

  // ISO day index: Mon = 0 .. Sun = 6
  const dayIndex = (date.getUTCDay() + 6) % 7;

  // Move to nearest Thursday in UTC to determine ISO week-year & week number
  const thursday = new Date(Date.UTC(utcYear, utcMonth, utcDay + (3 - dayIndex)));
  const isoYear = thursday.getUTCFullYear();

  // ISO week 1 always contains January 4th
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4DayIndex = (jan4.getUTCDay() + 6) % 7;
  const week1Thursday = new Date(Date.UTC(isoYear, 0, 4 + (3 - jan4DayIndex)));

  const diffDays = Math.round((thursday.getTime() - week1Thursday.getTime()) / 86400000);
  const weekNumber = 1 + Math.floor(diffDays / 7);

  const isoWeek = `${isoYear}-W${String(weekNumber).padStart(2, '0')}`;
  const dateKey = `${utcYear}-${String(utcMonth + 1).padStart(2, '0')}-${String(utcDay).padStart(2, '0')}`;

  return { isoWeek, isoYear, weekNumber, dayIndex, dateKey };
}

/**
 * Deterministic Fisher-Yates shuffle of BossIds [0..6] seeded by the ISO week string.
 * Guarantees all 7 bosses appear exactly once per ISO week with zero repeats.
 */
export function getWeeklyBossOrder(isoWeek: string): BossId[] {
  const ids: BossId[] = [...ALL_BOSS_IDS];
  const seed = hashStringFnv1a(`daily-boss-blitz::${isoWeek}`);
  const rng = mulberry32(seed);

  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = ids[i];
    ids[i] = ids[j];
    ids[j] = tmp;
  }

  return ids;
}

/**
 * Milliseconds remaining until 00:00:00.000 UTC of the next day.
 */
export function getMsUntilNextUtcDay(date: Date = new Date()): number {
  const nextUtcMidnight = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );
  return Math.max(0, nextUtcMidnight - date.getTime());
}

/**
 * Formats milliseconds into HH:MM:SS countdown string.
 */
export function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

/**
 * Returns full daily schedule metadata for the current UTC date.
 */
export function getDailySchedule(date: Date = new Date()): DailyScheduleInfo {
  const { isoWeek, dayIndex, dateKey } = getUtcIsoWeekInfo(date);
  const weeklyOrder = getWeeklyBossOrder(isoWeek);
  const todayBossId = weeklyOrder[dayIndex];
  const msUntilNextUtcDay = getMsUntilNextUtcDay(date);

  return {
    isoWeek,
    dateKey,
    dayIndex,
    dayName: DAY_NAMES[dayIndex],
    weeklyOrder,
    todayBossId,
    msUntilNextUtcDay,
    countdownFormatted: formatCountdown(msUntilNextUtcDay),
  };
}
