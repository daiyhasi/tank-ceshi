import { LevelTheme } from './types';

/**
 * 经典 FC 8-bit Web Audio 芯片音乐音序器与全套音效合成器
 * 零外部音频文件依赖，在 Node 测试环境自动安全降级为空操作
 */

/** 音符频率表 (Hz) */
const NOTE: Record<string, number> = {
  R: 0,
  G2: 98.0,
  A2: 110.0,
  B2: 123.47,
  C3: 130.81,
  CS3: 138.59,
  D3: 146.83,
  DS3: 155.56,
  E3: 164.81,
  F3: 174.61,
  FS3: 185.0,
  G3: 196.0,
  GS3: 207.65,
  A3: 220.0,
  AS3: 233.08,
  B3: 246.94,
  C4: 261.63,
  CS4: 277.18,
  D4: 293.66,
  DS4: 311.13,
  E4: 329.63,
  F4: 349.23,
  FS4: 369.99,
  G4: 392.0,
  GS4: 415.3,
  A4: 440.0,
  AS4: 466.16,
  B4: 493.88,
  C5: 523.25,
  CS5: 554.37,
  D5: 587.33,
  DS5: 622.25,
  E5: 659.25,
  F5: 698.46,
  FS5: 739.99,
  G5: 783.99,
  GS5: 830.61,
  A5: 880.0,
  AS5: 932.33,
  B5: 987.77,
  C6: 1046.5,
};

interface MusicStep {
  lead: string;
  bass: string;
  beats: number; // 以十六分音符为单位
}

/** 1-1 地上经典明快主旋律片段（方波主旋律 + 三角波跳跃贝斯） */
const OVERWORLD_PATTERN: MusicStep[] = [
  // 引子：E5 E5 - E5 - C5 E5 | G5 - - - G4 - - -
  { lead: 'E5', bass: 'D3', beats: 1 },
  { lead: 'E5', bass: 'D3', beats: 1 },
  { lead: 'R', bass: 'R', beats: 1 },
  { lead: 'E5', bass: 'D3', beats: 1 },
  { lead: 'R', bass: 'R', beats: 1 },
  { lead: 'C5', bass: 'D3', beats: 1 },
  { lead: 'E5', bass: 'D3', beats: 2 },
  { lead: 'G5', bass: 'G3', beats: 4 },
  { lead: 'G4', bass: 'G2', beats: 4 },

  // A段：C5 - - G4 - - E4 - | - A4 - B4 - AS4 A4 -
  { lead: 'C5', bass: 'G3', beats: 3 },
  { lead: 'G4', bass: 'E3', beats: 3 },
  { lead: 'E4', bass: 'C3', beats: 2 },
  { lead: 'R', bass: 'R', beats: 1 },
  { lead: 'A4', bass: 'F3', beats: 2 },
  { lead: 'B4', bass: 'G3', beats: 2 },
  { lead: 'AS4', bass: 'FS3', beats: 1 },
  { lead: 'A4', bass: 'F3', beats: 2 },

  // G4 E5 G5 A5 - F5 G5 - E5 - C5 D5 B4 -
  { lead: 'G4', bass: 'E3', beats: 1.5 },
  { lead: 'E5', bass: 'C4', beats: 1.5 },
  { lead: 'G5', bass: 'E4', beats: 1.5 },
  { lead: 'A5', bass: 'F3', beats: 2 },
  { lead: 'F5', bass: 'D3', beats: 1 },
  { lead: 'G5', bass: 'E3', beats: 2 },
  { lead: 'E5', bass: 'C3', beats: 2 },
  { lead: 'C5', bass: 'A3', beats: 1 },
  { lead: 'D5', bass: 'B3', beats: 1 },
  { lead: 'B4', bass: 'G3', beats: 2.5 },

  // 重复变奏段
  { lead: 'C5', bass: 'G3', beats: 3 },
  { lead: 'G4', bass: 'E3', beats: 3 },
  { lead: 'E4', bass: 'C3', beats: 2 },
  { lead: 'R', bass: 'R', beats: 1 },
  { lead: 'A4', bass: 'F3', beats: 2 },
  { lead: 'B4', bass: 'G3', beats: 2 },
  { lead: 'AS4', bass: 'FS3', beats: 1 },
  { lead: 'A4', bass: 'F3', beats: 2 },

  { lead: 'G4', bass: 'E3', beats: 1.5 },
  { lead: 'E5', bass: 'C4', beats: 1.5 },
  { lead: 'G5', bass: 'E4', beats: 1.5 },
  { lead: 'A5', bass: 'F3', beats: 2 },
  { lead: 'F5', bass: 'D3', beats: 1 },
  { lead: 'G5', bass: 'E3', beats: 2 },
  { lead: 'E5', bass: 'C3', beats: 2 },
  { lead: 'C5', bass: 'A3', beats: 1 },
  { lead: 'D5', bass: 'B3', beats: 1 },
  { lead: 'B4', bass: 'G3', beats: 2.5 },

  // B段旋律推进
  { lead: 'R', bass: 'C3', beats: 2 },
  { lead: 'G5', bass: 'E3', beats: 1 },
  { lead: 'FS5', bass: 'FS3', beats: 1 },
  { lead: 'F5', bass: 'G3', beats: 1 },
  { lead: 'DS5', bass: 'C4', beats: 2 },
  { lead: 'E5', bass: 'A3', beats: 2 },
  { lead: 'GS4', bass: 'F3', beats: 1 },
  { lead: 'A4', bass: 'G3', beats: 1 },
  { lead: 'C5', bass: 'C3', beats: 2 },
  { lead: 'A4', bass: 'F3', beats: 1 },
  { lead: 'C5', bass: 'G3', beats: 1 },
  { lead: 'D5', bass: 'C4', beats: 2 },

  { lead: 'R', bass: 'C3', beats: 2 },
  { lead: 'G5', bass: 'E3', beats: 1 },
  { lead: 'FS5', bass: 'FS3', beats: 1 },
  { lead: 'F5', bass: 'G3', beats: 1 },
  { lead: 'DS5', bass: 'C4', beats: 2 },
  { lead: 'E5', bass: 'G3', beats: 2 },
  { lead: 'C6', bass: 'C4', beats: 2 },
  { lead: 'C6', bass: 'C4', beats: 1 },
  { lead: 'C6', bass: 'C4', beats: 3 },
];

/** 1-2 地下洞穴经典低音神秘 riff */
const UNDERGROUND_PATTERN: MusicStep[] = [
  { lead: 'C4', bass: 'C3', beats: 1 },
  { lead: 'C5', bass: 'C3', beats: 1 },
  { lead: 'A3', bass: 'A2', beats: 1 },
  { lead: 'A4', bass: 'A2', beats: 1 },
  { lead: 'AS3', bass: 'AS3', beats: 1 },
  { lead: 'AS4', bass: 'AS3', beats: 1 },
  { lead: 'R', bass: 'R', beats: 6 },

  { lead: 'C4', bass: 'C3', beats: 1 },
  { lead: 'C5', bass: 'C3', beats: 1 },
  { lead: 'A3', bass: 'A2', beats: 1 },
  { lead: 'A4', bass: 'A2', beats: 1 },
  { lead: 'AS3', bass: 'AS3', beats: 1 },
  { lead: 'AS4', bass: 'AS3', beats: 1 },
  { lead: 'R', bass: 'R', beats: 6 },

  { lead: 'F3', bass: 'F3', beats: 1 },
  { lead: 'F4', bass: 'F3', beats: 1 },
  { lead: 'D3', bass: 'D3', beats: 1 },
  { lead: 'D4', bass: 'D3', beats: 1 },
  { lead: 'DS3', bass: 'DS3', beats: 1 },
  { lead: 'DS4', bass: 'DS3', beats: 1 },
  { lead: 'R', bass: 'R', beats: 6 },

  { lead: 'F3', bass: 'F3', beats: 1 },
  { lead: 'F4', bass: 'F3', beats: 1 },
  { lead: 'D3', bass: 'D3', beats: 1 },
  { lead: 'D4', bass: 'D3', beats: 1 },
  { lead: 'DS3', bass: 'DS3', beats: 1 },
  { lead: 'DS4', bass: 'DS3', beats: 1 },
  { lead: 'R', bass: 'R', beats: 4 },
  { lead: 'DS4', bass: 'R', beats: 1 },
  { lead: 'D4', bass: 'R', beats: 1 },
  { lead: 'CS4', bass: 'R', beats: 1 },
  { lead: 'C4', bass: 'R', beats: 2 },
  { lead: 'DS4', bass: 'R', beats: 2 },
  { lead: 'D4', bass: 'R', beats: 2 },
  { lead: 'GS3', bass: 'R', beats: 2 },
  { lead: 'G3', bass: 'R', beats: 2 },
  { lead: 'CS4', bass: 'R', beats: 2 },
  { lead: 'C4', bass: 'R', beats: 1 },
  { lead: 'FS4', bass: 'R', beats: 1 },
  { lead: 'F4', bass: 'R', beats: 1 },
  { lead: 'E4', bass: 'R', beats: 1 },
  { lead: 'AS4', bass: 'R', beats: 1 },
  { lead: 'A4', bass: 'R', beats: 1 },
  { lead: 'GS4', bass: 'R', beats: 2 },
  { lead: 'DS4', bass: 'R', beats: 2 },
  { lead: 'B3', bass: 'R', beats: 2 },
  { lead: 'AS3', bass: 'R', beats: 2 },
  { lead: 'A3', bass: 'R', beats: 2 },
  { lead: 'GS3', bass: 'R', beats: 4 },
];

/** 1-4 城堡关经典紧迫半音阶循环旋律 */
const CASTLE_PATTERN: MusicStep[] = [
  { lead: 'D4', bass: 'G2', beats: 1 },
  { lead: 'G4', bass: 'D3', beats: 1 },
  { lead: 'CS4', bass: 'G2', beats: 1 },
  { lead: 'G4', bass: 'D3', beats: 1 },
  { lead: 'C4', bass: 'G2', beats: 1 },
  { lead: 'G4', bass: 'D3', beats: 1 },
  { lead: 'B3', bass: 'G2', beats: 1 },
  { lead: 'G4', bass: 'D3', beats: 1 },

  { lead: 'DS4', bass: 'GS3', beats: 1 },
  { lead: 'GS4', bass: 'DS4', beats: 1 },
  { lead: 'D4', bass: 'GS3', beats: 1 },
  { lead: 'GS4', bass: 'DS4', beats: 1 },
  { lead: 'CS4', bass: 'GS3', beats: 1 },
  { lead: 'GS4', bass: 'DS4', beats: 1 },
  { lead: 'C4', bass: 'GS3', beats: 1 },
  { lead: 'GS4', bass: 'DS4', beats: 1 },

  { lead: 'E4', bass: 'A2', beats: 1 },
  { lead: 'A4', bass: 'E3', beats: 1 },
  { lead: 'DS4', bass: 'A2', beats: 1 },
  { lead: 'A4', bass: 'E3', beats: 1 },
  { lead: 'D4', bass: 'A2', beats: 1 },
  { lead: 'A4', bass: 'E3', beats: 1 },
  { lead: 'CS4', bass: 'A2', beats: 1 },
  { lead: 'A4', bass: 'E3', beats: 1 },
];

export class MarioAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = true;

  private musicStepIdx = 0;
  private musicTimer = 0;
  private currentTheme: LevelTheme = 'overworld';

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? 0.42 : 0, this.ctx.currentTime, 0.015);
    }
    if (enabled) {
      this.unlock();
    }
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.enabled ? 0.42 : 0;
        this.masterGain.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.28;
        this.musicGain.connect(this.masterGain);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.65;
        this.sfxGain.connect(this.masterGain);

        const len = Math.floor(this.ctx.sampleRate * 0.25);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuffer = buf;
      } catch {
        this.ctx = null;
        return;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
  }

  resetMusic(theme: LevelTheme): void {
    this.currentTheme = theme;
    this.musicStepIdx = 0;
    this.musicTimer = 0;
  }

  /** 由游戏主循环每帧推进音乐步进 */
  stepMusic(dt: number, theme: LevelTheme, active: boolean, hurry: boolean): void {
    if (!active || !this.enabled || !this.ctx || !this.musicGain || this.ctx.state !== 'running') {
      return;
    }
    if (theme !== this.currentTheme) {
      this.resetMusic(theme);
    }

    const pattern =
      theme === 'castle'
        ? CASTLE_PATTERN
        : theme === 'underground'
          ? UNDERGROUND_PATTERN
          : OVERWORLD_PATTERN;
    const baseBeatSec =
      (theme === 'castle' ? 0.115 : theme === 'underground' ? 0.145 : 0.132) /
      (hurry ? 1.25 : 1);

    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;

    const step = pattern[this.musicStepIdx];
    this.musicStepIdx = (this.musicStepIdx + 1) % pattern.length;
    const dur = step.beats * baseBeatSec;
    this.musicTimer = dur;

    const leadFreq = NOTE[step.lead] ?? 0;
    const bassFreq = NOTE[step.bass] ?? 0;
    const t = this.ctx.currentTime;

    if (leadFreq > 0) {
      this.playTone(leadFreq, 'square', t, dur * 0.85, 0.22, this.musicGain);
    }
    if (bassFreq > 0) {
      this.playTone(bassFreq, 'triangle', t, dur * 0.9, 0.34, this.musicGain);
    }
  }

  playJump(isBig: boolean): void {
    if (!this.canPlay()) return;
    const t = this.ctx!.currentTime;
    const osc = this.ctx!.createOscillator();
    const g = this.ctx!.createGain();
    osc.type = 'square';
    const startFreq = isBig ? 170 : 250;
    const endFreq = isBig ? 460 : 620;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + 0.14);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.sfxGain!);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  playCoin(): void {
    if (!this.canPlay()) return;
    const t = this.ctx!.currentTime;
    this.playTone(987.77, 'square', t, 0.075, 0.24, this.sfxGain!);
    this.playTone(1318.51, 'square', t + 0.075, 0.24, 0.24, this.sfxGain!);
  }

  playBump(): void {
    if (!this.canPlay()) return;
    const t = this.ctx!.currentTime;
    const osc = this.ctx!.createOscillator();
    const g = this.ctx!.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.09);
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(g);
    g.connect(this.sfxGain!);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  playBreakBrick(): void {
    if (!this.canPlay() || !this.noiseBuffer) return;
    const t = this.ctx!.currentTime;
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx!.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, t);
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain!);
    src.start(t);
    src.stop(t + 0.17);
  }

  playPowerupAppear(): void {
    if (!this.canPlay()) return;
    const t = this.ctx!.currentTime;
    const freqs = [261.63, 329.63, 392.0, 523.25];
    freqs.forEach((f, i) => {
      this.playTone(f, 'square', t + i * 0.05, 0.06, 0.18, this.sfxGain!);
    });
  }

  playPowerup(): void {
    if (!this.canPlay()) return;
    const t = this.ctx!.currentTime;
    const freqs = [392, 523.25, 659.25, 783.99, 659.25, 783.99, 1046.5];
    freqs.forEach((f, i) => {
      this.playTone(f, 'square', t + i * 0.055, 0.07, 0.22, this.sfxGain!);
    });
  }

  playOneUp(): void {
    if (!this.canPlay()) return;
    const t = this.ctx!.currentTime;
    const freqs = [329.63, 392.0, 659.25, 523.25, 587.33, 783.99];
    freqs.forEach((f, i) => {
      this.playTone(f, 'square', t + i * 0.075, 0.09, 0.24, this.sfxGain!);
    });
  }

  playStomp(): void {
    if (!this.canPlay()) return;
    const t = this.ctx!.currentTime;
    const osc = this.ctx!.createOscillator();
    const g = this.ctx!.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.11);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(g);
    g.connect(this.sfxGain!);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  playKick(): void {
    if (!this.canPlay()) return;
    const t = this.ctx!.currentTime;
    const osc = this.ctx!.createOscillator();
    const g = this.ctx!.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(480, t);
    osc.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g);
    g.connect(this.sfxGain!);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  playFireball(): void {
    if (!this.canPlay()) return;
    const t = this.ctx!.currentTime;
    const osc = this.ctx!.createOscillator();
    const g = this.ctx!.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(720, t);
    osc.frequency.exponentialRampToValueAtTime(220, t + 0.08);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g);
    g.connect(this.sfxGain!);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  playShrink(): void {
    if (!this.canPlay()) return;
    const t = this.ctx!.currentTime;
    const freqs = [523.25, 392.0, 329.63, 261.63];
    freqs.forEach((f, i) => {
      this.playTone(f, 'sawtooth', t + i * 0.06, 0.08, 0.22, this.sfxGain!);
    });
  }

  playFlagpole(): void {
    if (!this.canPlay()) return;
    const t = this.ctx!.currentTime;
    const osc = this.ctx!.createOscillator();
    const g = this.ctx!.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(784, t);
    osc.frequency.linearRampToValueAtTime(329, t + 0.6);
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    osc.connect(g);
    g.connect(this.sfxGain!);
    osc.start(t);
    osc.stop(t + 0.68);
  }

  playStageClear(): void {
    if (!this.canPlay()) return;
    const t = this.ctx!.currentTime;
    const notes = [
      { f: 392, d: 0.1 },
      { f: 523.25, d: 0.1 },
      { f: 659.25, d: 0.1 },
      { f: 783.99, d: 0.18 },
      { f: 659.25, d: 0.12 },
      { f: 783.99, d: 0.45 },
    ];
    let offset = 0;
    for (const n of notes) {
      this.playTone(n.f, 'square', t + offset, n.d * 0.9, 0.24, this.sfxGain!);
      offset += n.d;
    }
  }

  playDie(): void {
    if (!this.canPlay()) return;
    const t = this.ctx!.currentTime;
    const notes = [
      { f: 493.88, d: 0.1 },
      { f: 523.25, d: 0.1 },
      { f: 587.33, d: 0.14 },
      { f: 659.25, d: 0.14 },
      { f: 523.25, d: 0.14 },
      { f: 392.0, d: 0.28 },
    ];
    let offset = 0;
    for (const n of notes) {
      this.playTone(n.f, 'square', t + offset, n.d * 0.9, 0.24, this.sfxGain!);
      offset += n.d;
    }
  }

  playGameOver(): void {
    if (!this.canPlay()) return;
    const t = this.ctx!.currentTime;
    const notes = [
      { f: 523.25, d: 0.18 },
      { f: 392.0, d: 0.18 },
      { f: 329.63, d: 0.24 },
      { f: 440.0, d: 0.16 },
      { f: 493.88, d: 0.16 },
      { f: 440.0, d: 0.16 },
      { f: 392.0, d: 0.45 },
    ];
    let offset = 0;
    for (const n of notes) {
      this.playTone(n.f, 'triangle', t + offset, n.d * 0.9, 0.35, this.sfxGain!);
      offset += n.d;
    }
  }

  playPause(): void {
    if (!this.canPlay()) return;
    const t = this.ctx!.currentTime;
    this.playTone(659.25, 'square', t, 0.06, 0.2, this.sfxGain!);
    this.playTone(523.25, 'square', t + 0.06, 0.06, 0.2, this.sfxGain!);
    this.playTone(659.25, 'square', t + 0.12, 0.08, 0.2, this.sfxGain!);
  }

  private canPlay(): boolean {
    if (!this.enabled) return false;
    this.unlock();
    return Boolean(this.ctx && this.sfxGain && this.ctx.state === 'running');
  }

  private playTone(
    freq: number,
    type: OscillatorType,
    startTime: number,
    duration: number,
    peakGain: number,
    dest: AudioNode
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    g.gain.setValueAtTime(peakGain, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(g);
    g.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }
}
