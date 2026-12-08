import { getDailySchedule } from '../game/dailyScheduler';
import {
  BossId,
  GameMode,
  LeaderboardEntry,
  LeaderboardScope,
  PlayerProfile,
  SubmitScorePayload,
  SubmitScoreResponse,
} from '../game/types';
import { validateScoreSubmission } from '../services/leaderboard';

/**
 * Minimal subset of Reddit Devvit's `RedisClient` (`context.redis` / `@devvit/web/server` `redis`).
 * Keeping this narrow lets the same database layer run on Devvit Redis and in unit tests.
 */
export interface DevvitRedisLike {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string): Promise<string>;
  hGet(key: string, field: string): Promise<string | undefined>;
  hSet(key: string, fieldValues: Record<string, string>): Promise<number>;
  zAdd(key: string, ...members: { member: string; score: number }[]): Promise<number>;
  zScore(key: string, member: string): Promise<number | undefined>;
  zRange(
    key: string,
    start: number,
    stop: number,
    options?: { by?: 'rank'; reverse?: boolean }
  ): Promise<{ member: string; score: number }[]>;
}

const PREFIX = 'dbb:v1';

export function normalizeUsername(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, '');
  if (!trimmed) return 'u/RedditorPilot';
  return trimmed.startsWith('u/') ? trimmed : `u/${trimmed}`;
}

export function getLeaderboardRedisKey(
  scope: LeaderboardScope,
  bossId: BossId,
  mode: GameMode,
  dateKey: string
): string {
  return scope === 'all_time'
    ? `${PREFIX}:lb:all:${bossId}:${mode}`
    : `${PREFIX}:lb:daily:${dateKey}:${bossId}:${mode}`;
}

function getEntryHashKey(lbKey: string): string {
  return `${lbKey}:meta`;
}

export function getProfileRedisKey(username: string): string {
  return `${PREFIX}:profile:${normalizeUsername(username).toLowerCase()}`;
}

/**
 * Maps a run into a single monotonic Redis ZSET score (higher is ALWAYS better):
 * - endless_fury: total damage dealt
 * - boss_hunt winner: 1_000_000_000 - round(clearTimeSeconds * 100) (faster time = higher score)
 * - boss_hunt non-winner: damage dealt (always ranked below winners)
 */
export function computeLeaderboardSortScore(payload: {
  mode: GameMode;
  won: boolean;
  damageDealt: number;
  clearTimeSeconds?: number;
  durationSeconds: number;
}): number {
  if (payload.mode === 'boss_hunt' && payload.won) {
    const clear = Math.max(0.01, payload.clearTimeSeconds ?? payload.durationSeconds);
    return Math.max(1, 1_000_000_000 - Math.round(clear * 100));
  }
  return Math.max(0, Math.round(payload.damageDealt));
}

export function createEmptyProfile(username: string): PlayerProfile {
  return {
    username: normalizeUsername(username),
    totalRuns: 0,
    totalWins: 0,
    totalDamage: 0,
    bossesBeaten: [],
    currentStreak: 0,
    bestStreak: 0,
    lastWinDateKey: null,
    bestEndlessDamage: 0,
    fastestClearSeconds: null,
    updatedAt: Date.now(),
  };
}

function isNextUtcDay(prevDateKey: string, nextDateKey: string): boolean {
  const prevMs = Date.parse(`${prevDateKey}T00:00:00Z`);
  const nextMs = Date.parse(`${nextDateKey}T00:00:00Z`);
  if (Number.isNaN(prevMs) || Number.isNaN(nextMs)) return false;
  return nextMs - prevMs === 86_400_000;
}

export function applyRunToProfile(profile: PlayerProfile, payload: SubmitScorePayload): PlayerProfile {
  const next: PlayerProfile = {
    ...profile,
    username: normalizeUsername(payload.username),
    totalRuns: profile.totalRuns + 1,
    totalDamage: profile.totalDamage + Math.max(0, Math.round(payload.damageDealt)),
    bossesBeaten: [...profile.bossesBeaten],
    updatedAt: Date.now(),
  };

  if (payload.mode === 'endless_fury') {
    next.bestEndlessDamage = Math.max(next.bestEndlessDamage, Math.round(payload.damageDealt));
  }

  if (payload.won) {
    next.totalWins += 1;
    if (!next.bossesBeaten.includes(payload.bossId)) {
      next.bossesBeaten.push(payload.bossId);
      next.bossesBeaten.sort((a, b) => a - b);
    }

    const clear = payload.clearTimeSeconds ?? payload.durationSeconds;
    if (payload.mode === 'boss_hunt' && (next.fastestClearSeconds === null || clear < next.fastestClearSeconds)) {
      next.fastestClearSeconds = Number(clear.toFixed(2));
    }

    if (profile.lastWinDateKey === null) {
      next.currentStreak = 1;
    } else if (profile.lastWinDateKey === payload.dateKey) {
      next.currentStreak = Math.max(1, profile.currentStreak);
    } else if (isNextUtcDay(profile.lastWinDateKey, payload.dateKey)) {
      next.currentStreak = profile.currentStreak + 1;
    } else {
      next.currentStreak = 1;
    }
    next.bestStreak = Math.max(profile.bestStreak, next.currentStreak);
    next.lastWinDateKey = payload.dateKey;
  }

  return next;
}

export async function getPlayerProfileFromRedis(
  redis: DevvitRedisLike,
  username: string
): Promise<PlayerProfile> {
  const cleanName = normalizeUsername(username);
  const raw = await redis.get(getProfileRedisKey(cleanName));
  if (!raw) return createEmptyProfile(cleanName);
  try {
    return JSON.parse(raw) as PlayerProfile;
  } catch {
    return createEmptyProfile(cleanName);
  }
}

export async function getLeaderboardFromRedis(
  redis: DevvitRedisLike,
  opts: {
    scope: LeaderboardScope;
    mode: GameMode;
    bossId: BossId;
    dateKey?: string;
    limit?: number;
    currentUsername?: string;
  }
): Promise<{ dateKey: string; entries: LeaderboardEntry[] }> {
  const dateKey = opts.dateKey ?? getDailySchedule().dateKey;
  const limit = Math.max(1, Math.min(50, opts.limit ?? 15));
  const lbKey = getLeaderboardRedisKey(opts.scope, opts.bossId, opts.mode, dateKey);
  const metaKey = getEntryHashKey(lbKey);
  const currentNorm = opts.currentUsername ? normalizeUsername(opts.currentUsername).toLowerCase() : null;

  const ranked = await redis.zRange(lbKey, 0, limit - 1, { by: 'rank', reverse: true });
  const entries: LeaderboardEntry[] = [];

  for (const row of ranked) {
    const rawMeta = await redis.hGet(metaKey, row.member);
    if (!rawMeta) continue;
    try {
      const parsed = JSON.parse(rawMeta) as LeaderboardEntry;
      entries.push({
        ...parsed,
        isCurrentUser: currentNorm ? parsed.username.toLowerCase() === currentNorm : false,
      });
    } catch {
      // Skip malformed entry
    }
  }

  return { dateKey, entries };
}

export async function recordRunToRedis(
  redis: DevvitRedisLike,
  payload: SubmitScorePayload
): Promise<SubmitScoreResponse> {
  const validation = validateScoreSubmission(payload);
  if (!validation.valid) {
    return {
      accepted: false,
      reason: validation.reason,
      rank: null,
      validation,
    };
  }

  const username = normalizeUsername(payload.username);
  const member = username.toLowerCase();
  const sortScore = computeLeaderboardSortScore(payload);

  const entry: LeaderboardEntry = {
    id: `${payload.dateKey}-${payload.bossId}-${payload.mode}-${member}`,
    username,
    avatarColor: '#ff4500',
    mode: payload.mode,
    bossId: payload.bossId,
    dateKey: payload.dateKey,
    score: Math.round(payload.damageDealt),
    clearTimeSeconds: payload.won ? payload.clearTimeSeconds : undefined,
    durationSeconds: payload.durationSeconds,
    won: payload.won,
    timestamp: Date.now(),
    isCurrentUser: true,
  };

  // Upsert personal best into BOTH daily and all-time leaderboards
  const scopes: readonly LeaderboardScope[] = ['daily', 'all_time'];
  for (const scope of scopes) {
    const lbKey = getLeaderboardRedisKey(scope, payload.bossId, payload.mode, payload.dateKey);
    const existingScore = await redis.zScore(lbKey, member);
    if (existingScore === undefined || sortScore > existingScore) {
      await redis.zAdd(lbKey, { member, score: sortScore });
      await redis.hSet(getEntryHashKey(lbKey), { [member]: JSON.stringify(entry) });
    }
  }

  // Update persistent player profile & stats
  const existingProfile = await getPlayerProfileFromRedis(redis, username);
  const updatedProfile = applyRunToProfile(existingProfile, payload);
  await redis.set(getProfileRedisKey(username), JSON.stringify(updatedProfile));

  // Compute daily rank (1-based)
  const dailyKey = getLeaderboardRedisKey('daily', payload.bossId, payload.mode, payload.dateKey);
  const topDaily = await redis.zRange(dailyKey, 0, 99, { by: 'rank', reverse: true });
  const idx = topDaily.findIndex((r) => r.member === member);

  return {
    accepted: true,
    rank: idx >= 0 ? idx + 1 : null,
    entry,
    profile: updatedProfile,
    validation,
  };
}
