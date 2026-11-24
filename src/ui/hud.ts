import { MAP_SIZE_PRESETS, resolveMazeDimensions } from '../engine/constants';
import {
  ArenaSnapshot,
  BotStats,
  KillEvent,
  MapSizePreset,
  SeriesConfig,
} from '../engine/types';
import { copyToClipboard } from './clipboard';

export interface HudCallbacks {
  onTogglePause: () => void;
  onNextRound: () => void;
  onRestartSeries: () => void;
  onChangeSpeed: (speed: number) => void;
  onToggleDebug: (flags: {
    showTrajectory: boolean;
    showBotDebug: boolean;
    showHitboxes: boolean;
  }) => void;
  onSelectHuman: (slotId: string | null) => void;
  onOpenBotsModal: () => void;
  onUpdateSeriesConfig: (cfg: Partial<SeriesConfig>) => void;
}

interface FeedItem {
  id: number;
  text: string;
  color: string;
  expiresAt: number;
}

/**
 * 页面主 HUD（顶部栏、右上角战绩板、左上角击杀播报、底部总分条）及赛制/总结算弹窗控制器
 */
export class ArenaHudController {
  private callbacks: HudCallbacks;

  private roundCounterEl = document.getElementById('round-counter')!;
  private roundTimerEl = document.getElementById('round-timer')!;
  private roundPhaseEl = document.getElementById('round-phase-label')!;
  private playPauseBtn = document.getElementById('btn-play-pause') as HTMLButtonElement;
  private speedGroup = document.getElementById('speed-group')!;
  private humanSelect = document.getElementById('select-human-slot') as HTMLSelectElement;

  private chkTrajectory = document.getElementById('chk-debug-trajectory') as HTMLInputElement;
  private chkBotDebug = document.getElementById('chk-debug-bot') as HTMLInputElement;
  private chkHitboxes = document.getElementById('chk-debug-hitboxes') as HTMLInputElement;

  private roundBoardRowsEl = document.getElementById('round-board-rows')!;
  private fpsIndicatorEl = document.getElementById('fps-indicator')!;
  private scoreboardBarEl = document.getElementById('scoreboard-bar')!;
  private killFeedEl = document.getElementById('kill-feed')!;

  private modalBackdrop = document.getElementById('modal-backdrop')!;
  private modalPanel = document.getElementById('modal-panel')!;

  private feedItems: FeedItem[] = [];
  private nextFeedId = 1;
  private modalOpen = false;
  private summaryShownForSeries = false;
  private lastUiSyncMs = 0;

  constructor(callbacks: HudCallbacks) {
    this.callbacks = callbacks;
    this.bindControls();
  }

  isModalOpen(): boolean {
    return this.modalOpen;
  }

  closeModal(): void {
    this.modalOpen = false;
    this.modalBackdrop.classList.add('hidden');
    this.modalPanel.innerHTML = '';
  }

  getDebugFlags() {
    return {
      showTrajectory: this.chkTrajectory.checked,
      showBotDebug: this.chkBotDebug.checked,
      showHitboxes: this.chkHitboxes.checked,
    };
  }

  private bindControls(): void {
    this.playPauseBtn.addEventListener('click', () => this.callbacks.onTogglePause());
    document.getElementById('btn-next-round')?.addEventListener('click', () => {
      this.callbacks.onNextRound();
    });
    document.getElementById('btn-restart-series')?.addEventListener('click', () => {
      this.summaryShownForSeries = false;
      this.callbacks.onRestartSeries();
    });

    this.speedGroup.querySelectorAll<HTMLButtonElement>('.btn-speed').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.dataset.speed || '1');
        this.callbacks.onChangeSpeed(val);
        this.speedGroup.querySelectorAll('.btn-speed').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    const emitDebug = () => {
      this.callbacks.onToggleDebug(this.getDebugFlags());
    };
    this.chkTrajectory.addEventListener('change', emitDebug);
    this.chkBotDebug.addEventListener('change', emitDebug);
    this.chkHitboxes.addEventListener('change', emitDebug);

    this.humanSelect.addEventListener('change', () => {
      const val = this.humanSelect.value;
      this.callbacks.onSelectHuman(val || null);
    });

    document.getElementById('btn-open-bots')?.addEventListener('click', () => {
      this.callbacks.onOpenBotsModal();
    });
  }

  syncHumanSelectOptions(snapshot: ArenaSnapshot): void {
    const current = this.humanSelect.value;
    const options = [
      `<option value="">全自动 AI</option>`,
      ...snapshot.tanks.map(
        (t) => `<option value="${t.id}">${this.escapeHtml(t.name)}</option>`
      ),
    ];
    this.humanSelect.innerHTML = options.join('');
    this.humanSelect.value = current;
  }

  pushKillEvents(kills: KillEvent[]): void {
    const now = performance.now();
    for (const k of kills) {
      const text = k.isSuicide
        ? `${k.victimName} 被自己的${k.bounces > 0 ? '反弹弹' : '炮弹'}误伤`
        : `${k.killerName} 击毁 ${k.victimName}${k.bounces > 0 ? ` (${k.bounces}跳反弹)` : ''}`;
      this.feedItems.unshift({
        id: this.nextFeedId++,
        text,
        color: k.isSuicide ? k.victimColor : k.killerColor,
        expiresAt: now + 4500,
      });
    }
    if (this.feedItems.length > 5) {
      this.feedItems.length = 5;
    }
  }

  clearFeed(): void {
    this.feedItems = [];
    this.killFeedEl.innerHTML = '';
  }

  openSettingsModal(snapshot: ArenaSnapshot, currentConfig: SeriesConfig): void {
    this.modalOpen = true;
    this.modalBackdrop.classList.remove('hidden');

    const autoDims = resolveMazeDimensions('auto', snapshot.tanks.length);
    const jsonExport = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        progress: `${snapshot.roundHistory.length}/${currentConfig.totalRounds}`,
        standings: snapshot.stats,
        rounds: snapshot.roundHistory,
      },
      null,
      2
    );

    const mapOptions: Array<{ value: MapSizePreset; label: string }> = [
      {
        value: 'auto',
        label: `自动随人数调整（当前 ${snapshot.tanks.length} 车 → ${autoDims.cols}×${autoDims.rows} / ${autoDims.width}×${autoDims.height}）`,
      },
      { value: 'compact', label: `${MAP_SIZE_PRESETS.compact.label} · 适合 2~5 车` },
      { value: 'standard', label: `${MAP_SIZE_PRESETS.standard.label} · 适合 6~7 车` },
      { value: 'large', label: `${MAP_SIZE_PRESETS.large.label} · 适合 8~10 车` },
      { value: 'xlarge', label: `${MAP_SIZE_PRESETS.xlarge.label} · 适合 11~12 车` },
    ];
    const mapSelectOptionsHtml = mapOptions
      .map(
        (opt) =>
          `<option value="${opt.value}" ${currentConfig.mapSize === opt.value ? 'selected' : ''}>${this.escapeHtml(opt.label)}</option>`
      )
      .join('');

    this.modalPanel.innerHTML = `
      <div class="modal-head">
        <div>
          <h2>赛制设置与战绩导出</h2>
          <p class="modal-sub">调整连战局数、地图尺寸、迷宫打通率与结算缓冲时间，或导出本轮全部战绩数据</p>
        </div>
        <button type="button" class="btn btn-icon" id="settings-close-btn">✕</button>
      </div>

      <div class="settings-grid">
        <label class="setting-field setting-field-wide">
          <span>地图尺寸（修改后下一局或立即重开本局生效）</span>
          <select id="cfg-map-size">${mapSelectOptionsHtml}</select>
        </label>
        <label class="setting-field">
          <span>连战总局数</span>
          <input type="number" id="cfg-total-rounds" min="1" max="500" value="${currentConfig.totalRounds}" />
        </label>
        <label class="setting-field">
          <span>单局限时（秒）</span>
          <input type="number" id="cfg-time-limit" min="15" max="300" value="${currentConfig.roundTimeLimit}" />
        </label>
        <label class="setting-field">
          <span>仅剩 1 车缓冲（秒）</span>
          <input type="number" id="cfg-post-buffer" min="0" max="10" step="0.5" value="${currentConfig.postKillBuffer}" />
        </label>
        <label class="setting-field">
          <span>迷宫拆墙环路比例（0 ~ 0.6）</span>
          <input type="number" id="cfg-braid-ratio" min="0" max="0.6" step="0.02" value="${currentConfig.braidRatio}" />
        </label>
      </div>

      <div class="export-block">
        <div class="export-header">
          <span>赛程战绩 JSON 预览（共 ${snapshot.roundHistory.length} 局已结算）</span>
          <div class="export-btns">
            <button type="button" class="btn btn-small" id="btn-copy-stats-json">复制 JSON</button>
            <button type="button" class="btn btn-small" id="btn-download-stats-json">下载战绩文件</button>
          </div>
        </div>
        <textarea class="code-editor code-editor-compact" readonly>${this.escapeHtml(jsonExport)}</textarea>
      </div>

      <div class="modal-actions">
        <button type="button" class="btn" id="settings-cancel-btn">关闭</button>
        <button type="button" class="btn btn-primary" id="settings-save-btn">保存赛制参数</button>
      </div>
    `;

    this.modalPanel.querySelector('#settings-close-btn')?.addEventListener('click', () => this.closeModal());
    this.modalPanel.querySelector('#settings-cancel-btn')?.addEventListener('click', () => this.closeModal());

    this.modalPanel.querySelector('#settings-save-btn')?.addEventListener('click', () => {
      const mapSize = ((document.getElementById('cfg-map-size') as HTMLSelectElement)?.value ||
        'auto') as MapSizePreset;
      const totalRounds = Math.max(
        1,
        Math.min(500, Number((document.getElementById('cfg-total-rounds') as HTMLInputElement).value) || 50)
      );
      const roundTimeLimit = Math.max(
        15,
        Math.min(300, Number((document.getElementById('cfg-time-limit') as HTMLInputElement).value) || 60)
      );
      const postKillBuffer = Math.max(
        0,
        Math.min(10, Number((document.getElementById('cfg-post-buffer') as HTMLInputElement).value) || 3)
      );
      const braidRatio = Math.max(
        0,
        Math.min(0.6, Number((document.getElementById('cfg-braid-ratio') as HTMLInputElement).value) || 0.22)
      );
      this.callbacks.onUpdateSeriesConfig({
        totalRounds,
        roundTimeLimit,
        postKillBuffer,
        braidRatio,
        mapSize,
      });
      this.closeModal();
    });

    this.modalPanel.querySelector('#btn-copy-stats-json')?.addEventListener('click', async () => {
      await copyToClipboard(jsonExport);
    });

    this.modalPanel.querySelector('#btn-download-stats-json')?.addEventListener('click', () => {
      const blob = new Blob([jsonExport], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tank-arena-stats-${snapshot.roundHistory.length}rounds.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  openSeriesSummaryModal(snapshot: ArenaSnapshot): void {
    this.modalOpen = true;
    this.modalBackdrop.classList.remove('hidden');

    const sorted: BotStats[] = [...snapshot.stats].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.kills - a.kills;
    });
    const champion = sorted[0];

    const rowsHtml = sorted
      .map((s, idx) => {
        const avgAlive =
          s.roundsPlayed > 0 ? (s.totalAliveTime / s.roundsPlayed).toFixed(1) : '0.0';
        const suicideRate =
          s.deaths > 0 ? `${((s.suicides / s.deaths) * 100).toFixed(0)}%` : '0%';
        return `
          <tr>
            <td><strong>#${idx + 1}</strong></td>
            <td><span class="dot" style="background:${s.color}"></span> <strong>${this.escapeHtml(s.name)}</strong></td>
            <td><strong>${s.score.toFixed(1)}</strong></td>
            <td>${s.wins}</td>
            <td>${s.draws}</td>
            <td>${s.kills}</td>
            <td>${s.ricochetKills}</td>
            <td>${s.suicides} (${suicideRate})</td>
            <td>${avgAlive}s</td>
          </tr>
        `;
      })
      .join('');

    this.modalPanel.innerHTML = `
      <div class="modal-head">
        <div>
          <h2>${snapshot.totalRounds} 局连战总榜结算</h2>
          <p class="modal-sub">总冠军：<strong style="color:${champion?.color ?? '#18181b'}">${this.escapeHtml(champion?.name ?? '')}</strong>（总分 ${champion?.score.toFixed(1) ?? '0.0'} 分）</p>
        </div>
        <button type="button" class="btn btn-icon" id="summary-close-btn">✕</button>
      </div>

      <div class="summary-table-wrap">
        <table class="summary-table">
          <thead>
            <tr>
              <th>排名</th>
              <th>模型</th>
              <th>总分</th>
              <th>胜场</th>
              <th>平局</th>
              <th>击杀</th>
              <th>反弹杀</th>
              <th>自杀(占比)</th>
              <th>均存活</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>

      <div class="modal-actions">
        <button type="button" class="btn" id="summary-close-btn-2">继续查看画布</button>
        <button type="button" class="btn btn-primary" id="summary-restart-btn">开启新一轮 ${snapshot.totalRounds} 局</button>
      </div>
    `;

    this.modalPanel.querySelector('#summary-close-btn')?.addEventListener('click', () => this.closeModal());
    this.modalPanel.querySelector('#summary-close-btn-2')?.addEventListener('click', () => this.closeModal());
    this.modalPanel.querySelector('#summary-restart-btn')?.addEventListener('click', () => {
      this.summaryShownForSeries = false;
      this.closeModal();
      this.callbacks.onRestartSeries();
    });
  }

  /** 将最新引擎快照渲染到 DOM HUD（对非高频状态面板做轻量节流保持流畅） */
  render(snapshot: ArenaSnapshot, fps: number, force = false): void {
    const now = performance.now();

    // 顶部局数与倒计时每帧保持跟手刷新
    this.roundCounterEl.textContent = `ROUND ${snapshot.round} / ${snapshot.totalRounds}`;
    this.roundTimerEl.textContent = `${snapshot.roundTimeRemaining.toFixed(1)}s`;
    this.playPauseBtn.textContent = snapshot.paused ? '继续' : '暂停';
    this.playPauseBtn.classList.toggle('paused', snapshot.paused);

    const phaseTextMap: Record<string, string> = {
      COUNTDOWN: `开局倒计时 ${snapshot.phaseRemaining.toFixed(1)}s`,
      PLAYING: '激战中',
      POST_KILL_BUFFER: `缓冲判定 ${snapshot.phaseRemaining.toFixed(1)}s`,
      ROUND_OVER: '单局结算',
      SERIES_OVER: '全部赛程完成',
    };
    this.roundPhaseEl.textContent = phaseTextMap[snapshot.phase] ?? snapshot.phase;
    this.roundPhaseEl.dataset.phase = snapshot.phase;

    // 击杀播报条清理过期项
    this.feedItems = this.feedItems.filter((item) => item.expiresAt > now);
    this.killFeedEl.innerHTML = this.feedItems
      .map(
        (item) =>
          `<div class="kill-feed-item" style="border-left-color:${item.color}">${this.escapeHtml(item.text)}</div>`
      )
      .join('');

    // 系列赛完赛自动弹出一次总榜结算弹窗
    if (snapshot.phase === 'SERIES_OVER' && !this.summaryShownForSeries && !this.modalOpen) {
      this.summaryShownForSeries = true;
      this.openSeriesSummaryModal(snapshot);
    }

    if (!force && now - this.lastUiSyncMs < 80) {
      return;
    }
    this.lastUiSyncMs = now;
    this.fpsIndicatorEl.textContent = `${fps} FPS`;

    // 右上角单局战绩板
    const rowsHtml = snapshot.tanks
      .map((tank) => {
        const h = snapshot.health[tank.id];
        const execStr = h ? `${h.avgExecMs.toFixed(2)}ms` : '0.00ms';
        const statusBadge = !tank.alive
          ? '<span class="badge dead">阵亡</span>'
          : h?.tripped
            ? '<span class="badge err" title="脚本异常或超时已熔断">熔断</span>'
            : '<span class="badge alive">存活</span>';
        const titleAttr = h?.lastError ? `title="${this.escapeHtml(h.lastError)}"` : '';
        return `
          <div class="rb-row ${tank.alive ? '' : 'is-dead'}" ${titleAttr}>
            <span class="dot" style="background:${tank.color}"></span>
            <span class="rb-name">${this.escapeHtml(tank.name)}</span>
            <span class="rb-kills">${tank.killsThisRound}杀</span>
            <span class="rb-ammo">${tank.ammo}/5</span>
            <span class="rb-ms">${execStr}</span>
            ${statusBadge}
          </div>
        `;
      })
      .join('');
    this.roundBoardRowsEl.innerHTML = rowsHtml;

    // 底部累计总分条（按模型数量动态调整列数，超过 6 个自动紧凑双排）
    const count = snapshot.stats.length;
    const cols = count <= 6 ? Math.max(2, count) : Math.ceil(count / 2);
    this.scoreboardBarEl.style.setProperty('--score-cols', String(cols));
    this.scoreboardBarEl.classList.toggle('is-dense', count > 6);

    const maxScore = Math.max(
      1,
      ...snapshot.stats.map((s) => s.score)
    );
    const rankOrder = [...snapshot.stats]
      .sort((a, b) => b.score - a.score || b.wins - a.wins || b.kills - a.kills)
      .map((s) => s.id);

    const cardsHtml = snapshot.stats
      .map((st) => {
        const rank = rankOrder.indexOf(st.id) + 1;
        const pct = Math.min(100, (st.score / maxScore) * 100);
        const suicideRate =
          st.deaths > 0 ? `${((st.suicides / st.deaths) * 100).toFixed(0)}%` : '0%';
        return `
          <div class="score-card ${rank === 1 && st.score > 0 ? 'leader' : ''}" style="--slot-color:${st.color}">
            <div class="score-card-top">
              <div class="score-card-title">
                <span class="rank-chip">#${rank}</span>
                <span class="dot" style="background:${st.color}"></span>
                <span class="score-name">${this.escapeHtml(st.name)}</span>
              </div>
              <div class="score-value">${st.score.toFixed(1)}</div>
            </div>
            <div class="score-bar-track">
              <div class="score-bar-fill" style="width:${pct}%;background:${st.color}"></div>
            </div>
            <div class="score-card-meta">
              <span>${st.wins}胜 ${st.draws}平</span>
              <span>${st.kills}杀 · 自杀${suicideRate}</span>
            </div>
          </div>
        `;
      })
      .join('');
    this.scoreboardBarEl.innerHTML = cardsHtml;
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
}
