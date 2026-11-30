import { getBossConfig } from '../game/bosses';
import { getDailySchedule, hashStringFnv1a, mulberry32 } from '../game/dailyScheduler';
import {
  BossId,
  DailyScheduleInfo,
  GameMode,
  LeaderboardEntry,
  MAX_THEORETICAL_DPS,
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
  mode: GameMode;
  bossId: BossId;
  dateKey?: string;
  limit?: number;
}

export interface LeaderboardApiResponse {
  mode: GameMode;
  bossId: BossId;
  dateKey: string;
  entries: LeaderboardEntry[];
  source: 'local-mock' | 'devvit-redis';
}

/**
 * Clean service contract matching a Devvit Express + Redis backend:
 *  - GET  /api/daily
 *  - GET  /api/leaderboard?mode=...&bossId=...&dateKey=...
 *  - POST /api/score
 */
export interface LeaderboardService {
  getDaily(): Promise<DailyApiResponse>;
  getLeaderboard(query: LeaderboardQuery): Promise<LeaderboardApiResponse>;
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
  { name: 'u/CupheadCactus', color: '#52a845' },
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
  private getBucketKey(dateKey: string, bossId: BossId, mode: GameMode): string {
    return `${STORAGE_KEY_PREFIX}:${dateKey}:${bossId}:${mode}`;
  }

  private readBucket(dateKey: string, bossId: BossId, mode: GameMode): LeaderboardEntry[] {
    const key = this.getBucketKey(dateKey, bossId, mode);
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

    const seeded = generateSeededEntries(mode, bossId, dateKey);
    this.writeBucket(dateKey, bossId, mode, seeded);
    return seeded;
  }

  private writeBucket(dateKey: string, bossId: BossId, mode: GameMode, entries: LeaderboardEntry[]): void {
    const key = this.getBucketKey(dateKey, bossId, mode);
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
    const dateKey = query.dateKey ?? getDailySchedule().dateKey;
    const limit = query.limit ?? 15;
    const entries = this.readBucket(dateKey, query.bossId, query.mode).slice(0, limit);
    return {
      mode: query.mode,
      bossId: query.bossId,
      dateKey,
      entries,
      source: 'local-mock',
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
      avatarColor: '#ff4500', // Reddit orange-red highlight for current user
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

    const existing = this.readBucket(payload.dateKey, payload.bossId, payload.mode);
    const updated = sortEntries([...existing, entry], payload.mode);
    this.writeBucket(payload.dateKey, payload.bossId, payload.mode, updated);

    const rank = updated.findIndex((e) => e.id === entry.id) + 1;
    return {
      accepted: true,
      rank: rank > 0 ? rank : null,
      entry,
      validation,
    };
  }
}

/**
 * Drop-in Devvit Web Express + Redis client ready for hackathon backend wiring.
 * Swap `leaderboardService` export below once your Devvit server endpoints are deployed.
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
      mode: query.mode,
      bossId: String(query.bossId),
      ...(query.dateKey ? { dateKey: query.dateKey } : {}),
      ...(query.limit ? { limit: String(query.limit) } : {}),
    });
    const res = await fetch(`${this.baseUrl}/api/leaderboard?${params.toString()}`);
    if (!res.ok) throw new Error(`GET /api/leaderboard failed (${res.status})`);
    return (await res.json()) as LeaderboardApiResponse;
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

export const leaderboardService: LeaderboardService = new LocalMockLeaderboardService();
