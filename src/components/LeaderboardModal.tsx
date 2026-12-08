import React, { useEffect, useState } from 'react';
import { BOSS_CONFIGS, getBossConfig } from '../game/bosses';
import { BossId, GameMode, LeaderboardEntry } from '../game/types';
import { leaderboardService } from '../services/leaderboard';

interface LeaderboardModalProps {
  open: boolean;
  bossId: BossId;
  dateKey: string;
  initialMode: GameMode;
  allowBossSwitch?: boolean;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  open,
  bossId,
  dateKey,
  initialMode,
  allowBossSwitch = false,
  onClose,
}) => {
  const [tab, setTab] = useState<GameMode>(initialMode);
  const [viewBossId, setViewBossId] = useState<BossId>(bossId);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [currentUserRank, setCurrentUserRank] = useState<number | null>(null);
  const [currentUserEntry, setCurrentUserEntry] = useState<LeaderboardEntry | null>(null);
  const [source, setSource] = useState<'local-mock' | 'devvit-redis'>('devvit-redis');
  const [totalSlays, setTotalSlays] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setTab(initialMode);
    setViewBossId(bossId);
  }, [initialMode, bossId, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    leaderboardService
      .getLeaderboard({ mode: tab, bossId: viewBossId, dateKey, limit: 15 })
      .then((res) => {
        if (!cancelled) {
          setEntries(res.entries);
          setCurrentUserRank(res.currentUserRank ?? null);
          setCurrentUserEntry(res.currentUserEntry ?? null);
          setSource(res.source);
          setTotalSlays(res.totalSlays ?? 0);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, tab, viewBossId, dateKey]);

  if (!open) return null;

  const boss = getBossConfig(viewBossId);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${boss.name} Daily Leaderboard`}
      className="touch-pan-y absolute inset-0 z-30 flex items-center justify-center bg-[#140c06]/82 p-3 backdrop-blur-[2px]"
    >
      <div className="touch-pan-y cartoon-card flex max-h-full w-full max-w-lg flex-col rounded-2xl bg-[#fff3d6] p-4 sm:p-5 text-[#1b110a]">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9c441c]">
              DAILY RANKINGS · {dateKey} UTC
            </span>
            <h2 className="font-display text-3xl leading-none text-[#e0483e]">
              {boss.name} BOARD
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close leaderboard"
            className="cartoon-btn rounded-xl bg-[#e8d5b5] px-3 py-1 font-display text-lg text-[#1b110a]"
          >
            ✕
          </button>
        </div>

        {/* Day 5 Wildcard Boss Switcher */}
        {allowBossSwitch && (
          <div className="mt-2.5 grid grid-cols-4 gap-1.5">
            {BOSS_CONFIGS.map((b) => {
              const active = viewBossId === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setViewBossId(b.id)}
                  className={`flex items-center justify-center gap-1 rounded-lg border-2 px-1.5 py-1 text-[11px] font-bold transition ${
                    active
                      ? 'border-[#1b110a] bg-[#ffe066] text-black'
                      : 'border-[#1b110a]/40 bg-[#efe0c2] text-black hover:bg-[#e8d5b5]'
                  }`}
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full border border-[#1b110a]"
                    style={{ backgroundColor: b.badgeColor }}
                  />
                  <span className="truncate">{b.name.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Mode Tabs */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTab('boss_hunt')}
            className={`cartoon-btn rounded-xl py-1.5 font-display text-lg ${
              tab === 'boss_hunt'
                ? 'bg-[#f5b038] text-[#1b110a]'
                : 'bg-[#e8d8bc] text-[#6b4c32]'
            }`}
          >
            BOSS HUNT (TIME)
          </button>
          <button
            type="button"
            onClick={() => setTab('endless_fury')}
            className={`cartoon-btn rounded-xl py-1.5 font-display text-lg ${
              tab === 'endless_fury'
                ? 'bg-[#e0483e] text-white'
                : 'bg-[#e8d8bc] text-[#6b4c32]'
            }`}
          >
            ENDLESS FURY (DMG)
          </button>
        </div>

        {/* Table */}
        <div className="touch-pan-y mt-3 flex-1 overflow-y-auto rounded-xl border-2 border-[#1b110a] bg-[#fffaf0]">
          {loading ? (
            <div className="py-10 text-center text-sm font-bold text-[#7a5838]">
              Loading daily scores...
            </div>
          ) : entries.length === 0 ? (
            <div className="py-10 px-4 text-center text-sm font-bold text-[#7a5838]">
              No runs recorded yet today. Slay {boss.name} to claim #1!
            </div>
          ) : (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="sticky top-0 bg-[#1b110a] text-[#ffe58f]">
                <tr>
                  <th className="px-3 py-2 w-12">#</th>
                  <th className="px-2 py-2">Rider</th>
                  <th className="px-3 py-2 text-right">
                    {tab === 'boss_hunt' ? 'Clear Time' : 'Total Damage'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry, idx) => {
                  const rank = idx + 1;
                  const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `${rank}`;
                  return (
                    <tr
                      key={entry.id}
                      className={`border-b border-[#e6d5b8] text-black ${
                        entry.isCurrentUser ? 'bg-[#ffe8a3] font-bold' : idx % 2 === 0 ? 'bg-white' : 'bg-[#fdf6e7]'
                      }`}
                    >
                      <td className="px-3 py-2 font-bold text-black">{medal}</td>
                      <td className="px-2 py-2 text-black">
                        <div className="flex items-center gap-2">
                          {entry.snoovatarUrl ? (
                            <img
                              src={entry.snoovatarUrl}
                              alt={entry.username}
                              className="h-5 w-5 rounded-full border border-[#1b110a] object-cover"
                            />
                          ) : (
                            <span
                              className="inline-block h-3 w-3 rounded-full border border-[#1b110a]"
                              style={{ backgroundColor: entry.avatarColor }}
                            />
                          )}
                          <span className="truncate max-w-[175px] font-semibold text-black">{entry.username}</span>
                          {entry.isCurrentUser && (
                            <span className="rounded bg-[#ff4500] px-1.5 py-0.5 text-[9px] font-bold text-white">
                              YOU
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums text-black">
                        {tab === 'boss_hunt'
                          ? entry.won && entry.clearTimeSeconds !== undefined
                            ? `${entry.clearTimeSeconds.toFixed(2)}s`
                            : `${entry.score.toLocaleString()} dmg`
                          : `${entry.score.toLocaleString()} dmg`}
                      </td>
                    </tr>
                  );
                })}
                {currentUserEntry && currentUserRank && (
                  <tr className="border-t-2 border-[#1b110a] bg-[#ffe8a3] font-bold text-black">
                    <td className="px-3 py-2 font-bold text-black">#{currentUserRank}</td>
                    <td className="px-2 py-2 text-black">
                      <div className="flex items-center gap-2">
                        {currentUserEntry.snoovatarUrl ? (
                          <img
                            src={currentUserEntry.snoovatarUrl}
                            alt={currentUserEntry.username}
                            className="h-5 w-5 rounded-full border border-[#1b110a] object-cover"
                          />
                        ) : (
                          <span
                            className="inline-block h-3 w-3 rounded-full border border-[#1b110a]"
                            style={{ backgroundColor: currentUserEntry.avatarColor }}
                          />
                        )}
                        <span className="truncate max-w-[175px] font-semibold text-black">
                          {currentUserEntry.username}
                        </span>
                        <span className="rounded bg-[#ff4500] px-1.5 py-0.5 text-[9px] font-bold text-white">
                          YOU
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right font-bold tabular-nums text-black">
                      {tab === 'boss_hunt'
                        ? currentUserEntry.won && currentUserEntry.clearTimeSeconds !== undefined
                          ? `${currentUserEntry.clearTimeSeconds.toFixed(2)}s`
                          : `${currentUserEntry.score.toLocaleString()} dmg`
                        : `${currentUserEntry.score.toLocaleString()} dmg`}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#7a5838]">
          <span>Server-verified rankings</span>
          <span className="font-semibold">
            {source === 'devvit-redis'
              ? `Live Reddit Board · ${totalSlays.toLocaleString()} slain today`
              : 'Local Preview Mode'}
          </span>
        </div>
      </div>
    </div>
  );
};
