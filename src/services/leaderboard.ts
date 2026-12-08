import { getBossConfig } from '../game/bosses';
import { getDailySchedule, hashStringFnv1a, mulberry32 } from '../game/dailyScheduler';
import {
  BossId,
  DailyScheduleInfo,
  GameMode,
  LeaderboardEntry,
  LeaderboardScope,
  MAX_THEORETICAL_DPS,
  PlayerProfile,
  SubmitScorePayload,
  SubmitScoreResponse,
  ValidationResult,
} from '../game/types';

export interface DailyApiResponse {
  schedule: DailyScheduleInfo;
  bossName: string;
  bossTitle: string;
}

export interface LeaderboardQuery {
  scope?: LeaderboardScope;
  mode: GameMode;
  bossId: BossId;
  dateKey?: string;
  limit?: number;
  username?: string;
}

export interface LeaderboardApiResponse {
  scope: LeaderboardScope;
  mode: GameMode;
  bossId: BossId;
  dateKey: string;
  entries: LeaderboardEntry[];
  source: 'local-mock' | 'devvit-redis';
}

/**
 * Clean service contract matching our Devvit Redis backend (`src/server/apiHandler.ts`):
 *  - GET  /api/daily
 *  - GET  /api/leaderboard?scope=daily|all_time&mode=...&bossId=...&dateKey=...
 *  - GET  /api/profile?username=...
 *  - POST /api/score
 */
export interface LeaderboardService {
  getDaily(): Promise<DailyApiResponse>;
  getLeaderboard(query: LeaderboardQuery): Promise<LeaderboardApiResponse>;
  getProfile(username: string): Promise<PlayerProfile>;
  submitScore(payload: SubmitScorePayload): Promise<SubmitScoreResponse>;
}

/**
 * Basic server-parity anti-cheat validation checking score vs run duration * max theoretical DPS.
 */
export function validateScoreSubmission(payload: SubmitScorePayload): ValidationResult {
  const { damageDealt, durationSeconds, mode, bossId, won, clearTimeSeconds } = payload;

  if (!Number.isFinite(damageDealt) || !Number.isFinite(durationSeconds) || damageDealt < 0 || durationSeconds <= 0) {
    return {
      valid: false,
      reason: 'Invalid numeric telemetry values.',
      computedDps: 0,
      maxAllowedDps: MAX_THEORETICAL_DPS,
    };
  }

  const effectiveDuration = Math.max(1, durationSeconds);
  const computedDps = Number((damageDealt / effectiveDuration).toFixed(1));

  // Allow burst headroom (420 dmg) for a single Super Blast landing on short runs
  const maxAllowedDamage = durationSeconds * MAX_THEORETICAL_DPS + 420;
  if (damageDealt > maxAllowedDamage) {
    return {
      valid: false,
      reason: `Damage (${damageDealt}) exceeds theoretical DPS ceiling (${Math.round(maxAllowedDamage)} max for ${durationSeconds.toFixed(1)}s).`,
      computedDps,
      maxAllowedDps: MAX_THEORETICAL_DPS,
    };
  }

  if (mode === 'boss_hunt' && won) {
    const boss = getBossConfig(bossId);
    const minPlausibleClear = (boss.hp / MAX_THEORETICAL_DPS) * 0.7;
    const clearTime = clearTimeSeconds ?? durationSeconds;
    if (clearTime < minPlausibleClear) {
      return {
        valid: false,
        reason: `Clear time (${clearTime.toFixed(2)}s) is below plausible minimum (${minPlausibleClear.toFixed(1)}s).`,
        computedDps,
        maxAllowedDps: MAX_THEORETICAL_DPS,
      };
    }
    if (damageDealt < boss.hp * 0.85) {
      return {
        valid: false,
        reason: 'Reported damage does not match boss HP pool for a victory.',
        computedDps,
        maxAllowedDps: MAX_THEORETICAL_DPS,
      };
    }
  }

  return {
    valid: true,
    computedDps,
    maxAllowedDps: MAX_THEORETICAL_DPS,
  };
}

const STORAGE_KEY_PREFIX = 'dbb_leaderboard_v1';

const MOCK_REDDITORS: readonly { name: string; color: string }[] = [
  { name: 'u/InkwellAce', color: '#f5b038' },
  { name: 'u/SaguaroAce', color: '#52a845' },
  { name: 'u/BiplaneBandit', color: '#e0483e' },
  { name: 'u/SandstormDodger', color: '#2ff5e1' },
  { name: 'u/RubberHosePilot', color: '#a55ee0' },
  { name: 'u/BrassGoggles30s', color: '#ff7040' },
  { name: 'u/SnooSkyCaptain', color: '#5c78ff' },
  { name: 'u/PixelPharaoh', color: '#e8b948' },
];

function sortEntries(entries: LeaderboardEntry[], mode: GameMode): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (mode === 'boss_hunt') {
      // Winners ranked first by fastest clear time, then non-winners by highest damage
      if (a.won !== b.won) return a.won ? -1 : 1;
      if (a.won && b.won) {
        return (a.clearTimeSeconds ?? 999) - (b.clearTimeSeconds ?? 999);
      }
      return b.score - a.score;
    }
    // Endless Fury ranked by highest total damage dealt
    return b.score - a.score;
  });
}

function generateSeededEntries(mode: GameMode, bossId: BossId, dateKey: string): LeaderboardEntry[] {
  const seed = hashStringFnv1a(`seed::${dateKey}::${bossId}::${mode}`);
  const rng = mulberry32(seed);
  const boss = getBossConfig(bossId);

  const entries: LeaderboardEntry[] = MOCK_REDDITORS.slice(0, 7).map((redditor, idx) => {
    if (mode === 'boss_hunt') {
      const clearTime = Number((22.4 + idx * 3.1 + rng() * 3.8).toFixed(2));
      return {
        id: `seed-${dateKey}-${bossId}-${mode}-${idx}`,
        username: redditor.name,
        avatarColor: redditor.color,
        mode,
        bossId,
        dateKey,
        score: boss.hp,
        clearTimeSeconds: clearTime,
        durationSeconds: clearTime,
        won: true,
        timestamp: Date.now() - (idx + 1) * 900_000,
      };
    } else {
      const duration = Number((28 + (7 - idx) * 7.5 + rng() * 6).toFixed(1));
      const dps = 125 + (7 - idx) * 14 + rng() * 25;
      const damage = Math.round(duration * dps);
      return {
        id: `seed-${dateKey}-${bossId}-${mode}-${idx}`,
        username: redditor.name,
        avatarColor: redditor.color,
        mode,
        bossId,
        dateKey,
        score: damage,
        durationSeconds: duration,
        won: false,
        timestamp: Date.now() - (idx + 1) * 750_000,
      };
    }
  });

  return sortEntries(entries, mode);
}

/**
 * LocalStorage-backed mock implementation with identical data structures and
 * validation semantics to a Devvit Express + Redis service.
 */
export class LocalMockLeaderboardService implements LeaderboardService {
  private getBucketKey(scope: LeaderboardScope, dateKey: string, bossId: BossId, mode: GameMode): string {
    return scope === 'all_time'
      ? `${STORAGE_KEY_PREFIX}:all:${bossId}:${mode}`
      : `${STORAGE_KEY_PREFIX}:${dateKey}:${bossId}:${mode}`;
  }

  private getProfileKey(username: string): string {
    const clean = username.trim().startsWith('u/') ? username.trim() : `u/${username.trim() || 'RedditorPilot'}`;
    return `${STORAGE_KEY_PREFIX}:profile:${clean.toLowerCase()}`;
  }

  private readBucket(scope: LeaderboardScope, dateKey: string, bossId: BossId, mode: GameMode): LeaderboardEntry[] {
    const key = this.getBucketKey(scope, dateKey, bossId, mode);
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as LeaderboardEntry[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return sortEntries(parsed, mode);
        }
      }
    } catch {
      // Fall through to deterministic seed
    }

    const seeded = generateSeededEntries(mode, bossId, scope === 'all_time' ? 'all-time' : dateKey);
    this.writeBucket(scope, dateKey, bossId, mode, seeded);
    return seeded;
  }

  private writeBucket(
    scope: LeaderboardScope,
    dateKey: string,
    bossId: BossId,
    mode: GameMode,
    entries: LeaderboardEntry[]
  ): void {
    const key = this.getBucketKey(scope, dateKey, bossId, mode);
    try {
      localStorage.setItem(key, JSON.stringify(entries.slice(0, 50)));
    } catch {
      // Ignore quota errors
    }
  }

  public async getDaily(): Promise<DailyApiResponse> {
    const schedule = getDailySchedule();
    const boss = getBossConfig(schedule.todayBossId);
    return {
      schedule,
      bossName: boss.name,
      bossTitle: boss.title,
    };
  }

  public async getLeaderboard(query: LeaderboardQuery): Promise<LeaderboardApiResponse> {
    const scope: LeaderboardScope = query.scope ?? 'daily';
    const dateKey = query.dateKey ?? getDailySchedule().dateKey;
    const limit = query.limit ?? 15;
    const entries = this.readBucket(scope, dateKey, query.bossId, query.mode).slice(0, limit);
    return {
      scope,
      mode: query.mode,
      bossId: query.bossId,
      dateKey,
      entries,
      source: 'local-mock',
    };
  }

  public async getProfile(username: string): Promise<PlayerProfile> {
    const clean = username.trim().startsWith('u/') ? username.trim() : `u/${username.trim() || 'RedditorPilot'}`;
    try {
      const raw = localStorage.getItem(this.getProfileKey(clean));
      if (raw) return JSON.parse(raw) as PlayerProfile;
    } catch {
      // Ignore storage errors
    }
    return {
      username: clean,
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

  public async submitScore(payload: SubmitScorePayload): Promise<SubmitScoreResponse> {
    const validation = validateScoreSubmission(payload);
    if (!validation.valid) {
      return {
        accepted: false,
        reason: validation.reason,
        rank: null,
        validation,
      };
    }

    const cleanName = payload.username.trim().startsWith('u/')
      ? payload.username.trim()
      : `u/${payload.username.trim() || 'RedditorPilot'}`;

    const entry: LeaderboardEntry = {
      id: `user-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      username: cleanName,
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

    const existingDaily = this.readBucket('daily', payload.dateKey, payload.bossId, payload.mode);
    const updatedDaily = sortEntries([...existingDaily, entry], payload.mode);
    this.writeBucket('daily', payload.dateKey, payload.bossId, payload.mode, updatedDaily);

    const existingAll = this.readBucket('all_time', payload.dateKey, payload.bossId, payload.mode);
    const updatedAll = sortEntries([...existingAll, entry], payload.mode);
    this.writeBucket('all_time', payload.dateKey, payload.bossId, payload.mode, updatedAll);

    // Update local player profile parity with Devvit Redis
    const prev = await this.getProfile(cleanName);
    const bossesBeaten = payload.won && !prev.bossesBeaten.includes(payload.bossId)
      ? [...prev.bossesBeaten, payload.bossId].sort((a, b) => a - b)
      : prev.bossesBeaten;
    const clear = payload.clearTimeSeconds ?? payload.durationSeconds;
    const prevMs = prev.lastWinDateKey ? Date.parse(`${prev.lastWinDateKey}T00:00:00Z`) : NaN;
    const nextMs = Date.parse(`${payload.dateKey}T00:00:00Z`);
    const currentStreak = payload.won
      ? prev.lastWinDateKey === payload.dateKey
        ? Math.max(1, prev.currentStreak)
        : nextMs - prevMs === 86_400_000
          ? prev.currentStreak + 1
          : 1
      : prev.currentStreak;
    const profile: PlayerProfile = {
      username: cleanName,
      totalRuns: prev.totalRuns + 1,
      totalWins: prev.totalWins + (payload.won ? 1 : 0),
      totalDamage: prev.totalDamage + Math.round(payload.damageDealt),
      bossesBeaten,
      currentStreak,
      bestStreak: Math.max(prev.bestStreak, currentStreak),
      lastWinDateKey: payload.won ? payload.dateKey : prev.lastWinDateKey,
      bestEndlessDamage:
        payload.mode === 'endless_fury'
          ? Math.max(prev.bestEndlessDamage, Math.round(payload.damageDealt))
          : prev.bestEndlessDamage,
      fastestClearSeconds:
        payload.won && payload.mode === 'boss_hunt'
          ? prev.fastestClearSeconds === null
            ? Number(clear.toFixed(2))
            : Math.min(prev.fastestClearSeconds, Number(clear.toFixed(2)))
          : prev.fastestClearSeconds,
      updatedAt: Date.now(),
    };
    try {
      localStorage.setItem(this.getProfileKey(cleanName), JSON.stringify(profile));
    } catch {
      // Ignore quota errors
    }

    const rank = updatedDaily.findIndex((e) => e.id === entry.id) + 1;
    return {
      accepted: true,
      rank: rank > 0 ? rank : null,
      entry,
      profile,
      validation,
    };
  }
}

/**
 * Devvit Web Redis API client talking to `/api/*` (`src/server/apiHandler.ts`).
 */
export class DevvitApiLeaderboardService implements LeaderboardService {
  constructor(private readonly baseUrl = '') {}

  public async getDaily(): Promise<DailyApiResponse> {
    const res = await fetch(`${this.baseUrl}/api/daily`);
    if (!res.ok) throw new Error(`GET /api/daily failed (${res.status})`);
    return (await res.json()) as DailyApiResponse;
  }

  public async getLeaderboard(query: LeaderboardQuery): Promise<LeaderboardApiResponse> {
    const params = new URLSearchParams({
      scope: query.scope ?? 'daily',
      mode: query.mode,
      bossId: String(query.bossId),
      ...(query.dateKey ? { dateKey: query.dateKey } : {}),
      ...(query.limit ? { limit: String(query.limit) } : {}),
      ...(query.username ? { username: query.username } : {}),
    });
    const res = await fetch(`${this.baseUrl}/api/leaderboard?${params.toString()}`);
    if (!res.ok) throw new Error(`GET /api/leaderboard failed (${res.status})`);
    return (await res.json()) as LeaderboardApiResponse;
  }

  public async getProfile(username: string): Promise<PlayerProfile> {
    const params = new URLSearchParams({ username });
    const res = await fetch(`${this.baseUrl}/api/profile?${params.toString()}`);
    if (!res.ok) throw new Error(`GET /api/profile failed (${res.status})`);
    const data = (await res.json()) as { profile: PlayerProfile };
    return data.profile;
  }

  public async submitScore(payload: SubmitScorePayload): Promise<SubmitScoreResponse> {
    const res = await fetch(`${this.baseUrl}/api/score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`POST /api/score failed (${res.status})`);
    return (await res.json()) as SubmitScoreResponse;
  }
}

/**
 * Uses Devvit Redis `/api/*` when running inside Reddit Devvit, and falls back
 * transparently to LocalMockLeaderboardService during local Vite dev.
 */
class HybridLeaderboardService implements LeaderboardService {
  private readonly remote = new DevvitApiLeaderboardService();
  private readonly local = new LocalMockLeaderboardService();
  private remoteUnavailable = false;

  private async tryRemote<T>(fn: () => Promise<T>, fallback: () => Promise<T>): Promise<T> {
    if (this.remoteUnavailable) return fallback();
    try {
      return await fn();
    } catch {
      this.remoteUnavailable = true;
      return fallback();
    }
  }

  public getDaily(): Promise<DailyApiResponse> {
    return this.tryRemote(() => this.remote.getDaily(), () => this.local.getDaily());
  }

  public getLeaderboard(query: LeaderboardQuery): Promise<LeaderboardApiResponse> {
    return this.tryRemote(() => this.remote.getLeaderboard(query), () => this.local.getLeaderboard(query));
  }

  public getProfile(username: string): Promise<PlayerProfile> {
    return this.tryRemote(() => this.remote.getProfile(username), () => this.local.getProfile(username));
  }

  public submitScore(payload: SubmitScorePayload): Promise<SubmitScoreResponse> {
    return this.tryRemote(() => this.remote.submitScore(payload), () => this.local.submitScore(payload));
  }
}

export const leaderboardService: LeaderboardService = new HybridLeaderboardService();
