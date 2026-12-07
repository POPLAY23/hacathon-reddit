export const VIRTUAL_WIDTH = 960;
export const VIRTUAL_HEIGHT = 540;
export const FIXED_DT = 1 / 60;

export const PLAYER_MAX_HP = 3;
export const SUPER_SEGMENTS = 5;
export const SUPER_SEGMENT_COST = 100;
export const SUPER_MAX_CHARGE = SUPER_SEGMENTS * SUPER_SEGMENT_COST; // 500
export const MAX_THEORETICAL_DPS = 420; // Used by leaderboard anti-cheat validation

export type PowerUpType = 'SPREAD' | 'SHIELD' | 'OVERDRIVE' | 'REPAIR';

export const POWERUP_SPREAD_DURATION = 9;
export const POWERUP_SHIELD_DURATION = 12;
export const POWERUP_OVERDRIVE_DURATION = 8;

export interface PowerUpOrb {
  active: boolean;
  type: PowerUpType;
  x: number;
  y: number;
  baseY: number;
  vx: number;
  radius: number;
  age: number;
}

export type GameMode = 'boss_hunt' | 'endless_fury';
export type GamePhase = 'ready' | 'playing' | 'paused' | 'victory' | 'defeat';

export type BossId = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type BossArchetype =
  | 'pharaoh_pillar'
  | 'kitsune'
  | 'clockwork_owl'
  | 'thor'
  | 'kraken_jazz'
  | 'volcano_chef'
  | 'moon_jester';

export type AttackPatternType =
  | 'segmented_pillar'
  | 'spinning_blade'
  | 'aimed_volley'
  | 'wave_barrage'
  | 'mortar_drop'
  | 'sweeping_beam';

export type ProjectileShape =
  | 'pellet'
  | 'star'
  | 'orb'
  | 'scarab'
  | 'flame'
  | 'wisp'
  | 'lightning'
  | 'note'
  | 'card';

export type BladeStyle =
  | 'chakram'
  | 'fox_fire'
  | 'gear'
  | 'mjolnir_spark'
  | 'wheel'
  | 'saw'
  | 'crescent';

export interface PaletteTheme {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  celestial: string;
  celestialGlow: string;
  farLayer: string;
  midLayer: string;
  nearLayer: string;
  groundTop: string;
  groundBottom: string;
  ink: string;
  bossPrimary: string;
  bossSecondary: string;
  bossTrim: string;
  bossWeakPoint: string;
  pillarMain: string;
  pillarAccent: string;
  destructibleColor: string;
  projectileColor: string;
  bladeColor: string;
  beamColor: string;
  uiAccent: string;
}

export interface BossConfig {
  id: BossId;
  slug: BossArchetype;
  name: string;
  title: string;
  tagline: string;
  themeName: string;
  hp: number;
  baseScrollSpeed: number;
  pillarInterval: number;
  bladeInterval: number;
  volleyInterval: number;
  destructibleBlockChance: number;
  gapHeight: number;
  attackPool: AttackPatternType[];
  projectileShape: ProjectileShape;
  bladeStyle: BladeStyle;
  palette: PaletteTheme;
  weakPointOffset: { x: number; y: number; radius: number };
  bodyHitbox: { width: number; height: number };
  badgeColor: string;
}

export type RiderAnimPose = 'normal' | 'command' | 'hurt';

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  fireCooldown: number;
  superCharge: number;
  superActiveTimer: number;
  tiltAngle: number;
  animPhase: number;
  propellerAngle: number;
  wingPhase: number;
  riderPose: RiderAnimPose;
  riderHurtTimer: number;
  riderCommandTimer: number;
  riderLeanAngle: number;
  muzzleFlashTimer: number;
  hurtFlashTimer: number;
  spreadTimer: number;
  overdriveTimer: number;
  shieldTimer: number;
}

export type BossAttackPose =
  | 'idle'
  | 'volley_windup'
  | 'volley_strike'
  | 'beam_charge'
  | 'beam_fire'
  | 'mortar_charge'
  | 'mortar_launch'
  | 'summon_pillar'
  | 'summon_blade'
  | 'rocket_command'
  | 'roar';

export type PharaohSpritePose = 'idle' | 'volley' | 'beam' | 'summon' | 'roar';

export interface BossState {
  config: BossConfig;
  x: number;
  y: number;
  baseY: number;
  hp: number;
  maxHp: number;
  immortal: boolean;
  hitFlashTimer: number;
  weakPointFlashTimer: number;
  attackCooldown: number;
  pillarCooldown: number;
  bladeCooldown: number;
  telegraphTimer: number;
  telegraphDuration: number;
  telegraphType: 'beam' | 'volley' | 'mortar' | null;
  telegraphY: number;
  mouthOpenAmount: number;
  animTime: number;
  enraged: boolean;
  defeated: boolean;
  defeatTimer: number;
  totalDamageTaken: number;
  // Expressive attack pose & 1930s rubber-hose choreography state
  pose: BossAttackPose;
  poseTimer: number;
  poseDuration: number;
  poseCooldownTimer: number; // Calm idle breathing room enforced between signature moves
  posePopTimer: number;
  poseOffsetX: number;
  poseOffsetY: number;
  poseRotation: number;
  poseScaleX: number;
  poseScaleY: number;
  slashArcTimer: number;
  spearGlintTimer: number;
}

export interface Projectile {
  active: boolean;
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
  shape: ProjectileShape;
  age: number;
  sineAmp: number;
  sineFreq: number;
  baseY: number;
  gravity: number;
  rotation: number;
}

export type ObeliskBlockKind =
  | 'pyramidion_up'
  | 'pyramidion_down'
  | 'eye'
  | 'ankh'
  | 'falcon'
  | 'cat_base'
  | 'ceiling_base';

export interface PillarSegment {
  y: number;
  height: number;
  destructible: boolean;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  hitFlash: number;
  blockKind: ObeliskBlockKind;
  isGroundBase: boolean;
  rubbleSeed: number;
  powerUp?: PowerUpType | null;
}

export interface PillarObstacle {
  active: boolean;
  x: number;
  width: number;
  speed: number;
  segments: PillarSegment[];
  passed: boolean;
}

export interface SpinningBlade {
  active: boolean;
  x: number;
  y: number;
  baseY: number;
  vx: number;
  radius: number;
  rotation: number;
  rotSpeed: number;
  waveAmp: number;
  waveFreq: number;
  age: number;
  color: string;
  style: BladeStyle;
}

export interface BeamHazard {
  active: boolean;
  y: number;
  originX: number;
  fromSun: boolean;
  height: number;
  warningTimer: number;
  activeTimer: number;
  maxWarning: number;
  maxActive: number;
  color: string;
}

export type ParticleShape = 'circle' | 'star' | 'spark' | 'smoke' | 'debris' | 'ring';

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  maxSize: number;
  life: number;
  maxLife: number;
  color: string;
  outline: boolean;
  shape: ParticleShape;
  rotation: number;
  vRot: number;
  gravity: number;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export type PharaohPhaseState = 'PHASE_1' | 'PHASE2_ABSORB' | 'PHASE_2';

export type RocketHandState = 'IDLE_FLOAT' | 'AIMING' | 'ROCKET_FLYING' | 'RESPAWNING';

export interface RocketHandEntity {
  id: number;
  slotIndex: number; // 0 = upper, 1 = middle, 2 = lower
  state: RocketHandState;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number; // 0 = pointing horizontally left
  scale: number;
  guided: boolean; // true = homing guided missile, false = straight-line aimed shot
  hp: number;
  maxHp: number;
  hitFlashTimer: number;
  stateTimer: number;
  aimDuration: number;
  aimLocked: boolean;
  aimLockedY: number;
  respawnDuration: number;
  materializeProgress: number; // 0..1 pop-in when returning to IDLE_FLOAT
  bobPhase: number;
  smokeAccum: number;
  flamePhase: number;
  hitboxHalfW: number;
  hitboxHalfH: number;
}

export interface PharaohRenderState {
  phaseState: PharaohPhaseState;
  absorbProgress: number; // 0 in PHASE_1, 0..1 during PHASE2_ABSORB, 1 in PHASE_2
  absorbSubPhase: 'phase1' | 'arrival' | 'absorption' | 'growth' | 'phase2';
  absorptionBeamIntensity: number; // 0..1 beams from bg sun to personal sun
  bgSunScale: number; // 1 -> 0
  bgSunRaysAlpha: number; // 1 -> 0
  bgEclipseRingAlpha: number; // 0 -> 0.42
  skyDuskFactor: number; // 0 (daylight) -> 1 (dusk/eclipse amber-crimson)
  bossScale: number; // 0.82 (Phase 1) -> 1.15 (Phase 2)
  personalSunScale: number; // 1.0 (Phase 1) -> 1.6 (Phase 2)
  personalSunOffsetX: number; // world-space offset relative to boss.x
  personalSunOffsetY: number; // world-space offset relative to boss.y
  personalSunWorldX: number; // exact world X of personal sun center
  personalSunWorldY: number; // exact world Y of personal sun center
  personalSunPulse: number; // 0..1 extra brightness/glow during charge or phase shift
  personalSunRotation: number; // counter-rotating angle
  sunFiringBeam: boolean; // true while sun itself is charging or firing its Sun Ray
  genieTailPhase: number; // time phase for sine-wave mist
  shockwaveProgress: number; // 0..1 expanding power-up shockwave ring (0 = inactive)
  spritePose: PharaohSpritePose; // active visual sprite pose matching current attack
  poseIntensity: number; // 0..1 flare intensity for pose-specific VFX
  rocketHands: readonly RocketHandEntity[];
}

export type KitsunePhaseState = 'PHASE_1' | 'TRANSITIONING' | 'PHASE_2';

export type KitsuneAnimState =
  | 'IDLE'
  | 'MOON_CAST'
  | 'ORB_LASER_STANCE'
  | 'PHASE_2_TRANSITION'
  | 'HIT_FLASH';

export interface KitsuneTrackingMoon {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  lifetime: number;
  maxLifetime: number;
  dissipateTimer: number;
  phase2: boolean;
  rotation: number;
}

export interface KitsuneLaserOrb {
  id: number; // 0 = Orb 1 (top), 1 = Orb 2 (mid), 2 = Orb 3 (bottom)
  x: number;
  y: number;
  baseOffsetX: number;
  baseOffsetY: number;
  materializeProgress: number; // 0..1
  state: 'idle' | 'telegraph' | 'firing';
  stateProgress: number; // 0..1
  beamAngle: number;
  beamWidth: number; // Narrow 16px laser
  recoilX: number;
  pulseScale: number;
}

export interface KitsuneTailTip {
  id: number;
  active: boolean;
  x: number;
  y: number;
  offsetX: number;
  offsetY: number;
  radius: number;
  hp: number;
  maxHp: number;
  hitFlashTimer: number;
  respawnTimer: number;
  pulsePhase: number;
}

export interface KitsuneRenderState {
  state: KitsunePhaseState;
  transitionTime: number; // 0..2.4s during TRANSITIONING
  transitionProgress: number; // 0 in PHASE_1, 0..1 during TRANSITIONING, 1 in PHASE_2
  subPhase: 'phase1' | 'lantern_link' | 'lunar_shift' | 'transform_burst' | 'phase2';
  bossScale: number; // 0.95 (Phase 1) -> 1.09 (Phase 2)
  howlTilt: number; // 0..1 rearing-back howl pose during 0.0-0.8s
  lanternGlow: number; // 0 (unlit iron) -> 1 (blazing gold-pink)
  lanternAlpha: number; // 1 in Phase 1 -> fades to 0 as wolf absorbs it
  lanternScale: number; // 1 in Phase 1 -> shrinks to 0 as lantern disappears
  lanternAbsorbIntensity: number; // 0..1 swirling energy streams from lantern -> wolf body
  lanternSway: number; // gentle hanging swing radians
  lanternWorldX: number;
  lanternWorldY: number;
  moonWorldX: number;
  moonWorldY: number;
  lanternBeamIntensity: number; // 0..1 curved pink-gold energy stream lantern -> moon
  moonScale: number; // 1.0 -> 1.5
  moonGoldFactor: number; // 0 (pale white) -> 1 (luminous pale-gold + halos)
  plumSkyFactor: number; // 0 (standard night) -> 1 (deep twilight-plum)
  petalStormIntensity: number; // 0 -> 1 heavy floating petals & kitsunebi spirit flames
  useSpiritForm: boolean; // false = Phase 1 guardian wolf, true = Phase 2 9-tailed spirit Kitsune
  shockwaveProgress: number; // 0..1 expanding pink-gold transformation shockwave
  tailTips: readonly KitsuneTailTip[];
  // Proximity Wolf Bite attack
  bitePhase: 'idle' | 'telegraph' | 'snap' | 'recover';
  biteProgress: number;
  biteLungeX: number;
  biteJawX: number;
  biteJawY: number;
  // Targeted Tail Energy Ray attack
  tailRayPhase: 'idle' | 'telegraph' | 'active';
  tailRayProgress: number;
  tailRayOriginX: number;
  tailRayOriginY: number;
  tailRayAngle: number;
  tailRayWidth: number;
  // Dedicated Kitsune Animation State Machine + Tracking Small Moon + Phase 2 Sequential Orb Lasers
  animState: KitsuneAnimState;
  moonCastProgress: number; // 0..1 during 0.5s MOON_CAST wind-up
  moonCastRingRadius: number; // Inward-snapping summon ring radius
  trackingMoons: readonly KitsuneTrackingMoon[];
  orbsVisible: boolean;
  laserOrbs: readonly KitsuneLaserOrb[];
  activeOrbIndex: number; // -1 when none active, else 0..2
  eyeFlashIntensity: number; // 0..1 cyan/magenta flash when firing orbs
}

export type ThorPhaseState = 'PHASE_1' | 'TRANSITIONING' | 'PHASE_2';

export type ThorAnimState =
  | 'IDLE'
  | 'MJOLNIR_WINDUP'
  | 'MJOLNIR_THROW'
  | 'SKYFALL_CAST'
  | 'ORB_SUMMON'
  | 'LIGHTNING_GRAB'
  | 'LIGHTNING_THROW'
  | 'BIFROST_CHARGE'
  | 'BIFROST_FIRE'
  | 'PHASE_2_TRANSITION';

export interface ThorLightningSpear {
  active: boolean;
  phase: 'grabbing' | 'flying';
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  originX: number;
  originY: number;
  lockedTargetX: number;
  lockedTargetY: number;
  grabProgress: number; // 0..1 while grabbing aura lightning before throwing
  length: number;
  age: number;
  seed: number;
}

export interface ThorMjolnirState {
  phase: 'held' | 'telegraph' | 'outbound' | 'apex_burst' | 'returning';
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  targetX: number;
  targetY: number;
  handX: number;
  handY: number;
  telegraphProgress: number; // 0..1
  apexTimer: number;
  radius: number;
  sparksFired: boolean;
  hitFlashTimer: number;
}

export interface ThorSkyfallBolt {
  active: boolean;
  x: number;
  width: number;
  phase: 'telegraph' | 'striking' | 'fading';
  timer: number;
  duration: number;
  seed: number;
  delay: number;
  hasStruckSound: boolean;
}

export interface ThorStormOrb {
  id: number;
  active: boolean;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  radius: number;
  hp: number;
  maxHp: number;
  hitFlashTimer: number;
  age: number;
  maxAge: number;
  pulsePhase: number;
  discharging: boolean;
}

export interface ThorBifrostBeam {
  active: boolean;
  y: number;
  originX: number;
  originY: number;
  angle: number; // world-space angle guided directly by Mjölnir's aim!
  height: number;
  phase: 'telegraph' | 'firing' | 'fading';
  timer: number;
  duration: number;
}

export interface ThorRenderState {
  state: ThorPhaseState;
  transitionTime: number;
  transitionProgress: number;
  subPhase: 'phase1' | 'sky_call' | 'bifrost_surge' | 'thunder_burst' | 'phase2';
  bossScale: number;
  stormIntensity: number; // 0 in P1 calm -> 1 in P2 tempest
  bifrostGlow: number; // 0 -> 1 prismatic bridge surge
  skyDarken: number; // 0 -> 1 dark thunderhead veil
  lightningFlashAlpha: number; // brief white-cyan flash on strikes
  hammerStrikeBoltAlpha: number; // 0..1 massive bolt slamming directly onto Mjölnir during Phase 2 transition
  hammerStrikeFlash: number; // 0..1 intense white-cyan impact flare on Mjölnir's head
  shockwaveProgress: number; // 0..1 expanding thunder shockwave
  animState: ThorAnimState;
  armAngle: number; // articulated right-arm angle (0 = rest, -2.15 = held HIGH UP overhead!)
  useArticulatedArm: boolean;
  hammerHeld: boolean;
  mjolnir: ThorMjolnirState;
  skyfallBolts: readonly ThorSkyfallBolt[];
  stormOrbs: readonly ThorStormOrb[];
  orbChainActive: boolean;
  orbChainDischarge: number; // 0..1
  shieldWallActive: boolean;
  shieldWallFlashTimer: number;
  lightningSpears: readonly ThorLightningSpear[];
  bifrostBeam: ThorBifrostBeam;
  runeGlow: number; // 0..1 chest/arm rune intensity
  eyeFlashIntensity: number; // 0..1 glowing lightning eyes
  hoverOffsetY: number;
}

export interface InputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  fire: boolean;
  superPressed: boolean;
  pointerActive: boolean;
  pointerTargetX: number;
  pointerTargetY: number;
}

export interface EngineStateSnapshot {
  phase: GamePhase;
  mode: GameMode;
  bossId: BossId;
  bossName: string;
  bossTitle: string;
  hp: number;
  maxHp: number;
  superCharge: number;
  superMax: number;
  superSegmentsReady: number;
  superActive: boolean;
  bossHp: number;
  bossMaxHp: number;
  bossImmortal: boolean;
  damageDealt: number;
  elapsedSeconds: number;
  escalationLevel: number;
  comboCount: number;
  hitsTaken: number;
  spreadTimer: number;
  spreadMaxDuration: number;
  overdriveTimer: number;
  overdriveMaxDuration: number;
  shieldTimer: number;
  shieldMaxDuration: number;
}

export interface RunResult {
  mode: GameMode;
  bossId: BossId;
  bossName: string;
  isoWeek: string;
  dayIndex: number;
  dateKey: string;
  won: boolean;
  damageDealt: number;
  clearTimeSeconds: number;
  durationSeconds: number;
  maxCombo: number;
  hitsTaken: number;
  timestamp: number;
}

export interface DailyScheduleInfo {
  isoWeek: string;
  dateKey: string;
  dayIndex: number; // 0 = Mon .. 6 = Sun
  dayName: string;
  weeklyOrder: BossId[];
  todayBossId: BossId;
  msUntilNextUtcDay: number;
  countdownFormatted: string;
}

export interface LeaderboardEntry {
  id: string;
  username: string;
  avatarColor: string;
  mode: GameMode;
  bossId: BossId;
  dateKey: string;
  score: number; // Damage dealt for endless_fury, or clear score / damage for boss_hunt
  clearTimeSeconds?: number; // Present for boss_hunt victories
  durationSeconds: number;
  won: boolean;
  timestamp: number;
  isCurrentUser?: boolean;
}

export interface SubmitScorePayload {
  username: string;
  mode: GameMode;
  bossId: BossId;
  dateKey: string;
  isoWeek: string;
  damageDealt: number;
  clearTimeSeconds?: number;
  durationSeconds: number;
  won: boolean;
  maxCombo: number;
  hitsTaken: number;
}

export interface ValidationResult {
  valid: boolean;
  reason?: string;
  computedDps: number;
  maxAllowedDps: number;
}

export interface SubmitScoreResponse {
  accepted: boolean;
  reason?: string;
  rank: number | null;
  entry?: LeaderboardEntry;
  validation: ValidationResult;
}
