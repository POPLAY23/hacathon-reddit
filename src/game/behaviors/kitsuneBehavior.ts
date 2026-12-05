import {
  BossState,
  KitsunePhaseState,
  KitsuneRenderState,
  KitsuneTailTip,
  Particle,
  PlayerState,
  VIRTUAL_HEIGHT,
} from '../types';

export const KITSUNE_MOON_X = 298;
export const KITSUNE_MOON_Y = 104;
export const KITSUNE_PHASE1_SCALE = 0.95;
export const KITSUNE_PHASE2_SCALE = 1.09;
export const KITSUNE_ENDLESS_PHASE2_DAMAGE = 10000;

const TRANSITION_DURATION = 2.4;
const LANTERN_LINK_END = 0.8;
const LUNAR_SHIFT_END = 1.5;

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
  private lanternSparkAccum = 0;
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

  // Targeted Tail Energy Ray state
  private tailRayPhase: 'idle' | 'telegraph' | 'active' = 'idle';
  private tailRayTimer = 0;
  private tailRayCooldown = 3.2;
  private tailRayAnchorIdx = 0;
  private tailRayOriginX = 760;
  private tailRayOriginY = 180;
  private tailRayAngle = Math.PI;
  private tailRayWidth = 34;

  constructor() {
    this.tailTips = this.createTailTips();
    this.bitePhase = 'idle';
    this.biteTimer = 0;
    this.biteCooldown = 0.8;
    this.biteLungeX = 0;
    this.biteDealtHit = false;
    this.tailRayPhase = 'idle';
    this.tailRayTimer = 0;
    this.tailRayCooldown = 3.2;
    this.tailRayAngle = Math.PI;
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
    this.lanternSparkAccum = 0;
    this.tailFlameAccum = 0;
    this.tailTips = this.createTailTips();
    this.bitePhase = 'idle';
    this.biteTimer = 0;
    this.biteCooldown = 0.8;
    this.biteLungeX = 0;
    this.biteDealtHit = false;
    this.tailRayPhase = 'idle';
    this.tailRayTimer = 0;
    this.tailRayCooldown = 3.2;
    this.tailRayAngle = Math.PI;

    // Grounded calmly on the shrine pedestal on the right
    boss.x = 785;
    boss.baseY = VIRTUAL_HEIGHT * 0.57;
    boss.y = boss.baseY;
    this.syncLanternAndTails(boss);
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
    this.bitePhase = 'idle';
    this.biteLungeX = 0;
    this.tailRayPhase = 'idle';
    this.tailRayCooldown = 2.6;

    // Ground cleanly on pedestal and play echoing wolf/kitsune howl
    boss.y = boss.baseY;
    cb.addShake(6);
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
    this.lanternSway = Math.sin(this.time * (this.state === 'PHASE_2' ? 3.8 : 2.4)) * (this.state === 'PHASE_2' ? 0.14 : 0.08);

    this.syncLanternAndTails(boss);

    if (this.state === 'TRANSITIONING') {
      this.updateTransition(dt, boss, cb);
      return;
    }

    if (!boss.defeated) {
      this.updateBiteAttack(dt, boss, player, cb);
      this.updateTailEnergyRay(dt, boss, player, cb);
    } else {
      this.bitePhase = 'idle';
      this.biteLungeX = 0;
      this.tailRayPhase = 'idle';
    }

    if (this.state === 'PHASE_2') {
      // Decay residual shockwave if any
      if (this.shockwaveProgress > 0 && this.shockwaveProgress < 1) {
        this.shockwaveProgress = Math.min(1, this.shockwaveProgress + dt * 2.0);
        if (this.shockwaveProgress >= 1) this.shockwaveProgress = 0;
      }

      // Emit ambient pink-gold kitsunebi embers from the blazing spirit tails & lantern
      this.tailFlameAccum += dt;
      if (this.tailFlameAccum >= 0.09) {
        this.tailFlameAccum = 0;
        const activeTips = this.tailTips.filter((t) => t.active);
        if (activeTips.length > 0) {
          const tip = activeTips[Math.floor(Math.random() * activeTips.length)];
          cb.spawnParticle({
            x: tip.x + (Math.random() - 0.5) * 18,
            y: tip.y + (Math.random() - 0.5) * 18,
            vx: -24 - Math.random() * 42,
            vy: -38 - Math.random() * 48,
            size: 4 + Math.random() * 4,
            life: 0.45 + Math.random() * 0.3,
            color: Math.random() < 0.55 ? '#ff7ce5' : '#ffe680',
            shape: 'spark',
            outline: false,
          });
        }
      }

      // Update shootable glowing tail-tip timers & respawns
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

  private updateTransition(dt: number, boss: BossState, cb: KitsuneBehaviorCallbacks): void {
    this.transitionTime += dt;
    const t = this.transitionTime;

    if (t < LANTERN_LINK_END) {
      // 0.0s - 0.8s: Wolf rears back howling, lantern flares & energy streams into wolf + moon!
      const p = clamp01(t / LANTERN_LINK_END);
      const eased = easeInOutCubic(p);

      this.howlTilt = Math.sin(p * Math.PI * 0.85);
      this.lanternGlow = lerp(0.0, 1.0, eased);
      this.lanternAlpha = 1.0;
      this.lanternScale = 1.0 + Math.sin(p * Math.PI) * 0.14;
      this.lanternAbsorbIntensity = eased;
      this.lanternBeamIntensity = Math.sin(clamp01((p - 0.1) / 0.9) * Math.PI * 0.85);
      this.bossScale = KITSUNE_PHASE1_SCALE;
      this.moonScale = 1.0 + eased * 0.08;
      this.moonGoldFactor = eased * 0.18;
      this.plumSkyFactor = eased * 0.15;
      this.petalStormIntensity = eased * 0.25;
      this.useSpiritForm = false;
      this.shockwaveProgress = 0;

      if (Math.random() < 0.35) {
        cb.addShake(3.5);
      }

      // Golden-pink spirit energy sucked directly FROM the lantern INTO the wolf's chest/head!
      this.lanternSparkAccum += dt;
      if (this.lanternSparkAccum >= 0.03) {
        this.lanternSparkAccum = 0;
        const targetX = boss.x - 36 * this.bossScale + (Math.random() - 0.5) * 44;
        const targetY = boss.y - 44 * this.bossScale + (Math.random() - 0.5) * 44;
        const travel = 0.28 + Math.random() * 0.12;
        cb.spawnParticle({
          x: this.lanternWorldX + (Math.random() - 0.5) * 20,
          y: this.lanternWorldY + (Math.random() - 0.5) * 20,
          vx: (targetX - this.lanternWorldX) / travel,
          vy: (targetY - this.lanternWorldY) / travel - 20,
          size: 5 + Math.random() * 4.5,
          life: travel,
          color: Math.random() < 0.5 ? '#ffe375' : '#ff7ae2',
          shape: 'star',
          outline: true,
        });
      }

      // Swirling pink-gold spiritual energy particles streaming upward along curved arc into the moon
      this.streamParticleAccum += dt;
      if (this.streamParticleAccum >= 0.036) {
        this.streamParticleAccum = 0;
        const travel = 0.38 + Math.random() * 0.14;
        const dx = KITSUNE_MOON_X - this.lanternWorldX;
        const dy = KITSUNE_MOON_Y - this.lanternWorldY;
        cb.spawnParticle({
          x: this.lanternWorldX + (Math.random() - 0.5) * 16,
          y: this.lanternWorldY + (Math.random() - 0.5) * 16,
          vx: dx / travel + (Math.random() - 0.5) * 60,
          vy: dy / travel - 70 + (Math.random() - 0.5) * 50,
          size: 5 + Math.random() * 5,
          life: travel,
          color: Math.random() < 0.55 ? '#ff8ae2' : '#ffe885',
          shape: Math.random() < 0.5 ? 'star' : 'circle',
          outline: true,
        });
      }
    } else if (t < LUNAR_SHIFT_END) {
      // 0.8s - 1.5s: Wolf drains the lantern completely until it dissolves & disappears, while the moon shifts to 1.5x gold!
      const p = clamp01((t - LANTERN_LINK_END) / (LUNAR_SHIFT_END - LANTERN_LINK_END));
      const eased = easeInOutCubic(p);

      this.howlTilt = lerp(0.45, 0.18, eased);
      this.lanternGlow = 1.0;
      this.lanternAlpha = Math.max(0, 1 - eased * 1.15);
      this.lanternScale = Math.max(0, 1 - eased);
      this.lanternAbsorbIntensity = Math.max(0, 1 - p * 0.65);
      this.lanternBeamIntensity = Math.max(0, 1 - p * 1.15);
      this.moonScale = lerp(1.08, 1.5, eased);
      this.moonGoldFactor = lerp(0.18, 1.0, eased);
      this.plumSkyFactor = lerp(0.15, 1.0, eased);
      this.petalStormIntensity = lerp(0.25, 1.0, eased);
      this.bossScale = KITSUNE_PHASE1_SCALE;
      this.useSpiritForm = false;
      this.shockwaveProgress = 0;

      // Rapid absorption wisps pulling the vanishing lantern's final energy into the wolf
      if (this.lanternAlpha > 0.05) {
        this.lanternSparkAccum += dt;
        if (this.lanternSparkAccum >= 0.025) {
          this.lanternSparkAccum = 0;
          const targetX = boss.x - 28 * this.bossScale;
          const targetY = boss.y - 36 * this.bossScale;
          const travel = 0.22 + Math.random() * 0.1;
          cb.spawnParticle({
            x: this.lanternWorldX + (Math.random() - 0.5) * 18 * this.lanternScale,
            y: this.lanternWorldY + (Math.random() - 0.5) * 18 * this.lanternScale,
            vx: (targetX - this.lanternWorldX) / travel,
            vy: (targetY - this.lanternWorldY) / travel,
            size: 5.5 + Math.random() * 4,
            life: travel,
            color: Math.random() < 0.5 ? '#fff2a6' : '#ff8ae2',
            shape: 'circle',
            outline: true,
          });
        }
      }

      if (Math.random() < 0.3) {
        cb.addShake(4.5);
      }
    } else if (t < TRANSITION_DURATION) {
      // 1.5s - 2.4s: Lantern is completely gone (absorbed!) — Transformation Burst into 9-tailed spirit Kitsune!
      const p = clamp01((t - LUNAR_SHIFT_END) / (TRANSITION_DURATION - LUNAR_SHIFT_END));

      if (!this.transformBurstPlayed) {
        this.transformBurstPlayed = true;
        this.useSpiritForm = true;
        cb.setFlashAlpha(0.68);
        cb.addShake(12);
        cb.onTransformBurst();
        cb.spawnExplosion(boss.x - 10, boss.y - 30, '#ff85e6', 28);
        cb.spawnExplosion(this.lanternWorldX, this.lanternWorldY, '#ffe678', 16);
      }

      this.howlTilt = Math.max(0, 0.18 * (1 - p * 2.5));
      this.lanternGlow = 0;
      this.lanternAlpha = 0;
      this.lanternScale = 0;
      this.lanternAbsorbIntensity = 0;
      this.lanternBeamIntensity = 0;
      this.moonScale = 1.5;
      this.moonGoldFactor = 1.0;
      this.plumSkyFactor = 1.0;
      this.petalStormIntensity = 1.0;
      this.useSpiritForm = true;
      this.bossScale = lerp(KITSUNE_PHASE1_SCALE, KITSUNE_PHASE2_SCALE, easeOutBack(p));
      this.shockwaveProgress = clamp01(p * 1.15);

      // In Boss Hunt, refill Kitsune's HP smoothly to half max HP (5,000) during the transformation burst!
      if (!boss.immortal) {
        const halfHp = Math.round(boss.maxHp * 0.5);
        boss.hp = Math.round(lerp(0, halfHp, easeInOutCubic(p)));
      }
    } else {
      // 2.4s: Return to active Phase 2 combat (lantern stays gone!)
      this.state = 'PHASE_2';
      this.transitionTime = TRANSITION_DURATION;
      this.howlTilt = 0;
      this.lanternGlow = 0;
      this.lanternAlpha = 0;
      this.lanternScale = 0;
      this.lanternAbsorbIntensity = 0;
      this.lanternBeamIntensity = 0;
      this.moonScale = 1.5;
      this.moonGoldFactor = 1.0;
      this.plumSkyFactor = 1.0;
      this.petalStormIntensity = 1.0;
      this.useSpiritForm = true;
      this.bossScale = KITSUNE_PHASE2_SCALE;
      this.shockwaveProgress = 0;
      boss.enraged = true;
      if (!boss.immortal) {
        boss.hp = Math.round(boss.maxHp * 0.5);
      }

      // Activate shootable glowing spirit-flame tail-tips!
      for (const tip of this.tailTips) {
        tip.active = true;
        tip.hp = tip.maxHp;
        tip.hitFlashTimer = 0;
        tip.respawnTimer = 0;
      }
      this.syncLanternAndTails(boss);

      cb.addShake(10);
      cb.onTransformBurst();
      cb.onPhase2Complete();
    }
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
      const dist = Math.hypot(cx - tip.x, cy - tip.y);
      if (dist <= tip.radius + cr + 4) {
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
      if (Math.abs(tip.y - playerY) <= beamHalfH + tip.radius + 6) {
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
    cb.spawnHitSparks(hitX, hitY, '#ff8ae2', 6);
    cb.onTailTipDamaged();

    if (tip.hp <= 0) {
      tip.active = false;
      tip.respawnTimer = 5.0;
      const bonusDamage = 180;
      const superBonus = 40;
      cb.spawnExplosion(tip.x, tip.y, '#ff7ae2', 18);
      cb.spawnFloatingText(tip.x - 10, tip.y - 14, `+${bonusDamage} TAIL CRIT!`, '#ff8ae2', 1.15);
      cb.addShake(6);
      cb.onTailTipDestroyed(bonusDamage, superBonus, tip.x, tip.y);
    }
  }

  private syncLanternAndTails(boss: BossState): void {
    // Hanging iron lantern hangs directly from the wolf/kitsune's jaw on the left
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

    const anchor = TAIL_TIP_OFFSETS[this.tailRayAnchorIdx % TAIL_TIP_OFFSETS.length];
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
      // Trigger bite whenever the player flies close to Kitsune's jaws!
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
      this.biteLungeX = lerp(0, 16, easeInOutCubic(t)); // Coils back slightly before snapping!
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

  private updateTailEnergyRay(
    dt: number,
    boss: BossState,
    player: PlayerState,
    cb: KitsuneBehaviorCallbacks
  ): void {
    const TELEGRAPH_DUR = this.state === 'PHASE_2' ? 0.78 : 0.88;
    const ACTIVE_DUR = this.state === 'PHASE_2' ? 0.78 : 0.68;

    if (this.tailRayPhase === 'idle') {
      this.tailRayCooldown -= dt;
      if (this.tailRayCooldown <= 0) {
        // Alternate between upper & mid tail tips so the ray fires dramatically from Kitsune's tails
        this.tailRayAnchorIdx = (this.tailRayAnchorIdx + 1) % 2;
        const anchor = TAIL_TIP_OFFSETS[this.tailRayAnchorIdx];
        this.tailRayOriginX = boss.x + anchor.dx * this.bossScale;
        this.tailRayOriginY = boss.y + anchor.dy * this.bossScale;
        this.tailRayAngle = Math.atan2(player.y - this.tailRayOriginY, player.x - this.tailRayOriginX);
        this.tailRayWidth = this.state === 'PHASE_2' ? 38 : 30;
        this.tailRayPhase = 'telegraph';
        this.tailRayTimer = 0;
        cb.onTailRayCharge();
      }
      return;
    }

    this.tailRayTimer += dt;
    const anchor = TAIL_TIP_OFFSETS[this.tailRayAnchorIdx];
    this.tailRayOriginX = boss.x + anchor.dx * this.bossScale;
    this.tailRayOriginY = boss.y + anchor.dy * this.bossScale;

    if (this.tailRayPhase === 'telegraph') {
      // Fixed locked angle (does NOT follow the player during telegraph!)
      // Charging energy sparks at the firing tail tip
      if (Math.random() < 0.55) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 20 + Math.random() * 24;
        cb.spawnParticle({
          x: this.tailRayOriginX + Math.cos(ang) * dist,
          y: this.tailRayOriginY + Math.sin(ang) * dist,
          vx: -Math.cos(ang) * 90,
          vy: -Math.sin(ang) * 90,
          size: 4 + Math.random() * 3.5,
          life: 0.22,
          color: this.state === 'PHASE_2' ? '#ff8ae2' : '#ffe57f',
          shape: 'spark',
          outline: false,
        });
      }

      if (this.tailRayTimer >= TELEGRAPH_DUR) {
        this.tailRayPhase = 'active';
        this.tailRayTimer = 0;
        cb.onTailRayFire();
        cb.addShake(6);
      }
    } else if (this.tailRayPhase === 'active') {
      // Check point-to-ray distance against player hitbox
      const dx = Math.cos(this.tailRayAngle);
      const dy = Math.sin(this.tailRayAngle);
      const px = player.x - this.tailRayOriginX;
      const py = player.y - this.tailRayOriginY;
      const proj = px * dx + py * dy;
      if (proj > 0 && proj < 1150) {
        const perpDist = Math.abs(px * -dy + py * dx);
        if (perpDist < this.tailRayWidth * 0.44 + player.radius * 0.72) {
          cb.onDamagePlayer();
        }
      }

      if (this.tailRayTimer >= ACTIVE_DUR) {
        this.tailRayPhase = 'idle';
        this.tailRayTimer = 0;
        this.tailRayCooldown = this.state === 'PHASE_2' ? 4.2 : 5.6;
      }
    }
  }

  public getRenderState(): KitsuneRenderState {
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
      tailRayProgress:
        this.tailRayPhase === 'telegraph'
          ? clamp01(this.tailRayTimer / (this.state === 'PHASE_2' ? 0.78 : 0.88))
          : this.tailRayPhase === 'active'
            ? clamp01(this.tailRayTimer / (this.state === 'PHASE_2' ? 0.78 : 0.68))
            : 0,
      tailRayOriginX: this.tailRayOriginX,
      tailRayOriginY: this.tailRayOriginY,
      tailRayAngle: this.tailRayAngle,
      tailRayWidth: this.tailRayWidth,
    };
  }
}
