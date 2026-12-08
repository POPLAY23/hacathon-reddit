/**
 * 100% Procedural Web Audio API SFX & Ambience Engine for Daily Boss Blitz.
 * - Pure natural ambience & physical/sci-fi SFX only (no musical melodies, chords, arpeggios, or chimes).
 * - Routes all audio through a DynamicsCompressorNode + Master GainNode (controlled by volume slider).
 * - Pre-allocates reusable white/pink noise buffers for zero per-frame GC spikes at 60fps.
 */

export type PharaohRoarType = 'intro' | 'taunt' | 'defeat';

type SampleKey =
  | 'sunlightBeam'
  | 'absorbingSun'
  | 'bossRoar'
  | 'kitsuneHowl'
  | 'kitsuneTransformBurst'
  | 'kitsuneBiteTelegraph'
  | 'kitsuneBiteSnap'
  | 'kitsuneTailRayCharge'
  | 'kitsuneTailRayFire'
  | 'kitsuneFireballVolley'
  | 'kitsuneMoonBlade'
  | 'kitsuneToriiDestroy'
  | 'obstacleStoneDestroy'
  | 'kitsuneMoonLaunch'
  | 'kitsuneOrbLaser'
  | 'kitsuneOrbCharge'
  | 'kitsunePhase2Burst'
  | 'kitsuneAmbience'
  | 'poseidonAmbience'
  | 'poseidonTridentCharge'
  | 'poseidonTridentSwirl'
  | 'poseidonTridentCatch'
  | 'poseidonTridentCommand'
  | 'poseidonFishWave'
  | 'poseidonEarthshakerSlam'
  | 'poseidonRiptideJet'
  | 'poseidonDebrisBreak'
  | 'poseidonAwaken'
  | 'poseidonPhase2Roar'
  | 'poseidonDefeat'
  | 'poseidonThunder'
  | 'thorAmbience'
  | 'thorMjolnirTelegraph'
  | 'thorMjolnirThrow'
  | 'thorMjolnirApex'
  | 'thorMjolnirDeflect'
  | 'thorMjolnirCatch'
  | 'thorSkyfallTelegraph'
  | 'thorThunderStrike'
  | 'thorShieldSummon'
  | 'thorShieldShatter'
  | 'thorLightningGrab'
  | 'thorLightningThrow'
  | 'thorBifrostCharge'
  | 'thorBifrostFire'
  | 'thorPhase2Awakening'
  | 'thorPhase2Laugh'
  | 'thorGlassHit'
  | 'thorGlassShatter'
  | 'thorSnowyWind'
  | 'thorPhase2Storm'
  | 'thorHardThunder'
  | 'raSunFlare'
  | 'raLittleSun';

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

interface KitsuneAmbienceNodes {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

interface ThorAmbienceNodes {
  windSource: AudioBufferSourceNode | null;
  windGain: GainNode | null;
  stormSource: AudioBufferSourceNode | null;
  stormGain: GainNode | null;
}

interface UnderwaterAmbienceNodes {
  source: AudioBufferSourceNode;
  lowpass: BiquadFilterNode;
  bandpass: BiquadFilterNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  subGain: GainNode;
  washGain: GainNode;
  masterGain: GainNode;
}

export class RetroAudio {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;

  // Pre-allocated noise buffers & saturation curve reused across all SFX and looping ambience
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private brownNoiseBuffer: AudioBuffer | null = null;
  private softClipCurve: Float32Array<ArrayBuffer> | null = null;

  // Decoded MP3 AudioBuffers for signature boss & obstacle SFX (loaded lazily per boss)
  private sampleBuffers: Partial<Record<SampleKey, AudioBuffer>> = {};
  private loadedAudioBosses = new Set<number>();
  private activeBossId = 0;

  private volume: number = DEFAULT_VOLUME; // 0..100
  private muted: boolean = false;

  // Throttle timestamps for high-frequency SFX
  private lastShootTime = 0;
  private lastHitTime = 0;
  private lastObeliskHitTime = 0;
  private lastRocketHitTime = 0;
  private lastObeliskSpawnTime = 0;
  private lastUnderwaterHitTime = 0;
  private lastFishPopTime = 0;

  // Continuous howling desert wind state (Pharaoh)
  private windNodes: WindNodes | null = null;
  private windDesired = false;
  private windPhase: 1 | 2 = 1;
  private windPaused = false;

  // Continuous Japanese night bamboo forest ambience loop (Kitsune, 22%-28% gain)
  private kitsuneAmbienceNodes: KitsuneAmbienceNodes | null = null;
  private kitsuneAmbienceDesired = false;
  private kitsuneAmbiencePhase: 1 | 2 = 1;
  private kitsuneAmbiencePaused = false;

  // Continuous Asgard snowy wind (Phase 1) -> hard thunder storm (Phase 2) ambience loop
  private thorAmbienceNodes: ThorAmbienceNodes | null = null;
  private thorAmbienceDesired = false;
  private thorAmbiencePhase: 1 | 2 = 1;
  private thorAmbiencePaused = false;

  // Continuous deep underwater Atlantis abyss ambience loop (Poseidon, 22%-28% gain)
  private underwaterNodes: UnderwaterAmbienceNodes | null = null;
  private underwaterDesired = false;
  private underwaterPhase: 1 | 2 = 1;
  private underwaterPaused = false;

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

    // Automatically unlock AudioContext on the very first user gesture anywhere in the window
    if (typeof window !== 'undefined') {
      const onFirstGesture = () => {
        this.unlock();
        if (this.ctx && this.ctx.state === 'running') {
          window.removeEventListener('pointerdown', onFirstGesture, true);
          window.removeEventListener('keydown', onFirstGesture, true);
          window.removeEventListener('touchstart', onFirstGesture, true);
        }
      };
      window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
      window.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });
      window.addEventListener('touchstart', onFirstGesture, { capture: true, passive: true });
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

  /** Sets the active boss and lazily preloads only its MP3 samples once AudioContext is unlocked. */
  public setActiveBoss(bossId: number): void {
    this.activeBossId = bossId;
    if (this.ctx) {
      this.preloadBossSamples(this.ctx, bossId);
    }
  }

  /**
   * Safely unlocks/resumes AudioContext on user gesture (click/keypress) without throwing autoplay errors.
   */
  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      try {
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
        this.preloadBossSamples(this.ctx, this.activeBossId);
      } catch {
        this.ctx = null;
        this.compressor = null;
        this.masterGain = null;
        return;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx
        .resume()
        .then(() => {
          if (this.windDesired && !this.windNodes) {
            this.buildDesertWindGraph();
          }
          if (this.kitsuneAmbienceDesired && !this.kitsuneAmbienceNodes) {
            this.buildKitsuneAmbienceGraph();
          }
          if (this.underwaterDesired && !this.underwaterNodes) {
            this.buildUnderwaterAmbienceGraph();
          }
          if (this.thorAmbienceDesired && !this.thorAmbienceNodes) {
            this.buildThorAmbienceGraph();
          }
        })
        .catch(() => {
          // Autoplay policy blocked resume until next user gesture — fail silently
        });
    } else {
      if (this.windDesired && !this.windNodes) {
        this.buildDesertWindGraph();
      }
      if (this.kitsuneAmbienceDesired && !this.kitsuneAmbienceNodes) {
        this.buildKitsuneAmbienceGraph();
      }
      if (this.underwaterDesired && !this.underwaterNodes) {
        this.buildUnderwaterAmbienceGraph();
      }
          if (this.thorAmbienceDesired && !this.thorAmbienceNodes) {
            this.buildThorAmbienceGraph();
          }
    }
  }

  private disconnectNodes(nodes: readonly AudioNode[]): void {
    for (let i = 0; i < nodes.length; i++) {
      try {
        nodes[i].disconnect();
      } catch {
        // Already disconnected
      }
    }
  }

  private scheduleDisconnect(source: AudioScheduledSourceNode, ...nodes: AudioNode[]): void {
    source.onended = () => {
      source.onended = null;
      try {
        source.disconnect();
      } catch {
        // Ignore
      }
      this.disconnectNodes(nodes);
    };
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

    // 3. Seamless 4-second brown noise buffer for deep, warm sub-rumbles & solar flares
    const brownLen = Math.floor(sampleRate * 4);
    const brownBuf = ctx.createBuffer(1, brownLen, sampleRate);
    const brownData = brownBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < brownLen; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      brownData[i] = Math.max(-1, Math.min(1, lastOut * 3.4));
    }
    const brownFade = Math.min(Math.floor(sampleRate * 0.25), Math.floor(brownLen / 4));
    for (let i = 0; i < brownFade; i++) {
      const t = i / brownFade;
      const endIdx = brownLen - brownFade + i;
      brownData[endIdx] = brownData[endIdx] * (1 - t) + brownData[i] * t;
    }
    this.brownNoiseBuffer = brownBuf;

    // 4. Pre-baked warm soft-clipping WaveShaper curve
    this.softClipCurve = this.makeSoftClipCurve(22);
  }

  private preloadBossSamples(ctx: AudioContext, bossId: number): void {
    if (this.loadedAudioBosses.has(bossId) || typeof fetch === 'undefined') return;
    this.loadedAudioBosses.add(bossId);

    const byBoss: Record<number, { key: SampleKey; url: string }[]> = {
      0: [
        { key: 'sunlightBeam', url: '/audio/sunlight-beam.mp3' },
        { key: 'absorbingSun', url: '/audio/absorbing-the-sun.mp3' },
        { key: 'bossRoar', url: '/audio/boss-roar.mp3' },
        { key: 'obstacleStoneDestroy', url: '/audio/obstacle-stone-destroy.mp3' },
        { key: 'raSunFlare', url: '/audio/ra-sun-flare.mp3' },
        { key: 'raLittleSun', url: '/audio/ra-little-sun.mp3' },
      ],
      1: [
        { key: 'kitsuneHowl', url: '/audio/kitsune-howl.mp3' },
        { key: 'kitsuneTransformBurst', url: '/audio/kitsune-transform-burst.mp3' },
        { key: 'kitsuneBiteTelegraph', url: '/audio/kitsune-bite-telegraph.mp3' },
        { key: 'kitsuneBiteSnap', url: '/audio/kitsune-bite-snap.mp3' },
        { key: 'kitsuneTailRayCharge', url: '/audio/kitsune-tail-ray-charge.mp3' },
        { key: 'kitsuneTailRayFire', url: '/audio/kitsune-tail-ray-fire.mp3' },
        { key: 'kitsuneFireballVolley', url: '/audio/kitsune-fireball-volley.mp3' },
        { key: 'kitsuneMoonBlade', url: '/audio/kitsune-moon-blade.mp3' },
        { key: 'kitsuneToriiDestroy', url: '/sfx/kitsune/kitsune_wood_collapse.mp3' },
        { key: 'kitsuneMoonLaunch', url: '/sfx/kitsune/kitsune_moon_launch.mp3' },
        { key: 'kitsuneOrbLaser', url: '/sfx/kitsune/kitsune_orb_laser.mp3' },
        { key: 'kitsuneOrbCharge', url: '/sfx/kitsune/kitsune_orb_charge.mp3' },
        { key: 'kitsunePhase2Burst', url: '/sfx/kitsune/kitsune_phase2_burst.mp3' },
        { key: 'kitsuneAmbience', url: '/sfx/kitsune/kitsune_ambience.mp3' },
      ],
      2: [
        { key: 'poseidonAmbience', url: '/sfx/poseidon/poseidon_ambience.mp3' },
        { key: 'poseidonTridentCharge', url: '/sfx/poseidon/poseidon_trident_charge.mp3' },
        { key: 'poseidonTridentSwirl', url: '/sfx/poseidon/poseidon_trident_swirl.mp3' },
        { key: 'poseidonTridentCatch', url: '/sfx/poseidon/poseidon_trident_catch.mp3' },
        { key: 'poseidonTridentCommand', url: '/sfx/poseidon/poseidon_trident_command.mp3' },
        { key: 'poseidonFishWave', url: '/sfx/poseidon/poseidon_fish_wave.mp3' },
        { key: 'poseidonEarthshakerSlam', url: '/sfx/poseidon/poseidon_earthshaker_slam.mp3' },
        { key: 'poseidonRiptideJet', url: '/sfx/poseidon/poseidon_riptide_jet.mp3' },
        { key: 'poseidonDebrisBreak', url: '/sfx/poseidon/poseidon_debris_break.mp3' },
        { key: 'poseidonAwaken', url: '/sfx/poseidon/poseidon_awaken.mp3' },
        { key: 'poseidonPhase2Roar', url: '/sfx/poseidon/poseidon_phase2_roar.mp3' },
        { key: 'poseidonDefeat', url: '/sfx/poseidon/poseidon_defeat.mp3' },
        { key: 'poseidonThunder', url: '/sfx/poseidon/poseidon_thunder.mp3' },
      ],
      3: [
        { key: 'thorAmbience', url: '/sfx/thor/thor_ambience.mp3' },
        { key: 'thorMjolnirTelegraph', url: '/sfx/thor/thor_mjolnir_telegraph.mp3' },
        { key: 'thorMjolnirThrow', url: '/sfx/thor/thor_mjolnir_throw.mp3' },
        { key: 'thorMjolnirApex', url: '/sfx/thor/thor_mjolnir_apex.mp3' },
        { key: 'thorMjolnirDeflect', url: '/sfx/thor/thor_mjolnir_deflect.mp3' },
        { key: 'thorMjolnirCatch', url: '/sfx/thor/thor_mjolnir_catch.mp3' },
        { key: 'thorSkyfallTelegraph', url: '/sfx/thor/thor_skyfall_telegraph.mp3' },
        { key: 'thorThunderStrike', url: '/sfx/thor/thor_thunder_strike.mp3' },
        { key: 'thorShieldSummon', url: '/sfx/thor/thor_shield_summon.mp3' },
        { key: 'thorShieldShatter', url: '/sfx/thor/thor_shield_shatter.mp3' },
        { key: 'thorLightningGrab', url: '/sfx/thor/thor_lightning_grab.mp3' },
        { key: 'thorLightningThrow', url: '/sfx/thor/thor_lightning_throw.mp3' },
        { key: 'thorBifrostCharge', url: '/sfx/thor/thor_bifrost_charge.mp3' },
        { key: 'thorBifrostFire', url: '/sfx/thor/thor_bifrost_fire.mp3' },
        { key: 'thorPhase2Awakening', url: '/sfx/thor/thor_phase2_awakening.mp3' },
        { key: 'thorPhase2Laugh', url: '/sfx/thor/thor_phase2_laugh.mp3' },
        { key: 'thorGlassHit', url: '/sfx/thor/thor_glass_hit.mp3' },
        { key: 'thorGlassShatter', url: '/sfx/thor/thor_glass_shatter.mp3' },
        { key: 'thorSnowyWind', url: '/sfx/thor/thor_snowy_wind.mp3' },
        { key: 'thorPhase2Storm', url: '/sfx/thor/thor_phase2_storm.mp3' },
        { key: 'thorHardThunder', url: '/sfx/thor/thor_hard_thunder.mp3' },
        { key: 'obstacleStoneDestroy', url: '/audio/obstacle-stone-destroy.mp3' },
      ],
    };

    const entries = byBoss[bossId] ?? byBoss[0];
    for (const entry of entries) {
      if (this.sampleBuffers[entry.key]) continue;
      void fetch(entry.url)
        .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`HTTP ${res.status}`))))
        .then((buf) => ctx.decodeAudioData(buf))
        .then((decoded) => {
          this.sampleBuffers[entry.key] = decoded;
          if (
            entry.key === 'kitsuneAmbience' &&
            this.kitsuneAmbienceDesired &&
            !this.kitsuneAmbienceNodes &&
            this.ctx &&
            this.ctx.state === 'running'
          ) {
            this.buildKitsuneAmbienceGraph();
          }
          if (
            entry.key === 'poseidonAmbience' &&
            this.underwaterDesired &&
            this.ctx &&
            this.ctx.state === 'running'
          ) {
            this.stopUnderwaterAmbience();
            this.underwaterDesired = true;
            this.buildUnderwaterAmbienceGraph();
          }
          if (
            (entry.key === 'thorSnowyWind' || entry.key === 'thorPhase2Storm') &&
            this.thorAmbienceDesired &&
            this.ctx &&
            this.ctx.state === 'running'
          ) {
            this.buildThorAmbienceGraph();
          }
        })
        .catch(() => {
          // Fallback to procedural Web Audio synthesis if fetch/decode fails
        });
    }
  }

  private playDecodedSample(
    key: SampleKey,
    volume = 0.85,
    maxDuration?: number,
    rateJitter = 0
  ): boolean {
    const buffer = this.sampleBuffers[key];
    const audio = this.getReadyBus();
    if (!buffer || !audio) return false;

    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    if (rateJitter > 0) {
      src.playbackRate.setValueAtTime(1 + (Math.random() * 2 - 1) * rateJitter, now);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);

    src.connect(gain);
    gain.connect(bus);
    this.scheduleDisconnect(src, gain);
    src.start(now);

    if (maxDuration !== undefined && maxDuration > 0.1 && buffer.duration > maxDuration) {
      const fadeStart = now + Math.max(0.05, maxDuration - 0.14);
      gain.gain.setValueAtTime(volume, fadeStart);
      gain.gain.exponentialRampToValueAtTime(0.001, now + maxDuration);
      src.stop(now + maxDuration + 0.02);
    }
    return true;
  }

  private makeSoftClipCurve(amount = 22): Float32Array<ArrayBuffer> {
    const samples = 1024;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    const k = Math.max(1, amount);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((Math.PI + k) * x) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }

  private createSoftClipper(ctx: AudioContext): WaveShaperNode {
    if (!this.softClipCurve) {
      this.softClipCurve = this.makeSoftClipCurve(22);
    }
    const shaper = ctx.createWaveShaper();
    shaper.curve = this.softClipCurve;
    shaper.oversample = '2x';
    return shaper;
  }

  private createBrownNoiseSource(ctx: AudioContext): AudioBufferSourceNode {
    const src = ctx.createBufferSource();
    src.buffer = this.brownNoiseBuffer;
    src.loop = true;
    return src;
  }

  private randomBrownNoiseOffset(): number {
    if (!this.brownNoiseBuffer) return 0;
    return Math.random() * Math.max(0.1, this.brownNoiseBuffer.duration - 0.1);
  }

  private getReadyBus(): { ctx: AudioContext; bus: AudioNode } | null {
    if (this.isMuted()) return null;
    if (!this.ctx || !this.compressor) {
      return null;
    }
    if (this.ctx.state !== 'running') {
      return null;
    }
    if (!this.whiteNoiseBuffer || !this.pinkNoiseBuffer || !this.brownNoiseBuffer) {
      this.initNoiseBuffers(this.ctx);
      this.preloadBossSamples(this.ctx, this.activeBossId);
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
    const allWindNodes: AudioNode[] = [
      nodes.source,
      nodes.lfo1,
      nodes.lfo2,
      nodes.lfo1Gain,
      nodes.lfo2Gain,
      nodes.band1,
      nodes.band2,
      nodes.subLowpass,
      nodes.band1Gain,
      nodes.band2Gain,
      nodes.subGain,
      nodes.windGain,
    ];
    nodes.source.onended = () => {
      nodes.source.onended = null;
      this.disconnectNodes(allWindNodes);
    };
    try {
      nodes.windGain.gain.cancelScheduledValues(now);
      nodes.windGain.gain.setValueAtTime(nodes.windGain.gain.value, now);
      nodes.windGain.gain.linearRampToValueAtTime(0.0001, now + 0.22);
      const stopAt = now + 0.25;
      nodes.source.stop(stopAt);
      nodes.lfo1.stop(stopAt);
      nodes.lfo2.stop(stopAt);
    } catch {
      this.disconnectNodes(allWindNodes);
    }
  }

  // ============================================================================
  // 1B. AMBIENCE LOOP: KITSUNE JAPANESE NIGHT BAMBOO FOREST (55%–68% MIX)
  // ============================================================================

  private getKitsuneAmbienceGain(phase: 1 | 2): number {
    return phase === 2 ? 0.68 : 0.55;
  }

  public startKitsuneAmbience(phase: 1 | 2 = 1): void {
    this.kitsuneAmbienceDesired = true;
    this.kitsuneAmbiencePhase = phase;
    this.kitsuneAmbiencePaused = false;

    if (!this.ctx || !this.compressor) {
      this.unlock();
    }
    if (!this.ctx || !this.compressor || this.ctx.state !== 'running') {
      return;
    }

    if (this.kitsuneAmbienceNodes) {
      this.setKitsuneAmbienceIntensity(phase);
      this.setKitsuneAmbiencePaused(false);
      return;
    }

    this.buildKitsuneAmbienceGraph();
  }

  private buildKitsuneAmbienceGraph(): void {
    const buffer = this.sampleBuffers.kitsuneAmbience;
    if (!this.ctx || !this.compressor || !buffer) return;
    if (this.kitsuneAmbienceNodes) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const gain = ctx.createGain();
    const targetGain = this.kitsuneAmbiencePaused ? 0 : this.getKitsuneAmbienceGain(this.kitsuneAmbiencePhase);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.max(0.0001, targetGain), now + 0.55);

    source.connect(gain);
    gain.connect(this.compressor);
    source.start(now);

    this.kitsuneAmbienceNodes = { source, gain };
  }

  public setKitsuneAmbienceIntensity(phase: 1 | 2): void {
    this.kitsuneAmbiencePhase = phase;
    if (!this.kitsuneAmbienceNodes || !this.ctx) return;
    const now = this.ctx.currentTime;
    const targetGain = this.kitsuneAmbiencePaused ? 0 : this.getKitsuneAmbienceGain(phase);
    this.kitsuneAmbienceNodes.gain.gain.setTargetAtTime(targetGain, now, 0.45);
  }

  public setKitsuneAmbiencePaused(paused: boolean): void {
    this.kitsuneAmbiencePaused = paused;
    if (!this.kitsuneAmbienceNodes || !this.ctx) return;
    const now = this.ctx.currentTime;
    const targetGain = paused ? 0 : this.getKitsuneAmbienceGain(this.kitsuneAmbiencePhase);
    this.kitsuneAmbienceNodes.gain.gain.setTargetAtTime(targetGain, now, 0.08);
  }

  public stopKitsuneAmbience(): void {
    this.kitsuneAmbienceDesired = false;
    this.kitsuneAmbiencePaused = false;
    const nodes = this.kitsuneAmbienceNodes;
    this.kitsuneAmbienceNodes = null;
    if (!nodes || !this.ctx) return;

    const now = this.ctx.currentTime;
    const allNodes: AudioNode[] = [nodes.source, nodes.gain];
    nodes.source.onended = () => {
      nodes.source.onended = null;
      this.disconnectNodes(allNodes);
    };
    try {
      nodes.gain.gain.cancelScheduledValues(now);
      nodes.gain.gain.setValueAtTime(nodes.gain.gain.value, now);
      nodes.gain.gain.linearRampToValueAtTime(0.0001, now + 0.22);
      nodes.source.stop(now + 0.25);
    } catch {
      this.disconnectNodes(allNodes);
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
    this.scheduleDisconnect(rumble, lp, rGain);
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
    this.scheduleDisconnect(scrape, bp, sGain);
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
    this.scheduleDisconnect(sub, subGain);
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
    this.scheduleDisconnect(chip, hp, cGain);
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
    this.scheduleDisconnect(tap, tGain);
    tap.start(now);
    tap.stop(now + 0.055);
  }

  /** Crumbling rock shatter: ElevenLabs stone destruction sample with procedural fallback. */
  public playObeliskDestroy(): void {
    if (this.playDecodedSample('obstacleStoneDestroy', 0.88, undefined, 0.05)) return;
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
    this.scheduleDisconnect(thud, thudGain);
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
      this.scheduleDisconnect(src, hp, gain);
      src.start(start, this.randomNoiseOffset(false), g.dur + 0.01);
    }
  }

  /** Metallic whoosh/whirring spin (AM bandpass noise + sharp air-slice, no musical ring). */
  public playBladeSpinSpawn(): void {
    if (this.playDecodedSample('raLittleSun', 0.86, undefined, 0.05)) return;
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

    this.scheduleDisconnect(src, bp, amGain, env);
    this.scheduleDisconnect(lfo, lfoDepth);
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
    this.scheduleDisconnect(slice, hp, sGain);
    slice.start(now, this.randomNoiseOffset(false), 0.16);
  }

  // ============================================================================
  // 3. PHARAOH SIGNATURE MOVES SFX
  // ============================================================================

  /** Sharp metallic Khopesh swipe followed by rapid scarab buzzing/chittering launch pops. */
  public playKhopeshSlash(projectileCount = 3): void {
    if (this.playDecodedSample('raSunFlare', 0.88, undefined, 0.05)) return;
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
    this.scheduleDisconnect(swipe, bp, swipeGain);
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
      this.scheduleDisconnect(buzz, buzzBp, bGain);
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
      this.scheduleDisconnect(pop, popBp, pGain);
      pop.start(t, this.randomNoiseOffset(false), 0.035);
    }
  }

  /** Warm 0.85s solar power draw + sizzling crackling plasma, cutting cleanly 20ms before fire. */
  public playSunRayCharge(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    const activeDur = 0.83; // Leaves a 20ms breath before the 0.85s blast hits

    // Layer 1: Deep warm power draw (sine + triangle sweeping 90Hz -> 280Hz)
    const drawFilter = ctx.createBiquadFilter();
    drawFilter.type = 'lowpass';
    drawFilter.frequency.setValueAtTime(520, now);
    drawFilter.frequency.linearRampToValueAtTime(860, now + activeDur);

    const drawGain = ctx.createGain();
    drawGain.gain.setValueAtTime(0.005, now);
    drawGain.gain.exponentialRampToValueAtTime(0.28, now + activeDur - 0.02);
    drawGain.gain.linearRampToValueAtTime(0.0001, now + activeDur);

    const sineOsc = ctx.createOscillator();
    sineOsc.type = 'sine';
    sineOsc.frequency.setValueAtTime(90, now);
    sineOsc.frequency.exponentialRampToValueAtTime(280, now + activeDur);

    const triOsc = ctx.createOscillator();
    triOsc.type = 'triangle';
    triOsc.frequency.setValueAtTime(90, now);
    triOsc.frequency.exponentialRampToValueAtTime(280, now + activeDur);

    const triMix = ctx.createGain();
    triMix.gain.setValueAtTime(0.55, now);

    sineOsc.connect(drawFilter);
    triOsc.connect(triMix);
    triMix.connect(drawFilter);
    drawFilter.connect(drawGain);
    drawGain.connect(bus);

    this.scheduleDisconnect(sineOsc, drawFilter, drawGain);
    this.scheduleDisconnect(triOsc, triMix);
    sineOsc.start(now);
    triOsc.start(now);
    sineOsc.stop(now + activeDur + 0.01);
    triOsc.stop(now + activeDur + 0.01);

    // Layer 2: Sizzling crackling solar plasma (pink/white noise through 400Hz -> 1600Hz bandpass + 18Hz tremolo LFO)
    const plasmaPink = this.createNoiseSource(ctx, true);
    const plasmaWhite = this.createNoiseSource(ctx, false);
    const whiteTrim = ctx.createGain();
    whiteTrim.gain.setValueAtTime(0.45, now);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(400, now);
    bp.frequency.exponentialRampToValueAtTime(1600, now + activeDur);
    bp.Q.value = 3.6;

    const tremoloGain = ctx.createGain();
    tremoloGain.gain.setValueAtTime(0.7, now);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(18, now);
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(0.28, now);
    lfo.connect(lfoDepth);
    lfoDepth.connect(tremoloGain.gain);

    const plasmaEnv = ctx.createGain();
    plasmaEnv.gain.setValueAtTime(0.005, now);
    plasmaEnv.gain.exponentialRampToValueAtTime(0.32, now + activeDur - 0.02);
    plasmaEnv.gain.linearRampToValueAtTime(0.0001, now + activeDur);

    plasmaPink.connect(bp);
    plasmaWhite.connect(whiteTrim);
    whiteTrim.connect(bp);
    bp.connect(tremoloGain);
    tremoloGain.connect(plasmaEnv);
    plasmaEnv.connect(bus);

    this.scheduleDisconnect(plasmaPink, bp, tremoloGain, plasmaEnv);
    this.scheduleDisconnect(plasmaWhite, whiteTrim);
    this.scheduleDisconnect(lfo, lfoDepth);
    plasmaPink.start(now, this.randomNoiseOffset(true), activeDur + 0.01);
    plasmaWhite.start(now, this.randomNoiseOffset(false), activeDur + 0.01);
    lfo.start(now);
    lfo.stop(now + activeDur + 0.01);
  }

  /** Massive solar flare beam (uses adjuststes beam sound V2.mp3 with procedural fallback). */
  public playSunRayFire(): void {
    if (this.playDecodedSample('sunlightBeam', 0.9)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    const dur = 0.72;

    // Layer 1: Initial chest-thumping thunder crack (sine pitch drop 160Hz -> 35Hz in 0.25s)
    const thunder = ctx.createOscillator();
    thunder.type = 'sine';
    thunder.frequency.setValueAtTime(160, now);
    thunder.frequency.exponentialRampToValueAtTime(35, now + 0.25);

    const tGain = ctx.createGain();
    tGain.gain.setValueAtTime(0.62, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    thunder.connect(tGain);
    tGain.connect(bus);
    this.scheduleDisconnect(thunder, tGain);
    thunder.start(now);
    thunder.stop(now + 0.36);

    // Layer 2: Raging solar roar (brown noise + low-passed white noise @ 900Hz Q=2 through soft-clip WaveShaper)
    const brown = this.createBrownNoiseSource(ctx);
    const white = this.createNoiseSource(ctx, false);

    const whiteMix = ctx.createGain();
    whiteMix.gain.setValueAtTime(0.42, now);

    const roarLp = ctx.createBiquadFilter();
    roarLp.type = 'lowpass';
    roarLp.frequency.setValueAtTime(900, now);
    roarLp.Q.setValueAtTime(2.0, now);

    const clipper = this.createSoftClipper(ctx);
    const postLp = ctx.createBiquadFilter();
    postLp.type = 'lowpass';
    postLp.frequency.setValueAtTime(1100, now);
    postLp.frequency.exponentialRampToValueAtTime(420, now + dur);

    const roarEnv = ctx.createGain();
    roarEnv.gain.setValueAtTime(0.01, now);
    roarEnv.gain.linearRampToValueAtTime(0.46, now + 0.03);
    roarEnv.gain.setValueAtTime(0.4, now + dur * 0.58);
    roarEnv.gain.exponentialRampToValueAtTime(0.001, now + dur);

    brown.connect(roarLp);
    white.connect(whiteMix);
    whiteMix.connect(roarLp);
    roarLp.connect(clipper);
    clipper.connect(postLp);
    postLp.connect(roarEnv);
    roarEnv.connect(bus);

    this.scheduleDisconnect(brown, roarLp, clipper, postLp, roarEnv);
    this.scheduleDisconnect(white, whiteMix);
    brown.start(now, this.randomBrownNoiseOffset(), dur + 0.03);
    white.start(now, this.randomNoiseOffset(false), dur + 0.03);

    // Layer 3: Heavy sub core hum (65Hz sawtooth heavily low-passed at 280Hz — weight without harsh treble)
    const core = ctx.createOscillator();
    core.type = 'sawtooth';
    core.frequency.setValueAtTime(65, now);
    core.frequency.linearRampToValueAtTime(58, now + dur);

    const coreLp = ctx.createBiquadFilter();
    coreLp.type = 'lowpass';
    coreLp.frequency.setValueAtTime(280, now);
    coreLp.Q.setValueAtTime(1.2, now);

    const coreEnv = ctx.createGain();
    coreEnv.gain.setValueAtTime(0.01, now);
    coreEnv.gain.linearRampToValueAtTime(0.32, now + 0.04);
    coreEnv.gain.setValueAtTime(0.28, now + dur * 0.62);
    coreEnv.gain.exponentialRampToValueAtTime(0.001, now + dur);

    core.connect(coreLp);
    coreLp.connect(coreEnv);
    coreEnv.connect(bus);
    this.scheduleDisconnect(core, coreLp, coreEnv);
    core.start(now);
    core.stop(now + dur + 0.03);
  }

  /** Crisp mechanical lock-on click/servo whirr when a rocket hand begins aiming. */
  public playRocketAim(isHoming = true): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // Mechanical latch snap
    this.emitFilteredNoise(ctx, bus, now, 0.035, 'bandpass', isHoming ? 1900 : 1400, 3.0, 0.24);

    // Subtle pneumatic servo whirr (soft low-passed triangle)
    const servo = ctx.createOscillator();
    servo.type = 'triangle';
    servo.frequency.setValueAtTime(isHoming ? 220 : 165, now + 0.02);
    servo.frequency.exponentialRampToValueAtTime(isHoming ? 410 : 250, now + 0.18);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(950, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.005, now + 0.02);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    servo.connect(lp);
    lp.connect(gain);
    gain.connect(bus);
    this.scheduleDisconnect(servo, lp, gain);
    servo.start(now + 0.02);
    servo.stop(now + 0.22);
  }

  /** Bold, punchy rocket ignition thump + roaring soft-clipped jet afterburner whoosh. */
  public playRocketLaunch(isHoming = true): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    const dur = 0.78;

    // 1. Punchy rocket launch ignition thump (chest-felt kick)
    const kick = ctx.createOscillator();
    kick.type = 'sine';
    kick.frequency.setValueAtTime(isHoming ? 195 : 170, now);
    kick.frequency.exponentialRampToValueAtTime(44, now + 0.22);
    const kickGain = ctx.createGain();
    kickGain.gain.setValueAtTime(0.56, now);
    kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    kick.connect(kickGain);
    kickGain.connect(bus);
    this.scheduleDisconnect(kick, kickGain);
    kick.start(now);
    kick.stop(now + 0.28);

    // 2. Full-bodied roaring jet afterburner (brown + white noise through sweeping lowpass + soft-clip)
    const brown = this.createBrownNoiseSource(ctx);
    const white = this.createNoiseSource(ctx, false);
    const whiteTrim = ctx.createGain();
    whiteTrim.gain.setValueAtTime(0.45, now);

    const jetLp = ctx.createBiquadFilter();
    jetLp.type = 'lowpass';
    jetLp.Q.setValueAtTime(1.8, now);
    jetLp.frequency.setValueAtTime(340, now);
    jetLp.frequency.exponentialRampToValueAtTime(isHoming ? 1150 : 980, now + 0.11);
    jetLp.frequency.exponentialRampToValueAtTime(360, now + dur);

    const clipper = this.createSoftClipper(ctx);
    const postLp = ctx.createBiquadFilter();
    postLp.type = 'lowpass';
    postLp.frequency.setValueAtTime(1180, now);

    const jetGain = ctx.createGain();
    jetGain.gain.setValueAtTime(0.01, now);
    jetGain.gain.linearRampToValueAtTime(0.52, now + 0.055);
    jetGain.gain.setValueAtTime(0.42, now + 0.26);
    jetGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    brown.connect(jetLp);
    white.connect(whiteTrim);
    whiteTrim.connect(jetLp);
    jetLp.connect(clipper);
    clipper.connect(postLp);
    postLp.connect(jetGain);
    jetGain.connect(bus);

    this.scheduleDisconnect(brown, jetLp, clipper, postLp, jetGain);
    this.scheduleDisconnect(white, whiteTrim);
    brown.start(now, this.randomBrownNoiseOffset(), dur + 0.03);
    white.start(now, this.randomNoiseOffset(false), dur + 0.03);

    // 3. Jet turbine streak (warm low-passed triangle; homing missile gets modulated seeker flutter)
    const turb = ctx.createOscillator();
    turb.type = 'triangle';
    if (isHoming) {
      turb.frequency.setValueAtTime(310, now);
      turb.frequency.exponentialRampToValueAtTime(640, now + 0.16);
      turb.frequency.exponentialRampToValueAtTime(340, now + 0.62);
    } else {
      turb.frequency.setValueAtTime(210, now);
      turb.frequency.exponentialRampToValueAtTime(390, now + 0.14);
      turb.frequency.exponentialRampToValueAtTime(145, now + 0.56);
    }

    const turbLp = ctx.createBiquadFilter();
    turbLp.type = 'lowpass';
    turbLp.frequency.setValueAtTime(1050, now);

    const turbGain = ctx.createGain();
    turbGain.gain.setValueAtTime(0.01, now);
    turbGain.gain.linearRampToValueAtTime(isHoming ? 0.24 : 0.18, now + 0.06);
    turbGain.gain.exponentialRampToValueAtTime(0.001, now + 0.64);

    if (isHoming) {
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(20, now);
      const lfoAmt = ctx.createGain();
      lfoAmt.gain.setValueAtTime(28, now);
      lfo.connect(lfoAmt);
      lfoAmt.connect(turb.frequency);
      this.scheduleDisconnect(lfo, lfoAmt);
      lfo.start(now);
      lfo.stop(now + 0.66);
    }

    turb.connect(turbLp);
    turbLp.connect(turbGain);
    turbGain.connect(bus);
    this.scheduleDisconnect(turb, turbLp, turbGain);
    turb.start(now);
    turb.stop(now + 0.66);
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
    this.scheduleDisconnect(impact, bp, nGain);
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
      this.scheduleDisconnect(osc, hp, gain);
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
    this.scheduleDisconnect(boom, bGain);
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
    this.scheduleDisconnect(surge, sBp, sGain);
    surge.start(surgeStart, this.randomNoiseOffset(false), surgeDur + 0.02);
  }

  // ============================================================================
  // 4. SOLAR AWAKENING (PHASE 2) & PHARAOH ROAR SFX
  // ============================================================================

  /**
   * Phase 2 Solar Awakening Transition (uses absorbing the sun.mp3 with procedural fallback).
   */
  public playSolarAwakening(_siphonDuration = 1.1): void {
    if (this.playDecodedSample('absorbingSun', 0.92)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    const inhaleDur = 0.6;

    // Phase A (0.0s - 0.6s): Reverse-style brown noise vacuum inhale swell
    const inhale = this.createBrownNoiseSource(ctx);
    const inhaleLp = ctx.createBiquadFilter();
    inhaleLp.type = 'lowpass';
    inhaleLp.frequency.setValueAtTime(1200, now);
    inhaleLp.frequency.exponentialRampToValueAtTime(150, now + inhaleDur);
    inhaleLp.Q.setValueAtTime(1.4, now);

    const inhaleGain = ctx.createGain();
    inhaleGain.gain.setValueAtTime(0.01, now);
    inhaleGain.gain.exponentialRampToValueAtTime(0.6, now + inhaleDur - 0.015);
    inhaleGain.gain.linearRampToValueAtTime(0.0001, now + inhaleDur);

    inhale.connect(inhaleLp);
    inhaleLp.connect(inhaleGain);
    inhaleGain.connect(bus);
    this.scheduleDisconnect(inhale, inhaleLp, inhaleGain);
    inhale.start(now, this.randomBrownNoiseOffset(), inhaleDur + 0.02);

    // Phase B (at +0.6s): Shockwave sub-bass drop + rumble burst + Ancient Pharaoh roar
    const hitTime = now + inhaleDur;

    // Massive sub-bass drop (120Hz -> 28Hz over 0.8s)
    const subDrop = ctx.createOscillator();
    subDrop.type = 'sine';
    subDrop.frequency.setValueAtTime(120, hitTime);
    subDrop.frequency.exponentialRampToValueAtTime(28, hitTime + 0.8);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.62, hitTime);
    subGain.gain.exponentialRampToValueAtTime(0.001, hitTime + 0.85);

    subDrop.connect(subGain);
    subGain.connect(bus);
    this.scheduleDisconnect(subDrop, subGain);
    subDrop.start(hitTime);
    subDrop.stop(hitTime + 0.88);

    // Burst of soft-clipped low-passed brown rumble noise
    const blastNoise = this.createBrownNoiseSource(ctx);
    const blastLp = ctx.createBiquadFilter();
    blastLp.type = 'lowpass';
    blastLp.frequency.setValueAtTime(680, hitTime);
    blastLp.frequency.exponentialRampToValueAtTime(140, hitTime + 0.72);
    blastLp.Q.setValueAtTime(1.6, hitTime);

    const blastClip = this.createSoftClipper(ctx);
    const blastPostLp = ctx.createBiquadFilter();
    blastPostLp.type = 'lowpass';
    blastPostLp.frequency.setValueAtTime(850, hitTime);

    const blastGain = ctx.createGain();
    blastGain.gain.setValueAtTime(0.5, hitTime);
    blastGain.gain.exponentialRampToValueAtTime(0.001, hitTime + 0.75);

    blastNoise.connect(blastLp);
    blastLp.connect(blastClip);
    blastClip.connect(blastPostLp);
    blastPostLp.connect(blastGain);
    blastGain.connect(bus);
    this.scheduleDisconnect(blastNoise, blastLp, blastClip, blastPostLp, blastGain);
    blastNoise.start(hitTime, this.randomBrownNoiseOffset(), 0.78);

    // Layer in the full temple-echoed Ancient Pharaoh intro roar right on the shockwave
    this.emitPharaohRoarInternal(ctx, bus, hitTime + 0.04, 'intro', 1.05);
  }

  /** Warm low-end growth surge accent triggered at Phase 2 physical scale burst. */
  public playSolarAwakeningBurst(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    const punch = ctx.createOscillator();
    punch.type = 'sine';
    punch.frequency.setValueAtTime(110, now);
    punch.frequency.exponentialRampToValueAtTime(30, now + 0.48);
    const pGain = ctx.createGain();
    pGain.gain.setValueAtTime(0.45, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    punch.connect(pGain);
    pGain.connect(bus);
    this.scheduleDisconnect(punch, pGain);
    punch.start(now);
    punch.stop(now + 0.55);

    const rumble = this.createBrownNoiseSource(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, now);
    lp.frequency.exponentialRampToValueAtTime(120, now + 0.45);
    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(0.38, now);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    rumble.connect(lp);
    lp.connect(rGain);
    rGain.connect(bus);
    this.scheduleDisconnect(rumble, lp, rGain);
    rumble.start(now, this.randomBrownNoiseOffset(), 0.5);
  }

  /**
   * Deep, gravelly Ancient Pharaoh / Golden Colossus roar built primarily from
   * formant-filtered breath noise, soft-saturated sub-bass throat growl, and stone-temple echo.
   */
  public playPharaohRoar(type: PharaohRoarType): void {
    if (type === 'intro' && this.playDecodedSample('bossRoar', 0.9)) return;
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
    const dur = type === 'taunt' ? 0.55 : type === 'defeat' ? 1.6 : 1.2;

    // Shared dry roar mix bus (feeds both direct output and ancient stone-temple echo)
    const roarMix = ctx.createGain();
    roarMix.gain.setValueAtTime(0.001, start);
    if (type === 'intro') {
      // Full 1.2s deep rising-then-falling roar
      roarMix.gain.linearRampToValueAtTime(0.55 * volumeScale, start + 0.24);
      roarMix.gain.setValueAtTime(0.52 * volumeScale, start + 0.65);
      roarMix.gain.exponentialRampToValueAtTime(0.001, start + dur);
    } else if (type === 'taunt') {
      // Short, punchy 0.55s aggressive growl
      roarMix.gain.linearRampToValueAtTime(0.58 * volumeScale, start + 0.08);
      roarMix.gain.exponentialRampToValueAtTime(0.001, start + dur);
    } else {
      // Slow 1.6s descending groan fading out into stone rubble
      roarMix.gain.linearRampToValueAtTime(0.52 * volumeScale, start + 0.18);
      roarMix.gain.exponentialRampToValueAtTime(0.001, start + dur);
    }

    // Layer 1: Throat Growl (detuned 55Hz & 58Hz sawtooths -> soft-clip WaveShaper -> steep 320Hz lowpass)
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    const osc2 = ctx.createOscillator();
    osc2.type = 'sawtooth';

    if (type === 'intro') {
      osc1.frequency.setValueAtTime(55, start);
      osc1.frequency.linearRampToValueAtTime(62, start + 0.3);
      osc1.frequency.exponentialRampToValueAtTime(42, start + dur);

      osc2.frequency.setValueAtTime(58, start);
      osc2.frequency.linearRampToValueAtTime(65.5, start + 0.3);
      osc2.frequency.exponentialRampToValueAtTime(44.5, start + dur);
    } else if (type === 'taunt') {
      osc1.frequency.setValueAtTime(58, start);
      osc1.frequency.exponentialRampToValueAtTime(45, start + dur);

      osc2.frequency.setValueAtTime(61.5, start);
      osc2.frequency.exponentialRampToValueAtTime(48, start + dur);
    } else {
      osc1.frequency.setValueAtTime(55, start);
      osc1.frequency.exponentialRampToValueAtTime(32, start + dur);

      osc2.frequency.setValueAtTime(58, start);
      osc2.frequency.exponentialRampToValueAtTime(34, start + dur);
    }

    const throatShaper = this.createSoftClipper(ctx);
    const throatLp1 = ctx.createBiquadFilter();
    throatLp1.type = 'lowpass';
    throatLp1.frequency.setValueAtTime(320, start);
    throatLp1.Q.setValueAtTime(1.4, start);

    // Second cascaded lowpass at 320Hz for a steep, warm 24dB/oct sub-growl rolloff (zero kazoo buzz!)
    const throatLp2 = ctx.createBiquadFilter();
    throatLp2.type = 'lowpass';
    throatLp2.frequency.setValueAtTime(320, start);
    throatLp2.Q.setValueAtTime(0.8, start);

    const throatGain = ctx.createGain();
    throatGain.gain.setValueAtTime(0.48, start);

    osc1.connect(throatShaper);
    osc2.connect(throatShaper);
    throatShaper.connect(throatLp1);
    throatLp1.connect(throatLp2);
    throatLp2.connect(throatGain);
    throatGain.connect(roarMix);

    this.scheduleDisconnect(osc1, throatShaper, throatLp1, throatLp2, throatGain);
    this.scheduleDisconnect(osc2);
    osc1.start(start);
    osc2.start(start);
    osc1.stop(start + dur + 0.04);
    osc2.stop(start + dur + 0.04);

    // Layer 2: Breath & Raspy Roar (pink + white noise through two parallel formant bandpass filters, Q=4)
    const pinkBreath = this.createNoiseSource(ctx, true);
    const whiteBreath = this.createNoiseSource(ctx, false);
    const whiteBreathTrim = ctx.createGain();
    whiteBreathTrim.gain.setValueAtTime(0.35, start);

    const formant1 = ctx.createBiquadFilter();
    formant1.type = 'bandpass';
    formant1.Q.setValueAtTime(4.0, start);
    formant1.frequency.setValueAtTime(type === 'taunt' ? 490 : 450, start);
    formant1.frequency.exponentialRampToValueAtTime(type === 'defeat' ? 190 : 250, start + dur);

    const formant2 = ctx.createBiquadFilter();
    formant2.type = 'bandpass';
    formant2.Q.setValueAtTime(4.0, start);
    formant2.frequency.setValueAtTime(type === 'taunt' ? 1020 : 950, start);
    formant2.frequency.exponentialRampToValueAtTime(type === 'defeat' ? 420 : 550, start + dur);

    const f1Gain = ctx.createGain();
    f1Gain.gain.setValueAtTime(0.95, start);
    const f2Gain = ctx.createGain();
    f2Gain.gain.setValueAtTime(0.62, start);

    pinkBreath.connect(formant1);
    pinkBreath.connect(formant2);
    whiteBreath.connect(whiteBreathTrim);
    whiteBreathTrim.connect(formant1);
    whiteBreathTrim.connect(formant2);

    formant1.connect(f1Gain);
    formant2.connect(f2Gain);
    f1Gain.connect(roarMix);
    f2Gain.connect(roarMix);

    this.scheduleDisconnect(pinkBreath, formant1, formant2, f1Gain, f2Gain);
    this.scheduleDisconnect(whiteBreath, whiteBreathTrim);
    pinkBreath.start(start, this.randomNoiseOffset(true), dur + 0.04);
    whiteBreath.start(start, this.randomNoiseOffset(false), dur + 0.04);

    // Direct signal to compressor bus
    roarMix.connect(bus);

    // Layer 3: Ancient Stone Temple Echo (2-tap DelayNode @ 0.12s & 0.24s, feedback 0.25, lowpass 800Hz)
    const echoLp = ctx.createBiquadFilter();
    echoLp.type = 'lowpass';
    echoLp.frequency.setValueAtTime(800, start);

    const delay1 = ctx.createDelay(0.5);
    delay1.delayTime.setValueAtTime(0.12, start);
    const tap1Gain = ctx.createGain();
    tap1Gain.gain.setValueAtTime(0.32, start);

    const delay2 = ctx.createDelay(0.5);
    delay2.delayTime.setValueAtTime(0.24, start);
    const tap2Gain = ctx.createGain();
    tap2Gain.gain.setValueAtTime(0.2, start);

    const feedback = ctx.createGain();
    feedback.gain.setValueAtTime(0.25, start);

    // Fade echo tail cleanly so delay nodes don't ring indefinitely
    const echoTail = ctx.createGain();
    const echoEnd = start + dur + 0.85;
    echoTail.gain.setValueAtTime(1.0, start);
    echoTail.gain.setValueAtTime(1.0, start + dur + 0.45);
    echoTail.gain.linearRampToValueAtTime(0.0001, echoEnd);

    roarMix.connect(echoLp);
    echoLp.connect(delay1);
    delay1.connect(tap1Gain);
    tap1Gain.connect(echoTail);

    echoLp.connect(delay2);
    delay2.connect(tap2Gain);
    tap2Gain.connect(echoTail);

    // Subtle darkened feedback loop
    delay2.connect(feedback);
    feedback.connect(echoLp);

    echoTail.connect(bus);

    // Break and disconnect the cyclic delay feedback loop after echoEnd so it is garbage-collected cleanly!
    const cleanupMs = Math.max(50, Math.ceil((echoEnd - ctx.currentTime + 0.08) * 1000));
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        this.disconnectNodes([roarMix, echoLp, delay1, tap1Gain, delay2, tap2Gain, feedback, echoTail]);
      }, cleanupMs);
    }

    // Defeat variation: fades smoothly into a heavy low stone-crumble brown noise rumble
    if (type === 'defeat') {
      const crumbleStart = start + 0.35;
      const crumbleDur = 1.45;
      const crumble = this.createBrownNoiseSource(ctx);
      const crumbleLp = ctx.createBiquadFilter();
      crumbleLp.type = 'lowpass';
      crumbleLp.frequency.setValueAtTime(420, crumbleStart);
      crumbleLp.frequency.exponentialRampToValueAtTime(95, crumbleStart + crumbleDur);

      const crumbleGain = ctx.createGain();
      crumbleGain.gain.setValueAtTime(0.001, crumbleStart);
      crumbleGain.gain.linearRampToValueAtTime(0.45 * volumeScale, crumbleStart + 0.3);
      crumbleGain.gain.exponentialRampToValueAtTime(0.001, crumbleStart + crumbleDur);

      crumble.connect(crumbleLp);
      crumbleLp.connect(crumbleGain);
      crumbleGain.connect(bus);
      this.scheduleDisconnect(crumble, crumbleLp, crumbleGain);
      crumble.start(crumbleStart, this.randomBrownNoiseOffset(), crumbleDur + 0.03);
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
    this.scheduleDisconnect(snap, bp, sGain);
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
    this.scheduleDisconnect(thump, tGain);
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
    this.scheduleDisconnect(osc, gain);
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
    this.scheduleDisconnect(osc, lp, gain);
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
    this.scheduleDisconnect(src, bp, gain);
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
    this.scheduleDisconnect(sub, lp, g);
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
    this.scheduleDisconnect(src, bp, gain);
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
      this.scheduleDisconnect(boom, bGain);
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
      this.scheduleDisconnect(cough, lp, g);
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
    this.scheduleDisconnect(hiss, lp, hGain);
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

  /**
   * Power-up orb pickup: crisp rising dual-oscillator energy whoosh + filtered shimmer
   * (100% procedural non-musical energy sweep, zero melodies or chimes).
   */
  public playPowerupPickup(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // 1. Primary rising energy sweep (sawtooth through resonant bandpass)
    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.setValueAtTime(145, now);
    oscA.frequency.exponentialRampToValueAtTime(980, now + 0.22);

    // 2. Detuned harmonic carrier for rich turbine/energy whoosh texture
    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(215, now);
    oscB.frequency.exponentialRampToValueAtTime(1520, now + 0.24);

    const sweepFilter = ctx.createBiquadFilter();
    sweepFilter.type = 'bandpass';
    sweepFilter.frequency.setValueAtTime(420, now);
    sweepFilter.frequency.exponentialRampToValueAtTime(3200, now + 0.23);
    sweepFilter.Q.value = 2.4;

    const sweepGain = ctx.createGain();
    sweepGain.gain.setValueAtTime(0.001, now);
    sweepGain.gain.linearRampToValueAtTime(0.24, now + 0.045);
    sweepGain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

    oscA.connect(sweepFilter);
    oscB.connect(sweepFilter);
    sweepFilter.connect(sweepGain);
    sweepGain.connect(bus);

    this.scheduleDisconnect(oscA);
    this.scheduleDisconnect(oscB, sweepFilter, sweepGain);
    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + 0.28);
    oscB.stop(now + 0.28);

    // 3. Filtered high-frequency shimmer / ionized air whoosh tail
    const noise = this.createNoiseSource(ctx, false);
    const shimmerBp = ctx.createBiquadFilter();
    shimmerBp.type = 'bandpass';
    shimmerBp.frequency.setValueAtTime(1800, now + 0.02);
    shimmerBp.frequency.exponentialRampToValueAtTime(6200, now + 0.26);
    shimmerBp.Q.value = 3.2;

    const shimmerGain = ctx.createGain();
    shimmerGain.gain.setValueAtTime(0.001, now + 0.02);
    shimmerGain.gain.linearRampToValueAtTime(0.22, now + 0.09);
    shimmerGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    noise.connect(shimmerBp);
    shimmerBp.connect(shimmerGain);
    shimmerGain.connect(bus);
    this.scheduleDisconnect(noise, shimmerBp, shimmerGain);
    noise.start(now + 0.02, this.randomNoiseOffset(false), 0.31);
  }

  /**
   * Golden Barrier deflection: heavy metallic/energy thud + short ionized crackle burst
   * when the shield absorbs an incoming hit.
   */
  public playShieldBreak(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // 1. Heavy low-end impact thud
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(175, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.22);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.42, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    sub.connect(subGain);
    subGain.connect(bus);
    this.scheduleDisconnect(sub, subGain);
    sub.start(now);
    sub.stop(now + 0.26);

    // 2. Metallic energy deflection ring-down (inharmonic FM-like dual oscillators, non-musical)
    const metalA = ctx.createOscillator();
    metalA.type = 'square';
    metalA.frequency.setValueAtTime(760, now);
    metalA.frequency.exponentialRampToValueAtTime(210, now + 0.16);

    const metalB = ctx.createOscillator();
    metalB.type = 'sawtooth';
    metalB.frequency.setValueAtTime(1185, now);
    metalB.frequency.exponentialRampToValueAtTime(340, now + 0.14);

    const metalBp = ctx.createBiquadFilter();
    metalBp.type = 'bandpass';
    metalBp.frequency.setValueAtTime(1450, now);
    metalBp.frequency.exponentialRampToValueAtTime(520, now + 0.17);
    metalBp.Q.value = 3.0;

    const metalGain = ctx.createGain();
    metalGain.gain.setValueAtTime(0.24, now);
    metalGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    metalA.connect(metalBp);
    metalB.connect(metalBp);
    metalBp.connect(metalGain);
    metalGain.connect(bus);
    this.scheduleDisconnect(metalA);
    this.scheduleDisconnect(metalB, metalBp, metalGain);
    metalA.start(now);
    metalB.start(now);
    metalA.stop(now + 0.2);
    metalB.stop(now + 0.2);

    // 3. Short crackling static shatter burst
    this.emitFilteredNoise(ctx, bus, now, 0.065, 'highpass', 3100, 1.4, 0.26);
    this.emitFilteredNoise(ctx, bus, now + 0.05, 0.08, 'bandpass', 4600, 2.5, 0.2);
    this.emitFilteredNoise(ctx, bus, now + 0.11, 0.07, 'highpass', 3800, 1.8, 0.13);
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
    this.scheduleDisconnect(source, filter, gain);
    source.start(startTime, this.randomNoiseOffset(false), duration + 0.015);
  }

  /**
   * Dramatic, echoing guardian-wolf / kitsune howl for the Lunar Phase Transition!
   * Uses ElevenLabs kitsune-howl.mp3 with procedural fallback.
   */
  public playKitsuneHowl(): void {
    if (this.playDecodedSample('kitsuneHowl', 0.95)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus: out } = audio;
    const now = ctx.currentTime;

    // 3 echoing layers (main howl + 2 misty shrine delay taps)
    const echoes = [
      { delay: 0.0, vol: 0.24, pitchMult: 1.0 },
      { delay: 0.28, vol: 0.12, pitchMult: 0.992 },
      { delay: 0.58, vol: 0.06, pitchMult: 0.985 },
    ];

    for (const e of echoes) {
      const t0 = now + e.delay;
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      sub.type = 'sine';

      // Expressive wolf howl contour: low inhale -> rising mournful peak -> long eerie descent
      osc.frequency.setValueAtTime(245 * e.pitchMult, t0);
      osc.frequency.exponentialRampToValueAtTime(590 * e.pitchMult, t0 + 0.34);
      osc.frequency.exponentialRampToValueAtTime(530 * e.pitchMult, t0 + 0.68);
      osc.frequency.exponentialRampToValueAtTime(310 * e.pitchMult, t0 + 1.25);

      sub.frequency.setValueAtTime(122.5 * e.pitchMult, t0);
      sub.frequency.exponentialRampToValueAtTime(295 * e.pitchMult, t0 + 0.34);
      sub.frequency.exponentialRampToValueAtTime(155 * e.pitchMult, t0 + 1.25);

      filter.type = 'bandpass';
      filter.Q.value = 2.6;
      filter.frequency.setValueAtTime(420, t0);
      filter.frequency.exponentialRampToValueAtTime(980, t0 + 0.38);
      filter.frequency.exponentialRampToValueAtTime(480, t0 + 1.25);

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(e.vol, t0 + 0.22);
      gain.gain.exponentialRampToValueAtTime(e.vol * 0.72, t0 + 0.72);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 1.28);

      osc.connect(filter);
      sub.connect(filter);
      filter.connect(gain);
      gain.connect(out);

      this.scheduleDisconnect(osc, sub, filter, gain);
      osc.start(t0);
      sub.start(t0);
      osc.stop(t0 + 1.32);
      sub.stop(t0 + 1.32);
    }

    // Subtle moonlit wind rush underneath the howl
    this.emitFilteredNoise(ctx, out, now, 1.2, 'bandpass', 620, 1.4, 0.08);
  }

  /**
   * Heavy pink-gold lunar energy-burst impact when Kitsune transforms & returns to Phase 2 combat!
   * Uses ElevenLabs kitsune-transform-burst.mp3 with procedural fallback.
   */
  public playKitsuneBurst(): void {
    if (this.playDecodedSample('kitsuneTransformBurst', 0.9, undefined, 0.04)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus: out } = audio;
    const now = ctx.currentTime;

    // 1. Deep resonant bass shockwave impact
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.48);
    subGain.gain.setValueAtTime(0.32, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    sub.connect(subGain);
    subGain.connect(out);
    this.scheduleDisconnect(sub, subGain);
    sub.start(now);
    sub.stop(now + 0.55);

    // 2. Crisp fiery spirit-flame burst noise
    this.emitFilteredNoise(ctx, out, now, 0.42, 'bandpass', 1100, 0.9, 0.24);

    // 3. Ethereal Japanese pentatonic spirit chime chord (D5, F#5, A5, B5, D6)
    const chimes = [587.33, 739.99, 880.0, 987.77, 1174.66];
    chimes.forEach((freq, idx) => {
      const start = now + idx * 0.035;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.015, start + 0.55);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.62);

      osc.connect(gain);
      gain.connect(out);
      this.scheduleDisconnect(osc, gain);
      osc.start(start);
      osc.stop(start + 0.65);
    });
  }

  /** Kitsune proximity wolf bite snarl telegraph (kitsune-bite-telegraph.mp3). */
  public playKitsuneBiteTelegraph(): void {
    if (this.playDecodedSample('kitsuneBiteTelegraph', 0.9, undefined, 0.04)) return;
    this.playTelegraph();
  }

  /** Kitsune proximity wolf bite jaw chomp (kitsune-bite-snap.mp3). */
  public playKitsuneBiteSnap(): void {
    if (this.playDecodedSample('kitsuneBiteSnap', 0.95, undefined, 0.04)) return;
    this.playObeliskDestroy();
  }

  /** Kitsune tail energy ray / lunar beam charge-up (kitsune-tail-ray-charge.mp3). */
  public playKitsuneTailRayCharge(): void {
    if (this.playDecodedSample('kitsuneTailRayCharge', 0.85, undefined, 0.03)) return;
    this.playTelegraph();
  }

  /** Kitsune tail energy ray / lunar beam blast fire (kitsune-tail-ray-fire.mp3). */
  public playKitsuneTailRayFire(): void {
    if (this.playDecodedSample('kitsuneTailRayFire', 0.92, undefined, 0.03)) return;
    this.playKitsuneBurst();
  }

  /** Kitsune spirit-fireball volley / wave barrage launch (kitsune-fireball-volley.mp3). */
  public playKitsuneFireballVolley(): void {
    if (this.playDecodedSample('kitsuneFireballVolley', 0.85, undefined, 0.05)) return;
    this.playKhopeshSlash(4);
  }

  /** Kitsune dark / shining moon crescent blade slice (kitsune-moon-blade.mp3). */
  public playKitsuneMoonBlade(): void {
    if (this.playDecodedSample('kitsuneMoonBlade', 0.85, undefined, 0.05)) return;
    this.playBladeSpinSpawn();
  }

  /** Kitsune wooden shrine block shattering like a collapsing wooden building (kitsune_wood_collapse.mp3). */
  public playToriiDestroy(): void {
    if (this.playDecodedSample('kitsuneToriiDestroy', 0.95, undefined, 0.06)) return;
    this.playObeliskDestroy();
  }

  /**
   * Tracking Small Moon launch SFX (/sfx/kitsune/kitsune_moon_launch.mp3)
   * with pure non-musical deep air whoosh + plasma hum procedural fallback.
   */
  public playKitsuneMoonLaunch(): void {
    if (this.playDecodedSample('kitsuneMoonLaunch', 0.9, undefined, 0.04)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // Deep air whoosh
    const whoosh = this.createNoiseSource(ctx, true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(320, now);
    bp.frequency.exponentialRampToValueAtTime(1450, now + 0.16);
    bp.frequency.exponentialRampToValueAtTime(280, now + 0.52);
    bp.Q.value = 2.0;
    const wGain = ctx.createGain();
    wGain.gain.setValueAtTime(0.005, now);
    wGain.gain.linearRampToValueAtTime(0.32, now + 0.08);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.54);
    whoosh.connect(bp);
    bp.connect(wGain);
    wGain.connect(bus);
    this.scheduleDisconnect(whoosh, bp, wGain);
    whoosh.start(now, this.randomNoiseOffset(true), 0.56);

    // Subtle plasma hum sweep
    const hum = ctx.createOscillator();
    hum.type = 'triangle';
    hum.frequency.setValueAtTime(140, now);
    hum.frequency.exponentialRampToValueAtTime(320, now + 0.14);
    hum.frequency.exponentialRampToValueAtTime(110, now + 0.42);
    const hGain = ctx.createGain();
    hGain.gain.setValueAtTime(0.005, now);
    hGain.gain.linearRampToValueAtTime(0.2, now + 0.05);
    hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    hum.connect(hGain);
    hGain.connect(bus);
    this.scheduleDisconnect(hum, hGain);
    hum.start(now);
    hum.stop(now + 0.46);
  }

  /**
   * Phase 2 Sequential Orb charge telegraph (/sfx/kitsune/kitsune_orb_charge.mp3)
   * with short focused rising energy hum procedural fallback (no musical instruments).
   */
  public playKitsuneOrbCharge(): void {
    if (this.playDecodedSample('kitsuneOrbCharge', 0.85, undefined, 0.04)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.32);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.exponentialRampToValueAtTime(2200, now + 0.32);
    bp.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.005, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.24);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    osc.connect(bp);
    bp.connect(gain);
    gain.connect(bus);
    this.scheduleDisconnect(osc, bp, gain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  /**
   * Phase 2 Sequential Orb narrow laser discharge (/sfx/kitsune/kitsune_orb_laser.mp3)
   * with sharp high-energy plasma zap procedural fallback (no melody).
   */
  public playKitsuneOrbLaser(): void {
    if (this.playDecodedSample('kitsuneOrbLaser', 0.9, undefined, 0.04)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    const zap = ctx.createOscillator();
    zap.type = 'sawtooth';
    zap.frequency.setValueAtTime(1650, now);
    zap.frequency.exponentialRampToValueAtTime(240, now + 0.24);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1900, now);
    bp.frequency.exponentialRampToValueAtTime(520, now + 0.24);
    bp.Q.value = 2.6;

    const zGain = ctx.createGain();
    zGain.gain.setValueAtTime(0.28, now);
    zGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    zap.connect(bp);
    bp.connect(zGain);
    zGain.connect(bus);
    this.scheduleDisconnect(zap, bp, zGain);
    zap.start(now);
    zap.stop(now + 0.29);

    this.emitFilteredNoise(ctx, bus, now, 0.14, 'highpass', 2800, 1.8, 0.22);
  }

  /**
   * Kitsune Phase 2 Transition Burst (/sfx/kitsune/kitsune_phase2_burst.mp3)
   * with heavy non-musical shockwave + wind roar procedural fallback.
   */
  public playKitsunePhase2Burst(): void {
    if (this.playDecodedSample('kitsunePhase2Burst', 0.95)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // Deep sub-bass shockwave impact
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(145, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.65);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.45, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    sub.connect(sGain);
    sGain.connect(bus);
    this.scheduleDisconnect(sub, sGain);
    sub.start(now);
    sub.stop(now + 0.72);

    // Roaring spirit wind shockwave burst (pure filtered noise, zero musical chimes)
    const roar = this.createBrownNoiseSource(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1100, now);
    lp.frequency.exponentialRampToValueAtTime(220, now + 0.85);
    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(0.01, now);
    rGain.gain.linearRampToValueAtTime(0.42, now + 0.08);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    roar.connect(lp);
    lp.connect(rGain);
    rGain.connect(bus);
    this.scheduleDisconnect(roar, lp, rGain);
    roar.start(now, this.randomBrownNoiseOffset(), 0.92);
  }

  // ============================================================================
  // 8. POSEIDON SUBAQUATIC AMBIENCE & UNDERWATER COMBAT SFX
  // ============================================================================

  private getUnderwaterAmbienceGain(phase: 1 | 2): number {
    return phase === 2 ? 0.28 : 0.22;
  }

  public startUnderwaterAmbience(phase: 1 | 2 = 1): void {
    this.underwaterDesired = true;
    this.underwaterPhase = phase;
    this.underwaterPaused = false;

    if (!this.ctx || !this.compressor) {
      this.unlock();
    }
    if (!this.ctx || !this.compressor || this.ctx.state !== 'running') {
      return;
    }

    if (this.underwaterNodes) {
      this.setUnderwaterAmbienceIntensity(phase);
      this.setUnderwaterAmbiencePaused(false);
      return;
    }

    this.buildUnderwaterAmbienceGraph();
  }

  private buildUnderwaterAmbienceGraph(): void {
    if (!this.ctx || !this.compressor || !this.brownNoiseBuffer) return;
    if (this.underwaterNodes) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    const source = ctx.createBufferSource();
    source.buffer = this.sampleBuffers.poseidonAmbience ?? this.brownNoiseBuffer;
    source.loop = true;

    // Deep abyssal pressure low-pass layer
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(this.underwaterPhase === 2 ? 190 : 145, now);
    lowpass.Q.setValueAtTime(1.1, now);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.75, now);

    // Slow swaying underwater current wash (bandpass modulated by gentle LFO)
    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(290, now);
    bandpass.Q.setValueAtTime(this.underwaterPhase === 2 ? 2.8 : 2.1, now);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(this.underwaterPhase === 2 ? 0.24 : 0.13, now);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(115, now);
    lfo.connect(lfoGain);
    lfoGain.connect(bandpass.frequency);

    const washGain = ctx.createGain();
    washGain.gain.setValueAtTime(0.45, now);

    const masterGain = ctx.createGain();
    const target = this.underwaterPaused ? 0 : this.getUnderwaterAmbienceGain(this.underwaterPhase);
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + 0.5);

    source.connect(lowpass);
    lowpass.connect(subGain);
    subGain.connect(masterGain);

    source.connect(bandpass);
    bandpass.connect(washGain);
    washGain.connect(masterGain);

    masterGain.connect(this.compressor);

    source.start(now);
    lfo.start(now);

    this.underwaterNodes = {
      source,
      lowpass,
      bandpass,
      lfo,
      lfoGain,
      subGain,
      washGain,
      masterGain,
    };
  }

  public setUnderwaterAmbienceIntensity(phase: 1 | 2): void {
    this.underwaterPhase = phase;
    if (!this.underwaterNodes || !this.ctx) return;
    const now = this.ctx.currentTime;
    const target = this.underwaterPaused ? 0 : this.getUnderwaterAmbienceGain(phase);
    this.underwaterNodes.masterGain.gain.setTargetAtTime(target, now, 0.45);
    this.underwaterNodes.lowpass.frequency.setTargetAtTime(phase === 2 ? 210 : 145, now, 0.45);
    this.underwaterNodes.bandpass.Q.setTargetAtTime(phase === 2 ? 3.0 : 2.1, now, 0.45);
    this.underwaterNodes.lfo.frequency.setTargetAtTime(phase === 2 ? 0.25 : 0.13, now, 0.45);
  }

  public setUnderwaterAmbiencePaused(paused: boolean): void {
    this.underwaterPaused = paused;
    if (!this.underwaterNodes || !this.ctx) return;
    const now = this.ctx.currentTime;
    const target = paused ? 0 : this.getUnderwaterAmbienceGain(this.underwaterPhase);
    this.underwaterNodes.masterGain.gain.setTargetAtTime(target, now, 0.08);
  }

  public stopUnderwaterAmbience(): void {
    this.underwaterDesired = false;
    this.underwaterPaused = false;
    const nodes = this.underwaterNodes;
    this.underwaterNodes = null;
    if (!nodes || !this.ctx) return;

    const now = this.ctx.currentTime;
    const allNodes: AudioNode[] = [
      nodes.source,
      nodes.lfo,
      nodes.lfoGain,
      nodes.lowpass,
      nodes.bandpass,
      nodes.subGain,
      nodes.washGain,
      nodes.masterGain,
    ];
    nodes.source.onended = () => {
      nodes.source.onended = null;
      this.disconnectNodes(allNodes);
    };
    try {
      nodes.masterGain.gain.cancelScheduledValues(now);
      nodes.masterGain.gain.setValueAtTime(nodes.masterGain.gain.value, now);
      nodes.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.22);
      const stopAt = now + 0.25;
      nodes.source.stop(stopAt);
      nodes.lfo.stop(stopAt);
    } catch {
      this.disconnectNodes(allNodes);
    }
  }

  /** Subaquatic muffled impact thump + hollow bubble pop when hitting Poseidon or his coiled tail. */
  public playUnderwaterHit(weakPoint: boolean, armoredTail = false): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    if (now - this.lastUnderwaterHitTime < 0.045) return;
    this.lastUnderwaterHitTime = now;

    // Low-pass damped underwater thump
    const thump = ctx.createOscillator();
    thump.type = 'sine';
    const startFreq = weakPoint ? 240 : armoredTail ? 115 : 155;
    const endFreq = weakPoint ? 95 : armoredTail ? 54 : 68;
    thump.frequency.setValueAtTime(startFreq, now);
    thump.frequency.exponentialRampToValueAtTime(endFreq, now + 0.085);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(weakPoint ? 620 : 320, now);

    const tGain = ctx.createGain();
    tGain.gain.setValueAtTime(weakPoint ? 0.24 : 0.18, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    thump.connect(lp);
    lp.connect(tGain);
    tGain.connect(bus);
    this.scheduleDisconnect(thump, lp, tGain);
    thump.start(now);
    thump.stop(now + 0.1);

    // Subtle rising underwater bubble cavitation pop
    const pop = ctx.createOscillator();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(weakPoint ? 340 : 210, now + 0.01);
    pop.frequency.exponentialRampToValueAtTime(weakPoint ? 760 : 410, now + 0.065);
    const pGain = ctx.createGain();
    pGain.gain.setValueAtTime(0.001, now);
    pGain.gain.linearRampToValueAtTime(weakPoint ? 0.13 : 0.075, now + 0.02);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    pop.connect(pGain);
    pGain.connect(bus);
    this.scheduleDisconnect(pop, pGain);
    pop.start(now);
    pop.stop(now + 0.08);
  }

  /** Churning rush of swirling underwater vortex when Poseidon casts Attack A (Whirlpool Vortex). */
  public playWhirlpoolChurn(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    const dur = 0.72;

    const src = this.createNoiseSource(ctx, true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(220, now);
    bp.frequency.exponentialRampToValueAtTime(740, now + 0.34);
    bp.frequency.exponentialRampToValueAtTime(290, now + dur);
    bp.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.005, now);
    gain.gain.linearRampToValueAtTime(0.36, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(bus);
    this.scheduleDisconnect(src, bp, gain);
    src.start(now, this.randomNoiseOffset(true), dur + 0.03);

    // Churning sub-vortex spin hum
    const hum = ctx.createOscillator();
    hum.type = 'triangle';
    hum.frequency.setValueAtTime(88, now);
    hum.frequency.exponentialRampToValueAtTime(175, now + 0.35);
    hum.frequency.exponentialRampToValueAtTime(76, now + dur);
    const hGain = ctx.createGain();
    hGain.gain.setValueAtTime(0.005, now);
    hGain.gain.linearRampToValueAtTime(0.22, now + 0.12);
    hGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    hum.connect(hGain);
    hGain.connect(bus);
    this.scheduleDisconnect(hum, hGain);
    hum.start(now);
    hum.stop(now + dur + 0.02);
  }

  /** Bubble-collapse burst when the player shoots and breaks a Whirlpool Vortex. */
  public playWhirlpoolBreak(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    const burst = this.createNoiseSource(ctx, false);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(950, now);
    lp.frequency.exponentialRampToValueAtTime(180, now + 0.34);
    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(0.32, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    burst.connect(lp);
    lp.connect(bGain);
    bGain.connect(bus);
    this.scheduleDisconnect(burst, lp, bGain);
    burst.start(now, this.randomNoiseOffset(false), 0.38);

    // Rapid cluster of rising underwater pops
    for (let i = 0; i < 4; i++) {
      const start = now + i * 0.04;
      const pop = ctx.createOscillator();
      pop.type = 'sine';
      pop.frequency.setValueAtTime(190 + i * 55, start);
      pop.frequency.exponentialRampToValueAtTime(580 + i * 110, start + 0.065);
      const pGain = ctx.createGain();
      pGain.gain.setValueAtTime(0.14, start);
      pGain.gain.exponentialRampToValueAtTime(0.001, start + 0.075);
      pop.connect(pGain);
      pGain.connect(bus);
      this.scheduleDisconnect(pop, pGain);
      pop.start(start);
      pop.stop(start + 0.08);
    }
  }

  /** Deep resonating trident wave blast when firing Attack B (Trident Tidal Wave). */
  public playTridentWave(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // Deep resonating trident sub-wave pulse
    const pulse = ctx.createOscillator();
    pulse.type = 'sawtooth';
    pulse.frequency.setValueAtTime(165, now);
    pulse.frequency.exponentialRampToValueAtTime(52, now + 0.42);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, now);
    lp.frequency.exponentialRampToValueAtTime(140, now + 0.44);
    lp.Q.value = 3.6;
    const pGain = ctx.createGain();
    pGain.gain.setValueAtTime(0.01, now);
    pGain.gain.linearRampToValueAtTime(0.32, now + 0.04);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    pulse.connect(lp);
    lp.connect(pGain);
    pGain.connect(bus);
    this.scheduleDisconnect(pulse, lp, pGain);
    pulse.start(now);
    pulse.stop(now + 0.48);

    // Surging hydro-blade water rush
    const wash = this.createNoiseSource(ctx, true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(980, now);
    bp.frequency.exponentialRampToValueAtTime(260, now + 0.36);
    bp.Q.value = 1.9;
    const wGain = ctx.createGain();
    wGain.gain.setValueAtTime(0.28, now);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    wash.connect(bp);
    bp.connect(wGain);
    wGain.connect(bus);
    this.scheduleDisconnect(wash, bp, wGain);
    wash.start(now, this.randomNoiseOffset(true), 0.4);
  }

  /** Seabed fissure rumble + boiling bubble warning before Attack C (Geyser Eruption). */
  public playGeyserWarning(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    const dur = 0.65;

    const rumble = this.createBrownNoiseSource(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(110, now);
    lp.frequency.linearRampToValueAtTime(340, now + dur);
    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(0.005, now);
    rGain.gain.linearRampToValueAtTime(0.28, now + 0.2);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    rumble.connect(lp);
    lp.connect(rGain);
    rGain.connect(bus);
    this.scheduleDisconnect(rumble, lp, rGain);
    rumble.start(now, this.randomBrownNoiseOffset(), dur + 0.02);
  }

  /** Massive high-pressure hydro-jet blast when Geyser Eruption shoots upward. */
  public playGeyserErupt(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    const dur = 1.15;

    const jet = this.createNoiseSource(ctx, true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(240, now);
    bp.frequency.exponentialRampToValueAtTime(1120, now + 0.16);
    bp.frequency.exponentialRampToValueAtTime(340, now + dur);
    bp.Q.value = 1.3;
    const jGain = ctx.createGain();
    jGain.gain.setValueAtTime(0.01, now);
    jGain.gain.linearRampToValueAtTime(0.42, now + 0.06);
    jGain.gain.linearRampToValueAtTime(0.24, now + 0.75);
    jGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    jet.connect(bp);
    bp.connect(jGain);
    jGain.connect(bus);
    this.scheduleDisconnect(jet, bp, jGain);
    jet.start(now, this.randomNoiseOffset(true), dur + 0.03);

    // Deep volcanic vent boom
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.55);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.36, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    sub.connect(sGain);
    sGain.connect(bus);
    this.scheduleDisconnect(sub, sGain);
    sub.start(now);
    sub.stop(now + 0.6);
  }

  /** Sweeping wall-current roar for Poseidon Riptide Jet. */
  public playTorrentCascade(): void {
    if (this.playDecodedSample('poseidonRiptideJet', 0.92)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    const dur = 0.95;

    const rush = this.createNoiseSource(ctx, true);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(180, now);
    lp.frequency.exponentialRampToValueAtTime(680, now + 0.35);
    lp.frequency.exponentialRampToValueAtTime(210, now + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.005, now);
    gain.gain.linearRampToValueAtTime(0.34, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    rush.connect(lp);
    lp.connect(gain);
    gain.connect(bus);
    this.scheduleDisconnect(rush, lp, gain);
    rush.start(now, this.randomNoiseOffset(true), dur + 0.03);
  }

  /** Phase 2: The Abyss Wakens — deep seismic ocean pressure boom + surging vortex roar. */
  public playPoseidonAwaken(): void {
    if (this.playDecodedSample('poseidonAwaken', 0.92)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(135, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 1.15);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.01, now);
    sGain.gain.linearRampToValueAtTime(0.46, now + 0.08);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    sub.connect(sGain);
    sGain.connect(bus);
    this.scheduleDisconnect(sub, sGain);
    sub.start(now);
    sub.stop(now + 1.25);

    const surge = this.createBrownNoiseSource(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(160, now);
    bp.frequency.exponentialRampToValueAtTime(640, now + 0.65);
    bp.frequency.exponentialRampToValueAtTime(190, now + 1.45);
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.42, now + 0.2);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.48);
    surge.connect(bp);
    bp.connect(g);
    g.connect(bus);
    this.scheduleDisconnect(surge, bp, g);
    surge.start(now, this.randomBrownNoiseOffset(), 1.52);
  }

  /** Distant muffled underwater thunder rumble accompanying Phase 2 surface lightning. */
  public playUnderwaterThunder(): void {
    if (this.playDecodedSample('poseidonThunder', 0.72)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    const dur = 0.85;

    const thunder = this.createBrownNoiseSource(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, now);
    lp.frequency.exponentialRampToValueAtTime(75, now + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.07);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    thunder.connect(lp);
    lp.connect(g);
    g.connect(bus);
    this.scheduleDisconnect(thunder, lp, g);
    thunder.start(now, this.randomBrownNoiseOffset(), dur + 0.03);
  }

  /** Short, resonant underwater sweep + muffled metallic ring when Poseidon commands the Diagonal Fish Swarm. */
  public playTridentCommand(): void {
    if (this.playDecodedSample('poseidonTridentCommand', 0.88)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // Resonant underwater trident swing sweep (filtered pink noise)
    const sweep = this.createNoiseSource(ctx, true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(280, now);
    bp.frequency.exponentialRampToValueAtTime(1180, now + 0.16);
    bp.frequency.exponentialRampToValueAtTime(340, now + 0.44);
    bp.Q.value = 3.4;

    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.005, now);
    sGain.gain.linearRampToValueAtTime(0.32, now + 0.08);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

    sweep.connect(bp);
    bp.connect(sGain);
    sGain.connect(bus);
    this.scheduleDisconnect(sweep, bp, sGain);
    sweep.start(now, this.randomNoiseOffset(true), 0.48);

    // Muffled underwater metallic trident ring (inharmonic low-passed steel resonance, non-musical)
    const freqs = [412, 687];
    for (let i = 0; i < freqs.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freqs[i], now + 0.04);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.92, now + 0.42);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(920, now);
      lp.frequency.exponentialRampToValueAtTime(280, now + 0.44);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.002, now);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.16 : 0.1, now + 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      osc.connect(lp);
      lp.connect(g);
      g.connect(bus);
      this.scheduleDisconnect(osc, lp, g);
      osc.start(now + 0.04);
      osc.stop(now + 0.48);
    }
  }

  /** Filtered white-noise water-rush whoosh layered with rapid subtle bubble pops for the Diagonal Fish Swarm. */
  /** Sweeping diagonal underwater fish-wave rush (ElevenLabs MP3 if present, else procedural). */
  public playFishSwarm(): void {
    if (this.playDecodedSample('poseidonFishWave', 0.92)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    const dur = 1.05;

    // Surging water-rush whoosh (bandpass white noise)
    const rush = this.createNoiseSource(ctx, false);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.exponentialRampToValueAtTime(1250, now + 0.28);
    bp.frequency.exponentialRampToValueAtTime(360, now + dur);
    bp.Q.value = 1.8;

    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(0.005, now);
    rGain.gain.linearRampToValueAtTime(0.24, now + 0.16);
    rGain.gain.linearRampToValueAtTime(0.18, now + 0.65);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    rush.connect(bp);
    bp.connect(rGain);
    rGain.connect(bus);
    this.scheduleDisconnect(rush, bp, rGain);
    rush.start(now, this.randomNoiseOffset(false), dur + 0.04);

    // Rapid subtle darting bubble pops as the school streams past
    for (let i = 0; i < 7; i++) {
      const start = now + 0.06 + i * 0.11 + Math.random() * 0.03;
      const pop = ctx.createOscillator();
      pop.type = 'sine';
      const baseF = 240 + (i % 4) * 75;
      pop.frequency.setValueAtTime(baseF, start);
      pop.frequency.exponentialRampToValueAtTime(baseF * 2.35, start + 0.055);
      const pGain = ctx.createGain();
      pGain.gain.setValueAtTime(0.002, start);
      pGain.gain.linearRampToValueAtTime(0.085, start + 0.014);
      pGain.gain.exponentialRampToValueAtTime(0.001, start + 0.062);
      pop.connect(pGain);
      pGain.connect(bus);
      this.scheduleDisconnect(pop, pGain);
      pop.start(start);
      pop.stop(start + 0.07);
    }
  }

  /** Crisp underwater bubble pop when the player shoots down a surging fish. */
  public playFishPop(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    if (now - this.lastFishPopTime < 0.04) return;
    this.lastFishPopTime = now;

    const pop = ctx.createOscillator();
    pop.type = 'sine';
    const base = 260 + Math.random() * 90;
    pop.frequency.setValueAtTime(base, now);
    pop.frequency.exponentialRampToValueAtTime(base * 2.6, now + 0.055);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.13, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    pop.connect(g);
    g.connect(bus);
    this.scheduleDisconnect(pop, g);
    pop.start(now);
    pop.stop(now + 0.07);
  }

  /** Intense rising underwater vortex swirl while Poseidon charges his 3-way Trident Throw. */
  public playTridentChargeSwirl(): void {
    if (this.playDecodedSample('poseidonTridentCharge', 0.9)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // Dual counter-sweeping high-Q swirling water vortex layers
    for (let layer = 0; layer < 2; layer++) {
      const water = this.createNoiseSource(ctx, layer === 1);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(layer === 0 ? 220 : 480, now);
      bp.frequency.exponentialRampToValueAtTime(layer === 0 ? 1750 : 1120, now + 0.58);
      bp.Q.value = layer === 0 ? 6.5 : 4.2;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(layer === 0 ? 8 : 11.5, now);
      lfo.frequency.linearRampToValueAtTime(layer === 0 ? 20 : 25, now + 0.58);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(layer === 0 ? 310 : 240, now);
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.015, now);
      g.gain.linearRampToValueAtTime(layer === 0 ? 0.36 : 0.24, now + 0.44);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);

      water.connect(bp);
      bp.connect(g);
      g.connect(bus);
      this.scheduleDisconnect(water, bp, g, lfo, lfoGain);
      water.start(now, this.randomNoiseOffset(layer === 1), 0.64);
      lfo.start(now);
      lfo.stop(now + 0.64);
    }

    // Churning underwater vortex sub-pressure hum
    const hum = ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.setValueAtTime(115, now);
    hum.frequency.exponentialRampToValueAtTime(340, now + 0.58);
    const humLp = ctx.createBiquadFilter();
    humLp.type = 'lowpass';
    humLp.frequency.setValueAtTime(640, now);
    const humLfo = ctx.createOscillator();
    humLfo.type = 'sine';
    humLfo.frequency.setValueAtTime(13, now);
    const humLfoG = ctx.createGain();
    humLfoG.gain.setValueAtTime(36, now);
    humLfo.connect(humLfoG);
    humLfoG.connect(hum.frequency);
    const hGain = ctx.createGain();
    hGain.gain.setValueAtTime(0.01, now);
    hGain.gain.linearRampToValueAtTime(0.22, now + 0.48);
    hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    hum.connect(humLp);
    humLp.connect(hGain);
    hGain.connect(bus);
    this.scheduleDisconnect(hum, humLp, humLfo, humLfoG, hGain);
    hum.start(now);
    humLfo.start(now);
    hum.stop(now + 0.64);
    humLfo.stop(now + 0.64);
  }

  /** Intense churning vortex trident launch whoosh + tri-split whirlpool swirl (ElevenLabs MP3 if present). */
  public playTridentThrow(): void {
    if (this.playDecodedSample('poseidonTridentSwirl', 0.94)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // Primary high-intensity swirling vortex torrent
    const whoosh = this.createNoiseSource(ctx, false);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1950, now);
    bp.frequency.exponentialRampToValueAtTime(240, now + 0.68);
    bp.Q.value = 5.8;

    const swirlLfo = ctx.createOscillator();
    swirlLfo.type = 'sine';
    swirlLfo.frequency.setValueAtTime(22, now);
    swirlLfo.frequency.exponentialRampToValueAtTime(8.5, now + 0.68);
    const swirlDepth = ctx.createGain();
    swirlDepth.gain.setValueAtTime(520, now);
    swirlLfo.connect(swirlDepth);
    swirlDepth.connect(bp.frequency);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.46, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    whoosh.connect(bp);
    bp.connect(g);
    g.connect(bus);
    this.scheduleDisconnect(whoosh, bp, g, swirlLfo, swirlDepth);
    whoosh.start(now, this.randomNoiseOffset(false), 0.74);
    swirlLfo.start(now);
    swirlLfo.stop(now + 0.74);

    // Deep swirling undertow body layer for heavy hydro-vortex weight
    const undertow = this.createBrownNoiseSource(ctx);
    const uBp = ctx.createBiquadFilter();
    uBp.type = 'bandpass';
    uBp.frequency.setValueAtTime(520, now);
    uBp.frequency.exponentialRampToValueAtTime(140, now + 0.62);
    uBp.Q.value = 2.6;
    const uGain = ctx.createGain();
    uGain.gain.setValueAtTime(0.38, now);
    uGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    undertow.connect(uBp);
    uBp.connect(uGain);
    uGain.connect(bus);
    this.scheduleDisconnect(undertow, uBp, uGain);
    undertow.start(now, this.randomBrownNoiseOffset(), 0.68);

    // Three staggered swirling split sweeps synced to the 3-way split at +0.14s
    const splitFreqs = [410, 560, 740];
    for (let i = 0; i < splitFreqs.length; i++) {
      const start = now + (i === 0 ? 0 : 0.13 + (i - 1) * 0.03);
      const spear = ctx.createOscillator();
      spear.type = 'sawtooth';
      spear.frequency.setValueAtTime(splitFreqs[i], start);
      spear.frequency.exponentialRampToValueAtTime(splitFreqs[i] * 0.28, start + 0.3);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1250, start);
      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(i === 0 ? 0.25 : 0.17, start);
      sGain.gain.exponentialRampToValueAtTime(0.001, start + 0.32);
      spear.connect(lp);
      lp.connect(sGain);
      sGain.connect(bus);
      this.scheduleDisconnect(spear, lp, sGain);
      spear.start(start);
      spear.stop(start + 0.34);
    }
  }

  /** Crisp underwater metallic clang when the returning trident snaps back into Poseidon's hand. */
  public playTridentCatch(): void {
    if (this.playDecodedSample('poseidonTridentCatch', 0.88)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    const partials = [480, 795, 1180];
    for (let i = 0; i < partials.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(partials[i], now);
      osc.frequency.exponentialRampToValueAtTime(partials[i] * 0.94, now + 0.18);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1100, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(i === 0 ? 0.2 : 0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(lp);
      lp.connect(g);
      g.connect(bus);
      this.scheduleDisconnect(osc, lp, g);
      osc.start(now);
      osc.stop(now + 0.22);
    }
  }

  /** Heavy underwater seismic seabed impact for Earthshaker Slam. */
  public playEarthshakerSlam(): void {
    if (this.playDecodedSample('poseidonEarthshakerSlam', 0.95)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(118, now);
    sub.frequency.exponentialRampToValueAtTime(30, now + 0.62);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.46, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.66);
    sub.connect(sGain);
    sGain.connect(bus);
    this.scheduleDisconnect(sub, sGain);
    sub.start(now);
    sub.stop(now + 0.68);

    const rumble = this.createBrownNoiseSource(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(480, now);
    lp.frequency.exponentialRampToValueAtTime(110, now + 0.72);
    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(0.36, now);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    rumble.connect(lp);
    lp.connect(rGain);
    rGain.connect(bus);
    this.scheduleDisconnect(rumble, lp, rGain);
    rumble.start(now, this.randomBrownNoiseOffset(), 0.78);
  }

  /**
   * poseidon_bubble_launch: Deep, muffled underwater depth-charge thump + pressurized water release
   * (uses ElevenLabs MP3 if present, otherwise non-cartoon procedural synthesis).
   */
  public playHydroBubbleCast(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // Muffled underwater depth-charge sub-thump
    const thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(92, now);
    thump.frequency.exponentialRampToValueAtTime(34, now + 0.2);
    const tLp = ctx.createBiquadFilter();
    tLp.type = 'lowpass';
    tLp.frequency.setValueAtTime(190, now);
    const tGain = ctx.createGain();
    tGain.gain.setValueAtTime(0.42, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    thump.connect(tLp);
    tLp.connect(tGain);
    tGain.connect(bus);
    this.scheduleDisconnect(thump, tLp, tGain);
    thump.start(now);
    thump.stop(now + 0.24);

    // Pressurized water jet release hiss (bandpassed brown/pink noise — zero cartoon bloops)
    const release = this.createNoiseSource(ctx, true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(640, now);
    bp.frequency.exponentialRampToValueAtTime(210, now + 0.22);
    bp.Q.value = 1.6;
    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(0.28, now);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    release.connect(bp);
    bp.connect(rGain);
    rGain.connect(bus);
    this.scheduleDisconnect(release, bp, rGain);
    release.start(now, this.randomNoiseOffset(true), 0.26);
  }

  /**
   * poseidon_bubble_burst: Crisp, punchy underwater cavitation snap + pressurized splash
   * (uses ElevenLabs MP3 if present, otherwise procedural cavitation burst).
   */
  public playHydroBubbleBurst(): void {
    if (this.playDecodedSample('poseidonDebrisBreak', 0.9)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // Sharp underwater cavitation implosion snap
    const snap = this.createNoiseSource(ctx, false);
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2400, now);
    hp.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    hp.Q.value = 2.8;
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.42, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    snap.connect(hp);
    hp.connect(sGain);
    sGain.connect(bus);
    this.scheduleDisconnect(snap, hp, sGain);
    snap.start(now, this.randomNoiseOffset(false), 0.18);

    // Punchy low cavitation concussive thud
    const punch = ctx.createOscillator();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(160, now);
    punch.frequency.exponentialRampToValueAtTime(44, now + 0.13);
    const pGain = ctx.createGain();
    pGain.gain.setValueAtTime(0.32, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    punch.connect(pGain);
    pGain.connect(bus);
    this.scheduleDisconnect(punch, pGain);
    punch.start(now);
    punch.stop(now + 0.16);

    // Pressurized splash tail
    const splash = this.createNoiseSource(ctx, true);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1350, now + 0.02);
    lp.frequency.exponentialRampToValueAtTime(280, now + 0.28);
    const spGain = ctx.createGain();
    spGain.gain.setValueAtTime(0.24, now + 0.02);
    spGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    splash.connect(lp);
    lp.connect(spGain);
    spGain.connect(bus);
    this.scheduleDisconnect(splash, lp, spGain);
    splash.start(now + 0.02, this.randomNoiseOffset(true), 0.32);
  }

  /**
   * Poseidon Phase 2 Transition Apex Roar (/sfx/poseidon/poseidon_phase2_roar.mp3 if generated via ElevenLabs,
   * with a deep resonant underwater roar + tectonic water shockwave procedural fallback).
   */
  public playPoseidonPhase2Roar(): void {
    if (this.playDecodedSample('poseidonPhase2Roar', 0.96)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // Deep resonant underwater bellow + tectonic shockwave
    const roarOsc = ctx.createOscillator();
    roarOsc.type = 'sawtooth';
    roarOsc.frequency.setValueAtTime(112, now);
    roarOsc.frequency.exponentialRampToValueAtTime(158, now + 0.24);
    roarOsc.frequency.exponentialRampToValueAtTime(42, now + 1.25);

    const clipper = this.createSoftClipper(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(540, now);
    lp.frequency.exponentialRampToValueAtTime(160, now + 1.25);
    lp.Q.value = 3.2;

    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(0.01, now);
    oGain.gain.linearRampToValueAtTime(0.36, now + 0.12);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 1.3);

    roarOsc.connect(clipper);
    clipper.connect(lp);
    lp.connect(oGain);
    oGain.connect(bus);
    this.scheduleDisconnect(roarOsc, clipper, lp, oGain);
    roarOsc.start(now);
    roarOsc.stop(now + 1.34);

    // Tectonic water shockwave surge
    const surge = this.createBrownNoiseSource(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(220, now);
    bp.frequency.exponentialRampToValueAtTime(860, now + 0.22);
    bp.frequency.exponentialRampToValueAtTime(140, now + 1.35);
    bp.Q.value = 1.4;
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.01, now);
    sGain.gain.linearRampToValueAtTime(0.45, now + 0.09);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
    surge.connect(bp);
    bp.connect(sGain);
    sGain.connect(bus);
    this.scheduleDisconnect(surge, bp, sGain);
    surge.start(now, this.randomBrownNoiseOffset(), 1.44);
  }

  /** Underwater disintegration bubble-explosion on Poseidon's defeat. */
  public playPoseidonDefeat(): void {
    if (this.playDecodedSample('poseidonDefeat', 0.96)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    const boom = this.createBrownNoiseSource(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(680, now);
    lp.frequency.exponentialRampToValueAtTime(110, now + 1.25);
    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(0.42, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 1.3);
    boom.connect(lp);
    lp.connect(bGain);
    bGain.connect(bus);
    this.scheduleDisconnect(boom, lp, bGain);
    boom.start(now, this.randomBrownNoiseOffset(), 1.35);

    // Rising cascade of underwater disintegration bubbles
    for (let i = 0; i < 8; i++) {
      const start = now + i * 0.11;
      const pop = ctx.createOscillator();
      pop.type = 'sine';
      pop.frequency.setValueAtTime(170 + (i % 3) * 65, start);
      pop.frequency.exponentialRampToValueAtTime(540 + i * 60, start + 0.09);
      const pGain = ctx.createGain();
      pGain.gain.setValueAtTime(0.14, start);
      pGain.gain.exponentialRampToValueAtTime(0.001, start + 0.1);
      pop.connect(pGain);
      pGain.connect(bus);
      this.scheduleDisconnect(pop, pGain);
      pop.start(start);
      pop.stop(start + 0.11);
    }
  }

  // ============================================================================
  // 1C. AMBIENCE LOOP: THOR SNOWY WIND (PHASE 1) -> HARD THUNDER STORM (PHASE 2)
  // ============================================================================

  public startThorAmbience(phase: 1 | 2 = 1): void {
    this.thorAmbienceDesired = true;
    this.thorAmbiencePhase = phase;
    this.thorAmbiencePaused = false;

    if (!this.ctx || !this.compressor) {
      this.unlock();
    }
    if (!this.ctx || !this.compressor || this.ctx.state !== 'running') {
      return;
    }

    this.buildThorAmbienceGraph();
    this.setThorAmbienceIntensity(phase);
    this.setThorAmbiencePaused(false);
  }

  private getThorTargetGains(): { wind: number; storm: number } {
    if (this.thorAmbiencePaused) return { wind: 0, storm: 0 };
    if (this.thorAmbiencePhase === 2) {
      return { wind: 0.16, storm: 0.36 };
    }
    return { wind: 0.28, storm: 0 };
  }

  private buildThorAmbienceGraph(): void {
    if (!this.ctx || !this.compressor) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (!this.thorAmbienceNodes) {
      this.thorAmbienceNodes = {
        windSource: null,
        windGain: null,
        stormSource: null,
        stormGain: null,
      };
    }

    const targets = this.getThorTargetGains();

    // Layer 1: Freezing Nordic Snowy Wind (plays in Phase 1 and stays gently layered in Phase 2)
    const windBuf = this.sampleBuffers.thorSnowyWind ?? this.sampleBuffers.thorAmbience;
    if (windBuf && !this.thorAmbienceNodes.windSource) {
      const src = ctx.createBufferSource();
      src.buffer = windBuf;
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(Math.max(0.0001, targets.wind), now + 0.55);
      src.connect(gain);
      gain.connect(this.compressor);
      src.start(now);
      this.thorAmbienceNodes.windSource = src;
      this.thorAmbienceNodes.windGain = gain;
    }

    // Layer 2: Phase 2 Raging Hard-Thunder Storm Tempest (crossfades in dramatically for Phase 2!)
    const stormBuf = this.sampleBuffers.thorPhase2Storm;
    if (stormBuf && !this.thorAmbienceNodes.stormSource) {
      const src = ctx.createBufferSource();
      src.buffer = stormBuf;
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      if (targets.storm > 0.001) {
        gain.gain.linearRampToValueAtTime(targets.storm, now + 0.65);
      }
      src.connect(gain);
      gain.connect(this.compressor);
      src.start(now);
      this.thorAmbienceNodes.stormSource = src;
      this.thorAmbienceNodes.stormGain = gain;
    }
  }

  public setThorAmbienceIntensity(phase: 1 | 2): void {
    this.thorAmbiencePhase = phase;
    if (!this.thorAmbienceNodes || !this.ctx) return;
    const now = this.ctx.currentTime;
    const targets = this.getThorTargetGains();
    if (this.thorAmbienceNodes.windGain) {
      this.thorAmbienceNodes.windGain.gain.setTargetAtTime(targets.wind, now, 0.45);
    }
    if (this.thorAmbienceNodes.stormGain) {
      this.thorAmbienceNodes.stormGain.gain.setTargetAtTime(targets.storm, now, 0.45);
    }
  }

  public setThorAmbiencePaused(paused: boolean): void {
    this.thorAmbiencePaused = paused;
    if (!this.thorAmbienceNodes || !this.ctx) return;
    const now = this.ctx.currentTime;
    const targets = this.getThorTargetGains();
    if (this.thorAmbienceNodes.windGain) {
      this.thorAmbienceNodes.windGain.gain.setTargetAtTime(targets.wind, now, 0.08);
    }
    if (this.thorAmbienceNodes.stormGain) {
      this.thorAmbienceNodes.stormGain.gain.setTargetAtTime(targets.storm, now, 0.08);
    }
  }

  public stopThorAmbience(): void {
    this.thorAmbienceDesired = false;
    this.thorAmbiencePaused = false;
    const nodes = this.thorAmbienceNodes;
    this.thorAmbienceNodes = null;
    if (!nodes || !this.ctx) return;

    const now = this.ctx.currentTime;
    const stopLayer = (src: AudioBufferSourceNode | null, gain: GainNode | null) => {
      if (!src || !gain) return;
      const pair: AudioNode[] = [src, gain];
      src.onended = () => {
        src.onended = null;
        this.disconnectNodes(pair);
      };
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0.0001, now + 0.22);
        src.stop(now + 0.25);
      } catch {
        this.disconnectNodes(pair);
      }
    };
    stopLayer(nodes.windSource, nodes.windGain);
    stopLayer(nodes.stormSource, nodes.stormGain);
  }

  // ==================== THOR — GOD OF THUNDER PROCEDURAL SFX ====================

  /** Mjölnir wind-up telegraph: rising electric crackle + metallic magnetic hum. */
  public playThorMjolnirTelegraph(): void {
    if (this.playDecodedSample('thorMjolnirTelegraph', 0.85, undefined, 0.04)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    const hum = ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.setValueAtTime(115, now);
    hum.frequency.exponentialRampToValueAtTime(340, now + 0.42);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(280, now);
    bp.frequency.exponentialRampToValueAtTime(1400, now + 0.42);
    bp.Q.value = 3.0;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.005, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.34);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    hum.connect(bp);
    bp.connect(gain);
    gain.connect(bus);
    this.scheduleDisconnect(hum, bp, gain);
    hum.start(now);
    hum.stop(now + 0.48);

    this.emitFilteredNoise(ctx, bus, now + 0.14, 0.22, 'highpass', 3200, 2.0, 0.14);
  }

  /** Mjölnir heavy boomerang throw: deep metallic whoosh + thunder snap. */
  public playThorMjolnirThrow(): void {
    if (this.playDecodedSample('thorMjolnirThrow', 0.92, undefined, 0.04)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // Heavy air-splitting swoosh
    const whoosh = this.createNoiseSource(ctx, true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(240, now);
    bp.frequency.exponentialRampToValueAtTime(1350, now + 0.12);
    bp.frequency.exponentialRampToValueAtTime(260, now + 0.48);
    bp.Q.value = 1.8;
    const wGain = ctx.createGain();
    wGain.gain.setValueAtTime(0.01, now);
    wGain.gain.linearRampToValueAtTime(0.36, now + 0.06);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    whoosh.connect(bp);
    bp.connect(wGain);
    wGain.connect(bus);
    this.scheduleDisconnect(whoosh, bp, wGain);
    whoosh.start(now, this.randomNoiseOffset(true), 0.52);

    // Sub punch
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(150, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.22);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.34, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    sub.connect(sGain);
    sGain.connect(bus);
    this.scheduleDisconnect(sub, sGain);
    sub.start(now);
    sub.stop(now + 0.26);
  }

  /** Mjölnir apex radial lightning spark burst. */
  public playThorMjolnirApexBurst(): void {
    if (this.playDecodedSample('thorMjolnirApex', 0.9, undefined, 0.05)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    const zap = ctx.createOscillator();
    zap.type = 'sawtooth';
    zap.frequency.setValueAtTime(1400, now);
    zap.frequency.exponentialRampToValueAtTime(190, now + 0.2);
    const zGain = ctx.createGain();
    zGain.gain.setValueAtTime(0.22, now);
    zGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    zap.connect(zGain);
    zGain.connect(bus);
    this.scheduleDisconnect(zap, zGain);
    zap.start(now);
    zap.stop(now + 0.24);

    this.emitFilteredNoise(ctx, bus, now, 0.16, 'highpass', 2600, 1.5, 0.24);
  }

  /** Crisp breaking-glass impact when player shots hit flying Mjölnir! */
  public playThorMjolnirDeflect(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    if (now - this.lastHitTime < 0.065) return;
    this.lastHitTime = now;
    if (this.playDecodedSample('thorGlassHit', 0.85, undefined, 0.09)) return;

    const ring = ctx.createOscillator();
    ring.type = 'triangle';
    ring.frequency.setValueAtTime(1980 + Math.random() * 260, now);
    ring.frequency.exponentialRampToValueAtTime(920, now + 0.11);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    ring.connect(gain);
    gain.connect(bus);
    this.scheduleDisconnect(ring, gain);
    ring.start(now);
    ring.stop(now + 0.13);
  }

  /** Solid catch thud when Mjölnir returns to Thor's gauntlet. */
  public playThorMjolnirCatch(): void {
    if (this.playDecodedSample('thorMjolnirCatch', 0.85, undefined, 0.04)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    const thud = ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(130, now);
    thud.frequency.exponentialRampToValueAtTime(45, now + 0.14);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    thud.connect(gain);
    gain.connect(bus);
    this.scheduleDisconnect(thud, gain);
    thud.start(now);
    thud.stop(now + 0.16);
  }

  /** Skyfall lightning telegraph: sizzling overhead cloud static. */
  public playThorSkyfallTelegraph(): void {
    if (this.playDecodedSample('thorSkyfallTelegraph', 0.82, undefined, 0.04)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    this.emitFilteredNoise(ctx, bus, now, 0.45, 'bandpass', 3600, 3.2, 0.17);
    const rumble = this.createBrownNoiseSource(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(180, now);
    lp.frequency.linearRampToValueAtTime(420, now + 0.5);
    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(0.008, now);
    rGain.gain.linearRampToValueAtTime(0.2, now + 0.42);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    rumble.connect(lp);
    lp.connect(rGain);
    rGain.connect(bus);
    this.scheduleDisconnect(rumble, lp, rGain);
    rumble.start(now, this.randomBrownNoiseOffset(), 0.58);
  }

  /** Jagged skyfall lightning crack + booming thunderclap! */
  public playThorThunderStrike(): void {
    if (this.playDecodedSample('thorThunderStrike', 0.95, undefined, 0.05)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // Razor-sharp white-noise crack
    this.emitFilteredNoise(ctx, bus, now, 0.14, 'highpass', 1800, 0.9, 0.34);

    // Deep rolling thunderclap body
    const thunder = this.createBrownNoiseSource(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(920, now);
    lp.frequency.exponentialRampToValueAtTime(135, now + 0.72);
    const tGain = ctx.createGain();
    tGain.gain.setValueAtTime(0.42, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.76);
    thunder.connect(lp);
    lp.connect(tGain);
    tGain.connect(bus);
    this.scheduleDisconnect(thunder, lp, tGain);
    thunder.start(now, this.randomBrownNoiseOffset(), 0.78);

    // Sub impact
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.35);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.36, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    sub.connect(sGain);
    sGain.connect(bus);
    this.scheduleDisconnect(sub, sGain);
    sub.start(now);
    sub.stop(now + 0.4);
  }

  /** Storm Conductor Orbs summon hum. */
  public playThorStormOrbsSummon(): void {
    if (this.playDecodedSample('thorShieldSummon', 0.9, undefined, 0.04)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.28);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(620, now);
    bp.Q.value = 3.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(bp);
    bp.connect(gain);
    gain.connect(bus);
    this.scheduleDisconnect(osc, bp, gain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  /** Storm Conductor Orb shattered by player gunfire — full crystal glass shatter! */
  public playThorStormOrbShatter(): void {
    if (this.playDecodedSample('thorGlassShatter', 0.96, undefined, 0.05)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    this.emitFilteredNoise(ctx, bus, now, 0.22, 'bandpass', 2400, 1.4, 0.28);
    const drop = ctx.createOscillator();
    drop.type = 'sawtooth';
    drop.frequency.setValueAtTime(980, now);
    drop.frequency.exponentialRampToValueAtTime(95, now + 0.26);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    drop.connect(gain);
    gain.connect(bus);
    this.scheduleDisconnect(drop, gain);
    drop.start(now);
    drop.stop(now + 0.3);
  }

  /** Storm Orb linked electric arc discharge. */
  public playThorOrbChainDischarge(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    const arc = ctx.createOscillator();
    arc.type = 'sawtooth';
    arc.frequency.setValueAtTime(220, now);
    arc.frequency.linearRampToValueAtTime(640, now + 0.14);
    arc.frequency.exponentialRampToValueAtTime(140, now + 0.36);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1200;
    bp.Q.value = 2.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    arc.connect(bp);
    bp.connect(gain);
    gain.connect(bus);
    this.scheduleDisconnect(arc, bp, gain);
    arc.start(now);
    arc.stop(now + 0.4);
    this.emitFilteredNoise(ctx, bus, now, 0.25, 'highpass', 2800, 1.8, 0.18);
  }

  /** Phase 2 Bifrost Storm Beam charge telegraph. */
  public playThorBifrostCharge(): void {
    if (this.playDecodedSample('thorBifrostCharge', 0.88, undefined, 0.03)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    const sweep = ctx.createOscillator();
    sweep.type = 'sawtooth';
    sweep.frequency.setValueAtTime(140, now);
    sweep.frequency.exponentialRampToValueAtTime(920, now + 0.78);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340, now);
    bp.frequency.exponentialRampToValueAtTime(2600, now + 0.78);
    bp.Q.value = 3.5;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.005, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.68);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.82);
    sweep.connect(bp);
    bp.connect(gain);
    gain.connect(bus);
    this.scheduleDisconnect(sweep, bp, gain);
    sweep.start(now);
    sweep.stop(now + 0.84);
  }

  /** Phase 2 Bifrost Prismatic Storm Beam roaring fire! */
  public playThorBifrostFire(): void {
    if (this.playDecodedSample('thorBifrostFire', 0.96, undefined, 0.03)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    this.playThorThunderStrike();

    const beamNoise = this.createNoiseSource(ctx, true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, now);
    bp.frequency.exponentialRampToValueAtTime(620, now + 0.82);
    bp.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.65);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.86);
    beamNoise.connect(bp);
    bp.connect(gain);
    gain.connect(bus);
    this.scheduleDisconnect(beamNoise, bp, gain);
    beamNoise.start(now, this.randomNoiseOffset(true), 0.88);
  }

  /** Phase 2 Transition: Colossal storm call + thunder shockwave. */
  public playThorPhase2SkyCall(): void {
    if (this.playDecodedSample('thorPhase2Awakening', 0.98)) return;
    this.playThorThunderStrike();
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    const surge = ctx.createOscillator();
    surge.type = 'sawtooth';
    surge.frequency.setValueAtTime(95, now);
    surge.frequency.exponentialRampToValueAtTime(420, now + 1.25);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300, now);
    lp.frequency.exponentialRampToValueAtTime(1900, now + 1.25);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.9);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
    surge.connect(lp);
    lp.connect(gain);
    gain.connect(bus);
    this.scheduleDisconnect(surge, lp, gain);
    surge.start(now);
    surge.stop(now + 1.5);
  }

  /** Storm Orb Shield hit / blocking a player bullet — crisp breaking glass! */
  public playThorShieldBlock(): void {
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;
    if (now - this.lastHitTime < 0.065) return;
    this.lastHitTime = now;
    if (this.playDecodedSample('thorGlassHit', 0.85, undefined, 0.09)) return;

    const zap = ctx.createOscillator();
    zap.type = 'triangle';
    zap.frequency.setValueAtTime(1450 + Math.random() * 240, now);
    zap.frequency.exponentialRampToValueAtTime(520, now + 0.09);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    zap.connect(gain);
    gain.connect(bus);
    this.scheduleDisconnect(zap, gain);
    zap.start(now);
    zap.stop(now + 0.11);
  }

  /** Phase 2: Grabbing surrounding aura lightning into a crackling javelin! */
  public playThorLightningGrab(): void {
    if (this.playDecodedSample('thorLightningGrab', 0.9, undefined, 0.05)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(1280, now + 0.36);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(2400, now + 0.36);
    bp.Q.value = 3.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.28);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(bp);
    bp.connect(gain);
    gain.connect(bus);
    this.scheduleDisconnect(osc, bp, gain);
    osc.start(now);
    osc.stop(now + 0.42);
    this.emitFilteredNoise(ctx, bus, now + 0.08, 0.22, 'highpass', 3000, 1.8, 0.15);
  }

  /** Phase 2: Hurling the straight non-tracking Lightning Spear! */
  public playThorLightningThrow(): void {
    if (this.playDecodedSample('thorLightningThrow', 0.95, undefined, 0.05)) return;
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    // Sharp supersonic electric crack + downward plasma whip
    this.emitFilteredNoise(ctx, bus, now, 0.15, 'highpass', 2200, 1.2, 0.32);

    const whip = ctx.createOscillator();
    whip.type = 'sawtooth';
    whip.frequency.setValueAtTime(1850, now);
    whip.frequency.exponentialRampToValueAtTime(180, now + 0.24);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, now);
    bp.frequency.exponentialRampToValueAtTime(480, now + 0.24);
    bp.Q.value = 2.0;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    whip.connect(bp);
    bp.connect(gain);
    gain.connect(bus);
    this.scheduleDisconnect(whip, bp, gain);
    whip.start(now);
    whip.stop(now + 0.28);
  }

  /** Hard close-range thunder strike slamming onto Mjölnir (and Phase 2 thunder crashes)! */
  public playThorHardThunder(volume = 1.0): void {
    if (this.playDecodedSample('thorHardThunder', volume, undefined, 0.07)) return;
    this.playThorThunderStrike();
  }

  /** Phase 2 Transition: Booming greedy Viking god laugh! */
  public playThorPhase2Laugh(): void {
    this.playDecodedSample('thorPhase2Laugh', 1.0);
  }

  /** Phase 2 Transition Finale: Cataclysmic Allfather's Tempest burst! */
  public playThorPhase2Burst(): void {
    this.playThorThunderStrike();
    const audio = this.getReadyBus();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, now);
    sub.frequency.exponentialRampToValueAtTime(30, now + 0.85);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.48, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    sub.connect(sGain);
    sGain.connect(bus);
    this.scheduleDisconnect(sub, sGain);
    sub.start(now);
    sub.stop(now + 0.92);
  }
}

export const retroAudio = new RetroAudio();
