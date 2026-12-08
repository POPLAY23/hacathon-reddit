import { getBossConfig } from '../game/bosses';
import { getDailySchedule } from '../game/dailyScheduler';
import { BossId, GameMode, LeaderboardScope, SubmitScorePayload } from '../game/types';
import {
  DevvitRedisLike,
  getLeaderboardFromRedis,
  getPlayerProfileFromRedis,
  recordRunToRedis,
} from './redisDb';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function parseBossId(raw: string | null): BossId {
  const n = Number(raw);
  if (Number.isInteger(n) && n >= 0 && n <= 6) return n as BossId;
  return 0;
}

function parseMode(raw: string | null): GameMode {
  return raw === 'endless_fury' ? 'endless_fury' : 'boss_hunt';
}

function parseScope(raw: string | null): LeaderboardScope {
  return raw === 'all_time' ? 'all_time' : 'daily';
}

/**
 * Framework-agnostic HTTP handler for Reddit Devvit Web server endpoints:
 *  - GET  /api/daily
 *  - GET  /api/leaderboard?scope=daily|all_time&mode=...&bossId=...&dateKey=...&limit=...&username=...
 *  - GET  /api/profile?username=...
 *  - POST /api/score
 */
export async function handleDevvitApiRequest(
  req: Request,
  redis: DevvitRedisLike,
  authenticatedUsername?: string
): Promise<Response> {
  const url = new URL(req.url);
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/api/daily') {
    const schedule = getDailySchedule();
    const boss = getBossConfig(schedule.todayBossId);
    return jsonResponse({
      schedule,
      bossName: boss.name,
      bossTitle: boss.title,
    });
  }

  if (req.method === 'GET' && pathname === '/api/leaderboard') {
    const scope = parseScope(url.searchParams.get('scope'));
    const mode = parseMode(url.searchParams.get('mode'));
    const bossId = parseBossId(url.searchParams.get('bossId'));
    const dateKey = url.searchParams.get('dateKey') ?? undefined;
    const limit = Number(url.searchParams.get('limit') ?? '15') || 15;
    const currentUsername = authenticatedUsername ?? url.searchParams.get('username') ?? undefined;

    const result = await getLeaderboardFromRedis(redis, {
      scope,
      mode,
      bossId,
      dateKey,
      limit,
      currentUsername,
    });

    return jsonResponse({
      scope,
      mode,
      bossId,
      dateKey: result.dateKey,
      entries: result.entries,
      source: 'devvit-redis',
    });
  }

  if (req.method === 'GET' && pathname === '/api/profile') {
    const username = authenticatedUsername ?? url.searchParams.get('username') ?? 'u/RedditorPilot';
    const profile = await getPlayerProfileFromRedis(redis, username);
    return jsonResponse({ profile, source: 'devvit-redis' });
  }

  if (req.method === 'POST' && pathname === '/api/score') {
    let payload: SubmitScorePayload;
    try {
      payload = (await req.json()) as SubmitScorePayload;
    } catch {
      return jsonResponse({ accepted: false, reason: 'Invalid JSON body.' }, 400);
    }

    // Prefer Devvit-authenticated Reddit username when present
    if (authenticatedUsername) {
      payload = { ...payload, username: authenticatedUsername };
    }

    const result = await recordRunToRedis(redis, payload);
    return jsonResponse(result, result.accepted ? 200 : 400);
  }

  return jsonResponse({ error: 'Not found' }, 404);
}
