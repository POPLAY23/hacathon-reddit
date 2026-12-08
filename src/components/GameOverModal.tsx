import React, { useEffect, useRef, useState } from 'react';
import { DAY_NAMES } from '../game/dailyScheduler';
import {
  DailyScheduleInfo,
  LeaderboardEntry,
  PlayerProfileInfo,
  RunResult,
  SubmitScoreResponse,
} from '../game/types';
import { buildShareCardText, leaderboardService } from '../services/leaderboard';

interface GameOverModalProps {
  result: RunResult;
  schedule: DailyScheduleInfo;
  profile: PlayerProfileInfo;
  localUsername: string;
  onChangeLocalUsername: (name: string) => void;
  onProfilePatch: (patch: Partial<PlayerProfileInfo>) => void;
  onPlayAgain: () => void;
  onTryEndless?: () => void;
  onOpenFullLeaderboard: () => void;
  onExitMenu: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  result,
  schedule,
  profile,
  localUsername,
  onChangeLocalUsername,
  onProfilePatch,
  onPlayAgain,
  onTryEndless,
  onOpenFullLeaderboard,
  onExitMenu,
}) => {
  const [nameInput, setNameInput] = useState(localUsername);
  const [submitState, setSubmitState] = useState<SubmitScoreResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [topEntries, setTopEntries] = useState<LeaderboardEntry[]>([]);
  const [shareStatus, setShareStatus] = useState<'idle' | 'posting' | 'posted' | 'copied' | 'error'>('idle');
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const [sharedCommentUrl, setSharedCommentUrl] = useState<string | null>(null);
  const autoSubmittedRef = useRef(false);

  const loadTopBoard = () => {
    leaderboardService
      .getLeaderboard({
        mode: result.mode,
        bossId: result.bossId,
        dateKey: result.dateKey,
        limit: 5,
      })
      .then((res) => setTopEntries(res.entries));
  };

  const performSubmit = async (handleToUse: string) => {
    if (submitting || submitState?.accepted) return;
    setSubmitting(true);
    try {
      const response = await leaderboardService.submitScore({
        username: handleToUse,
        mode: result.mode,
        bossId: result.bossId,
        dateKey: result.dateKey,
        isoWeek: result.isoWeek,
        damageDealt: result.damageDealt,
        clearTimeSeconds: result.won ? result.clearTimeSeconds : undefined,
        durationSeconds: result.durationSeconds,
        won: result.won,
        maxCombo: result.maxCombo,
        hitsTaken: result.hitsTaken,
      });
      setSubmitState(response);
      if (response.accepted) {
        onProfilePatch({
          currentStreak: response.streak ?? profile.currentStreak,
          bestStreak: response.bestStreak ?? profile.bestStreak,
          slainToday: response.slainToday ?? profile.slainToday,
          totalSlays: response.totalSlays ?? profile.totalSlays,
          communitySlaysToday: response.communitySlaysToday ?? profile.communitySlaysToday,
        });
        loadTopBoard();
      }
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    leaderboardService
      .getLeaderboard({
        mode: result.mode,
        bossId: result.bossId,
        dateKey: result.dateKey,
        limit: 5,
      })
      .then((res) => {
        if (!cancelled) setTopEntries(res.entries);
      });
    return () => {
      cancelled = true;
    };
  }, [result]);

  // Auto-submit authenticated Redditors straight to the shared Devvit Redis board!
  useEffect(() => {
    if (profile.authenticated && profile.username && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      void performSubmit(profile.displayName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.authenticated, profile.username]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim() || 'u/DragonRider';
    onChangeLocalUsername(trimmed);
    await performSubmit(trimmed);
  };

  const currentStreak = submitState?.streak ?? profile.currentStreak;
  const sharePayload = {
    mode: result.mode,
    bossId: result.bossId,
    bossName: result.bossName,
    dateKey: result.dateKey,
    dayName: DAY_NAMES[result.dayIndex] ?? schedule.dayName,
    won: result.won,
    damageDealt: result.damageDealt,
    clearTimeSeconds: result.won ? result.clearTimeSeconds : undefined,
    durationSeconds: result.durationSeconds,
    hitsTaken: result.hitsTaken,
    hpRemaining: result.hpRemaining,
    maxCombo: result.maxCombo,
    rank: submitState?.rank ?? null,
    streak: currentStreak,
  };

  const handleShareToComments = async () => {
    if (shareStatus === 'posting' || shareStatus === 'posted') return;
    setShareStatus('posting');
    setShareMessage(null);
    const res = await leaderboardService.shareToComments(sharePayload);
    if (res.ok) {
      setShareStatus('posted');
      setSharedCommentUrl(res.commentUrl ?? null);
      setShareMessage('Result posted to the Reddit comments!');
    } else {
      setShareStatus('error');
      setShareMessage(res.error || 'Could not post comment right now.');
    }
  };

  const handleCopyShareCard = async () => {
    const text = buildShareCardText(sharePayload);
    try {
      await navigator.clipboard.writeText(text);
      setShareStatus('copied');
      setShareMessage('Share card copied — paste it in the comments!');
    } catch {
      setShareStatus('error');
      setShareMessage('Clipboard unavailable in this view.');
    }
  };

  const isVictory = result.won;
  const isEndless = result.mode === 'endless_fury';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Run results"
      className="touch-pan-y absolute inset-0 z-20 flex items-center justify-center bg-[#140c06]/82 p-2 sm:p-3 backdrop-blur-[2px]"
    >
      <div className="touch-pan-y cartoon-card flex max-h-full w-full max-w-[330px] sm:max-w-lg flex-col overflow-y-auto rounded-2xl bg-[#fff3d6] p-2.5 sm:p-4 text-[#1b110a]">
        {/* Header */}
        <div className="text-center">
          <div className="flex flex-wrap items-center justify-center gap-1">
            <span className="inline-block rounded-full bg-[#1b110a] px-2 py-0.5 text-[9px] sm:text-[11px] font-bold uppercase tracking-wider text-[#ffe57f]">
              {result.bossName} · {isEndless ? 'ENDLESS' : 'BOSS HUNT'}
            </span>
            {currentStreak > 0 && (
              <span className="inline-block rounded-full bg-[#ff7a29] px-2 py-0.5 text-[9px] sm:text-[11px] font-bold text-white border border-[#1b110a]">
                🔥 {currentStreak}-DAY STREAK
              </span>
            )}
          </div>
          <h2
            className={`mt-0.5 font-display text-2xl sm:text-4xl leading-none cartoon-text-shadow ${
              isVictory ? 'text-[#ffe55c]' : isEndless ? 'text-[#ff9c47]' : 'text-[#ff5947]'
            }`}
          >
            {isVictory ? 'A KNOCKOUT!' : isEndless ? 'FURY COMPLETE!' : 'DEFEATED!'}
          </h2>
          {isVictory && (
            <p className="mt-0.5 text-[10px] sm:text-xs font-bold text-[#6e3b17] leading-tight">
              You conquered today&apos;s mythological legend!
            </p>
          )}
        </div>

        {/* Compact Stat Strip */}
        <div className="mt-1.5 sm:mt-2.5 grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-lg border-2 border-[#1b110a] bg-[#fffaf0] px-1 py-1 sm:p-2">
            <div className="text-[8px] sm:text-[10px] font-bold uppercase leading-none text-[#8a5d3b]">
              Damage
            </div>
            <div className="mt-0.5 font-display text-lg sm:text-2xl leading-none text-[#d93d32] tabular-nums">
              {result.damageDealt.toLocaleString()}
            </div>
          </div>
          <div className="rounded-lg border-2 border-[#1b110a] bg-[#fffaf0] px-1 py-1 sm:p-2">
            <div className="text-[8px] sm:text-[10px] font-bold uppercase leading-none text-[#8a5d3b]">
              {isVictory ? 'Clear Time' : 'Survived'}
            </div>
            <div className="mt-0.5 font-display text-lg sm:text-2xl leading-none text-[#1c638c] tabular-nums">
              {result.durationSeconds.toFixed(2)}s
            </div>
          </div>
          <div className="rounded-lg border-2 border-[#1b110a] bg-[#fffaf0] px-1 py-1 sm:p-2">
            <div className="text-[8px] sm:text-[10px] font-bold uppercase leading-none text-[#8a5d3b]">
              Max Combo
            </div>
            <div className="mt-0.5 font-display text-lg sm:text-2xl leading-none text-[#52a845] tabular-nums">
              {result.maxCombo}
            </div>
          </div>
        </div>

        {/* Score Submission Status */}
        {profile.authenticated ? (
          <div className="mt-1.5 sm:mt-2 flex items-center justify-between gap-1.5 rounded-lg border-2 border-[#1b110a] bg-[#e4f7df] px-2 py-1 text-[10px] sm:text-xs font-bold text-[#1e5218]">
            <div className="flex items-center gap-1.5 truncate">
              {profile.snoovatarUrl && (
                <img
                  src={profile.snoovatarUrl}
                  alt={profile.displayName}
                  className="h-4 w-4 sm:h-5 sm:w-5 rounded-full border border-[#1b110a] bg-white object-cover"
                />
              )}
              <span className="truncate">
                {submitting
                  ? `Saving run for ${profile.displayName}...`
                  : submitState?.accepted
                    ? `${submitState.isNewBest ? 'NEW BEST! ' : ''}Saved as ${profile.displayName} · Ranked #${submitState.rank ?? '-'} today!`
                    : submitState && !submitState.accepted
                      ? submitState.reason
                      : `Logged in as ${profile.displayName}`}
              </span>
            </div>
          </div>
        ) : (
          <form onSubmit={handleManualSubmit} className="mt-1.5 sm:mt-2 flex gap-1.5">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              disabled={Boolean(submitState?.accepted)}
              placeholder="u/YourHandle"
              maxLength={24}
              className="min-w-0 flex-1 rounded-lg border-2 border-[#1b110a] bg-white px-2 py-1 text-xs sm:text-sm font-bold text-[#1b110a] focus:outline-none focus:ring-2 focus:ring-[#f5b038] disabled:opacity-65"
            />
            <button
              type="submit"
              disabled={submitting || Boolean(submitState?.accepted)}
              className={`cartoon-btn shrink-0 rounded-lg px-2.5 py-1 font-display text-sm sm:text-base tracking-wide ${
                submitState?.accepted ? 'bg-[#52a845] text-white' : 'bg-[#ff4500] text-white'
              }`}
            >
              {submitState?.accepted
                ? `#${submitState.rank ?? '-'}`
                : submitting
                  ? '...'
                  : 'SAVE'}
            </button>
          </form>
        )}

        {/* Share to Reddit Comments + Copy Share Card */}
        <div className="mt-1.5 sm:mt-2 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={handleShareToComments}
            disabled={shareStatus === 'posting' || shareStatus === 'posted' || !profile.authenticated}
            className={`cartoon-btn rounded-lg px-2 py-1.5 font-display text-xs sm:text-base tracking-wide whitespace-nowrap ${
              shareStatus === 'posted'
                ? 'bg-[#52a845] text-white'
                : profile.authenticated
                  ? 'bg-[#ff4500] text-white'
                  : 'bg-[#d9c7aa] text-[#6b5239] opacity-75 cursor-not-allowed'
            }`}
            title={profile.authenticated ? 'Post your result card to the comments' : 'Sign in on Reddit to post directly'}
          >
            {shareStatus === 'posted'
              ? '✓ POSTED!'
              : shareStatus === 'posting'
                ? 'POSTING...'
                : '💬 POST COMMENT'}
          </button>
          <button
            type="button"
            onClick={handleCopyShareCard}
            className="cartoon-btn rounded-lg bg-[#241810] px-2 py-1.5 font-display text-xs sm:text-base tracking-wide text-[#ffe57f] whitespace-nowrap"
          >
            {shareStatus === 'copied' ? '✓ COPIED!' : '📋 COPY CARD'}
          </button>
        </div>

        {shareMessage && (
          <div className="mt-1 flex items-center justify-center gap-2 text-center text-[10px] font-bold text-[#5e3b1e]">
            <span>{shareMessage}</span>
            {sharedCommentUrl && (
              <a
                href={sharedCommentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline text-[#d93d32] hover:text-[#a8271d]"
              >
                View Comment ↗
              </a>
            )}
          </div>
        )}

        {/* Compact Top-5 Leaderboard Preview */}
        <div className="mt-1.5 sm:mt-2 rounded-lg border-2 border-[#1b110a] bg-[#fffaf0] p-1.5 sm:p-2">
          <div className="flex items-center justify-between text-[9px] sm:text-[11px] font-bold uppercase text-[#7a5838] mb-0.5">
            <span>Today&apos;s Top 5 ({result.dateKey})</span>
            <button
              type="button"
              onClick={onOpenFullLeaderboard}
              className="underline text-[#d93d32] hover:text-[#a8271d]"
            >
              Full Board
            </button>
          </div>
          {topEntries.length === 0 ? (
            <div className="py-1 text-center text-[10px] sm:text-xs font-semibold text-[#8a6542]">
              Be the first Redditor on today&apos;s board!
            </div>
          ) : (
            <div className="max-h-[78px] sm:max-h-[120px] overflow-y-auto space-y-0.5 text-[10px] sm:text-xs">
              {topEntries.map((entry, idx) => (
                <div
                  key={entry.id}
                  className={`flex items-center justify-between rounded px-1.5 py-0.5 text-black ${
                    entry.isCurrentUser ? 'bg-[#ffe599] font-bold' : ''
                  }`}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <span className="w-4 font-bold text-black">#{idx + 1}</span>
                    {entry.snoovatarUrl ? (
                      <img
                        src={entry.snoovatarUrl}
                        alt={entry.username}
                        className="h-3.5 w-3.5 rounded-full border border-[#1b110a] object-cover"
                      />
                    ) : (
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full border border-[#1b110a]"
                        style={{ backgroundColor: entry.avatarColor }}
                      />
                    )}
                    <span className="truncate font-semibold text-black">{entry.username}</span>
                  </div>
                  <span className="shrink-0 pl-1 font-bold tabular-nums text-black">
                    {result.mode === 'boss_hunt'
                      ? entry.won && entry.clearTimeSeconds !== undefined
                        ? `${entry.clearTimeSeconds.toFixed(2)}s`
                        : `${entry.score.toLocaleString()} dmg`
                      : `${entry.score.toLocaleString()} dmg`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Return Hook: Tomorrow's Boss Countdown */}
        <div className="mt-1.5 flex items-center justify-between rounded-lg border border-[#1b110a]/25 bg-[#f2dfb9] px-2 py-1 text-[9px] sm:text-[11px] font-bold text-[#5e3b1e]">
          <span>🗓️ Next Daily Boss</span>
          <span className="rounded bg-[#1b110a] px-1.5 py-0.5 font-mono text-[10px] sm:text-xs text-[#ffe57f]">
            {schedule.countdownFormatted}
          </span>
        </div>

        {/* Action Buttons */}
        <div className="mt-1.5 sm:mt-2 flex flex-col gap-1.5">
          {onTryEndless && (
            <button
              type="button"
              onClick={onTryEndless}
              className="cartoon-btn w-full rounded-lg bg-gradient-to-b from-[#f05848] to-[#c42c23] py-1 sm:py-1.5 font-display text-sm sm:text-lg tracking-wide text-white"
            >
              🔥 TRY ENDLESS FURY →
            </button>
          )}
          <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onPlayAgain}
              className="cartoon-btn rounded-lg bg-[#f5b038] py-1.5 sm:py-2 font-display text-base sm:text-xl text-[#1b110a]"
            >
              PLAY AGAIN
            </button>
            <button
              type="button"
              onClick={onExitMenu}
              className="cartoon-btn rounded-lg bg-[#e8d5b5] py-1.5 sm:py-2 font-display text-base sm:text-xl text-[#1b110a]"
            >
              MAIN MENU
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
