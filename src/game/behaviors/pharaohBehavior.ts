import {
  BOSS_PHASE2_HP,
  BossAttackPose,
  BossState,
  GameMode,
  Particle,
  PharaohPhaseState,
  PharaohRenderState,
  PharaohSpritePose,
  PlayerState,
  RocketHandEntity,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
} from '../types';

export const PHARAOH_BG_SUN_X = 240;
export const PHARAOH_BG_SUN_Y = 132;
export const PHARAOH_PHASE1_SCALE = 0.82;
export const PHARAOH_PHASE2_SCALE = 1.15;
export const PHARAOH_ENDLESS_PHASE2_DAMAGE = 5000;
export const ROCKET_HAND_MAX_HP = 218; // ~30% reduction from 312 (9 standard player shots at 26 dmg)

const PLAY_FLOOR_Y = VIRTUAL_HEIGHT - 44;

const ROCKET_HAND_SLOTS: readonly { dx: number; dy: number; idleRot: number; bobPhase: number }[] = [
  { dx: 102, dy: -42, idleRot: 0.0, bobPhase: 0.0 },   // Upper blessing arm (pharaoh-arm-0)
  { dx: 82, dy: 64, idleRot: 0.0, bobPhase: 2.1 },     // Middle curved open arm (pharaoh-arm-1)
  { dx: 132, dy: 52, idleRot: 0.0, bobPhase: 4.2 },    // Outer pointing arm (pharaoh-arm-2)
];

export interface PharaohParticleRequest {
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
}

export interface PharaohBehaviorCallbacks {
  spawnParticle: (opts: PharaohParticleRequest) => void;
  spawnExplosion: (x: number, y: number, color: string, count: number) => void;
  spawnHitSparks: (x: number, y: number, color: string, count: number) => void;
  spawnFloatingText: (x: number, y: number, text: string, color: string, scale?: number) => void;
  addShake: (amount: number) => void;
  setFlashAlpha: (alpha: number) => void;
  onSolarAbsorbStart: (duration: number) => void;
  onPowerUpGrowth: () => void;
  onPhase2Complete: () => void;
  onRocketAim: (isHoming: boolean) => void;
  onRocketLaunch: (isHoming: boolean) => void;
  onRocketDestroyed: (bonusDamage: number, superCharge: number, x: number, y: number) => void;
  onRocketHitPlayer: () => void;
  onRocketDamaged: () => void;
  onRequestPose: (pose: BossAttackPose, duration: number, force?: boolean) => void;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.35;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export class PharaohBehavior {
  private phaseState: PharaohPhaseState = 'PHASE_1';
  private absorbTimer = 0;
  private readonly absorbTotalDuration = 2.2;
  private readonly absorbPrepEnd = 0.35;
  private readonly absorbSiphonEnd = 1.45;
  private absorbSfxPlayed = false;
  private growthBurstPlayed = false;

  private time = 0;
  private bossScale = PHARAOH_PHASE1_SCALE;
  private personalSunScale = 1.0;
  private personalSunWorldX = 760;
  private personalSunWorldY = 190;
  private personalSunOffsetX = -8;
  private personalSunOffsetY = -40;
  private personalSunPulse = 0;
  private personalSunRotation = 0;

  // Dedicated smooth up-and-down vertical sweep for the personal sun disc
  private sunTravelPhase = -0.7;
  private sunBeamLockTimer = 0;
  private sunBeamLockY = 220;

  private bgSunScale = 1.0;
  private bgSunRaysAlpha = 1.0;
  private bgEclipseRingAlpha = 0.0;
  private skyDuskFactor = 0.0;
  private absorptionBeamIntensity = 0.0;
  private shockwaveProgress = 0.0;

  private phasePulseTimer = 0;
  private emberAccum = 0;
  private absorbParticleAccum = 0;

  // Rocket Hand attack scheduling
  private rocketHands: RocketHandEntity[] = [];
  private rocketCooldown = 2.4;
  private staggeredLaunchTimer = 0;
  private staggeredPendingCount = 0;
  private lastLaunchTargetY = VIRTUAL_HEIGHT * 0.48;

  constructor() {
    this.rocketHands = this.createRocketHands();
  }

  private createRocketHands(): RocketHandEntity[] {
    return ROCKET_HAND_SLOTS.map((slot, idx) => ({
      id: idx,
      slotIndex: idx,
      state: 'IDLE_FLOAT',
      x: 768 + slot.dx * PHARAOH_PHASE1_SCALE,
      y: VIRTUAL_HEIGHT * 0.41 + slot.dy * PHARAOH_PHASE1_SCALE,
      vx: 0,
      vy: 0,
      rotation: slot.idleRot,
      scale: PHARAOH_PHASE1_SCALE,
      guided: true,
      hp: ROCKET_HAND_MAX_HP,
      maxHp: ROCKET_HAND_MAX_HP,
      hitFlashTimer: 0,
      stateTimer: 0,
      aimDuration: 0.65,
      aimLocked: false,
      aimLockedY: VIRTUAL_HEIGHT * 0.47,
      respawnDuration: 3.5,
      materializeProgress: 1,
      bobPhase: slot.bobPhase,
      smokeAccum: 0,
      flamePhase: idx * 1.9,
      hitboxHalfW: 28 * PHARAOH_PHASE1_SCALE,
      hitboxHalfH: 12 * PHARAOH_PHASE1_SCALE,
    }));
  }

  public resetForPreview(boss: BossState): void {
    this.phaseState = 'PHASE_1';
    this.absorbTimer = 0;
    this.absorbSfxPlayed = false;
    this.growthBurstPlayed = false;
    this.time = 0;
    this.sunTravelPhase = -0.6;
    this.sunBeamLockTimer = 0;
    this.sunBeamLockY = 220;
    this.bossScale = 0.92;
    this.personalSunScale = 1.15;
    this.bgSunScale = 1.0;
    this.bgSunRaysAlpha = 1.0;
    this.bgEclipseRingAlpha = 0.0;
    this.skyDuskFactor = 0.0;
    this.absorptionBeamIntensity = 0.0;
    this.shockwaveProgress = 0.0;
    this.personalSunPulse = 0.0;
    this.personalSunRotation = 0.0;
    this.phasePulseTimer = 0;
    this.emberAccum = 0;
    this.absorbParticleAccum = 0;
    this.rocketCooldown = 2.2;
    this.staggeredLaunchTimer = 0;
    this.staggeredPendingCount = 0;
    this.lastLaunchTargetY = VIRTUAL_HEIGHT * 0.48;
    this.rocketHands = this.createRocketHands();
    boss.x = 768;
    boss.baseY = VIRTUAL_HEIGHT * 0.41;
    boss.y = boss.baseY;
    this.updatePersonalSunPosition(0, boss);
    this.syncIdleHandsImmediate(boss);
  }

  public resetForStageStart(boss: BossState): void {
    // Starts directly in Phase 1 daylight combat — Solar Absorption triggers on Phase 2!
    this.phaseState = 'PHASE_1';
    this.absorbTimer = 0;
    this.absorbSfxPlayed = false;
    this.growthBurstPlayed = false;

    this.time = 0;
    this.sunTravelPhase = -0.7;
    this.sunBeamLockTimer = 0;
    this.sunBeamLockY = 220;

    this.bossScale = PHARAOH_PHASE1_SCALE;
    this.personalSunScale = 1.0;
    this.personalSunPulse = 0;
    this.personalSunRotation = 0;
    this.bgSunScale = 1.0;
    this.bgSunRaysAlpha = 1.0;
    this.bgEclipseRingAlpha = 0.0;
    this.skyDuskFactor = 0.0;
    this.absorptionBeamIntensity = 0.0;
    this.shockwaveProgress = 0.0;
    this.phasePulseTimer = 0;
    this.emberAccum = 0;
    this.absorbParticleAccum = 0;

    this.rocketCooldown = 2.2;
    this.staggeredLaunchTimer = 0;
    this.staggeredPendingCount = 0;
    this.lastLaunchTargetY = VIRTUAL_HEIGHT * 0.48;
    this.rocketHands = this.createRocketHands();

    boss.x = 768;
    boss.baseY = VIRTUAL_HEIGHT * 0.41;
    boss.y = boss.baseY;
    this.updatePersonalSunPosition(0, boss);
    this.syncIdleHandsImmediate(boss);
  }

  /**
   * Triggered mid-fight:
   * - In Boss Hunt: when Phase 1 HP (10,000) is depleted! Refills to half max HP (5,000).
   * - In Endless Fury: when total damage reaches 10,000!
   */
  public triggerPhase2Absorb(boss: BossState, cb: PharaohBehaviorCallbacks): boolean {
    if (this.phaseState !== 'PHASE_1') return false;
    this.phaseState = 'PHASE2_ABSORB';
    boss.phase = 2;
    boss.isTransitioning = true;
    this.absorbTimer = 0;
    this.absorbSfxPlayed = false;
    this.growthBurstPlayed = false;
    this.sunBeamLockTimer = 0;
    this.clearHostileHands();

    // Bring idle hands smoothly back to his flank for the transformation
    for (const hand of this.rocketHands) {
      hand.state = 'IDLE_FLOAT';
      hand.materializeProgress = 1;
    }

    cb.addShake(8);
    cb.setFlashAlpha(0.32);
    cb.spawnExplosion(boss.x, boss.y, '#ffe45e', 16);
    cb.onRequestPose('roar', this.absorbTotalDuration + 0.35, true);
    return true;
  }

  public skipPhase2Absorb(boss: BossState, cb: PharaohBehaviorCallbacks): void {
    if (this.phaseState !== 'PHASE2_ABSORB') return;
    this.phaseState = 'PHASE_2';
    this.absorbTimer = this.absorbTotalDuration;
    this.bossScale = PHARAOH_PHASE2_SCALE;
    this.personalSunScale = 1.6;
    this.bgSunScale = 0;
    this.bgSunRaysAlpha = 0;
    this.bgEclipseRingAlpha = 0.36;
    this.skyDuskFactor = 1.0;
    this.absorptionBeamIntensity = 0;
    this.shockwaveProgress = 0;
    this.phasePulseTimer = 0.5;
    boss.phase = 2;
    boss.isTransitioning = false;
    boss.enraged = true;
    if (!boss.immortal) {
      boss.maxHp = BOSS_PHASE2_HP;
      boss.hp = BOSS_PHASE2_HP;
    }
    cb.setFlashAlpha(0.3);
    cb.addShake(6);
    cb.onPhase2Complete();
    this.syncIdleHandsImmediate(boss);
  }

  public isPhase1(): boolean {
    return this.phaseState === 'PHASE_1';
  }

  public isPhase2(): boolean {
    return this.phaseState === 'PHASE_2';
  }

  public isAbsorbing(): boolean {
    return this.phaseState === 'PHASE2_ABSORB';
  }

  public getBossScale(): number {
    return this.bossScale;
  }

  public getRocketHands(): readonly RocketHandEntity[] {
    return this.rocketHands;
  }

  /**
   * Locks the moving personal sun disc at its current height so the Sun Ray
   * charges and blasts directly out of the sun disc itself (not the boss!).
   */
  public lockSunForBeam(duration: number): { originX: number; y: number } {
    const lockedY = Math.max(92, Math.min(PLAY_FLOOR_Y - 82, this.personalSunWorldY));
    this.sunBeamLockY = lockedY;
    this.sunBeamLockTimer = Math.max(this.sunBeamLockTimer, duration);
    this.personalSunPulse = 1.0;
    return {
      originX: this.personalSunWorldX,
      y: lockedY,
    };
  }

  public clearHostileHands(): void {
    for (const hand of this.rocketHands) {
      if (hand.state === 'AIMING' || hand.state === 'ROCKET_FLYING') {
        hand.state = 'RESPAWNING';
        hand.stateTimer = hand.respawnDuration;
        hand.vx = 0;
        hand.vy = 0;
      }
    }
    this.staggeredPendingCount = 0;
    this.staggeredLaunchTimer = 0;
  }

  public updatePreview(dt: number, boss: BossState): void {
    this.time += dt;
    boss.x = 768;
    boss.baseY = VIRTUAL_HEIGHT * 0.41;
    boss.y = boss.baseY + Math.sin(this.time * 1.7) * 24;
    this.personalSunRotation += dt * 0.75;
    this.updatePersonalSunPosition(dt, boss);
    this.updateIdleHandsPositions(dt, boss);
  }

  public update(
    dt: number,
    boss: BossState,
    player: PlayerState,
    mode: GameMode,
    escalationLevel: number,
    cadence: number,
    cb: PharaohBehaviorCallbacks
  ): void {
    this.time += dt;
    this.personalSunRotation += dt * (this.phaseState === 'PHASE_2' ? 1.45 : 0.85);

    // 1. Continuous smooth weightless airborne hover bobbing
    boss.x = 768;
    boss.baseY = VIRTUAL_HEIGHT * 0.41;
    boss.y = boss.baseY + Math.sin(this.time * 1.7) * 24;

    // 2. Smoothly sweep personal sun disc up and down behind Pharaoh (or lock when firing Sun Ray!)
    this.updatePersonalSunPosition(dt, boss);

    // 3. Rising golden sand embers from genie mist tail
    this.emberAccum += dt;
    if (this.emberAccum >= 0.11) {
      this.emberAccum = 0;
      const tailX = boss.x - 24 * this.bossScale + (Math.random() - 0.5) * 56 * this.bossScale;
      const tailY = boss.y + (118 + Math.random() * 62) * this.bossScale;
      cb.spawnParticle({
        x: tailX,
        y: tailY,
        vx: (Math.random() - 0.5) * 26 - 12,
        vy: -38 - Math.random() * 44,
        size: 3.5 + Math.random() * 3,
        life: 0.55 + Math.random() * 0.35,
        color: Math.random() < 0.5 ? '#ffe58f' : '#ffaa33',
        shape: 'spark',
        outline: false,
      });
    }

    if (this.phasePulseTimer > 0) {
      this.phasePulseTimer = Math.max(0, this.phasePulseTimer - dt);
    }

    // 4. Handle mid-fight PHASE2_ABSORB Solar Absorption & Growth transition
    if (this.phaseState === 'PHASE2_ABSORB') {
      this.updatePhase2Absorb(dt, boss, cb);
      this.updateIdleHandsPositions(dt, boss);
      return;
    }

    // 5. Personal sun glow pulsation (intense when sun itself is firing its Sun Ray!)
    const hasAimingHand = this.rocketHands.some((h) => h.state === 'AIMING');
    const sunBeamBoost = this.sunBeamLockTimer > 0 ? 1.0 : 0;
    const chargingBoost = boss.telegraphTimer > 0 || hasAimingHand ? 0.65 : 0;
    const phaseBoost = this.phasePulseTimer > 0 ? 0.9 : this.phaseState === 'PHASE_2' ? 0.32 : 0;
    const targetPulse = Math.min(1, Math.max(sunBeamBoost, chargingBoost, phaseBoost));
    this.personalSunPulse += (targetPulse - this.personalSunPulse) * Math.min(1, dt * 10);

    // Emit solar sparks directly from the sun disc while it charges/fires a Sun Ray
    if (this.sunBeamLockTimer > 0 && Math.random() < 0.55) {
      const a = Math.random() * Math.PI * 2;
      const r = 42 * this.personalSunScale;
      cb.spawnParticle({
        x: this.personalSunWorldX + Math.cos(a) * r,
        y: this.personalSunWorldY + Math.sin(a) * r,
        vx: -Math.cos(a) * 110 - 60,
        vy: -Math.sin(a) * 110,
        size: 4.5 + Math.random() * 4,
        life: 0.25 + Math.random() * 0.12,
        color: Math.random() < 0.5 ? '#ffffff' : '#ffe259',
        shape: 'star',
        outline: true,
      });
    }

    // Decay residual shockwave after growth
    if (this.shockwaveProgress > 0 && this.shockwaveProgress < 1) {
      this.shockwaveProgress = Math.min(1, this.shockwaveProgress + dt * 2.1);
      if (this.shockwaveProgress >= 1) this.shockwaveProgress = 0;
    }

    // 6. Rocket Hands attack scheduler & state machine
    const combatTier = this.computeRocketTier(mode, escalationLevel);
    this.updateRocketHandScheduler(dt, boss, player, combatTier, cadence, cb);
    this.updateRocketHands(dt, boss, player, cb);
  }

  private updatePersonalSunPosition(dt: number, boss: BossState): void {
    this.personalSunOffsetX = -8 * this.bossScale;
    this.personalSunWorldX = boss.x + this.personalSunOffsetX;

    if (this.phaseState === 'PHASE2_ABSORB') {
      // During Solar Absorption, glide the personal sun smoothly right behind his crown/shoulders
      const absorbTargetY = boss.y - 46;
      this.personalSunWorldY += (absorbTargetY - this.personalSunWorldY) * Math.min(1, dt * 6);
    } else if (this.sunBeamLockTimer > 0) {
      // Locked steadily at the Sun Ray height while charging & firing!
      this.sunBeamLockTimer = Math.max(0, this.sunBeamLockTimer - dt);
      this.personalSunWorldY += (this.sunBeamLockY - this.personalSunWorldY) * Math.min(1, dt * 16);
    } else {
      // Smooth continuous up-and-down movement behind Pharaoh across the vertical arena!
      const speed = this.phaseState === 'PHASE_2' ? 1.85 : 1.35;
      this.sunTravelPhase += dt * speed;
      const centerY = VIRTUAL_HEIGHT * 0.43; // ~232px
      const travelAmp = 132; // Sweeps smoothly from y ~100 (high) down to y ~364 (low)
      const desiredY = centerY + Math.sin(this.sunTravelPhase) * travelAmp;
      if (dt === 0) {
        this.personalSunWorldY = desiredY;
      } else {
        this.personalSunWorldY += (desiredY - this.personalSunWorldY) * Math.min(1, dt * 7);
      }
    }

    this.personalSunOffsetY = this.personalSunWorldY - boss.y;
  }

  private computeRocketTier(mode: GameMode, escalationLevel: number): number {
    if (this.phaseState === 'PHASE_2') {
      return mode === 'endless_fury' && escalationLevel >= 3 ? 3 : 2;
    }
    if (mode === 'endless_fury' && escalationLevel >= 3) {
      return 2;
    }
    return 1;
  }

  private updatePhase2Absorb(dt: number, boss: BossState, cb: PharaohBehaviorCallbacks): void {
    this.absorbTimer += dt;
    const t = this.absorbTimer;
    const prepEnd = this.absorbPrepEnd;
    const siphonEnd = this.absorbSiphonEnd;
    const total = this.absorbTotalDuration;

    if (t < prepEnd) {
      // 0.0s - 0.35s: Prepare for Solar Absorption
      const p = clamp01(t / Math.max(0.001, prepEnd));
      this.bossScale = PHARAOH_PHASE1_SCALE;
      this.personalSunScale = 1.0;
      this.bgSunScale = 1.0;
      this.bgSunRaysAlpha = 1.0;
      this.bgEclipseRingAlpha = 0.0;
      this.skyDuskFactor = 0.0;
      this.absorptionBeamIntensity = 0.0;
      this.personalSunPulse = 0.25 * p;
      this.shockwaveProgress = 0.0;
    } else if (t < siphonEnd) {
      // 0.35s - 1.45s: Siphon the daylight sun into Pharaoh's personal sun disc!
      if (!this.absorbSfxPlayed) {
        this.absorbSfxPlayed = true;
        cb.onSolarAbsorbStart(siphonEnd - prepEnd);
      }

      const p = clamp01((t - prepEnd) / Math.max(0.001, siphonEnd - prepEnd));
      const eased = easeInOutCubic(p);

      this.bgSunScale = Math.max(0, 1 - eased);
      this.bgSunRaysAlpha = Math.max(0, 1 - eased * 1.15);
      this.bgEclipseRingAlpha = clamp01((p - 0.35) / 0.65) * 0.38;
      this.skyDuskFactor = eased;
      this.personalSunScale = lerp(1.0, 1.6, eased);
      this.absorptionBeamIntensity = Math.sin(p * Math.PI);
      this.personalSunPulse = 0.3 + 0.7 * p;
      this.bossScale = PHARAOH_PHASE1_SCALE;

      // Universal 5k -> 10k refill: smoothly fill Phase 2 10,000 HP bar during siphon!
      if (!boss.immortal) {
        boss.maxHp = BOSS_PHASE2_HP;
        boss.hp = Math.round(BOSS_PHASE2_HP * eased * 0.55);
      }

      // Swirling golden energy particles streaming from upper-left background sun -> personal sun
      this.absorbParticleAccum += dt;
      if (this.absorbParticleAccum >= 0.03) {
        this.absorbParticleAccum = 0;
        const targetX = this.personalSunWorldX;
        const targetY = this.personalSunWorldY;
        const startX = PHARAOH_BG_SUN_X + (Math.random() - 0.5) * 70 * Math.max(0.25, this.bgSunScale);
        const startY = PHARAOH_BG_SUN_Y + (Math.random() - 0.5) * 70 * Math.max(0.25, this.bgSunScale);
        const travelTime = 0.32 + Math.random() * 0.16;
        cb.spawnParticle({
          x: startX,
          y: startY,
          vx: (targetX - startX) / travelTime,
          vy: (targetY - startY) / travelTime + (Math.random() - 0.5) * 95,
          size: 5 + Math.random() * 5,
          life: travelTime,
          color: Math.random() < 0.45 ? '#fff8cc' : '#ffd24d',
          shape: Math.random() < 0.5 ? 'star' : 'circle',
          outline: true,
        });
      }
    } else if (t < total) {
      // 1.45s - 2.2s: Power-Up Growth (0.82x -> 1.15x) + Golden Flash + Shockwave + Half-HP Refill!
      if (!this.growthBurstPlayed) {
        this.growthBurstPlayed = true;
        cb.setFlashAlpha(0.48);
        cb.addShake(10);
        cb.onPowerUpGrowth();
        cb.spawnExplosion(this.personalSunWorldX, this.personalSunWorldY, '#ffe45e', 22);
      }

      const p = clamp01((t - siphonEnd) / Math.max(0.001, total - siphonEnd));
      this.bgSunScale = 0;
      this.bgSunRaysAlpha = 0;
      this.bgEclipseRingAlpha = 0.36;
      this.skyDuskFactor = 1.0;
      this.absorptionBeamIntensity = Math.max(0, 1 - p * 3.5);
      this.personalSunScale = 1.6;
      this.personalSunPulse = Math.max(0.3, 1.0 - p * 0.65);
      this.bossScale = lerp(PHARAOH_PHASE1_SCALE, PHARAOH_PHASE2_SCALE, easeOutBack(p));
      this.shockwaveProgress = clamp01(p * 1.15);

      if (!boss.immortal) {
        boss.maxHp = BOSS_PHASE2_HP;
        boss.hp = Math.round(lerp(BOSS_PHASE2_HP * 0.55, BOSS_PHASE2_HP, easeInOutCubic(p)));
      }
    } else {
      // Enter full Phase 2 combat!
      this.phaseState = 'PHASE_2';
      this.bossScale = PHARAOH_PHASE2_SCALE;
      this.personalSunScale = 1.6;
      this.bgSunScale = 0;
      this.bgSunRaysAlpha = 0;
      this.bgEclipseRingAlpha = 0.36;
      this.skyDuskFactor = 1.0;
      this.absorptionBeamIntensity = 0;
      this.shockwaveProgress = 0;
      this.personalSunPulse = 0.32;
      this.phasePulseTimer = 0.6;
      boss.phase = 2;
      boss.isTransitioning = false;
      boss.enraged = true;
      if (!boss.immortal) {
        boss.maxHp = BOSS_PHASE2_HP;
        boss.hp = BOSS_PHASE2_HP;
      }
      cb.onPhase2Complete();
    }
  }

  private updateRocketHandScheduler(
    dt: number,
    boss: BossState,
    player: PlayerState,
    tier: number,
    cadence: number,
    cb: PharaohBehaviorCallbacks
  ): void {
    // Handle staggered multi-rocket salvo launches in Phase 2 (2 straight-line aimed + 1 final guided missile!)
    if (this.staggeredPendingCount > 0) {
      this.staggeredLaunchTimer -= dt;
      if (this.staggeredLaunchTimer <= 0) {
        const altY = this.chooseDistinctTargetY(player.y, this.lastLaunchTargetY);
        const isFinalGuided = this.staggeredPendingCount === 1;
        const launched = this.startAimingIdleHand(boss, altY, isFinalGuided, cb);
        if (launched) {
          this.lastLaunchTargetY = altY;
          cb.onRequestPose('rocket_command', 0.95);
        }
        this.staggeredPendingCount = Math.max(0, this.staggeredPendingCount - 1);
        this.staggeredLaunchTimer = 0.38;
      }
      return;
    }

    this.rocketCooldown -= dt * cadence;
    if (this.rocketCooldown <= 0) {
      // Turn-based boss rhythm: wait until boss has finished any active signature move & idle breathing room!
      if (boss.pose !== 'idle' || boss.poseCooldownTimer > 0 || boss.telegraphTimer > 0) {
        return;
      }

      const idleHands = this.rocketHands.filter((h) => h.state === 'IDLE_FLOAT' && h.materializeProgress >= 0.9);
      const wantsTriple = this.phaseState === 'PHASE_2' || tier >= 2;

      // In Phase 2, wait briefly until all 3 hands have materialized so he fires the full 3-rocket salvo!
      if (wantsTriple && idleHands.length < 3) {
        this.rocketCooldown = 0.25;
        return;
      }

      if (idleHands.length > 0) {
        const totalToLaunch = wantsTriple ? Math.min(3, idleHands.length) : 1;
        const firstTargetY = Math.max(76, Math.min(PLAY_FLOOR_Y - 70, player.y));
        // Phase 1 (1 rocket): guided! Phase 2 (3 rockets): first 2 go straight toward player, 3rd is guided!
        const firstIsGuided = totalToLaunch === 1;
        const launched = this.startAimingIdleHand(boss, firstTargetY, firstIsGuided, cb);
        if (launched) {
          this.lastLaunchTargetY = firstTargetY;
          // Hold the Spear Command pose cleanly across aim + launch (extended for 3-rocket salvo!)
          cb.onRequestPose('rocket_command', totalToLaunch >= 3 ? 1.85 : 1.05);
          if (totalToLaunch > 1) {
            this.staggeredPendingCount = totalToLaunch - 1;
            this.staggeredLaunchTimer = 0.38;
          }
          const baseCd = tier >= 3 ? 3.5 : tier === 2 ? 4.0 : 4.4;
          this.rocketCooldown = baseCd * (0.9 + Math.random() * 0.2);
        }
      } else {
        this.rocketCooldown = 0.7;
      }
    }
  }

  private chooseDistinctTargetY(playerY: number, previousY: number): number {
    const minY = 76;
    const maxY = PLAY_FLOOR_Y - 70;
    const clampedPlayer = Math.max(minY, Math.min(maxY, playerY));
    if (Math.abs(clampedPlayer - previousY) >= 85) {
      return clampedPlayer;
    }
    const offset = previousY > VIRTUAL_HEIGHT * 0.46 ? -105 : 105;
    return Math.max(minY, Math.min(maxY, previousY + offset));
  }

  private startAimingIdleHand(
    boss: BossState,
    targetY: number,
    guided: boolean,
    cb: PharaohBehaviorCallbacks
  ): boolean {
    const candidates = this.rocketHands.filter(
      (h) => h.state === 'IDLE_FLOAT' && h.materializeProgress >= 0.9
    );
    if (candidates.length === 0) return false;

    candidates.sort((a, b) => Math.abs(a.y - targetY) - Math.abs(b.y - targetY));
    const hand = candidates[0];

    hand.state = 'AIMING';
    hand.stateTimer = 0;
    hand.aimDuration = 0.62;
    hand.aimLocked = false;
    hand.aimLockedY = targetY;
    hand.guided = guided;
    hand.maxHp = ROCKET_HAND_MAX_HP;
    hand.hp = ROCKET_HAND_MAX_HP;
    hand.respawnDuration = this.phaseState === 'PHASE_2' ? 2.5 : 3.2;
    hand.hitFlashTimer = 0;
    hand.vx = 0;
    hand.vy = 0;
    hand.scale = this.bossScale;
    hand.hitboxHalfW = 28 * this.bossScale;
    hand.hitboxHalfH = 12 * this.bossScale;

    hand.x = Math.min(hand.x, boss.x + 115 * this.bossScale);
    cb.onRocketAim(guided);
    return true;
  }

  private updateRocketHands(
    dt: number,
    boss: BossState,
    player: PlayerState,
    cb: PharaohBehaviorCallbacks
  ): void {
    for (const hand of this.rocketHands) {
      hand.scale = this.bossScale;
      hand.hitboxHalfW = 28 * this.bossScale;
      hand.hitboxHalfH = 12 * this.bossScale;
      hand.hitFlashTimer = Math.max(0, hand.hitFlashTimer - dt);
      hand.flamePhase += dt * 28;

      if (hand.state === 'IDLE_FLOAT') {
        const slot = ROCKET_HAND_SLOTS[hand.slotIndex];
        // Subtle reactive choreography on idle floating arms so they harmonize with Pharaoh's active attack pose
        let poseDx = 0;
        let poseDy = 0;
        let poseRot = 0;
        if (boss.pose === 'roar' || this.phaseState === 'PHASE2_ABSORB') {
          poseDx = 24;
          poseDy = hand.slotIndex === 0 ? -24 : 16;
          poseRot = hand.slotIndex === 0 ? -0.32 : 0.26;
        } else if (boss.pose === 'beam_charge' || boss.pose === 'beam_fire') {
          poseDx = 14;
          poseDy = -18;
          poseRot = -0.22;
        } else if (boss.pose === 'volley_strike') {
          poseDx = -14;
          poseDy = 6;
          poseRot = -0.18;
        } else if (boss.pose === 'summon_pillar' || boss.pose === 'summon_blade' || boss.pose === 'rocket_command') {
          poseDx = -8;
          poseDy = -6;
          poseRot = -0.12;
        }
        const targetX = boss.x + boss.poseOffsetX * 0.55 + (slot.dx + poseDx) * this.bossScale;
        const targetY =
          boss.y +
          boss.poseOffsetY * 0.55 +
          (slot.dy + poseDy) * this.bossScale +
          Math.sin(this.time * 2.4 + slot.bobPhase) * 11;
        hand.x += (targetX - hand.x) * Math.min(1, dt * 8);
        hand.y += (targetY - hand.y) * Math.min(1, dt * 8);
        const targetRot = slot.idleRot + poseRot + Math.sin(this.time * 2.1 + slot.bobPhase) * 0.14;
        hand.rotation = lerpAngle(hand.rotation, targetRot, Math.min(1, dt * 7));
        hand.materializeProgress = Math.min(1, hand.materializeProgress + dt * 3.4);
      } else if (hand.state === 'AIMING') {
        hand.stateTimer += dt;

        const aimX = boss.x + 58 * this.bossScale;
        hand.x += (aimX - hand.x) * Math.min(1, dt * 9);

        if (hand.stateTimer < 0.4) {
          const desiredY =
            this.staggeredPendingCount === 0 &&
            this.rocketHands.filter((h) => h.state === 'AIMING' || h.state === 'ROCKET_FLYING').length === 1
              ? Math.max(76, Math.min(PLAY_FLOOR_Y - 70, player.y))
              : hand.aimLockedY;
          hand.y += (desiredY - hand.y) * Math.min(1, dt * 8.5);
          hand.aimLockedY = hand.y;
        } else {
          hand.aimLocked = true;
          hand.y += (hand.aimLockedY - hand.y) * Math.min(1, dt * 16);
        }

        // Aim nose toward the player's position; freeze heading once aimLocked so straight-line rockets telegraph cleanly!
        if (!hand.aimLocked || hand.guided) {
          const toPlayerAngle = Math.atan2(player.y - hand.y, player.x - hand.x);
          let aimRot = ((toPlayerAngle - Math.PI + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          aimRot = Math.max(-0.82, Math.min(0.82, aimRot));
          hand.rotation = lerpAngle(hand.rotation, aimRot, Math.min(1, dt * 14));
        }

        if (Math.random() < 0.45) {
          const cuffX = hand.x + Math.cos(hand.rotation) * 34 * hand.scale;
          const cuffY = hand.y + Math.sin(hand.rotation) * 34 * hand.scale;
          cb.spawnParticle({
            x: cuffX + (Math.random() - 0.5) * 10,
            y: cuffY + (Math.random() - 0.5) * 14,
            vx: Math.cos(hand.rotation) * (60 + Math.random() * 80),
            vy: Math.sin(hand.rotation) * (60 + Math.random() * 80) + (Math.random() - 0.5) * 60,
            size: 4 + Math.random() * 4,
            life: 0.2 + Math.random() * 0.12,
            color: hand.guided
              ? Math.random() < 0.5 ? '#2ff5e1' : '#ff5978'
              : Math.random() < 0.5 ? '#ffaa2b' : '#fff399',
            shape: 'spark',
            outline: true,
          });
        }

        if (hand.stateTimer >= hand.aimDuration) {
          hand.state = 'ROCKET_FLYING';
          hand.stateTimer = 0;
          const launchAngle = Math.PI + hand.rotation;
          const initialSpeed = hand.guided ? 245 : 290;
          hand.vx = Math.cos(launchAngle) * initialSpeed;
          hand.vy = Math.sin(launchAngle) * initialSpeed;
          hand.smokeAccum = 0;
          cb.onRocketLaunch(hand.guided);
          cb.addShake(3);
          const cuffX = hand.x + Math.cos(hand.rotation) * 34 * hand.scale;
          const cuffY = hand.y + Math.sin(hand.rotation) * 34 * hand.scale;
          cb.spawnHitSparks(cuffX, cuffY, hand.guided ? '#2ff5e1' : '#ffbe3d', 8);
        }
      } else if (hand.state === 'ROCKET_FLYING') {
        hand.stateTimer += dt;

        // Straight-line aimed rockets hold their exact locked trajectory; guided rockets curve toward the player!
        const maxSpeed = hand.guided
          ? this.phaseState === 'PHASE_2' ? 535 : 490
          : 580;
        const accel = hand.guided ? 460 : 540;
        const curSpeed = Math.min(maxSpeed, Math.hypot(hand.vx, hand.vy) + accel * dt);
        let heading = Math.atan2(hand.vy, hand.vx);

        const canHome = hand.guided && hand.x > player.x + 48 && hand.stateTimer < 2.25;
        if (canHome) {
          const desired = Math.atan2(player.y - hand.y, player.x - hand.x);
          let diff = ((desired - heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          if (diff < -Math.PI) diff += Math.PI * 2;
          const turnRate = this.phaseState === 'PHASE_2' ? 2.15 : 1.85;
          const maxStep = turnRate * dt;
          heading += Math.max(-maxStep, Math.min(maxStep, diff));

          // Keep heading generally leftward so missiles never loop backward indefinitely
          let relLeft = ((heading - Math.PI + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          relLeft = Math.max(-1.05, Math.min(1.05, relLeft));
          heading = Math.PI + relLeft;
        }

        hand.vx = Math.cos(heading) * curSpeed;
        hand.vy = Math.sin(heading) * curSpeed;
        hand.x += hand.vx * dt;
        hand.y += hand.vy * dt;
        hand.rotation = ((heading - Math.PI + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

        hand.smokeAccum += dt;
        if (hand.smokeAccum >= 0.032) {
          hand.smokeAccum = 0;
          const backX = Math.cos(hand.rotation);
          const backY = Math.sin(hand.rotation);
          cb.spawnParticle({
            x: hand.x + backX * 42 * hand.scale,
            y: hand.y + backY * 42 * hand.scale + (Math.random() - 0.5) * 8,
            vx: backX * (65 + Math.random() * 45),
            vy: backY * (65 + Math.random() * 45) + (Math.random() - 0.5) * 30,
            size: 9 + Math.random() * 6,
            life: 0.34 + Math.random() * 0.16,
            color: 'rgba(255, 245, 224, 0.85)',
            shape: 'smoke',
            outline: true,
          });
        }

        // Rotated local-space OBB vs player circle collision for accurate angled missile hits
        const relX = player.x - hand.x;
        const relY = player.y - hand.y;
        const cosR = Math.cos(-hand.rotation);
        const sinR = Math.sin(-hand.rotation);
        const localX = relX * cosR - relY * sinR;
        const localY = relX * sinR + relY * cosR;
        const closestX = Math.max(-hand.hitboxHalfW, Math.min(localX, hand.hitboxHalfW));
        const closestY = Math.max(-hand.hitboxHalfH, Math.min(localY, hand.hitboxHalfH));
        const dx = localX - closestX;
        const dy = localY - closestY;
        if (dx * dx + dy * dy <= player.radius * player.radius) {
          if (player.invulnTimer <= 0 && player.superActiveTimer <= 0) {
            // Detonate/deflect the rocket hand on impact so it never clips through or double-hits!
            const hitX = hand.x;
            const hitY = hand.y;
            hand.state = 'RESPAWNING';
            hand.stateTimer = hand.respawnDuration;
            hand.vx = 0;
            hand.vy = 0;
            cb.spawnExplosion(hitX, hitY, '#ffaa33', 14);
            cb.onRocketHitPlayer();
            continue;
          }
        }

        if (
          hand.x < -110 ||
          hand.x > VIRTUAL_WIDTH + 140 ||
          hand.y < -110 ||
          hand.y > VIRTUAL_HEIGHT + 110
        ) {
          hand.state = 'RESPAWNING';
          hand.stateTimer = hand.respawnDuration;
          hand.vx = 0;
          hand.vy = 0;
        }
      } else if (hand.state === 'RESPAWNING') {
        hand.stateTimer -= dt;
        if (hand.stateTimer <= 0) {
          const slot = ROCKET_HAND_SLOTS[hand.slotIndex];
          hand.state = 'IDLE_FLOAT';
          hand.x = boss.x + slot.dx * this.bossScale;
          hand.y = boss.y + slot.dy * this.bossScale;
          hand.rotation = slot.idleRot;
          hand.hp = hand.maxHp;
          hand.hitFlashTimer = 0;
          hand.materializeProgress = 0.05;
          cb.spawnExplosion(hand.x, hand.y, '#ffe58f', 8);
        }
      }
    }
  }

  public tryDamageRocketHandAt(
    cx: number,
    cy: number,
    cr: number,
    damage: number,
    cb: PharaohBehaviorCallbacks
  ): boolean {
    for (const hand of this.rocketHands) {
      if (hand.state !== 'ROCKET_FLYING') continue;
      const hw = hand.hitboxHalfW + 12;
      const hh = hand.hitboxHalfH + 11;
      const relX = cx - hand.x;
      const relY = cy - hand.y;
      const cosR = Math.cos(-hand.rotation);
      const sinR = Math.sin(-hand.rotation);
      const localX = relX * cosR - relY * sinR;
      const localY = relX * sinR + relY * cosR;
      const closestX = Math.max(-hw, Math.min(localX, hw));
      const closestY = Math.max(-hh, Math.min(localY, hh));
      const dx = localX - closestX;
      const dy = localY - closestY;
      if (dx * dx + dy * dy <= cr * cr) {
        this.applyDamageToHand(hand, damage, cx, cy, cb);
        return true;
      }
    }
    return false;
  }

  public applySuperBeamToRocketHands(
    playerX: number,
    playerY: number,
    beamHalfH: number,
    damage: number,
    cb: PharaohBehaviorCallbacks
  ): void {
    for (const hand of this.rocketHands) {
      if (hand.state !== 'ROCKET_FLYING') continue;
      if (hand.x + hand.hitboxHalfW < playerX) continue;
      if (Math.abs(hand.y - playerY) <= beamHalfH + hand.hitboxHalfH + 8) {
        this.applyDamageToHand(hand, damage, hand.x, hand.y, cb);
      }
    }
  }

  private applyDamageToHand(
    hand: RocketHandEntity,
    damage: number,
    hitX: number,
    hitY: number,
    cb: PharaohBehaviorCallbacks
  ): void {
    hand.hp -= damage;
    hand.hitFlashTimer = 0.075;
    cb.spawnHitSparks(hitX, hitY, '#ffe55c', 5);
    cb.onRocketDamaged();

    if (hand.hp <= 0) {
      const explodeX = hand.x;
      const explodeY = hand.y;
      hand.state = 'RESPAWNING';
      hand.stateTimer = hand.respawnDuration;
      hand.vx = 0;
      hand.vy = 0;

      const bonusDamage = 90;
      const superBonus = 38;
      cb.spawnExplosion(explodeX, explodeY, '#ffaa33', 18);
      cb.spawnFloatingText(explodeX, explodeY - 14, `+${bonusDamage} BOOM!`, '#ffe55c', 1.1);
      cb.addShake(5);
      cb.onRocketDestroyed(bonusDamage, superBonus, explodeX, explodeY);
    }
  }

  private syncIdleHandsImmediate(boss: BossState): void {
    for (const hand of this.rocketHands) {
      const slot = ROCKET_HAND_SLOTS[hand.slotIndex];
      hand.state = 'IDLE_FLOAT';
      hand.x = boss.x + slot.dx * this.bossScale;
      hand.y = boss.y + slot.dy * this.bossScale;
      hand.rotation = slot.idleRot;
      hand.scale = this.bossScale;
      hand.materializeProgress = 1;
      hand.hitboxHalfW = 28 * this.bossScale;
      hand.hitboxHalfH = 12 * this.bossScale;
    }
  }

  private updateIdleHandsPositions(dt: number, boss: BossState): void {
    const isRoar = this.phaseState === 'PHASE2_ABSORB' || boss.pose === 'roar';
    for (const hand of this.rocketHands) {
      const slot = ROCKET_HAND_SLOTS[hand.slotIndex];
      hand.scale = this.bossScale;
      const flareX = isRoar ? 28 : 0;
      const flareY = isRoar ? (hand.slotIndex === 0 ? -24 : 18) : 0;
      const targetX = boss.x + (slot.dx + flareX) * this.bossScale;
      const targetY =
        boss.y +
        (slot.dy + flareY) * this.bossScale +
        Math.sin(this.time * 2.4 + slot.bobPhase) * 10;
      hand.x += (targetX - hand.x) * Math.min(1, dt * 10);
      hand.y += (targetY - hand.y) * Math.min(1, dt * 10);
      const flareRot = isRoar ? (hand.slotIndex === 0 ? -0.34 : 0.28) : 0;
      hand.rotation = slot.idleRot + flareRot + Math.sin(this.time * 2.1 + slot.bobPhase) * 0.14;
    }
  }

  private resolveSpritePose(boss: BossState): PharaohSpritePose {
    if (boss.defeated || this.phaseState === 'PHASE2_ABSORB' || boss.pose === 'roar') {
      return 'roar';
    }
    if (boss.pose === 'beam_charge' || boss.pose === 'beam_fire') {
      return 'beam';
    }
    if (boss.pose === 'volley_strike') {
      return 'volley';
    }
    if (
      boss.pose === 'summon_pillar' ||
      boss.pose === 'summon_blade' ||
      boss.pose === 'rocket_command'
    ) {
      return 'summon';
    }
    return 'idle';
  }

  public getRenderState(boss: BossState): PharaohRenderState {
    let absorbSubPhase: PharaohRenderState['absorbSubPhase'] = 'phase1';
    let absorbProgress = 0;
    if (this.phaseState === 'PHASE_2') {
      absorbSubPhase = 'phase2';
      absorbProgress = 1;
    } else if (this.phaseState === 'PHASE2_ABSORB') {
      absorbProgress = clamp01(this.absorbTimer / Math.max(0.001, this.absorbTotalDuration));
      if (this.absorbTimer < this.absorbPrepEnd) {
        absorbSubPhase = 'arrival';
      } else if (this.absorbTimer < this.absorbSiphonEnd) {
        absorbSubPhase = 'absorption';
      } else {
        absorbSubPhase = 'growth';
      }
    }

    const spritePose = this.resolveSpritePose(boss);
    const poseIntensity =
      spritePose === 'idle'
        ? boss.pose === 'volley_windup'
          ? 0.6
          : 0
        : boss.poseDuration > 0
          ? clamp01(boss.poseTimer / Math.min(0.35, boss.poseDuration))
          : 1;

    return {
      phaseState: this.phaseState,
      absorbProgress,
      absorbSubPhase,
      absorptionBeamIntensity: this.absorptionBeamIntensity,
      bgSunScale: this.bgSunScale,
      bgSunRaysAlpha: this.bgSunRaysAlpha,
      bgEclipseRingAlpha: this.bgEclipseRingAlpha,
      skyDuskFactor: this.skyDuskFactor,
      bossScale: this.bossScale,
      personalSunScale: this.personalSunScale,
      personalSunOffsetX: this.personalSunOffsetX,
      personalSunOffsetY: this.personalSunOffsetY,
      personalSunWorldX: this.personalSunWorldX,
      personalSunWorldY: this.personalSunWorldY,
      personalSunPulse: this.personalSunPulse,
      personalSunRotation: this.personalSunRotation,
      sunFiringBeam: this.sunBeamLockTimer > 0,
      genieTailPhase: this.time,
      shockwaveProgress: this.shockwaveProgress,
      spritePose,
      poseIntensity,
      rocketHands: this.rocketHands,
    };
  }
}
