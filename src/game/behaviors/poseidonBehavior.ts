import {
  BOSS_PHASE2_HP,
  BossState,
  Particle,
  PlayerState,
  PoseidonAnimState,
  PoseidonAnimSubPhase,
  PoseidonFallingRuin,
  PoseidonFishEntity,
  PoseidonFishLane,
  PoseidonGeyser,
  PoseidonPhaseState,
  PoseidonPlanktonSpec,
  PoseidonRenderState,
  PoseidonRiptideDebris,
  PoseidonSwarmDirection,
  PoseidonThrownTrident,
  PoseidonTorrentCascade,
  PoseidonVentBubble,
  PoseidonWhirlpool,
  ProjectileShape,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
} from '../types';

export const POSEIDON_REST_X = 696;
export const POSEIDON_REST_Y = 262;
export const POSEIDON_ENTRANCE_START_X = VIRTUAL_WIDTH + 185;
export const POSEIDON_ENTRANCE_DURATION = 1.1;
export const POSEIDON_ENDLESS_PHASE2_DAMAGE = 5000;

export const POSEIDON_LEFT_VENT_X = 76;
export const POSEIDON_LEFT_VENT_Y = 304;
export const POSEIDON_RIGHT_VENT_X = 916;
export const POSEIDON_RIGHT_VENT_Y = 332;

const PLAY_FLOOR_Y = VIRTUAL_HEIGHT - 44;

// Phase 2 Transition ("Wrath of the Aegean") — Exact 2.3s 4-stage timeline:
// 0.0-0.5s Stagger -> 0.5-1.3s Coiling Power-Up -> 1.3-1.9s Abyssal Roar -> 1.9-2.3s Combat Resume
const TRANSITION_STAGGER_END = 0.5;
const TRANSITION_COIL_END = 1.3;
const TRANSITION_ROAR_END = 1.9;
const TRANSITION_TOTAL_DUR = 2.3;

// Attack animation exact timings (Windup / Action / Recovery — snappy boss-rush cadence)
const OBELISK_WINDUP = 0.28;
const OBELISK_ACTION = 0.22;
const OBELISK_RECOVERY = 0.20; // Total 0.70s

const THROW_WINDUP = 0.48;
const THROW_ACTION = 0.14; // Total 0.62s -> EMPTY_HANDED -> TRIDENT_CATCH (0.18s)
const CATCH_DURATION = 0.18;

const FISH_WINDUP = 0.32;
const FISH_ACTION = 0.26;
const FISH_RECOVERY = 0.20; // Total 0.78s

const SLAM_WINDUP = 0.38;
const SLAM_ACTION = 0.22;
const SLAM_RECOVERY = 0.22; // Total 0.82s

const RIPTIDE_WINDUP = 0.34;
const RIPTIDE_ACTION = 0.26;
const RIPTIDE_RECOVERY = 0.20; // Total 0.80s
const RIPTIDE_LANES: readonly { y: number; height: number }[] = [
  { y: 54, height: 134 },  // Top lane
  { y: 194, height: 134 }, // Middle lane
  { y: 338, height: 134 }, // Bottom lane
];

// Fish swarm constants (+30% faster!)
const FISH_LANE_WIDTH = 110;
const FISH_LANE_WARNING = 0.6;
const FISH_SWARM_SPAWN_WINDOW = 1.1;
const FISH_SPEED_P1 = 442;
const FISH_SPEED_P2 = 530;
const FISH_HP = 36;

type PoseidonMoveKind =
  | 'obelisk_summon'
  | 'trident_throw'
  | 'fish_command'
  | 'earthshaker_slam'
  | 'riptide_jet';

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
  onSummonMarbleColumn: (speedMult: number) => void;
  onWhirlpoolCast: () => void;
  onWhirlpoolHit: () => void;
  onWhirlpoolBreak: (x: number, y: number) => void;
  onTridentCharge: () => void;
  onTridentThrow: () => void;
  onTridentCatch: () => void;
  onTridentCommand: () => void;
  onFishSwarmStart: () => void;
  onFishPop: () => void;
  onEarthshakerSlam: () => void;
  onHydroBubbleCast: () => void;
  onHydroBubbleBurst: () => void;
  onTidalWaveFire: () => void;
  onGeyserWarning: () => void;
  onGeyserErupt: () => void;
  onTorrentCascade: () => void;
  onAwakenStart: () => void;
  onPhase2Roar: () => void;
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

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class PoseidonBehavior {
  private state: PoseidonPhaseState = 'PHASE_1';
  private animState: PoseidonAnimState = 'ENTERING';
  private animSubPhase: PoseidonAnimSubPhase = 'none';
  private animProgress = 0;
  private subPhaseProgress = 0;
  private time = 0;

  private entranceTimer = 0;
  private entranceProgress = 1;
  private transitionTimer = 0;
  private roarTriggered = false;
  private shockwaveProgress = 0;
  private defeatDisintegrate = 0;
  private defeatBubbleAccum = 0;

  // Atmospheric / Phase 2 ("Wrath of the Aegean")
  private abyssDarkness = 0;
  private lightningFlash = 0;
  private lightningX = 480;
  private lightningCooldown = 3.0;
  private runeGlow = 0.38;
  private eyeGlow = 0.48;
  private currentSpeedMult = 1.0;

  // Per-pose visual telemetry
  private hasTridentInHand = true;
  private tridentAngle = 0;
  private tridentThrust = 0;
  private tridentGlow = 0.25;
  private tridentTipX = POSEIDON_REST_X - 150;
  private tridentTipY = POSEIDON_REST_Y + 34;
  private tailCoilPhase = 0;
  private coilTightness = 0;
  private staggerFlash = false;
  private roarIntensity = 0;
  private obeliskShockwaveProgress = 0;
  private throwTargetLineAlpha = 0;
  private throwTargetY = 260;
  private catchSparkProgress = 0;
  private catchTimer = 0;
  private emptyHandedTimer = 0;
  private fishSlashDir: PoseidonSwarmDirection = 'tr_to_bl';
  private fishSlashArcAlpha = 0;
  private slamImpactAlpha = 0;
  private palmRingAlpha = 0;
  private lastRiptideLane: 0 | 1 | 2 = 1;
  private pendingRiptideLane: 0 | 1 | 2 = 1;

  // Attack scheduler
  private attackCooldown = 0.45;
  private activeMove: PoseidonMoveKind | null = null;
  private moveTimer = 0;
  private moveActionTriggered = false;
  private rotationIndex = 0;
  private nextSwarmDir: PoseidonSwarmDirection = 'tr_to_bl';
  private pendingSecondFishLaneTimer = 0;
  private pendingSecondFishLaneDir: PoseidonSwarmDirection = 'br_to_tl';

  // Active Poseidon entities & pools
  private thrownTridents: PoseidonThrownTrident[];
  private tridentSplitDone = false;
  private fallingRuins: PoseidonFallingRuin[] = [];
  private riptideDebris: PoseidonRiptideDebris[] = [];
  private whirlpools: PoseidonWhirlpool[] = [];
  private geysers: PoseidonGeyser[] = [];
  private torrents: PoseidonTorrentCascade[] = [];
  private fishLanes: PoseidonFishLane[] = [];
  private fishSwarm: PoseidonFishEntity[] = [];
  private plankton: PoseidonPlanktonSpec[] = [];
  private ventBubbles: PoseidonVentBubble[] = [];
  private leftVentAccum = 0;
  private rightVentAccum = 0;

  constructor() {
    this.thrownTridents = [
      this.createEmptyTrident(),
      this.createEmptyTrident(),
      this.createEmptyTrident(),
    ];
    this.fallingRuins = this.createFallingRuinPool();
    this.riptideDebris = this.createRiptideDebrisPool();
    this.whirlpools = [];
    this.geysers = [];
    this.torrents = this.createTorrentPool();
    this.fishLanes = this.createFishLanePool();
    this.fishSwarm = this.createFishSwarmPool();
    this.plankton = this.createPlanktonPool();
    this.ventBubbles = this.createVentBubblePool();
  }

  private createEmptyTrident(): PoseidonThrownTrident {
    return {
      active: false,
      phase: 'outgoing',
      x: POSEIDON_REST_X,
      y: POSEIDON_REST_Y,
      vx: 0,
      vy: 0,
      targetY: POSEIDON_REST_Y,
      hoverTimer: 0,
      age: 0,
    };
  }

  private createFallingRuinPool(): PoseidonFallingRuin[] {
    return Array.from({ length: 10 }, (_, id) => ({
      id,
      active: false,
      x: 200,
      y: -30,
      vy: 0,
      width: 44,
      height: 40,
      hp: 45,
      maxHp: 45,
      warningTimer: 0,
      maxWarning: 0.55,
      hitFlashTimer: 0,
      rotation: 0,
      vRot: 0,
      seed: id * 17.3,
    }));
  }

  private createRiptideDebrisPool(): PoseidonRiptideDebris[] {
    return Array.from({ length: 14 }, (_, id) => ({
      id,
      active: false,
      kind: id % 2 === 0 ? 'shield' : 'amphora',
      x: 0,
      y: 0,
      baseY: 0,
      vx: -460,
      vy: 0,
      radius: 21,
      hp: 38,
      maxHp: 38,
      hitFlashTimer: 0,
      rotation: 0,
      vRot: 7,
      age: 0,
      wobblePhase: id * 1.4,
    }));
  }

  private createTorrentPool(): PoseidonTorrentCascade[] {
    return Array.from({ length: 2 }, (_, id) => ({
      id,
      active: false,
      laneIndex: 1,
      phase: 'warning',
      x: 0,
      y: 194,
      width: VIRTUAL_WIDTH,
      height: 134,
      speed: 480,
      pushForce: 255,
      warningTimer: 0,
      maxWarning: 0.55,
      duration: 2.2,
      debrisSpawned: 0,
      debrisTotal: 5,
      debrisCooldown: 0,
      age: 0,
    }));
  }

  private createFishLanePool(): PoseidonFishLane[] {
    return Array.from({ length: 3 }, (_, id) => ({
      id,
      active: false,
      direction: 'tr_to_bl',
      startX: VIRTUAL_WIDTH + 30,
      startY: 20,
      endX: -50,
      endY: VIRTUAL_HEIGHT - 20,
      width: FISH_LANE_WIDTH,
      warningTimer: 0,
      maxWarning: FISH_LANE_WARNING,
      spawnTimer: 0,
      spawnDuration: FISH_SWARM_SPAWN_WINDOW,
      fishTotal: 14,
      fishSpawned: 0,
      phase2: false,
      age: 0,
    }));
  }

  private createFishSwarmPool(): PoseidonFishEntity[] {
    return Array.from({ length: 44 }, (_, id) => ({
      id,
      active: false,
      x: 0,
      y: 0,
      baseX: 0,
      baseY: 0,
      vx: -FISH_SPEED_P1,
      vy: 0,
      perpX: 0,
      perpY: 1,
      angle: Math.PI,
      radius: 14,
      hp: FISH_HP,
      maxHp: FISH_HP,
      hitFlashTimer: 0,
      wigglePhase: 0,
      wiggleAmp: 10,
      size: 1,
      colorIndex: id % 6,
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
    this.animSubPhase = 'none';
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
    this.animSubPhase = 'none';
    boss.x = POSEIDON_ENTRANCE_START_X;
    boss.baseY = POSEIDON_REST_Y;
    boss.y = POSEIDON_REST_Y;
    this.syncTridentTip(boss);
  }

  private resetCommon(boss: BossState, clearEnvParticles: boolean): void {
    this.state = 'PHASE_1';
    this.animSubPhase = 'none';
    this.animProgress = 0;
    this.subPhaseProgress = 0;
    this.time = 0;
    this.transitionTimer = 0;
    this.roarTriggered = false;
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

    this.hasTridentInHand = true;
    this.tridentAngle = 0;
    this.tridentThrust = 0;
    this.tridentGlow = 0.25;
    this.tailCoilPhase = 0;
    this.coilTightness = 0;
    this.staggerFlash = false;
    this.roarIntensity = 0;
    this.obeliskShockwaveProgress = 0;
    this.throwTargetLineAlpha = 0;
    this.throwTargetY = POSEIDON_REST_Y;
    this.catchSparkProgress = 0;
    this.catchTimer = 0;
    this.emptyHandedTimer = 0;
    this.fishSlashArcAlpha = 0;
    this.slamImpactAlpha = 0;
    this.palmRingAlpha = 0;

    this.attackCooldown = 0.45;
    this.activeMove = null;
    this.moveTimer = 0;
    this.moveActionTriggered = false;
    this.rotationIndex = 0;
    this.nextSwarmDir = 'tr_to_bl';
    this.pendingSecondFishLaneTimer = 0;
    this.leftVentAccum = 0;
    this.rightVentAccum = 0;

    this.clearActiveAttacks();
    if (clearEnvParticles) {
      this.clearUnderwaterParticleBuffers();
    }
    this.syncTridentTip(boss);
  }

  public clearActiveAttacks(): void {
    this.activeMove = null;
    this.moveTimer = 0;
    this.moveActionTriggered = false;
    this.pendingSecondFishLaneTimer = 0;
    this.emptyHandedTimer = 0;
    this.catchTimer = 0;
    this.hasTridentInHand = true;
    this.throwTargetLineAlpha = 0;
    this.fishSlashArcAlpha = 0;
    this.slamImpactAlpha = 0;
    this.palmRingAlpha = 0;
    this.obeliskShockwaveProgress = 0;
    this.catchSparkProgress = 0;
    this.tridentSplitDone = false;
    for (const tr of this.thrownTridents) tr.active = false;
    for (const r of this.fallingRuins) r.active = false;
    for (const d of this.riptideDebris) d.active = false;
    for (const t of this.torrents) t.active = false;
    for (const lane of this.fishLanes) lane.active = false;
    for (const f of this.fishSwarm) f.active = false;
    if (this.state !== 'AWAKENING' && this.animState !== 'DEFEATED') {
      this.animState = 'IDLE';
      this.animSubPhase = 'none';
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

  /**
   * Triggered automatically when Poseidon's Phase 1 5,000 HP hits 0 (or 5k damage in Endless Fury)!
   */
  public triggerPhase2Awakening(boss: BossState, cb: PoseidonBehaviorCallbacks): boolean {
    if (this.state !== 'PHASE_1') return false;
    this.state = 'AWAKENING';
    this.animState = 'PHASE_2_TRANSITION';
    this.animSubPhase = 'stagger';
    this.transitionTimer = 0;
    this.roarTriggered = false;
    this.shockwaveProgress = 0;
    this.coilTightness = 0;
    this.roarIntensity = 0;
    this.staggerFlash = false;
    this.clearActiveAttacks();

    boss.phase = 2;
    boss.isTransitioning = true;
    boss.enraged = true;
    if (!boss.immortal) {
      boss.maxHp = BOSS_PHASE2_HP;
      boss.hp = 0;
    }

    // Initial stagger bubble burst + clear lingering telegraphs
    for (let i = 0; i < 14; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 110;
      cb.spawnParticle({
        x: boss.x + (Math.random() - 0.5) * 50,
        y: boss.y - 20 + (Math.random() - 0.5) * 50,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 65,
        size: 5 + Math.random() * 6,
        life: 0.45 + Math.random() * 0.25,
        color: '#a8f6ff',
        shape: 'bubble',
        outline: true,
        gravity: -85,
      });
    }

    cb.addShake(11);
    cb.setFlashAlpha(0.32);
    cb.onAwakenStart();
    return true;
  }

  public updatePreview(dt: number, boss: BossState): void {
    this.time += dt;
    this.tailCoilPhase += dt * 2.1;
    this.animState = 'IDLE';
    this.animSubPhase = 'none';
    this.hasTridentInHand = true;
    boss.x = POSEIDON_REST_X;
    boss.baseY = POSEIDON_REST_Y;
    // Exact ±10px hover on 2.4s sine cycle
    boss.y = boss.baseY + Math.sin(this.time * ((Math.PI * 2) / 2.4)) * 10;
    this.tridentAngle = Math.sin(this.time * 1.4) * 0.04;
    this.tridentThrust = 0;
    this.tridentGlow = 0.24 + 0.12 * Math.sin(this.time * 3.0);
    this.syncTridentTip(boss);
    this.updateAmbientUnderwater(dt, false, null);
  }

  public updateDefeat(dt: number, boss: BossState, cb: PoseidonBehaviorCallbacks): void {
    this.time += dt;
    this.animState = 'DEFEATED';
    this.animSubPhase = 'none';
    this.defeatDisintegrate = Math.min(1, this.defeatDisintegrate + dt / 1.5);
    this.tailCoilPhase += dt * 5.2;
    this.clearActiveAttacks();
    this.updateAmbientUnderwater(dt, this.state === 'PHASE_2', null);

    this.defeatBubbleAccum += dt;
    if (this.defeatBubbleAccum >= 0.055) {
      this.defeatBubbleAccum = 0;
      const bx = boss.x + (Math.random() - 0.5) * 165;
      const by = boss.y + (Math.random() - 0.5) * 210;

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
    this.tailCoilPhase += dt * (isP2 ? 3.5 : 2.1);

    // Decay transient VFX arcs/rings cleanly
    if (this.obeliskShockwaveProgress > 0) {
      this.obeliskShockwaveProgress = Math.min(1, this.obeliskShockwaveProgress + dt * 2.5);
      if (this.obeliskShockwaveProgress >= 1) this.obeliskShockwaveProgress = 0;
    }
    if (this.fishSlashArcAlpha > 0) {
      this.fishSlashArcAlpha = Math.max(0, this.fishSlashArcAlpha - dt * 2.4);
    }
    if (this.slamImpactAlpha > 0) {
      this.slamImpactAlpha = Math.max(0, this.slamImpactAlpha - dt * 3.2);
    }
    if (this.catchSparkProgress > 0) {
      this.catchSparkProgress = Math.min(1, this.catchSparkProgress + dt * 4.5);
      if (this.catchSparkProgress >= 1) this.catchSparkProgress = 0;
    }

    this.updateAmbientUnderwater(dt, isP2, cb);

    // 1. Entrance glide
    if (this.entranceProgress < 1) {
      this.entranceTimer += dt;
      this.entranceProgress = clamp01(this.entranceTimer / POSEIDON_ENTRANCE_DURATION);
      const eased = easeOutCubic(this.entranceProgress);
      boss.x = POSEIDON_ENTRANCE_START_X + (POSEIDON_REST_X - POSEIDON_ENTRANCE_START_X) * eased;
      boss.baseY = POSEIDON_REST_Y;
      boss.y = boss.baseY + Math.sin(this.time * ((Math.PI * 2) / 2.4)) * 10;
      this.animState = this.entranceProgress < 1 ? 'ENTERING' : 'IDLE';
      this.animSubPhase = 'none';
      this.syncTridentTip(boss);
      return;
    }

    // 2. Phase 2 Transition Animation ("Wrath of the Aegean" — exact 2.3s!)
    if (this.state === 'AWAKENING') {
      this.updatePhase2Transition(dt, boss, cb);
      this.syncTridentTip(boss);
      return;
    }

    if (this.shockwaveProgress > 0 && this.shockwaveProgress < 1) {
      this.shockwaveProgress = Math.min(1, this.shockwaveProgress + dt * 2.0);
      if (this.shockwaveProgress >= 1) this.shockwaveProgress = 0;
    }

    // Living underwater figure-8 swim motion so Poseidon glides smoothly through the arena instead of hovering on one X!
    const hoverPeriod = isP2 ? 1.85 : 2.4;
    const hoverAmp = isP2 ? 16 : 12;
    const swimOmega = (Math.PI * 2) / hoverPeriod;
    const swimX = Math.sin(this.time * swimOmega * 0.5) * (isP2 ? 22 : 15);
    const swimY = Math.sin(this.time * swimOmega) * hoverAmp;
    boss.baseY = POSEIDON_REST_Y;
    boss.x = POSEIDON_REST_X + swimX;
    boss.y = boss.baseY + swimY;

    // Gentle fluke-tail swim bubbles trailing off Poseidon's tail as he glides
    if (Math.random() < (isP2 ? 0.34 : 0.2)) {
      cb.spawnParticle({
        x: boss.x - 95 + (Math.random() - 0.5) * 34,
        y: boss.y + 92 + (Math.random() - 0.5) * 28,
        vx: -28 - Math.random() * 24,
        vy: -36 - Math.random() * 34,
        size: 3.2 + Math.random() * 3.8,
        life: 0.45 + Math.random() * 0.3,
        color: '#8cf6ff',
        shape: 'bubble',
        outline: true,
        gravity: -40,
      });
    }

    // 3. Delayed second diagonal lane for Phase 2 Crossing X-Pattern Fish Swarm (0.6s after first)
    if (this.pendingSecondFishLaneTimer > 0) {
      this.pendingSecondFishLaneTimer -= dt;
      if (this.pendingSecondFishLaneTimer <= 0) {
        this.activateFishLane(this.pendingSecondFishLaneDir, true);
      }
    }

    // 4. Update all active projectiles & hazards
    this.updateThrownTrident(dt, boss, player, cb);
    this.updateFallingRuins(dt, player, cb);
    this.updateRiptideJetsAndDebris(dt, player, cb);
    this.updateFishLanesAndSwarm(dt, player, cb);

    // 5. Animation State Machine Update (Zero stuck frames!)
    if (this.animState === 'EMPTY_HANDED') {
      this.emptyHandedTimer += dt;
      this.animSubPhase = 'action';
      this.subPhaseProgress = clamp01(this.emptyHandedTimer / 1.4);
      // Magnetic recall sparks orbiting Poseidon's open right palm!
      if (Math.random() < 0.45) {
        const ang = Math.random() * Math.PI * 2;
        cb.spawnParticle({
          x: boss.x - 42 + Math.cos(ang) * 20,
          y: boss.y - 8 + Math.sin(ang) * 20,
          vx: -Math.cos(ang) * 45,
          vy: -Math.sin(ang) * 45,
          size: 3.5 + Math.random() * 2.5,
          life: 0.22,
          color: '#7ae5ff',
          shape: 'spark',
        });
      }
      // Safety fallback if all 3 tridents returned or timed out
      if (!this.hasActiveThrownTrident() || this.emptyHandedTimer > 3.2) {
        this.enterTridentCatch(boss, cb);
      }
    } else if (this.animState === 'TRIDENT_CATCH') {
      this.catchTimer += dt;
      this.animSubPhase = 'recovery';
      this.subPhaseProgress = clamp01(this.catchTimer / CATCH_DURATION);
      this.animProgress = this.subPhaseProgress;
      if (this.catchTimer >= CATCH_DURATION) {
        this.finishMoveToIdle(isP2);
      }
    } else if (this.activeMove !== null) {
      this.updateActiveMove(dt, boss, player, isP2, cb);
    } else {
      // Clean IDLE state
      this.animState = 'IDLE';
      this.animSubPhase = 'none';
      this.animProgress = 0;
      this.subPhaseProgress = 0;
      this.hasTridentInHand = true;
      this.coilTightness = Math.max(0, this.coilTightness - dt * 4);
      this.palmRingAlpha = Math.max(0, this.palmRingAlpha - dt * 5);
      this.throwTargetLineAlpha = Math.max(0, this.throwTargetLineAlpha - dt * 6);
      this.tridentGlow = isP2 ? 0.85 : 0.24 + 0.1 * Math.sin(this.time * 3);

      const cadence = isP2 ? 1.35 : 1.0;
      this.attackCooldown -= dt * cadence;
      if (this.attackCooldown <= 0) {
        this.startNextMove(player, isP2, cb);
      }
    }

    this.syncTridentTip(boss);
  }

  /**
   * 4-stage 2.3s Phase 2 Transition ("Wrath of the Aegean"):
   *   0.0 - 0.5s: Stagger (recoil 25px back, clutching chest, subtle rapid hit-flashes, bubble burst)
   *   0.5 - 1.3s: Coiling Power-Up (tight serpent coil, head dropped, swirling cyan streaks, HP refill starts)
   *   1.3 - 1.9s: Abyssal Roar & Eruption (head back, trident thrust straight up, 8px shake, shockwave, storm!)
   *   1.9 - 2.3s: Combat Resume (HP reaches 10,000, snaps into aggressive Phase 2 IDLE!)
   */
  private updatePhase2Transition(
    dt: number,
    boss: BossState,
    cb: PoseidonBehaviorCallbacks
  ): void {
    this.transitionTimer += dt;
    const t = this.transitionTimer;
    this.animState = 'PHASE_2_TRANSITION';
    this.animProgress = clamp01(t / TRANSITION_TOTAL_DUR);
    this.hasTridentInHand = true;

    boss.baseY = POSEIDON_REST_Y;
    boss.y = boss.baseY + Math.sin(this.time * 3.2) * 5;

    if (t < TRANSITION_STAGGER_END) {
      // Stage 1: Stagger (0.0s - 0.5s)
      const p = clamp01(t / TRANSITION_STAGGER_END);
      this.animSubPhase = 'stagger';
      this.subPhaseProgress = p;
      this.staggerFlash = Math.floor(t * 16) % 2 === 0;
      this.coilTightness = 0;
      this.roarIntensity = 0;
      // Recoil 25px backward
      boss.x = POSEIDON_REST_X + Math.sin(Math.min(1, p * 1.4) * Math.PI * 0.5) * 25;
      if (Math.random() < 0.35) {
        cb.spawnParticle({
          x: boss.x - 12 + (Math.random() - 0.5) * 40,
          y: boss.y - 30 + (Math.random() - 0.5) * 40,
          vx: (Math.random() - 0.5) * 60,
          vy: -70 - Math.random() * 55,
          size: 4 + Math.random() * 5,
          life: 0.4,
          color: '#b8f7ff',
          shape: 'bubble',
          outline: true,
        });
      }
    } else if (t < TRANSITION_COIL_END) {
      // Stage 2: Coiling Power-Up (0.5s - 1.3s)
      const p = clamp01((t - TRANSITION_STAGGER_END) / (TRANSITION_COIL_END - TRANSITION_STAGGER_END));
      const eased = easeInOutCubic(p);
      this.animSubPhase = 'coil';
      this.subPhaseProgress = p;
      this.staggerFlash = false;
      this.coilTightness = eased;
      this.roarIntensity = 0;
      boss.x = lerp(POSEIDON_REST_X + 25, POSEIDON_REST_X + 8, eased);
      this.abyssDarkness = eased * 0.45;
      this.runeGlow = lerp(0.38, 0.72, eased);
      this.eyeGlow = lerp(0.48, 0.8, eased);
      this.tridentGlow = lerp(0.35, 0.78, eased);

      // Smoothly begin refilling HUD boss HP bar toward 10,000 HP (0 -> 5,500)
      if (!boss.immortal) {
        boss.maxHp = BOSS_PHASE2_HP;
        boss.hp = Math.round(lerp(0, BOSS_PHASE2_HP * 0.55, eased));
      }

      // Swirling cyan-gold abyssal vortex streaks pulling inward toward Poseidon's body!
      if (Math.random() < 0.92) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 140 + Math.random() * 115;
        const sx = boss.x + Math.cos(ang) * dist;
        const sy = boss.y + Math.sin(ang) * dist;
        cb.spawnParticle({
          x: sx,
          y: sy,
          vx: (boss.x - sx) * 2.8,
          vy: (boss.y - sy) * 2.8,
          size: 5 + Math.random() * 6.5,
          life: 0.38,
          color: Math.random() < 0.7 ? '#4ef7ff' : '#ffe875',
          shape: 'bubble',
          outline: true,
        });
      }
    } else if (t < TRANSITION_ROAR_END) {
      // Stage 3: Abyssal Roar & Eruption (1.3s - 1.9s) — MASSIVE unmistakable impact!
      const p = clamp01((t - TRANSITION_COIL_END) / (TRANSITION_ROAR_END - TRANSITION_COIL_END));
      const eased = easeOutCubic(p);
      this.animSubPhase = 'roar';
      this.subPhaseProgress = p;
      this.staggerFlash = false;
      this.coilTightness = Math.max(0, 1 - p * 1.6);
      this.roarIntensity = Math.sin(Math.min(1, p * 1.15) * Math.PI * 0.75);
      boss.x = POSEIDON_REST_X + Math.sin(t * 52) * 5;

      if (!this.roarTriggered) {
        this.roarTriggered = true;
        this.shockwaveProgress = 0.02;
        this.lightningFlash = 1.0;
        this.lightningX = 360 + Math.random() * 240;
        cb.setFlashAlpha(0.72);
        cb.addShake(14);
        cb.onPhase2Roar();
        cb.onUnderwaterThunder();
        cb.spawnExplosion(boss.x - 10, boss.y - 36, '#5cf4ff', 42);
        cb.spawnHitSparks(boss.x - 10, boss.y - 24, '#ffe875', 22);
      }

      if (p < 0.72) {
        cb.addShake(12);
      }

      this.abyssDarkness = lerp(0.45, 1.0, eased);
      this.runeGlow = lerp(0.72, 1.0, eased);
      this.eyeGlow = 1.0;
      this.tridentGlow = 1.0;
      this.currentSpeedMult = lerp(1.0, 1.85, eased);
      this.shockwaveProgress = clamp01(p * 1.12);

      if (!boss.immortal) {
        boss.maxHp = BOSS_PHASE2_HP;
        boss.hp = Math.round(lerp(BOSS_PHASE2_HP * 0.55, BOSS_PHASE2_HP * 0.94, eased));
      }
    } else if (t < TRANSITION_TOTAL_DUR) {
      // Stage 4: Combat Resume (1.9s - 2.3s)
      const p = clamp01((t - TRANSITION_ROAR_END) / (TRANSITION_TOTAL_DUR - TRANSITION_ROAR_END));
      const eased = easeInOutCubic(p);
      this.animSubPhase = 'resume';
      this.subPhaseProgress = p;
      this.staggerFlash = false;
      this.coilTightness = 0;
      this.roarIntensity = Math.max(0, 1 - p * 2.2);
      boss.x = POSEIDON_REST_X;
      this.abyssDarkness = 1.0;
      this.runeGlow = 1.0;
      this.eyeGlow = 1.0;
      this.tridentGlow = 0.88;
      this.currentSpeedMult = 1.85;
      this.shockwaveProgress = 0;

      if (!boss.immortal) {
        boss.maxHp = BOSS_PHASE2_HP;
        boss.hp = Math.round(lerp(BOSS_PHASE2_HP * 0.94, BOSS_PHASE2_HP, eased));
      }
    } else {
      // Transition complete -> Enter aggressive Phase 2 (10,000 HP)!
      this.state = 'PHASE_2';
      this.animState = 'IDLE';
      this.animSubPhase = 'none';
      this.animProgress = 0;
      this.subPhaseProgress = 0;
      this.abyssDarkness = 1.0;
      this.runeGlow = 1.0;
      this.eyeGlow = 1.0;
      this.tridentGlow = 0.88;
      this.currentSpeedMult = 1.85;
      this.coilTightness = 0;
      this.roarIntensity = 0;
      this.staggerFlash = false;
      this.shockwaveProgress = 0;
      boss.phase = 2;
      boss.isTransitioning = false;
      boss.enraged = true;
      if (!boss.immortal) {
        boss.maxHp = BOSS_PHASE2_HP;
        boss.hp = BOSS_PHASE2_HP;
      }
      this.attackCooldown = 0.3;
      this.rotationIndex = 0;
      cb.onAwakenComplete();
    }
  }

  private startNextMove(
    player: PlayerState,
    isP2: boolean,
    cb: PoseidonBehaviorCallbacks
  ): void {
    const seq: readonly PoseidonMoveKind[] = [
      'trident_throw',
      'fish_command',
      'earthshaker_slam',
      'riptide_jet',
    ];
    let chosen = seq[this.rotationIndex % seq.length];
    this.rotationIndex += 1;

    // Never launch a trident throw if Poseidon is somehow empty-handed or a trident is still active
    if (chosen === 'trident_throw' && (!this.hasTridentInHand || this.hasActiveThrownTrident())) {
      chosen = 'fish_command';
    }

    this.activeMove = chosen;
    this.moveTimer = 0;
    this.moveActionTriggered = false;
    this.animProgress = 0;
    this.subPhaseProgress = 0;
    this.animSubPhase = 'windup';

    switch (chosen) {
      case 'obelisk_summon':
        this.animState = 'OBELISK_SUMMON';
        break;
      case 'trident_throw':
        this.animState = 'TRIDENT_THROW';
        this.throwTargetY = Math.max(76, Math.min(PLAY_FLOOR_Y - 68, player.y));
        cb.onTridentCharge();
        break;
      case 'fish_command':
        this.animState = 'FISH_COMMAND';
        this.fishSlashDir = isP2 ? 'tr_to_bl' : this.nextSwarmDir;
        this.nextSwarmDir = this.fishSlashDir === 'tr_to_bl' ? 'br_to_tl' : 'tr_to_bl';
        cb.onTridentCommand();
        break;
      case 'earthshaker_slam':
        this.animState = 'EARTHSHAKER_SLAM';
        break;
      case 'riptide_jet': {
        this.animState = 'RIPTIDE_JET';
        // Pick a fresh lane (top, middle, or bottom) distinct from the last jet
        const candidates = ([0, 1, 2] as const).filter((l) => l !== this.lastRiptideLane);
        const chosenLane = candidates[Math.floor(Math.random() * candidates.length)];
        this.lastRiptideLane = chosenLane;
        this.pendingRiptideLane = chosenLane;
        this.startRiptideWarning(chosenLane, isP2);
        cb.onTridentCommand();
        break;
      }
    }
  }

  private updateActiveMove(
    dt: number,
    boss: BossState,
    player: PlayerState,
    isP2: boolean,
    cb: PoseidonBehaviorCallbacks
  ): void {
    this.moveTimer += dt;
    const t = this.moveTimer;

    switch (this.activeMove) {
      case 'obelisk_summon': {
        // Windup 0.35s -> Action 0.25s -> Recovery 0.30s (Total 0.90s)
        const total = OBELISK_WINDUP + OBELISK_ACTION + OBELISK_RECOVERY;
        this.animProgress = clamp01(t / total);

        if (t < OBELISK_WINDUP) {
          this.animSubPhase = 'windup';
          this.subPhaseProgress = clamp01(t / OBELISK_WINDUP);
          this.tridentGlow = 0.4 + 0.6 * this.subPhaseProgress;
        } else if (t < OBELISK_WINDUP + OBELISK_ACTION) {
          this.animSubPhase = 'action';
          this.subPhaseProgress = clamp01((t - OBELISK_WINDUP) / OBELISK_ACTION);
          this.tridentGlow = 1.0;
          if (!this.moveActionTriggered) {
            this.moveActionTriggered = true;
            this.obeliskShockwaveProgress = 0.02;
            cb.addShake(6);
            cb.onSummonMarbleColumn(isP2 ? 1.2 : 1.0);
          }
        } else if (t < total) {
          this.animSubPhase = 'recovery';
          this.subPhaseProgress = clamp01((t - OBELISK_WINDUP - OBELISK_ACTION) / OBELISK_RECOVERY);
          this.tridentGlow = lerp(0.85, isP2 ? 0.85 : 0.25, this.subPhaseProgress);
        } else {
          this.finishMoveToIdle(isP2, true);
        }
        break;
      }

      case 'trident_throw': {
        // Windup 0.60s -> Throw 0.15s -> EMPTY_HANDED (while in flight) -> TRIDENT_CATCH 0.25s
        const total = THROW_WINDUP + THROW_ACTION;
        this.animProgress = clamp01(t / total);

        if (t < THROW_WINDUP) {
          this.animSubPhase = 'windup';
          this.subPhaseProgress = clamp01(t / THROW_WINDUP);
          // Smoothly track player's Y during first 70% of windup, then lock line!
          if (this.subPhaseProgress < 0.72) {
            const desiredY = Math.max(76, Math.min(PLAY_FLOOR_Y - 68, player.y));
            this.throwTargetY += (desiredY - this.throwTargetY) * Math.min(1, dt * 8);
          }
          this.throwTargetLineAlpha = Math.min(1, this.subPhaseProgress * 1.8);
          this.tridentGlow = 0.45 + 0.55 * this.subPhaseProgress;
        } else if (t < total) {
          this.animSubPhase = 'action';
          this.subPhaseProgress = clamp01((t - THROW_WINDUP) / THROW_ACTION);
          this.throwTargetLineAlpha = Math.max(0, 1 - this.subPhaseProgress * 2.5);
          if (!this.moveActionTriggered) {
            this.moveActionTriggered = true;
            this.launchThrownTrident(boss, isP2, cb);
          }
        } else {
          // Guarantee trident actually launches even if a frame step jumped past the action window
          if (!this.moveActionTriggered) {
            this.moveActionTriggered = true;
            this.launchThrownTrident(boss, isP2, cb);
          }
          // Enter EMPTY_HANDED stance while the trident flies out & returns!
          this.throwTargetLineAlpha = 0;
          this.activeMove = null;
          this.animState = 'EMPTY_HANDED';
          this.animSubPhase = 'action';
          this.emptyHandedTimer = 0;
        }
        break;
      }

      case 'fish_command': {
        // Windup 0.40s -> Action 0.30s -> Recovery 0.30s (Total 1.00s)
        const total = FISH_WINDUP + FISH_ACTION + FISH_RECOVERY;
        this.animProgress = clamp01(t / total);

        if (t < FISH_WINDUP) {
          this.animSubPhase = 'windup';
          this.subPhaseProgress = clamp01(t / FISH_WINDUP);
          this.tridentGlow = 0.5 + 0.5 * this.subPhaseProgress;
        } else if (t < FISH_WINDUP + FISH_ACTION) {
          this.animSubPhase = 'action';
          this.subPhaseProgress = clamp01((t - FISH_WINDUP) / FISH_ACTION);
          this.tridentGlow = 1.0;
          if (!this.moveActionTriggered) {
            this.moveActionTriggered = true;
            this.fishSlashArcAlpha = 1.0;
            cb.addShake(5);
            this.beginFishSwarmCommand(isP2, cb);
          }
        } else if (t < total) {
          this.animSubPhase = 'recovery';
          this.subPhaseProgress = clamp01((t - FISH_WINDUP - FISH_ACTION) / FISH_RECOVERY);
          this.tridentGlow = lerp(0.9, isP2 ? 0.85 : 0.25, this.subPhaseProgress);
        } else {
          this.finishMoveToIdle(isP2);
        }
        break;
      }

      case 'earthshaker_slam': {
        // Windup 0.50s -> Action 0.25s -> Recovery 0.35s (Total 1.10s)
        const total = SLAM_WINDUP + SLAM_ACTION + SLAM_RECOVERY;
        this.animProgress = clamp01(t / total);

        if (t < SLAM_WINDUP) {
          this.animSubPhase = 'windup';
          this.subPhaseProgress = clamp01(t / SLAM_WINDUP);
          this.coilTightness = easeOutCubic(this.subPhaseProgress) * 0.75;
          this.tridentGlow = 0.5 + 0.5 * this.subPhaseProgress;
        } else if (t < SLAM_WINDUP + SLAM_ACTION) {
          this.animSubPhase = 'action';
          this.subPhaseProgress = clamp01((t - SLAM_WINDUP) / SLAM_ACTION);
          this.coilTightness = Math.max(0, 0.75 * (1 - this.subPhaseProgress * 2));
          this.tridentGlow = 1.0;
          if (!this.moveActionTriggered) {
            this.moveActionTriggered = true;
            this.slamImpactAlpha = 1.0;
            this.obeliskShockwaveProgress = 0.02;
            cb.addShake(7);
            cb.onEarthshakerSlam();
            this.spawnFallingRuins(player, isP2);
          }
        } else if (t < total) {
          this.animSubPhase = 'recovery';
          this.subPhaseProgress = clamp01((t - SLAM_WINDUP - SLAM_ACTION) / SLAM_RECOVERY);
          this.coilTightness = 0;
          this.tridentGlow = lerp(0.85, isP2 ? 0.85 : 0.25, this.subPhaseProgress);
        } else {
          this.finishMoveToIdle(isP2);
        }
        break;
      }

      case 'riptide_jet': {
        // Trident sweep blasting a horizontal water current + broken Greek shields/amphoras across one lane
        const total = RIPTIDE_WINDUP + RIPTIDE_ACTION + RIPTIDE_RECOVERY;
        this.animProgress = clamp01(t / total);

        if (t < RIPTIDE_WINDUP) {
          this.animSubPhase = 'windup';
          this.subPhaseProgress = clamp01(t / RIPTIDE_WINDUP);
          this.tridentGlow = 0.5 + 0.5 * this.subPhaseProgress;
        } else if (t < RIPTIDE_WINDUP + RIPTIDE_ACTION) {
          this.animSubPhase = 'action';
          this.subPhaseProgress = clamp01((t - RIPTIDE_WINDUP) / RIPTIDE_ACTION);
          this.tridentGlow = 1.0;
          if (!this.moveActionTriggered) {
            this.moveActionTriggered = true;
            this.activateRiptideCurrent(this.pendingRiptideLane, isP2, cb);
          }
        } else if (t < total) {
          this.animSubPhase = 'recovery';
          this.subPhaseProgress = clamp01((t - RIPTIDE_WINDUP - RIPTIDE_ACTION) / RIPTIDE_RECOVERY);
          this.tridentGlow = lerp(0.9, isP2 ? 0.85 : 0.25, this.subPhaseProgress);
        } else {
          this.finishMoveToIdle(isP2);
        }
        break;
      }
    }
  }

  private finishMoveToIdle(isP2: boolean, quickFollowUp = false): void {
    this.activeMove = null;
    this.moveTimer = 0;
    this.moveActionTriggered = false;
    this.animState = 'IDLE';
    this.animSubPhase = 'none';
    this.animProgress = 0;
    this.subPhaseProgress = 0;
    this.hasTridentInHand = true;
    this.throwTargetLineAlpha = 0;
    this.palmRingAlpha = 0;
    this.coilTightness = 0;
    this.attackCooldown = quickFollowUp
      ? isP2
        ? 0.26
        : 0.42
      : isP2
        ? 0.34 + Math.random() * 0.16
        : 0.58 + Math.random() * 0.2;
  }

  private hasActiveThrownTrident(): boolean {
    for (let i = 0; i < this.thrownTridents.length; i++) {
      if (this.thrownTridents[i].active) return true;
    }
    return false;
  }

  private launchThrownTrident(
    boss: BossState,
    isP2: boolean,
    cb: PoseidonBehaviorCallbacks
  ): void {
    this.hasTridentInHand = false;
    this.tridentSplitDone = false;
    // 25% slower trident travel speed for clean readability
    const speed = isP2 ? 615 : 518;
    for (let i = 1; i < this.thrownTridents.length; i++) {
      this.thrownTridents[i].active = false;
    }
    const lead = this.thrownTridents[0];
    lead.active = true;
    lead.phase = 'outgoing';
    lead.x = boss.x - 110;
    lead.y = this.throwTargetY;
    lead.targetY = this.throwTargetY;
    lead.vx = -speed;
    lead.vy = 0;
    lead.hoverTimer = 0.18;
    lead.age = 0;
    cb.onTridentThrow();
    cb.addShake(5.5);
    cb.spawnHitSparks(boss.x - 115, this.throwTargetY, '#ffe875', 10);
  }

  private enterTridentCatch(boss: BossState, cb: PoseidonBehaviorCallbacks): void {
    for (const tr of this.thrownTridents) tr.active = false;
    this.tridentSplitDone = false;
    this.hasTridentInHand = true;
    this.animState = 'TRIDENT_CATCH';
    this.animSubPhase = 'recovery';
    this.catchTimer = 0;
    this.catchSparkProgress = 0.02;
    cb.onTridentCatch();
    cb.addShake(4);
    cb.spawnHitSparks(boss.x - 52, boss.y - 4, '#fff29c', 12);
  }

  private updateThrownTrident(
    dt: number,
    boss: BossState,
    player: PlayerState,
    cb: PoseidonBehaviorCallbacks
  ): void {
    const lead = this.thrownTridents[0];
    const isP2 = this.state === 'PHASE_2';

    // Split lead trident into 3 wide-spread tridents flying in 3 different directions!
    if (!this.tridentSplitDone && lead.active && lead.phase === 'outgoing' && lead.age >= 0.14) {
      this.tridentSplitDone = true;
      const speed = isP2 ? 615 : 518;
      // Wide ±32° spread (0.56 rad) leaves generous dodging lanes between all 3 tridents
      const spreadAngles = [-0.56, 0.56];
      for (let s = 0; s < spreadAngles.length; s++) {
        const clone = this.thrownTridents[s + 1];
        const ang = spreadAngles[s];
        clone.active = true;
        clone.phase = 'outgoing';
        clone.x = lead.x;
        clone.y = lead.y;
        clone.targetY = lead.targetY;
        clone.vx = -Math.cos(ang) * speed;
        clone.vy = Math.sin(ang) * speed;
        clone.hoverTimer = isP2 ? 0.12 : 0.2;
        clone.age = lead.age;
      }
      cb.spawnHitSparks(lead.x, lead.y, '#7ae5ff', 14);
      cb.spawnParticle({
        x: lead.x,
        y: lead.y,
        vx: 0,
        vy: 0,
        size: 46,
        life: 0.24,
        color: '#9cf8ff',
        shape: 'ring',
      });
    }

    let anyActive = false;
    for (let i = 0; i < this.thrownTridents.length; i++) {
      const tr = this.thrownTridents[i];
      if (!tr.active) continue;
      tr.age += dt;

      if (tr.phase === 'outgoing') {
        tr.x += tr.vx * dt;
        tr.y += tr.vy * dt;
        if (Math.random() < 0.45) {
          cb.spawnParticle({
            x: tr.x + 32,
            y: tr.y + (Math.random() - 0.5) * 12,
            vx: 40,
            vy: (Math.random() - 0.5) * 30,
            size: 3.5 + Math.random() * 3.5,
            life: 0.22,
            color: '#7ae5ff',
            shape: 'bubble',
            outline: true,
          });
        }
        if (tr.x <= 66 || tr.y <= 54 || tr.y >= PLAY_FLOOR_Y - 38) {
          tr.x = Math.max(66, tr.x);
          tr.y = Math.max(54, Math.min(PLAY_FLOOR_Y - 38, tr.y));
          tr.phase = 'hover';
          tr.hoverTimer = isP2 ? 0.12 : 0.2;
        }
      } else if (tr.phase === 'hover') {
        tr.hoverTimer -= dt;
        if (tr.hoverTimer <= 0) {
          tr.phase = 'returning';
        }
      } else {
        // Magnetic recall back into Poseidon's empty right hand!
        const catchX = boss.x - 52;
        const catchY = boss.y - 4;
        const dx = catchX - tr.x;
        const dy = catchY - tr.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const retSpeed = isP2 ? 660 : 570;
        tr.vx = (dx / dist) * retSpeed;
        tr.vy = (dy / dist) * retSpeed;
        tr.x += tr.vx * dt;
        tr.y += tr.vy * dt;

        if (dist <= 38) {
          tr.active = false;
          cb.spawnHitSparks(catchX, catchY, '#fff29c', 6);
          continue;
        }
      }

      anyActive = true;

      // Oriented blade hitbox against player (handles straight & diagonal split tridents accurately)
      const spd = Math.max(1, Math.hypot(tr.vx, tr.vy));
      const ux = tr.vx / spd;
      const uy = tr.vy / spd;
      const px = player.x - tr.x;
      const py = player.y - tr.y;
      const along = px * ux + py * uy;
      const perp = Math.abs(-px * uy + py * ux);
      if (Math.abs(along) <= 50 + player.radius && perp <= 14 + player.radius) {
        cb.onDamagePlayer();
      }
    }

    if (!this.hasTridentInHand && !anyActive && this.animState === 'EMPTY_HANDED') {
      this.enterTridentCatch(boss, cb);
    }
  }

  private spawnFallingRuins(player: PlayerState, isP2: boolean): void {
    const count = isP2 ? 6 : 4;
    // Spread across the playable left/center arena with guaranteed navigable gaps + one tracking near player
    const laneXs: number[] = [];
    const spanStart = 76;
    const spanEnd = 548;
    const step = (spanEnd - spanStart) / count;
    for (let i = 0; i < count; i++) {
      const jitter = (Math.random() - 0.5) * (step * 0.42);
      const x =
        i === 1
          ? Math.max(82, Math.min(545, player.x + (Math.random() - 0.5) * 40))
          : spanStart + step * (i + 0.5) + jitter;
      laneXs.push(x);
    }

    for (let i = 0; i < laneXs.length; i++) {
      const slot = this.fallingRuins.find((r) => !r.active);
      if (!slot) break;
      slot.active = true;
      slot.x = laneXs[i];
      slot.y = 52;
      slot.vy = 45;
      slot.width = 42 + (i % 3) * 6;
      slot.height = 38 + (i % 2) * 8;
      slot.hp = 46;
      slot.maxHp = 46;
      slot.maxWarning = 0.26 + i * 0.08;
      slot.warningTimer = slot.maxWarning;
      slot.hitFlashTimer = 0;
      slot.rotation = (Math.random() - 0.5) * 0.5;
      slot.vRot = (Math.random() < 0.5 ? 1 : -1) * (1.2 + Math.random() * 1.4);
      slot.seed = Math.random() * 100;
    }
  }

  private updateFallingRuins(
    dt: number,
    player: PlayerState,
    cb: PoseidonBehaviorCallbacks
  ): void {
    const isP2 = this.state === 'PHASE_2';
    for (const r of this.fallingRuins) {
      if (!r.active) continue;
      r.hitFlashTimer = Math.max(0, r.hitFlashTimer - dt);

      if (r.warningTimer > 0) {
        r.warningTimer -= dt;
        // Crumbling dust & tiny bubbles drifting down from ceiling warning spot
        if (Math.random() < 0.32) {
          cb.spawnParticle({
            x: r.x + (Math.random() - 0.5) * 26,
            y: 12,
            vx: (Math.random() - 0.5) * 20,
            vy: 60 + Math.random() * 55,
            size: 3.5 + Math.random() * 3,
            life: 0.3,
            color: '#c9e8ed',
            shape: 'debris',
            outline: true,
          });
        }
        continue;
      }

      // Gravity-accelerated underwater plummet (+20% faster!)
      r.vy = Math.min(isP2 ? 468 : 384, r.vy + (isP2 ? 576 : 456) * dt);
      r.y += r.vy * dt;
      r.rotation += r.vRot * dt;

      if (r.y > PLAY_FLOOR_Y + 34) {
        r.active = false;
        cb.spawnExplosion(r.x, PLAY_FLOOR_Y - 4, '#9cc8d4', 6);
        continue;
      }

      if (
        Math.abs(player.x - r.x) <= r.width * 0.44 + player.radius &&
        Math.abs(player.y - r.y) <= r.height * 0.44 + player.radius
      ) {
        r.active = false;
        cb.onDamagePlayer();
        cb.spawnExplosion(r.x, r.y, '#cfe9ed', 10);
      }
    }
  }

  private startRiptideWarning(laneIndex: 0 | 1 | 2, isP2: boolean): void {
    const slot = this.torrents.find((t) => !t.active) ?? this.torrents[0];
    if (!slot) return;
    const lane = RIPTIDE_LANES[laneIndex];
    slot.active = true;
    slot.laneIndex = laneIndex;
    slot.phase = 'warning';
    slot.x = 0;
    slot.y = lane.y;
    slot.width = VIRTUAL_WIDTH;
    slot.height = lane.height;
    slot.speed = isP2 ? 520 : 450;
    slot.pushForce = isP2 ? 320 : 255;
    slot.maxWarning = RIPTIDE_WINDUP + 0.08;
    slot.warningTimer = slot.maxWarning;
    slot.duration = isP2 ? 2.55 : 2.2;
    slot.debrisTotal = isP2 ? 7 : 5;
    slot.debrisSpawned = 0;
    slot.debrisCooldown = 0.05;
    slot.age = 0;
  }

  private activateRiptideCurrent(
    laneIndex: 0 | 1 | 2,
    isP2: boolean,
    cb: PoseidonBehaviorCallbacks
  ): void {
    let slot = this.torrents.find((t) => t.active && t.laneIndex === laneIndex);
    if (!slot) {
      this.startRiptideWarning(laneIndex, isP2);
      slot = this.torrents.find((t) => t.active && t.laneIndex === laneIndex);
    }
    if (!slot) return;
    slot.phase = 'active';
    slot.warningTimer = 0;
    slot.age = 0;
    slot.debrisCooldown = 0.04;
    cb.onTorrentCascade();
    cb.addShake(6);
  }

  private spawnRiptideDebris(lane: PoseidonTorrentCascade): void {
    const slot = this.riptideDebris.find((d) => !d.active);
    if (!slot) return;
    const laneY = lane.y + 28 + Math.random() * Math.max(20, lane.height - 56);
    const kind: 'shield' | 'amphora' = lane.debrisSpawned % 2 === 0 ? 'shield' : 'amphora';
    slot.active = true;
    slot.kind = kind;
    slot.x = VIRTUAL_WIDTH + 34;
    slot.y = laneY;
    slot.baseY = laneY;
    slot.vx = -(lane.speed * (0.94 + Math.random() * 0.16));
    slot.vy = 0;
    slot.radius = kind === 'shield' ? 22 : 19;
    slot.hp = 38;
    slot.maxHp = 38;
    slot.hitFlashTimer = 0;
    slot.rotation = Math.random() * Math.PI * 2;
    slot.vRot = (Math.random() < 0.5 ? -1 : 1) * (6.5 + Math.random() * 4.0);
    slot.age = 0;
    slot.wobblePhase = Math.random() * Math.PI * 2;
  }

  private updateRiptideJetsAndDebris(
    dt: number,
    player: PlayerState,
    cb: PoseidonBehaviorCallbacks
  ): void {
    for (const lane of this.torrents) {
      if (!lane.active) continue;
      lane.age += dt;

      if (lane.phase === 'warning') {
        lane.warningTimer -= dt;
        if (lane.warningTimer <= 0) {
          lane.phase = 'active';
          lane.age = 0;
        }
        continue;
      }

      // Push player's plane backward (left) whenever inside the active riptide jet lane!
      if (player.y + player.radius > lane.y && player.y - player.radius < lane.y + lane.height) {
        player.x = Math.max(52, player.x - lane.pushForce * dt);
        if (Math.random() < 0.45) {
          cb.spawnParticle({
            x: player.x - 16,
            y: player.y + (Math.random() - 0.5) * 26,
            vx: -210 - Math.random() * 80,
            vy: (Math.random() - 0.5) * 40,
            size: 4 + Math.random() * 4,
            life: 0.24,
            color: '#c4fbff',
            shape: 'bubble',
            outline: true,
          });
        }
      }

      // Stream bubbles along the roaring horizontal current
      if (Math.random() < 0.72) {
        cb.spawnParticle({
          x: VIRTUAL_WIDTH + 10,
          y: lane.y + 12 + Math.random() * (lane.height - 24),
          vx: -(lane.speed * 0.9),
          vy: (Math.random() - 0.5) * 24,
          size: 3.5 + Math.random() * 4.5,
          life: 0.48,
          color: Math.random() < 0.5 ? '#c4fbff' : '#7ae5ff',
          shape: 'bubble',
          outline: true,
        });
      }

      // Hurl staggered spinning broken Greek shields and amphoras down the stream
      lane.debrisCooldown -= dt;
      if (lane.debrisSpawned < lane.debrisTotal && lane.debrisCooldown <= 0) {
        this.spawnRiptideDebris(lane);
        lane.debrisSpawned += 1;
        lane.debrisCooldown = Math.max(0.24, (lane.duration - 0.35) / Math.max(1, lane.debrisTotal));
      }

      if (lane.age >= lane.duration) {
        lane.active = false;
      }
    }

    for (const d of this.riptideDebris) {
      if (!d.active) continue;
      d.age += dt;
      d.hitFlashTimer = Math.max(0, d.hitFlashTimer - dt);
      d.x += d.vx * dt;
      d.y = d.baseY + Math.sin(d.age * 6.4 + d.wobblePhase) * 9;
      d.rotation += d.vRot * dt;

      if (d.x < -60) {
        d.active = false;
        continue;
      }

      if (Math.hypot(player.x - d.x, player.y - d.y) <= d.radius * 0.82 + player.radius) {
        d.active = false;
        cb.onDamagePlayer();
        cb.onHydroBubbleBurst();
        cb.spawnExplosion(d.x, d.y, d.kind === 'shield' ? '#d9a441' : '#d97248', 10);
      }
    }
  }

  private beginFishSwarmCommand(isP2: boolean, cb: PoseidonBehaviorCallbacks): void {
    if (isP2) {
      this.activateFishLane('tr_to_bl', true);
      this.pendingSecondFishLaneDir = 'br_to_tl';
      this.pendingSecondFishLaneTimer = 0.6;
    } else {
      this.activateFishLane(this.fishSlashDir, false);
    }
    cb.spawnHitSparks(this.tridentTipX, this.tridentTipY, '#ffe875', 10);
  }

  private activateFishLane(direction: PoseidonSwarmDirection, isP2: boolean): void {
    const slot = this.fishLanes.find((l) => !l.active);
    if (!slot) return;

    slot.active = true;
    slot.direction = direction;
    if (direction === 'tr_to_bl') {
      slot.startX = VIRTUAL_WIDTH + 34;
      slot.startY = 36;
      slot.endX = -54;
      slot.endY = PLAY_FLOOR_Y - 10;
    } else {
      slot.startX = VIRTUAL_WIDTH + 34;
      slot.startY = PLAY_FLOOR_Y - 12;
      slot.endX = -54;
      slot.endY = 38;
    }
    slot.width = FISH_LANE_WIDTH;
    slot.warningTimer = FISH_LANE_WARNING;
    slot.maxWarning = FISH_LANE_WARNING;
    slot.spawnTimer = 0;
    slot.spawnDuration = FISH_SWARM_SPAWN_WINDOW;
    slot.fishTotal = 12 + Math.floor(Math.random() * 5);
    slot.fishSpawned = 0;
    slot.phase2 = isP2;
    slot.age = 0;
  }

  private updateFishLanesAndSwarm(
    dt: number,
    player: PlayerState,
    cb: PoseidonBehaviorCallbacks
  ): void {
    for (const lane of this.fishLanes) {
      if (!lane.active) continue;
      lane.age += dt;

      const dx = lane.endX - lane.startX;
      const dy = lane.endY - lane.startY;
      const len = Math.max(1, Math.hypot(dx, dy));
      const ux = dx / len;
      const uy = dy / len;
      const px = -uy;
      const py = ux;

      if (Math.random() < 0.6) {
        const along = Math.random();
        const lateral = (Math.random() - 0.5) * lane.width * 0.82;
        cb.spawnParticle({
          x: lane.startX + dx * along + px * lateral,
          y: lane.startY + dy * along + py * lateral,
          vx: ux * 220,
          vy: uy * 220,
          size: 3 + Math.random() * 3.5,
          life: 0.34,
          color: '#b8f7ff',
          shape: 'bubble',
          outline: true,
        });
      }

      if (lane.warningTimer > 0) {
        lane.warningTimer -= dt;
        if (lane.warningTimer <= 0) {
          cb.onFishSwarmStart();
        }
        continue;
      }

      lane.spawnTimer += dt;
      const desiredSpawned = Math.min(
        lane.fishTotal,
        Math.floor((lane.spawnTimer / lane.spawnDuration) * lane.fishTotal) + 1
      );
      while (lane.fishSpawned < desiredSpawned) {
        this.spawnSingleSwarmFish(lane, ux, uy, px, py);
        lane.fishSpawned += 1;
      }

      if (lane.fishSpawned >= lane.fishTotal && lane.spawnTimer >= lane.spawnDuration + 0.35) {
        lane.active = false;
      }
    }

    for (const fish of this.fishSwarm) {
      if (!fish.active) continue;
      fish.age += dt;
      fish.hitFlashTimer = Math.max(0, fish.hitFlashTimer - dt);

      fish.baseX += fish.vx * dt;
      fish.baseY += fish.vy * dt;
      const wiggle = Math.sin(fish.age * 11.5 + fish.wigglePhase) * fish.wiggleAmp;
      fish.x = fish.baseX + fish.perpX * wiggle;
      fish.y = fish.baseY + fish.perpY * wiggle;

      if (
        fish.baseX < -90 ||
        fish.baseX > VIRTUAL_WIDTH + 120 ||
        fish.baseY < -90 ||
        fish.baseY > VIRTUAL_HEIGHT + 90
      ) {
        fish.active = false;
        continue;
      }

      if (Math.hypot(player.x - fish.x, player.y - fish.y) <= fish.radius * 0.8 + player.radius) {
        fish.active = false;
        cb.onDamagePlayer();
        cb.spawnExplosion(fish.x, fish.y, '#7ae5ff', 6);
      }
    }
  }

  private spawnSingleSwarmFish(
    lane: PoseidonFishLane,
    ux: number,
    uy: number,
    px: number,
    py: number
  ): void {
    const slot = this.fishSwarm.find((f) => !f.active);
    if (!slot) return;

    const speed = (lane.phase2 ? FISH_SPEED_P2 : FISH_SPEED_P1) * (0.93 + Math.random() * 0.14);
    const lateral = (Math.random() - 0.5) * (lane.width * 0.78);
    const startX = lane.startX + px * lateral;
    const startY = lane.startY + py * lateral;

    slot.active = true;
    slot.baseX = startX;
    slot.baseY = startY;
    slot.x = startX;
    slot.y = startY;
    slot.vx = ux * speed;
    slot.vy = uy * speed;
    slot.perpX = px;
    slot.perpY = py;
    slot.angle = Math.atan2(uy, ux);
    slot.radius = 13.5;
    slot.hp = FISH_HP;
    slot.maxHp = FISH_HP;
    slot.hitFlashTimer = 0;
    slot.wigglePhase = Math.random() * Math.PI * 2;
    slot.wiggleAmp = 9 + Math.random() * 3;
    slot.size = 0.88 + Math.random() * 0.24;
    slot.colorIndex = Math.floor(Math.random() * 6);
    slot.age = 0;
  }

  /** Shootable entities: Fish Swarm, Falling Marble Ruins, and Pressurized Hydro-Bubbles! */
  public tryDamageFishAt(
    x: number,
    y: number,
    radius: number,
    damage: number,
    cb: PoseidonBehaviorCallbacks
  ): boolean {
    for (const fish of this.fishSwarm) {
      if (!fish.active) continue;
      if (Math.hypot(x - fish.x, y - fish.y) <= fish.radius + radius + 3) {
        fish.hp -= damage;
        fish.hitFlashTimer = 0.08;
        if (fish.hp <= 0) {
          fish.active = false;
          cb.onFishPop();
          cb.addSuperCharge(5);
          for (let b = 0; b < 4; b++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 35 + Math.random() * 75;
            cb.spawnParticle({
              x: fish.x,
              y: fish.y,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 35,
              size: 4 + Math.random() * 4.5,
              life: 0.32 + Math.random() * 0.16,
              color: b % 2 === 0 ? '#a8f8ff' : '#52e3ff',
              shape: 'bubble',
              outline: true,
              gravity: -65,
            });
          }
        } else {
          cb.spawnHitSparks(fish.x, fish.y, '#c8fbff', 3);
        }
        return true;
      }
    }

    // Shootable Falling Marble Ruins
    for (const r of this.fallingRuins) {
      if (!r.active || r.warningTimer > 0) continue;
      if (
        Math.abs(x - r.x) <= r.width * 0.5 + radius &&
        Math.abs(y - r.y) <= r.height * 0.5 + radius
      ) {
        r.hp -= damage;
        r.hitFlashTimer = 0.08;
        if (r.hp <= 0) {
          r.active = false;
          cb.addSuperCharge(10);
          cb.onWhirlpoolHit();
          cb.spawnExplosion(r.x, r.y, '#cfe9ed', 10);
        } else {
          cb.spawnHitSparks(x, y, '#e8f9fb', 4);
        }
        return true;
      }
    }

    // Shootable Riptide Jet Debris (broken Greek shields & amphoras)
    for (const d of this.riptideDebris) {
      if (!d.active) continue;
      if (Math.hypot(x - d.x, y - d.y) <= d.radius + radius + 3) {
        d.hp -= damage;
        d.hitFlashTimer = 0.08;
        if (d.hp <= 0) {
          d.active = false;
          cb.onHydroBubbleBurst();
          cb.addSuperCharge(8);
          cb.spawnExplosion(d.x, d.y, d.kind === 'shield' ? '#d9a441' : '#d97248', 9);
        } else {
          cb.spawnHitSparks(x, y, d.kind === 'shield' ? '#ffe28a' : '#f2ad80', 4);
        }
        return true;
      }
    }

    return false;
  }

  public tryDamageWhirlpoolAt(
    _x: number,
    _y: number,
    _radius: number,
    _damage: number,
    _cb: PoseidonBehaviorCallbacks
  ): boolean {
    return false;
  }

  public applySuperBeamToWhirlpools(
    _playerX: number,
    _playerY: number,
    _beamHalfH: number,
    _damage: number,
    _cb: PoseidonBehaviorCallbacks
  ): void {
    // Handled alongside fish/ruins/bubbles in applySuperBeamToFish
  }

  public applySuperBeamToFish(
    playerX: number,
    playerY: number,
    beamHalfH: number,
    cb: PoseidonBehaviorCallbacks
  ): void {
    for (const fish of this.fishSwarm) {
      if (!fish.active || fish.x + fish.radius < playerX) continue;
      if (Math.abs(fish.y - playerY) <= beamHalfH + fish.radius) {
        fish.active = false;
        cb.onFishPop();
        cb.spawnParticle({
          x: fish.x,
          y: fish.y,
          vx: 20,
          vy: -50,
          size: 8,
          life: 0.3,
          color: '#a8f8ff',
          shape: 'bubble',
          outline: true,
        });
      }
    }
    for (const r of this.fallingRuins) {
      if (!r.active || r.warningTimer > 0 || r.x + r.width < playerX) continue;
      if (Math.abs(r.y - playerY) <= beamHalfH + r.height * 0.5) {
        r.active = false;
        cb.spawnExplosion(r.x, r.y, '#cfe9ed', 8);
      }
    }
    for (const d of this.riptideDebris) {
      if (!d.active || d.x + d.radius < playerX) continue;
      if (Math.abs(d.y - playerY) <= beamHalfH + d.radius) {
        d.active = false;
        cb.onHydroBubbleBurst();
        cb.spawnExplosion(d.x, d.y, d.kind === 'shield' ? '#d9a441' : '#d97248', 7);
      }
    }
  }

  private updateAmbientUnderwater(
    dt: number,
    isP2: boolean,
    cb: PoseidonBehaviorCallbacks | null
  ): void {
    const speedMult = this.currentSpeedMult;

    for (let i = 0; i < this.plankton.length; i++) {
      const p = this.plankton[i];
      p.x -= p.speed * speedMult * dt;
      p.y += Math.sin(this.time * (1.2 * speedMult) + p.phase) * 8 * dt;
      if (p.x < -16) {
        p.x = VIRTUAL_WIDTH + 16;
        p.y = 32 + ((i * 83 + Math.floor(this.time * 17)) % (PLAY_FLOOR_Y - 52));
      }
    }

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

  private syncTridentTip(boss: BossState): void {
    this.tridentTipX = boss.x - 142;
    this.tridentTipY = boss.y + 24;
  }

  public getRenderState(boss: BossState): PoseidonRenderState {
    this.syncTridentTip(boss);
    return {
      state: this.state,
      animState: this.animState,
      animSubPhase: this.animSubPhase,
      animProgress: this.animProgress,
      subPhaseProgress: this.subPhaseProgress,
      entranceProgress: this.entranceProgress,
      hasTridentInHand: this.hasTridentInHand,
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
      coilTightness: this.coilTightness,
      staggerFlash: this.staggerFlash,
      roarIntensity: this.roarIntensity,
      obeliskShockwaveProgress: this.obeliskShockwaveProgress,
      throwTargetLineAlpha: this.throwTargetLineAlpha,
      throwTargetY: this.throwTargetY,
      catchSparkProgress: this.catchSparkProgress,
      fishSlashDir: this.fishSlashDir,
      fishSlashArcAlpha: this.fishSlashArcAlpha,
      slamImpactAlpha: this.slamImpactAlpha,
      palmRingAlpha: this.palmRingAlpha,
      shockwaveProgress: this.shockwaveProgress,
      defeatDisintegrate: this.defeatDisintegrate,
      thrownTridents: this.thrownTridents,
      fallingRuins: this.fallingRuins,
      riptideDebris: this.riptideDebris,
      whirlpools: this.whirlpools,
      geysers: this.geysers,
      torrents: this.torrents,
      fishLanes: this.fishLanes,
      fishSwarm: this.fishSwarm,
      plankton: this.plankton,
      ventBubbles: this.ventBubbles,
    };
  }
}
