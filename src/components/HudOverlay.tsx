import React from 'react';
import { EngineStateSnapshot, SUPER_SEGMENTS } from '../game/types';
import { VolumeControl } from './VolumeControl';

interface HudOverlayProps {
  hud: EngineStateSnapshot;
  volume: number;
  muted: boolean;
  onVolumeChange: (nextVolume: number) => void;
  onToggleMute: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onExitMenu: () => void;
  onTriggerSuper: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  volume,
  muted,
  onVolumeChange,
  onToggleMute,
  onPause,
  onResume,
  onRestart,
  onExitMenu,
  onTriggerSuper,
}) => {
  const superReady =
    hud.phase === 'playing' &&
    !hud.bossTransitioning &&
    hud.superSegmentsReady >= SUPER_SEGMENTS &&
    !hud.superActive;
  const bossHpPct = hud.bossImmortal
    ? 100
    : Math.max(0, Math.min(100, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100));

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-2 sm:p-4">
      {/* TOP BAR */}
      <div className="mx-auto flex w-full max-w-[1280px] items-start justify-between gap-1.5 sm:gap-2">
        {/* Player HP & Super Meter */}
        <div className="flex shrink-0 flex-col gap-1 sm:gap-1.5">
          {/* HP Hearts */}
          <div className="flex items-center gap-1 sm:gap-1.5 rounded-xl bg-[#1b110a]/85 px-2 sm:px-2.5 py-1 sm:py-1.5 border-2 border-[#fff0c4]/30">
            <span className="font-display text-[11px] sm:text-sm tracking-wider text-[#ffd875] mr-0.5 sm:mr-1">HP</span>
            {Array.from({ length: hud.maxHp }).map((_, idx) => {
              const filled = idx < hud.hp;
              return (
                <svg
                  key={idx}
                  viewBox="0 0 24 24"
                  className={`h-4 w-4 sm:h-6 sm:w-6 transition-transform duration-150 ${
                    filled ? 'scale-100 text-[#ff4d3d]' : 'scale-90 text-[#4a372a]'
                  }`}
                  fill="currentColor"
                  stroke="#1b110a"
                  strokeWidth="2"
                >
                  <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                </svg>
              );
            })}
          </div>

          {/* 5-Segment Super Meter */}
          <div className="flex items-center gap-1 rounded-xl bg-[#1b110a]/85 px-2 sm:px-2.5 py-1 sm:py-1.5 border-2 border-[#fff0c4]/30">
            <span className="font-display text-[10px] sm:text-xs text-[#6bf0ff] mr-0.5 sm:mr-1">SUPER</span>
            <div className="flex items-center gap-0.5 sm:gap-1">
              {Array.from({ length: SUPER_SEGMENTS }).map((_, i) => {
                const segStart = i * 100;
                const fillPct = Math.max(0, Math.min(100, ((hud.superCharge - segStart) / 100) * 100));
                const isFullSeg = fillPct >= 100;
                return (
                  <div
                    key={i}
                    className={`relative h-3 w-3.5 sm:h-4 sm:w-7 overflow-hidden rounded-sm border-2 border-[#1b110a] bg-[#36261c] ${
                      superReady ? 'ring-1 ring-[#ffe55c]' : ''
                    }`}
                  >
                    <div
                      className={`h-full transition-all duration-75 ${
                        superReady
                          ? 'bg-gradient-to-t from-[#ff9a2e] to-[#fff066]'
                          : isFullSeg
                            ? 'bg-gradient-to-t from-[#24a8d9] to-[#7af7ff]'
                            : 'bg-[#4682b4]'
                      }`}
                      style={{ width: `${fillPct}%` }}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active Timed Power-Up Buff Badges */}
          {(hud.spreadTimer > 0 || hud.overdriveTimer > 0 || hud.shieldTimer > 0) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {hud.spreadTimer > 0 && (
                <div className="flex items-center gap-1.5 rounded-lg bg-[#1b110a]/88 px-2 py-1 border-2 border-[#ffad33]/75 shadow">
                  <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 text-[#ffad33] shrink-0" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="3.5" cy="10" r="1.8" fill="currentColor" stroke="none" />
                    <path d="M5 10L16.5 4M13 3.5l3.5.5-.8 3.2" />
                    <path d="M5 10h12.5M14.5 7.5L17.5 10l-3 2.5" />
                    <path d="M5 10L16.5 16M13 16.5l3.5-.5-.8-3.2" />
                  </svg>
                  <div className="flex flex-col min-w-[66px]">
                    <div className="flex items-center justify-between text-[9px] font-bold tracking-wide text-[#ffd27d] leading-none">
                      <span>SPREAD</span>
                      <span className="tabular-nums">{hud.spreadTimer.toFixed(1)}s</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#3d2814] border border-[#1b110a]">
                      <div
                        className="h-full bg-gradient-to-r from-[#ff881a] to-[#ffd24d] transition-all duration-75"
                        style={{
                          width: `${Math.max(0, Math.min(100, (hud.spreadTimer / Math.max(1, hud.spreadMaxDuration)) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {hud.overdriveTimer > 0 && (
                <div className="flex items-center gap-1.5 rounded-lg bg-[#1b110a]/88 px-2 py-1 border-2 border-[#fff033]/80 shadow">
                  <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 text-[#fff033] shrink-0" fill="currentColor">
                    <path d="M8.5 1L3 11h4l-1.5 8L12 8.5H8L8.5 1zm7 0L10 11h4l-1.5 8L19 8.5h-4l.5-7.5z" />
                  </svg>
                  <div className="flex flex-col min-w-[74px]">
                    <div className="flex items-center justify-between text-[9px] font-bold tracking-wide text-[#fff78a] leading-none">
                      <span>OVERDRIVE</span>
                      <span className="tabular-nums">{hud.overdriveTimer.toFixed(1)}s</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#3b3510] border border-[#1b110a]">
                      <div
                        className="h-full bg-gradient-to-r from-[#ffd000] to-[#ffff7a] transition-all duration-75"
                        style={{
                          width: `${Math.max(0, Math.min(100, (hud.overdriveTimer / Math.max(1, hud.overdriveMaxDuration)) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {hud.shieldTimer > 0 && (
                <div className="flex items-center gap-1.5 rounded-lg bg-[#1b110a]/88 px-2 py-1 border-2 border-[#ffd845]/80 shadow">
                  <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 text-[#ffd845] shrink-0" fill="none" stroke="currentColor" strokeWidth="2.8">
                    <circle cx="10" cy="10" r="6.5" />
                  </svg>
                  <div className="flex flex-col min-w-[66px]">
                    <div className="flex items-center justify-between text-[9px] font-bold tracking-wide text-[#ffe885] leading-none">
                      <span>SHIELD</span>
                      <span className="tabular-nums">{hud.shieldTimer.toFixed(1)}s</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#3d3012] border border-[#1b110a]">
                      <div
                        className="h-full bg-gradient-to-r from-[#f0b429] to-[#fff08a] transition-all duration-75"
                        style={{
                          width: `${Math.max(0, Math.min(100, (hud.shieldTimer / Math.max(1, hud.shieldMaxDuration)) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* CENTER: Boss HP Bar (Boss Hunt) OR Damage Score (Endless Fury) */}
        <div className="flex min-w-0 flex-1 max-w-md flex-col items-center">
          <div
            className={`w-full rounded-xl bg-[#1b110a]/88 px-2 sm:px-3 py-1 sm:py-1.5 border-2 shadow-lg transition-all duration-300 ${
              hud.bossPhase === 2
                ? 'border-[#ff5a4f] ring-1 ring-[#ffe066]/75 shadow-[#ff3b30]/25'
                : 'border-[#f5c76b]/45'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-display tracking-wider text-[#ffe57f] truncate">
                  {hud.bossName}
                </span>
                {hud.bossPhase === 2 && (
                  <span className="shrink-0 rounded-md bg-gradient-to-r from-[#d92626] to-[#ff8c24] px-1.5 py-0.5 text-[9px] sm:text-[10px] font-extrabold tracking-widest text-[#fff9d6] border border-[#ffe066] shadow">
                    PHASE II
                  </span>
                )}
              </div>
              <span className="font-semibold text-[#fff3d6]/90 tabular-nums text-[11px] sm:text-xs shrink-0">
                {hud.elapsedSeconds.toFixed(1)}s
              </span>
            </div>

            {hud.bossImmortal ? (
              <div className="mt-1 flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-[#ff9f5a] font-bold">
                    DMG
                  </span>
                  <span className="font-display text-xl sm:text-2xl leading-none text-[#fff2a6] tabular-nums">
                    {hud.damageDealt.toLocaleString()}
                  </span>
                </div>
                <span className="rounded-md bg-[#e0483e] px-2 py-0.5 text-[10px] sm:text-xs font-bold uppercase tracking-wide text-white border border-[#1b110a]">
                  FURY LV.{hud.escalationLevel}
                </span>
              </div>
            ) : (
              <div className="mt-1">
                <div
                  className={`relative h-3.5 sm:h-4 w-full overflow-hidden rounded-full border-2 bg-[#3b251b] ${
                    hud.bossPhase === 2 ? 'border-[#ffd84d]' : 'border-[#1b110a]'
                  }`}
                >
                  <div
                    className={`h-full transition-all duration-75 ${
                      hud.bossPhase === 2
                        ? 'bg-gradient-to-r from-[#ff1e42] via-[#ff5926] to-[#ffe666]'
                        : bossHpPct <= 40
                          ? 'bg-gradient-to-r from-[#d92626] via-[#ff6a2b] to-[#ffd24d]'
                          : 'bg-gradient-to-r from-[#e0483e] to-[#f7b93e]'
                    }`}
                    style={{ width: `${bossHpPct}%` }}
                  />
                  <div className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-white drop-shadow">
                    {hud.bossHp.toLocaleString()} / {hud.bossMaxHp.toLocaleString()}
                  </div>
                </div>
              </div>
            )}
          </div>

          {hud.comboCount >= 5 && (
            <div className="mt-1 rounded-full bg-[#ffe55c] px-2.5 py-0.5 text-[11px] font-bold text-[#1b110a] border-2 border-[#1b110a] shadow">
              {hud.comboCount} HIT COMBO!
            </div>
          )}
        </div>

        {/* TOP RIGHT: Volume Slider & Pause Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <VolumeControl
            volume={volume}
            muted={muted}
            onVolumeChange={onVolumeChange}
            onToggleMute={onToggleMute}
          />

          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerMove={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onPointerCancel={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              if (hud.phase === 'paused') onResume();
              else onPause();
            }}
            title="Pause (Esc / P)"
            aria-label={hud.phase === 'paused' ? 'Resume battle' : 'Pause battle'}
            className="cartoon-btn flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl bg-[#ffe078] text-[#1b110a]"
          >
            {hud.phase === 'paused' ? (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                <polygon points="6,4 20,12 6,20" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* BOTTOM BAR: Right-thumb ergonomic Super button on mobile, desktop cue on PC */}
      <div className="mx-auto flex w-full max-w-[1280px] items-end justify-end sm:justify-between gap-2 pb-1 sm:pb-0">
        <div className="pointer-events-auto order-2 sm:order-1">
          <button
            type="button"
            disabled={!superReady}
            onPointerDown={(e) => {
              e.stopPropagation();
              if (superReady) {
                e.preventDefault();
                onTriggerSuper();
              }
            }}
            onPointerMove={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onPointerCancel={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              if (e.detail === 0 && superReady) {
                onTriggerSuper();
              }
            }}
            className={`cartoon-btn flex min-h-[46px] sm:min-h-[40px] items-center gap-2 rounded-2xl sm:rounded-xl px-4 sm:px-3.5 py-2 font-display text-base tracking-wider touch-none ${
              superReady
                ? 'animate-bounce bg-gradient-to-b from-[#fff066] to-[#ff9f2e] text-[#1b110a] cursor-pointer shadow-[0_0_18px_rgba(255,224,102,0.6)]'
                : 'bg-[#2b1f18]/85 text-[#a89078] opacity-75 cursor-not-allowed'
            }`}
          >
            <span>⚡ SUPER BLAST</span>
            <span className="hidden sm:inline rounded bg-[#1b110a]/20 px-1.5 py-0.5 font-sans text-[10px] font-bold">
              SPACE / SHIFT
            </span>
          </button>
        </div>

        {hud.elapsedSeconds < 6 && (
          <div className="order-1 sm:hidden rounded-lg bg-[#1b110a]/80 px-2 py-1 text-[10px] font-bold text-[#ffecc7] border border-[#ffecc7]/25">
            Stick: Move · Auto-Fire ON · Aim Head (1.5×)
          </div>
        )}

        <div className="order-1 sm:order-2 hidden sm:block rounded-lg bg-[#1b110a]/75 px-2.5 py-1 text-[11px] font-medium text-[#ffecc7]/85 border border-[#ffecc7]/20">
          Move: WASD / Arrows / Drag · Auto-Fire ON · Space/Shift Super · P Pause · M Mute
        </div>
      </div>

      {/* PAUSE MODAL */}
      {hud.phase === 'paused' && (
        <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-[#140c06]/70 backdrop-blur-[2px]">
          <div className="cartoon-card w-full max-w-xs rounded-2xl bg-[#fff3d6] p-6 text-center text-[#1b110a]">
            <h2 className="font-display text-4xl text-[#ffe066] cartoon-text-shadow">
              INTERMISSION
            </h2>
            <p className="mt-1 text-sm font-semibold text-[#5c3e26]">
              Catch your breath, Dragon Rider!
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="cartoon-btn w-full rounded-xl bg-[#52a845] py-2.5 font-display text-xl text-white"
              >
                RESUME BATTLE
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="cartoon-btn w-full rounded-xl bg-[#f5b038] py-2.5 font-display text-xl text-[#1b110a]"
              >
                RESTART RUN
              </button>
              <button
                type="button"
                onClick={onExitMenu}
                className="cartoon-btn w-full rounded-xl bg-[#e8d5b5] py-2 font-display text-lg text-[#1b110a]"
              >
                MAIN MENU
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
