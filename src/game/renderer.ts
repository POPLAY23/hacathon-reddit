import {
  BeamHazard,
  BossConfig,
  BossState,
  FloatingText,
  Particle,
  PillarObstacle,
  PlayerState,
  Projectile,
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
  particles: Particle[];
  floatingTexts: FloatingText[];
}

const GROUND_HEIGHT = 44;

export class CartoonRenderer {
  public render(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
    const { boss, player } = state;
    const palette = boss.config.palette;

    ctx.save();
    ctx.translate(state.shakeX, state.shakeY);

    // 1. Sky & Parallax World
    this.drawSkyAndCelestial(ctx, boss.config, state.time);
    this.drawClouds(ctx, boss.config, state.scrollDistance);
    this.drawParallaxLayers(ctx, boss.config, state.scrollDistance);

    // 2. Boss (anchored right side, behind pillars/foreground hazards for depth)
    this.drawBoss(ctx, boss, state.time);

    // 3. Beams (telegraph warnings & active beams)
    for (let i = 0; i < state.beams.length; i++) {
      const b = state.beams[i];
      if (b.active) this.drawBeam(ctx, b, palette.ink, state.time);
    }

    // 4. Segmented Vertical Pillars
    for (let i = 0; i < state.pillars.length; i++) {
      const p = state.pillars[i];
      if (p.active) this.drawPillar(ctx, p, boss.config);
    }

    // 5. Spinning Blades
    for (let i = 0; i < state.blades.length; i++) {
      const blade = state.blades[i];
      if (blade.active) this.drawBlade(ctx, blade, palette.ink);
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

  private drawSkyAndCelestial(ctx: CanvasRenderingContext2D, cfg: BossConfig, time: number): void {
    const p = cfg.palette;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, VIRTUAL_HEIGHT);
    skyGrad.addColorStop(0, p.skyTop);
    skyGrad.addColorStop(0.55, p.skyMid);
    skyGrad.addColorStop(1, p.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-16, -16, VIRTUAL_WIDTH + 32, VIRTUAL_HEIGHT + 32);

    // Stylized 1930s sunburst / moon glow
    const sunX = 240;
    const sunY = 132;
    ctx.save();
    ctx.translate(sunX, sunY);

    // Rotating subtle cartoon sunbeams
    ctx.save();
    ctx.rotate(time * 0.08);
    ctx.fillStyle = p.celestialGlow;
    const rays = 12;
    for (let i = 0; i < rays; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      const a1 = (i / rays) * Math.PI * 2;
      const a2 = a1 + Math.PI / rays * 0.55;
      ctx.arc(0, 0, 320, a1, a2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Celestial disc
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fillStyle = p.celestial;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = p.ink;
    ctx.stroke();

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

  private drawClouds(ctx: CanvasRenderingContext2D, cfg: BossConfig, scroll: number): void {
    const p = cfg.palette;
    const cloudSpeed = scroll * 0.14;
    const spacing = 260;

    ctx.save();
    ctx.fillStyle = 'rgba(255, 248, 232, 0.85)';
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

  private drawParallaxLayers(ctx: CanvasRenderingContext2D, cfg: BossConfig, scroll: number): void {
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

  private drawPillar(ctx: CanvasRenderingContext2D, pillar: PillarObstacle, cfg: BossConfig): void {
    const p = cfg.palette;
    const x = pillar.x;
    const w = pillar.width;

    ctx.save();
    for (let i = 0; i < pillar.segments.length; i++) {
      const seg = pillar.segments[i];
      if (seg.destroyed) continue;

      const isDestructible = seg.destructible;
      const baseColor = seg.hitFlash > 0
        ? '#ffffff'
        : isDestructible
          ? p.destructibleColor
          : p.pillarMain;

      // Main block body
      ctx.fillStyle = baseColor;
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(x, seg.y, w, seg.height, isDestructible ? 6 : 3);
      ctx.fill();
      ctx.stroke();

      // Side bevel highlight + shadow for lush 1930s painted depth
      if (seg.hitFlash <= 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.fillRect(x + 4, seg.y + 4, 8, Math.max(0, seg.height - 8));
        ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
        ctx.fillRect(x + w - 11, seg.y + 4, 7, Math.max(0, seg.height - 8));
      }

      if (isDestructible) {
        // Clearly telegraphed cracked destructible sandstone/crate block!
        const hpRatio = seg.hp / seg.maxHp;
        ctx.strokeStyle = p.ink;
        ctx.lineWidth = 2.4;

        // Corner brackets + fracture lines
        const cx = x + w / 2;
        const cy = seg.y + seg.height / 2;
        ctx.beginPath();
        ctx.moveTo(x + 8, seg.y + 8);
        ctx.lineTo(cx - 4, cy - 2);
        ctx.lineTo(x + 12, seg.y + seg.height - 10);
        ctx.moveTo(x + w - 8, seg.y + 10);
        ctx.lineTo(cx + 3, cy + 4);
        ctx.lineTo(x + w - 12, seg.y + seg.height - 8);
        if (hpRatio < 0.65) {
          ctx.moveTo(cx - 14, cy);
          ctx.lineTo(cx + 15, cy - 6);
          ctx.moveTo(cx, seg.y + 6);
          ctx.lineTo(cx - 2, seg.y + seg.height - 6);
        }
        ctx.stroke();

        // Subtle glowing bullseye diamond indicating "shootable!"
        ctx.fillStyle = '#fff5cc';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 9);
        ctx.lineTo(cx + 9, cy);
        ctx.lineTo(cx, cy + 9);
        ctx.lineTo(cx - 9, cy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Carved decorative stone bands / hieroglyph trim on solid pillar
        ctx.fillStyle = p.pillarAccent;
        ctx.fillRect(x + 3, seg.y + 6, w - 6, 8);
        ctx.fillRect(x + 3, seg.y + seg.height - 14, w - 6, 8);

        // Decorative glyph dots/lines inside larger segments
        if (seg.height >= 72) {
          ctx.strokeStyle = p.pillarAccent;
          ctx.lineWidth = 2.5;
          const midY = seg.y + seg.height / 2;
          ctx.beginPath();
          ctx.rect(x + 12, midY - 12, w - 24, 24);
          ctx.stroke();
        }
      }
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

    if (blade.style === 'ankh') {
      // 4-pointed golden spinning Ankh / Sun-scarab buzzsaw!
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
    } else if (blade.style === 'propeller') {
      for (let b = 0; b < 3; b++) {
        ctx.save();
        ctx.rotate((b * Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.ellipse(blade.radius * 0.48, 0, blade.radius * 0.52, blade.radius * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#d93d32';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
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
    if (beam.warningTimer > 0) {
      // Pulsing cartoon telegraph danger strip!
      const pulse = 0.5 + 0.5 * Math.sin(time * 26);
      const alpha = 0.2 + pulse * 0.32;
      ctx.fillStyle = `rgba(255, 64, 48, ${alpha})`;
      ctx.fillRect(0, beam.y - beam.height / 2, VIRTUAL_WIDTH, beam.height);

      ctx.strokeStyle = pulse > 0.5 ? '#ffdf4d' : '#ff3d2e';
      ctx.lineWidth = 3;
      ctx.setLineDash([16, 10]);
      ctx.beginPath();
      ctx.moveTo(0, beam.y - beam.height / 2);
      ctx.lineTo(VIRTUAL_WIDTH, beam.y - beam.height / 2);
      ctx.moveTo(0, beam.y + beam.height / 2);
      ctx.lineTo(VIRTUAL_WIDTH, beam.y + beam.height / 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Warning exclamation emblem
      ctx.fillStyle = '#ffdf4d';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(695, beam.y, 19 + pulse * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = 'bold 24px Bangers, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 695, beam.y + 1);
    } else if (beam.activeTimer > 0) {
      // Full-screen firing laser/sandstorm beam!
      const wobble = Math.sin(time * 55) * 5;
      const h = beam.height + wobble;

      // Outer ink border
      ctx.fillStyle = ink;
      ctx.fillRect(0, beam.y - h / 2 - 4, 770, h + 8);

      // Colored cartoon plasma body
      ctx.fillStyle = beam.color;
      ctx.fillRect(0, beam.y - h / 2, 770, h);

      // Hot white core
      ctx.fillStyle = '#fffef0';
      ctx.fillRect(0, beam.y - h * 0.24, 770, h * 0.48);

      // Crackling speed lines inside beam
      ctx.strokeStyle = beam.color;
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 4; i++) {
        const lx = ((time * 1200 + i * 210) % 750);
        ctx.beginPath();
        ctx.moveTo(750 - lx, beam.y - h * 0.32);
        ctx.lineTo(750 - lx - 48, beam.y + h * 0.32);
        ctx.stroke();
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

  private drawBoss(ctx: CanvasRenderingContext2D, boss: BossState, time: number): void {
    const cfg = boss.config;
    const p = cfg.palette;

    ctx.save();
    const shakeX = boss.defeated ? (Math.random() - 0.5) * 14 : boss.hitFlashTimer > 0 ? (Math.random() - 0.5) * 4 : 0;
    const shakeY = boss.defeated ? (Math.random() - 0.5) * 14 : 0;
    ctx.translate(boss.x + shakeX, boss.y + shakeY);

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
        this.drawPharaohPillarBoss(ctx, boss, time, flash);
        break;
      case 'zepp_baron':
        this.drawZeppBaronBoss(ctx, boss, time, flash);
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

    // Pulsing weak-point indicator ring so player clearly spots the crit zone!
    if (!boss.defeated) {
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
   * BOSS #1: PHARAOH PILLAR — Hero centerpiece 1930s Cuphead-style Egyptian Sarcophagus Boss!
   */
  private drawPharaohPillarBoss(ctx: CanvasRenderingContext2D, boss: BossState, time: number, flash: boolean): void {
    const p = boss.config.palette;
    const gold = flash ? '#ffffff' : p.bossPrimary;
    const lapis = flash ? '#fff6d6' : p.bossSecondary;
    const trim = flash ? '#ffffff' : p.bossTrim;
    const stone = flash ? '#ffffff' : '#d69c52';
    const wpColor = boss.weakPointFlashTimer > 0 ? '#ffffff' : p.bossWeakPoint;

    // 1. Floating articulated stone hands with mini Ankhs (left & lower)
    const handBob = Math.sin(time * 4.5) * 14;
    const handCast = boss.telegraphTimer > 0 ? -18 : 0;
    ctx.save();
    ctx.translate(-112 + handCast, 68 + handBob);
    ctx.rotate(Math.sin(time * 3) * 0.16);
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.roundRect(-22, -20, 44, 40, 12);
    ctx.fill();
    ctx.stroke();
    // Glowing golden ankh held in palm
    ctx.strokeStyle = wpColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -34, 10, 0, Math.PI * 2);
    ctx.moveTo(0, -24);
    ctx.lineTo(0, -4);
    ctx.moveTo(-11, -16);
    ctx.lineTo(11, -16);
    ctx.stroke();
    ctx.restore();

    // 2. Iconic wide striped Nemes Headdress (flared royal wings!)
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(-66, -124);
    ctx.quadraticCurveTo(-118, -68, -98, 42);
    ctx.lineTo(-68, 72);
    ctx.lineTo(90, 72);
    ctx.lineTo(104, -40);
    ctx.quadraticCurveTo(96, -128, 12, -142);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lapis blue stripes across headdress
    ctx.fillStyle = lapis;
    for (let i = 0; i < 6; i++) {
      const sy = -96 + i * 26;
      ctx.beginPath();
      ctx.roundRect(-94 + i * 3, sy, 182 - i * 4, 11, 4);
      ctx.fill();
      ctx.stroke();
    }

    // 3. Lower Sarcophagus Pillar Body
    ctx.fillStyle = stone;
    ctx.beginPath();
    ctx.roundRect(-64, 34, 146, 134, 16);
    ctx.fill();
    ctx.stroke();

    // Decorative golden collar & carved stripes
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.ellipse(6, 46, 74, 24, 0, 0, Math.PI);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = lapis;
    ctx.beginPath();
    ctx.ellipse(6, 44, 56, 14, 0, 0, Math.PI);
    ctx.fill();
    ctx.stroke();

    // 4. Sculpted Golden Pharaoh Face Mask
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(-58, -94);
    ctx.quadraticCurveTo(-72, -16, -46, 44);
    ctx.lineTo(44, 44);
    ctx.quadraticCurveTo(68, -16, 54, -94);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ceremonial striped Pharaoh Beard
    ctx.fillStyle = lapis;
    ctx.beginPath();
    ctx.roundRect(-16, 42, 26, 48, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = trim;
    ctx.fillRect(-14, 54, 22, 6);
    ctx.fillRect(-14, 68, 22, 6);

    // 5. Royal Cobra Crown Crest & WEAK POINT (Glowing Third-Eye Scarab Gem!)
    const wp = boss.config.weakPointOffset;
    ctx.fillStyle = trim;
    ctx.beginPath();
    ctx.moveTo(wp.x - 16, wp.y - 30);
    ctx.lineTo(wp.x, wp.y - 68);
    ctx.lineTo(wp.x + 18, wp.y - 30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Weak point glowing turquoise jewel
    ctx.fillStyle = wpColor;
    ctx.beginPath();
    ctx.ellipse(wp.x, wp.y, 18, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(wp.x - 5, wp.y - 6, 5, 0, Math.PI * 2);
    ctx.fill();

    // 6. Expressive 1930s Cuphead Pie-Cut Eyes (glaring left toward player!)
    const eyeSquint = boss.telegraphTimer > 0 ? 1.25 : 1.0;
    const eyes = [
      { ex: -30, ey: -10 },
      { ex: 18, ey: -10 },
    ];
    for (const { ex, ey } of eyes) {
      // Bold kohl eye-liner wings
      ctx.fillStyle = '#fff9e6';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 18, 13 * eyeSquint, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Angry cartoon pupil looking left
      ctx.fillStyle = p.ink;
      ctx.beginPath();
      ctx.arc(ex - 6, ey, 7.5, 0.35, Math.PI * 1.85);
      ctx.lineTo(ex - 6, ey);
      ctx.closePath();
      ctx.fill();
    }

    // Thick furrowed golden eyebrows
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-50, -28);
    ctx.lineTo(-10, -20);
    ctx.moveTo(38, -28);
    ctx.lineTo(0, -20);
    ctx.stroke();
    ctx.lineWidth = 4;

    // 7. Animated Mouth (opens wide when firing volleys or beams!)
    const open = 6 + boss.mouthOpenAmount * 22;
    ctx.fillStyle = '#330d0d';
    ctx.beginPath();
    ctx.roundRect(-36, 12, 62, open, 8);
    ctx.fill();
    ctx.stroke();

    // Cartoon teeth row
    ctx.fillStyle = '#fff9e6';
    for (let t = 0; t < 5; t++) {
      ctx.fillRect(-31 + t * 11, 13, 8, Math.min(8, open * 0.45));
    }
  }

  private drawZeppBaronBoss(ctx: CanvasRenderingContext2D, boss: BossState, time: number, flash: boolean): void {
    const p = boss.config.palette;
    const red = flash ? '#ffffff' : p.bossPrimary;
    const cream = flash ? '#ffffff' : p.bossSecondary;
    const gold = flash ? '#ffffff' : p.bossTrim;
    const wp = boss.config.weakPointOffset;

    // Blimp hull
    ctx.fillStyle = red;
    ctx.beginPath();
    ctx.ellipse(16, -24, 118, 86, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Racing stripe
    ctx.fillStyle = cream;
    ctx.beginPath();
    ctx.ellipse(16, -24, 112, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Gondola underneath
    ctx.fillStyle = '#5c4333';
    ctx.beginPath();
    ctx.roundRect(-42, 60, 110, 44, 12);
    ctx.fill();
    ctx.stroke();

    // Golden monocle WEAK POINT
    ctx.fillStyle = boss.weakPointFlashTimer > 0 ? '#ffffff' : p.bossWeakPoint;
    ctx.beginPath();
    ctx.arc(wp.x, wp.y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p.ink;
    ctx.beginPath();
    ctx.arc(wp.x - 5, wp.y, 8, 0.3, Math.PI * 1.8);
    ctx.lineTo(wp.x - 5, wp.y);
    ctx.closePath();
    ctx.fill();

    // Magnificent twirling handlebar mustache!
    const twirl = Math.sin(time * 7) * 5;
    ctx.fillStyle = cream;
    ctx.beginPath();
    ctx.moveTo(-42, 16);
    ctx.quadraticCurveTo(-84, 8 + twirl, -98, 28 + twirl);
    ctx.quadraticCurveTo(-72, 34, -40, 26);
    ctx.quadraticCurveTo(-8, 36, 18, 22 - twirl);
    ctx.quadraticCurveTo(-4, 8, -42, 16);
    ctx.fill();
    ctx.stroke();

    // Brass Pickelhaube helmet spike on top
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(-26, -104);
    ctx.lineTo(-4, -148);
    ctx.lineTo(22, -104);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  private drawClockworkOwlBoss(ctx: CanvasRenderingContext2D, boss: BossState, time: number, flash: boolean): void {
    const p = boss.config.palette;
    const brass = flash ? '#ffffff' : p.bossPrimary;
    const dark = flash ? '#ffffff' : p.bossSecondary;
    const trim = flash ? '#ffffff' : p.bossTrim;
    const wp = boss.config.weakPointOffset;

    // Flapping mechanical wing
    const flap = Math.sin(time * 6) * 0.28;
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

    // Brass beak
    ctx.fillStyle = trim;
    ctx.beginPath();
    ctx.moveTo(-66, -24);
    ctx.lineTo(-96, -8);
    ctx.lineTo(-62, 6);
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

    // Cactus arm holding revolver
    const aim = Math.sin(time * 4) * 12;
    ctx.fillStyle = green;
    ctx.beginPath();
    ctx.roundRect(-114, -20 + aim, 58, 34, 14);
    ctx.fill();
    ctx.stroke();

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

    // Giant Sombrero
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.ellipse(4, -104, 108, 26, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = red;
    ctx.beginPath();
    ctx.arc(4, -108, 48, Math.PI, 0);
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

    // Brass trumpet snout
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(-66, 8);
    ctx.lineTo(-116, -12);
    ctx.lineTo(-116, 36);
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

    // Giant puffy white Chef Toque hat!
    const puff = Math.sin(time * 5) * 4;
    ctx.fillStyle = white;
    ctx.beginPath();
    ctx.arc(-32, -118 + puff, 32, 0, Math.PI * 2);
    ctx.arc(4, -132 + puff, 38, 0, Math.PI * 2);
    ctx.arc(42, -116 + puff, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-52, -102, 110, 28);
    ctx.strokeRect(-52, -102, 110, 28);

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

    // Wide theatrical grin
    ctx.fillStyle = '#fffef0';
    ctx.beginPath();
    ctx.arc(-8, 22, 32, 0.15, Math.PI - 0.15);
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
