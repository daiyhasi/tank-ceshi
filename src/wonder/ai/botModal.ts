import { copyToClipboard } from '../../ui/clipboard';
import { buildWonderAiPrompt, buildWonderEvolutionPrompt } from './promptTemplate';
import {
  MAX_WONDER_BOT_SLOTS,
  WONDER_BOT_COLORS,
  WONDER_STARTER_BOT_SOURCE,
  WonderBotEntry,
  WonderBotRegistry,
} from './registry';
import { WonderBotRunner } from './runner';

export interface WonderBotModalOptions {
  backdropEl: HTMLElement;
  panelEl: HTMLElement;
  registry: WonderBotRegistry;
  runner: WonderBotRunner;
  onApplyAndRun: (id: string) => void;
  onApplyAndSave?: (id: string) => void;
  onRosterChanged?: () => void;
  onToast: (message: string, durationMs?: number) => void;
}

const POPULAR_MODELS = ['Kimi', 'Qwen', 'Grok', 'GLM', 'MiniMax', 'Llama'];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getRecordRankValue(entry: WonderBotEntry): number {
  const r = entry.record;
  if (r.clearedAll) return 100000;
  let idx = 0;
  if (r.bestWorld.startsWith('SP-1')) idx = 3;
  else if (r.bestWorld.startsWith('W4-1')) idx = 2;
  else if (r.bestWorld.startsWith('W1-2')) idx = 1;
  return idx * 1000 + r.bestProgressPct;
}

function bindTabIndent(textarea: HTMLTextAreaElement | null, onChange?: (val: string) => void): void {
  if (!textarea) return;
  textarea.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const s = textarea.selectionStart;
      const en = textarea.selectionEnd;
      textarea.value = `${textarea.value.slice(0, s)}  ${textarea.value.slice(en)}`;
      textarea.selectionStart = s + 2;
      textarea.selectionEnd = s + 2;
      onChange?.(textarea.value);
    }
  });
}

/**
 * Switch 惊奇版多大模型脚本编辑、新增与全 4 关打榜对比弹窗
 */
export class WonderBotModal {
  private openState = false;
  private mode: 'edit' | 'add' = 'edit';
  private previewPrompt: string | null = null;
  private selectedId: string;
  private drafts = new Map<string, string>();
  private addDraft: { name: string; color: string; source: string } | null = null;
  private inlineError: string | null = null;

  constructor(private readonly opts: WonderBotModalOptions) {
    this.selectedId = opts.registry.getActiveId();
    opts.backdropEl.addEventListener('click', (e) => {
      if (e.target === opts.backdropEl) this.close();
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
    if (slotId && entries.some((e) => e.id === slotId)) this.selectedId = slotId;
    else if (!entries.some((e) => e.id === this.selectedId)) this.selectedId = this.opts.registry.getActiveId();
    for (const entry of entries) {
      if (!this.drafts.has(entry.id)) this.drafts.set(entry.id, entry.source);
    }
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

  refresh(): void {
    if (!this.openState || this.mode !== 'edit' || this.previewPrompt !== null) return;
    const tbody = this.opts.panelEl.querySelector('#wonder-leaderboard-tbody');
    if (tbody) {
      tbody.innerHTML = this.buildLeaderboardRowsHtml();
      this.bindLeaderboardRowClicks();
    }
    const runtimeHost = this.opts.panelEl.querySelector('#wonder-runtime-badge-host');
    if (runtimeHost) runtimeHost.innerHTML = this.buildRuntimeBadgeHtml(this.selectedId);
  }

  private buildRuntimeBadgeHtml(slotId: string): string {
    const h = this.opts.runner.getHealth();
    if (h.id !== slotId) return '';
    return `<span class="w-badge ${h.errorCount > 0 ? 'err' : 'ok'}">均值 ${h.avgExecMs.toFixed(3)} ms · 异常 ${h.errorCount} 次</span>`;
  }

  private buildLeaderboardRowsHtml(): string {
    const entries = this.opts.registry.getAll();
    const activeId = this.opts.registry.getActiveId();
    const sorted = [...entries].sort((a, b) => {
      const dr = getRecordRankValue(b) - getRecordRankValue(a);
      if (dr !== 0) return dr;
      const ds = b.record.bestScore - a.record.bestScore;
      if (ds !== 0) return ds;
      return (a.record.bestTimeUsed ?? 9e9) - (b.record.bestTimeUsed ?? 9e9);
    });
    return sorted
      .map((entry, idx) => {
        const r = entry.record;
        const status = r.clearedAll && r.bestTimeUsed !== null
          ? `🏆 ${r.bestTimeUsed.toFixed(1)}s`
          : r.clearedAll
            ? '🏆 已全通'
            : '未全通';
        return `<tr class="${entry.id === activeId ? 'is-active-row' : ''}" data-board-slot="${escapeHtml(entry.id)}">
          <td>#${idx + 1}</td>
          <td><span class="w-dot" style="background:${escapeHtml(entry.color)}"></span><b>${escapeHtml(entry.name)}</b>${entry.id === activeId ? ' (当前)' : ''}</td>
          <td>${escapeHtml(r.bestWorld)}</td>
          <td>${r.bestProgressPct}%</td>
          <td>${r.bestScore}</td>
          <td>${status}</td>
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
    const current = entries.find((e) => e.id === this.selectedId) ?? entries[0];
    this.selectedId = current.id;
    const draft = this.drafts.get(current.id) ?? current.source;
    const health = this.opts.runner.getHealth();
    const canAdd = entries.length < MAX_WONDER_BOT_SLOTS;
    const canRemove = !current.isBuiltIn && entries.length > 1;

    const tabsHtml = entries
      .map((e) => {
        const sel = e.id === current.id;
        return `<button type="button" class="w-tab ${sel ? 'active' : ''}" data-slot-id="${escapeHtml(e.id)}">
          <span class="w-dot" style="background:${escapeHtml(e.color)}"></span>
          <span>${escapeHtml(e.name)}</span>
          ${e.record.clearedAll ? '<span>🏆</span>' : ''}
        </button>`;
      })
      .join('');

    const compileBadge = current.compileResult.ok
      ? `<span class="w-badge ok">✅ 编译通过${typeof current.compileResult.smokeMs === 'number' ? ` · ${current.compileResult.smokeMs.toFixed(2)}ms` : ''}</span>`
      : '<span class="w-badge err">❌ 编译失败</span>';

    const errText =
      this.inlineError ??
      (!current.compileResult.ok ? current.compileResult.error ?? null : null) ??
      (health.id === current.id && health.lastError ? `运行期异常：${health.lastError}` : null);

    this.opts.panelEl.innerHTML = `
      <div class="w-modal-head">
        <div>
          <h2>✏️ Switch 惊奇版 AI 脚本编辑器 & 榜单（${entries.length}/${MAX_WONDER_BOT_SLOTS}）</h2>
          <p>支持粘贴大模型生成的 <code>decide(state, memory)</code>，考验大象挥鼻、帽子滑翔伞、蹬墙跳、高密快慢刀火杆、节拍音符与惊奇异变自动通关。</p>
        </div>
        <button type="button" class="sw-btn" id="btn-w-modal-close">✕</button>
      </div>
      <div class="w-tabs">
        ${tabsHtml}
        <button type="button" class="w-tab add" id="btn-w-add-tab" ${canAdd ? '' : 'disabled'}>+ 新增模型</button>
      </div>
      <div class="w-meta-row">
        <div class="w-meta-fields">
          <label class="w-field"><span>模型名</span><input type="text" id="w-bot-name" value="${escapeHtml(current.name)}" maxlength="18" /></label>
          <label class="w-field"><span>色标</span><input type="color" id="w-bot-color" value="${escapeHtml(current.color)}" /></label>
        </div>
        <div class="w-badges">${compileBadge}<span id="wonder-runtime-badge-host">${this.buildRuntimeBadgeHtml(current.id)}</span></div>
      </div>
      <div class="w-toolbar">
        <button type="button" class="sw-btn sw-btn-accent" id="btn-w-copy-init">📋 复制初版 Prompt</button>
        <button type="button" class="sw-btn" id="btn-w-copy-evo">🔁 复制复盘 Prompt</button>
        <button type="button" class="sw-btn" id="btn-w-export">💾 导出 .js</button>
        <button type="button" class="sw-btn" id="btn-w-reset-slot">↺ 恢复默认</button>
        ${canRemove ? '<button type="button" class="sw-btn danger" id="btn-w-remove">🗑 移除</button>' : ''}
      </div>
      <textarea id="w-code-editor" class="w-code-editor" spellcheck="false">${escapeHtml(draft)}</textarea>
      ${errText ? `<div class="w-modal-error">${escapeHtml(errText)}</div>` : ''}
      <div class="w-modal-actions">
        <button type="button" class="sw-btn" id="btn-w-restore-all">↺ 还原默认阵容</button>
        <div class="w-btn-group">
          <button type="button" class="sw-btn" id="btn-w-close-footer">关闭</button>
          <button type="button" class="sw-btn" id="btn-w-save-hot">💾 保存热更新</button>
          <button type="button" class="sw-btn primary" id="btn-w-apply-run">✅ 校验并从 W1-1 开跑</button>
        </div>
      </div>
      <div class="w-board">
        <h3>🏆 Switch 惊奇版（W1-1 → W1-2 → W4-1 → SP-1）大模型通关榜单</h3>
        <table class="w-table">
          <thead><tr><th>排名</th><th>模型</th><th>最远关卡</th><th>进度</th><th>最高分</th><th>通关/用时</th><th>局数</th></tr></thead>
          <tbody id="wonder-leaderboard-tbody">${this.buildLeaderboardRowsHtml()}</tbody>
        </table>
      </div>
    `;
    this.bindEditEvents(current);
  }

  private renderAddForm(): void {
    const defaultColor = this.addDraft?.color ?? this.opts.registry.pickNextAvailableColor();
    const defaultName = this.addDraft?.name ?? '';
    const defaultSource = this.addDraft?.source ?? WONDER_STARTER_BOT_SOURCE;
    const chips = POPULAR_MODELS.map(
      (n) => `<button type="button" class="sw-btn w-chip" data-preset="${escapeHtml(n)}">${escapeHtml(n)}</button>`
    ).join('');
    const swatches = WONDER_BOT_COLORS.map(
      (c) => `<button type="button" class="w-swatch" data-swatch="${c}" style="background:${c}"></button>`
    ).join('');

    this.opts.panelEl.innerHTML = `
      <div class="w-modal-head">
        <div><h2>+ 新增惊奇 AI 模型槽位</h2><p>预填了可运行起点模板，可直接粘贴新模型代码参加打榜。</p></div>
        <button type="button" class="sw-btn" id="btn-w-modal-close">✕</button>
      </div>
      <div class="w-add-grid">
        <div class="w-meta-fields">
          <label class="w-field"><span>名称</span><input type="text" id="w-new-name" placeholder="Kimi / Qwen / Grok" value="${escapeHtml(defaultName)}" maxlength="18" /></label>
          <div class="w-chips">${chips}</div>
        </div>
        <div class="w-meta-fields">
          <label class="w-field"><span>色标</span><input type="color" id="w-new-color" value="${escapeHtml(defaultColor)}" /></label>
          <div class="w-swatches">${swatches}</div>
        </div>
      </div>
      <div class="w-toolbar"><button type="button" class="sw-btn sw-btn-accent" id="btn-w-new-prompt">📋 复制新模型提示词</button></div>
      <textarea id="w-new-code" class="w-code-editor" spellcheck="false">${escapeHtml(defaultSource)}</textarea>
      ${this.inlineError ? `<div class="w-modal-error">${escapeHtml(this.inlineError)}</div>` : ''}
      <div class="w-modal-actions">
        <button type="button" class="sw-btn" id="btn-w-add-cancel">← 返回</button>
        <button type="button" class="sw-btn primary" id="btn-w-add-confirm">✅ 校验并添加开跑</button>
      </div>
    `;
    this.bindAddEvents();
  }

  private renderPromptPreview(promptText: string): void {
    this.opts.panelEl.innerHTML = `
      <div class="w-modal-head">
        <div><h2>📋 AI 开发提示词（可手动全选复制）</h2></div>
        <button type="button" class="sw-btn" id="btn-w-modal-close">✕</button>
      </div>
      <textarea id="w-prompt-ta" class="w-code-editor" readonly>${escapeHtml(promptText)}</textarea>
      <div class="w-modal-actions">
        <button type="button" class="sw-btn" id="btn-w-prompt-back">← 返回</button>
        <button type="button" class="sw-btn primary" id="btn-w-prompt-copy">全选并复制</button>
      </div>
    `;
    this.opts.panelEl.querySelector('#btn-w-modal-close')?.addEventListener('click', () => this.close());
    this.opts.panelEl.querySelector('#btn-w-prompt-back')?.addEventListener('click', () => {
      this.previewPrompt = null;
      this.render();
    });
    const ta = this.opts.panelEl.querySelector<HTMLTextAreaElement>('#w-prompt-ta');
    ta?.focus();
    ta?.select();
    this.opts.panelEl.querySelector('#btn-w-prompt-copy')?.addEventListener('click', async () => {
      if (await copyToClipboard(promptText)) this.opts.onToast('已复制 Switch 惊奇版 AI 提示词！');
    });
  }

  private bindLeaderboardRowClicks(): void {
    this.opts.panelEl.querySelectorAll<HTMLTableRowElement>('[data-board-slot]').forEach((row) => {
      row.addEventListener('click', () => {
        const ta = this.opts.panelEl.querySelector<HTMLTextAreaElement>('#w-code-editor');
        if (ta) this.drafts.set(this.selectedId, ta.value);
        if (row.dataset.boardSlot) {
          this.selectedId = row.dataset.boardSlot;
          this.inlineError = null;
          this.render();
        }
      });
    });
  }

  private bindEditEvents(current: WonderBotEntry): void {
    this.opts.panelEl.querySelector('#btn-w-modal-close')?.addEventListener('click', () => this.close());
    this.opts.panelEl.querySelector('#btn-w-close-footer')?.addEventListener('click', () => this.close());

    const ta = this.opts.panelEl.querySelector<HTMLTextAreaElement>('#w-code-editor');
    const nameIn = this.opts.panelEl.querySelector<HTMLInputElement>('#w-bot-name');
    const colorIn = this.opts.panelEl.querySelector<HTMLInputElement>('#w-bot-color');

    ta?.addEventListener('input', () => {
      this.drafts.set(current.id, ta.value);
      this.inlineError = null;
    });
    bindTabIndent(ta, (v) => this.drafts.set(current.id, v));

    const saveMeta = () => {
      this.opts.registry.updateSlotMeta(current.id, {
        name: nameIn?.value.trim() || undefined,
        color: colorIn?.value || undefined,
      });
      this.opts.onRosterChanged?.();
      this.render();
    };
    nameIn?.addEventListener('change', saveMeta);
    colorIn?.addEventListener('change', saveMeta);

    this.opts.panelEl.querySelectorAll<HTMLButtonElement>('[data-slot-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (ta) this.drafts.set(current.id, ta.value);
        if (btn.dataset.slotId) {
          this.selectedId = btn.dataset.slotId;
          this.inlineError = null;
          this.render();
        }
      });
    });

    this.opts.panelEl.querySelector('#btn-w-add-tab')?.addEventListener('click', () => {
      if (ta) this.drafts.set(current.id, ta.value);
      this.mode = 'add';
      this.inlineError = null;
      this.addDraft = {
        name: '',
        color: this.opts.registry.pickNextAvailableColor(),
        source: WONDER_STARTER_BOT_SOURCE,
      };
      this.render();
    });

    this.bindLeaderboardRowClicks();

    this.opts.panelEl.querySelector('#btn-w-copy-init')?.addEventListener('click', async () => {
      const p = buildWonderAiPrompt(nameIn?.value.trim() || current.name);
      if (await copyToClipboard(p)) this.opts.onToast('已复制 Switch 惊奇版初版开发提示词！');
      else this.openPromptPreview(p);
    });

    this.opts.panelEl.querySelector('#btn-w-copy-evo')?.addEventListener('click', async () => {
      const h = this.opts.runner.getHealth();
      const p = buildWonderEvolutionPrompt({
        modelName: nameIn?.value.trim() || current.name,
        source: ta ? ta.value : current.source,
        record: current.record,
        lastError: h.id === current.id ? h.lastError : null,
        lastDebugLabel: h.id === current.id ? this.opts.runner.getLastDebug()?.label : undefined,
      });
      if (await copyToClipboard(p)) this.opts.onToast('已复制复盘优化提示词！');
      else this.openPromptPreview(p);
    });

    this.opts.panelEl.querySelector('#btn-w-export')?.addEventListener('click', () => {
      const code = ta ? ta.value : current.source;
      const fname = (nameIn?.value.trim() || current.name).replace(/[^\w\u4e00-\u9fa5-]+/g, '_');
      const url = URL.createObjectURL(new Blob([code], { type: 'application/javascript;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${fname}.wonder-bot.js`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    });

    this.opts.panelEl.querySelector('#btn-w-reset-slot')?.addEventListener('click', () => {
      this.opts.registry.resetSlotToDefault(current.id);
      const updated = this.opts.registry.getAll().find((e) => e.id === current.id);
      this.drafts.set(current.id, updated?.source ?? '');
      this.inlineError = null;
      this.render();
    });

    this.opts.panelEl.querySelector('#btn-w-remove')?.addEventListener('click', () => {
      const res = this.opts.registry.removeBot(current.id);
      if (!res.ok) {
        this.inlineError = res.error ?? '移除失败';
        this.render();
        return;
      }
      this.drafts.delete(current.id);
      this.selectedId = this.opts.registry.getActiveId();
      this.opts.onRosterChanged?.();
      this.render();
    });

    this.opts.panelEl.querySelector('#btn-w-restore-all')?.addEventListener('click', () => {
      this.opts.registry.resetRosterToDefault();
      this.drafts.clear();
      this.selectedId = this.opts.registry.getActiveId();
      this.opts.onRosterChanged?.();
      this.render();
    });

    const saveCode = (runStart: boolean) => {
      const code = ta ? ta.value : current.source;
      this.drafts.set(current.id, code);
      this.opts.registry.updateSlotMeta(current.id, {
        name: nameIn?.value.trim() || undefined,
        color: colorIn?.value || undefined,
      });
      const res = this.opts.registry.applySource(current.id, code);
      if (!res.ok) {
        this.inlineError = res.error ?? '校验失败';
        this.render();
        return;
      }
      this.opts.registry.selectSlot(current.id);
      this.opts.onRosterChanged?.();
      this.close();
      if (runStart) this.opts.onApplyAndRun(current.id);
      else this.opts.onApplyAndSave?.(current.id);
    };

    this.opts.panelEl.querySelector('#btn-w-save-hot')?.addEventListener('click', () => saveCode(false));
    this.opts.panelEl.querySelector('#btn-w-apply-run')?.addEventListener('click', () => saveCode(true));
  }

  private bindAddEvents(): void {
    const nameIn = this.opts.panelEl.querySelector<HTMLInputElement>('#w-new-name');
    const colorIn = this.opts.panelEl.querySelector<HTMLInputElement>('#w-new-color');
    const codeIn = this.opts.panelEl.querySelector<HTMLTextAreaElement>('#w-new-code');
    const sync = () => {
      this.addDraft = {
        name: nameIn?.value ?? '',
        color: colorIn?.value ?? this.opts.registry.pickNextAvailableColor(),
        source: codeIn?.value ?? WONDER_STARTER_BOT_SOURCE,
      };
    };
    nameIn?.addEventListener('input', sync);
    colorIn?.addEventListener('change', sync);
    codeIn?.addEventListener('input', sync);
    bindTabIndent(codeIn, sync);

    this.opts.panelEl.querySelector('#btn-w-modal-close')?.addEventListener('click', () => this.close());
    this.opts.panelEl.querySelector('#btn-w-add-cancel')?.addEventListener('click', () => {
      this.mode = 'edit';
      this.inlineError = null;
      this.render();
    });
    this.opts.panelEl.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((b) => {
      b.addEventListener('click', () => {
        if (nameIn && b.dataset.preset) {
          nameIn.value = b.dataset.preset;
          sync();
        }
      });
    });
    this.opts.panelEl.querySelectorAll<HTMLButtonElement>('[data-swatch]').forEach((b) => {
      b.addEventListener('click', () => {
        if (colorIn && b.dataset.swatch) {
          colorIn.value = b.dataset.swatch;
          sync();
        }
      });
    });
    this.opts.panelEl.querySelector('#btn-w-new-prompt')?.addEventListener('click', async () => {
      sync();
      const p = buildWonderAiPrompt(nameIn?.value.trim() || undefined);
      if (await copyToClipboard(p)) this.opts.onToast('已复制新模型提示词！');
      else this.openPromptPreview(p);
    });
    this.opts.panelEl.querySelector('#btn-w-add-confirm')?.addEventListener('click', () => {
      sync();
      const added = this.opts.registry.addBot({
        name: nameIn?.value ?? '',
        color: colorIn?.value,
        source: codeIn?.value,
      });
      if (!added.ok || !added.entry) {
        this.inlineError = added.error ?? '添加失败';
        this.render();
        return;
      }
      this.drafts.set(added.entry.id, added.entry.source);
      this.selectedId = added.entry.id;
      this.mode = 'edit';
      this.opts.onRosterChanged?.();
      this.close();
      this.opts.onApplyAndRun(added.entry.id);
    });
  }
}
