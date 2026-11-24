import { RecordPreset } from '../recorder/compositor';
import {
  formatRecordDuration,
  RecordedClip,
  RecordOptions,
  RecordStopMode,
} from '../recorder/recorder';

export interface RecordOptionsCallbacks {
  onStartRecord: (options: RecordOptions) => void;
  onSnapshotPng: (preset: RecordPreset) => void;
}

export interface RecordPreviewCallbacks {
  onRecordAgain: () => void;
  onClose?: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * 录屏选项、高清封面截图与录屏完成预览分享弹窗
 */
export class RecordModal {
  private backdrop: HTMLElement;
  private panel: HTMLElement;
  private opened = false;
  private lastOptions: RecordOptions = {
    preset: 'landscape',
    stopMode: 'manual',
    withAudio: true,
  };

  constructor(backdrop: HTMLElement, panel: HTMLElement) {
    this.backdrop = backdrop;
    this.panel = panel;
  }

  isOpen(): boolean {
    return this.opened;
  }

  getLastOptions(): RecordOptions {
    return { ...this.lastOptions };
  }

  close(): void {
    this.opened = false;
    this.backdrop.classList.add('hidden');
    this.panel.innerHTML = '';
  }

  openOptions(
    initial: Partial<RecordOptions>,
    callbacks: RecordOptionsCallbacks,
    errorMsg?: string
  ): void {
    this.lastOptions = { ...this.lastOptions, ...initial };
    this.opened = true;
    this.backdrop.classList.remove('hidden');

    const { preset, stopMode, withAudio } = this.lastOptions;

    this.panel.innerHTML = `
      <div class="modal-head">
        <div>
          <h2>播出版录屏与分享导出</h2>
          <p class="modal-sub">将自动合成无按钮的纯净播出版画面（含局数倒计时、高清迷宫战场、实时战报与累计总分榜）</p>
        </div>
        <button type="button" class="btn btn-icon" id="rec-opt-close" title="关闭 (Esc)">✕</button>
      </div>

      <div class="record-section">
        <div class="record-section-title">1. 选择导出画幅</div>
        <div class="preset-grid">
          <label class="preset-card ${preset === 'landscape' ? 'active' : ''}">
            <input type="radio" name="rec-preset" value="landscape" ${preset === 'landscape' ? 'checked' : ''} />
            <div class="preset-title">横屏 16:9 · 1280×720</div>
            <div class="preset-desc">适合 B站 / X / YouTube / 微信横屏播放，右侧带实时战报栏</div>
          </label>
          <label class="preset-card ${preset === 'portrait' ? 'active' : ''}">
            <input type="radio" name="rec-preset" value="portrait" ${preset === 'portrait' ? 'checked' : ''} />
            <div class="preset-title">竖屏 9:16 · 720×1280</div>
            <div class="preset-desc">适合抖音 / 小红书 / 视频号，上下布局满屏看战绩榜单</div>
          </label>
        </div>
      </div>

      <div class="record-section">
        <div class="record-section-title">2. 自动停录时机</div>
        <div class="stop-mode-row">
          <label class="mode-chip">
            <input type="radio" name="rec-stop-mode" value="manual" ${stopMode === 'manual' ? 'checked' : ''} />
            <span>手动随时停止</span>
          </label>
          <label class="mode-chip">
            <input type="radio" name="rec-stop-mode" value="current_round" ${stopMode === 'current_round' ? 'checked' : ''} />
            <span>录完本局结算后自动停</span>
          </label>
          <label class="mode-chip">
            <input type="radio" name="rec-stop-mode" value="full_series" ${stopMode === 'full_series' ? 'checked' : ''} />
            <span>录完本轮全部局数后自动停</span>
          </label>
        </div>
      </div>

      <div class="record-section">
        <label class="toggle-chip record-audio-toggle">
          <input type="checkbox" id="rec-with-audio" ${withAudio ? 'checked' : ''} />
          <span>同步录制街机战斗音效（开炮 / 反弹 / 爆炸 / 结算提示音）</span>
        </label>
      </div>

      ${errorMsg ? `<div class="modal-feedback err">${this.escapeHtml(errorMsg)}</div>` : ''}

      <div class="modal-actions record-actions">
        <button type="button" class="btn" id="rec-snapshot-btn">截取当前高清海报图 (PNG)</button>
        <div class="record-actions-right">
          <button type="button" class="btn" id="rec-cancel-btn">取消</button>
          <button type="button" class="btn btn-danger" id="rec-start-btn">● 开始录屏</button>
        </div>
      </div>
    `;

    const readCurrentOptions = (): RecordOptions => {
      const p =
        (this.panel.querySelector<HTMLInputElement>('input[name="rec-preset"]:checked')?.value as RecordPreset) ||
        'landscape';
      const s =
        (this.panel.querySelector<HTMLInputElement>('input[name="rec-stop-mode"]:checked')
          ?.value as RecordStopMode) || 'manual';
      const audio = Boolean(
        this.panel.querySelector<HTMLInputElement>('#rec-with-audio')?.checked
      );
      this.lastOptions = { preset: p, stopMode: s, withAudio: audio };
      return this.lastOptions;
    };

    this.panel.querySelectorAll<HTMLInputElement>('input[name="rec-preset"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        this.panel.querySelectorAll('.preset-card').forEach((card) => card.classList.remove('active'));
        radio.closest('.preset-card')?.classList.add('active');
      });
    });

    this.panel.querySelector('#rec-opt-close')?.addEventListener('click', () => this.close());
    this.panel.querySelector('#rec-cancel-btn')?.addEventListener('click', () => this.close());

    this.panel.querySelector('#rec-snapshot-btn')?.addEventListener('click', () => {
      const opts = readCurrentOptions();
      callbacks.onSnapshotPng(opts.preset);
    });

    this.panel.querySelector('#rec-start-btn')?.addEventListener('click', () => {
      const opts = readCurrentOptions();
      this.close();
      callbacks.onStartRecord(opts);
    });
  }

  openPreview(clip: RecordedClip, callbacks: RecordPreviewCallbacks): void {
    this.opened = true;
    this.backdrop.classList.remove('hidden');

    const roundLabel =
      clip.startRound === clip.endRound
        ? `R${clip.startRound}`
        : `R${clip.startRound} - R${clip.endRound}`;
    const isPortrait = clip.preset === 'portrait';

    this.panel.innerHTML = `
      <div class="modal-head">
        <div>
          <h2>录屏已完成 · 预览与分享</h2>
          <p class="modal-sub">已生成纯净播出版视频（${this.escapeHtml(clip.filename)}），可直接下载或系统分享</p>
        </div>
        <button type="button" class="btn btn-icon" id="rec-prev-close" title="关闭 (Esc)">✕</button>
      </div>

      <div class="preview-meta-row">
        <span class="meta-pill">格式: ${this.escapeHtml(clip.formatLabel)}</span>
        <span class="meta-pill">分辨率: ${clip.width}×${clip.height}</span>
        <span class="meta-pill">时长: ${formatRecordDuration(clip.durationSec)}</span>
        <span class="meta-pill">体积: ${formatFileSize(clip.sizeBytes)}</span>
        <span class="meta-pill">局数: ${roundLabel}</span>
      </div>

      <div class="preview-video-wrap ${isPortrait ? 'is-portrait' : ''}">
        <video id="record-preview-video" src="${clip.url}" controls autoplay loop muted playsinline></video>
      </div>

      <div id="rec-share-feedback" class="modal-feedback ok hidden"></div>

      <div class="modal-actions record-actions">
        <button type="button" class="btn" id="rec-again-btn">再录一段</button>
        <div class="record-actions-right">
          <button type="button" class="btn" id="rec-share-btn">系统分享</button>
          <a class="btn btn-primary" id="rec-download-link" href="${clip.url}" download="${this.escapeAttr(clip.filename)}">
            下载视频 (.${clip.extension})
          </a>
        </div>
      </div>
    `;

    const handleClose = () => {
      this.close();
      callbacks.onClose?.();
    };

    this.panel.querySelector('#rec-prev-close')?.addEventListener('click', handleClose);
    this.panel.querySelector('#rec-again-btn')?.addEventListener('click', () => {
      this.close();
      callbacks.onRecordAgain();
    });

    const shareBtn = this.panel.querySelector<HTMLButtonElement>('#rec-share-btn');
    const feedbackEl = this.panel.querySelector<HTMLElement>('#rec-share-feedback');
    shareBtn?.addEventListener('click', async () => {
      const file = new File([clip.blob], clip.filename, { type: clip.mimeType || 'video/webm' });
      const nav = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };

      if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
        try {
          await nav.share({
            files: [file],
            title: 'TANK ARENA · 多模型坦克大乱斗实况',
            text: `AI 模型坦克大乱斗（${roundLabel}，${clip.width}×${clip.height}）`,
          });
          return;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') return;
        }
      }

      if (feedbackEl) {
        feedbackEl.classList.remove('hidden', 'ok');
        feedbackEl.classList.add('err');
        feedbackEl.textContent =
          '当前桌面浏览器暂不支持直接唤起系统文件分享面板，请点击右侧「下载视频」后直接发送或上传到各平台。';
      }
    });
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  private escapeAttr(str: string): string {
    return this.escapeHtml(str).replace(/"/g, '&quot;');
  }
}
