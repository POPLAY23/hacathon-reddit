import { retroAudio } from './audio';
import {
  KITSUNE_ENDLESS_PHASE2_DAMAGE,
  KitsuneBehavior,
  KitsuneBehaviorCallbacks,
} from './behaviors/kitsuneBehavior';
import {
  PHARAOH_ENDLESS_PHASE2_DAMAGE,
  PharaohBehavior,
  PharaohBehaviorCallbacks,
} from './behaviors/pharaohBehavior';
import {
  POSEIDON_ENDLESS_PHASE2_DAMAGE,
  POSEIDON_REST_X,
  POSEIDON_REST_Y,
  PoseidonBehavior,
  PoseidonBehaviorCallbacks,
} from './behaviors/poseidonBehavior';
import {
  THOR_ENDLESS_PHASE2_DAMAGE,
  THOR_PHASE2_HP,
  ThorBehavior,
  ThorBehaviorCallbacks,
} from './behaviors/thorBehavior';
import { getBossConfig } from './bosses';
import { getDailySchedule } from './dailyScheduler';
import { ParallaxManager } from './parallax';
import { CartoonRenderer } from './renderer';
import {
  BeamHazard,
  BOSS_PHASE1_HP,
  BOSS_PHASE2_HP,
  BossAttackPose,
  BossId,
  BossState,
  EngineStateSnapshot,
  FIXED_DT,
  FloatingText,
  GameMode,
  GamePhase,
  InputState,
  ObeliskBlockKind,
  Particle,
  PillarObstacle,
  PillarSegment,
  PLAYER_MAX_HP,
  PlayerState,
  POWERUP_OVERDRIVE_DURATION,
  POWERUP_SHIELD_DURATION,
  POWERUP_SPREAD_DURATION,
  PowerUpOrb,
  PowerUpType,
  Projectile,
  RunResult,
  SpinningBlade,
  SUPER_MAX_CHARGE,
  SUPER_SEGMENT_COST,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
} from './types';

const PLAYER_SPEED = 355;
const PLAYER_MIN_X = 52;
const PLAYER_MAX_X = 615;
const PLAYER_MIN_Y = 48;
const PLAYER_MAX_Y = VIRTUAL_HEIGHT - 66;
const PLAYER_FIRE_INTERVAL = 0.105;
const PLAYER_BULLET_SPEED = 760;
const PLAYER_BULLET_DAMAGE = 26;
const PLAYER_WEAKPOINT_MULTIPLIER = 1.5;
const SUPER_DURATION = 1.15;
const SUPER_TICK_INTERVAL = 0.085;
const SUPER_TICK_DAMAGE = 28; // ~364 dmg total over 1.15s burst
const PLAY_FLOOR_Y = VIRTUAL_HEIGHT - 44;
const POWERUP_DROP_CHANCE = 0.15;
const MIN_OBELISK_GAP = 132;
const MIN_OPEN_GAP_WITH_RELIC = 96;
const MIN_PILLAR_HORIZONTAL_SPACING = 150;
const POWERUP_ORB_SPEED = 110;
const POWERUP_ORB_BOB_AMP = 12;
const MOBILE_WORLD_PACE_SCALE = 0.75;

/**
 * Returns 0.75 on mobile touch devices (coarse pointer or mobile UA) so obelisks,
 * hazards, and boss attacks run 25% slower on phones/tablets, and 1.0 on PC.
 */
export function getWorldPaceScale(
  coarsePointer?: boolean,
  userAgent?: string
): number {
  const isCoarse =
    coarsePointer ??
    (typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches);
  const ua = userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  return isCoarse || isMobileUa ? MOBILE_WORLD_PACE_SCALE : 1.0;
}
const POWERUP_ORB_BOB_FREQ = 4.2;
const POWERUP_MAGNET_RADIUS = 95;
const POWERUP_TYPES: readonly PowerUpType[] = ['SPREAD', 'SHIELD', 'OVERDRIVE', 'REPAIR'];

const BOSS_POSE_PRIORITY: Record<BossAttackPose, number> = {
  idle: 0,
  summon_pillar: 1,
  summon_blade: 1,
  rocket_command: 2,
  volley_windup: 3,
  volley_strike: 3,
  mortar_charge: 3,
  mortar_launch: 3,
  beam_charge: 4,
  beam_fire: 4,
  roar: 5,
};

export interface EngineCallbacks {
  onHudUpdate: (snapshot: EngineStateSnapshot) => void;
  onRunComplete: (result: RunResult) => void;
}

export class GameEngine {
  private ctx: CanvasRenderingContext2D;
  private viewportLayout = {
    cssW: VIRTUAL_WIDTH,
    cssH: VIRTUAL_HEIGHT,
    dpr: 1,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  };
  private renderer = new CartoonRenderer();
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private destroyed = false;
  private lastFrameTime = 0;
  private accumulator = 0;
  private hudEmitTimer = 0;

  private phase: GamePhase = 'ready';
  private mode: GameMode = 'boss_hunt';
  private worldPaceScale = getWorldPaceScale();
  private time = 0;
  private elapsedSeconds = 0;
  private scrollDistance = 0;
  private escalationLevel = 1;
  private comboCount = 0;
  private maxCombo = 0;
  private comboTimer = 0;
  private hitsTaken = 0;
  private superTickTimer = 0;
  private superWasReady = false;
  private phase1TauntTriggered = false;

  private shakeMagnitude = 0;
  private shakeX = 0;
  private shakeY = 0;
  private flashAlpha = 0;
  private bannerText: string | null = null;
  private bannerTimer = 0;

  private player: PlayerState;
  private boss: BossState;
  private pharaohBehavior = new PharaohBehavior();
  private pharaohCallbacks: PharaohBehaviorCallbacks;
  private kitsuneBehavior = new KitsuneBehavior();
  private kitsuneCallbacks: KitsuneBehaviorCallbacks;
  private poseidonBehavior = new PoseidonBehavior();
  private poseidonCallbacks: PoseidonBehaviorCallbacks;
  private thorBehavior = new ThorBehavior();
  private thorCallbacks: ThorBehaviorCallbacks;
  private parallaxManager = new ParallaxManager();
  private underwaterBuoyancyPrev = 0;

  // Pre-allocated object pools (zero GC spikes during active gameplay)
  private projectiles: Projectile[] = [];
  private pillars: PillarObstacle[] = [];
  private blades: SpinningBlade[] = [];
  private beams: BeamHazard[] = [];
  private powerUpOrbs: PowerUpOrb[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];

  public input: InputState = {
    up: false,
    down: false,
    left: false,
    right: false,
    fire: false,
    superPressed: false,
    pointerActive: false,
    pointerTargetX: 160,
    pointerTargetY: VIRTUAL_HEIGHT / 2,
    joyX: 0,
    joyY: 0,
  };

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks, initialBossId: BossId = 0) {
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.callbacks = callbacks;

    this.initPools();
    this.pharaohCallbacks = this.createPharaohCallbacks();
    this.kitsuneCallbacks = this.createKitsuneCallbacks();
    this.poseidonCallbacks = this.createPoseidonCallbacks();
    this.thorCallbacks = this.createThorCallbacks();
    this.player = this.createInitialPlayer();
    this.boss = this.createInitialBoss(initialBossId, 'boss_hunt');
    this.renderer.ensureBossAssetsLoaded(initialBossId);
    retroAudio.setActiveBoss(initialBossId);
    this.parallaxManager.setBossArchetype(this.boss.config.slug);
    this.updateParallaxAfterCamera();
    if (this.isPharaohBoss()) {
      this.pharaohBehavior.resetForPreview(this.boss);
    } else if (this.isKitsuneBoss()) {
      this.kitsuneBehavior.resetForPreview(this.boss);
    } else if (this.isPoseidonBoss()) {
      this.poseidonBehavior.resetForPreview(this.boss);
    } else if (this.isThorBoss()) {
      this.thorBehavior.resetForPreview(this.boss);
    }

    // Start gentle idle preview loop for the title screen
    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private isPharaohBoss(): boolean {
    return this.boss.config.slug === 'pharaoh_pillar';
  }

  private isKitsuneBoss(): boolean {
    return this.boss.config.slug === 'kitsune';
  }

  private isPoseidonBoss(): boolean {
    return this.boss.config.slug === 'poseidon';
  }

  private isThorBoss(): boolean {
    return this.boss.config.slug === 'thor';
  }

  private getBossScale(): number {
    if (this.isPharaohBoss()) return this.pharaohBehavior.getBossScale();
    if (this.isKitsuneBoss()) return this.kitsuneBehavior.getBossScale();
    if (this.isThorBoss()) return this.thorBehavior.getBossScale();
    return 1;
  }

  private isBossPhaseTransitionActive(): boolean {
    return (
      this.boss.isTransitioning ||
      (this.isPharaohBoss() && this.pharaohBehavior.isAbsorbing()) ||
      (this.isKitsuneBoss() && this.kitsuneBehavior.isTransitioning()) ||
      (this.isPoseidonBoss() && this.poseidonBehavior.isAwakening()) ||
      (this.isThorBoss() && this.thorBehavior.isTransitioning())
    );
  }

  private isBossInvulnerable(): boolean {
    const b = this.boss;
    if (b.defeated || this.isBossPhaseTransitionActive()) return true;
    if (this.isPoseidonBoss() && this.poseidonBehavior.isEntering()) return true;
    const bossScale = this.getBossScale();
    const leftEdge = b.x - b.config.bodyHitbox.width * 0.5 * bossScale;
    return leftEdge >= VIRTUAL_WIDTH;
  }

  public isPaused(): boolean {
    return this.phase === 'paused';
  }

  public getPlayerPosition(): { x: number; y: number } {
    return { x: this.player.x, y: this.player.y };
  }

  public setViewportLayout(layout: {
    cssW: number;
    cssH: number;
    dpr: number;
    scale: number;
    offsetX: number;
    offsetY: number;
  }): void {
    this.viewportLayout = {
      cssW: Math.max(1, layout.cssW),
      cssH: Math.max(1, layout.cssH),
      dpr: Math.max(1, Math.min(2, layout.dpr)),
      scale: Math.max(0.1, layout.scale),
      offsetX: layout.offsetX,
      offsetY: layout.offsetY,
    };
  }

  /**
   * UNIVERSAL TWO-BAR BOSS HEALTH SYSTEM (ALL BOSSES):
   * Phase 1 = 5,000 HP -> at 0 HP (or 5k damage in Endless Fury), enters Phase 2 transition (~2.2-2.4s),
   * smoothly refilling HUD health bar to 10,000 HP! Boss only dies when Phase 2 10,000 HP reaches 0!
   */
  private checkBossPhase2Trigger(): boolean {
    const b = this.boss;
    if (b.phase !== 1) return false;

    if (this.isPharaohBoss()) {
      if (!this.pharaohBehavior.isPhase1()) return false;
      const triggered = b.immortal
        ? b.totalDamageTaken >= PHARAOH_ENDLESS_PHASE2_DAMAGE
        : b.hp <= 0;
      if (!triggered) return false;

      if (!b.immortal) b.hp = 0;
      this.clearHostileHazards(true);
      this.pharaohBehavior.triggerPhase2Absorb(b, this.pharaohCallbacks);
      this.bannerText = b.immortal ? '5K! SOLAR PHASE 2!' : 'PHASE 2: SOLAR AWAKENING!';
      this.bannerTimer = 2.15;
      this.emitHudSnapshot();
      return true;
    }

    if (this.isKitsuneBoss()) {
      if (!this.kitsuneBehavior.isPhase1()) return false;
      const triggered = b.immortal
        ? b.totalDamageTaken >= KITSUNE_ENDLESS_PHASE2_DAMAGE
        : b.hp <= 0;
      if (!triggered) return false;

      if (!b.immortal) b.hp = 0;
      this.clearHostileHazards(true);
      this.kitsuneBehavior.triggerLunarTransition(b, this.kitsuneCallbacks);
      this.bannerText = b.immortal ? '5K! LUNAR PHASE 2!' : 'PHASE 2: LUNAR AWAKENING!';
      this.bannerTimer = 2.25;
      this.emitHudSnapshot();
      return true;
    }

    if (this.isPoseidonBoss()) {
      if (!this.poseidonBehavior.isPhase1()) return false;
      const triggered = b.immortal
        ? b.totalDamageTaken >= POSEIDON_ENDLESS_PHASE2_DAMAGE
        : b.hp <= 0;
      if (!triggered) return false;

      if (!b.immortal) b.hp = 0;
      this.clearHostileHazards(true);
      this.poseidonBehavior.triggerPhase2Awakening(b, this.poseidonCallbacks);
      this.bannerText = 'PHASE 2: WRATH OF THE AEGEAN!';
      this.bannerTimer = 2.25;
      this.emitHudSnapshot();
      return true;
    }

    if (this.isThorBoss()) {
      if (!this.thorBehavior.isPhase1()) return false;
      const triggered = b.immortal
        ? b.totalDamageTaken >= THOR_ENDLESS_PHASE2_DAMAGE
        : b.hp <= 0;
      if (!triggered) return false;

      if (!b.immortal) b.hp = 0;
      this.clearHostileHazards(true);
      this.thorBehavior.triggerStormAwakening(b, this.thorCallbacks);
      this.bannerText = b.immortal ? '5K! ALLFATHER TEMPEST!' : 'PHASE 2: STORM AWAKENING!';
      this.bannerTimer = 2.25;
      this.emitHudSnapshot();
      return true;
    }

    // All other / future bosses share the exact universal 5,000 HP -> 2.2s transition -> 10,000 HP system!
    const triggered = b.immortal ? b.totalDamageTaken >= BOSS_PHASE1_HP : b.hp <= 0;
    if (!triggered) return false;

    b.phase = 2;
    b.isTransitioning = true;
    b.genericPhaseTimer = 0;
    b.genericPhaseDuration = 2.2;
    b.enraged = true;
    if (!b.immortal) {
      b.maxHp = BOSS_PHASE2_HP;
      b.hp = 0;
    }
    this.clearHostileHazards(true);
    this.flashAlpha = 0.45;
    this.addShake(12);
    this.requestBossPose('roar', 2.2, true);
    this.spawnExplosion(b.x, b.y, b.config.palette.uiAccent, 26);
    retroAudio.playPowerUpChord();
    this.bannerText = 'PHASE 2!';
    this.bannerTimer = 2.1;
    this.emitHudSnapshot();
    return true;
  }

  private createKitsuneCallbacks(): KitsuneBehaviorCallbacks {
    return {
      spawnParticle: (opts) => this.spawnParticle(opts),
      spawnExplosion: (x, y, color, count) => this.spawnExplosion(x, y, color, count),
      spawnHitSparks: (x, y, color, count) => this.spawnHitSparks(x, y, color, count),
      spawnFloatingText: (x, y, text, color, scale) =>
        this.spawnFloatingText(x, y, text, color, scale),
      addShake: (amount) => this.addShake(amount),
      setFlashAlpha: (alpha) => {
        this.flashAlpha = Math.max(this.flashAlpha, alpha);
      },
      onHowlStart: () => {
        retroAudio.playKitsuneHowl();
        retroAudio.setKitsuneAmbienceIntensity(2);
      },
      onTransformBurst: () => {
        retroAudio.playKitsunePhase2Burst();
      },
      onPhase2Complete: () => {
        this.bannerText = 'NINE-TAILED SPIRIT — FIGHT!';
        this.bannerTimer = 1.2;
        retroAudio.setKitsuneAmbienceIntensity(2);
        this.emitHudSnapshot();
      },
      onTailTipDamaged: () => {
        retroAudio.playHit(true);
      },
      onTailTipDestroyed: (bonusDamage, superCharge) => {
        retroAudio.playKitsuneBurst();
        this.addSuperCharge(superCharge);
        this.applyBossBonusDamage(bonusDamage, '#ff8ae2');
      },
      onBiteTelegraph: () => {
        retroAudio.playKitsuneBiteTelegraph();
      },
      onBiteSnap: () => {
        retroAudio.playKitsuneBiteSnap();
      },
      onTailRayCharge: () => {
        retroAudio.playKitsuneTailRayCharge();
      },
      onTailRayFire: () => {
        retroAudio.playKitsuneTailRayFire();
      },
      onMoonLaunch: () => {
        retroAudio.playKitsuneMoonLaunch();
      },
      onOrbCharge: () => {
        retroAudio.playKitsuneOrbCharge();
      },
      onOrbLaser: () => {
        retroAudio.playKitsuneOrbLaser();
      },
      onDamagePlayer: () => {
        this.damagePlayer();
      },
    };
  }

  private createThorCallbacks(): ThorBehaviorCallbacks {
    return {
      spawnParticle: (opts) => this.spawnParticle(opts),
      spawnExplosion: (x, y, color, count) => this.spawnExplosion(x, y, color, count),
      spawnHitSparks: (x, y, color, count) => this.spawnHitSparks(x, y, color, count),
      spawnFloatingText: (x, y, text, color, scale) =>
        this.spawnFloatingText(x, y, text, color, scale),
      spawnSparkProjectile: (opts) => {
        this.spawnProjectile({
          fromPlayer: false,
          isSuper: false,
          x: opts.x,
          y: opts.y,
          vx: opts.vx,
          vy: opts.vy,
          radius: opts.radius,
          damage: 1,
          color: opts.color,
          outlineColor: this.boss.config.palette.ink,
          shape: 'lightning',
        });
      },
      addShake: (amount) => this.addShake(amount),
      setFlashAlpha: (alpha) => {
        this.flashAlpha = Math.max(this.flashAlpha, alpha);
      },
      onPhase2SkyCall: () => {
        retroAudio.playThorPhase2SkyCall();
        retroAudio.setThorAmbienceIntensity(2);
      },
      onPhase2HammerStrike: () => {
        retroAudio.playThorHardThunder(1.0);
      },
      onPhase2Laugh: () => {
        retroAudio.playThorPhase2Laugh();
      },
      onPhase2Burst: () => {
        retroAudio.playThorPhase2Burst();
      },
      onAmbientHardThunder: () => {
        retroAudio.playThorHardThunder(0.72);
      },
      onPhase2Complete: () => {
        this.boss.phase = 2;
        this.boss.isTransitioning = false;
        this.boss.enraged = true;
        if (!this.boss.immortal) {
          this.boss.maxHp = THOR_PHASE2_HP;
          this.boss.hp = THOR_PHASE2_HP;
        }
        retroAudio.setThorAmbienceIntensity(2);
        this.bannerText = 'GOD OF THUNDER — FIGHT!';
        this.bannerTimer = 1.3;
        this.emitHudSnapshot();
      },
      onMjolnirTelegraph: () => {
        this.requestBossPose('volley_windup', 0.55, true);
        retroAudio.playThorMjolnirTelegraph();
      },
      onMjolnirThrow: () => {
        this.requestBossPose('volley_strike', 0.65, true);
        retroAudio.playThorMjolnirThrow();
      },
      onMjolnirApexBurst: () => {
        retroAudio.playThorMjolnirApexBurst();
      },
      onMjolnirDeflect: () => {
        retroAudio.playThorMjolnirDeflect();
        this.addSuperCharge(6);
      },
      onMjolnirCatch: () => {
        retroAudio.playThorMjolnirCatch();
      },
      onSkyfallTelegraph: () => {
        this.requestBossPose('beam_charge', 0.85, true);
        retroAudio.playThorSkyfallTelegraph();
      },
      onSkyfallStrike: () => {
        retroAudio.playThorThunderStrike();
      },
      onStormOrbsSummon: () => {
        this.requestBossPose('summon_blade', 0.65, true);
        retroAudio.playThorStormOrbsSummon();
      },
      onStormOrbDamaged: () => {
        retroAudio.playThorShieldBlock();
      },
      onStormOrbDestroyed: (bonusDamage, superCharge) => {
        retroAudio.playThorStormOrbShatter();
        this.addSuperCharge(superCharge);
        this.applyBossBonusDamage(bonusDamage, '#6cf4ff');
      },
      onStormShieldBlock: () => {
        retroAudio.playThorShieldBlock();
      },
      onLightningGrab: () => {
        this.requestBossPose('volley_windup', 0.48, true);
        retroAudio.playThorLightningGrab();
      },
      onLightningThrow: () => {
        this.requestBossPose('volley_strike', 0.42, true);
        retroAudio.playThorLightningThrow();
      },
      onBifrostCharge: () => {
        this.requestBossPose('beam_charge', 0.88, true);
        retroAudio.playThorBifrostCharge();
      },
      onBifrostFire: () => {
        this.requestBossPose('beam_fire', 0.92, true);
        retroAudio.playThorBifrostFire();
      },
      onDamagePlayer: () => {
        this.damagePlayer();
      },
    };
  }

  private createPoseidonCallbacks(): PoseidonBehaviorCallbacks {
    return {
      spawnParticle: (opts) => this.spawnParticle(opts),
      spawnExplosion: (x, y, color, count) => this.spawnExplosion(x, y, color, count),
      spawnHitSparks: (x, y, color, count) => this.spawnHitSparks(x, y, color, count),
      spawnFloatingText: (x, y, text, color, scale) =>
        this.spawnFloatingText(x, y, text, color, scale),
      spawnProjectile: (opts) =>
        this.spawnProjectile({
          fromPlayer: false,
          isSuper: false,
          x: opts.x,
          y: opts.y,
          vx: opts.vx,
          vy: opts.vy,
          radius: opts.radius,
          damage: 1,
          color: opts.color,
          outlineColor: opts.outlineColor,
          shape: opts.shape,
          sineAmp: opts.sineAmp,
          sineFreq: opts.sineFreq,
        }),
      maybeDropPowerUp: (x, y, chance) => {
        if (Math.random() < chance) {
          const picked = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
          this.spawnPowerUpOrb(x, y, picked);
        }
      },
      addSuperCharge: (amount) => this.addSuperCharge(amount),
      addShake: (amount) => this.addShake(amount),
      setFlashAlpha: (alpha) => {
        this.flashAlpha = Math.max(this.flashAlpha, alpha);
      },
      onSummonMarbleColumn: (speedMult) => {
        this.spawnSegmentedPillar(speedMult);
      },
      onWhirlpoolCast: () => {
        retroAudio.playWhirlpoolChurn();
      },
      onWhirlpoolHit: () => {
        retroAudio.playUnderwaterHit(false, false);
      },
      onWhirlpoolBreak: () => {
        retroAudio.playWhirlpoolBreak();
      },
      onTridentCharge: () => {
        retroAudio.playTridentChargeSwirl();
      },
      onTridentThrow: () => {
        retroAudio.playTridentThrow();
      },
      onTridentCatch: () => {
        retroAudio.playTridentCatch();
      },
      onTridentCommand: () => {
        retroAudio.playTridentCommand();
      },
      onFishSwarmStart: () => {
        retroAudio.playFishSwarm();
      },
      onFishPop: () => {
        retroAudio.playFishPop();
      },
      onEarthshakerSlam: () => {
        retroAudio.playEarthshakerSlam();
      },
      onHydroBubbleCast: () => {
        retroAudio.playHydroBubbleCast();
      },
      onHydroBubbleBurst: () => {
        retroAudio.playHydroBubbleBurst();
      },
      onTidalWaveFire: () => {
        retroAudio.playTridentWave();
      },
      onGeyserWarning: () => {
        retroAudio.playGeyserWarning();
      },
      onGeyserErupt: () => {
        retroAudio.playGeyserErupt();
      },
      onTorrentCascade: () => {
        retroAudio.playTorrentCascade();
      },
      onAwakenStart: () => {
        this.bannerText = 'POSEIDON AWAKENS...';
        this.bannerTimer = 1.25;
        retroAudio.playPoseidonAwaken();
        retroAudio.setUnderwaterAmbienceIntensity(2);
        this.emitHudSnapshot();
      },
      onPhase2Roar: () => {
        this.bannerText = 'PHASE II — WRATH OF THE AEGEAN!';
        this.bannerTimer = 1.65;
        retroAudio.playPoseidonPhase2Roar();
        this.emitHudSnapshot();
      },
      onAwakenComplete: () => {
        this.bannerText = 'WRATH OF THE AEGEAN — FIGHT!';
        this.bannerTimer = 1.25;
        retroAudio.setUnderwaterAmbienceIntensity(2);
        this.emitHudSnapshot();
      },
      onUnderwaterThunder: () => {
        retroAudio.playUnderwaterThunder();
      },
      onDamagePlayer: () => {
        this.damagePlayer();
      },
    };
  }

  private createPharaohCallbacks(): PharaohBehaviorCallbacks {
    return {
      spawnParticle: (opts) => this.spawnParticle(opts),
      spawnExplosion: (x, y, color, count) => this.spawnExplosion(x, y, color, count),
      spawnHitSparks: (x, y, color, count) => this.spawnHitSparks(x, y, color, count),
      spawnFloatingText: (x, y, text, color, scale) =>
        this.spawnFloatingText(x, y, text, color, scale),
      addShake: (amount) => this.addShake(amount),
      setFlashAlpha: (alpha) => {
        this.flashAlpha = Math.max(this.flashAlpha, alpha);
      },
      onSolarAbsorbStart: (duration) => {
        retroAudio.playSolarAwakening(duration);
        retroAudio.setWindIntensity(2);
      },
      onPowerUpGrowth: () => {
        retroAudio.playSolarAwakeningBurst();
      },
      onPhase2Complete: () => {
        this.bannerText = 'PHASE 2 — FIGHT!';
        this.bannerTimer = 1.1;
        this.requestBossPose('roar', 0.65, true);
        retroAudio.setWindIntensity(2);
        this.emitHudSnapshot();
      },
      onRocketAim: (isHoming) => {
        retroAudio.playRocketAim(isHoming);
      },
      onRocketLaunch: (isHoming) => {
        retroAudio.playRocketLaunch(isHoming);
      },
      onRocketDamaged: () => {
        retroAudio.playRocketHit();
      },
      onRocketHitPlayer: () => {
        this.damagePlayer();
      },
      onRequestPose: (pose, duration, force) => {
        this.requestBossPose(pose, duration, force);
      },
      onRocketDestroyed: (bonusDamage, superCharge) => {
        retroAudio.playRocketDestroy();
        this.addSuperCharge(superCharge);
        this.applyBossBonusDamage(bonusDamage, '#ffe55c');
      },
    };
  }

  private initPools(): void {
    this.projectiles = Array.from({ length: 180 }, () => ({
      active: false,
      fromPlayer: true,
      isSuper: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 6,
      damage: 20,
      color: '#ffe55c',
      outlineColor: '#1b110a',
      shape: 'pellet',
      age: 0,
      sineAmp: 0,
      sineFreq: 0,
      baseY: 0,
      gravity: 0,
      rotation: 0,
    }));

    this.pillars = Array.from({ length: 12 }, () => ({
      active: false,
      x: 0,
      width: 66,
      speed: 180,
      segments: [],
      passed: false,
    }));

    this.blades = Array.from({ length: 16 }, () => ({
      active: false,
      x: 0,
      y: 0,
      baseY: 0,
      vx: -200,
      radius: 24,
      rotation: 0,
      rotSpeed: 8,
      waveAmp: 0,
      waveFreq: 0,
      age: 0,
      color: '#ffd447',
      style: 'chakram',
    }));

    this.beams = Array.from({ length: 4 }, () => ({
      active: false,
      y: 250,
      originX: 770,
      fromSun: false,
      height: 54,
      warningTimer: 0,
      activeTimer: 0,
      maxWarning: 0.9,
      maxActive: 0.7,
      color: '#ffef6b',
    }));

    this.powerUpOrbs = Array.from({ length: 12 }, () => ({
      active: false,
      type: 'SPREAD',
      x: 0,
      y: 0,
      baseY: 0,
      vx: POWERUP_ORB_SPEED,
      radius: 17,
      age: 0,
    }));

    this.particles = Array.from({ length: 240 }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 6,
      maxSize: 12,
      life: 0,
      maxLife: 0.5,
      color: '#fff2a6',
      outline: false,
      shape: 'circle',
      rotation: 0,
      vRot: 0,
      gravity: 0,
    }));

    this.floatingTexts = Array.from({ length: 48 }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -40,
      text: '',
      color: '#fff599',
      scale: 1,
      life: 0,
      maxLife: 0.7,
    }));
  }

  public getBossAssetProgress(bossId: BossId): { loaded: number; total: number; ready: boolean } {
    return this.renderer.getBossAssetProgress(bossId);
  }

  private createInitialPlayer(): PlayerState {
    return {
      x: 155,
      y: VIRTUAL_HEIGHT * 0.48,
      vx: 0,
      vy: 0,
      radius: 13, // Forgiving arcade hurtbox radius
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      invulnTimer: 0.8,
      fireCooldown: 0.15,
      superCharge: 0,
      superActiveTimer: 0,
      tiltAngle: 0,
      animPhase: 0,
      propellerAngle: 0,
      wingPhase: 0,
      riderPose: 'normal',
      riderHurtTimer: 0,
      riderCommandTimer: 0,
      riderLeanAngle: 0,
      muzzleFlashTimer: 0,
      hurtFlashTimer: 0,
      spreadTimer: 0,
      overdriveTimer: 0,
      shieldTimer: 0,
    };
  }

  private createInitialBoss(bossId: BossId, mode: GameMode): BossState {
    const config = getBossConfig(bossId);
    const immortal = mode === 'endless_fury';
    const isKitsune = config.slug === 'kitsune';
    const isPoseidon = config.slug === 'poseidon';
    const startX = isKitsune ? 775 : isPoseidon ? POSEIDON_REST_X : 805;
    const startY = isKitsune ? 286 : isPoseidon ? POSEIDON_REST_Y : VIRTUAL_HEIGHT * 0.47;
    return {
      config,
      x: startX,
      y: startY,
      baseY: startY,
      hp: immortal ? Number.POSITIVE_INFINITY : BOSS_PHASE1_HP,
      maxHp: BOSS_PHASE1_HP,
      phase: 1,
      isTransitioning: false,
      genericPhaseTimer: 0,
      genericPhaseDuration: 2.2,
      immortal,
      hitFlashTimer: 0,
      weakPointFlashTimer: 0,
      attackCooldown: 1.6,
      pillarCooldown: 1.4,
      bladeCooldown: 3.0,
      telegraphTimer: 0,
      telegraphDuration: 0.7,
      telegraphType: null,
      telegraphY: VIRTUAL_HEIGHT * 0.5,
      mouthOpenAmount: 0,
      animTime: 0,
      enraged: false,
      defeated: false,
      defeatTimer: 0,
      totalDamageTaken: 0,
      pose: 'idle',
      poseTimer: 0,
      poseDuration: 0,
      poseCooldownTimer: 0,
      posePopTimer: 0,
      poseOffsetX: 0,
      poseOffsetY: 0,
      poseRotation: 0,
      poseScaleX: 1,
      poseScaleY: 1,
      slashArcTimer: 0,
      spearGlintTimer: 0,
    };
  }

  public resetInput(): void {
    this.input.up = false;
    this.input.down = false;
    this.input.left = false;
    this.input.right = false;
    this.input.fire = false;
    this.input.superPressed = false;
    this.input.pointerActive = false;
    this.input.joyX = 0;
    this.input.joyY = 0;
  }

  public resetFrameClock(): void {
    this.lastFrameTime = performance.now();
    this.accumulator = 0;
  }

  public previewBoss(bossId: BossId): void {
    if (this.destroyed) return;
    this.phase = 'ready';
    this.hudEmitTimer = 0;
    this.shakeMagnitude = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.flashAlpha = 0;
    this.bannerText = null;
    this.bannerTimer = 0;
    this.accumulator = 0;
    this.resetInput();
    retroAudio.stopDesertWind();
    retroAudio.stopKitsuneAmbience();
    retroAudio.stopUnderwaterAmbience();
    retroAudio.stopThorAmbience();
    this.underwaterBuoyancyPrev = 0;
    this.boss = this.createInitialBoss(bossId, this.mode);
    this.renderer.ensureBossAssetsLoaded(bossId);
    retroAudio.setActiveBoss(bossId);
    this.parallaxManager.setBossArchetype(this.boss.config.slug);
    this.updateParallaxAfterCamera();
    if (this.isPharaohBoss()) {
      this.pharaohBehavior.resetForPreview(this.boss);
    } else if (this.isKitsuneBoss()) {
      this.kitsuneBehavior.resetForPreview(this.boss);
    } else if (this.isPoseidonBoss()) {
      this.poseidonBehavior.resetForPreview(this.boss);
    } else if (this.isThorBoss()) {
      this.thorBehavior.resetForPreview(this.boss);
    }
    this.player = this.createInitialPlayer();
    this.clearEntities();
    this.lastFrameTime = performance.now();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = requestAnimationFrame(this.loop);
  }

  public start(mode: GameMode, bossId: BossId): void {
    if (this.destroyed) return;
    this.renderer.ensureBossAssetsLoaded(bossId);
    retroAudio.setActiveBoss(bossId);
    retroAudio.unlock();
    this.mode = mode;
    this.worldPaceScale = getWorldPaceScale();
    this.phase = 'playing';
    this.time = 0;
    this.elapsedSeconds = 0;
    this.scrollDistance = 0;
    this.hudEmitTimer = 0;
    this.escalationLevel = 1;
    this.comboCount = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.hitsTaken = 0;
    this.superTickTimer = 0;
    this.superWasReady = false;
    this.phase1TauntTriggered = false;
    this.shakeMagnitude = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.flashAlpha = 0;
    this.bannerText = 'READY? WALLOP!';
    this.bannerTimer = 1.35;
    this.resetInput();

    this.clearEntities();
    this.underwaterBuoyancyPrev = 0;
    this.player = this.createInitialPlayer();
    this.boss = this.createInitialBoss(bossId, mode);
    this.parallaxManager.setBossArchetype(this.boss.config.slug);
    this.updateParallaxAfterCamera();

    if (this.isPharaohBoss()) {
      this.pharaohBehavior.resetForStageStart(this.boss);
      this.bannerText = 'READY? WALLOP!';
      this.bannerTimer = 1.25;
      retroAudio.stopKitsuneAmbience();
      retroAudio.stopUnderwaterAmbience();
      retroAudio.stopThorAmbience();
      retroAudio.startDesertWind(1);
      retroAudio.playPharaohRoar('intro');
    } else if (this.isKitsuneBoss()) {
      this.kitsuneBehavior.resetForStageStart(this.boss);
      this.bannerText = 'READY? WALLOP!';
      this.bannerTimer = 1.25;
      retroAudio.stopDesertWind();
      retroAudio.stopUnderwaterAmbience();
      retroAudio.stopThorAmbience();
      retroAudio.startKitsuneAmbience(1);
    } else if (this.isPoseidonBoss()) {
      this.poseidonBehavior.resetForStageStart(this.boss);
      this.bannerText = 'READY? DIVE IN!';
      this.bannerTimer = 1.3;
      retroAudio.stopDesertWind();
      retroAudio.stopKitsuneAmbience();
      retroAudio.stopThorAmbience();
      retroAudio.startUnderwaterAmbience(1);
      retroAudio.playWhirlpoolChurn();
    } else if (this.isThorBoss()) {
      this.thorBehavior.resetForStageStart(this.boss);
      this.bannerText = 'READY? WALLOP!';
      this.bannerTimer = 1.25;
      retroAudio.stopDesertWind();
      retroAudio.stopKitsuneAmbience();
      retroAudio.stopUnderwaterAmbience();
      retroAudio.startThorAmbience(1);
      retroAudio.playThorThunderStrike();
    } else {
      retroAudio.stopDesertWind();
      retroAudio.stopKitsuneAmbience();
      retroAudio.stopUnderwaterAmbience();
      retroAudio.stopThorAmbience();
    }
    // Kick off the fight with an intimidating opening battle-cry pose!
    this.requestBossPose('roar', 0.85, true);

    this.emitHudSnapshot();

    this.lastFrameTime = performance.now();
    this.accumulator = 0;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = requestAnimationFrame(this.loop);
  }

  public pause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.resetInput();
      retroAudio.setWindPaused(true);
      retroAudio.setKitsuneAmbiencePaused(true);
      retroAudio.setUnderwaterAmbiencePaused(true);
      retroAudio.setThorAmbiencePaused(true);
      this.emitHudSnapshot();
    }
  }

  public resume(): void {
    if (this.destroyed) return;
    if (this.phase === 'paused') {
      this.phase = 'playing';
      this.resetInput();
      this.lastFrameTime = performance.now();
      this.accumulator = 0;
      retroAudio.setWindPaused(false);
      retroAudio.setKitsuneAmbiencePaused(false);
      retroAudio.setUnderwaterAmbiencePaused(false);
      retroAudio.setThorAmbiencePaused(false);
      this.emitHudSnapshot();
      if (this.rafId === null) {
        this.rafId = requestAnimationFrame(this.loop);
      }
    }
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.pause();
    } else if (this.phase === 'paused') {
      this.resume();
    }
  }

  public triggerSuper(): void {
    if (this.phase !== 'playing' || this.isBossInvulnerable()) return;
    if (this.player.superCharge >= SUPER_MAX_CHARGE && this.player.superActiveTimer <= 0) {
      this.activateSuper();
    }
  }

  public destroy(): void {
    this.destroyed = true;
    this.resetInput();
    retroAudio.stopDesertWind();
    retroAudio.stopKitsuneAmbience();
    retroAudio.stopUnderwaterAmbience();
    retroAudio.stopThorAmbience();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private clearEntities(): void {
    for (const p of this.projectiles) p.active = false;
    for (const pl of this.pillars) {
      pl.active = false;
      pl.segments = [];
    }
    for (const bl of this.blades) bl.active = false;
    for (const bm of this.beams) bm.active = false;
    for (const orb of this.powerUpOrbs) orb.active = false;
    for (const pt of this.particles) pt.active = false;
    for (const ft of this.floatingTexts) ft.active = false;
  }

  private loop = (now: number): void => {
    if (this.destroyed) {
      this.rafId = null;
      return;
    }
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    // Strictly clamp dt [0, 50ms] to eliminate negative deltas and tab-switch teleport spikes
    const clampedDt = Math.max(0, Math.min(rawDt, 0.05));

    if (this.phase === 'ready') {
      // Gentle living attract-mode animation on title screen
      this.time += clampedDt;
      this.scrollDistance += this.boss.config.baseScrollSpeed * 0.45 * clampedDt;
      this.updateParallaxAfterCamera();
      this.boss.animTime += clampedDt;
      if (this.isPharaohBoss()) {
        this.pharaohBehavior.updatePreview(clampedDt, this.boss);
      } else if (this.boss.config.slug === 'kitsune') {
        this.kitsuneBehavior.updatePreview(clampedDt, this.boss);
      } else if (this.isPoseidonBoss()) {
        this.poseidonBehavior.updatePreview(clampedDt, this.boss);
      } else if (this.isThorBoss()) {
        this.thorBehavior.updatePreview(clampedDt, this.boss);
      } else {
        this.boss.y = this.boss.baseY + Math.sin(this.boss.animTime * 1.4) * 26;
      }
      this.player.propellerAngle += clampedDt * 38;
      this.player.wingPhase += clampedDt * 7.8;
      this.player.riderPose = 'normal';
      this.player.y = VIRTUAL_HEIGHT * 0.48 + Math.sin(this.time * 2.2) * 14;
    } else if (this.phase === 'playing') {
      this.accumulator = Math.min(this.accumulator + clampedDt, FIXED_DT * 4);
      while (this.accumulator >= FIXED_DT) {
        this.step(FIXED_DT);
        this.accumulator -= FIXED_DT;
        if (this.phase !== 'playing') {
          this.accumulator = 0;
          break;
        }
      }
    }

    this.renderFrame();

    if (!this.destroyed && (this.phase === 'ready' || this.phase === 'playing' || this.phase === 'paused')) {
      this.rafId = requestAnimationFrame(this.loop);
    } else {
      this.rafId = null;
    }
  };

  private step(dt: number): void {
    this.time += dt;

    // Decay visual effects
    if (this.shakeMagnitude > 0) {
      this.shakeMagnitude = Math.max(0, this.shakeMagnitude - dt * 36);
      this.shakeX = (Math.random() - 0.5) * 2 * this.shakeMagnitude;
      this.shakeY = (Math.random() - 0.5) * 2 * this.shakeMagnitude;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.4);
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer <= 0) this.bannerText = null;
    }

    // Handle victory defeat-explosion sequence
    if (this.boss.defeated) {
      this.boss.defeatTimer -= dt;
      this.boss.animTime += dt;
      this.updateBossPoseChoreography(dt);
      if (this.isPoseidonBoss()) {
        this.poseidonBehavior.updateDefeat(dt, this.boss, this.poseidonCallbacks);
      } else if (Math.random() < 0.45) {
        this.spawnExplosion(
          this.boss.x + (Math.random() - 0.5) * 160,
          this.boss.y + (Math.random() - 0.5) * 220,
          '#ffe55c',
          14
        );
      }
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      if (this.boss.defeatTimer <= 0) {
        this.finishRun(true);
      }
      return;
    }

    // Handle mid-fight boss phase transitions (Pharaoh Solar Absorption, Kitsune Lunar Transition, Poseidon Abyss Awakening & Thor Storm Awakening)
    if (this.isBossPhaseTransitionActive()) {
      this.boss.animTime += dt;
      // Discard Super presses during invulnerable transitions so Super never misfires or wastes charge
      this.input.superPressed = false;

      if (this.isKitsuneBoss() && this.kitsuneBehavior.isTransitioning()) {
        // Kitsune TRANSITIONING: pause obstacle scrolling, lock player movement & invulnerable!
        this.player.vx = 0;
        this.player.vy = 0;
        this.player.tiltAngle *= Math.max(0, 1 - dt * 10);
        this.player.animPhase += dt * 10;
        this.player.propellerAngle += dt * 42;
        this.kitsuneBehavior.update(dt, this.boss, this.player, this.kitsuneCallbacks);
      } else if (this.isPoseidonBoss() && this.poseidonBehavior.isAwakening()) {
        // Poseidon AWAKENING: allow smooth subaquatic drift & invulnerable while the abyss awakens!
        this.scrollDistance += this.boss.config.baseScrollSpeed * 0.75 * dt;
        this.updateParallaxAfterCamera();
        this.updatePlayer(dt, true);
        this.poseidonBehavior.update(dt, this.boss, this.player, this.poseidonCallbacks);
        this.updateBossPoseChoreography(dt);
      } else if (this.isThorBoss() && this.thorBehavior.isTransitioning()) {
        // Thor TRANSITIONING: dramatic storm awakening with player invulnerable & smooth flight!
        this.scrollDistance += this.boss.config.baseScrollSpeed * 0.45 * dt;
        this.updateParallaxAfterCamera();
        this.updatePlayer(dt, true);
        this.thorBehavior.update(dt, this.boss, this.player, 1, this.thorCallbacks);
        this.updateBossPoseChoreography(dt);
      } else if (this.isPharaohBoss() && this.pharaohBehavior.isAbsorbing()) {
        this.scrollDistance += this.boss.config.baseScrollSpeed * 0.55 * dt;
        this.updateParallaxAfterCamera();
        this.updatePlayer(dt, true);
        this.pharaohBehavior.update(
          dt,
          this.boss,
          this.player,
          this.mode,
          this.escalationLevel,
          1,
          this.pharaohCallbacks
        );
        this.updateBossPoseChoreography(dt);
      } else {
        // Universal smooth 2.2s Phase 2 HP refill (0 -> 10,000 HP) for all other bosses!
        this.scrollDistance += this.boss.config.baseScrollSpeed * 0.55 * dt;
        this.updateParallaxAfterCamera();
        this.updatePlayer(dt, true);
        this.boss.genericPhaseTimer += dt;
        const prog = Math.min(1, this.boss.genericPhaseTimer / Math.max(0.1, this.boss.genericPhaseDuration));
        const eased = prog < 0.5 ? 4 * prog * prog * prog : 1 - Math.pow(-2 * prog + 2, 3) / 2;
        if (!this.boss.immortal) {
          this.boss.maxHp = BOSS_PHASE2_HP;
          this.boss.hp = Math.round(BOSS_PHASE2_HP * eased);
        }
        if (Math.random() < 0.25) {
          this.spawnHitSparks(
            this.boss.x + (Math.random() - 0.5) * 90,
            this.boss.y + (Math.random() - 0.5) * 120,
            this.boss.config.palette.uiAccent,
            3
          );
        }
        if (this.boss.genericPhaseTimer >= this.boss.genericPhaseDuration) {
          this.boss.isTransitioning = false;
          this.boss.phase = 2;
          if (!this.boss.immortal) {
            this.boss.maxHp = BOSS_PHASE2_HP;
            this.boss.hp = BOSS_PHASE2_HP;
          }
          this.bannerText = 'PHASE 2 — FIGHT!';
          this.bannerTimer = 1.1;
          this.addShake(8);
          this.emitHudSnapshot();
        }
        this.updateBossPoseChoreography(dt);
      }

      this.updateParticles(dt);
      this.updateFloatingTexts(dt);

      this.hudEmitTimer += dt;
      if (this.hudEmitTimer >= 0.055) {
        this.hudEmitTimer = 0;
        this.emitHudSnapshot();
      }
      return;
    }

    this.elapsedSeconds += dt;

    // Endless Fury escalation every 15 seconds! (All bosses enter Phase 2 at 10k damage via checkBossPhase2Trigger)
    if (this.mode === 'endless_fury') {
      const nextEsc = 1 + Math.floor(this.elapsedSeconds / 15);
      if (nextEsc > this.escalationLevel) {
        this.escalationLevel = nextEsc;
        this.bannerText = `FURY LV. ${this.escalationLevel}!`;
        this.bannerTimer = 1.4;
        this.addShake(8);
        retroAudio.playSuperReady();
        this.emitHudSnapshot();
      }
    }

    // Combo decay
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
      }
    }

    // Compute difficulty speed multiplier (25% slower world/boss/hazard pace on mobile only)
    const speedMult = this.getSpeedMultiplier();
    const worldDt = dt * this.worldPaceScale;
    this.scrollDistance += this.boss.config.baseScrollSpeed * speedMult * worldDt;
    // Always update parallax strictly AFTER the camera moves this frame!
    this.updateParallaxAfterCamera();

    // Update systems with deterministic early-out if player dies, boss dies, or Phase 2 begins mid-frame
    const canContinueCombat = () =>
      this.phase === 'playing' && !this.boss.defeated && !this.isBossPhaseTransitionActive();

    this.updatePlayer(dt);
    if (canContinueCombat()) this.updateBoss(worldDt, speedMult);
    if (canContinueCombat()) this.updatePillars(worldDt);
    if (canContinueCombat()) this.updatePowerUpOrbs(worldDt);
    if (canContinueCombat()) this.updateBlades(worldDt);
    if (canContinueCombat()) this.updateBeams(worldDt);
    if (canContinueCombat()) this.updateProjectiles(dt, worldDt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    // Throttled HUD updates (~18 Hz)
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.055) {
      this.hudEmitTimer = 0;
      this.emitHudSnapshot();
    }
  }

  private getSpeedMultiplier(): number {
    if (this.mode === 'endless_fury') {
      return 1 + (this.escalationLevel - 1) * 0.14;
    }
    return this.boss.enraged ? 1.18 : 1.0;
  }

  private getCadenceMultiplier(): number {
    if (this.mode === 'endless_fury') {
      return 1 + (this.escalationLevel - 1) * 0.16;
    }
    return this.boss.enraged ? 1.22 : 1.0;
  }

  private updatePlayer(dt: number, introMode = false): void {
    const p = this.player;
    p.animPhase += dt * 10;
    p.propellerAngle += dt * 42;
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.muzzleFlashTimer = Math.max(0, p.muzzleFlashTimer - dt);
    p.hurtFlashTimer = Math.max(0, p.hurtFlashTimer - dt);
    p.riderHurtTimer = Math.max(0, p.riderHurtTimer - dt);
    p.riderCommandTimer = Math.max(0, p.riderCommandTimer - dt);

    // Dynamic wingbeat speed: flaps faster when climbing or in Overdrive/Super, glides slightly when diving
    const climbFactor = p.vy < -35 ? 1.38 : p.vy > 75 ? 0.62 : 1.0;
    const buffBoost = p.superActiveTimer > 0 ? 1.55 : p.overdriveTimer > 0 ? 1.35 : 1.0;
    p.wingPhase += dt * 8.6 * climbFactor * buffBoost;

    // Resolve active Rider pose (Hurt recoil > Super/Command > Normal flight)
    if (p.riderHurtTimer > 0 || p.hurtFlashTimer > 0) {
      p.riderPose = 'hurt';
    } else if (p.superActiveTimer > 0 || p.riderCommandTimer > 0 || p.overdriveTimer > 0) {
      p.riderPose = 'command';
    } else {
      p.riderPose = 'normal';
    }

    // Subaquatic physics mode during Poseidon underwater battle:
    // 15% slower deceleration/inertia & gentle ±3px over 2.0s buoyancy float!
    const underwater = this.isPoseidonBoss();
    const accelBlend = underwater ? 15.3 : 18;
    const decelRate = underwater ? 14 * 0.85 : 14;
    const pointerIdleDamp = underwater ? 0.745 : 0.7;

    // Keyboard 8-directional vector (or analog mobile touch joystick)
    let ix = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    let iy = (this.input.down ? 1 : 0) - (this.input.up ? 1 : 0);
    const joyMag = Math.hypot(this.input.joyX, this.input.joyY);

    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
      p.vx += (ix * PLAYER_SPEED - p.vx) * Math.min(1, dt * accelBlend);
      p.vy += (iy * PLAYER_SPEED - p.vy) * Math.min(1, dt * accelBlend);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    } else if (joyMag > 0.06) {
      // Smooth 360-degree mobile analog joystick control!
      const clampedMag = Math.min(1, joyMag);
      const jx = (this.input.joyX / joyMag) * clampedMag;
      const jy = (this.input.joyY / joyMag) * clampedMag;
      const joySpeed = PLAYER_SPEED * 1.12;
      p.vx += (jx * joySpeed - p.vx) * Math.min(1, dt * (accelBlend * 1.25));
      p.vy += (jy * joySpeed - p.vy) * Math.min(1, dt * (accelBlend * 1.25));
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    } else if (this.input.pointerActive) {
      // Smooth responsive pointer/touch follow (extra crisp for mobile 1:1 thumb weaving!)
      const dx = this.input.pointerTargetX - p.x;
      const dy = this.input.pointerTargetY - p.y;
      const maxStep = PLAYER_SPEED * (underwater ? 1.52 : 1.72) * dt;
      const dist = Math.hypot(dx, dy);
      if (dist > 1) {
        const move = Math.min(dist, maxStep);
        p.vx = (dx / dist) * (move / dt);
        p.vy = (dy / dist) * (move / dt);
        p.x += (dx / dist) * move;
        p.y += (dy / dist) * move;
      } else {
        p.vx *= pointerIdleDamp;
        p.vy *= pointerIdleDamp;
      }
    } else {
      p.vx *= Math.max(0, 1 - dt * decelRate);
      p.vy *= Math.max(0, 1 - dt * decelRate);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    if (underwater) {
      // Gentle ±3px vertical buoyancy bob when idle, while keeping steering crisp for weaving through marble columns!
      const isIdle =
        Math.abs(p.vx) < 22 &&
        Math.abs(p.vy) < 22 &&
        !this.input.pointerActive &&
        this.input.joyX === 0 &&
        this.input.joyY === 0;
      const nextBuoyancy = Math.sin(this.time * Math.PI) * 3;
      if (isIdle) {
        p.y += nextBuoyancy - this.underwaterBuoyancyPrev;
      }
      this.underwaterBuoyancyPrev = nextBuoyancy;
    }

    // Clamp to safe flight zone
    const maxPlayerX = underwater ? 565 : PLAYER_MAX_X;
    p.x = Math.max(PLAYER_MIN_X, Math.min(maxPlayerX, p.x));
    p.y = Math.max(PLAYER_MIN_Y, Math.min(PLAYER_MAX_Y, p.y));

    // Pitch tilt feedback & reactive rider lean in the saddle
    const targetTilt = Math.max(-0.22, Math.min(0.22, p.vy / 1500));
    p.tiltAngle += (targetTilt - p.tiltAngle) * Math.min(1, dt * 14);
    const targetLean =
      p.riderPose === 'hurt'
        ? -0.14
        : p.riderPose === 'command'
          ? 0.11
          : Math.max(-0.12, Math.min(0.14, (p.vy * 0.45 + p.vx * 0.25) / 1400));
    p.riderLeanAngle += (targetLean - p.riderLeanAngle) * Math.min(1, dt * 12);

    if (underwater) {
      // Continuous rising air bubble trail behind the plane's tail underwater!
      if (Math.random() < 0.65) {
        this.spawnParticle({
          x: p.x - 38 + (Math.random() - 0.5) * 8,
          y: p.y + 8 + (Math.random() - 0.5) * 12,
          vx: -62 - Math.random() * 48,
          vy: -42 - Math.random() * 46,
          size: 3.2 + Math.random() * 4.2,
          life: 0.55 + Math.random() * 0.35,
          color: Math.random() < 0.5 ? '#c8f6ff' : '#7ae5ff',
          shape: 'bubble',
          outline: true,
          gravity: -55,
        });
      }
    } else if (Math.random() < 0.42) {
      // Subtle fiery tail embers trailing behind the dragon's burning tail tip!
      this.spawnParticle({
        x: p.x - 42,
        y: p.y + 18 + (Math.random() - 0.5) * 6,
        vx: -115 - Math.random() * 45,
        vy: (Math.random() - 0.5) * 24 - 12,
        size: 4 + Math.random() * 3.5,
        life: 0.28 + Math.random() * 0.12,
        color: Math.random() < 0.5 ? '#ffe566' : '#ff7b29',
        shape: 'spark',
      });
    }

    if (introMode) {
      return;
    }

    // Tick active power-up timers
    if (p.spreadTimer > 0) p.spreadTimer = Math.max(0, p.spreadTimer - dt);
    if (p.overdriveTimer > 0) p.overdriveTimer = Math.max(0, p.overdriveTimer - dt);
    if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dt);

    // Trigger Super via keyboard Shift/E
    if (this.input.superPressed) {
      this.input.superPressed = false;
      this.triggerSuper();
    }

    // Handle active Super Mega-Beam!
    if (p.superActiveTimer > 0) {
      p.superActiveTimer = Math.max(0, p.superActiveTimer - dt);
      p.invulnTimer = Math.max(p.invulnTimer, 0.2);
      this.superTickTimer -= dt;
      if (this.superTickTimer <= 0) {
        this.superTickTimer = SUPER_TICK_INTERVAL;
        this.applySuperBeamTick();
      }
      return;
    }

    // Auto-fire rightward projectiles (OVERDRIVE cuts cooldown by 50% for 2x fire rate!)
    p.fireCooldown -= dt;
    if (p.fireCooldown <= 0) {
      p.fireCooldown = p.overdriveTimer > 0 ? PLAYER_FIRE_INTERVAL * 0.5 : PLAYER_FIRE_INTERVAL;
      this.firePlayerShot();
    }
  }

  private firePlayerShot(): void {
    const p = this.player;
    p.muzzleFlashTimer = 0.045;
    retroAudio.playShoot();

    const speed = p.overdriveTimer > 0 ? PLAYER_BULLET_SPEED * 1.25 : PLAYER_BULLET_SPEED;
    const color = p.overdriveTimer > 0 ? '#fff670' : p.spreadTimer > 0 ? '#ffb838' : '#ffe55c';
    const outlineColor = this.boss.config.palette.ink;

    if (p.spreadTimer > 0) {
      // Triple Sunburst: 3-way fan shot at -10°, 0°, +10° straight from dragon's mouth
      const angles = [(-10 * Math.PI) / 180, 0, (10 * Math.PI) / 180];
      for (const ang of angles) {
        this.spawnProjectile({
          fromPlayer: true,
          isSuper: false,
          x: p.x + 48,
          y: p.y + 11,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          radius: 6.5,
          damage: PLAYER_BULLET_DAMAGE,
          color,
          outlineColor,
          shape: 'pellet',
          rotation: ang,
        });
      }
      return;
    }

    this.spawnProjectile({
      fromPlayer: true,
      isSuper: false,
      x: p.x + 48,
      y: p.y + 11,
      vx: speed,
      vy: (Math.random() - 0.5) * 16,
      radius: 6.5,
      damage: PLAYER_BULLET_DAMAGE,
      color,
      outlineColor,
      shape: 'pellet',
    });
  }

  private activateSuper(): void {
    const p = this.player;
    p.superCharge = 0;
    this.superWasReady = false;
    p.superActiveTimer = SUPER_DURATION;
    p.invulnTimer = Math.max(p.invulnTimer, SUPER_DURATION + 0.35);
    this.superTickTimer = 0;
    this.flashAlpha = 0.45;
    this.addShake(11);
    this.bannerText = 'SUPER BLAST!';
    this.bannerTimer = 0.85;
    retroAudio.playSuperBlast();

    // Vaporize enemy projectiles currently in front of the plane!
    for (const proj of this.projectiles) {
      if (proj.active && !proj.fromPlayer && proj.x > p.x - 30) {
        proj.active = false;
        this.spawnExplosion(proj.x, proj.y, '#75f7ff', 5);
      }
    }
    this.emitHudSnapshot();
  }

  private applySuperBeamTick(): void {
    const p = this.player;
    const beamHalfH = 40;

    // Shatter any destructible pillar blocks in beam path
    for (const pillar of this.pillars) {
      if (!pillar.active || pillar.x + pillar.width < p.x) continue;
      for (const seg of pillar.segments) {
        if (seg.destroyed || !seg.destructible) continue;
        if (seg.y < p.y + beamHalfH && seg.y + seg.height > p.y - beamHalfH) {
          seg.hp -= 55;
          seg.hitFlash = 0.1;
          if (seg.hp <= 0) {
            seg.destroyed = true;
            const cx = pillar.x + pillar.width / 2;
            const cy = seg.y + seg.height / 2;
            if (this.isKitsuneBoss()) {
              retroAudio.playToriiDestroy();
            } else {
              retroAudio.playBlockBreak();
            }
            this.spawnBlockDebris(cx, cy, this.boss.config.palette.destructibleColor);
            if (seg.powerUp) {
              this.spawnPowerUpOrb(cx, cy, seg.powerUp);
              seg.powerUp = null;
            }
          }
        }
      }
    }

    // Clear enemy bullets entering beam
    for (const proj of this.projectiles) {
      if (proj.active && !proj.fromPlayer && proj.x > p.x && Math.abs(proj.y - p.y) < beamHalfH + proj.radius) {
        proj.active = false;
        this.spawnParticle({
          x: proj.x,
          y: proj.y,
          vx: 80,
          vy: (Math.random() - 0.5) * 100,
          size: 8,
          life: 0.25,
          color: '#75f7ff',
          shape: 'star',
          outline: true,
        });
      }
    }

    // Shred flying Pharaoh Rocket Hands, Phase 2 Kitsune tail-tips, or Poseidon Whirlpool Vortices caught in the Super Beam
    if (this.isPharaohBoss()) {
      this.pharaohBehavior.applySuperBeamToRocketHands(
        p.x,
        p.y,
        beamHalfH,
        55,
        this.pharaohCallbacks
      );
    } else if (this.isKitsuneBoss()) {
      this.kitsuneBehavior.applySuperBeamToTailTips(
        p.x,
        p.y,
        beamHalfH,
        55,
        this.kitsuneCallbacks
      );
    } else if (this.isPoseidonBoss()) {
      this.poseidonBehavior.applySuperBeamToWhirlpools(
        p.x,
        p.y,
        beamHalfH,
        55,
        this.poseidonCallbacks
      );
      this.poseidonBehavior.applySuperBeamToFish(
        p.x,
        p.y,
        beamHalfH,
        this.poseidonCallbacks
      );
    } else if (this.isThorBoss()) {
      this.thorBehavior.applySuperBeamToStormOrbs(
        p.x,
        p.y,
        beamHalfH,
        55,
        this.thorCallbacks
      );
    }

    // Check Boss hit (only when boss is on-screen & vulnerable — dynamically scaled with bossScale!)
    if (this.isBossInvulnerable()) return;
    const b = this.boss;
    const bossScale = this.getBossScale();
    const bodyHalfW = b.config.bodyHitbox.width * 0.5 * bossScale;
    const bodyHalfH = (this.isPoseidonBoss() ? 150 : b.config.bodyHitbox.height * 0.52) * bossScale;
    if (b.x + bodyHalfW >= p.x && Math.abs(p.y - b.y) < bodyHalfH + beamHalfH) {
      const wpY = b.y + b.config.weakPointOffset.y * bossScale;
      const wpR = b.config.weakPointOffset.radius * bossScale;
      const hitWeakPoint = Math.abs(p.y - wpY) < wpR + beamHalfH * 0.65;
      const dmg = Math.round(SUPER_TICK_DAMAGE * (hitWeakPoint ? 1.35 : 1.0));
      this.damageBoss(dmg, hitWeakPoint, b.x - 65 * bossScale, p.y, false);
      this.addShake(4);
      this.spawnExplosion(b.x - 68 * bossScale, p.y, hitWeakPoint ? '#4ef7ff' : '#ffe55c', 6);
    }
  }

  private requestBossPose(pose: BossAttackPose, duration: number, force = false): void {
    const b = this.boss;
    const currentPriority = b.poseTimer > 0 ? BOSS_POSE_PRIORITY[b.pose] : 0;
    const nextPriority = BOSS_POSE_PRIORITY[pose];

    // Commit lock: never interrupt an active signature move unless forced (phase transition / chained strike / defeat)
    if (!force && b.pose !== 'idle' && b.pose !== pose) {
      return;
    }
    if (!force && nextPriority < currentPriority) {
      return;
    }

    const sameVisualFamily =
      b.pose === pose ||
      (b.pose === 'beam_charge' && pose === 'beam_fire') ||
      (b.pose === 'mortar_charge' && pose === 'mortar_launch');

    b.pose = pose;
    b.poseTimer = duration;
    b.poseDuration = duration;
    b.poseCooldownTimer = 0;

    if (!sameVisualFamily) {
      b.posePopTimer = 0.11;
    }
    if (pose === 'volley_strike') {
      b.slashArcTimer = 0.36;
    } else if (pose === 'rocket_command' && !sameVisualFamily) {
      b.spearGlintTimer = 0.34;
    }
  }

  private updateBossPoseChoreography(dt: number): void {
    const b = this.boss;
    const t = b.animTime;

    if (b.posePopTimer > 0) b.posePopTimer = Math.max(0, b.posePopTimer - dt);
    if (b.slashArcTimer > 0) b.slashArcTimer = Math.max(0, b.slashArcTimer - dt);
    if (b.spearGlintTimer > 0) b.spearGlintTimer = Math.max(0, b.spearGlintTimer - dt);

    if (b.defeated || this.isBossPhaseTransitionActive()) {
      b.pose = 'roar';
      b.poseCooldownTimer = 0;
    } else if (b.poseTimer > 0) {
      b.poseTimer = Math.max(0, b.poseTimer - dt);
      if (b.poseTimer <= 0) {
        const wasAttackPose = b.pose !== 'idle';
        b.pose = 'idle';
        b.poseDuration = 0;
        if (wasAttackPose) {
          // Enforce calm idle breathing room so the boss never spams poses back-to-back!
          const recovery = b.enraged || this.escalationLevel >= 3 ? 0.85 : 1.15;
          b.poseCooldownTimer = recovery;
        }
      }
    } else {
      b.pose = 'idle';
      if (b.poseCooldownTimer > 0) {
        b.poseCooldownTimer = Math.max(0, b.poseCooldownTimer - dt);
      }
    }

    const progress =
      b.poseDuration > 0 ? Math.max(0, Math.min(1, 1 - b.poseTimer / b.poseDuration)) : 0;

    let targetX = 0;
    let targetY = 0;
    let targetRot = Math.sin(t * 1.45) * 0.018;
    let targetSX = 1 + Math.sin(t * 2.6) * 0.012;
    let targetSY = 1 - Math.sin(t * 2.6) * 0.012;
    let blendRate = 8;

    switch (b.pose) {
      case 'volley_windup': {
        // Clean anticipation pull-back before Khopesh slash
        const ease = Math.min(1, progress * 1.4);
        targetX = 20 * ease;
        targetY = -8 * ease;
        targetRot = 0.085 * ease;
        targetSX = 1 - 0.055 * ease;
        targetSY = 1 + 0.055 * ease;
        blendRate = 12;
        break;
      }
      case 'volley_strike': {
        // Strong forward lunge holding the Khopesh Slash cleanly, then settling gracefully
        const hold =
          progress < 0.22
            ? progress / 0.22
            : progress < 0.72
              ? 1
              : 1 - ((progress - 0.72) / 0.28) * 0.55;
        targetX = -32 * hold;
        targetY = 10 * hold;
        targetRot = -0.095 * hold;
        targetSX = 1 + 0.06 * hold;
        targetSY = 1 - 0.045 * hold;
        blendRate = 18;
        break;
      }
      case 'beam_charge': {
        // Regal upward levitation channeling solar power
        const pulse = Math.sin(t * 20) * 0.016;
        targetX = 10;
        targetY = -20;
        targetRot = 0.055;
        targetSX = 1.03 + pulse;
        targetSY = 1.03 - pulse;
        blendRate = 10;
        break;
      }
      case 'beam_fire': {
        // Steady braced stance during Sun Ray blast
        targetX = 18 + Math.sin(t * 38) * 2;
        targetY = -14;
        targetRot = 0.045;
        targetSX = 1.02;
        targetSY = 0.99;
        blendRate = 14;
        break;
      }
      case 'mortar_charge': {
        targetX = 10;
        targetY = 20;
        targetRot = 0.07;
        targetSX = 1.1;
        targetSY = 0.88;
        blendRate = 12;
        break;
      }
      case 'mortar_launch': {
        const decay = 1 - progress * 0.55;
        targetX = -12 * decay;
        targetY = -24 * decay;
        targetRot = -0.08 * decay;
        targetSX = 1 - 0.08 * decay;
        targetSY = 1 + 0.1 * decay;
        blendRate = 16;
        break;
      }
      case 'rocket_command': {
        // Deliberate, committed forward spear-point thrust while commanding Rocket Hands
        const hold =
          progress < 0.18
            ? progress / 0.18
            : progress < 0.78
              ? 1
              : 1 - ((progress - 0.78) / 0.22) * 0.55;
        targetX = -24 * hold;
        targetY = -2;
        targetRot = -0.045 * hold;
        targetSX = 1 + 0.04 * hold;
        targetSY = 1 - 0.03 * hold;
        blendRate = 14;
        break;
      }
      case 'roar': {
        // Mighty puffed-chest roar with subtle cartoon rumble
        const rumble = Math.sin(t * 26);
        targetX = 8 + rumble * 2;
        targetY = -14 + Math.cos(t * 22) * 1.5;
        targetRot = 0.035 + rumble * 0.02;
        targetSX = 1.05 + Math.sin(t * 14) * 0.018;
        targetSY = 1.05 - Math.sin(t * 14) * 0.018;
        blendRate = 12;
        break;
      }
      default:
        break;
    }

    // Crisp, subtle 1930s pose-transition pop only when switching visual poses
    if (b.posePopTimer > 0) {
      const pop = Math.sin((b.posePopTimer / 0.11) * Math.PI);
      targetSX += pop * 0.045;
      targetSY -= pop * 0.04;
    }

    // Subtle knockback flinch ONLY on weak-point crits (keeps regular gunfire clean & non-jittery!)
    if (b.weakPointFlashTimer > 0) {
      targetX += 3.5;
      targetSX -= 0.025;
      targetSY += 0.025;
    }

    const alpha = Math.min(1, dt * blendRate);
    b.poseOffsetX += (targetX - b.poseOffsetX) * alpha;
    b.poseOffsetY += (targetY - b.poseOffsetY) * alpha;
    b.poseRotation += (targetRot - b.poseRotation) * alpha;
    b.poseScaleX += (targetSX - b.poseScaleX) * alpha;
    b.poseScaleY += (targetSY - b.poseScaleY) * alpha;
  }

  private updateBoss(dt: number, speedMult: number): void {
    const b = this.boss;
    const cfg = b.config;
    const cadence = this.getCadenceMultiplier();

    b.animTime += dt;
    b.hitFlashTimer = Math.max(0, b.hitFlashTimer - dt);
    b.weakPointFlashTimer = Math.max(0, b.weakPointFlashTimer - dt);
    b.mouthOpenAmount = Math.max(0, b.mouthOpenAmount - dt * 2.4);

    // Smooth cartoon floating bob along right side (Pharaoh uses dedicated genie hover + Rocket Hands behavior)
    if (this.isPharaohBoss()) {
      this.pharaohBehavior.update(
        dt,
        b,
        this.player,
        this.mode,
        this.escalationLevel,
        cadence,
        this.pharaohCallbacks
      );
    } else if (cfg.slug === 'kitsune') {
      // Kitsune sits regally atop its carved stone shrine pedestal and updates Lunar Phase & shootable tail-tips
      this.kitsuneBehavior.update(dt, b, this.player, this.kitsuneCallbacks);
    } else if (cfg.slug === 'poseidon') {
      // Poseidon manages his own underwater boss attacks; obelisks spawn independently as a stage mechanic below
      this.poseidonBehavior.update(dt, b, this.player, this.poseidonCallbacks);
    } else if (cfg.slug === 'thor') {
      // Thor hovers with storm lightning and runs Mjölnir Throw, Skyfall Thunder, Storm Shield, Lightning Spear & Bifrost Beam!
      this.thorBehavior.update(dt, b, this.player, cadence, this.thorCallbacks);
    } else {
      const bobAmp = b.enraged ? 54 : 38;
      const bobSpeed = b.enraged ? 1.75 : 1.25;
      b.y = b.baseY + Math.sin(b.animTime * bobSpeed) * bobAmp;
    }

    // 1. Segmented vertical pillars spawner (stage hazard — decoupled from boss body poses!)
    if (cfg.attackPool.includes('segmented_pillar')) {
      b.pillarCooldown -= dt * cadence;
      if (b.pillarCooldown <= 0) {
        b.pillarCooldown = Math.max(1.45, cfg.pillarInterval * (0.9 + Math.random() * 0.25));
        this.spawnSegmentedPillar(speedMult);
      }
    }

    if (cfg.slug === 'poseidon' || cfg.slug === 'thor') {
      this.updateBossPoseChoreography(dt);
      return;
    }

    // 2. Spinning blades spawner (stage hazard — Ra fires Little Sun together with his Sun Flare volley)
    if (cfg.attackPool.includes('spinning_blade') && !this.isPharaohBoss()) {
      b.bladeCooldown -= dt * cadence;
      if (b.bladeCooldown <= 0) {
        b.bladeCooldown = Math.max(1.7, cfg.bladeInterval * (0.85 + Math.random() * 0.35));
        this.spawnSpinningBlade(speedMult);
      }
    }

    // 3. Boss telegraphed signature attacks (volleys, waves, mortars, sweeping beams)
    if (b.telegraphTimer > 0) {
      b.telegraphTimer -= dt;
      if (!this.isPharaohBoss() || b.telegraphType !== 'beam') {
        b.mouthOpenAmount = Math.min(1, b.mouthOpenAmount + dt * 5);
      }
      if (b.telegraphTimer <= 0 && b.telegraphType) {
        this.executeTelegraphedAttack(b.telegraphType, speedMult);
        b.telegraphType = null;
      }
      this.updateBossPoseChoreography(dt);
      return;
    }

    b.attackCooldown -= dt * cadence;
    // Turn-based signature rhythm: only launch a new signature move after finishing current pose + calm idle breathing room!
    const kitsuneBusy = this.isKitsuneBoss() && this.kitsuneBehavior.isBusyWithAttack();
    if (b.attackCooldown <= 0 && b.pose === 'idle' && b.poseCooldownTimer <= 0 && !kitsuneBusy) {
      b.attackCooldown = Math.max(1.5, cfg.volleyInterval * (0.9 + Math.random() * 0.3));
      const rangedPool = cfg.attackPool.filter(
        (a) => a === 'aimed_volley' || a === 'wave_barrage' || a === 'mortar_drop' || a === 'sweeping_beam'
      );
      const chosen = rangedPool[Math.floor(Math.random() * rangedPool.length)] ?? 'aimed_volley';

      if (chosen === 'sweeping_beam') {
        if (this.isPharaohBoss()) {
          // Sun Ray fires directly from the moving personal sun disc itself, NOT the boss!
          const sunLock = this.pharaohBehavior.lockSunForBeam(0.85 + 1.15);
          this.spawnBeamHazard(sunLock.y, sunLock.originX, true);
          b.telegraphType = 'beam';
          b.telegraphDuration = 0.85;
          b.telegraphTimer = 0.85;
          b.telegraphY = sunLock.y;
          this.requestBossPose('beam_charge', 0.9, true);
          retroAudio.playSunRayCharge();
        } else {
          const beamY = Math.max(85, Math.min(PLAY_FLOOR_Y - 75, this.player.y));
          this.spawnBeamHazard(beamY, 770, false);
          b.telegraphType = 'beam';
          b.telegraphDuration = 0.85;
          b.telegraphTimer = 0.85;
          b.telegraphY = beamY;
          this.requestBossPose('beam_charge', 0.9, true);
          if (this.isKitsuneBoss()) {
            retroAudio.playKitsuneTailRayCharge();
          } else {
            retroAudio.playSunRayCharge();
          }
        }
      } else if (chosen === 'mortar_drop') {
        b.telegraphType = 'mortar';
        b.telegraphDuration = 0.45;
        b.telegraphTimer = 0.45;
        this.requestBossPose('mortar_charge', 0.5, true);
        retroAudio.playTelegraph();
      } else {
        b.telegraphType = 'volley';
        b.telegraphDuration = 0.42;
        b.telegraphTimer = 0.42;
        b.telegraphY = chosen === 'wave_barrage' ? 1 : 0; // encode wave vs aimed
        this.requestBossPose('volley_windup', 0.46, true);
        retroAudio.playTelegraph();
      }
    }

    this.updateBossPoseChoreography(dt);
  }

  private executeTelegraphedAttack(type: 'beam' | 'volley' | 'mortar', speedMult: number): void {
    const b = this.boss;
    const cfg = b.config;
    const originX = b.x - 62;
    const originY = b.y + 12;

    if (type === 'beam') {
      // Beam hazard already manages its own warning -> active transition
      if (!this.isPharaohBoss()) {
        b.mouthOpenAmount = 1;
      }
      this.requestBossPose('beam_fire', 1.2, true);
      this.addShake(6);
      return;
    }

    b.mouthOpenAmount = 1;

    if (type === 'mortar') {
      this.requestBossPose('mortar_launch', 0.65, true);
      // Parabolic lobbed cartoon bombs/meteors!
      const count = b.enraged || this.escalationLevel >= 3 ? 4 : 3;
      for (let i = 0; i < count; i++) {
        const spreadVx = -(230 + i * 75) * Math.min(1.35, speedMult);
        const lobVy = -(290 + Math.random() * 110);
        this.spawnProjectile({
          fromPlayer: false,
          isSuper: false,
          x: originX,
          y: originY - 35,
          vx: spreadVx,
          vy: lobVy,
          radius: 12,
          damage: 1,
          color: cfg.palette.projectileColor,
          outlineColor: cfg.palette.ink,
          shape: cfg.projectileShape,
          gravity: 480,
        });
      }
      return;
    }

    // Volley or Wave Barrage — hold Khopesh Slash Strike cleanly so the silhouette reads effortlessly!
    this.requestBossPose('volley_strike', 0.82, true);
    this.spawnHitSparks(originX - 24, originY + 8, cfg.palette.bossTrim, 7);

    // Volley or Wave Barrage
    const isWave = b.telegraphY === 1;
    if (isWave) {
      const count = b.enraged || this.escalationLevel >= 3 ? 5 : 4;
      if (this.isKitsuneBoss()) {
        retroAudio.playKitsuneFireballVolley();
      } else {
        retroAudio.playKhopeshSlash(count);
      }
      for (let i = 0; i < count; i++) {
        const yOff = (i - (count - 1) / 2) * 58;
        this.spawnProjectile({
          fromPlayer: false,
          isSuper: false,
          x: originX - i * 18,
          y: Math.max(60, Math.min(PLAY_FLOOR_Y - 50, originY + yOff)),
          vx: -285 * Math.min(1.45, speedMult),
          vy: 0,
          radius: 10.5,
          damage: 1,
          color: cfg.palette.projectileColor,
          outlineColor: cfg.palette.ink,
          shape: cfg.projectileShape,
          sineAmp: 46,
          sineFreq: 4.5,
        });
      }
    } else {
      // Aimed spread fan toward player!
      const dx = this.player.x - originX;
      const dy = this.player.y - originY;
      const baseAngle = Math.atan2(dy, dx);
      const count = b.enraged || this.escalationLevel >= 3 ? 5 : 3;
      if (this.isKitsuneBoss()) {
        retroAudio.playKitsuneFireballVolley();
      } else {
        retroAudio.playKhopeshSlash(count);
      }
      const spreadStep = 0.21;
      const speed = 310 * Math.min(1.45, speedMult);

      for (let i = 0; i < count; i++) {
        const angle = baseAngle + (i - (count - 1) / 2) * spreadStep;
        this.spawnProjectile({
          fromPlayer: false,
          isSuper: false,
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 10,
          damage: 1,
          color: cfg.palette.projectileColor,
          outlineColor: cfg.palette.ink,
          shape: cfg.projectileShape,
        });
      }

      // Ra pairs his Thrown Little Sun with the Sun Flare fan as a single combined attack
      if (this.isPharaohBoss()) {
        this.spawnSpinningBlade(speedMult, originX, originY);
      }
    }
  }

  private spawnSegmentedPillar(speedMult: number): void {
    const slot = this.pillars.find((p) => !p.active);
    if (!slot) return;

    const spawnX = 710;
    const pillarWidth = 70;
    // Never spawn two obelisk walls overlapping or too close horizontally to weave between gaps!
    for (const existing of this.pillars) {
      if (existing.active && existing.x > spawnX - existing.width - MIN_PILLAR_HORIZONTAL_SPACING) {
        return;
      }
    }

    const cfg = this.boss.config;
    const gapHeight = Math.max(MIN_OBELISK_GAP, cfg.gapHeight - (this.escalationLevel - 1) * 5);

    // Choose a fair fly-through gap strictly inside the 540px canvas (never clipped off top/floor)
    const minGapTop = 64;
    const maxGapTop = Math.max(minGapTop, PLAY_FLOOR_Y - gapHeight - 68);
    const gapTop = minGapTop + Math.random() * (maxGapTop - minGapTop);
    const gapBottom = gapTop + gapHeight;

    const segments: PillarSegment[] = [];

    // Build top hanging obelisk column (0 .. gapTop)
    this.buildColumnSegments(segments, 0, gapTop, cfg.destructibleBlockChance, 'top');

    // Build bottom stacked obelisk rising from the desert floor (gapBottom .. PLAY_FLOOR_Y)
    this.buildColumnSegments(segments, gapBottom, PLAY_FLOOR_Y, cfg.destructibleBlockChance, 'bottom');

    // Occasionally place a fragile destructible carved relic block partway into the gap,
    // strictly guaranteeing at least MIN_OPEN_GAP_WITH_RELIC (96px) remains completely open!
    const maxRelicH = gapHeight - MIN_OPEN_GAP_WITH_RELIC;
    if (maxRelicH >= 32 && Math.random() < cfg.destructibleBlockChance * 0.45) {
      const blockH = Math.min(54, maxRelicH);
      const atTopOfGap = Math.random() < 0.5;
      segments.push({
        y: atTopOfGap ? gapTop : gapBottom - blockH,
        height: blockH,
        destructible: true,
        hp: 48,
        maxHp: 48,
        destroyed: false,
        hitFlash: 0,
        blockKind: atTopOfGap ? 'eye' : 'ankh',
        isGroundBase: false,
        rubbleSeed: Math.random() * 100,
        powerUp: this.rollBlockPowerUp(true),
      });
    }

    slot.active = true;
    slot.x = spawnX; // Emerges right in front of the boss!
    slot.width = pillarWidth;
    slot.speed = cfg.baseScrollSpeed * speedMult;
    slot.segments = segments;
    slot.passed = false;
    retroAudio.playObeliskSpawn();
  }

  private buildColumnSegments(
    out: PillarSegment[],
    startY: number,
    endY: number,
    destructibleChance: number,
    columnSide: 'top' | 'bottom'
  ): void {
    const span = endY - startY;
    if (span <= 18) return;

    // Build authentic modular stacked obelisk blocks:
    // Bottom stack (top -> bottom): Pyramidion Cap -> Eye -> Ankh -> Falcon -> Masonry Cat Base
    // Top stack (top -> bottom): Ceiling Cornice Base -> Falcon -> Ankh -> Eye -> Inverted Pyramidion Cap
    const middleMotifs: ObeliskBlockKind[] = ['eye', 'ankh', 'falcon'];

    // Decide how many modular blocks cleanly fit this column (~64-86px per block)
    const segCount = Math.max(1, Math.min(5, Math.round(span / 72)));
    const segH = span / segCount;

    // Pick 1-2 destructible blocks (favoring middle/cap blocks near the fly-through gap for tactical lane carving)
    const destructibleIndices = new Set<number>();
    if (segCount >= 2 && Math.random() < destructibleChance) {
      const nearGapIdx = columnSide === 'top' ? segCount - 1 : 0;
      destructibleIndices.add(nearGapIdx);
      if (segCount >= 3 && Math.random() < destructibleChance * 0.65) {
        const innerIdx = columnSide === 'top' ? segCount - 2 : 1;
        destructibleIndices.add(innerIdx);
      }
    } else if (segCount === 1 && Math.random() < destructibleChance * 0.55) {
      destructibleIndices.add(0);
    }

    for (let i = 0; i < segCount; i++) {
      let blockKind: ObeliskBlockKind;
      let isGroundBase = false;

      if (columnSide === 'bottom') {
        if (segCount === 1) {
          blockKind = span > 82 ? 'cat_base' : 'pyramidion_up';
          isGroundBase = true;
        } else if (i === 0) {
          blockKind = 'pyramidion_up';
        } else if (i === segCount - 1) {
          blockKind = 'cat_base';
          isGroundBase = true;
        } else {
          blockKind = middleMotifs[(i - 1) % middleMotifs.length];
        }
      } else {
        if (segCount === 1) {
          blockKind = 'pyramidion_down';
        } else if (i === 0) {
          blockKind = 'ceiling_base';
        } else if (i === segCount - 1) {
          blockKind = 'pyramidion_down';
        } else {
          blockKind = middleMotifs[(segCount - 2 - i) % middleMotifs.length];
        }
      }

      const makeDestructible = destructibleIndices.has(i);
      out.push({
        y: startY + i * segH,
        height: segH,
        destructible: makeDestructible,
        hp: makeDestructible ? 56 : 99999,
        maxHp: makeDestructible ? 56 : 99999,
        destroyed: false,
        hitFlash: 0,
        blockKind,
        isGroundBase,
        rubbleSeed: Math.random() * 100,
        powerUp: this.rollBlockPowerUp(makeDestructible),
      });
    }
  }

  private rollBlockPowerUp(destructible: boolean): PowerUpType | null {
    if (!destructible) return null;
    if (Math.random() >= POWERUP_DROP_CHANCE) return null;
    return POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
  }

  private spawnPowerUpOrb(x: number, y: number, type: PowerUpType): void {
    const slot = this.powerUpOrbs.find((o) => !o.active);
    if (!slot) return;
    const clampedY = Math.max(54, Math.min(PLAY_FLOOR_Y - 36, y));
    slot.active = true;
    slot.type = type;
    slot.x = x;
    slot.y = clampedY;
    slot.baseY = clampedY;
    slot.vx = POWERUP_ORB_SPEED;
    slot.radius = 17;
    slot.age = 0;
  }

  private updatePowerUpOrbs(dt: number): void {
    const p = this.player;
    for (const orb of this.powerUpOrbs) {
      if (!orb.active) continue;
      orb.age += dt;
      orb.x -= orb.vx * dt;
      orb.y = orb.baseY + Math.sin(orb.age * POWERUP_ORB_BOB_FREQ) * POWERUP_ORB_BOB_AMP;

      const dist = Math.hypot(orb.x - p.x, orb.y - p.y);
      // Gentle magnetic pull when flying close so orbs feel rewarding and snappy to grab
      if (dist > 1 && dist < POWERUP_MAGNET_RADIUS) {
        const pull = (1 - dist / POWERUP_MAGNET_RADIUS) * 260 * dt;
        orb.x += ((p.x - orb.x) / dist) * pull;
        orb.baseY += ((p.y - orb.y) / dist) * pull;
        orb.y = orb.baseY + Math.sin(orb.age * POWERUP_ORB_BOB_FREQ) * POWERUP_ORB_BOB_AMP;
      }

      if (orb.x < -40 || orb.y < -60 || orb.y > VIRTUAL_HEIGHT + 60) {
        orb.active = false;
        continue;
      }

      if (Math.hypot(orb.x - p.x, orb.y - p.y) <= p.radius + orb.radius + 10) {
        orb.active = false;
        this.applyPowerUp(orb.type);
      }
    }
  }

  private applyPowerUp(type: PowerUpType): void {
    const p = this.player;
    retroAudio.playPowerupPickup();

    switch (type) {
      case 'SPREAD': {
        p.spreadTimer = POWERUP_SPREAD_DURATION;
        p.overdriveTimer = 0; // Replaces other weapon buff
        p.riderCommandTimer = 1.6;
        this.spawnExplosion(p.x, p.y, '#ffad33', 12);
        this.spawnFloatingText(p.x, p.y - 28, '+SPREAD SHOT!', '#ffad33', 1.15);
        break;
      }
      case 'SHIELD': {
        p.shieldTimer = POWERUP_SHIELD_DURATION; // Coexists with weapon buffs
        p.riderCommandTimer = 1.1;
        this.spawnExplosion(p.x, p.y, '#ffe45e', 12);
        this.spawnFloatingText(p.x, p.y - 28, 'SHIELD ACTIVE!', '#ffe45e', 1.15);
        break;
      }
      case 'OVERDRIVE': {
        p.overdriveTimer = POWERUP_OVERDRIVE_DURATION;
        p.spreadTimer = 0; // Replaces other weapon buff
        p.riderCommandTimer = 1.6;
        this.spawnExplosion(p.x, p.y, '#fff34d', 12);
        this.spawnFloatingText(p.x, p.y - 28, 'OVERDRIVE!', '#fff34d', 1.15);
        break;
      }
      case 'REPAIR': {
        if (p.hp < p.maxHp) {
          p.hp = Math.min(p.maxHp, p.hp + 1);
          this.spawnExplosion(p.x, p.y, '#ff5454', 12);
          this.spawnFloatingText(p.x, p.y - 28, '+1 HP!', '#ff5454', 1.2);
        } else {
          this.addSuperCharge(Math.round(SUPER_MAX_CHARGE * 0.35));
          this.spawnExplosion(p.x, p.y, '#6bf0ff', 12);
          this.spawnFloatingText(p.x, p.y - 28, '+35% SUPER!', '#6bf0ff', 1.2);
        }
        break;
      }
    }

    this.emitHudSnapshot();
  }

  private spawnSpinningBlade(speedMult: number, spawnX?: number, spawnY?: number): void {
    const slot = this.blades.find((b) => !b.active);
    if (!slot) return;

    const cfg = this.boss.config;
    const rawY = spawnY ?? this.player.y + (Math.random() - 0.5) * 140;
    const targetY = Math.max(78, Math.min(PLAY_FLOOR_Y - 78, rawY));
    const wave = Math.random() < 0.55;

    slot.active = true;
    slot.x = spawnX ?? 735;
    slot.y = targetY;
    slot.baseY = targetY;
    slot.vx = -(225 + Math.random() * 55) * Math.min(1.5, speedMult);
    slot.radius = 24;
    slot.rotation = 0;
    slot.rotSpeed = (Math.random() < 0.5 ? 1 : -1) * (8.5 + Math.random() * 3.5);
    slot.waveAmp = wave ? 44 + Math.random() * 34 : 0;
    slot.waveFreq = wave ? 2.8 + Math.random() * 1.4 : 0;
    slot.age = 0;
    slot.color = cfg.palette.bladeColor;
    slot.style = cfg.bladeStyle;
    if (this.isKitsuneBoss()) {
      this.requestBossPose('summon_blade', 0.56, false);
      retroAudio.playKitsuneMoonBlade();
    } else {
      retroAudio.playBladeSpinSpawn();
    }
  }

  private spawnBeamHazard(y: number, originX = 770, fromSun = false): void {
    const slot = this.beams.find((b) => !b.active);
    if (!slot) return;

    slot.active = true;
    slot.y = y;
    slot.originX = originX;
    slot.fromSun = fromSun;
    slot.height = fromSun ? 58 : 54;
    slot.maxWarning = 0.85;
    slot.warningTimer = 0.85;
    slot.maxActive = 1.15;
    slot.activeTimer = 1.15;
    slot.color = this.boss.config.palette.beamColor;
  }

  private updatePillars(dt: number): void {
    const p = this.player;
    for (const pillar of this.pillars) {
      if (!pillar.active) continue;
      pillar.x -= pillar.speed * dt;
      if (pillar.x + pillar.width < -20) {
        pillar.active = false;
        pillar.segments = [];
        continue;
      }

      let playerHitThisPillar = false;
      for (const seg of pillar.segments) {
        if (seg.destroyed) continue;
        if (seg.hitFlash > 0) seg.hitFlash = Math.max(0, seg.hitFlash - dt);

        // Circle vs AABB collision against player
        if (
          !playerHitThisPillar &&
          this.circleIntersectsRect(p.x, p.y, p.radius, pillar.x, seg.y, pillar.width, seg.height)
        ) {
          playerHitThisPillar = true;
          this.damagePlayer();
        }
      }
    }
  }

  private updateBlades(dt: number): void {
    const p = this.player;
    for (const blade of this.blades) {
      if (!blade.active) continue;
      blade.age += dt;
      blade.x += blade.vx * dt;
      blade.rotation += blade.rotSpeed * dt;
      if (blade.waveAmp > 0) {
        blade.y = Math.max(
          54,
          Math.min(PLAY_FLOOR_Y - 54, blade.baseY + Math.sin(blade.age * blade.waveFreq) * blade.waveAmp)
        );
      }

      if (
        blade.x < -50 ||
        blade.x > VIRTUAL_WIDTH + 120 ||
        blade.y < -120 ||
        blade.y > VIRTUAL_HEIGHT + 120
      ) {
        blade.active = false;
        continue;
      }

      const dist = Math.hypot(p.x - blade.x, p.y - blade.y);
      if (dist < p.radius + blade.radius * 0.82) {
        this.damagePlayer();
      }
    }
  }

  private updateBeams(dt: number): void {
    const p = this.player;
    for (const beam of this.beams) {
      if (!beam.active) continue;
      if (beam.warningTimer > 0) {
        beam.warningTimer -= dt;
        if (beam.warningTimer <= 0) {
          this.addShake(7);
          if (this.isKitsuneBoss()) {
            retroAudio.playKitsuneTailRayFire();
          } else {
            retroAudio.playSunRayFire();
          }
        }
      } else if (beam.activeTimer > 0) {
        beam.activeTimer -= dt;
        if (
          p.x - p.radius <= beam.originX &&
          Math.abs(p.y - beam.y) < beam.height * 0.44 + p.radius * 0.6
        ) {
          this.damagePlayer();
        }
        if (beam.activeTimer <= 0) {
          beam.active = false;
        }
      }
    }
  }

  private updateProjectiles(playerDt: number, enemyDt = playerDt): void {
    const p = this.player;
    const b = this.boss;
    const bossScale = this.getBossScale();
    const wpX = b.x + b.config.weakPointOffset.x * bossScale;
    const wpY = b.y + b.config.weakPointOffset.y * bossScale;
    const wpR = b.config.weakPointOffset.radius * bossScale;
    const bodyW = b.config.bodyHitbox.width * bossScale;
    const bodyH = b.config.bodyHitbox.height * bossScale;
    const bodyLeft = b.x - bodyW * 0.5;
    const bodyTop = b.y - bodyH * 0.5;

    for (const proj of this.projectiles) {
      if (this.phase !== 'playing') break;
      if (!proj.active) continue;
      const stepDt = proj.fromPlayer ? playerDt : enemyDt;
      proj.age += stepDt;
      if (proj.gravity !== 0) {
        proj.vy += proj.gravity * stepDt;
      }
      proj.x += proj.vx * stepDt;
      if (proj.sineAmp > 0) {
        proj.y = proj.baseY + Math.sin(proj.age * proj.sineFreq) * proj.sineAmp;
      } else {
        proj.y += proj.vy * stepDt;
      }
      proj.rotation = proj.fromPlayer ? Math.atan2(proj.vy, proj.vx) : proj.age * 6;

      if (
        proj.x < -40 ||
        proj.x > VIRTUAL_WIDTH + 40 ||
        proj.y < -40 ||
        proj.y > VIRTUAL_HEIGHT + 40
      ) {
        proj.active = false;
        continue;
      }

      if (proj.fromPlayer) {
        // 1. Check collision against pillars (destructible vs solid stone)
        let hitPillar = false;
        for (const pillar of this.pillars) {
          if (!pillar.active) continue;
          if (proj.x + proj.radius < pillar.x || proj.x - proj.radius > pillar.x + pillar.width) continue;

          for (const seg of pillar.segments) {
            if (seg.destroyed) continue;
            if (this.circleIntersectsRect(proj.x, proj.y, proj.radius, pillar.x, seg.y, pillar.width, seg.height)) {
              proj.active = false;
              hitPillar = true;
              if (seg.destructible) {
                seg.hp -= proj.damage;
                seg.hitFlash = 0.08;
                if (seg.hp <= 0) {
                  seg.destroyed = true;
                  const cx = pillar.x + pillar.width / 2;
                  const cy = seg.y + seg.height / 2;
                  this.addSuperCharge(16);
                  if (this.isKitsuneBoss()) {
                    retroAudio.playToriiDestroy();
                  } else {
                    retroAudio.playObeliskDestroy();
                  }
                  this.spawnBlockDebris(cx, cy, b.config.palette.destructibleColor);
                  if (seg.powerUp) {
                    this.spawnPowerUpOrb(cx, cy, seg.powerUp);
                    seg.powerUp = null;
                  } else {
                    this.spawnFloatingText(cx, cy, 'BREAK!', '#ffe55c', 0.95);
                  }
                } else {
                  retroAudio.playObeliskHit();
                  // Chipping stone crumbs & dust puff when block enters Damaged stage!
                  this.spawnHitSparks(proj.x, proj.y, '#ffe899', 4);
                  for (let c = 0; c < 3; c++) {
                    this.spawnParticle({
                      x: proj.x + (Math.random() - 0.5) * 16,
                      y: proj.y + (Math.random() - 0.5) * 16,
                      vx: -40 - Math.random() * 110,
                      vy: -50 - Math.random() * 90,
                      size: 5 + Math.random() * 4,
                      life: 0.35 + Math.random() * 0.2,
                      color: b.config.palette.destructibleColor,
                      shape: 'debris',
                      outline: true,
                      gravity: 440,
                    });
                  }
                }
              } else {
                // Ricochet spark on indestructible stone pillar
                this.spawnHitSparks(proj.x, proj.y, '#d6cfc2', 3);
              }
              break;
            }
          }
          if (hitPillar) break;
        }
        if (hitPillar) continue;

        // 1.5. Check collision against shootable Pharaoh Rocket Hands or Phase 2 Kitsune glowing tail-tips
        if (
          this.isPharaohBoss() &&
          this.pharaohBehavior.tryDamageRocketHandAt(
            proj.x,
            proj.y,
            proj.radius,
            proj.damage,
            this.pharaohCallbacks
          )
        ) {
          proj.active = false;
          continue;
        }
        if (
          this.isKitsuneBoss() &&
          this.kitsuneBehavior.tryDamageTailTipAt(
            proj.x,
            proj.y,
            proj.radius,
            proj.damage,
            this.kitsuneCallbacks
          )
        ) {
          proj.active = false;
          continue;
        }
        if (
          this.isPoseidonBoss() &&
          this.poseidonBehavior.tryDamageWhirlpoolAt(
            proj.x,
            proj.y,
            proj.radius,
            proj.damage,
            this.poseidonCallbacks
          )
        ) {
          proj.active = false;
          continue;
        }
        if (
          this.isPoseidonBoss() &&
          this.poseidonBehavior.tryDamageFishAt(
            proj.x,
            proj.y,
            proj.radius,
            proj.damage,
            this.poseidonCallbacks
          )
        ) {
          proj.active = false;
          continue;
        }
        if (this.isThorBoss()) {
          if (
            this.thorBehavior.tryDamageStormOrbAt(
              proj.x,
              proj.y,
              proj.radius,
              proj.damage,
              this.thorCallbacks
            )
          ) {
            proj.active = false;
            continue;
          }
          if (
            this.thorBehavior.tryBlockShotByShieldWall(
              proj.x,
              proj.y,
              proj.radius,
              this.thorCallbacks
            )
          ) {
            proj.active = false;
            continue;
          }
          if (
            this.thorBehavior.tryDeflectShotOnMjolnir(
              proj.x,
              proj.y,
              proj.radius,
              this.thorCallbacks
            )
          ) {
            proj.active = false;
            continue;
          }
        }

        // Skip direct boss hitboxes while boss is off-screen, entering, transitioning, or defeated
        if (this.isBossInvulnerable()) continue;

        // 2. Check collision against Boss Weak-Point first (1.5x CRIT!)
        const distWp = Math.hypot(proj.x - wpX, proj.y - wpY);
        if (distWp <= wpR + proj.radius) {
          proj.active = false;
          const critDmg = Math.round(proj.damage * PLAYER_WEAKPOINT_MULTIPLIER);
          this.damageBoss(critDmg, true, proj.x, proj.y, true);
          continue;
        }

        // Let rightward headshots fly cleanly into the glowing head crit zone instead of being clipped by empty upper-left body box air!
        if (proj.vx > 0 && proj.x < wpX && Math.abs(proj.y - wpY) <= wpR * 0.92) {
          continue;
        }

        // 3. Check collision against Boss Body (dynamically scaled!)
        if (
          this.circleIntersectsRect(
            proj.x,
            proj.y,
            proj.radius,
            bodyLeft,
            bodyTop,
            bodyW,
            bodyH
          )
        ) {
          proj.active = false;
          this.damageBoss(proj.damage, false, proj.x, proj.y, true);
          continue;
        }

        // 3.5. Poseidon Lower Coiled Serpent Tail hitbox: registers full damage, ignores standard knockback!
        if (
          this.isPoseidonBoss() &&
          this.poseidonBehavior.isPointOnCoiledTail(b, proj.x, proj.y, proj.radius)
        ) {
          proj.active = false;
          this.damageBoss(proj.damage, false, proj.x, proj.y, true, true);
        }
      } else {
        // Enemy projectile vs player
        const dist = Math.hypot(proj.x - p.x, proj.y - p.y);
        if (dist < p.radius + proj.radius * 0.8) {
          proj.active = false;
          this.damagePlayer();
        }
      }
    }
  }

  private checkPharaohPhase1Taunt(): void {
    const b = this.boss;
    if (
      this.isPharaohBoss() &&
      this.pharaohBehavior.isPhase1() &&
      !this.phase1TauntTriggered &&
      !b.immortal &&
      b.hp > 0 &&
      b.hp <= b.maxHp * 0.5
    ) {
      this.phase1TauntTriggered = true;
      this.requestBossPose('roar', 0.52, true);
      retroAudio.playPharaohRoar('taunt');
      this.addShake(5);
    }
  }

  private applyBossBonusDamage(bonusDamage: number, explosionColor: string): void {
    const b = this.boss;
    if (this.phase !== 'playing' || this.player.hp <= 0 || this.isBossInvulnerable()) return;

    const applied = b.immortal ? bonusDamage : Math.min(bonusDamage, b.hp);
    b.totalDamageTaken += applied;
    this.comboCount += 1;
    if (this.comboCount > this.maxCombo) this.maxCombo = this.comboCount;
    this.comboTimer = 2.6;

    if (!b.immortal) {
      b.hp = Math.max(0, b.hp - applied);
    }

    this.checkPharaohPhase1Taunt();
    if (this.checkBossPhase2Trigger()) {
      return;
    }

    if (!b.immortal && b.hp <= 0) {
      this.triggerBossDefeat(explosionColor);
    }
    this.emitHudSnapshot();
  }

  private triggerBossDefeat(explosionColor?: string): void {
    const b = this.boss;
    if (b.defeated) return;
    b.defeated = true;
    b.defeatTimer = this.isPoseidonBoss() ? 1.6 : 1.45;
    this.requestBossPose('roar', 1.5, true);
    this.clearHostileHazards();
    this.bannerText = 'A KNOCKOUT!';
    this.bannerTimer = 1.55;
    this.flashAlpha = 0.55;
    this.addShake(16);
    if (this.isPharaohBoss()) {
      retroAudio.playPharaohRoar('defeat');
      retroAudio.playBossDefeat();
      this.spawnExplosion(b.x, b.y, explosionColor ?? '#ffe55c', 32);
    } else if (this.isPoseidonBoss()) {
      retroAudio.playPoseidonDefeat();
      this.spawnExplosion(b.x, b.y, explosionColor ?? '#7ae5ff', 30);
    } else {
      retroAudio.playBossDefeat();
      this.spawnExplosion(b.x, b.y, explosionColor ?? '#ffe55c', 32);
    }
    this.emitHudSnapshot();
  }

  private damageBoss(
    amount: number,
    weakPoint: boolean,
    hitX: number,
    hitY: number,
    grantSuper: boolean,
    skipKnockback = false
  ): void {
    const b = this.boss;
    if (this.phase !== 'playing' || this.player.hp <= 0 || this.isBossInvulnerable()) return;

    // Clamp applied damage to remaining Phase HP in Boss Hunt so Phase 1 overkill never bleeds or inflates score
    const appliedDamage = b.immortal ? amount : Math.min(amount, b.hp);
    b.totalDamageTaken += appliedDamage;
    b.hitFlashTimer = 0.065;
    if (weakPoint && !skipKnockback) {
      b.weakPointFlashTimer = 0.12;
    }

    this.comboCount += 1;
    if (this.comboCount > this.maxCombo) this.maxCombo = this.comboCount;
    this.comboTimer = 2.6;

    if (grantSuper) {
      this.addSuperCharge(weakPoint ? 14 : 8);
    }

    if (this.isPoseidonBoss()) {
      retroAudio.playUnderwaterHit(weakPoint, skipKnockback);
      this.spawnHitSparks(
        hitX,
        hitY,
        weakPoint ? '#4ef7ff' : skipKnockback ? '#9f7ae8' : '#7ae5ff',
        weakPoint ? 7 : 4
      );
    } else {
      retroAudio.playHit(weakPoint);
      this.spawnHitSparks(hitX, hitY, weakPoint ? b.config.palette.bossWeakPoint : '#fff2a6', weakPoint ? 7 : 4);
    }

    if (weakPoint || Math.random() < 0.35) {
      this.spawnFloatingText(
        hitX - 10 + (Math.random() - 0.5) * 18,
        hitY - 12,
        weakPoint ? `${amount}!` : `${amount}`,
        weakPoint ? '#4ef7ff' : '#fff5c2',
        weakPoint ? 1.15 : 0.85
      );
    }

    if (!b.immortal) {
      b.hp = Math.max(0, b.hp - appliedDamage);
    }

    this.checkPharaohPhase1Taunt();

    // Check Boss Phase 2 trigger (5,000 HP -> 10,000 HP in Boss Hunt, or 5k damage in Endless Fury)
    if (this.checkBossPhase2Trigger()) {
      return;
    }

    if (!b.immortal && b.hp <= 0) {
      this.triggerBossDefeat();
    }
  }

  private damagePlayer(): void {
    const p = this.player;
    if (
      this.phase !== 'playing' ||
      p.invulnTimer > 0 ||
      p.superActiveTimer > 0 ||
      this.boss.defeated ||
      this.isBossPhaseTransitionActive()
    ) {
      return;
    }

    // Aegis Golden Barrier absorbs 1 incoming hit with a deflection pulse instead of losing HP!
    if (p.shieldTimer > 0) {
      p.shieldTimer = 0;
      p.invulnTimer = 0.65;
      p.riderHurtTimer = 0.48;
      this.flashAlpha = Math.max(this.flashAlpha, 0.24);
      this.addShake(7);
      retroAudio.playShieldBreak();
      this.spawnExplosion(p.x, p.y, '#ffe052', 16);
      this.spawnFloatingText(p.x, p.y - 26, 'SHIELD BLOCK!', '#ffe45e', 1.15);
      this.emitHudSnapshot();
      return;
    }

    p.hp = Math.max(0, p.hp - 1);
    p.invulnTimer = 1.55;
    p.hurtFlashTimer = 0.25;
    p.riderHurtTimer = 0.65;
    this.hitsTaken += 1;
    this.comboCount = 0;
    this.flashAlpha = 0.38;
    this.addShake(12);
    retroAudio.playPlayerHit();
    this.spawnExplosion(p.x, p.y, '#ff5938', 18);
    this.spawnFloatingText(p.x, p.y - 24, 'OUCH!', '#ff5938', 1.15);
    this.emitHudSnapshot();

    if (p.hp <= 0) {
      retroAudio.playGameOver();
      this.finishRun(false);
    }
  }

  private addSuperCharge(amount: number): void {
    const p = this.player;
    if (
      this.phase !== 'playing' ||
      p.superActiveTimer > 0 ||
      this.boss.defeated ||
      this.isBossPhaseTransitionActive() ||
      !Number.isFinite(amount)
    ) {
      return;
    }
    p.superCharge = Math.max(0, Math.min(SUPER_MAX_CHARGE, p.superCharge + amount));
    if (p.superCharge >= SUPER_MAX_CHARGE && !this.superWasReady) {
      this.superWasReady = true;
      retroAudio.playSuperReady();
      this.spawnFloatingText(p.x, p.y - 34, 'SUPER READY!', '#ffe55c', 1.2);
      this.emitHudSnapshot();
    }
  }

  private clearHostileHazards(clearPillars = false): void {
    // Cancel any in-flight Phase 1 telegraphed boss attacks so they cannot fire stale moves after transition
    this.boss.telegraphTimer = 0;
    this.boss.telegraphType = null;
    this.boss.mouthOpenAmount = 0;

    for (const proj of this.projectiles) {
      if (!proj.fromPlayer) proj.active = false;
    }
    for (const bl of this.blades) bl.active = false;
    for (const bm of this.beams) bm.active = false;
    if (clearPillars) {
      for (const pl of this.pillars) pl.active = false;
    }
    if (this.isPharaohBoss()) {
      this.pharaohBehavior.clearHostileHands();
    }
    if (this.isKitsuneBoss()) {
      this.kitsuneBehavior.clearActiveAttacks();
    }
    if (this.isPoseidonBoss()) {
      this.poseidonBehavior.clearActiveAttacks();
      this.poseidonBehavior.clearUnderwaterParticleBuffers();
      for (const pl of this.pillars) {
        pl.active = false;
        pl.segments = [];
      }
    }
    if (this.isThorBoss()) {
      this.thorBehavior.clearActiveAttacks();
    }
  }

  private finishRun(won: boolean): void {
    if (this.phase === 'victory' || this.phase === 'defeat') return;
    this.phase = won ? 'victory' : 'defeat';
    this.resetInput();
    this.shakeMagnitude = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    for (const orb of this.powerUpOrbs) orb.active = false;
    this.player.spreadTimer = 0;
    this.player.overdriveTimer = 0;
    this.player.shieldTimer = 0;
    retroAudio.stopDesertWind();
    retroAudio.stopKitsuneAmbience();
    retroAudio.stopUnderwaterAmbience();
    retroAudio.stopThorAmbience();
    if (this.isPoseidonBoss()) {
      this.poseidonBehavior.clearActiveAttacks();
      this.poseidonBehavior.clearUnderwaterParticleBuffers();
      for (const pl of this.pillars) {
        pl.active = false;
        pl.segments = [];
      }
    }
    this.emitHudSnapshot();

    const schedule = getDailySchedule();
    const result: RunResult = {
      mode: this.mode,
      bossId: this.boss.config.id,
      bossName: this.boss.config.name,
      isoWeek: schedule.isoWeek,
      dayIndex: schedule.dayIndex,
      dateKey: schedule.dateKey,
      won,
      damageDealt: Math.round(this.boss.totalDamageTaken),
      clearTimeSeconds: Number(this.elapsedSeconds.toFixed(2)),
      durationSeconds: Number(this.elapsedSeconds.toFixed(2)),
      maxCombo: this.maxCombo,
      hitsTaken: this.hitsTaken,
      hpRemaining: Math.max(0, Math.round(this.player.hp)),
      timestamp: Date.now(),
    };

    this.callbacks.onRunComplete(result);
  }

  private spawnProjectile(opts: {
    fromPlayer: boolean;
    isSuper: boolean;
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    damage: number;
    color: string;
    outlineColor: string;
    shape: Projectile['shape'];
    sineAmp?: number;
    sineFreq?: number;
    gravity?: number;
    rotation?: number;
  }): void {
    const slot = this.projectiles.find((p) => !p.active);
    if (!slot) return;
    slot.active = true;
    slot.fromPlayer = opts.fromPlayer;
    slot.isSuper = opts.isSuper;
    slot.x = opts.x;
    slot.y = opts.y;
    slot.baseY = opts.y;
    slot.vx = opts.vx;
    slot.vy = opts.vy;
    slot.radius = opts.radius;
    slot.damage = opts.damage;
    slot.color = opts.color;
    slot.outlineColor = opts.outlineColor;
    slot.shape = opts.shape;
    slot.age = 0;
    slot.sineAmp = opts.sineAmp ?? 0;
    slot.sineFreq = opts.sineFreq ?? 0;
    slot.gravity = opts.gravity ?? 0;
    slot.rotation = opts.rotation ?? 0;
  }

  private spawnParticle(opts: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
    life: number;
    color: string;
    shape: Particle['shape'];
    outline?: boolean;
    gravity?: number;
  }): void {
    const slot = this.particles.find((p) => !p.active);
    if (!slot) return;
    slot.active = true;
    slot.x = opts.x;
    slot.y = opts.y;
    slot.vx = opts.vx;
    slot.vy = opts.vy;
    slot.size = opts.size;
    slot.maxSize = opts.size;
    slot.life = opts.life;
    slot.maxLife = opts.life;
    slot.color = opts.color;
    slot.outline = opts.outline ?? false;
    slot.shape = opts.shape;
    slot.rotation = Math.random() * Math.PI * 2;
    slot.vRot = (Math.random() - 0.5) * 10;
    slot.gravity = opts.gravity ?? 0;
  }

  private spawnHitSparks(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 190;
      this.spawnParticle({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 5 + Math.random() * 5,
        life: 0.22 + Math.random() * 0.14,
        color,
        shape: i % 2 === 0 ? 'star' : 'circle',
        outline: true,
      });
    }
  }

  private spawnBlockDebris(x: number, y: number, color: string): void {
    // Impact shock ring
    this.spawnParticle({
      x,
      y,
      vx: 0,
      vy: 0,
      size: 42,
      life: 0.3,
      color: '#fff4c2',
      shape: 'ring',
    });
    // Swirling 1930s cartoon stone dust cloud (matching Destroyed stage!)
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 35 + Math.random() * 75;
      this.spawnParticle({
        x: x + (Math.random() - 0.5) * 28,
        y: y + (Math.random() - 0.5) * 28,
        vx: Math.cos(a) * spd - 35,
        vy: Math.sin(a) * spd - 15,
        size: 16 + Math.random() * 12,
        life: 0.48 + Math.random() * 0.24,
        color: 'rgba(246, 228, 192, 0.82)',
        shape: 'smoke',
        outline: true,
      });
    }
    // Tumbling angular sandstone rubble chunks
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 85 + Math.random() * 220;
      this.spawnParticle({
        x: x + (Math.random() - 0.5) * 30,
        y: y + (Math.random() - 0.5) * 30,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 95,
        size: 8 + Math.random() * 10,
        life: 0.5 + Math.random() * 0.28,
        color: i % 3 === 0 ? '#a8692c' : color,
        shape: 'debris',
        outline: true,
        gravity: 540,
      });
    }
  }

  private spawnExplosion(x: number, y: number, color: string, count: number): void {
    this.spawnParticle({
      x,
      y,
      vx: 0,
      vy: 0,
      size: 48,
      life: 0.35,
      color,
      shape: 'ring',
    });
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 260;
      this.spawnParticle({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 8 + Math.random() * 10,
        life: 0.35 + Math.random() * 0.3,
        color: i % 3 === 0 ? '#ffffff' : color,
        shape: i % 2 === 0 ? 'star' : 'circle',
        outline: true,
      });
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    const slot = this.floatingTexts.find((f) => !f.active);
    if (!slot) return;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vy = -52;
    slot.text = text;
    slot.color = color;
    slot.scale = scale;
    slot.life = 0.65;
    slot.maxLife = 0.65;
  }

  private updateParticles(dt: number): void {
    for (const pt of this.particles) {
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rotation += pt.vRot * dt;
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (const ft of this.floatingTexts) {
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
    }
  }

  private addShake(amount: number): void {
    this.shakeMagnitude = Math.min(20, Math.max(this.shakeMagnitude, amount));
  }

  private circleIntersectsRect(
    cx: number,
    cy: number,
    cr: number,
    rx: number,
    ry: number,
    rw: number,
    rh: number
  ): boolean {
    const closestX = Math.max(rx, Math.min(cx, rx + rw));
    const closestY = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy <= cr * cr;
  }

  private emitHudSnapshot(): void {
    this.callbacks.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      bossId: this.boss.config.id,
      bossName: this.boss.config.name,
      bossTitle: this.boss.config.title,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      superCharge: this.player.superCharge,
      superMax: SUPER_MAX_CHARGE,
      superSegmentsReady: Math.floor(this.player.superCharge / SUPER_SEGMENT_COST),
      superActive: this.player.superActiveTimer > 0,
      bossHp: this.boss.immortal ? 0 : Math.ceil(this.boss.hp),
      bossMaxHp: this.boss.maxHp,
      bossPhase: this.boss.phase,
      bossTransitioning: this.isBossPhaseTransitionActive(),
      bossImmortal: this.boss.immortal,
      damageDealt: Math.round(this.boss.totalDamageTaken),
      elapsedSeconds: this.elapsedSeconds,
      escalationLevel: this.escalationLevel,
      comboCount: this.comboCount,
      hitsTaken: this.hitsTaken,
      spreadTimer: this.player.spreadTimer,
      spreadMaxDuration: POWERUP_SPREAD_DURATION,
      overdriveTimer: this.player.overdriveTimer,
      overdriveMaxDuration: POWERUP_OVERDRIVE_DURATION,
      shieldTimer: this.player.shieldTimer,
      shieldMaxDuration: POWERUP_SHIELD_DURATION,
    });
  }

  private updateParallaxAfterCamera(): void {
    this.parallaxManager.update({
      centerX: this.scrollDistance + VIRTUAL_WIDTH * 0.5,
      viewWidth: VIRTUAL_WIDTH,
      zoom: 1,
    });
  }

  private renderFrame(): void {
    const { cssW, cssH, dpr, scale, offsetX, offsetY } = this.viewportLayout;
    const arenaW = VIRTUAL_WIDTH * scale;
    const arenaH = VIRTUAL_HEIGHT * scale;

    const pharaohState = this.isPharaohBoss() ? this.pharaohBehavior.getRenderState(this.boss) : null;

    // 1. Paint full-bleed themed sky & ground across the entire viewport (zero brown bars!)
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.renderer.renderFullBleedBackdrop(
      this.ctx,
      cssW,
      cssH,
      this.boss.config,
      this.time,
      offsetY,
      arenaH,
      pharaohState ? pharaohState.bgSunScale : 1
    );

    // 2. Render the crisp uniform-scaled 960x540 combat arena centered cleanly inside the full-bleed world
    this.ctx.save();
    this.ctx.beginPath();
    this.ctx.rect(offsetX, offsetY, arenaW, arenaH);
    this.ctx.clip();
    this.ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offsetX, dpr * offsetY);
    this.renderer.render(this.ctx, {
      time: this.time,
      scrollDistance: this.scrollDistance,
      shakeX: this.shakeX,
      shakeY: this.shakeY,
      flashAlpha: this.flashAlpha,
      bannerText: this.bannerText,
      bannerTimer: this.bannerTimer,
      player: this.player,
      boss: this.boss,
      projectiles: this.projectiles,
      pillars: this.pillars,
      blades: this.blades,
      beams: this.beams,
      powerUpOrbs: this.powerUpOrbs,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      pharaoh: pharaohState,
      kitsune: this.isKitsuneBoss() ? this.kitsuneBehavior.getRenderState(this.boss) : null,
      poseidon: this.isPoseidonBoss() ? this.poseidonBehavior.getRenderState(this.boss) : null,
      thor: this.isThorBoss() ? this.thorBehavior.getRenderState() : null,
      parallax: this.parallaxManager.getSnapshot(),
    });
    this.ctx.restore();

    // 3. Soft atmospheric seam blend on portrait screens
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.renderer.renderArenaSeamBlend(this.ctx, cssW, cssH, this.boss.config, offsetY, arenaH);
  }
}
