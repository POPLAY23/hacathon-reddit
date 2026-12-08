import React from 'react';
import { EngineStateSnapshot, SUPER_SEGMENTS } from '../game/types';
import { VolumeControl } from './VolumeControl';

const SUPER_BAR_DASHES = 6;

interface MythicBarProps {
  variant: 'boss' | 'health' | 'super';
  fillPercent: number;
  segments: number;
  superReady?: boolean;
  bossPhase2?: boolean;
  centerLabel?: string;
  className?: string;
}

const BAR_THEMES = {
  boss: {
    frameOuter: '#141118',
    frameInner: '#2c2536',
    trackBg: '#24181e',
    endcapFill: '#f3ebd8',
    endcapShade: '#c7b89c',
    wispFill: '#120e16',
    wispAccent: '#3c2e4d',
    divider: '#141118',
  },
  health: {
    frameOuter: '#6b1214',
    frameInner: '#b82524',
    trackBg: '#3a0d10',
    endcapFill: '#fff0cc',
    endcapShade: '#e0b970',
    wispFill: '#7a1618',
    wispAccent: '#d6362f',
    divider: '#4a0b0d',
  },
  super: {
    frameOuter: '#0e325c',
    frameInner: '#1f64b5',
    trackBg: '#0a1e3b',
    endcapFill: '#dcf7ff',
    endcapShade: '#7ec8e8',
    wispFill: '#0e3666',
    wispAccent: '#2b8ce0',
    divider: '#092242',
  },
} as const;

/**
 * 1930s hand-inked ornate HUD bar inspired by gothic/mythic crest bars:
 * curved claw endcaps, pointed beveled channel, optional segment dashes, and centered emblem.
 */
const MythicHudBar: React.FC<MythicBarProps> = ({
  variant,
  fillPercent,
  segments,
  superReady = false,
  bossPhase2 = false,
  centerLabel,
  className = '',
}) => {
  const theme = BAR_THEMES[variant];
  const pct = Math.max(0, Math.min(100, fillPercent));
  const isBoss = variant === 'boss';

  const fillGradient =
    variant === 'boss'
      ? bossPhase2
        ? 'linear-gradient(180deg, #ff994d 0%, #ff2b3a 42%, #990f24 100%)'
        : 'linear-gradient(180deg, #f05a4f 0%, #c4232d 46%, #7d111a 100%)'
      : variant === 'health'
        ? 'linear-gradient(180deg, #ff7a6b 0%, #e62929 45%, #991318 100%)'
        : superReady
          ? 'linear-gradient(180deg, #fff799 0%, #ffb829 48%, #d96b14 100%)'
          : 'linear-gradient(180deg, #8af6ff 0%, #24a0ed 48%, #105aa8 100%)';

  return (
    <div className={`relative select-none ${isBoss ? 'pt-3.5 sm:pt-4' : 'pt-2.5 sm:pt-3'} ${className}`}>
      {/* CENTER TOP CREST EMBLEM + MYTHIC INK FLOURISH WISPS */}
      <div
        className={`pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2 flex items-center justify-center ${
          isBoss ? 'w-[86px] h-[34px] sm:w-[104px] sm:h-[40px]' : 'w-[62px] h-[25px] sm:w-[74px] sm:h-[30px]'
        }`}
      >
        <svg viewBox="0 0 120 46" className="h-full w-full overflow-visible drop-shadow-[0_2px_0_#1b110a]">
          {/* Subtle smoky/mythic ink flourish behind the center crest */}
          <path
            d="M16 30 C24 17, 36 14, 46 18 C49 10, 55 8, 60 11 C65 8, 71 10, 74 18 C84 14, 96 17, 104 30 C92 34, 80 35, 60 35 C40 35, 28 34, 16 30 Z"
            fill={theme.wispFill}
            stroke="#1b110a"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <circle cx="10" cy="24" r="2.6" fill={theme.wispAccent} stroke="#1b110a" strokeWidth="1.4" />
          <circle cx="110" cy="24" r="2.6" fill={theme.wispAccent} stroke="#1b110a" strokeWidth="1.4" />

          {variant === 'boss' && (
            /* 1930s Cartoon Mythic Horned Skull Crest (Boss HP) */
            <g>
              {/* Curved golden-ivory horns */}
              <path
                d="M46 21 C38 14, 39 5, 47 3 C45 8, 46 13, 52 16 Z"
                fill={bossPhase2 ? '#ffcf4d' : '#d6c6a5'}
                stroke="#1b110a"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
              <path
                d="M74 21 C82 14, 81 5, 73 3 C75 8, 74 13, 68 16 Z"
                fill={bossPhase2 ? '#ffcf4d' : '#d6c6a5'}
                stroke="#1b110a"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
              {/* Cranium + jaw */}
              <path
                d="M60 10 C49 10, 46 18, 49 26 L53 31 L55 37 L60 40 L65 37 L67 31 L71 26 C74 18, 71 10, 60 10 Z"
                fill="#fff6df"
                stroke="#1b110a"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              {/* Vintage ink eye sockets & nose */}
              <path
                d="M52 21 C52 17, 57 17, 57.5 22 C56 24.5, 52.5 24, 52 21 Z"
                fill={bossPhase2 ? '#ff3b30' : '#1b110a'}
              />
              <path
                d="M68 21 C68 17, 63 17, 62.5 22 C64 24.5, 67.5 24, 68 21 Z"
                fill={bossPhase2 ? '#ff3b30' : '#1b110a'}
              />
              <path d="M60 25 L58 29 L62 29 Z" fill="#1b110a" />
              <line x1="57" y1="33" x2="57" y2="37" stroke="#1b110a" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="60" y1="33" x2="60" y2="38" stroke="#1b110a" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="63" y1="33" x2="63" y2="37" stroke="#1b110a" strokeWidth="1.8" strokeLinecap="round" />
            </g>
          )}

          {variant === 'health' && (
            /* 1930s Cartoon Ruby Heart Crest (Player Health) */
            <g>
              {/* Small gold-cream wing flourishes */}
              <path
                d="M44 24 C36 20, 34 14, 41 12 C42 15, 44 17, 48 18 Z"
                fill="#ffe599"
                stroke="#1b110a"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <path
                d="M76 24 C84 20, 86 14, 79 12 C78 15, 76 17, 72 18 Z"
                fill="#ffe599"
                stroke="#1b110a"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              {/* Glossy comic heart */}
              <path
                d="M60 39 C47 30, 44 22, 46 15 C48 10, 55 10, 60 16 C65 10, 72 10, 74 15 C76 22, 73 30, 60 39 Z"
                fill="#ff3b3b"
                stroke="#1b110a"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              {/* Cartoon white specular gleam */}
              <ellipse cx="53.5" cy="18.5" rx="3" ry="4.5" transform="rotate(-22 53.5 18.5)" fill="#ffd1cc" />
            </g>
          )}

          {variant === 'super' && (
            /* 1930s Cartoon Arcane Lightning-Star Crest (Player Super Meter) */
            <g>
              {/* Diamond-star medallion */}
              <path
                d="M60 5 L71 17 L79 23 L71 29 L60 41 L49 29 L41 23 L49 17 Z"
                fill={superReady ? '#ff9d1c' : '#1b76d1'}
                stroke="#1b110a"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              {/* Inner glowing lightning bolt */}
              <path
                d="M62 10 L52 24 L59 24 L57 36 L68 21 L61 21 Z"
                fill={superReady ? '#fff9a6' : '#7ef7ff'}
                stroke="#1b110a"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
            </g>
          )}
        </svg>
      </div>

      {/* MAIN ORNATE BAR FRAME + CURVED ENDCAPS */}
      <div
        className={`relative flex items-center rounded-md border-[2.5px] border-[#1b110a] shadow-[0_3px_0_#1b110a] ${
          isBoss ? 'h-5 sm:h-6 px-3 sm:px-4' : 'h-4 sm:h-[19px] px-2.5 sm:px-3'
        } ${superReady ? 'ring-2 ring-[#ffe55c]' : bossPhase2 ? 'ring-1 ring-[#ff8c24]' : ''}`}
        style={{
          background: `linear-gradient(180deg, ${theme.frameInner} 0%, ${theme.frameOuter} 100%)`,
        }}
      >
        {/* Left Ornate Claw/Horn Endcap */}
        <svg
          viewBox="0 0 18 28"
          className="pointer-events-none absolute -left-[3px] top-1/2 z-10 h-[126%] w-3.5 sm:w-4 -translate-y-1/2"
        >
          <path
            d="M16 2 C6 3, 2 8, 2 14 C2 20, 6 25, 16 26 C11 21, 9 18, 9 14 C9 10, 11 7, 16 2 Z"
            fill={theme.endcapFill}
            stroke="#1b110a"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <circle cx="6.5" cy="14" r="1.7" fill="#1b110a" />
        </svg>

        {/* Right Ornate Claw/Horn Endcap */}
        <svg
          viewBox="0 0 18 28"
          className="pointer-events-none absolute -right-[3px] top-1/2 z-10 h-[126%] w-3.5 sm:w-4 -translate-y-1/2"
        >
          <path
            d="M2 2 C12 3, 16 8, 16 14 C16 20, 12 25, 2 26 C7 21, 9 18, 9 14 C9 10, 7 7, 2 2 Z"
            fill={theme.endcapFill}
            stroke="#1b110a"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <circle cx="11.5" cy="14" r="1.7" fill="#1b110a" />
        </svg>

        {/* Recessed Pointed-End Fill Track */}
        <div
          className="relative h-[68%] w-full overflow-hidden border border-[#1b110a]"
          style={{
            backgroundColor: theme.trackBg,
            clipPath: 'polygon(6px 0%, calc(100% - 6px) 0%, 100% 50%, calc(100% - 6px) 100%, 6px 100%, 0% 50%)',
          }}
        >
          {/* Active Fill */}
          <div
            className="h-full transition-[width] duration-75"
            style={{
              width: `${pct}%`,
              background: fillGradient,
            }}
          />

          {/* Subtle vintage top sheen line */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[28%] opacity-35"
            style={{ background: 'linear-gradient(180deg, #ffffff 0%, transparent 100%)' }}
          />

          {/* Segment Dashes / Dividers (0 for Boss, 3 for Player HP, 6 for Super) */}
          {segments > 1 && (
            <div className="pointer-events-none absolute inset-0 flex">
              {Array.from({ length: segments }).map((_, i) => (
                <div
                  key={i}
                  className="h-full flex-1"
                  style={{
                    borderRight: i < segments - 1 ? `3px solid #1b110a` : 'none',
                    boxShadow: i < segments - 1 ? `inset -1px 0 0 ${theme.frameInner}` : 'none',
                  }}
                />
              ))}
            </div>
          )}

          {/* Optional Center Numeric Label (Boss HP) */}
          {centerLabel && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[9px] sm:text-[10px] font-extrabold tracking-wide text-white drop-shadow-[0_1px_1px_#1b110a] tabular-nums">
              {centerLabel}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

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
  const playerHpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const superPct = Math.max(0, Math.min(100, (hud.superCharge / Math.max(1, hud.superMax)) * 100));

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-2 sm:p-4">
      {/* TOP BAR */}
      <div className="mx-auto flex w-full max-w-[1280px] items-start justify-between gap-1.5 sm:gap-3">
        {/* Player HP (Red · 3 Dashes · Heart) & Super Meter (Blue · 6 Dashes · Lightning Crest) */}
        <div className="flex shrink-0 flex-col gap-1 sm:gap-1.5 w-[138px] sm:w-[216px]">
          <MythicHudBar
            variant="health"
            fillPercent={playerHpPct}
            segments={Math.max(1, hud.maxHp)}
          />

          <MythicHudBar
            variant="super"
            fillPercent={superPct}
            segments={SUPER_BAR_DASHES}
            superReady={superReady}
          />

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

        {/* CENTER: Boss HP Bar (Black · No Dashes · Mythic Skull) OR Damage Score (Endless Fury) */}
        <div className="flex min-w-0 flex-1 max-w-[440px] flex-col items-center">
          {hud.bossImmortal ? (
            <div
              className={`w-full rounded-xl bg-[#141118]/90 px-2.5 sm:px-3 py-1 sm:py-1.5 border-2 shadow-lg transition-all duration-300 ${
                hud.bossPhase === 2
                  ? 'border-[#ff5a4f] ring-1 ring-[#ffe066]/75 shadow-[#ff3b30]/25'
                  : 'border-[#3c2e4d]'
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
            </div>
          ) : (
            <div className="w-full">
              <div className="flex items-center justify-between gap-2 px-2 text-xs sm:text-sm -mb-2.5 sm:-mb-3">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-display tracking-wider text-[#ffe57f] cartoon-text-shadow truncate">
                    {hud.bossName}
                  </span>
                  {hud.bossPhase === 2 && (
                    <span className="shrink-0 rounded-md bg-gradient-to-r from-[#d92626] to-[#ff8c24] px-1.5 py-0.5 text-[9px] sm:text-[10px] font-extrabold tracking-widest text-[#fff9d6] border border-[#ffe066] shadow">
                      PHASE II
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-bold text-[#ffe57f] drop-shadow-[0_1px_1px_#1b110a] tabular-nums text-[10px] sm:text-xs">
                    {hud.bossHp.toLocaleString()} / {hud.bossMaxHp.toLocaleString()}
                  </span>
                  <span className="font-bold text-[#fff3d6] drop-shadow-[0_1px_1px_#1b110a] tabular-nums text-[10px] sm:text-xs">
                    {hud.elapsedSeconds.toFixed(1)}s
                  </span>
                </div>
              </div>
              <MythicHudBar
                variant="boss"
                fillPercent={bossHpPct}
                segments={1}
                bossPhase2={hud.bossPhase === 2}
              />
            </div>
          )}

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
