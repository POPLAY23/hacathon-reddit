export const VIRTUAL_WIDTH = 960;
export const VIRTUAL_HEIGHT = 540;
export const FIXED_DT = 1 / 60;

export const PLAYER_MAX_HP = 3;
export const SUPER_SEGMENTS = 5;
export const SUPER_SEGMENT_COST = 100;
export const SUPER_MAX_CHARGE = SUPER_SEGMENTS * SUPER_SEGMENT_COST; // 500
export const MAX_THEORETICAL_DPS = 420; // Used by leaderboard anti-cheat validation

export type GameMode = 'boss_hunt' | 'endless_fury';
export type GamePhase = 'ready' | 'playing' | 'paused' | 'victory' | 'defeat';

export type BossId = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type BossArchetype =
  | 'pharaoh_pillar'
  | 'zepp_baron'
  | 'clockwork_owl'
  | 'saloon_cactus'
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
  | 'note'
  | 'card';

export type BladeStyle =
  | 'ankh'
  | 'propeller'
  | 'gear'
  | 'cactus'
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
  muzzleFlashTimer: number;
  hurtFlashTimer: number;
}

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

export interface PillarSegment {
  y: number;
  height: number;
  destructible: boolean;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  hitFlash: number;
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
