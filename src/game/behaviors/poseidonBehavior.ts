import {
  BossState,
  Particle,
  PlayerState,
  PoseidonAnimState,
  PoseidonGeyser,
  PoseidonPhaseState,
  PoseidonPlanktonSpec,
  PoseidonRenderState,
  PoseidonTorrentCascade,
  PoseidonVentBubble,
  PoseidonWhirlpool,
  ProjectileShape,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
} from '../types';

export const POSEIDON_REST_X = 690;
export const POSEIDON_REST_Y = 262;
export const POSEIDON_ENTRANCE_START_X = VIRTUAL_WIDTH + 185;
export const POSEIDON_ENTRANCE_DURATION = 1.15;
export const POSEIDON_PHASE2_HP_RATIO = 0.5;
export const POSEIDON_ENDLESS_PHASE2_DAMAGE = 5000;

export const POSEIDON_LEFT_VENT_X = 76;
export const POSEIDON_LEFT_VENT_Y = 304;
export const POSEIDON_RIGHT_VENT_X = 916;
export const POSEIDON_RIGHT_VENT_Y = 332;

const PLAY_FLOOR_Y = VIRTUAL_HEIGHT - 44;
const AWAKEN_DURATION = 1.75;

const WHIRLPOOL_RADIUS = 40;
const WHIRLPOOL_PULL_RADIUS = 175;
const WHIRLPOOL_MAX_HP = 260; // ~10 main bullets (26 dmg each -> right inside 8-12 hits!)

const GEYSER_WARNING_P1 = 0.95;
const GEYSER_WARNING_P2 = 0.76;
const GEYSER_ERUPT_DURATION = 1.5; // Exact 1.5s active eruption column
const GEYSER_WIDTH = 74;

type PoseidonAttackKind = 'whirlpool' | 'tidal_wave' | 'geyser' | 'torrent';

export interface PoseidonParticleRequest {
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

export interface PoseidonProjectileRequest {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  outlineColor: string;
  shape: ProjectileShape;
  sineAmp?: number;
  sineFreq?: number;
}

export interface PoseidonBehaviorCallbacks {
  spawnParticle: (opts: PoseidonParticleRequest) => void;
  spawnExplosion: (x: number, y: number, color: string, count: number) => void;
  spawnHitSparks: (x: number, y: number, color: string, count: number) => void;
  spawnFloatingText: (x: number, y: number, text: string, color: string, scale?: number) => void;
  spawnProjectile: (opts: PoseidonProjectileRequest) => void;
  maybeDropPowerUp: (x: number, y: number, chance: number) => void;
  addSuperCharge: (amount: number) => void;
  addShake: (amount: number) => void;
  setFlashAlpha: (alpha: number) => void;
  onWhirlpoolCast: () => void;
  onWhirlpoolHit: () => void;
  onWhirlpoolBreak: (x: number, y: number) => void;
  onTidalWaveFire: () => void;
  onGeyserWarning: () => void;
  onGeyserErupt: () => void;
  onTorrentCascade: () => void;
  onAwakenStart: () => void;
  onAwakenComplete: () => void;
  onUnderwaterThunder: () => void;
  onDamagePlayer: () => void;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export class PoseidonBehavior {
  private state: PoseidonPhaseState = 'PHASE_1';
  private animState: PoseidonAnimState = 'ENTERING';
  private time = 0;

  private entranceTimer = 0;
  private entranceProgress = 1;
  private awakenTimer = 0;
  private shockwaveProgress = 0;
  private defeatDisintegrate = 0;
  private defeatBubbleAccum = 0;

  // Atmospheric / Phase 2 state
  private abyssDarkness = 0;
  private lightningFlash = 0;
  private lightningX = 480;
  private lightningCooldown = 3.2;
  private runeGlow = 0.38;
  private eyeGlow = 0.48;
  private currentSpeedMult = 1.0;

  // Trident choreography
  private tridentAngle = 0;
  private tridentThrust = 0;
  private tridentGlow = 0;
  private tridentTipX = POSEIDON_REST_X - 135;
  private tridentTipY = POSEIDON_REST_Y + 6;
  private tailCoilPhase = 0;

  // AI rotation loop
  private attackCooldown = 1.35;
  private activeAttack: PoseidonAttackKind | null = null;
  private activeAttackTimer = 0;
  private activeAttackWindup = 0.55;
  private activeAttackDuration = 1.0;
  private activeAttackReleased = false;
  private rotationIndex = 0;
  private geyserTargetToggle = false;
  private ambientTorrentCooldown = 6.5;

  // Pre-allocated underwater hazards & environmental buffers
  private whirlpools: PoseidonWhirlpool[] = [];
  private geysers: PoseidonGeyser[] = [];
  private torrents: PoseidonTorrentCascade[] = [];
  private plankton: PoseidonPlanktonSpec[] = [];
  private ventBubbles: PoseidonVentBubble[] = [];
  private leftVentAccum = 0;
  private rightVentAccum = 0;
  private whirlpoolSparkAccum = 0;

  constructor() {
    this.whirlpools = this.createWhirlpoolPool();
    this.geysers = this.createGeyserPool();
    this.torrents = this.createTorrentPool();
    this.plankton = this.createPlanktonPool();
    this.ventBubbles = this.createVentBubblePool();
  }

  private createWhirlpoolPool(): PoseidonWhirlpool[] {
    return Array.from({ length: 4 }, (_, id) => ({
      id,
      active: false,
      x: 0,
      y: 0,
      vx: -70,
      vy: 0,
      radius: WHIRLPOOL_RADIUS,
      pullRadius: WHIRLPOOL_PULL_RADIUS,
      hp: WHIRLPOOL_MAX_HP,
      maxHp: WHIRLPOOL_MAX_HP,
      hitFlashTimer: 0,
      age: 0,
      spinAngle: 0,
      phase2: false,
    }));
  }

  private createGeyserPool(): PoseidonGeyser[] {
    return Array.from({ length: 4 }, (_, id) => ({
      id,
      active: false,
      x: 240,
      width: GEYSER_WIDTH,
      phase: 'warning',
      timer: 0,
      maxTimer: GEYSER_WARNING_P1,
      age: 0,
      fromVent: false,
    }));
  }

  private createTorrentPool(): PoseidonTorrentCascade[] {
    return Array.from({ length: 3 }, (_, id) => ({
      id,
      active: false,
      x: VIRTUAL_WIDTH + 80,
      y: 36,
      width: 132,
      height: PLAY_FLOOR_Y - 36,
      speed: 118,
      pushForce: 205,
      age: 0,
    }));
  }

  private createPlanktonPool(): PoseidonPlanktonSpec[] {
    return Array.from({ length: 34 }, (_, i) => ({
      x: ((i * 197 + 41) % (VIRTUAL_WIDTH + 40)) - 20,
      y: 34 + ((i * 79 + 23) % (PLAY_FLOOR_Y - 56)),
      size: 1.5 + (i % 4) * 0.85,
      speed: 22 + (i % 5) * 11,
      phase: i * 1.37,
      cyanTint: i % 3 !== 0,
    }));
  }

  private createVentBubblePool(): PoseidonVentBubble[] {
    return Array.from({ length: 36 }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: -55,
      radius: 4,
      life: 0,
      maxLife: 1.8,
      dark: true,
    }));
  }

  public resetForPreview(boss: BossState): void {
    this.resetCommon(boss, false);
    this.entranceProgress = 1;
    this.animState = 'IDLE';
    boss.x = POSEIDON_REST_X;
    boss.baseY = POSEIDON_REST_Y;
    boss.y = POSEIDON_REST_Y;
    this.syncTridentTip(boss);
  }

  public resetForStageStart(boss: BossState): void {
    this.resetCommon(boss, true);
    this.entranceProgress = 0;
    this.entranceTimer = 0;
    this.animState = 'ENTERING';
    boss.x = POSEIDON_ENTRANCE_START_X;
    boss.baseY = POSEIDON_REST_Y;
    boss.y = POSEIDON_REST_Y;
    this.syncTridentTip(boss);
  }

  private resetCommon(boss: BossState, clearEnvParticles: boolean): void {
    this.state = 'PHASE_1';
    this.time = 0;
    this.awakenTimer = 0;
    this.shockwaveProgress = 0;
    this.defeatDisintegrate = 0;
    this.defeatBubbleAccum = 0;

    this.abyssDarkness = 0;
    this.lightningFlash = 0;
    this.lightningX = 480;
    this.lightningCooldown = 2.8;
    this.runeGlow = 0.38;
    this.eyeGlow = 0.48;
    this.currentSpeedMult = 1.0;

    this.tridentAngle = 0;
    this.tridentThrust = 0;
    this.tridentGlow = 0;
    this.tailCoilPhase = 0;

    this.attackCooldown = 1.15;
    this.activeAttack = null;
    this.activeAttackTimer = 0;
    this.activeAttackReleased = false;
    this.rotationIndex = 0;
    this.geyserTargetToggle = false;
    this.ambientTorrentCooldown = 6.2;
    this.leftVentAccum = 0;
    this.rightVentAccum = 0;
    this.whirlpoolSparkAccum = 0;

    this.clearActiveAttacks();
    if (clearEnvParticles) {
      this.clearUnderwaterParticleBuffers();
    }
    this.syncTridentTip(boss);
  }

  public clearActiveAttacks(): void {
    this.activeAttack = null;
    this.activeAttackTimer = 0;
    this.activeAttackReleased = false;
    for (const w of this.whirlpools) {
      w.active = false;
      w.hitFlashTimer = 0;
    }
    for (const g of this.geysers) {
      g.active = false;
    }
    for (const t of this.torrents) {
      t.active = false;
    }
  }

  public clearUnderwaterParticleBuffers(): void {
    for (const b of this.ventBubbles) {
      b.active = false;
      b.life = 0;
    }
    this.plankton = this.createPlanktonPool();
  }

  public isPhase1(): boolean {
    return this.state === 'PHASE_1';
  }

  public isAwakening(): boolean {
    return this.state === 'AWAKENING';
  }

  public isPhase2(): boolean {
    return this.state === 'PHASE_2';
  }

  public isEntering(): boolean {
    return this.entranceProgress < 1;
  }

  /**
   * Distinct secondary hitbox for Poseidon's massive coiled lower serpent tail.
   * Registers damage normally, while signaling engine.ts to ignore knockback/flinch!
   */
  public isPointOnCoiledTail(boss: BossState, x: number, y: number, radius: number): boolean {
    const tailCircles: readonly [number, number, number][] = [
      [boss.x - 16, boss.y + 82, 44],
      [boss.x + 22, boss.y + 114, 48],
      [boss.x + 76, boss.y + 92, 40],
    ];
    for (let i = 0; i < tailCircles.length; i++) {
      const [cx, cy, cr] = tailCircles[i];
      if (Math.hypot(x - cx, y - cy) <= cr + radius) {
        return true;
      }
    }
    return false;
  }

  public triggerPhase2Awakening(boss: BossState, cb: PoseidonBehaviorCallbacks): boolean {
    if (this.state !== 'PHASE_1') return false;
    this.state = 'AWAKENING';
    this.animState = 'PHASE_2_AWAKEN';
    this.awakenTimer = 0;
    this.shockwaveProgress = 0;
    this.clearActiveAttacks();
    boss.enraged = true;
    cb.addShake(10);
    cb.setFlashAlpha(0.32);
    cb.onAwakenStart();
    return true;
  }

  public updatePreview(dt: number, boss: BossState): void {
    this.time += dt;
    this.tailCoilPhase += dt * 2.1;
    boss.x = POSEIDON_REST_X;
    boss.baseY = POSEIDON_REST_Y;
    boss.y = boss.baseY + Math.sin(this.time * 1.55) * 16;
    this.tridentAngle = Math.sin(this.time * 1.4) * 0.05;
    this.tridentThrust = 0;
    this.tridentGlow = 0.28 + 0.15 * Math.sin(this.time * 3.2);
    this.syncTridentTip(boss);
    this.updateAmbientUnderwater(dt, false, null);
  }

  public updateDefeat(dt: number, boss: BossState, cb: PoseidonBehaviorCallbacks): void {
    this.time += dt;
    this.animState = 'DEFEATED';
    this.defeatDisintegrate = Math.min(1, this.defeatDisintegrate + dt / 1.5);
    this.tailCoilPhase += dt * 5.2;
    this.clearActiveAttacks();
    this.updateAmbientUnderwater(dt, this.state === 'PHASE_2', null);

    // Underwater disintegration bubble-explosion bursts rising off Poseidon's dissolving silhouette
    this.defeatBubbleAccum += dt;
    if (this.defeatBubbleAccum >= 0.055) {
      this.defeatBubbleAccum = 0;
      const spreadX = (Math.random() - 0.5) * 165;
      const spreadY = (Math.random() - 0.5) * 210;
      const bx = boss.x + spreadX;
      const by = boss.y + spreadY;

      for (let i = 0; i < 4; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 25 + Math.random() * 95;
        cb.spawnParticle({
          x: bx + (Math.random() - 0.5) * 24,
          y: by + (Math.random() - 0.5) * 24,
          vx: Math.cos(ang) * spd - 15,
          vy: Math.sin(ang) * spd - 95 - Math.random() * 85,
          size: 6 + Math.random() * 11,
          life: 0.45 + Math.random() * 0.45,
          color: i % 3 === 0 ? '#a985ff' : i % 2 === 0 ? '#7ae5ff' : '#d6fbff',
          shape: 'bubble',
          outline: true,
          gravity: -110,
        });
      }
      if (Math.random() < 0.42) {
        cb.spawnParticle({
          x: bx,
          y: by,
          vx: 0,
          vy: -30,
          size: 38 + Math.random() * 24,
          life: 0.34,
          color: '#7ae5ff',
          shape: 'ring',
        });
      }
    }
  }

  public update(
    dt: number,
    boss: BossState,
    player: PlayerState,
    cb: PoseidonBehaviorCallbacks
  ): void {
    this.time += dt;
    const isP2 = this.state === 'PHASE_2';
    this.tailCoilPhase += dt * (isP2 ? 3.2 : 2.1);

    // Always animate underwater plankton, volcanic vent bubbles, and Phase 2 distant lightning
    this.updateAmbientUnderwater(dt, isP2, cb);

    // 1. Smooth off-screen entrance onto the right 30% of the canvas
    if (this.entranceProgress < 1) {
      this.entranceTimer += dt;
      this.entranceProgress = clamp01(this.entranceTimer / POSEIDON_ENTRANCE_DURATION);
      const eased = easeOutCubic(this.entranceProgress);
      boss.x = POSEIDON_ENTRANCE_START_X + (POSEIDON_REST_X - POSEIDON_ENTRANCE_START_X) * eased;
      boss.baseY = POSEIDON_REST_Y;
      boss.y = boss.baseY + Math.sin(this.time * 1.7) * 16;
      this.animState = this.entranceProgress < 1 ? 'ENTERING' : 'IDLE';
      this.tridentAngle = (1 - eased) * -0.22;
      this.tridentThrust = 0;
      this.tridentGlow = 0.35;
      this.syncTridentTip(boss);
      return;
    }

    // Gentle mid-depth sine-wave bob
    const bobAmp = isP2 ? 22 : 16;
    const bobFreq = isP2 ? 2.15 : 1.55;
    boss.x = POSEIDON_REST_X + Math.sin(this.time * 0.95) * (isP2 ? 12 : 7);
    boss.baseY = POSEIDON_REST_Y;
    boss.y = boss.baseY + Math.sin(this.time * bobFreq) * bobAmp;

    // 2. Phase 2 Awakening Sequence (The Abyss Wakens!)
    if (this.state === 'AWAKENING') {
      this.updateAwakening(dt, boss, cb);
      this.syncTridentTip(boss);
      return;
    }

    // Decay residual awakening shockwave
    if (this.shockwaveProgress > 0 && this.shockwaveProgress < 1) {
      this.shockwaveProgress = Math.min(1, this.shockwaveProgress + dt * 2.1);
      if (this.shockwaveProgress >= 1) this.shockwaveProgress = 0;
    }

    // 3. Update active hazards (Whirlpools, Geysers, Water Torrent Cascades)
    this.updateWhirlpools(dt, player, cb);
    this.updateGeysers(dt, player, cb);
    this.updateTorrents(dt, player);

    // 4. Phase 2 ambient Water Torrent Cascade cadence
    if (isP2) {
      this.ambientTorrentCooldown -= dt;
      if (this.ambientTorrentCooldown <= 0) {
        this.ambientTorrentCooldown = 6.2 + Math.random() * 2.2;
        this.spawnTorrentCascade(cb);
      }
    }

    // 5. Boss Attack AI Rotation (25% faster in Phase 2!)
    const speedRate = isP2 ? 1.25 : 1.0;
    if (this.activeAttack !== null) {
      this.updateActiveAttack(dt, boss, player, isP2, cb);
    } else {
      this.animState = 'IDLE';
      // Smoothly return trident to ready stance
      this.tridentAngle += (Math.sin(this.time * 1.6) * 0.05 - this.tridentAngle) * Math.min(1, dt * 8);
      this.tridentThrust += (0 - this.tridentThrust) * Math.min(1, dt * 8);
      this.tridentGlow += ((isP2 ? 0.45 : 0.22) - this.tridentGlow) * Math.min(1, dt * 6);

      this.attackCooldown -= dt * speedRate;
      if (this.attackCooldown <= 0) {
        this.startNextAttack(isP2, cb);
      }
    }

    this.syncTridentTip(boss);
  }

  private updateAwakening(dt: number, boss: BossState, cb: PoseidonBehaviorCallbacks): void {
    this.awakenTimer += dt;
    const p = clamp01(this.awakenTimer / AWAKEN_DURATION);
    const eased = easeInOutCubic(p);

    this.abyssDarkness = eased;
    this.runeGlow = 0.38 + 0.62 * eased;
    this.eyeGlow = 0.48 + 0.52 * eased;
    this.currentSpeedMult = 1.0 + 0.8 * eased;
    this.tridentAngle = -0.68 * Math.sin(Math.min(1, p * 1.25) * Math.PI * 0.5);
    this.tridentThrust = -10 * eased;
    this.tridentGlow = 0.4 + 0.6 * Math.sin(p * Math.PI);

    // Distant surface lightning bursts during awakening
    if (Math.abs(p - 0.28) < 0.02 || Math.abs(p - 0.66) < 0.02) {
      this.lightningFlash = 1.0;
      this.lightningX = 240 + Math.random() * 480;
      cb.onUnderwaterThunder();
      cb.addShake(7);
    }

    // Swirling abyssal current bubbles spiraling inward toward Poseidon
    if (Math.random() < 0.55) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 135 + Math.random() * 75;
      const sx = boss.x + Math.cos(ang) * dist;
      const sy = boss.y + Math.sin(ang) * dist;
      cb.spawnParticle({
        x: sx,
        y: sy,
        vx: (boss.x - sx) * 2.1,
        vy: (boss.y - sy) * 2.1 - 35,
        size: 5 + Math.random() * 6,
        life: 0.42,
        color: Math.random() < 0.6 ? '#4ef7ff' : '#85ffbd',
        shape: 'bubble',
        outline: true,
      });
    }

    if (p >= 0.72 && this.shockwaveProgress === 0) {
      this.shockwaveProgress = 0.02;
      cb.setFlashAlpha(0.42);
      cb.addShake(12);
      cb.spawnExplosion(boss.x - 10, boss.y - 12, '#4ef7ff', 24);
    }
    if (this.shockwaveProgress > 0) {
      this.shockwaveProgress = Math.min(1, this.shockwaveProgress + dt * 2.2);
    }

    if (this.awakenTimer >= AWAKEN_DURATION) {
      this.state = 'PHASE_2';
      this.animState = 'IDLE';
      this.abyssDarkness = 1;
      this.runeGlow = 1;
      this.eyeGlow = 1;
      this.currentSpeedMult = 1.8;
      this.attackCooldown = 0.75;
      this.ambientTorrentCooldown = 1.4;
      this.rotationIndex = 0; // Lead Phase 2 with Double Whirlpool Vortex!
      cb.onAwakenComplete();
    }
  }

  private startNextAttack(isP2: boolean, cb: PoseidonBehaviorCallbacks): void {
    const seq: readonly PoseidonAttackKind[] = isP2
      ? ['whirlpool', 'tidal_wave', 'geyser', 'torrent']
      : ['whirlpool', 'tidal_wave', 'geyser'];

    const chosen = seq[this.rotationIndex % seq.length];
    this.rotationIndex += 1;

    this.activeAttack = chosen;
    this.activeAttackTimer = 0;
    this.activeAttackReleased = false;

    const invRate = isP2 ? 0.8 : 1.0; // 25% faster attacks in Phase 2 (1 / 1.25 = 0.8)

    switch (chosen) {
      case 'whirlpool':
        this.animState = 'WHIRLPOOL_CAST';
        this.activeAttackWindup = 0.62 * invRate;
        this.activeAttackDuration = 1.02 * invRate;
        cb.onWhirlpoolCast();
        break;
      case 'tidal_wave':
        this.animState = 'TIDAL_WAVE_CAST';
        this.activeAttackWindup = 0.56 * invRate;
        this.activeAttackDuration = 0.96 * invRate;
        break;
      case 'geyser':
        this.animState = 'GEYSER_CALL';
        this.activeAttackWindup = 0.44 * invRate;
        this.activeAttackDuration = 0.86 * invRate;
        break;
      case 'torrent':
        this.animState = 'TORRENT_CALL';
        this.activeAttackWindup = 0.46 * invRate;
        this.activeAttackDuration = 0.88 * invRate;
        break;
    }
  }

  private updateActiveAttack(
    dt: number,
    boss: BossState,
    player: PlayerState,
    isP2: boolean,
    cb: PoseidonBehaviorCallbacks
  ): void {
    this.activeAttackTimer += dt;
    const windupP = clamp01(this.activeAttackTimer / Math.max(0.01, this.activeAttackWindup));
    const releaseP = clamp01(
      (this.activeAttackTimer - this.activeAttackWindup) /
        Math.max(0.01, this.activeAttackDuration - this.activeAttackWindup)
    );

    switch (this.activeAttack) {
      case 'whirlpool': {
        // Point trident forward, churning swirling green-yellow vortex at the prongs
        this.tridentAngle = this.activeAttackReleased ? 0.04 * (1 - releaseP) : 0.08 * windupP;
        this.tridentThrust = this.activeAttackReleased ? 34 * (1 - releaseP * 0.6) : 28 * windupP;
        this.tridentGlow = this.activeAttackReleased ? 1 - releaseP * 0.7 : 0.35 + 0.65 * windupP;

        if (!this.activeAttackReleased && Math.random() < 0.65) {
          const ang = Math.random() * Math.PI * 2;
          const dist = 24 + Math.random() * 28;
          cb.spawnParticle({
            x: this.tridentTipX + Math.cos(ang) * dist,
            y: this.tridentTipY + Math.sin(ang) * dist,
            vx: -Math.sin(ang) * 70 - Math.cos(ang) * 35,
            vy: Math.cos(ang) * 70 - Math.sin(ang) * 35,
            size: 4.5 + Math.random() * 4,
            life: 0.3,
            color: Math.random() < 0.55 ? '#6dff78' : '#eaff59',
            shape: 'bubble',
            outline: true,
          });
        }

        if (!this.activeAttackReleased && this.activeAttackTimer >= this.activeAttackWindup) {
          this.activeAttackReleased = true;
          this.spawnWhirlpools(boss, player, isP2, cb);
        }
        break;
      }

      case 'tidal_wave': {
        // Raise trident overhead with pulsing cyan flash, then sweep forward to fire projectile fan!
        if (!this.activeAttackReleased) {
          this.tridentAngle = -0.64 * easeOutCubic(windupP);
          this.tridentThrust = -12 * windupP;
          this.tridentGlow = 0.4 + 0.6 * windupP;
        } else {
          this.tridentAngle = -0.64 * (1 - easeOutCubic(releaseP)) + 0.24 * easeOutCubic(releaseP);
          this.tridentThrust = 26 * Math.sin(releaseP * Math.PI);
          this.tridentGlow = Math.max(0.2, 1 - releaseP);
        }

        if (!this.activeAttackReleased && this.activeAttackTimer >= this.activeAttackWindup) {
          this.activeAttackReleased = true;
          this.fireTridentTidalWave(boss, player, isP2, cb);
        }
        break;
      }

      case 'geyser': {
        // Channel trident downward toward the volcanic seafloor
        this.tridentAngle = !this.activeAttackReleased
          ? 0.42 * easeOutCubic(windupP)
          : 0.42 * (1 - releaseP);
        this.tridentThrust = 10 * Math.sin(windupP * Math.PI);
        this.tridentGlow = 0.45 + 0.55 * (1 - releaseP);

        if (!this.activeAttackReleased && this.activeAttackTimer >= this.activeAttackWindup) {
          this.activeAttackReleased = true;
          this.spawnGeyserEruption(player, isP2, cb);
        }
        break;
      }

      case 'torrent': {
        // Sweeping broad trident gesture summoning a Water Torrent Cascade
        this.tridentAngle = !this.activeAttackReleased
          ? -0.35 * windupP
          : -0.35 + 0.65 * easeOutCubic(releaseP);
        this.tridentThrust = 18 * Math.sin(releaseP * Math.PI);
        this.tridentGlow = 0.5 + 0.5 * (1 - releaseP);

        if (!this.activeAttackReleased && this.activeAttackTimer >= this.activeAttackWindup) {
          this.activeAttackReleased = true;
          this.spawnTorrentCascade(cb);
        }
        break;
      }
    }

    if (this.activeAttackTimer >= this.activeAttackDuration) {
      this.activeAttack = null;
      this.activeAttackTimer = 0;
      this.activeAttackReleased = false;
      this.animState = 'IDLE';
      this.attackCooldown = isP2 ? 1.55 + Math.random() * 0.35 : 1.85 + Math.random() * 0.4;
    }
  }

  private spawnWhirlpools(
    boss: BossState,
    player: PlayerState,
    isP2: boolean,
    cb: PoseidonBehaviorCallbacks
  ): void {
    const count = isP2 ? 2 : 1;
    const baseSpawnX = this.tridentTipX - 18;
    const baseSpawnY = Math.max(92, Math.min(PLAY_FLOOR_Y - 92, this.tridentTipY));

    for (let i = 0; i < count; i++) {
      const slot = this.whirlpools.find((w) => !w.active);
      if (!slot) break;

      const yOffset = count === 2 ? (i === 0 ? -74 : 74) : 0;
      const spawnY = Math.max(82, Math.min(PLAY_FLOOR_Y - 82, baseSpawnY + yOffset));
      const spawnX = baseSpawnX - i * 16;

      const dx = player.x - spawnX;
      const dy = player.y + (count === 2 ? (i === 0 ? -42 : 42) : 0) - spawnY;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const speed = isP2 ? 88 : 74;

      slot.active = true;
      slot.x = spawnX;
      slot.y = spawnY;
      slot.vx = Math.min(-48, (dx / dist) * speed);
      slot.vy = (dy / dist) * speed * 0.65;
      slot.radius = WHIRLPOOL_RADIUS;
      slot.pullRadius = WHIRLPOOL_PULL_RADIUS;
      slot.hp = WHIRLPOOL_MAX_HP;
      slot.maxHp = WHIRLPOOL_MAX_HP;
      slot.hitFlashTimer = 0;
      slot.age = 0;
      slot.spinAngle = i * Math.PI;
      slot.phase2 = isP2;

      cb.spawnHitSparks(spawnX, spawnY, '#8dff66', 10);
    }
    cb.addShake(5);
    void boss;
  }

  private fireTridentTidalWave(
    boss: BossState,
    player: PlayerState,
    isP2: boolean,
    cb: PoseidonBehaviorCallbacks
  ): void {
    const originX = this.tridentTipX - 8;
    const originY = this.tridentTipY;
    const baseAngle = Math.atan2(player.y - originY, player.x - originX);

    // Cascading fan of 3-4 water blades in P1, 5 in P2, rippling at varying speeds!
    const count = isP2 ? 5 : Math.random() < 0.55 ? 4 : 3;
    const spreadStep = isP2 ? 0.175 : 0.205;
    const hasGoldBubble = Math.random() < (isP2 ? 0.8 : 0.55);
    const goldIndex = hasGoldBubble ? Math.floor(Math.random() * count) : -1;

    cb.onTidalWaveFire();
    cb.addShake(4.5);
    cb.spawnHitSparks(originX, originY, '#66f7ff', 10);

    for (let i = 0; i < count; i++) {
      const fanOffset = i - (count - 1) / 2;
      const angle = baseAngle + fanOffset * spreadStep;
      const isGold = i === goldIndex;

      // Vary speed smoothly across the fan so projectiles ripple/cascade & force vertical weaving
      const speedVariance = ((i % 3) - 1) * 44 + (Math.abs(fanOffset) < 0.6 ? 26 : -14);
      const baseSpeed = (isP2 ? 292 : 252) + speedVariance;
      const speed = isGold ? baseSpeed * 0.86 : baseSpeed;

      cb.spawnProjectile({
        x: originX - Math.abs(fanOffset) * 14,
        y: originY + fanOffset * 14,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: isGold ? 13.5 : 11,
        color: isGold ? '#ffd84d' : '#3be8f5',
        outlineColor: boss.config.palette.ink,
        shape: isGold ? 'gold_bubble' : 'water_arc',
        sineAmp: isGold ? 24 : 18 + (i % 2) * 10,
        sineFreq: isGold ? 3.8 : 4.2 + (i % 3) * 0.7,
      });
    }
  }

  private spawnGeyserEruption(
    player: PlayerState,
    isP2: boolean,
    cb: PoseidonBehaviorCallbacks
  ): void {
    const warningDur = isP2 ? GEYSER_WARNING_P2 : GEYSER_WARNING_P1;

    // Choose target X: alternates between directly beneath player and the left volcanic vent
    const useLeftVent = !isP2 && this.geyserTargetToggle;
    this.geyserTargetToggle = !this.geyserTargetToggle;

    const primaryX = useLeftVent
      ? POSEIDON_LEFT_VENT_X + 10
      : Math.max(92, Math.min(570, player.x));

    const targets: { x: number; fromVent: boolean }[] = [
      { x: primaryX, fromVent: useLeftVent },
    ];

    // In Phase 2, pair the player-targeted geyser with a volcanic vent column (kept fairly spaced)
    if (isP2) {
      const ventX =
        Math.abs(primaryX - (POSEIDON_LEFT_VENT_X + 10)) > 125
          ? POSEIDON_LEFT_VENT_X + 10
          : Math.min(565, primaryX + 160);
      targets.push({ x: ventX, fromVent: ventX <= 140 });
    }

    let spawnedAny = false;
    for (const target of targets) {
      const slot = this.geysers.find((g) => !g.active);
      if (!slot) break;
      slot.active = true;
      slot.x = target.x;
      slot.width = GEYSER_WIDTH;
      slot.phase = 'warning';
      slot.timer = warningDur;
      slot.maxTimer = warningDur;
      slot.age = 0;
      slot.fromVent = target.fromVent;
      spawnedAny = true;
    }

    if (spawnedAny) {
      cb.onGeyserWarning();
    }
  }

  private spawnTorrentCascade(cb: PoseidonBehaviorCallbacks): void {
    const slot = this.torrents.find((t) => !t.active);
    if (!slot) return;
    slot.active = true;
    slot.x = VIRTUAL_WIDTH + 40;
    slot.y = 32;
    slot.width = 136;
    slot.height = PLAY_FLOOR_Y - 32;
    slot.speed = 112;
    slot.pushForce = 215;
    slot.age = 0;
    cb.onTorrentCascade();
  }

  private updateWhirlpools(
    dt: number,
    player: PlayerState,
    cb: PoseidonBehaviorCallbacks
  ): void {
    this.whirlpoolSparkAccum += dt;
    const emitSpark = this.whirlpoolSparkAccum >= 0.08;
    if (emitSpark) this.whirlpoolSparkAccum = 0;

    for (const w of this.whirlpools) {
      if (!w.active) continue;
      w.age += dt;
      w.hitFlashTimer = Math.max(0, w.hitFlashTimer - dt);
      w.spinAngle += dt * (w.phase2 ? 7.8 : 6.2);

      // Slowly advance toward player with gentle vertical steering
      const dx = player.x - w.x;
      const dy = player.y - w.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const targetSpeed = w.phase2 ? 86 : 72;
      const desiredVx = Math.min(-46, (dx / dist) * targetSpeed);
      const desiredVy = (dy / dist) * targetSpeed * 0.72;
      w.vx += (desiredVx - w.vx) * Math.min(1, dt * 1.6);
      w.vy += (desiredVy - w.vy) * Math.min(1, dt * 2.1);

      w.x += w.vx * dt;
      w.y = Math.max(66, Math.min(PLAY_FLOOR_Y - 62, w.y + w.vy * dt));

      if (w.x < -75 || w.age > 11) {
        w.active = false;
        continue;
      }

      // Gentle suction / undertow pulling the player toward the whirlpool center if flying close
      const pDx = w.x - player.x;
      const pDy = w.y - player.y;
      const pDist = Math.hypot(pDx, pDy);
      if (pDist > 4 && pDist < w.pullRadius) {
        const strength = (1 - pDist / w.pullRadius) * (w.phase2 ? 150 : 122);
        player.x += (pDx / pDist) * strength * dt;
        player.y += (pDy / pDist) * strength * dt;
      }

      // Continuous contact damage on touch
      if (pDist <= w.radius * 0.82 + player.radius) {
        cb.onDamagePlayer();
      }

      // Swirling green-and-yellow bubble-fire particle trail
      if (emitSpark) {
        const ang = w.spinAngle + Math.random() * Math.PI * 2;
        cb.spawnParticle({
          x: w.x + Math.cos(ang) * (w.radius * 0.8),
          y: w.y + Math.sin(ang) * (w.radius * 0.8),
          vx: -Math.sin(ang) * 45 + w.vx * 0.4,
          vy: Math.cos(ang) * 45 - 24,
          size: 4.5 + Math.random() * 4.5,
          life: 0.34,
          color: Math.random() < 0.55 ? '#6eff74' : '#ebff54',
          shape: 'bubble',
          outline: true,
        });
      }
    }
  }

  private updateGeysers(
    dt: number,
    player: PlayerState,
    cb: PoseidonBehaviorCallbacks
  ): void {
    for (const g of this.geysers) {
      if (!g.active) continue;
      g.age += dt;
      g.timer -= dt;

      if (g.phase === 'warning') {
        // Rising vertical warning pillar of frantic bubbles
        if (Math.random() < 0.5) {
          cb.spawnParticle({
            x: g.x + (Math.random() - 0.5) * (g.width * 0.65),
            y: PLAY_FLOOR_Y - 4,
            vx: (Math.random() - 0.5) * 28,
            vy: -195 - Math.random() * 140,
            size: 5 + Math.random() * 5,
            life: 0.55 + Math.random() * 0.25,
            color: Math.random() < 0.6 ? '#7ae5ff' : '#d8ff9e',
            shape: 'bubble',
            outline: true,
          });
        }

        if (g.timer <= 0) {
          g.phase = 'erupting';
          g.timer = GEYSER_ERUPT_DURATION;
          g.maxTimer = GEYSER_ERUPT_DURATION;
          cb.onGeyserErupt();
          cb.addShake(9);
          cb.spawnExplosion(g.x, PLAY_FLOOR_Y - 8, '#7ae5ff', 14);
        }
      } else {
        // Massive underwater geyser column blasting from seafloor to top of canvas for 1.5s!
        if (Math.random() < 0.72) {
          cb.spawnParticle({
            x: g.x + (Math.random() - 0.5) * (g.width * 0.82),
            y: PLAY_FLOOR_Y - Math.random() * 110,
            vx: (Math.random() - 0.5) * 48,
            vy: -420 - Math.random() * 240,
            size: 7 + Math.random() * 7,
            life: 0.42 + Math.random() * 0.25,
            color: Math.random() < 0.55 ? '#e6fcff' : '#52e3ff',
            shape: 'bubble',
            outline: true,
          });
        }

        // Heavy damage if player touches active geyser column
        if (Math.abs(player.x - g.x) <= g.width * 0.46 + player.radius * 0.6) {
          cb.onDamagePlayer();
        }

        if (g.timer <= 0) {
          g.active = false;
        }
      }
    }
  }

  private updateTorrents(dt: number, player: PlayerState): void {
    for (const t of this.torrents) {
      if (!t.active) continue;
      t.age += dt;
      t.x -= t.speed * dt;

      if (t.x + t.width < -40) {
        t.active = false;
        continue;
      }

      // Push the player's plane backward when caught in the Water Torrent Cascade!
      if (
        player.x + player.radius >= t.x &&
        player.x - player.radius <= t.x + t.width &&
        player.y >= t.y &&
        player.y <= t.y + t.height
      ) {
        player.x -= t.pushForce * dt;
        player.vx -= t.pushForce * 0.65 * dt;
      }
    }
  }

  private updateAmbientUnderwater(
    dt: number,
    isP2: boolean,
    cb: PoseidonBehaviorCallbacks | null
  ): void {
    const speedMult = this.currentSpeedMult;

    // 1. Drifting bioluminescent plankton / sea dust drifting left continuously
    for (let i = 0; i < this.plankton.length; i++) {
      const p = this.plankton[i];
      p.x -= p.speed * speedMult * dt;
      p.y += Math.sin(this.time * (1.2 * speedMult) + p.phase) * 8 * dt;
      if (p.x < -16) {
        p.x = VIRTUAL_WIDTH + 16;
        p.y = 32 + ((i * 83 + Math.floor(this.time * 17)) % (PLAY_FLOOR_Y - 52));
      }
    }

    // 2. Volcanic vents on bottom-left and bottom-right occasionally emit dark bubble streams
    const ventRate = isP2 ? 0.14 : 0.24;
    this.leftVentAccum += dt;
    if (this.leftVentAccum >= ventRate) {
      this.leftVentAccum = 0;
      if (Math.sin(this.time * 0.9) > -0.25 || isP2) {
        this.spawnVentBubble(POSEIDON_LEFT_VENT_X, POSEIDON_LEFT_VENT_Y, isP2);
      }
    }

    this.rightVentAccum += dt;
    if (this.rightVentAccum >= ventRate * 1.1) {
      this.rightVentAccum = 0;
      if (Math.cos(this.time * 0.85) > -0.25 || isP2) {
        this.spawnVentBubble(POSEIDON_RIGHT_VENT_X, POSEIDON_RIGHT_VENT_Y, isP2);
      }
    }

    for (let i = 0; i < this.ventBubbles.length; i++) {
      const b = this.ventBubbles[i];
      if (!b.active) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
        continue;
      }
      b.x += (b.vx - 18 * speedMult) * dt + Math.sin(this.time * 4.5 + i) * 14 * dt;
      b.y += b.vy * speedMult * dt;
    }

    // 3. Phase 2 brief distant muffled lightning flashes near the water surface
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.8);
    }
    if (isP2 && cb) {
      this.lightningCooldown -= dt;
      if (this.lightningCooldown <= 0) {
        this.lightningCooldown = 2.8 + Math.random() * 2.9;
        this.lightningFlash = 0.85 + Math.random() * 0.15;
        this.lightningX = 180 + Math.random() * 600;
        cb.onUnderwaterThunder();
      }
    }
  }

  private spawnVentBubble(ventX: number, ventY: number, isP2: boolean): void {
    const slot = this.ventBubbles.find((b) => !b.active);
    if (!slot) return;
    slot.active = true;
    slot.x = ventX + (Math.random() - 0.5) * 18;
    slot.y = ventY;
    slot.vx = (Math.random() - 0.5) * 14;
    slot.vy = -(58 + Math.random() * 48);
    slot.radius = 3.5 + Math.random() * (isP2 ? 6.5 : 5);
    slot.maxLife = 1.6 + Math.random() * 1.2;
    slot.life = slot.maxLife;
    slot.dark = Math.random() < 0.72;
  }

  /**
   * Player bullet vs shootable Whirlpool Vortex (~8-12 hits to destroy!).
   */
  public tryDamageWhirlpoolAt(
    x: number,
    y: number,
    radius: number,
    damage: number,
    cb: PoseidonBehaviorCallbacks
  ): boolean {
    for (const w of this.whirlpools) {
      if (!w.active) continue;
      const dist = Math.hypot(x - w.x, y - w.y);
      if (dist <= w.radius + radius + 4) {
        w.hp -= damage;
        w.hitFlashTimer = 0.08;
        cb.spawnHitSparks(x, y, '#d8ff66', 4);
        if (w.hp <= 0) {
          w.active = false;
          cb.onWhirlpoolBreak(w.x, w.y);
          cb.addSuperCharge(36);
          cb.addShake(6);
          cb.spawnExplosion(w.x, w.y, '#7dff70', 18);
          cb.spawnFloatingText(w.x, w.y - 12, 'VORTEX BROKEN!', '#b8ff6b', 1.1);
          cb.maybeDropPowerUp(w.x, w.y, 0.34);
        } else {
          cb.onWhirlpoolHit();
        }
        return true;
      }
    }
    return false;
  }

  /**
   * Player Super Beam shreds active Whirlpool Vortices!
   */
  public applySuperBeamToWhirlpools(
    playerX: number,
    playerY: number,
    beamHalfH: number,
    damage: number,
    cb: PoseidonBehaviorCallbacks
  ): void {
    for (const w of this.whirlpools) {
      if (!w.active || w.x + w.radius < playerX) continue;
      if (Math.abs(w.y - playerY) <= beamHalfH + w.radius) {
        w.hp -= damage;
        w.hitFlashTimer = 0.09;
        cb.spawnHitSparks(w.x - w.radius * 0.5, w.y, '#7dff70', 5);
        if (w.hp <= 0) {
          w.active = false;
          cb.onWhirlpoolBreak(w.x, w.y);
          cb.addSuperCharge(24);
          cb.spawnExplosion(w.x, w.y, '#7dff70', 18);
          cb.spawnFloatingText(w.x, w.y - 12, 'VORTEX BROKEN!', '#b8ff6b', 1.1);
          cb.maybeDropPowerUp(w.x, w.y, 0.34);
        }
      }
    }
  }

  private syncTridentTip(boss: BossState): void {
    // Matches the exact 3-pronged trident tip on public/sprites/poseidon-body.png!
    const rot = this.tridentAngle * 0.42;
    const localX = -168 - this.tridentThrust * 0.85;
    const localY = 42;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    this.tridentTipX = boss.x + localX * cos - localY * sin;
    this.tridentTipY = boss.y + localX * sin + localY * cos;
  }

  public getRenderState(boss: BossState): PoseidonRenderState {
    this.syncTridentTip(boss);
    const animProgress =
      this.activeAttack !== null
        ? clamp01(this.activeAttackTimer / Math.max(0.01, this.activeAttackDuration))
        : 0;
    return {
      state: this.state,
      animState: this.animState,
      animProgress,
      entranceProgress: this.entranceProgress,
      abyssDarkness: this.abyssDarkness,
      lightningFlash: this.lightningFlash,
      lightningX: this.lightningX,
      runeGlow: this.runeGlow,
      eyeGlow: this.eyeGlow,
      currentSpeedMult: this.currentSpeedMult,
      tridentAngle: this.tridentAngle,
      tridentThrust: this.tridentThrust,
      tridentGlow: this.tridentGlow,
      tridentTipX: this.tridentTipX,
      tridentTipY: this.tridentTipY,
      tailCoilPhase: this.tailCoilPhase,
      shockwaveProgress: this.shockwaveProgress,
      defeatDisintegrate: this.defeatDisintegrate,
      whirlpools: this.whirlpools,
      geysers: this.geysers,
      torrents: this.torrents,
      plankton: this.plankton,
      ventBubbles: this.ventBubbles,
    };
  }
}
