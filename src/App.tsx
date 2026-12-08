import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameCanvas } from './components/GameCanvas';
import { GameOverModal } from './components/GameOverModal';
import { HudOverlay } from './components/HudOverlay';
import { LeaderboardModal } from './components/LeaderboardModal';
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
  const [screen, setScreen] = useState<ScreenView>('menu');
  const [mode, setMode] = useState<GameMode>('boss_hunt');
  const [runNonce, setRunNonce] = useState(0);
  const [hud, setHud] = useState<EngineStateSnapshot>(INITIAL_HUD);
  const [lastResult, setLastResult] = useState<RunResult | null>(null);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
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

  const activeBossId: BossId = devBossOverride ?? schedule.todayBossId;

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
    <main className="flex h-screen w-screen items-center justify-center bg-[#140e0a] overflow-hidden">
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

        {screen === 'menu' && (
          <ModeSelectMenu
            schedule={schedule}
            selectedBossId={activeBossId}
            isDevOverride={devBossOverride !== null}
            volume={volume}
            muted={muted}
            onStartMode={handleStartMode}
            onOpenLeaderboard={() => {
              retroAudio.playUiClick();
              setLeaderboardOpen(true);
            }}
            onVolumeChange={handleVolumeChange}
            onToggleMute={handleToggleMute}
            onSelectDevBoss={(bId) => {
              retroAudio.playUiClick();
              setDevBossOverride(bId);
            }}
          />
        )}

        {screen === 'playing' && (
          <HudOverlay
            hud={hud}
            volume={volume}
            muted={muted}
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
    </main>
  );
};

export default App;
