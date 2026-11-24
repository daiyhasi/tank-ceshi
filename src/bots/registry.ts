import gptDefaultSource from './gpt.bot.js?raw';
import claudeDefaultSource from './claude.bot.js?raw';
import geminiDefaultSource from './gemini.bot.js?raw';
import deepseekDefaultSource from './deepseek.bot.js?raw';
import doubaoDefaultSource from './doubao.bot.js?raw';
import {
  BOT_COLOR_PALETTE,
  BotSlotConfig,
  DEFAULT_SLOTS,
  MAX_BOT_SLOTS,
  MIN_BOT_SLOTS,
} from '../engine/constants';
import { compileBotSource, CompileBotResult } from '../sandbox/compiler';
import { BotSandboxRunner } from '../sandbox/runner';

const STORAGE_KEY_V1 = 'tank_arena_custom_bots_v1';
const STORAGE_KEY_V2 = 'tank_arena_custom_bots_v2';

export interface BotEntry {
  id: string;
  name: string;
  color: string;
  defaultSource: string;
  source: string;
  isBuiltIn: boolean;
  isCustomized: boolean;
  compileResult: CompileBotResult;
}

interface PersistedV1Override {
  name?: string;
  source?: string;
}

interface PersistedV2Slot {
  id: string;
  name: string;
  color: string;
  source: string;
  isBuiltIn: boolean;
}

const DEFAULT_SOURCES: Record<string, string> = {
  gpt: gptDefaultSource,
  claude: claudeDefaultSource,
  gemini: geminiDefaultSource,
  deepseek: deepseekDefaultSource,
  doubao: doubaoDefaultSource,
};

function readV1Overrides(): Record<string, PersistedV1Override> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY_V1);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function readV2Roster(): PersistedV2Slot[] | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_V2);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { slots?: unknown };
    if (!parsed || !Array.isArray(parsed.slots) || parsed.slots.length < MIN_BOT_SLOTS) {
      return null;
    }
    const valid = parsed.slots
      .slice(0, MAX_BOT_SLOTS)
      .filter(
        (s): s is PersistedV2Slot =>
          Boolean(s) &&
          typeof s === 'object' &&
          typeof (s as PersistedV2Slot).id === 'string' &&
          typeof (s as PersistedV2Slot).name === 'string' &&
          typeof (s as PersistedV2Slot).color === 'string' &&
          typeof (s as PersistedV2Slot).source === 'string'
      );
    return valid.length >= MIN_BOT_SLOTS ? valid : null;
  } catch {
    return null;
  }
}

function writeV2Roster(entries: BotEntry[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const slots: PersistedV2Slot[] = entries.map((e) => ({
      id: e.id,
      name: e.name,
      color: e.color,
      source: e.source,
      isBuiltIn: e.isBuiltIn,
    }));
    localStorage.setItem(STORAGE_KEY_V2, JSON.stringify({ slots }));
  } catch {
    // 忽略无痕模式或存储配额异常
  }
}

/**
 * 管理所有参赛模型槽位（支持 2~12 个内置/动态新增模型、热更新代码、改名改色与本地持久化）
 */
export class BotRegistry {
  private entries: BotEntry[] = [];
  private sandbox: BotSandboxRunner;
  private customSeq = 1;

  constructor(sandbox: BotSandboxRunner) {
    this.sandbox = sandbox;
    this.loadInitialRoster();
  }

  private loadInitialRoster(): void {
    const v2 = readV2Roster();
    if (v2) {
      this.entries = v2.map((item) => {
        const builtInSlot = DEFAULT_SLOTS.find((s) => s.id === item.id);
        const defSource = builtInSlot ? (DEFAULT_SOURCES[builtInSlot.id] ?? '') : item.source;
        const isBuiltIn = Boolean(builtInSlot);
        const isCustomized = isBuiltIn
          ? item.source !== defSource ||
            item.name !== builtInSlot!.name ||
            item.color !== builtInSlot!.color
          : false;
        const compileResult = compileBotSource(item.source);

        this.sandbox.registerSlot(
          item.id,
          isBuiltIn && !isCustomized ? `${item.id}.bot.js` : `${item.name} (${isBuiltIn ? '热修改' : '自定义'})`,
          compileResult.ok && compileResult.fn ? compileResult.fn : null,
          compileResult.error
        );

        return {
          id: item.id,
          name: item.name,
          color: item.color,
          defaultSource: defSource,
          source: item.source,
          isBuiltIn,
          isCustomized,
          compileResult,
        };
      });
      return;
    }

    // 兼容迁移 v1 覆盖配置
    const overrides = readV1Overrides();
    this.entries = DEFAULT_SLOTS.map((slot) => {
      const defSource = DEFAULT_SOURCES[slot.id] ?? '';
      const ov = overrides[slot.id];
      const source = typeof ov?.source === 'string' && ov.source.trim() ? ov.source : defSource;
      const name = typeof ov?.name === 'string' && ov.name.trim() ? ov.name.trim() : slot.name;
      const isCustomized = source !== defSource || name !== slot.name;
      const compileResult = compileBotSource(source);

      this.sandbox.registerSlot(
        slot.id,
        isCustomized ? `${name} (热修改)` : `${slot.id}.bot.js`,
        compileResult.ok && compileResult.fn ? compileResult.fn : null,
        compileResult.error
      );

      return {
        id: slot.id,
        name,
        color: slot.color,
        defaultSource: defSource,
        source,
        isBuiltIn: true,
        isCustomized,
        compileResult,
      };
    });
  }

  getAll(): BotEntry[] {
    return this.entries.map((e) => ({ ...e }));
  }

  getSlotConfigs(): BotSlotConfig[] {
    return this.entries.map((e) => ({
      id: e.id,
      name: e.name,
      color: e.color,
    }));
  }

  getById(id: string): BotEntry | undefined {
    return this.entries.find((e) => e.id === id);
  }

  /** 为新增模型挑选一个尚未被占用的高对比色 */
  pickNextAvailableColor(): string {
    const used = new Set(this.entries.map((e) => e.color.toLowerCase()));
    for (const c of BOT_COLOR_PALETTE) {
      if (!used.has(c.toLowerCase())) {
        return c;
      }
    }
    return BOT_COLOR_PALETTE[this.entries.length % BOT_COLOR_PALETTE.length];
  }

  /** 新增一个自定义参赛模型，通过冒烟校验后立即注册到沙盒与持久化列表 */
  addBot(input: {
    name: string;
    color?: string;
    source: string;
  }): { ok: boolean; entry?: BotEntry; error?: string } {
    const name = input.name.trim();
    if (!name) {
      return { ok: false, error: '请输入新模型的显示名称。' };
    }
    if (this.entries.length >= MAX_BOT_SLOTS) {
      return { ok: false, error: `最多支持 ${MAX_BOT_SLOTS} 个模型同场乱斗。` };
    }

    const compileResult = compileBotSource(input.source);
    if (!compileResult.ok || !compileResult.fn) {
      return { ok: false, error: compileResult.error ?? '代码编译校验失败。' };
    }

    const color = input.color?.trim() || this.pickNextAvailableColor();
    const id = this.generateUniqueId(name);

    const entry: BotEntry = {
      id,
      name,
      color,
      defaultSource: input.source,
      source: input.source,
      isBuiltIn: false,
      isCustomized: false,
      compileResult,
    };

    this.entries.push(entry);
    this.sandbox.registerSlot(id, `${name} (自定义)`, compileResult.fn);
    writeV2Roster(this.entries);

    return { ok: true, entry: { ...entry } };
  }

  /** 移除指定参赛模型（需至少保留 2 个模型） */
  removeBot(id: string): { ok: boolean; error?: string } {
    if (this.entries.length <= MIN_BOT_SLOTS) {
      return { ok: false, error: `至少需要保留 ${MIN_BOT_SLOTS} 辆坦克才能开战。` };
    }
    const idx = this.entries.findIndex((e) => e.id === id);
    if (idx === -1) {
      return { ok: false, error: `未找到槽位: ${id}` };
    }

    this.entries.splice(idx, 1);
    this.sandbox.unregisterSlot(id);
    writeV2Roster(this.entries);
    return { ok: true };
  }

  /** 热更新某个槽位的脚本、显示名与颜色（先编译冒烟校验，通过则立刻写入沙盒与本地持久化） */
  applySource(
    id: string,
    newSource: string,
    newName?: string,
    newColor?: string
  ): CompileBotResult {
    const entry = this.entries.find((e) => e.id === id);
    if (!entry) {
      return { ok: false, error: `未知槽位 ID: ${id}` };
    }

    const compileResult = compileBotSource(newSource);
    if (!compileResult.ok || !compileResult.fn) {
      return compileResult;
    }

    entry.source = newSource;
    if (newName && newName.trim()) {
      entry.name = newName.trim();
    }
    if (newColor && newColor.trim()) {
      entry.color = newColor.trim();
    }

    const builtIn = DEFAULT_SLOTS.find((s) => s.id === id);
    entry.isCustomized = builtIn
      ? entry.source !== entry.defaultSource ||
        entry.name !== builtIn.name ||
        entry.color !== builtIn.color
      : false;
    entry.compileResult = compileResult;

    this.sandbox.registerSlot(
      entry.id,
      entry.isBuiltIn && !entry.isCustomized
        ? `${entry.id}.bot.js`
        : `${entry.name} (${entry.isBuiltIn ? '热修改' : '自定义'})`,
      compileResult.fn
    );
    writeV2Roster(this.entries);
    return compileResult;
  }

  /** 恢复单个内置槽位到项目源码中的默认 .bot.js */
  resetToDefault(id: string): CompileBotResult {
    const entry = this.entries.find((e) => e.id === id);
    const slot = DEFAULT_SLOTS.find((s) => s.id === id);
    if (!entry || !slot) {
      return { ok: false, error: `该模型为自定义新增槽位，无内置默认脚本。` };
    }
    entry.name = slot.name;
    entry.color = slot.color;
    entry.source = entry.defaultSource;
    entry.isCustomized = false;
    entry.compileResult = compileBotSource(entry.source);

    this.sandbox.registerSlot(
      entry.id,
      `${entry.id}.bot.js`,
      entry.compileResult.ok && entry.compileResult.fn ? entry.compileResult.fn : null,
      entry.compileResult.error
    );
    writeV2Roster(this.entries);
    return entry.compileResult;
  }

  /** 一键还原默认 5 模型阵容（保留各自本地文件默认代码） */
  restoreDefaultRoster(): void {
    for (const e of this.entries) {
      this.sandbox.unregisterSlot(e.id);
    }
    this.entries = DEFAULT_SLOTS.map((slot) => {
      const defSource = DEFAULT_SOURCES[slot.id] ?? '';
      const compileResult = compileBotSource(defSource);
      this.sandbox.registerSlot(
        slot.id,
        `${slot.id}.bot.js`,
        compileResult.ok && compileResult.fn ? compileResult.fn : null,
        compileResult.error
      );
      return {
        id: slot.id,
        name: slot.name,
        color: slot.color,
        defaultSource: defSource,
        source: defSource,
        isBuiltIn: true,
        isCustomized: false,
        compileResult,
      };
    });
    writeV2Roster(this.entries);
  }

  private generateUniqueId(name: string): string {
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const base = slug ? `custom-${slug}` : `custom-bot`;
    let candidate = base;
    const existing = new Set(this.entries.map((e) => e.id));
    while (existing.has(candidate)) {
      candidate = `${base}-${this.customSeq++}`;
    }
    return candidate;
  }
}
