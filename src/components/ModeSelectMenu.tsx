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
  onStartMode: (mode: GameMode, event?: React.MouseEvent<HTMLButtonElement>) => void;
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
    <div className="touch-pan-y absolute inset-0 z-10 flex flex-col bg-gradient-to-b from-[#1b110a]/55 via-transparent to-[#1b110a]/65 sm:bg-gradient-to-r sm:from-[#1b110a]/70 sm:via-[#1b110a]/20 sm:to-transparent p-2 sm:p-2.5 overflow-y-auto">
      <div className="flex w-full flex-1 flex-col items-start justify-between sm:justify-start sm:max-w-[325px] gap-1">
        {/* TOP-LEFT COMPACT MENU BAR */}
        <div className="flex w-full flex-wrap items-center justify-between sm:justify-start gap-1">
          <div className="flex items-center gap-1">
            <div className="cartoon-card rounded-lg bg-[#e0483e] px-2 py-0.5">
              <span className="font-display text-sm sm:text-base tracking-wider text-[#fff4d4]">
                DAILY BOSS BLITZ
              </span>
            </div>

            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="cartoon-btn rounded-lg bg-[#ffe078] px-2 py-0.5 font-display text-[11px] sm:text-xs text-[#1b110a]"
            >
              🏆 BOARD
            </button>
          </div>

          <VolumeControl
            volume={volume}
            muted={muted}
            onVolumeChange={onVolumeChange}
            onToggleMute={onToggleMute}
          />

          {/* Compact Streak + Timer Pill */}
          <div className="flex items-center gap-1 rounded-md bg-[#1b110a]/85 px-1.5 py-0.5 text-[9px] font-bold text-[#ffe082] border border-[#ffe082]/35">
            {profile.currentStreak > 0 && (
              <span className="text-[#ff9c47]">🔥 {profile.currentStreak}d</span>
            )}
            {profile.slainToday && (
              <span className="rounded bg-[#52a845] px-1 text-[8px] text-white">✓</span>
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

        {/* BOTTOM DOCK ON MOBILE (leaves entire center open to see the boss!) / TOP-LEFT PANEL ON DESKTOP */}
        <div className="flex w-full flex-col items-start gap-1 mt-auto sm:mt-0">
          {/* ULTRA-COMPACT BOSS MENU CARD */}
          <div className="cartoon-card w-full rounded-xl bg-[#fff4d8]/92 sm:bg-[#fff4d8]/95 p-1.5 sm:p-2 text-[#1b110a]">
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <h1 className="truncate font-display text-lg sm:text-2xl leading-none text-[#ffe066] cartoon-text-shadow">
                  {boss.name}
                </h1>
                <span className="hidden sm:inline-block truncate text-[8px] font-bold uppercase tracking-wider text-[#9c441c]">
                  {isChoiceDayActive ? 'DAY 5' : schedule.dayName}
                </span>
              </div>
              <span className="shrink-0 rounded-full bg-[#1b110a] px-1.5 py-0.5 text-[8px] font-bold text-[#ffe57f]">
                {boss.themeName}
              </span>
            </div>

            {/* DAY 5 PLAYER'S CHOICE BOSS SELECTOR */}
            {isChoiceDayActive && (
              <div className="mt-1 sm:mt-1.5 rounded-lg border border-[#1b110a] bg-[#241810] p-1">
                <div className="grid grid-cols-4 gap-1">
                  {BOSS_CONFIGS.map((b) => {
                    const isPicked = selectedBossId === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => onChooseDay5Boss(b.id)}
                        className={`flex items-center justify-center gap-1 rounded px-1 py-0.5 text-[9px] font-bold border transition ${
                          isPicked
                            ? 'border-[#ffe55c] bg-[#ffe066] text-[#1b110a]'
                            : 'border-[#1b110a] bg-[#36261c] text-[#fff2d6] hover:bg-[#4c3628]'
                        }`}
                      >
                        <span
                          className="inline-block h-1.5 w-1.5 shrink-0 rounded-full border border-[#1b110a]"
                          style={{ backgroundColor: b.badgeColor }}
                        />
                        <span className="truncate">{b.name.split(' ')[0]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Two Compact Mode Selection Buttons */}
            <div className="mt-1 sm:mt-1.5 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={(e) => onStartMode('boss_hunt', e)}
                className="cartoon-btn group flex flex-col items-start rounded-lg bg-gradient-to-b from-[#ffce52] to-[#f09b24] px-2 py-1 sm:py-1.5 text-left text-[#1b110a]"
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="font-display text-sm sm:text-base leading-none tracking-wide">BOSS HUNT</span>
                  <span className="rounded bg-[#1b110a] px-1 py-0.2 text-[7px] font-bold text-[#ffe078]">
                    2 PHASES
                  </span>
                </div>
                <p className="mt-0.5 text-[8px] sm:text-[9px] font-semibold leading-tight text-[#3d220a]">
                  {BOSS_TOTAL_HP.toLocaleString()} HP · Speedrun
                </p>
              </button>

              <button
                type="button"
                onClick={(e) => onStartMode('endless_fury', e)}
                className="cartoon-btn group flex flex-col items-start rounded-lg bg-gradient-to-b from-[#f05848] to-[#c42c23] px-2 py-1 sm:py-1.5 text-left text-white"
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="font-display text-sm sm:text-base leading-none tracking-wide">ENDLESS FURY</span>
                  <span className="rounded bg-[#1b110a] px-1 py-0.2 text-[7px] font-bold text-[#ff8f6b]">
                    SCORE
                  </span>
                </div>
                <p className="mt-0.5 text-[8px] sm:text-[9px] font-medium leading-tight text-[#ffe8dc]">
                  Immortal · Max DMG
                </p>
              </button>
            </div>
          </div>

          {/* SLIM 5-DAY CYCLE STRIP */}
          <div className="cartoon-card w-full rounded-lg bg-[#241810]/90 px-1.5 py-0.5 sm:py-1">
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
                    className={`flex flex-col items-center justify-center rounded px-0.5 py-0.5 text-center border transition ${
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
                    <div className="flex items-center gap-0.5 text-[7px] font-bold uppercase leading-none">
                      <span>D{idx + 1}</span>
                      {isPast && <span className="text-[#72d665]">✓</span>}
                      {isToday && <span className="text-[#ffe55c]">★</span>}
                    </div>
                    <div className="mt-0.5 w-full truncate text-[8px] font-semibold leading-none">
                      {isChoiceSlot ? (isToday && cfg ? cfg.name.split(' ')[0] : 'Pick') : cfg!.name.split(' ')[0]}
                    </div>
                  </div>
                );
              })}
            </div>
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
