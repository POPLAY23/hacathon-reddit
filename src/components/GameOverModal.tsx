import React, { useEffect, useState } from 'react';
import { BOSS_CONFIGS, getBossConfig } from '../game/bosses';
import { BossId, LeaderboardEntry, RunResult, SubmitScoreResponse } from '../game/types';
import { leaderboardService } from '../services/leaderboard';

interface GameOverModalProps {
  result: RunResult;
  username: string;
  onChangeUsername: (name: string) => void;
  onPlayAgain: () => void;
  onNextBoss?: () => void;
  onOpenFullLeaderboard: () => void;
  onExitMenu: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  result,
  username,
  onChangeUsername,
  onPlayAgain,
  onNextBoss,
  onOpenFullLeaderboard,
  onExitMenu,
}) => {
  const [nameInput, setNameInput] = useState(username);
  const [submitState, setSubmitState] = useState<SubmitScoreResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [topEntries, setTopEntries] = useState<LeaderboardEntry[]>([]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || submitState?.accepted) return;
    setSubmitting(true);
    const trimmed = nameInput.trim() || 'u/RedditorPilot';
    onChangeUsername(trimmed);
    try {
      const response = await leaderboardService.submitScore({
        username: trimmed,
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
      loadTopBoard();
    } finally {
      setSubmitting(false);
    }
  };

  const isVictory = result.won;
  const isEndless = result.mode === 'endless_fury';
  const nextBossCfg = getBossConfig(((result.bossId + 1) % BOSS_CONFIGS.length) as BossId);

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#140c06]/80 p-3 backdrop-blur-[2px]">
      <div className="cartoon-card flex max-h-full w-full max-w-xl flex-col overflow-y-auto rounded-2xl bg-[#fff3d6] p-4 sm:p-5 text-[#1b110a]">
        {/* Header */}
        <div className="text-center">
          <span className="inline-block rounded-full bg-[#1b110a] px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#ffe57f]">
            {result.bossName} · {isEndless ? 'ENDLESS FURY' : 'BOSS HUNT'}
          </span>
          <h2
            className={`mt-1 font-display text-4xl sm:text-5xl leading-none cartoon-text-shadow ${
              isVictory ? 'text-[#ffe55c]' : isEndless ? 'text-[#ff9c47]' : 'text-[#ff5947]'
            }`}
          >
            {isVictory ? 'A KNOCKOUT!' : isEndless ? 'FURY COMPLETE!' : 'SHOT DOWN!'}
          </h2>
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

        {/* Post Score to Daily Leaderboard */}
        <form onSubmit={handleSubmit} className="mt-3 flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            disabled={Boolean(submitState?.accepted)}
            placeholder="u/YourRedditHandle"
            maxLength={24}
            className="flex-1 rounded-xl border-2 border-[#1b110a] bg-white px-3 py-2 text-sm font-bold text-[#1b110a] focus:outline-none focus:ring-2 focus:ring-[#f5b038] disabled:opacity-65"
          />
          <button
            type="submit"
            disabled={submitting || Boolean(submitState?.accepted)}
            className={`cartoon-btn rounded-xl px-4 py-2 font-display text-lg tracking-wide ${
              submitState?.accepted
                ? 'bg-[#52a845] text-white'
                : 'bg-[#ff4500] text-white'
            }`}
          >
            {submitState?.accepted
              ? `POSTED (#${submitState.rank ?? '-'})`
              : submitting
                ? 'POSTING...'
                : 'POST SCORE'}
          </button>
        </form>

        {submitState && (
          <div
            className={`mt-2 rounded-lg px-3 py-1.5 text-xs font-semibold border ${
              submitState.accepted
                ? 'bg-[#e4f7df] border-[#52a845] text-[#22591b]'
                : 'bg-[#ffe4e0] border-[#d93d32] text-[#7a1b14]'
            }`}
          >
            {submitState.accepted
              ? `Verified (${submitState.validation.computedDps} DPS ≤ ${submitState.validation.maxAllowedDps} max). Ranked #${submitState.rank} on today's board!`
              : `Rejected by anti-cheat: ${submitState.reason}`}
          </div>
        )}

        {/* Mini Top-5 Leaderboard Preview */}
        <div className="mt-3 rounded-xl border-2 border-[#1b110a] bg-[#fffaf0] p-2.5">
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
          <div className="space-y-1 text-xs">
            {topEntries.map((entry, idx) => (
              <div
                key={entry.id}
                className={`flex items-center justify-between rounded-lg px-2 py-1 ${
                  entry.isCurrentUser ? 'bg-[#ffe599] font-bold' : ''
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="w-5 font-bold">#{idx + 1}</span>
                  <span className="truncate">{entry.username}</span>
                </div>
                <span className="font-bold tabular-nums">
                  {result.mode === 'boss_hunt'
                    ? entry.won && entry.clearTimeSeconds !== undefined
                      ? `${entry.clearTimeSeconds.toFixed(2)}s`
                      : `${entry.score.toLocaleString()} dmg`
                    : `${entry.score.toLocaleString()} dmg`}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-3.5 flex flex-col gap-2">
          {onNextBoss && (
            <button
              type="button"
              onClick={onNextBoss}
              className="cartoon-btn w-full rounded-xl bg-gradient-to-b from-[#4ef7ff] to-[#1ca3c9] py-2.5 font-display text-xl tracking-wide text-[#081520]"
            >
              NEXT BOSS #{nextBossCfg.id + 1}: {nextBossCfg.name.toUpperCase()} →
            </button>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onPlayAgain}
              className="cartoon-btn rounded-xl bg-[#f5b038] py-2.5 font-display text-xl text-[#1b110a]"
            >
              PLAY AGAIN
            </button>
            <button
              type="button"
              onClick={onExitMenu}
              className="cartoon-btn rounded-xl bg-[#e8d5b5] py-2.5 font-display text-xl text-[#1b110a]"
            >
              MAIN MENU
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
