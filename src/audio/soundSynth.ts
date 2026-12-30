/**
 * Procedural Web Audio synthesizer for tactile wooden chess SFX.
 * Zero external audio assets required.
 */
class ChessSoundSynth {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private getCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private playWoodImpact(ctx: AudioContext, delay: number, freq: number, gainPeak: number, dur: number): void {
    const t = ctx.currentTime + delay;

    // Resonant woody body
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.4, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.55, t + dur);

    oscGain.gain.setValueAtTime(0.0001, t);
    oscGain.gain.linearRampToValueAtTime(gainPeak, t + 0.006);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);

    // Filtered noise transient for surface click
    const bufLen = Math.floor(ctx.sampleRate * 0.025);
    const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.25));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq * 3.8;
    filter.Q.value = 1.6;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(gainPeak * 0.65, t);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(t);
  }

  public playSelect(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const jitter = 0.94 + Math.random() * 0.12;
    this.playWoodImpact(ctx, 0, 520 * jitter, 0.09, 0.045);
  }

  public playSliderTick(levelIndex: number): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const base = 340 + levelIndex * 75;
    this.playWoodImpact(ctx, 0, base, 0.055, 0.032);
  }

  public playMove(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const jitter = 0.92 + Math.random() * 0.16;
    this.playWoodImpact(ctx, 0, 260 * jitter, 0.22, 0.085);
    this.playWoodImpact(ctx, 0.032, 340 * jitter, 0.09, 0.05);
  }

  public playCapture(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const jitter = 0.94 + Math.random() * 0.12;
    this.playWoodImpact(ctx, 0, 145 * jitter, 0.34, 0.14);
    this.playWoodImpact(ctx, 0.022, 390 * jitter, 0.18, 0.075);
  }

  public playCastle(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    this.playWoodImpact(ctx, 0, 250, 0.2, 0.08);
    this.playWoodImpact(ctx, 0.13, 300, 0.22, 0.085);
  }

  public playCheck(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime + 0.06;
    const notes = [523.25, 659.25];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + idx * 0.06);
      gain.gain.setValueAtTime(0.0001, t + idx * 0.06);
      gain.gain.linearRampToValueAtTime(0.09, t + idx * 0.06 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + idx * 0.06 + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + idx * 0.06);
      osc.stop(t + idx * 0.06 + 0.45);
    });
  }

  public playPromote(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    [392.0, 493.88, 587.33, 783.99].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + idx * 0.055);
      gain.gain.setValueAtTime(0.0001, t + idx * 0.055);
      gain.gain.linearRampToValueAtTime(0.08, t + idx * 0.055 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + idx * 0.055 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + idx * 0.055);
      osc.stop(t + idx * 0.055 + 0.48);
    });
  }

  public playVictory(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime + 0.05;
    [261.63, 329.63, 392.0, 523.25].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + idx * 0.09);
      gain.gain.setValueAtTime(0.0001, t + idx * 0.09);
      gain.gain.linearRampToValueAtTime(0.11, t + idx * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + idx * 0.09 + 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + idx * 0.09);
      osc.stop(t + idx * 0.09 + 0.95);
    });
  }

  public playDefeat(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime + 0.05;
    [293.66, 261.63, 220.0, 174.61].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + idx * 0.11);
      gain.gain.setValueAtTime(0.0001, t + idx * 0.11);
      gain.gain.linearRampToValueAtTime(0.095, t + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + idx * 0.11 + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + idx * 0.11);
      osc.stop(t + idx * 0.11 + 0.7);
    });
  }

  public playDraw(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime + 0.05;
    [329.63, 392.0, 329.63].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + idx * 0.12);
      gain.gain.setValueAtTime(0.0001, t + idx * 0.12);
      gain.gain.linearRampToValueAtTime(0.08, t + idx * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + idx * 0.12 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + idx * 0.12);
      osc.stop(t + idx * 0.12 + 0.6);
    });
  }
}

export const soundSynth = new ChessSoundSynth();
