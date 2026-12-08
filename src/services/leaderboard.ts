import { getBossConfig } from '../game/bosses';
import { getDailySchedule } from '../game/dailyScheduler';
import { isDevvitRuntime } from './devvitMode';
import {
  BOSS_TOTAL_HP,
  BossId,
  DailyScheduleInfo,
  GameMode,
  LeaderboardEntry,
  MAX_THEORETICAL_DPS,
  PLAYER_MAX_HP,
  PlayerProfileInfo,
  ShareResultPayload,
  ShareResultResponse,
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
  currentUserRank?: number | null;
  currentUserEntry?: LeaderboardEntry | null;
  totalPlayers?: number;
  totalSlays?: number;
  totalPlays?: number;
  source: 'local-mock' | 'devvit-redis';
}

export interface LeaderboardService {
  getProfile(bossId: BossId, dateKey?: string): Promise<PlayerProfileInfo>;
  getDaily(): Promise<DailyApiResponse>;
  getLeaderboard(query: LeaderboardQuery): Promise<LeaderboardApiResponse>;
  submitScore(payload: SubmitScorePayload): Promise<SubmitScoreResponse>;
  shareToComments(payload: ShareResultPayload): Promise<ShareResultResponse>;
}

/**
 * Builds a clean, spoiler-free Reddit markdown result card for clipboard copy or comment sharing.
 */
export function buildShareCardText(p: ShareResultPayload): string {
  const bossEmojis: Record<BossId, string> = { 0: '🏺', 1: '🦊', 2: '🔱', 3: '⚡' };
  const emoji = bossEmojis[p.bossId] ?? '🐉';
  const heartsLeft =
    p.hpRemaining !== undefined && Number.isFinite(p.hpRemaining)
      ? Math.max(0, Math.min(PLAYER_MAX_HP, Math.round(p.hpRemaining)))
      : Math.max(0, PLAYER_MAX_HP - Math.max(0, Math.round(p.hitsTaken)));
  const heartsBar = '❤️'.repeat(heartsLeft) + '🖤'.repeat(Math.max(0, PLAYER_MAX_HP - heartsLeft));
  const modeLabel = p.mode === 'boss_hunt' ? 'Boss Hunt' : 'Endless Fury';
  const outcomeLine =
    p.mode === 'boss_hunt'
      ? p.won && p.clearTimeSeconds !== undefined
        ? `⚔️ KNOCKOUT in ${p.clearTimeSeconds.toFixed(2)}s (${heartsBar})`
        : `💥 ${Math.round(p.damageDealt).toLocaleString()} DMG (${p.durationSeconds.toFixed(1)}s survived)`
      : `🔥 ${Math.round(p.damageDealt).toLocaleString()} DMG in Endless Fury (${p.durationSeconds.toFixed(1)}s)`;

  const rankPart = p.rank ? ` · 🏆 Rank #${p.rank}` : '';
  const streakPart = p.streak > 0 ? ` · 🔥 ${p.streak}-Day Streak` : '';

  return [
    `🐉 Daily Boss Blitz — ${p.dayName} (${p.dateKey})`,
    `${emoji} ${p.bossName} · ${modeLabel}`,
    outcomeLine,
    `🎯 Max Combo: ${p.maxCombo}${rankPart}${streakPart}`,
  ].join('\n');
}

/**
 * Server-parity anti-cheat validation checking score vs run duration * realistic max DPS
 * and full 2-phase 15,000 HP pool.
 */
export function validateScoreSubmission(payload: SubmitScorePayload): ValidationResult {
  const { damageDealt, durationSeconds, mode, won, clearTimeSeconds } = payload;

  if (
    !Number.isFinite(damageDealt) ||
    !Number.isFinite(durationSeconds) ||
    damageDealt < 0 ||
    durationSeconds <= 0
  ) {
    return {
      valid: false,
      reason: 'Invalid numeric telemetry values.',
      computedDps: 0,
      maxAllowedDps: MAX_THEORETICAL_DPS,
    };
  }

  const effectiveDuration = Math.max(1, durationSeconds);
  const computedDps = Number((damageDealt / effectiveDuration).toFixed(1));

  // Headroom (+600 dmg) for Super Blast + Overdrive/Spread weakpoint bursts
  const maxAllowedDamage = durationSeconds * MAX_THEORETICAL_DPS + 600;
  if (damageDealt > maxAllowedDamage) {
    return {
      valid: false,
      reason: `Damage (${damageDealt}) exceeds theoretical DPS ceiling (${Math.round(maxAllowedDamage)} max for ${durationSeconds.toFixed(1)}s).`,
      computedDps,
      maxAllowedDps: MAX_THEORETICAL_DPS,
    };
  }

  if (mode === 'boss_hunt' && won) {
    const minPlausibleClear = (BOSS_TOTAL_HP / MAX_THEORETICAL_DPS) * 0.85;
    const clearTime = clearTimeSeconds ?? durationSeconds;
    if (clearTime < minPlausibleClear) {
      return {
        valid: false,
        reason: `Clear time (${clearTime.toFixed(2)}s) is below plausible minimum (${minPlausibleClear.toFixed(1)}s).`,
        computedDps,
        maxAllowedDps: MAX_THEORETICAL_DPS,
      };
    }
    if (damageDealt < BOSS_TOTAL_HP * 0.9) {
      return {
        valid: false,
        reason: 'Reported damage does not match the 2-phase 15,000 HP boss pool.',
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

const STORAGE_KEY_PREFIX = 'dbb_lb_v2';
const LOCAL_PROFILE_KEY = 'dbb_local_profile_v2';

function sortEntries(entries: LeaderboardEntry[], mode: GameMode): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (mode === 'boss_hunt') {
      if (a.won !== b.won) return a.won ? -1 : 1;
      if (a.won && b.won) {
        return (a.clearTimeSeconds ?? 999) - (b.clearTimeSeconds ?? 999);
      }
      return b.score - a.score;
    }
    return b.score - a.score;
  });
}

function getPreviousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) - 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Local fallback used ONLY when running outside Reddit's Devvit runtime (e.g. local Vite preview).
 * Never injects fake bot entries.
 */
class LocalFallbackLeaderboardService implements LeaderboardService {
  private getBucketKey(dateKey: string, bossId: BossId, mode: GameMode): string {
    return `${STORAGE_KEY_PREFIX}:${dateKey}:${bossId}:${mode}`;
  }

  private readLocalProfile(): {
    lastPlayedDate: string;
    lastSlainDate: string;
    currentStreak: number;
    bestStreak: number;
    totalSlays: number;
  } {
    try {
      const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // Ignore storage errors
    }
    return { lastPlayedDate: '', lastSlainDate: '', currentStreak: 0, bestStreak: 0, totalSlays: 0 };
  }

  private writeLocalProfile(data: {
    lastPlayedDate: string;
    lastSlainDate: string;
    currentStreak: number;
    bestStreak: number;
    totalSlays: number;
  }): void {
    try {
      localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota errors
    }
  }

  private readBucket(dateKey: string, bossId: BossId, mode: GameMode): LeaderboardEntry[] {
    try {
      const raw = localStorage.getItem(this.getBucketKey(dateKey, bossId, mode));
      if (raw) {
        const parsed = JSON.parse(raw) as LeaderboardEntry[];
        if (Array.isArray(parsed)) return sortEntries(parsed, mode);
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  }

  private writeBucket(dateKey: string, bossId: BossId, mode: GameMode, entries: LeaderboardEntry[]): void {
    try {
      localStorage.setItem(this.getBucketKey(dateKey, bossId, mode), JSON.stringify(entries.slice(0, 50)));
    } catch {
      // Ignore quota errors
    }
  }

  public async getProfile(_bossId: BossId, dateKey?: string): Promise<PlayerProfileInfo> {
    const today = dateKey ?? getDailySchedule().dateKey;
    const p = this.readLocalProfile();
    const prev = getPreviousDateKey(today);
    const activeStreak = p.lastPlayedDate === today || p.lastPlayedDate === prev ? p.currentStreak : 0;
    return {
      username: null,
      displayName: 'Local Rider',
      authenticated: false,
      currentStreak: activeStreak,
      bestStreak: p.bestStreak,
      slainToday: p.lastSlainDate === today,
      totalSlays: p.totalSlays,
      communitySlaysToday: p.lastSlainDate === today ? 1 : 0,
      communityPlaysToday: p.lastPlayedDate === today ? 1 : 0,
      source: 'local-mock',
    };
  }

  public async getDaily(): Promise<DailyApiResponse> {
    const schedule = getDailySchedule();
    const boss = getBossConfig(schedule.todayBossId);
    return { schedule, bossName: boss.name, bossTitle: boss.title };
  }

  public async getLeaderboard(query: LeaderboardQuery): Promise<LeaderboardApiResponse> {
    const dateKey = query.dateKey ?? getDailySchedule().dateKey;
    const limit = query.limit ?? 15;
    const all = this.readBucket(dateKey, query.bossId, query.mode);
    return {
      mode: query.mode,
      bossId: query.bossId,
      dateKey,
      entries: all.slice(0, limit),
      totalPlayers: all.length,
      totalSlays: all.filter((e) => e.won).length,
      totalPlays: all.length,
      source: 'local-mock',
    };
  }

  public async submitScore(payload: SubmitScorePayload): Promise<SubmitScoreResponse> {
    const validation = validateScoreSubmission(payload);
    if (!validation.valid) {
      return { accepted: false, reason: validation.reason, rank: null, validation };
    }

    const cleanName = payload.username.trim()
      ? payload.username.trim().startsWith('u/')
        ? payload.username.trim()
        : `u/${payload.username.trim()}`
      : 'u/DragonRider';

    const entry: LeaderboardEntry = {
      id: `local-${Date.now()}`,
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

    const existing = this.readBucket(payload.dateKey, payload.bossId, payload.mode).filter(
      (e) => e.username.toLowerCase() !== cleanName.toLowerCase()
    );
    const merged = sortEntries([...existing, entry], payload.mode);
    this.writeBucket(payload.dateKey, payload.bossId, payload.mode, merged);
    const rank = merged.findIndex((e) => e.id === entry.id) + 1;

    // Update local streak
    const prof = this.readLocalProfile();
    const prev = getPreviousDateKey(payload.dateKey);
    const nextStreak =
      prof.lastPlayedDate === payload.dateKey
        ? Math.max(1, prof.currentStreak)
        : prof.lastPlayedDate === prev
          ? prof.currentStreak + 1
          : 1;
    const nextBest = Math.max(prof.bestStreak, nextStreak);
    const slainToday = prof.lastSlainDate === payload.dateKey || (payload.mode === 'boss_hunt' && payload.won);
    this.writeLocalProfile({
      lastPlayedDate: payload.dateKey,
      lastSlainDate: slainToday ? payload.dateKey : prof.lastSlainDate,
      currentStreak: nextStreak,
      bestStreak: nextBest,
      totalSlays: prof.totalSlays + (payload.mode === 'boss_hunt' && payload.won && prof.lastSlainDate !== payload.dateKey ? 1 : 0),
    });

    return {
      accepted: true,
      rank: rank > 0 ? rank : null,
      totalPlayers: merged.length,
      streak: nextStreak,
      bestStreak: nextBest,
      slainToday,
      entry,
      validation,
    };
  }

  public async shareToComments(): Promise<ShareResultResponse> {
    return {
      ok: false,
      error: 'Direct comment posting is available when playing inside Reddit — use Copy Result here!',
    };
  }
}

/**
 * Production Devvit Web API client backed by `@devvit/redis` & `@devvit/reddit` in `src/server/index.ts`.
 * Automatically falls back to LocalFallbackLeaderboardService only when running locally outside Devvit.
 */
export class DevvitApiLeaderboardService implements LeaderboardService {
  private readonly fallback = new LocalFallbackLeaderboardService();

  public async getProfile(bossId: BossId, dateKey?: string): Promise<PlayerProfileInfo> {
    const dk = dateKey ?? getDailySchedule().dateKey;
    try {
      const params = new URLSearchParams({ bossId: String(bossId), dateKey: dk });
      const res = await fetch(`/api/me?${params.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as PlayerProfileInfo;
    } catch {
      if (!isDevvitRuntime()) {
        return this.fallback.getProfile(bossId, dk);
      }
      return {
        username: null,
        displayName: 'Guest Rider',
        authenticated: false,
        currentStreak: 0,
        bestStreak: 0,
        slainToday: false,
        totalSlays: 0,
        communitySlaysToday: 0,
        communityPlaysToday: 0,
        source: 'devvit-redis',
      };
    }
  }

  public async getDaily(): Promise<DailyApiResponse> {
    const schedule = getDailySchedule();
    const boss = getBossConfig(schedule.todayBossId);
    return { schedule, bossName: boss.name, bossTitle: boss.title };
  }

  public async getLeaderboard(query: LeaderboardQuery): Promise<LeaderboardApiResponse> {
    const dateKey = query.dateKey ?? getDailySchedule().dateKey;
    try {
      const params = new URLSearchParams({
        mode: query.mode,
        bossId: String(query.bossId),
        dateKey,
        limit: String(query.limit ?? 15),
      });
      const res = await fetch(`/api/leaderboard?${params.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as LeaderboardApiResponse;
    } catch {
      if (!isDevvitRuntime()) {
        return this.fallback.getLeaderboard(query);
      }
      return {
        mode: query.mode,
        bossId: query.bossId,
        dateKey,
        entries: [],
        totalPlayers: 0,
        totalSlays: 0,
        totalPlays: 0,
        source: 'devvit-redis',
      };
    }
  }

  public async submitScore(payload: SubmitScorePayload): Promise<SubmitScoreResponse> {
    try {
      const res = await fetch('/api/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as SubmitScoreResponse;
    } catch {
      if (!isDevvitRuntime()) {
        return this.fallback.submitScore(payload);
      }
      return {
        accepted: false,
        reason: 'Could not reach Reddit leaderboard server. Try again shortly.',
        rank: null,
        validation: validateScoreSubmission(payload),
      };
    }
  }

  public async shareToComments(payload: ShareResultPayload): Promise<ShareResultResponse> {
    try {
      const res = await fetch('/api/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as ShareResultResponse;
    } catch {
      if (!isDevvitRuntime()) {
        return this.fallback.shareToComments();
      }
      return {
        ok: false,
        error: 'Could not reach Reddit to post comment — use Copy Card instead.',
      };
    }
  }
}

export const leaderboardService: LeaderboardService = new DevvitApiLeaderboardService();
