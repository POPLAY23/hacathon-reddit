import { getWebViewMode, requestExpandedMode } from '@devvit/web/client';
import { BossId, GameMode } from '../game/types';

const PENDING_LAUNCH_KEY = 'dbb_pending_launch';
const PENDING_LAUNCH_TTL_MS = 15_000;

interface PendingLaunch {
  mode: GameMode;
  bossId: BossId;
  ts: number;
}

interface DevvitGlobal {
  webViewMode?: unknown;
  entrypoints?: Record<string, string>;
}

function getDevvitGlobal(): DevvitGlobal | undefined {
  return (globalThis as { devvit?: DevvitGlobal }).devvit;
}

export function isDevvitRuntime(): boolean {
  return typeof getDevvitGlobal() !== 'undefined';
}

export function isInlineDevvitView(): boolean {
  if (!isDevvitRuntime()) return false;
  try {
    return getWebViewMode() === 'inline';
  } catch {
    return false;
  }
}

export function isExpandedDevvitView(): boolean {
  if (!isDevvitRuntime()) return false;
  try {
    return getWebViewMode() === 'expanded';
  } catch {
    return false;
  }
}

/**
 * If running inline inside the Reddit feed, launches the dedicated fullscreen
 * `'game'` entrypoint so Reddit stops intercepting touch/drag gestures as post
 * scrolling. Returns true if expansion was requested, false to start in-place.
 */
export function requestExpandedGame(
  event: MouseEvent,
  mode: GameMode,
  bossId: BossId
): boolean {
  if (!isInlineDevvitView()) return false;
  const devvitObj = getDevvitGlobal();
  if (!devvitObj?.entrypoints?.game) return false;

  const payload: PendingLaunch = { mode, bossId, ts: Date.now() };
  try {
    localStorage.setItem(PENDING_LAUNCH_KEY, JSON.stringify(payload));
  } catch {
    // Proceed even if storage is unavailable; expanded view will open menu cleanly
  }

  try {
    requestExpandedMode(event, 'game', { title: 'Daily Boss Blitz' });
    return true;
  } catch {
    try {
      localStorage.removeItem(PENDING_LAUNCH_KEY);
    } catch {
      // Ignore cleanup errors
    }
    return false;
  }
}

/**
 * Reads and clears a fresh launch intent passed from the inline menu into the
 * expanded `'game'` webview.
 */
export function consumePendingLaunch(
  now = Date.now()
): { mode: GameMode; bossId: BossId } | null {
  try {
    const raw = localStorage.getItem(PENDING_LAUNCH_KEY);
    if (!raw) return null;
    localStorage.removeItem(PENDING_LAUNCH_KEY);
    const parsed = JSON.parse(raw) as Partial<PendingLaunch>;
    const validMode = parsed.mode === 'boss_hunt' || parsed.mode === 'endless_fury';
    const validBoss =
      parsed.bossId === 0 || parsed.bossId === 1 || parsed.bossId === 2 || parsed.bossId === 3;
    const age = typeof parsed.ts === 'number' ? now - parsed.ts : Infinity;
    if (!validMode || !validBoss || age < 0 || age > PENDING_LAUNCH_TTL_MS) {
      return null;
    }
    return { mode: parsed.mode as GameMode, bossId: parsed.bossId as BossId };
  } catch {
    return null;
  }
}
