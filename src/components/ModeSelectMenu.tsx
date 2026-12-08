import React, { useState } from 'react';
import { BOSS_CONFIGS, getBossConfig } from '../game/bosses';
import { DAY_NAMES } from '../game/dailyScheduler';
import { BossId, DailyScheduleInfo, GameMode } from '../game/types';
import { VolumeControl } from './VolumeControl';

interface ModeSelectMenuProps {
  schedule: DailyScheduleInfo;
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

  return (
    <div className="absolute inset-0 z-10 flex flex-col justify-between bg-gradient-to-r from-[#1b110a]/88 via-[#1b110a]/62 to-[#1b110a]/25 p-3 sm:p-5 overflow-y-auto">
      {/* TOP HEADER BAR */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="cartoon-card rounded-xl bg-[#e0483e] px-3 py-1">
            <span className="font-display text-xl sm:text-3xl tracking-wider text-[#fff4d4]">
              DAILY BOSS BLITZ
            </span>
          </div>
          <div className="hidden md:flex items-center gap-1.5 rounded-lg bg-[#1b110a]/80 px-2.5 py-1 text-xs font-semibold text-[#ffe082] border border-[#ffe082]/35">
            <span>{schedule.cycleLabel} · 5-Day Cycle</span>
            <span>·</span>
            <span>Next Day in {schedule.countdownFormatted}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="cartoon-btn rounded-xl bg-[#ffe078] px-3 py-1.5 font-display text-sm sm:text-base text-[#1b110a]"
          >
            🏆 LEADERBOARD
          </button>
          <VolumeControl
            volume={volume}
            muted={muted}
            onVolumeChange={onVolumeChange}
            onToggleMute={onToggleMute}
          />
          <button
            type="button"
            onClick={() => setShowDevBar((v) => !v)}
            className={`cartoon-btn rounded-xl px-2.5 py-1.5 text-xs font-bold ${
              showDevBar || isDevOverride
                ? 'bg-[#6bf0ff] text-[#1b110a]'
                : 'bg-[#36261c] text-[#ffe5a8]'
            }`}
            title="Developer boss preview toggle"
          >
            Dev
          </button>
        </div>
      </div>

      {/* OPTIONAL DEV BOSS PICKER */}
      {showDevBar && (
        <div className="mt-2 cartoon-card rounded-xl bg-[#1f1610]/95 p-2 text-xs">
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

      {/* MIDDLE: TODAY'S BOSS SPOTLIGHT + MODE BUTTONS */}
      <div className="my-auto grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 py-2 items-center">
        {/* Left Spotlight Card */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          <div className="cartoon-card rounded-2xl bg-[#fff4d8]/95 p-3.5 sm:p-4 text-[#1b110a]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="inline-block h-3.5 w-3.5 rounded-full border-2 border-[#1b110a]"
                  style={{ backgroundColor: boss.badgeColor }}
                />
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#9c441c]">
                  {isChoiceDayActive
                    ? simulateDay5
                      ? `DEV PREVIEW · DAY 5 PLAYER'S CHOICE`
                      : `DAY 5 · PLAYER'S CHOICE (${schedule.dateKey})`
                    : isDevOverride
                      ? `DEV PREVIEW · BOSS #${boss.id + 1}`
                      : `TODAY'S FEATURED BOSS (${schedule.dayName} · ${schedule.dateKey})`}
                </span>
              </div>
              <span className="rounded-full bg-[#1b110a] px-2.5 py-0.5 text-[11px] font-bold text-[#ffe57f]">
                {boss.themeName}
              </span>
            </div>

            <h1 className="mt-1 font-display text-3xl sm:text-5xl leading-none text-[#ffe066] cartoon-text-shadow">
              {boss.name}
            </h1>
            <p className="text-xs sm:text-sm font-bold text-[#5e3b1e]">
              {boss.title} · <span className="italic font-medium">{boss.tagline}</span>
            </p>

            {/* DAY 5 PLAYER'S CHOICE BOSS SELECTOR */}
            {isChoiceDayActive && (
              <div className="mt-2.5 rounded-xl border-2 border-[#1b110a] bg-[#241810] p-2">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#ffe55c] mb-1.5 px-0.5">
                  <span>★ DAY 5 WILDCARD — CHOOSE ANY BOSS TO FIGHT</span>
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
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onStartMode('boss_hunt')}
                className="cartoon-btn group flex flex-col items-start rounded-xl bg-gradient-to-b from-[#ffce52] to-[#f09b24] p-3 text-left text-[#1b110a]"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="font-display text-2xl tracking-wide">BOSS HUNT</span>
                  <span className="rounded-md bg-[#1b110a] px-1.5 py-0.5 text-[10px] font-bold text-[#ffe078]">
                    SLAY MODE
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] sm:text-xs font-semibold leading-snug text-[#3d220a]">
                  {boss.hp.toLocaleString()} HP boss. Dodge pillars &amp; blades to score the fastest knockout!
                </p>
              </button>

              <button
                type="button"
                onClick={() => onStartMode('endless_fury')}
                className="cartoon-btn group flex flex-col items-start rounded-xl bg-gradient-to-b from-[#f05848] to-[#c42c23] p-3 text-left text-white"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="font-display text-2xl tracking-wide">ENDLESS FURY</span>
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
        <div className="hidden lg:flex lg:col-span-5 flex-col items-end justify-end self-end">
          <div className="rounded-xl bg-[#1b110a]/75 px-3 py-1.5 text-right text-xs text-[#ffeec7] border border-[#ffeec7]/25">
            <div className="font-bold text-[#ffe57f]">CONTROLS</div>
            <div>WASD / Arrows or Touch Drag</div>
            <div>Auto-Fire · Shift / E for Super Blast</div>
          </div>
        </div>
      </div>

      {/* BOTTOM: 5-DAY BOSS CYCLE TRACKER (4 ROTATING BOSSES + DAY 5 PLAYER CHOICE) */}
      <div className="cartoon-card rounded-xl bg-[#241810]/92 px-3 py-2">
        <div className="flex items-center justify-between text-[11px] font-bold text-[#f7d99c] mb-1.5">
          <span>5-DAY ROTATION ({schedule.cycleLabel} · DAY 5 = YOUR CHOICE)</span>
          <span className="md:hidden text-[#ffe082]">Reset in {schedule.countdownFormatted}</span>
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
  );
};
