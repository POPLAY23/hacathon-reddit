import { BossArchetype, VIRTUAL_WIDTH } from './types';

export interface ParallaxCamera {
  /** Camera center X in world pixels (for our fixed-view side-scroller: scrollDistance + viewWidth / 2). */
  centerX: number;
  /** Visible viewport width in world pixels (960 in Daily Boss Blitz). */
  viewWidth: number;
  /** Camera zoom factor (1.0 when camera does not zoom). */
  zoom: number;
}

export interface ParallaxLayerConfig {
  /** Unique layer key (e.g. 'backdrop', 'clouds', 'far', 'mid', 'props', 'ground', 'foreground'). */
  id: string;
  /** Share of camera horizontal movement followed on screen (0 = static, 1 = world, >1 = foreground). */
  scroll: number;
  /** Fixed chunk width in layer pixels. For strip textures, must divide stripWidth evenly. */
  chunkWidth: number;
  /** Number of spare chunks kept past both edges of the view (2 default, 3+ for >1.0 foreground). */
  ahead: number;
  /** Optional tiling strip width in layer pixels (used for modulo texture coordinate `u`). */
  stripWidth?: number;
  /** Optional probability [0..1] that a piece-based chunk spawns a visual prop (1 = continuous strip). */
  pieceDensity?: number;
  /** Number of visual prop variants to pick from deterministically per chunk index. */
  variantCount?: number;
  /** Deterministic seed for chunk piece selection. */
  seed?: number;
}

export interface ParallaxChunk {
  /** Integer chunk index `k` in layer space. */
  index: number;
  /** Layer-space X position (`k * chunkWidth`). */
  localX: number;
  /** Wrapped texture X coordinate `u = ((k * chunkWidth) mod stripWidth)` (always >= 0). */
  u: number;
  /** Deterministic variant index (-1 means empty chunk with no prop). */
  variant: number;
  /** Deterministic 0..1 jitter value for organic height/sway variation. */
  hash: number;
}

export interface ParallaxLayerStats {
  spawnedTotal: number;
  freedTotal: number;
  spawnedAfterInit: number;
  freedAfterInit: number;
}

/** Always-non-negative Euclidean modulo. */
export function posMod(value: number, modulus: number): number {
  if (modulus <= 0) return 0;
  const r = value % modulus;
  return r < 0 ? r + modulus : r;
}

/** Deterministic 0..1 hash for a chunk index + layer seed. */
export function hashChunkIndex(index: number, seed: number): number {
  let x = (Math.imul(index | 0, 374761393) + Math.imul(seed | 0, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  x = x ^ (x >>> 16);
  return (x >>> 0) / 4294967296;
}

/**
 * Single parallax layer supporting both:
 *  - Option A (seamless repeat strip math via `layerX` / `getScreenX`)
 *  - Option B (fixed-width chunk recycling with spare buffers on both edges)
 *  - Zoom parallax (`grow = 1 + (zoom - 1) * scroll`) keeping the screen-center pixel pinned
 */
export class ParallaxLayer {
  public readonly id: string;
  public scroll: number;
  public readonly chunkWidth: number;
  public readonly ahead: number;
  public readonly stripWidth: number;
  public readonly pieceDensity: number;
  public readonly variantCount: number;
  public readonly seed: number;

  /** Layer world-space origin X (`camLeft * (1 - scroll)` at zoom = 1). */
  public x = 0;
  /** Layer-space coordinate at the left edge of the visible view. */
  public layerLeft = 0;
  /** Layer-space coordinate at the right edge of the visible view. */
  public layerRight = 0;
  /** Effective screen growth factor (`1 + (zoom - 1) * scroll`). */
  public screenGrow = 1;
  /** Scale multiplier to apply over camera zoom (`grow / zoom`). */
  public zoomScale = 1;
  /** Current active range of chunk indices `[firstChunk, lastChunk]` (inclusive). */
  public firstChunk = 0;
  public lastChunk = -1;

  public readonly chunks = new Map<number, ParallaxChunk>();
  public readonly stats: ParallaxLayerStats = {
    spawnedTotal: 0,
    freedTotal: 0,
    spawnedAfterInit: 0,
    freedAfterInit: 0,
  };

  private initialized = false;
  private lastCenterLocalX = 0;
  private lastViewWidth = VIRTUAL_WIDTH;

  constructor(config: ParallaxLayerConfig) {
    this.id = config.id;
    this.scroll = config.scroll;
    this.chunkWidth = config.chunkWidth;
    this.ahead = config.ahead;
    this.stripWidth = config.stripWidth ?? config.chunkWidth;
    this.pieceDensity = config.pieceDensity ?? 1;
    this.variantCount = config.variantCount ?? 1;
    this.seed = config.seed ?? 17;
  }

  public reset(): void {
    this.chunks.clear();
    this.firstChunk = 0;
    this.lastChunk = -1;
    this.initialized = false;
    this.stats.spawnedTotal = 0;
    this.stats.freedTotal = 0;
    this.stats.spawnedAfterInit = 0;
    this.stats.freedAfterInit = 0;
  }

  /**
   * Call AFTER the camera has moved this frame, BEFORE drawing.
   * Implements:
   *   cam_left = camera.centerX - view_w / 2
   *   layer_left = cam_left * scroll  (at zoom = 1)
   *   layer.x = cam_left - layer_left = cam_left * (1 - scroll)
   * With zoom:
   *   grow = 1 + (zoom - 1) * scroll
   *   visible width in layer px = view_w / grow (centered on the unzoomed center pixel)
   */
  public update(camera: ParallaxCamera): void {
    const viewW = camera.viewWidth;
    const zoom = camera.zoom;
    const camLeft = camera.centerX - viewW * 0.5;

    const baseLayerLeft = camLeft * this.scroll;
    this.x = camLeft - baseLayerLeft; // = camLeft * (1 - scroll)

    const grow = 1 + (zoom - 1) * this.scroll;
    this.screenGrow = grow;
    this.zoomScale = grow / zoom;

    // Layer pixel directly under the screen center stays pinned under zoom!
    const centerLocalX = baseLayerLeft + viewW * 0.5;
    const visibleLayerW = viewW / grow;
    this.lastCenterLocalX = centerLocalX;
    this.lastViewWidth = viewW;

    this.layerLeft = centerLocalX - visibleLayerW * 0.5;
    this.layerRight = centerLocalX + visibleLayerW * 0.5;

    const first = Math.floor(this.layerLeft / this.chunkWidth) - this.ahead;
    const last = Math.floor(this.layerRight / this.chunkWidth) + this.ahead;
    this.firstChunk = first;
    this.lastChunk = last;

    // Free chunks that left [first, last]
    for (const k of this.chunks.keys()) {
      if (k < first || k > last) {
        this.chunks.delete(k);
        this.stats.freedTotal += 1;
        if (this.initialized) {
          this.stats.freedAfterInit += 1;
        }
      }
    }

    // Spawn chunks that entered [first, last]
    for (let k = first; k <= last; k++) {
      if (!this.chunks.has(k)) {
        const localX = k * this.chunkWidth;
        const u = posMod(localX, this.stripWidth);
        const h1 = hashChunkIndex(k, this.seed);
        const h2 = hashChunkIndex(k, this.seed + 97);
        const variant =
          this.pieceDensity >= 1 || h1 < this.pieceDensity
            ? Math.floor(h2 * Math.max(1, this.variantCount)) % Math.max(1, this.variantCount)
            : -1;

        this.chunks.set(k, {
          index: k,
          localX,
          u,
          variant,
          hash: h2,
        });
        this.stats.spawnedTotal += 1;
        if (this.initialized) {
          this.stats.spawnedAfterInit += 1;
        }
      }
    }

    this.initialized = true;
  }

  /**
   * Projects a layer-space X coordinate (`chunk.localX`) to canvas screen-space X.
   * At zoom = 1 this simplifies identically to `localX - camLeft * scroll`.
   */
  public localToScreenX(localX: number): number {
    return this.lastViewWidth * 0.5 + (localX - this.lastCenterLocalX) * this.screenGrow;
  }

  /**
   * Returns active chunks sorted left-to-right for deterministic canvas drawing.
   */
  public getOrderedChunks(): ParallaxChunk[] {
    const out: ParallaxChunk[] = [];
    for (let k = this.firstChunk; k <= this.lastChunk; k++) {
      const ch = this.chunks.get(k);
      if (ch) out.push(ch);
    }
    return out;
  }
}

/**
 * Editable scroll-speed profiles per boss archetype (back -> front).
 * Tweak any `scroll`, `chunkWidth`, or `ahead` value right here!
 *
 * Guidelines:
 *  - 0.00 = glued to screen
 *  - 0.08..0.22 = far sky/backdrops/god rays
 *  - 0.42..0.78 = mid-ground ruins/hills/props
 *  - 1.00 = ground moving 1:1 with the world
 *  - 1.35 = foreground overhang pieces (> 1.0x, base off-screen) with ahead = 3
 */
export const PARALLAX_PROFILES: Record<BossArchetype, readonly ParallaxLayerConfig[]> = {
  pharaoh_pillar: [
    { id: 'clouds', scroll: 0.14, chunkWidth: 240, ahead: 2, stripWidth: 960, pieceDensity: 0.85, variantCount: 3, seed: 11 },
    { id: 'far', scroll: 0.22, chunkWidth: 320, ahead: 2, stripWidth: 960, variantCount: 3, seed: 23 },
    { id: 'mid', scroll: 0.48, chunkWidth: 240, ahead: 2, stripWidth: 960, variantCount: 2, seed: 37 },
    { id: 'props', scroll: 0.65, chunkWidth: 240, ahead: 2, stripWidth: 960, pieceDensity: 0.82, variantCount: 3, seed: 53 },
    { id: 'ground', scroll: 1.0, chunkWidth: 160, ahead: 2, stripWidth: 640, variantCount: 1, seed: 71 },
    { id: 'foreground', scroll: 1.35, chunkWidth: 320, ahead: 3, stripWidth: 960, pieceDensity: 0.58, variantCount: 3, seed: 89 },
  ],
  kitsune: [
    { id: 'backdrop', scroll: 0.08, chunkWidth: 320, ahead: 2, stripWidth: 960, variantCount: 1, seed: 101 },
    { id: 'far_mist', scroll: 0.16, chunkWidth: 320, ahead: 2, stripWidth: 960, pieceDensity: 0.8, variantCount: 3, seed: 113 },
    { id: 'mid_shrine', scroll: 0.42, chunkWidth: 240, ahead: 2, stripWidth: 960, pieceDensity: 0.65, variantCount: 3, seed: 127 },
    { id: 'ground', scroll: 1.0, chunkWidth: 160, ahead: 2, stripWidth: 640, variantCount: 1, seed: 139 },
    { id: 'foreground', scroll: 1.35, chunkWidth: 320, ahead: 3, stripWidth: 960, pieceDensity: 0.62, variantCount: 3, seed: 151 },
  ],
  poseidon: [
    { id: 'backdrop', scroll: 0.08, chunkWidth: 320, ahead: 2, stripWidth: 960, variantCount: 1, seed: 201 },
    { id: 'god_rays', scroll: 0.18, chunkWidth: 240, ahead: 2, stripWidth: 960, pieceDensity: 0.85, variantCount: 3, seed: 211 },
    { id: 'mid_ruins', scroll: 0.45, chunkWidth: 240, ahead: 2, stripWidth: 960, pieceDensity: 0.62, variantCount: 3, seed: 223 },
    { id: 'near_currents', scroll: 0.78, chunkWidth: 240, ahead: 2, stripWidth: 960, pieceDensity: 0.72, variantCount: 3, seed: 239 },
    { id: 'foreground', scroll: 1.35, chunkWidth: 320, ahead: 3, stripWidth: 960, pieceDensity: 0.6, variantCount: 3, seed: 251 },
  ],
  saloon_cactus: [
    { id: 'clouds', scroll: 0.14, chunkWidth: 240, ahead: 2, stripWidth: 960, pieceDensity: 0.85, variantCount: 3, seed: 307 },
    { id: 'far', scroll: 0.22, chunkWidth: 320, ahead: 2, stripWidth: 960, variantCount: 3, seed: 311 },
    { id: 'mid', scroll: 0.48, chunkWidth: 240, ahead: 2, stripWidth: 960, variantCount: 2, seed: 317 },
    { id: 'props', scroll: 0.65, chunkWidth: 240, ahead: 2, stripWidth: 960, pieceDensity: 0.8, variantCount: 3, seed: 331 },
    { id: 'ground', scroll: 1.0, chunkWidth: 160, ahead: 2, stripWidth: 640, variantCount: 1, seed: 347 },
    { id: 'foreground', scroll: 1.35, chunkWidth: 320, ahead: 3, stripWidth: 960, pieceDensity: 0.55, variantCount: 2, seed: 353 },
  ],
  kraken_jazz: [
    { id: 'clouds', scroll: 0.14, chunkWidth: 240, ahead: 2, stripWidth: 960, pieceDensity: 0.85, variantCount: 3, seed: 401 },
    { id: 'far', scroll: 0.22, chunkWidth: 320, ahead: 2, stripWidth: 960, variantCount: 3, seed: 409 },
    { id: 'mid', scroll: 0.48, chunkWidth: 240, ahead: 2, stripWidth: 960, variantCount: 2, seed: 419 },
    { id: 'props', scroll: 0.65, chunkWidth: 240, ahead: 2, stripWidth: 960, pieceDensity: 0.78, variantCount: 3, seed: 431 },
    { id: 'ground', scroll: 1.0, chunkWidth: 160, ahead: 2, stripWidth: 640, variantCount: 1, seed: 443 },
    { id: 'foreground', scroll: 1.35, chunkWidth: 320, ahead: 3, stripWidth: 960, pieceDensity: 0.55, variantCount: 2, seed: 457 },
  ],
  volcano_chef: [
    { id: 'clouds', scroll: 0.14, chunkWidth: 240, ahead: 2, stripWidth: 960, pieceDensity: 0.85, variantCount: 3, seed: 503 },
    { id: 'far', scroll: 0.22, chunkWidth: 320, ahead: 2, stripWidth: 960, variantCount: 3, seed: 509 },
    { id: 'mid', scroll: 0.48, chunkWidth: 240, ahead: 2, stripWidth: 960, variantCount: 2, seed: 521 },
    { id: 'props', scroll: 0.65, chunkWidth: 240, ahead: 2, stripWidth: 960, pieceDensity: 0.78, variantCount: 3, seed: 541 },
    { id: 'ground', scroll: 1.0, chunkWidth: 160, ahead: 2, stripWidth: 640, variantCount: 1, seed: 557 },
    { id: 'foreground', scroll: 1.35, chunkWidth: 320, ahead: 3, stripWidth: 960, pieceDensity: 0.58, variantCount: 2, seed: 569 },
  ],
  moon_jester: [
    { id: 'clouds', scroll: 0.14, chunkWidth: 240, ahead: 2, stripWidth: 960, pieceDensity: 0.85, variantCount: 3, seed: 601 },
    { id: 'far', scroll: 0.22, chunkWidth: 320, ahead: 2, stripWidth: 960, variantCount: 3, seed: 607 },
    { id: 'mid', scroll: 0.48, chunkWidth: 240, ahead: 2, stripWidth: 960, variantCount: 2, seed: 617 },
    { id: 'props', scroll: 0.65, chunkWidth: 240, ahead: 2, stripWidth: 960, pieceDensity: 0.78, variantCount: 3, seed: 631 },
    { id: 'ground', scroll: 1.0, chunkWidth: 160, ahead: 2, stripWidth: 640, variantCount: 1, seed: 643 },
    { id: 'foreground', scroll: 1.35, chunkWidth: 320, ahead: 3, stripWidth: 960, pieceDensity: 0.6, variantCount: 2, seed: 659 },
  ],
};

export interface ParallaxRenderSnapshot {
  archetype: BossArchetype;
  camera: ParallaxCamera;
  layers: ReadonlyMap<string, ParallaxLayer>;
}

/**
 * Manages the active boss's parallax layers, updated strictly AFTER camera movement each frame.
 */
export class ParallaxManager {
  private archetype: BossArchetype = 'pharaoh_pillar';
  private layers = new Map<string, ParallaxLayer>();
  private lastCamera: ParallaxCamera = {
    centerX: VIRTUAL_WIDTH * 0.5,
    viewWidth: VIRTUAL_WIDTH,
    zoom: 1,
  };

  constructor(initialArchetype: BossArchetype = 'pharaoh_pillar') {
    this.setBossArchetype(initialArchetype);
  }

  public setBossArchetype(archetype: BossArchetype): void {
    this.archetype = archetype;
    this.layers.clear();
    const profile = PARALLAX_PROFILES[archetype] ?? PARALLAX_PROFILES.pharaoh_pillar;
    for (const cfg of profile) {
      this.layers.set(cfg.id, new ParallaxLayer(cfg));
    }
  }

  public reset(): void {
    for (const layer of this.layers.values()) {
      layer.reset();
    }
  }

  /** Update all layers strictly AFTER the camera (`scrollDistance`) has moved this frame. */
  public update(camera: ParallaxCamera): void {
    this.lastCamera = camera;
    for (const layer of this.layers.values()) {
      layer.update(camera);
    }
  }

  public getLayer(id: string): ParallaxLayer | undefined {
    return this.layers.get(id);
  }

  public getSnapshot(): ParallaxRenderSnapshot {
    return {
      archetype: this.archetype,
      camera: this.lastCamera,
      layers: this.layers,
    };
  }
}
