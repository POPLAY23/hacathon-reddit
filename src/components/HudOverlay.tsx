import React from 'react';
import { EngineStateSnapshot, SUPER_SEGMENTS } from '../game/types';

interface HudOverlayProps {
  hud: EngineStateSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onExitMenu: () => void;
  onTriggerSuper: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  muted,
  onToggleMute,
  onPause,
  onResume,
  onRestart,
  onExitMenu,
  onTriggerSuper,
}) => {
  const superReady = hud.superSegmentsReady >= SUPER_SEGMENTS && !hud.superActive;
  const bossHpPct = hud.bossImmortal
    ? 100
    : Math.max(0, Math.min(100, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100));

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2.5 sm:p-4">
      {/* TOP BAR */}
      <div className="flex items-start justify-between gap-2">
        {/* Player HP & Super Meter */}
        <div className="flex flex-col gap-1.5">
          {/* HP Hearts */}
          <div className="flex items-center gap-1.5 rounded-xl bg-[#1b110a]/85 px-2.5 py-1.5 border-2 border-[#fff0c4]/30">
            <span className="font-display text-xs sm:text-sm tracking-wider text-[#ffd875] mr-1">HP</span>
            {Array.from({ length: hud.maxHp }).map((_, idx) => {
              const filled = idx < hud.hp;
              return (
                <svg
                  key={idx}
                  viewBox="0 0 24 24"
                  className={`h-5 w-5 sm:h-6 sm:w-6 transition-transform duration-150 ${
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
          <div className="flex items-center gap-1 rounded-xl bg-[#1b110a]/85 px-2.5 py-1.5 border-2 border-[#fff0c4]/30">
            <span className="font-display text-[11px] sm:text-xs text-[#6bf0ff] mr-1">SUPER</span>
            <div className="flex items-center gap-1">
              {Array.from({ length: SUPER_SEGMENTS }).map((_, i) => {
                const segStart = i * 100;
                const fillPct = Math.max(0, Math.min(100, ((hud.superCharge - segStart) / 100) * 100));
                const isFullSeg = fillPct >= 100;
                return (
                  <div
                    key={i}
                    className={`relative h-3.5 w-5 sm:h-4 sm:w-7 overflow-hidden rounded-sm border-2 border-[#1b110a] bg-[#36261c] ${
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
        </div>

        {/* CENTER: Boss HP Bar (Boss Hunt) OR Damage Score (Endless Fury) */}
        <div className="flex flex-1 max-w-md flex-col items-center">
          <div className="w-full rounded-xl bg-[#1b110a]/85 px-3 py-1.5 border-2 border-[#f5c76b]/45 shadow-lg">
            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
              <span className="font-display tracking-wider text-[#ffe57f] truncate">
                {hud.bossName}
              </span>
              <span className="font-semibold text-[#fff3d6]/90 tabular-nums text-[11px] sm:text-xs">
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
                <div className="relative h-3.5 sm:h-4 w-full overflow-hidden rounded-full border-2 border-[#1b110a] bg-[#3b251b]">
                  <div
                    className={`h-full transition-all duration-100 ${
                      bossHpPct <= 40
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

        {/* TOP RIGHT: Sound & Pause Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleMute}
            title={muted ? 'Unmute SFX' : 'Mute SFX'}
            className="cartoon-btn flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl bg-[#f5deb3] text-[#1b110a]"
          >
            {muted ? (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 010 7.07" />
                <path d="M19.07 4.93a10 10 0 010 14.14" />
              </svg>
            )}
          </button>

          <button
            type="button"
            onClick={hud.phase === 'paused' ? onResume : onPause}
            title="Pause (Esc / P)"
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

      {/* BOTTOM BAR: Interactive Super Trigger Button (great for touch & desktop cue) */}
      <div className="flex items-end justify-between">
        <div className="pointer-events-auto">
          <button
            type="button"
            disabled={!superReady}
            onClick={onTriggerSuper}
            className={`cartoon-btn flex items-center gap-2 rounded-xl px-3.5 py-2 font-display text-sm sm:text-base tracking-wider ${
              superReady
                ? 'animate-bounce bg-gradient-to-b from-[#fff066] to-[#ff9f2e] text-[#1b110a] cursor-pointer'
                : 'bg-[#2b1f18]/80 text-[#a89078] opacity-75 cursor-not-allowed'
            }`}
          >
            <span>⚡ SUPER BLAST</span>
            <span className="hidden sm:inline rounded bg-[#1b110a]/20 px-1.5 py-0.5 font-sans text-[10px] font-bold">
              SHIFT / E
            </span>
          </button>
        </div>

        <div className="hidden sm:block rounded-lg bg-[#1b110a]/70 px-2.5 py-1 text-[11px] font-medium text-[#ffecc7]/85 border border-[#ffecc7]/20">
          Move: WASD / Arrows / Drag · Auto-Fire ON · Aim Glowing Weak Point!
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
              Catch your breath, ace!
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="cartoon-btn w-full rounded-xl bg-[#52a845] py-2.5 font-display text-xl text-white"
              >
                RESUME FLIGHT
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
                BACK TO HANGAR
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
