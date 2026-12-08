import React, { useEffect, useRef, useState } from 'react';
import { BOSS_CONFIGS, getBossConfig } from '../game/bosses';
import { BOSS_TOTAL_HP, BossId, DailyScheduleInfo, GameMode, PlayerProfileInfo } from '../game/types';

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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!settingsOpen && !helpOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (settingsOpen && settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSettingsOpen(false);
        setHelpOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [settingsOpen, helpOpen]);

  const effectiveVolume = muted ? 0 : volume;

  return (
    <div className="touch-pan-y absolute inset-0 z-10 flex flex-col bg-gradient-to-b from-[#1b110a]/55 via-transparent to-[#1b110a]/65 sm:bg-gradient-to-r sm:from-[#1b110a]/70 sm:via-[#1b110a]/20 sm:to-transparent p-[clamp(0.5rem,1.6vmin,1.25rem)] overflow-y-auto">
      <div className="flex w-full sm:w-[58%] flex-1 flex-col items-stretch justify-between gap-[clamp(0.45rem,1.3vh,1rem)] sm:pb-[7vh]">
        {/* DYNAMICALLY SIZED MENU PANEL: upper RA box + settings on right, open backdrop, lower controls box */}
        <div className="flex w-full flex-1 sm:max-h-[90%] flex-col items-stretch justify-between gap-[clamp(0.45rem,1.3vh,0.9rem)] min-h-0">
          {/* UPPER ROW: RA Box (Boss Name + Countdown + Horizontal Leaderboard + Vertical DAILY BOSS BLITZ at far right) + Settings button right of DAILY BOSS BLITZ */}
          <div className="flex w-full shrink-0 items-stretch gap-[clamp(0.35rem,0.9vmin,0.65rem)]">
            {/* UPPER BOX (RA BOX): Vertical DAILY BOSS BLITZ + Vertical LEADERBOARD on left, Boss Name + Countdown centered */}
            <div className="cartoon-card flex flex-1 min-w-0 items-stretch justify-between rounded-2xl bg-[#fff4d8]/24 backdrop-blur-[2px] pl-[clamp(0.35rem,0.9vmin,0.65rem)] pr-[clamp(0.65rem,2vmin,1.4rem)] py-[clamp(0.45rem,1.3vmin,0.9rem)] text-[#1b110a] gap-[clamp(0.35rem,1vmin,0.75rem)]">
              {/* LEFT VERTICAL STRIP GROUP: DAILY BOSS BLITZ + LEADERBOARD side-by-side */}
              <div className="flex shrink-0 items-stretch gap-[clamp(0.25rem,0.65vmin,0.45rem)]">
                <div
                  className="cartoon-card flex shrink-0 items-center justify-center rounded-xl bg-[#e0483e] px-[clamp(0.25rem,0.7vmin,0.5rem)] py-[clamp(0.4rem,1vmin,0.75rem)]"
                  style={{ writingMode: 'vertical-rl', textOrientation: 'mixed' }}
                >
                  <span className="font-display text-[clamp(0.68rem,1.65vmin,1.05rem)] leading-none tracking-widest text-[#fff4d4] whitespace-nowrap">
                    DAILY BOSS BLITZ
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onOpenLeaderboard}
                  className="cartoon-btn flex shrink-0 items-center justify-center rounded-xl bg-[#ffe078] px-[clamp(0.25rem,0.7vmin,0.5rem)] py-[clamp(0.4rem,1vmin,0.75rem)] font-display text-[clamp(0.68rem,1.65vmin,1.05rem)] leading-none tracking-widest text-[#1b110a] whitespace-nowrap"
                  style={{ writingMode: 'vertical-rl', textOrientation: 'mixed' }}
                >
                  🏆 LEADERBOARD
                </button>
              </div>

              {/* CENTERED BOSS NAME + COUNTDOWN */}
              <div className="flex flex-1 min-w-0 flex-col items-center justify-center text-center gap-[clamp(0.2rem,0.6vh,0.45rem)]">
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <span className="rounded-full bg-[#1b110a]/85 px-2.5 py-0.5 text-[clamp(0.6rem,1.3vmin,0.85rem)] font-bold uppercase tracking-widest text-[#ffe57f]">
                    {isChoiceDayActive ? 'DAY 5' : schedule.dayName}
                  </span>
                  <span className="rounded-full bg-[#1b110a]/85 px-2.5 py-0.5 text-[clamp(0.6rem,1.3vmin,0.85rem)] font-bold text-[#ffe57f]">
                    {boss.themeName}
                  </span>
                </div>

                <h1 className="w-full truncate font-display text-[clamp(2rem,6.4vmin,4.5rem)] leading-none tracking-wider text-[#ffe066] cartoon-text-shadow">
                  {boss.name}
                </h1>

                {/* Open Choice Countdown + Streak directly under boss name */}
                <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-md bg-[#1b110a]/85 px-2.5 py-0.5 text-[clamp(0.58rem,1.25vmin,0.82rem)] font-bold text-[#ffe082] border border-[#ffe082]/35">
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
            </div>

            {/* SETTINGS & HOW-TO-PLAY BUTTONS TO THE RIGHT OF BOSS BOX */}
            <div ref={settingsRef} className="relative shrink-0 flex flex-col items-center gap-[clamp(0.25rem,0.7vmin,0.5rem)]">
              <button
                type="button"
                onClick={() => {
                  setHelpOpen(false);
                  setSettingsOpen((prev) => !prev);
                }}
                aria-label="Open settings"
                aria-expanded={settingsOpen}
                className={`cartoon-btn flex h-[clamp(2.25rem,5.5vmin,3.25rem)] w-[clamp(2.25rem,5.5vmin,3.25rem)] items-center justify-center rounded-xl text-[clamp(1rem,2.6vmin,1.5rem)] transition ${
                  settingsOpen ? 'bg-[#ffe066] text-[#1b110a]' : 'bg-[#241810]/90 text-[#ffe57f]'
                }`}
              >
                ⚙️
              </button>

              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  setHelpOpen(true);
                }}
                aria-label="How to play"
                title="How to Play"
                className="cartoon-btn flex h-[clamp(2rem,4.8vmin,2.75rem)] w-[clamp(2.25rem,5.5vmin,3.25rem)] items-center justify-center rounded-xl bg-[#241810]/90 font-display text-[clamp(0.95rem,2.3vmin,1.35rem)] text-[#ffe57f] hover:bg-[#3a2619]"
              >
                ?
              </button>

              {settingsOpen && (
                <div className="cartoon-card absolute right-0 top-full z-30 mt-1.5 w-[clamp(13rem,36vw,17rem)] rounded-xl bg-[#241810]/96 p-3 text-[#fff4d4]">
                  <div className="mb-2 flex items-center justify-between border-b border-[#ffe57f]/25 pb-1.5">
                    <span className="font-display text-sm tracking-wider text-[#ffe066]">SETTINGS</span>
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(false)}
                      aria-label="Close settings"
                      className="rounded px-1 text-xs font-bold text-[#ffe57f] hover:bg-white/10"
                    >
                      ✕
                    </button>
                  </div>

                  {/* Single Setting: Sound Enable Checkbox + Volume Bar */}
                  <div className="space-y-2.5">
                    <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-bold text-[#fff4d4]">
                      <span className="flex items-center gap-1.5">
                        <span>{muted || volume === 0 ? '🔇' : '🔊'}</span>
                        <span>Sound</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={!muted}
                        onChange={onToggleMute}
                        className="h-4 w-4 cursor-pointer accent-[#ffe066]"
                      />
                    </label>

                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={effectiveVolume}
                        disabled={muted}
                        aria-label="Master sound volume"
                        onChange={(e) => onVolumeChange(Number(e.target.value))}
                        className="h-2 flex-1 cursor-pointer accent-[#ffe066] disabled:cursor-not-allowed disabled:opacity-45"
                      />
                      <span className="w-9 text-right text-xs font-bold tabular-nums text-[#ffe57f]">
                        {effectiveVolume}%
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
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

      {/* Signed-in Reddit identity badge (visible on all viewports, tucked neatly bottom-right) */}
      {profile.authenticated && (
        <div className="pointer-events-none flex fixed right-2 sm:right-3 bottom-2 sm:bottom-3 items-center gap-1.5 sm:gap-2 rounded-lg bg-[#1b110a]/85 px-2 sm:px-2.5 py-1 text-[10px] sm:text-[11px] text-[#ffeec7] border border-[#ffeec7]/30">
          {profile.snoovatarUrl && (
            <img
              src={profile.snoovatarUrl}
              alt={profile.displayName}
              className="h-4 w-4 sm:h-5 sm:w-5 rounded-full border border-[#ffe57f] bg-[#2a1c12] object-cover"
            />
          )}
          <div className="text-right leading-tight">
            <div className="font-bold text-[#ffe57f]">{profile.displayName}</div>
            <div className="text-[8px] sm:text-[9px] text-[#ffecc7]/85">
              Best: {profile.bestStreak}d · Slays: {profile.totalSlays}
            </div>
          </div>
        </div>
      )}

      {/* HOW TO PLAY MODAL */}
      {helpOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="How to Play Daily Boss Blitz"
          className="touch-pan-y absolute inset-0 z-30 flex items-center justify-center bg-[#140c06]/82 p-3 backdrop-blur-[2px]"
          onClick={() => setHelpOpen(false)}
        >
          <div
            className="cartoon-card w-full max-w-md rounded-2xl bg-[#fff3d6] p-4 sm:p-5 text-[#1b110a]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#9c441c]">
                  DRAGON RIDER BRIEFING
                </span>
                <h2 className="font-display text-3xl leading-none text-[#e0483e]">HOW TO PLAY</h2>
              </div>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                aria-label="Close how to play"
                className="cartoon-btn rounded-xl bg-[#e8d5b5] px-3 py-1 font-display text-lg text-[#1b110a]"
              >
                ✕
              </button>
            </div>

            <ul className="mt-3 space-y-2 text-xs sm:text-sm font-semibold text-[#3a2414]">
              <li className="rounded-lg border border-[#1b110a]/20 bg-[#fffaf0] px-2.5 py-1.5">
                <strong className="text-[#1b110a]">🕹️ Move:</strong> PC: <code>WASD</code> / Arrow keys / Mouse drag · Mobile: bottom-left 360° virtual joystick.
              </li>
              <li className="rounded-lg border border-[#1b110a]/20 bg-[#fffaf0] px-2.5 py-1.5">
                <strong className="text-[#1b110a]">🔥 Auto-Fire is ON:</strong> Aim at the boss&apos;s glowing <strong>Head Weak Point</strong> for <strong>1.5× Crit</strong> damage and faster Super charge.
              </li>
              <li className="rounded-lg border border-[#1b110a]/20 bg-[#fffaf0] px-2.5 py-1.5">
                <strong className="text-[#1b110a]">🧱 Break Glowing Blocks:</strong> Drop <strong>SPREAD</strong> (3-way), <strong>OVERDRIVE</strong> (2× fire), <strong>SHIELD</strong> (blocks 1 hit), or <strong>REPAIR</strong> (+1 HP).
              </li>
              <li className="rounded-lg border border-[#1b110a]/20 bg-[#fffaf0] px-2.5 py-1.5">
                <strong className="text-[#1b110a]">⚡ Super Blast:</strong> Fill all 5 bars, then press <code>Space</code> / <code>Shift</code> / <code>E</code> (or tap <strong>⚡ SUPER BLAST</strong> on mobile) for a piercing Mega-Beam.
              </li>
            </ul>

            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              className="cartoon-btn mt-3.5 w-full rounded-xl bg-[#f5b038] py-2 font-display text-xl text-[#1b110a]"
            >
              GOT IT — LET&apos;S FLY!
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
