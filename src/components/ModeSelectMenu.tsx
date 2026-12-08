import React from 'react';
import { BOSS_CONFIGS, getBossConfig } from '../game/bosses';
import { BOSS_TOTAL_HP, BossId, DailyScheduleInfo, GameMode, PlayerProfileInfo } from '../game/types';
import { VolumeControl } from './VolumeControl';

interface ModeSelectMenuProps {
  schedule: DailyScheduleInfo;
  profile: PlayerProfileInfo;
  selectedBossId: BossId;
  isDevOverride: boolean;
  isChoiceDayActive: boolean;
  simulateDay5: boolean;
  volume: number;
  muted: boolean;
  onStartMode: (mode: GameMode) => void;
  onOpenLeaderboard: () => void;
  onVolumeChange: (nextVolume: number) => void;
  onToggleMute: () => void;
  onChooseDay5Boss: (bossId: BossId) => void;
  onToggleSimulateDay5: () => void;
  onSelectDevBoss: (bossId: BossId | null) => void;
}

export const ModeSelectMenu: React.FC<ModeSelectMenuProps> = ({
  schedule,
  profile,
  selectedBossId,
  isDevOverride,
  isChoiceDayActive,
  simulateDay5,
  volume,
  muted,
  onStartMode,
  onOpenLeaderboard,
  onVolumeChange,
  onToggleMute,
  onChooseDay5Boss,
  onToggleSimulateDay5: _onToggleSimulateDay5,
  onSelectDevBoss: _onSelectDevBoss,
}) => {
  const boss = getBossConfig(selectedBossId);
  const effectiveDayIndex = simulateDay5 ? 4 : schedule.dayIndex;

  return (
    <div className="touch-pan-y absolute inset-0 z-10 flex flex-col bg-gradient-to-r from-[#1b110a]/78 via-[#1b110a]/28 to-transparent p-2 sm:p-3 overflow-y-auto">
      <div className="flex w-full max-w-[355px] sm:max-w-[385px] flex-col items-start gap-1.5">
        {/* TOP-LEFT COMPACT MENU BAR */}
        <div className="flex w-full flex-wrap items-center justify-start gap-1.5">
          <div className="cartoon-card rounded-lg bg-[#e0483e] px-2 py-0.5">
            <span className="font-display text-sm sm:text-lg tracking-wider text-[#fff4d4]">
              DAILY BOSS BLITZ
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="cartoon-btn rounded-lg bg-[#ffe078] px-2 py-1 font-display text-xs text-[#1b110a]"
          >
            🏆 BOARD
          </button>

          <VolumeControl
            volume={volume}
            muted={muted}
            onVolumeChange={onVolumeChange}
            onToggleMute={onToggleMute}
          />

          {/* Live Streak + Community Slay Counter */}
          <div className="flex items-center gap-1.5 rounded-md bg-[#1b110a]/85 px-2 py-0.5 text-[10px] font-bold text-[#ffe082] border border-[#ffe082]/35">
            {profile.currentStreak > 0 && (
              <span className="text-[#ff9c47]">🔥 {profile.currentStreak}d</span>
            )}
            {profile.slainToday && (
              <span className="rounded bg-[#52a845] px-1 py-0.2 text-[9px] text-white">
                ✓ SLAIN
              </span>
            )}
            <span>
              {schedule.cycleLabel} · {schedule.countdownFormatted}
            </span>
            {profile.communitySlaysToday > 0 && (
              <span className="text-[#6bf0ff]">
                ⚔️ {profile.communitySlaysToday.toLocaleString()}
              </span>
            )}
          </div>
        </div>

        {/* COMPACT TOP-LEFT BOSS SPOTLIGHT CARD */}
        <div className="cartoon-card w-full rounded-xl bg-[#fff4d8]/95 p-2.5 text-[#1b110a]">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full border border-[#1b110a]"
                style={{ backgroundColor: boss.badgeColor }}
              />
              <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[#9c441c]">
                {isChoiceDayActive
                  ? `DAY 5 · PLAYER'S CHOICE (${schedule.dateKey})`
                  : `${schedule.dayName} · ${schedule.dateKey}`}
              </span>
            </div>
            <span className="rounded-full bg-[#1b110a] px-2 py-0.5 text-[9px] font-bold text-[#ffe57f]">
              {boss.themeName}
            </span>
          </div>

          <h1 className="mt-0.5 font-display text-2xl sm:text-3xl leading-none text-[#ffe066] cartoon-text-shadow">
            {boss.name}
          </h1>
          <p className="mt-0.5 text-[10px] sm:text-[11px] font-bold leading-tight text-[#5e3b1e]">
            {boss.title} · <span className="italic font-medium">{boss.tagline}</span>
          </p>

          {/* DAY 5 PLAYER'S CHOICE BOSS SELECTOR */}
          {isChoiceDayActive && (
            <div className="mt-2 rounded-lg border-2 border-[#1b110a] bg-[#241810] p-1.5">
              <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-[#ffe55c] mb-1 px-0.5">
                <span>★ CHOOSE ANY BOSS</span>
                <span className="text-[#6bf0ff]">YOUR PICK</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {BOSS_CONFIGS.map((b) => {
                  const isPicked = selectedBossId === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onChooseDay5Boss(b.id)}
                      className={`flex items-center justify-center gap-1 rounded-md border px-1 py-1 text-[10px] font-bold transition ${
                        isPicked
                          ? 'border-[#ffe55c] bg-[#ffe066] text-[#1b110a] shadow-sm'
                          : 'border-[#1b110a] bg-[#36261c] text-[#fff2d6] hover:bg-[#4c3628]'
                      }`}
                    >
                      <span
                        className="inline-block h-2 w-2 shrink-0 rounded-full border border-[#1b110a]"
                        style={{ backgroundColor: b.badgeColor }}
                      />
                      <span className="truncate">{b.name.split(' ')[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Two Compact Mode Selection Cards */}
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onStartMode('boss_hunt')}
              className="cartoon-btn group flex flex-col items-start rounded-lg bg-gradient-to-b from-[#ffce52] to-[#f09b24] p-2 text-left text-[#1b110a]"
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="font-display text-base sm:text-lg leading-none tracking-wide">BOSS HUNT</span>
                <span className="rounded bg-[#1b110a] px-1 py-0.5 text-[8px] font-bold text-[#ffe078]">
                  2 PHASES
                </span>
              </div>
              <p className="mt-1 text-[9px] sm:text-[10px] font-semibold leading-tight text-[#3d220a]">
                {BOSS_TOTAL_HP.toLocaleString()} HP. Fastest knockout!
              </p>
            </button>

            <button
              type="button"
              onClick={() => onStartMode('endless_fury')}
              className="cartoon-btn group flex flex-col items-start rounded-lg bg-gradient-to-b from-[#f05848] to-[#c42c23] p-2 text-left text-white"
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="font-display text-base sm:text-lg leading-none tracking-wide">ENDLESS FURY</span>
                <span className="rounded bg-[#1b110a] px-1 py-0.5 text-[8px] font-bold text-[#ff8f6b]">
                  SCORE
                </span>
              </div>
              <p className="mt-1 text-[9px] sm:text-[10px] font-medium leading-tight text-[#ffe8dc]">
                Immortal boss! Max damage!
              </p>
            </button>
          </div>
        </div>

        {/* COMPACT 5-DAY BOSS CYCLE TRACKER (tucked cleanly under top-left card) */}
        <div className="cartoon-card w-full rounded-lg bg-[#241810]/90 px-2 py-1.5">
          <div className="flex items-center justify-between text-[9px] font-bold text-[#f7d99c] mb-1">
            <span>5-DAY CYCLE · DAY 5 = YOUR CHOICE</span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {schedule.cycleOrder.map((bId, idx) => {
              const isPast = idx < effectiveDayIndex;
              const isToday = idx === effectiveDayIndex;
              const isChoiceSlot = bId === null;
              const cfg = isChoiceSlot ? (isToday ? boss : null) : getBossConfig(bId);
              const isSelected = !isChoiceSlot && selectedBossId === bId;

              return (
                <div
                  key={idx}
                  className={`flex flex-col items-center justify-center rounded-md px-1 py-1 text-center border transition ${
                    isToday
                      ? isChoiceSlot
                        ? 'border-[#6bf0ff] bg-[#1e3a47] text-[#fff6d6]'
                        : 'border-[#ffe55c] bg-[#4a2f16] text-[#fff6d6]'
                      : isPast
                        ? 'border-[#1b110a] bg-[#2e2017]/80 text-[#b89b7e]'
                        : isChoiceSlot
                          ? 'border-[#ffe55c]/45 bg-[#261a14]/90 text-[#ffe58f]'
                          : 'border-[#1b110a] bg-[#1a110b]/80 text-[#d4bc9e]'
                  } ${isSelected && isDevOverride && !simulateDay5 ? 'ring-1 ring-[#6bf0ff]' : ''}`}
                >
                  <div className="flex items-center gap-0.5 text-[8px] font-bold uppercase">
                    <span>D{idx + 1}</span>
                    {isPast && <span className="text-[#72d665]">✓</span>}
                    {isToday && <span className="text-[#ffe55c]">★</span>}
                  </div>
                  {isChoiceSlot ? (
                    <div className="mt-0.5 w-full truncate text-[8px] font-semibold">
                      {isToday && cfg ? cfg.name.split(' ')[0] : 'Pick'}
                    </div>
                  ) : (
                    <div className="mt-0.5 w-full truncate text-[8px] font-semibold">
                      {cfg!.name.split(' ')[0]}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Optional signed-in Reddit badge at bottom-right out of the boss's way */}
      {profile.authenticated && (
        <div className="hidden lg:flex fixed right-3 bottom-3 items-center gap-2 rounded-lg bg-[#1b110a]/80 px-2.5 py-1 text-[11px] text-[#ffeec7] border border-[#ffeec7]/25">
          {profile.snoovatarUrl && (
            <img
              src={profile.snoovatarUrl}
              alt={profile.displayName}
              className="h-5 w-5 rounded-full border border-[#ffe57f] bg-[#2a1c12] object-cover"
            />
          )}
          <div className="text-right leading-tight">
            <div className="font-bold text-[#ffe57f]">{profile.displayName}</div>
            <div className="text-[9px] text-[#ffecc7]/80">
              Streak: {profile.bestStreak}d · Slays: {profile.totalSlays}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
