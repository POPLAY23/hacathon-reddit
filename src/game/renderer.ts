import { ParallaxRenderSnapshot, posMod } from './parallax';
import {
  BeamHazard,
  BossConfig,
  BossState,
  FloatingText,
  KitsuneRenderState,
  Particle,
  PharaohRenderState,
  PharaohSpritePose,
  PillarObstacle,
  PillarSegment,
  PlayerState,
  PoseidonRenderState,
  PowerUpOrb,
  PowerUpType,
  Projectile,
  RiderAnimPose,
  RocketHandEntity,
  SpinningBlade,
  SUPER_MAX_CHARGE,
  ThorRenderState,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
} from './types';

export interface RenderContextState {
  time: number;
  scrollDistance: number;
  shakeX: number;
  shakeY: number;
  flashAlpha: number;
  bannerText: string | null;
  bannerTimer: number;
  player: PlayerState;
  boss: BossState;
  projectiles: Projectile[];
  pillars: PillarObstacle[];
  blades: SpinningBlade[];
  beams: BeamHazard[];
  powerUpOrbs: PowerUpOrb[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  pharaoh: PharaohRenderState | null;
  kitsune: KitsuneRenderState | null;
  poseidon: PoseidonRenderState | null;
  thor: ThorRenderState | null;
  parallax: ParallaxRenderSnapshot;
}

const GROUND_HEIGHT = 44;

function lerpHexColor(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const r = Math.round(ar + (br - ar) * clamped);
  const g = Math.round(ag + (bg - ag) * clamped);
  const bl = Math.round(ab + (bb - ab) * clamped);
  return `rgb(${r}, ${g}, ${bl})`;
}

interface PharaohPoseDrawSpec {
  src: string;
  drawW: number;
  drawH: number;
  dx: number;
  dy: number;
}

const PHARAOH_POSE_SPECS: Record<PharaohSpritePose, PharaohPoseDrawSpec> = {
  idle: {
    src: '/sprites/pharaoh-body.png',
    drawW: 212,
    drawH: 262,
    dx: -136,
    dy: -122,
  },
  volley: {
    src: '/sprites/pharaoh-pose-volley.png',
    drawW: 331,
    drawH: 246,
    dx: -238,
    dy: -88,
  },
  beam: {
    src: '/sprites/pharaoh-pose-beam.png',
    drawW: 262,
    drawH: 262,
    dx: -150,
    dy: -122,
  },
  summon: {
    src: '/sprites/pharaoh-pose-summon.png',
    drawW: 342,
    drawH: 250,
    dx: -246,
    dy: -108,
  },
  roar: {
    src: '/sprites/pharaoh-pose-roar.png',
    drawW: 341,
    drawH: 256,
    dx: -197,
    dy: -115,
  },
};

type KitsuneTailMode =
  | 'idle'
  | 'moon_cast'
  | 'orb_laser'
  | 'volley_aimed'
  | 'volley_wave'
  | 'blade_flick'
  | 'bite'
  | 'awakening';

interface KitsuneTailSpec {
  restAngle: number;
  length: number;
  width: number;
  windFreq: number;
  windPhase: number;
  gustFreq: number;
  gustPhase: number;
  curlSign: number;
  layer: 'back' | 'front';
  orbGroup: 0 | 1 | 2;
  rootDx: number;
  rootDy: number;
  tintVariant: number;
}

interface ComputedKitsuneTail {
  spec: KitsuneTailSpec;
  index: number;
  joints: { x: number; y: number }[];
  widths: number[];
  layer: 'back' | 'front';
  highlightColor: string | null;
  conduitEnergy: number; // 0..1 flat cyan/magenta spine bolt for active orb laser tail
  whipSmear: number; // 0..1 cartoon slash arc intensity for forward whip attacks
  whipColor: string;
}

// Phase 1 (5 lush slate-grey guardian fox tails — fanned cleanly behind Kitsune, each with independent wind rhythm)
const KITSUNE_PHASE1_TAILS: readonly KitsuneTailSpec[] = [
  { restAngle: -1.66, length: 186, width: 29, windFreq: 1.85, windPhase: 0.3, gustFreq: 0.74, gustPhase: 1.1, curlSign: -1, layer: 'back', orbGroup: 0, rootDx: -4, rootDy: -16, tintVariant: 0 },
  { restAngle: -1.24, length: 198, width: 32, windFreq: 2.34, windPhase: 2.1, gustFreq: 0.92, gustPhase: 3.4, curlSign: 1, layer: 'back', orbGroup: 0, rootDx: 2, rootDy: -8, tintVariant: 1 },
  { restAngle: -0.82, length: 190, width: 31, windFreq: 1.98, windPhase: 4.3, gustFreq: 1.11, gustPhase: 0.5, curlSign: -1, layer: 'back', orbGroup: 1, rootDx: 6, rootDy: 0, tintVariant: 0 },
  { restAngle: -0.38, length: 174, width: 28, windFreq: 2.63, windPhase: 1.2, gustFreq: 0.83, gustPhase: 4.9, curlSign: 1, layer: 'back', orbGroup: 2, rootDx: 8, rootDy: 8, tintVariant: 1 },
  { restAngle: 0.08, length: 160, width: 26, windFreq: 2.17, windPhase: 3.5, gustFreq: 1.24, gustPhase: 2.3, curlSign: -1, layer: 'back', orbGroup: 2, rootDx: 6, rootDy: 16, tintVariant: 0 },
];

// Phase 2 (9 majestic snow-white & sakura-pink spirit tails — fanned cleanly behind Kitsune, 3x3 orb groups)
const KITSUNE_PHASE2_TAILS: readonly KitsuneTailSpec[] = [
  { restAngle: -1.84, length: 196, width: 28, windFreq: 1.79, windPhase: 0.2, gustFreq: 0.69, gustPhase: 1.3, curlSign: -1, layer: 'back', orbGroup: 0, rootDx: -6, rootDy: -20, tintVariant: 0 },
  { restAngle: -1.56, length: 214, width: 31, windFreq: 2.41, windPhase: 1.9, gustFreq: 0.95, gustPhase: 4.1, curlSign: 1, layer: 'back', orbGroup: 0, rootDx: -2, rootDy: -14, tintVariant: 1 },
  { restAngle: -1.28, length: 222, width: 33, windFreq: 2.07, windPhase: 3.7, gustFreq: 0.81, gustPhase: 2.4, curlSign: -1, layer: 'back', orbGroup: 0, rootDx: 2, rootDy: -8, tintVariant: 0 },
  { restAngle: -1.00, length: 218, width: 32, windFreq: 2.74, windPhase: 5.1, gustFreq: 1.17, gustPhase: 0.7, curlSign: 1, layer: 'back', orbGroup: 1, rootDx: 6, rootDy: -2, tintVariant: 1 },
  { restAngle: -0.74, length: 210, width: 31, windFreq: 1.93, windPhase: 1.1, gustFreq: 1.03, gustPhase: 5.2, curlSign: -1, layer: 'back', orbGroup: 1, rootDx: 8, rootDy: 4, tintVariant: 0 },
  { restAngle: -0.48, length: 198, width: 29, windFreq: 2.58, windPhase: 2.8, gustFreq: 0.77, gustPhase: 3.1, curlSign: 1, layer: 'back', orbGroup: 1, rootDx: 10, rootDy: 9, tintVariant: 1 },
  { restAngle: -0.22, length: 186, width: 28, windFreq: 2.22, windPhase: 4.6, gustFreq: 1.29, gustPhase: 1.8, curlSign: -1, layer: 'back', orbGroup: 2, rootDx: 10, rootDy: 14, tintVariant: 0 },
  { restAngle: 0.04, length: 174, width: 27, windFreq: 2.89, windPhase: 0.8, gustFreq: 0.88, gustPhase: 4.4, curlSign: 1, layer: 'back', orbGroup: 2, rootDx: 8, rootDy: 18, tintVariant: 1 },
  { restAngle: 0.28, length: 162, width: 25, windFreq: 2.11, windPhase: 3.2, gustFreq: 1.12, gustPhase: 0.2, curlSign: -1, layer: 'back', orbGroup: 2, rootDx: 4, rootDy: 22, tintVariant: 0 },
];

export class CartoonRenderer {
  private pharaohPoseSprites: Record<PharaohSpritePose, HTMLImageElement | null> = {
    idle: null,
    volley: null,
    beam: null,
    summon: null,
    roar: null,
  };
  private pharaohPoseFlashCanvases: Record<PharaohSpritePose, HTMLCanvasElement | null> = {
    idle: null,
    volley: null,
    beam: null,
    summon: null,
    roar: null,
  };
  private pharaohArmSprites: (HTMLImageElement | null)[] = [null, null, null];
  private pharaohBgImage: HTMLImageElement | null = null;
  private pharaohBgSeamlessCanvas: HTMLCanvasElement | null = null;
  private pharaohBgNoSunImage: HTMLImageElement | null = null;
  private pharaohBgNoSunSeamlessCanvas: HTMLCanvasElement | null = null;
  private kitsuneBodySprite: HTMLImageElement | null = null;
  private kitsuneBodyFlashCanvas: HTMLCanvasElement | null = null;
  private kitsunePhase1Sprite: HTMLImageElement | null = null;
  private kitsunePhase1FlashCanvas: HTMLCanvasElement | null = null;
  private kitsuneBgImage: HTMLImageElement | null = null;
  private thorBodySprite: HTMLImageElement | null = null;
  private thorBodyFlashCanvas: HTMLCanvasElement | null = null;
  private thorNoHammerSprite: HTMLImageElement | null = null;
  private thorNoHammerFlashCanvas: HTMLCanvasElement | null = null;
  private thorNoArmSprite: HTMLImageElement | null = null;
  private thorNoArmFlashCanvas: HTMLCanvasElement | null = null;
  private thorRightArmSprite: HTMLImageElement | null = null;
  private thorRightArmFlashCanvas: HTMLCanvasElement | null = null;
  private thorRightShoulderSprite: HTMLImageElement | null = null;
  private thorRightShoulderFlashCanvas: HTMLCanvasElement | null = null;
  private thorMjolnirSprite: HTMLImageElement | null = null;
  private thorBgImage: HTMLImageElement | null = null;
  private kitsuneBgSeamlessCanvas: HTMLCanvasElement | null = null;
  private poseidonBgImage: HTMLImageElement | null = null;
  private poseidonBgSeamlessCanvas: HTMLCanvasElement | null = null;
  private poseidonBodySprite: HTMLImageElement | null = null;
  private poseidonBodyFlashCanvas: HTMLCanvasElement | null = null;
  private poseidonEmptySprite: HTMLImageElement | null = null;
  private poseidonEmptyFlashCanvas: HTMLCanvasElement | null = null;
  private poseidonCastSprite: HTMLImageElement | null = null;
  private poseidonCastFlashCanvas: HTMLCanvasElement | null = null;
  private poseidonSlamSprite: HTMLImageElement | null = null;
  private poseidonSlamFlashCanvas: HTMLCanvasElement | null = null;
  private poseidonTridentSprite: HTMLImageElement | null = null;
  private kitsuneTailLastTime = -1;
  private kitsuneTailWeights: Record<KitsuneTailMode, number> = {
    idle: 1,
    moon_cast: 0,
    orb_laser: 0,
    volley_aimed: 0,
    volley_wave: 0,
    blade_flick: 0,
    bite: 0,
    awakening: 0,
  };
  private playerDragonSprite: HTMLImageElement | null = null;
  private playerDragonFlashCanvas: HTMLCanvasElement | null = null;
  private playerFireballSprite: HTMLImageElement | null = null;
  private dragonBodySprite: HTMLImageElement | null = null;
  private dragonBodyFlashCanvas: HTMLCanvasElement | null = null;
  private dragonWingSprite: HTMLImageElement | null = null;
  private dragonWingBackCanvas: HTMLCanvasElement | null = null;
  private dragonWingFlashCanvas: HTMLCanvasElement | null = null;
  private riderPoseSprites: Record<RiderAnimPose, HTMLImageElement | null> = {
    normal: null,
    command: null,
    hurt: null,
  };
  private riderPoseFlashCanvases: Record<RiderAnimPose, HTMLCanvasElement | null> = {
    normal: null,
    command: null,
    hurt: null,
  };

  constructor() {
    this.loadPharaohSprites();
    this.loadKitsuneSprites();
    this.loadPoseidonSprites();
    this.loadThorSprites();
    this.loadPlayerSprite();
  }

  /** Reports how many required sprites & backgrounds are loaded for the active boss + player. */
  public getBossAssetProgress(bossId: number): { loaded: number; total: number; ready: boolean } {
    const required: (HTMLImageElement | null)[] = [
      this.dragonBodySprite,
      this.dragonWingSprite,
      this.playerFireballSprite,
      this.riderPoseSprites.normal,
      this.riderPoseSprites.command,
      this.riderPoseSprites.hurt,
    ];

    if (bossId === 0) {
      required.push(
        this.pharaohBgImage,
        this.pharaohBgNoSunImage,
        this.pharaohPoseSprites.idle,
        this.pharaohPoseSprites.volley,
        this.pharaohPoseSprites.beam,
        this.pharaohPoseSprites.summon,
        this.pharaohPoseSprites.roar,
        this.pharaohArmSprites[0],
        this.pharaohArmSprites[1],
        this.pharaohArmSprites[2]
      );
    } else if (bossId === 1) {
      required.push(this.kitsuneBgImage, this.kitsuneBodySprite, this.kitsunePhase1Sprite);
    } else if (bossId === 2) {
      required.push(
        this.poseidonBgImage,
        this.poseidonBodySprite,
        this.poseidonEmptySprite,
        this.poseidonCastSprite,
        this.poseidonSlamSprite,
        this.poseidonTridentSprite
      );
    } else if (bossId === 3) {
      required.push(
        this.thorBgImage,
        this.thorBodySprite,
        this.thorNoHammerSprite,
        this.thorNoArmSprite,
        this.thorRightArmSprite,
        this.thorRightShoulderSprite,
        this.thorMjolnirSprite
      );
    }

    const total = required.length;
    let loaded = 0;
    for (let i = 0; i < total; i++) {
      if (required[i]) loaded += 1;
    }
    return { loaded, total, ready: loaded >= total };
  }

  private bakeWhiteFlashCanvas(img: HTMLImageElement): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const off = document.createElement('canvas');
    off.width = img.naturalWidth;
    off.height = img.naturalHeight;
    const octx = off.getContext('2d');
    if (!octx) return null;
    octx.drawImage(img, 0, 0);
    octx.globalCompositeOperation = 'source-in';
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, off.width, off.height);
    return off;
  }

  private bakeShadedBackWingCanvas(img: HTMLImageElement): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const off = document.createElement('canvas');
    off.width = img.naturalWidth;
    off.height = img.naturalHeight;
    const octx = off.getContext('2d');
    if (!octx) return null;
    octx.drawImage(img, 0, 0);
    octx.globalCompositeOperation = 'source-atop';
    octx.fillStyle = 'rgba(28, 16, 44, 0.28)';
    octx.fillRect(0, 0, off.width, off.height);
    return off;
  }

  /**
   * Pre-bakes a 960px-wide horizontally seamless tiling strip from a single flattened backdrop image
   * by crossfading a 140px overlap belt so the strip tiles infinitely with zero visible seam and no mirroring!
   */
  private bakeSeamlessLoopCanvas(img: HTMLImageElement): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const stripW = VIRTUAL_WIDTH; // 960 — evenly divisible by 320px backdrop chunks!
    const stripH = VIRTUAL_HEIGHT + 32; // Includes ±16px shake padding
    const blendW = 140;

    // 1. Render cover-scaled source onto a temporary canvas of width (stripW + blendW)
    const srcW = stripW + blendW;
    const temp = document.createElement('canvas');
    temp.width = srcW;
    temp.height = stripH;
    const tctx = temp.getContext('2d');
    if (!tctx) return null;

    const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
    const viewAspect = srcW / stripH;
    let drawW = srcW;
    let drawH = stripH;
    if (imgAspect > viewAspect) {
      drawH = stripH;
      drawW = stripH * imgAspect;
    } else {
      drawW = srcW;
      drawH = srcW / imgAspect;
    }
    const dx = -(drawW - srcW) * 0.5;
    const dy = -(drawH - stripH) * 0.5;
    tctx.drawImage(img, dx, dy, drawW, drawH);

    // 2. Copy [0 .. stripW] into the final seamless strip, then linearly crossfade [stripW .. stripW + blendW] onto [0 .. blendW]
    const out = document.createElement('canvas');
    out.width = stripW;
    out.height = stripH;
    const octx = out.getContext('2d');
    if (!octx) return null;

    octx.drawImage(temp, 0, 0, stripW, stripH, 0, 0, stripW, stripH);

    // Smooth column-wise crossfade over blendW px so right edge matches left edge pixel-for-pixel
    for (let x = 0; x < blendW; x++) {
      const alpha = 1 - x / blendW;
      octx.globalAlpha = alpha;
      octx.drawImage(temp, stripW + x, 0, 1, stripH, x, 0, 1, stripH);
    }
    octx.globalAlpha = 1;
    return out;
  }

  private loadKitsuneSprites(): void {
    if (typeof Image === 'undefined') return;

    // Load clean tailless Kitsune body sprites so all 5/9 animated wind-driven tails are 100% live vector art
    const img = new Image();
    img.src = '/sprites/kitsune-body-notails.png';
    img.onload = () => {
      this.kitsuneBodySprite = img;
      this.kitsuneBodyFlashCanvas = this.bakeWhiteFlashCanvas(img);
    };

    const phase1Img = new Image();
    phase1Img.src = '/sprites/kitsune-phase1-notails.png';
    phase1Img.onload = () => {
      this.kitsunePhase1Sprite = phase1Img;
      this.kitsunePhase1FlashCanvas = this.bakeWhiteFlashCanvas(phase1Img);
    };

    const bgImg = new Image();
    bgImg.src = '/backgrounds/kitsune-bg.jpg';
    bgImg.onload = () => {
      this.kitsuneBgImage = bgImg;
      this.kitsuneBgSeamlessCanvas = this.bakeSeamlessLoopCanvas(bgImg);
    };
  }

  private loadThorSprites(): void {
    if (typeof Image === 'undefined') return;

    const bodyImg = new Image();
    bodyImg.src = '/sprites/thor-body.png';
    bodyImg.onload = () => {
      this.thorBodySprite = bodyImg;
      this.thorBodyFlashCanvas = this.bakeWhiteFlashCanvas(bodyImg);
    };

    const noHammerImg = new Image();
    noHammerImg.src = '/sprites/thor-body-nohammer.png';
    noHammerImg.onload = () => {
      this.thorNoHammerSprite = noHammerImg;
      this.thorNoHammerFlashCanvas = this.bakeWhiteFlashCanvas(noHammerImg);
    };

    const noArmImg = new Image();
    noArmImg.src = '/sprites/thor-body-noarm.png?v=3';
    noArmImg.onload = () => {
      this.thorNoArmSprite = noArmImg;
      this.thorNoArmFlashCanvas = this.bakeWhiteFlashCanvas(noArmImg);
    };

    const rightArmImg = new Image();
    rightArmImg.src = '/sprites/thor-right-arm.png?v=3';
    rightArmImg.onload = () => {
      this.thorRightArmSprite = rightArmImg;
      this.thorRightArmFlashCanvas = this.bakeWhiteFlashCanvas(rightArmImg);
    };

    const rightShoulderImg = new Image();
    rightShoulderImg.src = '/sprites/thor-right-shoulder.png?v=3';
    rightShoulderImg.onload = () => {
      this.thorRightShoulderSprite = rightShoulderImg;
      this.thorRightShoulderFlashCanvas = this.bakeWhiteFlashCanvas(rightShoulderImg);
    };

    const mjolnirImg = new Image();
    mjolnirImg.src = '/sprites/thor-mjolnir.png';
    mjolnirImg.onload = () => {
      this.thorMjolnirSprite = mjolnirImg;
    };

    const bgImg = new Image();
    bgImg.src = '/backgrounds/thor-bg.jpg';
    bgImg.onload = () => {
      this.thorBgImage = bgImg;
    };
  }

  private loadPoseidonSprites(): void {
    if (typeof Image === 'undefined') return;

    const bgImg = new Image();
    bgImg.src = '/backgrounds/poseidon-bg.jpg';
    bgImg.onload = () => {
      this.poseidonBgImage = bgImg;
      this.poseidonBgSeamlessCanvas = this.bakeSeamlessLoopCanvas(bgImg);
    };

    const bodyImg = new Image();
    bodyImg.src = '/sprites/poseidon-body.png';
    bodyImg.onload = () => {
      this.poseidonBodySprite = bodyImg;
      this.poseidonBodyFlashCanvas = this.bakeWhiteFlashCanvas(bodyImg);
    };

    const emptyImg = new Image();
    emptyImg.src = '/sprites/poseidon-body-empty.png';
    emptyImg.onload = () => {
      this.poseidonEmptySprite = emptyImg;
      this.poseidonEmptyFlashCanvas = this.bakeWhiteFlashCanvas(emptyImg);
    };

    const castImg = new Image();
    castImg.src = '/sprites/poseidon-pose-cast.png';
    castImg.onload = () => {
      this.poseidonCastSprite = castImg;
      this.poseidonCastFlashCanvas = this.bakeWhiteFlashCanvas(castImg);
    };

    const slamImg = new Image();
    slamImg.src = '/sprites/poseidon-pose-slam.png';
    slamImg.onload = () => {
      this.poseidonSlamSprite = slamImg;
      this.poseidonSlamFlashCanvas = this.bakeWhiteFlashCanvas(slamImg);
    };

    const tridentImg = new Image();
    tridentImg.src = '/sprites/poseidon-trident.png';
    tridentImg.onload = () => {
      this.poseidonTridentSprite = tridentImg;
    };
  }

  private loadPlayerSprite(): void {
    if (typeof Image === 'undefined') return;

    // Fallback static composite sprite while modular rig loads
    const fallbackImg = new Image();
    fallbackImg.src = '/sprites/player-dragon-rider.png';
    fallbackImg.onload = () => {
      this.playerDragonSprite = fallbackImg;
      this.playerDragonFlashCanvas = this.bakeWhiteFlashCanvas(fallbackImg);
    };

    // Swirling fiery dragon breath fireball projectile sprite
    const fireballImg = new Image();
    fireballImg.src = '/sprites/player-fireball.png';
    fireballImg.onload = () => {
      this.playerFireballSprite = fireballImg;
    };

    // Modular animated dragon body
    const bodyImg = new Image();
    bodyImg.src = '/sprites/player-dragon-body.png';
    bodyImg.onload = () => {
      this.dragonBodySprite = bodyImg;
      this.dragonBodyFlashCanvas = this.bakeWhiteFlashCanvas(bodyImg);
    };

    // Modular animated dragon wing (front + shaded back wing)
    const wingImg = new Image();
    wingImg.src = '/sprites/player-dragon-wing.png';
    wingImg.onload = () => {
      this.dragonWingSprite = wingImg;
      this.dragonWingFlashCanvas = this.bakeWhiteFlashCanvas(wingImg);
      this.dragonWingBackCanvas = this.bakeShadedBackWingCanvas(wingImg);
    };

    // Modular rider pose sprites (normal, heroic command, hurt recoil)
    const riderPoses: RiderAnimPose[] = ['normal', 'command', 'hurt'];
    for (const pose of riderPoses) {
      const rImg = new Image();
      rImg.src = `/sprites/player-rider-${pose}.png`;
      rImg.onload = () => {
        this.riderPoseSprites[pose] = rImg;
        this.riderPoseFlashCanvases[pose] = this.bakeWhiteFlashCanvas(rImg);
      };
    }
  }

  private loadPharaohSprites(): void {
    if (typeof Image === 'undefined') return;

    const bgImg = new Image();
    bgImg.src = '/backgrounds/ra-bg.jpg';
    bgImg.onload = () => {
      this.pharaohBgImage = bgImg;
      this.pharaohBgSeamlessCanvas = this.bakeSeamlessLoopCanvas(bgImg);
    };

    const bgNoSunImg = new Image();
    bgNoSunImg.src = '/backgrounds/ra-bg-nosun.jpg';
    bgNoSunImg.onload = () => {
      this.pharaohBgNoSunImage = bgNoSunImg;
      this.pharaohBgNoSunSeamlessCanvas = this.bakeSeamlessLoopCanvas(bgNoSunImg);
    };

    const poses: PharaohSpritePose[] = ['idle', 'volley', 'beam', 'summon', 'roar'];
    for (const pose of poses) {
      const img = new Image();
      img.src = PHARAOH_POSE_SPECS[pose].src;
      img.onload = () => {
        this.pharaohPoseSprites[pose] = img;
        // Pre-bake a crisp white hit-flash silhouette canvas (zero per-frame overhead)
        if (typeof document !== 'undefined') {
          const off = document.createElement('canvas');
          off.width = img.naturalWidth;
          off.height = img.naturalHeight;
          const octx = off.getContext('2d');
          if (octx) {
            octx.drawImage(img, 0, 0);
            octx.globalCompositeOperation = 'source-in';
            octx.fillStyle = '#ffffff';
            octx.fillRect(0, 0, off.width, off.height);
            this.pharaohPoseFlashCanvases[pose] = off;
          }
        }
      };
    }

    for (let i = 0; i < 3; i++) {
      const armImg = new Image();
      armImg.src = `/sprites/pharaoh-arm-${i}.png`;
      const idx = i;
      armImg.onload = () => {
        this.pharaohArmSprites[idx] = armImg;
      };
    }
  }

  /**
   * Paints a seamless full-bleed themed sky & ground backdrop across the entire viewport
   * so there is NEVER an empty dark-brown letterbox area on portrait mobile or ultrawide PC.
   */
  public renderFullBleedBackdrop(
    ctx: CanvasRenderingContext2D,
    cssW: number,
    cssH: number,
    cfg: BossConfig,
    time: number,
    offsetY: number,
    arenaH: number,
    pharaohBgSunScale = 1
  ): void {
    const p = cfg.palette;
    const arenaBottom = offsetY + arenaH;

    ctx.save();
    // 1. Full-bleed sky-to-ground gradient matching the active boss's exact palette
    const bgGrad = ctx.createLinearGradient(0, 0, 0, cssH);
    bgGrad.addColorStop(0, p.skyTop);
    bgGrad.addColorStop(Math.max(0.05, Math.min(0.45, offsetY / Math.max(1, cssH))), p.skyMid);
    bgGrad.addColorStop(Math.max(0.5, Math.min(0.88, arenaBottom / Math.max(1, cssH))), p.groundTop);
    bgGrad.addColorStop(1, p.groundBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, cssW, cssH);

    // 2. If the boss has a custom background painting, softly fill the full viewport behind the arena
    const pharaohBg =
      pharaohBgSunScale <= 0.05 && this.pharaohBgNoSunImage
        ? this.pharaohBgNoSunImage
        : this.pharaohBgImage;
    const bgImg =
      cfg.slug === 'pharaoh_pillar'
        ? pharaohBg
        : cfg.slug === 'poseidon'
          ? this.poseidonBgImage
          : cfg.slug === 'thor'
            ? this.thorBgImage
            : cfg.slug === 'kitsune'
              ? this.kitsuneBgImage
              : null;
    if (bgImg && bgImg.naturalWidth > 0 && bgImg.naturalHeight > 0) {
      const imgAspect = bgImg.naturalWidth / bgImg.naturalHeight;
      const viewAspect = cssW / Math.max(1, cssH);
      let drawW = cssW;
      let drawH = cssH;
      if (imgAspect > viewAspect) {
        drawH = cssH;
        drawW = cssH * imgAspect;
      } else {
        drawW = cssW;
        drawH = cssW / imgAspect;
      }
      const dx = (cssW - drawW) * 0.5;
      const dy = (cssH - drawH) * 0.5;
      ctx.save();
      ctx.globalAlpha = 0.52;
      ctx.drawImage(bgImg, dx, dy, drawW, drawH);
      ctx.restore();

      // Atmospheric depth tint above & below the arena so HUD & joystick pop cleanly
      const overlayGrad = ctx.createLinearGradient(0, 0, 0, cssH);
      overlayGrad.addColorStop(0, 'rgba(6, 12, 22, 0.42)');
      overlayGrad.addColorStop(0.5, 'rgba(6, 12, 22, 0.10)');
      overlayGrad.addColorStop(1, 'rgba(6, 12, 22, 0.52)');
      ctx.fillStyle = overlayGrad;
      ctx.fillRect(0, 0, cssW, cssH);
    }

    // 3. Subtle living ambient atmosphere (bubbles / snow / embers) in extended portrait areas
    if (offsetY > 12) {
      ctx.save();
      const count = 16;
      for (let i = 0; i < count; i++) {
        const seed = i * 97.3 + 13;
        const px = (((seed * 19.7 + time * (cfg.slug === 'thor' ? -28 : -10)) % cssW) + cssW) % cssW;
        const speedY = cfg.slug === 'poseidon' ? -22 : cfg.slug === 'thor' ? 34 : -14;
        const py = (((seed * 31.1 + time * speedY) % cssH) + cssH) % cssH;
        if (py > offsetY + 6 && py < arenaBottom - 6) continue;
        const r = 1.6 + (i % 3) * 1.1;
        ctx.globalAlpha = 0.3 + 0.18 * Math.sin(time * 2.4 + i);
        ctx.fillStyle =
          cfg.slug === 'poseidon'
            ? '#8ff6ff'
            : cfg.slug === 'thor'
              ? '#e6f7ff'
              : cfg.slug === 'kitsune'
                ? '#ff9de8'
                : '#ffe58f';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Soft edge feathering when the 16:9 combat arena sits inside a taller portrait viewport.
   */
  public renderArenaSeamBlend(
    ctx: CanvasRenderingContext2D,
    cssW: number,
    cssH: number,
    cfg: BossConfig,
    offsetY: number,
    arenaH: number
  ): void {
    if (offsetY <= 4) return;
    const p = cfg.palette;
    const arenaBottom = offsetY + arenaH;
    const feather = Math.min(28, offsetY * 0.45);
    ctx.save();
    ctx.fillStyle = p.ink;
    ctx.globalAlpha = 0.48;
    ctx.fillRect(0, offsetY - 1.5, cssW, 2.5);
    ctx.fillRect(0, arenaBottom - 1, cssW, 2.5);

    const topFade = ctx.createLinearGradient(0, offsetY - feather, 0, offsetY);
    topFade.addColorStop(0, 'rgba(0,0,0,0)');
    topFade.addColorStop(1, 'rgba(0,0,0,0.24)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = topFade;
    ctx.fillRect(0, offsetY - feather, cssW, feather);

    const botFade = ctx.createLinearGradient(0, arenaBottom, 0, Math.min(cssH, arenaBottom + feather));
    botFade.addColorStop(0, 'rgba(0,0,0,0.28)');
    botFade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = botFade;
    ctx.fillRect(0, arenaBottom, cssW, feather);
    ctx.restore();
  }

  public render(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
    const { boss, player } = state;
    const palette = boss.config.palette;

    ctx.save();
    ctx.translate(state.shakeX, state.shakeY);

    // 1. Sky & Parallax World (all layers updated strictly AFTER camera movement!)
    if (boss.config.slug === 'pharaoh_pillar' && this.pharaohBgImage) {
      this.drawPharaohCustomBackground(
        ctx,
        state.time,
        state.scrollDistance,
        state.pharaoh,
        state.parallax
      );
    } else if (boss.config.slug === 'kitsune' && this.kitsuneBgImage) {
      this.drawKitsuneCustomBackground(
        ctx,
        state.time,
        state.scrollDistance,
        state.kitsune,
        state.parallax
      );
    } else if (boss.config.slug === 'poseidon') {
      this.drawPoseidonAtlantisBackground(ctx, state.time, state.poseidon, state.parallax);
    } else if (boss.config.slug === 'thor' && this.thorBgImage) {
      this.drawThorCustomBackground(ctx, state.time, state.scrollDistance, state.thor, boss);
    } else {
      this.drawSkyAndCelestial(ctx, boss.config, state.time, state.pharaoh);
      this.drawClouds(ctx, boss.config, state.scrollDistance, state.pharaoh, state.parallax);
      this.drawParallaxLayers(ctx, boss.config, state.scrollDistance, state.time, state.parallax);
    }

    // 1.5. Pharaoh Solar Absorption OR Kitsune Lantern-to-Moon energy beams
    if (state.pharaoh && state.pharaoh.absorptionBeamIntensity > 0.01) {
      this.drawSolarAbsorptionBeams(ctx, boss, state.pharaoh, state.time, state.parallax);
    }
    if (state.kitsune && state.kitsune.lanternBeamIntensity > 0.01) {
      this.drawKitsuneLanternMoonBeam(ctx, state.kitsune, state.time);
    }

    // 1.75. Poseidon Phase 2 Water Torrent Cascades & Diagonal Fish Swarm Lane Warning Bands
    if (state.poseidon) {
      this.drawPoseidonTorrents(ctx, state.poseidon, state.time);
      this.drawPoseidonFishLanes(ctx, state.poseidon, state.time);
    }

    // 2. Boss (anchored right side, behind pillars/foreground hazards for depth)
    this.drawBoss(ctx, boss, state.time, state.pharaoh, state.kitsune, state.poseidon, state.thor);

    // 2.5. Idle floating Pharaoh Rocket Hands behind/beside boss
    if (state.pharaoh) {
      this.drawPharaohRocketHands(ctx, state.pharaoh, palette.ink, state.time, true);
    }

    // 3. Beams (telegraph warnings & active beams + Kitsune Tail Energy Ray + Poseidon Geysers)
    for (let i = 0; i < state.beams.length; i++) {
      const b = state.beams[i];
      if (b.active) this.drawBeam(ctx, b, palette.ink, state.time);
    }
    if (state.kitsune && state.kitsune.tailRayPhase !== 'idle') {
      this.drawKitsuneTailEnergyRay(ctx, state.kitsune, palette.ink, state.time);
    }
    if (state.poseidon) {
      this.drawPoseidonGeysers(ctx, state.poseidon, palette.ink, state.time);
      this.drawPoseidonThrowTelegraph(ctx, state.boss, state.poseidon, state.time);
    }
    if (state.thor && state.thor.bifrostBeam.active) {
      this.drawThorBifrostBeam(ctx, state.thor, palette.ink, state.time);
    }

    // 4. Modular Stacked Obelisk Pillars
    for (let i = 0; i < state.pillars.length; i++) {
      const p = state.pillars[i];
      if (p.active) this.drawPillar(ctx, p, boss.config, state.time);
    }

    // 5. Spinning Blades
    for (let i = 0; i < state.blades.length; i++) {
      const blade = state.blades[i];
      if (blade.active) this.drawBlade(ctx, blade, palette.ink, state.kitsune, state.time);
    }

    // 5.5. Active Pharaoh Aiming & Flying Rocket Hands + Kitsune Tracking Moons & Orbs + Poseidon Whirlpools
    if (state.pharaoh) {
      this.drawPharaohRocketHands(ctx, state.pharaoh, palette.ink, state.time, false);
    }
    if (state.kitsune) {
      this.drawKitsuneLaserOrbs(ctx, state.kitsune, state.time);
      this.drawKitsuneTrackingMoons(ctx, state.kitsune, state.time);
    }
    if (state.poseidon) {
      this.drawPoseidonWhirlpools(ctx, state.poseidon, palette.ink, state.time);
      this.drawPoseidonFishSwarm(ctx, state.poseidon, palette.ink, state.time);
      this.drawPoseidonFallingRuins(ctx, state.poseidon, palette.ink, state.time);
      this.drawPoseidonRiptideDebris(ctx, state.poseidon, palette.ink, state.time);
      this.drawPoseidonThrownTrident(ctx, state.poseidon, palette.ink, state.time);
    }
    if (state.thor) {
      this.drawThorSkyfallBolts(ctx, state.thor, palette.ink, state.time);
      this.drawThorStormOrbs(ctx, state.thor, palette.ink, state.time);
      this.drawThorLightningSpears(ctx, state.thor, palette.ink, state.time);
      this.drawThorMjolnir(ctx, state.thor, palette.ink, state.time);
    }

    // 5.75. Collectible Power-Up Orbs dropped from destroyed obelisk blocks
    for (let i = 0; i < state.powerUpOrbs.length; i++) {
      const orb = state.powerUpOrbs[i];
      if (orb.active) this.drawPowerUpOrb(ctx, orb, palette.ink, state.time);
    }

    // 6. Player Super Beam (if active)
    if (player.superActiveTimer > 0) {
      this.drawPlayerSuperBeam(ctx, player, state.time, palette.ink);
    }

    // 7. Player Biplane
    this.drawPlayer(ctx, player, palette.ink, state.time, boss.config.slug === 'poseidon');

    // 8. Projectiles
    for (let i = 0; i < state.projectiles.length; i++) {
      const proj = state.projectiles[i];
      if (proj.active) this.drawProjectile(ctx, proj);
    }

    // 9. Scrolling Foreground Ground
    if (boss.config.slug === 'poseidon') {
      if (!this.poseidonBgImage) {
        this.drawPoseidonSeafloorForeground(ctx, state.time, state.poseidon);
      }
    } else {
      this.drawForegroundGround(ctx, boss.config, state.scrollDistance, state.pharaoh);
    }

    // 10. Particles
    for (let i = 0; i < state.particles.length; i++) {
      const pt = state.particles[i];
      if (pt.active) this.drawParticle(ctx, pt, palette.ink);
    }

    // 10.5. Foreground Overhang Parallax Layer (scroll > 1.0x — top-edge pieces whose base is never seen!)
    this.drawForegroundOverhangParallax(ctx, boss.config, state.time, state.parallax);

    // 11. Floating Damage / Callout Texts
    for (let i = 0; i < state.floatingTexts.length; i++) {
      const ft = state.floatingTexts[i];
      if (ft.active) this.drawFloatingText(ctx, ft, palette.ink);
    }

    // 12. On-canvas Announcement Banner (READY / SPEED UP / KNOCKOUT!)
    if (state.bannerText && state.bannerTimer > 0) {
      this.drawBanner(ctx, state.bannerText, state.bannerTimer, palette.ink);
    }

    ctx.restore();

    // 13. Full-screen hit/super flash + subtle 1930s film vignette & border
    if (state.flashAlpha > 0.01) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 248, 220, ${Math.min(0.6, state.flashAlpha)})`;
      ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
      ctx.restore();
    }

    this.drawVintageFrame(ctx, state.time);
  }

  private getPharaohBackdropSunScreenPos(parallax: ParallaxRenderSnapshot): { x: number; y: number } {
    const backdropLayer = parallax.layers.get('backdrop');
    if (this.pharaohBgSeamlessCanvas && backdropLayer) {
      // Eye of Horus sits centered in the 1100px cover-scaled source strip (x=550, y~128 on canvas)
      return {
        x: posMod(550 - backdropLayer.layerLeft, VIRTUAL_WIDTH),
        y: 128,
      };
    }
    return { x: 480, y: 128 };
  }

  private drawPharaohCustomBackground(
    ctx: CanvasRenderingContext2D,
    time: number,
    scrollDistance: number,
    pharaoh: PharaohRenderState | null,
    parallax: ParallaxRenderSnapshot
  ): void {
    const img = this.pharaohBgImage;
    if (!img) return;

    const pad = 16;
    const targetW = VIRTUAL_WIDTH + pad * 2;
    const targetH = VIRTUAL_HEIGHT + pad * 2;
    const dusk = pharaoh ? pharaoh.skyDuskFactor : 0;
    const bgSunScale = pharaoh ? pharaoh.bgSunScale : 1;
    const bgSunRaysAlpha = pharaoh ? pharaoh.bgSunRaysAlpha : 1;

    // 1. Far Painted Egyptian Temple Backdrop (scroll = 0.08, seamless chunk-recycled 960px strip!)
    // Transitions cleanly from ra-bg.jpg (with Eye of Horus sun) -> ra-bg-nosun.jpg (sun completely absorbed!)
    const backdropLayer = parallax.layers.get('backdrop');
    const drawBackdropVariant = (strip: HTMLCanvasElement | null, fallbackImg: HTMLImageElement) => {
      if (strip && backdropLayer) {
        const chunks = backdropLayer.getOrderedChunks();
        for (let i = 0; i < chunks.length; i++) {
          const ch = chunks[i];
          const sx = backdropLayer.localToScreenX(ch.localX);
          if (sx + backdropLayer.chunkWidth < -pad || sx > VIRTUAL_WIDTH + pad) continue;
          ctx.drawImage(
            strip,
            ch.u,
            0,
            backdropLayer.chunkWidth,
            strip.height,
            sx,
            -pad,
            backdropLayer.chunkWidth + 0.75,
            strip.height
          );
        }
      } else {
        const imgAspect = fallbackImg.naturalWidth / Math.max(1, fallbackImg.naturalHeight);
        const viewAspect = targetW / targetH;
        let drawW = targetW;
        let drawH = targetH;
        if (imgAspect > viewAspect) {
          drawH = targetH;
          drawW = targetH * imgAspect;
        } else {
          drawW = targetW;
          drawH = targetW / imgAspect;
        }
        const dx = -pad - (drawW - targetW) * 0.5;
        const dy = -pad - (drawH - targetH) * 0.5;
        ctx.drawImage(fallbackImg, dx, dy, drawW, drawH);
      }
    };

    if (bgSunScale >= 0.99 || !this.pharaohBgNoSunImage) {
      drawBackdropVariant(this.pharaohBgSeamlessCanvas, img);
    } else if (bgSunScale <= 0.01) {
      drawBackdropVariant(this.pharaohBgNoSunSeamlessCanvas, this.pharaohBgNoSunImage);
    } else {
      // Smoothly dissolve the Eye of Horus sun out of the sky as Ra absorbs it
      drawBackdropVariant(this.pharaohBgNoSunSeamlessCanvas, this.pharaohBgNoSunImage);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, bgSunScale));
      drawBackdropVariant(this.pharaohBgSeamlessCanvas, img);
      ctx.restore();
    }

    // 2. Solar Corona Pulse (Phase 1 only) & Phase 2 Dusk Twilight Sky Shift
    const sunPos = this.getPharaohBackdropSunScreenPos(parallax);
    if (bgSunScale > 0.05) {
      ctx.save();
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.6);
      const glowR = (92 + pulse * 18) * (0.45 + 0.55 * bgSunScale);
      const sunGlow = ctx.createRadialGradient(sunPos.x, sunPos.y, 12, sunPos.x, sunPos.y, glowR);
      sunGlow.addColorStop(0, `rgba(255, 245, 185, ${(0.24 + pulse * 0.1) * bgSunScale})`);
      sunGlow.addColorStop(0.55, `rgba(255, 198, 84, ${0.12 * bgSunScale})`);
      sunGlow.addColorStop(1, 'rgba(255, 160, 48, 0)');
      ctx.fillStyle = sunGlow;
      ctx.beginPath();
      ctx.arc(sunPos.x, sunPos.y, glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (dusk > 0.01) {
      ctx.save();
      const duskGrad = ctx.createLinearGradient(0, 0, 0, VIRTUAL_HEIGHT);
      duskGrad.addColorStop(0, `rgba(48, 14, 34, ${0.58 * dusk})`);
      duskGrad.addColorStop(0.5, `rgba(136, 36, 28, ${0.38 * dusk})`);
      duskGrad.addColorStop(1, `rgba(82, 28, 18, ${0.26 * dusk})`);
      ctx.fillStyle = duskGrad;
      ctx.fillRect(-pad, -pad, targetW, targetH);

      // Faint twilight stars emerging across the darkened upper sky
      if (dusk > 0.35) {
        const starAlpha = (dusk - 0.35) * 0.85;
        ctx.fillStyle = `rgba(255, 240, 195, ${starAlpha})`;
        for (let i = 0; i < 16; i++) {
          const sx = ((i * 211 + 57) % (VIRTUAL_WIDTH - 40)) + 20;
          const sy = ((i * 73 + 18) % 165) + 14;
          const twinkle = 0.5 + 0.5 * Math.sin(time * 2.8 + i * 1.9);
          ctx.beginPath();
          ctx.arc(sx, sy, 1.3 + twinkle * 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 3. Diagonal Golden Desert Sun Shafts (scroll = 0.18, chunk-recycled; dims during Phase 2 absorption)
    const rayLayer = parallax.layers.get('sun_rays');
    if (rayLayer && bgSunRaysAlpha > 0.02) {
      ctx.save();
      const baseAlpha = 0.085 * bgSunRaysAlpha * (1 - dusk * 0.45);
      const chunks = rayLayer.getOrderedChunks();
      for (let i = 0; i < chunks.length; i++) {
        const ch = chunks[i];
        if (ch.variant < 0) continue;
        const xTop = rayLayer.localToScreenX(ch.localX) + 52 + ch.hash * 110;
        if (xTop < -220 || xTop > VIRTUAL_WIDTH + 220) continue;
        const wTop = 44 + ch.variant * 14;
        const slant = -72 + ch.variant * 54;
        const wBot = 112 + ch.variant * 20;
        const shimmer = 0.8 + 0.2 * Math.sin(time * 1.4 + ch.index * 1.3);

        const rayGrad = ctx.createLinearGradient(xTop, 0, xTop + slant, 470);
        rayGrad.addColorStop(0, `rgba(255, 234, 158, ${(baseAlpha * 1.35 * shimmer).toFixed(4)})`);
        rayGrad.addColorStop(0.55, `rgba(255, 208, 112, ${(baseAlpha * shimmer).toFixed(4)})`);
        rayGrad.addColorStop(1, 'rgba(255, 185, 86, 0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(xTop - wTop * 0.5, -16);
        ctx.lineTo(xTop + wTop * 0.5, -16);
        ctx.lineTo(xTop + slant + wBot * 0.5, 480);
        ctx.lineTo(xTop + slant - wBot * 0.5, 480);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 4. Midground Temple Silhouettes (scroll = 0.46, chunk-recycled sandstone ruins & flaming braziers)
    const midLayer = parallax.layers.get('mid');
    if (midLayer) {
      const floorY = VIRTUAL_HEIGHT - GROUND_HEIGHT + 8;
      const fillCol = dusk > 0.01 ? 'rgba(66, 26, 22, 0.40)' : 'rgba(92, 52, 24, 0.36)';
      const strokeCol = dusk > 0.01 ? 'rgba(34, 12, 16, 0.50)' : 'rgba(46, 24, 12, 0.46)';
      ctx.save();
      const chunks = midLayer.getOrderedChunks();
      for (let i = 0; i < chunks.length; i++) {
        const ch = chunks[i];
        if (ch.variant < 0) continue;
        const sx = midLayer.localToScreenX(ch.localX) + 40 + ch.hash * 115;
        if (sx < -120 || sx > VIRTUAL_WIDTH + 120) continue;

        ctx.fillStyle = fillCol;
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 2;

        if (ch.variant === 0) {
          // Ruined tapered obelisk silhouette
          const obH = 92 + ch.hash * 34;
          ctx.beginPath();
          ctx.moveTo(sx - 13, floorY);
          ctx.lineTo(sx - 8, floorY - obH);
          ctx.lineTo(sx, floorY - obH - 16);
          ctx.lineTo(sx + 8, floorY - obH);
          ctx.lineTo(sx + 13, floorY);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (ch.variant === 1) {
          // Broken lotus temple column silhouette
          const colH = 78 + ch.hash * 30;
          ctx.beginPath();
          ctx.moveTo(sx - 14, floorY);
          ctx.lineTo(sx - 11, floorY - colH);
          ctx.lineTo(sx - 18, floorY - colH - 12);
          ctx.lineTo(sx + 18, floorY - colH - 12);
          ctx.lineTo(sx + 11, floorY - colH);
          ctx.lineTo(sx + 14, floorY);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          // Stone brazier plinth silhouette with flickering desert fire glow
          ctx.fillRect(sx - 15, floorY - 36, 30, 36);
          ctx.strokeRect(sx - 15, floorY - 36, 30, 36);
          ctx.beginPath();
          ctx.moveTo(sx - 20, floorY - 46);
          ctx.quadraticCurveTo(sx, floorY - 30, sx + 20, floorY - 46);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          const flicker = 0.78 + 0.22 * Math.sin(time * 9.5 + ch.index * 2.1);
          const fg = ctx.createRadialGradient(sx, floorY - 54, 2, sx, floorY - 54, 26 * flicker);
          fg.addColorStop(0, `rgba(255, 224, 118, ${0.52 * flicker})`);
          fg.addColorStop(0.55, `rgba(255, 134, 42, ${0.26 * flicker})`);
          fg.addColorStop(1, 'rgba(255, 96, 20, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(sx, floorY - 54, 26 * flicker, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 5. Near Desert Sand Wind Ribbons (scroll = 0.72, chunk-recycled) + Floating Sunlit Dust Motes
    const propsLayer = parallax.layers.get('props');
    if (propsLayer) {
      ctx.save();
      ctx.lineCap = 'round';
      const chunks = propsLayer.getOrderedChunks();
      for (let i = 0; i < chunks.length; i++) {
        const ch = chunks[i];
        if (ch.variant < 0) continue;
        const sx = propsLayer.localToScreenX(ch.localX) + 36 + ch.hash * 110;
        if (sx < -140 || sx > VIRTUAL_WIDTH + 140) continue;
        const sy = 155 + ch.variant * 108 + ch.hash * 38;
        ctx.strokeStyle =
          dusk > 0.3
            ? `rgba(255, 198, 128, ${(0.12 + 0.04 * Math.sin(time * 2 + ch.index)).toFixed(3)})`
            : `rgba(255, 236, 186, ${(0.16 + 0.05 * Math.sin(time * 2 + ch.index)).toFixed(3)})`;
        ctx.lineWidth = 2 + (ch.variant % 2);
        ctx.beginPath();
        ctx.moveTo(sx - 52, sy);
        ctx.quadraticCurveTo(sx, sy - 9 + Math.sin(time * 3.1 + ch.index) * 5, sx + 56, sy + 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Drifting sunlit golden desert dust & warm temple embers
    ctx.save();
    for (let i = 0; i < 18; i++) {
      const speed = 30 + (i % 5) * 14;
      const px =
        VIRTUAL_WIDTH + 24 - ((scrollDistance * 0.22 + time * speed + i * 91) % (VIRTUAL_WIDTH + 64));
      const py =
        42 +
        ((i * 67) % (VIRTUAL_HEIGHT - GROUND_HEIGHT - 56)) +
        Math.sin(time * (1.8 + (i % 3) * 0.5) + i * 1.4) * 12;
      const r = 1.4 + (i % 3) * 0.9;
      ctx.fillStyle =
        dusk > 0.3 && i % 3 === 0
          ? 'rgba(255, 146, 68, 0.72)'
          : 'rgba(255, 236, 172, 0.58)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawKitsuneCustomBackground(
    ctx: CanvasRenderingContext2D,
    time: number,
    scrollDistance: number,
    kitsune: KitsuneRenderState | null,
    parallax: ParallaxRenderSnapshot
  ): void {
    const img = this.kitsuneBgImage;
    if (!img) return;

    const pad = 16;
    const targetW = VIRTUAL_WIDTH + pad * 2;
    const targetH = VIRTUAL_HEIGHT + pad * 2;

    // 1. Seamless horizontally scrolling moonlit backdrop (scroll = 0.08, chunk-recycled!)
    const backdropLayer = parallax.layers.get('backdrop');
    if (this.kitsuneBgSeamlessCanvas && backdropLayer) {
      const strip = this.kitsuneBgSeamlessCanvas;
      const chunks = backdropLayer.getOrderedChunks();
      for (let i = 0; i < chunks.length; i++) {
        const ch = chunks[i];
        const sx = backdropLayer.localToScreenX(ch.localX);
        if (sx + backdropLayer.chunkWidth < -pad || sx > VIRTUAL_WIDTH + pad) continue;
        ctx.drawImage(
          strip,
          ch.u,
          0,
          backdropLayer.chunkWidth,
          strip.height,
          sx,
          -pad,
          backdropLayer.chunkWidth + 0.75,
          strip.height
        );
      }
    } else {
      const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const viewAspect = targetW / targetH;
      let drawW = targetW;
      let drawH = targetH;
      if (imgAspect > viewAspect) {
        drawH = targetH;
        drawW = targetH * imgAspect;
      } else {
        drawW = targetW;
        drawH = targetW / imgAspect;
      }
      const dx = -pad - (drawW - targetW) * 0.5;
      const dy = -pad - (drawH - targetH) * 0.5;
      ctx.drawImage(img, dx, dy, drawW, drawH);
    }

    // 1B. Far moonlit mist clouds (scroll = 0.16, chunk-recycled)
    const mistLayer = parallax.layers.get('far_mist');
    if (mistLayer) {
      ctx.save();
      const chunks = mistLayer.getOrderedChunks();
      for (let i = 0; i < chunks.length; i++) {
        const ch = chunks[i];
        if (ch.variant < 0) continue;
        const sx = mistLayer.localToScreenX(ch.localX) + ch.hash * 90;
        const sy = 96 + ch.variant * 42;
        ctx.fillStyle = 'rgba(130, 165, 215, 0.14)';
        ctx.beginPath();
        ctx.ellipse(sx, sy, 98, 20, 0, 0, Math.PI * 2);
        ctx.ellipse(sx + 48, sy - 8, 66, 16, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 1C. Midground silhouetted pine tufts & stone shrine lanterns (scroll = 0.42, chunk-recycled)
    const midLayer = parallax.layers.get('mid_shrine');
    if (midLayer) {
      const floorY = VIRTUAL_HEIGHT - GROUND_HEIGHT + 6;
      ctx.save();
      const chunks = midLayer.getOrderedChunks();
      for (let i = 0; i < chunks.length; i++) {
        const ch = chunks[i];
        if (ch.variant < 0) continue;
        const sx = midLayer.localToScreenX(ch.localX) + 40 + ch.hash * 110;
        if (sx < -120 || sx > VIRTUAL_WIDTH + 120) continue;
        ctx.fillStyle = 'rgba(11, 17, 30, 0.62)';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.2;
        if (ch.variant === 0) {
          // Stone tōrō shrine lantern silhouette with soft foxfire candle glow
          ctx.fillRect(sx - 6, floorY - 58, 12, 58);
          ctx.fillRect(sx - 16, floorY - 76, 32, 18);
          ctx.beginPath();
          ctx.moveTo(sx - 24, floorY - 76);
          ctx.quadraticCurveTo(sx, floorY - 94, sx + 24, floorY - 76);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 198, 130, 0.55)';
          ctx.fillRect(sx - 6, floorY - 72, 12, 10);
        } else {
          // Distant silhouetted conifer pine cluster
          const h = 72 + ch.variant * 24;
          ctx.beginPath();
          ctx.moveTo(sx - 30, floorY);
          ctx.lineTo(sx - 12, floorY - h * 0.45);
          ctx.lineTo(sx - 22, floorY - h * 0.45);
          ctx.lineTo(sx, floorY - h);
          ctx.lineTo(sx + 22, floorY - h * 0.45);
          ctx.lineTo(sx + 12, floorY - h * 0.45);
          ctx.lineTo(sx + 30, floorY);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    }

    const plumFactor = kitsune ? kitsune.plumSkyFactor : 0;
    const moonScale = kitsune ? kitsune.moonScale : 1;
    const moonGold = kitsune ? kitsune.moonGoldFactor : 0;
    const petalStorm = kitsune ? kitsune.petalStormIntensity : 0;
    const moonX = kitsune ? kitsune.moonWorldX : 298;
    const moonY = kitsune ? kitsune.moonWorldY : 104;

    // 1. Deep Twilight-Plum sky shift during Lunar Shift & Phase 2!
    if (plumFactor > 0.01) {
      ctx.save();
      const plumGrad = ctx.createLinearGradient(0, 0, 0, VIRTUAL_HEIGHT);
      plumGrad.addColorStop(0, `rgba(62, 16, 78, ${0.52 * plumFactor})`);
      plumGrad.addColorStop(0.55, `rgba(98, 28, 96, ${0.34 * plumFactor})`);
      plumGrad.addColorStop(1, `rgba(48, 14, 58, ${0.22 * plumFactor})`);
      ctx.fillStyle = plumGrad;
      ctx.fillRect(-pad, -pad, targetW, targetH);
      ctx.restore();
    }

    // 2. Expanding Luminous Pale-Gold Moon with shimmering halo rings & glowing mist (Phase 1 = natural bg moon, Phase 2 = 1.5x gold!)
    if (moonGold > 0.01 || moonScale > 1.01) {
      ctx.save();
      ctx.translate(moonX, moonY);
      const baseR = 46 * moonScale;
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.8);

      // Luminous lunar mist
      const mistR = baseR * (2.35 + pulse * 0.2);
      const mistGrad = ctx.createRadialGradient(0, 0, baseR * 0.4, 0, 0, mistR);
      mistGrad.addColorStop(0, `rgba(255, 236, 158, ${0.52 * moonGold})`);
      mistGrad.addColorStop(0.5, `rgba(255, 168, 224, ${0.24 * moonGold})`);
      mistGrad.addColorStop(1, 'rgba(180, 72, 190, 0)');
      ctx.fillStyle = mistGrad;
      ctx.beginPath();
      ctx.arc(0, 0, mistR, 0, Math.PI * 2);
      ctx.fill();

      // Counter-rotating shimmering golden-pink halo rings
      ctx.save();
      ctx.rotate(time * 0.35);
      ctx.strokeStyle = `rgba(255, 230, 145, ${0.65 * moonGold})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 1.24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.rotate(-time * 0.25);
      ctx.strokeStyle = `rgba(255, 148, 230, ${0.5 * moonGold})`;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([8, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 1.45, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Expanded luminous pale-gold moon disc with crisp dark ink rim
      ctx.globalAlpha = Math.min(1, moonGold * 1.15);
      const discGrad = ctx.createRadialGradient(-baseR * 0.2, -baseR * 0.2, 4, 0, 0, baseR);
      discGrad.addColorStop(0, '#fffce6');
      discGrad.addColorStop(0.65, '#ffeaa0');
      discGrad.addColorStop(1, '#f5c962');
      ctx.fillStyle = discGrad;
      ctx.strokeStyle = '#1b110a';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, baseR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 3. Swirling pink sakura petals & violet-pink kitsunebi spirit flames (light in Phase 1, heavy storm in Phase 2!)
    const totalParticles = Math.round(10 + petalStorm * 28);
    ctx.save();
    for (let i = 0; i < totalParticles; i++) {
      const speed = (28 + (i % 5) * 14) * (1 + petalStorm * 0.9);
      const px =
        VIRTUAL_WIDTH + 24 - ((scrollDistance * 0.16 + time * speed + i * 97) % (VIRTUAL_WIDTH + 68));
      const py =
        34 +
        ((i * 67) % (VIRTUAL_HEIGHT - GROUND_HEIGHT - 64)) +
        Math.sin(time * (1.5 + (i % 3) * 0.5) + i * 1.7) * (12 + petalStorm * 14);
      const rot = time * (1.4 + (i % 3) * 0.6) + i;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      const isKitsunebi = petalStorm > 0.2 && i % 3 === 0;
      if (isKitsunebi) {
        // Violet-pink spirit flame ("kitsunebi")
        const pulse = 0.6 + 0.4 * Math.sin(time * 6 + i);
        const r = (5.5 + (i % 3) * 1.5) * (0.65 + 0.35 * petalStorm);
        ctx.fillStyle = `rgba(218, 92, 255, ${0.48 * pulse})`;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(255, 138, 226, ${0.85 * pulse})`;
        ctx.strokeStyle = '#1b110a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff5fc';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Swirling pink sakura petal
        ctx.fillStyle = `rgba(255, 178, 224, ${0.55 + petalStorm * 0.35})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.8 + petalStorm * 1.6, 2.3 + petalStorm * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  private drawKitsuneLanternMoonBeam(
    ctx: CanvasRenderingContext2D,
    kitsune: KitsuneRenderState,
    time: number
  ): void {
    const startX = kitsune.lanternWorldX;
    const startY = kitsune.lanternWorldY;
    const endX = kitsune.moonWorldX;
    const endY = kitsune.moonWorldY;
    const intensity = kitsune.lanternBeamIntensity;

    ctx.save();
    ctx.lineCap = 'round';

    // 3 curved, swirling pink-gold spiritual energy ribbons arcing upward from jaw lantern -> upper-left moon
    for (let i = 0; i < 3; i++) {
      const midX = (startX + endX) * 0.5 + Math.sin(time * 8 + i * 2.1) * 28;
      const midY = Math.min(startY, endY) - 48 - i * 18 + Math.cos(time * 7 + i) * 18;

      ctx.strokeStyle = `rgba(255, 118, 224, ${0.44 * intensity})`;
      ctx.lineWidth = (20 - i * 4) * (0.65 + 0.35 * intensity);
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(midX, midY, endX, endY);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 236, 168, ${0.86 * intensity})`;
      ctx.lineWidth = (7.5 - i * 1.5) * intensity;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(midX, midY, endX, endY);
      ctx.stroke();
    }

    // Racing pink-gold spirit beads climbing the arc into the moon
    for (let b = 0; b < 6; b++) {
      const prog = (time * 2.3 + b / 6) % 1;
      const inv = 1 - prog;
      const midX = (startX + endX) * 0.5;
      const midY = Math.min(startY, endY) - 56;
      const px = inv * inv * startX + 2 * inv * prog * midX + prog * prog * endX;
      const py = inv * inv * startY + 2 * inv * prog * midY + prog * prog * endY;
      const r = (6 + Math.sin(prog * Math.PI) * 8) * intensity;

      ctx.fillStyle = b % 2 === 0 ? '#ffe88c' : '#ff8ae2';
      ctx.strokeStyle = '#1b110a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2, r), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawSkyAndCelestial(
    ctx: CanvasRenderingContext2D,
    cfg: BossConfig,
    time: number,
    pharaoh: PharaohRenderState | null
  ): void {
    const p = cfg.palette;
    const dusk = pharaoh ? pharaoh.skyDuskFactor : 0;

    // Smoothly transition Pharaoh sky from bright orange-yellow daylight into dramatic dusk/eclipse amber-crimson
    const skyTop = dusk > 0.001 ? lerpHexColor(p.skyTop, '#381326', dusk) : p.skyTop;
    const skyMid = dusk > 0.001 ? lerpHexColor(p.skyMid, '#992c22', dusk) : p.skyMid;
    const skyBottom = dusk > 0.001 ? lerpHexColor(p.skyBottom, '#e37829', dusk) : p.skyBottom;

    const skyGrad = ctx.createLinearGradient(0, 0, 0, VIRTUAL_HEIGHT);
    skyGrad.addColorStop(0, skyTop);
    skyGrad.addColorStop(0.55, skyMid);
    skyGrad.addColorStop(1, skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-16, -16, VIRTUAL_WIDTH + 32, VIRTUAL_HEIGHT + 32);

    // Dedicated moonlit night sky & luminous full moon for Kitsune!
    if (cfg.slug === 'kitsune') {
      this.drawKitsuneMoonlitSky(ctx, time);
      return;
    }

    // Faint dusk twilight stars appear once Pharaoh drains the daylight sun
    if (dusk > 0.35) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 240, 195, ${(dusk - 0.35) * 0.85})`;
      for (let i = 0; i < 14; i++) {
        const sx = ((i * 211 + 57) % (VIRTUAL_WIDTH - 40)) + 20;
        const sy = ((i * 73 + 18) % 185) + 14;
        const twinkle = 0.5 + 0.5 * Math.sin(time * 2.8 + i * 1.9);
        ctx.beginPath();
        ctx.arc(sx, sy, 1.4 + twinkle * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Stylized 1930s sunburst / moon glow
    const sunX = 240;
    const sunY = 132;
    const bgSunScale = pharaoh ? pharaoh.bgSunScale : 1;
    const bgSunRaysAlpha = pharaoh ? pharaoh.bgSunRaysAlpha : 1;
    const eclipseRingAlpha = pharaoh ? pharaoh.bgEclipseRingAlpha : 0;

    ctx.save();
    ctx.translate(sunX, sunY);

    // Rotating subtle cartoon sunbeams (fade out as Pharaoh absorbs the sun)
    if (bgSunRaysAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = bgSunRaysAlpha;
      ctx.rotate(time * 0.08);
      ctx.fillStyle = p.celestialGlow;
      const rays = 12;
      for (let i = 0; i < rays; i++) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        const a1 = (i / rays) * Math.PI * 2;
        const a2 = a1 + (Math.PI / rays) * 0.55;
        ctx.arc(0, 0, 320 * (0.45 + 0.55 * bgSunScale), a1, a2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Background sun completely disappears after Ra absorbs it (no leftover eclipse ring)
    if (eclipseRingAlpha > 0.01 && cfg.slug !== 'pharaoh_pillar') {
      ctx.save();
      ctx.globalAlpha = eclipseRingAlpha;
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.fillStyle = '#260d1c';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#ff9c42';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 52 + Math.sin(time * 2.5) * 2, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255, 210, 120, 0.55)';
      ctx.stroke();
      ctx.restore();
    }

    // Celestial disc (shrinks down smoothly to 0 during Solar Absorption)
    if (bgSunScale > 0.02) {
      ctx.beginPath();
      ctx.arc(0, 0, 56 * bgSunScale, 0, Math.PI * 2);
      ctx.fillStyle = p.celestial;
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, 3.5 * bgSunScale);
      ctx.strokeStyle = p.ink;
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * KITSUNE MOONLIT SKY: Deep indigo starfield + glowing full moon with soft craters & wide halo.
   */
  private drawKitsuneMoonlitSky(ctx: CanvasRenderingContext2D, time: number): void {
    // 1. Delicate twinkling starfield across the upper sky
    ctx.save();
    for (let i = 0; i < 42; i++) {
      const sx = ((i * 193 + 37) % (VIRTUAL_WIDTH - 24)) + 12;
      const sy = ((i * 83 + 19) % 255) + 12;
      const twinkle = 0.45 + 0.55 * Math.sin(time * (1.8 + (i % 4) * 0.55) + i * 2.1);
      const r = i % 5 === 0 ? 1.7 + twinkle * 0.9 : 0.9 + twinkle * 0.7;
      ctx.fillStyle = i % 3 === 0 ? `rgba(210, 232, 255, ${0.4 + twinkle * 0.55})` : `rgba(255, 250, 240, ${0.35 + twinkle * 0.55})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Large luminous full moon in upper-left-center (matching reference composition)
    const moonX = 296;
    const moonY = 114;
    const moonR = 52;

    // Wide atmospheric lunar halo
    const outerGlow = ctx.createRadialGradient(moonX, moonY, moonR * 0.55, moonX, moonY, moonR * 3.8);
    outerGlow.addColorStop(0, 'rgba(225, 242, 255, 0.36)');
    outerGlow.addColorStop(0.32, 'rgba(175, 210, 248, 0.16)');
    outerGlow.addColorStop(0.68, 'rgba(120, 158, 212, 0.06)');
    outerGlow.addColorStop(1, 'rgba(70, 95, 145, 0)');
    ctx.fillStyle = outerGlow;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Inner bright corona
    const innerGlow = ctx.createRadialGradient(moonX, moonY, moonR * 0.88, moonX, moonY, moonR * 1.45);
    innerGlow.addColorStop(0, 'rgba(255, 255, 255, 0.7)');
    innerGlow.addColorStop(1, 'rgba(210, 235, 255, 0)');
    ctx.fillStyle = innerGlow;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Moon disc clipped for soft painted lunar mare craters
    ctx.save();
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.clip();

    const moonGrad = ctx.createRadialGradient(moonX - 12, moonY - 12, 6, moonX, moonY, moonR * 1.05);
    moonGrad.addColorStop(0, '#ffffff');
    moonGrad.addColorStop(0.7, '#eef6ff');
    moonGrad.addColorStop(1, '#d3e4f7');
    ctx.fillStyle = moonGrad;
    ctx.fillRect(moonX - moonR, moonY - moonR, moonR * 2, moonR * 2);

    // Subtle soft moon craters / mare patches
    ctx.fillStyle = 'rgba(168, 192, 220, 0.32)';
    const craters: Array<[number, number, number, number]> = [
      [-16, -14, 15, 11],
      [14, -18, 12, 9],
      [-22, 12, 13, 10],
      [8, 6, 16, 12],
      [22, 18, 10, 8],
      [-4, 26, 12, 7],
    ];
    for (const [ox, oy, rx, ry] of craters) {
      ctx.beginPath();
      ctx.ellipse(moonX + ox, moonY + oy, rx, ry, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();
  }

  private drawClouds(
    ctx: CanvasRenderingContext2D,
    cfg: BossConfig,
    scroll: number,
    pharaoh: PharaohRenderState | null,
    parallax: ParallaxRenderSnapshot
  ): void {
    if (cfg.slug === 'kitsune') {
      this.drawKitsuneMoonlitClouds(ctx, scroll);
      return;
    }
    const p = cfg.palette;
    const dusk = pharaoh ? pharaoh.skyDuskFactor : 0;
    const cloudLayer = parallax.layers.get('clouds');

    ctx.save();
    ctx.fillStyle =
      dusk > 0.01
        ? lerpHexColor('#fff8e8', '#d97b54', dusk * 0.72)
        : 'rgba(255, 248, 232, 0.85)';
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 3;

    if (cloudLayer) {
      const chunks = cloudLayer.getOrderedChunks();
      for (let i = 0; i < chunks.length; i++) {
        const ch = chunks[i];
        if (ch.variant < 0) continue;
        const x = cloudLayer.localToScreenX(ch.localX) + 50 + ch.hash * 95;
        if (x < -120 || x > VIRTUAL_WIDTH + 120) continue;
        const y = 74 + ch.variant * 42;
        const scale = 0.82 + (ch.variant % 2) * 0.24;

        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        ctx.beginPath();
        ctx.moveTo(-46, 12);
        ctx.arc(-26, 4, 20, Math.PI * 0.75, Math.PI * 1.85);
        ctx.arc(0, -8, 26, Math.PI * 1.05, Math.PI * 1.95);
        ctx.arc(28, 4, 19, Math.PI * 1.15, Math.PI * 0.2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  /**
   * KITSUNE MOONLIT CLOUDS: Wispy dark slate-blue night clouds catching soft lunar rimlight.
   */
  private drawKitsuneMoonlitClouds(ctx: CanvasRenderingContext2D, scroll: number): void {
    const cloudSpeed = scroll * 0.08;
    const span = 1280;
    const clouds: Array<{ baseX: number; y: number; scale: number; alpha: number }> = [
      { baseX: 115, y: 126, scale: 1.25, alpha: 0.62 },
      { baseX: 395, y: 148, scale: 1.05, alpha: 0.56 },
      { baseX: 605, y: 112, scale: 0.92, alpha: 0.52 },
      { baseX: 880, y: 168, scale: 1.15, alpha: 0.5 },
      { baseX: 1120, y: 196, scale: 1.3, alpha: 0.45 },
    ];

    ctx.save();
    for (const c of clouds) {
      const x = (((c.baseX - cloudSpeed) % span) + span) % span - 140;
      ctx.save();
      ctx.translate(x, c.y);
      ctx.scale(c.scale, c.scale);
      ctx.globalAlpha = c.alpha;

      // Soft dark slate cloud silhouette with long tapered tails
      ctx.fillStyle = '#3a4a68';
      ctx.beginPath();
      ctx.moveTo(-105, 16);
      ctx.quadraticCurveTo(-76, 6, -54, -4);
      ctx.bezierCurveTo(-40, -24, -10, -26, 8, -10);
      ctx.bezierCurveTo(24, -18, 48, -14, 62, 2);
      ctx.quadraticCurveTo(86, 6, 114, 16);
      ctx.quadraticCurveTo(45, 22, -105, 16);
      ctx.closePath();
      ctx.fill();

      // Subtle moonlit top highlight ridge
      ctx.strokeStyle = 'rgba(195, 222, 255, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-64, 4);
      ctx.bezierCurveTo(-40, -20, -10, -22, 8, -8);
      ctx.bezierCurveTo(24, -15, 46, -12, 60, 2);
      ctx.stroke();

      ctx.restore();
    }
    ctx.restore();
  }

  private drawParallaxLayers(
    ctx: CanvasRenderingContext2D,
    cfg: BossConfig,
    scroll: number,
    time: number,
    parallax: ParallaxRenderSnapshot
  ): void {
    if (cfg.slug === 'kitsune') {
      this.drawKitsuneForestParallax(ctx, scroll, time);
      return;
    }
    const p = cfg.palette;
    const baseY = VIRTUAL_HEIGHT - GROUND_HEIGHT;

    // 1. Far silhouette layer (0.22x speed — chunk-recycled)
    const farLayer = parallax.layers.get('far');
    ctx.save();
    ctx.fillStyle = p.farLayer;
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 3;

    if (farLayer) {
      const chunks = farLayer.getOrderedChunks();
      const span = farLayer.chunkWidth;
      ctx.beginPath();
      if (chunks.length > 0) {
        const firstX = farLayer.localToScreenX(chunks[0].localX);
        ctx.moveTo(firstX, baseY + 10);
        for (let i = 0; i < chunks.length; i++) {
          const x = farLayer.localToScreenX(chunks[i].localX);
          if (cfg.slug === 'pharaoh_pillar') {
            ctx.lineTo(x + 20, baseY - 24);
            ctx.lineTo(x + 110, baseY - 170);
            ctx.lineTo(x + 205, baseY - 22);
            ctx.lineTo(x + 255, baseY - 115);
            ctx.lineTo(x + span, baseY - 18);
          } else if (cfg.slug === 'thor') {
            ctx.lineTo(x + 20, baseY - 20);
            ctx.lineTo(x + 55, baseY - 140);
            ctx.lineTo(x + 165, baseY - 140);
            ctx.lineTo(x + 200, baseY - 28);
            ctx.lineTo(x + 245, baseY - 95);
            ctx.lineTo(x + 295, baseY - 95);
            ctx.lineTo(x + span, baseY - 20);
          } else {
            ctx.quadraticCurveTo(x + 80, baseY - 145, x + 160, baseY - 45);
            ctx.quadraticCurveTo(x + 240, baseY - 125, x + span, baseY - 35);
          }
        }
        const lastRight = farLayer.localToScreenX(chunks[chunks.length - 1].localX + span);
        ctx.lineTo(lastRight, baseY + 10);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 2. Mid rolling dunes / hills (0.48x speed — chunk-recycled)
    const midLayer = parallax.layers.get('mid');
    ctx.fillStyle = p.midLayer;
    if (midLayer) {
      const chunks = midLayer.getOrderedChunks();
      const span = midLayer.chunkWidth;
      ctx.beginPath();
      if (chunks.length > 0) {
        const firstX = midLayer.localToScreenX(chunks[0].localX);
        ctx.moveTo(firstX, baseY + 10);
        for (let i = 0; i < chunks.length; i++) {
          const x = midLayer.localToScreenX(chunks[i].localX);
          ctx.quadraticCurveTo(x + span * 0.5, baseY - 82, x + span, baseY - 18);
        }
        const lastRight = midLayer.localToScreenX(chunks[chunks.length - 1].localX + span);
        ctx.lineTo(lastRight, baseY + 10);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 3. Iconic mid-ground props (0.65x speed — piece-per-chunk recycling with organic empty chunks!)
    const propsLayer = parallax.layers.get('props');
    if (propsLayer) {
      const chunks = propsLayer.getOrderedChunks();
      for (let i = 0; i < chunks.length; i++) {
        const ch = chunks[i];
        if (ch.variant < 0) continue;
        const px = propsLayer.localToScreenX(ch.localX) + 45 + ch.hash * 90;
        if (px < -100 || px > VIRTUAL_WIDTH + 100) continue;
        this.drawMidProp(ctx, cfg, px, baseY - 14);
      }
    }

    ctx.restore();
  }

  /**
   * KITSUNE FOREST PARALLAX: Misty moonlit mountains, layered jagged dark pine forests,
   * and drifting sakura petals — faithfully evoking the reference scene.
   */
  private drawKitsuneForestParallax(
    ctx: CanvasRenderingContext2D,
    scroll: number,
    time: number
  ): void {
    const baseY = VIRTUAL_HEIGHT - GROUND_HEIGHT;

    ctx.save();

    // 1. Far misty mountain peaks (0.14x speed)
    const mtnSpan = 420;
    const mtnOffset = (scroll * 0.14) % mtnSpan;
    const mtnGrad = ctx.createLinearGradient(0, baseY - 210, 0, baseY + 10);
    mtnGrad.addColorStop(0, '#273854');
    mtnGrad.addColorStop(1, '#1a253b');
    ctx.fillStyle = mtnGrad;
    ctx.beginPath();
    ctx.moveTo(-mtnSpan, baseY + 12);
    for (let i = -1; i <= 4; i++) {
      const x = i * mtnSpan - mtnOffset;
      ctx.lineTo(x + 35, baseY - 72);
      ctx.lineTo(x + 95, baseY - 148);
      ctx.lineTo(x + 150, baseY - 96);
      ctx.lineTo(x + 225, baseY - 178);
      ctx.lineTo(x + 295, baseY - 104);
      ctx.lineTo(x + 355, baseY - 134);
      ctx.lineTo(x + mtnSpan, baseY - 68);
    }
    ctx.lineTo(VIRTUAL_WIDTH + mtnSpan, baseY + 12);
    ctx.closePath();
    ctx.fill();

    // Soft silver-blue valley mist separating mountains & pine forest
    const mistGrad = ctx.createLinearGradient(0, baseY - 135, 0, baseY - 10);
    mistGrad.addColorStop(0, 'rgba(130, 165, 210, 0)');
    mistGrad.addColorStop(0.55, 'rgba(130, 165, 210, 0.15)');
    mistGrad.addColorStop(1, 'rgba(42, 58, 86, 0.25)');
    ctx.fillStyle = mistGrad;
    ctx.fillRect(-16, baseY - 135, VIRTUAL_WIDTH + 32, 140);

    // 2. Mid distant jagged pine treeline (0.30x speed)
    this.drawPineForestLayer(ctx, scroll * 0.3, baseY - 18, 22, 46, 98, '#162136', 17);

    // 3. Closer dense dark pine forest silhouette (0.50x speed)
    this.drawPineForestLayer(ctx, scroll * 0.5, baseY + 8, 26, 56, 128, '#0c1322', 31);

    // 4. Gently drifting moonlit sakura petals across the scene
    ctx.save();
    for (let i = 0; i < 16; i++) {
      const speed = 28 + (i % 4) * 11;
      const px = (((i * 79 + 420 - time * speed) % (VIRTUAL_WIDTH + 80)) + (VIRTUAL_WIDTH + 80)) % (VIRTUAL_WIDTH + 80) - 40;
      const py = 95 + ((i * 53) % 290) + Math.sin(time * 1.9 + i * 1.3) * 18;
      const rot = time * (1.2 + (i % 3) * 0.5) + i;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 164, 216, 0.78)' : 'rgba(255, 212, 238, 0.68)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.2, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    ctx.restore();
  }

  private drawPineForestLayer(
    ctx: CanvasRenderingContext2D,
    scrollOffset: number,
    baseY: number,
    spacing: number,
    minH: number,
    maxH: number,
    color: string,
    seed: number
  ): void {
    const startIdx = Math.floor(scrollOffset / spacing) - 2;
    const count = Math.ceil(VIRTUAL_WIDTH / spacing) + 5;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-40, VIRTUAL_HEIGHT);
    for (let k = 0; k < count; k++) {
      const idx = startIdx + k;
      const hash = Math.abs(Math.sin(idx * 12.9898 + seed * 78.233) * 43758.5453) % 1;
      const hash2 = Math.abs(Math.sin(idx * 39.346 + seed * 11.135) * 24634.6345) % 1;
      const tx = idx * spacing - scrollOffset;
      const ridgeDip = Math.sin(idx * 0.22 + seed) * 28;
      const treeH = minH + hash * (maxH - minH) + ridgeDip;
      const halfW = 10 + hash2 * 10;
      const topY = baseY - Math.max(24, treeH);

      // 3-tier jagged evergreen conifer crown
      ctx.lineTo(tx - halfW, baseY + 6);
      ctx.lineTo(tx - halfW * 0.78, baseY - treeH * 0.34);
      ctx.lineTo(tx - halfW * 0.45, baseY - treeH * 0.32);
      ctx.lineTo(tx - halfW * 0.62, baseY - treeH * 0.64);
      ctx.lineTo(tx - halfW * 0.28, baseY - treeH * 0.62);
      ctx.lineTo(tx, topY);
      ctx.lineTo(tx + halfW * 0.28, baseY - treeH * 0.62);
      ctx.lineTo(tx + halfW * 0.62, baseY - treeH * 0.64);
      ctx.lineTo(tx + halfW * 0.45, baseY - treeH * 0.32);
      ctx.lineTo(tx + halfW * 0.78, baseY - treeH * 0.34);
      ctx.lineTo(tx + halfW, baseY + 6);
    }
    ctx.lineTo(VIRTUAL_WIDTH + 40, VIRTUAL_HEIGHT);
    ctx.closePath();
    ctx.fill();
  }

  private drawMidProp(ctx: CanvasRenderingContext2D, cfg: BossConfig, x: number, y: number): void {
    const p = cfg.palette;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = p.nearLayer;
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 2.5;

    if (cfg.slug === 'pharaoh_pillar') {
      // Mini ruined obelisk & silhouette palm
      ctx.beginPath();
      ctx.moveTo(-10, 14);
      ctx.lineTo(-6, -54);
      ctx.lineTo(0, -68);
      ctx.lineTo(6, -54);
      ctx.lineTo(10, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Palm silhouette beside it
      ctx.beginPath();
      ctx.moveTo(42, 14);
      ctx.quadraticCurveTo(48, -22, 58, -42);
      ctx.lineWidth = 6;
      ctx.strokeStyle = p.nearLayer;
      ctx.stroke();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = p.ink;
      for (let f = -2; f <= 2; f++) {
        ctx.beginPath();
        ctx.moveTo(58, -42);
        ctx.quadraticCurveTo(58 + f * 15, -56 + Math.abs(f) * 4, 58 + f * 24, -36 + Math.abs(f) * 6);
        ctx.stroke();
      }
    } else if (cfg.slug === 'thor') {
      ctx.beginPath();
      ctx.roundRect(-7, -52, 14, 66, 6);
      ctx.roundRect(-22, -36, 15, 10, 4);
      ctx.roundRect(-22, -48, 9, 20, 4);
      ctx.roundRect(7, -30, 15, 10, 4);
      ctx.roundRect(13, -44, 9, 22, 4);
      ctx.fill();
      ctx.stroke();
    } else {
      // Stylized vintage silhouettes (arches / lamp posts / spires)
      ctx.beginPath();
      ctx.roundRect(-8, -44, 16, 58, 4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -48, 9, 0, Math.PI * 2);
      ctx.fillStyle = p.bossTrim;
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawForegroundGround(
    ctx: CanvasRenderingContext2D,
    cfg: BossConfig,
    scroll: number,
    pharaoh: PharaohRenderState | null = null
  ): void {
    if (cfg.slug === 'pharaoh_pillar' && this.pharaohBgImage) {
      this.drawPharaohTempleGround(ctx, cfg.palette.ink, scroll, pharaoh);
      return;
    }
    if (cfg.slug === 'kitsune') {
      this.drawKitsuneRockyCliffGround(ctx, cfg.palette.ink, scroll);
      return;
    }
    if (cfg.slug === 'thor') {
      this.drawThorSnowyCliffGround(ctx, cfg.palette.ink, scroll);
      return;
    }

    const p = cfg.palette;
    const y = VIRTUAL_HEIGHT - GROUND_HEIGHT;

    ctx.save();
    const gGrad = ctx.createLinearGradient(0, y, 0, VIRTUAL_HEIGHT);
    gGrad.addColorStop(0, p.groundTop);
    gGrad.addColorStop(1, p.groundBottom);
    ctx.fillStyle = gGrad;
    ctx.fillRect(-16, y, VIRTUAL_WIDTH + 32, GROUND_HEIGHT + 20);

    // Repeating cartoon ground chevrons / stripes for crisp speed sensation
    const tileW = 64;
    const offset = scroll % tileW;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    for (let i = -1; i < VIRTUAL_WIDTH / tileW + 2; i++) {
      const tx = i * tileW - offset;
      ctx.beginPath();
      ctx.moveTo(tx, y + 6);
      ctx.lineTo(tx + 28, y + 6);
      ctx.lineTo(tx + 12, VIRTUAL_HEIGHT);
      ctx.lineTo(tx - 16, VIRTUAL_HEIGHT);
      ctx.closePath();
      ctx.fill();
    }

    // Thick cartoon top border
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-16, y);
    ctx.lineTo(VIRTUAL_WIDTH + 16, y);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * RA FOREGROUND: Scrolling weathered Egyptian temple sandstone flagstones & windblown sand drifts.
   */
  private drawPharaohTempleGround(
    ctx: CanvasRenderingContext2D,
    ink: string,
    scroll: number,
    pharaoh: PharaohRenderState | null
  ): void {
    const y = VIRTUAL_HEIGHT - GROUND_HEIGHT;
    const dusk = pharaoh ? pharaoh.skyDuskFactor : 0;
    const tileW = 96;
    const offset = posMod(scroll, tileW);

    const topCol = dusk > 0.01 ? lerpHexColor('#d7a361', '#a15a3b', dusk * 0.7) : '#d7a361';
    const midCol = dusk > 0.01 ? lerpHexColor('#b87f44', '#7a3f2a', dusk * 0.7) : '#b87f44';
    const botCol = dusk > 0.01 ? lerpHexColor('#7a4b24', '#4a2119', dusk * 0.7) : '#7a4b24';
    const sandCol = dusk > 0.01 ? lerpHexColor('#efc67f', '#cc7a4c', dusk * 0.65) : '#efc67f';

    ctx.save();
    // Base sandstone floor gradient
    const gGrad = ctx.createLinearGradient(0, y, 0, VIRTUAL_HEIGHT);
    gGrad.addColorStop(0, topCol);
    gGrad.addColorStop(0.55, midCol);
    gGrad.addColorStop(1, botCol);
    ctx.fillStyle = gGrad;
    ctx.fillRect(-16, y, VIRTUAL_WIDTH + 32, GROUND_HEIGHT + 20);

    // Carved temple cornice trim strip along the top edge
    ctx.fillStyle = dusk > 0.01 ? lerpHexColor('#e8be76', '#b86e44', dusk * 0.65) : '#e8be76';
    ctx.fillRect(-16, y + 2, VIRTUAL_WIDTH + 32, 9);

    // Scrolling sandstone flagstone seams & subtle weathered cracks
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    for (let i = -1; i < VIRTUAL_WIDTH / tileW + 2; i++) {
      const tx = i * tileW - offset;
      // Top cornice joint
      ctx.beginPath();
      ctx.moveTo(tx, y + 2);
      ctx.lineTo(tx, y + 11);
      ctx.stroke();

      // Main perspective-angled flagstone seam
      ctx.beginPath();
      ctx.moveTo(tx + 24, y + 11);
      ctx.lineTo(tx + 10, VIRTUAL_HEIGHT + 4);
      ctx.stroke();

      // Secondary offset stone block seam
      ctx.beginPath();
      ctx.moveTo(tx + 68, y + 26);
      ctx.lineTo(tx + 60, VIRTUAL_HEIGHT + 4);
      ctx.stroke();

      // Sunlit bevel highlight on each flagstone edge
      ctx.strokeStyle = 'rgba(255, 240, 198, 0.32)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(tx + 27, y + 13);
      ctx.lineTo(tx + 92, y + 13);
      ctx.stroke();

      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.4;
    }

    // Horizontal course mortar line
    ctx.beginPath();
    ctx.moveTo(-16, y + 11);
    ctx.lineTo(VIRTUAL_WIDTH + 16, y + 11);
    ctx.moveTo(-16, y + 26);
    ctx.lineTo(VIRTUAL_WIDTH + 16, y + 26);
    ctx.stroke();

    // Soft windblown golden sand drifts hugging the bottom of the temple floor
    const sandSpan = 240;
    const sandOff = posMod(scroll, sandSpan);
    ctx.fillStyle = sandCol;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(-sandSpan, VIRTUAL_HEIGHT + 12);
    for (let i = -1; i <= 5; i++) {
      const sx = i * sandSpan - sandOff;
      ctx.quadraticCurveTo(sx + 60, VIRTUAL_HEIGHT - 16, sx + 120, VIRTUAL_HEIGHT - 6);
      ctx.quadraticCurveTo(sx + 180, VIRTUAL_HEIGHT - 20, sx + sandSpan, VIRTUAL_HEIGHT - 7);
    }
    ctx.lineTo(VIRTUAL_WIDTH + sandSpan, VIRTUAL_HEIGHT + 12);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    // Thick cartoon top floor ink border
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-16, y);
    ctx.lineTo(VIRTUAL_WIDTH + 16, y);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * KITSUNE FOREGROUND: Jagged moonlit slate-grey rocky cliff ledge scrolling along the bottom.
   * Tapers cleanly into the left edge of Kitsune's carved stone shrine pedestal (x >= 578).
   */
  private drawKitsuneRockyCliffGround(
    ctx: CanvasRenderingContext2D,
    ink: string,
    scroll: number
  ): void {
    const baseY = VIRTUAL_HEIGHT - GROUND_HEIGHT;
    const span = 180;
    const offset = scroll % span;
    const cliffRightEdge = 592;

    ctx.save();
    // Clip scrolling rocky cliff cleanly so it never covers Kitsune's carved stone pedestal on the right
    ctx.beginPath();
    ctx.rect(-16, baseY - 46, cliffRightEdge + 16, GROUND_HEIGHT + 66);
    ctx.clip();

    // Back dark craggy ridge
    ctx.fillStyle = '#2a3447';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-span, VIRTUAL_HEIGHT + 12);
    for (let i = -1; i <= 5; i++) {
      const x = i * span - offset;
      ctx.lineTo(x, baseY - 12);
      ctx.lineTo(x + 28, baseY - 24);
      ctx.lineTo(x + 62, baseY - 10);
      ctx.lineTo(x + 98, baseY - 18);
      ctx.lineTo(x + 138, baseY - 4);
      ctx.lineTo(x + span, baseY - 12);
    }
    ctx.lineTo(cliffRightEdge + 20, VIRTUAL_HEIGHT + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Main moonlit slate cliff shelf
    const rockGrad = ctx.createLinearGradient(0, baseY - 8, 0, VIRTUAL_HEIGHT);
    rockGrad.addColorStop(0, '#4a576d');
    rockGrad.addColorStop(0.45, '#2b3445');
    rockGrad.addColorStop(1, '#121722');
    ctx.fillStyle = rockGrad;
    ctx.beginPath();
    ctx.moveTo(-span, VIRTUAL_HEIGHT + 12);
    for (let i = -1; i <= 5; i++) {
      const x = i * span - offset;
      ctx.lineTo(x, baseY + 2);
      ctx.lineTo(x + 36, baseY - 6);
      ctx.lineTo(x + 78, baseY + 4);
      ctx.lineTo(x + 116, baseY - 4);
      ctx.lineTo(x + 152, baseY + 6);
      ctx.lineTo(x + span, baseY + 2);
    }
    ctx.lineTo(cliffRightEdge + 20, VIRTUAL_HEIGHT + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crisp cartoon rock strata cracks & moonlit highlights
    ctx.strokeStyle = 'rgba(175, 200, 232, 0.35)';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 5; i++) {
      const x = i * span - offset;
      ctx.beginPath();
      ctx.moveTo(x + 6, baseY + 4);
      ctx.lineTo(x + 36, baseY - 3);
      ctx.lineTo(x + 70, baseY + 4);
      ctx.stroke();
    }

    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.5;
    for (let i = -1; i <= 5; i++) {
      const x = i * span - offset;
      ctx.beginPath();
      ctx.moveTo(x + 18, baseY + 14);
      ctx.lineTo(x + 56, baseY + 18);
      ctx.lineTo(x + 84, baseY + 32);
      ctx.moveTo(x + 108, baseY + 12);
      ctx.lineTo(x + 142, baseY + 24);
      ctx.lineTo(x + 162, baseY + 18);
      ctx.stroke();
    }

    // Subtle dark rocky slope descending smoothly toward pedestal edge
    const edgeGrad = ctx.createLinearGradient(cliffRightEdge - 55, 0, cliffRightEdge, 0);
    edgeGrad.addColorStop(0, 'rgba(14, 19, 30, 0)');
    edgeGrad.addColorStop(1, 'rgba(14, 19, 30, 0.7)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(cliffRightEdge - 55, baseY - 30, 56, GROUND_HEIGHT + 40);

    ctx.restore();
  }

  private drawPillar(
    ctx: CanvasRenderingContext2D,
    pillar: PillarObstacle,
    cfg: BossConfig,
    time: number
  ): void {
    if (cfg.slug === 'kitsune') {
      this.drawKitsuneToriiPillar(ctx, pillar, cfg, time);
      return;
    }
    if (cfg.slug === 'thor') {
      this.drawThorRunestonePillar(ctx, pillar, cfg, time);
      return;
    }
    if (cfg.slug === 'poseidon') {
      this.drawPoseidonMarblePillar(ctx, pillar, cfg, time);
      return;
    }

    const p = cfg.palette;
    const x = pillar.x;
    const w = pillar.width;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (let i = 0; i < pillar.segments.length; i++) {
      const seg = pillar.segments[i];

      // Destroyed ground base leaves a crumbled stepped masonry rubble pile on the floor!
      if (seg.destroyed) {
        if (seg.isGroundBase) {
          this.drawObeliskDestroyedBaseRubble(ctx, x, seg.y + seg.height, w, p);
        }
        continue;
      }

      const isDestructible = seg.destructible;
      const hpRatio = isDestructible ? Math.max(0, seg.hp / Math.max(1, seg.maxHp)) : 1;
      const damageStage = !isDestructible ? 0 : hpRatio < 0.38 ? 2 : hpRatio < 0.72 ? 1 : 0;
      const hitWhite = seg.hitFlash > 0;

      // Subtle rattle when heavily cracked and about to shatter
      const jitterX = damageStage === 2 ? Math.sin(time * 55 + seg.rubbleSeed) * 1.4 : 0;
      const bx = x + jitterX;
      const by = seg.y;
      const bh = seg.height;

      // Theme-matched 1930s cartoon 3D sandstone/stone colors (bright sunlit front + shaded 3D right facet)
      const frontColor = hitWhite
        ? '#ffffff'
        : isDestructible
          ? p.destructibleColor
          : p.pillarMain;
      const sideColor = hitWhite
        ? '#f0f0f0'
        : isDestructible
          ? lerpHexColor(p.destructibleColor, p.pillarAccent, 0.58)
          : p.pillarAccent;
      const highlightColor = hitWhite
        ? '#ffffff'
        : isDestructible
          ? '#fff4c4'
          : 'rgba(255, 244, 205, 0.38)';
      const glyphColor = hitWhite
        ? '#ffffff'
        : isDestructible
          ? p.bossWeakPoint
          : lerpHexColor(p.pillarAccent, p.ink, 0.42);
      const glyphGlow = isDestructible && !hitWhite ? 0.65 + 0.35 * Math.sin(time * 8 + i) : 0;

      const frontW = Math.round(w * 0.78);
      const sideW = w - frontW;
      const blockPowerUp: PowerUpType | null = isDestructible ? (seg.powerUp ?? null) : null;

      if (seg.blockKind === 'pyramidion_up' || seg.blockKind === 'pyramidion_down') {
        this.drawObeliskPyramidion(
          ctx,
          bx,
          by,
          w,
          bh,
          frontW,
          seg.blockKind === 'pyramidion_up',
          frontColor,
          sideColor,
          highlightColor,
          p.bossTrim,
          p.ink,
          isDestructible,
          damageStage,
          hitWhite,
          glyphGlow,
          blockPowerUp,
          time
        );
      } else if (seg.blockKind === 'cat_base' || seg.blockKind === 'ceiling_base') {
        this.drawObeliskMasonryBase(
          ctx,
          bx,
          by,
          w,
          bh,
          frontW,
          sideW,
          seg.blockKind === 'cat_base',
          frontColor,
          sideColor,
          highlightColor,
          glyphColor,
          p.ink,
          isDestructible,
          damageStage,
          hitWhite,
          glyphGlow,
          blockPowerUp,
          time
        );
      } else {
        this.drawObeliskMiddleBlock(
          ctx,
          bx,
          by,
          w,
          bh,
          frontW,
          sideW,
          seg.blockKind,
          frontColor,
          sideColor,
          highlightColor,
          glyphColor,
          p.ink,
          isDestructible,
          damageStage,
          hitWhite,
          glyphGlow,
          blockPowerUp,
          time
        );
      }
    }

    ctx.restore();
  }

  /**
   * Boss #2 (Kitsune): Cursed Japanese Shrine Gate (Torii) modular pillar in 1930s cartoon ink style.
   * Features curved dark-tiled pagoda roof eaves with golden finials, vermilion lacquered timber columns,
   * twisted shimenawa rope with swaying white shide & torn crimson banners/ofuda talismans, mossy stone base,
   * and 3-stage splintering wood destruction.
   */
  private drawKitsuneToriiPillar(
    ctx: CanvasRenderingContext2D,
    pillar: PillarObstacle,
    cfg: BossConfig,
    time: number
  ): void {
    const ink = cfg.palette.ink;
    const x = pillar.x;
    const w = pillar.width;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (let i = 0; i < pillar.segments.length; i++) {
      const seg = pillar.segments[i];

      if (seg.destroyed) {
        if (seg.isGroundBase) {
          this.drawToriiDestroyedBaseRubble(ctx, x, seg.y + seg.height, w, ink);
        }
        continue;
      }

      const isDestructible = seg.destructible;
      const hpRatio = isDestructible ? Math.max(0, seg.hp / Math.max(1, seg.maxHp)) : 1;
      const damageStage = !isDestructible ? 0 : hpRatio < 0.38 ? 2 : hpRatio < 0.72 ? 1 : 0;
      const hitWhite = seg.hitFlash > 0;
      const jitterX = damageStage === 2 ? Math.sin(time * 55 + seg.rubbleSeed) * 1.5 : 0;
      const bx = x + jitterX;
      const by = seg.y;
      const bh = seg.height;
      const frontW = Math.round(w * 0.76);
      const sideW = w - frontW;
      const glyphGlow = isDestructible && !hitWhite ? 0.65 + 0.35 * Math.sin(time * 8 + i) : 0;
      const blockPowerUp: PowerUpType | null = isDestructible ? (seg.powerUp ?? null) : null;

      if (seg.blockKind === 'ceiling_base') {
        this.drawToriiPagodaRoofCap(ctx, bx, by, w, bh, frontW, sideW, false, ink, isDestructible, damageStage, hitWhite, glyphGlow, blockPowerUp, time);
      } else if (seg.blockKind === 'pyramidion_up') {
        this.drawToriiPagodaRoofCap(ctx, bx, by, w, bh, frontW, sideW, true, ink, isDestructible, damageStage, hitWhite, glyphGlow, blockPowerUp, time);
      } else if (seg.blockKind === 'pyramidion_down') {
        this.drawToriiLintelWithTalismans(ctx, bx, by, w, bh, frontW, sideW, ink, isDestructible, damageStage, hitWhite, glyphGlow, blockPowerUp, time, seg.rubbleSeed);
      } else if (seg.blockKind === 'cat_base') {
        this.drawToriiMossyStoneBase(ctx, bx, by, w, bh, frontW, sideW, ink, isDestructible, damageStage, hitWhite, glyphGlow, blockPowerUp, time);
      } else {
        this.drawToriiTimberSegment(ctx, bx, by, w, bh, frontW, sideW, ink, isDestructible, damageStage, hitWhite, glyphGlow, blockPowerUp, time, seg.rubbleSeed);
      }
    }

    ctx.restore();
  }

  private drawToriiTimberSegment(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    frontW: number,
    sideW: number,
    ink: string,
    isDestructible: boolean,
    damageStage: number,
    hitWhite: boolean,
    glyphGlow: number,
    powerUp: PowerUpType | null,
    time: number,
    seed: number
  ): void {
    const frontColor = hitWhite ? '#ffffff' : isDestructible ? '#f5f1e8' : '#a32f24';
    const sideColor = hitWhite ? '#efefef' : isDestructible ? '#cbc4b8' : '#5e1711';
    const highlightColor = hitWhite ? '#ffffff' : isDestructible ? '#ffffff' : '#d65a45';

    // Main sunlit vermilion timber face
    ctx.fillStyle = frontColor;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.rect(x, y, frontW, h);
    ctx.fill();
    ctx.stroke();

    // Shaded 3D right facet
    ctx.fillStyle = sideColor;
    ctx.beginPath();
    ctx.rect(x + frontW, y, sideW, h);
    ctx.fill();
    ctx.stroke();

    if (!hitWhite) {
      // Sunlit left bevel highlight
      ctx.fillStyle = highlightColor;
      ctx.globalAlpha = 0.45;
      ctx.fillRect(x + 3, y + 3, 5, Math.max(2, h - 6));
      ctx.globalAlpha = 1;

      // Vertical hand-inked wood grain streaks
      ctx.strokeStyle = 'rgba(22, 8, 6, 0.36)';
      ctx.lineWidth = 1.6;
      const g1 = x + frontW * (0.28 + ((seed * 7) % 10) * 0.015);
      const g2 = x + frontW * (0.68 - ((seed * 11) % 10) * 0.012);
      ctx.beginPath();
      ctx.moveTo(g1, y + 5);
      ctx.lineTo(g1 - 1.5, y + h - 5);
      ctx.moveTo(g2, y + 8);
      ctx.lineTo(g2 + 1, y + h - 7);
      ctx.stroke();

      // Top & bottom dark iron/timber joint bands
      ctx.fillStyle = '#302b30';
      ctx.fillRect(x + 1.5, y + 1.5, w - 3, 4);
      if (h > 42) {
        ctx.fillRect(x + 1.5, y + h - 5.5, w - 3, 4);
      }

      // Center emblem: Power-Up emblem, glowing shootable Ofuda seal, or subtle iron brace
      const cx = x + frontW * 0.5;
      const cy = y + h * 0.5;
      if (isDestructible && powerUp && h >= 16) {
        const scale = Math.max(0.72, Math.min(1.08, Math.min(frontW / 48, h / 54)));
        this.drawPowerUpBlockEmblem(ctx, cx, cy, powerUp, ink, time, glyphGlow, scale);
      } else if (isDestructible && h >= 26) {
        this.drawToriiOfudaSeal(ctx, cx, cy, Math.min(1, h / 58), ink, glyphGlow);
      } else if (h >= 38) {
        // Weathered rope wrap around solid timber
        ctx.strokeStyle = '#c4a464';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(x + 2, cy - 3);
        ctx.quadraticCurveTo(x + frontW * 0.5, cy + 3, x + w - 2, cy - 2);
        ctx.stroke();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }

    if (damageStage > 0 && !hitWhite) {
      this.drawObeliskDamageOverlay(ctx, x, y, w, h, damageStage, ink, isDestructible);
    }
  }

  private drawToriiPagodaRoofCap(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    frontW: number,
    sideW: number,
    roofOnTop: boolean,
    ink: string,
    isDestructible: boolean,
    damageStage: number,
    hitWhite: boolean,
    glyphGlow: number,
    powerUp: PowerUpType | null,
    time: number
  ): void {
    const roofH = Math.max(20, Math.min(34, Math.round(h * 0.48)));
    const shaftH = Math.max(10, h - roofH);
    const shaftY = roofOnTop ? y + roofH : y + roofH;

    // 1. Vermilion (or white breakable) timber shaft & lintel below the curved roof
    this.drawToriiTimberSegment(
      ctx,
      x,
      shaftY,
      w,
      shaftH,
      frontW,
      sideW,
      ink,
      isDestructible,
      damageStage,
      hitWhite,
      glyphGlow,
      null,
      time,
      19.3
    );

    // 2. Under-eave crossbeam (kasagi) jutting slightly past pillar
    const eaveOverhang = 13;
    const beamY = y + roofH - 8;
    ctx.fillStyle = hitWhite ? '#ffffff' : isDestructible ? '#e6e0d5' : '#8c241b';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(x - eaveOverhang + 3, beamY, w + (eaveOverhang - 3) * 2, 10, 2);
    ctx.fill();
    ctx.stroke();

    // 3. Curved Dark Charcoal-Slate Pagoda Tile Roof with upturned eaves!
    const roofTopY = y + 2;
    const roofBotY = y + roofH - 4;
    const leftTipX = x - eaveOverhang - 4;
    const rightTipX = x + w + eaveOverhang + 4;

    ctx.fillStyle = hitWhite ? '#ffffff' : '#323742';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 4, roofTopY);
    ctx.lineTo(x + w + 4, roofTopY);
    ctx.quadraticCurveTo(x + w + 8, roofBotY - 5, rightTipX, roofBotY - 8);
    ctx.quadraticCurveTo(x + w + 8, roofBotY + 3, x + w + 6, roofBotY + 2);
    ctx.lineTo(x - 6, roofBotY + 2);
    ctx.quadraticCurveTo(x - 8, roofBotY + 3, leftTipX, roofBotY - 8);
    ctx.quadraticCurveTo(x - 8, roofBotY - 5, x - 4, roofTopY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!hitWhite) {
      // Shaded lower tile band
      ctx.fillStyle = '#20242d';
      ctx.fillRect(x - 5, roofBotY - 5, w + 10, 6);

      // Ribbed ceramic roof tile ridges
      ctx.strokeStyle = '#525969';
      ctx.lineWidth = 1.6;
      const tileCount = 6;
      for (let t = 1; t < tileCount; t++) {
        const tx = x - 2 + ((w + 4) * t) / tileCount;
        ctx.beginPath();
        ctx.moveTo(tx, roofTopY + 2);
        ctx.lineTo(tx + (t < tileCount / 2 ? -2.5 : 2.5), roofBotY);
        ctx.stroke();
      }

      // Golden Shachihoko / Ridge Corner Finials (#f2c952)
      ctx.fillStyle = '#f2c952';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      for (const fx of [x - 4, x + w + 4]) {
        ctx.beginPath();
        ctx.moveTo(fx, roofTopY + 1);
        ctx.quadraticCurveTo(fx + (fx < x + w * 0.5 ? -6 : 6), roofTopY - 10, fx + (fx < x + w * 0.5 ? 2 : -2), roofTopY - 8);
        ctx.quadraticCurveTo(fx + (fx < x + w * 0.5 ? 4 : -4), roofTopY - 2, fx, roofTopY + 1);
        ctx.fill();
        ctx.stroke();
      }

      // Gold-framed wooden shrine plaque — OR bright Power-Up emblem cleanly layered on top!
      if (isDestructible && powerUp) {
        const cx = x + frontW * 0.5;
        const cy = shaftY + shaftH * 0.52;
        const scale = Math.max(0.75, Math.min(1.05, shaftH / 46));
        this.drawPowerUpBlockEmblem(ctx, cx, cy, powerUp, ink, time, glyphGlow, scale);
      } else if (shaftH >= 20) {
        const pw = 18;
        const ph = Math.min(24, shaftH + 4);
        const px = x + frontW * 0.5 - pw * 0.5;
        const py = beamY + 2;
        ctx.fillStyle = '#d9aa42';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.2;
        ctx.fillRect(px, py, pw, ph);
        ctx.strokeRect(px, py, pw, ph);
        ctx.fillStyle = '#2c211b';
        ctx.fillRect(px + 3, py + 3, pw - 6, ph - 6);

        // Stylized gold kanji strokes
        ctx.strokeStyle = '#ffe585';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px + 5.5, py + 7);
        ctx.lineTo(px + pw - 5.5, py + 7);
        ctx.moveTo(px + pw * 0.5, py + 5);
        ctx.lineTo(px + pw * 0.5, py + ph - 5.5);
        ctx.moveTo(px + 6, py + ph * 0.62);
        ctx.lineTo(px + pw - 6, py + ph * 0.62);
        ctx.stroke();
      }
    }
  }

  private drawToriiLintelWithTalismans(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    frontW: number,
    sideW: number,
    ink: string,
    isDestructible: boolean,
    damageStage: number,
    hitWhite: boolean,
    glyphGlow: number,
    powerUp: PowerUpType | null,
    time: number,
    seed: number
  ): void {
    // 1. Upper vermilion (or white breakable) timber segment
    this.drawToriiTimberSegment(
      ctx,
      x,
      y,
      w,
      h,
      frontW,
      sideW,
      ink,
      isDestructible,
      damageStage,
      hitWhite,
      glyphGlow,
      null,
      time,
      seed
    );

    // 2. Jutting lower Torii crossbeam (nuki) right at the top edge of the fly-through gap
    const beamH = Math.min(14, Math.max(9, h * 0.24));
    const beamY = y + h - beamH;
    const overhang = 11;
    ctx.fillStyle = hitWhite ? '#ffffff' : isDestructible ? '#e6e0d5' : '#8f251b';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(x - overhang, beamY, w + overhang * 2, beamH, 2);
    ctx.fill();
    ctx.stroke();

    if (hitWhite) return;

    // 2.5. Draw Power-Up emblem prominently above the crossbeam so nothing covers it!
    if (isDestructible && powerUp) {
      const cx = x + frontW * 0.5;
      const cy = y + Math.max(16, (h - beamH) * 0.5);
      const scale = Math.max(0.75, Math.min(1.05, (h - beamH) / 48));
      this.drawPowerUpBlockEmblem(ctx, cx, cy, powerUp, ink, time, glyphGlow, scale);
    }

    // 3. Twisted Shimenawa sacred hemp rope sagging gently across the lintel
    const ropeY = beamY + beamH * 0.65;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(x - overhang + 2, ropeY - 2);
    ctx.quadraticCurveTo(x + w * 0.5, ropeY + 9, x + w + overhang - 2, ropeY - 2);
    ctx.stroke();

    ctx.strokeStyle = '#d4b472';
    ctx.lineWidth = 4.2;
    ctx.stroke();

    // 4. Gently swaying torn crimson banners, white zig-zag shide & yellow paper ofuda talisman hanging into the top of the gap!
    const sway = Math.sin(time * 4.5 + seed) * 3.5;

    // Left torn crimson shrine banner
    ctx.save();
    ctx.translate(x - 2, ropeY + 2);
    ctx.rotate(sway * 0.03);
    ctx.fillStyle = '#7d2f28';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(7, 0);
    ctx.lineTo(6, 18);
    ctx.lineTo(1, 14);
    ctx.lineTo(-4, 20);
    ctx.lineTo(-7, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Faded golden ink symbol on banner
    ctx.strokeStyle = '#e5cfa0';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-3, 5);
    ctx.lineTo(3, 5);
    ctx.moveTo(0, 5);
    ctx.lineTo(-1, 12);
    ctx.stroke();
    ctx.restore();

    // Center hanging yellow-cream Ofuda talisman scroll
    ctx.save();
    ctx.translate(x + w * 0.5, ropeY + 6);
    ctx.rotate(-sway * 0.035);
    ctx.fillStyle = isDestructible ? '#fff0b8' : '#e8d8a8';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.fillRect(-5.5, 0, 11, 19);
    ctx.strokeRect(-5.5, 0, 11, 19);
    ctx.strokeStyle = isDestructible ? '#c92a7b' : '#2a1d17';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.lineTo(0, 15);
    ctx.moveTo(-3, 6);
    ctx.lineTo(3, 6);
    ctx.moveTo(-2.5, 11);
    ctx.lineTo(2.5, 11);
    ctx.stroke();
    ctx.restore();

    // Right white zig-zag paper Shide lightning streamer
    ctx.save();
    ctx.translate(x + w + 2, ropeY + 2);
    ctx.rotate(sway * 0.04);
    ctx.fillStyle = '#f7f2e4';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-3, 0);
    ctx.lineTo(3, 0);
    ctx.lineTo(1, 6);
    ctx.lineTo(5, 7);
    ctx.lineTo(0, 14);
    ctx.lineTo(4, 15);
    ctx.lineTo(-2, 21);
    ctx.lineTo(-5, 14);
    ctx.lineTo(-1, 13);
    ctx.lineTo(-4, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawToriiMossyStoneBase(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    frontW: number,
    sideW: number,
    ink: string,
    isDestructible: boolean,
    damageStage: number,
    hitWhite: boolean,
    glyphGlow: number,
    powerUp: PowerUpType | null,
    time: number
  ): void {
    const baseH = Math.max(24, Math.min(38, Math.round(h * 0.44)));
    const shaftH = Math.max(10, h - baseH);

    // 1. Upper vermilion timber shaft rising out of the stone collar
    this.drawToriiTimberSegment(
      ctx,
      x,
      y,
      w,
      shaftH,
      frontW,
      sideW,
      ink,
      isDestructible,
      damageStage,
      hitWhite,
      glyphGlow,
      powerUp,
      time,
      41.7
    );

    const collarY = y + shaftH;
    const collarH = Math.round(baseH * 0.34);
    const stoneY = collarY + collarH;
    const stoneH = baseH - collarH;

    // 2. Dark charcoal iron/stone base collar (nemaki)
    ctx.fillStyle = hitWhite ? '#ffffff' : '#353940';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(x - 4, collarY, w + 8, collarH, 2);
    ctx.fill();
    ctx.stroke();

    // 3. Stepped weathered grey shrine stone pedestal
    ctx.fillStyle = hitWhite ? '#ffffff' : '#7b807a';
    ctx.beginPath();
    ctx.moveTo(x - 8, stoneY);
    ctx.lineTo(x + w + 8, stoneY);
    ctx.lineTo(x + w + 14, stoneY + stoneH);
    ctx.lineTo(x - 14, stoneY + stoneH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!hitWhite) {
      // Shaded right stone facet
      ctx.fillStyle = '#535852';
      ctx.beginPath();
      ctx.moveTo(x + frontW + 2, stoneY + 1.5);
      ctx.lineTo(x + w + 7, stoneY + 1.5);
      ctx.lineTo(x + w + 12.5, stoneY + stoneH - 1.5);
      ctx.lineTo(x + frontW + 4, stoneY + stoneH - 1.5);
      ctx.closePath();
      ctx.fill();

      // Vibrant 1930s green moss patches creeping across the stone pedestal!
      ctx.fillStyle = '#5f8048';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(x - 3, stoneY + stoneH - 5, 8, 4.5, -0.15, 0, Math.PI * 2);
      ctx.ellipse(x + w * 0.45, stoneY + 4, 10, 3.8, 0.1, 0, Math.PI * 2);
      ctx.ellipse(x + w + 4, stoneY + stoneH - 4, 7, 4, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Lighter moss highlight dots
      ctx.fillStyle = '#84ad64';
      ctx.beginPath();
      ctx.arc(x - 4, stoneY + stoneH - 6, 2.3, 0, Math.PI * 2);
      ctx.arc(x + w * 0.42, stoneY + 3.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawToriiOfudaSeal(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    scale: number,
    ink: string,
    glow: number
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Pulsing cursed spirit aura ("SHOOT ME!")
    ctx.fillStyle = `rgba(255, 110, 214, ${0.22 + glow * 0.25})`;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();

    // Glowing yellow-cream paper talisman tag nailed onto the destructible wood
    ctx.rotate(-0.08);
    ctx.fillStyle = '#fff3c4';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.fillRect(-9, -15, 18, 30);
    ctx.strokeRect(-9, -15, 18, 30);

    // Magenta-red sacred seal runes
    ctx.strokeStyle = '#d92b7a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-4, -9);
    ctx.lineTo(4, -9);
    ctx.moveTo(0, -11);
    ctx.lineTo(0, 10);
    ctx.moveTo(-5, -1);
    ctx.lineTo(5, -1);
    ctx.moveTo(-4, 6);
    ctx.lineTo(4, 6);
    ctx.stroke();

    ctx.restore();
  }

  private drawToriiDestroyedBaseRubble(
    ctx: CanvasRenderingContext2D,
    x: number,
    floorY: number,
    w: number,
    ink: string
  ): void {
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.6;

    // Shattered mossy stone base slab
    ctx.fillStyle = '#6b706a';
    ctx.beginPath();
    ctx.moveTo(x - 14, floorY);
    ctx.lineTo(x - 8, floorY - 12);
    ctx.lineTo(x + w * 0.35, floorY - 8);
    ctx.lineTo(x + w * 0.65, floorY - 14);
    ctx.lineTo(x + w + 12, floorY - 9);
    ctx.lineTo(x + w + 15, floorY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Splintered vermilion timber stump chunks
    ctx.fillStyle = '#a32f24';
    ctx.beginPath();
    ctx.moveTo(x + 6, floorY - 10);
    ctx.lineTo(x + 14, floorY - 21);
    ctx.lineTo(x + 24, floorY - 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawObeliskPyramidion(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    frontW: number,
    pointingUp: boolean,
    frontColor: string,
    sideColor: string,
    highlightColor: string,
    goldTrim: string,
    ink: string,
    isDestructible: boolean,
    damageStage: number,
    hitWhite: boolean,
    glyphGlow: number,
    powerUp: PowerUpType | null,
    time: number
  ): void {
    const apexX = x + frontW * 0.62;
    const apexY = pointingUp ? y + 2 : y + h - 2;
    const baseY = pointingUp ? y + h : y;
    const ridgeX = x + frontW;
    const capT = 0.32;

    // 1. Shaded right 3D triangular facet
    ctx.fillStyle = sideColor;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(apexX, apexY);
    ctx.lineTo(x + w, baseY);
    ctx.lineTo(ridgeX, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Lit front triangular face
    ctx.fillStyle = frontColor;
    ctx.beginPath();
    ctx.moveTo(apexX, apexY);
    ctx.lineTo(ridgeX, baseY);
    ctx.lineTo(x, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3. Gleaming golden electrum pyramidion tip cap (1930s desert-gold accent!)
    if (!hitWhite) {
      const capLeftX = apexX + (x - apexX) * capT;
      const capMidX = apexX + (ridgeX - apexX) * capT;
      const capRightX = apexX + (x + w - apexX) * capT;
      const capY = apexY + (baseY - apexY) * capT;

      ctx.fillStyle = isDestructible ? '#ffe56b' : goldTrim;
      ctx.beginPath();
      ctx.moveTo(apexX, apexY);
      ctx.lineTo(capMidX, capY);
      ctx.lineTo(capLeftX, capY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = lerpHexColor(goldTrim, ink, 0.25);
      ctx.beginPath();
      ctx.moveTo(apexX, apexY);
      ctx.lineTo(capRightX, capY);
      ctx.lineTo(capMidX, capY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Sunlit left bevel highlight
      ctx.strokeStyle = highlightColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(capLeftX + 2, capY + (pointingUp ? 4 : -4));
      ctx.lineTo(x + 6, baseY + (pointingUp ? -5 : 5));
      ctx.stroke();

      // Destructible shootable beacon jewel — or Power-Up icon replacing normal carving!
      if (isDestructible) {
        const jx = x + frontW * 0.54;
        const jy = pointingUp ? y + h * 0.68 : y + h * 0.32;
        if (powerUp) {
          this.drawPowerUpBlockEmblem(ctx, jx, jy, powerUp, ink, time, glyphGlow, Math.min(0.88, h / 56));
        } else {
          ctx.save();
          ctx.fillStyle = `rgba(47, 245, 225, ${0.7 + glyphGlow * 0.3})`;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(jx, jy - 8);
          ctx.lineTo(jx + 8, jy);
          ctx.lineTo(jx, jy + 8);
          ctx.lineTo(jx - 8, jy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // 4. Individual Destruction Stage cracks & corner chips
    if (damageStage > 0 && !hitWhite) {
      this.drawObeliskDamageOverlay(ctx, x + 6, Math.min(apexY, baseY) + h * 0.22, w - 12, h * 0.68, damageStage, ink, isDestructible);
    }
  }

  private drawObeliskMasonryBase(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    frontW: number,
    sideW: number,
    isBottomBase: boolean,
    frontColor: string,
    sideColor: string,
    highlightColor: string,
    glyphColor: string,
    ink: string,
    isDestructible: boolean,
    damageStage: number,
    hitWhite: boolean,
    glyphGlow: number,
    powerUp: PowerUpType | null,
    time: number
  ): void {
    // Stepped 2-tier Egyptian masonry plinth height (32% of segment, clamped cleanly)
    const plinthH = Math.max(18, Math.min(30, Math.round(h * 0.34)));
    const shaftH = Math.max(12, h - plinthH);
    const shaftY = isBottomBase ? y : y + plinthH;
    const plinthY = isBottomBase ? y + shaftH : y;

    // 1. Upper (or lower for ceiling) square carved Bastet Cat block
    this.drawObeliskMiddleBlock(
      ctx,
      x,
      shaftY,
      w,
      shaftH,
      frontW,
      sideW,
      isBottomBase ? 'cat_base' : 'ceiling_base',
      frontColor,
      sideColor,
      highlightColor,
      glyphColor,
      ink,
      isDestructible,
      damageStage,
      hitWhite,
      glyphGlow,
      powerUp,
      time
    );

    // 2. Wider 2-tier stepped Egyptian masonry pedestal base!
    const tier1H = Math.round(plinthH * 0.46);
    const tier2H = plinthH - tier1H;

    // Tier order: narrow step touching the shaft, wide step touching the floor/ceiling
    const steps = isBottomBase
      ? [
          { sy: plinthY, sh: tier1H, padL: 6, padR: 8 },
          { sy: plinthY + tier1H, sh: tier2H, padL: 12, padR: 15 },
        ]
      : [
          { sy: plinthY, sh: tier2H, padL: 12, padR: 15 },
          { sy: plinthY + tier2H, sh: tier1H, padL: 6, padR: 8 },
        ];

    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    for (let s = 0; s < steps.length; s++) {
      const st = steps[s];
      const sx = x - st.padL;
      const sw = w + st.padL + st.padR;
      const sFrontW = Math.round(sw * 0.78);
      const sSideW = sw - sFrontW;

      // Lit front masonry course
      ctx.fillStyle = frontColor;
      ctx.beginPath();
      ctx.roundRect(sx, st.sy, sFrontW, st.sh, 2);
      ctx.fill();
      ctx.stroke();

      // Shaded right 3D masonry step facet
      ctx.fillStyle = sideColor;
      ctx.beginPath();
      ctx.roundRect(sx + sFrontW, st.sy, sSideW, st.sh, 2);
      ctx.fill();
      ctx.stroke();

      // Sunlit top rim + masonry vertical brick joints
      if (!hitWhite) {
        ctx.fillStyle = highlightColor;
        ctx.fillRect(sx + 2, st.sy + 2, Math.max(0, sFrontW - 4), 2.5);

        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.8;
        const joints = s === 0 ? 3 : 4;
        for (let j = 1; j < joints; j++) {
          const jx = sx + (sFrontW * j) / joints;
          ctx.beginPath();
          ctx.moveTo(jx, st.sy + 1);
          ctx.lineTo(jx, st.sy + st.sh - 1);
          ctx.stroke();
        }
        ctx.lineWidth = 3;
      }
    }
  }

  private drawObeliskMiddleBlock(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    frontW: number,
    sideW: number,
    kind: PillarSegment['blockKind'],
    frontColor: string,
    sideColor: string,
    highlightColor: string,
    glyphColor: string,
    ink: string,
    isDestructible: boolean,
    damageStage: number,
    hitWhite: boolean,
    glyphGlow: number,
    powerUp: PowerUpType | null,
    time: number
  ): void {
    // 1. Lit front sandstone face
    ctx.fillStyle = frontColor;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.roundRect(x, y, frontW, h, 3);
    ctx.fill();
    ctx.stroke();

    // 2. Shaded 3D right side facet (gives unmistakable carved obelisk depth!)
    ctx.fillStyle = sideColor;
    ctx.beginPath();
    ctx.roundRect(x + frontW, y, sideW, h, 2);
    ctx.fill();
    ctx.stroke();

    if (!hitWhite) {
      // Sunlit left & top carved stone bevel highlights
      ctx.fillStyle = highlightColor;
      ctx.fillRect(x + 3, y + 3, 5, Math.max(0, h - 6));
      ctx.fillRect(x + 3, y + 3, Math.max(0, frontW - 6), 3.5);

      // Subtle shaded bottom mortar seam + right-facet carved side notch
      ctx.fillStyle = 'rgba(27, 17, 10, 0.16)';
      ctx.fillRect(x + 3, y + h - 6, Math.max(0, frontW - 6), 3.5);

      // Side facet mini carved hieroglyph tick marks
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.8;
      const midY = y + h * 0.5;
      ctx.beginPath();
      ctx.moveTo(x + frontW + 4, midY - 6);
      ctx.lineTo(x + w - 4, midY - 6);
      ctx.moveTo(x + frontW + 5, midY + 4);
      ctx.lineTo(x + w - 5, midY + 4);
      ctx.stroke();

      // Subtle weathered chisel chip notch on stone edge
      ctx.fillStyle = sideColor;
      ctx.beginPath();
      ctx.moveTo(x, y + h * 0.72);
      ctx.lineTo(x + 5, y + h * 0.76);
      ctx.lineTo(x, y + h * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 3. Power-Up icon (replaces normal hieroglyph on power-up blocks) OR normal carved Egyptian Hieroglyph
      if (h >= 34 || (isDestructible && powerUp && h >= 20)) {
        const cx = x + frontW * 0.5;
        const cy = y + h * 0.5;
        const glyphScale = Math.min(1, Math.min(frontW / 54, h / 64));

        if (isDestructible && powerUp) {
          this.drawPowerUpBlockEmblem(ctx, cx, cy, powerUp, ink, time, glyphGlow, Math.max(0.68, glyphScale * 1.05));
        } else {
          // Soft pulsing glow behind inlaid hieroglyph on destructible blocks ("SHOOT ME!")
          if (isDestructible) {
            ctx.save();
            ctx.fillStyle = `rgba(47, 245, 225, ${0.14 + glyphGlow * 0.18})`;
            ctx.beginPath();
            ctx.arc(cx, cy, 20 * glyphScale, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(glyphScale, glyphScale);
          this.drawObeliskHieroglyph(ctx, kind, glyphColor, ink, isDestructible, h);
          ctx.restore();
        }
      }
    }

    // 4. Individual Destruction Stages (Intact -> Cracked -> Heavily Fractured & Chipped!)
    if (damageStage > 0 && !hitWhite) {
      this.drawObeliskDamageOverlay(ctx, x, y, w, h, damageStage, ink, isDestructible);
    }
  }

  private getPowerUpPalette(type: PowerUpType): {
    primary: string;
    glowRgb: string;
    rim: string;
    orbBg: string;
  } {
    switch (type) {
      case 'REPAIR':
        return {
          primary: '#ff3b47',
          glowRgb: '255, 68, 82',
          rim: '#ff9ea5',
          orbBg: '#4d141b',
        };
      case 'SPREAD':
        return {
          primary: '#ffa324',
          glowRgb: '255, 168, 42',
          rim: '#ffe184',
          orbBg: '#4d290c',
        };
      case 'SHIELD':
        return {
          primary: '#ffd845',
          glowRgb: '255, 222, 74',
          rim: '#fff6b3',
          orbBg: '#4a360d',
        };
      case 'OVERDRIVE':
        return {
          primary: '#fff033',
          glowRgb: '255, 240, 56',
          rim: '#ffffa6',
          orbBg: '#453e0b',
        };
    }
  }

  /**
   * Subtle glowing aura + iconic power-up emblem painted directly onto a destructible obelisk block face
   * (completely replaces the normal hieroglyph/sign).
   */
  private drawPowerUpBlockEmblem(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    type: PowerUpType,
    ink: string,
    time: number,
    glyphGlow: number,
    scale: number
  ): void {
    const pal = this.getPowerUpPalette(type);
    const pulse = 0.5 + 0.5 * Math.sin(time * 7.5);

    ctx.save();
    ctx.translate(cx, cy);

    // Subtle pulsing radial glow aura so the player spots the power-up block inside the wall
    const auraR = (23 + pulse * 5) * scale;
    const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, auraR);
    aura.addColorStop(0, `rgba(${pal.glowRgb}, ${0.46 + glyphGlow * 0.24})`);
    aura.addColorStop(0.6, `rgba(${pal.glowRgb}, ${0.2 + pulse * 0.12})`);
    aura.addColorStop(1, `rgba(${pal.glowRgb}, 0)`);
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();

    // Subtle circular inset medallion backing for crisp icon contrast against sandstone
    ctx.fillStyle = 'rgba(27, 17, 10, 0.34)';
    ctx.strokeStyle = `rgba(${pal.glowRgb}, 0.72)`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 16.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.scale(scale, scale);
    this.drawPowerUpIcon(ctx, type, ink, time);
    ctx.restore();
  }

  /**
   * Draws one of the 4 unmistakable power-up icons centered at (0, 0) in roughly a 26×26 box.
   */
  private drawPowerUpIcon(
    ctx: CanvasRenderingContext2D,
    type: PowerUpType,
    ink: string,
    time: number
  ): void {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = ink;

    if (type === 'REPAIR') {
      // Bold red Heart icon
      ctx.fillStyle = '#ff3846';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 10.5);
      ctx.bezierCurveTo(-13, 2, -13, -10.5, -5.5, -10.5);
      ctx.bezierCurveTo(-1.8, -10.5, 0, -7.2, 0, -5.2);
      ctx.bezierCurveTo(0, -7.2, 1.8, -10.5, 5.5, -10.5);
      ctx.bezierCurveTo(13, -10.5, 13, 2, 0, 10.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Specular glossy highlight
      ctx.fillStyle = '#ffb8be';
      ctx.beginPath();
      ctx.ellipse(-5, -5.2, 2.5, 1.6, -0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'SPREAD') {
      // Bright amber 3-way fan / triple-shot icon
      const fanAngles = [-0.46, 0, 0.46];
      ctx.lineWidth = 2.2;
      for (const ang of fanAngles) {
        ctx.save();
        ctx.rotate(ang);
        ctx.fillStyle = '#ffaa2b';
        ctx.beginPath();
        ctx.moveTo(-8, -2.4);
        ctx.lineTo(4.5, -2.4);
        ctx.lineTo(4.5, -5.2);
        ctx.lineTo(12, 0);
        ctx.lineTo(4.5, 5.2);
        ctx.lineTo(4.5, 2.4);
        ctx.lineTo(-8, 2.4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // Bright amber core hub
      ctx.fillStyle = '#fff1a8';
      ctx.beginPath();
      ctx.arc(-8, 0, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (type === 'SHIELD') {
      // Shimmering Golden Ring icon
      const spin = time * 2.6;
      ctx.lineWidth = 5.4;
      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.arc(0, 0, 9.2, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = 3.2;
      ctx.strokeStyle = '#ffd845';
      ctx.beginPath();
      ctx.arc(0, 0, 9.2, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating inner golden shine arcs
      ctx.lineWidth = 1.9;
      ctx.strokeStyle = '#fff9cc';
      ctx.beginPath();
      ctx.arc(0, 0, 9.2, spin, spin + 1.05);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 9.2, spin + Math.PI, spin + Math.PI + 0.9);
      ctx.stroke();

      // Gleaming star glint on ring perimeter
      const gx = Math.cos(spin + 0.5) * 9.2;
      const gy = Math.sin(spin + 0.5) * 9.2;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(gx, gy, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // OVERDRIVE: Electric yellow Double Lightning Bolt icon
      ctx.lineWidth = 2.1;
      for (const ox of [-4.4, 4.4]) {
        ctx.save();
        ctx.translate(ox, 0);
        ctx.fillStyle = ox < 0 ? '#fff23b' : '#ffd000';
        ctx.beginPath();
        ctx.moveTo(2.5, -11.5);
        ctx.lineTo(-4.8, 0.8);
        ctx.lineTo(-0.2, 0.8);
        ctx.lineTo(-3.2, 11.5);
        ctx.lineTo(5.2, -1.5);
        ctx.lineTo(0.4, -1.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  /**
   * Collectible glowing power-up orb spawned when a power-up obelisk wall block is destroyed.
   */
  private drawPowerUpOrb(
    ctx: CanvasRenderingContext2D,
    orb: PowerUpOrb,
    ink: string,
    time: number
  ): void {
    const pal = this.getPowerUpPalette(orb.type);
    const pulse = 0.5 + 0.5 * Math.sin(time * 9 + orb.age * 4);
    const r = orb.radius;

    ctx.save();
    ctx.translate(orb.x, orb.y);

    // 1. Soft glowing outer energy aura
    const glowR = r * (2.15 + pulse * 0.35);
    const glow = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, glowR);
    glow.addColorStop(0, `rgba(${pal.glowRgb}, 0.72)`);
    glow.addColorStop(0.5, `rgba(${pal.glowRgb}, 0.28)`);
    glow.addColorStop(1, `rgba(${pal.glowRgb}, 0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, glowR, 0, Math.PI * 2);
    ctx.fill();

    // 2. Slowly rotating dashed halo ring
    ctx.save();
    ctx.rotate(time * 2.8);
    ctx.strokeStyle = pal.rim;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 4.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 3. Crisp 1930s cartoon orb capsule
    ctx.fillStyle = pal.orbBg;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Bright colored inner ring rim
    ctx.strokeStyle = pal.primary;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r - 2.6, 0, Math.PI * 2);
    ctx.stroke();

    // Glassy top highlight arc
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.beginPath();
    ctx.ellipse(-3, -r * 0.45, r * 0.5, r * 0.24, -0.35, 0, Math.PI * 2);
    ctx.fill();

    // 4. Centered power-up icon
    ctx.scale(0.9, 0.9);
    this.drawPowerUpIcon(ctx, orb.type, ink, time);

    ctx.restore();
  }

  private drawObeliskHieroglyph(
    ctx: CanvasRenderingContext2D,
    kind: PillarSegment['blockKind'],
    glyphColor: string,
    ink: string,
    isDestructible: boolean,
    blockHeight: number
  ): void {
    ctx.strokeStyle = ink;
    ctx.fillStyle = glyphColor;
    ctx.lineWidth = 2.4;

    if (kind === 'eye' || kind === 'ceiling_base') {
      // Middle Block A: Eye of Horus + carved lotus trim along bottom edge!
      // Curved eyebrow
      ctx.beginPath();
      ctx.moveTo(-17, -10);
      ctx.quadraticCurveTo(0, -19, 17, -9);
      ctx.stroke();

      // Almond Eye of Horus outline
      ctx.fillStyle = isDestructible ? '#e6fffb' : glyphColor;
      ctx.beginPath();
      ctx.moveTo(-16, -2);
      ctx.quadraticCurveTo(0, -12, 16, -2);
      ctx.quadraticCurveTo(0, 7, -16, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Bold iris
      ctx.fillStyle = isDestructible ? glyphColor : ink;
      ctx.beginPath();
      ctx.arc(0, -2, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Vertical teardrop & spiral falcon cheek curl
      ctx.beginPath();
      ctx.moveTo(0, 5);
      ctx.lineTo(-1, 15);
      ctx.moveTo(3, 4);
      ctx.quadraticCurveTo(13, 8, 12, 14);
      ctx.quadraticCurveTo(10, 17, 7, 14);
      ctx.stroke();

      // Bottom carved lotus petals frieze
      if (blockHeight >= 56) {
        ctx.fillStyle = isDestructible ? '#ffe58f' : glyphColor;
        for (let l = -1; l <= 1; l++) {
          ctx.beginPath();
          ctx.moveTo(l * 11, 22);
          ctx.lineTo(l * 11 - 4, 28);
          ctx.lineTo(l * 11 + 4, 28);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
    } else if (kind === 'ankh') {
      // Middle Block B: Carved Egyptian Ankh!
      // Top teardrop loop
      ctx.lineWidth = 4.2;
      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.ellipse(0, -11, 7.5, 9.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = isDestructible ? '#ffe58f' : glyphColor;
      ctx.stroke();

      // Crossbar & vertical shaft
      ctx.fillStyle = isDestructible ? glyphColor : glyphColor;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.roundRect(-14, -2, 28, 5.5, 2.5);
      ctx.roundRect(-3.5, -2, 7, 23, 2.5);
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'falcon') {
      // Middle Block C: Carved Standing Horus Falcon!
      ctx.fillStyle = glyphColor;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      // Head & hooked beak facing left
      ctx.moveTo(-6, -18);
      ctx.quadraticCurveTo(-15, -17, -15, -10);
      ctx.lineTo(-10, -10);
      ctx.quadraticCurveTo(-11, -2, -5, 7);
      // Tail feathers extending down-right
      ctx.lineTo(13, 19);
      ctx.lineTo(16, 13);
      ctx.lineTo(8, 2);
      // Arched folded wing back
      ctx.quadraticCurveTo(10, -14, -1, -19);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Standing legs & talons
      ctx.beginPath();
      ctx.moveTo(-3, 7);
      ctx.lineTo(-5, 19);
      ctx.lineTo(-11, 19);
      ctx.moveTo(2, 9);
      ctx.lineTo(2, 19);
      ctx.lineTo(-2, 19);
      ctx.stroke();

      // Tiny carved eye dot
      ctx.fillStyle = isDestructible ? '#fff5b8' : ink;
      ctx.beginPath();
      ctx.arc(-8, -14, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Masonry Base Block: Sitting Egyptian Bastet Cat hieroglyph!
      ctx.fillStyle = glyphColor;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      // Seated slender body + head + pointed cat ears
      ctx.moveTo(-4, -15);
      ctx.lineTo(-8, -21);
      ctx.lineTo(-2, -17);
      ctx.lineTo(2, -21);
      ctx.lineTo(4, -14);
      ctx.quadraticCurveTo(9, -6, 9, 9);
      ctx.lineTo(11, 15);
      ctx.lineTo(-9, 15);
      ctx.lineTo(-7, -4);
      ctx.quadraticCurveTo(-9, -11, -4, -15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Curled Bastet tail wrapping neatly beside hip
      ctx.beginPath();
      ctx.moveTo(9, 13);
      ctx.quadraticCurveTo(17, 12, 15, 2);
      ctx.stroke();
    }
  }

  private drawObeliskDamageOverlay(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    damageStage: number,
    ink: string,
    isDestructible: boolean
  ): void {
    const cx = x + w * 0.42;
    const cy = y + h * 0.48;

    ctx.save();

    // Jagged dark chipped bites missing out of the block corners (matching reference Damaged stage!)
    ctx.fillStyle = '#1b110a';
    ctx.beginPath();
    ctx.moveTo(x + w - 1, y + 2);
    ctx.lineTo(x + w - 13, y + 6);
    ctx.lineTo(x + w - 7, y + 15);
    ctx.lineTo(x + w - 1, y + 18);
    ctx.closePath();
    ctx.fill();

    if (damageStage >= 2) {
      ctx.beginPath();
      ctx.moveTo(x + 1, y + h - 2);
      ctx.lineTo(x + 14, y + h - 5);
      ctx.lineTo(x + 8, y + h - 16);
      ctx.lineTo(x + 1, y + h - 20);
      ctx.closePath();
      ctx.fill();
    }

    // Glowing fracture under-layer when heavily damaged & about to shatter!
    if (damageStage >= 2 && isDestructible) {
      ctx.strokeStyle = 'rgba(255, 238, 120, 0.85)';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(x + 7, y + 8);
      ctx.lineTo(cx - 3, cy - 2);
      ctx.lineTo(x + w - 9, y + h - 9);
      ctx.moveTo(x + w - 11, y + 10);
      ctx.lineTo(cx + 2, cy + 3);
      ctx.lineTo(x + 10, y + h - 10);
      ctx.stroke();
    }

    // Crisp 1930s hand-inked spiderweb stone fracture lines
    ctx.strokeStyle = ink;
    ctx.lineWidth = damageStage >= 2 ? 2.8 : 2.2;
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 8);
    ctx.lineTo(cx - 5, cy - 4);
    ctx.lineTo(cx + 4, cy + 5);
    ctx.lineTo(x + w - 8, y + h - 8);
    ctx.moveTo(cx - 5, cy - 4);
    ctx.lineTo(x + 10, y + h * 0.72);

    if (damageStage >= 2) {
      ctx.moveTo(x + w - 10, y + 9);
      ctx.lineTo(cx + 3, cy - 1);
      ctx.lineTo(cx - 6, cy + 10);
      ctx.lineTo(x + 9, y + h - 8);
      ctx.moveTo(cx, y + 4);
      ctx.lineTo(cx - 3, cy);
      ctx.lineTo(cx + 5, y + h - 5);
    }
    ctx.stroke();

    ctx.restore();
  }

  private drawObeliskDestroyedBaseRubble(
    ctx: CanvasRenderingContext2D,
    x: number,
    floorY: number,
    w: number,
    p: BossConfig['palette']
  ): void {
    // Crumbled stepped plinth & scattered stone rubble mound resting harmlessly on the floor
    ctx.save();
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 2.6;
    ctx.fillStyle = p.pillarAccent;

    // Broken plinth remnants
    ctx.beginPath();
    ctx.roundRect(x - 12, floorY - 11, w + 26, 11, 3);
    ctx.fill();
    ctx.stroke();

    // Scattered jagged sandstone rubble blocks
    const chunks = [
      { dx: -6, dy: -16, rw: 18, rh: 10, col: p.destructibleColor },
      { dx: 16, dy: -20, rw: 22, rh: 13, col: p.pillarMain },
      { dx: 42, dy: -15, rw: 18, rh: 10, col: p.destructibleColor },
      { dx: 6, dy: -12, rw: 14, rh: 8, col: p.pillarAccent },
      { dx: 30, dy: -11, rw: 16, rh: 8, col: p.pillarAccent },
    ];
    for (let c = 0; c < chunks.length; c++) {
      const ch = chunks[c];
      ctx.fillStyle = ch.col;
      ctx.beginPath();
      ctx.roundRect(x + ch.dx, floorY + ch.dy, ch.rw, ch.rh, 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBlade(
    ctx: CanvasRenderingContext2D,
    blade: SpinningBlade,
    ink: string,
    kitsune: KitsuneRenderState | null = null,
    _time = 0
  ): void {
    ctx.save();
    ctx.translate(blade.x, blade.y);

    // Subtle motion swoosh ring
    if (blade.style !== 'fox_fire') {
      ctx.beginPath();
      ctx.arc(0, 0, blade.radius + 5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 250, 210, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.rotate(blade.rotation);
    ctx.fillStyle = blade.color;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;

    if (blade.style === 'chakram') {
      // Warm sunny outer glow behind the thrown spinning sun disc
      const sunAura = ctx.createRadialGradient(0, 0, blade.radius * 0.3, 0, 0, blade.radius * 1.65);
      sunAura.addColorStop(0, 'rgba(255, 242, 155, 0.55)');
      sunAura.addColorStop(0.55, 'rgba(255, 174, 42, 0.28)');
      sunAura.addColorStop(1, 'rgba(255, 118, 16, 0)');
      ctx.fillStyle = sunAura;
      ctx.beginPath();
      ctx.arc(0, 0, blade.radius * 1.65, 0, Math.PI * 2);
      ctx.fill();

      // 8-toothed blazing Golden Sun-Disc / Solar Chakram!
      const teeth = 8;
      const bladeGrad = ctx.createRadialGradient(0, 0, blade.radius * 0.2, 0, 0, blade.radius + 4);
      bladeGrad.addColorStop(0, '#fff49e');
      bladeGrad.addColorStop(0.55, '#ffd447');
      bladeGrad.addColorStop(1, '#ff981a');
      ctx.fillStyle = bladeGrad;
      ctx.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const ang = (i * Math.PI) / teeth;
        const r = i % 2 === 0 ? blade.radius + 4 : blade.radius * 0.56;
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Radiant sunny amber-gold core (replaces old turquoise jewel)
      ctx.fillStyle = '#ff8c1a';
      ctx.beginPath();
      ctx.arc(0, 0, blade.radius * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fff7bd';
      ctx.beginPath();
      ctx.arc(-blade.radius * 0.06, -blade.radius * 0.06, blade.radius * 0.24, 0, Math.PI * 2);
      ctx.fill();
    } else if (blade.style === 'crescent') {
      // Twin spinning crescent blades
      for (let s = 0; s < 2; s++) {
        ctx.save();
        ctx.rotate(s * Math.PI);
        ctx.beginPath();
        ctx.arc(0, 0, blade.radius, -0.4, Math.PI * 0.72);
        ctx.quadraticCurveTo(0, 4, Math.cos(-0.4) * blade.radius, Math.sin(-0.4) * blade.radius);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#ff5ca8';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (blade.style === 'fox_fire') {
      // Smooth flat-shaded small moon (ZERO spikes, bold #000000 ink outline, subtle crater arcs)
      const isShining = Boolean(kitsune && kitsune.useSpiritForm);
      const r = blade.radius;

      ctx.fillStyle = isShining ? '#fff6c8' : '#e6e4d5';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Flat-shaded crescent shadow inside the smooth moon
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r - 1.5, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = isShining ? '#ebd483' : '#b7bdd1';
      ctx.beginPath();
      ctx.arc(r * 0.34, r * 0.3, r * 0.96, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Re-stroke bold black outer ink outline for razor-sharp smooth silhouette
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle flat-shaded crater arcs
      ctx.fillStyle = isShining ? '#d8bd68' : '#96a0bd';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.8;
      const craters: [number, number, number][] = [
        [-r * 0.28, -r * 0.16, r * 0.21],
        [r * 0.24, r * 0.22, r * 0.23],
        [r * 0.18, -r * 0.34, r * 0.12],
      ];
      for (const [cx, cy, cr] of craters) {
        ctx.beginPath();
        ctx.arc(cx, cy, cr, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy, cr, Math.PI * 0.15, Math.PI * 1.15);
        ctx.stroke();
      }
    } else {
      // Classic toothed cartoon gear / buzzsaw / wheel / spiky tumbleweed
      const teeth = blade.style === 'gear' ? 8 : 10;
      ctx.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const ang = (i * Math.PI) / teeth;
        const r = i % 2 === 0 ? blade.radius + 3 : blade.radius * 0.68;
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fff3cc';
      ctx.beginPath();
      ctx.arc(0, 0, blade.radius * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawBeam(ctx: CanvasRenderingContext2D, beam: BeamHazard, ink: string, time: number): void {
    ctx.save();
    const originX = beam.originX > 0 ? beam.originX : 770;
    const isSunRay = beam.fromSun;

    if (beam.warningTimer > 0) {
      // Soft pulsing danger glow strip (no hard dashed outline borders!)
      const pulse = 0.5 + 0.5 * Math.sin(time * 26);
      const alpha = 0.16 + pulse * 0.24;
      const stripWidth = isSunRay ? originX : VIRTUAL_WIDTH;
      const warnGrad = ctx.createLinearGradient(0, beam.y - beam.height / 2, 0, beam.y + beam.height / 2);
      if (isSunRay) {
        warnGrad.addColorStop(0, 'rgba(255, 196, 48, 0)');
        warnGrad.addColorStop(0.25, `rgba(255, 196, 48, ${alpha})`);
        warnGrad.addColorStop(0.5, `rgba(255, 240, 150, ${alpha * 1.25})`);
        warnGrad.addColorStop(0.75, `rgba(255, 196, 48, ${alpha})`);
        warnGrad.addColorStop(1, 'rgba(255, 196, 48, 0)');
      } else {
        warnGrad.addColorStop(0, 'rgba(255, 64, 48, 0)');
        warnGrad.addColorStop(0.25, `rgba(255, 64, 48, ${alpha})`);
        warnGrad.addColorStop(0.5, `rgba(255, 150, 90, ${alpha * 1.2})`);
        warnGrad.addColorStop(0.75, `rgba(255, 64, 48, ${alpha})`);
        warnGrad.addColorStop(1, 'rgba(255, 64, 48, 0)');
      }
      ctx.fillStyle = warnGrad;
      ctx.fillRect(0, beam.y - beam.height / 2, stripWidth, beam.height);

      // Pure glowing solar charge core on the sun disc (no ink outline)
      if (isSunRay) {
        const chargeProg = 1 - beam.warningTimer / Math.max(0.01, beam.maxWarning);
        const coreR = 16 + chargeProg * 30 + pulse * 6;
        const chargeGrad = ctx.createRadialGradient(originX, beam.y, 4, originX, beam.y, coreR * 1.35);
        chargeGrad.addColorStop(0, 'rgba(255, 255, 235, 0.95)');
        chargeGrad.addColorStop(0.55, 'rgba(255, 224, 96, 0.65)');
        chargeGrad.addColorStop(1, 'rgba(255, 168, 40, 0)');
        ctx.fillStyle = chargeGrad;
        ctx.beginPath();
        ctx.arc(originX, beam.y, coreR * 1.35, 0, Math.PI * 2);
        ctx.fill();
      }

      // Warning exclamation emblem
      const warnX = isSunRay ? Math.max(80, originX - 88) : 695;
      ctx.fillStyle = '#ffdf4d';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(warnX, beam.y, 19 + pulse * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = 'bold 24px Bangers, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', warnX, beam.y + 1);
    } else if (beam.activeTimer > 0) {
      // Full-screen glowing Sun Ray / plasma beam directly out of originX (clean, no dark outer borders!)
      const wobble = Math.sin(time * 55) * 5;
      const h = beam.height + wobble;
      const glowH = h * 1.45;

      // Soft luminous outer solar aura (replaces harsh black ink border)
      const beamGrad = ctx.createLinearGradient(0, beam.y - glowH / 2, 0, beam.y + glowH / 2);
      beamGrad.addColorStop(0, 'rgba(255, 170, 38, 0)');
      beamGrad.addColorStop(0.18, beam.color);
      beamGrad.addColorStop(0.5, '#fffef4');
      beamGrad.addColorStop(0.82, beam.color);
      beamGrad.addColorStop(1, 'rgba(255, 170, 38, 0)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(0, beam.y - glowH / 2, originX, glowH);

      // Bright incandescent hot core
      ctx.fillStyle = '#fffef4';
      ctx.fillRect(0, beam.y - h * 0.24, originX, h * 0.48);

      // Crackling speed lines streaming leftward from the sun
      ctx.strokeStyle = isSunRay ? 'rgba(255, 184, 54, 0.8)' : beam.color;
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 4; i++) {
        const lx = (time * 1200 + i * 210) % Math.max(100, originX);
        ctx.beginPath();
        ctx.moveTo(originX - lx, beam.y - h * 0.3);
        ctx.lineTo(originX - lx - 48, beam.y + h * 0.3);
        ctx.stroke();
      }

      // Blazing rotating starburst origin flare right on the sun disc (no ink outline!)
      if (isSunRay) {
        ctx.save();
        ctx.translate(originX, beam.y);
        ctx.rotate(time * 16);
        ctx.fillStyle = 'rgba(255, 246, 176, 0.92)';
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const ang = (i * Math.PI) / 8;
          const rad = i % 2 === 0 ? h * 0.92 : h * 0.45;
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, h * 0.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawPlayerSuperBeam(ctx: CanvasRenderingContext2D, player: PlayerState, time: number, ink: string): void {
    ctx.save();
    const startX = player.x + 42;
    const beamY = player.y + 6;
    const beamH = 56 + Math.sin(time * 60) * 8;

    // Outer ink casing
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.roundRect(startX, beamY - beamH / 2 - 5, VIRTUAL_WIDTH - startX, beamH + 10, 26);
    ctx.fill();

    // Vibrant golden-cyan super beam gradient
    const grad = ctx.createLinearGradient(0, beamY - beamH / 2, 0, beamY + beamH / 2);
    grad.addColorStop(0, '#ff8c2b');
    grad.addColorStop(0.25, '#ffe852');
    grad.addColorStop(0.5, '#ffffff');
    grad.addColorStop(0.75, '#4ef7ff');
    grad.addColorStop(1, '#3b7aff');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(startX, beamY - beamH / 2, VIRTUAL_WIDTH - startX, beamH, 22);
    ctx.fill();

    // Starburst origin flare at dragon mouth
    ctx.translate(startX + 4, beamY);
    ctx.rotate(time * 14);
    ctx.fillStyle = '#fff9c4';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const ang = (i * Math.PI) / 8;
      const r = i % 2 === 0 ? 44 : 22;
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    player: PlayerState,
    ink: string,
    time: number,
    underwater = false
  ): void {
    // Blink cleanly during invulnerability frames
    if (player.invulnTimer > 0 && Math.floor(player.invulnTimer * 18) % 2 === 0) {
      return;
    }

    ctx.save();
    ctx.translate(player.x, player.y);

    // Super-ready aura ring behind biplane
    if (player.superCharge >= SUPER_MAX_CHARGE && player.superActiveTimer <= 0) {
      const pulse = 0.65 + 0.35 * Math.sin(time * 10);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 228, 77, ${pulse})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 34 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.rotate(player.tiltAngle);

    const hitWhite = player.hurtFlashTimer > 0;
    const modularDragonReady = Boolean(
      this.dragonBodySprite && this.dragonWingSprite && this.riderPoseSprites.normal
    );

    if (modularDragonReady) {
      this.drawAnimatedDragonRider(ctx, player, ink, time, hitWhite, underwater);
    } else if (this.playerDragonSprite) {
      // Static fallback while modular rig finishes loading
      const targetH = 94;
      const aspect = this.playerDragonSprite.naturalWidth / Math.max(1, this.playerDragonSprite.naturalHeight);
      const targetW = targetH * aspect;
      const bobY = Math.sin(time * 8) * 1.6;

      if (hitWhite && this.playerDragonFlashCanvas) {
        ctx.drawImage(this.playerDragonFlashCanvas, -targetW * 0.5, -targetH * 0.52 + bobY, targetW, targetH);
      } else {
        ctx.drawImage(this.playerDragonSprite, -targetW * 0.5, -targetH * 0.52 + bobY, targetW, targetH);
      }

      // Muzzle flash burst at dragon's mouth
      if (player.muzzleFlashTimer > 0) {
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.8;
        ctx.fillStyle = '#fff599';
        ctx.beginPath();
        ctx.arc(targetW * 0.48, 4 + bobY, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else {
      const bodyRed = hitWhite ? '#ffffff' : '#e6392e';
      const bodyCream = hitWhite ? '#ffffff' : '#fff2cf';
      const wingYellow = hitWhite ? '#ffffff' : '#f7c143';

      ctx.strokeStyle = ink;
      ctx.lineWidth = 3.2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Fluttering vintage aviator scarf
      const scarfWave = Math.sin(time * 22) * 5;
      ctx.fillStyle = '#ffe55c';
      ctx.beginPath();
      ctx.moveTo(-10, -10);
      ctx.quadraticCurveTo(-24, -14 + scarfWave, -36, -8 - scarfWave * 0.6);
      ctx.lineTo(-32, -1 - scarfWave * 0.6);
      ctx.quadraticCurveTo(-22, -6 + scarfWave, -10, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tail fin
      ctx.fillStyle = bodyRed;
      ctx.beginPath();
      ctx.moveTo(-24, -2);
      ctx.lineTo(-33, -15);
      ctx.lineTo(-20, -14);
      ctx.lineTo(-14, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Fuselage (chubby 1930s cartoon biplane body)
      ctx.fillStyle = bodyRed;
      ctx.beginPath();
      ctx.ellipse(0, 2, 26, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cream racing stripe along fuselage
      ctx.fillStyle = bodyCream;
      ctx.beginPath();
      ctx.roundRect(-18, -1, 36, 6, 3);
      ctx.fill();
      ctx.stroke();

      // Little cartoon pilot head & goggles sticking out of cockpit
      ctx.fillStyle = bodyCream;
      ctx.beginPath();
      ctx.arc(-3, -11, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Aviator helmet cap
      ctx.fillStyle = '#6b3e22';
      ctx.beginPath();
      ctx.arc(-4, -13, 9, Math.PI * 0.9, Math.PI * 2.05);
      ctx.fill();
      ctx.stroke();

      // Goggles lens
      ctx.fillStyle = '#75f0ff';
      ctx.beginPath();
      ctx.ellipse(3, -12, 4.2, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (underwater && !hitWhite) {
        this.drawSandyDivingHelmet(ctx, -3, -12, 13.5, ink);
      }

      // Lower wing
      ctx.fillStyle = wingYellow;
      ctx.beginPath();
      ctx.ellipse(2, 12, 16, 5.5, -0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Nose engine cowling
      ctx.fillStyle = wingYellow;
      ctx.beginPath();
      ctx.arc(22, 2, 7.5, -Math.PI * 0.55, Math.PI * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Spinning propeller blur
      const propH = 12 + Math.abs(Math.sin(player.propellerAngle)) * 7;
      ctx.fillStyle = 'rgba(255, 252, 235, 0.85)';
      ctx.beginPath();
      ctx.ellipse(29, 2, 3.2, propH, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Muzzle flash burst
      if (player.muzzleFlashTimer > 0) {
        ctx.fillStyle = '#fff599';
        ctx.beginPath();
        ctx.arc(36, 2, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();

    // Aegis Golden Barrier (SHIELD buff): rotating translucent golden ring around the player
    if (player.shieldTimer > 0) {
      const expiring = player.shieldTimer < 2.5;
      const flicker = expiring ? 0.52 + 0.48 * Math.sin(time * 24) : 1;
      const pulse = 0.5 + 0.5 * Math.sin(time * 7);
      const shieldR = (this.playerDragonSprite ? 48 : 39) + pulse * 2;
      const rot = time * 2.4;

      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.globalAlpha = flicker;

      // Soft translucent golden barrier dome tint
      const domeGrad = ctx.createRadialGradient(0, 0, 12, 0, 0, shieldR);
      domeGrad.addColorStop(0, 'rgba(255, 232, 110, 0.04)');
      domeGrad.addColorStop(0.75, 'rgba(255, 212, 64, 0.16)');
      domeGrad.addColorStop(1, 'rgba(255, 235, 130, 0.34)');
      ctx.fillStyle = domeGrad;
      ctx.beginPath();
      ctx.arc(0, 0, shieldR, 0, Math.PI * 2);
      ctx.fill();

      // Rotating translucent outer golden ring
      ctx.save();
      ctx.rotate(rot);
      ctx.strokeStyle = 'rgba(255, 224, 82, 0.88)';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([18, 9]);
      ctx.beginPath();
      ctx.arc(0, 0, shieldR, 0, Math.PI * 2);
      ctx.stroke();

      // Inner counter-gleam highlight ring
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255, 250, 198, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, shieldR - 4, 0, Math.PI * 2);
      ctx.stroke();

      // 3 bright golden orbital nodes along the ring
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        const nx = Math.cos(a) * shieldR;
        const ny = Math.sin(a) * shieldR;
        ctx.fillStyle = '#fff9c4';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(nx, ny, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      ctx.restore();
    }
  }

  /**
   * MODULAR 60FPS ANIMATED DRAGON & RIDER RIG:
   * - Back wing + Front wing flapping smoothly from shoulder sockets with realistic vertical foreshortening
   * - Dragon body buoyant lift & subtle breathing synced to wingbeat
   * - Animated flickering flame tip on dragon tail
   * - Dynamic 2-ribbon flowing teal-and-gold scarf reacting to vertical flight velocity
   * - Rider sitting in saddle with delayed secondary bounce, dynamic climb/dive lean,
   *   curved golden reins, and 3 reactive pose sprites (normal, heroic command, hurt recoil)!
   */
  private drawAnimatedDragonRider(
    ctx: CanvasRenderingContext2D,
    player: PlayerState,
    ink: string,
    time: number,
    hitWhite: boolean,
    underwater = false
  ): void {
    const bodyImg = this.dragonBodySprite!;
    const wingImg = this.dragonWingSprite!;
    const outline = '#3b1d12';

    // Wingbeat kinematics: buoyant body lift slightly trails downstroke power
    const phase = player.wingPhase;
    const bodyLiftY = -Math.sin(phase - 0.5) * 3.6;
    const bodyStretch = Math.sin(phase) * 0.025;
    const riderBounceY = -Math.sin(phase - 1.15) * 2.4;

    const dragonW = 104;
    const dragonH = 53;
    const dragonDx = -48;
    const dragonDy = -16 + bodyLiftY;

    // 1. BACK WING (far shoulder behind dragon's back, slightly darker & phase-offset for 3D depth)
    this.drawDragonWingLayer(
      ctx,
      hitWhite && this.dragonWingFlashCanvas
        ? this.dragonWingFlashCanvas
        : (this.dragonWingBackCanvas ?? wingImg),
      11,
      -2 + bodyLiftY,
      phase - 0.3,
      true
    );

    // 2. ANIMATED DRAGON TAIL FLAME (flickering at pointed tail tip on the far left)
    if (!hitWhite) {
      this.drawDragonTailFlame(
        ctx,
        dragonDx + 3,
        dragonDy + 37,
        time,
        player.overdriveTimer > 0 || player.superActiveTimer > 0,
        outline
      );
    }

    // 3. DRAGON BODY (empty golden saddle, chest harness bell, horns, legs & tail)
    ctx.save();
    ctx.translate(0, 8 + bodyLiftY);
    ctx.scale(1 - bodyStretch * 0.4, 1 + bodyStretch);
    ctx.translate(0, -(8 + bodyLiftY));
    const activeBody = hitWhite && this.dragonBodyFlashCanvas ? this.dragonBodyFlashCanvas : bodyImg;
    ctx.drawImage(activeBody, dragonDx, dragonDy, dragonW, dragonH);
    ctx.restore();

    // 4. RIDER + FLOWING SCARF + GOLDEN REINS (seated in golden saddle with secondary bounce & lean)
    const saddleX = -5;
    const saddleY = -3 + bodyLiftY + riderBounceY;

    const pose: RiderAnimPose = this.riderPoseSprites[player.riderPose] ? player.riderPose : 'normal';
    const riderSpecs: Record<
      RiderAnimPose,
      { drawW: number; drawH: number; dx: number; dy: number; handX: number; handY: number; neckX: number; neckY: number }
    > = {
      normal: { drawW: 37, drawH: 62, dx: -19, dy: -52, handX: 11, handY: -13, neckX: -8, neckY: -22 },
      command: { drawW: 41, drawH: 67, dx: -16, dy: -55, handX: -1, handY: -16, neckX: -8, neckY: -23 },
      hurt: { drawW: 36, drawH: 62, dx: -19, dy: -52, handX: 9, handY: -15, neckX: -8, neckY: -22 },
    };
    const rSpec = riderSpecs[pose];

    // 4a. Flowing 2-ribbon teal-and-gold scarf anchored right behind the rider's neck (drawn behind rider)
    if (!hitWhite) {
      const cosL = Math.cos(player.riderLeanAngle);
      const sinL = Math.sin(player.riderLeanAngle);
      const scarfAnchorX = saddleX + rSpec.neckX * cosL - rSpec.neckY * sinL;
      const scarfAnchorY = saddleY + rSpec.neckX * sinL + rSpec.neckY * cosL;
      this.drawRiderScarf(ctx, scarfAnchorX, scarfAnchorY, time, player.vy, player.overdriveTimer > 0, outline);
    }

    // 4b. Rider sprite seated in saddle with reactive climb/dive/command/hurt lean
    ctx.save();
    ctx.translate(saddleX, saddleY);
    ctx.rotate(player.riderLeanAngle);

    const riderImg =
      hitWhite && this.riderPoseFlashCanvases[pose]
        ? this.riderPoseFlashCanvases[pose]!
        : this.riderPoseSprites[pose]!;
    ctx.drawImage(riderImg, rSpec.dx, rSpec.dy, rSpec.drawW, rSpec.drawH);

    // Classic Sandy Cheeks glass diving dome helmet on the rider's head while underwater!
    if (underwater && !hitWhite) {
      const headCx = rSpec.dx + rSpec.drawW * 0.5;
      const headCy = rSpec.dy + rSpec.drawH * 0.26;
      const domeR = rSpec.drawW * 0.54;
      this.drawSandyDivingHelmet(ctx, headCx, headCy, domeR, outline);
    }
    ctx.restore();

    // 4c. Dynamic curved golden rein strap connecting rider's hand to dragon's cheek ring
    if (!hitWhite) {
      const cosL = Math.cos(player.riderLeanAngle);
      const sinL = Math.sin(player.riderLeanAngle);
      const handWorldX = saddleX + rSpec.handX * cosL - rSpec.handY * sinL;
      const handWorldY = saddleY + rSpec.handX * sinL + rSpec.handY * cosL;
      const bridleX = 36;
      const bridleY = 9 + bodyLiftY;
      const midX = (handWorldX + bridleX) * 0.5;
      const midY = (handWorldY + bridleY) * 0.5 + 6 + Math.sin(phase - 0.8) * 1.4;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.moveTo(handWorldX, handWorldY);
      ctx.quadraticCurveTo(midX, midY, bridleX, bridleY);
      ctx.stroke();

      ctx.strokeStyle = '#f2c94c';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(handWorldX, handWorldY);
      ctx.quadraticCurveTo(midX, midY, bridleX, bridleY);
      ctx.stroke();

      // Tiny golden cheek bridle ring
      ctx.fillStyle = '#ffe57f';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bridleX, bridleY, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 5. FRONT WING (near shoulder right below saddle rim, overlapping dragon flank with crisp flap!)
    this.drawDragonWingLayer(
      ctx,
      hitWhite && this.dragonWingFlashCanvas ? this.dragonWingFlashCanvas : wingImg,
      9,
      9 + bodyLiftY,
      phase,
      false
    );

    // 6. DRAGON MOUTH EMBER / MUZZLE FLASH (glowing fire burst right at the dragon's open mouth!)
    if (!hitWhite && (player.muzzleFlashTimer > 0 || player.superActiveTimer > 0 || player.overdriveTimer > 0)) {
      const mouthX = 48;
      const mouthY = 12 + bodyLiftY;
      const superFlare = player.superActiveTimer > 0;
      const r = superFlare ? 13 + Math.sin(time * 38) * 3 : player.muzzleFlashTimer > 0 ? 8.5 : 4.5 + Math.sin(time * 24) * 1.2;

      ctx.save();
      const fireGlow = ctx.createRadialGradient(mouthX, mouthY, 1, mouthX, mouthY, r * 2.1);
      fireGlow.addColorStop(0, 'rgba(255, 255, 225, 0.95)');
      fireGlow.addColorStop(0.45, player.spreadTimer > 0 ? 'rgba(255, 168, 42, 0.72)' : 'rgba(255, 212, 72, 0.65)');
      fireGlow.addColorStop(1, 'rgba(255, 96, 24, 0)');
      ctx.fillStyle = fireGlow;
      ctx.beginPath();
      ctx.arc(mouthX, mouthY, r * 2.1, 0, Math.PI * 2);
      ctx.fill();

      if (player.muzzleFlashTimer > 0 || superFlare) {
        ctx.fillStyle = '#fff9c4';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(mouthX, mouthY, r * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /**
   * Flaps a dragon wing smoothly from its rounded shoulder socket (0.86w, 0.17h inside the wing sprite)
   * using snappy power-stroke vertical foreshortening + pitch sweep.
   */
  private drawDragonWingLayer(
    ctx: CanvasRenderingContext2D,
    wingSource: CanvasImageSource,
    shoulderX: number,
    shoulderY: number,
    phase: number,
    isBackWing: boolean
  ): void {
    const rawFlap = Math.sin(phase); // +1 = downstroke peak, -1 = upstroke peak
    // Snappy cartoon wingbeat curve (spends crisp time at up/down extremes, whips fast through center)
    const shaped = Math.tanh(rawFlap * 1.35) / Math.tanh(1.35);

    const baseScale = isBackWing ? 0.84 : 1.0;
    const wingW = 54 * baseScale;
    const wingH = 49 * baseScale;
    const pivotX = wingW * 0.86;
    const pivotY = wingH * 0.17;

    // Smoothly & continuously sweep scaleY across downstroke (+1.04) and upstroke (-0.88) with zero snap at midpoint
    const signedScaleY = shaped >= 0 ? shaped * 1.04 : shaped * 0.88;
    const pitchRot = isBackWing
      ? -0.26 - shaped * 0.24
      : 0.04 - shaped * 0.28;

    ctx.save();
    ctx.translate(shoulderX, shoulderY);
    ctx.rotate(pitchRot);
    ctx.scale(1 - Math.abs(shaped) * 0.05, signedScaleY);
    ctx.drawImage(wingSource, -pivotX, -pivotY, wingW, wingH);
    ctx.restore();
  }

  /**
   * 60fps flickering cartoon flame dancing at the tip of the dragon's tail.
   */
  private drawDragonTailFlame(
    ctx: CanvasRenderingContext2D,
    tx: number,
    ty: number,
    time: number,
    poweredUp: boolean,
    outline: string
  ): void {
    const flicker = Math.sin(time * 26) * 2.4;
    const sway = Math.cos(time * 19) * 2.2;
    const scale = poweredUp ? 1.35 : 1.0;

    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(scale, scale);

    // Subtle warm tail ember glow
    const glow = ctx.createRadialGradient(-5, -2, 1, -5, -2, 18);
    glow.addColorStop(0, 'rgba(255, 224, 110, 0.72)');
    glow.addColorStop(0.55, 'rgba(255, 115, 36, 0.34)');
    glow.addColorStop(1, 'rgba(255, 80, 15, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(-5, -2, 18, 0, Math.PI * 2);
    ctx.fill();

    // Outer fiery orange cartoon flame lick
    ctx.fillStyle = '#ff7b24';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(2, 2);
    ctx.quadraticCurveTo(-6, -10 + sway, -16 - flicker, -6 + sway);
    ctx.quadraticCurveTo(-11, -1, -15 - flicker * 0.6, 3 + sway * 0.5);
    ctx.quadraticCurveTo(-6, 9, 2, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hot white-gold inner core flame
    ctx.fillStyle = '#fffbe0';
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.quadraticCurveTo(-4, -5 + sway * 0.5, -10 - flicker * 0.5, -2 + sway * 0.5);
    ctx.quadraticCurveTo(-5, 5, 0, 1);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  /**
   * 60fps flowing 2-ribbon teal-and-gold scarf whipping behind the rider's neck in the wind.
   */
  /** Sandy Cheeks style glass diving dome helmet (collar ring, translucent bubble dome, curved glare & pink flower). */
  private drawSandyDivingHelmet(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    ink: string
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1. Metallic white/silver collar ring around the rider's neck
    ctx.fillStyle = '#e8f1f5';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.78, r * 0.72, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Subtle brass rim stripe on collar
    ctx.strokeStyle = '#d9b55c';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.78, r * 0.56, r * 0.12, 0, 0, Math.PI);
    ctx.stroke();

    // 2. Translucent pale-cyan glass diving dome
    const glassGrad = ctx.createRadialGradient(-r * 0.28, -r * 0.28, r * 0.12, 0, 0, r);
    glassGrad.addColorStop(0, 'rgba(240, 253, 255, 0.32)');
    glassGrad.addColorStop(0.65, 'rgba(150, 232, 255, 0.18)');
    glassGrad.addColorStop(1, 'rgba(110, 214, 248, 0.36)');
    ctx.fillStyle = glassGrad;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner bright glass rim sheen
    ctx.strokeStyle = 'rgba(235, 252, 255, 0.75)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r - 2.2, Math.PI * 1.05, Math.PI * 1.85);
    ctx.stroke();

    // 3. Curved glossy cartoon glass reflection highlight (upper-left)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.42, -r * 0.42, r * 0.26, r * 0.11, -0.78, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-r * 0.62, -r * 0.14, r * 0.08, 0, Math.PI * 2);
    ctx.fill();

    // 4. Iconic Sandy Cheeks pink 5-petal flower perched on upper-right of the glass dome!
    const fx = r * 0.62;
    const fy = -r * 0.68;
    const petalR = Math.max(2.4, r * 0.17);
    ctx.save();
    ctx.translate(fx, fy);
    // Tiny green leaf behind flower
    ctx.fillStyle = '#4ad167';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(-petalR * 1.35, petalR * 0.7, petalR * 0.9, petalR * 0.45, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 5 pink petals
    ctx.fillStyle = '#ff6fb5';
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2 - Math.PI * 0.5;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * petalR * 1.15, Math.sin(a) * petalR * 1.15, petalR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Sunny yellow flower center
    ctx.fillStyle = '#ffe14d';
    ctx.beginPath();
    ctx.arc(0, 0, petalR * 0.82, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  private drawRiderScarf(
    ctx: CanvasRenderingContext2D,
    nx: number,
    ny: number,
    time: number,
    playerVy: number,
    poweredUp: boolean,
    outline: string
  ): void {
    const windSpeed = poweredUp ? 22 : 16;
    const vyBend = Math.max(-14, Math.min(14, -playerVy * 0.032));

    const ribbons = [
      { len: 36, yOff: -2, phaseOff: 0, widthStart: 5.5, widthEnd: 4.5, lift: -5 },
      { len: 32, yOff: 3, phaseOff: 1.45, widthStart: 5.0, widthEnd: 4.0, lift: 7 },
    ];

    ctx.save();
    ctx.translate(nx, ny);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (const r of ribbons) {
      const w1 = Math.sin(time * windSpeed + r.phaseOff) * 4.2;
      const w2 = Math.sin(time * windSpeed - 1.5 + r.phaseOff) * 6.5;
      const x1 = -r.len * 0.48;
      const y1 = r.yOff + r.lift * 0.4 + w1 + vyBend * 0.45;
      const x2 = -r.len;
      const y2 = r.yOff + r.lift + w2 + vyBend;

      // Teal ribbon body with crisp dark-brown cartoon outline
      ctx.fillStyle = '#2e8d99';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, r.yOff - r.widthStart * 0.5);
      ctx.quadraticCurveTo(x1, y1 - r.widthStart * 0.48, x2, y2 - r.widthEnd * 0.5);
      ctx.lineTo(x2 - 2, y2 + r.widthEnd * 0.5);
      ctx.quadraticCurveTo(x1, y1 + r.widthStart * 0.48, 0, r.yOff + r.widthStart * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Golden scarf stripe near tip (matching the original teal-and-gold scarf!)
      ctx.strokeStyle = '#f2c94c';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x1 * 0.4, (r.yOff + y1) * 0.5);
      ctx.quadraticCurveTo(x1, y1, x2 + 2, y2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, proj: Projectile): void {
    ctx.save();
    ctx.translate(proj.x, proj.y);
    ctx.rotate(proj.rotation);
    ctx.fillStyle = proj.color;
    ctx.strokeStyle = proj.outlineColor;
    ctx.lineWidth = proj.fromPlayer ? 2.5 : 3;

    if (proj.fromPlayer) {
      if (this.playerFireballSprite) {
        const isOverdrive = proj.color === '#fff670';
        const drawSize = proj.radius * (isOverdrive ? 4.4 : 3.85);
        const half = drawSize * 0.5;

        // Fiery trailing comet tail behind the spinning fireball (aligned to flight angle)
        const tailLen = drawSize * (isOverdrive ? 1.15 : 0.85);
        const tailGrad = ctx.createLinearGradient(-tailLen, 0, half * 0.3, 0);
        tailGrad.addColorStop(0, 'rgba(255, 68, 16, 0)');
        tailGrad.addColorStop(0.55, 'rgba(255, 136, 24, 0.55)');
        tailGrad.addColorStop(1, 'rgba(255, 232, 110, 0.85)');
        ctx.fillStyle = tailGrad;
        ctx.beginPath();
        ctx.moveTo(0, -half * 0.58);
        ctx.quadraticCurveTo(-tailLen * 0.6, -half * 0.28, -tailLen, 0);
        ctx.quadraticCurveTo(-tailLen * 0.6, half * 0.28, 0, half * 0.58);
        ctx.closePath();
        ctx.fill();

        // Warm outer fire aura
        const glowGrad = ctx.createRadialGradient(0, 0, half * 0.2, 0, 0, half * 1.35);
        glowGrad.addColorStop(0, 'rgba(255, 245, 180, 0.55)');
        glowGrad.addColorStop(0.55, 'rgba(255, 128, 20, 0.32)');
        glowGrad.addColorStop(1, 'rgba(255, 48, 0, 0)');
        ctx.fillStyle = glowGrad;
        ctx.beginPath();
        ctx.arc(0, 0, half * 1.35, 0, Math.PI * 2);
        ctx.fill();

        // Rapidly swirling fireball sprite!
        ctx.rotate(proj.age * 16);
        const aspect =
          this.playerFireballSprite.naturalWidth /
          Math.max(1, this.playerFireballSprite.naturalHeight);
        const drawW = drawSize * aspect;
        const drawH = drawSize;
        ctx.drawImage(this.playerFireballSprite, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
      } else {
        // Fallback 1930s pea-shooter dart while sprite loads
        ctx.beginPath();
        ctx.ellipse(0, 0, proj.radius * 1.65, proj.radius * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(proj.radius * 0.45, -1, proj.radius * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (proj.shape === 'lightning') {
      // Glowing Asgardian golden-white lightning orb with crackling electric cyan sparks!
      const glow = ctx.createRadialGradient(0, 0, proj.radius * 0.15, 0, 0, proj.radius * 2.1);
      glow.addColorStop(0, 'rgba(255, 252, 210, 0.95)');
      glow.addColorStop(0.45, 'rgba(102, 240, 255, 0.55)');
      glow.addColorStop(1, 'rgba(60, 190, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, proj.radius * 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Core orb
      ctx.fillStyle = proj.color;
      ctx.strokeStyle = proj.outlineColor;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, proj.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Hot white center
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-proj.radius * 0.18, -proj.radius * 0.18, proj.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();

      // Flickering mini cyan lightning prongs
      ctx.strokeStyle = '#70f5ff';
      ctx.lineWidth = 2;
      const flick = Math.sin(proj.age * 38) * 3;
      ctx.beginPath();
      ctx.moveTo(proj.radius * 0.7, -3);
      ctx.lineTo(proj.radius * 1.35, -5 + flick);
      ctx.lineTo(proj.radius * 1.75, 1 - flick * 0.5);
      ctx.stroke();
    } else if (proj.shape === 'scarab') {
      // Blazing Egyptian Solar Flare projectile aligned along travel vector
      const travelAngle = Math.atan2(proj.vy, proj.vx);
      const r = proj.radius;
      const flicker = Math.sin(proj.age * 28) * 0.16;

      ctx.save();
      ctx.rotate(travelAngle - proj.rotation);

      // Warm outer solar flare corona glow
      const flareGlow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 2.35);
      flareGlow.addColorStop(0, 'rgba(255, 248, 185, 0.82)');
      flareGlow.addColorStop(0.45, 'rgba(255, 162, 34, 0.44)');
      flareGlow.addColorStop(1, 'rgba(255, 84, 12, 0)');
      ctx.fillStyle = flareGlow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.35, 0, Math.PI * 2);
      ctx.fill();

      // Streaming twin-tongue solar flare tail trailing behind velocity vector (-X)
      const tailLen = r * (2.6 + flicker * 1.4);
      const tailGrad = ctx.createLinearGradient(-tailLen, 0, r * 0.5, 0);
      tailGrad.addColorStop(0, 'rgba(255, 92, 16, 0)');
      tailGrad.addColorStop(0.45, 'rgba(255, 138, 24, 0.72)');
      tailGrad.addColorStop(1, 'rgba(255, 226, 92, 0.95)');
      ctx.fillStyle = tailGrad;
      ctx.beginPath();
      ctx.moveTo(r * 0.3, -r * 0.78);
      ctx.quadraticCurveTo(-tailLen * 0.52, -r * (0.95 + flicker), -tailLen, -r * 0.12);
      ctx.quadraticCurveTo(-tailLen * 0.65, r * 0.08, -tailLen * 0.85, r * 0.42);
      ctx.quadraticCurveTo(-tailLen * 0.45, r * (0.95 - flicker), r * 0.3, r * 0.78);
      ctx.closePath();
      ctx.fill();

      // Hand-inked 1930s sculpted solar flare body with curled sun-flame wisps
      const bodyGrad = ctx.createRadialGradient(r * 0.25, 0, r * 0.15, 0, 0, r * 1.4);
      bodyGrad.addColorStop(0, '#fffad0');
      bodyGrad.addColorStop(0.48, '#ffd94a');
      bodyGrad.addColorStop(1, '#ff7a14');
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = proj.outlineColor;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(r * 1.25, 0);
      ctx.quadraticCurveTo(r * 0.9, -r * 1.05, -r * 0.35, -r * 0.92);
      ctx.quadraticCurveTo(-r * 1.15, -r * (0.55 + flicker), -r * 1.45, -r * 0.18);
      ctx.quadraticCurveTo(-r * 0.95, 0, -r * 1.38, r * (0.28 - flicker * 0.6));
      ctx.quadraticCurveTo(-r * 0.85, r * 0.92, -r * 0.2, r * 0.9);
      ctx.quadraticCurveTo(r * 0.9, r * 1.05, r * 1.25, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // White-hot blazing sun core highlight
      ctx.fillStyle = '#fffde4';
      ctx.beginPath();
      ctx.ellipse(r * 0.3, -r * 0.08, r * 0.46, r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    } else if (proj.shape === 'star') {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5;
        const r = i % 2 === 0 ? proj.radius * 1.25 : proj.radius * 0.55;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (proj.shape === 'note') {
      // Musical eighth note!
      ctx.beginPath();
      ctx.ellipse(-2, 4, proj.radius * 0.85, proj.radius * 0.65, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(proj.radius * 0.55, 2);
      ctx.lineTo(proj.radius * 0.55, -proj.radius * 1.3);
      ctx.lineTo(proj.radius * 1.35, -proj.radius * 0.85);
      ctx.stroke();
    } else if (proj.shape === 'card') {
      ctx.beginPath();
      ctx.roundRect(-proj.radius, -proj.radius * 1.25, proj.radius * 2, proj.radius * 2.5, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e84369';
      ctx.beginPath();
      ctx.moveTo(0, -proj.radius * 0.6);
      ctx.lineTo(proj.radius * 0.5, 0);
      ctx.lineTo(0, proj.radius * 0.6);
      ctx.lineTo(-proj.radius * 0.5, 0);
      ctx.closePath();
      ctx.fill();
    } else if (proj.shape === 'wisp') {
      // Mystical glowing Kitsune spirit-fire wisp orb with trailing aura
      const glow = ctx.createRadialGradient(0, 0, proj.radius * 0.2, 0, 0, proj.radius * 2.1);
      glow.addColorStop(0, 'rgba(255, 225, 250, 0.95)');
      glow.addColorStop(0.45, 'rgba(255, 92, 214, 0.65)');
      glow.addColorStop(1, 'rgba(210, 45, 190, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, proj.radius * 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Teardrop wisp flame body
      ctx.fillStyle = proj.color;
      ctx.beginPath();
      ctx.moveTo(proj.radius * 1.6, 0);
      ctx.quadraticCurveTo(proj.radius * 0.2, -proj.radius * 1.15, -proj.radius, 0);
      ctx.quadraticCurveTo(proj.radius * 0.2, proj.radius * 1.15, proj.radius * 1.6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Luminous white core
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-proj.radius * 0.2, 0, proj.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    } else if (proj.shape === 'water_arc') {
      // Glowing blue-teal Trident Tidal Wave crescent water-blade arc!
      ctx.rotate(Math.atan2(proj.vy, proj.vx) - proj.rotation);
      const glow = ctx.createRadialGradient(0, 0, proj.radius * 0.2, 0, 0, proj.radius * 2.1);
      glow.addColorStop(0, 'rgba(180, 252, 255, 0.9)');
      glow.addColorStop(0.5, 'rgba(42, 224, 245, 0.45)');
      glow.addColorStop(1, 'rgba(18, 120, 180, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, proj.radius * 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Forward-curving water blade crescent (leading edge faces direction of travel = +X)
      const r = proj.radius;
      ctx.fillStyle = '#38e6f5';
      ctx.beginPath();
      ctx.moveTo(r * 1.35, 0);
      ctx.quadraticCurveTo(r * 0.35, -r * 1.45, -r * 1.05, -r * 1.15);
      ctx.quadraticCurveTo(-r * 0.15, 0, -r * 1.05, r * 1.15);
      ctx.quadraticCurveTo(r * 0.35, r * 1.45, r * 1.35, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Luminous white-cyan inner foam edge
      ctx.fillStyle = '#e8fdff';
      ctx.beginPath();
      ctx.moveTo(r * 0.95, 0);
      ctx.quadraticCurveTo(r * 0.25, -r * 0.72, -r * 0.35, -r * 0.55);
      ctx.quadraticCurveTo(r * 0.08, 0, -r * 0.35, r * 0.55);
      ctx.quadraticCurveTo(r * 0.25, r * 0.72, r * 0.95, 0);
      ctx.closePath();
      ctx.fill();
    } else if (proj.shape === 'gold_bubble') {
      // Spinning gold-ring bubble hazard!
      const r = proj.radius;
      const glow = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.9);
      glow.addColorStop(0, 'rgba(255, 245, 165, 0.85)');
      glow.addColorStop(0.55, 'rgba(255, 198, 56, 0.45)');
      glow.addColorStop(1, 'rgba(255, 160, 20, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Translucent iridescent bubble core
      ctx.fillStyle = 'rgba(130, 242, 255, 0.75)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Bold spinning gold outer ring with 4 ornate notches
      ctx.strokeStyle = '#ffd84d';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = proj.outlineColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.2, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#fff5a8';
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 1.05, Math.sin(a) * r * 1.05, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Glossy specular bubble glint
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(-r * 0.3, -r * 0.3, r * 0.26, r * 0.14, -0.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (proj.shape === 'flame') {
      ctx.beginPath();
      ctx.arc(0, 0, proj.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff599';
      ctx.beginPath();
      ctx.arc(-2, -1, proj.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, proj.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fffbe0';
      ctx.beginPath();
      ctx.arc(-proj.radius * 0.25, -proj.radius * 0.25, proj.radius * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawSolarAbsorptionBeams(
    ctx: CanvasRenderingContext2D,
    boss: BossState,
    pharaoh: PharaohRenderState,
    time: number,
    parallax: ParallaxRenderSnapshot
  ): void {
    const sunPos = this.pharaohBgImage
      ? this.getPharaohBackdropSunScreenPos(parallax)
      : { x: 240, y: 132 };
    const startX = sunPos.x;
    const startY = sunPos.y;
    const endX = boss.x + pharaoh.personalSunOffsetX;
    const endY = boss.y + pharaoh.personalSunOffsetY;
    const intensity = pharaoh.absorptionBeamIntensity;

    ctx.save();
    ctx.lineCap = 'round';

    // 3 sweeping sinusoidal golden energy ribbons streaming from bg sun -> boss personal sun
    for (let i = 0; i < 3; i++) {
      const midX = (startX + endX) * 0.5;
      const arcOffset = Math.sin(time * 9 + i * 2.1) * (36 + i * 16) - 22;
      const midY = (startY + endY) * 0.5 + arcOffset;

      // Outer amber glow beam
      ctx.strokeStyle = `rgba(255, 184, 54, ${0.42 * intensity})`;
      ctx.lineWidth = (22 - i * 4) * (0.65 + 0.35 * intensity);
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(midX, midY, endX, endY);
      ctx.stroke();

      // Hot cream-gold core ribbon
      ctx.strokeStyle = `rgba(255, 249, 204, ${0.82 * intensity})`;
      ctx.lineWidth = (8 - i * 1.5) * intensity;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(midX, midY, endX, endY);
      ctx.stroke();
    }

    // Animated golden energy rings racing along the siphon path
    for (let r = 0; r < 5; r++) {
      const prog = (time * 2.2 + r * 0.2) % 1;
      const inv = 1 - prog;
      const midX = (startX + endX) * 0.5;
      const midY = (startY + endY) * 0.5 - 18;
      const px = inv * inv * startX + 2 * inv * prog * midX + prog * prog * endX;
      const py = inv * inv * startY + 2 * inv * prog * midY + prog * prog * endY;
      const radius = (7 + Math.sin(prog * Math.PI) * 10) * intensity;
      ctx.fillStyle = `rgba(255, 244, 178, ${0.9 * intensity})`;
      ctx.strokeStyle = `rgba(27, 17, 10, ${0.75 * intensity})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2, radius), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawPharaohPersonalSun(
    ctx: CanvasRenderingContext2D,
    boss: BossState,
    pharaoh: PharaohRenderState,
    time: number
  ): void {
    const p = boss.config.palette;
    const sunX = pharaoh.personalSunWorldX;
    const sunY = pharaoh.personalSunWorldY;
    const pulse = pharaoh.sunFiringBeam ? 1.0 : pharaoh.personalSunPulse;
    const baseRadius = 56 * pharaoh.personalSunScale;
    const pulseScale = 1 + pulse * (0.09 + 0.05 * Math.sin(time * 18));
    const r = baseRadius * pulseScale;

    ctx.save();
    ctx.translate(sunX, sunY);

    // 1. Soft radiant golden outer aura (intensifies when charging or phase-shifting)
    const auraRadius = r * (1.52 + pulse * 0.35);
    const auraGrad = ctx.createRadialGradient(0, 0, r * 0.45, 0, 0, auraRadius);
    auraGrad.addColorStop(0, `rgba(255, 240, 140, ${0.42 + pulse * 0.3})`);
    auraGrad.addColorStop(0.55, `rgba(255, 176, 46, ${0.24 + pulse * 0.2})`);
    auraGrad.addColorStop(1, 'rgba(255, 130, 30, 0)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(0, 0, auraRadius, 0, Math.PI * 2);
    ctx.fill();

    // 2. Counter-rotating outer cartoon sun-ray halo
    ctx.save();
    ctx.rotate(-pharaoh.personalSunRotation * 0.65);
    const rayCount = 12;
    ctx.fillStyle = pulse > 0.45 ? '#fff3a1' : '#ffd24d';
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < rayCount * 2; i++) {
      const ang = (i * Math.PI) / rayCount;
      const rad = i % 2 === 0 ? r * 1.24 : r * 0.98;
      const rx = Math.cos(ang) * rad;
      const ry = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 3. Slowly rotating inner dotted halo ring
    ctx.save();
    ctx.rotate(pharaoh.personalSunRotation * 0.9);
    ctx.strokeStyle = `rgba(255, 248, 200, ${0.5 + pulse * 0.4})`;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 4. Concentric golden 1930s sun disc rings with bold black ink outline
    ctx.fillStyle = pulse > 0.55 ? '#ffcb3d' : '#f5a928';
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pulse > 0.55 ? '#ffe86b' : '#ffd652';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.74, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pulse > 0.55 ? '#ffffff' : '#fff6cc';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 5. Expanding golden power-up shockwave ring during intro growth burst
    if (pharaoh.shockwaveProgress > 0.01 && pharaoh.shockwaveProgress < 1) {
      const sp = pharaoh.shockwaveProgress;
      const waveR = r * (0.9 + sp * 3.1);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - sp);
      ctx.strokeStyle = '#fff5b8';
      ctx.lineWidth = 10 * (1 - sp * 0.65);
      ctx.beginPath();
      ctx.arc(0, 0, waveR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawBoss(
    ctx: CanvasRenderingContext2D,
    boss: BossState,
    time: number,
    pharaoh: PharaohRenderState | null,
    kitsune: KitsuneRenderState | null,
    poseidon: PoseidonRenderState | null,
    thor: ThorRenderState | null
  ): void {
    const cfg = boss.config;
    const p = cfg.palette;

    // For Pharaoh/Ra: render his moving enlarged personal sun disc strictly BEHIND his upper half!
    if (cfg.slug === 'pharaoh_pillar' && pharaoh) {
      this.drawPharaohPersonalSun(ctx, boss, pharaoh, time);
    }

    // For Kitsune: render anchored carved stone shrine pedestal & ambient foxfire wisps in world space
    if (cfg.slug === 'kitsune') {
      this.drawKitsunePedestal(ctx, p.ink);
      if (!kitsune || kitsune.useSpiritForm) {
        this.drawKitsuneAmbientWisps(ctx, boss, time);
      }
    }

    ctx.save();
    const shakeX = boss.defeated ? (Math.random() - 0.5) * 14 : boss.hitFlashTimer > 0 ? (Math.random() - 0.5) * 4 : 0;
    const shakeY = boss.defeated ? (Math.random() - 0.5) * 14 : 0;
    const effOffsetY = cfg.slug === 'kitsune' ? Math.max(-14, Math.min(8, boss.poseOffsetY * 0.45)) : boss.poseOffsetY;
    const effRotation = cfg.slug === 'kitsune' ? boss.poseRotation * 0.45 : boss.poseRotation;
    ctx.translate(boss.x + shakeX + boss.poseOffsetX, boss.y + shakeY + effOffsetY);

    const bossScale =
      cfg.slug === 'pharaoh_pillar' && pharaoh
        ? pharaoh.bossScale
        : cfg.slug === 'kitsune' && kitsune
          ? kitsune.bossScale
          : cfg.slug === 'thor' && thor
            ? thor.bossScale
            : 1;
    ctx.rotate(effRotation);
    ctx.scale(bossScale * boss.poseScaleX, bossScale * boss.poseScaleY);

    // Subtle enrage aura
    if (boss.enraged && !boss.defeated && cfg.slug !== 'kitsune' && cfg.slug !== 'poseidon' && cfg.slug !== 'thor') {
      const pulse = 0.5 + 0.5 * Math.sin(time * 12);
      ctx.save();
      ctx.fillStyle = `rgba(255, 78, 38, ${0.14 + pulse * 0.14})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 128 + pulse * 10, 185 + pulse * 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const flash = boss.hitFlashTimer > 0;
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    switch (cfg.slug) {
      case 'pharaoh_pillar':
        this.drawPharaohPillarBoss(ctx, boss, time, flash, pharaoh);
        break;
      case 'kitsune':
        this.drawKitsuneBoss(ctx, boss, time, flash, kitsune);
        break;
      case 'poseidon':
        this.drawPoseidonBoss(ctx, boss, time, flash, poseidon);
        break;
      case 'thor':
        this.drawThorBoss(ctx, boss, time, flash, thor);
        break;
    }

    // Pulsing weak-point indicator ring so player clearly spots the crit zone (auto-scales with bossScale!)
    const inTransition =
      (pharaoh && pharaoh.phaseState === 'PHASE2_ABSORB') ||
      (kitsune && kitsune.state === 'TRANSITIONING') ||
      (poseidon && poseidon.state === 'AWAKENING') ||
      (thor && thor.state === 'TRANSITIONING');
    if (!boss.defeated && !inTransition) {
      const wp = cfg.weakPointOffset;
      const wpPulse = 0.5 + 0.5 * Math.sin(time * 9);
      const drawR = wp.radius * (0.94 + wpPulse * 0.08);
      ctx.save();
      ctx.translate(wp.x, wp.y);
      // Translucent electric-blue head crit zone wash so the full weak-point area is unmistakably clear
      ctx.fillStyle =
        boss.weakPointFlashTimer > 0 ? 'rgba(255, 255, 255, 0.28)' : 'rgba(62, 224, 255, 0.13)';
      ctx.beginPath();
      ctx.arc(0, 0, drawR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = boss.weakPointFlashTimer > 0 ? '#ffffff' : '#4ee8ff';
      ctx.lineWidth = 3.4;
      ctx.globalAlpha = 0.62 + wpPulse * 0.34;
      ctx.beginPath();
      ctx.arc(0, 0, drawR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // Render Phase 2 Kitsune shootable glowing spirit-flame tail-tips in world space
    if (cfg.slug === 'kitsune' && kitsune && kitsune.state === 'PHASE_2' && !boss.defeated) {
      this.drawKitsuneTailTips(ctx, kitsune, p.ink, time);
    }
  }

  /** Blends a #rrggbb hex color partially toward white for a subtle, readable damage hit-flash. */
  private mixWithWhite(hex: string, amount: number): string {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return hex;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const nr = Math.round(r + (255 - r) * amount);
    const ng = Math.round(g + (255 - g) * amount);
    const nb = Math.round(b + (255 - b) * amount);
    return `rgb(${nr}, ${ng}, ${nb})`;
  }

  /**
   * BOSS #1: PHARAOH PILLAR — Flying 1930s cartoon Ancient Pharaoh / Golden Colossus
   * Dynamically switches between 5 custom-drawn attack pose sprites + rubber-hose VFX!
   */
  private drawPharaohPillarBoss(
    ctx: CanvasRenderingContext2D,
    boss: BossState,
    time: number,
    flash: boolean,
    pharaoh: PharaohRenderState | null
  ): void {
    const p = boss.config.palette;
    const spritePose: PharaohSpritePose = pharaoh ? pharaoh.spritePose : 'idle';
    const tailSpeedBoost = spritePose === 'roar' || spritePose === 'beam' ? 1.55 : spritePose === 'idle' ? 1 : 1.3;
    const tailPhase = (pharaoh ? pharaoh.genieTailPhase : time) * tailSpeedBoost;

    // 0. Back-layer golden power aura during Solar Channeling (`beam`) or Awakening Roar (`roar`)
    if (spritePose === 'beam' || spritePose === 'roar') {
      const pulse = 0.55 + 0.45 * Math.sin(time * 20);
      ctx.save();
      const auraR = spritePose === 'roar' ? 170 + pulse * 26 : 150 + pulse * 18;
      const grad = ctx.createRadialGradient(-25, -18, 22, -25, -18, auraR);
      grad.addColorStop(0, `rgba(255, 240, 140, ${0.42 + pulse * 0.22})`);
      grad.addColorStop(0.55, `rgba(255, 168, 42, ${0.22 + pulse * 0.14})`);
      grad.addColorStop(1, 'rgba(255, 110, 20, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(-25, -18, auraR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 1. ANIMATED GENIE MIST / SMOKE TAIL BELOW SCALLOPED SKIRT HEM (NO LEGS!)
    this.drawPharaohGenieTail(ctx, tailPhase, p.ink, flash);

    // 2. CRISP 1930s CARTOON UPPER-HALF PHARAOH POSE SPRITE (falls back to idle if still loading)
    const activePose: PharaohSpritePose = this.pharaohPoseSprites[spritePose] ? spritePose : 'idle';
    const spriteImg = this.pharaohPoseSprites[activePose];
    if (spriteImg) {
      const spec = PHARAOH_POSE_SPECS[activePose];
      const flashCanvas = this.pharaohPoseFlashCanvases[activePose];

      ctx.drawImage(spriteImg, spec.dx, spec.dy, spec.drawW, spec.drawH);
      if (flash && flashCanvas) {
        const flashAlpha = 0.26 * Math.min(1, boss.hitFlashTimer / 0.065);
        ctx.save();
        ctx.globalAlpha = flashAlpha;
        ctx.drawImage(flashCanvas, spec.dx, spec.dy, spec.drawW, spec.drawH);
        ctx.restore();
      }

      // 3. POSE-SPECIFIC 1930s CARTOON ACTION VFX OVERLAYS!
      {
        // 3a. Golden Khopesh Crescent Slash Smear when unleashing Scarab Volley!
        if (boss.slashArcTimer > 0) {
          const prog = 1 - boss.slashArcTimer / 0.34;
          const alpha = Math.max(0, 1 - prog);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(-155, 18);
          ctx.rotate(-0.32 + prog * 0.55);
          ctx.fillStyle = '#fff5b8';
          ctx.strokeStyle = p.ink;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(0, 0, 112 + prog * 18, Math.PI * 0.62, Math.PI * 1.48);
          ctx.arc(24, 6, 86 + prog * 14, Math.PI * 1.46, Math.PI * 0.64, true);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        // 3b. Golden Spear-Tip Command Glint & Shock Ring on Pillar / Blade / Rocket Command!
        if (boss.spearGlintTimer > 0 && activePose === 'summon') {
          const prog = 1 - boss.spearGlintTimer / 0.32;
          const alpha = Math.max(0, 1 - prog);
          const tipX = -238;
          const tipY = 14;
          ctx.save();
          ctx.translate(tipX, tipY);
          ctx.globalAlpha = alpha;

          // Expanding command ring
          ctx.strokeStyle = '#ffe56b';
          ctx.lineWidth = 4 * alpha;
          ctx.beginPath();
          ctx.arc(0, 0, 14 + prog * 42, 0, Math.PI * 2);
          ctx.stroke();

          // Rotating 4-point cartoon glint star
          ctx.rotate(prog * 1.4);
          ctx.fillStyle = '#fffce0';
          ctx.strokeStyle = p.ink;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            const r = i % 2 === 0 ? 28 * (1 - prog * 0.4) : 8 * (1 - prog * 0.4);
            if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        // 3c. Roar Sonic Wave Arcs radiating from Pharaoh's open beak during Solar Awakening / Battle Cry!
        if (activePose === 'roar') {
          ctx.save();
          ctx.translate(-56, -26);
          for (let r = 0; r < 2; r++) {
            const cycle = (time * 3.1 + r * 0.5) % 1;
            const alpha = (1 - cycle) * 0.8;
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = r === 0 ? '#ffe56b' : '#ff8c38';
            ctx.lineWidth = 4.5 * (1 - cycle * 0.4);
            ctx.beginPath();
            ctx.arc(0, 0, 26 + cycle * 74, Math.PI * 0.68, Math.PI * 1.32);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 3d. Solar Channel Sparkles around raised weapons during Sun Ray beam!
        if (activePose === 'beam') {
          const pulse = 0.5 + 0.5 * Math.sin(time * 24);
          ctx.save();
          ctx.fillStyle = `rgba(255, 245, 168, ${0.45 + pulse * 0.45})`;
          ctx.strokeStyle = p.ink;
          ctx.lineWidth = 2;
          const sparklePts = [
            { x: -108, y: -96 },
            { x: 42, y: -102 },
          ];
          for (let s = 0; s < sparklePts.length; s++) {
            const pt = sparklePts[s];
            ctx.save();
            ctx.translate(pt.x, pt.y);
            ctx.rotate(time * 8 * (s === 0 ? 1 : -1));
            const rad = 11 + pulse * 6;
            ctx.beginPath();
            for (let i = 0; i < 8; i++) {
              const a = (i * Math.PI) / 4;
              const rr = i % 2 === 0 ? rad : rad * 0.35;
              if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
              else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
          ctx.restore();
        }

        // 3e. Subtle glowing charge flare on forehead/eyes when winding up a volley!
        if (boss.pose === 'volley_windup') {
          const wp = boss.config.weakPointOffset;
          const glowPulse = 0.55 + 0.45 * Math.sin(time * 32);
          ctx.save();
          ctx.fillStyle = `rgba(255, 224, 92, ${0.45 * glowPulse})`;
          ctx.beginPath();
          ctx.arc(wp.x, wp.y, 18 + glowPulse * 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      return;
    }

    // Lightweight procedural fallback while sprite PNGs finish loading on frame 0
    const gold = flash ? this.mixWithWhite(p.bossPrimary, 0.28) : p.bossPrimary;
    const obsidian = flash ? this.mixWithWhite('#1b263d', 0.28) : '#1b263d';
    ctx.fillStyle = obsidian;
    ctx.beginPath();
    ctx.ellipse(-24, 16, 48, 66, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.arc(-32, -48, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  /**
   * Layered sine-wave Bezier genie mist/smoke tail curling below Pharaoh's waist/skirt (no legs!)
   */
  private drawPharaohGenieTail(
    ctx: CanvasRenderingContext2D,
    tailPhase: number,
    ink: string,
    flash: boolean
  ): void {
    const cx = -24; // Centered directly under the sprite's waist belt & golden scalloped skirt
    const topY = 104;
    const sway1 = Math.sin(tailPhase * 2.3) * 18;
    const sway2 = Math.sin(tailPhase * 2.3 - 1.25) * 28;
    const sway3 = Math.sin(tailPhase * 2.3 - 2.4) * 34;

    ctx.save();
    ctx.translate(cx, topY);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Outer dark navy/indigo curling mist body with bold black ink outline
    ctx.fillStyle = flash ? this.mixWithWhite('#161f38', 0.26) : '#161f38';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-48, 0);
    ctx.bezierCurveTo(
      -52 + sway1 * 0.5,
      36,
      -28 + sway2,
      62,
      14 + sway3,
      98
    );
    ctx.bezierCurveTo(
      38 + sway3 * 0.9,
      86,
      24 + sway2 * 0.85,
      62,
      40 + sway1 * 0.55,
      32
    );
    ctx.bezierCurveTo(50, 18, 50, 8, 44, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner mid-indigo mist layer for 1930s volumetric depth
    ctx.fillStyle = flash ? this.mixWithWhite('#263761', 0.26) : '#263761';
    ctx.beginPath();
    ctx.moveTo(-30, 8);
    ctx.bezierCurveTo(
      -30 + sway1 * 0.6,
      34,
      -10 + sway2 * 0.9,
      56,
      12 + sway3 * 0.88,
      86
    );
    ctx.bezierCurveTo(
      20 + sway2 * 0.7,
      58,
      22 + sway1 * 0.5,
      32,
      26,
      8
    );
    ctx.closePath();
    ctx.fill();

    // Animated golden rim swirl ribbons wrapping around the curling mist tail
    ctx.strokeStyle = flash ? this.mixWithWhite('#f5b83d', 0.26) : '#f5b83d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-34, 24);
    ctx.bezierCurveTo(
      -12 + sway1,
      36,
      26 + sway1 * 0.6,
      38,
      30 + sway1 * 0.4,
      50
    );
    ctx.stroke();

    ctx.strokeStyle = flash ? this.mixWithWhite('#ffe58f', 0.26) : '#ffe58f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-16 + sway1 * 0.5, 50);
    ctx.bezierCurveTo(
      -4 + sway2,
      62,
      24 + sway2 * 0.7,
      66,
      18 + sway3 * 0.7,
      80
    );
    ctx.stroke();

    // Floating cartoon golden sand-ember wisps rising along the genie tail
    for (let i = 0; i < 4; i++) {
      const cycle = (tailPhase * 0.9 + i * 0.25) % 1;
      const ex =
        -20 +
        i * 13 +
        Math.sin(tailPhase * 3.2 + i * 1.7) * 14 +
        sway2 * cycle * 0.35;
      const ey = 84 - cycle * 62;
      const er = (1 - cycle) * 4.2 + 1.5;
      ctx.fillStyle = i % 2 === 0 ? '#ffe58f' : '#ffad33';
      ctx.beginPath();
      ctx.arc(ex, ey, er, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Renders Pharaoh's 3 floating detached Rocket Hands:
   * - idleOnly = true: renders IDLE_FLOAT hands behind/beside boss
   * - idleOnly = false: renders AIMING telegraph lines + charging arms & ROCKET_FLYING flaming arms in foreground
   */
  private drawPharaohRocketHands(
    ctx: CanvasRenderingContext2D,
    pharaoh: PharaohRenderState,
    ink: string,
    time: number,
    idleOnly: boolean
  ): void {
    for (let i = 0; i < pharaoh.rocketHands.length; i++) {
      const hand = pharaoh.rocketHands[i];
      if (hand.state === 'RESPAWNING') continue;
      if (idleOnly && hand.state !== 'IDLE_FLOAT') continue;
      if (!idleOnly && hand.state === 'IDLE_FLOAT') continue;

      // Small lock-on warning emblem right beside aiming rocket (trajectory line removed)
      if (hand.state === 'AIMING') {
        const pulse = 0.5 + 0.5 * Math.sin(time * 32);
        const dirX = -Math.cos(hand.rotation);
        const dirY = -Math.sin(hand.rotation);
        const warnX = Math.max(40, Math.min(VIRTUAL_WIDTH - 40, hand.x + dirX * 52 * hand.scale));
        const warnY = Math.max(36, Math.min(VIRTUAL_HEIGHT - 56, hand.y + dirY * 52 * hand.scale));
        ctx.save();
        ctx.fillStyle = hand.guided ? '#2ff5e1' : hand.aimLocked ? '#ff6a2b' : '#ffe052';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(warnX, warnY, 10 + pulse * 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = ink;
        ctx.font = 'bold 15px Bangers, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(hand.guided ? '◎' : '!', warnX, warnY + 1);
        ctx.restore();
      }

      this.drawSingleRocketHand(ctx, hand, ink, time);

      // Show crisp mini cartoon HP bar above flying guided rockets
      if (hand.state === 'ROCKET_FLYING') {
        const hpRatio = Math.max(0, Math.min(1, hand.hp / Math.max(1, hand.maxHp)));
        const barW = 38;
        const barH = 6;
        const barX = hand.x - barW * 0.5;
        const barY = hand.y - 28 * hand.scale;
        ctx.save();
        ctx.fillStyle = 'rgba(27, 17, 10, 0.7)';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(barX, barY, barW, barH, 3);
        ctx.fill();
        ctx.fillStyle = hpRatio > 0.4 ? '#ffe55c' : '#ff6b35';
        if (hpRatio > 0) {
          ctx.beginPath();
          ctx.roundRect(barX + 1, barY + 1, (barW - 2) * hpRatio, barH - 2, 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.roundRect(barX, barY, barW, barH, 3);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawSingleRocketHand(
    ctx: CanvasRenderingContext2D,
    hand: RocketHandEntity,
    ink: string,
    time: number
  ): void {
    const isHit = hand.hitFlashTimer > 0;
    const isAiming = hand.state === 'AIMING';
    const isFlying = hand.state === 'ROCKET_FLYING';
    const popScale = hand.state === 'IDLE_FLOAT' ? 0.35 + 0.65 * hand.materializeProgress : 1;
    const sc = hand.scale * popScale;

    ctx.save();
    const jitterX = isAiming ? (Math.random() - 0.5) * 4 : 0;
    const jitterY = isAiming ? (Math.random() - 0.5) * 4 : 0;
    ctx.translate(hand.x + jitterX, hand.y + jitterY);
    ctx.rotate(hand.rotation);
    ctx.scale(sc, sc);

    // When idling behind the boss, draw the exact sliced 1930s cartoon arm sprite!
    const armSprite = this.pharaohArmSprites[hand.slotIndex];
    if (hand.state === 'IDLE_FLOAT' && armSprite) {
      const spriteScale = 0.31;
      const sw = armSprite.naturalWidth * spriteScale;
      const sh = armSprite.naturalHeight * spriteScale;
      ctx.drawImage(armSprite, -sw * 0.5, -sh * 0.5, sw, sh);
      ctx.restore();
      return;
    }

    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1. LAYERED CARTOON FLAME JETS shooting out of the detached golden cuff when ROCKET_FLYING!
    if (isFlying) {
      const flicker = Math.sin(hand.flamePhase) * 9;
      const flicker2 = Math.cos(hand.flamePhase * 1.35) * 6;

      // Outer cartoon flame (electric turquoise for guided seeker, fiery orange-red for straight rockets!)
      ctx.fillStyle = hand.guided ? '#18d4c8' : '#ff5a1f';
      ctx.beginPath();
      ctx.moveTo(28, -12);
      ctx.quadraticCurveTo(58 + flicker * 0.5, -18, 86 + flicker, 0);
      ctx.quadraticCurveTo(58 + flicker * 0.5, 18, 28, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Middle bright flame
      ctx.fillStyle = hand.guided ? '#94fff6' : '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(29, -8);
      ctx.quadraticCurveTo(50, -11, 68 + flicker2, 0);
      ctx.quadraticCurveTo(50, 11, 29, 8);
      ctx.closePath();
      ctx.fill();

      // Hot white inner core
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(30, -4.5);
      ctx.quadraticCurveTo(42, -5.5, 50 + flicker2 * 0.5, 0);
      ctx.quadraticCurveTo(42, 5.5, 30, 4.5);
      ctx.closePath();
      ctx.fill();
    }

    // 2. TELEGRAPH CHARGE GLOW AT DETACHED CUFF WHEN AIMING
    if (isAiming) {
      const glowPulse = 0.65 + 0.35 * Math.sin(time * 28);
      ctx.save();
      ctx.fillStyle = hand.guided
        ? `rgba(47, 245, 225, ${0.52 * glowPulse})`
        : `rgba(255, 165, 38, ${0.48 * glowPulse})`;
      ctx.beginPath();
      ctx.arc(30, 0, 22 + glowPulse * 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. 1930s RUBBER-HOSE DARK OBSIDIAN ARM BODY (pointing left)
    const armFill = isHit ? '#ffffff' : '#1b263d';
    const goldFill = isHit ? '#ffffff' : isAiming ? '#ffbe3d' : '#f2b738';
    const goldLight = isHit ? '#ffffff' : '#ffe58f';

    ctx.fillStyle = armFill;
    ctx.beginPath();
    ctx.roundRect(-24, -10, 52, 20, 10);
    ctx.fill();
    ctx.stroke();

    // Subtle cartoon muscle/arm highlight
    if (!isHit) {
      ctx.fillStyle = '#2d4066';
      ctx.beginPath();
      ctx.roundRect(-16, -6, 34, 5, 3);
      ctx.fill();
    }

    // 4. DETACHED GOLDEN THRUSTER / SHOULDER CUFF (right end)
    ctx.fillStyle = goldFill;
    ctx.beginPath();
    ctx.ellipse(26, 0, 11, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isAiming || isFlying ? '#fff4b8' : goldLight;
    ctx.beginPath();
    ctx.ellipse(29, 0, 5.5, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 5. GOLDEN WRIST BRACER (near left fist)
    ctx.fillStyle = goldFill;
    ctx.beginPath();
    ctx.roundRect(-22, -12, 11, 24, 4);
    ctx.fill();
    ctx.stroke();

    // 6. EXPRESSIVE 1930s CARTOON FIST / POINTING ROCKET HAND (left end)
    ctx.fillStyle = armFill;
    if (isFlying || isAiming) {
      // Aerodynamic clenched rocket punch fist pointing straight left!
      ctx.beginPath();
      ctx.roundRect(-42, -11, 22, 22, 9);
      ctx.fill();
      ctx.stroke();
      // Knuckle ridges & tucked thumb
      ctx.beginPath();
      ctx.moveTo(-36, -5);
      ctx.lineTo(-27, -5);
      ctx.moveTo(-36, 1);
      ctx.lineTo(-27, 1);
      ctx.moveTo(-36, 6);
      ctx.lineTo(-27, 6);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-30, -10, 7, 4.5, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Expressive mystical floating gesturing hand when idling
      ctx.beginPath();
      ctx.arc(-28, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Extended cartoon fingers
      ctx.beginPath();
      ctx.roundRect(-45, -7, 18, 6, 3);
      ctx.roundRect(-43, 1, 16, 6, 3);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * KITSUNE CARVED SHRINE PEDESTAL: Anchored solidly at the bottom-right beneath Kitsune's paws,
   * featuring stepped stone moldings, carved spiral scroll reliefs, and a central sakura medallion.
   */
  private drawKitsunePedestal(ctx: CanvasRenderingContext2D, ink: string): void {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = ink;

    const leftX = 576;
    const topY = 456;
    const width = VIRTUAL_WIDTH - leftX + 20;

    // 1. Main carved stone frieze body
    const bodyGrad = ctx.createLinearGradient(0, topY + 22, 0, VIRTUAL_HEIGHT + 8);
    bodyGrad.addColorStop(0, '#c8c0b3');
    bodyGrad.addColorStop(0.55, '#a89f92');
    bodyGrad.addColorStop(1, '#7a7268');
    ctx.fillStyle = bodyGrad;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.rect(leftX + 18, topY + 20, width - 18, VIRTUAL_HEIGHT - topY - 12);
    ctx.fill();
    ctx.stroke();

    // Recessed ornamental relief panel
    ctx.fillStyle = '#999083';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.rect(leftX + 28, topY + 28, width - 38, 44);
    ctx.fill();
    ctx.stroke();

    // Central carved sakura flower medallion (matching reference pedestal centerpiece)
    const medX = 768;
    const medY = topY + 50;
    ctx.fillStyle = '#cfc7ba';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(medX, medY, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#bfb6a8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(medX, medY, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 5-petal carved sakura blossom
    ctx.fillStyle = '#ddd5c8';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) {
      const ang = (i * Math.PI * 2) / 5 - Math.PI / 2;
      ctx.save();
      ctx.translate(medX + Math.cos(ang) * 6.5, medY + Math.sin(ang) * 6.5);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.2, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#8b8175';
    ctx.beginPath();
    ctx.arc(medX, medY, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Symmetrical carved cloud-scroll filigree flanking left and right of medallion
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(medX + dir * 24, medY);
      ctx.scale(dir, 1);

      // Primary scroll wave
      ctx.fillStyle = '#cbc3b6';
      ctx.beginPath();
      ctx.moveTo(4, 14);
      ctx.bezierCurveTo(22, 16, 36, -14, 58, -10);
      ctx.bezierCurveTo(72, -8, 74, 8, 60, 12);
      ctx.bezierCurveTo(50, 14, 46, 4, 54, 1);
      ctx.stroke();

      // Secondary outer scroll curl
      ctx.beginPath();
      ctx.moveTo(68, 12);
      ctx.bezierCurveTo(88, 14, 98, -14, 120, -8);
      ctx.bezierCurveTo(132, -4, 130, 10, 118, 11);
      ctx.stroke();

      // Subtle inner swirl accent
      ctx.beginPath();
      ctx.arc(28, -3, 7, 0.3, Math.PI * 1.65);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Stepped upper molding lip
    ctx.fillStyle = '#b9b1a4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.rect(leftX + 10, topY + 11, width - 10, 11);
    ctx.fill();
    ctx.stroke();

    // 3. Top overhanging moonlit cornice slab
    const slabGrad = ctx.createLinearGradient(0, topY, 0, topY + 13);
    slabGrad.addColorStop(0, '#e3ddd4');
    slabGrad.addColorStop(1, '#bbb3a5');
    ctx.fillStyle = slabGrad;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(leftX, topY, width, 13, 2);
    ctx.fill();
    ctx.stroke();

    // Moonlit highlight edge along the top cornice
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(leftX + 4, topY + 2.5);
    ctx.lineTo(VIRTUAL_WIDTH, topY + 2.5);
    ctx.stroke();

    // 4. Heavy bottom stone plinth base
    ctx.fillStyle = '#8b8377';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.rect(leftX + 6, topY + 72, width - 6, 18);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  /**
   * KITSUNE AMBIENT FOXFIRE WISPS: Mystical floating magenta-pink spirit flames hovering around Kitsune.
   */
  private drawKitsuneAmbientWisps(ctx: CanvasRenderingContext2D, boss: BossState, time: number): void {
    const wisps: Array<{ x: number; y: number; r: number; speed: number; phase: number }> = [
      { x: 545, y: 112, r: 9.5, speed: 2.1, phase: 0.4 },
      { x: 678, y: 66, r: 7.5, speed: 2.5, phase: 1.8 },
      { x: 808, y: 74, r: 9.0, speed: 1.9, phase: 3.1 },
      { x: 936, y: 122, r: 8.5, speed: 2.3, phase: 4.4 },
      { x: 560, y: 368, r: 10.5, speed: 2.0, phase: 2.3 },
    ];

    const energyBoost = boss.pose !== 'idle' || boss.enraged ? 1.28 : 1.0;

    ctx.save();
    for (const w of wisps) {
      const wx = w.x + Math.sin(time * (w.speed * 0.7) + w.phase) * 7;
      const wy = w.y + Math.cos(time * w.speed + w.phase) * 11;
      const flicker = 0.88 + 0.16 * Math.sin(time * 9.5 + w.phase * 3);
      const r = w.r * flicker * energyBoost;

      // Soft magenta outer spirit glow
      const glow = ctx.createRadialGradient(wx, wy, 1, wx, wy, r * 3.1);
      glow.addColorStop(0, 'rgba(255, 190, 245, 0.85)');
      glow.addColorStop(0.38, 'rgba(245, 78, 212, 0.48)');
      glow.addColorStop(1, 'rgba(180, 35, 180, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(wx, wy, r * 3.1, 0, Math.PI * 2);
      ctx.fill();

      // Animated rising teardrop flame silhouette
      const tipSway = Math.sin(time * 7 + w.phase) * 3;
      ctx.fillStyle = '#ff6de0';
      ctx.beginPath();
      ctx.moveTo(wx, wy + r * 0.9);
      ctx.bezierCurveTo(wx - r * 0.95, wy + r * 0.5, wx - r * 0.65, wy - r * 0.5, wx + tipSway, wy - r * 1.45);
      ctx.bezierCurveTo(wx + r * 0.65, wy - r * 0.5, wx + r * 0.95, wy + r * 0.5, wx, wy + r * 0.9);
      ctx.closePath();
      ctx.fill();

      // Luminous white core
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(wx, wy + r * 0.15, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * BOSS #2: KITSUNE — Nine-Tailed White Fox Spirit of the Moonlit Shrine.
   * Renders the clean custom sprite (lantern & body tattoos removed; ornate pink tail swirls preserved)
   * with grounded paw-anchored breathing, hit-flash silhouette, and mystic eye/aura polish.
   */
  private drawKitsuneBoss(
    ctx: CanvasRenderingContext2D,
    boss: BossState,
    time: number,
    flash: boolean,
    kitsune: KitsuneRenderState | null
  ): void {
    const attacking = boss.pose !== 'idle';
    const isCharging = boss.telegraphTimer > 0;
    const isRoaring = boss.pose === 'roar';
    const isSpirit = kitsune ? kitsune.useSpiritForm : false;
    const howlTilt = kitsune ? kitsune.howlTilt : 0;
    const lanternGlow = kitsune ? kitsune.lanternGlow : 0;
    const lanternAlpha = kitsune ? kitsune.lanternAlpha : 1;
    const lanternScale = kitsune ? kitsune.lanternScale : 1;
    const lanternAbsorb = kitsune ? kitsune.lanternAbsorbIntensity : 0;
    const shockwave = kitsune ? kitsune.shockwaveProgress : 0;
    const bitePhase = kitsune ? kitsune.bitePhase : 'idle';
    const biteProgress = kitsune ? kitsune.biteProgress : 0;
    const biteLungeX = kitsune ? kitsune.biteLungeX : 0;
    const animState = kitsune ? kitsune.animState : 'IDLE';
    const moonCastProgress = kitsune ? kitsune.moonCastProgress : 0;
    const moonCastRingRadius = kitsune ? kitsune.moonCastRingRadius : 0;
    const eyeFlash = kitsune ? kitsune.eyeFlashIntensity : 0;
    const ink = '#000000';

    // 0. Dedicated Kitsune Animation State Machine kinematics
    // (IDLE hover + swaying tails, MOON_CAST tail halo + paw raise, ORB_LASER_STANCE lean back + fan tails,
    //  PHASE_2_TRANSITION spirit flame burst, HIT_FLASH crisp 80ms white silhouette)
    const idleFreq = isSpirit ? 4.4 : 3.2;
    const idleWave = Math.sin(time * idleFreq);
    const swayWave = Math.sin(time * (isSpirit ? 2.6 : 1.9));

    const chargeAmt = isCharging ? Math.min(1, boss.mouthOpenAmount + 0.35) : 0;
    const lungeAmt =
      attacking && !isCharging && !isRoaring
        ? Math.sin(Math.min(1, boss.poseTimer / Math.max(0.15, boss.poseDuration)) * Math.PI)
        : 0;
    const roarAmt = isRoaring ? Math.sin(Math.min(1, boss.poseTimer / Math.max(0.2, boss.poseDuration)) * Math.PI) : 0;
    const recoilAmt = boss.hitFlashTimer > 0 ? Math.min(1, boss.hitFlashTimer / 0.08) : 0;
    const biteSnapTilt = bitePhase === 'snap' ? -0.14 : bitePhase === 'telegraph' ? 0.11 : 0;

    // Dedicated state-driven posture channels
    const isMoonCast = animState === 'MOON_CAST' || moonCastProgress > 0;
    const isOrbStance = animState === 'ORB_LASER_STANCE';
    const isPhase2Trans = animState === 'PHASE_2_TRANSITION';

    const stateTilt = isOrbStance
      ? 0.095 + Math.sin(time * 9) * 0.015 // Leans back proudly while firing sequential orbs
      : isMoonCast
        ? -0.04 * Math.sin(moonCastProgress * Math.PI)
        : isPhase2Trans
          ? 0.14
          : 0;
    const stateOffsetX = isOrbStance ? 14 : isMoonCast ? -8 * Math.sin(moonCastProgress * Math.PI) : 0;
    const stateHoverY = Math.sin(time * (isSpirit ? 3.4 : 2.5)) * (isSpirit ? 9 : 5.5);

    const scaleY =
      1 +
      idleWave * (isSpirit ? 0.035 : 0.025) -
      chargeAmt * 0.055 +
      lungeAmt * 0.03 +
      roarAmt * 0.045 -
      recoilAmt * 0.025 +
      (isMoonCast ? Math.sin(moonCastProgress * Math.PI) * 0.04 : 0) +
      (bitePhase === 'telegraph' ? -0.05 : bitePhase === 'snap' ? 0.04 : 0);
    const scaleX =
      1 -
      idleWave * (isSpirit ? 0.025 : 0.02) +
      chargeAmt * 0.045 -
      lungeAmt * 0.02 +
      recoilAmt * 0.028 +
      (bitePhase === 'snap' ? 0.08 : 0);
    const bodyTilt =
      howlTilt * 0.2 + stateTilt + roarAmt * 0.1 + chargeAmt * 0.06 - lungeAmt * 0.08 + biteSnapTilt + swayWave * 0.022;
    const bodyOffsetX = chargeAmt * 8 - lungeAmt * 16 + biteLungeX + recoilAmt * 5 + swayWave * 3 + stateOffsetX;
    const bodyOffsetY = stateHoverY - Math.abs(idleWave) * 2.5;

    // Reactive pendulum lantern sway (Phase 1)
    const baseLanternSway = kitsune ? kitsune.lanternSway : Math.sin(time * 2.4) * 0.08;
    const lanternSway = baseLanternSway + Math.sin(time * 4.2) * 0.07 + lungeAmt * 0.22 - chargeAmt * 0.14 + recoilAmt * 0.16;

    // 1. Compute articulated wind-driven + attack-choreographed tails (5 in Phase 1, 9 in Phase 2)
    const computedTails = this.computeKitsuneTails(boss, kitsune, time, isSpirit);

    // 2. Paw-anchored posture transform (tails are anchored right inside so roots stay locked to spine/haunch!)
    const drawW = 365;
    const drawH = 384;
    const dx = -172;
    const dy = -205;
    const pivotY = 170;

    ctx.save();
    ctx.translate(bodyOffsetX, pivotY + bodyOffsetY);
    ctx.rotate(bodyTilt);
    ctx.scale(scaleX, scaleY);
    ctx.translate(0, -pivotY);

    // 2a. Back-layer animated tails (tucked cleanly behind Kitsune's ink-outlined back & spine!)
    this.drawKitsuneTailLayer(ctx, computedTails, 'back', isSpirit, flash, time);

    // Choose Phase 1 Guardian sprite vs Phase 2 9-Tailed Spirit Kitsune sprite (tailless body sprites!)
    const activeSprite = isSpirit
      ? this.kitsuneBodySprite
      : (this.kitsunePhase1Sprite ?? this.kitsuneBodySprite);
    const activeFlash = isSpirit
      ? this.kitsuneBodyFlashCanvas
      : (this.kitsunePhase1FlashCanvas ?? this.kitsuneBodyFlashCanvas);

    if (activeSprite) {
      ctx.drawImage(activeSprite, dx, dy, drawW, drawH);
      if (flash && activeFlash) {
        // Subtle translucent white tint on damage so Kitsune's artwork stays clearly readable
        const flashAlpha = 0.25 * Math.min(1, boss.hitFlashTimer / 0.065);
        ctx.save();
        ctx.globalAlpha = flashAlpha;
        ctx.drawImage(activeFlash, dx, dy, drawW, drawH);
        ctx.restore();
      }
    } else {
      const baseFallback = isSpirit ? boss.config.palette.bossPrimary : '#6e7685';
      ctx.fillStyle = flash ? this.mixWithWhite(baseFallback, 0.26) : baseFallback;
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 10, 95, 145, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 2b. Foreground-layer tails & forward-whipping attack tails (wrapping past lower haunch / lashing forward!)
    this.drawKitsuneTailLayer(ctx, computedTails, 'front', isSpirit, flash, time);

    // 3. Flat-shaded crisp eye flash (bright cyan/magenta during ORB_LASER_STANCE or attacks — NO blurry radial gradients!)
    {
      const eyeX = -124;
      const eyeY = -104;
      const isCyanFrame = Math.floor(time * 24) % 2 === 0;
      if (isOrbStance || eyeFlash > 0.08) {
        const flashR = 9 + eyeFlash * 6;
        ctx.save();
        ctx.translate(eyeX, eyeY);
        // Crisp 4-point flat vector eye gleam star
        ctx.fillStyle = isCyanFrame ? '#47f3ff' : '#ff4fd8';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          const r = i % 2 === 0 ? flashR * 1.55 : flashR * 0.48;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (isSpirit || attacking || isCharging) {
        ctx.save();
        ctx.translate(eyeX, eyeY);
        ctx.fillStyle = isSpirit ? '#ff4fd8' : '#ffe45e';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 7.5, 4.5, -0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-1, -0.5, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 3.25. MOON_CAST animation: raised paws together + crisp inward-snapping ink ring + materializing smooth moon!
    if (isMoonCast) {
      this.drawKitsuneMoonCastPawsAndRing(ctx, moonCastProgress, moonCastRingRadius, isSpirit);
    }

    // 3.5. Animated Jaw Telegraph Vortex / Foxfire Attack Burst / Howl Sound-Wave Rings!
    if (chargeAmt > 0.05 || lungeAmt > 0.25) {
      const jx = -146;
      const jy = -86;
      const intensity = Math.max(chargeAmt, lungeAmt * 0.85);
      ctx.save();
      ctx.translate(jx, jy);
      ctx.rotate(time * 9);
      const r = 14 + intensity * 22 + Math.sin(time * 28) * 3;
      const jGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
      jGrad.addColorStop(0, 'rgba(255, 252, 235, 0.95)');
      jGrad.addColorStop(0.5, isSpirit ? 'rgba(255, 92, 214, 0.72)' : 'rgba(255, 186, 82, 0.65)');
      jGrad.addColorStop(1, 'rgba(255, 80, 200, 0)');
      ctx.fillStyle = jGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Spinning energy arcs converging into the jaw
      ctx.strokeStyle = isSpirit ? 'rgba(255, 210, 250, 0.85)' : 'rgba(255, 235, 160, 0.8)';
      ctx.lineWidth = 2.5;
      for (let a = 0; a < 3; a++) {
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.75, a * 2.1, a * 2.1 + 0.9);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (howlTilt > 0.15 || roarAmt > 0.15) {
      const hAmt = Math.max(howlTilt, roarAmt);
      ctx.save();
      ctx.translate(-140, -108);
      for (let r = 0; r < 2; r++) {
        const wave = (time * 2.6 + r * 0.5) % 1;
        ctx.globalAlpha = (1 - wave) * 0.65 * hAmt;
        ctx.strokeStyle = isSpirit ? '#ff9ee8' : '#ffe8a3';
        ctx.lineWidth = 4 * (1 - wave * 0.5);
        ctx.beginPath();
        ctx.arc(0, 0, 18 + wave * 82, Math.PI * 0.65, Math.PI * 1.45);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3.75. Proximity Wolf Bite Fang Glint (telegraph) & Cartoon Snapping Jaws Chomp Arc (snap)!
    if (bitePhase === 'telegraph') {
      ctx.save();
      ctx.translate(-158, -82);
      const glint = 0.5 + 0.5 * Math.sin(time * 40);
      ctx.fillStyle = '#fff9d6';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.4;
      const rOuter = 18 + glint * 8;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? rOuter : 5;
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (bitePhase === 'snap') {
      ctx.save();
      ctx.translate(-186, -80);
      const jawGap = Math.max(0, (1 - biteProgress) * 34);
      const alpha = Math.max(0, 1 - biteProgress * 0.65);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3.2;

      // Upper row of sharp 1930s cartoon wolf fangs snapping downward
      ctx.beginPath();
      ctx.moveTo(-42, -jawGap - 18);
      ctx.quadraticCurveTo(0, -jawGap - 38, 34, -jawGap - 14);
      ctx.lineTo(20, -jawGap + 6);
      ctx.lineTo(10, -jawGap - 10);
      ctx.lineTo(-2, -jawGap + 12);
      ctx.lineTo(-14, -jawGap - 10);
      ctx.lineTo(-28, -jawGap + 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Lower row of sharp 1930s cartoon wolf fangs snapping upward
      ctx.beginPath();
      ctx.moveTo(-42, jawGap + 18);
      ctx.quadraticCurveTo(0, jawGap + 38, 34, jawGap + 14);
      ctx.lineTo(20, jawGap - 6);
      ctx.lineTo(10, jawGap + 10);
      ctx.lineTo(-2, jawGap - 12);
      ctx.lineTo(-14, jawGap + 10);
      ctx.lineTo(-28, jawGap - 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Snappy white shock slash lines on chomp closure
      ctx.strokeStyle = '#fff5b8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-54, -12);
      ctx.lineTo(-74, -22);
      ctx.moveTo(-54, 12);
      ctx.lineTo(-74, 22);
      ctx.stroke();
      ctx.restore();
    }

    // 4. HEAVY HANGING IRON LANTERN IN JAW (dissolves & disappears as wolf absorbs its energy into Phase 2!)
    if (lanternAlpha > 0.01 && lanternScale > 0.02) {
      this.drawKitsuneJawLantern(
        ctx,
        -152,
        -74,
        lanternSway,
        lanternGlow,
        lanternAlpha,
        lanternScale,
        ink,
        false,
        time
      );
    }

    // 4.5. Swirling pink-gold absorption streams pulling energy directly FROM the lantern INTO the wolf!
    if (!flash && lanternAbsorb > 0.02) {
      ctx.save();
      ctx.lineCap = 'round';
      const lx = -152;
      const ly = -32;
      const targets = [
        { tx: -92, ty: -92 }, // head/jaw
        { tx: -58, ty: -24 }, // chest/heart
        { tx: -12, ty: -68 }, // neck/tails root
      ];
      for (let i = 0; i < targets.length; i++) {
        const { tx, ty } = targets[i];
        const mx = (lx + tx) * 0.5 + Math.sin(time * 14 + i * 2.1) * 18;
        const my = (ly + ty) * 0.5 + Math.cos(time * 12 + i * 1.7) * 18;
        ctx.strokeStyle = `rgba(255, 122, 226, ${0.55 * lanternAbsorb})`;
        ctx.lineWidth = 10 * lanternAbsorb;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.quadraticCurveTo(mx, my, tx, ty);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 244, 184, ${0.9 * lanternAbsorb})`;
        ctx.lineWidth = 4 * lanternAbsorb;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.quadraticCurveTo(mx, my, tx, ty);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();

    // 4.75. Front-half 3D orbiting Kitsunebi foxfire wisps (sin >= 0 passes in front of Kitsune in Phase 2!)
    if (!flash && isSpirit) {
      ctx.save();
      ctx.translate(bodyOffsetX * 0.4, bodyOffsetY * 0.6);
      for (let w = 0; w < 4; w++) {
        const ang = time * 2.1 + (w * Math.PI) / 2;
        if (Math.sin(ang) < 0) continue;
        const wx = Math.cos(ang) * 162 - 12;
        const wy = Math.sin(ang) * 44 - 45 + Math.sin(time * 6 + w) * 8;
        this.drawOrbitingKitsunebiWisp(ctx, wx, wy, 1.05, ink, time + w);
      }
      ctx.restore();
    }

    // 5. Blinding Pink-Gold Transformation Shockwave Ring erupting on the pedestal (1.5s - 2.4s)
    if (shockwave > 0.01 && shockwave < 1) {
      ctx.save();
      const waveR = 48 + shockwave * 290;
      ctx.globalAlpha = Math.max(0, 1 - shockwave);
      ctx.strokeStyle = '#ff8ae2';
      ctx.lineWidth = 14 * (1 - shockwave * 0.6);
      ctx.beginPath();
      ctx.arc(-10, -10, waveR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fff0b3';
      ctx.lineWidth = 6 * (1 - shockwave * 0.5);
      ctx.beginPath();
      ctx.arc(-10, -10, waveR * 0.88, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * Computes 5-joint kinematic spines for all Kitsune tails (5 in Phase 1, 9 in Phase 2).
   * - Always drives independent root-to-tip wind waves & gusts per tail (even in IDLE).
   * - Smoothly blends into unmistakably distinct tail formations for every Kitsune attack:
   *   1. IDLE: Independent wind-swept flowing S-curves per tail
   *   2. MOON_CAST: Lunar Halo Crown curving high & inward over Kitsune's head + release bloom
   *   3. ORB_LASER_STANCE (Phase 2): Rigid radial starburst fan + active orb's 3 tails surge forward
   *      with crackling flat lightning & recoil-kick in exact 1 -> 2 -> 3 sync
   *   4. volley_aimed: Coiled backward spring (windup) -> violent foreground whip-lash forward (strike)
   *   5. volley_wave: Stacked giant cascading S-wave serpent ripples rolling top-to-bottom
   *   6. blade_flick (summon_blade): Fast bottom-to-top staggered corkscrew tail flick
   *   7. bite: Rigid flattened-back predator bristle (telegraph) -> explosive overhead snap whip
   *   8. awakening (PHASE_2_TRANSITION / roar): Furious 9-tail whirlwind vortex flare
   */
  private computeKitsuneTails(
    boss: BossState,
    kitsune: KitsuneRenderState | null,
    time: number,
    isSpirit: boolean
  ): ComputedKitsuneTail[] {
    const specs = isSpirit ? KITSUNE_PHASE2_TAILS : KITSUNE_PHASE1_TAILS;
    const count = specs.length;

    // 1. Determine active tail choreography mode
    const animState = kitsune ? kitsune.animState : 'IDLE';
    const bitePhase = kitsune ? kitsune.bitePhase : 'idle';
    const biteProgress = kitsune ? kitsune.biteProgress : 0;
    const moonCastProgress = kitsune ? kitsune.moonCastProgress : 0;
    const activeOrbIndex = kitsune ? kitsune.activeOrbIndex : -1;
    const activeOrb =
      kitsune && activeOrbIndex >= 0 && activeOrbIndex < kitsune.laserOrbs.length
        ? kitsune.laserOrbs[activeOrbIndex]
        : null;

    let activeMode: KitsuneTailMode = 'idle';
    if (animState === 'PHASE_2_TRANSITION' || boss.pose === 'roar') {
      activeMode = 'awakening';
    } else if (bitePhase !== 'idle') {
      activeMode = 'bite';
    } else if (animState === 'MOON_CAST' || moonCastProgress > 0) {
      activeMode = 'moon_cast';
    } else if (animState === 'ORB_LASER_STANCE') {
      activeMode = 'orb_laser';
    } else if (boss.pose === 'volley_windup' || boss.pose === 'volley_strike') {
      activeMode = boss.telegraphY === 1 ? 'volley_wave' : 'volley_aimed';
    } else if (boss.pose === 'summon_blade') {
      activeMode = 'blade_flick';
    }

    // 2. Smoothly blend mode weights (prevents snapping between attacks & idle)
    const rawDt = this.kitsuneTailLastTime < 0 ? 0.016 : time - this.kitsuneTailLastTime;
    this.kitsuneTailLastTime = time;
    const modes: KitsuneTailMode[] = [
      'idle',
      'moon_cast',
      'orb_laser',
      'volley_aimed',
      'volley_wave',
      'blade_flick',
      'bite',
      'awakening',
    ];
    if (rawDt < -0.05 || rawDt > 1.0) {
      for (const m of modes) this.kitsuneTailWeights[m] = m === activeMode ? 1 : 0;
    } else {
      const dt = Math.max(0, Math.min(0.05, rawDt));
      const blendRate = activeMode === 'bite' || activeMode === 'volley_aimed' ? 17 : 12;
      const alpha = 1 - Math.exp(-dt * blendRate);
      for (const m of modes) {
        const target = m === activeMode ? 1 : 0;
        this.kitsuneTailWeights[m] += (target - this.kitsuneTailWeights[m]) * alpha;
      }
    }

    const w = this.kitsuneTailWeights;
    const poseProgress = Math.max(0, Math.min(1, boss.poseTimer / Math.max(0.12, boss.poseDuration)));
    const isVolleyWindup = boss.pose === 'volley_windup';
    const isVolleyStrike = boss.pose === 'volley_strike';

    // Tail root sits tucked cleanly behind Kitsune's tailbone/haunch inside body transform
    const originX = 16;
    const originY = 92;
    const widthProfile = [0.22, 0.72, 1.0, 0.78, 0.0];
    const results: ComputedKitsuneTail[] = [];

    // Shared mountain night breeze gust passing across the shrine from right -> left
    const shrineBreeze = Math.sin(time * 0.95) * 0.055 + Math.sin(time * 2.15) * 0.03;

    for (let i = 0; i < count; i++) {
      const spec = specs[i];
      const norm = count > 1 ? i / (count - 1) - 0.5 : 0; // -0.5 (top) .. +0.5 (bottom)
      const tailFrac = count > 1 ? i / (count - 1) : 0.5;

      // --- A. Always-alive independent wind-driven baseline ---
      const windRootSway =
        Math.sin(time * spec.windFreq + spec.windPhase) * 0.1 +
        Math.sin(time * spec.gustFreq + spec.gustPhase) * 0.065 +
        shrineBreeze;
      const idleRoot = spec.restAngle + windRootSway;
      const idleBend = spec.curlSign * (0.12 + Math.sin(time * spec.gustFreq * 1.15 + spec.windPhase) * 0.07);
      const idleWaveAmp = 0.2;
      const idleLenScale = 1.0;

      // --- B. Attack choreography pose targets ---
      // 1) MOON_CAST: Wide radiant Lunar Halo Crown framing Kitsune's head & back, tips curling gracefully upward/inward!
      const moonArch = Math.sin(moonCastProgress * Math.PI);
      const moonSnap = moonCastProgress > 0.78 ? (moonCastProgress - 0.78) / 0.22 : 0;
      const moonRoot = -1.08 + norm * (1.88 + moonSnap * 0.28);
      // Graceful upward-and-left crescent curl framing Kitsune's head without clumping onto torso
      const moonBend = (-0.22 - (0.5 - Math.abs(norm)) * 0.14) * (0.45 + moonArch * 0.55) * (1 - moonSnap * 1.4);
      const moonLen = 1.08 + moonArch * 0.1;

      // 2) ORB_LASER_STANCE: Wide starburst fan + active orb's 3 tails surge taut & recoil-kick!
      const orbBaseRoot = -0.84 + norm * 2.18 + Math.sin(time * 24 + i * 1.7) * 0.025;
      let orbRoot = orbBaseRoot;
      let orbBend = spec.curlSign * 0.08;
      let orbLen = 1.06;
      let orbConduit = 0;
      if (activeOrb && spec.orbGroup === activeOrbIndex) {
        if (activeOrb.state === 'telegraph') {
          const charge = 0.35 + activeOrb.stateProgress * 0.65;
          // Surge taut upward/forward toward the charging orb!
          orbRoot = orbBaseRoot - 0.34 * charge;
          orbBend = -0.1 * charge;
          orbLen = 1.2 + 0.14 * charge;
          orbConduit = 0.5 + activeOrb.stateProgress * 0.5;
        } else if (activeOrb.state === 'firing') {
          const kick = 1 - activeOrb.stateProgress * 0.75;
          // Sharp recoil whip-back in lockstep with orb beam discharge!
          orbRoot = orbBaseRoot + 0.38 * kick;
          orbBend = spec.curlSign * (0.34 * kick);
          orbLen = 1.02;
          orbConduit = 0.85 * (1 - activeOrb.stateProgress);
        }
      }

      // 3) VOLLEY_AIMED: Coiled spring behind back (windup) -> Violent overhead whip-lash forward (strike)!
      let aimedRoot = spec.restAngle + 0.42;
      let aimedBend = 0.38 * (i % 2 === 0 ? 1 : -1);
      let aimedLen = 0.86;
      let aimedSmear = 0;
      if (isVolleyStrike) {
        const strikeCurve = Math.sin(Math.min(1, poseProgress * 1.38) * Math.PI);
        const isStriker = i % 2 === 0;
        if (isStriker) {
          // Whip fiercely HIGH OVER Kitsune's head/ears toward the player!
          aimedRoot = -1.72 + norm * 0.76 - strikeCurve * 0.36;
          aimedBend = -0.22 * strikeCurve;
          aimedLen = 1.08 + 0.18 * strikeCurve;
          aimedSmear = strikeCurve;
        } else {
          // Supporting tails fan wide behind for counterbalance
          aimedRoot = spec.restAngle - 0.18 * strikeCurve;
          aimedBend = -0.16 * strikeCurve;
          aimedLen = 1.08;
        }
      } else if (isVolleyWindup) {
        const coil = 0.4 + poseProgress * 0.6;
        aimedRoot = -0.18 + norm * 0.92 + 0.32 * coil;
        aimedBend = 0.42 * coil * (i % 2 === 0 ? 1 : -1);
        aimedLen = 1.0 - 0.16 * coil;
      }

      // 4) VOLLEY_WAVE: Wide fanned serpent ridges -> giant cascading sinusoidal S-wave ripple!
      const waveStrikeBoost = isVolleyStrike ? Math.sin(poseProgress * Math.PI) : isVolleyWindup ? 0.35 : 0.2;
      const waveRoot = -0.72 + norm * 1.55 + Math.sin(time * 13 - i * 0.72) * 0.22 * waveStrikeBoost;
      const waveBend = Math.sin(time * 15 - i * 0.65) * 0.32 * (0.45 + waveStrikeBoost * 0.55);
      const waveLen = 1.06 + waveStrikeBoost * 0.1;

      // 5) BLADE_FLICK: Bottom-to-top staggered rolling corkscrew snap!
      const staggerT = Math.max(0, Math.min(1, poseProgress * 1.85 - (1 - tailFrac) * 0.72));
      const localFlick = Math.sin(staggerT * Math.PI);
      const bladeRoot = spec.restAngle - 0.62 * localFlick;
      const bladeBend = -0.44 * localFlick;
      const bladeLen = 1.0 + 0.16 * localFlick;
      const bladeSmear = localFlick * 0.88;

      // 6) BITE: Rigid flattened-back predator bristle (telegraph) -> explosive overhead snap whip!
      let biteRoot = 0.08 + norm * 0.56 + Math.sin(time * 52 + i * 2.1) * 0.04;
      let biteBend = 0.02;
      let biteLen = 0.92;
      let biteSmear = 0;
      if (bitePhase === 'snap') {
        const snapCurve = Math.sin(Math.min(1, biteProgress * 1.15) * Math.PI);
        biteRoot = -1.62 + norm * 0.92 - snapCurve * 0.24;
        biteBend = -0.24 * snapCurve;
        biteLen = 1.16;
        biteSmear = snapCurve * 0.78;
      } else if (bitePhase === 'recover') {
        const rec = 1 - biteProgress;
        biteRoot = spec.restAngle - 0.35 * rec;
        biteBend = -0.14 * rec;
        biteLen = 1.0 + 0.08 * rec;
      }

      // 7) AWAKENING (Phase 2 Transition / Roar): Explosive 9-tail whirlwind flare!
      const awakeRoot = -0.84 + norm * 2.28 + Math.sin(time * 13 + i * 1.35) * 0.22;
      const awakeBend = Math.sin(time * 16 + i * 1.6) * 0.34;
      const awakeLen = 1.22;

      // --- C. Blend all active modes smoothly ---
      const rootAngle =
        idleRoot * w.idle +
        moonRoot * w.moon_cast +
        orbRoot * w.orb_laser +
        aimedRoot * w.volley_aimed +
        waveRoot * w.volley_wave +
        bladeRoot * w.blade_flick +
        biteRoot * w.bite +
        awakeRoot * w.awakening;

      const baseBend =
        idleBend * w.idle +
        moonBend * w.moon_cast +
        orbBend * w.orb_laser +
        aimedBend * w.volley_aimed +
        waveBend * w.volley_wave +
        bladeBend * w.blade_flick +
        biteBend * w.bite +
        awakeBend * w.awakening;

      const lenScale =
        idleLenScale * w.idle +
        moonLen * w.moon_cast +
        orbLen * w.orb_laser +
        aimedLen * w.volley_aimed +
        waveLen * w.volley_wave +
        bladeLen * w.blade_flick +
        biteLen * w.bite +
        awakeLen * w.awakening;

      const segWaveAmp =
        idleWaveAmp * w.idle +
        0.09 * w.moon_cast +
        0.08 * w.orb_laser +
        0.13 * w.volley_aimed +
        0.46 * w.volley_wave +
        0.16 * w.blade_flick +
        (bitePhase === 'telegraph' ? 0.04 : 0.16) * w.bite +
        0.34 * w.awakening;

      // --- D. Forward-kinematics 5-joint spine with travelling wind wave root -> tip ---
      const totalLen = spec.length * lenScale;
      const segLen = totalLen / 4;
      const joints: { x: number; y: number }[] = [{ x: originX + spec.rootDx, y: originY + spec.rootDy }];
      const widths: number[] = [spec.width * widthProfile[0]];

      let currX = joints[0].x;
      let currY = joints[0].y;
      let currAngle = rootAngle;

      for (let k = 1; k <= 4; k++) {
        // Travelling wind ripple propagates cleanly from root (k=1) to tip (k=4) per individual tail!
        const travelWind =
          Math.sin(time * spec.windFreq - k * 1.18 + spec.windPhase) * 0.72 +
          Math.sin(time * spec.gustFreq - k * 0.72 + spec.gustPhase) * 0.36;
        // Extra giant cascading serpent ripple during wave_barrage
        const waveCascade =
          w.volley_wave > 0.05 ? Math.sin(time * 16.5 - i * 0.62 - k * 1.42) * w.volley_wave * 0.42 : 0;
        // Extra high-energy spiral whip during awakening/roar
        const awakeWhip =
          w.awakening > 0.05 ? Math.sin(time * 14.5 + i * 1.25 - k * 1.15) * w.awakening * 0.28 : 0;

        // Bend intensifies smoothly toward the lush curling tip
        const kWeight = k === 1 ? 0.45 : k === 2 ? 0.82 : k === 3 ? 1.15 : 1.45;
        const deltaTheta = baseBend * (0.28 + k * 0.16) + travelWind * segWaveAmp * kWeight + waveCascade + awakeWhip;
        currAngle += deltaTheta;

        currX += Math.cos(currAngle) * segLen;
        currY += Math.sin(currAngle) * segLen;
        joints.push({ x: currX, y: currY });
        widths.push(spec.width * widthProfile[k]);
      }

      const conduitEnergy = orbConduit * w.orb_laser;
      const whipSmear = Math.max(
        aimedSmear * w.volley_aimed,
        bladeSmear * w.blade_flick,
        biteSmear * w.bite
      );

      let highlightColor: string | null = null;
      if (w.moon_cast > 0.3) {
        highlightColor = isSpirit ? '#ffe875' : '#9aa4b8';
      } else if (conduitEnergy > 0.25) {
        highlightColor = Math.floor(time * 24) % 2 === 0 ? '#47f3ff' : '#ff4fd8';
      }

      const whipColor =
        w.blade_flick > 0.4 ? '#fffdf0' : isSpirit ? '#ff9ee8' : '#e6ebf5';

      results.push({
        spec,
        index: i,
        joints,
        widths,
        layer: 'back',
        highlightColor,
        conduitEnergy,
        whipSmear,
        whipColor,
      });
    }

    return results;
  }

  /**
   * Draws either the 'back' or 'front' layer of Kitsune's articulated flat-shaded tails.
   * Pure 2D cartoon vector style: flat fills, bold #000000 ink outlines (2.5-3px), Okami swirl curls,
   * zero blurry radial gradients.
   */
  private drawKitsuneTailLayer(
    ctx: CanvasRenderingContext2D,
    tails: ComputedKitsuneTail[],
    layer: 'back' | 'front',
    isSpirit: boolean,
    flash: boolean,
    time: number
  ): void {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (const tail of tails) {
      if (tail.layer !== layer) continue;
      this.drawSingleKitsuneTail(ctx, tail, isSpirit, flash, time);
    }

    ctx.restore();
  }

  private drawSingleKitsuneTail(
    ctx: CanvasRenderingContext2D,
    tail: ComputedKitsuneTail,
    isSpirit: boolean,
    flash: boolean,
    time: number
  ): void {
    const { joints, widths, spec } = tail;
    const n = joints.length; // 5 joints

    // 1. Compute left & right hull points perpendicular to spine tangent at each joint
    const leftPts: { x: number; y: number }[] = [];
    const rightPts: { x: number; y: number }[] = [];

    for (let k = 0; k < n; k++) {
      const prev = joints[Math.max(0, k - 1)];
      const next = joints[Math.min(n - 1, k + 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;
      const hw = widths[k];
      leftPts.push({ x: joints[k].x + nx * hw, y: joints[k].y + ny * hw });
      rightPts.push({ x: joints[k].x - nx * hw, y: joints[k].y - ny * hw });
    }

    // Helper to build the smooth curved silhouette path of the tail
    const traceTailPath = () => {
      ctx.beginPath();
      ctx.moveTo(leftPts[0].x, leftPts[0].y);
      // Smooth quadratic curve up the left contour to tip
      for (let k = 1; k < n - 1; k++) {
        const mx = (leftPts[k].x + leftPts[k + 1].x) * 0.5;
        const my = (leftPts[k].y + leftPts[k + 1].y) * 0.5;
        ctx.quadraticCurveTo(leftPts[k].x, leftPts[k].y, mx, my);
      }
      ctx.lineTo(joints[n - 1].x, joints[n - 1].y);
      // Smooth quadratic curve back down the right contour to root
      for (let k = n - 2; k >= 1; k--) {
        const mx = (rightPts[k].x + rightPts[k - 1].x) * 0.5;
        const my = (rightPts[k].y + rightPts[k - 1].y) * 0.5;
        ctx.quadraticCurveTo(rightPts[k].x, rightPts[k].y, mx, my);
      }
      ctx.lineTo(rightPts[0].x, rightPts[0].y);
      ctx.closePath();
    };

    // 2. Crisp flat-shaded cartoon motion-smear crescent behind fast whipping tails!
    if (tail.whipSmear > 0.2) {
      const p2 = joints[2];
      const p4 = joints[4];
      ctx.save();
      ctx.globalAlpha = Math.min(0.88, tail.whipSmear * 0.85);
      ctx.fillStyle = tail.whipColor;
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(p2.x + 18, p2.y - 16);
      ctx.quadraticCurveTo(p4.x + 28, p4.y - 26, p4.x - 14, p4.y + 8);
      ctx.quadraticCurveTo(p4.x + 10, p4.y - 6, p2.x + 18, p2.y - 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 3. Base flat fill (keep full colors visible; apply a soft translucent white wash on hit)
    const baseFill = isSpirit
      ? spec.tintVariant === 0
        ? '#fcf7ff'
        : '#f4ecfa'
      : spec.tintVariant === 0
        ? '#969fad'
        : '#868f9e';

    traceTailPath();
    ctx.fillStyle = baseFill;
    ctx.fill();

    // Clip interior cel-shadow band, colored tip cap, and Okami swirl accents cleanly inside silhouette!
    ctx.save();
    traceTailPath();
    ctx.clip();

      // 3a. Flat cel-shadow band along underside (right side of spine)
      ctx.fillStyle = isSpirit ? '#dfd0eb' : '#6c7484';
      ctx.beginPath();
      ctx.moveTo(joints[0].x, joints[0].y);
      for (let k = 1; k < n; k++) {
        ctx.lineTo(joints[k].x, joints[k].y);
      }
      for (let k = n - 2; k >= 0; k--) {
        ctx.lineTo(rightPts[k].x + 4, rightPts[k].y + 4);
      }
      ctx.closePath();
      ctx.fill();

      // 3b. Optional lunar/orb rim highlight along upper edge during MOON_CAST or ORB_LASER
      if (tail.highlightColor) {
        ctx.strokeStyle = tail.highlightColor;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(leftPts[1].x, leftPts[1].y);
        ctx.quadraticCurveTo(leftPts[2].x, leftPts[2].y, joints[4].x, joints[4].y);
        ctx.stroke();
      }

      // 3c. Flat-shaded colored tip cap (sakura-pink in Phase 2, deep slate in Phase 1)
      const tipFill = isSpirit
        ? spec.tintVariant === 0
          ? '#ff7cd6'
          : '#ffa2e4'
        : spec.tintVariant === 0
          ? '#576071'
          : '#495161';
      const tipStart = joints[2];
      const tipMid = joints[3];
      const tipEnd = joints[4];
      const tdx = tipEnd.x - tipStart.x;
      const tdy = tipEnd.y - tipStart.y;
      const tlen = Math.hypot(tdx, tdy) || 1;
      const tnx = -tdy / tlen;
      const tny = tdx / tlen;
      const cutX = tipStart.x * 0.35 + tipMid.x * 0.65;
      const cutY = tipStart.y * 0.35 + tipMid.y * 0.65;
      const span = spec.width * 1.45;

      ctx.fillStyle = tipFill;
      ctx.beginPath();
      ctx.moveTo(cutX + tnx * span, cutY + tny * span);
      // Stylized flame-tongue scalloped seam across the tail!
      ctx.quadraticCurveTo(
        cutX + (tdx / tlen) * 14,
        cutY + (tdy / tlen) * 14,
        cutX - tnx * span,
        cutY - tny * span
      );
      ctx.lineTo(tipEnd.x - tnx * span + (tdx / tlen) * 20, tipEnd.y - tny * span + (tdy / tlen) * 20);
      ctx.lineTo(tipEnd.x + tnx * span + (tdx / tlen) * 20, tipEnd.y + tny * span + (tdy / tlen) * 20);
      ctx.closePath();
      ctx.fill();

      // Subtle dark ink scallop accent along tip transition
      ctx.strokeStyle = isSpirit ? '#994885' : '#262b36';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cutX + tnx * (spec.width * 0.85), cutY + tny * (spec.width * 0.85));
      ctx.quadraticCurveTo(
        cutX + (tdx / tlen) * 14,
        cutY + (tdy / tlen) * 14,
        cutX - tnx * (spec.width * 0.85),
        cutY - tny * (spec.width * 0.85)
      );
      ctx.stroke();

      // 3d. Signature Okami-inspired ink swirl curl motifs moving organically with joint 2 & joint 3!
      const swirlColor = isSpirit ? '#88568f' : '#2b303c';
      ctx.strokeStyle = swirlColor;
      ctx.lineWidth = 1.9;
      for (const sIdx of [2, 3]) {
        const c = joints[sIdx];
        const prev = joints[sIdx - 1];
        const ang = Math.atan2(c.y - prev.y, c.x - prev.x);
        const rBase = widths[sIdx] * (sIdx === 2 ? 0.42 : 0.34);
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(ang);
        ctx.beginPath();
        // Crisp spiral curl (Archimedean 1.35 turns)
        const dir = sIdx === 2 ? spec.curlSign : -spec.curlSign;
        for (let step = 0; step <= 14; step++) {
          const t = step / 14;
          const a = t * Math.PI * 2.55 * dir;
          const r = rBase * (1 - t * 0.78);
          const sx = Math.cos(a) * r;
          const sy = Math.sin(a) * r;
          if (step === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 3e. Phase 2 ORB_LASER active-orb crackling flat lightning conduit along tail spine!
      if (tail.conduitEnergy > 0.1) {
        const boltColor = Math.floor(time * 28 + tail.index) % 2 === 0 ? '#47f3ff' : '#ff4fd8';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 6.2;
        ctx.beginPath();
        for (let k = 0; k < n; k++) {
          const jitter = k === 0 || k === n - 1 ? 0 : Math.sin(time * 42 + k * 2.7 + tail.index) * 7;
          const px = joints[k].x + jitter;
          const py = joints[k].y - jitter * 0.7;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        ctx.strokeStyle = boltColor;
        ctx.lineWidth = 3.2;
        ctx.stroke();
      }

      ctx.restore();

    // 3f. Soft translucent white hit-flash tint over tail silhouette (keeps details clearly visible)
    if (flash) {
      traceTailPath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.fill();
    }

    // 4. Bold crisp #000000 outer ink outline (always drawn last so contour is razor-sharp!)
    traceTailPath();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2.8;
    ctx.stroke();
  }

  /**
   * MOON_CAST animation (0.5s wind-up): raised paws together + crisp white/gold inward-snapping ink ring
   * + materializing smooth small moon (zero spikes, zero radial gradients).
   */
  private drawKitsuneMoonCastPawsAndRing(
    ctx: CanvasRenderingContext2D,
    progress: number,
    ringRadius: number,
    isSpirit: boolean
  ): void {
    const lift = Math.sin(progress * Math.PI);
    const castX = -132;
    const castY = -36 - lift * 14;

    ctx.save();
    ctx.translate(castX, castY);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1. Crisp flat-shaded raised paws cupped together around the summoning point
    const pawFill = isSpirit ? '#fff4fa' : '#dce1ec';
    const pawTip = isSpirit ? '#ff8ae2' : '#9ca6bc';
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * (20 - lift * 6), 24 - lift * 8);
      ctx.rotate(side * (-0.38 - lift * 0.16));
      ctx.fillStyle = pawFill;
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Flat pink/slate paw pad accent
      ctx.fillStyle = pawTip;
      ctx.beginPath();
      ctx.ellipse(0, -6, 6.5, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 2. Crisp lunar ink ring snapping inward as the moon materializes (dark gray P1 -> yellow P2)
    if (ringRadius > 4) {
      // Bold black ink backing ring
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(0, 0, ringRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Phase 1: cool slate-gray ring; Phase 2: warm yellow-gold ring
      ctx.strokeStyle = isSpirit
        ? progress > 0.65
          ? '#fff5b8'
          : '#ffe05c'
        : progress > 0.65
          ? '#c4ccd9'
          : '#8f98aa';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, ringRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3. Smooth small moon materializing cleanly at the center of the snapping ring
    const moonR = Math.max(4, progress * 22);
    ctx.fillStyle = isSpirit ? '#ffe875' : '#69707e';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, moonR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Attack A: Clean, smooth flat-shaded Tracking Small Moon (ZERO spikes, bold #000000 ink outline,
   * dark gray lunar tones in Phase 1 -> warm yellow moonish tones in Phase 2, subtle crater arcs).
   * Tracks player for 5.0s then shrinks cleanly.
   */
  private drawKitsuneTrackingMoons(
    ctx: CanvasRenderingContext2D,
    kitsune: KitsuneRenderState,
    time: number
  ): void {
    for (const moon of kitsune.trackingMoons) {
      if (!moon.active) continue;

      const shrinkScale = moon.lifetime > 0 ? 1 : Math.max(0.05, moon.dissipateTimer / 0.32);
      const r = moon.radius * shrinkScale;
      if (r <= 1.5) continue;

      ctx.save();
      ctx.translate(moon.x, moon.y);

      // Subtle flat tracking ring (NO spikes, NO blurry radial glow — pure crisp vector line)
      const ringPulse = 3.5 + Math.sin(time * (moon.phase2 ? 18 : 10)) * 1.5;
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, r + ringPulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = moon.phase2 ? '#ffe05c' : '#8f98aa';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r + ringPulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(moon.rotation);

      // Phase 1: dark gray moonish fill -> Phase 2: warm yellow moonish fill
      ctx.fillStyle = moon.phase2 ? '#ffe875' : '#69707e';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Flat-shaded crescent shadow band
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = moon.phase2 ? '#e8bd3a' : '#464c58';
      ctx.beginPath();
      ctx.arc(r * 0.34, r * 0.3, r * 0.96, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Crisp bold #000000 ink outline (completely smooth circular silhouette — ZERO spikes!)
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle flat crater arcs
      ctx.fillStyle = moon.phase2 ? '#d4a328' : '#525866';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.8;
      const craters: [number, number, number][] = [
        [-r * 0.3, -r * 0.16, r * 0.22],
        [r * 0.24, r * 0.22, r * 0.24],
        [r * 0.16, -r * 0.34, r * 0.13],
      ];
      for (const [cx, cy, cr] of craters) {
        ctx.beginPath();
        ctx.arc(cx, cy, cr, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy, cr, Math.PI * 0.15, Math.PI * 1.15);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  /**
   * Attack B (Phase 2 ONLY): Renders the thin dashed targeting telegraph line (0.35s) and
   * narrow high-precision 16px vector laser beam (0.30s) fired directly from the 3 spirit orbs behind Kitsune!
   */
  private drawKitsuneLaserOrbs(
    ctx: CanvasRenderingContext2D,
    kitsune: KitsuneRenderState,
    time: number
  ): void {
    if (!kitsune.orbsVisible) return;

    const beamLength = 1250;

    for (const orb of kitsune.laserOrbs) {
      const tip = kitsune.tailTips[orb.id];
      if (!tip || !tip.active) continue;

      if (orb.state === 'telegraph') {
        // Thin dashed targeting line from the behind-boss orb across the screen (0.35s telegraph)
        ctx.save();
        ctx.translate(orb.x, orb.y);
        ctx.rotate(orb.beamAngle);
        ctx.lineCap = 'butt';

        ctx.setLineDash([12, 8]);
        ctx.lineDashOffset = -time * 120;
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(beamLength, 0);
        ctx.stroke();

        ctx.strokeStyle = orb.id % 2 === 0 ? '#47f3ff' : '#ff4fd8';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(beamLength, 0);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      } else if (orb.state === 'firing') {
        // High-precision narrow laser beam (16px total width: bold black edge, magenta/cyan mid, white core!)
        const fadeOut = orb.stateProgress > 0.8 ? (1 - orb.stateProgress) / 0.2 : 1;
        const totalW = Math.max(4, orb.beamWidth * fadeOut);
        const midW = Math.max(2.5, totalW * 0.62);
        const coreW = Math.max(1.5, totalW * 0.28);

        ctx.save();
        ctx.translate(orb.x, orb.y);
        ctx.rotate(orb.beamAngle);

        // 1. Bold #000000 outer ink beam edge (16px)
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, -totalW * 0.5, beamLength, totalW);

        // 2. Flat magenta/cyan mid-layer (10px)
        ctx.fillStyle = orb.id % 2 === 0 ? '#ff4fd8' : '#47f3ff';
        ctx.fillRect(0, -midW * 0.5, beamLength, midW);

        // 3. Crisp #ffffff inner core (4px)
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, -coreW * 0.5, beamLength, coreW);

        // 4. Crisp 4-point flat muzzle flash diamond right at the behind-boss orb emitter
        const flashR = 20 * (1 - orb.stateProgress * 0.35);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(flashR * 1.2, 0);
        ctx.lineTo(0, flashR * 0.6);
        ctx.lineTo(-flashR * 0.65, 0);
        ctx.lineTo(0, -flashR * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.restore();
      }
    }
  }

  /**
   * 1930s bold-ink Targeted Tail Energy Ray fired from Kitsune's tail toward the player!
   */
  private drawKitsuneTailEnergyRay(
    ctx: CanvasRenderingContext2D,
    kitsune: KitsuneRenderState,
    ink: string,
    time: number
  ): void {
    const ox = kitsune.tailRayOriginX;
    const oy = kitsune.tailRayOriginY;
    const ang = kitsune.tailRayAngle;
    const rayLen = 1150;
    const isSpirit = kitsune.useSpiritForm;

    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(ang);

    if (kitsune.tailRayPhase === 'telegraph') {
      const pulse = 0.5 + 0.5 * Math.sin(time * 32);
      // Dashed 1930s aiming sightline warning!
      ctx.strokeStyle = isSpirit
        ? `rgba(255, 118, 228, ${0.45 + pulse * 0.45})`
        : `rgba(255, 224, 102, ${0.45 + pulse * 0.45})`;
      ctx.lineWidth = 4 + pulse * 3;
      ctx.setLineDash([16, 12]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(rayLen, 0);
      ctx.stroke();
      ctx.setLineDash([]);

      // Gathering energy sphere at tail tip
      const chargeR = 12 + kitsune.tailRayProgress * 18 + pulse * 4;
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, chargeR * 1.9);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.45, isSpirit ? 'rgba(255, 102, 222, 0.85)' : 'rgba(255, 214, 78, 0.85)');
      g.addColorStop(1, 'rgba(255, 100, 200, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, chargeR * 1.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fffce0';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, chargeR * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (kitsune.tailRayPhase === 'active') {
      const fadeOut = kitsune.tailRayProgress > 0.82 ? (1 - kitsune.tailRayProgress) / 0.18 : 1;
      const w = (kitsune.tailRayWidth + Math.sin(time * 55) * 4) * fadeOut;

      // Outer radiant halo glow
      ctx.fillStyle = isSpirit ? 'rgba(255, 102, 224, 0.28)' : 'rgba(255, 208, 72, 0.28)';
      ctx.beginPath();
      ctx.roundRect(0, -w * 0.95, rayLen, w * 1.9, w * 0.95);
      ctx.fill();

      // Bold 1930s dark ink outer casing
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.roundRect(0, -w * 0.5 - 4, rayLen, w + 8, w * 0.5 + 4);
      ctx.fill();

      // Vibrant lunar/spirit energy core gradient
      const beamGrad = ctx.createLinearGradient(0, -w * 0.5, 0, w * 0.5);
      if (isSpirit) {
        beamGrad.addColorStop(0, '#d938c7');
        beamGrad.addColorStop(0.28, '#ff9ce8');
        beamGrad.addColorStop(0.5, '#ffffff');
        beamGrad.addColorStop(0.72, '#ff9ce8');
        beamGrad.addColorStop(1, '#d938c7');
      } else {
        beamGrad.addColorStop(0, '#e88b1c');
        beamGrad.addColorStop(0.28, '#ffe678');
        beamGrad.addColorStop(0.5, '#ffffff');
        beamGrad.addColorStop(0.72, '#ffe678');
        beamGrad.addColorStop(1, '#e88b1c');
      }
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.roundRect(0, -w * 0.5, rayLen, w, w * 0.5);
      ctx.fill();

      // Spinning starburst flare at the firing tail tip
      ctx.save();
      ctx.rotate(time * 16);
      ctx.fillStyle = '#fff9d6';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.8;
      const flareR = (26 + Math.sin(time * 40) * 4) * fadeOut;
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const r = i % 2 === 0 ? flareR : flareR * 0.45;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * 1930s cartoon Kitsunebi spirit flame wisp orbiting Phase 2 Kitsune in 3D space.
   */
  private drawOrbitingKitsunebiWisp(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number,
    ink: string,
    t: number
  ): void {
    const flicker = Math.sin(t * 16) * 2.2;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Outer pink glow
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
    g.addColorStop(0, 'rgba(255, 245, 255, 0.9)');
    g.addColorStop(0.45, 'rgba(255, 102, 220, 0.55)');
    g.addColorStop(1, 'rgba(255, 80, 200, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();

    // Bold-ink teardrop flame body
    ctx.fillStyle = '#ff8ae2';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -13 - flicker);
    ctx.quadraticCurveTo(9, -3, 7, 5);
    ctx.arc(0, 5, 7, 0, Math.PI);
    ctx.quadraticCurveTo(-9, -3, 0, -13 - flicker);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hot white-gold core
    ctx.fillStyle = '#fff9d6';
    ctx.beginPath();
    ctx.arc(0, 4, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /**
   * 1930s bold-ink heavy shrine iron lantern suspended from Kitsune's jaw.
   * Phase 1: cold unlit iron; Transition: flaring sparks; Phase 2: blazing gold-pink spirit flame!
   */
  private drawKitsuneJawLantern(
    ctx: CanvasRenderingContext2D,
    jawX: number,
    jawY: number,
    sway: number,
    glow: number,
    alpha: number,
    scale: number,
    ink: string,
    flash: boolean,
    time: number
  ): void {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.translate(jawX, jawY);
    ctx.rotate(sway);
    ctx.scale(scale, scale);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';

    // Iron jaw ring & short hanging chain
    ctx.beginPath();
    ctx.arc(0, 4, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(0, 22);
    ctx.stroke();

    // Outer radiant gold-pink lantern glow (active during transition & Phase 2!)
    if (!flash && glow > 0.03) {
      const flicker = 0.85 + 0.15 * Math.sin(time * 24);
      const glowR = (38 + glow * 44) * flicker;
      const g = ctx.createRadialGradient(0, 42, 4, 0, 42, glowR);
      g.addColorStop(0, `rgba(255, 250, 210, ${0.85 * glow})`);
      g.addColorStop(0.42, `rgba(255, 168, 224, ${0.55 * glow})`);
      g.addColorStop(1, 'rgba(255, 92, 198, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 42, glowR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Iron top cap (pagoda roof)
    const ironDark = flash ? this.mixWithWhite('#2d313d', 0.26) : '#2d313d';
    const ironMid = flash ? this.mixWithWhite('#484e5e', 0.26) : '#484e5e';
    ctx.fillStyle = ironDark;
    ctx.beginPath();
    ctx.moveTo(-20, 26);
    ctx.quadraticCurveTo(0, 14, 20, 26);
    ctx.lineTo(15, 31);
    ctx.lineTo(-15, 31);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lantern glass chamber (unlit dark slate glass in Phase 1 -> glowing gold-pink fire in Phase 2!)
    if (glow > 0.05) {
      const lg = ctx.createLinearGradient(0, 30, 0, 58);
      lg.addColorStop(0, '#fffce0');
      lg.addColorStop(0.5, '#ffd86b');
      lg.addColorStop(1, '#ff7ce5');
      ctx.fillStyle = lg;
    } else {
      ctx.fillStyle = flash ? this.mixWithWhite('#3a4152', 0.26) : '#3a4152'; // Unlit iron lantern chamber
    }
    ctx.beginPath();
    ctx.roundRect(-13, 30, 26, 28, 5);
    ctx.fill();
    ctx.stroke();

    // Iron vertical cage bars
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-5, 30);
    ctx.lineTo(-5, 58);
    ctx.moveTo(5, 30);
    ctx.lineTo(5, 58);
    ctx.stroke();

    // Iron bottom base
    ctx.lineWidth = 3.2;
    ctx.fillStyle = ironMid;
    ctx.beginPath();
    ctx.roundRect(-16, 57, 32, 8, 3);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Renders Kitsune's 3 shootable glowing spirit-flame orbs behind Kitsune (Phase 2),
   * including active laser telegraph charge rings and firing flare!
   */
  private drawKitsuneTailTips(
    ctx: CanvasRenderingContext2D,
    kitsune: KitsuneRenderState,
    ink: string,
    time: number
  ): void {
    for (const tip of kitsune.tailTips) {
      if (!tip.active) continue;
      const laserOrb = kitsune.laserOrbs[tip.id];
      const laserActive = Boolean(laserOrb && laserOrb.state !== 'idle');
      const isFiring = Boolean(laserOrb && laserOrb.state === 'firing');
      const pulse = 0.5 + 0.5 * Math.sin(tip.pulsePhase);
      const isHit = tip.hitFlashTimer > 0;
      const orbScale = laserOrb ? laserOrb.pulseScale : 1;
      const r = tip.radius * (0.92 + pulse * 0.14) * orbScale;

      ctx.save();
      ctx.translate(tip.x + (laserOrb ? laserOrb.recoilX : 0), tip.y);

      // Rotating dashed charge ring when this behind-boss orb is telegraphing or firing its laser
      if (laserActive && laserOrb) {
        const ringAccent = tip.id % 2 === 0 ? '#47f3ff' : '#ff4fd8';
        ctx.save();
        ctx.rotate(time * (isFiring ? 14 : 7));
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 4.5;
        ctx.setLineDash([9, 7]);
        ctx.beginPath();
        ctx.arc(0, 0, r + 7, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = isFiring ? '#ffffff' : ringAccent;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, r + 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Radiant pink-gold spirit halo
      if (!isHit) {
        const glow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.9);
        glow.addColorStop(0, isFiring ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 240, 255, 0.85)');
        glow.addColorStop(0.45, laserActive ? 'rgba(71, 243, 255, 0.62)' : 'rgba(255, 118, 226, 0.55)');
        glow.addColorStop(1, 'rgba(200, 60, 220, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
        ctx.fill();
      }

      // 1930s bold-ink spirit flame orb
      ctx.fillStyle = isHit || isFiring ? '#ffffff' : '#ff7ce5';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner golden-white kitsunebi flame tongue
      const sway = Math.sin(time * 14 + tip.id * 2) * 3.5;
      ctx.fillStyle = isHit ? '#ffffff' : '#fff5c4';
      ctx.beginPath();
      ctx.moveTo(-r * 0.42, r * 0.15);
      ctx.quadraticCurveTo(-r * 0.3, -r * 0.55, sway, -r * 0.92);
      ctx.quadraticCurveTo(r * 0.3, -r * 0.55, r * 0.42, r * 0.15);
      ctx.quadraticCurveTo(0, r * 0.45, -r * 0.42, r * 0.15);
      ctx.closePath();
      ctx.fill();

      // Subtle HP progress arc when damaged so players see it's shootable!
      if (tip.hp < tip.maxHp) {
        const hpRatio = Math.max(0, tip.hp / tip.maxHp);
        ctx.strokeStyle = '#ffe55c';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, r + 6, -Math.PI * 0.5, -Math.PI * 0.5 + hpRatio * Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  /**
   * BOSS #3 SCENE: SUNKEN ATLANTIS ABYSS — Backmost abyssal gradient, bright surface opening,
   * Atlantean palace domes/spires with glowing runes, swaying god rays, fish schools, rusted
   * top-left anchor, broken Greek pillars, overgrown statue, volcanic vents, plankton & Phase 2 lightning!
   */
  private drawPoseidonAtlantisBackground(
    ctx: CanvasRenderingContext2D,
    time: number,
    poseidon: PoseidonRenderState | null,
    parallax: ParallaxRenderSnapshot
  ): void {
    const ink = '#080e14';
    const darkness = poseidon ? poseidon.abyssDarkness : 0;
    const runeGlow = poseidon ? poseidon.runeGlow : 0.38;
    const lightning = poseidon ? poseidon.lightningFlash : 0;
    const lightningX = poseidon ? poseidon.lightningX : 480;
    const speedMult = poseidon ? poseidon.currentSpeedMult : 1.0;

    // When the painted Atlantis arena image is loaded, render it as a seamlessly scrolling far backdrop (0.08x)
    // with chunk-recycled god rays (0.18x), mid sunken ruins (0.45x), and near water currents (0.78x)!
    if (this.poseidonBgImage) {
      const img = this.poseidonBgImage;
      const pad = 16;
      const targetW = VIRTUAL_WIDTH + pad * 2;
      const targetH = VIRTUAL_HEIGHT + pad * 2;

      ctx.save();

      // 1. Far Backdrop Layer (scroll = 0.08, seamless chunk-recycled 960px strip!)
      const backdropLayer = parallax.layers.get('backdrop');
      if (this.poseidonBgSeamlessCanvas && backdropLayer) {
        const strip = this.poseidonBgSeamlessCanvas;
        const chunks = backdropLayer.getOrderedChunks();
        for (let i = 0; i < chunks.length; i++) {
          const ch = chunks[i];
          const sx = backdropLayer.localToScreenX(ch.localX);
          if (sx + backdropLayer.chunkWidth < -pad || sx > VIRTUAL_WIDTH + pad) continue;
          ctx.drawImage(
            strip,
            ch.u,
            0,
            backdropLayer.chunkWidth,
            strip.height,
            sx,
            -pad,
            backdropLayer.chunkWidth + 0.75,
            strip.height
          );
        }
      } else {
        const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
        const viewAspect = targetW / targetH;
        let drawW = targetW;
        let drawH = targetH;
        if (imgAspect > viewAspect) {
          drawH = targetH;
          drawW = targetH * imgAspect;
        } else {
          drawW = targetW;
          drawH = targetW / imgAspect;
        }
        const dx = -pad - (drawW - targetW) * 0.5;
        const dy = -pad - (drawH - targetH) * 0.5;
        ctx.drawImage(img, dx, dy, drawW, drawH);
      }

      // 2. God Rays Layer (scroll = 0.18, chunk-recycled swaying diagonal cyan light shafts)
      const rayAlpha = 0.08 + lightning * 0.08 - darkness * 0.015;
      const rayLayer = parallax.layers.get('god_rays');
      if (rayLayer) {
        const chunks = rayLayer.getOrderedChunks();
        for (let i = 0; i < chunks.length; i++) {
          const ch = chunks[i];
          if (ch.variant < 0) continue;
          const xTop = rayLayer.localToScreenX(ch.localX) + 55 + ch.hash * 110;
          if (xTop < -220 || xTop > VIRTUAL_WIDTH + 220) continue;
          const wTop = 48 + ch.variant * 14;
          const slant = -80 + ch.variant * 68;
          const wBot = 118 + ch.variant * 22;
          const swayOff = Math.sin(time * (0.52 + ch.variant * 0.1) * speedMult + ch.index) * 20;

          const rayGrad = ctx.createLinearGradient(xTop, 0, xTop + slant, 470);
          rayGrad.addColorStop(0, `rgba(122, 229, 255, ${rayAlpha * 1.35})`);
          rayGrad.addColorStop(0.55, `rgba(122, 229, 255, ${rayAlpha})`);
          rayGrad.addColorStop(1, 'rgba(122, 229, 255, 0)');
          ctx.fillStyle = rayGrad;
          ctx.beginPath();
          ctx.moveTo(xTop - wTop * 0.5 + swayOff * 0.25, -16);
          ctx.lineTo(xTop + wTop * 0.5 + swayOff * 0.25, -16);
          ctx.lineTo(xTop + slant + wBot * 0.5 + swayOff, 475);
          ctx.lineTo(xTop + slant - wBot * 0.5 + swayOff, 475);
          ctx.closePath();
          ctx.fill();
        }
      }

      // 3. Midground Sunken Ruins & Distant Fish Silhouettes Layer (scroll = 0.45, piece-per-chunk with empty chunks!)
      const midRuinsLayer = parallax.layers.get('mid_ruins');
      if (midRuinsLayer) {
        const floorY = VIRTUAL_HEIGHT - GROUND_HEIGHT + 16;
        const chunks = midRuinsLayer.getOrderedChunks();
        ctx.save();
        for (let i = 0; i < chunks.length; i++) {
          const ch = chunks[i];
          if (ch.variant < 0) continue;
          const sx = midRuinsLayer.localToScreenX(ch.localX) + 42 + ch.hash * 110;
          if (sx < -140 || sx > VIRTUAL_WIDTH + 140) continue;

          if (ch.variant === 0) {
            // Shadowed broken Greek column silhouette rising softly from seabed
            ctx.fillStyle = 'rgba(11, 34, 52, 0.42)';
            ctx.strokeStyle = 'rgba(6, 16, 26, 0.5)';
            ctx.lineWidth = 2;
            const colH = 128 + ch.hash * 52;
            ctx.beginPath();
            ctx.moveTo(sx - 13, floorY);
            ctx.lineTo(sx - 13, floorY - colH);
            ctx.lineTo(sx - 2, floorY - colH + 12);
            ctx.lineTo(sx + 13, floorY - colH - 6);
            ctx.lineTo(sx + 13, floorY);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else if (ch.variant === 1) {
            // Distant sunken Atlantean arch silhouette
            ctx.fillStyle = 'rgba(10, 30, 48, 0.36)';
            ctx.beginPath();
            ctx.moveTo(sx - 34, floorY);
            ctx.lineTo(sx - 34, floorY - 102);
            ctx.arc(sx, floorY - 102, 34, Math.PI, 0);
            ctx.lineTo(sx + 34, floorY);
            ctx.lineTo(sx + 20, floorY);
            ctx.lineTo(sx + 20, floorY - 98);
            ctx.arc(sx, floorY - 98, 20, 0, Math.PI, true);
            ctx.lineTo(sx - 20, floorY);
            ctx.closePath();
            ctx.fill();
          } else {
            // Drifting mid-depth fish school silhouettes
            ctx.fillStyle = 'rgba(8, 26, 44, 0.48)';
            const fyBase = 125 + ch.hash * 155;
            for (let f = 0; f < 5; f++) {
              const fx = sx + f * 16 - 32;
              const fy = fyBase + ((f % 3) - 1) * 10 + Math.sin(time * 2.4 + f + ch.index) * 3.5;
              ctx.beginPath();
              ctx.ellipse(fx, fy, 7, 2.8, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.beginPath();
              ctx.moveTo(fx + 5.5, fy);
              ctx.lineTo(fx + 10.5, fy - 3.2);
              ctx.lineTo(fx + 10.5, fy + 3.2);
              ctx.closePath();
              ctx.fill();
            }
          }
        }
        ctx.restore();
      }

      // 4. Near Underwater Currents & Seafloor Kelp Depth Layer (scroll = 0.78, chunk-recycled)
      const nearLayer = parallax.layers.get('near_currents');
      if (nearLayer) {
        const chunks = nearLayer.getOrderedChunks();
        ctx.save();
        for (let i = 0; i < chunks.length; i++) {
          const ch = chunks[i];
          if (ch.variant < 0) continue;
          const sx = nearLayer.localToScreenX(ch.localX) + 35 + ch.hash * 110;
          if (sx < -140 || sx > VIRTUAL_WIDTH + 140) continue;

          // Subtle horizontal underwater current ribbon
          const cy = 110 + ch.variant * 125 + ch.hash * 45;
          ctx.strokeStyle = `rgba(122, 229, 255, ${0.1 + runeGlow * 0.08})`;
          ctx.lineWidth = 2.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sx - 44, cy);
          ctx.quadraticCurveTo(sx, cy - 8 + Math.sin(time * 3 + ch.index) * 5, sx + 48, cy);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 5. Bioluminescent Atlantean palace rune glow boost (Phase 2!)
      const runePulse = 0.72 + 0.28 * Math.sin(time * (darkness > 0.2 ? 5.2 : 2.6));
      if (runeGlow > 0.4) {
        const boost = (runeGlow - 0.35) * runePulse;
        const shiftX = backdropLayer ? -(backdropLayer.layerLeft % VIRTUAL_WIDTH) : 0;
        const runeCenters: readonly [number, number, number][] = [
          [348, 212, 34],
          [312, 294, 40],
          [388, 296, 40],
          [545, 294, 46],
        ];
        for (const [baseRx, ry, rr] of runeCenters) {
          const rx = ((baseRx + shiftX) % VIRTUAL_WIDTH + VIRTUAL_WIDTH) % VIRTUAL_WIDTH;
          const rg = ctx.createRadialGradient(rx, ry, 2, rx, ry, rr);
          rg.addColorStop(0, `rgba(92, 252, 255, ${0.42 * boost})`);
          rg.addColorStop(0.6, `rgba(42, 215, 245, ${0.18 * boost})`);
          rg.addColorStop(1, 'rgba(20, 140, 200, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(rx, ry, rr, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 6. Distant Phase 2 muffled underwater surface lightning bolt & diffuse flash
      if (lightning > 0.02) {
        ctx.save();
        ctx.fillStyle = `rgba(168, 246, 255, ${lightning * 0.18})`;
        ctx.fillRect(-pad, -pad, targetW, 255);
        ctx.strokeStyle = `rgba(218, 253, 255, ${lightning * 0.8})`;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(lightningX, -10);
        ctx.lineTo(lightningX - 18, 42);
        ctx.lineTo(lightningX + 12, 76);
        ctx.lineTo(lightningX - 24, 134);
        ctx.lineTo(lightningX + 8, 178);
        ctx.stroke();
        ctx.restore();
      }

      // 7. Dark Volcanic Vent Bubble Streams + Drifting Bioluminescent Plankton
      if (poseidon) {
        ctx.save();
        for (let i = 0; i < poseidon.ventBubbles.length; i++) {
          const b = poseidon.ventBubbles[i];
          if (!b.active) continue;
          const a = Math.max(0, b.life / b.maxLife);
          ctx.globalAlpha = a * 0.78;
          ctx.fillStyle = b.dark ? '#17384d' : '#58d4eb';
          ctx.strokeStyle = ink;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(195, 248, 255, 0.75)';
          ctx.beginPath();
          ctx.arc(
            b.x - b.radius * 0.3,
            b.y - b.radius * 0.3,
            Math.max(1, b.radius * 0.25),
            0,
            Math.PI * 2
          );
          ctx.fill();
        }

        for (let i = 0; i < poseidon.plankton.length; i++) {
          const sp = poseidon.plankton[i];
          const pulse = 0.45 + 0.55 * Math.sin(time * 3.1 + sp.phase);
          ctx.globalAlpha = (0.32 + runeGlow * 0.45) * pulse;
          ctx.fillStyle = sp.cyanTint ? '#7ae5ff' : '#d6ff99';
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 8. Phase 2 Abyss Darkness Atmospheric Overlay
      if (darkness > 0.01) {
        ctx.fillStyle = `rgba(3, 10, 22, ${0.38 * darkness})`;
        ctx.fillRect(-pad, -pad, targetW, targetH);
      }

      ctx.restore();
      return;
    }

    ctx.save();

    // 1. Backmost vertical ocean gradient (#1c5d7d near surface -> #071626 deep abyssal navy)
    const topCol = darkness > 0.01 ? lerpHexColor('#1c5d7d', '#0d3147', darkness) : '#1c5d7d';
    const midCol = darkness > 0.01 ? lerpHexColor('#0e3652', '#081e33', darkness) : '#0e3652';
    const botCol = darkness > 0.01 ? lerpHexColor('#071626', '#040b14', darkness) : '#071626';
    const bgGrad = ctx.createLinearGradient(0, -16, 0, VIRTUAL_HEIGHT + 16);
    bgGrad.addColorStop(0, topCol);
    bgGrad.addColorStop(0.45, midCol);
    bgGrad.addColorStop(1, botCol);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(-16, -16, VIRTUAL_WIDTH + 32, VIRTUAL_HEIGHT + 32);

    // Luminous water-surface opening glow near top center
    const surfaceGlow = ctx.createRadialGradient(480, -12, 24, 480, 12, 330);
    surfaceGlow.addColorStop(0, `rgba(148, 244, 255, ${0.62 - darkness * 0.25 + lightning * 0.35})`);
    surfaceGlow.addColorStop(0.42, `rgba(62, 185, 222, ${0.28 - darkness * 0.1 + lightning * 0.18})`);
    surfaceGlow.addColorStop(1, 'rgba(12, 54, 82, 0)');
    ctx.fillStyle = surfaceGlow;
    ctx.fillRect(-16, -16, VIRTUAL_WIDTH + 32, 300);

    // Stylized rippling surface-water undersides along top edge
    ctx.fillStyle = `rgba(9, 34, 54, ${0.52 + darkness * 0.2})`;
    for (let i = 0; i < 11; i++) {
      const rx = ((i * 112 + time * 18 * speedMult) % (VIRTUAL_WIDTH + 140)) - 70;
      const rw = 52 + (i % 3) * 24;
      const ry = 8 + (i % 3) * 10 + Math.sin(time * 2 + i) * 3;
      ctx.beginPath();
      ctx.ellipse(rx, ry, rw, 5.5 + (i % 2) * 2.5, -0.06, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant Phase 2 muffled surface lightning bolt & diffuse water flash
    if (lightning > 0.02) {
      ctx.save();
      ctx.fillStyle = `rgba(170, 245, 255, ${lightning * 0.16})`;
      ctx.fillRect(-16, -16, VIRTUAL_WIDTH + 32, 260);
      ctx.strokeStyle = `rgba(215, 252, 255, ${lightning * 0.78})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(lightningX, -10);
      ctx.lineTo(lightningX - 18, 42);
      ctx.lineTo(lightningX + 12, 76);
      ctx.lineTo(lightningX - 24, 134);
      ctx.lineTo(lightningX + 8, 178);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Shadowy dark Atlantean palace spires, domes & grand colonnades (backmost silhouette layer)
    ctx.save();
    ctx.fillStyle = darkness > 0.01 ? lerpHexColor('#0d243b', '#071524', darkness) : '#0d243b';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';

    // Far left towering spire & onion dome palace
    ctx.beginPath();
    ctx.moveTo(118, 460);
    ctx.lineTo(132, 225);
    ctx.lineTo(162, 162);
    ctx.lineTo(192, 225);
    ctx.lineTo(198, 250);
    // Main grand Atlantean dome
    ctx.quadraticCurveTo(212, 150, 286, 86);
    ctx.lineTo(294, 42); // Spire tip
    ctx.lineTo(302, 86);
    ctx.quadraticCurveTo(372, 150, 384, 246);
    // Secondary dome
    ctx.lineTo(395, 210);
    ctx.lineTo(405, 164);
    ctx.lineTo(416, 210);
    ctx.lineTo(432, 248);
    // Mid-right tall spire & temple roof
    ctx.lineTo(492, 256);
    ctx.lineTo(508, 172);
    ctx.lineTo(528, 122);
    ctx.lineTo(548, 172);
    ctx.lineTo(564, 248);
    // Right jagged underwater canyon ridges & sunken citadel tower
    ctx.lineTo(605, 132);
    ctx.lineTo(680, 146);
    ctx.lineTo(715, 210);
    ctx.lineTo(735, 136);
    ctx.lineTo(762, 140);
    ctx.lineTo(792, 84);
    ctx.lineTo(862, 46);
    ctx.lineTo(976, 108);
    ctx.lineTo(976, 480);
    ctx.lineTo(118, 480);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Atlantean palace arched lower arcade + grand staircase
    ctx.fillStyle = '#091a2c';
    ctx.fillRect(218, 272, 355, 175);
    ctx.strokeRect(218, 272, 355, 175);

    // Arched dark colonnade openings
    ctx.fillStyle = '#05101c';
    for (let i = 0; i < 6; i++) {
      const ax = 432 + i * 24;
      ctx.beginPath();
      ctx.moveTo(ax, 396);
      ctx.lineTo(ax, 322);
      ctx.arc(ax + 8, 322, 8, Math.PI, 0);
      ctx.lineTo(ax + 16, 396);
      ctx.closePath();
      ctx.fill();
    }

    // Grand sanctuary doorway & glowing Atlantean runes along columns!
    ctx.fillStyle = '#040d18';
    ctx.fillRect(326, 286, 56, 98);
    ctx.strokeRect(326, 286, 56, 98);

    // Faint glowing cyan Atlantean runes (brighter bioluminescent cyan/teal in Phase 2!)
    ctx.save();
    ctx.strokeStyle = `rgba(74, 245, 255, ${0.32 + runeGlow * 0.65})`;
    ctx.fillStyle = `rgba(110, 250, 255, ${0.28 + runeGlow * 0.6})`;
    ctx.lineWidth = 2;
    const runeCols = [308, 396];
    for (const rcx of runeCols) {
      for (let r = 0; r < 5; r++) {
        const ry = 294 + r * 18;
        ctx.beginPath();
        if (r % 2 === 0) {
          ctx.moveTo(rcx - 4, ry);
          ctx.lineTo(rcx + 4, ry);
          ctx.moveTo(rcx, ry - 4);
          ctx.lineTo(rcx, ry + 5);
        } else {
          ctx.moveTo(rcx - 4, ry - 3);
          ctx.lineTo(rcx + 4, ry + 3);
          ctx.moveTo(rcx + 4, ry - 3);
          ctx.lineTo(rcx - 4, ry + 3);
        }
        ctx.stroke();
      }
    }
    // Glowing crest rune above doorway
    ctx.beginPath();
    ctx.arc(354, 266, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(354, 256);
    ctx.lineTo(354, 276);
    ctx.moveTo(345, 266);
    ctx.lineTo(363, 266);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // 3. Distant school of tiny fish silhouettes drifting across the mid-upper depths
    ctx.save();
    ctx.fillStyle = 'rgba(7, 24, 42, 0.58)';
    for (let f = 0; f < 13; f++) {
      const fx =
        ((460 + f * 15 + ((f % 4) - 1.5) * 10 - time * (11 + (f % 3) * 4) * speedMult + 1100) %
          1040) -
        40;
      const fy = 154 + (f % 5) * 11 + Math.sin(time * 2.2 + f) * 4;
      ctx.beginPath();
      ctx.ellipse(fx, fy, 6.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(fx + 5, fy);
      ctx.lineTo(fx + 9.5, fy - 3);
      ctx.lineTo(fx + 9.5, fy + 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 4. Swaying Diagonal God Rays (4 translucent light shafts rgba(122, 229, 255, 0.08))
    ctx.save();
    const rayAlpha = 0.08 + lightning * 0.07 - darkness * 0.02;
    const rays: readonly { xTop: number; wTop: number; slant: number; wBot: number; sway: number }[] = [
      { xTop: 310, wTop: 58, slant: -125, wBot: 135, sway: 0.55 },
      { xTop: 430, wTop: 72, slant: -55, wBot: 155, sway: 0.72 },
      { xTop: 535, wTop: 64, slant: 38, wBot: 145, sway: 0.63 },
      { xTop: 645, wTop: 50, slant: 118, wBot: 120, sway: 0.48 },
    ];
    for (let i = 0; i < rays.length; i++) {
      const r = rays[i];
      const swayOff = Math.sin(time * r.sway + i * 1.6) * 24;
      const rayGrad = ctx.createLinearGradient(r.xTop, 0, r.xTop + r.slant, 470);
      rayGrad.addColorStop(0, `rgba(122, 229, 255, ${rayAlpha * 1.45})`);
      rayGrad.addColorStop(0.55, `rgba(122, 229, 255, ${rayAlpha})`);
      rayGrad.addColorStop(1, 'rgba(122, 229, 255, 0)');
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(r.xTop - r.wTop * 0.5 + swayOff * 0.25, -16);
      ctx.lineTo(r.xTop + r.wTop * 0.5 + swayOff * 0.25, -16);
      ctx.lineTo(r.xTop + r.slant + r.wBot * 0.5 + swayOff, 475);
      ctx.lineTo(r.xTop + r.slant - r.wBot * 0.5 + swayOff, 475);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 5. Midground Ruins: Broken Greek pillars, ruined temple arch (right), overgrown statue (left), & canyon rocks
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';

    // Right classical ruined temple lintel arch behind Poseidon
    ctx.fillStyle = '#2d5366';
    const templeCols = [664, 724, 782];
    for (const cx of templeCols) {
      ctx.fillRect(cx, 252, 24, 185);
      ctx.strokeRect(cx, 252, 24, 185);
      // Fluting lines
      ctx.beginPath();
      ctx.moveTo(cx + 8, 258);
      ctx.lineTo(cx + 8, 430);
      ctx.moveTo(cx + 16, 258);
      ctx.lineTo(cx + 16, 430);
      ctx.stroke();
    }
    // Cracked slanted temple pediment / lintel beam
    ctx.fillStyle = '#3b677d';
    ctx.beginPath();
    ctx.moveTo(646, 260);
    ctx.lineTo(758, 198);
    ctx.lineTo(816, 218);
    ctx.lineTo(812, 254);
    ctx.lineTo(652, 276);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tall standing Greek Ionic pillar on the left
    ctx.fillStyle = '#3c6375';
    ctx.fillRect(142, 210, 34, 248);
    ctx.strokeRect(142, 210, 34, 248);
    // Fluted grooves
    ctx.beginPath();
    ctx.moveTo(152, 216);
    ctx.lineTo(152, 452);
    ctx.moveTo(164, 216);
    ctx.lineTo(164, 452);
    ctx.stroke();
    // Ionic scroll capital
    ctx.fillStyle = '#4c798c';
    ctx.beginPath();
    ctx.roundRect(130, 194, 58, 22, 6);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(136, 205, 8, 0, Math.PI * 2);
    ctx.arc(182, 205, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Overgrown mossy sea-serpent / Atlantean bearded statue beside left pillar
    ctx.fillStyle = '#2d4e57';
    ctx.beginPath();
    ctx.moveTo(200, 446);
    ctx.lineTo(208, 330);
    ctx.quadraticCurveTo(212, 286, 234, 272);
    ctx.arc(236, 262, 18, Math.PI * 0.75, Math.PI * 2.25);
    ctx.quadraticCurveTo(260, 294, 258, 345);
    ctx.lineTo(266, 446);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Mossy stone cap & beard detail
    ctx.fillStyle = '#3e6e58';
    ctx.beginPath();
    ctx.ellipse(234, 246, 17, 7, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Fallen slanted broken Greek pillar chunk
    ctx.save();
    ctx.translate(278, 392);
    ctx.rotate(0.55);
    ctx.fillStyle = '#3b6273';
    ctx.fillRect(-19, -56, 38, 112);
    ctx.strokeRect(-19, -56, 38, 112);
    ctx.beginPath();
    ctx.moveTo(-7, -50);
    ctx.lineTo(-7, 50);
    ctx.moveTo(7, -50);
    ctx.lineTo(7, 50);
    ctx.stroke();
    ctx.restore();

    // 6. Rusted Hanging Anchor (TOP-LEFT ONLY, gently swaying on cartoon chain links!)
    const anchorSway = Math.sin(time * 1.15 * speedMult) * 0.065;
    ctx.save();
    ctx.translate(82, -8);
    ctx.rotate(anchorSway);
    // Thick chain links descending from top-left
    ctx.strokeStyle = ink;
    ctx.fillStyle = '#4e3f3a';
    ctx.lineWidth = 3;
    for (let c = 0; c < 4; c++) {
      ctx.beginPath();
      ctx.ellipse(0, 14 + c * 22, 7.5, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#153a50';
      ctx.beginPath();
      ctx.ellipse(0, 14 + c * 22, 3, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4e3f3a';
    }
    // Anchor shank, crossbar, & curved flukes
    ctx.fillStyle = '#5c463d';
    ctx.fillRect(-6, 94, 12, 84);
    ctx.strokeRect(-6, 94, 12, 84);
    ctx.fillRect(-34, 112, 68, 10);
    ctx.strokeRect(-34, 112, 68, 10);
    // Curved anchor arms & sharp flukes
    ctx.beginPath();
    ctx.moveTo(-48, 152);
    ctx.quadraticCurveTo(-24, 198, 0, 186);
    ctx.quadraticCurveTo(24, 198, 48, 152);
    ctx.lineTo(36, 158);
    ctx.quadraticCurveTo(18, 182, 0, 174);
    ctx.quadraticCurveTo(-18, 182, -36, 158);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Anchor ring
    ctx.beginPath();
    ctx.arc(0, 96, 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 7. Bottom-Left & Bottom-Right Volcanic Vents emitting dark bubble streams!
    const drawVent = (vx: number, vy: number, scale: number) => {
      ctx.save();
      ctx.translate(vx, vy);
      ctx.scale(scale, scale);
      ctx.fillStyle = '#142433';
      ctx.beginPath();
      ctx.moveTo(-64, 74);
      ctx.lineTo(-26, -6);
      ctx.lineTo(24, -6);
      ctx.lineTo(68, 74);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing thermal vent rim
      ctx.fillStyle = `rgba(42, 185, 195, ${0.38 + runeGlow * 0.42})`;
      ctx.beginPath();
      ctx.ellipse(-1, -6, 22, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Subtle rising dark volcanic plume
      const plumeGrad = ctx.createLinearGradient(0, -10, 0, -92);
      plumeGrad.addColorStop(0, 'rgba(10, 26, 38, 0.58)');
      plumeGrad.addColorStop(1, 'rgba(10, 26, 38, 0)');
      ctx.fillStyle = plumeGrad;
      ctx.beginPath();
      ctx.moveTo(-18, -8);
      ctx.quadraticCurveTo(-26 + Math.sin(time * 2.2) * 8, -48, -12, -92);
      ctx.lineTo(14, -92);
      ctx.quadraticCurveTo(24 + Math.cos(time * 2.0) * 8, -48, 18, -8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawVent(114, 474, 0.92);
    drawVent(882, 448, 1.05);
    ctx.restore();

    // 8. Dark Volcanic Vent Bubble Streams + Bioluminescent Plankton / Sea Dust
    if (poseidon) {
      ctx.save();
      for (let i = 0; i < poseidon.ventBubbles.length; i++) {
        const b = poseidon.ventBubbles[i];
        if (!b.active) continue;
        const a = Math.max(0, b.life / b.maxLife);
        ctx.globalAlpha = a * 0.78;
        ctx.fillStyle = b.dark ? '#17384d' : '#58d4eb';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(195, 248, 255, 0.75)';
        ctx.beginPath();
        ctx.arc(b.x - b.radius * 0.3, b.y - b.radius * 0.3, Math.max(1, b.radius * 0.25), 0, Math.PI * 2);
        ctx.fill();
      }

      // Drifting bioluminescent plankton / sea dust specks
      for (let i = 0; i < poseidon.plankton.length; i++) {
        const sp = poseidon.plankton[i];
        const pulse = 0.45 + 0.55 * Math.sin(time * 3.1 + sp.phase);
        ctx.globalAlpha = (0.3 + runeGlow * 0.45) * pulse;
        ctx.fillStyle = sp.cyanTint ? '#7ae5ff' : '#d6ff99';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 9. Phase 2 Abyss Darkness Atmospheric Vignette Overlay
    if (darkness > 0.01) {
      ctx.save();
      ctx.fillStyle = `rgba(3, 10, 22, ${0.34 * darkness})`;
      ctx.fillRect(-16, -16, VIRTUAL_WIDTH + 32, VIRTUAL_HEIGHT + 32);
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * BOSS #3 FOREGROUND SEAFLOOR: Sandy seabed with sunken caustic courtyard, vibrant corals,
   * swaying kelp, and tiny scattered cartoon easter-egg ruins (pineapple, stone head, dome rock)!
   */
  private drawPoseidonSeafloorForeground(
    ctx: CanvasRenderingContext2D,
    time: number,
    poseidon: PoseidonRenderState | null
  ): void {
    const ink = '#080e14';
    const speedMult = poseidon ? poseidon.currentSpeedMult : 1.0;

    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1. Undulating sandy seafloor ridge
    const sandGrad = ctx.createLinearGradient(0, 468, 0, VIRTUAL_HEIGHT + 12);
    sandGrad.addColorStop(0, '#3e6e7a');
    sandGrad.addColorStop(0.45, '#254a59');
    sandGrad.addColorStop(1, '#122936');
    ctx.fillStyle = sandGrad;
    ctx.beginPath();
    ctx.moveTo(-16, VIRTUAL_HEIGHT + 16);
    ctx.lineTo(-16, 488);
    ctx.quadraticCurveTo(130, 468, 285, 486);
    ctx.quadraticCurveTo(465, 498, 645, 484);
    ctx.quadraticCurveTo(815, 468, VIRTUAL_WIDTH + 16, 486);
    ctx.lineTo(VIRTUAL_WIDTH + 16, VIRTUAL_HEIGHT + 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Sunken cracked stone plaza & shimmering animated cyan water caustics in center floor
    ctx.save();
    ctx.fillStyle = '#336270';
    ctx.beginPath();
    ctx.moveTo(295, 536);
    ctx.lineTo(324, 492);
    ctx.lineTo(618, 492);
    ctx.lineTo(646, 536);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Animated caustic water light ribbons across the sunken plaza
    ctx.strokeStyle = 'rgba(138, 240, 255, 0.36)';
    ctx.lineWidth = 2.2;
    for (let c = 0; c < 4; c++) {
      const cy = 502 + c * 9;
      ctx.beginPath();
      for (let x = 330; x <= 610; x += 28) {
        const wy = cy + Math.sin(x * 0.045 + time * 2.4 * speedMult + c * 1.4) * 3.2;
        if (x === 330) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    ctx.restore();

    // 3. Easter Egg Ruin #1 (FAR LEFT): Cartoon Pineapple House!
    ctx.save();
    ctx.translate(238, 482);
    // Leafy green crown
    ctx.fillStyle = '#4f8f46';
    const crownLeaves = [-14, -6, 0, 7, 15];
    for (let l = 0; l < crownLeaves.length; l++) {
      const lx = crownLeaves[l];
      ctx.beginPath();
      ctx.moveTo(lx * 0.4, -22);
      ctx.quadraticCurveTo(lx * 1.15, -36 - (l === 2 ? 6 : 0), lx * 1.4, -40 + Math.abs(l - 2) * 3);
      ctx.quadraticCurveTo(lx * 0.7, -30, lx * 0.1 + 4, -22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // Golden-orange pineapple body
    ctx.fillStyle = '#d49a38';
    ctx.beginPath();
    ctx.ellipse(0, 0, 19, 25, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Subtle crosshatch diamond texture
    ctx.strokeStyle = 'rgba(65, 36, 12, 0.45)';
    ctx.lineWidth = 1.4;
    for (let d = -12; d <= 12; d += 8) {
      ctx.beginPath();
      ctx.moveTo(d - 10, -14);
      ctx.lineTo(d + 10, 14);
      ctx.moveTo(d + 10, -14);
      ctx.lineTo(d - 10, 14);
      ctx.stroke();
    }
    // Arched steel door & porthole window
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.fillStyle = '#5a7f8c';
    ctx.beginPath();
    ctx.roundRect(-6, 6, 12, 17, [6, 6, 1, 1]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8ee4f5';
    ctx.beginPath();
    ctx.arc(-8, -5, 4, 0, Math.PI * 2);
    ctx.arc(8, -1, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 4. Easter Egg Ruin #2 (BOTTOM-CENTER-RIGHT): Sculpted Stone Moai Tiki Head House!
    ctx.save();
    ctx.translate(636, 480);
    ctx.fillStyle = '#476878';
    ctx.beginPath();
    ctx.moveTo(-22, 34);
    ctx.lineTo(-18, -32);
    ctx.lineTo(18, -32);
    ctx.lineTo(22, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Side stone ears
    ctx.fillRect(-26, -12, 7, 22);
    ctx.strokeRect(-26, -12, 7, 22);
    ctx.fillRect(19, -12, 7, 22);
    ctx.strokeRect(19, -12, 7, 22);
    // Heavy brow ridge & elongated nose
    ctx.fillStyle = '#385563';
    ctx.fillRect(-16, -20, 32, 7);
    ctx.strokeRect(-16, -20, 32, 7);
    ctx.beginPath();
    ctx.moveTo(-5, -13);
    ctx.lineTo(-7, 10);
    ctx.lineTo(7, 10);
    ctx.lineTo(5, -13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Two round porthole eyes & arched wood door
    ctx.fillStyle = '#7ad4e6';
    ctx.beginPath();
    ctx.arc(-9, -7, 4.2, 0, Math.PI * 2);
    ctx.arc(9, -7, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#6e4c36';
    ctx.beginPath();
    ctx.roundRect(-6, 16, 12, 17, [6, 6, 1, 1]);
    ctx.fill();
    ctx.stroke();
    // Mossy cap on top
    ctx.fillStyle = '#427057';
    ctx.beginPath();
    ctx.ellipse(0, -32, 17, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 5. Easter Egg Ruin #3 (FAR RIGHT): Brown Dome Rock with Rusty Antenna!
    ctx.save();
    ctx.translate(822, 502);
    // Rusty T-shaped weathervane antenna on top
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(0, -38);
    ctx.moveTo(-12, -34);
    ctx.lineTo(12, -34);
    ctx.stroke();
    // Rounded earthen-brown rock dome
    ctx.fillStyle = '#6e4b38';
    ctx.beginPath();
    ctx.arc(0, 6, 30, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Rock speckles
    ctx.fillStyle = '#4c3224';
    ctx.beginPath();
    ctx.arc(-12, -8, 3, 0, Math.PI * 2);
    ctx.arc(10, -12, 2.5, 0, Math.PI * 2);
    ctx.arc(14, -2, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 6. Swaying Foreground Kelp & Vibrant Bold-Outlined Corals
    const drawKelpCluster = (kx: number, ky: number, blades: number, height: number) => {
      for (let b = 0; b < blades; b++) {
        const bx = kx + (b - (blades - 1) / 2) * 11;
        const bh = height * (0.75 + (b % 3) * 0.16);
        const sway = Math.sin(time * 2.2 * speedMult + b * 1.1 + kx * 0.03) * (10 + speedMult * 4);
        ctx.fillStyle = b % 2 === 0 ? '#3a784c' : '#2b5e3e';
        ctx.beginPath();
        ctx.moveTo(bx - 5, ky);
        ctx.quadraticCurveTo(bx - 8 + sway * 0.5, ky - bh * 0.5, bx + sway, ky - bh);
        ctx.quadraticCurveTo(bx + 8 + sway * 0.5, ky - bh * 0.5, bx + 5, ky);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    };
    drawKelpCluster(36, 538, 4, 92);
    drawKelpCluster(408, 540, 4, 82);
    drawKelpCluster(736, 534, 3, 72);

    // Branching coral silhouettes on bottom-left & bottom-right corners
    const drawBranchCoral = (cx: number, cy: number, color: string, flip = 1) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(flip, 1);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-10, 12);
      ctx.lineTo(-14, -18);
      ctx.lineTo(-26, -34);
      ctx.lineTo(-18, -38);
      ctx.lineTo(-8, -22);
      ctx.lineTo(-4, -46);
      ctx.lineTo(5, -46);
      ctx.lineTo(4, -20);
      ctx.lineTo(18, -36);
      ctx.lineTo(25, -30);
      ctx.lineTo(10, -10);
      ctx.lineTo(12, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    drawBranchCoral(24, 524, '#b85a82', 1);
    drawBranchCoral(116, 532, '#c99352', -1);
    drawBranchCoral(176, 534, '#8d5ca8', 1);
    drawBranchCoral(898, 526, '#c78c4e', -1);
    drawBranchCoral(942, 534, '#b5567c', 1);

    ctx.restore();
  }

  /**
   * BOSS #3: POSEIDON, GOD OF THE SEA — STRICTLY USES ONLY THE REFERENCE PHOTO DESIGN
   * (`public/sprites/poseidon-body.png`), reanimated with distinct Windup -> Action -> Recovery
   * choreography across all 6 attacks + 4-stage 2.3s Phase 2 transition (never any other design!).
   */
  private drawPoseidonBoss(
    ctx: CanvasRenderingContext2D,
    boss: BossState,
    time: number,
    flash: boolean,
    poseidon: PoseidonRenderState | null
  ): void {
    const sprite = this.poseidonBodySprite;
    if (!sprite) return; // Strictly wait for the exact photo Poseidon sprite — never draw an alternate design!

    const animState = poseidon ? poseidon.animState : 'IDLE';
    const sub = poseidon ? poseidon.animSubPhase : 'none';
    const sp = poseidon ? poseidon.subPhaseProgress : 0;
    const isP2 = poseidon?.state === 'PHASE_2' || poseidon?.state === 'AWAKENING';
    const coilPhase = poseidon ? poseidon.tailCoilPhase : time * 2.1;
    const tridentGlow = poseidon ? poseidon.tridentGlow : 0.25;
    const eyeGlow = poseidon ? poseidon.eyeGlow : 0.48;
    const disintegrate = poseidon ? poseidon.defeatDisintegrate : 0;
    const shockwave = poseidon ? poseidon.shockwaveProgress : 0;
    const obeliskWave = poseidon ? poseidon.obeliskShockwaveProgress : 0;
    const fishArcAlpha = poseidon ? poseidon.fishSlashArcAlpha : 0;
    const slamImpactAlpha = poseidon ? poseidon.slamImpactAlpha : 0;
    const catchSpark = poseidon ? poseidon.catchSparkProgress : 0;
    const palmRingAlpha = poseidon ? poseidon.palmRingAlpha : 0;
    const effectiveFlash = flash || Boolean(poseidon?.staggerFlash);

    // Choose distinct hand-crafted pose sprite (different arm & fish-tail positions per attack phase!)
    // + grounded body lunge, squash-stretch, and live sinusoidal fish-tail wave!
    type PoseidonPoseKey = 'idle' | 'empty' | 'cast' | 'slam';
    const hasTrident = poseidon ? poseidon.hasTridentInHand : true;
    let poseKey: PoseidonPoseKey = hasTrident ? 'idle' : 'empty';
    let offX = 0;
    let offY = 0;
    let rot = Math.sin(coilPhase * 0.7) * (isP2 ? 0.032 : 0.02);
    let sx = 1 + Math.sin(time * (isP2 ? 3.8 : 2.6)) * 0.016;
    let sy = 1 - Math.sin(time * (isP2 ? 3.8 : 2.6)) * 0.016;
    let tailWaveAmp = isP2 ? 9.5 : 6.5;
    let crownFlash = isP2 ? 0.85 : 0;
    let recallRingAlpha = 0;

    if (animState === 'OBELISK_SUMMON') {
      if (sub === 'windup') {
        const e = Math.sin(sp * Math.PI * 0.5);
        poseKey = 'cast';
        offX = 14 * e;
        offY = -28 * e;
        rot = 0.08 * e;
        sx = 1 - 0.05 * e;
        sy = 1 + 0.07 * e;
        tailWaveAmp = 10;
        crownFlash = Math.max(crownFlash, e);
      } else if (sub === 'action') {
        const e = Math.min(1, sp * 1.7);
        poseKey = 'slam';
        offX = -26 * e;
        offY = -12 + 44 * e;
        rot = -0.1 * e;
        sx = 1 + 0.09 * e;
        sy = 1 - 0.08 * e;
        tailWaveAmp = 13;
        crownFlash = 1;
      } else {
        const e = sp;
        poseKey = e < 0.35 ? 'slam' : 'idle';
        offX = -26 * (1 - e);
        offY = 26 * (1 - e);
        rot = -0.08 * (1 - e);
        tailWaveAmp = 9;
      }
    } else if (animState === 'TRIDENT_THROW') {
      if (sub === 'windup') {
        const e = Math.sin(sp * Math.PI * 0.5);
        poseKey = 'cast'; // Overhead horizontal trident aim + outstretched targeting palm!
        offX = 28 * e;
        offY = -10 * e;
        rot = 0.06 * e;
        sx = 1 - 0.04 * e;
        sy = 1 + 0.04 * e;
        tailWaveAmp = 11;
      } else {
        const e = Math.sin(sp * Math.PI * 0.5);
        poseKey = hasTrident ? 'cast' : 'empty';
        offX = 28 - 70 * e;
        rot = -0.1 * e;
        sx = 1 + 0.1 * e;
        sy = 1 - 0.06 * e;
        tailWaveAmp = 14;
      }
    } else if (animState === 'EMPTY_HANDED') {
      poseKey = 'empty';
      offX = -22 + Math.sin(time * 5.2) * 5;
      rot = -0.05 + Math.sin(time * 7) * 0.025;
      tailWaveAmp = 11;
      recallRingAlpha = 0.92;
    } else if (animState === 'TRIDENT_CATCH') {
      const recoil = Math.sin(Math.min(1, sp * 1.4) * Math.PI);
      poseKey = 'idle';
      offX = 18 * recoil;
      rot = 0.1 * recoil;
      sx = 1 - 0.07 * recoil;
      sy = 1 + 0.07 * recoil;
      tailWaveAmp = 12;
    } else if (animState === 'FISH_COMMAND') {
      const topCorner = poseidon?.fishSlashDir === 'tr_to_bl';
      if (sub === 'windup') {
        const e = Math.sin(sp * Math.PI * 0.5);
        poseKey = 'cast';
        offX = 22 * e;
        offY = (topCorner ? -24 : 18) * e;
        rot = (topCorner ? 0.1 : -0.1) * e;
        tailWaveAmp = 11;
      } else if (sub === 'action') {
        // Distinct forward-sweeping command pose (no false ground-slam!)
        const e = Math.min(1, sp * 1.5);
        poseKey = 'cast';
        offX = 22 - 58 * e;
        offY = topCorner ? -24 + 34 * e : 18 - 32 * e;
        rot = topCorner ? -0.16 * e : 0.16 * e;
        sx = 1 + 0.09 * e;
        sy = 1 - 0.06 * e;
        tailWaveAmp = 15;
      } else {
        const e = sp;
        poseKey = e < 0.35 ? 'cast' : 'idle';
        offX = -36 * (1 - e);
        offY = (topCorner ? 10 : -14) * (1 - e);
        tailWaveAmp = 9;
      }
    } else if (animState === 'EARTHSHAKER_SLAM') {
      if (sub === 'windup') {
        const e = Math.sin(sp * Math.PI * 0.5);
        poseKey = 'cast';
        offX = 16 * e;
        offY = -36 * e;
        rot = 0.12 * e;
        sx = 1 - 0.06 * e;
        sy = 1 + 0.08 * e;
        tailWaveAmp = 12;
      } else if (sub === 'action') {
        const e = Math.min(1, sp * 1.8);
        poseKey = 'slam';
        offX = -34 * e;
        offY = -20 + 62 * e;
        rot = -0.14 * e;
        sx = 1 + 0.13 * e;
        sy = 1 - 0.1 * e;
        tailWaveAmp = 15;
      } else {
        const e = sp;
        poseKey = e < 0.35 ? 'slam' : 'idle';
        offX = -34 * (1 - e);
        offY = 38 * (1 - e);
        tailWaveAmp = 9;
      }
    } else if (animState === 'RIPTIDE_JET') {
      if (sub === 'windup') {
        const e = Math.sin(sp * Math.PI * 0.5);
        poseKey = 'cast';
        offX = 26 * e;
        rot = 0.09 * e;
        tailWaveAmp = 12;
      } else if (sub === 'action') {
        const e = Math.min(1, sp * 1.6);
        poseKey = 'cast';
        offX = 26 - 68 * e;
        rot = -0.14 * e;
        sx = 1 + 0.12 * e;
        sy = 1 - 0.07 * e;
        tailWaveAmp = 16;
      } else {
        const e = sp;
        poseKey = e < 0.4 ? 'cast' : 'idle';
        offX = -42 * (1 - e);
        tailWaveAmp = 9;
      }
    } else if (animState === 'PHASE_2_TRANSITION') {
      if (sub === 'stagger') {
        poseKey = 'empty';
        offX = 28 * Math.sin(Math.min(1, sp * 1.4) * Math.PI * 0.5) + Math.sin(time * 52) * 3;
        rot = 0.12;
        tailWaveAmp = 12;
      } else if (sub === 'coil') {
        const e = sp;
        poseKey = 'slam';
        offX = 20 * (1 - e);
        offY = 20 * e;
        sx = 1 - 0.08 * e;
        sy = 1 - 0.1 * e;
        tailWaveAmp = 15;
        crownFlash = 0.5 + 0.5 * e;
      } else if (sub === 'roar') {
        const e = Math.min(1, sp * 1.4);
        poseKey = 'cast';
        offX = Math.sin(time * 54) * 5;
        offY = 16 - 48 * e;
        rot = 0.08 * e;
        sx = 0.94 + 0.3 * e;
        sy = 0.92 + 0.32 * e;
        tailWaveAmp = 18;
        crownFlash = 1;
      } else {
        const e = sp;
        poseKey = e < 0.4 ? 'cast' : 'idle';
        offY = -32 * (1 - e);
        sx = 1.24 - 0.19 * e;
        sy = 1.24 - 0.19 * e;
        crownFlash = 0.95;
      }
    }

    ctx.save();

    // Expanding horizontal cyan-white shockwave ring below coiled tail on OBELISK_SUMMON action!
    if (obeliskWave > 0.01 && obeliskWave < 1) {
      ctx.save();
      ctx.globalAlpha = (1 - obeliskWave) * 0.88;
      ctx.strokeStyle = '#9cf8ff';
      ctx.lineWidth = 6 * (1 - obeliskWave) + 2;
      ctx.beginPath();
      ctx.ellipse(0, 152, 36 + obeliskWave * 165, 12 + obeliskWave * 28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Dramatic Phase 2 Transformation vortex suction rings during COIL stage
    if (animState === 'PHASE_2_TRANSITION' && (sub === 'coil' || sub === 'roar')) {
      ctx.save();
      const vR = sub === 'coil' ? 230 * (1 - sp * 0.55) : 140 + sp * 120;
      const vGrad = ctx.createRadialGradient(0, 0, 20, 0, 0, vR);
      vGrad.addColorStop(0, 'rgba(130, 255, 255, 0.55)');
      vGrad.addColorStop(0.55, 'rgba(28, 175, 225, 0.28)');
      vGrad.addColorStop(1, 'rgba(5, 20, 40, 0)');
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(0, 0, vR, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(time * (sub === 'coil' ? -8 : 11));
      ctx.strokeStyle = sub === 'coil' ? '#7af7ff' : '#fff29e';
      ctx.lineWidth = 4.5;
      for (let ring = 0; ring < 3; ring++) {
        ctx.globalAlpha = 0.65 - ring * 0.16;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(36, vR * (0.45 + ring * 0.24)), ring * 1.4, ring * 1.4 + 2.4);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Massive Phase 2 Abyssal Roar: TRIPLE expanding cyan-white-gold shockwaves + jagged lightning bolts!
    if (shockwave > 0.01 && shockwave < 1) {
      ctx.save();
      const swR = 50 + shockwave * 560;
      ctx.globalAlpha = (1 - shockwave) * 0.95;
      ctx.strokeStyle = '#6cf7ff';
      ctx.lineWidth = 18 * (1 - shockwave) + 3;
      ctx.beginPath();
      ctx.arc(0, -10, swR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 8 * (1 - shockwave) + 2;
      ctx.beginPath();
      ctx.arc(0, -10, swR * 0.84, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ffe875';
      ctx.lineWidth = 5 * (1 - shockwave) + 1.5;
      ctx.beginPath();
      ctx.arc(0, -10, swR * 0.68, 0, Math.PI * 2);
      ctx.stroke();

      // Radiating jagged underwater lightning arcs bursting out from Poseidon
      if (shockwave < 0.72) {
        ctx.strokeStyle = '#d4ffff';
        ctx.lineWidth = 3.5;
        for (let b = 0; b < 6; b++) {
          const ang = (b / 6) * Math.PI * 2 + Math.floor(time * 24) * 0.25;
          const len = 110 + shockwave * 240;
          const midX = Math.cos(ang + 0.14) * len * 0.55;
          const midY = Math.sin(ang + 0.14) * len * 0.55;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * 32, Math.sin(ang) * 32);
          ctx.lineTo(midX, midY);
          ctx.lineTo(Math.cos(ang) * len, Math.sin(ang) * len);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Phase 2 permanent bioluminescent abyssal aura + subtle crackling arcs behind Poseidon
    if (isP2 && !boss.defeated) {
      const auraPulse = 0.5 + 0.5 * Math.sin(time * 8.5);
      const auraGrad = ctx.createRadialGradient(0, -10, 30, 0, 12, 200 + auraPulse * 24);
      auraGrad.addColorStop(0, `rgba(92, 250, 255, ${0.38 + auraPulse * 0.18})`);
      auraGrad.addColorStop(0.55, `rgba(38, 175, 225, ${0.18 + auraPulse * 0.1})`);
      auraGrad.addColorStop(1, 'rgba(10, 40, 80, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(0, 12, 215, 0, Math.PI * 2);
      ctx.fill();
    }

    // Underwater disintegration fade on death
    if (disintegrate > 0.01) {
      ctx.globalAlpha = Math.max(0.06, 1 - disintegrate);
      ctx.translate(0, -disintegrate * 28);
    }

    // Resolve active pose sprite + per-pose VFX anchors (uniform 1024x900 aligned sprites!)
    const drawW = 376;
    const drawH = Math.round(drawW * (sprite.naturalHeight / Math.max(1, sprite.naturalWidth)));
    const dx = -196;
    const dy = -162;

    let activeSprite: HTMLImageElement = sprite;
    let activeFlash: HTMLCanvasElement | null = this.poseidonBodyFlashCanvas;
    let tipX = -143;
    let tipY = -133;
    let eyeCx = 8;
    let eyeCy = -93;
    let palmX = -148;
    let palmY = -19;

    if (poseKey === 'empty' && this.poseidonEmptySprite) {
      activeSprite = this.poseidonEmptySprite;
      activeFlash = this.poseidonEmptyFlashCanvas;
      eyeCx = 37;
      eyeCy = -76;
      palmX = -73;
      palmY = -46;
    } else if (poseKey === 'cast' && this.poseidonCastSprite) {
      activeSprite = this.poseidonCastSprite;
      activeFlash = this.poseidonCastFlashCanvas;
      tipX = -132;
      tipY = -120;
      eyeCx = -15;
      eyeCy = -82;
      palmX = -148;
      palmY = -19;
    } else if (poseKey === 'slam' && this.poseidonSlamSprite) {
      activeSprite = this.poseidonSlamSprite;
      activeFlash = this.poseidonSlamFlashCanvas;
      tipX = -143;
      tipY = 126;
      eyeCx = -30;
      eyeCy = -49;
      palmX = -96;
      palmY = 34;
    }

    ctx.save();
    ctx.translate(offX, offY);
    ctx.rotate(rot);
    ctx.scale(sx, sy);

    // Trident prong energy aura aligned to whichever pose's 3-pronged gold trident tip is active!
    if (hasTrident && tridentGlow > 0.1) {
      const isGoldCyan = animState === 'TRIDENT_THROW' || animState === 'FISH_COMMAND';
      const tGrad = ctx.createRadialGradient(
        tipX,
        tipY,
        4,
        tipX,
        tipY,
        (isGoldCyan ? 66 : 52) * (0.65 + 0.45 * tridentGlow)
      );
      tGrad.addColorStop(
        0,
        isGoldCyan
          ? `rgba(255, 242, 136, ${0.86 * tridentGlow})`
          : `rgba(176, 254, 255, ${0.8 * tridentGlow})`
      );
      tGrad.addColorStop(0.5, `rgba(54, 230, 255, ${0.46 * tridentGlow})`);
      tGrad.addColorStop(1, 'rgba(20, 160, 220, 0)');
      ctx.fillStyle = tGrad;
      ctx.beginPath();
      ctx.arc(tipX, tipY, isGoldCyan ? 68 : 54, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw Poseidon with LIVE swimming fish-tail wave slicing on the lower 42% (keeps torso crisp, makes fish tail swim!)
    const drawPoseWithTailWave = (img: HTMLImageElement | HTMLCanvasElement) => {
      const natW = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
      const natH = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
      if (natW <= 0 || natH <= 0) return;
      const splitRatio = 0.56;
      const topSrcH = Math.round(natH * splitRatio);
      const topDstH = Math.round(drawH * splitRatio);

      // Upper body (crown, face, torso, arms, trident) drawn razor-sharp
      ctx.drawImage(img, 0, 0, natW, topSrcH, dx, dy, drawW, topDstH);

      // Lower emerald fish tail drawn in 8 smooth undulating horizontal wave slices
      const slices = 8;
      const botSrcH = natH - topSrcH;
      const botDstH = drawH - topDstH;
      for (let k = 0; k < slices; k++) {
        const sy0 = topSrcH + Math.floor((botSrcH * k) / slices);
        const sy1 = topSrcH + Math.floor((botSrcH * (k + 1)) / slices);
        const dy0 = dy + topDstH + (botDstH * k) / slices;
        const dh = (botDstH * (k + 1)) / slices - (botDstH * k) / slices;
        const frac = (k + 0.5) / slices;
        const waveX = Math.sin(coilPhase * 1.55 - frac * 2.4) * tailWaveAmp * frac * frac;
        ctx.drawImage(img, 0, sy0, natW, Math.max(1, sy1 - sy0), dx + waveX, dy0, drawW, dh + 0.8);
      }
    };

    drawPoseWithTailWave(activeSprite);

    // Soft translucent 27% white hit-flash (keeps face & animations crystal clear under auto-fire!)
    if (effectiveFlash && activeFlash) {
      ctx.save();
      ctx.globalAlpha = 0.27;
      drawPoseWithTailWave(activeFlash);
      ctx.restore();
    }

    // Glowing crown jewel flare tracking active pose head
    if (crownFlash > 0.25 || isP2) {
      const cg = ctx.createRadialGradient(eyeCx, eyeCy - 24, 2, eyeCx, eyeCy - 24, 24);
      cg.addColorStop(0, `rgba(155, 255, 255, ${0.85 * Math.max(crownFlash, isP2 ? 0.85 : 0)})`);
      cg.addColorStop(1, 'rgba(40, 220, 255, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(eyeCx, eyeCy - 24, 24, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bioluminescent cyan eye flares aligned dynamically to the active pose's eyes!
    if (isP2 && eyeGlow > 0.55) {
      const eyePulse = 0.78 + 0.22 * Math.sin(time * 9);
      const eyes: readonly [number, number][] = [
        [eyeCx - 7, eyeCy],
        [eyeCx + 7, eyeCy - 1],
      ];
      ctx.save();
      for (const [ex, ey] of eyes) {
        const eg = ctx.createRadialGradient(ex, ey, 0.5, ex, ey, 11 * eyeGlow);
        eg.addColorStop(0, `rgba(180, 255, 255, ${0.9 * eyePulse})`);
        eg.addColorStop(0.45, `rgba(60, 240, 255, ${0.6 * eyePulse})`);
        eg.addColorStop(1, 'rgba(30, 190, 255, 0)');
        ctx.fillStyle = eg;
        ctx.beginPath();
        ctx.arc(ex, ey, 11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Bold comic impact lines radiating from the downward trident prongs on EARTHSHAKER_SLAM action!
    if (slamImpactAlpha > 0.05) {
      ctx.save();
      ctx.globalAlpha = slamImpactAlpha;
      ctx.strokeStyle = '#e8fdff';
      ctx.lineWidth = 3.8;
      for (let r = 0; r < 8; r++) {
        const a = (r / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(tipX + Math.cos(a) * 20, tipY + Math.sin(a) * 20);
        ctx.lineTo(tipX + Math.cos(a) * 62, tipY + Math.sin(a) * 62);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Magnetic recall ring around his outstretched empty hand while the 3 tridents are in flight!
    if (recallRingAlpha > 0.05) {
      ctx.save();
      ctx.translate(palmX, palmY);
      ctx.globalAlpha = recallRingAlpha * (0.7 + 0.3 * Math.sin(time * 16));
      ctx.strokeStyle = '#8cf8ff';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.rotate(time * 5);
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Swirling glowing cyan hydro-orb in his open outstretched casting palm during HYDRO_BUBBLES / Phase 2 Roar!
    if (palmRingAlpha > 0.05 || (animState === 'PHASE_2_TRANSITION' && sub === 'roar')) {
      const orbAlpha = Math.max(palmRingAlpha, animState === 'PHASE_2_TRANSITION' && sub === 'roar' ? 0.95 : 0);
      ctx.save();
      ctx.translate(palmX, palmY);
      ctx.globalAlpha = orbAlpha;
      const pGlow = ctx.createRadialGradient(0, 0, 3, 0, 0, 36);
      pGlow.addColorStop(0, 'rgba(215, 255, 255, 0.95)');
      pGlow.addColorStop(0.5, 'rgba(68, 232, 255, 0.62)');
      pGlow.addColorStop(1, 'rgba(20, 160, 220, 0)');
      ctx.fillStyle = pGlow;
      ctx.beginPath();
      ctx.arc(0, 0, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(time * 7);
      ctx.strokeStyle = '#9cf8ff';
      ctx.lineWidth = 3.2;
      for (let arc = 0; arc < 3; arc++) {
        ctx.beginPath();
        ctx.arc(0, 0, 15 + arc * 4 + Math.sin(time * 16) * 2, arc * 2.1, arc * 2.1 + 1.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Crisp metallic golden spark burst when the returning tridents snap back into his hand!
    if (catchSpark > 0.01 && catchSpark < 1) {
      ctx.save();
      ctx.translate(-68, -42);
      ctx.globalAlpha = 1 - catchSpark;
      ctx.strokeStyle = '#fff399';
      ctx.lineWidth = 3.2;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + catchSpark * 0.6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (8 + catchSpark * 10), Math.sin(a) * (8 + catchSpark * 10));
        ctx.lineTo(Math.cos(a) * (22 + catchSpark * 28), Math.sin(a) * (22 + catchSpark * 28));
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore(); // sprite transform

    // Bold fading cyan-gold diagonal motion crescent arc on FISH_COMMAND action!
    if (fishArcAlpha > 0.03) {
      const topDown = poseidon?.fishSlashDir === 'tr_to_bl';
      ctx.save();
      ctx.globalAlpha = fishArcAlpha * 0.9;
      ctx.strokeStyle = '#ffe875';
      ctx.lineWidth = 10 * fishArcAlpha + 3;
      ctx.beginPath();
      ctx.arc(-44, -6, 122, topDown ? Math.PI * 0.72 : Math.PI * 0.85, topDown ? Math.PI * 1.28 : Math.PI * 1.38);
      ctx.stroke();
      ctx.strokeStyle = '#6cf7ff';
      ctx.lineWidth = 5 * fishArcAlpha + 2;
      ctx.beginPath();
      ctx.arc(-44, -6, 112, topDown ? Math.PI * 0.72 : Math.PI * 0.85, topDown ? Math.PI * 1.28 : Math.PI * 1.38);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  /** Triple-line gold-cyan trajectory warning showing exact 3-way split during TRIDENT_THROW windup. */
  private drawPoseidonThrowTelegraph(
    ctx: CanvasRenderingContext2D,
    boss: BossState,
    poseidon: PoseidonRenderState,
    time: number
  ): void {
    if (poseidon.throwTargetLineAlpha <= 0.02) return;
    const y = poseidon.throwTargetY;
    const alpha = poseidon.throwTargetLineAlpha;
    const pulse = 0.65 + 0.35 * Math.sin(time * 26);
    const isP2 = poseidon.state === 'PHASE_2';
    const startX = boss.x - 62;
    const splitX = Math.max(120, boss.x - 110 - (isP2 ? 615 : 518) * 0.14);
    const minY = 54;
    const maxY = VIRTUAL_HEIGHT - GROUND_HEIGHT - 38;
    const angles = [0, -0.56, 0.56];

    ctx.save();
    ctx.globalAlpha = alpha * pulse;

    // 1. Short trunk corridor from Poseidon's hand to the 3-way split node
    ctx.fillStyle = 'rgba(122, 240, 255, 0.16)';
    ctx.fillRect(splitX, y - 12, Math.max(0, startX - splitX), 24);
    ctx.strokeStyle = '#ffe875';
    ctx.lineWidth = 3.2;
    ctx.setLineDash([14, 9]);
    ctx.lineDashOffset = time * 180;
    ctx.beginPath();
    ctx.moveTo(startX, y);
    ctx.lineTo(splitX, y);
    ctx.stroke();

    // 2. Three diverging trajectory lanes (straight center + upper -32° + lower +32°)
    for (let i = 0; i < angles.length; i++) {
      const ang = angles[i];
      const dx = -Math.cos(ang);
      const dy = Math.sin(ang);
      let tMax = (12 - splitX) / dx; // distance to left edge x = 12
      if (dy < -0.001) tMax = Math.min(tMax, (minY - y) / dy);
      if (dy > 0.001) tMax = Math.min(tMax, (maxY - y) / dy);
      tMax = Math.max(40, tMax);
      const endX = splitX + dx * tMax;
      const endY = y + dy * tMax;

      // Soft translucent cyan warning ribbon along each trajectory
      ctx.save();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(122, 240, 255, 0.16)';
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(splitX, y);
      ctx.lineTo(endX, endY);
      ctx.stroke();
      ctx.restore();

      // Crisp dashed gold trajectory line
      ctx.strokeStyle = i === 0 ? '#ffe875' : '#9cf8ff';
      ctx.lineWidth = i === 0 ? 3.2 : 2.6;
      ctx.setLineDash([16, 10]);
      ctx.lineDashOffset = time * 190;
      ctx.beginPath();
      ctx.moveTo(splitX, y);
      ctx.lineTo(endX, endY);
      ctx.stroke();
    }

    // 3. Glowing split-point diamond marker so the 3-way fork reads instantly
    ctx.setLineDash([]);
    ctx.fillStyle = '#fff399';
    ctx.strokeStyle = '#081a28';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(splitX, y - 9);
    ctx.lineTo(splitX + 9, y);
    ctx.lineTo(splitX, y + 9);
    ctx.lineTo(splitX - 9, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  /** Flying 3-way photo-extracted silver Atlantean Tridents streaking out & magnetically recalling! */
  private drawPoseidonThrownTrident(
    ctx: CanvasRenderingContext2D,
    poseidon: PoseidonRenderState,
    _ink: string,
    time: number
  ): void {
    const sprite = this.poseidonTridentSprite;
    if (!sprite) return;

    const drawW = 152;
    const drawH = Math.round(drawW * (sprite.naturalHeight / Math.max(1, sprite.naturalWidth)));

    for (let i = 0; i < poseidon.thrownTridents.length; i++) {
      const tr = poseidon.thrownTridents[i];
      if (!tr.active) continue;

      ctx.save();
      ctx.translate(tr.x, tr.y);
      const angle = Math.atan2(tr.vy, tr.vx) + Math.PI;
      ctx.rotate(angle);

      // Swirling cyan hydro-wake streak
      const wakeGrad = ctx.createLinearGradient(-80, 0, 88, 0);
      wakeGrad.addColorStop(0, 'rgba(175, 254, 255, 0.8)');
      wakeGrad.addColorStop(0.5, 'rgba(64, 232, 255, 0.36)');
      wakeGrad.addColorStop(1, 'rgba(30, 180, 220, 0)');
      ctx.fillStyle = wakeGrad;
      ctx.beginPath();
      ctx.ellipse(8, 0, 82, 18 + Math.sin(time * 32 + i * 2.1) * 3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.drawImage(sprite, -drawW * 0.52, -drawH * 0.5, drawW, drawH);
      ctx.restore();
    }
  }

  /** EARTHSHAKER SLAM: Falling emerald-veined Atlantean stone ruins with clear below-HUD warnings! */
  private drawPoseidonFallingRuins(
    ctx: CanvasRenderingContext2D,
    poseidon: PoseidonRenderState,
    ink: string,
    time: number
  ): void {
    for (let i = 0; i < poseidon.fallingRuins.length; i++) {
      const r = poseidon.fallingRuins[i];
      if (!r.active) continue;

      ctx.save();
      if (r.warningTimer > 0) {
        const pulse = 0.62 + 0.38 * Math.sin(time * 28 + i);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = 'rgba(255, 224, 102, 0.22)';
        ctx.fillRect(r.x - r.width * 0.5, 48, r.width, VIRTUAL_HEIGHT - GROUND_HEIGHT - 48);
        // Bold warning triangle clearly visible below the top HUD bar (y = 66..88)
        ctx.fillStyle = '#ffe05c';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(r.x - 16, 66);
        ctx.lineTo(r.x + 16, 66);
        ctx.lineTo(r.x, 88);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        const flash = r.hitFlashTimer > 0;
        ctx.translate(r.x, r.y);
        ctx.rotate(r.rotation);
        ctx.fillStyle = flash ? '#ffffff' : '#3a7a63';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3;
        // Craggy emerald-veined Atlantean marble fragment
        ctx.beginPath();
        ctx.moveTo(-r.width * 0.48, -r.height * 0.45);
        ctx.lineTo(r.width * 0.44, -r.height * 0.5);
        ctx.lineTo(r.width * 0.5, r.height * 0.36);
        ctx.lineTo(r.width * 0.14, r.height * 0.5);
        ctx.lineTo(-r.width * 0.46, r.height * 0.4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (!flash) {
          ctx.strokeStyle = '#cfe2be';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(-r.width * 0.32, -r.height * 0.25);
          ctx.lineTo(r.width * 0.12, 0);
          ctx.lineTo(r.width * 0.32, r.height * 0.28);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  /** RIPTIDE JET DEBRIS: Spinning broken Greek hoplite shields & cracked terracotta amphoras! */
  private drawPoseidonRiptideDebris(
    ctx: CanvasRenderingContext2D,
    poseidon: PoseidonRenderState,
    ink: string,
    _time: number
  ): void {
    for (let i = 0; i < poseidon.riptideDebris.length; i++) {
      const d = poseidon.riptideDebris[i];
      if (!d.active) continue;
      const flash = d.hitFlashTimer > 0;

      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rotation);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.8;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (d.kind === 'shield') {
        // Broken bronze-and-crimson Greek Hoplite shield with jagged missing notch
        const r = d.radius;
        ctx.fillStyle = flash ? '#ffffff' : '#b83c2c';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0.35, Math.PI * 1.88);
        ctx.lineTo(r * 0.42, -r * 0.12);
        ctx.lineTo(r * 0.72, r * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        if (!flash) {
          // Antique bronze outer rim ring
          ctx.strokeStyle = '#e0b44c';
          ctx.lineWidth = 4.2;
          ctx.beginPath();
          ctx.arc(0, 0, r - 3.5, 0.42, Math.PI * 1.82);
          ctx.stroke();

          // Carved golden Greek lambda (Λ) war chevron in shield center
          ctx.strokeStyle = '#ffe082';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-r * 0.36, r * 0.32);
          ctx.lineTo(0, -r * 0.38);
          ctx.lineTo(r * 0.32, r * 0.32);
          ctx.stroke();

          // Battle crack line across bronze face
          ctx.strokeStyle = ink;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(r * 0.42, -r * 0.12);
          ctx.lineTo(-r * 0.12, r * 0.08);
          ctx.lineTo(-r * 0.38, -r * 0.18);
          ctx.stroke();
        }
      } else {
        // Broken terracotta Greek Amphora with black-figure meander band & curved handles
        const r = d.radius;
        // Curved handles
        ctx.strokeStyle = ink;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(-r * 0.65, -r * 0.38, r * 0.35, Math.PI * 0.5, Math.PI * 1.6);
        ctx.stroke();
        ctx.strokeStyle = flash ? '#ffffff' : '#c45b33';
        ctx.lineWidth = 2.6;
        ctx.stroke();

        // Terracotta amphora body (chipped top rim + tapered pointed foot)
        ctx.fillStyle = flash ? '#ffffff' : '#d66d3e';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, -r * 0.92);
        ctx.lineTo(r * 0.14, -r * 0.95);
        ctx.lineTo(r * 0.34, -r * 0.68); // Jagged chipped mouth!
        ctx.lineTo(r * 0.22, -r * 0.48);
        ctx.quadraticCurveTo(r * 0.88, -r * 0.12, r * 0.52, r * 0.56);
        ctx.lineTo(r * 0.16, r * 0.96);
        ctx.lineTo(-r * 0.16, r * 0.96);
        ctx.lineTo(-r * 0.52, r * 0.56);
        ctx.quadraticCurveTo(-r * 0.88, -r * 0.12, -r * 0.28, -r * 0.52);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        if (!flash) {
          // Black-figure Greek decorative band across the belly
          ctx.fillStyle = '#241a16';
          ctx.fillRect(-r * 0.58, -r * 0.08, r * 1.16, r * 0.28);
          ctx.strokeStyle = '#f2b872';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-r * 0.48, r * 0.06);
          ctx.lineTo(r * 0.48, r * 0.06);
          ctx.stroke();

          // Highlight sheen on left belly
          ctx.fillStyle = 'rgba(255, 224, 185, 0.45)';
          ctx.beginPath();
          ctx.ellipse(-r * 0.24, -r * 0.24, r * 0.14, r * 0.3, -0.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  /**
   * POSEIDON ATTACK A: THE WHIRLPOOL VORTEX — Spinning glowing green-and-yellow spiral
   * bubble-fire vortex with suction undertow ring & shootable HP indicator!
   */
  private drawPoseidonWhirlpools(
    ctx: CanvasRenderingContext2D,
    poseidon: PoseidonRenderState,
    ink: string,
    time: number
  ): void {
    for (let i = 0; i < poseidon.whirlpools.length; i++) {
      const w = poseidon.whirlpools[i];
      if (!w.active) continue;

      const hpRatio = Math.max(0, w.hp / Math.max(1, w.maxHp));
      const flash = w.hitFlashTimer > 0;

      ctx.save();
      ctx.translate(w.x, w.y);

      // Faint outer suction/undertow pull field ring so player reads the draw-in radius
      ctx.save();
      ctx.rotate(-w.spinAngle * 0.22);
      ctx.strokeStyle = 'rgba(130, 255, 130, 0.16)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, w.pullRadius * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Luminous green-yellow radial aura
      const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, w.radius * 1.75);
      aura.addColorStop(0, flash ? 'rgba(255, 255, 220, 0.92)' : 'rgba(235, 255, 110, 0.85)');
      aura.addColorStop(0.5, 'rgba(68, 240, 122, 0.52)');
      aura.addColorStop(1, 'rgba(20, 180, 120, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, w.radius * 1.75, 0, Math.PI * 2);
      ctx.fill();

      // Swirling 5-arm green-and-yellow cartoon spiral tendrils (matching concept art!)
      ctx.save();
      ctx.rotate(w.spinAngle);
      for (let arm = 0; arm < 5; arm++) {
        const a0 = (arm / 5) * Math.PI * 2;
        ctx.save();
        ctx.rotate(a0);
        ctx.strokeStyle = ink;
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.quadraticCurveTo(w.radius * 0.55, -w.radius * 0.62, w.radius * 1.05, -w.radius * 0.12);
        ctx.stroke();

        ctx.strokeStyle = flash ? '#ffffff' : arm % 2 === 0 ? '#6eff78' : '#eaff54';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.quadraticCurveTo(w.radius * 0.55, -w.radius * 0.62, w.radius * 1.05, -w.radius * 0.12);
        ctx.stroke();
        ctx.restore();
      }

      // Bright spinning inner vortex core
      ctx.fillStyle = flash ? '#ffffff' : '#f4ff8c';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, w.radius * 0.34 + Math.sin(time * 12) * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Shootable HP progress ring (appears as soon as the player damages the vortex!)
      if (hpRatio < 0.99) {
        ctx.strokeStyle = 'rgba(8, 14, 20, 0.72)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 0, w.radius + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = hpRatio < 0.35 ? '#ffe85c' : '#7dff70';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, w.radius + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpRatio);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  /**
   * POSEIDON ATTACK C: GEYSER ERUPTION — Vertical warning bubble pillar -> massive 1.5s
   * high-pressure underwater geyser column blasting from seafloor to top of canvas!
   */
  private drawPoseidonGeysers(
    ctx: CanvasRenderingContext2D,
    poseidon: PoseidonRenderState,
    ink: string,
    time: number
  ): void {
    const floorY = VIRTUAL_HEIGHT - GROUND_HEIGHT + 8;

    for (let i = 0; i < poseidon.geysers.length; i++) {
      const g = poseidon.geysers[i];
      if (!g.active) continue;

      ctx.save();
      if (g.phase === 'warning') {
        const p = 1 - Math.max(0, g.timer / Math.max(0.01, g.maxTimer));
        const pulse = 0.5 + 0.5 * Math.sin(time * 24);
        const halfW = g.width * 0.5;

        // Translucent vertical warning column from seafloor to top
        const warnGrad = ctx.createLinearGradient(0, floorY, 0, 0);
        warnGrad.addColorStop(0, `rgba(122, 229, 255, ${0.28 + p * 0.25})`);
        warnGrad.addColorStop(0.5, `rgba(122, 229, 255, ${0.14 + pulse * 0.1})`);
        warnGrad.addColorStop(1, 'rgba(122, 229, 255, 0.04)');
        ctx.fillStyle = warnGrad;
        ctx.fillRect(g.x - halfW, 0, g.width, floorY);

        // Dashed vertical warning boundaries
        ctx.strokeStyle = `rgba(255, 236, 120, ${0.55 + pulse * 0.4})`;
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 10]);
        ctx.lineDashOffset = time * 110;
        ctx.beginPath();
        ctx.moveTo(g.x - halfW, floorY);
        ctx.lineTo(g.x - halfW, 0);
        ctx.moveTo(g.x + halfW, floorY);
        ctx.lineTo(g.x + halfW, 0);
        ctx.stroke();
        ctx.setLineDash([]);

        // Glowing seabed pressure ring + warning badge
        ctx.fillStyle = `rgba(122, 245, 255, ${0.45 + p * 0.45})`;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(g.x, floorY - 4, halfW * (0.85 + p * 0.25), 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = 'bold 24px Bangers, Fredoka, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 5;
        ctx.strokeStyle = ink;
        ctx.strokeText('! GEYSER !', g.x, floorY - 38 - pulse * 5);
        ctx.fillStyle = '#ffe96b';
        ctx.fillText('! GEYSER !', g.x, floorY - 38 - pulse * 5);
      } else {
        // Active 1.5s massive underwater geyser eruption blasting to the top of the canvas!
        const fadeOut = Math.min(1, g.timer / 0.22);
        const halfW = g.width * 0.5 * (0.94 + 0.08 * Math.sin(time * 42)) * fadeOut;

        // Outer boiling cyan-teal pressure column
        const colGrad = ctx.createLinearGradient(g.x - halfW, 0, g.x + halfW, 0);
        colGrad.addColorStop(0, 'rgba(28, 170, 212, 0.86)');
        colGrad.addColorStop(0.28, 'rgba(92, 236, 255, 0.94)');
        colGrad.addColorStop(0.5, 'rgba(235, 254, 255, 0.98)');
        colGrad.addColorStop(0.72, 'rgba(92, 236, 255, 0.94)');
        colGrad.addColorStop(1, 'rgba(28, 170, 212, 0.86)');

        ctx.fillStyle = colGrad;
        ctx.fillRect(g.x - halfW, -16, halfW * 2, floorY + 24);

        // Bold cartoon wavy edges shooting upward
        ctx.strokeStyle = ink;
        ctx.lineWidth = 4;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          for (let y = floorY; y >= -16; y -= 22) {
            const wave = Math.sin(y * 0.08 + time * 32 + side) * 6;
            const px = g.x + side * (halfW + wave);
            if (y === floorY) ctx.moveTo(px, y);
            else ctx.lineTo(px, y);
          }
          ctx.stroke();
        }

        // High-speed vertical foam streaks inside the geyser jet
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 3.5;
        for (let s = 0; s < 5; s++) {
          const sx = g.x + (s - 2) * (halfW * 0.36);
          const offset = (time * 680 + s * 117) % (floorY + 80);
          const sy = floorY - offset;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx, sy + 52);
          ctx.stroke();
        }

        // Foaming seabed eruption collar
        ctx.fillStyle = '#d9fcff';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3.2;
        for (let c = -2; c <= 2; c++) {
          const r = 13 + (c === 0 ? 6 : 0) + Math.sin(time * 28 + c) * 2.5;
          ctx.beginPath();
          ctx.arc(g.x + c * (halfW * 0.42), floorY - 6, r * fadeOut, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  /**
   * POSEIDON RIPTIDE JET: Fast horizontal water current lane (top, middle, or bottom)
   * with clear warning telegraph -> roaring leftward stream pushing the player backward!
   */
  private drawPoseidonTorrents(
    ctx: CanvasRenderingContext2D,
    poseidon: PoseidonRenderState,
    time: number
  ): void {
    for (let i = 0; i < poseidon.torrents.length; i++) {
      const t = poseidon.torrents[i];
      if (!t.active) continue;

      const isWarning = t.phase === 'warning';
      const pulse = 0.5 + 0.5 * Math.sin(time * (isWarning ? 24 : 12));

      ctx.save();
      const grad = ctx.createLinearGradient(0, t.y, 0, t.y + t.height);
      if (isWarning) {
        grad.addColorStop(0, 'rgba(122, 229, 255, 0)');
        grad.addColorStop(0.18, `rgba(122, 229, 255, ${0.14 + pulse * 0.1})`);
        grad.addColorStop(0.5, `rgba(255, 232, 117, ${0.16 + pulse * 0.12})`);
        grad.addColorStop(0.82, `rgba(122, 229, 255, ${0.14 + pulse * 0.1})`);
        grad.addColorStop(1, 'rgba(122, 229, 255, 0)');
      } else {
        grad.addColorStop(0, 'rgba(54, 218, 245, 0)');
        grad.addColorStop(0.15, 'rgba(54, 218, 245, 0.28)');
        grad.addColorStop(0.5, 'rgba(155, 250, 255, 0.4)');
        grad.addColorStop(0.85, 'rgba(54, 218, 245, 0.28)');
        grad.addColorStop(1, 'rgba(54, 218, 245, 0)');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(t.x, t.y, t.width, t.height);

      // Dashed upper & lower lane current borders
      ctx.strokeStyle = isWarning ? 'rgba(255, 236, 128, 0.78)' : 'rgba(205, 252, 255, 0.75)';
      ctx.lineWidth = isWarning ? 2.4 : 3.2;
      ctx.setLineDash([18, 12]);
      ctx.lineDashOffset = time * (isWarning ? 220 : 520);
      ctx.beginPath();
      ctx.moveTo(t.x, t.y + 4);
      ctx.lineTo(t.x + t.width, t.y + 4);
      ctx.moveTo(t.x, t.y + t.height - 4);
      ctx.lineTo(t.x + t.width, t.y + t.height - 4);
      ctx.stroke();
      ctx.setLineDash([]);

      // Fast-streaming horizontal current ribbons & leftward chevrons (`<<<`)
      ctx.lineCap = 'round';
      const streamSpeed = isWarning ? 260 : 620;
      const ribbonCount = isWarning ? 4 : 7;
      ctx.strokeStyle = isWarning ? 'rgba(255, 245, 168, 0.65)' : 'rgba(225, 254, 255, 0.78)';
      ctx.lineWidth = isWarning ? 2.4 : 3.4;
      for (let r = 0; r < ribbonCount; r++) {
        const ry = t.y + 18 + (r + 0.5) * ((t.height - 36) / ribbonCount);
        const shift = (time * streamSpeed + r * 147) % (t.width + 140);
        const rx = t.x + t.width + 70 - shift;
        const len = isWarning ? 52 : 98;
        ctx.beginPath();
        ctx.moveTo(rx, ry + Math.sin(time * 10 + r) * 4);
        ctx.lineTo(rx - len, ry - Math.sin(time * 10 + r) * 4);
        ctx.stroke();
      }

      // Crisp leftward chevrons (`<`) across the lane so backward push direction is unmistakable
      ctx.strokeStyle = isWarning ? 'rgba(255, 236, 128, 0.85)' : 'rgba(240, 255, 255, 0.72)';
      ctx.lineWidth = 3.2;
      const midY = t.y + t.height * 0.5;
      for (let c = 0; c < 6; c++) {
        const cx = t.x + t.width - ((time * (isWarning ? 220 : 480) + c * 165) % t.width);
        ctx.beginPath();
        ctx.moveTo(cx + 12, midY - 14);
        ctx.lineTo(cx - 4, midY);
        ctx.lineTo(cx + 12, midY + 14);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /**
   * POSEIDON OBELISKS: SUNKEN EMERALD-JADE VEINED MARBLE OBELISKS
   * Matches the underwater jade-green marble obelisk reference (deep emerald stone, pale cream-seafoam
   * marble veining, pointed pyramidion tips framing the middle gap, stepped plinth bases, moss & coral
   * anemone accents) using the exact same Raa/Kitsune gap + random destructible/solid block system.
   */
  private drawPoseidonMarblePillar(
    ctx: CanvasRenderingContext2D,
    pillar: PillarObstacle,
    cfg: BossConfig,
    time: number
  ): void {
    const ink = cfg.palette.ink;
    const x = pillar.x;
    const w = pillar.width;
    const frontW = Math.round(w * 0.76);
    const sideW = w - frontW;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (let i = 0; i < pillar.segments.length; i++) {
      const seg = pillar.segments[i];
      if (seg.destroyed) {
        if (seg.isGroundBase) {
          // Crumbled dark emerald marble rubble pile on the seabed
          ctx.save();
          ctx.fillStyle = '#244f42';
          ctx.strokeStyle = ink;
          ctx.lineWidth = 2.6;
          const baseY = seg.y + seg.height;
          ctx.beginPath();
          ctx.moveTo(x - 6, baseY);
          ctx.lineTo(x + 7, baseY - 15);
          ctx.lineTo(x + 24, baseY - 9);
          ctx.lineTo(x + 42, baseY - 19);
          ctx.lineTo(x + 58, baseY - 11);
          ctx.lineTo(x + w + 6, baseY);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = '#b9cfb0';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x + 12, baseY - 4);
          ctx.lineTo(x + 28, baseY - 10);
          ctx.moveTo(x + 40, baseY - 14);
          ctx.lineTo(x + 52, baseY - 5);
          ctx.stroke();
          ctx.restore();
        }
        continue;
      }

      const isDestructible = seg.destructible;
      const hpRatio = isDestructible ? Math.max(0, seg.hp / Math.max(1, seg.maxHp)) : 1;
      const damageStage = !isDestructible ? 0 : hpRatio < 0.38 ? 2 : hpRatio < 0.72 ? 1 : 0;
      const hitWhite = seg.hitFlash > 0;
      const jitterX = damageStage === 2 ? Math.sin(time * 55 + seg.rubbleSeed) * 1.4 : 0;
      const bx = x + jitterX;
      const by = seg.y;
      const bh = seg.height;
      const glyphGlow = isDestructible && !hitWhite ? 0.62 + 0.38 * Math.sin(time * 7.5 + i) : 0;

      // Emerald-jade veined marble palette (brighter weathered sea-jade for destructible vs deep abyssal jade for solid)
      const frontCol = hitWhite ? '#ffffff' : isDestructible ? '#4d967b' : '#214a3e';
      const sideCol = hitWhite ? '#e8f5ee' : isDestructible ? '#2c614f' : '#112922';
      const bevelCol = hitWhite ? '#ffffff' : isDestructible ? '#84cfa9' : '#3d7460';
      const veinMain = hitWhite ? '#ffffff' : isDestructible ? '#dff8dc' : '#b7ccb0';
      const veinSoft = hitWhite ? '#ffffff' : isDestructible ? 'rgba(148, 245, 224, 0.55)' : 'rgba(176, 206, 168, 0.42)';

      const isPyramidion = seg.blockKind === 'pyramidion_up' || seg.blockKind === 'pyramidion_down';
      const isBase = seg.blockKind === 'cat_base' || seg.blockKind === 'ceiling_base';

      if (isPyramidion) {
        // Pointed 3D emerald marble pyramidion cap framing the fly-through gap!
        const pointUp = seg.blockKind === 'pyramidion_up';
        const apexX = bx + frontW * 0.58;
        const apexY = pointUp ? by : by + bh;
        const baseY = pointUp ? by + bh : by;
        const neckY = pointUp ? by + bh * 0.44 : by + bh * 0.56;

        // Front faceted tapered obelisk tip
        ctx.fillStyle = frontCol;
        ctx.beginPath();
        ctx.moveTo(apexX, apexY);
        ctx.lineTo(bx + 4, neckY);
        ctx.lineTo(bx, baseY);
        ctx.lineTo(bx + frontW, baseY);
        ctx.lineTo(bx + frontW - 2, neckY);
        ctx.closePath();
        ctx.fill();

        // Dark 3D right facet
        ctx.fillStyle = sideCol;
        ctx.beginPath();
        ctx.moveTo(apexX, apexY);
        ctx.lineTo(bx + frontW - 2, neckY);
        ctx.lineTo(bx + frontW, baseY);
        ctx.lineTo(bx + w, baseY);
        ctx.lineTo(bx + w - 4, neckY);
        ctx.closePath();
        ctx.fill();

        if (!hitWhite) {
          // Sunlit underwater left highlight edge
          ctx.strokeStyle = bevelCol;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(apexX - 1, apexY + (pointUp ? 5 : -5));
          ctx.lineTo(bx + 7, neckY);
          ctx.lineTo(bx + 4, baseY + (pointUp ? -4 : 4));
          ctx.stroke();

          // Diagonal pale cream-jade marble veins across the pyramidion
          ctx.strokeStyle = veinMain;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(bx + 8, neckY + (pointUp ? 6 : -6));
          ctx.lineTo(bx + frontW * 0.55, (neckY + baseY) * 0.5);
          ctx.lineTo(bx + frontW - 4, baseY + (pointUp ? -8 : 8));
          ctx.stroke();

          ctx.strokeStyle = veinSoft;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(apexX - 6, (apexY + neckY) * 0.52);
          ctx.lineTo(bx + frontW - 8, neckY + (pointUp ? 2 : -2));
          ctx.stroke();
        }

        // Bold cartoon black outline + 3D ridge
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(apexX, apexY);
        ctx.lineTo(bx + 4, neckY);
        ctx.lineTo(bx, baseY);
        ctx.lineTo(bx + w, baseY);
        ctx.lineTo(bx + w - 4, neckY);
        ctx.closePath();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(apexX, apexY);
        ctx.lineTo(bx + frontW - 2, neckY);
        ctx.lineTo(bx + frontW, baseY);
        ctx.stroke();

        // Power-up icon or glowing cyan destructible gem inside pyramidion
        const pcx = bx + frontW * 0.52;
        const pcy = pointUp ? by + bh * 0.66 : by + bh * 0.34;
        if (isDestructible && seg.powerUp) {
          this.drawPowerUpBlockEmblem(ctx, pcx, pcy, seg.powerUp, ink, time, glyphGlow, Math.min(0.95, bh / 72));
        } else if (isDestructible && !hitWhite) {
          ctx.fillStyle = `rgba(116, 255, 232, ${0.45 + glyphGlow * 0.45})`;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(pcx, pcy - 9);
          ctx.lineTo(pcx + 7, pcy);
          ctx.lineTo(pcx, pcy + 9);
          ctx.lineTo(pcx - 7, pcy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else {
        // Main 3D emerald-jade obelisk block body
        ctx.fillStyle = frontCol;
        ctx.fillRect(bx, by, frontW, bh);
        ctx.fillStyle = sideCol;
        ctx.fillRect(bx + frontW, by, sideW, bh);

        // Left sunlit emerald bevel highlight
        ctx.fillStyle = bevelCol;
        ctx.fillRect(bx + 3, by + 3, 5, bh - 6);

        if (!hitWhite) {
          // Dramatic diagonal pale cream-seafoam marble veins matching reference photo
          const flip = Math.floor(seg.rubbleSeed) % 2 === 0;
          ctx.strokeStyle = veinMain;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          if (flip) {
            ctx.moveTo(bx + 4, by + bh * 0.22);
            ctx.lineTo(bx + frontW * 0.42, by + bh * 0.46);
            ctx.lineTo(bx + frontW * 0.72, by + bh * 0.62);
            ctx.lineTo(bx + w - 3, by + bh * 0.84);
          } else {
            ctx.moveTo(bx + frontW - 2, by + bh * 0.16);
            ctx.lineTo(bx + frontW * 0.56, by + bh * 0.44);
            ctx.lineTo(bx + frontW * 0.24, by + bh * 0.66);
            ctx.lineTo(bx + 4, by + bh * 0.86);
          }
          ctx.stroke();

          ctx.strokeStyle = veinSoft;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(bx + frontW * 0.28, by + bh * 0.14);
          ctx.lineTo(bx + frontW * 0.58, by + bh * 0.34);
          ctx.moveTo(bx + frontW * 0.18, by + bh * 0.78);
          ctx.lineTo(bx + frontW * 0.66, by + bh * 0.92);
          ctx.stroke();

          // Mossy dark-seaweed stone patch on corner
          ctx.fillStyle = isDestructible ? 'rgba(42, 118, 84, 0.45)' : 'rgba(18, 62, 44, 0.55)';
          ctx.beginPath();
          ctx.ellipse(bx + (flip ? frontW - 9 : 11), by + bh - 8, 9, 5, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Bold black comic outlines + 3D corner seam
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3.2;
        ctx.strokeRect(bx, by, w, bh);
        ctx.beginPath();
        ctx.moveTo(bx + frontW, by);
        ctx.lineTo(bx + frontW, by + bh);
        ctx.stroke();

        // Stepped classical emerald plinth molding on seafloor/ceiling base blocks (as in photo!)
        if (isBase) {
          const isBottom = seg.blockKind === 'cat_base';
          const stepY1 = isBottom ? by + bh - 14 : by;
          const stepY2 = isBottom ? by + bh - 24 : by + 14;
          ctx.fillStyle = hitWhite ? '#ffffff' : isDestructible ? '#3b7b63' : '#1b3f35';
          ctx.fillRect(bx - 5, stepY1, w + 10, 14);
          ctx.strokeRect(bx - 5, stepY1, w + 10, 14);
          ctx.fillStyle = hitWhite ? '#ffffff' : isDestructible ? '#5ca88c' : '#2a5a4b';
          ctx.fillRect(bx - 2, stepY2, w + 4, 10);
          ctx.strokeRect(bx - 2, stepY2, w + 4, 10);
        }

        // Tiny cartoon sea-anemone / coral accent on select blocks (matching reference obelisks!)
        if (!hitWhite && (i === 0 || isBase) && bh >= 48) {
          const coralX = bx + (i % 2 === 0 ? 5 : w - 5);
          const coralY = isBase && seg.blockKind === 'cat_base' ? by + 10 : by + bh * 0.32;
          ctx.fillStyle = i % 2 === 0 ? '#e88b52' : '#cf6f94';
          ctx.strokeStyle = ink;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(coralX, coralY, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Center Emblem: Power-Up Icon if holding power-up, else carved Atlantean trident/wave rune
        const cx = bx + frontW * 0.5;
        const cy = by + bh * 0.5 + (seg.blockKind === 'cat_base' ? -6 : seg.blockKind === 'ceiling_base' ? 6 : 0);
        const scale = Math.min(1, Math.min(frontW / 54, bh / 64));

        if (isDestructible && seg.powerUp) {
          this.drawPowerUpBlockEmblem(
            ctx,
            cx,
            cy,
            seg.powerUp,
            ink,
            time,
            glyphGlow,
            Math.max(0.7, scale * 1.04)
          );
        } else if (!hitWhite && bh >= 42) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(scale, scale);

          if (isDestructible) {
            ctx.fillStyle = `rgba(92, 255, 224, ${0.18 + glyphGlow * 0.22})`;
            ctx.beginPath();
            ctx.arc(0, 0, 16, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.strokeStyle = isDestructible ? '#9cfce8' : '#122b24';
          ctx.fillStyle = isDestructible ? '#6cf7dc' : '#3a6e5b';
          ctx.lineWidth = 2.2;

          if (i % 3 === 0) {
            // Carved Atlantean Trident sigil
            ctx.beginPath();
            ctx.moveTo(0, 12);
            ctx.lineTo(0, -12);
            ctx.moveTo(-9, -2);
            ctx.lineTo(-9, -9);
            ctx.moveTo(9, -2);
            ctx.lineTo(9, -9);
            ctx.moveTo(-9, -2);
            ctx.quadraticCurveTo(0, 4, 9, -2);
            ctx.stroke();
          } else if (i % 3 === 1) {
            // Carved Aegean spiral wave
            ctx.beginPath();
            ctx.moveTo(-12, 4);
            ctx.quadraticCurveTo(-5, -9, 2, -2);
            ctx.quadraticCurveTo(7, 4, 11, -4);
            ctx.stroke();
          } else {
            // Carved sunken temple key-meander
            ctx.beginPath();
            ctx.moveTo(-10, 9);
            ctx.lineTo(-10, -9);
            ctx.lineTo(10, -9);
            ctx.lineTo(10, 9);
            ctx.lineTo(-4, 9);
            ctx.lineTo(-4, -3);
            ctx.lineTo(4, -3);
            ctx.lineTo(4, 3);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // 3-Stage fracture & crack overlay when damaged
      if (damageStage > 0 && !hitWhite) {
        this.drawObeliskDamageOverlay(ctx, bx, by, w, bh, damageStage, ink, isDestructible);
      }
    }

    ctx.restore();
  }

  /**
   * POSEIDON ATTACK 3 LANE WARNING: Translucent diagonal water-current band (~110px wide,
   * rgba(122, 229, 255, 0.18)) with fast animated current streaks & arrows before/during the fish swarm!
   */
  private drawPoseidonFishLanes(
    ctx: CanvasRenderingContext2D,
    poseidon: PoseidonRenderState,
    time: number
  ): void {
    for (let i = 0; i < poseidon.fishLanes.length; i++) {
      const lane = poseidon.fishLanes[i];
      if (!lane.active) continue;

      const dx = lane.endX - lane.startX;
      const dy = lane.endY - lane.startY;
      const len = Math.max(1, Math.hypot(dx, dy));
      const angle = Math.atan2(dy, dx);
      const isWarning = lane.warningTimer > 0;
      const pulse = 0.5 + 0.5 * Math.sin(time * 22);
      const bandAlpha = isWarning ? 0.18 + pulse * 0.08 : 0.13;

      ctx.save();
      ctx.translate(lane.startX, lane.startY);
      ctx.rotate(angle);

      // Translucent diagonal water-current band (width = 110px)
      const grad = ctx.createLinearGradient(0, -lane.width * 0.5, 0, lane.width * 0.5);
      grad.addColorStop(0, 'rgba(122, 229, 255, 0)');
      grad.addColorStop(0.18, `rgba(122, 229, 255, ${bandAlpha})`);
      grad.addColorStop(0.5, `rgba(155, 244, 255, ${bandAlpha * 1.25})`);
      grad.addColorStop(0.82, `rgba(122, 229, 255, ${bandAlpha})`);
      grad.addColorStop(1, 'rgba(122, 229, 255, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, -lane.width * 0.5, len, lane.width);

      // Dashed cyan-gold warning rails during the 0.6s telegraph
      if (isWarning) {
        ctx.strokeStyle = `rgba(168, 248, 255, ${0.55 + pulse * 0.35})`;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([16, 12]);
        ctx.lineDashOffset = -time * 210;
        ctx.beginPath();
        ctx.moveTo(0, -lane.width * 0.45);
        ctx.lineTo(len, -lane.width * 0.45);
        ctx.moveTo(0, lane.width * 0.45);
        ctx.lineTo(len, lane.width * 0.45);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Fast-streaming directional current chevrons (`>>>`) along the lane path
      ctx.strokeStyle = isWarning ? 'rgba(255, 242, 150, 0.72)' : 'rgba(195, 250, 255, 0.45)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (let c = 0; c < 7; c++) {
        const cx = ((time * 420 + c * (len / 7)) % len);
        ctx.beginPath();
        ctx.moveTo(cx - 12, -14);
        ctx.lineTo(cx + 4, 0);
        ctx.lineTo(cx - 12, 14);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  /**
   * POSEIDON ATTACK 3 SWARM: Vibrant multi-colored stylized reef/abyssal fish
   * with random fishy palettes, sleek fins, fluttering tails, and crisp hit-flash!
   */
  private drawPoseidonFishSwarm(
    ctx: CanvasRenderingContext2D,
    poseidon: PoseidonRenderState,
    ink: string,
    time: number
  ): void {
    // 6 distinct vibrant fishy palettes: [body, dorsalFin, tailFin, belly, eye]
    const fishPalettes: readonly [string, string, string, string, string][] = [
      ['#ff7338', '#e04f1e', '#c93e14', '#ffe3c4', '#fff27a'], // Coral Clownfish
      ['#2ad4d8', '#1ca8b8', '#147f94', '#d6fbff', '#ffe85c'], // Reef Turquoise
      ['#ffd13b', '#e6a817', '#c7850c', '#fff7cc', '#7ef9ff'], // Sunburst Tang
      ['#f554a6', '#cc2f82', '#a81e68', '#ffd6eb', '#fff27a'], // Magenta Anthias
      ['#4fd96c', '#2eb353', '#1e8c40', '#d8ffe0', '#ffe85c'], // Emerald Wrasse
      ['#3b8eff', '#2466d6', '#184bb0', '#d4e8ff', '#ffe85c'], // Electric Blue Tang
    ];

    for (let i = 0; i < poseidon.fishSwarm.length; i++) {
      const f = poseidon.fishSwarm[i];
      if (!f.active) continue;

      const flash = f.hitFlashTimer > 0;
      const tailWag = Math.sin(time * 28 + f.wigglePhase) * 5;
      const [bodyCol, finCol, tailCol, bellyCol, eyeCol] = fishPalettes[(f.colorIndex ?? i) % fishPalettes.length];

      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.angle);
      ctx.scale(f.size, f.size);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';

      // Forked darting tail fin (trailing at -X since angle points along velocity +X)
      ctx.fillStyle = flash ? '#ffffff' : tailCol;
      ctx.beginPath();
      ctx.moveTo(-13, 0);
      ctx.lineTo(-26, -9 + tailWag);
      ctx.lineTo(-21, tailWag * 0.5);
      ctx.lineTo(-26, 9 + tailWag);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Sharp dorsal fin
      ctx.fillStyle = flash ? '#ffffff' : finCol;
      ctx.beginPath();
      ctx.moveTo(-4, -7);
      ctx.lineTo(-12, -14);
      ctx.lineTo(4, -7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Sleek stylized fish torso
      ctx.fillStyle = flash ? '#ffffff' : bodyCol;
      ctx.beginPath();
      ctx.moveTo(19, 0);
      ctx.quadraticCurveTo(8, -11, -15, -3);
      ctx.lineTo(-15, 3);
      ctx.quadraticCurveTo(8, 11, 19, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Pale belly highlight & gill slash
      if (!flash) {
        ctx.fillStyle = bellyCol;
        ctx.beginPath();
        ctx.moveTo(15, 1);
        ctx.quadraticCurveTo(4, 8, -12, 2);
        ctx.quadraticCurveTo(4, 3, 15, 1);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(5, -4);
        ctx.quadraticCurveTo(3, 0, 5, 4);
        ctx.stroke();
      }

      // Bright eye
      ctx.fillStyle = flash ? '#ffffff' : eyeCol;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(10, -2.5, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }
  }

  /**
   * FOREGROUND OVERHANG PARALLAX LAYER (scroll = 1.35x, ahead = 3):
   * Moves faster than the world in front of the action. Strictly uses pieces whose base is never seen
   * (draping down from the top edge y = -16..52) so combat readability & HUD stay spotless!
   */
  private drawForegroundOverhangParallax(
    ctx: CanvasRenderingContext2D,
    cfg: BossConfig,
    time: number,
    parallax: ParallaxRenderSnapshot
  ): void {
    const fgLayer = parallax.layers.get('foreground');
    if (!fgLayer) return;

    const chunks = fgLayer.getOrderedChunks();
    const ink = cfg.palette.ink;

    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (let i = 0; i < chunks.length; i++) {
      const ch = chunks[i];
      if (ch.variant < 0) continue;

      const sx = fgLayer.localToScreenX(ch.localX) + 55 + ch.hash * 140;
      if (sx < -160 || sx > VIRTUAL_WIDTH + 160) continue;
      const sway = Math.sin(time * 2.1 + ch.index * 1.7) * 5;

      if (cfg.slug === 'poseidon') {
        // Hanging dark underwater kelp fronds or rusted anchor chain links from top edge
        ctx.globalAlpha = 0.72;
        if (ch.variant === 0) {
          // Hanging rusted chain links
          ctx.fillStyle = '#1b2833';
          for (let c = 0; c < 3; c++) {
            ctx.beginPath();
            ctx.ellipse(sx + sway * (c * 0.25), -4 + c * 17, 5.5, 10, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        } else {
          // Swaying dark surface kelp fronds draping down from top edge
          ctx.fillStyle = '#102b36';
          for (let b = -1; b <= 1; b++) {
            const bx = sx + b * 14;
            const len = 34 + (b === 0 ? 18 : 6) + ch.hash * 10;
            ctx.beginPath();
            ctx.moveTo(bx - 5, -14);
            ctx.quadraticCurveTo(bx - 7 + sway * 0.5, len * 0.45, bx + sway, len);
            ctx.quadraticCurveTo(bx + 7 + sway * 0.5, len * 0.45, bx + 5, -14);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }
      } else if (cfg.slug === 'kitsune') {
        // Overhanging moonlit sakura twigs & paper shide from top edge
        ctx.globalAlpha = 0.76;
        ctx.fillStyle = '#0e1320';
        ctx.beginPath();
        ctx.moveTo(sx - 44, -12);
        ctx.quadraticCurveTo(sx - 6, 16, sx + 48 + sway * 0.4, 34);
        ctx.quadraticCurveTo(sx + 6, 6, sx - 26, -12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Delicate silhouette sakura blossoms hanging along the twig
        ctx.fillStyle = 'rgba(255, 174, 222, 0.72)';
        for (let f = 0; f < 3; f++) {
          ctx.beginPath();
          ctx.arc(sx - 8 + f * 22 + sway * 0.3, 12 + f * 9, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (cfg.slug === 'pharaoh_pillar') {
        // Weathered overhanging Egyptian temple sandstone lintel & broken column stub with royal silk pennant
        ctx.globalAlpha = 0.76;
        ctx.fillStyle = '#6c4223';
        ctx.beginPath();
        ctx.moveTo(sx - 40, -14);
        ctx.lineTo(sx + 40, -14);
        ctx.lineTo(sx + 32, 16);
        ctx.lineTo(sx - 32, 16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Carved golden trim band on overhang block
        ctx.fillStyle = '#c88b43';
        ctx.fillRect(sx - 28, 7, 56, 6);
        ctx.strokeRect(sx - 28, 7, 56, 6);

        if (ch.variant === 0) {
          // Tattered crimson-gold royal temple pennant fluttering in desert wind
          ctx.fillStyle = '#a83c20';
          ctx.beginPath();
          ctx.moveTo(sx - 8, 16);
          ctx.lineTo(sx + 8, 16);
          ctx.lineTo(sx + 10 + sway, 46);
          ctx.lineTo(sx + sway * 0.8, 36);
          ctx.lineTo(sx - 9 + sway, 48);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (ch.variant === 1) {
          // Hanging broken stone column cap (echoes the hanging columns in Ra's temple backdrop)
          ctx.fillStyle = '#8b5a2f';
          ctx.beginPath();
          ctx.moveTo(sx - 18, 14);
          ctx.lineTo(sx + 18, 14);
          ctx.lineTo(sx + 15, 34);
          ctx.lineTo(sx + 2, 29);
          ctx.lineTo(sx - 14, 37);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else {
        // Themed top-edge overhang canopy silhouette (rafters / stalactites / drapes)
        ctx.globalAlpha = 0.62;
        ctx.fillStyle = cfg.palette.nearLayer;
        ctx.beginPath();
        ctx.moveTo(sx - 42, -14);
        ctx.quadraticCurveTo(sx, 32 + ch.hash * 14, sx + 42, -14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  // ==================== THOR — GOD OF THUNDER RENDERING ====================

  private strokeJaggedLightning(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    segments: number,
    jitter: number,
    seed: number
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      const offset = Math.sin(seed * 12.9898 + i * 78.233) * jitter;
      ctx.lineTo(x1 + dx * t + nx * offset, y1 + dy * t + ny * offset);
    }
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  private drawThorCustomBackground(
    ctx: CanvasRenderingContext2D,
    time: number,
    scrollDistance: number,
    thor: ThorRenderState | null,
    boss: BossState
  ): void {
    const img = this.thorBgImage;
    if (!img) return;

    const pad = 16;
    const targetW = VIRTUAL_WIDTH + pad * 2;
    const targetH = VIRTUAL_HEIGHT + pad * 2;
    const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
    const viewAspect = targetW / targetH;

    let drawW = targetW;
    let drawH = targetH;
    if (imgAspect > viewAspect) {
      drawH = targetH;
      drawW = targetH * imgAspect;
    } else {
      drawW = targetW;
      drawH = targetW / imgAspect;
    }
    const dx = -pad - (drawW - targetW) * 0.5;
    const dy = -pad - (drawH - targetH) * 0.5;
    ctx.drawImage(img, dx, dy, drawW, drawH);

    const skyDarken = thor ? thor.skyDarken : 0;
    const bifrostGlow = thor ? thor.bifrostGlow : 0;
    const stormIntensity = thor ? thor.stormIntensity : 0;
    const flashAlpha = thor ? thor.lightningFlashAlpha : 0;

    // 1. Stormy indigo-violet tempest sky darkening & heavy rolling thunderclouds in Phase 2!
    if (skyDarken > 0.01) {
      ctx.save();
      const grad = ctx.createLinearGradient(0, 0, 0, VIRTUAL_HEIGHT);
      grad.addColorStop(0, `rgba(8, 15, 36, ${0.62 * skyDarken})`);
      grad.addColorStop(0.5, `rgba(16, 28, 58, ${0.38 * skyDarken})`);
      grad.addColorStop(1, `rgba(8, 16, 36, ${0.22 * skyDarken})`);
      ctx.fillStyle = grad;
      ctx.fillRect(-pad, -pad, targetW, targetH);

      // Thick, billowing layered comic-inked storm cloud banks rolling in across the Asgard sky!
      const cloudAlpha = Math.min(1, skyDarken * 1.15);
      const sheetLightning =
        Math.sin(time * 5.1) * Math.sin(time * 13.7) > 0.82 ? 0.35 * stormIntensity : 0;

      // Back dense thunderhead ceiling layer (slow ominous drift)
      const backSpan = 300;
      const backScroll = (time * 24 + scrollDistance * 0.06) % backSpan;
      ctx.globalAlpha = cloudAlpha * 0.86;
      for (let i = -1; i <= 5; i++) {
        const cx = i * backSpan - backScroll;
        const cy = 22 + Math.sin(i * 1.9 + time * 0.6) * 10 - (1 - skyDarken) * 70;

        // Internal storm-cloud glow when sheet lightning flickers inside
        if (sheetLightning > 0.05 && i % 2 === 0) {
          const lg = ctx.createRadialGradient(cx + 60, cy + 30, 8, cx + 60, cy + 30, 120);
          lg.addColorStop(0, `rgba(130, 240, 255, ${sheetLightning})`);
          lg.addColorStop(1, 'rgba(60, 140, 255, 0)');
          ctx.fillStyle = lg;
          ctx.beginPath();
          ctx.arc(cx + 60, cy + 30, 120, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = '#18243b';
        ctx.strokeStyle = '#0a101d';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(cx, cy + 16, 62, 0, Math.PI * 2);
        ctx.arc(cx + 58, cy + 28, 74, 0, Math.PI * 2);
        ctx.arc(cx + 128, cy + 18, 66, 0, Math.PI * 2);
        ctx.arc(cx + 195, cy + 30, 72, 0, Math.PI * 2);
        ctx.arc(cx + 255, cy + 16, 58, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Crisp moonlit slate-blue rim highlight on cloud undersides
        ctx.fillStyle = 'rgba(72, 108, 152, 0.34)';
        ctx.beginPath();
        ctx.ellipse(cx + 64, cy + 56, 66, 18, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + 195, cy + 58, 62, 16, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Mid-sky sweeping storm clouds rolling faster across the horizon!
      const midSpan = 360;
      const midScroll = (time * 48 + scrollDistance * 0.14) % midSpan;
      ctx.globalAlpha = cloudAlpha * 0.72;
      for (let i = -1; i <= 4; i++) {
        const cx = i * midSpan - midScroll;
        const cy = 112 + (i % 2) * 34 + Math.cos(i * 2.3 + time * 0.9) * 8 - (1 - skyDarken) * 90;
        ctx.fillStyle = '#243552';
        ctx.strokeStyle = '#0d1524';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(cx, cy, 42, 0, Math.PI * 2);
        ctx.arc(cx + 46, cy - 12, 52, 0, Math.PI * 2);
        ctx.arc(cx + 98, cy - 4, 46, 0, Math.PI * 2);
        ctx.arc(cx + 144, cy + 6, 36, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Soft glowing blue-silver top rim
        ctx.fillStyle = 'rgba(130, 195, 245, 0.2)';
        ctx.beginPath();
        ctx.ellipse(cx + 62, cy - 26, 48, 12, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    // 2. Living Bifrost Rainbow Bridge shimmer (subtle in P1, blazing prismatic surge in P2!)
    const bridgePulse = 0.22 + 0.14 * Math.sin(time * 2.8) + bifrostGlow * 0.55;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const prismColors = [
      'rgba(255, 84, 108, ',
      'rgba(255, 212, 74, ',
      'rgba(92, 245, 168, ',
      'rgba(88, 232, 255, ',
      'rgba(166, 118, 255, ',
    ];
    for (let i = 0; i < prismColors.length; i++) {
      ctx.strokeStyle = `${prismColors[i]}${(0.16 * bridgePulse).toFixed(3)})`;
      ctx.lineWidth = 7 + bifrostGlow * 6;
      ctx.beginPath();
      ctx.moveTo(310, 300 + i * 5);
      ctx.quadraticCurveTo(510, 224 + i * 5, 690, 256 + i * 5);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Occasional distant background lightning flicker over Asgard spires
    const ambientFlicker = Math.sin(time * 3.7) * Math.sin(time * 11.3);
    if (ambientFlicker > (stormIntensity > 0.4 ? 0.86 : 0.94)) {
      ctx.save();
      ctx.strokeStyle = 'rgba(190, 246, 255, 0.72)';
      ctx.lineWidth = 2.6;
      this.strokeJaggedLightning(ctx, 238, 0, 248, 178, 7, 16, Math.floor(time * 12));
      ctx.restore();
    }

    // 4. Phase 2 Transition strikes are now rendered directly onto Mjölnir's raised hammer head in drawThorBoss!
    void boss;

    // 5. Drifting Nordic Snowflakes & Storm Squall
    const flakeCount = Math.round(18 + stormIntensity * 24);
    ctx.save();
    for (let i = 0; i < flakeCount; i++) {
      const speedX = (36 + (i % 5) * 16) * (1 + stormIntensity * 1.35);
      const speedY = (20 + (i % 4) * 9) * (1 + stormIntensity * 0.7);
      const fx =
        VIRTUAL_WIDTH +
        24 -
        ((scrollDistance * 0.12 + time * speedX + i * 83) % (VIRTUAL_WIDTH + 60));
      const fy = (time * speedY + i * 57) % (VIRTUAL_HEIGHT - GROUND_HEIGHT + 16);
      const r = 1.6 + (i % 3) * 1.1;
      ctx.fillStyle = i % 4 === 0 ? 'rgba(180, 238, 255, 0.8)' : 'rgba(240, 250, 255, 0.72)';
      ctx.beginPath();
      ctx.arc(fx, fy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 6. Crisp lightning strike sky flash
    if (flashAlpha > 0.01) {
      ctx.save();
      ctx.fillStyle = `rgba(185, 244, 255, ${Math.min(0.36, flashAlpha * 0.55)})`;
      ctx.fillRect(-pad, -pad, targetW, targetH);
      ctx.restore();
    }
  }

  private drawThorSnowyCliffGround(
    ctx: CanvasRenderingContext2D,
    inkColor: string,
    scroll: number
  ): void {
    const floorY = VIRTUAL_HEIGHT - GROUND_HEIGHT;
    ctx.save();
    const grad = ctx.createLinearGradient(0, floorY, 0, VIRTUAL_HEIGHT);
    grad.addColorStop(0, '#36465c');
    grad.addColorStop(0.45, '#202b3b');
    grad.addColorStop(1, '#111824');
    ctx.fillStyle = grad;
    ctx.fillRect(-16, floorY, VIRTUAL_WIDTH + 32, GROUND_HEIGHT + 16);

    // Jagged snow-capped Nordic crags scrolling across the ledge
    const span = 128;
    const offset = (scroll * 0.9) % span;
    ctx.beginPath();
    ctx.moveTo(-span, floorY + 12);
    for (let i = -1; i <= 9; i++) {
      const x = i * span - offset;
      ctx.lineTo(x + 18, floorY - 3);
      ctx.lineTo(x + 48, floorY + 6);
      ctx.lineTo(x + 84, floorY - 5);
      ctx.lineTo(x + 114, floorY + 4);
      ctx.lineTo(x + 128, floorY + 1);
    }
    ctx.lineTo(VIRTUAL_WIDTH + span, VIRTUAL_HEIGHT + 12);
    ctx.lineTo(-span, VIRTUAL_HEIGHT + 12);
    ctx.closePath();
    ctx.fillStyle = '#243142';
    ctx.fill();

    // Crisp icy snow drift highlight rim
    ctx.beginPath();
    for (let i = -1; i <= 9; i++) {
      const x = i * span - offset;
      if (i === -1) ctx.moveTo(x, floorY + 2);
      ctx.lineTo(x + 18, floorY - 3);
      ctx.lineTo(x + 48, floorY + 6);
      ctx.lineTo(x + 84, floorY - 5);
      ctx.lineTo(x + 114, floorY + 4);
      ctx.lineTo(x + 128, floorY + 1);
    }
    ctx.strokeStyle = '#cfe8ff';
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-16, floorY + 1);
    ctx.lineTo(VIRTUAL_WIDTH + 16, floorY + 1);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Draws an Elder Futhark Nordic rune glyph centered at (cx, cy).
   */
  private drawNordicRuneGlyph(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    glyphIdx: number,
    size: number
  ): void {
    const s = size;
    ctx.beginPath();
    switch (glyphIdx % 6) {
      case 0: // ᚦ Thurisaz (Thor's rune!)
        ctx.moveTo(cx - s * 0.25, cy - s);
        ctx.lineTo(cx - s * 0.25, cy + s);
        ctx.moveTo(cx - s * 0.25, cy - s * 0.48);
        ctx.lineTo(cx + s * 0.55, cy);
        ctx.lineTo(cx - s * 0.25, cy + s * 0.48);
        break;
      case 1: // ᚠ Fehu
        ctx.moveTo(cx - s * 0.35, cy + s);
        ctx.lineTo(cx - s * 0.35, cy - s);
        ctx.moveTo(cx - s * 0.35, cy - s * 0.45);
        ctx.lineTo(cx + s * 0.52, cy - s * 0.95);
        ctx.moveTo(cx - s * 0.35, cy + s * 0.08);
        ctx.lineTo(cx + s * 0.46, cy - s * 0.42);
        break;
      case 2: // ᚱ Raido
        ctx.moveTo(cx - s * 0.35, cy - s);
        ctx.lineTo(cx - s * 0.35, cy + s);
        ctx.moveTo(cx - s * 0.35, cy - s);
        ctx.lineTo(cx + s * 0.45, cy - s * 0.42);
        ctx.lineTo(cx - s * 0.35, cy + s * 0.04);
        ctx.lineTo(cx + s * 0.48, cy + s);
        break;
      case 3: // ᛉ Algiz (Protection)
        ctx.moveTo(cx, cy + s);
        ctx.lineTo(cx, cy - s);
        ctx.moveTo(cx, cy - s * 0.15);
        ctx.lineTo(cx - s * 0.55, cy - s * 0.85);
        ctx.moveTo(cx, cy - s * 0.15);
        ctx.lineTo(cx + s * 0.55, cy - s * 0.85);
        break;
      case 4: // ᛋ Sowilo (Lightning / Sun)
        ctx.moveTo(cx + s * 0.42, cy - s);
        ctx.lineTo(cx - s * 0.38, cy - s * 0.08);
        ctx.lineTo(cx + s * 0.38, cy + s * 0.08);
        ctx.lineTo(cx - s * 0.42, cy + s);
        break;
      default: // ᛏ Tiwaz
        ctx.moveTo(cx, cy + s);
        ctx.lineTo(cx, cy - s);
        ctx.moveTo(cx - s * 0.55, cy - s * 0.38);
        ctx.lineTo(cx, cy - s);
        ctx.lineTo(cx + s * 0.55, cy - s * 0.38);
        break;
    }
    ctx.stroke();
  }

  /**
   * Ethereal Aurora Borealis wisps (emerald, violet, cyan) streaming from Thor's Cosmic Obelisk tips!
   */
  private drawThorObeliskAuroraWisps(
    ctx: CanvasRenderingContext2D,
    tipX: number,
    tipY: number,
    dirY: -1 | 1,
    time: number,
    seed: number
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const colors = [
      'rgba(78, 245, 168, 0.34)', // Aurora Emerald
      'rgba(104, 240, 255, 0.38)', // Bifrost Ice-Cyan
      'rgba(182, 110, 255, 0.30)', // Cosmic Violet
    ];
    for (let i = 0; i < 3; i++) {
      const sway1 = Math.sin(time * (2.2 + i * 0.5) + seed + i * 1.9) * 11;
      const sway2 = Math.cos(time * (1.8 + i * 0.4) + seed + i * 2.4) * 14;
      const len = 34 + i * 11;
      const startX = tipX + (i - 1) * 7;

      const grad = ctx.createLinearGradient(startX, tipY, startX + sway2, tipY + dirY * len);
      grad.addColorStop(0, colors[i]);
      grad.addColorStop(0.55, colors[(i + 1) % colors.length]);
      grad.addColorStop(1, 'rgba(80, 220, 255, 0)');

      ctx.strokeStyle = grad;
      ctx.lineWidth = 7 - i * 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(startX, tipY);
      ctx.quadraticCurveTo(
        startX + sway1,
        tipY + dirY * (len * 0.52),
        startX + sway2,
        tipY + dirY * len
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Asgardian Cosmic Bifrost Obelisks for Thor:
   * Dark chiseled obsidian-slate monoliths with ornate gold Norse filigree arches,
   * starry cosmic lightning windows, vertical glowing cyan/gold Elder Futhark runes,
   * and swirling Aurora Borealis wisps rising from the pointed pyramidion tips!
   */
  private drawThorRunestonePillar(
    ctx: CanvasRenderingContext2D,
    pillar: PillarObstacle,
    cfg: BossConfig,
    time: number
  ): void {
    const p = cfg.palette;
    const x = pillar.x;
    const w = pillar.width;
    const runePulse = 0.72 + 0.28 * Math.sin(time * 5.8);
    const bevelW = 14;
    const frontW = w - bevelW;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (let i = 0; i < pillar.segments.length; i++) {
      const seg = pillar.segments[i];

      if (seg.destroyed) {
        if (seg.isGroundBase) {
          // Crumbled obsidian-and-gold Asgardian stone rubble on the snowy ledge
          const gy = seg.y + seg.height;
          ctx.fillStyle = '#212a38';
          ctx.strokeStyle = p.ink;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(x - 6, gy);
          ctx.lineTo(x + 8, gy - 14);
          ctx.lineTo(x + 26, gy - 9);
          ctx.lineTo(x + 44, gy - 17);
          ctx.lineTo(x + w + 5, gy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Broken gold filigree shard
          ctx.fillStyle = '#e6bd56';
          ctx.fillRect(x + 14, gy - 9, 14, 4);
        }
        continue;
      }

      const isDestructible = seg.destructible;
      const hpRatio = isDestructible ? Math.max(0, seg.hp / Math.max(1, seg.maxHp)) : 1;
      const damageStage = !isDestructible ? 0 : hpRatio < 0.38 ? 2 : hpRatio < 0.72 ? 1 : 0;
      const hitWhite = seg.hitFlash > 0;
      const jitterX = damageStage === 2 ? Math.sin(time * 55 + seg.rubbleSeed) * 1.4 : 0;
      const bx = x + jitterX;
      const by = seg.y;
      const bh = seg.height;
      const cx = bx + frontW * 0.5;
      const isTipUp = seg.blockKind === 'pyramidion_up';
      const isTipDown = seg.blockKind === 'pyramidion_down';
      const isBase = seg.blockKind === 'cat_base' || seg.blockKind === 'ceiling_base';

      // Palette: Deep volcanic obsidian-slate (destructible has a luminous frost-cyan recessed core!)
      const frontDark = hitWhite ? '#ffffff' : isDestructible ? '#23354d' : '#1b2333';
      const frontMid = hitWhite ? '#f0fbff' : isDestructible ? '#345275' : '#283347';
      const sideShade = hitWhite ? '#dceeff' : isDestructible ? '#162436' : '#101622';
      const goldMain = hitWhite ? '#fff8d6' : '#e0b348';
      const goldBright = hitWhite ? '#ffffff' : '#ffe48c';

      if (isTipUp || isTipDown) {
        // ===== POINTED ASGARDIAN PYRAMIDION OBELISK TIP + COSMIC WINDOW + AURORA WISPS =====
        const tipX = bx + w * 0.45;
        const tipY = isTipUp ? by - 12 : by + bh + 12;
        const shoulderY = isTipUp ? by + Math.min(26, bh * 0.36) : by + bh - Math.min(26, bh * 0.36);
        const flatEdgeY = isTipUp ? by + bh : by;

        // Ethereal Aurora Borealis wisps streaming off the obelisk tip!
        this.drawThorObeliskAuroraWisps(
          ctx,
          tipX,
          tipY,
          isTipUp ? -1 : 1,
          time,
          seg.rubbleSeed
        );

        // Front faceted obsidian obelisk body
        const grad = ctx.createLinearGradient(bx, by, bx + frontW, by);
        grad.addColorStop(0, frontMid);
        grad.addColorStop(0.7, frontDark);
        grad.addColorStop(1, sideShade);
        ctx.fillStyle = grad;
        ctx.strokeStyle = p.ink;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(bx + frontW, shoulderY);
        ctx.lineTo(bx + frontW, flatEdgeY);
        ctx.lineTo(bx, flatEdgeY);
        ctx.lineTo(bx, shoulderY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Shaded 3D right facet
        ctx.fillStyle = sideShade;
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(bx + w, shoulderY + (isTipUp ? 4 : -4));
        ctx.lineTo(bx + w, flatEdgeY);
        ctx.lineTo(bx + frontW, flatEdgeY);
        ctx.lineTo(bx + frontW, shoulderY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Ornate Gold Norse Filigree Peak Trim along the pointed cap
        ctx.strokeStyle = goldMain;
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(bx + 4, shoulderY + (isTipUp ? 2 : -2));
        ctx.lineTo(tipX, tipY + (isTipUp ? 5 : -5));
        ctx.lineTo(bx + frontW - 3, shoulderY + (isTipUp ? 2 : -2));
        ctx.stroke();

        // Cosmic Starfield & Bifrost Lightning Window recessed inside the gold filigree arch!
        const winTop = isTipUp ? shoulderY + 3 : by + 6;
        const winBot = isTipUp ? by + bh - 6 : shoulderY - 3;
        const winH = Math.max(18, winBot - winTop);
        const winW = frontW - 18;
        const winX = bx + 9;

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(winX, winTop, winW, winH, 9);
        ctx.clip();

        // Deep cosmic starry nebula gradient
        const cosGrad = ctx.createLinearGradient(winX, winTop, winX + winW, winTop + winH);
        cosGrad.addColorStop(0, '#0a1029');
        cosGrad.addColorStop(0.5, isDestructible ? '#193b63' : '#1b1640');
        cosGrad.addColorStop(1, '#080e24');
        ctx.fillStyle = cosGrad;
        ctx.fillRect(winX, winTop, winW, winH);

        // Twinkling cosmic stars inside the window
        for (let s = 0; s < 6; s++) {
          const sx = winX + 6 + ((s * 17 + seg.rubbleSeed * 13) % Math.max(8, winW - 12));
          const sy = winTop + 5 + ((s * 23 + seg.rubbleSeed * 7) % Math.max(8, winH - 10));
          const twinkle = 0.5 + 0.5 * Math.sin(time * 7 + s * 2.1 + seg.rubbleSeed);
          ctx.fillStyle = s % 2 === 0 ? `rgba(255, 240, 175, ${twinkle})` : `rgba(115, 246, 255, ${twinkle})`;
          ctx.beginPath();
          ctx.arc(sx, sy, 1.3 + (s % 2) * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }

        // Jagged golden-cyan Bifrost lightning vein inside the cosmic window
        ctx.strokeStyle = isDestructible ? '#72f6ff' : '#ffd86b';
        ctx.lineWidth = 1.9;
        this.strokeJaggedLightning(
          ctx,
          cx,
          winTop + 3,
          cx + (isTipUp ? 2 : -2),
          winTop + winH - 3,
          4,
          5,
          Math.floor(time * 8) + seg.rubbleSeed
        );
        ctx.restore();

        // Gilded Gold Norse Filigree Frame around the cosmic window
        ctx.strokeStyle = isDestructible ? '#7cf7ff' : goldBright;
        ctx.lineWidth = isDestructible ? 2.6 : 2.8;
        ctx.beginPath();
        ctx.roundRect(winX, winTop, winW, winH, 9);
        ctx.stroke();

        // Decorative gold Norse cross-ribbons over the window arch
        ctx.strokeStyle = goldMain;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(winX + 3, winTop + winH * 0.3);
        ctx.lineTo(winX + winW - 3, winTop + winH * 0.72);
        ctx.moveTo(winX + winW - 3, winTop + winH * 0.3);
        ctx.lineTo(winX + 3, winTop + winH * 0.72);
        ctx.stroke();
      } else {
        // ===== SHAFT / PEDESTAL BASE OBELISK BLOCK =====
        const flare = isBase ? 5 : 0;
        const grad = ctx.createLinearGradient(bx - flare, by, bx + frontW, by);
        grad.addColorStop(0, frontMid);
        grad.addColorStop(0.75, frontDark);
        grad.addColorStop(1, sideShade);

        ctx.fillStyle = grad;
        ctx.strokeStyle = p.ink;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.rect(bx - flare, by, frontW + flare, bh);
        ctx.fill();
        ctx.stroke();

        // 3D right shaded obsidian facet
        ctx.fillStyle = sideShade;
        ctx.beginPath();
        ctx.rect(bx + frontW, by, bevelW + flare * 0.5, bh);
        ctx.fill();
        ctx.stroke();

        // Chiseled rocky edge highlights along left face
        ctx.strokeStyle = 'rgba(185, 222, 255, 0.22)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bx - flare + 3, by + 3);
        ctx.lineTo(bx - flare + 3, by + bh - 3);
        ctx.stroke();

        if (isBase) {
          // Ornate Gilded Gold Norse Knotwork Pedestal Arch (matches bottom cuffs of reference obelisks!)
          ctx.strokeStyle = goldMain;
          ctx.lineWidth = 3.2;
          ctx.strokeRect(bx - flare + 5, by + 5, frontW + flare - 10, bh - 10);

          // Pointed Norse gold chevron/knotwork arch
          const archY = seg.blockKind === 'cat_base' ? by + 12 : by + bh - 12;
          const archBaseY = seg.blockKind === 'cat_base' ? by + bh - 6 : by + 6;
          ctx.fillStyle = 'rgba(224, 179, 72, 0.22)';
          ctx.strokeStyle = goldBright;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(bx - flare + 8, archBaseY);
          ctx.lineTo(bx - flare + 8, (archY + archBaseY) * 0.5);
          ctx.quadraticCurveTo(cx, archY - (seg.blockKind === 'cat_base' ? 4 : -4), bx + frontW - 8, (archY + archBaseY) * 0.5);
          ctx.lineTo(bx + frontW - 8, archBaseY);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Glowing rune sigil centered inside the gold pedestal arch
          ctx.strokeStyle = isDestructible
            ? `rgba(110, 248, 255, ${runePulse})`
            : `rgba(255, 222, 120, ${0.75 + runePulse * 0.2})`;
          ctx.lineWidth = 2.8;
          this.drawNordicRuneGlyph(ctx, cx, by + bh * 0.5, Math.floor(seg.rubbleSeed), 11);
        } else {
          // Recessed vertical rune channel framed in ornate gold filigree!
          const chX = bx + 11;
          const chW = frontW - 22;
          ctx.fillStyle = hitWhite ? '#e6faff' : isDestructible ? '#11263d' : '#0f1624';
          ctx.fillRect(chX, by + 4, chW, bh - 8);

          // Ornate gold filigree side rails framing the rune channel
          ctx.strokeStyle = isDestructible ? '#70f5ff' : goldMain;
          ctx.lineWidth = isDestructible ? 2.4 : 2.6;
          ctx.beginPath();
          ctx.moveTo(chX, by + 3);
          ctx.lineTo(chX, by + bh - 3);
          ctx.moveTo(chX + chW, by + 3);
          ctx.lineTo(chX + chW, by + bh - 3);
          ctx.stroke();

          // Stacked vertical glowing Elder Futhark runes (2 runes per tall block!)
          const runeCount = bh >= 62 ? 2 : 1;
          for (let r = 0; r < runeCount; r++) {
            const ry = by + ((r + 0.5) / runeCount) * bh;
            const gIdx = Math.floor(seg.rubbleSeed) + i * 2 + r;

            if (isDestructible) {
              // Blazing electric-cyan rune glow (instant visual cue: SHOOT TO BREAK!)
              ctx.save();
              ctx.strokeStyle = `rgba(92, 242, 255, ${0.38 * runePulse})`;
              ctx.lineWidth = 7.5;
              this.drawNordicRuneGlyph(ctx, cx, ry, gIdx, 9.5);
              ctx.strokeStyle = hitWhite ? '#ffffff' : `rgba(145, 252, 255, ${0.95})`;
              ctx.lineWidth = 2.8;
              this.drawNordicRuneGlyph(ctx, cx, ry, gIdx, 9.5);
              ctx.restore();
            } else {
              // Armored solid block: glowing warm gold & ice-cyan inlaid Norse runes
              ctx.save();
              ctx.strokeStyle = r % 2 === 0 ? `rgba(255, 214, 102, ${0.85})` : `rgba(110, 232, 255, ${0.72})`;
              ctx.lineWidth = 2.6;
              this.drawNordicRuneGlyph(ctx, cx, ry, gIdx, 9);
              ctx.restore();
            }
          }

          // Glowing golden filigree vein accents on solid stones
          if (!isDestructible && !hitWhite) {
            ctx.strokeStyle = 'rgba(245, 206, 98, 0.55)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(bx + 3, by + bh * 0.25);
            ctx.lineTo(chX, by + bh * 0.35);
            ctx.moveTo(bx + frontW - 3, by + bh * 0.7);
            ctx.lineTo(chX + chW, by + bh * 0.62);
            ctx.stroke();
          }
        }
      }

      // Glowing cyan-gold fracture cracks on damaged destructible obelisk blocks!
      if (isDestructible && damageStage >= 1) {
        ctx.save();
        ctx.strokeStyle = damageStage >= 2 ? '#fff4a8' : '#8ef8ff';
        ctx.lineWidth = damageStage >= 2 ? 2.6 : 2.0;
        ctx.beginPath();
        ctx.moveTo(bx + 6, by + 10);
        ctx.lineTo(cx - 2, by + bh * 0.45);
        ctx.lineTo(bx + frontW - 8, by + bh - 12);
        if (damageStage >= 2) {
          ctx.moveTo(bx + frontW - 6, by + 12);
          ctx.lineTo(cx + 3, by + bh * 0.55);
          ctx.lineTo(bx + 8, by + bh - 10);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  private drawThorArticulatedHammerArm(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    armAngle: number,
    hammerHeld: boolean,
    animState: ThorRenderState['animState'],
    inkColor: string,
    time: number,
    flash: boolean
  ): void {
    // True high-socket shoulder rig: arm pivots at the anatomical shoulder ball (-63.4, -64.9)
    // with natural scapular lift as the arm rises, and Thor's white fur shoulder pauldron shrugs with it!
    const spriteAngle = armAngle - 0.289;
    const elevY = -Math.max(0, spriteAngle) * 3.8;
    const elevX = Math.max(0, spriteAngle) * 1.4;

    ctx.save();
    ctx.translate(sx + elevX, sy + elevY);
    ctx.rotate(spriteAngle);

    const armW = 63;
    const armH = 131;
    const pivotX = 44.6;
    const pivotY = 19.1;
    const fistX = -26.6;
    const fistY = 89.2;

    // 1. If holding Mjölnir, draw Mjölnir gripped cleanly through Thor's real inked fingers!
    if (hammerHeld) {
      ctx.save();
      ctx.translate(fistX, fistY);
      ctx.rotate(Math.PI + 0.28);
      if (this.thorMjolnirSprite) {
        const aspect =
          this.thorMjolnirSprite.naturalWidth / Math.max(1, this.thorMjolnirSprite.naturalHeight);
        const drawH = 88;
        const drawW = drawH * aspect;
        ctx.drawImage(this.thorMjolnirSprite, -drawW * 0.5, -drawH * 0.72, drawW, drawH);
      } else {
        ctx.fillStyle = '#4e5d70';
        ctx.strokeStyle = inkColor;
        ctx.lineWidth = 3;
        ctx.fillRect(-26, -64, 52, 34);
        ctx.strokeRect(-26, -64, 52, 34);
      }

      // Attack-specific hammer head energy glow!
      const headY = -46;
      if (
        animState === 'SKYFALL_CAST' ||
        animState === 'PHASE_2_TRANSITION' ||
        animState === 'MJOLNIR_WINDUP'
      ) {
        const g = ctx.createRadialGradient(0, headY, 6, 0, headY, 54);
        g.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
        g.addColorStop(0.45, 'rgba(102, 244, 255, 0.72)');
        g.addColorStop(1, 'rgba(60, 180, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, headY, 54, 0, Math.PI * 2);
        ctx.fill();
      } else if (animState === 'BIFROST_CHARGE' || animState === 'BIFROST_FIRE') {
        const g = ctx.createRadialGradient(0, headY, 6, 0, headY, 58);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.4, 'rgba(255, 224, 102, 0.8)');
        g.addColorStop(0.7, 'rgba(110, 245, 255, 0.55)');
        g.addColorStop(1, 'rgba(190, 90, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, headY, 58, 0, Math.PI * 2);
        ctx.fill();
      } else if (animState === 'ORB_SUMMON') {
        const pulse = 0.5 + 0.5 * Math.sin(time * 24);
        ctx.strokeStyle = `rgba(110, 245, 255, ${0.7 + pulse * 0.3})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, headY, 34 + pulse * 10, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Draw Thor's EXACT hand-drawn comic-inked right arm & fur-trimmed steel/gold gauntlet!
    if (this.thorRightArmSprite) {
      ctx.drawImage(this.thorRightArmSprite, -pivotX, -pivotY, armW, armH);
      if (flash && this.thorRightArmFlashCanvas) {
        ctx.save();
        ctx.globalAlpha = 0.24;
        ctx.drawImage(this.thorRightArmFlashCanvas, -pivotX, -pivotY, armW, armH);
        ctx.restore();
      }
    } else {
      ctx.fillStyle = '#e7b398';
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.roundRect(-14, -6, 28, 76, 12);
      ctx.fill();
      ctx.stroke();
    }

    // 3. Outstretched empty hand electric recall vortex while Mjölnir is mid-flight!
    if (!hammerHeld) {
      ctx.save();
      ctx.translate(fistX, fistY);
      const rg = ctx.createRadialGradient(0, 0, 2, 0, 0, 28);
      rg.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      rg.addColorStop(0.45, 'rgba(94, 242, 255, 0.75)');
      rg.addColorStop(1, 'rgba(60, 180, 255, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(time * 10);
      ctx.strokeStyle = '#9cf8ff';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawThorBoss(
    ctx: CanvasRenderingContext2D,
    boss: BossState,
    time: number,
    flash: boolean,
    thor: ThorRenderState | null
  ): void {
    const p = boss.config.palette;
    const isP2 = thor ? thor.state === 'PHASE_2' : false;
    const hammerHeld = thor ? thor.hammerHeld : true;
    const runeGlow = thor ? thor.runeGlow : 0.5;
    const eyeFlare = thor ? thor.eyeFlashIntensity : 0;
    const animState = thor ? thor.animState : 'IDLE';
    const useArticulatedArm = thor ? thor.useArticulatedArm : false;
    const armAngle = thor ? thor.armAngle : 0.22;

    // 1. Storm Aura behind Thor (electric indigo-cyan corona in Phase 1, blazing tempest in Phase 2!)
    ctx.save();
    const auraPulse = 0.5 + 0.5 * Math.sin(time * (isP2 ? 10 : 5));
    const auraR = (isP2 ? 195 : 155) + auraPulse * 14;
    const aura = ctx.createRadialGradient(-10, -10, 24, -10, -10, auraR);
    aura.addColorStop(0, isP2 ? 'rgba(110, 242, 255, 0.42)' : 'rgba(92, 224, 255, 0.24)');
    aura.addColorStop(0.55, isP2 ? 'rgba(98, 152, 255, 0.22)' : 'rgba(62, 130, 235, 0.1)');
    aura.addColorStop(1, 'rgba(30, 80, 190, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(-10, -10, auraR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const drawW = 340;
    const drawH = 325;
    const dx = -175;
    const dy = -168;
    // True anatomical high shoulder joint (-63.4, -64.9) & moving fur pauldron hinge (-54.9, -71.3)!
    const shoulderX = -63.4;
    const shoulderY = -64.9;
    const spriteAngle = armAngle - 0.289;
    const elevY = -Math.max(0, spriteAngle) * 3.8;
    const elevX = Math.max(0, spriteAngle) * 1.4;

    // 2. Render Articulated Arm + Moving Shoulder Fur Pauldron BEHIND Thor's torso/clasp!
    const activeArticulated =
      useArticulatedArm &&
      this.thorNoArmSprite !== null &&
      this.thorRightArmSprite !== null &&
      this.thorRightShoulderSprite !== null;
    if (activeArticulated) {
      this.drawThorArticulatedHammerArm(
        ctx,
        shoulderX,
        shoulderY,
        armAngle,
        hammerHeld,
        animState,
        p.ink,
        time,
        flash
      );

      // Moving white shaggy fur shoulder pauldron rotating & shrugging smoothly WITH the shoulder!
      if (this.thorRightShoulderSprite) {
        const furAngle = spriteAngle * 0.36;
        ctx.save();
        ctx.translate(-54.9, -71.3 + elevY * 0.5);
        ctx.rotate(furAngle);
        ctx.drawImage(this.thorRightShoulderSprite, -29.8, -41.4, 40, 64);
        if (flash && this.thorRightShoulderFlashCanvas) {
          ctx.save();
          ctx.globalAlpha = 0.24;
          ctx.drawImage(this.thorRightShoulderFlashCanvas, -29.8, -41.4, 40, 64);
          ctx.restore();
        }
        ctx.restore();
      }

      // Blazing vertical sky-lightning channeling straight into raised Mjölnir during Skyfall & Phase 2 Hammer Strikes!
      const strikeBoltAlpha = thor ? thor.hammerStrikeBoltAlpha : 0;
      const strikeFlash = thor ? thor.hammerStrikeFlash : 0;
      if (animState === 'SKYFALL_CAST' || animState === 'PHASE_2_TRANSITION') {
        const aimAngle = Math.PI / 2 + armAngle + 0.015;
        const hammerTipX = shoulderX + elevX + Math.cos(aimAngle) * 136;
        const hammerTipY = shoulderY + elevY + Math.sin(aimAngle) * 136;
        const seed = Math.floor(time * 28);
        const isHardStrike = animState === 'PHASE_2_TRANSITION' && strikeBoltAlpha > 0.02;

        ctx.save();
        if (isHardStrike) {
          // COLOSSAL HARD THUNDERBOLT SLAMMING DIRECTLY ONTO MJÖLNIR'S RAISED HEAD!
          ctx.globalAlpha = Math.min(1, strikeBoltAlpha * 1.15);

          // Wide cyan sky-to-hammer corona
          ctx.strokeStyle = 'rgba(92, 240, 255, 0.65)';
          ctx.lineWidth = 34 * strikeBoltAlpha + 10;
          this.strokeJaggedLightning(ctx, hammerTipX - 18, hammerTipY - 340, hammerTipX, hammerTipY, 9, 22, seed);

          // Main electric cyan bolt
          ctx.strokeStyle = '#6cf4ff';
          ctx.lineWidth = 14 * strikeBoltAlpha + 5;
          this.strokeJaggedLightning(ctx, hammerTipX - 18, hammerTipY - 340, hammerTipX, hammerTipY, 9, 17, seed);

          // Blinding white core slamming onto Mjölnir
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 6.5 * strikeBoltAlpha + 2;
          this.strokeJaggedLightning(ctx, hammerTipX - 18, hammerTipY - 340, hammerTipX, hammerTipY, 9, 12, seed);

          // 3 forked thunder branches blasting outward from Mjölnir's impact point!
          ctx.strokeStyle = '#9cf9ff';
          ctx.lineWidth = 4;
          this.strokeJaggedLightning(ctx, hammerTipX, hammerTipY, hammerTipX - 78, hammerTipY - 62, 5, 11, seed + 5);
          this.strokeJaggedLightning(ctx, hammerTipX, hammerTipY, hammerTipX + 68, hammerTipY - 48, 5, 11, seed + 13);
          this.strokeJaggedLightning(ctx, hammerTipX, hammerTipY, hammerTipX - 58, hammerTipY + 52, 5, 10, seed + 21);

          // Expanding electric shock ring + blinding impact flash directly on Mjölnir's head!
          const ringR = 26 + (1 - strikeFlash) * 95;
          ctx.strokeStyle = `rgba(140, 252, 255, ${strikeFlash * 0.95})`;
          ctx.lineWidth = 6 * strikeFlash + 1.5;
          ctx.beginPath();
          ctx.arc(hammerTipX, hammerTipY, ringR, 0, Math.PI * 2);
          ctx.stroke();

          const flare = ctx.createRadialGradient(hammerTipX, hammerTipY, 4, hammerTipX, hammerTipY, 72 * strikeFlash + 18);
          flare.addColorStop(0, 'rgba(255, 255, 255, 1)');
          flare.addColorStop(0.45, `rgba(110, 248, 255, ${0.85 * strikeFlash})`);
          flare.addColorStop(1, 'rgba(60, 180, 255, 0)');
          ctx.fillStyle = flare;
          ctx.beginPath();
          ctx.arc(hammerTipX, hammerTipY, 72 * strikeFlash + 18, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Steady sky-lightning channel during Skyfall Thunderbolts (or between Phase 2 strikes)
          ctx.strokeStyle = 'rgba(102, 244, 255, 0.55)';
          ctx.lineWidth = 18;
          this.strokeJaggedLightning(ctx, hammerTipX, hammerTipY - 260, hammerTipX, hammerTipY, 7, 14, seed);
          ctx.strokeStyle = '#6cf4ff';
          ctx.lineWidth = 8;
          this.strokeJaggedLightning(ctx, hammerTipX, hammerTipY - 260, hammerTipX, hammerTipY, 7, 11, seed);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3.5;
          this.strokeJaggedLightning(ctx, hammerTipX, hammerTipY - 260, hammerTipX, hammerTipY, 7, 8, seed);
        }
        ctx.restore();
      }
    }

    // 3. Render Thor Body Sprite (no-arm variant during articulated poses, hammerless during throw, full at idle!)
    const sprite = activeArticulated
      ? this.thorNoArmSprite
      : hammerHeld
        ? this.thorBodySprite
        : (this.thorNoHammerSprite ?? this.thorBodySprite);
    const flashCanvas = activeArticulated
      ? this.thorNoArmFlashCanvas
      : hammerHeld
        ? this.thorBodyFlashCanvas
        : (this.thorNoHammerFlashCanvas ?? this.thorBodyFlashCanvas);

    if (sprite) {
      ctx.drawImage(sprite, dx, dy, drawW, drawH);

      // Soft readable hit-flash overlay
      if (flash && flashCanvas) {
        ctx.save();
        ctx.globalAlpha = 0.24;
        ctx.drawImage(flashCanvas, dx, dy, drawW, drawH);
        ctx.restore();
      }

      // Glowing Cyan Lightning Eyes flare during casts & Phase 2!
      const eyeAlpha = Math.min(1, eyeFlare * 0.9 + (isP2 ? 0.55 : 0.25) * runeGlow);
      if (eyeAlpha > 0.15) {
        const leftEyeX = dx + 0.412 * drawW;
        const rightEyeX = dx + 0.456 * drawW;
        const eyeY = dy + 0.162 * drawH;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const ex of [leftEyeX, rightEyeX]) {
          const eg = ctx.createRadialGradient(ex, eyeY, 1, ex, eyeY, 13 + eyeFlare * 8);
          eg.addColorStop(0, `rgba(255, 255, 255, ${eyeAlpha})`);
          eg.addColorStop(0.45, `rgba(92, 240, 255, ${eyeAlpha * 0.75})`);
          eg.addColorStop(1, 'rgba(60, 180, 255, 0)');
          ctx.fillStyle = eg;
          ctx.beginPath();
          ctx.arc(ex, eyeY, 13 + eyeFlare * 8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Phase 2 Grab-Lightning visual: swirling aura bolts snapping straight into Thor's clenched left fist!
      if (animState === 'LIGHTNING_GRAB') {
        const fistX = dx + 0.656 * drawW;
        const fistY = dy + 0.506 * drawH;
        const seed = Math.floor(time * 28);
        ctx.save();
        for (let k = 0; k < 3; k++) {
          const a = time * 4 + k * 2.1;
          const sx = fistX + Math.cos(a) * 84;
          const sy = fistY + Math.sin(a) * 84;
          ctx.strokeStyle = '#6cf4ff';
          ctx.lineWidth = 4;
          this.strokeJaggedLightning(ctx, sx, sy, fistX, fistY, 5, 10, seed + k * 17);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.8;
          this.strokeJaggedLightning(ctx, sx, sy, fistX, fistY, 5, 7, seed + k * 17);
        }
        const fg = ctx.createRadialGradient(fistX, fistY, 2, fistX, fistY, 34);
        fg.addColorStop(0, '#ffffff');
        fg.addColorStop(0.5, 'rgba(102, 244, 255, 0.85)');
        fg.addColorStop(1, 'rgba(60, 180, 255, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(fistX, fistY, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else {
      ctx.fillStyle = flash ? '#ffffff' : p.bossPrimary;
      ctx.beginPath();
      ctx.roundRect(-62, -120, 124, 240, 32);
      ctx.fill();
      ctx.stroke();
    }

    // 4. Live crackling lightning arcs around Thor's shoulders, crown & gauntlets!
    const arcCount = isP2 ? 5 : 3;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < arcCount; i++) {
      const ang1 = time * (2.6 + i * 0.5) + i * 1.9;
      const ang2 = ang1 + 0.85 + Math.sin(time * 6 + i) * 0.35;
      const r1 = 82 + (i % 2) * 34;
      const r2 = 104 + ((i + 1) % 2) * 28;
      const x1 = -16 + Math.cos(ang1) * r1;
      const y1 = -24 + Math.sin(ang1) * (r1 * 1.15);
      const x2 = -16 + Math.cos(ang2) * r2;
      const y2 = -24 + Math.sin(ang2) * (r2 * 1.15);
      const seed = Math.floor(time * 18) + i * 31;

      ctx.strokeStyle = isP2 ? 'rgba(102, 244, 255, 0.85)' : 'rgba(92, 232, 255, 0.65)';
      ctx.lineWidth = isP2 ? 4 : 3;
      this.strokeJaggedLightning(ctx, x1, y1, x2, y2, 5, 10, seed);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      this.strokeJaggedLightning(ctx, x1, y1, x2, y2, 5, 7, seed);
    }
    ctx.restore();

    // 5. Phase 2 Transition Thunder Shockwave Ring!
    if (thor && thor.shockwaveProgress > 0.01) {
      const sp = thor.shockwaveProgress;
      const ringR = 45 + sp * 460;
      const alpha = Math.max(0, 1 - sp);
      ctx.save();
      ctx.strokeStyle = `rgba(108, 244, 255, ${alpha * 0.9})`;
      ctx.lineWidth = 14 * (1 - sp * 0.7);
      ctx.beginPath();
      ctx.arc(-15, -10, ringR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 234, 128, ${alpha * 0.75})`;
      ctx.lineWidth = 5 * (1 - sp * 0.6);
      ctx.beginPath();
      ctx.arc(-15, -10, ringR * 0.88, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawThorMjolnir(
    ctx: CanvasRenderingContext2D,
    thor: ThorRenderState,
    inkColor: string,
    time: number
  ): void {
    const m = thor.mjolnir;
    if (m.phase === 'held') return;

    ctx.save();
    if (m.phase === 'telegraph') {
      // Clear glowing cyan trajectory line + target apex reticle!
      const pulse = 0.55 + 0.45 * Math.sin(time * 24);
      ctx.strokeStyle = `rgba(102, 242, 255, ${0.38 + pulse * 0.35})`;
      ctx.lineWidth = 4;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.moveTo(m.handX, m.handY);
      ctx.lineTo(m.targetX, m.targetY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Target apex warning cross-ring
      ctx.strokeStyle = `rgba(140, 248, 255, ${0.5 + pulse * 0.45})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(m.targetX, m.targetY, 24 * (1.2 - m.telegraphProgress * 0.35), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Recall lightning tether connecting Thor's hand to returning Mjölnir!
    if (m.phase === 'returning') {
      const seed = Math.floor(time * 24);
      ctx.strokeStyle = 'rgba(102, 242, 255, 0.65)';
      ctx.lineWidth = 5.5;
      this.strokeJaggedLightning(ctx, m.handX, m.handY, m.x, m.y, 7, 10, seed);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      this.strokeJaggedLightning(ctx, m.handX, m.handY, m.x, m.y, 7, 6, seed);
    }

    // Swirling electric vortex aura behind spinning Mjölnir
    ctx.translate(m.x, m.y);
    const aura = ctx.createRadialGradient(0, 0, 8, 0, 0, 48);
    aura.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    aura.addColorStop(0.45, 'rgba(92, 240, 255, 0.55)');
    aura.addColorStop(1, 'rgba(40, 160, 255, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.fill();

    // Spinning electric ring
    ctx.save();
    ctx.rotate(time * 16);
    ctx.strokeStyle = m.hitFlashTimer > 0 ? '#fff6a3' : '#7ef7ff';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Spinning Mjölnir sprite!
    ctx.rotate(m.rotation);
    if (this.thorMjolnirSprite) {
      const aspect =
        this.thorMjolnirSprite.naturalWidth / Math.max(1, this.thorMjolnirSprite.naturalHeight);
      const drawH = 74;
      const drawW = drawH * aspect;
      ctx.drawImage(this.thorMjolnirSprite, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
    } else {
      ctx.fillStyle = '#4e5d70';
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = 3;
      ctx.fillRect(-20, -24, 40, 26);
      ctx.strokeRect(-20, -24, 40, 26);
      ctx.fillStyle = '#78482c';
      ctx.fillRect(-5, 2, 10, 24);
      ctx.strokeRect(-5, 2, 10, 24);
    }

    if (m.hitFlashTimer > 0) {
      ctx.fillStyle = 'rgba(255, 250, 180, 0.55)';
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawThorSkyfallBolts(
    ctx: CanvasRenderingContext2D,
    thor: ThorRenderState,
    inkColor: string,
    time: number
  ): void {
    const floorY = VIRTUAL_HEIGHT - GROUND_HEIGHT;

    for (const bolt of thor.skyfallBolts) {
      if (!bolt.active || bolt.delay > 0) continue;

      ctx.save();
      if (bolt.phase === 'telegraph') {
        const prog = Math.min(1, bolt.timer / Math.max(0.01, bolt.duration));
        const pulse = 0.5 + 0.5 * Math.sin(time * 28);
        const halfW = bolt.width * 0.5;

        // Vertical danger corridor wash
        const colGrad = ctx.createLinearGradient(bolt.x - halfW, 0, bolt.x + halfW, 0);
        colGrad.addColorStop(0, 'rgba(80, 230, 255, 0)');
        colGrad.addColorStop(0.5, `rgba(108, 244, 255, ${0.14 + prog * 0.22 + pulse * 0.08})`);
        colGrad.addColorStop(1, 'rgba(80, 230, 255, 0)');
        ctx.fillStyle = colGrad;
        ctx.fillRect(bolt.x - halfW * 1.2, 0, bolt.width * 1.2, floorY);

        // Crisp pulsing dashed edge warning lines
        ctx.strokeStyle = `rgba(175, 250, 255, ${0.45 + prog * 0.5})`;
        ctx.lineWidth = 2.4;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(bolt.x - halfW, 0);
        ctx.lineTo(bolt.x - halfW, floorY);
        ctx.moveTo(bolt.x + halfW, 0);
        ctx.lineTo(bolt.x + halfW, floorY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Overhead gathering thunderhead crackle crown
        const cloudR = 20 + prog * 18;
        const cg = ctx.createRadialGradient(bolt.x, 12, 2, bolt.x, 12, cloudR);
        cg.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        cg.addColorStop(0.5, 'rgba(102, 242, 255, 0.7)');
        cg.addColorStop(1, 'rgba(40, 140, 255, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(bolt.x, 12, cloudR, 0, Math.PI * 2);
        ctx.fill();

        // Warning ground target ring
        ctx.strokeStyle = `rgba(255, 244, 150, ${0.55 + prog * 0.45})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(bolt.x, floorY - 2, halfW * (1.2 - prog * 0.35), 7, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Active STRIKING or FADING colossal Asgardian Lightning Bolt!
        const alpha =
          bolt.phase === 'striking'
            ? 1
            : Math.max(0, 1 - bolt.timer / Math.max(0.01, bolt.duration));
        const seed = bolt.seed + Math.floor(time * 32);

        ctx.globalAlpha = alpha;
        // Wide cyan outer corona
        ctx.strokeStyle = 'rgba(72, 232, 255, 0.45)';
        ctx.lineWidth = bolt.width * 1.15;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        this.strokeJaggedLightning(ctx, bolt.x, -8, bolt.x, floorY, 10, 14, seed);

        // Dark cartoon comic outline for pop
        ctx.strokeStyle = inkColor;
        ctx.lineWidth = 17;
        this.strokeJaggedLightning(ctx, bolt.x, -8, bolt.x, floorY, 10, 13, seed);

        // Electric cyan bolt body
        ctx.strokeStyle = '#6cf4ff';
        ctx.lineWidth = 12;
        this.strokeJaggedLightning(ctx, bolt.x, -8, bolt.x, floorY, 10, 13, seed);

        // Blinding white core
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 5.5;
        this.strokeJaggedLightning(ctx, bolt.x, -8, bolt.x, floorY, 10, 10, seed);

        // Two dramatic forked side branches
        ctx.strokeStyle = '#9ef8ff';
        ctx.lineWidth = 3;
        this.strokeJaggedLightning(ctx, bolt.x, 110, bolt.x - 36, 215, 4, 9, seed + 7);
        this.strokeJaggedLightning(ctx, bolt.x, 220, bolt.x + 38, 330, 4, 9, seed + 13);

        // Ground impact shock blast
        const ig = ctx.createRadialGradient(bolt.x, floorY - 2, 4, bolt.x, floorY - 2, 42);
        ig.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        ig.addColorStop(0.45, 'rgba(98, 242, 255, 0.72)');
        ig.addColorStop(1, 'rgba(60, 180, 255, 0)');
        ctx.fillStyle = ig;
        ctx.beginPath();
        ctx.ellipse(bolt.x, floorY - 2, 44, 18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawThorStormOrbs(
    ctx: CanvasRenderingContext2D,
    thor: ThorRenderState,
    inkColor: string,
    time: number
  ): void {
    const activeOrbs = thor.stormOrbs.filter((o) => o.active);
    if (activeOrbs.length === 0) return;

    ctx.save();

    // 1. INSTANT Advancing Protective Lightning Shield Wall between active Storm Orbs!
    if (thor.orbChainActive && activeOrbs.length >= 2) {
      const shieldFlash = thor.shieldWallFlashTimer > 0;
      for (let i = 0; i < activeOrbs.length - 1; i++) {
        const a = activeOrbs[i];
        const b = activeOrbs[i + 1];
        const topY = Math.min(a.y, b.y);
        const botY = Math.max(a.y, b.y);
        const midX = (a.x + b.x) * 0.5;
        const wallH = Math.max(10, botY - topY);

        // Translucent electric barrier panel (blocks player shots & advances horizontally!)
        const panelGrad = ctx.createLinearGradient(midX - 18, 0, midX + 18, 0);
        panelGrad.addColorStop(0, 'rgba(60, 220, 255, 0)');
        panelGrad.addColorStop(
          0.5,
          shieldFlash ? 'rgba(255, 255, 255, 0.72)' : 'rgba(92, 240, 255, 0.34)'
        );
        panelGrad.addColorStop(1, 'rgba(60, 220, 255, 0)');
        ctx.fillStyle = panelGrad;
        ctx.fillRect(midX - 18, topY, 36, wallH);

        // Subtle curved shield-front arc on the left edge (shows it's a shield pushing leftward!)
        ctx.strokeStyle = shieldFlash ? '#ffffff' : 'rgba(145, 250, 255, 0.75)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(a.x - 10, a.y);
        ctx.quadraticCurveTo(midX - 20, (a.y + b.y) * 0.5, b.x - 10, b.y);
        ctx.stroke();

        // Live crackling lightning bolts racing continuously between the shield orbs!
        const seed = Math.floor(time * 34) + i * 19;
        ctx.strokeStyle = 'rgba(102, 244, 255, 0.6)';
        ctx.lineWidth = 14;
        this.strokeJaggedLightning(ctx, a.x, a.y, b.x, b.y, 8, 10, seed);
        ctx.strokeStyle = '#6cf4ff';
        ctx.lineWidth = 6.5;
        this.strokeJaggedLightning(ctx, a.x, a.y, b.x, b.y, 8, 8, seed);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.8;
        this.strokeJaggedLightning(ctx, a.x, a.y, b.x, b.y, 8, 5, seed);
      }
    }

    // 2. Shootable Storm Conductor Orbs (shoot these to shatter Thor's advancing shield!)
    for (const orb of activeOrbs) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 11 + orb.pulsePhase);
      const r = orb.radius;

      ctx.save();
      ctx.translate(orb.x, orb.y);

      // Outer electric aura
      const aura = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 2.15);
      aura.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      aura.addColorStop(0.5, 'rgba(92, 242, 255, 0.52)');
      aura.addColorStop(1, 'rgba(30, 120, 255, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.15, 0, Math.PI * 2);
      ctx.fill();

      // Rotating golden Asgardian rune bezel (clearly signals shootable weak anchor!)
      ctx.save();
      ctx.rotate(time * 3.2 + orb.pulsePhase);
      ctx.strokeStyle = '#f5cb52';
      ctx.lineWidth = 3.8;
      ctx.setLineDash([10, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Forged orb body
      ctx.fillStyle = orb.hitFlashTimer > 0 ? '#ffffff' : '#3ee4ff';
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner glowing core
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.48 + pulse * 0.14), 0, Math.PI * 2);
      ctx.fill();

      // Shootable HP bar right below orb once damaged
      if (orb.hp < orb.maxHp) {
        const hpRatio = Math.max(0, orb.hp / orb.maxHp);
        const bw = 36;
        ctx.fillStyle = 'rgba(12, 18, 28, 0.88)';
        ctx.fillRect(-bw * 0.5, r + 8, bw, 5.5);
        ctx.fillStyle = '#5ef2ff';
        ctx.fillRect(-bw * 0.5 + 1, r + 9, (bw - 2) * hpRatio, 3.5);
      }

      ctx.restore();
    }

    ctx.restore();
  }

  private drawThorLightningSpears(
    ctx: CanvasRenderingContext2D,
    thor: ThorRenderState,
    inkColor: string,
    time: number
  ): void {
    for (const spear of thor.lightningSpears) {
      if (!spear.active) continue;

      ctx.save();
      if (spear.phase === 'grabbing') {
        const prog = spear.grabProgress;
        const pulse = 0.5 + 0.5 * Math.sin(time * 28);

        // Fixed straight-line aim vector to the LOCKED non-tracking player spot!
        ctx.strokeStyle = `rgba(255, 236, 128, ${0.32 + prog * 0.45})`;
        ctx.lineWidth = 2.8;
        ctx.setLineDash([12, 9]);
        ctx.beginPath();
        ctx.moveTo(spear.originX, spear.originY);
        ctx.lineTo(spear.lockedTargetX, spear.lockedTargetY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Locked target diamond reticle at the fixed spot (proves zero tracking!)
        const rx = spear.lockedTargetX;
        const ry = spear.lockedTargetY;
        const dr = 18 * (1.25 - prog * 0.35);
        ctx.strokeStyle = `rgba(110, 248, 255, ${0.55 + pulse * 0.45})`;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(rx, ry - dr);
        ctx.lineTo(rx + dr, ry);
        ctx.lineTo(rx, ry + dr);
        ctx.lineTo(rx - dr, ry);
        ctx.closePath();
        ctx.stroke();

        // Condensing Lightning Spear held right in Thor's fist along that locked angle!
        const curLen = spear.length * (0.45 + 0.55 * prog);
        const tipX = spear.x + Math.cos(spear.angle) * (curLen * 0.65);
        const tipY = spear.y + Math.sin(spear.angle) * (curLen * 0.65);
        const tailX = spear.x - Math.cos(spear.angle) * (curLen * 0.35);
        const tailY = spear.y - Math.sin(spear.angle) * (curLen * 0.35);
        const seed = spear.seed + Math.floor(time * 32);

        ctx.strokeStyle = 'rgba(102, 244, 255, 0.65)';
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        this.strokeJaggedLightning(ctx, tailX, tailY, tipX, tipY, 6, 8, seed);
        ctx.strokeStyle = '#74f5ff';
        ctx.lineWidth = 6.5;
        this.strokeJaggedLightning(ctx, tailX, tailY, tipX, tipY, 6, 6, seed);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        this.strokeJaggedLightning(ctx, tailX, tailY, tipX, tipY, 6, 4, seed);
      } else {
        // Flying blazing straight Lightning Spear!
        const tailX = spear.x - Math.cos(spear.angle) * spear.length;
        const tailY = spear.y - Math.sin(spear.angle) * spear.length;
        const seed = spear.seed + Math.floor(time * 36);

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Wide cyan electric aura trail
        ctx.strokeStyle = 'rgba(84, 238, 255, 0.55)';
        ctx.lineWidth = 22;
        this.strokeJaggedLightning(ctx, tailX, tailY, spear.x, spear.y, 7, 9, seed);

        // Dark comic ink outline
        ctx.strokeStyle = inkColor;
        ctx.lineWidth = 13;
        this.strokeJaggedLightning(ctx, tailX, tailY, spear.x, spear.y, 7, 8, seed);

        // Blazing cyan shaft
        ctx.strokeStyle = '#6cf4ff';
        ctx.lineWidth = 8.5;
        this.strokeJaggedLightning(ctx, tailX, tailY, spear.x, spear.y, 7, 8, seed);

        // White-hot core
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.8;
        this.strokeJaggedLightning(ctx, tailX, tailY, spear.x, spear.y, 7, 5, seed);

        // Sharp glowing golden-white lightning spearhead at the leading tip!
        ctx.translate(spear.x, spear.y);
        ctx.rotate(spear.angle);
        ctx.fillStyle = '#fff9c4';
        ctx.strokeStyle = inkColor;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(18, 0);
        ctx.lineTo(-8, -9);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-8, 9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawThorBifrostBeam(
    ctx: CanvasRenderingContext2D,
    thor: ThorRenderState,
    inkColor: string,
    time: number
  ): void {
    const beam = thor.bifrostBeam;
    if (!beam.active) return;

    const beamLen = 1150;
    const halfH = beam.height * 0.5;

    ctx.save();
    // Anchor directly at Mjölnir's hammer head and rotate along Mjölnir's live guided aim angle!
    ctx.translate(beam.originX, beam.originY);
    ctx.rotate(beam.angle);

    if (beam.phase === 'telegraph') {
      const prog = Math.min(1, beam.timer / Math.max(0.01, beam.duration));
      const pulse = 0.5 + 0.5 * Math.sin(time * 26);

      // Shimmering rainbow Bifrost warning strip shooting straight out of Mjölnir!
      const warnGrad = ctx.createLinearGradient(0, -halfH, 0, halfH);
      warnGrad.addColorStop(0, `rgba(255, 88, 110, ${0.18 + prog * 0.18})`);
      warnGrad.addColorStop(0.25, `rgba(255, 220, 82, ${0.22 + prog * 0.2})`);
      warnGrad.addColorStop(0.5, `rgba(98, 245, 255, ${0.28 + prog * 0.24})`);
      warnGrad.addColorStop(0.75, `rgba(130, 140, 255, ${0.22 + prog * 0.2})`);
      warnGrad.addColorStop(1, `rgba(210, 105, 255, ${0.18 + prog * 0.18})`);
      ctx.fillStyle = warnGrad;
      ctx.fillRect(0, -halfH, beamLen, beam.height);

      // Dashed crisp boundary lines
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.5 + pulse * 0.45})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.moveTo(0, -halfH);
      ctx.lineTo(beamLen, -halfH);
      ctx.moveTo(0, halfH);
      ctx.lineTo(beamLen, halfH);
      ctx.stroke();
      ctx.setLineDash([]);

      // Charging prism star right on Mjölnir's head
      const flareR = 18 + prog * 30;
      const fg = ctx.createRadialGradient(0, 0, 2, 0, 0, flareR);
      fg.addColorStop(0, '#ffffff');
      fg.addColorStop(0.5, 'rgba(110, 244, 255, 0.85)');
      fg.addColorStop(1, 'rgba(180, 90, 255, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, flareR, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const alpha =
        beam.phase === 'firing'
          ? 1
          : Math.max(0, 1 - beam.timer / Math.max(0.01, beam.duration));
      const wobble = Math.sin(time * 42) * 3.5;
      const curHalfH = (halfH + wobble) * alpha;

      ctx.globalAlpha = alpha;
      // Outer Bifrost rainbow glow
      const glowGrad = ctx.createLinearGradient(0, -curHalfH * 1.65, 0, curHalfH * 1.65);
      glowGrad.addColorStop(0, 'rgba(255, 80, 120, 0)');
      glowGrad.addColorStop(0.22, 'rgba(255, 92, 118, 0.58)');
      glowGrad.addColorStop(0.38, 'rgba(255, 224, 92, 0.76)');
      glowGrad.addColorStop(0.5, 'rgba(110, 248, 255, 0.96)');
      glowGrad.addColorStop(0.62, 'rgba(120, 145, 255, 0.76)');
      glowGrad.addColorStop(0.78, 'rgba(206, 108, 255, 0.58)');
      glowGrad.addColorStop(1, 'rgba(180, 80, 255, 0)');
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, -curHalfH * 1.65, beamLen, curHalfH * 3.3);

      // Crisp dark ink comic edges
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(0, -curHalfH);
      ctx.lineTo(beamLen, -curHalfH);
      ctx.moveTo(0, curHalfH);
      ctx.lineTo(beamLen, curHalfH);
      ctx.stroke();

      // Blinding white inner prism core
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, -curHalfH * 0.42, beamLen, curHalfH * 0.84);

      // Jagged electric cyan arcs racing straight out from Mjölnir along the Bifrost beam!
      const seed = Math.floor(time * 30);
      ctx.strokeStyle = '#74f5ff';
      ctx.lineWidth = 3.2;
      this.strokeJaggedLightning(ctx, 0, -curHalfH * 0.75, beamLen, -curHalfH * 0.75, 16, 7, seed);
      this.strokeJaggedLightning(ctx, 0, curHalfH * 0.75, beamLen, curHalfH * 0.75, 16, 7, seed + 11);

      // Blazing origin blast flare directly on Mjölnir's hammer head!
      const og = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
      og.addColorStop(0, '#ffffff');
      og.addColorStop(0.45, 'rgba(110, 245, 255, 0.92)');
      og.addColorStop(1, 'rgba(180, 110, 255, 0)');
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(0, 0, 46, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawParticle(ctx: CanvasRenderingContext2D, pt: Particle, ink: string): void {
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rotation);

    if (pt.shape === 'ring') {
      const r = pt.maxSize * (1.35 - alpha * 0.9);
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 4 * alpha;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (pt.shape === 'star') {
      ctx.fillStyle = pt.color;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? pt.size : pt.size * 0.4;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      if (pt.outline) ctx.stroke();
    } else if (pt.shape === 'bubble') {
      const r = Math.max(1.5, pt.size * (0.75 + 0.35 * (1 - alpha)));
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = alpha * 0.52;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = alpha * 0.92;
      ctx.strokeStyle = pt.outline ? ink : pt.color;
      ctx.lineWidth = Math.max(1.4, r * 0.22);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      // Glossy specular bubble highlight dot
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-r * 0.32, -r * 0.32, Math.max(1, r * 0.25), 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.shape === 'debris') {
      ctx.fillStyle = pt.color;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.8);
      ctx.strokeRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.8);
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1, pt.size * (pt.shape === 'smoke' ? 1.5 - alpha * 0.5 : alpha)), 0, Math.PI * 2);
      ctx.fill();
      if (pt.outline) {
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawFloatingText(ctx: CanvasRenderingContext2D, ft: FloatingText, ink: string): void {
    const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(ft.x, ft.y);
    ctx.scale(ft.scale, ft.scale);
    ctx.font = 'bold 22px Bangers, Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = ink;
    ctx.strokeText(ft.text, 0, 0);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, 0, 0);
    ctx.restore();
  }

  private drawBanner(ctx: CanvasRenderingContext2D, text: string, timer: number, ink: string): void {
    const pop = Math.min(1, timer * 3.5);
    const scale = 0.85 + Math.sin(pop * Math.PI * 0.5) * 0.25;
    const isPhaseBanner =
      text.includes('PHASE 2') ||
      text.includes('AWAKENING') ||
      text.includes('SPIRIT') ||
      text.includes('ABYSS') ||
      text.includes('WRATH');

    ctx.save();
    if (isPhaseBanner) {
      // Shifted cleanly to the upper-right so the moon, lantern beam, and boss transformation stay unobstructed
      ctx.translate(VIRTUAL_WIDTH - 28, VIRTUAL_HEIGHT * 0.21);
      ctx.scale(scale, scale);
      ctx.globalAlpha = Math.min(1, timer * 2.2);
      ctx.font = 'bold 42px Bangers, Fredoka, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 8;
    } else {
      ctx.translate(VIRTUAL_WIDTH / 2, VIRTUAL_HEIGHT * 0.34);
      ctx.scale(scale, scale);
      ctx.globalAlpha = Math.min(1, timer * 2.2);
      ctx.font = 'bold 64px Bangers, Fredoka, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 10;
    }
    ctx.strokeStyle = ink;
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = '#ffe55c';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  private drawVintageFrame(ctx: CanvasRenderingContext2D, time: number): void {
    ctx.save();
    // Subtle corner vignette
    const rad = ctx.createRadialGradient(
      VIRTUAL_WIDTH / 2,
      VIRTUAL_HEIGHT / 2,
      VIRTUAL_HEIGHT * 0.45,
      VIRTUAL_WIDTH / 2,
      VIRTUAL_HEIGHT / 2,
      VIRTUAL_WIDTH * 0.65
    );
    rad.addColorStop(0, 'rgba(0,0,0,0)');
    rad.addColorStop(1, 'rgba(18, 10, 4, 0.28)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);

    // Subtle film dust specks (2 tiny flickers per frame for authentic 1930s reel charm)
    ctx.fillStyle = 'rgba(255, 245, 220, 0.12)';
    const speckX = ((Math.floor(time * 24) * 313) % VIRTUAL_WIDTH);
    const speckY = ((Math.floor(time * 24) * 197) % VIRTUAL_HEIGHT);
    ctx.fillRect(speckX, speckY, 2, 2);

    // Subtle comic panel border (thin edge so full-bleed mobile viewport blends cleanly)
    ctx.strokeStyle = 'rgba(27, 17, 10, 0.48)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, VIRTUAL_WIDTH - 3, VIRTUAL_HEIGHT - 3);
    ctx.restore();
  }
}
