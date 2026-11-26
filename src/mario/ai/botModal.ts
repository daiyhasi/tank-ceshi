import { copyToClipboard } from '../../ui/clipboard';
import { buildMarioAiPrompt, buildMarioEvolutionPrompt } from './promptTemplate';
import {
  MARIO_BOT_COLORS,
  MARIO_STARTER_BOT_SOURCE,
  MarioBotEntry,
  MarioBotRegistry,
  MAX_MARIO_BOT_SLOTS,
} from './registry';
import { MarioBotRunner } from './runner';

export interface MarioBotModalOptions {
  backdropEl: HTMLElement;
  panelEl: HTMLElement;
  registry: MarioBotRegistry;
  runner: MarioBotRunner;
  onApplyAndRun: (id: string) => void;
  onApplyAndSave?: (id: string) => void;
  onRosterChanged?: () => void;
  onToast: (message: string, durationMs?: number) => void;
}

const POPULAR_MARIO_MODELS = ['Kimi', 'Qwen', 'Grok', 'GLM', 'MiniMax', 'Llama'];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getRecordRankValue(entry: MarioBotEntry): number {
  const r = entry.record;
  if (r.clearedAll) return 100000;
  let worldIndex = 0;
  if (r.bestWorld.startsWith('8-3')) worldIndex = 4;
  else if (r.bestWorld.startsWith('8-1')) worldIndex = 3;
  else if (r.bestWorld.startsWith('1-4')) worldIndex = 2;
  else if (r.bestWorld.startsWith('1-2')) worldIndex = 1;
  return worldIndex * 1000 + r.bestProgressPct;
}

/** 拦截代码编辑框中的 Tab 键并插入两个空格 */
function bindTabIndent(textarea: HTMLTextAreaElement | null, onChange?: (val: string) => void): void {
  if (!textarea) return;
  textarea.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const val = textarea.value;
      textarea.value = `${val.slice(0, start)}  ${val.slice(end)}`;
      textarea.selectionStart = start + 2;
      textarea.selectionEnd = start + 2;
      onChange?.(textarea.value);
    }
  });
}

/**
 * 马里奥多模型脚本热编辑、动态扩充阵容与双关打榜弹窗
 */
export class MarioBotModal {
  private opts: MarioBotModalOptions;
  private openState = false;
  private mode: 'edit' | 'add' = 'edit';
  private previewPrompt: string | null = null;
  private selectedId: string;
  private drafts = new Map<string, string>();
  private addDraft: { name: string; color: string; source: string } | null = null;
  private inlineError: string | null = null;

  constructor(opts: MarioBotModalOptions) {
    this.opts = opts;
    this.selectedId = opts.registry.getActiveId();

    opts.backdropEl.addEventListener('click', (e) => {
      if (e.target === opts.backdropEl) {
        this.close();
      }
    });
  }

  isOpen(): boolean {
    return this.openState;
  }

  open(slotId?: string): void {
    const entries = this.opts.registry.getAll();
    this.openState = true;
    this.mode = 'edit';
    this.previewPrompt = null;
    this.inlineError = null;
    this.addDraft = null;
    if (slotId && entries.some((e) => e.id === slotId)) {
      this.selectedId = slotId;
    } else if (!entries.some((e) => e.id === this.selectedId)) {
      this.selectedId = this.opts.registry.getActiveId();
    }
    this.syncDraftsFromRegistry();
    this.opts.backdropEl.classList.remove('hidden');
    this.render();
  }

  openPromptPreview(promptText: string): void {
    this.openState = true;
    this.previewPrompt = promptText;
    this.inlineError = null;
    this.opts.backdropEl.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.openState = false;
    this.mode = 'edit';
    this.previewPrompt = null;
    this.inlineError = null;
    this.addDraft = null;
    this.opts.backdropEl.classList.add('hidden');
  }

  /**
   * 仅原地局部更新排行榜表格与运行时健康徽章，不销毁编辑中的代码框与焦点
   */
  refresh(): void {
    if (!this.openState || this.mode !== 'edit' || this.previewPrompt !== null) return;

    const tbody = this.opts.panelEl.querySelector('#mario-leaderboard-tbody');
    if (tbody) {
      tbody.innerHTML = this.buildLeaderboardRowsHtml();
      this.bindLeaderboardRowClicks();
    }

    const runtimeHost = this.opts.panelEl.querySelector('#mario-runtime-badge-host');
    if (runtimeHost) {
      runtimeHost.innerHTML = this.buildRuntimeBadgeHtml(this.selectedId);
    }
  }

  private syncDraftsFromRegistry(): void {
    for (const entry of this.opts.registry.getAll()) {
      if (!this.drafts.has(entry.id)) {
        this.drafts.set(entry.id, entry.source);
      }
    }
  }

  private buildRuntimeBadgeHtml(slotId: string): string {
    const health = this.opts.runner.getHealth();
    if (health.id !== slotId) return '';
    return `<span class="mario-badge ${health.errorCount > 0 ? 'err' : 'ok'}">运行均值 ${health.avgExecMs.toFixed(3)} ms · 异常 ${health.errorCount} 次${health.tripped ? ' (已熔断)' : ''}</span>`;
  }

  private buildLeaderboardRowsHtml(): string {
    const entries = this.opts.registry.getAll();
    const activeId = this.opts.registry.getActiveId();
    const sortedBoard = [...entries].sort((a, b) => {
      const diffRank = getRecordRankValue(b) - getRecordRankValue(a);
      if (diffRank !== 0) return diffRank;
      const diffScore = b.record.bestScore - a.record.bestScore;
      if (diffScore !== 0) return diffScore;
      const ta = a.record.bestTimeUsed ?? Number.MAX_SAFE_INTEGER;
      const tb = b.record.bestTimeUsed ?? Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });

    return sortedBoard
      .map((entry, idx) => {
        const r = entry.record;
        const timeText =
          r.clearedAll && r.bestTimeUsed !== null
            ? `🏆 ${r.bestTimeUsed.toFixed(1)}s`
            : r.clearedAll
              ? '🏆 已通关'
              : '未全通';
        return `<tr class="${entry.id === activeId ? 'is-active-row' : ''}" data-board-slot="${escapeHtml(entry.id)}" title="点击编辑 ${escapeHtml(entry.name)} 脚本">
          <td>#${idx + 1}</td>
          <td>
            <span class="mario-slot-dot" style="background:${escapeHtml(entry.color)};margin-right:6px"></span>
            <b>${escapeHtml(entry.name)}</b>${entry.id === activeId ? ' (当前)' : ''}
          </td>
          <td>${escapeHtml(r.bestWorld)}</td>
          <td>${r.bestProgressPct}%</td>
          <td>${r.bestScore}</td>
          <td>${timeText}</td>
          <td>${r.runs}</td>
        </tr>`;
      })
      .join('');
  }

  private render(): void {
    if (this.previewPrompt !== null) {
      this.renderPromptPreview(this.previewPrompt);
      return;
    }
    if (this.mode === 'add') {
      this.renderAddForm();
      return;
    }

    const entries = this.opts.registry.getAll();
    const activeId = this.opts.registry.getActiveId();
    const current =
      entries.find((e) => e.id === this.selectedId) ??
      entries.find((e) => e.id === activeId) ??
      entries[0];
    this.selectedId = current.id;

    const draft = this.drafts.get(current.id) ?? current.source;
    const health = this.opts.runner.getHealth();
    const isRunningSlot = health.id === current.id;
    const canAddMore = entries.length < MAX_MARIO_BOT_SLOTS;
    const canRemove = !current.isBuiltIn && entries.length > 1;

    const tabsHtml = entries
      .map((entry) => {
        const isSelected = entry.id === current.id;
        const isActiveRun = entry.id === activeId;
        const tags = [
          entry.isCustomized ? '<span class="mario-tab-tag">改</span>' : '',
          entry.isCustomModel ? '<span class="mario-tab-tag new">新</span>' : '',
          entry.record.clearedAll ? '<span title="已双关通关">🏆</span>' : '',
          !entry.compileResult.ok ? '<span class="mario-tab-tag err">!</span>' : '',
        ]
          .filter(Boolean)
          .join('');
        return `<button type="button" role="tab" aria-selected="${isSelected}" class="mario-slot-tab ${isSelected ? 'active' : ''}" data-slot-id="${escapeHtml(entry.id)}" title="${isActiveRun ? '当前托管激活槽位' : '切换查看该模型脚本'}">
          <span class="mario-slot-dot" style="background:${escapeHtml(entry.color)}"></span>
          <span>${escapeHtml(entry.name)}</span>
          ${tags}
        </button>`;
      })
      .join('');

    const compileBadge = current.compileResult.ok
      ? `<span class="mario-badge ok">✅ 编译通过${typeof current.compileResult.smokeMs === 'number' ? ` · 冒烟 ${current.compileResult.smokeMs.toFixed(2)} ms` : ''}</span>`
      : '<span class="mario-badge err">❌ 编译错误</span>';

    const customBadge = current.isBuiltIn
      ? '<span class="mario-badge">内置通关基准</span>'
      : current.isCustomModel
        ? '<span class="mario-badge">新增自定义模型</span>'
        : current.isCustomized
          ? '<span class="mario-badge">已自定义脚本</span>'
          : '<span class="mario-badge">起点模板</span>';

    const activeError =
      this.inlineError ??
      (!current.compileResult.ok ? current.compileResult.error ?? null : null) ??
      (isRunningSlot && health.lastError ? `运行期异常：${health.lastError}` : null);

    this.opts.panelEl.innerHTML = `
      <div class="mario-modal-header">
        <div>
          <h2 class="mario-modal-title">✏️ 马里奥 AI 脚本编辑器 & 打榜对比（${entries.length}/${MAX_MARIO_BOT_SLOTS}）</h2>
          <p class="mario-modal-sub">将各大模型生成的 <code>decide(state, memory)</code>（支持直接粘贴 Markdown 代码块）写入对应槽位，支持随时热更新与新增模型比拼 1-1 → 1-2 通关。</p>
        </div>
        <button type="button" class="fc-btn" id="btn-mario-modal-close" title="关闭 (Esc)" aria-label="关闭弹窗">✕</button>
      </div>

      <div class="mario-slot-tabs" role="tablist">
        ${tabsHtml}
        <button
          type="button"
          class="mario-slot-tab modal-tab-add"
          id="btn-mario-add-tab"
          ${canAddMore ? '' : 'disabled title="已达模型数量上限"'}
        >
          + 新增模型
        </button>
      </div>

      <div class="mario-bot-meta-row">
        <div class="mario-bot-meta-fields">
          <label class="mario-field-inline">
            <span>模型显示名</span>
            <input type="text" id="mario-bot-name-input" value="${escapeHtml(current.name)}" maxlength="18" />
          </label>
          <label class="mario-field-inline">
            <span>标识色</span>
            <input type="color" id="mario-bot-color-input" class="mario-color-input" value="${escapeHtml(current.color)}" />
          </label>
        </div>
        <div class="mario-badges">
          ${compileBadge}
          ${customBadge}
          <span id="mario-runtime-badge-host">${this.buildRuntimeBadgeHtml(current.id)}</span>
        </div>
      </div>

      <div class="mario-editor-toolbar">
        <button type="button" class="fc-btn fc-btn-accent" id="btn-modal-copy-init-prompt">
          📋 复制初版 Prompt
        </button>
        <button type="button" class="fc-btn" id="btn-modal-copy-evo-prompt">
          🔁 复制战绩复盘 Prompt
        </button>
        <button type="button" class="fc-btn" id="btn-modal-export-bot">
          💾 导出 .js
        </button>
        <button type="button" class="fc-btn" id="btn-modal-reset-slot">
          ↺ 恢复默认
        </button>
        ${
          canRemove
            ? '<button type="button" class="fc-btn mario-btn-danger" id="btn-modal-remove-slot">🗑 移除该模型</button>'
            : ''
        }
      </div>

      <textarea
        id="mario-bot-code-textarea"
        class="mario-code-editor"
        spellcheck="false"
        aria-label="AI 决策函数代码编辑器"
      >${escapeHtml(draft)}</textarea>

      ${activeError ? `<div class="mario-modal-error">${escapeHtml(activeError)}</div>` : ''}

      <div class="mario-modal-actions">
        <button type="button" class="fc-btn" id="btn-modal-restore-roster" title="还原为默认 6 个预置模型槽位">
          ↺ 还原默认 6 模型阵容
        </button>
        <div class="mario-modal-btn-group">
          <button type="button" class="fc-btn" id="btn-modal-cancel-footer">关闭</button>
          <button type="button" class="fc-btn" id="btn-modal-save-hot">
            💾 保存并热更新
          </button>
          <button type="button" class="fc-btn mario-btn-primary" id="btn-modal-apply-run">
            ✅ 校验并从 1-1 托管开跑
          </button>
        </div>
      </div>

      <div class="mario-leaderboard-section">
        <h3 class="mario-leaderboard-title">🏆 5 大经典关（1-1 → 1-2 → 1-4 → 8-1 → 8-3）闯关打榜成绩（localStorage 持久化，点击行切换编辑）</h3>
        <table class="mario-leaderboard-table">
          <thead>
            <tr>
              <th>排名</th>
              <th>模型槽位</th>
              <th>最远关卡</th>
              <th>最远进度</th>
              <th>最高分</th>
              <th>通关状态 / 用时</th>
              <th>完赛局数</th>
            </tr>
          </thead>
          <tbody id="mario-leaderboard-tbody">${this.buildLeaderboardRowsHtml()}</tbody>
        </table>
      </div>
    `;

    this.bindEditEvents(current);
  }

  private renderAddForm(): void {
    const entries = this.opts.registry.getAll();
    const defaultColor = this.addDraft?.color ?? this.opts.registry.pickNextAvailableColor();
    const defaultName = this.addDraft?.name ?? '';
    const defaultSource = this.addDraft?.source ?? MARIO_STARTER_BOT_SOURCE;

    const presetChipsHtml = POPULAR_MARIO_MODELS.map(
      (name) =>
        `<button type="button" class="fc-btn mario-preset-chip" data-preset-name="${escapeHtml(name)}">${escapeHtml(name)}</button>`
    ).join('');

    const swatchesHtml = MARIO_BOT_COLORS.map(
      (color) =>
        `<button type="button" class="mario-color-swatch ${color.toLowerCase() === defaultColor.toLowerCase() ? 'active' : ''}" data-swatch-color="${color}" style="background:${color}" title="${color}"></button>`
    ).join('');

    this.opts.panelEl.innerHTML = `
      <div class="mario-modal-header">
        <div>
          <h2 class="mario-modal-title">+ 新增马里奥参赛模型（当前 ${entries.length}/${MAX_MARIO_BOT_SLOTS}）</h2>
          <p class="mario-modal-sub">为任意新大模型创建独立打榜槽位，粘贴生成的 <code>decide(state, memory)</code> 脚本后即可立刻托管开跑并记录最好成绩。</p>
        </div>
        <button type="button" class="fc-btn" id="btn-mario-modal-close" title="关闭 (Esc)">✕</button>
      </div>

      <div class="mario-add-grid">
        <div class="mario-add-row">
          <label class="mario-field-inline">
            <span>新模型名称</span>
            <input type="text" id="new-mario-bot-name" placeholder="例如：Qwen / Kimi / Grok" value="${escapeHtml(defaultName)}" maxlength="18" />
          </label>
          <div class="mario-preset-chips">
            <span class="mario-muted-label">快速填入:</span>
            ${presetChipsHtml}
          </div>
        </div>

        <div class="mario-add-row">
          <label class="mario-field-inline">
            <span>标识色</span>
            <input type="color" id="new-mario-bot-color" class="mario-color-input" value="${escapeHtml(defaultColor)}" />
          </label>
          <div class="mario-color-swatches" id="new-mario-bot-swatches">
            ${swatchesHtml}
          </div>
        </div>
      </div>

      <div class="mario-editor-toolbar">
        <button type="button" class="fc-btn fc-btn-accent" id="btn-copy-new-mario-prompt">
          📋 复制新模型提示词
        </button>
        <span class="mario-muted-label">下方已预填可运行起点模板，可直接粘贴大模型代码（支持 Markdown 代码块）：</span>
      </div>

      <textarea
        id="new-mario-bot-code"
        class="mario-code-editor"
        spellcheck="false"
        aria-label="新模型 AI 决策脚本"
      >${escapeHtml(defaultSource)}</textarea>

      ${this.inlineError ? `<div class="mario-modal-error">${escapeHtml(this.inlineError)}</div>` : ''}

      <div class="mario-modal-actions">
        <button type="button" class="fc-btn" id="btn-mario-add-cancel">← 返回模型列表</button>
        <button type="button" class="fc-btn mario-btn-primary" id="btn-mario-add-confirm">
          ✅ 校验并添加（立即开跑）
        </button>
      </div>
    `;

    this.bindAddEvents();
  }

  private renderPromptPreview(promptText: string): void {
    this.opts.panelEl.innerHTML = `
      <div class="mario-modal-header">
        <div>
          <h2 class="mario-modal-title">📋 复制 AI 开发提示词（手动全选复制）</h2>
          <p class="mario-modal-sub">当前环境剪贴板写入受限，请直接按下 <code>Cmd+C</code> / <code>Ctrl+C</code> 复制下方完整工程提示词。</p>
        </div>
        <button type="button" class="fc-btn" id="btn-mario-modal-close">✕</button>
      </div>
      <div style="margin-top:12px;">
        <textarea
          id="mario-prompt-preview-textarea"
          class="mario-code-editor"
          readonly
          spellcheck="false"
        >${escapeHtml(promptText)}</textarea>
      </div>
      <div class="mario-modal-actions">
        <button type="button" class="fc-btn" id="btn-prompt-back-editor">← 返回脚本与榜单</button>
        <button type="button" class="fc-btn mario-btn-primary" id="btn-prompt-select-all">全选并再次尝试复制</button>
      </div>
    `;

    this.opts.panelEl
      .querySelector('#btn-mario-modal-close')
      ?.addEventListener('click', () => this.close());

    this.opts.panelEl
      .querySelector('#btn-prompt-back-editor')
      ?.addEventListener('click', () => {
        this.previewPrompt = null;
        this.render();
      });

    const ta = this.opts.panelEl.querySelector<HTMLTextAreaElement>(
      '#mario-prompt-preview-textarea'
    );
    if (ta) {
      ta.focus();
      ta.select();
    }

    this.opts.panelEl
      .querySelector('#btn-prompt-select-all')
      ?.addEventListener('click', async () => {
        if (!ta) return;
        ta.focus();
        ta.select();
        const ok = await copyToClipboard(promptText);
        if (ok) {
          this.opts.onToast('已复制完整马里奥 AI 开发提示词！');
        }
      });
  }

  private bindLeaderboardRowClicks(): void {
    this.opts.panelEl
      .querySelectorAll<HTMLTableRowElement>('[data-board-slot]')
      .forEach((row) => {
        row.addEventListener('click', () => {
          const textarea = this.opts.panelEl.querySelector<HTMLTextAreaElement>(
            '#mario-bot-code-textarea'
          );
          if (textarea) {
            this.drafts.set(this.selectedId, textarea.value);
          }
          const nextId = row.dataset.boardSlot;
          if (!nextId) return;
          this.selectedId = nextId;
          this.inlineError = null;
          this.render();
        });
      });
  }

  private bindEditEvents(current: MarioBotEntry): void {
    this.opts.panelEl
      .querySelector('#btn-mario-modal-close')
      ?.addEventListener('click', () => this.close());
    this.opts.panelEl
      .querySelector('#btn-modal-cancel-footer')
      ?.addEventListener('click', () => this.close());

    const textarea = this.opts.panelEl.querySelector<HTMLTextAreaElement>(
      '#mario-bot-code-textarea'
    );
    const nameInput = this.opts.panelEl.querySelector<HTMLInputElement>(
      '#mario-bot-name-input'
    );
    const colorInput = this.opts.panelEl.querySelector<HTMLInputElement>(
      '#mario-bot-color-input'
    );

    textarea?.addEventListener('input', () => {
      this.drafts.set(current.id, textarea.value);
      this.inlineError = null;
    });
    bindTabIndent(textarea, (val) => {
      this.drafts.set(current.id, val);
    });

    const commitMetaChange = () => {
      if (textarea) {
        this.drafts.set(current.id, textarea.value);
      }
      const nextName = nameInput?.value.trim();
      const nextColor = colorInput?.value;
      this.opts.registry.updateSlotMeta(current.id, {
        name: nextName || undefined,
        color: nextColor || undefined,
      });
      this.opts.onRosterChanged?.();
      this.render();
    };

    nameInput?.addEventListener('change', commitMetaChange);
    colorInput?.addEventListener('change', commitMetaChange);

    this.opts.panelEl
      .querySelectorAll<HTMLButtonElement>('[data-slot-id]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          if (textarea) {
            this.drafts.set(current.id, textarea.value);
          }
          const nextId = btn.dataset.slotId;
          if (!nextId) return;
          this.selectedId = nextId;
          this.inlineError = null;
          this.render();
        });
      });

    this.opts.panelEl
      .querySelector('#btn-mario-add-tab')
      ?.addEventListener('click', () => {
        if (textarea) {
          this.drafts.set(current.id, textarea.value);
        }
        this.mode = 'add';
        this.inlineError = null;
        this.addDraft = {
          name: '',
          color: this.opts.registry.pickNextAvailableColor(),
          source: MARIO_STARTER_BOT_SOURCE,
        };
        this.render();
      });

    this.bindLeaderboardRowClicks();

    this.opts.panelEl
      .querySelector('#btn-modal-copy-init-prompt')
      ?.addEventListener('click', async () => {
        const displayName = nameInput?.value.trim() || current.name;
        const prompt = buildMarioAiPrompt(displayName);
        const ok = await copyToClipboard(prompt);
        if (ok) {
          this.opts.onToast(`已复制「${displayName}」初版开发提示词，快去粘贴生成脚本！`);
        } else {
          this.openPromptPreview(prompt);
        }
      });

    this.opts.panelEl
      .querySelector('#btn-modal-copy-evo-prompt')
      ?.addEventListener('click', async () => {
        const source = textarea ? textarea.value : current.source;
        const displayName = nameInput?.value.trim() || current.name;
        const health = this.opts.runner.getHealth();
        const prompt = buildMarioEvolutionPrompt({
          modelName: displayName,
          source,
          record: current.record,
          lastError: health.id === current.id ? health.lastError : null,
          lastDebugLabel:
            health.id === current.id ? this.opts.runner.getLastDebug()?.label : undefined,
        });
        const ok = await copyToClipboard(prompt);
        if (ok) {
          this.opts.onToast(`已复制「${displayName}」战绩复盘提示词！`);
        } else {
          this.openPromptPreview(prompt);
        }
      });

    this.opts.panelEl
      .querySelector('#btn-modal-export-bot')
      ?.addEventListener('click', () => {
        const source = textarea ? textarea.value : current.source;
        const displayName = (nameInput?.value.trim() || current.name).replace(/[^\w\u4e00-\u9fa5-]+/g, '_');
        const blob = new Blob([source], { type: 'application/javascript;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${displayName}.mario-bot.js`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        this.opts.onToast(`已导出 ${displayName}.mario-bot.js`);
      });

    this.opts.panelEl
      .querySelector('#btn-modal-reset-slot')
      ?.addEventListener('click', () => {
        const res = this.opts.registry.resetSlotToDefault(current.id);
        const updated = this.opts.registry.getAll().find((e) => e.id === current.id);
        this.drafts.set(current.id, updated?.source ?? '');
        this.inlineError = res.ok ? null : res.error ?? null;
        this.render();
        this.opts.onToast(`已恢复「${current.name}」默认脚本`);
      });

    this.opts.panelEl
      .querySelector('#btn-modal-remove-slot')
      ?.addEventListener('click', () => {
        const res = this.opts.registry.removeBot(current.id);
        if (!res.ok) {
          this.inlineError = res.error ?? '无法移除该模型';
          this.render();
          return;
        }
        this.drafts.delete(current.id);
        this.selectedId = this.opts.registry.getActiveId();
        this.inlineError = null;
        this.opts.onRosterChanged?.();
        this.render();
        this.opts.onToast(`已移除模型「${current.name}」`);
      });

    this.opts.panelEl
      .querySelector('#btn-modal-restore-roster')
      ?.addEventListener('click', () => {
        this.opts.registry.resetRosterToDefault();
        this.drafts.clear();
        this.syncDraftsFromRegistry();
        this.selectedId = this.opts.registry.getActiveId();
        this.inlineError = null;
        this.opts.onRosterChanged?.();
        this.render();
        this.opts.onToast('已还原默认 6 模型阵容');
      });

    const saveCode = (runFromStart: boolean) => {
      const code = textarea ? textarea.value : current.source;
      this.drafts.set(current.id, code);
      if (nameInput || colorInput) {
        this.opts.registry.updateSlotMeta(current.id, {
          name: nameInput?.value.trim() || undefined,
          color: colorInput?.value || undefined,
        });
      }
      const res = this.opts.registry.applySource(current.id, code);
      if (!res.ok) {
        this.inlineError = res.error ?? '脚本校验失败，请检查语法';
        this.render();
        return;
      }
      this.opts.registry.selectSlot(current.id);
      this.inlineError = null;
      this.opts.onRosterChanged?.();
      this.close();
      if (runFromStart) {
        this.opts.onApplyAndRun(current.id);
      } else {
        this.opts.onApplyAndSave?.(current.id);
      }
    };

    this.opts.panelEl
      .querySelector('#btn-modal-save-hot')
      ?.addEventListener('click', () => saveCode(false));

    this.opts.panelEl
      .querySelector('#btn-modal-apply-run')
      ?.addEventListener('click', () => saveCode(true));
  }

  private bindAddEvents(): void {
    const nameInput = this.opts.panelEl.querySelector<HTMLInputElement>('#new-mario-bot-name');
    const colorInput = this.opts.panelEl.querySelector<HTMLInputElement>('#new-mario-bot-color');
    const codeInput = this.opts.panelEl.querySelector<HTMLTextAreaElement>('#new-mario-bot-code');

    const syncAddDraft = () => {
      this.addDraft = {
        name: nameInput?.value ?? '',
        color: colorInput?.value ?? this.opts.registry.pickNextAvailableColor(),
        source: codeInput?.value ?? MARIO_STARTER_BOT_SOURCE,
      };
    };

    nameInput?.addEventListener('input', syncAddDraft);
    colorInput?.addEventListener('change', () => {
      syncAddDraft();
      this.opts.panelEl
        .querySelectorAll<HTMLButtonElement>('[data-swatch-color]')
        .forEach((btn) => {
          btn.classList.toggle(
            'active',
            btn.dataset.swatchColor?.toLowerCase() === colorInput.value.toLowerCase()
          );
        });
    });
    codeInput?.addEventListener('input', syncAddDraft);
    bindTabIndent(codeInput, syncAddDraft);

    this.opts.panelEl
      .querySelector('#btn-mario-modal-close')
      ?.addEventListener('click', () => this.close());

    this.opts.panelEl
      .querySelector('#btn-mario-add-cancel')
      ?.addEventListener('click', () => {
        this.mode = 'edit';
        this.inlineError = null;
        this.addDraft = null;
        this.render();
      });

    this.opts.panelEl
      .querySelectorAll<HTMLButtonElement>('[data-preset-name]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          if (nameInput && btn.dataset.presetName) {
            nameInput.value = btn.dataset.presetName;
            syncAddDraft();
          }
        });
      });

    this.opts.panelEl
      .querySelectorAll<HTMLButtonElement>('[data-swatch-color]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const c = btn.dataset.swatchColor;
          if (!c || !colorInput) return;
          colorInput.value = c;
          syncAddDraft();
          this.opts.panelEl
            .querySelectorAll<HTMLButtonElement>('[data-swatch-color]')
            .forEach((b) => b.classList.toggle('active', b === btn));
        });
      });

    this.opts.panelEl
      .querySelector('#btn-copy-new-mario-prompt')
      ?.addEventListener('click', async () => {
        syncAddDraft();
        const modelName = nameInput?.value.trim() || undefined;
        const prompt = buildMarioAiPrompt(modelName);
        const ok = await copyToClipboard(prompt);
        if (ok) {
          this.opts.onToast(
            modelName
              ? `已复制新模型「${modelName}」提示词，快去粘贴生成脚本！`
              : '已复制新模型提示词，快去粘贴生成脚本！'
          );
        } else {
          this.openPromptPreview(prompt);
        }
      });

    this.opts.panelEl
      .querySelector('#btn-mario-add-confirm')
      ?.addEventListener('click', () => {
        syncAddDraft();
        const res = this.opts.registry.addBot({
          name: nameInput?.value ?? '',
          color: colorInput?.value,
          source: codeInput?.value,
        });
        if (!res.ok || !res.entry) {
          this.inlineError = res.error ?? '添加模型失败，请检查名称或代码。';
          this.render();
          return;
        }
        this.drafts.set(res.entry.id, res.entry.source);
        this.selectedId = res.entry.id;
        this.mode = 'edit';
        this.inlineError = null;
        this.addDraft = null;
        this.opts.onRosterChanged?.();
        this.close();
        this.opts.onApplyAndRun(res.entry.id);
      });
  }
}
