import {
  BossState,
  Particle,
  PlayerState,
  ThorAnimState,
  ThorBifrostBeam,
  ThorLightningSpear,
  ThorMjolnirState,
  ThorPhaseState,
  ThorRenderState,
  ThorSkyfallBolt,
  ThorStormOrb,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
} from '../types';

export const THOR_PHASE1_SCALE = 0.96;
export const THOR_PHASE2_SCALE = 1.09;
export const THOR_PHASE2_HP = 10000;
export const THOR_ENDLESS_PHASE2_DAMAGE = 5000;

const PLAY_FLOOR_Y = VIRTUAL_HEIGHT - 44;

// 2.4s Allfather's Tempest Phase 2 Transition:
// 0.0-0.8s Sky Call Lightning -> 0.8-1.6s Bifrost Surge & Growth -> 1.6-2.4s Thunder Burst + 10k HP Refill
const TRANSITION_DURATION = 2.4;
const SKY_CALL_END = 0.8;
const BIFROST_SURGE_END = 1.6;

type SignatureKind =
  | 'mjolnir_throw'
  | 'skyfall_lightning'
  | 'storm_orbs'
  | 'lightning_javelin'
  | 'bifrost_beam';

export interface ThorParticleRequest {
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

export interface ThorSparkProjectileRequest {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
}

export interface ThorBehaviorCallbacks {
  spawnParticle: (opts: ThorParticleRequest) => void;
  spawnExplosion: (x: number, y: number, color: string, count: number) => void;
  spawnHitSparks: (x: number, y: number, color: string, count: number) => void;
  spawnFloatingText: (x: number, y: number, text: string, color: string, scale?: number) => void;
  spawnSparkProjectile: (opts: ThorSparkProjectileRequest) => void;
  addShake: (amount: number) => void;
  setFlashAlpha: (alpha: number) => void;
  onPhase2SkyCall: () => void;
  onPhase2HammerStrike: () => void;
  onPhase2Laugh: () => void;
  onPhase2Burst: () => void;
  onPhase2Complete: () => void;
  onAmbientHardThunder: () => void;
  onMjolnirTelegraph: () => void;
  onMjolnirThrow: () => void;
  onMjolnirApexBurst: () => void;
  onMjolnirDeflect: (x: number, y: number) => void;
  onMjolnirCatch: () => void;
  onSkyfallTelegraph: () => void;
  onSkyfallStrike: () => void;
  onStormOrbsSummon: () => void;
  onStormOrbDamaged: () => void;
  onStormOrbDestroyed: (bonusDamage: number, superCharge: number, x: number, y: number) => void;
  onStormShieldBlock: (x: number, y: number) => void;
  onLightningGrab: () => void;
  onLightningThrow: () => void;
  onBifrostCharge: () => void;
  onBifrostFire: () => void;
  onDamagePlayer: () => void;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.3;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function distPointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

export class ThorBehavior {
  private state: ThorPhaseState = 'PHASE_1';
  private transitionTime = 0;
  private time = 0;

  private bossScale = THOR_PHASE1_SCALE;
  private stormIntensity = 0;
  private bifrostGlow = 0;
  private skyDarken = 0;
  private lightningFlashAlpha = 0;
  private hammerStrikeBoltAlpha = 0;
  private hammerStrikeFlash = 0;
  private nextTransitionStrikeIdx = 0;
  private phase2AmbientThunderTimer = 4.5;
  private shockwaveProgress = 0;
  private runeGlow = 0.45;
  private eyeFlashIntensity = 0;
  private hoverOffsetY = 0;
  private armAngle = 0.32;
  private mjolnirReleaseTimer = 0;
  private mjolnirCatchRecoilTimer = 0;
  private orbSummonAge = 0;
  private laughPlayed = false;
  private burstPlayed = false;

  private signatureCooldown = 1.1;
  private lastSignature: SignatureKind | null = null;
  private activeSignature: SignatureKind | null = null;
  private signatureCastTimer = 0;

  private mjolnir: ThorMjolnirState;
  private skyfallBolts: ThorSkyfallBolt[] = [];
  private stormOrbs: ThorStormOrb[] = [];
  private orbChainActive = false;
  private orbChainDischarge = 0;
  private shieldWallActive = false;
  private shieldWallFlashTimer = 0;

  // Phase 2: Grab ambient surrounding lightning and throw straight at player's locked spot (NO tracking!)
  private lightningSpears: ThorLightningSpear[] = [];
  private spearComboRemaining = 0;
  private spearComboDelay = 0;
  private spearThrowAnimTimer = 0;

  private bifrostBeam: ThorBifrostBeam;
  private bifrostTargetAngle = Math.PI;
  private bifrostSweepDir = 1;

  private ambientSparkAccum = 0;
  private hammerTrailAccum = 0;

  constructor() {
    this.mjolnir = this.createInitialMjolnir();
    this.skyfallBolts = Array.from({ length: 4 }, () => ({
      active: false,
      x: 320,
      width: 34,
      phase: 'telegraph' as const,
      timer: 0,
      duration: 0.78,
      seed: 0,
      delay: 0,
      hasStruckSound: false,
    }));
    this.stormOrbs = Array.from({ length: 3 }, (_, idx) => ({
      id: idx,
      active: false,
      x: 660,
      y: 240,
      targetX: 660,
      targetY: 140 + idx * 125,
      radius: 23,
      hp: 64,
      maxHp: 64,
      hitFlashTimer: 0,
      age: 0,
      maxAge: 8.5,
      pulsePhase: idx * 2.1,
      discharging: true,
    }));
    this.lightningSpears = Array.from({ length: 3 }, () => ({
      active: false,
      phase: 'grabbing' as const,
      x: 780,
      y: 240,
      vx: -780,
      vy: 0,
      angle: Math.PI,
      originX: 780,
      originY: 240,
      lockedTargetX: 200,
      lockedTargetY: 240,
      grabProgress: 0,
      length: 98,
      age: 0,
      seed: 0,
    }));
    this.bifrostBeam = {
      active: false,
      y: 260,
      originX: 680,
      originY: 205,
      angle: Math.PI,
      height: 46,
      phase: 'telegraph',
      timer: 0,
      duration: 0.85,
    };
  }

  private createInitialMjolnir(): ThorMjolnirState {
    return {
      phase: 'held',
      x: 705,
      y: 280,
      vx: 0,
      vy: 0,
      rotation: 0,
      targetX: 145,
      targetY: 260,
      handX: 705,
      handY: 280,
      telegraphProgress: 0,
      apexTimer: 0,
      radius: 26,
      sparksFired: false,
      hitFlashTimer: 0,
    };
  }

  public resetForPreview(boss: BossState): void {
    this.resetForStageStart(boss);
  }

  public resetForStageStart(boss: BossState): void {
    this.state = 'PHASE_1';
    this.transitionTime = 0;
    this.time = 0;
    this.bossScale = THOR_PHASE1_SCALE;
    this.stormIntensity = 0.0;
    this.bifrostGlow = 0.0;
    this.skyDarken = 0.0;
    this.lightningFlashAlpha = 0;
    this.hammerStrikeBoltAlpha = 0;
    this.hammerStrikeFlash = 0;
    this.nextTransitionStrikeIdx = 0;
    this.phase2AmbientThunderTimer = 4.5;
    this.shockwaveProgress = 0;
    this.runeGlow = 0.45;
    this.eyeFlashIntensity = 0;
    this.hoverOffsetY = 0;
    this.armAngle = 0.32;
    this.mjolnirReleaseTimer = 0;
    this.mjolnirCatchRecoilTimer = 0;
    this.orbSummonAge = 0;
    this.laughPlayed = false;
    this.burstPlayed = false;
    this.signatureCooldown = 1.1;
    this.lastSignature = null;
    this.activeSignature = null;
    this.signatureCastTimer = 0;
    this.ambientSparkAccum = 0;
    this.hammerTrailAccum = 0;

    boss.x = 790;
    boss.baseY = 258;
    boss.y = boss.baseY;
    this.clearActiveAttacks();
    this.syncMjolnirHandPosition(boss);
  }

  public clearActiveAttacks(): void {
    this.activeSignature = null;
    this.signatureCastTimer = 0;
    this.mjolnir = this.createInitialMjolnir();
    for (const bolt of this.skyfallBolts) {
      bolt.active = false;
      bolt.hasStruckSound = false;
    }
    for (const orb of this.stormOrbs) {
      orb.active = false;
      orb.discharging = false;
      orb.hitFlashTimer = 0;
    }
    for (const spear of this.lightningSpears) {
      spear.active = false;
    }
    this.spearComboRemaining = 0;
    this.spearComboDelay = 0;
    this.spearThrowAnimTimer = 0;
    this.orbChainActive = false;
    this.orbChainDischarge = 0;
    this.shieldWallActive = false;
    this.shieldWallFlashTimer = 0;
    this.bifrostBeam.active = false;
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

  public isBusyWithSignature(): boolean {
    return true; // Thor exclusively uses his bespoke Norse attacks (no generic volleys/pillars)
  }

  public triggerStormAwakening(boss: BossState, callbacks: ThorBehaviorCallbacks): void {
    if (this.state !== 'PHASE_1') return;
    this.state = 'TRANSITIONING';
    this.transitionTime = 0;
    this.nextTransitionStrikeIdx = 0;
    this.hammerStrikeBoltAlpha = 0;
    this.hammerStrikeFlash = 0;
    this.laughPlayed = false;
    this.burstPlayed = false;
    this.shockwaveProgress = 0;
    boss.phase = 2;
    boss.isTransitioning = true;
    boss.enraged = true;
    if (!boss.immortal) {
      boss.maxHp = THOR_PHASE2_HP;
      boss.hp = 0;
    }
    this.clearActiveAttacks();
    this.syncMjolnirHandPosition(boss);
    this.lightningFlashAlpha = 0.55;
    callbacks.addShake(11);
    callbacks.onPhase2SkyCall();
  }

  public updatePreview(dt: number, boss: BossState): void {
    this.time += dt;
    this.hoverOffsetY = Math.sin(this.time * 2.1) * 16;
    boss.x = 790;
    boss.y = boss.baseY + this.hoverOffsetY;
    this.runeGlow = 0.45 + 0.25 * Math.sin(this.time * 4.2);
    const idleTarget = 0.32 + Math.sin(this.time * 2.2) * 0.06;
    this.armAngle += (idleTarget - this.armAngle) * Math.min(1, dt * 8);
    this.syncMjolnirHandPosition(boss);
  }

  public update(
    dt: number,
    boss: BossState,
    player: PlayerState,
    cadence: number,
    callbacks: ThorBehaviorCallbacks
  ): void {
    this.time += dt;
    this.lightningFlashAlpha = Math.max(0, this.lightningFlashAlpha - dt * 2.4);
    this.hammerStrikeBoltAlpha = Math.max(0, this.hammerStrikeBoltAlpha - dt * 2.7);
    this.hammerStrikeFlash = Math.max(0, this.hammerStrikeFlash - dt * 2.9);
    this.eyeFlashIntensity = Math.max(0, this.eyeFlashIntensity - dt * 2.4);
    if (this.shieldWallFlashTimer > 0) {
      this.shieldWallFlashTimer = Math.max(0, this.shieldWallFlashTimer - dt);
    }
    if (this.spearThrowAnimTimer > 0) {
      this.spearThrowAnimTimer = Math.max(0, this.spearThrowAnimTimer - dt);
    }
    if (this.mjolnirReleaseTimer > 0) {
      this.mjolnirReleaseTimer = Math.max(0, this.mjolnirReleaseTimer - dt);
    }
    if (this.mjolnirCatchRecoilTimer > 0) {
      this.mjolnirCatchRecoilTimer = Math.max(0, this.mjolnirCatchRecoilTimer - dt);
    }
    if (this.activeSignature === 'storm_orbs' && this.signatureCastTimer > 0) {
      this.orbSummonAge += dt;
    }
    if (this.shockwaveProgress > 0 && this.state !== 'TRANSITIONING') {
      this.shockwaveProgress = Math.min(1, this.shockwaveProgress + dt * 1.35);
      if (this.shockwaveProgress >= 1) this.shockwaveProgress = 0;
    }

    if (this.state === 'TRANSITIONING') {
      this.updatePhase2Transition(dt, boss, callbacks);
      this.updateArmAnimation(dt);
      return;
    }

    if (boss.defeated) {
      this.clearActiveAttacks();
      return;
    }

    // Hover motion: regal float in P1, storm-charged swift weave in P2
    const amp = this.state === 'PHASE_2' ? 36 : 24;
    const speed = this.state === 'PHASE_2' ? 1.85 : 1.35;
    this.hoverOffsetY = Math.sin(this.time * speed) * amp;
    boss.x = 790;
    boss.y = boss.baseY + this.hoverOffsetY;

    this.runeGlow =
      this.state === 'PHASE_2'
        ? 0.8 + 0.2 * Math.sin(this.time * 8.5)
        : 0.45 + 0.2 * Math.sin(this.time * 4.5);

    this.syncMjolnirHandPosition(boss);

    // Ambient crackling lightning sparks around Thor
    this.ambientSparkAccum += dt * (this.state === 'PHASE_2' ? 14 : 6);
    while (this.ambientSparkAccum >= 1) {
      this.ambientSparkAccum -= 1;
      callbacks.spawnParticle({
        x: boss.x + (Math.random() - 0.5) * 115,
        y: boss.y + (Math.random() - 0.5) * 185,
        vx: -25 + (Math.random() - 0.5) * 55,
        vy: -35 - Math.random() * 45,
        size: 3 + Math.random() * 3.5,
        life: 0.24 + Math.random() * 0.16,
        color: Math.random() < 0.65 ? '#66f2ff' : '#fff6b0',
        shape: 'spark',
      });
    }

    // Phase 2 background hard thunder strikes cracking across the raging snowy storm!
    if (this.state === 'PHASE_2') {
      this.phase2AmbientThunderTimer -= dt;
      if (this.phase2AmbientThunderTimer <= 0) {
        this.phase2AmbientThunderTimer = 5.2 + Math.random() * 3.4;
        this.lightningFlashAlpha = Math.max(this.lightningFlashAlpha, 0.28);
        callbacks.addShake(4);
        callbacks.onAmbientHardThunder();
      }
    }

    // Update all active Thor signature attacks
    this.updateMjolnir(dt, boss, player, callbacks);
    this.updateSkyfallBolts(dt, player, callbacks);
    this.updateStormOrbs(dt, player, callbacks);
    this.updateLightningSpears(dt, boss, player, callbacks);
    this.updateBifrostBeam(dt, boss, player, callbacks);

    if (this.signatureCastTimer > 0) {
      this.signatureCastTimer = Math.max(0, this.signatureCastTimer - dt);
    }

    // Release activeSignature lock once the attack finishes (Storm Orb Shield can keep advancing while Thor prepares his next move!)
    if (this.activeSignature === 'mjolnir_throw' && this.mjolnir.phase === 'held') {
      this.activeSignature = null;
    } else if (
      this.activeSignature === 'skyfall_lightning' &&
      !this.skyfallBolts.some((b) => b.active)
    ) {
      this.activeSignature = null;
    } else if (this.activeSignature === 'storm_orbs' && this.signatureCastTimer <= 0) {
      this.activeSignature = null;
    } else if (
      this.activeSignature === 'lightning_javelin' &&
      this.spearComboRemaining <= 0 &&
      !this.lightningSpears.some((s) => s.active && s.phase === 'grabbing') &&
      this.spearThrowAnimTimer <= 0
    ) {
      this.activeSignature = null;
    } else if (this.activeSignature === 'bifrost_beam' && !this.bifrostBeam.active) {
      this.activeSignature = null;
    }

    // Smoothly interpolate Thor's articulated hammer-arm pose
    this.updateArmAnimation(dt);
    // Keep Bifrost ray locked 100% to Mjölnir's updated head position & angle with zero frame lag!
    if (this.bifrostBeam.active) {
      const head = this.getHammerHeadWorldPos(boss);
      this.bifrostBeam.originX = head.x;
      this.bifrostBeam.originY = head.y;
      this.bifrostBeam.y = head.y;
      this.bifrostBeam.angle = head.angle;
    }

    // Signature attack director (clean, engaging, nonstop pure-Thor rhythm!)
    if (!this.activeSignature) {
      this.signatureCooldown -= dt * Math.min(1.55, cadence);
      if (this.signatureCooldown <= 0) {
        const next = this.pickNextSignature();
        this.launchSignature(next, boss, player, callbacks);
        this.lastSignature = next;
        const baseCd = this.state === 'PHASE_2' ? 1.15 : 1.45;
        this.signatureCooldown = baseCd + Math.random() * 0.45;
      }
    }
  }

  private updateArmAnimation(dt: number): void {
    const anim = this.getAnimState();
    let targetAngle = 0.32 + Math.sin(this.time * 2.2) * 0.06;
    let speed = 8.5;

    switch (anim) {
      case 'SKYFALL_CAST':
        // Hold Mjölnir STRAIGHT UP HIGH above Thor's crown with crackling storm tremor!
        targetAngle = 2.82 + Math.sin(this.time * 12) * 0.035;
        speed = 11.5;
        break;
      case 'PHASE_2_TRANSITION':
        // Raise Mjölnir triumphantly straight up during Sky Call & Laugh, then slam down on Burst!
        if (this.transitionTime < BIFROST_SURGE_END) {
          targetAngle = 2.88 + Math.sin(this.time * 14) * 0.03;
          speed = 11;
        } else {
          targetAngle = 1.45;
          speed = 18;
        }
        break;
      case 'MJOLNIR_WINDUP':
        // Smooth progressive overhand Viking cock-back as telegraph charges (2.18 -> 2.56)!
        targetAngle = lerp(2.18, 2.56, easeInOutCubic(this.mjolnir.telegraphProgress));
        speed = 14;
        break;
      case 'MJOLNIR_THROW':
        if (this.mjolnirReleaseTimer > 0) {
          // Whip cleanly down through a real throwing follow-through arc!
          targetAngle = 1.18;
          speed = 22;
        } else {
          // Hold outstretched horizontal recall stance while calling Mjölnir back!
          targetAngle = 1.52 + Math.sin(this.time * 6) * 0.04;
          speed = 10;
        }
        break;
      case 'ORB_SUMMON':
        // Brief coil-back -> punchy forward horizontal slam projecting the instant Storm Shield!
        if (this.orbSummonAge < 0.12) {
          targetAngle = 0.92;
          speed = 18;
        } else {
          targetAngle = 1.64;
          speed = 20;
        }
        break;
      case 'BIFROST_CHARGE':
        // Smoothly aim Mjölnir directly along the Bifrost charge line!
        targetAngle = this.bifrostTargetAngle - Math.PI / 2 - 0.015;
        speed = 12;
        break;
      case 'BIFROST_FIRE':
        // Guide & sweep Mjölnir smoothly while firing with subtle electric recoil tremor!
        targetAngle =
          this.bifrostTargetAngle - Math.PI / 2 - 0.015 + Math.sin(this.time * 32) * 0.018;
        speed = 16;
        break;
      case 'LIGHTNING_GRAB':
        // Poised low-guard counter-balance while Thor's left fist grabs surrounding lightning!
        targetAngle = 0.58;
        speed = 10;
        break;
      case 'LIGHTNING_THROW':
        // Crisp counter-balance follow-through as the Lightning Spear launches!
        targetAngle = 0.92;
        speed = 15;
        break;
      default:
        if (this.mjolnirCatchRecoilTimer > 0) {
          // Weighty catch recoil kick when Mjölnir slams back into Thor's gauntlet!
          targetAngle = 1.16;
          speed = 16;
        } else {
          // Calm ready breathing sway (always articulated — zero idle<->attack sprite pop!)
          targetAngle = 0.32 + Math.sin(this.time * 2.2) * 0.06;
          speed = 8.5;
        }
        break;
    }

    this.armAngle += (targetAngle - this.armAngle) * Math.min(1, dt * speed);
  }

  private pickNextSignature(): SignatureKind {
    const pool: SignatureKind[] =
      this.state === 'PHASE_2'
        ? ['mjolnir_throw', 'skyfall_lightning', 'storm_orbs', 'lightning_javelin', 'bifrost_beam']
        : ['mjolnir_throw', 'skyfall_lightning', 'storm_orbs'];

    // Never repeat the same move back-to-back, and never stack a second shield wall while one is still advancing
    const filtered = pool.filter((k) => {
      if (k === this.lastSignature) return false;
      if (k === 'storm_orbs' && this.stormOrbs.some((o) => o.active)) return false;
      return true;
    });
    const candidates = filtered.length > 0 ? filtered : pool;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  private launchSignature(
    kind: SignatureKind,
    boss: BossState,
    player: PlayerState,
    callbacks: ThorBehaviorCallbacks
  ): void {
    this.activeSignature = kind;
    this.eyeFlashIntensity = 1.0;

    if (kind === 'mjolnir_throw') {
      this.startMjolnirThrow(boss, player, callbacks);
    } else if (kind === 'skyfall_lightning') {
      this.startSkyfallLightning(player, callbacks);
    } else if (kind === 'storm_orbs') {
      this.startStormOrbs(boss, callbacks);
    } else if (kind === 'lightning_javelin') {
      this.startLightningJavelinCombo(boss, player, callbacks);
    } else if (kind === 'bifrost_beam') {
      this.startBifrostBeam(boss, player, callbacks);
    }
  }

  private syncMjolnirHandPosition(boss: BossState): void {
    const scale = this.bossScale;
    const spriteAngle = this.armAngle - 0.289;
    const elevY = -Math.max(0, spriteAngle) * 3.8;
    const elevX = Math.max(0, spriteAngle) * 1.4;
    const shoulderX = boss.x + boss.poseOffsetX + (-63.4 + elevX) * scale;
    const shoulderY = boss.y + boss.poseOffsetY + (-64.9 + elevY) * scale;
    // Exact fist center (-26.6, 89.2) rotated by spriteAngle around high anatomical shoulder joint!
    const fx = (-26.6 * Math.cos(spriteAngle) - 89.2 * Math.sin(spriteAngle)) * scale;
    const fy = (-26.6 * Math.sin(spriteAngle) + 89.2 * Math.cos(spriteAngle)) * scale;
    this.mjolnir.handX = shoulderX + fx;
    this.mjolnir.handY = shoulderY + fy;
    if (this.mjolnir.phase === 'held' || this.mjolnir.phase === 'telegraph') {
      this.mjolnir.x = this.mjolnir.handX;
      this.mjolnir.y = this.mjolnir.handY;
    }
  }

  // ==================== ATTACK 1: MJÖLNIR BOOMERANG THROW ====================

  private startMjolnirThrow(
    boss: BossState,
    player: PlayerState,
    callbacks: ThorBehaviorCallbacks
  ): void {
    this.syncMjolnirHandPosition(boss);
    const m = this.mjolnir;
    m.phase = 'telegraph';
    m.telegraphProgress = 0;
    m.targetX = Math.max(98, Math.min(200, player.x - 25));
    m.targetY = Math.max(76, Math.min(PLAY_FLOOR_Y - 64, player.y));
    m.rotation = -0.35;
    m.sparksFired = false;
    m.apexTimer = 0;
    m.hitFlashTimer = 0;
    callbacks.onMjolnirTelegraph();
  }

  private updateMjolnir(
    dt: number,
    boss: BossState,
    player: PlayerState,
    callbacks: ThorBehaviorCallbacks
  ): void {
    const m = this.mjolnir;
    if (m.hitFlashTimer > 0) m.hitFlashTimer = Math.max(0, m.hitFlashTimer - dt);
    if (m.phase === 'held') return;

    const isP2 = this.state === 'PHASE_2';

    if (m.phase === 'telegraph') {
      const dur = isP2 ? 0.48 : 0.56;
      m.telegraphProgress = Math.min(1, m.telegraphProgress + dt / dur);
      m.x = m.handX + m.telegraphProgress * 22;
      m.y = m.handY - m.telegraphProgress * 16;
      m.rotation = -0.35 + m.telegraphProgress * 0.85;

      if (m.telegraphProgress < 0.65) {
        const desiredY = Math.max(76, Math.min(PLAY_FLOOR_Y - 64, player.y));
        m.targetY += (desiredY - m.targetY) * Math.min(1, dt * 7);
      }

      if (m.telegraphProgress >= 1) {
        m.phase = 'outbound';
        this.mjolnirReleaseTimer = 0.22;
        const dx = m.targetX - m.x;
        const dy = m.targetY - m.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const speed = isP2 ? 730 : 615;
        m.vx = (dx / dist) * speed;
        m.vy = (dy / dist) * speed;
        callbacks.onMjolnirThrow();
        callbacks.addShake(5);
        callbacks.spawnHitSparks(m.x - 16, m.y, '#66f2ff', 8);
      }
      return;
    }

    m.rotation -= dt * (isP2 ? 21 : 17);
    this.hammerTrailAccum += dt * 34;
    while (this.hammerTrailAccum >= 1) {
      this.hammerTrailAccum -= 1;
      callbacks.spawnParticle({
        x: m.x + (Math.random() - 0.5) * 20,
        y: m.y + (Math.random() - 0.5) * 20,
        vx: -m.vx * 0.12 + (Math.random() - 0.5) * 40,
        vy: -m.vy * 0.12 + (Math.random() - 0.5) * 40,
        size: 4 + Math.random() * 4,
        life: 0.22 + Math.random() * 0.12,
        color: Math.random() < 0.7 ? '#5ef2ff' : '#ffffff',
        shape: 'spark',
      });
    }

    if (m.phase === 'outbound') {
      m.x += m.vx * dt;
      m.y += m.vy * dt;

      if (m.x <= m.targetX || m.x <= 92) {
        m.x = Math.max(92, m.x);
        m.vx = 0;
        m.vy = 0;
        m.phase = 'apex_burst';
        m.apexTimer = 0.26;
        m.sparksFired = false;
      }
    } else if (m.phase === 'apex_burst') {
      m.apexTimer -= dt;
      if (!m.sparksFired && m.apexTimer <= 0.16) {
        m.sparksFired = true;
        callbacks.onMjolnirApexBurst();
        callbacks.addShake(4);
        callbacks.spawnExplosion(m.x, m.y, '#66f2ff', 10);

        const sparkCount = isP2 ? 6 : 4;
        const baseOffset = isP2 ? 0 : Math.PI / 4;
        const spd = isP2 ? 235 : 205;
        for (let i = 0; i < sparkCount; i++) {
          const ang = baseOffset + (i * Math.PI * 2) / sparkCount;
          callbacks.spawnSparkProjectile({
            x: m.x,
            y: m.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            radius: 9,
            color: '#6cf4ff',
          });
        }
      }

      if (m.apexTimer <= 0) {
        m.phase = 'returning';
        const curveBias = isP2
          ? Math.max(-140, Math.min(140, (player.y - m.y) * 0.9))
          : m.y > 260
            ? -95
            : 95;
        m.vx = isP2 ? 620 : 530;
        m.vy = curveBias;
      }
    } else if (m.phase === 'returning') {
      const dx = m.handX - m.x;
      const dy = m.handY - m.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 38) {
        m.phase = 'held';
        m.x = m.handX;
        m.y = m.handY;
        m.vx = 0;
        m.vy = 0;
        this.mjolnirCatchRecoilTimer = 0.18;
        callbacks.onMjolnirCatch();
        callbacks.spawnHitSparks(m.handX, m.handY, '#ffe97d', 7);
        return;
      }
      const speed = isP2 ? 670 : 565;
      const desiredVx = (dx / dist) * speed;
      const desiredVy = (dy / dist) * speed;
      const steer = Math.min(1, dt * 5.2);
      m.vx += (desiredVx - m.vx) * steer;
      m.vy += (desiredVy - m.vy) * steer;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
    }

    if (m.phase === 'outbound' || m.phase === 'apex_burst' || m.phase === 'returning') {
      const d = Math.hypot(player.x - m.x, player.y - m.y);
      if (d < player.radius + m.radius * 0.85) {
        callbacks.onDamagePlayer();
      }
    }

    if (m.x > VIRTUAL_WIDTH + 60 || m.x < -60) {
      m.phase = 'held';
      this.syncMjolnirHandPosition(boss);
    }
  }

  public tryDeflectShotOnMjolnir(
    x: number,
    y: number,
    radius: number,
    callbacks: ThorBehaviorCallbacks
  ): boolean {
    const m = this.mjolnir;
    if (m.phase !== 'outbound' && m.phase !== 'apex_burst' && m.phase !== 'returning') {
      return false;
    }
    if (Math.hypot(x - m.x, y - m.y) <= m.radius + radius) {
      m.hitFlashTimer = 0.08;
      callbacks.spawnHitSparks(x, y, '#fff4a3', 5);
      callbacks.onMjolnirDeflect(x, y);
      return true;
    }
    return false;
  }

  // ==================== ATTACK 2: SKYFALL THUNDERBOLTS (HAMMER HELD HIGH UP!) ====================

  private startSkyfallLightning(player: PlayerState, callbacks: ThorBehaviorCallbacks): void {
    const isP2 = this.state === 'PHASE_2';
    const count = isP2 ? 4 : 3;
    const minX = 92;
    const maxX = 565;
    const positions: number[] = [];

    if (isP2) {
      const leftToRight = Math.random() < 0.5;
      const step = (maxX - minX) / (count - 1);
      for (let i = 0; i < count; i++) {
        const idx = leftToRight ? i : count - 1 - i;
        const laneX = minX + idx * step + (Math.random() - 0.5) * 22;
        positions.push(Math.max(minX, Math.min(maxX, laneX)));
      }
    } else {
      const playerClamped = Math.max(minX, Math.min(maxX, player.x));
      positions.push(playerClamped);
      let guard = 0;
      while (positions.length < count && guard < 40) {
        guard++;
        const cand = minX + Math.random() * (maxX - minX);
        if (positions.every((px) => Math.abs(px - cand) >= 140)) {
          positions.push(cand);
        }
      }
      while (positions.length < count) {
        positions.push(minX + ((positions.length + 0.5) / count) * (maxX - minX));
      }
    }

    const telegraphDur = isP2 ? 0.66 : 0.78;
    for (let i = 0; i < this.skyfallBolts.length; i++) {
      const bolt = this.skyfallBolts[i];
      if (i < count) {
        bolt.active = true;
        bolt.x = positions[i];
        bolt.width = 34;
        bolt.phase = 'telegraph';
        bolt.delay = isP2 ? i * 0.22 : i * 0.06;
        bolt.timer = 0;
        bolt.duration = telegraphDur;
        bolt.seed = Math.random() * 1000;
        bolt.hasStruckSound = false;
      } else {
        bolt.active = false;
      }
    }

    this.signatureCastTimer = 1.1;
    callbacks.onSkyfallTelegraph();
  }

  private updateSkyfallBolts(
    dt: number,
    player: PlayerState,
    callbacks: ThorBehaviorCallbacks
  ): void {
    for (const bolt of this.skyfallBolts) {
      if (!bolt.active) continue;

      if (bolt.delay > 0) {
        bolt.delay -= dt;
        continue;
      }

      bolt.timer += dt;

      if (bolt.phase === 'telegraph') {
        if (bolt.timer >= bolt.duration) {
          bolt.phase = 'striking';
          bolt.timer = 0;
          bolt.duration = 0.30;
          bolt.seed = Math.random() * 1000;
          if (!bolt.hasStruckSound) {
            bolt.hasStruckSound = true;
            this.lightningFlashAlpha = Math.max(this.lightningFlashAlpha, 0.26);
            callbacks.addShake(7);
            callbacks.onSkyfallStrike();
            callbacks.spawnExplosion(bolt.x, PLAY_FLOOR_Y - 4, '#6cf4ff', 10);
          }
        }
      } else if (bolt.phase === 'striking') {
        const halfW = bolt.width * 0.5;
        if (Math.abs(player.x - bolt.x) < halfW + player.radius * 0.72) {
          callbacks.onDamagePlayer();
        }
        if (bolt.timer >= bolt.duration) {
          bolt.phase = 'fading';
          bolt.timer = 0;
          bolt.duration = 0.22;
        }
      } else if (bolt.phase === 'fading') {
        if (bolt.timer >= bolt.duration) {
          bolt.active = false;
        }
      }
    }
  }

  // ==================== ATTACK 3: INSTANT ADVANCING STORM ORB SHIELD WALL ====================

  private startStormOrbs(boss: BossState, callbacks: ThorBehaviorCallbacks): void {
    const isP2 = this.state === 'PHASE_2';
    const count = isP2 ? 3 : 2;
    // Spawns directly in front of Thor as a live protective lightning shield wall!
    const shieldStartX = boss.x - 135;
    const ys = isP2 ? [118, 260, 402] : [148, 368];

    for (let i = 0; i < this.stormOrbs.length; i++) {
      const orb = this.stormOrbs[i];
      if (i < count) {
        orb.active = true;
        orb.x = shieldStartX;
        orb.y = ys[i];
        orb.targetX = shieldStartX;
        orb.targetY = ys[i];
        orb.radius = 23;
        orb.maxHp = isP2 ? 72 : 60;
        orb.hp = orb.maxHp;
        orb.hitFlashTimer = 0;
        orb.age = 0;
        orb.maxAge = 8.5;
        orb.discharging = true; // INSTANT live electric shield barrier!
      } else {
        orb.active = false;
      }
    }

    this.orbChainActive = true;
    this.orbChainDischarge = 1;
    this.shieldWallActive = true;
    this.shieldWallFlashTimer = 0.12;
    this.orbSummonAge = 0;
    this.signatureCastTimer = 0.65; // Thor holds slam pose briefly, then can act while shield advances!
    callbacks.onStormOrbsSummon();
    callbacks.addShake(5);
    callbacks.spawnExplosion(shieldStartX, boss.y, '#6cf4ff', 14);
  }

  private updateStormOrbs(
    dt: number,
    player: PlayerState,
    callbacks: ThorBehaviorCallbacks
  ): void {
    const isP2 = this.state === 'PHASE_2';
    const advanceSpeed = isP2 ? 98 : 76; // Moves closer horizontally toward the player!
    const activeOrbs: ThorStormOrb[] = [];

    for (const orb of this.stormOrbs) {
      if (!orb.active) continue;
      orb.age += dt;
      if (orb.hitFlashTimer > 0) orb.hitFlashTimer = Math.max(0, orb.hitFlashTimer - dt);

      // Advance smoothly leftward as a cohesive vertical shield barrier
      orb.x -= advanceSpeed * dt;
      orb.y = orb.targetY + Math.sin(this.time * 4.5 + orb.pulsePhase) * 8;
      orb.discharging = true;

      // Direct collision with player
      if (Math.hypot(player.x - orb.x, player.y - orb.y) < player.radius + orb.radius * 0.85) {
        callbacks.onDamagePlayer();
      }

      if (orb.x < 72 || orb.age >= orb.maxAge) {
        orb.active = false;
        callbacks.spawnExplosion(orb.x, orb.y, '#66f2ff', 7);
        continue;
      }

      activeOrbs.push(orb);
    }

    if (activeOrbs.length < 2) {
      this.orbChainActive = false;
      this.orbChainDischarge = 0;
      this.shieldWallActive = false;
      return;
    }

    // INSTANT live electric shield barrier between active orbs!
    this.orbChainActive = true;
    this.orbChainDischarge = 1;
    this.shieldWallActive = true;

    for (let i = 0; i < activeOrbs.length - 1; i++) {
      const a = activeOrbs[i];
      const b = activeOrbs[i + 1];
      const d = distPointToSegment(player.x, player.y, a.x, a.y, b.x, b.y);
      if (d < player.radius + 10) {
        callbacks.onDamagePlayer();
        break;
      }
    }
  }

  /** Shoot the Storm Orbs themselves to shatter them and drop Thor's shield! */
  public tryDamageStormOrbAt(
    x: number,
    y: number,
    radius: number,
    damage: number,
    callbacks: ThorBehaviorCallbacks
  ): boolean {
    for (const orb of this.stormOrbs) {
      if (!orb.active) continue;
      if (Math.hypot(x - orb.x, y - orb.y) <= orb.radius + radius) {
        orb.hp -= damage;
        orb.hitFlashTimer = 0.08;
        callbacks.spawnHitSparks(x, y, '#96f7ff', 4);
        if (orb.hp <= 0) {
          orb.active = false;
          callbacks.spawnExplosion(orb.x, orb.y, '#6cf4ff', 14);
          callbacks.spawnFloatingText(orb.x, orb.y - 16, 'SHIELD BREAK! +180', '#5ef2ff', 1.12);
          callbacks.addShake(5);
          callbacks.onStormOrbDestroyed(180, 32, orb.x, orb.y);
        } else {
          callbacks.onStormOrbDamaged();
        }
        return true;
      }
    }
    return false;
  }

  /** Shred active Storm Orbs caught in the player's Super Mega-Beam! */
  public applySuperBeamToStormOrbs(
    playerX: number,
    playerY: number,
    beamHalfH: number,
    damage: number,
    callbacks: ThorBehaviorCallbacks
  ): void {
    for (const orb of this.stormOrbs) {
      if (!orb.active || orb.x + orb.radius < playerX) continue;
      if (Math.abs(orb.y - playerY) <= beamHalfH + orb.radius) {
        orb.hp -= damage;
        orb.hitFlashTimer = 0.08;
        callbacks.spawnHitSparks(orb.x, orb.y, '#96f7ff', 4);
        if (orb.hp <= 0) {
          orb.active = false;
          callbacks.spawnExplosion(orb.x, orb.y, '#6cf4ff', 14);
          callbacks.spawnFloatingText(orb.x, orb.y - 16, 'SHIELD BREAK! +180', '#5ef2ff', 1.12);
          callbacks.addShake(5);
          callbacks.onStormOrbDestroyed(180, 32, orb.x, orb.y);
        } else {
          callbacks.onStormOrbDamaged();
        }
      }
    }
  }

  /** Blocks incoming player bullets that hit the live lightning shield wall between active Storm Orbs! */
  public tryBlockShotByShieldWall(
    x: number,
    y: number,
    radius: number,
    callbacks: ThorBehaviorCallbacks
  ): boolean {
    if (!this.shieldWallActive) return false;
    const activeOrbs = this.stormOrbs.filter((o) => o.active);
    if (activeOrbs.length < 2) return false;

    for (let i = 0; i < activeOrbs.length - 1; i++) {
      const a = activeOrbs[i];
      const b = activeOrbs[i + 1];
      const d = distPointToSegment(x, y, a.x, a.y, b.x, b.y);
      if (d <= radius + 12) {
        this.shieldWallFlashTimer = 0.08;
        callbacks.spawnHitSparks(x, y, '#7cf7ff', 4);
        callbacks.onStormShieldBlock(x, y);
        return true;
      }
    }
    return false;
  }

  // ==================== ATTACK 4 (PHASE 2): GRAB SURROUNDING LIGHTNING & THROW STRAIGHT (NO TRACKING!) ====================

  private startLightningJavelinCombo(
    boss: BossState,
    player: PlayerState,
    callbacks: ThorBehaviorCallbacks
  ): void {
    // 2 crisp sequential grabs & straight throws in Phase 2!
    this.spearComboRemaining = 2;
    this.spearComboDelay = 0;
    this.spawnGrabbedLightningSpear(boss, player, callbacks);
  }

  private spawnGrabbedLightningSpear(
    boss: BossState,
    player: PlayerState,
    callbacks: ThorBehaviorCallbacks
  ): void {
    const slot = this.lightningSpears.find((s) => !s.active);
    if (!slot) return;

    const scale = this.bossScale;
    // Thor's clenched left/front fist grabs an arc straight out of his surrounding lightning aura!
    const fistX = boss.x + 42 * scale;
    const fistY = boss.y - 12 * scale;

    // Lock player's CURRENT position at the moment of grab — NEVER tracks after locking!
    const lockedX = player.x;
    const lockedY = Math.max(56, Math.min(PLAY_FLOOR_Y - 46, player.y));
    const ang = Math.atan2(lockedY - fistY, lockedX - fistX);

    slot.active = true;
    slot.phase = 'grabbing';
    slot.originX = fistX;
    slot.originY = fistY;
    slot.x = fistX;
    slot.y = fistY;
    slot.lockedTargetX = lockedX;
    slot.lockedTargetY = lockedY;
    slot.angle = ang;
    slot.vx = Math.cos(ang) * 790;
    slot.vy = Math.sin(ang) * 790;
    slot.grabProgress = 0;
    slot.length = 98;
    slot.age = 0;
    slot.seed = Math.random() * 1000;

    this.spearComboRemaining = Math.max(0, this.spearComboRemaining - 1);
    this.eyeFlashIntensity = 1.0;
    callbacks.onLightningGrab();
    callbacks.spawnHitSparks(fistX, fistY, '#6cf4ff', 9);
  }

  private updateLightningSpears(
    dt: number,
    boss: BossState,
    player: PlayerState,
    callbacks: ThorBehaviorCallbacks
  ): void {
    const scale = this.bossScale;

    if (this.spearComboRemaining > 0) {
      const anyGrabbing = this.lightningSpears.some((s) => s.active && s.phase === 'grabbing');
      if (!anyGrabbing) {
        this.spearComboDelay -= dt;
        if (this.spearComboDelay <= 0) {
          this.spawnGrabbedLightningSpear(boss, player, callbacks);
        }
      }
    }

    for (const spear of this.lightningSpears) {
      if (!spear.active) continue;
      spear.age += dt;

      if (spear.phase === 'grabbing') {
        const grabDur = 0.46;
        spear.grabProgress = Math.min(1, spear.grabProgress + dt / grabDur);
        spear.originX = boss.x + 42 * scale;
        spear.originY = boss.y - 12 * scale;
        spear.x = spear.originX;
        spear.y = spear.originY;
        // Keep angle locked strictly onto the FIXED snapshot target (never updates to player's new position!)
        spear.angle = Math.atan2(spear.lockedTargetY - spear.y, spear.lockedTargetX - spear.x);

        if (spear.grabProgress >= 1) {
          spear.phase = 'flying';
          const speed = 790;
          spear.vx = Math.cos(spear.angle) * speed;
          spear.vy = Math.sin(spear.angle) * speed;
          this.spearThrowAnimTimer = 0.28;
          this.spearComboDelay = 0.44;
          callbacks.onLightningThrow();
          callbacks.addShake(6);
          callbacks.spawnExplosion(spear.x, spear.y, '#7cf7ff', 10);
        }
        continue;
      }

      // Straight-line non-tracking flight!
      spear.x += spear.vx * dt;
      spear.y += spear.vy * dt;

      // Trail sparks
      if (Math.random() < 0.65) {
        callbacks.spawnParticle({
          x: spear.x - Math.cos(spear.angle) * 28,
          y: spear.y - Math.sin(spear.angle) * 28,
          vx: (Math.random() - 0.5) * 60,
          vy: (Math.random() - 0.5) * 60,
          size: 4 + Math.random() * 3.5,
          life: 0.2,
          color: Math.random() < 0.6 ? '#70f5ff' : '#fff7b0',
          shape: 'spark',
        });
      }

      // Line-segment collision along the flying spear shaft!
      const tailX = spear.x - Math.cos(spear.angle) * spear.length;
      const tailY = spear.y - Math.sin(spear.angle) * spear.length;
      const dist = distPointToSegment(player.x, player.y, tailX, tailY, spear.x, spear.y);
      if (dist < player.radius + 11) {
        callbacks.onDamagePlayer();
      }

      if (
        spear.x < -120 ||
        spear.x > VIRTUAL_WIDTH + 120 ||
        spear.y < -120 ||
        spear.y > VIRTUAL_HEIGHT + 120
      ) {
        spear.active = false;
      }
    }
  }

  // ==================== ATTACK 5 (PHASE 2): BIFROST STORM BEAM (GUIDED BY MJÖLNIR!) ====================

  private getHammerHeadWorldPos(boss: BossState): { x: number; y: number; angle: number } {
    const scale = this.bossScale;
    const spriteAngle = this.armAngle - 0.289;
    const elevY = -Math.max(0, spriteAngle) * 3.8;
    const elevX = Math.max(0, spriteAngle) * 1.4;
    const shoulderX = boss.x + boss.poseOffsetX + (-63.4 + elevX) * scale;
    const shoulderY = boss.y + boss.poseOffsetY + (-64.9 + elevY) * scale;
    const beamAngle = Math.PI / 2 + this.armAngle + 0.015;
    const tipDist = 136 * scale;
    return {
      x: shoulderX + Math.cos(beamAngle) * tipDist,
      y: shoulderY + Math.sin(beamAngle) * tipDist,
      angle: beamAngle,
    };
  }

  private clampBifrostAngle(rawAngle: number): number {
    let a = rawAngle;
    if (a < 0) a += Math.PI * 2;
    return Math.max(Math.PI - 0.46, Math.min(Math.PI + 0.46, a));
  }

  private startBifrostBeam(
    boss: BossState,
    player: PlayerState,
    callbacks: ThorBehaviorCallbacks
  ): void {
    const beam = this.bifrostBeam;
    const scale = this.bossScale;
    const shoulderX = boss.x - 68.9 * scale;
    const shoulderY = boss.y - 55.9 * scale;
    const aimAngle = this.clampBifrostAngle(Math.atan2(player.y - shoulderY, player.x - shoulderX));

    this.bifrostTargetAngle = aimAngle;
    this.bifrostSweepDir = aimAngle > Math.PI ? -1 : 1;

    const head = this.getHammerHeadWorldPos(boss);
    beam.active = true;
    beam.originX = head.x;
    beam.originY = head.y;
    beam.y = head.y;
    beam.angle = aimAngle;
    beam.height = 46;
    beam.phase = 'telegraph';
    beam.timer = 0;
    beam.duration = 0.85;
    callbacks.onBifrostCharge();
  }

  private updateBifrostBeam(
    dt: number,
    boss: BossState,
    player: PlayerState,
    callbacks: ThorBehaviorCallbacks
  ): void {
    const beam = this.bifrostBeam;
    if (!beam.active) return;

    const scale = this.bossScale;
    const shoulderX = boss.x + boss.poseOffsetX - 68.9 * scale;
    const shoulderY = boss.y + boss.poseOffsetY - 55.9 * scale;
    beam.timer += dt;

    if (beam.phase === 'telegraph') {
      // Guide Mjölnir smoothly toward player during first 55% of telegraph, then lock cleanly!
      if (beam.timer < beam.duration * 0.55) {
        const desiredAngle = this.clampBifrostAngle(
          Math.atan2(player.y - shoulderY, player.x - shoulderX)
        );
        this.bifrostTargetAngle += (desiredAngle - this.bifrostTargetAngle) * Math.min(1, dt * 6);
      }
      if (beam.timer >= beam.duration) {
        beam.phase = 'firing';
        beam.timer = 0;
        beam.duration = 0.95;
        this.lightningFlashAlpha = Math.max(this.lightningFlashAlpha, 0.34);
        callbacks.addShake(9);
        callbacks.onBifrostFire();
      }
    } else if (beam.phase === 'firing') {
      // Smoothly sweep Mjölnir while firing so Thor visibly steers/guides the colorful ray with his hammer!
      const sweepSpeed = 0.34;
      this.bifrostTargetAngle = this.clampBifrostAngle(
        this.bifrostTargetAngle + this.bifrostSweepDir * sweepSpeed * dt
      );
      if (beam.timer >= beam.duration) {
        beam.phase = 'fading';
        beam.timer = 0;
        beam.duration = 0.25;
      }
    } else if (beam.phase === 'fading') {
      if (beam.timer >= beam.duration) {
        beam.active = false;
      }
    }

    const head = this.getHammerHeadWorldPos(boss);
    beam.originX = head.x;
    beam.originY = head.y;
    beam.y = head.y;
    beam.angle = head.angle;

    if (beam.phase === 'firing') {
      const endX = beam.originX + Math.cos(beam.angle) * 1150;
      const endY = beam.originY + Math.sin(beam.angle) * 1150;
      const dist = distPointToSegment(player.x, player.y, beam.originX, beam.originY, endX, endY);
      if (dist < beam.height * 0.44 + player.radius * 0.72) {
        callbacks.onDamagePlayer();
      }
    }
  }

  // ==================== PHASE 2 TRANSITION: ALLFATHER'S TEMPEST ====================

  private updatePhase2Transition(
    dt: number,
    boss: BossState,
    callbacks: ThorBehaviorCallbacks
  ): void {
    this.transitionTime += dt;
    const t = this.transitionTime;

    boss.x = 790;
    this.eyeFlashIntensity = 1.0;

    // 4 HARD THUNDERBOLT STRIKES slamming directly onto Thor's raised Mjölnir during Phase 2 awakening!
    const hammerStrikeTimes = [0.1, 0.56, 1.08, 1.56];
    if (
      this.nextTransitionStrikeIdx < hammerStrikeTimes.length &&
      t >= hammerStrikeTimes[this.nextTransitionStrikeIdx]
    ) {
      this.nextTransitionStrikeIdx += 1;
      this.hammerStrikeBoltAlpha = 1.0;
      this.hammerStrikeFlash = 1.0;
      this.lightningFlashAlpha = Math.max(this.lightningFlashAlpha, 0.62);
      callbacks.addShake(11);
      callbacks.onPhase2HammerStrike();

      const head = this.getHammerHeadWorldPos(boss);
      callbacks.spawnExplosion(head.x, head.y, '#6cf4ff', 18);
      callbacks.spawnHitSparks(head.x, head.y, '#ffffff', 12);
    }

    if (t < SKY_CALL_END) {
      const p = easeInOutCubic(t / SKY_CALL_END);
      boss.y = lerp(boss.baseY, boss.baseY - 30, p);
      this.skyDarken = lerp(0, 0.55, p);
      this.stormIntensity = lerp(0, 0.5, p);
      this.runeGlow = lerp(0.5, 1.0, p);

      if (Math.random() < 0.75) {
        callbacks.spawnParticle({
          x: boss.x + (Math.random() - 0.5) * 90,
          y: boss.y - 160 + Math.random() * 220,
          vx: (Math.random() - 0.5) * 60,
          vy: 140 + Math.random() * 140,
          size: 5 + Math.random() * 4,
          life: 0.32,
          color: Math.random() < 0.6 ? '#6cf4ff' : '#ffffff',
          shape: 'spark',
        });
      }
    } else if (t < BIFROST_SURGE_END) {
      if (!this.laughPlayed) {
        this.laughPlayed = true;
        callbacks.onPhase2Laugh();
      }
      const p = easeInOutCubic((t - SKY_CALL_END) / (BIFROST_SURGE_END - SKY_CALL_END));
      boss.y = boss.baseY - 30 + Math.sin(t * 28) * 3;
      this.skyDarken = lerp(0.55, 1.0, p);
      this.bifrostGlow = lerp(0, 1.0, p);
      this.stormIntensity = lerp(0.5, 1.0, p);
      this.bossScale = lerp(THOR_PHASE1_SCALE, THOR_PHASE2_SCALE, easeOutBack(p));
      this.runeGlow = 1.0;

      if (!boss.immortal) {
        boss.maxHp = THOR_PHASE2_HP;
        boss.hp = Math.round(lerp(0, THOR_PHASE2_HP * 0.65, p));
      }

      if (Math.random() < 0.85) {
        const prismColors = ['#ff5e6c', '#ffd447', '#63f599', '#5ef2ff', '#a87dff'];
        callbacks.spawnParticle({
          x: 420 + Math.random() * 340,
          y: 180 + Math.random() * 180,
          vx: 160 + Math.random() * 120,
          vy: (Math.random() - 0.5) * 90,
          size: 5 + Math.random() * 4.5,
          life: 0.38,
          color: prismColors[Math.floor(Math.random() * prismColors.length)],
          shape: 'star',
        });
      }
    } else {
      const p = clamp01((t - BIFROST_SURGE_END) / (TRANSITION_DURATION - BIFROST_SURGE_END));
      if (!this.burstPlayed) {
        this.burstPlayed = true;
        this.lightningFlashAlpha = 0.72;
        callbacks.setFlashAlpha(0.45);
        callbacks.addShake(15);
        callbacks.onPhase2Burst();
        callbacks.spawnExplosion(boss.x, boss.y, '#6cf4ff', 28);
        callbacks.spawnExplosion(boss.x, boss.y, '#ffe55c', 18);
      }
      this.shockwaveProgress = p;
      boss.y = lerp(boss.baseY - 30, boss.baseY, easeInOutCubic(p));
      this.bossScale = THOR_PHASE2_SCALE;
      this.skyDarken = 1.0;
      this.bifrostGlow = 1.0;
      this.stormIntensity = 1.0;

      if (!boss.immortal) {
        boss.maxHp = THOR_PHASE2_HP;
        boss.hp = Math.round(lerp(THOR_PHASE2_HP * 0.65, THOR_PHASE2_HP, easeInOutCubic(p)));
      }
    }

    this.syncMjolnirHandPosition(boss);

    if (t >= TRANSITION_DURATION) {
      this.state = 'PHASE_2';
      this.bossScale = THOR_PHASE2_SCALE;
      this.skyDarken = 1.0;
      this.bifrostGlow = 1.0;
      this.stormIntensity = 1.0;
      this.shockwaveProgress = 0;
      this.signatureCooldown = 0.85;
      boss.phase = 2;
      boss.isTransitioning = false;
      boss.enraged = true;
      if (!boss.immortal) {
        boss.maxHp = THOR_PHASE2_HP;
        boss.hp = THOR_PHASE2_HP;
      }
      callbacks.onPhase2Complete();
    }
  }

  private getAnimState(): ThorAnimState {
    if (this.state === 'TRANSITIONING') return 'PHASE_2_TRANSITION';
    if (this.bifrostBeam.active) {
      return this.bifrostBeam.phase === 'telegraph' ? 'BIFROST_CHARGE' : 'BIFROST_FIRE';
    }
    if (this.lightningSpears.some((s) => s.active && s.phase === 'grabbing')) {
      return 'LIGHTNING_GRAB';
    }
    if (this.spearThrowAnimTimer > 0) {
      return 'LIGHTNING_THROW';
    }
    if (this.mjolnir.phase === 'telegraph') return 'MJOLNIR_WINDUP';
    if (this.mjolnir.phase !== 'held') return 'MJOLNIR_THROW';
    if (this.activeSignature === 'skyfall_lightning' || this.skyfallBolts.some((b) => b.active)) {
      return 'SKYFALL_CAST';
    }
    if (this.activeSignature === 'storm_orbs' && this.signatureCastTimer > 0) {
      return 'ORB_SUMMON';
    }
    return 'IDLE';
  }

  public getRenderState(): ThorRenderState {
    let subPhase: ThorRenderState['subPhase'] = 'phase1';
    if (this.state === 'PHASE_2') {
      subPhase = 'phase2';
    } else if (this.state === 'TRANSITIONING') {
      if (this.transitionTime < SKY_CALL_END) subPhase = 'sky_call';
      else if (this.transitionTime < BIFROST_SURGE_END) subPhase = 'bifrost_surge';
      else subPhase = 'thunder_burst';
    }

    const animState = this.getAnimState();
    const useArticulatedArm = true; // Always use smooth articulated inked right-arm rig (zero sprite-swap pops!)

    return {
      state: this.state,
      transitionTime: this.transitionTime,
      transitionProgress:
        this.state === 'PHASE_2'
          ? 1
          : this.state === 'PHASE_1'
            ? 0
            : clamp01(this.transitionTime / TRANSITION_DURATION),
      subPhase,
      bossScale: this.bossScale,
      stormIntensity: this.stormIntensity,
      bifrostGlow: this.bifrostGlow,
      skyDarken: this.skyDarken,
      lightningFlashAlpha: this.lightningFlashAlpha,
      hammerStrikeBoltAlpha: this.hammerStrikeBoltAlpha,
      hammerStrikeFlash: this.hammerStrikeFlash,
      shockwaveProgress: this.shockwaveProgress,
      animState,
      armAngle: this.armAngle,
      useArticulatedArm,
      hammerHeld: this.mjolnir.phase === 'held' || this.mjolnir.phase === 'telegraph',
      mjolnir: { ...this.mjolnir },
      skyfallBolts: this.skyfallBolts,
      stormOrbs: this.stormOrbs,
      orbChainActive: this.orbChainActive,
      orbChainDischarge: this.orbChainDischarge,
      shieldWallActive: this.shieldWallActive,
      shieldWallFlashTimer: this.shieldWallFlashTimer,
      lightningSpears: this.lightningSpears,
      bifrostBeam: { ...this.bifrostBeam },
      runeGlow: this.runeGlow,
      eyeFlashIntensity: this.eyeFlashIntensity,
      hoverOffsetY: this.hoverOffsetY,
    };
  }
}
