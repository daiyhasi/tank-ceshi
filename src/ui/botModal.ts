import { BotEntry, BotRegistry } from '../bots/registry';
import {
  BOT_COLOR_PALETTE,
  MAX_BOT_SLOTS,
  MIN_BOT_SLOTS,
  NEW_BOT_TEMPLATE,
} from '../engine/constants';
import { ArenaSnapshot, BotStats, SeriesConfig } from '../engine/types';
import { copyToClipboard } from './clipboard';
import { buildEvolutionPrompt, buildInitialBotPrompt } from './promptTemplates';

export interface BotModalCallbacks {
  onApplyAndContinue: () => void;
  onApplyAndRestartRound: () => void;
  onUpdateSlotMeta: (id: string, name: string, color?: string) => void;
  onRosterChanged: (options?: { restartSeries?: boolean }) => void;
  getSeriesConfig?: () => SeriesConfig;
}

const POPULAR_MODEL_PRESETS = ['Kimi', 'Qwen', 'Grok', 'GLM', 'MiniMax'];

/**
 * Bot 热粘贴/编辑、动态新增/移除模型与 Prompt 复制弹窗
 */
export class BotEditorModal {
  private backdrop: HTMLElement;
  private panel: HTMLElement;
  private registry: BotRegistry;
  private callbacks: BotModalCallbacks;

  private activeSlotId = 'gpt';
  private mode: 'edit' | 'add' = 'edit';
  private getLatestSnapshot: () => ArenaSnapshot;
  private isOpen = false;

  constructor(
    backdrop: HTMLElement,
    panel: HTMLElement,
    registry: BotRegistry,
    getLatestSnapshot: () => ArenaSnapshot,
    callbacks: BotModalCallbacks
  ) {
    this.backdrop = backdrop;
    this.panel = panel;
    this.registry = registry;
    this.getLatestSnapshot = getLatestSnapshot;
    this.callbacks = callbacks;
  }

  opened(): boolean {
    return this.isOpen;
  }

  open(slotId?: string): void {
    const entries = this.registry.getAll();
    this.mode = 'edit';
    if (slotId && entries.some((e) => e.id === slotId)) {
      this.activeSlotId = slotId;
    } else if (!entries.some((e) => e.id === this.activeSlotId)) {
      this.activeSlotId = entries[0]?.id ?? 'gpt';
    }
    this.isOpen = true;
    this.backdrop.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.isOpen = false;
    this.mode = 'edit';
    this.backdrop.classList.add('hidden');
    this.panel.innerHTML = '';
  }

  private render(feedback?: { ok: boolean; msg: string }): void {
    if (this.mode === 'add') {
      this.renderAddForm(feedback);
      return;
    }

    const entries = this.registry.getAll();
    if (!entries.some((e) => e.id === this.activeSlotId)) {
      this.activeSlotId = entries[0]?.id ?? '';
    }
    const active: BotEntry =
      entries.find((e) => e.id === this.activeSlotId) ?? entries[0];
    const snap = this.getLatestSnapshot();
    const health = snap.health[active.id];

    const tabsHtml = entries
      .map((entry) => {
        const isActive = entry.id === active.id;
        const h = snap.health[entry.id];
        const hasErr = !entry.compileResult.ok || Boolean(h?.tripped);
        return `
          <button type="button" role="tab" aria-selected="${isActive}" class="modal-tab ${isActive ? 'active' : ''}" data-slot="${entry.id}">
            <span class="dot" style="background:${entry.color}"></span>
            <span>${this.escapeHtml(entry.name)}</span>
            ${entry.isCustomized ? '<span class="tag-custom">改</span>' : ''}
            ${!entry.isBuiltIn ? '<span class="tag-new">新</span>' : ''}
            ${hasErr ? '<span class="tag-err">!</span>' : ''}
          </button>
        `;
      })
      .join('');

    const canAddMore = entries.length < MAX_BOT_SLOTS;
    const canRemove = entries.length > MIN_BOT_SLOTS;
    const statusLine = active.compileResult.ok
      ? `编译就绪 · 冒烟耗时 ${(active.compileResult.smokeMs ?? 0).toFixed(2)} ms · 实测平均 ${(health?.avgExecMs ?? 0).toFixed(2)} ms/帧`
      : `编译异常: ${active.compileResult.error ?? '未知错误'}`;

    this.panel.innerHTML = `
      <div class="modal-head">
        <div>
          <h2>多模型 Bot 脚本热编辑器（当前 ${entries.length}/${MAX_BOT_SLOTS} 辆同场）</h2>
          <p class="modal-sub">支持任意修改模型代码、点击「+ 新增模型」扩充参赛阵容（地图默认随人数自动扩大），粘贴 Markdown 代码块即可开战</p>
        </div>
        <button type="button" class="btn btn-icon" id="modal-close-btn" title="关闭 (Esc)">✕</button>
      </div>

      <div class="modal-tabs" id="bot-modal-tabs" role="tablist">
        ${tabsHtml}
        <button
          type="button"
          class="modal-tab modal-tab-add"
          id="btn-add-bot-tab"
          ${canAddMore ? '' : 'disabled title="已达最大参赛人数上限"'}
        >
          + 新增模型
        </button>
      </div>

      <div class="bot-meta-row">
        <div class="bot-meta-fields">
          <label class="field-inline">
            <span>模型显示名</span>
            <input type="text" id="bot-name-input" value="${this.escapeAttr(active.name)}" maxlength="18" />
          </label>
          <label class="field-inline">
            <span>坦克颜色</span>
            <input type="color" id="bot-color-input" class="color-input" value="${this.escapeAttr(active.color)}" />
          </label>
        </div>
        <div class="bot-health-badge ${active.compileResult.ok ? 'ok' : 'err'}">
          ${this.escapeHtml(statusLine)}
        </div>
      </div>

      <div class="editor-toolbar">
        <button type="button" class="btn btn-small" id="btn-copy-init-prompt">复制初版生成 Prompt</button>
        <button type="button" class="btn btn-small" id="btn-copy-evo-prompt">复制当前战绩复盘 Prompt</button>
        <button type="button" class="btn btn-small" id="btn-export-bot">导出 .bot.js</button>
        ${
          active.isBuiltIn
            ? '<button type="button" class="btn btn-small" id="btn-reset-bot">恢复本地默认</button>'
            : ''
        }
        ${
          canRemove
            ? '<button type="button" class="btn btn-small btn-danger-outline" id="btn-remove-bot">移除该模型</button>'
            : ''
        }
      </div>

      <textarea id="bot-code-textarea" class="code-editor" spellcheck="false">${this.escapeHtml(active.source)}</textarea>

      ${
        feedback
          ? `<div class="modal-feedback ${feedback.ok ? 'ok' : 'err'}">${this.escapeHtml(feedback.msg)}</div>`
          : ''
      }

      <div class="modal-actions record-actions">
        <button type="button" class="btn btn-small" id="btn-restore-roster" title="还原回初始 5 个内置模型">
          还原默认 5 模型
        </button>
        <div class="record-actions-right">
          <button type="button" class="btn" id="btn-modal-cancel">关闭</button>
          <button type="button" class="btn btn-primary" id="btn-apply-continue">校验并立即热更新</button>
          <button type="button" class="btn btn-accent" id="btn-apply-restart">校验并重开本局</button>
        </div>
      </div>
    `;

    this.bindEditEvents(active, snap);
  }

  private renderAddForm(
    feedback?: { ok: boolean; msg: string },
    draft?: { name: string; color: string; source: string }
  ): void {
    const entries = this.registry.getAll();
    const defaultColor = draft?.color ?? this.registry.pickNextAvailableColor();
    const defaultName = draft?.name ?? '';
    const defaultSource = draft?.source ?? NEW_BOT_TEMPLATE;

    const presetChipsHtml = POPULAR_MODEL_PRESETS.map(
      (p) => `<button type="button" class="btn btn-small preset-name-chip" data-name="${p}">${p}</button>`
    ).join('');

    const colorSwatchesHtml = BOT_COLOR_PALETTE.map(
      (c) =>
        `<button type="button" class="color-swatch ${c.toLowerCase() === defaultColor.toLowerCase() ? 'active' : ''}" data-color="${c}" style="background:${c}" title="${c}"></button>`
    ).join('');

    this.panel.innerHTML = `
      <div class="modal-head">
        <div>
          <h2>新增参赛模型（当前 ${entries.length}/${MAX_BOT_SLOTS}）</h2>
          <p class="modal-sub">添加后会立即分配独立颜色并在场上多车对抗（当总人数 ≥ 6 时，默认自动扩大迷宫尺寸避免拥挤）</p>
        </div>
        <button type="button" class="btn btn-icon" id="modal-close-btn" title="关闭 (Esc)">✕</button>
      </div>

      <div class="add-bot-grid">
        <div class="add-bot-row">
          <label class="field-inline">
            <span>新模型名称</span>
            <input type="text" id="new-bot-name" placeholder="例如：Qwen / Kimi / Grok" value="${this.escapeAttr(defaultName)}" maxlength="18" />
          </label>
          <div class="preset-chips-wrap">
            <span class="muted-label">快速填入:</span>
            ${presetChipsHtml}
          </div>
        </div>

        <div class="add-bot-row">
          <label class="field-inline">
            <span>坦克颜色</span>
            <input type="color" id="new-bot-color" class="color-input" value="${this.escapeAttr(defaultColor)}" />
          </label>
          <div class="color-swatches-wrap" id="new-bot-swatches">
            ${colorSwatchesHtml}
          </div>
        </div>
      </div>

      <div class="editor-toolbar">
        <button type="button" class="btn btn-small" id="btn-copy-new-prompt">复制新模型参赛 Prompt</button>
        <span class="muted-label">下方已预填可运行基准模板，可直接全选粘贴大模型新代码：</span>
      </div>

      <textarea id="new-bot-code" class="code-editor" spellcheck="false">${this.escapeHtml(defaultSource)}</textarea>

      ${
        feedback
          ? `<div class="modal-feedback ${feedback.ok ? 'ok' : 'err'}">${this.escapeHtml(feedback.msg)}</div>`
          : ''
      }

      <div class="modal-actions record-actions">
        <button type="button" class="btn" id="btn-add-cancel">返回模型列表</button>
        <button type="button" class="btn btn-primary" id="btn-add-confirm">校验并添加（立即开战）</button>
      </div>
    `;

    this.bindAddEvents();
  }

  private bindEditEvents(active: BotEntry, snap: ArenaSnapshot): void {
    this.panel.querySelector('#modal-close-btn')?.addEventListener('click', () => this.close());
    this.panel.querySelector('#btn-modal-cancel')?.addEventListener('click', () => this.close());

    this.panel.querySelectorAll<HTMLButtonElement>('.modal-tab[data-slot]').forEach((tab) => {
      tab.addEventListener('click', () => {
        const nextId = tab.dataset.slot;
        if (nextId && nextId !== this.activeSlotId) {
          this.activeSlotId = nextId;
          this.render();
        }
      });
    });

    this.panel.querySelector('#btn-add-bot-tab')?.addEventListener('click', () => {
      this.mode = 'add';
      this.render();
    });

    const textarea = this.panel.querySelector<HTMLTextAreaElement>('#bot-code-textarea');
    const nameInput = this.panel.querySelector<HTMLInputElement>('#bot-name-input');
    const colorInput = this.panel.querySelector<HTMLInputElement>('#bot-color-input');

    const applyChanges = (restartRound: boolean) => {
      const code = textarea?.value ?? '';
      const newName = nameInput?.value.trim() || active.name;
      const newColor = colorInput?.value || active.color;
      const res = this.registry.applySource(active.id, code, newName, newColor);
      if (!res.ok) {
        this.render({ ok: false, msg: `校验失败：${res.error ?? '语法或返回格式有误'}` });
        return;
      }
      this.callbacks.onUpdateSlotMeta(active.id, newName, newColor);
      if (restartRound) {
        this.callbacks.onApplyAndRestartRound();
        this.render({
          ok: true,
          msg: `已通过冒烟校验（${(res.smokeMs ?? 0).toFixed(2)}ms）并重新开局！`,
        });
      } else {
        this.callbacks.onApplyAndContinue();
        this.render({
          ok: true,
          msg: `热更新成功！下一帧即生效（冒烟耗时 ${(res.smokeMs ?? 0).toFixed(2)}ms）。`,
        });
      }
    };

    this.panel
      .querySelector('#btn-apply-continue')
      ?.addEventListener('click', () => applyChanges(false));
    this.panel
      .querySelector('#btn-apply-restart')
      ?.addEventListener('click', () => applyChanges(true));

    this.panel.querySelector('#btn-reset-bot')?.addEventListener('click', () => {
      const res = this.registry.resetToDefault(active.id);
      const updated = this.registry.getById(active.id);
      if (updated) {
        this.callbacks.onUpdateSlotMeta(updated.id, updated.name, updated.color);
      }
      this.callbacks.onApplyAndContinue();
      this.render({
        ok: res.ok,
        msg: res.ok ? `已恢复 ${active.id}.bot.js 默认脚本。` : `恢复失败: ${res.error}`,
      });
    });

    this.panel.querySelector('#btn-remove-bot')?.addEventListener('click', () => {
      const res = this.registry.removeBot(active.id);
      if (!res.ok) {
        this.render({ ok: false, msg: res.error ?? '移除失败' });
        return;
      }
      const nextEntries = this.registry.getAll();
      this.activeSlotId = nextEntries[0]?.id ?? '';
      this.callbacks.onRosterChanged();
      this.render({ ok: true, msg: `已移除「${active.name}」，战场已按最新人数重新排局。` });
    });

    this.panel.querySelector('#btn-restore-roster')?.addEventListener('click', () => {
      this.registry.restoreDefaultRoster();
      this.activeSlotId = 'gpt';
      this.callbacks.onRosterChanged({ restartSeries: true });
      this.render({ ok: true, msg: '已还原初始 5 个默认模型阵容与各自基准代码。' });
    });

    this.panel.querySelector('#btn-copy-init-prompt')?.addEventListener('click', async () => {
      const prompt = buildInitialBotPrompt(
        nameInput?.value.trim() || active.name,
        this.callbacks.getSeriesConfig?.(),
        snap.tanks.map((t) => t.name)
      );
      await this.copyText(prompt, '已复制含完整工程背景与当前地图规格的提示词！');
    });

    this.panel.querySelector('#btn-copy-evo-prompt')?.addEventListener('click', async () => {
      const st: BotStats = snap.stats.find((s) => s.id === active.id) ?? {
        id: active.id,
        name: active.name,
        color: active.color,
        score: 0,
        wins: 0,
        draws: 0,
        kills: 0,
        suicides: 0,
        deaths: 0,
        ricochetKills: 0,
        totalAliveTime: 0,
        roundsPlayed: 0,
      };
      const prompt = buildEvolutionPrompt(st, snap.stats, textarea?.value ?? active.source);
      await this.copyText(prompt, '已复制含实时战绩诊断的复盘进化 Prompt！');
    });

    this.panel.querySelector('#btn-export-bot')?.addEventListener('click', () => {
      const content = textarea?.value ?? active.source;
      const blob = new Blob([content], { type: 'application/javascript;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${active.id}.bot.js`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  private bindAddEvents(): void {
    const nameInput = this.panel.querySelector<HTMLInputElement>('#new-bot-name')!;
    const colorInput = this.panel.querySelector<HTMLInputElement>('#new-bot-color')!;
    const codeInput = this.panel.querySelector<HTMLTextAreaElement>('#new-bot-code')!;

    this.panel.querySelector('#modal-close-btn')?.addEventListener('click', () => this.close());
    this.panel.querySelector('#btn-add-cancel')?.addEventListener('click', () => {
      this.mode = 'edit';
      this.render();
    });

    this.panel.querySelectorAll<HTMLButtonElement>('.preset-name-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        nameInput.value = btn.dataset.name ?? '';
      });
    });

    this.panel.querySelectorAll<HTMLButtonElement>('.color-swatch').forEach((swatch) => {
      swatch.addEventListener('click', () => {
        const c = swatch.dataset.color;
        if (!c) return;
        colorInput.value = c;
        this.panel
          .querySelectorAll('.color-swatch')
          .forEach((s) => s.classList.remove('active'));
        swatch.classList.add('active');
      });
    });

    this.panel.querySelector('#btn-copy-new-prompt')?.addEventListener('click', async () => {
      const snap = this.getLatestSnapshot();
      const targetName = nameInput.value.trim() || '新参赛模型';
      const prompt = buildInitialBotPrompt(
        targetName,
        this.callbacks.getSeriesConfig?.(),
        [...snap.tanks.map((t) => t.name), targetName]
      );
      const ok = await copyToClipboard(prompt);
      this.renderAddForm(
        {
          ok,
          msg: ok
            ? `已复制针对「${targetName}」的完整提示词（含扩容后地图尺寸说明）！`
            : '剪贴板写入受限，请使用顶部「复制提示词」弹出全文复制。',
        },
        {
          name: nameInput.value,
          color: colorInput.value,
          source: codeInput.value,
        }
      );
    });

    this.panel.querySelector('#btn-add-confirm')?.addEventListener('click', () => {
      const res = this.registry.addBot({
        name: nameInput.value,
        color: colorInput.value,
        source: codeInput.value,
      });
      if (!res.ok || !res.entry) {
        this.renderAddForm(
          { ok: false, msg: res.error ?? '添加失败' },
          {
            name: nameInput.value,
            color: colorInput.value,
            source: codeInput.value,
          }
        );
        return;
      }

      this.activeSlotId = res.entry.id;
      this.mode = 'edit';
      this.callbacks.onRosterChanged();
      const snap = this.getLatestSnapshot();
      this.render({
        ok: true,
        msg: `已添加新模型「${res.entry.name}」！当前场上 ${snap.tanks.length} 辆坦克（迷宫已适配 ${snap.maze.cols}×${snap.maze.rows}），关闭弹窗即可观战。`,
      });
    });
  }

  private async copyText(text: string, successMsg: string): Promise<void> {
    const ok = await copyToClipboard(text);
    if (ok) {
      this.render({ ok: true, msg: successMsg });
    } else {
      this.render({ ok: false, msg: '剪贴板写入被浏览器拒绝，请使用顶部「复制提示词」弹出全文手动复制。' });
    }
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
