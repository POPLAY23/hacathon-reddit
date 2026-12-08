import React, { useState } from 'react';
import { BOSS_CONFIGS, getBossConfig } from '../game/bosses';
import { DAY_NAMES } from '../game/dailyScheduler';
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
  onToggleSimulateDay5,
  onSelectDevBoss,
}) => {
  const [showDevBar, setShowDevBar] = useState(false);
  const boss = getBossConfig(selectedBossId);
  const effectiveDayIndex = simulateDay5 ? 4 : schedule.dayIndex;
  const isDevBuild = import.meta.env.DEV;

  return (
    <div className="touch-pan-y absolute inset-0 z-10 flex flex-col bg-gradient-to-r from-[#1b110a]/90 via-[#1b110a]/64 to-[#1b110a]/30 p-2.5 sm:p-5 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-between gap-2">
        {/* TOP HEADER BAR */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div className="cartoon-card rounded-xl bg-[#e0483e] px-2.5 sm:px-3 py-0.5 sm:py-1">
              <span className="font-display text-lg sm:text-3xl tracking-wider text-[#fff4d4]">
                DAILY BOSS BLITZ
              </span>
            </div>

            {/* Live Streak + Community Slay Counter */}
            <div className="flex items-center gap-1.5 rounded-lg bg-[#1b110a]/85 px-2 py-1 text-[10px] sm:text-xs font-bold text-[#ffe082] border border-[#ffe082]/35">
              {profile.currentStreak > 0 && (
                <span className="text-[#ff9c47]">🔥 {profile.currentStreak}d</span>
              )}
              {profile.slainToday && (
                <span className="rounded bg-[#52a845] px-1.5 py-0.5 text-[9px] sm:text-[10px] text-white">
                  ✓ SLAIN
                </span>
              )}
              <span className="hidden md:inline">
                {schedule.cycleLabel} · Next in {schedule.countdownFormatted}
              </span>
              {profile.communitySlaysToday > 0 && (
                <span className="text-[#6bf0ff]">
                  ⚔️ {profile.communitySlaysToday.toLocaleString()} slain today
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="cartoon-btn rounded-xl bg-[#ffe078] px-2.5 sm:px-3 py-1 sm:py-1.5 font-display text-xs sm:text-base text-[#1b110a]"
            >
              🏆 <span className="hidden sm:inline">LEADERBOARD</span>
              <span className="sm:hidden">BOARD</span>
            </button>
            <VolumeControl
              volume={volume}
              muted={muted}
              onVolumeChange={onVolumeChange}
              onToggleMute={onToggleMute}
            />
            {isDevBuild && (
              <button
                type="button"
                onClick={() => setShowDevBar((v) => !v)}
                className={`cartoon-btn rounded-xl px-2.5 py-1.5 text-xs font-bold ${
                  showDevBar || isDevOverride
                    ? 'bg-[#6bf0ff] text-[#1b110a]'
                    : 'bg-[#36261c] text-[#ffe5a8]'
                }`}
                title="Local developer boss preview toggle"
              >
                Dev
              </button>
            )}
          </div>
        </div>

        {/* LOCAL DEV-ONLY BOSS PICKER (Stripped completely in production Reddit builds) */}
        {isDevBuild && showDevBar && (
          <div className="cartoon-card rounded-xl bg-[#1f1610]/95 p-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold uppercase tracking-wider text-[#6bf0ff] mr-1">
                Dev Preview:
              </span>
              <button
                type="button"
                onClick={() => onSelectDevBoss(null)}
                className={`rounded-lg px-2 py-1 font-bold border border-[#1b110a] ${
                  !isDevOverride
                    ? 'bg-[#ffe078] text-[#1b110a]'
                    : 'bg-[#3b2a1e] text-[#f5deb3] hover:bg-[#4d3728]'
                }`}
              >
                Today ({schedule.isPlayerChoiceDay ? 'Day 5 Choice' : `#${schedule.todayBossId + 1}`})
              </button>
              <button
                type="button"
                onClick={onToggleSimulateDay5}
                className={`rounded-lg px-2 py-1 font-bold border border-[#1b110a] transition ${
                  simulateDay5
                    ? 'bg-[#ffe55c] text-[#1b110a]'
                    : 'bg-[#3b2a1e] text-[#ffe57f] hover:bg-[#523b2b]'
                }`}
              >
                ★ Day 5 (Choose Boss)
              </button>
              {BOSS_CONFIGS.map((b) => {
                const active = isDevOverride && !simulateDay5 && selectedBossId === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onSelectDevBoss(b.id)}
                    className={`rounded-lg px-2 py-1 font-semibold border border-[#1b110a] transition ${
                      active
                        ? 'bg-[#6bf0ff] text-[#1b110a]'
                        : 'bg-[#3b2a1e] text-[#fff2d6] hover:bg-[#523b2b]'
                    }`}
                  >
                    #{b.id + 1} {b.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* MIDDLE: TODAY'S BOSS SPOTLIGHT + MODE BUTTONS + COMPACT ONBOARDING */}
        <div className="my-auto grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-4 py-1 items-center">
          {/* Left Spotlight Card */}
          <div className="lg:col-span-7 flex flex-col gap-2">
            <div className="cartoon-card rounded-2xl bg-[#fff4d8]/95 p-3 sm:p-4 text-[#1b110a]">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-3 w-3 rounded-full border-2 border-[#1b110a]"
                    style={{ backgroundColor: boss.badgeColor }}
                  />
                  <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#9c441c]">
                    {isChoiceDayActive
                      ? `DAY 5 · PLAYER'S CHOICE (${schedule.dateKey})`
                      : `TODAY'S LEGEND (${schedule.dayName} · ${schedule.dateKey})`}
                  </span>
                </div>
                <span className="rounded-full bg-[#1b110a] px-2.5 py-0.5 text-[10px] sm:text-[11px] font-bold text-[#ffe57f]">
                  {boss.themeName}
                </span>
              </div>

              <h1 className="mt-1 font-display text-3xl sm:text-5xl leading-none text-[#ffe066] cartoon-text-shadow">
                {boss.name}
              </h1>
              <p className="text-xs sm:text-sm font-bold text-[#5e3b1e]">
                {boss.title} · <span className="italic font-medium">{boss.tagline}</span>
              </p>

              {/* Story Premise + Always-Visible Quick Onboarding Strip (works on 360px & 640px Reddit inline posts!) */}
              <div className="mt-2 rounded-xl border border-[#1b110a]/20 bg-[#f6e4be]/90 px-2.5 py-1.5 text-[10px] sm:text-[11px] font-semibold leading-snug text-[#4a2b12]">
                <div className="text-[#8f3812] font-bold">
                  🐉 Trapped in a dream on dragonback — defeat today&apos;s mythological boss to wake up!
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[#3d220a]">
                  <span>• <strong>Auto-Fire ON</strong></span>
                  <span>• Aim <strong className="text-[#0c6e85]">Blue Head (1.5× Crit)</strong></span>
                  <span>• Break glowing blocks for <strong>Buffs</strong></span>
                  <span>• <strong>WASD / Joystick</strong> + <strong>Shift/E</strong> Super</span>
                </div>
              </div>

              {/* DAY 5 PLAYER'S CHOICE BOSS SELECTOR */}
              {isChoiceDayActive && (
                <div className="mt-2 rounded-xl border-2 border-[#1b110a] bg-[#241810] p-2">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#ffe55c] mb-1.5 px-0.5">
                    <span>★ DAY 5 WILDCARD — CHOOSE ANY BOSS</span>
                    <span className="text-[#6bf0ff]">YOUR PICK</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {BOSS_CONFIGS.map((b) => {
                      const isPicked = selectedBossId === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => onChooseDay5Boss(b.id)}
                          className={`flex items-center justify-center gap-1.5 rounded-lg border-2 px-2 py-1.5 text-xs font-bold transition ${
                            isPicked
                              ? 'border-[#ffe55c] bg-[#ffe066] text-[#1b110a] shadow-sm'
                              : 'border-[#1b110a] bg-[#36261c] text-[#fff2d6] hover:bg-[#4c3628]'
                          }`}
                        >
                          <span
                            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-[#1b110a]"
                            style={{ backgroundColor: b.badgeColor }}
                          />
                          <span className="truncate">{b.name.split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Two Mode Selection Cards */}
              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onStartMode('boss_hunt')}
                  className="cartoon-btn group flex min-h-[54px] flex-col items-start rounded-xl bg-gradient-to-b from-[#ffce52] to-[#f09b24] p-2.5 sm:p-3 text-left text-[#1b110a]"
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="font-display text-xl sm:text-2xl tracking-wide">BOSS HUNT</span>
                    <span className="rounded-md bg-[#1b110a] px-1.5 py-0.5 text-[10px] font-bold text-[#ffe078]">
                      2 PHASES
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] sm:text-xs font-semibold leading-snug text-[#3d220a]">
                    {BOSS_TOTAL_HP.toLocaleString()} HP (5K + 10K Awakening). Race for the fastest knockout!
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onStartMode('endless_fury')}
                  className="cartoon-btn group flex min-h-[54px] flex-col items-start rounded-xl bg-gradient-to-b from-[#f05848] to-[#c42c23] p-2.5 sm:p-3 text-left text-white"
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="font-display text-xl sm:text-2xl tracking-wide">ENDLESS FURY</span>
                    <span className="rounded-md bg-[#1b110a] px-1.5 py-0.5 text-[10px] font-bold text-[#ff8f6b]">
                      SCORE MODE
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] sm:text-xs font-medium leading-snug text-[#ffe8dc]">
                    Immortal boss! Speed escalates every 15s. Deal max damage before 3 HP runs out!
                  </p>
                </button>
              </div>
            </div>
          </div>

          {/* Right spacer lets the animated boss shine through on wide viewports */}
          <div className="hidden lg:flex lg:col-span-5 flex-col items-end justify-end self-end gap-2">
            {profile.authenticated && (
              <div className="flex items-center gap-2 rounded-xl bg-[#1b110a]/80 px-3 py-1.5 text-xs text-[#ffeec7] border border-[#ffeec7]/25">
                {profile.snoovatarUrl && (
                  <img
                    src={profile.snoovatarUrl}
                    alt={profile.displayName}
                    className="h-6 w-6 rounded-full border border-[#ffe57f] bg-[#2a1c12] object-cover"
                  />
                )}
                <div className="text-right">
                  <div className="font-bold text-[#ffe57f]">{profile.displayName}</div>
                  <div className="text-[10px] text-[#ffecc7]/80">
                    Best Streak: {profile.bestStreak}d · Total Slays: {profile.totalSlays}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* BOTTOM: 5-DAY BOSS CYCLE TRACKER (4 ROTATING BOSSES + DAY 5 PLAYER CHOICE) */}
        <div className="cartoon-card rounded-xl bg-[#241810]/92 px-3 py-2">
          <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold text-[#f7d99c] mb-1.5">
            <span>5-DAY MYTHOLOGY CYCLE ({schedule.cycleLabel} · DAY 5 = YOUR CHOICE)</span>
            <span className="md:hidden text-[#ffe082]">Next in {schedule.countdownFormatted}</span>
          </div>
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {schedule.cycleOrder.map((bId, idx) => {
              const isPast = idx < effectiveDayIndex;
              const isToday = idx === effectiveDayIndex;
              const isChoiceSlot = bId === null;
              const cfg = isChoiceSlot ? (isToday ? boss : null) : getBossConfig(bId);
              const isSelected = !isChoiceSlot && selectedBossId === bId;

              return (
                <div
                  key={idx}
                  className={`flex flex-col items-center justify-center rounded-lg px-1.5 py-1.5 text-center border-2 transition ${
                    isToday
                      ? isChoiceSlot
                        ? 'border-[#6bf0ff] bg-[#1e3a47] text-[#fff6d6] shadow-inner'
                        : 'border-[#ffe55c] bg-[#4a2f16] text-[#fff6d6] shadow-inner'
                      : isPast
                        ? 'border-[#1b110a] bg-[#2e2017]/80 text-[#b89b7e]'
                        : isChoiceSlot
                          ? 'border-[#ffe55c]/45 bg-[#261a14]/90 text-[#ffe58f]'
                          : 'border-[#1b110a] bg-[#1a110b]/80 text-[#d4bc9e]'
                  } ${isSelected && isDevOverride && !simulateDay5 ? 'ring-2 ring-[#6bf0ff]' : ''}`}
                >
                  <div className="flex items-center gap-1 text-[9px] sm:text-[10px] font-bold uppercase">
                    <span>{DAY_NAMES[idx]}</span>
                    {isPast && <span className="text-[#72d665]">✓</span>}
                    {isToday && <span className="text-[#ffe55c]">★</span>}
                  </div>
                  {isChoiceSlot ? (
                    <>
                      <div
                        className="mt-0.5 flex h-3 w-3 items-center justify-center rounded-full border border-[#1b110a] text-[8px] font-black text-[#1b110a]"
                        style={{ backgroundColor: cfg ? cfg.badgeColor : '#ffe55c' }}
                      >
                        ?
                      </div>
                      <div className="mt-0.5 w-full truncate text-[9px] sm:text-[10px] font-semibold">
                        {isToday && cfg ? `Pick: ${cfg.name.split(' ')[0]}` : 'Your Pick'}
                      </div>
                    </>
                  ) : (
                    <>
                      <div
                        className="mt-0.5 h-2.5 w-2.5 rounded-full border border-[#1b110a]"
                        style={{ backgroundColor: cfg!.badgeColor }}
                      />
                      <div className="mt-0.5 w-full truncate text-[9px] sm:text-[10px] font-semibold">
                        {cfg!.name.split(' ')[0]}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
