import { BossId, DailyScheduleInfo } from './types';

export const CYCLE_LENGTH = 5;
export const DAY_NAMES = ['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5'] as const;

const ALL_BOSS_IDS: readonly BossId[] = [0, 1, 2, 3];
const MS_PER_DAY = 86_400_000;
// Fixed UTC launch epoch (2026-12-08) and Dec 16, 2026 resume date for the 5-day cycle
const CYCLE_EPOCH_UTC_DAY = Math.floor(Date.UTC(2026, 11, 8) / MS_PER_DAY);
const CYCLE_RESUME_UTC_DAY = Math.floor(Date.UTC(2026, 11, 16) / MS_PER_DAY);

/**
 * Deterministic 32-bit FNV-1a string hash used to seed cycle PRNG.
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
 * Computes deterministic UTC 5-day cycle metadata:
 * - cycleNumber (1-based since 2026-01-01 UTC)
 * - cycleKey (e.g. "2026-C69")
 * - dayIndex: 0 = Day 1 .. 3 = Day 4 (rotated bosses), 4 = Day 5 (Player's Choice)
 * - dateKey: "YYYY-MM-DD"
 */
export function getUtcCycleInfo(date: Date = new Date()): {
  isoWeek: string;
  cycleNumber: number;
  cycleLabel: string;
  dayIndex: number;
  dateKey: string;
} {
  const utcYear = date.getUTCFullYear();
  const utcMonth = date.getUTCMonth();
  const utcDay = date.getUTCDate();

  const utcDayNumber = Math.floor(Date.UTC(utcYear, utcMonth, utcDay) / MS_PER_DAY);
  const isPausedBeforeDec16 = utcDayNumber < CYCLE_RESUME_UTC_DAY;
  const daysSinceBase = isPausedBeforeDec16
    ? utcDayNumber - CYCLE_EPOCH_UTC_DAY
    : utcDayNumber - CYCLE_RESUME_UTC_DAY;
  const cycleNumber = Math.floor(daysSinceBase / CYCLE_LENGTH) + 1;
  // Pause 5-day rotation until Dec 16, 2026 UTC: hold on Day 5 (Player's Choice)
  const dayIndex = isPausedBeforeDec16
    ? CYCLE_LENGTH - 1
    : ((daysSinceBase % CYCLE_LENGTH) + CYCLE_LENGTH) % CYCLE_LENGTH;

  const isoWeek = `${utcYear}-C${String(cycleNumber).padStart(2, '0')}`;
  const cycleLabel = isPausedBeforeDec16 ? 'Open Choice (Until Dec 16)' : `Cycle ${cycleNumber}`;
  const dateKey = `${utcYear}-${String(utcMonth + 1).padStart(2, '0')}-${String(utcDay).padStart(2, '0')}`;

  return { isoWeek, cycleNumber, cycleLabel, dayIndex, dateKey };
}

/**
 * Deterministic 5-day schedule seeded by the cycle key:
 * - Days 1-4 (indices 0..3): Fisher-Yates shuffle of BossIds [0, 1, 2, 3] with zero repeats.
 * - Day 5 (index 4): null (Player's Choice wildcard day!).
 */
export function getCycleBossOrder(cycleKey: string): (BossId | null)[] {
  const ids: BossId[] = [...ALL_BOSS_IDS];
  const seed = hashStringFnv1a(`daily-boss-blitz::5day::v1::${cycleKey}`);
  const rng = mulberry32(seed);

  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = ids[i];
    ids[i] = ids[j];
    ids[j] = tmp;
  }

  return [...ids, null];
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
 * Returns full daily schedule metadata for the current UTC date (5-day cycle).
 */
export function getDailySchedule(date: Date = new Date()): DailyScheduleInfo {
  const { isoWeek, cycleNumber, cycleLabel, dayIndex, dateKey } = getUtcCycleInfo(date);
  const cycleOrder = getCycleBossOrder(isoWeek);
  const isPlayerChoiceDay = dayIndex === CYCLE_LENGTH - 1;
  const todayBossId: BossId = (cycleOrder[dayIndex] ?? cycleOrder[0] ?? 0) as BossId;
  const msUntilNextUtcDay = getMsUntilNextUtcDay(date);

  return {
    isoWeek,
    cycleNumber,
    cycleLabel,
    dateKey,
    dayIndex,
    dayName: DAY_NAMES[dayIndex],
    isPlayerChoiceDay,
    cycleOrder,
    todayBossId,
    msUntilNextUtcDay,
    countdownFormatted: formatCountdown(msUntilNextUtcDay),
  };
}
