/**
 * 基于 Web Audio API 的纯程序化电子街机战斗音效引擎
 * 同时输出到本地扬声器与 MediaStreamAudioDestinationNode（供录屏同步采集音轨）
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = true;

  private lastFireAt = 0;
  private lastBounceAt = 0;
  private lastExplosionAt = 0;

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? 0.35 : 0, this.ctx.currentTime, 0.015);
    }
    if (enabled) {
      this.unlock();
    }
  }

  /** 在用户交互手势内惰性初始化并唤醒 AudioContext */
  unlock(): boolean {
    if (typeof window === 'undefined') return false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.value = -14;
        compressor.knee.value = 18;
        compressor.ratio.value = 8;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.enabled ? 0.35 : 0;

        this.masterGain.connect(compressor);
        compressor.connect(this.ctx.destination);

        if (typeof this.ctx.createMediaStreamDestination === 'function') {
          this.streamDest = this.ctx.createMediaStreamDestination();
          compressor.connect(this.streamDest);
        }

        this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      } catch {
        this.ctx = null;
        return false;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return true;
  }

  /** 获取可供 MediaRecorder 混入视频的实时音轨（若静音或环境不支持则返回 null） */
  getAudioStream(): MediaStream | null {
    if (!this.enabled) return null;
    this.unlock();
    return this.streamDest ? this.streamDest.stream : null;
  }

  playFire(): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastFireAt < 45) return;
    this.lastFireAt = nowMs;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(65, t + 0.085);

    gain.gain.setValueAtTime(0.24, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.095);
  }

  playBounce(bounces = 1): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastBounceAt < 40) return;
    this.lastBounceAt = nowMs;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const baseFreq = Math.min(1100, 420 + bounces * 65);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, t + 0.04);

    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  playExplosion(): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastExplosionAt < 55) return;
    this.lastExplosionAt = nowMs;

    const t = this.ctx.currentTime;
    // 1. 低频冲击波
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'sawtooth';
    subOsc.frequency.setValueAtTime(140, t);
    subOsc.frequency.exponentialRampToValueAtTime(32, t + 0.26);
    subGain.gain.setValueAtTime(0.32, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    subOsc.connect(subGain);
    subGain.connect(this.masterGain);
    subOsc.start(t);
    subOsc.stop(t + 0.3);

    // 2. 滤波白噪声爆裂感
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1200, t);
      filter.frequency.exponentialRampToValueAtTime(180, t + 0.25);

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.28, t);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.27);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(this.masterGain);
      noise.start(t);
      noise.stop(t + 0.28);
    }
  }

  playRoundEnd(isWin: boolean): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const notes = isWin ? [523.25, 659.25, 783.99] : [440, 392];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const start = t + idx * 0.065;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.16, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.19);
    });
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.35);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }
}
