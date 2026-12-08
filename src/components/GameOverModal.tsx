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
    <div className="touch-pan-y absolute inset-0 z-20 flex items-center justify-center bg-[#140c06]/82 p-3 backdrop-blur-[2px]">
      <div className="touch-pan-y cartoon-card flex max-h-full w-full max-w-xl flex-col overflow-y-auto rounded-2xl bg-[#fff3d6] p-3.5 sm:p-5 text-[#1b110a]">
        {/* Header */}
        <div className="text-center">
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <span className="inline-block rounded-full bg-[#1b110a] px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#ffe57f]">
              {result.bossName} · {isEndless ? 'ENDLESS FURY' : 'BOSS HUNT'}
            </span>
            {currentStreak > 0 && (
              <span className="inline-block rounded-full bg-[#ff7a29] px-2.5 py-0.5 text-[11px] font-bold text-white border border-[#1b110a]">
                🔥 {currentStreak}-DAY STREAK
              </span>
            )}
          </div>
          <h2
            className={`mt-1 font-display text-4xl sm:text-5xl leading-none cartoon-text-shadow ${
              isVictory ? 'text-[#ffe55c]' : isEndless ? 'text-[#ff9c47]' : 'text-[#ff5947]'
            }`}
          >
            {isVictory ? 'A KNOCKOUT!' : isEndless ? 'FURY COMPLETE!' : 'DEFEATED!'}
          </h2>
          {isVictory && (
            <p className="mt-0.5 text-xs font-bold text-[#6e3b17]">
              You broke the curse and conquered today&apos;s mythological legend!
            </p>
          )}
        </div>

        {/* Stat Strip */}
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border-2 border-[#1b110a] bg-[#fffaf0] p-2">
            <div className="text-[10px] font-bold uppercase text-[#8a5d3b]">
              {isEndless ? 'Total Damage' : 'Damage Dealt'}
            </div>
            <div className="font-display text-2xl text-[#d93d32]">
              {result.damageDealt.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl border-2 border-[#1b110a] bg-[#fffaf0] p-2">
            <div className="text-[10px] font-bold uppercase text-[#8a5d3b]">
              {isVictory ? 'Clear Time' : 'Survived'}
            </div>
            <div className="font-display text-2xl text-[#1c638c]">
              {result.durationSeconds.toFixed(2)}s
            </div>
          </div>
          <div className="rounded-xl border-2 border-[#1b110a] bg-[#fffaf0] p-2">
            <div className="text-[10px] font-bold uppercase text-[#8a5d3b]">Max Combo</div>
            <div className="font-display text-2xl text-[#52a845]">{result.maxCombo}</div>
          </div>
        </div>

        {/* Score Submission Status (Auto-posted for real Redditors; manual form ONLY in local preview) */}
        {profile.authenticated ? (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border-2 border-[#1b110a] bg-[#e4f7df] px-3 py-2 text-xs font-bold text-[#1e5218]">
            <div className="flex items-center gap-2 truncate">
              {profile.snoovatarUrl && (
                <img
                  src={profile.snoovatarUrl}
                  alt={profile.displayName}
                  className="h-6 w-6 rounded-full border border-[#1b110a] bg-white object-cover"
                />
              )}
              <span className="truncate">
                {submitting
                  ? `Saving run for ${profile.displayName}...`
                  : submitState?.accepted
                    ? `Saved as ${profile.displayName} · Ranked #${submitState.rank ?? '-'} today!`
                    : submitState && !submitState.accepted
                      ? submitState.reason
                      : `Logged in as ${profile.displayName}`}
              </span>
            </div>
          </div>
        ) : (
          <form onSubmit={handleManualSubmit} className="mt-3 flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              disabled={Boolean(submitState?.accepted)}
              placeholder="u/YourHandle"
              maxLength={24}
              className="flex-1 rounded-xl border-2 border-[#1b110a] bg-white px-3 py-2 text-base sm:text-sm font-bold text-[#1b110a] focus:outline-none focus:ring-2 focus:ring-[#f5b038] disabled:opacity-65"
            />
            <button
              type="submit"
              disabled={submitting || Boolean(submitState?.accepted)}
              className={`cartoon-btn rounded-xl px-4 py-2 font-display text-lg tracking-wide ${
                submitState?.accepted ? 'bg-[#52a845] text-white' : 'bg-[#ff4500] text-white'
              }`}
            >
              {submitState?.accepted
                ? `POSTED (#${submitState.rank ?? '-'})`
                : submitting
                  ? 'POSTING...'
                  : 'SAVE SCORE'}
            </button>
          </form>
        )}

        {/* Share to Reddit Comments + Copy Share Card */}
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleShareToComments}
            disabled={shareStatus === 'posting' || shareStatus === 'posted' || !profile.authenticated}
            className={`cartoon-btn rounded-xl px-3 py-2 font-display text-base sm:text-lg tracking-wide ${
              shareStatus === 'posted'
                ? 'bg-[#52a845] text-white'
                : profile.authenticated
                  ? 'bg-[#ff4500] text-white'
                  : 'bg-[#d9c7aa] text-[#6b5239] opacity-75 cursor-not-allowed'
            }`}
            title={profile.authenticated ? 'Post your result card to the comments' : 'Sign in on Reddit to post directly'}
          >
            {shareStatus === 'posted'
              ? '✓ SHARED TO COMMENTS'
              : shareStatus === 'posting'
                ? 'POSTING...'
                : '💬 POST TO COMMENTS'}
          </button>
          <button
            type="button"
            onClick={handleCopyShareCard}
            className="cartoon-btn rounded-xl bg-[#241810] px-3 py-2 font-display text-base sm:text-lg tracking-wide text-[#ffe57f]"
          >
            {shareStatus === 'copied' ? '✓ COPIED!' : '📋 COPY SHARE CARD'}
          </button>
        </div>

        {shareMessage && (
          <div className="mt-1.5 text-center text-[11px] font-bold text-[#5e3b1e]">
            {shareMessage}
          </div>
        )}

        {/* Mini Top-5 Leaderboard Preview */}
        <div className="mt-2.5 rounded-xl border-2 border-[#1b110a] bg-[#fffaf0] p-2.5">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-[#7a5838] mb-1">
            <span>Today&apos;s Top 5 ({result.dateKey})</span>
            <button
              type="button"
              onClick={onOpenFullLeaderboard}
              className="underline text-[#d93d32] hover:text-[#a8271d]"
            >
              View Full Board
            </button>
          </div>
          {topEntries.length === 0 ? (
            <div className="py-2 text-center text-xs font-semibold text-[#8a6542]">
              Be the first Redditor on today&apos;s leaderboard!
            </div>
          ) : (
            <div className="space-y-1 text-xs">
              {topEntries.map((entry, idx) => (
                <div
                  key={entry.id}
                  className={`flex items-center justify-between rounded-lg px-2 py-1 text-black ${
                    entry.isCurrentUser ? 'bg-[#ffe599] font-bold' : ''
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="w-5 font-bold text-black">#{idx + 1}</span>
                    {entry.snoovatarUrl ? (
                      <img
                        src={entry.snoovatarUrl}
                        alt={entry.username}
                        className="h-4 w-4 rounded-full border border-[#1b110a] object-cover"
                      />
                    ) : (
                      <span
                        className="inline-block h-3 w-3 rounded-full border border-[#1b110a]"
                        style={{ backgroundColor: entry.avatarColor }}
                      />
                    )}
                    <span className="truncate font-semibold text-black">{entry.username}</span>
                  </div>
                  <span className="font-bold tabular-nums text-black">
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
        <div className="mt-2.5 flex items-center justify-between rounded-xl border border-[#1b110a]/25 bg-[#f2dfb9] px-3 py-1.5 text-[11px] font-bold text-[#5e3b1e]">
          <span>🗓️ Next Daily Boss arrives in</span>
          <span className="rounded bg-[#1b110a] px-2 py-0.5 font-mono text-xs text-[#ffe57f]">
            {schedule.countdownFormatted}
          </span>
        </div>

        {/* Action Buttons */}
        <div className="mt-3 flex flex-col gap-2">
          {onTryEndless && (
            <button
              type="button"
              onClick={onTryEndless}
              className="cartoon-btn w-full rounded-xl bg-gradient-to-b from-[#f05848] to-[#c42c23] py-2 font-display text-xl tracking-wide text-white"
            >
              🔥 TRY ENDLESS FURY ON {result.bossName.toUpperCase()} →
            </button>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onPlayAgain}
              className="cartoon-btn rounded-xl bg-[#f5b038] py-2 font-display text-xl text-[#1b110a]"
            >
              PLAY AGAIN
            </button>
            <button
              type="button"
              onClick={onExitMenu}
              className="cartoon-btn rounded-xl bg-[#e8d5b5] py-2 font-display text-xl text-[#1b110a]"
            >
              MAIN MENU
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
