import React, { useEffect, useState } from 'react';
import { getBossConfig } from '../game/bosses';
import { BossId, GameMode, LeaderboardEntry, LeaderboardScope, PlayerProfile } from '../game/types';
import { leaderboardService } from '../services/leaderboard';

interface LeaderboardModalProps {
  open: boolean;
  bossId: BossId;
  dateKey: string;
  initialMode: GameMode;
  username: string;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  open,
  bossId,
  dateKey,
  initialMode,
  username,
  onClose,
}) => {
  const [scope, setScope] = useState<LeaderboardScope>('daily');
  const [tab, setTab] = useState<GameMode>(initialMode);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [source, setSource] = useState<'local-mock' | 'devvit-redis'>('local-mock');
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setTab(initialMode);
  }, [initialMode, open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      leaderboardService.getLeaderboard({ scope, mode: tab, bossId, dateKey, limit: 12, username }),
      leaderboardService.getProfile(username),
    ])
      .then(([res, prof]) => {
        if (!cancelled) {
          setEntries(res.entries);
          setSource(res.source);
          setProfile(prof);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, scope, tab, bossId, dateKey, username]);

  if (!open) return null;

  const boss = getBossConfig(bossId);

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#140c06]/80 p-3 backdrop-blur-[2px]">
      <div className="cartoon-card flex max-h-full w-full max-w-lg flex-col rounded-2xl bg-[#fff3d6] p-4 sm:p-5 text-[#1b110a]">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9c441c]">
              {scope === 'daily' ? `DAILY RANKINGS · ${dateKey} UTC` : 'ALL-TIME HALL OF FAME'}
            </span>
            <h2 className="font-display text-3xl leading-none text-[#e0483e]">
              {boss.name} BOARD
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cartoon-btn rounded-xl bg-[#e8d5b5] px-3 py-1 font-display text-lg text-[#1b110a]"
          >
            ✕
          </button>
        </div>

        {/* Scope Toggle (Daily vs All-Time) */}
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setScope('daily')}
            className={`rounded-lg border-2 border-[#1b110a] py-1 text-xs font-bold uppercase tracking-wide ${
              scope === 'daily' ? 'bg-[#1b110a] text-[#ffe58f]' : 'bg-[#f5e6c8] text-[#5c3d22]'
            }`}
          >
            TODAY ({dateKey})
          </button>
          <button
            type="button"
            onClick={() => setScope('all_time')}
            className={`rounded-lg border-2 border-[#1b110a] py-1 text-xs font-bold uppercase tracking-wide ${
              scope === 'all_time' ? 'bg-[#1b110a] text-[#ffe58f]' : 'bg-[#f5e6c8] text-[#5c3d22]'
            }`}
          >
            ALL-TIME
          </button>
        </div>

        {/* Pilot Profile Stats Strip */}
        {profile && (
          <div className="mt-2 grid grid-cols-4 gap-1.5 rounded-xl border-2 border-[#1b110a] bg-[#f7e7c6] px-2.5 py-1.5 text-center text-[11px]">
            <div>
              <div className="font-bold text-[#9c441c]">WINS / RUNS</div>
              <div className="font-display text-sm text-[#1b110a]">
                {profile.totalWins}/{profile.totalRuns}
              </div>
            </div>
            <div>
              <div className="font-bold text-[#9c441c]">BOSSES</div>
              <div className="font-display text-sm text-[#1b110a]">{profile.bossesBeaten.length}/7</div>
            </div>
            <div>
              <div className="font-bold text-[#9c441c]">BEST STREAK</div>
              <div className="font-display text-sm text-[#1b110a]">{profile.bestStreak}d</div>
            </div>
            <div>
              <div className="font-bold text-[#9c441c]">BEST ENDLESS</div>
              <div className="font-display text-sm text-[#1b110a]">
                {profile.bestEndlessDamage.toLocaleString()}
              </div>
            </div>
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
        <div className="mt-3 flex-1 overflow-y-auto rounded-xl border-2 border-[#1b110a] bg-[#fffaf0]">
          {loading ? (
            <div className="py-10 text-center text-sm font-bold text-[#7a5838]">
              Loading daily scores...
            </div>
          ) : entries.length === 0 ? (
            <div className="py-10 text-center text-sm font-bold text-[#7a5838]">
              No runs recorded yet. Be the first ace!
            </div>
          ) : (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="sticky top-0 bg-[#1b110a] text-[#ffe58f]">
                <tr>
                  <th className="px-3 py-2 w-12">#</th>
                  <th className="px-2 py-2">Pilot</th>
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
                      className={`border-b border-[#e6d5b8] ${
                        entry.isCurrentUser ? 'bg-[#ffe8a3] font-bold' : idx % 2 === 0 ? 'bg-white' : 'bg-[#fdf6e7]'
                      }`}
                    >
                      <td className="px-3 py-2 font-bold">{medal}</td>
                      <td className="px-2 py-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-block h-3 w-3 rounded-full border border-[#1b110a]"
                            style={{ backgroundColor: entry.avatarColor }}
                          />
                          <span className="truncate max-w-[175px]">{entry.username}</span>
                          {entry.isCurrentUser && (
                            <span className="rounded bg-[#ff4500] px-1.5 py-0.5 text-[9px] font-bold text-white">
                              YOU
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums">
                        {tab === 'boss_hunt'
                          ? entry.won && entry.clearTimeSeconds !== undefined
                            ? `${entry.clearTimeSeconds.toFixed(2)}s`
                            : `${entry.score.toLocaleString()} dmg`
                          : `${entry.score.toLocaleString()} dmg`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#7a5838]">
          <span>Anti-cheat DPS verification active</span>
          <span className="font-semibold">
            {source === 'devvit-redis' ? 'Devvit Redis Live' : 'Local Dev Storage'}
          </span>
        </div>
      </div>
    </div>
  );
};
