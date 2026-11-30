import { WonderTheme } from './types';

/**
 * Switch《超级马力欧兄弟 惊奇》现代 Web Audio 柔和合成音频与双轨配乐系统
 * （常态明快主旋律 + 惊奇激活后的 Wonder Time 电子跃动变奏）
 */
export class WonderSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private musicTimer = 0;
  private musicStep = 0;

  // 花王国明快常态旋律（Hz，0 为休止）
  private readonly flowerMelody = [
    523.25, 0, 659.25, 783.99, 0, 880.0, 783.99, 659.25,
    587.33, 659.25, 698.46, 0, 783.99, 659.25, 587.33, 0,
    523.25, 659.25, 783.99, 1046.5, 0, 987.77, 880.0, 783.99,
    698.46, 659.25, 587.33, 659.25, 523.25, 0, 392.0, 0,
  ];
  private readonly flowerBass = [
    130.81, 0, 196.0, 0, 146.83, 0, 196.0, 0,
    174.61, 0, 196.0, 0, 130.81, 0, 196.0, 0,
  ];

  // 惊奇时刻（Wonder Time）高能跳跃电子旋律
  private readonly wonderMelody = [
    659.25, 783.99, 987.77, 1318.51, 1174.66, 987.77, 880.0, 987.77,
    659.25, 880.0, 1046.5, 1396.91, 1318.51, 1046.5, 987.77, 783.99,
    740.0, 987.77, 1174.66, 1479.98, 1318.51, 1174.66, 987.77, 880.0,
    783.99, 987.77, 1318.51, 1567.98, 1318.51, 1174.66, 987.77, 0,
  ];
  private readonly wonderBass = [
    164.81, 329.63, 196.0, 392.0, 220.0, 440.0, 196.0, 392.0,
    146.83, 293.66, 174.61, 349.23, 196.0, 392.0, 196.0, 392.0,
  ];

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureContext();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  resetMusic(): void {
    this.musicTimer = 0;
    this.musicStep = 0;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    endFreq?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || freq <= 0) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq > 0) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.015, duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // 浏览器未授权交互时静默忽略
    }
  }

  /** 推进现代双轨合成背景音乐 */
  stepMusic(dt: number, theme: WonderTheme, wonderActive: boolean, playing: boolean, hurry: boolean): void {
    if (!this.enabled || !playing) return;
    const stepInterval = wonderActive
      ? 0.115
      : hurry
        ? 0.12
        : theme === 'special'
          ? 0.135
          : theme === 'sky'
            ? 0.165
            : 0.15;
    this.musicTimer += dt;
    if (this.musicTimer < stepInterval) return;
    this.musicTimer -= stepInterval;

    const lead = wonderActive ? this.wonderMelody : this.flowerMelody;
    const bass = wonderActive ? this.wonderBass : this.flowerBass;

    const mFreq = lead[this.musicStep % lead.length];
    const bFreq = bass[this.musicStep % bass.length];
    if (mFreq > 0) {
      this.playTone(mFreq, stepInterval * 0.85, wonderActive ? 'triangle' : 'sine', 0.032);
    }
    if (bFreq > 0) {
      this.playTone(bFreq, stepInterval * 0.9, 'triangle', 0.026);
    }
    this.musicStep += 1;
  }

  playJump(isBig: boolean, isFloatBadge = false): void {
    const base = isBig ? 330 : 410;
    const end = isFloatBadge ? 840 : 710;
    this.playTone(base, 0.13, 'triangle', 0.08, 0, end);
  }

  playWallJump(): void {
    this.playTone(460, 0.07, 'triangle', 0.08, 0, 740);
    this.playTone(690, 0.09, 'sine', 0.07, 0.04, 980);
  }

  playGlideOpen(): void {
    this.playTone(540, 0.09, 'sine', 0.05, 0, 780);
  }

  playElephantTransform(): void {
    this.playTone(220, 0.14, 'sawtooth', 0.055, 0, 310);
    this.playTone(290, 0.18, 'triangle', 0.08, 0.09, 520);
    this.playTone(520, 0.16, 'sine', 0.07, 0.22, 660);
  }

  playTrunkSwing(): void {
    this.playTone(300, 0.09, 'triangle', 0.085, 0, 140);
    this.playTone(190, 0.08, 'sine', 0.06, 0.04, 110);
  }

  playWonderStart(): void {
    const arp = [523.25, 659.25, 783.99, 987.77, 1318.51, 1567.98];
    arp.forEach((f, idx) => {
      this.playTone(f, 0.18, 'sine', 0.075, idx * 0.045);
    });
  }

  playWonderSeed(): void {
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    chord.forEach((f, idx) => {
      this.playTone(f, 0.28, 'triangle', 0.08, idx * 0.06);
    });
  }

  playPurpleCoin(): void {
    this.playTone(880, 0.08, 'sine', 0.08, 0);
    this.playTone(1174.66, 0.09, 'sine', 0.08, 0.06);
    this.playTone(1567.98, 0.18, 'triangle', 0.085, 0.12);
  }

  playTalkingFlower(): void {
    this.playTone(680, 0.05, 'sine', 0.045, 0, 820);
    this.playTone(860, 0.06, 'sine', 0.04, 0.06, 740);
  }

  playCoin(): void {
    this.playTone(987.77, 0.06, 'sine', 0.07, 0);
    this.playTone(1318.51, 0.16, 'triangle', 0.07, 0.055);
  }

  playStomp(): void {
    this.playTone(320, 0.09, 'triangle', 0.085, 0, 130);
  }

  playKick(): void {
    this.playTone(440, 0.09, 'triangle', 0.08, 0, 210);
  }

  playPowerupAppear(): void {
    [440, 554.37, 659.25, 880].forEach((f, idx) => {
      this.playTone(f, 0.08, 'sine', 0.06, idx * 0.045);
    });
  }

  playPowerup(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this.playTone(f, 0.12, 'triangle', 0.075, idx * 0.055);
    });
  }

  playOneUp(): void {
    [329.63, 392.0, 659.25, 523.25, 587.33, 783.99].forEach((f, idx) => {
      this.playTone(f, 0.1, 'sine', 0.07, idx * 0.065);
    });
  }

  playBreakBrick(): void {
    this.playTone(210, 0.11, 'triangle', 0.085, 0, 75);
  }

  playBump(): void {
    this.playTone(170, 0.07, 'sine', 0.06, 0, 95);
  }

  playFireball(): void {
    this.playTone(760, 0.08, 'triangle', 0.065, 0, 280);
  }

  playShrink(): void {
    this.playTone(540, 0.12, 'triangle', 0.075, 0, 210);
    this.playTone(360, 0.14, 'sine', 0.07, 0.1, 150);
  }

  playDie(): void {
    [523.25, 493.88, 466.16, 440.0, 349.23, 293.66].forEach((f, idx) => {
      this.playTone(f, 0.16, 'triangle', 0.08, idx * 0.12);
    });
  }

  playFlagpole(): void {
    [392, 493.88, 587.33, 783.99, 987.77].forEach((f, idx) => {
      this.playTone(f, 0.13, 'triangle', 0.075, idx * 0.07);
    });
  }

  playStageClear(): void {
    [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.51].forEach((f, idx) => {
      this.playTone(f, 0.2, 'triangle', 0.08, idx * 0.085);
    });
  }

  playGameOver(): void {
    [392.0, 349.23, 329.63, 261.63].forEach((f, idx) => {
      this.playTone(f, 0.26, 'sine', 0.08, idx * 0.22);
    });
  }

  /** 红蓝节拍切换前三声倒数提示嘀嗒音 */
  playBeatTick(countdownIndex: number): void {
    const freqs = [660, 784, 988];
    const f = freqs[Math.max(0, Math.min(2, countdownIndex))] ?? 660;
    this.playTone(f, 0.045, 'triangle', 0.055, 0);
  }

  /** 红蓝节拍砖切换瞬间的清脆电子咔嗒音 */
  playBeatSwitch(): void {
    this.playTone(523.25, 0.06, 'sine', 0.06, 0, 740);
  }

  /** 音符弹簧跳板弹性钢琴和弦 */
  playBounceNote(high: boolean): void {
    const base = high ? 587.33 : 440;
    this.playTone(base, 0.11, 'triangle', 0.085, 0, high ? 1174.66 : 783.99);
    this.playTone(base * 1.5, 0.14, 'sine', 0.06, 0.03);
  }

  /** 冲刺加速带能量呼啸声 */
  playDashBoost(): void {
    this.playTone(392, 0.12, 'sawtooth', 0.04, 0, 880);
  }

  /** 中途存盘旗欢呼升调和弦 */
  playCheckpoint(): void {
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, idx) => {
      this.playTone(f, 0.16, 'triangle', 0.075, idx * 0.05);
    });
  }
}
