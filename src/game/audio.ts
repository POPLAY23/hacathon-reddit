/**
 * Procedural Web Audio API sound effects synthesizer for 1930s retro arcade feedback.
 * Zero external audio assets required; handles browser autoplay policies gracefully.
 */
export class RetroAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted: boolean = false;
  private lastShootTime = 0;
  private lastHitTime = 0;

  constructor() {
    try {
      const saved = localStorage.getItem('dbb_muted');
      if (saved === '1') {
        this.muted = true;
      }
    } catch {
      // Ignore storage errors in sandboxed iframes
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(muted ? 0 : 0.28, this.ctx.currentTime);
    }
    try {
      localStorage.setItem('dbb_muted', muted ? '1' : '0');
    } catch {
      // Ignore
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.28;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private getReadyContext(): { ctx: AudioContext; out: GainNode } | null {
    if (this.muted) return null;
    if (!this.ctx || !this.masterGain) {
      this.unlock();
    }
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') {
      return null;
    }
    return { ctx: this.ctx, out: this.masterGain };
  }

  public playShoot(): void {
    const audio = this.getReadyContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    if (now - this.lastShootTime < 0.055) return;
    this.lastShootTime = now;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660 + Math.random() * 60, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.065);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playHit(weakPoint = false): void {
    const audio = this.getReadyContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    if (now - this.lastHitTime < 0.035) return;
    this.lastHitTime = now;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = weakPoint ? 'sine' : 'square';
    osc.frequency.setValueAtTime(weakPoint ? 920 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(weakPoint ? 1320 : 120, now + 0.055);

    gain.gain.setValueAtTime(weakPoint ? 0.16 : 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playBlockBreak(): void {
    const audio = this.getReadyContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Crunchy noise burst + pop
    this.emitNoiseBurst(ctx, out, now, 0.12, 900, 0.22);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.11);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.125);
  }

  public playPlayerHit(): void {
    const audio = this.getReadyContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    this.emitNoiseBurst(ctx, out, now, 0.24, 520, 0.34);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.28);

    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.31);
  }

  public playSuperReady(): void {
    const audio = this.getReadyContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6 ragtime fanfare
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.22, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.17);
    });
  }

  public playSuperBlast(): void {
    const audio = this.getReadyContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    this.emitNoiseBurst(ctx, out, now, 0.45, 1400, 0.28);

    const freqs = [130.81, 261.63, 392.0, 523.25];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f * 0.9, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.45, now + 0.12);
      osc.frequency.exponentialRampToValueAtTime(f * 0.75, now + 0.55);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.6);
    });
  }

  public playTelegraph(): void {
    const audio = this.getReadyContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.linearRampToValueAtTime(760, now + 0.16);
    osc.frequency.linearRampToValueAtTime(520, now + 0.28);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.31);
  }

  public playBossDefeat(): void {
    const audio = this.getReadyContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Triple boom + upbeat 1930s knockout brass chord
    for (let i = 0; i < 3; i++) {
      this.emitNoiseBurst(ctx, out, now + i * 0.14, 0.22, 600 - i * 110, 0.32);
    }

    const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    fanfare.forEach((freq, idx) => {
      const start = now + 0.22 + idx * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.22, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  public playGameOver(): void {
    const audio = this.getReadyContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Classic cartoon descending trombone "wah-wah-wah-waaaah"
    const notes = [
      { freq: 311.13, dur: 0.22 },
      { freq: 293.66, dur: 0.22 },
      { freq: 277.18, dur: 0.22 },
      { freq: 261.63, dur: 0.55 },
    ];
    let t = now;
    notes.forEach((n, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(n.freq, t);
      if (idx === notes.length - 1) {
        osc.frequency.linearRampToValueAtTime(n.freq * 0.91, t + n.dur);
      }
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + n.dur);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1100;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + n.dur + 0.02);
      t += n.dur + 0.04;
    });
  }

  public playUiClick(): void {
    const audio = this.getReadyContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(560, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.04);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playSolarAbsorb(duration = 1.0): void {
    const audio = this.getReadyContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const dur = Math.max(0.25, duration);

    // Shimmering rising solar siphon hum (two slightly detuned oscillators)
    [220, 330.5].forEach((baseFreq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.95, now + dur);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.09, now + dur * 0.45);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    });
  }

  public playPowerUpChord(): void {
    const audio = this.getReadyContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Subtle impact shimmer + dramatic rising Egyptian/1930s golden brass power-up chord
    this.emitNoiseBurst(ctx, out, now, 0.24, 1200, 0.18);

    const chord = [261.63, 329.63, 392.0, 523.25, 659.25]; // C4 E4 G4 C5 E5
    chord.forEach((freq, idx) => {
      const start = now + idx * 0.032;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = idx < 2 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq * 0.88, start);
      osc.frequency.exponentialRampToValueAtTime(freq, start + 0.14);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.03, start + 0.56);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, start);
      filter.frequency.linearRampToValueAtTime(3200, start + 0.28);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.16 : 0.12, start + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.62);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.65);
    });
  }

  public playRocketWhoosh(): void {
    const audio = this.getReadyContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Bandpass noise ignition swoosh
    const dur = 0.42;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.exponentialRampToValueAtTime(1700, now + 0.16);
    filter.frequency.exponentialRampToValueAtTime(480, now + dur);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.01, now);
    nGain.gain.linearRampToValueAtTime(0.28, now + 0.07);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + dur + 0.02);

    // Cartoon jet whistle sweep
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.34);

    oGain.gain.setValueAtTime(0.11, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(oGain);
    oGain.connect(out);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playRocketExplode(): void {
    const audio = this.getReadyContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    this.emitNoiseBurst(ctx, out, now, 0.22, 740, 0.3);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.2);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  private emitNoiseBurst(
    ctx: AudioContext,
    out: GainNode,
    startTime: number,
    duration: number,
    cutoffHz: number,
    volume: number
  ): void {
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(cutoffHz, startTime);
    filter.Q.value = 0.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    source.start(startTime);
    source.stop(startTime + duration + 0.01);
  }
}

export const retroAudio = new RetroAudio();
