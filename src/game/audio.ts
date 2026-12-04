/**
 * 100% Procedural Web Audio API SFX & Ambience Engine for Daily Boss Blitz.
 * - Pure natural ambience & physical/sci-fi SFX only (no musical melodies, chords, arpeggios, or chimes).
 * - Routes all audio through a DynamicsCompressorNode + Master GainNode (controlled by volume slider).
 * - Pre-allocates reusable white/pink noise buffers for zero per-frame GC spikes at 60fps.
 */

export type PharaohRoarType = 'intro' | 'taunt' | 'defeat';

const VOLUME_STORAGE_KEY = 'dbb_volume';
const MUTED_STORAGE_KEY = 'dbb_muted';
const DEFAULT_VOLUME = 70; // 0..100
const MASTER_HEADROOM = 0.55;

interface WindNodes {
  source: AudioBufferSourceNode;
  band1: BiquadFilterNode;
  band2: BiquadFilterNode;
  subLowpass: BiquadFilterNode;
  lfo1: OscillatorNode;
  lfo2: OscillatorNode;
  lfo1Gain: GainNode;
  lfo2Gain: GainNode;
  band1Gain: GainNode;
  band2Gain: GainNode;
  subGain: GainNode;
  windGain: GainNode;
}

export class RetroAudio {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;

  // Pre-allocated noise buffers reused across all SFX and looping ambience
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;

  private volume: number = DEFAULT_VOLUME; // 0..100
  private muted: boolean = false;

  // Throttle timestamps for high-frequency SFX
  private lastShootTime = 0;
  private lastHitTime = 0;
  private lastObeliskHitTime = 0;
  private lastRocketHitTime = 0;
  private lastObeliskSpawnTime = 0;

  // Continuous howling desert wind state
  private windNodes: WindNodes | null = null;
  private windDesired = false;
  private windPhase: 1 | 2 = 1;
  private windPaused = false;

  constructor() {
    try {
      const savedMute = localStorage.getItem(MUTED_STORAGE_KEY);
      if (savedMute === '1') {
        this.muted = true;
      }
      const savedVol = localStorage.getItem(VOLUME_STORAGE_KEY);
      if (savedVol !== null) {
        const parsed = Number(savedVol);
        if (!Number.isNaN(parsed) && Number.isFinite(parsed)) {
          this.volume = Math.max(0, Math.min(100, Math.round(parsed)));
        }
      }
    } catch {
      // Ignore storage errors in sandboxed iframes
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public setVolume(nextVolume: number): void {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVolume)));
    this.volume = clamped;
    if (clamped > 0 && this.muted) {
      this.muted = false;
      this.persistMute();
    }
    this.applyMasterGain();
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage errors
    }
  }

  public isMuted(): boolean {
    return this.muted || this.volume === 0;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (!muted && this.volume === 0) {
      this.volume = DEFAULT_VOLUME;
      try {
        localStorage.setItem(VOLUME_STORAGE_KEY, String(this.volume));
      } catch {
        // Ignore
      }
    }
    this.applyMasterGain();
    this.persistMute();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.isMuted());
    return this.isMuted();
  }

  private persistMute(): void {
    try {
      localStorage.setItem(MUTED_STORAGE_KEY, this.muted ? '1' : '0');
    } catch {
      // Ignore
    }
  }

  private computeTargetMasterGain(): number {
    if (this.muted || this.volume <= 0) return 0;
    return (this.volume / 100) * MASTER_HEADROOM;
  }

  private applyMasterGain(): void {
    if (!this.masterGain || !this.ctx) return;
    const target = this.computeTargetMasterGain();
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
  }

  /**
   * Safely unlocks/resumes AudioContext on user gesture (click/keypress).
   */
  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();

      // Master DynamicsCompressorNode -> Master GainNode -> Destination
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.004, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.16, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.computeTargetMasterGain(), this.ctx.currentTime);

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.initNoiseBuffers(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => {
        if (this.windDesired && !this.windNodes) {
          this.buildDesertWindGraph();
        }
      });
    } else if (this.windDesired && !this.windNodes) {
      this.buildDesertWindGraph();
    }
  }

  private initNoiseBuffers(ctx: AudioContext): void {
    const sampleRate = ctx.sampleRate;

    // 1. Reusable 2-second white noise buffer for crisp SFX bursts
    const whiteLen = Math.floor(sampleRate * 2);
    const whiteBuf = ctx.createBuffer(1, whiteLen, sampleRate);
    const whiteData = whiteBuf.getChannelData(0);
    for (let i = 0; i < whiteLen; i++) {
      whiteData[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuffer = whiteBuf;

    // 2. Seamless 4-second looping pink noise buffer for howling desert wind & stone rumbles
    const pinkLen = Math.floor(sampleRate * 4);
    const pinkBuf = ctx.createBuffer(1, pinkLen, sampleRate);
    const pinkData = pinkBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < pinkLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      pinkData[i] = Math.max(-1, Math.min(1, sample));
    }
    // Crossfade end into start over 0.25s so looping is completely seamless
    const fadeSamples = Math.min(Math.floor(sampleRate * 0.25), Math.floor(pinkLen / 4));
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const endIdx = pinkLen - fadeSamples + i;
      pinkData[endIdx] = pinkData[endIdx] * (1 - t) + pinkData[i] * t;
    }
    this.pinkNoiseBuffer = pinkBuf;
  }

  private getReadyBus(): { ctx: AudioContext; bus: AudioNode } | null {
    if (this.isMuted()) return null;
    if (!this.ctx || !this.compressor) {
      this.unlock();
    }
    if (!this.ctx || !this.compressor || this.ctx.state !== 'running') {
      return null;
    }
    if (!this.whiteNoiseBuffer || !this.pinkNoiseBuffer) {
      this.initNoiseBuffers(this.ctx);
    }
    return { ctx: this.ctx, bus: this.compressor };
  }

  private createNoiseSource(ctx: AudioContext, usePink = false): AudioBufferSourceNode {
    const src = ctx.createBufferSource();
    src.buffer = usePink ? this.pinkNoiseBuffer : this.whiteNoiseBuffer;
    src.loop = true;
    return src;
  }

  private randomNoiseOffset(usePink = false): number {
    const buf = usePink ? this.pinkNoiseBuffer : this.whiteNoiseBuffer;
    if (!buf) return 0;
    return Math.random() * Math.max(0.1, buf.duration - 0.1);
  }

  // ============================================================================
  // 1. CONTINUOUS HOWLING DESERT WIND AMBIENCE
  // ============================================================================

  public startDesertWind(phase: 1 | 2 = 1): void {
    this.windDesired = true;
    this.windPhase = phase;
    this.windPaused = false;

    if (!this.ctx || !this.compressor) {
      this.unlock();
    }
    if (!this.ctx || !this.compressor || this.ctx.state !== 'running') {
      return;
    }

    if (this.windNodes) {
      this.setWindIntensity(phase);
      this.setWindPaused(false);
      return;
    }

    this.buildDesertWindGraph();
  }

  private buildDesertWindGraph(): void {
    if (!this.ctx || !this.compressor || !this.pinkNoiseBuffer) return;
    if (this.windNodes) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    const source = ctx.createBufferSource();
    source.buffer = this.pinkNoiseBuffer;
    source.loop = true;

    // Parallel Bandpass 1: 250Hz - 700Hz (center 475Hz, LFO depth ±225Hz @ 0.11Hz)
    const band1 = ctx.createBiquadFilter();
    band1.type = 'bandpass';
    band1.frequency.setValueAtTime(475, now);
    band1.Q.setValueAtTime(this.windPhase === 2 ? 4.8 : 3.2, now);

    const lfo1 = ctx.createOscillator();
    lfo1.type = 'sine';
    lfo1.frequency.setValueAtTime(0.11, now);
    const lfo1Gain = ctx.createGain();
    lfo1Gain.gain.setValueAtTime(225, now);
    lfo1.connect(lfo1Gain);
    lfo1Gain.connect(band1.frequency);

    const band1Gain = ctx.createGain();
    band1Gain.gain.setValueAtTime(0.58, now);

    // Parallel Bandpass 2: 500Hz - 1100Hz (center 800Hz, out-of-sync LFO depth ±300Hz @ 0.173Hz)
    const band2 = ctx.createBiquadFilter();
    band2.type = 'bandpass';
    band2.frequency.setValueAtTime(800, now);
    band2.Q.setValueAtTime(this.windPhase === 2 ? 5.5 : 3.8, now);

    const lfo2 = ctx.createOscillator();
    lfo2.type = 'sine';
    lfo2.frequency.setValueAtTime(0.173, now);
    const lfo2Gain = ctx.createGain();
    lfo2Gain.gain.setValueAtTime(300, now);
    lfo2.connect(lfo2Gain);
    lfo2Gain.connect(band2.frequency);

    const band2Gain = ctx.createGain();
    band2Gain.gain.setValueAtTime(0.36, now);

    // Subtle low-pass desert sub-rumble layer
    const subLowpass = ctx.createBiquadFilter();
    subLowpass.type = 'lowpass';
    subLowpass.frequency.setValueAtTime(125, now);
    subLowpass.Q.setValueAtTime(0.8, now);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.42, now);

    // Ambience master fader
    const windGain = ctx.createGain();
    const targetGain = this.windPaused ? 0 : this.windPhase === 2 ? 0.34 : 0.21;
    windGain.gain.setValueAtTime(0.0001, now);
    windGain.gain.linearRampToValueAtTime(targetGain, now + 0.45);

    source.connect(band1);
    band1.connect(band1Gain);
    band1Gain.connect(windGain);

    source.connect(band2);
    band2.connect(band2Gain);
    band2Gain.connect(windGain);

    source.connect(subLowpass);
    subLowpass.connect(subGain);
    subGain.connect(windGain);

    windGain.connect(this.compressor);

    source.start(now);
    lfo1.start(now);
    lfo2.start(now);

    this.windNodes = {
      source,
      band1,
      band2,
      subLowpass,
      lfo1,
      lfo2,
      lfo1Gain,
      lfo2Gain,
      band1Gain,
      band2Gain,
      subGain,
      windGain,
    };
  }

  public setWindIntensity(phase: 1 | 2): void {
    this.windPhase = phase;
    if (!this.windNodes || !this.ctx) return;
    const now = this.ctx.currentTime;
    const targetGain = this.windPaused ? 0 : phase === 2 ? 0.34 : 0.21;
    this.windNodes.windGain.gain.setTargetAtTime(targetGain, now, 0.45);
    this.windNodes.band1.Q.setTargetAtTime(phase === 2 ? 4.8 : 3.2, now, 0.45);
    this.windNodes.band2.Q.setTargetAtTime(phase === 2 ? 5.5 : 3.8, now, 0.45);
    this.windNodes.subGain.gain.setTargetAtTime(phase === 2 ? 0.56 : 0.42, now, 0.45);
  }

  public setWindPaused(paused: boolean): void {
    this.windPaused = paused;
    if (!this.windNodes || !this.ctx) return;
    const now = this.ctx.currentTime;
    const targetGain = paused ? 0 : this.windPhase === 2 ? 0.34 : 0.21;
    this.windNodes.windGain.gain.setTargetAtTime(targetGain, now, 0.08);
  }

  public stopDesertWind(): void {
    this.windDesired = false;
    this.windPaused = false;
    const nodes = this.windNodes;
    this.windNodes = null;
    if (!nodes || !this.ctx) return;

    const now = this.ctx.currentTime;
    try {
      nodes.windGain.gain.cancelScheduledValues(now);
      nodes.windGain.gain.setValueAtTime(nodes.windGain.gain.value, now);
      nodes.windGain.gain.linearRampToValueAtTime(0.0001, now + 0.22);
      const stopAt = now + 0.25;
      nodes.source.stop(stopAt);
      nodes.lfo1.stop(stopAt);
      nodes.lfo2.stop(stopAt);
    } catch {
      // Already stopped
    }
  }

  // ============================================================================
  // 2. PHARAOH HAZARDS SFX (MODULAR OBELISKS & SPINNING BLADES)
  // ============================================================================

  /** Heavy, deep stone grinding/rumble when modular obelisk pillars emerge. */
  public playObeliskSpawn(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    if (now - this.lastObeliskSpawnTime < 0.25) return;
    this.lastObeliskSpawnTime = now;

    const dur = 0.55;

    // Deep low-pass pink noise stone rumble
    const rumble = this.createNoiseSource(ctx, true);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(85, now);
    lp.frequency.linearRampToValueAtTime(210, now + 0.22);
    lp.frequency.exponentialRampToValueAtTime(75, now + dur);
    lp.Q.value = 1.6;

    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(0.001, now);
    rGain.gain.linearRampToValueAtTime(0.38, now + 0.12);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    rumble.connect(lp);
    lp.connect(rGain);
    rGain.connect(bus);
    rumble.start(now, this.randomNoiseOffset(true), dur + 0.02);

    // Gritty stone-on-stone scraping layer
    const scrape = this.createNoiseSource(ctx, false);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(290, now);
    bp.frequency.linearRampToValueAtTime(420, now + 0.24);
    bp.frequency.linearRampToValueAtTime(210, now + dur);
    bp.Q.value = 2.4;

    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.11, now + 0.1);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.9);

    scrape.connect(bp);
    bp.connect(sGain);
    sGain.connect(bus);
    scrape.start(now, this.randomNoiseOffset(false), dur);

    // Deep sub-stone tremor
    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(62, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + dur);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.18, now + 0.09);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    sub.connect(subGain);
    subGain.connect(bus);
    sub.start(now);
    sub.stop(now + dur + 0.02);
  }

  /** Crisp stone chip/crack when a destructible obelisk block is shot. */
  public playObeliskHit(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    if (now - this.lastObeliskHitTime < 0.04) return;
    this.lastObeliskHitTime = now;

    // High-passed dry stone chip transient
    const chip = this.createNoiseSource(ctx, false);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2100 + Math.random() * 500, now);
    hp.Q.value = 1.2;

    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.24, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    chip.connect(hp);
    hp.connect(cGain);
    cGain.connect(bus);
    chip.start(now, this.randomNoiseOffset(false), 0.06);

    // Dry rock tap impulse
    const tap = ctx.createOscillator();
    tap.type = 'triangle';
    tap.frequency.setValueAtTime(620 + Math.random() * 140, now);
    tap.frequency.exponentialRampToValueAtTime(190, now + 0.045);

    const tGain = ctx.createGain();
    tGain.gain.setValueAtTime(0.14, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    tap.connect(tGain);
    tGain.connect(bus);
    tap.start(now);
    tap.stop(now + 0.055);
  }

  /** Crumbling rock shatter: heavy low thud + cascading high-passed crunch bursts. */
  public playObeliskDestroy(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // 1. Heavy low stone impact thud
    const thud = ctx.createOscillator();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(125, now);
    thud.frequency.exponentialRampToValueAtTime(36, now + 0.19);
    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.36, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    thud.connect(thudGain);
    thudGain.connect(bus);
    thud.start(now);
    thud.stop(now + 0.22);

    // 2. Layered crumbling rock crunch (high-passed short bursts simulating falling rubble)
    const grains = [
      { delay: 0.0, dur: 0.13, freq: 1450, vol: 0.3 },
      { delay: 0.05, dur: 0.11, freq: 2200, vol: 0.2 },
      { delay: 0.11, dur: 0.12, freq: 1750, vol: 0.14 },
    ];
    for (const g of grains) {
      const start = now + g.delay;
      const src = this.createNoiseSource(ctx, false);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(g.freq, start);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(g.vol, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + g.dur);
      src.connect(hp);
      hp.connect(gain);
      gain.connect(bus);
      src.start(start, this.randomNoiseOffset(false), g.dur + 0.01);
    }
  }

  /** Metallic whoosh/whirring spin (AM bandpass noise + sharp air-slice, no musical ring). */
  public playBladeSpinSpawn(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    const dur = 0.42;

    // Whirring amplitude-modulated bandpass noise
    const src = this.createNoiseSource(ctx, false);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1100, now);
    bp.frequency.exponentialRampToValueAtTime(2600, now + 0.14);
    bp.frequency.exponentialRampToValueAtTime(880, now + dur);
    bp.Q.value = 3.2;

    const amGain = ctx.createGain();
    amGain.gain.setValueAtTime(0.5, now);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(19, now);
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(0.45, now);
    lfo.connect(lfoDepth);
    lfoDepth.connect(amGain.gain);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.28, now + 0.06);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp);
    bp.connect(amGain);
    amGain.connect(env);
    env.connect(bus);

    src.start(now, this.randomNoiseOffset(false), dur + 0.02);
    lfo.start(now);
    lfo.stop(now + dur + 0.02);

    // Sharp metallic air-slice transient
    const slice = this.createNoiseSource(ctx, false);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3400, now);
    hp.frequency.exponentialRampToValueAtTime(1600, now + 0.14);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.18, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    slice.connect(hp);
    hp.connect(sGain);
    sGain.connect(bus);
    slice.start(now, this.randomNoiseOffset(false), 0.16);
  }

  // ============================================================================
  // 3. PHARAOH SIGNATURE MOVES SFX
  // ============================================================================

  /** Sharp metallic Khopesh swipe followed by rapid scarab buzzing/chittering launch pops. */
  public playKhopeshSlash(projectileCount = 3): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // 1. Sharp metallic blade swipe (swept high-Q noise + air cut)
    const swipe = this.createNoiseSource(ctx, false);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(650, now);
    bp.frequency.exponentialRampToValueAtTime(4200, now + 0.09);
    bp.frequency.exponentialRampToValueAtTime(950, now + 0.22);
    bp.Q.value = 2.6;

    const swipeGain = ctx.createGain();
    swipeGain.gain.setValueAtTime(0.01, now);
    swipeGain.gain.linearRampToValueAtTime(0.36, now + 0.045);
    swipeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

    swipe.connect(bp);
    bp.connect(swipeGain);
    swipeGain.connect(bus);
    swipe.start(now, this.randomNoiseOffset(false), 0.25);

    // 2. Rapid buzzing/chittering scarab launch pops
    const pops = Math.max(2, Math.min(5, projectileCount));
    for (let i = 0; i < pops; i++) {
      const t = now + 0.06 + i * 0.036;

      // Insectoid buzz pulse (filtered sawtooth chatter)
      const buzz = ctx.createOscillator();
      buzz.type = 'sawtooth';
      buzz.frequency.setValueAtTime(165 + i * 18, t);
      buzz.frequency.exponentialRampToValueAtTime(92, t + 0.055);

      const buzzBp = ctx.createBiquadFilter();
      buzzBp.type = 'bandpass';
      buzzBp.frequency.setValueAtTime(1200 + i * 150, t);
      buzzBp.Q.value = 3.5;

      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.16, t);
      bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

      buzz.connect(buzzBp);
      buzzBp.connect(bGain);
      bGain.connect(bus);
      buzz.start(t);
      buzz.stop(t + 0.065);

      // Dry chitter pop transient
      const pop = this.createNoiseSource(ctx, false);
      const popBp = ctx.createBiquadFilter();
      popBp.type = 'bandpass';
      popBp.frequency.setValueAtTime(2400 + i * 200, t);
      popBp.Q.value = 2.2;
      const pGain = ctx.createGain();
      pGain.gain.setValueAtTime(0.13, t);
      pGain.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
      pop.connect(popBp);
      popBp.connect(pGain);
      pGain.connect(bus);
      pop.start(t, this.randomNoiseOffset(false), 0.035);
    }
  }

  /** Rising high-energy static hum/whine lasting exactly 0.85s while Sun Ray locks & warns. */
  public playSunRayCharge(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    const dur = 0.85;

    // 1. Rising turbine/energy whine (pair of detuned non-harmonic oscillators)
    const freqs = [
      { start: 118, end: 760, type: 'sawtooth' as OscillatorType, peak: 0.14 },
      { start: 173, end: 1130, type: 'triangle' as OscillatorType, peak: 0.11 },
    ];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = f.type;
      osc.frequency.setValueAtTime(f.start, now);
      osc.frequency.exponentialRampToValueAtTime(f.end, now + dur);

      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(f.start * 2.2, now);
      filt.frequency.exponentialRampToValueAtTime(f.end * 2.4, now + dur);
      filt.Q.value = 2.5;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(f.peak, now + dur * 0.88);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(filt);
      filt.connect(gain);
      gain.connect(bus);
      osc.start(now);
      osc.stop(now + dur + 0.01);
    }

    // 2. Rising static crackle hiss with subtle 24Hz energy flutter
    const stat = this.createNoiseSource(ctx, false);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(600, now);
    bp.frequency.exponentialRampToValueAtTime(4200, now + dur);
    bp.Q.value = 2.0;

    const flutterGain = ctx.createGain();
    flutterGain.gain.setValueAtTime(0.65, now);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(24, now);
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.setValueAtTime(0.3, now);
    lfo.connect(lfoAmt);
    lfoAmt.connect(flutterGain.gain);

    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.24, now + dur * 0.92);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    stat.connect(bp);
    bp.connect(flutterGain);
    flutterGain.connect(sGain);
    sGain.connect(bus);

    stat.start(now, this.randomNoiseOffset(false), dur + 0.01);
    lfo.start(now);
    lfo.stop(now + dur + 0.01);
  }

  /** Massive, searing full-screen Sun Ray beam blast (sawtooth/noise roar + heavy low-end impact). */
  public playSunRayFire(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    const dur = 0.68;

    // 1. Heavy low-end concussive beam ignition impact
    const punch = ctx.createOscillator();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(115, now);
    punch.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    const pGain = ctx.createGain();
    pGain.gain.setValueAtTime(0.45, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    punch.connect(pGain);
    pGain.connect(bus);
    punch.start(now);
    punch.stop(now + 0.34);

    // 2. Layered searing sawtooth beam roar with jitter modulation
    const beamOsc1 = ctx.createOscillator();
    beamOsc1.type = 'sawtooth';
    beamOsc1.frequency.setValueAtTime(108, now);
    beamOsc1.frequency.linearRampToValueAtTime(86, now + dur);

    const beamOsc2 = ctx.createOscillator();
    beamOsc2.type = 'sawtooth';
    beamOsc2.frequency.setValueAtTime(167, now);
    beamOsc2.frequency.linearRampToValueAtTime(124, now + dur);

    const beamLp = ctx.createBiquadFilter();
    beamLp.type = 'lowpass';
    beamLp.frequency.setValueAtTime(2800, now);
    beamLp.frequency.exponentialRampToValueAtTime(720, now + dur);

    const beamGain = ctx.createGain();
    beamGain.gain.setValueAtTime(0.24, now);
    beamGain.gain.setValueAtTime(0.22, now + dur * 0.72);
    beamGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    beamOsc1.connect(beamLp);
    beamOsc2.connect(beamLp);
    beamLp.connect(beamGain);
    beamGain.connect(bus);
    beamOsc1.start(now);
    beamOsc2.start(now);
    beamOsc1.stop(now + dur + 0.02);
    beamOsc2.stop(now + dur + 0.02);

    // 3. Searing full-spectrum plasma/heat noise roar
    const roarNoise = this.createNoiseSource(ctx, false);
    const nBp = ctx.createBiquadFilter();
    nBp.type = 'bandpass';
    nBp.frequency.setValueAtTime(1650, now);
    nBp.frequency.exponentialRampToValueAtTime(520, now + dur);
    nBp.Q.value = 0.75;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.38, now);
    nGain.gain.setValueAtTime(0.32, now + dur * 0.7);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    roarNoise.connect(nBp);
    nBp.connect(nGain);
    nGain.connect(bus);
    roarNoise.start(now, this.randomNoiseOffset(false), dur + 0.02);
  }

  /** Mechanical lock-on click + jet/thruster ignition whoosh (sharper tracking whistle for homing). */
  public playRocketLaunch(isHoming = true): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // 1. Crisp mechanical lock-on latch click
    const click = this.createNoiseSource(ctx, false);
    const cHp = ctx.createBiquadFilter();
    cHp.type = 'bandpass';
    cHp.frequency.setValueAtTime(isHoming ? 3200 : 2100, now);
    cHp.Q.value = 4.0;
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.26, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    click.connect(cHp);
    cHp.connect(cGain);
    cGain.connect(bus);
    click.start(now, this.randomNoiseOffset(false), 0.035);

    // 2. Jet/thruster ignition whoosh (0.028s after click)
    const ignStart = now + 0.028;
    const dur = 0.42;
    const jet = this.createNoiseSource(ctx, false);
    const jetBp = ctx.createBiquadFilter();
    jetBp.type = 'bandpass';
    jetBp.Q.value = isHoming ? 1.8 : 1.25;
    jetBp.frequency.setValueAtTime(340, ignStart);
    jetBp.frequency.exponentialRampToValueAtTime(isHoming ? 2200 : 1550, ignStart + 0.14);
    jetBp.frequency.exponentialRampToValueAtTime(460, ignStart + dur);

    const jetGain = ctx.createGain();
    jetGain.gain.setValueAtTime(0.005, ignStart);
    jetGain.gain.linearRampToValueAtTime(0.32, ignStart + 0.065);
    jetGain.gain.exponentialRampToValueAtTime(0.001, ignStart + dur);

    jet.connect(jetBp);
    jetBp.connect(jetGain);
    jetGain.connect(bus);
    jet.start(ignStart, this.randomNoiseOffset(false), dur + 0.02);

    // 3. Thruster turbine whistle (guided missile gets sharper pulsing seeker whistle)
    const osc = ctx.createOscillator();
    osc.type = isHoming ? 'sawtooth' : 'triangle';
    const oBp = ctx.createBiquadFilter();
    oBp.type = 'bandpass';
    oBp.frequency.setValueAtTime(isHoming ? 1150 : 520, ignStart);
    oBp.Q.value = isHoming ? 3.2 : 1.5;

    if (isHoming) {
      osc.frequency.setValueAtTime(420, ignStart);
      osc.frequency.exponentialRampToValueAtTime(980, ignStart + 0.12);
      osc.frequency.exponentialRampToValueAtTime(560, ignStart + 0.36);
    } else {
      osc.frequency.setValueAtTime(190, ignStart);
      osc.frequency.exponentialRampToValueAtTime(440, ignStart + 0.11);
      osc.frequency.exponentialRampToValueAtTime(140, ignStart + 0.34);
    }

    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(isHoming ? 0.15 : 0.12, ignStart);
    oGain.gain.exponentialRampToValueAtTime(0.001, ignStart + 0.38);

    osc.connect(oBp);
    oBp.connect(oGain);
    oGain.connect(bus);
    osc.start(ignStart);
    osc.stop(ignStart + 0.4);
  }

  /** Metallic clang/damage tick when the player shoots a rocket hand. */
  public playRocketHit(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    if (now - this.lastRocketHitTime < 0.035) return;
    this.lastRocketHitTime = now;

    // Short metallic surface impact burst
    const impact = this.createNoiseSource(ctx, false);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800 + Math.random() * 600, now);
    bp.Q.value = 4.5;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.22, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    impact.connect(bp);
    bp.connect(nGain);
    nGain.connect(bus);
    impact.start(now, this.randomNoiseOffset(false), 0.05);

    // Dissonant inharmonic metallic clang transient (not a musical tone)
    const partials = [1185, 1790];
    for (const freq of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq + (Math.random() - 0.5) * 90, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.78, now + 0.048);

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 950;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.065, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.052);

      osc.connect(hp);
      hp.connect(gain);
      gain.connect(bus);
      osc.start(now);
      osc.stop(now + 0.055);
    }
  }

  /** Punchy mid-air explosion + crisp rising static/energy surge (zero musical chimes/notes). */
  public playRocketDestroy(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // 1. Punchy mid-air blast boom
    this.emitFilteredNoise(ctx, bus, now, 0.28, 'bandpass', 680, 0.85, 0.38);

    const boom = ctx.createOscillator();
    boom.type = 'triangle';
    boom.frequency.setValueAtTime(160, now);
    boom.frequency.exponentialRampToValueAtTime(38, now + 0.24);
    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(0.38, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    boom.connect(bGain);
    bGain.connect(bus);
    boom.start(now);
    boom.stop(now + 0.28);

    // 2. Crisp rising static/energy surge (Super charge feedback — pure filtered noise, zero melody)
    const surgeStart = now + 0.05;
    const surgeDur = 0.26;
    const surge = this.createNoiseSource(ctx, false);
    const sBp = ctx.createBiquadFilter();
    sBp.type = 'bandpass';
    sBp.frequency.setValueAtTime(750, surgeStart);
    sBp.frequency.exponentialRampToValueAtTime(4800, surgeStart + surgeDur);
    sBp.Q.value = 3.2;

    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.005, surgeStart);
    sGain.gain.linearRampToValueAtTime(0.24, surgeStart + surgeDur * 0.72);
    sGain.gain.exponentialRampToValueAtTime(0.001, surgeStart + surgeDur);

    surge.connect(sBp);
    sBp.connect(sGain);
    sGain.connect(bus);
    surge.start(surgeStart, this.randomNoiseOffset(false), surgeDur + 0.02);
  }

  // ============================================================================
  // 4. SOLAR AWAKENING (PHASE 2) & PHARAOH ROAR SFX
  // ============================================================================

  /**
   * Deep vacuum/absorption inward whoosh building into a massive shockwave boom
   * and a layered Ancient Pharaoh Colossus roar as he grows into Phase 2.
   */
  public playSolarAwakening(siphonDuration = 1.1): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    const siphonDur = Math.max(0.45, siphonDuration);

    // 1. Inward vacuum absorption whoosh (rising pink + white noise swell)
    const vacNoise = this.createNoiseSource(ctx, true);
    const vacBp = ctx.createBiquadFilter();
    vacBp.type = 'bandpass';
    vacBp.frequency.setValueAtTime(160, now);
    vacBp.frequency.exponentialRampToValueAtTime(1550, now + siphonDur);
    vacBp.Q.setValueAtTime(1.4, now);
    vacBp.Q.linearRampToValueAtTime(4.2, now + siphonDur);

    const vacGain = ctx.createGain();
    vacGain.gain.setValueAtTime(0.005, now);
    vacGain.gain.exponentialRampToValueAtTime(0.42, now + siphonDur * 0.94);
    vacGain.gain.exponentialRampToValueAtTime(0.001, now + siphonDur + 0.04);

    vacNoise.connect(vacBp);
    vacBp.connect(vacGain);
    vacGain.connect(bus);
    vacNoise.start(now, this.randomNoiseOffset(true), siphonDur + 0.06);

    // 2. Deep inward pressure turbine hum rising into the peak
    const hum = ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.setValueAtTime(58, now);
    hum.frequency.exponentialRampToValueAtTime(220, now + siphonDur);

    const humLp = ctx.createBiquadFilter();
    humLp.type = 'lowpass';
    humLp.frequency.setValueAtTime(180, now);
    humLp.frequency.exponentialRampToValueAtTime(980, now + siphonDur);

    const humGain = ctx.createGain();
    humGain.gain.setValueAtTime(0.005, now);
    humGain.gain.linearRampToValueAtTime(0.24, now + siphonDur * 0.92);
    humGain.gain.exponentialRampToValueAtTime(0.001, now + siphonDur + 0.04);

    hum.connect(humLp);
    humLp.connect(humGain);
    humGain.connect(bus);
    hum.start(now);
    hum.stop(now + siphonDur + 0.05);
  }

  /** Massive shockwave boom + colossal roar triggered at the exact Phase 2 growth burst. */
  public playSolarAwakeningBurst(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // 1. Massive concussive shockwave sub-boom
    const shock = ctx.createOscillator();
    shock.type = 'sine';
    shock.frequency.setValueAtTime(120, now);
    shock.frequency.exponentialRampToValueAtTime(26, now + 0.55);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.55, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    shock.connect(sGain);
    sGain.connect(bus);
    shock.start(now);
    shock.stop(now + 0.6);

    // 2. Wide expanding pressure wave burst
    this.emitFilteredNoise(ctx, bus, now, 0.48, 'lowpass', 1450, 0.7, 0.42);

    // 3. Layered Ancient Pharaoh Colossus roar right behind the shockwave
    this.emitPharaohRoarInternal(ctx, bus, now + 0.06, 'intro', 1.15);
  }

  /**
   * Synthesized deep, resonant Ancient Pharaoh / Golden Colossus roar
   * (layered low pitch-bent oscillators + vocal-formant filtered noise, zero melody).
   */
  public playPharaohRoar(type: PharaohRoarType): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    this.emitPharaohRoarInternal(ctx, bus, ctx.currentTime, type, 1.0);
  }

  private emitPharaohRoarInternal(
    ctx: AudioContext,
    bus: AudioNode,
    start: number,
    type: PharaohRoarType,
    volumeScale: number
  ): void {
    const dur = type === 'taunt' ? 0.52 : type === 'defeat' ? 1.38 : 0.88;
    const startPitch = type === 'taunt' ? 132 : type === 'defeat' ? 124 : 112;
    const peakPitch = type === 'taunt' ? 168 : type === 'defeat' ? 110 : 148;
    const endPitch = type === 'taunt' ? 78 : type === 'defeat' ? 42 : 68;

    // Formant filter bank (F1 chest resonance + F2 guttural throat snarl)
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 3.2;
    f1.frequency.setValueAtTime(340, start);
    f1.frequency.linearRampToValueAtTime(type === 'defeat' ? 240 : 540, start + dur * 0.35);
    f1.frequency.exponentialRampToValueAtTime(210, start + dur);

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = 4.0;
    f2.frequency.setValueAtTime(920, start);
    f2.frequency.linearRampToValueAtTime(type === 'taunt' ? 1420 : 1180, start + dur * 0.32);
    f2.frequency.exponentialRampToValueAtTime(480, start + dur);

    const roarBus = ctx.createGain();
    roarBus.gain.setValueAtTime(0.001, start);
    roarBus.gain.linearRampToValueAtTime(0.42 * volumeScale, start + Math.min(0.11, dur * 0.18));
    roarBus.gain.setValueAtTime(0.36 * volumeScale, start + dur * 0.65);
    roarBus.gain.exponentialRampToValueAtTime(0.001, start + dur);

    // Guttural vocal-cord LFO flutter (18-24Hz growl roughness)
    const growlLfo = ctx.createOscillator();
    growlLfo.type = 'sine';
    growlLfo.frequency.setValueAtTime(type === 'taunt' ? 25 : 19, start);
    const growlDepth = ctx.createGain();
    growlDepth.gain.setValueAtTime(14, start);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(startPitch, start);
    osc1.frequency.linearRampToValueAtTime(peakPitch, start + dur * 0.25);
    osc1.frequency.exponentialRampToValueAtTime(endPitch, start + dur);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(startPitch * 0.71, start);
    osc2.frequency.linearRampToValueAtTime(peakPitch * 0.71, start + dur * 0.25);
    osc2.frequency.exponentialRampToValueAtTime(endPitch * 0.68, start + dur);

    growlLfo.connect(growlDepth);
    growlDepth.connect(osc1.frequency);
    growlDepth.connect(osc2.frequency);

    // Breathy roar air-rush noise fed into the same formants
    const breath = this.createNoiseSource(ctx, true);
    const breathGain = ctx.createGain();
    breathGain.gain.setValueAtTime(0.65, start);

    osc1.connect(f1);
    osc2.connect(f1);
    osc1.connect(f2);
    breath.connect(breathGain);
    breathGain.connect(f1);
    breathGain.connect(f2);

    f1.connect(roarBus);
    f2.connect(roarBus);
    roarBus.connect(bus);

    osc1.start(start);
    osc2.start(start);
    growlLfo.start(start);
    breath.start(start, this.randomNoiseOffset(true), dur + 0.03);
    osc1.stop(start + dur + 0.03);
    osc2.stop(start + dur + 0.03);
    growlLfo.stop(start + dur + 0.03);

    // For defeat knockout roar, layer collapsing stone rumble echoing underneath
    if (type === 'defeat') {
      const crumble = this.createNoiseSource(ctx, true);
      const cLp = ctx.createBiquadFilter();
      cLp.type = 'lowpass';
      cLp.frequency.setValueAtTime(520, start + 0.15);
      cLp.frequency.exponentialRampToValueAtTime(110, start + dur);
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.001, start + 0.15);
      cGain.gain.linearRampToValueAtTime(0.32, start + 0.35);
      cGain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      crumble.connect(cLp);
      cLp.connect(cGain);
      cGain.connect(bus);
      crumble.start(start + 0.15, this.randomNoiseOffset(true), dur);
    }
  }

  // ============================================================================
  // 5. CORE PLAYER, UI & GENERAL COMBAT SFX (100% PURE NON-MUSICAL SFX)
  // ============================================================================

  public playShoot(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    if (now - this.lastShootTime < 0.055) return;
    this.lastShootTime = now;

    // Crisp biplane mechanical pop + short muzzle air snap
    const snap = this.createNoiseSource(ctx, false);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400 + Math.random() * 260, now);
    bp.Q.value = 1.6;
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.11, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
    snap.connect(bp);
    bp.connect(sGain);
    sGain.connect(bus);
    snap.start(now, this.randomNoiseOffset(false), 0.042);

    const thump = ctx.createOscillator();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(310 + Math.random() * 35, now);
    thump.frequency.exponentialRampToValueAtTime(110, now + 0.045);
    const tGain = ctx.createGain();
    tGain.gain.setValueAtTime(0.09, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
    thump.connect(tGain);
    tGain.connect(bus);
    thump.start(now);
    thump.stop(now + 0.052);
  }

  public playHit(weakPoint = false): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    if (now - this.lastHitTime < 0.035) return;
    this.lastHitTime = now;

    // Non-musical impact thud (body) or crisp static crackle pop (weak point crit)
    this.emitFilteredNoise(
      ctx,
      bus,
      now,
      weakPoint ? 0.065 : 0.045,
      'bandpass',
      weakPoint ? 2900 : 760,
      weakPoint ? 2.4 : 1.2,
      weakPoint ? 0.2 : 0.12
    );

    const osc = ctx.createOscillator();
    osc.type = weakPoint ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(weakPoint ? 480 : 190, now);
    osc.frequency.exponentialRampToValueAtTime(weakPoint ? 170 : 75, now + 0.05);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(weakPoint ? 0.12 : 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playBlockBreak(): void {
    this.playObeliskDestroy();
  }

  public playPlayerHit(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    this.emitFilteredNoise(ctx, bus, now, 0.24, 'bandpass', 540, 0.9, 0.36);

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.26);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 650;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  /** Pure energy/turbine charge-ready hiss + mechanical latch (no musical arpeggio or chime). */
  public playSuperReady(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // Rising pressurized air/energy turbine spin-up
    const src = this.createNoiseSource(ctx, false);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(600, now);
    bp.frequency.exponentialRampToValueAtTime(3800, now + 0.22);
    bp.Q.value = 3.0;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(bus);
    src.start(now, this.randomNoiseOffset(false), 0.3);

    // Crisp mechanical capacitor lock-in snap
    this.emitFilteredNoise(ctx, bus, now + 0.2, 0.045, 'highpass', 2600, 1.5, 0.22);
  }

  /** Heavy plasma-turbine Super Mega-Beam roar (pure non-musical blast). */
  public playSuperBlast(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    const dur = 0.56;

    this.emitFilteredNoise(ctx, bus, now, dur, 'bandpass', 1350, 0.75, 0.36);

    const sub = ctx.createOscillator();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(115, now);
    sub.frequency.exponentialRampToValueAtTime(52, now + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1200, now);
    lp.frequency.exponentialRampToValueAtTime(360, now + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    sub.connect(lp);
    lp.connect(g);
    g.connect(bus);
    sub.start(now);
    sub.stop(now + dur + 0.02);
  }

  /** Mechanical pressure-charge telegraph cue for non-Pharaoh ranged attacks. */
  public playTelegraph(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    const src = this.createNoiseSource(ctx, false);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(1900, now + 0.22);
    bp.Q.value = 3.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(bus);
    src.start(now, this.randomNoiseOffset(false), 0.28);
  }

  /** Triple concussive knockout explosions + stone/metal collapse (zero musical fanfare). */
  public playBossDefeat(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.16;
      this.emitFilteredNoise(ctx, bus, t, 0.28, 'lowpass', 950 - i * 160, 0.8, 0.36);

      const boom = ctx.createOscillator();
      boom.type = 'triangle';
      boom.frequency.setValueAtTime(135 - i * 18, t);
      boom.frequency.exponentialRampToValueAtTime(30, t + 0.25);
      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.36, t);
      bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      boom.connect(bGain);
      bGain.connect(bus);
      boom.start(t);
      boom.stop(t + 0.3);
    }
  }

  /** Sputtering biplane engine stall & descending air-pressure hiss (zero trombone melody). */
  public playGameOver(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // Sputtering engine wind-down coughs
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.18;
      const cough = ctx.createOscillator();
      cough.type = 'sawtooth';
      cough.frequency.setValueAtTime(115 - i * 22, t);
      cough.frequency.exponentialRampToValueAtTime(42 - i * 6, t + 0.14);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 380;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      cough.connect(lp);
      lp.connect(g);
      g.connect(bus);
      cough.start(t);
      cough.stop(t + 0.16);
    }

    // Long fading air-hiss / crash settle
    const hiss = this.createNoiseSource(ctx, true);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1100, now + 0.35);
    lp.frequency.exponentialRampToValueAtTime(180, now + 1.05);
    const hGain = ctx.createGain();
    hGain.gain.setValueAtTime(0.001, now + 0.35);
    hGain.gain.linearRampToValueAtTime(0.24, now + 0.45);
    hGain.gain.exponentialRampToValueAtTime(0.001, now + 1.08);
    hiss.connect(lp);
    lp.connect(hGain);
    hGain.connect(bus);
    hiss.start(now + 0.35, this.randomNoiseOffset(true), 0.78);
  }

  /** Crisp mechanical brass switch click (no musical note). */
  public playUiClick(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    this.emitFilteredNoise(ctx, bus, now, 0.026, 'bandpass', 2400, 2.2, 0.18);
  }

  // Backward-compatible delegates routed to pure SFX implementations
  public playSolarAbsorb(duration = 1.1): void {
    this.playSolarAwakening(duration);
  }

  public playPowerUpChord(): void {
    this.playSolarAwakeningBurst();
  }

  public playRocketWhoosh(isHoming = true): void {
    this.playRocketLaunch(isHoming);
  }

  public playRocketExplode(): void {
    this.playRocketDestroy();
  }

  private emitFilteredNoise(
    ctx: AudioContext,
    bus: AudioNode,
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    cutoffHz: number,
    q: number,
    volume: number
  ): void {
    const source = this.createNoiseSource(ctx, false);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(cutoffHz, startTime);
    filter.Q.value = q;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    source.start(startTime, this.randomNoiseOffset(false), duration + 0.015);
  }
}

export const retroAudio = new RetroAudio();
