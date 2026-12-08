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
    <div className="touch-pan-y absolute inset-0 z-10 flex flex-col bg-gradient-to-b from-[#1b110a]/55 via-transparent to-[#1b110a]/65 sm:bg-gradient-to-r sm:from-[#1b110a]/70 sm:via-[#1b110a]/20 sm:to-transparent p-[clamp(0.5rem,1.6vmin,1.25rem)] overflow-y-auto">
      <div className="flex w-full sm:w-[58%] flex-1 flex-col items-stretch justify-between sm:justify-start gap-[clamp(0.45rem,1.3vh,1rem)] sm:pb-[7vh]">
        {/* TOP COMPACT MENU BAR */}
        <div className="flex w-full flex-wrap items-center justify-between sm:justify-start gap-[clamp(0.35rem,0.9vmin,0.75rem)] shrink-0">
          <div className="flex items-center gap-1.5">
            <div className="cartoon-card rounded-lg bg-[#e0483e] px-[clamp(0.5rem,1.2vmin,0.9rem)] py-[clamp(0.2rem,0.5vmin,0.35rem)]">
              <span className="font-display text-[clamp(0.85rem,2vmin,1.25rem)] tracking-wider text-[#fff4d4]">
                DAILY BOSS BLITZ
              </span>
            </div>

            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="cartoon-btn rounded-lg bg-[#ffe078] px-[clamp(0.5rem,1.2vmin,0.85rem)] py-[clamp(0.2rem,0.5vmin,0.35rem)] font-display text-[clamp(0.7rem,1.6vmin,1rem)] text-[#1b110a]"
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
          <div className="flex items-center gap-1.5 rounded-md bg-[#1b110a]/85 px-2 py-0.5 text-[clamp(0.6rem,1.25vmin,0.8rem)] font-bold text-[#ffe082] border border-[#ffe082]/35">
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

        {/* DYNAMICALLY SIZED MENU PANEL: upper boss-name box + open backdrop + lower controls box */}
        <div className="flex w-full sm:flex-1 sm:max-h-[82%] flex-col items-stretch justify-between gap-[clamp(0.45rem,1.3vh,0.9rem)] mt-auto sm:mt-0 min-h-0">
          {/* UPPER BOX: Centered Boss Name Header */}
          <div className="cartoon-card flex w-full shrink-0 flex-col items-center justify-center rounded-2xl bg-[#fff4d8]/24 backdrop-blur-[2px] px-[clamp(0.75rem,2.1vmin,1.5rem)] py-[clamp(0.55rem,1.6vmin,1.1rem)] text-center text-[#1b110a] gap-[clamp(0.2rem,0.6vh,0.45rem)]">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="rounded-full bg-[#1b110a]/85 px-2.5 py-0.5 text-[clamp(0.65rem,1.4vmin,0.9rem)] font-bold uppercase tracking-widest text-[#ffe57f]">
                {isChoiceDayActive ? 'DAY 5' : schedule.dayName}
              </span>
              <span className="rounded-full bg-[#1b110a]/85 px-2.5 py-0.5 text-[clamp(0.625rem,1.35vmin,0.85rem)] font-bold text-[#ffe57f]">
                {boss.themeName}
              </span>
            </div>
            <h1 className="w-full truncate font-display text-[clamp(2rem,6.4vmin,4.5rem)] leading-none tracking-wider text-[#ffe066] cartoon-text-shadow">
              {boss.name}
            </h1>
          </div>

          {/* LOWER SECTION: Controls Box (2 Mode Buttons on top + Boss Selection underneath) + 5-Day Strip */}
          <div className="flex w-full shrink-0 flex-col gap-[clamp(0.45rem,1.2vh,0.85rem)]">
            <div className="cartoon-card flex w-full flex-col rounded-2xl bg-[#fff4d8]/24 backdrop-blur-[2px] p-[clamp(0.6rem,1.9vmin,1.35rem)] text-[#1b110a] gap-[clamp(0.45rem,1.2vh,0.85rem)]">
              {/* Two Dynamic Mode Selection Buttons */}
              <div className="grid grid-cols-2 gap-[clamp(0.5rem,1.4vmin,1rem)]">
                <button
                  type="button"
                  onClick={(e) => onStartMode('boss_hunt', e)}
                  className="cartoon-btn group flex flex-col items-center justify-center gap-[clamp(0.2rem,0.7vmin,0.45rem)] rounded-xl bg-gradient-to-b from-[#ffce52] to-[#f09b24] px-[clamp(0.6rem,1.8vmin,1.25rem)] py-[clamp(0.55rem,1.7vh,1.15rem)] text-center text-[#1b110a]"
                >
                  <div className="flex w-full items-center justify-center gap-1.5">
                    <span className="font-display text-[clamp(1.1rem,3.1vmin,2.1rem)] leading-none tracking-wide">
                      BOSS HUNT
                    </span>
                    <span className="shrink-0 rounded bg-[#1b110a] px-1.5 py-0.5 text-[clamp(0.52rem,1.15vmin,0.75rem)] font-bold text-[#ffe078]">
                      2 PHASES
                    </span>
                  </div>
                  <p className="text-[clamp(0.62rem,1.45vmin,0.95rem)] font-bold leading-tight text-[#3d220a]">
                    {BOSS_TOTAL_HP.toLocaleString()} HP · Speedrun
                  </p>
                </button>

                <button
                  type="button"
                  onClick={(e) => onStartMode('endless_fury', e)}
                  className="cartoon-btn group flex flex-col items-center justify-center gap-[clamp(0.2rem,0.7vmin,0.45rem)] rounded-xl bg-gradient-to-b from-[#f05848] to-[#c42c23] px-[clamp(0.6rem,1.8vmin,1.25rem)] py-[clamp(0.55rem,1.7vh,1.15rem)] text-center text-white"
                >
                  <div className="flex w-full items-center justify-center gap-1.5">
                    <span className="font-display text-[clamp(1.1rem,3.1vmin,2.1rem)] leading-none tracking-wide">
                      ENDLESS FURY
                    </span>
                    <span className="shrink-0 rounded bg-[#1b110a] px-1.5 py-0.5 text-[clamp(0.52rem,1.15vmin,0.75rem)] font-bold text-[#ff8f6b]">
                      SCORE
                    </span>
                  </div>
                  <p className="text-[clamp(0.62rem,1.45vmin,0.95rem)] font-semibold leading-tight text-[#ffe8dc]">
                    Immortal · Max DMG
                  </p>
                </button>
              </div>

              {/* DAY 5 PLAYER'S CHOICE BOSS SELECTOR (underneath the two mode buttons) */}
              {isChoiceDayActive && (
                <div className="rounded-xl border-2 border-[#1b110a] bg-[#241810]/95 p-[clamp(0.3rem,0.9vmin,0.6rem)]">
                  <div className="grid grid-cols-4 gap-[clamp(0.25rem,0.8vmin,0.55rem)]">
                    {BOSS_CONFIGS.map((b) => {
                      const isPicked = selectedBossId === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => onChooseDay5Boss(b.id)}
                          className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-[clamp(0.35rem,1.1vh,0.7rem)] text-[clamp(0.7rem,1.6vmin,1rem)] font-bold border-2 transition ${
                            isPicked
                              ? 'border-[#ffe55c] bg-[#ffe066] text-[#1b110a]'
                              : 'border-[#1b110a] bg-[#36261c] text-[#fff2d6] hover:bg-[#4c3628]'
                          }`}
                        >
                          <span
                            className="inline-block h-[clamp(0.45rem,1vmin,0.65rem)] w-[clamp(0.45rem,1vmin,0.65rem)] shrink-0 rounded-full border border-[#1b110a]"
                            style={{ backgroundColor: b.badgeColor }}
                          />
                          <span className="truncate">{b.name.split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* DYNAMIC 5-DAY CYCLE STRIP */}
          <div className="cartoon-card shrink-0 w-full rounded-xl bg-[#241810]/90 p-[clamp(0.35rem,1vmin,0.7rem)]">
            <div className="grid grid-cols-5 gap-[clamp(0.25rem,0.8vmin,0.55rem)]">
              {schedule.cycleOrder.map((bId, idx) => {
                const isPast = idx < effectiveDayIndex;
                const isToday = idx === effectiveDayIndex;
                const isChoiceSlot = bId === null;
                const cfg = isChoiceSlot ? (isToday ? boss : null) : getBossConfig(bId);
                const isSelected = !isChoiceSlot && selectedBossId === bId;

                return (
                  <div
                    key={idx}
                    className={`flex flex-col items-center justify-center rounded-lg px-1 py-[clamp(0.3rem,1vh,0.65rem)] text-center border transition ${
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
                    <div className="flex items-center gap-0.5 text-[clamp(0.55rem,1.2vmin,0.8rem)] font-bold uppercase leading-none">
                      <span>D{idx + 1}</span>
                      {isPast && <span className="text-[#72d665]">✓</span>}
                      {isToday && <span className="text-[#ffe55c]">★</span>}
                    </div>
                    <div className="mt-1 w-full truncate text-[clamp(0.65rem,1.4vmin,0.9rem)] font-semibold leading-none">
                      {isChoiceSlot ? (isToday && cfg ? cfg.name.split(' ')[0] : 'Pick') : cfg!.name.split(' ')[0]}
                    </div>
                  </div>
                );
              })}
            </div>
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
