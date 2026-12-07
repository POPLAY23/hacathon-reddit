import {
  BossState,
  KitsuneAnimState,
  KitsuneLaserOrb,
  KitsunePhaseState,
  KitsuneRenderState,
  KitsuneTailTip,
  KitsuneTrackingMoon,
  Particle,
  PlayerState,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
} from '../types';

export const KITSUNE_MOON_X = 298;
export const KITSUNE_MOON_Y = 104;
export const KITSUNE_PHASE1_SCALE = 0.95;
export const KITSUNE_PHASE2_SCALE = 1.09;
export const KITSUNE_ENDLESS_PHASE2_DAMAGE = 5000;

const PLAY_FLOOR_Y = VIRTUAL_HEIGHT - 44;

// Phase 2 Transition: brief 1.2s invulnerable spirit-flame burst while 3 orbs materialize
const TRANSITION_DURATION = 1.2;
const LANTERN_LINK_END = 0.4;
const LUNAR_SHIFT_END = 0.78;

// Tracking Small Moon constants
const MOON_CAST_DURATION = 0.5;
const MOON_LIFETIME = 5.0;
const MOON_DISSIPATE_DURATION = 0.32;
const MOON_SPEED_P1 = 145;
const MOON_TURN_RATE_P1 = 2.4;
const MOON_SPEED_P2 = 215;
const MOON_TURN_RATE_P2 = 4.2;

// Phase 2 Sequential Orb Laser constants
const ORB_TELEGRAPH_DUR = 0.35;
const ORB_FIRE_DUR = 0.30;
const ORB_INTER_GAP_DUR = 1.0; // 1.0s breathing gap between consecutive orb laser shots
const ORB_BEAM_WIDTH = 16; // Narrow high-precision 14-18px laser beam
const ORB_LASER_CYCLES = 2; // 2 full cycles: Orb 1 -> Orb 2 -> Orb 3 -> Orb 1 -> Orb 2 -> Orb 3

// Vertical arced offsets for the 3 Phase 2 floating spirit orbs in front of Kitsune
const LASER_ORB_OFFSETS: readonly { dx: number; dy: number }[] = [
  { dx: -158, dy: -124 }, // Orb 1 (Top)
  { dx: -190, dy: -14 },  // Orb 2 (Mid)
  { dx: -158, dy: 96 },   // Orb 3 (Bottom)
];

// Shootable glowing spirit-flame tail-tip anchors on Kitsune's 9 tails (Phase 2)
const TAIL_TIP_OFFSETS: readonly { dx: number; dy: number; phase: number }[] = [
  { dx: -18, dy: -164, phase: 0.0 },
  { dx: 76, dy: -118, phase: 2.1 },
  { dx: 122, dy: -22, phase: 4.2 },
];

export interface KitsuneParticleRequest {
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

export interface KitsuneBehaviorCallbacks {
  spawnParticle: (opts: KitsuneParticleRequest) => void;
  spawnExplosion: (x: number, y: number, color: string, count: number) => void;
  spawnHitSparks: (x: number, y: number, color: string, count: number) => void;
  spawnFloatingText: (x: number, y: number, text: string, color: string, scale?: number) => void;
  addShake: (amount: number) => void;
  setFlashAlpha: (alpha: number) => void;
  onHowlStart: () => void;
  onTransformBurst: () => void;
  onPhase2Complete: () => void;
  onTailTipDamaged: () => void;
  onTailTipDestroyed: (bonusDamage: number, superCharge: number, x: number, y: number) => void;
  onBiteTelegraph: () => void;
  onBiteSnap: () => void;
  onTailRayCharge: () => void;
  onTailRayFire: () => void;
  onMoonLaunch: () => void;
  onOrbCharge: () => void;
  onOrbLaser: () => void;
  onDamagePlayer: () => void;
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

function wrapAngleDiff(diff: number): number {
  let d = ((diff + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class KitsuneBehavior {
  private state: KitsunePhaseState = 'PHASE_1';
  private transitionTime = 0;
  private time = 0;

  private bossScale = KITSUNE_PHASE1_SCALE;
  private howlTilt = 0;
  private lanternGlow = 0;
  private lanternAlpha = 1;
  private lanternScale = 1;
  private lanternAbsorbIntensity = 0;
  private lanternSway = 0;
  private lanternWorldX = 640;
  private lanternWorldY = 270;
  private lanternBeamIntensity = 0;
  private moonScale = 1.0;
  private moonGoldFactor = 0.0;
  private plumSkyFactor = 0.0;
  private petalStormIntensity = 0.0;
  private useSpiritForm = false;
  private shockwaveProgress = 0.0;

  private transformBurstPlayed = false;
  private streamParticleAccum = 0;
  private tailFlameAccum = 0;

  private tailTips: KitsuneTailTip[] = [];

  // Proximity Wolf Bite state
  private bitePhase: 'idle' | 'telegraph' | 'snap' | 'recover' = 'idle';
  private biteTimer = 0;
  private biteCooldown = 0.8;
  private biteLungeX = 0;
  private biteDealtHit = false;
  private biteJawX = 640;
  private biteJawY = 230;

  // Legacy Tail Energy Ray fields kept inactive (replaced in Phase 2 by Sequential Orb Laser)
  private tailRayPhase: 'idle' | 'telegraph' | 'active' = 'idle';
  private tailRayOriginX = 760;
  private tailRayOriginY = 180;
  private tailRayAngle = Math.PI;
  private tailRayWidth = 16;

  // Attack A: Tracking Small Moon (Phase 1 & Phase 2)
  private moonCastActive = false;
  private moonCastTimer = 0;
  private moonCastCooldown = 2.4;
  private trackingMoons: KitsuneTrackingMoon[] = [];

  // Attack B: Sequential Orb Laser (Phase 2 ONLY)
  private orbsVisible = false;
  private laserOrbs: KitsuneLaserOrb[] = [];
  private orbAttackActive = false;
  private orbAttackCooldown = 1.6;
  private orbSequenceStep = 0; // 0 .. (3 * ORB_LASER_CYCLES - 1)
  private orbStepPhase: 'telegraph' | 'firing' | 'gap' = 'telegraph';
  private orbStepTimer = 0;
  private eyeFlashIntensity = 0;

  constructor() {
    this.tailTips = this.createTailTips();
    this.trackingMoons = this.createTrackingMoonsPool();
    this.laserOrbs = this.createLaserOrbs();
  }

  private createTailTips(): KitsuneTailTip[] {
    return TAIL_TIP_OFFSETS.map((off, idx) => ({
      id: idx,
      active: false,
      x: 780 + off.dx,
      y: VIRTUAL_HEIGHT * 0.54 + off.dy,
      offsetX: off.dx,
      offsetY: off.dy,
      radius: 22,
      hp: 80,
      maxHp: 80,
      hitFlashTimer: 0,
      respawnTimer: 0,
      pulsePhase: off.phase,
    }));
  }

  private createTrackingMoonsPool(): KitsuneTrackingMoon[] {
    return Array.from({ length: 3 }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: -MOON_SPEED_P1,
      vy: 0,
      radius: 22,
      lifetime: 0,
      maxLifetime: MOON_LIFETIME,
      dissipateTimer: 0,
      phase2: false,
      rotation: 0,
    }));
  }

  private createLaserOrbs(): KitsuneLaserOrb[] {
    return LASER_ORB_OFFSETS.map((off, idx) => ({
      id: idx,
      x: 785 + off.dx,
      y: VIRTUAL_HEIGHT * 0.57 + off.dy,
      baseOffsetX: off.dx,
      baseOffsetY: off.dy,
      materializeProgress: 0,
      state: 'idle',
      stateProgress: 0,
      beamAngle: Math.PI,
      beamWidth: ORB_BEAM_WIDTH,
      recoilX: 0,
      pulseScale: 1,
    }));
  }

  public resetForPreview(boss: BossState): void {
    this.resetForStageStart(boss);
  }

  public resetForStageStart(boss: BossState): void {
    this.state = 'PHASE_1';
    this.transitionTime = 0;
    this.time = 0;
    this.bossScale = KITSUNE_PHASE1_SCALE;
    this.howlTilt = 0;
    this.lanternGlow = 0;
    this.lanternAlpha = 1;
    this.lanternScale = 1;
    this.lanternAbsorbIntensity = 0;
    this.lanternSway = 0;
    this.lanternBeamIntensity = 0;
    this.moonScale = 1.0;
    this.moonGoldFactor = 0.0;
    this.plumSkyFactor = 0.0;
    this.petalStormIntensity = 0.0;
    this.useSpiritForm = false;
    this.shockwaveProgress = 0.0;
    this.transformBurstPlayed = false;
    this.streamParticleAccum = 0;
    this.tailFlameAccum = 0;
    this.tailTips = this.createTailTips();
    this.bitePhase = 'idle';
    this.biteTimer = 0;
    this.biteCooldown = 1.0;
    this.biteLungeX = 0;
    this.biteDealtHit = false;
    this.tailRayPhase = 'idle';
    this.tailRayAngle = Math.PI;

    // Reset Tracking Small Moon & Phase 2 Sequential Orb Laser cleanly
    this.moonCastActive = false;
    this.moonCastTimer = 0;
    this.moonCastCooldown = 2.4;
    this.trackingMoons = this.createTrackingMoonsPool();

    this.orbsVisible = false;
    this.laserOrbs = this.createLaserOrbs();
    this.orbAttackActive = false;
    this.orbAttackCooldown = 1.5;
    this.orbSequenceStep = 0;
    this.orbStepPhase = 'telegraph';
    this.orbStepTimer = 0;
    this.eyeFlashIntensity = 0;

    // Grounded calmly on the shrine pedestal on the right
    boss.x = 785;
    boss.baseY = VIRTUAL_HEIGHT * 0.57;
    boss.y = boss.baseY;
    this.syncLanternAndTails(boss);
  }

  public clearActiveAttacks(): void {
    this.moonCastActive = false;
    this.moonCastTimer = 0;
    for (const moon of this.trackingMoons) {
      moon.active = false;
      moon.lifetime = 0;
      moon.dissipateTimer = 0;
    }
    this.orbAttackActive = false;
    this.orbStepTimer = 0;
    for (const orb of this.laserOrbs) {
      orb.state = 'idle';
      orb.stateProgress = 0;
      orb.recoilX = 0;
      orb.pulseScale = 1;
    }
    this.bitePhase = 'idle';
    this.biteLungeX = 0;
    this.tailRayPhase = 'idle';
    this.eyeFlashIntensity = 0;
  }

  public isPhase1(): boolean {
    return this.state === 'PHASE_1';
  }

  public isTransitioning(): boolean {
    return this.state === 'TRANSITIONING';
  }

  public isPhase2(): boolean {
    return this.state === 'PHASE_2';
  }

  public getBossScale(): number {
    return this.bossScale;
  }

  public triggerLunarTransition(boss: BossState, cb: KitsuneBehaviorCallbacks): boolean {
    if (this.state !== 'PHASE_1') return false;
    this.state = 'TRANSITIONING';
    this.transitionTime = 0;
    this.transformBurstPlayed = false;
    this.howlTilt = 0;
    this.lanternBeamIntensity = 0;
    this.shockwaveProgress = 0;
    this.clearActiveAttacks();

    // Show the 3 spirit orbs so they materialize cleanly during the 1.2s Phase 2 transition
    this.orbsVisible = true;
    for (const orb of this.laserOrbs) {
      orb.materializeProgress = 0;
      orb.state = 'idle';
    }

    boss.y = boss.baseY;
    cb.addShake(7);
    cb.onHowlStart();
    return true;
  }

  public updatePreview(dt: number, boss: BossState): void {
    this.time += dt;
    boss.x = 785;
    boss.baseY = VIRTUAL_HEIGHT * 0.57;
    boss.y = boss.baseY;
    this.lanternSway = Math.sin(this.time * 2.4) * 0.09;
    this.syncLanternAndTails(boss);
  }

  public update(dt: number, boss: BossState, player: PlayerState, cb: KitsuneBehaviorCallbacks): void {
    this.time += dt;
    boss.x = 785;
    boss.baseY = VIRTUAL_HEIGHT * 0.57;
    boss.y = boss.baseY;
    this.lanternSway =
      Math.sin(this.time * (this.state === 'PHASE_2' ? 3.8 : 2.4)) *
      (this.state === 'PHASE_2' ? 0.14 : 0.08);
    this.eyeFlashIntensity = Math.max(0, this.eyeFlashIntensity - dt * 3.5);

    this.syncLanternAndTails(boss);

    if (this.state === 'TRANSITIONING') {
      this.updateTransition(dt, boss, cb);
      return;
    }

    if (boss.defeated) {
      this.clearActiveAttacks();
      return;
    }

    // Always update active Tracking Small Moons even while Kitsune returns to IDLE or starts another move
    this.updateTrackingMoons(dt, player, cb);

    // Proximity Wolf Bite (only when not locked in MOON_CAST or ORB_LASER_STANCE)
    if (!this.moonCastActive && !this.orbAttackActive) {
      this.updateBiteAttack(dt, boss, player, cb);
    }

    // Attack A: Tracking Small Moon caster (Phase 1 & Phase 2)
    this.updateMoonCast(dt, boss, player, cb);

    // Attack B: Sequential Orb Laser (STRICTLY PHASE 2 ONLY!)
    if (this.state === 'PHASE_2') {
      this.updateSequentialOrbLaser(dt, boss, player, cb);

      // Decay residual shockwave if any
      if (this.shockwaveProgress > 0 && this.shockwaveProgress < 1) {
        this.shockwaveProgress = Math.min(1, this.shockwaveProgress + dt * 2.4);
        if (this.shockwaveProgress >= 1) this.shockwaveProgress = 0;
      }

      // Emit ambient flat-shaded spirit embers from tail tips
      this.tailFlameAccum += dt;
      if (this.tailFlameAccum >= 0.11) {
        this.tailFlameAccum = 0;
        const activeTips = this.tailTips.filter((t) => t.active);
        if (activeTips.length > 0) {
          const tip = activeTips[Math.floor(Math.random() * activeTips.length)];
          cb.spawnParticle({
            x: tip.x + (Math.random() - 0.5) * 16,
            y: tip.y + (Math.random() - 0.5) * 16,
            vx: -26 - Math.random() * 40,
            vy: -36 - Math.random() * 44,
            size: 4 + Math.random() * 3.5,
            life: 0.42 + Math.random() * 0.25,
            color: Math.random() < 0.55 ? '#ff5cd6' : '#ffe680',
            shape: 'spark',
            outline: true,
          });
        }
      }

      // Update shootable tail-tip targets
      for (const tip of this.tailTips) {
        tip.hitFlashTimer = Math.max(0, tip.hitFlashTimer - dt);
        tip.pulsePhase += dt * 6;
        if (!tip.active) {
          tip.respawnTimer -= dt;
          if (tip.respawnTimer <= 0) {
            tip.active = true;
            tip.hp = tip.maxHp;
            tip.hitFlashTimer = 0;
            cb.spawnExplosion(tip.x, tip.y, '#ff8ae2', 8);
          }
        }
      }
    }
  }

  /**
   * Brief invulnerable 1.2s Phase 2 Transition:
   * Kitsune flares with flat-shaded spirit flames, shakes the screen, plays phase 2 burst SFX,
   * shifts into its 9-tailed spirit form, and materializes all 3 floating laser orbs into position!
   */
  private updateTransition(dt: number, boss: BossState, cb: KitsuneBehaviorCallbacks): void {
    this.transitionTime += dt;
    const t = this.transitionTime;
    const progress = clamp01(t / TRANSITION_DURATION);

    // Fire the Phase 2 Burst SFX + shockwave right as the spirit flames ignite!
    if (!this.transformBurstPlayed && t >= 0.18) {
      this.transformBurstPlayed = true;
      cb.onTransformBurst();
      cb.addShake(9);
      cb.setFlashAlpha(0.35);
      cb.spawnExplosion(boss.x - 40, boss.y - 30, '#ff66d9', 22);
    }

    if (t < LANTERN_LINK_END) {
      const p = clamp01(t / LANTERN_LINK_END);
      this.howlTilt = easeInOutCubic(p);
      this.lanternGlow = easeInOutCubic(p);
      this.lanternAlpha = 1;
      this.lanternScale = 1 + p * 0.2;
      this.lanternAbsorbIntensity = p;
      this.lanternBeamIntensity = p;
      this.moonScale = lerp(1.0, 1.2, p);
      this.moonGoldFactor = p * 0.4;
      this.plumSkyFactor = p * 0.4;
      this.petalStormIntensity = p * 0.4;
      this.useSpiritForm = false;
      this.bossScale = KITSUNE_PHASE1_SCALE;
    } else if (t < LUNAR_SHIFT_END) {
      const p = clamp01((t - LANTERN_LINK_END) / (LUNAR_SHIFT_END - LANTERN_LINK_END));
      const eased = easeInOutCubic(p);
      this.howlTilt = 1 - eased * 0.4;
      this.lanternGlow = 1;
      this.lanternAlpha = Math.max(0, 1 - eased * 1.4);
      this.lanternScale = Math.max(0.05, 1.2 - eased * 1.15);
      this.lanternAbsorbIntensity = 1 - eased;
      this.lanternBeamIntensity = 1 - eased * 0.6;
      this.moonScale = lerp(1.2, 1.48, eased);
      this.moonGoldFactor = lerp(0.4, 1.0, eased);
      this.plumSkyFactor = lerp(0.4, 1.0, eased);
      this.petalStormIntensity = lerp(0.4, 0.9, eased);
      this.useSpiritForm = p >= 0.45;
      this.bossScale = lerp(KITSUNE_PHASE1_SCALE, KITSUNE_PHASE2_SCALE, easeOutBack(p));
      this.shockwaveProgress = p;
    } else if (t < TRANSITION_DURATION) {
      const p = clamp01((t - LUNAR_SHIFT_END) / (TRANSITION_DURATION - LUNAR_SHIFT_END));
      this.howlTilt = (1 - p) * 0.6;
      this.lanternGlow = 0;
      this.lanternAlpha = 0;
      this.lanternScale = 0;
      this.lanternAbsorbIntensity = 0;
      this.lanternBeamIntensity = 0;
      this.moonScale = 1.48;
      this.moonGoldFactor = 1.0;
      this.plumSkyFactor = 1.0;
      this.petalStormIntensity = 1.0;
      this.useSpiritForm = true;
      this.bossScale = KITSUNE_PHASE2_SCALE;
      this.shockwaveProgress = clamp01(p * 1.1);
    }

    // Smoothly materialize the 3 floating laser orbs staggered during the 1.2s transition!
    this.orbsVisible = true;
    for (let i = 0; i < this.laserOrbs.length; i++) {
      const orb = this.laserOrbs[i];
      const startP = 0.25 + i * 0.16;
      orb.materializeProgress = easeOutBack(clamp01((progress - startP) / 0.35));
      orb.state = 'idle';
      orb.pulseScale = 1;
      orb.recoilX = 0;
    }

    // Flat-shaded spirit flame bursts erupting during the 1.2s invulnerable transition
    this.streamParticleAccum += dt;
    if (this.streamParticleAccum >= 0.045) {
      this.streamParticleAccum = 0;
      const ang = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 140;
      cb.spawnParticle({
        x: boss.x - 20 + (Math.random() - 0.5) * 90,
        y: boss.y - 20 + (Math.random() - 0.5) * 140,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        size: 6 + Math.random() * 5,
        life: 0.35,
        color: Math.random() < 0.5 ? '#ff5cd6' : '#fff275',
        shape: 'star',
        outline: true,
      });
    }

    if (t >= TRANSITION_DURATION) {
      this.state = 'PHASE_2';
      this.howlTilt = 0;
      this.lanternGlow = 0;
      this.lanternAlpha = 0;
      this.lanternScale = 0;
      this.lanternAbsorbIntensity = 0;
      this.lanternBeamIntensity = 0;
      this.moonScale = 1.48;
      this.moonGoldFactor = 1.0;
      this.plumSkyFactor = 1.0;
      this.petalStormIntensity = 1.0;
      this.useSpiritForm = true;
      this.bossScale = KITSUNE_PHASE2_SCALE;
      this.shockwaveProgress = 0;
      boss.enraged = true;

      for (const orb of this.laserOrbs) {
        orb.materializeProgress = 1;
        orb.state = 'idle';
      }
      for (const tip of this.tailTips) {
        tip.active = true;
        tip.hp = tip.maxHp;
        tip.hitFlashTimer = 0;
        tip.respawnTimer = 0;
      }

      // Start Phase 2 with a crisp Sequential Orb Laser showcase right away!
      this.orbAttackCooldown = 1.1;
      this.moonCastCooldown = 3.2;
      cb.onPhase2Complete();
    }
  }

  /**
   * Attack A: Tracking Small Moon (Phase 1 & Phase 2).
   * Enters MOON_CAST (0.5s wind-up), curls tails & raises paws, snaps an ink ring inward,
   * and launches a smooth tracking small moon that steers toward the player for exactly 5.0s!
   */
  private updateMoonCast(
    dt: number,
    boss: BossState,
    player: PlayerState,
    cb: KitsuneBehaviorCallbacks
  ): void {
    if (this.moonCastActive) {
      this.moonCastTimer += dt;
      if (this.moonCastTimer >= MOON_CAST_DURATION) {
        this.moonCastActive = false;
        this.moonCastTimer = 0;
        this.spawnTrackingMoon(boss, player);
        cb.onMoonLaunch();
        cb.addShake(4);
        this.moonCastCooldown = this.state === 'PHASE_2' ? 5.8 : 6.4;
      }
      return;
    }

    // Do not start MOON_CAST while firing the Sequential Orb Laser or mid-bite
    if (this.orbAttackActive || this.bitePhase !== 'idle') return;

    this.moonCastCooldown -= dt;
    if (this.moonCastCooldown <= 0) {
      const hasFreeSlot = this.trackingMoons.some((m) => !m.active);
      if (hasFreeSlot) {
        this.moonCastActive = true;
        this.moonCastTimer = 0;
      } else {
        this.moonCastCooldown = 1.2;
      }
    }
  }

  private spawnTrackingMoon(boss: BossState, player: PlayerState): void {
    const slot = this.trackingMoons.find((m) => !m.active);
    if (!slot) return;

    const isP2 = this.state === 'PHASE_2';
    const spawnX = boss.x - 128 * this.bossScale;
    const spawnY = boss.y - 36 * this.bossScale;
    const initAngle = Math.atan2(player.y - spawnY, player.x - spawnX);
    const speed = isP2 ? MOON_SPEED_P2 : MOON_SPEED_P1;

    slot.active = true;
    slot.x = spawnX;
    slot.y = spawnY;
    slot.vx = Math.cos(initAngle) * speed;
    slot.vy = Math.sin(initAngle) * speed;
    slot.radius = 22;
    slot.lifetime = MOON_LIFETIME; // Exact 5.0 seconds of active player tracking
    slot.maxLifetime = MOON_LIFETIME;
    slot.dissipateTimer = MOON_DISSIPATE_DURATION;
    slot.phase2 = isP2;
    slot.rotation = 0;
  }

  private updateTrackingMoons(
    dt: number,
    player: PlayerState,
    cb: KitsuneBehaviorCallbacks
  ): void {
    for (const moon of this.trackingMoons) {
      if (!moon.active) continue;

      moon.rotation += dt * (moon.phase2 ? 2.4 : 1.5);

      if (moon.lifetime > 0) {
        moon.lifetime = Math.max(0, moon.lifetime - dt);

        // Steer smoothly toward the player's current (x, y) position
        const speed = moon.phase2 ? MOON_SPEED_P2 : MOON_SPEED_P1;
        const turnRate = moon.phase2 ? MOON_TURN_RATE_P2 : MOON_TURN_RATE_P1;
        const curHeading = Math.atan2(moon.vy, moon.vx);
        const desiredHeading = Math.atan2(player.y - moon.y, player.x - moon.x);
        const diff = wrapAngleDiff(desiredHeading - curHeading);
        const maxTurn = turnRate * dt;
        const nextHeading = curHeading + Math.max(-maxTurn, Math.min(maxTurn, diff));

        moon.vx = Math.cos(nextHeading) * speed;
        moon.vy = Math.sin(nextHeading) * speed;
        moon.x += moon.vx * dt;
        moon.y += moon.vy * dt;

        // Keep cleanly inside the visible playfield
        moon.x = Math.max(24, Math.min(VIRTUAL_WIDTH - 24, moon.x));
        moon.y = Math.max(36, Math.min(PLAY_FLOOR_Y - 26, moon.y));

        // Circle vs circle hitbox check against player
        const dist = Math.hypot(player.x - moon.x, player.y - moon.y);
        if (dist <= moon.radius * 0.85 + player.radius) {
          cb.onDamagePlayer();
          cb.spawnHitSparks(moon.x, moon.y, moon.phase2 ? '#ffe875' : '#8f98aa', 10);
          // Dissipate immediately after hitting so a single moon never hits twice
          moon.lifetime = 0;
          moon.dissipateTimer = 0.16;
        }
      } else {
        // Clean shrink-out dissipation once 5.0s tracking finishes
        moon.dissipateTimer -= dt;
        moon.x += moon.vx * dt * 0.35;
        moon.y += moon.vy * dt * 0.35;
        if (moon.dissipateTimer <= 0) {
          moon.active = false;
          cb.spawnHitSparks(moon.x, moon.y, moon.phase2 ? '#ffe875' : '#8f98aa', 6);
        }
      }
    }
  }

  /**
   * Attack B: Sequential Orb Laser (STRICTLY PHASE 2 ONLY!).
   * Maintains 3 floating spirit orbs vertically/arced in front of Kitsune and fires strictly:
   * Orb 1 -> Orb 2 -> Orb 3 -> Orb 1 -> Orb 2 -> Orb 3
   * Each orb: 0.35s telegraph (enlarges + dashed targeting line) -> 0.30s narrow 16px beam!
   */
  private updateSequentialOrbLaser(
    dt: number,
    boss: BossState,
    player: PlayerState,
    cb: KitsuneBehaviorCallbacks
  ): void {
    // Decay per-orb recoil & smoothly float idle orbs
    for (const orb of this.laserOrbs) {
      orb.recoilX *= Math.max(0, 1 - dt * 14);
      if (orb.state === 'idle') {
        orb.pulseScale += (1 - orb.pulseScale) * Math.min(1, dt * 12);
      }
    }

    if (!this.orbAttackActive) {
      // Wait for MOON_CAST or bite to finish before starting ORB_LASER_STANCE
      if (this.moonCastActive || this.bitePhase !== 'idle') return;

      this.orbAttackCooldown -= dt;
      if (this.orbAttackCooldown <= 0) {
        this.orbAttackActive = true;
        this.orbSequenceStep = 0;
        this.startOrbTelegraph(0, player, cb);
      }
      return;
    }

    const totalShots = 3 * ORB_LASER_CYCLES; // 6 sequential shots = 2 full 1->2->3 cycles
    const activeIdx = this.orbSequenceStep % 3;
    const activeOrb = this.laserOrbs[activeIdx];
    this.orbStepTimer += dt;

    if (this.orbStepPhase === 'telegraph') {
      const p = clamp01(this.orbStepTimer / ORB_TELEGRAPH_DUR);
      activeOrb.state = 'telegraph';
      activeOrb.stateProgress = p;
      activeOrb.pulseScale = 1 + p * 0.34;
      this.eyeFlashIntensity = Math.max(this.eyeFlashIntensity, 0.45 + p * 0.45);

      if (this.orbStepTimer >= ORB_TELEGRAPH_DUR) {
        this.orbStepPhase = 'firing';
        this.orbStepTimer = 0;
        activeOrb.state = 'firing';
        activeOrb.stateProgress = 0;
        activeOrb.recoilX = 14;
        activeOrb.pulseScale = 1.25;
        this.eyeFlashIntensity = 1.0;
        cb.onOrbLaser();
        cb.addShake(4);
      }
    } else if (this.orbStepPhase === 'firing') {
      const p = clamp01(this.orbStepTimer / ORB_FIRE_DUR);
      activeOrb.state = 'firing';
      activeOrb.stateProgress = p;
      activeOrb.pulseScale = 1.22 - p * 0.18;

      // High-precision narrow laser beam hitbox matching the 16px visual beam width
      const dirX = Math.cos(activeOrb.beamAngle);
      const dirY = Math.sin(activeOrb.beamAngle);
      const px = player.x - activeOrb.x;
      const py = player.y - activeOrb.y;
      const along = px * dirX + py * dirY;
      if (along > 0 && along < 1150) {
        const perp = Math.abs(px * -dirY + py * dirX);
        if (perp <= activeOrb.beamWidth * 0.5 + player.radius * 0.72) {
          cb.onDamagePlayer();
        }
      }

      if (this.orbStepTimer >= ORB_FIRE_DUR) {
        activeOrb.state = 'idle';
        activeOrb.stateProgress = 0;
        this.orbSequenceStep += 1;

        if (this.orbSequenceStep >= totalShots) {
          // Completed full sequential cycle! Return cleanly to IDLE
          this.orbAttackActive = false;
          this.orbSequenceStep = 0;
          this.orbStepTimer = 0;
          this.orbAttackCooldown = 4.2;
        } else {
          // 1.0s gap between each orb laser shot before the next orb telegraphs
          this.orbStepPhase = 'gap';
          this.orbStepTimer = 0;
        }
      }
    } else {
      // 'gap': 1.0s pause with all orbs hovering idle before firing the next orb in sequence
      if (this.orbStepTimer >= ORB_INTER_GAP_DUR) {
        this.startOrbTelegraph(this.orbSequenceStep % 3, player, cb);
      }
    }

    // Keep orb positions synced cleanly with boss pedestal anchor + recoil
    void boss;
  }

  private startOrbTelegraph(orbIndex: number, player: PlayerState, cb: KitsuneBehaviorCallbacks): void {
    for (let i = 0; i < this.laserOrbs.length; i++) {
      this.laserOrbs[i].state = i === orbIndex ? 'telegraph' : 'idle';
      this.laserOrbs[i].stateProgress = 0;
    }
    const orb = this.laserOrbs[orbIndex];
    // Lock angle at telegraph start toward player's current position (clamped to leftward cone)
    const rawAngle = Math.atan2(player.y - orb.y, player.x - orb.x);
    let relFromLeft = wrapAngleDiff(rawAngle - Math.PI);
    relFromLeft = Math.max(-0.62, Math.min(0.62, relFromLeft));
    orb.beamAngle = Math.PI + relFromLeft;
    orb.beamWidth = ORB_BEAM_WIDTH;

    this.orbStepPhase = 'telegraph';
    this.orbStepTimer = 0;
    this.eyeFlashIntensity = 0.8;
    cb.onOrbCharge();
  }

  public tryDamageTailTipAt(
    cx: number,
    cy: number,
    cr: number,
    damage: number,
    cb: KitsuneBehaviorCallbacks
  ): boolean {
    if (this.state !== 'PHASE_2') return false;
    for (const tip of this.tailTips) {
      if (!tip.active) continue;
      if (Math.hypot(cx - tip.x, cy - tip.y) <= tip.radius + cr) {
        this.applyDamageToTailTip(tip, damage, cx, cy, cb);
        return true;
      }
    }
    return false;
  }

  public applySuperBeamToTailTips(
    playerX: number,
    playerY: number,
    beamHalfH: number,
    damage: number,
    cb: KitsuneBehaviorCallbacks
  ): void {
    if (this.state !== 'PHASE_2') return;
    for (const tip of this.tailTips) {
      if (!tip.active || tip.x + tip.radius < playerX) continue;
      if (Math.abs(tip.y - playerY) <= beamHalfH + tip.radius) {
        this.applyDamageToTailTip(tip, damage, tip.x, tip.y, cb);
      }
    }
  }

  private applyDamageToTailTip(
    tip: KitsuneTailTip,
    damage: number,
    hitX: number,
    hitY: number,
    cb: KitsuneBehaviorCallbacks
  ): void {
    tip.hp -= damage;
    tip.hitFlashTimer = 0.08;
    cb.spawnHitSparks(hitX, hitY, '#ff8ae2', 5);
    cb.onTailTipDamaged();

    if (tip.hp <= 0) {
      tip.active = false;
      tip.respawnTimer = 6.5;
      const bonusDamage = 140;
      const superBonus = 42;
      cb.spawnExplosion(tip.x, tip.y, '#ff66d9', 16);
      cb.spawnFloatingText(tip.x, tip.y - 14, `+${bonusDamage} SPIRIT!`, '#ff9ee8', 1.12);
      cb.addShake(5);
      cb.onTailTipDestroyed(bonusDamage, superBonus, tip.x, tip.y);
    }
  }

  private syncLanternAndTails(boss: BossState): void {
    const jawOffsetX = -152 * this.bossScale;
    const jawOffsetY = (-62 - this.howlTilt * 22) * this.bossScale;
    this.lanternWorldX = boss.x + jawOffsetX;
    this.lanternWorldY = boss.y + jawOffsetY + 26 * this.bossScale;

    for (const tip of this.tailTips) {
      tip.x = boss.x + tip.offsetX * this.bossScale;
      tip.y = boss.y + tip.offsetY * this.bossScale;
      tip.radius = 22 * this.bossScale;
    }

    this.biteJawX = boss.x + (-152 + this.biteLungeX) * this.bossScale;
    this.biteJawY = boss.y - 78 * this.bossScale;

    // Position the 3 Phase 2 floating spirit orbs vertically/arced in front of Kitsune
    for (let i = 0; i < this.laserOrbs.length; i++) {
      const orb = this.laserOrbs[i];
      const bobY = Math.sin(this.time * 3.4 + i * 1.9) * 7;
      orb.x = boss.x + orb.baseOffsetX * this.bossScale + orb.recoilX;
      orb.y = boss.y + orb.baseOffsetY * this.bossScale + bobY;
    }

    const anchor = TAIL_TIP_OFFSETS[0];
    this.tailRayOriginX = boss.x + anchor.dx * this.bossScale;
    this.tailRayOriginY = boss.y + anchor.dy * this.bossScale;
  }

  private updateBiteAttack(
    dt: number,
    boss: BossState,
    player: PlayerState,
    cb: KitsuneBehaviorCallbacks
  ): void {
    const TELEGRAPH_DUR = 0.28;
    const SNAP_DUR = 0.22;
    const RECOVER_DUR = 0.34;

    if (this.bitePhase === 'idle') {
      this.biteLungeX = 0;
      this.biteCooldown = Math.max(0, this.biteCooldown - dt);
      const closeX = player.x > boss.x - 330;
      const closeY = Math.abs(player.y - (boss.y - 52)) < 155;
      if (this.biteCooldown <= 0 && closeX && closeY) {
        this.bitePhase = 'telegraph';
        this.biteTimer = 0;
        this.biteDealtHit = false;
        cb.onBiteTelegraph();
      }
      return;
    }

    this.biteTimer += dt;

    if (this.bitePhase === 'telegraph') {
      const t = clamp01(this.biteTimer / TELEGRAPH_DUR);
      this.biteLungeX = lerp(0, 16, easeInOutCubic(t));
      if (this.biteTimer >= TELEGRAPH_DUR) {
        this.bitePhase = 'snap';
        this.biteTimer = 0;
        this.biteDealtHit = false;
        cb.onBiteSnap();
        cb.addShake(7);
        const snapX = boss.x - 210 * this.bossScale;
        const snapY = boss.y - 78 * this.bossScale;
        cb.spawnHitSparks(snapX, snapY, '#fff8d6', 10);
      }
    } else if (this.bitePhase === 'snap') {
      const t = clamp01(this.biteTimer / SNAP_DUR);
      this.biteLungeX = lerp(16, -78, easeOutBack(t));
      this.biteJawX = boss.x + (-152 + this.biteLungeX) * this.bossScale;
      this.biteJawY = boss.y - 78 * this.bossScale;

      if (!this.biteDealtHit) {
        const dist = Math.hypot(player.x - this.biteJawX, player.y - this.biteJawY);
        if (dist <= 96 + player.radius) {
          this.biteDealtHit = true;
          cb.onDamagePlayer();
          cb.spawnFloatingText(this.biteJawX - 10, this.biteJawY - 26, 'CHOMP!', '#ff5c5c', 1.15);
        }
      }

      if (this.biteTimer >= SNAP_DUR) {
        this.bitePhase = 'recover';
        this.biteTimer = 0;
      }
    } else if (this.bitePhase === 'recover') {
      const t = clamp01(this.biteTimer / RECOVER_DUR);
      this.biteLungeX = lerp(-78, 0, easeInOutCubic(t));
      if (this.biteTimer >= RECOVER_DUR) {
        this.bitePhase = 'idle';
        this.biteTimer = 0;
        this.biteLungeX = 0;
        this.biteCooldown = this.state === 'PHASE_2' ? 1.7 : 2.1;
      }
    }
  }

  private resolveAnimState(boss: BossState): KitsuneAnimState {
    if (this.state === 'TRANSITIONING') return 'PHASE_2_TRANSITION';
    if (this.moonCastActive) return 'MOON_CAST';
    if (this.orbAttackActive && this.state === 'PHASE_2') return 'ORB_LASER_STANCE';
    if (boss.hitFlashTimer > 0) return 'HIT_FLASH';
    return 'IDLE';
  }

  public getRenderState(boss: BossState): KitsuneRenderState {
    let subPhase: KitsuneRenderState['subPhase'] = 'phase1';
    let transitionProgress = 0;

    if (this.state === 'PHASE_2') {
      subPhase = 'phase2';
      transitionProgress = 1;
    } else if (this.state === 'TRANSITIONING') {
      transitionProgress = clamp01(this.transitionTime / TRANSITION_DURATION);
      if (this.transitionTime < LANTERN_LINK_END) {
        subPhase = 'lantern_link';
      } else if (this.transitionTime < LUNAR_SHIFT_END) {
        subPhase = 'lunar_shift';
      } else {
        subPhase = 'transform_burst';
      }
    }

    const moonCastProgress = this.moonCastActive ? clamp01(this.moonCastTimer / MOON_CAST_DURATION) : 0;
    const moonCastRingRadius = this.moonCastActive ? lerp(72, 16, easeInOutCubic(moonCastProgress)) : 0;

    return {
      state: this.state,
      transitionTime: this.transitionTime,
      transitionProgress,
      subPhase,
      bossScale: this.bossScale,
      howlTilt: this.howlTilt,
      lanternGlow: this.lanternGlow,
      lanternAlpha: this.lanternAlpha,
      lanternScale: this.lanternScale,
      lanternAbsorbIntensity: this.lanternAbsorbIntensity,
      lanternSway: this.lanternSway,
      lanternWorldX: this.lanternWorldX,
      lanternWorldY: this.lanternWorldY,
      moonWorldX: KITSUNE_MOON_X,
      moonWorldY: KITSUNE_MOON_Y,
      lanternBeamIntensity: this.lanternBeamIntensity,
      moonScale: this.moonScale,
      moonGoldFactor: this.moonGoldFactor,
      plumSkyFactor: this.plumSkyFactor,
      petalStormIntensity: this.petalStormIntensity,
      useSpiritForm: this.useSpiritForm,
      shockwaveProgress: this.shockwaveProgress,
      tailTips: this.tailTips,
      bitePhase: this.bitePhase,
      biteProgress:
        this.bitePhase === 'telegraph'
          ? clamp01(this.biteTimer / 0.28)
          : this.bitePhase === 'snap'
            ? clamp01(this.biteTimer / 0.22)
            : this.bitePhase === 'recover'
              ? clamp01(this.biteTimer / 0.34)
              : 0,
      biteLungeX: this.biteLungeX,
      biteJawX: this.biteJawX,
      biteJawY: this.biteJawY,
      tailRayPhase: this.tailRayPhase,
      tailRayProgress: 0,
      tailRayOriginX: this.tailRayOriginX,
      tailRayOriginY: this.tailRayOriginY,
      tailRayAngle: this.tailRayAngle,
      tailRayWidth: this.tailRayWidth,
      animState: this.resolveAnimState(boss),
      moonCastProgress,
      moonCastRingRadius,
      trackingMoons: this.trackingMoons,
      orbsVisible: this.orbsVisible,
      laserOrbs: this.laserOrbs,
      activeOrbIndex: this.orbAttackActive && this.orbStepPhase !== 'gap' ? this.orbSequenceStep % 3 : -1,
      eyeFlashIntensity: this.eyeFlashIntensity,
    };
  }
}
