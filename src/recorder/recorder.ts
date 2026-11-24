import { SoundEngine } from '../audio/soundEngine';
import { ArenaSnapshot, RoundPhase } from '../engine/types';
import { DebugRenderFlags } from '../renderer/canvasRenderer';
import { KillLogEntry, RecordPreset, VideoCompositor } from './compositor';

export type RecordStopMode = 'manual' | 'current_round' | 'full_series';

export interface MimePickResult {
  mimeType: string;
  extension: 'mp4' | 'webm';
  formatLabel: string;
}

export interface RecordOptions {
  preset: RecordPreset;
  stopMode: RecordStopMode;
  withAudio: boolean;
}

export interface RecordedClip {
  blob: Blob;
  url: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  formatLabel: string;
  filename: string;
  durationSec: number;
  sizeBytes: number;
  width: number;
  height: number;
  preset: RecordPreset;
  startRound: number;
  endRound: number;
}

const MIME_CANDIDATES: Array<{
  mimeType: string;
  extension: 'mp4' | 'webm';
  formatLabel: string;
}> = [
  {
    mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    extension: 'mp4',
    formatLabel: 'MP4 (H.264)',
  },
  {
    mimeType: 'video/mp4;codecs=avc1.42E01E',
    extension: 'mp4',
    formatLabel: 'MP4 (H.264)',
  },
  {
    mimeType: 'video/mp4',
    extension: 'mp4',
    formatLabel: 'MP4',
  },
  {
    mimeType: 'video/webm;codecs=vp9,opus',
    extension: 'webm',
    formatLabel: 'WebM (VP9)',
  },
  {
    mimeType: 'video/webm;codecs=vp8,opus',
    extension: 'webm',
    formatLabel: 'WebM (VP8)',
  },
  {
    mimeType: 'video/webm',
    extension: 'webm',
    formatLabel: 'WebM',
  },
];

/**
 * 选择当前浏览器支持的最佳封装格式（优先 MP4 便于微信/抖音等直接分享，不支持则降级 WebM）
 */
export function pickSupportedMimeType(
  isTypeSupportedFn?: (mime: string) => boolean
): MimePickResult {
  const checker =
    isTypeSupportedFn ??
    ((mime: string) =>
      typeof MediaRecorder !== 'undefined' &&
      typeof MediaRecorder.isTypeSupported === 'function' &&
      MediaRecorder.isTypeSupported(mime));

  for (const item of MIME_CANDIDATES) {
    try {
      if (checker(item.mimeType)) {
        return { ...item };
      }
    } catch {
      // 忽略异常继续检测下一个候选
    }
  }

  return {
    mimeType: '',
    extension: 'webm',
    formatLabel: 'WebM',
  };
}

/** 格式化录制时长为 MM:SS */
export function formatRecordDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** 构造带画幅、局数范围与时间戳的清晰导出文件名 */
export function buildExportFilename(
  preset: RecordPreset,
  startRound: number,
  endRound: number,
  ext: 'mp4' | 'webm',
  date: Date = new Date()
): string {
  const aspectTag = preset === 'landscape' ? '16x9' : '9x16';
  const roundTag =
    startRound === endRound ? `R${startRound}` : `R${startRound}-R${endRound}`;
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  return `tank-arena-${aspectTag}-${roundTag}-${yyyy}${mm}${dd}-${hh}${mi}.${ext}`;
}

export interface AutoStopEvalResult {
  nextTailStartMs: number | null;
  shouldStop: boolean;
}

/**
 * 纯状态判定：评估“录完本局自动停”与“录完整轮赛程自动停”的尾帧保留与停录时机
 */
export function evaluateAutoStop(
  stopMode: RecordStopMode,
  phase: RoundPhase,
  startRound: number,
  currentRound: number,
  nowMs: number,
  tailStartMs: number | null
): AutoStopEvalResult {
  if (stopMode === 'manual') {
    return { nextTailStartMs: null, shouldStop: false };
  }

  if (stopMode === 'current_round') {
    const reachedRoundEnd =
      phase === 'ROUND_OVER' || phase === 'SERIES_OVER' || currentRound > startRound;
    if (!reachedRoundEnd) {
      return { nextTailStartMs: null, shouldStop: false };
    }
    const startMs = tailStartMs ?? nowMs;
    const holdMs = phase === 'ROUND_OVER' ? 1400 : 200;
    return {
      nextTailStartMs: startMs,
      shouldStop: nowMs - startMs >= holdMs,
    };
  }

  // full_series
  if (phase !== 'SERIES_OVER') {
    return { nextTailStartMs: null, shouldStop: false };
  }
  const startMs = tailStartMs ?? nowMs;
  return {
    nextTailStartMs: startMs,
    shouldStop: nowMs - startMs >= 2200,
  };
}

/**
 * 浏览器端高清合成录屏管理器
 */
export class ArenaRecorder {
  private compositor: VideoCompositor;
  private sound: SoundEngine;

  private recording = false;
  private stopping = false;
  private mediaRecorder: MediaRecorder | null = null;
  private captureStream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private activeOptions: RecordOptions = {
    preset: 'landscape',
    stopMode: 'manual',
    withAudio: true,
  };
  private pickedMime: MimePickResult = {
    mimeType: '',
    extension: 'webm',
    formatLabel: 'WebM',
  };

  private startedAtMs = 0;
  private startRound = 1;
  private latestRound = 1;
  private tailStartMs: number | null = null;
  private lastObjectUrl: string | null = null;
  private onAutoStopped?: (clip: RecordedClip) => void;

  constructor(compositor: VideoCompositor, sound: SoundEngine) {
    this.compositor = compositor;
    this.sound = sound;
  }

  isRecording(): boolean {
    return this.recording;
  }

  getElapsedSeconds(): number {
    if (!this.recording) return 0;
    return Math.max(0, (performance.now() - this.startedAtMs) / 1000);
  }

  getOptions(): RecordOptions {
    return { ...this.activeOptions };
  }

  setOnAutoStopped(cb: (clip: RecordedClip) => void): void {
    this.onAutoStopped = cb;
  }

  /** 开始录制，首帧立即绘制防止黑屏或空流 */
  start(
    options: RecordOptions,
    initialSnapshot: ArenaSnapshot,
    flags: DebugRenderFlags,
    killHistory: readonly KillLogEntry[]
  ): void {
    if (this.recording || this.stopping) return;
    if (typeof MediaRecorder === 'undefined') {
      throw new Error('当前浏览器不支持 MediaRecorder 录屏 API，建议使用最新版 Chrome / Edge / Safari。');
    }

    this.activeOptions = { ...options };
    this.compositor.setPreset(options.preset);
    this.compositor.renderFrame(initialSnapshot, flags, killHistory);

    const canvas = this.compositor.getCanvas();
    if (typeof canvas.captureStream !== 'function') {
      throw new Error('当前浏览器不支持 Canvas.captureStream()，无法录制。');
    }

    const videoStream = canvas.captureStream(60);
    const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

    if (options.withAudio) {
      const audioStream = this.sound.getAudioStream();
      if (audioStream) {
        for (const t of audioStream.getAudioTracks()) {
          tracks.push(t);
        }
      }
    }

    const combinedStream = new MediaStream(tracks);
    this.pickedMime = pickSupportedMimeType();

    let recorder: MediaRecorder;
    try {
      recorder = this.pickedMime.mimeType
        ? new MediaRecorder(combinedStream, {
            mimeType: this.pickedMime.mimeType,
            videoBitsPerSecond: 6_000_000,
          })
        : new MediaRecorder(combinedStream, { videoBitsPerSecond: 6_000_000 });
    } catch {
      // 若浏览器拒绝带特定编解码参数的音视频组合，则回退默认构造或纯视频流
      try {
        recorder = new MediaRecorder(combinedStream);
        this.pickedMime = {
          mimeType: recorder.mimeType || 'video/webm',
          extension: (recorder.mimeType || '').includes('mp4') ? 'mp4' : 'webm',
          formatLabel: (recorder.mimeType || '').includes('mp4') ? 'MP4' : 'WebM',
        };
      } catch {
        const videoOnlyStream = new MediaStream(videoStream.getVideoTracks());
        recorder = new MediaRecorder(videoOnlyStream);
        this.pickedMime = {
          mimeType: recorder.mimeType || 'video/webm',
          extension: (recorder.mimeType || '').includes('mp4') ? 'mp4' : 'webm',
          formatLabel: (recorder.mimeType || '').includes('mp4') ? 'MP4' : 'WebM',
        };
      }
    }

    this.chunks = [];
    this.mediaRecorder = recorder;
    this.captureStream = combinedStream;
    this.startedAtMs = performance.now();
    this.startRound = initialSnapshot.round;
    this.latestRound = initialSnapshot.round;
    this.tailStartMs = null;
    this.recording = true;

    recorder.ondataavailable = (ev: BlobEvent) => {
      if (ev.data && ev.data.size > 0) {
        this.chunks.push(ev.data);
      }
    };

    recorder.start(200);
  }

  /** 在主循环每帧调用：渲染合成帧并检测是否满足自动停录条件 */
  pushFrame(
    snapshot: ArenaSnapshot,
    flags: DebugRenderFlags,
    killHistory: readonly KillLogEntry[]
  ): void {
    if (!this.recording || this.stopping) return;
    this.latestRound = Math.max(this.latestRound, snapshot.round);
    this.compositor.renderFrame(snapshot, flags, killHistory);

    const evalRes = evaluateAutoStop(
      this.activeOptions.stopMode,
      snapshot.phase,
      this.startRound,
      snapshot.round,
      performance.now(),
      this.tailStartMs
    );
    this.tailStartMs = evalRes.nextTailStartMs;

    if (evalRes.shouldStop) {
      void this.stop().then((clip) => {
        if (clip && this.onAutoStopped) {
          this.onAutoStopped(clip);
        }
      });
    }
  }

  /** 停止录制并导出完整视频 Blob 与元数据 */
  stop(): Promise<RecordedClip | null> {
    if (!this.recording || !this.mediaRecorder || this.stopping) {
      return Promise.resolve(null);
    }

    this.stopping = true;
    const recorder = this.mediaRecorder;
    const durationSec = Math.max(0.1, (performance.now() - this.startedAtMs) / 1000);
    const canvas = this.compositor.getCanvas();

    return new Promise<RecordedClip | null>((resolve) => {
      recorder.onstop = () => {
        this.recording = false;
        this.stopping = false;
        this.mediaRecorder = null;

        if (this.captureStream) {
          for (const track of this.captureStream.getVideoTracks()) {
            track.stop();
          }
          this.captureStream = null;
        }

        const actualMime =
          recorder.mimeType || this.pickedMime.mimeType || 'video/webm';
        const isMp4 = actualMime.toLowerCase().includes('mp4');
        const extension: 'mp4' | 'webm' = isMp4 ? 'mp4' : 'webm';
        const formatLabel = isMp4
          ? this.pickedMime.formatLabel.includes('MP4')
            ? this.pickedMime.formatLabel
            : 'MP4'
          : this.pickedMime.formatLabel.includes('WebM')
            ? this.pickedMime.formatLabel
            : 'WebM';

        const blob = new Blob(this.chunks, { type: actualMime });
        this.chunks = [];

        this.revokeLastUrl();
        const url = URL.createObjectURL(blob);
        this.lastObjectUrl = url;

        const filename = buildExportFilename(
          this.activeOptions.preset,
          this.startRound,
          this.latestRound,
          extension
        );

        resolve({
          blob,
          url,
          mimeType: actualMime,
          extension,
          formatLabel,
          filename,
          durationSec,
          sizeBytes: blob.size,
          width: canvas.width,
          height: canvas.height,
          preset: this.activeOptions.preset,
          startRound: this.startRound,
          endRound: this.latestRound,
        });
      };

      try {
        if (recorder.state === 'recording') {
          recorder.requestData();
        }
        recorder.stop();
      } catch {
        this.recording = false;
        this.stopping = false;
        resolve(null);
      }
    });
  }

  revokeLastUrl(): void {
    if (this.lastObjectUrl) {
      URL.revokeObjectURL(this.lastObjectUrl);
      this.lastObjectUrl = null;
    }
  }
}
