import type { IncomingMessage, ServerResponse } from 'node:http';
import { context, createServer, getServerPort } from '@devvit/server';
import { reddit } from '@devvit/reddit';
import { redis } from '@devvit/redis';
import { getDailySchedule, hashStringFnv1a } from '../game/dailyScheduler';
import {
  BOSS_TOTAL_HP,
  BossId,
  GameMode,
  LeaderboardEntry,
  MAX_THEORETICAL_DPS,
  PLAYER_MAX_HP,
  ShareResultPayload,
  SubmitScorePayload,
  ValidationResult,
} from '../game/types';

const AVATAR_PALETTE = [
  '#f5b038',
  '#e0483e',
  '#2de3d8',
  '#f06ec4',
  '#52a845',
  '#3ecbff',
  '#ff7040',
  '#a55ee0',
];

const BOSS_EMOJIS: Record<BossId, string> = {
  0: '🏺',
  1: '🦊',
  2: '🔱',
  3: '⚡',
};

function sendJson(res: ServerResponse, statusCode: number, body: Record<string, unknown>): void {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

async function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    totalBytes += buf.length;
    if (totalBytes > 64 * 1024) {
      throw new Error('Request payload too large');
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {} as T;
  return JSON.parse(raw) as T;
}

function getAvatarColor(username: string): string {
  const h = hashStringFnv1a(username.toLowerCase());
  return AVATAR_PALETTE[h % AVATAR_PALETTE.length];
}

function normalizeBossId(raw: unknown): BossId {
  const n = Number(raw);
  if (n === 0 || n === 1 || n === 2 || n === 3) return n;
  return 0;
}

function normalizeMode(raw: unknown): GameMode {
  return raw === 'endless_fury' ? 'endless_fury' : 'boss_hunt';
}

function getPreviousUtcDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) - 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function validateScoreServerSide(payload: SubmitScorePayload): ValidationResult {
  const { damageDealt, durationSeconds, mode, won, clearTimeSeconds } = payload;
  if (
    !Number.isFinite(damageDealt) ||
    !Number.isFinite(durationSeconds) ||
    damageDealt < 0 ||
    durationSeconds <= 0
  ) {
    return {
      valid: false,
      reason: 'Invalid numeric run telemetry.',
      computedDps: 0,
      maxAllowedDps: MAX_THEORETICAL_DPS,
    };
  }

  const effectiveDuration = Math.max(1, durationSeconds);
  const computedDps = Number((damageDealt / effectiveDuration).toFixed(1));
  const maxAllowedDamage = durationSeconds * MAX_THEORETICAL_DPS + 600;

  if (damageDealt > maxAllowedDamage) {
    return {
      valid: false,
      reason: `Damage (${damageDealt}) exceeds maximum plausible DPS ceiling.`,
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

/**
 * Composite numeric rank score for Redis ZSET (higher = better):
 * - boss_hunt victory: 10,000,000 - round(clearTimeSeconds * 100) so fastest clear is #1
 * - boss_hunt defeat:  damageDealt (always < 1,000,000 so all winners rank above non-winners)
 * - endless_fury:      damageDealt
 */
function computeCompositeScore(mode: GameMode, won: boolean, damageDealt: number, clearTimeSeconds?: number): number {
  if (mode === 'boss_hunt' && won) {
    const t = Math.max(1, clearTimeSeconds ?? 999);
    return Math.max(1_000_000, Math.round(10_000_000 - t * 100));
  }
  return Math.max(0, Math.min(999_999, Math.round(damageDealt)));
}

function getSubredditScope(): string {
  return (context.subredditName || 'global').toLowerCase();
}

function getLbKey(dateKey: string, bossId: BossId, mode: GameMode): string {
  return `dbb:v2:${getSubredditScope()}:lb:${dateKey}:${bossId}:${mode}`;
}

function getMetaKey(dateKey: string, bossId: BossId, mode: GameMode): string {
  return `dbb:v2:${getSubredditScope()}:meta:${dateKey}:${bossId}:${mode}`;
}

function getStatsKey(dateKey: string, bossId: BossId): string {
  return `dbb:v2:${getSubredditScope()}:stats:${dateKey}:${bossId}`;
}

function getUserProfileKey(username: string): string {
  return `dbb:v2:${getSubredditScope()}:user:${username.toLowerCase()}`;
}

async function getCachedSnoovatar(username: string): Promise<string | undefined> {
  const cacheKey = `dbb:v2:snoovatar:${username.toLowerCase()}`;
  try {
    const cached = await redis.get(cacheKey);
    if (cached) return cached === 'NONE' ? undefined : cached;
    const url = await reddit.getSnoovatarUrl(username);
    await redis.set(cacheKey, url || 'NONE', { expiration: new Date(Date.now() + 86_400_000) });
    return url;
  } catch {
    return undefined;
  }
}

async function getCommunityStats(dateKey: string, bossId: BossId): Promise<{ totalPlays: number; totalSlays: number }> {
  try {
    const stats = await redis.hGetAll(getStatsKey(dateKey, bossId));
    return {
      totalPlays: Number(stats.totalPlays || 0),
      totalSlays: Number(stats.totalSlays || 0),
    };
  } catch {
    return { totalPlays: 0, totalSlays: 0 };
  }
}

async function createGamePost() {
  const { subredditName } = context;
  if (!subredditName) {
    throw new Error('subredditName is required in Devvit context');
  }

  return reddit.submitCustomPost({
    subredditName,
    title: 'Daily Boss Blitz — Can You Defeat Today\'s Mythological Boss?',
    entry: 'default',
  });
}

function formatShareMarkdown(p: ShareResultPayload, username: string): string {
  const emoji = BOSS_EMOJIS[normalizeBossId(p.bossId)] ?? '🐉';
  const heartsLeft = Math.max(0, PLAYER_MAX_HP - Math.max(0, Math.round(p.hitsTaken)));
  const heartsBar = '❤️'.repeat(heartsLeft) + '🖤'.repeat(Math.max(0, PLAYER_MAX_HP - heartsLeft));
  const modeLabel = p.mode === 'boss_hunt' ? 'Boss Hunt' : 'Endless Fury';
  const outcomeLine =
    p.mode === 'boss_hunt'
      ? p.won && p.clearTimeSeconds !== undefined
        ? `⚔️ **KNOCKOUT in ${p.clearTimeSeconds.toFixed(2)}s** (${heartsBar})`
        : `💥 **${Math.round(p.damageDealt).toLocaleString()} DMG** dealt (${p.durationSeconds.toFixed(1)}s survived)`
      : `🔥 **${Math.round(p.damageDealt).toLocaleString()} DMG** in Endless Fury (${p.durationSeconds.toFixed(1)}s)`;

  const rankPart = p.rank ? ` · 🏆 Rank #${p.rank}` : '';
  const streakPart = p.streak > 0 ? ` · 🔥 ${p.streak}-Day Streak` : '';

  return [
    `**🐉 Daily Boss Blitz** — ${p.dayName} (${p.dateKey})`,
    `${emoji} **${p.bossName}** · *${modeLabel}*`,
    outcomeLine,
    `🎯 Max Combo: **${p.maxCombo}**${rankPart}${streakPart}`,
    `— *Played by u/${username}*`,
  ].join('\n\n');
}

const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const { pathname } = url;

  try {
    // 1. Devvit App Install Trigger
    if (req.method === 'POST' && pathname === '/internal/triggers/on-app-install') {
      const post = await createGamePost();
      sendJson(res, 200, {
        status: 'success',
        message: `Post created in r/${context.subredditName} with id ${post.id}`,
      });
      return;
    }

    // 2. Moderator Subreddit Menu Action
    if (req.method === 'POST' && pathname === '/internal/menu/post-create') {
      const post = await createGamePost();
      sendJson(res, 200, {
        navigateTo: post.url,
      });
      return;
    }

    // 3. Health Check
    if (req.method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, { ok: true, app: 'boss-blitz', subreddit: context.subredditName ?? null });
      return;
    }

    // 4. Current Authenticated Reddit Player Profile, Daily Streak & Community Stats
    if (req.method === 'GET' && pathname === '/api/me') {
      const schedule = getDailySchedule();
      const bossId = normalizeBossId(url.searchParams.get('bossId') ?? schedule.todayBossId);
      const dateKey = url.searchParams.get('dateKey') || schedule.dateKey;

      let username: string | undefined;
      try {
        username = await reddit.getCurrentUsername();
      } catch {
        username = undefined;
      }

      const communityStats = await getCommunityStats(dateKey, bossId);

      if (!username) {
        sendJson(res, 200, {
          username: null,
          displayName: 'Guest Rider',
          authenticated: false,
          currentStreak: 0,
          bestStreak: 0,
          slainToday: false,
          totalSlays: 0,
          communitySlaysToday: communityStats.totalSlays,
          communityPlaysToday: communityStats.totalPlays,
          source: 'devvit-redis',
        });
        return;
      }

      const [snoovatarUrl, profile] = await Promise.all([
        getCachedSnoovatar(username),
        redis.hGetAll(getUserProfileKey(username)),
      ]);

      const lastPlayed = profile.lastPlayedDate || '';
      const prevDay = getPreviousUtcDateKey(dateKey);
      const rawStreak = Number(profile.currentStreak || 0);
      const activeStreak = lastPlayed === dateKey || lastPlayed === prevDay ? rawStreak : 0;
      const bestStreak = Number(profile.bestStreak || 0);
      const slainToday = profile.lastSlainDate === dateKey;
      const totalSlays = Number(profile.totalSlays || 0);

      sendJson(res, 200, {
        username,
        displayName: `u/${username}`,
        authenticated: true,
        snoovatarUrl,
        currentStreak: activeStreak,
        bestStreak,
        slainToday,
        totalSlays,
        communitySlaysToday: communityStats.totalSlays,
        communityPlaysToday: communityStats.totalPlays,
        source: 'devvit-redis',
      });
      return;
    }

    // 5. Real Devvit Redis Leaderboard
    if (req.method === 'GET' && pathname === '/api/leaderboard') {
      const schedule = getDailySchedule();
      const mode = normalizeMode(url.searchParams.get('mode'));
      const bossId = normalizeBossId(url.searchParams.get('bossId') ?? schedule.todayBossId);
      const dateKey = url.searchParams.get('dateKey') || schedule.dateKey;
      const limit = Math.max(1, Math.min(25, Number(url.searchParams.get('limit') || 15)));

      let currentUsername: string | undefined;
      try {
        currentUsername = await reddit.getCurrentUsername();
      } catch {
        currentUsername = undefined;
      }

      const lbKey = getLbKey(dateKey, bossId, mode);
      const metaKey = getMetaKey(dateKey, bossId, mode);

      const [topMembers, totalPlayers, metaMap, communityStats] = await Promise.all([
        redis.zRange(lbKey, 0, limit - 1, { reverse: true, by: 'rank' }),
        redis.zCard(lbKey),
        redis.hGetAll(metaKey),
        getCommunityStats(dateKey, bossId),
      ]);

      const entries: LeaderboardEntry[] = [];
      for (const item of topMembers) {
        const rawMeta = metaMap[item.member];
        if (!rawMeta) continue;
        try {
          const parsed = JSON.parse(rawMeta) as LeaderboardEntry;
          entries.push({
            ...parsed,
            isCurrentUser:
              Boolean(currentUsername) &&
              item.member.toLowerCase() === currentUsername!.toLowerCase(),
          });
        } catch {
          // Skip malformed metadata
        }
      }

      sendJson(res, 200, {
        mode,
        bossId,
        dateKey,
        entries,
        totalPlayers,
        totalSlays: communityStats.totalSlays,
        totalPlays: communityStats.totalPlays,
        source: 'devvit-redis',
      });
      return;
    }

    // 6. Submit Score (Server-Derived Reddit Identity + Anti-Cheat + Redis ZSET + Streaks)
    if (req.method === 'POST' && pathname === '/api/score') {
      const payload = await readJsonBody<SubmitScorePayload>(req);
      const validation = validateScoreServerSide(payload);
      if (!validation.valid) {
        sendJson(res, 200, {
          accepted: false,
          reason: validation.reason,
          rank: null,
          validation,
        });
        return;
      }

      let currentUsername: string | undefined;
      try {
        currentUsername = await reddit.getCurrentUsername();
      } catch {
        currentUsername = undefined;
      }

      if (!currentUsername) {
        sendJson(res, 200, {
          accepted: false,
          reason: 'Sign in to Reddit to post scores to the community leaderboard.',
          rank: null,
          validation,
        });
        return;
      }

      const schedule = getDailySchedule();
      const mode = normalizeMode(payload.mode);
      const requestedBossId = normalizeBossId(payload.bossId);
      // Enforce server-authoritative UTC dateKey and today's scheduled boss on Days 1-4 (prevents forged streak/boss exploits)
      const dateKey = schedule.dateKey;
      if (!schedule.isPlayerChoiceDay && requestedBossId !== schedule.todayBossId) {
        sendJson(res, 200, {
          accepted: false,
          reason: 'Score submission does not match today’s scheduled boss.',
          rank: null,
          validation,
        });
        return;
      }
      const bossId: BossId = schedule.isPlayerChoiceDay ? requestedBossId : schedule.todayBossId;
      const memberKey = currentUsername.toLowerCase();
      const displayName = `u/${currentUsername}`;

      const lbKey = getLbKey(dateKey, bossId, mode);
      const metaKey = getMetaKey(dateKey, bossId, mode);
      const statsKey = getStatsKey(dateKey, bossId);
      const userKey = getUserProfileKey(currentUsername);

      const newComposite = computeCompositeScore(
        mode,
        Boolean(payload.won),
        payload.damageDealt,
        payload.clearTimeSeconds
      );

      const [existingScore, snoovatarUrl, profile] = await Promise.all([
        redis.zScore(lbKey, memberKey),
        getCachedSnoovatar(currentUsername),
        redis.hGetAll(userKey),
      ]);

      const entry: LeaderboardEntry = {
        id: `${dateKey}-${bossId}-${mode}-${memberKey}`,
        username: displayName,
        avatarColor: getAvatarColor(currentUsername),
        snoovatarUrl,
        mode,
        bossId,
        dateKey,
        score: Math.round(payload.damageDealt),
        clearTimeSeconds:
          mode === 'boss_hunt' && payload.won
            ? Number((payload.clearTimeSeconds ?? payload.durationSeconds).toFixed(2))
            : undefined,
        durationSeconds: Number(payload.durationSeconds.toFixed(2)),
        won: Boolean(payload.won),
        timestamp: Date.now(),
        isCurrentUser: true,
      };

      // Always keep the player's best run for this daily board
      if (existingScore === undefined || newComposite > existingScore) {
        await Promise.all([
          redis.zAdd(lbKey, { member: memberKey, score: newComposite }),
          redis.hSet(metaKey, { [memberKey]: JSON.stringify(entry) }),
        ]);
      }

      // Increment subreddit daily play & slay counters
      await redis.hIncrBy(statsKey, 'totalPlays', 1);
      const alreadySlainToday = profile.lastSlainDate === dateKey;
      if (mode === 'boss_hunt' && payload.won && !alreadySlainToday) {
        await redis.hIncrBy(statsKey, 'totalSlays', 1);
      }

      // Update persistent UTC daily streak
      const lastPlayed = profile.lastPlayedDate || '';
      const prevDay = getPreviousUtcDateKey(dateKey);
      let nextStreak = Number(profile.currentStreak || 0);
      if (lastPlayed === dateKey) {
        nextStreak = Math.max(1, nextStreak);
      } else if (lastPlayed === prevDay) {
        nextStreak = nextStreak + 1;
      } else {
        nextStreak = 1;
      }
      const nextBestStreak = Math.max(Number(profile.bestStreak || 0), nextStreak);
      const nextSlainToday = alreadySlainToday || (mode === 'boss_hunt' && Boolean(payload.won));
      const nextTotalSlays =
        Number(profile.totalSlays || 0) + (mode === 'boss_hunt' && payload.won && !alreadySlainToday ? 1 : 0);

      await redis.hSet(userKey, {
        lastPlayedDate: dateKey,
        currentStreak: String(nextStreak),
        bestStreak: String(nextBestStreak),
        lastSlainDate: nextSlainToday ? dateKey : profile.lastSlainDate || '',
        totalSlays: String(nextTotalSlays),
      });

      // Compute player's live rank (1-based, highest composite score = #1)
      const [totalPlayers, ascRank, updatedStats] = await Promise.all([
        redis.zCard(lbKey),
        redis.zRank(lbKey, memberKey),
        getCommunityStats(dateKey, bossId),
      ]);
      const rank = ascRank !== undefined ? Math.max(1, totalPlayers - ascRank) : null;

      sendJson(res, 200, {
        accepted: true,
        rank,
        totalPlayers,
        streak: nextStreak,
        bestStreak: nextBestStreak,
        slainToday: nextSlainToday,
        communitySlaysToday: updatedStats.totalSlays,
        entry,
        validation,
      });
      return;
    }

    // 7. One-Click Share Daily Result Card to Post Comments (Explicit User Action)
    if (req.method === 'POST' && pathname === '/api/share') {
      const payload = await readJsonBody<ShareResultPayload>(req);
      let currentUsername: string | undefined;
      try {
        currentUsername = await reddit.getCurrentUsername();
      } catch {
        currentUsername = undefined;
      }

      if (!currentUsername) {
        sendJson(res, 200, { ok: false, error: 'Sign in to Reddit to post your result to comments.' });
        return;
      }

      const postId = context.postId;
      if (!postId) {
        sendJson(res, 200, { ok: false, error: 'No active Reddit post context found.' });
        return;
      }

      const text = formatShareMarkdown(payload, currentUsername);
      const comment = await reddit.submitComment({
        id: postId,
        text,
        runAs: 'USER',
      });

      sendJson(res, 200, {
        ok: true,
        commentUrl: comment.url,
      });
      return;
    }

    sendJson(res, 404, { status: 'error', message: `Not found: ${req.method} ${pathname}` });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error(`[devvit-server] ${req.method} ${pathname} failed:`, error);
    sendJson(res, 500, {
      status: 'error',
      showToast: `Daily Boss Blitz error: ${message}`,
      message,
    });
  }
});

const port = getServerPort();
server.listen(port);
