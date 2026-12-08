import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameCanvas } from './components/GameCanvas';
import { GameOverModal } from './components/GameOverModal';
import { HudOverlay } from './components/HudOverlay';
import { LeaderboardModal } from './components/LeaderboardModal';
import { MobileJoystick } from './components/MobileJoystick';
import { ModeSelectMenu } from './components/ModeSelectMenu';
import { retroAudio } from './game/audio';
import { BOSS_CONFIGS } from './game/bosses';
import { getDailySchedule } from './game/dailyScheduler';
import { GameEngine } from './game/engine';
import {
  BossId,
  DailyScheduleInfo,
  EngineStateSnapshot,
  GameMode,
  PLAYER_MAX_HP,
  POWERUP_OVERDRIVE_DURATION,
  POWERUP_SHIELD_DURATION,
  POWERUP_SPREAD_DURATION,
  RunResult,
  SUPER_MAX_CHARGE,
} from './game/types';

type ScreenView = 'menu' | 'playing' | 'gameover';

const INITIAL_HUD: EngineStateSnapshot = {
  phase: 'ready',
  mode: 'boss_hunt',
  bossId: 0,
  bossName: 'Pharaoh Pillar',
  bossTitle: 'Sovereign of Shifting Sands',
  hp: PLAYER_MAX_HP,
  maxHp: PLAYER_MAX_HP,
  superCharge: 0,
  superMax: SUPER_MAX_CHARGE,
  superSegmentsReady: 0,
  superActive: false,
  bossHp: 5000,
  bossMaxHp: 5000,
  bossPhase: 1,
  bossTransitioning: false,
  bossImmortal: false,
  damageDealt: 0,
  elapsedSeconds: 0,
  escalationLevel: 1,
  comboCount: 0,
  hitsTaken: 0,
  spreadTimer: 0,
  spreadMaxDuration: POWERUP_SPREAD_DURATION,
  overdriveTimer: 0,
  overdriveMaxDuration: POWERUP_OVERDRIVE_DURATION,
  shieldTimer: 0,
  shieldMaxDuration: POWERUP_SHIELD_DURATION,
};

export const App: React.FC = () => {
  const [schedule, setSchedule] = useState<DailyScheduleInfo>(() => getDailySchedule());
  const [devBossOverride, setDevBossOverride] = useState<BossId | null>(null);
  const [simulateDay5, setSimulateDay5] = useState(false);
  const [day5ChosenBossId, setDay5ChosenBossId] = useState<BossId>(() => {
    try {
      const saved = localStorage.getItem(`dbb_day5_choice_${getDailySchedule().dateKey}`);
      const parsed = saved !== null ? Number(saved) : NaN;
      if (parsed === 0 || parsed === 1 || parsed === 2 || parsed === 3) {
        return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return 0;
  });
  const [screen, setScreen] = useState<ScreenView>('menu');
  const [mode, setMode] = useState<GameMode>('boss_hunt');
  const [runNonce, setRunNonce] = useState(0);
  const [hud, setHud] = useState<EngineStateSnapshot>(INITIAL_HUD);
  const [lastResult, setLastResult] = useState<RunResult | null>(null);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [assetProgress, setAssetProgress] = useState({ loaded: 0, total: 1, ready: false });
  const [volume, setVolume] = useState(() => retroAudio.getVolume());
  const [muted, setMuted] = useState(() => retroAudio.isMuted());
  const [username, setUsername] = useState<string>(() => {
    try {
      return localStorage.getItem('dbb_username') || 'u/AcePilot';
    } catch {
      return 'u/AcePilot';
    }
  });

  const engineRef = useRef<GameEngine | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const touchedRef = useRef(false);
  const [showMobileControls, setShowMobileControls] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 900;
  });

  // Detect coarse touch devices, compact mobile viewports, or any real touch input
  useEffect(() => {
    const updateMobileMode = () => {
      const coarse = window.matchMedia('(pointer: coarse)').matches;
      setShowMobileControls(touchedRef.current || coarse || window.innerWidth < 900);
    };
    const onFirstTouch = () => {
      touchedRef.current = true;
      setShowMobileControls(true);
    };
    window.addEventListener('resize', updateMobileMode);
    window.addEventListener('touchstart', onFirstTouch, { passive: true, once: true });
    return () => {
      window.removeEventListener('resize', updateMobileMode);
      window.removeEventListener('touchstart', onFirstTouch);
    };
  }, []);

  // Block mobile browser scrolling / Reddit feed swipe everywhere during active gameplay
  useEffect(() => {
    const mainEl = mainRef.current;
    if (!mainEl || screen !== 'playing') return;
    const preventPlayScroll = (e: TouchEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input')) return;
      e.preventDefault();
    };
    mainEl.addEventListener('touchmove', preventPlayScroll, { passive: false });
    return () => {
      mainEl.removeEventListener('touchmove', preventPlayScroll);
    };
  }, [screen]);

  const handleJoystickChange = useCallback((joyX: number, joyY: number) => {
    const engine = engineRef.current;
    if (!engine) return;
    if (joyX !== 0 || joyY !== 0) {
      engine.input.pointerActive = false;
    }
    engine.input.joyX = joyX;
    engine.input.joyY = joyY;
  }, []);

  const isChoiceDayActive = simulateDay5 || (schedule.isPlayerChoiceDay && devBossOverride === null);
  const activeBossId: BossId = isChoiceDayActive
    ? day5ChosenBossId
    : (devBossOverride ?? schedule.todayBossId);
  const activeBossConfig = BOSS_CONFIGS[activeBossId] ?? BOSS_CONFIGS[0];

  // Poll active boss + player sprite/background loading until all level resources are ready
  useEffect(() => {
    let cancelled = false;
    const startedAt = Date.now();
    const check = () => {
      if (cancelled) return;
      const engine = engineRef.current;
      if (!engine) {
        setAssetProgress({ loaded: 0, total: 1, ready: false });
        return;
      }
      const prog = engine.getBossAssetProgress(activeBossId);
      const timedOut = Date.now() - startedAt > 6000;
      setAssetProgress(timedOut ? { ...prog, ready: true } : prog);
    };
    check();
    const timer = window.setInterval(check, 80);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeBossId]);

  const handleChooseDay5Boss = useCallback(
    (bossId: BossId) => {
      retroAudio.playUiClick();
      setDay5ChosenBossId(bossId);
      try {
        localStorage.setItem(`dbb_day5_choice_${schedule.dateKey}`, String(bossId));
      } catch {
        // Ignore storage errors
      }
    },
    [schedule.dateKey]
  );

  // Tick UTC daily countdown every second
  useEffect(() => {
    const interval = window.setInterval(() => {
      setSchedule(getDailySchedule());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const handleEngineReady = useCallback((engine: GameEngine | null) => {
    engineRef.current = engine;
  }, []);

  const handleVolumeChange = useCallback((nextVolume: number) => {
    retroAudio.unlock();
    retroAudio.setVolume(nextVolume);
    setVolume(retroAudio.getVolume());
    setMuted(retroAudio.isMuted());
  }, []);

  const handleToggleMute = useCallback(() => {
    retroAudio.unlock();
    const nextMuted = retroAudio.toggleMute();
    setVolume(retroAudio.getVolume());
    setMuted(nextMuted);
  }, []);

  const handleStartMode = useCallback((chosenMode: GameMode) => {
    retroAudio.unlock();
    retroAudio.playUiClick();
    setMode(chosenMode);
    setLastResult(null);
    setScreen('playing');
    setRunNonce((n) => n + 1);
  }, []);

  const handleRestart = useCallback(() => {
    retroAudio.unlock();
    retroAudio.playUiClick();
    setLastResult(null);
    setScreen('playing');
    setRunNonce((n) => n + 1);
  }, []);

  const handleExitMenu = useCallback(() => {
    retroAudio.playUiClick();
    setScreen('menu');
  }, []);

  const handleNextBoss = useCallback(() => {
    retroAudio.unlock();
    retroAudio.playUiClick();
    const nextId = (((activeBossId + 1) % BOSS_CONFIGS.length) as BossId);
    setDevBossOverride(nextId);
    setLastResult(null);
    setScreen('playing');
    setRunNonce((n) => n + 1);
  }, [activeBossId]);

  const handleRunComplete = useCallback((result: RunResult) => {
    setLastResult(result);
    setScreen('gameover');
  }, []);

  const handleUsernameChange = useCallback((nextName: string) => {
    setUsername(nextName);
    try {
      localStorage.setItem('dbb_username', nextName);
    } catch {
      // Ignore storage errors
    }
  }, []);

  return (
    <main
      ref={mainRef}
      className={`fixed inset-0 flex h-dvh w-screen items-center justify-center bg-[#140e0a] overflow-hidden select-none ${
        screen === 'playing' ? 'touch-none' : ''
      }`}
    >
      {/* 16:9 Responsive Viewport Frame (scales to fill without stretching) */}
      <div
        className="relative aspect-video max-h-full overflow-hidden bg-[#24160e]"
        style={{
          width: 'min(100vw, calc(100vh * 16 / 9))',
        }}
      >
        <GameCanvas
          active={screen === 'playing'}
          preview={screen === 'menu'}
          mode={mode}
          bossId={activeBossId}
          runNonce={runNonce}
          onHudUpdate={setHud}
          onRunComplete={handleRunComplete}
          onEngineReady={handleEngineReady}
        />

        {!assetProgress.ready && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#140e0a]/95 p-6 text-center text-[#fff3d6]">
            <span className="text-xs font-bold uppercase tracking-[0.22em] text-[#f5b038]">
              LOADING LEVEL RESOURCES
            </span>
            <h2 className="mt-1 font-display text-3xl sm:text-4xl text-[#ffe58f]">
              {activeBossConfig.name}
            </h2>
            <p className="mt-0.5 text-xs font-semibold text-[#d9bfa0]">
              {activeBossConfig.title}
            </p>
            <div className="mt-4 h-5 w-64 overflow-hidden rounded-full border-2 border-[#fff3d6] bg-[#2a1b12]">
              <div
                className="h-full bg-[#f5b038] transition-[width] duration-150"
                style={{
                  width: `${Math.round((assetProgress.loaded / Math.max(1, assetProgress.total)) * 100)}%`,
                }}
              />
            </div>
            <div className="mt-2 text-xs font-bold tabular-nums text-[#ffe58f]">
              {Math.round((assetProgress.loaded / Math.max(1, assetProgress.total)) * 100)}% (
              {assetProgress.loaded}/{assetProgress.total} assets)
            </div>
          </div>
        )}

        {screen === 'menu' && (
          <ModeSelectMenu
            schedule={schedule}
            selectedBossId={activeBossId}
            isDevOverride={devBossOverride !== null || simulateDay5}
            isChoiceDayActive={isChoiceDayActive}
            simulateDay5={simulateDay5}
            volume={volume}
            muted={muted}
            onStartMode={handleStartMode}
            onOpenLeaderboard={() => {
              retroAudio.playUiClick();
              setLeaderboardOpen(true);
            }}
            onVolumeChange={handleVolumeChange}
            onToggleMute={handleToggleMute}
            onChooseDay5Boss={handleChooseDay5Boss}
            onToggleSimulateDay5={() => {
              retroAudio.playUiClick();
              setDevBossOverride(null);
              setSimulateDay5((v) => !v);
            }}
            onSelectDevBoss={(bId) => {
              retroAudio.playUiClick();
              setSimulateDay5(false);
              setDevBossOverride(bId);
            }}
          />
        )}

        {screen === 'playing' && (
          <HudOverlay
            hud={hud}
            volume={volume}
            muted={muted}
            mobileLayout={showMobileControls}
            onVolumeChange={handleVolumeChange}
            onToggleMute={handleToggleMute}
            onPause={() => engineRef.current?.pause()}
            onResume={() => engineRef.current?.resume()}
            onRestart={handleRestart}
            onExitMenu={handleExitMenu}
            onTriggerSuper={() => engineRef.current?.triggerSuper()}
          />
        )}

        {screen === 'gameover' && lastResult && (
          <GameOverModal
            result={lastResult}
            username={username}
            onChangeUsername={handleUsernameChange}
            onPlayAgain={handleRestart}
            onNextBoss={lastResult.won && lastResult.mode === 'boss_hunt' ? handleNextBoss : undefined}
            onOpenFullLeaderboard={() => {
              retroAudio.playUiClick();
              setLeaderboardOpen(true);
            }}
            onExitMenu={handleExitMenu}
          />
        )}

        <LeaderboardModal
          open={leaderboardOpen}
          bossId={activeBossId}
          dateKey={schedule.dateKey}
          initialMode={mode}
          username={username}
          onClose={() => {
            retroAudio.playUiClick();
            setLeaderboardOpen(false);
          }}
        />
      </div>

      <MobileJoystick
        active={screen === 'playing' && hud.phase === 'playing' && showMobileControls}
        onChange={handleJoystickChange}
      />
    </main>
  );
};

export default App;
