import {
  BeamHazard,
  BossConfig,
  BossState,
  FloatingText,
  Particle,
  PharaohRenderState,
  PharaohSpritePose,
  PillarObstacle,
  PillarSegment,
  PlayerState,
  PowerUpOrb,
  PowerUpType,
  Projectile,
  RiderAnimPose,
  RocketHandEntity,
  SpinningBlade,
  SUPER_MAX_CHARGE,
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
  private kitsuneBodySprite: HTMLImageElement | null = null;
  private kitsuneBodyFlashCanvas: HTMLCanvasElement | null = null;
  private playerDragonSprite: HTMLImageElement | null = null;
  private playerDragonFlashCanvas: HTMLCanvasElement | null = null;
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
    this.loadPlayerSprite();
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

  private loadKitsuneSprites(): void {
    if (typeof Image === 'undefined') return;

    const img = new Image();
    img.src = '/sprites/kitsune-body.png';
    img.onload = () => {
      this.kitsuneBodySprite = img;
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
          this.kitsuneBodyFlashCanvas = off;
        }
      }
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

  public render(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
    const { boss, player } = state;
    const palette = boss.config.palette;

    ctx.save();
    ctx.translate(state.shakeX, state.shakeY);

    // 1. Sky & Parallax World
    this.drawSkyAndCelestial(ctx, boss.config, state.time, state.pharaoh);
    this.drawClouds(ctx, boss.config, state.scrollDistance, state.pharaoh);
    this.drawParallaxLayers(ctx, boss.config, state.scrollDistance, state.time);

    // 1.5. Pharaoh Solar Absorption energy beams (background sun -> boss personal sun)
    if (state.pharaoh && state.pharaoh.absorptionBeamIntensity > 0.01) {
      this.drawSolarAbsorptionBeams(ctx, boss, state.pharaoh, state.time);
    }

    // 2. Boss (anchored right side, behind pillars/foreground hazards for depth)
    this.drawBoss(ctx, boss, state.time, state.pharaoh);

    // 2.5. Idle floating Pharaoh Rocket Hands behind/beside boss
    if (state.pharaoh) {
      this.drawPharaohRocketHands(ctx, state.pharaoh, palette.ink, state.time, true);
    }

    // 3. Beams (telegraph warnings & active beams)
    for (let i = 0; i < state.beams.length; i++) {
      const b = state.beams[i];
      if (b.active) this.drawBeam(ctx, b, palette.ink, state.time);
    }

    // 4. Modular Stacked Obelisk Pillars
    for (let i = 0; i < state.pillars.length; i++) {
      const p = state.pillars[i];
      if (p.active) this.drawPillar(ctx, p, boss.config, state.time);
    }

    // 5. Spinning Blades
    for (let i = 0; i < state.blades.length; i++) {
      const blade = state.blades[i];
      if (blade.active) this.drawBlade(ctx, blade, palette.ink);
    }

    // 5.5. Active Pharaoh Aiming & Flying Rocket Hands (in front of pillars for crisp readability)
    if (state.pharaoh) {
      this.drawPharaohRocketHands(ctx, state.pharaoh, palette.ink, state.time, false);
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
    this.drawPlayer(ctx, player, palette.ink, state.time);

    // 8. Projectiles
    for (let i = 0; i < state.projectiles.length; i++) {
      const proj = state.projectiles[i];
      if (proj.active) this.drawProjectile(ctx, proj);
    }

    // 9. Scrolling Foreground Ground
    this.drawForegroundGround(ctx, boss.config, state.scrollDistance);

    // 10. Particles
    for (let i = 0; i < state.particles.length; i++) {
      const pt = state.particles[i];
      if (pt.active) this.drawParticle(ctx, pt, palette.ink);
    }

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

    // Subtle dim eclipse ring remaining in the sky after solar absorption
    if (eclipseRingAlpha > 0.01) {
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

    // Night stars for darker themes
    if (cfg.slug === 'moon_jester' || cfg.slug === 'clockwork_owl' || cfg.slug === 'kraken_jazz') {
      ctx.restore();
      ctx.save();
      ctx.fillStyle = '#fff9d6';
      for (let i = 0; i < 18; i++) {
        const sx = ((i * 197 + 43) % (VIRTUAL_WIDTH - 40)) + 20;
        const sy = ((i * 89 + 21) % 210) + 18;
        const twinkle = 0.5 + 0.5 * Math.sin(time * 3 + i * 1.7);
        const r = 1.8 + twinkle * 2.2;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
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
    pharaoh: PharaohRenderState | null
  ): void {
    if (cfg.slug === 'kitsune') {
      this.drawKitsuneMoonlitClouds(ctx, scroll);
      return;
    }
    const p = cfg.palette;
    const dusk = pharaoh ? pharaoh.skyDuskFactor : 0;
    const cloudSpeed = scroll * 0.14;
    const spacing = 260;

    ctx.save();
    ctx.fillStyle =
      dusk > 0.01
        ? lerpHexColor('#fff8e8', '#d97b54', dusk * 0.72)
        : 'rgba(255, 248, 232, 0.85)';
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 3;

    for (let i = -1; i < 6; i++) {
      const x = ((i * spacing - (cloudSpeed % spacing)) + spacing * 6) % (spacing * 5) - 120;
      const y = 78 + (i % 3) * 44;
      const scale = 0.85 + (i % 2) * 0.22;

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
    time: number
  ): void {
    if (cfg.slug === 'kitsune') {
      this.drawKitsuneForestParallax(ctx, scroll, time);
      return;
    }
    const p = cfg.palette;
    const baseY = VIRTUAL_HEIGHT - GROUND_HEIGHT;

    // Far silhouette layer (0.22x speed)
    const farSpan = 320;
    const farOffset = (scroll * 0.22) % farSpan;
    ctx.save();
    ctx.fillStyle = p.farLayer;
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.moveTo(-farSpan, baseY + 10);
    for (let i = -1; i <= 5; i++) {
      const x = i * farSpan - farOffset;
      if (cfg.slug === 'pharaoh_pillar') {
        // Grand desert pyramids!
        ctx.lineTo(x + 20, baseY - 24);
        ctx.lineTo(x + 110, baseY - 170);
        ctx.lineTo(x + 205, baseY - 22);
        ctx.lineTo(x + 255, baseY - 115);
        ctx.lineTo(x + 315, baseY - 18);
      } else if (cfg.slug === 'saloon_cactus') {
        // Flat-top desert mesas
        ctx.lineTo(x + 20, baseY - 20);
        ctx.lineTo(x + 55, baseY - 140);
        ctx.lineTo(x + 165, baseY - 140);
        ctx.lineTo(x + 200, baseY - 28);
        ctx.lineTo(x + 245, baseY - 95);
        ctx.lineTo(x + 295, baseY - 95);
        ctx.lineTo(x + 320, baseY - 20);
      } else if (cfg.slug === 'clockwork_owl') {
        // Gothic Victorian clock towers & spires
        ctx.lineTo(x + 40, baseY - 30);
        ctx.lineTo(x + 40, baseY - 145);
        ctx.lineTo(x + 75, baseY - 190);
        ctx.lineTo(x + 110, baseY - 145);
        ctx.lineTo(x + 110, baseY - 40);
        ctx.lineTo(x + 200, baseY - 40);
        ctx.lineTo(x + 200, baseY - 120);
        ctx.lineTo(x + 260, baseY - 120);
        ctx.lineTo(x + 260, baseY - 30);
      } else if (cfg.slug === 'volcano_chef') {
        // Jagged volcanic calderas
        ctx.lineTo(x + 30, baseY - 35);
        ctx.lineTo(x + 100, baseY - 165);
        ctx.lineTo(x + 135, baseY - 150);
        ctx.lineTo(x + 165, baseY - 165);
        ctx.lineTo(x + 240, baseY - 35);
        ctx.lineTo(x + 285, baseY - 105);
        ctx.lineTo(x + 320, baseY - 30);
      } else {
        // Rolling cartoon hills / circus tents / harbor skyline
        ctx.quadraticCurveTo(x + 80, baseY - 145, x + 160, baseY - 45);
        ctx.quadraticCurveTo(x + 240, baseY - 125, x + 320, baseY - 35);
      }
    }
    ctx.lineTo(VIRTUAL_WIDTH + farSpan, baseY + 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mid rolling dunes / hills (0.48x speed)
    const midSpan = 260;
    const midOffset = (scroll * 0.48) % midSpan;
    ctx.fillStyle = p.midLayer;
    ctx.beginPath();
    ctx.moveTo(-midSpan, baseY + 10);
    for (let i = -1; i <= 6; i++) {
      const x = i * midSpan - midOffset;
      ctx.quadraticCurveTo(x + midSpan * 0.5, baseY - 82, x + midSpan, baseY - 18);
    }
    ctx.lineTo(VIRTUAL_WIDTH + midSpan, baseY + 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Iconic mid-ground props (obelisks & palms for Pharaoh Pillar, cacti for Saloon, etc.)
    const propSpan = 220;
    const propOffset = (scroll * 0.65) % propSpan;
    for (let i = -1; i <= 6; i++) {
      const px = i * propSpan - propOffset;
      this.drawMidProp(ctx, cfg, px, baseY - 14);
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
    } else if (cfg.slug === 'saloon_cactus') {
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

  private drawForegroundGround(ctx: CanvasRenderingContext2D, cfg: BossConfig, scroll: number): void {
    if (cfg.slug === 'kitsune') {
      this.drawKitsuneRockyCliffGround(ctx, cfg.palette.ink, scroll);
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

  private drawBlade(ctx: CanvasRenderingContext2D, blade: SpinningBlade, ink: string): void {
    ctx.save();
    ctx.translate(blade.x, blade.y);

    // Subtle motion swoosh ring
    ctx.beginPath();
    ctx.arc(0, 0, blade.radius + 5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 250, 210, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.rotate(blade.rotation);
    ctx.fillStyle = blade.color;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;

    if (blade.style === 'chakram') {
      // 8-toothed Golden Chakram / Solar Blade buzzsaw!
      const teeth = 8;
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

      // Inner turquoise jewel
      ctx.fillStyle = '#2ff5e1';
      ctx.beginPath();
      ctx.arc(0, 0, blade.radius * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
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
      // Swirling 3-tail sakura-magenta kitsune foxfire pinwheel (tomoe spirit-fire)
      for (let b = 0; b < 3; b++) {
        ctx.save();
        ctx.rotate((b * Math.PI * 2) / 3);
        ctx.fillStyle = '#ff6cd8';
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.quadraticCurveTo(blade.radius * 0.72, -blade.radius * 0.52, blade.radius * 1.05, 0);
        ctx.quadraticCurveTo(blade.radius * 0.56, blade.radius * 0.42, 0, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#fff5fc';
      ctx.beginPath();
      ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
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
    const startX = player.x + 28;
    const beamH = 56 + Math.sin(time * 60) * 8;

    // Outer ink casing
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.roundRect(startX, player.y - beamH / 2 - 5, VIRTUAL_WIDTH - startX, beamH + 10, 26);
    ctx.fill();

    // Vibrant golden-cyan super beam gradient
    const grad = ctx.createLinearGradient(0, player.y - beamH / 2, 0, player.y + beamH / 2);
    grad.addColorStop(0, '#ff8c2b');
    grad.addColorStop(0.25, '#ffe852');
    grad.addColorStop(0.5, '#ffffff');
    grad.addColorStop(0.75, '#4ef7ff');
    grad.addColorStop(1, '#3b7aff');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(startX, player.y - beamH / 2, VIRTUAL_WIDTH - startX, beamH, 22);
    ctx.fill();

    // Starburst origin flare at nose
    ctx.translate(startX + 4, player.y);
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

  private drawPlayer(ctx: CanvasRenderingContext2D, player: PlayerState, ink: string, time: number): void {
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
      this.drawAnimatedDragonRider(ctx, player, ink, time, hitWhite);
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
    hitWhite: boolean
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
      // Crisp 1930s pea-shooter dart / teardrop bullet
      ctx.beginPath();
      ctx.ellipse(0, 0, proj.radius * 1.65, proj.radius * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // White hot nose highlight
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(proj.radius * 0.45, -1, proj.radius * 0.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (proj.shape === 'scarab') {
      // Glowing Egyptian scarab / solar dart
      ctx.beginPath();
      ctx.ellipse(0, 0, proj.radius * 1.25, proj.radius * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-proj.radius * 0.8, 0);
      ctx.lineTo(proj.radius * 0.8, 0);
      ctx.stroke();
      ctx.fillStyle = '#fff9c4';
      ctx.beginPath();
      ctx.arc(-2, -2, proj.radius * 0.32, 0, Math.PI * 2);
      ctx.fill();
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
    time: number
  ): void {
    const startX = 240;
    const startY = 132;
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
    pharaoh: PharaohRenderState | null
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
      this.drawKitsuneAmbientWisps(ctx, boss, time);
    }

    ctx.save();
    const shakeX = boss.defeated ? (Math.random() - 0.5) * 14 : boss.hitFlashTimer > 0 ? (Math.random() - 0.5) * 4 : 0;
    const shakeY = boss.defeated ? (Math.random() - 0.5) * 14 : 0;
    const effOffsetY = cfg.slug === 'kitsune' ? Math.max(-14, Math.min(8, boss.poseOffsetY * 0.45)) : boss.poseOffsetY;
    const effRotation = cfg.slug === 'kitsune' ? boss.poseRotation * 0.45 : boss.poseRotation;
    ctx.translate(boss.x + shakeX + boss.poseOffsetX, boss.y + shakeY + effOffsetY);

    const bossScale = cfg.slug === 'pharaoh_pillar' && pharaoh ? pharaoh.bossScale : 1;
    ctx.rotate(effRotation);
    ctx.scale(bossScale * boss.poseScaleX, bossScale * boss.poseScaleY);

    // Subtle enrage aura
    if (boss.enraged && !boss.defeated) {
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
        this.drawKitsuneBoss(ctx, boss, time, flash);
        break;
      case 'clockwork_owl':
        this.drawClockworkOwlBoss(ctx, boss, time, flash);
        break;
      case 'saloon_cactus':
        this.drawSaloonCactusBoss(ctx, boss, time, flash);
        break;
      case 'kraken_jazz':
        this.drawKrakenJazzBoss(ctx, boss, time, flash);
        break;
      case 'volcano_chef':
        this.drawVolcanoChefBoss(ctx, boss, time, flash);
        break;
      case 'moon_jester':
        this.drawMoonJesterBoss(ctx, boss, time, flash);
        break;
    }

    // Pulsing weak-point indicator ring so player clearly spots the crit zone (auto-scales with bossScale!)
    if (!boss.defeated && (!pharaoh || pharaoh.phaseState !== 'PHASE2_ABSORB')) {
      const wp = cfg.weakPointOffset;
      const wpPulse = 0.5 + 0.5 * Math.sin(time * 9);
      ctx.save();
      ctx.translate(wp.x, wp.y);
      ctx.strokeStyle = boss.weakPointFlashTimer > 0 ? '#ffffff' : p.bossWeakPoint;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.55 + wpPulse * 0.35;
      ctx.beginPath();
      ctx.arc(0, 0, wp.radius * (0.85 + wpPulse * 0.14), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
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
    if (!flash && (spritePose === 'beam' || spritePose === 'roar')) {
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

      if (flash && flashCanvas) {
        ctx.drawImage(flashCanvas, spec.dx, spec.dy, spec.drawW, spec.drawH);
      } else {
        ctx.drawImage(spriteImg, spec.dx, spec.dy, spec.drawW, spec.drawH);
      }

      // 3. POSE-SPECIFIC 1930s CARTOON ACTION VFX OVERLAYS!
      if (!flash) {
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
    const gold = flash ? '#ffffff' : p.bossPrimary;
    const obsidian = flash ? '#eef2ff' : '#1b263d';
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
    ctx.fillStyle = flash ? '#ffffff' : '#161f38';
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
    ctx.fillStyle = flash ? '#ffffff' : '#263761';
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
    ctx.strokeStyle = flash ? '#ffffff' : '#f5b83d';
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

    ctx.strokeStyle = flash ? '#ffffff' : '#ffe58f';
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
  private drawKitsuneBoss(ctx: CanvasRenderingContext2D, boss: BossState, time: number, flash: boolean): void {
    const attacking = boss.pose !== 'idle';

    // Subtle mystic sakura-magenta spirit aura behind Kitsune when attacking or enraged
    if (!flash && (attacking || boss.enraged)) {
      const pulse = 0.55 + 0.45 * Math.sin(time * 16);
      ctx.save();
      const auraR = 175 + pulse * 24;
      const grad = ctx.createRadialGradient(-10, -25, 25, -10, -25, auraR);
      grad.addColorStop(0, `rgba(255, 120, 224, ${0.32 + pulse * 0.18})`);
      grad.addColorStop(0.55, `rgba(218, 72, 205, ${0.15 + pulse * 0.1})`);
      grad.addColorStop(1, 'rgba(140, 40, 180, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(-10, -25, auraR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Paw-anchored gentle breathing so Kitsune stays seated firmly on the stone shrine pedestal
    const breath = Math.sin(time * 2.4) * 0.012;
    const drawW = 365;
    const drawH = 384;
    const dx = -172;
    const dy = -205;
    const pivotY = 170; // Bottom paw contact plane

    ctx.save();
    ctx.translate(0, pivotY);
    ctx.scale(1 - breath * 0.65, 1 + breath);
    ctx.translate(0, -pivotY);

    if (this.kitsuneBodySprite) {
      if (flash && this.kitsuneBodyFlashCanvas) {
        ctx.drawImage(this.kitsuneBodyFlashCanvas, dx, dy, drawW, drawH);
      } else {
        ctx.drawImage(this.kitsuneBodySprite, dx, dy, drawW, drawH);
      }
    } else {
      // Lightweight fallback silhouette while sprite loads
      ctx.fillStyle = flash ? '#ffffff' : boss.config.palette.bossPrimary;
      ctx.beginPath();
      ctx.ellipse(0, 10, 95, 145, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Glowing magenta fox-eye shimmer (intensifies during attacks!)
    if (!flash) {
      const wp = boss.config.weakPointOffset;
      const eyePulse = 0.6 + 0.4 * Math.sin(time * (attacking ? 18 : 5));
      const eyeGlowR = attacking ? 20 + eyePulse * 8 : 11 + eyePulse * 4;
      const eyeGrad = ctx.createRadialGradient(wp.x, wp.y, 1, wp.x, wp.y, eyeGlowR);
      eyeGrad.addColorStop(0, `rgba(255, 220, 250, ${attacking ? 0.85 : 0.45})`);
      eyeGrad.addColorStop(0.45, `rgba(255, 76, 212, ${attacking ? 0.55 : 0.28})`);
      eyeGrad.addColorStop(1, 'rgba(255, 60, 200, 0)');
      ctx.fillStyle = eyeGrad;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, eyeGlowR, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawClockworkOwlBoss(ctx: CanvasRenderingContext2D, boss: BossState, time: number, flash: boolean): void {
    const p = boss.config.palette;
    const brass = flash ? '#ffffff' : p.bossPrimary;
    const dark = flash ? '#ffffff' : p.bossSecondary;
    const trim = flash ? '#ffffff' : p.bossTrim;
    const wp = boss.config.weakPointOffset;

    // Flapping mechanical wing (flaps vigorously on attacks!)
    const owlActive = boss.pose !== 'idle';
    const flap = Math.sin(time * (owlActive ? 18 : 6)) * (owlActive ? 0.55 : 0.28);
    ctx.save();
    ctx.translate(45, -10);
    ctx.rotate(flap);
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.ellipse(42, 0, 56, 26, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Owl torso
    ctx.fillStyle = brass;
    ctx.beginPath();
    ctx.ellipse(0, 8, 86, 128, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Swinging clock pendulum on belly
    const swing = Math.sin(time * 4.5) * 26;
    ctx.strokeStyle = trim;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-10, 20);
    ctx.lineTo(-10 + swing, 108);
    ctx.stroke();
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 4;
    ctx.fillStyle = trim;
    ctx.beginPath();
    ctx.arc(-10 + swing, 110, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Ear tufts
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-58, -88);
    ctx.lineTo(-82, -142);
    ctx.lineTo(-22, -110);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing Clock-Face Eye WEAK POINT
    ctx.fillStyle = boss.weakPointFlashTimer > 0 ? '#ffffff' : p.bossWeakPoint;
    ctx.beginPath();
    ctx.arc(wp.x, wp.y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Spinning clock hands
    ctx.beginPath();
    ctx.moveTo(wp.x, wp.y);
    ctx.lineTo(wp.x + Math.cos(time * 5) * 18, wp.y + Math.sin(time * 5) * 18);
    ctx.moveTo(wp.x, wp.y);
    ctx.lineTo(wp.x + Math.cos(time * 1.2) * 12, wp.y + Math.sin(time * 1.2) * 12);
    ctx.stroke();

    // Brass beak (snaps wide open during volleys, beam & roar!)
    const beakOpen =
      boss.pose === 'roar' || boss.pose === 'beam_fire' || boss.pose === 'volley_strike'
        ? 14
        : boss.mouthOpenAmount * 12;
    ctx.fillStyle = trim;
    ctx.beginPath();
    ctx.moveTo(-66, -24);
    ctx.lineTo(-98, -12 - beakOpen * 0.45);
    ctx.lineTo(-64, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-66, -6);
    ctx.lineTo(-94, 4 + beakOpen * 0.65);
    ctx.lineTo(-62, 8 + beakOpen * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  private drawSaloonCactusBoss(ctx: CanvasRenderingContext2D, boss: BossState, time: number, flash: boolean): void {
    const p = boss.config.palette;
    const green = flash ? '#ffffff' : p.bossPrimary;
    const red = flash ? '#ffffff' : p.bossSecondary;
    const gold = flash ? '#ffffff' : p.bossTrim;
    const wp = boss.config.weakPointOffset;

    // Cactus arm holding revolver (thrusts forward with recoil on attack!)
    const armThrust =
      boss.pose === 'volley_strike' || boss.pose === 'summon_blade' || boss.pose === 'summon_pillar'
        ? -26
        : boss.pose === 'volley_windup'
          ? 14
          : 0;
    const aim = Math.sin(time * 4) * 12 + (boss.pose === 'mortar_launch' ? -24 : 0);
    ctx.fillStyle = green;
    ctx.beginPath();
    ctx.roundRect(-114 + armThrust, -20 + aim, 58, 34, 14);
    ctx.fill();
    ctx.stroke();
    if (boss.pose === 'volley_strike' && !flash) {
      ctx.fillStyle = '#fff599';
      ctx.beginPath();
      ctx.arc(-122 + armThrust, -3 + aim, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Main tall Saguaro trunk
    ctx.beginPath();
    ctx.roundRect(-58, -108, 126, 250, 56);
    ctx.fill();
    ctx.stroke();

    // Bandana
    ctx.fillStyle = red;
    ctx.beginPath();
    ctx.moveTo(-60, 14);
    ctx.lineTo(66, 14);
    ctx.lineTo(0, 74);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Giant Sombrero (pops up excitedly on roar & mortar launch!)
    const hatLift = boss.pose === 'roar' || boss.pose === 'mortar_launch' ? -22 : 0;
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.ellipse(4, -104 + hatLift, 108, 26, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = red;
    ctx.beginPath();
    ctx.arc(4, -108 + hatLift, 48, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing Pink Cactus-Blossom WEAK POINT
    ctx.fillStyle = boss.weakPointFlashTimer > 0 ? '#ffffff' : p.bossWeakPoint;
    ctx.beginPath();
    ctx.arc(wp.x, wp.y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Angry outlaw eyes
    ctx.fillStyle = '#fff9e6';
    ctx.beginPath();
    ctx.ellipse(-28, -14, 16, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p.ink;
    ctx.beginPath();
    ctx.arc(-33, -14, 6.5, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawKrakenJazzBoss(ctx: CanvasRenderingContext2D, boss: BossState, time: number, flash: boolean): void {
    const p = boss.config.palette;
    const purple = flash ? '#ffffff' : p.bossPrimary;
    const gold = flash ? '#ffffff' : p.bossSecondary;
    const cream = flash ? '#ffffff' : p.bossTrim;
    const wp = boss.config.weakPointOffset;

    // Undulating tentacles
    ctx.fillStyle = purple;
    for (let t = 0; t < 4; t++) {
      const wave = Math.sin(time * 5 + t * 1.4) * 16;
      ctx.beginPath();
      ctx.moveTo(-36 + t * 24, 52);
      ctx.quadraticCurveTo(-90 + t * 16, 94 + wave, -108 + t * 22, 138 - wave * 0.5);
      ctx.lineWidth = 18;
      ctx.strokeStyle = p.ink;
      ctx.stroke();
      ctx.lineWidth = 11;
      ctx.strokeStyle = purple;
      ctx.stroke();
    }
    ctx.lineWidth = 4;
    ctx.strokeStyle = p.ink;

    // Bulbous octopus head
    ctx.fillStyle = purple;
    ctx.beginPath();
    ctx.ellipse(6, -24, 88, 96, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Brass trumpet snout (flares wide on volley/roar!)
    const hornFlare =
      boss.pose === 'volley_strike' || boss.pose === 'roar' ? 16 : boss.pose === 'volley_windup' ? -6 : 0;
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(-66, 8);
    ctx.lineTo(-116 - hornFlare * 0.7, -12 - hornFlare);
    ctx.lineTo(-116 - hornFlare * 0.7, 36 + hornFlare);
    ctx.lineTo(-66, 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dapper jazz top hat
    ctx.fillStyle = '#1b1626';
    ctx.beginPath();
    ctx.roundRect(-48, -148, 98, 44, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = gold;
    ctx.fillRect(-46, -114, 94, 12);
    ctx.strokeRect(-46, -114, 94, 12);

    // Golden Conductor Star WEAK POINT
    ctx.fillStyle = boss.weakPointFlashTimer > 0 ? '#ffffff' : p.bossWeakPoint;
    ctx.beginPath();
    ctx.arc(wp.x, wp.y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tuxedo bow-tie
    ctx.fillStyle = cream;
    ctx.beginPath();
    ctx.moveTo(-18, 66);
    ctx.lineTo(-42, 52);
    ctx.lineTo(-42, 80);
    ctx.closePath();
    ctx.moveTo(-18, 66);
    ctx.lineTo(6, 52);
    ctx.lineTo(6, 80);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  private drawVolcanoChefBoss(ctx: CanvasRenderingContext2D, boss: BossState, time: number, flash: boolean): void {
    const p = boss.config.palette;
    const rock = flash ? '#ffffff' : p.bossPrimary;
    const white = flash ? '#ffffff' : p.bossSecondary;
    const lava = flash ? '#ffffff' : p.bossTrim;
    const wp = boss.config.weakPointOffset;

    // Volcano cone body
    ctx.fillStyle = rock;
    ctx.beginPath();
    ctx.moveTo(-94, 140);
    ctx.lineTo(-56, -78);
    ctx.lineTo(64, -78);
    ctx.lineTo(106, 140);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing lava rivers running down
    ctx.fillStyle = lava;
    ctx.beginPath();
    ctx.moveTo(-42, -78);
    ctx.quadraticCurveTo(-24, -10, -48, 64);
    ctx.lineTo(-22, 64);
    ctx.quadraticCurveTo(-4, -10, -14, -78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Giant puffy white Chef Toque hat (pops up like a boiling kettle lid on mortar/beam/roar!)
    const hatPop =
      boss.pose === 'mortar_launch' || boss.pose === 'beam_fire' || boss.pose === 'roar' ? -24 : 0;
    const puff = Math.sin(time * (hatPop !== 0 ? 18 : 5)) * (hatPop !== 0 ? 7 : 4) + hatPop;
    ctx.fillStyle = white;
    ctx.beginPath();
    ctx.arc(-32, -118 + puff, 32, 0, Math.PI * 2);
    ctx.arc(4, -132 + puff, 38, 0, Math.PI * 2);
    ctx.arc(42, -116 + puff, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-52, -102 + hatPop, 110, 28);
    ctx.strokeRect(-52, -102 + hatPop, 110, 28);

    // Molten Core WEAK POINT
    ctx.fillStyle = boss.weakPointFlashTimer > 0 ? '#ffffff' : p.bossWeakPoint;
    ctx.beginPath();
    ctx.arc(wp.x, wp.y, 23, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Fiery grinning mouth
    ctx.fillStyle = '#fff066';
    ctx.beginPath();
    ctx.arc(-10, 24, 34, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  private drawMoonJesterBoss(ctx: CanvasRenderingContext2D, boss: BossState, time: number, flash: boolean): void {
    const p = boss.config.palette;
    const moon = flash ? '#ffffff' : p.bossPrimary;
    const blue = flash ? '#ffffff' : p.bossSecondary;
    const pink = flash ? '#ffffff' : p.bossTrim;
    const wp = boss.config.weakPointOffset;

    // Giant Vintage Crescent Moon Silhouette!
    ctx.fillStyle = moon;
    ctx.beginPath();
    ctx.arc(10, 0, 126, 0.55, Math.PI * 1.45, true);
    ctx.quadraticCurveTo(-36, 0, 10 + Math.cos(0.55) * 126, Math.sin(0.55) * 126);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Jester bells hat
    const sway = Math.sin(time * 5.5) * 8;
    ctx.fillStyle = blue;
    ctx.beginPath();
    ctx.moveTo(-20, -114);
    ctx.quadraticCurveTo(-78, -162 + sway, -94, -124 + sway);
    ctx.quadraticCurveTo(-56, -122, -12, -98);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pink;
    ctx.beginPath();
    ctx.arc(-96, -122 + sway, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing Star-Pendant WEAK POINT
    ctx.fillStyle = boss.weakPointFlashTimer > 0 ? '#ffffff' : p.bossWeakPoint;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 + time * 1.5;
      const r = i % 2 === 0 ? 24 : 11;
      const px = wp.x + Math.cos(a) * r;
      const py = wp.y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mischievous cartoon moon eye & grin
    ctx.fillStyle = '#fffef0';
    ctx.beginPath();
    ctx.ellipse(-6, -34, 18, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p.ink;
    ctx.beginPath();
    ctx.arc(-12, -34, 7, 0.3, Math.PI * 1.85);
    ctx.lineTo(-12, -34);
    ctx.closePath();
    ctx.fill();

    // Wide theatrical grin (stretches wide on attacks & roar!)
    const grinR = boss.pose === 'roar' || boss.pose === 'volley_strike' || boss.pose === 'beam_fire' ? 40 : 32;
    ctx.fillStyle = '#fffef0';
    ctx.beginPath();
    ctx.arc(-8, 22, grinR, 0.15, Math.PI - 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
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
    ctx.save();
    ctx.translate(VIRTUAL_WIDTH / 2, VIRTUAL_HEIGHT * 0.34);
    ctx.scale(scale, scale);
    ctx.globalAlpha = Math.min(1, timer * 2.2);

    ctx.font = 'bold 64px Bangers, Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 10;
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

    // Bold comic panel inner frame
    ctx.strokeStyle = '#1b110a';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, VIRTUAL_WIDTH - 6, VIRTUAL_HEIGHT - 6);
    ctx.restore();
  }
}
